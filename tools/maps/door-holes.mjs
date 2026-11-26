// 1.9.4 breakable doors — where each of CS2's breakable doors is still solid at each of its damage stages, read from
// THIS computer's CS2 install (Source 2 Viewer exports each stage's collision), written into dist/cs-maps/cs2-door-holes.js
// (numbers only: which 4-unit cells of the leaf are solid, as cs2-pane-rects.js and cs2-slant-fix.js hold numbers).
//
// The doors: a prop_door_rotating whose model has door_options damage1 … damage4 (its vmdl's m_keyValueText): Nuke's
// metal_door_001_br (four doors), Overpass's metal_door_112 and Inferno's break_wooden_door_01. Each stage model's
// collision (<model>_physics.glb) is cut into 4 × 4 unit cells across the leaf (u: from the hinge — the model's origin —
// along its width; v: up from its foot), a cell solid where its middle is inside the collision's outline seen face on.
// Stage 0 is the whole door; 1 … 4 the damage models in order (CS2 swaps the door's model as it takes damage —
// gd-doors.js doorStage). Each row of cells (v from the foot) is a string, '#' solid, '.' a hole.
//   node tools/maps/door-holes.mjs [--cs2 <dir>] [--dry]
import { execFileSync } from 'node:child_process'; import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; }, DRY = argv.includes('--dry');
const CS2 = path.resolve(opt('--cs2', path.join(os.homedir(), 'CS2-extract'))), G = path.join(CS2, 'game', 'game', 'csgo'), VPK = path.join(G, 'pak01_dir.vpk'), S2V = path.join(CS2, 'tools', 's2v', 'Source2Viewer-CLI');
const repo = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..'), OUT = path.join(repo, 'dist', 'cs-maps', 'cs2-door-holes.js');
if (!existsSync(VPK) || !existsSync(S2V)) { console.error('No CS2 install at ' + CS2 + ' (pak01_dir.vpk and tools/s2v/Source2Viewer-CLI)'); process.exit(1); }
export const CELL = 4;   // (Hammer units a cell)
// The three breakable door models on the eight maps (their entities: ~/CS2-extract/export/<map>/ents.txt).
const DOORS = ['models/props/de_nuke/hr_nuke/metal_door_001/metal_door_001_br', 'models/props_downtown/metal_door_112', 'models/breakable_props/break_wooden_door_01/break_wooden_door_01'];
const tmp = mkdtempSync(path.join(os.tmpdir(), 'gd-door-holes-'));
const kv = model => execFileSync(S2V, ['-i', VPK, '-f', model + '.vmdl_c', '-b', 'DATA'], { encoding: 'utf8', maxBuffer: 64 << 20, stdio: ['ignore', 'pipe', 'ignore'] });
// A glb's triangles (Hammer units: the physics export writes them as they are, or in metres — × 39.37 — when it is
// under 10 across; it has no node transforms).
function tris(file) { const b = readFileSync(file), n = b.readUInt32LE(12), g = JSON.parse(b.subarray(20, 20 + n)), bl = b.readUInt32LE(20 + n), bin = b.subarray(28 + n, 28 + n + bl);
  const acc = i => { const a = g.accessors[i], v = g.bufferViews[a.bufferView], c = { SCALAR: 1, VEC3: 3 }[a.type], sz = { 5126: 4, 5125: 4, 5123: 2, 5121: 1 }[a.componentType], st = v.byteStride || c * sz, dv = new DataView(bin.buffer, bin.byteOffset + (v.byteOffset || 0) + (a.byteOffset || 0)), out = new Float64Array(a.count * c);
    for (let k = 0; k < a.count; k++) for (let j = 0; j < c; j++) { const o = k * st + j * sz; out[k * c + j] = a.componentType === 5126 ? dv.getFloat32(o, true) : a.componentType === 5125 ? dv.getUint32(o, true) : a.componentType === 5123 ? dv.getUint16(o, true) : dv.getUint8(o); } return out; };
  const out = []; for (const m of g.meshes) for (const p of m.primitives) { const P = acc(p.attributes.POSITION), I = p.indices != null ? acc(p.indices) : P.map((_, k) => k).filter(k => k < P.length / 3);
    for (let t = 0; t + 2 < I.length; t += 3) out.push([0, 1, 2].map(c => [P[I[t + c] * 3], P[I[t + c] * 3 + 1], P[I[t + c] * 3 + 2]])); }
  let top = 0; for (const tri of out) for (const v of tri) for (let k = 0; k < 3; k++) top = Math.max(top, Math.abs(v[k])); if (top < 10) for (const tri of out) for (const v of tri) for (let k = 0; k < 3; k++) v[k] *= 39.3701;
  return out; }
const table = {};
for (const base of DOORS) {
  const opts = /damage\d = "([^"]+)"/g, t = kv(base), stages = [base, ...[...t.matchAll(opts)].map(m => 'models/' + m[1].replace(/\\+/g, '/').toLowerCase())];
  if (stages.length !== 5) { console.error(base + ': expected 4 damage models, found ' + (stages.length - 1)); process.exit(1); }
  const T = stages.map((s, k) => { const f = path.join(tmp, path.basename(base) + '_' + k + '.glb'); execFileSync(S2V, ['-i', VPK, '--game', path.join(G, 'gameinfo.gi'), '-f', s + '.vmdl_c', '-o', f, '-d', '--gltf_export_format', 'glb'], { stdio: 'ignore' }); return tris(f.replace(/\.glb$/, '_physics.glb')); });
  // The leaf's frame from the whole door: up its longest side (from its foot at 0), across the next (its hinge at 0 —
  // the model's origin), through it the thinnest. (The exports differ in which axis is which.)
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (const tri of T[0]) for (const v of tri) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], v[k]); hi[k] = Math.max(hi[k], v[k]); }
  const [up, ax] = [0, 1, 2].sort((a, b) => (hi[b] - lo[b]) - (hi[a] - lo[a])), sg = Math.abs(hi[ax]) >= Math.abs(lo[ax]) ? 1 : -1, sv = Math.abs(hi[up]) >= Math.abs(lo[up]) ? 1 : -1, W = sg > 0 ? hi[ax] : -lo[ax], H = sv > 0 ? hi[up] : -lo[up], cols = Math.ceil(W / CELL), rows = Math.ceil(H / CELL);
  const prop = kvs => { const m = /"?dmg\.bullets"? = (-?[\d.]+)/.exec(kvs); return m ? +m[1] : -1; };
  table[path.basename(base)] = { w: +W.toFixed(2), h: +H.toFixed(2), cell: CELL, bullets: stages.map(s => prop(kv(s))), stages: T.map(list => { const rowsOut = [];
    for (let r = 0; r < rows; r++) { let s = ''; for (let c = 0; c < cols; c++) { const u = Math.min((c + .5) * CELL, W - 1), v = Math.min((r + .5) * CELL, H - 1); let hit = false;   // (the last cell: its middle inside the leaf)
        for (const tri of list) { const p = tri.map(q => [q[ax] * sg, q[up] * sv]), e = (A, B) => (B[0] - A[0]) * (v - A[1]) - (B[1] - A[1]) * (u - A[0]), e0 = e(p[0], p[1]), e1 = e(p[1], p[2]), e2 = e(p[2], p[0]); if ((e0 >= 0 && e1 >= 0 && e2 >= 0) || (e0 <= 0 && e1 <= 0 && e2 <= 0)) { if (Math.abs(e0) + Math.abs(e1) + Math.abs(e2) > 1e-9) { hit = true; break; } } }
        s += hit ? '#' : '.'; } rowsOut.push(s); }
    return rowsOut; }) };
  console.log(path.basename(base) + ': ' + W.toFixed(1) + ' × ' + H.toFixed(1) + ' HU, ' + cols + ' × ' + rows + ' cells; holes per stage ' + table[path.basename(base)].stages.map(R => R.join('').split('').filter(c => c === '.').length).join(' / ') + '; dmg.bullets per stage ' + table[path.basename(base)].bullets.join(' / '));
}
rmSync(tmp, { recursive: true, force: true });
const text = '// Written by tools/maps/door-holes.mjs (do not edit by hand). CS2\'s breakable doors (prop_door_rotating whose model has\n'
  + '// door_options damage1 … damage4): by model, the leaf\'s width w and height h (Hammer units), and for each stage (0 the whole\n'
  + '// door, 1 … 4 its damage models) which 4-unit cells of the leaf are solid — rows up from its foot, each row from the hinge\n'
  + '// out, \'#\' solid, \'.\' a hole; bullets: each stage model\'s prop_data dmg.bullets (−1: its base\'s, Door.Standard). Numbers\n'
  + '// only, as cs2-pane-rects.js. gd-doors.js reads it.\n'
  + 'export default ' + JSON.stringify(table) + ';\n';
if (DRY) console.log(text.slice(0, 2000)); else { writeFileSync(OUT, text); console.log('→ ' + OUT + ' (' + text.length + ' bytes)'); }
