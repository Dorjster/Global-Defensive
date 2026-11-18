// Arena screens: entering / leaving the arena (map + spawn), the scoreboard (Tab, held), a CS-style kill feed
// (killer · weapon · head-shot mark · victim), the match clock, the buy menu (B, CS2-style categories) and
// bot controls. Reads the shared world (game.arena, game.combat); every change is an arena action to the host.
import { gdPresetNow } from './gd-preset.js';   // (v53 stage 6: Low / Very Low — no backdrop blur in the HUD)
import { ARENA_MAPS, MAP_LIST, mapOffered, inBuyZone as buyZoneAt, mapFileOf } from './arena-maps.js';
import { userMapList } from './user-maps.js'; import { progressText } from './load-progress.js';
import { fx as recFx, play as playSound } from './sound-bank.js';
import { gdPlay, gdEvent, gdRoundSounds, nadeVoEvent, radioVoEvent, gdPrewarmed, clipPlace } from './gd-sounds.js';   // (Global Defensive's sound events: CS2's when the room has them — gd-sounds.js)
import { playClipAt } from './fp-sounds.js';
import { ARENA } from './facility-layout.js';
import { WEAPONS, KNIVES, weaponById, ARMOR, hitDamage, defaultPistol, NADE_ORDER, nadeRefusal, nadeSideRefusal, reserveFor, reserveModeOf } from './weapons-data.js';   // (reserveFor / reserveModeOf: v53 RESERVE)
import { LOADOUT_KEYS, LOADOUT_GROUPS, slotGun, slotChoices, withSlot, cleanSlots } from './weapons-data.js';   // (v53 GUNS8: CS2's loadout)
import { loadSlots, setSlot as storeSetSlot, onSlots, buySwapEnabled } from './gd-loadout-store.js'; import { loadCs2Ui, onCs2Ui, cs2UiIcon, cs2Name, cs2Desc, cs2Dots } from './gd-cs2-ui.js'; import { loadHudPrefs, hudColorOf } from './gd-hud-prefs.js'; import { ownGearMask, setUndoIcon } from './gd-buymenu-view.js';   // (b8: the loadout the main menu edits; CS2's buy-menu icons / fonts / words when imported; the HUD colour wash)
import { labelOf } from './input.js';
import { userAssets, userAssetURL } from './user-assets.js';
import { arenaArsenalOf } from './combat-logic.js';
import { slotOf, PICK_R, ROUND_BOUND } from './arena-logic.js';
import { hostNow } from './host-clock.js';
import { createNadeVo } from './gd-nade-vo.js'; import { locationOf } from './gd-radar-art.js'; import { createRadioVo } from './gd-radio-vo.js'; import { createRadioIcons } from './gd-radio-icon.js'; import { forget as forgetSounds } from './sound-bank.js'; import * as THREE from './three.module.js';   // (CS2's grenade-throw voice line and radio chat line: gd-nade-vo.js)   // (round, buy, bomb, lobby and respawn times are the host's: compared on its clock)
import { weaponModel, groundRest, gunMode } from './weapon-models.js';
import { fxBase } from './gd-weapon-modes.js';   // (1.9.2 stage 2 gap fix: 'usps_off' / 'm4s_off' — the feed's icon of a gun fired with its silencer off)
import { createBombLights } from './gd-c4-back.js';   // (v53 DETAILS: the planted bomb's red flash and the dropped bomb's yellow blink, CS2's particles)
import { NADES, stepNade, TOSS_DT, TOSS_GRAVITY, THROW_DELAY, tossState } from './arena-nades.js';
import { createC4WaveView } from './gd-c4-wave-view.js';   // (b9: the C4's explosion wave, the red death screen, the shockwave sounds)
import { dropSpin, spinTime, DROP, tumbleStart, tumbleQuat, restShape, liftOf, lowPoint, qRot, qMul, qConj, qAxis, toppleCurve, toppleAt, TOPPLE_DT } from './gd-drop-phys.js';
import { dropSim, bodyDef, bodyStart, itemBoxes, poseAt, mapWorld, wetWorld, BODY } from './gd-drop-body.js'; import { waterDrop } from './gd-water-fx.js'; const HU_W = 2.54 / 16.5;   // (b13 water: a dropped item's splash)
   // (b13 GUN DROP: the host's rigid-body flight replayed a step or two a frame)   // (b12 DROP: the 3D tumble, touch-down and topple)   // (b5 DROP: the item's tumble — the same on every screen, from its id)   // (THROW_DELAY: v53 S2)
import { replay } from './phys-smooth.js';   // (a dropped gun's toss drawn between its steps)
import { FINISHES, STICKERS, STICKER_IDS, stickerSlots, wearName, wearShort, skinTitle, SKIN_SLOTS, groundSkin, hasCatalog, isCs2, lookKey as skinLookKey } from './skins.js';
import { finishSwatch, skinObject, unskinObject } from './skin-render.js';
import { skinManifest, skinIconURL, finishFiles } from './skin-textures.js';
import { gloveManifest, loadGloveManifest, gloveTypeList, gloveFinishes, gloveFinish, gloveIconURL, RARITY_COLOR, onGloves } from './glove-assets.js';
import { gloveKit } from './skins.js';
import { explosion, beep, defuseClick } from './arena-nades-view.js';
import { PRICE, DEFUSE, DEFAULT_RULES, matchStats, beepEvent, bombState, bombStep, BOMB_EV, siteAt, ctlBy as ctlKeyOf, DEFUSE_REACH, liveBomb } from './arena-defuse.js';
import { bombAnimFeed, keysBy } from './gd-bomb-anim.js';   // (b5 ANIM: the host's plant / defuse and clock for the first-person animation)   // (beepEvent, bombStep …: v53 DETAILS, the planted bomb's beeps; siteAt: canPlantHere)
import { createRoundPanel, boardHTML as gdBoardHTML, ROUND_PANEL_CSS } from './gd-round-panel.js';   // (CS2's round-end win panel and Tab board: gd-round-panel.js)
import { createKillEmblems, createDeathPanel, reduceFlashesNow } from './gd-kill-emblem.js';   // (v53 S3: the round's kill emblems, the death panel)
import { loadPreferences } from './player-preferences.js';
import { KNIFE_IDS, knifeTitle, isStarKnife } from './gd-knives.js';   // (v53 KNIVES: every knife a player may pick)
import { sidePortrait, portraitSource, SILHOUETTE } from './gd-team-art.js';   // (the M menu's side portraits: rendered once from the match's own models)
import { createTeamLoadout, TEAM_LOADOUT_CSS, sideRoom, autoTeam, teamPickDue } from './gd-team-loadout.js';   // (CS2's freeze-time team equipment; the team pick's side rule as shown)
import { createTeamTags, TEAM_TAGS_CSS, MAX as TAG_MAX } from './gd-team-tags.js';   // (CS2's team mate name + health tags)
import { TEAM_COLORS } from './gd-radar.js';
import { BUYMENU_CSS, TARGETID_CSS, BUY_NADE_ORDER, BUY_STRINGS, GEAR_DESC, tileState, cs2BuyError, nextRoundMin, renderBuyMenu, renderColumns, renderNav, syncInfo, flashBanner, descHTML, statLines, renderGroundStrip, pickupPromptHTML, morphInto } from './gd-buymenu-view.js';   // (b6 UI: CS2's buy menu, drawn)
import { groundLanes, stripSignature, trackGone, shortTitle } from './gd-ground-strip.js'; import { equipIcon, statusIcon, boardStatus, loadEquipIcons } from './gd-equip-icons.js';   // (1.9.2 ITEM 17: one CS2 icon lookup for the buy menu, the strip, the feed, the death panel and the scoreboard)   // (b6 UI: the menu's Dropped Weapons strip)
import { aimedItem, pickupVerb, walkSlotFree } from './gd-pickup-aim.js';   // (b6 UI: the item under the crosshair — E takes it; the host's aim test, gd-use.js)

const key = n => String(n || 'Engineer').trim().toLowerCase().slice(0, 40) || 'engineer';
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
// CS2 buy-menu prices (for reference in deathmatch, where everything is free; defuse uses them).
// (v53 GUNS final: read from weapons-data.js — its CS2 table's m_nPrice — so the two can't drift; made once at load)
export const CS_PRICE = Object.fromEntries(['he', 'flash', 'smoke', 'decoy', 'molotov', 'incendiary', 'pistol', 'deagle', 'smg', 'shotgun', 'lmg', 'ak', 'm4', 'sniper'].map(id => [id, weaponById(id)?.price ?? 0]));
const CATS = [['Pistols', ['pistol', 'deagle']], ['Mid-tier', ['smg', 'shotgun', 'lmg']], ['Rifles', ['ak', 'm4', 'sniper']], ['Equipment', []], ['Grenades', NADE_ORDER]];
const isNade = id => weaponById(id)?.kind === 'nade';   // (the grenade list: weapons-data.js GRENADES, slot order)
const NADE_ACT = { he: 'a-he', flash: 'a-flash', smoke: 'a-smoke', decoy: 'a-decoy', molotov: 'a-molotov', incendiary: 'a-molotov' };   // the key that draws each (input.js)
// Small weapon silhouettes for the kill feed and buy menu (original line drawings).
const ICON = { pistol: 'M2 6h14v3H9l-1 5H4l1-5H2z', deagle: 'M1 5h17v4H10l-1 6H5l1-6H1z', cannon: 'M1 5h17v4H10l-1 6H5l1-6H1z', smg: 'M1 6h20v3h-6l-1 6h-3l1-6H8l-1 4H4l1-4H1z', shotgun: 'M0 6h26v2H12l-2 5H5l2-5H0z', ak: 'M0 6h26v3h-9l2 6h-3l-2-6h-3l-2 4H6l2-4H0z', m4: 'M0 6h26v3h-9l1 6h-3l-1-6h-4l-2 4H5l2-4H0z', sniper: 'M0 6h30v2H17v-3h5v3h-5l-3 5H9l3-5H0z', lmg: 'M0 6h28v3h-8v5h-5V9h-3l-2 4H6l2-4H0z', knife: 'M2 9l14-3 4 2-14 3z', karambit: 'M3 11c4-8 12-8 16-4l-3 1c-3-2-8-2-11 4z' };
// (decoy: a short can with a speaker grille — the slots cut out; incendiary: a can with a flame cut out of it)
const NADE_ICON = { he: 'M11 3h4v2h-4zM13 5a6 6 0 1 1-.01 0z', flash: 'M10 3h6v3h-6zM10 6h6v9h-6z', smoke: 'M9 3h8v3H9zM9 6h8v9H9z', decoy: 'M11 4h4v2h-4zM9 6h8v9H9zM10 8.5v1.2h6V8.5zM10 11v1.2h6V11z', molotov: 'M12 1h2v4h-2zM11 5h4v2l2 2v6H9V9l2-2z', incendiary: 'M12.2 .6h1.6v2h-1.6zM10.5 2.6h5l1.5 2.4V15h-8V5z', inferno: 'M13 1c1.6 3.4 5 5.2 5 8.8a5 4.6 0 0 1-10 0c0-2.6 1.6-3.6 2.4-5.8.9 1.6 1 2.6 2.6 3.4 0-2.6-.8-4.4 0-6.4z' };   // (v53 FIRE: the incendiary's own outline — a can with a shoulder and a ring, never the smoke's plain can; inferno: CS2's kill-feed flame for any fire kill)
Object.assign(ICON, NADE_ICON);
const icon = id => `<svg viewBox="0 0 30 16" width="44" height="20" fill="currentColor"><path d="${ICON[id] || ICON.pistol}"/></svg>`;
// Pictures of every gun and knife (rendered from the game's models: tools/render-weapon-icons.mjs); drawn ones for the rest.
const ICON_DIR = new URL('./icons/', import.meta.url).href, HAS_PIC = new Set([...WEAPONS.map(w => w.id), ...KNIVES.map(k => k.id), 'zeus']);   // (v53 GUNS8: the Zeus x27's picture too)
const GEAR_SVG = { he: '<circle cx="32" cy="38" r="17" fill="#3d4a2c"/><rect x="26" y="12" width="12" height="10" rx="2" fill="#777"/><path d="M38 16h10v4H38" stroke="#aaa" stroke-width="3" fill="none"/><path d="M20 32h24M18 40h28M20 48h24" stroke="#2a331e" stroke-width="2"/>', flash: '<rect x="22" y="18" width="20" height="38" rx="4" fill="#9aa3ab"/><rect x="25" y="9" width="14" height="10" fill="#666"/><path d="M39 13h10v4H39" stroke="#aaa" stroke-width="3" fill="none"/><path d="M22 28h20M22 46h20" stroke="#6c757d" stroke-width="3"/>', smoke: '<rect x="20" y="18" width="24" height="38" rx="3" fill="#56606a"/><rect x="25" y="9" width="14" height="10" fill="#666"/><path d="M39 13h10v4H39" stroke="#aaa" stroke-width="3" fill="none"/><rect x="20" y="30" width="24" height="8" fill="#c9cfd4"/>', molotov: '<path d="M27 6h10v14l7 9v27H20V29l7-9z" fill="#6b4a1f" opacity=".9"/><path d="M27 6h10v8H27z" fill="#e8e0c8"/><path d="M30 2c6 2 4 6 2 7-3-1-5-4-2-7z" fill="#ff8a1a"/><rect x="20" y="36" width="24" height="12" fill="#c45a1a" opacity=".7"/>', decoy: '<rect x="21" y="22" width="22" height="32" rx="3" fill="#8a7a4e"/><rect x="25" y="12" width="14" height="10" fill="#666"/><path d="M39 16h10v4H39" stroke="#aaa" stroke-width="3" fill="none"/><rect x="21" y="29" width="22" height="13" fill="#2b2e29"/><path d="M25 32v7M29 32v7M33 32v7M37 32v7M41 32v7" stroke="#a8a690" stroke-width="1.6"/>', incendiary: '<rect x="20" y="18" width="24" height="38" rx="3" fill="#6b7277"/><rect x="25" y="9" width="14" height="10" fill="#666"/><path d="M39 13h10v4H39" stroke="#aaa" stroke-width="3" fill="none"/><rect x="20" y="23" width="24" height="5" fill="#c8361e"/><path d="M32 32c6 5 6 11 0 17-6-6-6-12 0-17z" fill="#ff8a1a"/><path d="M32 39c2.5 2 2.5 5 0 8-2.5-3-2.5-6 0-8z" fill="#ffd36b"/>', kevlar: '<path d="M18 12l8-4h12l8 4 4 10-6 4v28H20V26l-6-4z" fill="#4e5a46"/><path d="M26 8c2 6 10 6 12 0" stroke="#2c3428" stroke-width="3" fill="none"/>', helmet: '<path d="M10 40c0-18 10-28 22-28s22 10 22 28z" fill="#4e5a46"/><path d="M6 40h52v5H6z" fill="#3a4434"/><path d="M18 48l4 6M46 48l-4 6" stroke="#222" stroke-width="3"/>', kit: '<rect x="12" y="18" width="40" height="28" rx="4" fill="#3b5f8a"/><rect x="26" y="12" width="12" height="8" rx="2" fill="none" stroke="#9fb4c9" stroke-width="3"/><path d="M32 24v16M24 32h16" stroke="#e8eef2" stroke-width="4"/>' };
const pic = id => HAS_PIC.has(id) ? `<img class="pic" src="${ICON_DIR}w-${id}.png" alt="" draggable="false" loading="lazy">` : GEAR_SVG[id] ? `<svg class="pic gear" viewBox="0 0 64 64">${GEAR_SVG[id]}</svg>` : icon(id);
// Kill-feed marks, in CS2's order around the weapon: blind (before), no-scope, airborne, through smoke, wallbang, head shot.
const MARK = { blind: '<svg viewBox="0 0 20 16" width="20" height="16"><path d="M1 8c3-5 15-5 18 0-3 5-15 5-18 0z" fill="none" stroke="#fff" stroke-width="1.6"/><circle cx="10" cy="8" r="2.6" fill="#fff"/><path d="M2 15L18 1" stroke="#fff" stroke-width="1.8"/></svg>', noscope: '<svg viewBox="0 0 16 16" width="16" height="16"><circle cx="8" cy="8" r="6" fill="none" stroke="#fff" stroke-width="1.6"/><path d="M8 2v12M2 8h12" stroke="#fff" stroke-width="1"/><path d="M2 14L14 2" stroke="#f55" stroke-width="2"/></svg>', air: '<svg viewBox="0 0 16 16" width="16" height="16"><circle cx="9" cy="3" r="2" fill="#fff"/><path d="M8 6l-3 4 3 1-1 4M8 6l3 3 3-1M5 10l-3 1" stroke="#fff" stroke-width="1.7" fill="none" stroke-linecap="round"/></svg>', smoke: '<svg viewBox="0 0 20 16" width="20" height="16"><path d="M4 13a3.5 3.5 0 0 1 0-7 4.5 4.5 0 0 1 8.5-1.5A3.5 3.5 0 0 1 16 13z" fill="#fff"/></svg>', wallbang: '<svg viewBox="0 0 20 16" width="20" height="16"><rect x="8" y="1" width="4" height="14" fill="#fff" opacity=".85"/><path d="M1 8h17M14 5l4 3-4 3" stroke="#fff" stroke-width="1.8" fill="none"/></svg>' };
// CS2's own kill-feed icons when the host imported them (tools/import-cs2-killfeed.mjs -> user-assets/icons/killfeed/ —
// Valve's, never shipped): read once per page; without them the pictures and marks below stay.
let KF = null;
if (typeof fetch === 'function' && typeof location !== 'undefined' && /^https?:$/.test(location.protocol)) fetch('/user-assets/icons/killfeed/killfeed.json').then(r => r.ok ? r.json() : null).then(m => { if (m?.weapons && m.marks) KF = { w: m.weapons, m: m.marks, p: m.pips && typeof m.pips === 'object' ? m.pips : null, c: m.cards && typeof m.cards === 'object' ? m.cards : null, l: m.logos && typeof m.logos === 'object' ? m.logos : null, src: n => `/user-assets/icons/killfeed/${encodeURIComponent(n)}.svg?h=${encodeURIComponent(m.hash || '')}` }; }).catch(() => {});
const kfImg = (n, c) => `<img class="${c}" src="${KF.src(n)}" alt="" draggable="false">`;
const kfMark = (k, ours) => KF?.m[k] ? kfImg(KF.m[k], 'km') : ours;
const kfGun = (id, kn, side) => { if (id === 'molotov' || id === 'incendiary') id = 'inferno';   // (v53 FIRE: CS2's player_death names a burn's weapon 'inferno' — its kill feed shows the flame, never the bottle or the can)
  const u = equipIcon(id, { knife: kn, side }) || equipIcon(fxBase(id), { knife: kn, side }); return u ? `<img class="kw" src="${u}" alt="" draggable="false">` : wpic(fxBase(id)); };   // (1.9.2 ITEM 17: gd-equip-icons.js — a Terrorist's stock knife is CS2's knife_t; either CS2 import serves)   // (1.9.2 stage 2 gap fix: '<id>_off' — CS2's usp_silencer_off / m4a1_silencer_off; an older import without them: the gun's own)
const wpic = id => HAS_PIC.has(id) ? `<img class="wi" src="${ICON_DIR}w-${id}.png" alt="" draggable="false">` : icon(id);
// One kill-feed line (CS2): killer · [blind] weapon [no-scope] [airborne] [smoke] [wallbang] [head shot] [distance] · victim.
// Kill feed like CS2: "Killer + Assister [gun] [marks] Victim", newest at the bottom (the host keeps it newest first: reversed when drawn).
const feedLine = (f, mine, ca = '', cv = '', kn = '', side = null) => { const h = f.how || {}; return `<p class="${mine ? 'mine' : ''}"><span class="a"${ca ? ` style="color:${ca}"` : ''}>${f.world ? '' : esc(f.by)}${f.bb ? ` (${esc(f.bb)})` : ''}</span>${f.assist ? `<small class="as">+ ${esc(f.assist)}</small>` : ''}${h.blind ? kfMark('blind', MARK.blind) : ''}${kfGun(f.wm === 0 ? f.wid + '_off' : f.wid, kn, side)}${h.noscope ? kfMark('noscope', MARK.noscope) : ''}${h.air ? kfMark('air', MARK.air) : ''}${h.smoke ? kfMark('smoke', MARK.smoke) : ''}${h.wallbang ? kfMark('wallbang', MARK.wallbang) : ''}${f.head ? kfMark('head', HS) : ''}${h.far >= 35 ? `<small class="far">${h.far} m</small>` : ''}<span class="v"${cv ? ` style="color:${cv}"` : ''}>${esc(f.target)}${f.tb ? ` (${esc(f.tb)})` : ''}</span></p>`; };
const HS = '<svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor"><circle cx="8" cy="7" r="5"/><rect x="6" y="11" width="4" height="4"/><circle cx="6" cy="7" r="1.2" fill="#000"/><circle cx="10" cy="7" r="1.2" fill="#000"/></svg>';

export function createArenaUI({ voice = () => null, comms = () => null, report = () => null, world, lan, name, notify, scene, send: sendRaw, teleport, holster, equip, onEnter, onLeave, where = () => null, current = () => null, feet = () => 0, yaw = () => 0, ready = () => null, aim = () => ({}), setAmmo = null, onBuyClose = () => {}, lookDir = () => null, invite = () => null, throwFrom = null, handBusy = () => false }) {   // (throwFrom(rel, strength) → Promise of the throw message from the simulated eye at the release — v53, lab.js; none: the camera, as before)
  // Round-bound requests (buys, plant, defuse) carry the round they were made in (the host refuses stale ones).
  const send = a => { const id = world.operations.game.combat?.d?.round?.id; return sendRaw(id && ROUND_BOUND.has(a.type) ? { ...a, round: id } : a); };
  const g = () => world.operations.game, me = () => key(name());
  const css = document.createElement('style'); css.textContent = `
#ar-top{position:fixed;top:10px;left:50%;transform:translateX(-50%);z-index:37;display:flex;gap:10px;align-items:center;font:800 18px ui-monospace,Menlo,monospace;color:#fff;text-shadow:0 2px 4px #000}#ar-top[hidden]{display:none}#ar-top span{background:#000a;border-radius:6px;padding:4px 12px}#ar-top small{font:600 11px system-ui;opacity:.75;letter-spacing:.1em}
body:has(#ar-top:not([hidden])) #game-notifications{top:auto;right:auto;left:22px;bottom:186px;width:min(300px,40vw)}
body:has(#ar-lobby:not([hidden])) #game-notifications{left:auto;right:16px;bottom:186px;width:min(300px,40vw)}/* (the lobby fills the left column under the radar: at 1280×720 a toast there covered its last rows — toasts go right while it shows) */
body:has(#ar-buy:not([hidden])) #game-notifications{left:auto;right:16px;bottom:150px;width:max(180px,min(300px,calc(100vw - max(16px,5vw) - min(1120px,74vw) - 32px)))}
body:has(#ar-buy:not([hidden])) :is(#gd-hp,#gd-hpbar,#ar-money,#controls-hint,#ar-lobby),body.gd-menu-open :is(#ar-lobby,#controls-hint){visibility:hidden}/* (under the buy menu its own cash sits on the health corner and its key row on the controls strip, and the lobby's text showed through the Esc menu's title: hidden while those are open — visibility only, so nothing moves) */
#ar-feed{position:fixed;top:100px;right:16px;z-index:37;display:flex;flex-direction:column;gap:4px;align-items:flex-end;pointer-events:none}#ar-feed p{margin:0;display:flex;gap:8px;align-items:center;background:#000b;border:1px solid #ffffff22;border-radius:4px;padding:3px 10px;color:#fff;font:700 13px system-ui}#ar-feed p.mine{border-color:#e33;box-shadow:inset 0 0 0 1px #e33}#ar-feed .a{color:#ffd36b}#ar-feed .wi{height:20px;max-width:64px;object-fit:contain;filter:brightness(0) invert(1) drop-shadow(0 0 1px #000)}#ar-feed svg{flex:none}#ar-feed .kw{flex:none;height:26px;width:auto;max-width:120px;filter:drop-shadow(0 0 1px #000)}#ar-feed .km{flex:none;height:23px;width:23px;margin:0 -4px;filter:drop-shadow(0 0 1px #000)}#ar-feed .far{font:700 11px ui-monospace,Menlo,monospace;color:#cfd8de}#ar-feed .as{font-size:11px;color:#b9c7cf}#ar-feed .v{color:#9fd8ff}
#ar-board{position:fixed;inset:0;z-index:43;display:grid;place-items:center;pointer-events:none}#ar-board[hidden]{display:none}#ar-board>div{pointer-events:auto;min-width:560px;background:#0b1118ee;border:1px solid #3d5566;border-radius:10px;color:#e8eef2;font:600 14px system-ui;padding:14px 18px}#ar-board table{width:100%;border-collapse:collapse}#ar-board th{text-align:left;font-size:11px;letter-spacing:.12em;color:#8aa2b0;padding:4px 6px}#ar-board td{padding:5px 6px;border-top:1px solid #ffffff12}#ar-board tr.dead td{opacity:.38}#ar-board tr.me td{color:#ffd36b}#ar-board .tools{display:flex;gap:8px;margin-top:10px;flex-wrap:wrap}#ar-board button,#ar-buy button{background:#16222c;color:#e8eef2;border:1px solid #3d5566;border-radius:6px;padding:6px 12px;cursor:pointer;font:600 13px system-ui}#ar-board button:hover,#ar-buy button:hover{border-color:#ffd36b}
#ar-load{position:fixed;inset:0;z-index:60;display:grid;place-content:center;gap:8px;text-align:center;background:#0b1118;color:#fff;font:900 34px system-ui;letter-spacing:.18em}#ar-load[hidden]{display:none}#ar-load small{font:600 14px system-ui;letter-spacing:.1em;opacity:.7}
#ar-top .t{color:#ffc36b}#ar-top .ct{color:#8fc4ff}#ar-alive{position:fixed;top:48px;left:50%;transform:translateX(-50%);z-index:37;display:flex;gap:22px;pointer-events:none}#ar-alive[hidden]{display:none}#ar-alive div{display:flex;gap:3px}#ar-alive i{display:block;width:26px;height:8px;border-radius:2px}#ar-alive .t i{background:#e8a53f}#ar-alive .ct i{background:#5b9be8}#ar-alive i.dead{opacity:.22}
#ar-money{position:fixed;left:22px;bottom:142px;z-index:36;color:#7dff8e;font:800 22px ui-monospace,Menlo,monospace;text-shadow:0 2px 3px #000}#ar-money[hidden]{display:none}
#ar-banner{position:fixed;top:22%;left:50%;transform:translateX(-50%);z-index:42;padding:10px 26px;border-radius:8px;background:#000b;color:#fff;font:900 26px system-ui;letter-spacing:.08em;text-align:center;pointer-events:none}#ar-banner[hidden]{display:none}#ar-banner.t{border:2px solid #e8a53f}#ar-banner.ct{border:2px solid #5b9be8}#ar-banner.bomb{top:16%;padding:4px 18px;background:none;border:0;color:#fff;font-weight:600;font-size:22px;letter-spacing:.02em;text-shadow:0 1px 3px #000,0 0 8px #000a}#ar-banner small{display:block;font:600 14px system-ui;letter-spacing:.04em;opacity:.85;margin-top:4px}
#ar-prog{position:fixed;left:50%;top:58%;transform:translateX(-50%);z-index:41;width:260px;background:#000b;border-radius:6px;padding:6px 10px;color:#fff;font:700 13px system-ui;text-align:center;pointer-events:none}#ar-prog[hidden]{display:none}#ar-prog b{display:block;height:6px;background:#ffd36b;border-radius:3px;margin-top:5px}#ar-prog.late b{background:#e0483a}
#ar-board>div{width:min(1040px,96vw);max-height:88vh;overflow:auto}#ar-board .vc{display:inline-block;margin-left:5px;font-size:12px;opacity:0;transition:opacity .08s}#ar-board .vc.on{opacity:1;filter:drop-shadow(0 0 4px #7dff8e)}#ar-board .top{display:flex;justify-content:space-between;align-items:baseline;margin-bottom:8px}#ar-board .top small{color:#8aa2b0}#ar-board .cols{display:grid;grid-template-columns:1fr 1fr;gap:14px}@media (max-width:820px){#ar-board .cols{grid-template-columns:1fr}}#ar-board .th{display:flex;align-items:baseline;gap:8px;padding:6px 8px;border-radius:6px 6px 0 0}#ar-board .t .th{background:#4a3410;color:#ffc36b}#ar-board .ct .th{background:#123050;color:#8fc4ff}#ar-board .th b{margin-left:auto;font:900 26px ui-monospace,Menlo,monospace}#ar-board .th small{opacity:.8}#ar-board td.n,#ar-board th.n{text-align:right;font-variant-numeric:tabular-nums}#ar-board tr.me td{color:#ffd36b;font-weight:800;background:#ffd36b14}#ar-board .join,#ar-lobby .join{margin-top:8px;padding:6px 10px;border:1px solid #3fb5c9;border-radius:6px;color:#bfeef7;font:600 12px system-ui}#ar-board .spec{margin-top:6px;color:#8aa2b0;font-size:12px}
#ar-team .knives button{display:inline-flex;flex-direction:column;align-items:center;gap:2px;min-width:96px}#ar-team .knives .kn-ic{height:22px;max-width:84px;object-fit:contain;filter:brightness(0) invert(.92)}#ar-team .knives .kn-n{font-size:10px;opacity:.6}#ar-team{position:fixed;inset:0;z-index:45;display:grid;place-items:center;background:#0008}#ar-team[hidden]{display:none}#ar-team>div.wide{width:min(1180px,96vw)}#ar-team .sk{display:grid;grid-template-columns:220px minmax(0,1fr) 300px;gap:12px;margin-top:8px;height:max(300px,min(560px,calc(100vh - 250px)))}#ar-team .sk>div{min-height:0;overflow-y:auto;overscroll-behavior:contain}#ar-team .sk-cats{display:flex;flex-wrap:wrap;gap:4px}#ar-team .sk-cats button{padding:4px 8px;font-size:12px}#ar-team .sk-list{display:grid;gap:4px;margin-top:8px}#ar-team .sk-list button{display:flex;align-items:center;gap:6px;text-align:left;padding:5px 8px;font-size:12px}#ar-team .sk-list canvas,#ar-team .sk-list img,#ar-team .sk-none{width:36px;height:18px;border-radius:2px;object-fit:cover;flex:none;background:#151d24}#ar-team .sk-list .ok{margin-left:auto;color:#7fe3a0}#ar-team .sk-tools{margin-top:0}#ar-team .sk-tools button{padding:5px 9px;font-size:12px}#ar-team .sk-tools input{background:#101a22;color:#e8eef2;border:1px solid #3d5566;border-radius:6px;padding:4px 6px;width:130px}#ar-team .sk-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(124px,1fr));gap:8px;margin-top:8px}#ar-team .sk-grid button{display:grid;gap:2px;padding:4px;font-size:11px;text-align:left;align-content:start}#ar-team .sk-grid img,#ar-team .sk-grid canvas{width:100%;aspect-ratio:16/10;object-fit:contain;background:#151d24;border-radius:4px}#ar-team .sk-grid small{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#ar-team .sk .rar{font-size:10px;color:#8aa2b0}#ar-team .sk .fbn{font-size:10px;color:#e8a53f}#ar-team .sk-page{justify-content:center}#ar-team .sk-detail .big{width:100%;aspect-ratio:2/1;object-fit:contain;background:#151d24;border-radius:6px}#ar-team .sk-title{font:700 14px system-ui;margin-top:6px}#ar-team .sk-l{display:grid;gap:2px;margin-top:8px;font-size:12px}#ar-team .sk-detail input[type=range]{width:100%}#ar-team .sk-detail input[type=number]{width:64px}#ar-team .sk-detail #sk-name{width:110px}#ar-team .sk-detail summary{cursor:pointer;margin-top:8px;font-size:12px;color:#8aa2b0}#ar-team>div{max-height:calc(100vh - 24px);overflow-y:auto;overscroll-behavior:contain;width:min(640px,94vw);background:#0b1118f4;border:1px solid #3d5566;border-radius:12px;color:#e8eef2;font:600 14px system-ui;padding:16px 20px}#ar-team h2{margin:0 0 10px;font:800 20px system-ui}#ar-team .finishes{flex-wrap:wrap;gap:6px}#ar-team .finishes button{display:grid;gap:2px;padding:4px;width:76px;font-size:10px}#ar-team .finishes button.on{outline:2px solid #ffd84a}#ar-team .finishes canvas{width:64px;height:28px;border-radius:3px}#ar-team .sticker{flex-wrap:wrap;gap:6px;font-size:12px}#ar-team .sticker input{width:70px}#ar-team h3{margin:14px 0 6px;font:700 12px system-ui;letter-spacing:.14em;color:#8aa2b0}#ar-team .teams{display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px}#ar-team button{background:#16222c;color:#e8eef2;border:1px solid #3d5566;border-radius:8px;padding:8px 12px;cursor:pointer;font:600 13px system-ui}#ar-team button:hover{border-color:#ffd36b}#ar-team .teams button{display:flex;flex-direction:column;gap:2px;padding:12px}#ar-team .teams .t{border-color:#e8a53f}#ar-team .teams .ct{border-color:#5b9be8}#ar-team .on{background:#2a2410;border-color:#ffd36b!important}#ar-team .tabs{margin:2px 0 6px}#ar-team .tabs button{flex:1;letter-spacing:.06em}#ar-team .note{color:#8aa2b0;font-size:12px;margin:8px 0 0}#ar-team .row{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:8px}#ar-team select{background:#101a22;color:#e8eef2;border:1px solid #3d5566;border-radius:6px;padding:4px}#ar-team .primary{background:#1f5130;border-color:#7fe3a0}
#ar-lobby{position:fixed;left:16px;top:calc(var(--gd-view-top, 0px) + var(--gd-radar-h, min(210px,26vh)) + 28px);z-index:38;width:min(300px,40vw);max-height:calc(100vh - var(--gd-view-top, 0px) - var(--gd-radar-h, min(210px,26vh)) - 278px);min-height:120px;box-sizing:border-box;display:flex;flex-direction:column;overflow:hidden;background:#0b1118e6;border:1px solid #3fb5c9;border-radius:10px;padding:10px 12px;color:#e8eef2;font:600 13px system-ui;pointer-events:none}#ar-lobby[hidden]{display:none}#ar-lobby .clock{font:800 22px ui-monospace,Menlo,monospace;margin:4px 0;color:#7fe3f2;font-variant-numeric:tabular-nums}#ar-lobby .warn{color:#ffb070;font-size:12px;margin:4px 0}#ar-lobby ul{list-style:none;margin:6px 0;padding:0;flex:0 1 auto;min-height:0;overflow:hidden}#ar-lobby li{display:flex;justify-content:space-between;align-items:baseline;gap:6px;padding:2px 0;border-top:1px solid #ffffff12;white-space:nowrap}#ar-lobby li span{overflow:hidden;text-overflow:ellipsis}#ar-lobby li small{flex:none}#ar-lobby li .ok{color:#7dff8e}#ar-lobby .join{flex:none}#ar-lobby i{font-style:normal}#ar-lobby .clock small{font:700 12px system-ui;color:#8aa2b0;margin-left:10px;letter-spacing:.02em}#ar-lobby .clock small b{color:#7dff8e}#ar-lobby li[hidden]{display:none}#ar-lobby li.more{justify-content:flex-start;color:#8aa2b0;font-size:12px}#ar-lobby.compact{width:min(340px,44vw)}#ar-lobby.compact .clock{font-size:18px;margin:2px 0}#ar-lobby.compact ul{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:12px;align-content:start}#ar-lobby.compact li{min-width:0;font-size:12px;padding:1px 0}#ar-lobby.compact li .x{display:none}#ar-lobby.compact li.bots,#ar-lobby.compact li.more{grid-column:1/-1}
#ar-conn{position:fixed;top:66px;left:50%;transform:translateX(-50%);z-index:46;display:grid;gap:2px;justify-items:center;padding:8px 22px;border-radius:8px;background:#1a0b0be6;border:1px solid #ff6b5a;color:#ff8f80;font:900 18px system-ui;letter-spacing:.12em;text-align:center;pointer-events:none;box-shadow:0 4px 16px #0009}#ar-conn[hidden]{display:none}#ar-conn small{font:600 12px system-ui;letter-spacing:.03em;color:#ffd9d3}#ar-lobby li.t span{color:#ffc36b}#ar-lobby li.ct span{color:#8fc4ff}#ar-lobby small{color:#8aa2b0}
#ar-look{position:fixed;left:50%;top:calc(50% + 46px);transform:translateX(-50%);z-index:38;background:#000a;border-radius:6px;padding:4px 12px;color:#fff;font:700 13px system-ui;pointer-events:none}#ar-look[hidden]{display:none}#ar-ctl{position:fixed;left:50%;top:86px;transform:translateX(-50%);z-index:38;background:#000a;border:1px solid #ffd36b66;border-radius:4px;padding:2px 10px;color:#ffd36b;font:700 12px system-ui;letter-spacing:.04em;pointer-events:none}#ar-ctl[hidden]{display:none}#ar-board .ctl{color:#ffd36b}
#ar-over{position:fixed;top:30%;left:50%;transform:translateX(-50%);z-index:42;background:#000c;border:2px solid #ffd36b;border-radius:10px;padding:16px 30px;color:#fff;font:800 26px system-ui;text-align:center}#ar-over[hidden]{display:none}#ar-over small{display:block;font:600 14px system-ui;margin-top:6px;opacity:.8}`;
  (document.head || document.body).append?.(css);
  // The M menu, redesigned (our own look: the bundled Barlow Semi Condensed as 'GD UI' — gd.css — the HUD's side colours,
  // our amber accent): a blurred backdrop (flat on the Low presets: .noblur), two side cards with the side's portrait
  // (gd-team-art.js), its players and count, Auto-select and Spectate under them; keys 1 T · 2 CT · 5 Auto · 6 Spectate
  // (the classic team-select numbering), ← → between the cards. The entrance plays once per opening (.tm-enter), never on
  // the redraws every action makes; reduced motion: none. Later rules here win over the old ones in the string above.
  const tmCss = document.createElement('style'); tmCss.textContent = `
#ar-team{--tf:'GD UI','GD HUD','Barlow Semi Condensed','Arial Narrow',system-ui,sans-serif;--tm-acc:var(--ui-accent,#e9b44c);--tm-ease:var(--ui-ease,cubic-bezier(.2,.7,.2,1));background:radial-gradient(ellipse at 50% 32%,#0000 0,#000b 78%),#05070ab3;backdrop-filter:blur(7px) saturate(1.1);-webkit-backdrop-filter:blur(7px) saturate(1.1)}#ar-team.noblur{backdrop-filter:none;-webkit-backdrop-filter:none;background:radial-gradient(ellipse at 50% 32%,#0000 0,#000c 78%),#05070ae6}
#ar-team>div{width:min(1040px,94vw);box-sizing:border-box;background:linear-gradient(180deg,#121820f4,#0a0d12f4);border:1px solid #ffffff1a;border-radius:4px;box-shadow:0 30px 90px #000b;font:600 14px var(--tf);padding:20px 24px 18px;scrollbar-width:thin}
#ar-team h2{display:flex;align-items:center;gap:12px;margin:0 0 12px;font:700 30px/1 var(--tf);letter-spacing:.14em;color:#f2f5f7}#ar-team h2::before{content:'';flex:none;width:4px;height:26px;background:var(--tm-acc)}
#ar-team h3{font:700 12px var(--tf);letter-spacing:.18em;color:#8e9aa4}#ar-team .note{font:600 13px var(--tf);color:#8e9aa4;letter-spacing:.02em}
#ar-team button{background:#151b22;color:#e9eef1;border:1px solid #ffffff1f;border-radius:3px;padding:8px 14px;font:600 14px var(--tf);letter-spacing:.03em;transition:border-color .15s,background .15s,color .15s}#ar-team button:hover,#ar-team button:focus-visible{border-color:var(--tm-acc);background:#1b232c;outline:none}
#ar-team .tabs{gap:0;margin:0 0 4px;border-bottom:1px solid #ffffff14}#ar-team .tabs button{flex:0 0 auto;padding:10px 18px;background:none;border:0;border-bottom:2px solid transparent;border-radius:0;color:#8e9aa4;font:700 14px var(--tf);letter-spacing:.14em}#ar-team .tabs button:hover{color:#fff;background:#ffffff08}#ar-team .tabs button.on{background:none;color:#fff;border-bottom-color:var(--tm-acc)!important}
#ar-team .primary{background:var(--tm-acc);border-color:var(--tm-acc);color:#14110a}#ar-team .primary:hover{background:#f3c566}
#ar-team select,#ar-team input{background:#0b0f14;color:#e9eef1;border:1px solid #ffffff26;border-radius:3px;padding:5px 8px;font:600 14px var(--tf)}
#ar-team kbd{display:inline-grid;place-items:center;min-width:20px;height:20px;padding:0 5px;box-sizing:border-box;border:1px solid #ffffff40;border-radius:2px;background:#0009;font:700 12px var(--tf);color:#cfd6db}
#ar-team .teams.tsel{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-top:14px}
#ar-team .tsel .side{position:relative;display:block;min-height:clamp(250px,calc(100vh - 380px),420px);padding:0;overflow:hidden;text-align:left;border:1px solid #ffffff14;border-radius:3px;cursor:pointer;background:linear-gradient(180deg,#0000 30%,#000d 90%),radial-gradient(70% 62% at 50% 40%,color-mix(in srgb,var(--tc) 24%,#0000),#0000 72%),linear-gradient(160deg,#151b22,#0a0d11);transition:transform .22s var(--tm-ease),border-color .2s,box-shadow .22s}
#ar-team .tsel .side::before{content:'';position:absolute;inset:0;background:repeating-linear-gradient(120deg,color-mix(in srgb,var(--tc) 7%,#0000) 0 2px,#0000 2px 16px);-webkit-mask:linear-gradient(180deg,#000,#0000 60%);mask:linear-gradient(180deg,#000,#0000 60%);pointer-events:none}
#ar-team .tsel .side:hover:not(:disabled),#ar-team .tsel .side:focus-visible{transform:translateY(-3px);border-color:var(--tc);background-color:transparent;box-shadow:0 0 0 1px var(--tc),0 18px 44px #000a,inset 0 -90px 120px -70px color-mix(in srgb,var(--tc) 40%,#0000);outline:none}
#ar-team .tsel .side.on{border-color:var(--tc)!important;background-color:transparent;box-shadow:0 0 0 2px var(--tc),inset 0 -90px 120px -70px color-mix(in srgb,var(--tc) 45%,#0000)}
#ar-team .tsel .side:disabled{opacity:.42;cursor:not-allowed}
#ar-team .side .art{position:absolute;inset:4% 0 0;display:grid;place-items:end center;color:color-mix(in srgb,var(--tc) 26%,#161b22);pointer-events:none}#ar-team .side .ag-sil{height:84%;filter:drop-shadow(0 0 1px color-mix(in srgb,var(--tc) 60%,#0000))}#ar-team .side .art.has-img .ag-sil{display:none}
#ar-team .side img.ag{position:absolute;bottom:0;left:50%;height:98%;max-width:100%;object-fit:contain;transform:translateX(-50%);filter:drop-shadow(0 14px 22px #000d) brightness(.78) saturate(.9);transition:transform .3s var(--tm-ease),filter .3s}#ar-team .side:hover img.ag,#ar-team .side:focus-visible img.ag,#ar-team .side.on img.ag{transform:translateX(-50%) scale(1.03);filter:drop-shadow(0 14px 22px #000d) brightness(1) saturate(1)}
#ar-team .side>kbd{position:absolute;left:12px;top:12px}#ar-team .side .chip{position:absolute;right:12px;top:12px;padding:4px 9px;background:var(--tc);color:#0b0d10;font:700 11px/1 var(--tf);letter-spacing:.16em}#ar-team .side.pend .chip{background:#0009;color:var(--tc);box-shadow:inset 0 0 0 1px var(--tc)}#ar-team .side:disabled .chip{background:#3a3f45;color:#cfd6db}
#ar-team .side .cap{position:absolute;left:0;right:0;bottom:0;display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:end;gap:2px 12px;padding:16px 18px 14px}
#ar-team .side .cap b{grid-column:1;font:700 clamp(22px,2.6vw,32px)/1 var(--tf);letter-spacing:.05em;color:var(--tc);text-shadow:0 2px 8px #000}#ar-team .side .cap small{grid-column:1;font:600 12px var(--tf);letter-spacing:.14em;text-transform:uppercase;color:#aab4bc}
#ar-team .side .cnt{grid-column:2;grid-row:1/3;font:700 46px/.9 var(--tf);color:#fff;text-align:right;font-variant-numeric:tabular-nums;text-shadow:0 2px 10px #000}#ar-team .side .cnt i{display:block;font:700 10px var(--tf);font-style:normal;letter-spacing:.2em;color:#8e9aa4}
#ar-team .side ul{grid-column:1/3;display:flex;flex-wrap:wrap;gap:3px 12px;margin:8px 0 0;padding:8px 0 0;list-style:none;border-top:1px solid #ffffff1a;font:600 13px var(--tf);color:#d5dbe0}#ar-team .side li.bot{color:#8e9aa4}#ar-team .side li.me{color:#fff}#ar-team .side li.me::before{content:'▸ ';color:var(--tc)}#ar-team .side li.more{color:#8e9aa4}
#ar-team .tsel-alt{display:flex;gap:10px;justify-content:center;margin-top:12px}#ar-team .tsel-alt button{display:inline-flex;align-items:center;gap:10px;padding:9px 18px;font:700 14px var(--tf);letter-spacing:.14em}
@media (max-width:720px){#ar-team .teams.tsel{grid-template-columns:1fr}#ar-team .tsel .side{min-height:190px}}@media (max-height:620px){#ar-team .tsel .side{min-height:190px}}
#ar-team.tm-enter{animation:tm-fade .2s ease-out}#ar-team.tm-enter>div{animation:tm-in .26s var(--tm-ease)}#ar-team.tm-enter .tsel .side{animation:tm-card .38s var(--tm-ease) both}#ar-team.tm-enter .tsel .side.ct{animation-delay:.06s}
@keyframes tm-fade{from{opacity:0}}@keyframes tm-in{from{opacity:0;transform:translateY(10px) scale(.985)}}@keyframes tm-card{from{opacity:0;transform:translateY(16px)}}
@media (prefers-reduced-motion:reduce){#ar-team,#ar-team *{animation:none!important;transition:none!important}}` + TEAM_LOADOUT_CSS + TEAM_TAGS_CSS + BUYMENU_CSS + TARGETID_CSS;   // (b6 UI: CS2's buy menu and pickup prompt — later than the old rules, so theirs win)
  (document.head || document.body).append?.(tmCss);
  document.body.insertAdjacentHTML('beforeend', '<style>' + ROUND_PANEL_CSS + '</style><div id="ar-rp" hidden></div>');
  document.body.insertAdjacentHTML('beforeend', '<div id="ar-top" hidden></div><div id="ar-alive" hidden></div><div id="ar-money" hidden></div><div id="ar-banner" hidden></div><div id="ar-conn" hidden role="status" aria-live="polite"><b>CONNECTION LOST</b><small></small></div><div id="ar-paused" hidden style="position:fixed;top:14%;left:50%;transform:translateX(-50%);z-index:42;padding:8px 22px;border-radius:8px;background:#000c;border:1px solid #ffd36b;color:#ffd36b;font:900 22px system-ui;letter-spacing:.12em;pointer-events:none">⏸ PAUSED BY HOST</div><div id="ar-prog" hidden><span></span><b></b></div><div id="ar-feed"></div><div id="ar-board" hidden><div></div></div><div id="ar-buy" hidden><div></div></div><div id="ar-over" hidden></div><div id="ar-look" hidden></div><div id="ar-ctl" hidden></div><div id="ar-team" hidden><div></div></div><div id="ar-lobby" hidden></div><div id="ar-load" hidden><b>GLOBAL DEFENSIVE</b><small>Loading…</small></div>');
  const $ = id => document.getElementById(id);
  // The 5 Hz HUD widgets: shown and written only when their text changed (an unchanged innerHTML written again rebuilds the
  // nodes and restyles them — a style pass every 200 ms for nothing).
  const shown = (el, html, text) => { if (el.hidden) el.hidden = false; if (el.__v !== html) { el.__v = html; if (text) el.textContent = html; else el.innerHTML = html; } };
  // Campaign objective + hotbar hidden in the arena — set on those two elements only (a class on <body> would
  // restyle the whole page: a 50 ms frame on entering).
  const campaignHud = show => { for (const id of ['eng-objective', 'inventory', 'game-bar', 'lan-invite']) { const el = $(id); if (!el) continue; if (show) el.style.removeProperty('display'); else el.style.setProperty('display', 'none', 'important'); } };
  let entered = null, spawnAt = null, buyOpen = false, boardOpen = false, feedKey = '', deathAt = hostNow();   // (the feed's times are the host's: compared on its clock — GD-AUD-09)
  // In this match on this map — and on the same map file: the host's copy fetched again after it refused ours (multiplayer.js
  // sendReady) is entered again (the map rebuilt from it; that entry tells the host it is ready). Compared field by field: per frame.
  let enteredMap = null, enteredAt = null, enteredHash = null; const isIn = A => entered !== null && enteredMap === A.map && enteredAt === A.startedAt && enteredHash === (mapFileOf(A.map)?.hash ?? null);
  // A kill just reported: the victim's death cry where they fell (3D; once per kill).
  // (v53 S3) The round's kill emblems (bottom centre) and the death panel, with the kill feed's icons — CS2's when the host
  // imported them (KF: weapons, marks, and the kill tally's pips KF.p, cards KF.c, badge logos KF.l), ours otherwise. KF
  // arrives once (a fetch): the emblems take the new art then, once. Your key is cached per name (no string made per frame).
  const kfArt = { url: (grp, n) => { const t = grp === 'pip' ? KF?.p : grp === 'card' ? KF?.c : grp === 'logo' ? KF?.l : null; return t?.[n] ? KF.src(t[n]) : null; }, mark: (k, ours) => kfMark(k, ours), gun: (id, kn, side) => kfGun(id, kn, side), hs: HS };
  const emblems = createKillEmblems({ art: kfArt, reduce: reduceFlashesNow(loadPreferences()) }), deathPanel = createDeathPanel({ art: kfArt, low: () => !gdPresetNow().hudBlur /* v53 stage 6: the GD preset's HUD blur (Low / Very Low: flat fill) */ });   // (v53 DEATH r2: no world blur behind it on the Low presets)
  addEventListener('infra-preferences', e => emblems.setReduce(reduceFlashesNow(e.detail || loadPreferences())));
  let kfSeen = KF, kfName = null, kfKey = '';
  const killFx = on => { if (KF !== kfSeen) { kfSeen = KF; emblems.setArt(kfArt); } const nm = name(); if (nm !== kfName) { kfName = nm; kfKey = key(nm); } const G = g(), t = hostNow(); emblems.update(on, G, kfKey, t, watchedNow()); deathPanel.update(on, G, kfKey, t); };
  // (HUD parity) the team mate you watch while dead — his round tally on the cards, as CS2's spectator HUD: lab.js's spectator
  // (arena-spectate.js watchedKey, the same source gd-hud.js's watched() reads), through the page's __infra handle — lab.js
  // builds this UI before the spectator, so it is looked up each frame (a few property reads; null when nobody is watched).
  function watchedNow() { return globalThis.__infra?.lab?.spectator?.watchedKey || null; }
  const deathSounds = feed => { for (const f of feed) { if (f.at <= deathAt) continue; const p = (lan.players || []).find(x => key(x.name) === key(f.target))?.pose, at = p && key(f.target) !== me() ? { x: p.x, y: p.y - 3, z: p.z } : null; if (!gdPlay('player.death', { at, src: key(f.target), key: 'death:' + key(f.target) + ':' + f.at })) recFx('death', { at, volume: .7, rate: .92 + Math.random() * .16, kind: 'effect' }); } deathAt = Math.max(deathAt, ...feed.map(f => f.at)); };
  const inArena = () => g().mode === 'arena' && !!g().arena;
  // CS2's grenade-throw voice line, placed at the thrower's head in his side's agent voice, and the radio chat line — for
  // his team and spectators (gd-nade-vo.js: the host's cue on the grenade). Silent without the import.
  const calloutOf = p => { const M = ARENA_MAPS[g().arena?.map]; return M && p ? locationOf(M, p.x - ARENA.cx, p.z - ARENA.cz, Number.isFinite(p.y) ? p.y - 9.7 : undefined) : ''; };   // (the radar's place names: loaded on this computer)
  const nadeVo = createNadeVo({ play: gdPlay, event: nadeVoEvent, res: gdEvent, me, team: () => myTeam(), poseOf: k => (lan.players || []).find(x => key(x.name) === k)?.pose || null,
    callout: p => calloutOf(p),   /* (as the room's radio: eye → feet) */
    chat: m => dispatchEvent(new CustomEvent('gd-radio-line', { detail: m })) });
  // CS2's radio calls and the bots' chatter (lan/room.mjs → gd-comms.js 'gd-radio-msg'): the voice line at the speaker's
  // head in his side's agent voice (gd-radio-vo.js; decoded when first said, a few dozen kept — 24 on Low) and CS2's radio
  // icon over his head (gd-radio-icon.js) for the ~0.9 s of the call. Grenade lines show the icon too (Source's Radio()).
  const pinnedVo = () => gdPrewarmed();   // (everything prewarmed — the round-start radio, the grenade lines — shares CS2's files with the radio sets: never let go here)
  const radioVo = createRadioVo({ play: gdPlay, event: radioVoEvent, res: gdEvent, me, team: () => myTeam(), poseOf: k => (lan.players || []).find(x => key(x.name) === k)?.pose || null,
    forget: names => { const pin = pinnedVo(); forgetSounds(names.filter(n => !pin.has(n))); }, cap: () => (gdPresetNow().voices || 40) <= 24 ? 24 : 64 });
  const radioIcons = createRadioIcons({ THREE, group: scene.group });
  const myCallout = () => { const w = where(); return calloutOf(w && Number.isFinite(w.x) ? w : (lan.players || []).find(x => key(x.name) === me())?.pose) || calloutOf((lan.players || []).find(x => key(x.name) === me())?.pose); };   // (this computer's own eye first — the camera, the same frame of reference as a pose — then the room's copy of your pose)   // (your radio call's place: the room has no place names of its own — gd-comms.js sends it with the call)
  addEventListener('gd-radio-msg', e => { const m = e?.detail; if (!m || !inArena()) return; const now = hostNow(); if (m.cn) radioVo.cue(m, now); if (now - m.at <= 1200) radioIcons.show(key(m.name), now); });
  addEventListener('gd-radio-line', e => { const m = e?.detail; if (m?.name && inArena() && key(m.name) !== me()) radioIcons.show(key(m.name), hostNow()); });
  const names = () => { const A = g().arena, C = g().combat || {}, list = new Map(); for (const p of lan.players || []) if (p.pose?.z < -200 || p.bot) list.set(key(p.name), p.name); list.set(me(), name()); for (const b of A?.bots || []) list.set(key(b.name), b.name); for (const k of Object.keys(C.kills || {})) if (!list.has(k)) list.set(k, C.names?.[k] || k); return [...list.values()]; };
  const isDownNow = n => (g().combat?.down?.[key(n)]?.until || 0) > hostNow();
  const D = () => g().combat?.d || null, myTeam = () => D()?.teams?.[me()] || null;
  function spawnIndex() { const so = g().combat?.spawnTo?.[me()]; if (D()) return so ? so.i : myTeam() === 'ct' ? ARENA_MAPS[g().arena.map].t.length : 0; const players = (lan.players || []).filter(p => !p.bot); const i = players.findIndex(p => p.id === lan.selfID); return i >= 0 ? i * 3 + 1 : Math.floor(Math.random() * 8); }
  // Spawn, facing the middle of the map (camera looks along (−sin yaw, −cos yaw)).
  function goTo(i) { const s = scene.spawnFor(i); if (!s) return; teleport(s.x, s.z, Math.atan2(-(ARENA.cx - s.x), -(ARENA.cz - s.z)), s.y); }
  // A spawn order from the host: exact spot (x, z) when given, else the map spawn index.
  function goSpawn(so) { if (Number.isFinite(so?.x)) teleport(so.x, so.z, Number.isFinite(so.yaw) ? so.yaw : Math.atan2(-(ARENA.cx - so.x), -(ARENA.cz - so.z)), so.y, Number.isFinite(so.pitch) ? so.pitch : 0); else goTo(so?.i ?? spawnIndex()); }   // (yaw / pitch: an order with its own look — a bot takeover's, the bot's)
  // Entering waits for the arena warm-up (shaders, textures) behind a short loading screen instead of a frozen frame.
  let loading = false;
  // The card goes once the GPU has caught up — frames smooth several in a row (2.5 s at most) — so the uploads and first
  // draws queued behind it never show as a hitch (it used to go after 4 frames: a 100–150 ms frame right after).
  let revealing = 0;
  function revealWhenSmooth() { const id = ++revealing; let smooth = 0, frames = 0, minD = Infinity, last = performance.now(); const t0 = last;
    const step = now => { if (id !== revealing) return; const d = now - last; last = now; frames++; if (frames > 1) minD = Math.min(minD, d); smooth = frames > 1 && d < Math.max(24, minD * 1.5) ? smooth + 1 : 0;
      if (!loading && frames >= 4 && (smooth >= 6 || now - t0 > 2500)) $('ar-load').hidden = true; else requestAnimationFrame(step); };
    requestAnimationFrame(step); }
  // While the files come in, the card says which one and how far (a CS2 map from the host over Wi-Fi takes a while).
  function showProgress() { const small = $('ar-load').querySelector('small'); let last = '';
    const tick = () => { if (!loading) { small.textContent = 'Loading…'; return; } const t = progressText(); if (t !== last) small.textContent = last = t; setTimeout(tick, 250); }; tick(); }
  function enter() { const r = ready(); if (r && !r.done) { if (!loading) { loading = true; performance.mark?.('arena:loading'); $('ar-load').hidden = false; showProgress(); r.catch(() => {}).finally(() => { loading = false; revealWhenSmooth(); }); } return; } enterNow(); }
  // CS2's team select on entering a Defuse match — your first join, every new match, rematch and map change: the M menu
  // opens by itself (you watch, unassigned, until you pick — arena-defuse.js unassigned). Not again for the same match
  // entered twice (the map file fetched again), nor when the warmup you already picked a side in turns into the match.
  // Practice and Deathmatch have no teams (no combat.d): never. Bots have no page. (gd-team-loadout.js teamPickDue)
  let teamPickSeen = null;
  const teamPickNow = A => { const r = teamPickDue(teamPickSeen, A, D(), myTeam()); teamPickSeen = r.seen; return r.due; };
  function enterNow() { performance.mark?.('arena:enter'); const A = g().arena; Promise.resolve(sendRaw({ type: 'slots', slots: mySlots })).catch(() => {});   /* (v53 GUNS8: your CS2 loadouts to the host — its starting pistol and what it sells you) */
    // The map's first frames (GPU uploads, first shadow pass) are drawn behind the loading card; play starts warm.
    $('ar-load').hidden = false; revealWhenSmooth(); campaignHud(false); spawnAt = g().combat?.spawnTo?.[me()]?.at ?? null; scene.show(A.map); entered = A.map + ':' + A.startedAt; enteredMap = A.map; enteredAt = A.startedAt; enteredHash = mapFileOf(A.map)?.hash ?? null; onEnter(); holster(); { const so = g().combat?.spawnTo?.[me()]; if (so) goSpawn(so); else goTo(spawnIndex()); } const own = arenaArsenalOf(g(), name()); equip(own.find(id => slotOf(id) === 'secondary') || own[0]); if (!D() && !g().arena.loadout?.[me()]?.primary) setTimeout(() => buy(true), 400); if (teamPickNow(A)) setTimeout(() => { if (inArena() && D() && !teamOpen) teamMenu(true); }, 400); notify('Global Defensive · ' + ARENA_MAPS[A.map].name + (D() ? ' · defuse · ' + (myTeam() === 'ct' ? 'you are Counter-Terrorist' : myTeam() === 't' ? 'you are Terrorist' : 'choose a team (M)') + ' · B buy (in spawn, first 35 s)' : ' · deathmatch · B buy menu') + ' · Tab scores'); }
  function leave() { killFx(false); tags?.hide(); radioIcons?.clear(); loPanel?.update(g(), '', loPresent, false); connSeen = false; connLost = 0; for (const id of ['ar-conn', 'ar-paused', 'ar-alive', 'ar-money', 'ar-banner', 'ar-rp', 'ar-prog', 'ar-lobby', 'ar-team', 'ar-look']) $(id).hidden = true; teamOpen = false; bombView(null); bombLights.dropped(null); /* (v53 DETAILS: the dropped bomb's blink parked) */ for (const m of groundMeshes.values()) { unskinObject(m); m.removeFromParent(); } groundMeshes.clear(); groundKey = -1; entered = null; campaignHud(true); scene.hide(); buy(false); scoreboard(false); $('ar-top').hidden = true; $('ar-feed').innerHTML = ''; $('ar-over').hidden = true; onLeave(); }
  // Buy menu (B opens and closes it, Escape closes it). Guns by category with an info card; equipment (armor, kit);
  // grenades; and, apart from the shop, the guns lying near you (free to pick up, E or click).
  const CATS2 = [['Pistols', w => w.kind === 'pistol'], ['SMGs', w => w.kind === 'smg'], ['Heavy', w => w.kind === 'shotgun' || w.kind === 'lmg'], ['Rifles', w => w.kind === 'rifle'], ['Snipers', w => w.kind === 'sniper']];
  // Damage the host would deal (weapons-data.js hitDamage), at `m` metres; armor: a full vest.
  const dmgAt = (w, m, armor = false) => hitDamage(w, 'chest', m * 6.06, w.pellets || 1, armor ? { kevlar: 100, helmet: true } : null).hp;
  const effRange = w => { const full = hitDamage(w, 'chest', 0, w.pellets || 1).hp; for (let m = 5; m <= 200; m += 5) if (hitDamage(w, 'chest', m * 6.06, w.pellets || 1).hp < full * .8) return 'up to ~' + m + ' m'; return 'the whole map'; };
  const MODE = { auto: 'Automatic', semi: 'Semi-automatic', pump: 'Pump-action', bolt: 'Bolt-action' };
  // The hovered gun in one line under the cards (as CS2 shows its stats): price, kill award, magazine, damage, armor, fire.
  // (b6 UI) A gun's stats for the hover box (CS2's description panel): price, kill award, magazine, damage, armor, fire, range.
  const shortParts = w => [`<i>$${w.price.toLocaleString('en-US')}</i>`, `Mag <i>${w.mag} / ${reserveFor(w, reserveModeOf(g()))}</i>`, `Kill <i>$${(w.reward ?? 300).toLocaleString('en-US')}</i>`, `Dmg <i>${dmgAt(w, 3)}${w.pellets ? '×' + w.pellets : ''}</i>`, `Pen <i>${Math.round(w.ap * 100)} %</i>`, `<i>${Math.round(60000 / w.rateMs)} rpm</i>`];   // (b8: the hover box's two short stat lines: it is CS2's fixed 110 u #ItemDesc)
  const infoParts = w => [`Price <i>$${w.price.toLocaleString('en-US')}</i>`, `Kill award <i>$${(w.reward ?? 300).toLocaleString('en-US')}</i>`, `Magazine <i>${w.mag} / ${reserveFor(w, reserveModeOf(g()))}</i>`, `Damage <i>${dmgAt(w, 3)}${w.pellets ? ' (all pellets)' : ''} · ${dmgAt(w, 3, true)} on armor</i>`, `Armor penetration <i>${Math.round(w.ap * 100)} %</i>`, `Fire <i>${MODE[w.mode]} · ${Math.round(60000 / w.rateMs)} rpm${w.zoom ? ' · scope' : ''}${w.suppressed ? ' · suppressed' : ''}</i>`, `Effective <i>${effRange(w)}</i>`];
  function nearby() { const at = where(); if (!at) return []; return (g().combat?.ground || []).filter(it => slotOf(it.item) && slotOf(it.item) !== 'bomb' && Math.hypot(it.x - at.x, it.z - at.z) <= PICK_R + 3).map(it => ({ it, d: Math.hypot(it.x - at.x, it.z - at.z) })).sort((a, b) => a.d - b.d); }
  // (b6 UI) Pick up: E sends the AIMED item with your view (use: 1 — the host's contract, arena-logic.js 'pickup': its aim
  // test and reach); the strip's click and the tools send the plain request (reach + line of sight). CS2 shows no toast.
  async function pickUp(it, aimed = false, menu = false) { const d = aimed ? lookDir() : null, v = d ? aim() || {} : null; const r = await send({ type: 'pickup', id: it.id, swap: true, ...(d ? { use: 1, dx: d.x, dy: d.y, dz: d.z, vx: v.vx, vy: v.vy, vz: v.vz } : {}), ...(menu ? { menu: 1 } : {}) }); if (r?.error) { if (buyOpen) bmFail(r.error); else notify(r.error); return false; } setAmmo?.(it.item, it.ammo); equip(it.item); return true; }
  // CS2's buy menu: five columns — Equipment · Pistols · Mid-Tier (SMGs, shotguns, machine guns: two cards a row) ·
  // Rifles · Grenades — a numbered card per item with its picture (CS2's own icons when the room has them: user-assets/
  // icons, models.icons — Valve's, never shipped; else dist/icons, rendered from the game's models), its name and price.
  // Items bought this round carry a sell-back badge (click it or right-click the card; Backspace undoes the last
  // purchase) while buy time lasts. Keys: 1–5 pick a column, then 1–9 buy in it; R rebuys, F full buy. In a Defuse match
  // B opens it only in buy time and in your spawn (as CS2), and it closes when buy time runs out.
  const ofKind = (...k) => WEAPONS.filter(w => k.includes(w.kind)).map(w => w.id);
  // (v53 GUNS8) CS2's loadout (weapons-data LOADOUT_KEYS, from items_game.txt): in a Defuse match on a side, Pistols
  // shows your 5 (s0 the starting pistol, s1–s4), Mid-Tier your m0–m4 and Rifles your r0–r4, in slot order, keys 1–5;
  // Equipment holds the Zeus x27 (flexible_loadout_slot equipment2). Each loadout card has a ⇄ badge: the info line then
  // lists the guns that slot may hold (CS2: picking one another slot holds swaps the two). mySlots { ct, t } is kept on
  // this computer (localStorage gd.loadoutSlots; an older { s0 } choice is read as the CT's) and sent to the host
  // ('slots') on every entry and change. Deathmatch, or no side: every gun, CS2's pistol order.
  const PISTOL_ORDER = ['pistol', 'usps', 'p2000', 'elite', 'p250', 'fiveseven', 'tec9', 'cz75', 'deagle', 'revolver'], byOrder = (ids, o) => [...ids].sort((a, b) => (o.indexOf(a) + 1 || 99) - (o.indexOf(b) + 1 || 99));
  let mySlots = loadSlots();   // (b8: gd-loadout-store.js — the main menu's Loadout screen edits it; every change reaches the host and an open buy menu at once)
  onSlots(s => { mySlots = s; if (inArena()) Promise.resolve(sendRaw({ type: 'slots', slots: s })).then(r => { if (r?.error) notify(r.error); }).catch(() => {}); if (buyOpen) buy(true); });
  let slotPick = null;   // the loadout slot whose choices the info line lists (null: the gun info)
  const loSide = team => team === 'ct' || team === 't' ? team : null;
  async function setSlot(k, team, id) { slotPick = null; const r = storeSetSlot(team, k, id, mySlots);   // (the store saves, tells onSlots above: the host and this menu)
    if (r.changed) notify('Loadout: ' + weaponById(id).name + (k === 's0' ? ' (your starting pistol from the next spawn)' : '')); else if (buyOpen) buy(true); }
  const slotName = k => k === 's0' ? 'starting pistol' : (k[0] === 's' ? 'pistol ' + (+k[1] + 1) : (k[0] === 'm' ? 'Mid-Tier ' : 'rifle ') + (+k[1] + 1));   // (the buy menu's card number)
  const loSlotOf = (id, team) => loSide(team) ? LOADOUT_KEYS.find(k => slotGun(k, team, mySlots) === id) || null : null;
  const loCol = (keys, team) => keys.map(k => slotGun(k, team, mySlots));
  const colsFor = (d, team) => d && loSide(team) ? [['Gear', ['kevlar', 'helmet', 'zeus', 'kit']], ['Pistols', loCol(['s0', ...LOADOUT_GROUPS.secondary], team)], ['Mid-Tier', loCol(LOADOUT_GROUPS.smg, team)], ['Rifles', loCol(LOADOUT_GROUPS.rifle, team)], ['Grenades', BUY_NADE_ORDER]] : COLS;   // (b6 UI: CS2's headers GEAR · PISTOLS · MID-TIER · RIFLES · GRENADES, its grenade0–4 order)
  const COLS = [['Gear', ['kevlar', 'helmet', 'zeus', 'kit']], ['Pistols', byOrder(ofKind('pistol'), PISTOL_ORDER)], ['Mid-Tier', ofKind('smg', 'shotgun', 'lmg')], ['Rifles', ofKind('rifle', 'sniper')], ['Grenades', BUY_NADE_ORDER]];   // (grenades in CS2's buy order: flash, smoke, HE, molotov / incendiary, decoy — gd-buymenu-view.js)
  // The info line for a slot being chosen: every gun it may hold (yours lit; one in another slot says so: it swaps).
  const slotInfo = (k, team) => `<b>Loadout · ${esc(slotName(k))}</b>${slotChoices(k, team).map(id => { const at = loSlotOf(id, team); return `<button class="lo${at === k ? ' on' : ''}" data-lo="${id}" title="${esc(at && at !== k ? 'In your ' + slotName(at) + ' now: the two swap' : weaponById(id).name)}">${esc(weaponById(id).name)}${at && at !== k ? ' ⇄' : ''}</button>`; }).join('')}<button class="lo" data-lo="">Cancel</button>`;
  let cs2Icons = null; userAssets().then(ua => { const I = ua.models?.icons; if (I && Object.keys(I).length) cs2Icons = Object.fromEntries(Object.entries(I).map(([id, v]) => [id, userAssetURL(ua, v.file)])); }).catch(() => {});
  const art = id => { const u = equipIcon(id, { side: myTeam() }) || (id !== 'helmet' ? cs2Icons?.[id] : null), own = !u && ownGearMask(id);   // (1.9.2 ITEM 17: CS2's equipment icon from either import — gd-equip-icons.js; then the room's older icon set)   // (b8: CS2's buy-menu icons first — kevlar / assaultsuit / taser —, then GD's own gear silhouettes and gun renders as washed masks)
    return u ? `<i class="ic" style="--m:url('${u}')"></i>` : own ? `<i class="ic" style="--m:${own.replace(/"/g, '&quot;')}"></i>` : HAS_PIC.has(id) ? `<i class="ic" style="--m:url('${ICON_DIR}w-${id}.png')"></i>` : pic(id); };
  loadCs2Ui(); onCs2Ui(() => { if (buyOpen) buy(true); }); loadEquipIcons(() => { if (buyOpen) buy(true); });
  if (typeof Image === 'function') setTimeout(() => { for (const id of HAS_PIC) { const i = new Image(); i.decoding = 'async'; i.src = `${ICON_DIR}w-${id}.png`; } }, 4000);   // (the gun pictures the buy menu masks: in the cache before the first B — a mask paints nothing until its image has loaded)   // (v53 GUNS8: a gun the room's buy icons lack — the eight added — takes its CS2 equipment icon from the kill-feed import: the same panorama/images/icons/equipment file)
  let col = -1;
  const refundable = () => { const d = D(); return d ? (d.bought?.[me()] || []) : []; };
  async function refund(item) { const r = await send({ type: 'refund', ...(item ? { item } : {}) }); if (r?.error) bmFail(r.error); else { if (buyOpen) gdPlay('ui.buy'); else notify(typeof r === 'string' ? r : r?.message || 'Refunded'); const l = g().arena.loadout?.[me()] || {}; if (item && weaponById(item)?.mag) equip(l.primary || l.secondary || 'knife'); } if (buyOpen) buy(true); }
  // Quick buys: Rebuy (what you bought in the last round you bought anything, sells taken back) and Full buy (Kevlar +
  // Helmet, your side's rifle, a kit on CT, smoke and flash). Each item goes through the normal buy actions one by one,
  // so the host checks money, buy time and the buy zone exactly as for a click; owned or unaffordable items are skipped.
  // A round is known by when it started (a restarted round or a new match starts again at round 1).
  let buyLog = { at: -1, len: -1, items: [] }, prevBuy = [], quickBusy = false;
  function trackBuys() { const d = D(), at = d?.round?.at; if (!d || at === undefined) return; const b = d.bought?.[me()] || [];
    if (at !== buyLog.at) { if (buyLog.items.length) prevBuy = buyLog.items; buyLog = { at, len: -1, items: [] }; }
    if (b.length !== buyLog.len) { buyLog.len = b.length; buyLog.items = b.map(x => x.item); } }
  const RIFLES = ['m4s', 'm4', 'ak'], fullBuy = () => { const t = myTeam() === 'ct' ? 'ct' : 't', lo = LOADOUT_KEYS.map(k => slotGun(k, t, mySlots)), r1 = slotGun('r1', t, mySlots), rifle = RIFLES.includes(r1) ? r1 : RIFLES.find(x => lo.includes(x)) || r1;   // (v53 GUNS8: your loadout's M4 / AK — slot r1's, else whichever your loadout holds)
    return t === 'ct' ? ['helmet', rifle, 'kit', 'smoke', 'flash'] : ['helmet', rifle, 'smoke', 'flash']; };
  // Already have it? Grenades: as many as the list asked for so far (rebuying a smoke you kept buys nothing).
  function owns(id, want) { const l = g().arena.loadout?.[me()] || {}, arm = g().combat?.armor?.[me()] || {}, d = D();
    return id === 'kit' ? !!d?.kits?.[me()] : id === 'kevlar' ? arm.kevlar >= 100 : id === 'helmet' ? arm.kevlar >= 100 && !!arm.helmet : isNade(id) ? (l.nades || []).filter(x => x === id).length >= want : l.primary === id || l.secondary === id; }
  // A fire grenade bought on the other side (rebuy after the halves swap): your side's own one instead.
  const sideNade = id => (id === 'molotov' || id === 'incendiary') && (myTeam() === 't' || myTeam() === 'ct') ? (myTeam() === 't' ? 'molotov' : 'incendiary') : id;
  async function quickBuy(list, label) { if (quickBusy || !D()) return; if (!list.length) { if (buyOpen) bmFail('Nothing to rebuy yet'); else notify('Nothing to rebuy yet'); return; } quickBusy = true; const got = [], miss = []; list = list.map(sideNade);
    const want = {}; try { for (const id of list) { want[id] = (want[id] || 0) + 1; if (owns(id, want[id])) continue; const w = weaponById(id), at = where();
        const r = await send(id === 'zeus' ? { type: 'buy-zeus' } : isNade(id) ? { type: 'buy-nade', kind: id } : id === 'kevlar' || id === 'helmet' ? { type: 'buy-armor', kind: id } : id === 'kit' ? { type: 'buy-kit' } : w?.kind === 'pistol' ? { type: 'loadout', secondary: id, x: at?.x, y: at?.y, z: at?.z } : { type: 'loadout', primary: id, x: at?.x, y: at?.y, z: at?.z });
        if (r?.error) { miss.push(r.error); if (/buy time|spawn/i.test(r.error)) break; continue; } got.push(id); if (w?.mag) { setAmmo?.(id, null); equip(id); } } }
    finally { quickBusy = false; } if (got.length) gdPlay('ui.buy'); else if (miss.length && buyOpen) { bmFail(miss[miss.length - 1]); if (buyOpen) buy(true); return; }
    notify(label + ': ' + (got.length ? got.map(id => weaponById(id)?.name || { kevlar: 'Kevlar', helmet: 'Kevlar + Helmet', kit: 'Defuse Kit' }[id] || id).join(', ') : 'nothing bought') + (miss.length ? ' · ' + miss[miss.length - 1] : '')); if (buyOpen) buy(true); }
  addEventListener('keydown', e => { if (!buyOpen || e.repeat || ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target?.tagName)) return;
    if (e.code === 'Escape' && (col >= 0 || slotPick)) { e.preventDefault(); e.stopImmediatePropagation(); col = -1; slotPick = null; gdPlay('ui.menu'); buy(true); return; }   // (b6 UI, CS2: Back leaves the column first; the next Esc closes the menu — lab.js)
    if (e.code === 'Backspace') { e.preventDefault(); e.stopImmediatePropagation(); refund(); return; }
    if (['KeyR', 'KeyF', 'F3', 'F4'].includes(e.code) && D()) { e.preventDefault(); e.stopImmediatePropagation(); if (e.code === 'KeyR' || e.code === 'F4') quickBuy(prevBuy, 'Rebuy'); else quickBuy(fullBuy(), 'Full buy'); return; }   // (CS2: F4 rebuys, F3 auto-buys)
    if (e.code === 'Digit0') { e.preventDefault(); e.stopImmediatePropagation(); if (col >= 0) { col = -1; gdPlay('ui.menu'); buy(true); } return; }   // 0: back out of a column (never the slot-10 grenade behind the menu)
    const n = /^Digit([1-9])$/.exec(e.code)?.[1]; if (!n) return; e.preventDefault(); e.stopImmediatePropagation();
    if (col < 0) { if (+n <= COLS.length) { col = +n - 1; gdPlay('ui.menu'); buy(true); } return; }   // (CS2: 1–5 pick a column — it brightens, the others dim)
    const cards = [...$('ar-buy').querySelectorAll(`.col[data-col="${col}"] [data-pick]`)], c = cards[+n - 1]; col = -1; if (c) { c.click(); if (c.dataset.no) buy(true); } else buy(true); }, true);
  // Why you can't buy now (Defuse), or null: buy time over, or out of your spawn.
  const buyBlock = () => { const d = D(), r = d?.round; return !d ? null : !r || r.phase === 'over' || (r.phase !== 'freeze' && hostNow() > r.buyUntil) ? 'The buy time has expired' : !inBuyZone() ? 'You can only buy in your spawn' : null; };
  // (b6 UI) CS2's buy menu (gd-buymenu-view.js draws it; this builds the model and does the buying). Built once per page
  // (renderBuyMenu), then only .bm-body / .bm-nav are rewritten on a change, the info bar's rolling digits are written
  // in place (syncInfo), and the Dropped Weapons strip (.bm-ground) is redrawn by the 160 ms tick only when its
  // signature changes (groundStrip). One delegated listener set on the root — nothing re-bound per redraw.
  let buyTick = 0, bmBought = '', bmBoughtAt = 0, bmHover = null, bmBuilt = false;
  const bmRoot = () => $('ar-buy').firstElementChild;
  const bmClock = ms => { const t = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); };   // (CS2's CountdownTimer: m:ss)
  const bmMoney = () => { const d = D(); return d ? (d.money?.[me()] ?? (d.rules?.start ?? 800)) : 0; };
  const bmPrice = id => id === 'kevlar' ? ARMOR.kevlar.price : id === 'helmet' ? ((g().combat?.armor?.[me()]?.kevlar || 0) >= 100 ? ARMOR.helmet.upgrade : ARMOR.helmet.price) : (PRICE[id] ?? weaponById(id)?.price ?? 0);
  // A refusal inside the menu: CS2's failure banner and its sound (outside it: the toast, as before).
  function bmFail(msg, id) { const t = cs2BuyError(msg, { price: id ? bmPrice(id) : 0, money: bmMoney(), buyS: DEFUSE.buyMs / 1000 }); if (!buyOpen) { notify(t); return; } flashBanner(bmRoot().querySelector('.bm-fail'), t); gdPlay('ui.buy.fail'); }
  const GEAR_NAME = { kevlar: 'Kevlar Vest', helmet: 'Kevlar + Helmet', kit: 'Defuse Kit', zeus: 'Zeus x27' };
  const itemName = id => cs2Name(id) || GEAR_NAME[id] || (id === 'c4' ? 'C4 Explosive' : weaponById(id)?.name || NADES[id]?.name || id);
  // Teammate pips (CS2 #TeammateInventory): per item, the living team mates who carry it (state this page already has).
  const pipCount = new Map();
  function countPips() { pipCount.clear(); const d = D(), t = myTeam(), C = g().combat, A = g().arena; if (!d || !loSide(t)) return; const add = id => pipCount.set(id, (pipCount.get(id) || 0) + 1);
    for (const k in d.teams) { if (d.teams[k] !== t || k === me() || (C?.down?.[k]?.until || 0) > hostNow()) continue; const l = A.loadout?.[k] || {}; if (l.primary) add(l.primary); if (l.secondary) add(l.secondary);
      if (l.nades) for (const n of new Set(l.nades)) add(n); if (l.zeus) add('zeus'); const a = C?.armor?.[k]; if (a?.kevlar > 0) add(a.helmet ? 'helmet' : 'kevlar'); if (d.kits?.[k]) add('kit'); } }
  function bmModel() {
    const d = D(), team = myTeam(), l = { secondary: d && loSide(team) ? defaultPistol(team, mySlots) : undefined, ...(g().arena.loadout?.[me()] || {}) }, CL = colsFor(d, team), money = bmMoney(), r = d?.round, buyErr = buyBlock(), arm = g().combat?.armor?.[me()] || { kevlar: 0, helmet: false };
    const sells = buyErr ? [] : refundable(), sellOf = id => sells.findLast(b => b.item === id); countPips();
    const mineToo = id => id === 'kit' ? !!d && team === 'ct' : (!d || !team || !weaponById(id)?.team || weaponById(id).team === team);
    const tile = (id, k) => { let name = itemName(id), owned = false, full = false, refusal = '', tip = '', cv = 0, cvKind = '', swap = '', swapTip = ''; const price = bmPrice(id);
      if (id === 'kevlar' || id === 'helmet') { full = id === 'kevlar' ? arm.kevlar >= 100 : arm.kevlar >= 100 && !!arm.helmet; if (arm.kevlar > 0) { cv = Math.round(arm.kevlar); cvKind = id; } }
      else if (id === 'kit') owned = !!d?.kits?.[me()];
      else if (id === 'zeus') { owned = !!l.zeus; tip = weaponById('zeus').desc; }
      else if (isNade(id)) { const n = (l.nades || []).filter(x => x === id).length, G = weaponById(id), kl = labelOf('arena', NADE_ACT[id]); owned = n > 0; refusal = (d ? nadeSideRefusal(id, team) : '') || nadeRefusal(l.nades, id); tip = G.desc + ' · slot ' + G.slot + (kl === 'unbound' ? ' (no key: Settings → Controls)' : ' · key ' + kl); }
      else { owned = l.primary === id || l.secondary === id; const sk = d ? loSlotOf(id, team) : null; if (sk && buySwapEnabled() && slotChoices(sk, team).length > 1) { swap = sk; swapTip = 'Loadout: choose the gun in your ' + slotName(sk); } }
      const st = tileState(id, { price, money, owned, full, refusal, block: buyErr, free: !d, buyS: DEFUSE.buyMs / 1000 }), s = sellOf(id);
      return { id, k, name, price, state: st.state, own: st.own, reason: st.reason, tip, cv, cvKind, art: art(id), sell: s ? s.price : 0, swap, swapOn: swap && slotPick === swap, swapTip, pips: pipCount.get(id) || 0, bought: bmBought === id && performance.now() - bmBoughtAt < 500 }; };
    const cols = CL.map(([title, ids]) => [title, ids.filter(mineToo).map((id, j) => tile(id, j + 1))]), wideCols = cols.map(([title, t]) => title !== 'Grenades' && t.length > 5);
    const warm = r && r.buyUntil - hostNow() > 36e5, info = { free: !d, money: d ? '$' + Math.round(money) : ''   /* (CS2 buymenu_money "${d:r:money}": raw digits, no separator) */, label: d ? (warm ? 'Warmup' : BUY_STRINGS.timer) : 'Deathmatch · everything is free', time: d && !warm && r ? bmClock(r.buyUntil - hostNow()) : '', wide: !d || warm, min: d && !warm ? nextRoundMin(d, me(), team) : null };
    const nav = { d: !!d, rebuyOff: !!buyErr || !prevBuy.length, rebuyTip: prevBuy.map(itemName).join(', ') || 'Nothing bought in an earlier round yet', autoOff: !!buyErr, autoTip: fullBuy().map(itemName).join(', '), refundOff: !sells.length };
    return { d: !!d, cols, col, wideCols, info, nav };
  }
  // The hover box (CS2 #ItemDesc): CS2's words for gear and the decoy, GD's for the rest; a gun's stats in 2–3 lines;
  // while a loadout slot is being chosen, its choices (taller). Over a Dropped Weapons pill: what lies there (groundDesc).
  function bmDesc(id) { const el = bmRoot()?.querySelector('.bm-desc'); if (!el) return; const team = myTeam();
    if (slotPick && D() && loSide(team)) { el.innerHTML = slotInfo(slotPick, team); el.classList.add('on', 'tall'); return; } el.classList.remove('tall');
    if (!id) { el.classList.remove('on'); return; } const w = weaponById(id);
    const cd = cs2Desc(id); el.innerHTML = cd ? descHTML(itemName(id), [cd]) : w?.mag ? descHTML(w.name, statLines(shortParts(w))) : descHTML(itemName(id), [GEAR_DESC[id] || w?.desc || '']); el.classList.add('on'); }   // (b8: CS2's own description when imported, as its #ItemDesc; else GD's stat lines)
  async function bmBuy(id) { const pistol = weaponById(id)?.kind === 'pistol', at = where();
    const r = await send(id === 'zeus' ? { type: 'buy-zeus' } : id === 'kit' ? { type: 'buy-kit' } : isNade(id) ? { type: 'buy-nade', kind: id } : id === 'kevlar' || id === 'helmet' ? { type: 'buy-armor', kind: id } : pistol ? { type: 'loadout', secondary: id, x: at?.x, y: at?.y, z: at?.z } : { type: 'loadout', primary: id, x: at?.x, y: at?.y, z: at?.z });
    if (r?.error) { bmFail(r.error, id); if (buyOpen) buy(true); return; } gdPlay('ui.buy'); bmBought = id; bmBoughtAt = performance.now(); if (weaponById(id)?.mag) { setAmmo?.(id, null); equip(id); } if (buyOpen) buy(true); }
  // Refund All (CS2 sellbackall): the existing one-item refund, repeated — LAN-safe with any host; stops at the first refusal.
  async function refundAll() { const n = refundable().length + 1; for (let i = 0; i < n && refundable().length; i++) { const r = await send({ type: 'refund' }); if (r?.error) { bmFail(r.error); break; } if (i === 0) gdPlay('ui.buy'); }
    const l = g().arena.loadout?.[me()] || {}; equip(l.primary || l.secondary || 'knife'); if (buyOpen) buy(true); }
  function bmWire(root) {
    root.addEventListener('click', e => { const t = e.target.closest?.('button'); if (!t || !root.contains(t)) return; e.stopPropagation(); t.blur?.();
      if (t.dataset.sell) { refund(t.dataset.sell); return; }
      if (t.dataset.swap) { slotPick = slotPick === t.dataset.swap ? null : t.dataset.swap; buy(true); bmDesc(null); return; }
      if (t.dataset.lo !== undefined) { const id = t.dataset.lo, k = slotPick; if (!id || !k) { slotPick = null; buy(true); bmDesc(null); return; } setSlot(k, myTeam(), id); return; }
      if (t.dataset.pick) { const id = t.dataset.pick; if (t.dataset.no) { bmFail(t.title.split(' · ')[0] || BUY_STRINGS.cantBuy, id); return; } bmBuy(id); return; }
      if (t.dataset.gw) { groundClick(t.dataset.gw); return; }
      const a = t.dataset.act; if (a === 'rebuy') quickBuy(prevBuy, 'Rebuy'); else if (a === 'full') quickBuy(fullBuy(), 'Full buy'); else if (a === 'refund-all') refundAll(); else if (a === 'close') buy(false); });
    root.addEventListener('contextmenu', e => { const c = e.target.closest?.('.card'); if (!c) return; e.preventDefault(); const s = c.querySelector('[data-sell]'); if (s) refund(s.dataset.sell); });   // (right-click refund: a GD extra)
    root.addEventListener('mouseover', e => { const p = e.target.closest?.('[data-pick]'); const k = p ? p.dataset.pick : null; if (k === bmHover) return; bmHover = k; bmDesc(k); });   // (b8: a Dropped Weapons pill has no description box in CS2 — its title says what lies there)
    root.addEventListener('mouseleave', () => { bmHover = null; bmDesc(null); }); }
  function buy(open = !buyOpen) {
    if (open && !buyOpen && inArena() && buyBlock()) { notify(cs2BuyError(buyBlock(), { buyS: DEFUSE.buyMs / 1000 })); return; }   // (CS2: B does nothing after buy time / outside the buy zone)
    const was = buyOpen; buyOpen = !!open && inArena(); $('ar-buy').hidden = !buyOpen; document.body.classList.toggle('buy-open', buyOpen);   /* (b8: the HUD money and weapon list over the menu, as CS2's) */ if (was !== buyOpen) teamLoadout();   /* (the team equipment panel follows the buy menu at once) */
    if (!buyOpen) { if (was && col >= 0) gdPlay('ui.menu'); col = -1; slotPick = null; bmHover = null; bmDesc(null); /* (b11 integrate: the redraw now keeps the box's node — a closed menu must not reopen with the last hover's box) */ clearInterval(buyTick); buyTick = 0; $('ar-buy').classList.remove('catsel'); if (was) onBuyClose(); return; } document.exitPointerLock?.();
    // Open: the clock counts down; when buy time runs out (or you walk out of your spawn) the menu closes.
    if (!buyTick) buyTick = setInterval(() => { if (!buyOpen) return; if (buyBlock()) { const why = buyBlock(); buy(false); notify(cs2BuyError(why, { buyS: DEFUSE.buyMs / 1000 })); return; } if (bmSig() !== bmLast) { buy(true); return; } const d = D(), r = d?.round; if (d && r && r.buyUntil - hostNow() <= 36e5) { bmInfo.time = bmClock(r.buyUntil - hostNow()); syncInfo(bmRoot(), bmInfo); } }, 250);   // (warmup: no buy clock — its rounds' buy end is "never", 4e15)
    if (!was) { gPrev.clear(); gGone.clear(); }   // (no ghosts of what went while the menu was shut)
    setUndoIcon(cs2UiIcon('undo')); const M = bmModel(), root = bmRoot(), R = $('ar-buy'); bmInfo = M.info; bmLast = bmSig();
    if (!bmBuilt || !root.querySelector('.bm-body')) { root.className = 'bm-root'; root.innerHTML = renderBuyMenu(M); if (!bmBuilt) bmWire(root); bmBuilt = true; gStrip = ''; }
    else { morphInto(root.querySelector('.bm-body'), renderColumns(M)); morphInto(root.querySelector('.bm-nav'), renderNav(M.nav)); }   // (b11 buy: in place — a tile going grey / back as the money changes keeps its nodes, so CS2's price transition plays)
    syncInfo(root, M.info); R.classList.toggle('catsel', col >= 0); R.classList.toggle('dots', !!(bmDots || cs2Dots())); if (bmDots) R.style.setProperty('--bm-dots', `url('${bmDots}')`); R.style.setProperty('--bm-wash', hudColorOf(loadHudPrefs(), myTeam() === 'ct' ? 'ct' : 't'));   /* (b8: CS2's hud-colorize-wash — cl_hud_color, Team Color by default) */
    R.classList.toggle('spec', !canPickNow()); if (slotPick) bmDesc(null); else if (bmHover && !bmHover.startsWith('g:')) bmDesc(bmHover);
    groundStrip(!was); if (!was) bmAgent();
  }
  // What the menu shows from the room (your money, gear, refunds; your team mates' gear for the pips): checked 4× a second
  // while it is open, so a team mate's buy or a host refund redraws it (the old menu redrew only on your own actions).
  let bmLast = '';
  // (b8) The agent at the menu's left (CS2 #id-buymenu-agent): your side's portrait, rendered once (gd-team-art.js) — Medium and up only.
  function bmAgent() { const img = bmRoot()?.querySelector('.bm-agent'), s = myTeam(); if (!img) return; if (gdPresetNow().base === 'Low' || (s !== 't' && s !== 'ct')) { img.hidden = true; return; }
    sidePortrait(s).then(u => { if (u && buyOpen && myTeam() === s) { img.src = u; img.hidden = false; } else if (!u) img.hidden = true; }).catch(() => { img.hidden = true; }); }
  function bmSig() { const d = D(), A = g().arena, C = g().combat, t = myTeam(), now = hostNow(); let s = bmMoney() + '|' + (d?.bought?.[me()]?.length || 0) + '|' + col + '|' + (slotPick || '');
    const one = k => { const l = A.loadout?.[k] || NO_LOAD, a = C?.armor?.[k]; s += ';' + k + ':' + (l.primary || '') + ',' + (l.secondary ?? '-') + ',' + (l.nades ? l.nades.join('.') : '') + ',' + (l.zeus ? 1 : 0) + ',' + ((a?.kevlar | 0) > 0 ? (a.kevlar | 0) + (a.helmet ? 'h' : '') : '') + (d?.kits?.[k] ? 'k' : '') + ((C?.down?.[k]?.until || 0) > now ? 'x' : ''); };
    one(me()); if (d && loSide(t)) for (const k in d.teams) if (d.teams[k] === t && k !== me()) one(k); return s; }
  let bmInfo = {}, bmDots = null; if (typeof fetch === 'function' && typeof location !== 'undefined' && /^https?:$/.test(location.protocol)) fetch('/user-assets/icons/hud/hud.json').then(r => r.ok ? r.json() : null).then(m => { const f = m?.icons?.kill_dots; if (f) bmDots = `/user-assets/icons/hud/${encodeURIComponent(f)}?h=${encodeURIComponent(m.hash || '')}`; }).catch(() => {});   // (CS2's dot pattern at 1 %, only when tools/import-cs2-hud.mjs imported it — the kill emblem's same file)
  // ── The Dropped Weapons strip (CS2 buymenu__ground-weapons; gd-ground-strip.js) ──
  let gStrip = '', gRes = null; const gPrev = new Map(), gGone = new Map(), gMarks = new Map();
  const itemTitle = (id, s) => id === 'c4' ? 'C4 Explosive' : skinTitle(itemName(id), s);
  const canPickNow = () => !isDownNow(name()) && !D()?.ctl?.[me()] && !watchedNow();   // (spectating / controlling a bot: the strip shows, clicks do nothing — the host would refuse them)
  function groundStrip(force) { if (!buyOpen) return; const root = bmRoot(), el = root?.querySelector('.bm-ground'); if (!el) return;
    const at = where(), d = D(), side = myTeam(), A = g().arena, mp = ARENA_MAPS[A.map], zone = d && loSide(side) && mp;
    const res = groundLanes(g().combat?.ground, { me: at, side: d ? side : 't', hostNow: hostNow(), reach: PICK_R + 3, inZone: zone ? (x, z) => buyZoneAt(mp, side, x - ARENA.cx, z - ARENA.cz, DEFUSE.buyRadius) : null, skinOf: it => groundSkin(A, it), lookKey: skinLookKey, nameOf: (id, s) => shortTitle(itemTitle(id, s)), titleOf: itemTitle });
    trackGone(res, gPrev, gGone, performance.now()); gRes = res; const sig = stripSignature(res, gGone); if (!force && sig === gStrip) return; gStrip = sig;
    el.innerHTML = renderGroundStrip(res, gGone, { art, tip: g => groundLines(g).map(l => typeof l === 'string' ? l : l.text).join('\n') }); $('ar-buy').classList.toggle('show-ground', res.count + gGone.size > 0);
    if (bmHover?.startsWith('g:')) groundDesc(bmHover.slice(2)); }
  const groupOf = k => { if (!gRes) return null; for (const L of gRes.lanes) for (const x of L) if (x.key === k) return x; return null; };
  const groundReach = gr => { const at = where(); return !!(gr && at && canPickNow() && Math.hypot(gr.nearest.x - at.x, gr.nearest.z - at.z) <= PICK_R + 3 && Math.abs((gr.nearest.y || 0) - feet()) <= 4); };   // (the host accepts PICK_R + 4 with a clear line: arena-logic.js reachable)
  function groundLines(gr) { const at = where(), it = gr.nearest, d = at ? Math.hypot(it.x - at.x, it.z - at.z) / 6.06 : 0, nm = by => g().combat?.names?.[key(by)] || by;
    const dr = gr.droppers.slice(0, 3).map(x => nm(x.by) + (x.team === 't' ? ' (T)' : x.team === 'ct' ? ' (CT)' : '')).join(', ') + (gr.droppers.length > 3 ? ' +' + (gr.droppers.length - 3) : '');
    return [(gr.count > 1 ? gr.count + 'x ' : '') + gr.title, [it.ammo ? it.ammo[0] + ' / ' + it.ammo[1] : '', Math.max(1, Math.round(d)) + ' m away'].filter(Boolean).join(' · '), dr ? 'Dropped by ' + dr : '', { cls: 'hint', text: groundReach(gr) || groundMenuReach(gr) ? 'Click to pick up' : 'Walk over it to pick up · click to mark it' }].filter(Boolean); }
  function groundDesc(k) { const el = bmRoot()?.querySelector('.bm-desc'), gr = groupOf(k); if (!el || slotPick) return; if (!gr) { el.classList.remove('on'); return; } const L = groundLines(gr);
    el.innerHTML = descHTML(L[0], L.slice(1).map(l => typeof l === 'string' ? l : { cls: l.cls, html: esc(l.text) })); el.classList.add('on'); }
  // A pill clicked (b11 buy): taken and equipped — in reach, or (Defuse, while you may buy) anywhere in your spawn's buy zone,
  // the host's 'pickup' with menu: 1 (arena-logic.js menuReach); it turns .gone through the tick. Else → marked in the world 2 s.
  const groundMenuReach = gr => { const d = D(), side = myTeam(), mp = ARENA_MAPS[g().arena.map]; return !!(gr && d && loSide(side) && mp && !buyBlock() && buyZoneAt(mp, side, gr.nearest.x - ARENA.cx, gr.nearest.z - ARENA.cz, DEFUSE.buyRadius)); };
  function groundClick(k) { const gr = groupOf(k); if (!gr || !canPickNow()) return; if (groundReach(gr) || groundMenuReach(gr)) { pickUp(gr.nearest, false, true).then(ok => { if (ok) { gdPlay('ui.buy'); if (buyOpen) buy(true); } }); return; } gMarks.set(gr.nearest.id, performance.now()); gdPlay('ui.menu'); }
  // The mark: the ground model pulses 1 → 1.15 → 1, twice, over 2 s (client-only; nothing is sent).
  function markPulse() { if (!gMarks.size) return; const now = performance.now(); for (const [id, t0] of gMarks) { const m = groundMeshes.get(id), t = (now - t0) / 1000; if (!m) { gMarks.delete(id); continue; } if (m.userData.bmS === undefined) m.userData.bmS = m.scale.x;
      if (t >= 2) { m.scale.setScalar(m.userData.bmS); delete m.userData.bmS; gMarks.delete(id); continue; } const s = Math.sin(Math.PI * t); m.scale.setScalar(m.userData.bmS * (1 + .15 * s * s)); } }
  const useKey = () => { const k = labelOf('arena', 'a-use'); return !k || k === 'unbound' ? 'E' : k; };
  // mm:ss of a time left (ms), as CS2 shows it.
  const clock = ms => { const t = Math.max(0, Math.ceil(ms / 1000)); return String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0'); };
  // In your team's spawn (Defuse buy zone)?
  function inBuyZone() { const d = D(), at = where(); if (!d || !at) return true; return buyZoneAt(ARENA_MAPS[g().arena.map], myTeam(), at.x - ARENA.cx, at.z - ARENA.cz, DEFUSE.buyRadius); }
  // Scoreboard (hold Tab): deathmatch = one table; Defuse = two team columns (attackers / defenders) with each
  // team's score. Name, ping, K / D / A, money (your team only), dead / alive, bomb and kit. You are highlighted.
  // Display only (no buttons): it never covers controls once Tab is released. Host settings live in the M menu.
  const ping = n => { const p = (lan.players || []).find(x => key(x.name) === key(n)); return p?.bot || /^BOT /.test(n) ? 'BOT' : p?.pose?.ping != null ? p.pose.ping + ' ms' : p ? '—' : 'left'; };
  // (1.9.2 ITEM 17) CS2's status column, the row's first cell: dead (icons/ui/elimination), carrying the bomb (icons/ui/bomb_c4 —
  // your own team only, as before), holding a kit (icons/equipment/defuser); one picture, in that order (gd-equip-icons.js).
  // Without a CS2 import: GD's own marks. It replaces the ☠ / 💣 / 🔧 marks that sat after the name.
  const ST_TIP = { dead: 'dead', bomb: 'bomb', kit: 'defuse kit' }, ST_OWN = { dead: '☠', bomb: '💣', kit: '🔧' };
  const stCell = n => { const d = D(), k = key(n), st = boardStatus({ dead: isDownNow(n), bomb: !!d && d.bomb?.carrier === k && myTeam() === d.teams?.[k], kit: !!d?.kits?.[k] }); if (!st) return ''; const u = statusIcon(st);
    return u ? `<img src="${u}" alt="" title="${ST_TIP[st]}" draggable="false">` : `<small title="${ST_TIP[st]}">${ST_OWN[st]}</small>`; };
  const row = (n, team, d) => { const C = g().combat || {}, k = key(n), dead = isDownNow(n);
    return `<tr class="${dead ? 'dead' : ''}${k === me() ? ' me' : ''}"><td class="gb-st">${stCell(n)}</td><td>${/^BOT /.test(n) ? '<small>🤖</small> ' : ''}${esc(n)}<span class="vc" data-vcname="${esc(n)}" title="speaking">🔊</span>${voice?.()?.isMuted?.(n) ? ' <small title="muted">🔇</small>' : ''}</td><td class="n">${ping(n)}</td><td class="n">${C.kills?.[k] || 0}</td><td class="n">${C.deaths?.[k] || 0}</td><td class="n">${C.assists?.[k] || 0}</td>${d ? `<td class="n">${mine ? '$' + (d.money?.[k] ?? 800).toLocaleString('en-US') : ''}</td>` : ''}</tr>`; };
  const head = d => `<tr><th class="gb-st"></th><th>PLAYER</th><th class="n">PING</th><th class="n">K</th><th class="n">D</th><th class="n">A</th>${d ? '<th class="n">$</th>' : ''}</tr>`;
  function scoreboard(open) {
    boardOpen = !!open && inArena(); $('ar-board').hidden = !boardOpen; if (!boardOpen) return;
    const C = g().combat || {}, A = g().arena, d = D(), all = names(), sortK = (a, b) => (C.kills?.[key(b)] || 0) - (C.kills?.[key(a)] || 0) || (C.deaths?.[key(a)] || 0) - (C.deaths?.[key(b)] || 0);
    const inv = invite?.(), joinLine = inv ? `<div class="join">Friends join: ${inv.addrs.map(esc).join(' or ') || 'this computer\u2019s address'} · passcode <b>${esc(inv.code)}</b>${inv.voice?.length ? ` · browser with team voice: ${inv.voice.map(esc).join(' or ')}` : ''}</div>` : '';
    const top = `<div class="top"><b>${d ? 'DEFUSE' : 'DEATHMATCH'} · ${esc(ARENA_MAPS[A.map].name)}</b><small>${d ? (d.round?.phase === 'warmup' ? 'Warmup' : 'Round ' + d.n + ' · first to ' + (d.rules || DEFAULT_RULES).win + (d.rules?.ot === 'mr3' && d.n > 2 * ((d.rules.win) - 1) ? ' · overtime' : '')) : all.length + ' players · most kills in 10:00'}${A.lobby && !A.lobby.started ? ' · lobby' : ''}</small></div>`;
    if (!d) { boardWrite(top + `<table>${head(null)}${all.sort(sortK).map(n => row(n, null, null)).join('')}</table>` + joinLine); return; }
    const spec = all.filter(n => d.teams[key(n)] === 'spec');
    // CS2's board: CT on top, T below, K / A / D, MVP stars, HS%, damage (the host's match stats), the rounds so far on top.
    const extra = n => { const k = key(n); return `<span class="vc" data-vcname="${esc(n)}" title="speaking">🔊</span>${voice?.()?.isMuted?.(n) ? ' <small title="muted">🔇</small>' : ''}${d.ctl?.[k] ? ` <small class="ctl">(${esc(d.ctl[k].n)})</small>` : ''}${ctlKeyOf(d, k) ? ` <small class="ctl" title="controlled by ${esc(C.names?.[ctlKeyOf(d, k)] || ctlKeyOf(d, k))}">🎮</small>` : ''}`; };   // (bot takeover: '<player> (BOT <name>)', and the bot's row marked)
    boardWrite(gdBoardHTML({ d, C, ms: msNow(), list: all, viewerTeam: myTeam(), me: me(), isDown: isDownNow, top, nameExtra: extra, ping: n => (lan.players || []).find(x => key(x.name) === key(n))?.pose?.ping ?? null /* v53 HUD: CS2's ping cell (gd-round-panel.js) */, status: stCell }) + `${spec.length ? `<div class="spec">Spectating: ${spec.map(esc).join(', ')}</div>` : ''}` + joinLine);
  }
  // The board is written only when what it shows changed (GDUI-10: rebuilt 5× a second while Tab was held, its speaking
  // marks were made again faded out and blinked while someone talked); after a rewrite the marks are set at once, and
  // every frame only their 'on' changes (the list and names kept from the rewrite: nothing looked up per frame).
  let boardHTML = '', vcEls = [], vcNames = [];
  function boardWrite(html) { if (html === boardHTML) return; boardHTML = html; const el = $('ar-board').firstElementChild; el.innerHTML = html; vcEls = [...el.querySelectorAll('.vc')]; vcNames = vcEls.map(e => e.dataset.vcname); vcSync(); }
  function vcSync() { const v = voice?.(); if (!v) return; for (let i = 0; i < vcEls.length; i++) { const on = !!v.speaking(vcNames[i]), e = vcEls[i]; if (e.classList.contains('on') !== on) e.classList.toggle('on', on); } }
  // M: team menu (Terrorists / Counter-Terrorists / Spectator) and, for the host, match settings: map, bots, difficulty.
  // In the lobby: ready, and the host's Start now. Opens with M, closes with M or Escape.
  let teamOpen = false, teamTab = 'team';   // (its tabs: team, knife & skins, host)
  // LOADOUT & SKINS (PLAN §6, skins.js): a skin on every gun and one on your knife (whichever you carry). Left: the
  // categories and their weapons (✓ skinned, a swatch of its finish); centre: the finishes — CS2's own, imported on the
  // host's computer and served to everyone (its econ icon from that install), or the built-in ones (a swatch painted
  // as the shader paints) — with a search, a rarity filter and pages of 12; right: the chosen finish, its title, wear
  // (in the finish's range), seed, StatTrak™, a name tag, stickers (guns), Equip / Clear / Clear all, Darja's give.
  // The host checks every pick; one made in a live round applies at the next freeze. Only the changed parts redraw
  // (the list, the grid or the detail: search keeps its focus, the lists keep their scroll); keys typed here never
  // move the player (lab.js: inputs are skipped), Esc closes.
  let skinDraft = null, skCat = 'knives', skSrc = '', skQ = '', skRar = '', skPage = 0, skSrev = -1;
  const SK_CATS = [['knives', 'Knives'], ['pistol', 'Pistols'], ['smg', 'SMGs'], ['rifle', 'Rifles'], ['heavy', 'Heavy'], ['gear', 'Gear']], SK_PAGE = 12;   // (1.9.2 ITEM 16: Gear — the Zeus x27, as CS2's inventory files it)
  const SK_RAR = ['Covert', 'Classified', 'Restricted', 'Mil-Spec Grade', 'Mil-Spec', 'Industrial Grade', 'Consumer Grade'], SK_RC = { Covert: '#eb4b4b', Classified: '#d32ce6', Restricted: '#8847ff', 'Mil-Spec Grade': '#4b69ff', 'Mil-Spec': '#4b69ff', 'Industrial Grade': '#5e98d9', 'Consumer Grade': '#b0c3d9' };
  const KNIFE_NAMES = Object.fromEntries(KNIFE_IDS.map(k => [k, knifeTitle(k) || 'Default knife']));   // (v53 KNIVES: gd-knives.js)
  const skCatOf = id => id === 'knife' ? 'knives' : { pistol: 'pistol', smg: 'smg', rifle: 'rifle', sniper: 'rifle', shotgun: 'heavy', lmg: 'heavy', taser: 'gear' }[weaponById(id)?.kind] || 'rifle';
  const skKnife = () => g().arena?.knives?.[me()] || (/^darja$/.test(me()) ? 'karambit' : 'default');
  // (v53 KNIVES) A KNIFE row button: CS2's own equipment icon (the kill feed's, when imported: knife_flip,
  // knife_widowmaker…; the default: the side's knife), its name, and how many CS2 finishes this host baked for it (the
  // finishes, their pictures and wear are below, for the knife you carry).
  const knifeRowLabel = k => { const n = equipIcon('knife', { knife: k, side: myTeam() }), man = skinManifest(), fins = man && k !== 'default' ? Object.values(man.knives || {}).filter(f => f.models?.[k]).length : 0;
    return (n ? `<img class="kn-ic" src="${n}" alt="" draggable="false">` : '') + `<span>${esc(k === 'default' ? 'Default' : knifeTitle(k))}</span>` + (fins ? `<small class="kn-n">${fins} finishes</small>` : ''); };
  const skModel = id => id === 'knife' ? skKnife() : id;   // (whose CS2 pictures: a gun's own, the carried knife's)
  const skName = id => id === 'knife' ? KNIFE_NAMES[skKnife()] || 'Knife' : weaponById(id)?.name || id;
  const skMine = id => g().arena?.skins?.[me()]?.[id] || null;
  const skLive = () => { const ph = g().combat?.d?.round?.phase; return ph === 'live' || ph === 'planted' || ph === 'over'; };
  // The finishes a weapon can take: CS2's (only when the host's catalogue is in: skin-sync.js) and the built-in set.
  function skCs2(id) { const man = skinManifest(); if (!man || !hasCatalog()) return [];
    const L = id === 'knife' ? Object.entries(man.knives || {}).filter(([, f]) => !isStarKnife(skKnife()) || !f.models || Object.hasOwn(f.models, skKnife()))/* (v53 KNIVES final: only the finishes CS2 makes for the star knife you carry) */.map(([k, f]) => ({ id: 'cs2k:' + k, name: f.name || k, rarity: f.rarity || '', wear: f.wear || [0, 1], fb: f.fbId || 'none' }))
      : Object.entries(man.weapons?.[id]?.finishes || {}).map(([k, f]) => ({ id: 'cs2:' + k, name: f.name || k, rarity: f.rarity || '', wear: f.wear || [0, 1], fb: f.fbId || 'none' }));
    const rk = r => { const i = SK_RAR.indexOf(r); return i < 0 ? 99 : i; }; return L.sort((a, b) => rk(a.rarity) - rk(b.rarity) || a.name.localeCompare(b.name)); }
  const skBuiltin = () => Object.entries(FINISHES).map(([id, f]) => ({ id, name: f.name, rarity: f.rarity || '', wear: f.wear || [0, 1], fb: id }));
  const skFinish = (id, fin) => (isCs2({ finish: fin }) ? skCs2(id) : skBuiltin()).find(f => f.id === fin) || null;
  function draftFor(id) { const cur = skMine(id); skSrc = isCs2(cur) || (!cur && skCs2(id).length) ? 'cs2' : 'builtin'; if (!skCs2(id).length) skSrc = 'builtin'; skPage = 0; skRar = '';
    return { weapon: id, finish: cur?.finish || 'none', fb: cur?.fb || cur?.finish || 'none', wear: cur?.wear ?? .01, seed: cur?.seed ?? 1, st: !!cur?.st, name: cur?.name || '', stickers: (cur?.stickers || []).map(x => ({ ...x })) }; }
  const skRec = d => ({ finish: d.finish, fb: d.fb, wear: d.wear, seed: d.seed, st: d.st, name: d.name, stickers: d.stickers });
  const skThumb = (id, f, w, h, seed) => { const u = isCs2({ finish: f.id }) ? skinIconURL(skModel(id), f.id) : null; return u ? `<img src="${esc(u)}" alt="" loading="lazy" draggable="false">` : `<canvas data-sk-swatch="${esc(f.fb)}" data-seed="${seed}" width="${w}" height="${h}"></canvas>`; };
  // A knife finish CS2 has no picture of on the knife you carry (default knives have none, the stiletto no Lore): drawn as its built-in look.
  const skFbNote = (id, f) => id === 'knife' && f.id.startsWith('cs2k:') && !finishFiles(skKnife(), f.id) ? `uses Built-in ${esc(FINISHES[f.fb]?.name || 'Default')} on this knife` : '';
  function skList() { return SK_CATS.find(c => c[0] === skCat) ? (skCat === 'knives' ? ['knife'] : SKIN_SLOTS.filter(id => id !== 'knife' && skCatOf(id) === skCat)).map(id => { const s = skMine(id), f = s ? skFinish(id, s.finish) || { id: s.finish, fb: s.fb || 'none' } : null;
    return `<button data-sk-w="${id}"${skinDraft?.weapon === id ? ' class="on"' : ''}>${f ? skThumb(id, f, 36, 18, s.seed ?? 1) : '<i class="sk-none"></i>'}<span>${esc(skName(id))}</span>${s ? '<b class="ok">✓</b>' : ''}</button>`; }).join('') : ''; }
  function skItems() { const d = skinDraft, q = skQ.trim().toLowerCase(); return (skSrc === 'cs2' ? skCs2(d.weapon) : skBuiltin()).filter(f => (!q || f.name.toLowerCase().includes(q)) && (!skRar || f.rarity === skRar)); }
  function skGrid() { const d = skinDraft, all = skItems(), pages = Math.max(1, Math.ceil(all.length / SK_PAGE)); skPage = Math.min(skPage, pages - 1);
    return `<div class="sk-grid">${all.slice(skPage * SK_PAGE, skPage * SK_PAGE + SK_PAGE).map(f => { const n = skFbNote(d.weapon, f); return `<button data-sk-finish="${esc(f.id)}"${d.finish === f.id ? ' class="on"' : ''} style="border-bottom:3px solid ${SK_RC[f.rarity] || '#3d5566'}" title="${esc(f.name)}${f.rarity ? ' · ' + esc(f.rarity) : ''}">${skThumb(d.weapon, f, 112, 70, d.seed)}<small>${esc(f.name)}</small>${n ? `<span class="fbn">${n}</span>` : f.rarity ? `<span class="rar">${esc(f.rarity)}</span>` : ''}</button>`; }).join('') || '<p class="note">No finish matches.</p>'}</div>
      ${pages > 1 ? `<div class="row sk-page"><button data-sk-page="-1"${skPage ? '' : ' disabled'}>◀</button><small>${skPage + 1} / ${pages}</small><button data-sk-page="1"${skPage < pages - 1 ? '' : ' disabled'}>▶</button></div>` : ''}`; }
  function skMid() { const d = skinDraft, cs = skCs2(d.weapon), rars = [...new Set((skSrc === 'cs2' ? cs : skBuiltin()).map(f => f.rarity).filter(Boolean))];
    return `<div class="row sk-tools">${cs.length ? `<button data-sk-src="cs2"${skSrc === 'cs2' ? ' class="on"' : ''} title="CS2's own finishes, imported on the host's computer">CS2 (from the host's install)</button>` : ''}<button data-sk-src="builtin"${skSrc === 'builtin' ? ' class="on"' : ''}>Built-in</button><input id="sk-q" type="search" placeholder="Search" value="${esc(skQ)}" autocomplete="off"><select id="sk-rar"><option value="">Any rarity</option>${rars.map(r => `<option${r === skRar ? ' selected' : ''}>${esc(r)}</option>`).join('')}</select></div><div id="sk-grid">${skGrid()}</div>`; }
  function skDetail() { const d = skinDraft, w = weaponById(d.weapon), max = d.weapon === 'knife' ? 0 : stickerSlots(w?.kind || 'rifle'), have = skMine(d.weapon), f = skFinish(d.weapon, d.finish) || { id: d.finish, name: 'Default', fb: d.fb || 'none', wear: [0, 1] }, cs = isCs2({ finish: d.finish }), [lo, hi] = f.wear || [0, 1], n = skFbNote(d.weapon, f);
    const others = /^darja$/.test(me()) ? names().filter(x => key(x) !== me() && !/^BOT /.test(x)) : [];
    return `${skThumb(d.weapon, f, 200, 100, d.seed).replace('<img ', '<img class="big" ').replace('<canvas ', '<canvas class="big" ')}<div class="sk-title" id="sk-title">${esc(skinTitle(skName(d.weapon), d.finish === 'none' && !d.st && !d.name ? null : skRec(d)))}</div>
      <small class="note" id="sk-cur">${esc(have ? 'Equipped: ' + skinTitle(skName(d.weapon), have) + (have.st ? ' · ' + (have.kills | 0) + ' kills' : '') : 'Equipped: default look')}</small>${n ? `<small class="note fbn">${n}</small>` : ''}
      <label class="sk-l">Wear <b id="sk-wear-t">${d.wear.toFixed(3)} · ${wearName(d.wear)} (${wearShort(d.wear)})</b><input id="sk-wear" type="range" min="${lo}" max="${hi}" step="0.001" value="${d.wear}"></label>
      <div class="row"><label>Seed <input id="sk-seed" type="number" min="1" max="1000" step="1" value="${d.seed}"></label><button data-sk-dice title="a random seed">🎲</button></div>${cs ? '<small class="note">The seed is not used by imported finishes (one pattern placement).</small>' : ''}
      <div class="row"><label><input id="sk-st" type="checkbox"${d.st ? ' checked' : ''}> StatTrak™</label><label>Name tag <input id="sk-name" maxlength="20" value="${esc(d.name)}" placeholder="none"></label></div>
      ${max ? `<details${d.stickers.length ? ' open' : ''}><summary>Stickers (${d.stickers.length}/${max})</summary>${d.stickers.length < max ? `<div class="row"><select id="sk-add"><option value="">＋ Add a sticker…</option>${STICKER_IDS.map(i => `<option value="${i}">${esc(STICKERS[i].name)}</option>`).join('')}</select></div>` : ''}
      ${d.stickers.map((x, i) => `<div class="row sticker"><b>${esc(STICKERS[x.id]?.name || x.id)}</b>${[['x', 'Across', 0, 1, .01], ['y', 'Along', 0, 1, .01], ['scale', 'Size', .4, 2.5, .05], ['rot', 'Turn', -180, 180, 5], ['wear', 'Wear', 0, 1, .05]].map(([k, t, lo, hi, st]) => `<label>${t} <input data-sk-st="${i}" data-k="${k}" type="range" min="${lo}" max="${hi}" step="${st}" value="${x[k]}"></label>`).join('')}<button data-sk-del="${i}">✕</button></div>`).join('')}</details>` : ''}
      <div class="row"><button data-sk-apply class="primary">Equip</button><button data-sk-reset>Clear</button><button data-sk-clearall>Clear all</button></div>${skLive() ? '<p class="note">A round is on: a change applies next round.</p>' : ''}
      ${others.length ? `<h3>DARJA · GIVE THIS SKIN</h3><div class="row"><select id="sk-for">${others.map(x => `<option>${esc(x)}</option>`).join('')}</select><button data-sk-give class="primary">Give ▸</button><button data-sk-give-reset>Give default</button></div>` : ''}`; }
  // ── Gloves (CS2's glove finishes imported on the host: glove-assets.js, user-assets/gloves/gloves.json) ──
  // A "Gloves" tab beside the knives (only when the host's gloves.json is there): left the types — Default (agent gloves),
  // then Sport Gloves first and the rest in CS2's order — middle that type's finishes (CS2's econ icon, name, rarity in
  // its colour, a search), right the chosen pair: its icon, title, wear in the finish's range, Equip / Default (and
  // Darja's give). Everyone picks any pair, as knives; the host checks it (skins.js cleanGloveNote); a change in a live
  // round applies at the next freeze. Stored as the skins record's 'gloves' slot: { finish: 'cs2g:<kit>', wear }.
  let glType = 'sporty';
  const skCats = () => gloveManifest() ? [SK_CATS[0], ['gloves', 'Gloves'], ...SK_CATS.slice(1)] : SK_CATS;
  const glMine = () => g().arena?.skins?.[me()]?.gloves || null;
  const glTitle = d => { const f = gloveFinish(gloveKit(d)); return f ? `★ ${gloveManifest()?.types?.[f.type]?.name || 'Gloves'} | ${f.name} (${wearName(d.wear ?? 0)})` : 'Default (agent gloves)'; };
  function glDraft() { const cur = glMine(), f = gloveFinish(gloveKit(cur)); if (f) glType = f.type; else if (!gloveManifest()?.types?.[glType]) glType = gloveTypeList()[0]?.id || 'sporty';
    return { weapon: 'gloves', finish: f ? cur.finish : '', wear: cur?.wear ?? (f?.wearRange?.[0] ?? .06) }; }
  const glImg = (kit, cls = '') => { const u = gloveIconURL(kit); return u ? `<img${cls ? ` class="${cls}"` : ''} src="${esc(u)}" alt="" loading="lazy" draggable="false">` : `<i class="sk-none${cls ? ' ' + cls : ''}" style="background:${esc(gloveFinish(kit)?.fallback || '#151d24')}"></i>`; };
  const glRC = f => RARITY_COLOR[f?.rarity] || SK_RC[f?.rarityName] || '#eb4b4b';
  function glList() { const mine = gloveKit(glMine()), mt = gloveFinish(mine)?.type;
    return `<button data-gl-type=""${glType === '' ? ' class="on"' : ''}><i class="sk-none"></i><span>Default (agent gloves)</span>${!mine ? '<b class="ok">✓</b>' : ''}</button>` + gloveTypeList().map(t => `<button data-gl-type="${esc(t.id)}"${glType === t.id ? ' class="on"' : ''}>${glImg(mt === t.id ? mine : gloveFinishes(t.id)[0]?.kit)}<span>★ ${esc(t.name)} <small class="rar">${t.count}</small></span>${mt === t.id ? '<b class="ok">✓</b>' : ''}</button>`).join(''); }
  function glGrid() { const d = skinDraft, q = skQ.trim().toLowerCase(), all = glType ? gloveFinishes(glType).filter(f => !q || f.name.toLowerCase().includes(q)) : [];
    const def = `<button data-gl-finish=""${!d.finish ? ' class="on"' : ''} style="border-bottom:3px solid #3d5566" title="The agent's own gloves (CT: SAS Hardknuckle, T: Phoenix Full-finger)"><i class="sk-none" style="width:100%;height:auto;aspect-ratio:16/10"></i><small>Default (agent gloves)</small><span class="rar">CT and T: the agent's own</span></button>`;
    return `<div class="sk-grid">${def}${all.map(f => `<button data-gl-finish="cs2g:${esc(f.kit)}"${d.finish === 'cs2g:' + f.kit ? ' class="on"' : ''} style="border-bottom:3px solid ${glRC(f)}" title="${esc(f.name)} · ${esc(f.rarityName || '')}">${glImg(f.kit)}<small>${esc(f.name)}</small><span class="rar" style="color:${glRC(f)}">${esc(f.rarityName || '')}</span></button>`).join('')}</div>`; }
  const glMid = () => `<div class="row sk-tools"><b>${esc(glType ? gloveManifest()?.types?.[glType]?.name || '' : 'Default (agent gloves)')}</b><input id="sk-q" type="search" placeholder="Search" value="${esc(skQ)}" autocomplete="off"></div><div id="sk-grid">${glGrid()}</div>`;
  function glDetail() { const d = skinDraft, f = gloveFinish(gloveKit(d)), have = glMine(), [lo, hi] = f?.wearRange || [0, 1], others = /^darja$/.test(me()) ? names().filter(x => key(x) !== me() && !/^BOT /.test(x)) : [];
    return `${f ? glImg(gloveKit(d), 'big') : '<i class="sk-none big" style="display:block;width:100%;height:auto;aspect-ratio:2/1"></i>'}<div class="sk-title" id="sk-title" style="color:${f ? glRC(f) : 'inherit'}">${esc(glTitle(d))}</div>
      <small class="note" id="sk-cur">Equipped: ${esc(glTitle(have))}</small>${f ? `<small class="note rar" style="color:${glRC(f)}">${esc(f.rarityName || '')}${f.shader === 'v2' ? ' · colours approximate (CS2\'s newer glove shader)' : ''}</small>` : ''}
      ${f ? `<label class="sk-l">Wear <b id="sk-wear-t">${(+d.wear).toFixed(3)} · ${wearName(d.wear)}</b><input id="gl-wear" type="range" min="${lo}" max="${hi}" step="0.001" value="${d.wear}"></label><small class="note">This finish: ${wearName(lo)} to ${wearName(hi)} (${lo}–${hi}).</small>` : '<small class="note">Default: CT wear the SAS Hardknuckle gloves, T the Phoenix Full-finger gloves.</small>'}
      <div class="row"><button data-gl-apply class="primary">Equip</button><button data-gl-reset>Default gloves</button></div>${skLive() ? '<p class="note">A round is on: a change applies next round.</p>' : ''}
      ${others.length ? `<h3>DARJA · GIVE THESE GLOVES</h3><div class="row"><select id="sk-for">${others.map(x => `<option>${esc(x)}</option>`).join('')}</select><button data-gl-give class="primary">Give ▸</button><button data-gl-give-reset>Give default</button></div>` : ''}`; }
  const glOn = () => skCat === 'gloves' && !!gloveManifest();
  const skInner = () => { skSrev = g().arena?.srev ?? 0; if (skCat === 'gloves' && !gloveManifest()) { skCat = 'knives'; skinDraft = draftFor('knife'); } if (glOn() && skinDraft?.weapon !== 'gloves') skinDraft = glDraft();
    return `<div class="sk-left"><div class="sk-cats">${skCats().map(([c, t]) => `<button data-sk-cat="${c}"${skCat === c ? ' class="on"' : ''}>${t}</button>`).join('')}</div><div id="sk-list" class="sk-list">${glOn() ? glList() : skList()}</div></div><div class="sk-mid" id="sk-mid">${glOn() ? glMid() : skMid()}</div><div class="sk-detail" id="sk-detail">${glOn() ? glDetail() : skDetail()}</div>`; };
  let glHad = null; onGloves(() => { const has = !!gloveManifest(); if (has === glHad) return; glHad = has; if (teamOpen && teamTab === 'skins' && $('sk-root')) skPart('sk-root', skInner()); });   // (the host's gloves.json arrived or went: the tab shown or hidden)
  function skinsSection() { loadGloveManifest(); if (!skinDraft) skinDraft = draftFor('knife'); return `<div id="sk-root" class="sk">${skInner()}</div>`; }
  const skPaint = el => el?.querySelectorAll('canvas[data-sk-swatch]').forEach(c => { const sw = finishSwatch(c.dataset.skSwatch, +c.dataset.seed || 1, c.width, c.height); if (sw) c.getContext('2d').drawImage(sw, 0, 0); });
  const skPart = (id, html) => { const el = $(id); if (!el) return; const sc = el.scrollTop; el.innerHTML = html; el.scrollTop = sc; skPaint(el); };
  const skMidRedraw = () => { const q = document.activeElement?.id === 'sk-q'; skPart('sk-mid', glOn() ? glMid() : skMid()); if (q) { const i = $('sk-q'); i?.focus(); i?.setSelectionRange?.(i.value.length, i.value.length); } };
  // The room's skins changed while the menu is open (srev): only the list's ✓ and the equipped line (no focus or scroll taken).
  function skinsFresh() { if (!teamOpen || teamTab !== 'skins' || !$('sk-root')) return; const r = g().arena?.srev ?? 0; if (r === skSrev) return; skSrev = r;
    if (glOn()) { skPart('sk-list', glList()); const c = $('sk-cur'); if (c) c.textContent = 'Equipped: ' + glTitle(glMine()); return; }
    skPart('sk-list', skList()); const c = $('sk-cur'), have = skMine(skinDraft.weapon); if (c) c.textContent = have ? 'Equipped: ' + skinTitle(skName(skinDraft.weapon), have) + (have.st ? ' · ' + (have.kills | 0) + ' kills' : '') : 'Equipped: default look'; }
  function skinsWire(R) { const root = R.querySelector('#sk-root'); if (!root || !skinDraft) return; skPaint(root); const d = () => skinDraft;
    const act = async (a, after) => { const r = await send(a); if (r?.error) notify(r.error); else notify(typeof r === 'string' ? r : r?.message || 'Done'); after?.(r); if (teamOpen && teamTab === 'skins') { skSrev = -1; skinsFresh(); } };
    const title = () => { const t = $('sk-title'); if (t) t.textContent = skinTitle(skName(d().weapon), d().finish === 'none' && !d().st && !d().name ? null : skRec(d())); };
    root.addEventListener('click', e => { const b = e.target.closest('button'); if (!b || !root.contains(b)) return; const ds = b.dataset;
      if (ds.skCat === 'gloves') { skCat = 'gloves'; skQ = ''; skinDraft = glDraft(); skPart('sk-root', skInner()); return; }
      if (ds.glType !== undefined) { glType = ds.glType; skQ = ''; skPart('sk-list', glList()); skMidRedraw(); return; }
      if (ds.glFinish !== undefined) { const f = gloveFinish(gloveKit({ finish: ds.glFinish })); d().finish = f ? ds.glFinish : ''; if (f) { const [lo, hi] = f.wearRange || [0, 1]; d().wear = Math.min(hi, Math.max(lo, +d().wear || lo)); } skPart('sk-grid', glGrid()); skPart('sk-detail', glDetail()); return; }
      if ('glApply' in ds) { act(d().finish ? { type: 'skin', weapon: 'gloves', skin: { finish: d().finish, wear: +d().wear } } : { type: 'skin', weapon: 'gloves', clear: true }); return; }
      if ('glReset' in ds) { act({ type: 'skin', weapon: 'gloves', clear: true }, () => { skinDraft = glDraft(); skPart('sk-detail', glDetail()); skPart('sk-grid', glGrid()); }); return; }
      if ('glGive' in ds || 'glGiveReset' in ds) { const who = root.querySelector('#sk-for')?.value; if (who) act('glGive' in ds && d().finish ? { type: 'skin', weapon: 'gloves', for: who, skin: { finish: d().finish, wear: +d().wear } } : { type: 'skin', weapon: 'gloves', for: who, clear: true }); return; }
      if (ds.skCat) { skCat = ds.skCat; skinDraft = draftFor(skCat === 'knives' ? 'knife' : SKIN_SLOTS.find(id => id !== 'knife' && skCatOf(id) === skCat) || 'knife'); skPart('sk-root', skInner()); return; }
      if (ds.skW) { skinDraft = draftFor(ds.skW); skPart('sk-list', skList()); skMidRedraw(); skPart('sk-detail', skDetail()); return; }
      if (ds.skSrc) { skSrc = ds.skSrc; skPage = 0; skRar = ''; skMidRedraw(); return; }
      if (ds.skPage) { skPage = Math.max(0, skPage + +ds.skPage); skPart('sk-grid', skGrid()); return; }
      if (ds.skFinish !== undefined) { const f = skFinish(d().weapon, ds.skFinish); if (!f) return; d().finish = f.id; d().fb = f.fb; const [lo, hi] = f.wear || [0, 1]; d().wear = Math.min(hi, Math.max(lo, d().wear)); skPart('sk-grid', skGrid()); skPart('sk-detail', skDetail()); return; }
      if ('skDice' in ds) { d().seed = 1 + Math.floor(Math.random() * 1000); skPart('sk-grid', skGrid()); skPart('sk-detail', skDetail()); return; }
      if (ds.skDel !== undefined) { d().stickers.splice(+ds.skDel, 1); skPart('sk-detail', skDetail()); return; }
      if ('skApply' in ds) { act({ type: 'skin', weapon: d().weapon, skin: skRec(d()) }); return; }
      if ('skReset' in ds) { const w = d().weapon; act({ type: 'skin', weapon: w, clear: true }, () => { skinDraft = draftFor(w); skPart('sk-detail', skDetail()); skMidRedraw(); }); return; }
      if ('skClearall' in ds) { if (confirm('Take the skins off all your weapons, your knife and your gloves?')) act({ type: 'skins', clearAll: true }, () => { skinDraft = draftFor(d().weapon); skPart('sk-detail', skDetail()); }); return; }
      const who = root.querySelector('#sk-for')?.value;   // (Darja: the skin drafted here, on the chosen player's same weapon — the room checks she is Darja)
      if ('skGive' in ds && who) act({ type: 'skin', weapon: d().weapon, for: who, skin: skRec(d()) });
      if ('skGiveReset' in ds && who) act({ type: 'skin', weapon: d().weapon, for: who, clear: true }); });
    root.addEventListener('input', e => { const t = e.target;
      if (t.id === 'sk-q') { skQ = t.value; skPage = 0; skPart('sk-grid', glOn() ? glGrid() : skGrid()); }
      else if (t.id === 'gl-wear') { d().wear = +t.value; const w = $('sk-wear-t'); if (w) w.textContent = d().wear.toFixed(3) + ' · ' + wearName(d().wear); const ti = $('sk-title'); if (ti) ti.textContent = glTitle(d()); }
      else if (t.id === 'sk-wear') { d().wear = +t.value; const w = $('sk-wear-t'); if (w) w.textContent = d().wear.toFixed(3) + ' · ' + wearName(d().wear) + ' (' + wearShort(d().wear) + ')'; title(); }
      else if (t.id === 'sk-name') { d().name = t.value; title(); }
      else if (t.dataset.skSt !== undefined) { const x = d().stickers[+t.dataset.skSt]; if (x) x[t.dataset.k] = +t.value; } });
    root.addEventListener('change', e => { const t = e.target;
      if (t.id === 'sk-rar') { skRar = t.value; skPage = 0; skPart('sk-grid', skGrid()); }
      else if (t.id === 'sk-seed') { d().seed = Math.max(1, Math.min(1000, Math.round(+t.value) || 1)); t.value = d().seed; skPart('sk-grid', skGrid()); }
      else if (t.id === 'sk-st') { d().st = t.checked; title(); }
      else if (t.id === 'sk-add' && t.value) { const used = new Set(d().stickers.map(x => x.slot)); let slot = 0; while (used.has(slot)) slot++; d().stickers.push({ id: t.value, slot, x: .3 + .1 * d().stickers.length, y: .5, scale: 1, rot: 0, wear: 0 }); skPart('sk-detail', skDetail()); } }); }
  let tmEnterT = 0;
  function teamMenu(open = !teamOpen) {
    const was = teamOpen; teamOpen = !!open && inArena(); $('ar-team').hidden = !teamOpen; if (!teamOpen) { onBuyClose(); return; } document.exitPointerLock?.(); buy(false);
    const R = $('ar-team'); R.classList.toggle('noblur', !gdPresetNow().hudBlur);   // (Low / Very Low: no backdrop blur — a full-screen blur costs an integrated GPU a frame)
    if (!was) { R.classList.add('tm-enter'); clearTimeout(tmEnterT); tmEnterT = setTimeout(() => R.classList.remove('tm-enter'), 450); }   // (the entrance once per opening)
    drawTeam(); if (!was && teamTab === 'team') (R.querySelector('.tsel .side.on') || R.querySelector('.tsel .side:not([disabled])') || R.querySelector('[data-close]'))?.focus({ preventScroll: true });
  }
  // Everyone in the match now (players, bots, you): key → name — not names(), which keeps a scorer who left for the board.
  const presentNow = (out = new Map()) => { out.clear(); for (const p of lan.players || []) if (p.name && p.id !== lan.selfID) out.set(key(p.name), p.name); out.set(me(), name()); for (const b of g().arena?.bots || []) out.set(key(b.name), b.name); return out; };
  // The side portraits once rendered (gd-team-art.js: object URLs for the session), by side and model source.
  const portraits = {};
  // The team tab's side cards (Defuse): portrait, name, role, count, who is on it (bots marked), your side lit, a pending
  // move marked NEXT ROUND, a side the host would refuse (sideRoom: one ahead, no bot to give way) greyed FULL.
  function teamCards(d, pend) {
    const P = presentNow(), B = new Set((g().arena?.bots || []).map(b => key(b.name))), mine = myTeam(), score = d.score || {};
    const card = s => { const r = sideRoom(d.teams, me(), s, P, B, d), on = mine === s, full = !r.ok && !on, list = [...P].filter(([k]) => d.teams[k] === s), src = portraitSource(s), url = portraits[s + ':' + src];
      const chip = on ? 'YOU' : pend === s ? 'NEXT ROUND' : full ? 'FULL' : '', names6 = list.slice(0, 6).map(([k, n]) => `<li class="${k === me() ? 'me' : B.has(k) ? 'bot' : ''}">${esc(n)}</li>`).join('') + (list.length > 6 ? `<li class="more">+${list.length - 6}</li>` : '');
      return `<button data-team="${s}" class="side ${s}${on ? ' on' : ''}${pend === s ? ' pend' : ''}${full ? ' full' : ''}"${full ? ' disabled title="That side would have too many players"' : ''} style="--tc:var(--ui-${s},${s === 't' ? '#eabe54' : '#96c8fa'})" aria-pressed="${on}">`
        + `<span class="art${url ? ' has-img' : ''}" data-ag="${s}">${SILHOUETTE(s)}<img class="ag" alt=""${url ? ` src="${url}"` : ' hidden'} draggable="false"></span><kbd>${s === 't' ? 1 : 2}</kbd>${chip ? `<span class="chip">${chip}</span>` : ''}`
        + `<span class="cap"><b>${s === 't' ? 'TERRORISTS' : 'COUNTER-TERRORISTS'}</b><small>${s === 't' ? 'attackers' : 'defenders'} · ${list.length} players</small><span class="cnt">${list.length}<i>PLAYERS</i></span>${names6 ? `<ul>${names6}</ul>` : ''}</span></button>`; };
    const auto = autoTeam(d.teams, me(), P, B, { pending: d.pending, botMoves: d.botMoves, botTeams: d.botTeams, score });   // (the preview only: the button sends 'auto' and the HOST picks — arena-logic.js autoTeam, the same rule)
    return `<div class="teams tsel">${card('t')}${card('ct')}</div><div class="tsel-alt"><button data-team="auto" data-auto data-side="${auto}" title="The side with fewer players (now: ${auto === 't' ? 'Terrorists' : 'Counter-Terrorists'})"><kbd>5</kbd>AUTO-SELECT</button><button data-team="spec"${mine === 'spec' ? ' class="on"' : ''}><kbd>6</kbd>SPECTATE</button></div>`;
  }
  // The portraits are made the first time the menu shows them (one render each, a frame later), then drawn from the cache.
  function fillPortraits(R) { for (const s of ['t', 'ct']) { const im = R.querySelector(`[data-ag="${s}"] img`); if (!im || !im.hidden) continue;
    const src = portraitSource(s); sidePortrait(s).then(u => { if (!u) return; portraits[s + ':' + src] = u; const el = $('ar-team').querySelector(`[data-ag="${s}"]`), img = el?.querySelector('img'); if (img && img.hidden) { img.src = u; img.hidden = false; el.classList.add('has-img'); } }); } }
  // Keys while the team pick is open (capture, before the game's): 1 T · 2 CT · 5 Auto · 6 Spectate, ← → between the
  // side cards; every other number, G (drop), Q (last weapon) and the grenade keys swallowed — nothing reaches the game
  // behind the menu (a slot switched, a gun dropped). Typing in its fields is left alone.
  addEventListener('keydown', e => { if (!teamOpen || ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target?.tagName)) return; const R = $('ar-team');
    const pick = teamTab === 'team' && { Digit1: '.side.t', Digit2: '.side.ct', Digit5: '[data-auto]', Digit6: '[data-team="spec"]', Numpad1: '.side.t', Numpad2: '.side.ct', Numpad5: '[data-auto]', Numpad6: '[data-team="spec"]' }[e.code];
    if (pick) { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) { const b = R.querySelector(pick); if (b && !b.disabled) { b.focus({ preventScroll: true }); b.click(); } } return; }
    if (/^(Digit|Numpad)\d$/.test(e.code) || ['KeyG', 'KeyQ', 'KeyF', 'KeyR', 'KeyE', 'KeyX', 'KeyZ', 'KeyC', 'KeyV', 'KeyB', 'KeyY', 'KeyU'].includes(e.code)) { e.preventDefault(); e.stopImmediatePropagation(); return; }   // (B: no buy menu over the team pick)
    if (e.code === 'Space' || e.code === 'Tab' || e.code === 'Enter') { e.stopImmediatePropagation(); return; }   // (kept from the game — no jump, no scoreboard over the menu — but their default left: Tab moves focus, Space / Enter press the focused button)
    if (teamTab === 'team' && (e.code === 'ArrowLeft' || e.code === 'ArrowRight')) { const c = [...R.querySelectorAll('.tsel .side:not([disabled])')]; if (!c.length) return; e.preventDefault(); e.stopImmediatePropagation(); const i = c.indexOf(document.activeElement); c[i < 0 ? 0 : (i + (e.code === 'ArrowRight' ? 1 : c.length - 1)) % c.length].focus({ preventScroll: true }); }
  }, true);
  function drawTeam() {
    const A = g().arena, d = D(), host = !!lan.canManageWorld, L = A.lobby && !A.lobby.started ? A.lobby : null, pend = d?.pending?.[me()];
    const tab = teamTab === 'host' && !host ? 'team' : teamTab;
    $('ar-team').firstElementChild.classList.toggle('wide', tab === 'skins'); $('ar-team').firstElementChild.innerHTML = `<h2>${tab === 'skins' ? 'LOADOUT & SKINS' : tab === 'host' ? 'HOST' : d ? 'CHOOSE TEAM' : 'MATCH'}</h2><div class="row tabs"><button data-tab="team"${tab === 'team' ? ' class="on"' : ''}>TEAM</button><button data-tab="skins"${tab === 'skins' ? ' class="on"' : ''}>LOADOUT & SKINS</button>${host ? `<button data-tab="host"${tab === 'host' ? ' class="on"' : ''}>HOST</button>` : ''}</div>${tab !== 'team' ? '' : d ? `${teamCards(d, pend)}<p class="note">${pend ? 'You join the ' + (pend === 't' ? 'Terrorists' : pend === 'ct' ? 'Counter-Terrorists' : 'spectators') + ' at the next round.' : myTeam() !== 't' && myTeam() !== 'ct' ? 'You are watching · pick a side to play' + (L || d?.round?.phase === 'warmup' || d?.round?.phase === 'freeze' ? ' (you join at once).' : ' (you join at the next round).') : L || d?.round?.phase === 'warmup' ? 'In the lobby a change is immediate.' : 'During a match you change side at the next round.'}</p>` : '<p class="note">Deathmatch: everyone against everyone.</p>'}
      ${tab !== 'skins' ? '' : (() => { const darja = /^darja$/.test(me()), mine = A.knives?.[me()] || (darja ? 'karambit' : 'default'), all = KNIFE_IDS.map(k => [k, knifeRowLabel(k)]), others = darja ? names().filter(n => key(n) !== me() && !/^BOT /.test(n)) : [];
        // Everyone picks their own knife (any of them) and its skin below; Darja can also equip one on another player.
        return `<h3>KNIFE</h3><div class="row knives">${all.map(([id, t]) => `<button data-knife="${id}"${mine === id ? ' class="on"' : ''}>${t}</button>`).join('')}</div>`
          + (others.length ? `<h3>DARJA · EQUIP A KNIFE ON A PLAYER</h3><div class="row"><label>Player <select id="ar-knife-for">${others.map(n => `<option>${esc(n)}</option>`).join('')}</select></label></div><div class="row knives">${all.map(([id, t]) => `<button data-knife-give="${id}">${t}</button>`).join('')}</div>` : ''); })()}
      ${tab === 'skins' ? skinsSection() : ''}
      ${L && tab === 'team' ? `<div class="row"><button data-ready="${L.ready[me()] ? 0 : 1}">${L.ready[me()] ? '✓ Ready (click to undo)' : 'Ready'}</button>${host ? '<button data-start-now class="primary">End warmup now</button>' : ''}</div>` : ''}
      ${host && tab === 'host' ? `<h3>HOST · MATCH SETTINGS</h3><div class="row"><label>Map <select id="ar-mapsel">${MAP_LIST.filter(m => mapOffered(m, userMapList().map(u => u.id))).map(({ id, ...m }) => `<option value="${id}"${id === A.map ? ' selected' : ''}>${esc(m.name)} · ${m.kind === 'defuse' ? 'Defuse' : 'Deathmatch'}</option>`).join('')}</select></label><button data-map-go>Change map</button></div>
        <div class="row"><label>Bots <select id="ar-botn">${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(n => `<option${n === A.bots.length ? ' selected' : ''}>${n}</option>`).join('')}</select></label><label>Difficulty <select id="ar-botd">${['easy', 'normal', 'hard'].map(x => `<option value="${x}"${x === A.difficulty ? ' selected' : ''}>${x[0].toUpperCase() + x.slice(1)}</option>`).join('')}</select></label><button data-bots-go>Apply</button></div>
        ${d ? (() => { const man = d.botTeams === 'manual', side = b => d.botNext?.[key(b.name)] ?? d.teams[key(b.name)], n = s => A.bots.filter(b => side(b) === s).length, opts = v => Array.from({ length: 12 }, (_, i) => `<option${i === v ? ' selected' : ''}>${i}</option>`).join('');
          return `<div class="row"><label>Bot teams <select id="ar-botteams"><option value="auto"${man ? '' : ' selected'}>Auto</option><option value="manual"${man ? ' selected' : ''}>Manual</option></select></label><small class="note">${man ? 'Manual: bots stay where you put them · people balance among themselves' : 'Auto: bots even the sides out and make room for people (CS2)'}</small></div>`
            + (man ? `<div class="row"><label>T bots <select id="ar-bots-t">${opts(n('t'))}</select></label><label>CT bots <select id="ar-bots-ct">${opts(n('ct'))}</select></label><button data-botsplit-go>Apply</button></div>${A.bots.length ? `<div class="row botmove">${A.bots.map(b => { const s = side(b), nx = d.botNext?.[key(b.name)]; return `<button data-move-bot="${esc(b.name)}" title="Move to ${s === 't' ? 'Counter-Terrorists' : 'Terrorists'}">${esc(b.name)} · ${s === 't' ? 'T' : 'CT'}${nx ? ' (next round)' : ''} → ${s === 't' ? 'CT' : 'T'}</button>`; }).join('')}</div>` : ''}${A.lobby && !A.lobby.started || d.round?.phase === 'warmup' ? '' : '<p class="note">During a match bot moves apply from the next round.</p>'}` : ''); })() : ''}
        <div class="row"><label>Warmup (s) <input id="ar-warm" type="number" min="0" max="600" step="5" value="${A.warmupS ?? 120}" ${A.lobby && !A.lobby.started ? '' : 'disabled title="the match has started"'}></label><label>Freeze time (s) <input id="ar-freeze" type="number" min="0" max="15" value="${Math.round((A.freezeNext ?? A.freezeMs ?? 15000) / 1000)}"></label><button data-timers-go>Apply</button></div>${A.freezeNext !== undefined ? '<p class="note">New freeze time from the next round.</p>' : ''}
        <div class="row"><label>Reserve ammo <select id="ar-reserve">${[['mags', 'Magazines'], ['bullets', 'Bullets']].map(([v, t]) => `<option value="${v}"${(A.reserveModeNext ?? A.reserveMode ?? 'bullets') === v ? ' selected' : ''}>${t}</option>`).join('')}</select></label><small class="note">Magazines: CS2 today, a reload takes a whole magazine · Bullets: a pool of rounds, "20 | 120"</small></div>${A.reserveModeNext !== undefined ? '<p class="note">Reserve ammo changes from the next ' + (d ? 'round' : 'match') + '.</p>' : ''}<!-- v53 RESERVE (spec addendum 13): the host's reserve-ammo model, arena-logic 'settings' { reserve } -->
        ${A.kind === 'defuse' ? (() => { const ru = A.rulesNext || d?.rules || A.rules || DEFAULT_RULES;   /* (b15 review: no rules yet — the host panel shows the defaults the host plays, MR3 at a tie) */ return `<h3>HOST · MATCH RULES</h3><div class="row"><label>Preset <select id="ar-preset"><option value="">Custom</option><option value="competitive">Competitive (first to 13, MR3 overtime)</option><option value="short">Short (first to 9)</option><option value="casual">Casual (first to 8, no friendly fire)</option></select></label></div>
        <div class="row"><label>First to <input id="ar-win" type="number" min="2" max="16" value="${ru.win ?? 13}"></label><label>Round (s) <input id="ar-round" type="number" min="60" max="300" step="5" value="${ru.roundS ?? 115}"></label><label>Start $ <input id="ar-money0" type="number" min="0" max="16000" step="100" value="${ru.start ?? 800}"></label><label>Max $ <input id="ar-moneymax" type="number" min="1000" max="16000" step="500" value="${ru.max ?? 16000}"></label></div>
        <div class="row"><label><input id="ar-ff" type="checkbox"${ru.ff === false ? '' : ' checked'}> Friendly fire</label><label>At a tie <select id="ar-ot">${[['sudden', 'Sudden death'], ['mr3', 'MR3 overtime'], ['draw', 'Draw']].map(([v, t]) => `<option value="${v}"${(ru.ot || DEFAULT_RULES.ot) === v ? ' selected' : ''}>${t}</option>`).join('')}</select></label><button data-rules-go>Apply rules</button></div>${A.rulesNext ? '<p class="note">These rules start with the next match.</p>' : ''}`; })() : ''}
        ${d ? `<h3>HOST · ADMIN</h3><div class="row"><button data-pause="${d.paused ? 0 : 1}">${d.paused ? '▶ Resume match' : '⏸ Pause match'}</button><button data-restart>Restart round</button></div>
        <div class="row"><label>Player <select id="ar-specsel">${names().filter(n => !/^BOT /.test(n) && d.teams[key(n)] !== 'spec').map(n => `<option>${esc(n)}</option>`).join('')}</select></label><button data-spec>Move to spectator</button></div>
        <div class="row"><label>Next match map <select id="ar-nextsel"><option value="">Same map</option>${MAP_LIST.filter(m => m.kind === 'defuse' && mapOffered(m, userMapList().map(u => u.id))).map(({ id, ...m }) => `<option value="${id}"${id === A.nextMap ? ' selected' : ''}>${esc(m.name)}</option>`).join('')}</select></label><button data-next>Set</button></div>` : ''}` : '<p class="note">The host chooses the map, bots, difficulty, timers and reserve ammo (now ' + ((A.reserveMode === 'mags') ? 'Magazines' : 'Bullets') + (A.reserveModeNext !== undefined ? ', ' + (A.reserveModeNext === 'mags' ? 'Magazines' : 'Bullets') + ' from the next ' + (d ? 'round' : 'match') : '') + ').</p>'}
      ${(() => { const v = voice?.(); if (!v || !d || tab !== 'team') return ''; const mates = names().filter(n => key(n) !== me() && !/^BOT /.test(n) && d.teams[key(n)] === myTeam());
        return `<h3>TEAM VOICE</h3><div class="row"><button data-voice-toggle>${v.status === 'on' ? 'Turn voice off' : 'Turn voice on'}</button><small class="note">${v.status === 'on' ? 'Hold K to talk · team mates only' : v.status === 'error' ? esc(v.error) : !v.secure ? 'Needs a secure page: ' + esc(v.httpsHint()) : 'Off'}</small></div>${mates.length ? `<div class="row">${mates.map(n => `<button data-voice-mute="${esc(n)}" title="voice">${v.isMuted(n) ? '🔇 ' : '🔈 '}${esc(n)}</button><button data-text-mute="${esc(n)}" title="text chat">${comms?.()?.isTextMuted(n) ? '🚫💬' : '💬'}</button>`).join('')}</div>` : ''}`; })()}
      <div class="row">${report?.()?.last ? '<button data-report>📊 Last match report</button>' : ''}<button data-close>Close (M / Esc)</button></div>`;
    const R = $('ar-team'), act = async (a, after, got) => { const r = a ? await send(a) : got; if (r?.error) notify(r.error); else notify(typeof r === 'string' ? r : r?.message || 'Done'); after?.(r); if (teamOpen) drawTeam(); };
    R.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { teamTab = b.dataset.tab; drawTeam(); });
    const picked = r => { if (!r?.error) teamMenu(false); };   // (b6 UI: a side picked — T, CT, Auto-select or Spectate — closes the menu; M opens it again)
    R.querySelectorAll('[data-team]').forEach(b => b.onclick = () => b.dataset.team !== 'auto' ? act({ type: 'team', team: b.dataset.team }, picked)
      : Promise.resolve(send({ type: 'team', team: 'auto' })).catch(e => ({ error: e?.message || String(e) })).then(r => /Choose Terrorists, Counter-Terrorists or Spectator/.test(r?.error || '') ? act({ type: 'team', team: b.dataset.side }, picked) : act(null, picked, r)));   // (Auto: the host decides; a host from before 'auto' refuses it in its old words → the preview's side, as before)
    R.querySelectorAll('[data-knife]').forEach(b => b.onclick = () => act({ type: 'knife', knife: b.dataset.knife }));
    R.querySelectorAll('[data-knife-give]').forEach(b => b.onclick = () => act({ type: 'knife', knife: b.dataset.knifeGive, for: R.querySelector('#ar-knife-for').value }));
    skinsWire(R, act);
    R.querySelector('[data-ready]')?.addEventListener('click', e => act({ type: 'ready', ready: e.currentTarget.dataset.ready === '1' }));
    R.querySelector('[data-start-now]')?.addEventListener('click', () => act({ type: 'start-match' }, r => { if (!r?.error) teamMenu(false); }));
    R.querySelector('[data-map-go]')?.addEventListener('click', () => { const id = R.querySelector('#ar-mapsel').value; if (id === A.map && !confirm('Restart ' + ARENA_MAPS[id].name + '?')) return; act({ type: 'change-map', map: id }, r => { if (!r?.error) teamMenu(false); }); });
    R.querySelector('#ar-botteams')?.addEventListener('change', e => act({ type: 'settings', botTeams: e.currentTarget.value }));   // (host only: Bot teams Auto | Manual — arena-logic.js)
    R.querySelector('[data-botsplit-go]')?.addEventListener('click', () => act({ type: 'settings', botsT: +R.querySelector('#ar-bots-t').value, botsCT: +R.querySelector('#ar-bots-ct').value }));
    R.querySelectorAll('[data-move-bot]').forEach(b => b.onclick = () => act({ type: 'move-bot', name: b.dataset.moveBot }));
    R.querySelector('[data-bots-go]')?.addEventListener('click', () => act({ type: 'settings', bots: +R.querySelector('#ar-botn').value, difficulty: R.querySelector('#ar-botd').value }));
    R.querySelector('[data-timers-go]')?.addEventListener('click', () => { const w = R.querySelector('#ar-warm'), f = R.querySelector('#ar-freeze'); act({ type: 'settings', freeze: Math.max(0, Math.min(15, +f.value || 0)), ...(w.disabled ? {} : { warmup: +w.value }) }); });
    R.querySelector('#ar-reserve')?.addEventListener('change', e => act({ type: 'settings', reserve: e.currentTarget.value }));   // (v53 RESERVE: host only; the arena carries it to everyone)
    R.querySelector('#ar-preset')?.addEventListener('change', e => { if (e.currentTarget.value) act({ type: 'settings', preset: e.currentTarget.value }); });
    R.querySelector('[data-rules-go]')?.addEventListener('click', () => act({ type: 'settings', rules: { win: +R.querySelector('#ar-win').value, roundS: +R.querySelector('#ar-round').value, start: +R.querySelector('#ar-money0').value, max: +R.querySelector('#ar-moneymax').value, ff: R.querySelector('#ar-ff').checked, ot: R.querySelector('#ar-ot').value } }));
    R.querySelector('[data-pause]')?.addEventListener('click', e => { const on = e.currentTarget.dataset.pause === '1'; if (on && !confirm('Pause the match for everyone?')) return; act({ type: 'pause', on }); });
    R.querySelector('[data-restart]')?.addEventListener('click', () => { if (confirm('Restart this round for everyone? Kills and plants in it are undone.')) act({ type: 'restart-round' }); });
    R.querySelector('[data-spec]')?.addEventListener('click', () => { const n = R.querySelector('#ar-specsel').value; if (n && confirm('Move ' + n + ' to spectator?')) act({ type: 'move-spec', name: n }); });
    R.querySelector('[data-next]')?.addEventListener('click', () => act({ type: 'next-map', map: R.querySelector('#ar-nextsel').value }));
    R.querySelector('[data-voice-toggle]')?.addEventListener('click', async () => { const v = voice?.(); if (!v) return; if (v.status === 'on') v.disable(); else await v.enable(); if (teamOpen) drawTeam(); });
    R.querySelectorAll('[data-text-mute]').forEach(b => b.onclick = () => { const c = comms?.(), n = b.dataset.textMute; c?.muteText(n, !c.isTextMuted(n)); drawTeam(); });
    R.querySelectorAll('[data-voice-mute]').forEach(b => b.onclick = () => { const v = voice?.(), n = b.dataset.voiceMute; v?.mute(n, !v.isMuted(n)); drawTeam(); });
    R.querySelector('[data-report]')?.addEventListener('click', () => { teamMenu(false); report?.()?.show(); });
    R.querySelector('[data-close]').onclick = () => teamMenu(false);
    if (tab === 'team' && d) fillPortraits(R);
  }
  // ── CS2's team HUD (Defuse): the freeze-time equipment panel and the team mates' name tags ──────────────────────────
  // The panel (gd-team-loadout.js): your side only, in the freeze time and — the buy menu open — in buy time; ticked with
  // the HUD (5 Hz, and at once on a phase change), each row rebuilt only when its data changed. Made on the first Defuse round.
  let loPanel = null; const loPresent = new Map();
  function teamLoadout() { const d = D(); if (!loPanel) { if (!d) return; loPanel = createTeamLoadout({ art }); }
    const r = d?.round, ph = r?.phase, t = d?.teams?.[me()], show = !!d && (t === 't' || t === 'ct') && !buyOpen && ph === 'freeze';   // (b6 UI: CS2 shows the team mates' gear as pips on the buy menu's tiles, no panel over it)
    loPanel.update(g(), me(), show ? presentNow(loPresent) : loPresent, show, ph === 'freeze' ? 'FREEZE TIME' : 'BUY TIME', hostNow()); }
  // The tags (gd-team-tags.js): your LIVING team mates, from the bodies as multiplayer.js draws them (lan.models: their
  // interpolated feet), coloured as their radar dots; nothing for enemies, the dead, or while you are dead or watching
  // someone. Per frame, allocation-free: reused records, names → keys cached, the colours refreshed with the HUD (5 Hz).
  // lab.js's afterRender, when it calls ours, places them after the frame's own poses and camera; else update() does.
  let tags = null, tagsAfter = 0; const tagRec = Array.from({ length: TAG_MAX }, () => ({ name: '', color: '', hp: 100, x: 0, y: 0, z: 0, crouch: false })), tagKeys = new Map(), tagColor = new Map();
  const tagKey = n => { let k = tagKeys.get(n); if (k === undefined) { if (tagKeys.size > 64) tagKeys.clear(); k = key(n); tagKeys.set(n, k); } return k; };
  function tagColors() { tagColor.clear(); const t = D()?.teams; if (!t) return; let a = 0, b = 0; for (const k in t) { const s = t[k]; if (s === 't') tagColor.set(k, TEAM_COLORS[a++ % 5]); else if (s === 'ct') tagColor.set(k, TEAM_COLORS[b++ % 5]); } }   // (gd-radar.js: the n-th player of a side, in the host's join order)
  function teamTags() {
    const d = D(), C = g().combat, meK = kfKey || me(), mine = d?.teams?.[meK], cam = globalThis.__infra?.camera, now = hostNow();
    if (!d || (mine !== 't' && mine !== 'ct') || !cam || !lan.models || (C?.down?.[meK]?.until || 0) > now || watchedNow()) { tags?.hide(); return; }
    if (!tags) tags = createTeamTags();
    let n = 0; for (const m of lan.models.values()) { if (n >= TAG_MAX) break; if (!m?.g || m.activeVis === false || !m.pname) continue; const k = tagKey(m.pname); if (k === meK || d.teams[k] !== mine || (C.down?.[k]?.until || 0) > now) continue;
      const r = tagRec[n++], q = m.g.position; r.name = m.pname; r.color = tagColor.get(k) || TEAM_COLORS[0]; r.hp = C.hp?.[k] ?? 100; r.x = q.x; r.y = q.y; r.z = q.z; r.crouch = !!m.crouch; }
    tags.update(cam, tagRec, n);
  }
  // Lobby panel (LAN, before the match): mode + map confirmed by the room, countdown, who joined (team, ready,
  // connection), why it is waiting, and how friends join. Left side, clear of the top bar and the crosshair.
  let lobbyKey = '';
  function lobbyPanel() {
    const A = g().arena, L = A?.lobby && !A.lobby.started ? A.lobby : null; if (!L) { if (!$('ar-lobby').hidden) $('ar-lobby').hidden = true; lobbyKey = ''; return; }
    const d = D(), left = Math.max(0, Math.ceil((L.until - hostNow()) / 1000)), inv = invite?.(), people = names().filter(n => !/^BOT /.test(n)), bots = A.bots.length;
    const k = [left, A.warmupS, A.freezeMs, !!D()?.paused, d?.botTeams, L.note, JSON.stringify(L.ready), people.join(), bots, d ? JSON.stringify(d.teams) : '', (lan.players || []).map(p => p.pose?.ping).join(), !!inv].join('|'); if (k === lobbyKey) return; lobbyKey = k;
    const rdy = people.filter(n => L.ready[key(n)]).length;   // (ready count always in the clock line: with 10 at 720p the list may be compact or cut, never silently)
    $('ar-lobby').hidden = false; $('ar-lobby').innerHTML = `<b>LOBBY · ${A.kind === 'defuse' ? 'DEFUSE' : 'DEATHMATCH'} · ${esc(ARENA_MAPS[A.map].name)}</b><div class="clock">Match starts in ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}<small><b>${rdy}</b>/${people.length} ready</small></div><small>Warmup ${A.warmupS ?? 120} s · freeze time ${Math.round((A.freezeMs ?? 15000) / 1000)} s per round${d?.paused ? ' · <b>paused</b>' : ''}</small>${L.note ? `<div class="warn">${esc(L.note)}</div>` : ''}
      <ul>${people.map(n => { const t = d?.teams[key(n)], p = ping(n), r = L.ready[key(n)], mine = key(n) === me(); return `<li class="p ${t || ''}${mine ? ' me' : ''}"${r ? ' data-ready="1"' : ''}><span>${esc(n)}${mine ? ' (you)' : ''}</span><small><i class="x">${t === 't' ? 'T' : t === 'ct' ? 'CT' : t === 'spec' ? 'SPEC' : ''} · </i>${r ? '<b class="ok">✓ ready</b>' : 'not ready'}${p === 'left' ? ' · disconnected' : `<i class="x"> · ${p}</i>`}</small></li>`; }).join('')}${bots ? `<li class="bots"><span>🤖 ${bots} bot${bots > 1 ? 's' : ''}</span><small>${A.difficulty}${d ? ' · T ' + A.bots.filter(b => d.teams[key(b.name)] === 't').length + ' / CT ' + A.bots.filter(b => d.teams[key(b.name)] === 'ct').length + (d.botTeams === 'manual' ? ' · manual' : '') : ''}</small></li>` : ''}</ul>
      ${inv ? `<div class="join">Friends join: ${inv.addrs.map(esc).join(' or ') || 'this computer\u2019s address'}<br>passcode <b>${esc(inv.code)}</b></div>` : ''}<small>M: team · ready${lan.canManageWorld ? ' · start now · map · bots' : ''} · warmup: no damage</small>`; lobbyFit();
  }
  // The lobby sits between the radar and the health corner, so at 1280×720 a 10-player list can't take its natural height
  // (GDUI-17). Fit it instead of clipping it silently: first compact (two columns, team/ping dropped — the name colour
  // carries the team), then, if still too tall, the last rows (never your own) fold into one "+N more · M ready" row.
  // Runs only when the panel is rewritten (≤ once a second), so the layout reads here never touch a frame.
  function lobbyFit() {
    const box = $('ar-lobby'), ul = box.querySelector('ul'); box.classList.remove('compact'); if (!ul || ul.scrollHeight <= ul.clientHeight + 1) return 0;
    box.classList.add('compact'); if (ul.scrollHeight <= ul.clientHeight + 1) return 0;
    const rows = [...ul.querySelectorAll('li.p:not(.me)')], more = document.createElement('li'); more.className = 'more'; ul.append(more); let cut = 0, rdy = 0;
    while (cut < rows.length && ul.scrollHeight > ul.clientHeight + 1) { const r = rows[rows.length - 1 - cut++]; r.hidden = true; if (r.dataset.ready) rdy++; more.textContent = `+${cut} more · ${rdy} of them ready`; }
    return cut;
  }
  function hud() {
    if (D()) return defuseHud();
    if (!$('ar-rp').hidden) $('ar-rp').hidden = true;   // (Deathmatch: no win panel)
    const A = g().arena, C = g().combat || {}, left = Math.max(0, A.endsAt - hostNow()), mm = Math.floor(left / 60000), ss = String(Math.floor(left / 1000) % 60).padStart(2, '0');
    const top = Object.entries(C.kills || {}).sort((a, b) => b[1] - a[1])[0], mine = C.kills?.[me()] || 0;
    shown($('ar-top'), `<span><small>KILLS</small> ${mine}</span><span>${A.practice ? 'PRACTICE' + practiceClock(A.practice) : mm + ':' + ss}</span><span><small>LEADER</small> ${top ? esc(C.names?.[top[0]] || top[0]) + ' ' + top[1] : '—'}</span>`);
    const feed = (C.feed || []).filter(f => hostNow() - f.at < 7000), fk = feed.map(f => f.at).join();
    if (fk !== feedKey) { feedKey = fk; deathSounds(feed); $('ar-feed').innerHTML = feed.slice().reverse().map(f => feedLine(f, key(f.by) === me() || key(f.target) === me(), '', '', A.knives?.[key(f.by)])).join(''); }
    $('ar-over').hidden = !A.over; if (A.over) $('ar-over').innerHTML = `MATCH OVER<small>${A.over.winner ? 'Winner: ' + esc(A.over.winner) : 'No kills'} · next match in ${Math.max(0, Math.ceil((A.over.at + 12000 - hostNow()) / 1000))} s</small>`;
    if (boardOpen) scoreboard(true);
  }
  // Dropped items: drawn lying on their largest face, on the floor by their own bounds (groundRest); rebuilt only when the list changes (no per-frame work).
  const groundMeshes = new Map(); let groundSrev = -1, groundKey = -1, pickAt = 0; const tried = new Map();
  // (b5 DROP: it.tn = [nx, nz], the floor's tilt under it — stairs, a slope: the lying pose turned onto that plane and
// lifted along its normal, so it lies on the floor there rather than level with an end in the air or in the step)
// b12 DROP: the host's rest pose in 3D (it.q: which face, turned however it landed, on the floor's tilt) — lifted along the
// floor's normal by this model's own lowest point in that pose (its unturned box: groundRest c / hs; the host's shape's
// rest faces and can axis). Older rooms (no it.q): the largest-face pose at it.yaw, as before.
const shapeOf = item => { const r = groundRest(item); if (r.shape) return r.shape; const S = restShape(item, weaponById(item)?.kind); return r.shape = r.c && r.hs ? { c: r.c, h: r.hs, ax: S.ax, cyl: S.cyl } : S; };
const RQ = [0, 0, 0, 1], RN = [0, 1, 0], UP3 = [0, 1, 0];
let QT = null; const restOn = (m, it) => { if (Array.isArray(it.q) && it.q.length === 4 && Number.isFinite(+it.oy)) { m.quaternion.set(+it.q[0] || 0, +it.q[1] || 0, +it.q[2] || 0, Number.isFinite(+it.q[3]) ? +it.q[3] : 1).normalize(); m.position.set(+it.x, +it.oy, +it.z); return; }   /* (b13 GUN DROP: the host's rigid body as it came to rest — its origin and pose exactly, nothing re-derived here) */
  if (Array.isArray(it.q) && it.q.length === 4) { const tn = it.tn, nx = tn ? +tn[0] || 0 : 0, nz = tn ? +tn[1] || 0 : 0, ny = Math.sqrt(Math.max(0, 1 - nx * nx - nz * nz));
    m.quaternion.set(+it.q[0] || 0, +it.q[1] || 0, +it.q[2] || 0, Number.isFinite(+it.q[3]) ? +it.q[3] : 1).normalize(); RQ[0] = m.quaternion.x; RQ[1] = m.quaternion.y; RQ[2] = m.quaternion.z; RQ[3] = m.quaternion.w; RN[0] = nx; RN[1] = ny; RN[2] = nz;
    const l = liftOf(shapeOf(it.item), RQ, RN); m.position.set(it.x + nx * l, (it.y || 0) + ny * l, it.z + nz * l); return; }
  const r = groundRest(it.item); m.rotation.set(r.x, it.yaw || 0, r.z, 'YXZ'); const tn = it.tn, nx = tn ? +tn[0] || 0 : 0, nz = tn ? +tn[1] || 0 : 0;
  if (!nx && !nz) { m.position.set(it.x, (it.y || 0) + r.lift, it.z); return; }
  const ny = Math.sqrt(Math.max(0, 1 - nx * nx - nz * nz)); QT ??= m.quaternion.clone(); { const w = 1 + ny, L = Math.hypot(w, nz, nx) || 1; QT.set(nz / L, 0, -nx / L, w / L); } m.quaternion.premultiply(QT);   // (up → n: about up × n)
  m.position.set(it.x + nx * r.lift, (it.y || 0) + ny * r.lift, it.z + nz * r.lift); };
  function drawGround() {
    const list = g().combat?.ground || [], k = (g().combat?.groundSeq || 0) * 1000 + list.length, sr = g().arena?.srev ?? 0;
    if (sr !== groundSrev) { groundSrev = sr; for (const it of list) { const m = groundMeshes.get(it.id); if (!m) continue; const s = groundSkin(g().arena, it); if (s !== m.userData.skin) { m.userData.skin = s; skinObject(m, s); } } }   // (the owner's skin changed: the room's srev, never polled per object)
    if (k === groundKey) return; groundKey = k;
    const live = new Set(list.map(it => it.id));
    for (const [id, m] of groundMeshes) if (!live.has(id)) { unskinObject(m); m.removeFromParent(); groundMeshes.delete(id); }   // (its painted copies released: the last user frees them)
    for (const it of list) if (!groundMeshes.has(it.id)) { const m = weaponModel(it.item, 1); m.userData.ground = true; m.userData.gid = it.id; restOn(m, it); const sk = groundSkin(g().arena, it); m.userData.skin = sk; if (sk) skinObject(m, sk);   /* (a dropped gun keeps its owner's skin, CS2: skins.js groundSkin; shared painted copies) */ gunMode(m, it.item, it.wm === 0 ? 0 : 1);   /* (1.9.2 stage 2 gap fix: a USP-S / M4A1-S dropped with its silencer off lies without it — arena-logic it.wm) */ scene.group.add(m); groundMeshes.set(it.id, m);
      // Tossed (a drop, a body's gun): it flies there first — the host's own flight replayed, landing where it lies.
      if (it.fly?.b && hostNow() - it.at < it.fly.ms) { const f = it.fly; flying.push({ m, it, bd: true, sim: null, run: Math.max(0, (hostNow() - it.at) / 1000), heard: 0, P: { x: 0, y: 0, z: 0, q: [0, 0, 0, 1] } }); flyBody(flying[flying.length - 1], 0); }   // (b13 GUN DROP: the host's rigid-body flight — replayed, landing exactly in the host's pose)
      else if (it.fly && hostNow() - it.at < it.fly.ms + 600) { const f = it.fly; flying.push({ m, it, g: tossState(f, true) /* the host's toss as a copy (arena-nades tossState: its bounce too; view: never switching a pane off in this client's collision — the host breaks it in the map state; the panes it broke slow this copy as they did) */, t: 0, run: Math.min(f.ms / 1000, Math.max(0, (hostNow() - it.at) / 1000)), landed: false, p: new Float64Array(6), started: false, t1: null, sp: Array.isArray(f.sp) ? { x: +f.sp[0] || 0, y: +f.sp[1] || 0, z: +f.sp[2] || 0 } : dropSpin(it.id) /* (b9: a knocked item's own spin, gd-drop-knock.js) */, b0: f.k ? groundRest(it.item) : null /* (b9: knocked where it lay — its tumble starts from its lying pose) */, w: Number.isFinite(+f.w) ? +f.w : Math.atan2(-(+f.vx || 0), -(+f.vz || 0)), qs: tumbleStart(f, restShape(it.item, weaponById(it.item)?.kind)), qa: [0, 0, 0, 1] /* (b12 DROP: the tumble's start — the gun as it leaves the hand, or as it lay when knocked) */ }); m.position.set(f.x, f.y, f.z); m.rotation.set(0, Number.isFinite(+f.w) ? +f.w : it.yaw || 0, 0, 'YXZ'); } }   // (run: from the host's moment of the toss — on the host's clock, not when this screen heard of it)
    { let c4 = null; for (const it of list) if (it.item === 'c4') { c4 = it; break; } bombLights.dropped(c4 ? groundMeshes.get(c4.id) || null : null, c4?.at); }   // (v53 DETAILS: a dropped bomb blinks CS2's yellow from the host's drop moment — only when the list changes)
  }
  // Guns in the air (tossed): stepped like the host stepped them (TOSS_DT, 32 a second), drawn every frame between the
  // last two steps (phys-smooth.js replay: the parabola itself between bounces) on the frame's own dt — v51 drew each
  // 1/32 s step as it came, so a dropped gun or the bomb stood still 1 frame in 2 at 60 Hz and 3–4 in 5 at 144 Hz;
  // spinning as they go; a clatter where they land.
  const flying = [], FLY_AT = { x: 0, y: 0, z: 0 }; let flyAt = 0, flyF = null;
  const tossStep = (G0, h) => { const hit = stepNade(G0, scene.boxes, scene.bounds, h), F = flyF; if (hit && F && F.t1 === null) F.t1 = F.t + h;   /* (the first touch: the tumble dies down from here — the host's t1 too) */ if (hit && F && !F.landed && (F.landed = true) && !F.it.fly.q) { const at = { x: G0.x, y: G0.y, z: G0.z }, k = weaponById(F.it.item)?.kind; if (!gdPlay(F.it.item === 'c4' ? 'c4.drop' : k === 'pistol' ? 'item.drop.pistol' : 'item.drop', { at })) recFx('bounce', { at, volume: .5, rate: .7, kind: 'effect' }); } };   // (CS2's weapon impact where it lands)
  // b12 DROP: the topple — from the pose it touched down in (where the tumble left it) to the host's rest pose, about its
  // lowest point (the contact edge) along gd-drop-phys toppleCurve (gravity tips it, a short rock as its face slaps down);
  // its lowest point kept on the floor all the way. Once per landing: the two poses, the curve (a few dozen samples).
  function toppleStart(F) { const m = F.m, it = F.it, S = shapeOf(it.item), qa = [m.quaternion.x, m.quaternion.y, m.quaternion.z, m.quaternion.w];
    restOn(m, it); const q1 = [m.quaternion.x, m.quaternion.y, m.quaternion.z, m.quaternion.w], p1 = [m.position.x, m.position.y, m.position.z];
    const R = qMul(q1, qConj(qa)); if (R[3] < 0) for (let k = 0; k < 4; k++) R[k] = -R[k]; const ang = 2 * Math.acos(Math.min(1, R[3])), uL = Math.hypot(R[0], R[1], R[2]), u = uL > 1e-9 ? [R[0] / uL, R[1] / uL, R[2] / uL] : [1, 0, 0];
    const P = lowPoint(S, qa), cm = qRot(qa, S.c), rx = cm[0] - P[0], ry = cm[1] - P[1], rz = cm[2] - P[2], ell = Math.max(.2, Math.hypot(rx, ry, rz)), phi0 = Math.acos(Math.max(-1, Math.min(1, ry / ell)));
    const curve = toppleCurve(ang, phi0, ell, Math.hypot(F.sp.x, F.sp.y, F.sp.z) * DROP.landSpin), p0 = [FLY_AT.x, Math.max(FLY_AT.y, (it.y || 0) + liftOf(S, qa, UP3)), FLY_AT.z], RP = qRot(R, P), fy = it.y || 0;   /* (b12 review: from where the flight drew it — lifted clear of the floor) */
    F.tp = { S, qa, q1, p1, u, ang, P, curve, p0, rx: p1[0] - (p0[0] + P[0] - RP[0]), rz: p1[2] - (p0[2] + P[2] - RP[2]), y0: p0[1] - (fy + liftOf(S, qa, UP3)), y1: p1[1] - (fy + liftOf(S, q1, UP3)), fy, t: 0, end: (curve.length - 1) * TOPPLE_DT, R: [0, 0, 0, 1], q: [0, 0, 0, 1], v: [0, 0, 0] };
    m.quaternion.set(qa[0], qa[1], qa[2], qa[3]); m.position.set(p0[0], p0[1], p0[2]); }
  function toppleStep(F, dt) { const T = F.tp, m = F.m; T.t += dt;
    if (T.t >= T.end) { m.quaternion.set(T.q1[0], T.q1[1], T.q1[2], T.q1[3]); m.position.set(T.p1[0], T.p1[1], T.p1[2]); return true; }
    const th = toppleAt(T.curve, T.t), k = T.ang > 1e-6 ? th / T.ang : 1; qAxis(T.u[0], T.u[1], T.u[2], th, T.R); qMul(T.R, T.qa, T.q); m.quaternion.set(T.q[0], T.q[1], T.q[2], T.q[3]); qRot(T.R, T.P, T.v);
    m.position.set(T.p0[0] + T.P[0] - T.v[0] + T.rx * k, T.fy + liftOf(T.S, T.q, UP3) + T.y1 * k + T.y0 * Math.max(0, 1 - T.t / .06), T.p0[2] + T.P[2] - T.v[2] + T.rz * k); return false; }
  // b13 GUN DROP — a dropped item's flight as the host ran it (gd-drop-body.js dropSim on this page's copy of the map and the
  // items it was tossed among, fly.on): stepped as the clock goes (a few steps ahead, at most BODY_CATCH a frame — a page
  // that first sees it late catches up over a few frames, never the whole flight in one), drawn between steps; its last
  // quarter second eases onto the host's own rest pose (it.oy / it.q: the same numbers — a copy whose map differs a little,
  // a door, lands exactly there all the same). CS2's weapon impact sound at each hard touch (the host's run has them too).
  const BODY_CATCH = 24, BODY_AHEAD = .3, BODY_EASE = .25, BQ = [0, 0, 0, 1], BQ2 = [0, 0, 0, 1];
  function flyBody(F, dt) { const it = F.it, f = it.fly, m = F.m; if (!m.parent) return true; F.run += dt; const T = f.ms / 1000;
    if (!F.sim) { const kindOf = id => weaponById(id)?.kind; try { F.sim = dropSim(wetWorld(scene.boxes, scene.bounds), bodyDef(it.item, kindOf(it.item)), bodyStart(f), Array.isArray(f.on) && f.on.length ? itemBoxes(g().combat?.ground, f.on, kindOf) : null); } catch { restOn(m, it); return true; } }
    const S = F.sim, want = Math.ceil(Math.min(T, F.run + BODY_AHEAD) / BODY.dt) + 1, cap = S.n ? BODY_CATCH : want; let k = 0; while (!S.done && S.n < want && k < cap) { S.advance(1); k++; }   // (first seen mid-flight: caught up at once — a late page's one-off)
    if (F.run >= T || (S.done && F.run >= S.n * BODY.dt)) { restOn(m, it); return true; }
    if (F.run > (S.n + 1) * BODY.dt) { restOn(m, it); return false; }   // (behind the clock — a long frame: shown where it will lie until the steps catch up)
    const P = poseAt(S, Math.min(F.run, S.n * BODY.dt), F.P), e = S.done ? Math.max(0, Math.min(1, (F.run - (T - BODY_EASE)) / BODY_EASE)) : 0;
    if (e > 0) { if (!F.end) { const E = poseAt(S, S.n * BODY.dt, { x: 0, y: 0, z: 0, q: [0, 0, 0, 1] }), hq = [+it.q[0] || 0, +it.q[1] || 0, +it.q[2] || 0, Number.isFinite(+it.q[3]) ? +it.q[3] : 1]; F.end = { dx: +it.x - E.x, dy: +it.oy - E.y, dz: +it.z - E.z, c: qMul(hq, qConj(E.q)) }; if (F.end.c[3] < 0) for (let j = 0; j < 4; j++) F.end.c[j] = -F.end.c[j]; }
      const s = e * e * (3 - 2 * e), C = F.end; P.x += C.dx * s; P.y += C.dy * s; P.z += C.dz * s; const ang = 2 * Math.acos(Math.min(1, C.c[3])), L = Math.hypot(C.c[0], C.c[1], C.c[2]); if (L > 1e-9 && ang > 1e-9) { qAxis(C.c[0] / L, C.c[1] / L, C.c[2] / L, ang * s, BQ); qMul(BQ, P.q, BQ2); P.q[0] = BQ2[0]; P.q[1] = BQ2[1]; P.q[2] = BQ2[2]; P.q[3] = BQ2[3]; } }
    m.position.set(P.x, P.y, P.z); m.quaternion.set(P.q[0], P.q[1], P.q[2], P.q[3]);
    // the impacts (CS2's weapon / bomb drop sound where it hits: the first at full, the later ones by how hard)
    const H = S.hits; while (F.heard < H.length && H[F.heard][0] <= F.run) { const hh = H[F.heard++]; if (f.q) continue; const at = { x: P.x, y: P.y, z: P.z }, kd = weaponById(it.item)?.kind, gain = F.heard === 1 ? 1 : Math.max(.15, Math.min(1, hh[1] / H[0][1]));
      if (!gdPlay(it.item === 'c4' ? 'c4.drop' : kd === 'pistol' ? 'item.drop.pistol' : 'item.drop', { at, gain })) recFx('bounce', { at, volume: .5 * gain, rate: .7, kind: 'effect' }); }
    // (b13 water: where it went into CS2's water — a splash and Physics.WaterSplash; under it, it sinks: gd-drop-body.js)
    const SPL = S.splash; if (SPL && !F.splashed && SPL[0] <= F.run) { F.splashed = true; if (!f.q) waterDrop(SPL[1], SPL[2], SPL[3], SPL[4] / HU_W); }
    return false; }
  function flyGround(dtIn) { const t = performance.now(), dt = Number.isFinite(dtIn) ? Math.min(.1, Math.max(0, dtIn)) : flyAt ? Math.min(.1, (t - flyAt) / 1000) : 0; flyAt = t; for (let i = flying.length - 1; i >= 0; i--) { const F = flying[i]; if (F.bd) { if (flyBody(F, dt)) flying.splice(i, 1); continue; } F.run += dt;
      const end = F.it.fly.ms / 1000; flyF = F; replay(F, TOSS_DT, F.run, tossStep, FLY_AT, end, TOSS_GRAVITY); flyF = null;
      // (come to rest: settling from the start of its last step — the arc in drawn under the settle — not after it: it lay still up to a step, 7 frames at 240 Hz, then moved again)
      const done = (F.g.rest && F.run >= F.t - TOSS_DT) || (F.t >= end - 1e-9 && F.run >= F.t) || !F.m.parent;
      if (done && !F.m.parent) { flying.splice(i, 1); continue; }
      // Down: it settles into its resting pose over 150 ms (turned and lowered from how it slid in — it used to snap in one frame). (once per landing: its two poses)
      if (done && Array.isArray(F.it.q)) { if (!F.tp) toppleStart(F); if (toppleStep(F, dt)) flying.splice(i, 1); continue; }   // (b12 DROP: down in its tumble's pose, it tips over onto a face — the host's rest pose)
      if (done) { if (!F.q1) { F.q0 = F.m.quaternion.clone(); F.p0 = F.m.position.clone(); restOn(F.m, F.it); F.q1 = F.m.quaternion.clone(); F.p1 = F.m.position.clone(); F.s = 0; }
        if (F.g.rest) F.p0.set(FLY_AT.x, FLY_AT.y, FLY_AT.z);   // (from where the replay draws it: its last arc, then lying)
        F.s = Math.min(1, F.s + dt / .15); const e = F.s * F.s * (3 - 2 * F.s); F.m.quaternion.slerpQuaternions(F.q0, F.q1, e); F.m.position.lerpVectors(F.p0, F.p1, e); if (F.s >= 1) flying.splice(i, 1); continue; }
      F.m.position.set(FLY_AT.x, FLY_AT.y, FLY_AT.z); { const tau = spinTime(F.run, Number.isFinite(+F.it.fly.t1) ? +F.it.fly.t1 : F.t1 === null ? Infinity : F.t1); tumbleQuat(F.qa, F.qs, F.sp, tau); F.m.quaternion.set(F.qa[0], F.qa[1], F.qa[2], F.qa[3]); if (Array.isArray(F.it.q)) { const ly = (F.it.y || 0) + liftOf(shapeOf(F.it.item), F.qa, UP3); if (F.m.position.y < ly) F.m.position.y = ly; }   /* (b12 review: the toss is a point 0.35 over the floor — its turned body kept above the floor it comes to rest on, so an end never sinks into the ground on a bounce or the skid, and the topple starts where it is drawn: no pop up) */ /* (b12 DROP: a free 3D tumble — one constant spin about the body's own axis, all three at once, the same on the host) */ } } }   // (b5 DROP: CS2's tumble from the hand — ≈ 200°/s each way (Weapon_Drop's angular impulse), most of it gone at the first touch; it used to spin 9 rad/s end over end, CS 1.6's look)
  const nearest = (r, filter = () => true) => { const at = where(); if (!at) return null; let best = null, bd = r; for (const it of g().combat?.ground || []) { const d = Math.hypot(it.x - at.x, it.z - at.z); if (d < bd && filter(it)) { bd = d; best = it; } } return best; };
  // Walking over an item whose slot is empty picks it up (checked 6×/s).
  // Not right after a drop (as CS2: the gun you let go is not taken straight back — dropped by a wall it lands at your feet).
  let pickPause = 0;
  function autoPick() {
    if (isDownNow(name()) || Date.now() < pickPause) return; const l = g().arena.loadout?.[me()] || {}, free = s => walkSlotFree(s, l);   // (b6 UI, CS2: a walk-over fills an EMPTY slot only — never a swap)   // (b5 DROP: a Zeus x27 into an empty Zeus slot; grenades and the bomb: the host's own walk-over takes them)
    const now = hostNow(), it = nearest(3.2, it => slotOf(it.item) && free(slotOf(it.item)) && now - it.at >= Math.max(300, it.fly?.ms || 0) && (tried.get(it.id) || 0) < Date.now()); if (!it) return;   // (landed only: the host refuses a walk-over of a flying gun — no request, no 1.5 s 'tried' wait after it lands)
    tried.set(it.id, Date.now() + 1500); send({ type: 'pickup', id: it.id, walk: true }).then(r => { const m = typeof r === 'string' ? r : r?.message; if (/not landed/i.test(r?.error || '')) tried.set(it.id, Date.now() + 160); if (m && !r?.error) {   /* (host clock a little behind ours: asked again on the next check, not 1.5 s later) */ notify(m); setAmmo?.(it.item, it.ammo); } });
  }
  // G: drop the gun in hand (not the knife), then hold the next one.
  async function drop() {
    const id = current(), slot = slotOf(id); if (!slot) { notify('You can\u2019t drop the knife'); return; }
    pickPause = Date.now() + 1500; const at = where(), am = aim() || {}, r = await send({ type: 'drop', slot, kind: id, x: at?.x, z: at?.z, y: feet(), yaw: yaw(), dx: am.dx, dy: am.dy, dz: am.dz, vx: am.vx, vy: am.vy, vz: am.vz }); /* (b5 DROP: your view and your velocity — a jump-throw carries your jump; the host clamps them) */ if (r?.error) { notify(r.error); return; } if (slot !== 'nades') setAmmo?.(id, null);
    if (slot === 'nades' && arenaArsenalOf(g(), name()).includes(id)) return;   // another of the same grenade stays in hand
    const own = arenaArsenalOf(g(), name()); equip(own.find(w => w !== id) || own[own.length - 1]);
  }
  // (b6 UI) The item the crosshair is on (gd-pickup-aim.js: the host's own aim test — CS2's use range from the eye, the
  // item's size as seen from you), not the nearest: E takes that one (use: 1, your view — arena-logic.js judges it).
  const AIM_O = { now: 0, ok: it => !!slotOf(it.item), mine: '', keyOf: key }, NO_LOAD = {};
  function lookedAt() { const at = where(); if (!at) return null; AIM_O.now = hostNow(); AIM_O.mine = me(); return aimedItem(g().combat?.ground, at, lookDir(), AIM_O); }
  const verbOf = it => pickupVerb(it, slotOf(it.item), g().arena.loadout?.[me()] || NO_LOAD, myTeam(), nadeRefusal, !!D()?.kits?.[me()]);
  // E: pick up the item you aim at; a full slot's gun is swapped out (the host tosses it). Not one you cannot take (CS2 shows its name only).
  async function use() { const it = lookedAt(); if (!it || verbOf(it) === 'lookat') return false; await pickUp(it, true); return true; }
  const skinRarity = s => !s || s.finish === 'none' || isCs2(s) ? 'default' : FINISHES[s.finish]?.rarity || 'default';   // (a CS2 kit's grade is not in GD's catalogue: the stock colour — L)
  // "E · AK-47 · 24 / 90" under the crosshair when a pickup is in reach.
  let lookKey = '';
  // CS2's bot takeover: dead in a Defuse round, watching a living bot of your side that may be taken (the host's rules,
  // arena-defuse.js takeoverError, as far as this page can see them) — 'E · take control of BOT …'; E asks the host
  // (lab.js). While you control one: 'Controlling BOT …' over the HUD. Both 6× a second here, written only on a change.
  function takeoverBot() { const d = D(), r = d?.round, k = me(), A = g().arena; if (!d || !r || (r.phase !== 'live' && r.phase !== 'planted') || d.paused || d.matchOver || A?.practice || d.ctl?.[k] || r.tk?.[k] || !isDownNow(name())) return null;
    const wk = watchedNow(), t = d.teams?.[k]; if (!wk || (t !== 't' && t !== 'ct') || d.teams[wk] !== t || ctlKeyOf(d, wk) || r.plant?.by === wk || r.defuse?.by === wk) return null; if (r.tk) for (const x in r.tk) if (r.tk[x] === wk) return null;
    const L = A?.bots || []; for (let i = 0; i < L.length; i++) if (key(L[i].name) === wk) return isDownNow(L[i].name) ? null : L[i]; return null; }
  let ctlKey = '', promptKey = '', promptHTML = '';
  function lookPrompt() { { const c = D()?.ctl?.[me()], t = c ? 'Controlling ' + c.n : ''; if (t !== ctlKey) { ctlKey = t; $('ar-ctl').textContent = t; $('ar-ctl').hidden = !t; } }
    const tb = takeoverBot(); if (tb) { const text = 'E · take control of ' + tb.name; if (text !== lookKey) { lookKey = text; $('ar-look').textContent = text; $('ar-look').hidden = false; } return; }
    // (b6 UI) CS2's prompt (hudreticle #TargetID): "[E] Pick up AK-47 | Redline" / "[E] Swap for …" / the name alone.
    const it = !isDownNow(name()) && !buyOpen ? lookedAt() : null, w = it && (weaponById(it.item) || it.item === 'kit'); let text = '';   /* (b11 KIT: "[E] Pick up Defuse Kit") */
    if (w) { const vb = verbOf(it), pk = it.id + '|' + vb + '|' + (g().arena?.srev ?? 0); if (pk === promptKey) text = promptHTML; else { const sk = groundSkin(g().arena, it); promptKey = pk; text = promptHTML = pickupPromptHTML({ key: useKey(), verb: vb, name: itemTitle(it.item, sk), rarity: skinRarity(sk) }); } } else promptKey = '';   // (built only when the item, the verb or a skin changed)
    if (text !== lookKey) { lookKey = text; if (text) $('ar-look').innerHTML = text; $('ar-look').hidden = !text; } }

  // Defuse HUD: T score · clock · CT score, alive tiles (dead dimmed), money, banners, plant / defuse progress.
  let banner = '', bannerUntil = 0, lastPhase = '', lastN = 0, roundPanel = null, boomSeen = null;
  // The match stats: the host's own (a local match) or the copy the LAN host sent (frame.ms, multiplayer.js mergeGdFrame).
  const msNow = () => g().combat?.ms || matchStats(g());
  const show = (html, cls, ms) => { const b = $('ar-banner'); if (b.className !== cls) b.className = cls; if (b.__v !== html || b.hidden) { b.__v = html; b.innerHTML = html; } if (b.hidden) b.hidden = false; bannerUntil = hostNow() + ms; };   // (the match-over banner is re-shown 5× a second: written once)
  function defuseHud() {
    const d = D(), r = d.round, C = g().combat || {}, now = hostNow(), clk = Number.isFinite(d?.paused?.at) ? d.paused.at : now; if (!r) return;   // (the round's clocks are the host's)
    // (b15 roundtiming: clk — paused, every clock shown stands at the pause moment; the host moves each deadline on at resume)
    const clock = r.phase === 'freeze' ? r.freezeUntil - clk : r.phase === 'live' ? r.endsAt - clk : 0, t = Math.max(0, Math.ceil(clock / 1000));
    const L = g().arena?.lobby, wl = r.phase === 'warmup' && L && !L.started ? Math.max(0, Math.ceil((L.until - clk) / 1000)) : null;   // (warmup: its rounds have no clock — the lobby's countdown when there is one, never a frozen 0:00)
    // (round flow) between rounds: the next round's countdown (r.nextAt, arena-defuse.js — the host's round-end gap, plus
    // mp_halftime_duration before a side swap) and HALFTIME (r.half); a host without nextAt: the old dash.
    // (b15 roundtiming) the match's end: the countdown to the next match (d.matchOver.nextAt, CS2's mp_match_restart_delay).
    const nxAt = r.phase !== 'over' ? NaN : d.matchOver ? d.matchOver.nextAt : r.nextAt, nx = Number.isFinite(nxAt) ? Math.max(0, Math.ceil((nxAt - clk) / 1000)) : null;
    const mid = liveBomb(r) ? '<span style="color:#ff6060">💣</span>' : r.phase === 'over' ? (nx === null ? '<span>—</span>' : `<span>${d.matchOver ? '<small>NEW MATCH</small> ' : r.half ? '<small>HALFTIME</small> ' : '<small>NEXT</small> '}${Math.floor(nx / 60)}:${String(nx % 60).padStart(2, '0')}</span>`) : r.phase === 'warmup' ? `<span><small>WARMUP</small>${wl !== null ? ' ' + Math.floor(wl / 60) + ':' + String(wl % 60).padStart(2, '0') : ''}</span>` : `<span>${r.phase === 'freeze' ? '<small>BUY</small> ' : ''}${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}</span>`;
    shown($('ar-top'), `<span class="t"><small>T</small> ${d.score.t}</span>${mid}<span class="ct">${d.score.ct} <small>CT</small></span>`);
    const tiles = team => names().filter(n => d.teams[key(n)] === team).map(n => `<i class="${isDownNow(n) ? 'dead' : ''}" title="${esc(n)}"></i>`).join('');
    shown($('ar-alive'), `<div class="t">${tiles('t')}</div><div class="ct">${tiles('ct')}</div>`);
    shown($('ar-money'), '$ ' + (d.money?.[me()] ?? 800).toLocaleString('en-US'), true);
    // Banners when something happens.
    if (d.n !== lastN) { lastN = d.n; if (r.phase === 'freeze') show(`ROUND ${d.n}<small>${myTeam() === 'ct' ? 'Counter-Terrorist · defend A and B' : 'Terrorist · plant the bomb on A or B'}${d.bomb?.carrier === me() ? ' · you have the bomb (5)' : ''}</small>`, myTeam() || '', 3500); }
    if (r.phase !== lastPhase) { if (r.phase === 'planted') show('Bomb has been planted', 'bomb', 3500);   // (CS2: just that — no site, no red box)
      if (r.phase === 'over') $('ar-banner').hidden = true;   // (the round's end: the win panel below, CS2's — not a banner)
      if (r.phase === 'over' && r.reason === 'bomb' && r.planted && !r.boom) c4Wave.start({ ...r.planted, at: r.planted.explodeAt });   // (an older host: no r.boom)   // (b9: CS2's C4 explosion and its wave — gd-c4-wave-view.js; the fireball is explosion()'s)
      if (r.phase === 'over' && r.reason === 'defuse' && r.planted) gdPlay('c4.disarm.finish', { at: { x: r.planted.x, y: (r.planted.y ?? 0) + 1, z: r.planted.z }, key: 'c4df:' + d.n });   // (CS2's c4.disarmfinish where the bomb lies)
      if ((r.phase === 'freeze' || r.phase === 'warmup') && lastPhase) scene.physReset?.(); lastPhase = r.phase; }   // (a new round: the map's pots and cans back in place)
    if (r.boom && r.boom.at !== boomSeen) { boomSeen = r.boom.at; c4Wave.start(r.boom); }   // (b15 bombtick: the blast when it comes — at the round's end (reason bomb) or later, a bomb still ticking after a T elimination win)
    (roundPanel ??= createRoundPanel($('ar-rp'))).update(d, C, msNow(), me());   // (CS2's win panel: shown at the round's end, gone at the next freeze; written only when it changes)
    gdRoundSounds(d, myTeam(), now);   // (CS2's round start radio for your team and the round-end music — win / loss / the MVP's anthem — once per round, on the host's round state and clock: gd-sounds.js)
    if (d.matchOver) show(`MATCH OVER · ${!d.matchOver.winner ? 'DRAW' : d.matchOver.winner === 't' ? 'TERRORISTS WIN' : 'COUNTER-TERRORISTS WIN'}<small>${d.score.t} – ${d.score.ct} · ${Number.isFinite(d.matchOver.nextAt) ? 'new match in ' + Math.max(0, Math.ceil((d.matchOver.nextAt - clk) / 1000)) + ' s' : 'new match soon'}</small>`, 'over ' + (d.matchOver.winner || ''), 2000);   // (v53 HUD: 'over' — the one banner CS2's alert bar (gd-hud-alerts.js) leaves on screen)
    if (now > bannerUntil) $('ar-banner').hidden = true;
    // (the plant / defuse bar: progBar, every frame — set here at 5 Hz it stepped ~6 % of a plant at a time)
    const feed = (C.feed || []).filter(f => now - f.at < 7000), fk = feed.map(f => f.at).join(), col = n => d.teams[key(n)] === 'ct' ? '#8fc4ff' : '#ffc36b';
    if (fk !== feedKey) { feedKey = fk; deathSounds(feed); $('ar-feed').innerHTML = feed.slice().reverse().map(f => feedLine(f, key(f.by) === me() || key(f.target) === me(), col(f.by), col(f.target), g().arena?.knives?.[key(f.by)], d.teams[key(f.by)])).join(''); }
    $('ar-over').hidden = true; if (boardOpen) scoreboard(true);
  }
  // The planted bomb: its model, a blinking light and beeps that speed up (3D, everyone hears them).
  // Its beeps are scheduled on the host's clock from this bomb's own timer (GD-AUD-09): every client beeps at the same
  // host moments, a client's clock offset changes nothing, and a new plant (another explodeAt: the next round, a
  // rematch) restarts them — nothing carries over. CS2's beep: C4.PlantSound (c4_beep2, linear to silence at 1300 HU).
  // v53 DETAILS: drawn at CS2's own size (1×: CS2's planted_c4 is the same weapon_c4.vmdl as the carried and dropped bomb —
  // the install holds no other C4 mesh; weapon_c4_planted is only a pose), lying as a dropped one does (groundRest), was
  // 1.4×. Its light: CS2's c4_timer_light (red, one 0.5 s flash) with each beep; the beep's timing and its last-10-s files:
  // arena-defuse.js C4_BEEP (the timing UNVERIFIED for CS2), C4.10Seconds once at 10 s left. A dropped bomb's yellow
  // blink (c4_timer_light_dropped, C4.LightFlash): drawGround hangs it on the ground C4, timed from the host's drop.
  // (v53 DETAILS final: the beeps and flashes run on the host's schedule from the plant time — arena-defuse.js beepFrom — so
  // every computer beeps and flashes at the same host instants; the bomb lies along its planter's yaw (the host's
  // r.planted.yaw); C4.ExplodeTriggerTrip and C4.ExplodeWarning once each near the end: C4_END, UNVERIFIED timing.)
  // (v53 DETAILS final 2: the frame's schedule is arena-defuse.js bombStep — a host pause stands the bomb's clock still
  // (no beeps, flashes or end sounds while the host's bomb is frozen; the lights held at the pause), a resume replays
  // nothing, a late joiner doesn't hear a once-per-bomb sound already past. Every bomb sound is placed CS2's
  // position_offset 20 HU above the bomb (game_sounds_weapons.vsndevts: C4.PlantSound / B, _10sec, 10Seconds,
  // ExplodeTriggerTrip, ExplodeWarning, LightFlash — all [0, 0, 20]); was 1 unit (6.5 HU) and none for the chirp.)
  let bombObj = null, lightsHeld = null; const BEEP_AT = { x: 0, y: 0, z: 0 }, BOMB_ST = bombState(), SND_UP = 20 * 2.54 / 16.5;   // (SND_UP: 20 HU in game units)
  const FLASH_AT = { x: 0, y: 0, z: 0 }, FLASH_OPTS = { at: FLASH_AT, src: 'c4', tvolT: 0 };   // (reused: nothing made per flash; tvolT: gd-sounds.js C4.LightFlash's curve input)
  const c4Wave = createC4WaveView({ group: scene.group, hostNow, me: () => me(), game: g, explosion });   // (b9)
  const bombLights = createBombLights({ scene: scene.group, hostNow, play: (m, sinceMs) => { const e = m.matrixWorld.elements; FLASH_AT.x = e[12]; FLASH_AT.y = e[13] + SND_UP; FLASH_AT.z = e[14]; FLASH_OPTS.tvolT = sinceMs / 1000; gdPlay('c4.flash', FLASH_OPTS); } });
  function bombView(p) {
    { const pa = D()?.paused?.at, ph = Number.isFinite(pa) ? pa : null; if (ph !== lightsHeld) { lightsHeld = ph; bombLights.hold(ph); } }   // (paused: both bomb lights drawn at the pause moment)
    if (!p) { if (bombObj) { bombLights.planted(null); bombObj.removeFromParent(); bombObj = null; } bombStep(BOMB_ST, null, 0); return; }
    if (!bombObj) { bombObj = weaponModel('c4', 1); bombObj.userData.ground = true; const r = groundRest('c4'); bombObj.rotation.set(r.x, Number.isFinite(p.yaw) ? p.yaw : 0, r.z, 'YXZ'); bombObj.position.set(p.x, (p.y || 0) + r.lift, p.z); scene.group.add(bombObj); bombLights.planted(bombObj); }
    const ev = bombStep(BOMB_ST, p, hostNow(), lightsHeld); if (!ev) return;
    BEEP_AT.x = p.x; BEEP_AT.y = (p.y || 0) + SND_UP; BEEP_AT.z = p.z;
    if (ev & BOMB_EV.TEN) gdPlay('c4.warn', BEEP_OPTS);   // (C4.10Seconds: once, as the beep changes)
    if (ev & BOMB_EV.TRIP) gdPlay('c4.trip', BEEP_OPTS); if (ev & BOMB_EV.WARN) gdPlay('c4.explodewarn', BEEP_OPTS);   // (the last second: the trigger's click, then the warning — once each per bomb)
    if (ev & BOMB_EV.BEEP) { const bl = BOMB_ST.left; bombLights.beep(BOMB_ST.at); if (!gdPlay(beepEvent(bl), BEEP_OPTS)) beep(BEEP_AT, bl < 10000 ? 1.25 : 1); }   // (the flash at the beep's own host instant)
  }
  const BEEP_OPTS = { at: BEEP_AT, src: 'c4' };
  // Someone planting or defusing (CS2): everyone near hears it where it happens — the case armed and its keypad beeps
  // round the site while it's planted, a defuse's snips and clicks close to the bomb.
  let plantSeen = 0, plantBeepAt = 0, plantKeyN = 0, defuseSeen = 0, defuseClickAt = 0, defuseSndAt = -1e9, quietSeen = 0, sparkSeen = null; const PLANT_AT = { x: 0, y: 0, z: 0 }, DEFUSE_AT = { x: 0, y: 0, z: 0 }, SPARK_AT = { x: 0, y: 0, z: 0 }, sparkLog = [];   // (sparkLog: b14 defuse — the sparks this page played, for the tests)   // (reused: nothing made per frame)
  const QUIET_AT = { x: 0, y: 0, z: 0 };
  function bombActs(r) {
    // (the host's clock — plant / defuse starts are its times: GD-AUD-09.) Planting: CS2's c4.initiate, then its keypad
    // (c4.keypressquiet) at the plant clip's own moments (fpSounds.c4.plant: CS2's clip events, stopped if the plant is
    // let go) — not the planted bomb's beep, which is what played here before (GD-AUD-07); without CS2's clip, its
    // keypress event (or a soft synth beep) every ~400 ms — the keypad the planter's own only (b12, below). Defusing:
    // CS2's c4.disarmstart (the snips are in it); the synth clicks only when that file isn't here.
    // (b12 bombsound — CS2's own routing, cstrike15 weapon_c4.cpp + game_sounds_weapons.vsndevts) The plant's start: c4.initiate
    // (vol .8, Weapons .6, flat to 104 HU then to silence at 1102 HU) emitted to everyone EXCEPT the planter and whoever
    // watches him in-eye (PlayPlantInitSound: filter.RemoveRecipient(owner)), at the planter + 20 HU (position_offset) —
    // a one-shot, so a plant let go a moment later is still heard: the fake. The planter (and his in-eye spectators)
    // hears his view model's clip instead, 2D: c4.initiate at 0.1 s and c4.keypressquiet (vol .3, Foley) at each key —
    // that event is "localplayeronly" in CS2's file, so nobody else hears the keypad. Before, everyone heard the world
    // copy AND the clip placed at the planter (two initiates, the keypad), and the planter heard his own plant placed at
    // his feet (HRTF from below, occlusion, distance filtering) instead of in his head.
    // The defuse: c4.disarmstart (vol .7, Weapons, 1 to 200 HU, .463 at 657, 0 at 2000) to everyone — the defuser too —
    // at the bomb + 20 HU, at each start, a cancelled one included (the fake); CS2's block_duration .5: a restart inside
    // 0.5 s of the last one at the same bomb stays silent. A start more than 1.5 s old when first seen (a page joining or
    // waking mid-plant / mid-defuse) stays silent: CS2 emits these once, at the start (review). The plant's end: c4.plantquiet (vol .4, Weapons, to 299 HU).
    const now = hostNow(), p = r?.plant, df = r?.defuse;
    if (p && r.phase === 'live') { const at = PLANT_AT; at.x = p.x; at.y = (p.y ?? 0) + SND_UP; at.z = p.z;
      const own = p.by === me() || clipPlace(at, p.by) === null;   // (you, or the player you watch in-eye)
      if (p.start !== plantSeen) { plantSeen = p.start; plantBeepAt = Infinity; const st = p.start, still = () => D()?.round?.plant?.start === st;
        if (!own) { if (now - p.start > 1500) {} else if (!gdPlay('c4.initiate', { at, src: p.by, key: 'c4i:' + p.start }) && !playSound('fp-c4_initiate', { at, volume: .48, kind: 'plant' })) beep(at, 1.3); }
        else if (!playClipAt('c4', 'plant', 0, null, still, 'me')) { plantBeepAt = now + 260; plantKeyN = keysBy(Math.max(0, now - p.start) / 1000); if (!gdPlay('c4.initiate', { src: 'me', key: 'c4i:' + p.start })) beep(null, 1.3); } }
      else if (own && now >= plantBeepAt && keysBy((now - p.start) / 1000) > plantKeyN) { plantKeyN++; if (!gdPlay('c4.key', { src: 'me' })) beep(null, 1.45); } }
    if (r?.phase === 'planted' && r.planted && r.planted.at !== quietSeen) { quietSeen = r.planted.at; if (now - r.planted.at < 1500) { const at = QUIET_AT; at.x = r.planted.x; at.y = (r.planted.y ?? 0) + SND_UP; at.z = r.planted.z; gdPlay('c4.plantquiet', { at, src: 'c4', key: 'c4pq:' + r.planted.at }); } }
    if (df && r.phase === 'planted' && r.planted) { const at = DEFUSE_AT; at.x = r.planted.x; at.y = (r.planted.y ?? 0) + SND_UP; at.z = r.planted.z;
      if (df.start !== defuseSeen) { defuseSeen = df.start; if (df.start - defuseSndAt >= 500 && now - df.start < 1500) { defuseSndAt = df.start; defuseClickAt = gdPlay('c4.disarm.start', { at, src: df.by, key: 'c4ds:' + df.start }) && gdEvent('c4.disarm.start')?.cs2 ? Infinity : now; } else defuseClickAt = gdEvent('c4.disarm.start')?.cs2 ? Infinity : now; }
      if (now >= defuseClickAt) { defuseClickAt = now + 220 + Math.random() * 140; defuseClick(at); } }
    // (b14 defuse) A defuse cut short by turning away (the host's r.spark): CS2's spark at the bomb, for everyone — DoSpark
    // (vol .5 ±.1, Weapons, 1.0 at 6 HU → 0 at 1000 HU: game_sounds_weapons.vsndevts; NOTES 2023-11-08 "spark sound
    // feedback when bomb defuse is cut short due to player spinning"; at the bomb: OURS). Once per record, a fresh one only.
    const sparkN = r ? r.spark?.n || 0 : null; if (sparkN !== null && sparkSeen === null) sparkSeen = sparkN; else if (sparkN !== null && sparkN !== sparkSeen) { sparkSeen = sparkN; const b = r.planted; if (r.spark && b && now - r.spark.at < 1500) { const at = SPARK_AT; at.x = b.x; at.y = (b.y ?? 0) + SND_UP; at.z = b.z; sparkLog.push({ n: r.spark.n, at: now, by: r.spark.by, played: !!gdPlay('c4.spark', { at, src: 'c4', key: 'c4sp:' + r.spark.n, gain: 1 + (Math.random() * 2 - 1) * .2 }) }); if (sparkLog.length > 8) sparkLog.shift(); } }
  }
  // (bomb fix) The plant / defuse bar, every frame on the host's clock; the DOM written only when its text, its 0.5 % step
  // or its colour changes. Red when the defuse can't finish before the bomb goes off (CS2's bar does the same).
  let progTxt = null, progW = -1, progLate = false;
  function progBar() { const r = D()?.round, m = me(), el = $('ar-prog'), act = r?.plant?.by === m ? 1 : r?.defuse?.by === m ? 2 : 0;
    if (!act) { if (!el.hidden) el.hidden = true; return; }
    const now = hostNow(), f = act === 1 ? (now - r.plant.start) / DEFUSE.plantMs : (now - r.defuse.start) / r.defuse.ms, w = Math.round(Math.max(0, Math.min(1, f)) * 200) / 2, t = act === 1 ? 'Planting…' : 'Defusing…';
    const late = act === 2 && !!r.planted && r.planted.explodeAt - r.defuse.start < r.defuse.ms;
    if (t !== progTxt) { progTxt = t; el.firstElementChild.textContent = t; } if (w !== progW) { progW = w; el.lastElementChild.style.width = w + '%'; } if (late !== progLate) { progLate = late; el.classList.toggle('late', late); } if (el.hidden) el.hidden = false; }
  // (bomb fix) Holding to plant / defuse, as CS2 (its C4 tries again every tick while attack is held; a defuse while +use
  // is): lab.js says what is held (setHeld), and while it is and the host has no plant / defuse of yours, the press goes
  // again — at most every 250 ms — so a start the host cancelled (a pose a little stale), or a site walked onto with the
  // button down, starts it. Its replies are not shown (only the first press says why it was refused). Let go while the host
  // still has yours: the release goes again — a release that reached the host before its press (two LAN requests) never
  // leaves you frozen. The host ignores a press while yours is running (arena-defuse.js defuseApply): the timer never restarts.
  const held = { plant: false, defuse: false }; let heldAt = 0;
  const canPlantHere = () => { const d = D(); return !!d && d.round?.phase === 'live' && d.bomb?.carrier === me() && !d.paused && !!siteAt(g(), whereFeet()); };
  const whereFeet = () => { const at = where(); if (!at) return at; const f = feet(); return Number.isFinite(f) && f !== 0 ? { x: at.x, y: at.y, z: at.z, fy: f } : at; };   // (b13 plantdefuse: with your feet — CS2's planter crouches, the eye alone put a crouched planter's feet under the floor)
  function holdSync() { const r = D()?.round; if (!r || D().paused || performance.now() - heldAt < 250) return; const m = me(); let a = null;
    if (held.plant ? r.phase === 'live' && r.plant?.by !== m && canPlantHere() : r.plant?.by === m) a = 'plant';
    else if (held.defuse ? r.phase === 'planted' && !r.defuse && nearBomb() : r.defuse?.by === m) a = 'defuse';
    if (!a) return; heldAt = performance.now(); const at = whereFeet(), L = a === 'defuse' && held.defuse ? aim() : null; send({ type: a, hold: held[a], x: at?.x, y: at?.y, z: at?.z, fy: at?.fy, ...(L ? { yaw: L.yaw, pitch: L.pitch } : {}) }).catch?.(() => {}); }   // (b14 defuse: the look goes with a defuse's press — the host's start cone)
  // (b14 defuse: CS2's reach, 62 HU in 2D — DEFUSE_REACH; lab.js adds the look test, gd-bomb-rules.js defuseView)
  function nearBomb() { const p = D()?.round?.phase === 'planted' && D().round.planted, at = where(); return !!(p && at && myTeam() === 'ct' && Math.hypot(at.x - p.x, at.z - p.z) <= DEFUSE_REACH); }
  let hudAt = 0, hudPhase = '', teamAt = 0;
  // Lost the host mid-match (GDUI-14): a banner that stays until the link is back (the LAN panel that said so is hidden in
  // Global Defensive, and the toast went after 2.4 s while remote players stood frozen and actions were refused). Only
  // once this page has been connected in the match; written only when its seconds change.
  let connSeen = false, connLost = 0, connS = -1;
  function connBanner() { const el = $('ar-conn'); if (lan.connected && lan.healthy) { connSeen = true; connLost = 0; connS = -1; if (!el.hidden) el.hidden = true; return; } if (!connSeen) return;
    const now = performance.now(); if (!connLost) connLost = now; if (now - connLost < 1000) return;   // (1 s grace: one failed pose POST flips lan.healthy for a frame or two — a hitch, not a lost link)
    const s = Math.floor((now - connLost) / 1000); if (s !== connS) { connS = s; el.lastElementChild.textContent = 'Reconnecting to the host' + (s ? ' · ' + s + ' s' : '') + ' · play resumes when it answers'; } if (el.hidden) el.hidden = false; }
  return {
    get open() { return buyOpen || teamOpen; }, get teamOpen() { return teamOpen; }, teamMenu, buy, scoreboard, drop, use, lobbyFit,   // (lobbyFit: tests — fit the lobby panel as written now)
    get defuse() { return D(); }, get team() { return myTeam(); },
    // lab.js afterRender (optional): the tags placed after this frame's poses and camera — exact on the bodies, not a frame behind.
    afterRender() { if (!inArena() || entered === null) return; tagsAfter = performance.now(); teamTags(); },
    get teamTags() { return tags; }, get teamLoadout() { return loPanel; },   // (tests)
    get bombLights() { return bombLights; }, get bombObj() { return bombObj; },   // (v53 DETAILS: the planted / dropped bomb's lights and the planted model — tests)
    // Dropped guns within reach (names, nearest first), and picking up the nearest (of that name) as E on it does — tools and tests.
    nearbyGround: () => nearby().map(({ it }) => weaponById(it.item)?.name || NADES[it.item]?.name || it.item), pickNearest: (name = null) => { const n = nearby().find(({ it }) => !name || (weaponById(it.item)?.name || NADES[it.item]?.name || it.item) === name); return n ? pickUp(n.it) : Promise.resolve(false); },
    // Hold to plant (bomb in hand, on a site) / hold E to defuse (CT at the planted bomb); let go to stop.
    plant(hold) { const at = whereFeet(); heldAt = performance.now(); held.plant = !!hold; return send({ type: 'plant', hold, x: at?.x, y: at?.y, z: at?.z, fy: at?.fy }).then(r => { if (hold && r?.error) notify(r.error); return r; }); },
    defuseHold(hold, look = null, why = null) { const at = whereFeet(), L = hold ? look || aim() : null; heldAt = performance.now(); held.defuse = !!hold; return send({ type: 'defuse', hold, x: at?.x, y: at?.y, z: at?.z, fy: at?.fy, ...(L ? { yaw: L.yaw, pitch: L.pitch } : {}), ...(why ? { why } : {}) }).then(r => { if (hold && r?.error) notify(r.error); return r; }); },
    // CS2's bot takeover: the bot you may take now (dead, watching it — takeoverBot) and asking the host for it (E: lab.js).
    takeoverBot: () => takeoverBot(), takeover() { const b = takeoverBot(); if (!b) return Promise.resolve(null); return send({ type: 'takeover', bot: b.name }).then(r => { if (r?.error) notify(r.error); return r; }); },
    nearBomb, canPlantHere, get sparks() { return sparkLog; },   // (sparks: b14 defuse — tests)   // (canPlantHere: lab.js freezes a planter the moment the button goes down on a site, not a round trip later)
    setHeld(plant, defuse) { held.plant = !!plant; held.defuse = !!defuse; },   // (lab.js, every frame: the button / E held — holdSync)
    // Throw the grenade in hand (left click); then the next one of that kind, or back to your best gun.
    // (A: the eye and aim at the release, kept — the camera moves on during the round trip; gd-throw-start: the grenade
    // view draws it leaving your hand at once, until the host's arrives — arena-nades-view.js)
    // v53: with rel (weapons.js: the release's moment and raw angles) the message is throwFrom's — the movement's own
    // state at that moment (feet + CS2's eye, velocity, sub-tick fraction, jump-throw: arena-nades.js throwPacket), sent
    // unrounded; gd-throw-start carries the moment (t) so the copy here flies from it.
    nadeVoStats: nadeVo.stats,   // (tests: grenade voice lines voiced / radio lines / enemy / stale / silent)
    radioVoStats: radioVo.stats, get radioVoKept() { return radioVo.kept; }, radioIconStats: radioIcons.stats,   // (tests: radio / bot chatter voice lines, decoded lines kept, the radio icon)
    async throwNade(id, strength = 'long', rel = null) { const P = rel && throwFrom ? await throwFrom(rel, strength) : null, at = P || where(), a = P ? null : aim(); if (!at) return; /* (the throw's sound is weapons.js's alone: CS2's clip, else its event — one sound, not two: GD-AUD-07) */const A = P || { x: at.x, y: at.y, z: at.z, strength, ...a }, seq = Math.random(); { const wait = (P ? rel.t : performance.now() / 1000) + (P && rel.dl > 0 && rel.dl < .25 ? rel.dl : THROW_DELAY) - performance.now() / 1000; if (wait > 0) await new Promise(r => setTimeout(r, wait * 1000)); }   /* (v53 S2 review: CS2's grenade leaves the hand THROW_DELAY after the release — sent then, so the host makes it at CS2's moment, not 0.1 s early: arena-nades.js cs2Release) */dispatchEvent(new CustomEvent('gd-throw-start', { detail: { kind: id, a: A, by: name(), seq, t: P ? rel.t : undefined } }));
      const r = await send({ type: 'throw', kind: id, ...A }); if (r?.error) { dispatchEvent(new CustomEvent('gd-throw-refused', { detail: { seq } })); notify(r.error); return; } dispatchEvent(new CustomEvent('gd-throw', { detail: { kind: id, a: A } }));   /* (practice: its flight path) */
      if (rel || handBusy() || current() !== id) return; const own = arenaArsenalOf(g(), name()); equip(own.includes(id) ? id : own[0]); },   /* (b13 nadesound: thrown from your hand, the arm follows through and weapons.js brings up the next weapon ~0.45 s on — this equip put your pistol's / rifle's draw sound 0.15 s after the release, on top of the throw: "the throw sounds like a gun". Only a throw not from the hand — a test, the console — re-equips here. Review: a throw from the hand (rel) never does, even when the host answers after the 0.45 s follow-through — that equip redrew the next grenade a second time on a slow link.) */
    update(dt) {   // (dt: the frame's, s — tossed guns move on it)
      if (!inArena()) { if (entered) leave(); return; }
      { const P = !!D()?.paused && $('ar-conn').hidden; if ($('ar-paused').hidden === P) $('ar-paused').hidden = !P; }   // (link lost: the reconnect banner replaces a stale PAUSED — they'd overlap at 720p)
      if (boardOpen) vcSync();   // speaking now (real audio level)
      connBanner();
      const A = g().arena; if (!isIn(A)) { enter(); if (!isIn(A)) return; }
      // Respawn: the host picks the spawn farthest from enemies.
      // Something outside the arena moved us back to the hall (joining, a menu): return to a spawn point.
      const at = where(); if (at && !scene.inArena(at.z)) { const so = g().combat?.spawnTo?.[me()]; if (so) goSpawn(so); else goTo(spawnIndex()); }
      const s = g().combat?.spawnTo?.[me()]; if (s && s.at !== spawnAt) { spawnAt = s.at; goSpawn(s); const own = arenaArsenalOf(g(), name()); equip(own[0]); notify(s.bot ? 'You control ' + s.bot : 'Respawned'); }   // back with your primary in hand (CS2)
      drawGround(); flyGround(dt); if (performance.now() - pickAt > 160) { pickAt = performance.now(); autoPick(); lookPrompt(); if (buyOpen) groundStrip(false); }   // (b6 UI: only the Dropped Weapons strip, only when it changed — not the whole menu)
      markPulse();
      bombView(liveBomb(D()?.round)); bombActs(D()?.round); bombAnimFeed(D()?.round, me(), hostNow()); bombLights.update(hostNow());   // (v53 DETAILS: the planted flash / dropped blink, CS2's splines)
      if (D()) { progBar(); holdSync(); }   // (bomb fix: the bar every frame; a held plant / defuse kept with the host's)
      nadeVo.update(g(), hostNow());   // (a grenade just thrown: its voice line and radio line, once — a few compares otherwise)
      radioVo.update(hostNow()); radioIcons.update(lan.models, hostNow(), me()); { const cm = comms(); if (cm && cm.calloutFn !== myCallout) cm.calloutFn = myCallout; }   // (a radio line still decoding: tried again while fresh · the radio icons over the speakers)
      killFx(true);   // (v53 S3: kill emblems, death panel — every frame, allocation-free unless something new)
      if (performance.now() - tagsAfter > 250) teamTags();   // (team mate tags: here unless lab.js's afterRender places them)
      const ph = D() ? D().n + ':' + D().round?.phase : '';   // round events (planted, round over…) show at once
      if (performance.now() - hudAt > 200 || ph !== hudPhase) { hudAt = performance.now(); hudPhase = ph; trackBuys(); hud(); lobbyPanel(); tagColors(); teamLoadout(); if (teamOpen && performance.now() - (teamAt || 0) > 1000) { teamAt = performance.now(); } skinsFresh(); }
    },
  };
}
// v53 S2: a practice round's clock (mp_roundtime / mp_freezetime, arena-logic.js practiceRound) after PRACTICE in the top
// bar: the freeze time counting down, then the round's time left.
function practiceClock(P) { const R = P?.round; if (!R) return ''; const now = hostNow(),   /* (v53 S2 review: round.free / ends are the host's times — on its clock, as every round time here) */ f = now < R.free, left = Math.max(0, Math.ceil(((f ? R.free : R.ends) - now) / 1000)); return ' · ' + (f ? 'FREEZE ' : '') + Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0'); }
