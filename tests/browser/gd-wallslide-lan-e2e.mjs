// b13 wallslide over LAN, in the real game (the owner: "if we collide to a map's wall we shouldn't stop — going right or
// left is decided by the angle"). Two browsers (muted): Darja hosts Defuse on an imported CS2 map (no bots, freeze time
// 0, round 1 started at once), Bob joins (Darja T, Bob CT). In Bob's page the test finds walls of the map (its own collision as the scene
// loaded it: arenaScene.boxes, the CS2 wall triangles in boxes.nadeMesh) standing 12°–45° off the grid, puts Bob in front
// of each one (lab.look, as gd-lan-e2e places a guest), turned 45° off the wall's normal, and holds W with real key
// events. Checks:
//  W1 the imported CS2 map is loaded (millions of triangles drawn, or the server read the map file);
//  W2 at most walls (75 %) Bob slides along the wall at 70 % or more of the pace arena-move.js gives for a flat wall at
//     that push angle (CS2: Source's TryPlayerMove clips the velocity on the wall's plane) — the movement as the game runs
//     it (sub-tick clock, scene, doors), not a lab copy;
//  W3 the host (authoritative) sees Bob where Bob is: the room's pose of Bob is within 2.5 units of Bob's own once he has
//     come to rest after each slide (the host's pose check never pulled him back), and it moved along the wall too.
//   node tests/browser/gd-wallslide-lan-e2e.mjs <repo-root> <out-dir> [map=overpass] [walls=8]
// Needs the CS2 maps imported into the app folder (GD_MAPS_DIR / GD_ASSETS_DIR: the app's own); skipped without them.
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import { mkdtempSync, mkdirSync, existsSync, writeFileSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root = '.', out = path.join(os.tmpdir(), 'gd-wallslide-lan'), ...rest] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const opt = Object.fromEntries(rest.map(a => a.split('='))), MAP = opt.map || 'overpass', NW = +(opt.walls || 8);
const APP = path.join(os.homedir(), 'Library/Application Support/Global Defensive');
const MAPS = process.env.GD_MAPS_DIR || path.join(APP, 'maps'), ASSETS = process.env.GD_ASSETS_DIR || path.join(APP, 'assets');
if (!existsSync(path.join(MAPS, MAP + '.bsp'))) { console.log('SKIP: no imported ' + MAP + ' map in ' + MAPS); process.exit(0); }
const slog = [], server = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'GDWSL1', HOST_KEY: 'k', GD_DATA_DIR: mkdtempSync(path.join(os.tmpdir(), 'gd-ws-data-')), CAMPAIGN_SAVE: path.join(mkdtempSync(path.join(os.tmpdir(), 'gd-ws-')), 's.json'), GD_ASSETS_DIR: ASSETS, GD_MAPS_DIR: MAPS }, stdio: ['ignore', 'pipe', 'pipe'] });
process.on('exit', () => { try { server.kill(); } catch {} });
server.stderr.on('data', d => slog.push(String(d)));
const base = await new Promise((r, j) => { const t = setTimeout(() => j(Error('no server')), 120000); server.stdout.on('data', d => { slog.push(String(d)); const m = /localhost:(\d+)/.exec(String(d)); if (m) { clearTimeout(t); r('http://127.0.0.1:' + m[1]); } }); });
const browsers = [], launch = () => chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--mute-audio', '--use-angle=metal', '--autoplay-policy=no-user-gesture-required'] });
let ok = 0, n = 0; const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 400) : '')); }; const errs = [];
async function open(who) { const bw = await launch(); browsers.push(bw); const p = await (await bw.newContext({ viewport: { width: 960, height: 600 } })).newPage(); p.on('pageerror', e => errs.push(who + ': ' + e.message)); p.on('dialog', d => d.accept());
  await p.addInitScript(n => { localStorage.setItem('infra-face', 'smile'); localStorage.setItem('infra-name', n); localStorage.setItem('infra-face-name', n); localStorage.setItem('infra-player-preferences', JSON.stringify({ graphics: 'Low' })); }, who);
  await p.goto(base + '/', { waitUntil: 'domcontentloaded', timeout: 120000 }); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 120000 }); await p.waitForTimeout(1200); return p; }
const report = { map: MAP, walls: [] };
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
  const info = await B.evaluate(() => ({ tris: __infra.renderer.info.render.triangles, map: __infra.lab.world.operations.game.arena?.map, nm: !!__infra.lab.arenaScene?.boxes?.nadeMesh }));
  check(`W1 the imported CS2 map is loaded (${MAP}: ${(info.tris / 1e6).toFixed(2)} M triangles a frame, its wall triangles in the scene)`, info.map === MAP && info.nm && (info.tris > 1e6 || /"file":\s*true/.test(slog.join(''))), JSON.stringify(info));
  await B.evaluate(() => { const cv = __infra.renderer.domElement; Object.defineProperty(document, 'pointerLockElement', { configurable: true, get: () => cv }); __infra.lab.enter(); });
  // Bob's page: walls 12–45° off the grid with floor in front and room along them; the flat-wall pace (IDEAL) and the
  // game's own movement's pace at each (same module, same scene boxes) — the spots it slides at.
  const spots = await B.evaluate(async NW => { const mv = await import('/arena-move.js'), { createMoveState, moveStep, blocked, groundAt, MOVE, HU, TICK } = mv, boxes = __infra.lab.arenaScene.boxes, NM = boxes.nadeMesh, R = boxes.bodyRadius || MOVE.radius;
    const RUN = 64, MEAS = 32, TH = 45 * Math.PI / 180, world = { boxes, bounds: null, ladders: [] };
    const sim = (w, x, z, y, wish) => { const s = createMoveState(y); s.x = x; s.z = z; s.y = y; let qx = 0, qz = 0; for (let t = 0; t < RUN + MEAS; t++) { if (t === RUN) { qx = s.x; qz = s.z; } moveStep(s, { wish, weapon: 'knife' }, w, TICK); } return { s, qx, qz }; };
    let ideal; { const f = sim({ boxes: [{ minX: 1, maxX: 50, minZ: -1e3, maxZ: 1e3, y0: -10, y1: 100 }], bounds: null, ladders: [] }, 0, 0, 0, [Math.cos(TH), Math.sin(TH)]); ideal = f.s.z - f.qz; }
    let mnX = Infinity, mxX = -Infinity, mnZ = Infinity, mxZ = -Infinity; for (const b of boxes) { if (!(b.maxX - b.minX < 400)) continue; mnX = Math.min(mnX, b.minX); mxX = Math.max(mxX, b.maxX); mnZ = Math.min(mnZ, b.minZ); mxZ = Math.max(mxZ, b.maxZ); }
    const TR = new Float64Array(9 * 20000), FL = new Uint8Array(20000), walls = [], seen = new Set(), T = 40;
    for (let x = mnX; x < mxX; x += T) for (let z = mnZ; z < mxZ; z += T) { const cnt = NM.trianglesIn(x, -50, z, x + T, 400, z + T, TR, FL, 20000);
      for (let i = 0; i < cnt; i++) { const o = i * 9, ux = TR[o + 3] - TR[o], uy = TR[o + 4] - TR[o + 1], uz = TR[o + 5] - TR[o + 2], vx = TR[o + 6] - TR[o], vy = TR[o + 7] - TR[o + 1], vz = TR[o + 8] - TR[o + 2];
        let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz); if (l / 2 < 6) continue; nx /= l; ny /= l; nz /= l; if (Math.abs(ny) > .1) continue; const hh = Math.hypot(nx, nz); nx /= hh; nz /= hh;
        const off = Math.min(Math.abs(nx), Math.abs(nz)); if (off < Math.sin(12 * Math.PI / 180)) continue;
        const mx = (TR[o] + TR[o + 3] + TR[o + 6]) / 3, mz = (TR[o + 2] + TR[o + 5] + TR[o + 8]) / 3, my = Math.min(TR[o + 1], TR[o + 4], TR[o + 7]), top = Math.max(TR[o + 1], TR[o + 4], TR[o + 7]), key = Math.round(mx) + ',' + Math.round(mz);
        if (top - my < 6 || seen.has(key)) continue; seen.add(key); walls.push([mx, my, mz, nx, nz, top]); } }
    let seed = 777; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff; for (let i = walls.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [walls[i], walls[j]] = [walls[j], walls[i]]; }
    const out = []; let tried = 0;
    for (const [mx, my, mz, nx0, nz0, top] of walls) { if (out.length >= NW || tried > 6000) break;
      for (const sd of [1, -1]) { const nx = nx0 * sd, nz = nz0 * sd; let px = 0, pz = 0, feet = NaN; tried++;   // (as gd-plans/b13/move/wallscan4.mjs: the columns stand up to a column proud of the wall)
        for (const o of [1.2, 2.2, 3.2, 4.2]) { px = mx + nx * (R + o); pz = mz + nz * (R + o); feet = groundAt(boxes, px, pz, my + 2); if (feet > my - 10 && !blocked(boxes, null, px, pz, feet + .05, MOVE.height * .98, R)) break; }
        if (!(feet > my - 10) || feet + MOVE.step + 1 > top || blocked(boxes, null, px, pz, feet + .05, MOVE.height * .98, R)) continue;
        for (const dir of [1, -1]) { const tx = -nz * dir, tz = nx * dir; let room = true, fy = feet;
          for (let d = .5; d <= 6; d += .5) { const qx = px + tx * d, qz = pz + tz * d, g = groundAt(boxes, qx, qz, fy + MOVE.step); if (Math.abs(g - fy) > MOVE.step || blocked(boxes, null, qx, qz, g + .05, MOVE.height, R * .9)) { room = false; break; } fy = g; }
          if (!room) continue;
          const wish = [-nx * Math.cos(TH) + tx * Math.sin(TH), -nz * Math.cos(TH) + tz * Math.sin(TH)], r = sim(world, px, pz, feet, wish);
          if (Math.abs(r.s.y - feet) > MOVE.step) continue; const along = (r.s.x - r.qx) * tx + (r.s.z - r.qz) * tz;
          if (along / ideal < .7) continue;   // (where the lab copy of the movement slides: is the game the same?)
          out.push({ px, pz, feet, nx, nz, tx, tz, wish, pred: along / (MEAS * TICK), ideal: ideal / (MEAS * TICK), off: +(Math.asin(Math.min(Math.abs(nx), Math.abs(nz))) * 180 / Math.PI).toFixed(1) }); break; }
        if (out.length && out[out.length - 1].px === px) break; } }
    return out; }, NW * 3);   // (more candidates than walls tested: a spot where the placement does not land on the wall's own floor is skipped)
  console.log(`INFO ${spots.length} wall spots found on ${MAP} (12–45° off the grid, room to slide)`);
  let slid = 0, seenOk = 0, tested = 0;
  for (const sp of spots) { if (tested >= NW) break;
    await B.evaluate(sp => { const eye = sp.feet + 9.7; __infra.lab.look(sp.px, sp.pz, sp.px + sp.wish[0] * 50, eye, sp.pz + sp.wish[1] * 50, eye); }, sp);
    await B.waitForTimeout(700);   // (the room learns where Bob now stands)
    // (Overpass has floors over floors: lab.look can set Bob on the floor below the wall's — then he is not at this wall at all
    // (seen: feet 44 / 64, Bob at 0, "slid 0 u"). Such a spot is skipped, not counted, and another one is tested.)
    const yNow = await B.evaluate(() => __infra.lab.move.am?.y); if (!(Math.abs(yNow - sp.feet) < 4)) { console.log(`INFO skipped (${sp.px.toFixed(1)}, ${sp.pz.toFixed(1)}): placed at height ${(+yNow).toFixed(1)}, the wall's floor is ${sp.feet.toFixed(1)}`); continue; }
    tested++;
    const r = await B.evaluate(async sp => { const L = __infra.lab, smp = [], t0 = performance.now();
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'w', code: 'KeyW', bubbles: true }));
      await new Promise(res => { const f = () => { const a = L.move.am; if (a) smp.push([performance.now() - t0, a.x, a.z, a.y]); if (performance.now() - t0 < 1150) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
      window.dispatchEvent(new KeyboardEvent('keyup', { key: 'w', code: 'KeyW', bubbles: true }));
      const at = ms => smp.reduce((b, s) => Math.abs(s[0] - ms) < Math.abs(b[0] - ms) ? s : b, smp[0]), a = at(750), b = at(1100), first = smp[0], last = smp[smp.length - 1];
      return { pace: ((b[1] - a[1]) * sp.tx + (b[2] - a[2]) * sp.tz) / ((b[0] - a[0]) / 1000), slid: (last[1] - first[1]) * sp.tx + (last[2] - first[2]) * sp.tz, end: last.slice(1), start: first.slice(1), n: smp.length }; }, sp);
    await B.waitForTimeout(900);   // (Bob comes to rest — friction after the key — and his last poses reach the host)
    const me = await B.evaluate(() => { const a = __infra.lab.move.am; return a ? [a.x, a.z, a.y] : null; });
    const hp = await D.evaluate(() => { const p = (__infra.lab.lan.players || []).find(x => /bob/i.test(x.name || '')); return p?.pose ? [p.pose.x, p.pose.z, p.pose.y] : null; });
    const gap = hp && me ? Math.hypot(hp[0] - me[0], hp[1] - me[1]) : 99, hostAlong = hp ? (hp[0] - r.start[0]) * sp.tx + (hp[1] - r.start[1]) * sp.tz : 0;
    const okSlide = r.pace >= .7 * sp.ideal, okHost = gap < 2.5 && hostAlong > .5 * r.slid; if (okSlide) slid++; if (okHost) seenOk++;
    report.walls.push({ ...sp, real: r, host: hp, gap, hostAlong, okSlide, okHost });
    console.log(`INFO wall ${sp.off}° off the grid at (${sp.px.toFixed(1)}, ${sp.pz.toFixed(1)}): pace along it ${(r.pace / sp.ideal * 100).toFixed(0)} % of a flat wall's (lab copy ${(sp.pred / sp.ideal * 100).toFixed(0)} %), slid ${r.slid.toFixed(1)} u · host sees Bob ${gap.toFixed(2)} u from his own pose, ${hostAlong.toFixed(1)} u along`);
  }
  check(`W2 Bob slides along slanted CS2 walls in the real game (${slid}/${tested} at ≥ 70 % of a flat wall's pace at a 45° push; 75 % needed)`, tested >= Math.min(4, NW) && slid >= .75 * tested, `${slid}/${tested}`);
  check(`W3 the host sees Bob where he is after each slide (${seenOk}/${tested} within 2.5 units, moved along the wall)`, tested > 0 && seenOk >= .75 * tested, `${seenOk}/${tested}`);
  check('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
} catch (e) { check('the run finished', false, e.stack || e.message); }
finally { writeFileSync(path.join(out, 'wallslide-lan-' + MAP + '.json'), JSON.stringify(report, null, 1)); for (const b of browsers) await b.close().catch(() => {}); server.kill(); }
console.log(`${ok}/${n} wallslide LAN checks passed (${MAP})`); process.exit(ok === n ? 0 : 1);
