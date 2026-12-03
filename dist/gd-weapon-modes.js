// Global Defensive 1.9.2 (ITEM 10) · CS2's second weapon modes: the Glock-18's and FAMAS's burst fire and the USP-S's and
// M4A1-S's detachable silencer — right click toggles them. One table and a few pure functions shared by the shooter
// (weapons.js), the host (combat-logic.js: the mode in force for each hit, the fire-rate gate, the switch's time) and
// what everyone draws and hears (fun-pistol / gd-sounds / gd-tracers / gd-gunfx / gd-radar-spot: the pseudo id below).
//
// Modes, as CS2's weapons.vdata arrays read them ([0, 1] per stat; weapons-data.js keeps [0] as `acc` / `recoil` and [1] as
// `accZ` / `recoilZ`, the same "second mode" slot the scoped guns and the R8 use; a shot's `sc` flag says which):
//  · burst (m_bHasBurstMode true: weapon_glock, weapon_famas) [CS2]: mode 1 is the burst. A click fires 3 rounds
//    m_flTimeBetweenBurstShots apart (Glock 0.05 s, FAMAS 0.075 s); the next burst no sooner than
//    m_flCycleTimeWhenInBurstMode after the burst's first round (Glock 0.5 s, FAMAS 0.55 s). The burst count (3) is CS2's own
//    text [CS2: resource/csgo_english.txt Attrib_HasBurstMode "3 Round Burst Option", CSGO_Item_Desc_Glock18 "three-round
//    bursts"]; "one burst per click" (the FAMAS is not automatic in burst mode) is CS:GO's code as remembered [WEB]: not in the files.
//    Default off (CS2 buys and spawns them in their mode 0).
//  · silencer (m_eSilencerType WEAPONSILENCER_DETACHABLE: weapon_usp_silencer, weapon_m4a1_silencer) [CS2]: mode 1 is
//    the silencer ON — its m_nTracerFrequency is 0 (none), its m_vecMuzzlePos1 is the longer barrel, its
//    WEAPON_SOUND_SPECIAL1 the silenced shot. Default on. The switch is CS2's first-person clip
//    silencer_attach_* / silencer_detach_* (animation/anims/viewmodel/{pistol/_default_pistol, rifle/_default_rifle},
//    146 frames at 30 fps = 4.833 s, played at speed 1 by viewmodel_gun.vnmgraph+usp / +m4a1s): the mode changes at its
//    CNmIDEvent WPN_SILENCER_ATTACH / WPN_SILENCER_DETACH (rifle attach frame 103 = 3.433 s, detach 98 = 3.267 s; pistol
//    101 = 3.367 s both) [CS2]; the silencer is shown in the hand from WPN_SHOW_SILENCER (rifle attach frame 18 / detach
//    88, pistol 12 / 70). No shot until the mode has changed (ours [GD]: CS2's code, which also blocks the trigger, is
//    not in the files; the clip's event is the moment the files give).
import { weaponById } from './weapons-data.js';

const FRAME_MS = 1000 / 30;   // (the clips' frame rate: 146 frames over m_flDuration 4.8333 s)
const f = n => Math.round(n * FRAME_MS);
// The silencer guns: onMs / offMs — the switch's length to the mode change (WPN_SILENCER_ATTACH / _DETACH), clipMs the
// whole clip, showOn / showOff the WPN_SHOW_SILENCER moment, muzzleHU how much longer the barrel is with it on
// (m_vecMuzzlePos1.x − m_vecMuzzlePos0.x: the M4A1-S 46.463 − 39.583, the USP-S 30.599 − 22.818) [CS2].
export const SILENCER = Object.freeze({
  usps: Object.freeze({ onMs: f(101), offMs: f(101), clipMs: f(145), showOn: f(12), showOff: f(70), muzzleHU: 7.781, kind: 'pistol' }),
  m4s: Object.freeze({ onMs: f(103), offMs: f(98), clipMs: f(145), showOn: f(18), showOff: f(88), muzzleHU: 6.88, kind: 'rifle' }),
});
// The switch's first-person sounds: CS2's clip's CNmClipDocEvent_Sound (m_relevance ClientOnly: the player's own) at their
// frames [CS2]: [frame, event] — gd-sounds.js 'sil.<event>', played by weapons.js on the switch's clock.
export const SILENCER_SND = Object.freeze({
  usps: Object.freeze({ on: [[2, 'Weapon_USP.SilencerWeaponMove1'], [32, 'Weapon_USP.SilencerScrewOnStart'], [55, 'Weapon_USP.SilencerScrew1'], [69, 'Weapon_USP.SilencerScrew2'], [80, 'Weapon_USP.SilencerScrew3'], [91, 'Weapon_USP.SilencerScrew4'], [99, 'Weapon_USP.SilencerScrew5'], [112, 'Weapon_USP.SilencerWeaponMove3']],
    off: [[9, 'Weapon_USP.SilencerWeaponMove1'], [28, 'Weapon_USP.SilencerScrew1'], [48, 'Weapon_USP.SilencerScrew2'], [60, 'Weapon_USP.SilencerScrew3'], [70, 'Weapon_USP.SilencerScrew4'], [80, 'Weapon_USP.SilencerScrew5'], [93, 'Weapon_USP.SilencerScrew1'], [114, 'Weapon_USP.SilencerWeaponMove3']] }),
  m4s: Object.freeze({ on: [[3, 'Weapon_M4A1.SilencerWeaponMove1'], [33, 'Weapon_M4A1.SilencerScrewOnStart'], [47, 'Weapon_M4A1.SilencerScrew1'], [65, 'Weapon_M4A1.SilencerScrew2'], [77, 'Weapon_M4A1.SilencerScrew3'], [89, 'Weapon_M4A1.SilencerScrew4'], [98, 'Weapon_M4A1.SilencerScrew5'], [120, 'Weapon_M4A1.SilencerWeaponMove3']],
    off: [[3, 'Weapon_M4A1.SilencerWeaponMove1'], [24, 'Weapon_M4A1.SilencerScrew1'], [43, 'Weapon_M4A1.SilencerScrew2'], [54, 'Weapon_M4A1.SilencerScrew3'], [66, 'Weapon_M4A1.SilencerScrew4'], [76, 'Weapon_M4A1.SilencerScrew5'], [88, 'Weapon_M4A1.SilencerScrew1'], [91, 'Weapon_M4A1.SilencerScrewOffEnd'], [105, 'Weapon_M4A1.SilencerWeaponMove3']] }),
});
export const silencerSounds = (id, to) => (SILENCER_SND[id]?.[to ? 'on' : 'off'] || []).map(([fr, ev]) => [f(fr), ev]);
export const SILENCER_EVENTS = [...new Set(Object.values(SILENCER_SND).flatMap(o => [...o.on, ...o.off].map(e => e[1])))];
// The burst guns: n rounds, gapMs between them, cycleMs from a burst's first round to the next burst's [CS2; n: CS2's text, csgo_english Attrib_HasBurstMode].
export const BURST = Object.freeze({
  pistol: Object.freeze({ n: 3, gapMs: 50, cycleMs: 500 }),
  famas: Object.freeze({ n: 3, gapMs: 75, cycleMs: 550 }),
});
// kind · def (the mode a bought / spawned gun has).
export const WEAPON_MODES = Object.freeze({
  usps: Object.freeze({ kind: 'silencer', def: 1 }),
  m4s: Object.freeze({ kind: 'silencer', def: 1 }),
  pistol: Object.freeze({ kind: 'burst', def: 0 }),
  famas: Object.freeze({ kind: 'burst', def: 0 }),
});
// CS2's hint lines (resource/csgo_english.txt: Cstrike_TitlesTXT_Switch_To_SemiAuto / _Switch_To_BurstFire) [CS2].
export const MODE_HINT = Object.freeze({ burst: Object.freeze(['Switched to semi-automatic', 'Switched to burst-fire mode']) });
// The host's slack on a silencer switch (a pose held back by a slow network: as RELOAD_SLACK_MS) and how long after a
// switch a hit fired in the mode before still counts in it (its request overtaken by the pose that brought the switch).
export const MODE_SWITCH_SLACK_MS = 600, MODE_LATE_MS = 1000;

export const modeOf = id => WEAPON_MODES[id] || null;
export const modeDefault = id => WEAPON_MODES[id]?.def ?? 0;
export const isSilencerGun = id => WEAPON_MODES[id]?.kind === 'silencer';
export const isBurstGun = id => WEAPON_MODES[id]?.kind === 'burst';
// A mode as sent (0 / 1) for a gun with modes; anything else: the gun's default. undefined for a gun without.
export const cleanMode = (id, v) => modeOf(id) ? (v === 0 || v === 1 ? v : modeDefault(id)) : undefined;
// How long a switch to `to` takes before the gun fires in it (ms; 0 for a burst toggle — CS2's is instant).
export const switchMs = (id, to) => { const s = SILENCER[id]; return s ? (to ? s.onMs : s.offMs) : 0; };
// The shortest time k rounds after one can follow it in burst mode (ms): rounds i at ⌊i / n⌋ × cycle + (i mod n) × gap,
// the least over where in a burst the first one was.
export function burstSpanMs(id, k) {
  const b = BURST[id]; if (!b || !(k > 0)) return 0; const t = i => Math.floor(i / b.n) * b.cycleMs + (i % b.n) * b.gapMs; let best = Infinity;
  for (let s = 0; s < b.n; s++) best = Math.min(best, t(s + k) - t(s)); return best; }
// The shortest time for k rounds after one with this gun in this mode (ms): a burst's, else k cycles.
export const minSpanMs = (w, k, alt) => isBurstGun(w?.id) && alt ? burstSpanMs(w.id, k) : k * (w?.rateMs || 0);
// Is a shot quiet (the silenced sound, no distant layer, never on the enemies' radar)? The silencer guns by their mode,
// the MP5-SD always (weapons-data suppressed).
export const quietShot = (w, alt = modeDefault(w?.id)) => isSilencerGun(w?.id) ? !!alt : !!w?.suppressed;
// The id the effects take for a shot (sound events, tracer frequency, muzzle flash): a silencer gun fired with the
// silencer off is '<id>_off' (gd-sounds gun.usps_off.fire = CS2's Weapon_USP.Single, gd-tracers TRACER_FREQ m4s_off 3…).
export const fxId = (w, alt = modeDefault(w?.id)) => isSilencerGun(w?.id) && !alt ? w.id + '_off' : w?.id ?? null;
export const fxBase = id => typeof id === 'string' && id.endsWith('_off') && isSilencerGun(id.slice(0, -4)) ? id.slice(0, -4) : id;
// The spray in a mode (stage 2 merge with ITEM 11): CS2's own recoil table of the mode — weapons-data recoilTable(w, alt)
// takes recoilZ (the arrays' [1]: the Glock-18 / FAMAS burst, the USP-S / M4A1-S silencer on) for mode 1 and recoil ([0])
// for mode 0, so the silencer off kicks with CS2's 29 / 25 and the Glock's bursts with its 30 [CS2]. Nothing to scale here.
// The mode a pose shows for the gun in its hands (shot.wm, the host's word: lan/room.mjs → combat-logic poseMode), the
// gun's default when it carries none (a bot's, an older pose).
// The shots another player's pose counter stands for since the last one drawn (multiplayer.js): a step forward of 1…500
// (numbers run mod 1e9: lan/room.mjs). Anything else is no shot — a counter that starts again (a map change builds the
// bots anew with shotN 0: arena-logic startArena / addBot; a page that joined again numbers from another random start:
// weapons.js) used to read as a huge step forward and three shots were drawn and heard with nobody firing.
export const shotsSince = (was, n) => { if (!Number.isInteger(was) || !Number.isInteger(n)) return 0; const d = ((n - was) % 1e9 + 1e9) % 1e9; return d >= 1 && d <= 500 ? d : 0; };
export const poseModeOf = (pose) => { const id = pose?.weapon; return modeOf(id) ? cleanMode(id, pose?.shot?.wm) : 0; };
export const gunName = id => weaponById(id)?.name || id;
