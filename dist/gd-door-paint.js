// 1.9.5 doors' paint — the owner: "doors look like they have blurred shield fix that to normal door looking". CS2's
// door colour picture is near white by design: the look comes from its normal map, its ambient occlusion and the
// entity's tint laid on THROUGH a tint mask (the leaf's paint takes it; kick plates, hinges, the keypad keep their own).
// The game drew colour × the whole tint, corner-lit (a normal map does nothing there), from a crushed picture (1024 × 512
// in 15 KB). So the look is baked, not lit:
//   bakePaint   (the import, tools/import-cs2-doors.mjs, from CS2's full-size pictures): colour × AO × the relief the
//               normal map gives under one fixed light → doors/<material>-paint.webp
//   composePaint (the game, once per material and tint, gd-door-look.js paintDoor): paint × (1 − m + m·tint), m the
//               tint mask (doors/<material>-mask.webp; none: CS2 tints the whole material — g_flModelTintAmount 1)
// Plain numbers on RGBA bytes: no three.js, no canvas — the import, the game and tests/gd-door-paint.mjs share them.
// Colours are multiplied as light (linear: byte/255 ^ 2.2, as the research's bake the owner's pictures were judged from).
export const RELIEF = Object.freeze({ light: [-.3, .55, .78], strength: 1.6, min: .45, max: 1.5, gain: .8 });
const s2l = v => Math.pow(v / 255, 2.2), l2s = v => Math.round(255 * Math.pow(Math.min(1, Math.max(0, v)), 1 / 2.2));
// The block of a picture (RGBA: { w, h, data }) one pixel of a W × H picture covers: [x0, x1, y0, y1] (one texel at least —
// a smaller picture is read at its nearest texel).
function block(im, x, y, W, H) { const sx = im.w / W, sy = im.h / H, x0 = Math.min(im.w - 1, Math.floor(x * sx)), y0 = Math.min(im.h - 1, Math.floor(y * sy));
  return [x0, Math.min(im.w, Math.max(x0 + 1, Math.floor((x + 1) * sx))), y0, Math.min(im.h, Math.max(y0 + 1, Math.floor((y + 1) * sy)))]; }
function mean(im, x, y, W, H, c) { const [x0, x1, y0, y1] = block(im, x, y, W, H); let s = 0; for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) s += im.data[(j * im.w + i) * 4 + c]; return s / ((x1 - x0) * (y1 - y0)); }
// The relief of a normal map's texel block under RELIEF.light, 1 on a flat face (n = +z): each texel's normal steepened
// by `strength`, its light over the flat face's, averaged, kept in min … max.
export function reliefShade(nrm, x, y, W, H, R = RELIEF) { const L = R.light, ll = Math.hypot(L[0], L[1], L[2]), lx = L[0] / ll, ly = L[1] / ll, lz = L[2] / ll, K = R.strength, [x0, x1, y0, y1] = block(nrm, x, y, W, H); let sh = 0;
  for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) { const o = (j * nrm.w + i) * 4; let a = nrm.data[o] / 127.5 - 1, b = nrm.data[o + 1] / 127.5 - 1; const c = Math.sqrt(Math.max(0, 1 - a * a - b * b)); a *= K; b *= K; const l = Math.hypot(a, b, c) || 1; sh += Math.max(0, (a * lx + b * ly + c * lz) / l) / lz; }
  return Math.min(R.max, Math.max(R.min, sh / ((x1 - x0) * (y1 - y0)))); }
// A door material's paint, W × H RGBA bytes: colour × AO × relief × gain (the relief and its gain only with a normal
// map; AO only with one — Overpass's door has neither: its paint is CS2's colour as it is). The colour's alpha is kept
// only for a material CS2 cuts out or blends (alpha: its F_ALPHA_TEST / F_TRANSLUCENT); else it is opaque — Nuke's door
// keeps another mask in its colour's alpha (0 over the whole leaf), not a hole.
export function bakePaint({ col, nrm = null, ao = null, W = col.w, H = col.h, relief = RELIEF, alpha = false }) { const out = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const o = (y * W + x) * 4, k = (ao ? mean(ao, x, y, W, H, 0) / 255 : 1) * (nrm ? reliefShade(nrm, x, y, W, H, relief) * relief.gain : 1);
    for (let c = 0; c < 3; c++) out[o + c] = l2s(s2l(mean(col, x, y, W, H, c)) * k); out[o + 3] = alpha ? Math.round(mean(col, x, y, W, H, 3)) : 255; }
  return out; }
// A picture's first channel at W × H, one byte a pixel (the tint mask as the game takes it).
export function greyOf(im, W, H) { const out = new Uint8Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) out[y * W + x] = Math.round(mean(im, x, y, W, H, 0)); return out; }
// Whether a picture is a tint mask and not something else under a like name (Inferno's wooden door's "mask" is its
// height map): asked of the material (its g_tTintMask), and of the picture — a mask marks parts, so it is mostly near
// 0 or near 255. Returns the share of its texels within 40 of either end (a mask: > 0.6).
export function maskShare(im) { let n = 0, t = 0; const step = Math.max(1, Math.floor(Math.sqrt(im.w * im.h / 65536))); for (let y = 0; y < im.h; y += step) for (let x = 0; x < im.w; x += step) { const v = im.data[(y * im.w + x) * 4]; t++; if (v < 40 || v > 215) n++; } return t ? n / t : 0; }
// The paint in a door's tint: RGBA bytes × (1 − m + m·tint) as light. mask: one byte a pixel at the paint's size, 4 a
// pixel (a canvas's: its red), or null — the whole material tinted. tint [r, g, b] 0–255 sRGB, or null: the paint as it is.
// (a pixel's factor in bytes is ((1 − m) + m·t^2.2)^(1/2.2): a table of 256 mask steps a channel, no power a pixel)
export function composePaint(paint, mask, tint, out = new Uint8Array(paint.length)) { const n = paint.length / 4;
  if (!tint) { if (out !== paint) out.set(paint); return out; }
  const F = [0, 1, 2].map(c => { const t = s2l(Math.min(255, Math.max(0, +tint[c] || 0))), f = new Float32Array(256); for (let m = 0; m < 256; m++) f[m] = Math.pow(1 - m / 255 + m / 255 * t, 1 / 2.2); return f; });
  const step = !mask ? 0 : mask.length >= n * 4 ? 4 : 1;
  for (let i = 0; i < n; i++) { const m = step ? mask[i * step] : 255, o = i * 4; out[o] = Math.round(paint[o] * F[0][m]); out[o + 1] = Math.round(paint[o + 1] * F[1][m]); out[o + 2] = Math.round(paint[o + 2] * F[2][m]); out[o + 3] = paint[o + 3]; }
  return out; }
// The paint entry of a material among the imported doors (manifest.json models.doors[model].paint[material] =
// { map, mask }), by the material's name as the look has it (Blender's .001 … and the __nolm mark dropped); null: none
// — an install from before this import: the door keeps the whole tint (tintDoor).
export const paintBase = n => String(n || '').replace(/__nolm$/, '').replace(/\.\d+$/, '');
export function paintEntry(doors, name) { const k = paintBase(name); if (!doors || !k) return null; for (const m in doors) { const e = doors[m]?.paint?.[k]; if (e?.map) return e; } return null; }
