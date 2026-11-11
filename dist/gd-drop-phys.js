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
  const tx = ex + dx * DROP.ahead, ty = cy + dy * DROP.ahead, tz = ez + dz * DROP.ahead, v = { vx: 0, vy: 0, vz: 0 };
  checkToss(ex, sy, ez, tx, ty, tz, v);
  if (run) { let rx = fin(p.vx), rz = fin(p.vz), ry = fin(p.vy); if (!Number.isFinite(rx)) rx = 0; if (!Number.isFinite(rz)) rz = 0; if (!Number.isFinite(ry)) ry = 0;
    const h = Math.hypot(rx, rz); if (h > DROP.run) { rx *= DROP.run / h; rz *= DROP.run / h; }
    v.vx += rx; v.vz += rz; v.vy += clamp(ry, -DROP.down, DROP.up); }
  const r3 = n => Math.round(n * 1000) / 1000, w = Math.hypot(dx, dz) > 1e-4 ? Math.atan2(-dx, -dz) : yaw;
  return { x: r3(ex), y: r3(sy), z: r3(ez), vx: r3(v.vx), vy: r3(v.vy), vz: r3(v.vz), w: r3(w) }; }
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
