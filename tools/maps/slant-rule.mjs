// 1.9.4 doors — the players' thin-wall rule for slabs on the slant, shared by the importer (import-cs2-map.mjs grid():
// every map file it writes from now on) and tools/maps/slant-fix.mjs (the load-time table for files made before it).
// The solid test (dist/mesh-solids.js thinCols) makes a slanted steep face with nothing solid `thinBack` units behind it
// solid on all four lines of each 16-unit column it crosses — for one-face shells (Mirage's Side Alley buildings), which
// the columns' two-lines-of-four rule left open. With 10 units a slab 6 to 10 thick got the same, though its own lines
// already hold it: Dust II's long-door leaves (a 9.4-unit player clip round each, ≈ 31° and 38°) stood 8–28 units proud
// of their faces, and the way between them — 43 units for CS2's hull — was 4 to 12. THIN_BACK (6) is the rule now.
// slantDiff: per line, the stretches the old rule (10) adds that THIN_BACK doesn't, less what a column keeps beside its
// lone solid line (below). The players' lines are the old rule's less these.
import { readFileSync, existsSync } from 'node:fs'; import path from 'node:path';
import { meshSolids } from '../../dist/mesh-solids.js';
import { readGlb, attrFlags, NOPLAYER } from './phys-surfaces.mjs';
export const THIN_BACK = 6, OLD_THIN_BACK = 10;
// old − new on one line: the stretches only the old rule made (≥ 1 unit), on half units.
const minus = (A, B) => { const out = []; for (const [a, b] of A) { let segs = [[a, b]]; for (const [c, d] of B) segs = segs.flatMap(([p, q]) => d <= p || c >= q ? [[p, q]] : [...(c > p ? [[p, c]] : []), ...(d < q ? [[d, q]] : [])]); for (const s of segs) if (s[1] - s[0] >= 1) out.push(s); } return out; };
// OLD, NEW: meshSolids(…, thinCols true, OLD_THIN_BACK / THIN_BACK); G: the lines (x0, y0, cols, rows — x0 + c·8);
// lo, hi: the soup's bounds (lines further than 8 units out are skipped); Z0, Z1: the heights looked at.
// Returns [[x, y, bottom, top, …], …] (Hammer units) — the format of dist/cs-maps/cs2-slant-fix.js.
export function slantDiff(OLD, NEW, G, lo, hi, Z0, Z1) {
  const fix = [];
  for (let r = 0; r < G.rows; r++) for (let c = 0; c < G.cols; c++) { const x = G.x0 + c * 8, y = G.y0 + r * 8; if (x < lo[0] - 8 || x > hi[0] + 8 || y < lo[1] - 8 || y > hi[1] + 8) continue;
    const A = OLD.solidSpans(x, y, Z0, Z1); if (!A.length) continue; const d = minus(A, NEW.solidSpans(x, y, Z0, Z1)); if (!d.length) continue;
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
  fix.kept = kept; return fix;
}
// The old rule's solid test less the diff: a solid test (solidSpans only) whose lines listed in `fix` lose those
// stretches — each span keeps its third value (its surface group). Lines not listed are OLD's as they were.
export function lessSlant(OLD, fix) {
  const by = slantByLine(fix);
  return { ...OLD, solidSpans(x, y, z0, z1) { const sp = OLD.solidSpans(x, y, z0, z1), f = by.get(x + ',' + y); return f ? cutLine(sp, f) : sp; } };
}
// The diff by line ("x,y" → its entry), and one line's stretches [[bottom, top, …], …] less an entry's — what
// cs2-map.js slantFix does to a stored line on load (the importer does it to each players' line as it writes it, after
// everything else it does to the line, so a file it writes holds exactly the lines an older file holds with the table).
export const slantByLine = fix => { const by = new Map(); for (const f of fix) by.set(f[0] + ',' + f[1], f); return by; };
export function cutLine(sp, f) {
  let out = sp; for (let q = 2; q + 1 < f.length; q += 2) { const c = f[q], d = f[q + 1], nx = [];
    for (const s of out) { const [p, r] = s; if (d <= p || c >= r) { nx.push(s); continue; } if (c > p) nx.push([p, c, ...s.slice(2)]); if (d < r) nx.push([d, r, ...s.slice(2)]); }
    out = nx; }
  return out;
}

// The table and the importer find the stretches alike: slantTable(export dir, the map file's grid) — the players' soup
// built here, the same for both (b16 doors r3: the importer's own soup, its window panes taken out, opened 14 lines on
// Anubis and 226 on Overpass the table keeps — one of them at floor height inside CS2's player clip; with this soup a
// file made now holds the very lines an older file holds with the table). Returns slantDiff's list (fix.kept: see there).
export function slantTable(dir, G) {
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
  const F = openFlags(), OLD = meshSolids(pos, idx, 64, F.open, F.piece, 8, 4, null, false, true, OLD_THIN_BACK), NEW = meshSolids(pos, idx, 64, F.open, F.piece, 8, 4, null, false, true, THIN_BACK);
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (let i = 0; i < pos.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], pos[i + k]); hi[k] = Math.max(hi[k], pos[i + k]); }
  return slantDiff(OLD, NEW, G, lo, hi, lo[2] - 8, hi[2] + 8);
}
