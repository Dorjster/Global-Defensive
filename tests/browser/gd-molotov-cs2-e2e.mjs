// b13 fx2 molotov: the molotov's and the incendiary's inferno against the owner's CS2 recording (a Cache molotov lineup),
// in real browsers (muted), on the CS2 map file with the imported CS2 assets (GD_ASSETS_DIR / GD_MAPS_DIR). Practice,
// hosted on LAN, with a guest: the host throws (practice rethrow: no money needed), both computers draw the same fire.
//  · look  — the molotov at the moments of the recording: the bottle-break burst (0.15 s), full spread (2 s, 10 m and 5 m),
//            the edge close-up (the magenta / purple boundary, 3 s), dying (6.5 s), burnt out with the scorch (8.5 s); the
//            incendiary at 0.15 / 2 / 6.5 s; the guest's view of the molotov at 2 s. Checked: the guest's flames are the
//            host's (the same cells, from the same seed: positions equal), the guest draws the fire (its fire view's stats).
//  · smoke — a molotov, then a smoke on it at 1.5 s: the flames go out on both computers (the host's mask, g.xm / 'out').
//  · perf  — two fires burning (a molotov and an incendiary 6 m apart) in view for 4 s: the frames drawn (rAF), p50 / p95,
//            at the MacBook Air's 1470×956 @ 2× (as gd-perf-stress.mjs), headed. Gate: p95 ≤ 17.5 ms (60 fps with jitter).
// Writes <out>/molotov-<preset>.json and the frames; the sheet tool (tests/browser/gd-molotov-ref-sheet.mjs) puts them next
// to the recording's frames. The round's freeze time is 0 (practice: freezetime 0).
//   GD_MAPS_DIR=<maps> GD_ASSETS_DIR=<assets> [MAP=cache] [PRESET=Medium] [MODES=look,smoke,perf] [SPOT=<callout>]
//     node tests/browser/gd-molotov-cs2-e2e.mjs <repo-root> <out-dir>
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import { mkdtempSync, mkdirSync, existsSync, writeFileSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root = '.', out = path.join(os.tmpdir(), 'gd-molotov-e2e')] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const MAPS = process.env.GD_MAPS_DIR || path.join(root, 'user-maps'), ASSETS = process.env.GD_ASSETS_DIR || path.join(root, 'user-assets'), MAP = process.env.MAP || 'cache', PRESET = process.env.PRESET || 'Medium';
const MODES = (process.env.MODES || 'look,smoke,perf').split(','), SPOT = process.env.SPOT || '';
if (!existsSync(path.join(MAPS, MAP + '.bsp')) && !existsSync(path.join(MAPS, MAP + '.glb'))) { console.log('SKIP: no ' + MAP + ' map file in ' + MAPS); process.exit(0); }
const HU = 2.54 / 16.5, TAG = PRESET.replace(/\s/g, '');
const server = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'GDMOLO', HOST_KEY: 'k', GD_MAPS_DIR: MAPS, GD_ASSETS_DIR: ASSETS, CAMPAIGN_SAVE: path.join(mkdtempSync(path.join(os.tmpdir(), 'gdmo-')), 's.json') }, stdio: ['ignore', 'pipe', 'pipe'] });
process.on('exit', () => { try { server.kill(); } catch {} });
let serr = ''; server.stderr.on('data', d => { serr += d; });
const base = await new Promise((r, j) => { const t = setTimeout(() => j(Error('no server: ' + serr.slice(-300))), 120000); server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) { clearTimeout(t); r('http://127.0.0.1:' + m[1]); } }); });
const browsers = [], launch = headless => chromium.launch({ headless, executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--mute-audio', '--use-angle=metal', '--autoplay-policy=no-user-gesture-required'] });
let ok = 0, n = 0; const errs = [], report = { map: MAP, preset: PRESET }; const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 400) : '')); };
async function open(who, w, h, dsf, headless) { const bw = await launch(headless); browsers.push(bw); const p = await (await bw.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dsf })).newPage(); p.on('pageerror', e => errs.push(who + ': ' + e.message)); p.on('dialog', d => d.accept());
  p.on('console', m => { if (m.type() === 'error' && /shader|program|webgl|SyntaxError|does not provide/i.test(m.text())) errs.push(who + ': ' + m.text().slice(0, 300)); });
  await p.addInitScript(([n, pr]) => { localStorage.setItem('infra-face', 'smile'); localStorage.setItem('infra-name', n); localStorage.setItem('infra-face-name', n); localStorage.setItem('infra-player-preferences', JSON.stringify({ graphics: pr === 'Very Low' ? 'Low' : pr, gdPreset: pr })); }, [who, PRESET]);
  if (process.env.PROBE) await p.addInitScript(() => { globalThis.__lt = []; try { new PerformanceObserver(l => { for (const e of l.getEntries()) __lt.push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ type: 'longtask', buffered: true }); } catch {} });
  await p.goto(base + '/', { timeout: 120000 }); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 120000 }); await p.waitForTimeout(800); return p; }
const perfOnly = MODES.length === 1 && MODES[0] === 'perf';
const host = await open('Host', perfOnly ? 1470 : 1280, perfOnly ? 956 : 800, perfOnly ? 2 : 1, false), guest = perfOnly ? null : await open('Guest', 960, 600, 1, true);
const pages = guest ? [host, guest] : [host];
try {
  await host.evaluate(() => document.querySelector('[data-start=arena]').click()); await host.waitForTimeout(400); await host.selectOption('#ss-ar-kind', 'practice');
  await host.selectOption('#ss-ar-map', MAP); await host.selectOption('#ss-ar-bots', '0').catch(() => {}); await host.evaluate(() => (document.getElementById('ss-ar-host') || document.getElementById('ss-ar-solo')).click());
  await host.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), null, { timeout: 300000 });
  if (guest) { const code = await host.evaluate(() => __infra.lab.lan.roomCode); check('the host\'s practice room is on LAN', !!code, code);
    await guest.evaluate(() => document.querySelector('[data-start=join]').click()); await guest.waitForSelector('#ss-code'); await guest.fill('#ss-jname', 'Guest'); await guest.fill('#ss-code', code); await guest.evaluate(() => document.getElementById('ss-join').click());
    await guest.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), null, { timeout: 300000 }); }
  await host.evaluate(() => __infra.lab.lan.act({ type: 'arena', action: { type: 'practice', settings: { freezetime: 0 } } })).catch(() => {});
  for (const p of pages) await p.evaluate(() => { document.querySelector('#ar-buy [data-act="close"]')?.click(); __infra.lab.campaignUI?.close?.(); __infra.lab.arenaUI?.buy?.(false); if (!document.getElementById('ar-team')?.hidden) __infra.lab.arenaUI?.teamMenu?.(false); __infra.lab.enter?.(); });
  await host.waitForTimeout(2500);
  for (const p of pages) await p.addStyleTag({ content: '#gd-recoil{display:none!important}' });
  const mi = await host.evaluate(async map => { const { ARENA_MAPS } = await import('/arena-maps.js'); let tris = 0; __infra.lab.arenaScene?.group?.traverse?.(o => { if (o.isMesh && o.geometry?.index) tris += o.geometry.index.count / 3; }); return { fromFile: !!ARENA_MAPS[map].fromFile, tris: Math.round(tris), preset: String(__infra.lab.graphics?.mode?.() || '') }; }, MAP);
  check('the CS2 ' + MAP + ' map file is in use (tris in the millions)', mi.fromFile && mi.tris > 5e5, JSON.stringify(mi)); report.map = mi;
  const atl = await host.waitForFunction(() => __gdFire?.source === 'cs2' || (__gdFire && !__gdFire.mesh.visible && performance.now() > 0 && __gdFire.source), null, { timeout: 15000 }).then(() => host.evaluate(() => __gdFire.source)).catch(() => 'none');
  check('CS2\'s own fire pictures are drawn (the imported atlas)', atl === 'cs2', atl);
  // A spot: an open floor next to the named callout (or the first that works) — flat over a fire's reach.
  const spot = await host.evaluate(async want => { const { ARENA_MAPS } = await import('/arena-maps.js'), { ARENA } = await import('/facility-layout.js'), G = __infra.lab.world.operations.game, M = ARENA_MAPS[G.arena.map];
    const C = (M.callouts || []).slice().sort((a, b) => (b.name === want) - (a.name === want)), starts = [...C.map(c => [c.x, c.z, c.name]), ...(M.t || []).map(s => [s[0], s[1], 'T spawn']), ...(M.ct || []).map(s => [s[0], s[1], 'CT spawn'])];
    for (const [sx, sz, name] of starts) for (let r = 0; r <= 16; r += 4) for (let k = 0; k < 8; k++) { const x0 = sx + Math.cos(k) * r, z0 = sz + Math.sin(k) * r, f0 = M.nav.floorAt(x0, z0); if (!Number.isFinite(f0)) continue;
      let flat = true; for (let i = -3; i <= 3 && flat; i++) for (let j = -3; j <= 3; j++) { const f = M.nav.floorAt(x0 + i * 3.5, z0 + j * 3.5); if (!Number.isFinite(f) || Math.abs(f - f0) > .6) { flat = false; break; } } if (!flat) continue;
      for (let q = 0; q < 16; q++) { const a = q / 16 * Math.PI * 2; let good = true; for (let d = 4; d <= 66; d += 4) { const f = M.nav.floorAt(x0 + Math.sin(a) * d, z0 + Math.cos(a) * d); if (!Number.isFinite(f) || Math.abs(f - f0) > 3) { good = false; break; } } if (!good) continue;
        return { name, to: [ARENA.cx + x0, f0, ARENA.cz + z0], dir: [Math.sin(a), Math.cos(a)], names: C.map(c => c.name).join('|') }; } }
    return null; }, SPOT);
  check('an open spot on ' + MAP + ' to throw onto', !!spot, JSON.stringify(spot)); if (!spot) throw Error('no spot'); report.spot = spot;
  const M10 = 394 * HU, EYE = 64 * HU;
  const throwAt = (kind, dx = 0, dz = 0) => host.evaluate(([kind, to, dx, dz]) => __infra.lab.lan.act({ type: 'arena', action: { type: 'throw', kind, x: to[0] + dx, y: to[1] + 3, z: to[2] + dz, dx: 0, dy: -1, dz: 0.001, strength: 'short', vx: 0, vy: 0, vz: 0, rethrow: true } }), [kind, spot.to, dx, dz]);
  const fireOf = (p, kind) => p.evaluate(k => { const g = (__infra.lab.world.operations.game.combat?.nades || []).filter(n => n.kind === k && n.phase !== 'air').pop(); return g ? { id: g.id, x: g.x, y: g.y, z: g.z, phase: g.phase, xm: g.xm >>> 0, firedAt: g.firedAt } : null; }, kind);
  const waitPhase = (p, kind, ph, ms = 8000) => p.waitForFunction(([k, ph]) => (__infra.lab.world.operations.game.combat?.nades || []).some(n => n.kind === k && n.phase === ph), [kind, ph], { timeout: ms }).then(() => true).catch(() => false);
  // the camera: D from the fire, `up` over its floor, from the spot's open side, looking `look` over the fire's middle (a turn of `yaw` round it)
  const view = (p, at, D, up, look = 1.2, yaw = 0) => p.evaluate(({ at, D, up, look, yaw, dir }) => { const c = Math.cos(yaw), s = Math.sin(yaw), dx = dir[0] * c - dir[1] * s, dz = dir[0] * s + dir[1] * c, eye = [at[0] + dx * D, at[1] + up, at[2] + dz * D];
    __infra.lab.look(eye[0], eye[2], at[0], at[1] + look, at[2], eye[1]); __infra.camera.position.set(eye[0], eye[1], eye[2]); __infra.camera.lookAt(at[0], at[1] + look, at[2]); }, { at, D, up, look, yaw, dir: spot.dir });
  let T0 = 0; const frames = []; const shot = async (p, name, label, at, D, up, look, yaw, pre = false) => { if (!pre) for (let k = 0; k < 2; k++) { await view(p, at, D, up, look, yaw); await p.waitForTimeout(30); } const age = +((await host.evaluate(() => performance.now()) - T0) / 1000).toFixed(2), st = await host.evaluate(() => { const C = __infra.lab.world.operations.game.combat; return (C?.nades || []).filter(n => n.phase !== 'gone' && n.phase !== 'air').map(n => n.kind + ':' + n.phase + ':' + ((C.clock - (n.firedAt || 0)) / 1000).toFixed(2) + 's:xm' + (n.xm >>> 0) + ':fe' + n.fe).join(' '); }); console.log('  frame ' + name + ' · ' + age + ' s after seen · host: ' + st); const f = path.join(out, name + '.jpg'); await p.screenshot({ path: f, type: 'jpeg', quality: 90 }); frames.push({ name, label, f, age }); return f; };
  const edgeView = (p, e, o, D, up) => p.evaluate(({ e, o, D, up }) => { let dx = e[0] - o[0], dz = e[2] - o[2]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; const eye = [e[0] + dx * D, e[1] + up, e[2] + dz * D];
    __infra.lab.look(eye[0], eye[2], e[0] - dx * 1.2, e[1], e[2] - dz * 1.2, eye[1]); __infra.camera.position.set(eye[0], eye[1], eye[2]); __infra.camera.lookAt(e[0] - dx * 1.2, e[1], e[2] - dz * 1.2); }, { e, o, D, up });
  // the mean brightness of the screen's middle (where the camera looks: the fire's middle), from a PNG screenshot decoded in the page (b13 fx2 review: the scorch check)
  const lumC = async p => { const vp = p.viewportSize(); const b = await p.screenshot({ type: 'png', clip: { x: Math.round(vp.width * .3), y: Math.round(vp.height * .4), width: Math.round(vp.width * .4), height: Math.round(vp.height * .16) } });
    return p.evaluate(async s => { const im = await createImageBitmap(await (await fetch('data:image/png;base64,' + s)).blob()), c = new OffscreenCanvas(im.width, im.height), x = c.getContext('2d'); x.drawImage(im, 0, 0); const d = x.getImageData(0, 0, im.width, im.height).data; let L = 0; for (let i = 0; i < d.length; i += 4) L += .299 * d[i] + .587 * d[i + 1] + .114 * d[i + 2]; return +(L / (d.length / 4)).toFixed(2); }, b.toString('base64')); };
  const at = async (t0, ms) => { const now = await host.evaluate(() => performance.now()); if (t0 + ms > now) await host.waitForTimeout(t0 + ms - now); };
  const settle = () => host.waitForFunction(() => !(__infra.lab.world.operations.game.combat?.nades || []).some(n => n.phase !== 'gone' && n.kind !== 'smoke'), null, { timeout: 30000 }).catch(() => {});
  const clearAll = async () => { await settle(); for (const p of pages) await p.evaluate(() => __gdFire.clear()); };
  if (MODES.includes('look')) {
    for (const kind of ['molotov', 'incendiary']) {
      for (let k = 0; k < 2; k++) { await view(host, spot.to, M10 * .55, EYE * 1.1, 1.0); await host.waitForTimeout(40); }   // (aimed before the throw: the burst's frame is taken the moment it goes off)
      const r = await throwAt(kind); check(`the ${kind} is thrown (practice rethrow, hosted on LAN)`, !r?.error, JSON.stringify(r));
      check(`the ${kind} burns on the host`, await waitPhase(host, kind, 'fire')); const t0 = T0 = await host.evaluate(() => performance.now()); const g = await fireOf(host, kind); const F = [g.x, g.y, g.z];
      const edge = await host.evaluate(async ([k, dir]) => { const N = await import('/arena-nades.js'), g = (__infra.lab.world.operations.game.combat?.nades || []).find(n => n.kind === k && n.phase !== 'air'); const F = N.infernoFlames(__infra.lab.arenaScene.boxes, g.x, g.z, g.y, g); let b = F[0], d0 = -Infinity; for (const c of F) { const d = (c[0] - g.x) * dir[0] + (c[1] - g.z) * dir[1]; if (d > d0) { d0 = d; b = c; } } return [b[0], b[2], b[1]]; }, [kind, spot.dir]);   // (the rim flame out along the spot's open side: the camera stands on floor known open — b13: the farthest flame overall put it in a wall)
      await shot(host, kind + '-0.15', 'GD ' + kind + ' the burst', F, 0, 0, 0, 0, true);
      await at(t0, 2000); await shot(host, kind + '-2', 'GD ' + kind + ' 2 s: full spread, 10 m', F, M10, EYE, 1.2);
      await shot(host, kind + '-2n', 'GD ' + kind + ' 2 s: full spread, 5 m (as the recording)', F, M10 * .5, EYE * 1.25, .6);
      if (guest) {
        if (kind === 'molotov') await shot(guest, kind + '-2-guest', 'GD molotov 2 s on the LAN guest', F, M10 * .6, EYE * 1.3, .6, .5); }
      if (guest) { await waitPhase(guest, kind, 'fire'); const gs = await guest.evaluate(async ([k]) => { const N = await import('/arena-nades.js'), g = (__infra.lab.world.operations.game.combat?.nades || []).find(n => n.kind === k && n.phase !== 'air' && n.phase !== 'gone'); if (!g) return null; const F = N.infernoFlames(__infra.lab.arenaScene.boxes, g.x, g.z, g.y, g); return { cells: F.map(c => [c[0], c[1], c[2], c[3]].join(',')).join(';'), fires: __gdFire.stats.fires, drawn: __gdFire.mesh.geometry.instanceCount, visible: __gdFire.mesh.visible }; }, [kind]);
        const hs = await host.evaluate(async ([k]) => { const N = await import('/arena-nades.js'), g = (__infra.lab.world.operations.game.combat?.nades || []).find(n => n.kind === k && n.phase !== 'air' && n.phase !== 'gone'); if (!g) return { cells: '', n: 0 }; const F = N.infernoFlames(__infra.lab.arenaScene.boxes, g.x, g.z, g.y, g); return { cells: F.map(c => [c[0], c[1], c[2], c[3]].join(',')).join(';'), n: F.length }; }, [kind]);
        check(`the guest draws the host's ${kind} fire: the same ${hs.n} flames (cells) from the same seed`, !!gs && gs.cells === hs.cells && gs.visible && gs.fires >= 1, JSON.stringify({ host: hs.n, guestSame: gs?.cells === hs.cells, guest: gs && { fires: gs.fires, drawn: gs.drawn, visible: gs.visible } }));
      }   // (b13 fx2 review: checked after the host's 2 s shots, while it burns — run before them it pushed the 2 s frames ~3 s late under load)
      if (kind === 'molotov') {
        await at(t0, 3000); await shot(host, kind + '-3e', 'GD molotov 3 s: the edge, close', F, M10 * .4, EYE * .9, .2); report.edge = edge; }   // (b13: from the spot's open side, low and near — the fire's near rim in front, as the recording's; the old view from past the farthest flame stood in the Back planters)
      await at(t0, 6500); await shot(host, kind + '-6.5', 'GD ' + kind + ' 6.5 s: dying', F, M10 * .6, EYE * 1.1, .8);
      if (process.env.PROBE) console.log('  long tasks since the burst (start ms after it, ms): ' + JSON.stringify(await host.evaluate(t0 => __lt.filter(e => e[0] > t0 - 500 && e[1] > 120).map(e => [e[0] - Math.round(t0), e[1]]), t0)));
      if (kind === 'molotov') { await at(t0, 9000); await shot(host, kind + '-9', 'GD molotov 9 s: burnt out, the scorch', F, M10 * .55, EYE * 1.2, 0); if (process.env.PROBE) { console.log('  at 9 s: ' + JSON.stringify(await host.evaluate(() => ({ lights: __gdFire.lights.map(l => +l.intensity.toFixed(2)), drawn: __gdFire.mesh.geometry.instanceCount, decals: (() => { let n = 0; __infra.scene.traverse(o => { if (o.visible && /decal|scorch|blood|splat/i.test(o.name || '')) n++; }); return n; })() })))); await host.evaluate(() => { __gdFire.mesh.material.visible = false; }); await host.waitForTimeout(60); await host.screenshot({ path: path.join(out, 'molotov-9-nofire.jpg'), type: 'jpeg', quality: 90 }); await host.evaluate(() => { __gdFire.mesh.material.visible = true; }); } }
      if (kind === 'molotov') {   // (b13 fx2 review) burnt out: the scorch stays and darkens the floor where it burned — CS2's molotov_groundfire_projected (scortch_projected_directional) / GD's scorch, SCORCH_S
        await at(t0, 12500); await shot(host, kind + '-12.5', 'GD molotov 12.5 s: burnt out, the scorch (top down)', F, M10 * .3, EYE * 2.2, 0); const L1 = await lumC(host);
        await host.evaluate(() => { __gdFire.mesh.material.visible = false; }); await host.waitForTimeout(80); const L0 = await lumC(host); await host.screenshot({ path: path.join(out, 'molotov-12.5-noscorch.jpg'), type: 'jpeg', quality: 90 }); await host.evaluate(() => { __gdFire.mesh.material.visible = true; });
        report.scorch = { with: L1, without: L0 }; check('burnt out (12.5 s): the scorch darkens the floor where the fire burned (mean brightness with / without it ≤ 0.85)', L1 <= L0 * .85, JSON.stringify(report.scorch)); }
      report[kind] = await host.evaluate(() => ({ ...__gdFire.stats, source: __gdFire.source }));
      await clearAll(); }
  }
  if (MODES.includes('smoke')) {
    await throwAt('molotov'); check('a molotov burns (for the smoke)', await waitPhase(host, 'molotov', 'fire')); const g = await fireOf(host, 'molotov'); const t0 = await host.evaluate(() => performance.now());
    await at(t0, 1500);
    // (b13 fx2 review: the old wait passed on a fire that had simply burnt out ('gone' / missing) — under load the smoke could land
    // after the 7 s inferno. Now: the fire must still burn when the smoke goes, and each computer must see it put out — 'out' or
    // flames masked off (xm) — watched every frame from before the throw, so a short 'out' is not missed.)
    const burning = await host.evaluate(id => (__infra.lab.world.operations.game.combat?.nades || []).find(n => n.id === id)?.phase === 'fire', g.id);
    check('the molotov still burns when the smoke is thrown on it', burning);
    await Promise.all(pages.map(p => p.evaluate(id => { window.__mOut = false; const tick = () => { const f = (__infra.lab.world.operations.game.combat?.nades || []).find(n => n.id === id); if (f && (f.phase === 'out' || (f.xm >>> 0) !== 0)) { window.__mOut = true; return; } requestAnimationFrame(tick); }; tick(); }, g.id)));
    await host.evaluate(([x, y, z]) => __infra.lab.lan.act({ type: 'arena', action: { type: 'throw', kind: 'smoke', x, y: y + 3, z, dx: 0, dy: -1, dz: 0.001, strength: 'short', vx: 0, vy: 0, vz: 0, rethrow: true } }), [g.x, g.y, g.z]);
    const outOn = await Promise.all(pages.map(p => p.waitForFunction(() => window.__mOut === true, null, { timeout: 6000 }).then(() => true).catch(() => false)));
    check('a smoke on the molotov puts its flames out on ' + (guest ? 'both computers' : 'the host'), outOn.every(Boolean), JSON.stringify(outOn));
    await host.waitForTimeout(500); await shot(host, 'smoke-out', 'GD smoke on the molotov: put out', [g.x, g.y, g.z], M10 * .7, EYE * 1.2, 1.0);
    if (guest) { const gx = await guest.evaluate(() => __gdFire.stats); report.smokeGuest = gx; }
    await host.waitForTimeout(3000); await clearAll();
  }
  if (MODES.includes('perf')) {
    const d = 40 * HU * 3;   // (two fires 6 m apart)
    const measure = () => host.evaluate(async ([to, D, up, dir]) => { const T = []; let last = performance.now(); const t1 = last + 4000; const eye = [to[0] + dir[0] * D, to[1] + up, to[2] + dir[1] * D];
      await new Promise(r => { const f = now => { T.push(now - last); last = now; __infra.lab.look(eye[0], eye[2], to[0], to[1] + 1, to[2], eye[1]); if (now < t1) requestAnimationFrame(f); else r(); }; requestAnimationFrame(f); });
      T.shift(); const s = T.slice().sort((a, b) => a - b), q = x => +s[Math.min(s.length - 1, Math.floor(s.length * x))].toFixed(2); let lit = 0; for (const l of __gdFire.lights) if (l.intensity > 0) lit++;
      return { frames: T.length, fps: +(T.length / (T.reduce((a, b) => a + b, 0) / 1000)).toFixed(1), p50: q(.5), p95: q(.95), p99: q(.99), max: +s.at(-1).toFixed(1), fires: (__infra.lab.world.operations.game.combat?.nades || []).filter(n => n.phase === 'fire').length, drawn: __gdFire.mesh.geometry.instanceCount, lights: lit, calls: __infra.renderer.info.render.calls, ratio: __infra.renderer.getPixelRatio() }; }, [spot.to, M10 * .9, EYE, spot.dir]);
    await host.waitForFunction(() => !(__infra.lab.world.operations.game.combat?.nades || []).some(n => n.kind === 'smoke' && n.phase !== 'gone'), null, { timeout: 30000, polling: 250 }).catch(() => {});   // (b13 integrate: the smoke test's cloud still lies on the spot for ~18 s, and with the b13 spill it now covers the perf throws, which it puts out as in CS2 — wait it out)
    await view(host, spot.to, M10 * .9, EYE, 1.0); await host.waitForTimeout(600); const base = await measure();   // (b13 fx2 review: the same view and loop with no fire, just before — other lanes' load shows in both)
    if (process.env.PERF_DENSITY) await host.evaluate(async ([P, o]) => { const V = await import('/gd-fire-view.js'); for (const kv of o.split(',')) { const [k, v] = kv.split(':'); V.DENSITY[P][k] = +v; } }, [PRESET, process.env.PERF_DENSITY]);   // (b13 fx2 review: PERF_DENSITY=center:8,fancy:4 — compare a preset's counts)
    const pt = [await throwAt('molotov', -d / 2, 0), await throwAt('incendiary', d / 2, 0)].map(r => JSON.stringify(r?.error || r?.message || r).slice(0, 80)), pw = [await waitPhase(host, 'molotov', 'fire'), await waitPhase(host, 'incendiary', 'fire')]; console.log('  perf throws ' + pt.join(' | ') + ' · burning ' + pw.join(',')); await host.waitForTimeout(900);
    await view(host, spot.to, M10 * .9, EYE, 1.0);
    const fr = await measure();
    report.perf = fr; report.perfBase = base; const f = path.join(out, 'perf-' + TAG + '.jpg'); await host.screenshot({ path: f, type: 'jpeg', quality: 80 }); frames.push({ name: 'perf', label: 'two fires ' + PRESET, f });
    check(`${PRESET}: two fires burning hold 60 fps (p95 ${fr.p95} ms, ${fr.fps} fps, ${fr.fires} fires, ${fr.drawn} sprites drawn; no fire: p95 ${base.p95} ms, ${base.fps} fps)`, fr.fires >= 2 && fr.fps >= 59 && (fr.p95 <= 17.5 || fr.p95 <= base.p95 + 1), JSON.stringify({ fire: fr, noFire: base }));   // (b13 fx2 review: p95 ≤ 17.5 ms, or within 1 ms of the same view without fire when other lanes' load lifts both)
    await clearAll();
  }
  report.frames = frames.map(f => ({ name: f.name, label: f.label, file: f.f, age: f.age }));
} catch (e) { check('run', false, e.stack || e.message); }
finally { report.errs = errs; writeFileSync(path.join(out, 'molotov-' + TAG + '.json'), JSON.stringify(report, null, 1)); for (const b of browsers) await b.close().catch(() => {}); server.kill(); }
check('no page errors', !errs.length, errs.slice(0, 5).join(' | '));
console.log((ok === n ? 'PASS' : 'FAIL') + ': gd-molotov-cs2-e2e · ' + ok + '/' + n); process.exit(ok === n ? 0 : 1);
