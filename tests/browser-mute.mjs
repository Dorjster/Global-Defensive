// Every browser or Electron app a test (or tool) launches must be muted: tests run while people work nearby, and the
// game plays real sounds (gunfire, round music, buy-menu clicks). This fails if any launcher in tests/browser/*.mjs or
// tools/*.mjs starts Chrome (chromium.launch / launchPersistentContext / _electron.launch) or the desktop app
// (spawn(...) with --remote-debugging-port) without '--mute-audio' in that call's own arguments.
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.error('FAIL ' + m); } };

// index of the ')' closing the '(' at i (skips quoted strings and template literals)
function close(s, i) {
  let d = 0, q = null;
  for (let j = i; j < s.length; j++) {
    const c = s[j];
    if (q) { if (c === '\\') j++; else if (c === q) q = null; continue; }
    if (c === "'" || c === '"' || c === '`') q = c;
    else if ('([{'.includes(c)) d++;
    else if (')]}'.includes(c) && --d === 0) return j;
  }
  return s.length - 1;
}
// launch calls in a source that lack --mute-audio: [{ line, call }]
export function unmuted(src) {
  const bad = [];
  const re = /\b(?:chromium\.launch|chromium\.launchPersistentContext|_electron\.launch|spawn)\(/g;
  for (let m; (m = re.exec(src));) {
    const i = m.index + m[0].length - 1, call = src.slice(i, close(src, i) + 1);
    const isBrowser = !m[0].startsWith('spawn') || /--remote-debugging-port/.test(call);
    // (args passed by name, `{ args }` or `args: flags`: follow it to its `flags = [...]` array)
    const named = /\bargs\s*(?::\s*([A-Za-z_$][\w$]*)\s*)?[,}]/.exec(call), id = named && (named[1] || 'args');
    const decl = id && new RegExp('\\b' + id.replace(/\$/g, '\\$') + '\\s*=\\s*\\[').exec(src);
    const viaName = decl && src.slice(decl.index, close(src, decl.index + decl[0].length - 1) + 1).includes('--mute-audio');
    if (isBrowser && !call.includes('--mute-audio') && !viaName) bad.push({ line: src.slice(0, m.index).split('\n').length, call: call.slice(0, 90) });
  }
  return bad;
}

// the checker itself
ok(unmuted("chromium.launch({ args: ['--use-angle=metal'] })").length === 1, 'self: unmuted chromium.launch is caught');
ok(unmuted("chromium.launch({ executablePath: x })").length === 1, 'self: chromium.launch without args is caught');
ok(unmuted("chromium.launch({ args: ['--mute-audio', '--use-angle=metal'] })").length === 0, 'self: muted launch passes');
ok(unmuted("spawn(electron, [dir, '--remote-debugging-port=' + p])").length === 1, 'self: unmuted Electron spawn is caught');
ok(unmuted("spawn(electron, [dir, '--mute-audio', '--remote-debugging-port=' + p])").length === 0, 'self: muted Electron spawn passes');
ok(unmuted("spawn(process.execPath, ['lan/server.mjs'], { env: { PORT: '0' } })").length === 0, 'self: a node server spawn is not a browser');
ok(unmuted("const args = ['--mute-audio']; chromium.launch({ headless: false, args });").length === 0, 'self: args passed by name are followed');
ok(unmuted("const flags = ['--x']; chromium.launch({ args: flags });").length === 1, 'self: an unmuted named args array is caught');
ok(unmuted("chromium.launch({ args: [')'] }); chromium.launch({ args: ['--mute-audio'] })").length === 1, 'self: quoted brackets do not confuse the span');

let files = 0;
for (const dir of ['tests/browser', 'tools']) {
  for (const f of readdirSync(path.join(root, dir)).filter(f => /\.(mjs|js|cjs)$/.test(f)).sort()) {
    const src = readFileSync(path.join(root, dir, f), 'utf8');
    if (!/chromium|_electron|remote-debugging-port/.test(src)) continue;
    files++;
    for (const b of unmuted(src)) ok(false, `${dir}/${f}:${b.line} launches a browser without '--mute-audio': ${b.call}`);
    pass++;
  }
}
ok(files >= 50, `found the browser launchers (${files} files)`);
console.log(`browser-mute: ${pass} passed, ${fail} failed (${files} launcher files)`);
process.exit(fail ? 1 : 0);
