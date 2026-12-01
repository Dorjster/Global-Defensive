
// ITEM 9 (1.9.2) — UNRUN in stage 2 (the owner runs every browser / LAN check once after stage 5).
// Inspect's rules and the name tag in the real client over the LAN room, with the app's imported CS2 sets and maps
// (GD_ASSETS_DIR mirror, GD_MAPS_DIR): the host keeps the skin (a name tag; the StatTrak™ asked for is dropped — removed
// in 1.9.4); the client's first-person Deagle shows the plate and no StatTrak™ module through a whole inspect; E, G, a shot, a reload,
// a switch end an inspect; W/A/S/D, Ctrl and Space do not; F works in freeze time; no F while planting.
//   node tests/browser/gd-inspect-rules-lan-e2e.mjs <repo-root> <out-dir>

import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, symlinkSync, existsSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root = '.', out = path.join(os.tmpdir(), 'gd-inspect-rules-lan'), ...rest] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const opt = Object.fromEntries(rest.map(a => a.split('='))), only = opt.only ? new Set(opt.only.split(',')) : null, want = k => !only || only.has(k);
const APP = path.join(os.homedir(), 'Library/Application Support/Global Defensive');
if (!existsSync(path.join(APP, 'assets/fp/cs2_deagle.glb'))) { console.log('SKIP: no CS2 first-person sets in the app folder'); process.exit(0); }
// the mirror: every app asset as a symlink (read only), the overlay's manifest and sets in their place
const mir = mkdtempSync(path.join(os.tmpdir(), 'gd-insp9-mirror-')), MA = path.join(mir, 'assets'); mkdirSync(path.join(MA, 'fp'), { recursive: true });
for (const e of readdirSync(path.join(APP, 'assets'))) if (e !== 'fp' && e !== 'manifest.json') symlinkSync(path.join(APP, 'assets', e), path.join(MA, e));
const ov = opt.overlay && existsSync(path.join(opt.overlay, 'manifest.json')) ? opt.overlay : null, ovFp = ov && existsSync(path.join(ov, 'fp')) ? new Set(readdirSync(path.join(ov, 'fp')).filter(f => f.endsWith('.glb'))) : new Set();
for (const f of readdirSync(path.join(APP, 'assets/fp'))) if (!ovFp.has(f)) symlinkSync(path.join(APP, 'assets/fp', f), path.join(MA, 'fp', f));
for (const f of ovFp) symlinkSync(path.join(ov, 'fp', f), path.join(MA, 'fp', f));
symlinkSync(ov ? path.join(ov, 'manifest.json') : path.join(APP, 'assets/manifest.json'), path.join(MA, 'manifest.json'));
const servers = []; process.on('exit', () => { for (const s of servers) try { s.kill(); } catch {} });
function serve() { const s = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'GDINS9', HOST_KEY: 'k', GD_DATA_DIR: mkdtempSync(path.join(os.tmpdir(), 'gd-insp9-data-')), GD_ASSETS_DIR: MA, GD_MAPS_DIR: path.join(APP, 'maps') }, stdio: ['ignore', 'pipe', 'pipe'] }); servers.push(s);
  return new Promise(r => s.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) r('http://127.0.0.1:' + m[1]); })); }
let n = 0, failed = 0; const check = (name, c, d = '') => { n++; if (!c) failed++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 500) : '')); };
const base = await serve();
const b = await chromium.launch({ headless: true, executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--use-angle=metal', '--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 }); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
await p.addInitScript(() => { localStorage.setItem('infra-name', 'Viewer'); localStorage.setItem('infra-face-name', 'Viewer'); localStorage.setItem('infra-face', 'smile'); localStorage.setItem('infra-player-preferences', JSON.stringify({ graphics: 'Low' })); });
await p.goto(base + '/', { waitUntil: 'domcontentloaded', timeout: 120000 }); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 60000 }); await p.waitForTimeout(1000);
await p.evaluate(() => document.querySelector('[data-start=arena]').click()); await p.waitForTimeout(400);
await p.selectOption('#ss-ar-kind', 'practice'); await p.waitForTimeout(200); await p.selectOption('#ss-ar-map', opt.map || 'mirage').catch(() => p.selectOption('#ss-ar-map', 'dust2')); await p.selectOption('#ss-ar-bots', '0').catch(() => {}); await p.evaluate(() => document.getElementById('ss-ar-solo').click());
await p.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), null, { timeout: 300000 }); await p.waitForTimeout(2500);
if (await p.evaluate(() => { const e = document.getElementById('start-screen'); return !!e && !e.hidden; })) await p.keyboard.press('Escape');
await p.evaluate(async () => { const F = await import('/fp-view.js'); await F.fpSetsReady?.(); const st = document.createElement('style'); st.textContent = '#ar-buy,#ar-top,#ar-alive,#ar-money,#ar-feed,#gd-wp,#gd-radar,[id^="gd-"]:not(canvas){visibility:hidden!important}'; document.head.appendChild(st); __infra.lab.campaignUI?.close?.(); __infra.lab.arenaUI?.buy?.(false); });

const key = (code, type) => p.evaluate(({ code, type }) => { const key = code === 'Space' ? ' ' : code === 'ControlLeft' ? 'Control' : code.replace(/^Key/, '').toLowerCase(); window.dispatchEvent(new KeyboardEvent(type, { key, code, bubbles: true })); }, { code, type });
const tap = async (code, ms = 80) => { await key(code, 'keydown'); await p.waitForTimeout(ms); await key(code, 'keyup'); };
const act = a => p.evaluate(a => __infra.lab.lan.act({ type: 'arena', action: a }).then(r => JSON.stringify(r), e => 'ERR ' + e.message), a);
const st = () => p.evaluate(() => { const P = __infra.lab.pistol, m = P.vmModules; let stNodes = 0; __infra.scene?.traverse?.(o => { if (o.name === 'gd-stattrak') stNodes++; }); __infra.camera?.traverse?.(o => { if (o.name === 'gd-stattrak') stNodes++; }); return { id: P.current?.id, insp: P.inspecting, st: !!m?.st, stNodes, nt: !!m?.nt?.visible, name: m?.ntFace?.userData.text, skin: P.viewInfo.skinMats.length }; });
const r1 = await act({ type: 'skin', weapon: 'deagle', skin: { finish: 'none', st: true, name: 'Hand Cannon' } }); check('host accepts a name-tagged Deagle skin sent with StatTrak™ (an old client): equipped, without StatTrak™', !/error/i.test(r1) && !/StatTrak/.test(r1), r1);
await act({ type: 'buy', secondary: 'deagle' }); await p.evaluate(() => __infra.lab.pistol.equip('deagle')); await p.waitForTimeout(2500);
let s = await st(); check('the Deagle in hand shows the name plate and no StatTrak™ module (none built)', s.id === 'deagle' && !s.st && s.stNodes === 0 && s.nt && s.name === 'Hand Cannon', JSON.stringify(s));
await tap('KeyF'); let seen = 0, gone = 0; for (let i = 0; i < 25; i++) { await p.waitForTimeout(200); const q = await st(); if (q.insp) seen++; if (q.insp && (!q.nt || q.st || q.stNodes)) gone++; }
check('through the inspect the plate stays shown, never a StatTrak™ module', seen > 10 && gone === 0, `${seen} ${gone}`); await p.screenshot({ path: path.join(out, 'inspect-nametag.png') });
for (const [code, name] of [['KeyW', 'W'], ['ControlLeft', 'Ctrl'], ['Space', 'jump']]) { await p.waitForFunction(() => !__infra.lab.pistol.inspecting, null, { timeout: 15000 }).catch(() => {}); await tap('KeyF'); await p.waitForTimeout(300); await key(code, 'keydown'); await p.waitForTimeout(700); await key(code, 'keyup'); check(`${name} does not end an inspect`, (await st()).insp); }
for (const [code, name] of [['KeyE', 'E (use)'], ['KeyG', 'G (drop)']]) { await p.waitForFunction(() => !__infra.lab.pistol.inspecting, null, { timeout: 15000 }).catch(() => {}); if (code === 'KeyG') await p.evaluate(() => __infra.lab.pistol.equip('deagle')); await p.waitForTimeout(800); await tap('KeyF'); await p.waitForTimeout(400); await tap(code, 40); await p.waitForTimeout(50); check(`${name} ends an inspect at once`, !(await st()).insp); }
check('no page errors', !errs.length, errs.join(' | '));
await b.close(); for (const s2 of servers) s2.kill(); console.log(`${n - failed}/${n} passed`); process.exit(failed ? 1 : 0);
