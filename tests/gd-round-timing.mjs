// Global Defensive (b15 roundtiming) — CS2's round-end timing, as a scripted match replay on the host's real tick
// (arenaTick every 50 ms, nothing jumped): CS2's build defaults for what gamemode_competitive.cfg leaves out
// (DumpSource2 convars.txt via SteamDatabase, [WEB]) — mp_round_restart_delay 7, mp_halftime_duration 15 (with
// mp_halftime_pausetimer / mp_overtime_halftime_pausetimer 0: never held), mp_match_restart_delay 25.
//  · an ordinary round's end: the round stays 'over' (the win panel, MVP, round-end music, damage report) exactly 7 s,
//    then the next freeze; regulation's halftime and each overtime half: 7 + 15 s; an overtime block's start: 7 s (GD);
//  · post-round play stays live on the host: hits are not refused for the phase and damage counts; the round's MVP and
//    damage report stay through the gap and are gone in the next round;
//  · the match's end: d.matchOver.nextAt = end + 25 s (every computer's countdown); still over at 24.9 s; a new match at 25 s;
//  · a pause holds the round-end gap, the halftime pause and the match-end countdown, and moves each on by its length.
//   node tests/gd-round-timing.mjs
import assert from 'node:assert/strict';
import { startArena, arenaApply, arenaTick } from '../dist/arena-logic.js';
import { DEFUSE, matchOverUntil, nextRoundAt, matchStats } from '../dist/arena-defuse.js';
import { roundDamageFor } from '../dist/gd-round-panel.js';
import { applyHit, combatApply } from '../dist/combat-logic.js';
import { ARENA_MAPS } from '../dist/arena-maps.js';
import { ARENA } from '../dist/facility-layout.js';
import { weaponById } from '../dist/weapons-data.js';
let seed = 11; Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
let n = 0; const ok = (name, c, d = '') => { n++; assert(c, name + (d !== '' ? ' · ' + d : '')); };
const M = ARENA_MAPS.dust2, at = ([x, z]) => ({ x: ARENA.cx + x, y: 9.7 + M.nav.floorAt(x, z), z: ARENA.cz + z, yaw: 0 });

ok('CS2 build defaults: round-end gap 7 s, halftime 15 s, match end 25 s', DEFUSE.overMs === 7000 && DEFUSE.halftimeMs === 15000 && DEFUSE.matchOverMs === 25000, JSON.stringify([DEFUSE.overMs, DEFUSE.halftimeMs, DEFUSE.matchOverMs]));

// A match on the host's real tick (freeze 0: the round starts live). win(k): k's side takes the round (CT on time, T by the bomb).
function match(rules) {
  let t = 4e10; const g = { levels: {} }; startArena(g, { map: 'dust2', kind: 'defuse', bots: 0, freezeS: 0, rules }, t);
  const P = [{ id: 'p0', name: 'Ann', pose: at(M.t[0]) }, { id: 'p1', name: 'Cy', pose: at(M.ct[0]) }]; arenaTick(g, P, .05, t += 50);
  const d = () => g.combat.d, step = () => arenaTick(g, P, .05, t += 50);
  const win = k => { const side = d().teams[k.toLowerCase()], r = d().round; assert.equal(r.phase, 'live');
    if (side === 'ct') r.endsAt = t + 1; else { r.phase = 'planted'; r.planted = { x: ARENA.cx + M.siteGoals.A[0], z: ARENA.cz + M.siteGoals.A[1], y: 0, site: 'A', at: t, explodeAt: t + 1, by: 'ann' }; }
    step(); assert.equal(r.winner, side); return r; };
  // Tick through the round's end to the next round (or the next match): how long the round stayed 'over'.
  const gap = r => { const id = d().round.id, m0 = g.arena.match; let last = t; for (let i = 0; i < 2000; i++) { if (d().round.id !== id || g.arena.match !== m0) return { ms: last - r.overAt + 50, phase: d().round.phase }; last = t; assert.equal(d().round.phase, 'over'); step(); } throw Error('no next round'); };
  return { g, P, d, win, gap, step, get t() { return t; }, set t(v) { t = v; } };
}

// ── Regulation and MR3 overtime (first to 3: halftime after round 2, regulation 4 rounds, overtime blocks of 6 swap after 3) ──
{ const m = match({ win: 3, ot: 'mr3' }), gaps = [];
  const play = k => { const r = m.win(k), n0 = m.d().n, half = !!r.half, nextAt = r.nextAt, over = r.overAt; const G = m.gap(r); gaps.push({ round: n0, half, ms: G.ms }); assert.equal(nextAt, nextRoundAt(r)); return { half, ms: G.ms, nextAt, over }; };
  const r1 = play('Ann');
  ok('an ordinary round: \'over\' for 7 s (mp_round_restart_delay), then the next round', !r1.half && r1.ms === DEFUSE.overMs && r1.nextAt - r1.over === 7000, JSON.stringify(r1));
  const side0 = m.d().teams.ann, r2 = play('Cy');
  ok('halftime (after round 2 of first to 3): 7 s round end + 15 s halftime (mp_halftime_duration) = 22 s, sides swapped', r2.half && r2.ms === DEFUSE.overMs + DEFUSE.halftimeMs && r2.nextAt - r2.over === 22000 && m.d().teams.ann !== side0, JSON.stringify(r2));
  play('Ann'); const r4 = play('Cy');
  ok('2–2 → overtime: the block\'s start keeps the 7 s gap (no side swap there) and sets $10,000', !r4.half && r4.ms === 7000 && m.d().money.ann === 10000, JSON.stringify(r4));
  const sideOT = m.d().teams.ann; play('Ann'); play('Cy'); const r7 = play('Ann');
  ok('the overtime\'s halftime (after its 3rd round): 7 + 15 s, never held (mp_overtime_halftime_pausetimer 0), sides swapped', r7.half && r7.ms === 22000 && m.d().teams.ann !== sideOT, JSON.stringify(r7));
  ok('every gap of the match as CS2\'s: ' + gaps.map(x => x.round + (x.half ? 'H' : '') + ':' + x.ms / 1000).join(' '), gaps.every(x => x.ms === (x.half ? 22000 : 7000)));

  // ── Post-round play stays live (CS2): a hit is not refused for the phase and its damage counts; the panel's data stays ──
  applyHit(m.g, 'cy', 'ann', weaponById('usps'), 'chest', 10, 1, m.t);   // (some damage in the live round: an MVP and a report)
  const r = m.win('Cy'), rep0 = roundDamageFor(m.d(), matchStats(m.g), 'cy');
  ok('the round is over with its MVP (the win panel) and Cy\'s damage report', r.phase === 'over' && r.mvp?.k === 'cy' && r.mvp.dmg > 0 && !!rep0, JSON.stringify({ mvp: r.mvp, rep0 }));
  let why = ''; try { combatApply(m.g, { type: 'hit', weapon: 'nonsense', target: 'p0' }, 'Cy', m.P, 'p1', m.t); } catch (e) { why = e.message; }
  ok('a shot after the round\'s end passes the phase gate (refused only for the weapon here, not "The round hasn’t started")', why && !/hasn.t started/.test(why), why);
  const hp0 = m.g.combat.hp?.ann ?? 100, hit = applyHit(m.g, 'cy', 'ann', weaponById('usps'), 'chest', 10, 1, m.t);
  ok('…and its damage counts on the host (the post-round fight is real)', hit.dmg > 0 && (m.g.combat.hp.ann ?? 100) < hp0, JSON.stringify({ hp0, hp: m.g.combat.hp.ann, dmg: hit.dmg }));
  for (let i = 0; i < 100; i++) m.step();   // 5 s on: still the round's end, panel data intact
  ok('5 s after the round\'s end: still \'over\' with its MVP and the damage report (the win panel, the round-end music window)', m.d().round === r && r.phase === 'over' && !!r.mvp && !!roundDamageFor(m.d(), matchStats(m.g), 'cy'));
  m.gap(r); ok('the next round (live): no MVP, the damage report gone, a fresh round', m.d().round !== r && !m.d().round.mvp && m.d().round.phase === 'live' && !roundDamageFor(m.d(), matchStats(m.g), 'cy')); }

// ── A pause holds the round's end and halftime ──
{ const m = match({ win: 3 }); const r = m.win('Ann'); for (let i = 0; i < 40; i++) m.step();   // 2 s into the 7 s gap
  arenaApply(m.g, { type: 'pause', on: true }, 'Ann', m.P, m.t); for (let i = 0; i < 400; i++) m.step();   // 20 s paused
  ok('paused 20 s inside the round-end gap: the round is still over', m.d().round === r && r.phase === 'over');
  arenaApply(m.g, { type: 'pause', on: false }, 'Ann', m.P, m.t); ok('resumed: the next round moved on by the pause (nextAt − overAt still 7 s)', r.nextAt - r.overAt === 7000 && r.nextAt > m.t, JSON.stringify({ left: r.nextAt - m.t }));
  let k = 0; while (m.d().round === r && k < 400) { m.step(); k++; } ok('…and starts 5 s after the resume (7 − 2)', Math.abs(k * 50 - 5000) <= 50, k * 50); }

// ── The match's end: 25 s (mp_match_restart_delay), every computer's countdown, held by a pause ──
for (const pause of [false, true]) { const m = match({ win: 2, ot: 'sudden' }); m.win('Ann'); m.gap(m.d().round); const r = m.win('Ann'); const d = m.d(), mo = d.matchOver, m0 = m.g.arena.match;
  ok('first to 2: the match is over, the next match due 25 s on (d.matchOver.nextAt — the HUD\'s countdown)', !!mo && mo.nextAt - mo.at === DEFUSE.matchOverMs && matchOverUntil(mo) === mo.nextAt && !r.nextAt, JSON.stringify(mo));
  if (pause) { for (let i = 0; i < 100; i++) m.step(); arenaApply(m.g, { type: 'pause', on: true }, 'Ann', m.P, m.t); for (let i = 0; i < 600; i++) m.step();
    ok('paused 30 s at the match\'s end: no new match (the old 12 s rule ignored a pause)', m.g.arena.match === m0 && m.g.combat.d === d);
    arenaApply(m.g, { type: 'pause', on: false }, 'Ann', m.P, m.t); ok('resumed: the countdown moved on by the pause — 20 s left', Math.abs(mo.nextAt - m.t - 20000) <= 50, mo.nextAt - m.t); }
  let k = 0; while (m.g.arena.match === m0 && k < 2000) { m.step(); k++; }
  const want = pause ? 20000 : 25000; ok(`the next match starts ${want / 1000} s on${pause ? ' after the resume' : ' (not 12)'}, a fresh round 1`, Math.abs(k * 50 - want) <= 50 && m.g.combat.d.n === 1 && !m.g.combat.d.matchOver, k * 50); }
ok('a saved match end without nextAt: its end + 25 s', matchOverUntil({ at: 1000 }) === 26000 && matchOverUntil(null) === Infinity);

console.log('PASS: gd-round-timing · ' + n + ' checks (7 s round end, 7 + 15 s halftime and overtime halves, live post-round, 25 s match end with countdown, pause holds each)');
