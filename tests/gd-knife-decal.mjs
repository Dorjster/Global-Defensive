// b13 knifedecal — the knife's slash mark as CS2's projected decal (manhackcut*.vmat: csgo_projected_decals, F_NORMAL_MAP,
// F_SAMPLE_LIGHTMAP): fitted onto CS2's triangles (gd-knife-fx.js fitCut — onto the surface's plane, cut at its edges,
// none on a grate / clip / in the air), shaded by its normal map against the light there (cutLight), drawn as a mod2x
// decal over the lit map (gd-knife-fx-view.js), the importer bringing CS2's normal maps.
//   node tests/gd-knife-decal.mjs
import { readFileSync, existsSync } from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let n = 0, ok = 0; const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (c || d === '' ? '' : ' · ' + String(d).slice(0, 400))); };
const near = (a, b, e = 1e-6) => Math.abs(a - b) <= e;
const { HU, FIT, cutQuad, fitCut, cutLight } = await import('../dist/gd-knife-fx.js');

// A synthetic map: planes as CS2 triangles would answer first() — each { n: [unit normal], d (n·p = d), inside(p), sight }.
function world(planes) { let calls = 0;
  const probe = (ax, ay, az, bx, by, bz, sightOnly, out) => { calls++; let best = Infinity;
    for (const P of planes) { if (sightOnly && !P.sight) continue; const da = P.n[0] * ax + P.n[1] * ay + P.n[2] * az - P.d, db = P.n[0] * bx + P.n[1] * by + P.n[2] * bz - P.d; if ((da > 0) === (db > 0) || da === db) continue;
      const t = da / (da - db), x = ax + (bx - ax) * t, y = ay + (by - ay) * t, z = az + (bz - az) * t; if (!P.inside(x, y, z) || t >= best) continue; best = t; out[0] = P.n[0]; out[1] = P.n[1]; out[2] = P.n[2]; }
    return best; };
  return { probe, get calls() { return calls; } }; }
const Q = () => ({ c: [0, 0, 0], u: [0, 0, 0], w: [0, 0, 0], tex: 0, size: [0, 0] });
const crop = [0, 0, 0, 0];
// a wall facing +x at x = 0, ending at z = 1 (a corner: beyond it nothing), from y = −5 to 5
const wall = { n: [1, 0, 0], d: 0, inside: (x, y, z) => z <= 1 && y > -5 && y < 5, sight: true };
{ const W = world([wall]), q = Q();
  cutQuad(.02, 1.5, -3, 1, 0, 0, -1, 0, 0, q); const half = Math.hypot(...q.u), cBefore = q.c.slice();
  const r = fitCut(q, W.probe, crop);
  check('mid-wall: fitted, nothing cut (crop −1…1 both ways)', r === 1 && crop.join() === '-1,1,-1,1', r + ' ' + crop.join());
  check('…moved onto the wall\'s plane (x = lift), kept its place along it', near(q.c[0], .02 * HU, 1e-9) && near(q.c[2], cBefore[2], 1e-9) && near(q.c[1], cBefore[1], 1e-9), q.c.join());
  check('…the axes in the wall\'s plane, lengths kept (no stretch)', near(q.u[0], 0, 1e-9) && near(q.w[0], 0, 1e-9) && near(Math.hypot(...q.u), half, 1e-9));
  check('cost: a fit is a few dozen short probes (≤ 40)', W.calls <= 40, W.calls); }
{ const W = world([wall]), q = Q();   // at the wall's end: its right side (towards +z) runs past the corner
  cutQuad(0, 1.5, 1 - .6, 1, 0, 0, -1, 0, 0, q); const hu = Math.hypot(...q.u), dirZ = q.u[2] / hu;
  const r = fitCut(q, W.probe, crop), plus = dirZ > 0 ? crop[1] : -crop[0], minus = dirZ > 0 ? -crop[0] : crop[1];
  check('at a corner: cut on the open side, whole on the other', r === 1 && plus < 1 && minus === 1, crop.join() + ' dirZ ' + dirZ.toFixed(2));
  const edge = q.c[2] + Math.abs(dirZ) * hu * plus;
  check('…the kept part ends on the wall (≤ its edge z = 1), one sample short at most', edge <= 1 + 1e-9 && edge > 1 - hu * .25 - .02, edge);
  check('…the picture cut, not squeezed: the UV span is the kept span (the shader maps crop → UV)', crop[1] - crop[0] < 2); }
{ const W = world([wall]), q = Q(); cutQuad(0, 1.5, 1.05, 1, 0, 0, -1, 0, 0, q);   // the hit just past the end: no face under the centre
  check('past the edge: no mark', fitCut(q, W.probe, crop) === -1); }
{ const grate = { ...wall, sight: false }, W = world([grate]), q = Q(); cutQuad(0, 1.5, -3, 1, 0, 0, -1, 0, 0, q);
  check('a grate / fence / clip (see-through only): no mark', fitCut(q, W.probe, crop) === -1); }
{ const W = world([]), q = Q(); cutQuad(0, 1.5, -3, 1, 0, 0, -1, 0, 0, q);
  check('nothing under it (a box the triangles lack): no mark', fitCut(q, W.probe, crop) === -1); }
{ const q = Q(); cutQuad(0, 1.5, -3, 1, 0, 0, -1, 0, 0, q); const c0 = q.c.slice();
  check('no triangles on this map (probe → null) or no probe: the mark as placed', fitCut(q, () => null, crop) === 0 && fitCut(q, null, crop) === 0 && crop.join() === '-1,1,-1,1' && q.c.join() === c0.join()); }
{ const rail = { n: [0, 1, 0], d: 1, inside: (x, y, z) => Math.abs(z) < .15, sight: true }, W = world([rail]), q = Q(); cutQuad(0, 1, 0, 0, 1, 0, 0, -1, -1, q);   // a 0.3-unit rail, slashed across
  const r = fitCut(q, W.probe, crop); check('a thin rail across the slash: cut to the rail or none — never past it', r === -1 || Math.max(Math.abs(crop[0]), crop[1]) * Math.hypot(...q.u) <= .15 + 1e-9, r + ' ' + crop.join()); }
{ const off = { n: [1, 0, 0], d: -.2, inside: (x, y, z) => true, sight: true }, W = world([off]), q = Q(); cutQuad(0, 1.5, 0, 1, 0, 0, -1, 0, 0, q);   // the collision box's face .2 in front of the drawn wall
  const r = fitCut(q, W.probe, crop); check('the drawn surface a little behind the hit: the mark goes onto it', r === 1 && near(q.c[0], -.2 + .02 * HU, 1e-9), q.c[0]); }
{ const tilt = { n: [Math.cos(.3), Math.sin(.3), 0], d: 0, inside: () => true, sight: true }, W = world([tilt]), q = Q(); cutQuad(0, 0, 0, 1, 0, 0, -1, 0, 0, q);
  fitCut(q, W.probe, crop); const nx = q.u[1] * q.w[2] - q.u[2] * q.w[1], ny = q.u[2] * q.w[0] - q.u[0] * q.w[2], nz = q.u[0] * q.w[1] - q.u[1] * q.w[0], l = Math.hypot(nx, ny, nz);
  check('a slanted face under the hit: the mark turned into it (U × W along its normal)', near(nx / l, Math.cos(.3), 1e-6) && near(ny / l, Math.sin(.3), 1e-6) && near((q.u[0] * q.w[0] + q.u[1] * q.w[1] + q.u[2] * q.w[2]), 0, 1e-9)); }

// the light in the mark's frame
{ const q = Q(); cutQuad(0, 1.5, 0, 1, 0, 0, -1, 0, 0, q); const L = [0, 0, 0, 0];
  const lit = cutLight(q, [1, 1, 0], () => Infinity, L);
  check('sun reaching a wall that faces it: the sun\'s direction, share 0.8', lit && near(L[3], .8) && near(Math.hypot(L[0], L[1], L[2]), 1, 1e-9) && near(L[2], Math.SQRT1_2, 1e-9), L.join());
  const sh = cutLight(q, [1, 1, 0], () => .5, L);
  check('sun blocked: the sky above (up and a little out of the wall), share 0.5, light from above on the wall (+W component)', !sh && near(L[3], .5) && L[1] > .5 && L[2] > 0, L.join());
  cutLight(q, [-1, .3, 0], () => Infinity, L); check('sun behind the wall: the sky', near(L[3], .5));
  cutLight(q, null, null, L); check('no sun known: the sky', near(L[3], .5));
  const qc = Q(); cutQuad(0, 3, 0, 0, -1, 0, 0, 1, -.2, qc); cutLight(qc, [0, 1, 0], () => Infinity, L); check('a ceiling: light along its own normal (never from inside it)', L[2] > .99, L.join()); }

// the view: mod2x blending, the normal map, the crop and light attributes
{ const V = readFileSync(path.join(root, 'dist/gd-knife-fx-view.js'), 'utf8');
  check('view: blended mod2x (DST_COLOR × src + dst × SRC_COLOR), alpha kept', /blendSrc: THREE\.DstColorFactor, blendDst: THREE\.SrcColorFactor/.test(V) && /blendSrcAlpha: THREE\.ZeroFactor, blendDstAlpha: THREE\.OneFactor/.test(V));
  check('view: the normal map sampled, the flat texel taken out, the crop and light per mark', /uniform sampler2D uNrm/.test(V) && /uFlat/.test(V) && /attribute vec4 aR; attribute vec4 aL;/.test(V) && /fitCut\(Q, probe, CROP, VIS\)/.test(V) && /visual:\(\)=>arenaScene\?\.group/.test(readFileSync(path.join(root, 'dist/lab.js'), 'utf8')));
  { const { CUT_SPEC } = await import('../dist/gd-knife-fx-view.js');
    check('view: CS2\'s specular (F_SPECULAR_DIRECT): roughness 0.55 → Blinn exp 20, only the cut\'s change added (flat highlight subtracted, × alpha)', CUT_SPEC.exp === 20 && near(CUT_SPEC.rough, .55) && /uniform vec2 uSpec/.test(V) && /cameraPosition - p/.test(V) && /- pow\(max\(h\.z, 0\.0\), uSpec\.x\)/.test(V) && /uSpec\.y \* t\.a \* vL\.w/.test(V)); }
  check('view: CS2\'s normal maps loaded from models.knifefx.normals (linear), else derived', /F\.normals/.test(V) && /NoColorSpace/.test(V) && /scuffNormals\(D/.test(V));
  const L = readFileSync(path.join(root, 'dist/lab.js'), 'utf8');
  check('lab.js: the probe is CS2\'s triangles (nadeMesh.first), null without them', /probe:\(ax,ay,az,bx,by,bz,so,o\)=>\{const m=arenaScene\?\.boxes\?\.nadeMesh;return m\?\.first\?m\.first\(ax,ay,az,bx,by,bz,so,o\):null;\}/.test(L)); }
{ const THREE = await import('../dist/three.module.js'); const { createKnifeFx, scuffNormals, builtinScuffs } = await import('../dist/gd-knife-fx-view.js');
  const N = scuffNormals(builtinScuffs(), 256, 128); let flat = 0, tilted = 0; for (let i = 0; i < N.length; i += 4) { if (N[i] === 128 && N[i + 1] === 128 && N[i + 2] === 255) flat++; else tilted++; }
  check('the derived relief: flat 128 128 255 off the streaks, tilted on them', flat > tilted && tilted > 500, flat + ' / ' + tilted);
  // a streak's upper side (towards the picture's top = higher rows → smaller y) faces down: green < 128 (CS2's file reads so)
  let up = 0, dn = 0; for (let y = 1; y < 127; y++) for (let x = 0; x < 128; x++) { const a0 = builtinScuffs()[((y - 1) * 256 + x) * 4 + 3], a1 = builtinScuffs()[((y + 1) * 256 + x) * 4 + 3]; if (a1 - a0 > 60) { if (N[(y * 256 + x) * 4 + 1] < 128) up++; else dn++; } }
  check('…a groove: green < 128 where the streak starts going down the picture', up > dn, up + ' ' + dn);
  // b13 run 3 — onto the DRAWN face: the collision a little in front of (or behind) the drawn wall
  for (const [dv, name] of [[-.03, 'buried 3 cm behind the collision'], [-2 * HU, 'floating: drawn 2 HU behind'], [.05, 'drawn 5 cm in front of the collision']]) {
    const coll = { n: [1, 0, 0], d: 0, inside: () => true, sight: true }, drawn = { n: [1, 0, 0], d: dv, inside: () => true, sight: true }, W = world([coll]), V = world([drawn]), q = Q(); cutQuad(0, 1.5, 0, 1, 0, 0, -1, 0, 0, q);
    const r = fitCut(q, W.probe, crop, (ax, ay, az, bx, by, bz, out) => V.probe(ax, ay, az, bx, by, bz, false, out));
    check(`drawn surface (${name}): the mark set onto it (x = ${dv.toFixed(3)} + lift), the crop from the collision`, r === 1 && near(q.c[0], dv + .02 * HU, 1e-9) && crop.join() === '-1,1,-1,1' && near(q.vis, dv, 1e-9), q.c[0] + ' vis ' + q.vis); }
  { const coll = { n: [1, 0, 0], d: 0, inside: () => true, sight: true }, W = world([coll]), q = Q(); cutQuad(0, 1.5, 0, 1, 0, 0, -1, 0, 0, q);
    const r = fitCut(q, W.probe, crop, (ax, ay, az, bx, by, bz, out) => { out[0] = 0; out[1] = 1; out[2] = 0; return .4; });
    check('a drawn face turned another way (a ledge, a bump): the mark stays on the collision', r === 1 && near(q.c[0], .02 * HU, 1e-9) && q.vis === null, q.c[0]);
    fitCut(q, W.probe, crop, () => Infinity); check('nothing drawn there: on the collision', near(q.c[0], .02 * HU, 1e-9) && q.vis === null); }
  // visProbe on real THREE meshes: a wall 4 cm behind x = 0, another far away (box-culled), a mover (skipped)
  { const { visProbe } = await import('../dist/gd-knife-fx-view.js'); const grp = new THREE.Group();
    const wallM = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); wallM.rotation.y = Math.PI / 2; wallM.position.set(-.04, 1.5, 0); grp.add(wallM);
    const far = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); far.rotation.y = Math.PI / 2; far.position.set(-.04, 1.5, 50); let farCast = 0; const fr = far.raycast.bind(far); far.raycast = (...a) => { farCast++; return fr(...a); }; grp.add(far);
    const door = new THREE.Group(); door.userData.mover = true; const dm = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); dm.rotation.y = Math.PI / 2; dm.position.set(.1, 1.5, 0); door.add(dm); grp.add(door);
    const vp = visProbe(() => grp), out = [0, 0, 0], t = vp(.3, 1.5, 0, -.3, 1.5, 0, out);
    check('visProbe: the drawn wall\'s crossing and world normal (a door / mover skipped)', near(t * .6, .34, 1e-6) && near(Math.abs(out[0]), 1, 1e-6), t + ' ' + out.join());
    check('visProbe: meshes whose box the segment misses are not cast', farCast === 0, farCast);
    check('visProbe: no group → null, a miss → Infinity', visProbe(() => null)(0, 0, 0, 1, 0, 0, out) === null && vp(.3, 9, 0, -.3, 9, 0, out) === Infinity); }
  // a world fit through the view: corners cut → aR carries the crop; a grate → no mark
  const G = { mode: 'arena', arena: { map: 'm' }, combat: { d: { match: 1, n: 1 } } }; let T = 1000; performance.now = () => T;
  const W = world([wall]); const fx = createKnifeFx(null, { play: () => {}, game: () => G, me: () => 'ann', on: () => true, probe: W.probe, sun: () => [1, 1, 0] });
  fx.update(); fx.hit(0, 1.5, .5, 1, 0, 0, -1, 0, 0, 'concrete', 1, null, 'me', 1); T += 100; fx.update();
  const R = fx.pools.aR.array, Lr = fx.pools.aL.array, st = fx.stats;
  check('view: a hit near the wall\'s end draws a mark cut there (aR), lit (aL share 0.8 in the sun)', st.marks === 1 && st.clipped === 1 && (R[0] > -1 || R[1] < 1) && near(Lr[3], .8), JSON.stringify({ R: Array.from(R.slice(0, 4)), L: Array.from(Lr.slice(0, 4)), st: { marks: st.marks, clipped: st.clipped } }));
  check('view: the fit is cheap (< 2 ms in Node)', st.fitMs < 2, st.fitMs);
  const W2 = world([{ ...wall, sight: false }]); const fx2 = createKnifeFx(null, { play: () => {}, game: () => G, me: () => 'ann', on: () => true, probe: W2.probe });
  fx2.update(); fx2.hit(0, 1.5, -2, 1, 0, 0, -1, 0, 0, 'metalgrate', 1, null, 'me', 1); T += 100; fx2.update();
  check('view: a grate gets no mark (the sound and particles stay: flags 2)', fx2.stats.marks === 0 && fx2.stats.skipped === 1 && !fx2.mesh.visible);
  const fx3 = createKnifeFx(null, { play: () => {}, game: () => G, me: () => 'ann', on: () => true }); fx3.update(); fx3.hit(0, 1.5, -2, 1, 0, 0, -1, 0, 0, 'concrete', 1, null, 'me', 1); T += 100; fx3.update();
  check('view: no probe (a built-in map): the mark as before, uncut, sky-lit', fx3.stats.marks === 1 && Array.from(fx3.pools.aR.array.slice(0, 4)).join() === '-1,1,-1,1' && near(fx3.pools.aL.array[3], .5));
  void THREE; }

// the importer and CS2's material (FILES, when on this computer)
{ const I = readFileSync(path.join(root, 'tools/import-cs2-knifefx.mjs'), 'utf8');
  check('importer: reads g_tNormal / TextureNormal, exports the normal maps opaque, lists models.knifefx.normals', /normal: str\('g_tNormal'\)/.test(I) && /im\.data\[i\] = 255/.test(I) && /normals: pics\.map/.test(I));
  const A = path.join(os.homedir(), 'Library', 'Application Support', 'Global Defensive', 'assets'), J = path.join(A, 'knifefx', 'knifefx.json');
  if (existsSync(J)) { const K = JSON.parse(readFileSync(J, 'utf8')), M = K.materials || [];
    if (K.version >= 2) { check('install: every ManhackCut material has its normal map (knife_scuff_1 ×2, knife_scuff_2)', M.length === 3 && M.every(m => /knife_scuff_\d_normal/.test(m.normal || '')) && /knife_scuff_1/.test(M[0].normal) && /knife_scuff_2/.test(M[2].normal), JSON.stringify(M.map(m => m.normal)));
      const man = JSON.parse(readFileSync(path.join(A, 'manifest.json'), 'utf8')); check('install: the normal maps are in the assets and the manifest', (man.models?.knifefx?.normals || []).length === 2 && man.models.knifefx.normals.every(f => existsSync(path.join(A, f))));
      const { readPng } = await import('../tools/cs2-blood/png.mjs'); const P = readPng(readFileSync(path.join(A, man.models.knifefx.normals[0]))), D = P.data;
      check('install: the normal map is tangent-space RGB, flat ≈ 126 126 254, opaque', Math.abs(D[0] - 126) <= 3 && Math.abs(D[2] - 254) <= 2 && D[3] === 255, Array.from(D.slice(0, 4)).join()); }
    else console.log('SKIP the normal maps: knifefx.json is version 1 (node tools/import-cs2-knifefx.mjs)'); }
  else console.log('SKIP the install checks: no knifefx.json'); }
console.log(`${ok}/${n} passed`); if (ok !== n) process.exit(1);
