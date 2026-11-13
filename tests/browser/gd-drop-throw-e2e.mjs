// Global Defensive (b11 DROP) in a real browser over LAN, on the CS2 Dust II map file with the imported assets: G drops
// fly as CS2 throws them — standing, running and jump-throwing — measured where they come down against CS2's toss
// written out here in closed form (Source's CSWeaponDrop → VecCheckToss: from 12 u under the eye towards 100 u along the
// view from the body's middle, apex ≤ 0.2 × the distance, sv_gravity 800, + the player's own velocity); the room (the
// authority) decides the toss, the page replays it and draws the gun lying where the room put it; a running jump-throw
// goes several times as far as a standing drop. Screenshots of each.
//   GD_MAPS_DIR=<maps> GD_ASSETS_DIR=<assets> node tests/browser/gd-drop-throw-e2e.mjs <repo-root> <out-dir>
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import { mkdtempSync, mkdirSync, existsSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root = '.', out = path.join(os.tmpdir(), 'gd-drop-throw-e2e')] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const MAPS = process.env.GD_MAPS_DIR || path.join(root, 'user-maps'), ASSETS = process.env.GD_ASSETS_DIR || path.join(root, 'user-assets');
if (!existsSync(path.join(MAPS, 'dust2.bsp'))) { console.log('SKIP: no Dust II map file in ' + MAPS); process.exit(0); }
const server = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'GDDRP1', HOST_KEY: 'k', GD_MAPS_DIR: MAPS, GD_ASSETS_DIR: ASSETS, CAMPAIGN_SAVE: path.join(mkdtempSync(path.join(os.tmpdir(), 'gddrp-')), 's.json') }, stdio: ['ignore', 'pipe', 'pipe'] });
process.on('exit', () => { try { server.kill(); } catch {} });
let serr = ''; server.stderr.on('data', d => { serr += d; });
const base = await new Promise((r, j) => { const t = setTimeout(() => j(Error('no server: ' + serr.slice(-300))), 120000); server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) { clearTimeout(t); r('http://127.0.0.1:' + m[1]); } }); });
let ok = 0, n = 0; const errs = []; const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 400) : '')); };
const bw = await chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--mute-audio', '--use-angle=metal'] });
const p = await (await bw.newContext({ viewport: { width: 1100, height: 700 } })).newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
await p.addInitScript(() => { localStorage.setItem('infra-face', 'smile'); localStorage.setItem('infra-name', 'Host'); localStorage.setItem('infra-face-name', 'Host'); });
await p.goto(base + '/', { timeout: 120000 }); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 120000 }); await p.waitForTimeout(800);
const act = a => p.evaluate(a => __infra.lab.lan.send({ type: 'arena', action: a }), a);
await p.evaluate(() => document.querySelector('[data-start=arena]').click()); await p.waitForTimeout(400); await p.selectOption('#ss-ar-kind', 'practice'); await p.waitForTimeout(300); await p.selectOption('#ss-ar-map', 'dust2'); await p.evaluate(() => { const b = document.getElementById('ss-ar-bots'); if (b) { b.value = '0'; b.dispatchEvent(new Event('change', { bubbles: true })); } const s = document.getElementById('ss-pr-bots'); if (s) { s.value = 'stand'; s.dispatchEvent(new Event('change', { bubbles: true })); } });   // (Practice on Dust II: one player, no rounds — G drops as in a match)
await p.evaluate(() => document.getElementById('ss-ar-host').click());
await p.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), null, { timeout: 300000 }); await p.waitForTimeout(1500);
check('the CS2 Dust II map file is in use', await p.evaluate(async () => !!(await import('/arena-maps.js')).ARENA_MAPS.dust2.fromFile));
await p.evaluate(() => { try { __infra.lab.arenaUI.buy(false); } catch {} }); await p.keyboard.press('Escape').catch(() => {}); await p.waitForTimeout(300);
await p.evaluate(() => { if (!document.getElementById('ar-team').hidden) __infra.lab.arenaUI.teamMenu(false); });
// An open run on Dust II near the CT spawn: flat floor and nothing in the way for 70 units ahead, up to 20 high.
const spot = await p.evaluate(async () => { const { ARENA } = await import('/facility-layout.js'), { ARENA_MAPS, segmentClear } = await import('/arena-maps.js'), M = ARENA_MAPS.dust2, B = __infra.lab.arenaScene.boxes;
  const fl = (x, z) => M.nav ? M.nav.floorAt(x - ARENA.cx, z - ARENA.cz) || 0 : 0;
  for (const s of [...M.ct, ...M.t]) for (let r = 0; r <= 40; r += 8) for (let a = 0; a < 16; a++) { const x0 = ARENA.cx + s[0] + Math.sin(a) * r, z0 = ARENA.cz + s[1] + Math.cos(a) * r, f0 = fl(x0, z0);
    for (let k = 0; k < 8; k++) { const yaw = k * Math.PI / 4, dx = -Math.sin(yaw), dz = -Math.cos(yaw); let good = true;
      for (let d = 0; d <= 70 && good; d += 5) if (Math.abs(fl(x0 + dx * d, z0 + dz * d) - f0) > .3) good = false;
      for (const h of [1, 5, 10, 15, 20]) for (const o of [-1.5, 0, 1.5]) if (good) { const ox = -dz * o, oz = dx * o; if (!segmentClear(B, x0 + ox, f0 + h, z0 + oz, x0 + ox + dx * 70, f0 + h, z0 + oz + dz * 70) || !segmentClear(B, x0 + ox + dx * 70, f0 + h, z0 + oz + dz * 70, x0 + ox, f0 + h, z0 + oz)) good = false; }
      if (good) return { x: x0, z: z0, f: f0, yaw }; } } return null; });
check('an open run found near a spawn (flat, 70 units clear)', !!spot, JSON.stringify(spot));
const HU = 2.54 / 16.5;
// CS2's toss, closed form (Hammer units; eye over the floor; run along the view; vy0: up at the release); first touch
function cs2(eye, run = 0, vy0 = 0) { const sy = eye - 12, len = Math.hypot(100, 16), mid = Math.max(sy, eye - 28) + .2 * len, t1 = Math.sqrt((mid - sy) / 400), t2 = Math.sqrt((mid - eye + 28) / 400), vx = 100 / (t1 + t2) + run, vy = 800 * t1 + vy0, t = (vy + Math.sqrt(vy * vy + 1600 * sy)) / 800; return { vx, vy, t, d: vx * t }; }
const results = {};
async function dropOnce(kind) {
  await p.evaluate(s => { const y = s.f + 9.7; __infra.lab.look(s.x, s.z, s.x - Math.sin(s.yaw) * 30, y, s.z - Math.cos(s.yaw) * 30, y); __infra.lab.enter(); }, spot); await p.waitForTimeout(600);
  await p.evaluate(() => __infra.lab.pistol.equip(__infra.lab.world.operations.game.arena.loadout.host?.secondary || __infra.lab.world.operations.game.arena.loadout.host?.primary || 'pistol')); await p.waitForTimeout(900);
  const before = await p.evaluate(() => (__infra.lab.world.operations.game.combat.ground || []).length);
  // back up first for a run-up, then run and drop
  if (kind !== 'standing') { await p.evaluate(s => { const y = s.f + 9.7, bx = s.x + Math.sin(s.yaw) * 12, bz = s.z + Math.cos(s.yaw) * 12; __infra.lab.look(bx, bz, bx - Math.sin(s.yaw) * 30, y, bz - Math.cos(s.yaw) * 30, y); }, spot); await p.waitForTimeout(400);
    await p.keyboard.down('KeyW'); await p.waitForTimeout(700); if (kind === 'jump-throw') { await p.keyboard.press('Space'); await p.waitForTimeout(120); } }
  const at = await p.evaluate(() => { const c = __infra.camera.position, a = __infra.lab.arenaUI ? null : null; return { x: c.x, y: c.y, z: c.z, aim: __infra.lab.aim?.() || null }; });
  await p.evaluate(() => __infra.lab.arenaUI.drop());
  if (kind !== 'standing') { await p.waitForTimeout(150); await p.keyboard.up('KeyW'); }
  await p.waitForFunction(b => (__infra.lab.world.operations.game.combat.ground || []).length > b, before, { timeout: 5000 }).catch(() => {});
  const it = await p.evaluate(b => { const G = __infra.lab.world.operations.game.combat.ground || []; return G.length > b ? G[G.length - 1] : null; }, before); if (!it) return { it: null, at, meshAt: 1e9, back: null };
  await p.waitForTimeout(Math.max(400, (it?.fly?.ms || 0) + 600));
  // the camera turned to watch where it lies; screenshot; then take it back (E pickup, the room)
  await p.evaluate(([i, s]) => { const y = s.f + 9.7, bx = s.x + Math.sin(s.yaw) * 14, bz = s.z + Math.cos(s.yaw) * 14; __infra.lab.look(bx + 6, bz + 6, i.x, s.f + .3, i.z, y + 3); }, [it, spot]); await p.waitForTimeout(700);
  await p.screenshot({ path: path.join(out, kind + '.jpg'), type: 'jpeg', quality: 85 });
  const meshAt = await p.evaluate(i => { let best = 1e9; __infra.lab.arenaScene.group.traverse(o => { if (o.userData.ground) best = Math.min(best, Math.hypot(o.position.x - i.x, o.position.z - i.z)); }); return best; }, it);
  await p.evaluate(([i, s]) => { const y = s.f + 9.7; __infra.lab.look(i.x + 3, i.z, i.x, s.f, i.z, y); }, [it, spot]); await p.waitForTimeout(500);   // (stand over it: the room judges the reach)
  const r = await act({ type: 'pickup', id: it.id, swap: true }); await p.waitForTimeout(400);
  return { it, at, meshAt, back: r };
}
for (const kind of ['standing', 'running', 'jump-throw']) {
  const { it, at, meshAt } = await dropOnce(kind); const f = it?.fly; if (!f) { check(kind + ': dropped', false, JSON.stringify(it)); continue; }
  const eye = (f.y + 12 * HU - spot.f) / HU, hv = Math.hypot(f.vx, f.vz) / HU, fwd = (f.vx * -Math.sin(spot.yaw) + f.vz * -Math.cos(spot.yaw)) / HU, run = fwd - cs2(eye).vx;
  const want = cs2(eye, run, f.vy / HU - cs2(eye).vy), first = hv * (f.t1 || 0), rest = Math.hypot(it.x - f.x, it.z - f.z) / HU;
  results[kind] = { eyeHU: +eye.toFixed(1), launch: [+fwd.toFixed(0), +(f.vy / HU).toFixed(0)], runHU: +run.toFixed(0), firstHU: +first.toFixed(1), wantHU: +want.d.toFixed(1), restHU: +rest.toFixed(1), t1: f.t1, wantT: +want.t.toFixed(3), ms: f.ms };
  check(`${kind}: the room's toss is CS2's (VecCheckToss ${cs2(eye).vx.toFixed(0)} ahead / ${cs2(eye).vy.toFixed(0)} up from a ${eye.toFixed(0)} u eye, + your ${run.toFixed(0)} u/s run${kind === 'jump-throw' ? ' and the jump' : ''})`, (kind === 'jump-throw' ? f.vy / HU - cs2(eye).vy > 100 : Math.abs(f.vy / HU - cs2(eye).vy) < 3) && (kind === 'standing' ? Math.abs(run) < 3 : run > 150), JSON.stringify(results[kind]));
  check(`${kind}: first touch where CS2's toss comes down (${(want.d * .0254).toFixed(2)} m in ${want.t.toFixed(2)} s)`, Math.abs(first - want.d) < Math.max(8, want.d * .06) && Math.abs(f.t1 - want.t) < .05, (first * .0254).toFixed(2) + ' m in ' + f.t1 + ' s');
  check(`${kind}: …it lies a short skid on (≤ 1.25 m: friction μg stops a 430 u/s slide) and the page draws it there`, rest >= first - 8 && rest - first < 50 && meshAt < .5, (rest * .0254).toFixed(2) + ' m · mesh ' + meshAt.toFixed(2) + ' units off');
}
if (results.standing && results.running && results['jump-throw']) check('running throws it ≥ 1.8× a standing drop; the running jump-throw farther still', results.running.restHU > 1.8 * results.standing.restHU && results['jump-throw'].restHU > results.running.restHU, JSON.stringify(Object.fromEntries(Object.entries(results).map(([k, v]) => [k, (v.restHU * .0254).toFixed(2) + ' m']))));
check('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
console.log(JSON.stringify(results)); console.log(ok + '/' + n); await bw.close().catch(() => {}); server.kill(); process.exit(ok === n ? 0 : 1);
