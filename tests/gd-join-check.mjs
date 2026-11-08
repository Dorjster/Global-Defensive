// The Join form's check of a typed address (gd-menu.js) and what a Global Defensive room tells another page about itself
// (lan/room.mjs). Before the Join form leaves for a typed address it reads that address's /api/room from its own page —
// a cross-origin request. A Global Defensive room answers it with its ids only ({protocol, gd, app}, readable from any
// page: Access-Control-Allow-Origin *), never the passcode, the host key or the addresses; every other cross-origin
// request is still refused (403). The form goes only to a room that says app 'global-defensive' and protocol 'gd-lan-v1':
// an Infra Simulator room (it says 'infra-lan-v1' / 'infra-simulator', or, as Infra Simulator 53 does, will not answer
// another page at all) and anything else on the port are refused with a reason; nothing there at all is "Can't reach".
import assert from 'node:assert/strict';
import { mkdtemp, readFile } from 'node:fs/promises';
import http from 'node:http'; import os from 'node:os'; import path from 'node:path';
import { startRoom } from '../lan/room.mjs';
import { joinRefusal } from '../dist/gd-menu.js';
let n = 0; const ok = (name, c, d = '') => { n++; assert(c, name + (d ? ' · ' + d : '')); };

// ── The verdict, on its own ──
ok('a Global Defensive room: joined (no refusal)', joinRefusal({ protocol: 'gd-lan-v1', gd: 'gd1-1', app: 'global-defensive' }, true) === null);
ok('…the full same-origin answer too', joinRefusal({ protocol: 'gd-lan-v1', app: 'global-defensive', roomCode: 'X', players: 2 }, true) === null);
ok('an Infra Simulator room that says so: refused as Infra Simulator (by protocol)', joinRefusal({ protocol: 'infra-lan-v1' }, true) === 'infra');
ok('…or by app id', joinRefusal({ protocol: 'x', app: 'infra-simulator' }, true) === 'infra');
ok('a gd-lan-v1 room from another app: refused', joinRefusal({ protocol: 'gd-lan-v1', app: 'something-else' }, true) === 'other');
ok('a global-defensive app on another protocol: refused', joinRefusal({ protocol: 'gd-lan-v2', app: 'global-defensive' }, true) === 'other');
ok('a page that answers but is not JSON ({}): refused', joinRefusal({}, true) === 'other');
ok('it answered but could not be read from this page (Infra Simulator 53: 403, no CORS): refused, may be Infra', joinRefusal(null, true) === 'other');
ok('nothing answered: Can\'t reach', joinRefusal(null, false) === 'unreachable');

// ── The page uses it: /api/room asked first, the refusal shown, the redirect only after it ──
{ const src = await readFile(new URL('../dist/gd-menu.js', import.meta.url), 'utf8'), at = src.indexOf("el.querySelector('#ss-join').addEventListener"), h = src.slice(at, at + 4000);
  const q = h.indexOf("fetch(url.origin + '/api/room'"), v = h.indexOf('joinRefusal(room, reachable)'), go = h.indexOf('location.href = url.href');
  ok('the Join handler asks the address\'s /api/room, then joinRefusal, then goes there', at > 0 && q > 0 && v > q && go > v, [at, q, v, go].join());
  ok('…the three refusal texts: Can\'t reach (firewall: Global Defensive), Infra Simulator game, may be Infra Simulator', /Can't reach[\s\S]*allow Global Defensive through the firewall/.test(h) && /That is an Infra Simulator game, not Global Defensive\./.test(h) && /It may be an Infra Simulator game, or another program on that port\./.test(h));
  ok('…the default port is 8090', /ROOM_PORT = '8090'/.test(src) && /if \(!url\.port\) url\.port = ROOM_PORT/.test(h)); }

// ── A real room: what another page can read, and what it cannot ──
const dir = await mkdtemp(path.join(os.tmpdir(), 'gd-join-check-'));
const room = await startRoom({ port: 0, bind: '127.0.0.1', dataDir: dir, roomCode: 'JCHK01', hostKey: 'secret-host-key', mapsDir: path.join(dir, 'maps'), assetsDir: path.join(dir, 'assets'), log: () => {}, error: () => {} });
const base = 'http://127.0.0.1:' + room.port, other = { Origin: 'http://192.168.1.9:8090' };
try {
  { const r = await fetch(base + '/api/room', { headers: other }), t = await r.text(), d = JSON.parse(t);
    ok('cross-origin GET /api/room: 200, readable from any page (Access-Control-Allow-Origin *)', r.status === 200 && r.headers.get('access-control-allow-origin') === '*', r.status + ' ' + r.headers.get('access-control-allow-origin'));
    ok('…only the ids: protocol gd-lan-v1, gd, app global-defensive', JSON.stringify(Object.keys(d).sort()) === '["app","gd","protocol"]' && d.protocol === 'gd-lan-v1' && d.app === 'global-defensive' && typeof d.gd === 'string', t);
    ok('…never the passcode, the host key or the addresses', !/JCHK01|secret-host-key|roomCode|hostKey|addresses|securePort/.test(t), t);
    ok('…not cached', /no-store/.test(r.headers.get('cache-control') || ''));
    ok('…and the Join form takes it for a Global Defensive room', joinRefusal(d, true) === null); }
  { const r = await fetch(base + '/api/room', { headers: { Origin: 'https://192.168.1.9:8091' } }), d = await r.json();
    ok('…the same from an https page', r.status === 200 && JSON.stringify(Object.keys(d).sort()) === '["app","gd","protocol"]'); }
  { const r = await fetch(base + '/api/join', { method: 'POST', headers: { ...other, 'Content-Type': 'application/json' }, body: JSON.stringify({ code: 'JCHK01', name: 'Mallory' }) });
    ok('cross-origin POST /api/join (the right passcode): still 403, nobody joined', r.status === 403 && !r.headers.get('access-control-allow-origin') && room.players?.size !== 1, r.status); }
  for (const p of ['/api/user-maps', '/api/user-assets', '/api/players-check?token=x', '/api/lineups/dust2', '/']) {
    const r = await fetch(base + p, { headers: other }); ok('cross-origin GET ' + p + ': 403, no CORS header', r.status === 403 && !r.headers.get('access-control-allow-origin'), r.status + ' ' + r.headers.get('access-control-allow-origin')); }
  { const r = await fetch(base + '/api/room', { method: 'POST', headers: other }); ok('cross-origin POST /api/room: 403', r.status === 403); }
  { const r = await fetch(base + '/api/room', { headers: { Origin: base } }), d = await r.json();
    ok('same-origin GET /api/room (this computer, no host yet): the full answer with the passcode and key (the host\'s own page)', r.status === 200 && d.roomCode === 'JCHK01' && d.hostKey === 'secret-host-key' && Array.isArray(d.addresses) && !r.headers.get('access-control-allow-origin'), JSON.stringify(d).slice(0, 200)); }
  { const r = await fetch(base + '/api/room'), d = await r.json();
    ok('no Origin (curl, the desktop): the full answer', r.status === 200 && d.maxPlayers === 12 && d.app === 'global-defensive' && 'players' in d); }
  // An Infra Simulator 53 room as seen from the Join form: it refuses another page (403, no CORS) — in the browser the
  // fetch rejects (room null) and the no-cors probe resolves (reachable) — so the form says it may be Infra Simulator's.
  { const infra = http.createServer((req, res) => { if (req.headers.origin) { res.writeHead(403, { 'Content-Type': 'application/json' }); res.end('{"error":"Use this server address directly"}'); return; } res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ protocol: 'infra-lan-v1', app: 'infra-simulator' })); });
    const ip = await new Promise(r => infra.listen(0, '127.0.0.1', () => r(infra.address().port)));
    try { const r = await fetch('http://127.0.0.1:' + ip + '/api/room', { headers: other });
      const readable = r.headers.get('access-control-allow-origin') ? await r.json() : null;   // (what a browser lets the page read)
      ok('an Infra Simulator 53 room: unreadable from another page, answered → refused (may be Infra Simulator)', readable === null && joinRefusal(readable, true) === 'other');
      const d = await (await fetch('http://127.0.0.1:' + ip + '/api/room')).json();
      ok('…and should one ever answer with its ids: refused as Infra Simulator', joinRefusal(d, true) === 'infra'); }
    finally { infra.close(); } }
} finally { await room.close?.(); }
console.log('PASS: gd-join-check · ' + n + ' checks');
process.exit(0);
