// Global Defensive · b13 plantdefuse: CS2's rules for the planter and the defuser (dist/gd-bomb-rules.js and where they
// are used). The planter is forced into a crouch for the whole plant (CS:GO / CS2) — the view lowers, others see CS2's
// planting_crouch clip, and the host still puts the bomb on the floor; the defuser's hands are tied: no shot, scope,
// throw, reload or switch, the host refuses a defuser's throws and hits, a defusing bot holds fire, and the weapon fires
// again 150 ms after the defuse ends (CS2 1.41.1.3). Run: node tests/gd-plant-defuse.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as R from '../dist/gd-bomb-rules.js';
import { startArena, arenaApply, arenaTick } from '../dist/arena-logic.js';
import { DEFUSE, teamOf } from '../dist/arena-defuse.js';
import { combatApply, poseFeet, arenaArsenalOf } from '../dist/combat-logic.js';
import { ARENA_MAPS } from '../dist/arena-maps.js';
import { ARENA } from '../dist/facility-layout.js';
import { EYE, weaponById, isFirearm } from '../dist/weapons-data.js';

let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const near = (a, b, e, m) => { assert(Math.abs(a - b) <= e, `${m}: ${a} vs ${b}`); n++; };
const DUCK = 46.045 * 2.54 / 16.5;

// 1. The pure rules.
near(R.DEFUSE_FIRE_DELAY_MS, 150, 0, 'CS2 fires 150 ms after a defuse ends');
near(R.feetOfPose({ y: 20, crouched: true }), poseFeet({ y: 20, crouched: true }), 1e-9, 'feet = combat-logic poseFeet (crouched)');
near(R.feetOfPose({ y: 20 }), poseFeet({ y: 20 }), 1e-9, 'feet = poseFeet (standing)');
near(R.feetOfPose({ y: 20, fy: 3 }), 3, 0, 'the movement feet win');
const rd = { plant: { by: 'ann', start: 1000 }, defuse: { by: 'cy', start: 5000 } };
ok(R.plantDuck(rd, 'Ann', false) && R.plantDuck(null, 'Ann', true) && !R.plantDuck(rd, 'Cy', false), 'forced duck: the host plant yours, or the button held on a site');
ok(R.handsTied(rd, 'Cy', false) && R.handsTied({ phase: 'planted' }, 'Cy', true) && !R.handsTied(rd, 'Ann', false), 'hands tied: E held at the bomb, or the host defuse yours');
ok(!R.handsTied({ phase: 'live' }, 'Cy', true) && !R.handsTied({ phase: 'over' }, 'Cy', true) && !R.handsTied(null, 'Cy', true), 'an E held with no bomb down (through a death, a round end, the next round) ties nothing');
ok(R.agentCrouch(rd, 'Ann', false) && !R.agentCrouch(rd, 'Cy', false) && R.agentCrouch(rd, 'Cy', true), 'third person: a planter always crouched, a defuser by his own crouch');
ok(R.agentAct(rd, 'Ann') === 'plant' && R.agentAct(rd, 'Cy') === 'defuse' && R.agentAct(rd, 'Bo') === null, 'acts');
ok(R.bombActRefusal(rd, 'Cy', 5000 + R.DEFUSE_ACT_GRACE_MS - 1) === null, 'a shot right at the press may still be on its way');
ok(/defusing/.test(R.bombActRefusal(rd, 'Cy', 6000, 'throw')) && /defusing/.test(R.bombActRefusal(rd, 'Cy', 6000)), 'refused while defusing');
ok(R.bombActRefusal(rd, 'Ann', 6000) === null, 'not the planter / others');

// 2. The host: a crouched planter's bomb still lies on the floor; a defuser's throws and hits are refused.
let seed = 7; Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const M = ARENA_MAPS.dust2, floor = (x, z) => M.nav ? M.nav.floorAt(x, z) || 0 : 0;
const at = ([x, z], crouched = false) => { const f = floor(x, z); return { x: ARENA.cx + x, y: (crouched ? DUCK : EYE) + f, z: ARENA.cz + z, yaw: 0, crouched, fy: f }; };
let t = 7e9; const g = { levels: {} }; startArena(g, { map: 'dust2', kind: 'defuse', bots: 0, freeze: 0 }, t); const d = g.combat.d;
const P = [{ name: 'Ann', id: 'pa', pose: at(M.t[0]) }, { name: 'Cy', id: 'pc', pose: at(M.ct[0]) }];
const pistolOf = nm => arenaArsenalOf(g, nm).find(id => isFirearm(weaponById(id)));
const tick = ms => { for (let i = 0; i < ms / 50; i++) { t += 50; arenaTick(g, P, .05, t); } };
tick(50); ok(teamOf(g, 'Ann') === 't' && teamOf(g, 'Cy') === 'ct', 'sides');
P[0].pose = at(M.t[0]); P[1].pose = at(M.ct[0]);
arenaApply(g, { type: 'buy-nade', kind: 'flash' }, 'Cy', P, t);
tick(DEFUSE.freezeMs + 100); ok(d.round.phase === 'live', 'live');
const sA = M.siteGoals?.A || M.sites.A.slice(0, 2), fA = floor(sA[0], sA[1]);
P[0].pose = at(sA, true);   // crouched (the forced duck), eye 46 HU over the floor
const cp = P[0].pose; ok(/Planting/.test(arenaApply(g, { type: 'plant', hold: true, x: cp.x, y: cp.y, z: cp.z, fy: cp.fy }, 'Ann', P, t)), 'a crouched planter plants');
near(d.round.plant.y, fA, .01, 'the bomb on the floor under a crouched planter (with fy)');
{ arenaApply(g, { type: 'plant', hold: false }, 'Ann', P, t); arenaApply(g, { type: 'plant', hold: true, x: cp.x, y: cp.y, z: cp.z, cr: true }, 'Ann', [{ ...P[0], pose: { ...cp, fy: undefined } }, P[1]], t);
  near(d.round.plant.y, fA, .01, 'and from the crouch flag alone (the eye 46 HU up, not 64)'); }
tick(DEFUSE.plantMs + 100); ok(d.round.phase === 'planted', 'planted'); near(d.round.planted.y, fA, .01, 'the planted bomb lies on the floor');
const b = d.round.planted; P[1].pose = { ...at([b.x - ARENA.cx + 1.5, b.z - ARENA.cz]), crouched: false };
const q = P[1].pose; ok(/Defusing/.test(arenaApply(g, { type: 'defuse', hold: true, x: q.x, y: q.y, z: q.z, fy: q.fy }, 'Cy', P, t)), 'defusing');
tick(200);
assert.throws(() => arenaApply(g, { type: 'throw', kind: 'flash', x: q.x, y: q.y, z: q.z, dx: 1, dy: 0, dz: 0 }, 'Cy', P, t), /defusing/); n++;
ok(g.arena.loadout.cy.nades.includes('flash'), 'the flashbang is still in the pocket');
assert.throws(() => combatApply(g, { type: 'hit', target: 'pa', weapon: pistolOf('Cy'), zone: 'chest', n: 1e6 + 1 }, 'Cy', P, 'pc', t), /defusing/); n++;
assert.throws(() => combatApply(g, { type: 'hit', target: 'pa', weapon: 'knife', zone: 'chest' }, 'Cy', P, 'pc', t), /defusing/); n++;
ok(d.round.defuse?.by === 'cy', 'refusals never cancel the defuse');
arenaApply(g, { type: 'defuse', hold: false }, 'Cy', P, t); ok(!d.round.defuse, 'let go: stopped');
ok(/Threw/.test(arenaApply(g, { type: 'throw', kind: 'flash', x: q.x, y: q.y, z: q.z, dx: 1, dy: 0, dz: 0 }, 'Cy', P, t + 200)), 'stopped defusing: the flashbang goes');

// 3. A defusing bot holds fire (it no longer shoots, strafes and so breaks off its own defuse).
{ let t2 = 8e9; const g2 = { levels: {} }; startArena(g2, { map: 'dust2', kind: 'defuse', bots: 0, freeze: 0 }, t2); const d2 = g2.combat.d;
  const P2 = [{ name: 'Tee', id: 'pt', pose: at(M.t[0]) }]; arenaTick(g2, P2, .05, t2 += 50);
  arenaApply(g2, { type: 'add-bot' }, 'Tee', P2, t2); for (let i = 0; i < 4; i++) arenaTick(g2, P2, .05, t2 += 50);
  const bot = g2.arena.bots[0], bk = bot.name.toLowerCase(); d2.teams[bk] = 'ct'; d2.teams.tee = 't';
  for (let i = 0; i < 120 && d2.round.phase !== 'live'; i++) arenaTick(g2, P2, .05, t2 += 50);
  const f = floor(sA[0], sA[1]); bot.x = ARENA.cx + sA[0]; bot.z = ARENA.cz + sA[1]; bot.y = f; bot.path = null; bot.weapon ||= 'usps'; bot.ammo = 12;
  d2.round.phase = 'planted'; d2.bomb.carrier = null; d2.round.planted = { x: bot.x + 1, z: bot.z, y: f, site: 'A', at: t2, explodeAt: t2 + 40000, by: 'tee' };
  d2.round.defuse = { by: bk, start: t2, ms: DEFUSE.defuseMs, x: bot.x, z: bot.z };
  P2[0].pose = { ...at([sA[0] + 12, sA[1]]), yaw: Math.PI / 2 };   // a Terrorist in plain view, 12 units away
  const s0 = bot.shotN || 0, x0 = bot.x, z0 = bot.z; for (let i = 0; i < 40; i++) arenaTick(g2, P2, .05, t2 += 50);
  ok((bot.shotN || 0) === s0, `a defusing bot fires nothing (${(bot.shotN || 0) - s0} shots)`);
  ok(Math.hypot(bot.x - x0, bot.z - z0) < .01 && d2.round.defuse?.by === bk, 'and stays on the bomb, still defusing'); }

// 4. The client wiring (source checks: the browser test drives it for real — tests/browser/gd-plant-defuse-lan-e2e.mjs).
const lab = readFileSync(new URL('../dist/lab.js', import.meta.url), 'utf8'), wp = readFileSync(new URL('../dist/weapons.js', import.meta.url), 'utf8');
const mp = readFileSync(new URL('../dist/multiplayer.js', import.meta.url), 'utf8'), ag = readFileSync(new URL('../dist/cs2-agents.js', import.meta.url), 'utf8');
ok(/I\.duck=[^;]*plantDuck\(dz,mk,/.test(lab), 'lab.js: the planter is forced to duck (movement input)');
ok(/if\(tiedHands\(\)\)return;[^;]*\*\/if\(pistol\.equipped\)pistol\.button\(/.test(lab), 'lab.js: no mouse attack / scope while defusing');
ok(/slot\(\[1-9\]\|10\)\$\/\.test\(k\)&&tiedHands\(\)\)return;/.test(lab), 'lab.js: no weapon switch while defusing');
ok(/k==='reload'&&pistol\.equipped&&!\(inArena\(\)&&tiedHands\(\)\)/.test(lab), 'lab.js: no reload while defusing');
ok(lab.includes('notify(BOMB_MSG.plantGround)') && lab.includes('notify(BOMB_MSG.defuseGround)'), 'lab.js: on the ground only (CS2 messages)');
ok(/defRaiseFrom = defHide/.test(wp) && /defHide = defRaiseFrom \* \(1 - holster\(u\)\)/.test(wp), 'weapons.js: a defuse broken off early raises the weapon from where it got (no jump down)');
ok(/drawMs = DEFUSE_FIRE_DELAY_MS/.test(wp) && /btn === 2 && on && defusing\) return/.test(wp), 'weapons.js: 150 ms after the defuse, no scope meanwhile');
ok(/crouch:m\.crouch\|\|\(kneel&&rr\.plant\?\.by===rk\)/.test(mp), 'multiplayer.js: a planter crouched, a defuser by his own crouch');
ok(/act === 'plant'\) play\('c4\/plant_crouch', true\)/.test(ag), 'cs2-agents.js: CS2 planting_crouch clip');
ok(/defChain = lastAct === 'defuse' && !!oneName\?\.startsWith\('defuse\/'\)/.test(ag) && /else if \(defChain\) \{ play\(cr > \.5 \? 'defuse\/loop_crouch' : 'defuse\/loop', true\); oneT = \.08; \}/.test(ag), 'cs2-agents.js: the defuse loop repeats while the defuse runs (it played once: the defuser stood up after 3 s)');
ok(/defChain \? 1 : \(D - oneT\) \/ \.15/.test(ag), 'cs2-agents.js: no fade between enter / loop / loop (the defuser popped up to idle every 2 s)');
ok(/\(prevAct === 'defuse' \|\| prevAct === 'plant'\) && one && oneName && .{0,40}oneT = Math\.max\(oneT, oneD - \.15\)/.test(ag), 'cs2-agents.js: a plant / defuse that ends lets go of its clip in 0.15 s');
ok(/Math\.abs\(pitch\) > 1e-3 && \(fw < \.5 \|\| lastAct === 'defuse'\)/.test(ag), 'cs2-agents.js: aim pitch stays on over the defuse clip (a standing defuser bends over the bomb)');
console.log(`PASS: gd-plant-defuse · ${n} checks (forced duck while planting + the bomb on the floor, defuser: no throw / hit on the host, a defusing bot holds fire, 150 ms fire delay, client wiring)`);
