// b13 PHYSICS · GUN DROP — a dropped item as a real rigid body, CS2's way (the owner: "gun drop still needed to be improved
// like exact CS2"). A gun, grenade, the bomb or the kit flies, bounces, slides, tips and settles as one solid box (its
// imported CS2 world model's box: gd-drop-phys REST_SHAPES; a grenade as a can), against the map's own surfaces (a CS2
// map's triangles, its doors and breakables, the built-in maps' boxes: gd-ragdoll mapWorld) and the items already lying
// there — never with an end through a floor, wall, step or edge. It comes to rest on whatever face or edge its motion
// leaves it on (no table of rest faces), off ledges and down stairs it keeps falling and tumbling.
//
// WHERE THE NUMBERS COME FROM
//   SDK (Source SDK 2013 and the public cstrike15 source):
//   · G: CCSPlayer::CSWeaponDrop(w, false, true) → Weapon_Drop(w, &target): the gun is put at Weapon_ShootPosition() − 12
//     with the angles of BodyDirection2D() (the body's yaw only: it leaves the hand level, pointing where you face), and
//     thrown by VecCheckToss(hand → WorldSpaceCenter() + 100 × the eyes' forward, 0.2) — gd-drop-phys dropToss.
//   · CWeaponCSBase::Drop: pObj->AddVelocity(&vecVelocity, AngularImpulse(100, 100, 100)) — 100 °/s about each of the
//     model's own axes (vphysics_interface.h: angular velocity is relative to the object's local axes). Source's model
//     axes are x forward, y left, z up; GD's model frame is muzzle −z, up +y, right +x: ω = (−100, +100, −100) °/s.
//     (b5 used HL2's CBaseCombatWeapon::Drop 200 — the CS weapon overrides it.)
//   · Death: CCSPlayer::DropWeapons → DropWeaponSlot → CSWeaponDrop(w, false) (no throw): target = WorldSpaceCenter(),
//     the body's own middle under the hands — the toss is too short for VecCheckToss (< 0.1 s): it leaves the hands with
//     no throw of its own, only the body's motion (the ragdoll keeps the body's velocity: m_vecRagdollVelocity =
//     GetAbsVelocity()). The bomb is the exception: CSWeaponDrop(c4, false, true), thrown forward like a G drop.
//   · sv_gravity 800.
//   FILES (the owner's CS2 install, b11): surfaceproperties.vsurf_c "weapon" / "WeaponRifle" / "Defuser": elasticity 0.95,
//   friction 0.8; "concrete": 0.2 / 0.8. The models' PHYS: linear and angular damping 0 (no drag in the air).
//   OURS: the pairing of two surfaces as a product (e = 0.19, μ = 0.64: b11), the XPBD solver below (Müller et al. 2020,
//   the same family as gd-ragdoll.js), the box as edge samples, the sleep thresholds, the cans' rolling resistance.
//
// HOW (pure, deterministic, allocation-light; the host and every client run the same code on the same inputs)
//   · The body: the shape's box (c: its centre = the centre of mass, h: half sizes, model frame) sampled along its 12 edges
//     by small balls (spaced ≤ SPACE; a rifle 20), a can (cyl) as two rings of balls; uniform-density inertia.
//   · Fixed steps of 1/64 s (CS2's tick) in SUB substeps. Contacts are gathered once a step per sample (within the step's
//     reach), each against its nearest surface and a second one from there (a floor and a wall, a stair's tread and riser),
//     and solved as positional constraints with static friction; then restitution and dynamic friction on the velocities.
//     A broad check first: nothing within the body's reach → no per-sample work (most of the flight).
//   · Every step is swept (the centre and the box's corners): a step that crossed a surface is undone.
//   · A sample that starts on the far side of a wall from the hand (dropped into a wall) is free until it comes back.
//   · At rest: moving less than SLEEP_V for SLEEP_S while touching; at most MAX_S.
//   · Output: the pose every step (origin = the model's origin, quaternion [x y z w]) for the pages to replay, the first
//     touch, the impacts (for the sound), the final pose.
import { mapWorld } from './gd-ragdoll.js';
import { HU, restShape, qMul, qRot, qConj, qNorm, qEuler, qAxis, liftOf } from './gd-drop-phys.js';
import { waterTop, bedAt, WATER_DRAG, SINK } from './gd-water.js';   // (b13 water: an item dropped into CS2's water sinks to the bed)

const D2R = Math.PI / 180;
export const BODY = Object.freeze({
  dt: 1 / 64, sub: 6, maxS: 7,               // (maxS: a long roll down a ramp or a fall off a roof still ends at rest)
  grav: 800 * HU,
  e: .95 * .2, mu: .8 * .8,                 // (b11: weapon × concrete, the product)
  spin: [-100 * D2R, 100 * D2R, -100 * D2R],   // rad/s, model frame (CWeaponCSBase::Drop AngularImpulse 100, 100, 100)
  space: 1.4,                              // the longest gap between two samples along an edge (game units ≈ 23 cm)
  sleepV: .35, sleepS: .25,                // u/s (≈ 6 cm/s) for 0.25 s while touching: at rest (OURS)
  depen: 6,                                // u/s: the fastest a sample already in a surface is pushed out (gd-ragdoll DEPEN_V)
  roll: 2, crr: .2,                      // a can on the floor: 1/s spin damping and a rolling-resistance coefficient (stops on slopes under ≈ 11°) (OURS: VPhysics rolling friction)
  rest: 3,                                 // 1/s: a box's spin damped while it touches (OURS: the settling of a hull on many contacts)
  hitV: 25 * HU,                           // an impact faster than this (u/s into the surface) makes a sound
});
export const BODY_VER = 1;
const MAXN = 40, TURNS = [Math.PI / 6, -Math.PI / 6, Math.PI / 3, -Math.PI / 3, Math.PI / 2, -Math.PI / 2, 2 * Math.PI / 3, -2 * Math.PI / 3, Math.PI];

// ── the body of an item: samples (model frame, from the centre of mass), radius, inverse inertia ──
const DEFS = new Map();
export function bodyDef(item, kind, shape = null) {
  const S = shape || restShape(item, kind), k0 = shape ? null : item + '|' + (kind || ''); if (k0 && DEFS.has(k0)) return DEFS.get(k0);
  const c = S.c, h = S.h, pts = [];
  let r, I;
  if (S.cyl) { const k = S.ax, i = (k + 1) % 3, j = (k + 2) % 3, rho = Math.max(h[i], h[j]), hk = h[k]; r = Math.max(.05, Math.min(.15, Math.min(rho, hk) * .5));
    const ring = 12, R = Math.max(0, rho - r), e = Math.max(0, hk - r);
    for (const s of e > 0 ? [-1, 1] : [0]) for (let a = 0; a < ring; a++) { const p = [0, 0, 0], t = a / ring * 2 * Math.PI; p[i] = Math.cos(t) * R; p[j] = Math.sin(t) * R; p[k] = s * e; pts.push(p); }
    const Ia = rho * rho / 2, Ip = (3 * rho * rho + 4 * hk * hk) / 12; I = [0, 0, 0]; I[k] = Ia; I[i] = Ip; I[j] = Ip; }
  else { r = Math.max(.06, Math.min(.2, Math.min(h[0], h[1], h[2]))); const e = h.map(v => Math.max(0, v - r)), n = e.map(v => v > 1e-6 ? Math.max(2, Math.ceil(2 * v / BODY.space) + 1) : 1);
    const at = (ax, t) => n[ax] === 1 ? 0 : -e[ax] + 2 * e[ax] * t / (n[ax] - 1), ext = (ax, t) => n[ax] === 1 || t === 0 || t === n[ax] - 1;
    for (let a = 0; a < n[0]; a++) for (let b = 0; b < n[1]; b++) for (let d = 0; d < n[2]; d++) { const m = (ext(0, a) ? 1 : 0) + (ext(1, b) ? 1 : 0) + (ext(2, d) ? 1 : 0); if (m < 2) continue;
      const p = [at(0, a), at(1, b), at(2, d)];
      // (the box's edges and corners are rounded by r — a gun's own shape: its bounding box's corners are air, and its narrow
      // faces — a rifle's top and bottom, the bomb's sides — are no faces it can stand on, as the real models' are not)
      pts.push(p); }
    I = [(h[1] * h[1] + h[2] * h[2]) / 3, (h[0] * h[0] + h[2] * h[2]) / 3, (h[0] * h[0] + h[1] * h[1]) / 3]; }
  while (pts.length > MAXN) pts.splice(1 + ((pts.length * 7) % (pts.length - 1)), 1);   // (never more than MAXN)
  const N = pts.length, SP = new Float64Array(N * 3), SR = new Float64Array(N); pts.forEach((p, i) => { SP.set(p, i * 3); SR[i] = p.r || r; });
  let lev = 0; for (let i = 0; i < N; i++) lev = Math.max(lev, Math.hypot(SP[i * 3], SP[i * 3 + 1], SP[i * 3 + 2]) + SR[i]);
  // the sweep's samples: the box's 8 corners (a can: 4 of each ring) and the centre
  const sw = []; if (S.cyl) { for (let i = 0; i < N; i += 3) sw.push(i); } else { for (let i = 0; i < N; i++) { const x = SP[i * 3], y = SP[i * 3 + 1], z = SP[i * 3 + 2]; if (SR[i] < r || ((Math.abs(Math.abs(x) - Math.max(0, h[0] - r)) < 1e-9) && (Math.abs(Math.abs(y) - Math.max(0, h[1] - r)) < 1e-9) && (Math.abs(Math.abs(z) - Math.max(0, h[2] - r)) < 1e-9))) sw.push(i); } }
  const def = { S, c: c.slice(), h: h.slice(), cyl: !!S.cyl, rho: S.cyl ? Math.max(h[(S.ax + 1) % 3], h[(S.ax + 2) % 3]) : 1, N, SP, SR, r, invI: I.map(v => 1 / Math.max(1e-6, v)), lev, sweep: Int32Array.from(sw) };
  if (k0) DEFS.set(k0, def); return def; }

// ── the start of a drop from the room's toss (fly): origin, pose, velocities ──
// fly: { x, y, z (the model's origin as it leaves the hand / where it lay), vx, vy, vz, w (the body's yaw), q0 (a pose to
// start from: a knocked item's lying pose), sp ([x, y, z] rad/s, world: a knock's spin) }.
export function bodyStart(fly, out = {}) {
  const num = v => Number.isFinite(+v) ? +v : 0; out.x = num(fly.x); out.y = num(fly.y); out.z = num(fly.z); out.vx = num(fly.vx); out.vy = num(fly.vy); out.vz = num(fly.vz);
  const q = [0, 0, 0, 1], q0 = fly.q0; if (Array.isArray(q0) && q0.length === 4 && q0.every(v => Number.isFinite(+v))) { for (let i = 0; i < 4; i++) q[i] = +q0[i]; qNorm(q); }
  else qEuler(0, Number.isFinite(+fly.w) ? +fly.w : Math.atan2(-out.vx, -out.vz), 0, q);
  out.q = q;
  if (Array.isArray(fly.sp) && fly.sp.length === 3) out.w = [num(fly.sp[0]), num(fly.sp[1]), num(fly.sp[2])];
  else out.w = qRot(q, BODY.spin, [0, 0, 0]);   // (the model's own axes → the world)
  return out; }

// ── the world: the map (mapWorld) plus the items lying there (oriented boxes) ──
// items: [{ x, oy, z, q, c, h }] (origin, pose, the box) — a sample against each box: its nearest face (closest point).
const OB = new Float64Array(3), OL = new Float64Array(3);
function obbContact(items, x, y, z, r, out, best) {
  if (!items) return best;
  for (let i = 0; i < items.length; i++) { const b = items[i], q = b.q, c = b.c, h = b.h; const cw = qRot(q, c, OB), cx = b.x + cw[0], cy = b.oy + cw[1], cz = b.z + cw[2];
    const lim = h[0] + h[1] + h[2] + r; if (Math.abs(x - cx) > lim || Math.abs(y - cy) > lim || Math.abs(z - cz) > lim) continue;
    OL[0] = x - cx; OL[1] = y - cy; OL[2] = z - cz; const iq = [-q[0], -q[1], -q[2], q[3]], p = qRot(iq, OL, [0, 0, 0]);
    const qx = Math.max(-h[0], Math.min(h[0], p[0])), qy = Math.max(-h[1], Math.min(h[1], p[1])), qz = Math.max(-h[2], Math.min(h[2], p[2]));
    let dx = p[0] - qx, dy = p[1] - qy, dz = p[2] - qz, d = Math.hypot(dx, dy, dz), depth;
    if (d > 1e-9) { if (d >= r) continue; dx /= d; dy /= d; dz /= d; depth = r - d; }
    else { const f = [h[0] - Math.abs(p[0]), h[1] - Math.abs(p[1]), h[2] - Math.abs(p[2])]; let k = 0; if (f[1] < f[k]) k = 1; if (f[2] < f[k]) k = 2; dx = dy = dz = 0; const s = p[k] >= 0 ? 1 : -1; if (k === 0) dx = s; else if (k === 1) dy = s; else dz = s; depth = r + f[k]; }
    if (depth > best) { const n = qRot(q, [dx, dy, dz], [0, 0, 0]); out[0] = n[0]; out[1] = n[1]; out[2] = n[2]; out[3] = depth; best = depth; } }
  return best; }
// The items an item may meet: lying ones (landed: their flight over) near (x, z), never `self` — their ids in `on` (sent with
// the toss, so a page uses the same ones). ground: the room's list; now: the host's clock.
export function itemsNear(ground, x, z, now, self = null, R = 40) { const L = []; if (!Array.isArray(ground)) return L;
  for (const it of ground) { if (!it || it.id === self || !Number.isFinite(+it.oy) || !Array.isArray(it.q) || now - (+it.at || 0) < (+it.fly?.ms || 0)) continue; if (Math.abs(it.x - x) > R || Math.abs(it.z - z) > R) continue; L.push(it.id); if (L.length >= 12) break; }
  return L; }
export function itemBoxes(ground, ids, kindOf) { const L = []; if (!Array.isArray(ids) || !Array.isArray(ground)) return L;
  for (const id of ids) { const it = ground.find(g => g && g.id === id); if (!it || !Number.isFinite(+it.oy) || !Array.isArray(it.q)) continue; const S = restShape(it.item, kindOf ? kindOf(it.item) : undefined);
    const q = qNorm(it.q.map(Number)); L.push({ x: +it.x, oy: +it.oy, z: +it.z, q, c: S.c, h: S.cyl ? cylBox(S) : S.h }); }
  return L; }
const cylBox = S => { const k = S.ax, i = (k + 1) % 3, j = (k + 2) % 3, rho = Math.max(S.h[i], S.h[j]), h = [0, 0, 0]; h[k] = S.h[k]; h[i] = rho; h[j] = rho; return h; };

// ── the simulation ──
// world: mapWorld(boxes, bounds) (or anything with contactV / blockedV); def: bodyDef; st: bodyStart; items: itemBoxes.
// Returns { n: steps, F: Float32Array(n + 1) × 7 — the pose at each step from the start (origin xyz, q xyzw), ms, t1 (s:
// the first touch, null: none), hits: [[t s, speed u/s], …] (≤ 6), x, y (origin), z, q (final), low (the lowest point's
// height at rest), rest (true: came to rest; false: stopped by MAX_S) }.
// dropSim: the same, run a step at a time (a page replays a drop as its clock goes: a step or two a frame, never the whole
// flight in one frame) — .advance(k) runs up to k more steps (false once it is over), .done, .n, .F (the steps so far),
// .result() the whole recording (runs what is left). simDrop: all at once (the host).
export function simDrop(world, def, st, items = null) { return dropSim(world, def, st, items).result(); }
export function dropSim(world, def, st, items = null) {
  const N = def.N, SP = def.SP, SR = def.SR, rs = def.r, invI = def.invI, c = def.c, dt = BODY.dt, sub = BODY.sub, h = dt / sub, g = BODY.grav, e = BODY.e, mu = BODY.mu;
  const X = new Float64Array(3), Q = new Float64Array(4), V = new Float64Array(3), W = new Float64Array(3), Xp = new Float64Array(3), Qp = new Float64Array(4), Xs = new Float64Array(3), Qs = new Float64Array(4), V0 = new Float64Array(3), W0 = new Float64Array(3);
  const NS2 = N * 2, PN = new Float64Array(NS2 * 3), PQ = new Float64Array(NS2 * 3), PON = new Uint8Array(NS2), PL = new Float64Array(NS2), FREE = new Uint8Array(N);
  const T = new Float64Array(3), U = new Float64Array(3), A = new Float64Array(3), B = new Float64Array(3), C4 = new Float64Array(4), P4 = new Float64Array(4), S6 = new Float64Array(6), QT = new Float64Array(4);
  const vec = typeof world.contactV === 'function';
  const RGN = typeof world.region === 'function' ? world.region : null;   // (review: the map's triangle region, wetWorld)
  const WB = world.water || null;   // (b13 water: a volume's bottom as the bed where the export has none — gd-water.js bedAt)
  const contact = (x, y, z, r, out) => { let best = 0; if (vec) { P4[0] = x; P4[1] = y; P4[2] = z; P4[3] = r; if (world.contactV(P4, out)) best = out[3]; } else if (world.contact(x, y, z, r, out)) best = out[3];
    if (WB) { const bd = bedAt(WB, x, y, z, r, r + .5); if (bd === bd && r - (y - bd) > best) { best = r - (y - bd); out[0] = 0; out[1] = 1; out[2] = 0; out[3] = best; } }
    if (items && items.length) best = obbContact(items, x, y, z, r, out, best); return best > 0; };
  const blocked = (ax, ay, az, bx, by, bz) => { if (typeof world.blockedV === 'function') { S6[0] = ax; S6[1] = ay; S6[2] = az; S6[3] = bx; S6[4] = by; S6[5] = bz; return world.blockedV(S6); } return world.blocked(ax, ay, az, bx, by, bz); };
  // rotations without allocation: q · v (q at Q-like array qa), q⁻¹ · v
  const rot = (q, vx, vy, vz, o) => { const x = q[0], y = q[1], z = q[2], w = q[3], tx = 2 * (y * vz - z * vy), ty = 2 * (z * vx - x * vz), tz = 2 * (x * vy - y * vx); o[0] = vx + w * tx + y * tz - z * ty; o[1] = vy + w * ty + z * tx - x * tz; o[2] = vz + w * tz + x * ty - y * tx; return o; };
  const rotInv = (q, vx, vy, vz, o) => { const x = -q[0], y = -q[1], z = -q[2], w = q[3], tx = 2 * (y * vz - z * vy), ty = 2 * (z * vx - x * vz), tz = 2 * (x * vy - y * vx); o[0] = vx + w * tx + y * tz - z * ty; o[1] = vy + w * ty + z * tx - x * tz; o[2] = vz + w * tz + x * ty - y * tx; return o; };
  const IW = new Float64Array(3), IL = new Float64Array(3);
  const iw = (vx, vy, vz) => { rotInv(Q, vx, vy, vz, IL); IL[0] *= invI[0]; IL[1] *= invI[1]; IL[2] *= invI[2]; return rot(Q, IL[0], IL[1], IL[2], IW); };   // world inverse inertia × v → IW
  const spin = (x, y, z) => { const qx = Q[0], qy = Q[1], qz = Q[2], qw = Q[3]; Q[0] += .5 * (x * qw + y * qz - z * qy); Q[1] += .5 * (-x * qz + y * qw + z * qx); Q[2] += .5 * (x * qy - y * qx + z * qw); Q[3] += .5 * (-x * qx - y * qy - z * qz); const l = Math.hypot(Q[0], Q[1], Q[2], Q[3]) || 1; Q[0] /= l; Q[1] /= l; Q[2] /= l; Q[3] /= l; };
  // generalized inverse mass at world offset (rx, ry, rz) along unit (nx, ny, nz) (mass 1)
  const wAt = (rx, ry, rz, nx, ny, nz) => { const cx = ry * nz - rz * ny, cy = rz * nx - rx * nz, cz = rx * ny - ry * nx; iw(cx, cy, cz); return 1 + cx * IW[0] + cy * IW[1] + cz * IW[2]; };
  const pushPos = (rx, ry, rz, px, py, pz) => { X[0] += px; X[1] += py; X[2] += pz; iw(ry * pz - rz * py, rz * px - rx * pz, rx * py - ry * px); spin(IW[0], IW[1], IW[2]); };
  const pushVel = (rx, ry, rz, px, py, pz) => { V[0] += px; V[1] += py; V[2] += pz; iw(ry * pz - rz * py, rz * px - rx * pz, rx * py - ry * px); W[0] += IW[0]; W[1] += IW[1]; W[2] += IW[2]; };
  // state from the start: the centre of mass = origin + q · c
  Q[0] = st.q[0]; Q[1] = st.q[1]; Q[2] = st.q[2]; Q[3] = st.q[3]; rot(Q, c[0], c[1], c[2], T); X[0] = st.x + T[0]; X[1] = st.y + T[1]; X[2] = st.z + T[2]; V[0] = st.vx; V[1] = st.vy; V[2] = st.vz; W[0] = st.w[0]; W[1] = st.w[1]; W[2] = st.w[2];
  // an item the body already overlaps where it starts (a gun knocked out from under another, two lying across each other):
  // not met on this flight — pushed out of it, it would stick (the other lies still: only this one moves)
  if (items && items.length) { const keep = []; for (const b of items) { let hit = false; for (let s = 0; s < N && !hit; s++) { rot(Q, SP[s * 3], SP[s * 3 + 1], SP[s * 3 + 2], A); if (obbContact([b], X[0] + A[0], X[1] + A[1], X[2] + A[2], SR[s], C4, 0) > .01) hit = true; } if (!hit) keep.push(b); } items = keep; }
  // a sample on the far side of a surface from the hand (the toss's start point) is free until it is back on its side
  const hx = st.x, hy = st.y, hz = st.z; let freed = 0;
  const freeCheck = all => { freed = 0; for (let s = 0; s < N; s++) { if (!all && !FREE[s]) continue; rot(Q, SP[s * 3], SP[s * 3 + 1], SP[s * 3 + 2], T); FREE[s] = blocked(hx, hy, hz, X[0] + T[0], X[1] + T[1], X[2] + T[2]) ? 1 : 0; freed += FREE[s]; } };
  // dropped facing a wall (the gun's length past it from the hand): it leaves the hand turned along the wall instead — the
  // first of a few turns about the vertical (through the hand) with no sample past a surface (OURS: VPhysics would push the
  // whole hull out of the wall; this is the deterministic way to start out of it). None fits: the fewest past; those free.
  freeCheck(true);
  if (freed) { const q0 = [Q[0], Q[1], Q[2], Q[3]], best = { n: freed, q: q0 }, R = [0, 0, 0, 1], q1 = [0, 0, 0, 1];
    for (const a of TURNS) { qAxis(0, 1, 0, a, R); qMul(R, q0, q1); Q[0] = q1[0]; Q[1] = q1[1]; Q[2] = q1[2]; Q[3] = q1[3]; rot(Q, c[0], c[1], c[2], T); X[0] = st.x + T[0]; X[1] = st.y + T[1]; X[2] = st.z + T[2]; freeCheck(true);
      if (freed < best.n) { best.n = freed; best.q = q1.slice(); } if (!freed) break; }
    Q[0] = best.q[0]; Q[1] = best.q[1]; Q[2] = best.q[2]; Q[3] = best.q[3]; rot(Q, c[0], c[1], c[2], T); X[0] = st.x + T[0]; X[1] = st.y + T[1]; X[2] = st.z + T[2]; freeCheck(true);
    W[0] = st.w[0]; W[1] = st.w[1]; W[2] = st.w[2]; { const d = qMul(best.q, qConj(q0, [0, 0, 0, 1]), [0, 0, 0, 1]), w = qRot(d, st.w, [0, 0, 0]); W[0] = w[0]; W[1] = w[1]; W[2] = w[2]; } }   // (the spin turned with it: the same in the body's frame)
  const MAXT = Math.round(BODY.maxS / dt), F = new Float32Array((MAXT + 1) * 7), hits = []; let n = 0, t1 = null, still = 0, slowT = 0, rest = false, lastHit = -1, lastMv = Infinity, hadOn = false;
  const rec = k => { rot(Q, c[0], c[1], c[2], T); const o = k * 7; F[o] = X[0] - T[0]; F[o + 1] = X[1] - T[1]; F[o + 2] = X[2] - T[2]; F[o + 3] = Q[0]; F[o + 4] = Q[1]; F[o + 5] = Q[2]; F[o + 6] = Q[3]; };
  rec(0);
  const HS = new Float64Array(1);
  // (b13 water: world.water — gd-water.js waterOf, the map's func_water volumes. Under the surface the body's speed and spin
  // decay at WATER_DRAG a second and it sinks no faster than SINK (OURS: CS2's VPhysics fluid drag as seen — a gun drifts
  // down and lies on the bed); where its centre first goes under: splash [t s, x, surface, z, speed u/s] for the pages)
  const WAT = world.water || null, wd = Math.exp(-WATER_DRAG * h); let splash = null;
  function substep(step) {
    for (let i = 0; i < 3; i++) { Xp[i] = X[i]; V0[i] = V[i]; W0[i] = W[i]; } for (let i = 0; i < 4; i++) Qp[i] = Q[i];
    if (WAT) { const top = waterTop(WAT, X[0], X[1], X[2]); if (top === top) { if (!splash) sim.splash = splash = [+(step * dt).toFixed(4), +X[0].toFixed(3), +top.toFixed(3), +X[2].toFixed(3), +Math.hypot(V[0], V[1], V[2]).toFixed(2)];
      for (let i = 0; i < 3; i++) { V[i] *= wd; W[i] *= wd; } if (V[1] < -SINK) V[1] = -SINK; } }
    V[1] -= g * h; X[0] += V[0] * h; X[1] += V[1] * h; X[2] += V[2] * h; spin(W[0] * h, W[1] * h, W[2] * h);
    // contacts: positional, at the touching point (the sample's centre less its radius along n)
    for (let s = 0; s < NS2; s++) { PL[s] = 0; if (!PON[s]) continue; const k = s % N, o = s * 3; rot(Q, SP[k * 3], SP[k * 3 + 1], SP[k * 3 + 2], A);
      const nx = PN[o], ny = PN[o + 1], nz = PN[o + 2], rs = SR[k]; let cdep = rs - ((X[0] + A[0] - PQ[o]) * nx + (X[1] + A[1] - PQ[o + 1]) * ny + (X[2] + A[2] - PQ[o + 2]) * nz); if (cdep <= 0) continue;
      { rot(Qp, SP[k * 3], SP[k * 3 + 1], SP[k * 3 + 2], B); const cp = rs - ((Xp[0] + B[0] - PQ[o]) * nx + (Xp[1] + B[1] - PQ[o + 1]) * ny + (Xp[2] + B[2] - PQ[o + 2]) * nz); if (cp > 0) { const lim = cdep - cp + BODY.depen * h; if (cdep > lim) cdep = lim; if (cdep <= 0) continue; } }
      const rx = A[0] - nx * rs, ry = A[1] - ny * rs, rz = A[2] - nz * rs, w = wAt(rx, ry, rz, nx, ny, nz), l = cdep / w; pushPos(rx, ry, rz, nx * l, ny * l, nz * l); PL[s] = cdep;
      // static friction: the touching point's slide this substep undone while under μ × the push
      rot(Q, SP[k * 3], SP[k * 3 + 1], SP[k * 3 + 2], A); rot(Qp, SP[k * 3], SP[k * 3 + 1], SP[k * 3 + 2], B);
      let tx = X[0] + A[0] - Xp[0] - B[0], ty = X[1] + A[1] - Xp[1] - B[1], tz = X[2] + A[2] - Xp[2] - B[2]; const dn = tx * nx + ty * ny + tz * nz; tx -= nx * dn; ty -= ny * dn; tz -= nz * dn; const tl = Math.hypot(tx, ty, tz);
      if (tl > 1e-12 && tl < mu * cdep) { tx /= tl; ty /= tl; tz /= tl; const ax = A[0] - nx * rs, ay = A[1] - ny * rs, az = A[2] - nz * rs, wt = wAt(ax, ay, az, tx, ty, tz), lt = tl / wt; pushPos(ax, ay, az, -tx * lt, -ty * lt, -tz * lt); } }
    // velocities from the positions
    V[0] = (X[0] - Xp[0]) / h; V[1] = (X[1] - Xp[1]) / h; V[2] = (X[2] - Xp[2]) / h;
    QT[0] = -Qp[0]; QT[1] = -Qp[1]; QT[2] = -Qp[2]; QT[3] = Qp[3]; { const ax = Q[0], ay = Q[1], az = Q[2], aw = Q[3], bx = QT[0], by = QT[1], bz = QT[2], bw = QT[3];
      const dx = aw * bx + ax * bw + ay * bz - az * by, dy = aw * by - ax * bz + ay * bw + az * bx, dz = aw * bz + ax * by - ay * bx + az * bw, dw = aw * bw - ax * bx - ay * by - az * bz, sg = dw < 0 ? -2 / h : 2 / h; W[0] = dx * sg; W[1] = dy * sg; W[2] = dz * sg; }
    // the velocity pass: dynamic friction and restitution at each touching point pushed this substep (Müller et al. 2020, 3.6)
    let touch = false;
    for (let s = 0; s < NS2; s++) { if (!(PL[s] > 0)) continue; touch = true; const k = s % N, o = s * 3, nx = PN[o], ny = PN[o + 1], nz = PN[o + 2], rs = SR[k]; rot(Q, SP[k * 3], SP[k * 3 + 1], SP[k * 3 + 2], A); const rx = A[0] - nx * rs, ry = A[1] - ny * rs, rz = A[2] - nz * rs;
      let vx = V[0] + W[1] * rz - W[2] * ry, vy = V[1] + W[2] * rx - W[0] * rz, vz = V[2] + W[0] * ry - W[1] * rx; const vn = vx * nx + vy * ny + vz * nz; vx -= nx * vn; vy -= ny * vn; vz -= nz * vn;
      const pvx = V0[0] + W0[1] * rz - W0[2] * ry, pvy = V0[1] + W0[2] * rx - W0[0] * rz, pvz = V0[2] + W0[0] * ry - W0[1] * rx, vnp = pvx * nx + pvy * ny + pvz * nz;
      const ee = Math.abs(vnp) > 2 * g * h ? e : 0, dvn = -vn + Math.max(-ee * vnp, 0);
      if (dvn > 0) { const wn = wAt(rx, ry, rz, nx, ny, nz), l = dvn / wn; pushVel(rx, ry, rz, nx * l, ny * l, nz * l); }
      // (Coulomb at an impact: the slide loses up to μ × the whole normal impulse — the push out (PL / h) and the bounce back)
      const vt = Math.hypot(vx, vy, vz); if (vt > 1e-12) { const dv = Math.min(vt, mu * (PL[s] / h + Math.max(0, dvn))); vx /= vt; vy /= vt; vz /= vt; const wt = wAt(rx, ry, rz, vx, vy, vz), l = dv / wt; pushVel(rx, ry, rz, -vx * l, -vy * l, -vz * l); }
      if (-vnp > BODY.hitV && step - lastHit > 6 && hits.length < 6) { hits.push([+(step * dt).toFixed(4), +(-vnp).toFixed(2)]); lastHit = step; }
      if (t1 === null && -vnp > 0) t1 = +((step + 1) * dt).toFixed(4); }
    if (touch) { const ad = 1 / (1 + (def.cyl ? BODY.roll : BODY.rest) * h); W[0] *= ad; W[1] *= ad; W[2] *= ad;
      if (def.cyl) { const wl = Math.hypot(W[0], W[1], W[2]), dw = BODY.crr * g / def.rho * h, k = wl > dw ? (wl - dw) / wl : 0; W[0] *= k; W[1] *= k; W[2] *= k; } }   // (a can: rolling resistance, a constant torque — it stops on a slope gentler than atan(crr))
  }
  let step = 0, over = false; const sim = { n: 0, F, hits, done: false, t1: null, splash: null };
  function stepOnce() {
    if (freed && (step & 3) === 0) freeCheck(false);
    const fast = Math.hypot(V[0], V[1], V[2]) + Math.hypot(W[0], W[1], W[2]) * def.lev, margin = fast * dt * 1.5 + .1;
    // broad: anything within the body's reach this step?
    // (slow and touching: the planes found a step ago still hold — looked up again every 4th step; ≈ ⅔ of the queries of a
    // settling body saved)
    const reuse = lastMv < BODY.sleepV * 3 && hadOn && (step & 3) !== 0;
    let any = reuse ? false : contact(X[0], X[1], X[2], def.lev + margin, C4); if (!reuse) PON.fill(0);
    // (review: something near — the map's triangles within every query this step's samples can make, gathered once: the
    // same contacts at a fraction of the cost, nade-mesh.js regionAt; off again right after, before anything else asks)
    const rgn = any && RGN; if (rgn) RGN(X[0], X[1], X[2], def.lev + 2 * margin + .25);
    if (any) for (let s = 0; s < N; s++) { if (FREE[s]) continue; rot(Q, SP[s * 3], SP[s * 3 + 1], SP[s * 3 + 2], A); const px = X[0] + A[0], py = X[1] + A[1], pz = X[2] + A[2], r = SR[s] + margin;
      if (!contact(px, py, pz, r, C4)) continue; PON[s] = 1; const o = s * 3, back = r - C4[3]; PN[o] = C4[0]; PN[o + 1] = C4[1]; PN[o + 2] = C4[2]; PQ[o] = px - C4[0] * back; PQ[o + 1] = py - C4[1] * back; PQ[o + 2] = pz - C4[2] * back;
      const n1x = C4[0], n1y = C4[1], n1z = C4[2], qx = px + n1x * (C4[3] + .02), qy = py + n1y * (C4[3] + .02), qz = pz + n1z * (C4[3] + .02);
      if (contact(qx, qy, qz, r, C4) && C4[0] * n1x + C4[1] * n1y + C4[2] * n1z < .9) { const o2 = (s + N) * 3, b2 = r - C4[3]; PON[s + N] = 1; PN[o2] = C4[0]; PN[o2 + 1] = C4[1]; PN[o2 + 2] = C4[2]; PQ[o2] = qx - C4[0] * b2; PQ[o2 + 1] = qy - C4[1] * b2; PQ[o2 + 2] = qz - C4[2] * b2; } }
    if (rgn) RGN(0, 0, 0, 0);
    Xs.set(X); Qs.set(Q); HS[0] = h;
    for (let k = 0; k < sub; k++) substep(step);
    // swept: the centre and the corners — a step across a surface is undone (stopped); only when something was within the
    // body's reach this step (its margin covers the step's move: nothing farther can be crossed)
    if (any || reuse) { const sw = def.sweep; let crossed = Math.abs(X[0] - Xs[0]) + Math.abs(X[1] - Xs[1]) + Math.abs(X[2] - Xs[2]) > rs * .5 && blocked(Xs[0], Xs[1], Xs[2], X[0], X[1], X[2]);
      for (let i = 0; !crossed && i < sw.length; i++) { const s = sw[i]; if (FREE[s]) continue; rot(Qs, SP[s * 3], SP[s * 3 + 1], SP[s * 3 + 2], B); rot(Q, SP[s * 3], SP[s * 3 + 1], SP[s * 3 + 2], A);
        const ax = Xs[0] + B[0], ay = Xs[1] + B[1], az = Xs[2] + B[2], bx = X[0] + A[0], by = X[1] + A[1], bz = X[2] + A[2]; if (Math.abs(bx - ax) + Math.abs(by - ay) + Math.abs(bz - az) > rs * .5 && blocked(ax, ay, az, bx, by, bz)) crossed = true; }   // (a corner that moved under half a sample's radius cannot have passed a surface its ball did not touch)
      if (crossed) { X.set(Xs); Q.set(Qs); for (let i = 0; i < 3; i++) { V[i] *= -.2; W[i] *= .3; } } }
    // how far it really moved this step: the centre's move and its turn × its reach
    const dq = Math.abs(Q[0] * Qs[0] + Q[1] * Qs[1] + Q[2] * Qs[2] + Q[3] * Qs[3]), mv = (Math.hypot(X[0] - Xs[0], X[1] - Xs[1], X[2] - Xs[2]) + 2 * Math.acos(Math.min(1, dq)) * def.lev) / dt;
    let on = false; for (let s = 0; s < NS2; s++) if (PON[s]) { on = true; break; } lastMv = mv; hadOn = on;
    slowT = on && mv < BODY.sleepV * 4 ? slowT + dt : 0; if (slowT > .6) for (let i = 0; i < 3; i++) { V[i] *= .8; W[i] *= .8; }
    still = on && mv < BODY.sleepV ? still + dt : 0; n = step + 1; rec(n);
    sim.n = n; sim.t1 = t1;
    if (still >= BODY.sleepS) { rest = true; return false; } if (slowT >= 1.5) { rest = true; still = 0; return false; }
    return ++step < MAXT; }
  sim.advance = k => { if (over) return false; for (let i = 0; i < k; i++) if (!stepOnce()) { over = true; sim.done = true; break; } return !over; };
  sim.result = () => { while (!over) sim.advance(64);
    rot(Q, c[0], c[1], c[2], T); const q = [Q[0], Q[1], Q[2], Q[3]]; qNorm(q); if (q[3] < 0) for (let i = 0; i < 4; i++) q[i] = -q[i];
    const x = X[0] - T[0], y = X[1] - T[1], z = X[2] - T[2], low = y - liftOf(def.cyl ? def.S : { c, h: def.h }, q);
    const m = rest ? Math.max(0, n - Math.round(still / dt)) : n;   // (at rest: from when it stopped moving — the still steps that confirmed it are not flight)
    return { n: m, F: F.subarray(0, (m + 1) * 7), ms: Math.round(m * dt * 1000), t1, hits, x, y, z, q, low, rest, splash };};
  return sim; }

// The pose at time t (s) into a recorded drop, into o = { x, y, z, q: [4] } (between steps: the move linear, the turn nlerp).
export function poseAt(R, t, o) { const f = Math.max(0, t / BODY.dt), i = Math.min(R.n, Math.floor(f)), j = Math.min(R.n, i + 1), a = Math.min(1, f - i), F = R.F, p = i * 7, r = j * 7;
  o.x = F[p] + (F[r] - F[p]) * a; o.y = F[p + 1] + (F[r + 1] - F[p + 1]) * a; o.z = F[p + 2] + (F[r + 2] - F[p + 2]) * a;
  const s = F[p + 3] * F[r + 3] + F[p + 4] * F[r + 4] + F[p + 5] * F[r + 5] + F[p + 6] * F[r + 6] < 0 ? -1 : 1, q = o.q || (o.q = [0, 0, 0, 1]);
  for (let k = 0; k < 4; k++) q[k] = F[p + 3 + k] * (1 - a) + s * F[r + 3 + k] * a; qNorm(q); return o; }

// The host's whole drop (arena-logic dropItem / retossItem): the body's flight from the toss on this map, against the items
// lying near. Returns { x, z, y (the lowest point: the floor it lies on), oy (the origin's height), q, ms, t1, on, hits } —
// rounded as the room sends them.
const r3 = v => Math.round(v * 1000) / 1000, r4 = v => Math.round(v * 1e4) / 1e4;
export function bodyLand(boxes, bounds, item, kind, fly, ground = null, now = 0, self = null, kindOf = null) {
  const def = bodyDef(item, kind), st = bodyStart(fly), on = itemsNear(ground, st.x, st.z, now, self), R = simDrop(wetWorld(boxes, bounds), def, st, on.length ? itemBoxes(ground, on, kindOf) : null);
  const q = R.q.map(r4); qNorm(q);
  return { x: r3(R.x), z: r3(R.z), oy: r3(R.y), y: r3(R.low), q: q.map(r4), ms: R.ms, t1: R.t1, on, hits: R.hits, rest: R.rest, splash: R.splash }; }
// (b13 water: the map's world with its water — mapBoxes puts it on the boxes: arena-maps.js)
export function wetWorld(boxes, bounds) { const w = mapWorld(boxes, bounds); if (w && boxes?.water !== undefined && w.water !== boxes.water) w.water = boxes.water;
  // (review: a CS2 map's triangles near the body gathered once a step — nade-mesh.js regionAt, through the wrappers)
  const rg = boxes?.nadeMesh?.region; if (w && w !== mapWorld(null) && typeof rg === 'function' && w.region !== rg) w.region = rg; return w; }
// A page's replay of the host's drop (arena-ui): the same flight from the sent toss (fly) — the recording, its impacts.
export function bodyReplay(boxes, bounds, item, kind, fly, ground = null, kindOf = null) {
  const def = bodyDef(item, kind), st = bodyStart(fly), on = Array.isArray(fly.on) ? fly.on : [];
  return simDrop(wetWorld(boxes, bounds), def, st, on.length ? itemBoxes(ground, on, kindOf) : null); }
export { mapWorld };
