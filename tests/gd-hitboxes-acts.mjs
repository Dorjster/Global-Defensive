// 1.9.4 AGENTS — the hit capsules follow the body as it is drawn while it ducks, reloads and plants (dist/gd-hitboxes.js
// file version 3 + acts, tools/import-cs2-sleeves.mjs poseActs; dist/gd-agent-anim.js duckOf / reloadStep / plantT; lag-comp.js,
// combat-logic.js traceShot, multiplayer.js, lab.js, weapons.js, cs2-agents.js).
// Before 1.9.4 a reloading body was hit where its still hold stood (CS2's reload clips move the head up to 6.7 HU: the
// head's capsule has a 4.3 HU radius — only the middle of the drawn head counted), a planter's capsules stood over the
// kneeling body (19 HU off), the capsules dropped all at once at the crouch bit while the drawn body eased down (16 HU),
// and the drawn chest itself snapped 7 HU at half way down.
// Part 1 needs no CS2 files (CI): a made-up set (reload and plant samples) installs and is posed, blended,
// bounded and traced as filed; the duck amount, the reload stamps from the pose stream, lag-comp's rewind, the host's
// traceShot = the shooter's trace, no allocation per ray (--expose-gc), the wiring.
// Part 2 (skipped without the CS2 agents and a hit box file in user-assets or GD_ASSETS_DIR): the capsules
// against the agent cs2-agents itself draws — through every reload clip, the plant, the duck — and the drawn chest moving
// smoothly as it ducks.
//   node --expose-gc tests/gd-hitboxes-acts.mjs
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
const A = await import('../dist/gd-agent-anim.js'), H = await import('../dist/gd-hitboxes.js'), W = await import('../dist/weapons-data.js');
const { HU, duckOf, EYE_STAND, EYE_DUCK, reloadStep, sinceStamp, plantT } = A, { useHitboxes, rayHit, hitboxAnimPose } = H;
let pass = 0, fail = 0; const check = (name, ok, info = '') => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + name + (info !== '' ? ' · ' + info : '')); };
const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

// ── Part 1 ──
// 1. How far ducked, from the eye.
check('duckOf: the eye at 64.06 HU over the feet is standing (0), at 46.05 HU ducked (1), half way ½, clamped; no eye: NaN',
  duckOf(EYE_STAND) === 0 && duckOf(EYE_DUCK) === 1 && Math.abs(duckOf((EYE_STAND + EYE_DUCK) / 2) - .5) < 1e-12 && duckOf(EYE_STAND + 1) === 0 && duckOf(1) === 1 && Number.isNaN(duckOf(undefined)));
// 2. The reload's start from the pose stream.
{ const s = {}, w = 'ak'; const r0 = reloadStep(s, 100, { rs: 4, n: 10 }, w), r1 = reloadStep(s, 150, { rs: 5, n: 10 }, w), r2 = reloadStep(s, 200, { rs: 5, n: 10 }, w), r3 = reloadStep(s, 250, { rs: 6, n: 10 }, w);
  const r4 = reloadStep(s, 300, { rs: 6, n: 11 }, w), r5 = reloadStep(s, 350, { rs: 7, n: 11 }, w), r6 = reloadStep(s, 400, { rs: 7, n: 11 }, 'usps'), r7 = reloadStep(s, 450, { rs: 8, n: 11 }, 'usps');
  const b = {}, b0 = reloadStep(b, 0, { r: 0, n: 0 }, 'ak'), b1 = reloadStep(b, 50, { r: 1, n: 0 }, 'ak');
  check('reloadStep: a body\'s first pose starts nothing; a new reload-start number starts one at that pose\'s moment and the next poses keep it; a shotgun\'s next shell (a new number, no shot between) is the same reload; a shot ends it; a switch ends it; the next number starts anew; bots / older clients by shot.r',
    Number.isNaN(r0) && r1 === 150 && r2 === 150 && r3 === 150 && Number.isNaN(r4) && r5 === 350 && Number.isNaN(r6) && r7 === 450 && Number.isNaN(b0) && b1 === 50, [r0, r1, r2, r3, r4, r5, r6, r7, b0, b1].join(' '));
  check('sinceStamp: seconds since the stamp at moment t; none before it or without one', sinceStamp(1000, 1500) === .5 && Number.isNaN(sinceStamp(1000, 900)) && Number.isNaN(sinceStamp(NaN, 900)));
  const round = { plant: { by: 'bo', start: 5000 } };
  const { DEFUSE } = await import('../dist/arena-defuse.js'), planted = { planted: { by: 'bo', at: 9000 } };
  check('plantT: seconds into the round\'s plant for its planter only; just planted, the clip runs on from 3.2 s (CS2\'s plant time: DEFUSE.plantMs) for its last moments, then nothing',
    plantT(round, 'bo', 6500) === 1.5 && Number.isNaN(plantT(round, 'al', 6500)) && Number.isNaN(plantT({}, 'bo', 6500)) && plantT(round, 'bo', 4000) === 0 && A.PLANT_S * 1000 === DEFUSE.plantMs
    && Math.abs(plantT(planted, 'bo', 9050) - 3.25) < 1e-9 && Number.isNaN(plantT(planted, 'bo', 9400)) && Number.isNaN(plantT(planted, 'al', 9050))); }
// 3. lag-comp: the duck and the reload with the moment rewound to.
{ const { createPoseHistory, rewound } = await import('../dist/lag-comp.js'), h = createPoseHistory(), E = EYE_STAND, D = EYE_DUCK;
  h.record('b', 1000, { x: 0, y: E, z: 0, yaw: 0, ey: E, weapon: 'ak', shot: { rs: 1, n: 3 } }); h.record('b', 1050, { x: 0, y: D, z: 0, yaw: 0, ey: D, weapon: 'ak', shot: { rs: 2, n: 3 } }); h.record('b', 1100, { x: 0, y: D, z: 0, yaw: 0, ey: D, weapon: 'ak', shot: { rs: 2, n: 3 } });
  const q = h.at('b', 1025), q2 = h.at('b', 1075), r = rewound(h, [{ id: 'b', pose: { x: 0, y: E, z: 0, yaw: 0 } }], { type: 'hit', target: 'b', seen: 1100 }, 'a')[0].pose;
  check('lag-comp: at a moment between two poses the duck from the eye between them (½ way down: 0.5) and no reload before its stamp; after it the seconds since (25 ms: 0.025); rewound() hands both to traceShot (hbAnim)',
    Math.abs(q.an.dk - .5) < 1e-9 && Number.isNaN(q.an.rl) && Math.abs(q2.an.rl - .025) < 1e-9 && q2.an.dk === 1 && Math.abs(r.hbAnim.rl - .05) < 1e-9 && r.hbAnim.dk === 1, `${q.an.dk} ${q.an.rl} ${q2.an.rl} ${r.hbAnim.rl}`); }
// 4. A made-up set with acts (our numbers; HU, the body's frame): head (spine_3), chest (spine_2) above spine_1; stomach and
// legs below (level 0). Moving samples as tests/gd-agent-anim.mjs's (legs swing with the phase).
const LV = [3, 2, 0, 0, 0], U0 = HU, P = 8;
const STAND = { caps: [[0, 60, 0, 0, 66, 0, 4, 1], [0, 44, 0, 0, 50, 0, 6, 2], [0, 34, 0, 0, 42, 0, 6.5, 3], [-4, 2, 0, -4, 32, 0, 4, 6], [4, 2, 0, 4, 32, 0, 4, 7]], piv: [0, 40, 0, 0, 46, 0, 0, 52, 0], axis: [1, 0, 0] };
const CROUCH = { caps: STAND.caps.map(c => c.map((v, i) => i === 1 || i === 4 ? v - 14 : v)), piv: STAND.piv.map((v, i) => i % 3 === 1 ? v - 14 : v), axis: [1, 0, 0] };
const qAxis = (ax, az, th) => { const s = Math.sin(th / 2); return [ax * s, 0, az * s, Math.cos(th / 2)]; };
const smp = (pelY, th, dir) => { const a = dir * Math.PI / 4, ax = Math.cos(a), az = Math.sin(a); return [0, pelY * U0, 0, 0, 6 * U0, 0, 0, 0, 0, 1, 0, 0, 0, 1, ...qAxis(ax, az, th), 0, 0, 0, 1, 0, 0, 0, 1, ...qAxis(ax, az, -th), 0, 0, 0, 1, 0, 0, 0, 1]; };
const loTable = (crouch, amp = .3) => { const a = []; for (let d = 0; d < 8; d++) for (let k = 0; k < P; k++) a.push(...smp((crouch ? 18 : 32) + 2 * Math.sin(2 * Math.PI * k / P), amp * Math.sin(2 * Math.PI * k / P), d)); return a; };
const clsSet = () => ({ walk: loTable(false), run: loTable(false, .45), crouch: loTable(true), air: smp(32, 0, 0), ladder: Array.from({ length: P }, (_, k) => smp(32, .3 * Math.sin(2 * Math.PI * k / P), 0)).flat() });
const withLo = (pose, y) => ({ ...pose, lo: smp(y, 0, 0) });
// reload: 11 samples at 10 a second — the head swings back (+z) 14·sin(π t) HU (offsets from spine_1 at (0, 40, 0)), the chest stays, spine_2 / _3 as filed
const RL = (dz, crouch) => { const d = []; for (let k = 0; k < 11; k++) { const z = dz * Math.sin(Math.PI * k / 10); d.push(0, 20, z, 0, 26, z, 0, 4, 0, 0, 10, 0, 0, 6, 0, 0, 12, 0); } return { n: 11, d }; };
// plant: 6 samples — every capsule (5 × 6) and the pivots (9): the head down at (0, 30, −10)…(0, 36, −10), the rest crouched
const PL = (() => { const d = []; for (let k = 0; k < 6; k++) { d.push(0, 30, -10, 0, 36, -10); for (const c of CROUCH.caps.slice(1)) d.push(...c.slice(0, 6)); d.push(...CROUCH.piv); } return { n: 6, d }; })();
const side = (acts) => ({ lvl: LV, poses: { ak: { stand: withLo(STAND, 32), crouch: withLo(CROUCH, 18) } }, ids: { ak: 'ak' },
  loco: { P, lo: [2, 3, 4], bones: ['pelvis', 'spine_0', 'spine_1', 'leg_upper_l', 'leg_lower_l', 'ankle_l', 'leg_upper_r', 'leg_lower_r', 'ankle_r'], parent: [-1, 0, 1, 0, 3, 4, 0, 6, 7],
    rest: [[0, 0, 0], [0, 2 * U0, 0], [0, 0, 0], [-4 * U0, 0, 0], [0, -15 * U0, 0], [0, -15 * U0, 0], [4 * U0, 0, 0], [0, -15 * U0, 0], [0, -15 * U0, 0]], root: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0],
    caps: [[1, 0, 0, 0, 0, 8 * U0, 0], [3, 0, 0, 0, 0, -30 * U0, 0], [6, 0, 0, 0, 0, -30 * U0, 0]], cls: { rifle: clsSet(), pistol: clsSet(), knife: clsSet() } }, acts });
const ACTS = { hz: 10, up: [0, 1], reload: { ak: { st: RL(14), cr: RL(14) } }, plant: PL }, fake = { version: 3, from: 'test', sides: { ct: side(ACTS), t: side(ACTS) } };
const bad = [{ ...ACTS, up: [0] }, { ...ACTS, reload: { ak: { st: { n: 11, d: [1, 2] }, cr: RL(14) } } }, { ...ACTS, reload: { m4: { st: RL(14), cr: RL(14) } } }, { ...ACTS, plant: { n: 6, d: [0] } }];
check('a set with its reload and plant samples (acts: an addition to file version 3 — 1.9.3 and older read past it) installs; one with a wrong capsule list, a short sample table, a reload for a hold it does not have or a short plant is refused; one without acts still installs',
  bad.every(a => !useHitboxes({ ...fake, sides: { ct: side(a), t: side(ACTS) } })) && useHitboxes({ ...fake, sides: { ct: side(undefined), t: side(undefined) } }) && useHitboxes(fake) && H.hitboxInfo().acts?.reload === 1 && H.hitboxInfo().acts.plant);
const O = { zone: null, group: 0, box: -1 }, still = (x = {}) => ({ on: false, gp: 0, vx: 0, vz: 0, ly: 0, air: false, lad: false, rl: NaN, pl: NaN, dr: NaN, sh: NaN, df: NaN, th: NaN, ...x });   // (every state the same fields in the same order, as the game's: lag-comp acts, multiplayer place)
// a horizontal ray along x at height y HU, depth z HU → the group hit (0 none)
const across = (y, z, dk = 0, an = null, pitch = 0) => { const t = rayHit(-40 * U0, y * U0, z * U0, 1, 0, 0, 0, 0, 0, 0, dk, 0, O, 'ak', 'ct', pitch, an); return t > 0 ? O.group : 0; };
// 5. Mid-reload: the head where the clip has it — and only there.
check('mid-reload (½ s: the head 14 HU back) a ray through the moved head hits the head, one through the still hold\'s head no longer does; before the reload / past its last sample the still hold',
  across(63, 14, 0, still({ rl: .5 })) === 1 && across(63, 0, 0, still({ rl: .5 })) !== 1 && across(63, 0, 0, still()) === 1 && across(63, 0, 0, still({ rl: 1.01 })) === 1 && across(63, 14, 0, still({ rl: 1.01 })) === 0,
  `${across(63, 14, 0, still({ rl: .5 }))} ${across(63, 0, 0, still({ rl: .5 }))} ${across(63, 0, 0, still())}`);
{ const down = (dz) => { const t = rayHit(0, 100 * U0, dz * U0, 0, -1, 0, 0, 0, 0, 0, 0, 0, O, 'ak', 'ct', 0, still({ rl: .5 })); return t > 0 ? O.group : 0; };
  check('…its bounds: a ray from straight above onto the moved head (14 HU behind, outside the still hold\'s cylinder) is not thrown away before the capsules', down(14) === 1, down(14)); }
{ const walk = still({ on: true, gp: .25, vx: 0, vz: -130 * HU, rl: .5 }), Pm = hitboxAnimPose('ak', 0, 'ct', walk), P0 = hitboxAnimPose('ak', 0, 'ct', { ...walk, rl: NaN });
  check('…walking mid-reload: the reload\'s head rides spine_1 where the legs carry it (the bob: +2 HU), the legs swing as without the reload', Math.abs((Pm.caps[2] - P0.caps[2]) / U0 - 14) < 1e-6 && Math.abs((Pm.caps[1] - P0.caps[1]) / U0) < 1e-6 && Pm.caps.slice(3 * 8).every((v, i) => v === P0.caps[3 * 8 + i]), `${((Pm.caps[2] - P0.caps[2]) / U0).toFixed(3)}`); }
// 6. Part way down.
{ const Ph = hitboxAnimPose('ak', .5, 'ct', null), Ps = hitboxAnimPose('ak', 0, 'ct', null), Pc = hitboxAnimPose('ak', 1, 'ct', null), hy = P => (P.caps[1] + P.caps[4]) / 2 / U0;
  check('part way down (½): every capsule half way between standing and crouched (the head at 56 HU, the crouch bit\'s jump was 14); a ray at 56 HU meets the head, at 63 it meets it standing, at 49 crouched — not at ½',
    Math.abs(hy(Ph) - 56) < 1e-9 && Math.abs(hy(Ps) - 63) < 1e-9 && Math.abs(hy(Pc) - 49) < 1e-9 && across(56, 0, .5) === 1 && across(63, 0, 0) === 1 && across(49, 0, 1) === 1 && across(70.5, 0, .5) === 0, `${hy(Ph)} ${across(56, 0, .5)} ${across(70.5, 0, .5)}`);
  check('…the old crouch argument still works (true / false: ducked / standing)', across(49, 0, true) === 1 && across(63, 0, false) === 1); }
// 7. The planter.
{ const P0 = hitboxAnimPose('ak', 0, 'ct', still()), Pp = hitboxAnimPose('ak', 0, 'ct', still({ pl: .08 })), Ph = hitboxAnimPose('ak', 0, 'ct', still({ pl: .04 })), hz = P => (P.caps[2] + P.caps[5]) / 2 / U0;
  check('…the plant\'s first 0.08 s (its clip fading in): half way through it the head half way between where it was and the plant\'s', Math.abs(hz(Ph) - (hz(P0) + hz(Pp)) / 2) < 1e-9 && Math.abs(hz(Pp) + 10) < 1e-9, `${hz(P0)} ${hz(Ph)} ${hz(Pp)}`); }
// 7a. (final 2) The same fade with the capsules' bones named (CS2's own file has them: raw.boxes): each part turns round the
// part it hangs on, as the mixer turns the drawn bones, and the chest and head come in later than the hips (w / (2 − w)).
// Half way through, standing: the hips straight between (31 → centre 31 HU); the chest (no turn to take) 9 HU over them; the
// head's arm from the chest goes from 16 HU up to 10 HU back — a quarter turn: at w ½ the head is ⅓ of the way (60° from
// the plant's arm, 14 HU long): 12.12 HU over the chest and 7 HU behind it — the straight line had it 8 HU over, 5 behind.
{ const bx = (bone, c) => ({ bone, a: [0, 0, 0], b: [0, 1, 0], r: c[6], group: c[7] }), named = { ...fake, raw: Object.fromEntries(['ct', 't'].map(sd => [sd, { boxes: ['head_0', 'spine_2', 'pelvis', 'leg_upper_l', 'leg_upper_r'].map((n, i) => bx(n, STAND.caps[i])) }])) };
  const ok = useHitboxes(named), Ph = ok ? hitboxAnimPose('ak', 0, 'ct', still({ pl: .04 })) : null, cy = (P, i) => (P.caps[i * 8 + 1] + P.caps[i * 8 + 4]) / 2 / U0, cz = (P, i) => (P.caps[i * 8 + 2] + P.caps[i * 8 + 5]) / 2 / U0;
  const P0 = ok ? [cy(Ph, 2), cy(Ph, 1), cy(Ph, 0), cz(Ph, 0)] : [], Pe = ok ? hitboxAnimPose('ak', 0, 'ct', still({ pl: .08 })) : null, e = ok ? [cy(Pe, 0), cz(Pe, 0)] : [];
  const Ps = ok ? hitboxAnimPose('ak', 0, 'ct', still({ pl: 1e-7 })) : null, s0 = ok ? [cy(Ps, 0), cz(Ps, 0)] : [], len = ok ? Math.hypot(Ph.caps[0] - Ph.caps[3], Ph.caps[1] - Ph.caps[4], Ph.caps[2] - Ph.caps[5]) / U0 : 0;
  check('…with the bones named (CS2\'s file): half way through the fade the hips are half way (31 HU), the chest 9 HU over them, the head a third of its quarter turn round the chest (12.12 HU over it, 7 HU behind — not the straight line\'s 8 and 5), its capsule as long as filed; the fade starts at the body as it is and ends on the clip',
    ok && Math.abs(P0[0] - 31) < 1e-6 && Math.abs(P0[1] - 40) < 1e-6 && Math.abs(P0[2] - (40 + 14 * Math.sin(Math.PI / 3))) < 1e-6 && Math.abs(P0[3] + 7) < 1e-6 && Math.abs(len - 6) < 1e-6 && Math.abs(e[0] - 33) < 1e-6 && Math.abs(e[1] + 10) < 1e-6 && Math.abs(s0[0] - 63) < 1e-3 && Math.abs(s0[1]) < 1e-3,
    ok ? `hips ${P0[0].toFixed(3)}, chest ${P0[1].toFixed(3)}, head ${P0[2].toFixed(3)} / ${P0[3].toFixed(3)}, ${len.toFixed(3)} long · start ${s0.map(v => v.toFixed(3))} · end ${e.map(v => v.toFixed(3))}` : 'the named set was refused');
  useHitboxes(fake); }
check('planting: every capsule where the plant clip has it (the head down at 33 HU, 10 HU forward), not where the crouched hold stands; the look\'s pitch does not bend it (no aim layer over the plant)',
  across(33, -10, 1, still({ pl: .2 })) === 1 && across(49, 0, 1, still({ pl: .2 })) !== 1 && across(33, -10, 1, still({ pl: .2 }), 1) === 1 && across(49, 0, 1, still()) === 1);
// 7b. (round 2) The draw, the shot's kick and the defuse. oneStep: the draw's and the shot clip's start from the pose stream.
{ const s = {}, a = A.oneStep, st = () => [s.dw, s.sh].map(v => Number.isNaN(v) ? 'x' : v).join('/');
  a(s, 100, { n: 5 }, 'ak'); const s0 = st(); a(s, 150, { n: 5 }, 'usps'); const s1 = st(); a(s, 200, { n: 6 }, 'usps'); const s2 = st(); a(s, 300, { n: 7 }, 'usps'); const s3 = st(); a(s, 500, { n: 8 }, 'usps'); const s4 = st(); a(s, 550, { n: 8 }, 'knife'); const s5 = st(); a(s, 600, { n: 8, k: 1 }, 'knife'); const s6 = st(); a(s, 650, { n: 8, k: 2 }, 'knife'); const s7 = st();
  check('oneStep: a body\'s first pose starts nothing (joined, respawned: holding it already); another item in hand starts a draw at that pose; a new shot number starts the shot clip, one within 0.2 s of its start is the same clip, a later one a new clip; a switch ends it; a knife\'s swing number (shot.k) starts one too',
    s0 === 'x/x' && s1 === '150/x' && s2 === '150/200' && s3 === '150/200' && s4 === '150/500' && s5 === '550/x' && s6 === '550/x' && s7 === '550/650', [s0, s1, s2, s3, s4, s5, s6, s7].join(' '));
  check('newerOne: the clip begun last plays (1 the draw, 2 the shot, 0 neither)', A.newerOne(.3, .1) === 2 && A.newerOne(.1, .3) === 1 && A.newerOne(.2, NaN) === 1 && A.newerOne(NaN, .2) === 2 && A.newerOne(NaN, NaN) === 0 && A.newerOne(-1, -1) === 0);
  check('defuseT: seconds into the round\'s defuse for its defuser only', A.defuseT({ defuse: { by: 'bo', start: 1000 } }, 'bo', 2500) === 1.5 && Number.isNaN(A.defuseT({ defuse: { by: 'bo', start: 1000 } }, 'al', 2500)) && Number.isNaN(A.defuseT({}, 'bo', 2500)));
  const { createPoseHistory } = await import('../dist/lag-comp.js'), h = createPoseHistory(), E = EYE_STAND;
  h.record('b', 1000, { x: 0, y: E, z: 0, yaw: 0, ey: E, weapon: 'ak', shot: { n: 3 } }); h.record('b', 1050, { x: 0, y: E, z: 0, yaw: 0, ey: E, weapon: 'usps', shot: { n: 3 } }); h.record('b', 1100, { x: 0, y: E, z: 0, yaw: 0, ey: E, weapon: 'usps', shot: { n: 4 } });
  const q = h.at('b', 1025), q2 = h.at('b', 1075), q3 = h.at('b', 1100);
  check('lag-comp: the item and the draw of the pose drawn past (multiplayer.js draws a switch from its own pose) — between the pose before a switch and the switch\'s the old item, no draw; after it the new item, seconds since its draw; a shot clip from its pose',
    q.w === 'ak' && Number.isNaN(q.an.dr) && q2.w === 'usps' && Math.abs(q2.an.dr - .025) < 1e-9 && Number.isNaN(q2.an.sh) && Math.abs(q3.an.sh) < 1e-9 && Math.abs(q3.an.dr - .05) < 1e-9, `${q.w} ${q.an.dr} ${q2.w} ${q2.an.dr} ${q2.an.sh} ${q3.an.sh}`); }
{ const DR = RL(14), SH = RL(-14), DF = (() => { const d = []; for (let k = 0; k < 6; k++) { d.push(0, 55, 12, 0, 61, 12); for (const c of STAND.caps.slice(1)) d.push(...c.slice(0, 6)); d.push(...STAND.piv); } return { n: 6, d }; })();
  const ACT2 = { ...ACTS, upper: { sets: [{ st: DR, cr: DR }, { st: SH, cr: SH }], draw: { ak: 0 }, shoot: { ak: 1 }, throw: 1, td: .9 }, defuse: { st: { ...DF, e: .3, l: .2 }, cr: { ...DF, e: .3, l: .2 } } }, f2 = { version: 3, from: 'test', sides: { ct: side(ACT2), t: side(ACT2) } };
  const bad2 = [{ ...ACT2, upper: { ...ACT2.upper, draw: { ak: 5 } } }, { ...ACT2, upper: { ...ACT2.upper, sets: [{ st: { n: 11, d: [1] }, cr: DR }, { st: SH, cr: SH }] } }, { ...ACT2, defuse: { st: { ...DF, e: 0, l: .2 }, cr: { ...DF, e: .3, l: .2 } } }, { ...ACT2, defuse: { st: { ...DF, e: .5, l: .5 }, cr: { ...DF, e: .3, l: .2 } } }];
  const inst = useHitboxes(f2), info = H.hitboxInfo().acts;
  check('a set with draw / shot samples (acts.upper: shared sets by index) and the defuser\'s (acts.defuse: enter + one loop turn) installs; a draw naming no set, a short sample table, a defuse with no enter or longer than its samples is refused',
    inst && info?.draw === 1 && info.shoot === 1 && info.defuse && info.throw && bad2.every(a => !useHitboxes({ ...f2, sides: { ct: side(a), t: side(ACT2) } })) && useHitboxes(f2), JSON.stringify(info));
  check('drawing (½ s in: the head 14 HU back) the moved head is hit, not the hold\'s; the shot\'s kick (the head 14 HU forward) the same; both under way: the one begun last; a reload over both wins; past its samples the hold',
    across(63, 14, 0, still({ dr: .5 })) === 1 && across(63, 0, 0, still({ dr: .5 })) !== 1 && across(63, -14, 0, still({ sh: .5 })) === 1 && across(63, -14, 0, still({ dr: .9, sh: .5 })) === 1 && across(63, 14, 0, still({ dr: .5, sh: .9 })) === 1
    && across(63, 14, 0, still({ sh: .5, rl: .5 })) === 1 && across(63, 0, 0, still({ dr: 1.2 })) === 1, `${across(63, 14, 0, still({ dr: .5 }))} ${across(63, -14, 0, still({ sh: .5 }))}`);
  check('throwing (the throw\'s samples: here the head 14 HU forward) from the release on; a draw begun after the throw (the next item) takes over from its own start; past the throw clip\'s seconds (td) the hold',
    across(63, -14, 0, still({ th: .5 })) === 1 && across(63, 0, 0, still({ th: .5 })) !== 1 && across(63, 14, 0, still({ th: .7, dr: .5 })) === 1 && across(63, -14, 0, still({ th: .5, dr: .7 })) === 1 && across(63, 0, 0, still({ th: .95 })) === 1, [across(63, -14, 0, still({ th: .5 })), across(63, 0, 0, still({ th: .5 })), across(63, 14, 0, still({ th: .7, dr: .5 })), across(63, -14, 0, still({ th: .5, dr: .7 })), across(63, 0, 0, still({ th: .95 }))].join(' '));
  check('throwT: seconds since this thrower\'s newest grenade left his hand (the host\'s nade at), within 2 s; another\'s grenade or none: NaN; newestOf: the clip begun last of the draw, the shot and the throw',
    A.throwT([{ by: 'Bo', at: 1000 }, { by: 'Al', at: 1500 }, { by: 'Bo', at: 1800 }], 'Bo', 2000) === .2 && Number.isNaN(A.throwT([{ by: 'Al', at: 1500 }], 'Bo', 2000)) && Number.isNaN(A.throwT([{ by: 'Bo', at: 1000 }], 'Bo', 3500)) && Number.isNaN(A.throwT(null, 'Bo', 1))
    && A.newestOf(.5, .3, .1) === 3 && A.newestOf(.05, .3, .1) === 1 && A.newestOf(.5, .05, .1) === 2 && A.newestOf(NaN, NaN, .1) === 3 && A.newestOf(.2, NaN, NaN) === 1 && A.newestOf(NaN, NaN, NaN) === 0);
  check('defusing: the whole body where the defuse clip has it (the head at 58 HU, 12 HU forward), on through its loop (2.05 s: the loop\'s turn again); a plant, a reload, a draw over it win; no defuse: the hold',
    across(58, 12, 0, still({ df: .2 })) === 1 && across(63, 0, 0, still({ df: .2 })) !== 1 && across(58, 12, 0, still({ df: 2.05 })) === 1 && across(63, 14, 0, still({ df: .2, dr: .5 })) === 1 && across(63, 0, 0, still()) === 1 && across(58, 12, 0, still()) !== 1);
  useHitboxes(fake); }
// 8. The host = the shooter: traceShot from the rewound pose and the round's plant.
{ const { traceShot, SHOT_TOL, PLANT_SEEN, STEP_EASE } = await import('../dist/combat-logic.js'), wpn = W.weaponById('ak');
  const shoot = (yHU, zHU, to, game = { combat: { d: { teams: { bo: 'ct' } } } }, now = Date.now()) => { const eye = [-40 * U0, yHU * U0, zHU * U0]; try { return traceShot(game, wpn, { eye, look: [0, -Math.PI / 2], pu: [0, 0], ia: 0 }, 0, null, to, 'Bo', now).hits[0].zone; } catch { return null; } };
  const to = (x = {}) => ({ x: 0, y: EYE_STAND, z: 0, fy: 0, ey: EYE_STAND, yaw: 0, crouched: false, weapon: 'ak', shot: { pitch: 0 }, ...x });
  const r1 = shoot(63, 14, to({ hbAnim: still({ rl: .5, dk: 0 }) })), r0 = shoot(63, 14, to()), M = (EYE_STAND + EYE_DUCK) / 2, r2 = shoot(56, 0, to({ y: M, ey: M })), r3 = shoot(67, 0, to({ y: M, ey: M })), r3s = shoot(67, 0, to());
  const now = 10000, game = { combat: { d: { teams: { bo: 't' }, round: { plant: { by: 'bo', start: now - 300 } } } } }, r4 = shoot(33, -10, to({ crouched: true, y: EYE_DUCK, ey: EYE_DUCK }), game, now), r5 = shoot(33, -10, to({ crouched: true, y: EYE_DUCK, ey: EYE_DUCK }), { combat: { d: { teams: { bo: 't' }, round: {} } } }, now);
  check('the host (traceShot): mid-reload the moved head is a head shot (still: a miss); half way down (the eye half way: crouch bit still off) the head at 56 HU, not at 67 where a standing body\'s is; the round\'s planter hit where he kneels — not a body not planting', r1 === 'head' && r0 === null && r2 === 'head' && r3 !== 'head' && r3s === 'head' && r4 === 'head' && r5 !== 'head', `${r1} ${r0} ${r2} ${r3} ${r3s} ${r4} ${r5}`);
  check('…the plant moment is the host\'s now less PLANT_SEEN (a LAN hit is seconds-fresh: tens of ms)', PLANT_SEEN >= 0 && PLANT_SEEN <= 60);
  { useHitboxes({ version: 3, from: 'test', sides: { ct: side({ ...ACTS, upper: { sets: [{ st: RL(14), cr: RL(14) }], draw: { ak: 0 }, shoot: { ak: 0 } }, defuse: { st: { ...(() => { const d = []; for (let k = 0; k < 6; k++) { d.push(0, 55, 12, 0, 61, 12); for (const c of STAND.caps.slice(1)) d.push(...c.slice(0, 6)); d.push(...STAND.piv); } return { n: 6, d }; })(), e: .3, l: .2 }, cr: { ...(() => { const d = []; for (let k = 0; k < 6; k++) { d.push(0, 55, 12, 0, 61, 12); for (const c of STAND.caps.slice(1)) d.push(...c.slice(0, 6)); d.push(...STAND.piv); } return { n: 6, d }; })(), e: .3, l: .2 } } }), t: side(ACTS) } });
    const gd = { combat: { d: { teams: { bo: 'ct' }, round: { defuse: { by: 'bo', start: now - 500 } } } } }, d1 = shoot(58, 12, to(), gd, now), d0 = shoot(58, 12, to(), { combat: { d: { teams: { bo: 'ct' }, round: {} } } }, now);
    check('the host (traceShot): the round\'s defuser hit where the defuse clip has him; not a body that is not defusing', d1 === 'head' && d0 !== 'head', `${d1} ${d0}`); useHitboxes(fake); }
  { const { createPoseHistory, rewound } = await import('../dist/lag-comp.js'), E = EYE_STAND, ST = 18 * U0;
    // a shooter's poses 33 ms apart, standing still (flat) or stepping up an 18 HU riser at 1000 ms (step); shot at `at`
    const hist = step => { const h = createPoseHistory(); for (let s = 500, k = 0; s <= 1300; s += 33, k++) { const up = step && s >= 1000 ? ST : 0; h.record('me', s, { x: -40 * U0, y: up + E, z: 0, yaw: -Math.PI / 2, ey: E }); } return h; };
    const go = (h, at, dy) => { const me = rewound(h, [{ id: 'me', pose: { x: -40 * U0, y: E, z: 0 } }], { type: 'hit', target: 'bo', ct: at }, 'me')[0].pose; try { traceShot({ combat: { d: { teams: {} } } }, wpn, { eye: [-40 * U0, me.y + dy, 0], look: [0, -Math.PI / 2], pu: [0, 0], ia: 0 }, 0, me, null, 'Bo'); return true; } catch (e) { return e.message; } };
    const flat = hist(false), step = hist(true), ef = flat.ease('me', 1040), es = step.ease('me', 1040), el = step.ease('me', 1300);
    check('the host takes a shot whose eye is the shooter\'s view eased over a step it just took (lag-comp ease: the feet\'s jump between poses, fading as the view lets go, ≤ STEP_EASE), and never more: a body that has not stepped (standing, crouched behind cover) gets nothing off the eye check (round 8: a flat STEP_EASE took 45 HU off every shot)',
      ef === 0 && es > 2 && es <= STEP_EASE && el < .1 && go(step, 1040, SHOT_TOL.eye + 2) === true && go(flat, 1040, SHOT_TOL.eye + 2) !== true && go(flat, 1040, -(SHOT_TOL.eye + 1)) !== true && go(flat, 1040, 2.77) === true && go(step, 1300, SHOT_TOL.eye + 2) !== true && go(step, 1040, SHOT_TOL.eye + STEP_EASE + .5) !== true,
      `${[go(step, 1040, SHOT_TOL.eye + 2), go(flat, 1040, SHOT_TOL.eye + 2), go(flat, 1040, -(SHOT_TOL.eye + 1)), go(flat, 1040, 2.77), go(step, 1300, SHOT_TOL.eye + 2), go(step, 1040, SHOT_TOL.eye + STEP_EASE + .5)].join(" ")} · ease flat ${ef.toFixed(2)}, just stepped ${es.toFixed(2)}, 260 ms on ${el.toFixed(3)} units`); } }
// 8b. (1.9.4 round 8) The jump: its take-off and landing from the pose stream (gd-agent-anim airStep / airAt), the
// weights the drawn body and the capsules share (airWeights), lag-comp's rewind, and the capsules' legs blending the jump
// clip, the in-air pose and the landing's knee dip as drawn (a made-up set: pelvis 32 HU still, the jump clip 32 + 2k HU
// at its k-th sample, in the air 40 HU, the dip 24 HU — the head moves with the pelvis).
{ const { airStep, airAt, airWeights, AIR_RATE, DIP_W, DIP_S } = A, G = 8, st = {}, q = [];   // (MV_GROUND = 8)
  for (const [s, mv] of [[0, G], [33, G], [66, 0], [99, 0], [300, 0], [333, G], [366, G]]) { airStep(st, s, mv); q.push({ s, ja: st.ja, ld: st.ld }); }
  const an1 = airAt({ air: true, lad: false }, q[3], 100), an2 = airAt({ air: false, lad: false }, q[6], 400), an0 = airAt({ air: false, lad: false }, q[1], 40), W1 = airWeights(an1, {}), W2 = airWeights(an2, {}), W9 = airWeights({ air: true, ja: NaN }, {});
  check('airStep / airAt: the take-off and the landing stamped half way between the ground and the air pose (where the drawn bits flip); seconds since the take-off in the air, since the landing on the ground, the last jump\'s time in the air; a body\'s first poses: none',
    q[2].ja === 49.5 && q[5].ld === 316.5 && Number.isNaN(q[1].ja) && Math.abs(an1.ja - .0505) < 1e-9 && Number.isNaN(an1.ld) && Math.abs(an2.ld - .0835) < 1e-9 && Math.abs(an2.at - .267) < 1e-9 && Number.isNaN(an0.ld) && Number.isNaN(an0.ja), JSON.stringify([q[2], q[5], an1, an2]));
  check('airWeights: the air pose eases in at e^(−15 t) from the take-off (the jump clip from 0), out from the landing from where the jump left it, the knee dip 0.45 at the touch-down gone in 0.25 s; no stamp in the air (an older pose): the in-air pose at once',
    Math.abs(W1.aw - (1 - Math.exp(-AIR_RATE * .0505))) < 1e-12 && W1.jt === an1.ja && W1.dip === 0 && Math.abs(W2.aw - (1 - Math.exp(-AIR_RATE * .267)) * Math.exp(-AIR_RATE * .0835)) < 1e-12 && Math.abs(W2.dip - DIP_W * (1 - .0835 / DIP_S)) < 1e-12 && W9.aw === 1 && W9.jt === 9);
  const { createPoseHistory, rewound } = await import('../dist/lag-comp.js'), h = createPoseHistory(), ga = [0, 0, 0, 0];
  for (const [s, mv] of [[0, G], [33, G], [66, 0], [99, 0], [300, 0], [333, G], [366, G]]) h.record('b', s, { x: 0, y: EYE_STAND, z: 0, yaw: 0, ey: EYE_STAND, ga, mv });
  const r1 = h.at('b', 90).an, r2 = h.at('b', 360).an, rw = rewound(h, [{ id: 'b', pose: { x: 0, y: 0, z: 0, yaw: 0 } }], { type: 'hit', target: 'b', seen: 120 }, 'a')[0].pose.hbAnim;
  check('lag-comp: the host\'s rewound pose carries the same take-off / landing (as every page draws it, multiplayer.js place)', r1.air && Math.abs(r1.ja - .0405) < 1e-9 && !r2.air && Math.abs(r2.ld - .0435) < 1e-9 && Math.abs(r2.at - .267) < 1e-9 && Math.abs(rw.ja - .0705) < 1e-9, JSON.stringify([r1.ja, r2.ld, r2.at, rw.ja]));
  const J = Array.from({ length: 9 }, (_, k) => smp(32 + 2 * k, 0, 0)).flat(), cj = () => ({ ...clsSet(), air: smp(40, 0, 0), jump: J, jd: .4, dip: smp(24, 0, 0) });
  const sj = side(ACTS); sj.loco = { ...sj.loco, cls: { rifle: cj(), pistol: cj(), knife: cj() } };
  const okJ = useHitboxes({ version: 3, from: 'test', sides: { ct: sj, t: sj } }), on = x => still({ on: true, ...x }), hy = an => hitboxAnimPose('ak', 0, 'ct', an, 0).caps[1] / U0, base = hy(on()), aw = 1 - Math.exp(-AIR_RATE * .1);
  const dIn = hy(on({ air: true, ja: .1 })) - base, dLate = hy(on({ air: true, ja: 2 })) - base, d0 = hy(on({ air: true, ja: 0 })) - base, dOld = hy(on({ air: true })) - base;
  const A2 = 1 - Math.exp(-AIR_RATE * 1), awL = A2 * Math.exp(-AIR_RATE * .05), dip = DIP_W * (1 - .05 / DIP_S), g = (1 - awL) * (1 - dip), pel = (dip * 24 + g * 32 + awL * 40) / (dip + g + awL), dLand = hy(on({ ld: .05, at: 1 })) - base;
  check('the capsules\' legs as drawn: at the take-off the still legs (head unmoved), 0.1 s on the jump clip there by the air pose\'s share (4·(1 − e^(−1.5)) HU up), in the air past the clip the in-air pose (8 HU), on landing the knee dip, the air pose and the still legs blended as the mixer does; a pose without stamps: the in-air pose at once, as before',
    okJ && Math.abs(d0) < 1e-6 && Math.abs(dIn - 4 * aw) < 1e-6 && Math.abs(dLate - 8) < 1e-6 && Math.abs(dLand - (pel - 32)) < 1e-6 && Math.abs(dOld - 8) < 1e-6, [d0, dIn, 4 * aw, dLate, dLand, pel - 32, dOld].map(v => v.toFixed(4)).join(' '));
  useHitboxes(fake);
  const ca = src('dist/cs2-agents.js'), mp = src('dist/multiplayer.js');
  check('wiring (round 8): the drawn agent takes the jump\'s weights from the stamps (airWeights); multiplayer.js stamps the poses and draws the nearer pose\'s; a timed clip no longer asked for goes at once (no free-running reload when the moment drawn steps back); the moment drawn never steps back; a far body animated every frame through a fast clip',
    ca.includes('if (an && an.ja !== undefined && !s.dead) { airWeights(an, AWD); airW = AWD.aw; jumpT = AWD.jt; dipK = AWD.dip; }') && ca.includes('if (oneName === name || timed) stopOne();') && ca.includes('if (timed) stopOne(); else { oneT = Math.max(oneT, oneD - .15);')
    && mp.includes('ja:airStep(model.as??={},st,p.pose.mv).ja,ld:model.as.ld') && mp.includes('airAt(m.an,k<.5?a:b,m.seen)') && mp.includes('airAt(m.an,f,m.seen)') && mp.includes('let rt=now;if(m.rtHi>rt&&m.rtHi-rt<600&&!m.clkNew)rt=m.rtHi;m.rtHi=rt;') && mp.includes('m.clkAt=now;m.clkNew=fresh;')
    && mp.includes('adt=m.g.visible?(fast?dt:agentAnimDt(')); }
// 9. No allocation per ray, any state. (1.9.4 round 5) Measured in a fresh Node with only gd-hitboxes.js loaded, as
// tests/gd-hitboxes.mjs part 6: in this process (three.js and the game's modules loaded first) V8 inlines differently and
// the doubles a caller passes to a call it does not inline are boxed by the CALLER — 13–33 bytes a ray on Node 22 with
// the CS2 files present (the verifier), none of it rayHit's. States: mid-reload, walking mid-reload, planting, standing up
// from the plant (its fade out), still part way down, still.
{ const kid = `
const H = await import(${JSON.stringify(new URL('../dist/gd-hitboxes.js', import.meta.url).href)}), U0 = (await import(${JSON.stringify(new URL('../dist/weapons-data.js', import.meta.url).href)})).HU;
H.useHitboxes(${JSON.stringify(fake)}); const O = { zone: null, group: 0, box: -1 }, FLB = new Float64Array(15); FLB[0] = .2; FLB[1] = -.1; FLB[2] = .05; FLB[6] = .03; FLB[14] = .04;
// (final) Every state one object shape with its numbers kept as doubles from the start, as the game's are (lag-comp acts and
// multiplayer place fill the same keys in the same order): rayHit reads a state's doubles unboxed only while it sees few
// shapes — the same keys made in 13 different ways read through V8's generic path, which boxes every double it loads
// (105 bytes a ray, none of it the game's).
const still = (x = {}) => { const o = { on: false, gp: .5, vx: .5, vz: .5, ly: .5, air: false, lad: false, rl: NaN, pl: NaN, dr: NaN, sh: NaN, df: NaN, th: NaN, pc: NaN, pt: NaN, dc: NaN, dt: NaN, yw: NaN, fl: null, ja: NaN, ld: NaN, at: NaN }; o.gp = 0; o.vx = 0; o.vz = 0; o.ly = 0; return Object.assign(o, x); };
const D = new Float64Array(64); for (let i = 0; i < 64; i++) D[i] = Math.sin(i * 7.3);
const base = [still({ rl: .3 }), still({ on: true, gp: .3, vx: 2, vz: -10, ly: .2, rl: .6 }), still({ pl: .2 }), still({ pl: .53 }), still(), still(), still({ on: true, gp: .1, vx: -7, vz: 3, ly: -.1 }), still({ on: true, gp: .6, vx: 9, vz: 9, air: true, ja: .12 }), still({ on: true, gp: .2, vx: 0, vz: 12, ld: .1, at: .4 }),
  still({ pc: .05, pt: .3 }), still({ on: true, gp: .4, vx: 3, vz: 3, yw: .7 }), still({ on: true, gp: .4, vx: 3, vz: -9, fl: FLB }), still({ fl: FLB, rl: .2 })];   // (round 9: walking, a jump's take-off, a landing too; final: a plant let go of, a body turned since it was animated, the hit flinch walking and mid-reload)
// (final) The measuring loop allocates nothing itself, so nothing is taken off and rayHit's bytes are counted as they are:
// round 9 took off the boxing of the same loop calling a do-nothing function, but the optimized loop boxed its doubles
// for that call and not for rayHit — about 40 bytes a ray too much came off, and a 16-byte heap number a ray in rayHit
// still passed (verifier). Now every argument is a number boxed once before the passes (arrays of tagged values: [null,
// …]), every state is made before them (13 moments of each: another pose every ray, so each ray poses the body), and the
// loop is never optimized (it passes those boxes as they are; an optimized loop unboxes and re-boxes them). The
// do-nothing callee is still measured — as the check that the loop is silent: it must read 0.
const NS = base.length, NV = 13, states = base.map(s => Array.from({ length: NV }, (_, v) => still({ ...s, gp: v / NV, rl: s.rl >= 0 ? v / 14 : s.rl })));
const tag = f => { const a = [null]; for (let k = 0; k < 64; k++) a.push(f(k) + 1e-9); return a; };   // ([null, …]: tagged elements — each number a heap number made here, once)
const OX = tag(k => -40 * U0 + D[k]), OY = tag(k => (20 + 40 * Math.abs(D[(k + 3) & 63])) * U0), OZ = tag(k => D[(k + 7) & 63] * 10 * U0), YW = tag(k => D[(k + 11) & 63]), PI = tag(k => D[(k + 5) & 63] * .5), DK = [null, 0, .25, .5, .75, 1];
const QQ = process.env.GD_ALLOC_Q === undefined ? -1 : +process.env.GD_ALLOC_Q;   // (one state alone, 0–12: to find which one allocates)
function run(n, F) { let hits = 0; for (let i = 0; i < n; i++) { const k = (i & 63) + 1, q = QQ < 0 ? i % NS : QQ, s = states[q][i % NV], t = F(OX[k], OY[k], OZ[k], 1, 0, 0, 0, 0, 0, YW[k], q === 4 ? DK[3] : DK[(i % 5) + 1], 0, O, 'ak', q === 3 ? 't' : 'ct', PI[k], s); if (t > 0) hits++; } return hits; }
// (counted so no garbage collection can hide it, as tests/gd-hitboxes.mjs part 6 — a 64 MB new space, no pass a scavenge ran in counted)
const { PerformanceObserver, constants: PC } = await import('node:perf_hooks'); let minor = 0; new PerformanceObserver(l => { for (const e of l.getEntries()) if (e.detail?.kind === PC.NODE_PERFORMANCE_GC_MINOR) minor++; }).observe({ entryTypes: ['gc'] }); const tick = () => new Promise(r => setTimeout(r, 0));
function ctl(ox, oy, oz, dx, dy, dz, fx, fy, fz, yaw, crouched, pad, out, held, side, pitch, an) { return ox > 1e9 ? 1 : -1; }
eval('%NeverOptimizeFunction(ctl)'); eval('%NeverOptimizeFunction(run)'); run(3e5, H.rayHit); run(3e5, ctl); const NP = 2e5, pass = async F => { gc(); await tick(); const g0 = minor, m0 = process.memoryUsage().heapUsed, h = run(NP, F), d = process.memoryUsage().heapUsed - m0; await tick(); return minor === g0 ? { d, h } : null; };
let best = Infinity, hits = 0, scav = 0, box = Infinity; for (let p = 0; p < 6; p++) { const c = await pass(ctl), r = await pass(H.rayHit); if (!c || !r) { scav++; continue; } if (c.d < box) box = c.d; if (r.d - r.h * 16 < best - hits * 16) { best = r.d; hits = r.h; } if (p >= 2) break; }
console.log(JSON.stringify({ best: Number.isFinite(best) ? best : null, hits, scav, box: Number.isFinite(box) ? box : null, np: NP }));`;
  const { execFileSync } = await import('node:child_process'); let r = null; try { r = JSON.parse(execFileSync(process.execPath, ['--expose-gc', '--allow-natives-syntax', '--min-semi-space-size=64', '--max-semi-space-size=64', '--input-type=module', '-'], { input: kid, encoding: 'utf8' })   /* (the script on stdin, not as -e's argument: Linux refuses one argument over 128 KB — E2BIG on CI) */.trim().split('\n').pop()); } catch (e) { console.log(String(e.stdout || e.message).slice(0, 400)); }
  check('rayHit allocates nothing per ray mid-reload, planting, standing up from the plant, part way down, walking, walking mid-reload, jumping, landing, a plant let go of, turned since it was animated, flinching (heap growth over 200 000 rays, each posing the body anew, under 1 byte a ray beyond the returned distance\'s 16-byte box a hit; nothing taken off — the measuring loop itself reads under 1 byte a ray on a do-nothing callee; a 64 MB new space, no pass with a scavenge counted: every byte allocated shows, one 16-byte heap number a ray fails; gd-hitboxes alone in a fresh Node)', !!r && Number.isFinite(r.best) && Number.isFinite(r.box) && Math.abs(r.box) / r.np < 1 && (r.best - r.hits * 16) / r.np < 1 && r.hits > r.np / 20, r ? `${(r.best / 1024).toFixed(1)} KB, ${r.hits} hits: ${((r.best - r.hits * 16) / r.np).toFixed(2)} bytes a ray; the loop alone ${(r.box / r.np).toFixed(2)} bytes a ray (${r.scav} pass pairs with a scavenge set aside)` : 'the measuring Node failed'); }
// 9b. (1.9.4 round 5) The plant's last 0.15 s: the capsules fade out of the plant with the drawn clip (gd-hitboxes plantOut),
// into the hold the body has now — not the plant's full pose to its last sample, then the hold at once (the head 13.7 HU
// off the drawn head as the planter stood up). Made-up set: 6 samples at 10 a second (the clip's end D = 0.6 s), the head
// sampled at (0, 30…36, −10), the crouched hold's at (0, 46…52, 0), the standing one's at (0, 60…66, 0).
{ useHitboxes(fake); const head = (pl, dk = 0) => { const P = hitboxAnimPose('ak', dk, 't', still({ pl }), 0); return [P.caps[1] / U0, P.caps[2] / U0]; }, near = (a, b) => Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(a[1] - b[1]) < 1e-6;
  const a = head(.3), b = head(.46), c = head(.525), d = head(.6), e = head(.525, 1), f = head(.44);
  // .46: w = 0.933, a sample there: s + (1 − w)(H − Hc) = 30 + 0.067 × 14; .525: past the last sample (0.5): w = 0.5, k = w / w(0.5) = 0.75 → 0.5·60 + 0.5·46 + 0.75·(30 − 46) = 41, z 0.75·(−10); crouched: H = Hc → 46 − 12 = 34
  check('the planter\'s capsules fade out of the plant over its last 0.15 s with the drawn clip, into the hold the body has now (standing or crouched); the full plant before that, the hold after it', near(a, [30, -10]) && near(f, [30, -10]) && near(b, [30 + (1 - (.6 - 1e-6 - .46) / .15) * 14, -10]) && Math.abs(c[0] - 41) < 1e-3 && Math.abs(c[1] + 7.5) < 1e-3 && Math.abs(e[0] - 34) < 1e-3 && near(d, [60, 0]), `${a} ${f} ${b} ${c} ${e} ${d}`);
  const t = rayHit(-40 * U0, 41 * U0, -7.5 * U0, 1, 0, 0, 0, 0, 0, 0, 0, 0, O, 'ak', 't', 0, still({ pl: .525 })), z = O.zone;
  check('…and rayHit hits that head where it is then (its bounds cover the pose part way up)', t > 0 && z === 'head', `${t} ${z}`); }
// 9c. (final) A plant / defuse let go of: the clip stays where it stopped and fades out over LET_GO (0.15 s) — the capsules
// with the drawn body (it popped to standing in one frame: the head 20–30 HU in a frame). Made-up set: the plant's head
// at (0, 30…36, −10), the standing hold's at (0, 60…66, 0).
{ useHitboxes(fake); const { LET_GO, cancelT } = A, { stopPlant, stopDefuse } = await import('../dist/arena-defuse.js');
  const head = an => { const P = hitboxAnimPose('ak', 0, 't', still(an), 0); return [P.caps[1] / U0, P.caps[2] / U0]; }, near = (a, b) => Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(a[1] - b[1]) < 1e-6;
  const h0 = head({ pc: 0, pt: .3 }), hm = head({ pc: LET_GO / 2, pt: .3 }), he = head({ pc: LET_GO, pt: .3 }), live = head({ pl: .3, pc: .05, pt: .1 }), none = head({ pc: NaN, pt: .3 });
  check('a plant let go of (an.pc seconds ago, an.pt into the clip): the capsules where the clip had them, then half way to the pose the body has now at half the fade, the hold at its end; a plant running again comes first; no record: the hold',
    near(h0, [30, -10]) && near(hm, [45, -5]) && near(he, [60, 0]) && near(live, [30, -10]) && near(none, [60, 0]) && LET_GO === .15, `${h0} | ${hm} | ${he} | ${live} | ${none}`);
  const t = rayHit(-40 * U0, 48 * U0, -5 * U0, 1, 0, 0, 0, 0, 0, 0, 0, 0, O, 'ak', 't', 0, still({ pc: LET_GO / 2, pt: .3 })), z = O.zone;
  check('…and rayHit hits that head part way up (its bounds are the fading pose\'s own)', t > 0 && z === 'head', `${t} ${z}`);
  const r = { plant: { by: 'bo', start: 1000 }, defuse: { by: 'al', start: 2000 } }; stopPlant(r, 1300); stopDefuse(r, 3250); const r2 = { plant: null }; stopPlant(r2, 5); stopDefuse(r2, 5);
  check('the host leaves who, when and how far into the clip (arena-defuse stopPlant / stopDefuse: round.pc / round.dc); cancelT: seconds since, for that body, for LET_GO only',
    r.plant === null && r.defuse === null && r.pc.by === 'bo' && r.pc.at === 1300 && r.pc.t === .3 && r.dc.by === 'al' && r.dc.t === 1.25 && r2.pc === undefined && r2.dc === undefined
    && cancelT(r.pc, 'bo', 1375) === .075 && Number.isNaN(cancelT(r.pc, 'al', 1375)) && Number.isNaN(cancelT(r.pc, 'bo', 1450)) && Number.isNaN(cancelT(r.pc, 'bo', 1299)) && Number.isNaN(cancelT(undefined, 'bo', 1375)), JSON.stringify([r.pc, r.dc]));
  const ad = src('dist/arena-defuse.js'); check('every way a plant or defuse stops short on the host goes through them (the key let go, a step, a look away, down, the round over, a bot taken over) — only a completed plant clears round.plant itself', (ad.match(/r\.plant = null/g) || []).length === 2 && (ad.match(/r\.defuse = null/g) || []).length === 2 && (ad.match(/stopPlant\(r, now\)/g) || []).length >= 4 && (ad.match(/stopDefuse\(r, now\)/g) || []).length >= 5, `${(ad.match(/r\.plant = null/g) || []).length} ${(ad.match(/r\.defuse = null/g) || []).length}`);
  // the gait of the facing the limbs were drawn for (an.yw)
  const walk = still({ on: true, gp: .25, vx: 0, vz: -130 * HU }), a0 = hitboxAnimPose('ak', 0, 'ct', walk, 0), a1 = hitboxAnimPose('ak', 0, 'ct', walk, 1), a2 = hitboxAnimPose('ak', 0, 'ct', { ...walk, yw: 0 }, 1), dif = (x, y) => Math.max(...Array.from(x.caps, (v, i) => Math.abs(v - y.caps[i])));
  check('a body that has turned since its limbs were animated (an.yw: the facing then) keeps that facing\'s gait — not the one of the facing it has now', dif(a0, a2) < 1e-12 && dif(a0, a1) > 1e-3, `${dif(a0, a2)} ${dif(a0, a1).toFixed(4)}`); }
// 10. Wiring.
{ const mp = src('dist/multiplayer.js'), lab = src('dist/lab.js'), wp = src('dist/weapons.js'), ca = src('dist/cs2-agents.js'), lc = src('dist/lag-comp.js'), cl = src('dist/combat-logic.js');
  check('multiplayer.js: each pose\'s reload, draw and shot stamps in the buffer (reloadStep / oneStep, as the host\'s history), the duck and those clips at the drawn moment (place), the plant, the defuse and the throw from the round; the agent drawn with duck / rlT / plT / drT / shT / dfT / thT (timed), no reload from when its pose arrived',
    mp.includes('r:reloadStep(model.rk??={},st,p.pose.shot,p.pose.weapon),rw:model.rk.w') && mp.includes('m.an.dk=duckOf(m.iey);m.an.rl=sinceStamp(b.r,m.seen);m.an.dr=sinceStamp(b.dw,m.seen);m.an.sh=sinceStamp(b.sh,m.seen);') && mp.includes('m.an.pl=plantT(rr,rk,hn);m.an.df=defuseT(rr,rk,hn);m.an.th=G.mode===\'arena\'?throwT(G.combat?.nades,m.name,hn):NaN;m.an.pc=cancelT(rr?.pc,rk,hn);m.an.pt=rr?.pc?+rr.pc.t:NaN;m.an.dc=cancelT(rr?.dc,rk,hn);m.an.dt=rr?.dc?+rr.dc.t:NaN;') && mp.includes(",duck:m.an?.dk,rlT:m.an?.rl,plT:m.an?.pl,drT:m.an?.dr,shT:m.an?.sh,dfT:m.an?.df,thT:m.an?.th,pcT:m.an?.pc,ptT:m.an?.pt,dcT:m.an?.dc,dtT:m.an?.dt,timed:true") && mp.includes("act:(act==='reload'?null:act)"));
  check('lab.js / weapons.js: the shooter\'s own trace and the tracers use the same duck and state', lab.includes('tg.turn,tg.duck??!!tg.crouched,0,null') && lab.includes('an:(m.anD||m.an)?{...(m.anD||m.an)}:null') && wp.includes('tgt.duck ?? !!tgt.crouched'));
  check('lab.js sends the movement\'s own eye (feet + the duck\'s eye height, no step easing) as the pose\'s eye — walking up stairs drew others half crouched — and the spectator eases a watched eye over a step as your own view does',
    lab.includes('eyeY:gm&&amEyeY!==null?amClk.y+amEyeY:undefined') && mp.includes('y:Number.isFinite(extras.eyeY)?extras.eyeY:camera.position.y') && src('dist/arena-spectate.js').includes('const e = stepEased(t);'));
  { const { easeStep } = await import('../dist/arena-spectate.js'), S0 = { id: null, fy: NaN, off: 0 }, st = 18 * HU, eyes = [];   // a watched player walking up four 18 HU steps (one each 0.2 s), 60 frames a second
    let fy = 0; for (let f = 0; f < 120; f++) { if (f % 12 === 0 && f > 0 && f <= 48) fy += st; eyes.push(fy + easeStep(S0, 'b', fy, true, 1 / 60)); }
    const jumps = eyes.slice(1).map((e, i) => e - eyes[i]), big = Math.max(...jumps.map(Math.abs)), end = eyes[119] - fy, S1 = { id: 'b', fy: 0, off: 0 }, tp = easeStep(S1, 'b', 40, true, 1 / 60), S2 = { id: 'b', fy: 0, off: 1 }, other = easeStep(S2, 'c', .5, true, 1 / 60);
    check('the spectator\'s eye over a watched player\'s steps: no jump of over a third of a step in a frame (the feet step 18 HU at once; your own view eases the same, 16/s), settled on the true eye 1 s after the last step; a teleport or someone else watched starts over (no easing)', big < st / 3 && Math.abs(end) < 1e-3 && tp === 0 && other === 0, `largest frame step ${(big / HU).toFixed(1)} HU, left ${(end / HU).toFixed(3)} HU`); }
  check('lag-comp.js records the reload stamp with each pose; combat-logic traceShot passes the duck (an.dk) and the plant (round, now)', lc.includes('reloadStep(h.rk ??= {}, s, pose.shot, pose.weapon)') && cl.includes('traceShot(game, wpn, a, shotN, from, to, target.name, now)') && /rayHit\([^;]*crd, 0, SZ/.test(cl));
  check('cs2-agents.js: the duck drives the crouch blend; reload / plant clips held at the given moment; the crouched hold\'s chest and gun blended by how far down (not switched at half way)',
    ca.includes('if (Number.isFinite(s.duck)) cr = Math.max(0, Math.min(1, s.duck));') && ca.includes('synced(reloadClipOf(gid, cls, 0), false, rlT, dt, reloadClipOf(gid, cls, 1))') && ca.includes('if (oneC) oneC.setEffectiveWeight(ow * cr)') && ca.includes('aq2.slerpQuaternions(holdBase, holdBaseC, cr)') && ca.includes('cr <= 0 ? offP : cr >= 1 ? offPC : offMix(cr)') && !ca.includes('aq2.copy(cr > .5 ? holdBaseC : holdBase)')); }

// ── Part 2: CS2's agents ──
const ROOT = [process.env.GD_ASSETS_DIR, 'user-assets'].filter(Boolean).find(r => existsSync(path.join(r, 'manifest.json')));
const MAN = ROOT ? JSON.parse(readFileSync(path.join(ROOT, 'manifest.json'), 'utf8')).models || {} : {};
if (!ROOT || !MAN.agents?.ct || !MAN.agentAnims || !MAN.hitboxes?.file || !existsSync(path.join(ROOT, MAN.agents.ct.file))) { console.log(`SKIP (part 2): no CS2 agents / hit boxes on this computer · ${pass} passed, ${fail} failed`); console.log((fail ? 'FAIL' : 'PASS') + `: hit boxes as drawn · ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); }
globalThis.self ??= globalThis; globalThis.createImageBitmap ??= async () => ({ width: 1, height: 1, close() {} });
{ const w = console.warn; console.warn = (...a) => { if (!/PropertyBinding|ragdoll/.test(String(a[0]))) w(...a); }; }
const THREE = await import('../dist/three.module.js'), CA = await import('../dist/cs2-agents.js'), { gltfLoader } = await import('../dist/gltf-loader.js'), S = await import('../tools/import-cs2-sleeves.mjs');
const parse = f => { const b = readFileSync(path.join(ROOT, f)); return new Promise((res, rej) => gltfLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '', res, rej)); };
const jf = f => existsSync(path.join(ROOT, f)) ? JSON.parse(readFileSync(path.join(ROOT, f), 'utf8')) : null;
const [ct, tt, anims] = await Promise.all([parse(MAN.agents.ct.file), parse(MAN.agents.t.file), parse(MAN.agentAnims.file)]);
CA.useAgents({ ct: ct.scene, t: tt.scene }, anims.animations, { holds: jf('holds/holds.json'), clips: jf('holds/holds-clips.json') });
const HB = jf(MAN.hitboxes.file);
if (!HB?.sides?.ct?.acts) { check('the imported hit box file carries the reload and plant clips (acts: node tools/import-cs2-sleeves.mjs --hitboxes-only --rebake)', false, 'version ' + HB?.version + ', no acts'); }
else { useHitboxes(HB);
  let seed = 4242; const rnd = () => (seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296;
  const err = (a, item, dk, side, an) => { const drawn = S.hangBoxes(THREE, a, HB.raw[side].boxes), P = hitboxAnimPose(item, dk, side, an, 0); let w = 0, head = 0;
    for (let j = 0; j < drawn.length; j++) for (let e = 0; e < 6; e += 3) { const d = Math.hypot(P.caps[j * 8 + e] / HU - drawn[j][e], P.caps[j * 8 + e + 1] / HU - drawn[j][e + 1], P.caps[j * 8 + e + 2] / HU - drawn[j][e + 2]); w = Math.max(w, d); if (j === 0) head = Math.max(head, d); } return [w, head]; };
  const q = (l, p) => [...l].sort((x, y) => x - y)[Math.min(l.length - 1, Math.floor(l.length * p))];
  // a. Every reload clip, standing and crouched, both sides: the agent drawn at a moment of its reload (rlT) vs the capsules at that moment.
  { const per = {}, all = [], heads = [], before = []; const keys = Object.keys(HB.sides.ct.acts.reload);
    for (const side of ['ct', 't']) for (const item of keys) for (const dk of [0, 1]) { const aim = S.aimOf(W.weaponById, item), set = HB.sides[side].acts.reload[item][dk ? 'cr' : 'st'], D = (set.n - 1) / HB.sides[side].acts.hz;
      for (let i = 0; i < 3; i++) { const t = rnd() * D, a = CA.makeAgent({ name: 'R' }, side); a.setWeapon(item); for (let f = 0; f < 40; f++) a.update(1 / 60, { speed: 0, crouch: !!dk, duck: dk, aim, dead: false, pitch: 0 });
        for (let f = 0; f <= 4; f++) a.update(1 / 60, { speed: 0, crouch: !!dk, duck: dk, aim, dead: false, pitch: 0, rlT: Math.max(0, t - (4 - f) / 60) });
        const an = still({ rl: t }), [w, h] = err(a, item, dk, side, an), [wb] = err(a, item, dk, side, still()); a.dispose(); all.push(w); heads.push(h); before.push(wb); (per[item] ??= []).push(w); } }
    const worst = Object.entries(per).sort((x, y) => q(y[1], 1) - q(x[1], 1))[0];
    check(`mid-reload the capsules sit on the drawn agent: every gun's reload (${keys.length} holds), standing and crouched, both sides, 3 random moments each — worst end point within 2 HU (a hand moving fast between two of the 20 samples a second), the head's within 1 HU (before 1.9.4, the still hold)`, q(all, 1) < 2 && q(heads, 1) < 1,
      `after: median ${q(all, .5).toFixed(2)}, worst ${q(all, 1).toFixed(2)} HU (${worst[0]}), head worst ${q(heads, 1).toFixed(2)} HU · before: median ${q(before, .5).toFixed(2)}, worst ${q(before, 1).toFixed(2)} HU`); }
  // b. Walking while reloading (the legs' samples under the reload's chest).
  { const all = []; for (let i = 0; i < 16; i++) { const item = ['ak', 'usps', 'm4', 'sniper'][i % 4], side = i % 2 ? 't' : 'ct', aim = S.aimOf(W.weaponById, item), a0 = rnd() * 6.28, sp = 60 * HU + rnd() * 150 * HU, gp = rnd(), t = .2 + rnd() * 1;
      const an = { on: true, gp, vx: Math.sin(a0) * sp, vz: -Math.cos(a0) * sp, ly: 0, air: false, lad: false, rl: t, pl: NaN }, a = CA.makeAgent({ name: 'RW' }, side); a.setWeapon(item);
      for (let f = 0; f < 40; f++) a.update(1 / 60, { speed: sp, crouch: false, duck: 0, aim, dead: false, pitch: 0, an: { ...an, rl: NaN } }); a.update(1 / 60, { speed: sp, crouch: false, duck: 0, aim, dead: false, pitch: 0, an, rlT: t });
      all.push(err(a, item, 0, side, an)[0]); a.dispose(); }
    check('…walking and running mid-reload (16 random states): worst end point within 2 HU', q(all, 1) < 2, `median ${q(all, .5).toFixed(2)}, worst ${q(all, 1).toFixed(2)} HU`); }
  // c. The planter (CS2's forced duck: the T agent, c4/plant_crouch).
  { const all = [], before = [], P = HB.sides.t.acts.plant, D = (P.n - 1) / HB.sides.t.acts.hz;
    for (let i = 0; i < 12; i++) { const t = D * i / 11, a = CA.makeAgent({ name: 'P' }, 't'); a.setWeapon('c4'); for (let f = 0; f < 40; f++) a.update(1 / 60, { speed: 0, crouch: true, duck: 1, aim: null, dead: false, pitch: 0 });
      for (let f = 0; f <= 4; f++) a.update(1 / 60, { speed: 0, crouch: true, duck: 1, aim: null, dead: false, pitch: 0, act: 'plant', plT: Math.max(0, t - (4 - f) / 60) });
      all.push(err(a, 'c4', 1, 't', still({ pl: t }))[0]); before.push(err(a, 'c4', 1, 't', still())[0]); a.dispose(); }
    check('planting: the capsules on the kneeling planter through the whole clip (12 moments): worst end point within 1.5 HU (before 1.9.4: the crouched hold\'s)', q(all, 1) < 1.5, `after worst ${q(all, 1).toFixed(2)} HU · before worst ${q(before, 1).toFixed(2)} HU`);
    // a bot plants as it arrives: the clip fades in over a running body
    const run = []; for (const t of [.01, .03, .05, .07, .1]) { const an = { on: true, gp: .3, vx: 0, vz: -170 * HU, ly: 0, air: false, lad: false, rl: NaN, pl: NaN }, a = CA.makeAgent({ name: 'PB' }, 't'); a.setWeapon('c4');
      for (let f = 0; f < 40; f++) a.update(1 / 60, { speed: 170 * HU, crouch: false, duck: 0, aim: null, dead: false, pitch: 0, an });
      const steps = Math.max(1, Math.round(t * 240)); for (let f = 1; f <= steps; f++) a.update(1 / 240, { speed: 170 * HU, crouch: true, duck: 0, aim: null, dead: false, pitch: 0, an, act: 'plant', plT: f / 240 });
      run.push(err(a, 'c4', 0, 't', { ...an, pl: steps / 240 })); a.dispose(); }
    check('…a plant started on the run (a bot planting as it arrives): over the clip\'s 0.08 s fade-in the head within 1.4 HU of the drawn head and every capsule within 2.6 HU — the legs stand from the clip\'s first frame, drawn and hit alike (before the final round: the legs strode on under the fade, the head up to 3.3 HU and an ankle 10 HU off; before final 2: the head 2.07 HU, each end point moved straight)', Math.max(...run.map(r => r[1])) < 1.4 && Math.max(...run.map(r => r[0])) < 2.6, 'head ' + run.map(v => v[1].toFixed(2)).join(' ') + ' · any ' + run.map(v => v[0].toFixed(2)).join(' ') + ' HU'); }
  // c0. (final 2) The plant begun standing with whatever is in hand (a bot plants with its gun still drawn for the first
  // frames; a player's eye goes down over 1/8 s): every frame of the 0.08 s fade-in at 60 and 240 fps.
  { let wh = 0, wa = 0, at = ''; for (const item of ['c4', 'glock', 'ak', 'knife', 'sniper', 'usps']) for (const rise of [0, 1]) for (const fps of [60, 240]) { const a = CA.makeAgent({ name: 'PS' }, 't'), aim = item === 'c4' || item === 'knife' ? null : S.aimOf(W.weaponById, item); a.setWeapon(item);
      for (let f = 0; f < 40; f++) a.update(1 / 60, { speed: 0, crouch: false, duck: 0, aim, dead: false, pitch: 0, an: still({ on: true }) });
      for (let f = 1; f / fps <= .081; f++) { const t = f / fps, dk = rise ? Math.min(1, t / .125) : 0; a.update(1 / fps, { speed: 0, crouch: true, duck: dk, aim, dead: false, pitch: 0, an: still({ on: true }), act: 'plant', plT: t });
        const [w, h] = err(a, item, dk, 't', still({ on: true, pl: t })); if (h > wh) { wh = h; at = `${item} ${t.toFixed(3)} s`; } wa = Math.max(wa, w); } a.dispose(); }
    check('…a plant begun standing (the bomb, a pistol, a rifle, the AWP, the knife in hand; standing or with the eye going down), every frame of the clip\'s 0.08 s fade-in at 60 and 240 fps: the head capsule within 1.7 HU of the drawn head, every end point within 3 HU (before final 2: the head up to 2.36 HU — the verifier\'s 2.22 HU in play, where a shot at the edge of the drawn head missed)', wh < 1.7 && wa < 3, `head worst ${wh.toFixed(2)} HU (${at}), any end point ${wa.toFixed(2)} HU`); }
  // c1. (round 5) The plant's end: the planter stands up over the clip's last 0.15 s — every frame from 3.0 s to 3.35 s at 60, 30
  // and 20 fps, standing up at once (a bot) or with the eye rising (CS2's duck ending over 0.25 s), with the bomb's hold or a Galil
  // drawn from the plant's end: the head capsule on the drawn head (before round 5: up to 13.7 HU, 5 frames over its 4.3 HU radius).
  { let head = 0, any = 0, at = '';
    for (const fps of [60, 30, 20]) for (const rise of [false, true]) for (const back of ['c4', 'galil']) { const dt = 1 / fps, a = CA.makeAgent({ name: 'PE' }, 't'); a.setWeapon('c4');
      const st = (item, x) => ({ speed: 0, crouch: false, duck: 0, aim: S.aimOf(W.weaponById, item), dead: false, pitch: 0, timed: true, ...x }); for (let f = 0; f < 30; f++) a.update(dt, st('c4', { duck: 1, crouch: true }));
      for (let k = Math.round(2.6 * fps); k <= Math.round(3.35 * fps); k++) { const t = k / fps, item = t < 3.2 ? 'c4' : back; if (t >= 3.2 && back !== 'c4' && !a.sw) { a.setWeapon(back); a.sw = 1; }
        const dk = t < 3.2 ? 1 : rise ? Math.max(0, 1 - (t - 3.2) / .25) : 0, drT = t >= 3.2 && back !== 'c4' ? t - 3.2 : NaN, an = { ...still({ pl: t, dr: drT }), dk };
        a.update(dt, st(item, { duck: dk, crouch: dk > .5, plT: t, drT, act: t < 3.2 ? 'plant' : null, an }));
        if (t < 3.0) continue; const [w, h] = err(a, item, dk, 't', an); if (h > head) { head = h; at = `${fps} fps, ${rise ? 'rising' : 'standing at once'}, ${back}, t ${t.toFixed(3)} s`; } any = Math.max(any, w); } a.dispose(); }
    check('the planter standing up (the plant clip\'s last 0.15 s, 60 / 30 / 20 fps, standing at once or with the eye, bomb or Galil): the head capsule within 3.5 HU of the drawn head, every capsule within 5 HU (before round 5: the head 13.7 HU off)', head < 3.5 && any < 5, `head worst ${head.toFixed(2)} HU (${at}), any capsule ${any.toFixed(2)} HU`); }
  // c2. A quick look up or down: the drawn chest bends at once to the pose's pitch, as the capsules do (it was eased again, 12/s)
  { let w = 0; for (const side of ['ct', 't']) for (const [p0, p1] of [[0, .8], [.6, -.6], [-.9, .2]]) { const a = CA.makeAgent({ name: 'PF' }, side); a.setWeapon('ak'); for (let f = 0; f < 30; f++) a.update(1 / 60, { speed: 0, crouch: false, duck: 0, aim: 'rifle', dead: false, pitch: p0 });
      a.update(1 / 60, { speed: 0, crouch: false, duck: 0, aim: 'rifle', dead: false, pitch: p1 }); const drawn = S.hangBoxes(THREE, a, HB.raw[side].boxes), P = hitboxAnimPose('ak', 0, side, null, 0), E = new Float64Array(6); H.capsuleAt(P, 0, p1, E);
      w = Math.max(w, Math.hypot((E[0] + E[3]) / 2 / HU - (drawn[0][0] + drawn[0][3]) / 2, (E[1] + E[4]) / 2 / HU - (drawn[0][1] + drawn[0][4]) / 2, (E[2] + E[5]) / 2 / HU - (drawn[0][2] + drawn[0][5]) / 2)); a.dispose(); }
    check('a quick look up or down (the pitch changing 0.8–1.2 rad between two frames): the drawn head is where the capsules bend it that same frame (within 0.5 HU)', w < .5, `head centre ${w.toFixed(2)} HU`); }
  // d. Ducking: the drawn chest moves smoothly (no snap at half way) and the capsules follow it.
  { let jump = 0, worst = 0, jumpHead = 0; for (const side of ['ct', 't']) for (const item of ['ak', 'usps', 'knife', 'sniper', 'negev', 'he']) { const aim = S.aimOf(W.weaponById, item); let prev = null;
      for (let k = 0; k <= 20; k++) { const dk = k / 20, a = CA.makeAgent({ name: 'K' }, side); a.setWeapon(item); for (let f = 0; f < 30; f++) a.update(1 / 60, { speed: 0, crouch: dk > .5, duck: dk, aim, dead: false, pitch: 0 });
        const drawn = S.hangBoxes(THREE, a, HB.raw[side].boxes), [w] = err(a, item, dk, side, null); a.dispose(); worst = Math.max(worst, w);
        const head = [0, 1, 2].map(e => (drawn[0][e] + drawn[0][e + 3]) / 2); if (prev) jumpHead = Math.max(jumpHead, Math.hypot(head[0] - prev[0], head[1] - prev[1], head[2] - prev[2])); prev = head; } }
    // ducking or standing up mid-reload (the drawn agent changes clip and chest turn at half way; the capsules blend the standing and crouched reloads)
    let wr = 0, wh = 0; for (const side of ['ct', 't']) for (const item of ['ak', 'usps', 'sniper']) for (const [from, to] of [[0, 1], [1, 0]]) for (const t of [.6, 1.2]) for (const d of [.25, .45, .55, .75]) { const aim = S.aimOf(W.weaponById, item), a = CA.makeAgent({ name: 'KR' }, side); a.setWeapon(item);
      for (let f = 0; f < 30; f++) a.update(1 / 60, { speed: 0, crouch: !!from, duck: from, aim, dead: false, pitch: 0 }); const dd = from + (d - from) * 1;
      for (let f = 0; f <= 20; f++) { const x = from + (dd - from) * f / 20; a.update(1 / 60, { speed: 0, crouch: x > .5, duck: x, aim, dead: false, pitch: 0, rlT: Math.max(0, t - (20 - f) / 60) }); }
      { const [w, h] = err(a, item, dd, side, still({ rl: t })); wr = Math.max(wr, w); wh = Math.max(wh, h); } a.dispose(); }
    check('…ducking or standing up mid-reload (the 1/8 s the duck takes): the head\'s capsule within 1.5 HU of the drawn head, every capsule within 2 HU (the drawn agent blends its standing and crouched reloads by how far down, as the capsules do — it switched clips at half way)', wh < 1.5 && wr < 2, `head worst ${wh.toFixed(2)} HU, any worst ${wr.toFixed(2)} HU`);
    check('ducking: the drawn head moves smoothly down (no step over 1.5 HU between 5 % of the duck: before 1.9.4 the chest snapped ~7 HU at half way) and every capsule sits on the drawn body all the way down (within 1.5 HU)', jumpHead < 1.5 && worst < 1.5, `largest head step ${jumpHead.toFixed(2)} HU · capsules worst ${worst.toFixed(2)} HU`); }
  // e. (round 2) The draw, the shot's kick, the throw and the defuse: the agent drawn timed (multiplayer.js: drT / shT / thT /
  // dfT at the drawn moment) vs the capsules at that moment — before round 2 the still hold (the head up to 5 HU off).
  { const U = HB.sides.ct.acts.upper, Dfz = HB.sides.ct.acts.defuse; if (!U || !Dfz || U.throw == null) check('the imported hit box file carries the draw, shot, throw and defuse clips (node tools/import-cs2-sleeves.mjs --hitboxes-only --rebake)', false);
    else { const items = ['ak', 'usps', 'm4', 'awp', 'ssg08', 'deagle', 'knife', 'he', 'mag7', 'negev', 'p90', 'xm1014', 'elite', 'glock', 'famas', 'sawedoff', 'g3sg1'], res = {};
      const one = (kind, side, item, dk, t, pitch) => { const aim = S.aimOf(W.weaponById, item), a = CA.makeAgent({ name: 'E' }, side); a.setWeapon(item);
        const base = { speed: 0, crouch: dk > .5, duck: dk, aim, dead: false, pitch, timed: true }; for (let f = 0; f < 40; f++) a.update(1 / 60, base);
        const key = { draw: 'drT', shot: 'shT', throw: 'thT', defuse: 'dfT' }[kind], x = kind === 'defuse' ? { act: 'defuse' } : kind === 'throw' ? { act: 'throw' } : {};
        for (let f = 0; f <= 4; f++) a.update(1 / 60, { ...base, ...x, [key]: Math.max(0, t - (4 - f) / 60) });
        const an = still({ [{ draw: 'dr', shot: 'sh', throw: 'th', defuse: 'df' }[kind]]: t }), drawn = S.hangBoxes(THREE, a, HB.raw[side].boxes), Pp = hitboxAnimPose(item, dk, side, an, 0), Pb = hitboxAnimPose(item, dk, side, still(), 0), E = new Float64Array(6); let w = 0, head = 0, hb = 0;
        for (let j = 0; j < drawn.length; j++) { H.capsuleAt(Pp, j, pitch, E); for (let e = 0; e < 6; e += 3) { const d = Math.hypot(E[e] / HU - drawn[j][e], E[e + 1] / HU - drawn[j][e + 1], E[e + 2] / HU - drawn[j][e + 2]); w = Math.max(w, d); if (j === 0) head = Math.max(head, d); }
          if (j === 0) { H.capsuleAt(Pb, 0, pitch, E); for (let e = 0; e < 6; e += 3) hb = Math.max(hb, Math.hypot(E[e] / HU - drawn[0][e], E[e + 1] / HU - drawn[0][e + 1], E[e + 2] / HU - drawn[0][e + 2])); } }
        a.dispose(); const r = res[kind] ??= { w: [], h: [], hb: [] }; r.w.push(w); r.h.push(h0(head)); r.hb.push(hb); };
      const h0 = v => v;
      for (const side of ['ct', 't']) for (const item of items) for (const dk of [0, 1]) { const ds = U.sets[U.draw[item]]; if (ds) for (let i = 0; i < 2; i++) one('draw', side, item, dk, rnd() * (ds[dk ? 'cr' : 'st'].n - 1) / 20, 0);
        const ss = U.shoot[item] != null ? U.sets[U.shoot[item]] : null; if (ss) one('shot', side, item, dk, rnd() * (ss[dk ? 'cr' : 'st'].n - 1) / 20, 0); }
      for (const side of ['ct', 't']) for (const item of ['he', 'flash', 'smoke', 'molotov']) for (const dk of [0, .5, 1]) for (let i = 0; i < 3; i++) one('throw', side, item, dk, rnd() * (U.td - .05), 0);
      for (const item of ['ak', 'usps', 'knife']) for (const dk of [0, 1]) for (let i = 0; i < 6; i++) one('defuse', 'ct', item, dk, rnd() * 6, (rnd() - .5) * 1.6);
      const f = k => `${k}: head worst ${q(res[k].h, 1).toFixed(2)} (before ${q(res[k].hb, 1).toFixed(2)}), any end median ${q(res[k].w, .5).toFixed(2)} worst ${q(res[k].w, 1).toFixed(2)} HU`;
      check(`drawing, firing, throwing and defusing (round 2): the head's capsule within 1 HU of the drawn head at every moment (before: the still hold's, ${Math.max(...['draw', 'shot', 'throw', 'defuse'].map(k => q(res[k].hb, 1))).toFixed(1)} HU off); every capsule within 2 HU defusing, 3 HU firing, 8 HU drawing and throwing (a hand moving fast between two of the 20 samples a second)`,
        ['draw', 'shot', 'throw', 'defuse'].every(k => q(res[k].h, 1) < 1) && q(res.shot.w, 1) < 3 && q(res.defuse.w, 1) < 2 && q(res.draw.w, 1) < 8 && q(res.throw.w, 1) < 8, ['draw', 'shot', 'throw', 'defuse'].map(f).join(' · ')); } }
  // f. A body not animated for a while mid-clip (hidden in smoke, a stalled page): on the first frame back, past the clip's end,
  // the clip is gone — as the capsules (the hold) — not played on from where it was held (seen live: a bot's draw 3.7 s on).
  { const st = x => ({ speed: 0, crouch: false, duck: 0, aim: 'rifle', dead: false, pitch: 0, timed: true, ...x }), out = [];
    for (const [k, w0] of [['drT', 'pistol'], ['rlT', 'famas'], ['shT', 'famas']]) { const a = CA.makeAgent({ name: 'G' }, 't'); a.setWeapon(w0); for (let f = 0; f < 30; f++) a.update(1 / 60, st());
      if (k === 'drT') a.setWeapon('famas'); for (let f = 0; f < 12; f++) a.update(1 / 60, st({ [k]: f / 60 })); const on = a.clip; a.update(1 / 60, st({ [k]: 4 })); out.push(`${k} ${on} → ${a.clip}`); a.dispose(); }
    check('a draw, a reload or a shot\'s kick let go late (the body not animated for seconds, then 4 s past its start): gone on the first frame back, as the capsules have the hold', out.every(x => / → null$/.test(x) && !/^\w+ null/.test(x)), out.join(' · ')); }
  // (1.9.4 round 8) The jump: the drawn agent through a take-off, 0.67 s in the air and the landing, standing and running,
  // both sides, from the stamps multiplayer.js gives it — against the capsules at each frame (before: 2.5 HU off at the
  // take-off, 4.2 HU on landing — the drawn body eased, the capsules took the in-air pose at once).
  { const heads = [], all = [], lc = HB.sides.ct.loco.cls.rifle;
    for (const side of ['ct', 't']) for (const item of ['ak', 'usps', 'knife', 'mag7']) for (const vx of [0, 38]) { const aim = S.aimOf(W.weaponById, item), a = CA.makeAgent({ name: 'J' }, side); a.setWeapon(item); let F = -100;
      const an = air => ({ on: true, gp: ((F / 40) % 1 + 1) % 1, vx, vz: 0, ly: 0, air, lad: false, rl: NaN, pl: NaN, dr: NaN, sh: NaN, df: NaN, th: NaN, ja: air ? F / 60 : NaN, ld: !air && F >= 40 ? (F - 40) / 60 : NaN, at: F >= 40 ? 40 / 60 : NaN }), st = air => ({ speed: Math.abs(vx), crouch: false, duck: 0, aim, dead: false, pitch: 0, timed: true, an: an(air) });
      for (let f = 0; f < 40; f++) a.update(1 / 60, st(false));
      for (F = 0; F < 60; F++) { const air = F < 40; a.update(1 / 60, st(air)); const [w, h] = err(a, item, 0, side, an(air)); all.push(w); heads.push(h); } a.dispose(); }
    check('a jump (take-off, in the air, landing; standing and running, both sides, rifle / pistol / knife / MAG-7): the capsules on the drawn agent every frame — the head within 0.5 HU, every capsule within 1.5 HU (the file\'s jump clip and knee dip samples: tools/import-cs2-sleeves.mjs poseLoco)', !!lc.jump && !!lc.dip && q(heads, 1) < .5 && q(all, 1) < 1.5,
      lc.jump ? `head worst ${q(heads, 1).toFixed(2)} HU, any worst ${q(all, 1).toFixed(2)} HU` : 'no jump samples in the installed file: node tools/import-cs2-sleeves.mjs --hitboxes-only --rebake'); }
  // (round 8) The moment drawn stepping back across a reload's start (verifier: LAN, a dry buffer, the reload un-started
  // for 40 frames while a shot clip 0.8 s old had ended): the drawn agent drops the reload as the capsules do — it ran on
  // at full weight to the clip's end, the head up to 3.4 HU (M4) / 4.1 HU (MAG-7) off.
  { const out = [];
    for (const item of ['m4', 'mag7', 'ak']) { const aim = S.aimOf(W.weaponById, item), a = CA.makeAgent({ name: 'B' }, 'ct'); a.setWeapon(item); const seen = []; let t = -.5;
      for (let f = 0; f < 36; f++) { seen.push(t); t += 1 / 60; } for (let f = 0; f < 6; f++) seen.push(.1); for (let f = 0; f < 40; f++) seen.push(-.001); for (let f = 0; f < 20; f++) seen.push(1.283 + f / 60);
      const an = x => ({ on: true, gp: 0, vx: 0, vz: 0, ly: 0, air: false, lad: false, rl: x >= 0 ? x : NaN, pl: NaN, dr: 9 + x, sh: x + .8, df: NaN, th: NaN }), st = x => { const n = an(x); return { speed: 0, crouch: false, duck: 0, aim, dead: false, pitch: 0, timed: true, an: n, rlT: n.rl, drT: n.dr, shT: n.sh }; };
      for (let f = 0; f < 40; f++) a.update(1 / 60, st(-.6)); let w = 0; for (const x of seen) { a.update(1 / 60, st(x)); w = Math.max(w, err(a, item, 0, 'ct', an(x))[1]); } a.dispose(); out.push(`${item} ${w.toFixed(2)}`); }
    check('the moment drawn stepping back before a reload\'s start, then on past it: the drawn head stays on the capsules\' (within 0.5 HU) — the reload is dropped and taken up again as the capsules do', out.every(x => +x.split(' ')[1] < .5), out.join(' · ')); }
  // (final) f. A planter / defuser who had turned on the spot (the legs up to 45° behind the look, an.ly): the whole-body
  // clip owns the legs — the drawn legs' yaw lets go as the clip fades in, as the capsules kneel as filed. Before: the
  // drawn root stayed turned under the clip, the planter's head 9–12 HU and a defuser's 3.5 HU from the capsule throughout.
  { const full = (x = {}) => ({ on: true, gp: 0, vx: 0, vz: 0, ly: 0, air: false, lad: false, dk: 0, rl: NaN, pl: NaN, dr: NaN, sh: NaN, df: NaN, th: NaN, pc: NaN, pt: NaN, dc: NaN, dt: NaN, yw: NaN, fl: null, ja: NaN, ld: NaN, at: NaN, ...x });
    const upd = (a, aim, an, x = {}) => a.update(1 / 60, { aim, dead: false, pitch: 0, an, duck: an.dk, crouch: an.dk > .5, plT: an.pl, dfT: an.df, rlT: an.rl, pcT: an.pc, ptT: an.pt, dcT: an.dc, dtT: an.dt, timed: true, ...x });
    let pIn = 0, pOn = 0, dOn = 0, dIn = 0;
    for (const ly of [.6, -.78, .3]) for (const kind of ['pl', 'df']) { const side = kind === 'pl' ? 't' : 'ct', item = kind === 'pl' ? 'c4' : 'ak', aim = S.aimOf(W.weaponById, item), a = CA.makeAgent({ name: 'LY' }, side); a.setWeapon(item); const an = full({ ly });
      for (let f = 0; f < 20; f++) upd(a, aim, an);
      for (let k = 1; k <= 150; k++) { const t = k / 60; an[kind] = t; an.dk = kind === 'pl' ? Math.min(1, Math.max(0, t - .1) * 8) : 0; upd(a, aim, an, { act: kind === 'pl' ? 'plant' : 'defuse', crouch: kind === 'pl' }); const h = err(a, item, an.dk, side, an)[1];
        if (kind === 'pl') { if (t < .08) pIn = Math.max(pIn, h); else pOn = Math.max(pOn, h); } else if (t < .08) dIn = Math.max(dIn, h); else dOn = Math.max(dOn, h); } a.dispose(); }
    check('planting / defusing after turning on the spot (the legs 0.3–0.78 rad behind the look), every frame of 2.5 s: the head capsule within 0.5 HU of the drawn head once the clip has the body, within 2.4 HU (the plant) and 1.2 HU (the defuse) over its 0.08 s fade-in (before the final round: 9–12 HU for the whole plant, 3.5 HU for the whole defuse; before final 2 the plant\'s fade-in 2.65 HU)', pOn < .5 && dOn < .5 && pIn < 2.4 && dIn < 1.2,
      `plant: fade-in ${pIn.toFixed(2)}, then ${pOn.toFixed(2)} HU · defuse: fade-in ${dIn.toFixed(2)}, then ${dOn.toFixed(2)} HU`);
    // g. A plant begun on the run (random speeds, ways, phases; the stream's duck 0.1 s behind the round's plant): every frame of its first 0.25 s
    { let w = 0, n = 0, over2 = 0; for (let i = 0; i < 60; i++) { const item = ['usps', 'ak', 'xm1014', 'c4', 'famas'][i % 5], aim = S.aimOf(W.weaponById, item), a = CA.makeAgent({ name: 'PR' }, 't'); a.setWeapon(item);
        const va = rnd() * 6.28, sp = (100 + rnd() * 150) * HU, an = full({ gp: rnd(), vx: Math.cos(va) * sp, vz: Math.sin(va) * sp }); for (let f = 0; f < 20; f++) { an.gp = (an.gp + .02) % 1; upd(a, aim, an); }
        const t0 = rnd() / 60; for (let f = 0; f < 15; f++) { const t = t0 + f / 60; an.gp = (an.gp + .02) % 1; an.pl = t; an.dk = Math.min(1, Math.max(0, t - .1) * 8); upd(a, aim, an, { act: 'plant', crouch: true }); const h = err(a, item, an.dk, 't', an)[1]; w = Math.max(w, h); n++; if (h > 2) over2++; } a.dispose(); }
      check('a plant begun on the run (60 planters, 100–250 HU/s, any way and stride, 5 items): the head capsule within 1.8 HU of the drawn head on every frame of the first 0.25 s (before the final round: up to 3.3 HU, 8 of 1 800 frames over 3 HU; before final 2: 2.4 HU)', w < 1.8, `worst ${w.toFixed(2)} HU over ${n} frames, ${over2} over 2 HU`); }
    // h. Let go of: the clip fades out over 0.15 s where it stopped — a plant 1.0 s in (ducked), one 0.05 s in (still fading in, standing), a defuse 1.2 s in (standing and crouched)
    { const out = []; let w = 0, pop = 0;
      for (const [kind, tc, dk, side, item] of [['pl', 1.0, 1, 't', 'c4'], ['pl', .05, 0, 't', 'c4'], ['pl', 2.2, 1, 't', 'ak'], ['df', 1.2, 0, 'ct', 'ak'], ['df', 1.2, 1, 'ct', 'usps'], ['df', .3, 0, 'ct', 'ak']]) { const aim = S.aimOf(W.weaponById, item), a = CA.makeAgent({ name: 'LG' }, side); a.setWeapon(item); const an = full({ dk }), act = kind === 'pl' ? 'plant' : 'defuse'; let m = 0, last = null, step = 0;
        for (let f = 0; f < 20; f++) upd(a, aim, an); for (let k = 1; k <= Math.round(tc * 60); k++) { an[kind] = k / 60; upd(a, aim, an, { act, crouch: kind === 'pl' || !!dk }); }
        an[kind] = NaN; const headY = () => S.hangBoxes(THREE, a, HB.raw[side].boxes)[0][1];
        for (let k = 0; k <= 12; k++) { const c = k / 60; an[kind === 'pl' ? 'pc' : 'dc'] = c < A.LET_GO ? c : NaN; an[kind === 'pl' ? 'pt' : 'dt'] = tc; upd(a, aim, an, { crouch: !!dk }); m = Math.max(m, err(a, item, dk, side, an)[1]); const y = headY(); if (last !== null) step = Math.max(step, Math.abs(y - last)); last = y; }
        a.dispose(); out.push(`${kind} ${tc}s${dk ? ' ducked' : ''} ${m.toFixed(2)} (step ${step.toFixed(1)})`); w = Math.max(w, m); pop = Math.max(pop, step); }
      check('a plant / defuse let go of (6 cases: early, late, ducked, standing): through the 0.15 s fade and after it the head capsule within 2.5 HU of the drawn head on every frame, and the drawn head never moves more than 4 HU in a frame (rounds 8–9: the clip went at once — the kneeling body stood in one frame)', w < 2.5 && pop < 4, out.join(' · ')); }
    // i. A far body turning on the frames it is not animated (every other frame, gd-anim-lod): its limbs keep the gait of the facing they were drawn for
    { const cur = [], drw = []; for (let i = 0; i < 80; i++) { const side = i % 2 ? 'ct' : 't', item = ['ak', 'usps', 'famas', 'knife'][i % 4], aim = S.aimOf(W.weaponById, item), a = CA.makeAgent({ name: 'TN' }, side); a.setWeapon(item);
        const y0 = rnd() * 6.28, dy = (rnd() < .5 ? -1 : 1) * (.5 + rnd() * .6), va = rnd() * 6.28, sp = (25 + rnd() * 225) * HU, an = full({ gp: rnd(), vx: Math.cos(va) * sp, vz: Math.sin(va) * sp });
        a.g.rotation.y = y0; a.g.updateMatrixWorld(true); for (let f = 0; f < 3; f++) upd(a, aim, an); a.g.rotation.y = y0 + dy; a.g.updateMatrixWorld(true);
        const D = S.hangBoxes(THREE, a, HB.raw[side].boxes), e = P => { let h = 0; for (let q = 0; q < 6; q += 3) h = Math.max(h, Math.hypot(P.caps[q] / HU - D[0][q], P.caps[q + 1] / HU - D[0][q + 1], P.caps[q + 2] / HU - D[0][q + 2])); return h; };
        cur.push(e(hitboxAnimPose(item, 0, side, an, y0 + dy))); drw.push(e(hitboxAnimPose(item, 0, side, { ...an, yw: y0 }, y0 + dy))); a.dispose(); }
      check('a body that turned 0.5–1.1 rad on a frame it was not animated (80 walking and running bodies): the head capsule within 0.3 HU of the drawn head with the gait of the facing drawn (an.yw) — the dev-app probe\'s far bots looking round at their spawn stood up to 3.6 HU off with the facing they have now', q(drw, 1) < .3 && q(cur, 1) > 1.5,
        `after worst ${q(drw, 1).toFixed(2)} HU · before worst ${q(cur, 1).toFixed(2)} HU, ${cur.filter(x => x > 3).length} of ${cur.length} over 3 HU`); }
  }
}
console.log((fail ? 'FAIL' : 'PASS') + `: hit boxes as drawn · ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
