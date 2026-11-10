// Texture settings (Settings → Graphics; 'auto' follows the Graphics mode):
//  · quality: the largest picture imported models (CS2 guns, knives, the bomb, agents) are drawn with — low 512,
//    medium 1024, high 2048 px. Their pictures are stored at 2048; a smaller size is made once as they load, off the
//    main thread. Takes effect on the next load (restart, or the next map for map pictures).
//  · filtering: anisotropic filtering for every texture (floors and walls at a slant stay sharp): 2×, 4×, 8×, 16×.
import { loadPreferences } from './player-preferences.js';
import { gdPresetNow, gdPresetActive } from './gd-preset.js';

export const TEXTURE_SIZES = { low: 512, medium: 1024, high: 2048 };
export function textureSize(p = loadPreferences()) { return TEXTURE_SIZES[p.textures] || ({ Low: 512, Ultra: 2048 })[p.graphics] || 1024; }
export function anisotropy(p = loadPreferences()) { const a = +p.filtering; return [2, 4, 8, 16].includes(a) ? a : ({ Low: 2, Medium: 4, High: 8, Ultra: 16 })[p.graphics] || 4; }
// Your own first-person gun, gloves and knife (3b): drawn a hand's length from the eye at grazing angles, the few
// view-model textures get more filtering than the world — 8× on Low (the GD preset's base, else Settings' Graphics), 16×
// on Medium and up, never below the setting. Cheap: a handful of textures, the GPU clamps it to its own maximum (three.js
// min(anisotropy, getMaxAnisotropy())). Textures carrying userData.fp keep it through applyFiltering below.
export function fpAnisotropy(p = loadPreferences()) { const lo = gdPresetActive() ? gdPresetNow().base === 'Low' : p.graphics === 'Low'; return Math.max(anisotropy(p), lo ? 8 : 16); }
// A decoded picture at most `size` px on its long side (the same picture when it already is).
export async function fitImage(img, size = textureSize()) {
  const w = img?.width || 0, h = img?.height || 0; if (!w || !h || Math.max(w, h) <= size) return img;
  const k = size / Math.max(w, h), out = await createImageBitmap(img, { resizeWidth: Math.max(1, Math.round(w * k)), resizeHeight: Math.max(1, Math.round(h * k)), resizeQuality: 'high' });
  img.close?.(); return out;
}
// A JPEG file decoded straight at the size asked for (one step: the browser can decode it smaller), with the
// options given (e.g. flipped). Its size comes from its header.
export async function decodeJpeg(blob, opts = {}, size = textureSize()) {
  const head = new DataView(await blob.slice(0, 65536).arrayBuffer()); let w = 0, h = 0;
  for (let i = 2; i + 9 < head.byteLength;) { if (head.getUint8(i) !== 0xff) break; const m = head.getUint8(i + 1), len = head.getUint16(i + 2);
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) { h = head.getUint16(i + 5); w = head.getUint16(i + 7); break; } i += 2 + len; }
  const k = w && h ? Math.min(1, size / Math.max(w, h)) : 1;
  return createImageBitmap(blob, k < 1 ? { ...opts, resizeWidth: Math.round(w * k), resizeHeight: Math.round(h * k), resizeQuality: 'high' } : opts);
}
// (3b) A JPEG or PNG (the importer's lossless normal and ORM maps) decoded straight at most `size` px on its long side:
// a PNG's size is in its IHDR (bytes 16–23), a JPEG's in its frame header (decodeJpeg). Anything else at its own size.
export async function decodeImage(blob, opts = {}, size = textureSize()) {
  const h = new DataView(await blob.slice(0, 24).arrayBuffer());
  if (h.byteLength >= 24 && h.getUint32(0) === 0x89504e47) { const w = h.getUint32(16), ht = h.getUint32(20), k = w && ht ? Math.min(1, size / Math.max(w, ht)) : 1;
    return createImageBitmap(blob, k < 1 ? { ...opts, resizeWidth: Math.max(1, Math.round(w * k)), resizeHeight: Math.max(1, Math.round(ht * k)), resizeQuality: 'high' } : opts); }
  return decodeJpeg(blob, opts, size);
}
// Every texture in the scene to the new filtering (sent to the GPU again once: done when the setting changes).
const MAPS = ['map', 'map2', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'alphaMap', 'bumpMap'];
export function applyFiltering(scene, a = anisotropy(), fa = fpAnisotropy()) {
  const seen = new Set(); scene.traverse(o => { for (const m of [].concat(o.material || [])) for (const k of MAPS) { const t = m[k] || m.userData?.[k], w = t?.userData?.fp ? fa : a; if (t?.isTexture && !seen.has(t) && t.anisotropy !== w && !t.isRenderTargetTexture) { seen.add(t); t.anisotropy = w; t.needsUpdate = true; } } });   // (first-person textures: fpAnisotropy)
  return seen.size;
}
