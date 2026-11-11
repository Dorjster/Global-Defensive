// b6 INSPECT: every draw and inspect exactly as CS2, in the real client (gd-plans/b5/inspect/fix-spec.md §5.2, B1–B12) —
// the user's report: "inspect with R and F looks broken: the Deagle's spinning inspect, pressed R and F repeatedly, should
// not finish the spinning, as in CS2; draws are multiple (the Butterfly)". Headless Chrome, a Practice match on Mirage,
// the user's installed CS2 sets (read only: a symlink mirror of the app's assets; overlay= a folder whose manifest.json
// and fp/*.glb replace the app's — the b6 re-export of the AK, Bizon, Butterfly and CZ75 before it is installed), real
// keydown / keyup on window (lab.js), Math.random pinned per press where a roll must be forced. Per frame: the clip,
// its time, the inspect state and the 'weapon' / 'weapon_offset' bones' pose against the camera.
//   node tests/browser/gd-fp-inspect-cs2.mjs <repo-root> <out-dir> [overlay=<assets folder>] [only=B1,B2,…] [map=mirage]
// Skips when the app folder has no CS2 sets. Never writes into the app folder (the room's data goes to a temp folder).
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, symlinkSync, existsSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root = '.', out = path.join(os.tmpdir(), 'gd-fp-inspect-cs2'), ...rest] = process.argv.slice(2); mkdirSync(out, { recursive: true });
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
const servers = []; process.on('exit', () => { for (const s of servers) try { s.kill(); } catch {} });
function serve() { const s = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'GDINS6', HOST_KEY: 'k', GD_DATA_DIR: mkdtempSync(path.join(os.tmpdir(), 'gd-insp-data-')), GD_ASSETS_DIR: MA, GD_MAPS_DIR: path.join(APP, 'maps') }, stdio: ['ignore', 'pipe', 'pipe'] }); servers.push(s);
  return new Promise(r => s.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) r('http://127.0.0.1:' + m[1]); })); }
let n = 0, failed = 0; const check = (name, c, d = '') => { n++; if (!c) failed++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 500) : '')); };
const base = await serve();
const b = await chromium.launch({ headless: true, executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--use-angle=metal', '--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 }); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
await p.addInitScript(() => { localStorage.setItem('infra-name', 'Viewer'); localStorage.setItem('infra-face-name', 'Viewer'); localStorage.setItem('infra-face', 'smile'); localStorage.setItem('infra-player-preferences', JSON.stringify({ graphics: 'Low' })); });
await p.goto(base + '/'); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 60000 }); await p.waitForTimeout(1000);
await p.evaluate(() => document.querySelector('[data-start=arena]').click()); await p.waitForTimeout(400);
await p.selectOption('#ss-ar-kind', 'practice'); await p.waitForTimeout(200); await p.selectOption('#ss-ar-map', opt.map || 'mirage').catch(() => p.selectOption('#ss-ar-map', 'dust2')); await p.selectOption('#ss-ar-bots', '0').catch(() => {}); await p.evaluate(() => document.getElementById('ss-ar-solo').click());
await p.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), null, { timeout: 300000 }); await p.waitForTimeout(2500);
if (await p.evaluate(() => { const e = document.getElementById('start-screen'); return !!e && !e.hidden; })) await p.keyboard.press('Escape');
await p.evaluate(async () => { const F = await import('/fp-view.js'); await F.fpSetsReady?.(); const st = document.createElement('style'); st.textContent = '#ar-buy,#ar-top,#ar-alive,#ar-money,#ar-feed,#gd-wp,#gd-radar,[id^="gd-"]:not(canvas){visibility:hidden!important}'; document.head.appendChild(st); __infra.lab.campaignUI?.close?.(); __infra.lab.arenaUI?.buy?.(false); });
// the recorder (read only) and the key driver
await p.evaluate(async () => {
  const F = await import('/fp-view.js'), T = await import('/three.module.js'), W = await import('/weapons.js'), P = __infra.lab.pistol, cam = __infra.camera, bones = new WeakMap();
  const fp = () => P.current ? F.fpFor(P.current.id, P.viewInfo.set) : null;
  const bone = (f, nm) => { if (!f?.root) return null; let m = bones.get(f); if (!m) bones.set(f, m = {}); if (!(nm in m)) { m[nm] = null; f.root.traverse(o => { if (!m[nm] && o.isBone && o.name === nm) m[nm] = o; }); } return m[nm]; };
  const M = new T.Matrix4(), Q = new T.Quaternion(), V = new T.Vector3(), S = new T.Vector3();
  const qOf = (f, nm) => { const b = bone(f, nm); if (!b) return null; M.copy(cam.matrixWorld).invert().multiply(b.matrixWorld); M.decompose(V, Q, S); Q.normalize(); return [Q.x, Q.y, Q.z, Q.w]; };
  const R = window.__R = { F, P, W, fp, rec: [], on: false, t0: 0, busy: 0,
    sample() { const f = fp(); cam.updateMatrixWorld(true); f?.root?.updateMatrixWorld(true); R.rec.push({ t: performance.now() - R.t0, id: P.current?.id || null, c: f?.clipNow || null, ct: f ? f.clipTime : 0, i: P.inspecting, ic: f?.inspectClip, L: f?.inspectLoops || 0, q: qOf(f, 'weapon'), qo: qOf(f, 'weapon_offset'), live: f?.liveActions ? [...f.liveActions].map(a => [a.getClip().name, a.time]) : [] }); },
    start() { R.rec = []; R.t0 = performance.now(); R.on = true; const loop = () => { if (!R.on) return; if (R.busy) { const e = performance.now() + R.busy; while (performance.now() < e); } R.sample(); requestAnimationFrame(loop); }; requestAnimationFrame(loop); },
    stop() { R.on = false; return R.rec; }, now() { return performance.now() - R.t0; },
    key(code, type, rnd, repeat = false) { const key = code === 'KeyF' ? 'f' : code === 'KeyR' ? 'r' : code.startsWith('Digit') ? code.slice(5) : code.replace(/^Key/, '').toLowerCase(); const old = Math.random; if (rnd != null) Math.random = () => rnd; try { window.dispatchEvent(new KeyboardEvent(type, { key, code, repeat, bubbles: true })); } finally { Math.random = old; } },
    run(steps, dur) { R.start(); for (const s of steps) setTimeout(() => R.key(s.code, s.type, s.rnd, s.repeat), s.at); return new Promise(r => setTimeout(() => r(R.stop()), dur)); } };
});
const act = a => p.evaluate(a => __infra.lab.lan.act({ type: 'arena', action: a }).then(r => JSON.stringify(r), e => 'ERR ' + e.message), a);
const wait = ms => p.waitForTimeout(ms);
const D = (code, at, rnd, repeat) => ({ code, type: 'keydown', at, rnd, repeat }), U = (code, at) => ({ code, type: 'keyup', at }), tap = (code, at, rnd, len = 60) => [D(code, at, rnd), U(code, at + len)];
const spam = (code, from, to, hz, rnd) => { const s = []; for (let t = from; t <= to; t += 1000 / hz) s.push(...tap(code, Math.round(t), rnd)); return s; };
await p.evaluate(() => { const g = __infra.lab.world.operations.game; window.__force = { c4: false }; setInterval(() => { if (__force.c4 && g.combat?.d) { g.combat.d.bomb = g.combat.d.bomb || {}; g.combat.d.bomb.carrier = 'viewer'; } }, 50); });
async function hold(id, knife = null) {
  if (knife) await act({ type: 'knife', knife }); if (id === 'c4') await p.evaluate(() => { __force.c4 = true; }); await wait(300);
  return p.evaluate(async id => { const P = __R.P; for (let i = 0; i < 20; i++) { P.equip(id); await new Promise(r => setTimeout(r, 150)); if (P.current?.id === id && P.viewInfo.authored) break; } await new Promise(r => setTimeout(r, 2200)); const f = __R.fp(); return { id: P.current?.id, set: P.viewInfo.set, authored: P.viewInfo.authored, clip: f?.clipNow }; }, id);
}
const idle = () => p.waitForFunction(() => { const f = __R.fp(); return !f || !String(f.clipNow).startsWith('inspect'); }, null, { timeout: 30000, polling: 100 }).catch(() => {});
const run = async (steps, dur) => { await idle(); return p.evaluate(({ steps, dur }) => __R.run(steps, dur), { steps, dur }); };
const ang = (a, c) => a && c ? 2 * Math.acos(Math.min(1, Math.abs(a[0] * c[0] + a[1] * c[1] + a[2] * c[2] + a[3] * c[3]) / (Math.hypot(a[0], a[1], a[2], a[3]) * Math.hypot(c[0], c[1], c[2], c[3]) || 1))) * 180 / Math.PI : 0;   // (normalised: the bone-to-camera matrices carry scale, so a raw dot read identical poses ~21° apart)
const spinWindows = (rec, from, to) => { const w = []; for (let s = from; s + 500 <= to; s += 500) { let d = 0; for (let i = 1; i < rec.length; i++) if (rec[i].t >= s && rec[i].t < s + 500) d += ang(rec[i].qo, rec[i - 1].qo); w.push(Math.round(d)); } return w; };
const shot = (f) => p.screenshot({ path: path.join(out, f) });
const res = {};
// ── the Deagle ──
await act({ type: 'buy', secondary: 'deagle' }); await act({ type: 'buy', primary: 'ak' }); const hd = await hold('deagle');
check('the Deagle in hand with its CS2 set', hd.authored && hd.id === 'deagle', JSON.stringify(hd));
if (want('B1')) { const pr = run([...tap('KeyF', 100, .95), ...spam('KeyF', 1000, 10000, 4)], 10600); for (const at of [3000, 6000, 9000]) { await wait(at - (at === 3000 ? 0 : 3000)); await shot(`B1-deagle-spin-${at / 1000}s.png`); } const rec = await pr; res.B1 = rec;
  const ins = rec.filter(r => r.t > 150 && r.t < 10500), off = ins.filter(r => r.c !== 'inspect2').length, sw = spinWindows(rec, 2000, 10000);
  check('B1 Deagle lookat02, F tapped at 4 Hz for 10 s: inspect2 in every frame; from its spin\'s full speed (2 s) weapon_offset turns > 150° in every 0.5 s (spinning the whole time)', off === 0 && sw.every(x => x > 150), `off ${off} · ${sw.join(',')}`); await wait(9000); }
if (want('B2')) { const rec = await run([...tap('KeyF', 100, .95), ...spam('KeyR', 1125, 10000, 4), ...spam('KeyF', 1250, 10000, 4)], 10600); res.B2 = rec;
  const off = rec.filter(r => r.t > 150 && r.t < 10500 && r.c !== 'inspect2').length, sw = spinWindows(rec, 2000, 10000);
  check('B2 Deagle, R and F alternating at 4 Hz, full magazine: the same — the spin never stops, no reload', off === 0 && !rec.some(r => r.c === 'reload') && sw.every(x => x > 150), `off ${off} · ${sw.join(',')}`); await wait(9000); }
if (want('B4')) { const rec = await run([D('KeyF', 100, .95), U('KeyF', 12100)], 21500); res.B4 = rec; const L = Math.max(...rec.filter(r => r.t < 12100).map(r => r.L)), maxT = Math.max(...rec.filter(r => r.t > 12100).flatMap(r => r.live.filter(x => x[0] === 'inspect2').map(x => x[1])));
  check('B4 Deagle F held 12 s on lookat02: ≥ 10 loops; let go: the outro to ≥ 8.39 s, then idle', L >= 10 && maxT >= 8.39 && rec[rec.length - 1].c === 'idle', `${L} ${maxT}`); }
if (want('B11')) { const steps = [...tap('KeyF', 100, .1), ...spam('KeyF', 1000, 7000, 4), ...tap('KeyR', 9000), ...tap('KeyF', 9600, .95), ...tap('KeyR', 10400)], rec = await run(steps, 11500); res.B11 = rec;
  // a pop: at a transition (a press, a clip change: a blend's start, the exit) a frame turning the weapon bone well beyond
  // its neighbours. Per 60 Hz frame (headless frames are uneven); away from transitions the clip's own 30 fps keys may
  // jerk by several degrees (CS2's data — lookat01's flip at 1.58 s), so only transition frames are judged.
  const d = rec.map((r, i) => i && rec[i].t - rec[i - 1].t < 40 ? ang(r.q, rec[i - 1].q) * (1000 / 60) / Math.max(4, rec[i].t - rec[i - 1].t) : 0), presses = steps.filter(x => x.type === 'keydown').map(x => x.at);
  let worst = 0, at = '', lj = 0, judged = 0;
  for (let i = 2; i < rec.length - 2; i++) { const x = d[i] - Math.max(d[i - 1], d[i + 1], d[i - 2], d[i + 2]); if (rec[i].L !== rec[i - 1].L) { lj = Math.max(lj, x); continue; }
    const trans = rec[i].c !== rec[i - 1].c || rec[i - 1].c !== rec[i - 2].c || presses.some(t => rec[i].t >= t && rec[i].t < t + 60); if (!trans) continue; judged++; if (x > worst) { worst = x; at = `${Math.round(rec[i].t)} ms ${rec[i].c} ${rec[i].ct.toFixed(2)} s`; } }
  check('B11 Deagle lookat01 under F at 4 Hz, its exit and R presses after: no pop at any transition — no frame turns the weapon bone more than 6° beyond its neighbours (the old restarts popped up to 16°); its loop jumps (0 s as CS2) ≤ 8°', judged > 20 && worst <= 6 && lj <= 8, `${worst.toFixed(2)}° at ${at} · ${judged} transition frames · loop jumps ${lj.toFixed(2)}°`); await wait(1000); }
if (want('B11')) { await p.evaluate(() => __R.F.setInspectRepressForTest('restart')); const steps = [...tap('KeyF', 100, .1), ...spam('KeyF', 1500, 4500, 8, .1)], rec = await run(steps, 6000); await p.evaluate(() => __R.F.setInspectRepressForTest('loop'));
  const d = rec.map((r, i) => i && rec[i].t - rec[i - 1].t < 40 ? ang(r.q, rec[i - 1].q) * (1000 / 60) / Math.max(4, rec[i].t - rec[i - 1].t) : 0), presses = steps.filter(x => x.type === 'keydown').map(x => x.at); let worst = 0, judged = 0, at = '';
  for (let i = 2; i < rec.length - 2; i++) if (presses.some(t => rec[i].t >= t && rec[i].t < t + 60)) { judged++; const x = d[i] - Math.max(d[i - 1], d[i + 1], d[i - 2], d[i + 2]); if (x > worst) { worst = x; at = `${Math.round(rec[i].t)} ms ${rec[i].c} ${rec[i].ct.toFixed(2)} s`; } }
  check('B11 INSPECT_REPRESS \'restart\' (the other reading), F at 8 Hz: every restart blends — no pop over 6° (the old reset() of a fading action: 16°)', judged > 20 && worst <= 6, `${worst.toFixed(2)}° ${at} · ${judged} frames`); await wait(5500); }
if (want('B10')) { await p.evaluate(() => { __R.busy = 85; }); const rec = await run(tap('KeyF', 100, .95), 11500); await p.evaluate(() => { __R.busy = 0; }); res.B10 = rec;
  const fps = rec.length / (rec[rec.length - 1].t / 1000), maxT = Math.max(...rec.flatMap(r => r.live.filter(x => x[0] === 'inspect2').map(x => x[1]))), inFrames = rec.filter(r => r.c === 'inspect2'), wall = inFrames.length ? (inFrames[inFrames.length - 1].t - inFrames[0].t) / 1000 : 0;
  check(`B10 ~11 fps (busy frames: ${fps.toFixed(1)} fps): lookat02 plays to ≥ 8.39 s of clip time — never cut — in about its real 8.5 s (the view model's own dt)`, maxT >= 8.39 && Math.abs(wall - 8.4) < .8, `clip ${maxT.toFixed(2)} wall ${wall.toFixed(2)} s`); await wait(1500); }
if (want('B3')) { await p.evaluate(async () => { const P = __R.P; P.button(0, true); await new Promise(r => setTimeout(r, 40)); P.button(0, false); }); await wait(1500);
  const rec = await run([...tap('KeyF', 100, .95), ...spam('KeyR', 1125, 4000, 4), ...spam('KeyF', 1250, 4000, 4)], 4500); res.B3 = rec;
  const firstR = rec.findIndex(r => r.c === 'reload'), after = firstR >= 0 ? rec.slice(firstR).filter(r => r.t < 3300 && String(r.c).startsWith('inspect')).length : -1;
  check('B3 Deagle 6/7, R and F at 4 Hz: the first R cuts to the reload; no inspect while it runs', firstR >= 0 && rec[firstR].t < 1300 && after === 0, `reload at ${firstR >= 0 ? Math.round(rec[firstR].t) : '-'} · inspect frames during it ${after}`); await wait(2500); }
// B7: AK → Deagle, F at 30 / 200 / 520 / 800 ms into the draw
if (want('B7')) { const got = []; for (const at of [30, 200, 520, 800]) { await p.evaluate(() => __R.P.equip('ak')); await wait(1500);
    const rec = await run([{ code: 'Digit2', type: 'keydown', at: 0 }, { code: 'Digit2', type: 'keyup', at: 40 }, ...tap('KeyF', at, .1)], 2500); const i = rec.findIndex(r => String(r.c).startsWith('inspect'));
    got.push({ at, clip: i >= 0 ? rec[i].c : null, start: i >= 0 ? Math.round(rec[i].t) : null, drawT: i > 0 ? +rec[i - 1].ct.toFixed(2) : null }); }
  check('B7 AK → Deagle, F at 30 / 200 / 520 / 800 ms: an inspect each time; the 200 ms press waits for the draw\'s block to end (0.5 s)', got.every(g => g.clip) && got[1].start >= 480, JSON.stringify(got)); }
// ── the AK: B8 (the Transition Fix version, after the re-export) ──
if (want('B8')) { await hold('ak'); const got = [];
  for (const at of [50, 300, 800]) { await p.evaluate(() => __R.P.equip('deagle')); await wait(1500); const rec = await run([{ code: 'Digit1', type: 'keydown', at: 0 }, { code: 'Digit1', type: 'keyup', at: 40 }, ...tap('KeyF', at, .1)], 2500); got.push(rec.find(r => String(r.c).startsWith('inspect'))?.c || null); }
  const fix = await p.evaluate(() => __R.fp()?.hasClip('inspectfix'));
  if (fix) check('B8 Deagle → AK, F at 50 / 300 / 800 ms: inspectdraw / inspectfix / inspect', JSON.stringify(got) === '["inspectdraw","inspectfix","inspect"]', JSON.stringify(got));
  else check('B8 (the installed AK predates the re-export: no inspectfix) — F at 50 / 800 ms: inspectdraw / inspect', got[0] === 'inspectdraw' && got[2] === 'inspect', JSON.stringify(got)); }
// ── knives: B5, B6, B9 ──
if (want('B5') || want('B6') || want('B9')) { await hold('knife', 'butterfly');
  if (want('B5')) { const rec = await run([...tap('KeyF', 100, .1), ...spam('KeyF', 1000, 8000, 4)], 8200); let restarts = 0; for (let i = 1; i < rec.length; i++) if (rec[i].c === rec[i - 1].c && String(rec[i].c).startsWith('inspect') && rec[i].ct + .05 < rec[i - 1].ct && rec[i].L === rec[i - 1].L) restarts++;
    const clips = new Set(rec.filter(r => r.t > 400).map(r => r.c)), L = Math.max(...rec.map(r => r.L));
    check('B5 Butterfly F at 4 Hz for 8 s: one clip, never restarted at 0, round its loop', clips.size === 1 && clips.has('inspect') && restarts === 0 && L >= 2, `${[...clips]} restarts ${restarts} loops ${L}`); await wait(4500); }
  if (want('B6')) { await p.evaluate(() => __R.P.equip('deagle')); await wait(1200); const rec = await run([{ code: 'Digit3', type: 'keydown', at: 0 }, { code: 'Digit3', type: 'keyup', at: 40 }, ...tap('KeyF', 60, .1)], 1500);
    const i = rec.findIndex(r => String(r.c).startsWith('inspect')), dr = i > 0 ? rec[i - 1].ct : -1;
    check('B6 Butterfly deploy, F at 60 ms: the draw until its 0.24 s deploy block ends, then the inspect', i > 0 && dr >= .2 && String(rec[i - 1].c).startsWith('draw'), `draw at ${dr}`); await wait(4500); }
  if (want('B9')) { const count = await p.evaluate(async () => { const P = __R.P, c = {}; let full = 0; for (let i = 0; i < 30; i++) { P.equip('deagle'); await new Promise(r => setTimeout(r, 250)); P.equip('knife'); const f = __R.fp(), d = f.clipNow; c[d] = (c[d] || 0) + 1; let m = 0, dur = 1; const t0 = performance.now();
        while (performance.now() - t0 < 1800) { await new Promise(r => requestAnimationFrame(r)); for (const a of f.liveActions) if (a.getClip().name === d) { m = Math.max(m, a.time); dur = a.getClip().duration; } if (f.clipNow !== d) break; } if (m >= dur - .02) full++; } return { c, full }; });
    const a = count.c.draw || 0, z = count.c.draw2 || 0; check('B9 30 Butterfly deploys: both draws (even odds: each 8–22 of 30), every draw played to its end', a >= 8 && z >= 8 && a + z === 30 && count.full === 30, JSON.stringify(count)); } }
// ── B12: the C4 ──
if (want('B12')) { const h = await hold('c4'); if (h.id === 'c4' && h.authored) { const seen = []; for (const r of [.1, .6, .9]) { await run(tap('KeyF', 50, r), 300); seen.push(await p.evaluate(() => __R.fp().inspectClip)); await p.evaluate(() => __R.P.equip('c4')); await wait(1600); }
    const rec = await run([...tap('KeyF', 100, .9), ...spam('KeyF', 600, 5000, 4)], 5200);
    check('B12 C4: F rolls lookat01 / 02 / 03 (2 : 1 : 1), taps keep its clip going round its loop', JSON.stringify(seen) === '["inspect","inspect2","inspect3"]' && Math.max(...rec.map(r => r.L)) >= 2 && rec.filter(r => r.t > 300).every(r => r.c === 'inspect3'), JSON.stringify(seen)); }
  else { const r = await p.evaluate(async () => { const F = __R.F, f = F.fpFor('c4', 'c4'); if (!f?.authored) return null; const seen = [], step = s => { for (let t = 0; t < s; t += 1 / 60) f.update(1 / 60); }, old = Math.random;   // (practice cannot hand you the bomb: its CS2 set driven directly — the same object the view holds)
      for (const r of [.1, .6, .9]) { f.hold('c4', { draw: false }); f.update(0); Math.random = () => r; f.inspect('F'); Math.random = old; seen.push(f.inspectClip); }
      f.hold('c4', { draw: false }); f.update(0); Math.random = () => .9; f.inspect('F'); Math.random = old; let other = 0; for (let k = 0; k < 20; k++) { step(.25); f.inspect('F'); if (f.clipNow !== 'inspect3') other++; }
      const L = f.inspectLoops; f.inspectHold(true); step(3); const LH = f.inspectLoops; f.inspectHold(false); step(6); return { seen, other, L, LH, end: f.clipNow }; });
    check('B12 C4 (its CS2 set driven directly — practice cannot hand you the bomb): lookat01 / 02 / 03 by the roll (2 : 1 : 1), taps and a held F keep its clip round its loop, then idle', r && JSON.stringify(r.seen) === '["inspect","inspect2","inspect3"]' && r.other === 0 && r.L >= 2 && r.LH > r.L && r.end === 'idle', JSON.stringify(r)); } await p.evaluate(() => { __force.c4 = false; }); }
writeFileSync(path.join(out, 'logs.json'), JSON.stringify(Object.fromEntries(Object.entries(res).map(([k, v]) => [k, v.map(r => ({ ...r, q: undefined, qo: undefined, live: undefined }))]))));
check('no page errors', !errs.length, errs.slice(0, 5).join(' | '));
console.log(`${failed ? 'FAIL' : 'PASS'}: gd-fp-inspect-cs2 (browser) · ${n - failed}/${n}`);
await b.close(); for (const s of servers) try { s.kill(); } catch {}
process.exit(failed ? 1 : 0);
