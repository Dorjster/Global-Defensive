// Global Defensive's sound bank: every GD sound event → its shipped placeholder(s) (dist/sounds: CC0 and the owner's
// recordings — never CS2's), the room's optional CS2 override (the user's own CS2 install, imported on that computer by
// tools/import-cs2-sounds.mjs into user-assets/sounds + manifest models.gdSounds: never committed, never shipped), its
// category (ui: 2D on the Interface bus · own: 2D, yours · world: placed where it happens, 2D when it is yours), CS2's
// distance curve, priority and voice limits. Played by gdPlay(); the shared callers (guns, footsteps, handling) reach
// it through sound-bank's route while a match is on (gdAudio(true)); other modes never touch it.
// Units, once: 1 Hammer unit (HU, CS2's) = 1 inch = 2.54 cm; 1 game unit = 16.5 cm ≈ 6.5 HU (arena-move.js HU =
// 2.54 / 16.5 game units per HU). CS2's curves are in HU: a sound `d` game units away is read at d / HU.
// docs/GD-SOUNDS.md lists every event, its CS2 event and file, and what the local import covers.
import { gdPresetNow } from './gd-preset.js';   // (v53 stage 6: Low / Very Low keep 24 voices)
import { surfaceOf } from './gd-surface-props.js';   // (v53: a bullet impact's CS2 sound by surface)
import { audioCtx, master, uiBus, musicBus, ringBus, reverb, duck, HU_UNITS, listenerFrame, setRanges, gdFinalStage } from './spatial-audio.js';
import { want, ready, bufferOf, setSoundRoute, roomSoundNames, sameSource, FX, noteVoice } from './sound-bank.js';
import { userAssets } from './user-assets.js';
import { WEAPONS, isFirearm, GD_ONLY_GUNS } from './weapons-data.js';   // (GD_ONLY_GUNS: v53 GUNS8)
import { REF } from './gd-sounds-ref.js';
import { loadPreferences } from './player-preferences.js';   // (musicKit: your music kit — Settings → Audio)
import { NADE_VO_CONCEPTS } from './gd-nade-vo.js';   // (CS2's grenade-throw voice lines: the talker concepts, in the import's order)
import { RADIO_VO_CONCEPTS, BOT_VO_CONCEPTS } from './gd-radio.js';   // (CS2's radio commands + chat wheel, and the bots' chatter: the talker concepts, in the import's order)
import { RELOAD_REF, RELOAD_SND } from './gd-reload-ref.js';
import { SILENCER_EVENTS, isSilencerGun } from './gd-weapon-modes.js';   // (1.9.2 ITEM 10: the silencer's switch sounds, its unsilenced shots)   // (v53 RELOAD: CS2's reload sound events, the silent reload)
export const HU = HU_UNITS;
const take = (n, k = FX[n] || 1) => Array.from({ length: k }, (_, i) => `fx-${n}-${i}`), steps = s => [0, 1, 2, 3, 4].map(i => `step-${s}-${i}`);
const reloadClass = id => { const w = WEAPONS.find(x => x.id === id), k = w?.kind; return ['pistol', 'deagle', 'usps', 'p250', 'fiveseven', 'cz75', 'tec9', 'p2000', 'elite', 'revolver'].includes(id) ? 'pistol' : ['shotgun', 'xm1014', 'sawedoff', 'mag7'].includes(id) ? 'pump' : ['ssg08', 'sniper'].includes(id) ? 'bolt' : k === 'lmg' ? 'lmg' : k === 'smg' ? 'smg' : 'rifle'; };
// CS2's weapon names (weapons.vdata / game_sounds_weapons): this game's gun id → its sound events' prefix.
export const CS2_GUN = { pistol: 'Glock', usps: 'USP', p250: 'P250', fiveseven: 'FiveSeven', cz75: 'CZ75A', tec9: 'tec9', deagle: 'DEagle', mac10: 'MAC10', mp9: 'MP9', mp7: 'MP7', smg: 'MP5', bizon: 'bizon', ump45: 'UMP45', p90: 'P90', shotgun: 'Nova', xm1014: 'XM1014', galil: 'GalilAR', famas: 'FAMAS', ak: 'AK47', m4: 'M4A4', m4s: 'M4A1', sg553: 'sg556', aug: 'AUG', ssg08: 'SSG08', sniper: 'AWP', lmg: 'M249', negev: 'Negev',
  p2000: 'hkp2000', elite: 'ELITE', revolver: 'Revolver', zeus: 'Taser', mag7: 'Mag7', sawedoff: 'Sawedoff', scar20: 'SCAR20', g3sg1: 'G3SG1' };   // (v53 GUNS8: game_sounds_weapons.vsndevts' own spelling)
// (suppressed: their own events — the USP-S and M4A1-S fitted, the MP5-SD is suppressed itself — with no distant layer)
const FIRE_EV = { usps: 'Weapon_USP.SilencedShot', m4s: 'Weapon_M4A1.Silenced' }, NO_FAR = { usps: 1, m4s: 1, smg: 1 };
export const NADE_CS2 = { he: 'HEGrenade', flash: 'Flashbang', smoke: 'SmokeGrenade', decoy: 'Decoy', molotov: 'Molotov', incendiary: 'IncGrenade' };
// (b13 nadesound: CS2's child events — the throws that carry Grenade.Throw.Gear, the bounces that carry a second layer; below)
export const NADE_THROW_GEAR = new Set(['he', 'smoke', 'incendiary']), NADE_BOUNCE_CHILD = { smoke: 'nade.smoke.bounce.can', incendiary: 'nade.incendiary.bounce.m' };
// Surfaces (arena-scene surfaceAt / map-light SURFACES) → CS2's footstep material; a bullets' box material → CS2's
// bullet-impact family.
export const STEP_CS2 = { concrete: 'Concrete', metal: 'SolidMetal', wood: 'Wood', grass: 'Grass', carpet: 'Carpet' };
// (b15 nukevents: the finer metal floors CS2 maps name — map-light.js SURFACES 5, 6 — and the class each falls back to)
export const STEP_BASE = { metalvent: 'metal', metalgrate: 'metal' };
// (v53 stage 5: each class's CS2 surface property's own audiosounds.bulletimpact, surfaceproperties.vsurf in the user's
// install — gd-surface-props.js: plaster's is Concrete.BulletImpact, a tiled roof's Tile.BulletImpact; any other name,
// a CS2 door's or breakable's own surface property, goes by its event's family: impactFamily)
export const IMPACT_OF = { wood: 'wood', crate: 'wood', door: 'wood', glass: 'glass', plaster: 'concrete', roof: 'tile', metal: 'metal', 'metal-blue': 'metal', 'metal-green': 'metal', 'metal-red': 'metal', sand: 'sand', adobe: 'concrete', brick: 'concrete', concrete: 'concrete', stone: 'concrete', flesh: 'flesh' };
const FAMILY = [[/^(SolidMetal|Metal|MetalVehicle|MetalBarrel|MetalGrate|ChainLink|Computer)/, 'metal'], [/^Wood/, 'wood'], [/^Glass/, 'glass'], [/^Sand/, 'sand'], [/^(Dirt|grass|Mud)/, 'dirt'], [/^Tile/, 'tile'], [/^drywall/, 'plaster'], [/^Flesh/, 'flesh']];
export const impactFamily = mat => { if (IMPACT_OF[mat]) return IMPACT_OF[mat]; const ev = surfaceOf(mat).sound || ''; for (const [re, f] of FAMILY) if (re.test(ev)) return f; return 'concrete'; };
// Voice categories ("mix"): how many may sound at once, and the whole bank's cap. Full: the quietest of the lowest
// priority goes (faded over CS2's 0.1 s fadetime), or the new one is dropped if everything sounding outranks it.
// (bomb: 6, was 3 — a beep is two voices (A + B layer) and the last 10 s's layers start .05 / .07 s late, so at 0.15 s
// apart two beeps overlap: 4 voices; the 10 s call, the trip and the warning land on a beep, and a defuse's disarm holds
// one the whole time. At 3 the B layers and the one-shots were cut. The one-shots are pr 4 below: a beep never takes theirs.)
export const MIX = { gun: 14, far: 6, step: 8, impact: 6, foley: 8, boom: 6, bomb: 6, ui: 4, loop: 4, music: 2, radio: 2 };   // (music: one track at a time — CS2's stop_music; 2 voices so the last fades out under the new one: musicStart)
export const VOICES = 40;
// v53 stage 6: the voices in use at once on the GD preset (gd-preset.js voices: Low / Very Low 24 of the pool's 40 — the
// pool stays VOICES long; past the cap a new sound takes the lowest-priority, quietest voice as a full mix does). setVoiceCap
// (lab / app) — tests read voiceCap.
export let voiceCap = VOICES; export const setVoiceCap = n => { voiceCap = Math.max(1, Math.min(VOICES, +n || VOICES)); };
// (v53 S3) Our own synthesized hit / headshot stand-ins (synthSamples below): the event's `syn` when no file is there.
export const SYNTH_KINDS = ['hit.body', 'hs.flesh', 'hs.helmet', 'hs.kill', 'hs.kill.helmet', 'hit.armor', 'c4.beep', 'c4.beep10', 'c4.key', 'c4.trip', 'c4.warn2', 'zeus.charge', 'zeus.hit', 'zeus.ready', 'zeus.notready', 'nearmiss', 'c4.spark', 'nvg.on', 'nvg.off'];   // (zeus.* / nearmiss: v53 batch 4b)   // (c4.spark: b14 defuse — the defuse cut short)   // (hit.armor: v53 HITS — the kevlar tick; c4.*: the bomb's, when CS2's files aren't imported)
// The events. cs: CS2's event (game_sounds_*.vsndevts); f: shipped placeholders; cat; mix; pr: priority (0 … 3; 4: the bomb's one-shots);
// pv / prate: the placeholder's own level and rate (never applied to a CS2 file); clip: CS2's first-person clip that
// carries it (fp-sounds.js: models.fpSounds — CS2's clip events at their moments); far: the distant layer played with it;
// syn: a synthesized stand-in when neither file is there.
export const EVENTS = {};
const E = (id, cs, f, o = {}) => { EVENTS[id] = { id, cs, f, cat: 'world', mix: 'foley', pr: 1, ...o }; };
// (handling events under another name: the CZ75's are Weapon_CZ.*, the M4A4 shares the M4A1's; shells and boxes)
const HANDLE = { cz75: 'Weapon_CZ', m4: 'Weapon_M4A1' }, RELOAD_EV = { shotgun: '.Insertshell', xm1014: '.InsertShell', lmg: '.Boxout', negev: '.Boxout', sawedoff: '.Insertshell' }, ACTION_EV = { shotgun: '.Pump', ssg08: '.BoltBack', sniper: '.BoltBack', sawedoff: '.Pump', mag7: '.PumpBack' };   // (v53 GUNS8: the Sawed-Off's shells and pump, the MAG-7's pump)
for (const w of WEAPONS.filter(isFirearm)) { const g = w.id, P = 'Weapon_' + CS2_GUN[g], H = HANDLE[g] || P, cls = reloadClass(g);
  E(`gun.${g}.fire`, FIRE_EV[g] || P + '.Single', ['shot-' + g, 'shot-' + g + '-b', 'shot-' + g + '-c'], { mix: 'gun', pr: 2, far: NO_FAR[g] ? null : `gun.${g}.far`, wet: 1 });
  if (!NO_FAR[g]) E(`gun.${g}.far`, P + '.SingleDistant', ['shot-' + g + '-far'], { mix: 'far', pr: 1, layer: 1 });
  E(`gun.${g}.reload`, H + (RELOAD_EV[g] || '.Clipout'), [`reload-${cls}-grab`, `reload-${cls}-0`, `reload-${cls}-1`, `reload-${cls}-2`], { clip: 'reload', pv: .9 });
  E(`gun.${g}.draw`, H + '.Draw', take('draw'), { clip: 'draw', pv: .7 });
  E(`gun.${g}.inspect`, null, [], { clip: 'inspect' });
  if (ACTION_EV[g]) E(`gun.${g}.action`, P + ACTION_EV[g], [`reload-${cls}-2`], { clip: 'fire', pv: .9 }); }
// 1.9.2 ITEM 10 — the silencer guns fired with the silencer off (gd-weapon-modes fxId: '<id>_off') — CS2's
// WEAPON_SOUND_SINGLE of weapon_usp_silencer / weapon_m4a1_silencer: Weapon_USP.Single (no distant child: its
// soundevent_01 is "") and Weapon_M4A1.Single with Weapon_M4A1.SingleDistant; the switch's own first-person sounds
// (gd-weapon-modes SILENCER_SND: the silencer_attach / _detach clips' ClientOnly events, yours alone) and the burst
// toggle (Weapon.AutoSemiAutoSwitch, Foley — ours: CS2's code picks it, the file only has it), yours alone too.
E('gun.usps_off.fire', 'Weapon_USP.Single', ['shot-pistol', 'shot-pistol-b', 'shot-pistol-c'], { mix: 'gun', pr: 2, far: null, wet: 1 });
E('gun.m4s_off.fire', 'Weapon_M4A1.Single', ['shot-m4', 'shot-m4-b', 'shot-m4-c'], { mix: 'gun', pr: 2, far: 'gun.m4s_off.far', wet: 1 });
E('gun.m4s_off.far', 'Weapon_M4A1.SingleDistant', ['shot-m4-far'], { mix: 'far', pr: 1, layer: 1 });
for (const ev of SILENCER_EVENTS) E('sil.' + ev, ev, [], { cat: 'own', pr: 1 });
E('gun.mode.switch', 'Weapon.AutoSemiAutoSwitch', take('scope'), { cat: 'own', pr: 1, pv: .35, prate: 1.5 });
E('gun.dry.rifle', 'Default.ClipEmpty_Rifle', take('dry'), { pv: .7 }); E('gun.dry.pistol', 'Default.ClipEmpty_Pistol', take('dry'), { pv: .7 });
E('gun.scope', 'Weapon_AWP.Zoom', take('scope'), { pv: .5, prate: 1.2 });
// ── v53 GUNS8 (G9–G11 and the Zeus x27) ──
// The Zeus x27: Weapon_Taser.Single (no SingleDistant in the file), Weapon_Taser.Draw; it never reloads.
E('gun.zeus.fire', 'Weapon_Taser.Single', ['shot-pistol', 'shot-pistol-b', 'shot-pistol-c'], { mix: 'gun', pr: 2, pv: .6, prate: 1.6, wet: 1, with: 'gun.zeus.charging' });
// (v53 ZEUS, batch 4b) The Zeus's other CS2 events (game_sounds_weapons / _player.vsndevts in the user's install, read
// 2026-11-11): Weapon_Taser.Single's own child Weapon_Taser.Charging (vol .2, delay .25 s — the capacitor whining back up:
// with the shot, everyone near hears it); Weapon_Taser.Hit (vol .6, Foley — at the body it reached); ChargeReady (vol .3)
// with its child ChargeReady_Zap — the meter full again, 'localplayeronly': yours alone (weapons.js sync); ChargeNotReady
// (vol .5, pitch 2, zap1–3) with ChargeNotReady_Empty (taser_empty) — the trigger pulled while it charges, yours alone
// (weapons.js, the dry click's route); Player.DeathTaser (vol .5, PlayerDamage) — a Zeus kill's death cry, where the body
// falls (gd-hit-feedback.js). Our synthesized stand-ins (syn) where no CS2 file is imported; pd: a stand-in's delay
// (CS2's own delay comes with its file).
E('gun.zeus.charging', 'Weapon_Taser.Charging', [], { mix: 'gun', pr: 1, syn: 'zeus.charge', pd: .25 });
E('gun.zeus.hit', 'Weapon_Taser.Hit', [], { pr: 2, syn: 'zeus.hit', wet: .5 });
E('gun.zeus.ready', 'Weapon_Taser.ChargeReady', [], { cat: 'own', pr: 2, syn: 'zeus.ready', with: 'gun.zeus.ready.zap' }); E('gun.zeus.ready.zap', 'Weapon_Taser.ChargeReady_Zap', [], { cat: 'own', pr: 1 });
E('gun.zeus.notready', 'Weapon_Taser.ChargeNotReady', [], { cat: 'own', pr: 2, syn: 'zeus.notready', with: 'gun.zeus.notready.empty' }); E('gun.zeus.notready.empty', 'Weapon_Taser.ChargeNotReady_Empty', take('dry'), { cat: 'own', pr: 1, pv: .6 });
E('player.death.taser', 'Player.DeathTaser', take('death'), { pr: 2, pv: .7 });
// (v53 batch 4b) The bullet crack: an enemy's bullet past your head (gd-nearmiss.js decides, lab.js plays it at the
// bullet's nearest point) — CS2's BulletBy.Supersonic.Crack (vol 1, pitch 1.5, PlayerDamage, a flat curve to 1000 HU) and
// its child BulletBy.Supersonic.TailM; our synthesized crack where it is not imported.
E('bullet.nearmiss', 'BulletBy.Supersonic.Crack', [], { mix: 'impact', pr: 3, syn: 'nearmiss', with: 'bullet.nearmiss.tail' }); E('bullet.nearmiss.tail', 'BulletBy.Supersonic.TailM', [], { mix: 'impact', pr: 1 }); E('gun.zeus.draw', 'Weapon_Taser.Draw', take('draw'), { clip: 'draw', pv: .7 }); E('gun.zeus.inspect', null, [], { clip: 'inspect' });
// G9 — each scoped gun's own zoom sounds (weapons.vdata m_aShootSounds WEAPON_SOUND_ZOOM_IN / _OUT): the AUG ZoomIn /
// ZoomOut, the SG 553 the same (Weapon_sg556.*), the AWP Zoom / ZoomOut, the SSG 08 Zoom both ways, the SCAR-20 Zoom both
// ways, the G3SG1 Zoom / ZoomOut. In: a step to a deeper zoom; out: back to no scope (gdZoom).
export const ZOOM_EV = { aug: ['Weapon_AUG.ZoomIn', 'Weapon_AUG.ZoomOut'], sg553: ['Weapon_sg556.ZoomIn', 'Weapon_sg556.ZoomOut'], sniper: ['Weapon_AWP.Zoom', 'Weapon_AWP.ZoomOut'], ssg08: ['Weapon_SSG08.Zoom', 'Weapon_SSG08.Zoom'], scar20: ['Weapon_SCAR20.Zoom', 'Weapon_SCAR20.Zoom'], g3sg1: ['Weapon_G3SG1.Zoom', 'Weapon_G3SG1.ZoomOut'] };
for (const [g, [zin, zout]] of Object.entries(ZOOM_EV)) { E(`gun.${g}.zoom`, zin, take('scope'), { pv: .5, prate: 1.2 }); E(`gun.${g}.zoomout`, zout, take('scope'), { pv: .45, prate: 1 }); }
// G10 — Default.NearlyEmpty (every gun's WEAPON_SOUND_NEARLYEMPTY; game_sounds_weapons: volume 1.5, mixgroup Foley, its
// own curve, display_broadcast true): played with a shot that leaves the magazine at or under NEARLY_EMPTY of its size.
// The share is CS2's code, not its data — CS:GO's 20 %, as remembered (UNVERIFIED). Ours: a light click when not imported.
export const NEARLY_EMPTY = .2;
E('gun.nearlyempty', 'Default.NearlyEmpty', take('dry'), { pv: .25, prate: 1.7 });
// G11 — the Negev (weapons.vdata: m_flInaccuracyPitchShift −50, m_flInaccuracyAltSoundThreshold 0.02, WEAPON_SOUND_SINGLE_
// ACCURATE Weapon_Negev.SingleFocused): below the threshold its shot is the focused one; the pitch moves by shift × the
// shot's inaccuracy, in percent (rate 1 + −50 × ia / 100). The formula is CS:GO's FX_FireBullets as remembered — CS2's
// code, not in the files (UNVERIFIED); the two numbers are the file's.
E('gun.negev.focused', 'Weapon_Negev.SingleFocused', ['shot-negev', 'shot-negev-b', 'shot-negev-c'], { mix: 'gun', pr: 2, far: 'gun.negev.far', wet: 1 });
export const PITCH_SHIFT = { negev: { shift: -50, alt: .02, accurate: 'gun.negev.focused' } };
export const shotTone = (id, ia) => { const p = PITCH_SHIFT[id]; if (!p || !Number.isFinite(ia)) return null; return { rate: Math.max(.5, Math.min(1.5, 1 + p.shift * ia / 100)), ev: ia < p.alt ? p.accurate : null }; };
E('gun.casing', 'Bounce.Shell', take('casing'), { mix: 'impact', pr: 0, pv: .16, prate: 1.6 }); E('gun.casing.shotgun', 'Bounce.ShotgunShell', take('casing'), { mix: 'impact', pr: 0, pv: .16, prate: 1.05 });
E('gun.move', 'Weapon.WeaponMove1', [], { pr: 0 });
E('knife.draw', 'Weapon_Knife.Deploy', take('knifedraw'), { clip: 'draw', pv: .5 });
E('knife.slash', 'Weapon_Knife.Slash', take('slash'), { clip: 'light', pv: .7, prate: 1.05 }); E('knife.slash.heavy', 'Weapon_Knife.Swish.Heavy', take('slash'), { clip: 'heavy', pv: .9, prate: .85 });
E('knife.hit', 'Weapon_Knife.Hit', take('stab'), { pv: .8 }); E('knife.stab', 'Weapon_Knife.Stab', take('stab'), { pv: 1, prate: .9 }); E('knife.hitwall', 'Weapon_Knife.HitWall', take('wall'), { pv: .5 });
E('knife.inspect', null, [], { clip: 'inspect' });
for (const [k, P] of Object.entries(NADE_CS2)) {
  E(`nade.${k}.draw`, P + '.Draw', [], { clip: 'draw' }); E(`nade.${k}.pin`, k === 'molotov' ? 'Molotov.PreThrow' : P + '.PullPin', take('pin'), { clip: 'prime', pv: .8, ...(k !== 'molotov' ? { with: 'nade.gear.pullpin' } : {}) });   // (b13 nadesound review: every <Nade>.PullPin's child Grenade.PullPin.Gear — FILES, enable_child_events; Molotov.PreThrow has none)
  E(`nade.${k}.throw`, P + '.Throw', [], { clip: 'throw', syn: 'whoosh', ...(NADE_THROW_GEAR.has(k) ? { with: 'nade.gear.throw' } : {}) });
  E(`nade.${k}.bounce`, k === 'decoy' ? 'Flashbang.Bounce' : P + '.Bounce', take('bounce'), { mix: 'impact', pr: 1, pv: .6, prate: k === 'molotov' ? .8 : 1, ...(NADE_BOUNCE_CHILD[k] ? { with: NADE_BOUNCE_CHILD[k] } : {}) }); }
// (b13 nadesound) The grenade's own throw, not a gun's: each first-person clip sound of a grenade set goes through ITS CS2
// event (gdClip → nadeClipEvent) — the pin its .PullPin, the throw its .Throw (HEGrenade.Throw's delay 0.1 and its child
// Grenade.Throw.Gear), the arm's foley Grenade.PreThrow.Gear (overhand, 0.5, position_offset 60) / Grenade.ThrowUnder.Gear
// (underhand, 0.3), the draw's Draw.Gear (0.03, not broadcast) — FILES: the clips' CNmSoundEvents (animation/anims/
// viewmodel/grenade/*/throw_overhand_*.vnmclip: Grenade.PreThrow.Gear at 0, <Nade>.Throw at 0.087 of 0.767 s; underhand:
// Grenade.ThrowUnder.Gear) and game_sounds_weapons.vsndevts (HEGrenade / SmokeGrenade / IncGrenade.Throw: enable_child_events,
// soundevent_01 Grenade.Throw.Gear 0.2; Flashbang / Decoy / Molotov.Throw: none). Bounces: SmokeGrenade.Bounce's child
// SmokeGrenade.Bounce_Can (can_01/02, 1.0) and IncGrenade.Bounce's IncGrenade.Bounce_M (inc_grenade_bounce_m, 1.0) with
// them (FILES); the decoy has no bounce event of its own in CS2's files — its projectile's BounceSound is Flashbang.Bounce
// (SDK: cstrike15 decoy_projectile.cpp, as remembered — the decoy and the flash tink alike), no longer the dropped-weapon
// physics impact Grenade.ImpactHard (a grenade ITEM's surfaceprop sound, game_sounds_physics: the "gun drop" clatter).
E('nade.gear.prethrow', 'Grenade.PreThrow.Gear', [], { mix: 'foley', pr: 1 }); E('nade.gear.throwunder', 'Grenade.ThrowUnder.Gear', [], { mix: 'foley', pr: 1 });
E('nade.gear.throw', 'Grenade.Throw.Gear', [], { mix: 'foley', pr: 0 }); E('nade.gear.draw', 'Draw.Gear', [], { mix: 'foley', pr: 0 }); E('nade.gear.pullpin', 'Grenade.PullPin.Gear', [], { mix: 'foley', pr: 0 });   // (review: the pin's foley, 0.05 pitch 1.1, not broadcast — FILES; the default grenade's (decoy's) pullpin clip also names it at 6/30 s)
E('nade.smoke.bounce.can', 'SmokeGrenade.Bounce_Can', [], { mix: 'impact', pr: 1 }); E('nade.incendiary.bounce.m', 'IncGrenade.Bounce_M', [], { mix: 'impact', pr: 1 });
// A grenade set's clip sound (name: its file; clip: 'draw' / 'prime' / 'throw' / 'throwlow') → its own event id, or null.
const NADE_GEAR_EV = ['nade.gear.prethrow', 'nade.gear.throwunder', 'nade.gear.draw', 'nade.gear.pullpin'];
export function nadeClipEvent(set, name, clip) { if (!NADE_CS2[set] || typeof name !== 'string') return null; const gear = name.startsWith('fp-gear_') || NADE_GEAR_EV.some(id => RES[id]?.cs2 && RES[id].files.includes(name));   // (the clip's foley takes: CS2's gear_* files)
  if (clip === 'throw' || clip === 'throwlow') return gear ? (clip === 'throw' ? 'nade.gear.prethrow' : 'nade.gear.throwunder') : `nade.${set}.throw`;
  if (clip === 'draw') return gear ? 'nade.gear.draw' : `nade.${set}.draw`; if (clip === 'prime') return gear && set !== 'molotov' ? 'nade.gear.pullpin' : `nade.${set}.pin`; return null; }
E('nade.he.explode', 'BaseGrenade.Explode', take('he'), { mix: 'boom', pr: 3, pv: 1.5, far: 'nade.he.far', with: 'nade.he.effect', wet: 1, syn: 'blast' }); E('nade.he.effect', 'BaseExplosionEffect.Sound', [], { mix: 'boom', pr: 2, layer: 1 }); E('nade.he.far', 'BaseGrenade.ExplodeDistant', take('low'), { mix: 'boom', pr: 2, pv: 1.2, layer: 1 });   // (v53 HITS final: BaseGrenade.Explode's two child events — soundevent_01 = .ExplodeDistant and BaseExplosionEffect.Sound, explo_gas_can_01, game_sounds_weapons.vsndevts 23193 / 23333; that one has no mixgroup: Explosions, ours)
E('nade.flash.explode', 'Flashbang.Explode', take('flash'), { mix: 'boom', pr: 3, pv: 1.1, prate: 1.35, far: 'nade.flash.far', wet: .6, syn: 'pop' }); E('nade.flash.far', 'Flashbang.ExplodeDistant', [], { mix: 'boom', pr: 2, layer: 1 });
E('nade.flash.ring', 'Flashbang.Ring.Long', [], { cat: 'own', mix: 'ui', pr: 3, syn: 'ring' });
// (v53 HITS) CS2's three deafening rings (game_sounds_weapons.vsndevts: explosion_ring.vsnd, volume .1, its own time curve —
// Long to 4.18 s, Medium 3 s, Short 2 s): which one CS2's code picks is not in the files — ours, by how long you are
// blinded (FLASH_RING below). Played through the Effects input after the duck (ring), so the limiter and the glue hold it.
E('nade.flash.ring.medium', 'Flashbang.Ring.Medium', [], { cat: 'own', mix: 'ui', pr: 3, syn: 'ring' }); E('nade.flash.ring.short', 'Flashbang.Ring.Short', [], { cat: 'own', mix: 'ui', pr: 3, syn: 'ring' });
// (ms blinded — the flash's whole white-out, arena-nades.js flashBlind dur, 0 … FLASH.max 4.87 s since the CS2 flash curve:
// was hold + fade on the old ≤ 4 s scale, where 3.5 / 2.5 put a side-on flash on Long. Now the ring whose own length is
// nearest: Short 2 s, Medium 3 s, Long 4.18 s — the midpoints 2.5 and 3.6 s. A full-on flash (tier 0, ≥ 74 % strength)
// rings Long, a side-on one (tier 1, ≤ 3.4 s) Medium at most; ours, CS2's choice is game code)
export const FLASH_RING = { long: 3600, medium: 2500 };
export const flashRingEvent = ms => ms >= FLASH_RING.long ? 'nade.flash.ring' : ms >= FLASH_RING.medium ? 'nade.flash.ring.medium' : 'nade.flash.ring.short';
const RING_O = { ring: true, src: 'me' };
export function gdFlashRing(ms) { return gdPlay(flashRingEvent(ms), RING_O); }   // (arena-nades-view.js: false — not imported — plays its own sine)
E('nade.smoke.emit', 'BaseSmokeEffect.Sound', take('poof'), { mix: 'boom', pr: 2, pv: .9, far: 'nade.smoke.far', syn: 'hiss' }); E('nade.smoke.far', 'BaseSmokeEffect.SoundDistant', [], { mix: 'boom', pr: 1, layer: 1 });
E('nade.smoke.clear', 'SmokeGrenade.Clear', [], { mix: 'foley' });
E('nade.decoy.pop', null, [], { mix: 'impact', syn: 'pop' });
E('nade.molotov.ignite', 'Molotov.Start', take('glass'), { mix: 'boom', pr: 3, pv: 1, far: 'nade.molotov.far', with: 'nade.molotov.smash', syn: 'blast' }); E('nade.molotov.far', 'Molotov.StartDistant', [], { mix: 'boom', pr: 1, layer: 1 }); E('nade.molotov.smash', 'Molotov.Smash', [], { mix: 'boom', pr: 2, layer: 1 });
E('nade.incendiary.ignite', 'IncGrenade.Start', [], { mix: 'boom', pr: 3, pv: 1, far: 'nade.incendiary.far', with: 'nade.incendiary.pop', syn: 'blast' }); E('nade.incendiary.far', 'IncGrenade.Distant', [], { mix: 'boom', pr: 1, layer: 1 }); E('nade.incendiary.pop', 'IncGrenade.Pop', [], { mix: 'boom', pr: 2, layer: 1 });
E('nade.molotov.air', 'Molotov.StartFailed', take('glass'), { mix: 'boom', pr: 2, pv: .8, far: 'nade.molotov.far' }); E('nade.incendiary.air', 'IncGrenade.StartFailed', [], { mix: 'boom', pr: 2, pv: .8, far: 'nade.incendiary.far' });   // (FIRE final: CS2's StartFailed events carry the distant layer as their soundevent_01 — Molotov.StartDistant / IncGrenade.Distant, game_sounds_weapons.vsndevts; the can's stand-in is no bottle's glass: arena-nades-view's own pop)
E('nade.fire.loop', 'Inferno.Loop', take('fire'), { mix: 'loop', pr: 2, pv: .55, prate: .8 }); E('nade.fire.crackle', 'Inferno.Fire.Ignite', [], { mix: 'foley', pr: 0, cap: 3, syn: 'crackle' });   // (FIRE final: played as each flame lights — arena-nades-view onFlame; instance_limit 3, volume 0.3: the vsndevts)
E('nade.fire.fade', 'Inferno.FadeOut', [], { mix: 'foley' }); E('nade.fire.out', 'Molotov.Extinguish', [], { mix: 'boom', pr: 2, syn: 'douse' });   // (FIRE final: its own stand-in id — never the smoke's 'hiss')
// (steps and landings: CS2's Base.Footstep / Base.Land — reverb_wet 1.0, distance_effect_mix 1.0 / 0.6, the sound 20 HU over the
// feet: position_offset [0, 0, 20] — STEP_UP)
for (const [s, M] of Object.entries(STEP_CS2)) { E(`step.${s}`, `CT_${M}.StepLeft`, steps(s), { mix: 'step', pr: 2, pv: .55, wet: 1, dm: 1 }); E(`land.${s}`, `Land_${M}.StepLeft`, take('land'), { mix: 'step', pr: 2, pv: .45, wet: 1, dm: .6 }); }
// (b15 nukevents: CS2's own steps on a vent's sheet metal and on grating — scripts/surfaceproperties_footsteps.txt: metalvent →
// CT_MetalVent.StepLeft (metal_auto_01…06, reverb_wet 0.3, distance_effect_mix 0.6), metalgrate → CT_MetalGrate.StepLeft
// (metal_grate_01…08, volume 0.9, reverb_wet 1.0, dm 0.6); landing: Land_MetalVent / Land_MetalGrate.StepLeft (Base.Land) —
// game_sounds_footsteps.vsndevts. Until they are imported they sound as solid metal (rebuild: STEP_BASE).)
for (const [s, M, o] of [['metalvent', 'MetalVent', { wet: .3 }], ['metalgrate', 'MetalGrate', { wet: 1 }]]) { E(`step.${s}`, `CT_${M}.StepLeft`, steps('metal'), { mix: 'step', pr: 2, pv: .55, dm: .6, ...o }); E(`land.${s}`, `Land_${M}.StepLeft`, take('land'), { mix: 'step', pr: 2, pv: .45, dm: .6, wet: o.wet }); }
E('step.ladder', 'CT_Ladder.StepLeft', steps('metal'), { mix: 'step', pr: 2, pv: .5 });
// (b13 water: CS2's water — feet in it step as CT_Water.StepLeft (puddle_01…09, distance_effect_mix 0.6), waist deep as
// ct_wade.StepLeft, land as Land_WaterVol.StepLeft (water_splash_01…03, volume 0.4); going in / out: Water.PlayerEnter /
// Water.PlayerExit; bullets into it: Water.BulletImpact; a dropped gun, grenade or bomb: Physics.WaterSplash; an HE
// going off in it: Water.HEGrenade.Splash (delay 0.1) — game_sounds_footsteps / game_sounds_physics.vsndevts)
E('step.water', 'CT_Water.StepLeft', steps('grass'), { mix: 'step', pr: 2, pv: .5, wet: 1, dm: .6 }); E('step.wade', 'ct_wade.StepLeft', steps('grass'), { mix: 'step', pr: 2, pv: .55, wet: 1, dm: .6 });
E('land.water', 'Land_WaterVol.StepLeft', take('land'), { mix: 'step', pr: 2, pv: .45, wet: 1, dm: .6 }); E('land.wade', 'Land_WaterVol.StepLeft', take('land'), { mix: 'step', pr: 2, pv: .45, wet: 1, dm: .6 });
E('water.enter', 'Water.PlayerEnter', take('land'), { mix: 'step', pr: 1, pv: .3 }); E('water.exit', 'Water.PlayerExit', take('land'), { mix: 'step', pr: 1, pv: .25 });
E('impact.water', 'Water.BulletImpact', take('wall'), { mix: 'impact', pr: 0, pv: .3 }); E('water.splash', 'Physics.WaterSplash', take('bounce'), { mix: 'impact', pv: .45, prate: .6 });
E('nade.he.water', 'Water.HEGrenade.Splash', [], { mix: 'boom', pr: 2 }); E('nade.water', 'BaseEntity.EnterWater', take('bounce'), { mix: 'impact', pv: .3, prate: .6 }); E('water.swim', 'Player.Swim', steps('grass'), { mix: 'step', pr: 1, pv: .5, wet: 1, dm: .6 });   // (b15 water: swimming waist deep — CS2's Player.Swim, water_wade_01…06, volume 0.55: gd-water.js swimDue)   // (a grenade into water: SDK CBaseEntity::PhysicsCheckWaterTransition) E('step.ladder.wood', 'CT_Wood_Ladder.StepLeft', steps('wood'), { mix: 'step', pr: 2, pv: .5 });
E('step.gear.ct', 'Gear.CT', [], { mix: 'step', pr: 1, layer: 1 }); E('step.gear.t', 'Gear.T', [], { mix: 'step', pr: 1, layer: 1 }); E('player.jump', 'Default.WalkJump', [], { mix: 'step', pr: 1 });
for (const [m, cs] of Object.entries({ concrete: 'Concrete', wood: 'Wood', metal: 'SolidMetal', glass: 'Glass', sand: 'Sand', dirt: 'Dirt', plaster: 'drywall', tile: 'Tile', flesh: 'Flesh' }))
  E(`impact.${m}`, cs + '.BulletImpact', take(m === 'flesh' ? 'flesh' : m === 'glass' ? 'glass' : 'wall'), { mix: 'impact', pr: m === 'flesh' ? 1 : 0, pv: m === 'flesh' ? .55 : .35 });
E('impact.ricochet', 'FX_RicochetSound.Ricochet', [], { mix: 'impact', pr: 0 });
E('item.drop', 'weapon.Rifle.Impact', take('bounce'), { mix: 'impact', pv: .5, prate: .7 }); E('item.drop.pistol', 'weapon.Pistol.Impact', take('bounce'), { mix: 'impact', pv: .45, prate: .8 });
E('item.pickup', 'Player.PickupWeapon', take('pickup'), { pv: .6 }); E('item.pickup.c4', 'Player.PickupC4', take('pickup'), { pv: .6 });
// (bomb fix: syn — our own stand-ins, synthSamples c4.*, when CS2's files aren't imported: the syn 'beep' / 'key' named
// here before were never made (not SYNTH_KINDS), so without the import only arena-ui.js's plain sine beeped and the 10 s
// call, the trip and the warning were silent. pr 4: the one-shots — the 10 s call, the trip, the warning, the disarm —
// outrank the beeps (pr 3), so a beep never steals their voice.)
E('c4.initiate', 'c4.initiate', [], { mix: 'bomb', oeq: 1, pr: 3, syn: 'c4.key', pv: .7 }); E('c4.key', 'c4.keypressquiet', [], { mix: 'bomb', pr: 3, syn: 'c4.key', pv: .35 });
E('c4.beep', 'C4.PlantSound', [], { mix: 'bomb', oeq: 1, pr: 3, syn: 'c4.beep', pv: .6, with: 'c4.beep.b' }); E('c4.warn', 'C4.10Seconds', [], { mix: 'bomb', pr: 4, syn: 'c4.warn2', pv: .6 });
// (v53 DETAILS: the planted bomb's beep in CS2's files is two layers — C4.PlantSound c4_beep2 vol .9 + C4.PlantSoundB c4_beep3
// vol .5 pitch .9, the same 1300 HU curve — and in the last 10 s their own _10sec files, C4.PlantSound_10sec (delay .05)
// + C4.PlantSoundB_10sec (vol .6, delay .07): game_sounds_weapons.vsndevts 24304 / 24368 / 34856 / 34921. Playing the B
// layer with the A one is our reading of the matched curves and the 20 ms delay step; which plays when is game code.
// c4.flash: the dropped bomb's chirp, C4.LightFlash (c4_beep2 vol .3, to silence at 500 HU), played by its
// c4_timer_light_dropped particle — gd-c4-back.js createBombLights.)
E('c4.beep.b', 'C4.PlantSoundB', [], { mix: 'bomb', oeq: 1, pr: 3, layer: 1 }); E('c4.beep.10', 'C4.PlantSound_10sec', [], { mix: 'bomb', oeq: 1, pr: 3, syn: 'c4.beep10', pv: .6, with: 'c4.beep.b10' }); E('c4.beep.b10', 'C4.PlantSoundB_10sec', [], { mix: 'bomb', oeq: 1, pr: 3, layer: 1 });
E('c4.flash', 'C4.LightFlash', [], { mix: 'bomb', pr: 1, tvol: [[0, 0], [1, 1]] });
// (v53 DETAILS final: C4.LightFlash has use_time_volume_mapping_curve = true, time_volume_mapping_curve (0 s, 0) → (1 s, 1)
// (game_sounds_weapons.vsndevts 32656): tvol. What the curve's input time is, the files don't say (the sound stack's code
// is not in them). (v53 DETAILS final 2) Read as the voice's own elapsed time, the 0.158 s chirp (fp-c4_beep2.ogg) never
// passed 16 % of its volume — an authored event that can't be heard — so gdPlay now reads it at o.tvolT, the time since
// the emitter started: the dropped bomb's particle system (gd-c4-back.js passes ms since the drop). The chirp fades in
// over the first second after a drop and is at its full 0.3 after; no tvolT: the curve's last value. OUR READING,
// UNVERIFIED (an in-game comparison would settle it). The bomb's last-second sounds: C4.ExplodeTriggerTrip (items/nvg_on.vsnd, vol 1, 3000 HU to 0.61)
// and C4.ExplodeWarning (ui/arm_bomb.vsnd, vol .8, 3000 HU to 0.71, block_duration .5) — vsndevts 24493 / 24432; WHEN
// they play is game code (arena-defuse.js C4_END, UNVERIFIED).)
E('c4.trip', 'C4.ExplodeTriggerTrip', [], { mix: 'bomb', pr: 4, syn: 'c4.trip', pv: .7 }); E('c4.explodewarn', 'C4.ExplodeWarning', [], { mix: 'bomb', pr: 4, syn: 'c4.warn2', pv: .7 });
// (b12 bombsound) c4.plantquiet: the bomb set down at the plant's end (cstrike15 weapon_c4.cpp: EmitSound c4.plantquiet to
// the PAS at the planter — vol .4, Weapons, silent past 299 HU: game_sounds_weapons.vsndevts 23945). Its own event (no
// file before: nothing marked the plant's landing).
E('c4.plantquiet', 'c4.plantquiet', [], { mix: 'bomb', oeq: 1, pr: 3, syn: 'c4.key', pv: .4 });
E('c4.disarm.start', 'c4.disarmstart', [], { mix: 'bomb', oeq: 1, pr: 4 });
// (b14 defuse) A defuse cut short by turning away: CS2's DoSpark (game_sounds_weapons.vsndevts 35223 — vol .5 ±.1, Weapons,
// 1.0 at 6 HU to 0 at 1000 HU, weapon_c4zap_impact_01…03; NOTES 2023-11-08 "Brought back spark sound feedback when bomb
// defuse is cut short due to player spinning" — the link of this event to the cut is OURS: the only c4zap user). Without
// the import: our synthesized zap (syn), at its own level .5.
E('c4.spark', 'DoSpark', [], { mix: 'bomb', pr: 4, syn: 'c4.spark', pv: .5 }); E('c4.disarm.finish', 'c4.disarmfinish', [], { mix: 'bomb', oeq: 1, pr: 4 });   // (oeq: CS2's walls as a filter, no level cut — occShelfDb)
E('c4.explode', 'c4.explode', take('bomb'), { mix: 'boom', pr: 3, pv: 2, with: 'c4.explode.close', wet: 1.2, syn: 'blast' }); E('c4.explode.close', 'c4.explode.close', take('bomblow'), { mix: 'boom', pr: 3, pv: 2, layer: 1 });
// (b9) CS2's C4 shockwave (game_sounds_weapons.vsndevts, the new explosion): c4.shockwave.boom (c4_thump_01, heard from 557
// to 1435 HU; its child c4.explode.close near the bomb) and c4.shockwave.hit (c4_shockwave_hit_02 / _03, heard from 579 to
// 1100 HU — its file carries its own 0.5 s build-up, the "hit" as the wave arrives; child c4.shockwave.debris, delay .1).
// Both set the Shockwave mix layer (gd-c4-wave-view.js: spatial-audio duckLayer). Only CS2's files (tools/import-cs2-sounds.mjs
// --only c4.shockwave.boom,c4.shockwave.hit,c4.shockwave.debris,c4.explode.close): without them gdPlay is false and the
// old c4.explode + synth plays (arena-nades-view.js explosion).
E('c4.shockwave.boom', 'c4.shockwave.boom', [], { mix: 'boom', pr: 4, wet: 1.2, with: 'c4.explode.close' }); E('c4.shockwave.hit', 'c4.shockwave.hit', [], { mix: 'boom', pr: 4, wet: 1, with: 'c4.shockwave.debris' }); E('c4.shockwave.debris', 'c4.shockwave.debris', [], { mix: 'boom', pr: 2, layer: 1, wet: 1 });
E('c4.drop', 'weapon.C4.Impact', take('bounce'), { mix: 'impact', pv: .5, prate: .7 });
E('player.death', 'Player.Death', take('death'), { pr: 2, pv: .7 }); E('hurt.fall', 'Player.DamageFall', take('land'), { pr: 2, pv: .6 }); E('hurt.burn', 'Player.BurnDamage', [], { pr: 1 });
// ── Hit and headshot feedback (v53 S3, spec 2.2): the only sounds v53 adds. CS2's events, read in the local
// game_sounds_player.vsndevts (cs2ref): the helmet ("Armor") and bare-head variants of the attacker's feedback, the
// victim's and the onlookers' — Player.DamageHeadShotArmor.AttackerFeedback (headshot_armor_e1.vsnd, volume .5,
// block_other_name DeathHeadShotArmor), Player.DamageHeadShot.AttackerFeedback (headshot_noarmor_01…05),
// Player.DeathHeadShotArmor.AttackerFeedback (volume 0: its child events Player.DeathHeadShot.AttackerFeedback.Dink —
// headshot_armor_e1, volume .6, pitch 1.1 — and .Flesh — headshot_armor_flesh, volume .3),
// Player.DeathHeadShot.AttackerFeedback, Player.DamageHeadShot(Armor).Victim, Player.DamageHeadShot(Armor).Onlooker.
// cap: at most 2 voices of each at once (the oldest gives way); yours on the ui mix. syn: our own stand-in, synthesized
// once at the match's load (synthSamples below), played when no file of the event is there.
E('hurt.body', 'Player.DamageBody.Victim', [], { cat: 'own', mix: 'ui', pr: 3, cap: 2 }); E('hurt.head', 'Player.DamageHeadShot.Victim', [], { cat: 'own', mix: 'ui', pr: 3, cap: 2, pv: .5, syn: 'hs.flesh' });
E('hurt.head.helmet', 'Player.DamageHeadShotArmor.Victim', [], { cat: 'own', mix: 'ui', pr: 3, cap: 2, pv: .45, syn: 'hs.helmet' });
E('hurt.body.onlooker', 'Player.DamageBody.Onlooker', take('flesh'), { mix: 'impact', pr: 1, pv: .5, cap: 2 }); E('hurt.head.onlooker', 'Player.DamageHeadShot.Onlooker', take('flesh'), { mix: 'impact', pr: 1, pv: .5, cap: 2 });
E('hurt.head.helmet.onlooker', 'Player.DamageHeadShotArmor.Onlooker', [], { mix: 'impact', pr: 2, pv: .6, cap: 2, syn: 'hs.helmet' });   // (CS2's curve is the bare head's own — out to 1070 HU: the brighter ping is what carries)
// (v53 S3 fix) A headshot that KILLS: CS2's own Death* events for the victim and the onlookers (game_sounds_player.vsndevts:
// Player.DeathHeadShot.Victim line 4844 — vol .55, headshot_noarmor_02/04/05; Player.DeathHeadShotArmor.Victim 4844+210 —
// vol .7, player_damagebody_05–07, enable_child_events: soundevent_01 = Player.DeathHeadShot.Victim.Flesh (vol .2) and
// .Victim.Dink (vol .7); Player.DeathHeadShot.Onlooker 4917 — vol .5, headshot_noarmor_01–05; Player.DeathHeadShotArmor
// .Onlooker 4983 — vol .5, player_damagebody_05–07, children Player.DeathHeadShot.Flesh and .Dink). A parent with
// children plays its own files with both children as its layers (with: two ids).
E('hurt.head.kill', 'Player.DeathHeadShot.Victim', [], { cat: 'own', mix: 'ui', pr: 3, cap: 2, pv: .55, syn: 'hs.flesh' });
E('hurt.head.helmet.kill', 'Player.DeathHeadShotArmor.Victim', [], { cat: 'own', mix: 'ui', pr: 3, cap: 2, pv: .5, syn: 'hs.helmet', with: ['hurt.head.helmet.kill.dink', 'hurt.head.helmet.kill.flesh'] });
E('hurt.head.helmet.kill.dink', 'Player.DeathHeadShot.Victim.Dink', [], { cat: 'own', mix: 'ui', pr: 3, cap: 2, layer: 1 }); E('hurt.head.helmet.kill.flesh', 'Player.DeathHeadShot.Victim.Flesh', [], { cat: 'own', mix: 'ui', pr: 3, cap: 2, layer: 1 });
E('hurt.head.kill.onlooker', 'Player.DeathHeadShot.Onlooker', take('flesh'), { mix: 'impact', pr: 1, pv: .5, cap: 2 });
E('hurt.head.helmet.kill.onlooker', 'Player.DeathHeadShotArmor.Onlooker', [], { mix: 'impact', pr: 2, pv: .6, cap: 2, syn: 'hs.helmet', with: ['hurt.head.helmet.kill.onlooker.dink', 'hurt.head.helmet.kill.onlooker.flesh'] });
E('hurt.head.helmet.kill.onlooker.dink', 'Player.DeathHeadShot.Dink', [], { mix: 'impact', pr: 2, cap: 2, layer: 1 }); E('hurt.head.helmet.kill.onlooker.flesh', 'Player.DeathHeadShot.Flesh', [], { mix: 'impact', pr: 1, cap: 2, layer: 1 });
E('ui.hit', 'Player.DamageBody.AttackerFeedback', [], { cat: 'ui', mix: 'ui', pr: 3, cap: 2, pv: .4, syn: 'hit.body' }); E('ui.hit.head', 'Player.DamageHeadShot.AttackerFeedback', [], { cat: 'ui', mix: 'ui', pr: 3, cap: 2, pv: .5, syn: 'hs.flesh' });
E('ui.hit.helmet', 'Player.DamageHeadShotArmor.AttackerFeedback', [], { cat: 'ui', mix: 'ui', pr: 3, cap: 2, pv: .5, syn: 'hs.helmet' });
// (v53 HITS, H2) Body armour (game_sounds_player.vsndevts, the user's install): a chest / stomach hit on kevlar (the host's
// record ar — combat-logic.js hitMarks) is CS2's *BodyArmor* family, not the flesh one — the attacker's
// Player.DamageBodyArmor.AttackerFeedback (line 2924: kevlar_01–08, vol 1.2, pitch 1.3, block .05 s, instance limit 3)
// with its child .AttackerFeedbackFlesh (4031: mud_impact_bullet1/3/4, vol .3, delay .1), the victim's .Victim (3472:
// kevlar, vol 1.5, delay .05), the onlookers' .Onlooker (3354: vol .7, pitch 1.3, to 1100 HU) with .OnlookerFlesh;
// a kill: Player.DeathBodyArmor.AttackerFeedback (2834: kevlar, vol 1) with .AttackerFeedbackFlesh (5381: vol .5),
// .Victim (4768: vol 2, pitch .8, child Player.DeathBody.Flesh) and .Onlooker (4701). A knife's hit:
// Player.DamageBody.Knife.AttackerFeedback (6165) — sounds/common/null.vsnd: CS2 plays nothing for the attacker (ours too).
// Without CS2: our own kevlar tick (synthSamples hit.armor). Every one capped at 2 voices on the UI / impact mixes (spec 2.2).
E('ui.hit.armor', 'Player.DamageBodyArmor.AttackerFeedback', [], { cat: 'ui', mix: 'ui', pr: 3, cap: 2, pv: .4, syn: 'hit.armor', with: 'ui.hit.armor.flesh' }); E('ui.hit.armor.flesh', 'Player.DamageBodyArmor.AttackerFeedbackFlesh', [], { cat: 'ui', mix: 'ui', pr: 3, cap: 2, layer: 1 });
E('ui.hit.knife', 'Player.DamageBody.Knife.AttackerFeedback', [], { cat: 'ui', mix: 'ui', pr: 3, cap: 2, silent: 1 });
E('ui.kill.armor', 'Player.DeathBodyArmor.AttackerFeedback', take('kill'), { cat: 'ui', mix: 'ui', pr: 3, pv: .55, cap: 2, with: 'ui.kill.armor.flesh' }); E('ui.kill.armor.flesh', 'Player.DeathBodyArmor.AttackerFeedbackFlesh', [], { cat: 'ui', mix: 'ui', pr: 3, cap: 2, layer: 1 });
E('hurt.body.armor', 'Player.DamageBodyArmor.Victim', [], { cat: 'own', mix: 'ui', pr: 3, cap: 2, pv: .45, syn: 'hit.armor' }); E('hurt.body.armor.kill', 'Player.DeathBodyArmor.Victim', [], { cat: 'own', mix: 'ui', pr: 3, cap: 2, pv: .5, syn: 'hit.armor', with: 'hurt.body.kill.flesh' });   // (v53 HITS final: its child Player.DeathBody.Flesh, enable_child_events)
E('hurt.body.armor.onlooker', 'Player.DamageBodyArmor.Onlooker', [], { mix: 'impact', pr: 1, cap: 2, pv: .4, syn: 'hit.armor', with: 'hurt.body.armor.onlooker.flesh' }); E('hurt.body.armor.onlooker.flesh', 'Player.DamageBodyArmor.OnlookerFlesh', [], { mix: 'impact', pr: 1, cap: 2, layer: 1 });
E('hurt.body.armor.kill.onlooker', 'Player.DeathBodyArmor.Onlooker', [], { mix: 'impact', pr: 2, cap: 2, pv: .45, syn: 'hit.armor', with: 'hurt.body.kill.onlooker.flesh' });
// (v53 HITS final) A body kill without armour, and the onlookers' body hits: Player.DeathBody.Victim (line 4558: vol 2, pitch
// .8, player_damagebody_04…, child Player.DeathBody.Flesh — 3851: vol 2, pitch 1.3, delay .1), Player.DeathBody.Onlooker
// (4634: vol 2, pitch .8, the same child) — and Player.DamageBody.Onlooker (3417: mud_impact_bullet*, vol 1, pitch 1.3)
// for every body hit you see on someone else (hurt.body.onlooker above; it was defined and never played).
E('hurt.body.kill', 'Player.DeathBody.Victim', [], { cat: 'own', mix: 'ui', pr: 3, cap: 2, pv: .5, with: 'hurt.body.kill.flesh' }); E('hurt.body.kill.flesh', 'Player.DeathBody.Flesh', [], { cat: 'own', mix: 'ui', pr: 3, cap: 2, layer: 1 });
E('hurt.body.kill.onlooker', 'Player.DeathBody.Onlooker', take('flesh'), { mix: 'impact', pr: 2, cap: 2, pv: .5, with: 'hurt.body.kill.onlooker.flesh' }); E('hurt.body.kill.onlooker.flesh', 'Player.DeathBody.Flesh', [], { mix: 'impact', pr: 1, cap: 2, layer: 1 });
E('ui.kill', 'Player.DeathBody.AttackerFeedback', take('kill'), { cat: 'ui', mix: 'ui', pr: 3, pv: .55, cap: 2 }); E('ui.kill.head', 'Player.DeathHeadShot.AttackerFeedback', [], { cat: 'ui', mix: 'ui', pr: 3, pv: .6, cap: 2, syn: 'hs.kill' });
// (CS2's Player.DeathHeadShotArmor.AttackerFeedback has volume 0 itself and plays its child events — enable_child_events,
// soundevent_01 = .Flesh, .Dink: the helmet kill is those two here, the Dink with the Flesh as its layer.)
E('ui.kill.head.helmet', 'Player.DeathHeadShot.AttackerFeedback.Dink', [], { cat: 'ui', mix: 'ui', pr: 3, pv: .6, cap: 2, syn: 'hs.kill.helmet', with: 'ui.kill.head.helmet.flesh' });
E('ui.kill.head.helmet.flesh', 'Player.DeathHeadShot.AttackerFeedback.Flesh', [], { cat: 'ui', mix: 'ui', pr: 3, cap: 2, layer: 1 });
E('ui.buy', 'UIPanorama.buymenu_purchase', [], { cat: 'ui', mix: 'ui', pr: 2 }); E('ui.buy.fail', 'UIPanorama.buymenu_failure', [], { cat: 'ui', mix: 'ui', pr: 2 }); E('ui.menu', 'UIPanorama.buymenu_select', [], { cat: 'ui', mix: 'ui', pr: 1 });
E('nvg.on', null, [], { cat: 'own', mix: 'ui', pr: 2, syn: 'nvg.on' }); E('nvg.off', null, [], { cat: 'own', mix: 'ui', pr: 2, syn: 'nvg.off' });   // (GD 1.9.8, ours — CS2 has no goggles: the wearer's switch sounds, synthesized; played on the wearer's page only)
E('ui.ping', 'UI.PlayerPing', [], { cat: 'ui', mix: 'ui', pr: 2, cap: 2 });   // (b12 radar: CS2's player ping — game_sounds_ui.vsndevts UI.PlayerPing: volume 1, sounds/player/playerping.vsnd, flat to 300 HU, mixgroup UI)
E('ui.round.won', 'UIPanorama.round_report_round_won', [], { cat: 'ui', mix: 'ui', pr: 2 }); E('ui.round.lost', 'UIPanorama.round_report_round_lost', [], { cat: 'ui', mix: 'ui', pr: 2 });
E('world.glass.break', 'Glass.Break', take('glass'), { mix: 'impact', pr: 1, pv: 1 }); E('world.break', 'Wood.Break', take('wall'), { mix: 'impact', pr: 1, pv: .8 });
E('world.door.open', 'Door.wood_full_open', [], { pr: 1 }); E('world.door.close', 'Door.wood_full_close', [], { pr: 1 });
// The round's end: CS2's default music kit (soundevents/music/valve_cs2_01/game_sounds_music: Music.WonRound / LostRound —
// volume 1, snd_roundend_volume, priority 4, test_mvp_block; Music.MVPAnthem — volume .9, snd_mvp_volume, priority 5,
// block_won_lost, stop_music). 2D on the Music bus (Settings → Audio → Music). Which one: roundEndEvent below.
// The rest of a kit's round (the same file, the user's install — every kit names them Music.<Role>.<kit>): StartRound in
// the freeze (priority 2, stop_music, a loop between startpoint_01 and endpoint_01, gain 1 → .5 from 4 to 12 s, fade-out
// 1.5 s), StartAction when the freeze ends (priority 2, stop_start_round, stop_at_time 10, gain 1 → .2 from 4 to 12 s,
// fade-out 3 s), TenSecCount at 10 s left (priority 3, stop_start_round, fade-out .5), BombPlanted at the plant (priority
// 3, stop_start_round, stop_tensec_count, gain 1 → .3 from 1 to 6 s), BombTenSecCount at 10 s to the blast (priority 3,
// stop_bomb_planted, fade-out .5), DeathCam when you die (stop_start_round, stop_won_mvp). mp: CS2's priority (4 won /
// lost, 5 the anthem); pr stays ≤ 3, so on a full voice pool a song never takes a bomb one-shot's voice (pr 4).
// Each kit's own copy: the import's music.<role>@<kit> ids (rebuild below), the default kit's under these plain ids.
// Their loop points, stop time and fades come with the import (models.gdSounds: pts, loop, stopAt, fadeIn, fadeOut).
const MU = { cat: 'music', mix: 'music' };
E('music.won', 'Music.WonRound.valve_cs2_01', [], { ...MU, pr: 3, mp: 4 }); E('music.lost', 'Music.LostRound.valve_cs2_01', [], { ...MU, pr: 3, mp: 4 });
E('music.mvp', 'Music.MVPAnthem.valve_cs2_01', [], { ...MU, pr: 3, mp: 5 });
E('music.start', 'Music.StartRound.valve_cs2_01', [], { ...MU, pr: 2, mp: 2 }); E('music.action', 'Music.StartAction.valve_cs2_01', [], { ...MU, pr: 2, mp: 2 });
E('music.ten', 'Music.TenSecCount.valve_cs2_01', [], { ...MU, pr: 3, mp: 3 }); E('music.bomb', 'Music.BombPlanted.valve_cs2_01', [], { ...MU, pr: 3, mp: 3 });
E('music.bomb10', 'Music.BombTenSecCount.valve_cs2_01', [], { ...MU, pr: 3, mp: 3 }); E('music.death', 'Music.DeathCam.valve_cs2_01', [], { ...MU, pr: 2, mp: 2 });
// A kit's roles → CS2's event name (tools/import-cs2-sounds.mjs MUSIC_ROLES is the same table).
export const MUSIC_ROLES = { won: 'WonRound', lost: 'LostRound', mvp: 'MVPAnthem', start: 'StartRound', action: 'StartAction', ten: 'TenSecCount', bomb: 'BombPlanted', bomb10: 'BombTenSecCount', death: 'DeathCam' };
export const DEFAULT_KIT = 'valve_cs2_01';
// The round's start: CS2's round start radio in a voice (talker: scripts/talker/<voice>.vrr, the lines of its four round
// start concepts — tools/import-cs2-sounds.mjs reads them from the install), 2D on the Interface bus, your team only.
// CS2's agents → their voice: items_game's vo_prefix where an agent has one, else the agent's own set (its model folder);
// the sides' defaults are CS2's map-based agents (ctm_sas, tm_phoenix). Valve's lines are never shipped: no placeholder.
export const VOICE_OF = { ctm_sas: 'sas', ctm_st6: 'seal', ctm_swat: 'swat', ctm_fbi: 'fbihrt', ctm_gendarmerie: 'gendarmerie_male', ctm_diver: 'seal_diver_01', tm_phoenix: 'phoenix', tm_leet: 'leet', tm_balkan: 'balkan', tm_professional: 'professional', tm_jungle_raider: 'jungle_male' };
export const VOICE_VARIANT = { ctm_diver_varianta: 'seal_fem', ctm_diver_variantb: 'seal_diver_01', ctm_diver_variantc: 'seal_diver_02', ctm_fbi_variantb: 'fbihrt_epic', ctm_gendarmerie_variantc: 'gendarmerie_fem_epic', ctm_st6_varianti: 'seal_epic', ctm_st6_variantk: 'gsg9', ctm_swat_variante: 'swat_epic', ctm_swat_variantf: 'swat_fem', ctm_swat_variantk: 'swat_fem',
  tm_balkan_varianth: 'balkan_epic', tm_jungle_raider_variantb: 'jungle_male_epic', tm_jungle_raider_variantb2: 'jungle_male_epic', tm_jungle_raider_variante: 'jungle_fem_epic', tm_jungle_raider_variantf: 'jungle_fem', tm_jungle_raider_variantf2: 'jungle_fem', tm_leet_variantf: 'leet_epic', tm_professional_varg: 'professional_fem', tm_professional_varj: 'professional_fem' };
export const SIDE_VOICE = { ct: 'sas', t: 'phoenix' };
// An agent's CS2 model ('CS2: agents/models/ctm_sas/ctm_sas (Steam depot)', models.agents[side].from) → its voice, or null.
export const voiceOfModel = from => { const m = /agents\/models\/([a-z0-9_]+)\/([a-z0-9_]+)/i.exec(String(from || '')); if (!m) return null; const f = m[1].toLowerCase(), v = m[2].toLowerCase(); return VOICE_VARIANT[v] || (/^tm_professional_varf\d*$/.test(v) ? 'professional_epic' : VOICE_OF[f] || null); };
// The voices worth importing for a computer's agents (models.agents): theirs and the sides' defaults.
export const roundStartVoices = (agents = {}) => [...new Set([voiceOfModel(agents?.ct?.from), voiceOfModel(agents?.t?.from), SIDE_VOICE.ct, SIDE_VOICE.t].filter(Boolean))];
export const RADIO_VOICES = [...new Set([...Object.values(VOICE_OF), ...Object.values(VOICE_VARIANT), 'professional_epic'])];
for (const v of RADIO_VOICES) E(`radio.start.${v}`, null, [], { cat: 'radio', mix: 'radio', pr: 3, talker: v });
// A grenade thrown: CS2's throw voice line (gd-nade-vo.js — TLK_Radio.FireInTheHole / .Flashbang / .Smoke / .Decoy /
// .Molotov / .Incendiary of the voice's response rules, sets in that order) in the side's agent voice. Placed at the
// thrower's head (yours 2D) on the VO mix group, CS2's flat distance curve and no occlusion come with the import (its
// lines' own tuning); distance_effect_mix 0 (dm). Team radio: gd-nade-vo.js decides who hears it. Nothing shipped.
for (const v of RADIO_VOICES) E(`vo.nade.${v}`, null, [], { cat: 'world', mix: 'radio', pr: 2, dm: 0, talker: v, concepts: NADE_VO_CONCEPTS });
// The voice event a side's grenade line plays from: the room's agent's for that side, else the side's default voice —
// whichever this room imported (null: none: silent, no stand-in).
export const nadeVoEvent = side => { const a = 'vo.nade.' + (SIDE_NOW[side] || ''), b = 'vo.nade.' + (SIDE_VOICE[side] || ''); return RES[a]?.files?.length ? a : RES[b]?.files?.length ? b : null; };
// A radio call (CS2's classic radio commands and chat wheel — gd-radio.js RADIO_VO_CONCEPTS, sets in that order) and a bot's
// chatter (BOT_VO_CONCEPTS): CS2's talker lines in the side's agent voice, placed at the speaker's head (yours 2D) like the
// grenade lines, with the import's own tuning (VO mix group, flat distance curve, no occlusion). maxLines: a voice has
// some 100–250 playable lines here (the importer's MAX_VO_LINES). Never prewarmed (gdPrewarm's PREWARM doesn't match vo.*):
// a line is decoded when first said and a few dozen kept (gd-radio-vo.js) — on Low, ~220 decoded lines would be ~40 MB.
for (const v of RADIO_VOICES) { E(`vo.radio.${v}`, null, [], { cat: 'world', mix: 'radio', pr: 2, dm: 0, talker: v, concepts: RADIO_VO_CONCEPTS, maxLines: 400 }); E(`vo.bot.${v}`, null, [], { cat: 'world', mix: 'radio', pr: 2, dm: 0, talker: v, concepts: BOT_VO_CONCEPTS, maxLines: 400 }); }
// The voice event a side's radio call (bot: a bot's chatter) plays from: the room's agent's voice, else the side's default.
export const radioVoEvent = (side, bot = false) => { const f = bot ? 'vo.bot.' : 'vo.radio.', a = f + (SIDE_NOW[side] || ''), b = f + (SIDE_VOICE[side] || ''); return RES[a]?.files?.length ? a : RES[b]?.files?.length ? b : null; };
// (CS2's announcer — "Counter-Terrorists win", vo/announcer/cs2_classic ctwin / terwin — is in the install but not one of
// the round's three music sounds asked for: no event.)

// CS2's reference values for each event above (gd-sounds-ref.js, generated from the local game_sounds_*.vsndevts by
// tools/import-cs2-sounds.mjs --ref): [volume, distance curve [[HU, gain]…], instance limit per source (0: none),
// occlusion intensity, pitch lo, pitch hi, delay s]. The curves' points are CS2's; between them this game interpolates
// linearly (CS2 draws a smooth spline through the same points: an approximation only between points). A placeholder
// plays with CS2's curve, limit and occlusion but its own level; a CS2 file with all of CS2's values.
export { REF };

const NO = {};
export const curveGain = (curve, hu) => { if (!curve || !curve.length) return 1; if (hu <= curve[0][0]) return curve[0][1]; for (let i = 1; i < curve.length; i++) { const p = curve[i], q = curve[i - 1]; if (hu <= p[0]) return q[1] + (p[1] - q[1]) * (hu - q[0]) / ((p[0] - q[0]) || 1); } return curve[curve.length - 1][1]; };
// (past its last point CS2 holds the last value; under CULL — about −34 dB — this game makes no voice at all)
export const CULL = .02;

// ── Each event resolved once (not per play): the room's CS2 override replaces files AND tuning (a placeholder's level or
// rate never reaches a CS2 file — GD-AUD-07); without one, the placeholder with CS2's curve, limit and occlusion. ──
const MIX_I = {}, CAP = []; for (const [k, n] of Object.entries(MIX)) { MIX_I[k] = CAP.length; CAP.push(n); }
let OV = {}; const RES = {};
// The round's music and radio, under CS2's own volume (this game's levels: CS2's files are mastered hot — the stingers and
// the radio lines measure about −11 LUFS, the radio already band-limited in the file — and the round end must not cover
// the bomb or the round's UI; the Music slider scales the music on top). Needs a person with headphones to settle.
export const CAT_LEVEL = { music: .5, radio: 1 };   // (v53 HITS: the radio's .7 is now CS2's own VO mix group, .34 — MIXGROUP_VOL)
// (v53 HITS, the audio audit) CS2's mix-group volumes — scripts/soundmixers.txt, its Default_Mix (the user's install):
// every event's level × its group's vol, as CS2 mixes (CS2's own file at its event volume, or our stand-in at its pv).
// The group: the event's own mixgroup in its .vsndevts where it differs from its voice category's (mixGroupOf: casings,
// drops and breaks Physics; grenade bounces Foley; doors World; the flash ring Explosions; hurt sounds PlayerDamage /
// PlayerVictim; attacker feedback PlayerAttackerFeedback), else the category's (gun Weapons, far WeaponsDistant, step
// Footsteps, impact BulletImpacts, foley Foley, boom Explosions, bomb Weapons, ui UI, radio VO).
export const MIXGROUP_VOL = { Weapons: .6, WeaponsDistant: .6, Footsteps: .8, BulletImpacts: .3, Foley: 1, UI: 1, Explosions: .7, ExplosionsDistant: .7, Physics: .8, World: .4, VO: .34, PlayerDamage: 1, PlayerVictim: 1, PlayerAttackerFeedback: 1, Music: 1 };
const GROUP_OF_MIX = { gun: 'Weapons', far: 'WeaponsDistant', step: 'Footsteps', impact: 'BulletImpacts', foley: 'Foley', boom: 'Explosions', bomb: 'Weapons', ui: 'UI', loop: 'Foley', music: 'Music', radio: 'VO' };
export function mixGroupOf(e) { const id = e.id;
  if (/^hurt\./.test(id) || id === 'impact.flesh') return e.cat === 'own' ? 'PlayerVictim' : 'PlayerDamage';
  if (/^ui\.(hit|kill)/.test(id)) return 'PlayerAttackerFeedback';
  if (/^bullet\.nearmiss/.test(id)) return 'PlayerDamage';   // (v53 batch 4b: BulletBy.Supersonic.* — CS2's own mixgroup)
  if (/^(gun\.casing|item\.drop|c4\.drop|world\.(glass\.)?break|nade\.smoke\.clear)/.test(id)) return 'Physics';   // (b13: the decoy's bounce is Flashbang.Bounce now — Foley, below)
  if (/^nade\.\w+\.bounce(\.\w+)?$/.test(id)) return 'Foley';   // (b13: the bounces' child layers too — Bounce_Can / Bounce_M are Foley)
  if (id === 'c4.key') return 'Foley';   // (b12 bombsound: c4.keypressquiet's own mixgroup — vsndevts 23878 — not the bomb's Weapons)
  if (/^world\.door/.test(id)) return 'World';
  if (/^nade\.flash\.ring/.test(id)) return 'Explosions';
  if (e.mix === 'boom' && e.layer && /\.far$/.test(id)) return 'ExplosionsDistant';
  return e.cat === 'radio' ? 'VO' : GROUP_OF_MIX[e.mix] || 'Foley'; }
const groupVol = e => MIXGROUP_VOL[mixGroupOf(e)] ?? 1;
function resolve(id, e = EVENTS[id]) { const o = OV[id], R = e.cs ? REF[e.cs] : null, cs2 = !!o?.files?.length, pr = e.prate || 1;
  return { id, e, cs2, files: cs2 ? o.files : e.f, vol: (cs2 ? (Number.isFinite(+o.vol) ? +o.vol : 1) * (CAT_LEVEL[e.cat] ?? 1) : (e.pv ?? 1)) * groupVol(e), silent: !!e.silent, curve: (cs2 && o.curve?.length ? o.curve : R?.[1]) || null,
    limit: (cs2 ? o.limit : null) ?? R?.[2] ?? 0, occl: (cs2 ? o.occl : null) ?? R?.[3] ?? .5, plo: cs2 ? (o.pitch?.[0] ?? 1) : pr * .97, phi: cs2 ? (o.pitch?.[1] ?? 1) : pr * 1.03,
    delay: cs2 ? (+o.delay || 0) : +e.pd || 0, mi: MIX_I[e.mix],   /* (pd: a stand-in's own delay — v53 ZEUS) */ pr: e.pr, cat: e.cat, flat: e.cat === 'ui' || e.cat === 'music' || e.cat === 'radio', sets: cs2 && Array.isArray(o.sets) ? o.sets : null,
    far: e.far || null, with: e.with || null, wet: e.wet || 0, dm: e.dm ?? (e.layer && e.mix !== 'step' ? 0 : DMIX[e.mix] ?? .5),
    cap: e.cap || 0, syn: e.syn && SYNTH_KINDS.includes(e.syn) ? e.syn : null, tvol: e.tvol || null, oeq: !!e.oeq, mus: cs2 && e.cat === 'music' ? musicOf(o) : null }; }
// A kit track's play rules from the import (CS2's csgo_music fields): pts — per file [startpoint, endpoint] (s; the start
// offset, and the loop's end when loop_track and endpoint > startpoint), stopAt (stop_at_time), fadeIn (volume_fade_initial
// [in min s, in max s, gain at min, gain at max]), fadeOut (volume_fade_out_input_max s: every stop of it fades this long).
const musicOf = o => ({ pts: Array.isArray(o.pts) ? o.pts : null, loop: !!o.loop, stopAt: +o.stopAt > 0 ? +o.stopAt : 0, fadeIn: Array.isArray(o.fadeIn) && o.fadeIn.length === 4 && o.fadeIn.every(Number.isFinite) ? o.fadeIn : null, fadeOut: +o.fadeOut > 0 ? +o.fadeOut : 1.6 });   // (tvol: v53 DETAILS — CS2's time_volume_mapping_curve [[s, gain]…], the voice's gain over its elapsed time)   // (v53 S3: cap — voices of this event at once; syn — our synthesized stand-in, only the kinds synthSamples makes)
// CS2's distance_effect_mix (how much of its distance filtering an event takes): a gun's Single 1.0, its SingleDistant 0
// (the far layer is already the distant sound), BaseGrenade.Explode 0, bounces / clip-outs .5, footsteps 1.0, landings .6.
const DMIX = { gun: 1, far: 0, step: 1, impact: .5, foley: .5, boom: 0, bomb: .5, loop: 0 };
// Every kit's own copy (music.<role>@<kit>, the import's --kits): resolved from its role's event, with that kit's files.
const KIT_ID = /^music\.(\w+)@([\w.-]+)$/;
function rebuild(ov) { OV = ov || {}; for (const id in RES) if (!EVENTS[id]) delete RES[id]; for (const id in EVENTS) RES[id] = resolve(id);
  for (const k in STEP_BASE) for (const p of ['step.', 'land.']) if (!RES[p + k]?.cs2 && RES[p + STEP_BASE[k]]?.cs2) RES[p + k] = RES[p + STEP_BASE[k]];   // (b15: a vent or grate without its own CS2 import steps as CS2's solid metal)
  for (const id in OV) { const m = KIT_ID.exec(id), e = m && EVENTS['music.' + m[1]]; if (e && OV[id]?.files?.length) RES[id] = resolve(id, { ...e, id, cs: 'Music.' + (MUSIC_ROLES[m[1]] || m[1]) + '.' + m[2] }); } }
rebuild({});
export const gdEvent = id => RES[id] || null;
export const setGdOverrides = ov => rebuild(ov);   // (tests; the room's models.gdSounds otherwise)
let ovLoad = null;
export const loadGdOverrides = () => ovLoad ??= (typeof fetch === 'function' ? userAssets().catch(() => null) : Promise.resolve(null)).then(ua => { rebuild(ua?.models?.gdSounds || {}); setAgentVoices(ua?.models?.agents); setMusicKits(ua?.models?.musicKits, ua?.models?.musicKitNames); return roomSoundNames().catch(() => null); });
// The voice each side's radio speaks in: the room's agent for that side (cs2-agents.js draws it), else the side's default.
const SIDE_NOW = { ...SIDE_VOICE };
export function setAgentVoices(agents) { for (const s of ['ct', 't']) SIDE_NOW[s] = voiceOfModel(agents?.[s]?.from) || SIDE_VOICE[s]; }
export const teamVoice = side => SIDE_NOW[side] || null;

// ── The ear: the listener's position read straight from the context (no object made); its forward / up as lab.js set
// them this frame (spatial-audio listenerFrame). ──
let ctx = null; const ear = { x: 0, y: 0, z: 0 }, LF = { fx: 0, fy: 0, fz: -1, ux: 0, uy: 1, uz: 0 };
const readEar = () => { const L = ctx.listener; if (L.positionX) { ear.x = L.positionX.value; ear.y = L.positionY.value; ear.z = L.positionZ.value; } listenerFrame(LF); return ear; };

// ── Where a placed sound seems to be, besides how loud (package U: "a player running in mid sounds next to me, and I can't
// tell where"). CS2 gives distance, walls and direction more than a level: Steam Audio's HRTF (here the PannerNode's
// 'HRTF'), its distance filtering (each event's distance_effect_mix), its occlusion (occlusion_intensity over baked
// occlusion). This game's approximation — one lowpass and one gain per voice, set when the sound starts (a step lasts
// ~0.3 s), numbers only (no object):
//  · walls: occ (0 … 1, lab.js: 1 − e^(−Σ density × thickness) over the CS2 sight boxes crossed) × √intensity → up to
//    −24 dB and a lowpass down to 500 Hz. A footstep (intensity .375) behind one 26 HU concrete wall (occ .65): −9.6 dB,
//    ~4.3 kHz; before, −1.2 dB and 14 kHz: no wall could be heard. Floors count the same (the line crosses them).
//  · distance: the highs fade with distance — 20 kHz close, 3 kHz at 2500 HU (a gun's last curve point) — × the event's
//    distance_effect_mix (footsteps 1.0: ~8.7 kHz at their 1100 HU edge); with the reverb send rising with distance
//    (gdPlay: CS2's reverb_wet), a far step sounds far, not just quiet.
//  · behind: equalpower voices (far, low-priority — no front / back of their own) lose their top behind the ear (to
//    5 kHz straight behind, the lowpass). HRTF voices already carry the head's front / back colour: only a gentle
//    high-shelf on top (−5 dB over 8 kHz straight behind, × the event's distance_effect_mix ×2, none for an explosion's
//    0) — a 5 kHz lowpass there made a close open enemy behind you as dull as one behind a wall (review U). Horizontal: a
//    sound right under or over you is neither in front nor behind (the HRTF's elevation and the floor's occlusion tell
//    those). The wall / distance / behind amounts (occDb, occHz, airHz, backHz, backDb) are this game's tuning, not CS2
//    data (CS2 gives the per-event occlusion_intensity and distance_effect_mix they scale) — a headphones check sets them.
export const CUE = { occDb: 24, occHz: 500, airHz: 3000, airHu: 2500, backHz: 5000, backDb: 5, shelfHz: 8000, open: 16000 };
export const cue = { gain: 1, hz: 20000, back: 0, shelf: 0 };
export function placeCue(dx, dy, dz, hu, occ, intensity, dmix, f, out = cue, hrtf = false) {
  const o = Math.max(0, Math.min(1, +occ || 0)) * Math.sqrt(Math.max(0, +intensity || 0)); out.gain = Math.pow(10, -CUE.occDb * o / 20);
  let hz = 20000 * Math.pow(CUE.occHz / 20000, o); const a = Math.min(1, hu / CUE.airHu) * (dmix || 0); if (a > 0) hz = Math.min(hz, 20000 * Math.pow(CUE.airHz / 20000, a));
  // (the way you face, level: forward's level part, plus up's when you look steeply down or up — up then leans the way you face)
  const hx = f.fx - f.fy * f.ux, hz2 = f.fz - f.fy * f.uz, hl = Math.hypot(hx, hz2), dl = Math.hypot(dx, dz), d = Math.hypot(dx, dy, dz);
  const b = hl > 1e-6 && dl > 1e-6 ? Math.max(0, -(dx * hx + dz * hz2) / (hl * dl)) * (dl / d) : 0; if (b > 0 && !hrtf) hz = Math.min(hz, 20000 * Math.pow(CUE.backHz / 20000, b));
  out.shelf = hrtf && b > 0 ? -CUE.backDb * b * Math.min(1, 2 * (dmix || 0)) : 0; out.hz = hz; out.back = b; return out; }

// (b12 bombsound) CS2's walls are a filter, never a level cut: its csgo_mega stack (soundstacks_csgo_mega.vsndstck) sends the
// occlusion only to the voice graph's eq_occlusion (× occlusion_frequency_scale) and eq_occlusion_mix (= the event's
// occlusion_intensity), and csgo_voice_main.vmix's OcclusionFilter is a 12 dB/oct lowpass at 0 dB gain crossfaded by that
// mix — the dry part (1 − intensity) passes at full level. Events marked oeq (the bomb's plant, defuse, landing and
// beeps: what players listen for through walls) take that: no gain cut, a high shelf for the crossfaded lowpass — its
// depth 20·log10(1 − intensity × occ) (c4.disarmstart's .3 behind a full wall: −3.1 dB above the cutoff), its corner
// the occluded lowpass's (CUE.occHz at full occlusion). Other events keep this game's −24 dB × occ × √intensity until
// the audio mix is retuned as a whole (a headphones check: footsteps through walls would get much louder).
export const occShelfDb = (occ, intensity) => Math.max(-24, 20 * Math.log10(Math.max(1e-3, 1 - Math.max(0, Math.min(1, +intensity || 0)) * Math.max(0, Math.min(1, +occ || 0)))));
export const occShelfHz = occ => 20000 * Math.pow(CUE.occHz / 20000, Math.max(0, Math.min(1, +occ || 0)));
// ── Walls (GD-AUD-03): how blocked a point is (0 … 1, the game's hook: lab.js, a couple of bounded lines through the
// map's boxes), evaluated once when a sound starts, kept 250 ms for that spot and ear (a burst's shots, a run's steps
// reuse it), at most OCC_BUDGET new lines every 50 ms (a 5v5 fight: past it, the nearest cached answer or none). ──
let occFn = null; export const setGdOcclusion = fn => { occFn = typeof fn === 'function' ? fn : null; OCN = 0; };
const OCC_N = 32, OCC_MS = 250, OCC_BUDGET = 6, OC = new Float64Array(OCC_N * 7); let OCN = 0, OCI = 0, ocT = -1e9, ocUsed = 0;
export const occStats = { evaluated: 0, cached: 0, skipped: 0 };
function occlusionAt(x, y, z, now) { if (!occFn) return 0; let near = -1, nd = 1e9;
  for (let i = 0; i < OCN; i++) { const k = i * 7; if (now - OC[k + 3] > OCC_MS || Math.abs(OC[k + 4] - ear.x) > 1 || Math.abs(OC[k + 5] - ear.z) > 1 || Math.abs(OC[k + 6] - ear.y) > 1) continue;
    const d = Math.abs(OC[k] - x) + Math.abs(OC[k + 1] - y) + Math.abs(OC[k + 2] - z); if (d < 2) { occStats.cached++; return OCV[i]; } if (d < nd) { nd = d; near = i; } }
  if (now - ocT > 50) { ocT = now; ocUsed = 0; } if (++ocUsed > OCC_BUDGET) { occStats.skipped++; return near >= 0 && nd < 12 ? OCV[near] : 0; }
  let v = 0; try { v = Math.max(0, Math.min(1, +occFn(x, y, z) || 0)); } catch {} occStats.evaluated++;
  const i = OCI, k = i * 7; OCI = (OCI + 1) % OCC_N; if (OCN < OCC_N) OCN++; OC[k] = x; OC[k + 1] = y; OC[k + 2] = z; OC[k + 3] = now; OC[k + 4] = ear.x; OC[k + 5] = ear.z; OC[k + 6] = ear.y; OCV[i] = v; return v; }
const OCV = new Float64Array(OCC_N);

// ── Voices (GD-AUD-05): a fixed pool; CS2's instance limit per source and event (a gun's Single is 1: the next shot
// fades the last over CS2's 0.1 s fadetime), caps per mix and in all; a full mix gives up its lowest priority, quietest
// voice, or drops the newcomer when all outrank it (the bomb, a defuse, a close enemy's steps stay heard). ──
const FADE = .1;
const SLOTS = Array.from({ length: VOICES }, () => ({ busy: false, end: 0, mi: 0, src: null, id: null, pr: 0, lvl: 0, t0: 0, s: null, g: null }));
export const voiceStats = { started: 0, stolen: 0, dropped: 0, culled: 0, live: 0, peak: 0, nodes: 0, music: 0, radio: 0, capped: 0 };   // (music, radio: the round's sounds started — tests)
function release(v, t, fade) { v.busy = false; const s = v.s, g = v.g; v.s = v.g = null; if (!fade || !s) return; voiceStats.stolen++;
  try { g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + FADE); s.stop(t + FADE + .02); } catch {} }
const worse = (a, b) => !b || a.pr < b.pr || (a.pr === b.pr && (a.lvl < b.lvl || (a.lvl === b.lvl && a.t0 < b.t0)));
function acquire(r, src, lvl, t) { let free = null, inMix = 0, same = 0, oldSame = null, wMix = null, wAll = null, live = 0, ev = 0, oldEv = null;
  for (let i = 0; i < SLOTS.length; i++) { const v = SLOTS[i]; if (v.busy && v.end <= t) release(v, t, false);
    if (!v.busy) { free ??= v; continue; } live++;
    if (v.mi === r.mi) { inMix++; if (v.pr <= r.pr && worse(v, wMix)) wMix = v; }
    if (src !== null && v.src === src && v.id === r.id) { same++; if (!oldSame || v.t0 < oldSame.t0) oldSame = v; }
    if (r.cap > 0 && v.id === r.id) { ev++; if (!oldEv || v.t0 < oldEv.t0) oldEv = v; }   // (v53 S3: the event's own cap, whoever plays it)
    if (v.pr <= r.pr && worse(v, wAll)) wAll = v; }
  voiceStats.live = live;
  if (r.limit > 0 && same >= r.limit) { release(oldSame, t, true); return oldSame; }
  if (r.cap > 0 && ev >= r.cap) { release(oldEv, t, true); voiceStats.capped++; return oldEv; }
  const out = v => { if (!v || (v.pr === r.pr && v.lvl > lvl)) { voiceStats.dropped++; return null; } release(v, t, true); return v; };
  if (inMix >= CAP[r.mi]) return out(wMix);
  return (live < Math.min(voiceCap, gdPresetNow().voices || VOICES) ? free : null) || out(wAll); }   // (v53 stage 6: the preset's voice cap)
export const liveVoices = (t = ctx?.currentTime ?? 0) => { let n = 0; for (const v of SLOTS) if (v.busy && v.end > t) n++; return n; };
export function resetVoices() { for (const v of SLOTS) { v.busy = false; v.s = v.g = null; } for (const k in voiceStats) voiceStats[k] = 0; }   // (tests)

// ── Dedupe (GD-AUD-07/12): an event that can arrive twice (your prediction and the host's echo, a snapshot replayed,
// a grenade's phase seen again after a hitch) carries a key; the same key within 1.5 s plays once. ──
const KEYS = new Array(48).fill(null), KEY_T = new Float64Array(48); let keyI = 0;
function seenKey(key, now) { for (let i = 0; i < KEYS.length; i++) if (KEYS[i] === key && now - KEY_T[i] < 1500) return true; KEYS[keyI] = key; KEY_T[keyI] = now; keyI = (keyI + 1) % KEYS.length; return false; }

// A file of the event that is decoded (a random take; else the first ready), or null — and the event's files asked for.
function pick(r) { const F = r.files, n = F.length; if (!n) return null; const s = Math.random() * n | 0; for (let i = 0; i < n; i++) { const f = F[(s + i) % n]; if (ready(f)) return f; } want(F); return null; }
let nowMs = () => (typeof performance !== 'undefined' ? performance.now() : Date.now()); export const setGdNow = f => { nowMs = f; };   // (tests)
// Play one event. o: { at ({x, y, z} game units; null: yours), src (who makes it: a player id, 'me', 'decoy:7' — for CS2's
// instance limits), key (dedupe), delay (s), gain (× the event's level), abs (gain is the level: a clip event's own
// volume), rate, name (this file of the event: a reload stage, a clip's sound), loop (s: a loop, returns { stop }) }.
// Returns true when handled (played, or placed out of earshot / outranked — on purpose silent), false when none of its
// files is decoded yet (asked for now: the caller plays its stand-in).
// (v53 DETAILS final 2) A time-volume curve [[s, gain]…] at `sec` (linear between its points; no number: its last value).
export function tvolAt(tv, sec) { const n = tv.length - 1; if (!Number.isFinite(sec) || sec >= tv[n][0]) return tv[n][1]; if (sec <= tv[0][0]) return tv[0][1];
  for (let i = 1; i <= n; i++) if (sec <= tv[i][0]) { const a = tv[i - 1], b = tv[i]; return a[1] + (b[1] - a[1]) * (sec - a[0]) / (b[0] - a[0] || 1); } return tv[n][1]; }
// (b12 bombsound) A tap on every event's level as gdPlay decides it: fn(id, gain, hu, occlusion, opts) — the final gain
// (CS2's volume × mix group × distance curve × walls), culled ones too. Tests only (null: nothing is called).
let sndTap = null; export const setGdTap = f => { sndTap = typeof f === 'function' ? f : null; };
export function gdPlay(id, o = NO) {
  const r = RES[id]; if (!r) return false; if (r.silent) return true;   // (v53 HITS: CS2's null.vsnd events — the knife's attacker feedback)
  if (o.key && seenKey(o.key, nowMs())) return true;
  let c; try { c = ctx ??= audioCtx(); } catch { return false; }
  const at = r.cat === 'world' ? o.at || null : null, t = c.currentTime + (o.delay || 0) + r.delay; readEar();
  const dx = at ? at.x - ear.x : 0, dy = at ? at.y - ear.y : 0, dz = at ? at.z - ear.z : 0, hu = at ? Math.hypot(dx, dy, dz) / HU : 0;
  let gain = (o.abs ? 1 : r.vol) * (o.gain ?? 1) * (r.flat ? 1 : curveGain(o.curve || r.curve, o.fall ? hu / o.fall : hu));   // (v53 RELOAD: o.curve — a reload take's own CS2 event; o.fall — CS2's suppression_falloff_multiplier, the distances shortened)   // (yours: the curve at 0 — CS2 hears your own steps at its first point, .45)
  // (out of earshot: silent on purpose, decided before any file — a far step whose file is still decoding used to return
  // false here and fall back to the shared bank's Web Audio law, which never reaches silence: heard across the map)
  if (r.tvol) gain *= tvolAt(r.tvol, o.tvolT);   // (v53 DETAILS final 2: CS2's time-volume curve read at the emitter's time — C4.LightFlash; see its event)
  const cull = o.cull ?? CULL;   // (RELOAD final: a suppressed reload is cut at CULL × its suppression_volume_multiplier — the same
  // relative cut as any event, so its curve is heard out to its own 0: the AK's Clipout to about 218 of CS2's 220 HU, not 86)
  if (gain < cull) { voiceStats.culled++; sndTap?.(id, gain, hu, 0, o); layers(r, o); return true; }
  const name = o.name ? (ready(o.name) ? o.name : (want([o.name]), null)) : pick(r), sb = name ? null : synthBuf(r, c); if (!name && !sb) return false;   // (sb: our synthesized stand-in — v53 S3)
  const occl = o.occl ?? r.occl, occ = at && occl > 0 ? occlusionAt(at.x, at.y, at.z, nowMs()) : 0, hrtf = r.pr >= 2 && hu < 1500; let hz = 20000, sh = 0;
  let osh = 0, ohz = 0;   // (b12 bombsound: an oeq event's walls — CS2's OcclusionFilter, below)
  if (at) { placeCue(dx, dy, dz, hu, r.oeq ? 0 : occ, occl, r.dm, LF, cue, hrtf); gain *= cue.gain; hz = cue.hz; sh = cue.shelf; if (r.oeq && occ > 0) { osh = occShelfDb(occ, occl); ohz = occShelfHz(occ); } if (gain < cull) { voiceStats.culled++; sndTap?.(id, gain, hu, occ, o); layers(r, o); return true; } }   // (walls, distance, behind: placeCue above)
  sndTap?.(id, gain, hu, occ, o);   // (b12 bombsound: tests and the perf overlay read every placed sound's final level here; null in play)
  const v = acquire(r, o.src ?? (at ? null : 'me'), gain, c.currentTime); if (!v) { layers(r, o); return true; }
  const buf = sb || bufferOf(name); if (!buf) return false;
  try { const s = c.createBufferSource(), g = c.createGain(); s.buffer = buf; s.playbackRate.value = o.rate || (r.plo + Math.random() * (r.phi - r.plo)); g.gain.value = gain; s.connect(g); let head = g, nodes = 2;
    if (hz < CUE.open) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = hz; f.Q.value = -3.0103; head.connect(f); head = f; nodes++; }   // (Q −3.01 dB = 1/√2: Butterworth, flat to the cut — Web Audio's lowpass Q is in dB, 0 dB would peak +1.25 dB)
    if (osh < -.5) { const f = c.createBiquadFilter(); f.type = 'highshelf'; f.frequency.value = ohz; f.gain.value = osh; head.connect(f); head = f; nodes++; }   // (b12 bombsound: the wall as CS2's filter, no level cut)
    if (sh < -.5) { const f = c.createBiquadFilter(); f.type = 'highshelf'; f.frequency.value = CUE.shelfHz; f.gain.value = sh; head.connect(f); head = f; nodes++; }   // (behind, on an HRTF voice: placeCue)
    if (at) { const p = c.createPanner(); p.panningModel = hrtf ? 'HRTF' : 'equalpower'; p.distanceModel = 'linear'; p.rolloffFactor = 0; p.refDistance = 1; p.maxDistance = 1e5;   // (the distance law is CS2's curve above, not Web Audio's: rolloff 0)
      p.channelCount = 1; p.channelCountMode = 'explicit';   // (a placed sound is a point: a stereo recording folded to mono first — GD-AUD-18)
      if (p.positionX) { p.positionX.value = at.x; p.positionY.value = at.y; p.positionZ.value = at.z; } else p.setPosition?.(at.x, at.y, at.z); head.connect(p); head = p; nodes++; }
    head.connect(r.cat === 'ui' || r.cat === 'radio' ? uiBus(c) : r.cat === 'music' ? musicBus(c) : o.ring ? ringBus(c) : master(c));   // (the radio: the Interface bus, as CS2's team radio is never in the world)
    if (r.wet) { const w = c.createGain(); w.gain.value = gain * r.wet * (.12 + .3 * Math.min(1, hu / 1500)); g.connect(w).connect(reverb(c)); nodes++; }   // (more room the further off; the amounts are this game's)
    const dur = buf.duration / s.playbackRate.value; v.busy = true; v.mi = r.mi; v.src = o.src ?? (at ? null : 'me'); v.id = r.id; v.pr = r.pr; v.lvl = gain; v.t0 = t; v.s = s; v.g = g;
    voiceStats.started++; voiceStats.nodes += nodes; let live = 0; for (const x of SLOTS) if (x.busy) live++; voiceStats.live = live; if (live > voiceStats.peak) voiceStats.peak = live;
    if (o.loop) { s.loop = true; v.end = t + o.loop + .1; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + .4); g.gain.setValueAtTime(gain, t + Math.max(.5, o.loop - 1)); g.gain.linearRampToValueAtTime(0, t + o.loop); s.start(t, Math.random() * buf.duration * .5); s.stop(t + o.loop + .05);
      layers(r, o); return { stop() { try { const n = c.currentTime; g.gain.cancelScheduledValues(n); g.gain.setValueAtTime(g.gain.value, n); g.gain.linearRampToValueAtTime(0, n + .35); s.stop(n + .4); v.end = n + .4; } catch {} } }; }
    if (r.cat === 'music') { musicStart(r, v, s, g, name, buf, gain, t, dur, o.off); voiceStats.music++; }
    else { v.end = t + dur + .02; s.start(t); if (!o.layer) noteVoice(s, g); if (r.cat === 'radio') voiceStats.radio++; }   // (1.9.3: fp-sounds may fade it — an inspect cut)
  } catch { return false; }
  layers(r, o); return true; }
// CS2 starts an event's child events with it: the distant layer (its own curve: silent close by, so never rolled off
// twice) and any extra layer (a molotov's smash, the C4's close blast).
function layers(r, o) { if (o.layer) return; if (r.far) gdPlay(r.far, LAYER_OPTS(o)); const w = r.with; if (typeof w === 'string') gdPlay(w, LAYER_OPTS(o)); else if (w) for (let i = 0; i < w.length; i++) gdPlay(w[i], LAYER_OPTS(o)); }   // (with: one layer, or a CS2 parent's child events — v53 S3)
const LO = { at: null, src: null, delay: 0, gain: 1, layer: 1, ring: false }; const LAYER_OPTS = o => { LO.at = o.at || null; LO.src = o.src ?? null; LO.delay = o.delay || 0; LO.gain = o.gain ?? 1; LO.ring = !!o.ring; return LO; };

// ── Small synthesized stand-ins (no file of the event yet): the throw's whoosh. ──
let whooshBuf = null;
export function synthWhoosh(at = null) { try { const c = ctx ??= audioCtx(), t = c.currentTime; if (!whooshBuf) { const n = Math.ceil(c.sampleRate * .25); whooshBuf = c.createBuffer(1, n, c.sampleRate); const d = whooshBuf.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 1.5); }
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = whooshBuf; f.type = 'bandpass'; f.frequency.value = 1800; g.gain.value = .25; s.connect(f).connect(g).connect(master(c)); s.start(t); return true; } catch { return false; } }

// ── (v53 S3, spec 2.2) Hit and headshot feedback: our own synthesized stand-ins, the shooter's event choice, the
// victim's and onlookers' headshot sounds. ──
// synthSamples(kind, sampleRate) → mono samples (peak .9), deterministic (a fixed-seed noise), made ONCE per kind at
// the match's load (gdPrewarm → gdSynthWarm) and kept as AudioBuffers; a hit never synthesizes anything:
//   hit.body        a body hit's short tick: a soft thud (noise under ~500 Hz), 170 Hz knock, a 1.3 kHz click (90 ms);
//   hs.flesh        no helmet — a low thud with a click: 1.5 ms click, 140 → 70 Hz knock, dull noise (180 ms);
//   hs.helmet       the helmet — a short bright metallic ping: inharmonic partials 2.48 / 3.13 / 3.71 / 3.99 kHz (and a
//                   faint 5.23 kHz), 20–55 ms decays, a 2 ms tick in front (260 ms);
//   hs.kill         a headshot kill — a ding (1.87 / 2.81 / 3.74 kHz bell partials) over a low punch (110 → 48 Hz) (450 ms);
//   hs.kill.helmet  the same with the helmet's ping in front.
//   c4.beep         the planted bomb's chirp: a 3 kHz tone with its 3rd harmonic (squarish), 2 ms in, ~40 ms decay (120 ms);
//   c4.beep10       the last 10 s's: the same, ×1.2 brighter (3.6 kHz);
//   c4.key          a keypad tick: a 2 ms click on a 1.9 kHz blip (40 ms) — the plant's keys and its start;
//   c4.trip         the trigger's click: a 3 ms click, a 1.2 kHz knock and a short thud (60 ms);
//   c4.warn2        the warning (the 10 s call, the last second): two falling 0.2 s tones, 1.5 then 1 kHz (450 ms).
// Ours, not CS2's recordings (CS2's come only from the user's install: tools/import-cs2-sounds.mjs).
export function synthSamples(kind, sr = 48000) {
  const len = { 'hit.body': .09, 'hs.flesh': .18, 'hs.helmet': .26, 'hs.kill': .45, 'hs.kill.helmet': .45, 'hit.armor': .12, 'c4.beep': .12, 'c4.beep10': .12, 'c4.key': .04, 'c4.trip': .06, 'c4.warn2': .45, 'zeus.charge': .6, 'zeus.hit': .35, 'zeus.ready': .3, 'zeus.notready': .16, nearmiss: .14, 'c4.spark': .3, 'nvg.on': .42, 'nvg.off': .2 }[kind]; if (!len) return null;
  const n = Math.ceil(sr * len), d = new Float32Array(n); let seed = 0x2545f491; const noise = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2147483648 - 1);
  const TAU = 2 * Math.PI, part = (f, a, tau, t0 = 0) => { for (let i = Math.floor(t0 * sr); i < n; i++) { const t = i / sr - t0; d[i] += a * Math.sin(TAU * f * t) * Math.exp(-t / tau); } };
  const sweep = (f0, f1, a, tau, att = .003) => { let ph = 0; for (let i = 0; i < n; i++) { const t = i / sr, f = f1 + (f0 - f1) * Math.exp(-t / .05); ph += TAU * f / sr; d[i] += a * Math.sin(ph) * Math.min(1, t / att) * Math.exp(-t / tau); } };
  const dull = (fc, a, tau) => { const k = 1 - Math.exp(-TAU * fc / sr); let y = 0; for (let i = 0; i < n; i++) { y += k * (noise() - y); d[i] += a * 4 * y * Math.exp(-i / sr / tau); } };   // (one-pole lowpassed noise)
  const band = (fc, a, tau) => { const k1 = 1 - Math.exp(-2 * Math.PI * fc * 1.4 / sr), k2 = 1 - Math.exp(-2 * Math.PI * fc / 1.4 / sr); let y1 = 0, y2 = 0; for (let i = 0; i < n; i++) { const x = noise(); y1 += k1 * (x - y1); y2 += k2 * (x - y2); d[i] += a * 3 * (y1 - y2) * Math.exp(-i / sr / tau); } };   // (two one-pole lowpasses apart: a band of noise)
  const click = (ms, a) => { let prev = 0; for (let i = 0; i < Math.min(n, Math.ceil(sr * ms / 1000)); i++) { const x = noise(); d[i] += a * (x - prev) * .5; prev = x; } };   // (a differenced noise burst: bright)
  const ping = a => { for (const [f, g, tau] of [[2480, 1, .055], [3130, .7, .045], [3710, .55, .038], [3990, .35, .03], [5230, .15, .02]]) part(f, a * g, tau); click(2, a * .5); };
  const tone = (f, a, t0, dur) => { const i0 = Math.floor(t0 * sr), i1 = Math.min(n, Math.floor((t0 + dur) * sr)); for (let i = i0; i < i1; i++) { const t = (i - i0) / sr, e = Math.min(1, t / .005, (i1 - i) / sr / .02); d[i] += a * e * (Math.sin(TAU * f * t) + .3 * Math.sin(TAU * 3 * f * t)); } };   // (a gated tone: 5 ms in, 20 ms out)
  const chirp = f => { for (let i = 0; i < n; i++) { const t = i / sr, e = Math.min(1, t / .002) * Math.exp(-t / .04); d[i] += e * (Math.sin(TAU * f * t) + .33 * Math.sin(TAU * 3 * f * t)); } };
  const ding = a => { for (const [f, g, tau] of [[1870, .6, .16], [2805, .45, .12], [3740, .25, .08]]) part(f, a * g, tau); };
  if (kind === 'hit.body') { dull(500, .6, .02); part(170, .35, .03); part(1300, .15, .008); }
  else if (kind === 'hit.armor') { click(3, .9); band(2600, .7, .018); part(900, .3, .015); dull(400, .35, .02); }   // (v53 HITS: our kevlar tick — a dry, papery slap: a 3 ms click, noise round 2.6 kHz dying in ~20 ms, a 900 Hz knock, a soft thud)
  else if (kind === 'hs.flesh') { click(1.5, .7); sweep(140, 70, .7, .045); dull(350, .5, .03); }
  else if (kind === 'hs.helmet') ping(1);
  else if (kind === 'c4.beep' || kind === 'c4.beep10') chirp(kind === 'c4.beep' ? 3000 : 3600);
  else if (kind === 'c4.key') { click(2, .6); part(1900, .8, .008); }
  else if (kind === 'c4.spark') { for (let k = 0; k < 6; k++) { const t0 = k * .045 + (k % 2) * .008, i0 = Math.floor(t0 * sr), i1 = Math.min(n, i0 + Math.floor(sr * .02)); for (let i = i0; i < i1; i++) d[i] += noise() * (1 - (i - i0) / (i1 - i0)) * (1 - t0 / len); } band(5200, .6, .1); click(2.5, .8); }   // (b14 defuse: a short electric crackle — our stand-in for CS2's c4zap)
  else if (kind === 'c4.trip') { click(3, .9); part(1200, .5, .01); dull(600, .4, .015); }
  else if (kind === 'c4.warn2') { tone(1500, .8, 0, .2); tone(1000, .8, .22, .2); }
  else if (kind === 'zeus.charge') { let ph = 0; for (let i = 0; i < n; i++) { const t = i / sr, f = 220 + 1700 * t / len, e = Math.min(1, t / .04, (len - t) / .1); ph += TAU * f / sr; d[i] += e * .5 * (Math.sin(ph) > 0 ? 1 : -1) * (.6 + .4 * Math.sin(TAU * 60 * t)); } band(3000, .25, len); }   // (a capacitor whine rising 220 → 1.9 kHz, buzzing at 60 Hz)
  else if (kind === 'zeus.hit') { for (let k = 0; k < 9; k++) { const t0 = k * .033 + (k % 3) * .006, i0 = Math.floor(t0 * sr), i1 = Math.min(n, i0 + Math.floor(sr * .012)); for (let i = i0; i < i1; i++) d[i] += (noise()) * (1 - (i - i0) / (i1 - i0)) * (1 - t0 / len); } band(4200, .5, .12); part(120, .4, .08); }   // (crackling arcs: bursts every ~33 ms over a buzz and a low thump)
  else if (kind === 'zeus.ready') { sweep(2600, 900, .6, .12); click(3, .7); band(5000, .4, .05); }   // (a short bright zap up to ready)
  else if (kind === 'zeus.notready') { click(2, .8); band(3500, .6, .04); part(1800, .3, .02); }   // (a dry spark: not charged)
  else if (kind === 'nvg.on') { click(2, .7); part(1400, .35, .012); let ph = 0; for (let i = 0; i < n; i++) { const t = i / sr, f = 900 + 5600 * (1 - Math.exp(-t / .12)), e = Math.min(1, t / .02) * Math.exp(-t / .16); ph += TAU * f / sr; d[i] += .45 * e * Math.sin(ph); } }   // (1.9.8, ours: the goggles' switch and the tube's whine rising as it powers up)
  else if (kind === 'nvg.off') { click(2, .8); part(1100, .4, .012); sweep(2400, 500, .3, .05); }   // (the switch, the whine falling away)
  else if (kind === 'nearmiss') { const i0 = Math.floor(sr * .004); for (let i = 0; i < n; i++) { const t = i / sr; d[i] += (i < i0 ? 1 : i < 2 * i0 ? -1 : 0) * .9 * Math.exp(-t / .006); } band(2500, .55, .03); dull(900, .25, .05); }   // (a supersonic crack: an N-wave's two halves, 4 ms each, then the whiz of air)
  else { if (kind === 'hs.kill.helmet') ping(.8); ding(1); sweep(110, 48, .9, .07); dull(200, .3, .04); }
  let pk = 0; for (let i = 0; i < n; i++) pk = Math.max(pk, Math.abs(d[i])); if (pk > 0) for (let i = 0; i < n; i++) d[i] *= .9 / pk;
  for (let i = Math.max(0, n - Math.ceil(sr * .006)); i < n; i++) d[i] *= (n - i) / (sr * .006);   // (a 6 ms fade at the end: no click)
  return d; }
const SYNB = {};   // kind → AudioBuffer (made once)
function synthBuf(r, c) { const k = r.syn; if (!k) return null; let b = SYNB[k]; if (b !== undefined) return b;
  try { const s = synthSamples(k, c.sampleRate); b = c.createBuffer(1, s.length, c.sampleRate); if (b.copyToChannel) b.copyToChannel(s, 0); else b.getChannelData(0).set(s); } catch { b = null; }
  return (SYNB[k] = b); }
export function gdSynthWarm() { let c; try { c = ctx ??= audioCtx(); } catch { return 0; } let k = 0; for (const id in RES) if (RES[id].syn && synthBuf(RES[id], c)) k++; return k; }   // (every event with a stand-in — the victim's and onlookers' too: none synthesized mid-round)
// The shooter's sounds for a hit the host confirmed (lab.js reportHit → gd-hud.js hit): kill, head (the host's hit
// group), helmet (the victim wore one when the bullet met the head — combat-logic.js result hm). Into `out`: the events,
// in order; returns how many. CS2's own headshot death event (imported) already layers its flesh and dink (child
// events .Flesh, .Dink): played alone. Ours: the kill confirm under the headshot kill, both ducked (UI_DUCK) so the two
// never sum past the bus's headroom.
// (v53 ZEUS) A Zeus hit someone (gd-hit-feedback.js, from the host's blood record): CS2's Weapon_Taser.Hit at the body,
// Player.DeathTaser too when it killed. at: reused by the caller (gdPlay reads it at once).
const ZO = { at: null }; export function gdZeusHit(at, killed = false) { ZO.at = at; const a = gdPlay('gun.zeus.hit', ZO); if (killed) gdPlay('player.death.taser', ZO); ZO.at = null; return a; }
export const HIT_OUT = [null, null];
export const UI_DUCK = .7;
// (v53 HITS) armor: the host's record says the bullet met body armour (ar) — the BodyArmor events; knife: a knife's hit —
// CS2's Knife.AttackerFeedback, which is silent (null.vsnd).
export function hitEvents(kill, head, helmet, out = HIT_OUT, armor = false, knife = false) { out[0] = out[1] = null;
  if (!kill) { out[0] = head ? (helmet ? 'ui.hit.helmet' : 'ui.hit.head') : knife ? 'ui.hit.knife' : armor ? 'ui.hit.armor' : 'ui.hit'; return 1; }
  if (!head) { out[0] = armor ? 'ui.kill.armor' : 'ui.kill'; return 1; }
  const hk = helmet ? 'ui.kill.head.helmet' : 'ui.kill.head'; if (RES[hk]?.cs2) { out[0] = hk; return 1; }
  out[0] = 'ui.kill'; out[1] = hk; return 2; }
const HFO = { gain: 1, src: 'me' };
export function gdHitSounds(kill, head, helmet, armor = false, knife = false) { const k = hitEvents(kill, head, helmet, HIT_OUT, armor, knife); let ok = false; HFO.gain = k > 1 ? UI_DUCK : 1; for (let i = 0; i < k; i++) if (gdPlay(HIT_OUT[i], HFO)) ok = true; return ok; }
// A hit the room's blood record shows (combat.bl: victim, zone, helmet — gd-hit-feedback.js): the victim hears theirs
// (2D, yours: Player.DamageHeadShot(Armor).Victim / DamageBody.Victim); everyone else a headshot where it happened —
// placed, with the occlusion and HRTF rules every world sound has (placeCue, gdPlay): the helmet's ping carries.
// kill: the hit killed (the record's k) — a killing headshot is CS2's Death* event, a wounding one its Damage* event.
const HURT_EV = ['hurt.body', 'hurt.head', 'hurt.head.helmet', 'hurt.body.kill', 'hurt.head.kill', 'hurt.head.helmet.kill', 'hurt.body.onlooker', 'hurt.head.onlooker', 'hurt.head.helmet.onlooker', 'hurt.body.kill.onlooker', 'hurt.head.kill.onlooker', 'hurt.head.helmet.kill.onlooker'];   // (v53 HITS final: the body kill and the onlookers' body slots are CS2's DeathBody.* / DamageBody.Onlooker)
const ARMOR_EV = ['hurt.body.armor', 'hurt.body.armor.kill', 'hurt.body.armor.onlooker', 'hurt.body.armor.kill.onlooker'];   // (v53 HITS: a body hit on kevlar)
export const hurtEvent = (zone, helmet, victim, kill = false, armor = false) => zone !== 'head' && armor ? ARMOR_EV[(victim ? 0 : 2) + (kill ? 1 : 0)] : HURT_EV[(victim ? 0 : 6) + (kill ? 3 : 0) + (zone === 'head' ? (helmet ? 2 : 1) : 0)];
const HUO = { at: null, src: null };
export function gdHurtSound(zone, helmet, victim, at = null, src = null, kill = false, armor = false) { const id = hurtEvent(zone, helmet, victim, kill, armor); if (!id) return false; HUO.at = victim ? null : at; HUO.src = victim ? 'me' : src; return gdPlay(id, HUO); }

// ── The routes from the shared bank (sound-bank.js) while a match is on: undefined leaves a call to the bank (its
// files, the other modes' tuning) — also while GD's own copy is still decoding. ──
const gunHas = id => !!RES[`gun.${id}.fire`];
const CASING = { delay: 0, gain: 1 };
// (v53 GUNS8: G10 / G11 — your own shot's tone: weapons.js gdOwnShot just before its shot sound, with the shot's
// inaccuracy and the rounds left; the Negev's pitch and focused shot, Default.NearlyEmpty. Two numbers kept, no object.)
let toneId = null, toneIa = 0; const NEO = { src: 'me' };
export function gdOwnShot(id, ia, left, mag) { toneId = id; toneIa = +ia || 0; if (gdOn() && mag > 1 && left >= 0 && left / mag <= NEARLY_EMPTY && RES['gun.nearlyempty']) gdPlay('gun.nearlyempty', NEO); }
export function gdShot(id, o = NO) { if (!gunHas(id)) return undefined; const at = o.at || null, src = o.src ?? (at ? null : 'me');
  let ev = `gun.${id}.fire`; SO.rate = 0; if (!at && toneId === id) { const t = shotTone(id, toneIa), r = RES[ev]; toneId = null; if (t) { if (t.ev && RES[t.ev]) ev = t.ev; SO.rate = t.rate * (r ? r.plo + Math.random() * (r.phi - r.plo) : 1); } }
  const ok = gdPlay(ev, SHOT_OPTS(at, src, o.delay || 0)); if (!ok) return undefined;
  if (!at && Math.random() < .85) { CASING.delay = (o.delay || 0) + .32 + Math.random() * .18; gdPlay(WEAPONS.find(w => w.id === id)?.kind === 'shotgun' ? 'gun.casing.shotgun' : 'gun.casing', CASING); }   // (your own spent case: unplaced, never off along a world axis — GD-AUD-17)
  return true; }
const SO = { at: null, src: null, delay: 0, rate: 0 }; const SHOT_OPTS = (at, src, delay) => { SO.at = at; SO.src = src; SO.delay = delay; return SO; };   // (rate: v53 GUNS8, the Negev's shift — 0 the event's own)
const FX_ROUTE = { flesh: 'impact.flesh', knifedraw: 'knife.draw', scope: 'gun.scope', pin: 'nade.he.pin', land: 'land.concrete', death: 'player.death', kill: 'ui.kill', pickup: 'item.pickup', dry: 'gun.dry.rifle' };
function fxEvent(name, o) { if (name === 'scope' && o?.gid && RES[`gun.${o.gid}.zoom`]) return o.out ? `gun.${o.gid}.zoomout` : `gun.${o.gid}.zoom`;   // (v53 GUNS8 G9: the gun's own zoom sounds)
  if (name === 'wall') return 'impact.' + impactFamily(o?.mat); if (name === 'slash') return (o?.rate ?? 1) < 1 ? 'knife.slash.heavy' : 'knife.slash'; if (name === 'stab') return (o?.rate ?? 1) < 1 ? 'knife.stab' : 'knife.hit';
  if (name === 'draw') return o?.gid && RES[`gun.${o.gid}.draw`] ? `gun.${o.gid}.draw` : 'gun.ak.draw';
  if (name === 'nadedraw' || name === 'toss' || name === 'pin') { const k = RES[`nade.${o?.gid}.pin`] ? o.gid : 'he'; return `nade.${k}.${name === 'nadedraw' ? 'draw' : name === 'toss' ? 'throw' : 'pin'}`; }
  if (name === 'dry') return WEAPONS.find(w => w.id === o?.gid)?.kind === 'pistol' ? 'gun.dry.pistol' : 'gun.dry.rifle'; if (name === 'glass') return o?.at ? 'world.glass.break' : null; if (name === 'casing') return o?.at ? 'gun.casing' : null; return FX_ROUTE[name] || null; }
const FXO = { at: null, src: null, delay: 0, mat: null };
export const ROUTE = {
  shot: (id, o) => gdShot(id, o),
  fx(name, o = NO) { const ev = fxEvent(name, o); if (!ev) return undefined; FXO.at = o.at || null; FXO.src = o.src ?? null; FXO.delay = o.delay || 0; return gdPlay(ev, FXO) || undefined; },
  // (a reload's stages, tied to its moments by weapons.js / multiplayer.js — magazine out, in, bolt: the gun's own CS2
  // stage when the room has it, else its class's; the event's curve and voices, the bank's stage levels)
  // (v53 RELOAD: someone else's — every stage falls inside CS2's WPN_RELOAD_SILENT window — is suppressed as the gun's
  // CS2 event is: × suppression_volume_multiplier, distances × suppression_falloff_multiplier)
  reload(part, id, at) { const r = RES[`gun.${id}.reload`]; if (!r) return undefined; const cls = reloadClass(id), own = `reload-${id}-${part}`, sup = at ? reloadEvent(r.e.cs) : null, k = sup?.[5] ? sup[6] : 1, fall = sup?.[5] ? sup[7] : 1;   // (RELOAD final: without case — the P250's Weapon_P250.Clipout is CS2's Weapon_p250.Clipout)
    RLO.cull = sup?.[5] ? CULL * k : CULL; if (part === 0) gdPlay(r.id, RL(at, `reload-${cls}-grab`, .55 * k, 0, fall));
    return gdPlay(r.id, RL(at, ready(own) ? own : `reload-${cls}-${part}`, .9 * k, part === 0 ? .12 : 0, fall)) || undefined; },
  step(surface, at, volume, src) { return gdStep(surface, at, src) || undefined; },
};
const RLO = { at: null, name: null, gain: 1, delay: 0, src: null, abs: true, fall: 1, cull: CULL }; const RL = (at, name, gain, delay, fall = 1) => { RLO.at = at; RLO.name = name; RLO.gain = gain; RLO.delay = delay; RLO.src = at ? null : 'me'; RLO.fall = fall; return RLO; };
const STO = { at: null, src: null };
export function gdStep(surface, at = null, src = null) { STO.at = at; STO.src = src; return gdPlay(RES[`step.${surface}`] ? `step.${surface}` : 'step.concrete', STO); }
// Someone else's footsteps (multiplayer.js, each remote body each frame — numbers on the body, no object). CS2: a step only
// over 135 HU/s on the ground — a Shift walk (knife 250 × .52 = 130 HU/s) and a crouch (× .34 = 85) are silent to everyone.
// Walking or running is judged on the body's own clock — `vs`, its speed over the 0.25 s of snapshots up to the moment
// drawn (bufSpeed: the sender's timestamps) — not on the per-frame drawn motion, which this computer's interpolation
// bends (a late packet's catch-up, the adaptive delay easing: ±10 % for a few hundred ms) and frame jitter shakes: the
// old per-frame test of a 130 HU/s walk against 135 — a 4 % margin — let a Shift-walker through as running (package U).
// A peek must be heard as it starts (CS2: the step timer is at 0 standing — the first step the moment speed passes
// 135): `vq`, the snapshot speed over the last 125 ms, starts a run early when clearly past any walk (> 160 HU/s: a 130
// walk + 23 %, beyond timestamp jitter); the 250 ms `vs` decides the rest (a steady 135–160 run, a walk's silence — no
// hysteresis below 135: a runner who Shift-walks at 130 must go quiet). The drawn body must be moving too (its per-frame
// speed smoothed over ~80 ms > 60 HU/s — a stop is heard within ~0.1 s, though the last snapshots before it still say
// "running"); with no snapshot speed (vs NaN: a body just in, under 100 ms of snapshots) the smoothed drawn speed decides,
// but only a clear run (> 160: interpolation swings a walk ±12 %). A teleport (> 60 u/s) is not running.
// Steps every 0.3 s while running, the first on the frame running starts (after a landing 0.1 s on: the landing is its own).
export const STEP_RUN = 135 * HU, STEP_EVERY = .3, STEP_WIN = .25, STEP_UP = 20 * HU, STEP_MOVING = 60 * HU, STEP_PEEK = 160 * HU, STEP_TAU = .08;   // (STEP_UP: CS2's position_offset — a step is heard 20 HU over the feet)
export function stepDue(m, dt, x, z, crouched, ground, vs = NaN, vq = NaN) {
  if (m.swT === undefined) { m.swT = 0; m.swX = x; m.swZ = z; m.swV = 0; m.stepT = STEP_EVERY; }
  if (dt > 0) { const u = Math.hypot(x - m.swX, z - m.swZ) / dt; m.swX = x; m.swZ = z; if (u > 60) m.swV = 0; else m.swV += (u - m.swV) * (1 - Math.exp(-dt / STEP_TAU)); }
  const v = Number.isFinite(vs) ? (vs > 60 ? 0 : vs) : m.swV * STEP_RUN / STEP_PEEK, q = Number.isFinite(vq) && vq <= 60 ? vq : 0;
  if (!ground || crouched || !(m.swV > STEP_MOVING) || !(v > STEP_RUN || q > STEP_PEEK)) { m.stepT = ground ? STEP_EVERY : STEP_EVERY - .1; return false; }
  m.stepT += dt; if (m.stepT >= STEP_EVERY) { m.stepT = 0; return true; } return false; }
// A remote body's speed (units/s) on its own clock: its snapshots ({t: the sender's ms, x, z}, oldest first — multiplayer
// model.buf) over the `win` ms ending at `t` (the moment drawn, m.seen), interpolated at both ends. NaN when they span
// under 100 ms or 80 % of `win` (a body just in: a short span magnifies a stamp's few ms). A loop over the buffer, no object.
export function bufSpeed(buf, t, win = 250) { const n = buf?.length || 0; if (n < 2 || !Number.isFinite(t)) return NaN;
  const t1 = Math.min(buf[n - 1].t, t), t0 = Math.max(buf[0].t, t1 - win); if (t1 - t0 < Math.max(100, .8 * win)) return NaN; let x1 = NaN, z1 = NaN;
  for (let i = n - 1; i > 0; i--) { const a = buf[i - 1], b = buf[i], s = Math.max(1, b.t - a.t);
    if (x1 !== x1 && a.t <= t1) { const k = Math.min(1, (t1 - a.t) / s); x1 = a.x + (b.x - a.x) * k; z1 = a.z + (b.z - a.z) * k; }
    if (a.t <= t0) { const k = Math.min(1, (t0 - a.t) / s); return Math.hypot(x1 - (a.x + (b.x - a.x) * k), z1 - (a.z + (b.z - a.z) * k)) / ((t1 - t0) / 1000); } }
  return NaN; }
// A first-person clip's sound (fp-sounds.js: CS2's clip event — its own volume and pitch) as the set's event: placed,
// limited and curved like the rest. The set → the event whose curve carries it.
const CLIP_EV = s => RES[`gun.${s}.reload`] ? `gun.${s}.reload` : RES[`nade.${s}.pin`] ? `nade.${s}.pin` : s === 'c4' ? 'c4.key' : 'knife.slash';
const CLO = { at: null, name: null, gain: 1, abs: true, rate: 1, src: null, curve: null, occl: undefined, fall: 1, cull: CULL };
// ── v53 RELOAD: reloads heard as CS2 (spec addendum 4, "silent reload like CS2"). Each first-person reload clip's take is
// its own CS2 sound event (gd-reload-ref.js RELOAD_SND, found by its files' base names: TAKE): its volume, distance curve
// and occlusion_intensity, exactly — your own at the event's volume, 2D (its curve at 0 HU is 1: CS2's first-person
// level). Someone else's: placed, through the same occlusion and HRTF as every world sound, and only events CS2 marks
// display_broadcast (the Nova's and XM1014's shell inserts, the SSG 08's bolt are not: others never hear them — our
// reading, not verified: the data sets it false on every Draw / WeaponMove / Inspect foley and true on every shot). Every
// reload sound event has suppression_enable (× 0.07 volume, distances × 0.2: the AK's Clipout, 1 → 0 between 50.3 and
// 1100 HU, becomes 0.07 → 0 between 10.1 and 220 HU) and every reload clip has CS2's WPN_RELOAD_SILENT window from its
// start to past its last sound: a reload heard by others inside that window is suppressed — CS2's silent reload (our
// reading: the code that joins the two is not in CS2's data files). Walking or crouching changes nothing (no such rule
// in the data). Nothing allocated per sound: TAKE is built once. ──
// (RELOAD final: a take is found per GUN and per MOMENT, not by its file alone — several guns share CS2 files with
// different events: magazine_slide_01 is Weapon_AK47.Clipin at 0.3, Weapon_DEagle.Clipin at 1.0, Weapon_GalilAR.Clipin
// and Weapon_MP9.Clip.Slide at 0.5; de_clipout is Weapon_DEagle.Clipout 0.9 and Weapon_CZ.Clipout2 1.0. TAKES[set]
// [take] lists [moment s, event] from the gun's own clips' snd (RELOAD_REF[set].reload / empty / alt / altEmpty); the
// clip's own moment picks among them (nearest). TAKE — the first event in name order — only for a take no clip of the
// gun lists. Event names are looked up without case: the clips say Weapon_P250.AddAmmo, the vsndevts Weapon_p250.*.)
const SND_LC = new Map(); for (const [k, ev] of Object.entries(RELOAD_SND)) SND_LC.set(k.toLowerCase(), ev);
export const reloadEvent = name => (name && (RELOAD_SND[name] || SND_LC.get(String(name).toLowerCase()))) || null;
const TAKE = new Map(); for (const ev of Object.values(RELOAD_SND)) for (const f of ev[10]) if (!TAKE.has('fp-' + f)) TAKE.set('fp-' + f, ev);
const TAKES = new Map(); for (const [set, r] of Object.entries(RELOAD_REF)) { const m = new Map(); TAKES.set(set, m);
  for (const cl of [r.reload, r.empty, r.alt, r.altEmpty]) if (cl) for (const [t, name] of cl.snd) { const ev = reloadEvent(name); if (!ev) continue; for (const f of ev[10]) { const k = 'fp-' + f; if (!m.has(k)) m.set(k, []); m.get(k).push([t, ev]); } } }
export function reloadTake(name, set = null, t = NaN) { const L = set ? TAKES.get(set)?.get(name) : null; if (!L) return TAKE.get(name) || null; if (L.length === 1 || !Number.isFinite(t)) return L[0][1];
  let best = L[0], d = Math.abs(L[0][0] - t); for (let i = 1; i < L.length; i++) { const e = Math.abs(L[i][0] - t); if (e < d) { d = e; best = L[i]; } } return best[1]; }
// A reload sound's level and reach for a listener: [gain, curve, falloff multiplier] — own (heard: true) or someone
// else's; silent: inside the clip's WPN_RELOAD_SILENT window. null: not a reload event (the caller's own tuning).
const RLV = [1, null, 1];
export function reloadLevel(ev, own, silent) { if (!ev) return null; if (!own && !ev[8]) { RLV[0] = 0; RLV[1] = ev[1]; RLV[2] = 1; return RLV; } const sup = !own && silent && ev[5]; RLV[0] = ev[0] * (sup ? ev[6] : 1); RLV[1] = ev[1]; RLV[2] = sup ? ev[7] : 1; return RLV; }
export const inReloadSilent = (set, t, empty = false) => { const r = RELOAD_REF[set], w = (empty && r?.empty?.silent) || r?.reload?.silent; return !!w && t >= w[0] && t <= w[1]; };   // (v53 GUNS final: empty — the reload_empty clip's own window)
// (v53 DETAILS, open-B#25: the player you watch in-eye (arena-spectate.js gdWatch: their lan id, null when not spectating)
// — their clip sounds (reload, draw, inspect) are heard as your own: 2D, at the event's own level, never the silent-reload
// suppression. CS2's in-eye observer hears the observed player's first-person sounds; its data has no observer field, so
// this is our reading of CS2's behaviour, not a file value.)
let watchedSrc = null, watchedKey = null; export const gdWatch = (id, key = null) => { watchedSrc = id ?? null; watchedKey = id == null ? null : key ?? null; }; export const gdWatched = () => watchedSrc;   // (key: v53 DETAILS final — the watched player's name key too: the bomb's plant clip names its planter by key, a reload by LAN id)
export const clipPlace = (at, src) => at && src != null && (src === watchedSrc || src === watchedKey) ? null : at;   // (where a clip sound plays: null — 2D, yours — for the watched player's)
// (b12 bombsound) The bomb's plant clip plays CS2's own events, not the clip's raw volume on c4.key's curve: its c4_initiate is
// c4.initiate (vol .8 × Weapons .6), its key presses c4.keypressquiet (vol .3 × Foley 1) — the levels CS2 gives them.
const C4O = { at: null, name: null, rate: 1, src: null };
export function gdClip(set, name, vol, rate, at, src = null, clip = null, t = 0) {
  if (set === 'c4' && clip === 'plant') { C4O.at = clipPlace(at, src); C4O.name = name; C4O.rate = rate; C4O.src = src ?? (C4O.at ? null : 'me'); return gdPlay(RES['c4.initiate']?.files?.includes(name) ? 'c4.initiate' : 'c4.key', C4O); }
  at = clipPlace(at, src); CLO.at = at; CLO.name = name; CLO.gain = vol; CLO.rate = rate; CLO.src = src ?? (at ? null : 'me'); CLO.curve = null; CLO.occl = undefined; CLO.fall = 1; CLO.cull = CULL;
  const re = clip === 'reloadempty', ev = clip === 'reload' || re ? reloadTake(name, set, t) : null, L = ev ? reloadLevel(ev, !at, inReloadSilent(set, t, re)) : null;   // (v53 GUNS final: CS2's reload_empty clip takes the reload's levels and curves too)
  if (L) { if (L[0] <= 0) return true; CLO.gain = L[0]; CLO.curve = L[1]; CLO.fall = L[2]; CLO.occl = ev[2]; CLO.cull = L[2] < 1 ? CULL * ev[6] : CULL; }   // (not broadcast: silent to others on purpose — never the caller's fallback)
  // (b13 nadesound) A grenade's clip sound through its own CS2 event (nadeClipEvent: its curve, delay and child layers) at the
  // clip's level: gain × the event's level = the clip event's volume (non-abs, so a child layer — Grenade.Throw.Gear — keeps
  // its own 0.2). Someone else's draw / pin is silent (display_broadcast false: HEGrenade.PullPin, .Draw, Draw.Gear).
  const ne = L ? null : nadeClipEvent(set, name, clip), nr = ne && RES[ne];
  if (nr) { if (at && (clip === 'draw' || clip === 'prime') && set !== 'molotov') return true; CLO.abs = false; CLO.gain = vol / (nr.vol || 1); const ok = gdPlay(ne, CLO); CLO.abs = true; return ok; }
  return gdPlay(CLIP_EV(set), CLO); }

// ── On / off (lab.js, every frame: cheap), and decoding ahead (GD-AUD-13): on entering a match the events of grenades,
// the bomb, steps, impacts, hits and the UI; a gun's own when it is first seen (yours or someone else's). ──
let on = false; export const gdOn = () => on;
// The shared fallbacks' ranges while a match is on (spatial-audio outAt: a sound GD's bank could not play yet): linear to
// silence at the family's last CS2 curve point — footsteps (CT_Concrete.StepLeft) 1 at 116.6 → 0 at 1100 HU, handling
// (Weapon_AK47.Clipout) 50.3 → 1100, a gun's Single 175.7 → 2500, a bounce (HEGrenade.Bounce) 28.3 → 1700, an explosion
// (BaseGrenade.Explode) 231.4 → 2700 — in game units. [model, ref, rolloff, max] as spatial-audio's RANGE. The bomb's
// beep / plant / defuse stand-ins keep the game's own reach (spatial-audio RANGE) but linear: silent at its edge, not
// Web Audio's 'inverse' floor heard everywhere.
export const GD_RANGE = { step: ['linear', 116.6 * HU, 1, 1100 * HU], handling: ['linear', 50.3 * HU, 1, 1100 * HU], gun: ['linear', 175.7 * HU, 1, 2500 * HU], effect: ['linear', 28.3 * HU, 1, 1700 * HU], explosion: ['linear', 231.4 * HU, 1, 2700 * HU], beep: ['linear', 10, 1, 320], plant: ['linear', 8, 1, 330], defuse: ['linear', 5, 1, 140] };
export function gdAudio(v) { v = !!v; if (v === on) return; on = v; setSoundRoute(on ? ROUTE : null); setRanges(on ? GD_RANGE : null); try { gdFinalStage(on, on ? (ctx ??= audioCtx()) : ctx); } catch {}   /* (v53 HITS: CS2's FinalMixGlue as the last stage while a match is on — spatial-audio.js) */ if (on) { loadGdOverrides().then(() => { if (on) gdPrewarm(); }); } else { gdStopMusic(.3); roundSounds.reset(); } }   // (leaving the match: its music stops, its round memory goes)
const PREWARM = /^(nade|c4|step|land|impact|item|water|ui|hurt|player|world|knife|radio|bullet|gun\.(dry|scope|casing|zeus\.(charging|hit|ready|notready)))/;   // (bullet / gun.zeus.*: v53 batch 4b — the crack and the Zeus's hit, meter and charge sounds, anyone's at any moment)   // (radio: only what this computer imported — a couple of voices)
// (music: only YOUR kit's, and only the tracks the round's end and the next freeze need (wantKit) — a kit decoded is about
// 60 MB of samples (StartRound 36 s, two StartActions 25 s, BombPlanted 39 s …) and every kit of an import (--kits all,
// ~100) would be gigabytes; the round's other tracks are asked for at the freeze, long before they play: createRoundSounds.)
const prewarmNames = () => { const names = []; for (const id in RES) if (PREWARM.test(id)) names.push(...RES[id].files); for (const sd of ['ct', 't']) { const v = nadeVoEvent(sd); if (v) names.push(...RES[v].files); } return names; };
// Every name gdPrewarm decodes up front (the round-start radio, the grenade lines, ...): a voice cache that evicts its own
// lines (gd-radio-vo.js) must never let one of these go — they share CS2's files (radio_letsgo08 is both) and are played
// once, already decoded, with no second chance.
export const gdPrewarmed = () => new Set(prewarmNames());
export function gdPrewarm() { const names = prewarmNames();   /* (the two sides' grenade lines only — a few dozen short takes, not every imported voice's) */ wantKit(KIT_EARLY); for (const g of GD_ONLY_GUNS) names.push('shot-' + g, 'shot-' + g + '-b', 'shot-' + g + '-c', 'shot-' + g + '-far');   /* (v53 GUNS8: Global Defensive's own guns' shipped shots — sound-bank leaves them out of the other modes' start) */ try { reverb(ctx ??= audioCtx()); } catch {} gdSynthWarm(); return want(names); }   // (the shared reverb built now, at the match's load: steps send to it from the first one — never its impulse made mid-round)
const gunsWanted = new Set();
export function gdWantGun(id) { if (!id || gunsWanted.has(id)) return; gunsWanted.add(id); loadGdOverrides().then(() => { const n = []; for (const g of isSilencerGun(id) ? [id, id + '_off'] : [id]) for (const k of ['fire', 'far', 'reload', 'action']) if (RES[`gun.${g}.${k}`]) n.push(...RES[`gun.${g}.${k}`].files);   /* (1.9.2 ITEM 10: a silencer gun's unsilenced shot and its switch sounds too) */ if (isSilencerGun(id)) for (const ev of SILENCER_EVENTS) if (RES['sil.' + ev]) n.push(...RES['sil.' + ev].files); want(n); }); }
// A flash (GD-AUD-10): CS2's ring (or the caller's tone) on the Effects bus after the duck, and the world dulled.
export function gdFlashed(amount, secs) { duck(amount, secs); return gdPlay('nade.flash.ring', { ring: true, gain: Math.min(1, amount), key: null }); }
export { sameSource };

// ── The round's sounds: CS2's round start radio and its music kit's round (arena-ui.js calls gdRoundSounds with the
// host's round state and clock on every HUD update — a few compares when nothing is due). ──
// The round's end (CS2's music kit events, game_sounds_music): the MVP's anthem when the round has an MVP — heard by
// everyone, both sides (Music.MVPAnthem: priority 5, block_won_lost, stop_music) — else WonRound to the winners and
// LostRound to the losers (test_mvp_block: skipped under an anthem). Spectators: the anthem only. The MVP: the host's
// (arena-defuse.js roundMvp). The role's id; the kit's own copy of it: kitEvent.
export const roundEndEvent = (winner, team, mvp) => mvp ? 'music.mvp' : team !== 't' && team !== 'ct' ? null : team === winner ? 'music.won' : 'music.lost';
// A string → a 32-bit seed (FNV-1a): the round and side pick the same radio line on every computer of that team.
export const seedOf = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
// The line of a voice's round start radio: one of the four concepts (as CS2's FreezePeriodEnd picks one), then one of its
// lines (sets: the indices per concept, from the import). Concepts with no line (a few of CS2's rules name events its
// sets lack, e.g. leet_epic's radio.letsgo) are skipped. -1: none.
export function radioLine(files, sets, seed) { const n = files?.length || 0; if (!n) return -1; let k = 0; if (sets) for (const s of sets) if (s?.length) k++; if (!k) return seed % n;
  let c = seed % k; for (const s of sets) { if (!s?.length) continue; if (c-- === 0) { const i = s[Math.floor(seed / 4) % s.length]; return i >= 0 && i < n ? i : seed % n; } } return seed % n; }

// ── Music kits. CS2's are per player: each hears their own kit's round. Here each player picks theirs — Settings → Audio →
// Music kit (player-preferences musicKit: this computer only, never the host's business: cosmetic) — from the kits
// imported on this computer (tools/import-cs2-sounds.mjs --kits: models.musicKits, their names models.musicKitNames).
// The MVP's anthem plays from YOUR kit too (CS2: the MVP's kit) — the MVP's choice is not sent over the LAN yet, and a
// kit only the MVP's computer has could not play here anyway. 'random': one of the imported kits, picked once per launch
// (decoded music is kept — sound-bank has no eviction — so a new kit every match would add ~60 MB a match on Low).
let KITS = [], KIT_NAMES = {}, kitPref = null; const SESSION = String(Math.random() * 1e9 | 0);
export function setMusicKits(list, names) { KITS = Array.isArray(list) ? [...new Set(list.filter(k => typeof k === 'string' && /^[\w.-]+$/.test(k)))] : [];
  if (!KITS.length && RES['music.won']?.cs2) KITS = [DEFAULT_KIT];   // (an import from before --kits: the default kit under the plain ids)
  KIT_NAMES = names && typeof names === 'object' ? names : {}; }
export const musicKits = () => KITS;
export const kitName = k => k === 'random' ? 'Random' : typeof KIT_NAMES[k] === 'string' ? KIT_NAMES[k] : k === DEFAULT_KIT ? 'Valve, Counter-Strike 2' : String(k).replace(/_0*(\d+)$/, ' $1').replace(/_/g, ' ').replace(/\b[a-z]/g, c => c.toUpperCase());
// The kit a preference plays: that kit when it is imported, 'random' one of them (per seed: per launch), else CS2's default
// kit, else the first imported. null: none imported.
export function kitFor(pref, kits = KITS, seed = SESSION) { if (!kits?.length) return null; if (pref === 'random') return kits[seedOf('kit:' + seed) % kits.length]; return kits.includes(pref) ? pref : kits.includes(DEFAULT_KIT) ? DEFAULT_KIT : kits[0]; }
export const setMusicKitPref = p => { kitPref = typeof p === 'string' && p ? p : null; };
const prefKit = () => { if (kitPref === null) { try { kitPref = loadPreferences().musicKit || DEFAULT_KIT; } catch { kitPref = DEFAULT_KIT; } } return kitPref; };
globalThis.addEventListener?.('infra-preferences', e => { const k = e?.detail?.musicKit; if (typeof k === 'string' && k !== kitPref) { setMusicKitPref(k); if (on) wantKit(KIT_EARLY); } });   // (Settings: the next track is the new kit's)
export const myKit = () => kitFor(prefKit());
// (b12 freezemusic — the user: "freeze time song should be selectable separate") The freeze's music on its own choice:
// player-preferences freezeKit — 'same' (the default: your music kit's), 'off' (no freeze music), or any kit imported here
// (a kit not imported: your music kit's). It plays the kit's round-start pair — StartRound through the freeze and
// StartAction at its end (both stop_start_round tracks of one theme: soundevents/music/<kit>/game_sounds_music.vsndevts) —
// and everything else (won / lost / MVP / the 10 s and bomb counts / DeathCam) stays your music kit's. Yours only, like
// the kit (CS2's music is per player; never sent to the host): each LAN player hears their own; the Music volume as any track.
export const FREEZE_ROLES = ['start', 'action'];
let freezePref = null;
export const setFreezeKitPref = p => { freezePref = typeof p === 'string' && p ? p : null; };
const prefFreeze = () => { if (freezePref === null) { try { freezePref = loadPreferences().freezeKit || 'same'; } catch { freezePref = 'same'; } } return freezePref; };
// The kit a freeze preference plays: false for 'off', the main kit for 'same' / a kit not imported, else that kit.
export function freezeKitFor(pref, main, kits = KITS) { if (pref === 'off') return false; return pref && pref !== 'same' && kits?.includes(pref) ? pref : main; }
export const myFreezeKit = () => freezeKitFor(prefFreeze(), myKit());
// The kit a role plays from: the freeze's choice for StartRound / StartAction (false: off), your music kit for the rest.
export const roleKit = role => FREEZE_ROLES.includes(role) ? myFreezeKit() : myKit();
globalThis.addEventListener?.('infra-preferences', e => { const k = e?.detail?.freezeKit; if (typeof k === 'string' && k !== freezePref) { setFreezeKitPref(k); if (on) wantKit(FREEZE_ROLES); } });   // (Settings: the next freeze plays the new choice — decoded now)
// A role's event in a kit: its own copy when imported (music.<role>@<kit>), else the plain id (the default kit's).
export const kitEvent = (role, kit = myKit()) => { const id = 'music.' + role + '@' + kit; return kit && RES[id]?.files.length ? id : 'music.' + role; };
const KIT_EARLY = ['won', 'lost', 'mvp', 'start', 'action'], KIT_LATE = ['ten', 'bomb10'];   // (decoded at the match's start · at each freeze, for the live round — b5: no BombPlanted any more, so its 39 s are never decoded)
export function wantKit(roles, kit) { const n = []; for (const ro of roles) { const k = kit === undefined ? roleKit(ro) : kit; if (k === false) continue; const r = RES[kitEvent(ro, k)]; if (r?.cs2) n.push(...r.files); }   /* (b12 freezemusic: the freeze pair from its own choice — off: none decoded) */ return n.length ? want(n) : Promise.resolve(0); }

// ── The music sounding: one track at a time (CS2's stop_music — a new track fades the last over that one's own fade-out,
// volume_fade_out_input_max; MIX.music holds 2 so the fading track and the new one overlap, not a 0.1 s steal). ──
let musicV = null;
// A track's initial fade (volume_fade_initial) at `sec` into it: its full gain to `in min`, then to `map max` by `in max`.
export const fadeGain = (fi, sec) => !fi || sec < fi[0] ? 1 : sec >= fi[1] ? fi[3] : fi[2] + (fi[3] - fi[2]) * (sec - fi[0]) / ((fi[1] - fi[0]) || 1);
// Starting a music voice (gdPlay): its file's start point, its loop (loop_track: startpoint → endpoint, until stopped —
// StartRound for the whole freeze), its initial fade, its stop_at_time (StartAction: faded out from 10 s).
// skip (b5): seconds of the track already past — a cue due at a host moment that this computer reached late (a stalled
// page, a file still decoding at the moment) starts that far in, so every LAN computer hears the same bar at the same time.
function musicStart(r, v, s, g, name, buf, gain, t, dur, skip = 0) { const m = r.mus, prev = musicV; if (prev && prev !== v) stopVoice(prev);
  const fi = m ? Math.max(0, r.files.indexOf(name)) : 0, pt = m?.pts?.[fi], off0 = pt && pt[0] > 0 && pt[0] < buf.duration ? pt[0] : 0, rate = s.playbackRate.value || 1;
  const loop = !!(m?.loop && pt && pt[1] > off0 + .1 && pt[1] <= buf.duration + .05), sk = loop || !(skip > 0) ? 0 : skip, t0 = t - sk, off = Math.min(off0 + sk * rate, Math.max(0, buf.duration - .01));
  let end = loop ? t + 3600 : t + (buf.duration - off) / rate + .02;
  if (loop) { s.loop = true; s.loopStart = off; s.loopEnd = Math.min(pt[1], buf.duration); }
  if (m?.fadeIn) { const [a, b, m0, m1] = m.fadeIn; g.gain.setValueAtTime(sk ? gain * fadeGain(m.fadeIn, sk) : gain, t); if (sk < a) g.gain.setValueAtTime(gain * m0, t0 + a); if (sk < b) g.gain.linearRampToValueAtTime(gain * m1, t0 + b); }
  if (m?.stopAt > 0 && t0 + m.stopAt < end) { const at = Math.max(t, t0 + m.stopAt); g.gain.setValueAtTime(gain * fadeGain(m.fadeIn, m.stopAt), at); g.gain.linearRampToValueAtTime(0, at + m.fadeOut); end = at + m.fadeOut + .02; s.stop(end); }
  v.end = end; v.fo = m?.fadeOut ?? 1.6; s.start(t, off); musicV = v; }
function stopVoice(v, fade = v?.fo ?? 1.6) { if (!v || !v.busy || !v.s || !ctx || !String(v.id).startsWith('music.')) return false; const t = ctx.currentTime; if (v.end <= t) return false;
  try { v.g.gain.cancelScheduledValues(t); v.g.gain.setValueAtTime(v.g.gain.value, t); v.g.gain.linearRampToValueAtTime(0, t + fade); v.s.stop(t + fade + .02); } catch {} v.end = Math.min(v.end, t + fade + .02); return true; }
// Stop the music, faded over the track's own fade-out (or `fade` s: leaving the match, .3).
export function gdStopMusic(fade) { const v = musicV; musicV = null; return stopVoice(v, fade ?? v?.fo ?? 1.6); }
// The role sounding now ('won', 'start' …), or null.
export const musicNow = () => { const v = musicV; return v && v.busy && ctx && v.end > ctx.currentTime && String(v.id).startsWith('music.') ? String(v.id).slice(6).replace(/@.*$/, '') : null; };

// The round's memory: each cue once, timed by the host's round state (phase changes, its clock: hostNow) — never this
// computer's prediction, so no second copy. The epoch tag is the round id (match.seq, arena-defuse.js): a late frame of an
// earlier round or match is refused, and a cue more than `fresh` ms after its moment (a page that stalled, a frame queued
// behind a reconnect) is not played late. Your kit's round, in CS2's order:
//  · the round's end — WonRound / LostRound, or the anthem (all else stopped: stop_music_except_mvp / stop_music);
//  · the next freeze — the round's song plays on to its end (the user's rule: heard through the freeze, where CS2's
//    StartRound cuts it — stop_music), then StartRound, looping, while LOOP_MIN of the freeze is left; anything else
//    still sounding (the bomb's track of a stale end) stops;
//  · the freeze's end — every track fades over its own fade-out, StartAction (stop_start_round; it ends itself at 10 s),
//    and your team's round start radio line;
//  · 10 s of the round left, no bomb — TenSecCount; the plant — NO song (b5, the user's rule: only the TenSecCount still
//    sounding stops, as CS2's stop_tensec_count); 10 s to the blast — BombTenSecCount, for EVERYONE (alive, dead,
//    spectators, while a defuse runs) until the blast / the defuse / the round's end (then won / lost / the anthem — or,
//    for a spectator with no MVP, just silence). The two countdowns are due at host instants (endsAt − 10 s,
//    explodeAt − 10 s): a computer that reaches one late (≤ TEN_LATE) starts the track that far in (gdPlay o.off), so
//    every LAN computer is on the same bar; a track not decoded yet (gdPlay → false) is tried again on the next update
//    instead of being counted as played (the reason the bomb's 10-second song could go missing).
// Without this computer's import of a track nothing plays (no placeholder of Valve's music is shipped); the round end
// falls back to CS2's round-report cue (ui.round.won / lost) when the music is not imported. One end sound, never two.
const LOOP_MIN = 1500, TEN_LATE = 4000;
export const BOMB_TEN_MS = 10000;   // (CS2's BombTenSecCount / TenSecCount moment: 10 s before the blast / the round's end)
export function createRoundSounds({ play = gdPlay, has = id => (RES[id]?.files?.length || 0) > 0, event = gdEvent, stop = gdStopMusic, voice = teamVoice, fresh = 2500, kit = role => { const k = roleKit(role); return k === false ? false : kitEvent(role, k); }, playing = musicNow, prefetch = wantKit } = {}) {   // (kit: false — that role is off, b12 freezemusic)
  let rid = null, phase = null, match = null, seq = -1, endFor = null, radioFor = null, startFor = null, actionFor = null, tenFor = null, bombFor = null, bomb10For = null, retry = 0; const past = [], stats = { end: 0, radio: 0, music: 0, stale: 0, stops: 0, retries: 0, last: null };
  const first = (a, b, c) => has(a) ? a : b && has(b) ? b : c && has(c) ? c : null;
  const track = role => { const id = kit(role); if (id === false) return null; return id && has(id) ? id : has('music.' + role) ? 'music.' + role : null; };   // (your kit's, else the default kit's)
  const cue = (role, key) => { const id = track(role); if (!id) return null; play(id, { key }); stats.music++; return stats.last = id; };
  const halt = () => { if (stop()) stats.stops++; };
  // A countdown track due at host time `due`: played `now − due` in (o.off) so all computers line up; false when the bank
  // could not start it yet (not decoded) — tried again next update, under a fresh dedupe key.
  const cueDue = (role, key, due, now) => { const id = track(role); if (!id) return null; const late = Math.max(0, now - due); if (playing() !== role) halt();
    if (play(id, { key: retry ? key + '#' + retry : key, off: late > 120 ? late / 1000 : 0 }) === false) { retry++; stats.retries++; return false; } retry = 0; stats.music++; return stats.last = id; };
  function update(d, team, now) { const r = d?.round; if (!r || typeof r.id !== 'string') return null;
    let turn = r.phase !== phase;   // (a new phase — or a new round in the same one: a rematch's freeze after a freeze)
    if (r.id !== rid) { const i = r.id.lastIndexOf('.'), m = i < 0 ? r.id : r.id.slice(0, i), s = i < 0 ? 0 : +r.id.slice(i + 1) || 0;
      if ((m === match && s < seq) || past.includes(m)) { stats.stale++; return null; }   // (a late frame of an earlier round or match: never heard again)
      if (m !== match) { if (match !== null) { past.push(match); if (past.length > 4) past.shift(); } match = m; } seq = s; rid = r.id; turn = true; }
    phase = r.phase;
    if (r.phase === 'warmup') { if (turn) halt(); return null; }
    if (r.phase === 'freeze') { if (turn) { const p = playing(); if (p && p !== 'won' && p !== 'lost' && p !== 'mvp') halt(); prefetch(KIT_LATE); }
      if (startFor !== r.id && r.freezeUntil - now > LOOP_MIN && !playing()) { startFor = r.id; return cue('start', 'mstart:' + r.id); }
      return null; }
    if (r.phase === 'live') { let out = null;
      if (turn) { halt(); if (actionFor !== r.id && now - (r.freezeUntil ?? now) < fresh) { actionFor = r.id; out = cue('action', 'maction:' + r.id); } }   // (the freeze's music ends with it, played late or not)
      if (radioFor !== r.id && (team === 't' || team === 'ct') && now - (r.freezeUntil ?? now) < fresh) { radioFor = r.id;
        const ev = first('radio.start.' + voice(team), 'radio.start.' + SIDE_VOICE[team]), R = ev && event(ev), i = R ? radioLine(R.files, R.sets, seedOf(r.id + ':' + team)) : -1;
        if (i >= 0) { play(ev, { name: R.files[i], key: 'radio:' + r.id + ':' + team }); stats.radio++; out = stats.last = ev; } }
      const due = r.endsAt - BOMB_TEN_MS; if (tenFor !== r.id && now >= due && now - due < TEN_LATE && r.endsAt > now) { const x = cueDue('ten', 'mten:' + r.id, due, now); if (x !== false) { tenFor = r.id; out = x || out; } }
      return out; }
    if (r.phase === 'planted') { const P = r.planted; if (!P) return null; let out = null;
      if (bombFor !== r.id) { bombFor = r.id; tenFor = r.id; if (playing() === 'ten') halt(); prefetch(['bomb10']); }   // (the plant: no song — the round's TenSecCount stops; the bomb's own 10-second track decoded now, 30 s ahead)
      const due = P.explodeAt - BOMB_TEN_MS; if (bomb10For !== r.id && now >= due && now - due < TEN_LATE && P.explodeAt > now) { const x = cueDue('bomb10', 'mbomb10:' + r.id, due, now); if (x !== false) { bomb10For = r.id; out = x; } }
      return out; }
    if (r.phase === 'over' && endFor !== r.id) { endFor = r.id; const p = playing(); if (p === 'bomb10' || p === 'ten' || p === 'bomb') halt();   // (the blast, the defuse, the clock: the countdown ends with the round, whatever plays next)
      if (now - (r.overAt ?? now) >= fresh) return null; const mine = team === 't' || team === 'ct', won = mine && team === r.winner, re = roundEndEvent(r.winner, team, r.mvp);
      const ev = (re && track(re.slice(6))) || (r.mvp && mine ? track(won ? 'won' : 'lost') : null) || (mine ? first(won ? 'ui.round.won' : 'ui.round.lost') : null); if (!ev) return null;
      halt(); play(ev, { key: 'round:' + r.id }); stats.end++; return stats.last = ev; }
    return null; }
  return { update, stats, reset() { rid = phase = match = endFor = radioFor = startFor = actionFor = tenFor = bombFor = bomb10For = null; seq = -1; retry = 0; past.length = 0; } };
}
export const roundSounds = createRoundSounds();
export const gdRoundSounds = (d, team, now) => roundSounds.update(d, team, now);
