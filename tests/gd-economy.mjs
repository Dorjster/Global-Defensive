// Global Defensive 1.9.2 (b15 economy, the owner's ITEM 3): CS2's competitive money and match rules, on the host.
// Values: CS2's gamemode_competitive.cfg / gamemode_competitive_tmm.cfg and the build's convar list (Valve's depot files,
// SteamDatabase/GameTracking-CS2 — [WEB] in GAME-RULES.md; the local install ships no cfg):
//  · mp_starting_losses 1 — each side starts on one loss, so the pistol round's loser gets $1,900 (was $1,400); halftime
//    and every overtime half go back to one loss;
//  · mp_consecutive_loss_max 4 — the streak never counts past 4, so a win after five losses steps back to $2,900;
//  · cash_team_planted_bomb_but_defused 600 (was GD's $800);
//  · mp_overtime_startmoney 10000 (never above a GD host's lower cap);
//  · the start screen's match plays MR3 overtime at 12–12 (Premier's mp_overtime_enable 1), not sudden death;
//  · spectators and unassigned players earn nothing (the old payout loop paid them the loss bonus);
//  · live CS2's 150 ms fire delay after a defuse — the host's half: a hit sooner than 100 ms after the end is refused.
// A scripted replay: real rounds through arenaTick / arenaApply / combatApply (freeze 0), every wallet checked.
//   node tests/gd-economy.mjs
import assert from 'node:assert/strict';
import { startArena, arenaApply, arenaTick } from '../dist/arena-logic.js';
import { DEFUSE, DEFAULT_RULES, MATCH_PRESETS, WIN, LOSS, STARTING_LOSSES, LOSS_MAX, PLANT_LOSS_BONUS, OT_START_MONEY, DEFUSE_AWARD, PLANT_AWARD, lossBonus, otMoney, cleanRules } from '../dist/arena-defuse.js';
import { applyHit, combatApply } from '../dist/combat-logic.js';
import { DEFUSE_FIRE_DELAY_MS, DEFUSE_FIRE_SLACK_MS } from '../dist/gd-bomb-rules.js';
import { createGdWorld } from '../dist/gd-world.js';
import { ARENA_MAPS } from '../dist/arena-maps.js';
import { ARENA } from '../dist/facility-layout.js';
import { weaponById } from '../dist/weapons-data.js';
import { nextRoundMin } from '../dist/gd-buymenu-view.js';
let seed = 15; Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
let n = 0; const ok = (name, c, d = '') => { n++; assert(c, name + (d ? ' · ' + d : '')); if (process.env.V) console.log('  ok ' + name); };
const M = ARENA_MAPS.dust2, at = ([x, z]) => ({ x: ARENA.cx + x, y: 9.7 + M.nav.floorAt(x, z), z: ARENA.cz + z, yaw: 0 });

// ── 1. The values ──
ok('team cash [WEB cfg]: elimination / time $3,250, bomb / defuse $3,500', WIN.elim === 3250 && WIN.time === 3250 && WIN.bomb === 3500 && WIN.defuse === 3500);
ok('loss ladder [WEB cfg]: $1,400 + $500 a step, mp_consecutive_loss_max 4', JSON.stringify(LOSS) === '[1400,1900,2400,2900,3400]' && LOSS_MAX === 4 && lossBonus(9) === 3400 && lossBonus(-1) === 1400);
ok('mp_starting_losses 1: the first loss pays $1,900', STARTING_LOSSES === 1 && lossBonus(STARTING_LOSSES) === 1900);
ok('cash_team_planted_bomb_but_defused 600; the planter / defuser $300 each', PLANT_LOSS_BONUS === 600 && PLANT_AWARD === 300 && DEFUSE_AWARD === 300);
ok('mp_overtime_startmoney 10000, never above the cap', OT_START_MONEY === 10000 && otMoney({ max: 16000 }) === 10000 && otMoney({ max: 8000 }) === 8000 && otMoney(null) === 10000);
ok('start screen = competitive: first to 13, $800, $16,000, MR3 overtime', DEFAULT_RULES.ot === 'mr3' && JSON.stringify(cleanRules({})) === JSON.stringify(cleanRules(MATCH_PRESETS.competitive)), JSON.stringify(cleanRules({})));
ok('live CS2\'s 150 ms fire delay after a defuse; the host forgives 50 ms of it', DEFUSE_FIRE_DELAY_MS === 150 && DEFUSE_FIRE_SLACK_MS === 50);

// ── 2. The start screen's match (gd-world 'mode', no rules passed): MR3 overtime ──
{ const w = createGdWorld(); w.apply({ type: 'engineering', action: { type: 'mode', mode: 'arena', kind: 'defuse', map: 'dust2', bots: 0, freeze: 0, teamSelect: true } }, 'p1', [{ id: 'p1', name: 'Ann' }], { isHost: true });
  const g = w.operations.game; arenaTick(g, [{ id: 'p1', name: 'Ann', pose: at(M.t[0]) }], .05, Date.now());
  ok('the start screen\'s Defuse match: MR3 overtime at 12–12', g.combat.d.rules.ot === 'mr3' && g.combat.d.rules.win === 13, JSON.stringify(g.combat.d.rules)); }

// ── 3. A scripted match: Ann (T), Cy (CT), Sp a spectator, Un never picks a side (start-screen team select) ──
function match(rules, { teamSelect = true } = {}) {
  let t = 4e10; const g = { levels: {} }; startArena(g, { map: 'dust2', kind: 'defuse', bots: 0, freezeS: 0, rules, teamSelect }, t);
  const P = [{ id: 'pa', name: 'Ann', pose: at(M.t[0]) }, { id: 'pc', name: 'Cy', pose: at(M.ct[0]) }, { id: 'ps', name: 'Sp', pose: at(M.ct[1]) }, { id: 'pu', name: 'Un', pose: at(M.t[1]) }];
  arenaTick(g, P, .05, t += 50); arenaApply(g, { type: 'restart-round' }, 'Ann', P, t, { isHost: true }); arenaTick(g, P, .05, t += 50);   // (round 1 again with everyone in it: the bomb goes to a T present)
  const d = () => g.combat.d, tick = ms => { for (let left = ms; left > 0; left -= 50) arenaTick(g, P, .05, t += Math.min(50, left)); };
  const pose = k => P.find(p => p.name.toLowerCase() === k);
  // a round to its end: 'bomb' (T plants on A and it blows), 'time' (CT: the clock), 'elimT' (CT kills every T),
  // 'elimCT' (T kills every CT), 'defuse' (T plants, CT defuses with no kit), 'plantDie' (T plants and dies, then the CT defuses — a planted round goes on with every T dead)
  const play = how => { const r = d().round; assert.equal(r.phase, 'live', 'round live before playing it (' + how + ')'); const side = s => Object.keys(d().teams).filter(k => d().teams[k] === s && pose(k));
    const kill = (who, by) => { for (let i = 0; i < 8 && !g.combat.down?.[who]; i++) applyHit(g, pose(by).name, pose(who).name, weaponById('ak'), 'head', 100, 1, t + i); };
    const plant = () => { const k = d().bomb.carrier, p = pose(k); p.pose = at(M.siteGoals?.A || M.sites.A.slice(0, 2)); arenaApply(g, { type: 'plant', hold: true }, p.name, P, t); tick(DEFUSE.plantMs + 150); assert.equal(r.phase, 'planted', 'planted'); return p; };
    if (how === 'time') r.endsAt = t + 1;
    else if (how === 'bomb') { plant(); r.planted.explodeAt = t + 1; }
    else if (how === 'elimT') for (const k of side('t')) kill(k, side('ct')[0]);
    else if (how === 'elimCT') for (const k of side('ct')) kill(k, side('t')[0]);
    else if (how === 'defuse' || how === 'plantDie') { const p = plant(), c = pose(side('ct')[0]);
      if (how === 'plantDie') { for (const k of side('t')) kill(k, c.name.toLowerCase()); assert(side('t').every(k => g.combat.down?.[k]), 'every T dead'); } c.pose = { ...p.pose, x: p.pose.x + 2 }; arenaApply(g, { type: 'defuse', hold: true }, c.name, P, t); tick(DEFUSE.defuseMs + 200); }
    tick(100); assert.equal(r.phase, 'over', 'the round ended (' + how + ')'); const m0 = { ...d().money }, l0 = { ...d().loss };
    if (!d().matchOver) tick(r.nextAt - t + 50); return { r, m0, l0 }; };
  return { g, P, d, tick, play, get t() { return t; } };
}
{ const m = match({ start: 0 }), d = m.d;
  arenaApply(m.g, { type: 'team', team: 't' }, 'Ann', m.P, m.t); arenaApply(m.g, { type: 'team', team: 'ct' }, 'Cy', m.P, m.t); arenaApply(m.g, { type: 'team', team: 'spec' }, 'Sp', m.P, m.t);
  arenaApply(m.g, { type: 'restart-round' }, 'Ann', m.P, m.t, { isHost: true }); m.tick(100);   // (the picks made mid-round take effect at the next round: the host restarts it — money and streaks stay)
  ok('sides: Ann T, Cy CT, Sp a spectator, Un unassigned (spec)', d().teams.ann === 't' && d().teams.cy === 'ct' && d().teams.sp === 'spec' && d().teams.un === 'spec', JSON.stringify(d().teams));
  ok('the match starts on one loss a side (mp_starting_losses 1)', d().loss.t === 1 && d().loss.ct === 1, JSON.stringify(d().loss));
  ok('the buy menu\'s Next Round Minimum shows the first loss as $1,900', nextRoundMin(d(), 'ann', 't') === 1900, nextRoundMin(d(), 'ann', 't'));
  // money as each round paid it (paid(k) empties k's wallet before the round; the loss step is read before the round)
  const paid = k => { d().money[k] = 0; return () => d().money[k]; };   // (an empty wallet first: no cap in the way)
  const spec0 = d().money.sp, un0 = d().money.un;
  // T wins five in a row: the CT's ladder $1,900 → $2,400 → $2,900 → $3,400 → $3,400 (the streak stops at 4)
  const ladder = []; for (let i = 0; i < 5; i++) { const p = paid('cy'); const { r } = m.play('bomb'); assert.equal(r.winner, 't'); ladder.push(p()); }
  // (Ann's plants paid her $300 each; Cy lost each round with the bomb exploding)
  ok('the CT\'s losses pay $1,900, $2,400, $2,900, $3,400, $3,400', JSON.stringify(ladder) === '[1900,2400,2900,3400,3400]', JSON.stringify(ladder));
  ok('…and the CT streak stopped at mp_consecutive_loss_max 4, the T streak at 0', d().loss.ct === 4 && d().loss.t === 0, JSON.stringify(d().loss));
  ok('spectators and unassigned players were paid nothing in five rounds', d().money.sp === spec0 && d().money.un === un0, JSON.stringify([spec0, un0, d().money.sp, d().money.un]));
  // CT wins (time: Ann alive — no income for her, the streak still counts), then loses: $2,900, not $3,400
  { const pa = paid('ann'), pc = paid('cy'); m.play('time'); ok('a CT time win: Cy $3,250, Ann alive $0 (no income), T streak 0 → 1', pc() === 3250 && pa() === 0 && d().loss.t === 1 && d().loss.ct === 3, JSON.stringify([pc(), pa(), d().loss])); }
  { const pc = paid('cy'); m.play('elimCT'); ok('one win after five losses steps the CT back to $2,900 (the streak was capped at 4; uncapped it would pay $3,400)', pc() === 2900, pc()); }
  // the plant bonus: T plants, CT defuses — every T gets the loss step + $600; T plants and then dies — the same
  { const pa = paid('ann'), pc = paid('cy'), step = lossBonus(d().loss.t); m.play('defuse'); ok(`a defused plant: Ann +$300 (plant) + $${step} (loss) + $600; Cy +$300 (defuse) + $3,500`, pa() === 300 + step + 600 && pc() === 300 + 3500, JSON.stringify([pa(), pc()])); }
  { const pa = paid('ann'), step = lossBonus(d().loss.t); m.play('plantDie'); ok(`a plant, the planter killed, then the defuse: Ann (dead) +$300 + $${step} + $600`, pa() === 300 + step + 600, pa()); }
  ok('still nothing for the spectator and the unassigned player', d().money.sp === spec0 && d().money.un === un0); }

// ── 4. Halftime and overtime go back to one loss; overtime money $10,000, capped ──
{ const m = match({ win: 3, ot: 'mr3', start: 800 }, { teamSelect: false }), d = m.d; const ann = d().teams.ann;
  m.play(ann === 't' ? 'bomb' : 'time'); m.play(ann === 't' ? 'bomb' : 'time');   // Ann's side 2–0: halftime next
  ok('halftime (after round 2 of first to 3): sides swapped, one loss a side again', d().teams.ann !== ann && d().loss.t === 1 && d().loss.ct === 1, JSON.stringify([d().teams, d().loss]));
  { const loser = d().teams.ann === 't' ? 'cy' : 'ann', was = d().money[loser]; m.play(d().teams.cy === 't' ? 'bomb' : 'elimT');
    ok('the second half\'s pistol round loser gets $1,900 too', Math.min(16000, was + 1900) === d().money[loser], JSON.stringify([was, d().money[loser]])); }
  m.play(d().teams.cy === 't' ? 'bomb' : 'elimT');   // 2–2: overtime
  ok('2–2 goes to overtime: $10,000 each, one loss a side', !d().matchOver && d().money.ann === 10000 && d().money.cy === 10000 && d().loss.t === 1 && d().loss.ct === 1, JSON.stringify([d().money, d().loss]));
  const side = d().teams.ann; m.play('time'); m.play('time'); m.play('time');   // three overtime rounds: the overtime half
  ok('the overtime\'s halftime: sides swap, $10,000 and one loss a side again', d().teams.ann !== side && d().money.ann === 10000 && d().loss.t === 1 && d().loss.ct === 1, JSON.stringify([d().money, d().loss])); }
{ const m = match({ win: 2, ot: 'mr3', start: 800, max: 8000 }, { teamSelect: false }), d = m.d; const ann = d().teams.ann;
  m.play(ann === 't' ? 'bomb' : 'time'); m.play(d().teams.ann === 't' ? 'time' : 'bomb');   // 1–1 with first to 2: overtime
  ok('a cap of $8,000: overtime starts on $8,000, never above the cap', !d().matchOver && d().money.ann === 8000 && d().money.cy === 8000, JSON.stringify(d().money)); }

// ── 5. The host's half of the 150 ms fire delay: a hit right after a defuse is refused, a later one is not ──
{ const m = match({ start: 16000 }, { teamSelect: false }), d = m.d, P = m.P, g = m.g; const tk = Object.keys(d().teams).find(k => d().teams[k] === 't' && ['ann', 'un'].includes(k)), ck = Object.keys(d().teams).find(k => d().teams[k] === 'ct');
  const T = P.find(p => p.name.toLowerCase() === d().bomb.carrier), C = P.find(p => p.name.toLowerCase() === ck); assert(T && C && tk, 'a T carrier and a CT');
  T.pose = at(M.siteGoals?.A || M.sites.A.slice(0, 2)); arenaApply(g, { type: 'plant', hold: true }, T.name, P, m.t); m.tick(DEFUSE.plantMs + 150); ok('planted', d().round.phase === 'planted');
  C.pose = { ...T.pose, x: T.pose.x + 2 }; T.pose = { ...T.pose, x: T.pose.x - 3 }; arenaApply(g, { type: 'defuse', hold: true }, C.name, P, m.t); m.tick(400);
  const hit = when => { try { combatApply(g, { type: 'hit', target: T.id, weapon: 'knife', zone: 'chest' }, C.name, P, C.id, when); return 'ok'; } catch (e) { return e.message; } };
  ok('mid-defuse: refused (b13)', /while defusing/.test(hit(m.t)), hit(m.t));
  arenaApply(g, { type: 'defuse', hold: false }, C.name, P, m.t); const end = m.t;
  ok('let go: the defuse ended on the host', !d().round.defuse);
  ok('a hit 40 ms after the end: refused "You can’t shoot right after defusing"', /right after defusing/.test(hit(end + 40)), hit(end + 40));
  m.tick(50); ok('…a host tick in between changes nothing (the end is remembered)', /right after defusing/.test(hit(end + 60)), hit(end + 60));
  const late = hit(end + DEFUSE_FIRE_DELAY_MS); ok('a hit 150 ms after the end is not refused for the defuse', !/defusing/.test(late), late);
  ok('the planter never was refused for it', !/defusing/.test((() => { try { combatApply(g, { type: 'hit', target: C.id, weapon: 'knife', zone: 'chest' }, T.name, P, T.id, end + 10); return 'ok'; } catch (e) { return e.message; } })())); }

// ── 6. (b15 review) The host's rules panel shows MR3 when no rules are set yet; a bot that just defused waits 150 ms too ──
{ const fs = await import('node:fs'), ui = fs.readFileSync(new URL('../dist/arena-ui.js', import.meta.url), 'utf8'), al = fs.readFileSync(new URL('../dist/arena-logic.js', import.meta.url), 'utf8');
  ok('host rules panel: no rules yet → DEFAULT_RULES (MR3 selected), never a "sudden" fallback', /A\.rulesNext \|\| d\?\.rules \|\| A\.rules \|\| DEFAULT_RULES/.test(ui) && /\(ru\.ot \|\| DEFAULT_RULES\.ot\) === v/.test(ui) && !/\(ru\.ot \|\| 'sudden'\)/.test(ui));
  const { noteDefuse, defuseEndedAgo } = await import('../dist/gd-bomb-rules.js'); const r = { defuse: { by: 'bot cy' } }; noteDefuse(r, 1000); r.defuse = null;
  ok('a bot\'s defuse end is remembered under its key (BOT Cy → bot cy)', defuseEndedAgo(r, 'BOT Cy', 1060) === 60 && defuseEndedAgo(r, 'Ann', 1060) === -1);
  ok('the bot loop holds a bot for DEFUSE_FIRE_DELAY_MS after its defuse ends', /defuseEndedAgo\(C\.d\.round, bot\.name, now\); if \(e >= 0 && e < DEFUSE_FIRE_DELAY_MS\) continue;/.test(al)); }

console.log(`PASS: gd-economy · ${n} checks (CS2 competitive cfg: first loss $1,900, streak capped at 4, plant bonus $600, overtime $10,000 capped, start screen MR3, spectators unpaid, the host's 150 ms after-defuse fire delay)`);
