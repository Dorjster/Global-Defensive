// b13 water over LAN, in the real game (the owner: "make all maps' water's exact as CS2. walking effect, weapon drop on water
// should be different, as exact CS2. but don't make it resource eater"). Two muted browsers: Darja hosts Defuse on an
// imported CS2 map with water (Ancient by default; map=anubis), no bots, freeze time 0; Bob joins (Darja T, Bob CT). Both
// stand in CS2's water (its func_water volumes, dist/cs-maps/cs2-water.js). Checks:
//  A1 the imported CS2 map is loaded; A2 its water drawn with CS2's water shading (cs2-render.js cs2WaterMaterial, moving);
//  A3 Bob's steps in it are CS2's water steps (CT_Water.StepLeft) for him AND for Darja (heard from his spot, CS2's curve),
//     with rings round the feet; A4 a jump lands with Land_WaterVol.StepLeft and a splash; A5 walking in from dry land:
//     Water.PlayerEnter; A6 a shot into it: Water.BulletImpact where it meets the surface (Bob's own and the host's copy for
//     Darja); A7 a dropped gun: Physics.WaterSplash and the host has it lying under the surface (on the bed); A8 the frame
//     rate looking over the water (both pages) and a frame sheet (water-<map>-<preset>-*.png); no page errors.
//   node tests/browser/gd-water-lan-e2e.mjs <repo-root> <out-dir> [map=ancient] [preset=Low]
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import { mkdtempSync, mkdirSync, existsSync, writeFileSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root = '.', out = path.join(os.tmpdir(), 'gd-water-lan'), ...rest] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const opt = Object.fromEntries(rest.map(a => a.split('='))), MAP = opt.map || 'ancient', PRESET = opt.preset || 'Low';
const APP = path.join(os.homedir(), 'Library/Application Support/Global Defensive');
const MAPS = process.env.GD_MAPS_DIR || path.join(APP, 'maps'), ASSETS = process.env.GD_ASSETS_DIR || path.join(APP, 'assets');
if (!existsSync(path.join(MAPS, MAP + '.bsp'))) { console.log('SKIP: no imported ' + MAP + ' map in ' + MAPS); process.exit(0); }
const slog = [], server = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'GDWAT1', HOST_KEY: 'k', GD_DATA_DIR: mkdtempSync(path.join(os.tmpdir(), 'gd-wat-data-')), CAMPAIGN_SAVE: path.join(mkdtempSync(path.join(os.tmpdir(), 'gd-wat-')), 's.json'), GD_ASSETS_DIR: ASSETS, GD_MAPS_DIR: MAPS }, stdio: ['ignore', 'pipe', 'pipe'] });
process.on('exit', () => { try { server.kill(); } catch {} });
server.stderr.on('data', d => slog.push(String(d)));
const base = await new Promise((r, j) => { const t = setTimeout(() => j(Error('no server')), 120000); server.stdout.on('data', d => { slog.push(String(d)); const m = /localhost:(\d+)/.exec(String(d)); if (m) { clearTimeout(t); r('http://127.0.0.1:' + m[1]); } }); });
const browsers = [], launch = () => chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--mute-audio', '--use-angle=metal', '--autoplay-policy=no-user-gesture-required'] });
let ok = 0, n = 0; const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 400) : '')); }; const errs = [];
async function open(who) { const bw = await launch(); browsers.push(bw); const p = await (await bw.newContext({ viewport: { width: 960, height: 600 } })).newPage(); p.on('pageerror', e => errs.push(who + ': ' + e.message)); p.on('dialog', d => d.accept());
  await p.addInitScript(P => { const n = P.who; localStorage.setItem('infra-face', 'smile'); localStorage.setItem('infra-name', n); localStorage.setItem('infra-face-name', n); localStorage.setItem('infra-player-preferences', JSON.stringify({ graphics: P.preset, gdPreset: P.preset })); }, { who, preset: PRESET });
  await p.goto(base + '/', { waitUntil: 'domcontentloaded', timeout: 120000 }); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 120000 }); await p.waitForTimeout(1200); return p; }
const report = { map: MAP, preset: PRESET };
try {
  const D = await open('Darja'), B = await open('Bob');
  await D.evaluate(() => document.querySelector('[data-start=arena]').click()); await D.waitForTimeout(400); await D.selectOption('#ss-ar-kind', 'defuse'); await D.selectOption('#ss-ar-map', MAP); await D.selectOption('#ss-ar-bots', '0');
  await D.evaluate(() => document.getElementById('ss-ar-host').click()); await D.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), null, { timeout: 300000 });
  const code = await D.evaluate(() => __infra.lab.lan.roomCode);
  await B.evaluate(() => document.querySelector('[data-start=join]').click()); await B.waitForSelector('#ss-code'); await B.fill('#ss-jname', 'Bob'); await B.fill('#ss-code', code); await B.evaluate(() => document.getElementById('ss-join').click());
  await B.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), null, { timeout: 300000 }); await B.waitForTimeout(3000);
  for (const P of [D, B]) if (await P.evaluate(() => { const e = document.getElementById('start-screen'); return !!e && !e.hidden; })) await P.keyboard.press('Escape');
  // Sides (the CS2 team menu: Darja T, Bob CT), freeze time 0, the host starts round 1 at once (it goes live).
  const act = (p, a) => p.evaluate(a => __infra.lab.lan.act({ type: 'arena', action: a }).catch(e => ({ error: e.message })), a);
  for (const [P, who, side] of [[D, 'darja', 't'], [B, 'bob', 'ct']]) { const opened = await P.waitForFunction(() => !document.getElementById('ar-team')?.hidden && !!document.querySelector('#ar-team .side.t'), null, { timeout: 15000 }).then(() => true, () => false);
    if (!opened) await P.evaluate(() => __infra.lab.arenaUI.teamMenu(true)); await P.click('#ar-team .side.' + side); await P.waitForFunction(([k, s]) => __infra.lab.world.operations.game.combat?.d?.teams?.[k] === s, [who, side], { timeout: 10000 }).catch(() => {}); }
  await act(B, { type: 'ready', ready: true }); await act(D, { type: 'settings', freeze: 0 }); await act(D, { type: 'start-match' });
  await B.waitForFunction(() => __infra.lab.world.operations.game.combat?.d?.round?.phase === 'live' && __infra.lab.world.operations.game.combat.d.n >= 1, null, { timeout: 20000 }).catch(() => {});
  for (const P of [D, B]) await P.evaluate(() => { document.querySelector('#ar-buy [data-act="close"]')?.click(); try { __infra.lab.arenaUI?.buy?.(false); } catch {} });
  console.log('INFO round: ' + JSON.stringify(await B.evaluate(() => { const d = __infra.lab.world.operations.game.combat?.d; return { phase: d?.round?.phase, n: d?.n, teams: d?.teams }; })));
  const info = await B.evaluate(() => ({ tris: __infra.renderer.info.render.triangles, map: __infra.lab.world.operations.game.arena?.map }));
  check(`A1 the imported CS2 map is loaded (${MAP}: ${(info.tris / 1e6).toFixed(2)} M triangles a frame)`, info.map === MAP && (info.tris > 1e6 || /"file":\s*true/.test(slog.join(''))), JSON.stringify(info));
  for (const P of [D, B]) await P.evaluate(async () => { const cv = __infra.renderer.domElement; Object.defineProperty(document, 'pointerLockElement', { configurable: true, get: () => cv }); __infra.lab.enter();
    window.__wt = []; (await import('/gd-sounds.js')).setGdTap((id, g, hu) => { if (/water|wade|splash|item\.drop/.test(id)) window.__wt.push([id, +(+g).toFixed(4), Math.round(hu || 0), Math.round(performance.now())]); }); });
  const mat = await B.evaluate(async () => { const L = []; __infra.scene.traverse(o => { if (o.userData?.water && o.material) L.push(o); }); const m = L[0]?.material, t0 = m?.uniforms?.uTime?.value; await new Promise(r => setTimeout(r, 500));
    return { n: L.length, type: m?.type, names: [...new Set(L.map(o => o.material.name))], moving: m ? m.uniforms.uTime.value > t0 : false, detail: m?.uniforms?.uDetail?.value }; });
  check(`A2 CS2's water shading on ${MAP}'s water (${mat.names.join(', ')}), its ripples moving`, mat.n > 0 && mat.type === 'ShaderMaterial' && mat.moving, JSON.stringify(mat));
  // Spots (Bob's page, the scene's own boxes and water): a feet-deep stretch with room to walk 8 units, a dry spot walking into it.
  const S = await B.evaluate(async () => { const { groundAt, blocked, MOVE } = await import('/arena-move.js'), { floorTop } = await import('/arena-maps.js'), { waterLevel, waterDepth, HU } = await import('/gd-water.js'); const boxes = __infra.lab.arenaScene.boxes, W = __infra.lab.arenaScene.water, R = boxes.bodyRadius || MOVE.radius;
    const THREE = await import('/three.module.js'), WM = []; __infra.scene.traverse(o => { if (o.userData?.water && o.visible !== false) WM.push(o); }); const rc = new THREE.Raycaster(), V3 = THREE.Vector3, DN = new V3(0, -1, 0);
    const drawn = (x, z, top) => { rc.set(new V3(x, top + 3, z), DN); rc.far = 6; return rc.intersectObjects(WM, false).length > 0; };   /* (over the water CS2 draws: the look's own water surface) */
    const ok = (x, z, y) => !blocked(boxes, null, x, z, y + .05, MOVE.height * .98, R) && Math.abs(floorTop(boxes, x, z, y + 1) - y) < .05;   /* (and where the page's placement — lab.look: floorTop — puts the feet on that floor) */ let best = null, edge = null;
    for (let i = 0; i < W.n && !(best && edge); i++) { const o = i * 6; if (W.b[o + 5] - W.b[o + 4] < 2 * HU) continue;
      for (let x = W.b[o] + 1; x < W.b[o + 1] && !(best && edge); x += 1.5) for (let z = W.b[o + 2] + 1; z < W.b[o + 3] && !(best && edge); z += 1.5) { const f = groundAt(boxes, x, z, W.b[o + 5] + .5); if (!(f < W.b[o + 5]) || waterLevel(W, x, f, z) !== 1 || waterDepth(W, x, f, z) < 6 * HU || !ok(x, z, f) || !drawn(x, z, W.b[o + 5])) continue;
        for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, dx = Math.cos(a), dz = Math.sin(a); let run = true, fy = f;
          for (let d = 1; d <= 9; d += 1) { const qx = x + dx * d, qz = z + dz * d, g = groundAt(boxes, qx, qz, fy + MOVE.step); if (Math.abs(g - fy) > MOVE.step || !ok(qx, qz, g) || waterLevel(W, qx, g, qz) !== 1) { run = false; break; } fy = g; }
          if (run && !best && !blocked(boxes, null, x, z, f + .05, MOVE.height + 70 * HU, R) && [0, 1, 2, 3, 4, 5, 6, 7].every(q => { const qx = x + Math.cos(q * Math.PI / 4) * 3.5, qz = z + Math.sin(q * Math.PI / 4) * 3.5; return Math.abs(groundAt(boxes, qx, qz, f + 12) - f) < .6; })) best = { x, z, f, dx, dz, top: W.b[o + 5] };   /* (room over the head: a jump) */
          if (!edge) for (let d = 4; d <= 10; d += 1) { const qx = x - dx * d, qz = z - dz * d, g = groundAt(boxes, qx, qz, f + MOVE.step); if (!(Math.abs(g - f) <= MOVE.step * 2) || !ok(qx, qz, g)) break; if (waterLevel(W, qx, g, qz) === 0) { let clear = true, gy = g; for (let e = d - 1; e >= 0; e--) { const px = x - dx * e, pz = z - dz * e, h = groundAt(boxes, px, pz, gy + MOVE.step); if (Math.abs(h - gy) > MOVE.step || !ok(px, pz, h)) { clear = false; break; } gy = h; } if (clear) edge = { x: qx, z: qz, f: g, dx, dz, d }; break; } } } } }
    return { best, edge }; });
  console.log('INFO spots ' + JSON.stringify(S));
  const place = (P, s, ahead = 50, down = 0) => P.evaluate(([s, ahead, down]) => { const eye = s.f + 9.7; __infra.lab.look(s.x, s.z, s.x + s.dx * ahead, eye - down, s.z + s.dz * ahead, eye); }, [s, ahead, down]);
  const hold = (P, key, code, ms) => P.evaluate(async ([key, code, ms]) => { window.dispatchEvent(new KeyboardEvent('keydown', { key, code, bubbles: true })); await new Promise(r => setTimeout(r, ms)); window.dispatchEvent(new KeyboardEvent('keyup', { key, code, bubbles: true })); }, [key, code, ms]);
  const taps = P => P.evaluate(() => window.__wt.splice(0)), fxs = P => P.evaluate(async () => (await import('/gd-water-fx.js'))._waterFxState());
  if (!S.best) check('A3 a feet-deep stretch of water to walk in', false, 'none found'); else {
    const sb = S.best; report.spot = sb;
    await place(B, sb); await place(D, { ...sb, x: sb.x - sb.dz * 4, z: sb.z + sb.dx * 4 }); await B.waitForTimeout(900); await taps(B); await taps(D);
    const amOf = P => P.evaluate(() => { const a = __infra.lab.move?.am; return a ? { x: +a.x.toFixed(2), y: +a.y.toFixed(2), z: +a.z.toFixed(2), g: a.onGround, wl: a.wl, alive: !__infra.lab.world.operations.game.combat?.down?.[String(__infra.lab.lan?.name || '').toLowerCase()] } : null; });
    console.log('INFO Bob before walking ' + JSON.stringify(await amOf(B)));
    const r0 = (await fxs(B)).ri; await hold(B, 'w', 'KeyW', 1500); await B.waitForTimeout(400); console.log('INFO Bob after walking ' + JSON.stringify(await amOf(B)));
    const tb = await taps(B), td = await taps(D), fb = await fxs(B), fd = await fxs(D);
    const own = tb.filter(t => t[0] === 'step.water'), heard = td.filter(t => t[0] === 'step.water' && t[1] > 0 && t[2] > 5);
    report.walk = { tb, td, fb, fd }; console.log('INFO walk: Bob ' + JSON.stringify(tb.slice(0, 6)) + ' · Darja ' + JSON.stringify(td.slice(0, 6)));
    check(`A3 Bob's steps in the water are CS2's water steps for him (${own.length}) and for Darja ${heard[0] ? heard[0][2] : '?'} HU away (${heard.length}), rings at his feet`, own.length >= 2 && heard.length >= 1 && fb.built && fb.ri !== r0 && fd.built, `ri ${r0}→${fb.ri}, Darja's ${fd.ri}`);
    await place(B, sb); await B.waitForTimeout(700); await taps(B); await taps(D); await hold(B, ' ', 'Space', 120); await B.waitForTimeout(1300); console.log('INFO Bob after the jump ' + JSON.stringify(await amOf(B)));
    const tj = await taps(B), tjd = await taps(D); report.jump = { tj, tjd };
    check('A4 a jump in the water lands with CS2\'s Land_WaterVol.StepLeft (Bob, and Darja hears it) and splashes', tj.some(t => t[0] === 'land.water') && tjd.some(t => t[0] === 'land.water' && t[1] > 0), JSON.stringify(tj.concat(tjd)));
    // A6: a shot down into the water 3 units ahead
    await place(B, sb, 3, 9.7 - (sb.top - sb.f) - .01); await B.waitForTimeout(700); await taps(B); await taps(D);
    const shot = await B.evaluate(async () => { const cv = __infra.renderer.domElement; cv.dispatchEvent(new PointerEvent('pointerdown', { button: 0, buttons: 1, bubbles: true, cancelable: true })); await new Promise(r => setTimeout(r, 60)); cv.dispatchEvent(new PointerEvent('pointerup', { button: 0, buttons: 0, bubbles: true })); await new Promise(r => setTimeout(r, 900)); return { gun: __infra.lab.pistol?.current?.id }; });
    const ts = await taps(B), tsd = await taps(D); report.shot = { shot, ts, tsd };
    check(`A6 a shot into the water: CS2's Water.BulletImpact where it goes in (Bob's ${shot.gun}; Darja hears the host's copy)`, ts.some(t => t[0] === 'impact.water') && tsd.some(t => t[0] === 'impact.water'), JSON.stringify(ts.concat(tsd)));
    // A7: drop the gun into the water
    await place(B, sb, 50); await B.waitForTimeout(600); await taps(B); const before = await D.evaluate(() => (__infra.lab.world.operations.game.combat?.ground || []).length);
    await hold(B, 'g', 'KeyG', 80); await B.waitForTimeout(2600);
    const td7 = await taps(B), td7d = await taps(D), it = await D.evaluate(n => { const G = __infra.lab.world.operations.game.combat?.ground || []; const g = G[G.length - 1]; return G.length > n && g ? { item: g.item, x: g.x, z: g.z, y: g.y, oy: g.oy } : null; }, before);
    report.drop = { td7, td7d, it }; console.log('INFO drop: Bob ' + JSON.stringify(td7) + ' · Darja ' + JSON.stringify(td7d) + ' · ' + JSON.stringify(it));
    check('A7 a gun dropped into the water: CS2\'s Physics.WaterSplash, and the host has it lying under the surface', td7.some(t => t[0] === 'water.splash') && it && it.y < sb.top, JSON.stringify({ td7, it, top: sb.top })); }
  if (!S.edge) console.log('INFO A5 skipped: no dry floor walking straight into the water found'); else {
    const se = S.edge; await place(B, se); await B.waitForTimeout(800); await taps(B); await hold(B, 'w', 'KeyW', Math.min(2500, 400 + se.d * 1000 / 38)); await B.waitForTimeout(500);
    const te = await taps(B); report.enter = { se, te };
    check('A5 walking in from dry land: CS2\'s Water.PlayerEnter (and water steps after it)', te.some(t => t[0] === 'water.enter'), JSON.stringify(te)); }
  // A8: frames over the water, a frame sheet
  const fps = async P => P.evaluate(async () => { let n = 0; const t0 = performance.now(); await new Promise(r => { const f = () => { n++; if (performance.now() - t0 < 3000) requestAnimationFrame(f); else r(); }; requestAnimationFrame(f); }); return +(n / ((performance.now() - t0) / 1000)).toFixed(1); });
  if (S.best) { const sb = S.best; await place(B, sb, 30, 4); await place(D, { ...sb, x: sb.x - sb.dx * 8, z: sb.z - sb.dz * 8 }, 40, 3); await B.waitForTimeout(800);
    const fb = await fps(B), fdd = await fps(D); report.fps = { bob: fb, darja: fdd };
    for (const [P, who] of [[B, 'bob'], [D, 'darja']]) await P.screenshot({ path: path.join(out, `water-${MAP}-${PRESET}-${who}.png`) });
    check(`A8 frames over the water (${PRESET}): Bob ${fb} fps, Darja ${fdd} fps (two browsers on one laptop)`, fb >= 50 && fdd >= 50, JSON.stringify(report.fps)); }
  check('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
} catch (e) { check('the run finished', false, (e.stack || e.message) + ' · page errors: ' + errs.slice(0, 3).join(' | ')); }
finally { writeFileSync(path.join(out, 'water-lan-' + MAP + '-' + PRESET + '.json'), JSON.stringify(report, null, 1)); for (const b of browsers) await b.close().catch(() => {}); server.kill(); }
console.log(`${ok}/${n} water LAN checks passed (${MAP}, ${PRESET})`); process.exit(ok === n ? 0 : 1);
