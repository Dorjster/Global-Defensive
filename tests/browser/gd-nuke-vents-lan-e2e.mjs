// b15 ITEM 7 — Nuke's vents over LAN, in the real game (muted). Two browsers: Darja hosts Defuse on the imported CS2
// Nuke (no bots, freeze time 0, 5-minute rounds, round 1 started at once), Bob joins (Darja T, Bob CT). Bob is put in the vents
// (lab.look, crouched eye) and walks every duct route with real keys — W held, steered with real mouse moves (the game's
// own look handler) — run, walked (Shift), crouch-run (Ctrl) and crouch-walked (Ctrl + Shift); then A's grille is shot and he drops down
// the shaft from A into the ducts and runs on to the secret mouth. Checks:
//  V1 the imported CS2 Nuke is loaded (millions of triangles a frame, or the server read the map file), with its hull zones;
//  V2 every duct route run, walked, crouch-run and crouch-walked gets through (never stuck), and once in the ducts Bob is never in the real player lines
//     past the first 0.3 s (CS2's 16 HU hull: arena-maps.js hullOf, the game's own scene boxes);
//  V3 the host (authoritative) sees Bob where he is at each route's end (its pose of Bob within 2.5 units of his own);
//  V4 Darja's client puts Bob's steps in the ducts on CS2's metal vent (its scene's surfaceAt at Bob's pose: metalvent,
//     event step.metalvent = CT_MetalVent.StepLeft, resolved to imported CS2 files);
//  V5 A's grille, shot, breaks for everyone (host), and Bob drops through the shaft into the ducts and runs to the secret mouth.
//   GD_MAPS_DIR=<maps> GD_ASSETS_DIR=<assets> node tests/browser/gd-nuke-vents-lan-e2e.mjs <repo-root> <out-dir>
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import { mkdtempSync, mkdirSync, existsSync, writeFileSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root = '.', out = path.join(os.tmpdir(), 'gd-nuke-vents-lan')] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const APP = path.join(os.homedir(), 'Library/Application Support/Global Defensive');
const MAPS = process.env.GD_MAPS_DIR || path.join(APP, 'maps'), ASSETS = process.env.GD_ASSETS_DIR || path.join(APP, 'assets');
if (!existsSync(path.join(MAPS, 'nuke.bsp'))) { console.log('SKIP: no imported nuke map in ' + MAPS); process.exit(0); }
const slog = [], server = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'GDNVL1', HOST_KEY: 'k', GD_DATA_DIR: mkdtempSync(path.join(os.tmpdir(), 'gd-nv-data-')), CAMPAIGN_SAVE: path.join(mkdtempSync(path.join(os.tmpdir(), 'gd-nv-')), 's.json'), GD_ASSETS_DIR: ASSETS, GD_MAPS_DIR: MAPS }, stdio: ['ignore', 'pipe', 'pipe'] });
process.on('exit', () => { try { server.kill(); } catch {} });
server.stderr.on('data', d => slog.push(String(d)));
const base = await new Promise((r, j) => { const t = setTimeout(() => j(Error('no server')), 120000); server.stdout.on('data', d => { slog.push(String(d)); const m = /localhost:(\d+)/.exec(String(d)); if (m) { clearTimeout(t); r('http://127.0.0.1:' + m[1]); } }); });
const browsers = [], launch = () => chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--mute-audio', '--use-angle=metal', '--autoplay-policy=no-user-gesture-required'] });
let ok = 0, n = 0; const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 600) : '')); }; const errs = [];
async function open(who) { const bw = await launch(); browsers.push(bw); const p = await (await bw.newContext({ viewport: { width: 960, height: 600 } })).newPage(); p.on('pageerror', e => errs.push(who + ': ' + e.message)); p.on('dialog', d => d.accept());
  await p.addInitScript(n => { localStorage.setItem('infra-face', 'smile'); localStorage.setItem('infra-name', n); localStorage.setItem('infra-face-name', n); localStorage.setItem('infra-player-preferences', JSON.stringify({ graphics: 'Low' })); }, who);
  await p.goto(base + '/', { waitUntil: 'domcontentloaded', timeout: 120000 }); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 120000 }); await p.waitForTimeout(1200); return p; }
// Hammer routes (x, y; first point's z: the ducts' floor −608, A −416)
const ROUTES = {
  'shaft → secret mouth': [[470, -1436, -608], [644, -1436], [644, -1530], [644, -1600]],
  'shaft → ramp mouth': [[470, -1436, -608], [772, -1436], [772, -1376], [1030, -1376], [1100, -1376]],
  'ramp mouth → secret mouth': [[1030, -1376, -608], [772, -1376], [772, -1436], [644, -1436], [644, -1530], [644, -1600]],
  'secret mouth → shaft': [[644, -1520, -608], [644, -1436], [490, -1436]],   // (to the shaft's foot: its ladder is just past it)
};
const MODES = { run: [], walk: ['ShiftLeft'], 'crouch-run': ['ControlLeft'], 'crouch-walk': ['ControlLeft', 'ShiftLeft'] };   // (CS2's ducts: 82 HU of room — stood in and run through)
const report = { routes: [] };
try {
  const D = await open('Darja'), B = await open('Bob');
  await D.evaluate(() => document.querySelector('[data-start=arena]').click()); await D.waitForTimeout(400); await D.selectOption('#ss-ar-kind', 'defuse'); await D.selectOption('#ss-ar-map', 'nuke'); await D.selectOption('#ss-ar-bots', '0');
  await D.evaluate(() => document.getElementById('ss-ar-host').click()); await D.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), null, { timeout: 300000 });
  const code = await D.evaluate(() => __infra.lab.lan.roomCode);
  await B.evaluate(() => document.querySelector('[data-start=join]').click()); await B.waitForSelector('#ss-code'); await B.fill('#ss-jname', 'Bob'); await B.fill('#ss-code', code); await B.evaluate(() => document.getElementById('ss-join').click());
  await B.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), null, { timeout: 300000 }); await B.waitForTimeout(3000);
  for (const P of [D, B]) if (await P.evaluate(() => { const e = document.getElementById('start-screen'); return !!e && !e.hidden; })) await P.keyboard.press('Escape');
  const act = (p, a) => p.evaluate(a => __infra.lab.lan.act({ type: 'arena', action: a }).catch(e => ({ error: e.message })), a);
  for (const [P, who, side] of [[D, 'darja', 't'], [B, 'bob', 'ct']]) { const opened = await P.waitForFunction(() => !document.getElementById('ar-team')?.hidden && !!document.querySelector('#ar-team .side.t'), null, { timeout: 15000 }).then(() => true, () => false);
    if (!opened) await P.evaluate(() => __infra.lab.arenaUI.teamMenu(true)); await P.click('#ar-team .side.' + side); await P.waitForFunction(([k, s]) => __infra.lab.world.operations.game.combat?.d?.teams?.[k] === s, [who, side], { timeout: 10000 }).catch(() => {}); }
  await act(B, { type: 'ready', ready: true }); await act(D, { type: 'settings', freeze: 0 }); await act(D, { type: 'settings', rules: { roundS: 300 } }); await act(D, { type: 'start-match' });   // (a 5-minute round: every route in one round)
  await B.waitForFunction(() => __infra.lab.world.operations.game.combat?.d?.round?.phase === 'live' && __infra.lab.world.operations.game.combat.d.n >= 1, null, { timeout: 20000 }).catch(() => {});
  for (const P of [D, B]) await P.evaluate(() => { document.querySelector('#ar-buy [data-act="close"]')?.click(); try { __infra.lab.arenaUI?.buy?.(false); } catch {} });
  const info = await B.evaluate(async () => { const { ARENA_MAPS } = await import('/arena-maps.js'), Z = ARENA_MAPS.nuke?.hullZones, bx = __infra.lab.arenaScene.boxes;
    return { tris: __infra.renderer.info.render.triangles, map: __infra.lab.world.operations.game.arena?.map, hull: !!bx.hull, vents: Z?.vents || 0, phase: __infra.lab.world.operations.game.combat?.d?.round?.phase }; });
  check(`V1 the imported CS2 Nuke is loaded (${(info.tris / 1e6).toFixed(2)} M triangles a frame) with its hull zones (${info.vents} vent floors) in the scene`, info.map === 'nuke' && info.hull && info.vents > 50 && (info.tris > 1e6 || /"file":\s*true/.test(slog.join(''))), JSON.stringify(info));
  // Bob's page: the helpers (Hammer → scene, the mouse turn, the hull's depth) and the fake pointer lock (the game's own
  // mouse-look handler then takes real mousemove events; nothing is captured in a test browser).
  await B.evaluate(async () => { const { ARENA_MAPS } = await import('/arena-maps.js'), { ARENA } = await import('/facility-layout.js'), MV = await import('/arena-move.js'), M = ARENA_MAPS.nuke, Hm = M.hammer, [W, D] = M.size, bx = __infra.lab.arenaScene.boxes;
    const cv = __infra.renderer.domElement; Object.defineProperty(document, 'pointerLockElement', { configurable: true, get: () => cv }); __infra.lab.enter();
    const sleep = t => new Promise(r => setTimeout(r, t));
    globalThis.__nv = { hg: (hx, hy, hz = -608) => ({ x: (hx - Hm.x0) * Hm.U - W / 2 + ARENA.cx, z: (Hm.y1 - hy) * Hm.U - D / 2 + ARENA.cz, y: (hz - Hm.zLow) * Hm.U }),
      toH: (x, z, y) => [(x - ARENA.cx + W / 2) / Hm.U + Hm.x0, Hm.y1 - (z - ARENA.cz + D / 2) / Hm.U, y / Hm.U + Hm.zLow],
      pen: a => bx.hull ? bx.hull(a.x, a.z, a.y, a.y + MV.MOVE.step + 1e-6, a.y + (a.ducked ? MV.MOVE.duckHeight : MV.MOVE.height) - 1e-6) : 0,
      gain: 1, async turn(tx, tz) { for (let it = 0; it < 8; it++) { const a = __infra.lab.move.am; if (!a) return; const f = new (__infra.camera.position.constructor)(); __infra.camera.getWorldDirection(f);
        const want = Math.atan2(tz - a.z, tx - a.x), have = Math.atan2(f.z, f.x); let e = want - have; while (e > Math.PI) e -= 2 * Math.PI; while (e < -Math.PI) e += 2 * Math.PI; if (Math.abs(e) < .03) return;
        const mx = Math.max(-1500, Math.min(1500, e / (.0021 * this.gain))); document.dispatchEvent(new MouseEvent('mousemove', { movementX: mx, movementY: 0, bubbles: true })); await sleep(30);
        const g = new (__infra.camera.position.constructor)(); __infra.camera.getWorldDirection(g); let got = Math.atan2(g.z, g.x) - have; while (got > Math.PI) got -= 2 * Math.PI; while (got < -Math.PI) got += 2 * Math.PI;
        if (Math.abs(got) > 1e-3 && Math.sign(got) === Math.sign(e)) this.gain = Math.max(.05, Math.min(20, this.gain * Math.abs(got) / Math.abs(mx * .0021 * this.gain))); } } }; });
  // One route: Bob put at its start (standing eye), then W (+ mode keys) held and steered as a player steers: each frame
  // a small mouse move toward the route 24 HU ahead of where he is along it (pure pursuit, the game's own mouse look).
  const walk = (path, keys, maxMs = 30000, start = true) => B.evaluate(async ({ path, keys, maxMs, start }) => { const N = __nv, sleep = t => new Promise(r => setTimeout(r, t)), am = () => __infra.lab.move.am, HUu = 2.54 / 16.5;
    const P = path.map((q, i) => N.hg(q[0], q[1], i === 0 ? q[2] : -608)), seg = []; let tot = 0; for (let i = 1; i < P.length; i++) { seg.push(Math.hypot(P[i].x - P[i - 1].x, P[i].z - P[i - 1].z) / HUu); tot += seg[i - 1]; }
    const at = d => { for (let i = 0; i < seg.length; i++) { if (d <= seg[i]) { const f = d / seg[i]; return [P[i].x + (P[i + 1].x - P[i].x) * f, P[i].z + (P[i + 1].z - P[i].z) * f]; } d -= seg[i]; } return [P[P.length - 1].x, P[P.length - 1].z]; };
    if (start) { const s = P[0], t = P[1]; __infra.lab.look(s.x, s.z, t.x, s.y + 9.8, t.z, s.y + 9.8); await sleep(600); }   // (a standing eye: the game rebuilds the body from the camera, feet a standing eye under it)
    const down = c => dispatchEvent(new KeyboardEvent('keydown', { code: c, key: c === 'KeyW' ? 'w' : c.replace(/Left$/, ''), bubbles: true })), up = c => dispatchEvent(new KeyboardEvent('keyup', { code: c, key: c === 'KeyW' ? 'w' : c.replace(/Left$/, ''), bubbles: true }));
    for (const k of keys) down(k); await sleep(250); await N.turn(P[1].x, P[1].z); down('KeyW');
    let prog = 0, deep = 0, inVent = 0, best = 0, bestAt = performance.now(), lowest = Infinity; const t0 = performance.now(), trace = [];
    try { while (performance.now() - t0 < maxMs) { await sleep(30); const a = am(); if (!a) continue; for (const k of ['KeyW', ...keys]) down(k);
        const h = N.toH(a.x, a.z, a.y); lowest = Math.min(lowest, h[2]); trace.push(h.map(v => Math.round(v)));
        if (Math.abs(h[2] + 608) < 2 && a.onGround) { if ((inVent += 30) > 300) deep = Math.max(deep, N.pen(a)); } else inVent = 0;
        let bd = Infinity, bp = prog; for (let d = prog; d <= Math.min(tot, prog + 48); d += 1) { const q = at(d), e = Math.hypot(q[0] - a.x, q[1] - a.z); if (e < bd) { bd = e; bp = d; } } prog = bp;
        const endP = P[P.length - 1]; if (tot - prog < 4 && Math.hypot(endP.x - a.x, endP.z - a.z) / HUu < 16) return { done: true, ms: performance.now() - t0, end: h, deep, lowest };
        if (prog > best + 4) { best = prog; bestAt = performance.now(); } else if (performance.now() - bestAt > 3000) return { done: false, ms: performance.now() - t0, end: h, deep, lowest, prog, tot, trace: trace.slice(-10) };
        const tg = at(Math.min(tot, prog + 24)), f = new (__infra.camera.position.constructor)(); __infra.camera.getWorldDirection(f); let e = Math.atan2(tg[1] - a.z, tg[0] - a.x) - Math.atan2(f.z, f.x); while (e > Math.PI) e -= 2 * Math.PI; while (e < -Math.PI) e += 2 * Math.PI;
        if (Math.abs(e) > .02) document.dispatchEvent(new MouseEvent('mousemove', { movementX: Math.max(-400, Math.min(400, e * .6 / (.0021 * N.gain))), movementY: 0, bubbles: true })); }
      return { done: false, ms: maxMs, end: N.toH(am().x, am().z, am().y), deep, lowest, prog, tot, trace: trace.slice(-10) };
    } finally { for (const k of ['KeyW', ...keys]) up(k); } }, { path, keys, maxMs, start });
  const hostSees = async () => { await B.waitForTimeout(900); const me = await B.evaluate(() => { const a = __infra.lab.move.am; return a ? [a.x, a.z, a.y] : null; });
    const hp = await D.evaluate(() => { const p = (__infra.lab.lan.players || []).find(x => /bob/i.test(x.name || '')); return p?.pose ? [p.pose.x, p.pose.z, p.pose.y] : null; });
    const surf = hp ? await D.evaluate(hp => __infra.lab.arenaScene.surfaceAt(hp[0], hp[1], hp[2]), hp) : null;
    return { gap: hp && me ? Math.hypot(hp[0] - me[0], hp[1] - me[1]) : 99, surf }; };
  let allOk = true, hostOk = true, surfs = new Set(); const rows = [];
  for (const [name, path] of Object.entries(ROUTES)) for (const [m, keys] of Object.entries(MODES)) {
    const r = await walk(path, keys), hs = await hostSees(); surfs.add(hs.surf);
    const good = r.done && r.deep < .5; if (!good) allOk = false; if (hs.gap >= 2.5) hostOk = false;
    rows.push(`${name} · ${m}: ${r.done ? (r.ms / 1000).toFixed(1) + ' s' : 'STUCK at ' + r.end.map(Math.round).join(',')} · in the lines ≤ ${r.deep.toFixed(2)} · host ${hs.gap.toFixed(2)} u · Darja hears ${hs.surf}`);
    console.log('INFO ' + rows[rows.length - 1]); report.routes.push({ name, mode: m, ...r, host: hs }); }
  check('V2 every duct route, run, walked, crouch-run and crouch-walked with real keys and mouse: through, never stuck, never in the real lines past the first 0.3 s', allOk, rows.filter(r => /STUCK|lines ≤ (0\.[5-9]|[1-9])/.test(r)).join(' | '));
  check('V3 the host sees Bob where he is at each route\'s end (within 2.5 units)', hostOk);
  const ev = await D.evaluate(async () => { const S = await import('/gd-sounds.js'), r = S.gdEvent('step.metalvent'); return { cs: S.EVENTS['step.metalvent']?.cs, files: r?.files?.length || 0, cs2: !!r?.cs2, first: r?.files?.[0] || null }; });
  check('V4 Darja\'s client puts Bob\'s steps in the ducts on CS2\'s metal vent, CT_MetalVent.StepLeft, with CS2 files', surfs.has('metalvent') && ev.cs === 'CT_MetalVent.StepLeft' && ev.files > 0, JSON.stringify({ surfaces: [...surfs], ev }));
  // A's grille: Bob on A over it, looking down, shoots it (his pistol) until the host breaks it; then he drops through.
  const g0 = await B.evaluate(() => { const N = __nv, s = N.hg(400, -1398, -416), a = N.hg(452, -1400, -416), gr = (__infra.lab.arenaScene.boxes.movers || []).filter(b => b.mat === 'crate' && b.role === 'shut');
    const g = gr.reduce((m, b) => Math.hypot((b.minX + b.maxX) / 2 - a.x, (b.minZ + b.maxZ) / 2 - a.z) < Math.hypot((m.minX + m.maxX) / 2 - a.x, (m.minZ + m.maxZ) / 2 - a.z) ? b : m, gr[0]);
    __infra.lab.look(s.x, s.z, (g.minX + g.maxX) / 2, (g.y0 + g.y1) / 2, (g.minZ + g.maxZ) / 2, s.y + 9.8); return gr.map(b => ({ off: b.off, x: (b.minX + b.maxX) / 2, z: (b.minZ + b.maxZ) / 2, y0: b.y0, y1: b.y1, aimed: b === g })); });
  await B.waitForTimeout(600); await B.keyboard.press('Digit2'); await B.waitForTimeout(900); await B.mouse.move(480, 300);
  let broke = false; for (let k = 0; k < 14 && !broke; k++) { await B.mouse.down(); await B.waitForTimeout(60); await B.mouse.up(); await B.waitForTimeout(300);
    broke = await D.evaluate(() => { const N = (__infra.lab.arenaScene.boxes.movers || []).filter(b => b.mat === 'crate' && b.role === 'shut'); return N.some(b => b.off); }); }
  const bobSees = await B.evaluate(() => (__infra.lab.arenaScene.boxes.movers || []).filter(b => b.mat === 'crate' && b.role === 'shut').filter(b => b.off).length);
  const r = broke ? await walk([[400, -1398, -416], [452, -1400], [452, -1436], [644, -1436], [644, -1600]], [], 20000) : { done: false, lowest: 0 }; const hs = await hostSees();
  check('V5 A\'s grille shot breaks for everyone (host and Bob), and Bob runs off A down the shaft into the ducts and on to the secret mouth', broke && bobSees > 0 && r.done && r.lowest < -600 && hs.gap < 2.5, JSON.stringify({ grilles: g0.length, broke, bobSees, done: r.done, ms: r.ms, lowest: r.lowest, end: r.end, host: hs }));
  report.drop = { broke, r, hs };
  check('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
} catch (e) { check('the run finished', false, e.stack || e.message); }
finally { writeFileSync(path.join(out, 'nuke-vents-lan.json'), JSON.stringify(report, null, 1)); for (const b of browsers) await b.close().catch(() => {}); server.kill(); }
console.log(`${ok}/${n} Nuke vents LAN checks passed`); process.exit(ok === n ? 0 : 1);
