// Global Defensive's Settings in pages, as CS2's settings screen (b11 settings step). The tabs, their names and order are CS2's
// (FILES: pak01_dir.vpk panorama/layout/settings/settings.vxml_c, the "SettingsNavBar" radio buttons, English names from
// resource/csgo_english.txt): [Search] · New · Video · Audio · Game · Keyboard / Mouse · Crosshair / Scopes. GD keeps the five
// it has rows for (no search, no "New" promotions). Inside each tab CS2's own sections (settings_video.vxml: "Video" with
// Display Mode / Aspect Ratio / Resolution / Brightness, then "Advanced Video" with the presets, frame pacing and the
// per-effect options; settings_audio.vxml: Audio · Voice · Music; settings_game.vxml: Game · Hud · Radar …;
// settings_kbmouse.vxml: "Keyboard & Mouse Settings" (Reverse Mouse, Mouse Sensitivity) then the keys;
// settings_crosshair.vxml). The Video tab is kept simple (the owner): the few rows that matter, the per-effect options
// folded under "Advanced video".
import { PRESET_NAMES, presetsFor } from './gd-preset.js';
import { FPS_TARGETS, targetOf, AUTOQ_LIVE } from './gd-auto-quality.js';
import { COLOR_LOOKS, COLOR_RANGE, COLOR_KEYS, colorOf, lookOf } from './gd-color.js';
export const SETTINGS_TABS = Object.freeze([['video', 'Video'], ['audio', 'Audio'], ['game', 'Game'], ['kbm', 'Keyboard / Mouse'], ['crosshair', 'Crosshair / Scopes']]);
export const tabOf = id => SETTINGS_TABS.some(t => t[0] === id) ? id : 'video';
export const tabsHTML = cur => SETTINGS_TABS.map(([id, t]) => `<button type="button" data-stab="${id}" aria-pressed="${tabOf(cur) === id}">${t}</button>`).join('');
// The per-effect options under Advanced video: 'auto' follows the graphics quality. Picking a quality sets them all back to
// it, as CS2's preset does (settings_video.vxml: a preset row with "Custom" when a value differs).
export const ADVANCED_KEYS = Object.freeze(['shadows', 'glow', 'antialias', 'textures', 'filtering', 'detail', 'dynRes']);   // (b15 ITEM 20: dynRes, the Dynamic resolution — gd-preset.js dynResOn)
export const REFLECT_AUTO = 'auto';
export const isCustom = p => ADVANCED_KEYS.some(k => p?.[k] !== undefined && String(p[k]) !== 'auto') || (p?.reflections !== undefined && p.reflections !== 'auto');
export function resetAdvanced(p) { for (const k of ADVANCED_KEYS) if (p[k] !== undefined) p[k] = 'auto'; if (p.reflections !== undefined) p.reflections = 'auto'; return p; }
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// "FPS target": what Auto keeps the game at (gd-auto-quality.js). Above the display's refresh: greyed, as the frame rate limit's.
export function fpsTargetHTML(p, hz = 0) {
  const t = targetOf(p), list = FPS_TARGETS.includes(t) ? FPS_TARGETS : [...FPS_TARGETS, t].sort((a, b) => a - b);
  return `<label title="Graphics quality Auto picks the highest quality that holds this many frames per second on this computer (it measures your matches). Never above your display's refresh or your FPS limit">FPS target<select data-set="gdFpsTarget">${list.map(v => { const up = hz > 0 && v > hz + 1; return `<option value="${v}" ${v === t ? 'selected' : ''}${up ? ' style="color:#8b949b"' : ''}>${v} FPS${up ? ' · above your display' : ''}</option>`; }).join('')}</select></label>`;
}
// "Graphics quality": Auto (the FPS target decides — the preset it chose shown) or one quality, which is respected.
// cur: the saved choice ('auto' or a preset); auto: { preset (in use / to start with), target, state, fps }.
export function qualityHTML(cur, auto = {}) {
  const a = auto.preset || 'Medium', opts = [['auto', `Auto · ${a} (target ${auto.target || 60} FPS)`], ...presetsFor().map(n => [n, n + ({ Ultra: ' (desktop GPU)', Low: ' · no graphics card', 'Very Low': ' · software rendering', Lowest: ' · weak laptop (Windows)' }[n] || '')])];
  return `<label title="Auto: measures your matches and picks the highest quality that holds your FPS target (steps down quickly when frames are missed, up slowly when there is room, at a quiet moment — freeze time or a round's end). A quality you pick stays as you picked it">Graphics quality<select data-set="gdPreset">${opts.map(([v, t]) => `<option value="${v}" ${cur === v ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
}
// The line under the quality row: what Auto is doing now.
export function autoStatusHTML(cur, custom) {
  const q = AUTOQ_LIVE.q, s = q?.status, auto = cur === 'auto';
  const last = s?.changes?.length ? s.changes[s.changes.length - 1] : null;
  const what = !auto ? `${esc(cur)} as you picked it.` : !s ? 'Auto: measured in your next match.'
    : `Auto: <b>${esc(s.preset)}</b> for ${s.target} FPS${s.pending ? ` · switching to ${esc(s.pending)} at the next quiet moment` : s.state === 'holding' ? ' · holding' : s.state === 'missing' ? ' · frames missed' : s.state === 'paused' || s.state === 'measuring' ? ' · measured in a match' : ''}${s.fps && auto ? ` (last ${s.fps} FPS)` : ''}${last ? ` · last change ${esc(last.from)} → ${esc(last.to)}` : ''}.`;
  return `<p class="cp-muted gd-autoq" data-autoq>${what}${custom ? ' Some advanced options are set by hand (Custom) <button type="button" data-vadv="reset">Use the quality\'s values</button>' : ''}</p>`;
}
// (b12 freezemusic — the user: "freeze time song should be selectable separate") Settings → Audio → Music: the freeze's
// music on its own, beside the Music kit row — Same as music kit (the default), Off, or any kit imported on this computer
// (kits: gd-sounds.js musicKits; name: its kitName). The kit's round-start pair (StartRound in the freeze, StartAction at
// its end); the rest of the round stays the music kit's. Saved as player-preferences freezeKit (gd-menu.js's data-set save).
export function freezeKitHTML(p, kits = [], name = k => k) {
  const cur = p?.freezeKit || 'same', has = kits.includes(cur), opts = [['same', 'Same as music kit'], ['off', 'Off'], ...kits.map(k => [k, name(k)])];
  return `<label title="The music of the freeze time (the round's start) on its own: another kit's freeze track, or none. Your music kit keeps the rest — the round's end, the MVP anthem, the bomb and the last 10 seconds. Only you hear your choice">Freeze time music<select data-set="freezeKit" ${kits.length ? '' : 'disabled'}>${opts.map(([v, t]) => `<option value="${esc(v)}" ${cur === v || (v === 'same' && cur !== 'off' && !has) ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
}
// (b15 colour — the owner: "make player chooses color and gamma as they want on settings") Settings → Video → Colour:
// one-click looks (CS2 default · Vivid · Warm · Cool · Night-friendly) with Reset, then Gamma, Contrast, Saturation and
// Colour temperature (gd-color.js: the maths, drawn in the composer's last pass — the 3D view only, the HUD as it is), and a
// preview picture under the same filter. Moving a slider shows at once (gd-menu.js updates the label and the look in place).
export const COLOR_ROWS = Object.freeze([['gamma', 'Gamma', 'Lifts the dark areas far more than the bright ones (a gamma curve, like CS2\'s Brightness): above 1 brighter shadows, below 1 deeper'], ['contrast', 'Contrast', 'The difference between dark and bright areas, around mid grey'], ['saturation', 'Saturation', 'How colourful the game is: 0 % black and white, 100 % as made, 200 % twice as colourful'], ['temperature', 'Colour temperature', 'Cooler (blue) to the left, warmer (orange) to the right']]);
export function colorValueText(k, v) { v = +v; return k === 'gamma' ? v.toFixed(2) : k === 'temperature' ? (v === 0 ? 'Neutral' : (v > 0 ? 'Warm +' : 'Cool −') + Math.round(Math.abs(v) * 100)) : Math.round(v * 100) + ' %'; }
export function colorHTML(p, art = '') {
  const c = colorOf(p), look = lookOf(c);
  const looks = Object.entries(COLOR_LOOKS).map(([id, L]) => `<button type="button" data-clook="${id}" aria-pressed="${look === id}">${esc(L.name)}</button>`).join('') + `<button type="button" data-clook="reset" title="Every colour slider back to its default (the game as it ships)">Reset</button>`;
  const rows = COLOR_ROWS.map(([k, label, title]) => { const [lo, hi, st] = COLOR_RANGE[k]; return `<label title="${esc(title)}">${label} · ${colorValueText(k, c[k])}<input data-set="${COLOR_KEYS[k]}" type="range" min="${lo}" max="${hi}" step="${st}" value="${c[k]}"></label>`; }).join('\n     ');
  return `<h3>Colour</h3><div class="gd-color-looks" role="group" aria-label="Colour looks">${looks}<span data-clook-now>${look === 'custom' ? 'Custom' : ''}</span></div>
     <div class="gd-color-preview" aria-hidden="true"${art ? ` style="background-image:url('${esc(art)}')"` : ''}><i></i></div>
     <div class="set-grid gd-color">${rows}</div>
     <p class="cp-muted">Only the game world changes (the HUD, radar and menus keep their colours). Yours only: saved on this computer, never sent to the room.</p>`;
}
