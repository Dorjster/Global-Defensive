// Settings → Video → Colour (b15, gd-color.js): Gamma, Contrast, Saturation and Colour temperature, one-click looks and
// Reset. The defaults are the identity (today's picture, bit for bit: the shader's code skipped); gamma is a curve (lifts the
// darks more than the lights, 0 and 1 fixed); contrast turns round mid grey; saturation 0 is grey and keeps the luminance;
// warm / cool move red and blue. The shader, the SVG filter and the reference maths agree; the code goes at the very end
// of the composer's last pass (after the HUD badge's blur patch) with shared uniforms; graphics.js patches every output
// pass and keeps a canvas filter only with no composer; the values are player preferences, never in the LAN code.
import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { COLOR_DEFAULTS, COLOR_RANGE, COLOR_KEYS, COLOR_LOOKS, colorOf, isIdentity, adjustColor, applyLook, lookOf, setColor, COLOR_U, COLOR_CODE, colorPatch, svgFilterMarkup, satMatrix, tempGains } from '../dist/gd-color.js';
import { colorHTML } from '../dist/gd-settings-pages.js';
import { OutputPass } from '../dist/post/OutputPass.js';
import { SharpenOutputPass } from '../dist/gd-sharpen.js';
import { FxaaOutputPass } from '../dist/gd-fxaa.js';
import { hudBlurPatch } from '../dist/gd-hud-blur.js';
let n = 0; const ok = (name, c, d = '') => { n++; assert(c, name + (d !== '' ? ' · ' + d : '')); };
const near = (a, b, e = 1e-9) => Math.abs(a - b) <= e;
const D = colorOf({});
ok('defaults: gamma 1, contrast 1, saturation 1, temperature 0', D.gamma === 1 && D.contrast === 1 && D.saturation === 1 && D.temperature === 0, JSON.stringify(D));
ok('defaults are the identity', isIdentity(D) && lookOf(D) === 'cs2');
ok('missing / bad values: the defaults', isIdentity(colorOf({ colorGamma: 'x', colorContrast: null, colorSaturation: NaN, colorTemp: undefined })));
for (let i = 0; i <= 20; i++) { const v = i / 20, c = [v, v * .5, 1 - v]; const o = adjustColor(c, D); ok('identity leaves every colour as it is ' + v, o.every((x, j) => x === c[j])); }
ok('values clamped to their ranges', (() => { const c = colorOf({ colorGamma: 9, colorContrast: -3, colorSaturation: 7, colorTemp: -9 }); return c.gamma === COLOR_RANGE.gamma[1] && c.contrast === COLOR_RANGE.contrast[0] && c.saturation === COLOR_RANGE.saturation[1] && c.temperature === COLOR_RANGE.temperature[0]; })());
ok('the preference keys', COLOR_KEYS.gamma === 'colorGamma' && COLOR_KEYS.contrast === 'colorContrast' && COLOR_KEYS.saturation === 'colorSaturation' && COLOR_KEYS.temperature === 'colorTemp');
// gamma: a real curve
{ const G = { ...D, gamma: 1.4 }, dark = adjustColor([.1, .1, .1], G)[0] - .1, mid = adjustColor([.5, .5, .5], G)[0] - .5, light = adjustColor([.9, .9, .9], G)[0] - .9;
  ok('gamma > 1 lifts the darks more than the lights (relative)', dark / .1 > mid / .5 && mid / .5 > light / .9 && dark > 0 && light > 0, [dark, mid, light].join(' '));
  ok('gamma keeps black and white', adjustColor([0, 0, 0], G)[0] === 0 && adjustColor([1, 1, 1], G)[0] === 1);
  ok('gamma is a power, not a multiply', near(adjustColor([.25, .25, .25], G)[0], Math.pow(.25, 1 / 1.4)));
  ok('gamma < 1 darkens', adjustColor([.3, .3, .3], { ...D, gamma: .7 })[0] < .3); }
// contrast
ok('contrast > 1: darks darker, lights lighter, mid grey kept', (() => { const C = { ...D, contrast: 1.3 }; return adjustColor([.2, .2, .2], C)[0] < .2 && adjustColor([.8, .8, .8], C)[0] > .8 && near(adjustColor([.5, .5, .5], C)[0], .5); })());
// saturation
{ const red = [.8, .2, .1], L = c => .2126 * c[0] + .7152 * c[1] + .0722 * c[2], grey = adjustColor(red, { ...D, saturation: 0 }), vivid = adjustColor(red, { ...D, saturation: 1.5 });
  ok('saturation 0: grey of the same luminance', near(grey[0], grey[1]) && near(grey[1], grey[2]) && near(L(grey), L(red), 1e-9));
  ok('saturation > 1: further from grey', Math.max(...vivid) - Math.min(...vivid) > Math.max(...red) - Math.min(...red));
  ok('saturation leaves greys alone', adjustColor([.4, .4, .4], { ...D, saturation: 2 }).every(v => near(v, .4))); }
// temperature
{ const w = adjustColor([.5, .5, .5], { ...D, temperature: .5 }), c = adjustColor([.5, .5, .5], { ...D, temperature: -.5 });
  ok('warm: red up, blue down', w[0] > .5 && w[2] < .5); ok('cool: blue up, red down', c[2] > .5 && c[0] < .5);
  ok('the gains are 1 at 0', tempGains(0).every(g => g === 1)); }
// looks
ok('the looks: CS2 default, Vivid, Warm, Cool, Night-friendly', ['cs2', 'vivid', 'warm', 'cool', 'night'].every(id => COLOR_LOOKS[id]) && COLOR_LOOKS.cs2.name === 'CS2 default');
ok('CS2 default is the identity', isIdentity(colorOf(applyLook({}, 'cs2'))));
for (const id of Object.keys(COLOR_LOOKS)) { const p = applyLook({}, id), c = colorOf(p); ok(`look ${id}: within range and recognised`, lookOf(c) === id && Object.keys(COLOR_DEFAULTS).every(k => c[k] === COLOR_LOOKS[id][k])); }
ok('every non-default look changes the picture', Object.keys(COLOR_LOOKS).filter(id => id !== 'cs2').every(id => !isIdentity(colorOf(applyLook({}, id)))));
ok('Vivid is more colourful', (() => { const o = adjustColor([.6, .4, .3], colorOf(applyLook({}, 'vivid'))); return o[0] - o[2] > .3; })());
ok('Night-friendly lifts the darks', adjustColor([.08, .08, .08], colorOf(applyLook({}, 'night')))[1] > .1);
ok('Night-friendly keeps the contrast and colour (no grey haze: review)', COLOR_LOOKS.night.contrast >= 1 && COLOR_LOOKS.night.saturation > 1 && (() => { const o = adjustColor([.6, .4, .3], colorOf(applyLook({}, 'night'))); return o[0] - o[2] > .3; })());
ok('Reset (applyLook cs2) writes the defaults', (() => { const p = { colorGamma: 1.5, colorContrast: .8, colorSaturation: 1.8, colorTemp: -.3 }; applyLook(p, 'cs2'); return isIdentity(colorOf(p)); })());
// uniforms
setColor(D); ok('default: the shader code skipped (uCg.w 0)', COLOR_U.uCg.value[3] === 0);
setColor({ ...D, gamma: 1.25, contrast: 1.1, saturation: 1.5, temperature: .4 }); ok('moved: uniforms set', COLOR_U.uCg.value[3] === 1 && near(COLOR_U.uCg.value[0], .8) && COLOR_U.uCg.value[1] === 1.1 && COLOR_U.uCg.value[2] === 1.5 && near(COLOR_U.uCgT.value[0], 1.04));
setColor(D);
// the shader: the same maths, the same order, skipped at the defaults
ok('shader: gamma, contrast, saturation (Rec. 709), temperature, each clamped', /pow\( clamp\( gl_FragColor\.rgb, 0\.0, 1\.0 \), vec3\( uCg\.x \) \)/.test(COLOR_CODE) && COLOR_CODE.includes('( gc - 0.5 ) * uCg.y + 0.5') && COLOR_CODE.includes('vec3( 0.2126, 0.7152, 0.0722 )') && COLOR_CODE.includes('mix( vec3( gl ), gc, uCg.z )') && COLOR_CODE.includes('gc * uCgT') && COLOR_CODE.includes('if ( uCg.w > 0.5 )'));
for (const [name, P] of [['OutputPass', OutputPass], ['SharpenOutputPass', SharpenOutputPass], ['FxaaOutputPass', FxaaOutputPass]]) {
  const pass = colorPatch(hudBlurPatch(new P())), fs = pass.material.fragmentShader, end = fs.lastIndexOf('}');
  ok(`${name}: patched once, the colour the last step of main() (after the HUD blur and the sRGB step)`, pass.gdColor && fs.indexOf('if ( uCg.w > 0.5 )') > fs.lastIndexOf('uHBk > 0.0') && fs.indexOf('if ( uCg.w > 0.5 )') > fs.lastIndexOf('sRGBTransferOETF( gl_FragColor )') && fs.indexOf('if ( uCg.w > 0.5 )') < end && fs.slice(fs.indexOf('if ( uCg.w > 0.5 )'), end).indexOf('}') > 0);
  ok(`${name}: shared uniforms (one write reaches every pass)`, pass.material.uniforms.uCg === COLOR_U.uCg && pass.material.uniforms.uCgT === COLOR_U.uCgT && pass.uniforms.uCg === COLOR_U.uCg && pass.material.uniforms.tDiffuse);
  ok(`${name}: a second patch changes nothing`, colorPatch(pass).material.fragmentShader === fs);
  ok(`${name}: the declarations once, before main()`, (fs.match(/uniform vec4 uCg;/g) || []).length === 1 && fs.indexOf('uniform vec4 uCg;') < fs.indexOf('void main()')); }
// the SVG filter (no composer, the preview): the same maths
{ const c = { gamma: 1.25, contrast: 1.2, saturation: 1.5, temperature: .4 }, s = svgFilterMarkup(c);
  ok('SVG filter: sRGB values, gamma 1/g, contrast slope / intercept, saturation matrix, temperature gains', s.includes('color-interpolation-filters="sRGB"') && s.includes('type="gamma" amplitude="1" exponent="0.8"') && s.includes('slope="1.2" intercept="-0.1"') && s.includes(satMatrix(1.5).map(v => +v.toFixed(4)).join(' ')) && s.includes('values="1.04 0 0 0 0 0 1.008 0 0 0 0 0 0.952 0'));
  const m = satMatrix(.5), x = [.7, .3, .2], y = [0, 1, 2].map(r => m[r * 5] * x[0] + m[r * 5 + 1] * x[1] + m[r * 5 + 2] * x[2]), want = adjustColor(x, { ...D, saturation: .5 });
  ok('the saturation matrix = the reference maths', y.every((v, i) => near(v, want[i], 1e-12))); }
// the settings rows
{ const h = colorHTML({}); ok('settings: Gamma, Contrast, Saturation, Colour temperature sliders at their defaults', ['colorGamma', 'colorContrast', 'colorSaturation', 'colorTemp'].every(k => new RegExp(`data-set="${k}" type="range"[^>]*value="${k === 'colorTemp' ? 0 : 1}"`).test(h)), h.slice(0, 400));
  ok('settings: the looks and Reset', ['cs2', 'vivid', 'warm', 'cool', 'night'].every(id => h.includes(`data-clook="${id}"`)) && h.includes('data-clook="reset"') && h.includes('aria-pressed="true"'));
  ok('settings: a live preview', h.includes('gd-color-preview')); }
// wiring
const gfx = readFileSync(new URL('../dist/graphics.js', import.meta.url), 'utf8'), menu = readFileSync(new URL('../dist/gd-menu.js', import.meta.url), 'utf8');
ok('graphics.js: every composer\'s last pass patched (after the HUD blur), the colour set from the preferences', /colorPatch\(gdOutPass \?\? outPass\)|colorPatch\(/.test(gfx) && gfx.indexOf('hudBlurPatch(outPass)') < gfx.indexOf('colorPatch(') && gfx.includes('setColor(colorOf(p))'));
ok('graphics.js: the canvas filter only with no composer', /composer \? '' : COLOR_STATE\.css/.test(gfx));
ok('Settings: the colour sliders saved as numbers, live', ['colorGamma', 'colorContrast', 'colorSaturation', 'colorTemp'].every(k => menu.includes(`'${k}'`)) && menu.includes('data-clook'));
for (const f of ['lan/room.mjs', 'dist/multiplayer.js', 'dist/gd-netstate.js'].filter(f => { try { readFileSync(new URL('../' + f, import.meta.url)); return true; } catch { return false; } }))
  ok(`never sent to the host: ${f} has no colour preference`, !/colorGamma|colorSaturation|colorContrast|colorTemp/.test(readFileSync(new URL('../' + f, import.meta.url), 'utf8')));
console.log(`gd-color: ${n} checks passed`);
