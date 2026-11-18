// b15 ITEM 20 (Medium = 60 fps on weak hardware): the pure parts.
//  · tools/gd-benchmark.mjs: average fps and the 1 % / 0.1 % lows from drawn-frame times, the 60 / 45 verdict, the fixed camera
//    path (stations turned through a full circle), the desktop app's data folder and the browsers it looks for, per OS.
//  · The Dynamic resolution setting (gd-preset.js dynResOn, Settings → Video row, app.js scaleResolution gate): Auto = on for
//    Very Low / Low / Medium, off for High / Ultra; On / Off override; a quality pick sets it back to Auto.
// Run: node tests/gd-medium60.mjs
import { readFileSync } from 'node:fs';
import { benchStats, passes, pathAt, appDataDir, browserCandidates, topFunctions, TARGET, hitchList } from '../tools/gd-benchmark.mjs';
import { GD_PRESETS, dynResOn, presetRow, DYNRES_CHOICES } from '../dist/gd-preset.js';
import { ADVANCED_KEYS, resetAdvanced, isCustom } from '../dist/gd-settings-pages.js';
import * as THREE from '../dist/three.module.js';
import { tileMesh, tileSpan } from '../dist/cs2-render.js';
import { walkWhenMoved, isWalkWhenMoved, walkFixed } from '../dist/render-optimizer.js';
let n = 0, bad = 0; const ok = (m, c, d = '') => { n++; if (!c) { bad++; console.log('FAIL ' + m + (d !== '' ? ' · ' + d : '')); } else console.log('PASS ' + m); };
const close = (a, b, e = .11) => Math.abs(a - b) <= e;

// ── benchmark statistics ──
{ const s = benchStats(new Array(600).fill(1000 / 60)); ok('600 frames at 16.67 ms: 60 fps average, 1 % low 60', s.avgFps === 60 && s.low1 === 60 && s.over33 === 0 && passes(s), JSON.stringify(s)); }
{ const a = new Array(990).fill(1000 / 60).concat(new Array(10).fill(50)); const s = benchStats(a);   // the slowest 1 % (10 frames) at 50 ms → 1 % low 20 fps
  ok('1 % low = 1000 / mean of the slowest 1 % of frame times (ten 50 ms frames in 1000 → 20 fps)', s.low1 === 20 && s.over33 === 10, JSON.stringify(s));
  ok('…the average counts every frame over the whole time (990 × 16.67 + 10 × 50 ms → 57.6 fps): fails the ≥ 59.5 average', close(s.avgFps, 1000 * 1000 / (990 * 1000 / 60 + 500)) && !passes(s), s.avgFps); }
{ const a = new Array(1000).fill(1000 / 60); a[500] = 1000 / 30; for (let i = 0; i < 9; i++) a[i] = 20; const s = benchStats(a);   // the slowest 10: one 33.3 + nine 20 ms → 1000 / 21.33 = 46.9
  ok('one 33 ms hitch and nine 20 ms frames in 1000: 1 % low 46.9, passes ≥ 45; 0.1 % low is the single worst (30 fps)', close(s.low1, 46.9) && close(s.low01, 30) && s.avgFps >= TARGET.avg - .5, JSON.stringify(s)); }
ok('an empty run reports zeros and fails', !passes(benchStats([])) && benchStats([]).frames === 0);
ok('the target is ITEM 20\'s: ≥ 60 average (59.5 on a 60 Hz clock) and ≥ 45 fps 1 % low', TARGET.avg === 59.5 && TARGET.low1 === 45);

// ── the fixed camera path ──
{ const st = [{ yaw0: 0 }, { yaw0: 1 }, { yaw0: 2 }, { yaw0: 3 }];
  const a = pathAt(0, st, 10), b = pathAt(5, st, 10), c = pathAt(10, st, 10), d = pathAt(39.99, st, 10), e = pathAt(40, st, 10);
  ok('path: station 0 at t 0 facing its start yaw; half-way round (π) at 5 s of 10', a.i === 0 && a.yaw === 0 && b.i === 0 && close(b.yaw, Math.PI, 1e-9));
  ok('path: the next station every secsPer seconds, from its own start yaw; wraps after the last', c.i === 1 && c.yaw === 1 && d.i === 3 && e.i === 0, JSON.stringify([c, d, e])); }
// the same path function runs inside the page (a copy in the evaluate): it must stay identical
{ const src = readFileSync(new URL('../tools/gd-benchmark.mjs', import.meta.url), 'utf8');
  ok('the in-page path is the exported pathAt (same formula)', src.includes('const pathAt = (t) => { const n = stations.length, i = Math.floor(t / per) % n, f = (t % per) / per; return { i, yaw: stations[i].yaw0 + f * Math.PI * 2 }; }'));
  ok('benchmark: Practice, 10 bots that fight, god mode, infinite grenades, smokes + molotov at every station', /bots \?\? 10/.test(src) && /'ss-pr-bots'.*'fight'/s.test(src) && /practice-god', on: true/.test(src) && /nades: true/.test(src) && /\['smoke', \.5, 'long'\], \['smoke', 2\.6, 'short'\], \['molotov', 4\.4, 'short'\]/.test(src));
  ok('benchmark: Dust II, Mirage and Inferno by default; muted; the CPU throttle by CDP; a JSON saved', /'dust2,mirage,inferno'/.test(src) && /'--mute-audio'/.test(src) && /setCPUThrottlingRate/.test(src) && /writeFileSync\(OUT/.test(src)); }

// ── per-OS defaults (the owner runs it on an M1 Mac and a Windows UHD 620 laptop) ──
ok('app data: macOS ~/Library/Application Support/Global Defensive', appDataDir('darwin', {}, '/hh') === '/hh/Library/Application Support/Global Defensive');
ok('app data: Windows %APPDATA%\\Global Defensive', appDataDir('win32', { APPDATA: 'D:/hh/Roaming' }, 'D:/hh').replace(/\\/g, '/') === 'D:/hh/Roaming/Global Defensive');
ok('app data: Linux ~/.config/Global Defensive', appDataDir('linux', {}, '/hh') === '/hh/.config/Global Defensive');
ok('browsers: Windows looks for Chrome and Edge', browserCandidates('win32', { PROGRAMFILES: 'C:/PF' }).some(p => /chrome\.exe$/.test(p)) && browserCandidates('win32', { PROGRAMFILES: 'C:/PF' }).some(p => /msedge\.exe$/.test(p)));
ok('browsers: macOS Chrome first', /Google Chrome$/.test(browserCandidates('darwin')[0]));
{ const pr = { nodes: [{ id: 1, callFrame: { functionName: 'a', url: 'http://x/lab.js?v=1', lineNumber: 0, columnNumber: 5 } }, { id: 2, callFrame: { functionName: 'b', url: 'http://x/app.js', lineNumber: 0, columnNumber: 9 } }], samples: [1, 1, 1, 2], timeDeltas: [1000, 1000, 1000, 1000] };
  const t = topFunctions(pr); ok('CPU profile: functions by self time, %', t[0].fn === 'a' && t[0].ms === 3 && t[0].pct === 75 && t[0].src === 'lab.js:0:5', JSON.stringify(t)); }

// ── Dynamic resolution setting ──
ok('presets: dynamic resolution on by default for Very Low, Low, Medium; off for High, Ultra', GD_PRESETS['Very Low'].dynRes && GD_PRESETS.Low.dynRes && GD_PRESETS.Medium.dynRes && !GD_PRESETS.High.dynRes && !GD_PRESETS.Ultra.dynRes);
ok('Auto (unset or "auto") follows the preset', dynResOn({}, GD_PRESETS.Medium) && dynResOn({ dynRes: 'auto' }, GD_PRESETS.Low) && !dynResOn({ dynRes: 'auto' }, GD_PRESETS.High) && !dynResOn(undefined, GD_PRESETS.Ultra));
ok('On / Off override the preset', dynResOn({ dynRes: 'on' }, GD_PRESETS.High) && !dynResOn({ dynRes: 'off' }, GD_PRESETS.Medium) && !dynResOn({ dynRes: 'off' }, GD_PRESETS['Very Low']));
ok('no preset row (outside a match): on, as before', dynResOn({}, null));
ok('the software tier keeps its preset\'s choice (Very Low software: on)', presetRow('Very Low', true).dynRes === true);
ok('choices auto / on / off', DYNRES_CHOICES.join() === 'auto,on,off');
ok('a quality pick sets Dynamic resolution back to Auto; Off counts as a custom setting', ADVANCED_KEYS.includes('dynRes') && resetAdvanced({ dynRes: 'off' }).dynRes === 'auto' && isCustom({ dynRes: 'off' }) && !isCustom({ dynRes: 'auto' }));
{ const menu = readFileSync(new URL('../dist/gd-menu.js', import.meta.url), 'utf8'), app = readFileSync(new URL('../dist/app.js', import.meta.url), 'utf8');
  ok('Settings → Video has the Dynamic resolution row (Auto / On / Off)', /sel\('dynRes', 'Dynamic resolution', \[\['auto', 'Auto \(on for Low and Medium\)'\], \['on', 'On'\], \['off', 'Off \(fixed resolution\)'\]\]/.test(menu));
  ok('app.js scaleResolution: off in a match → the preset\'s full scale, put back only at a quiet moment (gdSafe), never stepped', /if\(gdFrame&&!dynResOn\(preferences,gdRowNow\)\)\{const c=graphicsCeiling\(\);if\(Math\.abs\(renderer\.getPixelRatio\(\)-c\)>\.01&&gdSafe\(\)\)\{renderer\.setPixelRatio\(c\);scaler\.applied\(now\);\}return;\}/.test(app)); }


// ── the map's tiles as one draw (cs2-render.js tileSpan) ──
{ const N = 90, S = 180, pos = new Float32Array((N + 1) * (N + 1) * 3), idx = new Uint32Array(N * N * 6);
  for (let j = 0, o = 0; j <= N; j++) for (let i = 0; i <= N; i++, o += 3) { pos[o] = i * S / N - S / 2; pos[o + 1] = 0; pos[o + 2] = j * S / N - S / 2; }
  for (let j = 0, o = 0; j < N; j++) for (let i = 0; i < N; i++, o += 6) { const a = j * (N + 1) + i, b = a + 1, c = a + N + 1, d = c + 1; idx.set([a, c, b, b, c, d], o); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1));
  const mat = new THREE.MeshBasicMaterial(), src = new THREE.Mesh(g, mat); src.matrixAutoUpdate = false; src.matrix.makeTranslation(20, 0, -5); src.updateMatrixWorld(true);
  const T = tileMesh(src, 9), M = tileSpan(T); M.updateMatrixWorld(true);
  ok('tileSpan: one mesh for the 9 tiles — the same attributes, index and material; bounds hold every tile', T.length === 9 && M.geometry.attributes.position === g.attributes.position && M.geometry.index === T[0].geometry.index && M.material === mat && T.every(t => M.geometry.boundingBox.containsBox(t.geometry.boundingBox)) && M.userData.span === 9 && M.matrixAutoUpdate === false);
  const fake = { info: { render: { frame: 0 } } }, cam = new THREE.PerspectiveCamera(70, 1.6, .1, 1000);
  const run = (px, pz, tx, tz) => { cam.position.set(px, 3, pz); cam.lookAt(tx, 2, tz); cam.updateMatrixWorld(); cam.matrixWorldInverse.copy(cam.matrixWorld).invert(); fake.info.render.frame++; M.onBeforeRender(fake, null, cam, M.geometry); const F = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const vis = T.filter(t => F.intersectsBox(t.geometry.boundingBox.clone().applyMatrix4(src.matrixWorld))), r = M.geometry.drawRange; return { vis, r, covered: vis.every(t => t.geometry.drawRange.start >= r.start && t.geometry.drawRange.start + t.geometry.drawRange.count <= r.start + r.count) }; };
  const a = run(20 - 85, -5 - 85, 20 - 200, -5 - 200);   // a corner looking out
  ok('tileSpan: a camera in a corner looking out draws its few tiles\' triangles only (not the whole mesh)', a.covered && a.vis.length <= 3 && a.r.count <= idx.length / 3, a.vis.length + ' tiles, ' + a.r.count + ' of ' + idx.length);
  const b = run(20, -5, 20 + 100, -5 + 30);   // the middle, looking along +x
  ok('tileSpan: every visible tile\'s triangles are inside the span (the same picture as the tiles drew)', b.covered && b.r.count > 0 && b.r.count <= idx.length, b.vis.length + ' tiles, ' + b.r.count);
  const c = run(20, 400, 20, 900);   // far outside, looking away
  ok('tileSpan: no tile in view → nothing drawn', c.vis.length === 0 && c.r.count === 0);
  src.matrix.makeTranslation(500, 0, 0); M.matrix.copy(src.matrix); src.updateMatrixWorld(true); M.updateMatrixWorld(true); const d = run(500 - 85, -85, 500 - 200, -200);
  ok('tileSpan: the tiles\' world boxes follow the mesh when its matrix changes', d.covered && d.vis.length >= 1 && d.r.count > 0, d.vis.length); }

// ── a map's movers at rest out of the per-frame walk (render-optimizer.js walkWhenMoved) ──
{ const build = sleep => { const scene = new THREE.Scene(), arena = new THREE.Group(), look = new THREE.Group(); scene.add(arena); arena.add(look); arena.position.set(3, 0, -2); const pivots = [];
    for (let i = 0; i < 20; i++) { const pv = new THREE.Group(); pv.position.set(i, 0, -i); arena.add(pv); const G = new THREE.Group(); G.position.set(.5, 1, 0); const m1 = new THREE.Mesh(), m2 = new THREE.Mesh(); m2.position.set(0, 2, 0); m2.matrixAutoUpdate = false; m2.updateMatrix(); G.add(m1, m2); pv.add(G); if (sleep) walkWhenMoved(pv); pivots.push(pv); }
    scene.updateMatrixWorld(); return { scene, arena, pivots }; };
  const A = build(true), B = build(false); let calls = 0; const P = THREE.Object3D.prototype.updateMatrixWorld;
  const all = T => { const o = []; T.scene.traverse(x => o.push(x)); return o; };
  const same = () => { const a = all(A), b = all(B); return a.length === b.length && a.every((x, i) => x.matrixWorld.elements.every((v, j) => Math.abs(v - b[i].matrixWorld.elements[j]) < 1e-9)); };
  const step = f => { f(A); f(B); A.scene.updateMatrixWorld(); B.scene.updateMatrixWorld(); return same(); };
  THREE.Object3D.prototype.updateMatrixWorld = function (f) { calls++; return P.call(this, f); };
  calls = 0; A.scene.updateMatrixWorld(); const restCalls = calls; calls = 0; B.scene.updateMatrixWorld(); const plainCalls = calls;
  THREE.Object3D.prototype.updateMatrixWorld = P;
  ok('walkWhenMoved: at rest the pivots\' subtrees are not walked (' + restCalls + ' calls vs ' + plainCalls + ' — the same world matrices)', restCalls < plainCalls / 3 && same() && isWalkWhenMoved(A.pivots[0]), restCalls + ' / ' + plainCalls);
  ok('walkWhenMoved: a pivot moved (position) → its subtree as three.js walks it', step(T => T.pivots[3].position.x += 1.5));
  ok('…turned (rotation / quaternion)', step(T => T.pivots[4].rotation.set(.2, 1.1, 0)));
  ok('…scaled', step(T => T.pivots[5].scale.set(1, 2, 1)));
  ok('…its parent moved (the arena)', step(T => T.arena.position.y += 4));
  ok('…a child changed and flagged matrixWorldNeedsUpdate on the pivot', step(T => { T.pivots[6].children[0].position.z += 3; T.pivots[6].matrixWorldNeedsUpdate = true; }));
  ok('…a child added under a pivot is walked the next frame', step(T => { const m = new THREE.Mesh(); m.position.set(1, 1, 1); T.pivots[7].add(m); }));
  ok('…hidden and shown again', step(T => { T.pivots[8].visible = false; }) && step(T => { T.pivots[8].visible = true; T.pivots[8].position.y = 9; }));
  ok('…an explicit updateMatrixWorld(true) after a reset (arena-scene.js on leaving) gives the reset matrices', (() => { for (const T of [A, B]) { T.pivots[3].position.set(3, 0, -3); T.pivots[3].rotation.set(0, 0, 0); T.pivots[3].updateMatrixWorld(true); } return same(); })());
  const src = readFileSync(new URL('../dist/arena-scene.js', import.meta.url), 'utf8');
  ok('arena-scene.js: every door / pane pivot and physics-prop pivot walks only when moved', (src.match(/pv\.attach\(G\); if \(!globalThis\.GD_PERF_AB\?\.noSleepWalk\) walkWhenMoved\(pv\);/g) || []).length === 2); }

// ── the benchmark's frames over 33 ms, with the station they fell in (review) ──
{ const h = hitchList({ ms: [16, 16, 40, 16, 50], upd: [1, 1, 2, 1, 3], rend: [3, 3, 30, 3, 40], ratio: [1, 1, 1, .9, .9], events: [[0, 0], [40, 1]] });
  ok('hitchList: each frame over 33 ms with its time, update / render ms, render scale and station', JSON.stringify(h) === JSON.stringify([[72, 40, 2, 30, 1, 1], [138, 50, 3, 40, .9, 1]]), JSON.stringify(h));
  ok('hitchList: no slow frame, nothing listed', hitchList({ ms: new Array(100).fill(16.7) }).length === 0); }

console.log(`${bad ? 'FAIL' : 'PASS'}: gd-medium60 · ${n - bad}/${n} checks`); if (bad) process.exit(1);
