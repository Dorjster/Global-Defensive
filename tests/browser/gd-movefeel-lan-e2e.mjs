// b15 movefeel (ITEM 5 "speed feels faster than CS2") over LAN, in the real game. Two browsers (muted): Darja hosts Defuse
// on an imported CS2 map (no bots, freeze time 0, round 1 live at once) in a 16:9 window; Bob joins in a 16:10 window on a
// Retina-like screen (device pixel ratio 2), Darja T, Bob CT. Bob runs a straight free line on the map (found with the
// game's own collision) with real key events — W held 1.3 s, then let go — while Darja's page samples Bob's drawn body
// every frame. Checks:
//  M1 the imported CS2 map is loaded (millions of triangles drawn, or the server read the map file);
//  M2 Bob's own movement in the game: 0 → 95 % of his weapon's max in the time tests/gd-move-measure.mjs gives (CS2's
//     rule, within 2 frames), never over the max, and he stops after letting go;
//  M3 others never look faster: on Darja's screen Bob's drawn body (remote interpolation) never runs over 105 % of his max
//     speed over any 100 ms, runs at his max (± 7 %) on the straight, and comes to rest where Bob stopped (≤ 3 HU past);
//  M4 the field of view is CS2's on both screens: 73.74° up and down, so 106.3° across at 16:9 and 100.4° at 16:10, the
//     camera's aspect is the window's, and the Retina drawing buffer keeps the same aspect;
//  M5 the eye stays 64.06 HU over the feet while running on the flat (no view bob);
//  M6 the host (authoritative) sees Bob moving no faster than his max and where he stopped (its pose within 2.5 units).
//   node tests/browser/gd-movefeel-lan-e2e.mjs <repo-root> <out-dir> [map=mirage]
// Needs the CS2 maps imported into the app folder (GD_MAPS_DIR / GD_ASSETS_DIR: the app's own); skipped without them.
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import { mkdtempSync, mkdirSync, existsSync, writeFileSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root = '.', out = path.join(os.tmpdir(), 'gd-movefeel-lan'), ...rest] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const opt = Object.fromEntries(rest.map(a => a.includes('=') ? a.split('=') : ['map', a])), MAP = opt.map || 'mirage', GFX = opt.graphics || 'Medium';   // (graphics=Low|Medium|High: the preset both pages play on)
const APP = path.join(os.homedir(), 'Library/Application Support/Global Defensive');
const MAPS = process.env.GD_MAPS_DIR || path.join(APP, 'maps'), ASSETS = process.env.GD_ASSETS_DIR || path.join(APP, 'assets');
if (!existsSync(path.join(MAPS, MAP + '.bsp')) && !existsSync(path.join(MAPS, MAP + '.vpk'))) { console.log('SKIP: no imported ' + MAP + ' map in ' + MAPS); process.exit(0); }
const slog = [], server = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'GDMVF1', HOST_KEY: 'k', GD_DATA_DIR: mkdtempSync(path.join(os.tmpdir(), 'gd-mvf-data-')), CAMPAIGN_SAVE: path.join(mkdtempSync(path.join(os.tmpdir(), 'gd-mvf-')), 's.json'), GD_ASSETS_DIR: ASSETS, GD_MAPS_DIR: MAPS }, stdio: ['ignore', 'pipe', 'pipe'] });
process.on('exit', () => { try { server.kill(); } catch {} });
server.stderr.on('data', d => slog.push(String(d)));
const base = await new Promise((r, j) => { const t = setTimeout(() => j(Error('no server')), 120000); server.stdout.on('data', d => { slog.push(String(d)); const m = /localhost:(\d+)/.exec(String(d)); if (m) { clearTimeout(t); r('http://127.0.0.1:' + m[1]); } }); });
const browsers = [], launch = () => chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--mute-audio', '--use-angle=metal', '--autoplay-policy=no-user-gesture-required'] });
let ok = 0, n = 0; const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 500) : '')); }; const errs = [];
async function open(who, viewport, dpr) { const bw = await launch(); browsers.push(bw); const p = await (await bw.newContext({ viewport, deviceScaleFactor: dpr })).newPage(); p.on('pageerror', e => errs.push(who + ': ' + e.message)); p.on('dialog', d => d.accept());
  await p.addInitScript(n => { const [nm, GFX] = n.split('\n'); n = nm; localStorage.setItem('infra-face', 'smile'); localStorage.setItem('infra-name', n); localStorage.setItem('infra-face-name', n); localStorage.setItem('infra-player-preferences', JSON.stringify({ graphics: GFX })); }, [who, GFX].join('\n'));
  await p.goto(base + '/', { waitUntil: 'domcontentloaded', timeout: 120000 }); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 120000 }); await p.waitForTimeout(1200); return p; }
const report = { map: MAP, graphics: GFX };
try {
  const D = await open('Darja', { width: 1280, height: 720 }, 1), B = await open('Bob', { width: 1440, height: 900 }, 2);
  await D.evaluate(() => document.querySelector('[data-start=arena]').click()); await D.waitForTimeout(400); await D.selectOption('#ss-ar-kind', 'defuse'); await D.selectOption('#ss-ar-map', MAP); await D.selectOption('#ss-ar-bots', '0');
  await D.evaluate(() => document.getElementById('ss-ar-host').click()); await D.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), null, { timeout: 300000 });
  const code = await D.evaluate(() => __infra.lab.lan.roomCode);
  await B.evaluate(() => document.querySelector('[data-start=join]').click()); await B.waitForSelector('#ss-code'); await B.fill('#ss-jname', 'Bob'); await B.fill('#ss-code', code); await B.evaluate(() => document.getElementById('ss-join').click());
  await B.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), null, { timeout: 300000 }); await B.waitForTimeout(3000);
  for (const P of [D, B]) if (await P.evaluate(() => { const e = document.getElementById('start-screen'); return !!e && !e.hidden; })) await P.keyboard.press('Escape');
  const act = (p, a) => p.evaluate(a => __infra.lab.lan.act({ type: 'arena', action: a }).catch(e => ({ error: e.message })), a);
  for (const [P, who, side] of [[D, 'darja', 't'], [B, 'bob', 'ct']]) { const opened = await P.waitForFunction(() => !document.getElementById('ar-team')?.hidden && !!document.querySelector('#ar-team .side.t'), null, { timeout: 15000 }).then(() => true, () => false);
    if (!opened) await P.evaluate(() => __infra.lab.arenaUI.teamMenu(true)); await P.click('#ar-team .side.' + side); await P.waitForFunction(([k, s]) => __infra.lab.world.operations.game.combat?.d?.teams?.[k] === s, [who, side], { timeout: 10000 }).catch(() => {}); }
  await act(B, { type: 'ready', ready: true }); await act(D, { type: 'settings', freeze: 0 }); await act(D, { type: 'start-match' });
  await B.waitForFunction(() => __infra.lab.world.operations.game.combat?.d?.round?.phase === 'live' && __infra.lab.world.operations.game.combat.d.n >= 1, null, { timeout: 20000 }).catch(() => {});
  for (const P of [D, B]) await P.evaluate(() => { document.querySelector('#ar-buy [data-act="close"]')?.click(); try { __infra.lab.arenaUI?.buy?.(false); } catch {} });
  const info = await B.evaluate(() => ({ tris: __infra.renderer.info.render.triangles, map: __infra.lab.world.operations.game.arena?.map, phase: __infra.lab.world.operations.game.combat?.d?.round?.phase }));
  check(`M1 the imported CS2 map is loaded (${MAP}: ${(info.tris / 1e6).toFixed(2)} M triangles a frame)`, info.map === MAP && (info.tris > 1e6 || /"file":\s*true/.test(slog.join('')) || new RegExp('Map from file: ' + MAP + ' ').test(slog.join('')))   /* (the server's log line since 1.9.x: "Map from file: mirage (mirage.bsp)") */, JSON.stringify(info));
  for (const P of [D, B]) await P.evaluate(() => { const cv = __infra.renderer.domElement; Object.defineProperty(document, 'pointerLockElement', { configurable: true, get: () => cv }); __infra.lab.enter(); });
  await B.waitForTimeout(800);
  // A straight free run from Bob's spawn: the lab copy of the movement (same module, the scene's own boxes) over 2 s, flat
  // (within a step), at least 97 % of the open-floor distance.
  const spot = await B.evaluate(async () => { const mv = await import('/arena-move.js'), { createMoveState, moveStep, HU, TICK, maxSpeed } = mv, L = __infra.lab, boxes = L.arenaScene.boxes, a = L.move.am;
    const weapon = L.pistol?.current?.id || 'knife', world = { boxes, bounds: L.arenaScene.bounds, ladders: L.arenaScene.ladders || [] };
    const sim = (w, x, z, y, dir) => { const s = createMoveState(y); s.x = x; s.z = z; s.y = y; let lo = y, hi = y; for (let t = 0; t < 224; t++) { moveStep(s, { wish: dir, weapon, look: dir }, w, TICK); lo = Math.min(lo, s.y); hi = Math.max(hi, s.y); } return { d: (s.x - x) * dir[0] + (s.z - z) * dir[1], dy: hi - lo }; };
    const free = sim({ boxes: [], bounds: null }, 0, 0, 0, [1, 0]).d; let best = null, tried = 0;
    // (from the spawn, then from points round it on the same floor: a spawn is often hemmed in by boxes and ramps)
    for (const rad of [0, 10, 20, 30, 45, 60, 80, 100, 130]) for (let q = 0; q < (rad ? 12 : 1) && !best; q++) { const x = a.x + rad * Math.cos(q * Math.PI / 6), z = a.z + rad * Math.sin(q * Math.PI / 6), y = mv.groundAt(boxes, x, z, a.y + 3);
      if (!(Math.abs(y - a.y) < 3) || mv.blocked(boxes, null, x, z, y + .05, mv.MOVE.height, boxes.bodyRadius || mv.MOVE.radius)) continue;
      for (let k = 0; k < 24; k++) { tried++; const th = k * Math.PI / 12, dir = [Math.cos(th), Math.sin(th)], r = sim(world, x, z, y, dir); if (r.d >= .97 * free && r.dy < .05 && (!best || r.dy < best.dy)) best = { x, z, y, dir, dy: r.dy }; } }
    return best ? { x: best.x, z: best.z, y: best.y, dir: best.dir, weapon, max: maxSpeed(weapon) / HU, free: free / HU, tried } : { none: true, tried }; });
  report.spot = spot; console.log('INFO run: ' + JSON.stringify(spot));
  if (!spot || spot.none) throw Error('no straight free run near the spawn');
  // The time the rules give for this weapon (tests/gd-move-measure.mjs's own reference, the game's clock): measured in the page.
  await B.evaluate(sp => { const eye = sp.y + 64.0626 * 2.54 / 16.5; __infra.lab.look(sp.x, sp.z, sp.x + sp.dir[0] * 50, eye, sp.z + sp.dir[1] * 50, eye); }, spot);
  await B.waitForTimeout(1200);   // (the room learns where Bob stands; Darja's buffer of him fills)
  const sampleD = D.evaluate(() => new Promise(res => { const L = __infra.lab, smp = [], t0 = performance.now(); let host = [];
    const f = ts => { let m = null; for (const x of L.lan.models.values()) if (/bob/i.test(x.pname || x.name || '')) m = x; const hp = (L.lan.players || []).find(x => /bob/i.test(x.name || ''));
      if (m && ts) smp.push([ts - t0, m.g.position.x, m.g.position.z]);   /* (on the frame's own moment, as the game draws it: performance.now() here would add the callback's own jitter) */ if (Number.isFinite(hp?.pose?.ct) && (!host.length || hp.pose.ct !== host[host.length - 1][0])) host.push([hp.pose.ct, hp.pose.x, hp.pose.z]);   // (the room's pose of Bob, on its capture moment: Bob's clock)
      if (performance.now() - t0 < 3600) requestAnimationFrame(f); else res({ smp, host, fov: __infra.camera.fov, aspect: __infra.camera.aspect, win: innerWidth / innerHeight, buf: __infra.renderer.domElement.width / __infra.renderer.domElement.height, dpr: devicePixelRatio }); }; requestAnimationFrame(f); }));
  await B.waitForTimeout(500);
  const r = await B.evaluate(async () => { const L = __infra.lab, smp = [], t0 = performance.now(), cam = __infra.camera; let tKey = 0, tUp = 0;
    await new Promise(res => { const f = () => { const a = L.move.am, c = L.move.clk; if (a) smp.push([performance.now() - t0, c.x, c.z, Math.hypot(a.vx, a.vz), cam.position.y - c.y, a.onGround ? 1 : 0]);
      const el = performance.now() - t0; if (!tKey) { const e = new KeyboardEvent('keydown', { key: 'w', code: 'KeyW', bubbles: true }); tKey = e.timeStamp - t0; window.dispatchEvent(e); }
      else if (!tUp && el > 1300) { const e = new KeyboardEvent('keyup', { key: 'w', code: 'KeyW', bubbles: true }); tUp = e.timeStamp - t0; window.dispatchEvent(e); }
      if (el < 2200) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
    return { smp, tKey, tUp, fov: cam.fov, aspect: cam.aspect, win: innerWidth / innerHeight, buf: __infra.renderer.domElement.width / __infra.renderer.domElement.height, dpr: devicePixelRatio, rest: [L.move.am.x, L.move.am.z] }; });
  const d = await sampleD; await B.waitForTimeout(800);
  const hostEnd = await D.evaluate(() => { const p = (__infra.lab.lan.players || []).find(x => /bob/i.test(x.name || '')); return p?.pose ? [p.pose.x, p.pose.z] : null; });
  const HU = 2.54 / 16.5, mx = spot.max;
  // M2: Bob's own speed (the body's velocity each frame, HU/s) — 95 % after the key, never over the max, stopped after.
  const spd = r.smp.map(s => [s[0], s[3] / HU]), t95 = (spd.find(s => s[0] >= r.tKey && s[1] >= .95 * mx)?.[0] ?? NaN) - r.tKey, peak = Math.max(...spd.map(s => s[1])), last = spd[spd.length - 1][1];
  const M = await import(new URL('../../dist/arena-move.js', import.meta.url).href); const ref = (() => { const s = M.createMoveState(0); s.x = s.z = 0; let t = 0; while (Math.hypot(s.vx, s.vz) / M.HU < .95 * mx && t < 2) { M.moveStep(s, { wish: [1, 0], weapon: spot.weapon }, { boxes: [], bounds: null }, M.TICK); t += M.TICK; } return t * 1000; })();
  report.own = { t95, ref, peak, last, n: spd.length };
  check(`M2 Bob (${spot.weapon}, max ${mx} HU/s) reaches 95 % in ${t95.toFixed(0)} ms after W (rules ${ref.toFixed(0)} ms, CS2's ≈ 0.44 s), never over the max (${peak.toFixed(1)}), stopped after letting go (${last.toFixed(1)})`, Math.abs(t95 - ref) <= 40 && peak <= mx + .5 && last < 1, JSON.stringify(report.own));
  // M3: Bob as Darja sees him: 100 ms windows of the drawn body.
  const win = (S, w) => { const v = []; for (let i = 0, j = 0; i < S.length; i++) { while (j < S.length && S[j][0] - S[i][0] < w) j++; if (j >= S.length) break; v.push([S[i][0], Math.hypot(S[j][1] - S[i][1], S[j][2] - S[i][2]) / HU / ((S[j][0] - S[i][0]) / 1000)]); } return v; };
  const dv = win(d.smp, 100), dPeak = Math.max(...dv.map(x => x[1])), plateau = dv.map(x => x[1]).filter(v => v > .5 * mx).sort((a, b) => a - b), dMed = plateau[plateau.length >> 1] ?? 0;
  const dEnd = d.smp[d.smp.length - 1], past = dEnd ? ((dEnd[1] - r.rest[0]) * spot.dir[0] + (dEnd[2] - r.rest[1]) * spot.dir[1]) / HU : NaN;
  let over = -Infinity; for (const s of d.smp) over = Math.max(over, ((s[1] - r.rest[0]) * spot.dir[0] + (s[2] - r.rest[1]) * spot.dir[1]) / HU);
  report.remote = { n: d.smp.length, dPeak, dMed, past, over };
  check(`M3 on Darja's screen Bob never looks faster: peak ${dPeak.toFixed(1)} HU/s over 100 ms (≤ 105 % of ${mx}; 1.9.1: 273 HU/s for 240), ${dMed.toFixed(1)} on the straight (± 7 %), rests ${past.toFixed(2)} HU from where he stopped, at most ${over.toFixed(2)} HU past it`, d.smp.length > 60 && dPeak <= 1.05 * mx && Math.abs(dMed / mx - 1) <= .07 && Math.abs(past) <= 3 && over <= 3, JSON.stringify(report.remote));
  // M4: the field of view on both screens.
  const hf = (v, a) => 2 * Math.atan(Math.tan(v * Math.PI / 360) * a) * 180 / Math.PI;
  report.fov = { darja: { fov: d.fov, aspect: d.aspect, win: d.win, buf: d.buf, dpr: d.dpr, across: hf(d.fov, d.aspect) }, bob: { fov: r.fov, aspect: r.aspect, win: r.win, buf: r.buf, dpr: r.dpr, across: hf(r.fov, r.aspect) } };
  check(`M4 CS2's field of view: Darja 16:9 ${report.fov.darja.across.toFixed(2)}° across, Bob 16:10 Retina (DPR ${r.dpr}) ${report.fov.bob.across.toFixed(2)}° across, both 73.74° up and down; aspect = the window's, drawing buffer the same shape`,
    [report.fov.darja, report.fov.bob].every(f => Math.abs(f.fov - 73.74) < .01 && Math.abs(f.aspect / f.win - 1) < .005 && Math.abs(f.buf / f.win - 1) < .01) && Math.abs(report.fov.darja.across - 106.26) < .1 && Math.abs(report.fov.bob.across - 100.39) < .1 && r.dpr === 2, JSON.stringify(report.fov));
  // M5: the eye over the feet while running on the flat.
  const eyeU = 64.0626 * HU, run = r.smp.filter(s => s[0] > r.tKey + 100 && s[0] < r.tUp && s[5]), on = run.filter(s => Math.abs(s[4] - eyeU) < .01).length;
  report.eye = { eyeU, n: run.length, on, min: Math.min(...run.map(s => s[4])), max: Math.max(...run.map(s => s[4])) };
  check(`M5 the eye stays ${(eyeU / HU).toFixed(2)} HU over the feet while running (no view bob): ${on}/${run.length} frames within 0.07 HU`, run.length > 30 && on >= .9 * run.length, JSON.stringify(report.eye));
  // M6: the host's pose of Bob.
  const hv = win(d.host, 150), hPeak = hv.length ? Math.max(...hv.map(x => x[1])) : 0, gap = hostEnd ? Math.hypot(hostEnd[0] - r.rest[0], hostEnd[1] - r.rest[1]) : 99;
  report.host = { hPeak, gap, n: d.host.length };
  check(`M6 the host's poses of Bob (on their capture moments) run no faster than his max (${hPeak.toFixed(1)} HU/s over 150 ms, ≤ 105 %) and has him where he stopped (${gap.toFixed(2)} units)`, hPeak > .5 * mx && hPeak <= 1.05 * mx && gap < 2.5, JSON.stringify(report.host));
  const fps = await B.evaluate(() => new Promise(r => { let f = 0; const t0 = performance.now(); const loop = () => { f++; if (performance.now() - t0 < 2000) requestAnimationFrame(loop); else r(f * 1000 / (performance.now() - t0)); }; requestAnimationFrame(loop); }));
  console.log(`INFO Bob's page (${GFX}, 1440×900 at DPR 2, headless) ${fps.toFixed(1)} fps`); report.fps = fps;
  if (GFX !== 'High') check(`${GFX} holds 60 fps on Bob's page (${fps.toFixed(1)})`, fps >= 57, fps.toFixed(1));
  check('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
} catch (e) { check('the run finished', false, e.stack || e.message); }
finally { writeFileSync(path.join(out, 'movefeel-lan-' + MAP + (GFX === 'Medium' ? '' : '-' + GFX) + '.json'), JSON.stringify(report, null, 1)); for (const b of browsers) await b.close().catch(() => {}); server.kill(); }
console.log(`${ok}/${n} movement-feel LAN checks passed (${MAP})`); process.exit(ok === n ? 0 : 1);
