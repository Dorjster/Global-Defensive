// b9 — dropped items under bullets and blasts (CS2: weapons are VPhysics props): the impulse math (cs_ammodef per ammo,
// CS2's model masses, the 2000 HU/s cap, the blast's min(300 · dmg, 30000)), a bullet's hit test against a lying gun,
// the host's re-toss (a new id with the b5 flight, never into the floor; rounds / owner kept), HE pushes, the C4 pushing
// items as its wave arrives, LAN replay identical. Then shooting grenades (gd-nade-shot.js — OUR addition, CS2 doesn't):
// each kind goes off where it lay, owned by the shooter; the item gone in the same tick; never twice; NADE_CHAIN off.
//   node tests/gd-drop-knock.mjs
import { startArena, arenaApply, arenaTick } from '../dist/arena-logic.js';
import { ARENA_MAPS, mapBoxes } from '../dist/arena-maps.js';
import { ARENA } from '../dist/facility-layout.js';
import { tossFlight, NADES } from '../dist/arena-nades.js';
import { knockShot, knockBlast, knockFly, itemKg, ammoJ, blastJ, rayItem, dropKnockTick, blastClear, shotRays, MAX_V, HU } from '../dist/gd-drop-knock.js';
import * as NS from '../dist/gd-nade-shot.js';
const { nadeShotTick, NADE_CHAIN, detonateAt, setShootLiveNades } = NS;
import { weaponById } from '../dist/weapons-data.js';
let seed = 3; Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
let pass = 0, fail = 0; const ok = (name, c, info = '') => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + name + (info !== '' ? ' · ' + info : '')); };
const cx = ARENA.cx, cz = ARENA.cz, EYE = 9.7, A = () => ({ vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, n: 0 }), hu = v => v / HU;
// ── Impulse math ──
{ const a = knockShot({ id: 'g1', item: 'ak', yaw: 0 }, 1, 0, 0, ammoJ(weaponById('ak')), 0, A()); ok('an AK bullet on a dropped AK: 2400 / 4 kg = 600 HU/s', Math.abs(hu(a.vx) - 600) < 1e-6, hu(a.vx)); }
{ const a = knockShot({ id: 'g1', item: 'pistol', yaw: 0 }, 1, 0, 0, ammoJ(weaponById('sniper')), 0, A()); ok('an AWP (.338, 2800) on a Glock (3 kg): 933 HU/s', Math.abs(hu(a.vx) - 933.33) < .1, hu(a.vx).toFixed(1)); }
{ const a = knockShot({ id: 'g1', item: 'he', yaw: 0 }, 1, 0, 0, ammoJ(weaponById('shotgun')), 0, A()); ok('a buckshot pellet (600) on a grenade (3 kg): 200 HU/s', Math.abs(hu(a.vx) - 200) < 1e-6); }
ok('masses (CS2 PHYS): rifle 4, AWP 5, Negev 6, SMG 3.5, pistol 3, Deagle 4, C4 4, grenades 3', itemKg('ak') === 4 && itemKg('sniper') === 5 && itemKg('negev') === 6 && itemKg('mp9') === 3.5 && itemKg('usps') === 3 && itemKg('deagle') === 4 && itemKg('c4') === 4 && itemKg('molotov') === 3);
{ const a = knockShot({ id: 'g1', item: 'ak', yaw: 0 }, 1, 0, 0, 2400, 2, A()), b = knockShot({ id: 'g1', item: 'ak', yaw: 0 }, 1, 0, 0, 2400, -2, A());
  ok('hit off the middle spins it, the other way on the other end', a.wy !== 0 && Math.sign(a.wy) === -Math.sign(b.wy), a.wy.toFixed(2) + ' / ' + b.wy.toFixed(2)); }
{ const a = knockBlast({ id: 'g1', item: 'pistol', x: 10, y: 0, z: 0 }, 0, 0, 0, .5, blastJ(99), 'n1', A()), f = knockFly({ id: 'g1', item: 'pistol', x: 10, y: 0, z: 0, yaw: 0, at: 0 }, a, 1e9);
  ok('an HE (99 → 29700 kg·in/s) on a pistol: past the 2000 HU/s cap → capped', hu(Math.hypot(a.vx, a.vy, a.vz)) > 2000 && Math.abs(hu(Math.hypot(f.vx, f.vy, f.vz)) - 2000) < 1, hu(Math.hypot(f.vx, f.vy, f.vz)).toFixed(0));
  ok('…away from the blast, spin within ±π (seeded: the same again)', f.vx > 0 && Math.abs(a.wx) <= Math.PI && JSON.stringify(knockBlast({ id: 'g1', item: 'pistol', x: 10, y: 0, z: 0 }, 0, 0, 0, .5, blastJ(99), 'n1', A())) === JSON.stringify(a)); }
ok('the blast impulse caps at 30000 (the C4)', blastJ(700) === 30000 && blastJ(99) === 29700);
ok('HE line of sight: a surface between blocks it', !blastClear({ nadeMesh: { first: () => .5 } }, 0, 0, 0, 1, 0, 0) && blastClear({ nadeMesh: { first: () => Infinity }, movers: [] }, 0, 0, 0, 1, 0, 0));
// ── On the host (the yard: flat) ──
function yard() { const g = { levels: {} }; let t = 3e9; startArena(g, { map: 'yard', bots: 0 }, t); const P = [];
  return { g, P, t: () => t, step(ms = 50) { t += ms; }, put(item, x, z, extra = {}) { const C = g.combat; C.ground ??= []; C.groundSeq = (C.groundSeq || 0) + 1; const it = { id: 'g' + C.groundSeq, item, x, z, y: 0, yaw: 0, at: t - 5000, by: 'Ann', team: null, ammo: weaponById(item)?.id === item && item !== 'c4' && !NADES[item] ? [30, 90] : null, ...extra }; C.ground.push(it); return it; } }; }
// a player Bob at (x, z) aiming at point p, firing shot number n of gun w
const aimAt = (p, from, w, n) => { const dx = p.x - from.x, dy = p.y - EYE, dz = p.z - from.z, L = Math.hypot(dx, dy, dz); return { x: from.x, y: EYE, z: from.z, yaw: Math.atan2(-dx, -dz), weapon: w, shot: { n, w, sp: Math.asin(dy / L), yaw: Math.atan2(-dx, -dz), o: [from.x, EYE, from.z] } }; };
{ const Y = yard(), it = Y.put('ak', cx + 6, cz + 6, { own: 'ann' }), bob = { name: 'Bob', pose: null }; Y.P.push(bob);
  bob.pose = aimAt({ x: it.x, y: .6, z: it.z }, { x: cx + 6, z: cz + 20 }, 'ak', 1); dropKnockTick(Y.g, Y.P, Y.t()); Y.step();   // (the first record: seen, no bullet)
  ok('a pose\'s first shot record is only remembered (no bullets from the past)', Y.g.combat.ground[0].id === it.id);
  bob.pose.shot.n = 2; const t0 = Y.t(); dropKnockTick(Y.g, Y.P, t0); const nw = Y.g.combat.ground.find(x => x.kb === it.id);
  ok('Bob\'s bullet at the dropped AK: re-tossed (a new id, kb the old one) with the push along the shot', !!nw && nw.fly && nw.fly.vz < 0 && nw.fly.k === 1 && Array.isArray(nw.fly.sp), JSON.stringify(nw?.fly));
  ok('…its rounds and owner kept', nw && nw.ammo?.[0] === 30 && nw.own === 'ann' && nw.item === 'ak');
  ok('…moving 600 HU/s at most (one AK bullet)', nw && hu(Math.hypot(nw.fly.vx, nw.fly.vy, nw.fly.vz)) <= 600.5, nw && hu(Math.hypot(nw.fly.vx, nw.fly.vy, nw.fly.vz)).toFixed(0));
  ok('…lands on the floor (never under it), a short way along', nw && nw.y >= -1e-6 && nw.y < .5 && Math.hypot(nw.x - it.x, nw.z - it.z) > .2 && Math.hypot(nw.x - it.x, nw.z - it.z) < 40, nw && nw.y + ' · ' + Math.hypot(nw.x - it.x, nw.z - it.z).toFixed(2));
  const wire = JSON.parse(JSON.stringify(nw)), G0 = mapBoxes(ARENA_MAPS.yard, cx, cz), [sw, sd] = ARENA_MAPS.yard.size, end = tossFlight(G0, { minX: cx - sw / 2, maxX: cx + sw / 2, minZ: cz - sd / 2, maxZ: cz + sd / 2 }, wire.fly);
  ok('LAN: a client\'s replay of the sent toss lands where the host put it (0 error)', Math.abs(end.x - nw.x) < 1e-9 && Math.abs(end.z - nw.z) < 1e-9 && end.ms === nw.fly.ms, (end.x - nw.x) + ' / ' + (end.z - nw.z));
  ok('…one small record (< 400 B)', JSON.stringify(nw).length < 400, JSON.stringify(nw).length + ' B');
  bob.pose.shot.n = 3; dropKnockTick(Y.g, Y.P, t0 + 10); ok('at most one re-toss per item in 50 ms', Y.g.combat.ground.filter(x => x.item === 'ak').length === 1 && Y.g.combat.ground[0].id === nw.id);
  bob.pose.shot.n = 4; bob.pose.shot.yaw += .5; bob.pose.shot.sp = 0; dropKnockTick(Y.g, Y.P, t0 + 200); ok('a bullet that misses moves nothing', Y.g.combat.ground[0].id === nw.id); }
{ const Y = yard(), it = Y.put('deagle', cx + 6, cz + 6), far = Y.put('ak', cx + 6 + 400 * HU, cz + 6); Y.g.combat.nades = [{ id: 'nX', kind: 'he', phase: 'boom', x: cx + 6 - 40 * HU, y: .5, z: cz + 6, firedAt: Y.t(), by: 'Bob' }];
  dropKnockTick(Y.g, [], Y.t()); const nw = Y.g.combat.ground.find(x => x.kb === it.id);
  ok('an HE 40 HU away throws the Deagle away from it (at the cap)', !!nw && nw.fly.vx > 0 && Math.abs(hu(Math.hypot(nw.fly.vx, nw.fly.vy, nw.fly.vz)) - 2000) < 1, nw && hu(Math.hypot(nw.fly.vx, nw.fly.vy, nw.fly.vz)).toFixed(0));
  ok('…the AK 400 HU away (past its 350) stays', Y.g.combat.ground.some(x => x.id === far.id));
  dropKnockTick(Y.g, [], Y.t() + 300); ok('…each blast pushes once', Y.g.combat.ground.filter(x => x.kb).length === 1); }
{ const r = rayItem({ id: 'g', item: 'sniper', x: 0, y: 0, z: 0, yaw: 0, at: 0 }, 0, 3, -4.5, 0, -1, 0, 10, 1e9), r2 = rayItem({ id: 'g', item: 'sniper', x: 0, y: 0, z: 0, yaw: 0, at: 0 }, 0, 3, 3.5, 0, -1, 0, 10, 1e9);
  ok('the hit test follows the gun\'s length (an AWP\'s muzzle end hit — u along the muzzle — past its butt missed)', r && r[1] > 4 && !r2, JSON.stringify(r)); }
// ── The C4's wave pushes items as it arrives (dust2, a round blown up) ──
{ const g = { levels: {} }; let t = 9e9; startArena(g, { map: 'dust2', kind: 'defuse', bots: 0, freezeS: 1 }, t); const M = ARENA_MAPS.dust2, sp = M.t[0], fy = M.nav?.floorAt(sp[0], sp[1]) || 0;
  const P = [{ id: 'Ann', name: 'Ann', pose: { x: cx + sp[0], y: fy + EYE, z: cz + sp[1], yaw: 0 } }]; for (let i = 0; i < 60; i++) { t += 50; arenaTick(g, P, .05, t); }
  const C = g.combat, r = C.d.round, bx = P[0].pose.x, bz = P[0].pose.z; C.ground = [{ id: 'g900', item: 'ak', x: bx + 800 * HU, z: bz, y: fy, yaw: 1, at: t - 9000, by: 'Ann', ammo: [30, 90] }];
  r.phase = 'planted'; r.planted = { x: bx, y: fy, z: bz, site: 'A', at: t, explodeAt: t + 10, by: 'Ann' }; t += 50; arenaTick(g, P, .05, t);
  const arr = 10 + (Math.hypot(800, 4) - 225) / 2100 * 1000; ok('the bomb has gone off; the AK 800 HU away not pushed before the wave reaches it (' + arr.toFixed(0) + ' ms)', !!r.boom && C.ground[0].id === 'g900');
  for (let i = 0; i < 12; i++) { t += 50; arenaTick(g, P, .05, t); } const nw = C.ground.find(x => x.kb === 'g900');
  ok('…pushed away from the bomb as it arrives, through walls (no sight test), at the cap', !!nw && nw.fly.vx > 0 && Math.abs(hu(Math.hypot(nw.fly.vx, nw.fly.vy, nw.fly.vz)) - 2000) < 1, JSON.stringify(nw?.fly)); }
// ── Shooting grenades (OUR addition) ──
ok('constants: SHOOT_LIVE_NADES off (dropped utility only), NADE_CHAIN off (CS2 never chains)', NS.SHOOT_LIVE_NADES === false && NADE_CHAIN === false);
for (const kind of ['he', 'flash', 'smoke', 'decoy', 'molotov', 'incendiary']) {
  const Y = yard(), it = Y.put(kind, cx + 6, cz + 6), bob = { name: 'Bob', pose: null }, cid = { name: 'Cid', pose: { x: cx + 6 + 5, y: EYE, z: cz + 6, yaw: 0 } }; Y.P.push(bob, cid);
  bob.pose = aimAt({ x: it.x, y: 3.5 * HU, z: it.z }, { x: cx + 6, z: cz + 16 }, 'ak', 1); arenaTick(Y.g, Y.P, .05, Y.t()); for (const k in Y.g.combat.spawnTo || {}) delete Y.g.combat.spawnTo[k]; Y.g.combat.safe = new Proxy({}, { set: () => true, get: () => undefined }); nadeShotTick(Y.g, Y.P, Y.t()); Y.step(); bob.pose.shot.n = 2;   // (deathmatch: no spawn protection for this check)
  const t = Y.t(); nadeShotTick(Y.g, Y.P, t); const g = (Y.g.combat.nades || []).find(n => n.kind === kind);
  ok(kind + ': shot → the item is gone and its grenade is Bob\'s', !Y.g.combat.ground.some(x => x.id === it.id) && g?.by === 'Bob', JSON.stringify(g && { by: g.by, phase: g.phase }));
  arenaTick(Y.g, Y.P, .05, t); const want = { he: 'boom', flash: 'pop', smoke: 'smoke', decoy: 'decoy', molotov: 'fire', incendiary: 'fire' }[kind];
  ok(kind + ': …goes off in the same tick, where it lay (' + want + ')', g.phase === want && Math.hypot(g.x - it.x, g.z - it.z) < .5, g.phase + ' ' + Math.hypot(g.x - it.x, g.z - it.z).toFixed(3));
  if (kind === 'he') ok('he: Cid next to it is hurt, the damage Bob\'s', (Y.g.combat.hp?.cid ?? 100) < 100 && (Y.g.combat.dmg?.cid?.bob > 0 || Y.g.combat.down?.cid?.by === 'Bob'), JSON.stringify({ hp: Y.g.combat.hp, dmg: Y.g.combat.dmg }));
  if (kind === 'decoy') ok('decoy: fakes the shooter\'s gun', !!g.gun && g.seed > 0, g.gun);
  bob.pose.shot.n = 3; const n0 = Y.g.combat.nades.length; nadeShotTick(Y.g, Y.P, t + 100); ok(kind + ': never twice', Y.g.combat.nades.length === n0); }
for (const live of [false, true]) { setShootLiveNades(live); const Y = yard(), bob = { name: 'Bob', pose: null }; Y.P.push(bob); const g = detonateAt(Y.g, 'he', cx + 6, 0, cz + 6, 'Ann', Y.t()); g.shot = 0; g.by = 'Ann'; g.n = 0; g.at = Y.t(); g.phase = 'air'; g.y = 3;   // (a thrown HE in flight)
  bob.pose = aimAt({ x: g.x, y: g.y, z: g.z }, { x: cx + 6, z: cz + 16 }, 'ak', 1); nadeShotTick(Y.g, Y.P, Y.t()); Y.step(); bob.pose.shot.n = 2; nadeShotTick(Y.g, Y.P, Y.t());
  if (!live) ok('default: a thrown grenade in flight shot stays Ann\'s and is not set off', g.by === 'Ann' && !g.shot, JSON.stringify({ by: g.by, shot: g.shot }));
  else { ok('SHOOT_LIVE_NADES on: a live grenade in flight shot is Bob\'s now, set to go off', g.by === 'Bob' && g.shot === 1); arenaTick(Y.g, Y.P, .05, Y.t()); ok('…and it goes off that tick', g.phase === 'boom', g.phase); } }
setShootLiveNades(false);
{ const Y = yard(), he = Y.put('he', cx + 6, cz + 6); Y.g.combat.nades = [{ id: 'nB', kind: 'he', phase: 'boom', x: cx + 6 - 20 * HU, y: .5, z: cz + 6, firedAt: Y.t(), by: 'Bob' }];
  nadeShotTick(Y.g, [], Y.t()); ok('NADE_CHAIN off: a blast next to an HE item doesn\'t set it off', Y.g.combat.ground.some(x => x.id === he.id)); }
// (review) a client claiming shots faster than its gun fires pushes no more than the gun could: the AWP (1.46 s a shot)
{ const Y = yard(), mal = { name: 'Mal', pose: null }; Y.P.push(mal); let n = 1, rays = 0; mal.pose = aimAt({ x: cx + 30, y: 1, z: cz }, { x: cx, z: cz }, 'sniper', n); shotRays(Y.g, Y.P, Y.t());
  for (let k = 0; k < 40; k++) { Y.step(50); n += 3; mal.pose.shot.n = n; rays += shotRays(Y.g, Y.P, Y.t()).length; }   // (2 s, 120 shots claimed)
  ok('fire rate: 120 AWP shots claimed in 2 s → at most 3 banked + 2 s of the gun\'s rate', rays >= 1 && rays <= 3 + Math.ceil(2000 * 1.25 / weaponById('sniper').rateMs) + 1, rays);
  const ak = { name: 'Ak', pose: aimAt({ x: cx + 30, y: 1, z: cz }, { x: cx, z: cz + 4 }, 'ak', 1) }; Y.P.push(ak); shotRays(Y.g, Y.P, Y.t()); let r2 = 0; for (let k = 0; k < 20; k++) { Y.step(50); if (k % 2) { ak.pose.shot.n++; } r2 += shotRays(Y.g, Y.P, Y.t()).filter(r => r.by === 'Ak').length; }
  ok('…an AK fired at its real rate (one a 100 ms) loses no shot', r2 === 10, r2); }
console.log(`\n${fail ? 'FAIL' : 'PASS'}: gd-drop-knock · ${pass}/${pass + fail}`); process.exit(fail ? 1 : 0);
