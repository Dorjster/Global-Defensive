// b11 feel (lane fp): CS2's sub-tick input, where CS:GO used whole ticks / frames.
//  S1 · arena-move.js pressKeys: each 1/128 s tick moves with the WASD / walk / crouch keys held at its own moment, not
//       the frame's, so a key pressed late in a 30 fps frame no longer moves the ticks before it. Without input.sub
//       (the host, the other tests, noclip) nothing changes.
//  S2 · weapons.js clickAt: a click fires at its event's moment (e.timeStamp), not when a busy frame let the handler run.
//   node tests/gd-feel-subtick.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
let n = 0; const ok = (name, c, d = '') => { n++; assert(c, name + (d !== '' ? ' · ' + String(d).slice(0, 300) : '')); console.log('PASS ' + name + (d !== '' ? ' · ' + String(d).slice(0, 160) : '')); };
let T = 1000; globalThis.performance = { now: () => T, mark() {}, measure() {}, getEntriesByName: () => [] };
const M = await import('../dist/arena-move.js');
const { createMoveState, createMoveClock, moveTicks, moveStep, moveFor, pressKeys, MOVE_KEYS, TICK, HU } = M;
const src = f => readFileSync(new URL('../dist/' + f, import.meta.url), 'utf8');

const FWD = [0, -1], RGT = [1, 0];
const input = (mask, sub = true) => ({ wish: [0, 0], look: [0, -1], walk: false, duck: false, jump: false, noJump: false, weapon: 'knife', scoped: false, firing: false, pitch: 0, sub, fwd: FWD.slice(), rgt: RGT.slice(), mask });
const frameWish = (I, m) => { I.wish[0] = FWD[0] * ((m & 1 ? 1 : 0) - (m & 4 ? 1 : 0)) + RGT[0] * ((m & 8 ? 1 : 0) - (m & 2 ? 1 : 0)); I.wish[1] = FWD[1] * ((m & 1 ? 1 : 0) - (m & 4 ? 1 : 0)) + RGT[1] * ((m & 8 ? 1 : 0) - (m & 2 ? 1 : 0)); I.walk = !!(m & 16); I.duck = !!(m & 32); };
const same = (a, b) => ['x', 'y', 'z', 'vx', 'vy', 'vz', 'duck'].every(k => Math.abs((a[k] || 0) - (b[k] || 0)) < 1e-12);
// A manual reference: `ticks` ticks with the masks given per tick (moveStep, the same rules).
const ref = masks => { const s = createMoveState(0); s.x = 0; s.z = 0; for (const m of masks) { const I = input(m, false); frameWish(I, m); moveStep(s, I, null, TICK); } return s; };

ok('MOVE_KEYS: w 1 · a 2 · s 4 · d 8 · walk 16 · duck 32', MOVE_KEYS.w === 1 && MOVE_KEYS.a === 2 && MOVE_KEYS.s === 4 && MOVE_KEYS.d === 8 && MOVE_KEYS.walk === 16 && MOVE_KEYS.duck === 32);

// F1: without input.sub, moveTicks is the frame's input for every tick (unchanged: moveFor's path)
{ const a = createMoveState(0), b = createMoveState(0); a.x = b.x = 0; a.z = b.z = 0; const clk = createMoveClock(); const I = input(1, false); frameWish(I, 1); const J = input(1, false); frameWish(J, 1);
  pressKeys(clk, 0.001, 0);   // (a stale change: ignored and dropped without input.sub)
  for (let f = 0; f < 30; f++) { moveTicks(a, clk, I, null, 4 * TICK, 10 + f * 4 * TICK); moveFor(b, J, null, 4 * TICK); }
  ok('F1 no input.sub: moveTicks moves exactly as moveFor (the frame\'s keys every tick) and drops queued changes', same(a, b) && clk.kn === 0, `${a.z.toFixed(6)} ${b.z.toFixed(6)}`); }

// F2: W pressed in the third tick of a 4-tick frame (30 fps): ticks 1–2 stand, 3–4 run
{ const s = createMoveState(0); s.x = 0; s.z = 0; const clk = createMoveClock(); const now = 100, I = input(1);
  // tick moments: now − 3·TICK, now − 2·TICK, now − TICK, now (left 0). A press between ticks 2 and 3:
  pressKeys(clk, now - 1.5 * TICK, 1); frameWish(I, 1); moveTicks(s, clk, I, null, 4 * TICK, now);
  const r = ref([0, 0, 1, 1]), old = ref([1, 1, 1, 1]);
  ok('F2 W pressed between ticks 2 and 3 of a 30 fps frame: the first two ticks stand still, the last two run (CS2 sub-tick)', same(s, r) && !same(s, old), `${s.z.toFixed(6)} (frame keys: ${old.z.toFixed(6)})`);
  ok('F2 …the frame\'s own wish / walk / duck are put back after the ticks', I.wish[0] === 0 && I.wish[1] === -1 && I.walk === false && I.duck === false); }

// F3: a counter-strafe — D held, released and A pressed late in a frame
{ const s = createMoveState(0); s.x = 0; s.z = 0; const clk = createMoveClock(); let now = 50; const I = input(8);
  for (let f = 0; f < 20; f++) { now += 4 * TICK; frameWish(I, 8); moveTicks(s, clk, I, null, 4 * TICK, now); }
  const pre = { ...s }; now += 4 * TICK; pressKeys(clk, now - 1.2 * TICK, 0); pressKeys(clk, now - .8 * TICK, 2); I.mask = 2; frameWish(I, 2); moveTicks(s, clk, I, null, 4 * TICK, now);
  const r = (() => { const q = { ...pre }; for (const m of [8, 8, 0, 2]) { const J = input(m, false); frameWish(J, m); moveStep(q, J, null, TICK); } return q; })();
  ok('F3 counter-strafe late in a frame: D let go before tick 3 and A pressed before tick 4 — D still pushes ticks 1–2, nothing tick 3, A tick 4', same(s, r), `vx ${s.vx.toFixed(4)} ref ${r.vx.toFixed(4)}`); }

// F4: crouch at its moment (the duck amount follows the ticks after the press only)
{ const s = createMoveState(0); s.x = 0; s.z = 0; const clk = createMoveClock(); const now = 10, I = input(32);
  pressKeys(clk, now - 2.5 * TICK, 32); frameWish(I, 32); moveTicks(s, clk, I, null, 4 * TICK, now);
  const r = ref([0, 32, 32, 32]);
  ok('F4 crouch pressed before tick 2 of 4: the duck runs for the ticks at or after its moment', same(s, r), `${s.duck.toFixed(4)} ref ${r.duck.toFixed(4)}`); }

// F5: a change after the frame's last tick waits for the next frame
{ const s = createMoveState(0); s.x = 0; s.z = 0; const clk = createMoveClock(); const now = 10, I = input(1);
  pressKeys(clk, now + .3 * TICK, 1); frameWish(I, 1); moveTicks(s, clk, I, null, 2 * TICK, now);
  ok('F5 a press after the last tick\'s moment waits (kept for the next frame, not applied early)', s.vz === 0 && clk.kn === 1); moveTicks(s, clk, I, null, TICK, now + TICK);
  ok('F5 …and moves from the next tick', s.vz < 0 && clk.kn === 0); }

// F6: no pending change → the frame's keys (keys.clear on a menu or blur sends no event)
{ const s = createMoveState(0); s.x = 0; s.z = 0; const clk = createMoveClock(); const I = input(1); clk.kb = 1; I.mask = 0; frameWish(I, 0);
  moveTicks(s, clk, I, null, 4 * TICK, 5);
  ok('F6 nothing queued: the frame\'s own mask (a cleared key set) wins over the last event', s.vz === 0 && clk.kb === 0); }

// F7: the queue never grows without bound
{ const clk = createMoveClock(); for (let i = 0; i < 100; i++) pressKeys(clk, i * .001, i & 15);
  ok('F7 at most 32 changes wait; older ones fold into the starting mask', clk.kn === 32 && clk.kb === (67 & 15)); }

// F8: same keys, same path at 30 / 60 / 144 fps when presses fall on tick moments (determinism kept)
{ const run = (fps, sub = true) => { const s = createMoveState(0); s.x = 0; s.z = 0; const clk = createMoveClock(); const I = input(0, sub); let t = 0; const evs = [[.1, 1], [.4, 9], [.55, 8], [.62, 2], [.7, 0]]; let e = 0, held = 0;
    while (t < 1) { const dt = 1 / fps; t += dt; while (e < evs.length && evs[e][0] <= t) { pressKeys(clk, evs[e][0], evs[e][1]); held = evs[e][1]; e++; } I.mask = held; frameWish(I, held); moveTicks(s, clk, I, null, dt, t); }
    return s; };
  const a = run(30), b = run(60), c = run(144); const d = Math.max(Math.abs(a.x - c.x), Math.abs(a.z - c.z), Math.abs(b.x - c.x), Math.abs(b.z - c.z));
  ok('F8 the same key moments give the same path at 30, 60 and 144 fps (sub-tick: keys no longer snap to frames)', d < 1e-6, `max diff ${d.toExponential(2)} units`);
  const o30 = run(30, false), o144 = run(144, false), od = Math.max(Math.abs(o30.x - o144.x), Math.abs(o30.z - o144.z));
  ok('F8 …where the frame\'s keys for every tick (CS:GO-like, GD before b11) drift apart with the frame rate', od > 1e-3, `30 vs 144 fps: ${od.toFixed(4)} units (${(od / HU).toFixed(2)} HU)`); }

// F9: lab.js feeds it — the keys' moments, the frame's mask, sub off when frozen / auto-walking
{ const L = src('lab.js');
  ok('F9 lab.js: keydown / keyup give pressKeys(amClk, evSec(e), mask) after the key handlers', /for\(const ev of \['keydown','keyup'\]\)addEventListener\(ev,e=>\{if\(e\.repeat\|\|!inArena\(\)\)return;pressKeys\(amClk,evSec\(e\),amKeyMask\(\)\)\}\)/.test(L));
  ok('F9 lab.js: I.sub off while frozen or auto-walking; fwd / rgt from the frame\'s look; the frame\'s mask', /I\.sub=!frozen&&!autoWalk;I\.fwd\[0\]=forward\.x;I\.fwd\[1\]=forward\.z;I\.rgt\[0\]=right\.x;I\.rgt\[1\]=right\.z;I\.mask=/.test(L)); }

// ── S2: the click's moment ──
const THREE = await import('../dist/three.module.js');
const { createWeapons } = await import('../dist/weapons.js');
const W = await import('../dist/weapons-data.js');
function rig(id) { const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(74, 1.6, .1, 1000); camera.position.set(0, 9.7, 0); scene.add(camera); const reports = [];
  const P = createWeapons({ scene, camera, effects: { shoot() {}, shootAt() {} }, arsenal: () => [id], report: a => reports.push(a), canFire: () => true, onShot() {}, targets: () => [{ id: 'b', feet: new THREE.Vector3(0, 0, -3), crouched: false, seen: 1 }], aim: () => ({ pitch: 0, yaw: 0 }), move: () => ({ speed: 0, max: 240 * HU, onGround: true, landedAgo: 9, ducked: false }) });
  P.equip(id); T += (W.weaponById(id).deployMs || 1000) + 50; P.update(.016); return { P, reports }; }
{ T = 5e6; const { P, reports } = rig('pistol'); P.update(.016); const frameAt = T; T += 33; P.button(0, true, frameAt + 5); P.button(0, false, T);
  ok('S2 a click 28 ms before its handler ran (a 30 fps frame) fires at the click\'s moment', reports.length === 1 && Math.abs(reports[0].ft - Math.round(frameAt + 5)) <= 1, `${reports[0]?.ft - frameAt}`);
  T += 200; P.update(.2); T += 10; const t2 = T; P.button(0, true, t2 - 3); P.button(0, false, t2);
  ok('S2 …the next click\'s cadence counts from that moment (the shot stamped at the click, 3 ms before its handler)', reports.length === 2 && reports[1].ft - reports[0].ft === Math.round(t2 - 3) - Math.round(frameAt + 5), JSON.stringify(reports.map(r => r.ft - frameAt))); }
{ T = 6e6; const { P, reports } = rig('pistol'); P.update(.016); const t = T; T += 10; P.button(0, true, t + 50); P.button(0, false, T);
  ok('S2 a moment in the future is not trusted (fires now)', reports.length === 1 && reports[0].ft === Math.round(T)); }
{ T = 7e6; const { P, reports } = rig('pistol'); P.update(.016); T += 400; P.button(0, true, T - 300); P.button(0, false, T);
  ok('S2 a moment over 100 ms old is not trusted (fires now)', reports.length === 1 && reports[0].ft === Math.round(T)); }
{ T = 8e6; const { P, reports } = rig('pistol'); const t0 = T; T += 20; P.update(.02); T += 5; P.button(0, true, t0); P.button(0, false, T);
  ok('S2 never before the aim state\'s last update (A.t): the shot is at that update at the earliest', reports.length === 1 && reports[0].ft === Math.round(t0 + 20), `${reports[0]?.ft - t0}`); }
{ T = 9e6; const { P, reports } = rig('pistol'); P.update(.016); T += 16; P.button(0, true); P.button(0, false);
  ok('S2 no moment given (old callers): fires now, as before', reports.length === 1 && reports[0].ft === Math.round(T)); }
ok('S2 lab.js passes the click\'s timeStamp on the arena\'s pointerdown', /if\(pistol\.equipped\)pistol\.button\(e\.button,true,e\.timeStamp\)/.test(src('lab.js')) && /pistol\.press\(true,e\.timeStamp\)/.test(src('lab.js')));

// ── Review (b11 feel): stale keys across a frozen stretch, menus, blur / pointer-lock loss ──
// R1: W held at the end of a round, freeze time (sub off) with W let go, then D pressed in the first free frame: the
//     ticks before D must stand still — not run on the W the clock last saw before the freeze.
{ const s = createMoveState(0); s.x = 0; s.z = 0; const clk = createMoveClock(); let now = 20; const I = input(1);
  for (let f = 0; f < 10; f++) { now += 4 * TICK; I.mask = 1; frameWish(I, 1); moveTicks(s, clk, I, null, 4 * TICK, now); }
  for (let f = 0; f < 200; f++) { now += 4 * TICK; I.sub = false; I.mask = 0; I.wish[0] = I.wish[1] = 0; moveTicks(s, clk, I, null, 4 * TICK, now); }   // (frozen: lab zeroes the wish)
  ok('R1 freeze time stops the body (setup)', Math.hypot(s.vx, s.vz) < 1e-9);
  now += 4 * TICK; I.sub = true; pressKeys(clk, now - .5 * TICK, 8); I.mask = 8; frameWish(I, 8); const x0 = s.x, z0 = s.z; moveTicks(s, clk, I, null, 4 * TICK, now);
  ok('R1 first free frame after freeze: ticks before the D press stand still (no stale W from before the freeze)', Math.abs(s.z - z0) < 1e-12 && s.x > x0, `dz ${(s.z - z0).toExponential(2)} dx ${(s.x - x0).toFixed(5)}`); }
{ const L = src('lab.js');
  ok('R2 lab.js: a key that opens a menu / the chat (or while inactive) gives mask 0 at its moment', /function amKeyMask\(\)\{if\(!active\|\|panelOpen\(\)\)return 0;/.test(L));
  ok('R2 lab.js: a new body (respawn, round start) drops queued key changes', /amClk\.nq=0;amClk\.kn=0;/.test(L));
  ok('R2 lab.js: blur and pointer-lock loss give mask 0 to the sub-tick queue (keys.clear sends no key event)', (L.match(/keys\.clear\(\);crouched=false;velocity\.set\(0,0,0\);(dragging=false;)?pressKeys\(amClk,performance\.now\(\)\/1000,0\)/g) || []).length === 2); }

// b11 integrate: tick moments on one steady grid. `now` is read some ms into each frame (0–8 ms late) while dt is the frame
// clock's: the history's tick moments stay TICK apart (within the slew), a key pressed between frames still counts on the
// first tick at or after it, and a stall restarts the grid at `now`.
{ const s = createMoveState(0); s.x = 0; s.z = 0; const clk = createMoveClock(); const I = input(0); let fr = 20, worst = 0, prev = NaN, late = 0; const jit = f => ((f * 7919) % 9) / 1000;   /* (`now` read 0–8 ms into the frame) */
  for (let f = 0; f < 120; f++) { fr += 1 / 60; if (f === 60) pressKeys(clk, fr + jit(f) - .003, 1); frameWish(I, clk.kb ?? 0); moveTicks(s, clk, I, null, 1 / 60, fr + jit(f));
    const H = clk.hist, cnt = Math.min(clk.hn, 32), at = []; for (let i = cnt - 1; i >= 0; i--) at.push(H[((clk.hn - 1 - i) % 32) * 25]);
    for (const a of at) { if (!(a <= prev + 1e-12)) { if (prev === prev) worst = Math.max(worst, Math.abs(a - prev - TICK)); prev = a; } } }
  ok('G1 jittered frame moments (0–8 ms): consecutive tick moments stay one TICK apart (within 1 ms, the slew of a tenth of an 8 ms swing)', worst < .001, (worst * 1000).toFixed(3) + ' ms');
  const before = clk.ta; moveTicks(s, clk, I, null, 0.5, fr + 0.5); ok('G2 a stall (0.5 s): the grid starts again at now − left (not half a second behind)', Math.abs(clk.ta - (fr + 0.5 - clk.acc)) < 1e-9 && clk.ta > before + .4, (clk.ta - before).toFixed(3)); }

console.log(`\ngd-feel-subtick: ${n} checks passed`);
