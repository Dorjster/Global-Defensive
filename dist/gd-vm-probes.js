// View-model light probes (3b C, Global Defensive): your own gun, knife and gloves lit by the map around you the way
// CS2 lights its view model — from light probes — instead of one fixed hemisphere rig (app.js: hemi, sun, rim) scaled by
// a single number (skin-render.js FP_LIGHT). Before: a sunlit gun in a tunnel's mouth was the same blue-grey on every
// side; a red wall beside you never tinted it.
//  · Bake (behind a loading card only — never in a match being played): at each probe point the map is drawn six times
//    into an 8 × 8 picture (one per cube face, fov 90°, HalfFloat when the GPU can read it back, else 8-bit), the
//    pictures projected on CPU to 9 spherical-harmonic coefficients (SH9: order 2, RGB) with the cosine lobe folded in
//    (irradiance: Ramamoorthi & Hanrahan's A0 = π, A1 = 2π/3, A2 = π/4), so the shader evaluates nine terms, no more.
//    The map's own grade and auto exposure are off while it draws (GRADE_U: the view model is graded once, at its own
//    output — not twice). A time budget per preset (Low 1.2 s, else 2.5 s), the rest of the points skipped (the nearest
//    baked one serves). Kept per map id for the page's life: a second match on the same map bakes nothing.
//  · Runtime: vmProbeTick (fp-view.js, beside fpLightTick, ~7 times a second) blends the 4 nearest probes (inverse
//    distance, height counted 3× — a probe on the floor above is not yours) into FP_SH, smoothed. One uniform array of
//    9 vec3 (shared object: no per-frame upkeep in any material), read in skin-render.js's LIGHT patch (tier 'fp' only)
//    and fp-view.js's armsShader: the view model's indirect diffuse (what the hemisphere light gave) becomes the probe's
//    irradiance; direct sun and the studio reflections stay as they were. FP_SH_ON.value 0 (nothing baked: other modes,
//    CI, a map not baked) = exactly the old look.
// Cheap on Low: nine uniforms and ~30 ALU per view-model pixel; the bake costs loading-card time only.
import * as THREE from './three.module.js';

export const FP_SH = { value: Array.from({ length: 9 }, () => new THREE.Vector3()) }, FP_SH_ON = { value: 0 };
// GLSL: the uniforms and the evaluation (n: a WORLD-space unit normal). Coefficient order: l0; l1 (y, z, x); l2 (xy, yz,
// 3z²−1, xz, x²−y²) — the convolved irradiance, linear RGB (the same order as shBasis below).
export const SH_PARS = `uniform vec3 uFpSH[9]; uniform float uFpShOn;
vec3 fpShIrr(vec3 n) {
  return uFpSH[0] * 0.282095 + uFpSH[1] * (0.488603 * n.y) + uFpSH[2] * (0.488603 * n.z) + uFpSH[3] * (0.488603 * n.x)
    + uFpSH[4] * (1.092548 * n.x * n.y) + uFpSH[5] * (1.092548 * n.y * n.z) + uFpSH[6] * (0.315392 * (3.0 * n.z * n.z - 1.0))
    + uFpSH[7] * (1.092548 * n.x * n.z) + uFpSH[8] * (0.546274 * (n.x * n.x - n.y * n.y)); }
`;
// The fragment step (after three.js's lights, before <aomap_fragment>: AO still darkens it). `k` is what the caller
// multiplies indirect light by afterwards (uSkLight / uArmLight: FP_LIGHT) — divided out here, the probe already holds
// the light where you stand. The world normal from the view-space `normal` (normal map applied) and viewMatrix.
export const shStep = (k, gate = '') => `if (uFpShOn > 0.5${gate}) { vec3 shN = inverseTransformDirection(normal, viewMatrix); reflectedLight.indirectDiffuse = max(fpShIrr(shN), vec3(0.0)) * BRDF_Lambert(material.diffuseColor) / max(${k}, 0.05); }\n`;
export const SH_UNIFORMS = { uFpSH: FP_SH, uFpShOn: FP_SH_ON };

// ── the math (exported for tests/gd-vm-probes.mjs) ──
export function shBasis(x, y, z, out = new Float64Array(9)) {
  out[0] = .282095; out[1] = .488603 * y; out[2] = .488603 * z; out[3] = .488603 * x;
  out[4] = 1.092548 * x * y; out[5] = 1.092548 * y * z; out[6] = .315392 * (3 * z * z - 1); out[7] = 1.092548 * x * z; out[8] = .546274 * (x * x - y * y); return out;
}
const BAND = [Math.PI, 2 * Math.PI / 3, 2 * Math.PI / 3, 2 * Math.PI / 3, Math.PI / 4, Math.PI / 4, Math.PI / 4, Math.PI / 4, Math.PI / 4];
// Cube faces as world directions: each { f: forward, r: right, u: up } — a texel (i, j) of an S × S face, row j counted
// from the BOTTOM (readPixels' order), looks along f + r·s + u·t, s, t ∈ (−1, 1) at its centre.
// faces: [{ f, r, u, px: Float32Array|Uint8Array|Uint16Array RGBA, scale (1 / 255 for bytes), half (true: Uint16 halves) }]
// → Float64Array(27): irradiance SH9, RGB interleaved per coefficient ([c0r, c0g, c0b, c1r…]).
export function shProject(faces, S) {
  const sh = new Float64Array(27), Y = new Float64Array(9); let wsum = 0;
  for (const F of faces) { const { f, r, u, px } = F, k = F.scale ?? 1;
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      const s = (2 * (i + .5) / S) - 1, t = (2 * (j + .5) / S) - 1, x = f[0] + r[0] * s + u[0] * t, y = f[1] + r[1] * s + u[1] * t, z = f[2] + r[2] * s + u[2] * t;
      const l2 = x * x + y * y + z * z, l = Math.sqrt(l2), w = 4 / (S * S) / (l2 * l);   // (the texel's solid angle: (2/S)² / (1 + s² + t²)^1.5)
      shBasis(x / l, y / l, z / l, Y); const o = (j * S + i) * 4, R = rd(px, o, F.half, k), G = rd(px, o + 1, F.half, k), B = rd(px, o + 2, F.half, k);
      for (let c = 0; c < 9; c++) { const yw = Y[c] * w; sh[c * 3] += R * yw; sh[c * 3 + 1] += G * yw; sh[c * 3 + 2] += B * yw; } wsum += w; } }
  const norm = wsum > 0 ? 4 * Math.PI / wsum : 1;   // (the texels' solid angles sum to 4π exactly only in the limit)
  for (let c = 0; c < 9; c++) for (let ch = 0; ch < 3; ch++) sh[c * 3 + ch] *= norm * BAND[c];
  return sh;
}
const rd = (px, o, half, k) => { const v = (half ? THREE.DataUtils.fromHalfFloat(px[o]) : px[o]) * k; return Number.isFinite(v) ? Math.max(0, Math.min(v, 64)) : 0; };   // (a NaN or a sun-disc spike never runs the probe away)
// The irradiance a probe gives a world normal (n unit) → [r, g, b] (what fpShIrr computes).
export function shIrradiance(sh, n) { const Y = shBasis(n[0], n[1], n[2]), o = [0, 0, 0]; for (let c = 0; c < 9; c++) for (let ch = 0; ch < 3; ch++) o[ch] += sh[c * 3 + ch] * Y[c]; return o; }

// ── points ──
// Where to bake on an arena map (map: arena-maps.js ARENA_MAPS[id], coordinates relative to the arena centre cx, cz):
// a grid over its size on its walkable floors (map.nav.floorAt; without a nav — the built-in maps — the floor at 0),
// plus each spawn, at the view model's height (eye). The grid's step widens until at most `max` points remain.
export function vmProbePoints(map, { cx = 0, cz = 0, eye = 9.7, max = 96, step = 24 } = {}) {
  if (!map?.size) return []; const [W, D] = map.size, nav = map.nav, floor = (x, z) => nav?.floorAt ? nav.floorAt(x, z) : 0;
  const make = st => { const out = [];
    for (let x = -W / 2 + st / 2; x < W / 2; x += st) for (let z = -D / 2 + st / 2; z < D / 2; z += st) { const f = floor(x, z); if (Number.isFinite(f)) out.push([x + cx, f + eye, z + cz]); }
    return out; };
  let st = Math.max(4, step), pts = make(st); while (pts.length > max && st < Math.max(W, D)) { st *= 1.25; pts = make(st); }
  // 1.9.4: the spawns first, then the grid in an interleaved order (bit-reversed index) — the bake stops at its time budget,
  // and the grid in row order baked only the map's west half (Mirage: 56 of 112 points on Medium, fewer on Low or a busy
  // machine), so the median the field is calibrated on (calibrate) — and how bright your gun drew — changed from run to
  // run and preset to preset (AWP | Gungnir's blue V .50 – .74 at the same spot). Now any prefix covers the whole map.
  const sp = []; for (const s of [...(map.t || []), ...(map.ct || [])].slice(0, 16)) { const [x, z, y] = s, f = Number.isFinite(y) ? y : floor(x, z); if (Number.isFinite(f)) sp.push([x + cx, f + eye, z + cz]); }
  return sp.concat(interleave(pts));
}
const interleave = a => { let b = 0; while ((1 << b) < a.length) b++; const rev = i => { let r = 0; for (let k = 0; k < b; k++) r |= (i >> k & 1) << (b - 1 - k); return r; };
  return a.map((p, i) => [rev(i), p]).sort((x, y) => x[0] - y[0]).map(x => x[1]); };

// ── calibration ──
// The map draws at its own scale (the CS2 look's light map before its exposure and grade), the view model's look was
// tuned under app.js's hemisphere light (sky #dfe9f0, ground #3b4249, 2.2: a mean irradiance of ~0.94 in luminance at
// FP_LIGHT 1). So a field is scaled once, as baked, to put its MEDIAN probe there: what changes from probe to probe —
// darker in a tunnel, warmer by a sandstone wall, lit from one side by a doorway — is the map's; the overall level is the
// one the gun, gloves and skins were tuned at. gain: a by-eye trim (1).
export const VM_PROBE = { target: .94, gain: 1 };
const lumOf = (sh, c = 0) => .2126 * sh[c * 3] + .7152 * sh[c * 3 + 1] + .0722 * sh[c * 3 + 2];
// (1.9.4 fix round 4: the median of every baked probe again, as before 1.9.4 — fix round 3 took the first 24 only, a
// different level from 1.9.3's on a machine that bakes them all: your gun, and the map's exposure that reads it, drew
// differently from 1.9.3 at the same spot. The interleaved order above already makes any prefix span the whole map.)
export function calibrate(probes, target = VM_PROBE.target * VM_PROBE.gain) {
  const L = probes.map(q => lumOf(q.sh) * .282095).filter(v => v > 0).sort((a, b) => a - b); if (!L.length) return 1;
  const k = target / L[L.length >> 1]; for (const q of probes) for (let i = 0; i < 27; i++) q.sh[i] *= k; return k;
}

// ── bake ──
const FACES = [[[1, 0, 0], [0, -1, 0]], [[-1, 0, 0], [0, -1, 0]], [[0, 1, 0], [0, 0, 1]], [[0, -1, 0], [0, 0, -1]], [[0, 0, 1], [0, -1, 0]], [[0, 0, -1], [0, -1, 0]]];   // (forward, up — any up works: the projection reads the camera's own axes)
const baked = new Map(), inflight = new Map();   // map key → { key, probes: [{ p: [x, y, z], sh }], done } · → its bake running
export const vmProbesFor = key => baked.get(key) || null;
let field = null; export const vmProbeField = () => field;
// Bake the probes for `key` (a map id) — or reuse them — and make them the field in use. A promise with .done (lab.js:
// its ready() waits on it behind the loading card, as fpSetsReady). opts: renderer, scene, points ([x, y, z] world),
// hide (objects hidden while it draws: the camera with your own view model, the HUD's scenes; every visible skinned
// mesh is hidden as well), size (8), maxMs, grade
// (uniform objects switched off while it draws: cs2-render.js GRADE_U's uGrade / uExpOn), wait (a frame's yield).
export function bakeVmProbes(key, { renderer, scene, points, hide = [], size = 8, maxMs = 2500, grade = [], wait = () => new Promise(r => setTimeout(r, 0)), clock = () => performance.now() } = {}) {
  if (inflight.has(key)) return inflight.get(key); const have = baked.get(key); if (have) { field = have; const p = Promise.resolve(have); p.done = true; return p; }
  if (!renderer || !scene || !points?.length) { field = null; FP_SH_ON.value = 0; const p = Promise.resolve(null); p.done = true; return p; }
  const rec = { key, probes: [], done: false };
  const run = async () => {
    const half = !!renderer.capabilities?.textureTypeReadable?.(THREE.HalfFloatType), type = half ? THREE.HalfFloatType : THREE.UnsignedByteType;
    const rt = new THREE.WebGLRenderTarget(size, size, { type, depthBuffer: true, generateMipmaps: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    const cam = new THREE.PerspectiveCamera(90, 1, .05, 4000), px = half ? new Uint16Array(size * size * 4) : new Uint8Array(size * size * 4), t0 = clock();
    try {
      for (const pt of points) {
        if (clock() - t0 > maxMs) break;
        const movers = []; scene.traverse(o => { if (o.isSkinnedMesh && o.visible) movers.push(o); });   // (agents, bots, ragdolls, a dropped knife's rig — anything skinned moves: never baked into the room's light. The map is static meshes)
        const vis = hide.map(o => o?.visible), saved = grade.map(u => u.value), was = renderer.getRenderTarget(), faces = [];
        hide.forEach(o => { if (o) o.visible = false; }); movers.forEach(o => { o.visible = false; }); grade.forEach(u => { u.value = 0; });
        try { cam.position.set(pt[0], pt[1], pt[2]);
          for (const [f, up] of FACES) { cam.up.set(up[0], up[1], up[2]); cam.lookAt(pt[0] + f[0], pt[1] + f[1], pt[2] + f[2]); cam.updateMatrixWorld(true); const e = cam.matrixWorld.elements;
            renderer.setRenderTarget(rt); renderer.render(scene, cam); renderer.readRenderTargetPixels(rt, 0, 0, size, size, px);
            faces.push({ f: [-e[8], -e[9], -e[10]], r: [e[0], e[1], e[2]], u: [e[4], e[5], e[6]], px: px.slice(), half, scale: half ? 1 : 1 / 255 }); } }   // (the camera's own axes: right, up, −z forward)
        finally { renderer.setRenderTarget(was); hide.forEach((o, i) => { if (o) o.visible = vis[i]; }); movers.forEach(o => { o.visible = true; }); grade.forEach((u, i) => { u.value = saved[i]; }); }
        const sh = shProject(faces, size); if (sh[0] + sh[1] + sh[2] > 1e-3) rec.probes.push({ p: pt.slice(0, 3), sh });   // (all black: a point inside a wall — never a probe)
        await wait();
      }
    } catch (e) { console.warn('view-model probes', e?.message); }
    finally { rt.dispose(); }
    rec.done = true; baked.set(key, rec); if (rec.probes.length) { rec.gain = calibrate(rec.probes); field = rec; } else field = null; return rec;   // (kept even empty — every point black, or the bake failed: lab.js's ready() polls this each frame behind the loading card, and a map that baked nothing must not bake again and again, the card never lifting)
  };
  const p = run(); p.done = false; inflight.set(key, p); const end = () => { p.done = true; inflight.delete(key); }; p.then(end, end); return p;
}
// Probes from elsewhere (tests; a later import that ships them): [{ p, sh }] for `key`.
export function setVmProbes(key, probes) { if (!probes?.length) { baked.delete(key); if (field?.key === key) useVmProbes(null); return; } const rec = { key, probes, done: true }; baked.set(key, rec); field = rec; }
// (lab.js, leaving the arena — another mode, the menu: useVmProbes(null); the field is the arena map's, and other modes
// share its coordinates)
export function useVmProbes(key) { field = key == null ? null : baked.get(key) || null; if (!field) FP_SH_ON.value = 0; return !!field; }
export function clearVmProbes() { baked.clear(); field = null; FP_SH_ON.value = 0; }

// ── runtime ──
const acc = new Float64Array(27), near = [];
let tickT = 0, warm = false;
// The blend at a world point (x, y, z) into out (Float64Array 27) → true when a probe is near enough (FAR: 80 units —
// outside the baked map, e.g. back in the hall, the old light again).
const FAR2 = 80 * 80;
export function vmProbeAt(x, y, z, out = acc, F = field) {
  const P = F?.probes; if (!P?.length) return false; near.length = 0;
  for (const q of P) { const dx = q.p[0] - x, dy = (q.p[1] - y) * 3, dz = q.p[2] - z, d = dx * dx + dy * dy + dz * dz; if (near.length < 4) { near.push([d, q]); near.sort((a, b) => a[0] - b[0]); } else if (d < near[3][0]) { near[3] = [d, q]; near.sort((a, b) => a[0] - b[0]); } }
  if (!near.length || near[0][0] > FAR2) return false;
  out.fill(0); let ws = 0; for (const [d, q] of near) { const w = 1 / (d + 1); ws += w; for (let i = 0; i < 27; i++) out[i] += q.sh[i] * w; } for (let i = 0; i < 27; i++) out[i] /= ws; return true;
}
const tmp = new Float64Array(27), wp = new THREE.Vector3();
// fp-view.js (each authored set's update): the field at the view model, a few times a second, eased (no pop crossing a
// doorway). obj: the set's root (its world position: your eye).
export function vmProbeTick(dt, obj) {
  if (!field || !obj) { if (FP_SH_ON.value) FP_SH_ON.value = 0; warm = false; return; }
  tickT -= dt; if (tickT > 0) return; tickT = .15; obj.getWorldPosition(wp); if (!vmProbeAt(wp.x, wp.y, wp.z, tmp)) { FP_SH_ON.value = 0; warm = false; return; }
  const k = warm ? .5 : 1, V = FP_SH.value; for (let c = 0; c < 9; c++) { const v = V[c]; v.x += (tmp[c * 3] - v.x) * k; v.y += (tmp[c * 3 + 1] - v.y) * k; v.z += (tmp[c * 3 + 2] - v.z) * k; }
  warm = true; FP_SH_ON.value = 1;
}
