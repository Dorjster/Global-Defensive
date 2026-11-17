// Global Defensive 1.9.2 — a silent Shift-walk (the owner's ITEM 6: "others must hear no footsteps; your own client plays
// at most CS2's quiet local walk sound if CS2 has one, otherwise nothing").
//
// Before 1.9.2 others' footsteps, landings, ladder rungs and water splashes were GUESSED from the snapshots of a body
// (gd-sounds.js stepDue: its speed over 250 ms, a "peek" over 160 HU/s in 125 ms; multiplayer.js: a fall faster than
// ~78 HU/s between two snapshots over a floor sampled in coarse columns). Jittery stamps made a 130 HU/s walk read as a
// 160 HU/s peek, a step-down on stairs (the feet snapping 18 HU in one tick) read as a fall and a landing, a ramp's
// coarse floor read as a climb (ladder rungs). Now the mover says what it is doing — CS2 decides footsteps from the
// player's own movement state on the server (mp_footsteps_serverside 1) — and the host checks it:
//   mv bits: moving (fast enough to be heard on what you are on: over 135 HU/s on the ground, over 40 HU/s climbing a
//   ladder), walking (Shift held), ducked (the crouched hull), ground (standing on a floor, not on a ladder), landed (a
//   landing from the air since the last pose: never a step-down snap, which never leaves the floor), ladder (on one).
// A step is heard only for moving + ground and none of walking, ducked, ladder; a rung for moving + ladder, not walking;
// going in or out of water is quiet while walking or ducked; a landing (the host's count lc) always.
const HU = 2.54 / 16.5;
export const MV = Object.freeze({ moving: 1, walking: 2, ducked: 4, ground: 8, landed: 16, ladder: 32 });
export const MV_MASK = 63;
export const STEP_SPEED = 135 * HU, LADDER_SPEED = 40 * HU;   // units/s: CS2's step rule (GAME-RULES 10.2) and GD's rung rule
// The host's check (HU/s, ms): a quiet bit (walking / ducked / ladder) is dropped when the body has moved faster than
// `quiet` over at least `win` ms, once the bit has been held `grace` ms (the slow-down from a 250 HU/s run to a 130 HU/s
// walk: friction 5.2/s takes ~0.12 s; plus the measuring window). 190, not 135: a walk pushed into a wall at 45° slides
// along it at up to 130·√2 ≈ 184 HU/s in GD's movement (arena-move.js accelerate; measured 177 HU/s walking down Nuke's
// ramp against its side wall) — a run is 250. Faster than `loud` sets the moving bit whatever it said. A claimed flight
// longer than `air` ms whose feet fell less than `fall` HU over the last 0.5 s is a floor (no step hidden by "in the
// air"): a real flight that long falls at least ~350 HU in those 0.5 s (gravity 800 HU/s², even from a jump's 302 HU/s
// up), while running down the steepest stairs or ramp (≤ 45°) at 250 HU/s drops under ~190 HU. [GD]
export const MV_HOST = Object.freeze({ quiet: 190, loud: 150, grace: 400, win: 250, air: 1500, fall: 250 });

// The mover's bits from its movement state (arena-move.js createMoveState: vx, vz, vy, onGround, onLadder, ducked) and
// whether walk is held. `landed`: a landing happened since the last pose.
export function moveBits(s, walk, landed = false) {
  if (!s) return 0; const lad = !!s.onLadder, v = lad ? Math.abs(s.vy || 0) : Math.hypot(s.vx || 0, s.vz || 0);
  return (v > (lad ? LADDER_SPEED : STEP_SPEED) ? MV.moving : 0) | (walk ? MV.walking : 0) | (s.ducked ? MV.ducked : 0) | (s.onGround && !lad ? MV.ground : 0) | (landed ? MV.landed : 0) | (lad ? MV.ladder : 0);
}
export const stepAudible = mv => (mv & (MV.moving | MV.ground | MV.walking | MV.ducked | MV.ladder)) === (MV.moving | MV.ground);
export const ladderAudible = mv => (mv & (MV.moving | MV.ladder | MV.walking)) === (MV.moving | MV.ladder);
export const quietMove = mv => (mv & (MV.walking | MV.ducked)) !== 0;

// The host (lan/room.mjs /api/pose): the pose's bits checked against the body's own path. st: kept per player. x, z: the
// pose (units); fy: its feet (units, may be NaN); ct: the sender's clock (ms, may be NaN: the host's now is used);
// crouched: the pose's crouch. Returns the bits to send on (landed taken out: counted in st.lc, which goes out as lc).
export function hostMoveBits(st, mv, x, z, fy, ct, now, crouched) {
  let b = Number.isInteger(mv) ? mv & MV_MASK : MV.ground; const t = Number.isFinite(ct) ? ct : now;
  if (!crouched) b &= ~MV.ducked;   // (a crouch's silence only with the crouch the others see)
  const q = st.q ??= []; if (q.length && t < q[q.length - 4]) q.length = 0;   // (a new clock: a reload, a rejoin)
  q.push(t, x, z, Number.isFinite(fy) ? fy : NaN); if (q.length > 4 * 24) q.splice(0, q.length - 4 * 24);
  let v = NaN, fy0 = NaN; for (let i = q.length - 8; i >= 0; i -= 4) { const dt = t - q[i]; if (v !== v && dt >= MV_HOST.win) v = Math.hypot(x - q[i + 1], z - q[i + 2]) / HU / (dt / 1000); if (dt >= 500) { fy0 = q[i + 3]; break; } }
  if (v > MV_HOST.loud) b |= MV.moving;   // (moving that fast is heard on the ground, whatever the bit said)
  const quiet = b & (MV.walking | MV.ducked | MV.ladder);
  if (quiet) { if (st.qt === undefined) st.qt = t; } else st.qt = undefined;
  if (quiet && v > MV_HOST.quiet && t - st.qt > MV_HOST.grace) { b &= ~(MV.walking | MV.ducked | MV.ladder); b |= MV.ground; }
  if (b & (MV.ground | MV.ladder)) st.at = undefined; else { if (st.at === undefined) st.at = t; if (t - st.at > MV_HOST.air && Number.isFinite(fy) && fy0 - fy < MV_HOST.fall * HU) b |= MV.ground; }
  if (b & MV.landed) st.lc = ((st.lc || 0) + 1) % 1e6;
  return b & ~MV.landed;
}

// A remote body's landing: the host's count lc (mod 1e6) moved on by a few since the last drawn pose. A count that went
// back or jumped (the host started it again: a rejoin, a restarted host) is no landing.
export function landedSince(lc0, lc) { if (!Number.isInteger(lc0) || !Number.isInteger(lc)) return false; const d = ((lc - lc0) % 1e6 + 1e6) % 1e6; return d > 0 && d < 9; }

// A remote body's step timer (the drawn moment's bits): a step every `every` s while audible, the first the moment it
// becomes audible (a peek is heard as it starts). Returns true when a step is due.
export function stepDueBits(m, dt, mv, heard = true, every = .3) {
  if (!heard || !stepAudible(mv)) { m.stepT = mv & MV.ground ? every : every - .1; return false; }   // (after a landing the first step 0.1 s on: the landing is its own)
  m.stepT = (m.stepT ?? every) + dt; if (m.stepT >= every) { m.stepT = 0; return true; } return false;
}
