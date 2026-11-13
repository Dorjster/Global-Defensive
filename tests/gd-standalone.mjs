// Global Defensive stands alone (1.0.0: its own game, split from Infra Simulator 53.0.1; replaces Infra Simulator's
// gd-other-modes-untouched check). Seven checks, over the files git tracks plus the untracked files that are not
// ignored (what the next commit could add — the public repository):
//  1. the import walk (static imports, literal dynamic imports, new URL(…, import.meta.url), the room's
//     import(pathToFileURL(path.join(root | project, …)))) from dist/index.html, dist/gd-gallery.html,
//     dist/gd-bsp-view.html and lan/server.mjs stays inside the repo, finds every file it names, and reaches no
//     Infra Simulator module (operations, shared-world, network-sim, device-logic/, office-*, casino-*, campaign-levels,
//     tickets, money, engineering-ui, service-kit, cable-*, hardware, OrbitControls, face-picker, emotes);
//  2. every dist/*.js is reached by that walk (no orphans), but for a short allowlist (tools-only modules);
//  3. the start screen (dist/gd-menu.js) offers only Global Defensive's cards;
//  4. dist/input.js has only the arena context;
//  5. no file holds a personal path (a macOS or Windows home folder, a session scratch path) or an e-mail address other
//     than the commit's noreply one and the third-party notices on the allowlist, and the shipped game (dist, lan,
//     desktop) names no local CS2 extract folder;
//  6. no player-visible "Infra Simulator" text is left (comments are not visible; the allowlist: the old pack name and
//     infra-pack.json still accepted, the copy-from-Infra-Simulator migration, the Join refusal of an Infra room);
//  7. no TLS key (lan/lan-tls.json or any PEM private key), Source 2 exception log (exceptions*.txt) or lan/world.json.
//   node tests/gd-standalone.mjs [--list]   (--list: print the walk's reached files)
import { execFileSync } from 'node:child_process'; import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { builtinModules } from 'node:module'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), rel = f => path.relative(root, f).split(path.sep).join('/');
const SELF = 'tests/gd-standalone.mjs', LIST = process.argv.includes('--list');
let failed = 0, n = 0; const check = (name, c, d = '') => { n++; if (!c) failed++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 1200) : '')); };

let files;
try { files = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd: root, encoding: 'utf8', maxBuffer: 64 << 20 }).split('\0').filter(Boolean); }
catch { console.log('SKIP: gd-standalone · not a git checkout'); process.exit(0); }
files = files.filter(f => existsSync(path.join(root, f)) && statSync(path.join(root, f)).isFile());   // (a file deleted but not yet staged)
const TEXT = /\.(m?js|cjs|json|md|html?|css|txt|py|sh|ya?ml|svg|xml|plist|gitignore|vrr)$|(^|\/)(LICENSE|\.gitignore)$/i;
const read = f => readFileSync(path.join(root, f), 'utf8');

// ── 1 + 2: the import walk ──────────────────────────────────────────────────────────────────────────────────────────
const DIST = path.join(root, 'dist'), LAN = path.join(root, 'lan');
const ROOTS = ['dist/index.html', 'dist/gd-gallery.html', 'dist/gd-bsp-view.html', 'lan/server.mjs'];
const DENY = [/^dist\/(operations|shared-world|network-sim|campaign-levels|tickets|money|engineering-ui|service-kit|hardware|face-picker|emotes)\.js$/,
  /^dist\/device-logic\//, /^dist\/(office|casino|cable)-[^/]*\.js$/, /OrbitControls/];
const BUILTIN = new Set(builtinModules);
// JS without its comments (line comments after whitespace or at a line's start; block comments the same), so that a
// commented-out import is not followed and comment text is not "visible".
const uncomment = s => s.replace(/(^|\s)\/\*[\s*][\s\S]*?\*\//g, '$1').replace(/(^|\s)\/\/.*$/gm, '$1');
const reached = new Map(), outside = [], missing = [], unresolved = [];
function resolveSpec(spec, from) {
  spec = spec.split(/[?#]/)[0];
  if (/^node:/.test(spec) || BUILTIN.has(spec)) return null;
  if (spec.startsWith('/')) return from.startsWith(DIST + path.sep) ? path.join(DIST, spec) : spec;   // (a page's '/x.js' is dist/x.js)
  if (spec.startsWith('./') || spec.startsWith('../')) return path.resolve(path.dirname(from), spec);
  if (/^[a-z][\w+.-]*:/i.test(spec)) return spec;   // (a URL)
  return 'npm:' + spec;   // (a bare package name: not part of the game)
}
function visit(abs, via) {
  if (reached.has(abs)) return;
  if (!abs.startsWith(root + path.sep)) { outside.push(`${abs} (from ${via})`); return; }
  if (!existsSync(abs)) { missing.push(`${rel(abs)} (from ${via})`); return; }
  reached.set(abs, via);
  const src = readFileSync(abs, 'utf8'), me = rel(abs), specs = [];
  if (/\.html?$/i.test(abs)) {
    const html = src.replace(/<!--[\s\S]*?-->/g, '');
    for (const m of html.matchAll(/<script\b[^>]*\bsrc\s*=\s*["']([^"']+)["'][^>]*>/gi)) specs.push(m[1].startsWith('/') || /^[a-z]+:/i.test(m[1]) || m[1].startsWith('.') ? m[1] : './' + m[1]);
    for (const m of html.matchAll(/<script\b(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)) specs.push(...jsSpecs(m[1], abs));
  } else if (/\.(m?js|cjs)$/.test(abs)) specs.push(...jsSpecs(src, abs));
  for (const s of specs) { const t = s.abs || resolveSpec(s, abs); if (t === null) continue;
    if (t.startsWith('npm:') || /^[a-z][\w+.-]*:/i.test(t) && !t.startsWith('/')) { outside.push(`${t} (from ${me})`); continue; }
    visit(path.resolve(t), me); }
}
function jsSpecs(src, abs) {
  const s = uncomment(src), out = [];
  // (the keyword starts a statement or follows an operator: never inside a string such as 'import' or "export">)
  for (const m of s.matchAll(/(?:^|[;\s}])(?:import|export)(?:\s+[\w$*{}\s,]+?\s+from\s*|\s*\{[^}]*\}\s*from\s*|\s*\*\s*(?:as\s+[\w$]+\s+)?from\s*)(['"])([^'"\n]+)\1/g)) out.push(m[2]);
  for (const m of s.matchAll(/(?:^|[;}\n])[ \t]*import\s*(['"])([^'"\n]+)\1/g)) out.push(m[2]);   // (import 'x': a statement of its own)
  for (const m of s.matchAll(/(?:^|[^.\w$'"`])import\s*\(\s*(['"])([^'"\n]+)\1\s*[,)]/g)) out.push(m[2]);
  for (const m of s.matchAll(/(?:^|[^.\w$'"`])import\s*\(\s*`([^`$]+)`\s*[,)]/g)) out.push(m[1]);
  for (const m of s.matchAll(/(?:^|[^.\w$'"`])import\s*\(\s*`([^`]*\$\{[^`]*)`/g)) unresolved.push(`${rel(abs)}: import(\`${m[1].slice(0, 60)}\`)`);
  for (const m of s.matchAll(/new\s+URL\(\s*(['"])([^'"\n]+\.m?js)\1\s*,\s*import\.meta\.url\s*\)/g)) out.push(m[2]);
  // the room's modules: import(pathToFileURL(path.join(root | project | here, 'a', 'b')))
  const base = { root: DIST, project: root, here: path.dirname(abs) };
  for (const m of s.matchAll(/import\s*\(\s*(?:pathToFileURL\s*\(\s*)?path\.(?:join|resolve)\(\s*(root|project|here)\s*((?:,\s*(['"])[^'"]+\3\s*)+)\)/g)) {
    const parts = [...m[2].matchAll(/(['"])([^'"]+)\1/g)].map(x => x[2]); out.push({ abs: path.join(abs.startsWith(LAN + path.sep) ? base[m[1]] : m[1] === 'here' ? base.here : DIST, ...parts) }); }
  return out;
}
for (const r of ROOTS) { if (!existsSync(path.join(root, r))) { missing.push(r + ' (a walk root)'); continue; } visit(path.join(root, r), 'root'); }
const reachedRel = [...reached.keys()].map(rel).sort(), denied = reachedRel.filter(f => DENY.some(re => re.test(f)));
if (LIST) console.log(reachedRel.join('\n'));
check('1. the walk from the pages and the room stays inside the repo', !outside.length, outside.slice(0, 20).join('; '));
check('1. every file the walk names exists', !missing.length, missing.slice(0, 20).join('; '));
check('1. no Infra Simulator module is reached', !denied.length, denied.map(f => f + ' ← ' + reached.get(path.join(root, f))).join('; '));
const ORPHAN_OK = new Set(['mesh-solids.js', 'lag-comp.js']);   // (tools/maps/import-cs2-map.mjs and the room's own use only)
const orphans = readdirSync(DIST).filter(f => /\.m?js$/.test(f) && !ORPHAN_OK.has(f) && !reached.has(path.join(DIST, f)) && files.includes('dist/' + f));
check(`2. every dist/*.js is reached (${reachedRel.filter(f => /^dist\/[^/]+\.m?js$/.test(f)).length} reached)`, !orphans.length, orphans.join(', '));
if (unresolved.length) console.log('  (not followed, built at run time: ' + unresolved.length + ' dynamic imports, e.g. ' + unresolved.slice(0, 3).join('; ') + ')');

// ── 3: the start screen's cards ─────────────────────────────────────────────────────────────────────────────────────
const MENU = 'dist/gd-menu.js', GD_CARDS = new Set(['arena', 'practice', 'host', 'join', 'loadout', 'settings', 'credits', 'quit']);   // (b8: loadout — CS2's LOADOUT screen)
if (!existsSync(path.join(root, MENU))) check('3. the start screen: ' + MENU + ' exists', false, 'missing');
else {
  const s = uncomment(read(MENU)), ids = new Set();
  for (const m of s.matchAll(/data-start\s*=\s*\\?["']?([\w-]+)/g)) ids.add(m[1]);
  for (const m of s.matchAll(/(?:^|[^.\w$])card\(\s*(['"])([\w-]+)\1/g)) ids.add(m[2]);
  const bad = [...ids].filter(k => !GD_CARDS.has(k)), words = ['New Campaign', 'Solo Campaign', 'LAN Host Campaign', 'Free Build', 'Challenges', 'Payday', 'Inspect the facility', 'Continue campaign'].filter(w => s.includes(w));
  check('3. the start screen offers only Global Defensive cards', ids.has('arena') && !bad.length && !words.length, `cards ${[...ids].join(', ')}${bad.length ? ' · not GD: ' + bad.join(', ') : ''}${words.length ? ' · Infra text: ' + words.join(', ') : ''}`);
}

// ── 4: input.js contexts ────────────────────────────────────────────────────────────────────────────────────────────
{ const store = {}; globalThis.localStorage ??= { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
  globalThis.dispatchEvent ??= () => {}; globalThis.Event ??= class { constructor(t) { this.type = t; } };
  const I = await import('../dist/input.js'), ctxs = Object.keys(I.CONTEXTS || {}), other = [...new Set(I.ACTIONS.flatMap(a => a.ctx))].filter(c => c !== 'arena');
  check('4. dist/input.js has only the arena context', ctxs.length === 1 && ctxs[0] === 'arena' && !other.length && I.ACTIONS.length > 0, `CONTEXTS ${ctxs.join(', ')} · actions in ${[...new Set(I.ACTIONS.flatMap(a => a.ctx))].join(', ')}`); }

// ── 5: personal paths and e-mail ────────────────────────────────────────────────────────────────────────────────────
// (the patterns are built from pieces so that this file does not hold them)
const HOME = [['/Us', 'ers/'], ['-Us', 'ers-'], ['C:\\', 'Users\\'], ['C:/', 'Users/'], ['/ho', 'me/'], ['/priv', 'ate/tmp/claude']].map(p => Buffer.from(p.join('')));
const HOME_OK = [];   // (none)
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.(?:com|org|net|io|me|dev|app|co|uk|de|ru|mn|edu|gov|info|biz|test|example|local)\b/g;
// e-mail addresses allowed in the repo: the commit's GitHub noreply address, and third-party notices kept as their authors wrote them
const EMAIL_OK = [['149551400+Dorjster@users.noreply.github.com', /./], ['noreply@anthropic.com', /./], ['arseny.kapoulkine@gmail.com', /^dist\/post\/meshopt_decoder\.module\.js$/], ['i@izs.me', /^desktop\/package-lock\.json$/], ['git@github.com', /./]];
const homes = [], mails = [];
for (const f of files) { if (f === SELF) continue; let buf; try { buf = readFileSync(path.join(root, f)); } catch { continue; }
  for (const h of HOME) { const i = buf.indexOf(h); if (i >= 0 && !HOME_OK.some(re => re.test(f))) { const line = buf.toString('latin1', Math.max(0, i - 40), i + 60).replace(/\s+/g, ' '); homes.push(`${f}: …${line}…`); break; } }
  if (TEXT.test(f) && buf.length < 16 << 20) for (const m of buf.toString('utf8').matchAll(EMAIL)) { const e = m[0]; if (!EMAIL_OK.some(([a, re]) => a.toLowerCase() === e.toLowerCase() && re.test(f))) mails.push(`${f}: ${e.replace(/^(.).*?@/, '$1…@')}`); } }
check('5. no personal path (home folders, session scratch folders) in any file', !homes.length, homes.slice(0, 15).join(' | '));
check('5. no e-mail address but the noreply one and the third-party notices', !mails.length, [...new Set(mails)].slice(0, 15).join(' | '));
// the shipped game (what the app copies: dist/, lan/, desktop/) names no one's local CS2 extract folder, not even in a comment
// (the tools take it as --cs2 <dir>; their default is a folder in the user's own home)
const XTR = 'CS2-' + 'extract', xtr = files.filter(f => /^(dist|lan|desktop)\//.test(f) && TEXT.test(f) && read(f).includes(XTR));
check('5. no local CS2 extract folder named in the shipped game (dist, lan, desktop)', !xtr.length, xtr.join(', '));

// ── 6: visible "Infra Simulator" text ───────────────────────────────────────────────────────────────────────────────
const VISIBLE = f => /^(dist\/.*\.(m?js|html?|css)|lan\/[^/]+\.mjs|desktop\/[^/]+\.(mjs|cjs)|desktop\/package\.json)$/.test(f) && !/^dist\/three\./.test(f);
const INFRA = /Infra ?Simulator/gi;
// the lines that may still say it: the old pack / folder name and infra-pack.json still accepted, the migration from
// Infra Simulator's folder (its name, the dialog, the menu item, the Settings button), and the Join refusal of an Infra room
// (the folder name only as a path.join / resolve argument, not in any call)
const INFRA_OK = [/Infra Simulator Assets/, /infra-pack\.json/, /from Infra Simulator/, /(join|resolve)\(.*['"]Infra Simulator['"]\s*\)/, /an Infra Simulator (game|room)/, /Infra Simulator(['’]s)? (folder|models|maps|data)/, /APPDATA[^\n]*Infra Simulator|Application Support[^\n]*Infra Simulator/];
const visible = [];
for (const f of files.filter(VISIBLE)) {
  const raw = read(f), s = /\.html?$/.test(f) ? raw.replace(/<!--[\s\S]*?-->/g, '') : /\.json$/.test(f) ? raw : uncomment(raw);
  for (const line of s.split('\n')) { if (!INFRA.test(line)) continue; INFRA.lastIndex = 0;
    for (const m of line.matchAll(INFRA)) { const near = line.slice(Math.max(0, m.index - 100), m.index + 120); if (!INFRA_OK.some(re => re.test(near))) visible.push(`${f}: …${near.replace(/\s+/g, ' ').slice(40, 180)}…`); } }
}
check('6. no visible "Infra Simulator" text outside the migration / old-pack allowlist', !visible.length, visible.slice(0, 15).join(' | '));

// ── 7: keys and logs ────────────────────────────────────────────────────────────────────────────────────────────────
const PEM = new RegExp('-----BEGIN ' + '(?:[A-Z]+ )?PRIVATE ' + 'KEY-----');
const leaked = files.filter(f => /^lan\/lan-tls\.json$|(^|\/)exceptions[^/]*\.txt$|^lan\/world\.json$|\.(pem|key|p12|pfx)$/i.test(f));
for (const f of files) if (f !== SELF && TEXT.test(f)) { try { if (statSync(path.join(root, f)).size < 8 << 20 && PEM.test(read(f))) leaked.push(f + ' (private key)'); } catch {} }
check('7. no TLS key, private key, exception log or lan/world.json in the repo', !leaked.length, leaked.join(', '));

if (failed) { console.error(`FAIL: gd-standalone · ${failed} of ${n} checks failed`); process.exit(1); }
console.log(`PASS: gd-standalone · ${n} checks · ${files.length} files · walk ${reachedRel.length} files from ${ROOTS.length} roots`);
