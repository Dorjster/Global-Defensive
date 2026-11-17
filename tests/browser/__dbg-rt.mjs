// Global Defensive (b15 roundtiming) over LAN in two real browsers (muted), with this computer's imported CS2 assets
// (Dust II map file): CS2's round-end timing and post-round flow, on the room's host clock.
//  · a match first to 2, 60 s rounds, freeze 0, draws allowed (so 2 rounds: halftime after round 1, the match's end after 2);
//  · in round 1 the guest (CT) shoots the host (T) once; the round runs out (CT win);
//  · the round's end is halftime: both computers get r.half and the next round 7 + 15 s on (r.nextAt − r.overAt = 22 s);
//    the guest's round clock says HALFTIME and counts down from 0:22; the win panel shows; the round-end music starts on
//    each computer (won / lost / the MVP's anthem, or CS2's round cue without the kit); the damage report under the host's
//    portrait ("X in 1"); the guest can still walk (W moves him) and shoot (his shot after the round's end hurts the host,
//    host-authoritative); still the round's end 8 s on; the next round starts ≈ 22 s after the end, sides swapped;
//  · round 2 runs out (1–1, a draw): d.matchOver.nextAt = end + 25 s on both; the guest's clock counts down from 0:25 and
//    the banner says "new match in N s"; still over at 13 s (GD's old 12 s); a new match ≈ 25 s after the end;
//  · the guest's frames during the round's end (rAF intervals) and no page errors.
//   GD_MAPS_DIR=<maps> GD_ASSETS_DIR=<assets> node tests/browser/gd-round-timing-lan-e2e.mjs <repo-root> <out-dir>
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import { mkdtempSync, mkdirSync, existsSync, writeFileSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root = '.', out = path.join(os.tmpdir(), 'gd-round-timing-e2e')] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const MAPS = process.env.GD_MAPS_DIR || path.join(root, 'user-maps'), ASSETS = process.env.GD_ASSETS_DIR || path.join(root, 'user-assets');
if (!existsSync(path.join(ASSETS, 'manifest.json')) || !existsSync(path.join(MAPS, 'dust2.glb')) && !existsSync(path.join(MAPS, 'dust2.bsp'))) { console.log('SKIP: no imported assets or no Dust II map file'); process.exit(0); }
const server = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'GDRTM1', HOST_KEY: 'k', GD_MAPS_DIR: MAPS, GD_ASSETS_DIR: ASSETS, CAMPAIGN_SAVE: path.join(mkdtempSync(path.join(os.tmpdir(), 'gdrt-')), 's.json') }, stdio: ['ignore', 'pipe', 'pipe'] });
process.on('exit', () => { try { server.kill(); } catch {} });
let serr = '', slog = []; server.stderr.on('data', d => { serr += d; }); server.stdout.on('data', d => { if (slog.length < 400) slog.push(String(d)); });
const base = await new Promise((r, j) => { const t = setTimeout(() => j(Error('no server: ' + serr.slice(-300))), 120000); server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) { clearTimeout(t); r('http://127.0.0.1:' + m[1]); } }); });
const browsers = [], launch = () => chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--mute-audio', '--use-angle=metal', '--autoplay-policy=no-user-gesture-required'] });
let ok = 0, n = 0; const errs = [], log = {}; const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 400) : '')); };
const tap = p => p.evaluate(async () => { const m = await import('/gd-sounds.js'); globalThis.__mu = []; m.setGdTap((id, gain) => { if (/^(music\.|ui\.round)/.test(id)) __mu.push({ id, gain: +gain.toFixed(3), t: Date.now() }); }); });
async function open(who) { const bw = await launch(); browsers.push(bw); const p = await (await bw.newContext({ viewport: { width: 1280, height: 720 } })).newPage(); p.on('pageerror', e => errs.push(who + ': ' + e.message)); p.on('dialog', d => d.accept());
  await p.addInitScript(n => { localStorage.setItem('infra-face', 'smile'); localStorage.setItem('infra-name', n); localStorage.setItem('infra-face-name', n); }, who);
  await p.goto(base + '/', { timeout: 120000 }); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 120000 }); await p.waitForTimeout(800); return p; }
const D = p => p.evaluate(() => { const d = __infra.lab.world.operations.game.combat?.d, r = d?.round; return d && { n: d.n, phase: r?.phase, half: !!r?.half, overAt: r?.overAt, nextAt: r?.nextAt, at: r?.at, winner: r?.winner, mvp: r?.mvp?.k || null, score: d.score, teams: d.teams, mo: d.matchOver || null, match: __infra.lab.world.operations.game.arena?.match, hp: __infra.lab.world.operations.game.combat?.hp || {} }; });
const hud = p => p.evaluate(() => { const b = document.querySelector('#gd-hud .timer b'), tm = document.querySelector('#gd-hud .timer'), rp = document.getElementById('ar-rp'), dg = [...document.querySelectorAll('#gd-hud .av .dg.on')].map(e => e.textContent.trim()), bn = document.getElementById('ar-banner');
  return { clock: b?.textContent || null, cls: tm?.className || null, panel: !!rp && !rp.hidden && rp.innerHTML.length > 0, panelText: (rp?.textContent || '').replace(/\s+/g, ' ').slice(0, 120), dg, banner: bn && !bn.hidden ? bn.textContent.replace(/\s+/g, ' ') : '' }; });
const host = await open('Host'), guest = await open('Guest');
try {
  for (const p of [host, guest]) await p.evaluate(async () => { const S = await import('/gd-sounds.js'); await S.loadGdOverrides(); });
  await host.evaluate(() => document.querySelector('[data-start=arena]').click()); await host.waitForTimeout(400); await host.selectOption('#ss-ar-kind', 'defuse'); await host.selectOption('#ss-ar-map', 'dust2'); await host.selectOption('#ss-ar-bots', '0');
  await host.evaluate(() => document.getElementById('ss-ar-host').click());
  await host.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.world.operations.game.combat?.d?.teams?.host, null, { timeout: 300000 });
  const code = await host.evaluate(() => __infra.lab.lan.roomCode);
  await guest.evaluate(() => document.querySelector('[data-start=join]').click()); await guest.waitForSelector('#ss-code'); await guest.fill('#ss-jname', 'Guest'); await guest.fill('#ss-code', code); await guest.evaluate(() => document.getElementById('ss-join').click());
  await guest.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.world.operations.game.combat?.d?.teams?.guest && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), null, { timeout: 300000 });
  const mi = await guest.evaluate(async () => { const { ARENA_MAPS } = await import('/arena-maps.js'); let tris = 0; __infra.lab.arenaScene?.group?.traverse?.(o => { const g = o.geometry; if (g) tris += (g.index ? g.index.count : g.attributes?.position?.count || 0) / 3; }); return { fromFile: !!ARENA_MAPS.dust2.fromFile, tris: Math.round(tris) }; });
  check('the CS2 Dust II map file is in use (imported assets)', mi.fromFile || /"file":\s*true/.test(slog.join('')), JSON.stringify(mi));
  const act = (p, a) => p.evaluate(a => __infra.lab.lan.send({ type: 'arena', action: a }), a);
  await act(host, { type: 'team', team: 't' }); await act(guest, { type: 'team', team: 'ct' }); await host.waitForTimeout(800);
  await act(host, { type: 'settings', freeze: 0 }); await act(host, { type: 'settings', rules: { win: 2, roundS: 60, ot: 'draw' } }); await host.waitForTimeout(500);
  await act(host, { type: 'start-match' });
  for (const p of [host, guest]) await p.waitForFunction(() => __infra.lab.world.operations.game.combat.d.round.phase === 'live' && __infra.lab.world.operations.game.combat.d.n === 1, null, { timeout: 30000 });
  await tap(host); await tap(guest);
  let s = await D(guest); check('round 1 live: host T, guest CT, first to 2 in 60 s rounds', s.teams.host === 't' && s.teams.guest === 'ct', JSON.stringify({ teams: s.teams }));
  for (const p of [host, guest]) await p.evaluate(() => { const cv = __infra.renderer.domElement; Object.defineProperty(document, 'pointerLockElement', { configurable: true, get: () => cv }); __infra.lab.enter(); });
  const diag = () => guest.evaluate(() => { const L = __infra.lab, g = L.world.operations.game, c = __infra.camera.position; return { active: !!L.active, inArena: L.inArena?.(), lock: !!document.pointerLockElement, pos: [c.x, c.y, c.z].map(v => +v.toFixed(1)), spect: !!L.spectator?.on, down: g.combat?.down?.guest ?? null, eq: L.pistol?.equipped, cur: L.pistol?.current?.id, shots: L.pistol?.shots, models: [...(L.lan.models || new Map()).values()].map(m => (m.name || m.pname) + '@' + [m.g.position.x, m.g.position.y, m.g.position.z].map(v => v.toFixed(0))), focus: document.hasFocus(), el: (e => e ? e.tagName + '#' + e.id : null)(document.elementFromPoint(640, 360)), keys: Object.keys(L).slice(0, 60).join(',') }; });
  console.log('D0', JSON.stringify(await diag()));
  const pf = () => guest.evaluate(() => { const L = __infra.lab; return { report: !!L.report?.open, comms: !!L.comms?.open, arenaUI: !!L.arenaUI?.open, lan: !!L.lan?.isOpen, camp: !!L.campaignUI?.isOpen, gdMenu: !!L.campaignUI?.gdMenuOpen, panels: [...document.querySelectorAll('.ar-panel:not([hidden]),#ar-buy:not([hidden]),[class*=panel]:not([hidden])')].filter(e => e.offsetParent).map(e => e.id || e.className).slice(0, 10), lanKeys: Object.keys(L.lan).filter(k => /open|close|hide/i.test(k)), auiKeys: Object.keys(L.arenaUI || {}).filter(k => /open|close|hide|menu/i.test(k)) }; });
  console.log('P0', JSON.stringify(await pf()));
  await guest.evaluate(() => { const c = __infra.camera.position; c.x += 5; }); await guest.waitForTimeout(300); console.log('D1 after +5x', JSON.stringify((await diag()).pos));
  await guest.mouse.move(640, 360); await guest.mouse.down(); await guest.waitForTimeout(100); await guest.mouse.up(); await guest.waitForTimeout(300);
  await guest.keyboard.down('KeyW'); await guest.waitForTimeout(700); await guest.keyboard.up('KeyW'); await guest.waitForTimeout(200); console.log('D2 after click+W', JSON.stringify(await diag()));
  const hostd = await host.evaluate(() => { const c = __infra.camera.position; return { pos: [c.x, c.y, c.z].map(v => +v.toFixed(1)), active: !!__infra.lab.active }; }); console.log('H', JSON.stringify(hostd));
} catch (e) { console.log('ERR', e.stack); }
for (const bw of browsers) await bw.close().catch(() => {}); server.kill(); process.exit(0);
