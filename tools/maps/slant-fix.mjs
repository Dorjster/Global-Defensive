// 1.9.4 doors — CS2's slabs on the slant (door leaves stood open, their player clips round them) in map files made before
// it. The importer (import-cs2-map.mjs → dist/mesh-solids.js thinCols) makes every slanted steep face with nothing solid
// 10 units behind it solid on all four lines of each 16-unit column it crosses — for one-face shells (Mirage's Side Alley
// buildings), which the columns' two-lines-of-four rule left open. A slab 6 to 10 units thick got the same, though its
// own lines already hold it: Dust II's long-door leaves (a 9.4-unit player clip round each, ≈ 31° and 38°) stood 8–28
// units proud of their faces, and the way between them — 43 units for CS2's hull — was 4 to 12 (the report "Dust II long
// doors are blocked"). A face is thin enough for that only with nothing solid THIN_BACK (6) units behind it.
// This finds the stretches the old rule (10) added that THIN_BACK doesn't — per line (x, y ≡ 4 mod 8), Hammer units —
// and writes them into dist/cs-maps/cs2-slant-fix.js with the map file's grid (cs2-map.js takes them out of the
// file's players' lines on load, for that file only). Numbers only (where CS2's collision is), as cs2-pane-rects.js.
//   node tools/maps/slant-fix.mjs <id> [export dir]     (export dir: ~/CS2-extract/export/<id> by default)
//   node tools/maps/slant-fix.mjs <id> --dry           (print, don't write)
import { readFileSync, writeFileSync, existsSync } from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { fileURLToPath } from 'node:url';
import { meshSolids } from '../../dist/mesh-solids.js';
import { readGlb, attrFlags, NOPLAYER } from './phys-surfaces.mjs';
export const THIN_BACK = 6;
const repo = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const args = process.argv.slice(2), id = args[0], dry = args.includes('--dry'), dir = args.find((a, i) => i > 0 && !a.startsWith('--')) || path.join(os.homedir(), 'CS2-extract', 'export', id || '');
if (!id || !existsSync(path.join(dir, 'world_physics_physics.glb'))) { console.log('usage: node tools/maps/slant-fix.mjs <id> [export dir] [--dry]   (needs world_physics_physics.glb there)'); process.exit(1); }
// The players' soup, as the importer joins it (its world without the triangles CS2 makes not solid to players, grenade
// clips and ladders out; its solid entities placed as Source does).
const meshes = readGlb(path.join(dir, 'world_physics_physics.glb')); attrFlags(meshes, dir).forEach((F, i) => { meshes[i].attr = F; });
const without = m => { const F = m.attr; if (!F || !F.some(f => f & NOPLAYER)) return m; const keep = []; for (let t = 0; t < F.length; t++) if (!(F[t] & NOPLAYER)) keep.push(m.idx[t * 3], m.idx[t * 3 + 1], m.idx[t * 3 + 2]); return { name: m.name, pos: m.pos, idx: Uint32Array.from(keep) }; };
const angleMatrix = ([p, y, r]) => { const [sp, cp, sy, cy, sr, cr] = [p, p, y, y, r, r].map((a, i) => (i % 2 ? Math.cos : Math.sin)(a * Math.PI / 180)); return [cp * cy, sp * sr * cy - cr * sy, sp * cr * cy + sr * sy, cp * sy, sp * sr * sy + cr * cy, sp * cr * sy - sr * cy, -sp, sr * cp, cr * cp]; };
const placed = (list, e) => { const M = angleMatrix(e.angles), [ox, oy, oz] = e.origin, [kx, ky, kz] = e.scale || [1, 1, 1];
  return list.map(m => { const pos = new Float32Array(m.pos.length); for (let i = 0; i < pos.length; i += 3) { const x = m.pos[i] * kx, y = m.pos[i + 1] * ky, z = m.pos[i + 2] * kz; pos[i] = M[0] * x + M[1] * y + M[2] * z + ox; pos[i + 1] = M[3] * x + M[4] * y + M[5] * z + oy; pos[i + 2] = M[6] * x + M[7] * y + M[8] * z + oz; } return { name: m.name, pos, idx: m.idx }; }); };
const ents = existsSync(path.join(dir, 'entities.json')) ? JSON.parse(readFileSync(path.join(dir, 'entities.json'), 'utf8')) : [];
const solidEnts = ents.filter(e => e.kind === 'solid' && e.physics && existsSync(e.physics)).flatMap(e => placed(readGlb(e.physics), e));
const list = [...meshes.filter(m => !/grenadeclip|ladder/.test(m.name)).map(without), ...solidEnts.filter(m => !/grenadeclip/.test(m.name))];
const n = list.reduce((s, m) => s + m.pos.length, 0), pos = new Float32Array(n), idx = new Uint32Array(list.reduce((s, m) => s + m.idx.length, 0)); { let po = 0, io = 0; for (const m of list) { pos.set(m.pos, po); for (let k = 0; k < m.idx.length; k++) idx[io + k] = m.idx[k] + po / 3; po += m.pos.length; io += m.idx.length; } }
// Closed pieces and open sheets (as the importer's openFlags).
function openFlags() { const nt = idx.length / 3, weld = new Map(), vid = new Uint32Array(pos.length / 3);
  for (let v = 0; v < vid.length; v++) { const k = Math.round(pos[v * 3] * 20) + ',' + Math.round(pos[v * 3 + 1] * 20) + ',' + Math.round(pos[v * 3 + 2] * 20); let w = weld.get(k); if (w === undefined) { w = weld.size; weld.set(k, w); } vid[v] = w; }
  const parent = new Uint32Array(nt).map((_, i) => i), find = i => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; }, edges = new Map();
  for (let t = 0; t < nt; t++) for (let e = 0; e < 3; e++) { const a = vid[idx[t * 3 + e]], b = vid[idx[t * 3 + (e + 1) % 3]]; if (a === b) continue; const k = a < b ? a * 4294967296 + b : b * 4294967296 + a; const prev = edges.get(k);
    if (prev === undefined) edges.set(k, t); else { if (prev >= 0) { const ra = find(prev), rb = find(t); if (ra !== rb) parent[ra] = rb; } edges.set(k, prev >= 0 ? -1 - prev : prev - nt * 2); } }
  const bad = new Set(); for (const [, v] of edges) if (v >= 0 || v < -nt) { if (v >= 0) bad.add(find(v)); else bad.add(find(-1 - ((-v - 1) % nt))); }
  const open = new Uint8Array(nt), piece = new Int32Array(nt); for (let t = 0; t < nt; t++) { piece[t] = find(t); if (bad.has(piece[t])) open[t] = 1; } return { open, piece }; }
const F = openFlags(), t0 = Date.now();
const OLD = meshSolids(pos, idx, 64, F.open, F.piece, 8, 4, null, false, true, 10), NEW = meshSolids(pos, idx, 64, F.open, F.piece, 8, 4, null, false, true, THIN_BACK);
// The lines: the map file's grid (user-maps / the app's maps folder) — else the soup's bounds.
let G = null, NV = 0; try { const { mapFile } = await import(path.join(repo, 'tests', 'lib', 'maps-dir.mjs')); const f = mapFile(id); if (f) { const b = f.buf, hl = b.readUInt32LE(8); G = JSON.parse(b.subarray(12, 12 + hl).toString()).grid; const o = 12 + hl + (4 - hl % 4) % 4, n = G.cols * G.rows + 1; NV = b.readUInt32LE(o + (n - 1) * 4); } } catch {}
if (!G) { console.log('no converted map file for ' + id + ' (the table is made for one): user-maps/, $GD_MAPS or the app\'s maps folder'); process.exit(1); }
let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (let i = 0; i < pos.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], pos[i + k]); hi[k] = Math.max(hi[k], pos[i + k]); }
const x0 = G ? G.x0 : Math.floor(lo[0] / 8) * 8 + 4, y0 = G ? G.y0 : Math.floor(lo[1] / 8) * 8 + 4, cols = G ? G.cols : Math.ceil((hi[0] - x0) / 8) + 1, rows = G ? G.rows : Math.ceil((hi[1] - y0) / 8) + 1, Z0 = lo[2] - 8, Z1 = hi[2] + 8;
// old − new on each line: the stretches only the old thin rule made (≥ 1 unit).
const minus = (A, B) => { const out = []; for (const [a, b] of A) { let segs = [[a, b]]; for (const [c, d] of B) segs = segs.flatMap(([p, q]) => d <= p || c >= q ? [[p, q]] : [...(c > p ? [[p, c]] : []), ...(d < q ? [[d, q]] : [])]); for (const s of segs) if (s[1] - s[0] >= 1) out.push(s); } return out; };
const fix = []; let lines = 0;
for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const x = x0 + c * 8, y = y0 + r * 8; if (x < lo[0] - 8 || x > hi[0] + 8 || y < lo[1] - 8 || y > hi[1] + 8) continue;
  const A = OLD.solidSpans(x, y, Z0, Z1); if (!A.length) continue; const d = minus(A, NEW.solidSpans(x, y, Z0, Z1)); if (!d.length) continue; lines++;
  fix.push([x, y, ...d.flatMap(([a, b]) => [Math.floor(a * 2) / 2, Math.ceil(b * 2) / 2])]); }
// (a column the new rule leaves one solid line of at some height — a slab's end, or a post a few units across: the
// builder's columns are solid where two of their four lines are, so it would go. There the old rule's stretch stays on
// one more line of the column, beside the lone one and toward the rest of the slab (the one with more solid lines round
// it): the column keeps a half box, never the whole column, and nothing CS2 stops a body at can be walked through.)
const colOf = v => Math.floor(v / 16), byCol = new Map(), at = new Map(); for (const f of fix) { at.set(f[0] + ',' + f[1], f); const k = colOf(f[0]) + ',' + colOf(f[1]); (byCol.get(k) || byCol.set(k, []).get(k)).push(f); }
const solidAt = (x, y, z) => NEW.solidSpans(x, y, z - .5, z + .5).length > 0;
let kept = 0;
for (const [k, L] of byCol) { const [cx, cy] = k.split(',').map(Number), xs = [cx * 16 + 4, cx * 16 + 12], ys = [cy * 16 + 4, cy * 16 + 12], keepAt = new Map();
  const zs = new Set(); for (const f of L) for (let q = 2; q + 1 < f.length; q += 2) for (let z = Math.ceil(f[q]) + 1; z < f[q + 1]; z += 4) zs.add(z);
  for (const z of zs) { const on = []; for (const x of xs) for (const y of ys) if (solidAt(x, y, z)) on.push([x, y]); if (on.length !== 1) continue;
    const [lx, ly] = on[0], ps = [[lx === xs[0] ? xs[1] : xs[0], ly], [lx, ly === ys[0] ? ys[1] : ys[0]]];
    const score = ([px, py]) => { let c = 0; for (let dx = -8; dx <= 8; dx += 8) for (let dy = -8; dy <= 8; dy += 8) if ((dx || dy) && !(px + dx === lx && py + dy === ly) && solidAt(px + dx, py + dy, z)) c++; return c; };
    const p = score(ps[1]) > score(ps[0]) ? ps[1] : ps[0], key = p[0] + ',' + p[1]; (keepAt.get(key) || keepAt.set(key, []).get(key)).push(z); }
  for (const [key, Z] of keepAt) { const f = at.get(key); if (!f) continue; const keep = [f[0], f[1]];
    for (let q = 2; q + 1 < f.length; q += 2) { if (Z.some(z => z > f[q] && z < f[q + 1])) { kept++; continue; } keep.push(f[q], f[q + 1]); } f.length = 0; f.push(...keep); } }
for (let i = fix.length - 1; i >= 0; i--) if (fix[i].length <= 2) fix.splice(i, 1);
lines = fix.length; console.log(`  ${kept} stretches kept beside a column's lone solid line`);
console.log(`${id}: ${lines} lines with stretches only the old thin rule made (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
if (dry) { console.log(JSON.stringify(fix.slice(0, 20))); process.exit(0); }
const out = path.join(repo, 'dist', 'cs-maps', 'cs2-slant-fix.js'); let all = {}; if (existsSync(out)) { const m = /export default (\{[\s\S]*\});\s*$/.exec(readFileSync(out, 'utf8')); if (m) all = JSON.parse(m[1]); }
all[id] = { g: [G.x0, G.y0, G.cols, G.rows, NV], l: fix };   // (g: the file it is for — its grid and its players' stretch count)
writeFileSync(out, `// Written by tools/maps/slant-fix.mjs (do not edit by hand). For each CS2 map: [x, y, bottom, top, …] — on the players'\n// line through (x, y) (Hammer units), the stretches the map file (g: its grid x0, y0, cols, rows and players' stretch count)\n// has only from the importer's thin-wall rule (a slab 6–10 units thick on the slant made solid a whole column round it). cs2-map.js slantFix.\n// Numbers only, as cs2-pane-rects.js.\nexport default ${JSON.stringify(all)};\n`);
console.log('wrote ' + path.relative(repo, out) + ' (' + Object.entries(all).map(([k, v]) => k + ' ' + (v.l || v).length).join(', ') + ')');
