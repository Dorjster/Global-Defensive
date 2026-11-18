// 1.9.2 ITEM 19 — the 60 fps cap: where it comes from and that it is gone with VSync off. A solo Defuse on Dust II (the CS2 map
// file from GD_MAPS_DIR / the app's maps when present — checked: "file" and the triangle count), 4 bots, freeze 0, standing at
// the spawn turning a little; the frames the game drew (gfx.render), on performance.now(), for `secs` after a 3 s settle;
// the performance overlay's first line (cl_showfps 1 / gdPerf) read back: its "limit:", fps_max and VSync.
//   node tests/browser/gd-fps-cap.mjs <repo> <out> <case> [preset=Low] [fps=0|auto|N] [secs=15] [view=1920x1080@1] [app=<GDdev.app>]
// case: chrome      — Chrome as players run it (VSync on: rAF once per refresh)
//       chrome-free — Chrome with --disable-gpu-vsync --disable-frame-rate-limit (what the desktop app's VSync Off adds)
//       app-on / app-off — the desktop app (an Electron binary whose app folder is this worktree's desktop/, app=<path to .app>),
//                   with a fresh user folder (assets and maps symlinked from the owner's app folder) and video.json VSync on / off
// Muted (--mute-audio). One run at a time under gd-plans/b15/browser.lock (the caller takes it). Writes <out>/fpscap-<case>-<preset>-<fps>.json.
import { chromium } from 'playwright-core'; import { spawn, execFileSync } from 'node:child_process'; import { mkdtempSync, mkdirSync, writeFileSync, symlinkSync, existsSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root, out, kase = 'chrome', ...rest] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const O = Object.fromEntries(rest.map(a => { const i = a.indexOf('='); return i > 0 ? [a.slice(0, i), a.slice(i + 1)] : [a, '1']; }));
const PRESET = O.preset || 'Low', FPS = O.fps ?? '0', SECS = +(O.secs || 15), VIEW = O.view || '1920x1080@1';
const [, W, H, DSF] = /^(\d+)x(\d+)@([\d.]+)$/.exec(VIEW).map(Number);
const OWNER = path.join(os.homedir(), 'Library', 'Application Support', 'Global Defensive');
const ASSETS = process.env.GD_ASSETS_DIR || path.join(OWNER, 'assets'), MAPS = process.env.GD_MAPS_DIR || path.join(OWNER, 'maps');
const sh = (c, a) => { try { return execFileSync(c, a, { encoding: 'utf8' }).trim(); } catch { return ''; } };
const prefs = { graphics: PRESET === 'Very Low' ? 'Low' : PRESET, gdPreset: PRESET, gdPerf: true, ...(FPS === 'auto' ? { fpsCapAuto: true, fpsCapV: 3 } : { fpsCap: +FPS, fpsCapAuto: false, fpsCapV: 3 }) };
const kill = []; process.on('exit', () => { for (const k of kill) try { k(); } catch {} });
let b, p, ctx;
if (kase.startsWith('chrome')) {
  const server = spawn(process.execPath, ['lan/server.mjs', '--fpscap'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'FPSCAP', HOST_KEY: 'k', GD_ASSETS_DIR: ASSETS, GD_MAPS_DIR: MAPS, CAMPAIGN_SAVE: path.join(mkdtempSync(path.join(os.tmpdir(), 'fc-')), 's.json') }, stdio: ['ignore', 'pipe', 'pipe'] });
  kill.push(() => server.kill()); let log = ''; server.stderr.on('data', d => { log += d; });
  const base = await new Promise(r => server.stdout.on('data', d => { log += d; const m = /localhost:(\d+)/.exec(String(d)); if (m) r('http://127.0.0.1:' + m[1]); }));
  b = await chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: false, args: ['--mute-audio', ...(kase === 'chrome-free' ? ['--disable-gpu-vsync', '--disable-frame-rate-limit'] : []), '--use-angle=metal', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows'] });
  kill.push(() => b.close());
  p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: DSF });
  await p.addInitScript(pr => { localStorage.setItem('infra-name', 'Fps'); localStorage.setItem('infra-face-name', 'Fps'); localStorage.setItem('infra-face', 'smile'); localStorage.setItem('infra-player-preferences', JSON.stringify(pr)); }, prefs);
  await p.goto(base + '/');
} else {
  const appExe = path.join(O.app, 'Contents', 'MacOS', 'global-defensive'); if (!existsSync(appExe)) { console.error('no app binary at ' + appExe); process.exit(2); }
  const userDir = path.join(mkdtempSync(path.join(os.tmpdir(), 'gd-fpscap-')), 'Global Defensive'); mkdirSync(userDir);
  symlinkSync(ASSETS, path.join(userDir, 'assets')); symlinkSync(MAPS, path.join(userDir, 'maps'));   // (the owner's imported CS2 assets and maps: linked, never copied or written)
  writeFileSync(path.join(userDir, 'video.json'), JSON.stringify({ vsync: kase !== 'app-off' }) + '\n');
  const port = 9400 + Math.floor(Math.random() * 400), env = { ...Object.fromEntries(Object.entries(process.env).filter(([k]) => k !== 'ELECTRON_RUN_AS_NODE')), GD_INFRA_IMPORT: 'skip' };
  const app = spawn(appExe, ['--mute-audio', '--remote-debugging-port=' + port, '--user-data-dir=' + userDir], { stdio: 'ignore', env }); kill.push(() => app.kill());
  for (let i = 0; i < 80 && !b; i++) { try { b = await chromium.connectOverCDP('http://127.0.0.1:' + port); } catch { await new Promise(r => setTimeout(r, 500)); } }
  if (!b) { console.error('the app did not open its debugging port'); process.exit(1); }
  p = b.contexts()[0].pages()[0]; for (let i = 0; !p && i < 40; i++) { await new Promise(r => setTimeout(r, 500)); p = b.contexts()[0].pages()[0]; }
  await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 90000 });
  await p.evaluate(pr => { localStorage.setItem('infra-name', 'Fps'); localStorage.setItem('infra-face-name', 'Fps'); localStorage.setItem('infra-face', 'smile'); localStorage.setItem('infra-player-preferences', JSON.stringify(pr)); }, prefs);
  await p.reload();
  await p.setViewportSize?.({ width: W, height: H }).catch(() => {});
}
p.setDefaultTimeout(120000); const errs = []; p.on('pageerror', e => { errs.push(e.message); console.log('pageerror', e.message); }); p.on('crash', () => console.log('PAGE CRASH')); p.on('close', () => console.log('page closed')); p.on('console', m => { if (m.type() === 'error') console.log('console.error', m.text().slice(0, 200)); }); p.on('dialog', d => d.accept());
await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 90000 }); await p.waitForTimeout(1500);
const desktop = await p.evaluate(() => globalThis.infraDesktop?.info?.() || null);
await p.evaluate(() => document.querySelector('[data-start=arena]').click()); await p.waitForTimeout(500);
await p.selectOption('#ss-ar-kind', 'defuse'); await p.waitForTimeout(300); await p.selectOption('#ss-ar-map', 'dust2'); await p.selectOption('#ss-ar-bots', '4');
await p.evaluate(() => { const m = document.querySelector('details.gd-more'); if (m) m.open = true; const f = document.getElementById('ss-ar-freeze'); if (f) f.value = '0'; });   // (freeze 0: the match's own setting)
await p.evaluate(() => document.getElementById('ss-ar-solo').click());
await p.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.arenaUI?.defuse, null, { timeout: 300000 });
// CS2's team pick opens by itself (you watch until you choose): 1 = Terrorists
await p.waitForFunction(() => __infra.lab.arenaUI.teamOpen, null, { timeout: 8000 }).catch(() => {});
for (let i = 0; i < 5; i++) { await p.keyboard.press('Digit1'); await p.waitForTimeout(600); if (await p.evaluate(() => Object.entries(__infra.lab.arenaUI.defuse?.teams || {}).some(([k, t]) => /^fps/.test(k) && (t === 't' || t === 'ct')))) break; }
await p.keyboard.press('Escape'); await p.waitForTimeout(300);
await p.waitForFunction(() => __infra.lab.arenaScene?.inArena(__infra.camera.position.z) && __infra.lab.world.operations.game.combat?.d?.round?.phase === 'live', null, { timeout: 60000 }).catch(() => console.log('WARN not live / not in the arena'));
await p.waitForTimeout(2500); await p.evaluate(() => { __infra.lab.campaignUI?.close?.(); __infra.lab.arenaUI?.buy?.(false); __infra.lab.enter?.(); });
const info = await p.evaluate(() => { const gl = __infra.renderer.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info'); let tris = 0; __infra.lab.arenaScene?.root?.traverse?.(o => { const g = o.geometry; if (g?.index) tris += g.index.count / 3; }); return { map: __infra.lab.world.operations.game.arena?.map, file: !!__infra.lab.arenaScene?.boxes?.nadeMesh, mapTris: Math.round(tris), ratio: __infra.renderer.getPixelRatio(), css: [innerWidth, innerHeight, devicePixelRatio], gpu: e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : '', phase: __infra.lab.world.operations.game.combat?.d?.round?.phase, freeze: __infra.lab.world.operations.game.combat?.d?.freeze, preset: __infra.gdPerf?.frameCap?.() }; });
console.log('case', kase, 'preset', PRESET, 'fps_max', FPS, JSON.stringify(info), desktop ? 'desktop vsync ' + desktop.vsync + ' hz ' + desktop.hz : '');
await p.evaluate(() => { const g = __infra.gfx, f = g.render, M = globalThis.__M = { on: false, t: [] }; g.render = function () { const o = f.apply(this, arguments); if (M.on) M.t.push(performance.now()); return o; }; });
await p.waitForTimeout(3000);
await p.evaluate(() => { __M.t = []; __M.on = true; });
const t0 = Date.now(); let k = 0; while (Date.now() - t0 < SECS * 1000) { await p.mouse.move(800 + (k++ % 2 ? 40 : -40), 500); await p.waitForTimeout(250); }
const R = await p.evaluate(() => { __M.on = false; const t = __M.t, gaps = []; for (let i = 1; i < t.length; i++) gaps.push(t[i] - t[i - 1]); const s = [...gaps].sort((a, b) => a - b), q = k => +(s[Math.min(s.length - 1, Math.floor(s.length * k))] || 0).toFixed(2);
  const per = []; for (const x of t) { const k = Math.floor((x - t[0]) / 1000); per[k] = (per[k] || 0) + 1; }
  const I = __infra, el = document.getElementById('gd-perf'); return { perSec: per, frames: t.length, fps: +((t.length - 1) / ((t.at(-1) - t[0]) / 1000)).toFixed(1), p50: q(.5), p95: q(.95), p99: q(.99), max: q(1), cpuMs: +(I.gdPerf?.cpuMs?.() || 0).toFixed(2), gpuMs: I.gpuMs, gpuTailMs: I.gpuTailMs, free: I.gdPerf?.frameGate?.free, vsyncMs: +(I.gdPerf?.frameGate?.vsync || 0).toFixed(2), cap: I.gdPerf?.frameCap?.(), ratio: I.renderer.getPixelRatio(), calls: I.renderer.info.render.calls, overlay: el ? el.textContent.split('\n')[0].slice(0, 400) : null, overlayAll: el ? el.innerText.slice(0, 900) : null }; });
const machine = { power: sh('pmset', ['-g', 'batt']).split('\n').slice(0, 2).join(' | '), lowPower: /lowpowermode\s+1/.test(sh('pmset', ['-g'])), cpu: sh('sysctl', ['-n', 'machdep.cpu.brand_string']), display: sh('system_profiler', ['SPDisplaysDataType']).split('\n').filter(l => /Resolution|Refresh|Hz|UI Looks/.test(l)).map(l => l.trim()).join(' | ') };
const res = { case: kase, preset: PRESET, fps_max: FPS, view: VIEW, secs: SECS, info, desktop, machine, ...R, errors: errs.slice(0, 5) };
console.log(JSON.stringify(res, null, 1)); writeFileSync(path.join(out, `fpscap-${kase}-${PRESET.replace(/ /g, '')}-${FPS}-${VIEW.replace(/[@x]/g, '_')}.json`), JSON.stringify(res, null, 1));
for (const k2 of kill.reverse()) try { await k2(); } catch {}
process.exit(0);
