// b13 BOMB · plantdefuse: CS2's rules for the planter and the defuser, in one small pure module (host, client, tests).
//
// Planting (CS2, from CS:GO): the planter must stand on the ground (FILES: csgo_english
// SFUI_Notice_C4_Plant_Must_Be_On_Ground "You must be standing on the ground to plant the C4"), is held in place while the
// arming runs (CS:GO weapon_c4.cpp "freeze the player in place while planting" — SDK memory) and is forced into a
// crouch for the whole plant (WEB: strafe.com C4 guide "players are forced into crouching in Global Offensive"; CS2 keeps
// it — the owner's report). Third person: CS2's planting_crouch clip (FILES: animation/anims/world/equipment/c4/).
//
// Defusing (CS2): hold the use key at the bomb, on the ground (FILES: SFUI_Notice_C4_Defuse_Must_Be_On_Ground), held in
// place (no move, no jump: SDK cs_gamemovement.cpp PlayerMove strips IN_JUMP / the move keys while defusing). Third person:
// CS2's defuse_enter / defuse_loop clips, the crouched ones only for a crouched defuser (FILES: animation/anims/world/
// shared/defuse/defuse_enter_rifle + defuse_crouch_enter_rifle).
// (b14 defuse — the owner's list "What you can do while defusing" is the spec; it overrides b13's tied hands. Research:
// gd-plans/b14/defuse/research.md.) While defusing you may:
//  · look around: the bomb only has to stay inside a cone around the crosshair — 60° off it (dot −0.5) to keep the defuse,
//    45.57° (dot −0.7) to start one — measured from your eye to the bomb's point (its origin + 3 HU), within 62 HU in 2D,
//    with a clear line from the eye past 36 HU (SDK Kisak-Strike cs_player_shared.cpp m_flMaxUseDistance 62,
//    m_flLosCheckDistance 36, m_flDotCheckAngle −0.7, m_flDotCheckAngleMax −0.5 "120-degree cone"; weapon_c4.cpp C4Think).
//    On top of the bomb looking down any yaw passes (a 360° turn); further away the cone lets you hold an angle higher up.
//    No turn-rate test exists: "too fast" is leaving the cone. A defuse cut short that way sparks (NOTES 2023-11-08
//    "Brought back spark sound feedback when bomb defuse is cut short due to player spinning"; FILES DoSpark — its
//    weapon_c4zap_impact files — the link to the cut is OURS);
//  · throw grenades: a pin pulled before E throws on its release; mid-defuse Mouse1 can't pull a pin (the primary attack
//    returns while defusing) but Mouse2 can, and the throw never cancels the defuse (SDK weapon_csbase.cpp:980,
//    weapon_basecsgrenade.cpp, weapon_c4.cpp C4Think);
//  · scope, reload, switch and drop weapons (SDK: no defuse check in their paths); shots are refused while defusing, but a
//    held Mouse1 fires the first frame after the defuse ends (SDK ProcessPrimaryAttack returns before m_bWaitForNoAttack);
//  · crouch, at 0.4× the duck speed (SDK cs_gamemovement.cpp "Reduce crouch/uncrouch speed significantly while defusing").
// CS2 since 2025-10-15 (NOTES: "Defusing C4 will now lower the viewmodel weapon, prevent scoping, and delay firing the
// weapon by 150ms after exiting the defuse") differs on the scope / lowered weapon / 150 ms. GD keeps the scope and the raised
// weapon (the owner's list, bullet 3: scope in with the AWP and hold an angle) but takes live CS2's 150 ms fire delay (b15).
// (no imports: the host, the client and the tests load it alone — combat-logic.js imports it)
const HU = 2.54 / 16.5, EYE = 64.0626 * HU, DUCK_EYE = 46.045 * HU;   // (weapons-data EYE, combat-logic DUCK_EYE: CS2's 64 / 46 HU eye)

// The fire delay after a defuse ends: 150 ms — live CS2 since 2025-10-15 (NOTES above; b15, the owner's document ITEM 3;
// 1.9.1 had 0, CS:GO's / pre-October CS2's). The client holds the trigger that long (weapons.js); the host refuses a hit that
// arrives sooner than DEFUSE_FIRE_DELAY_MS − DEFUSE_FIRE_SLACK_MS after it last saw the defuse running (defuseEndedAgo).
export const DEFUSE_FIRE_DELAY_MS = 150;
// [GD] LAN headroom on the host's side of the delay: a defuse the host ends between its ticks, a hit and the stop sent on
// different requests — a legit shot always reaches the host ≥ 150 ms after the end; 50 ms of it is forgiven.
export const DEFUSE_FIRE_SLACK_MS = 50;
// The host refuses a defuser's shots once the defuse has run this long: a shot fired just before the press
// may still be on its way (OURS: LAN latency headroom, well under a defuse's 5 s).
export const DEFUSE_ACT_GRACE_MS = 120;
export const MSG = {
  plantGround: 'You must be standing on the ground to plant the C4',   // FILES: SFUI_Notice_C4_Plant_Must_Be_On_Ground
  defuseGround: 'You must be on the ground to defuse the bomb',       // FILES: SFUI_Notice_C4_Defuse_Must_Be_On_Ground
  busyShoot: 'You can’t shoot while defusing',                       // OURS
  justDefused: 'You can’t shoot right after defusing',              // OURS (b15: CS2's 150 ms fire delay)
};

const keyOf = n => String(n ?? '').trim().toLowerCase().slice(0, 40);

// Feet of a pose (world y): the pose's own feet (fy, the movement's) when it has them, else from the eye and its crouch.
export function feetOfPose(p) { if (Number.isFinite(p?.fy)) return p.fy; const q = p || {}; return Math.max(0, (q.y ?? EYE) - (Number.isFinite(q.ey) ? q.ey : q.crouched ? DUCK_EYE : EYE)); }   // (= combat-logic poseFeet without fy)

// Is `name` defusing on the host's round record, and for how long (ms; -1 when not)?
export function defusingFor(round, name, now) { const k = keyOf(name), df = round?.defuse; return df && df.by === k && Number.isFinite(df.start) ? Math.max(0, now - df.start) : -1; }
// Host: the last moment each round's defuse was seen running (a WeakMap on the round record: never sent, gone with the round).
// arena-defuse.js notes it every tick and when a defuse is let go. → ms since that defuser's defuse ended, or -1.
const LAST_DEFUSE = new WeakMap();
export function noteDefuse(round, now) { const df = round?.defuse; if (df && df.by) LAST_DEFUSE.set(round, { by: df.by, at: now }); }
export function defuseEndedAgo(round, name, now) { const l = round && LAST_DEFUSE.get(round); if (!l || l.by !== keyOf(name) || round.defuse?.by === l.by) return -1; return Math.max(0, now - l.at); }
export function plantingNow(round, name) { return !!round?.plant && round.plant.by === keyOf(name); }

// Host: may this player shoot now? null, or why not. (A plant holds the C4 in hand: no gun to fire anyway.) Throws are
// never refused (b14 defuse: CS2 lets a defuser throw — SDK; the owner's list) — `what` 'throw' always passes.
export function bombActRefusal(round, name, now, what = 'shoot') {
  if (what === 'throw') return null; const t = defusingFor(round, name, now); if (t >= DEFUSE_ACT_GRACE_MS) return MSG.busyShoot;
  const e = t < 0 ? defuseEndedAgo(round, name, now) : -1; return e >= 0 && e < DEFUSE_FIRE_DELAY_MS - DEFUSE_FIRE_SLACK_MS ? MSG.justDefused : null; }

// Client: forced crouch while planting — the host's plant is yours, or you are holding the plant button with the C4 on a
// site (the crouch starts with the press, not a round trip later, as the freeze does: lab.js). Never for a defuse.
export function plantDuck(round, me, holdingOnSite) { return plantingNow(round, me) || !!holdingOnSite; }

// Client: defusing now — your E held at the bomb, or the host's defuse yours. b14: this refuses only the primary attack
// (no shot, no slash, no Mouse1 pin pull) — scoping, Mouse2 grenades, reload, switching and dropping all work (SDK).
// (b13 review: a held E counts only while a bomb is down — E held through a death or the next round never counts.)
export function handsTied(round, me, eHeld) { return (!!eHeld && round?.phase === 'planted') || (!!round?.defuse && round.defuse.by === keyOf(me)); }

// ── The look test (b14 defuse) ──
export const DEFUSE_VIEW = { maxHU: 62, losHU: 36, dotStart: -0.7, dotKeep: -0.5, upHU: 3, losFrac: 0.98 };   // SDK (see the header)
export const DEFUSE_DUCK_MUL = 0.4;   // SDK cs_gamemovement.cpp: the duck runs at 0.4× while defusing (down and up)
// The look's forward vector (GD: yaw about +y, 0 looks −z; pitch up positive — the camera's 'YXZ' rotation).
export function lookDir(yaw, pitch, o = {}) { const c = Math.cos(pitch); o.x = -Math.sin(yaw) * c; o.y = Math.sin(pitch); o.z = -Math.cos(yaw) * c; return o; }
const VW = { ok: false, why: null, dot: 0, d2: 0 }, LD = { x: 0, y: 0, z: 0 };
// Can the eye at (ex, ey, ez) looking (yaw, pitch) start ('start') or keep ('keep') defusing the bomb whose feet are at
// bomb {x, y, z}? los(ax, ay, az, bx, by, bz) → clear (optional: no map → no line test). → one reused { ok, why: null |
// 'far' | 'cone' | 'los', dot, d2 (2D distance, GD units) }. Pure; the host's tick and the client's frame use the same.
export function defuseView(ex, ey, ez, yaw, pitch, bomb, phase = 'keep', los = null) {
  const V = DEFUSE_VIEW, bx = bomb.x, by = (Number.isFinite(bomb.y) ? bomb.y : 0) + V.upHU * HU, bz = bomb.z;
  const dx = ex - bx, dy = ey - by, dz = ez - bz, d2 = Math.hypot(dx, dz), d3 = Math.hypot(dx, dy, dz) || 1e-9; lookDir(yaw, pitch, LD);
  const dot = (LD.x * dx + LD.y * dy + LD.z * dz) / d3; VW.dot = dot; VW.d2 = d2; VW.ok = false;
  if (d2 > V.maxHU * HU) { VW.why = 'far'; return VW; }
  if (dot >= (phase === 'start' ? V.dotStart : V.dotKeep)) { VW.why = 'cone'; return VW; }
  if (los && d2 > V.losHU * HU) { const f = V.losFrac; if (!los(ex, ey, ez, ex + (bx - ex) * f, ey + (by - ey) * f, ez + (bz - ez) * f)) { VW.why = 'los'; return VW; } }
  VW.ok = true; VW.why = null; return VW; }
// The spark of a defuse cut short by turning away (host → everyone: the round's r.spark), played at the bomb.
export const SPARK_EVENT = 'c4.spark';

// Third person: which body crouch the agent shows. Planting: always crouched (CS2's forced duck); defusing: the
// defuser's own crouch (CS2 has standing and crouched defuse clips).
export function agentCrouch(round, name, crouch) { return plantingNow(round, name) || !!crouch; }
export function agentAct(round, name) { const k = keyOf(name); return round?.plant?.by === k ? 'plant' : round?.defuse?.by === k ? 'defuse' : null; }

// b15 bombtick — the planted C4 that is still ticking (CS2): after the plant, AND after a round that ended some other way
// while it was planted (all CTs dead: a T elimination win) — CS2's planted C4 keeps its own timer, beeps and HUD through the
// round-end phase and goes off if it reaches 0 before the next round starts. Not after a defuse, not once it has gone off
// (r.boom). Host (arena-defuse.js defuseTick) and every computer's view (HUD timer, beeps, radar, the damage preview) read
// this one test. → the round's planted record, or null.
export function liveBomb(r) { const p = r?.planted; if (!p || r.boom) return null; return r.phase === 'planted' || (r.phase === 'over' && r.reason !== 'defuse') ? p : null; }
