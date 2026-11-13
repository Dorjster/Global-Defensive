// CS2's entries in the real game (b11 maps · entries): vents, vent covers and breakable windows walked with the keys, on the
// CS2 map files and imported look (practice, no bots). Each: stand where CS2's players stand, shoot the cover / window (a
// shot as weapons.js fires it: bulletPath from the eye, the breakables it crossed sent to the room as 'gd-break'), check the
// room broke it and its look is gone (pictures before / after), then go through as CS2's hull does — W held, crouched where
// CS2's hull is (54), a crouch-jump where CS2's needs one — and check where the body ends up (Hammer units).
//   Cache: the vent from mid into the vent room (cover 545,−169: prop_data health 1, crouched) and out over B (cover 374,−276,
//          a drop to B's 1662 floor) — before b11 both covers were walls for good;
//   Nuke:  A's vent (the slats, 448,−1403) dropped into from A, down its shaft to the duct (−608); B's Observation window
//          (nuke_window_93x76, x 1038) crouch-jumped through once broken;
//   Mirage: the sheet-metal vent cover (wall_hole_cover, −1326,−973) crawled through. (review: and Nuke's rafters over A walked.)
//   GD_MAPS_DIR=<maps> GD_ASSETS_DIR=<assets> node tests/browser/gd-map-entries-e2e.mjs <repo-root> <out-dir>
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import { mkdtempSync, mkdirSync, existsSync, writeFileSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root = '.', out = path.join(os.tmpdir(), 'gd-map-entries-e2e')] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const MAPS = process.env.GD_MAPS_DIR || path.join(root, 'user-maps');
if (!['cache', 'nuke', 'mirage'].every(id => existsSync(path.join(MAPS, id + '.bsp')))) { console.log('SKIP: no Cache / Nuke / Mirage map file in ' + MAPS); process.exit(0); }
const server = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'GDEN01', HOST_KEY: 'k', GD_MAPS_DIR: MAPS, CAMPAIGN_SAVE: path.join(mkdtempSync(path.join(os.tmpdir(), 'gden-')), 's.json') }, stdio: ['ignore', 'pipe', 'pipe'] });
process.on('exit', () => { try { server.kill(); } catch {} });
let serr = '', slog = ''; server.stderr.on('data', d => { serr += d; }); server.stdout.on('data', d => { slog += d; });
const base = await new Promise((r, j) => { const t = setTimeout(() => j(Error('no server: ' + serr.slice(-300))), 120000); server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) { clearTimeout(t); r('http://127.0.0.1:' + m[1]); } }); });
const b = await chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--mute-audio', '--use-angle=metal'] });
const errs = [], report = { runs: [] }; let ok = 0, n = 0;
const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 300) : '')); report.runs.push({ name, ok: !!c, d: String(d) }); };
// Each run: [name, eye feet [x y z] (Hammer), aim point to shoot (or null), keys plan, the check on where the body ends]
const RUNS = {
  cache: [
    ['cache vent: cover 2 shot from the vent room, crawled out to mid', [548, -216, 1748], [545, -169, 1772], { dir: [548, -100], duck: true, ms: 2600 }, h => h[1] > -150 && Math.abs(h[2] - 1746) < 12],
    ['cache vent: cover 1 shot from the vent room, dropped out over B', [420, -276, 1748], [374, -276, 1772], { dir: [300, -276], duck: false, ms: 2200 }, h => h[0] < 356 && Math.abs(h[2] - 1663) < 12],
  ],
  nuke: [
    ['nuke A vent: the slats shot from A, dropped into the vent down its shaft', [448, -1362, -416], [448, -1403, -390], { dir: [448, -1440], duck: false, ms: 2200 }, h => h[2] < -590],
    ['nuke B Observation window: shot, crouch-jumped through from B\'s side', [994, -465, -640], [1038, -465, -560], { dir: [1100, -465], duck: true, jump: true, ms: 2600 }, h => h[0] > 1045],
    // (review: the rafters beam over A walked past its post on the west side — the importer's fill had stood a wall there)
    ['nuke rafters over A: walked along the beam past its post', [970, -900, -128], null, { dir: [946, -640], duck: false, ms: 2500 }, h => h[1] > -680 && Math.abs(h[2] + 128) < 8],
  ],
  mirage: [
    ['mirage vent cover (wall_hole_cover): shot, crawled through', [-1372, -973, -168], [-1326, -973, -150], { dir: [-1270, -973], duck: true, ms: 2600 }, h => h[0] > -1300],
  ],
};
async function play(MAP) {
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } }); await p.bringToFront(); p.on('pageerror', e => errs.push(MAP + ': ' + e.message)); p.on('dialog', d => d.accept());
  await p.addInitScript(() => { localStorage.setItem('infra-name', 'Tester'); localStorage.setItem('infra-face-name', 'Tester'); localStorage.setItem('infra-face', 'smile'); });
  await p.goto(base + '/', { timeout: 120000 }); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 120000 }); await p.waitForTimeout(1000);
  await p.evaluate(() => document.querySelector('[data-start=arena]').click()); await p.waitForTimeout(400);
  await p.selectOption('#ss-ar-kind', 'practice'); await p.selectOption('#ss-ar-map', MAP); await p.selectOption('#ss-ar-bots', '0'); await p.evaluate(() => document.getElementById('ss-ar-solo').click());
  await p.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), null, { timeout: 300000 });
  await p.waitForTimeout(800); await p.keyboard.press('Escape'); await p.waitForTimeout(200);   // (as gd-movement-e2e.mjs: the keys reach the body after this)
  await p.evaluate(() => { document.querySelector('#ar-buy [data-act="close"]')?.click(); __infra.lab.campaignUI?.close?.(); __infra.lab.arenaUI?.buy?.(false); __infra.lab.enter(); }); await p.waitForTimeout(2500);
  await p.waitForFunction(() => !!__infra.lab.move?.am, null, { timeout: 15000 }).catch(() => {});
  const info = await p.evaluate(async id => { const { ARENA_MAPS } = await import('/arena-maps.js'); const M = ARENA_MAPS[id]; let tris = 0, file = false; __infra.scene.traverse(o => { if (o.userData?.cs2Render) file = true; if (o.isMesh && o.geometry?.index) tris += o.geometry.index.count / 3; }); return { fromFile: !!M.fromFile, cs2: !!M.cs2, look: file, tris: Math.round(tris), movers: M.movers?.length }; }, MAP);
  check(MAP + ': the CS2 map file and its imported look are in use', info.fromFile && info.cs2 && info.look && info.tris > 1e6, JSON.stringify(info));
  const g = h => p.evaluate(async h => { const { ARENA_MAPS } = await import('/arena-maps.js'), { ARENA } = await import('/facility-layout.js'), Hm = ARENA_MAPS[h[3]].hammer; return [ARENA.cx + (h[0] - Hm.x0) * Hm.U - Hm.W / 2, (h[2] - Hm.zLow) * Hm.U, ARENA.cz + (Hm.y1 - h[1]) * Hm.U - Hm.D / 2]; }, [...h, MAP]);
  const where = () => p.evaluate(async id => { const { ARENA_MAPS } = await import('/arena-maps.js'), { ARENA } = await import('/facility-layout.js'), Hm = ARENA_MAPS[id].hammer, c = __infra.camera.position, am = __infra.lab.move?.am;   // (the body's own feet: lab.move.am, as gd-movement-e2e.mjs reads them)
    return [(c.x - ARENA.cx + Hm.W / 2) / Hm.U + Hm.x0, Hm.y1 - (c.z - ARENA.cz + Hm.D / 2) / Hm.U, am ? am.y / Hm.U + Hm.zLow : c.y / Hm.U + Hm.zLow - 64.06].map(v => Math.round(v)); }, MAP);
  for (const [name, feet, aimAt, plan, good] of RUNS[MAP]) {
    const e = await g([feet[0], feet[1], feet[2] + 64]), t = await g(aimAt || [plan.dir[0], plan.dir[1], feet[2] + 64]);
    const place = async () => { await p.evaluate(({ e, t }) => { __infra.lab.look(e[0], e[2], t[0], t[1], t[2], e[1]); }, { e, t }); await p.waitForTimeout(250); };
    await place(); await p.waitForTimeout(700); await place();
    await p.screenshot({ path: path.join(out, name.replace(/[^a-z0-9]+/gi, '-') + '-before.jpg'), type: 'jpeg', quality: 80 });
    let broke = null;
    if (aimAt) { const r = await p.evaluate(async ({ e, t }) => { const { bulletPath, BulletPath } = await import('/arena-maps.js'); const S = __infra.lab.arenaScene, bx = S.boxes; let dx = t[0] - e[0], dy = t[1] - e[1], dz = t[2] - e[2]; const L = Math.hypot(dx, dy, dz); dx /= L; dy /= L; dz /= L;
        const P = bulletPath(bx, e[0], e[1], e[2], dx, dy, dz, L + 40, 0, new BulletPath()), end = Math.min(P.stop, L + 20), hit = new Set();
        for (const c of P.crossed) if (c.t0 < end && c.b?.mover != null) hit.add(c.b); if (P.stopBox?.mover != null) hit.add(P.stopBox); if (P.embedded) hit.add(P.embedded);
        if (hit.size) dispatchEvent(new CustomEvent('gd-break', { detail: { boxes: [...hit], dmg: 30 } }));
        return [...hit].map(x => x.mover); }, { e, t });
      await p.waitForTimeout(1200);
      broke = await p.evaluate(ids => { const ms = __infra.lab.world.operations.game.combat?.mapState; return ids.filter(i => ms?.broken?.[i]); }, r);
      check(name + ' — the shot breaks it (the room\'s map state)', r.length > 0 && broke.length > 0, 'hit movers ' + JSON.stringify(r) + ', broken ' + JSON.stringify(broke));
      await place(); await p.waitForTimeout(300);
      await p.screenshot({ path: path.join(out, name.replace(/[^a-z0-9]+/gi, '-') + '-broken.jpg'), type: 'jpeg', quality: 80 }); }
    // go: face the way, hold W (crouched when CS2's hull is), a crouch-jump when CS2 needs one
    const d = await g([plan.dir[0], plan.dir[1], feet[2] + 64]); await p.evaluate(({ e, d }) => { __infra.lab.look(e[0], e[2], d[0], e[1], d[2], e[1]); }, { e, d }); await p.waitForTimeout(300);
    if (plan.duck) await p.keyboard.down('KeyC'); await p.waitForTimeout(plan.duck ? 400 : 50); await p.keyboard.down('KeyW');
    if (plan.jump) { await p.waitForTimeout(500); await p.keyboard.up('KeyC'); await p.keyboard.press('Space'); await p.waitForTimeout(60); await p.keyboard.down('KeyC'); }
    // (W held till the body is past the goal along the way, or the time is up: then let go and let it land)
    const goal = plan.dir, from = [feet[0], feet[1]], L0 = Math.hypot(goal[0] - from[0], goal[1] - from[1]); let tEnd = Date.now() + plan.ms;
    while (Date.now() < tEnd) { await p.waitForTimeout(80); const q = await where(); if (((q[0] - from[0]) * (goal[0] - from[0]) + (q[1] - from[1]) * (goal[1] - from[1])) / L0 >= L0 - 4) break; }
    await p.keyboard.up('KeyW'); if (plan.duck) await p.keyboard.up('KeyC'); await p.waitForTimeout(1200);
    const h = await where(); await p.screenshot({ path: path.join(out, name.replace(/[^a-z0-9]+/gi, '-') + '-after.jpg'), type: 'jpeg', quality: 80 });
    check(name + ' — through, as CS2\'s hull goes', good(h), 'ended at ' + h.join(',')); }
  await p.close(); }
try { for (const MAP of ['cache', 'nuke', 'mirage']) await play(MAP); }
catch (e) { check('the run itself', false, e.message); }
check('no page errors', !errs.length, errs.slice(0, 3).join(' | '));
writeFileSync(path.join(out, 'report.json'), JSON.stringify({ ...report, server: slog.split('\n').filter(l => /map|file|tris|assets/i.test(l)).slice(0, 20) }, null, 1));
await b.close(); server.kill();
console.log((ok === n ? 'PASS' : 'FAIL') + ': map entries in play · ' + ok + '/' + n); process.exit(ok === n ? 0 : 1);
