// b10: the flashbang's screen effect in the real game (practice, the host's own grenade, this client's view):
// a flash thrown 40 units in front of you, pictures at the pop (+0.05 s), 1.5 s (the solid peak), 2.5 s, 3.5 s (the
// burn-in: the captured frame over the live one while the camera turns 30°), 4.5 s and 5.5 s (clear); a side flash; the
// same on Low and High. Checked: the WebGL overlay is the path in use (the white div stays at 0), one copy per flash,
// one extra draw a frame while flashed and none after, the burn-in visible as a second picture (the late frame's
// leftover after the live picture and the white is the pre-pop frame, not the live one), the HUD drawn above it, and
// an A/B pair (CS2's additive white vs batch 1's fade to white, __infra.flashAdd) for the user to choose.
// Muted Chrome (--mute-audio).
//   node tests/browser/gd-flash-shots.mjs <repo-root> <out-dir> [map=dust2] [presets=Low,High]
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root = '.', out = path.join(os.tmpdir(), 'gd-flash-shots'), MAP = 'dust2', PRESETS = 'Low,High'] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const server = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'GDFL01', HOST_KEY: 'k', CAMPAIGN_SAVE: path.join(mkdtempSync(path.join(os.tmpdir(), 'gdfl-')), 's.json') }, stdio: ['ignore', 'pipe', 'pipe'] });
process.on('exit', () => { try { server.kill(); } catch {} });
let serr = ''; server.stderr.on('data', d => { serr += d; });
const base = await new Promise((r, j) => { const t = setTimeout(() => j(Error('no server: ' + serr.slice(-300))), 120000); server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) { clearTimeout(t); r('http://127.0.0.1:' + m[1]); } }); });
const b = await chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--use-angle=metal', '--mute-audio'] });
let failed = 0; const check = (name, c, d = '') => { if (!c) failed++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d === '' ? '' : ' · ' + String(d).slice(0, 300))); };
const report = {};
async function run(PRESET) {
  const R = report[PRESET] = {}, errs = [];
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } }); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && /shader|program|webgl|SyntaxError|does not provide/i.test(m.text())) errs.push(m.text().slice(0, 300)); }); p.on('dialog', d => d.accept());
  await p.addInitScript(PRESET => { localStorage.setItem('infra-name', 'Tester'); localStorage.setItem('infra-face-name', 'Tester'); localStorage.setItem('infra-face', 'smile'); localStorage.setItem('infra-player-preferences', JSON.stringify({ graphics: PRESET, gdPreset: PRESET })); }, PRESET);
  await p.goto(base + '/', { timeout: 120000 }); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 120000 }); await p.waitForTimeout(1000);
  await p.evaluate(() => document.querySelector('[data-start=arena]').click()); await p.waitForTimeout(400);
  await p.selectOption('#ss-ar-kind', 'practice'); await p.selectOption('#ss-ar-map', MAP); await p.selectOption('#ss-ar-bots', '0').catch(() => p.selectOption('#ss-ar-bots', '1')); await p.evaluate(() => document.getElementById('ss-ar-solo').click());
  await p.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), null, { timeout: 240000 });
  await p.evaluate(() => { document.querySelector('#ar-buy [data-act="close"]')?.click(); __infra.lab.campaignUI?.close?.(); __infra.lab.arenaUI?.buy?.(false); __infra.lab.enter(); }); await p.waitForTimeout(3000);
  for (let k = 0; k < 6; k++) { const open = await p.evaluate(() => { const el = document.getElementById('ar-buy'); return !!el && !el.hidden && getComputedStyle(el).display !== 'none'; }); if (!open) break; await p.evaluate(() => { __infra.lab.arenaUI?.buy?.(false); document.querySelector('#ar-buy [data-act="close"]')?.click(); }); await p.waitForTimeout(300); }
  await p.addStyleTag({ content: '#gd-recoil{display:none!important}' });
  R.preset = await p.evaluate(() => __infra.scene.userData.gdPreset?.base || __infra.scene.userData.gdPreset?.name || null);
  check(`${PRESET}: the overlay exists from the loading (warm) and is in use`, await p.evaluate(() => { const o = __infra.scene.userData.gdFlash; return !!o && o.active() && !!o.stats.tex; }), JSON.stringify(await p.evaluate(() => __infra.scene.userData.gdFlash?.stats || null)));
  const spot = await p.evaluate(async () => { const { ARENA_MAPS } = await import('/arena-maps.js'), { ARENA } = await import('/facility-layout.js'), G = __infra.lab.world.operations.game, M = ARENA_MAPS[G.arena.map];
    const starts = [...(M.t || []), ...(M.ct || [])]; for (const s of starts) for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2; let good = true; const f0 = M.nav.floorAt(s[0], s[1]); if (!Number.isFinite(f0)) continue;
      for (let d = 4; d <= 52; d += 4) { const x = s[0] + Math.sin(a) * d, z = s[1] + Math.cos(a) * d, f = M.nav.floorAt(x, z); if (!Number.isFinite(f) || Math.abs(f - f0) > .4) { good = false; break; } }
      if (!good) continue; return { to: [ARENA.cx + s[0] + Math.sin(a) * 40, f0, ARENA.cz + s[1] + Math.cos(a) * 40], eye: [ARENA.cx + s[0] + Math.sin(a) * 2, f0 + 9.7 + 4, ARENA.cz + s[1] + Math.cos(a) * 2] }; } return null; });
  check(`${PRESET}: an open flat spot`, !!spot); if (!spot) throw Error('no spot');
  // In the page: the camera aimed at the spot turned by `turn` degrees (side: + 90°), driven every frame from the grab
  // (the overlay's copy count rising) — 30° over 4.5 s; the grab's time, the overlay's draws per frame recorded.
  await p.evaluate(({ spot }) => { const S = globalThis.__fl = { side: 0, t0: 0, copies: 0, turn: 0, drawsPerFrame: [], idleDraws: 0, stop: false, maxW: 0, divMax: 0, hold: null };
    { const o = __infra.scene.userData.gdFlash, set0 = o.set.bind(o); o.set = (w, s) => S.hold ? set0(S.hold.w, S.hold.s) : set0(w, s); }   // (measured shots: w, s and the turn held still while the screenshot is taken)
    const aimNow = () => { const [ex, ey, ez] = spot.eye, dx = spot.to[0] - ex, dz = spot.to[2] - ez, a = (S.turn + S.side) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), tx = ex + dx * c - dz * s, tz = ez + dx * s + dz * c;
      __infra.lab.look(ex, ez, tx, spot.to[1] + 1.5, tz, ey); };
    let last = 0; const tick = () => { if (S.stop) return; const o = __infra.scene.userData.gdFlash, st = o?.stats; if (st) { if (st.copies > S.copies) { S.copies = st.copies; S.t0 = performance.now(); }
        const now = performance.now(); if (S.t0 && !S.hold) S.turn = 30 * Math.min(1, (now - S.t0) / 4500); S.maxW = Math.max(S.maxW, st.w); S.divMax = Math.max(S.divMax, +getComputedStyle(document.getElementById('gd-flash')).opacity || 0);
        if (st.w > 0) S.drawsPerFrame.push(st.draws - last); else if (st.draws !== last && S.t0 && now - S.t0 > 6000) S.idleDraws++; last = st.draws; }
      aimNow(); requestAnimationFrame(tick); }; S.aim = aimNow; requestAnimationFrame(tick); }, { spot });
  const throwAt = () => p.evaluate(to => __infra.lab.lan.act({ type: 'arena', action: { type: 'throw', kind: 'flash', x: to[0], y: to[1] + 3, z: to[2], dx: 0, dy: -1, dz: 0, strength: 'short', vx: 0, vy: 0, vz: 0, rethrow: true } }), spot.to);
  const at = async ms => { const t = await p.evaluate(ms => Math.max(0, __fl.t0 + ms - performance.now()), ms); if (t > 0) await p.waitForTimeout(t); };
  const shot = async name => { const f = path.join(out, `${PRESET}-${name}.png`); await p.screenshot({ path: f }); return f; };
  const held = async (name, add, force) => { const st = await p.evaluate(([add, force]) => { const o = __infra.scene.userData.gdFlash.stats; __fl.hold = force || { w: o.w, s: o.s }; if (add != null) __infra.flashAdd = add; return { w: __fl.hold.w, s: __fl.hold.s, turn: __fl.turn }; }, [add ?? null, force || null]);
    await p.waitForTimeout(80); const f = await shot(name); const after = await p.evaluate(() => { const o = __infra.scene.userData.gdFlash.stats; __fl.hold = null; delete __infra.flashAdd; return { w: o.w, s: o.s, shot: o.shot }; });
    if (Math.abs(after.w - st.w) > 1e-6 || Math.abs(after.s - st.s) > 1e-6) throw Error('hold slipped ' + JSON.stringify([st, after])); return [f, st]; };
  const reset = async () => p.evaluate(() => { __fl.t0 = 0; __fl.turn = 0; __fl.maxW = 0; __fl.divMax = 0; __fl.drawsPerFrame.length = 0; });
  // ── frontal ──
  await reset(); await p.waitForTimeout(500); const pre = await shot('0-before');
  const r = await throwAt(); check(`${PRESET}: flash thrown`, !r?.error, JSON.stringify(r));
  await p.waitForFunction(() => __fl.t0 > 0, null, { timeout: 8000 });
  const files = { pre };
  await at(50); files.t0 = await shot('1-pop-0.05s');
  await at(1500); files.peak = await shot('2-peak-1.5s');
  await at(2500); let sMid; [files.mid, sMid] = await held('3-decay-2.5s'); R.mid = sMid;
  if (PRESET === 'High') [files.midLerp] = await held('3b-decay-2.5s-lerp-b1', 0);
  await at(3500); let sLate, sLateL; [files.late, sLate] = await held('4-burnin-3.5s'); [files.lateLerp, sLateL] = await held('4b-burnin-probe-w0.2-s0.5-lerp', 0, { w: .2, s: .5 });   // (a fixed probe: the captured frame at half strength under a little white) sLateL.turn = sLate.turn; R.late = sLate;
  await at(4500); files.tail = await shot('5-tail-4.5s');
  await at(5600); files.clear = await shot('6-clear-5.6s');
  R.frontal = await p.evaluate(() => ({ copies: __infra.scene.userData.gdFlash.stats.copies, maxW: __fl.maxW, divMax: __fl.divMax, dpf: [...new Set(__fl.drawsPerFrame)], frames: __fl.drawsPerFrame.length, endW: __infra.scene.userData.gdFlash.stats.w }));
  check(`${PRESET}: instant whiteout (peak white 1 at the pop)`, R.frontal.maxW > .99, R.frontal.maxW);
  check(`${PRESET}: the white div never shown (WebGL overlay path)`, R.frontal.divMax === 0, R.frontal.divMax);
  check(`${PRESET}: one copy for the flash`, R.frontal.copies === 1, R.frontal.copies);
  check(`${PRESET}: exactly one overlay draw per frame while flashed`, R.frontal.dpf.every(n => n === 1) && R.frontal.frames > 30, JSON.stringify(R.frontal.dpf) + ' over ' + R.frontal.frames);
  check(`${PRESET}: fully clear after the white-out`, R.frontal.endW === 0);
  // the live picture at the late frame's angle, without a flash (the same turn, after it is over)
  await p.evaluate(t => { __fl.t0 = 0; __fl.turn = t; }, sLate.turn); await p.waitForTimeout(300); files.liveLate = await shot('4c-live-at-3.5s-angle-noflash');
  await p.evaluate(t => { __fl.turn = t; }, sMid.turn); await p.waitForTimeout(300); files.liveMid = await shot('3c-live-at-2.5s-angle-noflash');
  { const idle0 = await p.evaluate(() => __infra.scene.userData.gdFlash.stats.draws); await p.waitForTimeout(500); check(`${PRESET}: no draw when not flashed`, idle0 === await p.evaluate(() => __infra.scene.userData.gdFlash.stats.draws)); }
  // pixel analysis in the page: residual = late − (1 − s)·live − w, against s·frozen(pre) and s·live
  const img = f => 'data:image/png;base64,' + readFileSync(f).toString('base64');
  const pix = (fa, fl, st, k = 0) => p.evaluate(async ([a, l, pr, pk, base0, s, w, k]) => { const load = src => new Promise(r => { const im = new Image(); im.onload = () => { const c = document.createElement('canvas'); c.width = 320; c.height = 200; const x = c.getContext('2d'); x.drawImage(im, 0, 0, 320, 200); r(x.getImageData(0, 0, 320, 200).data); }; im.src = src; });
    const [A, L, P, K, B] = await Promise.all([load(a), load(l), load(pr), load(pk), load(base0)]); let ef = 0, el = 0, n = 0, peakMean = 0, diffLive = 0;
    for (let y = 30; y < 170; y++) for (let x = 0; x < 320; x++) { const i = (y * 320 + x) * 4; for (let c = 0; c < 3; c++) { peakMean += K[i + c] / 255; if (A[i + c] > 250 || Math.abs(P[i + c] - L[i + c]) < 20) continue;   // (only unclamped pixels where the pre-pop and live pictures differ: the ones that can tell them apart)
      const res = A[i + c] / 255 - (1 - s) * (1 - k) * L[i + c] / 255 - w; ef += (res - s * (1 - k) * P[i + c] / 255) ** 2; el += (res - s * (1 - k) * L[i + c] / 255) ** 2; n++; diffLive += Math.abs(A[i + c] - L[i + c]) / 255; } }
    return { n, rmsFrozen: Math.sqrt(ef / Math.max(1, n)), rmsLive: Math.sqrt(el / Math.max(1, n)), peakMean: peakMean / (140 * 320 * 3), lateVsLive: diffLive / Math.max(1, n) }; }, [img(fa), img(fl), img(files.pre), img(files.peak), img(files.clear), st.s, st.w, k]);
    R.pix = await pix(files.late, files.liveLate, sLate); R.pixMid = await pix(files.mid, files.liveMid, sMid); R.pixLerp = await pix(files.lateLerp, files.liveLate, sLateL, sLateL.w);
  check(`${PRESET}: the peak is near-white`, R.pix.peakMean > .9, R.pix.peakMean.toFixed(3));
  for (const [lab, P, st] of [['2.5 s', R.pixMid, sMid], ['3.5 s', R.pix, sLate], ['probe w .2 s .5 (fade-to-white)', R.pixLerp, sLateL]]) { if (st.s < .05) { console.log(`(${PRESET} ${lab}: burn-in alpha ${st.s.toFixed(3)} — too faint to measure)`); continue; }
    check(`${PRESET}: at ${lab} (s = ${st.s.toFixed(2)}) the captured frame shows as a second picture (residual nearer the pre-pop frame than the live one)`, P.n > 500 && P.rmsFrozen < P.rmsLive * .97, JSON.stringify(P)); }
  check(`${PRESET}: burn-in clearly measured with a fixed probe (w .2, s .5, fade-to-white): the frozen frame explains the picture far better than the live one`, R.pixLerp.n > 500 && R.pixLerp.rmsFrozen < R.pixLerp.rmsLive * .7, JSON.stringify(R.pixLerp));
  check(`${PRESET}: the burn-in measured at least once`, sMid.s >= .05 || sLate.s >= .05, sMid.s);
  // HUD: the page's HUD (z 35–38, under the old div's 39) — still drawn at the peak, the same as before the flash
  R.hud = await p.evaluate(() => { const els = [...document.querySelectorAll('body *')].filter(e => { const cs = getComputedStyle(e), z = +cs.zIndex; if (!(z >= 35 && z <= 38) || cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0) return false; const r = e.getBoundingClientRect(); return r.width > 20 && r.height > 12 && r.width < 700 && (e.textContent || '').trim().length > 0; });
    const e = els.sort((a, b) => (b.getBoundingClientRect().bottom) - (a.getBoundingClientRect().bottom))[0]; if (!e) return null; const r = e.getBoundingClientRect(); return { id: e.id || e.className, x: Math.floor(r.x), y: Math.floor(r.y), w: Math.ceil(r.width), h: Math.ceil(r.height) }; });
  if (R.hud) { const crop = async (f, name) => { const q = await b.newPage({ viewport: { width: R.hud.w, height: R.hud.h } }); await q.setContent(`<body style="margin:0"><img src="${img(f)}" style="position:absolute;left:${-R.hud.x}px;top:${-R.hud.y}px">`); const o = path.join(out, `${PRESET}-hud-${name}.png`); await q.screenshot({ path: o }); await q.close(); return o; };
    const hp = await crop(files.peak, 'peak'); R.hudDark = await p.evaluate(async src => { const im = new Image(); await new Promise(r => { im.onload = r; im.src = src; }); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d'); x.drawImage(im, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data; let k = 0; for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] < 600) k++; return k / (d.length / 4); }, img(hp));
    check(`${PRESET}: the HUD (${R.hud.id}) stays drawn over the white at the peak`, R.hudDark > .02, R.hudDark.toFixed(3)); }
  else check(`${PRESET}: a HUD element found`, false);
  // ── side flash (looking 90° away): less white, shorter ──
  await p.evaluate(() => { __fl.side = 90; }); await reset(); await p.waitForTimeout(300); const r2 = await throwAt(); check(`${PRESET}: side flash thrown`, !r2?.error);
  await p.waitForFunction(() => __fl.t0 > 0, null, { timeout: 8000 }).catch(() => {});
  if (await p.evaluate(() => __fl.t0 > 0)) { await at(50); await shot('7-side-0.05s'); await at(1200); await shot('8-side-1.2s'); R.side = await p.evaluate(() => ({ maxW: __fl.maxW })); check(`${PRESET}: a side flash is weaker than a frontal one`, R.side.maxW < R.frontal.maxW, JSON.stringify(R.side)); }
  else { R.side = { maxW: 0 }; check(`${PRESET}: side flash: none reached (looking away, below the threshold)`, true); }
  await p.evaluate(() => { __fl.stop = true; }); R.errs = errs; check(`${PRESET}: no page errors`, !errs.length, errs.slice(0, 4).join(' | ')); R.files = files; await p.close();
}
try { for (const P of PRESETS.split(',')) await run(P); } catch (e) { console.log('FAIL run: ' + e.stack); failed++; }
finally { writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 1)); await b.close(); server.kill(); }
console.log(failed ? `FAIL: gd-flash-shots · ${failed}` : 'PASS: gd-flash-shots'); process.exit(failed ? 1 : 0);
