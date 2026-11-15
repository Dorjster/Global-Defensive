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
// streaks of the same layout. Nothing allocated per hit or per frame.
import * as THREE from './three.module.js';
import { HIT_WALL_DELAY, WALL_EVENT, fleshEvent, cutQuad, worldHit, HU } from './gd-knife-fx.js';
import { gdPresetNow } from './gd-preset.js';

export const CUT_N = 32;
export const cutCap = decals => Math.max(8, Math.min(CUT_N, Math.floor((+decals || 128) / 4)));
const PEND_N = 16;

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

const VS = `attribute vec4 aC; attribute vec4 aU; attribute vec4 aW; varying vec2 vUv; varying float vL;
void main() { vec3 p = aC.xyz + aU.xyz * (position.x * 2.0) + aW.xyz * (position.y * 2.0);
  vUv = vec2((aU.w + uv.x) * 0.5, uv.y); vL = aC.w > 0.0 ? aC.w : 1.0;
  gl_Position = aW.w > 0.0 ? projectionMatrix * viewMatrix * vec4(p, 1.0) : vec4(0.0, 0.0, 2.0, 1.0); }`;
const FS = `uniform sampler2D uMap; varying vec2 vUv; varying float vL;
void main() { vec4 t = texture2D(uMap, vUv); if (t.a < 0.02) discard; gl_FragColor = vec4(t.rgb * vL, t.a);
  #include <colorspace_fragment>
}`;

// opts: impacts (gd-impacts.js: schedule — the surface's particles), play(id, o) (gd-sounds.js gdPlay), game() (the
// state: combat.kf / bl), me() (your key), on() (in a match), hostNow() (ms), posOf(key) → the swinger's eye {x, y, z}
// or null, send(action) (lan.combat), lightAt(x, y, z) → 0.3…1.1 shade or null, pick(o, d, far) → a prop's index or −1.
export function createKnifeFx(scene, { impacts = null, play = null, game = () => null, me = () => '', on = () => true, hostNow = () => Date.now(), posOf = () => null, send = null, lightAt = null, pick = null, decals = () => gdPresetNow().decals } = {}) {
  const t0 = performance.now(), now = () => (performance.now() - t0) / 1000;
  // the marks' pool
  const p = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry(); g.index = p.index; g.setAttribute('position', p.getAttribute('position')); g.setAttribute('uv', p.getAttribute('uv')); g.instanceCount = CUT_N;
  const att = {}; for (const k of ['aC', 'aU', 'aW']) { const a = new THREE.InstancedBufferAttribute(new Float32Array(CUT_N * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); att[k] = a; }
  let tex = new THREE.DataTexture(builtinScuffs(), 256, 128, THREE.RGBAFormat); tex.colorSpace = THREE.SRGBColorSpace; tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.needsUpdate = true;
  const mat = new THREE.ShaderMaterial({ uniforms: { uMap: { value: tex } }, vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, toneMapped: false });
  mat.userData.shared = true; const mesh = new THREE.Mesh(g, mat); mesh.name = 'gd-knife-cuts'; mesh.frustumCulled = false; mesh.visible = false; mesh.matrixAutoUpdate = false; mesh.renderOrder = -1; mesh.userData.gd = true; mesh.userData.warm = true; mesh.userData.noPool = true; scene?.add(mesh);
  let head = 0, count = 0, cs2 = false, full = false; const Q = { c: [0, 0, 0], u: [0, 0, 0], w: [0, 0, 0], tex: 0, size: [0, 0] };
  const stats = { local: 0, remote: 0, flesh: 0, cuts: 0, sent: 0, sounds: 0, last: null };
  function cut(px, py, pz, nx, ny, nz, dx, dy, dz) {
    cutQuad(px, py, pz, nx, ny, nz, dx, dy, dz, Q); const cap = cutCap(decals()); if (count > cap) { att.aW.array.fill(0, cap * 4); for (const k in att) att[k].clearUpdateRanges?.(); count = cap; full = true; } /* (review: the preset lowered mid-round — the marks past the new cap go) */ if (head >= cap) head = 0; const q = head * 4; head = (head + 1) % cap; if (count < cap) count++;
    const L = lightAt ? lightAt(px + nx * .3, py + ny * .3, pz + nz * .3) : 1, C = att.aC.array, U = att.aU.array, W = att.aW.array;
    C[q] = Q.c[0]; C[q + 1] = Q.c[1]; C[q + 2] = Q.c[2]; C[q + 3] = Number.isFinite(L) && L > 0 ? L : 1;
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
    due(t); }
  // CS2's scuffs once imported (tools/import-cs2-knifefx.mjs → models.knifefx.scuffs: [knife_scuff_1, knife_scuff_2]): one 2 × 1 atlas
  if (typeof document !== 'undefined' && typeof fetch === 'function') import('./user-assets.js').then(({ userAssets, userAssetURL }) => userAssets().then(ua => { const F = ua?.models?.knifefx; if (!Array.isArray(F?.scuffs) || F.scuffs.length < 2) return;
    let got = 0; const imgs = F.scuffs.slice(0, 2).map(f => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => { if (++got < 2) return; const cv = document.createElement('canvas'); cv.width = 512; cv.height = 256; const x = cv.getContext('2d'); x.drawImage(imgs[0], 0, 0, 256, 256); x.drawImage(imgs[1], 256, 0, 256, 256);
      const t2 = new THREE.CanvasTexture(cv); t2.colorSpace = THREE.SRGBColorSpace; t2.minFilter = THREE.LinearMipmapLinearFilter; t2.generateMipmaps = true; t2.anisotropy = 4; const old = tex; tex = t2; mat.uniforms.uMap.value = t2; old.dispose(); cs2 = true; }; im.src = userAssetURL(ua, f); return im; }); })).catch(() => {});
  return { mesh, local, update, hit, clear, worldHit,
    get stats() { return { ...stats, marks: count, pending: pN, cs2 }; }, get pools() { return att; },
    warmObjects() { const m = new THREE.Mesh(g, mat); m.frustumCulled = false; return [m]; },
    dispose() { scene?.remove(mesh); g.dispose(); p.dispose(); mat.dispose(); tex.dispose(); } };
}
