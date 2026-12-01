// CS2's hit boxes on every Global Defensive body (v53 AGENTS, H8): the host's hit test (combat-logic.js traceShot) and
// the shooter's own prediction (weapons.js), and the tracers other players see (lab.js traceRemote) all call rayHit()
// here, with the same pose (feet, yaw, crouched, the item in hand, the look's pitch, the side's agent), so a guest's
// predicted hit group is the host's.
//
// Where the shapes come from: the agents' models in the host's own CS2 install. Every agent vmdl carries one hit box
// set, "cstrike" (m_hitboxsets in an MDAT block, read with Source2Viewer-CLI): 19 capsules (m_nShapeType 2), each on
// one bone (m_sBoneName), its two end points in that bone's frame (m_vMinBounds / m_vMaxBounds, Hammer units), its
// radius (m_flShapeRadius) and its hit group (m_nGroupId). The set is the same in all 11 agents read.
// tools/import-cs2-sleeves.mjs reads it and hangs the capsules on the agent's own skeleton posed as the game draws it
// (cs2-agents.js makeAgent with CS2's own clips): every item's own hold (each gun, knife, grenade, the bomb: the clip
// and grip cs2-agents gives it — 37 distinct poses a side), standing and crouched, each side's own agent; written in the
// body's frame (feet at the origin, facing −z: the avatar convention) to user-assets/hitboxes/cs2-hitboxes-<sha8>.json
// (manifest models.hitboxes, file version 2) — Valve's numbers, local only, never committed. The room (lan/room.mjs)
// and every page (cs2-agents.js loadAgents) install it with useHitboxes(), both only with CS2's agents drawn; a guest
// gets the host's file (the room serves user-assets), so both agree.
// Without it (CI, a computer without CS2): the built-in shape, weapons-data.js rayBody (ours), exactly as before.
//
// The look's pitch: cs2-agents.js bends the drawn chest where the player looks — the pitch (clamped to ±1.2 rad) shared
// a third each over spine_1, spine_2 and spine_3, about the body's right through each bone (the head, the arms and the
// gun ride spine_3). The file keeps, per pose, those three pivots, the axis and each capsule's level (the highest of the
// three spine bones it hangs under); rayHit turns the ray into each level's frame by the same three turns, so the
// capsules sit on the drawn chest at any pitch (checked: tests/gd-hitboxes.mjs, against the agent posed at ±0.3 … ±1.2
// rad — 0.00 HU). The pitch is the pose's (pose.shot.pitch), the host's rewound to the shooter's moment (lag-comp.js).
//
// Hit groups: m_nGroupId is Source's HITGROUP number (the numbering is the engine's, not the files'): 1 head, 2 chest,
// 3 stomach (CS2 puts the pelvis and spine_0 here), 4 / 5 left / right arm (hands included), 6 / 7 left / right leg
// (ankles included), 8 neck. Damage keeps our existing multipliers (weapons-data.js HIT_GROUPS, hitDamage): a group is
// scored as the zone with CS2's multiplier for it — head ×hs, chest / arms / neck ×1, stomach ×1.25, legs ×0.75 — the
// arms and the neck as 'chest' so the vest covers them (CS:GO's IsArmored covers the arms; the neck's ×1 and armour are
// the engine's code, not in the files: not verified). out.group keeps the CS2 group for anyone who needs it.
//
// The moving body (1.9.2 ITEM 14; file version 3): CS2 poses the capsules every tick from the animated body. Here the
// body's animation state (gd-agent-anim.js: its cycle's phase, velocity and legs' yaw, sent by its own player with its
// pose; in the air / on a ladder from its mover bits) picks samples the importer made from cs2-agents' own animator
// (tools/import-cs2-sleeves.mjs poseLoco: per locomotion class, gait, direction and phase): the capsules that move with
// the legs (pelvis, spine_0, legs) blended between the two nearest directions, phases and gaits as the drawn agent's
// clips are, and everything under spine_1 (the item's hold) carried with spine_1; then the legs' yaw turns the legs
// about the feet with the chest turned back (as cs2-agents does), and the pitch bends the chest. Host and guests feed
// it the same pose (lag-comp.js keeps the state with the position), so they agree; the drawn agent matches it within
// the blend's error (tests/gd-agent-anim.mjs).
// 1.9.4 AGENTS: also part way down (the eye's height: the standing and crouched poses blended), mid-reload (each gun's
// reload clip, standing / crouched: the capsules above spine_1 from the file's `acts` samples, carried by spine_1) and
// planting (the plant clip's whole body) — tests/gd-hitboxes-acts.mjs. Not followed: a shot / throw / swing / draw clip's
// arms (round 2: followed), a defuse clip (round 2: followed), the flinch; the jump's take-off clip and a landing's knee dip: followed
// from round 8 (the file's loco jump / dip samples, gd-agent-anim airWeights).
// Allocation-free per ray (numbers and typed arrays only); a bounding cylinder rejects most rays before any capsule.
import { rayBody, weaponById, HU } from './weapons-data.js';
import { gaitOfA, locoClassOf, LEG_MAX, newerOne, newestOf, beforeDefuse, airWeights, LET_GO } from './gd-agent-anim.js';
const AWH = { aw: 0, jt: 9, dip: 0 }, JUMP_HZ = 20;   // (1.9.4 round 8: the jump's weights — scratch; the jump clip's samples a second, tools/import-cs2-sleeves.mjs ACT_HZ)

// CS2 hit group → our damage zone (see above), and its name (Source's HITGROUP order).
export const GROUP_ZONE = Object.freeze([null, 'head', 'chest', 'stomach', 'chest', 'chest', 'legs', 'legs', 'chest']);
export const GROUP_NAME = Object.freeze(['generic', 'head', 'chest', 'stomach', 'left arm', 'right arm', 'left leg', 'right leg', 'neck']);
export const PITCH_MAX = 1.2;   // (cs2-agents.js: the drawn chest's pitch, clamped to ±1.2 rad, a third on each of spine_1 … _3)
const STRIDE = 8;               // per capsule: ax ay az bx by bz r group (game units, the body's frame)
let T = null;                   // installed: { ct: { poses: { key: { stand, crouch } }, ids: { item id: key } }, t: …, meta }

// The pose a held item gives the body, as cs2-agents.js setGun picks its clip (that module needs three.js; the host
// does not load it): the file names every item the importer posed (ids); an item it does not name (a newer gun) takes
// cs2-agents' own fallback — a knife the side's knife, a grenade CS2's grenade hold, the bomb its own, a pistol the
// pistol's, else a rifle's (CS2's AK hold).
const KNIFE_ID = /knife|karambit|butterfly|stiletto|^m9$|^(bayonet|skeleton|talon|flip|nomad)$/, NADES = ['he', 'flash', 'smoke', 'molotov', 'incendiary', 'incgrenade', 'decoy'];
const own = (S, k) => S.ids[k] || null;   // (S.ids has no prototype: only the file's own items)
export function holdOf(id, side = 'ct') {
  if (!T) return null; const S = T[side === 't' ? 't' : 'ct']; id = id ? String(id) : 'ak'; const k = own(S, id);
  // (1.9.4: the Zeus x27 in the pistol's hold, as cs2-agents now draws it — a file posed before 1.9.4 names it the AK's: not that)
  if (k && !(weaponById(id)?.kind === 'taser' && k === own(S, 'ak'))) return k;
  if (KNIFE_ID.test(id)) return own(S, side === 't' ? 'knife-t' : 'knife') || own(S, 'knife') || S.base;
  if (NADES.includes(id)) return own(S, 'he') || S.base; if (id === 'c4') return own(S, 'c4') || S.base;
  const k2 = weaponById(id)?.kind; return k2 === 'pistol' || k2 === 'taser' ? own(S, 'pistol') || S.base : S.base;   // (1.9.4: the Zeus as a pistol, as cs2-agents draws it)
}
// The item a body is drawn holding: its weapon, but the knife is the one the player chose (game.arena.knives, as the
// dress draws it: weapon-models.js knifeFor) or the side's own (CS2's T knife on a T).
export function heldId(weapon, knife = null, side = 'ct') {
  if (weapon !== 'knife') return weapon || null;
  if (knife && knife !== 'knife' && KNIFE_ID.test(String(knife)) && T && Object.hasOwn(T[side === 't' ? 't' : 'ct'].ids, knife)) return String(knife);
  return side === 't' ? 'knife-t' : 'knife';
}
// The side a body is drawn as (gd-soldiers.js sideOf, copied for the same reason; the test checks it): its team, or in
// deathmatch a stable pick by name — so host and guest pick the same agent's capsules.
const hashName = s => { let h = 7; for (const c of String(s || '')) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
export const bodySide = (name, team) => team === 't' || team === 'ct' ? team : hashName(String(name || '').trim().toLowerCase()) % 2 ? 'ct' : 't';
// The body a player is drawn as, for rayHit — ONE rule for the host (combat-logic traceShot) and every page (lab.js
// shootTargets): out.side (its team, game.combat.d.teams, else the deathmatch pick), out.held (the item in hand, the
// chosen knife: game.arena.knives) and out.pitch (the look the chest is bent by). weapon / pitch: the pose's — the host's
// rewound to the moment the shooter saw, a page's as it draws the body then (multiplayer.js). → out (no allocation).
export function bodyFor(game, name, weapon, pitch, out) {
  const k = String(name || 'Engineer').trim().toLowerCase().slice(0, 40) || 'engineer';   // (combat-logic / arena-defuse key)
  out.side = bodySide(name, game?.combat?.d?.teams?.[k] || null); out.held = heldId(weapon, game?.arena?.knives?.[k] || null, out.side); out.pitch = Number.isFinite(pitch) ? pitch : 0;
  return out;
}

// The pitch's turns. For a turn th (a third of the pitch) about unit u through the pivots P1..P3 (spine_1..3), level L's
// capsules move by Rot_P1 ∘ … ∘ Rot_PL — all about one axis, so (A, b) = (R^L, Σ): x' = A x + b. Written into M (48
// numbers: 4 levels × [A row-major 9, b 3]; level 0 the identity).
const RM = new Float64Array(9), TH = new Float64Array(1);   // (TH[0]: the turn — passed in a typed array, not as an argument: a double argument to a call V8 does not inline is boxed)
function levels(P, M) {
  const th = TH[0], ux = P.u[0], uy = P.u[1], uz = P.u[2], c = Math.cos(th), s = Math.sin(th), k = 1 - c;
  RM[0] = c + ux * ux * k; RM[1] = ux * uy * k - uz * s; RM[2] = ux * uz * k + uy * s;
  RM[3] = uy * ux * k + uz * s; RM[4] = c + uy * uy * k; RM[5] = uy * uz * k - ux * s;
  RM[6] = uz * ux * k - uy * s; RM[7] = uz * uy * k + ux * s; RM[8] = c + uz * uz * k;
  for (let L = 0; L < 4; L++) { const o = L * 12;
    // start from the identity, then for j = L … 1: (A, b) ← (R·A, R·(b − Pj) + Pj)
    for (let e = 0; e < 12; e++) M[o + e] = e === 0 || e === 4 || e === 8 ? 1 : 0;
    for (let j = L; j >= 1; j--) { const px = P.piv[(j - 1) * 3], py = P.piv[(j - 1) * 3 + 1], pz = P.piv[(j - 1) * 3 + 2];
      for (let col = 0; col < 3; col++) { const a0 = M[o + col], a1 = M[o + 3 + col], a2 = M[o + 6 + col]; M[o + col] = RM[0] * a0 + RM[1] * a1 + RM[2] * a2; M[o + 3 + col] = RM[3] * a0 + RM[4] * a1 + RM[5] * a2; M[o + 6 + col] = RM[6] * a0 + RM[7] * a1 + RM[8] * a2; }
      const b0 = M[o + 9] - px, b1 = M[o + 10] - py, b2 = M[o + 11] - pz;
      M[o + 9] = RM[0] * b0 + RM[1] * b1 + RM[2] * b2 + px; M[o + 10] = RM[3] * b0 + RM[4] * b1 + RM[5] * b2 + py; M[o + 11] = RM[6] * b0 + RM[7] * b1 + RM[8] * b2 + pz; } }
}
const thOf = pitch => Number.isFinite(pitch) ? Math.max(-PITCH_MAX, Math.min(PITCH_MAX, pitch)) / 3 : 0;
// One posed set ({ caps: [[ax, ay, az, bx, by, bz, r, group] …] HU, piv: [spine_1, _2, _3 xyz] HU, axis }) and the
// capsules' levels → game units, with its bounding cylinder over every pitch (sampled; a margin for the arcs between).
const LV = new Float64Array(48);
function packPose(e, lvl) {
  const list = e?.caps; if (!Array.isArray(list) || !list.length || list.length > 64 || lvl.length !== list.length) return null;
  if (!Array.isArray(e.piv) || e.piv.length !== 9 || !e.piv.every(Number.isFinite) || !Array.isArray(e.axis) || e.axis.length !== 3 || !e.axis.every(Number.isFinite)) return null;
  const ul = Math.hypot(...e.axis); if (Math.abs(ul - 1) > 1e-3) return null;
  const caps = new Float64Array(list.length * STRIDE), P = { caps, n: list.length, lvl, piv: Float64Array.from(e.piv, v => v * HU), u: Float64Array.from(e.axis, v => v / ul), R: 0, top: 0, low: Infinity };
  for (let i = 0; i < list.length; i++) { const c = list[i]; if (!Array.isArray(c) || c.length !== 8 || !c.every(Number.isFinite)) return null; const g = c[7] | 0;
    if (!(c[6] > 0 && c[6] < 30) || g < 0 || g > 8 || g !== c[7]) return null;
    for (let k = 0; k < 7; k++) caps[i * STRIDE + k] = c[k] * HU; caps[i * STRIDE + 7] = g; }
  for (let s = -24; s <= 24; s++) { TH[0] = PITCH_MAX / 3 * s / 24; levels(P, LV);
    for (let i = 0; i < P.n; i++) { const M = lvl[i] * 12, r = caps[i * STRIDE + 6] + .5 * HU;   // (+0.5 HU: the arc between two samples)
      for (const o of [0, 3]) { const x = caps[i * STRIDE + o], y = caps[i * STRIDE + o + 1], z = caps[i * STRIDE + o + 2];
        const X = LV[M] * x + LV[M + 1] * y + LV[M + 2] * z + LV[M + 9], Y = LV[M + 3] * x + LV[M + 4] * y + LV[M + 5] * z + LV[M + 10], Z = LV[M + 6] * x + LV[M + 7] * y + LV[M + 8] * z + LV[M + 11];
        P.R = Math.max(P.R, Math.hypot(X, Z) + r); P.top = Math.max(P.top, Y + r); P.low = Math.min(P.low, Y - r); } } }
  return P;
}
// Install a hit box file (cs2-hitboxes-*.json, version 2: tools/import-cs2-sleeves.mjs) or remove it (null). → true when
// installed. sides.ct / sides.t: { lvl, poses: { key: { stand, crouch } }, ids: { item: key } } (each side's agent).
const LK = 38, NB = 9;   // (per sample: pelvis' place 3, spine_1's place 3, 8 rotations × 4 — tools/import-cs2-sleeves.mjs poseLoco)
function packLoco(J, lvl, n) {
  if (!J) return null; const P = J.P | 0, lo = J.lo; if (!(P >= 2 && P <= 64) || !Array.isArray(lo) || !lo.length || lo.length > n || !lo.every(i => Number.isInteger(i) && i >= 0 && i < n && lvl[i] === 0)) return null;
  if (!Array.isArray(J.parent) || J.parent.join() !== '-1,0,1,0,3,4,0,6,7' || !Array.isArray(J.rest) || J.rest.length !== NB || !J.rest.every(r => Array.isArray(r) && r.length === 3 && r.every(Number.isFinite))) return null;
  if (!Array.isArray(J.root) || J.root.length !== 12 || !J.root.every(Number.isFinite) || !Array.isArray(J.caps) || J.caps.length !== lo.length || !J.caps.every(c => Array.isArray(c) && c.length === 7 && c.every(Number.isFinite) && Number.isInteger(c[0]) && c[0] >= 0 && c[0] < NB && c[0] !== 2)) return null;
  const arr = (a, len) => Array.isArray(a) && a.length === len && a.every(Number.isFinite) ? Float64Array.from(a) : null;
  const out = { P, lo: Uint8Array.from(lo), rest: Float64Array.from(J.rest.flat()), root: Float64Array.from(J.root), cb: Uint8Array.from(J.caps, c => c[0]), ce: Float64Array.from(J.caps.flatMap(c => c.slice(1))), cls: Object.create(null) };
  for (const c of ['rifle', 'pistol', 'knife']) { const C = J.cls?.[c]; if (!C) return null; const o = { walk: arr(C.walk, 8 * P * LK), run: arr(C.run, 8 * P * LK), crouch: arr(C.crouch, 8 * P * LK), air: arr(C.air, LK), ladder: C.ladder == null ? null : arr(C.ladder, P * LK), jump: null, jd: 0, dip: C.dip == null ? null : arr(C.dip, LK) };   // (1.9.4 round 8: jump — CS2's jump clip at ACT_HZ to its end, jd its seconds; dip — the landing's knee dip legs: optional, a file without them takes the in-air pose from the take-off as before)
    if (Array.isArray(C.jump) && C.jump.length >= 2 * LK && C.jump.length % LK === 0 && C.jd > 0 && C.jd < 5) { o.jump = arr(C.jump, C.jump.length); o.jd = +C.jd; }
    if (!o.walk || !o.run || !o.crouch || !o.air || (C.ladder != null && !o.ladder)) return null; out.cls[c] = o; }
  return out;
}
// (1.9.2 ITEM 14) The legs' bones for a blend of samples (as three.js' mixer blends the clips: each rotation slerped onto
// the running total by its share of the weight so far, places averaged), then walked down from the root (turned by the
// legs' yaw) → the level-0 capsules' end points and spine_1's place, game units in the body's frame. Allocation-free.
const DA = new Float64Array(4), GAV = new Float64Array(3), WL = new Float64Array(1), BQ = new Float64Array(NB * 4), BP = new Float64Array(6), BM = new Float64Array(NB * 12), SQ = new Float64Array(4), BWS = new Float64Array(1);   // (round 9: the blend's total weight in a typed slot — a double kept in a module's let is a new heap number each store, 16 bytes)
function blendStart() { BWS[0] = 0; BP.fill(0); }
function slerpInto(o) {   // BQ[o..o+3] ← slerp(BQ[o..], (x,y,z,w) = SQ, t = DA[3]) (round 9: typed slots, not arguments — the doubles a caller passes to a call V8 does not inline are boxed, 16 bytes each) — normalised lerp (the clips' rotations blended are close: within 0.1 HU of slerp at the feet, measured)
  let x = SQ[0], y = SQ[1], z = SQ[2], w = SQ[3]; const t = DA[3];
  let ax = BQ[o], ay = BQ[o + 1], az = BQ[o + 2], aw = BQ[o + 3]; const c = ax * x + ay * y + az * z + aw * w; if (c < 0) { x = -x; y = -y; z = -z; w = -w; }
  const k0 = 1 - t, k1 = t;
  ax = ax * k0 + x * k1; ay = ay * k0 + y * k1; az = az * k0 + z * k1; aw = aw * k0 + w * k1; const l = Math.sqrt(ax * ax + ay * ay + az * az + aw * aw) || 1; BQ[o] = ax / l; BQ[o + 1] = ay / l; BQ[o + 2] = az / l; BQ[o + 3] = aw / l;
}
// one sample — or two neighbouring phases of one clip (k0, k1 at t: the clip's own interpolation) — onto the blend with weight w
function blendAdd(a, o0, o1) {   // (round 9: t = DA[0], w = DA[1] — typed slots: a double computed and passed to a call V8 does not inline is boxed)
  const t = DA[0], w = DA[1]; if (!(w > 1e-9)) return; BWS[0] += w; const f = w / BWS[0];
  for (let j = 0; j < 6; j++) BP[j] += (a[o0 + j] + (a[o1 + j] - a[o0 + j]) * t) * w;
  for (let b = 0, q = 6; b < NB; b++) { if (b === 2) continue; const o = b * 4; let x = a[o0 + q], y = a[o0 + q + 1], z = a[o0 + q + 2], ww = a[o0 + q + 3];
    if (t > 0) { const sx = BQ[o], sy = BQ[o + 1], sz = BQ[o + 2], sw = BQ[o + 3]; BQ[o] = x; BQ[o + 1] = y; BQ[o + 2] = z; BQ[o + 3] = ww; SQ[0] = a[o1 + q]; SQ[1] = a[o1 + q + 1]; SQ[2] = a[o1 + q + 2]; SQ[3] = a[o1 + q + 3]; DA[3] = t; slerpInto(o); x = BQ[o]; y = BQ[o + 1]; z = BQ[o + 2]; ww = BQ[o + 3]; BQ[o] = sx; BQ[o + 1] = sy; BQ[o + 2] = sz; BQ[o + 3] = sw; }
    if (f >= 1 - 1e-12) { BQ[o] = x; BQ[o + 1] = y; BQ[o + 2] = z; BQ[o + 3] = ww; } else { SQ[0] = x; SQ[1] = y; SQ[2] = z; SQ[3] = ww; DA[3] = f; slerpInto(o); } q += 4; }
}
function blendPhased(a, d, P) { const k = DA[2] * P, k0 = Math.floor(k) % P, k1 = (k0 + 1) % P; DA[0] = k - Math.floor(k); blendAdd(a, (d * P + k0) * LK, (d * P + k1) * LK); }   // (round 9: the phase in DA[2], the weight in DA[1] — set by the caller)
function walkBones(L) {   // (round 9: the legs' yaw in WL[0], a typed slot) BM[b] = the bone's frame in the body's (3 × 4), root turned by the legs' yaw about y
  const ly = WL[0], R = L.root, c = Math.cos(ly), s = Math.sin(ly), W = BWS[0] > 0 ? 1 / BWS[0] : 0;
  for (let b = 0; b < NB; b++) { const o = b * 12, p = L.parent[b] ?? -1;
    const px = b === 0 ? BP[0] * W : b === 2 ? BP[3] * W : L.rest[b * 3], py = b === 0 ? BP[1] * W : b === 2 ? BP[4] * W : L.rest[b * 3 + 1], pz = b === 0 ? BP[2] * W : b === 2 ? BP[5] * W : L.rest[b * 3 + 2];
    let x = 0, y = 0, z = 0, w = 1; if (b !== 2) { x = BQ[b * 4]; y = BQ[b * 4 + 1]; z = BQ[b * 4 + 2]; w = BQ[b * 4 + 3]; }
    const m00 = 1 - 2 * (y * y + z * z), m01 = 2 * (x * y - z * w), m02 = 2 * (x * z + y * w), m10 = 2 * (x * y + z * w), m11 = 1 - 2 * (x * x + z * z), m12 = 2 * (y * z - x * w), m20 = 2 * (x * z - y * w), m21 = 2 * (y * z + x * w), m22 = 1 - 2 * (x * x + y * y);
    let A0, A1, A2, A3, A4, A5, A6, A7, A8, A9, A10, A11;   // parent (row-major 3 × 4)
    if (p < 0) { A0 = c * R[0] + s * R[8]; A1 = c * R[1] + s * R[9]; A2 = c * R[2] + s * R[10]; A3 = c * R[3] + s * R[11]; A4 = R[4]; A5 = R[5]; A6 = R[6]; A7 = R[7]; A8 = -s * R[0] + c * R[8]; A9 = -s * R[1] + c * R[9]; A10 = -s * R[2] + c * R[10]; A11 = -s * R[3] + c * R[11]; }
    else { const q = p * 12; A0 = BM[q]; A1 = BM[q + 1]; A2 = BM[q + 2]; A3 = BM[q + 3]; A4 = BM[q + 4]; A5 = BM[q + 5]; A6 = BM[q + 6]; A7 = BM[q + 7]; A8 = BM[q + 8]; A9 = BM[q + 9]; A10 = BM[q + 10]; A11 = BM[q + 11]; }
    BM[o] = A0 * m00 + A1 * m10 + A2 * m20; BM[o + 1] = A0 * m01 + A1 * m11 + A2 * m21; BM[o + 2] = A0 * m02 + A1 * m12 + A2 * m22; BM[o + 3] = A0 * px + A1 * py + A2 * pz + A3;
    BM[o + 4] = A4 * m00 + A5 * m10 + A6 * m20; BM[o + 5] = A4 * m01 + A5 * m11 + A6 * m21; BM[o + 6] = A4 * m02 + A5 * m12 + A6 * m22; BM[o + 7] = A4 * px + A5 * py + A6 * pz + A7;
    BM[o + 8] = A8 * m00 + A9 * m10 + A10 * m20; BM[o + 9] = A8 * m01 + A9 * m11 + A10 * m21; BM[o + 10] = A8 * m02 + A9 * m12 + A10 * m22; BM[o + 11] = A8 * px + A9 * py + A10 * pz + A11; }
}
// How far a moving body's capsules can reach, for the bounding test before it is posed: the legs' bones from the root
// reach no farther than their chain's length (+ the capsule), any yaw; spine_1 — the hold above it — moves off any hold's
// still place by no more than the pelvis can, with the legs' yaw's swing.
function locoBounds(L, poses, caps) {
  const Rm = L.root, k = Math.hypot(Rm[0], Rm[4], Rm[8]); let pel = 0, pyLo = Infinity, pyHi = -Infinity, reach = 0, p1 = 0, dU = 0;
  for (const C of Object.values(L.cls)) for (const a of [C.walk, C.run, C.crouch, C.air, C.ladder, C.jump, C.dip]) if (a) for (let o = 0; o + LK <= a.length; o += LK) { pel = Math.max(pel, Math.hypot(a[o], a[o + 2])); pyLo = Math.min(pyLo, a[o + 1]); pyHi = Math.max(pyHi, a[o + 1]); }
  for (let j = 0; j < L.cb.length; j++) { let len = Math.max(Math.hypot(L.ce[j * 6], L.ce[j * 6 + 1], L.ce[j * 6 + 2]), Math.hypot(L.ce[j * 6 + 3], L.ce[j * 6 + 4], L.ce[j * 6 + 5])); for (let b = L.cb[j]; b > 0; b = L.parent[b]) len += Math.hypot(L.rest[b * 3], L.rest[b * 3 + 1], L.rest[b * 3 + 2]); reach = Math.max(reach, len * k + caps[L.lo[j] * STRIDE + 6] + .5 * HU); }
  const spineLen = (Math.hypot(L.rest[3], L.rest[4], L.rest[5]) + .2) * k;   // (spine_0 + spine_1 below it, with room)
  for (const ps of poses) for (const S of [ps.stand, ps.crouch]) { p1 = Math.max(p1, Math.hypot(S.piv[0], S.piv[2])); dU = Math.max(dU, Math.hypot(S.piv[0], S.piv[1] - pyLo * k, S.piv[2]) + pel * k + spineLen, Math.abs(S.piv[1] - pyHi * k) + pel * k + spineLen); }
  return { R: pel * k + reach, top: pyHi * k + reach, low: pyLo * k - reach, dU: Math.min(dU, 40 * HU) + 2 * Math.sin(LEG_MAX / 2) * p1 + .5 * HU };
}
// (1.9.4 AGENTS, version 3 files from 1.9.4 on) acts: { hz, up: the capsules above spine_1 (lvl > 0, in order), reload: { hold key: { st,
// cr: { n, d } } }, plant: { n, d } } — HU in the file. A reload sample: per `up` capsule its two end points less spine_1's
// place, then spine_2's and spine_3's less spine_1's (6); a plant sample: every capsule's end points and the three
// pivots, in the body's frame. → game units, with each set's bound (rr) and the plant's cylinder; null if malformed.
function packActs(J, lvl, S) {
  if (!J || !(J.hz > 0 && J.hz <= 120) || !Array.isArray(J.up) || typeof J.reload !== 'object' || !J.reload) return null; const n = lvl.length, up = [];
  for (let i = 0; i < n; i++) if (lvl[i] > 0) up.push(i); if (J.up.join() !== up.join()) return null;
  const st = S.poses.ak.stand, W = up.length * 6 + 6, out = { hz: +J.hz, up: Uint8Array.from(up), reload: Object.create(null), rb: 0, plant: null };
  const set = e => { if (!e || !(Number.isInteger(e.n) && e.n >= 2 && e.n <= 1200) || !Array.isArray(e.d) || e.d.length !== e.n * W || !e.d.every(Number.isFinite)) return null; const d = Float64Array.from(e.d, v => v * HU); let rr = 0, pv = 0;
    for (let k = 0; k < e.n; k++) { for (let j = 0; j < up.length; j++) { const o = k * W + j * 6, r = st.caps[up[j] * STRIDE + 6]; rr = Math.max(rr, Math.hypot(d[o], d[o + 1], d[o + 2]) + r, Math.hypot(d[o + 3], d[o + 4], d[o + 5]) + r); }
      const q = k * W + up.length * 6; pv = Math.max(pv, Math.hypot(d[q], d[q + 1], d[q + 2]), Math.hypot(d[q + 3], d[q + 4], d[q + 5])); }
    return { n: e.n, d, rr: rr + 2 * pv + .5 * HU }; };   // (a point within rr of spine_1 stays within rr + 2 × the farthest pivot's distance as the pitch turns it about that pivot)
  for (const [k, e] of Object.entries(J.reload)) { if (!S.poses[k]) return null; const a = set(e?.st), b = set(e?.cr); if (!a || !b) return null; out.reload[k] = { st: a, cr: b }; out.rb = Math.max(out.rb, a.rr, b.rr); }
  // a whole-body set (the plant, the defuse's): every capsule's end points and the three pivots per sample, body frame. Its
  // bounds: as sampled; bent (the defuse: the look's pitch bends it as the hold's) — every point within its distance from
  // spine_1 plus twice the farther other pivot's (each of the three turns keeps a point's distance to its own pivot).
  const fullSet = (e, bent) => { const Wp = n * 6 + 9; if (!e || !(Number.isInteger(e.n) && e.n >= 2 && e.n <= 1200) || !Array.isArray(e.d) || e.d.length !== e.n * Wp || !e.d.every(Number.isFinite)) return null;
    const d = Float64Array.from(e.d, v => v * HU); let R = 0, top = -Infinity, low = Infinity;
    for (let k = 0; k < e.n; k++) { const q0 = k * Wp + n * 6, px = d[q0], py = d[q0 + 1], pz = d[q0 + 2], pv = bent ? 2 * Math.max(Math.hypot(d[q0 + 3] - px, d[q0 + 4] - py, d[q0 + 5] - pz), Math.hypot(d[q0 + 6] - px, d[q0 + 7] - py, d[q0 + 8] - pz)) : 0;
      for (let i = 0; i < n; i++) { const r = S.poses.ak.crouch.caps[i * STRIDE + 6] + .5 * HU; for (let q = 0; q < 6; q += 3) { const o = k * Wp + i * 6 + q;
        if (bent && lvl[i] > 0) { const L = Math.hypot(d[o] - px, d[o + 1] - py, d[o + 2] - pz) + pv + r; R = Math.max(R, Math.hypot(px, pz) + L); top = Math.max(top, py + L); low = Math.min(low, py - L); }
        else { R = Math.max(R, Math.hypot(d[o], d[o + 2]) + r); top = Math.max(top, d[o + 1] + r); low = Math.min(low, d[o + 1] - r); } } } }
    return { n: e.n, d, R, top, low }; };
  if (J.plant != null) { out.plant = fullSet(J.plant, false); if (!out.plant) return null;
    // (round 5) its clip's seconds (D; files before it: one sample past the last — the importer samples until the clip is
    // gone, so the clip ends within that last step; CS2's is 99 frames at 30 a second, 3.3 s, stored as a float: 3.29999995)
    // and the hold it was sampled over: the bomb's, crouched (CS2's forced duck)
    out.plant.D = J.plant.D > (J.plant.n - 1) / out.hz && J.plant.D <= J.plant.n / out.hz + 1e-6 ? +J.plant.D : J.plant.n / out.hz - 1e-6; out.plant.hold = S.poses[S.ids.c4 || S.base].crouch; }
  // (1.9.4 round 2) upper: { sets: [{ st, cr }], draw: { item: set index }, shoot: { item: set index }, throw: set index,
  // td: the throw clip's seconds } — each a reload's kind of samples (the capsules above spine_1; the throw: CS2's
  // nade/throw, crouched nade/throw_crouch); defuse: { st, cr } — whole-body sets, each with e (the enter clip's seconds)
  // and l (one turn of the loop's): after e the loop's turn repeats.
  out.draw = null; out.shoot = null; out.defuse = null; out.throw = null; out.td = 0;
  if (J.upper != null) { const U = J.upper; if (typeof U !== 'object' || !Array.isArray(U.sets) || !U.draw || typeof U.draw !== 'object' || !U.shoot || typeof U.shoot !== 'object') return null; const sets = [];
    for (const e of U.sets) { const a = set(e?.st), b = set(e?.cr); if (!a || !b) return null; sets.push({ st: a, cr: b }); out.rb = Math.max(out.rb, a.rr, b.rr); }
    const map = M => { const o = Object.create(null); for (const [id, i] of Object.entries(M)) { if (!Number.isInteger(i) || !sets[i]) return null; o[id] = sets[i]; } return o; };
    out.draw = map(U.draw); out.shoot = map(U.shoot); if (!out.draw || !out.shoot) return null;
    if (U.throw != null) { if (!Number.isInteger(U.throw) || !sets[U.throw] || !(U.td > 0 && U.td < 5)) return null; out.throw = sets[U.throw]; out.td = +U.td; } }
  if (J.defuse != null) { const one = e => { const f = fullSet(e, true); if (!f || !(e.e > 0) || !(e.l > 0) || (e.e + e.l) * out.hz > e.n + 1) return null; f.e = +e.e; f.l = +e.l; return f; };
    const a = one(J.defuse.st), b = one(J.defuse.cr); if (!a || !b) return null; out.defuse = { st: a, cr: b }; }
  return out;
}
export function useHitboxes(json) {
  T = null; mP = null; if (!json || (json.version !== 2 && json.version !== 3) || !json.sides) return false;
  const next = {};
  for (const side of ['ct', 't']) { const J = json.sides[side]; if (!J || typeof J.poses !== 'object' || typeof J.ids !== 'object' || !Array.isArray(J.lvl)) return false;
    if (!J.lvl.every(v => v === 0 || v === 1 || v === 2 || v === 3)) return false; const lvl = Uint8Array.from(J.lvl);
    flinchSetup(lvl, json.raw?.[side]?.boxes);
    const S = { poses: Object.create(null), ids: Object.create(null), base: 'ak' };
    for (const [k, p] of Object.entries(J.poses)) { const st = packPose(p?.stand, lvl), cr = packPose(p?.crouch, lvl); if (!st || !cr) return false; for (const [P, e] of [[st, p.stand], [cr, p.crouch]]) P.lo = Array.isArray(e.lo) && e.lo.length === LK && e.lo.every(Number.isFinite) ? Float64Array.from(e.lo) : null; S.poses[k] = { stand: st, crouch: cr }; }
    for (const [id, k] of Object.entries(J.ids)) { if (!S.poses[k]) return false; S.ids[id] = k; }
    if (!S.poses.ak || S.ids.ak !== 'ak') return false;
    if (json.version === 3) { const L = packLoco(J.loco, lvl, S.poses.ak.stand.n); if (!L || !Object.values(S.poses).every(p => p.stand.lo && p.crouch.lo)) return false; L.parent = Int8Array.from(J.loco.parent); S.loco = L; S.lb = locoBounds(L, Object.values(S.poses), S.poses.ak.stand.caps); }
    if (J.acts != null) { if (!S.loco) return false; const A = packActs(J.acts, lvl, S); if (!A) return false; S.acts = A; }   // (1.9.4 AGENTS: reload and plant clips — an addition to version 3 that 1.9.3 and older read past, so a computer's one file serves both)
    next[side] = S; }
  next.meta = { from: String(json.from || ''), agents: json.agents || null, count: next.ct.poses.ak.stand.n, poses: Object.keys(next.ct.poses).length + Object.keys(next.t.poses).length, moving: !!next.ct.loco, acts: next.ct.acts ? { reload: Object.keys(next.ct.acts.reload).length, plant: !!next.t.acts?.plant, draw: next.ct.acts.draw ? Object.keys(next.ct.acts.draw).length : 0, throw: !!next.ct.acts.throw, shoot: next.ct.acts.shoot ? Object.keys(next.ct.acts.shoot).length : 0, defuse: !!next.ct.acts.defuse } : null };
  T = next; return true;
}
export const hitboxesOn = () => !!T;
export const hitboxInfo = () => T ? T.meta : null;
// The installed pose for an item (game units, the body's frame, at pitch 0) — for the tests and the overlay picture.
// null without a file.
export const hitboxPose = (item = 'ak', crouched = false, side = 'ct') => T ? T[side === 't' ? 't' : 'ct'].poses[holdOf(item, side)][crouched ? 'crouch' : 'stand'] : null;
// ── (1.9.4 AGENTS final) The hit flinch on the capsules ──
// A body hit in the last 0.3 s is drawn flinching (gd-flinch.js: CS2's head snap and chest jolt — pelvis, spine_0 … _3,
// neck_0 and head_0 each tipped about a horizontal world axis and twisted about up, parent before child, over the pose
// and the aim). Until 1.9.4's final round the capsules kept their pose: for ~0.15 s after a head shot the drawn head stood
// 3–4 HU from its capsule (radius 4.3 HU) — the follow-up shot at its far edge missed. Now the capsules take the same
// turns: fl (gd-flinch-pose.js flinchAt — the same numbers flinchOf gives the drawn bones; 15 doubles, world axes) turns
// seven groups in the drawn order — 0 pelvis and the legs, 1 spine_0, 2 spine_1, 3 spine_2, 4 spine_3 with the arms, 5 the
// neck, 6 the head — each about its bone's place: spine_1 … _3 the pose's own pivots (after the look's pitch), the others
// the point of their capsule's axis nearest the bone's origin (the file's raw boxes: its end points in the bone's frame —
// within 1.4 HU of the origin for the head, 0.4 for the neck; a file without them flinches spine_1 … _3 only). The ray is
// taken into each group's frame (x = Aᵀ(x' − b)), then into its level's as before. Allocation-free.
const FGL = new Uint8Array([0, 0, 1, 2, 3, 3, 3]), FSL = new Uint8Array([5, 4, 3, 2, 1, 0, 0]), FSH = new Float64Array([1, 1, 1, 1, 1, .4, .6]), FTK = new Float64Array([0, 0, 0, .5, .5, 0, 0]);   // (per group: its level; its slot of fl — gd-flinch FP, FS0, FS1, FS2, FS3, FH, FH; its share of it; its share of the twist: cs2-agents' flinchTurn calls)
const FA = new Float64Array(7 * 12), FRY = new Float64Array(7 * 6), FY = new Float64Array(2), FR = new Float64Array(9), FL_PAD = 3, FL_TW = 14;   // (FA: per group [A row-major 9, b 3]; FY: cos, sin of the body's yaw; FL_PAD: game units added to the bounds while flinching)
function flinchSetup(lvl, boxes) {
  const n = lvl.length, fg = new Int8Array(n), ts = new Float64Array(n), fp = new Int8Array(7).fill(-1), ok = Array.isArray(boxes) && boxes.length === n;
  for (let i = 0; i < n; i++) { const b = ok ? boxes[i] : null, nm = String(b?.bone || '').toLowerCase(), g = nm === 'head_0' ? 6 : nm === 'neck_0' ? 5 : lvl[i] === 3 ? 4 : lvl[i] === 2 ? 3 : lvl[i] === 1 ? 2 : nm === 'spine_0' ? 1 : 0; fg[i] = g;
    if ((g === 6 || g === 5 || g === 1 || nm === 'pelvis') && Array.isArray(b.a) && Array.isArray(b.b) && b.a.length === 3 && b.b.length === 3 && [...b.a, ...b.b].every(Number.isFinite)) { const dx = b.b[0] - b.a[0], dy = b.b[1] - b.a[1], dz = b.b[2] - b.a[2], dd = dx * dx + dy * dy + dz * dz;
      ts[i] = dd > 1e-9 ? Math.max(-1, Math.min(2, -(b.a[0] * dx + b.a[1] * dy + b.a[2] * dz) / dd)) : 0; fp[g] = i; } }
  lvl.fg = fg; lvl.ts = ts; lvl.fp = fp;
  // (final 2) What each capsule hangs on (arcIn): its bone's parent capsule by name, the hips' −1; ord: parents first.
  { const UPB = { head_0: 'neck_0', neck_0: 'spine_3', spine_3: 'spine_2', spine_2: 'spine_1', spine_1: 'spine_0', spine_0: 'pelvis', arm_upper_l: 'spine_3', arm_upper_r: 'spine_3', arm_lower_l: 'arm_upper_l', arm_lower_r: 'arm_upper_r', hand_l: 'arm_lower_l', hand_r: 'arm_lower_r', leg_upper_l: 'pelvis', leg_upper_r: 'pelvis', leg_lower_l: 'leg_upper_l', leg_lower_r: 'leg_upper_r', ankle_l: 'leg_lower_l', ankle_r: 'leg_lower_r' };
    const nm = i => String(boxes[i]?.bone || '').toLowerCase(), par = new Int8Array(n).fill(-1), ord = new Uint8Array(n), hip = fp[0];
    if (ok && hip >= 0 && n <= 64) { for (let i = 0; i < n; i++) { if (i === hip) continue; let u = UPB[nm(i)], p = -1; for (let h = 0; u && p < 0 && h < 8; h++) { for (let j = 0; j < n; j++) if (j !== i && nm(j) === u) { p = j; break; } if (p < 0) u = UPB[u]; } par[i] = p < 0 ? hip : p; }
      let m = 0; const done = new Uint8Array(n); for (let pass = 0; pass < n && m < n; pass++) for (let i = 0; i < n; i++) if (!done[i] && (par[i] < 0 || done[par[i]])) { done[i] = 1; ord[m++] = i; }
      if (m === n) { lvl.par = par; lvl.ord = ord; lvl.lag = Uint8Array.from(par, (_, i) => /^(spine_[123]|neck_0|head_0)$/.test(nm(i)) ? 1 : 0); } } }
}
function flAny(fl) { for (let i = 0; i < 12; i++) if (fl[i] !== 0) return true; return fl[FL_TW] !== 0; }
// FA ← each group's turn so far (the drawn order: the pelvis first, each child about its own place as its parents left it).
// S: the composed pose; bent: the look's pitch is on (LV holds its levels). FY: the yaw's cos / sin.
function flGroups(S, fl, bent) {
  const lvl = S.lvl, fp = lvl.fp, ts = lvl.ts, C = S.caps, c = FY[0], s = FY[1];
  for (let g = 0; g < 7; g++) { const o = g * 12, p = o - 12; let px = 0, py = 0, pz = 0, L = 0, has = true;
    if (g >= 2 && g <= 4) { const k = (g - 2) * 3; px = S.piv[k]; py = S.piv[k + 1]; pz = S.piv[k + 2]; L = g - 2; }
    else { const i = fp[g]; if (i < 0) has = false; else { const q = i * STRIDE, t = ts[i]; px = C[q] + (C[q + 3] - C[q]) * t; py = C[q + 1] + (C[q + 4] - C[q + 1]) * t; pz = C[q + 2] + (C[q + 5] - C[q + 2]) * t; L = lvl[i]; } }
    const sl = FSL[g] * 2, sh = FSH[g], wx = fl[sl] * sh, wz = fl[sl + 1] * sh, x = c * wx - s * wz, z = s * wx + c * wz, m = Math.sqrt(x * x + z * z), tw = fl[FL_TW] * FTK[g], tip = m > 1e-5, twOn = Math.abs(tw) > 1e-5;
    if (!has || (!tip && !twOn)) { if (g === 0) { for (let e = 0; e < 12; e++) FA[e] = e === 0 || e === 4 || e === 8 ? 1 : 0; } else for (let e = 0; e < 12; e++) FA[o + e] = FA[p + e]; continue; }
    if (bent && L > 0) { const N = L * 12, ax = px, ay = py, az = pz; px = LV[N] * ax + LV[N + 1] * ay + LV[N + 2] * az + LV[N + 9]; py = LV[N + 3] * ax + LV[N + 4] * ay + LV[N + 5] * az + LV[N + 10]; pz = LV[N + 6] * ax + LV[N + 7] * ay + LV[N + 8] * az + LV[N + 11]; }
    // R = tip (about (x, 0, z) / m by m) · twist (about up by tw)
    if (tip) { const ux = x / m, uz = z / m, c0 = Math.cos(m), s0 = Math.sin(m), k = 1 - c0; FR[0] = c0 + ux * ux * k; FR[1] = -uz * s0; FR[2] = ux * uz * k; FR[3] = uz * s0; FR[4] = c0; FR[5] = -ux * s0; FR[6] = uz * ux * k; FR[7] = ux * s0; FR[8] = c0 + uz * uz * k; }
    else { FR[0] = 1; FR[1] = 0; FR[2] = 0; FR[3] = 0; FR[4] = 1; FR[5] = 0; FR[6] = 0; FR[7] = 0; FR[8] = 1; }
    if (twOn) { const ct = Math.cos(tw), st = Math.sin(tw); for (let r = 0; r < 9; r += 3) { const a0 = FR[r], a2 = FR[r + 2]; FR[r] = a0 * ct - a2 * st; FR[r + 2] = a0 * st + a2 * ct; } }
    if (g === 0) { for (let e = 0; e < 9; e++) FA[e] = FR[e]; FA[9] = px - (FR[0] * px + FR[1] * py + FR[2] * pz); FA[10] = py - (FR[3] * px + FR[4] * py + FR[5] * pz); FA[11] = pz - (FR[6] * px + FR[7] * py + FR[8] * pz); continue; }
    // the bone's place as its parents left it, then (A, b) ← (R·A, R·(b − c) + c)
    const cx = FA[p] * px + FA[p + 1] * py + FA[p + 2] * pz + FA[p + 9], cy = FA[p + 3] * px + FA[p + 4] * py + FA[p + 5] * pz + FA[p + 10], cz = FA[p + 6] * px + FA[p + 7] * py + FA[p + 8] * pz + FA[p + 11];
    for (let col = 0; col < 3; col++) { const a0 = FA[p + col], a1 = FA[p + 3 + col], a2 = FA[p + 6 + col]; FA[o + col] = FR[0] * a0 + FR[1] * a1 + FR[2] * a2; FA[o + 3 + col] = FR[3] * a0 + FR[4] * a1 + FR[5] * a2; FA[o + 6 + col] = FR[6] * a0 + FR[7] * a1 + FR[8] * a2; }
    const b0 = FA[p + 9] - cx, b1 = FA[p + 10] - cy, b2 = FA[p + 11] - cz; FA[o + 9] = FR[0] * b0 + FR[1] * b1 + FR[2] * b2 + cx; FA[o + 10] = FR[3] * b0 + FR[4] * b1 + FR[5] * b2 + cy; FA[o + 11] = FR[6] * b0 + FR[7] * b1 + FR[8] * b2 + cz; }
}
// A capsule's end points as rayHit sees them at that pitch and flinch (fl: gd-flinch-pose flinchAt's buffer or null; yaw:
// the body's) → out[0..5]: the tests and the probe.
export function capsuleAtFl(P, i, pitch, fl, yaw, out) {
  const th = thOf(pitch), bent = !P.np && Math.abs(th) > 1e-6; if (bent) capsuleAt(P, i, pitch, out); else for (let e = 0; e < 6; e++) out[e] = P.caps[i * STRIDE + e];
  if (!fl || !P.lvl.fg || !flAny(fl)) return out; FY[0] = Math.cos(+yaw || 0); FY[1] = Math.sin(+yaw || 0); if (bent) { TH[0] = th; levels(P, LV); } flGroups(P, fl, bent);
  const M = P.lvl.fg[i] * 12; for (let o = 0; o <= 3; o += 3) { const x = out[o], y = out[o + 1], z = out[o + 2]; out[o] = FA[M] * x + FA[M + 1] * y + FA[M + 2] * z + FA[M + 9]; out[o + 1] = FA[M + 3] * x + FA[M + 4] * y + FA[M + 5] * z + FA[M + 10]; out[o + 2] = FA[M + 6] * x + FA[M + 7] * y + FA[M + 8] * z + FA[M + 11]; }
  return out;
}
// A capsule's end points as rayHit sees them at that pitch (game units, the body's frame) → out[0..5]: the overlay
// picture and the tests.
export function capsuleAt(P, i, pitch, out) {
  TH[0] = thOf(pitch); levels(P, LV); const M = P.lvl[i] * 12, C = P.caps;
  for (let o = 0; o <= 3; o += 3) { const x = C[i * STRIDE + o], y = C[i * STRIDE + o + 1], z = C[i * STRIDE + o + 2];
    out[o] = LV[M] * x + LV[M + 1] * y + LV[M + 2] * z + LV[M + 9]; out[o + 1] = LV[M + 3] * x + LV[M + 4] * y + LV[M + 5] * z + LV[M + 10]; out[o + 2] = LV[M + 6] * x + LV[M + 7] * y + LV[M + 8] * z + LV[M + 11]; }
  return out;
}


// (1.9.2 ITEM 14) The moving body's capsules (game units, the body's frame, before the pitch): the legs' bones blended for
// the animation state `an` (gd-agent-anim.js animOf) as cs2-agents' mixer blends its clips — the still hold's own legs by
// (1 − moving), the gait's two nearest directions at the cycle's phase by moving (walk ↔ run by speed; crouched the
// crouch walk), in the air the in-air pose, on a ladder the climb — walked down from the root turned by the legs' yaw;
// the level-0 capsules hung on those bones, everything under spine_1 (the item's hold) carried with spine_1's place.
// → AP (shared scratch: one posed body at a time), or S itself when nothing moves. yaw: the body's (the look's).
// Allocation-free in its own code (no objects, views or arrays made; round 5 measure with CS2's own file, gd-hitboxes alone in
// a fresh Node 20 / 22: 0 bytes a ray still or part way down; 8–13 bytes a ray mid-reload, planting or walking part way down —
// doubles V8 boxes where it does not inline; per shot, never per frame).
const mkPose = () => ({ caps: new Float64Array(64 * STRIDE), n: 0, lvl: null, piv: new Float64Array(9), u: null, R: 0, top: 0, low: 0, np: false }), GO = { sp: 0, i0: 0, i1: 1, f: 0, moving: 0, run: 0 };
const PA = mkPose(), PB = mkPose(), PF = mkPose();   // (scratch: the standing and the crouched pose of one body, and the pose rayHit tests — one body at a time)
function copyPose(S, O) { const n = S.n, a = S.caps, c = O.caps; if (a.length <= c.length) c.set(a); else for (let i = 0; i < n * STRIDE; i++) c[i] = a[i];   /* (round 5: the whole filed set at once — a filed set is n capsules long; subarray made a new view per call: ~24–39 B a ray at a still pose part way down) */ O.n = n; O.lvl = S.lvl; O.u = S.u; O.piv.set(S.piv); O.R = S.R; O.top = S.top; O.low = S.low; O.np = false; return O; }
// → O: the still hold S as it moves (an), or S itself copied when nothing moves.
function animPoseNow(Sd, S, held, an, crouched, yaw, O) {
  const L = Sd.loco; if (!L || !an || !an.on || !S.lo) return copyPose(S, O);
  const C = L.cls[locoClassOf(held || 'ak', weaponById(held)?.kind === 'pistol' || weaponById(held)?.kind === 'taser')] || L.cls.rifle, P = L.P, gp = Number.isFinite(an.gp) ? an.gp - Math.floor(an.gp) : 0, ly = Number.isFinite(an.ly) ? Math.max(-LEG_MAX, Math.min(LEG_MAX, an.ly)) : 0;
  blendStart(); DA[2] = gp; let m = 0;
  if (STILL) m = 0;   // (final: under a plant / defuse fading in — the legs stand, as drawn: cs2-agents `whole`)
  else if (an.lad && C.ladder) { DA[1] = 1; blendPhased(C.ladder, 0, P); m = 1; }
  else { airWeights(an, AWH); const air = crouched ? 0 : (C.jump || C.dip || an.ja !== undefined ? AWH.aw : an.air ? 1 : 0), dip = crouched || !C.dip ? 0 : AWH.dip, g = (1 - air) * (1 - dip);   // (1.9.4 round 8: as the drawn body — the ground legs by (1 − air)(1 − dip), the jump clip / in-air pose by air, the knee dip by dip: gd-agent-anim airWeights; crouched in the air: the crouch legs, as drawn. A file without the jump samples and no stamps: the in-air pose at once, as before)
    if (dip > 0) { DA[0] = 0; DA[1] = dip; blendAdd(C.dip, 0, 0); }   // (the mixer's order: the crouch idle (dip) first, the gait, the jump / in-air pose, the hold's still legs last)
    let mg = 0; if (g > 0) { GAV[0] = +an.vx || 0; GAV[1] = +an.vz || 0; GAV[2] = (YWS[0] < 1e8 ? YWS[0] : +yaw || 0) + ly; gaitOfA(GAV, GO);   /* (final: the gait of the facing the limbs were drawn for) */ mg = GO.moving;
      if (mg > 0) { const lo0 = GO.i0 < GO.i1 ? GO.i0 : GO.i1, hi0 = GO.i0 < GO.i1 ? GO.i1 : GO.i0, wLo = (lo0 === GO.i0 ? 1 - GO.f : GO.f) * g, wHi = g * mg - wLo * mg;   // (the mixer's own order: the lower direction's clip first)
        if (crouched) { DA[1] = mg * wLo; blendPhased(C.crouch, lo0, P); DA[1] = wHi; blendPhased(C.crouch, hi0, P); }
        else { DA[1] = mg * wLo * (1 - GO.run); blendPhased(C.walk, lo0, P); DA[1] = wHi * (1 - GO.run); blendPhased(C.walk, hi0, P); DA[1] = mg * wLo * GO.run; blendPhased(C.run, lo0, P); DA[1] = wHi * GO.run; blendPhased(C.run, hi0, P); } }
      }
    m = 1 - g * (1 - mg);   // (the hold's still legs: g · (1 − moving), as drawn — the weights not summing to 1 on landing (air · dip): normalized alike)
    if (air > 0) { const J = C.jump; if (J && AWH.jt < C.jd) { const nJ = J.length / LK, k = Math.min(nJ - 1, AWH.jt * JUMP_HZ), k0 = Math.floor(k), k1 = Math.min(nJ - 1, k0 + 1); DA[0] = k - k0; DA[1] = air; blendAdd(J, k0 * LK, k1 * LK); } else { DA[0] = 0; DA[1] = air; blendAdd(C.air, 0, 0); } } }
  if (!(m > 0) && !ly) return copyPose(S, O);
  if (m < 1) { DA[0] = 0; DA[1] = 1 - m; blendAdd(S.lo, 0, 0); }
  WL[0] = ly; walkBones(L);
  const n = S.n, AC = O.caps, SC = S.caps; for (let i = 0; i < n * STRIDE; i++) AC[i] = SC[i];   /* (round 9: not AC.set(subarray) — subarray makes a new view, ~100 bytes a pose) */ O.n = n; O.lvl = S.lvl; O.u = S.u; O.piv.set(S.piv); O.np = false;
  for (let j = 0; j < L.cb.length; j++) { const o = L.lo[j] * STRIDE, M = L.cb[j] * 12;
    for (let e = 0; e <= 3; e += 3) { const x = L.ce[j * 6 + e], y = L.ce[j * 6 + e + 1], z = L.ce[j * 6 + e + 2]; AC[o + e] = BM[M] * x + BM[M + 1] * y + BM[M + 2] * z + BM[M + 3]; AC[o + e + 1] = BM[M + 4] * x + BM[M + 5] * y + BM[M + 6] * z + BM[M + 7]; AC[o + e + 2] = BM[M + 8] * x + BM[M + 9] * y + BM[M + 10] * z + BM[M + 11]; } }
  const ux = BM[2 * 12 + 3] - S.piv[0], uy = BM[2 * 12 + 7] - S.piv[1], uz = BM[2 * 12 + 11] - S.piv[2];   // (spine_1 moved: the hold above it with it)
  for (let i = 0, o = 0; i < n; i++, o += STRIDE) if (S.lvl[i] > 0) { AC[o] += ux; AC[o + 1] += uy; AC[o + 2] += uz; AC[o + 3] += ux; AC[o + 4] += uy; AC[o + 5] += uz; }
  for (let k = 0; k < 9; k += 3) { O.piv[k] += ux; O.piv[k + 1] += uy; O.piv[k + 2] += uz; }
  // bounds: the hold's over every pitch moved with spine_1, and the legs as posed
  let R = S.R + Math.sqrt(ux * ux + uz * uz), top = S.top + Math.max(0, uy), low = S.low + Math.min(0, uy);
  for (let j = 0; j < L.cb.length; j++) { const o = L.lo[j] * STRIDE, r = AC[o + 6] + .5 * HU; for (let e = 0; e <= 3; e += 3) { R = Math.max(R, Math.sqrt(AC[o + e] * AC[o + e] + AC[o + e + 2] * AC[o + e + 2]) + r); top = Math.max(top, AC[o + e + 1] + r); low = Math.min(low, AC[o + e + 1] - r); } }
  O.R = R; O.top = top; O.low = low; return O;
}
// (1.9.4 AGENTS) A reload's chest, arms and head at t seconds (the file's acts.reload, 1.9.4 — sampled from cs2-agents'
// own animator playing the item's reload clip, standing or crouched, each capsule above spine_1 as an offset from it,
// and spine_2 / spine_3's places for the pitch) laid on the pose O at its own spine_1 (which the legs carry). Linear
// between two samples (acts.hz: 20 a second, tools/import-cs2-sleeves.mjs ACT_HZ). Its bounds: a sphere round spine_1 holding every sample over every pitch (set.rr).
function upperAt(A, set, O) {
  const t = PT[0], k = Math.min(set.n - 1, Math.max(0, t * A.hz)), k0 = Math.floor(k), k1 = Math.min(set.n - 1, k0 + 1), f = k - k0, W = A.up.length * 6 + 6, a = set.d, o0 = k0 * W, o1 = k1 * W;
  const sx = O.piv[0], sy = O.piv[1], sz = O.piv[2], C = O.caps;
  for (let j = 0; j < A.up.length; j++) { const o = A.up[j] * STRIDE, q = j * 6;
    for (let e = 0; e < 6; e++) C[o + e] = (e % 3 === 0 ? sx : e % 3 === 1 ? sy : sz) + a[o0 + q + e] + (a[o1 + q + e] - a[o0 + q + e]) * f; }
  for (let e = 0, q = A.up.length * 6; e < 6; e++) O.piv[3 + e] = (e % 3 === 0 ? sx : e % 3 === 1 ? sy : sz) + a[o0 + q + e] + (a[o1 + q + e] - a[o0 + q + e]) * f;
  O.R = Math.max(O.R, Math.sqrt(sx * sx + sz * sz) + set.rr); O.top = Math.max(O.top, sy + set.rr); O.low = Math.min(O.low, sy - set.rr); return O;
}
// (1.9.4 AGENTS) The planter (acts.plant: CS2's c4/plant_crouch clip moves the whole body — every capsule and the spine
// in the body's frame per sample); no aim pitch over it (cs2-agents bends the chest only under the gun's hold).
// (round 2) Also the defuser's (P: acts.defuse.st / .cr, np false: CS2's aim layers stay on over the defuse — the look's
// pitch bends its chest about its own pivots, as cs2-agents draws it; after the enter clip, its loop's turn repeats).
function plantAt(A, ref, O, P = A.plant, np = true) {   // (round 9: t in PLT[0] — a typed slot; a double computed and passed to a call V8 does not inline is boxed)
  let t = PLT[0];
  if (!np && t >= P.e) t = P.e + (t - P.e) % P.l;
  const k = Math.min(P.n - 1, Math.max(0, t * A.hz)), k0 = Math.floor(k), k1 = Math.min(P.n - 1, k0 + 1), f = k - k0, W = ref.n * 6 + 9, a = P.d, o0 = k0 * W, o1 = k1 * W, C = O.caps;
  O.n = ref.n; O.lvl = ref.lvl; O.u = ref.u; O.np = np;
  for (let i = 0; i < ref.n; i++) { const o = i * STRIDE; for (let e = 0; e < 6; e++) C[o + e] = a[o0 + i * 6 + e] + (a[o1 + i * 6 + e] - a[o0 + i * 6 + e]) * f; C[o + 6] = ref.caps[o + 6]; C[o + 7] = ref.caps[o + 7]; }
  for (let e = 0, q = ref.n * 6; e < 9; e++) O.piv[e] = a[o0 + q + e] + (a[o1 + q + e] - a[o0 + q + e]) * f;
  O.R = P.R; O.top = P.top; O.low = P.low; return O;
}
// (1.9.4 AGENTS) Part way down (dk 0..1): standing and crouched poses, each capsule end point and pivot between the two.
function blendInto(A, B, k, O) {
  const n = A.n, a = A.caps, b = B.caps, c = O.caps; O.n = n; O.lvl = A.lvl; O.u = A.u; O.np = false;
  for (let i = 0; i < n * STRIDE; i++) c[i] = (i % STRIDE) < 6 ? a[i] + (b[i] - a[i]) * k : a[i];
  for (let e = 0; e < 9; e++) O.piv[e] = A.piv[e] + (B.piv[e] - A.piv[e]) * k;
  O.R = Math.max(A.R, B.R); O.top = Math.max(A.top, B.top); O.low = Math.min(A.low, B.low); return O;
}
// (1.9.4 round 2) Which clip the body plays over its hold at this moment — as cs2-agents.js timedClips picks it: the
// plant (an.pl), else the reload (an.rl), else the newest of the draw (an.dr), the shot's kick (an.sh) and the throw
// (an.th: CS2's nade/throw from the grenade's release) — gd-agent-anim newestOf — else the defuse (an.df); each only
// within its samples (past them the clip has faded out). → PK: k 0 none,
// 1 plant, 2 upper body (set: the item's samples), 3 defuse (set: standing / crouched); t seconds into it.
const PK = { k: 0, set: null }, PT = new Float64Array(1), PLT = new Float64Array(1), FW = new Float64Array([1]); let STILL = false;   // (FW[0]: the weight of a plant / defuse let go of — 1 while it runs, 1 → 0 over LET_GO after its cancel; STILL: the legs standing under one fading in)   // (PT[0]: t — a typed slot, so a double written per ray boxes nothing)
const upFits = (A, set, t, dk) => !!set && t >= 0 && t <= ((dk <= 0 ? set.st.n : dk >= 1 ? set.cr.n : Math.max(set.st.n, set.cr.n)) - 1) / A.hz;
function pickAct(Sd, key, held, an, dk) {
  PK.k = 0; PT[0] = -1; PK.set = null; FW[0] = 1; const A = Sd.acts; if (!an || !A) return PK;
  if (an.pl >= 0 && A.plant && an.pl < A.plant.D) { PK.k = 1; PT[0] = an.pl; return PK; }
  if (!(an.pl >= 0) && an.pc >= 0 && an.pc < LET_GO && A.plant && an.pt >= 0 && an.pt < A.plant.D) { PK.k = 1; PT[0] = an.pt; FW[0] = 1 - an.pc / LET_GO; return PK; }   // (final: a plant let go of — its clip held where it stopped, fading out over LET_GO as the drawn body's: gd-agent-anim cancelT, cs2-agents timedClips)   // (round 5: to the clip's end — its fade out, plantOut)
  if (an.rl >= 0 && upFits(A, A.reload[key], an.rl, dk)) { PK.k = 2; PT[0] = an.rl; PK.set = A.reload[key]; return PK; }
  const df = an.df >= 0 && A.defuse ? an.df : -1, id = held || 'ak', th = beforeDefuse(an.th < A.td ? an.th : NaN, df), dr = beforeDefuse(an.dr, df), sh = beforeDefuse(an.sh, df), w = newestOf(dr, A.shoot?.[id] ? sh : NaN, th), set = w === 1 ? A.draw?.[id] : w === 2 ? A.shoot[id] : w === 3 ? A.throw : null, t = w === 1 ? dr : w === 2 ? sh : th;   // (round 6: a clip begun before the defuse gives way to it — gd-agent-anim beforeDefuse, as cs2-agents timedClips)   // (no shot clip with a grenade or the bomb in hand: no samples — the drawn agent plays none either)
  if (set && upFits(A, set, t, dk)) { PK.k = 2; PT[0] = t; PK.set = set; return PK; }
  if (an.df >= 0 && A.defuse) { PK.k = 3; PT[0] = an.df; PK.set = dk > .5 ? A.defuse.cr : A.defuse.st; }
  else if (an.dc >= 0 && an.dc < LET_GO && A.defuse && an.dt >= 0) { PK.k = 3; PT[0] = an.dt; PK.set = dk > .5 ? A.defuse.cr : A.defuse.st; FW[0] = 1 - an.dc / LET_GO; }   // (final: a defuse let go of, as the plant)
  return PK;
}
// The body's pose for a ray: its hold standing and / or crouched (dk), moving (an), and the clip over it (PK) → PF.
// Cached: every pellet of a shot (the host's and the shooter's) hits the same pose.
const HP = new Float64Array(3), MK = new Float64Array(12), YWS = new Float64Array([1e9]); let mP = null, mHeld = null, mSet = null; const PC = mkPose();   // (YWS[0]: the facing the limbs' gait was drawn for (an.yw) or 1e9: the body's own — a typed slot, set by rayHit / hitboxAnimPose: a double loaded and passed on as an argument is boxed)
function composed(Sd, P2, key, held, an, dk, yaw, mv) {
  const bits = an ? (an.air ? 1 : 0) + (an.lad ? 2 : 0) + (an.on ? 4 : 0) : 0, pk = PK.k, pt = PT[0], fw = FW[0];
  if (mP === P2 && mHeld === held && mSet === PK.set && MK[0] === (an ? an.gp : 0) && MK[1] === (an ? an.vx : 0) && MK[2] === (an ? an.vz : 0) && MK[3] === (an ? an.ly : 0) && MK[4] === bits && MK[5] === yaw && MK[6] === dk && MK[7] === pk && MK[8] === pt && MK[9] === (mv ? 1 : 0) && MK[10] === fw && MK[11] === YWS[0]) return PF;
  mP = P2; mHeld = held; mSet = PK.set; MK[0] = an ? an.gp : 0; MK[1] = an ? an.vx : 0; MK[2] = an ? an.vz : 0; MK[3] = an ? an.ly : 0; MK[4] = bits; MK[5] = yaw; MK[6] = dk; MK[7] = pk; MK[8] = pt; MK[9] = mv ? 1 : 0; MK[10] = fw; MK[11] = YWS[0];
  if (pk !== 1 && pk !== 3) return normalPose(Sd, P2, held, an, dk, yaw, mv, pk === 2 ? PK.set : null);
  if (fw >= 1) return wholeBody(Sd, P2, held, an, dk, yaw, mv, pk);
  // (final) Let go of (a plant / defuse cancelled): the drawn body is the clip, held where it stopped, at weight fw over the
  // pose it has now.
  if (pk === 1 && pt >= PLANT_IN) {   // The plant: the way out of the kneel is not a straight line (the mixer blends each bone's turn: the chest
    // and head swing 3–4 HU sideways of the chord between the two poses) — but the file has such a way out sampled: the clip's
    // own last 0.15 s, the same fade from the kneel to the bomb's crouched hold Hc. How far that sampled way S(w) leaves ITS
    // chord, at the same weight w, is added to this body's chord (1 − w) · now + w · clip(where it stopped):
    //   bend(w) = S(w) − (1 − w) · Hc − w · Ce − [the hips' share of the same: the clip itself rises in those 0.15 s]
    // (Ce: the clip where its own fade begins; the hips' place blends straight, so what they are off the chord by is the
    // clip's own movement, taken off every point.) Let go of while still fading in (its first 0.08 s): the chord, below.
    const Pl = Sd.acts.plant, D = Pl.D, hz = Sd.acts.hz, wt = fw, tc = pt > D - PLANT_OUT ? D - PLANT_OUT : pt, tl = (Pl.n - 1) / hz;
    let te = D - wt * PLANT_OUT; if (te > tl) te = tl; const ws = Math.max(1e-6, (D - te) / PLANT_OUT), sc = wt < ws ? wt / ws : 1;   // (past the last sample: its bend, scaled down with the weight)
    normalPose(Sd, P2, held, an, dk, yaw, mv, null); PLT[0] = tc; plantAt(Sd.acts, P2.crouch, PB, Pl, true);
    const n = PF.n, F = PF.caps, B = PB.caps, K = PC.caps, h = Pl.hold.caps, lvl = PF.lvl, ip = lvl.fp ? lvl.fp[0] : -1;
    for (let i = 0; i < n * STRIDE; i++) if (i % STRIDE < 6) F[i] += (B[i] - F[i]) * wt; for (let e = 0; e < 9; e++) PF.piv[e] += (PB.piv[e] - PF.piv[e]) * wt;   // the chord
    if (ip >= 0 && ws < 1) { PLT[0] = te; plantAt(Sd.acts, P2.crouch, PB, Pl, true); PLT[0] = D - PLANT_OUT; plantAt(Sd.acts, P2.crouch, PC, Pl, true); const q = ip * STRIDE;
      for (let d = 0; d < 3; d++) { const sp = (B[q + d] + B[q + 3 + d]) / 2, hp = (h[q + d] + h[q + 3 + d]) / 2, cp = (K[q + d] + K[q + 3 + d]) / 2; HP[d] = sp - (1 - ws) * hp - ws * cp; }
      for (let i = 0; i < n * STRIDE; i++) { const d = i % STRIDE; if (d < 6) F[i] += sc * (B[i] - (1 - ws) * h[i] - ws * K[i] - HP[d % 3]); }
      for (let e = 0; e < 9; e++) PF.piv[e] += sc * (PB.piv[e] - (1 - ws) * Pl.hold.piv[e] - ws * PC.piv[e] - HP[e % 3]); }
    PF.np = wt >= .5; boundsOf(PF, !PF.np); return PF; }
  // The defuse (its clip stands or crouches as the hold does — the two poses are close) and a plant still fading in: end point by end point, (1 − fw) · now + fw · the clip's pose.
  { wholeBody(Sd, P2, held, an, dk, yaw, mv, pk); const n = PF.n, F = PF.caps, K = PC.caps, np = PF.np; for (let i = 0; i < n * STRIDE; i++) K[i] = F[i]; for (let e = 0; e < 9; e++) PC.piv[e] = PF.piv[e];
    normalPose(Sd, P2, held, an, dk, yaw, mv, null);
    for (let i = 0; i < n * STRIDE; i++) if (i % STRIDE < 6) F[i] += (K[i] - F[i]) * fw; for (let e = 0; e < 9; e++) PF.piv[e] += (PC.piv[e] - PF.piv[e]) * fw;
    PF.np = np && fw >= .5; boundsOf(PF, !PF.np); return PF; }
}
// (final 2) A body fading into a whole-body clip (the plant, the defuse), as the mixer blends it: each bone's TURN goes
// from the body's to the clip's, so every part swings round the part it hangs on — moved straight (each end point between
// its two places) the head was up to 2.4 HU off the drawn head for the 2–3 frames of a plant begun standing.
// F: the body now (→ the result), B: the clip's first sample (the still hold it was sampled fading from), T: its sample
// now, k: 1 → 0 over the fade. Per capsule, in the order of the skeleton (lvl.ord, each after the one it hangs on —
// lvl.par): its centre's arm from its parent's centre in T, turned by k of the turn that takes that arm in B to the arm in
// F (and as much longer), hung on the parent's new centre; the hips' centre goes straight (the mixer blends a place
// straight); its two ends the same way about its own centre. k = 1: the body as it is; k = 0: the sample. No turn to take
// (a zero arm, arms in line): the straight difference. A file without bone names: every capsule end point straight.
// The chest and everything on it (spine_1 up: the aim levels 1–3) fade in later than the hips and legs: the drawn body's
// mixer has the hold on those bones twice (the hold and the hold's own standing legs clip, each 1 − w) against the clip's
// w, so they are w / (2 − w) of the way where the legs are w (cs2-agents update: measured on the drawn agent, every hold —
// 0.11 / 0.27 / 0.47 / 0.72 at w 0.21 / 0.42 / 0.63 / 0.83). In k = 1 − w: 2k / (1 + k). `late`: the plant — the defuse's
// clips fade in on the chest as on the legs (measured the same way: the head 0.39 HU off without it, 0.58 with).
const AV = new Float64Array(3), ACN = new Float64Array(64 * 3), ACB = new Float64Array(64 * 3), ACT = new Float64Array(64 * 3), ACR = new Float64Array(64 * 3);
function arcVec(nx, ny, nz, bx, by, bz, tx, ty, tz, k) {
  const lb = Math.sqrt(bx * bx + by * by + bz * bz), ln = Math.sqrt(nx * nx + ny * ny + nz * nz); let ax = by * nz - bz * ny, ay = bz * nx - bx * nz, az = bx * ny - by * nx; const sl = Math.sqrt(ax * ax + ay * ay + az * az);
  if (lb < 1e-6 || ln < 1e-6 || sl < 1e-9 * lb * ln) { AV[0] = tx + k * (nx - bx); AV[1] = ty + k * (ny - by); AV[2] = tz + k * (nz - bz); return; }
  ax /= sl; ay /= sl; az /= sl; const g = Math.atan2(sl, bx * nx + by * ny + bz * nz) * k, c = Math.cos(g), s = Math.sin(g), dt = (ax * tx + ay * ty + az * tz) * (1 - c), sc = 1 + k * (ln / lb - 1);
  AV[0] = sc * (tx * c + (ay * tz - az * ty) * s + ax * dt); AV[1] = sc * (ty * c + (az * tx - ax * tz) * s + ay * dt); AV[2] = sc * (tz * c + (ax * ty - ay * tx) * s + az * dt);
}
function arcIn(PFp, PBp, PTp, k0, late) {
  const F = PFp.caps, B = PBp.caps, T = PTp.caps, n = PFp.n, lvl = PFp.lvl, par = lvl.par, ord = lvl.ord, lag = lvl.lag, ip = lvl.fp ? lvl.fp[0] : -1, ku = late ? 2 * k0 / (1 + k0) : k0; let k = k0;
  if (ip < 0 || !par || n > 64) { for (let i = 0; i < n * STRIDE; i++) if (i % STRIDE < 6) F[i] = T[i] + k * (F[i] - B[i]); for (let e = 0; e < 9; e++) PFp.piv[e] = PTp.piv[e] + k * (PFp.piv[e] - PBp.piv[e]); return; }
  for (let i = 0; i < n; i++) { const o = i * STRIDE, q = i * 3; for (let d = 0; d < 3; d++) { ACN[q + d] = (F[o + d] + F[o + 3 + d]) / 2; ACB[q + d] = (B[o + d] + B[o + 3 + d]) / 2; ACT[q + d] = (T[o + d] + T[o + 3 + d]) / 2; } }
  for (let j = 0; j < n; j++) { const i = ord[j], q = i * 3, p = par[i] * 3; k = lag[i] ? ku : k0;
    if (par[i] < 0) for (let d = 0; d < 3; d++) ACR[q + d] = ACT[q + d] + k * (ACN[q + d] - ACB[q + d]);
    else { arcVec(ACN[q] - ACN[p], ACN[q + 1] - ACN[p + 1], ACN[q + 2] - ACN[p + 2], ACB[q] - ACB[p], ACB[q + 1] - ACB[p + 1], ACB[q + 2] - ACB[p + 2], ACT[q] - ACT[p], ACT[q + 1] - ACT[p + 1], ACT[q + 2] - ACT[p + 2], k); ACR[q] = ACR[p] + AV[0]; ACR[q + 1] = ACR[p + 1] + AV[1]; ACR[q + 2] = ACR[p + 2] + AV[2]; } }
  for (let i = 0; i < n; i++) { const o = i * STRIDE, q = i * 3; k = lag[i] ? ku : k0;
    arcVec(F[o] - ACN[q], F[o + 1] - ACN[q + 1], F[o + 2] - ACN[q + 2], B[o] - ACB[q], B[o + 1] - ACB[q + 1], B[o + 2] - ACB[q + 2], T[o] - ACT[q], T[o + 1] - ACT[q + 1], T[o + 2] - ACT[q + 2], k);
    for (let d = 0; d < 3; d++) { F[o + d] = ACR[q + d] + AV[d]; F[o + 3 + d] = ACR[q + d] - AV[d]; } }   // (the other end: the same arm, turned round — a capsule's two ends are opposite its centre)
  k = ku; { const q = ip * 3, f = PFp.piv, b = PBp.piv, t = PTp.piv; for (let e = 0; e < 9; e += 3) { arcVec(f[e] - ACN[q], f[e + 1] - ACN[q + 1], f[e + 2] - ACN[q + 2], b[e] - ACB[q], b[e + 1] - ACB[q + 1], b[e + 2] - ACB[q + 2], t[e] - ACT[q], t[e + 1] - ACT[q + 1], t[e + 2] - ACT[q + 2], k); f[e] = ACR[q] + AV[0]; f[e + 1] = ACR[q + 1] + AV[1]; f[e + 2] = ACR[q + 2] + AV[2]; } }
}
function wholeBody(Sd, P2, held, an, dk, yaw, mv, pk) {
  const pl = PT[0], ref = pk === 3 && dk <= .5 ? P2.stand : P2.crouch, W = pk === 1 ? Sd.acts.plant : PK.set, np = pk === 1;   // (a whole-body clip: the plant, the defuse — the same fade in)
  if (pk === 1 && pl > W.D - PLANT_OUT) return plantOut(Sd, P2, held, an, dk, yaw, mv);
  if (pl >= PLANT_IN) { PLT[0] = pl; return plantAt(Sd.acts, ref, PF, W, np); }
  {   // (its first 0.08 s: the clip fading in over whatever the body was doing — a bot plants as it arrives): the sample then (the fade from the still hold, as the mixer
    // blends it) plus what this body's pose differs from that still hold by, fading out — P = plant(t) + (1 − t / 0.08) · (now − plant(0))
    // (final: `now` with the legs standing — the drawn body's legs stand from the clip's first frame, cs2-agents `whole`: a plant begun on the run had the head up to 3.3 HU off for 2–3 frames)
    // (final 2) …that difference turned as the mixer turns each bone, not moved straight: arcIn.
    STILL = FW[0] >= 1; normalPose(Sd, P2, held, an, dk, yaw, mv, null); STILL = false; PLT[0] = 0; plantAt(Sd.acts, ref, PB, W, np); PLT[0] = pl; plantAt(Sd.acts, ref, PC, W, np); arcIn(PF, PB, PC, 1 - pl / PLANT_IN, np);
    PF.R = Math.max(PF.R + PB.R, PB.R); PF.top = Math.max(PF.top + Math.abs(PB.top), PB.top); PF.low = Math.min(PF.low - Math.abs(PB.low), PB.low); PF.np = np && pl >= PLANT_IN / 2; return PF; }
}
const PLANT_IN = .08, PLANT_OUT = .15;   // (cs2-agents: a clip played once fades in over 0.08 s, out over its last 0.15 s)
// (1.9.4 AGENTS round 5) The plant's last 0.15 s: the planter stands up. The drawn body is the clip at weight
// w = (D − t) / 0.15 over the hold it has now (H: the item now in hand, as far down as the body is now — after the plant
// CS2's forced duck ends and the body rises), D the clip's seconds; the samples are the same fade, but over the bomb's
// crouched hold (Hc: the importer's). So the clip C = Hc + (s − Hc) / w, and the body w·C + (1 − w)·H = (1 − w)·H + w·Hc +
// (s − Hc); past the last sample (tl, ≤ 1/hz before D) the clip as it was there, at the weight now: (w / w(tl))·(s(tl) − Hc).
// The hit boxes had the full plant pose to tl and then the hold at once: the head capsule 3 → 13.7 HU off the drawn head
// over the last 0.1 s, the moment the planter stands up and is shot at (verifier: Inferno, Ancient, live and in Node).
function plantOut(Sd, P2, held, an, dk, yaw, mv) {   // (round 9: t = PT[0], the pick's moment)
  const t = PT[0];
  const Pl = Sd.acts.plant, D = Pl.D, w = Math.max(0, (D - t) / PLANT_OUT), tl = (Pl.n - 1) / Sd.acts.hz, te = t < tl ? t : tl, k = w / Math.max(1e-6, (D - te) / PLANT_OUT), Hc = Pl.hold, h = Hc.caps;
  normalPose(Sd, P2, held, an, dk, yaw, mv, null); PLT[0] = te; plantAt(Sd.acts, P2.crouch, PB, Pl, true); const F = PF.caps, B = PB.caps, n = PF.n;
  for (let i = 0; i < n * STRIDE; i++) if (i % STRIDE < 6) F[i] = (1 - w) * F[i] + w * h[i] + k * (B[i] - h[i]);
  for (let e = 0; e < 9; e++) PF.piv[e] = (1 - w) * PF.piv[e] + w * Hc.piv[e] + k * (PB.piv[e] - Hc.piv[e]);
  PF.np = w >= .5; boundsOf(PF, !PF.np); return PF;   // (the look's pitch: let go of as the clip takes the body — cs2-agents fades it by the clip's weight; here at half way, as the fade in)
}
// The bounding cylinder of a composed pose: each capsule's reach in plan and height; bent (the look's pitch turns the levels
// above the hips about their pivots): a point above them within its distance from spine_1 plus twice the farther other
// pivot's, as fullSet bounds a bent set.
function boundsOf(O, bent) {
  const C = O.caps, P = O.piv, px = P[0], py = P[1], pz = P[2]; let R = 0, top = -Infinity, low = Infinity;
  const a2 = (P[3] - px) ** 2 + (P[4] - py) ** 2 + (P[5] - pz) ** 2, b2 = (P[6] - px) ** 2 + (P[7] - py) ** 2 + (P[8] - pz) ** 2, pv = bent ? 2 * Math.sqrt(a2 > b2 ? a2 : b2) : 0, pr = Math.sqrt(px * px + pz * pz);   // (sqrt, not hypot: hypot's doubles are boxed — ~2 bytes a ray)
  for (let i = 0, o = 0; i < O.n; i++, o += STRIDE) { const r = C[o + 6] + .5 * HU; for (let q = 0; q < 6; q += 3) { const x = C[o + q], y = C[o + q + 1], z = C[o + q + 2];
    if (bent && O.lvl[i] > 0) { const L = Math.sqrt((x - px) * (x - px) + (y - py) * (y - py) + (z - pz) * (z - pz)) + pv + r, rr = pr + L; if (rr > R) R = rr; if (py + L > top) top = py + L; if (py - L < low) low = py - L; }
    else { const rr = Math.sqrt(x * x + z * z) + r; if (rr > R) R = rr; if (y + r > top) top = y + r; if (y - r < low) low = y - r; } } }
  O.R = R; O.top = top; O.low = low;
}
function normalPose(Sd, P2, held, an, dk, yaw, mv, R) {   // (R: the upper body's samples — a reload's, a draw's, a shot's — PT[0] seconds into them (round 9: a typed slot, not an argument — a double computed and passed to a call V8 does not inline is boxed, 16 bytes))
  const A = dk < 1 ? (mv ? animPoseNow(Sd, P2.stand, held, an, false, yaw, PA) : copyPose(P2.stand, PA)) : null, B = dk > 0 ? (mv ? animPoseNow(Sd, P2.crouch, held, an, true, yaw, PB) : copyPose(P2.crouch, PB)) : null;
  if (R) { if (A) upperAt(Sd.acts, R.st, A); if (B) upperAt(Sd.acts, R.cr, B); }   // (standing: the standing reload's samples, crouched: the crouched one's; part way down, the two blended — within 2 HU of the drawn chest, whose clip and hold turn change at half way)   // (the drawn agent picks its crouched reload past half way down, as its clip: cs2-agents reloadClipOf)
  return A && B ? blendInto(A, B, dk, PF) : copyPose(A || B, PF);
}
// The posed capsules of a moving body (a copy: tests, the overlay picture) — null without a file.
export function hitboxAnimPose(item = 'ak', crouched = false, side = 'ct', an = null, yaw = 0) {
  if (!T) return null; const sd = side === 't' ? 't' : 'ct', Sd = T[sd], key = holdOf(item, sd), dk = duckArg(crouched), mv = !!(an && an.on && Sd.loco);
  pickAct(Sd, key, item, an, dk); mP = null; YWS[0] = an && Number.isFinite(an.yw) ? an.yw : 1e9; const A = composed(Sd, Sd.poses[key], key, item, an, dk, yaw, mv);
  return { caps: Float64Array.from(A.caps.subarray(0, A.n * STRIDE)), n: A.n, lvl: A.lvl, piv: Float64Array.from(A.piv), u: A.u, R: A.R, top: A.top, low: A.low, np: A.np };
}
export const hitboxesMove = () => !!T?.ct?.loco;
// THE hit test for a body (host and shooter alike). Ray: origin o, unit direction d (world, game units). The body: feet
// at (fx, fy, fz), facing yaw (the pose's: forward is (−sin yaw, −cos yaw)), crouched or not, holding `held` (an item id:
// heldId; null: a rifle's pose), drawn as `side`'s agent (bodySide), looking `pitch` up (+) or down (−). pad: extra
// radius (the host's tolerance). → the distance to the first capsule hit or −1; out.zone = its damage zone, out.group =
// CS2's hit group, out.box = the capsule's index in the set. Without an installed file, rayBody (the built-in shape;
// out.group 0). an: the body's animation state (gd-agent-anim.js animOf; null or an.on false: the still hold).
const RY = new Float64Array(24);   // the ray in each level's frame: 4 × [o, d]
// (1.9.4 AGENTS) crouched: how far down (0 standing … 1 ducked: gd-agent-anim duckOf — between, the two poses blended)
// or the old true / false. an.rl: seconds into a reload, an.pl: into a plant, an.dr: a draw, an.sh: a shot's kick, an.df: a
// defuse (NaN / absent: none) — pickAct.
const duckArg = c => typeof c === 'number' ? (c > 0 ? (c < 1 ? c : 1) : 0) : c ? 1 : 0;
export function rayHit(ox, oy, oz, dx, dy, dz, fx, fy, fz, yaw = 0, crouched = false, pad = 0, out = null, held = null, side = 'ct', pitch = 0, an = null) {
  const dk = duckArg(crouched);
  if (!T) { const t = rayBody(ox, oy, oz, dx, dy, dz, fx, fy, fz, dk >= .5, pad, out); if (out) { out.group = 0; out.box = -1; } return t; }
  const sd = side === 't' ? 't' : 'ct', Sd = T[sd], key = holdOf(held, sd), P2 = Sd.poses[key], mv = !!(an && an.on && Sd.loco), pk = pickAct(Sd, key, held, an, dk).k, c = Math.cos(Number.isFinite(yaw) ? yaw : 0), s = Math.sin(Number.isFinite(yaw) ? yaw : 0);
  // into the body's frame: local = R(−yaw) · (world − feet)
  const wx = ox - fx, wy = oy - fy, wz = oz - fz, lx = c * wx - s * wz, ly = wy, lz = s * wx + c * wz, ldx = c * dx - s * dz, ldy = dy, ldz = s * dx + c * dz;
  // bounding cylinder (axis y, radius S.R + pad, from S.low to S.top, over every pitch): the nearest approach in plan, then the heights
  // (a moving body: wide enough for any pose it can take — locoBounds — before it is posed; part way down: both poses'; a
  // reload: its sphere round spine_1 (acts.rb); a plant: its own)
  const LBd = mv ? Sd.lb : null; let R0 = 0, top0 = -Infinity, low0 = Infinity;
  if (pk === 1 || pk === 3) { const W = pk === 1 ? Sd.acts.plant : PK.set; R0 = W.R; top0 = W.top; low0 = W.low; }   // (a defuse: its own, over every pitch)
  YWS[0] = an && Number.isFinite(an.yw) ? an.yw : 1e9;   // (final: the facing the legs' gait was drawn for — the moment the body was last animated, multiplayer.js anD.yw / lag-comp.js rewound: a body turning on a frame its limbs are not animated keeps the gait of the facing before)
  if ((pk === 1 && PT[0] > Sd.acts.plant.D - PLANT_OUT) || FW[0] < 1) { const S1 = composed(Sd, P2, key, held, an, dk, yaw, mv); R0 = S1.R; top0 = S1.top; low0 = S1.low; }   // (round 5: standing up from the plant — posed first, its own bounds over its pitch: plantOut)
  if (pk === 0 || pk === 2 || PT[0] < PLANT_IN) for (let q = 0; q < 2; q++) { if (q === 0 ? dk >= 1 : dk <= 0) continue; const S0 = q ? P2.crouch : P2.stand;
    R0 = Math.max(R0, LBd ? Math.max(S0.R + LBd.dU, LBd.R) : S0.R); top0 = Math.max(top0, LBd ? Math.max(S0.top + LBd.dU, LBd.top) : S0.top); low0 = Math.min(low0, LBd ? Math.min(S0.low - LBd.dU, LBd.low) : S0.low);
    if (pk === 2) { const B = Sd.acts.rb, du = LBd ? LBd.dU : 0, p1 = S0.piv; R0 = Math.max(R0, Math.sqrt(p1[0] * p1[0] + p1[2] * p1[2]) + du + B); top0 = Math.max(top0, p1[1] + du + B); low0 = Math.min(low0, p1[1] - du - B); } }
  const fl = an ? an.fl : null, fOn = !!fl && !(an.pl >= 0) && !(an.df >= 0) && (FW[0] >= 1 || FW[0] < .5) && flAny(fl);   /* (not while planting or defusing — the drawn body does not flinch then, cs2-agents: s.act — nor under a let-go clip still over half weight) */ if (fOn) { R0 += FL_PAD; top0 += FL_PAD; low0 -= FL_PAD; }   // (final: the hit flinch — the capsules tipped as the drawn bones are, below)
  const R = R0 + pad, hh = ldx * ldx + ldz * ldz, lowB = low0, topB = top0;
  if (hh > 1e-12) { const tc = -(lx * ldx + lz * ldz) / hh, px = lx + ldx * tc, pz = lz + ldz * tc; if (px * px + pz * pz > R * R) return miss(out);
    const half = Math.sqrt((R * R - px * px - pz * pz) / hh), y0 = ly + ldy * (tc - half), y1 = ly + ldy * (tc + half); if (Math.max(y0, y1) < lowB - pad || Math.min(y0, y1) > topB + pad || tc + half < 0) return miss(out); }
  else if (lx * lx + lz * lz > R * R) return miss(out);
  const S = mv || pk || (dk > 0 && dk < 1) ? composed(Sd, P2, key, held, an, dk, yaw, mv) : dk >= 1 ? P2.crouch : P2.stand;   // (1.9.2 ITEM 14: posed as it moves; 1.9.4: part way down, mid-reload, planting; round 2: drawing, firing, defusing)
  // the pitch: the ray into each level's frame (x = Aᵀ(x' − b): the capsules stay as filed); level 0 the body's frame
  const th = thOf(pitch), bent = !S.np && Math.abs(th) > 1e-6;
  RY[0] = lx; RY[1] = ly; RY[2] = lz; RY[3] = ldx; RY[4] = ldy; RY[5] = ldz;
  if (bent) { TH[0] = th; levels(S, LV); for (let L = 1; L < 4; L++) { const M = L * 12, q = L * 6, ex = lx - LV[M + 9], ey = ly - LV[M + 10], ez = lz - LV[M + 11];
    RY[q] = LV[M] * ex + LV[M + 3] * ey + LV[M + 6] * ez; RY[q + 1] = LV[M + 1] * ex + LV[M + 4] * ey + LV[M + 7] * ez; RY[q + 2] = LV[M + 2] * ex + LV[M + 5] * ey + LV[M + 8] * ez;
    RY[q + 3] = LV[M] * ldx + LV[M + 3] * ldy + LV[M + 6] * ldz; RY[q + 4] = LV[M + 1] * ldx + LV[M + 4] * ldy + LV[M + 7] * ldz; RY[q + 5] = LV[M + 2] * ldx + LV[M + 5] * ldy + LV[M + 8] * ldz; } }
  // each capsule: the unit ray against it, all in its level's frame — the distance to the first entry; a ray starting
  // inside counts as no hit, as the old shape did. (Ray–capsule intersection: the infinite cylinder about AB, kept between
  // the ends, else the nearer end's sphere.) Written out here, not called: V8 boxes the doubles passed to a call it does
  // not inline (13 a capsule).
  const C = S.caps; let best = -1, bi = -1;
  if (fOn) { if (YWS[0] < 1e8) { FY[0] = Math.cos(YWS[0]); FY[1] = Math.sin(YWS[0]); } else { FY[0] = c; FY[1] = s; } flGroups(S, fl, bent);   // (the flinch's world axes into the body's frame as it faced when the flinch was drawn)   // the ray into each flinch group's frame, then into its level's
    for (let g = 0; g < 7; g++) { const M = g * 12, q = g * 6, ex = lx - FA[M + 9], ey = ly - FA[M + 10], ez = lz - FA[M + 11];
      let x0 = FA[M] * ex + FA[M + 3] * ey + FA[M + 6] * ez, y0 = FA[M + 1] * ex + FA[M + 4] * ey + FA[M + 7] * ez, z0 = FA[M + 2] * ex + FA[M + 5] * ey + FA[M + 8] * ez;
      let x1 = FA[M] * ldx + FA[M + 3] * ldy + FA[M + 6] * ldz, y1 = FA[M + 1] * ldx + FA[M + 4] * ldy + FA[M + 7] * ldz, z1 = FA[M + 2] * ldx + FA[M + 5] * ldy + FA[M + 8] * ldz;
      const L = FGL[g]; if (bent && L > 0) { const N = L * 12, fx0 = x0 - LV[N + 9], fy0 = y0 - LV[N + 10], fz0 = z0 - LV[N + 11];
        x0 = LV[N] * fx0 + LV[N + 3] * fy0 + LV[N + 6] * fz0; y0 = LV[N + 1] * fx0 + LV[N + 4] * fy0 + LV[N + 7] * fz0; z0 = LV[N + 2] * fx0 + LV[N + 5] * fy0 + LV[N + 8] * fz0;
        const gx = x1, gy1 = y1, gz = z1; x1 = LV[N] * gx + LV[N + 3] * gy1 + LV[N + 6] * gz; y1 = LV[N + 1] * gx + LV[N + 4] * gy1 + LV[N + 7] * gz; z1 = LV[N + 2] * gx + LV[N + 5] * gy1 + LV[N + 8] * gz; }
      FRY[q] = x0; FRY[q + 1] = y0; FRY[q + 2] = z0; FRY[q + 3] = x1; FRY[q + 4] = y1; FRY[q + 5] = z1; } }
  const RA = fOn ? FRY : RY, fg = S.lvl.fg;
  for (let i = 0, o = 0; i < S.n; i++, o += STRIDE) { const q = fOn ? fg[i] * 6 : bent ? S.lvl[i] * 6 : 0, ox = RA[q], oy = RA[q + 1], oz = RA[q + 2], dx = RA[q + 3], dy = RA[q + 4], dz = RA[q + 5];
    const ax = C[o], ay = C[o + 1], az = C[o + 2], bx = C[o + 3], by = C[o + 4], bz = C[o + 5], r = C[o + 6] + pad;
    const bax = bx - ax, bay = by - ay, baz = bz - az, oax = ox - ax, oay = oy - ay, oaz = oz - az;
    const baba = bax * bax + bay * bay + baz * baz, bard = bax * dx + bay * dy + baz * dz, baoa = bax * oax + bay * oay + baz * oaz, rdoa = dx * oax + dy * oay + dz * oaz, oaoa = oax * oax + oay * oay + oaz * oaz;
    const qa = baba - bard * bard, qb = baba * rdoa - baoa * bard, qc = baba * oaoa - baoa * baoa - r * r * baba;
    let t = -1, side = true;   // (side: the cylinder's wall missed or not reached — try the end spheres)
    if (qa > 1e-12) { const h = qb * qb - qa * qc; if (h < 0) side = false; else { const tt = (-qb - Math.sqrt(h)) / qa, y = baoa + tt * bard; if (y > 0 && y < baba) { side = false; if (tt > 0) t = tt; } } }
    if (side) for (let k = 0; k < 2; k++) { const cx = k ? ox - bx : oax, cy = k ? oy - by : oay, cz = k ? oz - bz : oaz, b = dx * cx + dy * cy + dz * cz, c2 = cx * cx + cy * cy + cz * cz - r * r, h = b * b - c2;   // the end caps: the sphere at A and at B, the nearer entry
      if (h >= 0) { const tt = -b - Math.sqrt(h); if (tt > 0 && (t < 0 || tt < t)) t = tt; } }
    if (t > 0 && (best < 0 || t < best)) { best = t; bi = i; } }
  if (out) { if (bi >= 0) { const g = C[bi * STRIDE + 7] | 0; out.group = g;   /* (| 0: a small integer — a double stored where 0 is also stored is boxed each time) */ out.zone = GROUP_ZONE[g] || 'chest'; out.box = bi; } else { out.group = 0; out.zone = null; out.box = -1; } }
  return best;
}
function miss(out) { if (out) { if (out.zone !== null) out.zone = null; if (out.group !== 0) out.group = 0; if (out.box !== -1) out.box = -1; } return -1; }   // (written only when they change: a store can box)
