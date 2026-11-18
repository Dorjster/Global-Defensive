// The frame rate limit in the real page (b6 FPS): a fresh profile is on Auto — the browser measures its refresh (frame-gate.js
// probeRefresh via live-settings.js) and Auto becomes that refresh clamped to 120–240; Settings → Frame rate limit offers
// "Auto (N FPS)", 60 / 90 / 120 / 144 / 165 / 180 / 200 / 240 and "Unlimited (display refresh)", nothing below 60; picking
// 60 turns Auto off and is saved, picking Auto turns it on again; the desktop app's hz (a stand-in infraDesktop: info 165,
// then desktop:hz 240 when the window moves) drives Auto there; an old save's 30 reads as 60. No page errors.
// 1.9.2 ITEM 19: the VSync select — disabled (On) in a browser; in the desktop stand-in Off saves through desktop:vsync and
// "Restart to apply VSync Off" calls desktop:relaunch.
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
    // 1.9.2 ITEM 19: VSync beside it — a browser can't turn it off (disabled, On)
    const vs = await p.evaluate(() => { const e = document.querySelector('select[data-set="vsync"]'); return e && { v: e.value, dis: e.disabled, o: [...e.options].map(o => o.textContent) }; });
    check('Settings (browser): VSync select disabled, On, "Off (desktop app)"', vs && vs.v === 'on' && vs.dis && vs.o.join() === 'On,Off (desktop app)', JSON.stringify(vs));
    check('no page errors (browser)', !errs.length, errs.join(' | ')); await p.close(); }
  // the desktop app: Electron's hz (desktop:info), then desktop:hz
  { const { p, errs } = await open(() => { globalThis.__vs = []; globalThis.__rl = 0; let saved = true; globalThis.infraDesktop = { platform: 'darwin', info: async () => ({ hz: 165, version: '0', vsync: true, vsyncSaved: saved }), onHz: cb => { globalThis.__hz = cb; }, vsync: async on => { __vs.push(on); if (on === true || on === false) saved = on; return { launched: true, saved, restart: saved !== true }; }, relaunch: async () => { __rl++; return true; } }; });
    await p.waitForFunction(() => JSON.parse(localStorage.getItem('infra-player-preferences') || '{}').fpsCap === 165, null, { timeout: 10000 }).catch(() => {});
    check('desktop: Auto from desktop:info (165 Hz → 165)', (await prefs(p)).fpsCap === 165, (await prefs(p)).fpsCap);
    await p.evaluate(() => globalThis.__hz?.(240)); await p.waitForTimeout(200);
    check('desktop: the window moved to a 240 Hz screen → 240', (await prefs(p)).fpsCap === 240, (await prefs(p)).fpsCap);
    // 1.9.2 ITEM 19: VSync Off saved through desktop:vsync, "Restart to apply VSync Off", the button relaunches
    await p.click('#start-screen [data-start="settings"]'); await p.waitForSelector('select[data-set="vsync"]');
    check('desktop: VSync select enabled, On', await p.evaluate(() => { const e = document.querySelector('select[data-set="vsync"]'); return !e.disabled && e.value === 'on'; }));
    await p.selectOption('select[data-set="vsync"]', 'off'); await p.waitForSelector('[data-vsync-restart]', { timeout: 5000 }).catch(() => {});
    const r = await p.evaluate(() => ({ calls: __vs.slice(), btn: document.querySelector('[data-vsync-restart]')?.textContent || null, v: document.querySelector('select[data-set="vsync"]')?.value }));
    check('desktop: Off → desktop:vsync(false), Off kept selected, "Restart to apply VSync Off"', r.calls.includes(false) && r.v === 'off' && r.btn === 'Restart to apply VSync Off', JSON.stringify(r));
    await p.click('[data-vsync-restart]'); await p.waitForTimeout(200);
    check('desktop: Restart to apply → desktop:relaunch', await p.evaluate(() => __rl) === 1);
    check('no page errors (desktop)', !errs.length, errs.join(' | ')); await p.close(); }
  // an old save: 30 ("battery") → 60
  { const { p, errs } = await open(() => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('infra-player-preferences', JSON.stringify({ fpsCap: 30, fpsCapV: 2 })); } });
    await p.click('#start-screen [data-start="settings"]');
    const v = await p.evaluate(() => document.querySelector('select[data-set="fpsCap"]')?.value);
    check('an old 30 FPS save: 60 FPS selected (60 minimum)', v === '60', v);
    check('no page errors (old save)', !errs.length, errs.join(' | ')); await p.close(); }
} finally { await b.close(); server.kill(); }
console.log(`${ok === n ? 'PASS' : 'FAIL'}: gd-fps-settings-e2e · ${ok}/${n}`); process.exit(ok === n ? 0 : 1);
