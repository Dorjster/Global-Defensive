// b11 inspect ("improve inspects of all things to exact like cs2 so dynamic"): an inspect in motion, as CS2 plays it.
//  CS2's view-model graphs (animation/graphs/viewmodel/*.vnmgraph, decompiled: gd-plans/b5/inspect/evidence/sm_*.txt)
//  take no movement or look input at all — their parameters are the weapon's action, variations, ammo and ironsight
//  amount — so the walking bob and the mouse-look lag act outside the clip machine: during an inspect exactly as in idle,
//  and walking, jumping, landing or crouching never touch the inspect. What the graphs do decide, checked here:
//   · a gun's inspect out of a shot still on screen: Attack → Actions, the outer 'GLOBAL -> Actions 0.10 s Linear'
//     (viewmodel_gun, _revolver, _cz75, _elites), not the inner idle → inspect 0.30 s InOutQuad;
//   · a grenade's pin out of an inspect: viewmodel_grenade 'GLOBAL -> Attack 0.00 s FORCED' (entry Charge = pull_pin);
//   · the C4's plant out of an inspect: its graph's 'GLOBAL -> Plant 0.20 s Linear'; no inspect while planting.
//   node tests/gd-fp-inspect-dynamic.mjs
import assert from 'node:assert/strict';
let n = 0; const ok = (name, c, d = '') => { n++; assert(c, name + (d !== '' ? ' · ' + String(d).slice(0, 400) : '')); console.log('PASS ' + name + (d !== '' ? ' · ' + String(d).slice(0, 160) : '')); };
let T = 1000; globalThis.performance = { now: () => T, mark() {}, measure() {}, getEntriesByName: () => [] };
globalThis.self ??= globalThis; globalThis.createImageBitmap ??= async () => ({ width: 1, height: 1, close() {} });
globalThis.document ??= { createElementNS: () => ({ addEventListener() {}, removeEventListener() {}, style: {} }), createElement: () => ({ getContext: () => new Proxy({}, { get: () => () => {} }) }), getElementById: () => null };
{ const w = console.warn; console.warn = (...a) => { if (!/PropertyBinding|fetch failed/.test(String(a[0]) + String(a[2] ?? ''))) w(...a); }; const l = console.log; console.log = (...a) => { if (!/^model .* fetch failed/.test(String(a.join(' ')))) l(...a); }; }
const THREE = await import('../dist/three.module.js'), F = await import('../dist/fp-view.js');
const RND = Math.random, Q = []; Math.random = () => Q.length ? Q.shift() : RND(); const pin = (...r) => { Q.length = 0; Q.push(...r); };
const D = { idle: 1, draw: 1, fire: .9, reload: 2.2, inspect: 5.667, inspect2: 8.5, prime: .8, throw: .6, plant: 3.2 };
const gltf = (names, dur = D) => { const sc = new THREE.Group(), b = new THREE.Bone(); b.name = 'hand_R'; sc.add(b); return { scene: sc, animations: names.map(nm => new THREE.AnimationClip(nm, dur[nm], [new THREE.VectorKeyframeTrack('hand_R.position', [0, dur[nm]], [0, 0, 0, 0, 0, 1])])) }; };
const AK = { variants: { inspect: [1], t: { inspect: { loop: [.933, 2.167] }, fire: { block: [[0, .4]] } } } };
const NADE = { variants: { inspect: [2, 1], t: { inspect: { loop: [2.9, 4.7] }, inspect2: { loop: [.633, 1.967] } } } };
const C4 = { variants: { inspect: [1], t: { inspect: { loop: [.5, 3.2] }, plant: { block: [[0, 3]] } } } };
const mk = (id, names, meta) => F.buildAuthored(gltf(names), null, id, null, null, meta);
const step = (s, sec, fps = 60, each = null) => { for (let left = sec; left > 1e-9; left -= 1 / fps) { const w = Math.min(left, 1 / fps); T += w * 1000; s.update(w, s.__speed || 0); each?.(s); } };
const wOf = (s, name) => { let w = 0; for (const a of s.liveActions) if (a.getClip().name === name) w = Math.max(w, a.getEffectiveWeight()); return w; };

// ── fp-view.js: the blends the graphs give ──
// D1: a gun's inspect out of its shot (past the fire clip's block window): 0.10 s Linear — half in at 0.05 s, full at 0.1 s
{ const s = mk('ak', ['idle', 'draw', 'fire', 'inspect'], AK); s.hold('ak', { draw: false }); s.update(0); step(s, .5);
  s.fire(); step(s, .45); const r = s.inspect('F'); step(s, .05); const w1 = wOf(s, 'inspect'); step(s, .055); const w2 = wOf(s, 'inspect');
  ok('D1 AK: F 0.45 s into its shot (block 0–0.4 s over) → the inspect blends in over 0.10 s Linear (gun graph Attack → Actions)', r > 0 && s.clipNow === 'inspect' && Math.abs(w1 - .5) < .06 && w2 > .99, `${w1.toFixed(3)} ${w2.toFixed(3)}`); }
// D2: from idle it stays the inner 0.30 s InOutQuad (half at 0.15 s)
{ const s = mk('ak', ['idle', 'draw', 'fire', 'inspect'], AK); s.hold('ak', { draw: false }); s.update(0); step(s, .5); s.inspect('F'); step(s, .15); const w = wOf(s, 'inspect');
  ok('D2 AK from idle: 0.30 s InOutQuad as before (half way at 0.15 s)', Math.abs(w - .5) < .04, w.toFixed(3)); }
// D3: the shot's block window still refuses (pending), and after the shot is over F is the idle → inspect blend
{ const s = mk('ak', ['idle', 'draw', 'fire', 'inspect'], AK); s.hold('ak', { draw: false }); s.update(0); step(s, .5); s.fire(); step(s, .2); const r = s.inspect('F');
  ok('D3 AK: F inside the shot\'s block (0.2 s) is held as pending, not started', r === 0 && s.inspectPending && s.clipNow === 'fire');
  step(s, .25); ok('D3 …it fires at the window\'s end (0.4 s), with the from-a-shot blend (0.10 s)', s.clipNow === 'inspect' && wOf(s, 'inspect') > .3, wOf(s, 'inspect').toFixed(3)); }
for (const id of ['revolver', 'cz75', 'elite', 'zeus']) { const s = mk(id, ['idle', 'draw', 'fire', 'inspect'], { variants: { inspect: [1], t: { inspect: { loop: [1, 2] }, fire: { block: [[0, .2]] } } } }); s.hold(id, { draw: false }); s.update(0); step(s, .5);
  s.fire(); step(s, .3); s.inspect('F'); step(s, .05); const w = wOf(s, 'inspect');
  ok(`D4 ${id}: from its shot, 0.10 s Linear too (its graph's GLOBAL -> Actions)`, Math.abs(w - .5) < .06, w.toFixed(3)); }
// D12 (review): F in the shot's last 0.1 s (past the Attack state's WPN_ACTION_COMPLETE, the action is idle again): the inner idle → inspect 0.30 s InOutQuad
{ const s = mk('ak', ['idle', 'draw', 'fire', 'inspect'], AK); s.hold('ak', { draw: false }); s.update(0); step(s, .5);
  s.fire(); step(s, .85); s.inspect('F'); step(s, .05); const w1 = wOf(s, 'inspect'); step(s, .1); const w2 = wOf(s, 'inspect');
  ok('D12 AK: F 0.85 s into its 0.9 s shot (WPN_ACTION_COMPLETE passed) → the idle → inspect 0.30 s InOutQuad, not the 0.10 s', s.clipNow === 'inspect' && w1 < .2 && Math.abs(w2 - .5) < .05, `${w1.toFixed(3)} ${w2.toFixed(3)}`); }
// D5: the pin out of an inspect — a 0 s cut (CS2 GLOBAL -> Attack 0.00 FORCED)
{ const s = mk('he', ['idle', 'draw', 'prime', 'throw', 'inspect', 'inspect2'], NADE); s.hold('he', { draw: false }); s.update(0); step(s, .3); pin(.1); s.inspect('F'); step(s, 1);
  s.prime(); step(s, 1 / 60); ok('D5 HE: the pin pulled during its inspect cuts it on the spot (prime at full weight on the next frame, no inspect left)', s.clipNow === 'prime' && wOf(s, 'prime') > .999 && wOf(s, 'inspect') === 0 && !s.blending, wOf(s, 'inspect')); }
// D6: the C4's plant out of an inspect — 0.20 s Linear
{ const s = mk('c4', ['idle', 'draw', 'plant', 'inspect'], C4); s.hold('c4', { draw: false }); s.update(0); step(s, .3); s.inspect('F'); step(s, 1);
  s.plant(0); step(s, .1); const w = wOf(s, 'plant'); ok('D6 C4: the plant out of an inspect blends 0.20 s Linear (half at 0.1 s)', s.clipNow === 'plant' && Math.abs(w - .5) < .06, w.toFixed(3)); }
// D7: the walking bob acts during an inspect exactly as in idle (CS2's graphs take no movement input: the bob is outside them)
{ const amp = insp => { const s = mk('ak', ['idle', 'draw', 'fire', 'inspect'], AK); s.hold('ak', { draw: false }); s.update(0); step(s, .3); if (insp) s.inspect('F'); s.__speed = 15; let lo = 1, hi = -1;
    step(s, 2, 60, q => { lo = Math.min(lo, q.root.position.x); hi = Math.max(hi, q.root.position.x); }); return { a: hi - lo, still: insp ? s.clipNow : '' }; };
  const i = amp(false), j = amp(true); ok('D7 walking: the view model\'s bob swings as far during an inspect as in idle (the inspect plays on)', i.a > .01 && Math.abs(i.a - j.a) < 1e-6 && j.still === 'inspect', `${i.a.toFixed(4)} / ${j.a.toFixed(4)}`); }

// ── weapons.js: an inspect in motion ──
const { createWeapons } = await import('../dist/weapons.js'), W = await import('../dist/weapons-data.js');
function rig(id, set, o = {}) { F.setAuthoredForTest(id, set); const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(74, 1.6, .1, 1000); scene.add(camera);
  const P = createWeapons({ scene, camera, effects: { shoot() {}, shootAt() {} }, arsenal: () => [id, 'knife'], report: () => {}, canFire: () => true, targets: () => [], aim: () => o.aim, move: () => o.mv, moveSpeed: () => o.speed || 0, planting: () => !!o.planting });
  P.equip(id); const dm = (W.weaponById(id).deployMs || 1000) + 50; T += dm; P.update(dm / 1000); return P; }
const frames = (P, sec, each = null) => { for (let left = sec * 1000; left > 1e-6; left -= 1000 / 60) { const dt = Math.min(left, 1000 / 60); T += dt; P.update(dt / 1000); each?.(); } };
const fKey = P => { P.inspectHeld(true); const r = P.inspect('F'); P.inspectHeld(false); return r; };
const ground = { speed: 0, max: 215 * W.HU, onGround: true, landedAgo: 9, vy: 0 };
// D8: walking, a jump, the landing and a crouch: the inspect plays on (nothing in CS2's graphs or GD cuts it)
{ const s = mk('ak', ['idle', 'draw', 'fire', 'inspect'], AK), o = { aim: { pitch: 0, yaw: 0 }, mv: { ...ground }, speed: 0 }, P = rig('ak', s, o); pin(.1); fKey(P); let cut = 0;
  o.speed = 15; o.mv = { ...ground, speed: 215 * W.HU }; frames(P, .6, () => { if (!P.inspecting || s.clipNow !== 'inspect') cut++; });
  o.mv = { ...ground, onGround: false, vy: 300 }; frames(P, .4, () => { if (!P.inspecting || s.clipNow !== 'inspect') cut++; });
  o.mv = { ...ground, landedAgo: 0, landSpeed: 300 }; frames(P, .3, () => { if (!P.inspecting || s.clipNow !== 'inspect') cut++; o.mv.landedAgo += 1 / 60; });
  o.mv = { ...ground, crouched: true }; o.speed = 5; frames(P, .5, () => { if (!P.inspecting || s.clipNow !== 'inspect') cut++; });
  ok('D8 AK inspect while walking, jumping, landing and crouching: never cut (1.8 s of frames)', cut === 0, cut);
// D9: the mouse-look lag during an inspect: the view model trails a turn exactly as in idle
  const turn = () => { const view = s.root.parent; let mx = 0; o.aim = { pitch: 0, yaw: 0 }; frames(P, .3); for (let k = 0; k < 12; k++) { o.aim = { pitch: 0, yaw: o.aim.yaw + .02 }; frames(P, 1 / 60, () => { mx = Math.max(mx, Math.abs(view.rotation.y - .04)); }); } frames(P, .5); return mx; };
  const during = turn(), stillIn = P.inspecting; frames(P, 9); const idle = turn();
  ok('D9 turning during an inspect: the view model trails the turn as far as in idle (the lag acts on top of the clip)', during > .005 && Math.abs(during - idle) < 1e-3 && stillIn, `${during.toFixed(4)} / ${idle.toFixed(4)}`);
  F.setAuthoredForTest('ak', null); }
// D10: a grenade: the pin during an inspect ends it at once (its sounds too) — no inspect left behind in weapons.js
{ const s = mk('he', ['idle', 'draw', 'prime', 'throw', 'inspect', 'inspect2'], NADE), o = { aim: { pitch: 0, yaw: 0 }, mv: { ...ground } }, P = rig('he', s, o); pin(.1); fKey(P); frames(P, 1);
  const was = P.inspecting; P.button(0, true); frames(P, 1 / 60); ok('D10 HE: the pin pulled during the inspect — weapons.js\'s inspect is over that moment, prime on screen', was && !P.inspecting && s.clipNow === 'prime'); P.button(0, false); frames(P, 1); F.setAuthoredForTest('he', null); }
// D11: the C4: no inspect while planting; a plant that starts during an inspect ends it
{ const s = mk('c4', ['idle', 'draw', 'plant', 'inspect'], C4), o = { aim: { pitch: 0, yaw: 0 }, mv: { ...ground }, planting: false }, P = rig('c4', s, o); pin(.1); fKey(P); frames(P, .5);
  const was = P.inspecting; o.planting = true; frames(P, .2); const after = P.inspecting, clip = s.clipNow, r = fKey(P);
  ok('D11 C4: a plant during the inspect ends it (plant on screen), and F while planting is refused', was && !after && clip === 'plant' && r === false && s.clipNow === 'plant', `${was} ${after} ${clip} ${r}`); F.setAuthoredForTest('c4', null); }
console.log(`PASS: gd-fp-inspect-dynamic · ${n} checks (the gun's 0.10 s inspect out of a shot, the 0 s pin, the C4's 0.2 s plant and no F while planting, bob and look lag acting through an inspect, movement never cutting it)`);
