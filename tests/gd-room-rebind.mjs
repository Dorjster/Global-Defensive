// The desktop app rebinds the room between local-only and LAN hosting (room.rebind). A Global Defensive match keeps
// running across it — the same match, its tick still moving the round and the bots — and players already in come back
// on their own (their event stream drops; the page reconnects with its token). Also the room's identity and its data
// folder (dataDir: room-code.txt, lan-tls.json, gd-skins.json; savePath still accepted as its folder), no Infra routes,
// and close() stopping it. (Replaces Infra Simulator's room-rebind, which earned a campaign level across the rebind.)
import assert from 'node:assert/strict';
import { mkdtemp, readFile, stat } from 'node:fs/promises';
import os from 'node:os'; import path from 'node:path';
import { startRoom } from '../lan/room.mjs';
import { NET_PROTOCOL } from '../dist/arena-logic.js';
let n = 0; const ok = (name, c, d = '') => { n++; assert(c, name + (d ? ' · ' + d : '')); };
const wait = ms => new Promise(r => setTimeout(r, ms));
const until = async (f, ms = 8000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await f()) return true; await wait(50); } return !!(await f()); };
const dir = await mkdtemp(path.join(os.tmpdir(), 'gd-rebind-'));
const room = await startRoom({ port: 0, bind: '127.0.0.1', dataDir: dir, roomCode: 'REBIND', hostKey: 'hk', mapsDir: path.join(dir, 'maps'), assetsDir: path.join(dir, 'assets'), log: () => {}, error: () => {} });
const port = room.port, base = 'http://127.0.0.1:' + port;
const req = (r, b, t) => fetch(base + '/api/' + r, { method: b === undefined ? 'GET' : 'POST', headers: { 'Content-Type': 'application/json', ...(t ? { 'X-Player-Token': t } : {}) }, ...(b === undefined ? {} : { body: JSON.stringify(b) }) }).then(async x => ({ status: x.status, body: await x.json().catch(() => ({})) }));
const post = (r, b, t) => req(r, b ?? {}, t);

// ── Identity: Global Defensive's room, never taken for an Infra Simulator one ──
{ const r = (await req('room')).body;
  ok('/api/room: protocol gd-lan-v1, app global-defensive, the gd1-5 net protocol', r.protocol === 'gd-lan-v1' && r.app === 'global-defensive' && r.gd === NET_PROTOCOL && NET_PROTOCOL === 'gd1-5', JSON.stringify(r).slice(0, 200));
  ok('…12 players, no match yet (mode free), no campaign or Payday in it', r.maxPlayers === 12 && r.mode === 'free' && !('campaign' in r) && !('payday' in r), JSON.stringify(r).slice(0, 300));
  const tls = JSON.parse(await readFile(path.join(dir, 'lan-tls.json'), 'utf8').catch(() => '{}'));
  ok('the HTTPS twin\'s key was made here, in the data folder (lan-tls.json: key + certificate)', /BEGIN PRIVATE KEY/.test(tls.key || '') && /BEGIN CERTIFICATE/.test(tls.cert || '') && room.securePort > 0);
  ok('the room reports its data folder', room.dataDir === path.resolve(dir), room.dataDir); }

// ── A match: the host starts Defuse on dust2 with bots and a 3 s freeze (1.9.4: was 1 s — on a loaded machine (CI) the
// requests between the start and the freeze check took over a second once and the round was already live) ──
const h = (await post('join', { code: 'REBIND', name: 'Ann', hostKey: 'hk' })).body, g = (await post('join', { code: 'REBIND', name: 'Bo' })).body;
ok('host and guest joined; the join reply carries the gd-1 world and the net protocol', !!h.token && !!g.token && h.isHost && !g.isHost && h.world?.format === 'gd-1' && h.world.operations?.mode === 'free' && h.gd === NET_PROTOCOL, JSON.stringify(h).slice(0, 200));
for (const t of ['role', 'chat', 'ping']) { const r = await post(t, { role: 'operations', text: 'hi', x: 0, y: 1, z: 0 }, h.token); ok('/api/' + t + ' (Infra Simulator\'s) is gone: 404', r.status === 404, JSON.stringify(r)); }
{ const mp = await readFile(new URL('../dist/multiplayer.js', import.meta.url), 'utf8'), fn = mp.match(/function setRole\(value\)\{[^}]*\}/)?.[0] || ''; ok('the page\'s setRole (run on every join, rejoin and rebind) never posts /api/role, which this room dropped: no 404 "Not found" toast', !!fn && !/post\(/.test(fn), fn); }
let rev = h.revision;
const act = async (a, tok = h.token) => { let r; for (let i = 0; i < 5; i++) { r = await post('action', { revision: rev, action: a }, tok); if (r.status !== 409) break; rev = r.body.revision; } rev = r.body.revision ?? rev; return r; };
{ const r = await act({ type: 'engineering', action: { type: 'mode', mode: 'free' } }, g.token); ok('a guest can\'t start or end the match', r.status === 403 && /Host only/.test(r.body.error), JSON.stringify(r)); }
{ const r = await act({ type: 'engineering', action: { type: 'mode', mode: 'arena', kind: 'defuse', map: 'dust2', bots: 4, freeze: 3 } });
  ok('the host starts Defuse on dust2: the reply carries the new world', r.status === 200 && r.body.world?.operations?.mode === 'arena' && r.body.world.operations.arena.map === 'dust2', JSON.stringify(r.body).slice(0, 200)); }
const game = () => room.world.operations.game, match = game().arena.match;
ok('the room\'s game is the match: { version, mode, payday false, arena, combat } only', JSON.stringify(Object.keys(game()).sort()) === JSON.stringify(['arena', 'combat', 'mode', 'payday', 'version']), JSON.stringify(Object.keys(game())));
{ const r = (await req('room')).body; ok('/api/room says the match', r.mode === 'arena', r.mode); }
ok('the round starts in the freeze', game().combat.d.round.phase === 'freeze', game().combat.d.round.phase);

// ── Rebind twice during the freeze (the call the desktop's LAN switch makes; both on 127.0.0.1 so the test never opens a port to the network — the 0.0.0.0 bind itself is not run here) ──
await room.rebind('127.0.0.1', port); await room.rebind('127.0.0.1', port);
ok('same port after two rebinds', room.port === port, room.port + ' vs ' + port);
ok('the same match after the rebinds', game().arena.match === match && game().mode === 'arena');
ok('the tick ran on: the freeze ended, the round is live', await until(() => game().combat.d.round.phase === 'live'), game().combat.d.round.phase);
{ const bot = () => game().arena.bots.map(b => [Math.round(b.x * 10), Math.round(b.z * 10)].join()).join('|'), b0 = bot();
  ok('…and the bots move (the arena tick, 20 Hz)', await until(() => bot() !== b0, 6000)); }

// ── Players already in come back with their tokens: their stream reopens with the match as it is now ──
ok('the host\'s token still counts after the rebinds', (await req('players-check?token=' + h.token)).status === 200);
{ const ac = new AbortController(), types = []; let frame = null;
  fetch(base + '/api/events?token=' + g.token, { signal: ac.signal }).then(async r => { const rd = r.body.getReader(), dec = new TextDecoder(); let buf = '';
    for (;;) { const { value, done } = await rd.read(); if (done) break; buf += dec.decode(value, { stream: true }); let i;
      while ((i = buf.indexOf('\n\n')) >= 0) { const msg = buf.slice(0, i); buf = buf.slice(i + 2); const type = /^event: (.*)$/m.exec(msg)?.[1], data = /^data: (.*)$/m.exec(msg)?.[1]; if (!type || !data) continue; types.push(type); if (type === 'combat' && !frame) { const d = JSON.parse(data); if (d.arena) frame = d; } } } }).catch(() => {});
  ok('the guest\'s reconnected stream gets the world and the match (a combat frame with the arena)', await until(() => types.includes('world') && !!frame), types.join());
  ok('…the same match, live', frame?.arena?.match === match && frame.match === match && frame.d?.round?.phase === 'live', JSON.stringify({ m: frame?.arena?.match, p: frame?.d?.round?.phase }));
  const r = await act({ type: 'arena', action: { type: 'knife', knife: 'butterfly' } }, g.token);
  ok('the guest plays on: an arena action goes through and the reply is a GD frame (no world snapshot)', r.status === 200 && !!r.body.gd && !r.body.world && game().arena.knives.bo === 'butterfly', JSON.stringify(r.body).slice(0, 200));
  ac.abort(); }

// ── Leaving the match ('free': the menu) ──
{ const r = await act({ type: 'engineering', action: { type: 'mode', mode: 'free' } });
  ok('the host ends the match: no match, the reply\'s world says so', r.status === 200 && game().mode === 'free' && !game().arena && r.body.world?.operations?.mode === 'free', JSON.stringify(r.body).slice(0, 200)); }

await room.close();
ok('the skins save is in the data folder (gd-skins.json, written on close)', !!(await stat(path.join(dir, 'gd-skins.json')).catch(() => null)));
await assert.rejects(fetch(base + '/api/room'), 'listener closed'); n++;

// ── savePath (a file path, as Infra Simulator's room took it, and the browser tests pass it) is the data folder's alias ──
{ const d2 = await mkdtemp(path.join(os.tmpdir(), 'gd-rebind-sp-')), r2 = await startRoom({ port: 0, bind: '127.0.0.1', savePath: path.join(d2, 's.json'), hostKey: 'hk', mapsDir: path.join(d2, 'maps'), assetsDir: path.join(d2, 'assets'), log: () => {}, error: () => {} });
  const code = (await readFile(path.join(d2, 'room-code.txt'), 'utf8')).trim();
  ok('savePath: its folder holds room-code.txt (6 hex) and lan-tls.json', r2.dataDir === path.resolve(d2) && /^[0-9A-F]{6}$/.test(code) && code === r2.roomCode && !!(await stat(path.join(d2, 'lan-tls.json')).catch(() => null)), code);
  await r2.close();
  const r3 = await startRoom({ port: 0, bind: '127.0.0.1', dataDir: d2, hostKey: 'hk', mapsDir: path.join(d2, 'maps'), assetsDir: path.join(d2, 'assets'), log: () => {}, error: () => {} });
  ok('a restarted room keeps its code (guests rejoin with the same one)', r3.roomCode === code, r3.roomCode + ' vs ' + code); await r3.close(); }

console.log('PASS: gd-room-rebind · ' + n + ' checks (an arena match survives two rebinds: same match, the round and bots tick on, tokens and streams come back; gd-lan-v1 / global-defensive identity; the data folder; no Infra routes; close)');
process.exit(0);
