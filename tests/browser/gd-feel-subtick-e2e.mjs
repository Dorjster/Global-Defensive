// b11 feel (lane fp): CS2's sub-tick input in the real client. Headless Chrome (muted), a Practice match on an imported
// CS2 map (the app folder's assets and maps, read only), real keydown / keyup / pointerdown events on the page (lab.js).
// Each event is made, then the page is kept busy for 20 ms before it is dispatched — a long frame, as at 30 fps — so its
// timeStamp is 20 ms older than the moment its handler runs. Checks:
//  E1 the imported CS2 map is drawn;
//  E2 W: the first movement tick that moves (arena-move's tick history) is the first tick at or after the key's moment —
//     never a tick before it (CS:GO-style frame keys moved the whole frame's ticks), and not a frame late;
//  E3 W let go: the first tick that slows down is the first at or after the release's moment;
//  E4 a click: the shot is stamped at the click's moment (weapons.js lastShot.at), not when the busy handler ran;
//  plus the frame rate on the preset (information).
//   node tests/browser/gd-feel-subtick-e2e.mjs <repo-root> <out-dir> [map=mirage] [preset=Medium]
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import { mkdtempSync, mkdirSync, writeFileSync, existsSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root = '.', out = path.join(os.tmpdir(), 'gd-feel-subtick'), ...rest] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const opt = Object.fromEntries(rest.map(a => a.split('=')));
const APP = path.join(os.homedir(), 'Library/Application Support/Global Defensive');
if (!existsSync(path.join(APP, 'maps'))) { console.log('SKIP: no imported maps in the app folder'); process.exit(0); }
const servers = [], slog = []; process.on('exit', () => { for (const s of servers) try { s.kill(); } catch {} });
function serve() { const s = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'GDFEEL', HOST_KEY: 'k', GD_DATA_DIR: mkdtempSync(path.join(os.tmpdir(), 'gd-feel-data-')), GD_ASSETS_DIR: path.join(APP, 'assets'), GD_MAPS_DIR: path.join(APP, 'maps') }, stdio: ['ignore', 'pipe', 'pipe'] }); servers.push(s); s.stderr.on('data', d => slog.push(String(d)));
  return new Promise(r => s.stdout.on('data', d => { slog.push(String(d)); const m = /localhost:(\d+)/.exec(String(d)); if (m) r('http://127.0.0.1:' + m[1]); })); }
let n = 0, failed = 0; const check = (name, c, d = '') => { n++; if (!c) failed++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 500) : '')); };
const base = await serve();
const b = await chromium.launch({ headless: true, executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--use-angle=metal', '--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 }); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
await p.addInitScript(preset => { localStorage.setItem('infra-name', 'Viewer'); localStorage.setItem('infra-face-name', 'Viewer'); localStorage.setItem('infra-face', 'smile'); localStorage.setItem('infra-player-preferences', JSON.stringify({ graphics: preset })); }, opt.preset || 'Medium');
await p.goto(base + '/'); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 60000 }); await p.waitForTimeout(1000);
await p.evaluate(() => document.querySelector('[data-start=arena]').click()); await p.waitForTimeout(400);
await p.selectOption('#ss-ar-kind', 'practice'); await p.waitForTimeout(200); await p.selectOption('#ss-ar-map', opt.map || 'mirage').catch(() => p.selectOption('#ss-ar-map', 'dust2')); await p.selectOption('#ss-ar-bots', '0').catch(() => {}); await p.evaluate(() => document.getElementById('ss-ar-solo').click());
await p.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), null, { timeout: 300000 }); await p.waitForTimeout(2500);
if (await p.evaluate(() => { const e = document.getElementById('start-screen'); return !!e && !e.hidden; })) await p.keyboard.press('Escape');
await p.evaluate(() => { const cv = __infra.renderer.domElement; Object.defineProperty(document, 'pointerLockElement', { configurable: true, get: () => cv }); });   // (headless has no pointer lock)
const map = await p.evaluate(() => ({ tris: __infra.renderer.info.render.triangles, map: __infra.lab.world?.operations?.game?.arena?.map || null }));
check('E1 the imported CS2 map is drawn (millions of triangles a frame, or the server read the map file)', map.tris > 1e6 || /"file":\s*true/.test(slog.join('')), JSON.stringify(map));
const act = a => p.evaluate(a => __infra.lab.lan.act({ type: 'arena', action: a }).then(r => JSON.stringify(r), e => 'ERR ' + e.message), a);
await act({ type: 'buy', secondary: 'deagle' }); await p.waitForTimeout(300);
const unfrozen = await p.waitForFunction(() => __infra.lab.world?.operations?.game?.combat?.d?.round?.phase !== 'freeze', null, { timeout: 40000, polling: 200 }).then(() => true, () => false); await p.waitForTimeout(500);
console.log('INFO freeze time over: ' + unfrozen + ' · phase ' + await p.evaluate(() => __infra.lab.world?.operations?.game?.combat?.d?.round?.phase));
const fps = await p.evaluate(() => new Promise(r => { let f = 0; const t0 = performance.now(); const loop = () => { f++; if (performance.now() - t0 < 3000) requestAnimationFrame(loop); else r(f * 1000 / (performance.now() - t0)); }; requestAnimationFrame(loop); }));
console.log(`INFO ${opt.preset || 'Medium'} headless frame rate standing at spawn: ${fps.toFixed(1)} fps`);
// In the page: an event made, the page busy for `busy` ms, then dispatched (its timeStamp is the making moment).
await p.evaluate(() => { const HS = 25, HIST = 32;
  window.__F = {
    late(target, ev, busy = 20) { return new Promise(res => requestAnimationFrame(() => setTimeout(() => { const e = ev(); const t0 = performance.now(); while (performance.now() - t0 < busy) {} target.dispatchEvent(e); res({ ts: e.timeStamp, ran: performance.now() }); }, 4))); },
    key(type, code) { const key = code.replace(/^Key/, '').toLowerCase(); return __F.late(window, () => new KeyboardEvent(type, { key, code, bubbles: true, cancelable: true })); },
    frames(k) { return new Promise(r => { let i = 0; const f = () => (++i >= k ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }); },
    hist() { const c = __infra.lab.move.clk, H = c.hist, cnt = Math.min(c.hn, HIST), out = []; for (let i = cnt - 1; i >= 0; i--) { const o = ((c.hn - 1 - i) % HIST) * HS; out.push({ at: H[o], s0: Math.hypot(H[o + 5], H[o + 7]), s1: Math.hypot(H[o + 12], H[o + 14]) }); } return out; },
  }; });
const TICK = 1 / 128;
const ent = await p.evaluate(async () => { const L = __infra.lab, a0 = L.active, p0 = __infra.camera.position.toArray(); if (!L.active) L.enter(); await new Promise(r => setTimeout(r, 300)); const ui = L.arenaUI, o0 = { open: !!ui?.open, f: Object.keys(ui || {}).filter(k => /buy|team/i.test(k)).join(',') }; try { ui?.buy?.(false); } catch {} try { ui?.teamMenu?.(false); } catch {} try { ui?.team?.(false); } catch {} await new Promise(r => setTimeout(r, 300)); return { o0, pan: { ui: !!L.arenaUI?.open, camp: !!L.campaignUI?.isOpen, menu: !!L.campaignUI?.gdMenuOpen, lan: !!L.lan?.isOpen }, a0, a1: L.active, p0, p1: __infra.camera.position.toArray(), inArena: L.arenaScene?.inArena(__infra.camera.position.z) }; });   // (headless: no pointer lock, so no pointerlockchange → enter(); entered as the click to play does)
console.log('INFO play entered: ' + JSON.stringify(ent));
if (opt.debug) { console.log('DEBUG', await p.evaluate(async () => { const L = __infra.lab; window.dispatchEvent(new KeyboardEvent('keydown', { key: 'w', code: 'KeyW', bubbles: true })); await __F.frames(10); const m = L.move; const r = { keys: Object.keys(L).slice(0, 80).join(','), am: !!m.am, v: m.am && [m.am.vx, m.am.vz], kb: m.clk.kb, kn: m.clk.kn, practice: L.practice ? { frozen: L.practice.frozen, noclip: L.practice.noclip } : null, panels: [...document.querySelectorAll('.panel:not([hidden]),[id$=menu]:not([hidden])')].map(e => e.id).slice(0, 10), pos: __infra.camera.position.toArray() }; window.dispatchEvent(new KeyboardEvent('keyup', { key: 'w', code: 'KeyW', bubbles: true })); return JSON.stringify(r); })); }
// E2 / E3: W pressed, held 400 ms, let go — each event 20 ms late
for (let rep = 0; rep < 3; rep++) {
  await p.waitForTimeout(600);
  // (review: up to 4 tries — W, S, A, D — until a walk is not stopped by a wall, a box or a slope before the release:
  // an obstacle slows the body with the key held, which is not what E3 measures; spawn points vary from run to run)
  let r, tries = 0; for (const code of (rep % 2 ? ['KeyS', 'KeyW', 'KeyD', 'KeyA'] : ['KeyW', 'KeyS', 'KeyA', 'KeyD'])) { tries++;
    r = await p.evaluate(async code => { const d = await __F.key('keydown', code); await __F.frames(3); const h1 = __F.hist(); await new Promise(r => setTimeout(r, 400)); const u = await __F.key('keyup', code); await __F.frames(3); const h2 = __F.hist(); return { d, u, h1, h2, mask: __infra.lab.move.clk.kb }; }, code);
    const tu0 = r.u.ts / 1000, run = r.h2.filter(x => x.at < tu0 - 1e-9 && x.at > tu0 - .12); if (run.length && run.every(x => x.s0 > 1e-3 && x.s1 >= x.s0 - 1e-6)) break; await p.waitForTimeout(800); }
  if (tries > 1) console.log(`INFO rep ${rep + 1}: ${tries} tries before a walk free of obstacles`);
  const td = r.d.ts / 1000, tu = r.u.ts / 1000;
  const firstMove = r.h1.find(x => x.s1 > 1e-6 && x.s0 < 1e-6), before = r.h1.filter(x => x.at < td - 1e-9), movedEarly = before.some(x => x.s1 > 1e-6);
  check(`E2 #${rep + 1} W made 20 ms before its handler ran: movement starts on the first tick at or after the key's moment (never earlier ticks, not a frame late)`, firstMove && !movedEarly && firstMove.at >= td - 1e-9 && firstMove.at - td < TICK + .004, firstMove ? `key ${(td * 1000).toFixed(2)} ms · first moving tick ${(firstMove.at * 1000).toFixed(2)} ms (+${((firstMove.at - td) * 1000).toFixed(2)}) · handler ran +${(r.d.ran - r.d.ts).toFixed(1)} ms · ticks before the key: ${before.length}` : JSON.stringify(r.h1.slice(-8)));
  const firstSlow = r.h2.find(x => x.at >= tu - 0.3 && x.s1 < x.s0 - 1e-6), early = r.h2.filter(x => x.at < tu - 1e-9 && x.at > tu - 0.1).some(x => x.s1 < x.s0 - 1e-6);
  check(`E3 #${rep + 1} W let go 20 ms before its handler ran: slowing starts on the first tick at or after the release's moment`, firstSlow && !early && firstSlow.at >= tu - 1e-9 && firstSlow.at - tu < TICK + .004, firstSlow ? `release ${(tu * 1000).toFixed(2)} ms · first slowing tick ${(firstSlow.at * 1000).toFixed(2)} ms (+${((firstSlow.at - tu) * 1000).toFixed(2)})` : JSON.stringify(r.h2.slice(-8)));
}
// E4: a click 20 ms before its handler ran
await p.waitForTimeout(800);
const s = await p.evaluate(async () => { const P = __infra.lab.pistol; for (let i = 0; i < 20 && P.current?.id !== 'deagle'; i++) { P.equip('deagle'); await new Promise(r => setTimeout(r, 150)); } await new Promise(r => setTimeout(r, 1500)); const cv = __infra.renderer.domElement;
  const d = await __F.late(cv, () => new PointerEvent('pointerdown', { button: 0, buttons: 1, bubbles: true, cancelable: true })); cv.dispatchEvent(new PointerEvent('pointerup', { button: 0, buttons: 0, bubbles: true })); await __F.frames(2);
  return { id: P.current?.id, d, at: P.lastShot?.at ?? null }; });
check('E4 a Desert Eagle click made 20 ms before its handler ran: the shot is stamped at the click\'s moment (CS2 sub-tick), not the handler\'s', s.id === 'deagle' && s.at != null && Math.abs(s.at - s.d.ts) < .5 && s.d.ran - s.d.ts >= 19, `click ${s.d.ts?.toFixed(2)} · shot ${s.at?.toFixed?.(2)} · handler ${s.d.ran?.toFixed(2)} (${s.id})`);
// E5 (review): S held, then B opens the buy menu 20 ms before its handler ran — the movement stops pushing from the B's
// moment (the frame's keys are cleared under a menu; the sub-tick queue must not keep the W it saw before), as CS2.
await p.waitForTimeout(600);
// (b11 integrate: a walk into a wall has no speed to lose — on Dust II's spawn S can be blocked — so try S, then W, A, D)
let m5; for (const K of ['S', 'W', 'A', 'D']) { m5 = await p.evaluate(async K => { const L = __infra.lab; window.dispatchEvent(new KeyboardEvent('keydown', { key: K.toLowerCase(), code: 'Key' + K, bubbles: true })); await new Promise(r => setTimeout(r, 700));   /* (S: back the way E2 walked, never into a wall) */
  const d = await __F.key('keydown', 'KeyB'); await __F.frames(3); const h = __F.hist(); const open = !!L.arenaUI?.open; window.dispatchEvent(new KeyboardEvent('keyup', { key: 'b', code: 'KeyB', bubbles: true }));
  window.dispatchEvent(new KeyboardEvent('keyup', { key: K.toLowerCase(), code: 'Key' + K, bubbles: true })); try { L.arenaUI?.buy?.(false); } catch {} await new Promise(r => setTimeout(r, 300)); return { d, h, open, closed: !L.arenaUI?.open }; }, K);
  const tb = m5.d.ts / 1000, a0 = m5.h.find(x => x.at >= tb - 1e-9); if (a0 && a0.s0 > 1e-3) break; await p.waitForTimeout(600); }
{ const tb = m5.d.ts / 1000, after = m5.h.filter(x => x.at >= tb - 1e-9), pushed = after.filter(x => x.s1 >= x.s0 - 1e-6 && x.s0 > 1e-3);
  check('E5 S held, B (buy menu) made 20 ms before its handler: every tick from the B\'s moment slows down (no key kept under the menu)', m5.open && after.length > 0 && pushed.length === 0 && after[0].s0 > 1e-3, `menu open ${m5.open} · ticks after B ${after.length} · still pushed ${pushed.length} · speed ${after[0]?.s0?.toFixed(1)} → ${after.at(-1)?.s1?.toFixed(1)} · handler +${(m5.d.ran - m5.d.ts).toFixed(1)} ms`); }
check('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
writeFileSync(path.join(out, 'result.json'), JSON.stringify({ map, fps, failed, n }, null, 1));
console.log(`\ngd-feel-subtick-e2e: ${n - failed}/${n} passed`); await b.close(); process.exit(failed ? 1 : 0);
