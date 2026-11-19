// b6 INSPECT: every draw and inspect exactly as CS2, in the real client (gd-plans/b5/inspect/fix-spec.md §5.2, B1–B12) —
// the user's report: "inspect with R and F looks broken: the Deagle's spinning inspect, pressed R and F repeatedly, should
// not finish the spinning, as in CS2; draws are multiple (the Butterfly)". Headless Chrome, a Practice match on Mirage,
// the user's installed CS2 sets (read only: a symlink mirror of the app's assets; overlay= a folder whose manifest.json
// and fp/*.glb replace the app's — the b6 re-export of the AK, Bizon, Butterfly and CZ75 before it is installed), real
// keydown / keyup on window (lab.js), Math.random pinned per press where a roll must be forced. Per frame: the clip,
// its time, the inspect state and the 'weapon' / 'weapon_offset' bones' pose against the camera.
// (1.9.3 INSPECT) Re-press is CS2's ForceRestart: B1 / B2 / B5 / B12 now check that every tap goes back to the start with a
// new roll (B1 alternates the rolls: lookat01 and the spin both show); S films each class's inspect as a frame sheet
// (S-<id>.png: the Deagle's lookat01 and spin, the AK, AWP, MP9, Nova, Zeus, HE, Karambit, Butterfly) and T the audit's
// tap trace (8 taps 0.4 s apart, frames after each). The browser is muted; freeze time 0 (GD_FREEZE_TIME).
//   node tests/browser/gd-fp-inspect-cs2.mjs <repo-root> <out-dir> [overlay=<assets folder>] [only=B1,B2,…,S,T] [map=mirage]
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
function serve() { const s = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'GDINS6', HOST_KEY: 'k', GD_DATA_DIR: mkdtempSync(path.join(os.tmpdir(), 'gd-insp-data-')), GD_ASSETS_DIR: MA, GD_MAPS_DIR: path.join(APP, 'maps'), GD_FREEZE_TIME: '0' }, stdio: ['ignore', 'pipe', 'pipe'] }); servers.push(s);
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
    sample() { const f = fp(); cam.updateMatrixWorld(true); f?.root?.updateMatrixWorld(true); R.rec.push({ t: performance.now() - R.t0, id: P.current?.id || null, c: f?.clipNow || null, ct: f ? f.clipTime : 0, i: P.inspecting, ic: f?.inspectClip, L: f?.inspectLoops || 0, q: qOf(f, 'weapon'), qo: qOf(f, 'weapon_offset'), live: f?.liveActions ? [...f.liveActions].map(a => [a.getClip().name, a.time, a.getEffectiveWeight(), a.enabled, a.isRunning()]) : [] }); },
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
  // (1.9.3: a knife waits for ITS set — the audit's Karambit pick stayed on the Deagle: equip ran before the pick reached
  // the loadout and before the Karambit's set was in, so the frames showed the Deagle)
  return p.evaluate(async ({ id, knife }) => { const P = __R.P, F = __R.F, nap = ms => new Promise(r => setTimeout(r, ms)), ok = () => P.current?.id === id && P.viewInfo.authored && (!knife || P.viewInfo.set === knife);
    if (knife) { F.wantFP?.(knife); for (let i = 0; i < 120 && !F.hasFP?.(knife); i++) await nap(250); }   // (its set loaded first: the view swaps to it by itself, onFPReady)
    for (let i = 0; i < 60 && !ok(); i++) { if (P.current?.id !== id) { if (id === 'knife') { __R.key('Digit3', 'keydown'); __R.key('Digit3', 'keyup'); } else P.equip(id); } await nap(250); }   /* (a knife by its slot key, as a player does: lab.js keeps its own pick of the slot) */ await nap(2200); const f = __R.fp(); return { id: P.current?.id, set: P.viewInfo.set, authored: P.viewInfo.authored, clip: f?.clipNow }; }, { id, knife });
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
const alt = (code, from, to, hz) => { const s = []; let k = 0; for (let t = from; t <= to; t += 1000 / hz) s.push(...tap(code, Math.round(t), k++ % 2 ? .95 : .1)); return s; };   // (the rolls alternate: lookat01, the spin, …)
const restartsIn = rec => { let n = 0; for (let i = 1; i < rec.length; i++) if (String(rec[i].c).startsWith('inspect') && rec[i].ct + .05 < rec[i - 1].ct && rec[i].L === rec[i - 1].L) n++; return n; };
if (want('B1')) { const pr = run([...tap('KeyF', 100, .95), ...alt('KeyF', 1000, 10000, 4)], 10600); for (const at of [3000, 6000, 9000]) { await wait(at - (at === 3000 ? 0 : 3000)); await shot(`B1-deagle-taps-${at / 1000}s.png`); } const rec = await pr; res.B1 = rec;
  const ins = rec.filter(r => r.t > 1100 && r.t < 10200), off = ins.filter(r => !String(r.c).startsWith('inspect')).length, deep = ins.filter(r => r.ct > .45).length, clips = new Set(ins.map(r => r.c)), rs = restartsIn(rec);
  check('B1 (1.9.3) Deagle, F tapped at 4 Hz for 10 s, rolls alternating: an inspect in every frame, every tap a restart (≥ 30 seen) — clip time never past 0.45 s — lookat01 and the spin both played', off === 0 && deep === 0 && rs >= 30 && clips.has('inspect') && clips.has('inspect2'), `off ${off} deep ${deep} restarts ${rs} · ${[...clips]}`); await wait(9000); }
if (want('B2')) { const rec = await run([...tap('KeyF', 100, .95), ...spam('KeyR', 1125, 10000, 4, .95), ...spam('KeyF', 1250, 10000, 4, .95)], 10600); res.B2 = rec;
  const off = rec.filter(r => r.t > 150 && r.t < 10500 && !String(r.c).startsWith('inspect')).length, rs = restartsIn(rec);
  check('B2 (1.9.3) Deagle, R and F alternating at 4 Hz, full magazine: R is an inspect press too — every press a restart (≥ 60), never a reload, the inspect never leaves the screen', off === 0 && !rec.some(r => r.c === 'reload') && rs >= 60, `off ${off} restarts ${rs}`); await wait(9000); }
if (want('B4')) { const rec = await run([D('KeyF', 100, .95), U('KeyF', 12100)], 21500); res.B4 = rec; const L = Math.max(...rec.filter(r => r.t < 12100).map(r => r.L)), maxT = Math.max(...rec.filter(r => r.t > 12100).flatMap(r => r.live.filter(x => x[0] === 'inspect2').map(x => x[1])));
  check('B4 Deagle F held 12 s on lookat02: ≥ 10 loops; let go: the outro to ≥ 8.39 s, then idle', L >= 10 && maxT >= 8.39 && rec[rec.length - 1].c === 'idle', `${L} ${maxT}`); }
if (want('B11')) { const steps = [...tap('KeyF', 100, .1), ...spam('KeyF', 1000, 7000, 4), ...tap('KeyR', 9000), ...tap('KeyF', 9600, .95), ...tap('KeyR', 10400)], rec = await run(steps, 11500); res.B11 = rec;
  // a pop: at a transition (a press, a clip change: a blend's start, the exit) a frame turning the weapon bone well beyond
  // its neighbours. Per 60 Hz frame (headless frames are uneven); away from transitions the clip's own 30 fps keys may
  // jerk by several degrees (CS2's data — lookat01's flip at 1.58 s), so only transition frames are judged.
  const d = rec.map((r, i) => i && rec[i].t - rec[i - 1].t < 40 ? ang(r.q, rec[i - 1].q) * (1000 / 60) / Math.max(4, rec[i].t - rec[i - 1].t) : 0), presses = steps.filter(x => x.type === 'keydown').map(x => x.at);
  // (1.9.3) A pop is a jump AT the transition: its first two frames turning the weapon well beyond the two frames before it.
  // With restarts the old pose keeps playing under the 0.3 s crossfade, so later frames of a blend carry the old clip's
  // own fast moves (lookat01's flip at 1.58 s, the spin's intro) — those are CS2's motion, not pops, and are not judged.
  // (1.9.3) Judged by the mixer itself, not by the bone's turn: with restarts the old pose keeps playing under the
  // crossfade, and CS2's own clips flick fast (the spin turns 28° in one frame at 0.82 s — no restart needed), so a
  // per-frame turn cannot tell a pop from the clip. A pop is the pose leaving the screen at once: so at the first frame of
  // every transition the action that was on screen must still be there, its time running on (not reset), with ≥ 80 % of
  // its weight, and whatever just started must weigh ≤ 0.15.
  const popAt = (rec, d, starts) => { const bad = []; let judged = 0, worst = 0;
    for (const i of starts) { if (i < 1) continue; const A = rec[i - 1].live || [], B = rec[i].live || []; if (!A.length || !B.length) continue; judged++;
      const old = A.reduce((m, x) => x[2] > m[2] ? x : m), on = (x, y) => x[0] === y[0] && x[1] - y[1] >= -1e-6 && x[1] - y[1] < .07, same = B.find(x => on(x, old)), fresh = B.filter(x => !A.some(y => on(x, y))).reduce((s, x) => s + x[2], 0);
      worst = Math.max(worst, fresh); if (!same || same[2] < old[2] * .8 || fresh > .15) bad.push(`${Math.round(rec[i].t)} ms ${old[0]}@${(+old[1]).toFixed(2)}:${(+old[2]).toFixed(2)} → ${same ? `${(+same[1]).toFixed(2)}:${(+same[2]).toFixed(2)}` : 'gone'} new ${fresh.toFixed(2)}`); }
    return { worst: bad.length ? 99 : worst, at: bad.slice(0, 3).join(' | '), judged }; };
  const starts = [...new Set([...presses.map(t => rec.findIndex(r => r.t >= t)), ...rec.map((r, i) => i && r.c !== rec[i - 1].c && r.L === rec[i - 1].L ? i : -1)])].filter(i => i > 0);
  let lj = 0; for (let i = 2; i < rec.length - 2; i++) if (rec[i].L !== rec[i - 1].L) lj = Math.max(lj, d[i] - Math.max(d[i - 1], d[i + 1], d[i - 2], d[i + 2]));
  const pw = popAt(rec, d, starts);
  check('B11 Deagle lookat01 under F at 4 Hz (restarts), its exit and R presses after: no pop at any transition — the pose on screen stays on screen (its action running on with ≥ 80 % weight, the new one ≤ 0.15) at every transition\'s first frame (the old reset() pops: 16°); loop jumps (0 s as CS2) ≤ 8°', pw.judged > 20 && pw.worst <= .15 && lj <= 8, `new weight ≤ ${pw.worst.toFixed(2)} ${pw.at} · ${pw.judged} transitions · loop jumps ${lj.toFixed(2)}°`); await wait(1000); }
if (want('B11')) { const steps = [...tap('KeyF', 100, .1), ...spam('KeyF', 1500, 4500, 8, .1)], rec = await run(steps, 6000);
  const d = rec.map((r, i) => i && rec[i].t - rec[i - 1].t < 40 ? ang(r.q, rec[i - 1].q) * (1000 / 60) / Math.max(4, rec[i].t - rec[i - 1].t) : 0), presses = steps.filter(x => x.type === 'keydown').map(x => x.at);
  let worst = 0, judged = 0, at = ''; for (const t of presses) { const i = rec.findIndex(r => r.t >= t); if (i < 4 || i + 2 >= rec.length) continue; let before = -1, k = 0; for (let j = i - 1; j > 0 && k < 3; j--) if (d[j] > 0) { before = Math.max(before, d[j]); k++; } if (before < 0) continue; judged++; const x = Math.max(d[i], d[i + 1]) - before; if (x > worst) { worst = x; at = `${Math.round(rec[i].t)} ms ${rec[i].c} ${rec[i].ct.toFixed(2)} s`; } }
  check('B11 INSPECT_REPRESS \'restart\' (1.9.3\'s default), F at 8 Hz: every restart blends — its first frames no more than 6° beyond the frames before it (the old reset() of a fading action: 16°)', judged > 20 && worst <= 6, `${worst.toFixed(2)}° ${at} · ${judged} presses`); await wait(5500); }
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
  if (want('B5')) { const rec = await run([...tap('KeyF', 100, .1), ...spam('KeyF', 1000, 8000, 4, .1)], 8200); const restarts = restartsIn(rec), deep = rec.filter(r => r.t > 1100 && r.t < 8100 && r.ct > .55).length;
    check('B5 (1.9.3) Butterfly lookat01, F at 4 Hz for 8 s: taps restart it (its 0.2 s Restart over by the next tap; none lands in its 0.3–0.667 s block) — ≥ 20 restarts, never past 0.55 s', restarts >= 20 && deep === 0, `restarts ${restarts} deep ${deep}`); await wait(4500); }
  if (want('B6')) { await p.evaluate(() => __R.P.equip('deagle')); await wait(1200); const rec = await run([{ code: 'Digit3', type: 'keydown', at: 0 }, { code: 'Digit3', type: 'keyup', at: 40 }, ...tap('KeyF', 60, .1)], 1500);
    const i = rec.findIndex(r => String(r.c).startsWith('inspect')), dr = i > 0 ? rec[i - 1].ct : -1;
    check('B6 Butterfly deploy, F at 60 ms: the draw until its 0.24 s deploy block ends, then the inspect', i > 0 && dr >= .2 && String(rec[i - 1].c).startsWith('draw'), `draw at ${dr}`); await wait(4500); }
  if (want('B9')) { const count = await p.evaluate(async () => { const P = __R.P, c = {}; let full = 0; for (let i = 0; i < 30; i++) { P.equip('deagle'); await new Promise(r => setTimeout(r, 250)); P.equip('knife'); const f = __R.fp(), d = f.clipNow; c[d] = (c[d] || 0) + 1; let m = 0, dur = 1; const t0 = performance.now();
        while (performance.now() - t0 < 1800) { await new Promise(r => requestAnimationFrame(r)); for (const a of f.liveActions) if (a.getClip().name === d) { m = Math.max(m, a.time); dur = a.getClip().duration; } if (f.clipNow !== d) break; } if (m >= dur - .02) full++; } return { c, full }; });
    const a = count.c.draw || 0, z = count.c.draw2 || 0; check('B9 30 Butterfly deploys: both draws (even odds: each 8–22 of 30), every draw played to its end', a >= 8 && z >= 8 && a + z === 30 && count.full === 30, JSON.stringify(count)); } }
// ── B12: the C4 ──
if (want('B12')) { const h = await hold('c4'); if (h.id === 'c4' && h.authored) { const seen = []; for (const r of [.1, .6, .9]) { await run(tap('KeyF', 50, r), 300); seen.push(await p.evaluate(() => __R.fp().inspectClip)); await p.evaluate(() => __R.P.equip('c4')); await wait(1600); }
    const rec = await run([...tap('KeyF', 100, .9), ...spam('KeyF', 600, 5000, 4)], 5200);
    check('B12 C4: F rolls lookat01 / 02 / 03 (2 : 1 : 1); (1.9.3) taps restart it with new rolls', JSON.stringify(seen) === '["inspect","inspect2","inspect3"]' && restartsIn(rec) >= 10, JSON.stringify(seen)); }
  else { const r = await p.evaluate(async () => { const F = __R.F, f = F.fpFor('c4', 'c4'); if (!f?.authored) return null; const seen = [], step = s => { for (let t = 0; t < s; t += 1 / 60) f.update(1 / 60); }, old = Math.random;   // (practice cannot hand you the bomb: its CS2 set driven directly — the same object the view holds)
      for (const r of [.1, .6, .9]) { f.hold('c4', { draw: false }); f.update(0); Math.random = () => r; f.inspect('F'); Math.random = old; seen.push(f.inspectClip); }
      f.hold('c4', { draw: false }); f.update(0); Math.random = () => .9; f.inspect('F'); Math.random = old; const taps = []; for (let k = 0; k < 6; k++) { step(.25); Math.random = () => [.1, .6, .9][k % 3]; f.inspect('F'); Math.random = old; taps.push(f.clipNow); }
      f.hold('c4', { draw: false }); f.update(0); f.inspectHold(true); Math.random = () => .1; f.inspect('F'); Math.random = old; step(5); const LH = f.inspectLoops; f.inspectHold(false); step(6); return { seen, taps, LH, end: f.clipNow }; });
    check('B12 C4 (its CS2 set driven directly — practice cannot hand you the bomb): lookat01 / 02 / 03 by the roll (2 : 1 : 1); (1.9.3) each tap a new roll from the start; a held F loops, then idle', r && JSON.stringify(r.seen) === '["inspect","inspect2","inspect3"]' && JSON.stringify(r.taps) === '["inspect","inspect2","inspect3","inspect","inspect2","inspect3"]' && r.LH >= 1 && r.end === 'idle', JSON.stringify(r)); } await p.evaluate(() => { __force.c4 = false; }); }
// ── S (1.9.3): each class's inspect filmed — a frame sheet per item (the view model's corner, 0.3 / 1 / 2 / 3 / 4 / 5 s), and
// the inspect's own clip and length checked in the real client ──
const crop = { x: 400, y: 180, width: 880, height: 540 };
async function sheet(file, tiles) { const png = await p.evaluate(async tiles => { const W = 352, H = 216, cols = 3, rows = Math.ceil(tiles.length / cols), c = document.createElement('canvas'); c.width = cols * W; c.height = rows * (H + 20); const g = c.getContext('2d'); g.fillStyle = '#111'; g.fillRect(0, 0, c.width, c.height);
    for (let i = 0; i < tiles.length; i++) { const img = new Image(); img.src = 'data:image/png;base64,' + tiles[i].png; await img.decode(); const x = (i % cols) * W, y = Math.floor(i / cols) * (H + 20); g.drawImage(img, x, y + 20, W, H); g.fillStyle = '#eee'; g.font = '13px sans-serif'; g.fillText(tiles[i].label, x + 6, y + 14); }
    return c.toDataURL('image/png').split(',')[1]; }, tiles); writeFileSync(path.join(out, file), Buffer.from(png, 'base64')); }
async function film(tag, rnd, at = [.3, 1, 2, 3, 4, 5]) { await idle(); await p.evaluate(rnd => __R.key('KeyF', 'keydown', rnd), rnd); await p.evaluate(() => __R.key('KeyF', 'keyup')); const t0 = Date.now(), tiles = [], seen = [];
  for (const s of at) { while (Date.now() - t0 < s * 1000) await wait(20); const st = await p.evaluate(() => { const f = __R.fp(); return { c: f?.clipNow, ct: f?.clipTime ?? 0, ic: f?.inspectClip, ms: f?.inspectMs, set: __R.P.viewInfo.set }; }); seen.push(st); tiles.push({ label: `${tag} · ${s.toFixed(1)} s · ${st.c} ${st.ct.toFixed(2)} s`, png: (await p.screenshot({ clip: crop })).toString('base64') }); }
  await sheet(`S-${tag}.png`, tiles); await idle(); return seen; }
if (want('S')) { const films = {}, bad = [];
  const item = async (tag, id, rnd, buy = null, knife = null, expect = 'inspect') => { if (buy) await act(buy); const h = await hold(id, knife); const seen = await film(tag, rnd); films[tag] = { h, seen: seen.map(x => `${x.c}@${x.ct.toFixed(2)}`) };
    if (!h.authored || (knife && h.set !== knife) || seen[0].c !== expect || !(seen[0].ms > 2000)) bad.push(`${tag}: ${JSON.stringify(h)} ${JSON.stringify(seen[0])}`); };
  await item('deagle-lookat01', 'deagle', .1, { type: 'buy', secondary: 'deagle' }); await item('deagle-spin', 'deagle', .95, null, null, 'inspect2');
  // (the knives before the Zeus: slot 3 holds both, and with a Zeus bought lab.js's slot key can land on it)
  await item('karambit', 'knife', .1, null, 'karambit'); await item('butterfly', 'knife', .1, null, 'butterfly'); await item('butterfly-3', 'knife', .95, null, 'butterfly', 'inspect3');
  await item('ak', 'ak', .1, { type: 'buy', primary: 'ak' }); await item('awp', 'sniper', .1, { type: 'buy', primary: 'sniper' }); await item('mp9', 'mp9', .1, { type: 'buy', primary: 'mp9' });
  await item('nova', 'shotgun', .1, { type: 'buy', primary: 'shotgun' }); await item('zeus', 'zeus', .1, { type: 'buy-zeus' }); await item('he', 'he', .1, { type: 'buy-nade', kind: 'he' });
  writeFileSync(path.join(out, 'films.json'), JSON.stringify(films, null, 1));
  check(`S each class filmed (${Object.keys(films).length} frame sheets S-*.png): the item's own CS2 set in hand (the Karambit its own), its inspect clip on screen from the press`, !bad.length, bad.join(' | ')); }
// ── T (1.9.3): the audit's tap trace — the Deagle, 8 taps 0.4 s apart: each tap back to the start (the audit saw 0 → 3.15 s) ──
if (want('T')) { await hold('deagle'); await idle(); const rows = [], tiles = []; for (let i = 0; i < 8; i++) { await p.evaluate(rnd => { __R.key('KeyF', 'keydown', rnd); __R.key('KeyF', 'keyup'); }, i % 2 ? .95 : .1);
    for (let k = 0; k < 4; k++) { await wait(100); rows.push(await p.evaluate(() => { const f = __R.fp(); return { c: f.clipNow, ct: f.clipTime, r: f.inspectRestarts }; })); } if (i % 2) tiles.push({ label: `tap ${i + 1} +0.4 s · ${rows.at(-1).c} ${rows.at(-1).ct.toFixed(2)} s`, png: (await p.screenshot({ clip: crop })).toString('base64') }); }
  await sheet('T-deagle-8taps.png', tiles); res.T = rows; const maxT = Math.max(...rows.map(r => r.ct)), clips = new Set(rows.map(r => r.c));
  check('T Deagle, 8 F taps 0.4 s apart (the audit\'s trace: 0 → 3.15 s, no restart): 7 restarts, clip time never past 0.55 s (a tap every 0.4 s, sampled 0.1–0.4 s after it plus the screenshot delay), lookat01 and the spin both shown', rows.at(-1).r - rows[0].r === 7 && maxT < .55 && clips.has('inspect') && clips.has('inspect2'), `${rows.at(-1).r - rows[0].r} ${maxT.toFixed(2)} ${[...clips]}`); await wait(9000); }
writeFileSync(path.join(out, 'logs.json'), JSON.stringify(Object.fromEntries(Object.entries(res).map(([k, v]) => [k, v.map(r => ({ ...r, q: undefined, qo: undefined, live: undefined }))]))));
check('no page errors', !errs.length, errs.slice(0, 5).join(' | '));
console.log(`${failed ? 'FAIL' : 'PASS'}: gd-fp-inspect-cs2 (browser) · ${n - failed}/${n}`);
await b.close(); for (const s of servers) try { s.kill(); } catch {}
process.exit(failed ? 1 : 0);
