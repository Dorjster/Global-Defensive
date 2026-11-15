// b12 radar — the host decides who is spotted (dist/gd-radar-spot.js, lan/room.mjs) and relays CS2 player pings to one
// side only. Part 1: the spotting rule alone (CS2's radarvisdistance 1000 HU all round, radarvismaxdot .996 beyond, dead
// players spot nobody, team mates never "spotted", an unsuppressed shot near an enemy flashes, a suppressed one never).
// Part 2: through the real room server with plain HTTP players (no browser): two Terrorists and a Counter-Terrorist on
// the built-in Dust II, round freeze time 0 — the roster each page gets carries 'sp' as the host decides it (near and in
// sight: 1; far behind the map's walls: 0), and a ping reaches the sender's side, never the enemy, with CS2's 5 tokens.
//   node tests/gd-radar-spot.mjs
import { createSpotter, spotAngleOk, RADARVIS_DISTANCE, HU, HEARD_MS, QUIET } from '../dist/gd-radar-spot.js';
import { ARENA_MAPS } from '../dist/arena-maps.js'; import { ARENA } from '../dist/facility-layout.js';
import { spawn } from 'node:child_process'; import { mkdtempSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
let pass = 0, fail = 0; const check = (name, ok, info = '') => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + name + (info !== '' ? ' · ' + info : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ---- Part 1: the rule --------------------------------------------------------------------------------------------
{ check('radarvisdistance = 1000 HU in game units', Math.abs(RADARVIS_DISTANCE - 1000 * HU) < 1e-9 && Math.abs(RADARVIS_DISTANCE - 153.94) < .01, RADARVIS_DISTANCE.toFixed(2));
  // camera forward = (−sin yaw, −cos yaw): yaw 0 looks toward −z
  check('within 1000 HU: spotted whatever way he looks (behind him too)', spotAngleOk(0, 0, 0, 0, 100) && spotAngleOk(0, 0, Math.PI / 2, 0, -150));
  check('beyond 1000 HU: only when pointed at within radarvismaxdot .996 (5.1°)', spotAngleOk(0, 0, 0, 0, -400) && spotAngleOk(0, 0, 0, Math.tan(5 * Math.PI / 180) * 400, -400) && !spotAngleOk(0, 0, 0, Math.tan(6 * Math.PI / 180) * 400, -400) && !spotAngleOk(0, 0, Math.PI, 0, -400));
  let walls = false; const sp = createSpotter(() => !walls);
  const pl = (name, x, z, yaw = 0, extra = {}) => ({ name, pose: { x, y: 9.7, z, yaw, crouched: false, shot: { n: 0 }, weapon: 'ak', ...extra } });
  const game = { mode: 'arena', combat: { d: { teams: { ann: 't', bob: 't', cid: 'ct', dan: 'ct' }, round: { id: 1 } }, down: {} } };
  let L = [pl('Ann', 0, 0), pl('Bob', 500, 500), pl('Cid', 0, 100), pl('Dan', 900, 900, 0)]; let t = 1e6;
  let s = sp.tick(game, L, t); check('an enemy 100 units away in sight is spotted (1); team mates far from every enemy are not', s.get('cid') === 1 && s.get('ann') === 1 && s.get('bob') === 0 && s.get('dan') === 0, JSON.stringify([...s]));
  walls = true; t += 100; s = sp.tick(game, L, t); check('…walls between: nobody spotted', [...s.values()].every(v => v === 0), JSON.stringify([...s]));
  walls = false; game.combat.down.ann = { until: t + 1e6 }; t += 100; s = sp.tick(game, L, t); check('a dead player spots nobody (and is not "spotted")', s.get('cid') === 0 && s.get('ann') === 0, JSON.stringify([...s]));
  delete game.combat.down.ann; L[2] = pl('Cid', 0, 60, 0, { shot: { n: 0 } }); t += 100; walls = true; sp.tick(game, L, t);
  L[2] = pl('Cid', 0, 60, 0, { shot: { n: 1 } }); t += 100; s = sp.tick(game, L, t); check('an unsuppressed shot within earshot of an enemy, behind a wall: flashes (2)', s.get('cid') === 2, JSON.stringify([...s]));
  t += HEARD_MS + 100; s = sp.tick(game, L, t); check('…for HEARD_MS only', s.get('cid') === 0);
  L[2] = pl('Cid', 0, 60, 0, { shot: { n: 2 }, weapon: 'm4s' }); t += 100; s = sp.tick(game, L, t); check('a suppressed gun (M4A1-S, USP-S, MP5-SD) never reveals', s.get('cid') === 0 && QUIET.has('usps') && QUIET.has('smg'));
  { walls = false; L = [pl('Ann', 0, 0), pl('Bob', 500, 500), pl('Cid', 0, 100), pl('Dan', 900, 900)]; t += 1000; s = sp.tick(game, L, t); const was = s.get('cid'); walls = true; L[2] = pl('Cid', 300, 300); s = sp.tick(game, L, t + 10);
    check('a teleport inside the 66 ms window gets a fresh answer (never the old spot\'s "spotted" on the new spot)', was === 1 && s.get('cid') === 0, was + ' → ' + s.get('cid')); walls = false; }
  const ro = [{ name: 'Ann' }, { name: 'Cid' }, { name: 'Zed' }]; sp.mark(ro); check('mark(): every arena player gets sp; others none', ro[0].sp === 0 && ro[1].sp === 0 && ro[2].sp === undefined, JSON.stringify(ro));
  // the cost: 10 players at 15 Hz — the rule's own work per tick (sight stubbed)
  const big = Array.from({ length: 10 }, (_, i) => pl('P' + i, i * 20, i * 13)); const g10 = { mode: 'arena', combat: { d: { teams: Object.fromEntries(big.map((b, i) => ['p' + i, i % 2 ? 'ct' : 't'])), round: { id: 1 } }, down: {} } }, sp2 = createSpotter(() => true);
  const t0 = performance.now(); for (let i = 0; i < 2000; i++) sp2.tick(g10, big, 1e7 + i * 70); const per = (performance.now() - t0) / 2000;
  check('10 players: one spotting tick well under 0.1 ms (sight lines aside)', per < .1, per.toFixed(4) + ' ms'); }

// ---- Part 2: through the room ------------------------------------------------------------------------------------
{ const CODE = 'SPOT01';
  const server = spawn(process.execPath, ['lan/server.mjs'], { env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: CODE, HOST_KEY: 'k', GD_MAPS_DIR: path.join(os.tmpdir(), 'no-maps-here'), CAMPAIGN_SAVE: path.join(mkdtempSync(path.join(os.tmpdir(), 'sp-')), 's.json') }, stdio: ['ignore', 'pipe', 'pipe'] });
  process.on('exit', () => { try { server.kill(); } catch {} }); let serr = ''; server.stderr.on('data', d => { serr += d; });
  const base = await new Promise((r, j) => { const t = setTimeout(() => j(Error('no server')), 30000); server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) { clearTimeout(t); r('http://127.0.0.1:' + m[1]); } }); });
  const gameOf = w => { const o = w?.operations; return o ? { mode: o.mode, arena: o.arena, combat: o.combat } : null; };
  async function player(name, host = false) {
    const j = await (await fetch(base + '/api/join', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, code: CODE, ...(host ? { hostKey: 'k' } : {}) }) })).json();
    const P = { name: j.name, token: j.token, world: j.world, revision: j.revision, combat: null, players: [], pings: [], ac: new AbortController(), alive: true, at: null, yaw: 0 };
    const H = { 'content-type': 'application/json', 'x-player-token': P.token };
    fetch(base + '/api/events?token=' + P.token, { signal: P.ac.signal }).then(async res => { const rd = res.body.getReader(), dec = new TextDecoder(); let buf = '';
      for (;;) { const { value, done } = await rd.read(); if (done) break; buf += dec.decode(value, { stream: true }); let i;
        while ((i = buf.indexOf('\n\n')) >= 0) { const chunk = buf.slice(0, i); buf = buf.slice(i + 2); const ev = /event: (\w+)/.exec(chunk)?.[1], data = /data: (.*)/s.exec(chunk)?.[1]; if (!ev || !data) continue;
          try { const x = JSON.parse(data); if (ev === 'world') { P.world = x.world; P.revision = x.revision; } else if (ev === 'combat') { if (!P.combat || (x.rev || 0) >= (P.combat.rev || 0)) P.combat = x; } else if (ev === 'players') { P.players = x; P.np = (P.np || 0) + 1; } else if (ev === 'gdping') P.pings.push(x); } catch {} } } }).catch(() => {});
    (async () => { while (P.alive) { if (P.at) await fetch(base + '/api/pose', { method: 'POST', headers: H, body: JSON.stringify({ pose: { ...P.at, yaw: P.yaw } }) }).catch(() => {}); await sleep(80); } })();
    P.act = async a => { for (let k = 0; k < 4; k++) { const r = await (await fetch(base + '/api/action', { method: 'POST', headers: H, body: JSON.stringify({ revision: P.revision, action: a }) })).json().catch(e => ({ error: e.message })); if (r.world) { P.world = r.world; P.revision = r.revision ?? P.revision; } if (!/World changed/.test(r.error || '')) return r; } };
    P.ping = async at => { const r = await fetch(base + '/api/gdping', { method: 'POST', headers: H, body: JSON.stringify(at) }); return { status: r.status, body: await r.json().catch(() => ({})) }; };
    P.leave = () => { P.alive = false; P.ac.abort(); };
    return P; }
  const until = async (f, ms = 10000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await f()) return true; await sleep(60); } return !!(await f()); };
  const host = await player('Hosta', true), mate = await player('Matey'), foe = await player('Foeman');
  await host.act({ type: 'engineering', action: { type: 'mode', mode: 'arena', kind: 'defuse', map: 'dust2', bots: 0, difficulty: 'normal', lobby: true, warmup: 120, freeze: 0 } });
  await sleep(400); const seco = await player('Secondo'); const ta = [await host.act({ type: 'arena', action: { type: 'team', team: 't' } }), await foe.act({ type: 'arena', action: { type: 'team', team: 'ct' } }), await mate.act({ type: 'arena', action: { type: 'team', team: 't' } }), await seco.act({ type: 'arena', action: { type: 'team', team: 'ct' } })].map(r => r?.error || 'ok');
  await sleep(400); await host.act({ type: 'arena', action: { type: 'settings', freeze: 0 } }); await host.act({ type: 'arena', action: { type: 'start-match' } });
  const live = await until(() => { const d = (host.combat || gameOf(host.world)?.combat)?.d; return d?.round?.phase === 'live' && d.teams?.hosta === 't' && d.teams?.matey === 't' && d.teams?.foeman === 'ct'; }, 20000);
  const d0 = (host.combat || gameOf(host.world)?.combat)?.d; check('a live round, freeze time 0: Hosta and Matey T, Foeman CT', live, JSON.stringify({ teams: d0?.teams, phase: d0?.round?.phase, ta }));
  // the spawns of the built-in Dust II (the map's own T / CT points, on its floor)
  const M = ARENA_MAPS.dust2, pt = ([x, z]) => ({ x: ARENA.cx + x, y: 9.7 + (M.nav?.floorAt?.(x, z) || 0), z: ARENA.cz + z }), ts = pt(M.t[0]), cs = pt(M.ct[0]);
  host.at = { ...ts }; mate.at = { x: ts.x + 3, y: ts.y, z: ts.z }; foe.at = { x: ts.x + 6, y: ts.y, z: ts.z + 2 };   // (the CT walks into the T spawn: 6 units away, in plain sight)
  seco.at = { ...cs }; await sleep(600);   const spOf = (P, n) => P.players.find(q => q.name === n)?.sp;
  const near = await until(() => spOf(foe, 'Foeman') === 1 && spOf(host, 'Foeman') === 1 && spOf(foe, 'Hosta') === 1, 6000);
  check('in sight 6 units apart: the host marks the CT spotted (sp 1) in every page\'s roster, and the Terrorists too', near, JSON.stringify(host.players.map(q => [q.name, q.sp])));
  const sec = host.players.find(q => q.name === 'Secondo')?.pose;
  check('the other CT, at the CT spawn across the map (walls between): not spotted (sp 0) in the same roster', spOf(host, 'Secondo') === 0 && spOf(mate, 'Secondo') === 0 && spOf(host, 'Foeman') === 1 && sec && Math.hypot(sec.x - cs.x, sec.z - cs.z) < 2, JSON.stringify(host.players.map(q => [q.name, q.sp, Math.round(q.pose?.x), Math.round(q.pose?.z)])));
  // pings
  const r1 = await host.ping({ x: ts.x + 20, y: ts.y - 9.7, z: ts.z + 5 }); await until(() => mate.pings.length > 0 && host.pings.length > 0, 3000); await sleep(300);
  check('a ping reaches the sender and his team mate…', r1.status === 200 && mate.pings.length === 1 && host.pings.length === 1 && mate.pings[0].name === 'Hosta' && Math.abs(mate.pings[0].x - ts.x - 20) < .01, JSON.stringify({ r1, mate: mate.pings, host: host.pings.length }));
  check('…never the enemy', foe.pings.length === 0, foe.pings.length);
  const rs = []; for (let i = 0; i < 5; i++) rs.push((await host.ping({ x: ts.x, y: ts.y, z: ts.z })).status);
  check('CS2\'s tokens: 5 pings, the 6th refused until a token comes back (player_ping_token_cooldown 20 s)', rs.slice(0, 4).every(s => s === 200) && rs[4] === 429, rs.join(','));
  const bad = await foe.ping({ x: 'nope', y: 0, z: 0 }); check('a malformed ping is refused', bad.status === 400, bad.status);
  if (serr) console.log('server stderr:', serr.slice(0, 1500)); for (const P of [host, mate, foe, seco]) P.leave(); server.kill(); }
console.log(`${pass}/${pass + fail}`); if (fail) { console.log('FAIL: gd-radar-spot'); process.exit(1); } console.log('PASS: gd-radar-spot · ' + pass + ' checks (host spotting by CS2\'s radarvis rule, sp in the roster, pings to one side with 5 tokens)'); process.exit(0);
