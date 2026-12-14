// A night match never changes the day (GD 1.9.8 — gd-night-view.js, cs2-render.js DAY_LIGHT; tests/gd-day-after-night.mjs is
// the node half). Per map, in its own page: a day Defuse match, a Night Defuse match on the same map, a day match again.
// Each day match: every lighting value (scene lights, fog, outdoor lights, tone mapping, every shader uniform but the clock)
// and four fixed-camera pictures. Pass: the day after night has every value identical to the day before, and each
// picture's mean red / green / blue within 5 % (HUD, a gun's sway and textures still streaming in make pictures differ: a
// control with no night, day → day → day in one page, differs by 3.3–3.4 % on Anubis and Cache; a light left changed moves
// the whole picture, and the lighting values above are compared exactly). The night must be night (flagged, and darker).
//   node tests/browser/gd-day-after-night-shots.mjs <root> <out> [maps=mirage,dust2,inferno,nuke,cache,anubis,ancient,overpass]
// Needs the CS2 maps imported (GD_MAPS_DIR / the app's folders): without them, SKIP. Muted, Medium, 1280×720.
import { spawn } from 'node:child_process'; import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const ROOT = path.resolve(process.argv[2] || '.'), OUT = path.resolve(process.argv[3] || path.join(os.tmpdir(), 'gd-day-after-night'));
const MAPS = (process.argv[4] || 'mirage,dust2,inferno,nuke,cache,anubis,ancient,overpass').split(',');
const APPD = path.join(os.homedir(), 'Library', 'Application Support', 'Global Defensive'), ASSETS = process.env.GD_ASSETS_DIR || path.join(APPD, 'assets'), MAPSD = process.env.GD_MAPS_DIR || path.join(APPD, 'maps');
if (!existsSync(MAPSD) || !MAPS.some(m => existsSync(path.join(MAPSD, m + '.bsp')))) { console.log('SKIP (gd-day-after-night-shots): no CS2 maps on this computer'); process.exit(0); }
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
mkdirSync(OUT, { recursive: true });
const { chromium } = await import(path.join(ROOT, 'node_modules/playwright-core/index.mjs'));
let pass = 0, fail = 0; const check = (name, c, d = '') => { if (c) { pass++; console.log('ok  ' + name); } else { fail++; console.log('FAIL ' + name + (d ? ' · ' + d : '')); } };

// every lighting value the page holds (in the page)
const dump = () => { const I = __infra, sc = I.scene, out = {}; const col = c => c && c.isColor ? [c.r, c.g, c.b].map(v => +v.toFixed(5)) : c;
  const val = v => v == null ? v : v.isColor ? col(v) : v.isVector2 || v.isVector3 || v.isVector4 ? v.toArray().map(x => +x.toFixed(5)) : v.isTexture ? 'tex:' + (v.image?.width || 0) + 'x' + (v.image?.height || 0) : typeof v === 'number' ? +v.toFixed(5) : typeof v === 'boolean' || typeof v === 'string' ? v : Array.isArray(v) || ArrayBuffer.isView(v) ? 'arr' + v.length : typeof v;
  out.exposure = I.renderer.toneMappingExposure; out.toneMapping = I.renderer.toneMapping; out.fog = sc.fog ? { c: col(sc.fog.color), n: sc.fog.near, f: sc.fog.far, d: sc.fog.density } : null;
  out.outdoor = sc.userData.outdoor ? JSON.parse(JSON.stringify(sc.userData.outdoor)) : null; out.gdNight = !!sc.userData.gdNight;
  out.lights = []; sc.traverse(o => { if (o.isLight) { let q = o, vis = true; while (q) { if (!q.visible) vis = false; q = q.parent; } out.lights.push([o.type, o.name || o.parent?.name || '', vis, +o.intensity.toFixed(4), col(o.color), o.groundColor ? col(o.groundColor) : null].join('|')); } }); out.lights.sort();
  const U = {}; sc.traverse(o => { if (!o.isMesh) return; for (const m of [].concat(o.material)) { const us = m?.uniforms || m?.userData?.shader?.uniforms; if (us) for (const k in us) { if (k === 'uTime') continue; const s = JSON.stringify(val(us[k].value)); (U[k] ||= {})[s] = (U[k][s] || 0) + 1; } } });
  out.uniforms = {}; for (const k of Object.keys(U).sort()) out.uniforms[k] = Object.keys(U[k]).sort().join(' ; '); return out; };
// mean R, G, B (0–255) of a PNG, in a page
async function means(page, file) { return page.evaluate(async src => { const im = new Image(); await new Promise(r => { im.onload = r; im.src = src; }); const c = new OffscreenCanvas(im.width, im.height), x = c.getContext('2d'); x.drawImage(im, 0, 0); const d = x.getImageData(0, 0, im.width, im.height).data; let r = 0, g = 0, b = 0; for (let k = 0; k < d.length; k += 4) { r += d[k]; g += d[k + 1]; b += d[k + 2]; } const n = d.length / 4; return [r / n, g / n, b / n]; }, 'data:image/png;base64,' + readFileSync(file).toString('base64')); }
const LOOKS = [['a', 0, 0], ['b', Math.PI / 2, .15], ['c', Math.PI, .5], ['d', -Math.PI / 2, -.2]];
const b = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--mute-audio', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const scratch = await b.newPage();
try {
  for (const map of MAPS) {
    if (!existsSync(path.join(MAPSD, map + '.bsp'))) { console.log('skip ' + map + ': not imported'); continue; }
    const env = { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'DAYN01', HOST_KEY: 'k', CAMPAIGN_SAVE: path.join(mkdtempSync(path.join(os.tmpdir(), 'gdn-')), 's.json'), GD_ASSETS_DIR: ASSETS, GD_MAPS_DIR: MAPSD };
    const server = spawn(process.execPath, ['lan/server.mjs'], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] });
    try {
      const base = await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('server did not start')), 60000); server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) { clearTimeout(t); res('http://127.0.0.1:' + m[1]); } }); });
      const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); const errs = [];
      p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); });
      await p.addInitScript(() => { try { localStorage.setItem('infra-name', 'Day'); localStorage.setItem('infra-face-name', 'Day'); localStorage.setItem('infra-face', 'smile'); localStorage.setItem('infra-player-preferences', JSON.stringify({ graphics: 'Medium', gdPreset: 'Medium', volume: 0 })); } catch {} });
      await p.goto(base + '/'); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 120000 }); await p.waitForTimeout(800);
      const act = a => p.evaluate(a => Promise.resolve(__infra.lab.lan.act(a)).then(r => r?.error ? 'ERR ' + r.error : 'ok').catch(e => 'ERR ' + e), a);
      let cam = null; const got = [];
      for (const [i, kind] of ['defuse', 'night', 'defuse'].entries()) { const tag = map + '-' + i + '-' + kind;
        if (i === 0) { await p.evaluate(() => document.querySelector('[data-start=arena]').click()); await p.waitForTimeout(400); await p.selectOption('#ss-ar-kind', kind); await p.waitForTimeout(300); await p.selectOption('#ss-ar-map', map);
          await p.evaluate(() => { const s = document.getElementById('ss-ar-bots'); s.value = s.options[0].value; document.getElementById('ss-ar-solo').click(); }); }
        else await p.evaluate(a => __infra.lab.lan.send({ type: 'engineering', action: a }), { type: 'mode', mode: 'arena', kind, map, bots: 0, teamSelect: true, difficulty: 'normal', lobby: false, warmup: 0, freeze: 15 });
        await p.waitForFunction(([map, night]) => { const g = __infra.lab.world.operations.game; return g.arena?.map === map && !!g.arena?.night === night && __infra.lab.arenaScene?.inArena(__infra.camera.position.z); }, [map, kind === 'night'], { timeout: 240000 });
        await p.waitForFunction(() => !/Loading…|Loading\.\.\./.test(document.body.innerText), null, { timeout: 240000 }); await p.waitForTimeout(3000);
        await act({ type: 'arena', action: { type: 'team', team: 'ct' } }); await p.evaluate(() => { __infra.lab.arenaUI?.buy?.(false); __infra.lab.enter?.(); }); await p.waitForTimeout(6000);
        for (let k = 0; k < 8 && await p.evaluate(() => /CHOOSE TEAM/i.test(document.body.innerText)); k++) { await p.keyboard.press('Escape'); await p.waitForTimeout(500); await p.evaluate(() => __infra.lab.enter?.()); await p.waitForTimeout(300); }
        await p.waitForFunction(() => __infra.lab.world.operations.game.combat?.d?.round?.phase && __infra.lab.world.operations.game.combat.d.round.phase !== "freeze", null, { timeout: 60000 }).catch(() => {}); await p.waitForTimeout(1500);   // (after freeze time: its blue tint is the round's, not the light's)
        if (!cam) cam = await p.evaluate(() => __infra.camera.position.toArray());
        await p.evaluate(pos => { const I = __infra, L = I.lab; if (!L.__dn) { const o = L.beforeRender; L.__dn = { pos: null, yaw: 0, pitch: 0 }; L.beforeRender = function () { const d = L.__dn; if (d.pos) { I.camera.position.fromArray(d.pos); I.camera.rotation.set(d.pitch, d.yaw, 0, 'YXZ'); I.camera.updateMatrixWorld(true); } return o.apply(this, arguments); }; } L.__dn.pos = pos; }, cam);
        const st = await p.evaluate(dump), shots = []; writeFileSync(path.join(OUT, tag + '.json'), JSON.stringify(st, null, 1));
        for (const [n, yaw, pitch] of LOOKS) { await p.evaluate(([yaw, pitch]) => { __infra.lab.__dn.yaw = yaw; __infra.lab.__dn.pitch = pitch; }, [yaw, pitch]); await p.waitForTimeout(1500); const f = path.join(OUT, tag + '-' + n + '.png'); await p.screenshot({ path: f }); shots.push(await means(scratch, f)); }
        await p.evaluate(() => { __infra.lab.__dn.pos = null; }); got.push({ st, shots, menu: await p.evaluate(() => /CHOOSE TEAM/i.test(document.body.innerText)) }); }
      const [d1, nt, d2] = got, lum = m => (m[0] + m[1] + m[2]) / 3, avg = s => s.reduce((a, m) => a + lum(m), 0) / s.length;
      check(map + ': the pictures show the map (no menu, not a loading card)', !d1.menu && !nt.menu && !d2.menu && avg(d1.shots) > 40, 'day mean ' + avg(d1.shots).toFixed(1));
      check(map + ': the night was night (flagged, darker)', nt.st.gdNight && !d1.st.gdNight && avg(nt.shots) < avg(d1.shots) * .6, 'night ' + avg(nt.shots).toFixed(1) + ' day ' + avg(d1.shots).toFixed(1));
      const A = JSON.stringify(d1.st), B = JSON.stringify(d2.st); const diffs = []; if (A !== B) { const fl = (o, p = '', r = {}) => { for (const k in o) { const v = o[k]; if (v && typeof v === 'object' && !Array.isArray(v)) fl(v, p + k + '.', r); else r[p + k] = JSON.stringify(v); } return r; }, x = fl(d1.st), y = fl(d2.st); for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) if (x[k] !== y[k]) diffs.push(k + ': ' + String(x[k]).slice(0, 80) + ' → ' + String(y[k]).slice(0, 80)); }
      // a uniform only one of the two days has is a material made later (lazily: Ancient's water splash, uScale), not a light changed: listed, not failed
      const only = diffs.filter(d => /: undefined → |→ undefined$/.test(d)), real = diffs.filter(d => !only.includes(d)); if (only.length) console.log('info ' + map + ': made on one day only: ' + only.slice(0, 4).join(' | '));
      check(map + ': every lighting value after the night as before it', !real.length, real.slice(0, 4).join(' | '));
      const worst = Math.max(...d1.shots.flatMap((m, i) => m.map((v, c) => Math.abs(v - d2.shots[i][c]) / Math.max(1, v))));
      check(map + ': the four pictures\' red / green / blue within 5 %', worst <= .05, 'worst ' + (worst * 100).toFixed(2) + ' %');
      check(map + ': no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
      await p.close();
    } finally { try { server.kill(); } catch {} }
  }
} finally { await b.close().catch(() => {}); }
console.log(`${fail ? 'FAIL' : 'PASS'}: gd-day-after-night-shots · ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
