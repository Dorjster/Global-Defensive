// Settings pages + Graphics quality Auto over LAN (b11 settings step, review): a host and a guest in one Defuse room on the
// imported CS2 map (FREEZE TIME 0, the owner's rule). The host picked Low by hand; the guest is on Auto (FPS target 60,
// remembered High) with an emulated slow GPU (extra ms per frame: High 22 / Medium 16 / Low 3). Checks:
//   · the guest's Auto measures in a LAN match (a client: no host state needed) and steps down from High, the switch
//     drawn on the guest only; the host's hand-picked Low is never touched (Auto paused there);
//   · the guest's Esc → Settings shows CS2's pages and what Auto chose; later in the round (a spectate asked mid-round may
//     only take at the next round) the guest is still measured.
//   node tests/browser/gd-settings-lan-e2e.mjs <repo-root> <out-dir> [assets-dir | -]
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root = '.', out = path.join(os.tmpdir(), 'gd-settings-lan'), ASSETS = path.join(os.homedir(), 'Library/Application Support/Global Defensive/assets')] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const server = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'SETLAN', HOST_KEY: 'k', ...(ASSETS !== '-' ? { GD_ASSETS_DIR: ASSETS, GD_MAPS_DIR: path.join(ASSETS, '..', 'maps') } : {}), GD_DATA_DIR: mkdtempSync(path.join(os.tmpdir(), 'gdsl-')), CAMPAIGN_SAVE: path.join(mkdtempSync(path.join(os.tmpdir(), 'gdsl-')), 's.json') } });
process.on('exit', () => { try { server.kill(); } catch {} });
let serr = ''; server.stderr.on('data', d => { serr += d; });
const base = await new Promise((r, j) => { const t = setTimeout(() => j(Error('no server: ' + serr.slice(-300))), 120000); server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) { clearTimeout(t); r('http://127.0.0.1:' + m[1]); } }); });
const browsers = [], launch = () => chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--mute-audio', '--use-angle=metal', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows'] });
let ok = 0, n = 0; const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 500) : '')); }; const errs = [];
async function open(who, prefs) { const bw = await launch(); browsers.push(bw); const p = await (await bw.newContext({ viewport: { width: 1340, height: 754 } })).newPage(); p.on('pageerror', e => errs.push(who + ': ' + e.message)); p.on('dialog', d => d.accept());
  await p.addInitScript(([n, pr]) => { if (sessionStorage.getItem('gdsl')) return; sessionStorage.setItem('gdsl', '1'); localStorage.setItem('infra-face', 'smile'); localStorage.setItem('infra-name', n); localStorage.setItem('infra-face-name', n); localStorage.setItem('infra-player-preferences', JSON.stringify(pr)); }, [who, prefs]);
  await p.goto(base + '/', { timeout: 180000, waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => globalThis.__infra?.lab?.campaignUI, null, { timeout: 180000 }); await p.waitForTimeout(1200); return p; }
const COST = { Ultra: 30, High: 22, Medium: 16, Low: 3, 'Very Low': 0 };
const stat = p => p.evaluate(() => { const s = __infra.gdAuto.status; return { preset: s.preset, fps: s.fps, state: s.state, changes: s.changes.map(c => c.from + '→' + c.to), drawn: __infra.scene.userData.gdPreset?.name || null, phase: __infra.lab.world.operations.game.combat?.d?.round?.phase }; });
try {
  const host = await open('Host', { gdPreset: 'Low', gdFpsTarget: 60 }), guest = await open('Guest', { gdPreset: 'auto', gdFpsTarget: 60 });
  await guest.evaluate(() => localStorage.setItem('infra-gd-autoq', JSON.stringify({ gpu: globalThis.__infraDiagnostics().gpu, t: { 60: { preset: 'High', fails: {} } } })));
  await guest.reload(); await guest.waitForFunction(() => globalThis.__infra?.lab?.campaignUI, null, { timeout: 180000 }); await guest.waitForTimeout(1000);
  await host.evaluate(() => document.querySelector('[data-start=arena]').click()); await host.waitForTimeout(400); await host.selectOption('#ss-ar-kind', 'defuse');
  const maps = await host.evaluate(() => [...document.querySelectorAll('#ss-ar-map option')].map(o => o.value)); await host.selectOption('#ss-ar-map', ['dust2', 'mirage'].find(m => maps.includes(m)) || maps[0]); await host.selectOption('#ss-ar-bots', '2');
  await host.evaluate(() => document.getElementById('ss-ar-host').click());
  await host.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.world.operations.game.combat?.d?.teams?.host, null, { timeout: 240000 });
  const code = await host.evaluate(() => __infra.lab.lan.roomCode);
  await guest.evaluate(() => document.querySelector('[data-start=join]').click()); await guest.waitForSelector('#ss-code', { timeout: 120000 }); await guest.fill('#ss-jname', 'Guest'); await guest.fill('#ss-code', code); await guest.evaluate(() => document.getElementById('ss-join').click());
  await guest.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.world.operations.game.combat?.d?.teams?.guest && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), null, { timeout: 300000 });
  const act = (pg, a) => pg.evaluate(a => Promise.resolve(__infra.lab.lan.act({ type: 'arena', action: a })).then(r => r?.error ? 'ERR ' + r.error : 'ok').catch(e => 'ERR ' + e), a);
  for (const [pg, side, nm] of [[host, 't', 'host'], [guest, 'ct', 'guest']]) { for (let k = 0; k < 5; k++) { await act(pg, { type: 'team', team: side }); await pg.waitForTimeout(800); if (await pg.evaluate(k => __infra.lab.world.operations.game.combat.d.teams[k], nm) === side) break; } await pg.evaluate(() => __infra.lab.arenaUI?.teamMenu?.(false)).catch(() => {}); }
  console.log('freeze 0:', await act(host, { type: 'settings', freeze: 0 }));   // (the owner's rule)
  for (let k = 0; k < 20; k++) { await act(host, { type: 'start-match' }); if (await host.evaluate(() => !!__infra.lab.world.operations.game.arena.lobby?.started)) break; await host.waitForTimeout(3000); }
  const info = await guest.evaluate(() => ({ map: __infra.lab.world.operations.game.arena?.map, file: !!__infra.lab.arenaScene?.boxes?.nadeMesh, tris: __infra.renderer.info.render.triangles, host: !!__infra.lab.lan.isHost, auto: __infra.gdAuto.status.preset }));
  console.log('guest', JSON.stringify(info));
  check('the guest draws the CS2 map file (imported assets)', info.file && info.tris > 1e6, JSON.stringify(info));
  check('the guest\'s Auto starts at its remembered High', info.auto === 'High', info.auto);
  for (const pg of [host, guest]) await pg.evaluate(cost => { const g = __infra.gfx, f = g.render; globalThis.__cost = cost; g.render = function () { const r = f.apply(this, arguments); const ms = globalThis.__cost[__infra.scene.userData.gdPreset?.name] || 0, t = performance.now(); while (performance.now() - t < ms); return r; }; }, COST);
  const keep = pg => pg.evaluate(() => { __infra.lab.campaignUI?.close?.(); __infra.lab.arenaUI?.buy?.(false); __infra.lab.arenaUI?.teamMenu?.(false); __infra.lab.enter?.(); }).catch(() => {});
  let g = null; const t0 = Date.now(); for (let i = 0; i < 40; i++) { await keep(guest); await keep(host); await guest.waitForTimeout(2000); g = await stat(guest); if (g.changes.length >= 1 && g.drawn !== 'High') break; }
  console.log('guest after', Math.round((Date.now() - t0) / 1000) + 's', JSON.stringify(g));
  check('the guest\'s Auto measured in the LAN match and stepped down from High (drawn on the guest)', g.changes[0] === 'High→Medium' && g.drawn === g.preset && g.drawn !== 'High', JSON.stringify(g));
  const h = await stat(host);
  check('the host\'s hand-picked Low is respected (Auto paused there, drawn Low)', h.drawn === 'Low' && h.state === 'paused' && h.changes.length === 0, JSON.stringify(h));
  // the guest goes to spectate: still measured (a GD match drawn)
  await act(guest, { type: 'team', team: 'spec' }); await guest.waitForTimeout(1500); await keep(guest);
  const w0 = await guest.evaluate(() => __infra.gdAuto.status.windows); await guest.waitForTimeout(10000);
  const sp = await guest.evaluate(() => ({ team: __infra.lab.world.operations.game.combat?.d?.teams?.guest, down: !!__infra.lab.world.operations.game.combat?.down?.guest, windows: __infra.gdAuto.status.windows, state: __infra.gdAuto.status.state }));
  check('later in the round (asked to spectate; alive, dead or watching) the guest is still measured (windows counted)', sp.windows > w0 && sp.state !== 'paused', JSON.stringify({ ...sp, w0 }));
  // the guest's Esc → Settings
  await guest.evaluate(() => __infra.lab.campaignUI.key?.('escape')); await guest.waitForTimeout(400); await guest.evaluate(() => document.querySelector('#gd-menu [data-gm=settings]')?.click()); await guest.waitForTimeout(800);
  const esc = await guest.evaluate(() => ({ tabs: [...document.querySelectorAll('#cp-nav [data-stab]')].map(x => x.textContent).join('|'), st: document.querySelector('#cp-body [data-autoq]')?.textContent || '' }));
  await guest.screenshot({ path: path.join(out, 'guest-esc-settings.png') });
  check('the guest\'s Esc → Settings: CS2\'s pages and what Auto chose', esc.tabs === 'Video|Audio|Game|Keyboard / Mouse|Crosshair / Scopes' && /^Auto: (Medium|Low) for 60 FPS/.test(esc.st), JSON.stringify(esc));
  check('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  writeFileSync(path.join(out, 'settings-lan.json'), JSON.stringify({ info, g, h, sp, esc, errs }, null, 1));
} catch (e) { check('run', false, e.stack || e.message); }
console.log(ok + '/' + n + ' gd-settings-lan-e2e'); for (const b of browsers) await b.close().catch(() => {}); process.exit(ok === n ? 0 : 1);
