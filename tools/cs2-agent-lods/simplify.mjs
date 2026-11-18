// Mesh simplification for the agents' levels of detail (1.9.2 ITEM 14): quadric-error half-edge collapse (Garland &
// Heckbert's error, each collapse moving a vertex ONTO a neighbour that already exists). Only the index list changes: a
// level of detail is a new triangle list over the SAME vertices, so it shares the original's vertex buffers (positions,
// normals, UVs, skin joints and weights — exact, never interpolated) and costs only its indices.
//   • a vertex on an open edge (the mesh's border, a UV seam, a material border: each side has its own vertices, so the
//     seam is an open edge in each triangle list) never moves — no cracks, no seams opening;
//   • a collapse that would turn any remaining triangle over by more than 60° (or make it degenerate) is refused;
//   • joining vertices that different bones drive costs extra (skinWeight similarity), so joints keep their shape.
// simplify({ pos, idx, joints?, weights?, skinCost? }, targetTris) → { idx: Uint32Array, tris, error } (error: the largest
// quadric error accepted — squared distance units).

class Heap {   // binary min-heap of [cost, u, v, stamp]
  constructor() { this.a = []; }
  push(e) { const a = this.a; a.push(e); let i = a.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (a[p][0] <= a[i][0]) break; [a[p], a[i]] = [a[i], a[p]]; i = p; } }
  pop() { const a = this.a, top = a[0], last = a.pop(); if (a.length) { a[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < a.length && a[l][0] < a[m][0]) m = l; if (r < a.length && a[r][0] < a[m][0]) m = r; if (m === i) break; [a[m], a[i]] = [a[i], a[m]]; i = m; } } return top; }
  get size() { return this.a.length; }
}

export function simplify({ pos, idx, joints = null, weights = null, skinCost = 0 }, targetTris) {
  const nv = pos.length / 3, nt = idx.length / 3, tri = Int32Array.from(idx), alive = new Uint8Array(nt).fill(1), dead = new Uint8Array(nv);
  const adj = Array.from({ length: nv }, () => []); for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) adj[tri[t * 3 + k]].push(t);
  // open edges → locked vertices
  const ek = (a, b) => a < b ? a * nv + b : b * nv + a, ecount = new Map();
  for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) { const e = ek(tri[t * 3 + k], tri[t * 3 + (k + 1) % 3]); ecount.set(e, (ecount.get(e) || 0) + 1); }
  const locked = new Uint8Array(nv); for (const [e, c] of ecount) if (c !== 2) { locked[Math.floor(e / nv)] = 1; locked[e % nv] = 1; }
  // quadrics (10 numbers: the symmetric 4×4 of the planes through each vertex's triangles)
  const Q = new Float64Array(nv * 10), nrm = (t, out, sub = -1, rep = -1) => { const i0 = tri[t * 3] === sub ? rep : tri[t * 3], i1 = tri[t * 3 + 1] === sub ? rep : tri[t * 3 + 1], i2 = tri[t * 3 + 2] === sub ? rep : tri[t * 3 + 2];
    const ax = pos[i1 * 3] - pos[i0 * 3], ay = pos[i1 * 3 + 1] - pos[i0 * 3 + 1], az = pos[i1 * 3 + 2] - pos[i0 * 3 + 2], bx = pos[i2 * 3] - pos[i0 * 3], by = pos[i2 * 3 + 1] - pos[i0 * 3 + 1], bz = pos[i2 * 3 + 2] - pos[i0 * 3 + 2];
    out[0] = ay * bz - az * by; out[1] = az * bx - ax * bz; out[2] = ax * by - ay * bx; out[3] = Math.hypot(out[0], out[1], out[2]); return out; };
  const N = new Float64Array(4), N2 = new Float64Array(4);
  for (let t = 0; t < nt; t++) { nrm(t, N); if (!(N[3] > 0)) continue; const a = N[0] / N[3], b = N[1] / N[3], c = N[2] / N[3], i0 = tri[t * 3], d = -(a * pos[i0 * 3] + b * pos[i0 * 3 + 1] + c * pos[i0 * 3 + 2]);
    const q = [a * a, a * b, a * c, a * d, b * b, b * c, b * d, c * c, c * d, d * d]; for (let k = 0; k < 3; k++) { const v = tri[t * 3 + k]; for (let j = 0; j < 10; j++) Q[v * 10 + j] += q[j]; } }
  const qerr = (u, v, x, y, z) => { let e = 0; for (const w of [u, v]) { const o = w * 10; e += Q[o] * x * x + 2 * Q[o + 1] * x * y + 2 * Q[o + 2] * x * z + 2 * Q[o + 3] * x + Q[o + 4] * y * y + 2 * Q[o + 5] * y * z + 2 * Q[o + 6] * y + Q[o + 7] * z * z + 2 * Q[o + 8] * z + Q[o + 9]; } return Math.max(0, e); };
  const sim = (u, v) => { if (!joints || !weights) return 1; let s = 0; for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) if (joints[u * 4 + a] === joints[v * 4 + b]) s += Math.min(weights[u * 4 + a], weights[v * 4 + b]); return Math.min(1, s); };
  const stamp = new Uint32Array(nv), cost = (u, v) => qerr(u, v, pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]) + skinCost * (1 - sim(u, v));
  const heap = new Heap(), pushVert = u => { if (dead[u] || locked[u]) return; stamp[u]++; const seen = new Set(); for (const t of adj[u]) if (alive[t]) for (let k = 0; k < 3; k++) { const v = tri[t * 3 + k]; if (v !== u && !seen.has(v)) { seen.add(v); heap.push([cost(u, v), u, v, stamp[u]]); } } };
  for (let u = 0; u < nv; u++) pushVert(u);
  let tris = nt, error = 0; const COS = Math.cos(Math.PI / 3);
  while (tris > targetTris && heap.size) {
    const [c, u, v, st] = heap.pop(); if (dead[u] || dead[v] || st !== stamp[u] || locked[u]) continue;
    // refuse flips and slivers
    let ok = true, gone = 0; for (const t of adj[u]) { if (!alive[t]) continue; const hasV = tri[t * 3] === v || tri[t * 3 + 1] === v || tri[t * 3 + 2] === v; if (hasV) { gone++; continue; }
      nrm(t, N); nrm(t, N2, u, v); if (!(N2[3] > 1e-12) || (N[0] * N2[0] + N[1] * N2[1] + N[2] * N2[2]) < COS * N[3] * N2[3]) { ok = false; break; } }
    if (!ok || !gone) continue;   // (no shared triangle: not an edge any more)
    error = Math.max(error, c);
    for (const t of adj[u]) { if (!alive[t]) continue; const hasV = tri[t * 3] === v || tri[t * 3 + 1] === v || tri[t * 3 + 2] === v;
      if (hasV) { alive[t] = 0; tris--; } else { for (let k = 0; k < 3; k++) if (tri[t * 3 + k] === u) tri[t * 3 + k] = v; adj[v].push(t); } }
    dead[u] = 1; adj[u] = []; for (let j = 0; j < 10; j++) Q[v * 10 + j] += Q[u * 10 + j];
    adj[v] = adj[v].filter(t => alive[t]); const ring = new Set(); for (const t of adj[v]) for (let k = 0; k < 3; k++) ring.add(tri[t * 3 + k]); for (const w of ring) pushVert(w);
  }
  const out = []; for (let t = 0; t < nt; t++) if (alive[t]) out.push(tri[t * 3], tri[t * 3 + 1], tri[t * 3 + 2]);
  return { idx: Uint32Array.from(out), tris: out.length / 3, error };
}
