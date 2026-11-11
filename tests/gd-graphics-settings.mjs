// Graphics settings (Settings → Graphics): each part on its own, 'auto' following the Graphics mode — shadows (off on
// Performance / Balanced, medium on Quality, high on Ultra), their edges, the glow, anti-aliasing (MSAA 4× on Ultra
// only), brightness kept in range; the old single "Shadows & glow" setting still counts where the new ones are on
// auto; nothing on software rendering. Texture quality (picture size) and filtering by mode or chosen; map detail and
// the player outline follow a change at once.
import assert from 'node:assert/strict';
import { resolveGraphics, SHADOW_MAPS } from '../dist/graphics.js';
import { textureSize, anisotropy, fitImage } from '../dist/texture-quality.js';
let n = 0; const ok = (name, c, d = '') => { n++; assert(c, name + (d !== '' ? ' · ' + d : '')); };
const R = (p, preset) => resolveGraphics(p, preset);
ok('auto: no shadows or glow on Performance / Balanced', ['Low', 'Medium'].every(m => R({}, m).shadows === 'off' && !R({}, m).glow));
ok('auto: medium shadows and glow on Quality', R({}, 'High').shadows === 'medium' && R({}, 'High').glow && R({}, 'High').aa === 0);
ok('auto: high shadows, glow and MSAA 4× on Ultra', R({}, 'Ultra').shadows === 'high' && R({}, 'Ultra').glow && R({}, 'Ultra').aa === 4);
ok('chosen: shadows on Balanced without glow', R({ shadows: 'low', glow: 'off' }, 'Medium').shadows === 'low' && !R({ shadows: 'low', glow: 'off' }, 'Medium').glow);
ok('chosen: no shadows on Ultra, glow kept', R({ shadows: 'off' }, 'Ultra').shadows === 'off' && R({ shadows: 'off' }, 'Ultra').glow);
ok('the old "Shadows & glow: off" still turns both off on Quality', R({ effects: 'off' }, 'High').shadows === 'off' && !R({ effects: 'off' }, 'High').glow);
ok('the old "Shadows & glow: on" on Balanced: medium shadows and glow', R({ effects: 'on' }, 'Medium').shadows === 'medium' && R({ effects: 'on' }, 'Medium').glow);
ok('a new setting wins over the old one', R({ effects: 'off', shadows: 'high' }, 'High').shadows === 'high');
ok('shadow edges: soft unless sharp', R({}, 'High').edges === 'soft' && R({ shadowEdges: 'sharp' }, 'High').edges === 'sharp');
ok('anti-aliasing chosen', R({ antialias: '2' }, 'High').aa === 2 && R({ antialias: '0' }, 'Ultra').aa === 0);
ok('brightness kept between 60 and 160 %', R({ brightness: 9 }).brightness === 1.6 && R({ brightness: .1 }).brightness === .6 && R({}).brightness === 1);
ok('tone mapping: off unless filmic / AgX', R({}).tone === 'off' && R({ tonemap: 'filmic' }).tone === 'filmic' && R({ tonemap: 'agx' }).tone === 'agx' && R({ tonemap: 'x' }).tone === 'off');
ok('unknown shadow value: off', R({ shadows: 'huge' }, 'High').shadows === 'off');
{ const sw = resolveGraphics({ shadows: 'high', glow: 'on', antialias: '4' }, 'Ultra', true); ok('software rendering: none of it', sw.shadows === 'off' && !sw.glow && sw.aa === 0); }
ok('shadow maps grow with the setting, larger outdoors', SHADOW_MAPS.low[0] < SHADOW_MAPS.medium[0] && SHADOW_MAPS.medium[0] < SHADOW_MAPS.high[0] && Object.values(SHADOW_MAPS).every(([a, b]) => b === a * 2));
ok('texture size by mode', textureSize({ graphics: 'Low' }) === 512 && textureSize({ graphics: 'Medium' }) === 1024 && textureSize({ graphics: 'High' }) === 1024 && textureSize({ graphics: 'Ultra' }) === 2048);
ok('texture size chosen', textureSize({ textures: 'high', graphics: 'Low' }) === 2048 && textureSize({ textures: 'low', graphics: 'Ultra' }) === 512);
ok('filtering by mode and chosen', anisotropy({ graphics: 'Low' }) === 2 && anisotropy({ graphics: 'Ultra' }) === 16 && anisotropy({ filtering: '8', graphics: 'Low' }) === 8 && anisotropy({ filtering: 'auto', graphics: 'High' }) === 8);
ok('a picture already small enough is kept as is', await fitImage({ width: 512, height: 512 }, 1024) !== null);
{ const store = {}; globalThis.localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); } };
  const ev = new EventTarget(); globalThis.addEventListener = ev.addEventListener.bind(ev); globalThis.dispatchEvent = ev.dispatchEvent.bind(ev);
  const { live } = await import('../dist/live-settings.js'), { savePreferences, loadPreferences } = await import('../dist/player-preferences.js');
  savePreferences({ ...loadPreferences(), detail: 'high', rim: 'off' }); ok('map detail and outline follow a change at once', live.detail === 1.6 && live.rim === false, JSON.stringify(live));
  savePreferences({ ...loadPreferences(), detail: 'auto', graphics: 'Low', rim: 'on' }); ok('map detail auto: near on Performance', live.detail === .6 && live.rim === true); }
// the frame rate limit (b6 FPS): 60 minimum — 60 / 90 / 120 / 144 / 165 / 180 / 200 / 240 / Unlimited; Auto by default (the
// display's refresh clamped to 120–240, rounded up to the next choice; 120 until the refresh is known). Migration to
// fpsCapV 3: the old default 120 (and an old 0 / none, read as 120 before) → Auto, an old 30 → 60, any other pick kept;
// fps_max: CS2's print with min. 60 and (auto), below 60 clamped and said, auto back on; the Settings select
{ const store = {}; globalThis.localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); } };
  const ev = new EventTarget(); globalThis.addEventListener = ev.addEventListener.bind(ev); globalThis.dispatchEvent = ev.dispatchEvent.bind(ev);
  const P = await import('../dist/player-preferences.js'), { defaultPreferences, loadPreferences, savePreferences, fpsCapOf, FPS_CHOICES, fpsDefaultFor, noteDisplayHz, setFpsCap, setFpsAuto, fpsMaxCommand } = P, K = 'infra-player-preferences', put = o => { store[K] = JSON.stringify(o); }, saved = () => JSON.parse(store[K] || '{}');
  const { fpsOptionsHTML } = await import('../dist/gd-menu.js'), opts = h => [...h.matchAll(/<option value="([^"]+)" ?(selected)?[^>]*>([^<]*)</g)].map(m => m[1] + (m[2] ? '*' : ''));
  ok('fresh profile: Auto, 120 until the refresh is known', defaultPreferences.fpsCap === 120 && defaultPreferences.fpsCapAuto === true && loadPreferences().fpsCapAuto === true && loadPreferences().fpsCap === 120);
  ok('choices: 60 90 120 144 165 180 200 240 unlimited — nothing below 60', FPS_CHOICES.join() === '60,90,120,144,165,180,200,240,0' && FPS_CHOICES.every(v => v === 0 || v >= 60));
  ok('fpsCapOf: 10 → 60, 30 → 60, 0 → 0 (unlimited), 300 kept, 5000 → 1000, 143.6 → 144, junk → Auto\'s 120', fpsCapOf(10) === 60 && fpsCapOf(30) === 60 && fpsCapOf(0) === 0 && fpsCapOf(300) === 300 && fpsCapOf(5000) === 1000 && fpsCapOf(143.6) === 144 && fpsCapOf('x') === 120 && fpsCapOf(-3) === 120);
  const tbl = [[60, 120], [75, 120], [90, 120], [100, 120], [120, 120], [143.9, 144], [144, 144], [165, 165], [170, 180], [175, 180], [200, 200], [240, 240], [360, 240], [undefined, 120], [0, 120], ['x', 120]];
  ok('fpsDefaultFor: 60/75/90/100 → 120, 144 → 144, 165 → 165, 170/175 → 180, 200, 240/360 → 240, unknown → 120', tbl.every(([h, w]) => fpsDefaultFor(h) === w), tbl.map(([h]) => h + '→' + fpsDefaultFor(h)).join(' '));
  const mig = (o, cap, auto) => { put(o); const p = loadPreferences(); return p.fpsCap === cap && p.fpsCapAuto === auto && p.fpsCapV === 3; };
  ok('migration v2 → v3: 30 → 60 (auto off), 120 → Auto, 144 kept, 0 stays unlimited, 300 kept', mig({ fpsCap: 30, fpsCapV: 2 }, 60, false) && mig({ fpsCap: 120, fpsCapV: 2 }, 120, true) && mig({ fpsCap: 144, fpsCapV: 2 }, 144, false) && mig({ fpsCap: 0, fpsCapV: 2 }, 0, false) && mig({ fpsCap: 300, fpsCapV: 2 }, 300, false));
  ok('migration v1: an old 0 ("Auto · 60") / none → Auto, the rest kept; an old 30 → 60', mig({ fpsCap: 0, fov: 90 }, 120, true) && loadPreferences().fov === 90 && mig({ fov: 90 }, 120, true) && mig({ fpsCap: 30 }, 60, false) && mig({ fpsCap: 60 }, 60, false));
  put({ fpsCap: 30, fpsCapV: 2 }); savePreferences(loadPreferences()); ok('the migration saved with the mark: 60 stays 60, auto off', saved().fpsCapV === 3 && saved().fpsCap === 60 && saved().fpsCapAuto === false && loadPreferences().fpsCap === 60);
  savePreferences({ ...loadPreferences(), fpsCap: 0 }); ok('after the mark 0 is unlimited and kept', loadPreferences().fpsCap === 0 && loadPreferences().fpsCapAuto === false);
  const c0 = fpsMaxCommand([]).lines[0]; ok('fps_max: CS2\'s print with the default and min. 60', c0 === '"fps_max" = "0" ( def. "120" ) min. 60', c0);
  const r10 = fpsMaxCommand(['10']); ok('fps_max 10 → 60, and it says so (no silent clamp)', r10.lines.join('|') === 'fps_max clamped to 60 (minimum)|fps_max 60' && saved().fpsCap === 60 && saved().fpsCapAuto === false, r10.lines.join('|'));
  const rs = [['500', 500], ['0', 0], ['144', 144], ['5000', 1000], ['60', 60]].map(([a, w]) => fpsMaxCommand([a]).lines.join() === 'fps_max ' + w && saved().fpsCap === w); ok('fps_max 500 / 0 unlimited / 144 / 5000 → 1000 / 60: saved as said', rs.every(Boolean), JSON.stringify(rs));
  ok('fps_max -1 / abc: an error naming 0 or 60–1000, nothing saved', fpsMaxCommand(['-1']).error && fpsMaxCommand(['abc']).error && fpsMaxCommand(['abc']).lines[0] === 'fps_max: 0 (unlimited) or 60–1000' && saved().fpsCap === 60);
  let evs = 0; globalThis.addEventListener('infra-preferences', () => evs++);
  const ra = fpsMaxCommand(['auto']); ok('fps_max auto: back to Auto, the print says (auto)', ra.lines[0] === 'fps_max auto (120)' && saved().fpsCapAuto === true && / \(auto\)$/.test(fpsMaxCommand([]).lines[0]), ra.lines[0] + ' · ' + fpsMaxCommand([]).lines[0]);
  ok('Settings: Auto (120 FPS) first and selected, then 60–240 and Unlimited (display refresh), no "battery"', opts(fpsOptionsHTML(loadPreferences())).join() === 'auto*,60,90,120,144,165,180,200,240,0' && /Auto \(120 FPS\)/.test(fpsOptionsHTML(loadPreferences())) && /Unlimited \(display refresh\)/.test(fpsOptionsHTML(loadPreferences())) && !/battery|>30 FPS/.test(fpsOptionsHTML(loadPreferences())), opts(fpsOptionsHTML(loadPreferences())).join());
  evs = 0; ok('a 144 Hz display reported: Auto becomes 144 at once (saved, one infra-preferences event)', noteDisplayHz(143.86) === true && loadPreferences().fpsCap === 144 && saved().fpsCap === 144 && saved().fpsHz === 144 && evs === 1 && P.displayHz() === 144, `${loadPreferences().fpsCap} · events ${evs}`);
  ok('the same refresh again: nothing saved', noteDisplayHz(144) === false && evs === 1);
  { const h = fpsOptionsHTML(loadPreferences()); ok('Settings on 144 Hz: "Auto (144 FPS)"; 165–240 greyed "· above your display", still offered', /Auto \(144 FPS\)/.test(h) && (h.match(/above your display/g) || []).length === 4 && !/144 FPS · above/.test(h) && opts(h).length === 10, h.slice(0, 160)); }
  ok('a chosen cap stays when the display changes', setFpsCap(90) === 90 && noteDisplayHz(240) === false && loadPreferences().fpsCap === 90 && loadPreferences().fpsCapAuto === false);
  ok('Auto again on the 240 Hz display: 240', setFpsAuto() === 240 && loadPreferences().fpsCap === 240 && saved().fpsCap === 240);
  ok('a console value not in the list is shown (300), selected, before Unlimited', opts(fpsOptionsHTML({ fpsCap: 300, fpsCapAuto: false })).join() === 'auto,60,90,120,144,165,180,200,240,300*,0');
  const s = { ...loadPreferences(), fpsCapAuto: true, fpsCap: 60 }; savePreferences(s); ok('the panel saving its object with Auto on: the cap is the display\'s (240), not a stale value', s.fpsCap === 240 && saved().fpsCap === 240);
  noteDisplayHz(60); ok('a 60 Hz display under Auto: 120 (every refresh — never a value below the refresh)', loadPreferences().fpsCap === 120);
  const menu = (await import('node:fs')).readFileSync(new URL('../dist/gd-menu.js', import.meta.url), 'utf8');
  ok('the Settings select uses fpsOptionsHTML (Auto first, 60 minimum) and its handler turns Auto on / off', /data-set="fpsCap">\$\{fpsOptionsHTML\(p\)\}/.test(menu) && /settings\.fpsCapAuto = v === 'auto'/.test(menu) && !/\(battery\)/.test(menu)); }
// live-settings.js watchDisplayHz: the desktop app's hz (desktop:info, then desktop:hz) or, in a browser, frame-gate's probe
{ const { watchDisplayHz } = await import('../dist/live-settings.js'), { loadPreferences, setFpsAuto } = await import('../dist/player-preferences.js'); setFpsAuto();
  let hzCb = null; watchDisplayHz({ infraDesktop: { info: () => Promise.resolve({ hz: 165 }), onHz: cb => { hzCb = cb; } } }); await new Promise(r => setTimeout(r, 0));
  ok('desktop: Auto from desktop:info (165 Hz → 165)', loadPreferences().fpsCap === 165, loadPreferences().fpsCap);
  hzCb(240); ok('desktop: the window moved to a 240 Hz screen (desktop:hz) → 240', loadPreferences().fpsCap === 240);
  const q = []; let t = 0; watchDisplayHz({ requestAnimationFrame: f => q.push(f), addEventListener() {} }); for (let i = 0; i < 200 && q.length; i++) { t += 1000 / 144; q.shift()(t); }
  ok('browser: frame-gate\'s estimate after 64 rAF ticks (144 Hz → 144)', loadPreferences().fpsCap === 144, loadPreferences().fpsCap);
  q.length = 0; watchDisplayHz({ infraDesktop: { info: () => Promise.resolve({ hz: 0 }) }, requestAnimationFrame: f => q.push(f), addEventListener() {} }); await new Promise(r => setTimeout(r, 0)); for (let i = 0; i < 200 && q.length; i++) { t += 1000 / 120; q.shift()(t); }
  ok('desktop that can\'t say (hz 0): measured instead (120 Hz → 120)', loadPreferences().fpsCap === 120); }
// the music kit (Settings → Audio): CS2's default kit by default, kept in the preferences (this computer only); the menu
// lists Random and every kit this computer imported, the saved one selected; none imported: a disabled note
{ const store = {}; globalThis.localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); } };
  const { defaultPreferences, loadPreferences, savePreferences } = await import('../dist/player-preferences.js'), { musicKitHTML } = await import('../dist/gd-menu.js'), S = await import('../dist/gd-sounds.js');
  ok('musicKit default: CS2\'s default kit', defaultPreferences.musicKit === 'valve_cs2_01' && loadPreferences().musicKit === 'valve_cs2_01');
  savePreferences({ ...loadPreferences(), musicKit: 'halo_01' }); ok('a chosen kit is kept', loadPreferences().musicKit === 'halo_01');
  const h = musicKitHTML({ musicKit: 'halo_01' }, ['valve_cs2_01', 'halo_01']), opts = [...h.matchAll(/<option value="([^"]+)" ?(selected)?/g)].map(m => m[1] + (m[2] ? '*' : ''));
  ok('the menu: Random, then every imported kit, the saved one selected', /data-set="musicKit"/.test(h) && opts.join() === 'random,valve_cs2_01,halo_01*', opts.join());
  ok('a saved kit no longer imported: the default kit selected', /value="valve_cs2_01" selected/.test(musicKitHTML({ musicKit: 'gone_01' }, ['valve_cs2_01', 'halo_01'])));
  ok('none imported: disabled, says how to import', /disabled/.test(musicKitHTML({}, [])) && /--kits all/.test(musicKitHTML({}, [])));
  S.setMusicKits(['valve_cs2_01', 'halo_01']); savePreferences({ ...loadPreferences(), musicKit: 'halo_01' }); ok('the sounds follow the setting at once (infra-preferences)', S.myKit() === 'halo_01', S.myKit());
  savePreferences({ ...loadPreferences(), musicKit: 'random' }); ok('random: one of the imported kits', ['valve_cs2_01', 'halo_01'].includes(S.myKit()));
  S.setMusicKits([]); }
console.log('PASS: graphics settings · ' + n + ' checks');
