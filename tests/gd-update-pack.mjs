// tools/make-update-pack.mjs: only files changed since --since (plus manifest.json) go in; skins, gloves, back-ups,
// dot folders and unknown types never do; the result is a pack the room's import accepts. Synthetic files only.
import assert from 'node:assert/strict'; import { mkdtempSync, mkdirSync, writeFileSync, utimesSync } from 'node:fs'; import { execFileSync } from 'node:child_process';
import os from 'node:os'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { readZip } from '../lan/zip.mjs'; import { readFileSync } from 'node:fs';
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), dir = mkdtempSync(path.join(os.tmpdir(), 'gd-upd-')), A = path.join(dir, 'assets'), M = path.join(dir, 'maps');
const old = new Date('2026-01-01T00:00:00Z'), put = (rel, isOld, root = A) => { const f = path.join(root, rel); mkdirSync(path.dirname(f), { recursive: true }); writeFileSync(f, rel); if (isOld) utimesSync(f, old, old); };
put('manifest.json', true); put('weapons/ak.bin', true); put('sounds/cs2/music/kit/a.ogg', false); put('look/look.json', false); put('skins/x.webp', false); put('fp.bak-1/y.glb', false);
put('.gd-pack-staging-1/z.glb', false); put('sounds/run.sh', false); put('dust2.bsp', false, M); put('mirage.bsp', true, M);
const out = path.join(dir, 'u.zip'); execFileSync(process.execPath, [path.join(repo, 'tools/make-update-pack.mjs'), '--since', '2026-06-01T00:00:00Z', '--assets', A, '--maps', M, '--out', out], { stdio: 'ignore' });
const names = readZip(readFileSync(out)).map(e => e.name).sort();
assert.deepEqual(names, ['assets/look/look.json', 'assets/manifest.json', 'assets/sounds/cs2/music/kit/a.ogg', 'infra-pack.json', 'maps/dust2.bsp']);
const info = JSON.parse(readZip(readFileSync(out)).find(e => e.name === 'infra-pack.json').data); assert.equal(info.files, 3); assert.deepEqual(info.maps, ['dust2']);
let bad = false; try { execFileSync(process.execPath, [path.join(repo, 'tools/make-update-pack.mjs'), '--assets', A], { stdio: 'ignore' }); } catch { bad = true; } assert.ok(bad, 'no --since: refused');
console.log('gd-update-pack: 3 checks PASS');
