// b5 DROP — CS2's item drop and throw (G): the launch (Source CSWeaponDrop / VecCheckToss + your own velocity), the arc
// (standing, running, jump-throw; looking up / down), the tumble (deterministic from the id), weapon bounce (short skid),
// the rest pose (on the floor, never in a wall or a step; tilted on stairs), what drops (every gun, the bomb, the Zeus,
// each grenade one at a time — never the knife), C4 rules, and LAN replication (a client's replay of the compact spawn
// state lands where the host put it). Built-in maps: runs everywhere.
//   node tests/gd-drop-phys.mjs
import { startArena, arenaApply, arenaTick } from '../dist/arena-logic.js';
import { ARENA_MAPS, mapBoxes, segmentClear } from '../dist/arena-maps.js';
import { ARENA } from '../dist/facility-layout.js';
import { tossFlight, floorUnder, tossState, stepNade, TOSS_DT } from '../dist/arena-nades.js';
import { dropToss, checkToss, dropSpin, spinTime, restYaw, restPlane, DROP, HU, landPose } from '../dist/gd-drop-phys.js';
import { weaponById } from '../dist/weapons-data.js';
import { bodyReplay } from '../dist/gd-drop-body.js';   // (b13 GUN DROP: a toss is a rigid body — fly.b; a page replays the same flight)
import { headingOf } from '../dist/gd-drop-phys.js';
const LANDP = it => landPose(it.item, weaponById(it.item)?.kind, it.fly, it.id);   // (b12 DROP: the rest pose and the topple's move the host takes)
import { teamOf } from '../dist/arena-defuse.js';
let seed = 11; Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
let pass = 0, fail = 0; const ok = (name, c, info = '') => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + name + (info !== '' ? ' · ' + info : '')); };
const cx = ARENA.cx, cz = ARENA.cz, EYE = 9.7, m = u => (u / HU * .01905).toFixed(2) + ' m';   // (1 Hammer unit ≈ 1.905 cm)
// ── The launch: Source's numbers ──
{ const f = dropToss({ x: 0, y: 64 * HU, z: 0, yaw: 0 }), fx = f.vz / HU, fy = f.vy / HU;
  ok('standing, looking level: ≈ 190 u/s ahead and ≈ 180 u/s up (VecCheckToss to 100 u along the view from the middle)', Math.abs(-fx - 190) < 6 && Math.abs(fy - 180) < 6, (-fx).toFixed(1) + ' / ' + fy.toFixed(1));
  ok('…released 12 u under the eye, at the player (no offset through a wall)', Math.abs(f.y - 52 * HU) < .01 && f.x === 0 && f.z === 0, f.y);
  const up = dropToss({ x: 0, y: 64 * HU, z: 0, yaw: 0, dx: 0, dy: .7071, dz: -.7071 }), dn = dropToss({ x: 0, y: 64 * HU, z: 0, yaw: 0, dx: 0, dy: -.7071, dz: -.7071 });
  ok('looking up throws it higher, looking down nearer (Source: a longer toss down gets a little more lift, not more reach)', up.vy > f.vy + 50 * HU && -dn.vz < -f.vz && -up.vz < -f.vz, [up.vy, f.vy, dn.vy].map(v => (v / HU).toFixed(0)).join(' / ') + ' up · ' + [up.vz, f.vz, dn.vz].map(v => (-v / HU).toFixed(0)).join(' / ') + ' ahead');
  const crazy = dropToss({ x: 0, y: 64 * HU, z: 0, yaw: 0, vx: 1e6, vy: 1e6, vz: -1e6 });
  ok('a client\'s velocity is clamped (never across the map)', Math.hypot(crazy.vx, crazy.vz) < (190 + 330) * HU && crazy.vy <= f.vy + DROP.up + 1e-2, (Math.hypot(crazy.vx, crazy.vz) / HU).toFixed(0));
  const bad = dropToss({ x: 0, y: 64 * HU, z: 0, yaw: 1, dx: NaN, dy: 'x', dz: null, vx: NaN });
  ok('bad numbers: a level toss along the yaw', Number.isFinite(bad.vx + bad.vy + bad.vz) && Math.abs(Math.atan2(-bad.vx, -bad.vz) - 1) < 1e-3);
  const v = {}; ok('checkToss reaches its target (flat)', checkToss(0, 0, 0, 10, 0, 0, v) && v.vx > 0 && v.vy > 0); }
// ── Arcs on the flat yard: standing, running, jump-throw ──
const flat = (who, extra = {}, map = 'yard') => { const g = { levels: {} }, t = 3e9; startArena(g, { map, bots: 0 }, t); const z0 = cz + 50;   // (79 units clear towards −z there)
  const P = [{ name: who, pose: { x: cx, y: EYE, z: z0, yaw: 0, ...extra.pose } }]; arenaApply(g, { type: 'loadout', primary: 'ak' }, who, P, t);
  arenaApply(g, { type: 'drop', slot: 'primary', ...extra.a }, who, P, t); const it = g.combat.ground.find(x => x.item === 'ak'); return { g, it, d: Math.hypot(it.x - cx, it.z - z0), P, t }; };
{ const s = flat('Ann'), r = flat('Ann', { a: { dx: 0, dy: 0, dz: -1, vx: 0, vy: 0, vz: -250 * HU } }), j = flat('Ann', { a: { dx: 0, dy: 0, dz: -1, vx: 0, vy: 301.993 * HU, vz: 0 } });   // (a standing jump-throw: the yard has ≈ 10 m clear here, a running one flies past that — measured on open ground below)
  ok('standing drop lands 2–3.5 m ahead (the CS2 recording: 2–3 m), at rest 0.6–1.25 s after the drop (recording ≈ 0.9; b13: the rigid body comes to rest from its motion, ≈ 0.9–1.15 s)', s.d / HU > 105 && s.d / HU < 185 && s.it.fly.ms > 600 && s.it.fly.ms < 1250, m(s.d) + ', ' + s.it.fly.ms + ' ms');
  ok('…first touch about 0.65 s in (recording 0.70 s)', s.it.fly.t1 > .5 && s.it.fly.t1 < .8, s.it.fly.t1);
  ok('…and a weapon skids only a little after it lands (not a grenade\'s bounces)', s.it.fly.ms / 1000 - s.it.fly.t1 < .6, ((s.it.fly.ms / 1000) - s.it.fly.t1).toFixed(3) + ' s');
  ok('running (250 u/s) throws it much farther', r.d > s.d * 1.6, m(r.d) + ' vs ' + m(s.d));
  ok('a standing jump-throw is still caught by the overhang 24 units ahead on the yard (no flying through it)', j.it.z > cz + 50 - 24 - 6 || j.it.fly.t1 > 1, m(j.d));
  // open flat ground (no walls): the reach of the launch alone, to its first touch
  const reach = (a) => { const f = dropToss({ x: 0, y: 64 * HU, z: 0, yaw: 0, dx: 0, dy: 0, dz: -1, ...a }), g = DROP.grav, t = (f.vy + Math.sqrt(f.vy * f.vy + 2 * g * f.y)) / g; return Math.hypot(f.vx, f.vz) * t; };
  const R0 = reach({}), R1 = reach({ vz: -250 * HU }), R2 = reach({ vz: -250 * HU, vy: 301.993 * HU });
  const Rj = reach({ vy: 301.993 * HU }); ok('open ground: a standing jump-throw goes ≈ 2× a plain drop', Rj > R0 * 1.7, m(Rj) + ' vs ' + m(R0));
  ok('open ground: standing ≈ 2.4 m to the first touch, running ≈ 5 m, a running jump-throw ≈ 11 m (much farther: CS2\'s jump-throw)', R0 / HU > 110 && R0 / HU < 140 && R1 > R0 * 1.8 && R2 > R1 * 1.8, [R0, R1, R2].map(m).join(' / '));
  ok('it lands ahead where you look (yaw 0: −z; b13: the origin a little to a side as the body turns — CS2\'s 100°/s spin)', s.it.z < cz + 50 - 10 && Math.abs(s.it.x - cx) < 3, (s.it.x - cx).toFixed(2));
  ok('…the tumble starts at your facing (fly.w) and the lying yaw is the heading of the pose it came to rest in (b13: it.q from the rigid body)', s.it.fly.w === 0 && s.it.fly.b === 1 && (a => Math.min(a, 2 * Math.PI - a))(Math.abs((((s.it.yaw - headingOf(s.it.q)) % (2 * Math.PI)) + 4 * Math.PI) % (2 * Math.PI))) < 2e-3, s.it.yaw + ' vs ' + headingOf(s.it.q).toFixed(3));
  ok('on flat ground it lies flat (no tilt; b13: its lowest point on the floor)', !s.it.tn && Math.abs(s.it.y) < .02, JSON.stringify(s.it.tn) + ' · ' + s.it.y);
  // LAN: the room sends only the spawn state and the rest pose; a client's replay (arena-ui: tossState + stepNade at TOSS_DT) lands on it
  const M = ARENA_MAPS.yard, boxes = mapBoxes(M, cx, cz), bounds = { minX: cx - M.size[0] / 2, maxX: cx + M.size[0] / 2, minZ: cz - M.size[1] / 2, maxZ: cz + M.size[1] / 2 };
  for (const [nm, x] of [['standing', s], ['jump-throw', j]]) { const wire = JSON.parse(JSON.stringify(x.it)), R = bodyReplay(boxes, bounds, wire.item, weaponById(wire.item)?.kind, wire.fly, x.g.combat.ground, id => weaponById(id)?.kind);   // (b13: the page's replay — gd-drop-body, from the sent toss)
    const wl = Math.hypot(...wire.q), dq = Math.abs(R.q[0] * wire.q[0] + R.q[1] * wire.q[1] + R.q[2] * wire.q[2] + R.q[3] * wire.q[3]) / wl;   // (q is sent to 4 decimals)
    ok('LAN (' + nm + '): a client\'s replay of the sent toss comes to rest where the host put it, in its pose, at its time, with the same first touch', Math.hypot(R.x - wire.x, R.y - wire.oy, R.z - wire.z) < 2e-3 && dq > 1 - 1e-7 && Math.abs(R.ms - wire.fly.ms) < 1 && Math.abs(R.t1 - wire.fly.t1) < 1e-3, Math.hypot(R.x - wire.x, R.y - wire.oy, R.z - wire.z).toExponential(1) + ' · ' + dq); }
  ok('LAN: a dropped item is a few hundred bytes once (no per-tick stream)', JSON.stringify(s.it).length < 420, JSON.stringify(s.it).length + ' B');
  const a1 = dropSpin('g7'), a2 = dropSpin('g7'), b = dropSpin('g8');
  ok('the tumble is the same on every screen (from the id) and ≈ 200°/s per axis', a1.x === a2.x && a1.y === a2.y && a1.z === a2.z && a1.x !== b.x && [a1.x, a1.y].every(w => Math.abs(w) > 2.5 && Math.abs(w) < 4.5));
  ok('…and dies down after the first touch', spinTime(2, .6) < .6 + .5 && spinTime(.3, .6) === .3); }
// ── Never inside geometry, always on the floor: drops all round the built-in maps' spawns, every direction, standing / running / jumping / looking up ──
for (const map of ['dust2', 'yard']) { const M = ARENA_MAPS[map], g = { levels: {} }; let t = 5e9; startArena(g, { map, kind: M.kind === 'defuse' ? 'defuse' : undefined, bots: 0 }, t);
  const boxes = mapBoxes(M, cx, cz), spots = [...(M.t || []), ...(M.ct || []), ...(M.spawns || [])].slice(0, 12); let n = 0, inside = 0, floating = 0, sunk = 0; const bad = [];
  if (!spots.length) { ok(map + ': spawn spots to drop from', false); continue; }
  for (const sp of spots) for (let k = 0; k < 8; k++) { const yaw = k * Math.PI / 4, fy = M.nav ? M.nav.floorAt(sp[0], sp[1]) || 0 : 0, P = [{ name: 'Ann', pose: { x: cx + sp[0], y: EYE + fy, z: cz + sp[1], yaw } }];
    (g.arena.loadout.ann ??= { primary: null, secondary: 'pistol', nades: [] }).primary = 'sniper';
    const kind = k % 4, a = { type: 'drop', slot: 'primary', dx: -Math.sin(yaw) * (kind === 3 ? .6 : 1), dy: kind === 3 ? .8 : 0, dz: -Math.cos(yaw) * (kind === 3 ? .6 : 1), vx: kind ? -Math.sin(yaw) * 250 * HU : 0, vy: kind === 2 ? 301.993 * HU : 0, vz: kind ? -Math.cos(yaw) * 250 * HU : 0 };
    arenaApply(g, a, 'Ann', P, t += 50); const it = g.combat.ground[g.combat.ground.length - 1]; n++;
    const f = floorUnder(boxes, it.x, it.z, it.y + 1);
    if (!segmentClear(boxes, it.x, it.y + .3, it.z, it.x, it.y + 1.2, it.z)) { inside++; bad.push('in ' + JSON.stringify([it.x, it.y, it.z].map(v => +v.toFixed(2)))); }
    if (it.fly?.b) { const fo = floorUnder(boxes, it.x, it.z, it.oy + .3); if (Number.isFinite(fo) && fo - it.oy > .05) { sunk++; bad.push('origin sunk ' + (fo - it.oy).toFixed(2)); } if (!(it.oy >= it.y - 1e-6) || it.oy - it.y > 6) { floating++; bad.push('origin vs lowest point ' + (it.oy - it.y).toFixed(2)); } }   // (b13: a rigid body rests on its contacts — tilted over a step its lowest point may be over a lower floor than its origin: the origin is never under the floor beneath it)
    else { if (Number.isFinite(f) && it.y - f > .6) { floating++; bad.push('float ' + (it.y - f).toFixed(2)); }
    if (Number.isFinite(f) && f - it.y > .05) { sunk++; bad.push('sunk ' + (f - it.y).toFixed(2)); } }
    g.combat.ground.length = 0; }
  ok(map + ': ' + n + ' drops (every way, standing / running / jumping / looking up): none inside the map, floating or sunk', n >= 40 && !inside && !floating && !sunk, bad.slice(0, 4).join(' | ')); }
// ── Stairs: a gun lying across steps rests on their corners (never an end in a step), tilted with them ──
{ const steps = (x, z, top) => Math.max(0, Math.min(3, Math.floor(-z / 1.5))) * .9;   // (steps up towards −z, 0.9 high, 1.5 deep)
  const L = [3.8, 2.3, 1.6], pl = restPlane(steps, 0, 0, -2.2, 0, L), ny = Math.sqrt(1 - pl.nx * pl.nx - pl.nz * pl.nz); let worst = 0;
  for (let u = -L[1]; u <= L[0]; u += .05) { const z = -2.2 - u, h = pl.y - (pl.nz * (z + 2.2)) / ny, fl = steps(0, z); worst = Math.max(worst, fl - h); }
  ok('a rifle across stairs lies on their corners, tilted with them (no end in a step)', worst <= 1e-6 && pl.nz !== 0, 'tilt ' + (Math.asin(Math.hypot(pl.nx, pl.nz)) * 180 / Math.PI).toFixed(1) + '°, worst ' + worst.toFixed(3));
  const fl = restPlane(() => 2, 0, 2, 0, 1, L); ok('…flat floor: flat', fl.nx === 0 && fl.nz === 0 && fl.y === 2);
  const wall = restPlane((x, z) => z < -1 ? 30 : 0, 0, 0, 0, 0, L); ok('…a wall at one end is no support (it is not stood up the wall)', wall.nx === 0 && wall.nz === 0 && wall.y === 0, JSON.stringify(wall)); }
// ── What drops: every gun, the Zeus, each grenade one at a time, the bomb — never the knife ──
{ const g = { levels: {} }; let t = 6e9; startArena(g, { map: 'dust2', kind: 'defuse', bots: 0 }, t); const M = ARENA_MAPS.dust2;
  const at = ([x, z]) => ({ x: cx + x, y: EYE + (M.nav ? M.nav.floorAt(x, z) || 0 : 0), z: cz + z, yaw: 0 });
  const P = [{ name: 'Ann', pose: at(M.t[0]) }, { name: 'Cy', pose: at(M.ct[0]) }]; arenaTick(g, P, .05, t += 50); P[0].pose = at(M.t[0]); P[1].pose = at(M.ct[0]);
  const l = g.arena.loadout.ann ??= { primary: null, secondary: 'pistol', nades: [] }; l.secondary = 'pistol'; l.primary = 'ak'; l.nades = ['flash', 'flash', 'he', 'smoke']; l.zeus = true;
  let why = ''; try { arenaApply(g, { type: 'drop', slot: 'knife' }, 'Ann', P, t += 50); } catch (e) { why = e.message; }
  ok('the knife never drops (and a knife request does not drop your rifle)', /knife/i.test(why) && l.primary === 'ak', why);
  arenaApply(g, { type: 'drop', slot: 'nades', kind: 'flash' }, 'Ann', P, t += 50);
  ok('a grenade drops one at a time (two flashbangs: one stays in hand)', l.nades.filter(x => x === 'flash').length === 1 && g.combat.ground.some(x => x.item === 'flash' && x.fly));
  for (const k of ['he', 'smoke']) arenaApply(g, { type: 'drop', slot: 'nades', kind: k }, 'Ann', P, t += 50);
  ok('…HE and smoke too, each tossed', ['he', 'smoke'].every(k => g.combat.ground.some(x => x.item === k && x.fly?.ms > 0)) && !l.nades.includes('he'));
  arenaApply(g, { type: 'drop', slot: 'secondary' }, 'Ann', P, t += 50); ok('the pistol drops, tossed', l.secondary === null && g.combat.ground.some(x => x.item === 'pistol' && x.fly));
  // the Zeus: dropped while recharging, it is still recharging in the next hands; picked up full, full
  l.zeusReady = t + 20000; arenaApply(g, { type: 'drop', slot: 'zeus' }, 'Ann', P, t += 50); const z = g.combat.ground.find(x => x.item === 'zeus');
  ok('the Zeus x27 drops (tossed), its recharge with it', !l.zeus && z?.fly?.ms > 0 && z.zr > t, z && JSON.stringify({ zr: z.zr, ms: z.fly?.ms }));
  P[1].pose = { ...P[1].pose, x: z.x, z: z.z + 1, y: z.y + EYE }; const lc = g.arena.loadout.cy ??= { primary: null, secondary: 'usps', nades: [] }; lc.zeus = false;
  const r = arenaApply(g, { type: 'pickup', id: z.id, swap: true }, 'Cy', P, t += 2000);
  ok('…picked up by anyone (E), still recharging', /Zeus/.test(r) && lc.zeus && lc.zeusReady > t, r);
  why = ''; g.combat.ground.push({ ...z, id: 'gz2' }); try { arenaApply(g, { type: 'pickup', id: 'gz2' }, 'Cy', P, t += 50); } catch (e) { why = e.message; } ok('…never two', /already/i.test(why), why);
  // the bomb: only the carrier drops it; a CT never takes it; a T does
  const carrier = g.combat.d.bomb.carrier, cp = P.find(p => p.name.toLowerCase() === carrier), other = P.find(p => p !== cp);
  why = ''; try { arenaApply(g, { type: 'drop', slot: 'bomb' }, other.name, P, t += 50); } catch (e) { why = e.message; } ok('only the carrier drops the bomb', /don.t have the bomb/i.test(why), why);
  if (cp) { arenaApply(g, { type: 'drop', slot: 'bomb', dx: 0, dy: 0, dz: -1, vx: 0, vy: 301.993 * HU, vz: -250 * HU }, cp.name, P, t += 50); const b = g.combat.ground.find(x => x.item === 'c4');
    ok('the bomb is thrown like a gun (a jump-throw carries it too), quietly', b?.fly?.ms > 0 && b.fly.q === 1 && Math.hypot(b.x - cp.pose.x, b.z - cp.pose.z) > 20, b && Math.hypot(b.x - cp.pose.x, b.z - cp.pose.z).toFixed(1));
    const ct = P.find(p => teamOf(g, p.name) === 'ct'); if (ct) { ct.pose = { ...ct.pose, x: b.x, z: b.z, y: b.y + EYE }; why = ''; try { arenaApply(g, { type: 'pickup', id: b.id, swap: true }, ct.name, P, t += 5000); } catch (e) { why = e.message; } ok('…a CT cannot pick it up', /Only Terrorists/.test(why), why); }
    cp.pose = { ...cp.pose, x: b.x, z: b.z, y: b.y + EYE }; arenaTick(g, P, .05, t += 5000); arenaTick(g, P, .05, t += 50); /* (b13 BOMB: the first tick after the host stood still > 250 ms reads the poses before any C4 touch — TICK.c4wait) */ ok('…a T walking over it once landed takes it', g.combat.d.bomb.carrier === carrier && !g.combat.ground.some(x => x.item === 'c4')); } }
// ── A drop facing a wall point-blank stays on your side ──
{ const g = { levels: {} }, t = 7e9; startArena(g, { map: 'yard', bots: 0 }, t); const M = ARENA_MAPS.yard, boxes = mapBoxes(M, cx, cz); let found = null;
  for (let s = 0; s < 400 && !found; s++) { const x = cx + (s % 20 - 10) * 8, z = cz + (Math.floor(s / 20) - 10) * 8; for (let k = 0; k < 4 && !found; k++) { const yaw = k * Math.PI / 2, wx = x - Math.sin(yaw) * 2, wz = z - Math.cos(yaw) * 2;
    if (segmentClear(boxes, x, EYE, z, x, 1, z) && !segmentClear(boxes, x, EYE, z, wx, EYE, wz) && !segmentClear(boxes, x, 1, z, wx, 1, wz) && segmentClear(boxes, x, EYE, z, x - Math.sin(yaw) * .5, EYE, z - Math.cos(yaw) * .5)) found = { x, z, yaw }; } }
  if (!found) ok('a wall on the yard to drop against', false); else {
    const P = [{ name: 'Ann', pose: { x: found.x, y: EYE, z: found.z, yaw: found.yaw } }]; arenaApply(g, { type: 'loadout', primary: 'ak' }, 'Ann', P, t);
    arenaApply(g, { type: 'drop', slot: 'primary', dx: -Math.sin(found.yaw), dy: 0, dz: -Math.cos(found.yaw), vx: -Math.sin(found.yaw) * 250 * HU, vy: 301.993 * HU, vz: -Math.cos(found.yaw) * 250 * HU }, 'Ann', P, t);
    const it = g.combat.ground.find(x => x.item === 'ak'); ok('a jump-throw into a wall point-blank: it stays on your side', segmentClear(boxes, found.x, 1, found.z, it.x, it.y + .5, it.z), JSON.stringify({ x: +(it.x - found.x).toFixed(2), z: +(it.z - found.z).toFixed(2) })); } }
console.log(`${fail ? 'FAIL' : 'PASS'}: CS2 drop physics · ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
