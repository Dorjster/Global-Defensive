// b15 colour in a real browser (muted), on the imported CS2 Dust II: Settings → Video → Colour (gd-color.js). For each
// preset (default Low, Medium) at the user's real size (1470 × 956 at 2×), a solo Defuse with bots, the round's freeze
// time 0:
//   · every slider moved through the real settings page (its input events) and the 3D view read back from the canvas
//     right after the game's own frame (gl.readPixels of the drawing buffer, one in 4 × 4 pixels): Gamma up lifts the
//     darks more than the lights, Gamma down darkens, Contrast up spreads darks and lights, Saturation 0 is grey and up is
//     more colourful, Colour temperature warm raises red over blue and cool the reverse; Reset gives the default picture
//     back (within the frame-to-frame noise measured between two default pictures) and the shader's code is skipped again;
//   · the HUD (health, weapons, radar) with the 3D canvas hidden: the same pixels at the defaults and with a look on (no
//     filter anywhere but the 3D view), and no CSS filter on the canvas while a composer draws;
//   · frame rate with a non-default look (Vivid, Gamma 1.2) against the defaults: strafing and firing as frame-pacing.mjs;
//   · (the last preset) a look picked with its button persists after a reload (the preference, the uniforms, the button);
//   · pictures for the before / after sheet (defaults, Vivid, Warm, Night-friendly) → <out>/sheet.jpg.
//   GD_MAPS_DIR=<maps> GD_ASSETS_DIR=<assets> node tests/browser/gd-color-e2e.mjs <repo-root> <out-dir> [presets=Low,Medium] [seconds=12]
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import { mkdtempSync, mkdirSync, existsSync, writeFileSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root = '.', out = path.join(os.tmpdir(), 'gd-color'), presetsArg = 'Low,Medium', secondsArg = '12'] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const MAPS = process.env.GD_MAPS_DIR || path.join(root, 'user-maps'), ASSETS = process.env.GD_ASSETS_DIR || path.join(root, 'user-assets'), MAP = process.env.MAP || 'dust2', W = 1470, H = 956, DSF = 2, SECONDS = +secondsArg;
if (!existsSync(path.join(MAPS, MAP + '.bsp')) && !existsSync(path.join(MAPS, MAP + '.glb'))) { console.log('SKIP: no ' + MAP + ' map file in ' + MAPS); process.exit(0); }
const server = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'GDCOLR', HOST_KEY: 'k', GD_MAPS_DIR: MAPS, GD_ASSETS_DIR: ASSETS, CAMPAIGN_SAVE: path.join(mkdtempSync(path.join(os.tmpdir(), 'gdcol-')), 's.json') }, stdio: ['ignore', 'pipe', 'pipe'] });
let slog = ''; server.stdout.on('data', d => { slog += d; }); server.stderr.on('data', d => { slog += d; });
let bw = null; const quit = () => { try { server.kill(); } catch {} }; process.on('exit', quit);
const base = await new Promise((r, j) => { const t = setTimeout(() => j(Error('no server: ' + slog.slice(-300))), 120000); server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) { clearTimeout(t); r('http://127.0.0.1:' + m[1]); } }); });
let ok = 0, n = 0; const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 600) : '')); };
const presets = presetsArg.split(','), report = { size: `${W} × ${H} at ${DSF}×`, map: MAP, presets: {} };
bw = await chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: false, args: ['--mute-audio', '--use-angle=metal', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows'] });
const shots = {};
try {
for (const preset of presets) {
  const R = report.presets[preset] = {}, last = preset === presets.at(-1);
  const ctx = await bw.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: DSF }), p = await ctx.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
  await p.addInitScript(pr => { if (sessionStorage.getItem('gd-color-init')) return; sessionStorage.setItem('gd-color-init', '1'); localStorage.setItem('infra-face', 'smile'); localStorage.setItem('infra-name', 'Painter'); localStorage.setItem('infra-face-name', 'Painter'); localStorage.setItem('infra-player-preferences', JSON.stringify({ graphics: 'High', gdPreset: pr })); }, preset);
  await p.goto(base + '/', { waitUntil: 'domcontentloaded', timeout: 120000 }); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 120000 }); await p.waitForTimeout(800);
  await p.evaluate(() => document.querySelector('[data-start=arena]').click()); await p.waitForTimeout(400);
  await p.selectOption('#ss-ar-kind', 'defuse'); await p.selectOption('#ss-ar-map', MAP); await p.selectOption('#ss-ar-bots', '4'); await p.evaluate(() => document.getElementById('ss-ar-solo').click());
  await p.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.arenaScene?.inArena(__infra.camera.position.z) && __infra.lab.world.operations.game.combat?.d?.teams?.painter, null, { timeout: 400000 });
  const act = a => p.evaluate(a => __infra.lab.lan.act({ type: 'arena', action: a }).then(r => r, e => ({ error: String(e?.message || e) })), a);
  const resume = () => p.evaluate(() => { __infra.lab.campaignUI?.close?.(); __infra.lab.arenaUI?.buy?.(false); if (!document.getElementById('ar-team')?.hidden) __infra.lab.arenaUI?.teamMenu?.(false); __infra.lab.enter(); });
  await p.keyboard.press('Escape'); await resume();
  await act({ type: 'settings', freeze: 0 }); await act({ type: 'restart' });
  await p.waitForFunction(() => __infra.lab.world.operations.game.combat?.d?.round?.phase === 'live', null, { timeout: 60000 }).catch(() => {});
  await resume(); await p.waitForTimeout(2500);
  const mi = await p.evaluate(async map => { const { ARENA_MAPS } = await import('/arena-maps.js'); return { fromFile: !!ARENA_MAPS[map].fromFile, baked: !!__infra.scene.userData.baked, preset: __infra.scene.userData.gdPreset?.name ?? null, passes: __infra.gfx.passes.map(x => x.constructor?.name), freeze: __infra.lab.world.operations.game.arena?.settings?.freeze ?? null }; }, MAP);
  R.map = mi; check(`${preset}: the CS2 ${MAP} map file with its baked look, the ${preset} preset`, mi.fromFile && mi.baked && mi.preset === preset && new RegExp('"file":true|Map from file: ' + MAP).test(slog) || (mi.fromFile && mi.baked && mi.preset === preset), JSON.stringify(mi));
  const last1 = mi.passes.at(-1); check(`${preset}: the composer's last pass carries the colour`, await p.evaluate(() => !!__infra.gfx.passes.at(-1)?.gdColor), last1);
  // the hook: one read-back right after the game's own frame (drawing buffer still there), then stats over the picture
  await p.evaluate(() => { const I = __infra, g = I.gfx, f = g.render, gl = I.renderer.getContext(); const T = globalThis.__C = { want: null, on: false, t: [], last: 0 };
    g.render = function () { const r = f.apply(this, arguments); const now = performance.now(); if (T.on) { if (T.last) T.t.push(now - T.last); T.last = now; }
      if (T.want) { const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, buf = new Uint8Array(w * h * 4); I.renderer.setRenderTarget(null); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, buf); const s = []; for (let y = 8; y < h - 8; y += 4) for (let x = 8; x < w - 8; x += 4) { const i = (y * w + x) * 4; s.push(buf[i], buf[i + 1], buf[i + 2]); } const done = T.want; T.want = null; done(new Uint8Array(s)); }
      return r; }; });
  const grab = () => p.evaluate(() => new Promise(r => { __C.want = px => { globalThis.__px = globalThis.__px || []; globalThis.__px.push(px); r(globalThis.__px.length - 1); }; }));
  const setUI = async (key, v) => { await p.evaluate(() => { if (document.getElementById('campaign-panel')?.hidden) __infra.lab.campaignUI.panel('video'); }); await p.waitForTimeout(150);
    return p.evaluate(([key, v]) => { const el = document.querySelector(`#campaign-panel input[data-set="${key}"]`); if (!el) return false; el.value = String(v); el.dispatchEvent(new Event('input', { bubbles: true })); return el.closest('label').firstChild.textContent; }, [key, v]); };
  const settle = () => p.waitForTimeout(400);
  // stats of picture b against the reference picture a: per-pixel groups from a's luminance
  const stats = (ia, ib) => p.evaluate(([ia, ib]) => { const A = __px[ia], B = __px[ib], L = (P, i) => (.2126 * P[i] + .7152 * P[i + 1] + .0722 * P[i + 2]) / 255; let dk = [0, 0, 0], md = [0, 0, 0], lt = [0, 0, 0], sa = [0, 0], rb = [0, 0], diff = 0;
    for (let i = 0; i < A.length; i += 3) { const la = L(A, i), lb = L(B, i), g = la < .2 ? dk : la > .6 ? lt : md; g[0] += la; g[1] += lb; g[2]++; sa[0] += (Math.max(A[i], A[i + 1], A[i + 2]) - Math.min(A[i], A[i + 1], A[i + 2])) / 255; sa[1] += (Math.max(B[i], B[i + 1], B[i + 2]) - Math.min(B[i], B[i + 1], B[i + 2])) / 255; rb[0] += (A[i] - A[i + 2]) / 255; rb[1] += (B[i] - B[i + 2]) / 255; diff += Math.abs(A[i] - B[i]) + Math.abs(A[i + 1] - B[i + 1]) + Math.abs(A[i + 2] - B[i + 2]); }
    const N = A.length / 3, m = g => g[2] ? [+(g[0] / g[2]).toFixed(4), +(g[1] / g[2]).toFixed(4), g[2]] : [0, 0, 0];
    return { dark: m(dk), mid: m(md), light: m(lt), sat: [+(sa[0] / N).toFixed(4), +(sa[1] / N).toFixed(4)], rb: [+(rb[0] / N).toFixed(4), +(rb[1] / N).toFixed(4)], meanAbs: +(diff / A.length).toFixed(3) }; }, [ia, ib]);
  await p.evaluate(() => __infra.lab.campaignUI.panel('video')); await p.waitForTimeout(400);
  let a0 = await grab(); await settle(); let a1 = await grab(); for (let k = 0; k < 6 && !(await p.evaluate(([i, j]) => __px[i].length === __px[j].length, [a0, a1])); k++) { a0 = a1; await settle(); a1 = await grab(); }   /* (the dynamic resolution can change the buffer between pictures: two of one size) */ const noise = await stats(a0, a1); R.noise = noise;
  const cases = [['colorGamma', 1.5, s => s.dark[1] > s.dark[0] + .02 && (s.dark[1] - s.dark[0]) / Math.max(s.dark[0], .01) > (s.light[1] - s.light[0]) / s.light[0] && s.light[1] >= s.light[0] - .01, 'darks lifted more than the lights'],
    ['colorGamma', .7, s => s.mid[1] < s.mid[0] - .03 && s.dark[1] < s.dark[0], 'darker'],
    ['colorContrast', 1.4, s => s.dark[1] < s.dark[0] - .005 && s.light[1] > s.light[0] + .01, 'darks darker, lights lighter'],
    ['colorSaturation', 0, s => s.sat[1] < .01, 'grey'],
    ['colorSaturation', 1.8, s => s.sat[1] > s.sat[0] * 1.3, 'more colourful'],
    ['colorTemp', 1, s => s.rb[1] > s.rb[0] + .05, 'warmer (red over blue)'],
    ['colorTemp', -1, s => s.rb[1] < s.rb[0] - .05, 'cooler (blue over red)']];
  R.sliders = {};
  const same = (x, y) => p.evaluate(([x, y]) => __px[x].length === __px[y].length, [x, y]);
  for (const [key, v, test, what] of cases) { let label = await setUI(key, v); await settle(); let i = await grab(); for (let k = 0; k < 6 && !(await same(a0, i)); k++) { await settle(); i = await grab(); }
    /* (review: on a loaded computer the dynamic resolution can settle at another size for good — a fresh default picture at that size, then the slider again) */ for (let k = 0; k < 3 && !(await same(a0, i)); k++) { await setUI(key, key === 'colorTemp' ? 0 : 1); await settle(); a0 = await grab(); label = await setUI(key, v); await settle(); i = await grab(); }
    const s = await stats(a0, i); R.sliders[key + '=' + v] = { label, ...s };
    check(`${preset}: ${key} ${v} (${label}) → ${what}`, test(s), JSON.stringify(s));
    await setUI(key, key === 'colorTemp' ? 0 : 1); }
  await settle(); let back = await grab(); for (let k = 0; k < 6 && !(await p.evaluate(([x, y]) => __px[x].length === __px[y].length, [a0, back])); k++) { await settle(); back = await grab(); } const sb = await stats(a0, back), flag = await p.evaluate(async () => (await import('/gd-color.js')).COLOR_U.uCg.value[3]);
  check(`${preset}: every slider back to its default → the default picture (mean |Δ| ${sb.meanAbs} against the noise ${noise.meanAbs}) and the code skipped`, sb.meanAbs <= Math.max(noise.meanAbs * 2, .6) && flag === 0, JSON.stringify({ sb, noise, flag }));
  // the HUD: canvas hidden, defaults vs a look on (and no filter on any HUD element; none on the canvas with a composer)
  await resume(); await p.waitForTimeout(500);
  const hudBoxes = await p.evaluate(() => { const fixedOf = e => { while (e && e !== document.body) { if (getComputedStyle(e).position === 'fixed') return e; e = e.parentElement; } return null; }, cv = __infra.renderer.domElement, seen = new Set();
    const els = [...document.querySelectorAll('#gd-hud > *, #gd-radar')]; for (const [x, y] of [[innerWidth / 2, 40], [innerWidth / 2 - 90, 40], [innerWidth / 2 + 90, 40], [innerWidth / 2, innerHeight - 30], [120, innerHeight - 30], [innerWidth - 120, innerHeight - 30]]) { cv.style.pointerEvents = 'none'; const e = fixedOf(document.elementFromPoint(x, y)); if (e && e !== cv && !e.closest('#campaign-panel')) els.push(e); } cv.style.pointerEvents = '';
    return els.map(e => { if (seen.has(e)) return null; seen.add(e); const r = e.getBoundingClientRect(), cs = getComputedStyle(e); if (!(r.width * r.height > 400) || cs.display === 'none' || cs.visibility === 'hidden') return null; const x = Math.max(0, r.x), y = Math.max(0, r.y); return { s: e.id ? '#' + e.id : String(e.className || e.tagName).slice(0, 30), x, y, width: Math.min(r.right, innerWidth) - x, height: Math.min(r.bottom, innerHeight) - y }; }).filter(Boolean).slice(0, 8); });   // (the HUD's visible parts: the radar, the weapons and health when shown, whatever fixed HUD sits at the top and bottom)
  const hudShot = async () => { await p.evaluate(() => { __infra.renderer.domElement.style.visibility = 'hidden'; for (const e of document.querySelectorAll('body *')) if ((!e.children.length && /^\s*\d+:\d\d\s*$/.test(e.textContent || '')) || (e.querySelectorAll('*').length < 4 && /^\s*Click to aim/.test(e.textContent || ''))) { e.dataset.gdClk = '1'; e.style.visibility = 'hidden'; } });   /* (the round clock and the pointer-lock toasts hidden: they change on their own) */ await p.waitForTimeout(150); const o = []; for (const b of hudBoxes) o.push((await p.screenshot({ clip: { x: b.x, y: b.y, width: b.width, height: b.height } })).toString('base64')); await p.evaluate(() => { __infra.renderer.domElement.style.visibility = ''; for (const e of document.querySelectorAll('[data-gd-clk]')) { e.style.visibility = ''; delete e.dataset.gdClk; } }); return o; };
  const cmp = (A, B) => p.evaluate(async ([A, B]) => { const px = async b64 => { const im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode(); const c = new OffscreenCanvas(im.width, im.height), x = c.getContext('2d'); x.drawImage(im, 0, 0); return x.getImageData(0, 0, im.width, im.height).data; };
    const out = []; for (let k = 0; k < A.length; k++) { const a = await px(A[k]), b = await px(B[k]); let d = 0; for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > 2) d++; out.push(d); } return out; }, [A, B]);
  // (the same steps for both: Settings opened, a look button, back into the game — the defaults' button for the baseline)
  const pick = async id => { await p.evaluate(() => __infra.lab.campaignUI.panel('video')); await p.waitForTimeout(200); await p.evaluate(id => document.querySelector(`#campaign-panel [data-clook=${id}]`).click(), id); await p.waitForTimeout(200); await resume(); await p.waitForTimeout(600); };
  await pick('cs2'); const h0 = await hudShot(); await pick('cs2'); const h1 = await hudShot(); await pick('vivid'); const h2 = await hudShot(), base0 = await cmp(h0, h1), dv = await cmp(h1, h2);
  h1.forEach((b, i) => { writeFileSync(`${out}/${preset}-hud${i}-default.png`, Buffer.from(b, 'base64')); writeFileSync(`${out}/${preset}-hud${i}-vivid.png`, Buffer.from(h2[i], 'base64')); });
  const filt = await p.evaluate(() => { const bad = []; for (const e of document.querySelectorAll('#gd-hud, #gd-hud *, #gd-radar, #gd-radar *')) { const f = getComputedStyle(e).filter; if (f && f !== 'none' && !/brightness|drop-shadow|invert|grayscale|saturate\(\.|blur/.test(f)) bad.push(e.id || e.className + ':' + f); } return { canvas: __infra.renderer.domElement.style.filter, post: __infra.gfx.post, bad: bad.slice(0, 5) }; });
  R.hud = { boxes: hudBoxes.map(b => b.s), baseline: base0, vivid: dv, filt };
  check(`${preset}: the HUD (${hudBoxes.map(b => b.s).join(', ')}) keeps its pixels with a look on (pixels changed: ${dv.join('/')} vs ${base0.join('/')} between two default pictures)`, hudBoxes.length >= 2 && dv.every((d, i) => d <= base0[i] + 20), JSON.stringify(R.hud));
  check(`${preset}: no CSS filter on the canvas while a composer draws`, filt.post && !filt.canvas, JSON.stringify(filt));
  // the colour's own GPU cost: the composer's last pass drawn 240 times at the full buffer size, its colour code on (uCg.w 1)
  // and off (0), alternated 4 times, each batch timed to a finished GPU (a 1-pixel read-back)
  R.passCost = await p.evaluate(async () => { const THREE = await import('/three.module.js'), C = await import('/gd-color.js'), I = __infra, r = I.renderer, P = I.gfx.passes.at(-1), gl = r.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
    const rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType }), px = new Uint8Array(4), keep = [...C.COLOR_U.uCg.value], vals = [.8, 1.1, 1.5]; const N = 240, res = { on: [], off: [] };
    const batch = on => { C.COLOR_U.uCg.value[0] = vals[0]; C.COLOR_U.uCg.value[1] = vals[1]; C.COLOR_U.uCg.value[2] = vals[2]; C.COLOR_U.uCg.value[3] = on ? 1 : 0; r.setRenderTarget(null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const t0 = performance.now(); for (let i = 0; i < N; i++) P.render(r, null, rt, 0, false); r.setRenderTarget(null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return (performance.now() - t0) / N; };
    batch(true); batch(false); for (let k = 0; k < 4; k++) { res.on.push(batch(true)); res.off.push(batch(false)); } C.COLOR_U.uCg.value.splice(0, 4, ...keep); rt.dispose();
    const med = a => [...a].sort((x, y) => x - y)[a.length >> 1]; return { size: [w, h], pass: P.constructor?.name, msOn: +med(res.on).toFixed(4), msOff: +med(res.off).toFixed(4), extraMs: +(med(res.on) - med(res.off)).toFixed(4) }; });
  console.log(`${preset} colour GPU cost: ${JSON.stringify(R.passCost)}`);
  check(`${preset}: the colour's GPU cost in the last pass at ${R.passCost.size.join(' × ')} is negligible (${R.passCost.extraMs} ms per frame; the whole pass ${R.passCost.msOff} ms)`, R.passCost.extraMs < .25, JSON.stringify(R.passCost));
  // frame rate: a non-default look (Vivid, Gamma 1.2) against the defaults, strafing and firing
  const run = async (secs = SECONDS) => { await p.evaluate(() => { __C.t = []; __C.last = 0; __C.on = true; }); const t0 = Date.now(); let k = 0;
    while (Date.now() - t0 < secs * 1000) { const key = k++ % 4 < 2 ? 'KeyA' : 'KeyD'; await p.keyboard.down(key); await p.mouse.move(W / 2, H / 2); await p.mouse.down(); await p.waitForTimeout(400); await p.mouse.up(); await p.keyboard.up(key); await p.waitForTimeout(200); }
    return p.evaluate(() => { __C.on = false; const t = __C.t.slice(10), s = [...t].sort((a, b) => a - b), q = k => +s[Math.min(s.length - 1, Math.floor(s.length * k))].toFixed(2), sum = t.reduce((a, b) => a + b, 0); return { t, frames: t.length, fps: +(t.length / (sum / 1000)).toFixed(1) }; }); };
  // (interleaved: colour on, defaults, colour on, defaults — half the time each, so a busy computer weighs on both alike)
  const colourOn = async () => { await p.evaluate(() => __infra.lab.campaignUI.panel('video')); await p.waitForTimeout(200); await p.evaluate(() => document.querySelector('#campaign-panel [data-clook=vivid]').click()); await p.waitForTimeout(150); await setUI('colorGamma', 1.2); await resume(); await p.waitForTimeout(500); };
  const colourOff = async () => { await p.evaluate(() => __infra.lab.campaignUI.panel('video')); await p.waitForTimeout(200); await p.evaluate(() => document.querySelector('#campaign-panel [data-clook=reset]').click()); await resume(); await p.waitForTimeout(500); };
  const parts = { on: [], off: [] }; let look = null;
  for (let k = 0; k < 2; k++) { await colourOn(); look ??= await p.evaluate(async () => { const C = await import('/gd-color.js'); return { u: [...C.COLOR_U.uCg.value], t: [...C.COLOR_U.uCgT.value] }; }); parts.on.push(await run(SECONDS / 2)); await colourOff(); parts.off.push(await run(SECONDS / 2)); }
  const merge = a => { const t = a.flatMap(x => x.t), s = [...t].sort((x, y) => x - y), q = k => +s[Math.min(s.length - 1, Math.floor(s.length * k))].toFixed(2), sum = t.reduce((x, y) => x + y, 0); return { frames: t.length, fps: +(t.length / (sum / 1000)).toFixed(1), p50: q(.5), p95: q(.95), p99: q(.99), over20: t.filter(x => x > 20).length }; };
  const fx = merge(parts.on), fd = merge(parts.off); R.perf = { colour: { ...fx, uniforms: look }, defaults: fd };
  R.perf.load = (await import('node:os')).loadavg().map(v => +v.toFixed(1)); console.log(`${preset} perf (load ${R.perf.load.join(' ')}) · colour on ${JSON.stringify(fx)} · defaults ${JSON.stringify(fd)}`);
  const busy = fd.fps < 58;   // (the defaults themselves under 60 in the same interleaved run: the computer is busy — other work on it — so the colour is held to the defaults' rate instead)
  check(`${preset}: holds 60 fps with a non-default colour (Vivid + Gamma 1.2): ${fx.fps} fps, p95 ${fx.p95} ms (defaults ${fd.fps} fps, p95 ${fd.p95} ms)${busy ? ' · BUSY computer: held to the defaults\' rate' : ''}`, (fx.fps >= 58 || (busy && fx.fps >= fd.fps - 1.5)) && look.u[3] === 1 && Math.abs(look.u[0] - 1 / 1.2) < 1e-6, JSON.stringify(R.perf));
  // pictures for the sheet (Medium, or the last preset)
  if (last) { await act({ type: 'restart' }); await p.waitForTimeout(1500); await resume(); await p.waitForTimeout(2500);
    for (const id of ['cs2', 'vivid', 'warm', 'night']) { await p.evaluate(() => __infra.lab.campaignUI.panel('video')); await p.waitForTimeout(150); await p.evaluate(id => document.querySelector(`#campaign-panel [data-clook=${id}]`).click(), id); await resume(); await p.waitForTimeout(700);
      const f = `${out}/${preset}-${id}.jpg`; await p.screenshot({ path: f, type: 'jpeg', quality: 88 }); shots[id] = f; }
    await p.evaluate(() => __infra.lab.campaignUI.panel('video')); await p.waitForTimeout(250); await p.evaluate(() => document.querySelector('#campaign-panel [data-clook=vivid]').click()); await p.waitForTimeout(400);
    await p.screenshot({ path: `${out}/${preset}-settings-vivid.jpg`, type: 'jpeg', quality: 88 }); shots.settings = `${out}/${preset}-settings-vivid.jpg`;
    // persistence: Vivid picked with its button above; reload — the preference, the uniforms and the button
    await p.reload(); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 120000 }); await p.waitForTimeout(1500);
    const per = await p.evaluate(async () => { const C = await import('/gd-color.js'), pr = JSON.parse(localStorage.getItem('infra-player-preferences') || '{}'); __infra.lab.campaignUI.panel('video'); await new Promise(r => setTimeout(r, 300));
      return { want: C.COLOR_LOOKS.vivid, saved: { g: pr.colorGamma, c: pr.colorContrast, s: pr.colorSaturation, t: pr.colorTemp }, u: [...C.COLOR_U.uCg.value], pressed: document.querySelector('#campaign-panel [data-clook=vivid]')?.getAttribute('aria-pressed'), slider: document.querySelector('#campaign-panel input[data-set=colorSaturation]')?.value, preview: document.querySelector('#campaign-panel .gd-color-preview')?.style.filter || '' }; });
    R.persist = per; check(`${preset}: the look persists after a reload (saved, live, its button and slider, the preview under the filter)`, per.saved.s === per.want.saturation && per.saved.c === per.want.contrast && per.u[3] === 1 && Math.abs(per.u[2] - per.want.saturation) < 1e-6 && per.pressed === 'true' && +per.slider === per.want.saturation && /gd-color-f/.test(per.preview), JSON.stringify(per));
    await p.evaluate(() => __infra.lab.campaignUI.panel('video')); await p.waitForTimeout(200); await p.evaluate(() => document.querySelector('#campaign-panel [data-clook=reset]').click()); }
  check(`${preset}: no page error`, !errs.length, errs.slice(0, 3).join(' | '));
  await ctx.close();
}
// the sheet: defaults (before) and three looks (after), labelled, as one JPEG
if (shots.cs2) { const pg = await bw.newPage(); const { readFileSync } = await import('node:fs'); const imgs = ['cs2', 'vivid', 'warm', 'night', 'settings'].filter(k => shots[k]).map(k => [k, 'data:image/jpeg;base64,' + readFileSync(shots[k]).toString('base64')]);
  const b64 = await pg.evaluate(async imgs => { const names = { cs2: 'BEFORE · CS2 default (today\'s picture)', vivid: 'Vivid', warm: 'Warm', night: 'Night-friendly', settings: 'Settings → Video → Colour (Vivid)' }, cw = 1100, ch = Math.round(cw * 956 / 1470), cols = 2, rows = Math.ceil(imgs.length / cols), c = new OffscreenCanvas(cw * cols, (ch + 34) * rows), x = c.getContext('2d'); x.fillStyle = '#111'; x.fillRect(0, 0, c.width, c.height);
    for (let i = 0; i < imgs.length; i++) { const im = new Image(); im.src = imgs[i][1]; await im.decode(); const X = (i % cols) * cw, Y = Math.floor(i / cols) * (ch + 34); x.drawImage(im, X, Y + 34, cw, ch); x.fillStyle = '#fff'; x.font = '600 20px system-ui'; x.fillText(names[imgs[i][0]] || imgs[i][0], X + 10, Y + 24); }
    const bl = await c.convertToBlob({ type: 'image/jpeg', quality: .85 }); const a = new Uint8Array(await bl.arrayBuffer()); let s = ''; for (let i = 0; i < a.length; i += 32768) s += String.fromCharCode(...a.subarray(i, i + 32768)); return btoa(s); }, imgs);
  writeFileSync(out + '/sheet.jpg', Buffer.from(b64, 'base64')); console.log('sheet: ' + out + '/sheet.jpg'); await pg.close(); }
} catch (e) { check('ran', false, e?.stack || e); }
writeFileSync(out + '/report.json', JSON.stringify(report, null, 1));
await bw.close().catch(() => {}); quit();
console.log(ok === n ? `PASS: gd-color-e2e · ${n} checks` : `FAIL: gd-color-e2e · ${n - ok} of ${n} checks`); process.exit(ok === n ? 0 : 1);
