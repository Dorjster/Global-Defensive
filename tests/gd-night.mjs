// Night Defuse (GD 1.9.6 — gd-night.js): the mode flag in the match state (started from the menu's kind 'night', kept by a
// rematch, never on Deathmatch or plain Defuse), the controls' keys.
import assert from 'node:assert/strict';
import { createGdWorld } from '../dist/gd-world.js';
import { startArena, rematch, arenaApply, arenaTick, botRoster } from '../dist/arena-logic.js';
import { DEFUSE } from '../dist/arena-defuse.js';
import { applyHit, isDown } from '../dist/combat-logic.js';
import { weaponById } from '../dist/weapons-data.js';
import { ARENA_MAPS } from '../dist/arena-maps.js';
import { ARENA } from '../dist/facility-layout.js';
import { moonOf, moonScale, MOON_DEF, isNight, NV_PRICE, SFL_PRICE, hasStrong, botSeesAtNight, NIGHT_SIGHT, lampMask, lampAt, pickSpots, FLASH } from '../dist/gd-night.js';
import { createSpotter, nightShows } from '../dist/gd-radar-spot.js';
const HU = 2.54 / 16.5;
import { NIGHT_LAMPS } from '../dist/gd-night-lamps.js';
import { legacyKey } from '../dist/input.js';
let n = 0; const ok = (name, c, d = '') => { n++; assert(c, name + (d ? ' · ' + d : '')); };

// ── The mode: the menu's 'night' → Defuse's rules with arena.night; every other kind without it ──
{ const W = createGdWorld(); const msg = W.apply({ type: 'engineering', action: { type: 'mode', mode: 'arena', kind: 'night', map: 'dust2', bots: 2 } }, 'h', [], { isHost: true });
  const g = W.operations.game; ok('night: a Defuse match', g.arena.kind === 'defuse' && !!g.combat.d, g.arena.kind); ok('night: flagged', g.arena.night === true && isNight(g)); ok('night: the reply says so', /night defuse/.test(msg), msg);
  ok('night: in the snapshot every page takes', W.snapshot().operations.arena.night === true);
  W.apply({ type: 'engineering', action: { type: 'mode', mode: 'arena', kind: 'defuse', map: 'dust2' } }, 'h', [], { isHost: true }); ok('plain Defuse: no night', !W.operations.game.arena.night && !isNight(W.operations.game));
  W.apply({ type: 'engineering', action: { type: 'mode', mode: 'arena', kind: 'dm', map: 'yard' } }, 'h', [], { isHost: true }); ok('Deathmatch: no night', !W.operations.game.arena.night);
  assert.throws(() => W.apply({ type: 'engineering', action: { type: 'mode', mode: 'arena', kind: 'night', map: 'yard' } }, 'h', [], { isHost: true }), /not a Defuse map/); n++; }
{ const g = {}; startArena(g, { map: 'yard', kind: 'dm', night: true }); ok('a Deathmatch map never takes night', !g.arena.night);
  const d = {}; startArena(d, { map: 'mirage', kind: 'defuse', night: true, bots: 1 }); rematch(d, [], Date.now() + 1000); ok('a rematch keeps night', d.arena.night === true && isNight(d)); }
// ── Keys: L the flashlight, V the goggles (both free by default) ──
ok('L: flashlight', legacyKey('arena', 'KeyL') === 'flashlight'); ok('V: night vision', legacyKey('arena', 'KeyV') === 'nightvision');
// ── The goggles: $3,500, Night only, one pair, kept across rounds while alive, lost on death, refundable in buy time ──
{ let seed = 7; Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const M = ARENA_MAPS.dust2, at = ([x, z]) => ({ x: ARENA.cx + x, y: 9.7 + (M.nav ? M.nav.floorAt(x, z) || 0 : 0), z: ARENA.cz + z, yaw: 0 });
  let t = 7e9; const g = { levels: {} }; startArena(g, { map: 'dust2', kind: 'defuse', night: true, bots: 0 }, t); const d = g.combat.d;
  const P = [{ name: 'Ann', pose: at(M.t[0]) }, { name: 'Cy', pose: at(M.ct[0]) }], tick = ms => { for (let i = 0; i < ms / 50; i++) { t += 50; arenaTick(g, P, .05, t); } };
  tick(50); P[0].pose = at(M.t[0]); P[1].pose = at(M.ct[0]); d.money.ann = d.money.cy = 5000;
  ok('NV: bought', /night vision/i.test(arenaApply(g, { type: 'buy-nv' }, 'Cy', P, t)) && d.nv.cy === true && d.money.cy === 5000 - NV_PRICE, d.money.cy);
  assert.throws(() => arenaApply(g, { type: 'buy-nv' }, 'Cy', P, t), /have night vision/); n++;
  ok('NV: refunded', /Refunded Night vision/.test(arenaApply(g, { type: 'refund', item: 'nvg' }, 'Cy', P, t)) && !d.nv.cy && d.money.cy === 5000);
  arenaApply(g, { type: 'buy-nv' }, 'Cy', P, t); arenaApply(g, { type: 'buy-nv' }, 'Ann', P, t); ok('NV: both bought', d.nv.ann && d.nv.cy);
  ok('Tactical Flashlight: bought', /Tactical Flashlight/.test(arenaApply(g, { type: 'buy-sfl' }, 'Cy', P, t)) && hasStrong(g, 'Cy') && d.money.cy === 5000 - NV_PRICE - SFL_PRICE, d.money.cy);
  assert.throws(() => arenaApply(g, { type: 'buy-sfl' }, 'Cy', P, t), /have a Tactical/); n++;
  ok('Tactical Flashlight: refunded', /Refunded Tactical Flashlight/.test(arenaApply(g, { type: 'refund', item: 'sfl' }, 'Cy', P, t)) && !hasStrong(g, 'Cy') && d.money.cy === 5000 - NV_PRICE);
  arenaApply(g, { type: 'buy-sfl' }, 'Cy', P, t); arenaApply(g, { type: 'buy-sfl' }, 'Ann', P, t);
  tick(DEFUSE.freezeMs); for (let i = 0; i < 12 && !isDown(g, 'Cy', t); i++) { applyHit(g, 'Ann', 'Cy', weaponById('deagle'), 'head', 20, 1, t); t += 300; tick(50); }
  ok('NV: lost on death', isDown(g, 'Cy', t) && !d.nv.cy); ok('Tactical Flashlight: lost on death, the killer keeps it', !hasStrong(g, 'Cy') && hasStrong(g, 'Ann')); ok('NV: the killer keeps them', d.nv.ann === true);
  for (let i = 0; i < 400 && d.n < 2; i++) tick(250); ok('NV: kept across rounds while alive', d.n === 2 && d.nv.ann === true && !d.nv.cy, d.n);
  const day = { levels: {} }; startArena(day, { map: 'dust2', kind: 'defuse', bots: 0 }, t); const DP = [{ name: 'Ann', pose: at(M.t[0]) }]; arenaTick(day, DP, .05, t + 50); DP[0].pose = at(M.t[0]);
  assert.throws(() => arenaApply(day, { type: 'buy-nv' }, 'Ann', DP, t + 50), /Night Defuse only/); n++;
  assert.throws(() => arenaApply(day, { type: 'buy-sfl' }, 'Ann', DP, t + 50), /Night Defuse only/); n++; }
// ── Bots carry their flashlights on at night (the pose bit every client draws), never by day ──
{ const g = {}; startArena(g, { map: 'dust2', kind: 'defuse', night: true, bots: 2 }); const r = botRoster(g); ok('bots: flashlight bit at night', r.length > 0 && r.every(b => b.pose?.fl === 1), JSON.stringify(r[0]?.pose));
  const h = {}; startArena(h, { map: 'dust2', kind: 'defuse', bots: 2 }); ok('bots: none by day', botRoster(h).every(b => b.pose?.fl === undefined)); }
// ── Bot sight at night: close always; far only when lit (lamp/firing) or inside a beam ──
ok('sight: close', botSeesAtNight(NIGHT_SIGHT.darkHU * HU * .9, false)); ok('sight: far in the dark: no', !botSeesAtNight(NIGHT_SIGHT.darkHU * HU * 1.5, false));
ok('sight: far but lit', botSeesAtNight(NIGHT_SIGHT.darkHU * HU * 3, true)); ok('sight: in my beam', botSeesAtNight(NIGHT_SIGHT.beamHU * HU * .9, false, 1));
ok('sight: beam pointed away', !botSeesAtNight(NIGHT_SIGHT.beamHU * HU * .9, false, 0));
// ── Lamp mask: a lamp lights its own floor, not the floor far below; dark away from it ──
{ const M = lampMask(new Float32Array([0, 5, 0, 1, .8, .6, 10, 1]), { x0: -50, z0: -50, w: 100, d: 100 }, 64);
  ok('lamps off (owner 1.9.6: no light without a source): nothing lit under a lamp', lampAt(M, 0, 3, 0) === 0, lampAt(M, 0, 3, 0));
  ok('mask: every map has lamps', ['ancient', 'anubis', 'cache', 'dust2', 'inferno', 'mirage', 'nuke', 'overpass'].every(k => NIGHT_LAMPS[k]?.length / 8 >= 8)); }
// ── The host's Moonlight (M → HOST): Night only, host only, 0 … 100 %, default MOON_DEF ──
{ const g = { levels: {} }; startArena(g, { map: 'dust2', kind: 'defuse', night: true, bots: 0 }, 7e9); ok('moon: default', moonOf(g) === MOON_DEF && moonScale(MOON_DEF) === 1 && moonScale(0) === 0);
  ok('moon: host sets it', /Moonlight: 60/.test(arenaApply(g, { type: 'settings', moon: 60 }, 'Ann', [], 7e9)) && moonOf(g) === 60);
  arenaApply(g, { type: 'settings', moon: 500 }, 'Ann', [], 7e9); ok('moon: kept to 100', moonOf(g) === 100);
  assert.throws(() => arenaApply(g, { type: 'settings', moon: 10 }, 'Bo', [], 7e9, { isHost: false }), /Only the host/); n++;
  const h = { levels: {} }; startArena(h, { map: 'dust2', kind: 'defuse', bots: 0 }, 7e9); assert.throws(() => arenaApply(h, { type: 'settings', moon: 10 }, 'Ann', [], 7e9), /Night Defuse/); n++; }
// ── Spot slots (your own takes slot 0 in gd-night-view.js): the others nearest in view fill the rest, never more ──
{ const c = [...Array.from({ length: 9 }, (_, i) => ({ x: 0, y: 0, z: -(9 - i) * 3, dx: 1, dy: 0, dz: 0 }))];
  const p = pickSpots(c, { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: -1 }); ok('spots: capped', p.length === FLASH.slots, p.length); ok('spots: nearest first', c[p[0]].z === -3, p); ok('spots: room left after your own', pickSpots(c, { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: -1 }, FLASH.slots - 1).length === FLASH.slots - 1); }
// ── The radar at night (1.9.7, the owner: "on radar without flashlight or night vision no enemy red should appear") ──
{ const sp = createSpotter(() => true), pl = (name, x, z, yaw = 0, extra = {}) => ({ name, pose: { x, y: 9.7, z, yaw, crouched: false, shot: { n: 0, pitch: 0 }, weapon: 'ak', ...extra } });
  const game = night => ({ mode: 'arena', arena: { kind: 'defuse', night }, combat: { d: { teams: { ann: 't', cid: 'ct' }, round: { id: 1 }, nv: {}, sfl: {} }, down: {} } });
  let t = 1e6; const sees = (G, L) => sp.tick(G, L, t += 1000).get('cid');   // (Ann at 0,0 looks toward −z; Cid 60 units ahead)
  ok('radar by day: an enemy in sight is spotted (as before)', sees(game(false), [pl('Ann', 0, 0), pl('Cid', 0, -60)]) === 1);
  ok('radar at night: flashlight off, no goggles → not spotted', sees(game(true), [pl('Ann', 0, 0), pl('Cid', 0, -60)]) === 0);
  ok('radar at night: in the flashlight\'s beam → spotted', sees(game(true), [pl('Ann', 0, 0, 0, { fl: 1 }), pl('Cid', 0, -60)]) === 1);
  ok('radar at night: flashlight on but the enemy beside the beam → not spotted', sees(game(true), [pl('Ann', 0, 0, 0, { fl: 1 }), pl('Cid', 60, -10)]) === 0);
  ok('radar at night: flashlight on but the enemy past its range → not spotted', sees(game(true), [pl('Ann', 0, 0, 0, { fl: 1 }), pl('Cid', 0, -(FLASH.range + 5))]) === 0);
  { const G = game(true); G.combat.d.sfl.ann = true; ok('radar at night: the Tactical Flashlight reaches further', sees(G, [pl('Ann', 0, 0, 0, { fl: 1 }), pl('Cid', 0, -(FLASH.range + 5))]) === 1); }
  { const G = game(true); ok('radar at night: goggles claimed but not owned → not spotted', sees(G, [pl('Ann', 0, 0, 0, { nv: 1 }), pl('Cid', 60, -10)]) === 0); G.combat.d.nv.ann = true; ok('radar at night: goggles on (owned) → spotted, whatever way the light points', sees(G, [pl('Ann', 0, 0, 0, { nv: 1 }), pl('Cid', 60, -10)]) === 1); ok('radar at night: goggles owned but off → not spotted', sees(G, [pl('Ann', 0, 0), pl('Cid', 60, -10)]) === 0); }
  ok('nightShows: the beam follows the pitch (looking at the sky: a foe ahead on the ground is out of it)', nightShows({ x: 0, y: 9.7, z: 0, yaw: 0, pitch: 0, fl: true }, 0, 5, -60) && !nightShows({ x: 0, y: 9.7, z: 0, yaw: 0, pitch: 1.2, fl: true }, 0, 5, -60)); }
console.log(`PASS: gd-night · ${n} checks (mode flag, rematch, keys, goggles, bots, night sight, lamp mask, spot slots, radar at night)`);
