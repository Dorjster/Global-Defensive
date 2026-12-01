// b5 anim: CS2's plant and defuse animations (gd-bomb-anim.js, fp-view.js plant / stopPlant, weapons.js, avatar.js).
//  1. the timing module: CS2's key moments, the procedural plant (taps at the keys, lowered at the end), the holster,
//     the host feed (yours only, its phase, the kit, stale → null), nothing allocated per call;
//  2. fp-view.js buildAuthored on a synthetic C4 set: the plant clip at its own speed from the host's elapsed time, cut
//     back to idle on a let-go, no clip → false (the fallback);
//  3. weapons.js on a fake clock: the plant clip synced to the host start (a late start skips ahead), a let-go mid-plant
//     returns to idle, a let-go at the end (the plant completing) does not; a set without the clip animates procedurally;
//     the defuse holsters the weapon (hidden, no shots) and redraws it when it ends;
//  4. avatar.js: the built-in soldier bends to the bomb while planting / defusing;
//  5. when this computer has the user's imported C4 set (never shipped): its clip names and key moments match.
//   node --expose-gc tests/gd-bomb-anim.mjs
import assert from 'node:assert/strict'; import { readFileSync, existsSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import v8 from 'node:v8';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..') + '/';
let n = 0; const ok = (name, c, d = '') => { n++; assert(c, name + (d !== '' ? ' · ' + String(d).slice(0, 400) : '')); console.log('PASS ' + name); };
let T = 1000; globalThis.performance = { now: () => T, mark() {}, measure() {}, getEntriesByName: () => [] };
globalThis.self ??= globalThis; globalThis.createImageBitmap ??= async () => ({ width: 1, height: 1, close() {} });
globalThis.document ??= { createElementNS: () => ({ addEventListener() {}, removeEventListener() {}, style: {} }), createElement: () => ({ getContext: () => new Proxy({}, { get: () => () => {} }) }), getElementById: () => null };
{ const w = console.warn; console.warn = (...a) => { if (!/PropertyBinding|fetch failed/.test(String(a[0]) + String(a[2] ?? ''))) w(...a); }; const l = console.log; console.log = (...a) => { if (!/^model .* fetch failed/.test(String(a.join(' ')))) l(...a); }; }
const B = await import('../dist/gd-bomb-anim.js');

// ── 1. the timing module ──
const D = await import('../dist/arena-defuse.js');
ok('the plant / defuse lengths are the host\'s (arena-defuse DEFUSE)', B.PLANT_MS === D.DEFUSE.plantMs && B.KIT_MS === D.DEFUSE.kitMs && B.DEFUSE_MS === D.DEFUSE.defuseMs);
ok('the clip at its own speed: CS2\'s case is down (3.0 s) before the host arms it (3.2 s), every key before that', B.PLANT_RATE === 1 && B.PLANT_LOWER[1] * 1000 <= B.PLANT_MS && B.PLANT_KEYS.every(k => k < B.PLANT_LOWER[0]) && B.PLANT_KEYS.length === 7);
ok('a tap peaks at each key moment and is gone between them', B.PLANT_KEYS.every(k => B.keyTap(k) > .95) && B.keyTap(.3) === 0 && B.keyTap(2.6) === 0 && B.keyTap(B.PLANT_KEYS[0] + .12) < .4);
ok('keys counted by time', B.keysBy(0) === 0 && B.keysBy(1) === 2 && B.keysBy(3) === 7);
{ const o = { kx: 0, ky: 0, kz: 0, rx: 0, rz: 0 }, a = B.plantPose(0, o).ky, up = B.plantPose(.5, o).ky, tap = B.plantPose(B.PLANT_KEYS[2], o).ky, down = B.plantPose(3.1, o).ky;
  ok('the procedural plant: starts in hand, up to the keypad, a dip on a key, lowered to the floor at the end', a === 0 && up < 0 && tap < up && down < tap - .3 && B.plantPose(.5, o) === o, [a, up, tap, down].join()); }
ok('the holster: in hand at the start, gone after HOLSTER_S', B.holster(0) === 0 && B.holster(B.HOLSTER_S) === 1 && B.holster(B.HOLSTER_S / 2) > 0 && B.holster(B.HOLSTER_S / 2) < 1);
{ B.resetBombAnim(); ok('no feed: nothing (weapons.js falls back to its own clock for a plant)', B.bombSelf() === null);
  const r = { phase: 'live', plant: { by: 'ann', start: 5000 } }; B.bombAnimFeed(r, 'ann', 5400); let s = B.bombSelf();
  ok('your plant: ms into it on the host clock', s && s.plant === 400 && s.plantStart === 5000 && Number.isNaN(s.defuse));
  B.bombAnimFeed(r, 'bo', 5400); ok('someone else\'s plant is not yours', Number.isNaN(B.bombSelf().plant));
  B.bombAnimFeed({ phase: 'planted', planted: {}, defuse: { by: 'bo', start: 9000, ms: 5000 } }, 'bo', 9250); s = B.bombSelf();
  ok('your defuse: ms into it, its length and the kit', s.defuse === 250 && s.ms === 5000 && s.kit === true && Number.isNaN(s.plant));
  B.bombAnimFeed({ phase: 'planted', planted: {}, defuse: { by: 'bo', start: 9000, ms: 10000 } }, 'bo', 9100); ok('no kit: 10 s', B.bombSelf().kit === false && B.bombSelf().ms === 10000);
  B.bombAnimFeed({ phase: 'over', defuse: { by: 'bo', start: 9000, ms: 5000 } }, 'bo', 14100); ok('the round over: no defuse running (the weapon comes back)', Number.isNaN(B.bombSelf().defuse));
  B.bombAnimFeed(r, 'ann', NaN); ok('no host clock: nothing', Number.isNaN(B.bombSelf().plant));
  B.bombAnimFeed(r, 'ann', 5400); T += 600; ok('a feed 0.6 s old (left the match): null', B.bombSelf() === null); B.resetBombAnim(); }
if (typeof gc === 'function') { const o = { kx: 0, ky: 0, kz: 0, rx: 0, rz: 0 }, g = { reach: 0, tap: 0, work: 0, lean: 0 }, r = { phase: 'live', plant: { by: 'ann', start: 1 } }, X = new Float64Array(1), SINK = [null];   // (a typed sum: a let double would box per add; SINK: a returned object escapes, so V8 cannot fold a fresh one away)
  // Each frame call in a loop of its own, its result kept (SINK / X), so V8 optimises each loop whole: what is left is what
  // the call itself makes. (One loop of all 7 calls ran out of V8's inlining budget and boxed the loop's double t: ~16–60
  // bytes an iteration depending on the Node version — the harness, not the module.) Bytes made = the heap's growth + what
  // every collection during the loop freed (v8.GCProfiler): heapUsed growth alone depended on whether V8 happened to
  // scavenge mid-loop (a bigger module graph grows the young space; then none ran, and the same loop read ~6 MB instead of
  // ~2–3 MB on every tree, release/1.9.2 too). The rate is the slope between a short and a long run, so what a run makes
  // once (its loop starting unoptimised until on-stack replacement, compiled code) cancels.
  const loops = {
    bombAnimFeed: k => { for (let i = 0; i < k; i++) B.bombAnimFeed(r, 'ann', 1 + i); },
    plantPose: k => { for (let i = 0; i < k; i++) SINK[0] = B.plantPose((i % 400) / 100, o); },
    holster: k => { for (let i = 0; i < k; i++) X[0] += B.holster((i % 400) / 100); },
    keyTap: k => { for (let i = 0; i < k; i++) X[0] += B.keyTap((i % 400) / 100); },
    plantGesture: k => { for (let i = 0; i < k; i++) SINK[0] = B.plantGesture((i % 400) / 100, g); },
    defuseGesture: k => { for (let i = 0; i < k; i++) SINK[0] = B.defuseGesture((i % 400) / 100, i & 1, g); },
    bombSelf: k => { for (let i = 0; i < k; i++) { SINK[0] = B.bombSelf(); X[0] += SINK[0].plant; } },
  };
  const made = (run, k) => { gc(); const prof = new v8.GCProfiler(); prof.start(); const h0 = process.memoryUsage().heapUsed; run(k); const h1 = process.memoryUsage().heapUsed;
    let m = h1 - h0; for (const e of prof.stop().statistics) m += e.beforeGC.heapStatistics.usedHeapSize - e.afterGC.heapStatistics.usedHeapSize; return m; };
  const rate = {}, raw = {}; for (const [name, run] of Object.entries(loops)) { for (let w = 0; w < 3; w++) run(2e5); const sl = []; for (let j = 0; j < 3; j++) { const m1 = made(run, 2e5), m2 = made(run, 2e6); sl.push((m2 - m1) / 1.8e6); (raw[name] ??= []).push((m1 / 1024 | 0) + '/' + (m2 / 1024 | 0)); } rate[name] = +sl.sort((a, b) => a - b)[1].toFixed(2); }
  if (process.env.GD_ALLOC_RAW) console.log(JSON.stringify(raw));
  console.log('  allocation, bytes a call: ' + JSON.stringify(rate));
  ok('no objects made per frame: under 1 byte a call for each of the 7 frame calls (the median of 3 slopes between 0.2 M and 2 M calls each, counting what collections freed mid-loop; every call reads 0 today, one 16-byte object a call would be 16 and a module-level let double written each call ~1.3)', Object.values(rate).every(v => v < 1), JSON.stringify(rate)); B.resetBombAnim(); }
else console.log('SKIP allocation check (run with --expose-gc)');

// ── 2. fp-view.js: a synthetic C4 set ──
const THREE = await import('../dist/three.module.js'), F = await import('../dist/fp-view.js');
const CLIPS = { idle: 1, draw: 1.2, plant: 4, inspect: 4 };
const gltf = names => { const sc = new THREE.Group(), b = new THREE.Bone(); b.name = 'hand_R'; sc.add(b); return { scene: sc, animations: names.map(nm => new THREE.AnimationClip(nm, CLIPS[nm], [new THREE.VectorKeyframeTrack('hand_R.position', [0, CLIPS[nm]], [0, 0, 0, 0, 0, 1])])) }; };
const mk = (names, id = 'c4') => F.buildAuthored(gltf(names), null, id, null, null, null);
const step = (s, sec, fps = 60) => { for (let left = sec; left > 1e-9; left -= 1 / fps) { const dt = Math.min(left, 1 / fps); T += dt * 1000; s.update(dt); } };
{ const s = mk(['idle', 'draw', 'plant']); s.hold('c4', { draw: false }); s.update(0);
  ok('plant(0): CS2\'s plant clip from its start, at its own speed', s.plant(0) === true && s.clipNow === 'plant' && s.planting); step(s, 1); ok('…1 s of clip in 1 s', Math.abs(s.clipTime - 1) < .02, s.clipTime);
  s.plant(1500); step(s, .1); ok('plant(1500): started 1.5 s in (a late start never replays the first keys)', s.clipNow === 'plant' && Math.abs(s.clipTime - 1.6) < .02, s.clipTime);
  ok('stopPlant: let go early — back to idle', s.stopPlant() === true && !s.planting); step(s, .3); ok('…idle', s.clipNow === 'idle');
  ok('stopPlant with no plant playing: nothing', s.stopPlant() === false);
  s.plant(0); step(s, 4.3); ok('played out: idle again', s.clipNow === 'idle' && !s.planting); }
{ const s = mk(['idle', 'draw']); s.hold('c4', { draw: false }); s.update(0); ok('a set without the plant clip: plant() → false (weapons.js animates it)', s.plant(0) === false && s.clipNow === 'idle'); }

// ── 3. weapons.js on the fake clock ──
const { createWeapons } = await import('../dist/weapons.js'), W = await import('../dist/weapons-data.js');
let planting = false;
function rig(id, set, own = [id, 'knife', 'ak']) { F.setAuthoredForTest(id, set); const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(74, 1.6, .1, 1000); scene.add(camera);
  const P = createWeapons({ scene, camera, effects: { shoot() {}, shootAt() {} }, arsenal: () => own, report: () => {}, canFire: () => true, targets: () => [], planting: () => planting, move: () => ({ speed: 0, max: 215 * W.HU, onGround: true, landedAgo: 9 }) });
  P.equip(id); const dm = (W.weaponById(id)?.deployMs || 1000) + 50; T += dm; P.update(dm / 1000); return P; }   // (b6: the draw ends on the animation clock — the deploy's time passes through update)
const frames = (P, sec, feed = null) => { for (let left = sec * 1000; left > 1e-6; left -= 1000 / 60) { const dt = Math.min(left, 1000 / 60); T += dt; feed?.(); P.update(dt / 1000); } };
{ const s = mk(['idle', 'draw', 'plant']), P = rig('c4', s); B.resetBombAnim();
  ok('weapons.js holds the CS2 C4 set, idle', s.clipNow === 'idle', s.clipNow);
  const host0 = 50000, off = T - host0 + 300; const r = { phase: 'live', plant: { by: 'me', start: host0 } }, feed = () => B.bombAnimFeed(r, 'me', T - off + 600);   // (the host started 0.3 s before this page saw it)
  planting = true; frames(P, .05, feed); ok('the plant starts on the host\'s clock: the clip is ~0.3 s + this frame in (synced, not from 0)', s.clipNow === 'plant' && s.clipTime > .28 && s.clipTime < .45, s.clipTime);
  frames(P, 1, feed); ok('…and runs at its own speed', s.clipTime > 1.28 && s.clipTime < 1.45, s.clipTime);
  planting = false; frames(P, .3, feed); ok('let go mid-plant (host cancelled): back to idle', s.clipNow === 'idle' && !s.planting, s.clipNow);
  B.resetBombAnim(); planting = true; frames(P, 3.15); ok('no feed: from its own start — 3.15 s in', s.clipNow === 'plant' && Math.abs(s.clipTime - 3.15) < .05, s.clipTime);
  planting = false; frames(P, .05); ok('let go at the end (the plant completing): the case stays down, no snap back to idle', s.clipNow === 'plant', s.clipNow);
  F.setAuthoredForTest('c4', null); }
{ const s = mk(['idle', 'draw']), P = rig('c4', s); planting = true; frames(P, .05); frames(P, 1.0);
  ok('a set without the plant clip: the arms stay on idle and the procedural plant moves the view', s.clipNow === 'idle'); planting = false; frames(P, .5); F.setAuthoredForTest('c4', null); }
{ const s = mk(['idle', 'draw', 'fire']), P = rig('ak', s); B.resetBombAnim(); let shots = 0; const f0 = P.fire;
  const r = { phase: 'planted', planted: { x: 0, z: 0 }, defuse: { by: 'me', start: 1e5, ms: 5000 } }, base = T; const feed = () => B.bombAnimFeed(r, 'me', 1e5 + (T - base));
  frames(P, .4, feed);
  ok('defusing: the weapon stays up and drawn (b14 defuse — the owner\'s list, CS:GO / CS2 before 2025-10-15)', P.bombAct === 'defuse' && P.viewShown === true, P.viewShown);
  const s0 = P.shots; P.press(true); frames(P, .2, feed); P.press(false); frames(P, .05, feed); ok('…no shot while defusing (a click, let go before the defuse ends)', P.shots === s0 && P.bombAct === 'defuse', P.shots + ' ' + s0);
  r.defuse = null; frames(P, .1, feed); ok('…and a click let go during the defuse fires nothing after it (SDK: only a trigger still held)', P.shots === s0 && P.bombAct === null, P.shots + ' ' + s0);
  r.defuse = { by: 'me', start: 1e5 + (T - base), ms: 5000 }; frames(P, .3, feed); const s1 = P.shots; P.press(true); frames(P, .3, feed); const held = P.shots;
  r.defuse = null; frames(P, 1 / 60, feed); ok('…a trigger held through the defuse does not fire on the first frame after it ends (b15: live CS2\'s 150 ms)', held === s1 && P.shots === s1 && s.clipNow !== 'draw', held + ' → ' + P.shots);
  frames(P, .11, feed); ok('…nor 127 ms after', P.shots === s1, P.shots + ''); frames(P, .05, feed); ok('…it fires once DEFUSE_FIRE_DELAY_MS (150 ms) has passed, with no draw replayed (the weapon stays raised)', P.shots === s1 + 1 && s.clipNow !== 'draw' && !P.drawing, P.shots + ' ' + s.clipNow); P.press(false);
  frames(P, .3, feed); r.defuse = { by: 'me', start: 1e5 + (T - base), ms: 5000 }; frames(P, .4, feed); ok('…R reloads while defusing (b14: SDK — the reload has no defuse check)', P.reload() === true && P.bombAct === 'defuse');
  r.defuse = null; frames(P, 3, feed);
  F.setAuthoredForTest('ak', null); B.resetBombAnim(); }

// ── 4. avatar.js: the built-in soldier ──
{ const { createAvatar } = await import('../dist/avatar.js'); const a = createAvatar({}); for (let i = 0; i < 30; i++) a.update(1 / 60, {});
  const t0 = a.parts.torso.rotation.x, arm0 = a.parts.arms.R.rotation.x; for (let i = 0; i < 60; i++) a.update(1 / 60, { act: 'defuse', crouch: true });
  ok('defusing: the soldier leans over the bomb, arms down at it', a.parts.torso.rotation.x > t0 + .3 && a.parts.arms.R.rotation.x !== arm0, a.parts.torso.rotation.x + ' ' + t0);
  for (let i = 0; i < 60; i++) a.update(1 / 60, {}); ok('…and straightens when it ends', Math.abs(a.parts.torso.rotation.x - t0) < .05);
  for (let i = 0; i < 60; i++) a.update(1 / 60, { act: 'plant', crouch: true }); ok('planting: bent to the case too', a.parts.torso.rotation.x > t0 + .2); }

// ── 5. the source hooks ──
{ const w = readFileSync(ROOT + 'dist/weapons.js', 'utf8'); ok('weapons.js reads the host plant / defuse from gd-bomb-anim (no clock of its own)', w.includes("from './gd-bomb-anim.js'") && w.includes('fp?.plant?.(e)') && w.includes('fp?.stopPlant?.()'));
  const ui = readFileSync(ROOT + 'dist/arena-ui.js', 'utf8'); if (ui.includes('bombAnimFeed(')) ok('arena-ui feeds the host round to gd-bomb-anim each frame', true); else console.log('NOTE arena-ui.js does not call bombAnimFeed yet (integrator hook): defuse holster and host-synced plant start are inactive'); }

// ── 6. the user's imported C4 set (this computer only; never shipped) ──
{ const A = path.join(os.homedir(), 'Library/Application Support/Global Defensive/assets'), man = path.join(A, 'manifest.json');
  if (existsSync(man)) { const m = JSON.parse(readFileSync(man, 'utf8')), ev = m.models?.fpSounds?.c4?.plant;
    if (ev) { const keys = ev.ev.filter(e => e[1].some(f => /key_press/.test(f))).map(e => e[0]); ok('the imported C4 plant\'s key presses are CS2\'s seven moments (PLANT_KEYS)', keys.length === B.PLANT_KEYS.length && keys.every((k, i) => Math.abs(k - B.PLANT_KEYS[i]) < .01) && Math.abs(ev.dur - B.PLANT_CLIP_S) < .01, keys.join()); }
    else console.log('SKIP no imported C4 plant events'); }
  else console.log('SKIP no imported assets on this computer'); }
console.log(`gd-bomb-anim: ${n} checks passed`);
