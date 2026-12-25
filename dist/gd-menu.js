// Global Defensive's menus: the start screen (Play · Practice · Host · Join · Settings · Credits · Quit), the match form,
// the Join form, the Esc menu in a match and Settings. Cut from Infra Simulator 53.0.1's campaign-ui.js: the Global
// Defensive parts kept word for word, the campaign, Payday, Free Build, Challenges and level code gone.
// createCampaignUI(ctx) keeps that module's API (lab.js and the tests call it as lab.campaignUI): showStart,
// panel('settings'), close, key, update, render, invite, isOpen, gdMenuOpen, gdMenuClose, onStartScreen, startOpen.
// ctx keys read: world, lan, enter, settings, voice, characters.
import { gdPerfTest } from './gd-perf-test.js';   // (1.9.10: Esc → Performance test)
import { loadDevice as loadGdDevice, autoPreset as gdAutoPreset, PRESET_NAMES as GD_PRESET_NAMES, keptGraphics as gdKeptGraphics, IS_WINDOWS as gdIsWindows } from './gd-preset.js';   // (v53 stage 6: Settings → Graphics preset, GD only)
import { getVolumes, setVolumes } from './spatial-audio.js';
import { ARENA_MAPS, MAP_LIST, mapOffered } from './arena-maps.js';
import { userMapList, refreshUserMaps } from './user-maps.js';
import { APP_VERSION } from './version.js';
import {CONTEXTS, actionsIn, labelOf, rebind, unbind, resetContext, resetAll, exportBindings, importBindings} from './input.js';
import {notify} from './hud.js';
import {savePreferences, FPS_CHOICES, FPS_MIN, fpsCapOf, fpsDefaultFor, displayHz} from './player-preferences.js';
import { vsyncState, VSYNC_LIVE, ANGLE_BACKENDS, ANGLE_DEFAULT } from './gd-vsync.js';
// 1.9.2 ITEM 19 — Settings → Video → VSync, beside Maximum FPS in game (gd-vsync.js): On / Off. The desktop app saves it for the
// next start (desktop:vsync) and shows "Restart to apply" (desktop:relaunch; in a match it asks first). A browser can't turn it off:
// the select is disabled there (Off shows when Chrome was started with the switches: frame-gate.js saw rAF run free).
export function vsyncHTML() {
  const st = vsyncState(VSYNC_LIVE.info, VSYNC_LIVE.free);
  const t = st.can ? 'On: at most one frame per display refresh (no tearing; a laptop stays cooler). Off: as many frames as Maximum FPS in game allows (Unlimited: no limit), above your display\'s refresh — screen tearing possible, more heat. Applies after a restart.' : 'A browser always waits for the display (VSync on): the desktop app can turn it off.';
  const I = VSYNC_LIVE.info, win = I?.platform === 'win32', ab = ANGLE_BACKENDS.includes(I?.angleSaved) ? I.angleSaved : ANGLE_DEFAULT, aRestart = win && (I?.angle || ANGLE_DEFAULT) !== ab;   // (1.9.8: the graphics backend, Windows desktop app only)
  const angle = win ? `<label title="How WebGL reaches your graphics card. Auto (until you pick one here): OpenGL on Intel graphics, which drew a steady 60 fps where Direct3D 11 missed refreshes, Vulkan if OpenGL fails; Direct3D 11 on other graphics cards. Applies after a restart.">Graphics backend<select data-set="angle">${ANGLE_BACKENDS.map(b => `<option value="${b}"${b === ab ? ' selected' : ''}>${{ d3d11: 'Direct3D 11', gl: 'OpenGL', vulkan: 'Vulkan' }[b]}${I?.angleAuto && b === ab ? ' (Auto)' : ''}</option>`).join('')}</select></label>` + (aRestart ? '<button type="button" data-vsync-restart>Restart to apply the graphics backend</button>' : '') : '';
  return angle + `<label title="${t}">VSync<select data-set="vsync"${st.can ? '' : ' disabled'}><option value="on"${st.saved ? ' selected' : ''}>On</option><option value="off"${st.saved ? '' : ' selected'}>Off${st.can ? '' : ' (desktop app)'}</option></select></label>` + (st.restart ? `<button type="button" data-vsync-restart>Restart to apply VSync ${st.saved ? 'On' : 'Off'}</button>` : '');
}
// The Frame rate limit select (Settings → Video): Auto (N FPS) first — the display's refresh, 120–240 — then 60–240 and
// Unlimited (one frame per display refresh), and a console value not in the list (fps_max 300). A choice above the refresh
// is greyed " · above your display" but stays selectable (the window may move to a faster screen). Nothing below 60.
export function fpsOptionsHTML(p) {
  const hz = displayHz() || +p.fpsHz || 0, auto = p.fpsCapAuto === true, c = fpsCapOf(p.fpsCap), list = [...FPS_CHOICES.slice(0, -1), ...(auto || FPS_CHOICES.includes(c) ? [] : [c]), 0];
  return `<option value="auto" ${auto ? 'selected' : ''}>Auto (${fpsDefaultFor(hz)} FPS)</option>` + list.map(v => { const up = v > 0 && hz > 0 && v > hz; return `<option value="${v}" ${!auto && c === v ? 'selected' : ''}${up ? ' style="color:#8b949b"' : ''}>${v === 0 ? (vsyncState(VSYNC_LIVE.info, VSYNC_LIVE.free).on ? 'Unlimited (display refresh)' : 'Unlimited') : v + ' FPS' + (up ? ' · above your display' : '')}</option>`; }).join('');
}
export const fpsTitle = p => { const hz = displayHz() || +p.fpsHz || 0; return `Minimum ${FPS_MIN}. Your screen shows at most ${hz ? hz + ' Hz' : 'its refresh rate'}. Auto: your display's refresh, 120–240 FPS. Unlimited: one frame per refresh with VSync on, no limit with VSync off (the desktop app)`; };
import { musicKits, kitName, loadGdOverrides, DEFAULT_KIT } from './gd-sounds.js';
import { freezeKitHTML, colorHTML as gdColorHTML, colorValueText as gdColorValue, COLOR_ROWS as GD_COLOR_ROWS } from './gd-settings-pages.js';
import { applyLook as gdApplyLook, colorOf as gdColorOf, lookOf as gdLookOf, syncColorTargets as gdSyncColor, COLOR_KEYS as GD_COLOR_KEYS } from './gd-color.js';   // (b15 colour: Settings → Video → Colour)   // (b12 freezemusic: Settings → Audio → Freeze time music)   // (Settings → Audio → Music kit: the kits this computer imported)
// Your music kit (CS2's, from your own install: tools/import-cs2-sounds.mjs --kits all): every kit imported, plus Random
// (one per launch). The list comes with the room's import (loadGdOverrides, once); until it has, one redraw follows.
let kitsAsked = false;
export function musicKitHTML(p, kits = musicKits(), redraw = null) {
  if (!kits.length && !kitsAsked && redraw) { kitsAsked = true; loadGdOverrides().then(() => { if (musicKits().length) redraw(); }).catch(() => {}); }
  const cur = p.musicKit || DEFAULT_KIT, opts = kits.length ? ['random', ...kits] : [];
  return `<label title="Your CS2 music kit: the round's end, the MVP anthem, the bomb and the last 10 seconds, and the freeze unless Freeze time music picks another. Only you hear your choice">Music kit<select data-set="musicKit" ${opts.length ? '' : 'disabled'}>${opts.length ? opts.map(k => `<option value="${esc(k)}" ${cur === k || (k === DEFAULT_KIT && !kits.includes(cur) && cur !== 'random') ? 'selected' : ''}>${esc(kitName(k))}</option>`).join('') : '<option>None imported (tools/import-cs2-sounds.mjs --kits all)</option>'}</select></label>`; }
import { loadCrosshair, saveCrosshair, crosshairEditorHTML, crosshairHTML, CROSSHAIR_DEFAULT, crosshairCode as gdXhCode, crosshairFromCode as gdXhFromCode } from './gd-crosshair.js';   // (v53 GD HUD: + CS2's crosshair code)
import { radarEditorHTML, wireRadarEditor } from './gd-radar-prefs.js';   // (Global Defensive's radar options: CS2's five, live)
import { hudEditorHTML, wireHudEditor } from './gd-hud-prefs.js';   // (v53 stage 4: Global Defensive's HUD options — scale, colour, letters, reduce flashes)
import { COLLISION_VIEW } from './gd-collision-view.js';
import { videoSettingsHTML as gdVideoHTML, displayRowsHTML as gdDisplayRowsHTML, fovNoteHTML as gdFovNoteHTML, mouseRowHTML as gdMouseRowHTML } from './gd-display.js';   // (Global Defensive → Video: CS2's aspect ratio, resolution, scaling, display mode)
import { tabOf as gdTabOf, tabsHTML as gdTabsHTML, fpsTargetHTML as gdFpsTargetHTML, qualityHTML as gdQualityHTML, autoStatusHTML as gdAutoStatusHTML, isCustom as gdIsCustom, resetAdvanced as gdResetAdvanced, SETTINGS_TABS as GD_SETTINGS_TABS } from './gd-settings-pages.js';   // (b11 settings: CS2's settings pages)
import { AUTOQ_LIVE } from './gd-auto-quality.js';
import { loadMenuArt, pickArt, lastMenuMap, rememberMenuMap } from './gd-menu-art.js';   // (b12 menu: CS2's map picture behind the start screen, when imported)
const gdVideoEnv = () => { const d = globalThis.devicePixelRatio || 1, D = globalThis.infraDesktop; return { sw: Math.round((globalThis.screen?.width || innerWidth) * d), sh: Math.round((globalThis.screen?.height || innerHeight) * d), desktop: !!D?.setDisplayMode, mac: D?.platform === 'darwin' }; };

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// Every screen here is Global Defensive's: Settings shows its rows from the start screen too (radar and HUD editors
// included), and Esc is its own menu (Infra Simulator's campaign-ui.js asked body.gd-mode, i.e. "in a match").
const gdMode = () => true;
// The LAN protocol and app id this game's rooms answer /api/room with (lan/room.mjs); Infra Simulator's rooms say
// 'infra-lan-v1' / 'infra-simulator' and are never joined from here.
const ROOM_PROTOCOL = 'gd-lan-v1', ROOM_APP = 'global-defensive', ROOM_PORT = '8090';
// What the Join form does with a typed address, from what its /api/room answered to this page (room: the JSON, or null when
// it could not be read cross-origin) and whether anything answered at all (reachable): null = a Global Defensive room, go
// there; otherwise why not — 'unreachable' (nothing there, or a firewall), 'infra' (it said it is Infra Simulator's) or
// 'other' (it answered but would not say what it is to another page: an Infra Simulator 53 room does exactly that — a 403
// without a CORS header — so the text says it may be one). tests/gd-join-check.mjs runs it against a real room.
export function joinRefusal(room, reachable) {
  if (!room && !reachable) return 'unreachable';
  if (room?.app === ROOM_APP && room?.protocol === ROOM_PROTOCOL) return null;
  return room?.protocol === 'infra-lan-v1' || room?.app === 'infra-simulator' ? 'infra' : 'other';
}
// v53 stage 6: Global Defensive's "Graphics preset" in place of the Graphics mode (gd-preset.js) — Auto (what this computer was
// detected as) or one fixed preset; a computer with High / Ultra saved before v53 shows it as its preset until changed.
function gdPresetHTML(p) {
  const d = loadGdDevice(), kept = gdKeptGraphics(d), cur = GD_PRESET_NAMES.includes(p.gdPreset) ? p.gdPreset : p.gdPreset === 'auto' || !kept ? 'auto' : kept;   /* (kept: a High / Ultra saved before v53 only) */
  const auto = gdAutoPreset(d), tier = { dedicated: 'graphics card', integrated: 'integrated graphics', software: 'software rendering', unknown: 'unknown GPU' }[d?.tier] || 'not detected yet';
  const opts = [['auto', 'Auto · ' + auto + ' (' + tier + ')'], ['Ultra', 'Ultra (desktop GPU)'], ['High', 'High'], ['Medium', 'Medium'], ['Low', 'Low · no graphics card'], ['Very Low', 'Very Low · software rendering'], ...(gdIsWindows ? [['Lowest', 'Lowest · weak laptop (Windows)']] : [])];
  return `<label title="Auto: from this computer's graphics (detected once: the GPU's name and a 2-second test). Low / Very Low: a smaller picture sharpened, no shadows or glow, fewer effects — for laptops without a graphics card">Graphics preset<select data-set="gdPreset">${opts.map(([v, t]) => `<option value="${v}" ${cur === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`;
}

export function createCampaignUI(ctx) {
  // Settings → Team voice (voice.js): on / off, devices, levels, microphone test. Team mates only.
  const voiceHTML = () => { const v = ctx.voice?.(); if (!v) return ''; const P = v.prefs, on = v.status === 'on';
    const state = on ? '<b style="color:#7dff8e">On</b> · hold <kbd>K</kbd> to talk (change it in Controls)' : v.status === 'starting' ? 'Asking for the microphone…' : v.status === 'error' ? '<b style="color:#ff8a7a">' + esc(v.error) + '</b>' : 'Off';
    return `<h3>Team voice</h3><p class="cp-muted">${state}${!v.secure ? '<br>This page is not secure, so the browser will not give it the microphone. Open <code>' + esc(v.httpsHint()) + '</code> (accept the certificate once) or use the desktop app.' : ''}</p>
     <div class="cp-row"><button data-vc="toggle">${on ? 'Turn off' : 'Turn on'}</button><button data-vc="test" ${on ? '' : 'disabled'}>Test microphone (hear yourself 5 s)</button><label class="chk"><input type="checkbox" data-vcm="mute" ${P.micMuted ? 'checked' : ''}> Mute my microphone</label></div>
     <div class="set-grid"><label>Microphone<select id="vc-in" data-vcsel="in"><option value="">Default</option></select></label>${v.canPickOutput ? '<label>Speakers / headset<select id="vc-out" data-vcsel="out"><option value="">Default</option></select></label>' : ''}
     <label>Microphone volume · ${Math.round(P.micGain * 100)}%<input id="vc-gain" data-vcr="gain" type="range" min="0" max="2.5" step=".05" value="${P.micGain}"></label><label>Team mates’ voices · ${Math.round(P.volume * 100)}%<input id="vc-vol" data-vcr="volume" type="range" min="0" max="1" step=".05" value="${P.volume}"></label></div>
     <div style="height:6px;border-radius:3px;background:#ffffff22;overflow:hidden;margin:6px 0"><i id="vc-level" style="display:block;height:100%;width:0;background:#7dff8e"></i></div>
     <p class="cp-muted">Only your team mates hear you (spectators hear spectators; dead players still talk to their team). No voice in Deathmatch. Mute someone from the scoreboard (Tab).</p>`; };
  const fillVoice = async () => { const v = ctx.voice?.(), inSel = document.getElementById('vc-in'), outSel = document.getElementById('vc-out'); if (!v || !inSel) return; const d = await v.devices();
    const opt = (list, cur) => '<option value="">Default</option>' + list.filter(x => x.deviceId && x.deviceId !== 'default').map((x, i) => `<option value="${esc(x.deviceId)}" ${x.deviceId === cur ? 'selected' : ''}>${esc(x.label || ('Device ' + (i + 1)))}</option>`).join('');
    inSel.innerHTML = opt(d.inputs, v.prefs.inputId); if (outSel) outSel.innerHTML = opt(d.outputs, v.prefs.outputId);
    const meter = () => { const el = document.getElementById('vc-level'); if (!el) return; el.style.width = Math.min(100, (ctx.voice?.().micLevel || 0) * 900) + '%'; requestAnimationFrame(meter); }; meter(); };
  const { world, lan, enter, settings } = ctx;
  const ops = world.operations, $ = id => document.getElementById(id);
  let setTab = 'video';   // (b11 settings: the page shown — Video first, as CS2 opens its settings; kept while the game runs)
  let open = false, tab = 'settings', startOpen = true, fromStart = false, lastHUD = 0, sub = '';
  const actor = () => lan.selfID || 'ENGINEER-01';
  const g = () => ops.game;
  const desktop = globalThis.infraDesktop;

  document.body.insertAdjacentHTML('beforeend', `
<section id="start-screen" aria-label="Start">
 <div class="ss-bg" aria-hidden="true"><i class="ss-bg-art"></i><i class="ss-bg-img"></i><i class="ss-bg-grad"></i><i class="ss-bg-lines"></i><i class="ss-bg-vig"></i></div>
 <div class="ss-wrap">
  <div class="ss-rail">
   <div class="ss-brand"><span>◆</span> GLOBAL DEFENSIVE <small id="ss-version">v${APP_VERSION}</small></div>
   <div class="ss-grid" id="ss-grid" role="navigation" aria-label="Main menu"></div>
   <div class="ss-foot"><p class="ss-credit">Created by <strong>Darja</strong></p><button data-start="credits">Credits</button></div>
  </div>
  <div class="ss-stage">
   <div class="ss-hero"><svg class="ss-mark" viewBox="0 0 120 120" aria-hidden="true"><path d="M60 6 114 60 60 114 6 60Z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M60 26 94 60 60 94 26 60Z" fill="currentColor" fill-opacity=".14"/><path d="M60 40v14M60 66v14M40 60h14M66 60h14" stroke="currentColor" stroke-width="3" stroke-linecap="square"/></svg>
    <p class="ss-kicker">Tactical shooter · LAN</p>
    <h1>Deathmatch and Defuse, with bots or friends on your LAN.</h1>
    <p class="ss-lead">CS2's guns, grenades, maps and movement · up to 12 players on your network.</p>
    <p class="ss-keys"><kbd>↑</kbd><kbd>↓</kbd> choose · <kbd>1</kbd>–<kbd>3</kbd> open · <kbd>Esc</kbd> back</p></div>
   <p class="ss-mapname" id="ss-mapname" aria-hidden="true"></p>
   <div id="ss-sub" class="ss-sub" hidden></div>
  </div>
 </div>
</section>
<div id="resume-hint" hidden>Click to look around · Esc for the menu</div>
<section id="campaign-panel" hidden aria-label="Settings">
 <div class="cp-head"><b id="cp-title">SETTINGS</b><span id="cp-context">Global Defensive</span><button id="cp-close" aria-label="Close">×</button></div>
 <nav id="cp-nav"></nav>
 <div id="cp-body"></div>
</section>`);

  function send(action) { return lan.connected ? lan.send({ type: 'engineering', action }) : Promise.resolve().then(() => world.apply({ type: 'engineering', action }, actor())); }

  // ---- Start screen ---------------------------------------------------------------------------------
  // Host invite bar: while hosting, the address(es) and room code friends need, always on screen.
  let invite = null; const inviteBar = document.createElement('div'); inviteBar.id = 'lan-invite'; inviteBar.hidden = true; document.body.append(inviteBar);
  inviteBar.style.cssText = 'position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:37;background:#0d2231f0;border:1px solid #3fb5c9;border-radius:10px;padding:6px 14px;color:#e8f6fa;font:600 13px system-ui;display:flex;gap:12px;align-items:center;box-shadow:0 4px 16px #0006';
  async function setInvite(hosted) {
    const i = await roomInfo().catch(() => null), code = hosted?.roomCode || i?.roomCode || lan.roomCode || '', addrs = hosted?.addresses || i?.addresses || [];
    invite = code ? { code, addrs, securePort: hosted?.securePort || i?.securePort || 0 } : null; renderInvite();
  }
  // (the arena shows these in its lobby and scoreboard: the bar would sit on the round clock)
  const inviteText = () => invite && lan.connected && lan.canManageWorld ? { addrs: invite.addrs, code: invite.code, voice: invite.securePort ? invite.addrs.map(a => 'https://' + a.split(':')[0] + ':' + invite.securePort) : [] } : null;
  function renderInvite() {
    const on = !!invite && lan.connected && lan.canManageWorld; inviteBar.hidden = !on; if (!on) return;
    inviteBar.innerHTML = `<span style="color:#7fe3f2;font-size:11px;letter-spacing:.12em">HOSTING · FRIENDS JOIN WITH</span><span>${invite.addrs.length ? invite.addrs.map(a => `<code style="font-size:15px">${esc(a)}</code>`).join(' or ') : '<em>this computer\'s address</em>'}</span><span>passcode <code style="font-size:15px">${esc(invite.code)}</code></span>`;
  }
  async function roomInfo() { try { const r = await fetch('/api/room'); if (!r.ok || !r.headers.get('content-type')?.includes('json')) return null; const d = await r.json(); return d.protocol === ROOM_PROTOCOL ? d : null; } catch { return null; } }
  // ss-lo: the Low presets' start screen (body.gd-lo comes only once a GD match is drawn, so the first start screen on a
  // weak laptop would keep the glass blur and the title shine): from the saved preset, or the one this GPU was detected as.
  function showStart(yes = true) { startOpen = yes; $('start-screen').hidden = !yes; document.body.classList.toggle('at-start', yes); if (yes) { fromStart = false; close(); $('ss-sub').hidden = true; $('start-screen').classList.remove('ss-has-sub'); { const lp = GD_PRESET_NAMES.includes(settings?.gdPreset) ? settings.gdPreset : gdAutoPreset(loadGdDevice()); $('start-screen').classList.toggle('ss-lo', lp === 'Low' || lp === 'Very Low' || lp === 'Lowest'); } renderStart(); showArt(); if (document.pointerLockElement) document.exitPointerLock(); requestAnimationFrame(() => { if (startOpen && !open && !document.activeElement?.closest?.('#start-screen')) $('start-screen').querySelector('[data-start=arena]')?.focus({ preventScroll: true }); }); } }   // (the menu takes the keyboard at once: ↑ ↓ and Enter)
  function begin() { showStart(false); close(); document.body.classList.add('in-game'); enter(); render(); }
  function subPanel(html, bind) { sub = html; const el = $('ss-sub'); el.hidden = false; el.innerHTML = html; $('start-screen').classList.add('ss-has-sub'); el.classList.remove('ss-in'); void el.offsetWidth; el.classList.add('ss-in'); bind?.(el); el.scrollIntoView?.({ block: 'nearest' }); }   // (ss-in: its entrance again for each panel — a reflow once per click, not per frame)
  // Back from a panel to the menu (Esc on the start screen): the hero again, focus on the card that opened it.
  function closeSub() { $('ss-sub').hidden = true; $('start-screen').classList.remove('ss-has-sub'); const a = $('start-screen').querySelector('.ss-card.active') || $('start-screen').querySelector('[data-start=arena]'); $('start-screen').querySelectorAll('.ss-card,.ss-chip').forEach(x => { x.classList.remove('active'); x.removeAttribute('aria-current'); }); a?.focus({ preventScroll: true }); }
  // The main menu: Play (Deathmatch / Defuse), Practice and Host open the match form (Practice preselected, or the
  // Host button focused); Join the game list and passcode; Settings, Credits and (desktop app) Quit below.
  function renderStart() {
    let i = 0; const card = (k, title, text, cls = '', tag = '') => `<button data-start="${k}" class="ss-card ${cls}" style="--i:${i}">${k === 'quit' ? (i++, '') : `<kbd>${++i}</kbd>`}${tag ? `<em>${tag}</em>` : ''}<strong>${title}</strong><span>${text}</span></button>`;   // (kbd: its number key; --i: its place in the entrance)
    // (b12 menu: four big choices — Play, Loadout, Settings, Quit; Practice and the LAN host / join flow are Play's own
    // small buttons under it, the same panels as before)
    const chip = (k, t, title) => `<button data-start="${k}" class="ss-chip" title="${title}">${t}</button>`;
    $('ss-grid').innerHTML = card('arena', 'Play', 'Deathmatch or Defuse with bots · solo, or host for friends', 'ss-primary')
      + `<div class="ss-modes" role="group" aria-label="More ways to play">${chip('practice', 'Practice', 'Any map, your own rules: still or moving bots, infinite ammo, impacts and grenade paths')}${chip('host', 'Host LAN', 'Friends on your network join your match · up to 12 players')}${chip('join', 'Join LAN', 'Play in a friend\'s game on your network')}</div>`
      + card('loadout', 'Loadout', 'Your guns, knife, gloves and skins for each side')   // (CS2's LOADOUT tab: gd-loadout-view.js)
      + card('settings', 'Settings', 'Video, audio, game, keys and crosshair')
      + (desktop?.quit ? card('quit', 'Quit', 'Close Global Defensive') : '');
  }
  // (b12 menu) The background: CS2's picture of the last map played (or the map picked in the Play form), when imported.
  let artNow = '';
  // (b15 colour) the player's colour on the pictures of the map outside the 3D view (the preview, this picture): at start and on every change
  gdSyncColor(settings); addEventListener('infra-preferences', e => gdSyncColor(e?.detail || settings));
  function showArt(want = lastMenuMap()) { loadMenuArt().then(art => { const a = pickArt(art, want), S = $('start-screen'); if (!a || !S) return; const name = MAP_LIST.find(m => m.id === a.id)?.name || a.id; $('ss-mapname').textContent = name;
    if (artNow === a.url) return; artNow = a.url; const el = S.querySelector('.ss-bg-art'), img = new Image(); img.decoding = 'async'; img.onload = () => { if (artNow !== a.url) return; el.style.backgroundImage = `url("${a.url}")`; gdSyncColor(settings); S.classList.add('ss-art'); el.classList.remove('ss-art-in'); void el.offsetWidth; el.classList.add('ss-art-in'); }; img.src = a.url; }); }
  // CS2's LOADOUT screen (gd-loadout-view.js and the side portraits, loaded on first use — no start-up cost): full screen
  // over the start screen or the match's Esc menu; Esc / Back closes it (back to where it was opened). Changes save at once
  // (gd-loadout-store.js); in a match arena-ui.js sends them to the host and the buy menu shows them.
  let loView = null;
  async function openLoadout(back = null) {
    if (loView) return; let el = $('gd-loadout'); if (!el) { el = document.createElement('div'); el.id = 'gd-loadout'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Loadout'); document.body.append(el); }
    loView = { destroy() {} }; el.hidden = false; if (document.pointerLockElement) document.exitPointerLock();
    let V, art = null; try { [V, art] = await Promise.all([import('./gd-loadout-view.js'), import('./gd-team-art.js').catch(() => null)]); } catch (e) { loView = null; el.hidden = true; notify('Loadout: ' + e.message); return; }
    const myName = (lan.players || []).find(p => p.id === lan.selfID)?.name || localStorage.getItem('infra-name') || '', myKey = String(myName).trim().toLowerCase().slice(0, 40), tm = g()?.combat?.d?.teams?.[myKey], side = tm === 'ct' || tm === 't' ? tm : (() => { try { return localStorage.getItem('gd-lo-side') === 'ct' ? 'ct' : 't'; } catch { return 't'; } })();   // (in a match: your side first; else the side last shown)
    const close = (then = back) => { loView?.destroy?.(); loView = null; el.hidden = true; if (then) then(); else $('start-screen').querySelector('[data-start=loadout]')?.focus({ preventScroll: true }); };
    const web = /^https?:$/.test(location.protocol), squares = () => !web ? null : fetch('/user-assets/icons/hud/hud.json').then(r => r.ok ? r.json() : null).then(m => { const I = m?.icons, q = '?h=' + encodeURIComponent(m?.hash || ''), f = n => I?.[n] ? '/user-assets/icons/hud/' + encodeURIComponent(I[n]) + q : null; return I?.agent_ct || I?.agent_t ? { ct: f('agent_ct'), t: f('agent_t') } : null; }).catch(() => null);
    loView = V.mountLoadout(el, { side, onClose: () => close(), portrait: s => art?.sidePortrait?.(s) ?? null, silhouette: s => art?.SILHOUETTE?.(s) || '', agentSquares: squares,
      // (skins: the screen saves them on this computer — gd-skin-prefs.js; in a match they go to the host at once, else on the next join: multiplayer.js)
      knifeNow: () => (g()?.arena && lan.connected ? g().arena.knives?.[myKey] : null) || null, defaultKnife: /^darja$/.test(myKey) ? 'karambit' : 'default',
      onSkin: (slot, rec) => sendSkins({ slot, rec }), onKnifeModel: k => sendSkins({ knife: k }),
      onMusicKit: () => { const atStart = startOpen; close(() => {}); if (atStart) { showStart(false); fromStart = true; } panel('settings'); },
      onKnife: !startOpen && g()?.arena && globalThis.__infra?.lab?.arenaUI?.teamMenu ? () => { close(() => {}); const AU = globalThis.__infra?.lab?.arenaUI; AU?.teamMenu?.(true); document.querySelector('#ar-team [data-tab="skins"]')?.click(); } : null });   // (the knife slot: the match's skins chooser, Team menu → Skins)
  }
  // A skin or knife picked on the Loadout screen, sent to the room you play in (the host checks it: arena-logic 'skin' / 'knife');
  // once it took it, no longer pending (gd-skin-prefs.js). Not in a match: kept for the next join.
  async function sendSkins({ slot, rec, knife }) {
    if (!lan.connected || !g()?.arena) return; const P = await import('./gd-skin-prefs.js');
    const action = knife ? { type: 'knife', knife } : slot === 'gloves' ? (rec ? { type: 'skin', weapon: 'gloves', skin: rec } : { type: 'skin', weapon: 'gloves', clear: true }) : rec ? { type: 'skin', weapon: slot, skin: rec } : { type: 'skin', weapon: slot, clear: true };
    try { const r = await lan.act({ type: 'arena', action }); if (r?.error) notify(r.error); else { P.clearPending(knife ? [] : [slot], !!knife); if (typeof r === 'string' || r?.message) notify(typeof r === 'string' ? r : r.message); } } catch (e) { notify('Skin: ' + e.message); }
  }
  async function joinLocalRoom() { if (lan.connected) return true; const info = await roomInfo(); return info?.localHost ? lan.join({ name: localStorage.getItem('infra-name') || 'Player', code: info.roomCode, hostKey: info.hostKey }, true) : false; }
  // The match form: Deathmatch / Defuse / Practice on a map, with bots (solo) or friends (LAN).
  //  · from the Practice card: Practice preselected · from the Host card: the Host button focused.
  async function startArena({ practice: asPractice = false, host: asHost = false } = {}) {
    const info = await roomInfo().catch(() => null), canHost = !!desktop || !!info?.localHost || (lan.connected && lan.canManageWorld);
    subPanel(`<h2>${asPractice ? 'Practice' : asHost ? 'Host a LAN game' : 'Play'}</h2>
     <div class="ss-form"><label>Your name<input id="ss-ar-name" maxlength="20" autocomplete="nickname" placeholder="Player" value="${esc((() => { try { const n = localStorage.getItem('infra-name'); return n && n !== 'Engineer' ? n : ''; } catch { return ''; } })())}"></label><label>Mode<select id="ss-ar-kind"><option value="dm">Deathmatch</option><option value="defuse">Defuse (T vs CT, bomb)</option><option value="night">Night Defuse (Defuse in the dark: flashlights, night vision)</option><option value="practice">Practice (any map, helpers)</option></select></label><label>Map<select id="ss-ar-map"></select></label><label>Bots<select id="ss-ar-bots">${[0, 1, 2, 3, 4, 5, 7, 9, 11].map(n => `<option ${n === 5 ? 'selected' : ''}>${n}</option>`).join('')}</select></label></div>
     <div id="ss-ar-practice" class="ss-form gd-practice" hidden><label>Bots<select id="ss-pr-bots"><option value="stand">Stand still (targets)</option><option value="move">Move, don't shoot</option><option value="fight">Fight back</option></select></label>${[['ammo', 'Infinite ammo'], ['impacts', 'Show bullet impacts'], /* GD practice, v53 HITS final: the recoil-dots toggle went with its panel (CS2 has none, open-B #9) */ ['paths', 'Show grenade paths']].map(([k, t]) => `<label class="chk"><input type="checkbox" id="ss-pr-${k}" checked> ${t}</label>`).join('')}</div>
     <details class="gd-more"><summary>More options</summary><div class="ss-form"><label>Bot difficulty<select id="ss-ar-diff"><option value="easy">Easy</option><option value="normal" selected>Normal</option><option value="hard">Hard</option></select></label><label>Warmup (s)<input id="ss-ar-warm" type="number" min="0" max="600" step="5" value="120" title="LAN lobby before the match · 0 starts at once"></label><label>Freeze time (s)<input id="ss-ar-freeze" type="number" min="0" max="15" step="1" value="15" title="Frozen at the start of every round (CS2's mp_freezetime) · 0–15, the host's choice"></label>${canHost && desktop ? '<label>LAN passcode<input id="ss-ar-pass" maxlength="12" autocomplete="off" placeholder="optional"></label>' : ''}</div></details>
     <div class="gd-go"><button id="ss-ar-solo" class="primary">Play solo<small>you and the bots</small></button>${canHost ? '<button id="ss-ar-host">Host LAN game<small>friends on your network join you</small></button>' : ''}<button id="ss-ar-join">Join LAN game<small>play in a friend's game</small></button></div>
     <p id="ss-ar-status" class="ss-note" hidden role="status"></p>
     <p class="ss-note"><b>Deathmatch</b>: everyone against everyone, every gun free (B). <b>Defuse</b>: Terrorists vs Counter-Terrorists, plant (5) or defuse (E) the bomb, first to 13. <b>Night Defuse</b>: the same at night — a flashlight on every gun (${labelOf('arena', 'a-flashlight')}), night vision goggles in the buy menu ($1250, ${labelOf('arena', 'a-nightvision')}). Esc in a match: settings, or leave.</p>`, el => {
      // Start: the chosen mode and map are sent once and confirmed from the room's own state before anyone enters.
      // Opening the room to the LAN restarts its listener; we wait for the reconnect instead of sending into the gap
      // (that gap used to drop the Defuse request and drop you into whatever arena the room still had).
      const status = el.querySelector('#ss-ar-status');
      const fail = msg => { status.textContent = msg; status.hidden = false; notify(msg); busy = false; el.querySelectorAll('#ss-ar-solo,#ss-ar-host').forEach(b => b.disabled = false); };
      let busy = false;
      const go = async host => {
        if (busy) return; busy = true; el.querySelectorAll('#ss-ar-solo,#ss-ar-host').forEach(b => b.disabled = true); status.hidden = false; status.textContent = 'Starting…';
        // Your name (Global Defensive has no face / engineer picker): saved, and used for the room and the scoreboard.
        { const nm = (el.querySelector('#ss-ar-name')?.value || '').trim() || 'Player'; try { localStorage.setItem('infra-name', nm); } catch {} dispatchEvent(new CustomEvent('gd-name', { detail: nm })); }
        const kind = el.querySelector('#ss-ar-kind').value, map = el.querySelector('#ss-ar-map').value, bots = +el.querySelector('#ss-ar-bots').value;
        const night = kind === 'night'; /* (GD 1.9.6: Night Defuse — Defuse's maps and rules, game.arena.night: gd-night.js) */ const practice = kind === 'practice' ? { bots: el.querySelector('#ss-pr-bots').value, ...Object.fromEntries(['ammo', 'impacts', /* GD practice, v53 HITS final: no recoil-dots toggle */ 'paths'].map(k => [k, el.querySelector('#ss-pr-' + k).checked])) } : null, want = practice ? 'dm' : night ? 'defuse' : kind;
        if (!MAP_LIST.some(m => m.id === map && (practice || m.kind === want) && mapOffered(m, userMapList().map(u => u.id)))) return fail('That map is not available for ' + (night ? 'Night Defuse' : kind === 'defuse' ? 'Defuse' : 'Deathmatch'));
        const before = lan.epoch;
        if (host && desktop) { try { const pass = el.querySelector('#ss-ar-pass')?.value.trim(); const h = await desktop.hostLan({ name: localStorage.getItem('infra-name') || 'Host', ...(pass ? { code: pass } : {}) }); await setInvite(h); if (h?.rebound && lan.connected) { status.textContent = 'Opening the room to your network…'; if (!(await lan.whenReady(12000, before))) return fail('The room did not come back after opening it to the LAN. Check the firewall and try Host again.'); } } catch (e) { return fail(e.message); } }
        if (!(await joinLocalRoom())) return fail('The arena runs on this computer’s room · start the game from the desktop app or the room server');
        if (host && !desktop) await setInvite(null);   // (the web room, `npm start`: the GD lobby shows the address friends type and the passcode — the invite bar is hidden in GD)
        if (!(await lan.whenReady(8000))) return fail('Not connected to the room yet');
        let out; try { out = await send({ type: 'mode', mode: 'arena', kind, map, bots, practice, teamSelect: true /* (CS2's team select: people pick their side in the M menu, nobody is put on one — arena-logic startArena) */, difficulty: el.querySelector('#ss-ar-diff')?.value || 'normal', lobby: !!host && !practice, warmup: +(el.querySelector('#ss-ar-warm')?.value ?? 120), freeze: +(el.querySelector('#ss-ar-freeze')?.value ?? 15) }); /* hosting: a 2-minute lobby for friends to join */ } catch (e) { return fail(e.message); }
        // Confirmed by the room's own state (the reply carries the new world): mode, kind and map must all match.
        const okNow = () => g().mode === 'arena' && g().arena?.kind === want && g().arena?.map === map && (want !== 'defuse' || g().combat?.d) && (!practice || g().arena?.practice) && !!g().arena?.night === night;
        const t0 = performance.now(); while (performance.now() - t0 < 4000 && !okNow()) await new Promise(r => setTimeout(r, 50));
        if (!okNow()) return fail('The room did not start ' + (night ? 'Night Defuse' : kind === 'defuse' ? 'Defuse' : 'Deathmatch') + ' on ' + ARENA_MAPS[map].name + (typeof out === 'string' ? ' (' + out + ')' : '') + '. Nothing was started; try again.');
        busy = false; rememberMenuMap(map); notify('Global Defensive · ' + (practice ? 'Practice · Esc for its settings' : night ? 'Night Defuse · flashlight ' + labelOf('arena', 'a-flashlight') + ', night vision ' + labelOf('arena', 'a-nightvision') + ' (buy it: B → Gear)' : kind === 'defuse' ? 'Defuse' : 'Deathmatch') + ' · ' + ARENA_MAPS[map].name + (host ? ' · hosting on your network' : '')); begin();
      };
      // Maps for the chosen mode (deathmatch: Freight Yard, Old Town · defuse: Dune, Plaza, Hamlet).
      const maps = () => { const k = el.querySelector('#ss-ar-kind').value, sel = el.querySelector('#ss-ar-map'), cur = sel.value, room = userMapList().map(u => u.id); sel.innerHTML = MAP_LIST.filter(m => (k === 'practice' || m.kind === (k === 'night' ? 'defuse' : k)) && mapOffered(m, room)).map(({ id, ...m }) => `<option value="${id}">${m.name}</option>`).join(''); if ([...sel.options].some(o => o.value === cur)) sel.value = cur; el.querySelector('#ss-ar-practice').hidden = k !== 'practice'; };   // practice: every map (file-only ones once the room has them: mapOffered)
      refreshUserMaps().then(() => maps());   // (the room's map files can add Overpass)
      if (asPractice) el.querySelector('#ss-ar-kind').value = 'practice';   // (the Practice card)
      el.querySelector('#ss-ar-kind').addEventListener('change', maps); maps();
      el.querySelector('#ss-ar-map').addEventListener('change', e => showArt(e.target.value));   // (b12 menu: the background shows the map picked)
      el.querySelector('#ss-ar-solo').addEventListener('click', () => go(false));
      el.querySelector('#ss-ar-host')?.addEventListener('click', () => go(true));
      el.querySelector('#ss-ar-join').addEventListener('click', () => { const nm = (el.querySelector('#ss-ar-name')?.value || '').trim(); if (nm) try { localStorage.setItem('infra-name', nm); } catch {} startJoin({ gd: true }); });
      if (asHost) { const h = el.querySelector('#ss-ar-host'); if (h) h.focus(); else { status.hidden = false; status.textContent = 'Hosting needs this computer\'s game room: start Global Defensive (the desktop app, or npm start) on this computer and open the address it shows.'; } }   // (the Host card)
    });
  }
  // Join a game on the network: the games found, the passcode and your name (or the host's address). Only Global
  // Defensive games: a typed address is asked first (/api/room) and an Infra Simulator room is refused.
  async function startJoin({ gd = true } = {}) {
    const info = await roomInfo(), params = new URLSearchParams(globalThis.location?.search || '');
    subPanel(`<h2>Join a LAN game</h2>${desktop?.discover ? '<div id="ss-found" class="ss-found"><small>Looking for games on your network…</small></div>' : ''}<div class="ss-form"><label>Your name<input id="ss-jname" maxlength="20" value="${esc(params.get('name') || localStorage.getItem('infra-name') || 'Player')}"></label><label>Passcode<input id="ss-code" maxlength="12" autocomplete="off" value="${esc(params.get('join') || '')}" placeholder="From the host"></label>${info && !desktop ? '' : `<label>Host address<input id="ss-addr" placeholder="192.168.1.20:${ROOM_PORT}"></label>`}<button id="ss-join" class="primary">Join room</button></div><p class="ss-note">Pick the game your friend hosts (it shows up here by itself) and type the passcode on their screen — or type their address. Their game decides the map and mode.</p><p id="ss-join-status" class="ss-note"></p>`, el => {
      // Games announced on this network by other desktop apps: one click fills the address and code and joins.
      if (desktop?.discover) { const box = el.querySelector('#ss-found'); let picked = ''; el.querySelector('#ss-code').addEventListener('keydown', e => { if (e.key === 'Enter') el.querySelector('#ss-join').click(); }); const poll = async () => { if (!box.isConnected) return; const list = await desktop.discover().catch(() => []);
        box.innerHTML = list.length ? '<b>Games on your network</b>' + list.map(gm => `<button class="ss-found-game" data-addr="${esc(gm.address)}" data-code="${esc(gm.code)}"><strong>${esc(gm.name)}</strong><span>${esc(gm.mode || 'LAN game')} · ${gm.players} player${gm.players === 1 ? '' : 's'} · ${esc(gm.address)}${gm.version ? ' · v' + esc(gm.version) : ''}</span><em>Select</em></button>`).join('') : '<small>No games found on this network yet · when a friend hosts, it appears here by itself (or type the address below)</small>';
        if (!picked) { let last = null; try { last = JSON.parse(localStorage.getItem('infra-last-lan') || 'null'); } catch {}
          const btns = [...box.querySelectorAll('[data-addr]')], again = last && btns.find(b => b.dataset.addr === last.addr), only = btns.length === 1 ? btns[0] : null, pick = again || only;
          if (pick) { picked = pick.dataset.addr; el.querySelector('#ss-addr').value = picked; const c = el.querySelector('#ss-code'); if (again && last.code && !c.value) c.value = last.code; c.focus();
            el.querySelector('#ss-join-status').textContent = again && last.code ? 'Last game found · press Join room (or Enter)' : 'Found ' + pick.querySelector('strong').textContent + ' · type its passcode and press Enter'; } }
        box.querySelectorAll('[data-addr]').forEach(btn => { btn.classList.toggle('on', btn.dataset.addr === picked); btn.onclick = () => { picked = btn.dataset.addr; el.querySelector('#ss-addr').value = picked; const c = el.querySelector('#ss-code'); c.value = ''; c.focus(); el.querySelector('#ss-join-status').textContent = 'Type the passcode ' + btn.querySelector('strong').textContent + ' gave you, then Join room (or press Enter).'; poll.now?.(); box.querySelectorAll('[data-addr]').forEach(x => x.classList.toggle('on', x === btn)); }; });
        setTimeout(poll, 1500); }; poll(); }
      el.querySelector('#ss-join').addEventListener('click', async () => {
        const name = el.querySelector('#ss-jname').value, code = el.querySelector('#ss-code').value, addr = el.querySelector('#ss-addr')?.value.trim();
        if (addr) {
          const status = el.querySelector('#ss-join-status'); let url;
          try { url = new URL((/^https?:/.test(addr) ? '' : 'http://') + addr); } catch { status.textContent = 'That address is not valid · type it as shown on the host, e.g. 192.168.1.20:' + ROOM_PORT; return; }
          if (!url.port) url.port = ROOM_PORT;                                                                // the desktop host's port
          // Check the host answers before leaving this screen (a wrong address or port used to leave a black window).
          status.textContent = 'Connecting to ' + url.host + '…';
          const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 5000);
          // A Global Defensive room answers /api/room to another page with its app id (lan/room.mjs: no passcode, key or
          // addresses); anything that answers but cannot be read that way — an Infra Simulator room — is not joined.
          const room = await fetch(url.origin + '/api/room', { signal: ctl.signal }).then(r => r.json().catch(() => ({})), () => null);
          const reachable = room ? true : await fetch(url.origin + '/api/room', { mode: 'no-cors', signal: ctl.signal }).then(() => true, () => false); clearTimeout(timer);
          const refused = joinRefusal(room, reachable);
          if (refused === 'unreachable') { status.innerHTML = `<b>Can't reach ${esc(url.host)}.</b> Use the address and port in the host's invite bar (top of their screen), be on the same network, and on the host allow Global Defensive through the firewall (private networks).${desktop && /Mac/i.test(navigator.platform || '') ? ' <b>On this Mac:</b> System Settings → Privacy &amp; Security → Local Network → turn on Global Defensive (macOS blocks an app from reaching your network until you allow it).' : ''}`; return; }
          if (refused) { status.innerHTML = `<b>${esc(url.host)} is not a Global Defensive game.</b> ${refused === 'infra' ? 'That is an Infra Simulator game, not Global Defensive.' : 'It may be an Infra Simulator game, or another program on that port.'} Global Defensive hosts use port ${ROOM_PORT}: type the address shown in the host's game.`; return; }
          try { localStorage.setItem('infra-last-lan', JSON.stringify({ addr: url.host, code, at: Date.now() })); } catch {}
          // (the desktop joins on plain http, the address checked above: the host's https twin — there for team voice's
          // microphone — needs its self-signed certificate accepted, a step Windows could fail; nothing else needs it)
          url.pathname = '/'; url.search = '?join=' + encodeURIComponent(code) + '&name=' + encodeURIComponent(name); location.href = url.href; return;
        }
        const ok = await lan.join({ name, code, hostKey: '' }); el.querySelector('#ss-join-status').textContent = ok ? 'Connected' : lan.status || 'Could not join';
        if (ok) begin();
      });
    });
    if (params.get('join') && info) $('ss-join')?.click();
  }
  function creditsHTML() {
    return `<div class="ss-credits"><h2>Credits</h2><p class="ss-credits-by">Global Defensive<br>created by</p><p class="ss-credits-name">Darja</p>
<dl><dt>Game design</dt><dd>Darja</dd><dt>Development</dt><dd>Darja</dd></dl>
<p class="ss-note">Built with Three.js and Electron. The third-party models, sounds and fonts and their licences are listed in CREDITS.md.<br>Thank you for playing, and to everyone who tested it on their LAN.</p></div>`;
  }
  $('start-screen').addEventListener('click', e => {
    const b = e.target.closest('[data-start]'); if (!b) return;
    const k = b.dataset.start, on = b.classList.contains('ss-chip') ? $('start-screen').querySelector('[data-start=arena]') : b;   // (Practice / Host / Join: Play's own buttons — Play stays lit)
    $('start-screen').querySelectorAll('.ss-card').forEach(x => { x.classList.toggle('active', x === on); if (x === on) x.setAttribute('aria-current', 'page'); else x.removeAttribute('aria-current'); });
    $('start-screen').querySelectorAll('.ss-chip').forEach(x => x.classList.toggle('active', x === b));
    if (k === 'arena') startArena(); else if (k === 'practice') startArena({ practice: true }); else if (k === 'host') startArena({ host: true });
    else if (k === 'join') startJoin({ gd: true });
    else if (k === 'loadout') { closeSub(); openLoadout(); }
    else if (k === 'settings') { showStart(false); fromStart = true; panel('settings'); }   // (closing it comes back here)
    else if (k === 'credits') subPanel(creditsHTML());
    else if (k === 'quit') desktop?.quit?.();
  });
  // The start screen's keys (lab.js leaves the keyboard alone while it is open): ↑ ↓ through the menu (cards, then
  // Settings · Credits · Quit), 1–3 open a card (never Quit), Esc closes the open panel back to the menu. Typing in a field is left alone
  // (Esc there leaves the field first: blur, then the next Esc closes the panel).
  addEventListener('keydown', e => { if (!startOpen || open || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return; const t = e.target, typing = /^(INPUT|SELECT|TEXTAREA)$/.test(t?.tagName || '');
    const S = $('start-screen'), items = [...S.querySelectorAll('.ss-rail [data-start]')];
    if (e.key === 'Escape') { if (typing) { e.preventDefault(); t.blur(); return; } if (!$('ss-sub').hidden) { e.preventDefault(); closeSub(); } return; }
    if (typing) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const i = items.indexOf(document.activeElement), n = items.length; items[i < 0 ? 0 : (i + (e.key === 'ArrowDown' ? 1 : n - 1)) % n]?.focus({ preventScroll: true }); return; }
    if (/^[1-3]$/.test(e.key) && !e.repeat) { const c = S.querySelectorAll('.ss-card')[+e.key - 1]; if (c && c.dataset.start !== 'quit') {   // (b12 review: no number key for Quit — one stray key must not close the app; click or Enter on it)
      e.preventDefault(); c.focus({ preventScroll: true }); c.click(); } } });

  // ---- Panel ---------------------------------------------------------------------------------------------
  // Global Defensive's own menu (Esc in a match): Resume, Settings, and one way out that says what it does —
  //  · alone: Leave match (the match ends, back to the start screen);
  //  · hosting (friends can join, or are in): the address and passcode to give them, and Stop hosting (the match ends
  //    for everyone, the room closes to the network);
  //  · in a friend's game: Leave game (you disconnect; they play on).
  const gdMenuOpen = () => !document.getElementById('gd-menu')?.hidden && !!document.getElementById('gd-menu');
  const humansIn = () => (lan.players || []).filter(p => !p.bot && p.role !== 'bot').length;
  const gdRole = () => lan.connected && !lan.canManageWorld ? 'guest' : (inviteText() || humansIn() > 1) ? 'host' : 'solo';
  // The start screen's backdrop: the last match's view, blurred and dimmed behind the menu (a picture of this session's
  // own frame, kept in memory only — never written anywhere). Drawn and read in one task: the canvas keeps no drawing
  // buffer after it is shown. One frame, once per leave: no cost while the menu is open.
  let lastBg = null;
  function grabBackdrop() { try { const R = globalThis.__infra?.renderer, cv = R?.domElement; if (!R || !cv?.toBlob || !ctx.scene || !ctx.camera || g().mode !== 'arena') return; R.render(ctx.scene, ctx.camera);
    cv.toBlob(b => { if (!b) return; if (lastBg) URL.revokeObjectURL(lastBg); lastBg = URL.createObjectURL(b); const S = $('start-screen'); S.style.setProperty('--ss-backdrop', `url("${lastBg}")`); S.querySelector('.ss-bg')?.classList.add('has-img'); }, 'image/jpeg', .7); } catch {} }
  async function gdLeave(role) {
    if (role === 'guest') { grabBackdrop(); lan.leave?.(); showStart(true); return; }
    if (role === 'host' && humansIn() > 1 && !confirm('Stop hosting? The match ends for everyone in it.')) return;
    grabBackdrop();
    await send({ type: 'mode', mode: 'free' }).catch(() => null);   // ('free': no match — gd-world.js)
    if (role === 'host') { await desktop?.stopHosting?.().catch(() => null); invite = null; renderInvite(); }
    showStart(true);
  }
  function gdMenu(on) {
    let m = document.getElementById('gd-menu');
    if (!m) { document.body.insertAdjacentHTML('beforeend', '<div id="gd-menu" hidden role="dialog" aria-label="Global Defensive menu"><div class="gm-card"><h2>GLOBAL DEFENSIVE</h2><p class="gm-sub"></p><p class="gm-invite" hidden></p><div class="gm-practice" hidden></div><button data-gm="resume">Resume <small>Esc</small></button><button data-gm="settings">Settings</button><button data-gm="loadout">Loadout</button><button data-gm="ptest">Performance test <small>25 s</small></button><button data-gm="leave">Leave match</button></div></div>'); m = document.getElementById('gd-menu');
      m.addEventListener('click', async e => { const b = e.target.closest('[data-gm]'); if (!b) return; const act = b.dataset.gm; gdMenu(false);
        if (act === 'collision') { COLLISION_VIEW.on = !COLLISION_VIEW.on; gdMenu(true); return; }   // (this screen only: what collides, drawn over the map — gd-collision-view.js)
        if (act === 'practice') { const P = g().arena?.practice || {}, k = b.dataset.k, next = k === 'bots' ? { bots: ({ stand: 'move', move: 'fight', fight: 'stand' })[P.bots] || 'stand' } : { [k]: !P[k] };
          const r = await lan.act({ type: 'arena', action: { type: 'practice', settings: next } }); if (r?.error) notify(r.error); gdMenu(true); return; }   // stays open: the next setting
        if (act === 'bot') { const r = await lan.act({ type: 'arena', action: { type: b.dataset.k === 'add' ? 'add-bot' : 'remove-bot' } }); notify(r?.error || (typeof r === 'string' ? r : r?.message) || ''); gdMenu(true); return; }
        if (act === 'resume') enter(); else if (act === 'ptest') { enter(); gdPerfTest?.start(); }   // (1.9.10: back into the match, then the 25 s test — gd-perf-test.js)
        else if (act === 'settings') panel('settings'); else if (act === 'loadout') openLoadout(() => gdMenu(true)); else if (act === 'leave') await gdLeave(b.dataset.role || 'solo'); }); }
    m.hidden = !on; document.body.classList.toggle('gd-menu-open', !!on); if (!on) return;
    { const P = g().arena?.practice, box = m.querySelector('.gm-practice'); box.hidden = !P;   // practice: its settings, changed here
      if (P) box.innerHTML = '<h3>Practice</h3>' + `<button data-gm="practice" data-k="bots">Bots: ${({ stand: 'stand still', move: 'move, don\'t shoot', fight: 'fight back' })[P.bots]}</button>` + [['ammo', 'Infinite ammo'], ['impacts', 'Bullet impacts'], /* GD practice, v53 HITS final: the recoil-dots toggle went with its panel (open-B #9) */ ['paths', 'Grenade paths']].map(([k, t]) => `<button data-gm="practice" data-k="${k}">${t}: ${P[k] ? 'on' : 'off'}</button>`).join('') + `<button data-gm="collision">Collision shapes: ${COLLISION_VIEW.on ? 'on' : 'off'}</button>` + '<button data-gm="bot" data-k="add">Add a bot</button><button data-gm="bot" data-k="remove">Remove a bot</button>'; }
    const A = g().arena, role = gdRole(), inv = inviteText(), leave = m.querySelector('[data-gm=leave]'), invEl = m.querySelector('.gm-invite');
    m.querySelector('.gm-sub').textContent = (A ? (A.practice ? 'Practice' : A.kind === 'defuse' ? 'Defuse' : 'Deathmatch') + ' · ' + (MAP_LIST.find(x => x.id === A.map)?.name || A.map) : '') + (role === 'host' ? ' · hosting' : role === 'guest' ? ' · in a LAN game' : '') + (humansIn() > 1 ? ' · ' + humansIn() + ' players' : '');
    leave.dataset.role = role; leave.innerHTML = role === 'host' ? 'Stop hosting <small>ends the match for everyone</small>' : role === 'guest' ? 'Leave game <small>the others play on</small>' : 'Leave match';
    invEl.hidden = !(role === 'host' && inv); if (!invEl.hidden) invEl.innerHTML = 'Friends join with ' + (inv.addrs.length ? inv.addrs.map(a => `<code>${esc(a)}</code>`).join(' or ') : 'this computer\'s address') + ' · passcode <code>' + esc(inv.code) + '</code>';
    if (document.pointerLockElement) document.exitPointerLock(); m.querySelector('[data-gm=resume]').focus(); }
  function panel(which = 'settings') { if (GD_SETTINGS_TABS.some(t => t[0] === which)) setTab = which; if (gdMode()) which = 'settings';   // Global Defensive: the settings, the only panel
    tab = which; open = true; if (document.pointerLockElement) document.exitPointerLock(); $('campaign-panel').hidden = false; document.body.classList.add('cp-open'); render(); }
  function close() { open = false; $('campaign-panel').hidden = true; document.body.classList.remove('cp-open'); }
  // Closing Settings: back to the start screen when it was opened there, else back into the match.
  const closeBack = () => { close(); if (fromStart) { fromStart = false; showStart(true); } else if (!startOpen) enter(); };
  $('cp-close').onclick = closeBack;
  // (b11 settings) the pages along the top, and "Use the quality's values" (Custom → the preset's own: CS2's preset row)
  $('campaign-panel').addEventListener('click', e => { const b = e.target.closest?.('[data-stab],[data-vadv]'); if (!b) return;
    if (b.dataset.stab) { setTab = gdTabOf(b.dataset.stab); capturing = null; render(); $('cp-body').scrollTop = 0; return; }
    if (b.dataset.vadv === 'reset') { gdResetAdvanced(settings); savePreferences(settings); render(); } });
  // (b15 colour) a look, or Reset (every colour slider to its default): saved and shown at once
  $('campaign-panel').addEventListener('click', e => { if (e.target.closest?.('[data-vsync-restart]')) globalThis.infraDesktop?.relaunch?.(); });   // (ITEM 19: Restart to apply VSync)
  $('campaign-panel').addEventListener('click', e => { const b = e.target.closest?.('[data-clook]'); if (!b) return; gdApplyLook(settings, b.dataset.clook === 'reset' ? 'cs2' : b.dataset.clook); savePreferences(settings); render(); });

  // Controls screen state: which context is shown, the search text, and the action waiting for a key.
  let ctlCtx = 'arena', ctlFilter = '', capturing = null;
  function finishCapture(code) {
    const id = capturing; capturing = null; if (!id || !code) { render(); return; }
    let r = rebind(ctlCtx, id, code);
    if (r.conflict && confirm(`That key is already used for "${r.conflict.label}". Swap the two?`)) r = rebind(ctlCtx, id, code, { swap: true });
    if (r.error) notify(r.error); render();
  }
  // Key capture runs before the game's own handlers and swallows the key.
  addEventListener('keydown', e => { if (!capturing) return; e.preventDefault(); e.stopImmediatePropagation(); finishCapture(e.code === 'Escape' ? null : e.code); }, true);
  addEventListener('mousedown', e => { if (!capturing || e.target.closest?.('[data-rebind]')) return; e.preventDefault(); e.stopImmediatePropagation(); finishCapture('Mouse' + e.button); }, true);
  addEventListener('wheel', e => { if (!capturing || Math.abs(e.deltaY) < 1) return; e.preventDefault(); e.stopImmediatePropagation(); finishCapture(e.deltaY > 0 ? 'WheelDown' : 'WheelUp'); }, { capture: true, passive: false });

  function settingsView() {
    const p = settings; ctlCtx = 'arena';   // Global Defensive's settings only (no walking pace, guidance or Infra controls)
    // (b11 settings) CS2's settings pages (gd-settings-pages.js: Video · Audio · Game · Keyboard / Mouse · Crosshair / Scopes —
    // its tab names and order, settings.vxml). Every row is the one it was, under the tab CS2 puts it in; nothing saved changes.
    // (v53 GUNS final: Global Defensive turns by CS2's sensitivity — Keyboard / Mouse below and the console's sensitivity; Infra Simulator's look slider is not here)
    const sel = (k, label, opts, title = '') => `<label${title ? ` title="${title}"` : ''}>${label}<select data-set="${k}">${opts.map(([v, t]) => `<option value="${v}" ${String(p[k] ?? 'auto') === String(v) ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`, A = [['auto', 'Auto (Graphics quality)']];
    const env = gdVideoEnv(), d = loadGdDevice(), kept = gdKeptGraphics(d), cur = GD_PRESET_NAMES.includes(p.gdPreset) ? p.gdPreset : p.gdPreset === 'auto' || !kept ? 'auto' : kept;
    const pages = {
      video: () => `<h3>Video</h3><div class="set-grid gd-video">${gdDisplayRowsHTML(p, env)}
     <label>Brightness · ${Math.round((+p.brightness || 1) * 100)} %<input data-set="brightness" type="range" min="0.6" max="1.6" step="0.05" value="${+p.brightness || 1}"></label></div>
     ${gdFovNoteHTML(p, env)}
     ${gdColorHTML(p, artNow)}
     <h3>Frame rate and graphics</h3><div class="set-grid gd-quality">
     <label title="${fpsTitle(p)}">Maximum FPS in game<select data-set="fpsCap">${fpsOptionsHTML(p)}</select></label>
     ${vsyncHTML()}
     ${gdFpsTargetHTML(p, displayHz() || +p.fpsHz || 0)}
     ${gdQualityHTML(cur, { preset: AUTOQ_LIVE.q?.status?.preset || gdAutoPreset(d), target: AUTOQ_LIVE.target })}</div>
     ${gdAutoStatusHTML(cur, gdIsCustom(p))}
     <details class="gd-adv" data-key="vid-adv"><summary>Advanced video</summary><div class="set-grid">
     ${[sel('shadows', 'Shadows', [...A, ['off', 'Off (fastest)'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High (sharpest)']], 'Real shadows from the sun and lamps: the higher, the sharper (and the more the GPU works)'),
         sel('shadowEdges', 'Shadow edges', [['soft', 'Soft'], ['sharp', 'Sharp (faster)']]),
         sel('glow', 'Glow', [...A, ['on', 'On'], ['off', 'Off (faster)']], 'A soft glow round lamps, neon, screens and muzzle flashes'),
         sel('antialias', 'Anti-aliasing', [...A, ['0', 'Standard'], ['2', 'MSAA 2×'], ['4', 'MSAA 4× (smoothest edges)']], 'Smooth edges on the glow / shadow picture (costs most on Retina screens: MSAA 2× alone can cost a third of the frames on Medium)'),
         sel('reflections', 'Reflections', [['auto', 'Auto (Graphics quality)'], ['on', 'On'], ['off', 'Off (faster)']]),
         sel('textures', 'Texture quality', [...A, ['low', 'Low · 512 px'], ['medium', 'Medium · 1024 px'], ['high', 'High · 2048 px (more video memory)']], 'Pictures on guns, players and map files — takes effect on the next map or restart'),
         sel('filtering', 'Texture filtering', [...A, ['2', '2×'], ['4', '4×'], ['8', '8×'], ['16', '16× (sharpest at a slant)']]),
         sel('detail', 'Map detail', [...A, ['low', 'Near (faster)'], ['medium', 'Normal'], ['high', 'Far']], 'How far map props keep their full model and stay drawn'),
         sel('tonemap', 'Tone mapping', [['off', 'Off (colours as they are)'], ['filmic', 'Filmic (ACES)'], ['agx', 'AgX (soft highlights)']], 'How bright colours roll off: like a camera instead of clipping'),
         sel('rim', 'Player outline', [['on', 'On (players stand out in the dark)'], ['off', 'Off']]),
         `<label title="How strong the sun shines on a CS2 map: sunlit walls and floors brighter or dimmer, the shade as it is">Sun light · ${Math.round((+p.sunLight || 1) * 100)} %<input data-set="sunLight" type="range" min="0.3" max="1.5" step="0.05" value="${+p.sunLight || 1}"></label>`,
         `<label>Resolution scale<select data-set="resolutionScale">${[[1, '100 %'], [.85, '85 %'], [.7, '70 % (fastest)']].map(([v, t]) => `<option value="${v}" ${+(p.resolutionScale ?? 1) === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`,
         sel('dynRes', 'Dynamic resolution', [['auto', 'Auto (on for Low and Medium)'], ['on', 'On'], ['off', 'Off (fixed resolution)']], 'Steps the render scale down between rounds when the frame rate cannot hold its target, and back up when it can; never mid-fight'),          `<label>Field of view · ${p.fov}°<input data-set="fov" type="range" min="60" max="100" value="${p.fov}"></label>`].join('\n     ')}</div>
     <p class="cp-muted">"Auto" follows the Graphics quality. Picking a quality sets these back to Auto, as CS2's presets do.</p></details>`,
      audio: () => `<h3>Audio</h3><div class="set-grid">${(() => { const v = getVolumes(); return [['master', 'Master'], ['effects', 'Game effects'], ['voice', 'Team voice'], ['music', 'Music'], ['ui', 'Interface']].map(([k, l]) => `<label>${l} · ${Math.round(v[k] * 100)}%<input type="range" data-vol="${k}" id="vol-${k}" min="0" max="1" step=".05" value="${v[k]}"></label>`).join(''); })()}</div>
     <h3>Music</h3><div class="set-grid">${musicKitHTML(p, undefined, () => { if (open) render(); })}${freezeKitHTML(p, musicKits(), kitName)}</div>
     ${voiceHTML()}`,
      game: () => `<h3>Game</h3><div class="set-grid"><label class="chk"><input type="checkbox" data-set="autoRescope" ${p.autoRescope !== false ? 'checked' : ''}> Auto re-scope after a sniper shot</label><label class="chk"><input type="checkbox" data-set="viewBob" ${p.viewBob !== false ? 'checked' : ''}> Gun bob while moving</label><label class="chk" title="CS2's jump-throw without a bind: pressing Jump while you hold a grenade's pin also lets it go on the same tick (a bindable Jump-throw is in Controls)"><input type="checkbox" data-set="jumpRelease" ${p.jumpRelease ? 'checked' : ''}> Jump-throw with Jump <small>(holding a grenade)</small></label><label>Gun hand<select data-set="gunHand"><option value="right" ${p.gunHand !== 'left' ? 'selected' : ''}>Right</option><option value="left" ${p.gunHand === 'left' ? 'selected' : ''}>Left</option></select></label><label class="chk" title="CS2's blood: a spray where a bullet or knife hits, and splats on the walls and floor behind (cleared each round)"><input type="checkbox" data-set="blood" ${p.blood !== false ? 'checked' : ''}> Blood</label>${/* (v53 FEEDBACK, spec addendum 15: Global Defensive only — per user, stored with the preferences; live-settings.js) */ ''}<label title="CS2: each gun's own tracer frequency from CS2's files (rifles and SMGs every third bullet, pistols, snipers and shotguns every bullet, silenced guns none). Every bullet: a tracer on every shot">Bullet tracers<select data-set="tracers"><option value="cs2" ${p.tracers !== 'every' ? 'selected' : ''}>CS2</option><option value="every" ${p.tracers === 'every' ? 'selected' : ''}>Every bullet</option></select></label><label title="CS2 has no hit marker; On: a white X on a hit (red for a kill, an extra tick for a headshot). The headshot sounds play either way">Hit marker<select data-set="hitMarker"><option value="off" ${p.hitMarker !== 'on' ? 'selected' : ''}>Off (CS2)</option><option value="on" ${p.hitMarker === 'on' ? 'selected' : ''}>On</option></select></label></div><p class="cp-muted">Auto re-scope: after an AWP / SSG 08 shot the scope comes back by itself once the bolt is worked (off: right-click to scope again).</p>
     <h3>Interface</h3><div class="set-grid">${['showFPS', 'showControls'].map(k => `<label class="chk"><input type="checkbox" data-set="${k}" ${p[k] ? 'checked' : ''}> ${({ showFPS: 'Show FPS', showControls: 'Show control hints' })[k]}</label>`).join('')}<label class="chk"><input type="checkbox" data-set="gdPerf" ${p.gdPerf ? 'checked' : ''}> Performance overlay <small>(F9 in a match)</small></label><label>Text size<select data-set="uiScale">${[1, 1.15, 1.3].map(v => `<option ${p.uiScale === v ? 'selected' : ''}>${v}</option>`).join('')}</select></label></div>
     ${hudEditorHTML()}
     ${radarEditorHTML()}
     <details class="gd-adv" data-key="game-content"><summary>Models, maps and diagnostics</summary>
     <h3>Arena characters</h3><div class="cp-row"><button data-csimp="t">Import Terrorist models…</button><button data-csimp="ct">Import Counter-Terrorist models…</button><button data-csimp="clear">Remove imported</button></div><p class="cp-muted">Counter-Strike 1.6 player models (.mdl, or a .zip with .mdl files inside) from your own computer. They stay on this computer only. Imported now: ${(ctx.characters?.counts?.() || { t: 0, ct: 0 }).t} Terrorist · ${(ctx.characters?.counts?.() || { t: 0, ct: 0 }).ct} Counter-Terrorist. The desktop app also finds them by itself in a Steam install of CS 1.6. Without them the arena uses the built-in Terrorist / Counter-Terrorist gear.</p>
     <h3>Models and maps</h3><div class="cp-row"><button data-pack="import">Import asset pack (.zip)…</button></div><p class="cp-muted">Counter-Strike 2 agents, guns, knives and the maps from one asset pack — “Global Defensive Assets.zip” (or an older “Infra Simulator Assets.zip”), made by tools/import-cs2-models.mjs on the computer they were downloaded on. Or the Global Defensive assets folder (“Global Defensive Assets …”, or an older “Infra Simulator Assets …”) zipped whole: Finder → Compress. Installed for this room: everyone who joins sees them. They stay on this computer; the game never ships them.</p>${desktop?.importInfra ? `
     <div class="cp-row"><button data-go="import-infra">Copy models and maps from Infra Simulator…</button></div><p class="cp-muted">Infra Simulator's models and maps (and your gun skins) copied into Global Defensive's own folder, as File → Copy models and maps from Infra Simulator… does. Infra Simulator's folder is never changed. Leave the match first: the game room restarts.</p>` : ''}
     <div class="cp-row"><button data-go="diagnostics">Copy performance diagnostics</button></div><p class="cp-muted">Diagnostics contain the graphics hardware, settings, frame times and mode, never names, passwords, room codes or saves. Turn on “Show FPS” for the live overlay.</p></details>`,
      kbm: () => `<h3>Keyboard &amp; Mouse Settings</h3><div class="set-grid gd-mouse">${gdMouseRowHTML(p)}<label class="chk"><input type="checkbox" data-set="invertY" ${p.invertY ? 'checked' : ''}> Reverse mouse <small>(invert Y)</small></label></div>
     <h3>Keys</h3>
     <input id="ctl-search" class="ctl-search" placeholder="Search controls…" value="${esc(ctlFilter)}"><table class="ctl"><tbody><tr><td><kbd>Mouse</kbd></td><td>Look</td><td></td></tr>${actionsIn(ctlCtx).filter(a => !ctlFilter || a.label.toLowerCase().includes(ctlFilter.toLowerCase())).map(a => `<tr><td><button class="ctl-key${capturing === a.id ? ' wait' : ''}" data-rebind="${a.id}">${capturing === a.id ? 'Press a key… (Esc cancels)' : esc(labelOf(ctlCtx, a.id))}</button></td><td>${esc(a.label)}</td><td><button class="ctl-x" data-unbind="${a.id}" title="Unbind">×</button></td></tr>`).join('')}<tr><td><kbd>Esc</kbd></td><td>Menu (fixed)</td><td></td></tr></tbody></table>
     <div class="cp-row"><button data-ctl="reset">Reset ${esc(CONTEXTS[ctlCtx].split(' (')[0])}</button><button data-ctl="reset-all">Reset all</button><button data-ctl="export">Export controls</button><button data-ctl="import">Import controls</button></div><p class="cp-muted">Controls are saved on this computer only. Joining a LAN room never changes them.</p>`,
      crosshair: () => crosshairEditorHTML(loadCrosshair()),
    };
    return (pages[gdTabOf(setTab)] || pages.video)();
  }

  // (b15 colour) a colour slider moved: its value and the look buttons updated in place (no redraw: the drag goes on), the
  // picture changed by the save's infra-preferences event (graphics.js, the preview).
  function colorRow(k, input) { const row = GD_COLOR_ROWS.find(r => GD_COLOR_KEYS[r[0]] === k); if (!row) return false; const c = gdColorOf(settings), look = gdLookOf(c), lab = input.closest('label');
    if (lab?.firstChild?.nodeType === 3) lab.firstChild.textContent = row[1] + ' · ' + gdColorValue(row[0], c[row[0]]);
    document.querySelectorAll('#campaign-panel [data-clook]').forEach(b => { if (b.dataset.clook !== 'reset') b.setAttribute('aria-pressed', String(b.dataset.clook === look)); }); const now = document.querySelector('#campaign-panel [data-clook-now]'); if (now) now.textContent = look === 'custom' ? 'Custom' : ''; return true; }
  function render() {
    if (!open) return; setTimeout(() => { if (document.getElementById('vc-in')) fillVoice(); });
    tab = 'settings';
    $('cp-title').textContent = 'SETTINGS'; $('cp-context').textContent = 'Global Defensive'; { const nav = $('cp-nav'), h = gdTabsHTML(setTab); if (nav.innerHTML !== h) nav.innerHTML = h; }   // (b11 settings: CS2's pages along the top; no money or room)
    const el = $('cp-body');
    // Keep what the player opened or chose (sections, scroll) across the live refresh.
    const keep = {}; el.querySelectorAll?.('[data-key]').forEach(x => keep[x.dataset.key] = x.tagName === 'DETAILS' ? x.open : x.value); const scroll = el.scrollTop, same = el.dataset.tab === tab + ':' + gdTabOf(setTab);
    el.innerHTML = settingsView();
    el.dataset.tab = tab + ':' + gdTabOf(setTab); gdSyncColor(settings);   // (b15 colour: the new preview picture under the filter)
    if (same) { el.querySelectorAll?.('[data-key]').forEach(x => { const v = keep[x.dataset.key]; if (v === undefined) return; if (x.tagName === 'DETAILS') x.open = v; else x.value = v; }); el.scrollTop = scroll; }
  }
  $('campaign-panel').addEventListener('click', e => { if (e.target.closest?.('[data-xh-reset]')) { saveCrosshair({ ...CROSSHAIR_DEFAULT }); render(); return; }
    /* v53 HUD: CS2's crosshair code — copy yours, import one (CS2's confirm and error words: gd-crosshair.js) */
    if (e.target.closest?.('[data-xh-copy]')) { const t = gdXhCode(loadCrosshair()); try { navigator.clipboard?.writeText(t).catch(() => {}); } catch {} const m = document.querySelector('#campaign-panel .xh-msg'); if (m) m.textContent = 'Copied'; return; }
    if (e.target.closest?.('[data-xh-import]')) { const inp = document.querySelector('#campaign-panel [data-xh-paste]'), c = gdXhFromCode(inp?.value, loadCrosshair()), m = document.querySelector('#campaign-panel .xh-msg'); if (!c) { if (m) m.textContent = 'Invalid or old crosshair code'; return; } if (!confirm('Replace current crosshair?')) return; saveCrosshair(c); render(); return; }
    const t = e.target.closest('button'); if (!t) return;
    const go = t.dataset.go;
    if (go === 'diagnostics') { const text = JSON.stringify(globalThis.__infraDiagnostics?.() || {}, null, 2); navigator.clipboard?.writeText(text).then(() => notify('Diagnostics copied · paste them into your message'), () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = 'gd-diagnostics.json'; a.click(); notify('Diagnostics saved as gd-diagnostics.json'); }); }
    // Infra Simulator's models and maps into this game's folder (desktop app: it asks, copies, restarts the room and reloads).
    else if (go === 'import-infra') { desktop?.importInfra?.().then(r => { const why = { busy: 'Already copying', 'in-match': 'Leave the match first', 'not-local': 'Only on the computer that runs the game' }[r?.reason]; if (why) notify(why); }, err => notify(err.message)); }
  });
  $('campaign-panel').addEventListener('click', e => { const vb = e.target.closest?.('[data-vc]'), v = ctx.voice?.(); if (!vb || !v) return;
    if (vb.dataset.vc === 'toggle') { if (v.status === 'on') { v.disable(); render(); } else { render(); v.enable().then(() => render()); } }
    if (vb.dataset.vc === 'test') v.test(); });
  $('campaign-panel').addEventListener('change', e => { const v = ctx.voice?.(), t = e.target; if (!v || !t.dataset) return;
    if (t.dataset.vcm === 'mute') v.setMicMuted(t.checked); if (t.dataset.vcsel === 'in') v.setInput(t.value); if (t.dataset.vcsel === 'out') v.setOutput(t.value); });
  wireRadarEditor($('campaign-panel'), () => render());   /* (the radar section: saved and applied at once, its preview redrawn) */
  wireHudEditor($('campaign-panel'), () => render());   /* (v53 stage 4, Global Defensive's HUD section: saved and applied at once) */
  $('campaign-panel').addEventListener('input', e => { const t = e.target; if (!t.dataset?.vol) return; setVolumes({ [t.dataset.vol]: +t.value }); const lab = t.closest('label'); if (lab) lab.firstChild.textContent = lab.firstChild.textContent.replace(/· \d+%/, '· ' + Math.round(t.value * 100) + '%'); });
  $('campaign-panel').addEventListener('input', e => { const v = ctx.voice?.(), t = e.target; if (!v || !t.dataset?.vcr) return; if (t.dataset.vcr === 'gain') v.setMicGain(t.value); else v.setVolume(t.value); const lab = t.closest('label'); if (lab) lab.firstChild.textContent = (t.dataset.vcr === 'gain' ? 'Microphone volume · ' : 'Team mates’ voices · ') + Math.round(t.value * 100) + '%'; });
  $('campaign-panel').addEventListener('click', e => {
    // Asset pack (.zip of models and maps): sent to the room (this computer's, when hosting), which installs it; the page then reloads to use it.
    if (e.target.closest?.('[data-pack]')) { const f = document.createElement('input'); f.type = 'file'; f.accept = '.zip';
      f.onchange = async () => { const file = f.files?.[0]; if (!file) return; notify('Installing ' + file.name + '…');
        try { const lan = globalThis.__infra?.lab?.lan, r = lan?.upload ? await lan.upload('user-assets/pack', file) : await fetch('/api/user-assets/pack', { method: 'POST', body: file }).then(async x => { const d = await x.json().catch(() => ({})); if (!x.ok) throw new Error(d.error || 'HTTP ' + x.status); return d; });
          notify('Asset pack installed: ' + r.files + ' model files, ' + r.maps + ' maps. Reloading…'); setTimeout(() => location.reload(), 1500); } catch (err) { notify(err.message); } };
      f.click(); return; }
    const imp = e.target.closest?.('[data-csimp]');
    if (imp) { const team = imp.dataset.csimp, chars = ctx.characters; if (!chars) return;
      if (team === 'clear') { if (confirm('Remove the imported arena character models from this computer?')) chars.clear().then(() => { notify('Imported characters removed'); render(); }); return; }
      const f = document.createElement('input'); f.type = 'file'; f.multiple = true; f.accept = '.mdl,.zip';
      f.onchange = () => chars.import(team, [...f.files]).then(n => { notify('Imported ' + n + (team === 't' ? ' Terrorist' : ' Counter-Terrorist') + ' model' + (n > 1 ? 's' : '')); render(); }, err => notify(err.message)); f.click(); return; }
    const t = e.target.closest?.('[data-rebind],[data-unbind],[data-ctl]'); if (!t) return;
    if (t.dataset.rebind) { capturing = capturing === t.dataset.rebind ? null : t.dataset.rebind; render(); return; }
    if (t.dataset.unbind) { unbind(ctlCtx, t.dataset.unbind); render(); return; }
    const a = t.dataset.ctl;
    if (a === 'reset' && confirm('Restore the default keys for ' + CONTEXTS[ctlCtx] + '?')) resetContext(ctlCtx);
    if (a === 'reset-all' && confirm('Restore the default keys everywhere?')) resetAll();
    if (a === 'export') { const url = URL.createObjectURL(new Blob([exportBindings()], { type: 'application/json' })), l = document.createElement('a'); l.href = url; l.download = 'gd-controls.json'; l.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); }
    if (a === 'import') { const f = document.createElement('input'); f.type = 'file'; f.accept = '.json,application/json'; f.onchange = async () => { try { importBindings(await f.files[0].text()); notify('Controls imported'); } catch (err) { notify('Could not import: ' + err.message + ' · your current controls are kept'); } render(); }; f.click(); }
    render();
  });
  $('campaign-panel').addEventListener('input', e => { if (e.target.id === 'ctl-search') { ctlFilter = e.target.value; const pos = e.target.selectionStart; render(); const el = $('ctl-search'); el?.focus(); el?.setSelectionRange(pos, pos); return; } const xk = e.target.dataset?.xh; if (xk) { const c = loadCrosshair(); c[xk] = e.target.type === 'checkbox' ? e.target.checked : e.target.type === 'range' ? +e.target.value : e.target.value; saveCrosshair(c); const pv = document.querySelector('#campaign-panel .xh-preview'); if (pv) pv.innerHTML = crosshairHTML(c); const lab = e.target.closest('label'); if (lab && e.target.type === 'range') lab.firstChild.textContent = lab.firstChild.textContent.replace(/· [\d.]+/, '· ' + e.target.value); return; } const k = e.target.dataset.set; if (!k) return; if (k === 'fpsCap') { const v = e.target.value; settings.fpsCapAuto = v === 'auto'; if (v !== 'auto') settings.fpsCap = fpsCapOf(+v); savePreferences(settings); render(); return; }   /* (ITEM 19: VSync — the desktop app saves it for the next start) */ if (k === 'angle') { const D = globalThis.infraDesktop; if (D?.angle) D.angle(e.target.value).then(r => { if (r && VSYNC_LIVE.info) VSYNC_LIVE.info = { ...VSYNC_LIVE.info, angleSaved: r.saved }; render(); }, () => render()); return; }   /* (1.9.8: the graphics backend — saved for the next start) */ if (k === 'vsync') { const D = globalThis.infraDesktop; if (D?.vsync) D.vsync(e.target.value === 'on').then(r => { if (r && VSYNC_LIVE.info) VSYNC_LIVE.info = { ...VSYNC_LIVE.info, vsyncSaved: !!r.saved }; render(); }, () => render()); return; }   /* (b11 settings: a quality picked sets the advanced options back to Auto, as CS2's presets do; the FPS target is a number) */ if (k === 'gdPreset') { settings.gdPreset = e.target.value; gdResetAdvanced(settings); savePreferences(settings); render(); return; } if (k === 'gdFpsTarget') { settings.gdFpsTarget = +e.target.value; savePreferences(settings); render(); return; }   /* (Auto: savePreferences sets the display's cap) */ settings[k] = e.target.type === 'checkbox' ? e.target.checked : ['look', 'speed', 'fov', 'uiScale', 'resolutionScale', 'fpsCap', 'brightness', 'sunLight', 'colorGamma', 'colorContrast', 'colorSaturation', 'colorTemp'].includes(k) ? +e.target.value : e.target.value; savePreferences(settings); if (colorRow(k, e.target)) return; if (k === 'fov' || k === 'brightness' || k === 'sunLight' || k === 'gdAspect' || ['shadows', 'glow', 'antialias', 'reflections', 'textures', 'filtering', 'detail'].includes(k)) render(); });
  // A fresh copy saved elsewhere (the console's fps_max, Auto following a display change: player-preferences.js): lab's
  // Settings object — saved whole by this panel — takes its frame rate fields (app.js copies fpsCap only), and an open
  // Settings panel shows the new Auto value.
  addEventListener('infra-preferences', e => { const d = e.detail; if (!d || d === settings || !('fpsCap' in d)) return; const hz = settings.fpsHz; settings.fpsCap = d.fpsCap; if ('fpsCapAuto' in d) settings.fpsCapAuto = d.fpsCapAuto === true; if (d.fpsCapV) settings.fpsCapV = d.fpsCapV; if (d.fpsHz) settings.fpsHz = d.fpsHz; if (open && tab === 'settings' && hz !== settings.fpsHz) render(); });

  // Every frame (lab.js): the host's invite bar kept in step with the room, and the click-to-look hint.
  let lastAQ = 0;
  function update() {
    if (open && setTab === 'video' && performance.now() - lastAQ > 1000) { lastAQ = performance.now(); const q = document.querySelector('#cp-body [data-autoq]'); if (q && !q.matches(':hover')) { const cur = q.outerHTML, nx = gdAutoStatusHTML(settings.gdPreset === 'auto' || !GD_PRESET_NAMES.includes(settings.gdPreset) && !gdKeptGraphics(loadGdDevice()) ? 'auto' : GD_PRESET_NAMES.includes(settings.gdPreset) ? settings.gdPreset : gdKeptGraphics(loadGdDevice()), gdIsCustom(settings)); if (cur !== nx) q.outerHTML = nx; } }   // (b11 settings: what Auto chose, live)
    if (performance.now() - lastHUD > 400) { lastHUD = performance.now(); if (inviteBar.hidden === (!!invite && lan.connected && lan.canManageWorld)) renderInvite(); }
    $('resume-hint').hidden = !(document.body.classList.contains?.('walking') && !document.pointerLockElement && !open && !startOpen && !lan.isOpen);
  }
  // Esc (the only key lab.js hands this menu; the start screen keeps its own): closes Settings — back to where it was
  // opened — or, in a match, opens and closes Global Defensive's menu.
  function key(k) {
    if (startOpen) return false;
    if (k === 'escape' && gdMode()) { if (open) closeBack(); else gdMenu(!gdMenuOpen()); return true; }   // Global Defensive: its own menu
    return false;
  }
  // First load: the start screen. A ?join= link goes straight to the join form (and joins when the passcode is in it).
  showStart(true); if (new URLSearchParams(globalThis.location?.search || '').get('join')) startJoin({ gd: true });
  return { get invite() { return inviteText(); }, update, key, panel, close, showStart, get isOpen() { return open || startOpen || !!loView; }, get gdMenuOpen() { return gdMode() && gdMenuOpen(); }, gdMenuClose() { if (gdMenuOpen()) gdMenu(false); }, get onStartScreen() { return startOpen; }, get startOpen() { return startOpen; }, render };
}