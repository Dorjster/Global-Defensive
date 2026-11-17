// Global Defensive · the player's own colour: Gamma, Contrast, Saturation and Colour temperature (b15 colour step — the
// owner: "game looks so non colored boring make player chooses color and gamma as they want on settings").
// Settings → Video → Colour (gd-menu.js): four sliders, a few one-click looks and Reset. Saved with the other player
// preferences on this computer (player-preferences.js: colorGamma, colorContrast, colorSaturation, colorTemp, colorLook);
// purely visual and yours only — never sent to the host.
// WHERE IT IS DRAWN: in the composer's last pass (graphics.js colorPatch on the output pass, the sharpen pass on Low, the
// FXAA pass on Medium, the plain output pass elsewhere) as a few uniforms at the end of its main(), after the tone mapping
// and the sRGB step — the picture's own display values. No extra pass, no extra texture read: a handful of ALU per pixel,
// skipped (uCg.w = 0) while every slider is at its default, so the default is today's picture bit for bit. The 3D canvas
// only: the HUD, radar and menus are the page's own elements and keep their colours.
// With no composer (a software renderer — Very Low; a mode or map that draws straight to the canvas) the same maths goes on
// the canvas as an SVG filter (cssFilterFor: feComponentTransfer gamma / linear, feColorMatrix saturate / matrix — each
// clamped as the shader clamps), only while a slider is moved; the settings' preview picture uses it too.
// THE MATHS, per channel in display values 0–1, in this order (each step clamped to 0–1):
//   gamma       c^(1/g)              g > 1 lifts the darks far more than the lights (a real gamma curve: 0 and 1 stay put)
//   contrast    (c − ½)·k + ½         around mid grey
//   saturation  mix(luma, c, s)       luma = Rec. 709 weights (as SVG's saturate); 0 grey, 1 as is, 2 twice as colourful
//   temperature c · (1 + .10t, 1 + .02t, 1 − .12t)   t −1 cool … +1 warm
// Gamma is CS2's "Brightness" in spirit (its slider is a display gamma); GD's own Brightness row (the exposure) stays as it was.
export const COLOR_DEFAULTS = Object.freeze({ gamma: 1, contrast: 1, saturation: 1, temperature: 0 });
export const COLOR_RANGE = Object.freeze({ gamma: [.6, 1.8, .05], contrast: [.6, 1.5, .05], saturation: [0, 2, .05], temperature: [-1, 1, .05] });
export const COLOR_KEYS = Object.freeze({ gamma: 'colorGamma', contrast: 'colorContrast', saturation: 'colorSaturation', temperature: 'colorTemp' });
// One-click looks (ours, by eye on Dust II, Mirage and Inferno). 'cs2': the defaults — the game as it ships.
export const COLOR_LOOKS = Object.freeze({
  cs2: Object.freeze({ name: 'CS2 default', gamma: 1, contrast: 1, saturation: 1, temperature: 0 }),
  vivid: Object.freeze({ name: 'Vivid', gamma: 1.05, contrast: 1.12, saturation: 1.6, temperature: 0 }),
  warm: Object.freeze({ name: 'Warm', gamma: 1.05, contrast: 1.05, saturation: 1.3, temperature: .5 }),
  cool: Object.freeze({ name: 'Cool', gamma: 1.05, contrast: 1.05, saturation: 1.2, temperature: -.5 }),
  night: Object.freeze({ name: 'Night-friendly', gamma: 1.35, contrast: 1.1, saturation: 1.25, temperature: 0 }),   // (review: was gamma 1.4 / contrast .95 — the shadows came up grey and hazy; the contrast and colour now kept)
});
export const TEMP_GAIN = Object.freeze([.10, .02, -.12]);
const LUMA = [.2126, .7152, .0722];
const clampTo = (v, [lo, hi], d) => { if (v === null || v === '' || typeof v === 'boolean') return d; v = +v; return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d; };
const r2 = v => Math.round(v * 100) / 100;
// The colour as used, from the preferences (missing / bad values: the defaults).
export function colorOf(p = {}) {
  const o = {}; for (const k in COLOR_DEFAULTS) o[k] = r2(clampTo(p?.[COLOR_KEYS[k]], COLOR_RANGE[k], COLOR_DEFAULTS[k])); return o;
}
export const isIdentity = c => c.gamma === 1 && c.contrast === 1 && c.saturation === 1 && c.temperature === 0;
export const tempGains = t => TEMP_GAIN.map(k => 1 + k * t);
// Which look these values are (its id), or 'custom'.
export function lookOf(c) { for (const [id, L] of Object.entries(COLOR_LOOKS)) if (L.gamma === c.gamma && L.contrast === c.contrast && L.saturation === c.saturation && L.temperature === c.temperature) return id; return 'custom'; }
// A look (or Reset: 'cs2') written into a preferences object.
export function applyLook(p, id) { const L = COLOR_LOOKS[id] || COLOR_LOOKS.cs2; for (const k in COLOR_DEFAULTS) p[COLOR_KEYS[k]] = L[k]; return p; }
// The reference maths on one display colour [r, g, b] (0–1) — the shader's and the SVG filter's, for tests and the preview.
export function adjustColor(rgb, c) {
  if (isIdentity(c)) return rgb.slice(0, 3);
  const cl = v => Math.min(1, Math.max(0, v)), G = tempGains(c.temperature);
  let x = rgb.slice(0, 3).map(v => cl(Math.pow(cl(v), 1 / c.gamma)));
  x = x.map(v => cl((v - .5) * c.contrast + .5));
  const l = x[0] * LUMA[0] + x[1] * LUMA[1] + x[2] * LUMA[2]; x = x.map(v => cl(l + (v - l) * c.saturation));
  return x.map((v, i) => cl(v * G[i]));
}
// Shared uniforms: every patched pass holds these same objects, so one write reaches all of them (no per-pass sync).
export const COLOR_U = { uCg: { value: [1, 1, 1, 0] }, uCgT: { value: [1, 1, 1] } };
export function setColor(c) {
  const g = tempGains(c.temperature), u = COLOR_U.uCg.value, t = COLOR_U.uCgT.value;
  u[0] = 1 / c.gamma; u[1] = c.contrast; u[2] = c.saturation; u[3] = isIdentity(c) ? 0 : 1; t[0] = g[0]; t[1] = g[1]; t[2] = g[2];
  COLOR_STATE.c = c; COLOR_STATE.css = cssFilterFor(c); return COLOR_STATE.css;
}
export const COLOR_STATE = { c: { ...COLOR_DEFAULTS }, css: '' };
export const COLOR_CODE = `
			if ( uCg.w > 0.5 ) { vec3 gc = pow( clamp( gl_FragColor.rgb, 0.0, 1.0 ), vec3( uCg.x ) );
				gc = clamp( ( gc - 0.5 ) * uCg.y + 0.5, 0.0, 1.0 );
				float gl = dot( gc, vec3( 0.2126, 0.7152, 0.0722 ) ); gc = clamp( mix( vec3( gl ), gc, uCg.z ), 0.0, 1.0 );
				gl_FragColor.rgb = clamp( gc * uCgT, 0.0, 1.0 ); }
		`;
// Patch a composer's last pass (once, as it is built; after any other patch that ends main(), so the colour is the last
// step): its uniforms point at COLOR_U, the code at the end of main().
export function colorPatch(pass) {
  const m = pass?.material; if (!m || pass.gdColor) return pass;
  const fs = m.fragmentShader, at = fs.lastIndexOf('}'), mi = fs.indexOf('void main()'); if (at < 0 || mi < 0 || !fs.includes('uniform sampler2D tDiffuse;')) return pass;
  const U = pass.uniforms || m.uniforms; U.uCg = COLOR_U.uCg; U.uCgT = COLOR_U.uCgT; m.uniforms = U; if (pass.uniforms) pass.uniforms = U;
  m.fragmentShader = fs.slice(0, mi).replace('uniform sampler2D tDiffuse;', 'uniform sampler2D tDiffuse;\nuniform vec4 uCg;\nuniform vec3 uCgT;') + fs.slice(mi, at) + COLOR_CODE + fs.slice(at);
  m.needsUpdate = true; pass.gdColor = true; return pass;
}
// The same maths as an SVG filter (the canvas without a composer, the settings' preview): '' at the defaults.
export const FILTER_ID = 'gd-color-f';
export function svgFilterMarkup(c, id = FILTER_ID) {
  const e = v => +v.toFixed(4), g = tempGains(c.temperature), k = c.contrast, ic = e(.5 - .5 * k), s = c.saturation;
  const fn = t => `<feFunc${t} type="gamma" amplitude="1" exponent="${e(1 / c.gamma)}" offset="0"/>`, ln = t => `<feFunc${t} type="linear" slope="${e(k)}" intercept="${ic}"/>`;
  return `<filter id="${id}" color-interpolation-filters="sRGB" x="0" y="0" width="100%" height="100%">`
    + `<feComponentTransfer>${['R', 'G', 'B'].map(fn).join('')}</feComponentTransfer>`
    + `<feComponentTransfer>${['R', 'G', 'B'].map(ln).join('')}</feComponentTransfer>`
    + `<feColorMatrix type="matrix" values="${satMatrix(s).map(e).join(' ')}"/>`
    + `<feColorMatrix type="matrix" values="${e(g[0])} 0 0 0 0 0 ${e(g[1])} 0 0 0 0 0 ${e(g[2])} 0 0 0 0 0 1 0"/></filter>`;
}
// The saturation as a matrix (SVG's own type="saturate" takes 0–1 only; this one is the same form for any amount).
export function satMatrix(s) { const [a, b, c] = LUMA, i = 1 - s; return [a * i + s, b * i, c * i, 0, 0, a * i, b * i + s, c * i, 0, 0, a * i, b * i, c * i + s, 0, 0, 0, 0, 0, 1, 0]; }
export function cssFilterFor(c) {
  if (isIdentity(c) || typeof document === 'undefined' || !document.body) return '';
  let svg = document.getElementById('gd-color-svg');
  if (!svg) { svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.id = 'gd-color-svg'; svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('style', 'position:absolute;width:0;height:0;overflow:hidden;pointer-events:none'); document.body.appendChild(svg); }
  const html = svgFilterMarkup(c); if (svg.dataset.k !== html) { svg.innerHTML = html; svg.dataset.k = html; }
  return `url(#${FILTER_ID})`;
}
// The pictures outside the 3D view that show the map (the settings' preview, the start screen's map picture): the same
// filter, set from the preferences (gd-menu.js: at start, on every preference change and after the settings redraw).
export const COLOR_TARGETS = '.gd-color-preview, #start-screen .ss-bg-art';
export function syncColorTargets(p) {
  const css = setColor(colorOf(p)); if (typeof document === 'undefined') return css;
  for (const el of document.querySelectorAll(COLOR_TARGETS)) if (el.style.filter !== css) el.style.filter = css;
  return css;
}
