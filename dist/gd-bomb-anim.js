// Global Defensive · the bomb plant and defuse as CS2 animates them (first person: weapons.js / fp-view.js; the built-in
// soldier's gesture: avatar.js — CS2's agents play their own c4/plant and defuse/* clips, cs2-agents.js).
// Timing is the host's: the round's r.plant { by, start } and r.defuse { by, start, ms } (arena-defuse.js, host clock),
// fed here once a frame by arena-ui.js (bombAnimFeed(round, me, hostNow())). Nothing here decides anything: it only
// reads the host's state, so every computer on a LAN draws the same plant / defuse from the same start.
// Pure numbers and one reused state object: no allocation per frame (tests/gd-bomb-anim.mjs, --expose-gc).
//
// What CS2 does (confidence in brackets):
//  · Plant: the C4 view model plays its own 'plant' sequence (v_c4: typing the code on the keypad, then lowering the
//    case to the floor) at its own speed — the clip is 4.0 s, its motion is over at 3.0 s and the bomb is armed at the
//    host's 3.2 s (arena-defuse DEFUSE.plantMs), so the case is on the floor as the plant completes [high: measured
//    on the imported clip — its weapon bone drops 2.4 → 3.0 s and is still after]. Its key presses (CS2's clip events,
//    manifest fpSounds.c4.plant) are at PLANT_KEYS; let go early, the arms go back to holding the bomb [high].
//  · Defuse: no view model — the weapon is lowered out of view as the defuse starts and drawn again (its deploy) when
//    it is broken off or done [medium-high: CS:GO / CS2 holster the active weapon while m_bIsDefusing]. The camera is
//    not forced down (you defuse standing or crouched, as you were) [medium-high]. The kit only shortens it (5 s vs
//    10 s); the sound is the same c4.disarmstart either way [medium: one event in game_sounds_weapons.vsndevts].
//  · Third person: the planter bends down and places the case (c4/plant), the defuser kneels over it with both hands
//    working (defuse/enter → defuse/loop) [high for the clips' existence; the built-in soldier's gesture is ours].

export const PLANT_MS = 3200;   // (arena-defuse.js DEFUSE.plantMs: the host's arming time — not imported, the host module is heavy)
export const PLANT_CLIP_S = 4;   // (CS2's v_c4 'plant': 4.0 s — the fallback's length; the clip's own wins when there)
export const PLANT_RATE = 1;   // (the clip at its own speed: see above — arena-ui's keypress sounds must use the same: playClipAt ms 0)
export const PLANT_KEYS = [.6667, .9667, 1.2333, 1.4667, 1.6667, 1.9667, 2.1667];   // (s: CS2's seven key presses, the clip's sound events)
export const PLANT_LOWER = [2.4, 3.0];   // (s: the case lowered to the floor — the clip's weapon bone)
export const PLANT_DONE_MS = PLANT_MS - 120;   // (a plant let go after this is the plant completing, not an abort: no snap back to idle)
export const HOLSTER_S = .22;   // (s: the weapon lowered out of view as a defuse starts)
export const KIT_MS = 5000, DEFUSE_MS = 10000;   // (arena-defuse.js DEFUSE.kitMs / defuseMs)

const ss = v => v <= 0 ? 0 : v >= 1 ? 1 : v * v * (3 - 2 * v);
// One key press at t (s): 0 … 1 — down in 50 ms, back up in 90 ms (a finger's tap, not a sway).
export function keyTap(t) { let best = 0; for (let i = 0; i < PLANT_KEYS.length; i++) { const d = t - PLANT_KEYS[i] + .05; if (d >= 0 && d < .14) { const e = d < .05 ? d / .05 : 1 - (d - .05) / .09; if (e > best) best = e; } } return best; }
// How many keys are pressed by t (s): the beep / tap counter.
export function keysBy(t) { let n = 0; for (let i = 0; i < PLANT_KEYS.length; i++) if (t >= PLANT_KEYS[i]) n++; return n; }
// The procedural plant (a set without CS2's clip, the built-in packs): the bomb brought up and tipped toward you to show
// the keypad, a dip per key press, then lowered to the floor. out: { kx, ky, kz, rx, rz } — weapons.js view offsets
// (game units, radians), written in place. t: seconds into the plant.
export function plantPose(t, out) {
  const up = ss(t / .35), low = ss((t - PLANT_LOWER[0]) / (PLANT_LOWER[1] - PLANT_LOWER[0])), tap = keyTap(t);
  out.kx = -.06 * up + .02 * low; out.ky = -.06 * up - .018 * tap - .55 * low; out.kz = -.05 * up + .08 * low; out.rx = -.6 * up - .06 * tap - .35 * low; out.rz = .05 * up;
  return out;
}
// The weapon lowered as a defuse starts: 0 in hand … 1 out of view. s: seconds since the defuse started.
export const holster = s => ss(s / HOLSTER_S);
// The built-in soldier's gestures (avatar.js), t seconds into the act: g = { reach, tap, work, lean }, written in place.
export function plantGesture(t, g) { g.reach = ss(t / .4) * (1 - .35 * ss((t - PLANT_LOWER[0]) / .6)); g.tap = keyTap(t); g.lean = ss(t / .4) * .5 + .2 * ss((t - PLANT_LOWER[0]) / .6); g.work = 0; return g; }
export function defuseGesture(t, kit, g) { const e = ss(t / .5); g.reach = e; g.lean = .55 * e; g.tap = 0; g.work = e * Math.sin(t * (kit ? 11 : 8)); return g; }

// ── The host's plant / defuse of this computer's player, fed by arena-ui.js each frame ──
// SELF.plant / SELF.defuse: ms into yours (host clock), NaN when none. Stale (no feed for 0.5 s: left the match): null.
const SELF = { at: -1e9, plant: NaN, plantStart: NaN, defuse: NaN, defuseStart: NaN, ms: 0, kit: false };
const pnow = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
export function bombAnimFeed(r, me, now) {
  SELF.at = pnow(); const p = r?.plant, d = r?.defuse, ok = Number.isFinite(now);
  if (ok && p && p.by === me && r.phase === 'live' && Number.isFinite(p.start)) { SELF.plantStart = p.start; SELF.plant = Math.max(0, now - p.start); } else { SELF.plantStart = NaN; SELF.plant = NaN; }
  if (ok && d && d.by === me && r.phase === 'planted' && Number.isFinite(d.start)) { SELF.defuseStart = d.start; SELF.defuse = Math.max(0, now - d.start); SELF.ms = d.ms > 0 ? d.ms : DEFUSE_MS; SELF.kit = SELF.ms < (KIT_MS + DEFUSE_MS) / 2; }
  else { SELF.defuseStart = NaN; SELF.defuse = NaN; SELF.ms = 0; SELF.kit = false; }
}
export const bombSelf = () => pnow() - SELF.at < 500 ? SELF : null;
export function resetBombAnim() { SELF.at = -1e9; SELF.plant = SELF.plantStart = SELF.defuse = SELF.defuseStart = NaN; SELF.ms = 0; SELF.kit = false; }   // (tests)
