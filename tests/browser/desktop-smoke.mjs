// Packaged desktop smoke test for Global Defensive (Windows and macOS, run by CI after building the installers).
//   node tests/browser/desktop-smoke.mjs <path-to-app-binary> <report.json>
// Launches the packaged app with a temporary user folder, drives it over CDP and writes a JSON report: the desktop bridge
// (no Node in the page), the app's identity (version, its own data folder), the start screen → Play → a solo Defuse match
// on Dust II with 3 bots, frame-time percentiles in the match with whatever GPU the machine gave us, the GPU status
// (infraDesktop.info().gpu: is WebGL on the graphics card?), leaving the match from the Esc menu, then Quit from the game
// (infraDesktop.quit()): the app exits by itself and the bundled room stops.
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, realpathSync } from 'node:fs';
import os from 'node:os'; import path from 'node:path';
const [exe, out = 'desktop-smoke.json'] = process.argv.slice(2);
if (!exe) { console.error('usage: node tests/browser/desktop-smoke.mjs <path-to-app-binary> [report.json]'); process.exit(2); }
// (GD_INFRA_IMPORT=skip: never the copy-from-Infra-Simulator question; the temporary folder has no Infra Simulator beside it anyway)
const env = { ...Object.fromEntries(Object.entries(process.env).filter(([k]) => k !== 'ELECTRON_RUN_AS_NODE')), GD_INFRA_IMPORT: 'skip' };
const port = 9400 + Math.floor(Math.random() * 400), userDir = path.join(mkdtempSync(path.join(os.tmpdir(), 'gd-smoke-')), 'Global Defensive'); mkdirSync(userDir);
const app = spawn(exe, [...(process.env.SMOKE_ARGS ? process.env.SMOKE_ARGS.split(' ') : []), '--mute-audio', '--remote-debugging-port=' + port, '--user-data-dir=' + userDir], { stdio: 'ignore', env });
const samePath = (a, b) => { try { const r = p => realpathSync.native(p).toLowerCase(); return r(a) === r(b); } catch { return false; } };   // (Windows: 8.3 short names, any case)
let exited = null; app.on('exit', code => { exited = { code, at: Date.now() }; });
const report = { platform: process.platform + ' ' + os.release(), cpu: os.cpus()[0]?.model, checks: [], errors: [] };
const check = (name, ok, detail = '') => { report.checks.push({ name, ok: !!ok, detail: String(detail).slice(0, 300) }); console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? ' · ' + String(detail).slice(0, 160) : '')); };
let browser; for (let i = 0; i < 80 && !browser; i++) { try { browser = await chromium.connectOverCDP('http://127.0.0.1:' + port); } catch { await new Promise(r => setTimeout(r, 500)); } }
try {
  if (!browser) throw Error('The app did not open its debugging port');
  let page = browser.contexts()[0].pages()[0]; for (let i = 0; !page && i < 40; i++) { await new Promise(r => setTimeout(r, 500)); page = browser.contexts()[0].pages()[0]; }
  page.setDefaultTimeout(60000); page.on('pageerror', e => report.errors.push(e.message)); page.on('dialog', d => d.accept());
  await page.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 90000 }); await page.waitForTimeout(1500);
  report.gpuName = await page.evaluate(() => globalThis.__infraDiagnostics?.().gpu); report.software = await page.evaluate(() => globalThis.__infraDiagnostics?.().softwareRendering);
  check('Desktop bridge present (with quit), no Node in the page', await page.evaluate(() => !!window.infraDesktop?.isDesktop && typeof window.infraDesktop.quit === 'function' && typeof require === 'undefined'));
  report.info = await page.evaluate(() => window.infraDesktop.info());
  check('Global Defensive 1.x keeps its data in its own folder', /^1\.\d+\.\d+/.test(report.info?.version || '') && samePath(report.info?.dataDir, userDir), JSON.stringify({ version: report.info?.version, dataDir: report.info?.dataDir }));
  check('The room listens on 127.0.0.1 port 8090' + (process.env.SMOKE_ANY_PORT ? ' (any port: SMOKE_ANY_PORT)' : ''), (process.env.SMOKE_ANY_PORT ? report.info?.port > 0 : report.info?.port === 8090) && !report.info.hosting, 'port ' + report.info?.port);
  // Start screen → Play (the arena form) → Defuse, Dust II, 3 bots → Play solo.
  await page.waitForSelector('[data-start=arena]', { timeout: 60000 });
  check('Start screen offers Play', await page.evaluate(() => !!document.querySelector('[data-start=arena]') && !document.getElementById('start-screen')?.hidden));
  await page.evaluate(() => document.querySelector('[data-start=arena]').click()); await page.waitForSelector('#ss-ar-solo', { timeout: 20000 });
  await page.selectOption('#ss-ar-kind', 'defuse'); report.map = 'dust2'; check('Dust II is offered for Defuse (built in: no map files needed)', await page.evaluate(() => [...document.querySelectorAll('#ss-ar-map option')].some(x => x.value === 'dust2'))); await page.selectOption('#ss-ar-map', report.map); await page.selectOption('#ss-ar-bots', '3');
  await page.evaluate(() => document.getElementById('ss-ar-solo').click());
  // Wait on game state, not a fixed delay: software-rendered CI runners draw a few frames per second.
  await page.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.arenaScene?.inArena(__infra.camera.position.z) && __infra.lab.world.operations.game.combat?.d?.round, null, { timeout: 180000 }).catch(() => {});
  const st = await page.evaluate(() => { const g = __infra.lab.world.operations.game; return { mode: g.mode, kind: g.arena?.kind, map: g.arena?.map, bots: g.arena?.bots?.length, phase: g.combat?.d?.round?.phase, inArena: !!__infra.lab.arenaScene?.inArena(__infra.camera.position.z) }; });
  check('Solo Defuse on Dust II with 3 bots started', st.mode === 'arena' && st.kind === 'defuse' && st.map === report.map && st.bots === 3 && st.inArena, JSON.stringify(st));
  // Frame times in the match (whatever GPU this machine has): 10 s of requestAnimationFrame intervals.
  report.frames = await page.evaluate(async () => { const t = []; let last = performance.now(); const t0 = last; while (performance.now() - t0 < 10000) { await new Promise(r => requestAnimationFrame(r)); const now = performance.now(); t.push(now - last); last = now; } t.sort((a, b) => a - b); const q = p => +t[Math.min(t.length - 1, Math.floor(t.length * p))].toFixed(1); return { fps: Math.round(t.length / 10), median: q(.5), p95: q(.95), p99: q(.99), over100: t.filter(x => x > 100).length, drawCalls: __infra.stats?.().calls, pixelRatio: __infra.renderer.getPixelRatio() }; });
  check('Frame times measured in the match', report.frames.median > 0, JSON.stringify(report.frames));
  report.gpu = (await page.evaluate(() => window.infraDesktop.info()))?.gpu || null;
  check('GPU status reported (infraDesktop.info().gpu)', !!report.gpu && typeof report.gpu.webgl === 'string', report.gpu ? 'webgl ' + report.gpu.webgl + ' · webgl2 ' + report.gpu.webgl2 + ' · gpu_compositing ' + report.gpu.gpu_compositing : 'none');
  // Leave the match from Global Defensive's Esc menu, back to the start screen.
  await page.evaluate(() => __infra.lab.campaignUI.key('escape')); await page.waitForSelector('#gd-menu [data-gm=leave]', { state: 'visible', timeout: 10000 }).catch(() => {});
  await page.evaluate(() => document.querySelector('#gd-menu [data-gm=leave]')?.click());
  await page.waitForFunction(() => !document.getElementById('start-screen')?.hidden && __infra.lab.world.operations.game.mode !== 'arena', null, { timeout: 30000 }).catch(() => {});
  check('Leave match: back on the start screen, the match over', await page.evaluate(() => !document.getElementById('start-screen')?.hidden && __infra.lab.world.operations.game.mode !== 'arena'));
  check('No page errors', !report.errors.length, report.errors.join(' | '));
  // Quit from the game (the main menu's Quit): the app closes itself — no kill — and its room stops.
  await page.evaluate(() => { window.infraDesktop.quit(); }).catch(() => {});
  const t0 = Date.now(); while (!exited && Date.now() - t0 < 20000) await new Promise(r => setTimeout(r, 200));
  check('Quit from the game closes the app', !!exited, exited ? 'exit code ' + exited.code + ' after ' + (exited.at - t0) + ' ms' : 'still running after 20 s');
} catch (e) { check('Smoke run completed', false, e.message); }
await browser?.close().catch(() => {});
if (!exited) { app.kill(); await new Promise(r => { app.on('exit', r); setTimeout(r, 5000); }); }
if (report.info?.port) { let stopped = true; try { await fetch('http://127.0.0.1:' + report.info.port + '/api/room', { signal: AbortSignal.timeout(1500) }); stopped = false; } catch {} check('Bundled room stops when the app quits', stopped); }
writeFileSync(out, JSON.stringify(report, null, 2));
const failed = report.checks.filter(c => !c.ok).length; console.log(failed ? failed + ' check(s) failed' : 'All desktop smoke checks passed'); process.exit(failed ? 1 : 0);
