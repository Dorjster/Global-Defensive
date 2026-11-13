// b11 KIT — the defuse kit drops when its owner dies (CS2): a dead CT's kit falls from the body as a world item
// (CCSPlayer::DropWeapons: item_defuser at the body's middle, pushed 200 HU/s along its facing ±50 sideways); a living
// CT without one takes it by walking over it (item_defuser's touch) or with E; a Terrorist never; it can't be dropped
// with G; it lies until the round ends (not the 60 s a gun lies) and is gone at the next round; the kit picked up
// defuses in 5 s. Bots: a bot CT's kit drops, a bot CT walks one up, CT bots buy kits (seeded), T bots never.
// Shots and blasts knock it (gd-drop-knock: a ground item like any other). Built-in maps: runs everywhere.
//   node tests/gd-kit-drop.mjs
import { startArena, arenaApply, arenaTick, slotOf, GROUND_MS } from '../dist/arena-logic.js';
import { DEFUSE, teamOf } from '../dist/arena-defuse.js';
import { isDown, applyHit } from '../dist/combat-logic.js';
import { ARENA_MAPS } from '../dist/arena-maps.js';
import { ARENA } from '../dist/facility-layout.js';
import { weaponById } from '../dist/weapons-data.js';
import { pickupVerb, walkSlotFree } from '../dist/gd-pickup-aim.js';
import { knockBlast, knockFly, blastJ, itemShape, NADE_HIT_R } from '../dist/gd-drop-knock.js';
let seed = 23; Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
let pass = 0, fail = 0; const ok = (name, c, info = '') => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + name + (info !== '' ? ' · ' + info : '')); };
const tryA = (...a) => { try { return arenaApply(...a); } catch (e) { return 'ERR ' + e.message; } };
const M = ARENA_MAPS.dust2, at = ([x, z], yaw = 0) => ({ x: ARENA.cx + x, y: 9.7 + (M.nav ? M.nav.floorAt(x, z) || 0 : 0), z: ARENA.cz + z, yaw });
const kits = g => (g.combat.ground || []).filter(x => x.item === 'kit');

ok('the kit has a slot of its own (not a gun, not the bomb)', slotOf('kit') === 'kit');
ok('the E prompt: a CT without a kit picks it up; with one, or a T, only looks', pickupVerb({ item: 'kit' }, 'kit', {}, 'ct', null, false) === 'pickup' && pickupVerb({ item: 'kit' }, 'kit', {}, 'ct', null, true) === 'lookat' && pickupVerb({ item: 'kit' }, 'kit', {}, 't', null, false) === 'lookat');
ok('the page never sends a walk-over for it (the host takes it by touch)', !walkSlotFree('kit', {}));

// ── A CT buys a kit, dies, it drops; a T can't take it; another CT walks it up; it defuses in 5 s ──
{ let t = 8e9; const g = { levels: {} }; startArena(g, { map: 'dust2', kind: 'defuse', bots: 0 }, t); const d = g.combat.d;
  const P = [{ name: 'Ann', pose: at(M.t[0]) }, { name: 'Cy', pose: at(M.ct[0]) }, { name: 'Dee', pose: at(M.t[1]) }, { name: 'Bo', pose: at(M.ct[1]) }];
  const tick = ms => { for (let i = 0; i < ms / 50; i++) { t += 50; arenaTick(g, P, .05, t); } };
  tick(50); ok('sides: Ann/Dee T, Cy/Bo CT', teamOf(g, 'Ann') === 't' && teamOf(g, 'Cy') === 'ct' && teamOf(g, 'Dee') === 't' && teamOf(g, 'Bo') === 'ct');
  P[0].pose = at(M.t[0]); P[1].pose = at(M.ct[0], 1.1); P[2].pose = at(M.t[1]); P[3].pose = at(M.ct[1]);
  const r1 = tryA(g, { type: 'buy-kit' }, 'Cy', P, t); tryA(g, { type: 'loadout', secondary: 'deagle' }, 'Ann', P, t);
  ok('Cy buys a kit', /kit/i.test(r1) && d.kits.cy === true, r1);
  ok('G never drops it (CS2 has no drop for the kit)', /can.t drop the defuse kit/i.test(tryA(g, { type: 'drop', slot: 'kit' }, 'Cy', P, t)) && d.kits.cy === true);
  tick(DEFUSE.freezeMs + 100); ok('live', d.round.phase === 'live');
  const body = { ...P[1].pose }; for (let i = 0; i < 6 && !isDown(g, 'Cy', t); i++) { applyHit(g, 'Ann', 'Cy', weaponById('deagle'), 'chest', 20, 1, t); t += 300; }
  P[1].pose = body; tick(100); const k = kits(g)[0];
  ok('Cy dies: his kit leaves him and lies on the ground (one)', isDown(g, 'Cy', t) && !d.kits.cy && kits(g).length === 1, JSON.stringify(k && { x: +(k.x - body.x).toFixed(2), z: +(k.z - body.z).toFixed(2) }));
  ok('…tossed from the body (a flight every client replays), not left in the air', !!k?.fly && k.fly.ms > 0 && k.fly.y - k.y > 4.5 && k.fly.y - k.y < 7 && k.y <= body.y, 'from ' + k.fly.y + ' to ' + k.y + ' in ' + k.fly.ms + ' ms');   // (CS2: from the body's middle, 36 HU = 5.5 units over its feet)
  { const fx = -Math.sin(body.yaw), fz = -Math.cos(body.yaw), sp = Math.hypot(k.fly.vx, k.fly.vz) / (2.54 / 16.5), dot = (k.fly.vx * fx + k.fly.vz * fz) / Math.hypot(k.fly.vx, k.fly.vz);
    ok('…pushed along the body\'s facing at CS2\'s 200 HU/s (±50 to a side)', dot > .96 && sp >= 199 && sp <= Math.hypot(200, 50) + .01, 'speed ' + sp.toFixed(1) + ' HU/s, cos ' + dot.toFixed(3));
    ok('…lands near the body (≤ 2.5 m)', Math.hypot(k.x - body.x, k.z - body.z) < 16, Math.hypot(k.x - body.x, k.z - body.z).toFixed(2) + ' units'); }
  // a Terrorist stands on it: never taken; E refused
  P[2].pose = { ...P[2].pose, x: k.x, z: k.z, y: k.y + 9.7 }; tick((k.fly?.ms || 0) + 200);
  ok('a T walking over it leaves it', kits(g).length === 1 && !d.kits.dee);
  ok('…and E is refused: "Only CTs use a defuse kit"', /Only CTs/.test(tryA(g, { type: 'pickup', id: k.id, swap: true }, 'Dee', P, t)) && kits(g).length === 1);
  P[2].pose = at(M.t[1]);
  // it outlives a gun's 60 s on the floor (CS2: it lies until the round ends)
  tick(GROUND_MS + 1000); ok('still there after ' + (GROUND_MS / 1000 + 1) + ' s (guns are gone by then)', kits(g).length === 1 && d.round.phase === 'live', d.round.phase);
  // Bo walks over it: his
  P[3].pose = { ...P[3].pose, x: k.x + .5, z: k.z, y: k.y + 9.7 }; tick(100);
  ok('a CT without a kit walking over it takes it (CS2: by touch)', d.kits.bo === true && kits(g).length === 0 && g.combat.picked?.bo?.item === 'kit');
  // a second kit lying there: E refused for someone who has one
  g.combat.ground.push({ id: 'gk', item: 'kit', x: P[3].pose.x + 3, z: P[3].pose.z, y: k.y, yaw: 0, at: t - 5000, by: 'X' });
  ok('a CT who has one: E refused, it stays', /already have/.test(tryA(g, { type: 'pickup', id: 'gk', swap: true }, 'Bo', P, t)) && kits(g).length === 1);
  tick(200); ok('…and walking over it does not take it either', kits(g).length === 1);
  g.combat.ground = g.combat.ground.filter(x => x.id !== 'gk');
  // plant at A, Bo defuses with the kit he picked up: 5 s
  P[0].pose = at(M.siteGoals?.A || M.sites.A.slice(0, 2)); tryA(g, { type: 'plant', hold: true }, 'Ann', P, t); tick(3400);
  ok('planted', d.round.phase === 'planted', d.round.phase);
  P[3].pose = { ...P[0].pose, x: P[0].pose.x + 2 }; const dr = tryA(g, { type: 'defuse', hold: true }, 'Bo', P, t);
  ok('Bo defuses "with kit" — 5 s, not 10', /with kit/.test(dr) && d.round.defuse?.ms === DEFUSE.kitMs && DEFUSE.kitMs === 5000 && DEFUSE.defuseMs === 10000, dr);
  tick(4600); const early = d.round.phase; tick(700);
  ok('…done in 5 s', early === 'planted' && d.round.phase === 'over' && d.round.reason === 'defuse', early + ' → ' + d.round.phase);
  // a kit dropped in this round is gone at the next one
  g.combat.ground.push({ id: 'gk2', item: 'kit', x: P[3].pose.x, z: P[3].pose.z, y: 0, yaw: 0, at: t, by: 'X' });
  tick(DEFUSE.overMs + 200); ok('the next round clears the ground: no kit lies there', d.round.phase === 'freeze' && kits(g).length === 0 && d.n === 2);
  ok('Bo, alive, keeps his kit into the next round (CS2)', d.kits.bo === true);
}

// ── Bots: CT bots buy kits (seeded), T bots never; a bot CT's kit drops; another bot CT walks it up ──
{ let t = 9e9; const g = { levels: {} }; startArena(g, { map: 'dust2', kind: 'defuse', bots: 10 }, t); const d = g.combat.d;
  const P = []; const tick = ms => { for (let i = 0; i < ms / 50; i++) { t += 50; arenaTick(g, P, .05, t); } };
  tick(50); const bots = g.arena.bots, key = b => b.name.trim().toLowerCase().slice(0, 40), ct = bots.filter(b => d.teams[key(b)] === 'ct'), T = bots.filter(b => d.teams[key(b)] === 't');
  const kitted = ct.filter(b => d.kits[key(b)]);
  ok('round 1: some CT bots buy a kit with their $800, no T bot has one', kitted.length >= 1 && kitted.length < ct.length && !T.some(b => d.kits[key(b)]), kitted.length + ' of ' + ct.length);
  ok('…and paid $400 for it', kitted.every(b => d.money[key(b)] === 400), kitted.map(b => d.money[key(b)]).join(','));
  tick(DEFUSE.freezeMs + 100);
  const a = kitted[0], b2 = ct.find(b => !d.kits[key(b)]);
  for (let i = 0; i < 8 && !isDown(g, a.name, t); i++) { applyHit(g, T[0].name, a.name, weaponById('ak'), 'head', 20, 1, t); }
  const ax = a.x, az = a.z; tick(50); const k = kits(g)[0];
  ok('a bot CT with a kit dies: the kit drops by its body', isDown(g, a.name, t) && !d.kits[key(a)] && !!k && Math.hypot(k.x - ax, k.z - az) < 16);
  // the other CT bot walks over it (put on it; Ts sent far away so it is not fighting)
  for (const x of T) { x.x = ARENA.cx + 9999; x.z = ARENA.cz + 9999; }
  tick((k.fly?.ms || 0) + 100); b2.x = k.x; b2.z = k.z; b2.y = k.y; b2.path = null; tick(100);
  ok('a bot CT without a kit walking over it takes it', d.kits[key(b2)] === true && kits(g).length === 0, 'kits on the ground: ' + kits(g).length);
}

// ── Shots and blasts knock it like any dropped item ──
{ const it = { id: 'g9', item: 'kit', x: 10, y: 0, z: 0, yaw: 0, at: 0 }, sh = itemShape('kit');
  const f = knockFly(it, knockBlast(it, 0, 0, 0, .5, blastJ(99), 'n1'), 1e9);
  ok('a blast next to it tosses it away (a ball, as a grenade lies)', sh[2] === NADE_HIT_R && !!f && f.vx > 0, f && f.vx.toFixed(1)); }

console.log((fail ? 'FAIL' : 'PASS') + ': gd-kit-drop · ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
