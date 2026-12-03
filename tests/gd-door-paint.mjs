// 1.9.5 doors' paint (dist/gd-door-paint.js, gd-door-look.js paintDoor; the owner: "doors look like they have blurred
// shield"). No Valve data: synthetic 4 × 4 pictures. The bake (colour × AO × relief), the tint through the mask (mask 0
// keeps the paint's colour, mask 255 takes the tint as light), the mask check, the manifest lookup, and paintDoor on a
// made-up door: painted with an import, left in its whole tint without one.
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
const REPO = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');
const P = await import(REPO + '/dist/gd-door-paint.js');
let n = 0; const ok = (what, cond, more = '') => { assert.ok(cond, what + (more ? ' — ' + more : '')); n++; console.log('ok  ' + what); };
const pic = (w, h, f) => { const data = new Uint8Array(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data.set(f(x, y), (y * w + x) * 4); return { w, h, data }; };
const s2l = v => (v / 255) ** 2.2, l2s = v => Math.round(255 * Math.min(1, v) ** (1 / 2.2));

// ── compose: paint × (1 − m + m·tint), as light ──
{ const paint = pic(4, 4, () => [200, 200, 200, 255]).data, tint = [223, 149, 32];
  const mask = new Uint8Array(16); for (let i = 8; i < 16; i++) mask[i] = 255;   // (top half 0, bottom half 255)
  const out = P.composePaint(paint, mask, tint);
  ok('mask 0 keeps the paint\'s own colour', [0, 1, 2].every(c => out[c] === 200) && out[3] === 255, String([...out.slice(0, 4)]));
  const want = tint.map(t => l2s(s2l(200) * s2l(t)));
  ok('mask 255 takes the tint as light (paint × tint, linear)', [0, 1, 2].every(c => Math.abs(out[8 * 4 + c] - want[c]) <= 1), String([...out.slice(32, 35)]) + ' want ' + want);
  const half = new Uint8Array(16).fill(128), o2 = P.composePaint(paint, half, tint), w2 = tint.map(t => l2s(s2l(200) * (1 - 128 / 255 + 128 / 255 * s2l(t))));
  ok('a half mask blends in light', [0, 1, 2].every(c => Math.abs(o2[c] - w2[c]) <= 1), String([...o2.slice(0, 3)]) + ' want ' + w2);
  const whole = P.composePaint(paint, null, tint); ok('no mask: the whole material tinted (CS2 at g_flModelTintAmount 1)', [0, 1, 2].every(c => Math.abs(whole[c] - want[c]) <= 1));
  const rgbaMask = new Uint8Array(64); for (let i = 8; i < 16; i++) rgbaMask[i * 4] = 255; const o3 = P.composePaint(paint, rgbaMask, tint);
  ok('a canvas\'s RGBA mask reads its red', o3[0] === 200 && Math.abs(o3[32] - want[0]) <= 1);
  ok('no tint: the paint as it is', P.composePaint(paint, mask, null).every((v, i) => v === paint[i])); }

// ── bake: colour × AO × relief ──
{ const col = pic(4, 4, () => [255, 255, 255, 0]), flat = pic(4, 4, () => [128, 128, 255, 255]), ao = pic(4, 4, (x) => x < 2 ? [255, 255, 255, 255] : [128, 128, 128, 255]);
  const a = P.bakePaint({ col }); ok('colour only: as it is, opaque (its alpha is another mask, not a hole)', a[0] === 255 && a[3] === 255);
  ok('…its alpha kept for a cut-out material', P.bakePaint({ col, alpha: true })[3] === 0);
  const b = P.bakePaint({ col, ao }); ok('AO darkens as light', b[0] === 255 && Math.abs(b[2 * 4] - l2s(128 / 255)) <= 1, b[0] + ' ' + b[8]);
  const c = P.bakePaint({ col, nrm: flat }), k = P.reliefShade(flat, 0, 0, 4, 4) * P.RELIEF.gain;
  ok('a flat normal map: shade ≈ 1 × the gain', Math.abs(k - P.RELIEF.gain) < .02 && Math.abs(c[0] - l2s(k)) <= 1, k.toFixed(3));
  const tilted = pic(4, 4, (x) => x < 2 ? [40, 128, 200, 255] : [215, 128, 200, 255]), d = P.bakePaint({ col, nrm: tilted });
  ok('relief: a face turned to the light is brighter than one turned away', d[0] > d[2 * 4], d[0] + ' vs ' + d[8]);
  const big = P.bakePaint({ col: pic(8, 8, (x) => x % 2 ? [255, 255, 255, 255] : [0, 0, 0, 255]), W: 4, H: 4 });
  ok('baked smaller: each pixel the mean of its block', Math.abs(big[0] - l2s(s2l(127.5))) <= 1, String(big[0])); }

// ── the mask check and the manifest lookup ──
{ ok('a mask marks parts (mostly 0 or 255)', P.maskShare(pic(4, 4, x => x < 2 ? [0, 0, 0, 255] : [255, 255, 255, 255])) > .6);
  ok('a height map is not a mask', P.maskShare(pic(4, 4, x => [90 + x * 20, 0, 0, 255])) < .6);
  ok('grey at a smaller size', String([...P.greyOf(pic(4, 4, x => x < 2 ? [0, 0, 0, 255] : [255, 255, 255, 255]), 2, 2)]) === '0,255,0,255');
  const doors = { metal_door_001_br: { stages: [], paint: { metal_door_001: { map: 'doors/metal_door_001-paint.webp', mask: 'doors/metal_door_001-mask.webp' } } }, metal_door_112: { stages: [] } };
  ok('a material finds its paint by its base name (.015, __nolm dropped)', P.paintEntry(doors, 'metal_door_001.015__nolm')?.map === 'doors/metal_door_001-paint.webp');
  ok('no paint entry (an install from before the import, Cache\'s trim): null', P.paintEntry(doors, 'ch2_trim_metal_painted_wear_blend_02a.166__nolm') === null && P.paintEntry(null, 'metal_door_001') === null); }

// ── paintDoor on a made-up door ──
{ const THREE = await import(REPO + '/dist/three.module.js'), LK = await import(REPO + '/dist/gd-door-look.js');
  const door = (name) => { const G = new THREE.Group(), M = new THREE.MeshLambertMaterial({ name, color: 0xffffff, map: new THREE.Texture() }); M.userData.litK = .9; const leaf = new THREE.Mesh(new THREE.BufferGeometry(), M);
    const stage = new THREE.Mesh(new THREE.BufferGeometry(), M); stage.userData.doorStage = 1; G.add(leaf, stage); return { G, M }; };
  const ua = { models: { doors: { metal_door_001_br: { paint: { metal_door_001: { map: 'doors/p.webp', mask: 'doors/m.webp' } } } } } };
  const reads = []; const read = async (url, W, H) => { reads.push([url, W, H]); return url.endsWith('m.webp') ? { w: W, h: H, data: pic(4, 4, (x, y) => y < 2 ? [0, 0, 0, 255] : [255, 255, 255, 255]).data } : { w: 4, h: 4, data: pic(4, 4, () => [200, 200, 200, 255]).data }; };
  const made = []; const make = (rgba, w, h, an) => { const t = new THREE.Texture(); t.userData.rgba = rgba; t.userData.an = an; made.push(t); return t; };
  const tint = [223, 149, 32], { G, M } = door('metal_door_001.016__nolm'); LK.tintDoor(G, tint);
  const k = await LK.paintDoor(G, tint, ua, { an: 8, read, make, url: (u, f) => 'x/' + f });
  ok('painted: its material takes the composed paint', k === 1 && M.map === made[0] && made[0].userData.an === 8, 'painted ' + k);
  ok('…and a white colour × its own scale (the tint is in the paint now)', M.color.r === .9 && M.color.g === .9 && M.color.b === .9);
  ok('…the mask read at the paint\'s size', reads.some(([u, W, H]) => u === 'x/doors/m.webp' && W === 4 && H === 4));
  const px = made[0].userData.rgba; ok('…mask 0 keeps the paint, mask 255 takes the tint', px[0] === 200 && px[8 * 4 + 2] < 60, px[0] + ' ' + px[34]);
  const d2 = door('metal_door_001.017__nolm'); reads.length = 0; await LK.paintDoor(d2.G, tint, ua, { an: 8, read, make, url: (u, f) => 'x/' + f });
  ok('a second door in the same tint shares the texture (composed once)', d2.M.map === made[0] && reads.length === 0 && made.length === 1);
  const old = door('metal_door_001.018__nolm'); LK.tintDoor(old.G, tint); const before = old.M.map, c0 = old.M.color.clone();
  ok('no import (no paint entries): nothing changes — the whole tint stays', await LK.paintDoor(old.G, tint, { models: { doors: { metal_door_001_br: { stages: [] } } } }, { read, make }) === 0 && old.M.map === before && old.M.color.equals(c0));
  ok('…nor with no doors in the manifest at all', await LK.paintDoor(old.G, tint, { models: {} }, { read, make }) === 0);
  const bad = door('metal_door_001.019__nolm'); LK.tintDoor(bad.G, [10, 20, 30]); const bc = bad.M.color.clone();
  const failed = await LK.paintDoor(bad.G, [10, 20, 30], ua, { read: async () => { throw Error('404'); }, make, url: (u, f) => f });
  ok('its paint fails to load: the whole tint stays', failed === 0 && bad.M.color.equals(bc)); LK.__forgetPaints(); }
console.log(`gd-door-paint: ${n} checks passed`);
