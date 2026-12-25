// The room closes at once even while a connection is still open (1.9.13): the desktop app's Quit awaits room.close()
// before it exits. server.close() waits for every open connection, and the room used to cut them only after that wait
// resolved, so a request the page still held open kept the app from quitting (Windows smoke: "still running after 20 s").
//   node tests/gd-room-close.mjs
import os from 'node:os'; import path from 'node:path'; import net from 'node:net'; import { mkdtempSync, mkdirSync } from 'node:fs';
import { startRoom } from '../lan/room.mjs';
let n = 0, bad = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('FAIL ' + m); } else console.log('PASS ' + m); };
const tmp = mkdtempSync(path.join(os.tmpdir(), 'gdclose-')); mkdirSync(tmp + '/maps'); mkdirSync(tmp + '/assets');
const room = await startRoom({ port: 0, bind: '127.0.0.1', savePath: path.join(tmp, 's.json'), roomCode: 'CLOSE1', hostKey: 'k', mapsDir: tmp + '/maps', assetsDir: tmp + '/assets', log: () => {}, error: () => {} });
// A request still in flight: headers sent, the body promised but never finished.
const sock = net.connect(room.port, '127.0.0.1'); await new Promise(r => sock.once('connect', r));
sock.write('POST /api/join HTTP/1.1\r\nHost: 127.0.0.1\r\nContent-Type: application/json\r\nContent-Length: 1000\r\n\r\n{"code":'); sock.on('error', () => {});
await new Promise(r => setTimeout(r, 150));
const t0 = Date.now(); const done = await Promise.race([room.close().then(() => true), new Promise(r => setTimeout(() => r(false), 3000))]);
ok(done && Date.now() - t0 < 2000, 'room.close() finishes with a request still open (' + (Date.now() - t0) + ' ms)');
sock.destroy();
console.log((bad ? 'FAIL' : 'PASS') + ': gd-room-close · ' + (n - bad) + '/' + n + ' checks'); process.exit(bad ? 1 : 0);
