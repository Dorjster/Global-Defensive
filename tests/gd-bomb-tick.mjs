// b15 bombtick — the planted C4 keeps ticking after the round ends (CS2). All CTs die after the plant: the round is won at
// once (T elimination, $3,250), but the bomb keeps its own 40 s timer; reaching 0 before the next round starts it goes off
// with its full blast (the wave, the map's D / R, kevlar, pushes on items). Its victims are dead going into the next round
// (gear lost, death drops made), saving players of either side can die, the kills credit nobody and the round's result and
// payout do not change. The next round clears the bomb only after that (it waits for the wave). A pause and a clock jump
// (shiftClock) hold it after the round's end too. Also the clients' one test (liveBomb) and the deciding round's
// scoreboard. Scripted rounds on the host (arena-logic.js arenaTick → arena-defuse.js defuseTick), freeze time 0.
//   node tests/gd-bomb-tick.mjs
import { liveBomb } from '../dist/gd-bomb-rules.js';
import { c4Raw, blastDoneAt, arriveAt, HU, C4_RANGE_K } from '../dist/gd-c4-blast.js';
import { weaponById } from '../dist/weapons-data.js';
const { startArena, arenaTick, arenaApply, shiftClock } = await import('../dist/arena-logic.js');
const { DEFUSE, nextRoundAt, liveBomb: liveBomb2 } = await import('../dist/arena-defuse.js');
const { hurt } = await import('../dist/combat-logic.js');
const { ARENA_MAPS } = await import('../dist/arena-maps.js');
const { ARENA } = await import('../dist/facility-layout.js');
let seed = 7; Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
let pass = 0, fail = 0; const ok = (name, c, info = '') => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + name + (info !== '' ? ' · ' + info : '')); };
const key = s => s.toLowerCase();

// ── The one test every computer reads (gd-bomb-rules.js liveBomb) ──
{ const P = { x: 0, z: 0, at: 0, explodeAt: 40000 };
  ok('liveBomb: planted → the bomb', liveBomb({ phase: 'planted', planted: P }) === P);
  ok('…round over by a T elimination win with it planted → still the bomb (ticking)', liveBomb({ phase: 'over', reason: 'elim', planted: P }) === P);
  ok('…over by a defuse → none', liveBomb({ phase: 'over', reason: 'defuse', planted: P }) === null);
  ok('…gone off (r.boom) → none, in the round or after its end', liveBomb({ phase: 'over', reason: 'bomb', planted: P, boom: { at: 1 } }) === null && liveBomb({ phase: 'over', reason: 'elim', planted: P, boom: { at: 1 } }) === null);
  ok('…nothing planted, live, freeze, warmup → none', liveBomb({ phase: 'over', reason: 'time', planted: null }) === null && liveBomb({ phase: 'live', planted: null }) === null && liveBomb({ phase: 'freeze', planted: null }) === null && liveBomb(null) === null);
  ok('arena-defuse.js re-exports the same test', liveBomb2 === liveBomb);
  const b = { at: 1000, D: 700 }; ok('blastDoneAt: the front past dust2\'s range (2450 HU ≈ 1060 ms) + a tick', Math.abs(blastDoneAt(b) - (arriveAt(1000, C4_RANGE_K * 700) + 50)) < 1e-9 && blastDoneAt(b) - 1000 > 1050 && blastDoneAt(b) - 1000 < 1150, (blastDoneAt(b) - 1000).toFixed(0) + ' ms');
  ok('nextRoundAt: 7 s after the end; a blast still on its way holds it until the wave has passed', nextRoundAt({ overAt: 0 }) === 7000 && nextRoundAt({ overAt: 0, boom: { at: 6900, D: 700 } }) === blastDoneAt({ at: 6900, D: 700 }) && nextRoundAt({ overAt: 0, boom: { at: 2000, D: 700 } }) === 7000); }

// ── On the host: a scripted round. Ann and Cid are T, Bob (and Dan) CT, freeze 0. ──
const M = ARENA_MAPS.dust2;
function round({ names = ['Ann', 'Bob', 'Cid'], rules = null } = {}) {
  let t = 1.8e12; const G = { levels: {} }; startArena(G, { map: 'dust2', kind: 'defuse', bots: 0, freezeS: 0, ...(rules ? { rules } : {}) }, t);
  const sp = M.t[0], fy = M.nav ? M.nav.floorAt(sp[0], sp[1]) || 0 : 0, P = names.map((nm, i) => ({ id: nm, name: nm, pose: { x: ARENA.cx + sp[0] + i * .1, y: fy + 9.7, z: ARENA.cz + sp[1], yaw: 0, fy } }));
  const tick = ms => { for (let i = 0; i < ms / 50; i++) { t += 50; arenaTick(G, P, .05, t); for (const p of P) { const s = G.combat.spawnTo?.[key(p.name)]; if (s && s.at !== p.seen) { p.seen = s.at; p.pose.x = s.x; p.pose.z = s.z; p.pose.y = (s.y ?? fy) + 9.7; p.pose.fy = p.pose.y - 9.7; } } } };
  const C = G.combat; tick(500);
  return { G, C, P, t: () => t, tick, jump: ms => { t += ms; arenaTick(G, P, .05, t); }, fy, at: (nm, dHU, b) => { const p = P.find(x => x.name === nm).pose; p.x = b.x + dHU * HU; p.z = b.z; p.y = b.y + 9.7; p.fy = b.y; } };
}
// Plant at Ann's feet (the host's own planted record, as defuseTick makes it), leaving `left` ms on the fuse.
function plant(S, left) { const C = S.C, d = C.d, r = d.round, a = S.P[0].pose; r.phase = 'planted'; r.planted = { x: a.x, y: a.fy, z: a.z, site: 'A', at: S.t() - (DEFUSE.bombMs - left), explodeAt: S.t() + left, by: 'ann' }; d.bomb.carrier = null; return r.planted; }
// The CTs die (Ann shoots them): the round's end, as the game makes it.
function killCTs(S, ...cts) { for (const nm of cts) hurt(S.G, 'Ann', nm, weaponById('pistol'), 500, 'head', S.t()); S.tick(50); }

{ const S = round(), C = S.C, d = C.d, r0 = d.round;
  ok('setup: Ann and Cid T, Bob CT, live at once (freeze 0)', d.teams.ann === 't' && d.teams.cid === 't' && d.teams.bob === 'ct' && r0.phase === 'live', JSON.stringify(d.teams) + ' ' + r0.phase);
  (S.G.arena.loadout.ann ??= {}).primary = 'ak'; S.G.arena.loadout.ann.secondary = 'pistol'; (C.armor ??= {}).ann = { kevlar: 100, helmet: true };
  (S.G.arena.loadout.cid ??= {}).primary = 'galil'; S.G.arena.loadout.cid.secondary = 'pistol';
  const b = plant(S, 5000); S.at('Ann', 200, b); S.at('Cid', 3000, b);   // Ann 200 HU from the bomb, Cid out of range (dust2: 2450 HU)
  const money0 = { ...d.money }, kills0 = JSON.stringify(C.kills); killCTs(S, 'Bob'); const r = d.round, endAt = r.overAt;
  ok('all CTs dead after the plant: the round ends at once as a T elimination win', r.phase === 'over' && r.winner === 't' && r.reason === 'elim' && d.score.t === 1, `${r.phase} ${r.winner} ${r.reason}`);
  ok('…the Ts are paid the elimination win ($3,250; Ann + $300 for her pistol kill)', d.money.ann - money0.ann === 3250 + 300 && d.money.cid - money0.cid === 3250, JSON.stringify({ ann: d.money.ann - money0.ann, cid: d.money.cid - money0.cid }));
  const money1 = { ...d.money }, kills1 = JSON.stringify(C.kills), score1 = JSON.stringify(d.score), hist1 = d.history.length;
  ok('…and the bomb still ticks (liveBomb), not gone off', liveBomb(r) === r.planted && !r.boom);
  S.tick(4000); ok('4 s later: still ticking, nobody hurt, the round still over (no new round yet)', !r.boom && d.round === r && (C.hp.ann ?? 100) === 100);
  S.tick(1100); ok('at 0 (5 s after the plant\'s 35 s, before the next round at +7 s): it goes off — r.boom at its own explodeAt', !!r.boom && r.boom.at === b.explodeAt && r.boom.D === 700, JSON.stringify(r.boom && { at: r.boom.at - b.explodeAt, D: r.boom.D }));
  ok('…the round\'s result unchanged (T, elim), score and history the same', r.reason === 'elim' && r.winner === 't' && JSON.stringify(d.score) === score1 && d.history.length === hist1);
  S.tick(300); const dn = C.down?.ann;
  ok('Ann (200 HU, 100 kevlar) killed by the full blast (dust2 D 700: ' + c4Raw(200 + 0, 700) + ' raw)', !!dn && dn.wid === 'c4', JSON.stringify(dn || C.hp));
  ok('…no kill credited, no money moved (the world: no credit, the payout unchanged)', JSON.stringify(C.kills) === kills1 && JSON.stringify(d.money) === JSON.stringify(money1), JSON.stringify({ kills: C.kills, money: d.money, money1 }));
  ok('…the kill feed: the C4 icon and the victim only', C.feed[0]?.wid === 'c4' && C.feed[0].world === 1 && key(C.feed[0].target) === 'ann');
  S.tick(100); const drop = C.ground.find(it => it.item === 'ak');
  ok('…her death drop is made (the AK-47 on the ground where she fell)', !!drop, JSON.stringify(C.ground.map(it => it.item)));
  S.tick(1200); ok('Cid (3000 HU, past dust2\'s 2450) untouched', (C.hp.cid ?? 100) === 100 && !C.down?.cid);
  ok('the next round has not started before the 7 s gap', d.round === r && S.t() < endAt + DEFUSE.overMs);
  S.tick(endAt + DEFUSE.overMs - S.t() + 100); const r2 = d.round;
  ok('the next round starts on time and clears the bomb (no planted, no boom)', r2 !== r && !r2.planted && !r2.boom && r2.phase === 'live' && d.n === 2, `${r2.phase} n ${d.n}`);
  ok('Ann (killed by the blast) is reset as any death: her AK-47 and armour gone, the T pistol', !S.G.arena.loadout.ann.primary && S.G.arena.loadout.ann.secondary === 'pistol' && !C.armor?.ann, JSON.stringify({ l: S.G.arena.loadout.ann, a: C.armor?.ann }));
  ok('Cid (survived, out of range) keeps his Galil', S.G.arena.loadout.cid.primary === 'galil');
  ok('…and the blast\'s kill is not in the next round (everyone alive again)', !C.down?.ann && !C.down?.cid && !C.down?.bob); }

// The bomb's 0 comes after the next round's start: the new round clears it, nothing goes off.
{ const S = round(), C = S.C, d = C.d; const b = plant(S, 9000); S.at('Ann', 100, b); killCTs(S, 'Bob'); const r = d.round, endAt = r.overAt;
  S.tick(endAt + DEFUSE.overMs - S.t() + 100); ok('fuse longer than the round-end gap: the next round starts at +7 s and clears the bomb', d.round !== r && !d.round.planted && !r.boom);
  S.tick(4000); ok('…nothing goes off later, nobody hurt', !d.round.boom && (C.hp.ann ?? 100) === 100 && !C.down?.ann); }

// A blast just before the next round: the next round waits for the wave to pass (CS2's damage lands, then the new round).
{ const S = round(), C = S.C, d = C.d; const b = plant(S, 6950); S.at('Ann', 2300, b); killCTs(S, 'Bob'); const r = d.round, endAt = r.overAt;
  S.tick(endAt + DEFUSE.overMs - S.t() + 20); ok('at +7 s (the bomb went off ≈ 50 ms before): the round is held for the wave', !!r.boom && d.round === r, JSON.stringify({ boom: r.boom?.at - endAt, now: S.t() - endAt }));
  ok('…r.nextAt (every HUD\'s countdown) moved to the wave\'s end', r.nextAt === blastDoneAt(r.boom) && r.nextAt > endAt + DEFUSE.overMs, (r.nextAt - endAt) + ' ms');
  S.tick(900); ok('Ann at 2300 HU is hurt as the front reaches her (~990 ms after the blast)', (C.hp.ann ?? 100) === 100 - c4Raw(2300, 700), C.hp.ann + ' (raw ' + c4Raw(2300, 700) + ')');
  S.tick(400); ok('…then the next round starts', d.round !== r && d.n === 2 && !d.round.boom); }

// Any other round end with a live bomb — the rule is the bomb's, not elimination's: saving players of BOTH sides are hit.
// (A CT still alive after a round's end: Dan, a second CT, kept alive by putting him back up after the end.)
{ const S = round({ names: ['Ann', 'Bob', 'Cid', 'Dan'] }), C = S.C, d = C.d; ok('setup: Bob and Dan CT', d.teams.bob === 'ct' && d.teams.dan === 'ct', JSON.stringify(d.teams));
  const b = plant(S, 3000); S.at('Ann', 2000, b); S.at('Dan', 150, b); hurt(S.G, 'Ann', 'Dan', weaponById('pistol'), 10, 'chest', S.t()); killCTs(S, 'Bob'); const r = d.round;
  ok('(Dan alive: the round goes on)', r.phase === 'planted');
  // the round's end with the bomb planted and Dan saving: Dan's hurt is restored, then the round ended as a T win
  delete C.down.dan; killCTs(S, 'Dan'); delete C.down.dan; C.hp.dan = 90; ok('round over (T elim) with a CT up and saving near the bomb', r.phase === 'over' && r.reason === 'elim' && !C.down.dan);
  S.tick(3300); ok('the bomb goes off: the saving CT (150 HU) dies to it', C.down?.dan?.wid === 'c4', JSON.stringify(C.down?.dan || C.hp));
  S.tick(700); ok('…and the T at 2000 HU takes a little (the front reaches her ≈ 845 ms after the blast)', (C.hp.ann ?? 100) < 100 && !C.down?.ann, C.hp.ann); }

// (review) The host stalls (a GC, a map built on the room's thread) across the bomb's 0 AND past the wave's end and the next
// round's start: one late tick. The blast still lands (next tick) before the next round clears it.
{ const S = round(), C = S.C, d = C.d; const b = plant(S, 3000); S.at('Ann', 100, b); killCTs(S, 'Bob'); const r = d.round, endAt = r.overAt;
  S.jump(endAt + DEFUSE.overMs - S.t() + 3000); ok('stall past the fuse, the wave and the 7 s gap: the bomb goes off, the round is not replaced in that tick', !!r.boom && r.boom.at === b.explodeAt && d.round === r, JSON.stringify({ boom: !!r.boom, same: d.round === r }));
  S.tick(50); ok('…next tick: the blast kills Ann (100 HU), then the next round starts', d.round !== r && d.n === 2 && !S.G.arena.loadout.ann?.primary && S.C.feed.some(f => f.wid === 'c4' && key(f.target) === 'ann'), JSON.stringify({ n: d.n, feed: S.C.feed.map(f => f.wid + ':' + f.target) })); }

// A pause in the round-end phase holds the bomb's timer (and the gap); resume shifts both.
{ const S = round(), C = S.C, d = C.d; const b = plant(S, 4000); S.at('Ann', 100, b); killCTs(S, 'Bob'); const r = d.round, ex0 = b.explodeAt, n0 = nextRoundAt(r);
  S.tick(1000); arenaApply(S.G, { type: 'pause', on: true }, 'Ann', S.P, S.t()); S.tick(10000);
  ok('paused after the round\'s end: no blast (10 s past the fuse), no new round', !r.boom && d.round === r && !C.down?.ann);
  arenaApply(S.G, { type: 'pause', on: false }, 'Ann', S.P, S.t());
  ok('resume: the bomb\'s explodeAt and the next round moved on by the pause', b.explodeAt - ex0 >= 10000 && nextRoundAt(r) - n0 === b.explodeAt - ex0, JSON.stringify({ ex: b.explodeAt - ex0, nx: nextRoundAt(r) - n0 }));
  S.tick(2900); ok('…3 s left after the resume: not yet', !r.boom);
  S.tick(300); ok('…then it goes off at the shifted time', !!r.boom && r.boom.at === b.explodeAt);
  S.tick(300); ok('…and kills Ann (100 HU)', C.down?.ann?.wid === 'c4'); }

// The host's clock jumps (sleep): shiftClock moves the bomb's timer after the round's end too — nothing goes off on waking.
{ const S = round(), C = S.C, d = C.d; const b = plant(S, 3000); S.at('Ann', 100, b); killCTs(S, 'Bob'); const r = d.round, ex0 = b.explodeAt, o0 = r.overAt;
  const now = S.t() + 60000; shiftClock(S.G, 60000, now); S.tick(60000 + 50);
  ok('a 60 s jump after the round\'s end: explodeAt and overAt shifted, no blast and no new round on waking', b.explodeAt - ex0 === 60000 && r.overAt - o0 === 60000 && !r.boom && d.round === r, JSON.stringify({ ex: b.explodeAt - ex0, boom: !!r.boom }));
  S.tick(3000); ok('…the bomb then goes off on its own (shifted) time', !!r.boom && r.boom.at === b.explodeAt); }

// A defuse ends the round: the bomb is done, nothing after.
{ const S = round(), C = S.C, d = C.d; const b = plant(S, 3000); S.at('Bob', 0, b); S.at('Ann', 100, b);
  d.round.defuse = { by: 'bob', start: S.t() - DEFUSE.kitMs + 10, ms: DEFUSE.kitMs, x: S.P[1].pose.x, z: S.P[1].pose.z, kit: true }; S.tick(100); const r = d.round;
  ok('defused: CT win, the bomb no longer ticks', r.reason === 'defuse' && liveBomb(r) === null);
  S.tick(4000); ok('…its old 0 passes: no blast', !r.boom && !C.down?.ann); }

// The deciding round: the bomb still goes off on the scoreboard, and the next match waits for its wave.
{ const S = round({ rules: { win: 2, roundS: 115, start: 800, max: 16000, ff: true, ot: 'sudden' } }), C = S.C, d = C.d;
  d.score.t = 1; const b = plant(S, 3000); S.at('Ann', 100, b); killCTs(S, 'Bob'); const r = d.round;
  ok('the T elimination win decides the match', !!d.matchOver && d.matchOver.winner === 't');
  S.tick(3300); ok('…the bomb still goes off on the scoreboard and kills Ann', !!r.boom && C.down?.ann?.wid === 'c4');
  const S2 = round({ rules: { win: 2, roundS: 115, start: 800, max: 16000, ff: true, ot: 'sudden' } }), d2 = S2.C.d; d2.score.t = 1; const b2 = plant(S2, DEFUSE.matchOverMs - 30); S2.at('Ann', 100, b2); killCTs(S2, 'Bob');
  const mo = d2.matchOver.at, r2 = d2.round; S2.tick(mo + DEFUSE.matchOverMs - S2.t() + 100);
  ok('a blast 30 ms before the next match: it waits for the wave', !!r2.boom && d2.round === r2 && d2.matchOver?.at === mo, JSON.stringify({ boom: !!r2.boom, same: d2.round === r2 }));
  S2.tick(1300); ok('…then the next match', S2.G.combat.d?.round !== r2 && !S2.G.combat.d?.matchOver, JSON.stringify({ mo: S2.G.combat.d?.matchOver })); }

// (review) A pause on the deciding round's scoreboard holds the scoreboard too (as it holds the round-end gap): the bomb,
// held by the pause, still goes off after the resume, and the next match comes the paused time later.
{ const S = round({ rules: { win: 2, roundS: 115, start: 800, max: 16000, ff: true, ot: 'sudden' } }), C = S.C, d = C.d;
  d.score.t = 1; const b = plant(S, 8000); S.at('Ann', 100, b); killCTs(S, 'Bob'); const r = d.round, mo = d.matchOver.at, ex0 = b.explodeAt;
  S.tick(2000); arenaApply(S.G, { type: 'pause', on: true }, 'Ann', S.P, S.t()); S.tick(20000);
  ok('paused on the scoreboard for 20 s (past its 12 s and the fuse): no blast, no next match', !r.boom && d.round === r && S.G.combat.d === d && !!d.matchOver, JSON.stringify({ boom: !!r.boom, same: S.G.combat.d === d }));
  arenaApply(S.G, { type: 'pause', on: false }, 'Ann', S.P, S.t());
  ok('…resume: the fuse and the scoreboard moved on by the pause; matchOver.at itself kept (the match report\'s key)', b.explodeAt - ex0 >= 20000 && d.matchOver.hold === b.explodeAt - ex0 && d.matchOver.at === mo, JSON.stringify({ ex: b.explodeAt - ex0, hold: d.matchOver.hold }));
  S.tick(6300); ok('…the bomb goes off on its shifted time, still on the scoreboard, and kills Ann', !!r.boom && r.boom.at === b.explodeAt && C.down?.ann?.wid === 'c4' && S.G.combat.d === d, JSON.stringify({ boom: !!r.boom, down: C.down?.ann }));
  S.tick(mo + DEFUSE.matchOverMs + d.matchOver.hold - S.t() - 200); ok('…the next match not before 12 s + the pause', S.G.combat.d === d && !!d.matchOver);
  S.tick(400); ok('…then the next match', !S.G.combat.d?.matchOver && S.G.combat.d?.round !== r, JSON.stringify({ mo: S.G.combat.d?.matchOver })); }

console.log(`\n${fail ? 'FAIL' : 'PASS'}: gd-bomb-tick · ${pass}/${pass + fail}`); process.exit(fail ? 1 : 0);
