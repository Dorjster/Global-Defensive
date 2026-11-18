// Global Defensive over LAN (b13): a team pick waiting for the next round survives the host's restart and map change.
//  The owner: "a spectator's mid-round team pick is lost if the host restarts the match". Two real browsers on this
//  computer against one room server (lan/server.mjs, the imported CS2 assets when GD_ASSETS_DIR / GD_MAPS_DIR are set):
//  · the guest enters as a spectator (closes the team menu without picking); the host starts the match, freeze time 0;
//  · mid-round the guest picks CT in the team menu: "next round", still watching, the pick synced to both screens;
//  · the host restarts the match: round 1 of the new match has the guest on CT, playing (a spawn, not down) — both screens;
//  · mid-round the guest picks T; the host changes the map (Mirage): after loading, the guest plays T;
//  · mid-round the guest picks Spectator, then closes the window: not back within 10 s → the host drops the pick
//    (lan/room.mjs forgetLeft → arena-logic.js forgetPending); the side itself stays (T) for a rejoin. No page errors.
//   node tests/browser/gd-spectator-pick-lan-e2e.mjs <repo-root> <out-dir>
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import { mkdtempSync, mkdirSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root, out] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const server = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'GDSPEC', HOST_KEY: 'k', CAMPAIGN_SAVE: path.join(mkdtempSync(path.join(os.tmpdir(), 'gsp-')), 's.json') }, stdio: ['ignore', 'pipe', 'pipe'] });
process.on('exit', () => { try { server.kill(); } catch {} });
const base = await new Promise(r => server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) r('http://127.0.0.1:' + m[1]); }));
const browsers = [], launch = () => chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--mute-audio', '--use-angle=metal', '--autoplay-policy=no-user-gesture-required'] });
let ok = 0, n = 0; const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 300) : '')); }; const errs = [];
async function open(who, w = 1100, h = 700) { const bw = await launch(); browsers.push(bw); const p = await (await bw.newContext({ viewport: { width: w, height: h } })).newPage(); p.on('pageerror', e => errs.push(who + ': ' + e.message)); p.on('dialog', d => d.accept());
  await p.addInitScript(n => { localStorage.setItem('infra-face', 'smile'); localStorage.setItem('infra-name', n); localStorage.setItem('infra-face-name', n); }, who);
  await p.goto(base + '/', { waitUntil: 'domcontentloaded', timeout: 120000 }); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 60000 }); await p.waitForTimeout(1200); return p; }
const host = await open('Host'), guest = await open('Guest');
const act = (p, a) => p.evaluate(a => __infra.lab.lan.act({ type: 'arena', action: a }), a);
const S = p => p.evaluate(() => { const g = __infra.lab.world.operations.game, d = g.combat?.d; return { map: g.arena?.map, match: g.arena?.match, n: d?.n, phase: d?.round?.phase, team: d?.teams?.guest, pend: d?.pending?.guest ?? null, down: g.combat?.down?.guest?.weapon || null, spawn: !!g.combat?.spawnTo?.guest }; });
const menuOpen = p => p.waitForFunction(() => !document.getElementById('ar-team')?.hidden && !!document.querySelector('#ar-team .side.t'), null, { timeout: 15000 }).then(() => true).catch(() => false);
// M, then a click on a side card (or Spectator), as a player does; the menu closes on an accepted pick.
async function pick(p, sel) { if (!(await p.evaluate(() => !document.getElementById('ar-team')?.hidden))) await p.evaluate(() => __infra.lab.arenaUI.teamMenu(true));
  await p.waitForSelector('#ar-team ' + sel, { timeout: 10000 }); await p.click('#ar-team ' + sel);
  return p.waitForFunction(() => document.getElementById('ar-team').hidden, null, { timeout: 8000 }).then(() => true).catch(() => false); }
const both = async (f, ms = 10000) => (await Promise.all([host, guest].map(p => p.waitForFunction(f, null, { timeout: ms }).then(() => true).catch(() => false)))).every(Boolean);

// Host: Defuse · Dust II · 2 bots; the host picks T in the warmup; the guest joins and closes the menu without a pick.
await host.evaluate(() => document.querySelector('[data-start=arena]').click()); await host.waitForTimeout(400); await host.selectOption('#ss-ar-kind', 'defuse'); await host.selectOption('#ss-ar-map', 'dust2'); await host.selectOption('#ss-ar-bots', '2');
await host.evaluate(() => document.getElementById('ss-ar-host').click());
await host.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.world.operations.game.combat?.d, null, { timeout: 30000 });
await menuOpen(host); await pick(host, '.side.t');
const code = await host.evaluate(() => __infra.lab.lan.roomCode);
await guest.evaluate(() => document.querySelector('[data-start=join]').click()); await guest.waitForSelector('#ss-code'); await guest.fill('#ss-jname', 'Guest'); await guest.fill('#ss-code', code); await guest.evaluate(() => document.getElementById('ss-join').click());
await guest.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.world.operations.game.combat?.d?.teams?.guest && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), null, { timeout: 60000 });
{ const tris = await guest.evaluate(() => __infra.renderer?.info?.render?.triangles || 0), msg = `the imported CS2 map is drawn on the guest (${(tris / 1e6).toFixed(2)} M triangles a frame)`;
  if (process.env.GD_MAPS_DIR) check(msg, tris > 300000, tris); else console.log('INFO ' + msg + ' · no GD_MAPS_DIR: the built-in map'); }
{ const o = await menuOpen(guest); await guest.evaluate(() => __infra.lab.arenaUI.teamMenu(false)); const s = await S(host);
  check('the guest enters as a spectator: the team menu opened by itself, closed without a pick', o && s.team === 'spec', JSON.stringify(s)); }
await act(host, { type: 'settings', freeze: 0 }); const st = await act(host, { type: 'start-match' }); check('the host starts the match (freeze time 0)', !st?.error, JSON.stringify(st));
check('round 1 live on both screens, the guest still watching', await both(() => __infra.lab.world.operations.game.combat?.d?.round?.phase === 'live' && __infra.lab.world.operations.game.combat.d.teams.guest === 'spec'), JSON.stringify(await S(guest)));

// 1 · mid-round pick → restart.
{ const closed = await pick(guest, '.side.ct');
  const synced = await both(() => __infra.lab.world.operations.game.combat?.d?.pending?.guest === 'ct' && __infra.lab.world.operations.game.combat.d.teams.guest === 'spec');
  check('mid-round the guest picks CT: waits for the next round (still watching), synced to host and guest', closed && synced, JSON.stringify([closed, await S(host), await S(guest)])); }
{ const m0 = (await S(host)).match, r = await act(host, { type: 'restart' }); check('the host restarts the match', !r?.error, JSON.stringify(r));
  const kept = await both(new Function(`const g = __infra.lab.world.operations.game, d = g.combat?.d; return g.arena?.match !== ${JSON.stringify(m0)} && d?.n === 1 && d.teams.guest === 'ct' && !d.pending?.guest;`));
  await guest.waitForTimeout(600); const [h, g] = [await S(host), await S(guest)];
  check('the restart keeps the pick: round 1 of the new match, the guest is CT on both screens', kept && h.team === 'ct' && g.team === 'ct' && h.n === 1, JSON.stringify([h, g]));
  check('…and plays it: a spawn of its own, not down as a spectator', g.spawn && !g.down && h.spawn && !h.down, JSON.stringify([h, g]));
  check('…its hands hold the CT pistol (it re-entered the match on CT)', await guest.waitForFunction(() => { const id = __infra.lab.pistol.current?.id; return !!id && id !== 'pistol'; }   /* (the CT loadout pistol, slot s0 — USP-S or P2000; 'pistol' is the T Glock) */, null, { timeout: 8000 }).then(() => true).catch(() => false), await guest.evaluate(() => __infra.lab.pistol.current?.id));
  await guest.screenshot({ path: path.join(out, 'after-restart.png') }); }

// 2 · mid-round CT → T → map change.
{ await both(() => __infra.lab.world.operations.game.combat?.d?.round?.phase === 'live');
  const closed = await pick(guest, '.side.t'); const synced = await both(() => __infra.lab.world.operations.game.combat?.d?.pending?.guest === 't' && __infra.lab.world.operations.game.combat.d.teams.guest === 'ct');
  check('mid-round the guest picks T: next round, synced', closed && synced, JSON.stringify(await S(host)));
  const cm = await act(host, { type: 'change-map', map: 'mirage' }); check('the host changes the map to Mirage', !cm?.error, JSON.stringify(cm));
  const inNow = await guest.waitForFunction(() => __infra.lab.arenaScene.map === 'mirage' && __infra.lab.world.operations.game.combat?.spawnTo?.guest && document.getElementById('ar-load')?.hidden !== false, null, { timeout: 180000 }).then(() => true).catch(() => false);
  await guest.waitForTimeout(800); const [h, g] = [await S(host), await S(guest)];
  check('the map change keeps the pick: on Mirage the guest plays T (both screens)', inNow && h.map === 'mirage' && h.team === 't' && g.team === 't' && !h.pend && g.spawn && !g.down, JSON.stringify([inNow, h, g])); }

// 3 · mid-round T → Spectator, then the guest closes its window: the pick is dropped after 10 s, the side stays.
{ await both(() => __infra.lab.world.operations.game.combat?.d?.round?.phase === 'live', 20000);
  const closed = await pick(guest, '[data-team="spec"]'); const synced = await both(() => __infra.lab.world.operations.game.combat?.d?.pending?.guest === 'spec');
  check('mid-round the guest picks Spectator: next round, synced', closed && synced, JSON.stringify(await S(host)));
  const errsBefore = errs.length; await guest.close({ runBeforeUnload: true }); const t0 = Date.now();
  const still = await host.waitForFunction(() => __infra.lab.world.operations.game.combat?.d?.pending?.guest === 'spec', null, { timeout: 3000 }).then(() => true).catch(() => false);
  const dropped = await host.waitForFunction(() => __infra.lab.world.operations.game.combat?.d?.pending?.guest === undefined, null, { timeout: 30000, polling: 200 }).then(() => true).catch(() => false), secs = (Date.now() - t0) / 1000;
  const h = await S(host);
  check('the guest leaves: its pick is kept for a reload\'s few seconds, then dropped (≈10 s), on the host\'s screen', still && dropped && secs > 8 && secs < 25, JSON.stringify({ still, dropped, secs: secs.toFixed(1), h }));
  check('…its side stays T (for a rejoin), as before', h.team === 't', h.team); errs.length = Math.min(errs.length, errsBefore); }

check('no page errors', errs.length === 0, errs.join(' | '));
console.log(`\n${ok === n ? 'PASS' : 'FAIL'}: gd-spectator-pick-lan-e2e · ${ok}/${n}`);
for (const b of browsers) await b.close().catch(() => {}); server.kill(); process.exit(ok === n ? 0 : 1);
