// Global Defensive (Defuse): CS2's team select and the host's Bot teams.
//  · A person entering a Defuse match started from the start screen (arena.teamSelect) is put on NO side: unassigned,
//    a spectator, until they pick in the M menu — which opens by itself on entering (gd-team-loadout.js teamPickDue: on
//    the first join, every new match, rematch and map change; never in Practice or Deathmatch; bots have no page). No
//    auto-assign, ever, unless they press Auto-select. The match starts and runs with them watching. Lobby / warmup and
//    a spectator's pick in the freeze time apply at once; later in a round, from the next round.
//  · Bot teams: Auto (CS2's: bots even the sides out and give way for a person) | Manual (the host sets T / CT bot
//    counts and moves single bots; they stay exactly there; the side limit counts people only). Host only; lobby /
//    warmup at once, else from the next round; in the arena state (every page the same).
//  · A pending move taken back by picking (or Auto-picking) your current side: cancelled, with its bot move ('You stay on').
//   node tests/gd-team-select.mjs
const { startArena, arenaApply, arenaTick, rematch } = await import('../dist/arena-logic.js');
const { DEFUSE, newRound } = await import('../dist/arena-defuse.js');
const { teamPickDue, sideRoom } = await import('../dist/gd-team-loadout.js');
const { ARENA_MAPS } = await import('../dist/arena-maps.js');
const { ARENA } = await import('../dist/facility-layout.js');
let seed = 3; Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
let fails = 0, n = 0; const ok = (c, m) => { n++; console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const key = s => s.toLowerCase(), HOST = { isHost: true }, GUEST = { isHost: false };
const M = ARENA_MAPS.dust2, at = ([x, z]) => ({ x: ARENA.cx + x, y: 9.7 + (M.nav ? M.nav.floorAt(x, z) || 0 : 0), z: ARENA.cz + z, yaw: 0 });
const try_ = f => { try { return f(); } catch (e) { return { error: e.message }; } };
function game({ bots = 4, lobby = false, teamSelect = true, freezeS = 2 } = {}) { let t = 9e9; const G = { levels: {} };
  startArena(G, { map: 'dust2', kind: 'defuse', bots, teamSelect, freezeS, lobbyMs: lobby ? 60000 : 0 }, t);
  const P = []; const S = { G, P, get t() { return t; }, d: () => G.combat.d,
    join(nm) { P.push({ id: nm, name: nm, pose: at(M.t[P.length % M.t.length]) }); return nm; },
    tick(ms) { for (let i = 0; i < ms / 50; i++) { t += 50; arenaTick(G, P, .05, t); for (const p of P) { const s = G.combat.spawnTo?.[key(p.name)]; if (s && Number.isFinite(s.x)) { p.pose.x = s.x; p.pose.z = s.z; } } } },
    act(nm, a, perm = HOST) { return try_(() => arenaApply(G, a, nm, P, t, perm)); },
    side: nm => G.combat.d.teams[key(nm)], botSides() { const c = { t: 0, ct: 0 }; for (const b of G.arena.bots) { const s = G.combat.d.teams[key(b.name)]; if (c[s] !== undefined) c[s]++; } return c; },
    endRound() { const r = G.combat.d.round; r.phase = 'over'; r.overAt = t - DEFUSE.overMs - 1; r.nextAt = t - 1; this.tick(100); } };
  return S; }

// ── unassigned: nobody is put on a side ─────────────────────────────────────────────────────────────────────────────
{ const S = game({ bots: 4 }); S.join('Ann'); S.join('Bob'); S.tick(200);
  ok(S.side('Ann') === 'spec' && S.side('Bob') === 'spec', 'joining: no side (unassigned, spectating) · ' + S.side('Ann') + ' / ' + S.side('Bob'));
  ok(S.G.combat.down.ann?.weapon === 'spectating' && !S.G.combat.spawnTo.ann, 'they watch: down as spectators, no spawn order');
  ok(S.d().money.ann === 800, 'they have their starting money waiting · ' + S.d().money.ann);
  const r0 = S.d().n; S.tick(2500); ok(S.d().round.phase === 'live', 'the match runs with them unassigned: freeze → live · ' + S.d().round.phase);
  S.endRound(); S.endRound(); ok(S.d().n >= r0 + 2 && S.side('Ann') === 'spec' && S.side('Bob') === 'spec', 'rounds go on (bots play) and still nobody is auto-assigned · round ' + S.d().n);
  const c = S.botSides(); ok(c.t === 2 && c.ct === 2, 'bots have sides (2 v 2) · ' + JSON.stringify(c));
  // picking in the freeze time: at once (a spectator joining — CS2 spawns you)
  S.endRound(); ok(S.d().round.phase === 'freeze', 'a new round: freeze'); const r = S.act('Ann', { type: 'team', team: 'ct' });
  ok(r === 'You are now Counter-Terrorists' && S.side('Ann') === 'ct' && !S.G.combat.down.ann && S.G.combat.spawnTo.ann, 'a spectator picking in the freeze joins at once, spawned · ' + JSON.stringify(r));
  // picking later in a round: the next round
  S.tick(2500); ok(S.d().round.phase === 'live', 'live'); const r2 = S.act('Bob', { type: 'team', team: 't' });
  ok(/next round/.test(r2) && S.side('Bob') === 'spec' && S.d().pending.bob === 't', 'mid-round: from the next round · ' + r2);
  S.endRound(); ok(S.side('Bob') === 't', 'next round: Bob plays T'); }
{ const S = game({ bots: 2, lobby: true }); S.join('Ann'); S.tick(200); ok(S.side('Ann') === 'spec', 'lobby: unassigned too');
  const r = S.act('Ann', { type: 'team', team: 't' }); ok(r === 'You are now Terrorists' && S.side('Ann') === 't', 'lobby: a pick is immediate · ' + r);
  const a = S.act('Ann', { type: 'team', team: 'auto' }); ok(typeof a === 'string' && /^Auto-select/.test(a), 'Auto only when pressed · ' + a);
  const s = S.act('Ann', { type: 'start-match' }); ok(s === 'Match started', 'the lobby starts with them on a side · ' + JSON.stringify(s)); }
{ const S = game({ bots: 0, lobby: true }); S.join('Ann'); S.join('Bob'); S.tick(100); const r = S.act('Ann', { type: 'start-match' });
  ok(/both teams/.test(r.error || ''), 'two unassigned people cannot start the lobby (nobody on a side) · ' + JSON.stringify(r)); }
{ const S = game({ bots: 2, teamSelect: false }); S.join('Ann'); S.tick(200); ok(S.side('Ann') === 't' || S.side('Ann') === 'ct', 'headless caller without teamSelect (tests, tools): the old assign · ' + S.side('Ann')); }
{ const S = game({ bots: 2 }); S.join('Ann'); S.tick(100); S.act('Ann', { type: 'team', team: 't' }); rematch(S.G, S.P, S.t + 10);
  ok(S.G.arena.teamSelect === true && S.side('Ann') === 't', 'rematch keeps team select and the side you picked · ' + S.side('Ann'));
  S.join('Cy'); S.tick(100); ok(S.side('Cy') === 'spec', 'a newcomer after the rematch: unassigned'); }
{ const G = { levels: {} }; startArena(G, { map: 'yard', kind: 'dm', bots: 2, teamSelect: true }, 9e9);
  ok(!G.combat.d && /no teams/.test(try_(() => arenaApply(G, { type: 'team', team: 't' }, 'Ann', [], 9e9)).error || ''), 'Deathmatch: no teams'); }

// ── the menu opening on entering (gd-team-loadout.js teamPickDue — arena-ui.js enterNow) ─────────────────────────────
{ const S = game({ bots: 2, lobby: true }); S.join('Ann'); S.tick(100); const A = S.G.arena, d = S.d();
  let r = teamPickDue(null, A, d, 'spec'); ok(r.due, 'first entry into a Defuse match: the team menu opens');
  r = teamPickDue(r.seen, A, d, 'spec'); ok(!r.due, 'the same match entered again (map file fetched again): not again');
  S.act('Ann', { type: 'team', team: 't' }); S.act('Ann', { type: 'start-match' }); r = teamPickDue(r.seen, S.G.arena, S.d(), 't');
  ok(!r.due, 'the warmup you picked in turning into the match: not again');
  rematch(S.G, S.P, S.t + 10); r = teamPickDue(r.seen, S.G.arena, S.d(), 't'); ok(r.due, 'a rematch: it opens');
  rematch(S.G, S.P, S.t + 20, 'mirage'); r = teamPickDue(r.seen, S.G.arena, S.d(), 't'); ok(r.due, 'a map change: it opens'); }
{ const G = { levels: {} }; startArena(G, { map: 'dust2', kind: 'dm', practice: { bots: 'stand' }, teamSelect: true }, 9e9); ok(!teamPickDue(null, G.arena, G.combat.d, null).due, 'practice: never');
  const H = { levels: {} }; startArena(H, { map: 'yard', kind: 'dm', teamSelect: true }, 9e9); ok(!teamPickDue(null, H.arena, H.combat.d, null).due, 'deathmatch: never'); }
{ const S = game({ bots: 2, lobby: true }); S.join('Ann'); S.tick(100); let r = teamPickDue(null, S.G.arena, S.d(), 'spec'); S.act('Ann', { type: 'start-match', }, HOST);
  r = teamPickDue(r.seen, S.G.arena, S.d(), 'spec'); ok(r.due, 'warmup over without a side picked: it opens again'); }

// ── Bot teams: Manual ───────────────────────────────────────────────────────────────────────────────────────────────
{ const S = game({ bots: 4, lobby: true }); S.join('Host'); S.join('Gus'); S.tick(100);
  ok(S.G.arena.botTeams === undefined && S.d().botTeams === 'auto', 'default: Auto (as before)');
  ok(/Only the host/.test(S.act('Gus', { type: 'settings', botTeams: 'manual' }, GUEST).error || ''), 'a guest cannot set Bot teams');
  ok(/Manual first/.test(S.act('Host', { type: 'settings', botsT: 3, botsCT: 1 }).error || ''), 'counts need Manual');
  ok(/Manual first/.test(S.act('Host', { type: 'move-bot', name: S.G.arena.bots[0].name }).error || ''), 'single moves need Manual');
  const m = S.act('Host', { type: 'settings', botTeams: 'manual' }); ok(m === 'Bot teams: Manual' && S.G.arena.botTeams === 'manual' && S.d().botTeams === 'manual', 'the host sets Manual · ' + m);
  const r = S.act('Host', { type: 'settings', botsT: 3, botsCT: 1 }); let c = S.botSides(); ok(c.t === 3 && c.ct === 1, 'lobby: 3 T bots, 1 CT bot at once · ' + r + ' ' + JSON.stringify(c));
  const r2 = S.act('Host', { type: 'settings', botsT: 4, botsCT: 2 }); c = S.botSides(); ok(c.t === 4 && c.ct === 2 && S.G.arena.bots.length === 6, 'more bots, placed as asked · ' + r2 + ' ' + JSON.stringify(c));
  ok(/Only the host/.test(S.act('Gus', { type: 'settings', botsT: 0, botsCT: 0 }, GUEST).error || ''), 'a guest cannot set the counts');
  const b0 = S.G.arena.bots.find(b => S.side(b.name) === 't'); ok(/Only the host/.test(S.act('Gus', { type: 'move-bot', name: b0.name }, GUEST).error || ''), 'a guest cannot move a bot');
  const mv = S.act('Host', { type: 'move-bot', name: b0.name }); ok(S.side(b0.name) === 'ct' && /now Counter/.test(mv), 'the host moves one bot (lobby: at once) · ' + mv); c = S.botSides();
  ok(c.t === 3 && c.ct === 3, '3 v 3 bots · ' + JSON.stringify(c));
  // people pick freely: the limit counts people only; no bot gives way
  S.act('Host', { type: 'settings', botsT: 5, botsCT: 0 }); c = S.botSides(); ok(c.t === 5 && c.ct === 0, 'T 5 bots, CT none · ' + JSON.stringify(c));
  const h = S.act('Host', { type: 'team', team: 't' });
  ok(h === 'You are now Terrorists' && S.side('Host') === 't', 'Manual: a person joins the T side with 5 bots (bots are not counted: 6 v 0 allowed) · ' + h);
  c = S.botSides(); ok(c.t === 5 && c.ct === 0 && !(S.d().botMoves || []).length, 'no bot moved to make room · ' + JSON.stringify(c));
  const gt = S.act('Gus', { type: 'team', team: 't' }); ok(/too many/.test(gt.error || ''), 'people balance among themselves: a second T person refused (2 v 0 people) · ' + JSON.stringify(gt));
  ok(!sideRoom(S.d().teams, 'gus', 't', new Set([...S.P.map(p => key(p.name)), ...S.G.arena.bots.map(b => key(b.name))]), new Set(S.G.arena.bots.map(b => key(b.name))), S.d()).ok, 'the menu agrees (FULL)');
  const ga = S.act('Gus', { type: 'team', team: 'auto' }); ok(S.side('Gus') === 'ct', 'Auto in Manual: the side with fewer people · ' + ga);
  S.join('Cy'); S.tick(100); const cy = S.act('Cy', { type: 'team', team: 't' }); ok(S.side('Cy') === 't', 'a third person may take T (2 v 1 people) · ' + cy);
  // the match: bots stay where the host put them, round after round
  S.act('Host', { type: 'start-match' }); S.tick(100); for (let i = 0; i < 4; i++) S.endRound(); c = S.botSides();
  ok(c.t === 5 && c.ct === 0, 'Manual: four rounds in, the bots never rebalanced · ' + JSON.stringify(c) + ' round ' + S.d().n);
  // mid-match: from the next round
  const b1 = S.G.arena.bots[0], s1 = S.side(b1.name); S.tick(2500); const mv2 = S.act('Host', { type: 'move-bot', name: b1.name });
  ok(S.side(b1.name) === s1 && /next round/.test(mv2) && S.d().botNext[key(b1.name)], 'mid-match: a bot move waits for the next round · ' + mv2);
  const r3 = S.act('Host', { type: 'settings', botsT: 3, botsCT: 2 }); ok(/next round/.test(r3), 'mid-match counts: from the next round · ' + r3);
  S.endRound(); c = S.botSides(); ok(c.t === 3 && c.ct === 2, 'the next round: 3 v 2 bots as the host set · ' + JSON.stringify(c));
  ok(S.d().round.phase === 'freeze' && S.G.arena.bots.every(b => b.weapon), 'moved bots play the round, armed');
  const snap = JSON.parse(JSON.stringify({ arena: S.G.arena, d: S.d() })); ok(snap.arena.botTeams === 'manual' && snap.d.botTeams === 'manual' && snap.d.teams[key(b1.name)] === S.side(b1.name), 'in the arena state the room sends: every page shows the same teams');
  // a rematch keeps the host's sides
  const before = Object.fromEntries(S.G.arena.bots.map(b => [key(b.name), S.side(b.name)])); rematch(S.G, S.P, S.t + 10);
  ok(S.G.arena.botTeams === 'manual' && S.G.arena.bots.every(b => S.side(b.name) === before[key(b.name)]), 'a rematch: Manual kept, every bot on the side the host gave it');
  // back to Auto: CS2's balance again
  const au = S.act('Host', { type: 'settings', botTeams: 'auto' }); S.endRound(); c = S.botSides();
  ok(au === 'Bot teams: Auto' && S.d().botTeams === 'auto' && !S.G.arena.botTeams, 'back to Auto · ' + au + ' ' + JSON.stringify(c)); }

// ── Auto unchanged: a bot gives way for a person ────────────────────────────────────────────────────────────────────
{ const S = game({ bots: 0, lobby: true }); S.join('A'); S.join('B'); S.join('Me'); S.tick(100); S.act('A', { type: 'team', team: 't' }); S.act('B', { type: 'team', team: 'ct' });
  S.act('A', { type: 'settings', bots: 2 }); const c0 = S.botSides();
  S.d().teams[key(S.G.arena.bots[0].name)] = 't'; S.d().teams[key(S.G.arena.bots[1].name)] = 't';   // T: A + 2 bots, CT: B
  const r = S.act('Me', { type: 'team', team: 't' }); const c = S.botSides();
  ok(S.side('Me') === 't' && c.t === 1 && c.ct === 1, 'Auto: joining T past the limit, a T bot gives way (lobby: at once) · ' + r + ' ' + JSON.stringify(c0) + '→' + JSON.stringify(c)); }

// ── the pending move taken back ─────────────────────────────────────────────────────────────────────────────────────
{ const S = game({ bots: 0, lobby: true }); for (const nm of ['A', 'B', 'Me']) S.join(nm); S.tick(100);
  S.act('A', { type: 'team', team: 't' }); S.act('B', { type: 'team', team: 'ct' }); S.act('Me', { type: 'team', team: 't' });
  S.act('A', { type: 'start-match' }); S.tick(100); S.tick(2500);
  S.G.arena.loadout.me = { primary: 'ak', secondary: 'glock', nades: ['he'] }; (S.G.combat.ammo ??= {}).me = { ak: [7, 30] };
  const p = S.act('Me', { type: 'team', team: 'ct' }); ok(/next round/.test(p) && S.d().pending.me === 'ct', 'Me asks for CT next round · ' + p);
  const s = S.act('Me', { type: 'team', team: 't' }); ok(s === 'You stay on Terrorists' && S.d().pending.me === undefined, 'picking your side again: the move is cancelled · ' + s);
  S.endRound(); ok(S.side('Me') === 't' && S.G.arena.loadout.me?.primary === 'ak', 'the next round keeps your loadout (no side change happened) · ' + JSON.stringify(S.G.arena.loadout.me)); }
{ const S = game({ bots: 0, lobby: true }); for (const nm of ['A', 'B', 'Me']) S.join(nm); S.tick(100);
  S.act('A', { type: 'team', team: 't' }); S.act('B', { type: 'team', team: 'ct' }); S.act('Me', { type: 'team', team: 'ct' }); S.act('A', { type: 'settings', bots: 1 });
  const bk = key(S.G.arena.bots[0].name); S.d().teams[bk] = 't';   // T: A + bot · CT: B + Me
  S.act('A', { type: 'start-match' }); S.tick(2600);
  const p = S.act('Me', { type: 'team', team: 't' }); ok(/next round/.test(p) && S.d().botMoves.includes(bk), 'Me → T next round: the T bot gives way (queued) · ' + p + ' ' + JSON.stringify(S.d().botMoves));
  const a = S.act('Me', { type: 'team', team: 'auto' }); ok(/stay on Counter-Terrorists/.test(a) && !S.d().pending.me && !S.d().botMoves.length, 'Auto picks your current side: the move and its bot move are cancelled · ' + a);
  S.endRound(); ok(S.side('Me') === 'ct' && S.side(S.G.arena.bots[0].name) === 't', 'the next round: nobody moved'); }
{ const S = game({ bots: 0, lobby: true }); for (const nm of ['A', 'B', 'Me']) S.join(nm); S.tick(100);
  S.act('A', { type: 'team', team: 't' }); S.act('B', { type: 'team', team: 'ct' }); S.act('Me', { type: 'team', team: 'ct' }); S.act('A', { type: 'settings', bots: 1 }); S.d().teams[key(S.G.arena.bots[0].name)] = 't';
  S.act('A', { type: 'start-match' }); S.tick(2600); S.act('Me', { type: 'team', team: 't' }); const sp = S.act('Me', { type: 'team', team: 'spec' });
  ok(/next round/.test(sp) && S.d().pending.me === 'spec' && !S.d().botMoves.length, 'changing a pending T to Spectator drops the bot move made for T · ' + sp); }

// ── halftime: the unassigned stay spectators (the side swap only swaps T and CT) ────────────────────────────────────
{ const S = game({ bots: 2 }); S.join('Watcher'); S.tick(200); const half = (S.d().rules.win || 13) - 1; let guard = 0;
  while (S.d().n < half + 1 && guard++ < 40) S.endRound();
  ok(S.d().n === half + 1 && S.side('Watcher') === 'spec' && S.G.combat.down.watcher?.weapon === 'spectating' && !S.G.combat.spawnTo.watcher, 'after halftime (round ' + S.d().n + ') an unassigned spectator is still watching · ' + S.side('Watcher'));
  const c = S.botSides(); ok(c.t === 1 && c.ct === 1, 'the bots swapped sides as usual · ' + JSON.stringify(c)); }

// ── a freeze-time join with a bot giving way: the bot is seated on its new side ────────────────────────────────────
{ const S = game({ bots: 3, freezeS: 10 }); S.join('Me'); S.tick(500); const d = S.d();
  const tb = S.G.arena.bots.filter(b => S.side(b.name) === 't'); ok(d.round.phase === 'freeze' && tb.length === 2, 'freeze, two T bots · ' + d.round.phase + ' ' + JSON.stringify(S.botSides()));
  const r = S.act('Me', { type: 'team', team: 't' }); const moved = S.G.arena.bots.find(b => tb.includes(b) && S.side(b.name) === 'ct');
  ok(/^You are now Terrorists/.test(r) && moved, 'Me joins T at once; a T bot gives way · ' + r);
  if (moved) { const ct = M.ct.map(([x, z]) => Math.hypot(ARENA.cx + x - moved.x, ARENA.cz + z - moved.z)), tt = M.t.map(([x, z]) => Math.hypot(ARENA.cx + x - moved.x, ARENA.cz + z - moved.z));
    ok(Math.min(...ct) < Math.min(...tt), 'the bot that gave way stands in the CT spawn · ' + Math.round(Math.min(...ct)) + ' vs ' + Math.round(Math.min(...tt)));
    ok(moved.weapon && moved.weapon !== 'pistol', 'and holds the CT pistol · ' + moved.weapon); S.tick(500);
    ok(Math.min(...M.ct.map(([x, z]) => Math.hypot(ARENA.cx + x - moved.x, ARENA.cz + z - moved.z))) < Math.min(...M.t.map(([x, z]) => Math.hypot(ARENA.cx + x - moved.x, ARENA.cz + z - moved.z))), 'still there a few ticks later'); } }

if (fails) { console.error(`FAIL: gd-team-select · ${fails} of ${n}`); process.exit(1); }
console.log(`PASS gd-team-select · ${n} checks`);
