// CS2 item drop (G) and throw physics: the launch, the tumble, the rest pose. Pure math, shared by the host
// (arena-logic.js: where it goes and lies, decided once per drop) and every client (arena-ui.js: the same arc and spin
// replayed from the item's spawn state, so the room sends only that and the rest pose — no per-tick stream).
//
// Source / CS2 rule (cs_player.cpp CSWeaponDrop → basecombatcharacter.cpp Weapon_Drop → VecCheckToss), measured
// against a CS2 recording (1.1.0 reference: an AK dropped standing on Dust2, 60 fps): released at the hands
// (eye − 12 u), aimed at a point 100 u along the view from the body's centre (36 u over the feet), with a toss
// whose apex is at most 0.2 × the distance over the higher end, under sv_gravity 800. Standing and looking level this
// is ≈ 191 u/s forward and 179 u/s up: it rises a little over the eye, lands ≈ 124 u ahead after 0.65 s, then a short
// skid (the recording: 0.70 s to the first touch, at rest ≈ 0.2 s later, 2–3 m ahead). Your own velocity is added
// (running and jump-throws go much farther: the jump's 301 u/s up and your run). The item tumbles from the hand at
// about 200°/s on each axis (Weapon_Drop's AngularImpulse(200, 200, 200)) and loses most of that at the first touch.
// A weapon bounces far less than a grenade (VPhysics metal on the map: ≈ 0.3 of its speed kept per touch, against a
// grenade's 0.45), so it lands, hops a few units and skids to a stop.
//
// Units: game units (1 unit = 16.5 / 2.54 Hammer units); HU converts.
export const HU = 2.54 / 16.5;
export const DROP = Object.freeze({
  below: 12 * HU,          // released this far under the eye (Weapon_ShootPosition − (0, 0, 12))
  centre: 28 * HU,         // the body's centre under the eye (64 − 36 standing; the pose's eye goes down with a crouch)
  ahead: 100 * HU,         // the toss's target: this far along the view from the centre
  ratio: .2,               // VecCheckToss flHeightMaxRatio
  grav: 800 * HU,          // sv_gravity (arena-nades TOSS_GRAVITY)
  keep: .3,                // speed kept per touch (a grenade's: .45)
  spin: 200 * Math.PI / 180,  // rad/s per axis (AngularImpulse 200, 200, 200)
  landSpin: .3,            // what of the tumble is left after the first touch
  run: 320 * HU,           // your horizontal speed taken at most (a knife run 250; air-strafe peaks)
  up: 320 * HU,            // your vertical speed taken at most up (a jump's 301.99)…
  down: 900 * HU,          // …and down
  tilt: 35 * Math.PI / 180,  // the steepest a lying item tilts with the floor (stairs, slopes)
});
const fin = v => Number.isFinite(+v) && v !== null && v !== '' ? +v : NaN;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
// VecCheckToss (Source, no ceiling trace: the swept flight meets a ceiling itself): from s to t under gravity,
// apex ≤ ratio × |t − s| over the higher end. Writes the velocity into out; false if no toss reaches (never with ratio > 0).
export function checkToss(sx, sy, sz, tx, ty, tz, out, ratio = DROP.ratio, grav = DROP.grav) {
  const len = Math.hypot(tx - sx, ty - sy, tz - sz), mid = Math.max(sy, ty) + len * ratio, d1 = mid - sy, d2 = mid - ty;
  const t1 = Math.sqrt(Math.max(0, d1) / (.5 * grav)), t2 = Math.sqrt(Math.max(0, d2) / (.5 * grav));
  if (t1 < .1 || !(t1 + t2 > 0)) { out.vx = out.vy = out.vz = 0; return false; }
  const T = t1 + t2; out.vx = (tx - sx) / T; out.vz = (tz - sz) / T; out.vy = grav * t1; return true; }
// The launch of a drop: p = { x, y (the eye), z, yaw, dx, dy, dz (the view; else level along yaw), vx, vy, vz (your own
// velocity; clamped: a client's numbers never throw an item across the map) }. Returns the flight's spawn state
// { x, y, z, vx, vy, vz, w (the facing yaw: the tumble starts from it) }, rounded as the room sends it.
export function dropToss(p, run = true) {
  const yaw = Number.isFinite(+p.yaw) ? +p.yaw : 0; let dx = fin(p.dx), dy = fin(p.dy), dz = fin(p.dz), L = Math.hypot(dx, dy, dz);
  if (!(L > 1e-6)) { dx = -Math.sin(yaw); dy = 0; dz = -Math.cos(yaw); L = 1; }
  dx /= L; dy /= L; dz /= L;
  const ex = +p.x || 0, ey = Number.isFinite(+p.y) ? +p.y : 9.7, ez = +p.z || 0, sy = ey - DROP.below, cy = ey - DROP.centre;
  const ah = typeof p.ahead === 'number' && Number.isFinite(p.ahead) ? p.ahead : DROP.ahead, tx = ex + dx * ah, ty = cy + dy * ah, tz = ez + dz * ah, v = { vx: 0, vy: 0, vz: 0 };   // (b13: p.ahead 0 — a death drop, CSWeaponDrop(w, false): aimed at the body's middle, no throw of its own)
  checkToss(ex, sy, ez, tx, ty, tz, v);
  if (run) { let rx = fin(p.vx), rz = fin(p.vz), ry = fin(p.vy); if (!Number.isFinite(rx)) rx = 0; if (!Number.isFinite(rz)) rz = 0; if (!Number.isFinite(ry)) ry = 0;
    const h = Math.hypot(rx, rz); if (h > DROP.run) { rx *= DROP.run / h; rz *= DROP.run / h; }
    v.vx += rx; v.vz += rz; v.vy += clamp(ry, -DROP.down, DROP.up); }
  const r3 = n => Math.round(n * 1000) / 1000, w = Math.hypot(dx, dz) > 1e-4 ? Math.atan2(-dx, -dz) : yaw;
  return { x: r3(ex), y: r3(sy), z: r3(ez), vx: r3(v.vx), vy: r3(v.vy), vz: r3(v.vz), w: r3(w), ...(Math.abs(dy) > .01 ? { pt: r3(Math.asin(clamp(dy, -1, 1))) } : {}) }; }   // (b12 pt: the view's pitch — the gun leaves the hand pointing where you look, tumbleStart)
// The tumble of item `id` ('g12'…): rad/s about x, y, z (the model's own Euler, 'YXZ' after the yaw), the same on
// every screen and on the host (from the id: nothing sent). 200°/s ± 25 % per axis, either way round.
export function dropSpin(id, out = { x: 0, y: 0, z: 0 }) {
  let h = 2166136261; const s = String(id ?? ''); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  const r = () => { h ^= h << 13; h >>>= 0; h ^= h >>> 17; h ^= h << 5; h >>>= 0; return h / 4294967296; };
  out.x = DROP.spin * (.75 + .5 * r()) * (r() < .5 ? -1 : 1); out.y = DROP.spin * (.75 + .5 * r()) * (r() < .5 ? -1 : 1); out.z = DROP.spin * (.5 + .5 * r()) * (r() < .5 ? -1 : 1);
  return out; }
// How far the tumble has turned (in seconds of full spin) t s into the flight: full until the first touch (t1), then
// the little left after it (DROP.landSpin).
export const spinTime = (t, t1 = Infinity) => t <= t1 ? t : t1 + DROP.landSpin * (t - t1);
// The yaw it comes down at (the host starts its lying-direction search there, so the item settles without a turn).
export const restYaw = (fly, id, spin = dropSpin(id)) => (Number.isFinite(+fly?.w) ? +fly.w : 0) + spin.y * spinTime((+fly?.ms || 0) / 1000, Number.isFinite(+fly?.t1) ? +fly.t1 : Infinity);
// The rest pose on an uneven floor (stairs, slopes, a kerb): under(x, z, yTop) → the floor height there (null: none).
// L = [ahead, behind, sideways] reach of the lying model (arena-logic LIE). Along its length the floor is sampled about
// every unit (5–11 samples) and across it at both sides; it rests on the upper hull of that profile — the hull's edge
// over its middle (on an edge right under the middle: the flatter side) — so no step corner is ever inside it, and it
// touches the floor there (no float). A sample in a wall (higher over the middle's floor than the steepest tilt reaches, + 0.5)
// or over a drop (> 3 under it) is no support. Returns { y: the plane's height at the middle, nx, nz: its normal (ny = √(1 − nx² − nz²)) } —
// 0, 0 when flat (under 2°); never steeper than DROP.tilt. ≤ 14 floor samples, + 4 per riser found, once per drop (host only).
const HU_S = new Float64Array(24), HH_S = new Float64Array(24), TILT_K = Math.tan(DROP.tilt), RISER = .3;
function hullAt(n) {   // samples (HU_S[k], HH_S[k]), u sorted, one at u = 0 → [slope, height at 0]: the upper hull's edge over u = 0
  let best = null, top = -Infinity; for (let k = 0; k < n; k++) if (HU_S[k] === 0 && HH_S[k] > top) top = HH_S[k];
  for (let i = 0; i < n; i++) { if (HU_S[i] > 0) break; for (let j = i + 1; j < n; j++) { if (HU_S[j] < 0 || HU_S[j] - HU_S[i] < 1e-9) continue;
    const s = (HH_S[j] - HH_S[i]) / (HU_S[j] - HU_S[i]), h0 = HH_S[i] - s * HU_S[i]; let ok = true;
    for (let k = 0; k < n; k++) if (HH_S[k] > h0 + s * HU_S[k] + 1e-6) { ok = false; break; }
    if (ok && (best === null || h0 < best[1] - 1e-6 || Math.abs(h0 - best[1]) <= 1e-6 && Math.abs(s) < Math.abs(best[0]))) best = [s, h0]; } }
  return best || [0, top]; }
function profile(under, x, z, top, hc, dx, dz, a, b, n) {   // floor along (dx, dz) from −b to +a → [slope, height at 0]
  let m = 0; const put = u => { const h = under(x + dx * u, z + dz * u, top); if (Number.isFinite(h) && h <= hc + .5 + Math.abs(u) * TILT_K && h >= hc - 3) { HU_S[m] = u; HH_S[m] = h; m++; } };   // (over the steepest it may lie at from the middle: a wall, no support)
  for (let k = 0; k < n; k++) { const u = -b + (a + b) * k / (n - 1); if (u < -1e-9) put(u); }
  HU_S[m] = 0; HH_S[m] = hc; m++;   // (the middle: always a support)
  for (let k = 0; k < n; k++) { const u = -b + (a + b) * k / (n - 1); if (u > 1e-9) put(u); }
  // A riser between two samples (a step up of more than RISER going outwards) may stand anywhere between them: the
  // step's height is taken from its riser on (stairs: never a corner inside it — a smooth ramp: exact).
  // Where it stands: halved 4 times between them (to 1/16 of the spacing, taken on the inner side) — 4 floor samples a riser.
  const m0 = m; for (let k = 0; k + 1 < m0; k++) { const inner = HU_S[k + 1] <= 0 ? k + 1 : k, outer = inner === k ? k + 1 : k, ho = HH_S[outer]; if (!(ho - HH_S[inner] > RISER)) continue;
    let lo = HU_S[inner], hi = HU_S[outer]; for (let it = 0; it < 4; it++) { const mid = (lo + hi) / 2, h = under(x + dx * mid, z + dz * mid, top); if (Number.isFinite(h) && h > ho - RISER) hi = mid; else lo = mid; }
    if (m < HU_S.length) { HU_S[m] = lo; HH_S[m] = ho; m++; } }
  if (m > m0) sortS(m);
  const [s, h0] = hullAt(m), k = Math.tan(DROP.tilt); return [clamp(s, -k, k), h0]; }
function sortS(n) { for (let i = 1; i < n; i++) { const u = HU_S[i], h = HH_S[i]; let j = i - 1; while (j >= 0 && HU_S[j] > u) { HU_S[j + 1] = HU_S[j]; HH_S[j + 1] = HH_S[j]; j--; } HU_S[j + 1] = u; HH_S[j + 1] = h; } }
export function restPlane(under, x, y, z, yaw, L) {
  const top = y + 2, hc0 = under(x, z, top), hc = Number.isFinite(hc0) ? hc0 : y, sx = -Math.sin(yaw), sz = -Math.cos(yaw), px = -sz, pz = sx;
  const n1 = Math.max(5, Math.min(11, Math.ceil(L[0] + L[1]) + 1)), [s1, m1] = profile(under, x, z, top, hc, sx, sz, L[0], L[1], n1), [s2, m2] = profile(under, x, z, top, hc, px, pz, L[2], L[2], 3);
  const m = Math.max(m1, m2, hc);   // (each profile's height at the middle — never under the floor there)
  if (Math.abs(s1) < .035 && Math.abs(s2) < .035) return { y: m, nx: 0, nz: 0 };
  // the plane's normal: up tilted against both slopes (along the muzzle (sx, sz) by s1, sideways (px, pz) by s2)
  let nx = -(sx * s1 + px * s2), ny = 1, nz = -(sz * s1 + pz * s2); const n = Math.hypot(nx, ny, nz); nx /= n; nz /= n;
  return { y: m, nx: Math.round(nx * 1000) / 1000, nz: Math.round(nz * 1000) / 1000 }; }
// Where the airborne item is drawn while it tumbles: the model's Euler ('YXZ') at spin-time tau.
export function tumbleEuler(out, w, spin, tau) { out.x = spin.x * tau; out.y = w + spin.y * tau; out.z = spin.z * tau; return out; }

// ── b12 DROP LANDING: the item as a rigid body (the owner: "when they land it's auto horizontal — make it 3D; if they land
// vertical they fall to the ground to horizontal"). CS2 drops a gun as a VPhysics prop (Weapon_Drop: the world model's
// physics hull, AngularImpulse 200 per axis); it tumbles freely in the air, touches down in whatever pose it has, then
// tips over its contact edge under gravity and rocks to rest on one of its stable faces (a rifle on either side, turned
// about the vertical however it came down). The model here, cheap and deterministic (host decides, clients replay):
// - Air: the item spins at a constant body-frame angular velocity (dropSpin: all three axes) from the throw's pose
//   (the view's yaw and pitch: the gun leaves the hand pointing where you look) — tumbleQuat, closed form.
// - Touch-down: its pose then is the tumble's at the end of the flight (the host's fly.ms / t1).
// - Settle (settlePose): the stable face nearest to "down" in that pose (REST_SHAPES: a box per item, the face it may
//   lie on — guns and knives their sides, the bomb and kit their broad faces, grenade cans any side of the can), reached
//   by the smallest tip (about a horizontal axis: the heading it landed at is kept), pivoting about its lowest corner
//   (the contact edge: the centre moves over by the topple). toppleCurve: the tip's angle over time — a rigid body falling
//   about its edge (θ'' = g ℓ / (ℓ² + ℓ²/3) · sin φ: a uniform bar about its end), a short rock where its face slaps
//   down (30 % of the angular speed back, up to 3 times).
// Quaternions are [x, y, z, w] arrays (three.js order). Pure math, no allocation in the per-frame helpers that take out.
export const qMul = (a, b, o = [0, 0, 0, 1]) => { const ax = a[0], ay = a[1], az = a[2], aw = a[3], bx = b[0], by = b[1], bz = b[2], bw = b[3];
  o[0] = aw * bx + ax * bw + ay * bz - az * by; o[1] = aw * by - ax * bz + ay * bw + az * bx; o[2] = aw * bz + ax * by - ay * bx + az * bw; o[3] = aw * bw - ax * bx - ay * by - az * bz; return o; };
export const qAxis = (x, y, z, ang, o = [0, 0, 0, 1]) => { const L = Math.hypot(x, y, z); if (!(L > 1e-12) || !ang) { o[0] = o[1] = o[2] = 0; o[3] = 1; return o; } const s = Math.sin(ang / 2) / L; o[0] = x * s; o[1] = y * s; o[2] = z * s; o[3] = Math.cos(ang / 2); return o; };
export const qRot = (q, v, o = [0, 0, 0]) => { const x = q[0], y = q[1], z = q[2], w = q[3], vx = v[0], vy = v[1], vz = v[2], tx = 2 * (y * vz - z * vy), ty = 2 * (z * vx - x * vz), tz = 2 * (x * vy - y * vx);
  o[0] = vx + w * tx + y * tz - z * ty; o[1] = vy + w * ty + z * tx - x * tz; o[2] = vz + w * tz + x * ty - y * tx; return o; };
export const qConj = (q, o = [0, 0, 0, 1]) => { o[0] = -q[0]; o[1] = -q[1]; o[2] = -q[2]; o[3] = q[3]; return o; };
export const qNorm = q => { const L = Math.hypot(q[0], q[1], q[2], q[3]) || 1; q[0] /= L; q[1] /= L; q[2] /= L; q[3] /= L; return q; };
// The smallest turn taking unit vector a onto unit vector b.
export function qFromTo(a, b, o = [0, 0, 0, 1]) { const d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  if (d < -.999999) { let px = 0, py = -a[2], pz = a[1]; if (Math.hypot(py, pz) < 1e-6) { px = a[2]; py = 0; pz = -a[0]; } return qAxis(px, py, pz, Math.PI, o); }
  o[0] = a[1] * b[2] - a[2] * b[1]; o[1] = a[2] * b[0] - a[0] * b[2]; o[2] = a[0] * b[1] - a[1] * b[0]; o[3] = 1 + d; return qNorm(o); }
// three.js Euler 'YXZ' → quaternion (Ry · Rx · Rz).
export function qEuler(x, y, z, o = [0, 0, 0, 1]) { const c1 = Math.cos(x / 2), c2 = Math.cos(y / 2), c3 = Math.cos(z / 2), s1 = Math.sin(x / 2), s2 = Math.sin(y / 2), s3 = Math.sin(z / 2);
  o[0] = s1 * c2 * c3 + c1 * s2 * s3; o[1] = c1 * s2 * c3 - s1 * c2 * s3; o[2] = c1 * c2 * s3 - s1 * s2 * c3; o[3] = c1 * c2 * c3 + s1 * s2 * s3; return o; }
// Each item's body for the landing, in the model's own frame (muzzle −z, up +y, right +x; game units): its bounding box
// (c: centre, h: half sizes — fitted to the CS2 world models as GD draws them, weapon-models.js, measured with the
// imported assets: b12/physics/drop/bounds.txt) and the faces it may come to rest on: ax, the axis whose two faces it
// lies on (0 x, 1 y, 2 z) — or, cyl: a can round that axis, lying on any side of it.
export const REST_SHAPES = {
  pistol: { c: [0, -0.12, -0.08], h: [0.11, 0.45, 0.61], ax: 0 }, usps: { c: [-0.01, -0.06, -0.83], h: [0.14, 0.52, 1.3], ax: 0 }, p250: { c: [0, -0.16, -0.2], h: [0.1, 0.4, 0.58], ax: 0 },
  fiveseven: { c: [0, -0.14, -0.26], h: [0.1, 0.43, 0.63], ax: 0 }, cz75: { c: [0, -0.15, -0.38], h: [0.11, 0.51, 0.79], ax: 0 }, tec9: { c: [-0.04, -0.26, -0.59], h: [0.18, 0.78, 1.03], ax: 0 },   // (the Tec-9: CS2's own mesh since tools/cs2-fp/weapon_pbr.mjs MODELS swapped out the zip's — its box and hand point there)
  deagle: { c: [0, -0.08, -0.37], h: [0.13, 0.51, 0.89], ax: 0 }, p2000: { c: [0, 0.22, -0.84], h: [0.11, 0.43, 0.56], ax: 0 }, elite: { c: [-1.54, 0.23, -0.74], h: [1.67, 0.5, 0.8], ax: 1 },
  revolver: { c: [0, 0.24, -0.99], h: [0.15, 0.55, 1.26], ax: 0 }, zeus: { c: [0, 0.5, -0.38], h: [0.14, 0.53, 0.75], ax: 0 }, mac10: { c: [-0.02, -0.09, -0.31], h: [0.19, 0.94, 1], ax: 0 },
  mp9: { c: [0.01, -0.11, 0.6], h: [0.16, 0.8, 1.71], ax: 0 }, mp7: { c: [0, 0.01, -0.49], h: [0.18, 0.88, 1.23], ax: 0 }, smg: { c: [-0.02, 0.25, -1.34], h: [0.2, 0.92, 2.16], ax: 0 },
  bizon: { c: [0.05, 0.02, -0.76], h: [0.26, 0.68, 2.43], ax: 0 }, ump45: { c: [-0.01, 0.09, -0.31], h: [0.2, 1.04, 2.21], ax: 0 }, p90: { c: [0, 0.52, 0.11], h: [0.17, 0.67, 1.57], ax: 0 },
  shotgun: { c: [0, 0.18, -1.26], h: [0.16, 0.63, 3.09], ax: 0 }, xm1014: { c: [0.06, 0.21, -1.11], h: [0.17, 0.53, 2.72], ax: 0 }, mag7: { c: [-0.01, 0.84, -0.91], h: [0.2, 0.78, 1.96], ax: 0 },
  sawedoff: { c: [0, -0.07, -1.48], h: [0.15, 0.41, 2.02], ax: 0 }, galil: { c: [-0.04, 0.12, -1.03], h: [0.22, 0.83, 2.37], ax: 0 }, famas: { c: [0, 0.23, -0.25], h: [0.25, 0.99, 2.65], ax: 0 },
  ak: { c: [0.06, -0.22, -0.91], h: [0.22, 0.82, 2.87], ax: 0 }, m4: { c: [-0.01, -0.03, -0.6], h: [0.28, 0.89, 2.72], ax: 0 }, m4s: { c: [0.02, -0.04, -1.55], h: [0.24, 0.91, 3.57], ax: 0 },
  sg553: { c: [0.07, 0.35, -1.28], h: [0.23, 0.96, 2.7], ax: 0 }, aug: { c: [-0.05, 0.05, -0.18], h: [0.29, 1.04, 2.33], ax: 0 }, ssg08: { c: [0.12, 0.4, -1.63], h: [0.39, 0.96, 3.94], ax: 0 },
  sniper: { c: [0.09, 0.19, -2.14], h: [0.34, 0.81, 4.13], ax: 0 }, scar20: { c: [-0.01, 0.2, -1.25], h: [0.23, 0.83, 3.27], ax: 0 }, g3sg1: { c: [0, 0.69, -3.42], h: [0.18, 0.85, 3.3], ax: 0 },
  lmg: { c: [-0.03, 0.16, -1.27], h: [0.66, 0.89, 3.68], ax: 0 }, negev: { c: [-0.02, 0.07, -0.77], h: [0.68, 0.91, 3.05], ax: 0 }, knife: { c: [0, 0, -0.12], h: [0.08, 0.27, 1.17], ax: 0 },
  'knife-t': { c: [0, 0, -0.1], h: [0.12, 0.23, 1.02], ax: 0 }, karambit: { c: [0.07, 0.07, 0.01], h: [0.19, 0.29, 0.89], ax: 0 }, he: { c: [0.02, 0.06, 0.03], h: [0.28, 0.39, 0.3], ax: 1, cyl: true },
  flash: { c: [0.04, 0.08, 0.12], h: [0.2, 0.46, 0.25], ax: 1, cyl: true }, smoke: { c: [0.01, -0.01, 0.04], h: [0.16, 0.36, 0.18], ax: 1, cyl: true }, molotov: { c: [-0.09, 0.29, 0], h: [0.36, 1.06, 0.27], ax: 1, cyl: true },
  incendiary: { c: [0.01, -0.01, 0.04], h: [0.16, 0.36, 0.18], ax: 1, cyl: true }, decoy: { c: [0.04, 0.08, 0.12], h: [0.2, 0.46, 0.25], ax: 1, cyl: true }, c4: { c: [0.04, 0.16, 0], h: [0.81, 0.25, 0.57], ax: 1 },
  kit: { c: [0, 0.02, -0.12], h: [0.31, 0.13, 0.73], ax: 1 },
};
for (const [k, id] of [['rifle', 'ak'], ['taser', 'zeus'], ['nade', 'he'], ['bomb', 'c4']]) REST_SHAPES[k] = REST_SHAPES[id];   // (a gun of a kind without its own line: its kind's)
export const restShape = (item, kind) => (Object.hasOwn(REST_SHAPES, item) && REST_SHAPES[item]) || (Object.hasOwn(REST_SHAPES, kind) && REST_SHAPES[kind]) || REST_SHAPES.he;
const DOWN = [0, -1, 0], E3 = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
// The rest-pose base for a down-pointing body vector a (unit): the smallest turn laying it down (a gun: −x down is
// weapon-models groundRest's quarter roll about the barrel, Rz(π/2)).
export const restBase = (a, o = [0, 0, 0, 1]) => qFromTo(a, DOWN, o);
const defaultDown = s => { const a = [0, 0, 0]; a[s.cyl ? (s.ax + 2) % 3 : s.ax] = -1; return a; };   // (a gun: −x — groundRest's side; a can round y: −x; the bomb: −y)
// The flat rest pose at heading yaw (a drop with no flight: a bot's swap, a bomb dropped where it stood).
export const flatPose = (shape, yaw, o = [0, 0, 0, 1]) => qMul(qAxis(0, 1, 0, yaw), restBase(defaultDown(shape)), o);
// Where the tumble starts (the gun in the hand as the toss leaves it): fly.q0 (knocked where it lay: its lying pose), else
// the view's yaw (fly.w) and pitch (fly.pt), from the lying pose of the shape when knocked from an older room (fly.k).
export function tumbleStart(fly, shape, o = [0, 0, 0, 1]) {
  const q0 = fly?.q0; if (Array.isArray(q0) && q0.length === 4 && q0.every(v => Number.isFinite(+v))) { for (let i = 0; i < 4; i++) o[i] = +q0[i]; return qNorm(o); }
  const w = Number.isFinite(+fly?.w) ? +fly.w : Math.atan2(-(+fly?.vx || 0), -(+fly?.vz || 0)), pt = Number.isFinite(+fly?.pt) ? +fly.pt : 0;
  qEuler(pt, w, 0, o); if (fly?.k) qMul(o, restBase(defaultDown(shape)), o); return o; }
// The airborne pose at spin-time tau (spinTime): q0 turned about the body's spin axis by |spin| · tau.
const TQ = [0, 0, 0, 1];
export function tumbleQuat(out, q0, spin, tau) { const L = Math.hypot(spin.x, spin.y, spin.z); qAxis(spin.x, spin.y, spin.z, L * tau, TQ); return qMul(q0, TQ, out); }
// The pose it touches down in (host and clients alike): the tumble at the flight's end.
export function landQuat(fly, shape, spin, out = [0, 0, 0, 1]) { const q0 = tumbleStart(fly, shape, [0, 0, 0, 1]); return tumbleQuat(out, q0, spin, spinTime((+fly?.ms || 0) / 1000, Number.isFinite(+fly?.t1) ? +fly.t1 : Infinity)); }
// The lowest point of the body in pose q (relative to its origin, world frame; along −n, n the floor's normal), into o.
const LB = [0, 0, 0], LD = [0, 0, 0], LQ = [0, 0, 0, 1];
export function lowPoint(shape, q, o = [0, 0, 0], n = [0, 1, 0]) { qRot(qConj(q, LQ), [-n[0], -n[1], -n[2]], LD); const c = shape.c, h = shape.h;
  if (!shape.cyl) { for (let i = 0; i < 3; i++) LB[i] = c[i] + (LD[i] >= 0 ? h[i] : -h[i]); }
  else { const k = shape.ax, r = Math.max(h[(k + 1) % 3], h[(k + 2) % 3]); let px = LD[0], py = LD[1], pz = LD[2]; const dk = LD[k]; if (k === 0) px = 0; else if (k === 1) py = 0; else pz = 0; const L = Math.hypot(px, py, pz) || 1;
    LB[0] = c[0] + px / L * r; LB[1] = c[1] + py / L * r; LB[2] = c[2] + pz / L * r; LB[k] = c[k] + (dk >= 0 ? h[k] : -h[k]); }
  return qRot(q, LB, o); }
// How far the origin sits over the floor plane (normal n) with the body in pose q: −(n · its lowest point).
const LP = [0, 0, 0];
export const liftOf = (shape, q, n = [0, 1, 0]) => { lowPoint(shape, q, LP, n); return -(LP[0] * n[0] + LP[1] * n[1] + LP[2] * n[2]); };
// The settle from the touch-down pose qL on a level floor: { q: the rest pose, u: the tip's axis (unit, horizontal),
// ang: its angle, P: the pivot (the lowest point at touch-down, from the origin), shift: [dx, dz] how far the origin
// moves over the floor by toppling about P, phi0: the centre's lean from over the pivot, ell: pivot → centre }.
// id: a can standing exactly on end falls a way of its own (from the item's id: the same on every screen).
export function settlePose(shape, qL, id = '') {
  const dB = qRot(qConj(qL, [0, 0, 0, 1]), DOWN), k = shape.ax, aB = [0, 0, 0];
  if (!shape.cyl) aB[k] = dB[k] >= 0 ? 1 : -1;
  else { aB[0] = dB[0]; aB[1] = dB[1]; aB[2] = dB[2]; aB[k] = 0; let L = Math.hypot(aB[0], aB[1], aB[2]);
    if (L < 1e-3) { const sp = dropSpin(id), a = Math.atan2(sp.x, sp.z), i = (k + 1) % 3, j = (k + 2) % 3; aB[0] = aB[1] = aB[2] = 0; aB[i] = Math.cos(a); aB[j] = Math.sin(a); L = 1; }
    aB[0] /= L; aB[1] /= L; aB[2] /= L; }
  const R = qFromTo(qRot(qL, aB), DOWN), q = qNorm(qMul(R, qL)), P = lowPoint(shape, qL), RP = qRot(R, P);
  const ang = 2 * Math.acos(Math.min(1, Math.abs(R[3]))), s = R[3] < 0 ? -1 : 1, uL = Math.hypot(R[0], R[1], R[2]), u = uL > 1e-9 ? [s * R[0] / uL, s * R[1] / uL, s * R[2] / uL] : [1, 0, 0];
  const cm = qRot(qL, shape.c), rx = cm[0] - P[0], ry = cm[1] - P[1], rz = cm[2] - P[2], ell = Math.max(.2, Math.hypot(rx, ry, rz)), phi0 = Math.acos(clamp(ry / ell, -1, 1));
  return { q, u, ang, P, shift: [P[0] - RP[0], P[2] - RP[2]], phi0, ell }; }
// The heading of a rest pose in the old 'yaw' sense (arena-logic LIE: the muzzle along (−sin yaw, −cos yaw)); a body lying
// with its length upright (none of REST_SHAPES' rest faces) by its top instead.
export function headingOf(q) { const f = qRot(q, [0, 0, -1]); if (Math.hypot(f[0], f[2]) > .3) return Math.atan2(-f[0], -f[2]); const u = qRot(q, [0, 1, 0]); return Math.atan2(-u[0], -u[2]); }
// A rest pose turned about the vertical (the host's wall search) and laid on a tilted floor (restPlane's [nx, nz]).
export const turnYaw = (q, dyaw, o = [0, 0, 0, 1]) => qMul(qAxis(0, 1, 0, dyaw), q, o);
export function tiltTo(q, nx, nz, o = [0, 0, 0, 1]) { if (!nx && !nz) { for (let i = 0; i < 4; i++) o[i] = q[i]; return o; } const ny = Math.sqrt(Math.max(0, 1 - nx * nx - nz * nz)), w = 1 + ny, L = Math.hypot(w, nz, nx) || 1; return qMul([nz / L, 0, -nx / L, w / L], q, o); }   // (up → n about up × n: arena-ui restOn's turn)
export const roundQ = q => { qNorm(q); if (q[3] < 0) for (let i = 0; i < 4; i++) q[i] = -q[i]; return q.map(v => Math.round(v * 1e4) / 1e4); };
// The host's whole landing for a toss: the rest pose and where the origin moves by toppling. { q, dx, dz, yaw, ang }.
export function landPose(item, kind, fly, id, spin = dropSpin(id)) { const shape = restShape(item, kind), qL = landQuat(fly, shape, spin), S = settlePose(shape, qL, id);
  return { q: S.q, dx: S.shift[0], dz: S.shift[1], yaw: headingOf(S.q), ang: S.ang }; }
// The tip's angle over time: samples every 1/120 s (the last one exactly ang), for the page to replay (TOPPLE_DT).
// ang: the tip (radians), phi0: the centre's lean from over the pivot at touch-down, ell: pivot → centre (game units),
// w0: the tip's speed at touch-down (rad/s; what is left of the tumble). A tip under 2° is a 50 ms ease.
export const TOPPLE_DT = 1 / 120, TOPPLE_E = .3;
export function toppleCurve(ang, phi0, ell, w0 = 1, g = DROP.grav) {
  if (!(ang > .035)) { const n = 7, o = new Float32Array(n); for (let i = 0; i < n; i++) { const s = i / (n - 1); o[i] = (ang || 0) * s * s * (3 - 2 * s); } return o; }
  const a0 = .75 * g / Math.max(.2, ell), h = TOPPLE_DT / 4, out = [0]; let th = 0, w = Math.max(.6, Math.min(8, +w0 || 0)), t = 0, n = 0, hits = 0;
  while (t < 1.6) { const phi = Math.min(Math.PI / 2, Math.max(0, phi0) + th); w += a0 * Math.max(.2, Math.sin(phi)) * h; th += w * h; t += h;
    if (th >= ang) { th = ang; if (w > .8 && hits < 3) { w = -w * TOPPLE_E; hits++; } else { out.push(ang); break; } }
    if (th < 0) { th = 0; w = Math.abs(w) * .5; }
    if (++n % 4 === 0) out.push(th); }
  if (out[out.length - 1] !== ang) out.push(ang);
  return Float32Array.from(out); }
// The curve at time t (s): linear between samples; past its end, the end.
export const toppleAt = (c, t) => { const f = t / TOPPLE_DT, i = Math.floor(f); return i >= c.length - 1 ? c[c.length - 1] : i < 0 ? c[0] : c[i] + (c[i + 1] - c[i]) * (f - i); };
