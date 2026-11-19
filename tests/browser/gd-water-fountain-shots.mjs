// Inferno's fountain in a real browser (the owner: "on inferno fountain's water is like frozen, fix that"): a hosted
// practice room on the imported CS2 Inferno, freeze time 0, no bots; the camera looks down at the fountain (CS2's
// func_water boxes there: dist/cs-maps/cs2-water.js, surface 186.5 HU) from beside it; two screenshots 1 s apart and the
// pixel change between them inside the fountain's own rectangle on screen. Frozen water changes ~0 pixels; CS2's
// csgo_water_fancy fountain moves. Also: the meshes over the fountain are CS2's water shading (cs2-render.js
// cs2WaterMaterial: a ShaderMaterial whose uTime advances), and the rest of the frame (a still view) as the control.
//   node tests/browser/gd-water-fountain-shots.mjs <repo-root> <out-dir> [preset=Low] [map=inferno] [tag=after]
// (one muted browser; GD_ASSETS_DIR / GD_MAPS_DIR: the app's imported CS2 assets and maps, as the game reads them)
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import { mkdtempSync, mkdirSync, existsSync, writeFileSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { readPNG } from '../../tools/maps/png.mjs';
const [root = '.', out = path.join(os.tmpdir(), 'gd-fountain'), ...rest] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const opt = Object.fromEntries(rest.map(a => a.split('='))), PRESET = opt.preset || 'Low', MAP = opt.map || 'inferno', TAG = opt.tag || 'after';
const APP = path.join(os.homedir(), 'Library/Application Support/Global Defensive');
const MAPS = process.env.GD_MAPS_DIR || path.join(APP, 'maps'), ASSETS = process.env.GD_ASSETS_DIR || path.join(APP, 'assets');
if (!existsSync(path.join(MAPS, MAP + '.bsp'))) { console.log('SKIP: no imported ' + MAP + ' map in ' + MAPS); process.exit(0); }
const server = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'GDFNT1', HOST_KEY: 'k', GD_DATA_DIR: mkdtempSync(path.join(os.tmpdir(), 'gd-fnt-data-')), CAMPAIGN_SAVE: path.join(mkdtempSync(path.join(os.tmpdir(), 'gd-fnt-')), 's.json'), GD_ASSETS_DIR: ASSETS, GD_MAPS_DIR: MAPS }, stdio: ['ignore', 'pipe', 'pipe'] });
process.on('exit', () => { try { server.kill(); } catch {} });
const base = await new Promise((r, j) => { const t = setTimeout(() => j(Error('no server')), 120000); server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) { clearTimeout(t); r('http://127.0.0.1:' + m[1]); } }); });
let ok = 0, n = 0; const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 400) : '')); }; const errs = [];
const bw = await chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--mute-audio', '--use-angle=metal', '--autoplay-policy=no-user-gesture-required'] });
const report = { map: MAP, preset: PRESET, tag: TAG };
// The mean change (0–255 per channel) and the share of pixels changed by more than 6 levels in a rectangle of two PNGs.
function diff(fa, fb, R) { const A = readPNG(fa), B = readPNG(fb); let s = 0, ch = 0, k = 0;
  for (let y = Math.max(0, R.y0); y < Math.min(A.height, R.y1); y++) for (let x = Math.max(0, R.x0); x < Math.min(A.width, R.x1); x++) { const a = A.px(x, y), b = B.px(x, y), d = Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2])); s += (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2])) / 3; if (d > 6) ch++; k++; }
  return { mean: +(s / Math.max(1, k)).toFixed(3), changed: +(100 * ch / Math.max(1, k)).toFixed(2), px: k }; }
try {
  const p = await (await bw.newContext({ viewport: { width: 1200, height: 750 } })).newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
  await p.addInitScript(P => { localStorage.setItem('infra-face', 'smile'); localStorage.setItem('infra-name', 'Fountain'); localStorage.setItem('infra-face-name', 'Fountain'); localStorage.setItem('infra-player-preferences', JSON.stringify({ graphics: P, gdPreset: P })); }, PRESET);
  await p.goto(base + '/', { waitUntil: 'domcontentloaded', timeout: 120000 }); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 120000 }); await p.waitForTimeout(1000);
  await p.evaluate(() => document.querySelector('[data-start=arena]').click()); await p.waitForSelector('#ss-ar-kind'); await p.selectOption('#ss-ar-kind', 'practice'); await p.waitForTimeout(200); await p.selectOption('#ss-ar-map', MAP); await p.selectOption('#ss-ar-bots', '0').catch(() => {});
  await p.evaluate(() => document.getElementById('ss-ar-host').click());
  await p.waitForFunction(m => document.getElementById('ar-load')?.hidden !== false && __infra.lab.arenaScene?.map === m && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), MAP, { timeout: 300000 });
  await p.evaluate(() => __infra.lab.lan?.act?.({ type: 'arena', action: { type: 'settings', freeze: 0 } }).catch(() => {}));
  await p.evaluate(() => { const e = document.getElementById('start-screen'); if (e && !e.hidden) e.hidden = true; __infra.lab.campaignUI?.close?.(); try { __infra.lab.arenaUI?.buy?.(false); } catch {} const cv = __infra.renderer.domElement; Object.defineProperty(document, 'pointerLockElement', { configurable: true, get: () => cv }); __infra.lab.enter(); });
  await p.waitForTimeout(2500);
  const info = await p.evaluate(async () => ({ tris: __infra.renderer.info.render.triangles, preset: (await import('/gd-preset.js')).gdPresetNow?.()?.base }));
  report.info = info; check(`the imported CS2 ${MAP} is loaded (${(info.tris / 1e6).toFixed(2)} M triangles a frame, preset ${info.preset})`, info.tris > 2e5, JSON.stringify(info));
  // The pool: the func_water boxes (game units) joined to the largest one at its surface (Inferno: the fountain's 13; on
  // the other maps one pool of their many), a spot beside it with a clear line to the water.
  const view = await p.evaluate(async () => { const THREE = await import('/three.module.js'), W = __infra.lab.arenaScene.water; if (!W?.n) return null; const b = W.b; let big = 0, ba = -1;
    const seeds = Array.from({ length: W.n }, (_, i) => i).sort((i, j) => (b[j * 6 + 1] - b[j * 6]) * (b[j * 6 + 3] - b[j * 6 + 2]) - (b[i * 6 + 1] - b[i * 6]) * (b[i * 6 + 3] - b[i * 6 + 2])).slice(0, 12);
    let last = null; for (big of seeds) { let x0 = b[big * 6], x1 = b[big * 6 + 1], z0 = b[big * 6 + 2], z1 = b[big * 6 + 3]; const top = b[big * 6 + 5], used = new Set([big]);
    for (let grew = true; grew;) { grew = false; for (let i = 0; i < W.n; i++) { const o = i * 6; if (used.has(i) || Math.abs(b[o + 5] - top) > .2 || b[o] > x1 + .5 || b[o + 1] < x0 - .5 || b[o + 2] > z1 + .5 || b[o + 3] < z0 - .5) continue;
      used.add(i); grew = true; x0 = Math.min(x0, b[o]); x1 = Math.max(x1, b[o + 1]); z0 = Math.min(z0, b[o + 2]); z1 = Math.max(z1, b[o + 3]); } }
    const cx0 = (x0 + x1) / 2, cz0 = (z0 + z1) / 2, r = Math.min(30, Math.max(x1 - x0, z1 - z0) / 2), cx = Math.min(x1 - r * .3, Math.max(x0 + r * .3, cx0)), cz = Math.min(z1 - r * .3, Math.max(z0 + r * .3, cz0)), rc = new THREE.Raycaster(), meshes = []; __infra.scene.traverse(o => { if (o.isMesh && o.visible !== false) meshes.push(o); });
    let best = null; for (const dist of [r * 1.6 + 6, r * 2.2 + 8, r * 1.2 + 4]) { for (let a = 0; a < 16 && !best; a++) { const ang = a * Math.PI / 8, ex = cx + Math.cos(ang) * dist, ez = cz + Math.sin(ang) * dist, ey = top + Math.max(8, r * .9);
        // (aimed halfway from the middle to the near rim: a fountain may have a statue or spout in its middle)
        const tx = cx + Math.cos(ang) * r * .45, tz = cz + Math.sin(ang) * r * .45, e = new THREE.Vector3(ex, ey, ez), t = new THREE.Vector3(tx, top, tz), d = t.clone().sub(e), L = d.length(); rc.set(e, d.normalize()); rc.far = L + 20; const h = rc.intersectObjects(meshes, false)[0];
        if (h && (h.object.userData?.water || /water|fountain/i.test(h.object.material?.name || '')) && h.point.x > x0 && h.point.x < x1 && h.point.z > z0 && h.point.z < z1 && Math.abs(h.point.y - top) < 3) best = { ex, ey, ez, cx: tx, cz: tz, top, r, hit: h.object.material?.name || '', hitType: h.object.material?.type || '', hitY: +(h.point.y - top).toFixed(2) }; } if (best) break; }
    if (best) return { ...best, x0, x1, z0, z1, boxes: used.size, big: Math.max(x1 - x0, z1 - z0) > 60 }; last = { none: true, cx, cz, top, r, boxes: used.size }; } return last; });
  report.view = view; check('a spot with a clear line to the fountain\'s water', !!view && !view.none, JSON.stringify(view));
  if (view && !view.none) {
    await p.evaluate(v => __infra.lab.look(v.ex, v.ez, v.cx, v.top, v.cz, v.ey), view); await p.waitForTimeout(2000);
    await p.evaluate(() => { try { __infra.lab.arenaUI?.buy?.(false); } catch {} }); await p.waitForTimeout(300);   // (the practice spawn's buy menu, when it opened)
    // the fountain's rectangle on screen (its boxes' top corners projected), and what is drawn over it
    const R = await p.evaluate(async v => { const THREE = await import('/three.module.js'), cam = __infra.camera, cv = __infra.renderer.domElement, W = cv.clientWidth, H = cv.clientHeight, P = new THREE.Vector3(); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      for (const [x, z] of [[v.x0, v.z0], [v.x1, v.z0], [v.x0, v.z1], [v.x1, v.z1]]) { P.set(x, v.top, z).project(cam); const sx = (P.x + 1) / 2 * W, sy = (1 - P.y) / 2 * H; x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy); }
      if (v.big || !(y1 - y0 > 20)) { P.set(v.cx, v.top, v.cz).project(cam); const sx = (P.x + 1) / 2 * W, sy = (1 - P.y) / 2 * H; x0 = sx - 130; x1 = sx + 130; y0 = sy - 60; y1 = sy + 60; }   // (a large pool: a window round the aimed point)
      const WM = []; __infra.scene.traverse(o => { if (o.isMesh && o.userData?.water) WM.push(o); }); const m = WM[0]?.material, t0 = m?.uniforms?.uTime?.value; await new Promise(r => setTimeout(r, 400));
      return { x0: Math.round(Math.max(0, x0)), x1: Math.round(Math.min(W, x1)), y0: Math.round(Math.max(0, y0)), y1: Math.round(Math.min(H, y1)), W, H, water: WM.length, names: [...new Set(WM.map(o => o.material.name))], type: m?.type || null, moving: m ? m.uniforms.uTime.value > t0 : false, detail: m?.uniforms?.uDetail?.value ?? null, refr: m?.uniforms?.uRefrOn?.value ?? null }; }, view);
    report.rect = R; console.log('INFO fountain on screen ' + JSON.stringify(R));
    const fa = path.join(out, `fountain-${MAP}-${PRESET}-${TAG}-a.png`), fb = path.join(out, `fountain-${MAP}-${PRESET}-${TAG}-b.png`);
    await p.screenshot({ path: fa }); await p.waitForTimeout(1000); await p.screenshot({ path: fb });
    // (the rectangle shrunk by 10%: its edges are the basin's rim, not water)
    const sx = (R.x1 - R.x0) * .1, sy = (R.y1 - R.y0) * .1, inner = { x0: Math.round(R.x0 + sx), x1: Math.round(R.x1 - sx), y0: Math.round(R.y0 + sy), y1: Math.round(R.y1 - sy) };
    const dw = diff(fa, fb, inner), dAll = diff(fa, fb, { x0: 0, x1: R.W, y0: 0, y1: R.H }); report.diff = { fountain: dw, frame: dAll, shots: [fa, fb] };
    console.log(`RESULT ${MAP} ${PRESET} ${TAG}: fountain mean ${dw.mean} / 255, ${dw.changed}% of its pixels changed (> 6 levels) over ${dw.px} px · whole frame ${dAll.mean}, ${dAll.changed}%`);
    check(`${PRESET}: the fountain is drawn with CS2's water shading (${R.names.join(', ') || 'none'}), its time advancing`, R.water > 0 && R.type === 'ShaderMaterial' && R.moving && R.names.some(s => /fountain/.test(s) || MAP !== 'inferno'), JSON.stringify(R));
    check(`${PRESET}: the fountain's water moves (1 s apart: ${dw.changed}% of its pixels changed, mean ${dw.mean})`, dw.changed > 5 && dw.mean > .5, JSON.stringify(dw)); }
  check('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
} catch (e) { check('the run finished', false, (e.stack || e.message) + ' · page errors: ' + errs.slice(0, 3).join(' | ')); }
finally { writeFileSync(path.join(out, `fountain-${MAP}-${PRESET}-${TAG}.json`), JSON.stringify(report, null, 1)); await bw.close().catch(() => {}); server.kill(); }
console.log(`${ok}/${n} fountain checks passed (${MAP}, ${PRESET}, ${TAG})`); process.exit(ok === n ? 0 : 1);
