// Global Defensive 1.9.2 ITEM 14 — the third-person animation state every body is drawn and hit with.
//
// One rule, no three.js (the host loads it too): the walking / running / crouching cycle's phase, the direction moved
// relative to the legs, the walk ↔ run blend, the legs' own yaw (CS2's aim yaw layer: standing still the feet stay
// planted while the upper body turns with the look), in the air, on a ladder. The moving player's own page advances the
// phase from its own real velocity (the mover's, never a guess from snapshots) and sends it in its pose with that
// velocity and the legs' yaw (multiplayer.js `ga`); the host keeps them in its pose history (lag-comp.js) and bots get
// theirs from their own steps (arena-logic.js). Everybody then draws (cs2-agents.js) and hits (gd-hitboxes.js rayHit,
// combat-logic.js traceShot) the same pose at the same moment — CS2's server poses the hit boxes from the animated body.
//
// No foot sliding: CS2's world locomotion clips are authored in place (vnmclip m_rootMotion: zero, m_flAverageLinearVelocity
// 0), their feet moving under the body at their own pace; the game plays them at the rate that makes the planted foot
// keep pace with the ground. Measured from CS2's own clips (cs2_anims.glb, the agents' skeleton at true size: the median
// speed of the lowest 5 % of each foot's path over 480 samples a cycle; tests/gd-agent-anim.mjs re-measures it when the
// clips are on this computer): a walk's planted foot moves 93–114 HU/s, a run's 180–229, a crouch walk's 88 — not CS2's
// 130 / 250 / 85 movement speeds that GD played them at before 1.9.2 (a run's feet slid ~30 %). [CS2 clips, measured]
export const HU = 2.54 / 16.5;                            // game units per Hammer unit
// (1.9.4 AGENTS final) How old the limbs a body is drawn with may be (ms of its own clock): a body animated every other
// frame (far, out of view: gd-anim-lod.js) keeps them from the frame before; one whose drawn limbs are this old or older is
// animated on the frame it is drawn (multiplayer.js), and the host poses the hit capsules' limbs at the moment a hit names
// (action.as) up to this far before the moment seen (lag-comp.js AS_MS) — one number, so every skipped frame's moment is
// one the host accepts (they were 120 and 100: at 17-20 fps every skipped frame's limbs were 100-118 ms old and ignored).
export const DRAWN_MS = 120;
export const DIR8 = Object.freeze(['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw']);
// Each gait's clip length (s: CS2 vnmclip m_flDuration, the same for rifle, pistol and knife) and its planted foot's
// speed per direction (HU/s, DIR8 order).
export const GAIT = Object.freeze({
  walk: Object.freeze({ dur: 1.0, hu: Object.freeze([108.5, 106.1, 102.0, 93.3, 114.1, 111.7, 100.3, 95.5]) }),
  run: Object.freeze({ dur: 0.7333, hu: Object.freeze([196.8, 187.2, 187.1, 229.0, 193.9, 225.0, 179.7, 219.5]) }),
  crouch: Object.freeze({ dur: 0.8, hu: Object.freeze([88.3, 87.8, 87.8, 88.1, 87.9, 87.8, 88.5, 88.0]) }),
});
// Blend anchors (game units/s): the walk clip at CS2's walk speed, the run clip from the run speed up (CS2 sv_walkspeed
// 130 [WEB] / the knife's 250); the body counts as moving in full from 4 u/s (26 HU/s), standing below (as before 1.9.2).
export const WALK = 130 * HU, RUN = 250 * HU, MOVING = 4;
// The legs' yaw (aim yaw layer) [GD]: standing still the feet keep their facing while the look turns, up to LEG_MAX
// (rad) either way, then they are dragged along; moving, on a ladder or in the air they turn back under the look at
// LEG_BACK /s. CS2's own limit is in its animation graph, not in the install's text files; 45° is GD's.
export const LEG_MAX = Math.PI / 4, LEG_BACK = 8;
// A ladder's climb cycle: CS2's ladder clip (<class>/ladder: ladder_facing_fast_<class>, 1.6 s, in place) moves each foot
// 24 HU up and down once a cycle [CS2 clip, measured]: one cycle per 24 HU climbed — but at most LADDER_RATE cycles a
// second [GD]: GD climbs at 200 HU/s (8 cycles a second would be a blur of limbs).
export const LADDER_CYCLE = 24 * HU, LADDER_RATE = 2.5;
const MV_GROUND = 8, MV_LADDER = 32;                      // (gd-step-state.js MV.ground / MV.ladder: not imported — no cycle)
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
export const wrapPhase = p => { p %= 1; return p < 0 ? p + 1 : p; };
// The way a body moves relative to where its legs face, as two of the eight directions and the blend between them, and
// how much it walks, runs, moves. vx / vz: world velocity (units/s); yaw: the legs' facing (the look's yaw + the legs'
// offset: forward is (−sin yaw, −cos yaw), cs2-agents' −z). → out { sp, i0, i1, f, moving, run }.
export function gaitOf(vx, vz, yaw, out) { GA[0] = +vx || 0; GA[1] = +vz || 0; GA[2] = +yaw || 0; return gaitOfA(GA, out); }
// (1.9.4 AGENTS round 9) The same from a typed array [vx, vz, yaw] — gd-hitboxes' hot path: the doubles a caller computes
// and passes to a call V8 does not inline are boxed (16 bytes each), a typed array's are not.
const GA = new Float64Array(3);
export function gaitOfA(A, out) {
  const vx = A[0], vz = A[1], sp = Math.sqrt(vx * vx + vz * vz), c = Math.cos(A[2]), s = Math.sin(A[2]);
  const fwd = -vx * s - vz * c, right = vx * c - vz * s, dirA = Math.atan2(right, fwd);
  let k = (dirA / (Math.PI / 4) + 8) % 8, i0 = Math.floor(k) % 8, i1 = (i0 + 1) % 8, f = k - Math.floor(k); if (!(sp > .5)) { i0 = 0; i1 = 1; f = 0; }
  out.sp = sp; out.i0 = i0; out.i1 = i1; out.f = f; out.moving = Math.min(1, sp / MOVING); out.run = Math.min(1, Math.max(0, (sp - WALK) / (RUN - WALK)));
  return out;
}
// Units a gait's clip covers in one cycle in the blended direction.
const cycleLen = (g, o) => (GAIT[g].hu[o.i0] * (1 - o.f) + GAIT[g].hu[o.i1] * o.f) * HU * GAIT[g].dur;
// Cycles a second for that gait blend (crouched: the crouch walk) — the rate at which the planted foot keeps pace.
export function cycleRate(o, crouched) {
  if (!(o.sp > 0)) return 0;
  return crouched ? o.sp / cycleLen('crouch', o) : (1 - o.run) * o.sp / cycleLen('walk', o) + o.run * o.sp / cycleLen('run', o);
}
// The moving player's own state, advanced each frame from its real movement (lab.js → multiplayer.js `ga`).
// st { gp: phase 0..1, ly: legs' yaw offset (rad), yaw: the look's yaw last step }. vy: vertical speed (ladder),
// mv: the mover's state bits (gd-step-state.js; undefined: on the ground).
const GO = { sp: 0, i0: 0, i1: 1, f: 0, moving: 0, run: 0 };
export function createGait() { return { gp: 0, ly: 0, yaw: NaN, vx: 0, vz: 0 }; }
export function stepGait(st, dt, vx, vz, vy, yaw, crouched, mv) {
  st.vx = +vx || 0; st.vz = +vz || 0; if (!(dt > 0)) return st; dt = Math.min(dt, .25); yaw = +yaw || 0;
  const onLadder = Number.isInteger(mv) && (mv & MV_LADDER) !== 0, inAir = Number.isInteger(mv) && !onLadder && (mv & MV_GROUND) === 0;
  // the legs' yaw: kept planted while standing (the look turns away from them), else back under the look
  if (Number.isFinite(st.yaw)) st.ly = wrap(st.ly - wrap(yaw - st.yaw)); st.yaw = yaw;
  gaitOf(vx, vz, yaw + st.ly, GO);
  if (onLadder || inAir || GO.moving > .5) st.ly *= Math.exp(-dt * LEG_BACK);
  st.ly = Math.max(-LEG_MAX, Math.min(LEG_MAX, st.ly)); if (Math.abs(st.ly) < 1e-4) st.ly = 0;
  // the cycle: on a ladder by the climb, in the air held, else at the planted foot's pace
  if (onLadder) st.gp = wrapPhase(st.gp + dt * Math.min(LADDER_RATE, Math.abs(+vy || 0) / LADDER_CYCLE));
  else if (!inAir) st.gp = wrapPhase(st.gp + dt * cycleRate(GO, !!crouched));
  return st;
}
// The pose's wire form: [phase, vx, vz, legs' yaw] rounded (multiplayer.js) — and the host's check of one (lan/room.mjs):
// numbers in range or null.
export const gaWire = st => [Math.round(wrapPhase(+st.gp || 0) * 1000) / 1000 % 1, Math.round((+st.vx || 0) * 100) / 100, Math.round((+st.vz || 0) * 100) / 100, Math.round((+st.ly || 0) * 1000) / 1000];
export const GA_VMAX = 600 * HU;                          // (faster than anyone moves — the host's 500 HU/s gate — clamped)
export function gaCheck(v) {
  if (!Array.isArray(v) || v.length !== 4 || !v.every(Number.isFinite)) return null;
  const sp = Math.hypot(v[1], v[2]), k = sp > GA_VMAX ? GA_VMAX / sp : 1;
  return [wrapPhase(v[0]), Math.round(v[1] * k * 100) / 100, Math.round(v[2] * k * 100) / 100, Math.max(-LEG_MAX, Math.min(LEG_MAX, v[3]))];
}
// Between two poses (k 0..1): the phase the short way round the cycle, forward (a cycle never runs backwards).
export function lerpPhase(a, b, k) { const d = wrapPhase(b - a); return wrapPhase(a + (d > .5 ? d - 1 : d) * k); }
// The body's animation state for the hit test / the drawn agent: from a pose's `ga` and mover bits. → out
// { gp, vx, vz, ly, air, lad, on } (on: false — no state sent: the still pose, as before 1.9.2).
export function animOf(ga, mv, out) {
  out.on = Array.isArray(ga) && ga.length === 4; if (!out.on) { out.gp = 0; out.vx = 0; out.vz = 0; out.ly = 0; out.lad = false; out.air = false; return out; }   // (the keys in the same order either way: one object shape — rayHit reads a state's doubles without boxing only while it sees few shapes)
  out.gp = +ga[0] || 0; out.vx = +ga[1] || 0; out.vz = +ga[2] || 0; out.ly = +ga[3] || 0;
  out.lad = Number.isInteger(mv) && (mv & MV_LADDER) !== 0; out.air = Number.isInteger(mv) && !out.lad && (mv & MV_GROUND) === 0; return out;
}
// The class of locomotion clips an item walks with (cs2-agents.js makeAgent / animator setGun): a pistol the pistol's,
// a knife, grenade or the bomb the knife's, anything else the rifle's.
const KNIFE_ID = /knife|karambit|butterfly|stiletto|^m9$|^(bayonet|skeleton|talon|flip|nomad)$/, ITEMS = new Set(['he', 'flash', 'smoke', 'molotov', 'c4', 'incendiary', 'incgrenade', 'decoy']);
export const locoClassOf = (id, isPistol) => !id ? 'knife' : KNIFE_ID.test(id) || ITEMS.has(id) ? 'knife' : isPistol ? 'pistol' : 'rifle';
// Between two poses' `ga` (k 0..1) with the mover bits of the pose nearer (k < .5: the first — as lag-comp.js's crouch):
// the state a body is drawn and hit with at that moment. → out (as animOf).
export function animBetween(a, b, k, mva, mvb, out) {
  const okA = Array.isArray(a) && a.length === 4, okB = Array.isArray(b) && b.length === 4;
  if (!okA || !okB) return animOf(okB && k >= .5 || !okA ? b : a, k < .5 ? mva : mvb, out);
  animOf(a, k < .5 ? mva : mvb, out); out.gp = lerpPhase(+a[0] || 0, +b[0] || 0, k); out.vx = a[1] + (b[1] - a[1]) * k; out.vz = a[2] + (b[2] - a[2]) * k; out.ly = a[3] + (b[3] - a[3]) * k; return out;
}

// ── 1.9.4 AGENTS: the body's crouch amount and its reload / plant, shared by the drawn agent and its hit capsules ──
// How far ducked: CS2 moves the eye from 64.06 HU over the feet standing to 46.05 HU ducked (arena-move.js EYE_GD) over the
// duck, and poses the body with the same duck amount — so the hit capsules go down with the eye, not all at once. Every
// pose carries its eye's height over the feet (lan/room.mjs `ey`, game units); between two poses it is interpolated with
// the place (lag-comp.js at, multiplayer.js place). → 0 standing … 1 ducked; NaN without an eye height (then the pose's
// crouch bit, as before).
export const EYE_STAND = 64.0626 * HU, EYE_DUCK = 46.045 * HU;
export const duckOf = ey => Number.isFinite(ey) ? Math.max(0, Math.min(1, (EYE_STAND - ey) / (EYE_STAND - EYE_DUCK))) : NaN;
// The feet of a pose as every page draws its body (multiplayer.js) — and so where the shooter's own hit capsules stand
// (lab.js shootTargets): the feet it names (fy: a player's own, from its mover), else its eye less its own eye height
// (ey: a bot's pose has no fy — the host's rule for it, combat-logic poseFeet), else the old guess (the hall's eye, 9.7 /
// 5.9 crouched). Before, a pose without fy took the guess even with ey: bots (eye 64.0626 HU = 9.86) were drawn, and
// traced by the shooter, 1.05 HU above where the host has their feet — a bullet at a capsule's edge was one hit group on
// the shooter's page and another on the host (a play run on 1.9.4: 1 hit in 10 judged differently; measured 8 of 137).
export const drawnFeet = q => Number.isFinite(q.fy) ? q.fy : Math.max(0, q.y - (Number.isFinite(q.ey) ? q.ey : q.crouched ? 5.9 : 9.7));
// A reload's start, from the pose stream both the host (lag-comp.js record) and every page (multiplayer.js) read: the
// first pose whose reload-start number (shot.rs; bots and older clients: shot.r) differs from the one before starts a
// reload of the item then in hand, at that pose's own moment; another item in hand (a switch breaks a reload off, as
// CS2) or a shot (a shotgun's shell reload broken off by firing) ends it; a new number while one is under way (a shotgun's
// next shell) is the same reload. state: { k, n, w, rl } kept per body; the
// returned stamp (NaN: none) is stored with the pose. A body's first pose starts nothing.
export function reloadStep(state, s, shot, weapon) {
  const k = Number.isInteger(shot?.rs) ? 'rs' + shot.rs : Number.isFinite(shot?.r) ? 'r' + shot.r : null, n = Number.isFinite(shot?.n) ? shot.n : null, w = typeof weapon === 'string' ? weapon : null;
  if (Number.isFinite(state.rl) && (w !== state.w || (n !== null && state.n !== undefined && n !== state.n))) state.rl = NaN;
  if (state.k !== undefined && k !== null && k !== state.k && !Number.isFinite(state.rl)) { state.rl = s; state.w = w; }   // (a shotgun numbers every shell: still the one reload, as multiplayer.js draws it)
  if (k !== null) state.k = k; if (n !== null) state.n = n; if (state.rl === undefined) state.rl = NaN; return state.rl;
}
// Seconds into the reload at moment t (the reload stamp of the newer of the two poses around t: none until it starts).
export const sinceStamp = (rl, t) => Number.isFinite(rl) && Number.isFinite(t) && t >= rl ? (t - rl) / 1000 : NaN;
// The planter's clip: the round's plant (combat round.plant: by, start on the host's clock) — seconds into it at the host
// moment `now`; just planted (round.planted: by, at), the clip's last moments on from PLANT_S (it fades back into the hold
// as it ends: drawn and hit alike); NaN when this body is not the planter.
export const PLANT_S = 3.2;   // (arena-defuse.js DEFUSE.plantMs: CS2's 3.2 s — tests/gd-hitboxes-acts.mjs checks they agree)
export const plantT = (round, key, now) => !Number.isFinite(now) ? NaN : round?.plant && round.plant.by === key && Number.isFinite(round.plant.start) ? Math.max(0, (now - round.plant.start) / 1000)
  : round?.planted && round.planted.by === key && Number.isFinite(round.planted.at) && now >= round.planted.at && now - round.planted.at < 300 ? PLANT_S + (now - round.planted.at) / 1000 : NaN;
// (1.9.4 AGENTS round 2) The draw and the shot, from the pose stream as the reload is — so the drawn agent (cs2-agents.js
// drT / shT) and the host's hit capsules (gd-hitboxes.js: the file's acts.upper samples) play the same clip at the same
// moment. A draw starts at the first pose with another item in hand (a body's first pose starts nothing: joined,
// respawned — holding it already); a shot clip at the first pose whose shot number (shot.n; a knife's swing: shot.k)
// differs from the one before — a shot within SHOT_GAP of the clip's start is the same clip (the arms kick once per
// 0.2 s of a spray, as the agent played it before 1.9.4); a switch ends a shot clip. state: { w, n, k, dw, sh } kept
// per body; dw / sh: the stamps (NaN: none) stored with the pose. Allocation-free.
export const SHOT_GAP = 200;   // ms
export function oneStep(state, s, shot, weapon) {
  const w = typeof weapon === 'string' ? weapon : null, n = Number.isFinite(shot?.n) ? shot.n : null, k = Number.isInteger(shot?.k) ? shot.k : null;
  if (state.dw === undefined) { state.dw = NaN; state.sh = NaN; }
  if (state.w !== undefined && w !== state.w) { state.dw = s; state.sh = NaN; }
  else if ((n !== null && state.n !== undefined && n !== state.n) || (k !== null && state.k !== undefined && k !== state.k)) { if (!(s - state.sh <= SHOT_GAP)) state.sh = s; }
  state.w = w; if (n !== null) state.n = n; if (k !== null) state.k = k;
}
// The defuser's clip: seconds into the round's defuse (round.defuse: by, start on the host's clock) at the host moment
// `now`; NaN when this body is not defusing. (CS2's defuse/enter, then defuse/loop for as long as it lasts — standing,
// or crouched when ducked: cs2-agents.js, gd-hitboxes.js.)
export const defuseT = (round, key, now) => Number.isFinite(now) && round?.defuse && round.defuse.by === key && Number.isFinite(round.defuse.start) ? Math.max(0, (now - round.defuse.start) / 1000) : NaN;
// (1.9.4 AGENTS final) A plant or a defuse let go of (the key released, a step, a look away — arena-defuse.js stopPlant /
// stopDefuse leave round.pc / round.dc: { by, at — the host's moment, t — seconds into the clip then }): its clip stays
// where it stopped and fades out over LET_GO, drawn (cs2-agents timedClips) and hit (gd-hitboxes pickAct) alike — it
// popped to standing in one frame (rounds 8–9), the head 20–30 HU in a frame. → seconds since it was let go of (NaN:
// none, another body's, or over); the clip's own moment is rec.t.
export const LET_GO = .15;
export const cancelT = (rec, key, now) => rec && rec.by === key && Number.isFinite(rec.at) && Number.isFinite(now) && now >= rec.at && now - rec.at < LET_GO * 1000 ? (now - rec.at) / 1000 : NaN;
// Which of a draw (dr) and a shot clip (sh) — seconds since each began, NaN / negative: none — plays over the hold: the one
// begun last (1 the draw, 2 the shot, 0 neither). The drawn agent and the hit capsules both ask this.
export const newerOne = (dr, sh) => dr >= 0 ? (sh >= 0 && sh < dr ? 2 : 1) : sh >= 0 ? 2 : 0;
// The thrower's clip: seconds since this body's newest grenade left its hand (combat nades: by — the thrower's name as the
// host keeps it, at — the host's moment of the release) at the host moment `now`; NaN when none within THROW_KEEP. CS2's
// nade/throw (crouched: nade/throw_crouch) is played from the release on, as before 1.9.4 when the grenade was seen —
// now on the host's clock, so the drawn thrower and his hit capsules play the same moment. Allocation-free.
export const THROW_KEEP = 2;   // s (longer than the clip, 1.13 s)
export function throwT(nades, name, now) {
  if (!Array.isArray(nades) || !Number.isFinite(now)) return NaN; const by = String(name || '').slice(0, 40); let best = NaN;
  for (let i = nades.length - 1; i >= 0; i--) { const g = nades[i]; if (!g || g.by !== by || !Number.isFinite(g.at)) continue; const t = (now - g.at) / 1000; if (t >= 0 && t < THROW_KEEP && !(t >= best)) best = t; }
  return best;
}
// Which of a draw (dr), a shot clip (sh) and a throw (th) — seconds since each began, NaN / negative: none — plays over
// the hold: the one begun last (1 the draw, 2 the shot, 3 the throw, 0 none; a tie: the throw). A switch after a throw
// (the next grenade, the gun) draws it from its own pose on, over the throw's end. The drawn agent and the capsules both ask.
export const newestOf = (dr, sh, th) => th >= 0 && !(dr >= 0 && dr < th) && !(sh >= 0 && sh < th) ? 3 : newerOne(dr, sh);
// (1.9.4 AGENTS round 6) A bot's eye over its feet (its pose's `ey`, arena-logic botRoster): CS2 forces a planter's duck, so
// a planting bot goes down at the duck speed (arena-move DUCK.speed: 8 a second — fully down in 1/8 s) from the plant's
// start and back up as fast once it is planted; standing otherwise (bots never crouch). Players send their own eye; with a
// bot's every page draws its duck from the same number its hit capsules take (duckOf) — before, a bot rose from the plant
// by an easing of its own on each page while its capsules stood at once (the head up to 11.5 HU off for 4–5 frames).
export const BOT_DUCK_RATE = 8;
export function botEye(round, key, now) {
  if (!Number.isFinite(now)) return EYE_STAND; let d = 0;
  if (round?.plant && round.plant.by === key && Number.isFinite(round.plant.start)) d = Math.min(1, Math.max(0, (now - round.plant.start) / 1000 * BOT_DUCK_RATE));
  else if (round?.planted && round.planted.by === key && Number.isFinite(round.planted.at)) d = Math.max(0, Math.min(1, 1 - (now - round.planted.at) / 1000 * BOT_DUCK_RATE));
  return EYE_STAND + (EYE_DUCK - EYE_STAND) * d;
}
// (1.9.4 AGENTS round 6) A draw, a shot's kick or a throw begun before the defuse did gives way to it (CS2's defuse clip
// takes the body from its start; nobody fires while defusing — a held trigger fires once E is let go): t, seconds since
// that clip began; df, seconds into the defuse (NaN / negative: none) → t, or NaN when it began before the defuse. One
// begun during the defuse (a switch, a throw) still plays over it. The drawn agent and the hit capsules both ask this —
// the AWP's shot clip, fired as E was let go, came back over the next crouched defuse on the host's page.
export const beforeDefuse = (t, df) => df >= 0 && t > df ? NaN : t;
// (1.9.4 AGENTS round 8) The jump's take-off and the landing, from the pose stream as the reload is — so the drawn agent
// (cs2-agents.js: CS2's jump clip from the take-off, the in-air pose easing in, the landing's knee dip and the air pose
// easing out) and the hit capsules (gd-hitboxes.js animPoseNow: the file's jump and dip samples) pose the same moment.
// Before, the capsules took the in-air pose at once at the take-off and the standing pose at once on landing, while the
// drawn body eased: the head 2.5 HU off at the take-off and 4.2 HU on landing. The in-air bit flips half way between a
// ground pose and an air pose (animBetween: the nearer pose's bits) — that moment is the stamp. state: { air, s, ja, ld }
// per body; ja / ld (NaN: none) are stored with the pose. A body's first pose starts nothing. Allocation-free.
export function airStep(state, s, mv) {
  const air = Number.isInteger(mv) && (mv & MV_LADDER) === 0 && (mv & MV_GROUND) === 0;
  if (state.air !== undefined && Number.isFinite(state.s)) { if (air && !state.air) state.ja = (state.s + s) / 2; else if (!air && state.air) state.ld = (state.s + s) / 2; }
  if (state.ja === undefined) { state.ja = NaN; state.ld = NaN; } state.air = air; state.s = s; return state;
}
// The jump state at moment t from the nearer pose's stamps (q.ja / q.ld, ms) into an (an.air already set): an.ja seconds
// since the take-off (in the air), an.ld since the landing (on the ground), an.at the last jump's time in the air (NaN: none).
export function airAt(an, q, t) {
  an.ja = an.air ? sinceStamp(q?.ja, t) : NaN; an.ld = !an.air && !an.lad ? sinceStamp(q?.ld, t) : NaN;
  an.at = Number.isFinite(q?.ja) && Number.isFinite(q?.ld) && q.ld > q.ja ? (q.ld - q.ja) / 1000 : NaN; return an;
}
// The weights both draw with (cs2-agents.js and gd-hitboxes.js — the same numbers): AW.aw the in-air pose / jump clip's
// share of the legs, AW.jt seconds into the jump clip (9: past it — the in-air pose), AW.dip the landing knee dip's
// (CS2's crouch idle legs, 0.45 at the touch-down, gone in 0.25 s), standing (crouched: none, as the drawn body —
// its crouch legs). The air pose eases in at e^(−15 t) from the take-off and out at the same rate from the landing, from
// where the jump left it. an.aw / an.dw (finite): set outright (tools/import-cs2-sleeves.mjs samples the clips alone).
export const AIR_RATE = 15, DIP_W = .45, DIP_S = .25;
export function airWeights(an, AW) {
  AW.aw = 0; AW.jt = 9; AW.dip = 0; if (!an || an.lad) return AW;
  if (an.air) { const ja = an.ja; AW.jt = ja >= 0 ? ja : 9; AW.aw = ja >= 0 ? 1 - Math.exp(-AIR_RATE * ja) : 1; }
  else { const ld = an.ld; if (ld >= 0) { const A = an.at >= 0 ? 1 - Math.exp(-AIR_RATE * an.at) : 1; AW.aw = A * Math.exp(-AIR_RATE * ld); if (ld < DIP_S) AW.dip = DIP_W * (1 - ld / DIP_S); } }
  if (Number.isFinite(an.aw)) AW.aw = an.aw; if (Number.isFinite(an.dw)) AW.dip = an.dw; return AW;
}
