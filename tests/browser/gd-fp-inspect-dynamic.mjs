// b11 inspect ("improve inspects of all things to exact like cs2 so dynamic"): an inspect in motion in the real client.
// Headless Chrome (muted), a Practice match on Mirage with the owner's imported CS2 map and first-person sets (read only:
// a symlink mirror of the app's assets), real keydown / keyup / mousedown / mousemove on the page (lab.js). Checks:
//  DB1 walking (W), a jump (Space) and a crouch (Ctrl) during the AK's inspect: it plays on to its own end, and the view
//      model bobs while walking (CS2's view-model graphs take no movement input: the bob acts on top of the clip);
//  DB2 turning (mouse) during the inspect: the view model trails the turn as it does in idle (the look lag on top);
//  DB3 F after a shot: the inspect is fully in within ~0.1 s (the gun graphs' Attack -> Actions 0.10 s Linear);
//  DB4 the HE's pin during its inspect: cut at once (viewmodel_grenade GLOBAL -> Attack 0.00 s);
//  frame sheets: the Deagle (lookat02), AK, Butterfly and HE inspects shot through, each frame's clip time logged, tiled
//      with ffmpeg into <out>/sheet-<item>.png — compared with CS2's clip marks (WPN_INSPECT_LOOP / OUTRO, the end).
//   node tests/browser/gd-fp-inspect-dynamic.mjs <repo-root> <out-dir> [only=DB1,…,SHEETS] [preset=Medium]
// Skips when the app folder has no CS2 sets. Never writes into the app folder.
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, symlinkSync, existsSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root = '.', out = path.join(os.tmpdir(), 'gd-fp-inspect-dynamic'), ...rest] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const opt = Object.fromEntries(rest.map(a => a.split('='))), only = opt.only ? new Set(opt.only.split(',')) : null, want = k => !only || only.has(k);
const APP = path.join(os.homedir(), 'Library/Application Support/Global Defensive');
if (!existsSync(path.join(APP, 'assets/fp/cs2_deagle.glb'))) { console.log('SKIP: no CS2 first-person sets in the app folder'); process.exit(0); }
// the mirror: every app asset as a symlink (read only), the overlay's manifest and sets in their place
const mir = mkdtempSync(path.join(os.tmpdir(), 'gd-insp-mirror-')), MA = path.join(mir, 'assets'); mkdirSync(path.join(MA, 'fp'), { recursive: true });
for (const e of readdirSync(path.join(APP, 'assets'))) if (e !== 'fp' && e !== 'manifest.json') symlinkSync(path.join(APP, 'assets', e), path.join(MA, e));
const ov = opt.overlay && existsSync(path.join(opt.overlay, 'manifest.json')) ? opt.overlay : null, ovFp = ov && existsSync(path.join(ov, 'fp')) ? new Set(readdirSync(path.join(ov, 'fp')).filter(f => f.endsWith('.glb'))) : new Set();
for (const f of readdirSync(path.join(APP, 'assets/fp'))) if (!ovFp.has(f)) symlinkSync(path.join(APP, 'assets/fp', f), path.join(MA, 'fp', f));
for (const f of ovFp) symlinkSync(path.join(ov, 'fp', f), path.join(MA, 'fp', f));
symlinkSync(ov ? path.join(ov, 'manifest.json') : path.join(APP, 'assets/manifest.json'), path.join(MA, 'manifest.json'));
const servers = [], slog = []; process.on('exit', () => { for (const s of servers) try { s.kill(); } catch {} });
function serve() { const s = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'GDINS7', HOST_KEY: 'k', GD_DATA_DIR: mkdtempSync(path.join(os.tmpdir(), 'gd-insp-data-')), GD_ASSETS_DIR: MA, GD_MAPS_DIR: path.join(APP, 'maps') }, stdio: ['ignore', 'pipe', 'pipe'] }); servers.push(s); s.stderr.on('data', d => slog.push(String(d)));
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
await p.evaluate(async () => { const F = await import('/fp-view.js'); await F.fpSetsReady?.(); const st = document.createElement('style'); st.textContent = '#ar-buy,#ar-top,#ar-alive,#ar-money,#ar-feed,#gd-wp,#gd-radar,[id^="gd-"]:not(canvas){visibility:hidden!important}'; document.head.appendChild(st); __infra.lab.campaignUI?.close?.(); __infra.lab.arenaUI?.buy?.(false); });

await p.evaluate(async () => {
  const F = await import('/fp-view.js'), P = __infra.lab.pistol, cv = __infra.renderer.domElement;
  Object.defineProperty(document, 'pointerLockElement', { configurable: true, get: () => cv });   // (headless has no pointer lock: lab.js reads the mouse as captured)
  const fp = () => P.current ? F.fpFor(P.current.id, P.viewInfo.set) : null;
  const R = window.__R = { F, P, fp, rec: [], on: false, t0: 0,
    sample() { const f = fp(), v = f?.root?.parent; let wIn = 0; if (f?.liveActions) for (const a of f.liveActions) if (a.getClip().name === f.clipNow) wIn = Math.max(wIn, a.getEffectiveWeight());
      R.rec.push({ t: performance.now() - R.t0, id: P.current?.id || null, c: f?.clipNow || null, ct: f ? f.clipTime : 0, d: f?.clipNow ? (f.clipDuration ?? [...f.liveActions].find(x => x.getClip().name === f.clipNow)?.getClip().duration ?? 0) : 0, i: P.inspecting, w: wIn, bx: f ? f.root.position.x : 0, by: f ? f.root.position.y : 0, ry: v ? v.rotation.y : 0, rx: v ? v.rotation.x : 0 }); },
    start() { R.rec = []; R.t0 = performance.now(); R.on = true; const loop = () => { if (!R.on) return; R.sample(); requestAnimationFrame(loop); }; requestAnimationFrame(loop); },
    stop() { R.on = false; return R.rec; },
    key(code, type) { const key = code === 'KeyF' ? 'f' : code === 'Space' ? ' ' : code === 'ControlLeft' ? 'Control' : code.startsWith('Digit') ? code.slice(5) : code.replace(/^Key/, '').toLowerCase(); window.dispatchEvent(new KeyboardEvent(type, { key, code, bubbles: true, ctrlKey: code === 'ControlLeft' && type === 'keydown' })); },
    mouse(type, o) { if (type === 'mousemove') document.dispatchEvent(new MouseEvent('mousemove', { movementX: o.dx || 0, movementY: o.dy || 0, bubbles: true })); else cv.dispatchEvent(new PointerEvent(type, { button: o.button || 0, buttons: type === 'pointerdown' ? 1 : 0, bubbles: true, pointerType: 'mouse' })); },
    run(steps, dur) { R.start(); for (const s of steps) setTimeout(() => { const old = Math.random; if (s.rnd != null) Math.random = () => s.rnd; try { s.mouse ? R.mouse(s.type, s) : R.key(s.code, s.type); } finally { Math.random = old; } }, s.at); return new Promise(r => setTimeout(() => r(R.stop()), dur)); } };
});
const act = a => p.evaluate(a => __infra.lab.lan.act({ type: 'arena', action: a }).then(r => JSON.stringify(r), e => 'ERR ' + e.message), a);
const wait = ms => p.waitForTimeout(ms);
const D = (code, at, rnd) => ({ code, type: 'keydown', at, rnd }), U = (code, at) => ({ code, type: 'keyup', at }), tap = (code, at, rnd, len = 60) => [D(code, at, rnd), U(code, at + len)];
const MV = (at, dx) => ({ mouse: true, type: 'mousemove', at, dx });
async function hold(id, knife = null) { if (knife) await act({ type: 'knife', knife }); await wait(300);
  return p.evaluate(async id => { const P = __R.P; for (let i = 0; i < 20; i++) { P.equip(id); await new Promise(r => setTimeout(r, 150)); if (P.current?.id === id && P.viewInfo.authored) break; } await new Promise(r => setTimeout(r, 2200)); const f = __R.fp(); return { id: P.current?.id, set: P.viewInfo.set, authored: P.viewInfo.authored, clip: f?.clipNow }; }, id); }
const idle = () => p.waitForFunction(() => { const f = __R.fp(); return !f || !String(f.clipNow).startsWith('inspect'); }, null, { timeout: 30000, polling: 100 }).catch(() => {});
const run = async (steps, dur) => { await idle(); return p.evaluate(({ steps, dur }) => __R.run(steps, dur), { steps, dur }); };
const map = await p.evaluate(() => ({ tris: __infra.renderer.info.render.triangles, map: __infra.lab.world?.operations?.game?.arena?.map || null }));
check('the imported CS2 map is drawn (millions of triangles a frame, the server read the map file)', map.tris > 1e6 || /"file":\s*true/.test(slog.join('')), JSON.stringify(map));
await act({ type: 'buy', primary: 'ak' }); await act({ type: 'buy', secondary: 'deagle' }); await act({ type: 'buy-nade', kind: 'he' });
const ha = await hold('ak'); check('the AK in hand with its CS2 set', ha.authored && ha.id === 'ak', JSON.stringify(ha));
const res = {};
if (want('DB1')) { const rec = await run([...tap('KeyF', 100, .1), D('KeyW', 300), ...tap('Space', 1300), D('ControlLeft', 2400), U('ControlLeft', 3400), U('KeyW', 3600)], 6200); res.DB1 = rec;
  const during = rec.filter(r => r.t > 200 && r.t < 3600), cut = during.filter(r => !String(r.c).startsWith('inspect') || !r.i).length, walk = rec.filter(r => r.t > 600 && r.t < 1300), sw = Math.max(...walk.map(r => r.bx)) - Math.min(...walk.map(r => r.bx)), end = rec.findIndex(r => r.t > 200 && !String(r.c).startsWith('inspect')), endT = end > 0 ? rec[end - 1].ct : -1, dur = end > 0 ? rec[end - 1].d : 0;
  check('DB1 AK inspect while walking, jumping and crouching: never cut; the view model bobs while walking; it ends at its own end (WPN_ACTION_COMPLETE)', cut === 0 && sw > .005 && end > 0 && dur > 1 && endT >= dur - .1 - .05, `cut ${cut} · bob ${sw.toFixed(4)} · ended at clip ${endT.toFixed(2)} of ${dur.toFixed(2)} s`); await idle(); }
if (want('DB2')) { const turn = async insp => { const steps = insp ? tap('KeyF', 100, .1) : []; for (let k = 0; k < 14; k++) steps.push(MV(1200 + k * 16, 30)); const rec = await run(steps, 2200); const base = rec.filter(r => r.t > 900 && r.t < 1190), ry0 = base.reduce((s, r) => s + r.ry, 0) / Math.max(1, base.length);
    return { lag: Math.max(...rec.filter(r => r.t >= 1200 && r.t < 1700).map(r => Math.abs(r.ry - ry0))), insp: rec.filter(r => r.t > 1200 && r.t < 1700).every(r => String(r.c).startsWith('inspect')) }; };
  const a = await turn(true); await idle(); const b2 = await turn(false); res.DB2 = { a, b: b2 };
  check('DB2 turning during the AK\'s inspect: the view model trails the turn (look lag) about as far as in idle, and the inspect plays on', a.insp && a.lag > .004 && b2.lag > .004 && Math.abs(a.lag - b2.lag) < .5 * Math.max(a.lag, b2.lag), `inspect ${a.lag.toFixed(4)} rad · idle ${b2.lag.toFixed(4)} rad`); await idle(); }
if (want('DB3')) { const rec = await run([{ mouse: true, type: 'pointerdown', at: 100, button: 0 }, { mouse: true, type: 'pointerup', at: 140, button: 0 }, ...tap('KeyF', 560, .1)], 1500); res.DB3 = rec;
  const i = rec.findIndex(r => String(r.c).startsWith('inspect')), full = i >= 0 ? rec.slice(i).find(r => r.w > .99) : null, fromFire = i > 0 && String(rec[i - 1].c).startsWith('fire');
  check('DB3 AK: F 0.46 s after a shot (its block 0–0.4 s over, the shot still on screen) — the inspect is fully in ~0.1 s later (CS2: 0.10 s Linear)', fromFire && full && full.t - rec[i].t < 160, i >= 0 ? `from ${rec[i - 1]?.c} · full after ${full ? Math.round(full.t - rec[i].t) : '-'} ms` : 'no inspect'); await idle(); }
if (want('DB4')) { const h = await hold('he'); if (h.id === 'he' && h.authored) { const rec = await run([...tap('KeyF', 100, .1), { mouse: true, type: 'pointerdown', at: 1500, button: 0 }, { mouse: true, type: 'pointerup', at: 2300, button: 0 }], 2000); res.DB4 = rec;
    const i = rec.findIndex(r => r.c === 'prime'), j = i >= 0 ? rec.slice(i).findIndex(r => r.w > .99) : -1;
    check('DB4 HE: the pin pulled during its inspect — prime at full weight on its first frame (0 s cut), weapons.js\'s inspect over', i > 0 && j === 0 && !rec[i].i && String(rec[i - 1].c).startsWith('inspect'), i > 0 ? `before ${rec[i - 1].c} · w ${rec[i].w.toFixed(3)}` : 'no prime'); }
  else check('DB4 HE in hand (practice gave no HE: skipped)', true, JSON.stringify(h));
  await p.evaluate(() => { try { __R.P.cancelUtility?.(); __R.P.reset?.(); } catch {} }); await wait(1500); }
// frame sheets: one inspect each, shot through; each frame's clip time logged
if (want('SHEETS')) { const items = [['deagle', null, .95, 'inspect2'], ['ak', null, .1, 'inspect'], ['knife', 'butterfly', .1, 'inspect'], ['he', null, .1, 'inspect']];
  const { execFileSync } = await import('node:child_process'); const idx = {};
  for (const [id, knife, rnd, clip] of items) { const h = await hold(id, knife); if (!h.authored || h.id !== id) { check(`sheet ${id}: its CS2 set in hand`, false, JSON.stringify(h)); continue; } await idle();
    await p.evaluate(rnd => { const old = Math.random; Math.random = () => rnd; try { __R.key('KeyF', 'keydown'); __R.key('KeyF', 'keyup'); } finally { Math.random = old; } }, rnd);
    const shots = []; const t0 = Date.now(); let k = 0;
    while (Date.now() - t0 < 12000 && k < 24) { const s = await p.evaluate(() => { const f = __R.fp(); return { c: f?.clipNow, t: f ? f.clipTime : 0 }; }); if (!String(s.c).startsWith('inspect') && k > 0) break;
      const f = path.join(out, `sheet-${id}-${String(k).padStart(2, '0')}.png`); await p.screenshot({ path: f, clip: { x: 320, y: 120, width: 960, height: 600 } }); shots.push({ f: path.basename(f), clip: s.c, t: +s.t.toFixed(3) }); k++; await wait(250); }
    idx[id] = shots; const name = (knife || id);
    try { execFileSync('/opt/homebrew/bin/ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '1', '-i', path.join(out, `sheet-${id}-%02d.png`), '-vf', 'scale=320:-1,tile=6x4:padding=4', '-frames:v', '1', path.join(out, `sheet-${name}.png`)]); } catch (e) { console.log('ffmpeg', e.message.slice(0, 200)); }
    const ts = shots.map(s => s.t); check(`sheet ${name}: ${shots.length} frames of ${clip} shot through (clip times ${ts[0]}…${ts[ts.length - 1]} s)`, shots.length >= 6 && shots.every(s => s.clip === clip || s.clip?.startsWith('inspect')), shots.map(s => s.clip + '@' + s.t).join(' ')); await idle(); }
  writeFileSync(path.join(out, 'sheets.json'), JSON.stringify(idx, null, 1)); }
writeFileSync(path.join(out, 'logs.json'), JSON.stringify(res)); writeFileSync(path.join(out, 'server.log'), slog.join(''));
check('no page errors', !errs.length, errs.slice(0, 5).join(' | '));
console.log(`${failed ? 'FAIL' : 'PASS'}: gd-fp-inspect-dynamic (browser) · ${n - failed}/${n}`);
await b.close(); for (const s of servers) try { s.kill(); } catch {}
process.exit(failed ? 1 : 0);
