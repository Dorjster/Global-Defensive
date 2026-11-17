// Global Defensive · Defuse (host rules): teams, freeze + buy rules, economy, plant / defuse / explosion, elimination,
// time-out, friendly fire, the bomb dropping (Terrorists only pick it up), halftime swap, first to 13.
import assert from 'node:assert/strict';
import { startArena, arenaApply, arenaTick, slotOf } from '../dist/arena-logic.js';
import { DEFUSE, teamOf, isDefuse } from '../dist/arena-defuse.js';
import { hpOf, isDown, applyHit, arenaArsenalOf } from '../dist/combat-logic.js';
import { ARENA_MAPS } from '../dist/arena-maps.js';
import { ARENA } from '../dist/facility-layout.js';
import { weaponById, MAX_HP } from '../dist/weapons-data.js';
let seed = 11; Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const M = ARENA_MAPS.dust2, at = ([x, z]) => ({ x: ARENA.cx + x, y: 9.7 + (M.nav ? M.nav.floorAt(x, z) || 0 : 0), z: ARENA.cz + z, yaw: 0 });   // standing on the floor there (true-scale maps have heights)
let t = 7e9; const g = { levels: {} }; startArena(g, { map: 'dust2', kind: 'defuse', bots: 0 }, t);
assert(isDefuse(g)); const d = g.combat.d;
// Two players join: one per team; they spawn at their team's spawn.
const players = [{ name: 'Ann', pose: at(M.t[0]) }, { name: 'Cy', pose: at(M.ct[0]) }];
const tick = ms => { for (let i = 0; i < ms / 50; i++) { t += 50; arenaTick(g, players, .05, t); } };
tick(50); assert.equal(teamOf(g, 'Ann'), 't'); assert.equal(teamOf(g, 'Cy'), 'ct'); assert.equal(d.round.phase, 'freeze');
// Each side gets a spawn order on its own spawn; poses follow.
players[0].pose = at(M.t[0]); players[1].pose = at(M.ct[0]);
// Buying: $800 start; an AK is too dear; a Desert Eagle is fine; only in your spawn and during buy time.
assert.throws(() => arenaApply(g, { type: 'loadout', primary: 'ak' }, 'Ann', players, t), /Not enough money/);
assert.match(arenaApply(g, { type: 'loadout', secondary: 'deagle' }, 'Ann', players, t), /Desert Eagle/); assert.equal(d.money.ann, 100);
assert.throws(() => arenaApply(g, { type: 'buy-nade', kind: 'he' }, 'Cy', [{ name: 'Cy', pose: at([0, 0]) }], t), /only in your spawn/);
assert.match(arenaApply(g, { type: 'buy-kit' }, 'Cy', players, t), /kit/); assert.equal(d.money.cy, 400);
// The bomb goes to a Terrorist; it's in slot 5.
assert.equal(d.bomb.carrier, 'ann'); assert(arenaArsenalOf(g, 'Ann').includes('c4')); assert.equal(slotOf('c4'), 'bomb');
tick(DEFUSE.freezeMs); assert.equal(d.round.phase, 'live');
assert.throws(() => arenaApply(g, { type: 'loadout', primary: 'smg' }, 'Ann', players, t + DEFUSE.buyMs + 100), /Buy time is over/);
// Plant: only on a site, standing still for 3.2 s.
assert.throws(() => arenaApply(g, { type: 'plant', hold: true }, 'Ann', players, t), /site A or B/);
players[0].pose = at(M.siteGoals?.A || M.sites.A.slice(0, 2)); arenaApply(g, { type: 'plant', hold: true }, 'Ann', players, t);
tick(1500); assert.equal(d.round.phase, 'live', 'not yet'); tick(1800); assert.equal(d.round.phase, 'planted'); assert.equal(d.bomb.carrier, null); assert.equal(d.round.planted.site, 'A');
// Defuse: a CT next to the bomb, with a kit: 5 s.
assert.throws(() => arenaApply(g, { type: 'defuse', hold: true }, 'Cy', players, t), /closer/);
players[1].pose = { ...players[0].pose, x: players[0].pose.x + 2 }; arenaApply(g, { type: 'defuse', hold: true }, 'Cy', players, t);
tick(4000); assert.equal(d.round.phase, 'planted'); tick(1200); assert.equal(d.round.phase, 'over'); assert.equal(d.round.winner, 'ct'); assert.equal(d.round.reason, 'defuse');
assert.deepEqual(d.score, { t: 0, ct: 1 }); assert.equal(d.money.cy, 400 + 300 + 3500, 'the defuser $300 (v53 HITS: Player_Cash_Award_Bomb_Defused, CS:GO\'s 300) and the CT win $3,500'); assert.equal(d.money.ann, 100 + 300 + 1900 + 600, 'plant $300, the first loss $1,900 (CS2 mp_starting_losses 1), planted-but-lost $600 (cash_team_planted_bomb_but_defused)');
// Next round after the round-end pause; survivors keep their gear.
tick(DEFUSE.overMs + 100); assert.equal(d.round.phase, 'freeze'); assert.equal(d.n, 2); assert.equal(g.arena.loadout.ann.secondary, 'deagle', 'survivor keeps the Deagle');
assert(g.combat.spawnTo.ann && g.combat.spawnTo.cy, 'spawn orders for both');
// Elimination: Ann shoots Cy dead → T win; Cy loses his gear for next round.
players[0].pose = at(M.t[0]); players[1].pose = at(M.ct[0]); tick(DEFUSE.freezeMs + 100);
for (let i = 0; i < 4 && !isDown(g, 'Cy', t); i++) { applyHit(g, 'Ann', 'Cy', weaponById('deagle'), 'chest', 20, 1, t); t += 500; }
assert(isDown(g, 'Cy', t)); tick(100); assert.equal(d.round.winner, 't'); assert.equal(d.round.reason, 'elim');
assert(isDown(g, 'Cy', t + 60000), 'no respawn until the next round');
tick(DEFUSE.overMs + 100); assert(!isDown(g, 'Cy', t), 'back next round'); assert.equal(g.arena.loadout.cy.primary, null);
// Friendly fire: ⅓ damage; a team kill costs $300 and no kill.
const g2 = { levels: {} }; startArena(g2, { map: 'dust2', kind: 'defuse', bots: 0 }, t); const pl2 = [{ name: 'A1', pose: at(M.t[0]) }, { name: 'B1', pose: at(M.ct[0]) }, { name: 'A2', pose: at(M.t[1]) }, { name: 'B2', pose: at(M.ct[1]) }];
arenaTick(g2, pl2, .05, t + 50); assert.equal(teamOf(g2, 'A2'), 't'); arenaTick(g2, pl2, .05, t + DEFUSE.freezeMs + 60); t += DEFUSE.freezeMs + 60; const full = applyHit({ levels: {}, mode: 'arena', arena: {}, combat: { hp: {}, down: {}, kills: {}, deaths: {}, feed: [] } }, 'x', 'y', weaponById('ak'), 'chest', 10).dmg;
const ff = applyHit(g2, 'A1', 'A2', weaponById('ak'), 'chest', 10, 1, t + 100).dmg; assert.equal(ff, Math.round(full * .33), 'friendly fire is a third');
g2.combat.d.money.a1 = 1000; for (let i = 0; i < 12 && !isDown(g2, 'A2', t + 200); i++) applyHit(g2, 'A1', 'A2', weaponById('ak'), 'head', 10, 1, t + 200 + i * 200);
assert(isDown(g2, 'A2', t + 5000)); assert.equal(g2.combat.d.money.a1, 700, 'team kill −$300'); assert(!g2.combat.kills.a1, 'no kill credit');
// The bomb drops when its carrier dies; CTs can't take it, Terrorists can.
const c = g2.combat.d.bomb.carrier; assert(c); const carrier = pl2.find(p => p.name.toLowerCase() === c);
for (let i = 0; i < 6 && !isDown(g2, carrier.name, t + 9000); i++) applyHit(g2, 'B1', carrier.name, weaponById('ak'), 'head', 10, 1, t + 6000 + i * 200);
arenaTick(g2, pl2, .05, t + 9100); const bombIt = g2.combat.ground.find(it => it.item === 'c4'); assert(bombIt, 'bomb on the ground'); assert.equal(g2.combat.d.bomb.carrier, null);
const ct = { name: 'B1', pose: { ...carrier.pose, x: bombIt.x, z: bombIt.z } }, tt = pl2.find(p => p.name !== carrier.name && teamOf(g2, p.name) === 't'); tt.pose = { ...carrier.pose, x: bombIt.x, z: bombIt.z };   // (b11 DROP: thrown from the carrier's hands as CS2's death drop — stood over where it lies)
assert.throws(() => arenaApply(g2, { type: 'pickup', id: bombIt.id }, 'B1', [ct], t + 9200), /Only Terrorists/);
if (!isDown(g2, tt.name, t + 9300)) { assert.match(arenaApply(g2, { type: 'pickup', id: bombIt.id }, tt.name, [tt], t + 9300), /bomb/); assert.equal(g2.combat.d.bomb.carrier, tt.name.toLowerCase()); }
// The bomb explodes after 40 s: Terrorists win, everyone near is killed.
const g3 = { levels: {} }; startArena(g3, { map: 'dust2', kind: 'defuse', bots: 0 }, t); const pl3 = [{ name: 'T1', pose: at(M.t[0]) }, { name: 'C1', pose: at(M.ct[0]) }];
let t3 = t; const tick3 = ms => { for (let i = 0; i < ms / 50; i++) { t3 += 50; arenaTick(g3, pl3, .05, t3); } }; tick3(DEFUSE.freezeMs + 100);
pl3[0].pose = at(M.siteGoals?.B || M.sites.B.slice(0, 2)); arenaApply(g3, { type: 'plant', hold: true }, 'T1', pl3, t3); tick3(3400); assert.equal(g3.combat.d.round.phase, 'planted');
pl3[1].pose = at([(M.siteGoals?.B || M.sites.B)[0] + 2, (M.siteGoals?.B || M.sites.B)[1]]); tick3(DEFUSE.bombMs + 100); assert.equal(g3.combat.d.round.winner, 't'); assert.equal(g3.combat.d.round.reason, 'bomb'); assert(isDown(g3, 'C1', t3), 'the CT next to it died');
// Time runs out without a plant: CTs win. Twelve rounds, then sides swap ($800 again); first to 13 ends the match.
const g4 = { levels: {} }; startArena(g4, { map: 'cache', kind: 'defuse', bots: 0 }, t); const pl4 = [{ name: 'P', pose: at(ARENA_MAPS.cache.t[0]) }, { name: 'Q', pose: at(ARENA_MAPS.cache.ct[0]) }];
let t4 = t; const round4 = (x = 0) => { for (let i = 0; i < (DEFUSE.freezeMs + DEFUSE.roundMs + DEFUSE.overMs + 300 + x) / 50; i++) { t4 += 50; arenaTick(g4, pl4, .05, t4); } };
round4(); assert.equal(g4.combat.d.round.n ?? g4.combat.d.n, 2); assert.equal(g4.combat.d.score.ct, 1, 'time-out: CT win');
// CS2's round-end gap (mp_round_restart_delay 7 s) and, before the side swap, its halftime (mp_halftime_duration 15 s):
// the round's end publishes when the next round starts (r.nextAt: every computer's countdown) and r.half before halftime.
assert.equal(DEFUSE.overMs, 7000); assert.equal(DEFUSE.halftimeMs, 15000);
for (let r = 1; r < 10; r++) round4();
{ const R = g4.combat.d.round; assert.equal(R.phase, 'freeze'); round4(-DEFUSE.overMs - 300 + 50); const E = g4.combat.d.round; assert.equal(E.phase, 'over'); assert.equal(E.nextAt, E.overAt + DEFUSE.overMs, 'an ordinary round: the next one 7 s after its end'); assert(!E.half);
  for (let i = 0; i < (DEFUSE.overMs + 100) / 50; i++) { t4 += 50; arenaTick(g4, pl4, .05, t4); } assert.equal(g4.combat.d.round.phase, 'freeze', 'round 12 starts 7 s after round 11 ended'); }
round4(-DEFUSE.overMs - 300 + 50); { const E = g4.combat.d.round; assert.equal(g4.combat.d.n, 12); assert(E.phase === 'over' && E.half === true && E.nextAt === E.overAt + DEFUSE.overMs + DEFUSE.halftimeMs, 'after round 12: halftime — the next round 7 + 15 s on');
  for (let i = 0; i < (DEFUSE.overMs + 100) / 50; i++) { t4 += 50; arenaTick(g4, pl4, .05, t4); } assert.equal(g4.combat.d.round.phase, 'over', 'still the round\'s end 7.1 s on: the halftime pause');
  for (let i = 0; i < DEFUSE.halftimeMs / 50; i++) { t4 += 50; arenaTick(g4, pl4, .05, t4); } assert.equal(g4.combat.d.round.phase, 'freeze', 'the second half starts after the pause'); }
{ const { halftimeNext } = await import('../dist/arena-defuse.js'), h = (n, rules = {}) => halftimeNext({ n, rules: { win: 13, ot: 'mr3', ...rules } });
  assert(h(12) && !h(11) && !h(13) && !h(24), 'regulation: halftime after round 12 only (round 24 ends regulation: the overtime block starts, no pause)');
  assert(h(27) && h(33) && !h(30) && !h(26), 'MR3 overtime: halftime after each block\'s 3rd round (27, 33), none between blocks (30)');
  assert(!h(27, { ot: 'sudden' }) && h(4, { win: 5 }), 'no overtime halves without MR3; first to 5: after round 4'); }
assert.equal(teamOf(g4, 'P'), 'ct', 'sides swapped after 12 rounds'); assert.equal(g4.combat.d.money.p, 800); assert.deepEqual(g4.combat.d.score, { t: 12, ct: 0 }, 'scores follow the teams');
for (let i = 0; i < (DEFUSE.freezeMs + 100) / 50; i++) { t4 += 50; arenaTick(g4, pl4, .05, t4); }   // round 13: the Terrorists (12 points) eliminate the CT
for (let i = 0; i < 8 && !isDown(g4, 'P', t4); i++) { applyHit(g4, 'Q', 'P', weaponById('deagle'), 'head', 10, 1, t4); t4 += 500; }
arenaTick(g4, pl4, .05, t4 + 50); assert(g4.combat.d.matchOver && g4.combat.d.matchOver.winner === 't', 'first to 13');
// Plant / defuse with the host's copy of the pose behind the client's (a stale pose POST, a stop's slide): the start
// accepts the client pose within 8 units, so the tick must not cancel it at 5 (ACT_TOL — it used to: "Planting…", then
// nothing). A real step away after the grace still cancels; a press again while held never restarts the timer; a CT a
// floor above or below the bomb can't defuse it.
const lagGame = () => { const G = { levels: {} }; startArena(G, { map: 'dust2', kind: 'defuse', bots: 0 }, t); const P = [{ name: 'Ann', pose: at(M.t[0]) }, { name: 'Cy', pose: at(M.ct[0]) }]; let T = t;
  const tk = ms => { for (let i = 0; i < ms / 50; i++) { T += 50; arenaTick(G, P, .05, T); } }; tk(50); tk(DEFUSE.freezeMs); assert.equal(G.combat.d.round.phase, 'live'); return { G, P, tk, now: () => T }; };
const siteA = at(M.siteGoals?.A || M.sites.A.slice(0, 2));
for (const off of [6, 7.5]) { const L = lagGame(), D5 = L.G.combat.d; L.P[0].pose = { ...siteA, x: siteA.x - off };
  assert.match(arenaApply(L.G, { type: 'plant', hold: true, x: siteA.x, y: siteA.y, z: siteA.z }, 'Ann', L.P, L.now()), /Planting/);
  L.tk(50); assert(D5.round.plant, `a host copy ${off} units behind: the plant survives its first tick`); L.tk(200); L.P[0].pose = { ...siteA }; L.tk(DEFUSE.plantMs); assert.equal(D5.round.phase, 'planted', `… and is planted after 3.2 s (${off} units of lag)`);
  // the defuse, with a kit, the CT's host copy `off` behind too
  const bomb = D5.round.planted, ct = { x: bomb.x + 2, y: siteA.y, z: bomb.z }; D5.kits.cy = true; L.P[1].pose = { ...ct, x: ct.x + off };
  assert.match(arenaApply(L.G, { type: 'defuse', hold: true, ...ct }, 'Cy', L.P, L.now()), /kit/); L.tk(50); assert(D5.round.defuse, `defuse: survives its first tick (${off} units of lag)`);
  L.tk(200); L.P[1].pose = { ...ct }; L.tk(DEFUSE.kitMs); assert.equal(D5.round.phase, 'over'); assert.equal(D5.round.reason, 'defuse', `the kit defuse finishes in 5 s (${off} units of lag)`); }
{ const L = lagGame(), D6 = L.G.combat.d; L.P[0].pose = { ...siteA }; arenaApply(L.G, { type: 'plant', hold: true, x: siteA.x, y: siteA.y, z: siteA.z }, 'Ann', L.P, L.now());
  L.tk(300); const st = D6.round.plant.start; arenaApply(L.G, { type: 'plant', hold: true, x: siteA.x, y: siteA.y, z: siteA.z }, 'Ann', L.P, L.now()); assert.equal(D6.round.plant.start, st, 'a press again while planting keeps the timer (the client re-sends while held)');
  L.tk(300); L.P[0].pose = { ...siteA, x: siteA.x + 6 }; L.tk(100); assert.equal(D6.round.plant, null, 'past the grace, a 6-unit step away cancels the plant'); assert.equal(D6.round.phase, 'live');
  L.P[0].pose = { ...siteA }; arenaApply(L.G, { type: 'plant', hold: true, x: siteA.x, y: siteA.y, z: siteA.z }, 'Ann', L.P, L.now()); L.tk(DEFUSE.plantMs + 100); assert.equal(D6.round.phase, 'planted', 'pressed again: planted');
  const b = D6.round.planted, near = { x: b.x + 2, z: b.z };
  L.P[1].pose = { ...near, y: siteA.y }; arenaApply(L.G, { type: 'defuse', hold: true, ...near, y: siteA.y }, 'Cy', L.P, L.now()); assert(D6.round.defuse); L.tk(600); L.P[1].pose = { ...near, y: siteA.y, x: near.x + 6 }; L.tk(100); assert.equal(D6.round.defuse, null, 'past the grace, a 6-unit step away cancels the defuse');
  assert.throws(() => arenaApply(L.G, { type: 'defuse', hold: true, ...near, y: (b.y || 0) + 9.7 + 20 }, 'Cy', [{ name: 'Cy', pose: { ...near, y: (b.y || 0) + 9.7 + 20 } }, L.P[0]], L.now()), /closer/, 'a CT a floor above the bomb: get closer');
  assert.throws(() => arenaApply(L.G, { type: 'defuse', hold: true, ...near, y: (b.y || 0) - 2 }, 'Cy', [{ name: 'Cy', pose: { ...near, y: (b.y || 0) - 2 } }, L.P[0]], L.now()), /closer/, 'a CT under the bomb: get closer');
  assert.match(arenaApply(L.G, { type: 'defuse', hold: true, ...near, y: (b.y || 0) + 9.7 - 3.5 }, 'Cy', L.P, L.now()), /Defusing/, 'crouched beside it: defusing'); }
// HUD parity: the round's report lists every enemy (no top-3 cap) with what each did to you (f), and the round record keeps
// each counted kill's kind (r.kc: CS2's kill cards, the team counter's skulls) — enemy kills only, never the bomb's.
{ const AD = await import('../dist/arena-defuse.js'), KK = await import('../dist/gd-kill-kind.js');
  const gm = { combat: { dmg: {}, d: { teams: { ann: 't', bo: 't', cy: 'ct', di: 'ct', ed: 'ct', fy: 'ct', gu: 'ct' }, money: {}, round: { id: 'h.1', phase: 'live' } } } }, ak = weaponById('ak');
  for (const [v, n] of [['cy', 30], ['di', 25], ['ed', 20], ['fy', 15], ['gu', 10]]) AD.defuseHurt(gm, 'Ann', v, n, ak);
  AD.defuseHurt(gm, 'Gu', 'Ann', 36, ak); AD.defuseHurt(gm, 'Gu', 'Ann', 12, ak); AD.defuseHurt(gm, 'Cy', 'Ann', 9, ak); AD.defuseHurt(gm, 'Bo', 'Ann', 5, ak);   // (Bo: a team mate — not in the report)
  const rep = AD.roundReport(gm);
  assert.equal(rep.ann.g.length, 5, 'all 5 victims in g (no top-3 cap)'); assert.deepEqual(rep.ann.g[4], ['gu', 10, 1]);
  assert.deepEqual(rep.ann.f, [['gu', 48, 2], ['cy', 9, 1]], 'f: the damage each enemy did to you, with hits, most first (no team mate)');
  assert.equal(rep.ann.t, 57); assert.deepEqual(rep.gu.g, [['ann', 48, 2]]); assert.ok(AD.REPORT_MAX >= 5);
  const ki = (by, t, w, head = false, how = null) => AD.defuseKill(gm, by, t, weaponById(w) || { id: w }, head, how);
  ki('Ann', 'Cy', 'ak', true, { wallbang: true }); ki('Ann', 'Di', 'knife'); ki('Ann', 'Ed', 'he'); ki('Ann', 'Bo', 'ak'); ki('Ann', 'Fy', 'c4'); ki('Gu', 'Ann', 'ak');
  const R = gm.combat.d.round; assert.equal(R.rk.ann, 3, 'r.rk: 3 enemy kills (no team kill, no bomb kill)'); assert.equal(R.rk.gu, 1);
  assert.equal(R.kc.ann, '11' + '20' + '30', 'r.kc: head shot + wallbang (1, mark 1), knife (2), HE (3)');
  assert.ok(KK.kindAt(R.kc.ann, 0) === 1 && KK.marksAt(R.kc.ann, 0) === 1 && KK.kindAt(R.kc.ann, 2) === 3 && KK.kindAt(R.kc.ann, 9) === 3, 'kindAt / marksAt read it back (past the end: the newest)');
  let s = ''; for (let i = 0; i < 40; i++) s = KK.addKill(s, i === 39 ? 4 : 0, 0); assert.equal(s.length, 2 * KK.KC_KEEP, 'kc stays ≤ 32 chars'); assert.equal(KK.kindAt(s, 39), 4, '… its last pair the newest kill');
  gm.combat.d.round = { id: 'h.2', phase: 'warmup' }; ki('Ann', 'Cy', 'ak'); assert.equal(gm.combat.d.round.rk, undefined, 'warmup: no round tally'); }
console.log('PASS: defuse · teams, buy rules ($, time, spawn), economy, plant 3.2 s / kit defuse 5 s, plant / defuse with a lagging host pose + a real step away + a floor apart, explosion, elimination, no respawn mid-round, friendly fire ⅓ + team-kill −$300, bomb drop (T-only pickup), time-out, round-end gap 7 s + r.nextAt, halftime swap after a 15 s pause (MR3 halves too), first to 13');
