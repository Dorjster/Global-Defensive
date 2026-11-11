// The frame rate limit in the real page (b6 FPS): a fresh profile is on Auto — the browser measures its refresh (frame-gate.js
// probeRefresh via live-settings.js) and Auto becomes that refresh clamped to 120–240; Settings → Frame rate limit offers
// "Auto (N FPS)", 60 / 90 / 120 / 144 / 165 / 180 / 200 / 240 and "Unlimited (display refresh)", nothing below 60; picking
// 60 turns Auto off and is saved, picking Auto turns it on again; the desktop app's hz (a stand-in infraDesktop: info 165,
// then desktop:hz 240 when the window moves) drives Auto there; an old save's 30 reads as 60. No page errors.
//   node tests/browser/gd-fps-settings-e2e.mjs <repo-root> [out-dir]
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import { mkdtempSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const root = process.argv[2] || process.cwd();
const server = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'FPS001', HOST_KEY: 'k', GD_DATA_DIR: mkdtempSync(path.join(os.tmpdir(), 'gdfps-')) }, stdio: ['ignore', 'pipe', 'pipe'] });
process.on('exit', () => { try { server.kill(); } catch {} });
const port = await new Promise(r => server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) r(+m[1]); }));
const base = 'http://127.0.0.1:' + port + '/';
const b = await chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--use-angle=metal', '--mute-audio'] });
let ok = 0, n = 0; const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 400) : '')); };
const open = async init => { const p = await b.newPage({ viewport: { width: 1440, height: 900 } }), errs = []; p.on('pageerror', x => errs.push(x.message)); if (init) await p.addInitScript(init); await p.goto(base); await p.waitForFunction(() => document.querySelector('#start-screen [data-start="settings"]'), null, { timeout: 60000 }); return { p, errs }; };
const prefs = p => p.evaluate(() => JSON.parse(localStorage.getItem('infra-player-preferences') || '{}'));
const auto = hz => Math.min(240, [120, 144, 165, 180, 200, 240].find(s => s >= Math.max(120, Math.min(240, hz)) - 1) || 240);
try {
  // a browser: measured
  { const { p, errs } = await open();
    await p.waitForFunction(() => +JSON.parse(localStorage.getItem('infra-player-preferences') || '{}').fpsHz > 0, null, { timeout: 15000 }).catch(() => {});
    const s = await prefs(p);
    check('fresh profile: Auto on, the refresh measured, the cap = the refresh clamped to 120–240', s.fpsCapAuto === true && s.fpsHz > 0 && s.fpsCap === auto(s.fpsHz) && s.fpsCapV === 3, JSON.stringify({ cap: s.fpsCap, hz: s.fpsHz, auto: s.fpsCapAuto }));
    await p.click('#start-screen [data-start="settings"]');
    const sel = await p.evaluate(() => { const e = document.querySelector('select[data-set="fpsCap"]'); return e && { v: e.value, o: [...e.options].map(o => [o.value, o.textContent]), title: e.closest('label')?.title }; });
    check('Settings: "Auto (N FPS)" selected first, 60–240 and Unlimited (display refresh), nothing below 60', sel && sel.v === 'auto' && sel.o.map(o => o[0]).join() === 'auto,60,90,120,144,165,180,200,240,0' && sel.o[0][1] === `Auto (${auto(sel && (await prefs(p)).fpsHz)} FPS)` && sel.o.at(-1)[1] === 'Unlimited (display refresh)' && /Minimum 60/.test(sel.title), JSON.stringify(sel?.o));
    await p.selectOption('select[data-set="fpsCap"]', '60'); let s2 = await prefs(p);
    check('picking 60 FPS: saved, Auto off', s2.fpsCap === 60 && s2.fpsCapAuto === false, JSON.stringify({ cap: s2.fpsCap, auto: s2.fpsCapAuto }));
    await p.selectOption('select[data-set="fpsCap"]', 'auto'); s2 = await prefs(p);
    check('picking Auto: on again, the display\'s cap', s2.fpsCapAuto === true && s2.fpsCap === auto(s2.fpsHz));
    check('no page errors (browser)', !errs.length, errs.join(' | ')); await p.close(); }
  // the desktop app: Electron's hz (desktop:info), then desktop:hz
  { const { p, errs } = await open(() => { globalThis.infraDesktop = { platform: 'darwin', info: async () => ({ hz: 165, version: '0' }), onHz: cb => { globalThis.__hz = cb; } }; });
    await p.waitForFunction(() => JSON.parse(localStorage.getItem('infra-player-preferences') || '{}').fpsCap === 165, null, { timeout: 10000 }).catch(() => {});
    check('desktop: Auto from desktop:info (165 Hz → 165)', (await prefs(p)).fpsCap === 165, (await prefs(p)).fpsCap);
    await p.evaluate(() => globalThis.__hz?.(240)); await p.waitForTimeout(200);
    check('desktop: the window moved to a 240 Hz screen → 240', (await prefs(p)).fpsCap === 240, (await prefs(p)).fpsCap);
    check('no page errors (desktop)', !errs.length, errs.join(' | ')); await p.close(); }
  // an old save: 30 ("battery") → 60
  { const { p, errs } = await open(() => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('infra-player-preferences', JSON.stringify({ fpsCap: 30, fpsCapV: 2 })); } });
    await p.click('#start-screen [data-start="settings"]');
    const v = await p.evaluate(() => document.querySelector('select[data-set="fpsCap"]')?.value);
    check('an old 30 FPS save: 60 FPS selected (60 minimum)', v === '60', v);
    check('no page errors (old save)', !errs.length, errs.join(' | ')); await p.close(); }
} finally { await b.close(); server.kill(); }
console.log(`${ok === n ? 'PASS' : 'FAIL'}: gd-fps-settings-e2e · ${ok}/${n}`); process.exit(ok === n ? 0 : 1);
