// Global Defensive · LODs for the world weapon models (1.9.2 ITEM 15: "LODs for world models").
// The imported CS2 world models are CS2's body_hd meshes: 15 000 – 59 000 triangles each (manifest models.weapons.*.tris:
// the M249 58 960, the Negev 57 091, the SCAR-20 55 076). Every player holds one and up to 48 lie on the floor, so a
// 10-player round drew ~0.5–1.5 M weapon triangles whatever the distance — a gun 20 m away, 40 px tall, drew all 45 000
// of the M4A4's. CS2 draws its weapons through the model's LOD groups by screen size; its LOD meshes are not in the
// imported files, so GD makes its own at load:
//  · simplify(geo, cells): vertex clustering — every vertex snapped to a grid of `cells` steps across the model's longest
//    side; vertices are merged only when they share the grid cell AND the UV island (triangles joined through vertices of
//    the same position and UV: two islands never smear into each other) AND, on LOD1, the normal's octant (a hard edge
//    stays hard). The merged vertex is the average of every attribute (normals renormalised); triangles that fold to a
//    line or a point are dropped. The result is indexed. [GD]
//  · Two levels below the full mesh: LOD1 at 110 cells (≈ 7 mm on a rifle; AK-47 26 133 → 8 020 triangles), LOD2 at 44
//    cells (≈ 18 mm, smooth normals; AK-47 → 1 221, M4A4 45 422 → 2 215). ~15–110 ms a model, off the frame. A geometry of
//    fewer than LOD_MIN_TRIS triangles is left alone (the knives, the kit, the grenades' small parts), and a level that
//    does not save at least 25 % of the one above is not kept.
//  · Built off the frame: queued at load (weapon-models.js loadRealWeapons / registerModel) and made one level of one geometry per idle
//    slot (requestIdleCallback, else a 0 ms timer), never inside a render. A model cloned before its levels are ready is
//    drawn at full detail.
//  · Picked per draw: weaponModel() adds one LodProbe as the clone's first child. three.js calls a LOD object's
//    update(camera) while it builds the frame's render list (WebGLRenderer projectObject: `object.isLOD`), before it
//    reaches the probe's siblings, so the probe swaps the sibling meshes' geometry pointers to the level for this view —
//    no extra objects, materials or shaders (a skin, the silencer split, the team colours all keep working: only
//    mesh.geometry changes). The level comes from the model's screen size: its bounding radius over the half height of
//    the view at its distance (r / (d · tan(fov / 2) / zoom) — a scope's zoom brings the detail back), against
//    LOD_SWITCH × the preset's bias (LOD_BIAS: Low / Very Low switch sooner), with 15 % hysteresis so a gun at the edge
//    does not flicker. Per draw: two matrix reads and a compare; the swap walks the model's few meshes only when the
//    level changes.
// Low path: Low and Very Low reach LOD1 / LOD2 sooner (bias 1.6 / 2.2); Medium and High at bias 1; Ultra later (0.7).
import * as THREE from './three.module.js';
import { gdPresetNow } from './gd-preset.js';

export const LOD_MIN_TRIS = 4000;
export const LOD_CELLS = Object.freeze([110, 44]);
// Screen fraction (bounding radius / half the view's height) under which LOD1 / LOD2 are drawn. A rifle (r ≈ 2.7 units)
// at fov 73.74°: LOD1 past ≈ 33 units (5.4 m), LOD2 past ≈ 90 units (15 m).
export const LOD_SWITCH = Object.freeze([0.11, 0.04]);
export const LOD_BIAS = Object.freeze({ Ultra: 0.7, High: 1, Medium: 1, Low: 1.6, 'Very Low': 2.2, Lowest: 2.6 });
export const LOD_HYST = 1.15;

// A small open-addressing table of int pairs → int (no Map of doubles: ~10× faster on 180 000 vertices).
function pairTable(n) { let cap = 16; while (cap < n * 2) cap <<= 1; const A = new Int32Array(cap), B = new Int32Array(cap), V = new Int32Array(cap).fill(-1), mask = cap - 1;
  return (a, b, make) => { let h = (Math.imul(a, 0x9E3779B1) ^ Math.imul(b + 0x7F4A7C15, 0x85EBCA77)) >>> 0; h ^= h >>> 15; let i = h & mask;
    while (V[i] !== -1) { if (A[i] === a && B[i] === b) return V[i]; i = (i + 1) & mask; } const v = make(); A[i] = a; B[i] = b; V[i] = v; return v; }; }
const f32 = a => a.array instanceof Float32Array && !a.isInterleavedBufferAttribute ? a.array : Float32Array.from({ length: a.count * a.itemSize }, (_, k) => a.getComponent(k / a.itemSize | 0, k % a.itemSize));
// Vertex clustering. geo: a BufferGeometry (indexed or not, one material). cells: grid steps across its longest side.
// keepEdges: hard edges kept (the normal's octant is part of the key). Vertices merge only inside one UV island (islands:
// triangles joined through vertices of the same position AND UV), so a texture never smears across a seam. Returns a new
// indexed BufferGeometry with the same attributes, or null when it would not save at least `minSave` of the triangles.
export function simplify(geo, cells, { minSave = 0.25, keepEdges = true } = {}) {
  const pa = geo.attributes.position; if (!pa || pa.itemSize !== 3) return null;
  const idx = geo.index ? geo.index.array : null, nV = pa.count, nT = idx ? idx.length / 3 | 0 : nV / 3 | 0; if (!nT || cells < 2 || cells > 255) return null;
  const P = f32(pa), PI = new Int32Array(P.buffer, P.byteOffset, P.length), N = geo.attributes.normal ? f32(geo.attributes.normal) : null, U = geo.attributes.uv ? f32(geo.attributes.uv) : null, UI = U ? new Int32Array(U.buffer, U.byteOffset, U.length) : null;
  const vi = t => idx ? idx[t] : t;
  // 1. weld (exact position + UV bits) and islands (union-find over the welded ids)
  const wid = new Int32Array(nV); let nW = 0; { const tb = pairTable(nV), tb2 = pairTable(nV);
    for (let i = 0; i < nV; i++) { const a = PI[i * 3] ^ Math.imul(PI[i * 3 + 1], 31) ^ Math.imul(PI[i * 3 + 2], 961), b = UI ? UI[i * 2] ^ Math.imul(UI[i * 2 + 1], 131) : 0, h = tb(a, b, () => i);
      // (the hash pair can collide: an exact compare against the first vertex seen with it, the second table for the rare miss)
      const same = h === i || (P[h * 3] === P[i * 3] && P[h * 3 + 1] === P[i * 3 + 1] && P[h * 3 + 2] === P[i * 3 + 2] && (!U || (U[h * 2] === U[i * 2] && U[h * 2 + 1] === U[i * 2 + 1])));
      wid[i] = same ? (h === i ? nW++ : wid[h]) : tb2(i, 0, () => nW++); } }
  const par = new Int32Array(nW); for (let i = 0; i < nW; i++) par[i] = i; const find = x => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
  for (let t = 0; t < nT; t++) { const a = find(wid[vi(t * 3)]), b = find(wid[vi(t * 3 + 1)]), c = find(wid[vi(t * 3 + 2)]); if (a !== b) par[a] = b; const b2 = find(b); if (c !== b2) par[c] = b2; }
  // 2. clusters: grid cell (8 bits a side) + normal octant, inside one island
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (let i = 0; i < nV * 3; i += 3) { const x = P[i], y = P[i + 1], z = P[i + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; }
  const step = (Math.max(x1 - x0, y1 - y0, z1 - z0) || 1) / cells, cl = new Int32Array(nV), tb = pairTable(nV); let nC = 0; const mk = () => nC++;
  for (let i = 0; i < nV; i++) { const cx = Math.min(255, (P[i * 3] - x0) / step | 0), cy = Math.min(255, (P[i * 3 + 1] - y0) / step | 0), cz = Math.min(255, (P[i * 3 + 2] - z0) / step | 0);
    const oct = keepEdges && N ? (N[i * 3] >= 0 ? 4 : 0) | (N[i * 3 + 1] >= 0 ? 2 : 0) | (N[i * 3 + 2] >= 0 ? 1 : 0) : 0;
    cl[i] = tb(cx | cy << 8 | cz << 16 | oct << 24, find(wid[i]), mk); }
  // 3. triangles that keep an area
  const tri = new Uint32Array(nT * 3); let k = 0;
  for (let t = 0; t < nT; t++) { const a = cl[vi(t * 3)], b = cl[vi(t * 3 + 1)], c = cl[vi(t * 3 + 2)]; if (a !== b && b !== c && a !== c) { tri[k++] = a; tri[k++] = b; tri[k++] = c; } }
  if (k / 3 > nT * (1 - minSave)) return null;
  // 4. every attribute averaged per cluster
  const out = new THREE.BufferGeometry(), cnt = new Float32Array(nC); for (let i = 0; i < nV; i++) cnt[cl[i]]++;
  for (const name of Object.keys(geo.attributes)) {
    const a = geo.attributes[name], s = a.itemSize, src = f32(a), sum = new Float32Array(nC * s);
    for (let i = 0; i < nV; i++) { const o = cl[i] * s, q = i * s; for (let j = 0; j < s; j++) sum[o + j] += src[q + j]; }
    for (let c = 0; c < nC; c++) { const w = 1 / (cnt[c] || 1); for (let j = 0; j < s; j++) sum[c * s + j] *= w; }
    if (name === 'normal') for (let c = 0; c < nC * 3; c += 3) { const l = Math.hypot(sum[c], sum[c + 1], sum[c + 2]) || 1; sum[c] /= l; sum[c + 1] /= l; sum[c + 2] /= l; }
    out.setAttribute(name, new THREE.BufferAttribute(sum, s, a.normalized));
  }
  out.setIndex(new THREE.BufferAttribute(nC > 65535 ? tri.slice(0, k) : Uint16Array.from(tri.subarray(0, k)), 1));
  out.computeBoundingSphere(); out.computeBoundingBox(); out.userData.shared = true; out.userData.lod = true; return out;
}
export const triCount = g => g?.index ? g.index.count / 3 : (g?.attributes?.position?.count || 0) / 3;

// Families: any level's geometry → [full, LOD1?, LOD2?] (missing levels fall back to the one above).
const FAM = new WeakMap();
export const lodFamily = geo => FAM.get(geo) || null;
// One more level for a geometry (one idle slot's work): its partial family grows by one; true when it is complete.
const PART = new WeakMap();
function lodStep(geo) {
  if (FAM.has(geo) || !geo?.attributes?.position || (geo.groups?.length || 0) > 1 || triCount(geo) < LOD_MIN_TRIS) return true;
  const fam = PART.get(geo) || [geo], lv = fam.length - 1, prev = fam[lv], g = simplify(geo, LOD_CELLS[lv], { keepEdges: lv === 0 });
  fam.push(g && triCount(g) <= triCount(prev) * 0.75 ? g : prev); PART.set(geo, fam);
  if (fam.length < LOD_CELLS.length + 1) return false;
  PART.delete(geo); if (fam[1] !== geo) for (const x of fam) FAM.set(x, fam); return true;
}
// Every level for one geometry, now (tests; the idle queue below makes the same one level per slot).
export function buildLods(geo) { while (!lodStep(geo)); return FAM.get(geo) || null; }
// A model (its master, never a clone): every mesh's geometry queued for its levels; resolves when done.
const queue = []; let pumping = false; const ric = globalThis.requestIdleCallback ? (f => globalThis.requestIdleCallback(f, { timeout: 500 })) : (f => setTimeout(f, 0));
export function queueModelLods(root) {
  const geos = []; root?.traverse?.(o => { if (o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && o.geometry && !FAM.has(o.geometry) && triCount(o.geometry) >= LOD_MIN_TRIS) geos.push(o.geometry); });
  if (!geos.length) return Promise.resolve(0);
  return new Promise(res => { queue.push({ geos, res, made: 0 }); pump(); });
}
function pump() { if (pumping || !queue.length) return; pumping = true; ric(() => { pumping = false; const job = queue[0], g = job.geos[0]; let done = true; try { done = lodStep(g); } catch (e) { console.warn('weapon LOD', e?.message); PART.delete(g); } if (done) { job.geos.shift(); if (FAM.has(g)) job.made++; } if (!job.geos.length) { queue.shift(); job.res(job.made); } pump(); }); }   // (one level of one geometry per idle slot: ~5–40 ms on an M-class laptop)
export const lodsPending = () => queue.reduce((n, j) => n + j.geos.length, 0);
export const hasLods = root => { let y = false; root?.traverse?.(o => { if (!y && o.isMesh && FAM.has(o.geometry)) y = true; }); return y; };

// Which level for a screen fraction f, the level drawn now and the bias (pure: tests).
export function pickLevel(f, now = 0, bias = 1) {
  const s1 = LOD_SWITCH[0] * bias, s2 = LOD_SWITCH[1] * bias; let want = f < s2 ? 2 : f < s1 ? 1 : 0;
  if (want < now) { if (now === 2 && f < s2 * LOD_HYST) want = 2; else if (now >= 1 && want === 0 && f < s1 * LOD_HYST) want = 1; }   // (coming nearer: only past the threshold + 15 %)
  return want;
}
export const presetBias = () => LOD_BIAS[gdPresetNow()?.name] ?? 1;
const _c = new THREE.Vector3(), _p = new THREE.Vector3();
// The probe: one per clone (weaponModel), its first child. r: the model's bounding radius in the clone's own units.
export class LodProbe extends THREE.Object3D {
  constructor(r = 1) { super(); this.isLOD = true; this.autoUpdate = true; this.r = r; this.level = 0; this.name = 'gd_lod'; this.swaps = 0; }
  copy(src, rec) { super.copy(src, rec); this.r = src.r; this.level = src.level ?? 0; return this; }   // (the copied meshes keep the source's geometry pointers: its level, or a far source's copy would read 0 on LOD2 and never swap back near)
  update(camera) {
    const root = this.parent; if (!root) return; _c.setFromMatrixPosition(camera.matrixWorld); _p.setFromMatrixPosition(this.matrixWorld);
    const t = camera.isPerspectiveCamera ? Math.tan(camera.fov * Math.PI / 360) / (camera.zoom || 1) : 1, d = Math.max(1e-3, _c.distanceTo(_p));
    const f = this.r * this.matrixWorld.getMaxScaleOnAxis() / (d * t), lv = pickLevel(f, this.level, presetBias());
    if (lv !== this.level) { this.level = lv; setLevel(root, lv); this.swaps++; }
  }
}
export function setLevel(root, lv) { root.traverse(o => { if (!o.isMesh) return; const fam = FAM.get(o.geometry); if (fam) o.geometry = fam[Math.min(lv, fam.length - 1)]; }); }
// A clone made by weaponModel: a probe added when its geometries have levels (once). Returns the clone.
const _box = new THREE.Box3(), _sph = new THREE.Sphere();
export function attachLod(clone) {
  if (!clone || clone.children.some(c => c instanceof LodProbe) || !hasLods(clone)) return clone;
  setLevel(clone, 0); const s = clone.scale.x || 1; clone.updateMatrixWorld(true); _box.setFromObject(clone); _box.getBoundingSphere(_sph);
  const r = _sph.radius / s;   // (the radius in the clone's own units — made before it has a parent: its world scale is applied per draw)
  const p = new LodProbe(r); clone.children.unshift(p); p.parent = clone; return clone;
}
