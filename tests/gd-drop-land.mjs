// b12 DROP LANDING (the owner: "G throw items are good but when they land it's auto horizontal — make it 3D; if they land
// vertical then they fall to the ground to horizontal"): a dropped gun, grenade, bomb or kit tumbles in 3D, touches down
// in the pose its tumble left it in, then tips over its contact edge onto one of its stable faces (a rifle on either side,
// turned about the vertical however it came down; a grenade can on any side of the can; the bomb and kit flat) and rocks
// to rest. Host-decided (landPose → it.q), the same on every client (from the sent toss), cheap.
//   node tests/gd-drop-land.mjs
import { startArena, arenaApply, retossItem } from '../dist/arena-logic.js';
import { ARENA } from '../dist/facility-layout.js';
import { weaponById } from '../dist/weapons-data.js';
import { dropSpin, spinTime, HU, DROP, REST_SHAPES, restShape, tumbleStart, tumbleQuat, landQuat, settlePose, landPose, headingOf, toppleCurve, toppleAt, TOPPLE_DT,
  qRot, qMul, qEuler, qAxis, liftOf, lowPoint, tiltTo, turnYaw, flatPose, roundQ } from '../dist/gd-drop-phys.js';
let pass = 0, fail = 0; const ok = (name, c, info = '') => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + name + (info !== '' ? ' · ' + info : '')); };
let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const randQ = () => { const u1 = rnd(), u2 = rnd() * 2 * Math.PI, u3 = rnd() * 2 * Math.PI, a = Math.sqrt(1 - u1), b = Math.sqrt(u1); return [a * Math.sin(u2), a * Math.cos(u2), b * Math.sin(u3), b * Math.cos(u3)]; };
const deg = r => (r * 180 / Math.PI).toFixed(1) + '°', E = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const axisUp = (q, k) => qRot(q, E[k])[1];   // (world height of body axis k)
const AK = restShape('ak', 'rifle'), HE = restShape('he', 'nade'), C4 = restShape('c4', 'bomb');

// ── Air: a free 3D tumble from the throw's pose ──
{ const fly = { w: .7, pt: .4, vx: 1, vy: 2, vz: -3 }, q0 = tumbleStart(fly, AK), f = qRot(q0, [0, 0, -1]);
  ok('the tumble starts from the hand: the muzzle along the view (yaw 0.7, pitch 0.4)', Math.abs(Math.atan2(-f[0], -f[2]) - .7) < 1e-9 && Math.abs(Math.asin(f[1]) - .4) < 1e-9, f.map(v => v.toFixed(3)).join(' '));
  const sp = dropSpin('g7'), q1 = tumbleQuat([0, 0, 0, 1], q0, sp, .3), q2 = tumbleQuat([0, 0, 0, 1], q0, sp, .3 + 1e-4), n = Math.hypot(...q1);
  ok('it spins about all three body axes at once (≈ 200°/s each: Weapon_Drop AngularImpulse 200, 200, 200)', [sp.x, sp.y, sp.z].every(v => Math.abs(v) > 90 * Math.PI / 180), [sp.x, sp.y, sp.z].map(deg).join(' '));
  const d = qMul(q2, [-q1[0], -q1[1], -q1[2], q1[3]]), w = 2 * Math.acos(Math.min(1, Math.abs(d[3]))) / 1e-4;
  ok('…at a constant rate (|ω| = |spin|) and stays a unit rotation', Math.abs(w - Math.hypot(sp.x, sp.y, sp.z)) < 1e-3 && Math.abs(n - 1) < 1e-12, w.toFixed(3) + ' rad/s');
  ok('the knocked item\'s tumble starts from the pose it lay in (fly.q0)', Math.abs(tumbleStart({ q0: [0, 0, .7071068, .7071068], w: 2 }, AK)[2] - .7071068) < 1e-6); }

// ── Settle: the face nearest to down, by the smallest tip, about the contact edge ──
{ const side = qEuler(0, .9, Math.PI / 2), S = settlePose(AK, side, 'g1');
  ok('a rifle that comes down flat on its side stays as it is (no snap)', S.ang < 1e-6 && Math.hypot(S.shift[0], S.shift[1]) < 1e-6, deg(S.ang));
  const tilt = qMul(side, qAxis(0, 0, 1, -.5)), T = settlePose(AK, tilt, 'g1');
  ok('…tilted 29° off that side: it tips back onto the same side (29°), the heading it landed at kept', Math.abs(T.ang - .5) < 1e-6 && Math.abs(axisUp(T.q, 0) - axisUp(side, 0)) < 1e-6 && Math.abs(headingOf(T.q) - .9) < 1e-6, deg(T.ang) + ' · heading ' + headingOf(T.q).toFixed(3));
  const end = qEuler(Math.PI / 2 - .05, .3, 0), V = settlePose(AK, end, 'g1');   // (muzzle up, standing on its butt, leaning 3° — side faces ±x level)
  ok('a rifle landing upright on its butt falls over flat (≈ 90°) onto a side — never left standing', Math.abs(Math.abs(axisUp(V.q, 0)) - 1) < 1e-9 && Math.abs(V.ang - Math.PI / 2) < .06, deg(V.ang));
  ok('…toppling about the butt\'s edge: the origin moves over (by about how high it stood) and the edge stays on the floor', Math.hypot(V.shift[0], V.shift[1]) > 2 && Math.abs(liftOf(AK, V.q) + qRot(qAxis(V.u[0], V.u[1], V.u[2], V.ang), V.P)[1]) < 1e-9, Math.hypot(V.shift[0], V.shift[1]).toFixed(2) + ' units');
  const back = qEuler(0, 0, Math.PI), B = settlePose(AK, back, 'g1');
  ok('a rifle landing on its back (upside down) rolls a quarter onto a side, as a gun cannot rest on its sights', Math.abs(Math.abs(axisUp(B.q, 0)) - 1) < 1e-9 && Math.abs(B.ang - Math.PI / 2) < 1e-6, deg(B.ang));
  let worst = 0, flat = 0, horiz = 0, edge = 0, sides = [0, 0]; for (let i = 0; i < 2000; i++) { const q = randQ(), R = settlePose(AK, q, 'g' + i); worst = Math.max(worst, R.ang);
    if (Math.abs(Math.abs(axisUp(R.q, 0)) - 1) < 1e-9) flat++; if (Math.abs(R.u[1]) < 1e-9) horiz++; sides[axisUp(R.q, 0) > 0 ? 0 : 1]++;
    const RP = qRot(qAxis(R.u[0], R.u[1], R.u[2], R.ang), R.P); if (Math.abs(liftOf(AK, R.q) + RP[1]) < 1e-9) edge++; }
  ok('2000 random touch-downs: every one ends on a side (rifle body x vertical), by a tip about a horizontal axis (the heading kept), ≤ 90°', flat === 2000 && horiz === 2000 && worst <= Math.PI / 2 + 1e-9, flat + ' / ' + horiz + ' · worst ' + deg(worst));
  ok('…the contact edge stays on the floor through the topple (pivot), and it lands on either side about as often', edge === 2000 && Math.min(...sides) > 800, edge + ' · sides ' + sides.join(' / ')); }
{ const up = qEuler(0, 0, 0), S = settlePose(HE, up, 'g3'), S2 = settlePose(HE, up, 'g3'), S3 = settlePose(HE, up, 'g4');
  ok('a grenade standing on its end falls onto its side (the can\'s axis level)', Math.abs(axisUp(S.q, 1)) < 1e-9 && Math.abs(S.ang - Math.PI / 2) < 1e-9);
  ok('…which way is the item\'s own (from its id: the same on every screen), not always the same way', S.q.every((v, i) => v === S2.q[i]) && Math.abs(headingOf(S.q) - headingOf(S3.q)) > 1e-3);
  const rolled = qMul(qEuler(0, 1, Math.PI / 2), qAxis(0, 1, 0, 1.234)), R = settlePose(HE, rolled, 'g5');
  ok('…a can landing on its side at any roll stays at that roll (round: no face to snap to)', R.ang < 1e-6);
  const edge = qEuler(0, .4, Math.PI / 2 - .2), C = settlePose(C4, edge, 'g6');
  ok('the bomb landing on its edge falls flat on a broad face', Math.abs(Math.abs(axisUp(C.q, 1)) - 1) < 1e-9, deg(C.ang));
  const K = settlePose(restShape('kit'), qEuler(1.2, 0, 0), 'g7'); ok('the defuse kit too', Math.abs(Math.abs(axisUp(K.q, 1)) - 1) < 1e-9);
  ok('every dropped item has a rest body (guns from the measured CS2 world models, grenades, bomb, kit; unknown → a grenade\'s)', ['ak', 'sniper', 'glock', 'negev', 'zeus', 'molotov', 'c4', 'kit', 'karambit', 'whatever'].every(id => { const s = restShape(id, weaponById(id)?.kind); return s && s.h.every(v => v > 0) && s.c.length === 3; }) && Object.keys(REST_SHAPES).length > 40); }

// ── Topple: gravity tips it, a short rock ──
{ const V = settlePose(AK, qEuler(Math.PI / 2 - .05, .3, 0), 'g1'), c = toppleCurve(V.ang, V.phi0, V.ell, 1), dur = (c.length - 1) * TOPPLE_DT;
  let mono = true, dip = 0, top = 0, peak = 0; for (let i = 1; i < c.length; i++) { if (!dip && c[i] < c[i - 1] - 1e-7 && c[i - 1] < V.ang - .05) mono = false; if (c[i] > top) { top = c[i]; peak = i; } dip = Math.max(dip, top - c[i]); }   // (rising until it first slaps down; the rock: how far it swings back)
  ok('a rifle falling over from upright takes 0.3–1 s (a rigid bar about its end under sv_gravity 800)', dur > .3 && dur < 1, dur.toFixed(2) + ' s');
  ok('…speeding up as it falls, then a short rock where it slaps down (a few degrees back, never past flat)', mono && peak > 0 && dip > .02 && dip < .4 && Math.max(...c) <= V.ang + 1e-6 && c[c.length - 1] === Math.fround(V.ang), 'rock ' + deg(dip));
  const H = settlePose(HE, qEuler(0, 0, 0), 'g3'), ch = toppleCurve(H.ang, H.phi0, H.ell, 1);
  ok('a grenade tips over faster than a rifle (smaller: shorter fall)', ch.length < c.length, ((ch.length - 1) * TOPPLE_DT).toFixed(2) + ' s');
  const tiny = toppleCurve(.01, 1, 2, 1); ok('a tip under 2° is a 50 ms ease', (tiny.length - 1) * TOPPLE_DT <= .051 && Math.abs(toppleAt(tiny, 1) - .01) < 1e-7); }

// ── Rest lift and slopes ──
{ const q = flatPose(AK, .5); ok('lying on its side, the rifle\'s origin sits its half-thickness over the floor (the model\'s own box)', Math.abs(liftOf(AK, q) - (AK.h[0] - AK.c[0])) < 1e-9, liftOf(AK, q).toFixed(3));
  const nx = .3, nz = -.2, ny = Math.sqrt(1 - nx * nx - nz * nz), qt = tiltTo(q, nx, nz), side = qRot(qt, [1, 0, 0]);
  ok('on stairs or a slope it lies along the floor (its side face square to the floor\'s normal)', Math.abs(Math.abs(side[0] * nx + side[1] * ny + side[2] * nz) - 1) < 1e-9);
  ok('…its lowest point on that plane', Math.abs(liftOf(AK, qt, [nx, ny, nz]) - liftOf(AK, q)) < 1e-9); }

// ── The host: a G drop's rest pose; a LAN client derives the same from the sent toss ──
{ const cx = ARENA.cx, cz = ARENA.cz, g = { levels: {} }, t = 3e9; startArena(g, { map: 'yard', bots: 0 }, t);
  const P = [{ name: 'Ann', pose: { x: cx, y: 9.7, z: cz + 50, yaw: 0 } }]; let n = 0, good = 0, lan = 0, sides = new Set();
  for (const [id, a] of [['ak', {}], ['sniper', { dy: .5, dz: -.86 }], ['pistol', { vx: 30 * HU }], ['ak', { vy: 301.993 * HU }], ['negev', { dy: -.4, dz: -.9 }], ['deagle', { vz: -200 * HU }]]) {
    arenaApply(g, { type: 'loadout', ...(weaponById(id)?.kind === 'pistol' ? { secondary: id } : { primary: id }) }, 'Ann', P, t + n);
    arenaApply(g, { type: 'drop', slot: weaponById(id)?.kind === 'pistol' ? 'secondary' : 'primary', dx: 0, dy: 0, dz: -1, ...a }, 'Ann', P, t + n * 10); n++;
    const it = g.combat.ground[g.combat.ground.length - 1]; if (!it?.q) continue; const S = restShape(it.item, weaponById(it.item)?.kind), up = Math.abs(axisUp(it.q, S.ax));
    if (Math.abs(Math.hypot(...it.q) - 1) < 1e-3 && up > .999 && Math.abs((((headingOf(it.q) - it.yaw) % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI) - Math.PI) < 2e-3) good++; sides.add(Math.sign(axisUp(it.q, S.ax)));
    const wire = JSON.parse(JSON.stringify(it));
    if (wire.fly?.b) { const { ARENA_MAPS, mapBoxes } = await import('../dist/arena-maps.js'), { bodyReplay } = await import('../dist/gd-drop-body.js'), M = ARENA_MAPS[g.arena.map], B = mapBoxes(M, ARENA.cx, ARENA.cz), bd = { minX: ARENA.cx - M.size[0] / 2, maxX: ARENA.cx + M.size[0] / 2, minZ: ARENA.cz - M.size[1] / 2, maxZ: ARENA.cz + M.size[1] / 2 };   // (b13 GUN DROP: the page replays the rigid body from the sent toss)
      const R = bodyReplay(B, bd, wire.item, weaponById(wire.item)?.kind, wire.fly, g.combat.ground, k => weaponById(k)?.kind), wl = Math.hypot(...wire.q);
      if (Math.abs(R.q[0] * wire.q[0] + R.q[1] * wire.q[1] + R.q[2] * wire.q[2] + R.q[3] * wire.q[3]) / wl > 1 - 1e-7 && Math.hypot(R.x - wire.x, R.y - wire.oy, R.z - wire.z) < 2e-3 && R.ms === wire.fly.ms) lan++; continue; }
    const L = landPose(wire.item, weaponById(wire.item)?.kind, wire.fly, wire.id), qc = roundQ(turnYaw(L.q, wire.yaw - L.yaw));   // (open ground: no wall turn but the yaw's rounding)
    if (qc.every((v, i) => Math.abs(v - wire.q[i]) < 2e-3)) lan++; }
  ok('host G drops carry their 3D rest pose (it.q, unit) — on a side face, at the heading it.yaw names (older pages)', good === n, good + '/' + n);
  ok('a LAN client gets the very same pose from the sent toss (same landing, same face — no jitter, nothing streamed)', lan === n, lan + '/' + n);
  const i = g.combat.ground.findIndex(x => x.item === 'ak'), before = g.combat.ground[i], q0 = before.q.slice(), nid = retossItem(g, i, { x: before.x, y: before.y + .3, z: before.z, vx: 2, vy: 3, vz: 0, w: before.yaw, k: 1, sp: [1, 2, 3] }, t + 999), after = g.combat.ground.find(x => x.id === nid);
  ok('a gun knocked where it lies starts its tumble from its lying pose and comes to a new rest pose', after?.fly?.q0?.every((v, k) => v === q0[k]) && Array.isArray(after.q) && after.q.length === 4, JSON.stringify(after?.fly?.q0)); }

// ── Cost: decided once per drop on the host; the topple a few dozen samples ──
{ const t0 = performance.now(); for (let i = 0; i < 20000; i++) landPose('ak', 'rifle', { w: i, pt: .1, ms: 700, t1: .6 }, 'g' + i); const per = (performance.now() - t0) / 20000;
  const t1 = performance.now(); let s = 0; for (let i = 0; i < 2000; i++) s += toppleCurve(1.5, .3, 3, 1).length; const pc = (performance.now() - t1) / 2000;
  ok('landPose costs microseconds (once per drop, host only), the topple curve well under a millisecond (once per landing)', per < .05 && pc < .5, (per * 1000).toFixed(1) + ' µs · ' + (pc * 1000).toFixed(0) + ' µs'); }

console.log((fail ? 'FAIL' : 'PASS') + ': gd-drop-land · ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
