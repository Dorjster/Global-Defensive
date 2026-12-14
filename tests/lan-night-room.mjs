// LAN Night Defuse through the real room server (GD 1.9.6, owner: "night mode can be lan played"): players made of plain
// HTTP, as tests/lan-defuse-room.mjs. The host starts Night Defuse; a friend joins and gets the night; the friend's
// flashlight bit reaches the host; the friend buys the goggles and the Tactical Flashlight; only the host sets Moonlight.
//   node tests/lan-night-room.mjs
import { spawn } from 'node:child_process'; import { mkdtempSync, existsSync, readFileSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { ARENA_MAPS, useMapFile } from '../dist/arena-maps.js'; import { ARENA } from '../dist/facility-layout.js';
const CODE = 'NIGHT1', HU = 2.54 / 16.5;
for (const id of ['dust2', 'mirage', 'inferno', 'nuke', 'cache', 'anubis', 'ancient', 'overpass']) if (existsSync('user-maps/' + id + '.bsp')) useMapFile(id, readFileSync('user-maps/' + id + '.bsp'));   // (the maps the room has, as each player's game has them)
const server = spawn(process.execPath, ['lan/server.mjs'], { env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: CODE, HOST_KEY: 'k', CAMPAIGN_SAVE: path.join(mkdtempSync(path.join(os.tmpdir(), 'rm-')), 's.json') }, stdio: ['ignore', 'pipe', 'pipe'] });
process.on('exit', () => { try { server.kill(); } catch {} });
const base = await new Promise((r, j) => { const t = setTimeout(() => j(Error('no server')), 30000); server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) { clearTimeout(t); r('http://127.0.0.1:' + m[1]); } }); });
let pass = 0, fail = 0; const check = (name, ok, info = '') => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + name + (info ? ' · ' + info : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
// The game in the room's snapshot: operations.mode, .arena, .combat (the client puts them together as operations.game).
const gameOf = w => { const o = w?.operations; return o ? { mode: o.mode, arena: o.arena, combat: o.combat } : null; };
const until = async (f, ms = 8000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (f()) return true; await sleep(50); } return !!f(); };
// A player: joins, keeps its event stream (world + combat), stands where the host sends it (its spawn order), posts its
// pose ten times a second while in the arena, and can act or leave.
async function player(name, host = false) {
  const j = await (await fetch(base + '/api/join', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, code: CODE, ...(host ? { hostKey: 'k' } : {}) }) })).json();
  if (!j.token) return { error: j.error || 'no token' };
  const P = { name: j.name, token: j.token, world: j.world, revision: j.revision, combat: gameOf(j.world)?.combat || null, players: j.players || [], ac: new AbortController(), alive: true, at: null, events: {}, arev: j.arev || 0, lrev: j.lrev || 0 };
  // A Global Defensive frame (stream or reply), applied as multiplayer.js does: the arena by arev, loadouts by lrev.
  P.gd = x => { const o = P.world?.operations; if (x.arena && o && (x.arev || 0) > P.arev) { P.arev = x.arev; o.arena = x.arena; P.lrev = Math.max(P.lrev, x.lrev || 0); } if (x.loadout && o?.arena && (x.lrev || 0) > P.lrev) { P.lrev = x.lrev; o.arena.loadout = x.loadout; } delete x.arena; delete x.loadout; if (!P.combat || (x.rev || 0) >= (P.combat.rev || 0)) P.combat = x; };
  const H = { 'content-type': 'application/json', 'x-player-token': P.token };
  fetch(base + '/api/events?token=' + P.token, { signal: P.ac.signal }).then(async res => { const rd = res.body.getReader(), dec = new TextDecoder(); let buf = '';
    for (;;) { const { value, done } = await rd.read(); if (done) break; buf += dec.decode(value, { stream: true }); let i;
      while ((i = buf.indexOf('\n\n')) >= 0) { const chunk = buf.slice(0, i); buf = buf.slice(i + 2); const ev = /event: (\w+)/.exec(chunk)?.[1], data = /data: (.*)/s.exec(chunk)?.[1]; if (!ev || !data) continue;
        try { const x = JSON.parse(data); P.events[ev] = (P.events[ev] || 0) + 1; if (ev === 'world') { P.world = x.world; P.revision = x.revision; if (gameOf(x.world)?.combat) P.combat = gameOf(x.world).combat; } else if (ev === 'combat') P.gd(x); else if (ev === 'players') P.players = x; } catch {} } } }).catch(() => {});
  const game = () => gameOf(P.world);
  (async () => { while (P.alive) { const g = game(), s = P.combat?.spawnTo?.[P.name.toLowerCase()], M = ARENA_MAPS[g?.arena?.map];
      if (g?.mode === 'arena' && M) { if (s && s.at !== P.spawnAt) { P.spawnAt = s.at; P.at = { x: s.x, y: (s.y ?? 0) + 9.7, z: s.z }; } if (!P.at && M.t?.[0]) P.at = { x: ARENA.cx + M.t[0][0], y: 9.7 + (M.nav?.floorAt(M.t[0][0], M.t[0][1]) || 0), z: ARENA.cz + M.t[0][1] };   // (a map only in a file this process hasn't read: wait for the spawn order)
        if (P.at) await fetch(base + '/api/pose', { method: 'POST', headers: H, body: JSON.stringify({ pose: { ...P.at, yaw: 0, ...(P.fl ? { fl: 1 } : {}) } }) }).catch(() => {}); }
      await sleep(100); } })();
  P.act = async a => { for (let k = 0; k < 4; k++) { const r = await (await fetch(base + '/api/action', { method: 'POST', headers: H, body: JSON.stringify({ revision: P.revision, action: a }) })).json().catch(e => ({ error: e.message })); if (r.world) { P.world = r.world; P.revision = r.revision ?? P.revision; if (gameOf(r.world)?.combat) P.combat = gameOf(r.world).combat; } if (r.gd) P.gd(r.gd); if (!/World changed/.test(r.error || '')) return r; } };   // (a world action carries the revision it was meant for: retried on the latest)
  P.leave = async () => { P.alive = false; await fetch(base + '/api/leave?token=' + P.token, { method: 'POST' }).catch(() => {}); P.ac.abort(); };   // (as the page does on closing)
  P.drop = () => { P.alive = false; P.ac.abort(); };   // (the connection just lost: a crash, the network)
  return P;
}
const { isNight, moonOf, hasStrong } = await import('../dist/gd-night.js');
try {
  const host = await player('Host', true); check('the host joins the room', !host.error, host.error || '');
  const st = await host.act({ type: 'engineering', action: { type: 'mode', mode: 'arena', kind: 'night', map: 'dust2', bots: 2, difficulty: 'normal', lobby: true, warmup: 120, freeze: 15 } });
  check('the host starts Night Defuse on Dust II', await until(() => isNight(gameOf(host.world)) && host.combat?.d), JSON.stringify(st).slice(0, 160));
  const bo = await player('Bo'); check('Bo joins', !bo.error, bo.error || '');
  check('Bo gets the night (the same match flag)', await until(() => isNight(gameOf(bo.world)) && gameOf(bo.world)?.combat?.d !== undefined || isNight(gameOf(bo.world))));
  await until(() => bo.combat?.d?.teams?.bo === 't' || bo.combat?.d?.teams?.bo === 'ct', 8000);
  bo.fl = true; check('Bo’s flashlight bit reaches the host', await until(() => host.players.find(p => p.name === 'Bo')?.pose?.fl === 1, 6000), JSON.stringify(host.players.find(p => p.name === 'Bo')?.pose || null).slice(0, 160));
  bo.fl = false; check('and its switching off', await until(() => host.players.find(p => p.name === 'Bo')?.pose && host.players.find(p => p.name === 'Bo').pose.fl === undefined, 6000));
  await until(() => !!bo.at, 8000); const b1 = await bo.act({ type: 'arena', action: { type: 'buy-sfl', ...(bo.at || {}) } }), b2 = await bo.act({ type: 'arena', action: { type: 'buy-nv', ...(bo.at || {}) } });
  check('Bo buys the Tactical Flashlight ($500 of his $800)', await until(() => hasStrong({ combat: host.combat }, 'Bo')), JSON.stringify(b1).slice(0, 160));
  check('the goggles ($3,500) are refused for money, not as an unknown item', !!b2?.error && !/unknown|night defuse only/i.test(b2.error), b2?.error || JSON.stringify(b2).slice(0, 160));
  check('the host sees Bo’s Tactical Flashlight (others draw his stronger beam)', hasStrong({ combat: host.combat }, 'Bo'));
  const m0 = await bo.act({ type: 'arena', action: { type: 'settings', moon: 80 } }); check('Bo (not the host) cannot set Moonlight', /host/i.test(JSON.stringify(m0)) && moonOf(gameOf(host.world)) === 25, JSON.stringify(m0).slice(0, 160));
  const m1 = await host.act({ type: 'arena', action: { type: 'settings', moon: 60 } }); check('the host sets Moonlight 60 %, Bo gets it', await until(() => moonOf(gameOf(bo.world)) === 60), JSON.stringify(m1).slice(0, 160));
  await bo.leave(); await host.leave();
} catch (e) { check('no crash', false, e.stack || String(e)); }
console.log((fail ? 'FAIL' : 'PASS') + ': lan-night-room · ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
