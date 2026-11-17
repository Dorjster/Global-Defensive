// `npm start` from a checkout finds the player's imports (lan/room.mjs gdUserDir): with no <repo>/user-maps or
// <repo>/user-assets, the room falls back to the desktop app's data folder (maps/, assets/) and says so; a repo folder
// that is there wins; explicit mapsDir / assetsDir always win; a room with its own data folder (every test, the browser
// runs) never touches the real app folder unless told to. The fake app folder holds a tiny CS2-format map (header only:
// parsed, never built) and a manifest.
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import os from 'node:os'; import path from 'node:path';
import { startRoom } from '../lan/room.mjs';
// GD_MAPS_DIR / GD_ASSETS_DIR are an explicit choice (they win, as mapsDir / assetsDir do): the full npm test runs with them
// set to the imported folders, so the fallback checks run without them and one check below sets them on purpose.
delete process.env.GD_MAPS_DIR; delete process.env.GD_ASSETS_DIR;
let n = 0; const ok = (name, c, d = '') => { n++; assert(c, name + (d ? ' · ' + d : '')); };
const tmp = await mkdtemp(path.join(os.tmpdir(), 'gd-dirs-')), repo = path.join(tmp, 'repo'), app = path.join(tmp, 'app');
// A "CS2M" map file: magic, header length at 8, the JSON header, one empty grid cell for the player and nade layers.
const cs2m = id => { const hj = Buffer.from(JSON.stringify({ id, grid: { cols: 1, rows: 1, x0: 0, y0: 0, step: 8 }, models: [{ mins: [-64, -64, 0], maxs: [64, 64, 64] }], entities: [] })), head = Buffer.alloc(12);
  head.write('CS2M', 0); head.writeUInt32LE(hj.length, 8); return Buffer.concat([head, hj, Buffer.alloc((4 - hj.length % 4) % 4), Buffer.alloc(16)]); };
await mkdir(repo, { recursive: true }); await mkdir(path.join(app, 'maps'), { recursive: true }); await mkdir(path.join(app, 'assets'), { recursive: true });
await writeFile(path.join(app, 'maps', 'mirage.bsp'), cs2m('mirage'));
await writeFile(path.join(app, 'assets', 'manifest.json'), JSON.stringify({ hash: 'appdir', models: { maps: {} } }));
const open = async opts => { const lines = []; const room = await startRoom({ port: 0, bind: '127.0.0.1', roomCode: 'DIRS01', hostKey: 'hk', log: m => lines.push(m), error: m => lines.push('ERR ' + m), ...opts });
  const get = r => fetch('http://127.0.0.1:' + room.port + r).then(x => x.json()); return { room, lines, get }; };

// ── No repo folders: the app's maps and models are the room's ──
{ const { room, lines, get } = await open({ dataDir: path.join(tmp, 'd1'), userDirsBase: repo, appDataDir: app });
  ok('mapsDir falls back to the app folder\'s maps/', room.mapsDir === path.join(app, 'maps'), room.mapsDir);
  ok('assetsDir falls back to the app folder\'s assets/', room.assetsDir === path.join(app, 'assets'), room.assetsDir);
  const m = await get('/api/user-maps'); ok('/api/user-maps lists the app folder\'s map', m.maps?.some(x => x.id === 'mirage'), JSON.stringify(m));
  const a = await get('/api/user-assets'); ok('/api/user-assets serves the app folder\'s manifest', a.hash === 'appdir', JSON.stringify(a));
  ok('the log says which folders are used, and why', lines.some(l => /^Map files: .*app.maps \(the desktop app's; .*repo.user-maps is missing\)/.test(l)) && lines.some(l => /^Imported models: .*app.assets/.test(l)), lines.join(' | '));
  await room.close(); }

// ── The repo's own folders, when there, win over the app's ──
{ await mkdir(path.join(repo, 'user-maps')); await mkdir(path.join(repo, 'user-assets'));
  const { room, lines, get } = await open({ dataDir: path.join(tmp, 'd2'), userDirsBase: repo, appDataDir: app });
  ok('repo user-maps / user-assets kept when present', room.mapsDir === path.join(repo, 'user-maps') && room.assetsDir === path.join(repo, 'user-assets'), room.mapsDir + ' ' + room.assetsDir);
  ok('…so no app map is served', (await get('/api/user-maps')).maps?.length === 0);
  ok('…and the log names the repo folder', lines.some(l => l === 'Map files: ' + path.join(repo, 'user-maps')), lines.join(' | '));
  await room.close(); }

// ── Explicit folders always win; a room with a data folder and no appDataDir never falls back ──
{ const own = path.join(tmp, 'own'); const { room } = await open({ dataDir: path.join(tmp, 'd3'), userDirsBase: path.join(tmp, 'none'), appDataDir: app, mapsDir: own + '/m', assetsDir: own + '/a' });
  ok('explicit mapsDir / assetsDir used as given', room.mapsDir === own + '/m' && room.assetsDir === own + '/a', room.mapsDir); await room.close(); }
{ const { room, lines } = await open({ dataDir: path.join(tmp, 'd4'), userDirsBase: path.join(tmp, 'none') });
  ok('a room with its own data folder keeps the repo defaults (no real app folder read)', room.mapsDir === path.join(tmp, 'none', 'user-maps') && room.assetsDir === path.join(tmp, 'none', 'user-assets'), room.mapsDir);
  ok('…and logs nothing about it', !lines.some(l => /^(Map files|Imported models):/.test(l)), lines.join(' | ')); await room.close(); }
{ const { room } = await open({ dataDir: path.join(tmp, 'd5'), userDirsBase: path.join(tmp, 'none'), appDataDir: false });
  ok('appDataDir: false turns the fallback off', room.mapsDir === path.join(tmp, 'none', 'user-maps'), room.mapsDir); await room.close(); }
{ const own = path.join(tmp, 'env'); process.env.GD_MAPS_DIR = own + '/m'; process.env.GD_ASSETS_DIR = own + '/a';
  const { room } = await open({ dataDir: path.join(tmp, 'd7'), userDirsBase: repo, appDataDir: app });
  ok('GD_MAPS_DIR / GD_ASSETS_DIR win over the repo and app folders', room.mapsDir === own + '/m' && room.assetsDir === own + '/a', room.mapsDir + ' ' + room.assetsDir); await room.close();
  delete process.env.GD_MAPS_DIR; delete process.env.GD_ASSETS_DIR; }
// The app folder itself missing: the repo default stays (nothing is created there by the fallback).
{ const { room } = await open({ dataDir: path.join(tmp, 'd6'), userDirsBase: path.join(tmp, 'none'), appDataDir: path.join(tmp, 'no-app') });
  ok('no app folder: the repo default stays', room.mapsDir === path.join(tmp, 'none', 'user-maps'), room.mapsDir); await room.close(); }
// The node tests' map finder (tests/lib/maps-dir.mjs: gd-map-sweep, gd-near-wall-shots, gd-nuke-vents …) reads GD_MAPS_DIR
// too, before the app folder, so a test run pointed at the imported maps measures them without --files.
{ const own = path.join(tmp, 'env-maps'); process.env.GD_MAPS_DIR = own; const { mapsDirs } = await import('./lib/maps-dir.mjs'); const L = mapsDirs();
  ok('tests/lib/maps-dir.mjs lists GD_MAPS_DIR, before the app\'s folder', L.includes(own) && L.indexOf(own) < L.length - 1, L.join(' | ')); delete process.env.GD_MAPS_DIR; }
console.log(`PASS: gd-room-dirs · ${n} checks: npm start falls back to the desktop app's maps/ and assets/ when the repo has none; repo, explicit and test rooms unchanged`);
process.exit(0);
