// CS2-style movement for the shooting arena (Global Defensive): Source's rules (ground friction, acceleration, air
// strafing with the 30-unit air cap, gravity, jump impulse, jump/landing stamina, ducking), CS2's speed with each weapon
// in hand, and CS2's player collision (hulls 32 HU wide, 72 tall, 54 crouched, that can be stood on: boosting). Values
// are CS2's (cvar defaults, weapons.vdata) converted from Hammer units (HU, 1 HU ≈ 2.54 cm) to game units (1 unit ≈
// 16.5 cm); the few that are not are marked as approximations. Deterministic: fixed ticks of 1/128 s (moveFor,
// moveTicks), so the same keys make the same path at any frame rate. Pure: the game and the tests drive it with plain objects.
// v53: a grenade's release (pressThrow) is read off the tick it falls in — position, velocity and duck at its sub-tick
// moment — and a release on a take-off's tick is a jump-throw at the take-off state (state machine above moveTicks).
import { boxesNear } from './box-grid.js';
import { weaponById } from './weapons-data.js';
import { waterLevel, SWIM } from './gd-water.js';   // (b13 water: CS2's water volumes — world.water, gd-water.js waterOf)
export const HU = 2.54 / 16.5;
// CS2's cvar defaults: sv_friction 5.2, sv_stopspeed 80, sv_accelerate 5.5, sv_airaccelerate 12, sv_air_max_wishspeed 30,
// sv_gravity 800, sv_jump_impulse 301.993377; step 18, hull 72 (crouched 54); walking .52 and crouching .34 of the max
// speed. radius: the body's half-width against the MAP — 1.3 units (8.5 HU), as the maps' 16-HU collision columns are
// coarser than CS2's brushes (doorways stay passable); a map that sets boxes.bodyRadius (game units) wins. hull: CS2's
// player half-width (32 HU across) against other players and bots. lift: a duck in the air tucks the feet up 9 HU
// (approximation: half of the 18 HU the hull loses — a crouch-jump then clears ~66 HU against a plain jump's ~57, the
// community-measured CS numbers; not checked against CS2's code). bhop: CS:GO's no-bunny-hop cap (1.1 × max speed).
// accelScale: the ground acceleration is figured on at least 250 HU/s (Source's Accelerate: max(250, wishspeed)) …
// b15 movefeel: … times the weapon's own max speed over 250 (CS2 sv_accelerate_use_weapon_speed 1 [WEB-depot convars]:
// "the weapon you hold affects your acceleration"; the exact form is GD's reading): an AK (215) speeds up at 215/250 of a
// knife's rate, so every weapon takes the same ≈ 0.44 s to 95 % of its own top speed (before: an AK 0.30 s, an AWP 0.26 s —
// rifles felt snappier and faster than CS2's). GD's 1/128 s ticks with sub-tick keys against CS2's 64 Hz
// ticks split at each key's moment (tests/gd-move-measure.mjs): the same times within a tick and stop distances within 2 %.
export const MOVE = { friction: 5.2, stopspeed: 80 * HU, accelerate: 5.5, airaccelerate: 12, aircap: 30 * HU, gravity: 800 * HU, jump: 301.993 * HU, walk: .52, duck: .34, step: 18 * HU, height: 72 * HU, duckHeight: 54 * HU, radius: 1.3, bhop: 1.1, hull: 16 * HU, lift: 9 * HU, accelScale: 250 * HU };
// Eye heights in Global Defensive (game units), in between with the duck. v53 GUNS (mv-eye-height, C6, H12): CS2's view
// offset — standing 64.0626 HU (MEASURED: CS2's own getpos lines on Mirage minus the floor under them, 64.062 / 64.063:
// tests/gd-lineups.mjs; the throws' NADE_EYE uses the same), crouched 46.045 HU (CS:GO's VEC_DUCK_VIEW 46.044968 —
// UNVERIFIED against a CS2 file: no crouched getpos line or data file holds it; gd-console prints 46.04). Before v53
// GUNS: 9.7 units (63.01 HU) and 46 HU. The host's shot origin is the pose's eye (weapons-data EYE, the same 64.0626).
// The hall and the office keep their own (lab.js).
export const EYE_GD = { stand: 64.0626 * HU, duck: 46.045 * HU };
const STOP_SNAP = HU;   // (v53: Source's WalkMove stop — under 1 u/s on the ground is standing still; moveStep)
// v53 GUNS (mv-pitch-clamp): the look's pitch limit in Global Defensive, CS2's ±89° (cl_pitchup / cl_pitchdown 89, from
// memory: the install's files hold no cvar values); lab.js mouse look and the practice look / teleport. Other modes ±1.5 rad.
export const PITCH_GD = 89 * Math.PI / 180;
export const eyeAt = duck => EYE_GD.stand + (EYE_GD.duck - EYE_GD.stand) * duck;
// Max running speed (HU/s) with each weapon drawn: CS2's m_flMaxSpeed (weapons.vdata), kept per weapon in weapons-data.js
// (knife 250, Glock 240, AK 215, Negev 150, grenades 245, bomb 250…); scoped, its second value (AUG and SG 553 150, AWP 100,
// SSG 08 230). MAX_SPEED: the older class ids, for any id weapons-data doesn't know.
export const MAX_SPEED = { knife: 250, karambit: 250, pistol: 240, deagle: 230, cannon: 240, smg: 235, shotgun: 220, ak: 215, m4: 225, sniper: 200, lmg: 195 };
const SCOPED = { aug: 150, sg553: 150, sniper: 100, ssg08: 230 };
export const maxSpeed = (weapon, scoped = false) => ((scoped && (SCOPED[weapon] || weaponById(weapon)?.scopedSpeed)) || weaponById(weapon)?.speed || MAX_SPEED[weapon] || 250) * HU;   // (v53 GUNS8: else the gun's own scopedSpeed — the SCAR-20 and G3SG1's m_flMaxSpeed[1] 120)
// Stamina (CS2's cvars sv_staminamax 80, sv_staminajumpcost .08, sv_staminalandcost .05, sv_staminarecoveryrate 60, used
// as CS:GO's movement used them — CS2 kept the cvars and defaults; derived, not read from CS2's code): a jump adds .08 ×
// its take-off speed (HU/s: 24 for a full one), a landing .05 × the speed it lands at (15 off a flat jump, more off a
// drop), never over 80, draining at 60 a second. With stamina S the jump's speed is (100 − S)% (jump on landing: ~41 HU
// high instead of 57 — a bunny hop or a jump spam is low, a box a plain jump reaches is missed), and on the ground the
// horizontal velocity is scaled by (100 − S)% per 1/70 s (CS's reference frame time: ratio^(dt·70)) — landing off a running
// jump costs ~45 % of the speed for a moment (250 → ~140 HU/s, back in ~0.5 s); landing from a step down never counts.
export const STAMINA = { max: 80, jump: .08, land: .05, recover: 60, ref: 70 };
// Ducking (approximation: CS:GO's ideal duck speed 8 — fully down or up in 1/8 s — and its duck-spam penalty, from memory
// of the CS:GO code; CS2 keeps a crouch-spam slowdown — each rapid press slower — but its numbers aren't published, and
// no CS2 cvar for it ships in the game's files): each fresh press makes the next one slower by 2 (never under 1.5), coming
// back at 3 a second. The hull is crouched (54 HU) once fully down; in the air the duck is at once (Source) and tucks
// the feet up MOVE.lift.
// (b14 defuse — CS:GO's code read, SDK Kisak-Strike cs_gamemovement.cpp CheckParameters / DuckingEnabled / Duck: the penalty
// 2 is taken on every press AND every release of the duck key (floor 0); under 1.5 ducking is off — the key counts as
// let go, so a spammed crouch stands you up until it recovers (3 a second, 9 once 64 HU from where it was last full); a
// defuser ducks and stands at 0.4× (defuse below). GD keeps its own base timing — the speed at the key's change, so a
// fresh crouch is down in 1/8 s — where CS:GO also takes ×0.8 going down and the press's own penalty at once (OURS).)
export const DUCK = { speed: 8, spam: 2, min: 1.5, recover: 3, recoverFar: 6, farHU: 64, defuse: .4 };
// Fall damage (approximation: CS:GO's PLAYER_MAX_SAFE_FALL_SPEED 580 HU/s and PLAYER_FATAL_FALL_SPEED 1024, not checked
// against CS2): a landing faster than 580 HU/s (a drop of ~210 HU) hurts, rising evenly to 100 HP at 1024 (~655 HU).
export const FALL = { safe: 580, fatal: 1024 };
export const fallDamage = speed => speed > FALL.safe ? Math.round((speed - FALL.safe) * 100 / (FALL.fatal - FALL.safe)) : 0;
// Ladders (Source / CS): climbing speed, the push off when jumping from one, and `reach`: the body climbs CS2's hull
// half-width and a reach out from a ladder's face (where CS2's player hangs on it: the body is narrower against the map
// than CS2's hull, and climbing 8 units closer to the wall took it into the frame round Nuke's Lobby ladder, whose top
// is got off sideways only from where CS2's player is), and holds on to two reaches past that.
export const LADDER = { climb: 200 * HU, jumpOff: 270 * HU, reach: HU, downPitch: -.4 };
// The ladder the body is on (feet at s.y, `h` tall), or null.
function ladderAt(list, s, h) { const r = MOVE.hull + 2 * LADDER.reach;
  for (const L of list) if (s.x > L.minX - r && s.x < L.maxX + r && s.z > L.minZ - r && s.z < L.maxZ + r && s.y < L.y1 + .3 && s.y + h > L.y0) return L; return null; }
// Another ladder going on from this one's top (CS2's ladder surfaces come in pieces: Nuke's Lobby ladder is two, joined
// at its mezzanine) — that top is no top to climb over.
function ladderOn(list, L) { for (const B of list) if (B !== L && B.minX < L.maxX && B.maxX > L.minX && B.minZ < L.maxZ && B.maxZ > L.minZ && Math.abs(B.y0 - L.y1) < 2 * HU) return true; return false; }

const NG = [], NB = [], NC = [];   // nearby boxes (box-grid.js), one list per query site

// s.duck: how far down (0–1; the eye follows it); s.ducked: the hull is the crouched one; s.lift: the feet tucked up by
// a duck in the air; s.landSpeed: the last landing's speed (HU/s); s.dy: how far this tick's duck moved the feet (not
// motion: moveTicks keeps it out of the drawn path); s.wall (wnx, wnz, wc): a staircase wall being slid along (wallHit).
export function createMoveState(y = 0) { return { vx: 0, vz: 0, vy: 0, y, onGround: true, stamina: 0, ducked: false, duck: 0, duckSpeed: DUCK.speed, duckRate: DUCK.speed, lift: 0, landed: 0, landSpeed: 0, velMod: 1, tagWait: 0, tagTo: 1, jumpHeld: false, duckHeld: false, dy: 0, acc: 0, wall: 0, wnx: 0, wnz: 0, wc: 0 }; }
// Tagging (CS: m_flVelocityModifier): a hit slows you to half your speed at once; it comes back at 0.4 a second (full
// again 1.25 s after a hit) — running across a sightline under fire is slow.
export const TAG = { hit: .5, recover: .4 };
// wait (s): 1.9.2 ITEM 23 — CS2 slows you 2 ticks after the damage (combat-logic.js TAG_DELAY_MS, tagWait): the slow is
// held in s.tagTo until s.tagWait has run down in moveStep (two hits inside it: the lower one; the wait is not reset).
export function tag(s, to = TAG.hit, wait = 0) { if (wait > 0) { s.tagTo = Math.min(s.tagTo ?? 1, to); s.tagWait = Math.max(s.tagWait || 0, wait); return; } s.velMod = Math.min(s.velMod ?? 1, to); }

const EPS = 1e-6;   // heights are converted from HU: a riser of exactly 18 HU is a step, never a wall or a drop
const radiusOf = boxes => Number.isFinite(boxes?.bodyRadius) ? boxes.bodyRadius : MOVE.radius;
// Set by moveStep for its own tick only (Infinity / defaults for anyone else calling): STEP_TOP — in the air, the
// highest box top the body may be moved onto. Source steps up only on the ground (StepMove; in the air TryPlayerMove
// stops at a side): a ledge or a crate is got onto only once the feet are over its top, rising or falling (~57 HU, ~66
// crouch-jumping). The one exception: a top within a step of what the body is already over (the highest top under it,
// up to a step above the feet) — the maps' ramps and stairs are staircases of 16 HU columns, and as CS2's smooth ramps
// and clipped stairs never catch a body jumping up or down them, their columns must not either (a jump up a ramp would
// stop dead). AIR: in the air (a player's head is never stepped onto in the air). RAD: the map's body radius. CUR: the body.
let STEP_TOP = Infinity, AIR = false, RAD = MOVE.radius, CUR = null, HEAD = false, HPEN = 0;
// (b15 nukevents) On the ground in a hull zone, a spot whose lines catch the hull at these feet may still be walked to
// when the floor there is lower, within a step, and the hull fits over that floor: walking down stairs under a sloping
// roof, Source moves the hull and keeps it on the ground (StayOnGround) — it never stays up on the step behind into the roof.
const hullDown = (boxes, x, z, feet, h, r) => { const H = boxes.hull, g = Math.max(groundAt(boxes, x, z, feet - MOVE.step, r), H.ground(x, z, feet - EPS));
  return g < feet - EPS && feet - g <= MOVE.step + EPS && H(x, z, g, g + MOVE.step + EPS, g + h - EPS) <= HPEN + 1e-6; };
// Ground under (x, z): the highest box top within a step of the feet (0 = floor).
export function groundAt(boxes, x, z, feet, r = radiusOf(boxes)) {
  let g = 0; for (const b of boxesNear(boxes, x - r, z - r, x + r, z + r, NG)) if (b.y1 <= feet + MOVE.step + EPS && b.y1 > g && x > b.minX - r && x < b.maxX + r && z > b.minZ - r && z < b.maxZ + r) g = b.y1;
  return g;
}
// Can a body (feet at `feet`, `h` tall) stand at (x, z)? Boxes lower than a step are walked onto, not into — in the air
// (AIR) only with head room over the top it would land on (Source's step traces up first: a low ceiling stops it).
export function blocked(boxes, bounds, x, z, feet, h = MOVE.height, r = radiusOf(boxes)) { const st = Math.min(feet + MOVE.step, STEP_TOP) + EPS;
  if (bounds && (x < bounds.minX + r || x > bounds.maxX - r || z < bounds.minZ + r || z > bounds.maxZ - r)) return true;
  if (boxes?.hull && boxes.hull(x, z, feet, st, feet + h - EPS) > HPEN + 1e-6 && (AIR || !hullDown(boxes, x, z, feet, h, r))) return true;   // (b15 nukevents: in the vents, doorways and narrow ways, CS2's 32 HU hull against the map's real player lines too — arena-maps.js hullOf; HPEN: moveStep)
  let g = feet, c = Infinity;
  for (const b of boxesNear(boxes, x - r, z - r, x + r, z + r, NB)) if (b.y1 > st ? (b.y0 < feet + h - EPS || AIR && b.y0 < c) : AIR && b.y1 > g) if (x > b.minX - r && x < b.maxX + r && z > b.minZ - r && z < b.maxZ + r) {
    if (b.y1 <= st) g = b.y1; else if (b.y0 < feet + h - EPS) return true; else c = b.y0; }   // (v53: a ceiling exactly a hull's height over the feet is touched, not entered — Source's trace; under one 72.000 HU up a standing body froze)
  return c < g + h - EPS;
}

// Other players and bots: CS2 hulls (32 HU across: centres closer than PW touch; 72 HU tall, 54 crouched — o.ducked; feet
// at o.y), checked beside the map's boxes from a reused pool (no garbage per tick); `nh` of them are live. A hull is solid
// unless it is under the feet (stood on, or stepped onto from the ground) or its feet are in the body's top step (someone
// standing on you never stops you walking). One the body is already inside (spawned on top of each other, a late
// position from the network) only refuses moves that go deeper — toward its centre — so you walk out of it, never
// through it, and nobody is pushed.
const HULLS = [], NONE = [], PW = 2 * MOVE.hull;
const solidTo = (b, feet, h, up) => b.y1 > feet + up + EPS && b.y0 < feet + h - MOVE.step - EPS;
function hullsFor(s, others, h) { let n = 0;
  for (let i = 0; i < others.length; i++) { const o = others[i]; if (!o || !Number.isFinite(o.x) || !Number.isFinite(o.y)) continue; const b = HULLS[n] ??= {};
    b.cx = o.x; b.cz = o.z; b.y0 = o.y; b.y1 = o.y + (o.ducked ? MOVE.duckHeight : MOVE.height);
    b.inside = Math.abs(o.x - s.x) < PW && Math.abs(o.z - s.z) < PW && solidTo(b, s.y, h, MOVE.step); n++; }
  return n; }
// On a ladder this tick: where the body is (NaN: not climbing) and the ladder. The game's columns are coarser than CS2's
// clip over a ladder's top, which then wraps the climber's head: a box the body is already in holds nobody, and sliding
// along the ladder (strafing) passes what stands over the ladder itself — stepping off sideways, back or over the top
// stays free (CS2); the wall behind it, and anything beside the ladder, still stop you.
let climbX = NaN, climbZ = NaN, climbLad = null;
const blockedClimbing = (boxes, bounds, x, z, feet, h) => { const r = RAD, L = climbLad; if (bounds && (x < bounds.minX + r || x > bounds.maxX - r || z < bounds.minZ + r || z > bounds.maxZ - r)) return true;
  const along = !!L && (L.maxX - L.minX <= L.maxZ - L.minZ ? x === climbX && z !== climbZ : z === climbZ && x !== climbX);
  for (const b of boxesNear(boxes, x - r, z - r, x + r, z + r, NB)) if (b.y1 > feet + MOVE.step + EPS && b.y0 < feet + h - EPS && x > b.minX - r && x < b.maxX + r && z > b.minZ - r && z < b.maxZ + r && !(climbX > b.minX - r && climbX < b.maxX + r && climbZ > b.minZ - r && climbZ < b.maxZ + r)
    && !(along && b.minX < L.maxX + r && b.maxX > L.minX - r && b.minZ < L.maxZ + r && b.maxZ > L.minZ - r)) return true;
  return false; };
const blockedBy = (boxes, nh, bounds, x, z, feet, h) => { if (climbX === climbX ? blockedClimbing(boxes, bounds, x, z, feet, h) : blocked(boxes, bounds, x, z, feet, h, RAD)) return true;
  for (let i = 0; i < nh; i++) { const b = HULLS[i], dx = x - b.cx, dz = z - b.cz; if (Math.abs(dx) >= PW || Math.abs(dz) >= PW || !solidTo(b, feet, h, AIR ? 0 : MOVE.step)) continue;
    if (!b.inside) return true; const ox = CUR.x - b.cx, oz = CUR.z - b.cz; if (dx * dx + dz * dz < ox * ox + oz * oz - 1e-9) return true; }
  return false; };
// The ground under (x, z) for feet at `feet`: the map's (groundAt), or a player's head (HEAD then says so). In the air
// (`from`: the feet when the tick began) a head counts only when the feet come down onto it from above; on the ground,
// one within a step up or down — a support that stands up lifts you, one that crouches lowers you, and none moves you
// sideways (Source's ground entity carries a body only on moving brushes, not on a player; not checked in CS2's code).
const groundBy = (boxes, nh, x, z, feet, from = NaN) => { let g = groundAt(boxes, x, z, feet, RAD); HEAD = false; if (boxes.hull) { const hg = boxes.hull.ground(x, z, (from === from ? Math.max(from, feet) : feet + MOVE.step) + EPS); if (hg > g) g = hg; }   // (b15 nukevents: in a hull zone CS2's hull stands on the real lines under any part of it — the edge of a vent's lip, the next stair up within a step on the ground — or, in the air, lands on one it came down past this tick, never lifted onto one — arena-maps.js hullOf.ground)
  for (let i = 0; i < nh; i++) { const b = HULLS[i]; if (b.inside || b.y1 <= g || Math.abs(x - b.cx) >= PW || Math.abs(z - b.cz) >= PW) continue;
    if (from === from ? b.y1 <= from + EPS : b.y1 <= feet + MOVE.step + EPS) { g = b.y1; HEAD = true; } }
  return g; };
// A ceiling between the head now (y + h) and after this tick's rise (ny + h)? On a ladder (`lad`) the floor it climbs
// through is not one: the hole round a ladder is narrower than the collision's grid, so its edge would stop the head.
// A ceiling the head is already in counts too (its bottom anywhere over the feet's step): a step up onto a lip under a
// low ceiling (Nuke's vents: a 4-unit trim at −596 under the vent's 4-unit roof at −526, 70 units over it) puts the head
// into the roof's box, and a jump from there went on up through the roof onto it — out of the map into the void.
const ceilingIn = (list, n, x, z, y, ny, h, lad = null) => { const r = RAD; for (let i = 0; i < n; i++) { const b = list[i]; if (b.y0 > y + MOVE.step + EPS && b.y0 < ny + h - EPS && x > b.minX - r && x < b.maxX + r && z > b.minZ - r && z < b.maxZ + r) {
  if (lad && b.minX < lad.maxX + r && b.maxX > lad.minX - r && b.minZ < lad.maxZ + r && b.maxZ > lad.minZ - r && b.y0 < lad.y1 + 1) continue; return true; } } return false; };
// (b15 nukevents) In a hull zone the real lines over the head are a ceiling too: one between the head now and where
// rising to ny would put it (a vent's lintel, its roof) stops the jump there — Source's trace up.
const hullUp = (boxes, s, ny, h) => { const H = boxes.hull; return !!H && ny > s.y && H(s.x, s.z, ny, s.y + h, ny + h - EPS) > 1e-6; };
// Someone over the head (feet in its top step or higher) is a ceiling too: the one below can't jump through them.
const headIn = (nh, x, z, y, ny, h) => { for (let i = 0; i < nh; i++) { const b = HULLS[i]; if (!b.inside && b.y0 >= y + h - MOVE.step - EPS && b.y0 < ny + h && Math.abs(x - b.cx) < PW && Math.abs(z - b.cz) < PW) return true; } return false; };
// Room to stand up from `h0` tall, feet at `feet`: the map's, and nobody in the way — someone standing on the head is
// lifted with you (CS2's crouch boost) as long as the map leaves them room over theirs, and over anyone standing on
// them (liftRoom: a stack of three under a low ceiling); else you stay down.
function liftRoom(boxes, nh, i, up, depth) { const b = HULLS[i]; if (blocked(boxes, null, b.cx, b.cz, b.y0 + up, b.y1 - b.y0, RAD)) return false;
  if (depth < 4) for (let j = 0; j < nh; j++) { const c = HULLS[j]; if (j === i || c.inside || Math.abs(c.cx - b.cx) >= PW || Math.abs(c.cz - b.cz) >= PW || c.y0 < b.y1 - MOVE.step - EPS) continue;
    const u = b.y1 + up - c.y0; if (u > EPS && !liftRoom(boxes, nh, j, u, depth + 1)) return false; }
  return true; }
function roomToStand(boxes, nh, x, z, feet, h0) {
  if (climbX === climbX ? blockedClimbing(boxes, null, x, z, feet, MOVE.height) : blocked(boxes, null, x, z, feet, MOVE.height, RAD)) return false;
  if (boxes.hull && boxes.hull(x, z, feet, feet + MOVE.step + EPS, feet + MOVE.height - EPS) > 0) return false;   // (b15 nukevents: in a hull zone a standing hull must be clear of the real lines — CS2's unduck trace; one still being eased out stays down)
  for (let i = 0; i < nh; i++) { const b = HULLS[i]; if (b.inside || Math.abs(x - b.cx) >= PW || Math.abs(z - b.cz) >= PW) continue;
    if (b.y0 >= feet + h0 - MOVE.step - EPS) { const up = feet + MOVE.height - b.y0; if (up > EPS && !liftRoom(boxes, nh, i, up, 0)) return false; }
    else if (solidTo(b, feet, MOVE.height, MOVE.step)) return false; }
  return true; }

// `scale`: the speed the acceleration is figured on — on the ground CS's max(250, wishspeed) (CS:GO's Accelerate,
// kAccelerationScale; CS2 feels the same: a crouch-walk is at its 85 HU/s in under 0.1 s — on plain Source's wishspeed,
// friction's 416 HU/s² at a crawl left ~33 HU/s² and a crouch from standing took 2.5 s to get going); in the air the wish.
// b15 movefeel: the ground acceleration's scale — max(250, wish speed) × min(1, the weapon's max speed / 250) (CS2
// sv_accelerate_use_weapon_speed 1). The weapon's max is the one in force (scoped, the R8's fan mode); walking, crouching,
// a tag or the Negev's firing slow-down lower the wish speed, not this scale.
export const accelScaleOf = (input, wishspeed) => Math.max(MOVE.accelScale, wishspeed) * Math.min(1, maxSpeed(input.weapon, input.scoped) / MOVE.accelScale);
function accelerate(s, wx, wz, wishspeed, accel, dt, cap = Infinity, scale = wishspeed) {
  const current = s.vx * wx + s.vz * wz, add = Math.min(wishspeed, cap) - current;
  if (add <= 0) return; const a = Math.min(accel * dt * scale, add); s.vx += a * wx; s.vz += a * wz;
}

// One tick. input: { wish: [x, z] (camera-relative move direction, any length; [0,0] = no keys), walk, duck, jump (the
// key held), jumpPress (moveTicks: a fresh press in this tick; without it a press is the key going down), weapon, scoped,
// look: [x, z] (where the camera faces), pitch (radians, up +) }. world: { boxes, bounds, ladders, others }.
// On a ladder (touching its volume): no gravity; moving into it climbs (more the more you look up, down when you
// look well down), away climbs down, strafing slides along it, no keys holds on; past the top the same push carries
// you onto the ledge; jumping pushes you off, away from its face. Moves s.x / s.z / s.y in place (s.x, s.z set by the caller).
// world.others: other players / bots [{ x, z, y (feet), ducked }] — solid hulls you can't walk through but can stand on.
// A small corner in the way: the least sideways shift (along ax, az; first toward `along`) that clears it, up to
// CORNER; the other way only when nothing moves along the wall; 0 when none does (a real wall).
export const CORNER = .45; const CORNER_STEPS = [.12, .25, CORNER], STAIR = 16 * HU * 1.05;   // STAIR: one collision cell (16 Hammer units), a staircase's step
function corner(boxes, nh, bounds, s, x, z, ax, az, along, height) {
  const first = along < 0 ? -1 : 1;
  for (let i = 0; i < 3; i++) for (let k = 0; k < 2; k++) { const o = CORNER_STEPS[i] * (k ? -first : first); if (k && Math.abs(along) > 1e-3) continue; if (!blockedBy(boxes, nh, bounds, x + ax * o, z + az * o, s.y, height) && !blockedBy(boxes, nh, bounds, s.x + ax * o, s.z + az * o, s.y, height)) return o; }
  return 0;
}
// (b15 nukevents) Blocked only by CS2's hull against the real lines (a hull zone: straight, axis-aligned walls — bsp-map.js
// hullZonesOf): a flat wall on that axis — Source's clip, with the small-corner nudge — never one of the columns' staircase
// planes (stairSide / planeHit read the boxes' steps; the lines' 8-unit grid would pass for one and slide the body off at 45°).
const hullOnly = (boxes, nh, bounds, x, z, y, h) => { if (!boxes.hull || climbX === climbX) return false; const p = HPEN; HPEN = Infinity; const b = blockedBy(boxes, nh, bounds, x, z, y, h); HPEN = p; return !b; };
// A wall built as a staircase of collision cells (an angled wall), blocked moving along (bx, bz): free again one cell
// further along (ax, az) on exactly one side, and blocked again one cell on from there (the next step: a flat wall's
// end is open beyond) — that side (±1), or 0 for a flat wall.
function stairSide(boxes, nh, bounds, x, z, ax, az, bx, bz, y, h) { const S = STAIR, a = !blockedBy(boxes, nh, bounds, x + ax * S, z + az * S, y, h), b = !blockedBy(boxes, nh, bounds, x - ax * S, z - az * S, y, h);
  return a === b ? 0 : a ? (blockedBy(boxes, nh, bounds, x + ax * S + bx * S, z + az * S + bz * S, y, h) ? 1 : 0) : (blockedBy(boxes, nh, bounds, x - ax * S + bx * S, z - az * S + bz * S, y, h) ? -1 : 0); }
// Blocked by a step of a staircase wall, moving to (tx, tz): the wall is the 45° plane through its steps' outer corners
// (normal nx, nz: out of it), as Source's smooth wall would be. The velocity loses the part into it (ClipVelocity); the
// body goes onto the plane — the part of the move past it pushed back out along the normal, so the pace along the wall
// is kept, never more than the move itself (deep in a notch at the first touch, it just waits on that axis) — and the
// plane is kept (s.wall) for the next ticks. Not on a ladder.
// In a staircase's notch or on its plane: a cell on into the wall along each axis is its step (its tread, its riser).
const inSteps = (boxes, bounds, x, z, nx, nz, y, h) => blocked(boxes, bounds, x - Math.sign(nx) * STAIR, z, y, h, RAD) && blocked(boxes, bounds, x, z - Math.sign(nz) * STAIR, y, h, RAD);
function wallHit(boxes, nh, bounds, s, tx, tz, nx, nz, h, dmax) { const vn = s.vx * nx + s.vz * nz; if (vn < 0) { s.vx -= nx * vn; s.vz -= nz * vn; }
  if (climbX === climbX) return; const r = RAD, st = Math.min(s.y + MOVE.step, STEP_TOP) + EPS; let c = -Infinity;
  for (const b of boxesNear(boxes, tx - r, tz - r, tx + r, tz + r, NB)) if (b.y1 > st && b.y0 < s.y + h && tx > b.minX - r && tx < b.maxX + r && tz > b.minZ - r && tz < b.maxZ + r) c = Math.max(c, nx * (nx > 0 ? b.maxX + r : b.minX - r) + nz * (nz > 0 ? b.maxZ + r : b.minZ - r));
  const d = c - (nx * tx + nz * tz) + 1e-9, px = tx + nx * d, pz = tz + nz * d;
  if (d > 0 && d <= dmax + EPS && !blockedBy(boxes, nh, bounds, px, pz, s.y, h)) { s.x = px; s.z = pz; s.wall = 1; s.wnx = nx; s.wnz = nz; s.wc = c; s.owx = s.owz = 0; }
  else if (d > 0 && d < STAIR && inSteps(boxes, bounds, s.x, s.z, nx, nz, s.y, h)) { s.wall = 1; s.wnx = nx; s.wnz = nz; s.wc = c; s.owx = s.owz = 0; } }
// v54 (b13 wallslide — the owner: "if we collide to a map's wall we shouldn't stop"): a wall at ANY angle. CS2 slides a
// body along any wall it is pushed into at an angle (Source SDK CGameMovement::TryPlayerMove: ClipVelocity against the
// plane hit, overbounce 1.0) and stops it only head-on — under ~17.6° here, where sv_stopspeed's friction beats the
// sideways acceleration (OURS from the SDK's Friction / Accelerate with CS2's cvars). The maps' walls are staircases of
// collision columns (16 HU, trimmed to 8 at many walls: bsp-map.js trimOf), regular only at 45° (stairSide above); at
// any other angle, or with uneven steps, the body met each step's riser square on and stopped dead (the scan in
// gd-plans/b13/move: 40–60 % of the runs into slanted walls on the eight CS2 maps). wallPlane finds the smooth wall the
// steps stand for: seen along the blocked axis (the forward one) from the body, every column within ±PL.side units
// sideways (no further than the first column beside the body that it could not pass: its riser) shows its near face; the
// lower convex hull of those faces' corners over the body's line is the plane through the steps' outer corners — what
// Source's smooth wall would be. Taken only when it stands on PL.min or more columns' corners (a staircase, never a
// door jamb beside a flat wall or an inner corner: those keep their own faces, and you stop in a corner) and is neither
// flat nor along the move. out: [nx, nz, c] — the plane's normal (out of the wall) and n·p on it.
const PL = { side: 12, ahead: STAIR * 1.2, behind: STAIR * 1.5, lo: Math.tan(10 * Math.PI / 180), sinLo: Math.sin(10 * Math.PI / 180), loG: Math.tan(5 * Math.PI / 180), sinLoG: Math.sin(5 * Math.PI / 180), hi: Math.tan(85 * Math.PI / 180), eps: .05, tol: .5, min: 3, agree: Math.cos(20 * Math.PI / 180), proud: 1.6, flat: Math.sin(3 * Math.PI / 180), d45: Math.SQRT2 * Math.sin(8 * Math.PI / 180), coarse: Math.tan(20 * Math.PI / 180), trim: STAIR * .85, same: Math.cos(3 * Math.PI / 180) };   // (coarse / trim: a flat run of columns at a mesh wall up to 20° off the grid that strays from it by under ~a column's trim)   // (d45: | |nx| − |nz| | of a wall 8° off 45°)
const NP = [], PT = [], PB = [], PS = [], SEEN = [];
function wallPlane(boxes, bounds, s, ax, k, dmove, h, out, loose = false, mexp = NaN, strict = false) { const r = RAD, st = Math.min(s.y + MOVE.step, STEP_TOP) + EPS, pf = ax ? s.z : s.x, pl = ax ? s.x : s.z, FA = Math.abs(dmove) + PL.ahead, FB = PL.behind, LW = PL.side, FQ = loose ? LW : FB;
  const f0 = k > 0 ? pf - FQ : pf - FA, f1 = k > 0 ? pf + FA : pf + FQ, list = ax ? boxesNear(boxes, pl - LW - r, f0 - r, pl + LW + r, f1 + r, NP) : boxesNear(boxes, f0 - r, pl - LW - r, f1 + r, pl + LW + r, NP);
  let lneg = pl - LW, lpos = pl + LW, n = 0; PB.length = 0; PS.length = 0;
  for (let i = 0; i < list.length; i++) { const b = list[i]; if (b.off || !(b.y1 > st && b.y0 < s.y + h - EPS)) continue;   // (a wall at this body's height: what blocked() stops on)
    const fa = (ax ? b.minZ : b.minX) - r, fb = (ax ? b.maxZ : b.maxX) + r; if (k > 0 ? fb <= pf : fa >= pf) continue;   // (wholly behind the body)
    const side = fa < pf && fb > pf; PB.push(b); PS.push(side); if (side) { const la = (ax ? b.minX : b.minZ) - r, lb = (ax ? b.maxX : b.maxZ) + r; if (lb <= pl) { if (lb > lneg) lneg = lb; } else if (la >= pl) { if (la < lpos) lpos = la; } } }   // (beside the body: the side can't be passed beyond it)
  for (let i = 0; i < PB.length; i++) { const b = PB[i], fa = (ax ? b.minZ : b.minX) - r, fb = (ax ? b.maxZ : b.maxX) + r, d = k > 0 ? fa - pf : pf - fb; if (d < -(PS[i] ? FQ : FB) || d > FA) continue;
    const la = (ax ? b.minX : b.minZ) - r, lb = (ax ? b.maxX : b.maxZ) + r; if (la > lpos + 1e-9 || lb < lneg - 1e-9) continue;
    if (mexp === mexp && Math.max(d - mexp * (Math.max(la, lneg) - pl), d - mexp * (Math.min(lb, lpos) - pl)) < -STAIR) continue;   // (loose, given the real wall's slope: a column standing well behind the line it draws through the body — a pillar or jamb beside it, not a step of this wall)
    PT[n * 3] = Math.max(la, lneg); PT[n * 3 + 1] = d; PT[n * 3 + 2] = la >= lneg - 1e-9 ? i : -1; n++; PT[n * 3] = Math.min(lb, lpos); PT[n * 3 + 1] = d; PT[n * 3 + 2] = lb <= lpos + 1e-9 ? i : -1; n++; }
  let best = Infinity, bi = -1, bj = -1, bs = 0;   // (bs: on a tie, the pair with more real corners — a window's edge can sit on a corner)
  for (let i = 0; i < n; i++) { const li = PT[i * 3]; if (li > pl + 1e-9) continue; for (let j = 0; j < n; j++) { const lj = PT[j * 3]; if (lj < pl - 1e-9 || lj - li < 1e-6) continue;
    const v = PT[i * 3 + 1] + (PT[j * 3 + 1] - PT[i * 3 + 1]) * (pl - li) / (lj - li), sc = (PT[i * 3 + 2] >= 0) + (PT[j * 3 + 2] >= 0); if (v < best - 1e-9 || (v < best + 1e-9 && sc > bs)) { best = v; bi = i; bj = j; bs = sc; } } }
  if (bi < 0 || best < -STAIR) return false; const A = PT[bi * 3 + 2], B = PT[bj * 3 + 2];
  if (loose) { const m = (PT[bj * 3 + 1] - PT[bi * 3 + 1]) / (PT[bj * 3] - PT[bi * 3]), q = 1 / Math.hypot(1, m); out[0] = ax ? m * q : -k * q; out[1] = ax ? -k * q : m * q; return true; }   // (loose: only the way the columns run here, for meshWall's check)
  if (PT[bi * 3 + 1] < -FB || PT[bj * 3 + 1] < -FB) return false;
  if (A < 0 || B < 0 || A === B || (PS[A] && PS[B])) return false;   // (a window's edge; one face; between two sides: a recess, a doorway — no plane across it)
  const m = (PT[bj * 3 + 1] - PT[bi * 3 + 1]) / (PT[bj * 3] - PT[bi * 3]); if (!(Math.abs(m) >= (AIR ? PL.lo : PL.loG) && Math.abs(m) <= PL.hi)) return false;
  // A staircase: PL.min or more columns' own outer corners on the line — a corner nothing else stands just in front of (a
  // seam between two columns of one flat wall is no corner: the column next to it covers it), both ends among them — and
  // no notch between deeper than a column (a flat face that ends at a jamb is no staircase).
  const exposed = e => { const q = PT[e * 3 + 2], b = PB[q], le = e & 1 ? (ax ? b.maxX : b.maxZ) + r - PL.eps : (ax ? b.minX : b.minZ) - r + PL.eps, fe = k > 0 ? (ax ? b.minZ : b.minX) - r - PL.eps : (ax ? b.maxZ : b.maxX) + r + PL.eps;
    for (let i = 0; i < PB.length; i++) { if (i === q) continue; const c = PB[i], fa = (ax ? c.minZ : c.minX) - r, fb = (ax ? c.maxZ : c.maxX) + r, la = (ax ? c.minX : c.minZ) - r, lb = (ax ? c.maxX : c.maxZ) + r; if (fe > fa && fe < fb && le > la && le < lb) return false;
      const lo = e & 1 ? le + 2 * PL.eps : le - 2 * PL.eps, dc = k > 0 ? fa - pf : pf - fb; if (lo > la && lo < lb && dc <= PT[e * 3 + 1] + PL.eps && (k > 0 ? fb > pf : fa < pf)) return false; } return true; };   // (and the face goes on past it no further off: no step there)
  if (AIR || strict) { if (!exposed(bi) || !exposed(bj)) return false;   // (strict: seen from the side — sidePlane — always a staircase of PL.min steps: two corners there are a doorway's, a corridor's)
  const l0 = PT[bi * 3], l1 = PT[bj * 3], seen = SEEN; seen.length = 0;
  for (let i = 0; i < n; i++) { const l = PT[i * 3]; if (l < l0 - 1e-9 || l > l1 + 1e-9) continue; const dev = PT[i * 3 + 1] - best - m * (l - pl); if (dev > STAIR) return false;
    const bx = PT[i * 3 + 2]; if (bx >= 0 && dev < PL.tol && !seen.includes(bx) && exposed(i)) seen.push(bx); }
  if (seen.length < PL.min) return false; }
  const q = 1 / Math.hypot(1, m), nx = ax ? m * q : -k * q, nz = ax ? -k * q : m * q, fx = ax ? s.x : s.x + k * best, fz = ax ? s.z + k * best : s.z;
  out[0] = nx; out[1] = nz; out[2] = nx * fx + nz * fz; return true; }
// Blocked moving to (tx, tz) at a wall wallPlane found: as wallHit, on that plane (s.wall = 2): the velocity loses the
// part into it, the body goes onto it — the part of the move past it pushed back out along its normal, never more than
// the move (deep in a notch at the first touch, it waits on that axis). False (nothing changed): the plane does not
// explain the block (the spot is clear of it: something else is in the way).
// Still on such a wall: a body pushed a column's width on into it (past the plane) meets a step.
const planeBacked = (boxes, bounds, s, dep, h) => blocked(boxes, bounds, s.x - s.wnx * (Math.max(0, dep) + STAIR), s.z - s.wnz * (Math.max(0, dep) + STAIR), s.y, h, RAD);
// The real wall's own angle where the map has one (CS2 map files: its grenade triangles — boxes.nadeMesh, the same file on
// the host and every client): the face nearest the body at its waist (40, 56, then 26 HU up; within a body's radius and
// a column), vertical. 1: out = its normal, turned to face the body; −1: there is one, but square to the move or along
// it (a jamb, a pillar, a flat wall: its own face stops you as CS2's does); 0: none (a player clip — wallPlane decides).
const CO = new Float64Array(7), MH = [20 * HU, 31 * HU, 43 * HU, 56 * HU];
function meshWall(boxes, s, ax, k, out) { const N = boxes.nadeMesh; if (!N || !N.contact) return 0; let deep = -1, nx = 0, nz = 0, edge = false;
  for (const hh of MH) { CO[4] = CO[5] = CO[6] = NaN; if (!N.contact(s.x, s.y + hh, s.z, RAD + STAIR, CO) || !(CO[3] > deep)) continue; const ny = CO[5], l = Math.hypot(CO[4], CO[6]);
    if (!(l > .95 * Math.hypot(CO[4], ny, CO[6]))) continue; deep = CO[3]; nx = CO[4] / l; nz = CO[6] / l; if (CO[0] * nx + CO[2] * nz < 0) { nx = -nx; nz = -nz; } edge = CO[0] * nx + CO[2] * nz < .9 * Math.hypot(CO[0], CO[1], CO[2]); }   // (the nearest wall over the body's height above its step: a chamfer or a sill further off is not the wall it is at)
  if (deep < 0) return 0; if (edge || (AIR && deep < STAIR - PL.proud)) return -1;   // (…or further off than the columns' trim from where the body touches them: a face behind a clip — CS2's player collision there is the columns')   // (at a wall's edge or corner, not on its face: the face beside it says nothing of the way along — the columns' own faces, as before)
  const f = -(ax ? nz : nx) * k, lat = Math.abs(ax ? nx : nz); const lo = AIR ? PL.sinLo : PL.sinLoG; if (f < lo || lat < lo) return -1; out[0] = nx; out[1] = nz; return 1; }
// n·p of the plane (normal nx, nz) just clear of the walls a body at (x, z) is in: their outermost corner along the normal
// within a body's radius of it (a long column's far end is not where the body meets it: on a face a few degrees off the
// grid that end would hold the body a unit off the face — and off a ledge it is jumping onto).
function supportAt(boxes, x, z, nx, nz, feet, h) { const r = RAD, st = Math.min(feet + MOVE.step, STEP_TOP) + EPS; let c = -Infinity;
  for (const b of boxesNear(boxes, x - r, z - r, x + r, z + r, NB)) if (b.y1 > st && b.y0 < feet + h - EPS && x > b.minX - r && x < b.maxX + r && z > b.minZ - r && z < b.maxZ + r)
    c = Math.max(c, nx * (nx > 0 ? Math.min(b.maxX + r, x + r) : Math.max(b.minX - r, x - r)) + nz * (nz > 0 ? Math.min(b.maxZ + r, z + r) : Math.max(b.minZ - r, z - r)));
  return c; }
// A flat face of the columns ahead no longer than `max` along the lateral axis (ax: the blocked one; k: the way blocked):
// probed sideways from the body (clear there, blocked a hair further on). A face this short at a wall a few degrees off
// the grid is the columns' coarse step (it strays from the real wall by under a step), not a flat wall of its own.
// The map's wall triangle at the body is the wall's own face there, not a bevel or a trim: the faces a few units along
// the wall each way (at the waist) have its angle too (within 3°).
function meshAlong(boxes, s, nx, nz) { const N = boxes.nadeMesh; for (const o of [-2.5, 2.5]) { CO[4] = CO[6] = NaN; if (!N.contact(s.x - nz * o, s.y + MH[1], s.z + nx * o, RAD + STAIR, CO)) return false; const l = Math.hypot(CO[4], CO[6]); if (!(Math.abs(CO[4] * nx + CO[6] * nz) >= PL.same * l)) return false; } return true; }
function shortFace(boxes, bounds, s, ax, k, h, max) { const f = .1 * k, q = .5; let run = 0;
  for (const sd of [1, -1]) { let o = q; for (; o <= max + q; o += q) { const x = ax ? s.x + sd * o : s.x, z = ax ? s.z : s.z + sd * o; if (blocked(boxes, bounds, x, z, s.y, h, RAD) || !blocked(boxes, bounds, ax ? x : x + f, ax ? z + f : z, s.y, h, RAD)) break; } run += o - q; if (run > max) return false; }
  return true; }
const WP = [0, 0, 0];
// A wall steeper than 45° to the move's axis (a 2:1 Hammer wall run along: its steps are two or more columns deep, past
// what wallPlane looks ahead for): its steps are seen from the side instead — the columns' faces across the other axis,
// on the side the wall stands (both tried); taken only facing back against the move.
function sidePlane(boxes, bounds, s, ax, k, h) { for (const kk of [1, -1]) if (wallPlane(boxes, bounds, s, ax ^ 1, kk, 0, h, WP, false, NaN, true) && (ax ? WP[1] : WP[0]) * k < 0) return true; return false; }
function planeHit(boxes, nh, bounds, s, ax, k, dmove, h, not45 = false) { if (climbX === climbX) return false; const tx = ax ? s.x : s.x + dmove, tz = ax ? s.z + dmove : s.z;
  if (!blocked(boxes, bounds, tx, tz, s.y, h, RAD)) return false;   // (a player in the way: their own flat hull)
  const mw = meshWall(boxes, s, ax, k, WP); if (mw < 0) return false;
  if (mw > 0) { const nx = WP[0], nz = WP[1]; const me = ax ? -k * nx / nz : -k * nz / nx; if (!wallPlane(boxes, bounds, s, ax, k, dmove, h, WP, true, me) || ((WP[0] * nx + WP[1] * nz < PL.agree || Math.abs(ax ? WP[0] : WP[1]) < PL.flat) && !(Math.abs(me) <= PL.coarse && meshAlong(boxes, s, nx, nz) && shortFace(boxes, bounds, s, ax, k, h, PL.trim / Math.max(Math.abs(me), 1e-3))))) return false;   // (the columns must run the real wall's way — not square here, and within PL.agree: CS2's player collision, which they sample, is the say for bodies; a grenade-only chamfer or sill off the wall it touches is not)
    WP[0] = nx; WP[1] = nz; WP[2] = supportAt(boxes, tx, tz, nx, nz, s.y, h); if (!(WP[2] > -Infinity)) return false; }   // (on the real wall's angle, through the columns that block)
  else if (!wallPlane(boxes, bounds, s, ax, k, dmove, h, WP) && !sidePlane(boxes, bounds, s, ax, k, h)) return false;
  const nx = WP[0], nz = WP[1], c = WP[2], d = c - (nx * tx + nz * tz) + 1e-9; if (d <= 0 || (not45 && Math.abs(Math.abs(nx) - Math.abs(nz)) < PL.d45)) return false;   // (not45: a 45° staircase is wallHit's — its steps' own plane)
  const vn = s.vx * nx + s.vz * nz; if (vn < 0) { s.vx -= nx * vn; s.vz -= nz * vn; }
  const px = tx + nx * d, pz = tz + nz * d; if (d <= Math.abs(dmove) + EPS && !blockedBy(boxes, nh, bounds, px, pz, s.y, h)) { s.x = px; s.z = pz; }
  s.wall = 2; s.wnx = nx; s.wnz = nz; s.wc = c; s.owx = s.owz = 0; return true; }
// b15 nukevents: in a hull zone (boxes.hull) a body already in the real lines there (it walked in hugging a wall at the
// columns' 8.45 HU, dropped in, was put there by the network or a spawn) is never stuck: for this tick no move may take
// it deeper (HPEN: how deep it is now), and while it moves it is eased out first — up to HULL_EASE HU a tick (32 HU/s at
// 128 Hz) the way that frees it most, never back against the keys, where the map's boxes allow — so within a few ticks it walks where CS2's hull would.
// Standing still it is never moved (a lineup thrown from CS2's own spot, which the lines' ±4 HU may call a little in).
// Where no easing step frees it at all (a pocket narrower than the hull every way) the hull lets go for that tick.
const HULL_EASE = .25, EASE = [[1, 0], [-1, 0], [0, 1], [0, -1]];
export function moveStep(s, input, world, dt) { const boxes = world?.boxes, H = boxes?.hull;
  if (H) { const h = s.ducked ? MOVE.duckHeight : MOVE.height, lo = s.y + MOVE.step + EPS, hi = s.y + h - EPS; let p = H(s.x, s.z, s.y, lo, hi);
    const w = input?.wish; if (p > 0 && !s.onLadder && w && (w[0] || w[1])) { RAD = radiusOf(boxes); HPEN = Infinity; const e = HULL_EASE * HU; let bx = 0, bz = 0, bp = p;
      for (const [dx, dz] of EASE) { if (dx * w[0] + dz * w[1] < -1e-6) continue; const q = H(s.x + dx * e, s.z + dz * e, s.y, lo, hi); if (q < bp - 1e-6 && !blocked(boxes, world.bounds || null, s.x + dx * e, s.z + dz * e, s.y, h, RAD)) { bp = q; bx = dx * e; bz = dz * e; } }
      if (bx || bz) { s.x += bx; s.z += bz; p = bp; } else p = Infinity; }   // (no way out a little at a time — a pocket the lines make too narrow for the hull all round, which the columns let a body into: this tick the columns alone hold it, so nobody is ever trapped there)
    HPEN = p; }
  try { return stepOnce(s, input, world, dt); } finally { HPEN = 0; } }
function stepOnce(s, input, world, dt) {
  const bounds = world?.bounds || null, boxes = world?.boxes || NONE; RAD = radiusOf(boxes); CUR = s; AIR = false; STEP_TOP = Infinity; s.dy = 0;
  const nh = world?.others?.length ? hullsFor(s, world.others, s.ducked ? MOVE.duckHeight : MOVE.height) : 0;
  s.stamina = Math.max(0, s.stamina - STAMINA.recover * dt);
  // Crouching: down (and up) at the duck speed, slower when spammed; in the air at once, tucking the feet up (the
  // crouch-jump's reach). Standing up needs room (the map, anyone in the way; in the air the tucked feet go back down
  // first); a duck held under a low ceiling stays down.
  const rawDuck = !!input.duck; let sp = s.duckSpeed ?? DUCK.speed;
  if (rawDuck !== !!s.duckHeld) { s.duckRate = Math.max(DUCK.min, sp); sp = Math.max(0, sp - DUCK.spam); }   // (b14: a press or a release — SDK)
  else { sp = Math.min(DUCK.speed, sp + DUCK.recover * dt); if (sp >= DUCK.speed) { s.fullX = s.x; s.fullZ = s.z; } else if (((s.duck || 0) <= 0 || (s.duck || 0) >= 1) && Number.isFinite(s.fullX) && Math.hypot(s.x - s.fullX, s.z - s.fullZ) > DUCK.farHU * HU) sp = Math.min(DUCK.speed, sp + DUCK.recoverFar * dt); }
  s.duckSpeed = sp; s.duckHeld = rawDuck; const wantDuck = rawDuck && sp >= DUCK.min, rate = (s.duckRate ?? DUCK.speed) * (input.defusing ? DUCK.defuse : 1);   // (b14: DuckingEnabled; the defuser's 0.4× — SDK)
  if (wantDuck) { if (!s.ducked && !s.onGround && !s.onLadder) { s.ducked = true; s.duck = 1; s.lift = MOVE.lift; s.y += MOVE.lift; s.dy += MOVE.lift; } else if (!s.ducked) { s.duck = Math.min(1, (s.duck || 0) + rate * dt); if (s.duck >= 1) s.ducked = true; } }
  else if (s.ducked) { const low = s.y - (s.lift || 0);
    if (!s.onGround && s.lift && groundBy(boxes, nh, s.x, s.z, low) <= low + EPS && roomToStand(boxes, nh, s.x, s.z, low, MOVE.duckHeight + s.lift)) { s.y = low; s.dy -= s.lift; s.lift = 0; s.ducked = false; }
    else if (roomToStand(boxes, nh, s.x, s.z, s.y, MOVE.duckHeight)) { s.lift = 0; s.ducked = false; } }
  if (!wantDuck && !s.ducked && s.duck > 0) s.duck = s.onGround ? Math.max(0, s.duck - rate * dt) : 0;
  const height = s.ducked ? MOVE.duckHeight : MOVE.height;
  // (b13 water: Source's water level — SDK CGameMovement::CheckWater; waist deep or more the body swims: WaterMove)
  const wlv = world?.water ? waterLevel(world.water, s.x, s.y, s.z, height) : 0, swim = wlv >= 2 && !s.onLadder; s.wl = wlv;
  const W = input.wish; let wx = W ? +W[0] || 0 : 0, wz = W ? +W[1] || 0 : 0; const wl = Math.hypot(wx, wz); if (wl > 1e-6) { wx /= wl; wz /= wl; } else wx = wz = 0;
  let wishspeed = wl > 1e-6 ? maxSpeed(input.weapon, input.scoped) : 0;
  if (input.firing && wishspeed) wishspeed *= weaponById(input.weapon)?.atkMove ?? 1;   // (v53 GUNS: CS2's m_flAttackMovespeedFactor while the trigger is held and the gun fires — only the Negev's 0.5: 150 → 75 HU/s; how long CS2 keeps it after a shot is not in the files)
  wishspeed *= Math.min(input.walk ? MOVE.walk : 1, 1 + (MOVE.duck - 1) * (s.onGround ? s.duck || 0 : 0));   // crouching (as far down as you are) or walking: the slower
  if (swim) wishspeed *= SWIM.speed;   // (WaterMove: wishspeed × sv_water_slow_amount 0.9 — CS2; b15 water)
  if (s.tagWait > 0) { s.tagWait -= dt; if (s.tagWait <= 1e-9) { s.tagWait = 0; const to = s.tagTo ?? 1; s.tagTo = 1; s.velMod = Math.min(s.velMod ?? 1, to); } }   // (1.9.2 ITEM 23: a held slow lands — tag)
  if ((s.velMod ?? 1) < 1) { s.velMod = Math.min(1, s.velMod + TAG.recover * dt); wishspeed *= s.velMod; if (s.onGround) { const top = maxSpeed(input.weapon, input.scoped) * s.velMod, sp = Math.hypot(s.vx, s.vz); if (sp > top) { s.vx *= top / sp; s.vz *= top / sp; } } }   // tagged: slower, and no faster than that on the ground
  // Jumping: a fresh press only (CS2's sv_autobunnyhopping 0: holding the key never jumps again).
  const held = !!input.jump, press = input.jumpPress === undefined ? held && !s.jumpHeld : !!input.jumpPress; s.jumpHeld = held;
  // Ladders.
  s.ladderOff = Math.max(0, (s.ladderOff || 0) - dt);
  const lad = world?.ladders?.length && !s.ladderOff ? ladderAt(world.ladders, s, height) : null; let climbing = false;
  if (lad) { const L = input.look, lx = L ? +L[0] || 0 : 0, lz = L ? +L[1] || 0 : 0, p = input.pitch ?? 0, cp = Math.cos(p);
    // CS's ladder move: forward / back climbs — up, or down while looking down (past ~20°, eased over ~9° so it never
    // snaps) — at the full climb speed, strafing slides along the ladder, the part into it is dropped; no keys: hold on.
    // On the floor and not climbing up: just walking. The ladder's face: its thin side, toward you.
    const thinX = lad.maxX - lad.minX <= lad.maxZ - lad.minZ, cx = (lad.minX + lad.maxX) / 2, cz = (lad.minZ + lad.maxZ) / 2;
    let nx = thinX ? Math.sign(s.x - cx) || -lx : 0, nz = thinX ? 0 : Math.sign(s.z - cz) || -lz;
    // (the side climbed from holds while climbing on: going over the top from a hull's width out, the body passes the
    // ladder's plane before its feet clear the lip — taken for its other side, it climbed on up and flew over the ledge)
    if (s.onLadder && s.ladN) { if (thinX) nx = s.ladN; else nz = s.ladN; } s.ladN = thinX ? nx : nz;
    const fm = wx * lx + wz * lz, sm = wx * -lz + wz * lx, v = LADDER.climb;
    const up = Math.max(-1, Math.min(1, (p + .3) / .15));
    let vx = (lx * cp * fm + -lz * sm) * v, vy = fm * up * v, vz = (lz * cp * fm + lx * sm) * v; const into = vx * nx + vz * nz;
    if ((held || press) && !s.onGround) { s.vx = nx * LADDER.jumpOff; s.vz = nz * LADDER.jumpOff; s.vy = 0; s.ladderOff = .35; }
    else if (!(s.onGround && (wl < 1e-6 || vy <= 0))) { climbing = true; s.onGround = false;
      // Over the top (CS2): with the feet within a step of the ladder's top, pushing toward it carries you over the lip
      // onto the floor behind (the push into it is kept, with a little lift; the step-up lands you); lower down the push
      // into the ladder is dropped — you climb, never into the wall. Not where the ladder goes on (another piece over it)
      // or where a wall stands over its top (Nuke's Lobby: you get off sideways, as in CS2): the push there only took the
      // body up against the wall, out of the way off.
      const reach = (thinX ? lad.maxX - lad.minX : lad.maxZ - lad.minZ) / 2 + RAD + .05;
      const overTop = s.y > lad.y1 - MOVE.step && into < 0 && !ladderOn(world.ladders, lad) && !blocked(boxes, bounds, cx - nx * reach, cz - nz * reach, lad.y1, height, RAD);
      // (lifted to the lip and no higher, then carried level over it: from a hull's width out, leaving the ladder still
      // rising flew the body over the ledge)
      if (overTop) vy = Math.max(0, Math.min(Math.max(vy, v * .6), (lad.y1 + .02 - s.y) / dt)); else { vx -= nx * into; vz -= nz * into;
        // (and the body kept where CS2's hangs: a hull's half-width and a reach out from the ladder's face)
        const face = thinX ? (nx > 0 ? lad.maxX : lad.minX) : (nz > 0 ? lad.maxZ : lad.minZ), off = thinX ? (s.x - face) * nx : (s.z - face) * nz, vn = Math.max(-v, Math.min(v, (MOVE.hull + LADDER.reach - off) / dt)); vx += nx * vn; vz += nz * vn; }
      if (wl < 1e-6) vx = vy = vz = 0;
      s.vx = vx; s.vy = Math.max(-v, Math.min(v, vy)); s.vz = vz; } }
  s.onLadder = climbing;
  let vy0 = s.vy;
  if (climbing) { /* velocities set: no friction, acceleration or gravity this tick */ }
  else if (s.onGround && press) {
    // No bunny hopping (CS: sv_enablebunnyhopping 0): a jump trims horizontal speed to 1.1× the weapon's top speed.
    const sp = Math.hypot(s.vx, s.vz), cap = maxSpeed(input.weapon, input.scoped) * MOVE.bhop; if (sp > cap) { s.vx *= cap / sp; s.vz *= cap / sp; }
    s.vy = MOVE.jump * (100 - s.stamina) / 100; s.onGround = false; s.stamina = Math.min(STAMINA.max, s.stamina + STAMINA.jump * s.vy / HU);
    // v53 (jump-throw): the take-off itself — feet still on the floor, the impulse just given, before this tick's air
    // move and gravity — kept for a grenade released on this tick (moveTicks / pressThrow). s.jt: a Float64Array(8) the
    // clock gives the state (none: nothing kept).
    if (s.jt) { const J = s.jt; J[0] = 1; J[1] = s.x; J[2] = s.y; J[3] = s.z; J[4] = s.vx; J[5] = s.vy; J[6] = s.vz; J[7] = s.duck || 0; }
  }
  if (s.onGround) {
    // Friction, the stamina's slow-down (a landing's), then acceleration toward the wished direction (counter-strafing
    // stops you in a few ticks). v53: then Source's stop (CGameMovement::WalkMove: a ground speed under 1 u/s is 0) — a
    // player who has let go stands exactly still, so a "standing" throw carries nothing of the walk.
    const sp = Math.hypot(s.vx, s.vz);
    if (sp > 0) { const drop = Math.max(sp, MOVE.stopspeed) * MOVE.friction * dt, k = Math.max(0, sp - drop) / sp * (s.stamina > 0 ? Math.pow((100 - s.stamina) / 100, dt * STAMINA.ref) : 1); s.vx *= k; s.vz *= k; }
    accelerate(s, wx, wz, wishspeed, MOVE.accelerate, dt, Infinity, wishspeed > 0 ? accelScaleOf(input, wishspeed) : 0);
    if (s.vx * s.vx + s.vz * s.vz < STOP_SNAP * STOP_SNAP) s.vx = s.vz = 0;
  } else if (!climbing && swim) {
    // (b13 water, SDK WaterMove: sv_waterfriction 1, sv_wateraccelerate 10, no air cap; no keys: sinking at 60 HU/s, jump
    // held: swimming up — the vertical speed eased toward it at the water's acceleration, no gravity)
    const sp = Math.hypot(s.vx, s.vz); if (sp > 0) { const k = Math.max(0, sp - sp * SWIM.friction * dt) / sp; s.vx *= k; s.vz *= k; }
    accelerate(s, wx, wz, wishspeed, SWIM.accelerate, dt, Infinity);
    vy0 = s.vy; const want = held ? SWIM.up : -SWIM.sink; s.vy += (want - s.vy) * Math.min(1, SWIM.accelerate * dt);
  } else if (!climbing) {
    accelerate(s, wx, wz, wishspeed, MOVE.airaccelerate, dt, MOVE.aircap);
    vy0 = s.vy; s.vy -= MOVE.gravity * dt;
  }
  // Horizontal move (slide along walls), stepping up onto low boxes on the ground (in the air: STEP_TOP). A small corner
  // in the way nudges you aside (up to CORNER) instead of stopping you dead — paid back from the next moves along that
  // axis (s.owx / s.owz), so hugging a zig-zag wall is never faster than running; a wall at 45° (a staircase of boxes)
  // is slid along as Source's smooth wall (wallHit, s.wall).
  // (and for a moment after leaving a ladder: stepped off at its top, the body walks out of what wrapped its head)
  if (climbing) s.ladGrace = .75; else if (s.ladGrace) s.ladGrace = Math.max(0, s.ladGrace - dt);
  AIR = !s.onGround && !climbing && !(s.ladGrace > 0); STEP_TOP = AIR ? Math.max(s.y, groundAt(boxes, s.x, s.z, s.y, RAD) + MOVE.step) : Infinity;
  if (climbing || s.ladGrace > 0) { climbX = s.x; climbZ = s.z; climbLad = climbing ? lad : null; }
  // Along a staircase wall touched before (s.wall: its plane — the body still on it, the wall still behind it): the
  // velocity keeps clear of the plane (ClipVelocity each tick, as on Source's smooth wall) and the move goes along it in
  // one piece — never into the notches between its steps, so never bumped out of them at each step (the old jolt, ~11
  // times a second at a run). Off the plane (stepped away, or a first touch deep in a notch) the walls are as they are:
  // a plane guessed from a staircase's last steps never holds anyone off the open floor beside them.
  let moved = false;
  if (s.wall) { const dep = s.wc - (s.wnx * s.x + s.wnz * s.z);
    if ((AIR || s.onGround) && dep > -1e-6 && dep < STAIR && (s.wall === 2 ? planeBacked(boxes, bounds, s, dep, height) : inSteps(boxes, bounds, s.x, s.z, s.wnx, s.wnz, s.y, height))) {
      const vn = s.vx * s.wnx + s.vz * s.wnz; if (vn < 0) { s.vx -= s.wnx * vn; s.vz -= s.wnz * vn; }
      const mx = s.vx * dt, mz = s.vz * dt, e = Math.max(0, Math.min(dep + 1e-9, Math.hypot(mx, mz))), px = s.x + mx + s.wnx * e, pz = s.z + mz + s.wnz * e;
      if (!blockedBy(boxes, nh, bounds, px, pz, s.y, height)) { s.x = px; s.z = pz; moved = true; } }
    else s.wall = 0; }
  // Per axis: a flat wall takes the blocked part away (Source's clip against an axis-aligned plane, also at its end; pushed
  // straight into its end you never slide round it); a step of a staircase wall (stairSide) puts you on its plane.
  if (!moved) { let dx = s.vx * dt; if (s.owx) { if (s.owx * dx > 0) { const p = Math.sign(dx) * Math.min(Math.abs(dx), Math.abs(s.owx)); dx -= p; s.owx -= p; } else s.owx = 0; }
    if (!blockedBy(boxes, nh, bounds, s.x + dx, s.z, s.y, height)) s.x += dx;
    else if (hullOnly(boxes, nh, bounds, s.x + dx, s.z, s.y, height)) { const n = corner(boxes, nh, bounds, s, s.x + dx, s.z, 0, 1, s.vz, height); if (n) { s.x += dx; s.z += n; s.owz = n; } else s.vx = 0; }
    else { const k = Math.sign(dx), sz = stairSide(boxes, nh, bounds, s.x + dx, s.z, 0, 1, k, 0, s.y, height);
      if (sz && inSteps(boxes, bounds, s.x, s.z, -k, sz, s.y, height)) { if (!planeHit(boxes, nh, bounds, s, 0, k, dx, height, true)) wallHit(boxes, nh, bounds, s, s.x + dx, s.z, -k * Math.SQRT1_2, sz * Math.SQRT1_2, height, Math.abs(dx)); }
      else if (!planeHit(boxes, nh, bounds, s, 0, k, dx, height)) { const n = corner(boxes, nh, bounds, s, s.x + dx, s.z, 0, 1, s.vz, height); if (n) { s.x += dx; s.z += n; s.owz = n; } else s.vx = 0; } }
    let dz = s.vz * dt; if (s.owz) { if (s.owz * dz > 0) { const p = Math.sign(dz) * Math.min(Math.abs(dz), Math.abs(s.owz)); dz -= p; s.owz -= p; } else s.owz = 0; }
    if (!blockedBy(boxes, nh, bounds, s.x, s.z + dz, s.y, height)) s.z += dz;
    else if (hullOnly(boxes, nh, bounds, s.x, s.z + dz, s.y, height)) { const n = corner(boxes, nh, bounds, s, s.x, s.z + dz, 1, 0, s.vx, height); if (n) { s.z += dz; s.x += n; s.owx = n; } else s.vz = 0; }
    else { const k = Math.sign(dz), sx = stairSide(boxes, nh, bounds, s.x, s.z + dz, 1, 0, 0, k, s.y, height);
      if (sx && inSteps(boxes, bounds, s.x, s.z, sx, -k, s.y, height)) { if (!planeHit(boxes, nh, bounds, s, 1, k, dz, height, true)) wallHit(boxes, nh, bounds, s, s.x, s.z + dz, sx * Math.SQRT1_2, -k * Math.SQRT1_2, height, Math.abs(dz)); }
      else if (!planeHit(boxes, nh, bounds, s, 1, k, dz, height)) { const n = corner(boxes, nh, bounds, s, s.x, s.z + dz, 1, 0, s.vx, height); if (n) { s.z += dz; s.x += n; s.owx = n; } else s.vz = 0; } } }
  climbX = climbZ = NaN; climbLad = null; AIR = false; STEP_TOP = Infinity;
  // Vertical: fall / rise (the exact parabola: the tick's mean velocity, so a jump peaks at 57.0 HU at any tick), land
  // on the highest surface below, bump the head on ceilings. On the ground a step down keeps you on it; a head that
  // rises under you lifts you only if there is room over yours (else you stay put on it).
  // (v53 DETAILS, open-B#20 — the Overpass snag: on the ground, the body stays on the highest top its CS2 hull (MOVE.hull,
  // 16 HU half-width) still stands on, no higher than the feet — Source's hull rests on any floor under any part of it,
  // so it never sinks into a dip narrower than itself and meets the next step from the ledge it was on. Stepping UP and
  // the walls still use the map body radius RAD; in the air nothing changes.)
  let ground = groundBy(boxes, nh, s.x, s.z, s.y, s.onGround ? NaN : s.y); const y0 = s.y, onHead = HEAD;
  if (s.onGround && ground < s.y - EPS) { const hg = groundAt(boxes, s.x, s.z, s.y - MOVE.step, MOVE.hull); if (hg > ground && !(boxes.hull && boxes.hull(s.x, s.z, hg, hg + MOVE.step + EPS, hg + height - EPS) > 1e-6)) ground = hg; }   // (b15 nukevents: not onto a step where the hull's head would be in the real lines of a hull zone — blocked / hullDown)
  if (s.onGround) { if (s.y - ground > MOVE.step + EPS) s.onGround = false; else if (!(onHead && ground > s.y + EPS && blocked(boxes, null, s.x, s.z, ground, height, RAD))) s.y = ground; }
  if (!s.onGround) {
    const ny = s.y + (climbing ? s.vy : (vy0 + s.vy) / 2) * dt;
    const near = s.vy > 0 ? boxesNear(boxes, s.x - RAD, s.z - RAD, s.x + RAD, s.z + RAD, NC) : null;
    if (s.vy > 0 && (ceilingIn(near, near.length, s.x, s.z, s.y, ny, height, climbing ? lad : null) || headIn(nh, s.x, s.z, s.y, ny, height) || !climbing && hullUp(boxes, s, ny, height))) s.vy = 0;
    else s.y = ny;
    const g = groundBy(boxes, nh, s.x, s.z, Math.max(s.y, ground), y0);
    if (s.vy <= 0 && s.y <= g) { if (!climbing) { s.landed = 1; s.landSpeed = -s.vy / HU; s.landWet = !!world?.water && waterLevel(world.water, s.x, g, s.z, height) > 0;   /* (b13 water: SDK CheckFalling — landing in water costs no fall damage) */ s.stamina = Math.min(STAMINA.max, s.stamina + STAMINA.land * s.landSpeed); } s.y = g; s.vy = 0; s.onGround = true; s.lift = 0; }
  }
  return s;
}
// Fixed ticks: the movement always advances in steps of exactly 1/MOVE_HZ s whatever the frame rate, so the same keys
// make the same path at 30 and at 240 fps (a step per frame, or a frame cut into equal steps, made the feel depend on
// it). 128 a second (CS2's servers run 64 with sub-tick input; twice that keeps every result of the continuous rules —
// stop, counter-strafe, jump — within ~1 % with whole-tick input). moveFor: `dt` of it, the time left over (under a
// tick) carried in s.acc, the same input for every tick.
export const MOVE_HZ = 128, TICK = 1 / MOVE_HZ;
export function moveFor(s, input, world, dt) { s.acc = (s.acc || 0) + dt; while (s.acc >= TICK - 1e-9) { s.acc -= TICK; moveStep(s, input, world, TICK); } if (s.acc < 0) s.acc = 0; return s; }
// The game's clock (lab.js): ticks as moveFor, at most MAX_TICKS in a frame (a stall — the laptop waking, the tab coming
// back — drops the backlog instead of running a burst of catch-up ticks), and the body drawn between the last two ticks
// (clk.x / y / z / duck, by the time left over: smooth at any frame rate, one tick behind). Jump presses (pressJump, at
// the moment of the key or wheel event, in seconds on `now`'s clock) wait for the tick they fall in: a press between two
// ticks is never lost, and it jumps only if that tick starts on the ground (one in the air is spent there: no buffered
// jumps in CS2). Each tick's other input is the frame's. clk.landed / landSpeed: a landing in this frame and its speed;
// clk.lift: how far ducks in the air moved the feet this frame (the view keeps still: lab.js).
// v53 — a grenade's release (pressThrow, at the moment of the button's event, on the same clock as pressJump): the
// release state is the movement's, never the drawn camera's. Every tick moveTicks runs is kept in a short history
// (clk.hist, the last HIST ticks = 250 ms: its end moment, number, start and end state, a take-off on it), so a release
// registered late (weapons.js sees it in its next update; a grenade let go before its pin was out is released at the
// pin's moment) is still read off the tick it falls in. State machine of clk.rt / clk.thr:
//   none (rt NaN) → pressThrow(t) → waiting (the tick holding t, or the one after it, has not run yet) → resolved
//   (thr[0] = 1: lab.js takes it and sends the throw, then sets thr[0] = 0; rt back to NaN).
//   Resolved state: the tick holding t (end − TICK < t ≤ end), its start and end blended by the sub-tick fraction
//   f = 1 − (end − t) / TICK: feet, velocity (vertical 0 on the ground), duck. Jump-throw: a take-off (moveStep's s.jt)
//   whose jump press (its own moment, kept with the tick) is within CS2's window (b12: JT_PRE / JT_POST below; v53 had one CS2 tick, 1/64 s) before or
//   after the release — by the time between the two moments, so it does not depend on where they fall in the 128 Hz
//   grid; the release waits until the movement has run past t + JT_WIN for a jump after it — makes it one: the state is
//   then the take-off's: feet on the floor, the full jump impulse upward (MOVE.jump, 301.993 u/s × the stamina's share),
//   as CS2's jump and release on the same sub-tick give. So the bindable 'jumpthrow' (both at one moment) is always
//   exact, and a plain Space + release within a CS2 tick are too. A release older than the history: its oldest tick. A
//   clock without moments (now NaN): only a take-off on the release's own tick counts.
// thr: [ready, x, y (feet), z, vx, vy, vz, duck, f, jump, t, live (b13: CS2's deferred band — the live pose this long after the take-off, s; −1 none), send (b13: CS2's construction moment, s after the release: 7/64, or 7/64 + 0.1 when CS2 defers it)] (game units, s). Allocation-free (arrays made once per clock).
// b12 PHYSICS (nades) — CS2's jump-throw window (WEB: memorin.app/mechanics/jump-throw, CS2's server reverse-engineered,
// 59 replayed releases): a release from 7.6 ticks (64 Hz) before the jump to 12.2 ticks after it throws from CS2's latch
// (the pose 0.1 s after the jump — arena-nades.js cs2Release), whatever the moment in between: CS2 made jump-throws
// "reliable without any special scripting or binds (i.e., by jumping and quickly throwing a grenade)" (Valve, CS2 news
// "Side-stepping Skill", 2024-08-19). JT_PRE / JT_POST in seconds; GD's old window was one tick either way.
// b13 PHYSICS (lineups) — the rest of that page's table (WEB, same source): a release 0.6–7.6 ticks before the jump is
// deferred 0.1 s, then built from the latch (thr[12]: sent 7/64 + 0.1 s after the release). The release resolves at CS2's
// construction moment, 7 ticks after it (JT_WIN = THROW_DELAY): the jump must have been pressed by then — the table's
// −7.6 edge is in tick indices less the sub-tick phase, 7 ticks of real time with exact moments — so an ordinary throw
// goes out at CS2's 109 ms (it was 119, waiting the full 7.6) and the answer is the same at every frame rate. A release
// 7.6–13.4 ticks before the jump: CS2 defers it and builds it from the LIVE pose 0.2 s after the release, mid-jump —
// cs2Release a.jl (τ after the take-off) flies it; live input cannot know of a jump that comes after the construction
// moment, so here it stays a ground throw (thr[11] −1).
const JT_PRE = 7.6 / 64, JT_POST = 12.2 / 64, JT_WIN = 7 / 64, HIST = 32, HS = 25, TKO = 4, TS = 9;   // (b12: the last TKO take-offs kept apart from the 250 ms tick history — a release may come JT_POST after its jump and resolve JT_PRE later: clk.tko, TS each: tk, take-off x y z vx vy vz duck, the jump press's moment)   // (HS: one tick's entry — at, tk, start x y z vx vy vz duck, end x y z vx vy vz duck, jump, take-off x y z vx vy vz duck, the jump press's moment)
function resolveThrow(clk) {
  const rt = clk.rt, H = clk.hist, cnt = Math.min(clk.hn, HIST); if (rt !== rt || !cnt) return;
  const last = (clk.hn - 1) % HIST, lastAt = H[last * HS], lastTk = H[last * HS + 1]; let e = -1;
  if (lastAt !== lastAt) e = last;   // (a clock without moments: the newest tick)
  else { if (rt > lastAt) return;   // (its tick has not run yet)
    if (lastAt < rt + JT_WIN - 1e-9) return;   // (b13: waits to CS2's construction moment, 7 ticks after the release — THROW_DELAY — for a jump after it, so the throw is sent at CS2's 109 ms, not 119)
    for (let i = 0; i < cnt; i++) { const j = (clk.hn - 1 - i) % HIST; if (rt > H[j * HS] - TICK - 1e-12) { e = j; break; } }
    if (e < 0) e = (clk.hn - cnt) % HIST; }
  const o = e * HS, rk = H[o + 1];
  const T = clk.thr, at = H[o], f = at === at ? Math.max(0, Math.min(1, 1 - (at - rt) / TICK)) : 1;
  const K = clk.tko; let jo = -1, best = Infinity; if (K) for (let i = 0, nk = Math.min(clk.tkn || 0, TKO); i < nk; i++) { const q = ((clk.tkn - 1 - i) % TKO) * TS;   // the take-off whose press is nearest the release, within CS2's window (b13: JT_WIN — the construction moment — before the jump … JT_POST after it)
    const dj = at === at ? rt - K[q + 8] : K[q] === rk ? 0 : Infinity, gap = Math.abs(dj); if (dj > -JT_WIN - 1e-9 && dj <= JT_POST + 1e-9 && gap < best) { best = gap; jo = q; } }
  T[11] = -1; T[12] = 7 / 64;
  if (jo >= 0) { for (let k = 1; k <= 7; k++) T[k] = K[jo + k]; T[9] = 1; if (at === at && rt - K[jo + 8] <= -.6 / 64) T[12] = 7 / 64 + .1; }   // a jump-throw: the take-off's state (b13: released over 0.6 ticks before the jump, CS2 defers the throw 0.1 s and builds it then from the latch)
  else { for (let k = 0; k < 7; k++) T[1 + k] = H[o + 2 + k] + (H[o + 9 + k] - H[o + 2 + k]) * f; T[9] = 0; }
  T[8] = f; T[10] = rt; T[0] = 1; clk.rt = NaN; }
export function pressThrow(clk, t) { clk.thr ??= new Float64Array(13); clk.hist ??= new Float64Array(HIST * HS); clk.hn ??= 0; clk.rt = t; clk.thr[0] = 0; resolveThrow(clk); }
export const MAX_TICKS = 8;
export function createMoveClock() { return { acc: 0, alpha: 0, ticks: 0, q: new Float64Array(8), nq: 0, px: NaN, py: 0, pz: 0, pd: 0, x: 0, y: 0, z: 0, duck: 0, lift: 0, landed: 0, landSpeed: 0, rt: NaN, thr: new Float64Array(13), hist: new Float64Array(HIST * HS), hn: 0, tko: new Float64Array(TKO * TS), tkn: 0, jt: new Float64Array(8), kq: new Float64Array(KEYQ * 2), kn: 0, kb: 0 }; }
export function pressJump(clk, t) { if (clk.nq < clk.q.length) clk.q[clk.nq++] = t; else clk.q[clk.nq - 1] = t; }
// b11 feel (S1 — CS2's sub-tick movement keys): CS2 stamps every button change with its own moment and moves from that
// moment, where CS:GO (and GD before b11) used one set of keys for a whole command / frame: a key pressed late in a
// frame moved the ticks that ran BEFORE it (at 30 fps four 1/128 s ticks, 33 ms; at 60 fps two). pressKeys(clk, t, mask):
// the keys held right after a key event (MOVE_KEYS bits) at its moment t (seconds, `now`'s clock — the same as
// pressJump). moveTicks with input.sub (and input.fwd / input.rgt: the flat forward and right unit vectors of the frame's
// look) builds each tick's wish / walk / duck from the mask in force at that tick's moment — a change counts from the
// first tick whose moment is at or after it, exactly as jump presses do. No pending change: the frame's input.mask. At
// most KEYQ changes wait (an older one is folded in). Without input.sub nothing changes (the host, tests, noclip).
export const MOVE_KEYS = { w: 1, a: 2, s: 4, d: 8, walk: 16, duck: 32 }
const KEYQ = 32
export function pressKeys(clk, t, mask) { const q = clk.kq ??= new Float64Array(KEYQ * 2); clk.kn ??= 0; if (clk.kn >= KEYQ) { clk.kb = q[1]; q.copyWithin(0, 2); clk.kn = KEYQ - 1; } q[clk.kn * 2] = t; q[clk.kn * 2 + 1] = mask; clk.kn++; }
function keyWish(input, m) { const f = (m & 1 ? 1 : 0) - (m & 4 ? 1 : 0), r = (m & 8 ? 1 : 0) - (m & 2 ? 1 : 0); input.wish[0] = input.fwd[0] * f + input.rgt[0] * r; input.wish[1] = input.fwd[1] * f + input.rgt[1] * r; input.walk = !!(m & 16); input.duck = !!(m & 32); }
export function moveTicks(s, clk, input, world, dt, now = NaN) {
  clk.acc += dt; let n = Math.floor((clk.acc + 1e-9) / TICK); if (n > MAX_TICKS) { n = MAX_TICKS; clk.acc = n * TICK; }
  clk.lift = 0; clk.landed = 0; clk.landSpeed = 0; if (clk.px !== clk.px) { clk.px = s.x; clk.py = s.y; clk.pz = s.z; clk.pd = s.duck || 0; }
  const left = Math.max(0, clk.acc - n * TICK), J = clk.jt ??= new Float64Array(8), Hs = clk.hist ??= new Float64Array(HIST * HS); s.jt = J; clk.hn ??= 0;
  const sub = !!(input.sub && input.fwd && input.rgt && input.wish), w0 = input.wish?.[0], w1 = input.wish?.[1], wk = input.walk, dk = input.duck;   // (b11 feel S1: the frame's own keys, put back after the ticks)
  if (sub) { if (!(clk.kn > 0)) clk.kb = input.mask | 0; else if (clk.kb == null) clk.kb = 0; } else { clk.kn = 0; clk.kb = input.mask | 0; }   /* (b11 feel review: off — freeze time, a plant — the held keys stay current, so the first sub-tick frame after never starts from keys let go long before) */
  // b11 integrate: the ticks' moments on one steady grid (each TICK after the last one run), slewed a tenth of the way per
  // frame toward `now` − left: `now` is read some time into each frame while dt comes from the frame clock, so dating each
  // frame's ticks from `now` alone wobbled them by a few ms between frames (a key could wait TICK + 4 ms for its tick).
  // A gap of two ticks or more (a stall, the MAX_TICKS cap, the first frame) starts the grid again at `now`.
  // (A tick dated up to half the swing after `now`: a key in that gap counts one tick later — still within TICK + 4 ms.)
  let t0 = now - left - (n - 1) * TICK; if (n > 0 && t0 === t0) { const g = (clk.ta ?? NaN) + TICK; if (Math.abs(t0 - g) < 2 * TICK) t0 = g + (t0 - g) * .1; clk.ta = t0 + (n - 1) * TICK; }
  for (let i = 0; i < n; i++) { const at = t0 + i * TICK, tk = clk.ticks + i;   // this tick's moment on `now`'s clock (NaN: a press counts at the next tick); tk: its number
    let press = false, k = 0, pt = NaN; for (let j = 0; j < clk.nq; j++) { if (clk.q[j] > at) clk.q[k++] = clk.q[j]; else { press = true; pt = clk.q[j]; } } clk.nq = k;   // (pt: the press's own moment — jump-throws)
    input.jumpPress = press && !input.noJump; clk.px = s.x; clk.py = s.y; clk.pz = s.z; clk.pd = s.duck || 0;
    if (sub) { const q = clk.kq; let m = 0; for (let j = 0; j < clk.kn; j++) { if (q[2 * j] > at) { q[2 * m] = q[2 * j]; q[2 * m + 1] = q[2 * j + 1]; m++; } else clk.kb = q[2 * j + 1]; } clk.kn = m; keyWish(input, clk.kb); }   // (b11 feel S1: the keys at this tick's moment)
    const o = (clk.hn % HIST) * HS; Hs[o] = at; Hs[o + 1] = tk; Hs[o + 2] = s.x; Hs[o + 3] = s.y; Hs[o + 4] = s.z; Hs[o + 5] = s.vx; Hs[o + 6] = s.onGround ? 0 : s.vy; Hs[o + 7] = s.vz; Hs[o + 8] = s.duck || 0; J[0] = 0;   // (v53: this tick in the release history)
    moveStep(s, input, world, TICK);
    Hs[o + 3] += s.dy || 0; Hs[o + 9] = s.x; Hs[o + 10] = s.y; Hs[o + 11] = s.z; Hs[o + 12] = s.vx; Hs[o + 13] = s.onGround ? 0 : s.vy; Hs[o + 14] = s.vz; Hs[o + 15] = s.duck || 0; Hs[o + 16] = J[0]; if (J[0]) { for (let q = 1; q <= 7; q++) Hs[o + 16 + q] = J[q]; Hs[o + 24] = pt; const K = clk.tko ??= new Float64Array(TKO * TS); clk.tkn ??= 0; const ko = (clk.tkn % TKO) * TS; K[ko] = tk; for (let q = 1; q <= 7; q++) K[ko + q] = J[q]; K[ko + 8] = pt; clk.tkn++; } clk.hn++;   // (a take-off on it: jump-throws)
    if (s.dy) { clk.py += s.dy; clk.lift += s.dy; }
    if (s.landed) { s.landed = 0; clk.landed = 1; clk.landSpeed = Math.max(clk.landSpeed, s.landSpeed); } }
  input.jumpPress = undefined; if (input.noJump) clk.nq = 0;
  if (sub) { input.wish[0] = w0; input.wish[1] = w1; input.walk = wk; input.duck = dk; }
  clk.acc = left; clk.ticks += n; if (clk.rt === clk.rt) resolveThrow(clk); const a = clk.alpha = Math.min(1, left / TICK);   // (v53: a release waiting for its tick)
  clk.x = clk.px + (s.x - clk.px) * a; clk.y = clk.py + (s.y - clk.py) * a; clk.z = clk.pz + (s.z - clk.pz) * a; clk.duck = clk.pd + ((s.duck || 0) - clk.pd) * a;
  return clk;
}
// Shot inaccuracy from movement (CS2: accurate up to 34% of the gun's max speed, then rising; very wide in the air).
export function moveSpread(s, weapon, scoped = false) {
  if (!s) return 1;
  if (!s.onGround) return 6;
  const f = Math.hypot(s.vx, s.vz) / maxSpeed(weapon, scoped);
  return 1 + Math.max(0, (f - .34) / .66) * 4 * (weapon === 'sniper' ? 2 : 1) - (s.ducked ? .25 : 0);
}
// Host checks on the pose stream (lan/room.mjs, Global Defensive) — cheap: the host never runs this movement.
// poseGate: a body that moved faster than anyone can — over 2 × the knife's 250 HU/s since its last accepted pose (air
// strafing, ladder jump-offs and network bursts stay well inside; heights are never checked, so boosts, ladders and falls
// pass) — is refused: the host keeps its last accepted spot (as for the dead), and the allowance grows with the time
// since, so a teleport the host didn't hear of catches up in a second or two. A teleport the host made (its spawn,
// `spawn` = combat.spawnTo) or the client announced (`tp`, its teleport count: spawn picks, practice, test hooks) passes at
// once. The time between poses is the client's capture clock (`ct`, ms; robust to network bursts), never more than the
// host's own clock allows plus half a second, with a quarter unit to spare per pose (a unit and a half without that
// clock: arrival times bunch up). A sanity gate for broken or naively hacked clients, not anti-cheat.
export const POSE_GATE = { speed: 500 * HU, slack: .25, slackNoClock: 1.5, bank: .5 };
export function poseGate(g, x, z, ct, now, spawn = null, tp = 0) {
  let ok = !(g.at > 0) || tp !== g.tp || !!spawn && Number.isFinite(spawn.x) && spawn.at !== g.spawnAt && Math.abs(x - spawn.x) < 4 && Math.abs(z - spawn.z) < 4;
  if (!ok) { const dS = Math.max(0, (now - g.at) / 1000), clock = Number.isFinite(ct) && Number.isFinite(g.ct), d = clock ? Math.max(0, Math.min((ct - g.ct) / 1000, dS + POSE_GATE.bank)) : dS;
    ok = Math.hypot(x - g.x, z - g.z) <= POSE_GATE.speed * d + (clock ? POSE_GATE.slack : POSE_GATE.slackNoClock); }
  if (ok) { g.x = x; g.z = z; g.ct = ct; g.at = now; g.tp = tp; if (spawn && Number.isFinite(spawn.x) && Math.abs(x - spawn.x) < 4 && Math.abs(z - spawn.z) < 4) g.spawnAt = spawn.at; }   // (the spawn counts as taken only once the body is there: a pose from the old spot sent before the order arrived — one round trip — used to use it up, and the jump to the spawn was then refused for seconds)
  return ok;
}
// Fall damage on the host, from the pose stream: `land` = { n: the client's count of hard landings, v: the last one's
// speed, HU/s }. A new one costs fallDamage(v), its speed capped by the drop the host saw (from the highest the feet were
// in the last 3–6 s: a landing is never harder than the fall that made it — √(2·800·drop), with 15 % and 40 HU/s to spare
// for the poses' timing: our margin, not a CS2 value). Returns the damage (0: none).
export function fallCheck(st, land, fy, now, wet = false) {   // (b13 water — wet: the feet in water on the host's pose; SDK CheckFalling: a landing in water costs nothing)
  if (!Number.isFinite(fy)) return 0;
  if (!(now - (st.at ?? -Infinity) < 3000)) { st.hi0 = st.hi ?? fy; st.hi = fy; st.at = now; } else if (fy > st.hi) st.hi = fy;
  if (!land || !Number.isInteger(land.n)) return 0; if (st.n === undefined || land.n < st.n) { st.n = land.n; return 0; } if (land.n === st.n) return 0; st.n = land.n;
  const drop = Math.max(0, Math.max(st.hi, st.hi0 ?? st.hi) - fy) / HU, cap = Math.sqrt(2 * 800 * drop) * 1.15 + 40; st.hi = st.hi0 = fy;
  if (wet) return 0;
  return fallDamage(Math.min(+land.v || 0, cap));
}
