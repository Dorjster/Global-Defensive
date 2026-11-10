// Global Defensive (Defuse): the M menu's Auto-select decided by the HOST (arena-logic.js changeTeam, team 'auto' →
// autoTeam), atomically: two players pressing it at the same moment (both menus showing the same smaller side) land on
// different sides, in the lobby / warmup (applied at once) and during a match (both waiting for the next round — the
// first one's pending move counts); the order fewer humans → fewer players (bots too) → your own side → behind on score →
// CT; a bot gives way rather than a side getting two ahead; spectators and players who left are not counted; a full side
// is never picked; the menu's preview (gd-team-loadout.js autoTeam / sideRoom) is the very function the host runs; older
// clients' 't' / 'ct' still work.
//   node tests/gd-auto-team.mjs
const { startArena, arenaApply, teamRoom, autoTeam, sideOrder } = await import('../dist/arena-logic.js');
const TL = await import('../dist/gd-team-loadout.js');
let fails = 0, n = 0; const ok = (c, m) => { n++; console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const key = s => s.toLowerCase(), t0 = 7e9;

// A Defuse match: humans per side, bots per side, the lobby (warmup) or a live round.
function match({ t = [], ct = [], botsT = 0, botsCT = 0, spec = [], live = false, score } = {}) {
  const G = { levels: {} }; startArena(G, { map: 'dust2', kind: 'defuse', bots: 0, freezeS: 1 }, t0); const D = G.combat.d; D.teams = {}; D.pending = {}; D.botMoves = [];
  const players = []; G.arena.bots = [];
  for (const nm of t) { D.teams[key(nm)] = 't'; players.push({ name: nm }); } for (const nm of ct) { D.teams[key(nm)] = 'ct'; players.push({ name: nm }); }
  for (const nm of spec) { D.teams[key(nm)] = 'spec'; players.push({ name: nm }); }
  for (let i = 0; i < botsT; i++) { G.arena.bots.push({ name: 'BOT T' + i }); D.teams['bot t' + i] = 't'; } for (let i = 0; i < botsCT; i++) { G.arena.bots.push({ name: 'BOT C' + i }); D.teams['bot c' + i] = 'ct'; }
  if (score) D.score = { ...score };
  if (live) { if (G.arena.lobby) G.arena.lobby.started = true; D.round = { ...(D.round || {}), phase: 'live' }; } else D.round = { ...(D.round || {}), phase: 'warmup' };
  return { G, D, players, join(nm) { players.push({ name: nm }); return nm; } };
}
const auto = (M, nm) => { try { return arenaApply(M.G, { type: 'team', team: 'auto' }, nm, M.players, t0); } catch (e) { return { error: e.message }; } };
const sideNow = (M, nm) => M.D.pending?.[key(nm)] ?? M.D.teams[key(nm)];
const count = M => { const c = { t: 0, ct: 0 }; for (const k in M.D.teams) { const s = M.D.pending?.[k] ?? M.D.teams[k]; if (c[s] !== undefined) c[s]++; } return c; };

// ── two at the same moment ──────────────────────────────────────────────────────────────────────────────────────────
{ const M = match({ t: ['A'], ct: ['B'] }); M.join('Cy'); M.join('Di');
  const P = new Set(M.players.map(p => key(p.name))), B = new Set(); const previewCy = TL.autoTeam(M.D.teams, 'cy', P, B, M.D), previewDi = TL.autoTeam(M.D.teams, 'di', P, B, M.D);
  ok(previewCy === previewDi, 'both menus preview the same side before either presses (the race the host now settles) · ' + previewCy);
  const r1 = auto(M, 'Cy'), r2 = auto(M, 'Di');
  ok(typeof r1 === 'string' && typeof r2 === 'string' && /^Auto-select: you are now/.test(r1), 'lobby: both answered, applied at once · ' + r1 + ' | ' + r2);
  ok(sideNow(M, 'Cy') && sideNow(M, 'Di') && sideNow(M, 'Cy') !== sideNow(M, 'Di'), 'lobby: two simultaneous Autos land on different sides · ' + sideNow(M, 'Cy') + ' / ' + sideNow(M, 'Di'));
  const c = count(M); ok(c.t === 2 && c.ct === 2, 'lobby: 2 v 2 · ' + JSON.stringify(c)); }
{ const M = match({ t: ['A', 'B'], ct: ['C', 'D'], spec: ['Cy', 'Di'], live: true });
  const r1 = auto(M, 'Cy'), r2 = auto(M, 'Di');
  ok(/next round/.test(r1) && /next round/.test(r2) && M.D.teams.cy === 'spec' && M.D.teams.di === 'spec', 'mid-match: both wait for the next round · ' + r1 + ' | ' + r2);
  ok(M.D.pending.cy && M.D.pending.di && M.D.pending.cy !== M.D.pending.di, 'mid-match: the first pending move is counted — different sides · ' + M.D.pending.cy + ' / ' + M.D.pending.di); }
{ const M = match({ ct: ['A'] }); const who = ['P1', 'P2', 'P3', 'P4', 'P5', 'P6', 'P7'].map(nm => M.join(nm)); for (const nm of who) auto(M, nm);
  const c = count(M); ok(c.t === 4 && c.ct === 4, 'seven Autos in a row: 4 v 4 · ' + JSON.stringify(c)); }

// ── the order ───────────────────────────────────────────────────────────────────────────────────────────────────────
{ const M = match({ t: ['A'], ct: ['B', 'C'] }); M.join('Me'); auto(M, 'Me'); ok(sideNow(M, 'Me') === 't', 'the side with fewer humans · ' + sideNow(M, 'Me')); }
{ const M = match({ t: ['A'], botsT: 4, ct: ['B', 'C'], botsCT: 3 }); M.join('Me'); const r = auto(M, 'Me');
  ok(sideNow(M, 'Me') === 't', 'fewer humans wins over fewer players: T (1 human + 4 bots) over CT (2 + 3) · ' + r);
  const c = count(M); ok(c.t === 6 && c.ct === 5 && !M.D.botMoves.length, '6 v 5: one ahead is allowed, no bot moved · ' + JSON.stringify(c)); }
{ const M = match({ t: ['A'], botsT: 4, ct: ['B', 'C', 'D'], botsCT: 1 }); M.join('Me'); const r = auto(M, 'Me'); const c = count(M);
  ok(sideNow(M, 'Me') === 't' && c.t === 5 && c.ct === 5, 'fewer humans, but T would be two ahead: a T bot gives way to CT — 5 v 5 · ' + r + ' ' + JSON.stringify(c)); }
{ const M = match({ t: ['A'], botsT: 1, ct: ['B'] }); M.join('Me'); auto(M, 'Me'); ok(sideNow(M, 'Me') === 'ct', 'humans level: bots count — fewer players · ' + sideNow(M, 'Me')); }
{ const M = match({ t: ['A'], ct: ['B'], score: { t: 1, ct: 5 } }); M.join('Me'); auto(M, 'Me'); ok(sideNow(M, 'Me') === 't', 'level: the side behind on score · ' + sideNow(M, 'Me')); }
{ const M = match({ t: ['A'], ct: ['B'] }); M.join('Me'); auto(M, 'Me'); ok(sideNow(M, 'Me') === 'ct', 'level, level score: CT · ' + sideNow(M, 'Me')); }
{ const M = match({ t: ['A', 'Me'], ct: ['B'], score: { t: 9, ct: 0 } }); const r = auto(M, 'Me');
  ok(M.D.teams.me === 't' && /already Terrorists/.test(r), 'level without you: you stay on your side (no needless move) · ' + r); }
{ const M = match({ t: ['A', 'B', 'Me'], ct: ['C'] }); const r = auto(M, 'Me'); ok(M.D.teams.me === 'ct', 'a side ahead: Auto moves you off it · ' + r); }

// ── who is counted ──────────────────────────────────────────────────────────────────────────────────────────────────
{ const M = match({ t: ['A'], ct: ['B'], spec: ['S1', 'S2', 'S3'] }); M.D.teams.s1 = 'spec'; M.join('Me'); auto(M, 'Me'); ok(sideNow(M, 'Me') === 'ct', 'spectators are not counted · ' + sideNow(M, 'Me')); }
{ const M = match({ t: ['A', 'Gone1', 'Gone2'], ct: ['B', 'C'] }); M.players.splice(M.players.findIndex(p => p.name === 'Gone1'), 1); M.players.splice(M.players.findIndex(p => p.name === 'Gone2'), 1);
  M.join('Me'); auto(M, 'Me'); ok(sideNow(M, 'Me') === 't', 'players who left are not counted · ' + sideNow(M, 'Me')); }
{ const M = match({ t: ['A'], ct: ['B'] }); M.join('Me'); const r = arenaApply(M.G, { type: 'team', team: 'spec' }, 'Me', M.players, t0); const r2 = auto(M, 'Me');
  ok(/Spectator/.test(r) && (sideNow(M, 'Me') === 't' || sideNow(M, 'Me') === 'ct'), 'a spectator pressing Auto joins a side · ' + r2); }

// ── full sides ──────────────────────────────────────────────────────────────────────────────────────────────────────
{ const r = teamRoom({ a: 't', b: 't', c: 'ct' }, 'me', 't', new Set(['a', 'b', 'c']), new Set());
  ok(!r.ok && r.over && !r.giveWay, 'teamRoom: T 2 v 1 — joining T is refused (FULL)'); }
{ const T = { a: 't', b: 't', c: 'ct' }, P = new Set(['a', 'b', 'c']); ok(autoTeam(T, 'me', P, new Set(), { score: { t: 0, ct: 9 } }) === 'ct', 'autoTeam never picks a full side'); }
{ const M = match({ t: ['A', 'B', 'C'], ct: ['D'], botsCT: 1 }); M.join('Me'); auto(M, 'Me'); ok(sideNow(M, 'Me') === 'ct', 'CT has fewer humans and room: CT · ' + sideNow(M, 'Me')); }
{ const M = match({ t: ['A', 'B'], ct: ['C'], live: true }); M.D.pending.c = 't';   // (C moves to T next round: T 3 v 0 counted)
  M.join('Me'); auto(M, 'Me'); ok(sideNow(M, 'Me') === 'ct', 'a pending move counts on its new side · ' + sideNow(M, 'Me'));
  M.join('You'); let threw = ''; try { arenaApply(M.G, { type: 'team', team: 't' }, 'You', M.players, t0); } catch (e) { threw = e.message; } ok(/too many/.test(threw), 'an explicit T is refused too: T 3 v 1 counted with the pending moves · ' + threw); }
{ const M = match({ t: ['A', 'B'], ct: ['C'], botsT: 1, live: true }); M.join('Me'); M.join('You');
  arenaApply(M.G, { type: 'team', team: 't' }, 'Me', M.players, t0); ok(M.D.botMoves.length === 1, 'an explicit T past the limit: a T bot gives way · ' + JSON.stringify(M.D.botMoves));
  let threw = ''; try { arenaApply(M.G, { type: 'team', team: 't' }, 'You', M.players, t0); } catch (e) { threw = e.message; }
  ok(/too many/.test(threw), 'that bot is already moving: a second T is refused (not the same bot twice) · ' + threw);
  ok(teamRoom(M.D.teams, 'you', 't', new Set([...M.players.map(p => key(p.name)), 'bot t0']), new Set(['bot t0']), M.D).ok === false, 'the menu agrees (FULL), from d with its pending and bot moves'); }

// ── one rule, both ends ─────────────────────────────────────────────────────────────────────────────────────────────
ok(TL.autoTeam === autoTeam && TL.teamRoom === teamRoom, 'gd-team-loadout.js shows the host\'s own functions (arena-logic.js autoTeam / teamRoom)');
ok(TL.autoSide({ t: 1, ct: 2 }) === sideOrder({ t: 1, ct: 2 }, { t: 1, ct: 2 }), 'autoSide is sideOrder');
{ let agree = 0, cases = 0;
  for (let ht = 0; ht <= 3; ht++) for (let hc = 0; hc <= 3; hc++) for (let bt = 0; bt <= 2; bt++) for (let bc = 0; bc <= 2; bc++) for (const live of [false, true]) {
    const M = match({ t: Array.from({ length: ht }, (_, i) => 'T' + i), ct: Array.from({ length: hc }, (_, i) => 'C' + i), botsT: bt, botsCT: bc, live, score: { t: ht, ct: bc } }); M.join('Me');
    const P = new Set([...M.players.map(p => key(p.name)), ...M.G.arena.bots.map(b => key(b.name))]), B = new Set(M.G.arena.bots.map(b => key(b.name)));
    const want = TL.autoTeam(M.D.teams, 'me', P, B, M.D), r = auto(M, 'Me'); cases++; if (typeof r === 'string' && sideNow(M, 'Me') === want) agree++; else console.error('  disagree', { ht, hc, bt, bc, live, want, r, got: sideNow(M, 'Me') }); }
  ok(agree === cases, `the menu's preview is the host's pick in ${agree} of ${cases} cases`); }

// ── older clients ───────────────────────────────────────────────────────────────────────────────────────────────────
{ const M = match({ t: ['A'], ct: ['B'] }); M.join('Old'); const r = arenaApply(M.G, { type: 'team', team: 't' }, 'Old', M.players, t0);
  ok(/You are now Terrorists/.test(r) && M.D.teams.old === 't', "an older client's 't' still works · " + r);
  let threw = ''; try { arenaApply(M.G, { type: 'team', team: 'blue' }, 'Old', M.players, t0); } catch (e) { threw = e.message; } ok(/Auto-select/.test(threw), 'an unknown side refused, naming Auto-select · ' + threw); }

if (fails) { console.error(`FAIL: gd-auto-team · ${fails} of ${n}`); process.exit(1); }
console.log(`PASS gd-auto-team · ${n} checks`);
