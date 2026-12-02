// 1.9.5 · Where the sun reaches (dist/sun-reach.js): CS2's baked sun mask calls most rooms "lit" (CS2 draws its live
// sun shadows over it), so GD lit rooms under a roof with the sun — Nuke's B site looked like out of doors. The look's
// own fixed surfaces now decide once, as the look is prepared, where the sun cannot reach, and the mask the baked shader
// reads is CS2's mask times that. This file checks the parts that need no graphics card:
//  · the directions drawn from (the sun and six in a cone round it, none under the horizon);
//  · a point under a roof gets no sun, a point in the open all of it, a point by the roof's edge keeps it (conservative);
//    outside the sun map counts as lit;
//  · the sun's camera holds the whole map; what casts and what takes the sun (no glass, water, cut-outs, doors, props);
//  · without a renderer or a mask nothing is baked and nothing breaks; the renderer wires it in and frees it.
//   node tests/gd-sun-reach.mjs
import { readFileSync } from 'node:fs';
let n = 0, bad = 0; const ok = (c, name, d = '') => { n++; if (!c) bad++; if (!c || process.argv.includes('-v')) console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + d : '')); };
const THREE = await import('../dist/three.module.js'), R = await import('../dist/sun-reach.js');
const deg = (a, b) => Math.acos(Math.min(1, a.dot(b))) * 180 / Math.PI;
// 1. directions
{ const sun = new THREE.Vector3(.38, .64, -.66).normalize(), D = R.sunDirs(sun);
  ok(D.length === 7 && deg(D[0], sun) < 1e-4, 'seven directions, the sun itself first', D.length);
  ok(D.slice(1).every(d => Math.abs(deg(d, sun) - R.SUN_REACH.cone) < .01 && Math.abs(d.length() - 1) < 1e-9), 'six round it, each the cone\'s angle off', D.slice(1).map(d => deg(d, sun).toFixed(1)).join(' '));
  const low = R.sunDirs(new THREE.Vector3(1, .2, 0).normalize()); ok(low.every(d => d.y >= .139), 'a low sun: none of them under the horizon', low.map(d => d.y.toFixed(2)).join(' '));
  ok(R.sunDirs(new THREE.Vector3(0, 1, 0)).every(d => Number.isFinite(d.x + d.y + d.z)), 'a sun straight overhead is no special case'); }
// 2. a point's share from a sun map: half the map under a roof at depth 0.2, the rest open (depth 1)
{ const S = 64, d = new Uint8Array(S * S * 4), put = (x, y, z) => { const i = (y * S + x) * 4, a = z * 255 | 0, b = (z * 255 - a) * 255 | 0; d[i] = a; d[i + 1] = b; d[i + 2] = 0; d[i + 3] = 255; };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) put(x, y, x < S / 2 ? .2 : 1);
  const at = (u, v, z, rad = 2 / S) => R.reachAt(d, S, u, v, z, .002, rad, rad);
  ok(at(.2, .5, .6) === 0, 'under the roof (it is nearer the sun): no sun');
  ok(at(.8, .5, .6) === 1, 'in the open: all of it');
  ok(at(.2, .5, .2) === 1 && at(.2, .5, .2015) === 1, 'the roof\'s own top is lit (the depth slack)');
  ok(at(.49, .5, .6) === 1 && at(.44, .5, .6) === 0, 'by the roof\'s edge, a ring\'s reach in: still lit — further in: dark', at(.49, .5, .6) + ' ' + at(.44, .5, .6));
  ok(at(-.2, .5, .6) === 1 && at(.5, 1.4, .6) === 1, 'outside the sun map: lit (CS2\'s mask stands)');
  ok(R.reachOf(0) === 0 && R.reachOf(1) === .5 && R.reachOf(2) === 1 && R.reachOf(5) === 1 && R.TAPS.length === 5, 'none of the taps: 0, one: half, two or more: all'); }
// 3. the sun's camera holds the map's box
{ const box = new THREE.Box3(new THREE.Vector3(-140, -30, -155), new THREE.Vector3(63, 43, 166)), sun = new THREE.Vector3(.66, .64, .38).normalize(), cam = R.sunCamera(box, sun), VP = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse), p = new THREE.Vector3(); let inside = true;
  for (let i = 0; i < 8; i++) { p.set(i & 1 ? 63 : -140, i & 2 ? 43 : -30, i & 4 ? 166 : -155).applyMatrix4(VP); if (Math.abs(p.x) > 1.0001 || Math.abs(p.y) > 1.0001 || p.z > 1.0001 || p.z < -1.0001) inside = false; }
  const a = new THREE.Vector3(0, 0, 0).applyMatrix4(VP), b = new THREE.Vector3().addScaledVector(sun, 10).applyMatrix4(VP);
  ok(inside, 'every corner of the map is inside the sun\'s view'); ok(Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.y - b.y) < 1e-6 && b.z < a.z, 'it looks down the sun\'s rays: a point nearer the sun lands on the same texel, nearer'); }
// 4. what takes the sun and what blocks it
{ const root = new THREE.Group(), geo = (uv1, col) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)); if (uv1) g.setAttribute('uv1', new THREE.BufferAttribute(new Float32Array(6), 2)); if (col) g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(12), 4, true)); return g; };
  const lmTex = new THREE.Texture(), mk = (name, g, m, ud = {}, parent = root) => { const o = new THREE.Mesh(g, m); o.name = name; Object.assign(o.userData, { cs2: true }, ud); parent.add(o); return o; };
  const wall = mk('wall', geo(true), new THREE.MeshBasicMaterial({ lightMap: lmTex })), prop = mk('prop', geo(false, true), new THREE.MeshBasicMaterial({ vertexColors: true }));
  const leaves = mk('leaves', geo(true), new THREE.MeshBasicMaterial({ lightMap: lmTex, alphaTest: .5 })), decal = mk('decal', geo(true), new THREE.MeshBasicMaterial({ lightMap: lmTex, transparent: true }));
  const glass = mk('glass', geo(true), new THREE.MeshBasicMaterial({ lightMap: lmTex }), { glass: true }), water = mk('water', geo(false), new THREE.MeshBasicMaterial(), { water: true });
  const door = new THREE.Group(); door.name = 'mover_e12'; root.add(door); mk('doorleaf', geo(true), new THREE.MeshBasicMaterial({ lightMap: lmTex }), {}, door);
  const can = new THREE.Group(); can.name = 'prop_p3'; root.add(can); mk('can', geo(false, true), new THREE.MeshBasicMaterial({ vertexColors: true }), {}, can);
  const P = R.sunReachParts(root), names = a => a.map(o => o.name).sort().join(' ');
  ok(names(P.lm) === 'decal leaves wall', 'light-mapped surfaces take it (decals and cut-outs too)', names(P.lm)); ok(names(P.vl) === 'prop', 'vertex-lit props take it', names(P.vl));
  ok(names(P.cast) === 'prop wall', 'only solid fixed surfaces block it: no glass, water, decal, cut-out foliage, door or physics prop', names(P.cast));
  ok(R.bakeSunReach(null, root, new THREE.Vector3(0, 1, 0), { image: { width: 4, height: 4 } }) === null && R.bakeSunReach({}, root, new THREE.Vector3(0, 1, 0), null) === null, 'no renderer or no mask: nothing baked, nothing thrown'); }
// 5. wired into the look
{ const src = readFileSync(new URL('../dist/cs2-render.js', import.meta.url), 'utf8');
  ok(/import \{ bakeSunReach \} from '\.\/sun-reach\.js'/.test(src) && /BAKED\.uSunMask\.value = sr\.texture/.test(src), 'the renderer bakes it as the look is prepared and the baked shader reads the result');
  ok(/sunReach\?\.rt\?\.dispose\(\)/.test(src), 'and frees it with the look');
  const sh = readFileSync(new URL('../dist/sun-reach.js', import.meta.url), 'utf8'); ok(!/onBeforeRender = \(|requestAnimationFrame|setInterval/.test(sh), 'nothing of it runs per frame'); }
console.log(`${n - bad}/${n} sun reach checks passed`); if (bad) process.exit(1);
