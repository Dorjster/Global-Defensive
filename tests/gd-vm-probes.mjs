// 3b C: the view-model light probes (dist/gd-vm-probes.js) — SH9 projection and irradiance against brute force, the
// bake's cube faces (a fake renderer: which way each face looks), its calibration, the runtime blend and its cut-off,
// the probe points on a map, and the shader patches (skin-render.js tier 'fp', fp-view.js armsShader).
//   node tests/gd-vm-probes.mjs
import { readFileSync } from 'node:fs';
globalThis.self ??= globalThis; globalThis.document ??= { createElementNS: () => ({ addEventListener() {}, removeEventListener() {}, style: {} }), createElement: () => ({ getContext: () => new Proxy({}, { get: () => () => {} }) }), getElementById: () => null };
const THREE = await import('../dist/three.module.js'), V = await import('../dist/gd-vm-probes.js');
let n = 0, bad = 0; const ok = (c, m, info = '') => { n++; if (!c) bad++; console.log((c ? 'PASS ' : 'FAIL ') + m + (info !== '' ? ' · ' + info : '')); };
const src = f => readFileSync(new URL('../dist/' + f, import.meta.url), 'utf8');
const AX = [[[1, 0, 0], [0, 0, -1], [0, 1, 0]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 1, 0], [1, 0, 0], [0, 0, -1]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]]];   // (f, r, u: any right-handed set covering the sphere)
const S = 16, faces = fn => AX.map(([f, r, u]) => { const px = new Float32Array(S * S * 4); for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const s = 2 * (i + .5) / S - 1, t = 2 * (j + .5) / S - 1, d = [0, 1, 2].map(k => f[k] + r[k] * s + u[k] * t), l = Math.hypot(...d), c = fn(d.map(x => x / l)); px.set([c[0], c[1], c[2], 1], (j * S + i) * 4); } return { f, r, u, px }; });
const brute = (fn, nrm) => { let e = [0, 0, 0]; for (const [f, r, u] of AX) for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const s = 2 * (i + .5) / S - 1, t = 2 * (j + .5) / S - 1, d = [0, 1, 2].map(k => f[k] + r[k] * s + u[k] * t), l2 = d[0] ** 2 + d[1] ** 2 + d[2] ** 2, l = Math.sqrt(l2), dn = d.map(x => x / l), w = 4 / (S * S) / (l2 * l), c = fn(dn), cos = Math.max(0, dn[0] * nrm[0] + dn[1] * nrm[1] + dn[2] * nrm[2]); for (let k = 0; k < 3; k++) e[k] += c[k] * cos * w; } return e; };

// ── 1. the math ──
{ const sh = V.shProject(faces(() => [1, .5, .25]), S), up = V.shIrradiance(sh, [0, 1, 0]), side = V.shIrradiance(sh, [.6, 0, .8]);
  ok([up, side].every(e => Math.abs(e[0] - Math.PI) < .02 && Math.abs(e[1] - Math.PI / 2) < .01 && Math.abs(e[2] - Math.PI / 4) < .01), 'a uniform sky of radiance L: irradiance πL from every side (RGB apart)', up.map(x => x.toFixed(3)).join(' ')); }
{ const sky = d => d[1] > 0 ? [2, 2, 2] : [.1, .05, 0], sh = V.shProject(faces(sky), S), rel = (a, b) => Math.abs(a - b) / Math.max(b, .05);
  const cases = [[0, 1, 0], [0, -1, 0], [1, 0, 0], [.7071, .7071, 0]].map(nm => [nm, V.shIrradiance(sh, nm)[0], brute(sky, nm)[0]]);
  ok(cases.every(([, a, b]) => rel(a, b) < .12), 'a sunlit sky over a dark floor: SH9 irradiance within 12 % of the brute-force cosine integral (up, down, sideways, 45°)', cases.map(([nm, a, b]) => `${nm.map(x => +x.toFixed(1))}: ${a.toFixed(2)}/${b.toFixed(2)}`).join(' · '));
  ok(cases[0][1] > 5 * cases[1][1], 'lit from above: the top of the gun far brighter than its underside'); }
{ const dir = d => d[0] > .9 ? [30, 30, 30] : [0, 0, 0], sh = V.shProject(faces(dir), S); ok(V.shIrradiance(sh, [1, 0, 0])[0] > V.shIrradiance(sh, [-1, 0, 0])[0] + 1, 'a doorway at +x: the side facing it lit, the other side darker'); }
{ const px = new Uint8Array(S * S * 4).fill(255), sh = V.shProject(AX.map(([f, r, u]) => ({ f, r, u, px, scale: 1 / 255 })), S); ok(Math.abs(V.shIrradiance(sh, [0, 0, 1])[1] - Math.PI) < .02, '8-bit faces (a GPU that cannot read HalfFloat back) read as 0..1'); }
{ const px = new Uint16Array(S * S * 4).fill(THREE.DataUtils.toHalfFloat(.5)), sh = V.shProject(AX.map(([f, r, u]) => ({ f, r, u, px, half: true })), S); ok(Math.abs(V.shIrradiance(sh, [0, 1, 0])[0] - Math.PI / 2) < .02, 'HalfFloat faces decoded'); }

// ── 2. the bake (a fake renderer: what each face sees depends on where its camera looks) ──
{ let renders = 0; const look = new THREE.Vector3();
  const renderer = { capabilities: { textureTypeReadable: () => false }, getRenderTarget: () => null, setRenderTarget() {}, render(sc, cam) { renders++; cam.getWorldDirection(look); },
    readRenderTargetPixels(rt, x, y, w, h, buf) { for (let i = 0; i < w * h; i++) { const up = look.y > .9 ? 255 : look.y < -.9 ? 10 : 60; buf[i * 4] = up; buf[i * 4 + 1] = up; buf[i * 4 + 2] = look.x > .9 ? 255 : up; buf[i * 4 + 3] = 255; } } };
  const hidden = { visible: true }, gr = { value: 1 }; let seenHidden = null, seenBot = null; const r0 = renderer.render; renderer.render = (sc, cam) => { seenHidden ??= hidden.visible; seenBot ??= bot.visible; r0(sc, cam); };
  const room = new THREE.Scene(), bot = new THREE.SkinnedMesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial()); room.add(bot);   // (an agent or bot already in the scene behind the loading card)
  const p = V.bakeVmProbes('test_map', { renderer, scene: room, points: [[0, 10, 0], [50, 10, 0], [0, 10, 50]], hide: [hidden], grade: [gr] });
  ok(p.done === false, 'a bake runs as a promise with .done (lab.js ready() waits on it behind the loading card)'); const rec = await p;
  ok(p.done === true && rec.probes.length === 3 && renders === 18, 'three probes, six faces each', renders + ' renders');
  ok(seenHidden === false && hidden.visible === true && gr.value === 1, 'your own view model hidden and the map\'s grade off while it draws — both back after');
  ok(seenBot === false && bot.visible === true, 'every skinned mesh (agents, bots, ragdolls) hidden while it draws — never baked into the room\'s light — and shown again after');
  const sh = rec.probes[0].sh, up = V.shIrradiance(sh, [0, 1, 0]), dn = V.shIrradiance(sh, [0, -1, 0]), px = V.shIrradiance(sh, [1, 0, 0]), nx = V.shIrradiance(sh, [-1, 0, 0]);
  ok(up[0] > dn[0] * 2 && px[2] > nx[2] + .1 && Math.abs(px[0] - nx[0]) < .05, 'the faces are where they should be: the bright +y face lights normals up, the blue +x face tints normals facing +x', `up ${up[0].toFixed(2)} down ${dn[0].toFixed(2)} · +x blue ${px[2].toFixed(2)} −x ${nx[2].toFixed(2)}`);
  ok(Math.abs(rec.gain - 1) > 1e-6 && Math.abs(.2126 * sh[0] + .7152 * sh[1] + .0722 * sh[2] - V.VM_PROBE.target / .282095) < 1e-6, 'calibrated: the median probe\'s mean irradiance at the level the view model was tuned under (app.js\'s hemisphere light)', 'gain ' + rec.gain.toFixed(3));
  const again = V.bakeVmProbes('test_map', { renderer, scene: new THREE.Scene(), points: [[0, 0, 0]] }); ok(again.done === true && renders === 18, 'the same map again: nothing drawn (kept for the page\'s life)');
  const none = V.bakeVmProbes('nowhere', { renderer, scene: new THREE.Scene(), points: [] }); ok(none.done === true && V.FP_SH_ON.value === 0, 'no points: nothing, the old light');
  { let n = 0; const black = { ...renderer, render() { n++; }, readRenderTargetPixels(rt, x, y, w, h, buf) { buf.fill(0); } };   // (every point inside a wall, or the map not drawn: no probe)
    const b1 = await V.bakeVmProbes('black_map', { renderer: black, scene: new THREE.Scene(), points: [[0, 0, 0]] }), n1 = n, b2 = V.bakeVmProbes('black_map', { renderer: black, scene: new THREE.Scene(), points: [[0, 0, 0]] });
    ok(b1.probes.length === 0 && n1 === 6 && b2.done === true && n === 6 && V.FP_SH_ON.value === 0, 'a bake that found nothing is kept too: lab.js\'s ready() asks again each frame, and the same map does not bake again (the loading card would never lift) — the old light', n + ' renders'); }
  // ── 3. runtime ──
  V.useVmProbes('test_map'); const o = new THREE.Object3D(); o.position.set(1, 10, 1); o.updateMatrixWorld(true); V.vmProbeTick(1, o);
  ok(V.FP_SH_ON.value === 1 && Math.abs(V.FP_SH.value[0].x - sh[0]) < 1e-3 * Math.abs(sh[0]) + .1, 'at a probe: FP_SH on, its coefficients (the nearest ones weigh most)', V.FP_SH.value[0].x.toFixed(3));
  o.position.set(5000, 10, 0); o.updateMatrixWorld(true); V.vmProbeTick(1, o); ok(V.FP_SH_ON.value === 0, 'far from every probe (back in the hall, another map): off — the old hemisphere light');
  const out = new Float64Array(27); V.vmProbeAt(25, 10, 0, out); const mid = out[0]; V.vmProbeAt(0, 10, 0, out); ok(Number.isFinite(mid) && mid > 0, 'between probes: a blend');
  V.clearVmProbes(); V.vmProbeTick(1, o); ok(V.FP_SH_ON.value === 0 && V.vmProbeField() === null, 'cleared: off'); }

// ── 4. points on a map ──
{ const map = { size: [200, 100], nav: { floorAt: (x, z) => x > 0 ? 3 : NaN }, t: [[-50, 0, 1]], ct: [[50, 10]] }, pts = V.vmProbePoints(map, { cx: 1000, cz: -500, eye: 9.7, max: 20, step: 10 });
  const grid = pts.slice(2);
  ok(grid.length <= 20 && grid.length > 4 && grid.every(([x, y, z]) => x > 1000 && Math.abs(y - 12.7) < 1e-9 && z > -550 && z < -450), 'a grid on the walkable floors only (nav.floorAt), at eye height, in world coordinates, thinned to the cap', grid.length + ' points');
  ok(pts[0][1] === 1 + 9.7 && pts[0][0] === 950 && pts[1][1] === 3 + 9.7, 'each spawn too, first, at its own height when it has one');
  { const xs = grid.slice(0, grid.length >> 1).map(p => p[0]), mid = 1050; ok(xs.some(x => x < mid) && xs.some(x => x > mid) && new Set(grid.map(String)).size === grid.length, 'the grid interleaved: its first half spans the whole map (a bake cut by its time budget is not one corner), every point once'); }
  ok(V.vmProbePoints({ size: [40, 40], t: [], ct: [] }, { step: 20 }).every(p => p[1] === 9.7) && V.vmProbePoints(null).length === 0, 'a map without a nav: the floor at 0; no map: none'); }

// ── 5. the shader patches ──
{ const sr = src('skin-render.js'), fv = src('fp-view.js'), C = THREE.ShaderChunk;
  ok(/const LIGHT = shStep\('uSkLight', ' && uSkGr > 0\.5'\) \+ '#include <aomap_fragment>/.test(sr) && /Object\.assign\(sh\.uniforms, U, GRADE_U\); Object\.assign\(sh\.uniforms, SH_UNIFORMS, FP_SUN_U\);/.test(sr) && /GRADE_PARS \+ SH_PARS \+ FP_SUN_PARS \+ GLSL/.test(sr), 'skin-render.js: the probe step before AO in the LIGHT patch, first person only (uSkGr), its uniforms shared');
  ok(/const ARM_LIGHT = shStep\('uArmLight'\) \+ '#include <aomap_fragment>/.test(fv) && /Object\.assign\(sh\.uniforms, \{ uArmLight: FP_LIGHT \}, GRADE_U\); Object\.assign\(sh\.uniforms, SH_UNIFORMS, FP_SUN_U\);/.test(fv) && /GRADE_PARS \+ SH_PARS \+ FP_SUN_PARS \+ 'uniform float uArmLight;/.test(fv) && /vmProbeTick\(dt, root\)/.test(fv), 'fp-view.js: the CS2 arms the same; each set\'s update ticks the probes');
  const step = V.shStep('uSkLight', ' && uSkGr > 0.5');
  ok(/vec3 fpShIrr\(vec3 n\)/.test(V.SH_PARS) && /uniform vec3 uFpSH\[9\]/.test(V.SH_PARS) && step.includes('inverseTransformDirection(normal, viewMatrix)') && step.includes('BRDF_Lambert(material.diffuseColor)') && step.includes('/ max(uSkLight, 0.05)'), 'the step: world normal, Lambert on the material\'s diffuse, FP_LIGHT divided out (the probe holds the light)');
  ok(/vec3 inverseTransformDirection\(/.test(C.common) && /vec3 BRDF_Lambert\(/.test(C.common) && /material\.diffuseColor/.test(C.lights_physical_fragment) && C.meshphysical_frag.indexOf('#include <lights_fragment_end>') < C.meshphysical_frag.indexOf('#include <aomap_fragment>'), 'what it reads exists in three.js\'s standard shader before <aomap_fragment> (r' + THREE.REVISION + ')');
  // the uniforms an arm material gets, as three.js builds it
  const sh = { uniforms: {}, fragmentShader: C.meshphysical_frag, vertexShader: '' }; (await import('../dist/fp-view.js')).armsShader(sh);
  ok(sh.uniforms.uFpSH === V.FP_SH && sh.uniforms.uFpShOn === V.FP_SH_ON && sh.fragmentShader.indexOf('fpShIrr(shN)') < sh.fragmentShader.indexOf('#include <aomap_fragment>') && sh.fragmentShader.includes('uniform vec3 uFpSH[9]'), 'armsShader: the shared uniform objects, the step ahead of AO'); }

console.log(`${bad ? 'FAIL' : 'PASS'}: gd-vm-probes · ${n} checks (SH9 vs brute force, the bake's faces, hiding and grade, calibration, the blend and its cut-off, probe points, shader patches)`);
process.exit(bad ? 1 : 0);
