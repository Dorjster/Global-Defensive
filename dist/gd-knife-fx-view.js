// Global Defensive · knife hits drawn and heard (b12 knife) — the rules and CS2's numbers are gd-knife-fx.js.
//  · your own swing (weapons.js → the 'gd-knife' event → local()): at once — the HitWall (yours: 2D, CS2's 0.09 s delay
//    is the event's own), then with it the surface's impact sound at the hit, its CS2 impact particles (gd-impacts.js:
//    the bullets' per-surface systems, no bullet hole) and the slash mark; sent to the host.
//  · everyone else's (update(): the host's records, combat.kf — never your own): the same, placed — the HitWall at the
//    swinger (origin + 60 HU ≈ the eye), the rest at the hit; and a knife's hit on a player (the blood record's kn)
//    plays CS2's Weapon_Knife.Hit / .Stab at the swinger for everyone but him (the blood is gd-blood.js's).
// The marks: ONE instanced quad draw (CUT_N, recycled oldest first; the preset's decal cap thins it: Low 16, Very Low 8),
// hidden while there are none, cleared at a new round (as the holes and the blood). Picture: CS2's knife_scuff_1 / _2
// when tools/import-cs2-knifefx.mjs put them in the user assets (models.knifefx: never shipped), else our own drawn
// streaks of the same layout. Nothing allocated per frame.
// b13 knifedecal — the mark as CS2's projected decal shows it (manhackcut*.vmat: csgo_projected_decals, F_NORMAL_MAP,
// F_SAMPLE_LIGHTMAP — FILES), no longer a flat grey card:
//  · LIT BY THE MAP: drawn as a modulating ("mod2x") decal — the framebuffer, already the map's own light, shadow, fog
//    and grade at that pixel, is multiplied by the mark (blend DST_COLOR × SRC + DST × SRC_COLOR = 2·src·dst; src 0.5
//    leaves it as it was). So a cut in a dark tunnel is dark, in the sun it is sunlit, on every preset and map, with no
//    light lookup per mark. The scuff's colour darkens what is under it by its alpha (colour ÷ CUT_REF: OURS — CS2
//    puts the scuff's own grey in place of the surface's albedo, which a forward pass cannot read back).
//  · CUT INTO IT: CS2's normal map (knife_scuff_<n>_normal, imported beside the colour: models.knifefx.normals; without
//    it a relief derived from the scuff's alpha, a groove) shades each streak's two sides against the light at the mark
//    (gd-knife-fx.js cutLight: the sun where it reaches, else the sky above), as the map's own normal maps are shaded
//    against its directional lightmap (cs2-render.js cs2Dir: the same ratio form, ≤ 2×).
//  · ON THE SURFACE: fitted to CS2's triangles at placement (gd-knife-fx.js fitCut, opts.probe): onto the drawn wall's
//    plane, cut off where the face ends (an edge, a corner, a door frame — never hanging in the air), none on a grate,
//    a fence or a clip. The UVs are cut with the corners: the picture is never stretched.
// Still one instanced draw, the same caps.
import * as THREE from './three.module.js';
import { HIT_WALL_DELAY, WALL_EVENT, fleshEvent, cutQuad, worldHit, HU, fitCut, cutLight } from './gd-knife-fx.js';
import { gdPresetNow } from './gd-preset.js';

export const CUT_N = 32;
export const cutCap = decals => Math.max(8, Math.min(CUT_N, Math.floor((+decals || 128) / 4)));
const PEND_N = 16;
// b13 knifedecal: CS2's specular on the cut (manhackcut*.vmat F_SPECULAR_DIRECT 1 — FILES). Its roughness is the normal
// map's alpha (knife_scuff_1_normal: 128 / 255 off the streaks, 139 on them — FILES, read from the exported vtex), so a
// constant 0.55 here (the import keeps the alpha opaque). Blinn exponent 2 / r⁴ − 2 ≈ 20; gain: a dielectric's F0 0.04 ×
// (exp + 8) / 8π over a CUT_REF albedo's diffuse 0.3 / π ≈ 0.47 (the light the surface already shows is the 1). Only the
// change the cut's normal makes is added (the flat wall's own highlight taken out, × the scuff's alpha): no card edge.
export const CUT_SPEC = { rough: .55, exp: Math.round(2 / .55 ** 4 - 2), gain: .47 };
export const CUT_REF = .3;   // OURS: the linear albedo the scuff's colour is measured against (CS2's maps' walls ≈ 0.2–0.45)

// Our own scuff pictures (never CS2's): a 2 × 1 atlas of 128 px cells, each a few thin tapered grey streaks across the
// middle band, as knife_scuff_1 / _2 lie (alpha: the mark; colour: grey ≈ 104 / 255, the CS2 picture's mean).
export function builtinScuffs(W = 256) {
  const H = W / 2, C = H, A = new Uint8Array(W * H * 4); let s = 1234567;
  const rnd = () => { s = (Math.imul(s, 1103515245) + 12345) >>> 0; return s / 4294967296; };
  for (let cell = 0; cell < 2; cell++) { const x0 = cell * C;
    for (let k = 0; k < (cell ? 7 : 5); k++) { const y = C * (.45 + rnd() * .1), a0 = C * (.08 + rnd() * .2), a1 = C * (.6 + rnd() * .3), th = 1 + rnd() * 1.6, sl = (rnd() - .5) * .05;
      for (let x = Math.floor(a0); x < a1; x++) { const f = (x - a0) / (a1 - a0), taper = Math.sin(Math.PI * f), yc = y + (x - a0) * sl;
        for (let dy = -3; dy <= 3; dy++) { const yy = Math.round(yc + dy); if (yy < 0 || yy >= H) continue; const v = Math.max(0, 1 - Math.abs(dy) / (th * taper + .4)) * taper; if (v <= 0) continue;
          const i = (yy * W + x0 + x) * 4, al = Math.min(255, A[i + 3] + v * 200); A[i] = A[i + 1] = A[i + 2] = 104; A[i + 3] = al; } } } }
  return A; }
// The relief of a scuff picture without CS2's normal map: its alpha as a groove's depth (OURS), a tangent-space normal
// map (flat 128 128 255; green up — the picture's top — as CS2's knife_scuff_<n>_normal reads: a streak's upper side
// faces down, measured in the file).
export function scuffNormals(A, W, H, depth = 3) {
  const N = new Uint8Array(W * H * 4), a = (x, y) => A[((Math.min(H - 1, Math.max(0, y)) * W) + Math.min(W - 1, Math.max(0, x))) * 4 + 3] / 255;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const gx = (a(x + 1, y) - a(x - 1, y)) * depth, gy = (a(x, y - 1) - a(x, y + 1)) * depth;   // (height = −alpha; rows run down the picture)
    const l = Math.hypot(gx, gy, 1), i = (y * W + x) * 4; N[i] = Math.round((gx / l * .5 + .5) * 255); N[i + 1] = Math.round((gy / l * .5 + .5) * 255); N[i + 2] = Math.round((1 / l * .5 + .5) * 255); N[i + 3] = 255; }
  return N; }

// aC: centre, aU: half-width axis + atlas cell, aW: half-height axis + shown, aR: the kept part (−1…1 of each half axis:
// u0 u1 v0 v1 — fitCut), aL: the light in the mark's frame (T = U, B = W, N) + its directional share (cutLight).
const VS = `attribute vec4 aC; attribute vec4 aU; attribute vec4 aW; attribute vec4 aR; attribute vec4 aL; varying vec2 vUv; varying vec4 vL; varying vec3 vV;
void main() { float s = mix(aR.x, aR.y, position.x + 0.5), t = mix(aR.z, aR.w, position.y + 0.5); vec3 p = aC.xyz + aU.xyz * s + aW.xyz * t;
  vUv = vec2((aU.w + s * 0.5 + 0.5) * 0.5, t * 0.5 + 0.5); vL = aL;
  vec3 T = normalize(aU.xyz), B = normalize(aW.xyz), N = cross(T, B), e = normalize(cameraPosition - p); vV = vec3(dot(e, T), dot(e, B), dot(e, N));
  gl_Position = aW.w > 0.0 ? projectionMatrix * viewMatrix * vec4(p, 1.0) : vec4(0.0, 0.0, 2.0, 1.0); }`;
// mod2x: out = 2 · src · dst — src = the factor the lit surface is multiplied by, halved (encoded for the target first:
// on the screen the factor applies to sRGB values, in the linear post target to linear ones — the same change either way).
// (uFlat: the picture's own flat texel, decoded — CS2's is 126 126 254 — so a flat texel shades exactly 1: no card edge)
const FS = `uniform sampler2D uMap; uniform sampler2D uNrm; uniform float uRef; uniform vec3 uFlat; uniform vec2 uSpec; varying vec2 vUv; varying vec4 vL; varying vec3 vV;
void main() { vec4 t = texture2D(uMap, vUv); vec3 n = normalize(texture2D(uNrm, vUv).xyz * 2.0 - 1.0 - uFlat + vec3(0.0, 0.0, 1.0));
  float r = mix(1.0, min(max(dot(n, vL.xyz), 0.0) / max(vL.z, 0.05), 2.0), vL.w);
  vec3 h = normalize(vL.xyz + normalize(vV)); float sp = max(pow(max(dot(n, h), 0.0), uSpec.x) * max(dot(n, vL.xyz), 0.0) - pow(max(h.z, 0.0), uSpec.x) * max(vL.z, 0.0), 0.0) * uSpec.y * t.a * vL.w;
  vec3 m = mix(vec3(1.0), clamp(t.rgb / uRef, 0.0, 1.0), t.a) * r + sp; if (abs(m.r - 1.0) + abs(m.g - 1.0) + abs(m.b - 1.0) < 0.006) discard;
  gl_FragColor = vec4(m, 1.0);
  #include <colorspace_fragment>
  gl_FragColor = vec4(min(gl_FragColor.rgb * 0.5, vec3(1.0)), 1.0);
}`;

// opts: impacts (gd-impacts.js: schedule — the surface's particles), play(id, o) (gd-sounds.js gdPlay), game() (the
// state: combat.kf / bl), me() (your key), on() (in a match), hostNow() (ms), posOf(key) → the swinger's eye {x, y, z}
// or null, send(action) (lan.combat), lightAt(x, y, z) → 0.3…1.1 shade or null, pick(o, d, far) → a prop's index or −1.
// probe(ax…bz, sightOnly, out) → CS2's triangles' first crossing (arena-maps.js boxes.nadeMesh.first; null: the mark as
// placed), sun() → the map's sun direction [x, y, z] (cs2-render.js BAKED.uSunDir; null: the sky only).
// visual() → the map's drawn group (b13 run 3: the mark is set onto the DRAWN face — visProbe below; null: on the collision).
// visProbe(group()): the drawn triangles' first crossing of a short segment, as probe's (ax…bz, out) → fraction (Infinity:
// none, null: no group) + the face's world normal into out. Only meshes whose world box the segment's box meets are
// searched (boxes cached per map); in those, a tight loop over the raw index / position arrays in the mesh's own space
// throws out every triangle whose bounds miss the segment's (6 compares) and tests the rest (Möller–Trumbore, both
// faces), block by block: each run of VIS_BLOCK triangles (in the file's order, which keeps them close together) has
// its bounds, made once per mesh (the first time it is near a hit, or ahead of time: warm(ms) — a slice of the meshes
// each idle frame after a map loads; ≈ 24 bytes per block). Nothing allocated per call. (THREE's Raycaster on the same
// meshes: 30–70 ms a hit on Dust II — measured; this: see the browser test's fit cost.) Positions that are not plain
// floats: THREE's raycast.
export const VIS_BLOCK = 128, VIS_WARM_MS = 1;
export function visProbe(group) {
  let G = null, list = [], kids = -1, warmI = 0; const S = new THREE.Box3(), A = new THREE.Vector3(), Bv = new THREE.Vector3(), D = new THREE.Vector3(), rc = new THREE.Raycaster(), hits = [], N = new THREE.Vector3();
  const sig = g => { let k = g.children.length * 65536; for (const c of g.children) k += c.children.length; return k; },   // (the map's drawn group and its sub-groups: a map change or a late load rebuilds the list)
    build = g => { list = []; G = g; kids = sig(g); g.updateMatrixWorld?.(); g.traverse(m => { if (!m.isMesh || m.isInstancedMesh || m.isSkinnedMesh || m.userData?.gd || !m.geometry?.attributes?.position) return; for (let q = m; q; q = q.parent) if (q.userData?.mover || q.userData?.cs2Mover) return; /* (doors and panes move: not a face to cut) */
    const gb = m.geometry.boundingBox || (m.geometry.computeBoundingBox(), m.geometry.boundingBox); if (!gb) return; const pa = m.geometry.attributes.position, raw = pa.isInterleavedBufferAttribute ? pa.data.array : pa.array, fast = raw instanceof Float32Array && !pa.normalized && pa.itemSize >= 3;
    list.push({ m, box: gb.clone().applyMatrix4(m.matrixWorld), inv: m.matrixWorld.clone().invert(), nm: new THREE.Matrix3().getNormalMatrix(m.matrixWorld), fast, P: raw, st: pa.isInterleavedBufferAttribute ? pa.data.stride : pa.itemSize, off: pa.isInterleavedBufferAttribute ? pa.offset : 0, I: m.geometry.index?.array || null, n: m.geometry.index ? m.geometry.index.count : pa.count, bb: null }); }); warmI = 0; };
  const blocks = e => { const P = e.P, I = e.I, st = e.st, off = e.off, n = e.n, nb = Math.ceil(n / 3 / VIS_BLOCK), bb = new Float32Array(nb * 6);
    for (let k = 0; k < nb; k++) { let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity; const end = Math.min(n, (k + 1) * VIS_BLOCK * 3);
      for (let i = k * VIS_BLOCK * 3; i < end; i++) { const a = (I ? I[i] : i) * st + off, x = P[a], y = P[a + 1], z = P[a + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; }
      bb[k * 6] = x0; bb[k * 6 + 1] = y0; bb[k * 6 + 2] = z0; bb[k * 6 + 3] = x1; bb[k * 6 + 4] = y1; bb[k * 6 + 5] = z1; } e.bb = bb; };
  let bt, bnx, bny, bnz, bE = null;
  const tri = (e, ox, oy, oz, dx, dy, dz) => { const P = e.P, I = e.I, st = e.st, off = e.off, n = e.n;
    const x0 = Math.min(ox, ox + dx) - 1e-4, x1 = Math.max(ox, ox + dx) + 1e-4, y0 = Math.min(oy, oy + dy) - 1e-4, y1 = Math.max(oy, oy + dy) + 1e-4, z0 = Math.min(oz, oz + dz) - 1e-4, z1 = Math.max(oz, oz + dz) + 1e-4;
    const bb = e.bb || (blocks(e), e.bb), nb = bb.length / 6;
    for (let k = 0; k < nb; k++) { const o = k * 6; if (bb[o] > x1 || bb[o + 3] < x0 || bb[o + 1] > y1 || bb[o + 4] < y0 || bb[o + 2] > z1 || bb[o + 5] < z0) continue; const end = Math.min(n, (k + 1) * VIS_BLOCK * 3);
    for (let i = k * VIS_BLOCK * 3; i < end; i += 3) { const a = (I ? I[i] : i) * st + off, b = (I ? I[i + 1] : i + 1) * st + off, c = (I ? I[i + 2] : i + 2) * st + off;
      const ax = P[a], bx = P[b], cx = P[c]; if ((ax < x0 && bx < x0 && cx < x0) || (ax > x1 && bx > x1 && cx > x1)) continue;
      const ay = P[a + 1], by = P[b + 1], cy = P[c + 1]; if ((ay < y0 && by < y0 && cy < y0) || (ay > y1 && by > y1 && cy > y1)) continue;
      const az = P[a + 2], bz = P[b + 2], cz = P[c + 2]; if ((az < z0 && bz < z0 && cz < z0) || (az > z1 && bz > z1 && cz > z1)) continue;
      const e1x = bx - ax, e1y = by - ay, e1z = bz - az, e2x = cx - ax, e2y = cy - ay, e2z = cz - az, px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, det = e1x * px + e1y * py + e1z * pz; if (Math.abs(det) < 1e-12) continue;
      const iv = 1 / det, tx = ox - ax, ty = oy - ay, tz = oz - az, u = (tx * px + ty * py + tz * pz) * iv; if (u < 0 || u > 1) continue; const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x, v = (dx * qx + dy * qy + dz * qz) * iv; if (v < 0 || u + v > 1) continue;
      const t = (e2x * qx + e2y * qy + e2z * qz) * iv; if (t < 0 || t > 1 || t >= bt) continue; bt = t; bnx = e1y * e2z - e1z * e2y; bny = e1z * e2x - e1x * e2z; bnz = e1x * e2y - e1y * e2x; bE = e; } } };
  const probeFn = (ax, ay, az, bx, by, bz, out) => { const g = typeof group === 'function' ? group() : group; if (!g) return null; if (g !== G || sig(g) !== kids) build(g);
    S.makeEmpty(); S.expandByPoint(A.set(ax, ay, az)); S.expandByPoint(Bv.set(bx, by, bz)); const L = Math.hypot(bx - ax, by - ay, bz - az); if (!(L > 0)) return Infinity; bt = Infinity; bE = null;
    for (let i = 0; i < list.length; i++) { const e = list[i]; if (!e.m.visible || !e.box.intersectsBox(S)) continue;
      if (e.fast) { A.set(ax, ay, az).applyMatrix4(e.inv); Bv.set(bx, by, bz).applyMatrix4(e.inv); tri(e, A.x, A.y, A.z, Bv.x - A.x, Bv.y - A.y, Bv.z - A.z); continue; }
      A.set(ax, ay, az); D.set(bx - ax, by - ay, bz - az).divideScalar(L); rc.set(A, D); rc.near = 0; rc.far = L; hits.length = 0; try { e.m.raycast(rc, hits); } catch {}
      for (const h of hits) if (h.face && h.distance / L < bt) { bt = h.distance / L; bnx = h.face.normal.x; bny = h.face.normal.y; bnz = h.face.normal.z; bE = e; } }
    if (!bE) return Infinity; N.set(bnx, bny, bnz).applyMatrix3(bE.nm).normalize(); out[0] = N.x; out[1] = N.y; out[2] = N.z; return bt; };
  // warm(ms): the block bounds of the next meshes, for at most ms (→ true once all are made). The view calls it each frame.
  probeFn.warm = ms => { const g = typeof group === 'function' ? group() : group; if (!g) return false; if (g !== G || sig(g) !== kids) build(g); if (warmI >= list.length) return true;
    const t0 = performance.now(); while (warmI < list.length && performance.now() - t0 < ms) { const e = list[warmI++]; if (e.fast && !e.bb) blocks(e); } return warmI >= list.length; };
  return probeFn; }
export function createKnifeFx(scene, { impacts = null, probe = null, visual = null, sun = null, play = null, game = () => null, me = () => '', on = () => true, hostNow = () => Date.now(), posOf = () => null, send = null, lightAt = null, pick = null, decals = () => gdPresetNow().decals } = {}) {
  const t0 = performance.now(), now = () => (performance.now() - t0) / 1000;
  // the marks' pool
  const p = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry(); g.index = p.index; g.setAttribute('position', p.getAttribute('position')); g.setAttribute('uv', p.getAttribute('uv')); g.instanceCount = CUT_N;
  const att = {}; for (const k of ['aC', 'aU', 'aW', 'aR', 'aL']) { const a = new THREE.InstancedBufferAttribute(new Float32Array(CUT_N * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); att[k] = a; }
  let tex = new THREE.DataTexture(builtinScuffs(), 256, 128, THREE.RGBAFormat); tex.colorSpace = THREE.SRGBColorSpace; tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.needsUpdate = true;
  const nrmOf = (A, W, H) => { const t = new THREE.DataTexture(scuffNormals(A, W, H), W, H, THREE.RGBAFormat); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; };
  let nrm = nrmOf(builtinScuffs(), 256, 128);
  const mat = new THREE.ShaderMaterial({ uniforms: { uMap: { value: tex }, uNrm: { value: nrm }, uRef: { value: CUT_REF }, uFlat: { value: new THREE.Vector3(1 / 255, 1 / 255, 1) }, uSpec: { value: new THREE.Vector2(CUT_SPEC.exp, CUT_SPEC.gain) } }, vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, toneMapped: false,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.DstColorFactor, blendDst: THREE.SrcColorFactor, blendEquationAlpha: THREE.AddEquation, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });   // (b13 knifedecal: mod2x — the map's light under it kept)
  mat.userData.shared = true; const mesh = new THREE.Mesh(g, mat); mesh.name = 'gd-knife-cuts'; mesh.frustumCulled = false; mesh.visible = false; mesh.matrixAutoUpdate = false; mesh.renderOrder = -1; mesh.userData.gd = true; mesh.userData.warm = true; mesh.userData.noPool = true; scene?.add(mesh);
  let head = 0, count = 0, cs2 = false, cs2n = false, full = false; const Q = { c: [0, 0, 0], u: [0, 0, 0], w: [0, 0, 0], tex: 0, size: [0, 0] }, CROP = [-1, 1, -1, 1], LT = [0, 0, 1, 0];
  const stats = { local: 0, remote: 0, flesh: 0, cuts: 0, sent: 0, sounds: 0, last: null, skipped: 0, fitted: 0, clipped: 0, sunlit: 0, fitMs: 0, lastCut: null, onDrawn: 0, warm: false }; const VIS = visual ? visProbe(visual) : null;
  function cut(px, py, pz, nx, ny, nz, dx, dy, dz) {
    cutQuad(px, py, pz, nx, ny, nz, dx, dy, dz, Q); const f0 = performance.now(), fit = fitCut(Q, probe, CROP, VIS);   // (b13 knifedecal: onto CS2's surface, cut at its edges — or none on a grate / in the air)
    if (fit < 0) { stats.skipped++; stats.fitMs = performance.now() - f0; stats.lastCut = { fit, crop: null }; return; } if (fit > 0) { stats.fitted++; if (CROP[0] > -1 || CROP[1] < 1 || CROP[2] > -1 || CROP[3] < 1) stats.clipped++; }
    let sd = null; try { sd = sun ? sun() : null; } catch {} if (cutLight(Q, sd, probe, LT)) stats.sunlit++; stats.fitMs = performance.now() - f0; if (Q.vis !== null) stats.onDrawn++; stats.lastCut = { fit, vis: Q.vis, crop: CROP.slice(), light: LT.slice(), c: Q.c.slice(), u: Q.u.slice(), w: Q.w.slice(), tex: Q.tex };
    const cap = cutCap(decals()); if (count > cap) { att.aW.array.fill(0, cap * 4); for (const k in att) att[k].clearUpdateRanges?.(); count = cap; full = true; } /* (review: the preset lowered mid-round — the marks past the new cap go) */ if (head >= cap) head = 0; const q = head * 4; head = (head + 1) % cap; if (count < cap) count++;
    const C = att.aC.array, U = att.aU.array, W = att.aW.array, R = att.aR.array, Lr = att.aL.array;   // (the map's light: the framebuffer itself — mod2x; lightAt no longer needed)
    C[q] = Q.c[0]; C[q + 1] = Q.c[1]; C[q + 2] = Q.c[2]; C[q + 3] = 1; R[q] = CROP[0]; R[q + 1] = CROP[1]; R[q + 2] = CROP[2]; R[q + 3] = CROP[3]; Lr[q] = LT[0]; Lr[q + 1] = LT[1]; Lr[q + 2] = LT[2]; Lr[q + 3] = LT[3];
    U[q] = Q.u[0]; U[q + 1] = Q.u[1]; U[q + 2] = Q.u[2]; U[q + 3] = Q.tex; W[q] = Q.w[0]; W[q + 1] = Q.w[1]; W[q + 2] = Q.w[2]; W[q + 3] = 1;
    for (const k in att) { const a = att[k]; if (!full) a.addUpdateRange?.(q, 4); a.needsUpdate = true; }   // (after a clear in this frame: the whole arrays go up)
    mesh.visible = true; stats.cuts++; }
  function clear() { att.aW.array.fill(0); for (const k in att) { att[k].clearUpdateRanges?.(); att[k].needsUpdate = true; } full = true; head = 0; count = 0; mesh.visible = false; }
  // what is still to come at the HitWall's moment: the surface sound, the mark (a fixed ring)
  const PT = new Float64Array(PEND_N), PV = new Float32Array(PEND_N * 9), PF = new Uint8Array(PEND_N), PM = new Array(PEND_N).fill(null); let pHead = 0, pN = 0;
  // One hit: x…z the point, n the surface normal (towards the swinger), d the swing, mat the surface, flags: 1 a mark
  // (not on a mover or a prop), 2 particles and the surface sound (not a prop). eye: the swinger's (null: yours — 2D).
  function hit(x, y, z, nx, ny, nz, dx, dy, dz, mat, flags, eye, src, len) {
    play?.(WALL_EVENT, eye ? { at: eye, src } : { src: 'me' }); stats.sounds++;   // (HitWall: its own 0.09 s delay — gd-sounds.js applies the event's delay)
    if (flags & 2) impacts?.schedule(HIT_WALL_DELAY, x, y, z, nx, ny, nz, dx, dy, dz, mat, false, false, len);
    if (pN >= PEND_N) return; const i = (pHead + pN) % PEND_N, o = i * 9; pN++; PT[i] = now() + HIT_WALL_DELAY; PF[i] = flags; PM[i] = mat;
    PV[o] = x; PV[o + 1] = y; PV[o + 2] = z; PV[o + 3] = nx; PV[o + 4] = ny; PV[o + 5] = nz; PV[o + 6] = dx; PV[o + 7] = dy; PV[o + 8] = dz; }
  const SND = { at: { x: 0, y: 0, z: 0 }, src: null };
  function due(t) { while (pN && PT[pHead] <= t) { const o = pHead * 9, f = PF[pHead], m = PM[pHead]; PM[pHead] = null;
      if (f & 2) { SND.at.x = PV[o]; SND.at.y = PV[o + 1]; SND.at.z = PV[o + 2]; play?.('impact.' + family(m), SND); stats.sounds++; }
      if (f & 1) cut(PV[o], PV[o + 1], PV[o + 2], PV[o + 3], PV[o + 4], PV[o + 5], PV[o + 6], PV[o + 7], PV[o + 8]);
      pHead = (pHead + 1) % PEND_N; pN--; } }
  // the map's sun (cs2-render.js BAKED.uSunDir: world space, set per map) unless opts.sun says otherwise
  if (!sun && typeof document !== 'undefined') import('./cs2-render.js').then(m => { const v = m.BAKED?.uSunDir?.value; if (v) { const S = [0, 1, 0]; sun = () => { S[0] = v.x; S[1] = v.y; S[2] = v.z; return S; }; } }).catch(() => {});
  let family = () => 'concrete'; import('./gd-sounds.js').then(m => { if (m.impactFamily) family = m.impactFamily; }).catch(() => {});
  // Your swing that met no one (weapons.js 'gd-knife' detail: ox…dz, reach, attack, hit — worldHit's, or none).
  const WH = {};
  function local(d) {
    if (!d || !on()) return false; const H = d.hit, k = pick && Number.isFinite(d.ox) ? pick(d.ox, d.oy, d.oz, d.dx, d.dy, d.dz, H ? H.t : d.reach) : -1;
    if (k >= 0) { d.prop = k; /* (review: weapons.js reads it back — CS2's hit clip, and others hear no miss whoosh) */ hit(0, 0, 0, 0, 1, 0, d.dx, d.dy, d.dz, null, 0, null, 'me', NaN); stats.local++; stats.last = { prop: k, attack: d.attack }; send?.({ type: 'knifefx', p: [d.ox + d.dx * (H ? H.t : d.reach), d.oy + d.dy * (H ? H.t : d.reach), d.oz + d.dz * (H ? H.t : d.reach)], n: [-d.dx, -d.dy, -d.dz], d: [d.dx, d.dy, d.dz], m: null, a: d.attack, pr: 1 }); stats.sent++; return true; }
    if (!H) return false; const flags = 2 | (H.mover ? 0 : 1);
    hit(H.x, H.y, H.z, H.nx, H.ny, H.nz, d.dx, d.dy, d.dz, H.mat, flags, null, 'me', H.t / HU); stats.local++; stats.last = { mat: H.mat, attack: d.attack, mover: !!H.mover, t: H.t };
    send?.({ type: 'knifefx', p: [H.x, H.y, H.z], n: [H.nx, H.ny, H.nz], d: [d.dx, d.dy, d.dz], m: H.mat, a: d.attack, mv: H.mover ? 1 : 0 }); stats.sent++; return true; }
  // the host's records: newer than the last seen, not yours; a join (nothing seen yet) takes none of the old ones
  let seenK = -1, seenB = -1, kMap, kMatch, kN, kSeen = false; const EYE = { x: 0, y: 0, z: 0 };
  const eyeOf = (s, px, py, pz) => { const e = posOf(s); if (e && Number.isFinite(e.x + e.y + e.z)) { EYE.x = e.x; EYE.y = e.y; EYE.z = e.z; } else { EYE.x = px; EYE.y = py; EYE.z = pz; } return EYE; };
  function update() {
    full = false; const G = game(), t = now(); if (!on()) { pN = 0; if (mesh.visible) clear(); return; }
    const C = G?.combat, d = C?.d, map = G?.arena?.map ?? null, match = d ? d.match ?? null : null, n = d ? d.n ?? null : null;
    if (kSeen && (map !== kMap || match !== kMatch || n !== kN) && mesh.visible) clear(); kSeen = true; kMap = map; kMatch = match; kN = n;
    const mine = me(), hn = hostNow();
    const K = C?.kf; if (K?.length) { if (seenK < 0) seenK = +K[K.length - 1].i; else for (const r of K) { if (!(+r.i > seenK)) continue; seenK = +r.i; if (r.s === mine || hn - r.at > 1500 || !r.p || !r.n || !r.d) continue;
        hit(r.p[0], r.p[1], r.p[2], r.n[0], r.n[1], r.n[2], r.d[0], r.d[1], r.d[2], r.m ?? null, r.pr ? 0 : 2 | (r.mv ? 0 : 1), eyeOf(r.s, r.p[0], r.p[1], r.p[2]), r.s || null, NaN); stats.remote++; } }
    else if (seenK < 0 && C) seenK = 0;
    const B = C?.bl; if (B?.length) { if (seenB < 0) seenB = +B[B.length - 1].i; else for (const r of B) { if (!(+r.i > seenB)) continue; seenB = +r.i; if (!r.kn || r.s === mine || hn - r.at > 1500 || !r.p) continue;
        play?.(fleshEvent(!!r.ka), { at: eyeOf(r.s, r.p[0], r.p[1], r.p[2]), src: r.s || null }); stats.flesh++; stats.sounds++; } }
    else if (seenB < 0 && C) seenB = 0;
    due(t); if (VIS && map !== null) try { stats.warm = VIS.warm(VIS_WARM_MS); } catch {} }   // (b13 knifedecal: the drawn triangles' block bounds made ahead of the first slash, ≤ VIS_WARM_MS a frame until done)
  // CS2's scuffs once imported (tools/import-cs2-knifefx.mjs → models.knifefx.scuffs: [knife_scuff_1, knife_scuff_2]): one 2 × 1 atlas;
  // b13 knifedecal: and their normal maps (models.knifefx.normals, the same layout: a second atlas, linear — its flat texel read
  // back for uFlat), else a relief derived from the scuffs' alpha. Cells of 512 px (the pictures' own size), 256 on Low.
  if (typeof document !== 'undefined' && typeof fetch === 'function') import('./user-assets.js').then(({ userAssets, userAssetURL }) => userAssets().then(ua => { const F = ua?.models?.knifefx; if (!Array.isArray(F?.scuffs) || F.scuffs.length < 2) return;
    const files = F.scuffs.slice(0, 2).concat(Array.isArray(F.normals) && F.normals.length >= 2 ? F.normals.slice(0, 2) : []), Z = (() => { try { return gdPresetNow().base === 'Low' ? 256 : 512; } catch { return 512; } })();
    let got = 0; const atlas = (i0, opts) => { const cv = document.createElement('canvas'); cv.width = 2 * Z; cv.height = Z; const x = cv.getContext('2d', opts); x.imageSmoothingQuality = 'high'; x.drawImage(imgs[i0], 0, 0, Z, Z); x.drawImage(imgs[i0 + 1], Z, 0, Z, Z); return [cv, x]; };
    const imgs = files.map(f => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => { if (++got < files.length) return;
      const [cv, cx] = atlas(0); const t2 = new THREE.CanvasTexture(cv); t2.colorSpace = THREE.SRGBColorSpace; t2.minFilter = THREE.LinearMipmapLinearFilter; t2.generateMipmaps = true; t2.anisotropy = 4; const old = tex; tex = t2; mat.uniforms.uMap.value = t2; old.dispose(); cs2 = true;
      let n2 = null; if (files.length === 4) { const [nv, nx] = atlas(2, { colorSpace: 'srgb' }); const px = nx.getImageData(1, 1, 1, 1).data; mat.uniforms.uFlat.value.set(px[0] / 255 * 2 - 1, px[1] / 255 * 2 - 1, px[2] / 255 * 2 - 1); n2 = new THREE.CanvasTexture(nv); cs2n = true; }   // (alpha 255 in the import: no premultiplied RGB)
      else { const D = cx.getImageData(0, 0, 2 * Z, Z).data; n2 = new THREE.DataTexture(scuffNormals(D, 2 * Z, Z), 2 * Z, Z, THREE.RGBAFormat); mat.uniforms.uFlat.value.set(1 / 255, 1 / 255, 1); }
      n2.colorSpace = THREE.NoColorSpace; n2.magFilter = THREE.LinearFilter; n2.minFilter = THREE.LinearMipmapLinearFilter; n2.generateMipmaps = true; n2.anisotropy = 4; n2.needsUpdate = true; const oldN = nrm; nrm = n2; mat.uniforms.uNrm.value = n2; oldN.dispose(); }; im.src = userAssetURL(ua, f); return im; }); })).catch(() => {});
  return { mesh, local, update, hit, clear, worldHit,
    get stats() { return { ...stats, marks: count, pending: pN, cs2, cs2n }; }, get pools() { return att; },
    warmObjects() { const m = new THREE.Mesh(g, mat); m.frustumCulled = false; return [m]; },
    dispose() { scene?.remove(mesh); g.dispose(); p.dispose(); mat.dispose(); tex.dispose(); nrm.dispose(); } };
}
