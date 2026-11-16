// b13 BOMB · plantdefuse: CS2's rules for the planter and the defuser, in one small pure module (host, client, tests).
//
// Planting (CS2, from CS:GO): the planter must stand on the ground (FILES: csgo_english
// SFUI_Notice_C4_Plant_Must_Be_On_Ground "You must be standing on the ground to plant the C4"), is held in place while the
// arming runs (CS:GO weapon_c4.cpp "freeze the player in place while planting" — SDK memory) and is forced into a
// crouch for the whole plant (WEB: strafe.com C4 guide "players are forced into crouching in Global Offensive"; CS2 keeps
// it — the owner's report). Third person: CS2's planting_crouch clip (FILES: animation/anims/world/equipment/c4/).
//
// Defusing (CS2): hold the use key at the bomb, on the ground (FILES: SFUI_Notice_C4_Defuse_Must_Be_On_Ground), held in
// place; the weapon is lowered out of view, no scoping, no shot, and the weapon fires again only 150 ms after the defuse
// ends (WEB: CS2 1.41.1.3 patch notes, Oct 2025: "Defusing C4 will now lower the viewmodel weapon, prevent scoping, and
// delay firing the weapon by 150ms after exiting the defuse"). No shot also means no grenade throw (a throw is the
// primary / secondary attack) and no reload (WEB: strafe.com "Players defusing cannot shoot or reload"). Switching weapons
// is refused while defusing (CS:GO CCSPlayer::Weapon_CanSwitchTo refuses while m_bIsDefusing — SDK memory, not verified;
// OURS where unsure). Third person: CS2's defuse_enter / defuse_loop clips, the crouched ones only for a crouched
// defuser (FILES: animation/anims/world/shared/defuse/defuse_enter_rifle + defuse_crouch_enter_rifle).
// (no imports: the host, the client and the tests load it alone — combat-logic.js imports it)
const HU = 2.54 / 16.5, EYE = 64.0626 * HU, DUCK_EYE = 46.045 * HU;   // (weapons-data EYE, combat-logic DUCK_EYE: CS2's 64 / 46 HU eye)

export const DEFUSE_FIRE_DELAY_MS = 150;   // WEB (CS2 patch notes above)
// The host refuses a defuser's shots and throws once the defuse has run this long: a shot fired just before the press
// may still be on its way (OURS: LAN latency headroom, well under a defuse's 5 s).
export const DEFUSE_ACT_GRACE_MS = 120;
export const MSG = {
  plantGround: 'You must be standing on the ground to plant the C4',   // FILES: SFUI_Notice_C4_Plant_Must_Be_On_Ground
  defuseGround: 'You must be on the ground to defuse the bomb',       // FILES: SFUI_Notice_C4_Defuse_Must_Be_On_Ground
  busyThrow: 'You can’t throw while defusing',                       // OURS
  busyShoot: 'You can’t shoot while defusing',                       // OURS
};

const keyOf = n => String(n ?? '').trim().toLowerCase().slice(0, 40);

// Feet of a pose (world y): the pose's own feet (fy, the movement's) when it has them, else from the eye and its crouch.
export function feetOfPose(p) { if (Number.isFinite(p?.fy)) return p.fy; const q = p || {}; return Math.max(0, (q.y ?? EYE) - (Number.isFinite(q.ey) ? q.ey : q.crouched ? DUCK_EYE : EYE)); }   // (= combat-logic poseFeet without fy)

// Is `name` defusing on the host's round record, and for how long (ms; -1 when not)?
export function defusingFor(round, name, now) { const k = keyOf(name), df = round?.defuse; return df && df.by === k && Number.isFinite(df.start) ? Math.max(0, now - df.start) : -1; }
export function plantingNow(round, name) { return !!round?.plant && round.plant.by === keyOf(name); }

// Host: may this player throw / shoot now? null, or why not. (A plant holds the C4 in hand: no gun to fire anyway.)
export function bombActRefusal(round, name, now, what = 'shoot') {
  const t = defusingFor(round, name, now); if (t >= DEFUSE_ACT_GRACE_MS) return what === 'throw' ? MSG.busyThrow : MSG.busyShoot; return null; }

// Client: forced crouch while planting — the host's plant is yours, or you are holding the plant button with the C4 on a
// site (the crouch starts with the press, not a round trip later, as the freeze does: lab.js).
export function plantDuck(round, me, holdingOnSite) { return plantingNow(round, me) || !!holdingOnSite; }

// Client: the hands are tied by the bomb — defusing (your E held at the bomb, or the host's defuse yours): no shot, no
// scope, no throw, no reload, no switch.
// (b13 review: a held E counts only while a bomb is down — E held through a death or the next round never ties them.)
export function handsTied(round, me, eHeld) { return (!!eHeld && round?.phase === 'planted') || (!!round?.defuse && round.defuse.by === keyOf(me)); }

// Third person: which body crouch the agent shows. Planting: always crouched (CS2's forced duck); defusing: the
// defuser's own crouch (CS2 has standing and crouched defuse clips).
export function agentCrouch(round, name, crouch) { return plantingNow(round, name) || !!crouch; }
export function agentAct(round, name) { const k = keyOf(name); return round?.plant?.by === k ? 'plant' : round?.defuse?.by === k ? 'defuse' : null; }
