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
// the frame rate limit: 120 by default; an old save's 0 ("Auto · 60") or none reads as 120, an old 30 / 60 / 120 is kept;
// after the mark (fpsCapV 2) 0 is "unlimited" and stays; the Settings menu offers 30–240 and Unlimited, 120 selected by default
{ const store = {}; globalThis.localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); } };
  const { defaultPreferences, loadPreferences, savePreferences, fpsCapOf, FPS_CHOICES } = await import('../dist/player-preferences.js'), K = 'infra-player-preferences', put = o => { store[K] = JSON.stringify(o); };
  ok('fpsCap default 120', defaultPreferences.fpsCap === 120 && loadPreferences().fpsCap === 120);
  put({ fpsCap: 0, fov: 90 }); ok('an old save: 0 (Auto · 60) → 120, the rest kept', loadPreferences().fpsCap === 120 && loadPreferences().fov === 90);
  put({ fov: 90 }); ok('an old save without fpsCap → 120', loadPreferences().fpsCap === 120);
  ok('an old 60 / 30 / 120 / 300 kept', [60, 30, 120, 300].every(v => (put({ fpsCap: v }), loadPreferences().fpsCap === v)));
  put({ fpsCap: 0 }); savePreferences(loadPreferences()); ok('the migration saved with the mark: 120 stays 120', JSON.parse(store[K]).fpsCapV === 2 && loadPreferences().fpsCap === 120);
  savePreferences({ ...loadPreferences(), fpsCap: 0 }); ok('after the mark 0 is unlimited and kept', loadPreferences().fpsCap === 0);
  ok('fpsCapOf: junk → 120, 10 → 30, 5000 → 1000, 143.6 → 144', fpsCapOf('x') === 120 && fpsCapOf(-3) === 120 && fpsCapOf(10) === 30 && fpsCapOf(5000) === 1000 && fpsCapOf(143.6) === 144);
  ok('choices: 30 60 90 120 144 165 240 unlimited', FPS_CHOICES.join() === '30,60,90,120,144,165,240,0');
  const menu = (await import('node:fs')).readFileSync(new URL('../dist/gd-menu.js', import.meta.url), 'utf8'), line = menu.split('\n').find(l => l.includes('data-set="fpsCap"')) || '';
  ok('the Settings menu builds its options from FPS_CHOICES (no "Auto · 60" any more)', /FPS_CHOICES/.test(line) && !/Auto · 60/.test(line) && /Unlimited/.test(line), line.slice(0, 120)); }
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
