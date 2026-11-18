// b15 ITEM 20: Settings → Video → Dynamic resolution, in the real game (muted, a CS2 map file when imported).
// Practice on a map with 10 bots, Medium, 1920×1080, the main thread slowed (CDP CPU ×6) so the frame rate cannot hold 60:
//   · Dynamic resolution Auto (Medium: on) — the render scale steps down below the preset's ceiling within ~25 s (practice is a
//     quiet moment: frame-gate.js createScaler may step at once);
//   · Off — the render scale stays at the ceiling the whole time;
//   (the Settings row and its reset: tests/gd-medium60.mjs)
// Run (with the browser lock, imported assets):
//   GD_ASSETS_DIR=… GD_MAPS_DIR=… node tests/browser/gd-dynres-e2e.mjs <repo> [map=dust2] [secs=25]
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import { mkdtempSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root = '.', ...rest] = process.argv.slice(2); const O = Object.fromEntries(rest.map(a => a.split('=')));
const MAP = O.map || 'dust2', SECS = +(O.secs || 25);
let fail = 0; const ok = (m, c, d = '') => { console.log((c ? 'PASS ' : 'FAIL ') + m + (d !== '' ? ' · ' + d : '')); if (!c) fail++; };
const server = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'DYNR01', HOST_KEY: 'k', CAMPAIGN_SAVE: path.join(mkdtempSync(path.join(os.tmpdir(), 'dr-')), 's.json') }, stdio: ['ignore', 'pipe', 'pipe'] });
process.on('exit', () => { try { server.kill(); } catch {} });
const base = await new Promise(r => server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) r('http://127.0.0.1:' + m[1]); }));
const b = await chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: false, args: ['--mute-audio', '--use-angle=metal', '--ignore-gpu-blocklist', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows'] });
async function run(dynRes) {
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  await p.addInitScript(v => { localStorage.setItem('infra-name', 'DynRes'); localStorage.setItem('infra-player-preferences', JSON.stringify({ graphics: 'Medium', gdPreset: 'Medium', ...(v ? { dynRes: v } : {}) })); }, dynRes);
  await p.goto(base + '/'); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 60000 }); await p.waitForTimeout(1000);
  await p.evaluate(() => document.querySelector('[data-start=arena]').click()); await p.waitForTimeout(400);
  await p.selectOption('#ss-ar-kind', 'practice'); await p.waitForTimeout(300); await p.selectOption('#ss-ar-map', MAP);
  await p.evaluate(() => { const s = document.getElementById('ss-ar-bots'); const o = document.createElement('option'); o.textContent = '10'; s.append(o); s.value = '10'; const f = document.getElementById('ss-pr-bots'); if (f) f.value = 'fight'; });
  await p.evaluate(() => document.getElementById('ss-ar-solo').click());
  await p.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), null, { timeout: 300000 });
  await p.evaluate(() => { __infra.lab.campaignUI?.close?.(); __infra.lab.arenaUI?.buy?.(false); __infra.lab.enter(); });
  const r0 = await p.evaluate(() => ({ ratio: __infra.renderer.getPixelRatio(), cs2: !!__infra.lab.arenaScene?.boxes?.nadeMesh }));
  const cdp = await p.context().newCDPSession(p); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
  const seen = []; for (let i = 0; i < SECS; i++) { await p.waitForTimeout(1000); seen.push(await p.evaluate(() => +__infra.renderer.getPixelRatio().toFixed(2))); }
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  await p.close(); return { start: r0.ratio, cs2: r0.cs2, min: Math.min(...seen), seen };
}
try {
  const auto = await run(null), off = await run('off');
  ok(`map ${MAP} is the imported CS2 map file`, auto.cs2 && off.cs2);
  ok('Auto on Medium: the render scale steps down below the ceiling when the frame rate cannot hold 60', auto.min < auto.start - .01, JSON.stringify(auto));
  ok('Off: the render scale stays at the ceiling', off.min >= off.start - .01, JSON.stringify(off));
} finally { await b.close(); server.kill(); }
console.log(fail ? `FAIL: gd-dynres-e2e · ${fail} failed` : 'PASS: gd-dynres-e2e'); process.exitCode = fail ? 1 : 0;
