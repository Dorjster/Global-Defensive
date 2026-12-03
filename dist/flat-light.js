// 1.9.5 FLAT LIGHT — objects glowing in shade. The export baked no light for some whole corner-lit ("__nolm") meshes:
// their vertex light is 1.0 at every corner and channel, so the baked shader draws them at full ambient and full sun
// in shade and indoors (Cache: 611 k triangles — its trees, lamp_kit_01a, pipe kits, chainlink_fence_wire_002b, painted
// trims; Mirage 140 k — trees, palms, the tarp; Anubis 82 k — ivy, clothes, plants; Inferno 7.6 k — cress, gates;
// Overpass 39). The same defect as Cache's door ("cache blue door looks white", gd-door-look.js lightUnbaked) on
// everything else. Each such mesh takes, at load and before the merge (cs2-render.js prepare), the light that falls
// where it stands: the mean of the light map's texels (rgb^2.2, as the shader reads them; the sun's reach from the sun
// mask in alpha) on the map's fixed light-mapped triangles round it.
//   · per piece, not per mesh: the export merges a material over the map (Cache's trees are one mesh), so each
//     connected piece (a leaf card, a lamp, a trunk) takes the light round its own box, LIGHT_REACH[0] beyond it; a
//     piece longer than BIG (a fence's wire, a long trim) takes it per corner, so one half in sun and one in shade
//     both keep theirs.
//   · nothing light-mapped that near (a canopy high in the air): the light of a wider box (LIGHT_REACH[1], [2]); still
//     nothing: the piece is left as it was.
//   · cheap: the light-mapped triangles' middles fall in cells (CELL metres a side, three sizes), at most CAP read per
//     fine cell and only in coarse cells a flat piece reaches; their texels read at once (read: default the GPU, one
//     draw of points and one read back — the 8192² light map is never copied); a piece's light is the sum over the
//     cells its box covers.
// Meshes with real baked light (any corner < 1) are left as they are; so are doors (gd-door-look.js) and glass.
// A mesh's geometry may be shared by other instances (a tree model placed twice): the lit one gets its own copy of the
// geometry (the corners and index shared, the colours its own).
import * as THREE from './three.module.js';

export const LIGHT_REACH = [.8, 2.4, 7.2];   // (metres round a piece: its own surroundings first, wider when nothing is there)
const CELL = [1, 3, 9], COARSE = 9, CAP = 2, BIG = 4, SMALL = 1.6;
export const flatLit = g => { const C4 = g?.attributes?.color; if (!C4 || C4.itemSize !== 4) return false; const a = C4.array, n = C4.count * 4;
  if (C4.isInterleavedBufferAttribute) { for (let i = 0; i < C4.count; i++) if (C4.getX(i) < .999 || C4.getY(i) < .999 || C4.getZ(i) < .999) return false; return true; }
  for (let i = 0; i < n; i += 4) if (a[i] < .999 || a[i + 1] < .999 || a[i + 2] < .999) return false; return true; };
// Cells by integer (x, y, z) — an open-addressed table of typed arrays (a Map keyed by numbers past 2^31 cost Cache
// seconds): slot(x, y, z, add) → the cell's slot (its W values at v[slot·W]), -1 when absent and not added.
class Cells { constructor(W) { this.W = W; this.init(1 << 12); }
  init(cap) { this.cap = cap; this.mask = cap - 1; this.k = new Int32Array(cap * 3); this.u = new Uint8Array(cap); this.v = new Float64Array(cap * this.W); this.n = 0; }
  slot(x, y, z, add = false) { const k = this.k, u = this.u, m = this.mask; let h = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) & m;
    while (u[h]) { if (k[h * 3] === x && k[h * 3 + 1] === y && k[h * 3 + 2] === z) return h; h = (h + 1) & m; }
    if (!add) return -1; if ((this.n + 1) * 2 > this.cap) { this.grow(); return this.slot(x, y, z, true); }
    u[h] = 1; k[h * 3] = x; k[h * 3 + 1] = y; k[h * 3 + 2] = z; this.n++; return h; }
  grow() { const { k, u, v, cap, W } = this; this.init(cap * 2); for (let i = 0; i < cap; i++) if (u[i]) { const h = this.slot(k[i * 3], k[i * 3 + 1], k[i * 3 + 2], true); for (let j = 0; j < W; j++) this.v[h * W + j] = v[i * W + j]; } } }
// Connected pieces of an indexed mesh by shared corners (no welding: a piece split at a texture seam is two pieces, each
// lit where it lies): the piece of each corner (-1: unused).
function piecesOf(index, nv) { const up = new Int32Array(nv); for (let v = 0; v < nv; v++) up[v] = v; const f = x => { while (up[x] !== x) x = up[x] = up[up[x]]; return x; };
  for (let t = 0; t + 2 < index.length; t += 3) { const a = f(index[t]); for (let c = 1; c < 3; c++) { const b = f(index[t + c]); if (a !== b) up[b] = a; } }
  const of = new Int32Array(nv).fill(-1), ids = new Int32Array(nv).fill(-1); let n = 0; for (let t = 0; t < index.length; t++) { const v = index[t]; if (of[v] >= 0) continue; const r = f(v); if (ids[r] < 0) ids[r] = n++; of[v] = ids[r]; }
  return { of, n }; }
// meshes: candidates (the look's corner-lit meshes: only the flat-lit ones are lit); still: the map's fixed meshes (the
// light-mapped ones give the light); lm, mask: the light map's and the sun mask's textures; read(tex, uvs, n) → RGBA
// bytes of the texel at each uv (glTF: v down), synchronously. Returns { meshes, pieces, corners, samples, ms }.
export function lightFlat(meshes, still, { lm, mask = null, read, reach = LIGHT_REACH } = {}) { const t0 = performance.now(), out = { meshes: 0, pieces: 0, corners: 0, samples: 0, ms: 0 };
  if (!lm || !read) return out;
  // the flat meshes, their corners in the world, their pieces and the coarse cells they reach
  const flat = [], reachC = new Cells(0), mid = new Cells(1), R = reach[reach.length - 1], V = new THREE.Vector3();
  for (const m of meshes) { const g = m.geometry; if (!m.isMesh || m.userData.glass || !g?.attributes?.position || !flatLit(g)) continue;
    const P = g.attributes.position, nv = P.count, w = new Float32Array(nv * 3); for (let v = 0; v < nv; v++) { V.fromBufferAttribute(P, v).applyMatrix4(m.matrix); w[v * 3] = V.x; w[v * 3 + 1] = V.y; w[v * 3 + 2] = V.z; }
    const I = g.index ? g.index.array : Uint32Array.from({ length: nv }, (_, i) => i), pc = piecesOf(I, nv), lo = new Float64Array(pc.n * 3).fill(Infinity), hi = new Float64Array(pc.n * 3).fill(-Infinity);
    for (let v = 0; v < nv; v++) { const k = pc.of[v]; if (k < 0) continue; for (let j = 0; j < 3; j++) { const x = w[v * 3 + j]; if (x < lo[k * 3 + j]) lo[k * 3 + j] = x; if (x > hi[k * 3 + j]) hi[k * 3 + j] = x; } }
    for (let k = 0; k < pc.n; k++) { if (Math.hypot(hi[k * 3] - lo[k * 3], hi[k * 3 + 1] - lo[k * 3 + 1], hi[k * 3 + 2] - lo[k * 3 + 2]) <= BIG) {   // (a small piece: the 27 coarse cells round its middle's, once a cell)
        const cx = Math.floor((lo[k * 3] + hi[k * 3]) / 2 / COARSE), cy = Math.floor((lo[k * 3 + 1] + hi[k * 3 + 1]) / 2 / COARSE), cz = Math.floor((lo[k * 3 + 2] + hi[k * 3 + 2]) / 2 / COARSE), h = mid.slot(cx, cy, cz, true); if (mid.v[h]) continue; mid.v[h] = 1;
        for (let x = cx - 1; x <= cx + 1; x++) for (let y = cy - 1; y <= cy + 1; y++) for (let z = cz - 1; z <= cz + 1; z++) reachC.slot(x, y, z, true); continue; }
      const a = Math.floor((lo[k * 3] - R) / COARSE), b = Math.floor((hi[k * 3] + R) / COARSE), c = Math.floor((lo[k * 3 + 1] - R) / COARSE), d = Math.floor((hi[k * 3 + 1] + R) / COARSE), e = Math.floor((lo[k * 3 + 2] - R) / COARSE), f = Math.floor((hi[k * 3 + 2] + R) / COARSE);
      for (let x = a; x <= b; x++) for (let y = c; y <= d; y++) for (let z = e; z <= f; z++) reachC.slot(x, y, z, true); }
    flat.push({ m, w, pc, lo, hi }); }
  if (!flat.length) return out;
  // the light-mapped triangles' middles where a flat piece reaches: at most CAP a fine cell
  const per = new Cells(1); let UV = new Float32Array(1 << 16), cellOf = new Float32Array(3 << 15), n = 0;
  for (const m of still) { const g = m.geometry, P = g?.attributes?.position, uv = g?.attributes?.uv1; if (!P || !uv || !m.material?.lightMap || m.material.transparent || m.userData.glass) continue;
    const I = g.index, ia = I && !I.isInterleavedBufferAttribute ? I.array : null, nT = Math.floor((I ? I.count : P.count) / 3), E = m.matrix.elements;
    const pa = !P.isInterleavedBufferAttribute && !P.normalized ? P.array : null, ua = !uv.isInterleavedBufferAttribute && !uv.normalized ? uv.array : null;   // (plain arrays read directly: a million triangles on Cache)
    for (let t = 0; t < nT; t++) { let x = 0, y = 0, z = 0, u = 0, v = 0; for (let q = 0; q < 3; q++) { const i = ia ? ia[t * 3 + q] : I ? I.getX(t * 3 + q) : t * 3 + q;
        if (pa) { x += pa[i * 3]; y += pa[i * 3 + 1]; z += pa[i * 3 + 2]; } else { x += P.getX(i); y += P.getY(i); z += P.getZ(i); } if (ua) { u += ua[i * 2]; v += ua[i * 2 + 1]; } else { u += uv.getX(i); v += uv.getY(i); } }
      x /= 3; y /= 3; z /= 3; const wx = E[0] * x + E[4] * y + E[8] * z + E[12], wy = E[1] * x + E[5] * y + E[9] * z + E[13], wz = E[2] * x + E[6] * y + E[10] * z + E[14];
      if (reachC.slot(Math.floor(wx / COARSE), Math.floor(wy / COARSE), Math.floor(wz / COARSE)) < 0) continue;
      const h = per.slot(Math.floor(wx / CELL[0]), Math.floor(wy / CELL[0]), Math.floor(wz / CELL[0]), true); if (per.v[h] >= CAP) continue; per.v[h]++;
      if (n * 2 === UV.length) { const a = new Float32Array(UV.length * 2), b = new Float32Array(cellOf.length * 2); a.set(UV); b.set(cellOf); UV = a; cellOf = b; }
      UV[n * 2] = u / 3; UV[n * 2 + 1] = v / 3; cellOf[n * 3] = wx; cellOf[n * 3 + 1] = wy; cellOf[n * 3 + 2] = wz; n++; } }
  UV = UV.subarray(0, n * 2); out.samples = n; if (!n) { out.ms = performance.now() - t0; return out; }
  const px = read(lm, UV, n), sun = mask ? read(mask, UV, n) : null; if (!px) { out.ms = performance.now() - t0; return out; }
  // the cells' sums, at three sizes: r, g, b (light), sun, count — the fine ones from the texels, the wider from those
  const sums = CELL.map(() => new Cells(5)), lin = new Float32Array(256); for (let i = 0; i < 256; i++) lin[i] = Math.pow(i / 255, 2.2);
  { const S = sums[0], e = S.v; for (let j = 0; j < n; j++) { const h = S.slot(Math.floor(cellOf[j * 3] / CELL[0]), Math.floor(cellOf[j * 3 + 1] / CELL[0]), Math.floor(cellOf[j * 3 + 2] / CELL[0]), true) * 5;
      e[h] += lin[px[j * 4]]; e[h + 1] += lin[px[j * 4 + 1]]; e[h + 2] += lin[px[j * 4 + 2]]; e[h + 3] += (sun ? sun[j * 4] : px[j * 4 + 3]) / 255; e[h + 4]++; } }
  for (let l = 1; l < CELL.length; l++) { const F = sums[0], S = sums[l], r = CELL[l] / CELL[0];
    for (let i = 0; i < F.cap; i++) if (F.u[i]) { const h = S.slot(Math.floor(F.k[i * 3] / r), Math.floor(F.k[i * 3 + 1] / r), Math.floor(F.k[i * 3 + 2] / r), true) * 5; for (let j = 0; j < 5; j++) S.v[h + j] += F.v[i * 5 + j]; } }
  const acc = [0, 0, 0, 0, 0];
  // The light in a box: the cells it covers, LIGHT_REACH beyond it, the fine ones first, wider while none has any.
  const lightAt = (x0, y0, z0, x1, y1, z1, res) => { for (let l = 0; l < CELL.length; l++) { const c = CELL[l], d = reach[Math.min(l, reach.length - 1)];
      if (sumCells(l, Math.floor((x0 - d) / c), Math.floor((x1 + d) / c), Math.floor((y0 - d) / c), Math.floor((y1 + d) / c), Math.floor((z0 - d) / c), Math.floor((z1 + d) / c), res)) return true; }
    return false; };
  const sumCells = (l, a, b, e, f, g, h, res) => { const S = sums[l], V = S.v; acc.fill(0);
    for (let x = a; x <= b; x++) for (let y = e; y <= f; y++) for (let z = g; z <= h; z++) { const q = S.slot(x, y, z); if (q >= 0) { const o = q * 5; acc[0] += V[o]; acc[1] += V[o + 1]; acc[2] += V[o + 2]; acc[3] += V[o + 3]; acc[4] += V[o + 4]; } }
    if (!(acc[4] > 0)) return false; for (let i = 0; i < 4; i++) res[i] = acc[i] / acc[4]; return true; };
  // The light round a point (a small piece's middle, a long piece's corner): the cells next to its own at each size —
  // about LIGHT_REACH round a small piece — kept per fine cell (the leaves of one tree share a handful of answers).
  const memo = new Cells(5);
  const lightNear = (x, y, z, res) => { const fx = Math.floor(x / CELL[0]), fy = Math.floor(y / CELL[0]), fz = Math.floor(z / CELL[0]), q = memo.slot(fx, fy, fz, true) * 5, M = memo.v;
    if (M[q + 4] === 0) { let ok = false; for (let l = 0; l < CELL.length && !ok; l++) { const c = CELL[l], cx = Math.floor(x / c), cy = Math.floor(y / c), cz = Math.floor(z / c); ok = sumCells(l, cx - 1, cx + 1, cy - 1, cy + 1, cz - 1, cz + 1, res); }
      M[q + 4] = ok ? 1 : 2; if (ok) for (let i = 0; i < 4; i++) M[q + i] = res[i]; }
    else if (M[q + 4] === 1) for (let i = 0; i < 4; i++) res[i] = M[q + i];
    return M[q + 4] === 1; };
  const lightIn = (x0, y0, z0, x1, y1, z1, res) => { const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0; return dx * dx + dy * dy + dz * dz <= SMALL * SMALL ? lightNear((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, res) : lightAt(x0, y0, z0, x1, y1, z1, res); };
  const L = [0, 0, 0, 0];
  for (const { m, w, pc, lo, hi } of flat) { const nv = w.length / 3, col = new Float32Array(nv * 4).fill(1), pl = new Float32Array(pc.n * 4), has = new Uint8Array(pc.n); let lit = 0;
    for (let k = 0; k < pc.n; k++) { const dx = hi[k * 3] - lo[k * 3], dy = hi[k * 3 + 1] - lo[k * 3 + 1], dz = hi[k * 3 + 2] - lo[k * 3 + 2], big = dx * dx + dy * dy + dz * dz > BIG * BIG; if (big) { has[k] = 2; continue; }
      if (lightIn(lo[k * 3], lo[k * 3 + 1], lo[k * 3 + 2], hi[k * 3], hi[k * 3 + 1], hi[k * 3 + 2], L)) { pl[k * 4] = L[0]; pl[k * 4 + 1] = L[1]; pl[k * 4 + 2] = L[2]; pl[k * 4 + 3] = L[3]; has[k] = 1; out.pieces++; } }
    for (let v = 0; v < nv; v++) { const k = pc.of[v]; if (k < 0) continue;
      if (has[k] === 1) { col[v * 4] = pl[k * 4]; col[v * 4 + 1] = pl[k * 4 + 1]; col[v * 4 + 2] = pl[k * 4 + 2]; col[v * 4 + 3] = pl[k * 4 + 3]; lit++; }
      else if (has[k] === 2) { const x = w[v * 3], y = w[v * 3 + 1], z = w[v * 3 + 2]; if (lightNear(x, y, z, L)) { col[v * 4] = L[0]; col[v * 4 + 1] = L[1]; col[v * 4 + 2] = L[2]; col[v * 4 + 3] = L[3]; lit++; } } }
    for (let k = 0; k < pc.n; k++) if (has[k] === 2) out.pieces++;
    if (!lit) continue;
    const g = m.geometry, C0 = g.attributes.color, ng = new THREE.BufferGeometry(); for (const a in g.attributes) if (a !== 'color') ng.setAttribute(a, g.attributes[a]); ng.setIndex(g.index);
    // (in the colour's own kind — a quantized one stays quantized: the merge groups meshes by their attributes' kinds)
    const T = C0.isInterleavedBufferAttribute ? Float32Array : C0.array.constructor, top = C0.normalized && T === Uint8Array ? 255 : C0.normalized && T === Uint16Array ? 65535 : 0;
    let q = col; if (top) { q = new T(col.length); for (let i = 0; i < col.length; i++) { const x = col[i]; q[i] = Math.round((x < 0 ? 0 : x > 1 ? 1 : x) * top); } }
    ng.setAttribute('color', new THREE.BufferAttribute(q, 4, !!top));
    for (const q of g.groups) ng.addGroup(q.start, q.count, q.materialIndex); ng.setDrawRange(g.drawRange.start, g.drawRange.count); ng.userData = { ...g.userData };
    if (g.boundingBox) ng.boundingBox = g.boundingBox.clone(); if (g.boundingSphere) ng.boundingSphere = g.boundingSphere.clone();
    m.geometry = ng; m.userData.relit = true; out.meshes++; out.corners += lit; }
  out.ms = performance.now() - t0; return out; }
// The default read: the texels at uvs (glTF: v down — row floor(v·H) of the picture as uploaded, flipY false) fetched on
// the GPU by the game's own renderer — one draw of n points into a small target (each point one texel, texelFetch at
// level 0: exact bytes, no filtering), read back at once. The light map is uploaded as it would be at the end of the
// load anyway; nothing of it is copied. null without a renderer that can.
export function gpuTexelReader(renderer) { if (!renderer?.readRenderTargetPixels) return null;
  const mat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { map: { value: null } }, blending: THREE.NoBlending, depthTest: false, depthWrite: false,
    vertexShader: 'in vec2 texel; flat out ivec2 vT; void main() { vT = ivec2(texel); gl_Position = vec4(position.xy, 0.0, 1.0); gl_PointSize = 1.0; }',
    fragmentShader: 'precision highp float; uniform sampler2D map; flat in ivec2 vT; out vec4 gdTexel; void main() { gdTexel = texelFetch(map, vT, 0); }' });   // (GLSL3: three.js declares no gl_FragColor — its own output)
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  return (tex, uvs, n) => { const img = tex?.image, W = img?.width | 0, H = img?.height | 0; if (!W || !H || !n) return null;
    const TW = Math.min(n, 2048), TH = Math.ceil(n / TW), pos = new Float32Array(n * 3), tx = new Float32Array(n * 2);
    for (let j = 0; j < n; j++) { const px = j % TW, py = (j / TW) | 0; pos[j * 3] = (px + .5) / TW * 2 - 1; pos[j * 3 + 1] = (py + .5) / TH * 2 - 1;
      tx[j * 2] = Math.min(W - 1, Math.max(0, Math.floor(uvs[j * 2] * W))); tx[j * 2 + 1] = Math.min(H - 1, Math.max(0, Math.floor(uvs[j * 2 + 1] * H))); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('texel', new THREE.BufferAttribute(tx, 2));
    const pts = new THREE.Points(g, mat); pts.frustumCulled = false; const sc = new THREE.Scene(); sc.add(pts); mat.uniforms.map.value = tex;
    const rt = new THREE.WebGLRenderTarget(TW, TH, { depthBuffer: false, type: THREE.UnsignedByteType, format: THREE.RGBAFormat }), prev = renderer.getRenderTarget(), buf = new Uint8Array(TW * TH * 4);
    try { renderer.setRenderTarget(rt); renderer.render(sc, cam); renderer.readRenderTargetPixels(rt, 0, 0, TW, TH, buf); return buf.subarray(0, n * 4); }
    catch (e) { console.warn('[GD] flat light read', e?.message); return null; }
    finally { renderer.setRenderTarget(prev); rt.dispose(); g.dispose(); mat.uniforms.map.value = null; } }; }
