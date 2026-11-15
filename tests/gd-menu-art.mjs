// b12 menu step — the simpler start screen and settings (dist/gd-menu.js, dist/gd-menu-art.js, dist/gd.css): CS2's map
// picture behind the start screen (menu.json → URLs, safe names only, the last map played or Ancient), the four big
// choices (Play · Loadout · Settings · Quit) with Practice / Host / Join under Play, the settings' rows and folded parts,
// and the cheap-to-draw rules (no CSS filter on the picture, no backdrop blur in the settings, nothing moves on Low).
//   node tests/gd-menu-art.mjs
import { readFileSync } from 'node:fs';
const mem = new Map(); globalThis.localStorage = { getItem: k => mem.has(k) ? mem.get(k) : null, setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k) };
const A = await import('../dist/gd-menu-art.js');
let pass = 0, fail = 0; const ok = (name, c, info = '') => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + name + (info !== '' ? ' · ' + info : '')); };
const src = f => readFileSync(new URL('../dist/' + f, import.meta.url), 'utf8');

// ── 1. menu.json → URLs ──
const art = A.menuArtFrom({ hash: 'abc123', maps: { ancient: 'ancient.jpg', dust2: 'dust2.png', bad: '../x.jpg', 'Bad Id': 'y.jpg', evil: 'a b.jpg', svg: 'x.svg' } });
ok('menu.json: one URL per map under /user-assets/icons/menu/, with the hash', art?.ancient === '/user-assets/icons/menu/ancient.jpg?h=abc123' && art?.dust2 === '/user-assets/icons/menu/dust2.png?h=abc123', JSON.stringify(art));
ok('…unsafe names, paths and non-pictures are dropped', art && !art.bad && !art['Bad Id'] && !art.evil && !art.svg);
ok('nothing imported (null, empty, junk): null', A.menuArtFrom(null) === null && A.menuArtFrom({}) === null && A.menuArtFrom({ maps: {} }) === null && A.menuArtFrom({ maps: { a: 5 } }) === null);
// ── 2. which map ──
ok('pick: the wanted map when it has a picture', A.pickArt(art, 'dust2')?.id === 'dust2');
ok('…else Ancient', A.pickArt(art, 'nuke')?.id === 'ancient' && A.pickArt(art, '')?.id === 'ancient');
ok('…else the first imported', A.pickArt({ mirage: '/m' }, 'nuke')?.id === 'mirage' && A.pickArt(null, 'x') === null);
A.rememberMenuMap('inferno'); A.rememberMenuMap('../bad');
ok('the last map played is remembered on this computer (safe ids only)', A.lastMenuMap() === 'inferno');
ok('outside a web page: no fetch, null', await A.loadMenuArt() === null);

// ── 3. the start screen and settings markup ──
const menu = src('gd-menu.js'), css = src('gd.css');
const rs = menu.slice(menu.indexOf('  function renderStart() {'), menu.indexOf('  function showArt('));
ok('four big choices: Play, Loadout, Settings, Quit (desktop only)', /card\('arena', 'Play'/.test(rs) && /card\('loadout', 'Loadout'/.test(rs) && /card\('settings', 'Settings'/.test(rs) && /desktop\?\.quit \? card\('quit'/.test(rs) && (rs.match(/card\('/g) || []).length === 4);
ok('…Practice, Host LAN and Join LAN as Play\'s small buttons (the same data-start panels)', /chip\('practice'/.test(rs) && /chip\('host'/.test(rs) && /chip\('join'/.test(rs));
ok('number keys 1–3 open the big choices; Quit has no number key (a stray key never closes the app)', /\^\[1-3\]\$/.test(menu) && /c\.dataset\.start !== 'quit'/.test(menu) && /k === 'quit' \? \(i\+\+, ''\)/.test(rs) && !/\^\[1-4\]\$/.test(menu));
ok('the background follows the map picked in the Play form and the last map played', /#ss-ar-map'\)\.addEventListener\('change', e => showArt\(e\.target\.value\)\)/.test(menu) && /rememberMenuMap\(map\)/.test(menu) && /renderStart\(\); showArt\(\);/.test(menu));
const sv = menu.slice(menu.indexOf('  function settingsView() {'), menu.indexOf('  function render() {'));
ok('Game page: an Interface group, models / maps / diagnostics folded', /<h3>Interface<\/h3>/.test(sv) && /data-key="game-content"><summary>Models, maps and diagnostics<\/summary>/.test(sv) && sv.indexOf('data-key="game-content"') < sv.indexOf('data-pack="import"') && sv.indexOf('data-go="diagnostics"') < sv.lastIndexOf('</details>`,'));
// ── 4. cheap to draw ──
const b12 = css.slice(css.indexOf('/* b12 menu:'));
ok('the b12 CSS block is there', b12.length > 1000);
ok('no CSS filter or backdrop blur in the new menu / settings rules', !/(^|[;{])\s*(-webkit-)?(backdrop-)?filter\s*:(?!\s*none)/.test(b12.replace(/\/\*[\s\S]*?\*\//g, '')));
ok('the map picture: one entrance, no animation on Low', /\.ss-bg-art\.ss-art-in\{animation:ss-art/.test(b12) && /#start-screen\.ss-lo \.ss-bg-art\.ss-art-in,body\.gd-lo #start-screen \.ss-bg-art\.ss-art-in\{animation:none\}/.test(b12));
ok('…the drifting gradient stops once the picture shows (nothing moves at rest)', /#start-screen\.ss-art \.ss-bg-grad\{animation:none/.test(b12));
ok('settings: one column of rows, the control on the right, toggles for on / off', /#campaign-panel \.set-grid\{display:flex;flex-direction:column/.test(b12) && /label\.chk>input\[type=checkbox\]\{order:9/.test(b12));
ok('…Play\'s text shine runs twice, then stops (none on Low): no infinite animation at rest', /#start-screen \.ss-card\.ss-primary strong\{animation-iteration-count:2\}/.test(b12) && /#start-screen\.ss-lo \.ss-card\.ss-primary strong,body\.gd-lo #start-screen \.ss-card\.ss-primary strong\{animation:none/.test(b12) && !/infinite/.test(b12));
ok('4K at 100 % scale: the settings panel and the start screen\'s menu are scaled up (not tiny)', /@media \(min-width:2400px\) and \(min-height:1300px\)\{#campaign-panel\{zoom:1\.4\}#start-screen \.ss-wrap\{zoom:1\.5\}\}/.test(b12));
ok('reduced motion still stops everything on the start screen', /prefers-reduced-motion:reduce\)\{#start-screen \*/.test(css));
ok('over the map picture the start screen panel drops its backdrop blur', /#start-screen\.ss-art \.ss-sub\{-webkit-backdrop-filter:none;backdrop-filter:none\}/.test(b12));
console.log(`${pass}/${pass + fail} gd-menu-art`); process.exit(fail ? 1 : 0);
