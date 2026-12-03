// A CS2 map's grenade collision as triangles (the map file's nadeMesh section: tools/maps/nade-mesh.mjs) — grenades
// bounce off CS2's real surfaces: thin walls, slanted roofs, rails, ledges and corners as they are (arena-nades.js).
// contact(x, y, z, r, out): does a ball of radius r at (x, y, z) (Hammer units) touch a surface? out = [nx, ny, nz,
// depth]: the way out from the nearest surface point (a face's own direction on a face, round at an edge or a corner)
// and how far in (b13: a triangle whose sight byte is 2 stops sight only — CS2's collision attribute that keeps thrown
// grenades out, on an opaque surface: no contact and no plain first / blocked, only the sightOnly ones). r < 0 (v53 LINEUPS): a BOX of half-size −r instead — Source's grenade hull (boxAt below; contactBox). blocked(ax, ay, az, bx, by, bz, sightOnly): does the segment a→b cross a surface (sightOnly: only
// those that stop sight — a flash's light passes grenade clips, fences, grates and glass)? first(…): where a→b first
// crosses one (bullets: arena-maps.js). Pure, allocation-free (a fixed stack); the host and every client get the same answer.
// v53 LINEUPS (scratchpad lineups/harness2.mjs: all 366 public lineups replayed):
//  · faceOf(out): the face normal of the triangle the last contact touched — arena-nades.js picks the way out of a
//    Source box hull from it (an edge or a corner never gives a rounded normal — see boxWayOut there).
//  · windowPanes(nadeMesh): CS2's window panes, found in the grenade triangles — cs2-map.js turns each into a breakable
//    glass pane at load (CS2's collision property "window" is "Solid but does not block light or LOS", interact_exclude
//    empty: solid to grenades — scripts/collision_properties.txt; the props break — their break pieces, e.g.
//    models/props/de_nuke/windows/nuke_window_84x68/piece.vmdl_c, are in the install's file list). A grenade then
//    breaks the pane for everyone and flies on through at Source's 0.4 (arena-nades.js GLASS_KEEP), as bullets break it.
//    The map file keeps no collision layer per triangle, so the panes are found by shape, a FITTED rule: a see-through
//    (sight 0) closed box of 12 triangles, at most WIN_THIN thick, 20–100 units on its other sides — CS2's prop windows
//    are 0.5 units thick (nuke_window_84x68, anubis_window_42x80 / 38x26); the thinnest grenade clip, fence or grate box
//    that wide on the seven maps is 1.0 (thinner ones are rods or strips under 20). Nuke: 8 panes, Anubis: 15, the
//    other five maps none. Returns null, or { tri: a copy without the panes' triangles (the file's bytes untouched),
//    boxes: [[minX minY minZ maxX maxY maxZ], …] in Hammer units }. Once, at load.
const WIN_THIN = .7, WIN_MIN = 20, WIN_MAX = 100;   // (units; 0.7: 0.5 plus the file's 16-bit rounding — up to 0.19 a corner on Nuke)
export function windowPanes({ o, s, tri, sight }) {
  if (!sight || !tri) return null; const T = tri.length / 9 | 0, key = new Map(), up = new Int32Array(T).fill(-1), find = x => { while (up[x] !== x) x = up[x] = up[up[x]]; return x; };
  for (let t = 0; t < T; t++) { if (sight[t]) continue; up[t] = t;
    for (let c = 0; c < 3; c++) { const k = t * 9 + c * 3, v = tri[k] + tri[k + 1] * 65536 + tri[k + 2] * 4294967296, q = key.get(v); if (q === undefined) key.set(v, t); else { const a = find(q), b = find(t); if (a !== b) up[b] = a; } } }
  const groups = new Map(); for (let t = 0; t < T; t++) { if (up[t] < 0) continue; const r = find(t); let g = groups.get(r); if (!g) groups.set(r, g = []); if (g.length <= 12) g.push(t); }
  let out = null; const boxes = [];
  for (const g of groups.values()) { if (g.length !== 12) continue; const V = new Map(); for (const t of g) for (let c = 0; c < 3; c++) { const k = t * 9 + c * 3; V.set(tri[k] + tri[k + 1] * 65536 + tri[k + 2] * 4294967296, [tri[k] * s[0], tri[k + 1] * s[1], tri[k + 2] * s[2]]); }
    if (V.size !== 8) continue; const P = [...V.values()], ext = [];
    for (const t of g) { const k = t * 9, a = [tri[k] * s[0], tri[k + 1] * s[1], tri[k + 2] * s[2]], u = [tri[k + 3] * s[0] - a[0], tri[k + 4] * s[1] - a[1], tri[k + 5] * s[2] - a[2]], w = [tri[k + 6] * s[0] - a[0], tri[k + 7] * s[1] - a[1], tri[k + 8] * s[2] - a[2]];
      const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(n[0], n[1], n[2]); if (!(l > 0)) continue; let lo = Infinity, hi = -Infinity;
      for (const p of P) { const d = (p[0] * n[0] + p[1] * n[1] + p[2] * n[2]) / l; if (d < lo) lo = d; if (d > hi) hi = d; } ext.push(hi - lo); }
    if (ext.length !== 12) continue; ext.sort((a, b) => a - b); const thin = ext[1], mid = ext[5], wide = ext[10];   // (a box: its three sizes, each along four of its twelve normals — the middle one of each four, against the 16-bit rounding)
    if (!(thin <= WIN_THIN && mid >= WIN_MIN && wide <= WIN_MAX)) continue;
    const bx = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]; for (const p of P) for (let k = 0; k < 3; k++) { const v = o[k] + p[k]; if (v < bx[k]) bx[k] = v; if (v > bx[k + 3]) bx[k + 3] = v; }
    boxes.push(bx.map(v => +v.toFixed(3)));
    if (!out) out = tri.slice(); for (const t of g) out.fill(0, t * 9, t * 9 + 9); }   // (a triangle at the mesh's own corner, under and outside the map: never touched or crossed)
  return out ? { tri: out, boxes } : null; }
const TIE = 1e-3;   // (first(): faces this close along the line, in the mesh's units — Hammer units — are at one point; over the bullets' step past a face, arena-maps.js FINE_EPS ≈ 6.5e-4)
export const WIDE_R = 16;   // (1.9.5 perf: a ball asked about is "wide" over this many of the mesh's units — Hammer units; contactAt)
export function createNadeMesh({ o, s, tri, box, links, sight = null, wide = true }) {
  const wideOn = wide !== false; let wideTested = 0;   // (wide: false — every ball walked once at its full radius, as before 1.9.5: the tests' reference; wideTested: triangles a wide ball put through closest())
  const ox = o[0], oy = o[1], oz = o[2], sx = s[0], sy = s[1], sz = s[2], stack = new Int32Array(96); let lastT = -1;   // (lastT: the triangle the last contact touched)
  // (v53 DEATH, allocation: the point asked about and the closest point found live in two small typed arrays, not in
  // arguments and closure variables — V8 boxes a number passed to, or stored by, a function it does not inline: a
  // HeapNumber per triangle tested, ~45 KB of garbage per ragdoll step on a CS2 map. The same arithmetic: the same answers.)
  const PC = new Float64Array(4), QC = new Float64Array(3), SG = new Float64Array(6);   // the ball asked about (x y z r); the closest point found by closest(); the segment asked about
  // The point of triangle t nearest to PC into QC (Ericson, Real-Time Collision Detection 5.1.5).
  function closest(t) {
    const px = PC[0], py = PC[1], pz = PC[2];
    const k = t * 9, ax = ox + tri[k] * sx, ay = oy + tri[k + 1] * sy, az = oz + tri[k + 2] * sz, bx = ox + tri[k + 3] * sx, by = oy + tri[k + 4] * sy, bz = oz + tri[k + 5] * sz, cx = ox + tri[k + 6] * sx, cy = oy + tri[k + 7] * sy, cz = oz + tri[k + 8] * sz;
    const abx = bx - ax, aby = by - ay, abz = bz - az, acx = cx - ax, acy = cy - ay, acz = cz - az, apx = px - ax, apy = py - ay, apz = pz - az;
    const d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz; if (d1 <= 0 && d2 <= 0) { QC[0] = ax; QC[1] = ay; QC[2] = az; return; }
    const bpx = px - bx, bpy = py - by, bpz = pz - bz, d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz; if (d3 >= 0 && d4 <= d3) { QC[0] = bx; QC[1] = by; QC[2] = bz; return; }
    const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); QC[0] = ax + abx * v; QC[1] = ay + aby * v; QC[2] = az + abz * v; return; }
    const cpx = px - cx, cpy = py - cy, cpz = pz - cz, d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz; if (d6 >= 0 && d5 <= d6) { QC[0] = cx; QC[1] = cy; QC[2] = cz; return; }
    const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); QC[0] = ax + acx * w; QC[1] = ay + acy * w; QC[2] = az + acz * w; return; }
    const va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / ((d4 - d3) + (d5 - d6)); QC[0] = bx + (cx - bx) * w; QC[1] = by + (cy - by) * w; QC[2] = bz + (cz - bz) * w; return; }
    const den = 1 / (va + vb + vc), v = vb * den, w = vc * den; QC[0] = ax + abx * v + acx * w; QC[1] = ay + aby * v + acy * w; QC[2] = az + abz * v + acz * w;
  }
  function faceNormal(t, out) { const k = t * 9, ax = tri[k] * sx, ay = tri[k + 1] * sy, az = tri[k + 2] * sz, ux = tri[k + 3] * sx - ax, uy = tri[k + 4] * sy - ay, uz = tri[k + 5] * sz - az, vx = tri[k + 6] * sx - ax, vy = tri[k + 7] * sy - ay, vz = tri[k + 8] * sz - az;
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; out[0] = nx / l; out[1] = ny / l; out[2] = nz / l; }
  // v53 LINEUPS (phase C): Source's grenade hull is a BOX, ±2 units (CBaseCSGrenadeProjectile::Spawn SetSize(-2 -2 -2, 2 2 2):
  // SOURCE RULE, the public SDK — the size), not a ball. Does the box of half-size BH centred on PC overlap triangle t? The
  // separating-axis test (Akenine-Möller's 13 axes: the box's 3, the face's normal, the 9 box-axis × edge crosses); when
  // it does, the way out into BA[0..2] and how far in (returned; −1: apart) — the axis along which the box is freed
  // soonest: on a face the face's normal, past an edge or a corner the box's own axis or an edge's cross (a box resting
  // half over a ledge stays on it — its flat bottom still meets the top — where the ball rolled off round the edge).
  // The SIZE is Source's; WHICH axis answers (the shallowest, edge crosses included) is OURS — Source's trace answers with
  // the plane it swept into, which an overlap test cannot know; at a wall's top an edge's cross can win and push a grenade
  // diagonally up onto the ledge. MEASURED, the 366 public CS2 lineups (tools/lineup-harness.mjs --hull box): the ball
  // 2.27 + boxWayOut 210 hits, this box 213 (face or axis only: 206) — but with 300–400 HU losses the ball does not have,
  // so the game still flies the ball (arena-nades.js NADE_HULL) until demo data (tools/cs2-nade-demo.mjs) settles it.
  // Every number from the same operations in the same order: bit-identical on the host and every client.
  const BA = new Float64Array(3); let BH = 0, XB = 0;
  function boxTri(t) { const h = BH, px = PC[0], py = PC[1], pz = PC[2], k = t * 9;
    const ax = ox + tri[k] * sx - px, ay = oy + tri[k + 1] * sy - py, az = oz + tri[k + 2] * sz - pz, bx = ox + tri[k + 3] * sx - px, by = oy + tri[k + 4] * sy - py, bz = oz + tri[k + 5] * sz - pz, cx = ox + tri[k + 6] * sx - px, cy = oy + tri[k + 7] * sy - py, cz = oz + tri[k + 8] * sz - pz;
    // the box's own axes (the triangle's bounds against the box's): the cheap test first
    let lo = Math.min(ax, bx, cx), hi = Math.max(ax, bx, cx); if (lo >= h || hi <= -h) return -1; XB = hi + h; BA[0] = 1; BA[1] = 0; BA[2] = 0; if (h - lo < XB) { XB = h - lo; BA[0] = -1; }
    lo = Math.min(ay, by, cy); hi = Math.max(ay, by, cy); if (lo >= h || hi <= -h) return -1; if (hi + h < XB) { XB = hi + h; BA[0] = 0; BA[1] = 1; } if (h - lo < XB) { XB = h - lo; BA[0] = 0; BA[1] = -1; }
    lo = Math.min(az, bz, cz); hi = Math.max(az, bz, cz); if (lo >= h || hi <= -h) return -1; if (hi + h < XB) { XB = hi + h; BA[0] = BA[1] = 0; BA[2] = 1; } if (h - lo < XB) { XB = h - lo; BA[0] = BA[1] = 0; BA[2] = -1; }
    const e0x = bx - ax, e0y = by - ay, e0z = bz - az, e1x = cx - bx, e1y = cy - by, e1z = cz - bz, e2x = ax - cx, e2y = ay - cy, e2z = az - cz;
    // the face's normal (both sides: the box is pushed out on the side its centre is, as the ball was; a tie goes to the
    // face — '<=' — so a flat floor answers with its own face)
    let fx = e0y * e1z - e0z * e1y, fy = e0z * e1x - e0x * e1z, fz = e0x * e1y - e0y * e1x; const fl = Math.hypot(fx, fy, fz);
    if (fl > 1e-12) { fx /= fl; fy /= fl; fz /= fl; const d = ax * fx + ay * fy + az * fz, rb = h * (Math.abs(fx) + Math.abs(fy) + Math.abs(fz)); if (d >= rb || d <= -rb) return -1;
      if (d + rb <= XB) { XB = d + rb; BA[0] = fx; BA[1] = fy; BA[2] = fz; } if (rb - d < XB) { XB = rb - d; BA[0] = -fx; BA[1] = -fy; BA[2] = -fz; } }
    // the nine crosses
    if (sepCross(e0x, e0y, e0z, ax, ay, az, bx, by, bz, cx, cy, cz, h) || sepCross(e1x, e1y, e1z, ax, ay, az, bx, by, bz, cx, cy, cz, h) || sepCross(e2x, e2y, e2z, ax, ay, az, bx, by, bz, cx, cy, cz, h)) return -1;
    return XB; }
  // One cross axis (qx, qy, qz) — unnormalized — and the triangle's three projections on it: apart (true), or a shallower
  // way out than XB into BA.
  function crossAxis(qx, qy, qz, p0, p1, p2, h) { const rb = h * (Math.abs(qx) + Math.abs(qy) + Math.abs(qz)), lo = Math.min(p0, p1, p2), hi = Math.max(p0, p1, p2); if (lo >= rb || hi <= -rb) return true;
    const l = Math.hypot(qx, qy, qz), up = (hi + rb) / l, dn = (rb - lo) / l; if (up < XB) { XB = up; BA[0] = qx / l; BA[1] = qy / l; BA[2] = qz / l; } if (dn < XB) { XB = dn; BA[0] = -qx / l; BA[1] = -qy / l; BA[2] = -qz / l; } return false; }
  // The axes x × e, y × e, z × e of one edge e (the triangle a, b, c relative to the box's centre); an axis along the
  // edge itself is no axis.
  function sepCross(ex, ey, ez, ax, ay, az, bx, by, bz, cx, cy, cz, h) { const eps = 1e-12 * (Math.abs(ex) + Math.abs(ey) + Math.abs(ez));
    if (Math.abs(ey) + Math.abs(ez) > eps && crossAxis(0, -ez, ey, -ez * ay + ey * az, -ez * by + ey * bz, -ez * cy + ey * cz, h)) return true;   // x × e = (0, −ez, ey)
    if (Math.abs(ex) + Math.abs(ez) > eps && crossAxis(ez, 0, -ex, ez * ax - ex * az, ez * bx - ex * bz, ez * cx - ex * cz, h)) return true;    // y × e = (ez, 0, −ex)
    if (Math.abs(ex) + Math.abs(ey) > eps && crossAxis(-ey, ex, 0, -ey * ax + ex * ay, -ey * bx + ex * by, -ey * cx + ex * cy, h)) return true;   // z × e = (−ey, ex, 0)
    return false; }
  // The box asked about (PC: centre, PC[3] = −half-size): the triangle it is deepest in (as the ball's nearest triangle
  // was its deepest; the shallowest instead: 198 of the 366), its way out and depth into out; a tie keeps the first met
  // in the tree's own order (the same everywhere).
  function boxAt(out) { const px = PC[0], py = PC[1], pz = PC[2], h = BH = -PC[3];
    const x0 = Math.floor((px - h - ox) / sx), x1 = Math.ceil((px + h - ox) / sx), y0 = Math.floor((py - h - oy) / sy), y1 = Math.ceil((py + h - oy) / sy), z0 = Math.floor((pz - h - oz) / sz), z1 = Math.ceil((pz + h - oz) / sz);
    let best = -1, bt = -1, bnx = 0, bny = 0, bnz = 0, sp = 0; stack[sp++] = 0;
    while (sp > 0) { const n = stack[--sp], b = n * 6; if (box[b] > x1 || box[b + 3] < x0 || box[b + 1] > y1 || box[b + 4] < y0 || box[b + 2] > z1 || box[b + 5] < z0) continue;
      const a = links[n * 2], c = links[n * 2 + 1];
      if (c) { for (let t = a; t < a + c; t++) { if (sight && sight[t] === 2) continue; const d = boxTri(t); if (d > best) { best = d; bt = t; bnx = BA[0]; bny = BA[1]; bnz = BA[2]; } } }
      else if (sp < 94) { stack[sp++] = a; stack[sp++] = n + 1; } }
    if (bt < 0) return false;
    out[0] = bnx; out[1] = bny; out[2] = bnz; out[3] = best; lastT = bt; return true; }
  // b13 GUN DROP (review): region(x, y, z, r) — the triangles near a ball gathered once (in the tree's own order, their
  // boxes with them), so the many contacts a dropped item asks for in one step, all inside that ball, test a short list
  // instead of walking the tree each time: the very same answer (the same triangles in the same order; one whose box is
  // wholly outside the ball cannot be nearer than r) at a fraction of the cost. A contact not inside it walks the tree as
  // before. region(…, 0): off (the caller turns it off after its step: grenades and bodies never see it).
  let RN = -1, RT = new Int32Array(512), RB = new Float64Array(512 * 6); const RG = new Float64Array(6);
  function regionAt(px, py, pz, r) { if (!(r > 0)) { RN = -1; return 0; }
    const x0 = Math.floor((px - r - ox) / sx), x1 = Math.ceil((px + r - ox) / sx), y0 = Math.floor((py - r - oy) / sy), y1 = Math.ceil((py + r - oy) / sy), z0 = Math.floor((pz - r - oz) / sz), z1 = Math.ceil((pz + r - oz) / sz);
    RG[0] = px - r; RG[1] = py - r; RG[2] = pz - r; RG[3] = px + r; RG[4] = py + r; RG[5] = pz + r; RN = 0; let sp = 0; stack[sp++] = 0;
    while (sp > 0) { const n = stack[--sp], b = n * 6; if (box[b] > x1 || box[b + 3] < x0 || box[b + 1] > y1 || box[b + 4] < y0 || box[b + 2] > z1 || box[b + 5] < z0) continue;
      const a = links[n * 2], c = links[n * 2 + 1];
      if (c) { for (let t = a; t < a + c; t++) { if (sight && sight[t] === 2) continue; const k = t * 9, ax = ox + tri[k] * sx, ay = oy + tri[k + 1] * sy, az = oz + tri[k + 2] * sz, bx = ox + tri[k + 3] * sx, by = oy + tri[k + 4] * sy, bz = oz + tri[k + 5] * sz, cx = ox + tri[k + 6] * sx, cy = oy + tri[k + 7] * sy, cz = oz + tri[k + 8] * sz;
          const mnx = Math.min(ax, bx, cx), mny = Math.min(ay, by, cy), mnz = Math.min(az, bz, cz), mxx = Math.max(ax, bx, cx), mxy = Math.max(ay, by, cy), mxz = Math.max(az, bz, cz); if (mnx > RG[3] || mxx < RG[0] || mny > RG[4] || mxy < RG[1] || mnz > RG[5] || mxz < RG[2]) continue;
          if (RN >= RT.length) { const T2 = new Int32Array(RT.length * 2), B2 = new Float64Array(RT.length * 12); T2.set(RT); B2.set(RB); RT = T2; RB = B2; }
          const j = RN * 6; RT[RN] = t; RB[j] = mnx; RB[j + 1] = mny; RB[j + 2] = mnz; RB[j + 3] = mxx; RB[j + 4] = mxy; RB[j + 5] = mxz; RN++; } }
      else if (sp < 94) { stack[sp++] = a; stack[sp++] = n + 1; } }
    return RN; }
  function contactAt(out) { if (PC[3] < 0) return boxAt(out); const px = PC[0], py = PC[1], pz = PC[2], r = PC[3];
    if (RN >= 0 && px - r >= RG[0] && px + r <= RG[3] && py - r >= RG[1] && py + r <= RG[4] && pz - r >= RG[2] && pz + r <= RG[5]) {
      const lx = px - r, hx = px + r, ly = py - r, hy = py + r, lz = pz - r, hz = pz + r; let best = r * r, bt = -1, bx = 0, by = 0, bz = 0;
      for (let i = 0; i < RN; i++) { const j = i * 6; if (RB[j] > hx || RB[j + 3] < lx || RB[j + 1] > hy || RB[j + 4] < ly || RB[j + 2] > hz || RB[j + 5] < lz) continue;
        const t = RT[i]; closest(t); const qx = QC[0], qy = QC[1], qz = QC[2], dx = px - qx, dy = py - qy, dz = pz - qz, d = dx * dx + dy * dy + dz * dz; if (d < best) { best = d; bt = t; bx = qx; by = qy; bz = qz; } }
      if (bt < 0) return false;
      const d = Math.sqrt(best); if (d > 1e-4) { out[0] = (px - bx) / d; out[1] = (py - by) / d; out[2] = (pz - bz) / d; } else faceNormal(bt, out);
      out[3] = r - d; lastT = bt; return true; }
      // 1.9.5 perf — a WIDE ball (r over WIDE_R of the mesh's units). A ragdoll's first step asks for the nearest surface within
      // its samples' radius + what its fastest part can move in the step: a kill's spin on a hand puts that at 60–80 Hammer units,
      // for all its 39 samples (twice: the second surface) — measured in the desktop app (Medium, Cache / Inferno, 10 bots): one
      // such step 15–177 ms, every triangle of every leaf the ball's box touches through closest(); the frames of 50–330 ms when
      // somebody died. The SAME answer for less: (1) the ball is asked at r/8, r/4, r/2, then r — the nearest surface within a
      // smaller ball is the nearest within r, found in the same order (the tree is walked the same way; only branches no nearer
      // triangle can be in are left out), so the first radius that finds one ends it; (2) once a triangle is found the box
      // asked about shrinks to its distance (a branch or a triangle wholly outside it is farther than the best so far — it
      // could not have replaced it: the test is "nearer", never "as near"); (3) a triangle's own box is looked at before
      // closest(). A small ball (grenades, a body at rest) is walked exactly as before, once. [GD] (tests/nade-mesh.mjs)
      let best = r * r, bt = -1, bx = 0, by = 0, bz = 0;
      if (wideOn && r > WIDE_R) {
        for (let k = 3; ; k--) { const rq = k ? r / (1 << k) : r; best = rq * rq; let sp = 0; stack[sp++] = 0;
          let lx = px - rq, hx = px + rq, ly = py - rq, hy = py + rq, lz = pz - rq, hz = pz + rq, x0 = Math.floor((lx - ox) / sx), x1 = Math.ceil((hx - ox) / sx), y0 = Math.floor((ly - oy) / sy), y1 = Math.ceil((hy - oy) / sy), z0 = Math.floor((lz - oz) / sz), z1 = Math.ceil((hz - oz) / sz);
          while (sp > 0) { const n = stack[--sp], b = n * 6; if (box[b] > x1 || box[b + 3] < x0 || box[b + 1] > y1 || box[b + 4] < y0 || box[b + 2] > z1 || box[b + 5] < z0) continue;
            const a = links[n * 2], c = links[n * 2 + 1];
            if (c) { for (let t = a; t < a + c; t++) { if (sight && sight[t] === 2) continue; const j = t * 9, ax = tri[j], ay = tri[j + 1], az = tri[j + 2], ex = tri[j + 3], ey = tri[j + 4], ez = tri[j + 5], fx = tri[j + 6], fy = tri[j + 7], fz = tri[j + 8];   // (its corners in the grid's own whole numbers against the box in the same)
                if ((ax > x1 && ex > x1 && fx > x1) || (ax < x0 && ex < x0 && fx < x0) || (ay > y1 && ey > y1 && fy > y1) || (ay < y0 && ey < y0 && fy < y0) || (az > z1 && ez > z1 && fz > z1) || (az < z0 && ez < z0 && fz < z0)) continue;
                wideTested++; closest(t); const qx = QC[0], qy = QC[1], qz = QC[2], dx = px - qx, dy = py - qy, dz = pz - qz, d = dx * dx + dy * dy + dz * dz;
                if (d < best) { best = d; bt = t; bx = qx; by = qy; bz = qz; const q = Math.sqrt(d) * 1.000001 + 1e-9;   // (a hair wider than the distance: rounding never leaves out a triangle that is nearer)
                  x0 = Math.floor((px - q - ox) / sx); x1 = Math.ceil((px + q - ox) / sx); y0 = Math.floor((py - q - oy) / sy); y1 = Math.ceil((py + q - oy) / sy); z0 = Math.floor((pz - q - oz) / sz); z1 = Math.ceil((pz + q - oz) / sz); } } }
            else if (sp < 94) { stack[sp++] = a; stack[sp++] = n + 1; } }
          if (bt >= 0 || k === 0) break; }
      } else {
      const x0 = Math.floor((px - r - ox) / sx), x1 = Math.ceil((px + r - ox) / sx), y0 = Math.floor((py - r - oy) / sy), y1 = Math.ceil((py + r - oy) / sy), z0 = Math.floor((pz - r - oz) / sz), z1 = Math.ceil((pz + r - oz) / sz);
      let sp = 0; stack[sp++] = 0;
      while (sp > 0) { const n = stack[--sp], b = n * 6; if (box[b] > x1 || box[b + 3] < x0 || box[b + 1] > y1 || box[b + 4] < y0 || box[b + 2] > z1 || box[b + 5] < z0) continue;
        const a = links[n * 2], c = links[n * 2 + 1];
        if (c) { for (let t = a; t < a + c; t++) { if (sight && sight[t] === 2) continue; closest(t); const qx = QC[0], qy = QC[1], qz = QC[2], dx = px - qx, dy = py - qy, dz = pz - qz, d = dx * dx + dy * dy + dz * dz; if (d < best) { best = d; bt = t; bx = qx; by = qy; bz = qz; } } }
        else if (sp < 94) { stack[sp++] = a; stack[sp++] = n + 1; } }
      }
      if (bt < 0) return false;
      const d = Math.sqrt(best); if (d > 1e-4) { out[0] = (px - bx) / d; out[1] = (py - by) / d; out[2] = (pz - bz) / d; } else faceNormal(bt, out);
      out[3] = r - d; lastT = bt; return true; }   // (lastT: v53 LINEUPS — faceOf)
  function blockedAt(sightOnly) { const ax = SG[0], ay = SG[1], az = SG[2], bx = SG[3], by = SG[4], bz = SG[5];
      const dx = bx - ax, dy = by - ay, dz = bz - az, x0 = Math.floor((Math.min(ax, bx) - ox) / sx) - 1, x1 = Math.ceil((Math.max(ax, bx) - ox) / sx) + 1, y0 = Math.floor((Math.min(ay, by) - oy) / sy) - 1, y1 = Math.ceil((Math.max(ay, by) - oy) / sy) + 1, z0 = Math.floor((Math.min(az, bz) - oz) / sz) - 1, z1 = Math.ceil((Math.max(az, bz) - oz) / sz) + 1;
      const ix = 1 / (dx / sx || 1e-30), iy = 1 / (dy / sy || 1e-30), iz = 1 / (dz / sz || 1e-30), qax = (ax - ox) / sx, qay = (ay - oy) / sy, qaz = (az - oz) / sz; let sp = 0; stack[sp++] = 0;
      while (sp > 0) { const n = stack[--sp], b = n * 6; if (box[b] > x1 || box[b + 3] < x0 || box[b + 1] > y1 || box[b + 4] < y0 || box[b + 2] > z1 || box[b + 5] < z0) continue;
        // (the segment's slab test against the node's box, in the box's own quantized units)
        let t0 = 0, t1 = 1, ta = (box[b] - qax) * ix, tb = (box[b + 3] - qax) * ix; if (ta > tb) { const t = ta; ta = tb; tb = t; } if (ta > t0) t0 = ta; if (tb < t1) t1 = tb;
        ta = (box[b + 1] - qay) * iy; tb = (box[b + 4] - qay) * iy; if (ta > tb) { const t = ta; ta = tb; tb = t; } if (ta > t0) t0 = ta; if (tb < t1) t1 = tb;
        ta = (box[b + 2] - qaz) * iz; tb = (box[b + 5] - qaz) * iz; if (ta > tb) { const t = ta; ta = tb; tb = t; } if (ta > t0) t0 = ta; if (tb < t1) t1 = tb; if (t0 > t1) continue;
        const a = links[n * 2], c = links[n * 2 + 1];
        if (!c) { if (sp < 94) { stack[sp++] = a; stack[sp++] = n + 1; } continue; }
        for (let t = a; t < a + c; t++) { if (sight && (sightOnly ? !sight[t] : sight[t] === 2)) continue; const k = t * 9, Ax = ox + tri[k] * sx, Ay = oy + tri[k + 1] * sy, Az = oz + tri[k + 2] * sz;
          const e1x = ox + tri[k + 3] * sx - Ax, e1y = oy + tri[k + 4] * sy - Ay, e1z = oz + tri[k + 5] * sz - Az, e2x = ox + tri[k + 6] * sx - Ax, e2y = oy + tri[k + 7] * sy - Ay, e2z = oz + tri[k + 8] * sz - Az;
          const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, det = e1x * px + e1y * py + e1z * pz; if (det > -1e-9 && det < 1e-9) continue; const inv = 1 / det;
          const tx = ax - Ax, ty = ay - Ay, tz = az - Az, u = (tx * px + ty * py + tz * pz) * inv; if (u < 0 || u > 1) continue;
          const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x, v = (dx * qx + dy * qy + dz * qz) * inv; if (v < 0 || u + v > 1) continue;
          const w = (e2x * qx + e2y * qy + e2z * qz) * inv; if (w > 1e-6 && w < 1 - 1e-6) return true; } }
      return false; }
  return {
    tris: tri.length / 9,
    get wideTested() { return wideTested; },
    region: regionAt,   // (b13 GUN DROP review: see regionAt)
    // (v53 LINEUPS) the touched triangle's own face normal (its winding's side: the caller turns it towards the ball) of
    // the last contact that touched something, into out; false before any. Separate from contact() so a caller that
    // does not ask (ragdolls, props) pays nothing (arena-nades.js boxWayOut, through bsp-map.js).
    faceOf(out) { if (lastT < 0) return false; faceNormal(lastT, out); return true; },
    // r < 0 (v53 LINEUPS): the grenades' box of half-size −r instead of a ball (boxAt) — through the same call, so every
    // wrapper of contact (bsp-map.js: Hammer ↔ game units, which only scale and swap axes — a box stays axis-aligned) passes
    // it on as it is; out[0..2] is then the box's plane (a face or an axis), never a rounded edge direction.
    contact(px, py, pz, r, out) { PC[0] = px; PC[1] = py; PC[2] = pz; PC[3] = r; return contactAt(out); },
    contactBox(px, py, pz, h, out) { PC[0] = px; PC[1] = py; PC[2] = pz; PC[3] = -Math.abs(h); return contactAt(out); },
    // (v53 DEATH) the same with the ball as a vector P = [x, y, z, r] / the segment as S = [ax, ay, az, bx, by, bz]: no
    // number crosses a call (the ragdolls' many queries a step make nothing)
    contactV(P, out) { PC[0] = P[0]; PC[1] = P[1]; PC[2] = P[2]; PC[3] = P[3]; return contactAt(out); },
    blocked(ax, ay, az, bx, by, bz, sightOnly = false) { SG[0] = ax; SG[1] = ay; SG[2] = az; SG[3] = bx; SG[4] = by; SG[5] = bz; return blockedAt(sightOnly); },
    blockedV(S, sightOnly = false) { SG[0] = S[0]; SG[1] = S[1]; SG[2] = S[2]; SG[3] = S[3]; SG[4] = S[4]; SG[5] = S[5]; return blockedAt(sightOnly); },
    // The nearest crossing on a→b: its fraction w (0…1 along the segment; Infinity: none) and, into out ([nx, ny, nz]),
    // the crossed triangle's unit normal — CS2's triangles face out of their solid (the first crossing from open space
    // faces the ray on 99.4–100 % of rays on all eight maps), so n·(b − a) > 0 means the segment is leaving a solid.
    // Two faces at one point (within TIE), one facing the ray and one away — hulls built face to face (a wall of two
    // brushes: one's exit is the other's entry), or an edge grazed — cross nothing on balance: the farther of the two is
    // returned and out[3] (when out has room) is 1, else 0; which one came first in the tree no longer decides it.
    // The bullets' fine phase (arena-maps.js bulletPath): where a wall really is inside its 16-unit collision box. Same
    // walk as blocked(), nodes past the best hit skipped; allocation-free.
    first(ax, ay, az, bx, by, bz, sightOnly = false, out = null) {
      const dx = bx - ax, dy = by - ay, dz = bz - az, x0 = Math.floor((Math.min(ax, bx) - ox) / sx) - 1, x1 = Math.ceil((Math.max(ax, bx) - ox) / sx) + 1, y0 = Math.floor((Math.min(ay, by) - oy) / sy) - 1, y1 = Math.ceil((Math.max(ay, by) - oy) / sy) + 1, z0 = Math.floor((Math.min(az, bz) - oz) / sz) - 1, z1 = Math.ceil((Math.max(az, bz) - oz) / sz) + 1;
      const ix = 1 / (dx / sx || 1e-30), iy = 1 / (dy / sy || 1e-30), iz = 1 / (dz / sz || 1e-30), qax = (ax - ox) / sx, qay = (ay - oy) / sy, qaz = (az - oz) / sz, tie = TIE / (Math.hypot(dx, dy, dz) || 1);
      let sp = 0, best = Infinity, wIn = Infinity, wOut = Infinity, tIn = -1, tOut = -1; stack[sp++] = 0;   // (the nearest face toward the ray — det > 0 — and away from it)
      while (sp > 0) { const n = stack[--sp], b = n * 6; if (box[b] > x1 || box[b + 3] < x0 || box[b + 1] > y1 || box[b + 4] < y0 || box[b + 2] > z1 || box[b + 5] < z0) continue;
        let t0 = 0, t1 = 1, ta = (box[b] - qax) * ix, tb = (box[b + 3] - qax) * ix; if (ta > tb) { const t = ta; ta = tb; tb = t; } if (ta > t0) t0 = ta; if (tb < t1) t1 = tb;
        ta = (box[b + 1] - qay) * iy; tb = (box[b + 4] - qay) * iy; if (ta > tb) { const t = ta; ta = tb; tb = t; } if (ta > t0) t0 = ta; if (tb < t1) t1 = tb;
        ta = (box[b + 2] - qaz) * iz; tb = (box[b + 5] - qaz) * iz; if (ta > tb) { const t = ta; ta = tb; tb = t; } if (ta > t0) t0 = ta; if (tb < t1) t1 = tb; if (t0 > t1 || t0 > best + tie) continue;
        const a = links[n * 2], c = links[n * 2 + 1];
        if (!c) { if (sp < 94) { stack[sp++] = a; stack[sp++] = n + 1; } continue; }
        for (let t = a; t < a + c; t++) { if (sight && (sightOnly ? !sight[t] : sight[t] === 2)) continue; const k = t * 9, Ax = ox + tri[k] * sx, Ay = oy + tri[k + 1] * sy, Az = oz + tri[k + 2] * sz;
          const e1x = ox + tri[k + 3] * sx - Ax, e1y = oy + tri[k + 4] * sy - Ay, e1z = oz + tri[k + 5] * sz - Az, e2x = ox + tri[k + 6] * sx - Ax, e2y = oy + tri[k + 7] * sy - Ay, e2z = oz + tri[k + 8] * sz - Az;
          const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, det = e1x * px + e1y * py + e1z * pz; if (det > -1e-9 && det < 1e-9) continue; const inv = 1 / det;
          const tx = ax - Ax, ty = ay - Ay, tz = az - Az, u = (tx * px + ty * py + tz * pz) * inv; if (u < 0 || u > 1) continue;
          const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x, v = (dx * qx + dy * qy + dz * qz) * inv; if (v < 0 || u + v > 1) continue;
          const w = (e2x * qx + e2y * qy + e2z * qz) * inv; if (!(w > 1e-7 && w < 1)) continue;   // (n·d = −det: det < 0, a face away from the ray)
          if (det > 0) { if (w < wIn) { wIn = w; tIn = t; } } else if (w < wOut) { wOut = w; tOut = t; } if (w < best) best = w; } }
      const both = tIn >= 0 && tOut >= 0 && Math.abs(wIn - wOut) <= tie, w = both ? Math.max(wIn, wOut) : best;
      if (out) { if (w !== Infinity) faceNormal(both || wIn <= wOut ? tIn : tOut, out); if (out.length > 3) out[3] = both ? 1 : 0; } return w; },
    // The triangles whose bounds meet the box [x0, x1] × [y0, y1] × [z0, z1] (Hammer units), at most `max`: their corners
    // into out (9 numbers each) and whether each stops sight into flags (1 / 0). Returns how many (a collision view:
    // gd-collision-view.js).
    // Is any triangle's (sightOnly: any that stops sight) bounds within the box [x0, x1] × [y0, y1] × [z0, z1] (Hammer
    // units)? Allocation-free, stops at the first (arena-maps.js: a bullet box with none round it holds a surface the mesh
    // lost — its box stands, as before the fine phase).
    anyIn(x0, y0, z0, x1, y1, z1, sightOnly = false) {
      const qx0 = Math.floor((x0 - ox) / sx), qx1 = Math.ceil((x1 - ox) / sx), qy0 = Math.floor((y0 - oy) / sy), qy1 = Math.ceil((y1 - oy) / sy), qz0 = Math.floor((z0 - oz) / sz), qz1 = Math.ceil((z1 - oz) / sz); let sp = 0; stack[sp++] = 0;
      while (sp > 0) { const nd = stack[--sp], b = nd * 6; if (box[b] > qx1 || box[b + 3] < qx0 || box[b + 1] > qy1 || box[b + 4] < qy0 || box[b + 2] > qz1 || box[b + 5] < qz0) continue;
        const a = links[nd * 2], c = links[nd * 2 + 1];
        if (!c) { if (sp < 94) { stack[sp++] = a; stack[sp++] = nd + 1; } continue; }
        for (let t = a; t < a + c; t++) { if (sight && (sightOnly ? !sight[t] : sight[t] === 2)) continue; const k = t * 9;
          if (Math.min(tri[k], tri[k + 3], tri[k + 6]) > qx1 || Math.max(tri[k], tri[k + 3], tri[k + 6]) < qx0 || Math.min(tri[k + 1], tri[k + 4], tri[k + 7]) > qy1 || Math.max(tri[k + 1], tri[k + 4], tri[k + 7]) < qy0 || Math.min(tri[k + 2], tri[k + 5], tri[k + 8]) > qz1 || Math.max(tri[k + 2], tri[k + 5], tri[k + 8]) < qz0) continue;
          return true; } }
      return false; },
    trianglesIn(x0, y0, z0, x1, y1, z1, out, flags, max) {
      const qx0 = Math.floor((x0 - ox) / sx), qx1 = Math.ceil((x1 - ox) / sx), qy0 = Math.floor((y0 - oy) / sy), qy1 = Math.ceil((y1 - oy) / sy), qz0 = Math.floor((z0 - oz) / sz), qz1 = Math.ceil((z1 - oz) / sz); let sp = 0, n = 0; stack[sp++] = 0;
      while (sp > 0 && n < max) { const nd = stack[--sp], b = nd * 6; if (box[b] > qx1 || box[b + 3] < qx0 || box[b + 1] > qy1 || box[b + 4] < qy0 || box[b + 2] > qz1 || box[b + 5] < qz0) continue;
        const a = links[nd * 2], c = links[nd * 2 + 1];
        if (!c) { if (sp < 94) { stack[sp++] = a; stack[sp++] = nd + 1; } continue; }
        for (let t = a; t < a + c && n < max; t++) { const k = t * 9; let lo = Infinity, hi = -Infinity; for (let j = 0; j < 9; j += 3) { lo = Math.min(lo, tri[k + j]); hi = Math.max(hi, tri[k + j]); } if (lo > qx1 || hi < qx0) continue;
          lo = Infinity; hi = -Infinity; for (let j = 1; j < 9; j += 3) { lo = Math.min(lo, tri[k + j]); hi = Math.max(hi, tri[k + j]); } if (lo > qy1 || hi < qy0) continue;
          lo = Infinity; hi = -Infinity; for (let j = 2; j < 9; j += 3) { lo = Math.min(lo, tri[k + j]); hi = Math.max(hi, tri[k + j]); } if (lo > qz1 || hi < qz0) continue;
          for (let j = 0; j < 9; j += 3) { out[n * 9 + j] = ox + tri[k + j] * sx; out[n * 9 + j + 1] = oy + tri[k + j + 1] * sy; out[n * 9 + j + 2] = oz + tri[k + j + 2] * sz; } flags[n] = !sight || sight[t] ? 1 : 0; n++; } }
      return n; },
  };
}
