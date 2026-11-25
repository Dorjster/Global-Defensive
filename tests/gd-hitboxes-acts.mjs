// 1.9.4 AGENTS — the hit capsules follow the body as it is drawn while it ducks, reloads and plants (dist/gd-hitboxes.js
// file version 3 + acts, tools/import-cs2-sleeves.mjs poseActs; dist/gd-agent-anim.js duckOf / reloadStep / plantT; lag-comp.js,
// combat-logic.js traceShot, multiplayer.js, lab.js, weapons.js, cs2-agents.js).
// Before 1.9.4 a reloading body was hit where its still hold stood (CS2's reload clips move the head up to 6.7 HU: the
// head's capsule is 4.3 HU across — only the middle of the drawn head counted), a planter's capsules stood over the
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
const O = { zone: null, group: 0, box: -1 }, still = (x = {}) => ({ on: false, gp: 0, vx: 0, vz: 0, ly: 0, air: false, lad: false, rl: NaN, pl: NaN, ...x });
// a horizontal ray along x at height y HU, depth z HU → the group hit (0 none)
const across = (y, z, dk = 0, an = null, pitch = 0) => { const t = rayHit(-40 * U0, y * U0, z * U0, 1, 0, 0, 0, 0, 0, 0, dk, 0, O, 'ak', 'ct', pitch, an); return t > 0 ? O.group : 0; };
// 5. Mid-reload: the head where the clip has it — and only there.
check('mid-reload (½ s: the head 14 HU back) a ray through the moved head hits the head, one through the still hold\'s head no longer does; before the reload / past its last sample the still hold',
  across(63, 14, 0, still({ rl: .5 })) === 1 && across(63, 0, 0, still({ rl: .5 })) !== 1 && across(63, 0, 0, still()) === 1 && across(63, 0, 0, still({ rl: 1.01 })) === 1 && across(63, 14, 0, still({ rl: 1.01 })) === 0,
  `${across(63, 14, 0, still({ rl: .5 }))} ${across(63, 0, 0, still({ rl: .5 }))} ${across(63, 0, 0, still())}`);
{ const down = (dz) => { const t = rayHit(0, 100 * U0, dz * U0, 0, -1, 0, 0, 0, 0, 0, 0, 0, O, 'ak', 'ct', 0, still({ rl: .5 })); return t > 0 ? O.group : 0; };
  check('…its bounds: a ray from straight above onto the moved head (14 HU behind, outside the still hold\'s cylinder) is not thrown away before the capsules', down(14) === 1, down(14)); }
{ const walk = { on: true, gp: .25, vx: 0, vz: -130 * HU, ly: 0, air: false, lad: false, rl: .5, pl: NaN }, Pm = hitboxAnimPose('ak', 0, 'ct', walk), P0 = hitboxAnimPose('ak', 0, 'ct', { ...walk, rl: NaN });
  check('…walking mid-reload: the reload\'s head rides spine_1 where the legs carry it (the bob: +2 HU), the legs swing as without the reload', Math.abs((Pm.caps[2] - P0.caps[2]) / U0 - 14) < 1e-6 && Math.abs((Pm.caps[1] - P0.caps[1]) / U0) < 1e-6 && Pm.caps.slice(3 * 8).every((v, i) => v === P0.caps[3 * 8 + i]), `${((Pm.caps[2] - P0.caps[2]) / U0).toFixed(3)}`); }
// 6. Part way down.
{ const Ph = hitboxAnimPose('ak', .5, 'ct', null), Ps = hitboxAnimPose('ak', 0, 'ct', null), Pc = hitboxAnimPose('ak', 1, 'ct', null), hy = P => (P.caps[1] + P.caps[4]) / 2 / U0;
  check('part way down (½): every capsule half way between standing and crouched (the head at 56 HU, the crouch bit\'s jump was 14); a ray at 56 HU meets the head, at 63 it meets it standing, at 49 crouched — not at ½',
    Math.abs(hy(Ph) - 56) < 1e-9 && Math.abs(hy(Ps) - 63) < 1e-9 && Math.abs(hy(Pc) - 49) < 1e-9 && across(56, 0, .5) === 1 && across(63, 0, 0) === 1 && across(49, 0, 1) === 1 && across(70.5, 0, .5) === 0, `${hy(Ph)} ${across(56, 0, .5)} ${across(70.5, 0, .5)}`);
  check('…the old crouch argument still works (true / false: ducked / standing)', across(49, 0, true) === 1 && across(63, 0, false) === 1); }
// 7. The planter.
{ const P0 = hitboxAnimPose('ak', 0, 'ct', still()), Pp = hitboxAnimPose('ak', 0, 'ct', still({ pl: .08 })), Ph = hitboxAnimPose('ak', 0, 'ct', still({ pl: .04 })), hz = P => (P.caps[2] + P.caps[5]) / 2 / U0;
  check('…the plant\'s first 0.08 s (its clip fading in): half way through it the head half way between where it was and the plant\'s', Math.abs(hz(Ph) - (hz(P0) + hz(Pp)) / 2) < 1e-9 && Math.abs(hz(Pp) + 10) < 1e-9, `${hz(P0)} ${hz(Ph)} ${hz(Pp)}`); }
check('planting: every capsule where the plant clip has it (the head down at 33 HU, 10 HU forward), not where the crouched hold stands; the look\'s pitch does not bend it (no aim layer over the plant)',
  across(33, -10, 1, still({ pl: .2 })) === 1 && across(49, 0, 1, still({ pl: .2 })) !== 1 && across(33, -10, 1, still({ pl: .2 }), 1) === 1 && across(49, 0, 1, still()) === 1);
// 8. The host = the shooter: traceShot from the rewound pose and the round's plant.
{ const { traceShot, SHOT_TOL, PLANT_SEEN } = await import('../dist/combat-logic.js'), wpn = W.weaponById('ak');
  const shoot = (yHU, zHU, to, game = { combat: { d: { teams: { bo: 'ct' } } } }, now = Date.now()) => { const eye = [-40 * U0, yHU * U0, zHU * U0]; try { return traceShot(game, wpn, { eye, look: [0, -Math.PI / 2], pu: [0, 0], ia: 0 }, 0, null, to, 'Bo', now).hits[0].zone; } catch { return null; } };
  const to = (x = {}) => ({ x: 0, y: EYE_STAND, z: 0, fy: 0, ey: EYE_STAND, yaw: 0, crouched: false, weapon: 'ak', shot: { pitch: 0 }, ...x });
  const r1 = shoot(63, 14, to({ hbAnim: still({ rl: .5, dk: 0 }) })), r0 = shoot(63, 14, to()), M = (EYE_STAND + EYE_DUCK) / 2, r2 = shoot(56, 0, to({ y: M, ey: M })), r3 = shoot(67, 0, to({ y: M, ey: M })), r3s = shoot(67, 0, to());
  const now = 10000, game = { combat: { d: { teams: { bo: 't' }, round: { plant: { by: 'bo', start: now - 300 } } } } }, r4 = shoot(33, -10, to({ crouched: true, y: EYE_DUCK, ey: EYE_DUCK }), game, now), r5 = shoot(33, -10, to({ crouched: true, y: EYE_DUCK, ey: EYE_DUCK }), { combat: { d: { teams: { bo: 't' }, round: {} } } }, now);
  check('the host (traceShot): mid-reload the moved head is a head shot (still: a miss); half way down (the eye half way: crouch bit still off) the head at 56 HU, not at 67 where a standing body\'s is; the round\'s planter hit where he kneels — not a body not planting', r1 === 'head' && r0 === null && r2 === 'head' && r3 !== 'head' && r3s === 'head' && r4 === 'head' && r5 !== 'head', `${r1} ${r0} ${r2} ${r3} ${r3s} ${r4} ${r5}`);
  check('…the plant moment is the host\'s now less PLANT_SEEN (a LAN hit is seconds-fresh: tens of ms)', PLANT_SEEN >= 0 && PLANT_SEEN <= 60); }
// 9. No allocation per ray, any state.
if (globalThis.gc) { const D = new Float64Array(64); for (let i = 0; i < 64; i++) D[i] = Math.sin(i * 7.3);
  const st0 = still({ rl: .3 }), st1 = { on: true, gp: .3, vx: 2, vz: -10, ly: .2, air: false, lad: false, rl: .6, pl: NaN }, st2 = still({ pl: .2 }), st3 = still(), states = [st0, st1, st2, st3];
  const run = n => { let hits = 0; for (let i = 0; i < n; i++) { const k = i & 63, s = states[i & 3], dk = (i % 5) / 4; s.gp = (i % 97) / 97; s.rl = s.rl >= 0 ? (i % 9) / 10 : s.rl; const t = rayHit(-40 * U0 + D[k], (20 + 40 * Math.abs(D[(k + 3) & 63])) * U0, D[(k + 7) & 63] * 10 * U0, 1, 0, 0, 0, 0, 0, D[(k + 11) & 63], dk, 0, O, 'ak', 'ct', D[(k + 5) & 63] * .5, s); if (t > 0) hits++; } return hits; };
  run(2e4); let best = Infinity, hits = 0; for (let p = 0; p < 3; p++) { gc(); const h0 = process.memoryUsage().heapUsed; hits = run(2e5); const g = process.memoryUsage().heapUsed - h0; best = Math.min(best, g); }
  check('rayHit allocates nothing per ray mid-reload, planting, part way down, walking (heap growth over 200 000 rays under 1 byte a ray beyond the returned distance\'s box a hit)', (best - hits * 16) / 2e5 < 1, `${(best / 1024).toFixed(1)} KB, ${hits} hits: ${((best - hits * 16) / 2e5).toFixed(2)} bytes a ray`); }
else console.log('SKIP allocation check (run with --expose-gc)');
// 10. Wiring.
{ const mp = src('dist/multiplayer.js'), lab = src('dist/lab.js'), wp = src('dist/weapons.js'), ca = src('dist/cs2-agents.js'), lc = src('dist/lag-comp.js'), cl = src('dist/combat-logic.js');
  check('multiplayer.js: each pose\'s reload stamp in the buffer (reloadStep, as the host\'s history), the duck and the reload at the drawn moment (place), the plant from the round; the agent drawn with duck / rlT / plT, no reload from when its pose arrived',
    mp.includes('r:reloadStep(model.rk??={},st,p.pose.shot,p.pose.weapon),rw:model.rk.w') && mp.includes('m.an.dk=duckOf(m.iey);m.an.rl=b.rw===m.wLive?sinceStamp(b.r,m.seen):NaN;') && mp.includes('m.an.pl=plantT(rr,rk,hostNow())') && mp.includes(",duck:m.an?.dk,rlT:m.an?.rl,plT:m.an?.pl,") && mp.includes("act:(act==='reload'?null:act)"));
  check('lab.js / weapons.js: the shooter\'s own trace and the tracers use the same duck and state', lab.includes('tg.turn,tg.duck??!!tg.crouched,0,null') && lab.includes('an:m.an?{...m.an}:null') && wp.includes('tgt.duck ?? !!tgt.crouched'));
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
    check('…a plant started on the run (a bot planting as it arrives): over the clip\'s 0.08 s fade-in the head within 3.5 HU of the drawn head, a striding ankle within 6 HU (the mixer turns the legs; the capsules move them straight)', Math.max(...run.map(r => r[1])) < 3.5 && Math.max(...run.map(r => r[0])) < 6, 'head ' + run.map(v => v[1].toFixed(2)).join(' ') + ' · any ' + run.map(v => v[0].toFixed(2)).join(' ') + ' HU'); }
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
}
console.log((fail ? 'FAIL' : 'PASS') + `: hit boxes as drawn · ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
