// GD 1.9.8 — the owner: "on Windows having trouble with mouse click spraying shots". On Windows, under pointer lock with raw
// input, Chromium gives each mouse move the left button only from its own record of raw button transitions; a press it did
// not see as raw reads "up" on every move, and lab.js let the trigger go on such a move: the first pull down ended the spray.
// L: the latency tools (gd_latency_test's bar black, then white on the frame after a click; the overlay line; no GL error).
// Real Practice match (headless Chrome, the app's CS2 maps, muted), an AK, the left button pressed on the canvas, then moves
// every 16 ms for 1.2 s (the recoil pull down: movementY 3):
//  W1 Windows (user agent), moves that never carry the button: the spray goes on (≥ 9 shots — the AK's 600 / min);
//  W2 Windows, moves that carried it, then moves without it: the hold ends (the b17 guard against a lost release still works);
//  W4 Windows, a new hold after W2 (whose moves carried the button), moves without it: the spray goes on (the guard is reset by the press);
//  M1 Mac (user agent), moves without it: the hold ends at once, as before 1.9.8 (also shows this test sees the bug).
//   node tests/browser/gd-windows-spray-e2e.mjs <repo-root> [map=dust2]
import { spawn } from 'node:child_process'; import { mkdtempSync, existsSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const root = path.resolve(process.argv[2] || '.'), opt = Object.fromEntries(process.argv.slice(3).map(a => a.split('=')));
const APP = path.join(os.homedir(), 'Library/Application Support/Global Defensive');
if (!existsSync(path.join(APP, 'maps'))) { console.log('SKIP: no imported maps in the app folder'); process.exit(0); }
const { chromium } = await import(path.join(root, 'node_modules/playwright-core/index.mjs'));
const servers = []; process.on('exit', () => { for (const s of servers) try { s.kill(); } catch {} });
function serve() { const s = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'GDSPRY', HOST_KEY: 'k', GD_DATA_DIR: mkdtempSync(path.join(os.tmpdir(), 'gd-spray-')), GD_ASSETS_DIR: path.join(APP, 'assets'), GD_MAPS_DIR: path.join(APP, 'maps') }, stdio: ['ignore', 'pipe', 'pipe'] }); servers.push(s);
  return new Promise(r => s.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) r('http://127.0.0.1:' + m[1]); })); }
let n = 0, failed = 0; const check = (name, c, d = '') => { n++; if (!c) failed++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + d : '')); };
const UA = { win: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36', mac: null };
const b = await chromium.launch({ headless: true, executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
async function match(os_) {
  const base = await serve(); const ctx = await b.newContext({ viewport: { width: 1280, height: 720 }, ...(UA[os_] ? { userAgent: UA[os_] } : {}) }); const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(() => { localStorage.setItem('infra-name', 'Spray'); localStorage.setItem('infra-face-name', 'Spray'); localStorage.setItem('infra-face', 'smile'); localStorage.setItem('infra-player-preferences', JSON.stringify({ graphics: 'Low', volume: 0 })); });
  await p.goto(base + '/'); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 60000 }); await p.waitForTimeout(800);
  await p.evaluate(() => document.querySelector('[data-start=arena]').click()); await p.waitForTimeout(400);
  await p.selectOption('#ss-ar-kind', 'practice'); await p.waitForTimeout(200); await p.selectOption('#ss-ar-map', opt.map || 'dust2'); await p.selectOption('#ss-ar-bots', '0').catch(() => {}); await p.evaluate(() => document.getElementById('ss-ar-solo').click());
  await p.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), null, { timeout: 300000 }); await p.waitForTimeout(2500);
  if (await p.evaluate(() => { const e = document.getElementById('start-screen'); return !!e && !e.hidden; })) await p.keyboard.press('Escape');
  await p.evaluate(() => { const cv = __infra.renderer.domElement; Object.defineProperty(document, 'pointerLockElement', { configurable: true, get: () => cv }); });   // (headless has no pointer lock)
  const act = a => p.evaluate(a => __infra.lab.lan.act({ type: 'arena', action: a }).then(r => JSON.stringify(r), e => 'ERR ' + e.message), a);
  console.log('INFO buy', await act({ type: 'buy', primary: 'ak' })); await p.waitForTimeout(400); for (let k = 0; k < 4 && await p.evaluate(() => !document.getElementById('ar-buy')?.hidden); k++) { await p.keyboard.press('Escape'); await p.waitForTimeout(300); } await p.evaluate(() => __infra.lab.enter()); await p.keyboard.press('Digit1'); await p.waitForTimeout(1500);
  await p.waitForFunction(() => __infra.lab.world?.operations?.game?.combat?.d?.round?.phase !== 'freeze', null, { timeout: 40000, polling: 200 }).catch(() => {}); await p.waitForTimeout(400);
  await p.evaluate(() => __infra.lab.enter()); const ua = await p.evaluate(() => navigator.userAgent), gun = await p.evaluate(() => __infra.lab.pistol.current?.id || null);
  // one spray: press, `ms` of moves (buttons from fn(i)), let go; the shots it fired
  const spray = (bits, ms = 1200) => p.evaluate(async ([bits, ms]) => { const cv = __infra.renderer.domElement, P = __infra.lab.pistol; const a0 = P.ammo;
    cv.dispatchEvent(new PointerEvent('pointerdown', { button: 0, buttons: 1, bubbles: true, cancelable: true, pointerType: 'mouse', isPrimary: true }));
    const t0 = performance.now(); let i = 0; await new Promise(r => { const f = () => { const b = bits === 'none' ? 0 : bits === 'all' ? 1 : (performance.now() - t0 < 300 ? 1 : 0); document.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, movementX: 0, movementY: 3, buttons: b })); i++; performance.now() - t0 < ms ? setTimeout(f, 16) : r(); }; setTimeout(f, 16); });
    const aAt = P.ammo; cv.dispatchEvent(new PointerEvent('pointerup', { button: 0, buttons: 0, bubbles: true, pointerType: 'mouse', isPrimary: true })); document.dispatchEvent(new MouseEvent('mouseup', { button: 0, bubbles: true }));
    await new Promise(r => setTimeout(r, 300)); return { shots: a0 - aAt, ammo: [a0, aAt, P.ammo], moves: i }; }, [bits, ms]);
  const reload = async () => { await p.keyboard.press('KeyR'); await p.waitForTimeout(3500); };
  // L: the latency tools in the match (gd-latency.js — the same module instance as the game's)
  const L = { before: null, after: null, line: '' };
  if (os_ === 'win') {
    // every frame's bar pixel, read inside the frame (lab.afterRender runs after the bar is drawn, before the frame is handed on)
    await p.evaluate(() => { const I = __infra, L = I.lab, o = L.afterRender; globalThis.__lat = I.latency; __lat.test = true; globalThis.__px = []; L.afterRender = function () { const c = I.renderer.domElement, g = I.renderer.getContext(), d = new Uint8Array(4); g.readPixels(c.width - 10, Math.round(c.height / 2), 1, 1, g.RGBA, g.UNSIGNED_BYTE, d); __px.push([performance.now(), d[0], d[1], d[2]]); if (__px.length > 400) __px.shift(); return o?.apply(this, arguments); }; });
    await p.waitForTimeout(600);
    const clickAt = await p.evaluate(() => { const cv = __infra.renderer.domElement, t = performance.now(); cv.dispatchEvent(new PointerEvent('pointerdown', { button: 0, buttons: 1, bubbles: true, pointerType: 'mouse', isPrimary: true })); cv.dispatchEvent(new PointerEvent('pointerup', { button: 0, buttons: 0, bubbles: true, pointerType: 'mouse', isPrimary: true })); document.dispatchEvent(new MouseEvent('mouseup', { button: 0, bubbles: true })); return t; });
    await p.waitForTimeout(500); await p.screenshot({ path: path.join(os.tmpdir(), 'gd-latency-bar.png') });
    const px = await p.evaluate(() => __px.slice());
    const before = px.filter(f => f[0] < clickAt), after = px.filter(f => f[0] > clickAt);
    L.before = before.length ? before.at(-1).slice(1) : null; L.after = after.length ? after[0].slice(1) : null; L.afterLater = after.find(f => f[0] > clickAt + 300)?.slice(1) || null;
    await p.evaluate(() => document.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, movementX: 5, movementY: 0, buttons: 0 }))); await p.waitForTimeout(300);
    L.line = await p.evaluate(() => __lat.line()); L.glErr = await p.evaluate(() => __infra.renderer.getContext().getError()); await p.evaluate(() => { __lat.test = false; }); await p.keyboard.press('KeyR'); await p.waitForTimeout(3500);
    L.moves = await p.evaluate(async () => { __lat.reset(); const out = []; for (let i = 0; i < 20; i++) { await new Promise(r => setTimeout(r, 7)); const e = new MouseEvent('mousemove', { bubbles: true, movementX: 2, movementY: 0, buttons: 0 }); document.dispatchEvent(e); out.push(performance.now() - e.timeStamp); await new Promise(r => requestAnimationFrame(() => setTimeout(r, 0))); } const R = __lat.rings.move; return { n: R.count, p0: R.q(0), p50: R.q(.5), p100: R.q(1), handlerLag: out.slice(0, 3) }; });
  }
  const res = { ua, gun, L, none: await spray('none') }; await reload(); res.proven = await spray('first300'); await reload(); res.after = await spray('none'); await reload(); res.all = await spray('all'); res.errs = errs; await ctx.close(); return res;
}
try {
  const W = await match('win'); console.log('INFO windows', JSON.stringify(W));
  check('W0 the page reads as Windows, an AK in hand', /Windows/.test(W.ua) && /ak/i.test(String(W.gun)), W.gun);
  check('W1 Windows: moves that never carry the button do not end the spray (≥ 9 shots in 1.2 s)', W.none.shots >= 9, JSON.stringify(W.none));
  check('W2 Windows: moves that carried it, then one without it, end the hold (≤ 5 shots: 300 ms of fire, then let go)', W.proven.shots >= 2 && W.proven.shots <= 5, JSON.stringify(W.proven));
  check('W4 Windows: a new hold after a proven one starts unproven (the press resets the guard): the spray goes on', W.after.shots >= 9, JSON.stringify(W.after));
  check('W3 Windows: moves that carry it: the spray goes on', W.all.shots >= 9, JSON.stringify(W.all));
  check('L1 latency test bar: black before a click (read inside the frame)', W.L.before && W.L.before.every(v => v < 10), JSON.stringify(W.L.before));
  check('L2 latency test bar: white on the first frame after a click, black again after 120 ms', W.L.after && W.L.after.every(v => v > 245) && W.L.afterLater && W.L.afterLater.every(v => v < 10), JSON.stringify([W.L.after, W.L.afterLater]));
  check('L3 the overlay\'s latency line has a move and a click', /move p50 \d+\.\d · p95 \d+\.\d ms · click p50 \d+\.\d/.test(W.L.line), W.L.line);
  check('L5 move → frame: every move counted, between 0.1 and 100 ms', W.L.moves.n >= 18 && W.L.moves.p0 > .1 && W.L.moves.p100 < 100, JSON.stringify(W.L.moves));
  check('L4 no WebGL error from the bar', W.L.glErr === 0, W.L.glErr);
  const M = await match('mac'); console.log('INFO mac', JSON.stringify(M));
  check('M1 Mac: a move without the button ends the hold at once, as before (≤ 1 shot)', M.none.shots <= 1, JSON.stringify(M.none));
  check('M2 Mac: moves that carry it: the spray goes on', M.all.shots >= 9, JSON.stringify(M.all));
  check('no page errors', !W.errs.length && !M.errs.length, [...W.errs, ...M.errs].slice(0, 3).join(' | '));
} finally { await b.close().catch(() => {}); }
console.log(`${failed ? 'FAIL' : 'PASS'}: gd-windows-spray-e2e · ${n - failed}/${n}`); process.exit(failed ? 1 : 0);
