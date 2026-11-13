// Global Defensive (Defuse): CS2's bot takeover, run by the host (arena-defuse.js takeover / releaseCtl).
//  · Dead in a live round, watching a living bot of your side: E ('takeover') plays on in its body. Refused (with a reason):
//    alive, another side's bot, a dead bot, a bot planting or defusing, one already controlled, a second takeover in the
//    round, a bot controlled before this round, the freeze, warmup, a paused match, the round's end, Deathmatch / practice.
//  · The body's exact state is yours: spot, look, HP, armour, its gun with its rounds (and its pistol), the bomb, a kit.
//  · The bot's AI stops: not simulated, not in the roster, nobody's target, counted once.
//  · Credit (b5, the user's rule): kills, damage, assists, the round report, MVP, the plant / defuse and every reward are
//    the BOT's while you control it — your own stats and money unchanged; buying refused; the kill feed names the bot.
//  · Your death in it: the bot is dead (the bot's death, not yours twice), its gear dropped by your body.
//  · Control ends at the next round (the bot keeps what you carried, you are back as yourself), on leaving (the bot goes
//    on from where you were), at halftime and on a rematch / map change.
//  · The host's move-spec on the controller: released 'back' (the bot plays on, HP / gear / bomb; no death, no drop); the
//    damage record (assists) goes back to the bot; move-spec on a bomb carrier drops the C4 where they stand.
//  · LAN: a client sees it through the real room (spawn order, d.ctl, the bot gone from the roster, back when it leaves).
//   node tests/gd-bot-takeover.mjs
import { spawn } from 'node:child_process'; import { mkdtempSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const { startArena, arenaApply, arenaTick, botRoster, rematch } = await import('../dist/arena-logic.js');
const { DEFUSE, matchStats, takeoverError, creditKey, defuseTick, roundReport, pairDamage, actState, readAct } = await import('../dist/arena-defuse.js');
const { hurt } = await import('../dist/combat-logic.js');
const { weaponById, MAX_HP } = await import('../dist/weapons-data.js');
const { ARENA_MAPS } = await import('../dist/arena-maps.js');
const { ARENA } = await import('../dist/facility-layout.js');
let seed = 7; Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
let fails = 0, n = 0; const ok = (c, m) => { n++; console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const key = s => s.toLowerCase(), HOST = { isHost: true };
const M = ARENA_MAPS.dust2, at = ([x, z]) => ({ x: ARENA.cx + x, y: 9.7 + (M.nav ? M.nav.floorAt(x, z) || 0 : 0), z: ARENA.cz + z, yaw: 0 });
const try_ = f => { try { return f(); } catch (e) { return { error: e.message }; } };
const AK = weaponById('ak');
function game({ bots = 4, lobby = false, freezeS = 2, kind = 'defuse', map = 'dust2', practice = null } = {}) { let t = 9e9; const G = { levels: {} };
  startArena(G, { map, kind, bots, freezeS, lobbyMs: lobby ? 60000 : 0, practice }, t);
  const P = []; const S = { G, P, get t() { return t; }, d: () => G.combat.d, C: () => G.combat,
    join(nm) { P.push({ id: nm, name: nm, pose: at(M.t[P.length % M.t.length]) }); return nm; },
    tick(ms) { for (let i = 0; i < ms / 50; i++) { t += 50; arenaTick(G, P, .05, t); for (const p of P) { const s = G.combat.spawnTo?.[key(p.name)]; if (s && Number.isFinite(s.x) && s.at !== p.seen) { p.seen = s.at; p.pose.x = s.x; p.pose.z = s.z; if (Number.isFinite(s.yaw)) p.pose.yaw = s.yaw; } } } },
    act(nm, a, perm = HOST) { return try_(() => arenaApply(G, a, nm, P, t, perm)); },
    side: nm => G.combat.d.teams[key(nm)], bot: k => G.arena.bots.find(b => key(b.name) === k),
    mates(nm) { const s = G.combat.d.teams[key(nm)]; return G.arena.bots.filter(b => G.combat.d.teams[key(b.name)] === s); },
    foes(nm) { const s = G.combat.d.teams[key(nm)]; return G.arena.bots.filter(b => { const x = G.combat.d.teams[key(b.name)]; return x !== s && (x === 't' || x === 'ct'); }); },
    kill(nm, by) { return hurt(G, by, nm, AK, 500, 'chest', t); },
    live() { this.tick(2200); if (G.combat.d.round.phase !== 'live') this.tick(1000); },
    endRound() { const r = G.combat.d.round; r.phase = 'over'; r.overAt = t - DEFUSE.overMs - 1; r.nextAt = t - 1; this.tick(100); } };
  return S; }
// A game with Ann dead in a live round and a living team mate bot to take.
function deadAnn(o = {}) { const S = game(o); S.join('Ann'); S.tick(200); S.live(); const foe = S.foes('Ann')[0]; S.kill('Ann', foe.name); S.tick(50); return { S, foe, mate: S.mates('Ann').find(b => !S.C().down[key(b.name)]) }; }

// ── refusals ──────────────────────────────────────────────────────────────────────────────────────────────────────────
{ const S = game(); S.join('Ann'); S.tick(200); const mate = S.mates('Ann')[0];
  ok(S.d().round.phase === 'freeze' && /round to start/.test(S.act('Ann', { type: 'takeover', bot: mate.name }).error || ''), 'freeze time: refused · ' + S.act('Ann', { type: 'takeover', bot: mate.name }).error);
  S.live(); ok(/while you are dead/.test(S.act('Ann', { type: 'takeover', bot: mate.name }).error || ''), 'alive: refused · ' + S.act('Ann', { type: 'takeover', bot: mate.name }).error); }
{ const S = game({ lobby: true }); S.join('Ann'); S.tick(200); const mate = S.mates('Ann')[0]; S.kill('Ann', S.foes('Ann')[0].name);
  ok(/warmup/i.test(S.act('Ann', { type: 'takeover', bot: mate.name }).error || ''), 'warmup: refused · ' + S.act('Ann', { type: 'takeover', bot: mate.name }).error); }
{ const S = game({ kind: 'dm', map: 'yard' }); S.join('Ann'); S.tick(200); const b = S.G.arena.bots[0]; S.kill('Ann', S.G.arena.bots[1].name);
  ok(/only in a Defuse match/.test(S.act('Ann', { type: 'takeover', bot: b.name }).error || ''), 'Deathmatch: refused · ' + S.act('Ann', { type: 'takeover', bot: b.name }).error); }
{ const S = game({ map: 'dust2', practice: {} }); S.join('Ann'); S.tick(200); const b = S.G.arena.bots[0];
  ok(/only in a Defuse match/.test(S.act('Ann', { type: 'takeover', bot: b.name }).error || ''), 'practice: refused · ' + S.act('Ann', { type: 'takeover', bot: b.name }).error); }
{ const { S, foe, mate } = deadAnn(); const tk = b => S.act('Ann', { type: 'takeover', bot: b.name }).error || '';
  ok(/your side/.test(tk(foe)), "another side's bot: refused · " + tk(foe));
  ok(/No such bot/.test(S.act('Ann', { type: 'takeover', bot: 'BOT Nobody' }).error || ''), 'an unknown bot: refused');
  const r = S.d().round; r.plant = { by: key(mate.name), start: S.t, x: mate.x, z: mate.z }; ok(/planting/.test(tk(mate)), 'a bot planting: refused · ' + tk(mate)); r.plant = null;
  r.defuse = { by: key(mate.name), start: S.t, ms: 10000, x: mate.x, z: mate.z }; ok(/defusing/.test(tk(mate)), 'a bot defusing: refused · ' + tk(mate)); r.defuse = null;
  S.d().paused = { at: S.t }; ok(/paused/.test(tk(mate)), 'a paused match: refused · ' + tk(mate)); S.d().paused = null;
  const ph = r.phase; r.phase = 'over'; ok(/round is over/.test(tk(mate)), 'after the round ends: refused · ' + tk(mate)); r.phase = ph;
  const dead = S.mates('Ann').find(b => b !== mate); if (dead) { S.kill(dead.name, foe.name); ok(/is dead/.test(tk(dead)), 'a dead bot: refused · ' + tk(dead)); }
  r.phase = 'planted'; r.planted = { x: 0, z: 0, y: 0, site: 'A', at: S.t, explodeAt: S.t + 40000, by: 'x' }; ok(!takeoverError(S.G, 'Ann', mate.name, S.P, S.t), 'after the plant: allowed (CS2: the round is still played)'); r.phase = 'live'; r.planted = null; }
{ // another person controls it; one takeover a round; a bot once a round
  const S = game({ bots: 4 }); S.join('Ann'); S.join('Bob'); S.tick(200); S.live(); const side = S.side('Ann'); if (S.side('Bob') !== side) { S.d().teams.bob = side; }
  const foe = S.foes('Ann')[0], [m1, m2] = S.mates('Ann'); S.kill('Ann', foe.name); S.kill('Bob', foe.name);
  ok(!S.act('Ann', { type: 'takeover', bot: m1.name }).error, 'Ann takes ' + m1.name);
  ok(/already controlled/.test(S.act('Bob', { type: 'takeover', bot: m1.name }).error || ''), 'Bob: that bot is already controlled · ' + S.act('Bob', { type: 'takeover', bot: m1.name }).error);
  ok(/already control/.test(S.act('Ann', { type: 'takeover', bot: m2?.name || m1.name }).error || ''), 'Ann: one bot at a time');
  S.kill('Ann', foe.name);   // Ann dies in it
  ok(/One bot takeover a round/.test(S.act('Ann', { type: 'takeover', bot: m2?.name || m1.name }).error || ''), 'Ann again in the same round: refused (CS2: once a round) · ' + S.act('Ann', { type: 'takeover', bot: m2?.name || m1.name }).error);
  ok(/is dead|already controlled this round/.test(S.act('Bob', { type: 'takeover', bot: m1.name }).error || ''), 'Bob: the bot that died controlled is done for the round'); }

// ── the takeover: exact state, AI stops ───────────────────────────────────────────────────────────────────────────────
{ const { S, foe, mate } = deadAnn(); const C = S.C(), d = S.d(), bk = key(mate.name), side = S.side('Ann');
  // give the bot a state of its own to carry over
  mate.weapon = side === 't' ? 'ak' : 'm4'; mate.ammo = 17; mate.reserve = 61; C.hp[bk] = 63; C.armor[bk] = { kevlar: 71, helmet: true }; mate.yaw = 1.25; mate.pitch = -.2;
  if (side === 't') d.bomb.carrier = bk; else d.kits[bk] = true;
  const before = { x: mate.x, z: mate.z, y: mate.y, shot: mate.shotN }, money = { ann: d.money.ann, bot: d.money[bk] };
  const res = S.act('Ann', { type: 'takeover', bot: mate.name });
  ok(/You control/.test(res), 'Ann (dead, watching ' + mate.name + ') takes control · ' + JSON.stringify(res));
  const sp = C.spawnTo.ann, l = S.G.arena.loadout.ann;
  ok(!C.down.ann && sp.x === before.x && sp.z === before.z && (sp.y ?? null) === (Number.isFinite(before.y) ? before.y : null) && Math.abs(sp.yaw - 1.25) < 1e-3 && Math.abs(sp.pitch + .2) < 1e-3 && sp.bot === mate.name, 'alive again, sent to the bot’s exact spot and look (spawn order: x, z, feet, yaw, pitch) · ' + JSON.stringify(sp));
  ok(C.hp.ann === 63 && C.armor.ann?.kevlar === 71 && C.armor.ann?.helmet === true, 'its HP and armour (helmet) · ' + C.hp.ann + ' ' + JSON.stringify(C.armor.ann));
  ok(l.primary === mate.weapon && l.secondary && weaponById(l.secondary).kind === 'pistol' && JSON.stringify(C.ammo.ann[mate.weapon]) === '[17,61]', 'its gun with its exact rounds, and its pistol · ' + JSON.stringify(l) + ' ' + JSON.stringify(C.ammo.ann));
  ok(side === 't' ? d.bomb.carrier === 'ann' : d.kits.ann === true, side === 't' ? 'the bomb it carried is Ann’s' : 'the kit it carried is Ann’s');
  ok(d.ctl?.ann?.b === bk && d.ctl.ann.n === mate.name && d.round.tk?.ann === bk, 'd.ctl / round.tk name it (sent to every page)');
  ok(d.money.ann === money.ann && d.money[bk] === money.bot, 'nobody’s money moved');
  S.P[0].pose.x = sp.x; S.P[0].pose.z = sp.z; S.tick(2000);
  ok(mate.x === before.x && mate.z === before.z && mate.shotN === before.shot, 'the bot’s AI stops: it neither moves nor shoots');
  ok(!botRoster(S.G).some(r => r.name === mate.name), 'it is not in the roster (not drawn, not hit) — Ann is the body');
  ok(/Already down/.test(hurt(S.G, foe.name, mate.name, AK, 30, 'chest', S.t).message), 'a hit on the parked bot does nothing');
  ok(/No buying/.test(S.act('Ann', { type: 'buy-armor', kind: 'vest' }).error || ''), 'buying refused while controlling · ' + S.act('Ann', { type: 'buy-armor', kind: 'vest' }).error);
  // credit (b5): everything done in the bot is the bot's
  const foeK = key(foe.name), m0 = d.money.ann, mb = d.money[bk], k0 = C.kills.ann || 0, kb0 = C.kills[bk] || 0, msA0 = [...(matchStats(S.G)?.p.ann || [0, 0, 0, 0, 0, 0])], msB0 = [...(matchStats(S.G)?.p[bk] || [0, 0, 0, 0, 0, 0])];
  ok(creditKey(d, 'ann') === bk && creditKey(d, bk) === bk && creditKey(d, foeK) === foeK, 'creditKey: the controller → the bot; anyone else → themselves');
  const hr = hurt(S.G, 'Ann', foe.name, AK, 30, 'chest', S.t); const rep0 = roundReport(S.G);
  ok(hr.dmg === 30 && rep0[bk]?.d === 30 && !rep0.ann?.d && rep0[foeK]?.f?.[0]?.[0] === bk && pairDamage(S.G, 'ann', foeK)[0] === 30 && pairDamage(S.G, bk, foeK)[0] === 30, 'damage dealt in the bot: the bot’s round report (and the foe’s “taken from” names the bot) · ' + JSON.stringify(rep0[bk]));
  ok(C.dmg?.[foeK]?.[bk] === 30 && !C.dmg?.[foeK]?.ann, 'the assist record names the bot');
  const kr = hurt(S.G, 'Ann', foe.name, AK, 500, 'head', S.t);
  const ms = matchStats(S.G), f = C.feed[0];
  ok(kr.down && C.kills[bk] === kb0 + 1 && (C.kills.ann || 0) === k0, 'the kill is the bot’s (combat kills), not Ann’s · bot ' + C.kills[bk] + ' Ann ' + (C.kills.ann || 0));
  ok(ms.p[bk][0] === msB0[0] + 1 && (ms.p.ann?.[0] || 0) === msA0[0] && ms.p[bk][4] === msB0[4] + 1 && ms.p[bk][5] >= msB0[5] + 30 && (ms.p.ann?.[5] || 0) === msA0[5], 'match stats: kill, head-shot kill, damage on the bot; Ann’s row unchanged · ' + JSON.stringify({ bot: ms.p[bk], ann: ms.p.ann }));
  ok(d.money[bk] === Math.min(d.rules.max, mb + AK.reward) && d.money.ann === m0, 'the kill money goes into the bot’s wallet; Ann’s untouched · bot +' + (d.money[bk] - mb));
  ok(f.by === mate.name && !f.bb && f.target === foe.name, 'kill feed: the bot’s name (its skulls), not Ann’s · ' + JSON.stringify({ by: f.by, bb: f.bb }));
  ok(d.round.rk?.[bk] === 1 && !d.round.rk?.ann && (d.round.kc?.[bk] || '').length === 2, 'the round’s tally (kill cards, team-counter skulls, MVP) is the bot’s');
  ok(C.down[foeK]?.by === 'Ann', 'the victim’s death cam still follows the body that fired (down.by)');
  // Ann dies in the bot
  const dA = C.deaths.ann || 0, dB = C.deaths[bk] || 0, msD = { ann: ms.p.ann?.[2] || 0, bot: ms.p[bk]?.[2] || 0 }, alive2 = S.foes('Ann').find(b => !C.down[key(b.name)]);
  const pos = { x: S.P[0].pose.x, z: S.P[0].pose.z }, gun = mate.weapon; hurt(S.G, alive2.name, 'Ann', AK, 500, 'chest', S.t); const f2 = C.feed[0];
  ok(C.down.ann && C.down[bk] && !d.ctl, 'dying in it: control ends, the bot is dead for the round');
  ok(C.deaths.ann === dA && C.deaths[bk] === dB + 1 && (matchStats(S.G).p.ann?.[2] || 0) === msD.ann && matchStats(S.G).p[bk][2] === msD.bot + 1, 'it is the bot’s death (Ann already died this round)');
  ok(f2.target === 'Ann' && f2.tb === mate.name, "kill feed: '… Ann (" + mate.name + ")'");
  S.tick(100);
  ok(C.ground.some(it => it.item === gun && Math.hypot(it.x - pos.x, it.z - pos.z) < 30) &&   /* (b11 DROP: thrown from the hands as a G drop — CS2's death drop) */ (side !== 't' || C.ground.some(it => it.item === 'c4')), 'the gear drops where Ann fell (once)' + (side === 't' ? ' — the bomb too' : ''));
  ok(!mate.weapon && C.ground.filter(it => it.item === gun).length === 1 && !C.ground.some(it => it.by === mate.name) && !botRoster(S.G).some(r => r.name === mate.name), 'nothing doubled; the dead bot stays out of the roster this round');
  S.endRound(); ok(!C.down[bk] && botRoster(S.G).some(r => r.name === mate.name) && !mate.ctl, 'next round: the bot is back, playing'); }

// ── the round's end: the bot gets the body back; Ann is herself ───────────────────────────────────────────────────────
{ const { S, mate } = deadAnn(); const C = S.C(), d = S.d(), bk = key(mate.name), side = S.side('Ann'); mate.weapon = side === 't' ? 'galil' : 'famas'; mate.ammo = 9; mate.reserve = 40;
  const mAnn = d.money.ann; S.act('Ann', { type: 'takeover', bot: mate.name }); S.tick(100); C.ammo.ann[mate.weapon] = [5, 30]; C.armor.ann = { kevlar: 40, helmet: false };
  const sp0 = C.spawnTo.ann.at; S.endRound();
  ok(!d.ctl && !mate.ctl && !C.down[bk], 'the next round: control has ended');
  ok(mate.weapon === (side === 't' ? 'galil' : 'famas') && mate.ammo === weaponById(mate.weapon).mag, 'the bot survived: it keeps the gun Ann carried (full again for the round, as every survivor)');
  ok(C.armor[bk]?.kevlar === 40, 'and the armour Ann had left');
  const l = S.G.arena.loadout.ann; ok(!l.primary && weaponById(l.secondary)?.kind === 'pistol' && !C.armor.ann, 'Ann is back as herself, dead last round: her side’s pistol only · ' + JSON.stringify(l));
  ok(C.spawnTo.ann.at !== sp0 && !C.spawnTo.ann.bot && !C.down.ann, 'Ann respawns at her own spawn');
  ok(d.money.ann >= mAnn && d.money[bk] !== undefined, 'Ann’s money is hers (the round’s team money only)'); }

// ── leaving while in control: the bot plays on from there ─────────────────────────────────────────────────────────────
{ const { S, mate } = deadAnn(); const C = S.C(), d = S.d(), bk = key(mate.name);
  S.act('Ann', { type: 'takeover', bot: mate.name }); S.tick(100); S.P[0].pose.x += 3; S.P[0].pose.z += 2; S.tick(100); const there = { x: S.P[0].pose.x, z: S.P[0].pose.z }, hp = C.hp.ann;
  S.P.splice(0, 1); S.tick(50);
  ok(!d.ctl && !mate.ctl && !C.down[bk], 'Ann leaves: control ends, the bot is alive (CS:GO: it takes over again)');
  ok(Math.hypot(mate.x - there.x, mate.z - there.z) < .01 && C.hp[bk] === hp, 'where Ann left it, with her HP');
  ok(C.down.ann && botRoster(S.G).some(r => r.name === mate.name), 'Ann is dead again; the bot is back in the roster');
  const x0 = mate.x; S.tick(3000); ok(mate.x !== x0 || mate.target || C.down[bk], 'its AI runs again'); }

// ── halftime and a rematch ────────────────────────────────────────────────────────────────────────────────────────────
{ const { S, mate } = deadAnn(); const d = S.d(), bk = key(mate.name), side = S.side('Ann'); S.act('Ann', { type: 'takeover', bot: mate.name }); S.tick(100);
  d.n = (d.rules.win - 1); S.endRound();
  ok(!d.ctl && !mate.ctl && S.side('Ann') !== side && S.side(mate.name) !== side, 'halftime: control ends, both swap sides');
  S.tick(200); S.live(); S.kill('Ann', S.foes('Ann')[0].name); const m2 = S.mates('Ann').find(b => !S.C().down[key(b.name)]);
  ok(!!m2 && !S.act('Ann', { type: 'takeover', bot: m2.name }).error, 'a new round: Ann may take a bot again');
  S.act('Ann', { type: 'restart' }); const d2 = S.d();
  ok(!d2.ctl && S.G.arena.bots.every(b => !b.ctl && !b.ctlGone), 'a rematch: nobody controls anything'); }
{ const { S, mate } = deadAnn(); S.act('Ann', { type: 'takeover', bot: mate.name }); S.act('Ann', { type: 'change-map', map: 'mirage' });
  ok(!S.d().ctl && S.G.arena.bots.every(b => !b.ctl), 'a map change: nobody controls anything'); }

// ── the host moves the controller to spectator: the body goes back to the bot (never its death) ─────────────────────────
{ const { S, foe, mate } = deadAnn(); const C = S.C(), d = S.d(), bk = key(mate.name), side = S.side('Ann'), fk = key(foe.name);
  mate.weapon = side === 't' ? 'ak' : 'm4'; mate.ammo = 17; mate.reserve = 61; if (side === 't') d.bomb.carrier = bk; else d.kits[bk] = true;
  (C.dmg ??= {})[bk] = { [fk]: 40 };
  S.act('Ann', { type: 'takeover', bot: mate.name }); S.tick(100); S.P[0].pose.x += 2; S.tick(100); C.hp.ann = 58; C.ammo.ann[mate.weapon] = [11, 44];
  ok(C.dmg.ann?.[fk] === 40 && !C.dmg[bk], 'takeover: who hurt the body is on Ann (her assists)');
  const there = { x: S.P[0].pose.x, z: S.P[0].pose.z }, dB = C.deaths[bk] || 0, g0 = C.ground.length;
  const res = S.act('Ann', { type: 'move-spec', name: 'Ann' }), at0 = { x: mate.x, z: mate.z, w: mate.weapon, a: mate.ammo, r: mate.reserve, hp: C.hp[bk] }; S.tick(100);
  ok(/spectator/.test(res) && S.side('Ann') === 'spec' && C.down.ann?.weapon === 'spectating', "move-spec on Ann while she controls a bot: she is a spectator · " + JSON.stringify(res));
  ok(!d.ctl && !mate.ctl && !mate.ctlGone && !mate.dead && !C.down[bk] && (C.deaths[bk] || 0) === dB && botRoster(S.G).some(r => r.name === mate.name), 'the bot is not killed: control released, alive, no death counted, back in the roster');
  ok(at0.w === (side === 't' ? 'ak' : 'm4') && at0.a === 11 && at0.r === 44 && at0.hp === 58 && Math.hypot(at0.x - there.x, at0.z - there.z) < .01, 'it plays on where Ann was, with her HP and the gun’s rounds · ' + JSON.stringify(at0));
  ok(side === 't' ? d.bomb.carrier === bk : d.kits[bk] === true, side === 't' ? 'the bomb stays with the bot' : 'the kit stays with the bot');
  ok(!C.ground.slice(g0).some(it => it.item === mate.weapon || it.item === 'c4'), 'nothing dropped (no death drop)');
  ok(C.dmg[bk]?.[fk] === 40 && !C.dmg.ann, 'the damage record is the bot’s again (assists if it dies later)'); }
{ // the tick's own check: a 'spectating' down record or a side change ends control 'back' — before the death branch
  const { S, mate } = deadAnn(); const C = S.C(), d = S.d(), bk = key(mate.name); S.act('Ann', { type: 'takeover', bot: mate.name }); S.tick(100);
  d.teams.ann = 'spec'; C.down.ann = { until: 4e15, by: '', weapon: 'spectating' }; S.tick(50);
  ok(!d.ctl && !mate.ctlGone && !C.down[bk] && mate.weapon, 'a spectating record on the controller: released back, the bot alive with its gun'); }
{ // leaving in the bot: the damage record goes back with it too
  const { S, foe, mate } = deadAnn(); const C = S.C(), bk = key(mate.name), fk = key(foe.name); (C.dmg ??= {})[bk] = { [fk]: 25 };
  S.act('Ann', { type: 'takeover', bot: mate.name }); S.tick(100); S.P.splice(0, 1); S.tick(50);
  ok(!S.d().ctl && C.dmg[bk]?.[fk] === 25 && !C.dmg.ann, 'Ann leaves: who hurt the body is the bot’s again'); }

// ── move-spec on a bomb carrier: the bomb drops where they stand (before: it vanished for the round) ─────────────────────
{ const S = game(); S.join('Ann'); S.tick(200); S.live(); const C = S.C(), d = S.d(); d.teams.ann = 't'; d.bomb.carrier = 'ann'; const pp = { x: S.P[0].pose.x, z: S.P[0].pose.z };
  S.act('Ann', { type: 'move-spec', name: 'Ann' }); const c4 = C.ground.find(it => it.item === 'c4');
  ok(d.bomb.carrier === null && c4 && Math.hypot(c4.x - pp.x, c4.z - pp.z) < 6 && c4.team === 't' && c4.fly?.q === 1, 'move-spec on the carrier: C4 on the ground where she stood (a quiet toss, the T side’s) · ' + JSON.stringify(c4 && { x: c4.x - pp.x, z: c4.z - pp.z, team: c4.team }));
  S.tick(200); ok(C.ground.filter(it => it.item === 'c4').length === 1, 'only one C4 (the death-drop pass adds none)'); }
{ const S = game(); S.join('Ann'); S.tick(200); S.live(); const C = S.C(), d = S.d(), b = S.G.arena.bots.find(x => d.teams[key(x.name)] === 't'); d.bomb.carrier = key(b.name);
  S.act('Ann', { type: 'move-spec', name: b.name }); const c4 = C.ground.find(it => it.item === 'c4');
  ok(d.bomb.carrier === null && c4 && Math.hypot(c4.x - b.x, c4.z - b.z) < .01, 'move-spec on a carrying bot: the C4 at its feet'); }

// ── b5: the plant / defuse, MVP and damage taken in a controlled bot are the bot's ─────────────────────────────────────
for (const want of ['t', 'ct']) { const S = game(); S.join('Ann'); S.tick(200); S.d().teams.ann = want; S.live(); const foe = S.foes('Ann')[0]; S.kill('Ann', foe.name); S.tick(50); const mate = S.mates('Ann').find(b => !S.C().down[key(b.name)]);
  const C = S.C(), d = S.d(), r = d.round, bk = key(mate.name), side = S.side('Ann'), fk = key(foe.name);
  S.act('Ann', { type: 'takeover', bot: mate.name }); S.tick(50); const pose = S.P[0].pose, m0 = { ann: d.money.ann, bot: d.money[bk] };
  const posOf = k => k === 'ann' ? pose : null, hooks = { hurtAll() {}, posOf };
  // taken: a foe's hit on the controlled body goes in the report as damage taken by the bot
  hurt(S.G, foe.name, 'Ann', AK, 20, 'chest', S.t); const rep = roundReport(S.G);
  ok(rep[bk]?.t === 20 && rep.ann?.t === 100 && rep[fk]?.g?.some(x => x[0] === bk && x[1] === 20), 'damage taken in the bot is the bot’s (round report) · ' + JSON.stringify(rep[bk]));
  if (side === 't') { const M2 = ARENA_MAPS[S.G.arena.map], g = M2.siteGoals?.A || M2.sites.A.slice(0, 2), p = at(g); Object.assign(pose, p); d.bomb.carrier = 'ann';
    const res = S.act('Ann', { type: 'plant', hold: true }); const st = readAct(actState(), r, S.t + 1600);
    ok(/Planting/.test(res) && r.plant?.ms === DEFUSE.plantMs && st.kind === 'plant' && st.by === 'ann' && Math.abs(st.left - (DEFUSE.plantMs - 1600)) < 1 && Math.abs(st.frac - 1600 / DEFUSE.plantMs) < 1e-9, 'readAct: the plant in progress — by, duration 3.2 s, time left · ' + JSON.stringify(st));
    let t = S.t; for (let i = 0; i < 70 && r.phase !== 'planted'; i++) { t += 50; defuseTick(S.G, S.P, t, hooks); }
    ok(r.phase === 'planted' && r.planted.by === 'ann' && r.planted.cr === bk && d.money[bk] === Math.min(d.rules.max, m0.bot + 300) && d.money.ann === m0.ann, 'the plant: its $300 into the bot’s wallet, credited to the bot (planted.cr) · ' + JSON.stringify({ cr: r.planted?.cr, bot: d.money[bk] - m0.bot }));
    const st2 = readAct(actState(), r, r.planted.at + 1000); ok(st2.kind === null && Math.abs(st2.bombLeft - (DEFUSE.bombMs - 1000)) < 1, 'readAct after the plant: nothing in progress; the bomb’s time left · ' + st2.bombLeft);
    defuseTick(S.G, S.P, r.planted.explodeAt + 1, hooks); ok(r.phase === 'over' && r.mvp?.k === bk && r.mvp.why === 'plant', 'the bomb goes off: the MVP is the bot · ' + JSON.stringify(r.mvp)); }
  else { const M2 = ARENA_MAPS[S.G.arena.map], g = M2.siteGoals?.A || M2.sites.A.slice(0, 2), p = at(g); Object.assign(pose, p); d.kits.ann = true;
    r.phase = 'planted'; r.planted = { x: p.x + 2, z: p.z, y: p.y - 9.7, site: 'A', at: S.t, explodeAt: S.t + 6000, by: fk };
    const res = S.act('Ann', { type: 'defuse', hold: true }); const st = readAct(actState(), r, S.t + 1000);
    ok(/Defusing with kit/.test(res) && r.defuse?.kit === true && st.kind === 'defuse' && st.kit && st.ms === DEFUSE.kitMs && Math.abs(st.left - 4000) < 1 && !st.late, 'readAct: the defuse in progress — kit, 5 s, time left · ' + JSON.stringify(st));
    let t = S.t; for (let i = 0; i < 120 && r.phase === 'planted'; i++) { t += 50; defuseTick(S.G, S.P, t, hooks); }
    ok(r.phase === 'over' && r.reason === 'defuse' && r.mvp?.k === bk && r.mvp.why === 'defuse', 'the defuse: the MVP is the bot · ' + JSON.stringify(r.mvp));
    ok(d.money.ann === Math.min(d.rules.max, m0.ann + 3500), 'Ann gets only the team’s round win money · +' + (d.money.ann - m0.ann)); ok(d.money[bk] === Math.min(d.rules.max, m0.bot + 300 + 3500), 'the defuse award ($300) goes to the bot, on top of its win money · +' + (d.money[bk] - m0.bot)); }
  const sum = matchStats(S.G).sum; ok(sum?.[bk]?.t === 20 && sum.ann?.t === 100, 'the after-round damage panel (match stats sum): the 20 taken in the bot are the bot’s; Ann keeps only her own death’s 100 · ' + JSON.stringify({ bot: sum?.[bk], ann: sum?.ann })); }
{ // readAct: a late defuse (no kit, 10 s, 6 s left on the bomb) is red; a bot's record without ms gets the rule's time
  const r = { phase: 'planted', planted: { explodeAt: 6000 }, defuse: { by: 'x', start: 0 } }, st = readAct(actState(), r, 2000);
  ok(st.kind === 'defuse' && st.ms === DEFUSE.defuseMs && st.late && Math.abs(st.left - 8000) < 1 && Math.abs(st.bombLeft - 4000) < 1, 'readAct: a defuse that cannot finish is late (CS2’s red bar) · ' + JSON.stringify(st));
  const r2 = { phase: 'live', plant: { by: 'b', start: 1000 } }, s2 = readAct(st, r2, 1000 + DEFUSE.plantMs + 50); ok(s2 === st && s2.kind === 'plant' && s2.left === 0 && s2.frac === 1, 'readAct reuses its object; a bot plant without ms: 3.2 s');
  ok(DEFUSE.plantMs === 3200 && DEFUSE.defuseMs === 10000 && DEFUSE.kitMs === 5000 && DEFUSE.bombMs === 40000, 'CS2 timings: plant 3.2 s, defuse 10 s / 5 s with a kit, C4 40 s'); }

// ── LAN: through the real room ────────────────────────────────────────────────────────────────────────────────────────
{ const CODE = 'TKTEST';
  const server = spawn(process.execPath, ['lan/server.mjs'], { env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: CODE, HOST_KEY: 'k', CAMPAIGN_SAVE: path.join(mkdtempSync(path.join(os.tmpdir(), 'tk-')), 's.json') }, stdio: ['ignore', 'pipe', 'pipe'] });
  process.on('exit', () => { try { server.kill(); } catch {} });
  const sleep = ms => new Promise(r => setTimeout(r, ms)), until = async (f, ms = 8000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (f()) return true; await sleep(50); } return !!f(); };
  try {
    const base = await new Promise((r, j) => { const t = setTimeout(() => j(Error('no server')), 30000); server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) { clearTimeout(t); r('http://127.0.0.1:' + m[1]); } }); });
    const gameOf = w => { const o = w?.operations; return o ? { mode: o.mode, arena: o.arena, combat: o.combat } : null; };
    async function player(name, host = false) {
      const j = await (await fetch(base + '/api/join', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, code: CODE, ...(host ? { hostKey: 'k' } : {}) }) })).json(); if (!j.token) return { error: j.error || 'no token' };
      const P = { name: j.name, world: j.world, revision: j.revision, combat: gameOf(j.world)?.combat || null, players: j.players || [], ac: new AbortController(), alive: true, at: null, arev: j.arev || 0 };
      P.gd = x => { const o = P.world?.operations; if (x.arena && o && (x.arev || 0) > P.arev) { P.arev = x.arev; o.arena = x.arena; } delete x.arena; delete x.loadout; if (!P.combat || (x.rev || 0) >= (P.combat.rev || 0)) P.combat = x; };
      const H = { 'content-type': 'application/json', 'x-player-token': j.token };
      fetch(base + '/api/events?token=' + j.token, { signal: P.ac.signal }).then(async res => { const rd = res.body.getReader(), dec = new TextDecoder(); let buf = '';
        for (;;) { const { value, done } = await rd.read(); if (done) break; buf += dec.decode(value, { stream: true }); let i;
          while ((i = buf.indexOf('\n\n')) >= 0) { const chunk = buf.slice(0, i); buf = buf.slice(i + 2); const ev = /event: (\w+)/.exec(chunk)?.[1], data = /data: (.*)/s.exec(chunk)?.[1]; if (!ev || !data) continue;
            try { const x = JSON.parse(data); if (ev === 'world') { P.world = x.world; P.revision = x.revision; if (gameOf(x.world)?.combat) P.combat = gameOf(x.world).combat; } else if (ev === 'combat') P.gd(x); else if (ev === 'players') P.players = x; } catch {} } } }).catch(() => {});
      (async () => { while (P.alive) { const g = gameOf(P.world), s = P.combat?.spawnTo?.[P.name.toLowerCase()], Mp = ARENA_MAPS[g?.arena?.map];
          if (g?.mode === 'arena' && Mp) { if (s && s.at !== P.spawnAt) { P.spawnAt = s.at; P.at = { x: s.x, y: (s.y ?? 0) + 9.7, z: s.z, yaw: Number.isFinite(s.yaw) ? s.yaw : 0 }; } if (!P.at && Mp.t?.[0]) P.at = { x: ARENA.cx + Mp.t[0][0], y: 9.7 + (Mp.nav?.floorAt(Mp.t[0][0], Mp.t[0][1]) || 0), z: ARENA.cz + Mp.t[0][1], yaw: 0 };
            if (P.at) await fetch(base + '/api/pose', { method: 'POST', headers: H, body: JSON.stringify({ pose: { ...P.at } }) }).catch(() => {}); }
          await sleep(100); } })();
      P.act = async a => { const r = await (await fetch(base + '/api/action', { method: 'POST', headers: H, body: JSON.stringify({ revision: P.revision, action: a }) })).json().catch(e => ({ error: e.message })); if (r.gd) P.gd(r.gd); return r; };
      P.leave = async () => { P.alive = false; await fetch(base + '/api/leave?token=' + j.token, { method: 'POST' }).catch(() => {}); P.ac.abort(); };
      return P; }
    const host = await player('Host', true); ok(!host.error, 'LAN: the host joins the room');
    await host.act({ type: 'engineering', action: { type: 'mode', mode: 'arena', kind: 'defuse', map: 'dust2', bots: 3, difficulty: 'easy', freeze: 0 } });
    ok(await until(() => host.combat?.d?.round?.phase === 'live'), 'LAN: Defuse on Dust II with 3 bots, live');
    await until(() => host.combat?.d && Date.now() - (host.combat.d.round?.at || Date.now()) > 9000, 15000);   // past a round's first seconds: a joiner watches
    const bo = await player('Bo'); ok(!bo.error, 'LAN: Bo joins mid-round');
    ok(await until(() => bo.combat?.down?.bo && bo.combat?.d?.teams?.bo), 'LAN: Bo is dead (watching) on a side · ' + JSON.stringify(bo.combat?.down?.bo));
    const side = bo.combat.d.teams.bo, mate = (gameOf(bo.world)?.arena?.bots || []).find(b => bo.combat.d.teams[b.name.toLowerCase()] === side && !bo.combat.down?.[b.name.toLowerCase()]);
    const r = mate ? await bo.act({ type: 'arena', action: { type: 'takeover', bot: mate.name, round: bo.combat.d.round.id } }) : { error: 'no living team mate bot' };
    ok(/You control/.test(r.result || ''), 'LAN: Bo asks the host · ' + (r.result || r.error));
    ok(await until(() => bo.combat?.d?.ctl?.bo?.n === mate.name && !bo.combat.down?.bo && bo.combat.spawnTo?.bo?.bot === mate.name), 'LAN: Bo’s page sees it — alive, d.ctl, a spawn order into the bot');
    ok(await until(() => !host.players.some(p => p.name === mate.name) && host.players.some(p => p.name === 'Bo')), 'LAN: the bot leaves the roster on every page; Bo’s body is it');
    const sp = bo.combat.spawnTo.bo; ok(await until(() => { const q = host.players.find(p => p.name === 'Bo')?.pose; return q && Math.hypot(q.x - sp.x, q.z - sp.z) < .5; }, 4000), 'LAN: everyone sees Bo where the bot stood (the room let the jump through)');
    const late = await bo.act({ type: 'arena', action: { type: 'takeover', bot: mate.name, round: 'old.1' } }); ok(/round has ended/.test(late.error || ''), 'LAN: a takeover from an ended round is refused · ' + late.error);
    await bo.leave(); ok(await until(() => !host.combat?.d?.ctl && host.players.some(p => p.name === mate.name), 15000), 'LAN: Bo leaves → the bot plays on (back in the roster)');
    await host.leave();
  } catch (e) { ok(false, 'LAN: no crash · ' + e.stack?.split('\n').slice(0, 3).join(' | ')); }
  server.kill(); }

console.log((fails ? 'FAIL' : 'PASS') + ': Global Defensive bot takeover · ' + (n - fails) + '/' + n);
process.exit(fails ? 1 : 0);
