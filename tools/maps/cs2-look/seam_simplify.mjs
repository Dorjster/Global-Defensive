// seam_simplify.mjs <work dir>: a map's world simplified without opening a crack (convert_world.py SIMP=seam, GD 1.5
// mapfix3) — meshoptimizer's half-edge collapse (the player's own copy: $CS2_EXTRACT/tools/node/node_modules/meshoptimizer,
// which gltfpack came with; env MESHOPT_JS another), driven by an error bound searched for the triangle goal.
// Why: Blender's collapse moves the vertices it keeps (the quadric's best point) and protects open borders only softly —
// two pieces laid edge to edge (a curb on the road, a riser on a step, a wall's trim, an arch's voussoirs) each lose
// their own border vertices and the gap between them opens; and it collapses across the light map's chart seams, so a
// wall reads its light from another chart (the blotchy, banded light on Inferno's B site, Low). meshoptimizer never
// moves a vertex — it only drops one onto a neighbour it keeps — and where corners of different pieces, materials, UV
// or light-map charts lie at one spot (a seam) the two sides are dropped together or not at all; a spot it cannot pair
// (three charts meeting, a T-junction) is never dropped. Every kept corner keeps CS2's own position, UVs, light-map UVs
// and blend weight.
// Thin things keep their section: each piece (the triangles joined through shared spots) may take at most THIN_K × its
// thickness (its area / (π × its length): a wire's or a bar's diameter, a slab's width) of error, never less than
// THIN_MIN — wires, window bars, fence and awning tubes, rails stay round where a wall may lose 5 cm of relief.
// If the goal is out of reach at the largest error allowed (meta.emax), the smallest pieces (pebbles, bolts, leaves:
// at most meta.pruneDiag across) are left out, smallest first, until it is met — and if it still is not, the result
// stays over the goal (said in the stats: a gap is worse than a few more triangles).
// In: <dir>/meta.json { W, T, K, weights, goal, emax, thinK, thinMin, pruneDiag }, pos.f32 (W × 3, metres; equal
// floats = one spot), attr.f32 (W × K), idx.u32 (T × 3 wedges), pid.u32 (W: the wedge's spot), chunk.u32 (T: its
// square), mul.f32 (squares: how much more error a square far from the play area may take). The map is simplified
// square by square (memory: a 9M-triangle map at once would not fit WebAssembly's 4 GB); a spot used by two squares is
// locked in both, so their shared edge stays exactly as it was. Out: <dir>/out.u32 (the kept triangles, wedge
// indices); stats on stdout (JSON, one line).
import { readFileSync, writeFileSync } from 'node:fs'; import path from 'node:path'; import { pathToFileURL } from 'node:url'; import os from 'node:os';
const dir = process.argv[2]; const meta = JSON.parse(readFileSync(path.join(dir, 'meta.json'), 'utf8'));
const f32 = f => { const b = readFileSync(path.join(dir, f)); return new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4); };
const u32 = f => { const b = readFileSync(path.join(dir, f)); return new Uint32Array(b.buffer, b.byteOffset, b.byteLength / 4); };
const H = process.env.CS2_EXTRACT || path.join(os.homedir(), 'CS2-extract');
const js = process.env.MESHOPT_JS || path.join(H, 'tools/node/node_modules/meshoptimizer/meshopt_simplifier.module.js');
const { MeshoptSimplifier: S } = await import(pathToFileURL(js).href); await S.ready; S.useExperimentalFeatures = true;
const { W, T, K, weights, goal } = meta, EMAX = +meta.emax || 64, THIN_K = meta.thinK ?? .2, THIN_MIN = meta.thinMin ?? .002, PRUNE = +meta.pruneDiag || 0, ELONG = meta.elong ?? 8;
const pos = f32('pos.f32'), attr = f32('attr.f32'), idx = u32('idx.u32'), pid = u32('pid.u32'), chunk = u32('chunk.u32'), mul = f32('mul.f32'), C = mul.length;
const t0 = Date.now();
// pieces: union-find over spots, through the triangles
let P = 0; for (let w = 0; w < W; w++) if (pid[w] + 1 > P) P = pid[w] + 1;
const par = new Int32Array(P); for (let i = 0; i < P; i++) par[i] = i;
const find = x => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
for (let t = 0; t < T; t++) { const a = find(pid[idx[t * 3]]), b = find(pid[idx[t * 3 + 1]]), c = find(pid[idx[t * 3 + 2]]); if (b !== a) par[b] = a; if (c !== a && find(c) !== a) par[find(c)] = a; }
const spotPos = new Float32Array(P * 3); for (let w = 0; w < W; w++) spotPos.set(pos.subarray(w * 3, w * 3 + 3), pid[w] * 3);
const compOf = new Int32Array(P).fill(-1); let NC = 0; const triComp = new Int32Array(T);
for (let t = 0; t < T; t++) { const r = find(pid[idx[t * 3]]); if (compOf[r] < 0) compOf[r] = NC++; triComp[t] = compOf[r]; }
const area = new Float64Array(NC), lo = new Float32Array(NC * 3).fill(1e30), hi = new Float32Array(NC * 3).fill(-1e30), srcTris = new Uint32Array(NC);
for (let t = 0; t < T; t++) { const c = triComp[t], a = idx[t * 3] * 3, b = idx[t * 3 + 1] * 3, d = idx[t * 3 + 2] * 3; srcTris[c]++;
  const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[d] - pos[a], vy = pos[d + 1] - pos[a + 1], vz = pos[d + 2] - pos[a + 2];
  area[c] += .5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
  for (const q of [a, b, d]) for (let k = 0; k < 3; k++) { const v = pos[q + k]; if (v < lo[c * 3 + k]) lo[c * 3 + k] = v; if (v > hi[c * 3 + k]) hi[c * 3 + k] = v; } }
// (open edges: a lattice — a chain-link fence's wires, a grate, window bars as one piece — is thin where its pieces are,
// not across its whole frame: its thickness is also 2 × its area / its open edges' length, the strips' own width)
const border = new Float64Array(NC); { const K2 = new Float64Array(T * 3); let e = 0;
  for (let t = 0; t < T; t++) for (let k = 0; k < 3; k++) { const a = pid[idx[t * 3 + k]], b = pid[idx[t * 3 + (k + 1) % 3]]; K2[e++] = a < b ? a * P + b : b * P + a; }
  K2.sort(); for (let i = 0; i < K2.length; ) { let j = i + 1; while (j < K2.length && K2[j] === K2[i]) j++; if (j - i === 1) { const a = Math.floor(K2[i] / P), b = K2[i] - a * P;
      const c = compOf[find(a)]; border[c] += Math.hypot(...[0, 1, 2].map(k => spotPos[a * 3 + k] - spotPos[b * 3 + k])); } i = j; } }
const diag = new Float32Array(NC), cap = new Float32Array(NC);
for (let c = 0; c < NC; c++) { diag[c] = Math.hypot(hi[c * 3] - lo[c * 3], hi[c * 3 + 1] - lo[c * 3 + 1], hi[c * 3 + 2] - lo[c * 3 + 2]); { const th = Math.min(area[c] / (Math.PI * Math.max(diag[c], 1e-6)), border[c] > 0 ? 2 * area[c] / border[c] : 1e9); cap[c] = diag[c] > ELONG * th ? Math.max(THIN_MIN, THIN_K * th) : 1e9; } }
// the groups: a square × a band of the pieces' error caps (√2 apart, the band's lower bound used: never above a piece's own)
const band = c => cap[c] > 1e8 ? 63 : Math.min(40, Math.max(0, Math.floor(2 * Math.log2(cap[c] / THIN_MIN)))), bandCap = b => b === 63 ? 1e9 : THIN_MIN * Math.pow(2, b / 2);
const owner = new Int32Array(P).fill(-1);
for (let t = 0; t < T; t++) { const c = chunk[t]; for (let k = 0; k < 3; k++) { const p = pid[idx[t * 3 + k]]; owner[p] = owner[p] === -1 ? c : owner[p] === c ? c : -2; } }
const gkey = new Map(), gtris = []; for (let t = 0; t < T; t++) { const key = chunk[t] * 64 + band(triComp[t]); let g = gkey.get(key); if (g === undefined) { g = gtris.length; gkey.set(key, g); gtris.push([]); } gtris[g].push(t); }
const parts = []; let lockedN = 0;
for (const [key, g] of gkey) { const L = gtris[g], c = Math.floor(key / 64), b = key % 64, local = new Map(), back = [], I = new Uint32Array(L.length * 3);
  for (let j = 0; j < L.length; j++) for (let k = 0; k < 3; k++) { const w = idx[L[j] * 3 + k]; let l = local.get(w); if (l === undefined) { l = back.length; local.set(w, l); back.push(w); } I[j * 3 + k] = l; }
  const n = back.length, p3 = new Float32Array(n * 3), a = new Float32Array(Math.max(1, n * K)), lock = new Uint8Array(n);
  for (let l = 0; l < n; l++) { const w = back[l]; p3.set(pos.subarray(w * 3, w * 3 + 3), l * 3); if (K) a.set(attr.subarray(w * K, w * K + K), l * K); if (owner[pid[w]] === -2) { lock[l] = 1; lockedN++; } }
  parts.push({ I, p3, a, lock, back, m: mul[c], cap: bandCap(b) }); gtris[g] = null; }
const flags = ['ErrorAbsolute'];
if (process.env.BANDS) { const h = {}; for (let c = 0; c < NC; c++) { const b = band(c); h[b] = (h[b] || 0) + srcTris[c]; } console.log('bands', JSON.stringify(Object.entries(h).map(([b, n]) => [+bandCap(+b).toFixed(4), n]))); }
const run = (E, keep) => { let sum = 0; const outs = keep ? [] : null;
  for (const q of parts) { const e = Math.min(E * q.m, q.cap); const [r] = e <= 0 ? [q.I] : S.simplifyWithAttributes(q.I, q.p3, 3, q.a, K, weights, q.lock, 0, e, flags); sum += r.length / 3; if (keep) outs.push([q, r]); }
  return { sum, outs }; };
if (process.env.SWEEP) { for (const E of process.env.SWEEP.split(',').map(Number)) console.log('sweep', E, run(E).sum); process.exit(0); }
// the error bound for the goal: bisected on its log (each run is every group once), never above EMAX
let lo_ = 1e-5, hi_ = EMAX, runs = 1, best;
if (run(lo_).sum <= goal) hi_ = lo_;
else if (run(hi_).sum > goal) runs++;
else { runs++; for (let i = 0; i < 24 && hi_ / lo_ > 1.02; i++) { const m = Math.sqrt(lo_ * hi_), s = run(m).sum; runs++; if (s > goal) lo_ = m; else { hi_ = m; if (s >= goal * .99) break; } } }
best = run(hi_, true);
let tris = []; for (const [q, r] of best.outs) for (let i = 0; i < r.length; i++) tris.push(q.back[r[i]]);
let kept = tris.length / 3, pruned = 0, prunedTris = 0;
if (kept > goal && PRUNE > 0) {   // still over at EMAX: the smallest pieces left out, smallest first
  const tc = new Int32Array(kept); const keptOf = new Uint32Array(NC); for (let t = 0; t < kept; t++) { const c = compOf[find(pid[tris[t * 3]])]; tc[t] = c; keptOf[c]++; }
  const order = []; for (let c = 0; c < NC; c++) if (keptOf[c] && diag[c] < PRUNE) order.push(c); order.sort((x, y) => diag[x] - diag[y]);
  const drop = new Uint8Array(NC); let over = kept - goal;
  for (const c of order) { if (over <= 0) break; drop[c] = 1; over -= keptOf[c]; pruned++; prunedTris += keptOf[c]; }
  const t2 = []; for (let t = 0; t < kept; t++) if (!drop[tc[t]]) t2.push(tris[t * 3], tris[t * 3 + 1], tris[t * 3 + 2]); tris = t2; kept = tris.length / 3;
}
writeFileSync(path.join(dir, 'out.u32'), Buffer.from(new Uint32Array(tris).buffer));
console.log(JSON.stringify({ triangles: T, kept, goal, error: hi_, over: kept > goal, pieces: NC, pruned, prunedTris, groups: parts.length, locked: lockedN, runs, s: Math.round((Date.now() - t0) / 1000) }));
