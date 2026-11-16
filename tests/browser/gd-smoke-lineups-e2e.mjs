// b12 PHYSICS (nades) — two famous CS2 smoke lineups thrown in the real game, through the page's own controls.
// A solo Practice on the imported CS2 map (lan/server.mjs with GD_MAPS_DIR / GD_ASSETS_DIR = the desktop app's folders):
// the console's setpos;setang line of the lineup, the smoke bought and drawn, then the throw with the real mouse —
//   · Mirage "Jungle Smoke From Cart": standing, left click (press, hold, let go);
//   · Dust II "Xbox Smoke From Long": a jump-throw — left button held, Jump pressed with the "Jump-throw with Jump"
//     setting on (lab.js: Jump lets go of the grenade on the same tick), the button let go after;
// and the host's smoke must pop within 16 HU of CS2's recorded landing point (tests/fixtures/cs2-lineups-public.json,
// www.cs2util.com). Muted Chrome (--mute-audio). Skipped without the imported maps.
//   GD_MAPS_DIR=… GD_ASSETS_DIR=… node tests/browser/gd-smoke-lineups-e2e.mjs <repo> [out]
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import { mkdtempSync, mkdirSync, readFileSync, existsSync, writeFileSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const root = path.resolve(process.argv[2] || '.'), out = process.argv[3] || mkdtempSync(path.join(os.tmpdir(), 'gd-sl-')); mkdirSync(out, { recursive: true });
const APP = path.join(os.homedir(), 'Library/Application Support/Global Defensive'), MAPS = process.env.GD_MAPS_DIR || path.join(APP, 'maps'), ASSETS = process.env.GD_ASSETS_DIR || path.join(APP, 'assets');
const FX = JSON.parse(readFileSync(path.join(root, 'tests/fixtures/cs2-lineups-public.json'), 'utf8')).rows, row = (m, id) => FX.find(r => r[0] === m && r[8] === id);
const RUNS = [['mirage', 'jungle-smoke-from-cart'], ['dust2', 'xbox-smoke-from-long'],
  // (b12 review: the owner's way — no setting, no bind: Jump pressed by hand 60 ms after letting go, and 60 ms before it; CS2's window, arena-move.js JT_PRE / JT_POST)
  ['dust2', 'xbox-smoke-from-long', 'hand-after'], ['dust2', 'xbox-smoke-from-long', 'hand-before'],
  // (b13 PHYSICS lineups: Inferno "A Long Smoke From Mid", standing — lands since the grenades take CS2's collision attributes)
  ['inferno', 'a-long-smoke-from-mid'],
  // (b13 review: the owner's named long jump-throws — land since CS:GO's floor padding, arena-nades.js PAD_V2)
  ['mirage', 'window-smoke-from-t-spawn-trash-can'], ['dust2', 'xbox-smoke-from-nomal-t-spawn']];
for (const [m] of RUNS) { const f = path.join(MAPS, m + '.bsp'); if (!existsSync(f) || readFileSync(f).subarray(0, 4).toString() !== 'CS2M') { console.log('SKIP: no imported CS2 ' + m + ' in ' + MAPS); process.exit(0); } }
const server = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'SMOK01', HOST_KEY: 'k', GD_MAPS_DIR: MAPS, GD_ASSETS_DIR: ASSETS, CAMPAIGN_SAVE: path.join(mkdtempSync(path.join(os.tmpdir(), 'sl-')), 's.json') }, stdio: ['ignore', 'pipe', 'pipe'] });
process.on('exit', () => { try { server.kill(); } catch {} });
const base = await new Promise(r => server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) r('http://127.0.0.1:' + m[1]); }));
const b = await chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--use-angle=metal', '--mute-audio', '--autoplay-policy=no-user-gesture-required'] });
let ok = 0, n = 0; const lines = []; const check = (name, c, d = '') => { n++; if (c) ok++; const l = (c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 400) : ''); lines.push(l); console.log(l); };
const W = 1280, H = 720;
for (const [map, id, hand] of RUNS) {
  const [, kind, move, button, pos, land, air, name] = row(map, id), p = await b.newPage({ viewport: { width: W, height: H } }); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
  await p.addInitScript(hand => { localStorage.setItem('infra-name', 'Smoker'); localStorage.setItem('infra-face-name', 'Smoker'); localStorage.setItem('infra-face', 'smile'); localStorage.setItem('infra-player-preferences', JSON.stringify({ graphics: 'Low', jumpRelease: !hand })); }, hand);
  await p.goto(base + '/', { timeout: 180000 }); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 180000 }); await p.waitForTimeout(1200);
  await p.evaluate(() => document.querySelector('[data-start=arena]').click()); await p.waitForTimeout(500);
  await p.selectOption('#ss-ar-kind', 'practice'); await p.waitForTimeout(300); await p.selectOption('#ss-ar-map', map); await p.selectOption('#ss-ar-bots', '0');
  await p.evaluate(() => document.getElementById('ss-ar-solo').click());
  await p.waitForFunction(m => document.getElementById('ar-load')?.hidden !== false && __infra.lab.arenaScene?.inArena(__infra.camera.position.z) && __infra.lab.world?.operations?.game?.arena?.map === m && __infra.lab.practice, map, { timeout: 240000 });
  await p.waitForTimeout(3000);
  const cs2 = await p.evaluate(m => import('/arena-maps.js').then(am => { const M = am.ARENA_MAPS[m]; return { hammer: !!M?.hammer, size: M?.size }; }), map);
  check(`${map}: the imported CS2 map is the one in play (its Hammer frame)`, cs2.hammer, JSON.stringify(cs2));
  await p.keyboard.press('Escape'); await p.evaluate(() => __infra.lab.enter()); await p.mouse.move(W / 2, H / 2);
  await p.evaluate(() => __infra.lab.lan.act({ type: 'arena', action: { type: 'buy-nade', kind: 'smoke' } })); await p.keyboard.press('Digit8'); await p.waitForTimeout(1200);
  await p.keyboard.press('Backquote'); await p.waitForTimeout(200); await p.keyboard.type(pos); await p.keyboard.press('Enter'); await p.waitForTimeout(300); await p.keyboard.press('Backquote'); await p.waitForTimeout(300);
  await p.evaluate(() => __infra.lab.enter()); await p.waitForTimeout(1500);   // (settled on the floor, aim exactly the lineup's)
  const held = await p.evaluate(() => __infra.lab.pistol.current?.kind); check(`${map}: the smoke is in hand`, held === 'nade', held);
  await p.evaluate(() => { globalThis.__ts = null; addEventListener('gd-throw-start', e => { globalThis.__ts ??= { now: performance.now() / 1000, t: e.detail?.t }; }); });   // (b13: when the throw is sent after the release)
  await p.mouse.down({ button: 'left' }); await p.waitForTimeout(700);
  if (move === 'jump' && hand === 'hand-before') { await p.mouse.up({ button: 'left' }); await p.waitForTimeout(60); await p.keyboard.press('Space'); }
  else if (move === 'jump' && hand) { await p.keyboard.press('Space'); await p.waitForTimeout(60); await p.mouse.up({ button: 'left' }); }
  else if (move === 'jump') { await p.keyboard.press('Space'); await p.waitForTimeout(150); await p.mouse.up({ button: 'left' }); }
  else await p.mouse.up({ button: 'left' });
  const t0 = Date.now(); let land1 = null;
  while (Date.now() - t0 < 15000) { land1 = await p.evaluate(() => { const s = (__infra.lab.world.operations.game.combat?.nades || []).find(x => x.kind === 'smoke'); return s ? { x: s.x, y: s.y, z: s.z, phase: s.phase } : null; }); if (land1?.phase === 'smoke') break; await p.waitForTimeout(250); }
  const secs = (Date.now() - t0) / 1000;
  const miss = land1 ? await p.evaluate(({ m, land, L }) => import('/gd-lineups.js').then(g => import('/arena-maps.js').then(am => import('/facility-layout.js').then(fl => { const fr = g.mapFrame(am.ARENA_MAPS[m], fl.ARENA.cx, fl.ARENA.cz), h = fr.toHammer(land.x, land.y, land.z); return { h: h.map(v => +v.toFixed(1)), d: +Math.hypot(h[0] - L[0], h[1] - L[1], h[2] - L[2]).toFixed(1) }; }))), { m: map, land: land1, L: land }) : null;
  check(`${map} · ${name} (${move} ${button}${hand ? ', ' + hand : ''}): the host's smoke pops where CS2's does (within 16 HU of CS2's landing point)`, land1?.phase === 'smoke' && miss?.d <= 16, JSON.stringify({ miss, cs2: land, popped: +secs.toFixed(1) + ' s after the release', siteAir: air }));
  { const ts = await p.evaluate(() => globalThis.__ts), d = ts && Number.isFinite(ts.t) ? ts.now - ts.t : NaN, want = move === 'jump' && hand === 'hand-before' ? 7 / 64 + .1 : 7 / 64;   // (b13 PHYSICS lineups: CS2 builds the grenade 7 ticks after the release, 0.1 s later when the release came over 0.6 ticks before the jump — WEB memorin.app/mechanics/jump-throw)
    check(`${map}${hand ? ' ' + hand : ''}: the throw is sent at CS2's construction moment, ${(want * 1000).toFixed(1)} ms after the release (≤ 40 ms late for the page's timers)`, d >= want - 1e-3 && d <= want + .04, (d * 1000).toFixed(1) + ' ms'); }
  await p.waitForTimeout(1500); await p.screenshot({ path: path.join(out, map + '-' + id + (hand ? '-' + hand : '') + '.png') });
  check(`${map}: no page errors`, errs.length === 0, errs.slice(0, 3).join(' | '));
  await p.close(); }
writeFileSync(path.join(out, 'smoke-lineups.txt'), lines.join('\n') + '\n' + ok + '/' + n + '\n');
console.log(`${ok === n ? 'PASS' : 'FAIL'}: famous CS2 smoke lineups in the real game · ${ok}/${n} · frames in ${out}`); await b.close(); server.kill(); process.exit(ok === n ? 0 : 1);
