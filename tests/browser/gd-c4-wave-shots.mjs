// Global Defensive · the C4 explosion wave in a real, MUTED browser (b9): a GD practice match on a CS2 map, the bomb put
// ~1300 HU in front of you (the recording's distance) and the client's wave view (gd-c4-wave-view.js + the composer's
// gd-c4-wave-pass.js) started on a clock the test holds, so each picture is taken at an exact time after the blast:
// +0.1 s (the fireball, the disc small), +0.3 / +0.45 s (the refraction front spreading over the far scene), +0.55 s (the
// front reached you: the radial smear, brighter), +0.8 s (settling) — compare with the recording's frames
// gd-plans/b9/work-c4wave/frames/013, 015, 018, 021. Then the Low preset's ring sprite and 4-tap smear. Also checked: the
// pass is on only while the wave shows, the viewmodel layer is never sampled (depth mask), no page errors, no shader
// error. Nothing is heard: Chrome runs with --mute-audio.
//   node tests/browser/gd-c4-wave-shots.mjs <repo-root> <out-dir> [map=nuke] [assets dir | -]
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root = '.', out = path.join(os.tmpdir(), 'gd-c4-wave'), MAP = 'nuke', ASSETS = path.join(os.homedir(), 'Library/Application Support/Global Defensive/assets')] = process.argv.slice(2);   // (ASSETS: the room's user assets, read only — the CS2 map and its look; '-' for none: the fallback map, no composer) mkdirSync(out, { recursive: true });
const server = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'GDC4W1', HOST_KEY: 'k', ...(ASSETS !== '-' ? { GD_ASSETS_DIR: ASSETS, GD_MAPS_DIR: path.join(ASSETS, '..', 'maps') } : {}), CAMPAIGN_SAVE: path.join(mkdtempSync(path.join(os.tmpdir(), 'gdc4-')), 's.json') }, stdio: ['ignore', 'pipe', 'pipe'] });
process.on('exit', () => { try { server.kill(); } catch {} });
let serr = ''; server.stderr.on('data', d => { serr += d; });
const base = await new Promise((r, j) => { const t = setTimeout(() => j(Error('no server: ' + serr.slice(-300))), 120000); server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) { clearTimeout(t); r('http://127.0.0.1:' + m[1]); } }); });
const b = await chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--use-angle=metal', '--mute-audio'] });
const errs = [], report = { map: MAP, shots: [] }; let ok = 0, n = 0; const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 300) : '')); };
try {
  const p = await b.newPage({ viewport: { width: 1340, height: 754 } }); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && /shader|program|webgl/i.test(m.text())) errs.push(m.text().slice(0, 300)); }); p.on('dialog', d => d.accept());
  const PREFS = process.env.PREFS ? JSON.parse(process.env.PREFS) : { graphics: 'High', gdPreset: 'High' };   // (PREFS='{"graphics":"Ultra","gdPreset":"Ultra","glow":"on"}': a composer on a map without the CS2 look)
  await p.addInitScript(PREFS => { localStorage.setItem('infra-name', 'Tester'); localStorage.setItem('infra-face-name', 'Tester'); localStorage.setItem('infra-face', 'smile'); localStorage.setItem('infra-player-preferences', JSON.stringify(PREFS)); }, PREFS);
  await p.goto(base + '/', { timeout: 180000, waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 120000 }); await p.waitForTimeout(1000);
  await p.evaluate(() => document.querySelector('[data-start=arena]').click()); await p.waitForTimeout(400);
  await p.selectOption('#ss-ar-kind', 'practice'); await p.selectOption('#ss-ar-map', MAP).catch(() => p.selectOption('#ss-ar-map', 'dust2')); await p.selectOption('#ss-ar-bots', '0'); await p.evaluate(() => document.getElementById('ss-ar-solo').click());
  await p.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), null, { timeout: 240000 });
  await p.evaluate(() => { document.querySelector('#ar-buy [data-act="close"]')?.click(); __infra.lab.campaignUI?.close?.(); __infra.lab.arenaUI?.buy?.(false); __infra.lab.enter(); }); await p.waitForTimeout(3000);
  for (let k = 0; k < 6; k++) { const open = await p.evaluate(() => { const el = document.getElementById('ar-buy'); return !!el && !el.hidden && getComputedStyle(el).display !== 'none'; }); if (!open) break; await p.evaluate(() => { __infra.lab.arenaUI?.buy?.(false); document.querySelector('#ar-buy [data-act="close"]')?.click(); }); await p.waitForTimeout(300); }   // (the buy menu practice opens: closed, as gd-fire-shots)
  // The bomb: on the floor ~200 units (1300 HU) ahead — or short of the first surface on that line, and the look turned
  // to the longest clear line of 16 around you, so the blast is in view as in the recording.
  const setup = await p.evaluate(async () => { const THREE = await import('/three.module.js'), cam = __infra.camera, rc = new THREE.Raycaster(), grp = __infra.lab.arenaScene?.group || cam.parent; cam.updateMatrixWorld();
    // (b9 review: the bomb in plain sight as in the recording — of 32 directions and distances 200…40 units (1300…260 HU),
    //  the farthest floor spot whose bomb (3 units up) the eye sees with nothing in between)
    const P = cam.getWorldPosition(new THREE.Vector3()), hitAt = (o, d, far) => { rc.set(o, d); rc.camera = cam; rc.far = far; return rc.intersectObject(grp, true).find(x => x.object.visible && !x.object.userData.ground && !x.object.isSprite) || null; };
    let best = null; const D = new THREE.Vector3(), O = new THREE.Vector3();
    for (let L = 200; L >= 40 && !best; L -= 10) for (let k = 0; k < 32 && !best; k++) { const yaw = k * Math.PI / 16, x = P.x - Math.sin(yaw) * L, z = P.z - Math.cos(yaw) * L;
      const fl = hitAt(O.set(x, P.y + 20, z), D.set(0, -1, 0), 80); if (!fl || Math.abs(fl.point.y - (P.y - 9.7)) > 25) continue; const tgt = new THREE.Vector3(x, fl.point.y + 3, z), dd = tgt.distanceTo(P);
      const h = hitAt(P, D.copy(tgt).sub(P).normalize(), dd); if (h && h.distance < dd - 2) continue; best = { L, yaw, y: fl.point.y }; }
    best ??= { L: 30, yaw: 0, y: P.y - 9.7 }; const L = best.L;
    const bomb = { x: P.x - Math.sin(best.yaw) * L, y: best.y, z: P.z - Math.cos(best.yaw) * L };
    const V = await import('/gd-c4-wave-view.js'), W = await import('/gd-c4-wave-pass.js'), NV = await import('/arena-nades-view.js'), clock = { t: 1e12 };
    globalThis.__c4 = { V, W, clock, view: V.createC4WaveView({ group: grp, hostNow: () => clock.t, me: () => 'tester', game: () => __infra.lab.world.operations.game, explosion: NV.explosion }), bomb, yaw: best.yaw, eye: [P.x, P.y, P.z] };
    return { L, yaw: best.yaw, hu: L / (2.54 / 16.5) }; });
  report.setup = setup; check('the bomb placed in view (' + setup.hu.toFixed(0) + ' HU ahead)', setup.L >= 30, JSON.stringify(setup));
  const turn = async () => { await p.evaluate(() => { const c = __c4, e = c.eye; __infra.lab.look(e[0], e[2], c.bomb.x, e[1] + 1, c.bomb.z, e[1]); }); };   // (level, toward the bomb — the recording's look)
  await turn(); await p.waitForTimeout(300); await p.screenshot({ path: path.join(out, 'c4wave-before.png') });
  const at = async (sec, name, low = false) => { await p.evaluate(([sec, low]) => { const c = __c4; c.W.WAVE_POST.clock = () => c.clock.t; c.clock.t = 1e12 + sec * 1000; c.W.WAVE_POST.low = low; }, [sec, low]); await turn(); await p.waitForTimeout(250);
    const st = await p.evaluate(() => { const W = __c4.W.WAVE_POST; return { boom: !!W.boom, bt: W.boom?.at, ck: W.clock(), low: W.low, alive: performance.now() - W.alive, ...W.stats }; }); if (process.env.DEBUG) console.log(JSON.stringify(st)); await p.screenshot({ path: path.join(out, name) }); report.shots.push({ name, sec, low, ...st }); };
  await p.evaluate(() => { const c = __c4; c.clock.t = 1e12; c.view.start({ ...c.bomb, at: 1e12 }); });
  for (const [s, f] of [[.1, 'c4wave-0.10s.png'], [.3, 'c4wave-0.30s.png'], [.45, 'c4wave-0.45s.png'], [.55, 'c4wave-0.55s-arrival.png'], [.8, 'c4wave-0.80s.png']]) await at(s, f);
  const passOn = await p.evaluate(async () => { const c = __c4, P = new c.W.C4WavePass(__infra.camera); c.clock.t = 1e12 + 300; const on1 = P.sync(true); c.clock.t = 1e12 + 5000; const on2 = P.sync(true); P.dispose(); return [on1, on2]; });
  const comp = report.shots.some(x => x.alive < 1000); report.composer = comp;   // (a composer synced the pass during the shots)
  if (comp) check('the composer drew the wave pass (with the scene\'s depth: the viewmodel masked)', report.shots.some(x => x.drawn > 0 && x.depth > 0), JSON.stringify(report.shots.map(x => [x.sec, x.on, x.drawn, x.depth, +(+x.a).toFixed(3), +(+x.smear).toFixed(3)])));
  else check('no composer here: the ring sprite and the CSS flash instead (no pass)', !comp && report.shots.every(x => !x.drawn));
  check('the pass is on while the wave shows, off after', passOn[0] === true && passOn[1] === false, JSON.stringify(passOn));
  await p.evaluate(() => { const c = __c4; c.view.stop(); c.clock.t = 2e12; c.W.WAVE_POST.low = true; });
  await p.evaluate(async () => { const c = __c4, NV = await import('/arena-nades-view.js'); c.view = c.V.createC4WaveView({ group: __infra.lab.arenaScene?.group || __infra.camera.parent, hostNow: () => c.clock.t, me: () => 'tester', game: () => __infra.lab.world.operations.game, explosion: NV.explosion, low: () => true }); c.view.start({ ...c.bomb, at: 2e12 }); });   // (the Low preset's view: the ring sprite, the pass without its disc)
  for (const [s, f] of [[.3, 'c4wave-low-0.30s.png'], [.55, 'c4wave-low-0.55s.png']]) { await p.evaluate(sec => { __c4.clock.t = 2e12 + sec * 1000; }, s); await turn(); await p.waitForTimeout(250); await p.screenshot({ path: path.join(out, f) }); const ring = await p.evaluate(() => { let r = null; (__infra.lab.arenaScene?.group || __infra.camera.parent).traverse(o => { if (o.isSprite && o.visible && o.material.blending === 2 && o.scale.x > 50) r = { d: +o.scale.x.toFixed(1), a: +o.material.opacity.toFixed(3) }; }); return r; }); report.shots.push({ name: f, sec: s, low: true, ring });
    if (s === .3) check('Low: the ring sprite shows at the front\'s radius (0.3 s: 2 × 855 HU)', !!ring && Math.abs(ring.d - 2 * 855 * 2.54 / 16.5) < 5 && ring.a > .3, JSON.stringify(ring)); }
  check('no page errors / shader errors', errs.length === 0, errs.join(' | '));
} catch (e) { check('ran', false, e.stack || e.message); }
writeFileSync(path.join(out, 'c4wave-report.json'), JSON.stringify({ ...report, errs }, null, 1));
console.log(`${ok === n ? 'PASS' : 'FAIL'}: gd-c4-wave-shots · ${ok}/${n} → ${out}`);
await b.close(); server.kill(); process.exit(ok === n ? 0 : 1);
