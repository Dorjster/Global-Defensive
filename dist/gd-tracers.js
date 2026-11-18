// Global Defensive bullet tracers, CS2's look: a thin bright streak leaving the muzzle along the bullet's real path
// (the same seeded bullets the host traces — weapons.js for your own, shotDirs for another player's or a bot's),
// flying fast, stopping where the bullet stopped (a wall, a body, the floor) and fading out quickly.
//  · Which shots draw one (v53 FEEDBACK, spec addendum 15: Settings → Global Defensive → Bullet tracers, per user,
//    tracerMode() below — live-settings.js's live.tracers rule; nothing sent over LAN — every computer chooses for the bullets it sees):
//     – CS2 (the default): each gun's m_nTracerFrequency from the install's scripts/weapons.vdata (decompiled with
//       Source2Viewer-CLI 2026-11-05; per gun in TRACER_FREQ): 1 = every shot, 3 = every third (the rifles and SMGs),
//       0 = none (the MP5-SD; the USP-S and M4A1-S in their silencer-on mode — the vdata pair's second value, the mode
//       the guns are carried in here, weapons-data.js). Counted on the shot's own number (the pose's shot.n: shots n with
//       (n − 1) % f = 0, so every computer agrees on which); a shot without a number draws one. Shotguns: the same count
//       per bullet — Nova / XM1014 1: every pellet (how CS2 counts pellets is in its code, not its files: read so).
//     – Every bullet: every shot and pellet of every gun (52.0.5's rule — the user asked for it then).
//    Outside Global Defensive (gd false: fun-pistol.js passes gdOn()) every bullet, exactly as 52.0.5.
//  · One fixed pool (POOL streaks, each a core ribbon and a glow ribbon) in one camera-facing mesh — ONE draw, made and warmed at load (its shader is
//    built with the scene: samples()). A full pool reuses the oldest. update() writes the buffers in place: nothing is
//    made per frame or per shot.
import * as THREE from './three.module.js';
import { HU } from './weapons-data.js';
import { loadPreferences } from './player-preferences.js';
// (v53 FEEDBACK) The viewer's Bullet tracers setting — live-settings.js's rule (p.tracers 'every' | else 'cs2'), read here at
// the first shot and kept on every change. Not imported from live-settings: this module loads with the graphics chain
// (avatar → weapon-models → fun-pistol), and live-settings would then register its listener before a page (or a test)
// has its event target.
const TM = { m: null };
export function tracerMode() { if (TM.m === null) { const up = p => { TM.m = p?.tracers === 'every' ? 'every' : 'cs2'; }; up(loadPreferences()); globalThis.addEventListener?.('infra-preferences', e => up(e.detail || loadPreferences())); } return TM.m; }

// CS2's m_nTracerFrequency per Global Defensive gun (weapons.vdata; the class each id is, gd-reload-ref.js vdata).
export const TRACER_FREQ = Object.freeze({
  pistol: 1, usps: 0, p250: 1, fiveseven: 1, cz75: 1, tec9: 1, deagle: 1, cannon: 1,           // (glock [1, 1] · usp_silencer [1, 0]: silencer on 0 · p250 · fiveseven · cz75a · tec9 · deagle; cannon: Darja's Deagle, not GD)
  p2000: 1, elite: 1, revolver: 1, zeus: 1, taser: 1,                                           // (hkp2000 · elite · revolver [1, 1] · taser — the guns v53 adds, when present)
  mac10: 3, mp9: 3, mp7: 3, smg: 0, bizon: 3, ump45: 3, p90: 3,                                // (mp5sd 0)
  shotgun: 1, xm1014: 1, mag7: 1, sawedoff: 1,                                                  // (nova · xm1014 · mag7 · sawedoff)
  galil: 3, famas: 3, ak: 3, m4: 3, m4s: 0, sg553: 3, aug: 3,                                  // (galilar · famas [3, 3] · ak47 · m4a1 · m4a1_silencer [3, 0]: silencer on 0 · sg556 [3, 3] · aug [3, 3])
  ssg08: 1, sniper: 1, scar20: 1, g3sg1: 1, lmg: 1, negev: 1,                                  // (ssg08 · awp · scar20 · g3sg1 · m249 · negev)
  usps_off: 1, m4s_off: 3,                                                                       // (1.9.2 ITEM 10: the silencer off — the vdata pair's first value, gd-weapon-modes fxId)
});
export const TRACER_MODES = ['cs2', 'every'];
export const tracerFreq = id => TRACER_FREQ[id] ?? 1;   // (a gun not in the table: every shot)
// Does shot number n (the shooter's own count, as the pose carries it) draw a tracer? gd: in a Global Defensive match.
// mode: the viewer's setting. CS2: numbers 1, 1 + f, 1 + 2f…, none at f 0; n unknown: yes. Every bullet: always.
export function tracerShot(id, n, gd = true, mode = tracerMode()) { if (!gd || mode === 'every') return true; const f = tracerFreq(id); if (f <= 0) return false; return !Number.isFinite(n) || n < 1 || (n - 1) % f === 0; }
export const tracerPellet = (i, pellets) => true;   // (every pellet of a shot that draws: the count is per bullet — see above)

// The look (game units: HU = one Hammer unit), from CS2's weapon_tracers_assrifle.vpcf: a long thin streak (its trail
// grows to 1200 HU) flying 20 500 HU/s, white-hot at the head through orange to a red-orange tail, drawn twice — an
// added glow and a blended core (PARTICLE_OUTPUT_BLEND_MODE_ADD and _BLEND_ADD). Here: slower (12 000 HU/s: a 40 m
// shot stays on screen for about 8 frames), 300 HU (8 m) long (the user found 700 too long and 120 too short), running to the landing spot and shrinking into it, starting just past the muzzle (not inside your gun),
// shrinking into the stop after it lands and fading out. Widths: a world half-width, but never thinner on screen than
// minAng (radians of half-width: about 1 px core and 2.5 px glow across at 800 px: thin like CS2, the user found 2 px / 7 px too thick) nor fatter than maxAng (your own streak by
// the barrel stays a line, not a blob). The core is blended (alpha: shows on Dust II's white walls and bright sky),
// the glow is added on top (shines in the dark) — both in ONE draw: premultiplied colour (ONE, ONE_MINUS_SRC_ALPHA),
// the core with its alpha, the glow with alpha 0. Colours: sRGB as seen, kept linear for the shader.
const lin = (r, g, b, k = 1) => Object.freeze([r, g, b].map(c => Math.pow(c, 2.2) * k));
export const TRACER = Object.freeze({
  speed: 12000 * HU, length: 300 * HU, start: 14 * HU, fade: .06,
  core: Object.freeze({ width: .35 * HU, minAng: .0009, maxAng: .0016, head: lin(1, .9, .55), tail: lin(1, .58, .18), alpha: .97 }),
  glow: Object.freeze({ width: 1 * HU, minAng: .0016, maxAng: .0035, head: lin(1, .74, .34, .7), tail: lin(1, .48, .12, .4) }),
});
// (v53 GUNS8 final) The Zeus x27's own look — CS2's weapon_tracers_taser.vpcf (weapons.vdata weapon_taser m_szTracerParticle;
// decompiled with Source2Viewer-CLI 2026-11-05): its rope child weapon_tracers_taser_wire2 is an electric blue crackle
// (m_ColorMin / Max [149, 218–232, 255]), added (PARTICLE_OUTPUT_BLEND_MODE_ADD, overbright 4), radius up to 2 HU × 0.5
// in the middle of the path, shrinking to 0.35 (C_OP_InterpolateRadius) over its 0.4 s life, the last 0.1 s fading
// (C_OP_FadeOut). The path is there at once from the gun to the hit (C_INIT_CreateSequentialPathV2: no flight).
// (v53 ZEUS, batch 4b) Now drawn as CS2 shapes it, in OUR own geometry (no Valve texture or particle file): TWO wires
// (CS2's wire and wire2 children: 15-point sequential paths with a bulge, gravity −350 and −500 HU/s²) — here 12
// segments each, bowed sideways at the middle (bulge, each wire its own side, fixed per shot), sagging under its own
// gravity as it ages (ends held at the gun and the hit), crackling (every point but the ends jittered each frame), the
// colour (149, 225, 255) — and at the end CS2's hit glow (weapon_tracers_taser_hit: [143, 210, 241], radius .5 → 3 × over
// its life) with a few sparks (ours: falling, fading) where it met something. Its own small pool (ARCS shots × 2 wires ×
// 12 segments + glow + sparks) in ONE added draw, hidden while no arc lives; past 1000 HU from the eye it is not drawn
// (cull). Others see yours the same, in third person (fun-pistol.js shoot); a miss reaches 120 HU at most (m_flRange).
export const TASER = Object.freeze({ life: .4, fade: .1, endScale: .35, reach: 120 * HU, cull: 1000 * HU, segs: 12, wires: 2, sag: Object.freeze([350 * HU, 500 * HU]), bulge: 2.5 * HU, crackle: .7 * HU,
  core: Object.freeze({ width: .6 * HU, minAng: .0012, maxAng: .004, head: lin(149 / 255, 225 / 255, 1, 1.6), tail: lin(149 / 255, 225 / 255, 1, 1.6), alpha: .9 }),
  glow: Object.freeze({ width: 1 * HU, minAng: .0022, maxAng: .006, head: lin(149 / 255, 225 / 255, 1, 1.2), tail: lin(149 / 255, 225 / 255, 1, 1.2) }),
  hit: Object.freeze({ radius: 5 * HU, from: .5, to: 3, color: lin(143 / 255, 210 / 255, 241 / 255, 1.4) }),
  sparks: Object.freeze({ n: 6, life: .3, speed: Object.freeze([90 * HU, 220 * HU]), gravity: 600 * HU, len: .025, width: .25 * HU, color: lin(190 / 255, 235 / 255, 1, 1.5) }) });
export const TASER_NOTE = 'CS2 draws the taser as two sagging, bulging, crackling ropes with a hit glow; here the same shape in our own geometry (two 12-segment wires, a glow, sparks) in one added draw.';
export const ARCS = 4;   // (Zeus shots on screen at once: one each from 4 players within 0.4 s — a fifth takes the oldest)
export const POOL = 128;   // (every bullet traced: room for a Negev burst with others firing)

// The streak's picture (premultiplied: rgb = alpha = strength): bright from the middle to the head (u = 1, its tip
// softened), dimmer toward the tail (u = 0) without vanishing, soft across (v). A data texture: no canvas needed.
function streakTexture() {
  const W = 64, H = 16, d = new Uint8Array(W * H * 4), ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const u = (i + .5) / W, v = (j + .5) / H * 2 - 1;
    const f = ss(0, .06, u) * (.5 + .5 * ss(0, .55, u)) * (1 - .55 * ss(.95, 1, u)) * Math.exp(-4.5 * v * v), b = Math.round(255 * f), o = (j * W + i) * 4;
    d[o] = d[o + 1] = d[o + 2] = d[o + 3] = b;
  }
  const t = new THREE.DataTexture(d, W, H, THREE.RGBAFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true; return t;
}

// (v53 ZEUS) The arcs' picture (ours; rgb = strength, added): its left half a wire's soft line (bright along its middle,
// constant along), its right half a round glow for the hit — two cells of one tiny data texture.
function arcTexture() {
  const W = 64, H = 32, d = new Uint8Array(W * H * 4);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const v = (j + .5) / H * 2 - 1, o = (j * W + i) * 4; let f;
    if (i < W / 2) f = Math.exp(-5 * v * v) * (.75 + .25 * Math.exp(-40 * v * v)); else { const u = ((i - W / 2) + .5) / (W / 2) * 2 - 1, r2 = u * u + v * v; f = r2 >= 1 ? 0 : Math.exp(-4 * r2) * (1 - r2); }
    d[o] = d[o + 1] = d[o + 2] = d[o + 3] = Math.round(255 * f); }
  const t = new THREE.DataTexture(d, W, H, THREE.RGBAFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true; return t;
}

// The pool. scene: where the one mesh lives (always there: no add / remove, no shader rebuild). camera(): the eye the
// ribbons face (and whose distance sets their on-screen width).
export function createTracers(scene, { camera = () => null } = {}) {
  // Per streak: origin xyz, direction xyz, length to the stop, age (s; negative: not yet fired — a replayed burst's later shot).
  // Per streak two quads (8 vertices): the core, then the glow over it.
  const S = new Float32Array(POOL * 8), live = new Uint8Array(POOL), look = new Uint8Array(POOL);   /* (look: 1 the Zeus's, TASER — v53 GUNS8) */ let next = 0, active = 0, spawned = 0;
  const pos = new Float32Array(POOL * 8 * 3), col = new Float32Array(POOL * 8 * 4), uv = new Float32Array(POOL * 8 * 2), idx = new Uint16Array(POOL * 12);
  for (let i = 0; i < POOL * 2; i++) { uv.set([0, 0, 0, 1, 1, 1, 1, 0], i * 8); const v = i * 4; idx.set([v, v + 1, v + 2, v, v + 2, v + 3], i * 6); }
  const geo = new THREE.BufferGeometry(), P = new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage), C = new THREE.BufferAttribute(col, 4).setUsage(THREE.DynamicDrawUsage);   // (RGBA, premultiplied: the core's alpha, the glow's 0)
  geo.setAttribute('position', P); geo.setAttribute('color', C); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(new THREE.BufferAttribute(idx, 1)); geo.setDrawRange(0, 0);
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
  const mat = new THREE.MeshBasicMaterial({ map: streakTexture(), vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor });
  mat.userData.shared = true;
  const mesh = new THREE.Mesh(geo, mat); mesh.name = 'gd-tracers'; mesh.frustumCulled = false; mesh.renderOrder = 5;
  mesh.userData.gd = true; mesh.userData.fx = true; mesh.userData.noPool = true;   // (fx: drawn after a smoke, as the muzzle flashes)
  scene?.add(mesh);
  const eye = new THREE.Vector3();
  // One streak from (ox, oy, oz) along the unit direction (dx, dy, dz) for dist units; delay: seconds before it leaves.
  // lk 1: the Zeus's (its arc, below — hit: it met something, a body or a wall: sparks there).
  function spawn(ox, oy, oz, dx, dy, dz, dist, delay = 0, lk = 0, hit = 1) {
    if (!(dist > .05) || !Number.isFinite(dist + ox + oy + oz + dx + dy + dz)) return false;
    if (lk === 1) { dist = Math.min(dist, TASER.reach + 20 * HU); return arc(ox, oy, oz, ox + dx * dist, oy + dy * dist, oz + dz * dist, delay, hit); }   // (+20 HU: the muzzle sits ahead of and below the eye the 120 HU are measured from)
    let k = -1; for (let j = 0; j < POOL; j++) { const s = (next + j) % POOL; if (!live[s]) { k = s; break; } }
    if (k < 0) k = next;   // full: the oldest goes
    next = (k + 1) % POOL; const o = k * 8; S[o] = ox; S[o + 1] = oy; S[o + 2] = oz; S[o + 3] = dx; S[o + 4] = dy; S[o + 5] = dz; S[o + 6] = Math.min(dist, 4000); S[o + 7] = -Math.max(0, delay); look[k] = lk;
    if (!live[k]) { live[k] = 1; active++; } spawned++; return true;
  }
  // ── (v53 ZEUS) The Zeus's arcs: per arc [origin xyz, end xyz, age (s; negative: not yet), hit, bulge angle of each wire,
  // spare] and per spark its velocity; per arc QA quads (2 wires × segs, the glow, the sparks), 4 vertices each. UVs fixed:
  // the wires and sparks on the line half of their picture, the glow on its round half. Nothing made per shot or frame.
  const Z = TASER, SEG = Z.segs, NS = Z.sparks.n, QA = Z.wires * SEG + 1 + NS, AR = new Float32Array(ARCS * 12), SV = new Float32Array(ARCS * NS * 3), alive = new Uint8Array(ARCS);
  const apos = new Float32Array(ARCS * QA * 12), acol = new Float32Array(ARCS * QA * 16), auv = new Float32Array(ARCS * QA * 8), aidx = new Uint16Array(ARCS * QA * 6), PT = new Float32Array((SEG + 1) * 3);
  for (let a = 0; a < ARCS; a++) for (let q = 0; q < QA; q++) { const i = a * QA + q, round = q === Z.wires * SEG; auv.set(round ? [.5, 0, .5, 1, 1, 1, 1, 0] : [.05, 0, .05, 1, .45, 1, .45, 0], i * 8); const v = i * 4; aidx.set([v, v + 1, v + 2, v, v + 2, v + 3], i * 6); }
  const ageo = new THREE.BufferGeometry(), AP = new THREE.BufferAttribute(apos, 3).setUsage(THREE.DynamicDrawUsage), AC = new THREE.BufferAttribute(acol, 4).setUsage(THREE.DynamicDrawUsage);
  ageo.setAttribute('position', AP); ageo.setAttribute('color', AC); ageo.setAttribute('uv', new THREE.BufferAttribute(auv, 2)); ageo.setIndex(new THREE.BufferAttribute(aidx, 1)); ageo.setDrawRange(0, 0); ageo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
  const amat = new THREE.MeshBasicMaterial({ map: arcTexture(), vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });   // (CS2's PARTICLE_OUTPUT_BLEND_MODE_ADD)
  amat.userData.shared = true; const amesh = new THREE.Mesh(ageo, amat); amesh.name = 'gd-taser-arcs'; amesh.frustumCulled = false; amesh.renderOrder = 5; amesh.visible = false; amesh.userData.gd = true; amesh.userData.fx = true; amesh.userData.noPool = true; scene?.add(amesh);
  let anext = 0, alive_n = 0, adrawn = 0;
  // One Zeus shot's arc from the muzzle (ox, oy, oz) to where it stopped (ex, ey, ez); delay: s before it fires; hit: sparks.
  function arc(ox, oy, oz, ex, ey, ez, delay = 0, hit = 1) {
    if (!Number.isFinite(ox + oy + oz + ex + ey + ez)) return false; let k = -1; for (let j = 0; j < ARCS; j++) { const s2 = (anext + j) % ARCS; if (!alive[s2]) { k = s2; break; } } if (k < 0) k = anext; anext = (k + 1) % ARCS;
    const o = k * 12; AR[o] = ox; AR[o + 1] = oy; AR[o + 2] = oz; AR[o + 3] = ex; AR[o + 4] = ey; AR[o + 5] = ez; AR[o + 6] = -Math.max(0, delay); AR[o + 7] = hit ? 1 : 0; AR[o + 8] = Math.random() * 6.283; AR[o + 9] = AR[o + 8] + 2 + Math.random() * 2.3;   // (the two wires bow to different sides)
    let dx = ox - ex, dy = oy - ey, dz = oz - ez; const dl = Math.hypot(dx, dy, dz) || 1; dx /= dl; dy /= dl; dz /= dl;   // (sparks spray back toward the gun, every way round it)
    for (let i = 0; i < NS; i++) { let rx = Math.random() * 2 - 1, ry = Math.random() * 2 - 1 + .4, rz = Math.random() * 2 - 1; const rl = Math.hypot(rx, ry, rz) || 1, sp = Z.sparks.speed[0] + (Z.sparks.speed[1] - Z.sparks.speed[0]) * Math.random(), v = (k * NS + i) * 3;
      rx = rx / rl + dx * .6; ry = ry / rl + dy * .6; rz = rz / rl + dz * .6; const vl = Math.hypot(rx, ry, rz) || 1; SV[v] = rx / vl * sp; SV[v + 1] = ry / vl * sp; SV[v + 2] = rz / vl * sp; }
    if (!alive[k]) { alive[k] = 1; alive_n++; } spawned++; return true; }
  // A camera-facing quad into the arc buffers (quad index i) from (ax…) to (bx…), half-widths wa / wb across (sx, sy, sz).
  function aquad(i, ax, ay, az, bx, by, bz, sx, sy, sz, wa, wb, C, k) {
    const p = i * 12, c = i * 16; apos[p] = ax - sx * wa; apos[p + 1] = ay - sy * wa; apos[p + 2] = az - sz * wa; apos[p + 3] = ax + sx * wa; apos[p + 4] = ay + sy * wa; apos[p + 5] = az + sz * wa;
    apos[p + 6] = bx + sx * wb; apos[p + 7] = by + sy * wb; apos[p + 8] = bz + sz * wb; apos[p + 9] = bx - sx * wb; apos[p + 10] = by - sy * wb; apos[p + 11] = bz - sz * wb;
    for (let j = 0; j < 4; j++) { const o = c + j * 4; acol[o] = C[0] * k; acol[o + 1] = C[1] * k; acol[o + 2] = C[2] * k; acol[o + 3] = 0; } }
  // The side of a segment a → b facing the eye (into SD); false when it points at the eye.
  const SD = new Float32Array(3); function side(ax, ay, az, bx, by, bz, ex, ey, ez) { const dx = bx - ax, dy = by - ay, dz = bz - az, vx = (ax + bx) * .5 - ex, vy = (ay + by) * .5 - ey, vz = (az + bz) * .5 - ez;
    let sx = dy * vz - dz * vy, sy = dz * vx - dx * vz, sz = dx * vy - dy * vx; const l = Math.hypot(sx, sy, sz); if (l < 1e-9) { SD[0] = 0; SD[1] = 1; SD[2] = 0; return false; } SD[0] = sx / l; SD[1] = sy / l; SD[2] = sz / l; return true; }
  const wid = (L, d, ws) => ws * Math.min(Math.max(L.width, d * L.minAng), d * L.maxAng);
  function updateArcs(dt, ex, ey, ez) {
    let q = 0; if (!alive_n) { if (adrawn) { ageo.setDrawRange(0, 0); amesh.visible = false; adrawn = 0; } return 0; }
    for (let k = 0; k < ARCS; k++) { if (!alive[k]) continue; const o = k * 12; AR[o + 6] += dt; const age = AR[o + 6]; if (age < 0) continue; if (age > Math.max(Z.life, AR[o + 7] ? Z.sparks.life : 0)) { alive[k] = 0; alive_n--; continue; }
      const ox = AR[o], oy = AR[o + 1], oz = AR[o + 2], hx = AR[o + 3], hy = AR[o + 4], hz = AR[o + 5], mx = (ox + hx) * .5, my = (oy + hy) * .5, mz = (oz + hz) * .5;
      if (Math.hypot(mx - ex, my - ey, mz - ez) > Z.cull) continue;   // (far off: not drawn, still timed)
      let dx = hx - ox, dy = hy - oy, dz = hz - oz; const L = Math.hypot(dx, dy, dz) || 1; dx /= L; dy /= L; dz /= L;
      let rx = -dz, ry = 0, rz = dx; { const rl = Math.hypot(rx, rz); if (rl < 1e-6) { rx = 1; rz = 0; } else { rx /= rl; rz /= rl; } } const ux = ry * dz - rz * dy, uy = rz * dx - rx * dz, uz = rx * dy - ry * dx;   // (R, U: square to the shot)
      if (age <= Z.life) { const fk = age > Z.life - Z.fade ? (Z.life - age) / Z.fade : 1, ws = 1 - (1 - Z.endScale) * age / Z.life, bul = Math.min(Z.bulge, L * .08);
        for (let w = 0; w < Z.wires; w++) { const an = AR[o + 8 + w], ca = Math.cos(an), sa = Math.sin(an), sag = .5 * Z.sag[w] * (age + .05) * (age + .05);
          for (let i = 0; i <= SEG; i++) { const t = i / SEG, env = Math.sin(Math.PI * t), cr = i > 0 && i < SEG ? Z.crackle * env : 0, jr = (Math.random() * 2 - 1) * cr, ju = (Math.random() * 2 - 1) * cr, b = bul * env, p = i * 3;
            PT[p] = ox + dx * L * t + rx * (b * ca + jr) + ux * (b * sa + ju); PT[p + 1] = oy + dy * L * t + ry * (b * ca + jr) + uy * (b * sa + ju) - sag * 4 * t * (1 - t); PT[p + 2] = oz + dz * L * t + rz * (b * ca + jr) + uz * (b * sa + ju); }
          for (let i = 0; i < SEG; i++) { const p = i * 3, ax = PT[p], ay = PT[p + 1], az = PT[p + 2], bx = PT[p + 3], by = PT[p + 4], bz = PT[p + 5]; side(ax, ay, az, bx, by, bz, ex, ey, ez);
            const da = Math.hypot(ax - ex, ay - ey, az - ez), db = Math.hypot(bx - ex, by - ey, bz - ez), mid = .5 + .5 * Math.sin(Math.PI * (i + .5) / SEG);   // (CS2's radius × .5 at the ends, full in the middle)
            aquad(q++, ax, ay, az, bx, by, bz, SD[0], SD[1], SD[2], wid(Z.core, da, ws * mid), wid(Z.core, db, ws * mid), Z.core.head, fk * (w ? .8 : 1)); } }
        // the hit glow: a round sprite facing the eye at the end, growing .5 → 3 × over the life
        { let vx = hx - ex, vy = hy - ey, vz = hz - ez; const vl = Math.hypot(vx, vy, vz) || 1; vx /= vl; vy /= vl; vz /= vl; let sx = -vz, sz = vx; const sl = Math.hypot(sx, sz) || 1; sx /= sl; sz /= sl; const upx = -sz * vy, upy = sz * vx - sx * vz, upz = sx * vy, r = Z.hit.radius * (Z.hit.from + (Z.hit.to - Z.hit.from) * age / Z.life);
          aquad(q++, hx - upx * r, hy - upy * r, hz - upz * r, hx + upx * r, hy + upy * r, hz + upz * r, sx, 0, sz, r, r, Z.hit.color, fk); } }
      if (AR[o + 7] && age <= Z.sparks.life) { const S2 = Z.sparks, fk = 1 - age / S2.life, g = S2.gravity;
        for (let i = 0; i < NS; i++) { const v = (k * NS + i) * 3, vx = SV[v], vy = SV[v + 1] - g * age, vz = SV[v + 2], px = hx + SV[v] * age, py = hy + SV[v + 1] * age - .5 * g * age * age, pz = hz + SV[v + 2] * age;
          const tx = px - vx * S2.len, ty = py - vy * S2.len, tz = pz - vz * S2.len; side(tx, ty, tz, px, py, pz, ex, ey, ez); const dd = Math.hypot(px - ex, py - ey, pz - ez), w = Math.max(S2.width, dd * .0008);
          aquad(q++, tx, ty, tz, px, py, pz, SD[0], SD[1], SD[2], w * .4, w, S2.color, fk); } } }
    ageo.setDrawRange(0, q * 6); amesh.visible = q > 0;
    if (q) { AP.clearUpdateRanges(); AP.addUpdateRange(0, q * 12); AP.needsUpdate = true; AC.clearUpdateRanges(); AC.addUpdateRange(0, q * 16); AC.needsUpdate = true; }
    return (adrawn = q); }
  // A shot's end points ({ point, mark? }: the stops; marks — holes on the way — are not tracers) from `origin`.
  function shot(origin, ends, id, n, delay = 0, gd = true) {
    if (!tracerShot(id, n, gd)) return 0; let pellets = 0, made = 0; for (const e of ends) if (!e.mark) pellets++;
    let i = 0; for (const e of ends) { if (e.mark) continue; if (tracerPellet(i++, pellets)) { const x = e.point.x - origin.x, y = e.point.y - origin.y, z = e.point.z - origin.z, d = Math.hypot(x, y, z); if (d > .05 && spawn(origin.x, origin.y, origin.z, x / d, y / d, z / d, d, delay, id === 'zeus' || id === 'taser' ? 1 : 0, e.flesh || e.normal ? 1 : 0)) made++; } }   // (the Zeus: sparks where it met a body or a wall, none in the air)
    return made;
  }
  // One camera-facing quad (vertex base v) from tail to head across the side (sx, sy, sz): widths by the eye distances
  // dT / dH within L's limits, colours L.tail → L.head times k, alpha a (premultiplied).
  function quad(v, L, tx, ty, tz, hx, hy, hz, sx, sy, sz, dT, dH, k, a, ws = 1) {   // (ws: a width scale — the Zeus's shrinking rope)
    const wT = ws * Math.min(Math.max(L.width, dT * L.minAng), dT * L.maxAng), wH = ws * Math.min(Math.max(L.width, dH * L.minAng), dH * L.maxAng), p = v * 3, c = v * 4;
    pos[p] = tx - sx * wT; pos[p + 1] = ty - sy * wT; pos[p + 2] = tz - sz * wT; pos[p + 3] = tx + sx * wT; pos[p + 4] = ty + sy * wT; pos[p + 5] = tz + sz * wT;
    pos[p + 6] = hx + sx * wH; pos[p + 7] = hy + sy * wH; pos[p + 8] = hz + sz * wH; pos[p + 9] = hx - sx * wH; pos[p + 10] = hy - sy * wH; pos[p + 11] = hz - sz * wH;
    for (let i = 0; i < 4; i++) { const E = i < 2 ? L.tail : L.head, o = c + i * 4; col[o] = E[0] * k; col[o + 1] = E[1] * k; col[o + 2] = E[2] * k; col[o + 3] = a; }
  }
  // Each frame: age the streaks and write the live ones' ribbons into the one buffer.
  function update(dt) {
    const cam = camera(); if (cam) cam.getWorldPosition(eye);
    let q = 0; const T = TRACER, ex = eye.x, ey = eye.y, ez = eye.z;
    for (let k = 0; k < POOL; k++) {
      if (!live[k]) continue; const o = k * 8; S[o + 7] += dt; const age = S[o + 7]; if (age < 0) continue;
      // travel: how far the bullet is; the streak runs from just past the muzzle (start) to the stop, then shrinks into it.
      if (look[k]) { const Z = TASER, dist = S[o + 6]; if (age > Z.life) { live[k] = 0; active--; continue; }   // (v53 GUNS8: the Zeus — the whole path at once, 0.4 s, shrinking, fading at the end)
        const fk = age > Z.life - Z.fade ? (Z.life - age) / Z.fade : 1, ws = 1 - (1 - Z.endScale) * age / Z.life, ox = S[o], oy = S[o + 1], oz = S[o + 2], dx = S[o + 3], dy = S[o + 4], dz = S[o + 5], tl = dist > 3 * T.start ? T.start : 0;
        const hx = ox + dx * dist, hy = oy + dy * dist, hz = oz + dz * dist, tx = ox + dx * tl, ty = oy + dy * tl, tz = oz + dz * tl, vx = (hx + tx) * .5 - ex, vy = (hy + ty) * .5 - ey, vz = (hz + tz) * .5 - ez;
        let sx = dy * vz - dz * vy, sy = dz * vx - dx * vz, sz = dx * vy - dy * vx; const sl = Math.hypot(sx, sy, sz); if (sl < 1e-6) { sx = 0; sy = 1; sz = 0; } else { sx /= sl; sy /= sl; sz /= sl; }
        const dT = Math.hypot(tx - ex, ty - ey, tz - ez), dH = Math.hypot(hx - ex, hy - ey, hz - ez), a = Z.core.alpha * fk;
        quad(q * 8, Z.core, tx, ty, tz, hx, hy, hz, sx, sy, sz, dT, dH, a, a, ws); quad(q * 8 + 4, Z.glow, tx, ty, tz, hx, hy, hz, sx, sy, sz, dT, dH, fk, 0, ws); q++; continue; }
      const dist = S[o + 6], travel = age * T.speed, head = Math.min(dist, travel), tail = Math.max(dist > 3 * T.start ? T.start : 0, travel - T.length), over = age - dist / T.speed;   // over: seconds since it landed
      if (over > T.fade || tail >= dist) { live[k] = 0; active--; continue; }
      if (head - tail < 1e-3) continue;
      const fadeK = over > 0 ? 1 - over / T.fade : 1;
      const ox = S[o], oy = S[o + 1], oz = S[o + 2], dx = S[o + 3], dy = S[o + 4], dz = S[o + 5];
      const hx = ox + dx * head, hy = oy + dy * head, hz = oz + dz * head, tx = ox + dx * tail, ty = oy + dy * tail, tz = oz + dz * tail;
      // Side: across the streak, square to the line of sight (the ribbon faces the eye).
      const vx = (hx + tx) * .5 - ex, vy = (hy + ty) * .5 - ey, vz = (hz + tz) * .5 - ez;
      let sx = dy * vz - dz * vy, sy = dz * vx - dx * vz, sz = dx * vy - dy * vx; const sl = Math.hypot(sx, sy, sz);
      if (sl < 1e-6) { sx = 0; sy = 1; sz = 0; } else { sx /= sl; sy /= sl; sz /= sl; }
      const dT = Math.hypot(tx - ex, ty - ey, tz - ez), dH = Math.hypot(hx - ex, hy - ey, hz - ez), a = T.core.alpha * fadeK;
      quad(q * 8, T.core, tx, ty, tz, hx, hy, hz, sx, sy, sz, dT, dH, a, a);              // the blended core (premultiplied)
      quad(q * 8 + 4, T.glow, tx, ty, tz, hx, hy, hz, sx, sy, sz, dT, dH, fadeK, 0);      // the added glow over it
      q++;
    }
    updateArcs(dt, ex, ey, ez);   // (v53 ZEUS: the Zeus's arcs, their own draw)
    geo.setDrawRange(0, q * 12);
    if (q) { P.clearUpdateRanges(); P.addUpdateRange(0, q * 24); P.needsUpdate = true; C.clearUpdateRanges(); C.addUpdateRange(0, q * 32); C.needsUpdate = true; }
    drawn = q;
  }
  let drawn = 0;
  function clear() { live.fill(0); active = 0; geo.setDrawRange(0, 0); drawn = 0; alive.fill(0); alive_n = 0; ageo.setDrawRange(0, 0); amesh.visible = false; adrawn = 0; }
  // For the GPU warm-up (graphics.prewarm / compileFor): a mesh with the very material and buffers.
  const sample = () => { const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; return m; }, arcSample = () => { const m = new THREE.Mesh(ageo, amat); m.frustumCulled = false; return m; };   // (arcSample: v53 ZEUS — the arcs' shader warmed too)
  return { spawn, arc, shot, update, clear, sample, arcSample, mesh, arcMesh: amesh, get active() { return active + alive_n; }, get drawn() { return drawn; }, get arcs() { return alive_n; }, get arcQuads() { return adrawn; }, get spawned() { return spawned; }, buffers: { pos, col, apos, acol } };   // (v53 ZEUS: arcs — Zeus shots live, arcQuads — their quads drawn last frame)
}
