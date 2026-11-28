// 1.9.4 check of 1.9.3's Inferno fountain (64203bc, 2ae5f24) as a player sees it, with the app's imported CS2 maps and
// assets (GD_MAPS_DIR, GD_ASSETS_DIR): a hosted practice room, freeze 0, no bots, one preset per run. On Inferno, three
// views of the fountain — from its rim looking down, from across B site (~15 m), from far (18–35 m: the nearest-to-35 m spot on the ground where the basin's rim
// leaves at least 40 px of water in view) — all at a standing player's eye on the ground there — and for each:
//   moves:   the share of the fountain's pixels that change over 0.5 s (> 6 levels), and their mean change;
//   jitter:  frame to frame (two drawn frames in a row, read back right after each render) against 0.5 s apart — smooth
//            ripples change a little each frame and more over 0.5 s (ratio < .6); a shimmer / flicker changes as much
//            in one frame as in thirty;
//   tiling:  the fountain's luminance against itself shifted by every offset up to 40 % of its size: no offset but zero
//            matches it (normalised correlation < .9 — a repeating tile would);
//   floor:   gd-water-fx.js waterFill's extra opaque floor under the fountain (water_fill_floor) painted magenta for one
//            frame: how many of the fountain's pixels show it (0: hidden under CS2's own basin);
//   cost:    the frame's render time with a forced sync (render + a 1-pixel readPixels: CPU submit + GPU), median of 90.
// map=ancient|anubis|nuke: their water instead (one view, the largest single water box; a camera held over the water's height
// where no ground spot sees it) — with time frozen (uTime held at 7 s) the
// frame is written out so two versions can be compared pixel for pixel (other maps' water unchanged).
// Pictures (crops of the fountain, both frames) and a JSON report per run in <out>.
//   node tests/browser/gd-water-fountain-check.mjs <repo-root> <out-dir> [preset=Low] [map=inferno] [tag=after] [views=rim,bsite,far] [shots=1: a picture of every spot tried]
// (one view a run keeps each run under the shared browser lock's 5 minutes)
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import { mkdtempSync, mkdirSync, existsSync, writeFileSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root = '.', out = path.join(os.tmpdir(), 'gd-fountain-check'), ...rest] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const opt = Object.fromEntries(rest.map(a => a.split('='))), PRESET = opt.preset || 'Low', MAP = opt.map || 'inferno', TAG = opt.tag || 'after';
const APP = path.join(os.homedir(), 'Library/Application Support/Global Defensive');
const MAPS = process.env.GD_MAPS_DIR || path.join(APP, 'maps'), ASSETS = process.env.GD_ASSETS_DIR || path.join(APP, 'assets');
if (!existsSync(path.join(MAPS, MAP + '.bsp'))) { console.log('SKIP: no imported ' + MAP + ' map in ' + MAPS); process.exit(0); }
const server = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'GDFNC1', HOST_KEY: 'k', GD_DATA_DIR: mkdtempSync(path.join(os.tmpdir(), 'gd-fnc-data-')), CAMPAIGN_SAVE: path.join(mkdtempSync(path.join(os.tmpdir(), 'gd-fnc-')), 's.json'), GD_ASSETS_DIR: ASSETS, GD_MAPS_DIR: MAPS }, stdio: ['ignore', 'pipe', 'pipe'] });
process.on('exit', () => { try { server.kill(); } catch {} });
const base = await new Promise((r, j) => { const t = setTimeout(() => j(Error('no server')), 120000); server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) { clearTimeout(t); r('http://127.0.0.1:' + m[1]); } }); });
let ok = 0, n = 0; const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 400) : '')); }; const errs = [];
const bw = await chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: false, args: ['--mute-audio', '--use-angle=metal', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows'] });
const report = { map: MAP, preset: PRESET, tag: TAG, views: {} };
try {
  const p = await (await bw.newContext({ viewport: { width: 1200, height: 750 } })).newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
  await p.addInitScript(P => { localStorage.setItem('infra-face', 'smile'); localStorage.setItem('infra-name', 'Fountain'); localStorage.setItem('infra-face-name', 'Fountain'); localStorage.setItem('infra-player-preferences', JSON.stringify({ graphics: P, gdPreset: P })); }, PRESET);
  await p.goto(base + '/', { waitUntil: 'domcontentloaded', timeout: 120000 }); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 120000 }); await p.waitForTimeout(1000);
  await p.evaluate(() => document.querySelector('[data-start=arena]').click()); await p.waitForSelector('#ss-ar-kind'); await p.selectOption('#ss-ar-kind', 'practice'); await p.waitForTimeout(200); await p.selectOption('#ss-ar-map', MAP); await p.selectOption('#ss-ar-bots', '0').catch(() => {});
  await p.evaluate(() => document.getElementById('ss-ar-host').click());
  await p.waitForFunction(m => document.getElementById('ar-load')?.hidden !== false && __infra.lab.arenaScene?.map === m && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), MAP, { timeout: 300000 });
  await p.evaluate(() => __infra.lab.lan?.act?.({ type: 'arena', action: { type: 'settings', freeze: 0 } }).catch(() => {}));
  await p.evaluate(() => { const e = document.getElementById('start-screen'); if (e && !e.hidden) e.hidden = true; __infra.lab.campaignUI?.close?.(); try { __infra.lab.arenaUI?.buy?.(false); } catch {} const cv = __infra.renderer.domElement; Object.defineProperty(document, 'pointerLockElement', { configurable: true, get: () => cv }); __infra.lab.enter(); });
  await p.waitForTimeout(3000);
  const info = await p.evaluate(async () => ({ tris: __infra.renderer.info.render.triangles, preset: (await import('/gd-preset.js')).gdPresetNow?.()?.base, ratio: __infra.renderer.getPixelRatio() }));
  report.info = info; check(`the imported CS2 ${MAP} is loaded (${(info.tris / 1e6).toFixed(2)} M triangles a frame, preset ${info.preset})`, info.tris > 2e5, JSON.stringify(info));
  // the meter and the frame grabber: after the game's render, a forced sync (cost) and, when asked, the fountain's rectangle read back (two frames in a row)
  await p.evaluate(() => { const I = __infra, g = I.gfx, r = I.renderer, gl = r.getContext(), px = new Uint8Array(4), f = g.render, M = globalThis.__M = { on: false, cost: [], grab: null, frames: [] };
    g.render = function () { if (M.pin) { I.camera.position.set(M.pin[0], M.pin[1], M.pin[2]); I.camera.lookAt(M.pin[3], M.pin[4], M.pin[5]); I.camera.updateMatrixWorld(); } const t0 = performance.now(); f.apply(this, arguments); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const t1 = performance.now(); if (M.on) M.cost.push(t1 - t0);
      if (M.grab && M.frames.length < M.grab.n) { const G = M.grab, b = new Uint8Array(G.w * G.h * 4); gl.readPixels(G.x, G.y, G.w, G.h, gl.RGBA, gl.UNSIGNED_BYTE, b); M.frames.push(b); } }; });
  // The fountain (Inferno: its 13 func_water boxes joined) or another map's largest pool: its box, middle, surface.
  const pool = await p.evaluate(one => { const W = __infra.lab.arenaScene.water; if (!W?.n) return null; const b = W.b; const order = Array.from({ length: W.n }, (_, i) => i).sort((i, j) => (b[j * 6 + 1] - b[j * 6]) * (b[j * 6 + 3] - b[j * 6 + 2]) - (b[i * 6 + 1] - b[i * 6]) * (b[i * 6 + 3] - b[i * 6 + 2]));
    const big = order[0]; let x0 = b[big * 6], x1 = b[big * 6 + 1], z0 = b[big * 6 + 2], z1 = b[big * 6 + 3]; const top = b[big * 6 + 5], used = new Set([big]);
    for (let grew = !one; grew;) { grew = false; for (let i = 0; i < W.n; i++) { const o = i * 6; if (used.has(i) || Math.abs(b[o + 5] - top) > .2 || b[o] > x1 + .5 || b[o + 1] < x0 - .5 || b[o + 2] > z1 + .5 || b[o + 3] < z0 - .5) continue; used.add(i); grew = true; x0 = Math.min(x0, b[o]); x1 = Math.max(x1, b[o + 1]); z0 = Math.min(z0, b[o + 2]); z1 = Math.max(z1, b[o + 3]); } }
    return { x0, x1, z0, z1, top, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, r: Math.max(x1 - x0, z1 - z0) / 2, rmin: Math.min(x1 - x0, z1 - z0) / 2, boxes: used.size }; }, MAP !== 'inferno');   // (another map: its largest single box — joined, a map's boxes of one height span half the map)
  // every water box and every mesh drawn as water (its world bounds, game units): what else is water on this map
  report.allWater = await p.evaluate(async () => { const THREE = await import('/three.module.js'), W = __infra.lab.arenaScene.water, b = W.b, boxes = []; for (let i = 0; i < W.n; i++) boxes.push(Array.from(b.slice(i * 6, i * 6 + 6), x => +x.toFixed(1)));
    const meshes = []; __infra.scene.traverse(o => { if (o.isMesh && (o.userData?.water || o.userData?.waterFill)) { const bb = new THREE.Box3().setFromObject(o); meshes.push({ name: o.material?.name, fill: !!o.userData.waterFill, visible: o.visible, min: bb.min.toArray().map(x => +x.toFixed(1)), max: bb.max.toArray().map(x => +x.toFixed(1)), tris: (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3 }); } });
    return { boxes, meshes }; });
  console.log('INFO water: ' + JSON.stringify(report.allWater).slice(0, 1500));
  report.pool = pool; check('the water boxes are there', !!pool, JSON.stringify(pool)); if (!pool) throw Error('no water');
  const HU = 2.54 / 16.5, EYE = 64 * HU;
  // A spot (dist from the middle, eye height above the ground found there) with a clear line to the water surface.
  const spots = (dist, ups, hover = false) => p.evaluate(async ({ v, dist, ups, EYE, hover }) => { const all = []; const THREE = await import('/three.module.js'), rc = new THREE.Raycaster(), meshes = []; __infra.scene.traverse(o => { if (o.isMesh && o.visible !== false && !o.userData?.waterFill) meshes.push(o); });
    for (const up of ups) for (let a = 0; a < 24; a++) { const ang = a * Math.PI / 12, ex = v.cx + Math.cos(ang) * dist, ez = v.cz + Math.sin(ang) * dist;
      rc.set(new THREE.Vector3(ex, v.top + 400 * .154, ez), new THREE.Vector3(0, -1, 0)); rc.far = 800 * .154; const gh = rc.intersectObjects(meshes, false).find(h => !h.object.userData?.water && !/water|fountain/i.test(h.object.material?.name || '')); if (!gh && !hover) continue;
      const ey = hover ? v.top + EYE + up : gh.point.y + EYE + up; if (ey < v.top + 1) continue; const tx = v.cx + Math.cos(ang) * v.rmin * .3, tz = v.cz + Math.sin(ang) * v.rmin * .3, e = new THREE.Vector3(ex, ey, ez), t = new THREE.Vector3(tx, v.top, tz), d = t.clone().sub(e), L = d.length();
      rc.set(e, d.normalize()); rc.far = L + 20; const h = rc.intersectObjects(meshes, false)[0];
      if (h && (h.object.userData?.water || /water|fountain/i.test(h.object.material?.name || '')) && Math.abs(h.point.y - v.top) < 3 && h.point.x > v.x0 - 1 && h.point.x < v.x1 + 1 && h.point.z > v.z0 - 1 && h.point.z < v.z1 + 1) all.push({ ex, ey, ez, tx, tz, up, ground: gh ? +gh.point.y.toFixed(2) : null, ang: +(ang * 57.3).toFixed(0), down: +(Math.atan2(ey - v.top, Math.hypot(ex - tx, ez - tz)) * 57.3).toFixed(1), hit: h.object.material?.name || '' }); }
    return all; }, { v: pool, dist, ups, EYE, hover });
  // (name, distance, heights over the ground there (the game drops a player held higher onto the floor: a spot where it moved
  // the camera is skipped) — from far at
  // eye height the basin's rim hides most of the water, as in CS2; the water must show in at least 150 of the view's pixels, from far 40)
  const VIEWS = (MAP === 'inferno' ? [['rim', pool.r * 1.15, [0]], ['bsite', 92, [0]], ['far', [210, 170, 140, 110], [0]]] : [['pool', [pool.rmin * 1.6 + 6, 30, 60, pool.r * 1.6 + 6], [4, 12]]]).filter(([v]) => !opt.views || opt.views.split(',').includes(v));
  const crop = async (file, R) => p.screenshot({ path: file, clip: { x: R.x0, y: R.y0, width: Math.max(8, R.x1 - R.x0), height: Math.max(8, R.y1 - R.y0) } });
  // the water's own pixels in that rectangle: a frame with the water meshes drawn magenta (opaque, depth-tested) marks them; then the floor's
  const mask = async (which, R) => p.evaluate(async ([R, which]) => { const THREE = await import('/three.module.js'), M = __M, ms = []; __infra.scene.traverse(o => { if (o.isMesh && (which === 'water' ? o.userData?.water || /^inferno_fountain/.test(o.material?.name || '') && !o.userData?.waterFill : o.material?.name === 'water_fill_floor')) ms.push(o); });
    if (!ms.length) { if (which === 'water') globalThis.__mask = null; return { n: 0, of: 0, meshes: 0 }; } const mag = new THREE.MeshBasicMaterial({ color: 0xff00ff, fog: false, toneMapped: false, side: THREE.DoubleSide }), keep = ms.map(o => [o, o.material, o.renderOrder]);
    for (const o of ms) { o.material = mag; o.renderOrder = 1e6; }
    const dpr = __infra.renderer.getPixelRatio(), G = { x: Math.round(R.x0 * dpr), y: Math.round((R.H - R.y1) * dpr), w: Math.max(1, Math.round((R.x1 - R.x0) * dpr)), h: Math.max(1, Math.round((R.y1 - R.y0) * dpr)), n: 1 };
    M.frames = []; M.grab = G; for (let i = 0; i < 60 && M.frames.length < 1; i++) await new Promise(r => requestAnimationFrame(r)); M.grab = null; for (const [o, m, ro] of keep) { o.material = m; o.renderOrder = ro; } mag.dispose();
    const b = M.frames[0], out = new Uint8Array(G.w * G.h), at = []; let k = 0; for (let i = 0; i < G.w * G.h; i++) if (b[i * 4] > 200 && b[i * 4 + 1] < 60 && b[i * 4 + 2] > 200) { out[i] = 1; k++; if (at.length < 12) at.push([Math.round(R.x0 + (i % G.w) / dpr), Math.round(R.y1 - Math.floor(i / G.w) / dpr)]); }
    if (which === 'water') globalThis.__mask = out; return { n: k, of: G.w * G.h, meshes: ms.length, ...(which === 'floor' ? { at } : {}) }; }, [R, which]);
  for (const [name, dist, ups] of VIEWS) {
    const cands = []; for (const d of [].concat(dist)) { cands.push(...await spots(d, ups)); if (MAP !== 'inferno' && !cands.length) cands.push(...await spots(d, [8, 24, 48], true)); if (MAP !== 'inferno' && cands.length) break; }   // (another map's pool: only a frame to compare two versions by — a camera held over the water's height will do)   // (far: ~35 m first, then nearer — the basin's rim hides the water from most far spots, as in CS2)
    const minPx = Math.round((name === 'far' ? 40 : 150) * Math.max(.5, await p.evaluate(() => __infra.renderer.getPixelRatio())) ** 2);   // (150 px at full resolution, from far 40: Low draws at 0.8)
    let v = null, R = null, wm = null; report.views[name] = { tried: cands.length };
    // the water's rectangle on screen: the pool's top corners projected (a window round the aimed point when it is larger than the screen)
    const rectOf = v => p.evaluate(async ([P0, v]) => { const THREE = await import('/three.module.js'), cam = __infra.camera, cv = __infra.renderer.domElement, W = cv.clientWidth, H = cv.clientHeight, P = new THREE.Vector3(); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, behind = false;
      for (const [x, z] of [[P0.x0, P0.z0], [P0.x1, P0.z0], [P0.x0, P0.z1], [P0.x1, P0.z1]]) { P.set(x, P0.top, z).project(cam); if (P.z > 1) behind = true; const sx = (P.x + 1) / 2 * W, sy = (1 - P.y) / 2 * H; x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy); }
      if (behind || x1 - x0 > W * .9 || y1 - y0 > H * .9) { P.set(v.tx, P0.top, v.tz).project(cam); const sx = (P.x + 1) / 2 * W, sy = (1 - P.y) / 2 * H; x0 = sx - 160; x1 = sx + 160; y0 = sy - 90; y1 = sy + 90; }
      const sx = (x1 - x0) * .12, sy = (y1 - y0) * .12; return { x0: Math.round(Math.max(0, x0 + sx)), x1: Math.round(Math.min(W, x1 - sx)), y0: Math.round(Math.max(0, y0 + sy)), y1: Math.round(Math.min(H, y1 - sy)), W, H }; }, [pool, v]);
    for (const c of cands.slice(0, 40)) { await p.evaluate(([v, top, pin]) => { __infra.lab.look(v.ex, v.ez, v.tx, top, v.tz, v.ey); __M.pin = pin ? [v.ex, v.ey, v.ez, v.tx, top, v.tz] : null; }, [c, pool.top, MAP !== 'inferno']);   // (another map: the camera held there — a frame to compare, not a player) await p.waitForTimeout(500);
      const cam = await p.evaluate(() => __infra.camera.position.toArray()); if (MAP === 'inferno' && Math.hypot(cam[0] - c.ex, cam[1] - c.ey, cam[2] - c.ez) > 1) { (report.views[name].moved ||= []).push([c.ang, +Math.hypot(c.ex - pool.cx, c.ez - pool.cz).toFixed(0), cam.map(x => +x.toFixed(1))]); continue; }   // (the game put the player elsewhere — fallen off a ledge: not this spot)
      const r = await rectOf(c), m = await mask('water', r); (report.views[name].seen ||= []).push([c.ang, c.up, +Math.hypot(c.ex - pool.cx, c.ez - pool.cz).toFixed(0), m.n]); if (opt.shots) { await p.screenshot({ path: path.join(out, `${MAP}-${PRESET}-${TAG}-${name}-try${report.views[name].seen.length}.jpg`), type: 'jpeg', quality: 80 }); console.log('DEBUG ' + JSON.stringify(c) + ' ' + JSON.stringify(await p.evaluate(() => { const r = []; __infra.scene.traverse(o => { if (o.isMesh && (o.userData?.water || /fountain/.test(o.material?.name || ''))) r.push({ n: o.material?.name, vis: o.visible, dr: [o.geometry.drawRange.start, o.geometry.drawRange.count], tile: !!o.userData.tile, obr: !!o.onBeforeRender && String(o.onBeforeRender).slice(0, 60), layers: o.layers.mask, fc: o.frustumCulled }); }); return { cam: __infra.camera.position.toArray().map(x => +x.toFixed(1)), r }; }))); } if (m.n >= minPx || TAG === 'base') { v = c; R = r; wm = m; break; } }   // (the version before: the first spot, as found the same for both — its numbers, frame cost first, even where it draws the fountain as no water)
    report.views[name].spot = v;
    if (!v) { check(`${name}: a spot ~${([].concat(dist)[0] * 16.5 / 100).toFixed(0)} m from the water that sees it (${cands.length} tried; ≥ ${minPx} water px needed)`, false, 'seen [ang, up, dist, px]: ' + JSON.stringify(report.views[name].seen || [])); continue; }
    await p.waitForTimeout(1300); await mask('water', R);
    report.views[name].rect = R;
    // two frames in a row, then one 0.5 s later (time running), inside the water's own pixels
    const grab = await p.evaluate(async R => { const M = __M, dpr = __infra.renderer.getPixelRatio(), G = { x: Math.round(R.x0 * dpr), y: Math.round((R.H - R.y1) * dpr), w: Math.max(1, Math.round((R.x1 - R.x0) * dpr)), h: Math.max(1, Math.round((R.y1 - R.y0) * dpr)), n: 2 }, mk = globalThis.__mask?.length === G.w * G.h ? globalThis.__mask : new Uint8Array(G.w * G.h);
      const two = async () => { M.frames = []; M.grab = G; for (let i = 0; i < 60 && M.frames.length < 2; i++) await new Promise(r => requestAnimationFrame(r)); M.grab = null; return M.frames; };
      const [a, b] = await two(); await new Promise(r => setTimeout(r, 500)); const [c] = await two();
      const d = (A, B) => { let s = 0, ch = 0, k = 0; for (let i = 0; i < G.w * G.h; i++) { if (!mk[i]) continue; const o = i * 4, dm = Math.max(Math.abs(A[o] - B[o]), Math.abs(A[o + 1] - B[o + 1]), Math.abs(A[o + 2] - B[o + 2])); s += (Math.abs(A[o] - B[o]) + Math.abs(A[o + 1] - B[o + 1]) + Math.abs(A[o + 2] - B[o + 2])) / 3; if (dm > 6) ch++; k++; } return { mean: +(s / Math.max(1, k)).toFixed(3), changed: +(100 * ch / Math.max(1, k)).toFixed(2), px: k }; };
      // tiling: luminance of the water pixels, normalised correlation with itself shifted (dx, dy) — the best over shifts 8 px … 40 %
      const L = new Float32Array(G.w * G.h); for (let i = 0; i < L.length; i++) L[i] = .3 * a[i * 4] + .59 * a[i * 4 + 1] + .11 * a[i * 4 + 2];
      let best = { c: -1 }; const step = Math.max(2, Math.round(Math.min(G.w, G.h) / 60));
      for (let dy = 0; dy <= G.h * .4; dy += step) for (let dx = -Math.round(G.w * .4); dx <= G.w * .4; dx += step) { if (Math.hypot(dx, dy) < Math.max(8 * dpr, .12 * Math.min(G.w, G.h))) continue;   /* (a near shift matches any smooth picture: a tile repeats farther) */ let sa = 0, sb = 0, sab = 0, saa = 0, sbb = 0, k = 0;
        for (let y = 0; y + dy < G.h; y += 2) for (let x = Math.max(0, -dx); x < G.w && x + dx < G.w; x += 2) { const i = y * G.w + x, j = (y + dy) * G.w + x + dx; if (!mk[i] || !mk[j]) continue; const u = L[i], w = L[j]; sa += u; sb += w; sab += u * w; saa += u * u; sbb += w * w; k++; }
        if (k < 400) continue; const cv = sab / k - sa / k * sb / k, va = saa / k - (sa / k) ** 2, vb = sbb / k - (sb / k) ** 2, c = cv / Math.sqrt(Math.max(1e-6, va * vb)); if (c > best.c) best = { c: +c.toFixed(3), dx, dy, k }; }
      return { frame: d(a, b), half: d(a, c), tile: best, px: G.w * G.h }; }, R);
    const fl = await mask('floor', R);
    // the frame's cost here: 90 frames, render + sync
    const cost = await p.evaluate(async () => { const M = __M; M.cost = []; M.on = true; for (let i = 0; i < 400 && M.cost.length < 90; i++) await new Promise(r => requestAnimationFrame(r)); M.on = false; const c = M.cost.slice().sort((a, b) => a - b); return { med: +c[c.length >> 1].toFixed(2), p90: +c[Math.floor(c.length * .9)].toFixed(2), n: c.length, calls: __infra.renderer.info.render.calls, tris: __infra.renderer.info.render.triangles }; });
    // what the fountain itself costs here, in the same page: 6 rounds of 60 frames each, as drawn against the fountain drawn
    // as 1.9.2 drew it (a plain sheet) and no extra floor — the difference of the medians (ms; noise across rounds: their spread)
    const ab = MAP !== 'inferno' || TAG === 'base' ? null : await p.evaluate(async () => { const THREE = await import('/three.module.js'), M = __M, wm = [], fl = []; __infra.scene.traverse(o => { if (!o.isMesh) return; if (o.material?.name === 'water_fill_floor') fl.push(o); else if (o.userData?.water) wm.push(o); });
      const plain = new THREE.MeshBasicMaterial({ color: 0xdddddd }), keep = wm.map(o => [o, o.material]), med = a => { const c = a.slice().sort((x, y) => x - y); return c[c.length >> 1]; };
      const round = async on => { for (const [o, m] of keep) o.material = on ? m : plain; for (const o of fl) o.visible = on; for (let i = 0; i < 10; i++) await new Promise(r => requestAnimationFrame(r)); M.cost = []; M.on = true; for (let i = 0; i < 300 && M.cost.length < 60; i++) await new Promise(r => requestAnimationFrame(r)); M.on = false; return med(M.cost); };
      const A = [], B = []; for (let k = 0; k < 6; k++) { A.push(await round(true)); B.push(await round(false)); } for (const [o, m] of keep) o.material = m; for (const o of fl) o.visible = true; plain.dispose();
      const r2 = x => +x.toFixed(2); return { water: A.map(r2), plain: B.map(r2), diff: r2(med(A) - med(B)), spread: r2(Math.max(...B) - Math.min(...B)) }; });
    report.views[name] = { ...report.views[name], rect: R, water: wm, ...grab, floor: fl, cost, ab };
    if (ab) console.log(`INFO ${MAP} ${PRESET} ${name}: the fountain's cost here ${ab.diff} ms a frame (as drawn ${JSON.stringify(ab.water)} · plain ${JSON.stringify(ab.plain)}; plain's own spread ${ab.spread} ms)`);
    const ratio = grab.half.mean > 0 ? grab.frame.mean / grab.half.mean : 9;
    console.log(`RESULT ${MAP} ${PRESET} ${TAG} ${name}: ${(v.ex - pool.cx).toFixed(0)},${(v.ez - pool.cz).toFixed(0)} (${(Math.hypot(v.ex - pool.cx, v.ez - pool.cz) * 16.5 / 100).toFixed(1)} m) down ${v.down}° · water ${wm.n} px · 0.5 s: ${grab.half.changed}% (mean ${grab.half.mean}) · one frame: ${grab.frame.changed}% (mean ${grab.frame.mean}, ratio ${ratio.toFixed(2)}) · tile ${JSON.stringify(grab.tile)} · floor seen ${fl.n} px (${fl.meshes} meshes) · cost ${cost.med} ms (p90 ${cost.p90}, ${cost.calls} calls)`);
    const fa = path.join(out, `${MAP}-${PRESET}-${TAG}-${name}-a.png`), fb = path.join(out, `${MAP}-${PRESET}-${TAG}-${name}-full.jpg`); await crop(fa, R); await p.screenshot({ path: fb, type: 'jpeg', quality: 85 });
    if (TAG === 'base') continue;   // (the version before: its numbers only)
    check(`${PRESET} ${name}: the water shows (${wm.n} of its rectangle's pixels)`, wm.n >= minPx, JSON.stringify(wm));
    if (MAP === 'inferno') {
      check(`${PRESET} ${name}: it moves like water (over 0.5 s ${grab.half.changed}% of its pixels change)`, grab.half.changed > 3 && grab.half.mean > .4, JSON.stringify(grab.half));
      check(`${PRESET} ${name}: no jitter (one frame changes ${grab.frame.mean} against ${grab.half.mean} over 0.5 s: ratio ${ratio.toFixed(2)} < .6)`, ratio < .6, JSON.stringify(grab.frame));
      check(`${PRESET} ${name}: no tiling (best self-match off zero ${grab.tile.c} < .9)`, grab.tile.c < .9, JSON.stringify(grab.tile));
      // (it is drawn in the water's own colour just under the basin's bed: a pixel of it in a seam of CS2's basin reads as water)
      check(`${PRESET} ${name}: the extra water_fill_floor hardly shows (${fl.n} px: at most a seam, ≤ 0.1 % of the water's ${wm.n})`, fl.n <= Math.max(2, wm.n * .001), JSON.stringify(fl));
      if (ab) check(`${PRESET} ${name}: the moving fountain costs no more than the noise (${ab.diff} ms a frame against the plain sheet; spread ${ab.spread} ms)`, ab.diff <= Math.max(.5, ab.spread), JSON.stringify(ab)); } }
  if (MAP !== 'inferno') {   // time held: the frame of this version, to compare with another's
    await p.evaluate(() => { __infra.scene.traverse(o => { const u = o.isMesh && o.userData?.water && o.material?.uniforms?.uTime; if (u && !u.__held) { Object.defineProperty(u, 'value', { get: () => 7, set() {}, configurable: true }); u.__held = true; } }); });
    const v = report.views.pool?.spot; if (v) { await p.evaluate(([v, top]) => { __infra.lab.look(v.ex, v.ez, v.tx, top, v.tz, v.ey); __M.pin = [v.ex, v.ey, v.ez, v.tx, top, v.tz]; const cv = __infra.renderer.domElement; for (const e of document.querySelectorAll('body *')) if (!e.contains(cv) && !cv.contains(e)) e.style.visibility = 'hidden'; }, [v, pool.top]); /* (only the 3D frame: the versions' menus and HUD differ) */ await p.waitForTimeout(1500); await p.screenshot({ path: path.join(out, `${MAP}-${PRESET}-${TAG}-held.png`) }); } }
  check('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
} catch (e) { check('the run finished', false, (e.stack || e.message) + ' · page errors: ' + errs.slice(0, 3).join(' | ')); }
finally { writeFileSync(path.join(out, `${MAP}-${PRESET}-${TAG}${opt.views ? '-' + opt.views.replace(/,/g, '_') : ''}.json`), JSON.stringify(report, null, 1)); await bw.close().catch(() => {}); server.kill(); }
console.log(`${ok}/${n} fountain checks passed (${MAP}, ${PRESET}, ${TAG})`); process.exit(ok === n ? 0 : 1);
