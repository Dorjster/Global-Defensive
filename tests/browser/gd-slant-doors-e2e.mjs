// Doors and passages in the real game (1.9.4 doors, the report "Dust II long doors are blocked somehow — check all other
// maps"): on each CS2 map file and its imported look (practice, no bots), the body is put where CS2's players come from,
// faces each point of the way in turn with W held (the mouse turns it, as a player does), and where it ends is checked
// (Hammer units), with pictures before, on the way and after. Doors that open with E (Nuke's, Cache's, Overpass's,
// Inferno's) are opened with E first, as a player does. Dust II's long doors and mid doors stopped a body at their leaves
// before 1.9.4 (the importer's thin-wall rule stood each leaf a whole column thick: tools/maps/slant-rule.mjs; older map
// files: cs-maps/cs2-slant-fix.js); the other maps' passages are walked to show they still go as in CS2.
//   GD_E2E_MAPS=dust2,anubis (optional: only these maps — one map a run keeps the browser short)
//   GD_MAPS_DIR=<maps> GD_ASSETS_DIR=<assets> node tests/browser/gd-slant-doors-e2e.mjs <repo-root> <out-dir>
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import { mkdtempSync, mkdirSync, existsSync, writeFileSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root = '.', out = path.join(os.tmpdir(), 'gd-slant-doors-e2e')] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const MAPS = process.env.GD_MAPS_DIR || path.join(root, 'user-maps');
const ONLY = (process.env.GD_E2E_MAPS || '').split(',').filter(Boolean);
if (!existsSync(path.join(MAPS, 'dust2.bsp'))) { console.log('SKIP: no Dust II map file in ' + MAPS); process.exit(0); }
const server = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'GDSD01', HOST_KEY: 'k', GD_MAPS_DIR: MAPS, CAMPAIGN_SAVE: path.join(mkdtempSync(path.join(os.tmpdir(), 'gdsd-')), 's.json') }, stdio: ['ignore', 'pipe', 'pipe'] });
process.on('exit', () => { try { server.kill(); } catch {} });
let serr = '', slog = ''; server.stderr.on('data', d => { serr += d; }); server.stdout.on('data', d => { slog += d; });
const base = await new Promise((r, j) => { const t = setTimeout(() => j(Error('no server: ' + serr.slice(-300))), 120000); server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) { clearTimeout(t); r('http://127.0.0.1:' + m[1]); } }); });
const b = await chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--mute-audio', '--use-angle=metal'] });
const errs = [], report = { runs: [] }; let ok = 0, n = 0;
const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 300) : '')); report.runs.push({ name, ok: !!c, d: String(d) }); };
// Each run: [name, feet [x y z] (Hammer), the way (points walked to in turn, W held), the check on where the body ends
// (else: at or past the last point — across the line through it square to the way's last leg, the body coasts on a
// little once W is let go), { use: true } to open the door ahead with E first]
const past = (feet, way) => { const q = way[way.length - 1], o = way.length > 1 ? way[way.length - 2] : feet, dx = q[0] - o[0], dy = q[1] - o[1], L = Math.hypot(dx, dy) || 1;
  return h => ((h[0] - q[0]) * dx + (h[1] - q[1]) * dy) / L > -12; };
const RUNS = {
  dust2: [
    ['dust2 long doors: outside long to long, between the leaves', [620, 190, 0], [[620, 240], [660, 320], [660, 430]], h => h[1] > 400],
    ['dust2 long doors: long to outside long', [660, 430, 0], [[660, 320], [620, 240], [620, 170]], h => h[1] < 200],
    ['dust2 mid doors: CT mid to mid, between the leaves', [-440, 1545, -126], [[-410, 1610], [-450, 1700]], h => h[1] > 1680],
    ['dust2 mid doors: mid to CT mid', [-450, 1700, -126], [[-410, 1610], [-440, 1545]], h => h[1] < 1565],
    ['dust2 B doors: tunnels side to B', [-1400, 2190, 8], [[-1335, 2196], [-1300, 2224], [-1200, 2226]], h => h[0] > -1230],
    ['dust2 B doors: B to tunnels side', [-1200, 2226, 8], [[-1300, 2224], [-1335, 2196], [-1400, 2190]], h => h[0] < -1370]],
  mirage: [['mirage connector to mid', [-675, -850, -254], [[-675, -775]]], ['mirage apartments to balcony', [-1937, 712, -48], [[-1990, 748]]]],
  inferno: [['inferno wooden door (E), south to north', [316, -365, 96], [[316, -277]], null, { use: true }]],
  nuke: [['nuke Hut door (E), west to east', [213, -1280, -416], [[301, -1280]], null, { use: true }], ['nuke B double doors to Secret (E), north leaf', [1003, -950, -768], [[1091, -950]], null, { use: true }]],
  overpass: [['overpass bathrooms door (E)', [-1720, -933, 100], [[-1720, -845]], null, { use: true }]],
  cache: [['cache door (E), north to south', [233, 2002, 1688], [[233, 2090]], null, { use: true }]],
  ancient: [['ancient back hall', [-1437, 1475, 103], [[-1362, 1400]]]],
  anubis: [['anubis mid doors, one way', [212, 525, -20], [[312, 637]]], ['anubis mid doors, back', [312, 637, -30], [[212, 525]]]],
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
  // (turning as a player turns: the mouse — pointer-lock mousemove, the game's own look handler — closed loop on the
  // camera's yaw, as tests/browser/gd-nuke-b-walk-e2e.mjs; lab.look() only without the pointer lock)
  await p.evaluate(() => { const sleep = t => new Promise(r => setTimeout(r, t)); let gain = 1;
    globalThis.__turn = async (tx, tz) => { for (let it = 0; it < 6; it++) { const a = __infra.lab.move.am; if (!a) return 'none'; const f = new (__infra.camera.position.constructor)(); __infra.camera.getWorldDirection(f);
        const want = Math.atan2(tz - a.z, tx - a.x), have = Math.atan2(f.z, f.x); let e = want - have; while (e > Math.PI) e -= 2 * Math.PI; while (e < -Math.PI) e += 2 * Math.PI; if (Math.abs(e) < .03) return 'mouse';
        if (!document.pointerLockElement) { __infra.lab.look(a.x, a.z, tx, a.y + 9.7, tz, a.y + 9.7); return 'look'; }
        const mx = Math.max(-1200, Math.min(1200, e / (.0021 * gain))); document.dispatchEvent(new MouseEvent('mousemove', { movementX: mx, movementY: 0, bubbles: true })); await sleep(34);
        const g = new (__infra.camera.position.constructor)(); __infra.camera.getWorldDirection(g); let got = Math.atan2(g.z, g.x) - have; while (got > Math.PI) got -= 2 * Math.PI; while (got < -Math.PI) got += 2 * Math.PI;
        if (Math.abs(got) > 1e-3 && Math.sign(got) === Math.sign(e)) gain = Math.max(.05, Math.min(20, gain * Math.abs(got) / Math.abs(mx * .0021 * gain))); } return 'mouse'; }; });
  for (const [name, feet, way, good0, opt = {}] of RUNS[MAP]) { const good = good0 || past(feet, way);
    const e = await g([feet[0], feet[1], feet[2] + 64]), t = await g([way[0][0], way[0][1], feet[2] + 64]);
    const place = async () => { await p.evaluate(({ e, t }) => { __infra.lab.look(e[0], e[2], t[0], t[1], t[2], e[1]); }, { e, t }); await p.waitForTimeout(250); };
    await place(); await p.waitForTimeout(700); await place();
    await p.screenshot({ path: path.join(out, name.replace(/[^a-z0-9]+/gi, '-') + '-before.jpg'), type: 'jpeg', quality: 80 });
    // (a door that opens with E: walked up to till it stops the body, then E — a player's reach — and on)
    let uses = 0, last = null, lastT = Date.now(); const useDoor = async () => { uses++; await p.keyboard.up('KeyW'); await p.keyboard.press('KeyE'); await p.waitForTimeout(1200);
      await p.screenshot({ path: path.join(out, name.replace(/[^a-z0-9]+/gi, '-') + '-opened.jpg'), type: 'jpeg', quality: 80 }); await p.keyboard.down('KeyW'); last = null; lastT = Date.now(); };
    await p.keyboard.down('KeyW'); let k = 0, tEnd = Date.now() + 8000;
    // (each point in turn: face it — yaw only, from where the body is — and walk on till within 10 units of it)
    // (a point reached is passed before turning to the next. The last point is often reached on a curve (the mouse turning
    //  the body onto it after a slide along a wall), and the body then coasts on in that direction once W is let go: Anubis'
    //  mid doors back reached 214, 531 and coasted to 229, 518 — away from the way it came. So the check takes the spot
    //  where the last point was reached as well as where the body came to rest.)
    let hr = null;   // (where the body was when it reached the last point: the walk's own proof it got through)
    while (k < way.length && Date.now() < tEnd) { const q = await where();
      if (Math.hypot(q[0] - way[k][0], q[1] - way[k][1]) < 10) { k++; if (k === way.length) hr = q; if (k === 2) await p.screenshot({ path: path.join(out, name.replace(/[^a-z0-9]+/gi, '-') + '-between.jpg'), type: 'jpeg', quality: 80 }); continue; }
      const d = await g([way[k][0], way[k][1], feet[2] + 64]);
      const how = await p.evaluate(d => __turn(d[0], d[2]), d); if (how === 'look') { await p.waitForTimeout(120); await p.keyboard.up('KeyW'); await p.keyboard.down('KeyW'); }
      if (opt.use && uses < 1) { if (!last || Math.hypot(q[0] - last[0], q[1] - last[1]) > 2) { last = q; lastT = Date.now(); } else if (Date.now() - lastT > 400) await useDoor(); }
      await p.waitForTimeout(40); }
    await p.keyboard.up('KeyW'); await p.waitForTimeout(800);
    const h = await where(); await p.screenshot({ path: path.join(out, name.replace(/[^a-z0-9]+/gi, '-') + '-after.jpg'), type: 'jpeg', quality: 80 });
    // (the last point: the check on where it ends — a body that walked on past it went through)
    check(name + ' — walked through, as CS2\'s hull goes', (good(h) || (hr && good(hr))) && k >= way.length - 1, (hr ? 'reached the last point at ' + hr.join(',') + ', ' : '') + 'ended at ' + h.join(',') + ' after ' + k + '/' + way.length + ' points' + (opt.use ? ', E pressed ' + uses + '×' : '')); }
  await p.close(); }
try { for (const MAP of Object.keys(RUNS)) { if (ONLY.length ? !ONLY.includes(MAP) : false) continue; if (!existsSync(path.join(MAPS, MAP + '.bsp'))) { console.log('SKIP ' + MAP + ': no map file'); continue; } await play(MAP); } }
catch (e) { check('the run itself', false, e.message); }
check('no page errors', !errs.length, errs.slice(0, 3).join(' | '));
writeFileSync(path.join(out, 'report.json'), JSON.stringify({ ...report, server: slog.split('\n').filter(l => /map|file|tris|assets/i.test(l)).slice(0, 20) }, null, 1));
await b.close(); server.kill();
console.log((ok === n ? 'PASS' : 'FAIL') + ': doors and passages in play · ' + ok + '/' + n); process.exit(ok === n ? 0 : 1);
