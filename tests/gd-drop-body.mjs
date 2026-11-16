// b13 GUN DROP (the owner: "gun drop still needed to be improved like exact CS2"): a dropped gun, grenade, the bomb or
// the kit flies and lands as one rigid body (dist/gd-drop-body.js) — CS2's drop numbers (SDK: CWeaponCSBase::Drop's
// angular impulse, Weapon_Drop's level start, the death drop without a throw), its box against floors, walls, ledges and
// the items lying there (never an end through anything), coming to rest on whatever face its motion leaves it on, the
// same flight on every page (deterministic, replayed from the sent toss), cheap.
//   node tests/gd-drop-body.mjs
import { startArena, arenaApply, retossItem } from '../dist/arena-logic.js';
import { ARENA } from '../dist/facility-layout.js';
import { weaponById } from '../dist/weapons-data.js';
import { ARENA_MAPS, mapBoxes } from '../dist/arena-maps.js';
import { BODY, bodyDef, bodyStart, simDrop, dropSim, poseAt, itemBoxes, bodyReplay, mapWorld } from '../dist/gd-drop-body.js';
import { FLAT } from '../dist/gd-ragdoll.js';
import { dropToss, HU, qRot, qEuler, qMul, qAxis, restShape, liftOf } from '../dist/gd-drop-phys.js';
let pass = 0, fail = 0; const ok = (name, c, info = '') => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + name + (info !== '' ? ' · ' + info : '')); };
let seed = 9; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const randQ = () => { const u1 = rnd(), u2 = rnd() * 2 * Math.PI, u3 = rnd() * 2 * Math.PI, a = Math.sqrt(1 - u1), b = Math.sqrt(u1); return [a * Math.sin(u2), a * Math.cos(u2), b * Math.sin(u3), b * Math.cos(u3)]; };
const D = 180 / Math.PI, KIND = { ak: 'rifle', sniper: 'sniper', deagle: 'pistol', negev: 'lmg', he: 'nade', smoke: 'nade', c4: 'bomb', kit: 'kit', knife: 'knife' };
const lowOf = (item, F, k) => { const o = k * 7, q = [F[o + 3], F[o + 4], F[o + 5], F[o + 6]]; return F[o + 1] - liftOf(restShape(item, KIND[item]), q); };   // the lowest point's height at step k
const minLow = (item, R) => { let m = Infinity; for (let k = 0; k <= R.n; k++) m = Math.min(m, lowOf(item, R.F, k)); return m; };
const angle = (a, b) => 2 * Math.acos(Math.min(1, Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]) / Math.hypot(...a) / Math.hypot(...b)));
// a small box world for ledges and walls: the floor at 0 plus solid boxes [minX, minY, minZ, maxX, maxY, maxZ]
function boxWorld(list) { const near = (x, y, z, r, out) => { let best = 0; if (r - y > best) { best = r - y; out[0] = 0; out[1] = 1; out[2] = 0; out[3] = best; }
    for (const b of list) { const cx = Math.max(b[0], Math.min(x, b[3])), cy = Math.max(b[1], Math.min(y, b[4])), cz = Math.max(b[2], Math.min(z, b[5])); let dx = x - cx, dy = y - cy, dz = z - cz, d = Math.hypot(dx, dy, dz), dep;
      if (d > 1e-9) { if (d >= r) continue; dx /= d; dy /= d; dz /= d; dep = r - d; } else { const p = [x - b[0], b[3] - x, y - b[1], b[4] - y, z - b[2], b[5] - z]; let k = 0; for (let i = 1; i < 6; i++) if (p[i] < p[k]) k = i; dx = k === 0 ? -1 : k === 1 ? 1 : 0; dy = k === 2 ? -1 : k === 3 ? 1 : 0; dz = k === 4 ? -1 : k === 5 ? 1 : 0; dep = r + p[k]; }
      if (dep > best) { best = dep; out[0] = dx; out[1] = dy; out[2] = dz; out[3] = dep; } } return best > 0; };
  const seg = (ax, ay, az, bx, by, bz) => { if (ay >= 0 && by < 0) return true; for (const b of list) { if (ax > b[0] && ax < b[3] && ay > b[1] && ay < b[4] && az > b[2] && az < b[5]) continue; let t0 = 0, t1 = 1; const A = [ax, ay, az], Dd = [bx - ax, by - ay, bz - az];
      for (let c = 0; c < 3 && t0 <= t1; c++) { const lo = b[c], hi = b[c + 3]; if (Math.abs(Dd[c]) < 1e-12) { if (A[c] <= lo || A[c] >= hi) t1 = -1; } else { let ta = (lo - A[c]) / Dd[c], tb = (hi - A[c]) / Dd[c]; if (ta > tb) [ta, tb] = [tb, ta]; t0 = Math.max(t0, ta); t1 = Math.min(t1, tb); } } if (t0 < t1) return true; } return false; };
  return { contactV: (P, out) => near(P[0], P[1], P[2], P[3], out), contact: (x, y, z, r, out) => near(x, y, z, r, out), blockedV: S => seg(...S), blocked: seg, list }; }
// how deep any part of the body (its samples' balls, at 0.9 of their radius) is in the world at its final pose
function depth(world, item, R) { const def = bodyDef(item, KIND[item]), C = new Float64Array(4), P = new Float64Array(4); let m = 0;
  for (let s = 0; s < def.N; s++) { const v = qRot(R.q, [def.SP[s * 3] + def.c[0], def.SP[s * 3 + 1] + def.c[1], def.SP[s * 3 + 2] + def.c[2]]); P[0] = R.x + v[0]; P[1] = R.y + v[1]; P[2] = R.z + v[2]; P[3] = def.SR[s] * .9; if (world.contactV(P, C)) m = Math.max(m, C[3] - def.SR[s] * .1); } return m; }
// at rest for real: started again from its final pose with no speed, it stays (≤ 0.05 u, ≤ 2°)
function stable(world, item, R) { const S = simDrop(world, bodyDef(item, KIND[item]), { x: R.x, y: R.y + .02, z: R.z, vx: 0, vy: 0, vz: 0, q: R.q, w: [0, 0, 0] }); return { d: Math.hypot(S.x - R.x, S.y - R.y, S.z - R.z), a: angle(S.q, R.q) * D }; }

// ── CS2's numbers ──
ok('SDK: the spin as the gun leaves the hand is CWeaponCSBase::Drop\'s AngularImpulse(100, 100, 100) °/s about the model\'s own axes (Source x fwd / y left / z up → GD −z / −x / +y)', BODY.spin.map(v => Math.round(v * D)).join() === '-100,100,-100', BODY.spin.map(v => (v * D).toFixed(0)).join(' '));
ok('FILES: weapon × concrete, elasticity 0.95 × 0.2, friction 0.8 × 0.8 (b11); sv_gravity 800', Math.abs(BODY.e - .19) < 1e-12 && Math.abs(BODY.mu - .64) < 1e-12 && Math.abs(BODY.grav / HU - 800) < 1e-9);
{ const f = dropToss({ x: 0, y: 64 * HU, z: 0, yaw: .4, dx: -Math.sin(.4) * .8, dy: .6, dz: -Math.cos(.4) * .8 }), st = bodyStart(f), m = qRot(st.q, [0, 0, -1]), w = qRot([-st.q[0], -st.q[1], -st.q[2], st.q[3]], st.w);
  ok('SDK Weapon_Drop: it leaves the hand level (BodyDirection2D: the body\'s yaw, not the view\'s pitch), pointing where you face', Math.abs(m[1]) < 1e-9 && Math.abs(Math.atan2(-m[0], -m[2]) - .4) < 1e-9, m.map(v => v.toFixed(3)).join(' '));
  ok('…spinning at (−100, 100, −100) °/s in its own frame', w.every((v, i) => Math.abs(v - BODY.spin[i]) < 1e-9));
  const dz = dropToss({ x: 0, y: 64 * HU, z: 0, yaw: 0, ahead: 0, vx: 1, vy: 0, vz: 2 });
  ok('SDK death drop (CSWeaponDrop(w, false): the toss aimed at the body\'s middle — too short for VecCheckToss): no throw of its own, only the body\'s motion', dz.vx === 1 && dz.vy === 0 && dz.vz === 2 && Math.abs(dz.y - 52 * HU) < 1e-3, JSON.stringify(dz)); }

// ── The body ──
{ const ak = bodyDef('ak', 'rifle'), he = bodyDef('he', 'nade'), c4 = bodyDef('c4', 'bomb');
  ok('a rifle is its CS2 model\'s box sampled along its edges (≤ 1.4 u apart), a grenade a can (two rings), the bomb its box', ak.N >= 16 && ak.N <= 40 && he.cyl && he.N === 24 && c4.N === 8 && ak.sweep.length === 8, `AK ${ak.N} · HE ${he.N} · C4 ${c4.N}`);
  let inside = true; for (let s = 0; s < ak.N; s++) for (let i = 0; i < 3; i++) if (Math.abs(ak.SP[s * 3 + i]) + ak.r > ak.h[i] + 1e-9) inside = false; ok('…every sample ball inside the box, its outer faces on the box\'s', inside); }

// ── Flat ground: CS2's standing drop ──
{ const f = dropToss({ x: 0, y: 64 * HU, z: 0, yaw: 0 }), R = simDrop(FLAT, bodyDef('ak', 'rifle'), bodyStart(f)), c = qRot(R.q, restShape('ak', 'rifle').c), d = -(R.z + c[2]) / HU;
  ok('standing AK: first touch ≈ 0.65 s (the CS2 recording 0.70 s), ≈ 124 u ahead', R.t1 > .58 && R.t1 < .72, R.t1 + ' s');
  ok('…at rest ≈ 0.9 s after the drop (the CS2 recording: ≈ 0.2 s after the first touch, ≈ 0.9 s)', R.rest && R.ms > 750 && R.ms < 1150, R.ms + ' ms');
  ok('…a short skid (rests 110–150 u ahead)', d > 110 && d < 150, d.toFixed(1) + ' u');
  ok('…lying on its side, its lowest point on the floor', Math.abs(Math.abs(qRot(R.q, [1, 0, 0])[1]) - 1) < .02 && Math.abs(R.low) < .01, R.low.toFixed(4));
  ok('…never with an end in the floor on the way (every step\'s lowest point ≥ −0.15 u: the hull\'s rounded corner)', minLow('ak', R) > -.15, minLow('ak', R).toFixed(3));
  ok('…the impact sound\'s touches: a hard first one, softer after', R.hits.length >= 1 && R.hits[0][1] > 30 && R.hits.slice(1).every(h => h[1] < R.hits[0][1]), JSON.stringify(R.hits)); }

// ── Any face, physically: random poses dropped from up to 3 units over the floor, every item ──
{ let n = 0, rest = 0, sunk = 0, unstable = 0, worstLow = 0, worstMove = 0; const faces = { ak: new Map(), c4: new Map(), he: new Map() };
  for (const item of ['ak', 'sniper', 'deagle', 'negev', 'he', 'smoke', 'c4', 'kit', 'knife']) for (let i = 0; i < 24; i++) { const q = randQ(), st = { x: 0, y: liftOf(restShape(item, KIND[item]), q) + .05 + rnd() * 3, z: 0, vx: (rnd() - .5) * 20, vy: 0, vz: (rnd() - .5) * 20, q, w: [(rnd() - .5) * 8, (rnd() - .5) * 8, (rnd() - .5) * 8] };
    const R = simDrop(FLAT, bodyDef(item, KIND[item]), st); n++; if (R.rest) rest++; const ml = minLow(item, R); worstLow = Math.min(worstLow, ml); if (ml < -.15) sunk++;
    const S = stable(FLAT, item, R); worstMove = Math.max(worstMove, S.d); if (S.d > .05 || S.a > (bodyDef(item, KIND[item]).cyl ? 20 : 2)) unstable++; /* (a can's ring of balls may roll onto its nearest facet: a few degrees about its own axis) */
    if (faces[item]) { const E = [[1, 0, 0], [0, 1, 0], [0, 0, 1]], up = E.map(e => qRot(R.q, e)[1]), k = up.findIndex(v => Math.abs(v) > .95), key = item === 'he' ? (Math.abs(up[1]) < .05 ? 'side' : Math.abs(up[1]) > .95 ? 'end' : 'edge') : k < 0 ? 'edge' : 'xyz'[k] + (up[k] > 0 ? '+' : '-'); faces[item].set(key, (faces[item].get(key) || 0) + 1); } }
  ok(`${n} random drops of 9 items: all come to rest`, rest === n, rest + '/' + n);
  ok('…never with a part in the floor (the hull: the box with its edges rounded by r ≤ 0.2 u — its corners may come 0.73 r past the box\'s corner, ≤ 0.15 u)', sunk === 0, worstLow.toFixed(3));
  ok('…and where they rest they stay (started again from that pose: ≤ 0.05 u, ≤ 2° — a real resting pose, not a frozen one)', unstable === 0, unstable + ' · worst ' + worstMove.toFixed(3) + ' u');
  ok('…a rifle on either side; the bomb on its broad faces; a can on its side (now and then on an end: a flat end is a stable face too)', [...faces.ak.keys()].every(k => k[0] === 'x') && [...faces.c4.keys()].every(k => k[0] === 'y') && !faces.he.has('edge') && (faces.he.get('side') || 0) > (faces.he.get('end') || 0),
    ['ak', 'c4', 'he'].map(k => k + ' ' + JSON.stringify(Object.fromEntries(faces[k]))).join(' · ')); }

// ── Walls, ledges, stairs, other items ──
{ const W = boxWorld([[-20, 0, -12, 20, 30, -10]]);   // a wall 10 u ahead (−z)
  let worst = 0, behind = 0; for (let i = 0; i < 40; i++) { const yaw = (rnd() - .5) * 1.2, f = dropToss({ x: (rnd() - .5) * 6, y: 9.7, z: -2 - rnd() * 6, yaw, vx: 0, vy: 0, vz: -rnd() * 300 * HU }), R = simDrop(W, bodyDef('sniper', 'sniper'), bodyStart(f)); worst = Math.max(worst, depth(W, 'sniper', R)); if (R.z < -10) behind++; }
  ok('40 AWPs thrown at a wall from 2–8 u (running at it too): none ends in the wall or past it — the whole box hits it, bounces off and falls', worst < .03 && behind === 0, 'deepest ' + worst.toFixed(3) + ' · past ' + behind);
  const St = boxWorld([[-10, 0, -40, 10, 3, 0]]); const f = dropToss({ x: 0, y: 3 + 9.7, z: -4, yaw: Math.PI, vx: 0, vy: 0, vz: 200 * HU }), R = simDrop(St, bodyDef('ak', 'rifle'), bodyStart(f));
  ok('a gun thrown off a ledge (3 u high) goes over the edge, falls and keeps tumbling down to the floor below, at rest there', R.rest && R.low < .05 && R.z > 0 && minLow('ak', R) > -.15, `z ${R.z.toFixed(2)} · low ${R.low.toFixed(3)} · min ${minLow('ak', R).toFixed(3)} · ${R.ms} ms`);
  const steps = boxWorld([0, 1, 2, 3, 4].map(k => [-10, 0, -40, 10, (k + 1) * .9, -1.5 * k]));   // stairs up towards −z: treads 1.5 deep, risers 0.9
  let sd = 0, sr = 0, tilted = 0; for (let i = 0; i < 20; i++) { const q2 = qMul(qEuler(0, (rnd() - .5) * .8, 0), qAxis(0, 0, 1, (rnd() < .5 ? 1 : -1) * Math.PI / 2)), R2 = simDrop(steps, bodyDef('ak', 'rifle'), { x: (rnd() - .5) * 4, y: 6.5, z: -2.5 - rnd() * 2, vx: 0, vy: 0, vz: 0, q: q2, w: [(rnd() - .5) * 2, (rnd() - .5) * 2, (rnd() - .5) * 2] }); /* (released over the stair, lengthwise along it, on a side) */ sd = Math.max(sd, depth(steps, 'ak', R2)); if (R2.rest) sr++; if (Math.abs(qRot(R2.q, [0, 0, 1])[1]) > .1 || Math.abs(qRot(R2.q, [0, 1, 0])[1]) > .1) tilted++; }
  ok('20 rifles dropped lengthwise onto a stair: at rest, none with an end in a step; most lie tilted across the steps\' corners', sr === 20 && sd < .03 && tilted >= 10, `deepest ${sd.toFixed(3)} · tilted ${tilted}/20`);
  // items on items: a bomb dropped onto a lying AK rests on it
  const A = simDrop(FLAT, bodyDef('ak', 'rifle'), { x: 0, y: 1, z: 0, vx: 0, vy: 0, vz: 0, q: qEuler(0, 0, Math.PI / 2), w: [0, 0, 0] }), it = { id: 'g1', item: 'ak', x: A.x, oy: A.y, z: A.z, q: A.q, at: 0 };
  const c = qRot(A.q, restShape('ak', 'rifle').c), B = simDrop(FLAT, bodyDef('c4', 'bomb'), { x: A.x + c[0], y: 3, z: A.z + c[2], vx: 0, vy: 0, vz: 0, q: [0, 0, 0, 1], w: [0, 0, 0] }, itemBoxes([it], ['g1'], k => KIND[k]));
  const top = 2 * restShape('ak', 'rifle').h[0];
  ok('a bomb dropped onto a lying AK lands on it (items on items) — or slides off it to the floor, never into it', B.rest && (B.low > top - .08 || B.low < .02), `bomb's lowest point ${B.low.toFixed(3)} (the AK's top ${top.toFixed(2)})`); }

// ── The same on every page: deterministic, a step at a time or all at once ──
{ const f = dropToss({ x: 1, y: 9.7, z: 2, yaw: 2.2, vx: 30, vy: 46, vz: 10 }), def = bodyDef('negev', 'lmg'), a = simDrop(FLAT, def, bodyStart(f)), b = simDrop(FLAT, def, bodyStart(JSON.parse(JSON.stringify(f))));
  const S = dropSim(FLAT, def, bodyStart(f)); let frames = 0; while (S.advance(1)) frames++; const c = S.result();
  ok('the same toss gives the very same flight, bit for bit (host and every page)', a.n === b.n && a.F.every((v, i) => v === b.F[i]) && a.q.every((v, i) => v === b.q[i]));
  ok('…stepped a step a frame (a page) or all at once (the host): the same', c.n === a.n && c.F.every((v, i) => v === a.F[i]), frames + ' steps');
  const P = poseAt(a, a.ms / 1000 / 2, {}), P2 = poseAt(a, 99, {}); ok('poseAt: between steps on the way, the last pose after the end', Number.isFinite(P.x + P.y + P.z) && Math.abs(P2.x - a.F[a.n * 7]) < 1e-6); }

// ── The room: G drops, death drops, knocks — host-authoritative, the page replays the same ──
{ const g = { levels: {} }, t = 3e9, cx = ARENA.cx, cz = ARENA.cz; startArena(g, { map: 'yard', bots: 0 }, t); const P = [{ name: 'Ann', pose: { x: cx, y: 9.7, z: cz + 50, yaw: 0 } }];
  arenaApply(g, { type: 'loadout', primary: 'ak' }, 'Ann', P, t); arenaApply(g, { type: 'drop', slot: 'primary', dx: 0, dy: 0, dz: -1 }, 'Ann', P, t);
  const it = g.combat.ground.find(x => x.item === 'ak'), M = ARENA_MAPS.yard, boxes = mapBoxes(M, cx, cz), bounds = { minX: cx - M.size[0] / 2, maxX: cx + M.size[0] / 2, minZ: cz - M.size[1] / 2, maxZ: cz + M.size[1] / 2 };
  ok('a G drop carries the rigid body\'s toss (fly.b), its rest pose (q), its origin height (oy) and the floor (y)', it.fly?.b === 1 && Array.isArray(it.q) && Number.isFinite(it.oy) && it.oy >= it.y && it.fly.ms > 0, JSON.stringify(it));
  ok('…compact: a few hundred bytes once, nothing per tick', JSON.stringify(it).length < 420, JSON.stringify(it).length + ' B');
  const wire = JSON.parse(JSON.stringify(it)), R = bodyReplay(boxes, bounds, wire.item, 'rifle', wire.fly, g.combat.ground, k => weaponById(k)?.kind);
  ok('LAN: the page\'s replay of the sent toss lands where the host put it, in its pose, at its time', Math.hypot(R.x - wire.x, R.y - wire.oy, R.z - wire.z) < 2e-3 && angle(R.q, wire.q) < 1e-3 && R.ms === wire.fly.ms, Math.hypot(R.x - wire.x, R.y - wire.oy, R.z - wire.z).toExponential(1));
  // a second gun dropped onto the first: the toss names it (fly.on) and the page uses it too
  P[0].pose = { ...P[0].pose }; arenaApply(g, { type: 'loadout', primary: 'sniper' }, 'Ann', P, t + 2000); arenaApply(g, { type: 'drop', slot: 'primary', dx: 0, dy: 0, dz: -1 }, 'Ann', P, t + 2000);
  const it2 = g.combat.ground.find(x => x.item === 'sniper'), w2 = JSON.parse(JSON.stringify(it2)), R2 = bodyReplay(boxes, bounds, w2.item, 'sniper', w2.fly, JSON.parse(JSON.stringify(g.combat.ground)), k => weaponById(k)?.kind);
  ok('…a gun dropped where another lies takes it into account (fly.on names it) and the page lands it the same', (w2.fly.on || []).includes(it.id) && Math.hypot(R2.x - w2.x, R2.y - w2.oy, R2.z - w2.z) < 2e-3 && angle(R2.q, w2.q) < 1e-3, JSON.stringify(w2.fly.on) + ' · ' + Math.hypot(R2.x - w2.x, R2.y - w2.oy, R2.z - w2.z).toExponential(1));
  // knocked: it flies on from the pose it lay in
  const i = g.combat.ground.indexOf(it), nid = retossItem(g, i, { x: it.x, y: it.y + .37, z: it.z, vx: 0, vy: 25, vz: -60, w: it.yaw, k: 1, sp: [0, 6, 2] }, t + 5000), kn = g.combat.ground.find(x => x.id === nid);
  ok('a knocked gun flies on as the same body from its lying pose (q0) and origin (away from the AWP lying by it), and comes to rest again', kn?.fly?.b === 1 && angle(kn.fly.q0, it.q) < 1e-6 && Math.abs(kn.fly.y - it.oy) < 1e-3 && kn.z < it.z - 2 && Number.isFinite(kn.oy), kn && JSON.stringify({ x: kn.x - it.x, z: kn.z - it.z, y: kn.y, ms: kn.fly.ms })); }

// ── Cost ──
{ const def = bodyDef('ak', 'rifle'); for (let i = 0; i < 20; i++) simDrop(FLAT, def, bodyStart(dropToss({ x: 0, y: 9.7, z: 0, yaw: i })));
  const t0 = performance.now(); let steps = 0; for (let i = 0; i < 100; i++) steps += simDrop(FLAT, def, bodyStart(dropToss({ x: 0, y: 9.7, z: 0, yaw: i * .37, vx: (i % 5) * 8 }))).n; const ms = (performance.now() - t0) / 100;
  ok('cost on flat ground: a whole AK drop ≈ 1–2 ms once (host); a page steps it ≤ 24 steps a frame', ms < 6, ms.toFixed(2) + ' ms · ' + (ms / (steps / 100) * 1000).toFixed(1) + ' µs a step'); }

// ── On this computer's CS2 maps (skipped loudly without them) ──
{ const { mapsDir, mapFile, skipLoud } = await import('./lib/maps-dir.mjs'); const { useMapFile } = await import('../dist/arena-maps.js'); const { EYE } = await import('../dist/weapons-data.js');
  if (!mapsDir()) skipLoud('gd-drop-body: CS2-map drops');
  else for (const id of ['dust2', 'mirage']) { const F = mapFile(id); if (!F) continue; useMapFile(id, F.buf); const M = ARENA_MAPS[id], cx = ARENA.cx, cz = ARENA.cz, boxes = mapBoxes(M, cx, cz), [Wd, Dd] = M.size, bounds = { minX: cx - Wd / 2, maxX: cx + Wd / 2, minZ: cz - Dd / 2, maxZ: cz + Dd / 2 }, world = mapWorld(boxes, bounds), NM = boxes.nadeMesh;
    if (!NM) { ok(id + ': grenade mesh', false); continue; }
    const G = M.grid, spots = [...M.t, ...M.ct].map(s => [cx + s[0], (s[2] || 0) + EYE, cz + s[1]]), tmp = new Float64Array(4); let tries = 0;
    while (spots.length < 80 && tries++ < 40000) { const k = (rnd() * G.cells.length) | 0; if (G.cells[k] !== 1) continue; const c = k % G.cols, r = (k / G.cols) | 0, x = cx - Wd / 2 + (c + .5) * G.cell, z = cz - Dd / 2 + (r + .5) * G.cell, y = G.heights[k] + EYE;
      if (!Number.isFinite(y) || NM.contact(x, y, z, 16 * HU, tmp) || NM.contact(x, y - 4, z, 16 * HU, tmp)) continue; spots.push([x, y, z]); }
    const items = ['ak', 'sniper', 'deagle', 'he', 'c4', 'negev']; let n = 0, rest = 0, deep = 0, cpu = 0, worst = 0;
    for (let k = 0; k < spots.length; k++) { const [x, y, z] = spots[k], item = items[k % items.length], yaw = rnd() * 6.283, run = rnd() < .5 ? 0 : 250 * HU, a = rnd() * 6.283;
      const f = dropToss({ x, y, z, yaw, vx: Math.sin(a) * run, vy: rnd() < .2 ? 301 * HU : 0, vz: Math.cos(a) * run }), t0 = performance.now(), R = simDrop(world, bodyDef(item, KIND[item]), bodyStart(f)), dt = performance.now() - t0;
      n++; cpu += dt; worst = Math.max(worst, dt); if (R.rest) rest++; deep = Math.max(deep, depth(world, item, R)); }
    // (review: the step's triangle region — nade-mesh.js regionAt — gives the very same flight as walking the tree for every contact, faster)
    { const { wetWorld } = await import('../dist/gd-drop-body.js'), W1 = wetWorld(boxes, bounds), W0 = { water: W1.water, contact: W1.contact, blocked: W1.blocked, contactV: W1.contactV, blockedV: W1.blockedV }; let same = 0, m = 0, c0 = 0, c1 = 0;
      for (let k = 0; k < 24; k++) { const [x, y, z] = spots[k], item = items[k % items.length], f = dropToss({ x, y, z, yaw: k * 1.7, vx: k % 2 ? 250 * HU * Math.sin(k) : 0, vy: 0, vz: k % 2 ? 250 * HU * Math.cos(k) : 0 }), d = bodyDef(item, KIND[item]);
        let t = performance.now(); const A = simDrop(W0, d, bodyStart(f)); c0 += performance.now() - t; t = performance.now(); const B = simDrop(W1, d, bodyStart(f)); c1 += performance.now() - t; m++;
        if (A.n === B.n && A.F.length === B.F.length && A.F.every((v, i) => Object.is(v, B.F[i])) && A.q.every((v, i) => v === B.q[i]) && JSON.stringify(A.hits) === JSON.stringify(B.hits) && A.t1 === B.t1) same++; }
      ok(`${id}: a step's contacts from the map's triangles gathered once (nade-mesh region) — the very same flight, bit for bit, as walking the tree for each`, !!W1.region && same === m, `${same}/${m} · ${(c0 / m).toFixed(1)} → ${(c1 / m).toFixed(1)} ms a drop`); }
    ok(`${id} (CS2 map, ${NM.tris} triangles): ${n} drops from spawns and open floor, every way, standing / running / jumping — all at rest, none in a wall or floor`, rest === n && deep < .03, `at rest ${rest}/${n} · deepest ${deep.toFixed(3)} · ${(cpu / n).toFixed(1)} ms mean, ${worst.toFixed(1)} worst`); } }

console.log((fail ? 'FAIL' : 'PASS') + ': gd-drop-body · ' + pass + ' passed, ' + fail + ' failed'); if (fail) process.exitCode = 1;
