// Combat (Global Defensive), host-side and deterministic: moved from Infra Simulator's tests/casino-logic.mjs (L131-153,
// v53) when Global Defensive became its own game — the same checks, the same numbers. Plus: guns only in a match.
import assert from 'node:assert/strict';
import { combatApply, combatTick, hpOf, isDown, combatOn } from '../dist/combat-logic.js';
import { startArena, arenaApply } from '../dist/arena-logic.js';
import { WEAPONS, MAX_HP, RESPAWN_MS, damageFor, weaponById } from '../dist/weapons-data.js';
void WEAPONS; void RESPAWN_MS; void isDown;
// No match running (the menu: gd-world's mode 'free'): no gun fires.
{ const g0 = { version: 1, mode: 'free' }; assert(!combatOn(g0), 'no combat outside a match');
  assert.throws(() => combatApply(g0, { type: 'hit', target: 'p2', weapon: 'ak' }, 'Sam', [{ id: 'p1', name: 'Sam', pose: { x: 0, y: 9.7, z: 50 } }, { id: 'p2', name: 'Bo', pose: { x: 0, y: 9.7, z: 60 } }], 'p1', 1000), /only in Global Defensive/); }
// Combat (Global Defensive): host-checked hits, HP, head shots, range, fire rate, knock-out and respawn.
{ const g4 = { version: 1, mode: 'free' }; startArena(g4, { map: 'yard', bots: 0 }, 1000); arenaApply(g4, { type: 'loadout', primary: 'ak' }, 'Sam');
  const players = [{ id: 'p1', name: 'Sam', pose: { x: 0, y: 9.7, z: 50 } }, { id: 'p2', name: 'Darja', pose: { x: 0, y: 9.7, z: 80 } }, { id: 'p3', name: 'Far', pose: { x: 0, y: 9.7, z: 1000 } }];
  assert.throws(() => combatApply(g4, { type: 'hit', target: 'p2', weapon: 'sniper' }, 'Sam', players, 'p1', 1000), /own/);
  let r = combatApply(g4, { type: 'hit', target: 'p2', weapon: 'ak' }, 'Sam', players, 'p1', 1000); const AK = weaponById('ak'), d30 = damageFor(AK, 'chest', 30); assert.equal(r.hp, MAX_HP - d30); assert(d30 >= 35 && d30 <= 36, 'AK chest ≈ 36');
  assert.throws(() => combatApply(g4, { type: 'hit', target: 'p2', weapon: 'ak' }, 'Sam', players, 'p1', 1010), /Too fast/);
  assert.throws(() => combatApply(g4, { type: 'hit', target: 'p3', weapon: 'ak' }, 'Sam', players, 'p1', 2000), /range/);
  assert.throws(() => combatApply(g4, { type: 'hit', target: 'p1', weapon: 'ak' }, 'Sam', players, 'p1', 2000), /target/);
  r = combatApply(g4, { type: 'hit', target: 'p2', weapon: 'ak', head: true }, 'Sam', players, 'p1', 4000); assert(r.down, 'a confirmed head shot from any gun kills'); assert.equal(r.dmg, MAX_HP - d30, 'the HP that was left');
  assert.throws(() => combatApply(g4, { type: 'hit', target: 'p1', weapon: 'pistol' }, 'Darja', players, 'p2', 4500), /knocked out/);
  assert.equal(g4.combat.kills.sam, 1); assert.equal(g4.combat.feed[0].target, 'Darja');
  assert(combatTick(g4, 4000 + g4.arena.respawnMs)); assert.equal(hpOf(g4, 'Darja'), MAX_HP); assert.equal(g4.combat.respawns.darja, 1);
  r = combatApply(g4, { type: 'hit', target: 'p1', weapon: 'pistol' }, 'Darja', players, 'p2', 20000); assert.equal(r.hp, MAX_HP - damageFor(weaponById('pistol'), 'chest', 30), "Darja's pistol works");
  arenaApply(g4, { type: 'loadout', primary: 'shotgun' }, 'Sam');
  r = combatApply(g4, { type: 'hit', target: 'p2', weapon: 'shotgun', pellets: 2 }, 'Sam', [{ ...players[0], pose: { x: 0, y: 9.7, z: 70 } }, players[1]], 'p1', 30000); assert.equal(r.hp, MAX_HP - damageFor(weaponById('shotgun'), 'chest', 10) * 2, 'two pellets'); }
// CS2 damage model: falloff with range differs by gun; hit groups; the host uses the real distance.
{ const ak = weaponById('ak'), dg = weaponById('deagle'), nv = weaponById('shotgun');
  assert(damageFor(ak, 'chest', 300) / damageFor(ak, 'chest', 5) > .9, 'rifles keep their damage at range');
  assert(damageFor(dg, 'chest', 300) / damageFor(dg, 'chest', 5) < .6, 'pistols lose damage at range');
  assert(damageFor(nv, 'chest', 60, 9) < damageFor(nv, 'chest', 5, 9), 'shotgun falls off');
  assert.equal(damageFor(ak, 'legs', 5), Math.round(36 * .75 * Math.pow(.98, 5 * 6.5 / 500)));
  const gz = { version: 1, mode: 'free' }; startArena(gz, { map: 'yard', bots: 0 }, 1); arenaApply(gz, { type: 'loadout', primary: 'ak' }, 'Sam'); const pl = [{ id: 'a', name: 'Sam', pose: { x: 0, y: 9.7, z: 0 } }, { id: 'b', name: 'Bo', pose: { x: 0, y: 9.7, z: 300 } }];
  const far = combatApply(gz, { type: 'hit', target: 'b', weapon: 'ak', zone: 'chest' }, 'Sam', pl, 'a', 1000); assert.equal(far.dmg, damageFor(ak, 'chest', 300), 'host computes from real distance'); }
console.log('PASS: gd-combat · host-checked hits, HP, head shots, range, fire rate, knock-out and respawn; CS2 damage falloff by gun and hit group from the real distance; no guns outside a match');
