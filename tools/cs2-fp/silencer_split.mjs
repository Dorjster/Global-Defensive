// silencer_split.mjs <weapon.glb> [--check <user-assets weapons/<id>.bin>]
// 1.9.2 stage 2 gap fix (ITEM 10): which triangles of CS2's USP-S / M4A1-S world model are the silencer, as a small
// rule the game can apply to the imported model (dist/weapon-models.js SILENCER_SPLIT), so other players and dropped guns
// show the gun without it when its silencer is off.
// Input: Source2Viewer-CLI's glTF export of weapons/models/usp_silencer/weapon_pist_usp_silencer.vmdl_c (or the
// M4A1-S's) with its skeleton (-d --gltf_export_format glb --gltf_export_animations --gltf_animation_list dropped).
// CS2 weights the silencer to its own bone, 'silencer' (the bone CS2 hides when the silencer is off). A triangle with a
// vertex whose heaviest bone is 'silencer' is part of it. Output (JSON): in the game's file convention (world_bin.py:
// centimetres, x and z turned half a turn, v flipped) the box round those triangles' centres, and the 128 x 128 UV cells
// that other triangles' centres in that box fall in: a triangle is the silencer when its centre is in the box and its UV
// centre is not in one of those cells (exact on CS2's own mesh: no cell holds both). Writes nothing; no mesh data leaves
// this script, only the box and the cell numbers.
// --check: apply the rule to an imported model file and compare the count (and, matched by triangle centre, each triangle).
import { readFileSync } from 'node:fs';
const G = 128;
const argv = process.argv.slice(2), ci = argv.indexOf('--check'), check = ci >= 0 ? argv.splice(ci, 2)[1] : null, src = argv[0];
const buf = readFileSync(src), jl = buf.readUInt32LE(12), g = JSON.parse(buf.slice(20, 20 + jl).toString()), bin = 20 + jl + 8;
const RD = { 5126: ['readFloatLE', 4], 5123: ['readUInt16LE', 2], 5125: ['readUInt32LE', 4], 5121: ['readUInt8', 1] }, NC = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const acc = i => { const a = g.accessors[i], v = g.bufferViews[a.bufferView], [fn, sz] = RD[a.componentType], n = NC[a.type], off = bin + (v.byteOffset || 0) + (a.byteOffset || 0), st = v.byteStride || n * sz, out = new Array(a.count);
  for (let k = 0; k < a.count; k++) { const r = new Array(n); for (let c = 0; c < n; c++) r[c] = buf[fn](off + k * st + c * sz); out[k] = r; } return out; };
const names = g.meshes.map(m => m.name || ''), tris = [];
for (const nd of g.nodes) { if (nd.mesh === undefined || !names[nd.mesh].endsWith('body_hd')) continue; if (nd.skin === undefined) throw new Error('no skeleton in the export: add --gltf_export_animations');
  const jn = g.skins[nd.skin].joints.map(j => g.nodes[j].name);
  for (const p of g.meshes[nd.mesh].primitives) { const P = acc(p.attributes.POSITION).map(([x, y, z]) => [-x * 100, y * 100, -z * 100]), U = acc(p.attributes.TEXCOORD_0).map(([u, v]) => [u, 1 - v]), I = acc(p.indices).map(r => r[0]), J = acc(p.attributes.JOINTS_0), W = acc(p.attributes.WEIGHTS_0);
    const bone = J.map((j, k) => jn[j[W[k].indexOf(Math.max(...W[k]))]]);
    for (let t = 0; t < I.length; t += 3) { const v = [I[t], I[t + 1], I[t + 2]]; tris.push({ c: [0, 1, 2].map(i => (P[v[0]][i] + P[v[1]][i] + P[v[2]][i]) / 3), u: [0, 1].map(i => (U[v[0]][i] + U[v[1]][i] + U[v[2]][i]) / 3), s: v.some(k => bone[k] === 'silencer') }); } } }
const sil = tris.filter(t => t.s), lo = [0, 1, 2].map(i => Math.min(...sil.map(t => t.c[i])) - .05), hi = [0, 1, 2].map(i => Math.max(...sil.map(t => t.c[i])) + .05);
const inBox = c => c[0] >= lo[0] && c[0] <= hi[0] && c[1] >= lo[1] && c[1] <= hi[1] && c[2] >= lo[2] && c[2] <= hi[2], cell = u => Math.min(G - 1, Math.max(0, Math.floor(u[1] * G))) * G + Math.min(G - 1, Math.max(0, Math.floor(u[0] * G)));
const keep = new Set(), silCells = new Set(); for (const t of tris) if (inBox(t.c)) (t.s ? silCells : keep).add(cell(t.u));
const mixed = [...keep].filter(k => silCells.has(k)).length, isSil = (c, u) => inBox(c) && !keep.has(cell(u));
let e = 0; for (const t of tris) if (isSil(t.c, t.u) !== t.s) e++;
const out = { tris: tris.length, silencer: sil.length, box: [lo.map(x => +x.toFixed(2)), hi.map(x => +x.toFixed(2))], grid: G, keep: [...keep].sort((a, b) => a - b), mixed, errors: e };
if (check) { const b = readFileSync(check), hl = b.readUInt32LE(0), head = JSON.parse(b.slice(4, 4 + hl).toString()); let o = 4 + hl, n = 0, total = 0, match = 0, miss = 0, amb = 0, wrong = 0;
  const key = c => c.map(x => Math.round(x * 100)).join(','), ref = new Map(); for (const t of tris) { const k = key(t.c), r = ref.get(k); ref.set(k, r === undefined || r === t.s ? t.s : 'both'); }   // ('both': a silencer and a body triangle with one centre — CS2's double faces; either answer is right)
  for (const pt of head.parts) { const f = k => { const a = new Float32Array(b.buffer.slice(b.byteOffset + o, b.byteOffset + o + k * 4)); o += k * 4; return a; }; const P = f(pt.count * 3); f(pt.count * 3); const U = f(pt.count * 2);
    for (let i = 0; i < pt.count; i += 3) { const c = [0, 1, 2].map(a => (P[i * 3 + a] + P[i * 3 + 3 + a] + P[i * 3 + 6 + a]) / 3), u = [0, 1].map(a => (U[i * 2 + a] + U[i * 2 + 2 + a] + U[i * 2 + 4 + a]) / 3), s = isSil(c, u); total++; if (s) n++; const r = ref.get(key(c)); if (r === undefined) miss++; else if (r === 'both') amb++; else if (r === s) match++; else wrong++; } }
  out.check = { file: check.split('/').pop(), tris: total, silencer: n, matchedByCentre: match, wrong, ambiguous: amb, unmatched: miss }; }
console.log(JSON.stringify(out));
