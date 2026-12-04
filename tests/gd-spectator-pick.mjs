// Global Defensive (Defuse, b13): a team pick waiting for the next round survives every new match.
//  The owner: "a spectator's mid-round team pick is lost if the host restarts the match". A spectator who picks a side
//  mid-round is told "You join the … next round" (d.pending). CS2 applies a pending team change at the next round start,
//  and a restart / a new map / the next match is one: the pick must play from round 1 of the new match. Before b13,
//  rematch() and beginMatch() kept only d.teams, and startDefuse's fresh d dropped d.pending (and the bot giving way).
//  Also checked: restart-round, map change, the match end's rematch, a pick taken back before the restart, a side →
//  spectator pick, the bot that gave way (Auto bot teams balance after), the host's Manual bot moves, a bot removed while
//  giving way, the warmup ending, and a person who left (arena-logic.js forgetPending, called by lan/room.mjs left()).
//   node tests/gd-spectator-pick.mjs
const { startArena, arenaApply, arenaTick, rematch, sidesNext, forgetPending } = await import('../dist/arena-logic.js');
const { DEFUSE } = await import('../dist/arena-defuse.js');
const { ARENA_MAPS } = await import('../dist/arena-maps.js');
const { ARENA } = await import('../dist/facility-layout.js');
let seed = 7; Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
let fails = 0, n = 0; const ok = (c, m) => { n++; console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const key = s => s.toLowerCase(), HOST = { isHost: true }, GUEST = { isHost: false };
const M = ARENA_MAPS.dust2, at = ([x, z]) => ({ x: ARENA.cx + x, y: 9.7 + (M.nav ? M.nav.floorAt(x, z) || 0 : 0), z: ARENA.cz + z, yaw: 0 });
const try_ = f => { try { return f(); } catch (e) { return { error: e.message }; } };
// freeze time 0 (the workflow's rule for match tests): the round is live at once, so a spectator's pick waits.
function game({ bots = 4, lobby = false, freezeS = 0, manual = false } = {}) { let t = 9e9; const G = { levels: {} };
  if (manual) G.arena = { botTeams: 'manual' };
  startArena(G, { map: 'dust2', kind: 'defuse', bots, teamSelect: true, freezeS, lobbyMs: lobby ? 60000 : 0 }, t);
  const P = []; const S = { G, P, get t() { return t; }, d: () => G.combat.d,
    join(nm) { P.push({ id: nm, name: nm, pose: at(M.t[P.length % M.t.length]) }); return nm; },
    tick(ms) { for (let i = 0; i < ms / 50; i++) { t += 50; arenaTick(G, P, .05, t); for (const p of P) { const s = G.combat.spawnTo?.[key(p.name)]; if (s && Number.isFinite(s.x)) { p.pose.x = s.x; p.pose.z = s.z; } } } },
    act(nm, a, perm = HOST) { return try_(() => arenaApply(G, a, nm, P, t, perm)); },
    side: nm => G.combat.d.teams[key(nm)], pend: nm => G.combat.d.pending?.[key(nm)],
    sides() { const c = { t: 0, ct: 0 }; for (const [k, s] of Object.entries(G.combat.d.teams)) if (c[s] !== undefined && (G.arena.bots.some(b => key(b.name) === k) || P.some(p => key(p.name) === k))) c[s]++; return c; },
    playing: nm => !G.combat.down?.[key(nm)] && !!G.combat.spawnTo?.[key(nm)] };
  return S; }
// Host plays CT; Bob, a spectator, picks T while the round is live.
function midPick(o) { const S = game(o); S.join('Host'); S.join('Bob'); S.tick(200);
  S.act('Host', { type: 'team', team: 'ct' }); S.act('Host', { type: 'restart-round' }); S.tick(100); return S; }   // (the host's own pick applied by a round restart: freeze 0)

// ── the owner's case: host restart ──────────────────────────────────────────────────────────────────────────────────
{ const S = midPick(); ok(S.d().round.phase === 'live', 'freeze 0: the round is live · ' + S.d().round.phase);
  const r = S.act('Bob', { type: 'team', team: 't' }, GUEST); ok(/next round/.test(r) && S.side('Bob') === 'spec' && S.pend('Bob') === 't', 'mid-round pick: "next round", still watching · ' + r);
  const m0 = S.G.arena.match, x = S.act('Host', { type: 'restart' }); S.tick(200);
  ok(/New match/.test(x) && S.G.arena.match !== m0, 'the host restarts: a new match · ' + x);
  ok(S.side('Bob') === 't', 'the pick is kept: Bob is T in the new match · ' + S.side('Bob'));
  ok(S.side('Host') === 'ct', 'the host keeps CT · ' + S.side('Host'));
  ok(!Object.keys(S.d().pending || {}).length, 'nothing left waiting · ' + JSON.stringify(S.d().pending));
  ok(S.playing('Bob'), 'Bob plays round 1: not down as a spectator, a spawn order · ' + JSON.stringify(S.G.combat.down?.bob || null));
  ok(S.d().money.bob === 800 && S.d().n === 1, 'round 1 of the new match, the start money · $' + S.d().money.bob + ' round ' + S.d().n);
  const c = S.sides(); ok(Math.abs(c.t - c.ct) < 2, 'sides even (bots balanced) · ' + JSON.stringify(c)); }

// ── map change ──────────────────────────────────────────────────────────────────────────────────────────────────────
{ const S = midPick(); S.act('Bob', { type: 'team', team: 't' }, GUEST);
  const x = S.act('Host', { type: 'change-map', map: 'mirage' }); ok(/Mirage/.test(x) && S.G.arena.map === 'mirage', 'the host changes the map · ' + JSON.stringify(x));
  ok(S.side('Bob') === 't' && S.side('Host') === 'ct', 'map change: the pick is kept · Bob ' + S.side('Bob')); }
// ── restart to another map (the restart menu's map pick) ───────────────────────────────────────────────────────────
{ const S = midPick(); S.act('Bob', { type: 'team', team: 't' }, GUEST); S.act('Host', { type: 'restart', map: 'inferno' });
  ok(S.G.arena.map === 'inferno' && S.side('Bob') === 't', 'restart on another map: kept · ' + S.G.arena.map + ' Bob ' + S.side('Bob')); }

// ── restart-round (newRound: was already right) ─────────────────────────────────────────────────────────────────────
{ const S = midPick(); S.act('Bob', { type: 'team', team: 't' }, GUEST); const x = S.act('Host', { type: 'restart-round' });
  ok(x === 'Round restarted' && S.side('Bob') === 't' && S.playing('Bob'), 'restart-round: applied at once · ' + x); }

// ── the match end's rematch: a pick made on the scoreboard (match over) ────────────────────────────────────────────
{ const S = midPick(); const d = S.d(); d.matchOver = { at: S.t, winner: 'ct' }; d.round.phase = 'over';
  const r = S.act('Bob', { type: 'team', team: 't' }, GUEST); ok(/next round/.test(r) && S.pend('Bob') === 't', 'match over: the pick waits · ' + r);
  const m0 = S.G.arena.match; S.tick(DEFUSE.matchOverMs + 300);
  ok(S.G.arena.match !== m0 && S.side('Bob') === 't', 'the next match starts with Bob on T · ' + S.side('Bob')); }

// ── a pick taken back before the restart: stays a spectator ─────────────────────────────────────────────────────────
{ const S = midPick(); S.act('Bob', { type: 'team', team: 't' }, GUEST); const b = S.act('Bob', { type: 'team', team: 'spec' }, GUEST);
  ok(/stay/.test(b) && S.pend('Bob') === undefined, 'picking Spectator again cancels the pick · ' + b);
  S.act('Host', { type: 'restart' }); ok(S.side('Bob') === 'spec' && !S.playing('Bob'), 'restart: Bob still watches · ' + S.side('Bob')); }

// ── a player → spectator mid-round, then restart: a spectator in the new match ─────────────────────────────────────
{ const S = midPick(); const r = S.act('Host', { type: 'team', team: 'spec' }); ok(/next round/.test(r) && S.side('Host') === 'ct', 'CT → Spectator mid-round: next round · ' + r);
  S.act('Host', { type: 'restart' }); ok(S.side('Host') === 'spec' && S.G.combat.down?.host?.weapon === 'spectating', 'restart: the host watches · ' + S.side('Host')); }

// ── the bot that gives way (Auto bot teams) ────────────────────────────────────────────────────────────────────────
{ const S = midPick(); const r = S.act('Bob', { type: 'team', team: 'ct' }, GUEST);
  ok(/next round/.test(r) && (S.d().botMoves || []).length === 1, 'CT full (2 bots + host): a CT bot gives way, queued · ' + r + ' ' + JSON.stringify(S.d().botMoves));
  const sn = sidesNext(S.d()); ok(sn.bob === 'ct' && sn[S.d().botMoves[0]] === 't', 'sidesNext: the pick and the bot move, as newRound would apply them');
  S.act('Host', { type: 'restart' }); const c = S.sides();
  ok(S.side('Bob') === 'ct' && S.side('Host') === 'ct' && c.t === 3 && c.ct === 3, 'restart: Bob CT, sides 3 v 3 · ' + JSON.stringify(c));
  ok(!(S.d().botMoves || []).length && !Object.keys(S.d().gave || {}).length, 'no bot move left over'); }

// ── Manual bot teams: the host's bot move waiting for the next round is kept too ───────────────────────────────────
{ const S = midPick({ manual: true }); ok(S.G.arena.botTeams === 'manual', 'Manual bot teams');
  const b = S.G.arena.bots.find(b => S.side(b.name) === 't'); const mv = S.act('Host', { type: 'move-bot', name: b.name });
  ok(/next round/.test(mv), 'a bot move mid-round: next round · ' + mv);
  S.act('Bob', { type: 'team', team: 't' }, GUEST); S.act('Host', { type: 'restart' });
  ok(S.side(b.name) === 'ct' && S.side('Bob') === 't', 'restart: the bot moved, Bob T · ' + S.side(b.name) + ' / ' + S.side('Bob')); }

// ── a bot removed while giving way: the person keeps the pick, no stale bot move ───────────────────────────────────
{ const S = midPick(); S.act('Bob', { type: 'team', team: 'ct' }, GUEST); const gb = S.d().botMoves[0];
  { const i = S.G.arena.bots.findIndex(b => key(b.name) === gb); const [bb] = S.G.arena.bots.splice(i, 1); S.G.arena.bots.push(bb); }   // (the host's Bots setting removes the last bot)
  S.act('Host', { type: 'settings', bots: 3 });
  ok(!S.G.arena.bots.some(b => key(b.name) === gb), 'the bot that gave way is removed');
  ok(S.pend('Bob') === 'ct' && !(S.d().botMoves || []).includes(gb) && !Object.values(S.d().gave || {}).includes(gb), 'Bob keeps the pick; the removed bot leaves no queued move · ' + JSON.stringify(S.d().botMoves));
  S.act('Host', { type: 'restart' }); const c = S.sides(); ok(S.side('Bob') === 'ct' && Math.abs(c.t - c.ct) < 2, 'restart: Bob CT, sides even · ' + JSON.stringify(c)); }

// ── a person who left: the pick (and its bot move) goes ────────────────────────────────────────────────────────────
{ const S = midPick(); S.act('Bob', { type: 'team', team: 'ct' }, GUEST);
  ok(forgetPending(S.G, 'Bob') === true && S.pend('Bob') === undefined && !(S.d().botMoves || []).length, 'Bob leaves: the pick and the bot move dropped');
  ok(forgetPending(S.G, 'Bob') === false && forgetPending(S.G, 'Nobody') === false && forgetPending({ mode: 'office' }, 'Bob') === false, 'nothing waiting / no match: false (no frame)');
  S.P.splice(S.P.findIndex(p => p.name === 'Bob'), 1); S.act('Host', { type: 'restart' }); const c = S.sides();
  ok(S.side('Bob') === 'spec' && c.ct === 3 && c.t === 2, 'restart without him: still 2 bots each side + host · ' + JSON.stringify(c)); }

// ── warmup: picks are at once; the warmup ending keeps every side ───────────────────────────────────────────────────
{ const S = game({ lobby: true }); S.join('Host'); S.join('Bob'); S.tick(200); S.act('Host', { type: 'team', team: 'ct' }); const r = S.act('Bob', { type: 'team', team: 't' }, GUEST);
  ok(r === 'You are now Terrorists', 'warmup: at once · ' + r); const s = S.act('Host', { type: 'start-match' });
  ok(s === 'Match started' && S.side('Bob') === 't' && S.side('Host') === 'ct', 'the warmup ends: sides kept · ' + s);
  S.d().pending = { bob: 'ct' }; const sn = sidesNext(S.d()); ok(sn.bob === 'ct' && S.side('Bob') === 't', 'sidesNext reads a pending move without changing d.teams'); }

// ── review: a pick waiting over halftime plays the side picked (newRound applies picks after the swap) ─────────────
{ const S = midPick(); const { newRound, DEFAULT_RULES: R } = await import('../dist/arena-defuse.js'); S.act('Bob', { type: 'team', team: 't' }, GUEST);
  const d = S.d(); d.n = (d.rules || R).win - 1; newRound(S.G, S.P, S.t);
  ok(S.side('Bob') === 't' && S.side('Host') === 't', 'halftime: Bob joins T as picked, the host swaps CT → T · Bob ' + S.side('Bob') + ' host ' + S.side('Host')); }
// ── review: a pick, the person leaves and the host restarts within the 10 s: the side is kept for a rejoin, no stale move ─
{ const S = midPick(); S.act('Bob', { type: 'team', team: 'ct' }, GUEST); S.P.splice(S.P.findIndex(p => p.name === 'Bob'), 1);
  S.act('Host', { type: 'restart' }); ok(S.side('Bob') === 'ct' && forgetPending(S.G, 'Bob') === false && !(S.d().botMoves || []).length, 'restart while Bob is away: CT kept for his rejoin, nothing left to forget · ' + S.side('Bob')); }

// ── the room calls it on Leave / gone, not on a reloaded page ──────────────────────────────────────────────────────
{ const { readFileSync } = await import('node:fs'); const src = readFileSync(new URL('../lan/room.mjs', import.meta.url), 'utf8');
  ok(/forgetPending\}=await import/.test(src) && /function left\(id\)\{[^\n]*leftNames\.set\([^\n]*remove\(id\);\}/.test(src), 'lan/room.mjs: left() notes who left');
  ok(/function forgetLeft\(now\)\{[^\n]*now-t>10000[^\n]*forgetPending\(world\.operations\?\.game,n\)\)combatDirty=true/.test(src) && /some\(q=>String\(q\.name\)\.trim\(\)\.toLowerCase\(\)===n\)\)\{leftNames\.delete\(n\);continue;\}/.test(src), 'forgetLeft: not back within 10 s → the pick goes (a frame); back in time (a reload) → kept');
  ok(/'\/api\/leave'&&req\.method==='POST'\)\{left\(p\.token\)/.test(src) && /closedAt>10000\)\|\|\(!p\.streamed&&Date\.now\(\)-p\.seen>10000\)\)left\(p\.token\);\/\*[^*]*\*\/forgetLeft\(Date\.now\(\)\);/.test(src), 'left() on Leave and on gone (quiet / stream closed); the tick sweeps');
  ok(/\(!q\.stream\|\|Date\.now\(\)-q\.seen>3000\)\)remove\(q\.token\)/.test(src), 'a reloaded page taking its seat back: remove() (the pick is kept)'); }

console.log(fails ? `\n${fails} of ${n} checks FAILED` : `\nAll ${n} checks passed`); process.exit(fails ? 1 : 0);
