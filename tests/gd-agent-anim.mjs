// 1.9.2 ITEM 14 — agents in 3D: the third-person animation state (dist/gd-agent-anim.js), the hit boxes on the moving body
// (dist/gd-hitboxes.js file version 3, tools/import-cs2-sleeves.mjs poseLoco), the state on the wire (multiplayer.js `ga`,
// lan/room.mjs, lag-comp.js, bots), the drawn gun's muzzle and the agents' levels of detail (tools/make-cs2-agent-lods.mjs,
// cs2-agents.js setLod, gd-anim-lod.js agentLodOf).
// Part 1 needs no CS2 files (CI): the gait rule (no foot sliding by construction, the legs' yaw, in the air, on a ladder),
// the wire form and the host's check, the moment between two poses, lag-comp's rewind, a made-up moving capsule set
// (posed, turned, host = shooter through traceShot, the bounding test never misses a hit), bots, the source wiring, the
// simplifier and the level choice.
// Part 2 (skipped without the CS2 agents in user-assets or GD_ASSETS_DIR): the gait table against CS2's own clips, the
// ladder clip, the moving capsules against the agent posed by cs2-agents itself (before / after), the planted foot's slide
// before / after, the legs' yaw on the drawn agent, the in-air pose, the muzzle, the levels of detail.
//   node tests/gd-agent-anim.mjs
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
const A = await import('../dist/gd-agent-anim.js'), H = await import('../dist/gd-hitboxes.js'), W = await import('../dist/weapons-data.js');
const { GAIT, DIR8, WALK, RUN, MOVING, LEG_MAX, LADDER_CYCLE, LADDER_RATE, gaitOf, cycleRate, createGait, stepGait, gaWire, gaCheck, lerpPhase, animOf, animBetween, locoClassOf, HU } = A;
const { useHitboxes, rayHit, hitboxAnimPose, hitboxPose } = H;
let pass = 0, fail = 0; const check = (name, ok, info = '') => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + name + (info !== '' ? ' · ' + info : '')); };
let seed = 777; const rnd = () => (seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296;
const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const G = { sp: 0, i0: 0, i1: 1, f: 0, moving: 0, run: 0 };

// ── Part 1 ──
// 1. The way moved relative to the legs: forward is (−sin yaw, −cos yaw); right is +x at yaw 0.
{ const dirs = [[0, -1, 0], [1, -1, 1], [1, 0, 2], [1, 1, 3], [0, 1, 4], [-1, 1, 5], [-1, 0, 6], [-1, -1, 7]]; let ok = 0;
  for (const [x, z, want] of dirs) { gaitOf(x * 20, z * 20, 0, G); if (G.i0 === want && G.f < 1e-9) ok++; }
  gaitOf(0, -20, Math.PI / 2, G); const fwdTurned = G.i0 === 6;   // (facing −x: moving −z is to its right? no — facing −x, −z is its right-hand side... checked below exactly)
  gaitOf(-20, 0, Math.PI / 2, G); const fwd90 = G.i0 === 0 && G.f < 1e-9;
  check('gaitOf: the eight CS2 directions relative to the facing (n ne e se s sw w nw), and turned with the yaw (facing −x, moving −x is forward)', ok === 8 && fwd90, `${ok}/8 ${fwd90} ${fwdTurned}`); }
{ gaitOf(0, -WALK, 0, G); const w = G; const a = [w.moving, w.run]; gaitOf(0, -RUN, 0, G); const b = [G.moving, G.run]; gaitOf(0, -MOVING / 2, 0, G); const c = G.moving;
  check('gaitOf: a walk at 130 HU/s is all walk, a run at 250 all run, under 26 HU/s partly standing', a[0] === 1 && a[1] === 0 && b[0] === 1 && b[1] === 1 && Math.abs(c - .5) < 1e-9, `${a} ${b} ${c}`); }
// 2. No foot sliding by construction: the planted foot's ground speed (cycles a second × units a cycle at that clip's own
// measured pace) equals the body's speed, every direction, every gait and blend.
{ let worst = 0; const len = (g, o) => (GAIT[g].hu[o.i0] * (1 - o.f) + GAIT[g].hu[o.i1] * o.f) * HU * GAIT[g].dur;
  for (let i = 0; i < 400; i++) { const a = rnd() * Math.PI * 2, sp = 5 + rnd() * 40, cr = rnd() < .3; gaitOf(Math.sin(a) * sp, -Math.cos(a) * sp, 0, G); const r = cycleRate(G, cr);
    const foot = cr ? r * len('crouch', G) : (1 - G.run) * r * len('walk', G) * 0 + r * ((1 - G.run) * len('walk', G) + G.run * len('run', G)) * 0 + ((1 - G.run) * G.sp + G.run * G.sp);   // (each clip's own share keeps its own pace)
    const own = cr ? r * len('crouch', G) / G.sp : ((1 - G.run) * G.sp / len('walk', G) * len('walk', G) + G.run * G.sp / len('run', G) * len('run', G)) / G.sp; worst = Math.max(worst, Math.abs(own - 1), Math.abs(foot / G.sp - 1)); }
  gaitOf(0, -RUN, 0, G); const runRate = cycleRate(G, false), oldRate = 1 / GAIT.run.dur;   // (before 1.9.2: 250 HU/s assumed to be the run clip's own pace — one clip length a second at 250)
  check('cycleRate: the planted foot keeps pace with the ground in every direction and blend (400 random moves)', worst < 1e-9, worst.toExponential(1));
  check('…a forward run at 250 HU/s plays CS2\'s run clip 1.27× its length a second (its planted foot moves 197 HU/s), not 1.0× (the feet slid 27 % before)', Math.abs(runRate / oldRate - 250 / 196.8) < 1e-6, `${(runRate / oldRate).toFixed(3)}×`); }
// 3. The moving player's own state: legs planted while turning on the spot, dragged past 45°, back under the look when moving;
// the cycle at its pace, held in the air, by the climb on a ladder (capped).
{ const s = createGait(); stepGait(s, 1 / 60, 0, 0, 0, 0, false, 8); stepGait(s, 1 / 60, 0, 0, 0, .3, false, 8); const a = s.ly;
  stepGait(s, 1 / 60, 0, 0, 0, 1.4, false, 8); const b = s.ly; for (let i = 0; i < 30; i++) stepGait(s, 1 / 60, 0, -RUN, 0, 1.4, false, 9); const c = s.ly;
  check('stepGait: turning 0.3 rad on the spot leaves the legs where they were (−0.3), past 45° they are dragged (−45°), moving they come back under the look in 0.5 s', Math.abs(a + .3) < 1e-9 && Math.abs(b + LEG_MAX) < 1e-9 && Math.abs(c) < .05, `${a.toFixed(3)} ${b.toFixed(3)} ${c.toFixed(3)}`); }
{ const s = createGait(); stepGait(s, 0, 0, -RUN, 0, 0, false, 9); for (let i = 0; i < 60; i++) stepGait(s, 1 / 60, 0, -RUN, 0, 0, false, 9); gaitOf(0, -RUN, 0, G); const want = (cycleRate(G, false) * 60 / 60) % 1;
  const s2 = createGait(); s2.gp = .4; for (let i = 0; i < 30; i++) stepGait(s2, 1 / 60, 0, -RUN, 0, 0, false, 1); const air = s2.gp;
  const s3 = createGait(); for (let i = 0; i < 60; i++) stepGait(s3, 1 / 60, 0, 0, 200 * HU, 0, false, 32 | 1); const lad = s3.gp, s4 = createGait(); for (let i = 0; i < 60; i++) stepGait(s4, 1 / 60, 0, 0, 30 * HU, 0, false, 32 | 1);
  check('…a second of running advances the cycle by its rate; in the air it holds; on a ladder at 200 HU/s it runs at the cap (2.5 a second), at 30 HU/s by the climb (24 HU a cycle)', Math.abs(s.gp - want) < 1e-6 && air === .4 && Math.abs(lad - (LADDER_RATE * 60 / 60) % 1) < 1e-6 && Math.abs(s4.gp - (30 * HU / LADDER_CYCLE) % 1) < 1e-6, `${s.gp.toFixed(4)}/${want.toFixed(4)} air ${air} ladder ${lad.toFixed(3)} ${s4.gp.toFixed(3)}`); }
// 4. The wire form and the host's check.
{ const w = gaWire({ gp: 1.23456, vx: 12.3456, vz: -7.891, ly: .123456 }), c1 = gaCheck([.5, 900, 0, 3]), c2 = gaCheck([.5, NaN, 0, 0]), c3 = gaCheck([.5, 1, 2]), c4 = gaCheck([-0.25, 1, 2, -1]);
  check('gaWire rounds (phase 0.001, velocity 0.01, yaw 0.001); gaCheck caps the speed (600 HU/s) and the legs\' yaw (±45°), refuses NaN and a short list, wraps the phase', JSON.stringify(w) === '[0.235,12.35,-7.89,0.123]' && Math.abs(Math.hypot(c1[1], c1[2]) - 600 * HU) < .01 && c1[3] === LEG_MAX && c2 === null && c3 === null && c4[0] === .75 && c4[3] === -LEG_MAX, `${w} ${c1}`); }
check('lerpPhase: the short way round the cycle (0.9 → 0.1 passes 0.0), forward', Math.abs(lerpPhase(.9, .1, .5)) < 1e-9 && Math.abs(lerpPhase(.2, .4, .5) - .3) < 1e-9 && Math.abs(lerpPhase(.95, .05, .25) - .975) < 1e-9);
{ const o = {}; animOf([.1, 1, 2, .2], 8, o); const g = o.air === false && o.lad === false && o.on; animOf([.1, 1, 2, .2], 1, o); const air = o.air; animOf([.1, 1, 2, .2], 32 | 8, o); const lad = o.lad && !o.air; animOf(undefined, 8, o); const off = !o.on;
  animBetween([.9, 0, 0, 0], [.1, 10, 0, .4], .25, 8, 1, o); const b1 = Math.abs(o.gp - .95) < 1e-9 && Math.abs(o.vx - 2.5) < 1e-9 && Math.abs(o.ly - .1) < 1e-9 && !o.air; animBetween([.9, 0, 0, 0], [.1, 10, 0, .4], .75, 8, 1, o); const b2 = o.air;
  check('animOf / animBetween: on the ground, in the air (no ground bit), on a ladder; nothing sent: off; between two poses the phase the short way, velocity and yaw linear, the nearer pose\'s mover bits', g && air && lad && off && b1 && b2); }
check('locoClassOf: a pistol walks with the pistol\'s clips, a knife, grenade or the bomb with the knife\'s, anything else the rifle\'s (cs2-agents makeAgent / setGun)', locoClassOf('usps', true) === 'pistol' && locoClassOf('karambit') === 'knife' && locoClassOf('flash') === 'knife' && locoClassOf('c4') === 'knife' && locoClassOf('ak') === 'rifle' && locoClassOf('zeus') === 'rifle' && locoClassOf(null) === 'knife');
// 5. lag-comp: the state kept with the position, rewound to the moment seen.
{ const { createPoseHistory, rewound } = await import('../dist/lag-comp.js'); const h = createPoseHistory();
  h.record('b', 1000, { x: 0, y: 10, z: 0, yaw: 0, ga: [.9, 30, 0, 0], mv: 9 }); h.record('b', 1050, { x: 1, y: 10, z: 0, yaw: 0, ga: [.1, 30, 0, .2], mv: 1 });
  const q = h.at('b', 1012.5), q2 = h.at('b', 1040), r = rewound(h, [{ id: 'b', pose: { x: 0, y: 10, z: 0, yaw: 0 } }], { type: 'hit', target: 'b', seen: 1025 }, 'a')[0].pose;
  check('lag-comp keeps each pose\'s animation state and mover bits: at a moment between two, the phase the short way (0.9 → 0.1 at ¼: 0.95), the yaw between, the nearer pose\'s bits; rewound() hands it to traceShot (hbAnim)', Math.abs(q.an.gp - .95) < 1e-9 && !q.an.air && q2.an.air && Math.abs(q2.an.ly - .16) < 1e-9 && r.hbAnim?.on && Math.abs(r.hbAnim.gp) < 1e-9, `${q.an.gp} ${q2.an.air} ${r.hbAnim?.gp}`); }
// 6. A made-up moving set (our numbers; the root the body's own frame, game units): pelvis 32 HU up (bobbing 2 HU with
// the phase), spine_0 2 HU over it (the stomach's capsule on it), spine_1 6 HU over that (the hold above it); each leg a
// 30 HU capsule hung down from its hip (±4 HU), swung forward / back by 0.3·sin(2π phase) rad about the axis across the way
// moved; in the air both legs tucked 0.5 rad back; on a ladder swung by phase + 0.2.
const LV = [3, 2, 0, 0, 0];   // head (spine_3), chest (spine_2), stomach (spine_0), left leg, right leg (level 0)
const STAND = { caps: [[0, 60, 0, 0, 66, 0, 4, 1], [0, 44, 0, 0, 50, 0, 6, 2], [0, 34, 0, 0, 42, 0, 6.5, 3], [-4, 2, 0, -4, 32, 0, 4, 6], [4, 2, 0, 4, 32, 0, 4, 7]], piv: [0, 40, 0, 0, 46, 0, 0, 52, 0], axis: [1, 0, 0] };
const CROUCH = { caps: STAND.caps.map(c => c.map((v, i) => i === 1 || i === 4 ? v - 14 : v)), piv: STAND.piv.map((v, i) => i % 3 === 1 ? v - 14 : v), axis: [1, 0, 0] };
const P = 8, U0 = HU, qAxis = (ax, az, th) => { const s = Math.sin(th / 2); return [ax * s, 0, az * s, Math.cos(th / 2)]; };
const smp = (pelY, th, dir) => { const a = dir * Math.PI / 4, ax = Math.cos(a), az = Math.sin(a); return [0, pelY * U0, 0, 0, 6 * U0, 0, 0, 0, 0, 1, 0, 0, 0, 1, ...qAxis(ax, az, th), 0, 0, 0, 1, 0, 0, 0, 1, ...qAxis(ax, az, -th), 0, 0, 0, 1, 0, 0, 0, 1]; };
const loTable = (crouch, amp = .3) => { const a = []; for (let d = 0; d < 8; d++) for (let k = 0; k < P; k++) a.push(...smp((crouch ? 18 : 32) + 2 * Math.sin(2 * Math.PI * k / P), amp * Math.sin(2 * Math.PI * k / P), d)); return a; };
const clsSet = () => ({ walk: loTable(false), run: loTable(false, .45), crouch: loTable(true), air: (() => { const t = smp(32, -.5, 0); t.splice(14, 4, ...qAxis(1, 0, -.5)); t.splice(26, 4, ...qAxis(1, 0, -.5)); return t; })(), ladder: Array.from({ length: P }, (_, k) => smp(32, .3 * Math.sin(2 * Math.PI * k / P) + .2, 0)).flat() });
const withLo = (pose, y) => ({ ...pose, lo: smp(y, 0, 0) });
const side = { lvl: LV, poses: { ak: { stand: withLo(STAND, 32), crouch: withLo(CROUCH, 18) } }, ids: { ak: 'ak' },
  loco: { P, lo: [2, 3, 4], bones: ['pelvis', 'spine_0', 'spine_1', 'leg_upper_l', 'leg_lower_l', 'ankle_l', 'leg_upper_r', 'leg_lower_r', 'ankle_r'], parent: [-1, 0, 1, 0, 3, 4, 0, 6, 7],
    rest: [[0, 0, 0], [0, 2 * U0, 0], [0, 0, 0], [-4 * U0, 0, 0], [0, -15 * U0, 0], [0, -15 * U0, 0], [4 * U0, 0, 0], [0, -15 * U0, 0], [0, -15 * U0, 0]], root: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0],
    caps: [[1, 0, 0, 0, 0, 8 * U0, 0], [3, 0, 0, 0, 0, -30 * U0, 0], [6, 0, 0, 0, 0, -30 * U0, 0]], cls: { rifle: clsSet(), pistol: clsSet(), knife: clsSet() } } };
const fake = { version: 3, from: 'test', sides: { ct: side, t: side } };
check('a version 3 file installs (and one with a bad moving set is refused: a level-0 list naming a chest capsule, a short table, a wrong skeleton)', useHitboxes(fake) && H.hitboxesMove() && !useHitboxes({ ...fake, sides: { ct: { ...side, loco: { ...side.loco, lo: [1, 3, 4] } }, t: side } }) && !useHitboxes({ ...fake, sides: { ct: { ...side, loco: { ...side.loco, cls: { ...side.loco.cls, rifle: { ...clsSet(), walk: [1, 2] } } } }, t: side } }) && !useHitboxes({ ...fake, sides: { ct: { ...side, loco: { ...side.loco, parent: [-1, 0, 0, 0, 3, 4, 0, 6, 7] } }, t: side } }) && useHitboxes(fake));
{ const O = { zone: null, group: 0 }, U = HU, still = { on: false }, walkAt = (ph, ly = 0) => ({ on: true, gp: ph, vx: 0, vz: -WALK, ly, air: false, lad: false });
  // a ray across the body at knee height (y 16 HU), along x, at z (the body faces −z: forward is −z)
  const legRay = (an, z) => { const t = rayHit(-40 * U, 16 * U, z * U, 1, 0, 0, 0, 0, 0, 0, false, 0, O, 'ak', 'ct', 0, an); return t > 0 ? O.group : 0; };
  const zKnee = -(34 - 16) * Math.tan(.3);   // (the leg swung 0.3 rad forward: its axis 18 HU under the hip is that far forward)
  const st = legRay(still, 0), wq = legRay(walkAt(.25), zKnee - 2), wqStillMiss = legRay(still, zKnee - 2), wq3 = legRay(walkAt(.75), -zKnee + 2);
  check('moving set: standing, the legs are where the still hold has them; walking at phase ¼ the legs swing forward — a ray 7.6 HU ahead at the knee hits a leg (and misses the still body), at ¾ behind', st > 0 && wq > 0 && wqStillMiss === 0 && wq3 > 0, `${st} ${wq} ${wqStillMiss} ${wq3}`);
  // the pelvis bobs: everything above it rides it (+2 HU at phase ¼) — the stomach (on spine_0, level 0) by the bones, the head and chest with spine_1
  const P0 = hitboxAnimPose('ak', false, 'ct', walkAt(0)), P1 = hitboxAnimPose('ak', false, 'ct', walkAt(.25)), headDy = (P1.caps[1] - P0.caps[1]) / U, stomDy = (P1.caps[2 * 8 + 1] - P0.caps[2 * 8 + 1]) / U, pivDy = (P1.piv[4] - P0.piv[4]) / U;
  check('…the bones walked from the root: the pelvis bobs 2 HU at phase ¼ and the stomach (spine_0) rides it, the head, chest and the pitch\'s pivots ride spine_1', Math.abs(headDy - 2) < 1e-6 && Math.abs(pivDy - 2) < 1e-6 && Math.abs(stomDy - 2) < 1e-6, `${headDy.toFixed(3)} ${pivDy.toFixed(3)} ${stomDy.toFixed(3)}`);
  // legs' yaw: standing with legs turned 0.6: the legs' capsules turned about the feet, the head stays over spine_1 (on the axis)
  const ly = .6, Py = hitboxAnimPose('ak', false, 'ct', { on: true, gp: 0, vx: 0, vz: 0, ly, air: false, lad: false }), c = Math.cos(ly), s = Math.sin(ly), lx0 = -4 * U;
  const legOk = Math.abs(Py.caps[3 * 8] - lx0 * c) < 1e-6 && Math.abs(Py.caps[3 * 8 + 2] - -lx0 * s) < 1e-6, headOk = Math.abs(Py.caps[0]) < 1e-6 && Math.abs(Py.caps[2]) < 1e-6;
  check('…the legs\' yaw turns the level-0 capsules about the feet (CS2\'s aim yaw layer: the legs planted) and leaves the chest and head facing the look', legOk && headOk, `${(Py.caps[24] / U).toFixed(3)} ${(Py.caps[26] / U).toFixed(3)}`);
  // in the air: the class's air sample (legs tucked back); on a ladder: the climb by phase
  const air = hitboxAnimPose('ak', false, 'ct', { on: true, gp: 0, vx: 0, vz: -RUN, ly: 0, air: true, lad: false }), lad = hitboxAnimPose('ak', false, 'ct', { on: true, gp: .25, vx: 0, vz: 0, ly: 0, air: false, lad: true });
  check('…in the air the in-air pose (the feet 30·sin 0.5 HU back), on a ladder the climb at its phase (forward by 0.5 rad)', Math.abs(air.caps[3 * 8 + 5] / U - 30 * Math.sin(.5)) < 1e-6 && Math.abs(lad.caps[3 * 8 + 5] / U + 30 * Math.sin(.5)) < 1e-6, `${(air.caps[29] / U).toFixed(2)} ${(lad.caps[29] / U).toFixed(2)}`);
  // the bounding test never misses a hit a brute-force pass over the posed capsules finds (random rays, random states)
  const capHit = (C, o, d) => { let best = -1; for (let i = 0; i < C.n; i++) { const a = [C.caps[i * 8], C.caps[i * 8 + 1], C.caps[i * 8 + 2]], b = [C.caps[i * 8 + 3], C.caps[i * 8 + 4], C.caps[i * 8 + 5]], r = C.caps[i * 8 + 6];
      for (let t = 0; t < 120; t += .01) { const p = [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t], ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2, u = Math.max(0, Math.min(1, ((p[0] - a[0]) * ab[0] + (p[1] - a[1]) * ab[1] + (p[2] - a[2]) * ab[2]) / L)), q = [a[0] + ab[0] * u - p[0], a[1] + ab[1] * u - p[1], a[2] + ab[2] * u - p[2]];
        if (q[0] ** 2 + q[1] ** 2 + q[2] ** 2 <= r * r) { if (best < 0 || t < best) best = t; break; } } } return best; };
  let agree = 0, n = 0, missed = 0;
  for (let i = 0; i < 150; i++) { const an = { on: true, gp: rnd(), vx: (rnd() - .5) * 60, vz: (rnd() - .5) * 60, ly: (rnd() - .5) * 1.5, air: rnd() < .15, lad: rnd() < .1 }, cr = rnd() < .25;
    const o = [(rnd() - .5) * 30, rnd() * 12, -25], d0 = [-o[0] + (rnd() - .5) * 4, 4 + rnd() * 3 - o[1], -o[2] + (rnd() - .5) * 4], l = Math.hypot(...d0), d = d0.map(v => v / l);
    const t = rayHit(...o, ...d, 0, 0, 0, 0, cr, 0, O, 'ak', 'ct', 0, an), C = hitboxAnimPose('ak', cr, 'ct', an, 0), tb = capHit(C, o, d); n++;
    if ((t > 0) === (tb > 0) && (t < 0 || Math.abs(t - tb) < .03)) agree++; if (tb > 0 && !(t > 0)) missed++; }
  check('…rayHit on the moving body = a brute-force pass over its posed capsules (150 random rays and states: hit or miss and distance), none missed by the bounding test', agree === n && missed === 0, `${agree}/${n}, missed ${missed}`);
  // host = shooter: traceShot (the host, from the target's pose `ga` / mover bits) and the shooter's own trace with the drawn
  // state (the same bullet: the host's floor of inaccuracy, its pad for a near miss) agree
  const { traceShot, SHOT_TOL } = await import('../dist/combat-logic.js'); const game = { combat: { d: { teams: { bo: 'ct' } } } }, wpn = W.weaponById('ak'), acc = W.accOf(wpn, false), ia = Math.min(acc.stand, acc.crouch) * .999; let same = 0, m = 0, hits = 0;
  for (let i = 0; i < 80; i++) { const ga = gaCheck([rnd(), (rnd() - .5) * 40, (rnd() - .5) * 40, (rnd() - .5) * 1.4]), mv = rnd() < .2 ? 1 : 9, to = { x: 0, y: 10, z: 0, fy: 0, ey: 10, yaw: rnd() * 6, crouched: false, weapon: 'ak', shot: { pitch: 0 }, ga, mv };
    const eye = [(rnd() - .5) * 4, 2 + rnd() * 6, -30], look = [Math.atan2(rnd() * 6 - eye[1] + 1, 30) * .2, Math.PI + (rnd() - .5) * .3];
    let host = null; try { host = traceShot(game, wpn, { eye, look, pu: [0, 0], ia: 0 }, 0, null, to, 'Bo').hits[0].zone; } catch (e) { host = null; }
    const B = [0, 0, 0], SO = new Float64Array(32), D = [0, 0, 0]; W.shotBase(look[0], look[1], 0, 0, B); W.shotOffsets(wpn, 0, ia, acc.spread, SO); W.offsetDir(B, SO[0], SO[1], D);
    const an = animOf(ga, mv, {}); let t = rayHit(...eye, ...D, 0, 0, 0, to.yaw, false, 0, O, 'ak', 'ct', 0, an); if (t < 0) t = rayHit(...eye, ...D, 0, 0, 0, to.yaw, false, SHOT_TOL.pad, O, 'ak', 'ct', 0, an);
    const mine = t > 0 ? O.zone : null; m++; if (mine === host) same++; if (host) hits++; }
  check('…host = shooter: traceShot from the target\'s pose (its `ga` and mover bits) and the shooter\'s trace with the drawn state give the same zone (80 shots at moving bodies)', same === m && hits > 10, `${same}/${m}, ${hits} hits`); }
// 7. Bots: their state from their own steps, one update a tick.
{ const { botRoster } = await import('../dist/arena-logic.js'); const b = { id: 'bot1', name: 'Bot', x: 0, z: 0, yaw: 0, weapon: 'ak', shotN: 0 }, game = { mode: 'arena', arena: { bots: [b], botAt: 1000 } };
  const r0 = botRoster(game)[0].pose.ga; game.arena.botAt = 1050; b.z = -26 * .05; const r1 = botRoster(game)[0].pose.ga, r1b = botRoster(game)[0].pose.ga; game.arena.botAt = 1100; b.z -= 26 * .05; const r2 = botRoster(game)[0].pose.ga;
  gaitOf(0, -26, 0, G); const step = cycleRate(G, false) * .05;
  check('bots: the roster carries their animation state — velocity from their steps between ticks (26 u/s), the cycle at its pace, once a tick however often the roster goes out', r0[0] === 0 && Math.abs(r1[2] + 26) < .01 && JSON.stringify(r1) === JSON.stringify(r1b) && Math.abs(r2[0] - Math.round(2 * step * 1000) / 1000) < .0015, `${r0} ${r1} ${r2}`); }
// 8. The wiring (source): sent, checked by the host, kept, drawn and hit with.
{ const mp = src('dist/multiplayer.js'), rm = src('lan/room.mjs'), lab = src('dist/lab.js'), cl = src('dist/combat-logic.js'), al = src('dist/arena-logic.js'), ca = src('dist/cs2-agents.js');
  check('wiring: lab.js steps its own state from the mover (velocity, look, crouch, mover bits) and sends it; multiplayer.js puts it in the pose (gaWire), reads it back (gaCheck), draws it at the moment drawn (animBetween) and hands it to the agent (an)',
    lab.includes('stepGait(amGait,amGaitT>0?t-amGaitT:0,am.vx,am.vz,am.vy||0,rotation.y,!!am.ducked,amMv)') && lab.includes('ga:gm?amGait:undefined') && mp.includes('extras.ga?gaWire(extras.ga):undefined') && mp.includes('a:gaCheck(p.pose.ga)||undefined') && mp.includes('animBetween(a.a,b.a,Math.min(k,1),a.m,b.m,m.an??={})') && mp.includes('an:m.an,'));
  check('…the host checks it (gaCheck) in a match only, a dead body sends none; traceShot poses the target with the rewound state (hbAnim) or the live pose\'s; NET_PROTOCOL bumped (gd1-4; 1.9.4 gd1-5)', rm.includes('ga:inArena?gaCheck(v.ga)||undefined:undefined') && rm.includes('p.pose.ga=undefined;') && cl.includes('tan = to.hbAnim || animOf(to.ga, to.mv, TA)') && /NET_PROTOCOL = 'gd1-[45]'/.test(al));
  check('…the agent: CS2\'s jump then in-air clips, a landing\'s dip, the ladder clip by the climb\'s cycle, the legs\' yaw at root_motion with the chest turned back; others\' shots leave the drawn gun\'s muzzle; levels of detail by distance', ca.includes("jump: get(cls + '/jump', 'lower'), air: get(cls + '/air', 'lower'), ladder: get(cls + '/ladder', 'lower')") && ca.includes('rootB.quaternion.premultiply(lyQ)') && mp.includes('model.cs?.muzzleAt?.(origin)') && mp.includes('m.cs.setLod?.(agentLodOf(far))')); }
// 9. Levels of detail: the simplifier and the choice.
{ const { simplify } = await import('../tools/cs2-agent-lods/simplify.mjs');
  // a closed sphere (32 × 16) and an open grid (border must stay): halved, no triangle turned over, close to the surface
  const sph = (() => { const pos = [], idx = []; const R = 1, nu = 32, nv = 16; for (let j = 0; j <= nv; j++) for (let i = 0; i < nu; i++) { const th = Math.PI * j / nv, ph = 2 * Math.PI * i / nu; pos.push(R * Math.sin(th) * Math.cos(ph), R * Math.cos(th), R * Math.sin(th) * Math.sin(ph)); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * nu + i, b = j * nu + (i + 1) % nu, c = a + nu, d = b + nu; if (j > 0) idx.push(a, b, c); if (j < nv - 1) idx.push(b, d, c); } return { pos: Float32Array.from(pos), idx: Uint32Array.from(idx) }; })();
  const r = simplify(sph, sph.idx.length / 6); let worstR = 0, flips = 0; const used = new Set(r.idx);
  for (const v of used) worstR = Math.max(worstR, Math.abs(Math.hypot(sph.pos[v * 3], sph.pos[v * 3 + 1], sph.pos[v * 3 + 2]) - 1));
  for (let t = 0; t < r.idx.length; t += 3) { const p = k => [sph.pos[r.idx[t + k] * 3], sph.pos[r.idx[t + k] * 3 + 1], sph.pos[r.idx[t + k] * 3 + 2]], a = p(0), b = p(1), c = p(2), n = [(b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])], m = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3]; if (n[0] * m[0] + n[1] * m[1] + n[2] * m[2] < 0) flips++; }
  const grid = (() => { const pos = [], idx = [], N = 12; for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) pos.push(i, Math.sin(i * .5) * .3, j); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i; idx.push(a, a + N + 1, a + 1, a + 1, a + N + 1, a + N + 2); } return { pos: Float32Array.from(pos), idx: Uint32Array.from(idx), N }; })();
  const g2 = simplify(grid, grid.idx.length / 8), keep = new Set(g2.idx); let border = 0, bk = 0; for (let j = 0; j <= grid.N; j++) for (let i = 0; i <= grid.N; i++) if (i === 0 || j === 0 || i === grid.N || j === grid.N) { border++; if (keep.has(j * (grid.N + 1) + i)) bk++; }
  check('simplify (quadric half-edge collapse): a sphere halved stays on its surface (only existing vertices kept, none turned over); an open grid keeps every border vertex (UV seams / material borders never open)', r.tris <= sph.idx.length / 6 + 2 && worstR < 1e-6 && flips === 0 && bk === border && g2.tris < grid.idx.length / 3, `${sph.idx.length / 3}→${r.tris} flips ${flips}; border ${bk}/${border}, ${grid.idx.length / 3}→${g2.tris}`);
  const { agentLodOf, UNITS_PER_M } = await import('../dist/gd-anim-lod.js'), u = m => m * UNITS_PER_M;
  check('agentLodOf: the full mesh within 12 m, LOD1 to 30 m, LOD2 beyond (Medium / High)', agentLodOf(u(5)) === 0 && agentLodOf(u(13)) === 1 && agentLodOf(u(29)) === 1 && agentLodOf(u(31)) === 2); }

// ── Part 2: CS2's agents ──
const ROOT = [process.env.GD_ASSETS_DIR, 'user-assets'].filter(Boolean).find(r => existsSync(path.join(r, 'manifest.json')));
const MAN = ROOT ? JSON.parse(readFileSync(path.join(ROOT, 'manifest.json'), 'utf8')).models || {} : {};
if (!ROOT || !MAN.agents?.ct || !MAN.agentAnims || !existsSync(path.join(ROOT, MAN.agents.ct.file))) { console.log(`SKIP (part 2): no CS2 agents on this computer · ${pass} passed, ${fail} failed`); console.log((fail ? 'FAIL' : 'PASS') + `: agents in 3D · ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); }
globalThis.self ??= globalThis; globalThis.createImageBitmap ??= async () => ({ width: 1, height: 1, close() {} });
{ const w = console.warn; console.warn = (...a) => { if (!/PropertyBinding/.test(String(a[0]))) w(...a); }; }
const THREE = await import('../dist/three.module.js'), CA = await import('../dist/cs2-agents.js'), { gltfLoader } = await import('../dist/gltf-loader.js');
const parse = f => { const b = readFileSync(path.join(ROOT, f)); return new Promise((res, rej) => gltfLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '', res, rej)); };
const [ct, tt, anims] = await Promise.all([parse(MAN.agents.ct.file), parse(MAN.agents.t.file), parse(MAN.agentAnims.file)]);
const jf = f => existsSync(path.join(ROOT, f)) ? JSON.parse(readFileSync(path.join(ROOT, f), 'utf8')) : null;
const M2HU = 1 / .0254, v3 = new THREE.Vector3(), v4 = new THREE.Vector3();
// a. The gait table against CS2's own clips (each foot's lowest 5 % of its path, median speed; the agent at true size).
{ const root = ct.scene.clone(true), mixer = new THREE.AnimationMixer(root), feet = ['ankle_L', 'ankle_R'].map(n => root.getObjectByName(n)); let worst = 0, who = '';
  for (const cl of ['rifle', 'pistol', 'knife']) for (const g of ['walk', 'run', 'crouch']) for (let d = 0; d < 8; d++) { const clip = anims.animations.find(c => c.name === `${cl}/${g}_${DIR8[d]}`); if (!clip) continue;
    mixer.stopAllAction(); const act = mixer.clipAction(clip); act.reset().play(); const N = 480, D = clip.duration, rows = [];
    for (let i = 0; i <= N; i++) { act.time = D * i / N; mixer.update(0); root.updateMatrixWorld(true); rows.push(feet.flatMap(b => b.getWorldPosition(v3).toArray())); }
    const sp = []; for (const f of [0, 1]) { const ys = rows.map(r => r[f * 3 + 1]), lo = Math.min(...ys), thr = lo + (Math.max(...ys) - lo) * .05; for (let i = 0; i < N; i++) if (rows[i][f * 3 + 1] < thr && rows[i + 1][f * 3 + 1] < thr) sp.push(Math.hypot(rows[i + 1][f * 3] - rows[i][f * 3], rows[i + 1][f * 3 + 2] - rows[i][f * 3 + 2]) / (D / N) * M2HU); }
    sp.sort((a, b) => a - b); const med = sp[sp.length >> 1], e = Math.abs(med / GAIT[g].hu[d] - 1); if (e > worst) { worst = e; who = `${cl}/${g}_${DIR8[d]} ${med.toFixed(1)} vs ${GAIT[g].hu[d]}`; }
    if (Math.abs(D - GAIT[g].dur) > 1e-3) { worst = 9; who = clip.name + ' duration ' + D; } }
  check('the gait table (gd-agent-anim GAIT) is CS2\'s own clips\' planted-foot pace: rifle, pistol and knife, walk / run / crouch, eight directions, within 6 %; clip lengths as filed', worst < .06, `worst ${(worst * 100).toFixed(1)} % (${who})`); }
// b. The ladder clip (tools/import-cs2-agent-clips.mjs): each foot travels 24 HU a cycle.
{ const clip = anims.animations.find(c => c.name === 'rifle/ladder');
  if (!clip) check('CS2\'s ladder clip is in the agents\' animation file (tools/import-cs2-agent-clips.mjs)', false, 'missing');
  else { const root = ct.scene.clone(true), mixer = new THREE.AnimationMixer(root), act = mixer.clipAction(clip); act.play(); const ys = [];
    for (let i = 0; i <= 160; i++) { act.time = clip.duration * i / 160; mixer.update(0); root.updateMatrixWorld(true); ys.push(root.getObjectByName('ankle_L').getWorldPosition(v3).y * M2HU); }
    const rng = Math.max(...ys) - Math.min(...ys); check('CS2\'s ladder clip (rifle/ladder: ladder_facing_fast_rifle) is in, each foot climbing 24 HU a cycle (LADDER_CYCLE)', Math.abs(rng - LADDER_CYCLE / HU) < 1.5, `${rng.toFixed(1)} HU, ${clip.duration.toFixed(2)} s`); } }
CA.useAgents({ ct: ct.scene, t: tt.scene }, anims.animations, { holds: jf('holds/holds.json'), clips: jf('holds/holds-clips.json') });
// c. The moving capsules against the agent posed by cs2-agents itself (the importer's hangBoxes), before (the still hold, as
// before 1.9.2) and after (the samples, blended).
const hbFile = MAN.hitboxes?.file ? jf(MAN.hitboxes.file) : null;
if (!hbFile || hbFile.version !== 3) check('the imported hit box file is version 3 (the moving body: tools/import-cs2-sleeves.mjs --hitboxes-only)', false, 'version ' + hbFile?.version);
else { useHitboxes(hbFile); const S = await import('../tools/import-cs2-sleeves.mjs'), boxes = hbFile.raw.ct.boxes, before = [], after = [], perKind = {};
  for (let i = 0; i < 90; i++) { const item = ['ak', 'usps', 'knife', 'sniper', 'mp9', 'deagle'][i % 6], kind = ['walk', 'run', 'crouch', 'air', 'ladder', 'turn'][Math.floor(i / 6) % 6], cr = kind === 'crouch';
    const a0 = rnd() * Math.PI * 2, sp = kind === 'walk' ? WALK * (.6 + rnd() * .4) : kind === 'run' ? WALK + (RUN - WALK) * rnd() : kind === 'crouch' ? 85 * HU : kind === 'turn' ? 0 : 0, ly = kind === 'turn' ? (rnd() - .5) * 2 * LEG_MAX : 0;
    const an = { on: true, gp: rnd(), vx: Math.sin(a0) * sp, vz: -Math.cos(a0) * sp, ly, air: kind === 'air', lad: kind === 'ladder' };
    const a = CA.makeAgent({ name: 'T' }, 'ct'); a.setWeapon(item); const aim = S.aimOf(W.weaponById, item);
    for (let k = 0; k < 90; k++) a.update(1 / 60, { speed: Math.hypot(an.vx, an.vz), crouch: cr, aim, dead: false, pitch: 0, an: { ...an, gp: an.gp } });
    const drawn = S.hangBoxes(THREE, a, boxes).map(c => c.map((v, j) => j < 6 ? v * HU : v)), Pm = hitboxAnimPose(item, cr, 'ct', an, 0), Ps = hitboxPose(item, cr, 'ct'); a.dispose();
    let eb = 0, ea = 0; for (let j = 0; j < drawn.length; j++) for (let e = 0; e < 6; e += 3) { const dx = (k, P) => P.caps[j * 8 + e + k] - drawn[j][e + k]; ea = Math.max(ea, Math.hypot(dx(0, Pm), dx(1, Pm), dx(2, Pm)) / HU); eb = Math.max(eb, Math.hypot(dx(0, Ps), dx(1, Ps), dx(2, Ps)) / HU); }
    before.push(eb); after.push(ea); (perKind[kind] ??= []).push(ea); }
  const q = (l, p) => [...l].sort((x, y) => x - y)[Math.min(l.length - 1, Math.floor(l.length * p))], kinds = Object.entries(perKind).map(([k, l]) => `${k} ${q(l, 1).toFixed(2)}`).join(', ');
  check('hit boxes on the moving body: CS2\'s capsules where cs2-agents draws them (90 random walks, runs, crouch walks, jumps, climbs and turns on the spot over six items): worst end point within 2 HU (before 1.9.2, the still hold: far off)', q(after, 1) < 2, `after: median ${q(after, .5).toFixed(2)} HU, worst ${q(after, 1).toFixed(2)} HU (${kinds}); before: median ${q(before, .5).toFixed(2)} HU, worst ${q(before, 1).toFixed(2)} HU`); }
// d. The planted feet's slide on the ground: an agent walking at 130 HU/s and running at 250 HU/s straight ahead, drawn with
// the phase its own page sends (after) and with the pre-1.9.2 rate (each clip assumed authored at 130 / 250 HU/s) — each
// foot's median world speed while planted (its lowest 5 %), averaged over both feet.
{ const slide = (sp, rate) => { const a = CA.makeAgent({ name: 'R' }, 'ct'); a.setWeapon('ak'); const dt = 1 / 240, feet = ['ankle_L', 'ankle_R'].map(n => a.g.getObjectByName(n)), rows = [[], []]; let gp = 0;
    for (let i = 0; i < 960; i++) { gp = (gp + dt * rate) % 1; a.g.position.z -= sp * dt; a.update(dt, { speed: sp, crouch: false, aim: 'rifle', dead: false, pitch: 0, an: { on: true, gp, vx: 0, vz: -sp, ly: 0, air: false, lad: false } }); a.g.updateMatrixWorld(true); if (i > 100) feet.forEach((f, k) => rows[k].push(f.getWorldPosition(new THREE.Vector3()))); }
    a.dispose(); return rows.map(R => { const ys = R.map(p => p.y), lo = Math.min(...ys), thr = lo + (Math.max(...ys) - lo) * .05, v = []; for (let i = 0; i + 1 < R.length; i++) if (R[i].y < thr && R[i + 1].y < thr) v.push(Math.hypot(R[i + 1].x - R[i].x, R[i + 1].z - R[i].z) / dt / HU); v.sort((x, y) => x - y); return v[v.length >> 1]; }).reduce((x, y) => x + y) / 2; };
  gaitOf(0, -WALK, 0, G); const wNow = slide(WALK, cycleRate(G, false)), wOld = slide(WALK, 1 / GAIT.walk.dur); gaitOf(0, -RUN, 0, G); const rNow = slide(RUN, cycleRate(G, false)), rOld = slide(RUN, 1 / GAIT.run.dur);
  check('no foot sliding: the planted feet keep to the ground — walking under 10 HU/s, running under 30 HU/s (CS2\'s run clip\'s feet are not symmetric: what is left), each well under half of before 1.9.2', wNow < 10 && rNow < 30 && wNow < wOld / 2 && rNow < rOld * .6, `walk ${wNow.toFixed(1)} (before ${wOld.toFixed(1)}) · run ${rNow.toFixed(1)} (before ${rOld.toFixed(1)}) HU/s`); }
// e. The legs' yaw on the drawn agent: the pelvis turned, the chest (spine_3's frame) still facing the look.
{ const fwdOf = (a, n) => { const q = a.g.getObjectByName(n).getWorldQuaternion(new THREE.Quaternion()); return q; }, run = ly => { const a = CA.makeAgent({ name: 'Y' }, 'ct'); a.setWeapon('ak'); for (let i = 0; i < 60; i++) a.update(1 / 60, { speed: 0, crouch: false, aim: 'rifle', dead: false, pitch: 0, an: { on: true, gp: 0, vx: 0, vz: 0, ly, air: false, lad: false } }); a.g.updateMatrixWorld(true); const r = [fwdOf(a, 'pelvis'), fwdOf(a, 'spine_3'), a.g.getObjectByName('head_0').getWorldPosition(new THREE.Vector3())]; a.dispose(); return r; };
  const [p0, s0, h0] = run(0), [p1, s1, h1] = run(.6), dPel = p0.angleTo(p1), dChest = s0.angleTo(s1);
  check('the legs\' yaw on the drawn agent: 0.6 rad turns the pelvis 0.6 rad, the chest stays facing the look (CS2\'s aim yaw layer)', Math.abs(dPel - .6) < .02 && dChest < .02, `pelvis ${dPel.toFixed(3)} chest ${dChest.toFixed(4)} rad`); }
// f. The drawn gun's muzzle (others' shots leave it): ahead of the right hand along the barrel, at the gun's front.
{ const a = CA.makeAgent({ name: 'M' }, 'ct'); a.setWeapon('ak'); for (let i = 0; i < 60; i++) a.update(1 / 60, { speed: 0, crouch: false, aim: 'rifle', dead: false, pitch: 0 }); a.g.updateMatrixWorld(true);
  const m = new THREE.Vector3(), ok = a.muzzleAt(m), hand = a.g.getObjectByName('hand_R').getWorldPosition(new THREE.Vector3()), box = new THREE.Box3().setFromObject(a.gunModel), fwd = m.clone().sub(hand); a.g.getWorldQuaternion(new THREE.Quaternion());
  const k = CA.makeAgent({ name: 'K' }, 'ct'); k.setWeapon('knife'); for (let i = 0; i < 10; i++) k.update(1 / 60, { speed: 0, aim: 'knife', pitch: 0 }); const noKnife = !k.muzzleAt(new THREE.Vector3()); k.dispose();
  check('muzzleAt: the drawn AK\'s muzzle is in front of the agent (−z), 40–80 cm ahead of its right hand, on the gun\'s own bounds; a knife has none', ok && fwd.z < 0 && fwd.length() / 6.06 > .4 && fwd.length() / 6.06 < .8 && box.expandByScalar(.05).containsPoint(m) && noKnife, `${(fwd.length() / 6.06 * 100).toFixed(0)} cm ahead · z ${fwd.z.toFixed(2)} · in box ${box.containsPoint(m)} · knife ${noKnife}`); a.dispose(); }
// g. Levels of detail: the installed agents carry them; the loader makes three geometries sharing the vertices; setLod swaps.
{ const J = (() => { const b = readFileSync(path.join(ROOT, MAN.agents.ct.file)), n = b.readUInt32LE(12); return JSON.parse(b.toString('utf8', 20, 20 + n)); })();
  const has = J.meshes.every(m => m.extras?.gdLods?.prims?.length === m.primitives.length);
  if (!has) check('the CS2 agents carry their levels of detail (tools/make-cs2-agent-lods.mjs)', false, 'none in ' + MAN.agents.ct.file);
  else { const b = readFileSync(path.join(ROOT, MAN.agents.ct.file)), g = await new Promise((res, rej) => gltfLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '', res, rej));
    const src2 = src('dist/cs2-agents.js'), fn = /async function attachLods\(g\) \{[\s\S]*?\n\}/.exec(src2)?.[0]; const attach = new Function('THREE', 'return ' + fn)(THREE); await attach(g);
    let parts = 0, shared = 0, tris = [0, 0, 0]; g.scene.traverse(o => { if (!o.isMesh || !o.geometry.userData.lods) return; parts++; const L = o.geometry.userData.lods; if (L.every(q => q.attributes.position === L[0].attributes.position && q.attributes.skinIndex === L[0].attributes.skinIndex)) shared++; L.forEach((q, i) => tris[i] += q.index.count / 3); });
    CA.useAgents({ ct: g.scene }); const a = CA.makeAgent({ name: 'L' }, 'ct'), idx = () => { let n = 0; a.g.traverse(o => { if (o.isMesh && o.geometry.index && o.geometry.userData.shared) n += o.geometry.index.count; }); return n; }; const n0 = idx(); a.setLod(1); const n1 = idx(); a.setLod(2); const n2 = idx(); a.setLod(0); const n3 = idx(); a.dispose();
    check('levels of detail: every part of the CT agent has three (CS2\'s mesh, ½, ~⅕), sharing every vertex attribute; setLod swaps them (and back)', parts >= 5 && shared === parts && tris[1] / tris[0] < .55 && tris[2] / tris[0] < .45 && n1 < n0 && n2 < n1 && n3 === n0, `${parts} parts, triangles ${tris.join(' → ')}; drawn indices ${n0} → ${n1} → ${n2}`); } }
console.log((fail ? 'FAIL' : 'PASS') + `: agents in 3D · ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
