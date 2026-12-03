// 1.9.5 flat light (dist/flat-light.js; the owner's "objects glowing in shade"): a corner-lit mesh the export baked no
// light for (1.0 at every corner) takes the light map's light round each of its pieces; a mesh with real baked light is
// left as it is. Synthetic meshes, the texel read faked (no GPU).
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
const REPO = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');
const THREE = await import(REPO + '/dist/three.module.js'), F = await import(REPO + '/dist/flat-light.js');
let n = 0; const ok = (what, cond, more = '') => { assert.ok(cond, what + (more ? ' — ' + more : '')); n++; console.log('ok  ' + what); };
// a quad in the z = z0 plane, x0…x1 × y0…y1; rgba: its corners' light; uv1: its light-map uv (all corners)
const quad = (x0, x1, y0, y1, z0, rgba = null, uv1 = null) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([x0, y0, z0, x1, y0, z0, x1, y1, z0, x0, y1, z0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  if (rgba) g.setAttribute('color', new THREE.Float32BufferAttribute([...rgba, ...rgba, ...rgba, ...rgba], 4)); if (uv1) g.setAttribute('uv1', new THREE.Float32BufferAttribute([...uv1, ...uv1, ...uv1, ...uv1], 2)); return g; };
const merge = (...gs) => { const P = [], C = [], I = []; for (const g of gs) { const o = P.length / 3; P.push(...g.attributes.position.array); C.push(...g.attributes.color.array); I.push(...[...g.index.array].map(i => i + o)); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 4)); g.setIndex(I); return g; };
const mesh = (g, M) => { const m = new THREE.Mesh(g, M); m.matrixAutoUpdate = false; m.updateMatrix(); return m; };
const lmMat = new THREE.MeshBasicMaterial({ lightMap: new THREE.Texture() }), vlMat = new THREE.MeshBasicMaterial({ vertexColors: true });
// a dark light-mapped wall (u .2: texel 30, in shade) and, 20 m off, a bright one (u .8: texel 220, in sun)
const dark = mesh(quad(-1, 3, 0, 3, -.3, null, [.2, .5]), lmMat), bright = mesh(quad(19, 23, 0, 3, -.3, null, [.8, .5]), lmMat);
const lm = { image: { width: 8, height: 8 }, tag: 'lm' }, mask = { image: { width: 8, height: 8 }, tag: 'mask' };
const asked = []; const read = (tex, uvs, k) => { asked.push([tex.tag, k]); const px = new Uint8Array(k * 4); for (let j = 0; j < k; j++) { const sunny = uvs[j * 2] > .5; px.set(tex.tag === 'lm' ? (sunny ? [220, 200, 180, 255] : [30, 30, 30, 255]) : [sunny ? 255 : 0, 0, 0, 255], j * 4); } return px; };
// the flat mesh: a lamp beside the dark wall and another beside the bright one, one mesh (the export merges a material)
const flatG = merge(quad(0, .5, 1, 1.5, 0, [1, 1, 1, 1]), quad(20, 20.5, 1, 1.5, 0, [1, 1, 1, 1])), flat = mesh(flatG, vlMat);
const shared = flat.geometry;
// a mesh with real baked light beside the dark wall
const real = mesh(quad(1, 1.5, 1, 1.5, 0, [.3, .2, .1, .4]), vlMat); real.geometry.attributes.color.setX(0, .9); const realBefore = real.geometry.attributes.color.array.slice();
ok('flat 1.0 is told from real light', F.flatLit(flat.geometry) && !F.flatLit(real.geometry));
const st = F.lightFlat([flat, real], [dark, bright, real], { lm, mask, read });
const C = flat.geometry.attributes.color, at = (v, c) => C.getComponent(v, c), dk = (30 / 255) ** 2.2, br = [(220 / 255) ** 2.2, (200 / 255) ** 2.2, (180 / 255) ** 2.2];
ok('the light map and the sun mask read once each', asked.length === 2 && asked[0][0] === 'lm' && asked[1][0] === 'mask' && asked[0][1] === st.samples && st.samples > 0, JSON.stringify(asked));
ok('the piece beside the dark wall takes the wall\'s light (not 1.0), no sun', [0, 1, 2, 3].every(v => Math.abs(at(v, 0) - dk) < 1e-4 && Math.abs(at(v, 2) - dk) < 1e-4 && at(v, 3) === 0), [at(0, 0), at(0, 3)].join(' '));
ok('the piece beside the bright wall takes its own light and sun (per piece, not one value per mesh)', [4, 5, 6, 7].every(v => br.every((b, c) => Math.abs(at(v, c) - b) < 1e-4) && at(v, 3) === 1), [at(4, 0), at(4, 3)].join(' '));
ok('the lit mesh got its own geometry (an instance sharing it keeps its own)', flat.geometry !== shared && F.flatLit(shared) && flat.geometry.index === shared.index && flat.geometry.attributes.position === shared.attributes.position);
ok('a mesh with real baked light is left as it is', real.geometry.attributes.color.array.every((v, i) => v === realBefore[i]) && !real.userData.relit);
ok('stats', st.meshes === 1 && st.pieces === 2 && st.corners === 8, JSON.stringify(st));
// nothing light-mapped near (a canopy high up): a wider box; nothing at all: left as it was
{ const high = mesh(quad(0, .5, 5, 5.5, 0, [1, 1, 1, 1]), vlMat); F.lightFlat([high], [dark], { lm, mask, read });
  ok('a piece 2–4 m above the wall takes it from the wider box', Math.abs(high.geometry.attributes.color.getX(0) - dk) < 1e-4);
  const lone = mesh(quad(100, 100.5, 0, .5, 100, [1, 1, 1, 1]), vlMat), g0 = lone.geometry; F.lightFlat([lone], [dark], { lm, mask, read });
  ok('nothing light-mapped in reach: left as it was', lone.geometry === g0 && lone.geometry.attributes.color.getX(0) === 1); }
// a long piece (a fence's wire) half by the dark wall, half by the bright one: per corner
{ const fence = mesh(quad(0, 22, 1, 1.2, 0, [1, 1, 1, 1]), vlMat); F.lightFlat([fence], [dark, bright], { lm, mask, read }); const c = fence.geometry.attributes.color;
  ok('a long piece is lit per corner: dark end dark, bright end bright', Math.abs(c.getX(0) - dk) < 1e-4 && Math.abs(c.getX(1) - br[0]) < 1e-4, c.getX(0) + ' ' + c.getX(1)); }
// a quantized colour stays quantized (the merge groups by attribute kind)
{ const g = quad(0, .5, 1, 1.5, 0); g.setAttribute('color', new THREE.BufferAttribute(new Uint16Array(16).fill(65535), 4, true)); const q = mesh(g, vlMat); F.lightFlat([q], [dark], { lm, mask, read });
  const c = q.geometry.attributes.color; ok('a Uint16 normalized colour stays one', c.array instanceof Uint16Array && c.normalized && Math.abs(c.getX(0) - dk) < 1e-4); }
ok('no reader or no light map: nothing done', F.lightFlat([mesh(quad(0, 1, 0, 1, 0, [1, 1, 1, 1]), vlMat)], [dark], { lm: null, read }).meshes === 0);
console.log(`gd-flat-light: ${n} checks passed`);
