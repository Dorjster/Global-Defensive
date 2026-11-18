// b15 ITEM 8 — CS2's quick switch in a real muted browser over the LAN room (lan/server.mjs, solo deathmatch, no bots):
// Q toggles the last two weapons, the slot keys and a buy move that memory, wheel up (invprev: the keydown the wheel
// handler sends — pointer lock is not available headless) steps back in slot order, a grenade's auto-return goes to the
// previous weapon and Q then returns to grenades only while you carry one, and an AWP quick-switched straight after a
// shot cannot fire before its 1455 ms bolt (the host takes the shot that follows).
// Run with the imported CS2 assets and maps (the owner's folders), muted, under the b15 browser lock:
//   GD_ASSETS_DIR="$HOME/Library/Application Support/Global Defensive/assets" GD_MAPS_DIR="$HOME/Library/Application Support/Global Defensive/maps" \
//   node tests/browser/gd-lastinv-lan-e2e.mjs <repo-root> <out-dir>
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import { mkdtempSync, mkdirSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root, out] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const server = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'GDQ001', HOST_KEY: 'k', CAMPAIGN_SAVE: path.join(mkdtempSync(path.join(os.tmpdir(), 'gdq-')), 's.json') }, stdio: ['ignore', 'pipe', 'pipe'] });
let log = ''; server.stdout.on('data', d => { log += d; }); server.stderr.on('data', d => { log += d; });
process.on('exit', () => { try { server.kill(); } catch {} });
const base = await new Promise(r => server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) r('http://127.0.0.1:' + m[1]); }));
const b = await chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--mute-audio', '--use-angle=metal', '--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage({ viewport: { width: 1600, height: 900 } }); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
let ok = 0, n = 0; const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 240) : '')); };
try {
  await p.addInitScript(() => { localStorage.setItem('infra-name', 'Tester'); localStorage.setItem('infra-face-name', 'Tester'); localStorage.setItem('infra-face', 'smile'); });
  await p.goto(base + '/', { waitUntil: 'domcontentloaded', timeout: 120000 }); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 60000 }); await p.waitForTimeout(1200);
  await p.evaluate(() => document.querySelector('[data-start=arena]').click()); await p.waitForTimeout(400);
  await p.selectOption('#ss-ar-kind', 'practice'); await p.selectOption('#ss-ar-map', 'dust2'); await p.selectOption('#ss-ar-bots', '0'); await p.evaluate(() => document.getElementById('ss-ar-solo').click());   // (Practice on Dust II: a CS2 map file when the maps are imported — Deathmatch has only GD's own maps)
  await p.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), null, { timeout: 90000 });
  const fromFile = await p.evaluate(() => { let f = false; __infra.scene.traverse(o => { if (o.userData?.cs2Render) f = true; }); return f; }).catch(() => false);   // (the CS2 map file drawn: its render meshes are in the scene)
  check('the CS2 map file is loaded (imported maps)', !!process.env.GD_MAPS_DIR && fromFile, log.match(/.{0,80}"file":true.{0,40}/)?.[0] || '(set GD_MAPS_DIR)');
  await p.waitForTimeout(800); await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  const held = () => p.evaluate(() => __infra.lab.pistol.current?.id);
  const buy = id => p.evaluate(async id => { __infra.lab.arenaUI.buy(true); await new Promise(r => setTimeout(r, 300)); document.querySelector(`#ar-buy [data-pick="${id}"]`)?.click(); await new Promise(r => setTimeout(r, 700)); __infra.lab.arenaUI.buy(false); __infra.lab.enter(); }, id);
  await buy('ak'); await p.waitForTimeout(400);
  await p.keyboard.press('Digit2'); await p.waitForTimeout(150); await p.keyboard.press('Digit1'); await p.waitForTimeout(150);
  check('keys 2 then 1: the rifle in hand, Q remembers the pistol', await held() === 'ak' && await p.evaluate(() => __infra.lab.pistol.lastInv) !== 'ak');
  const seq = []; for (let i = 0; i < 3; i++) { await p.keyboard.press('KeyQ'); await p.waitForTimeout(150); seq.push(await held()); }
  check('Q toggles pistol / rifle / pistol', seq[0] !== 'ak' && seq[1] === 'ak' && seq[2] === seq[0], seq.join());
  await p.keyboard.down('KeyQ'); await p.waitForTimeout(700); await p.keyboard.up('KeyQ'); check('a held Q switches once (no autorepeat)', await held() === 'ak', await held());
  await p.evaluate(() => dispatchEvent(new KeyboardEvent('keydown', { code: 'WheelUp', key: '' }))); await p.waitForTimeout(150);
  check('wheel up (invprev) from the rifle: wraps to the last item carried', await held() !== 'ak', await held());
  // A grenade's auto-return and Q after it.
  await buy('he'); await p.keyboard.press('Digit1'); await p.waitForTimeout(1100); await p.keyboard.press('Digit4'); await p.waitForTimeout(1100);
  await p.evaluate(() => { const P = __infra.lab.pistol; P.button(0, true); setTimeout(() => P.button(0, false), 250); }); await p.waitForTimeout(1600);
  check('HE thrown: back to the rifle (the previous weapon)', await held() === 'ak', await held());
  await p.keyboard.press('KeyQ'); await p.waitForTimeout(150);
  check('no grenade left: Q goes to the pistol, not a grenade', await p.evaluate(() => __infra.lab.pistol.current?.kind) === 'pistol', await held());
  // AWP: shot, Q out and back at once, clicks until it fires — never sooner than the 1455 ms bolt.
  await buy('sniper'); await p.keyboard.press('Digit1'); await p.waitForTimeout(1500);
  const r = await p.evaluate(async () => { const P = __infra.lab.pistol, s0 = P.shots; P.button(0, true); P.button(0, false); const t0 = performance.now(); if (P.shots !== s0 + 1) return { fired: false };
    await new Promise(r => setTimeout(r, 30)); dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyQ', key: 'q' })); await new Promise(r => setTimeout(r, 30)); dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyQ', key: 'q' }));
    let t1 = null; while (performance.now() - t0 < 2500) { P.button(0, true); P.button(0, false); if (P.shots === s0 + 2) { t1 = performance.now(); break; } await new Promise(r => setTimeout(r, 10)); }
    return { fired: true, back: P.current?.id, gap: t1 && t1 - t0 }; });
  check('AWP quick switch: the next shot comes at the bolt\'s end (≥ 1455 ms), not at 60 ms + 1267 ms deploy', r.fired && r.back === 'sniper' && r.gap >= 1450 && r.gap < 1700, JSON.stringify(r));
  await p.waitForTimeout(1000);
  check('no page errors', errs.length === 0, errs.join(' | '));
  await p.screenshot({ path: path.join(out, 'gd-lastinv.png') });
} finally { await b.close(); server.kill(); }
console.log(`${ok}/${n} passed`); process.exit(ok === n ? 0 : 1);
