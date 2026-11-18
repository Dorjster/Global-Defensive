// Global Defensive 1.9.2 — a silent Shift-walk over LAN, in the real game (the owner's ITEM 6: "others must hear no
// footsteps; your own client plays at most CS2's quiet local walk sound if CS2 has one, otherwise nothing" — CS2 has none).
// Two muted browsers on the imported CS2 map (GD_MAPS_DIR / GD_ASSETS_DIR: the app's folders), Defuse, no bots, freeze 0:
// Darja hosts and listens, Bob walks. Every sound Bob's movement makes is read from the sound bank's tap (gd-sounds.js
// setGdTap: id, final gain, distance — the source named). For each walk (the same walks as tests/gd-silentwalk.mjs:
// Dust II's Short Stairs and Tunnel Stairs, Nuke's Ramp, Inferno's water):
//  W1 Bob walks it with Shift held, up and back down: Darja hears no step, landing, rung or splash of his, and Bob none of
//     his own; the pose Darja gets for him says walking (the host kept the bit);
//  W2 the same way run: Darja hears his steps (the test is not deaf), and no landing from the stairs / ramp;
//  W3 (once a map) a jump where he stands: Darja hears its landing (the host's count);
//  and the imported map is loaded, no page errors.
//   node tests/browser/gd-silentwalk-lan-e2e.mjs <repo-root> <out-dir> [map=dust2] [preset=Medium]
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import { mkdtempSync, mkdirSync, existsSync, writeFileSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root = '.', out = path.join(os.tmpdir(), 'gd-silentwalk-lan'), ...rest] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const opt = Object.fromEntries(rest.map(a => a.split('='))), MAP = opt.map || 'dust2', PRESET = opt.preset || 'Medium';
const APP = path.join(os.homedir(), 'Library/Application Support/Global Defensive');
const MAPS = process.env.GD_MAPS_DIR || path.join(APP, 'maps'), ASSETS = process.env.GD_ASSETS_DIR || path.join(APP, 'assets');
// [name, x, z, feet (game units), heading x, z] — tests/gd-silentwalk.mjs AT
const WALKS = { dust2: [['Short Stairs', 104.0364, -924.0636, 28.9406, -0.3827, -0.9239], ['Tunnel Stairs', -154.5939, -841.5061, 32.6352, 0.7071, -0.7071]], nuke: [['Ramp', 81.8939, -1062.0242, 44.0267, 0.7071, 0.7071]], inferno: [['water', -27.7091, -993.0279, 40.9479, 0.7071, -0.7071]] };
if (!WALKS[MAP]) { console.log('SKIP: no walks for ' + MAP); process.exit(0); }
if (!existsSync(path.join(MAPS, MAP + '.bsp'))) { console.log('SKIP: no imported ' + MAP + ' map in ' + MAPS); process.exit(0); }
const slog = [], server = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'GDSIL1', HOST_KEY: 'k', GD_DATA_DIR: mkdtempSync(path.join(os.tmpdir(), 'gd-sil-data-')), CAMPAIGN_SAVE: path.join(mkdtempSync(path.join(os.tmpdir(), 'gd-sil-')), 's.json'), GD_ASSETS_DIR: ASSETS, GD_MAPS_DIR: MAPS }, stdio: ['ignore', 'pipe', 'pipe'] });
process.on('exit', () => { try { server.kill(); } catch {} });
server.stderr.on('data', d => slog.push(String(d)));
const base = await new Promise((r, j) => { const t = setTimeout(() => j(Error('no server')), 120000); server.stdout.on('data', d => { slog.push(String(d)); const m = /localhost:(\d+)/.exec(String(d)); if (m) { clearTimeout(t); r('http://127.0.0.1:' + m[1]); } }); });
const browsers = [], launch = () => chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--mute-audio', '--use-angle=metal', '--autoplay-policy=no-user-gesture-required'] });
let ok = 0, n = 0; const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 500) : '')); }; const errs = [];
async function open(who) { const bw = await launch(); browsers.push(bw); const p = await (await bw.newContext({ viewport: { width: 960, height: 600 } })).newPage(); p.on('pageerror', e => errs.push(who + ': ' + e.message)); p.on('dialog', d => d.accept());
  await p.addInitScript(P => { const n = P.who; localStorage.setItem('infra-face', 'smile'); localStorage.setItem('infra-name', n); localStorage.setItem('infra-face-name', n); localStorage.setItem('infra-player-preferences', JSON.stringify({ graphics: P.preset, gdPreset: P.preset })); }, { who, preset: PRESET });
  await p.goto(base + '/', { waitUntil: 'domcontentloaded' /* (not 'load': gd.css's Google Fonts import can hang on a slow or offline network; the game waits for __infra below) */, timeout: 120000 }); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 120000 }); await p.waitForTimeout(1200); return p; }
const report = { map: MAP, preset: PRESET, walks: [] };
try {
  const D = await open('Darja'), B = await open('Bob');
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
  const info = await B.evaluate(() => ({ tris: __infra.renderer.info.render.triangles, map: __infra.lab.world.operations.game.arena?.map, proto: __infra.lab.lan.protocol }));
  check(`A1 the imported CS2 map is loaded (${MAP}: ${(info.tris / 1e6).toFixed(2)} M triangles a frame)`, info.map === MAP && (info.tris > 1e6 || /"file":\s*true/.test(slog.join(''))), JSON.stringify(info));
  for (const P of [D, B]) await P.evaluate(async () => { const cv = __infra.renderer.domElement; Object.defineProperty(document, 'pointerLockElement', { configurable: true, get: () => cv }); __infra.lab.enter();
    window.__mt = []; (await import('/gd-sounds.js')).setGdTap((id, g, hu, occ, o) => { if (/^(step|land|water|wade)/.test(id)) window.__mt.push([id, +(+g).toFixed(4), Math.round(hu || 0), o?.src || null, Math.round(performance.now())]); }); });
  const taps = P => P.evaluate(() => window.__mt.splice(0));
  const place = (P, x, z, fy, dx, dz) => P.evaluate(([x, z, fy, dx, dz]) => { const eye = fy + 9.7; __infra.lab.look(x, z, x + dx * 50, eye, z + dz * 50, eye); }, [x, z, fy, dx, dz]);
  const keyEv = (P, type, key, code) => P.evaluate(([type, key, code]) => window.dispatchEvent(new KeyboardEvent(type, { key, code, bubbles: true })), [type, key, code]);
  const amOf = P => P.evaluate(() => { const a = __infra.lab.move?.am; return a ? { x: a.x, y: a.y, z: a.z, g: a.onGround } : null; });
  // Bob's mv as Darja's page has it (the host's word), sampled while he moves.
  const watchMv = () => D.evaluate(() => { window.__mv = []; clearInterval(window.__mvT); window.__mvT = setInterval(() => { const p = (__infra.lab.lan.players || []).find(q => q.name === 'Bob'); if (p?.pose && Number.isInteger(p.pose.mv)) window.__mv.push(p.pose.mv); const m = [...__infra.lab.lan.models.values()].find(q => q.pname === 'Bob'); window.__vis = (window.__vis || 0) + (m && (m.g.visible || m.smokeHid) ? 1 : 0); window.__visN = (window.__visN || 0) + 1; }, 50); });
  const mvSeen = () => D.evaluate(() => { clearInterval(window.__mvT); window.__visLast = [window.__vis || 0, window.__visN || 0]; window.__vis = window.__visN = 0; return window.__mv.splice(0); });
  // A spot for Darja: beside Bob's start (perpendicular, then behind), on a floor, not in a wall; else his start minus 12 units.
  const spotFor = (x, z, fy, dx, dz) => B.evaluate(async ([x, z, fy, dx, dz]) => { const { groundAt, blocked, MOVE } = await import('/arena-move.js'); const bx = __infra.lab.arenaScene.boxes, R = bx.bodyRadius || MOVE.radius;
    for (const [ox, oz] of [[-dz * 6, dx * 6], [dz * 6, -dx * 6], [-dx * 8, -dz * 8], [-dz * 10, dx * 10], [dz * 10, -dx * 10], [-dx * 14, -dz * 14]]) { const px = x + ox, pz = z + oz, g = groundAt(bx, px, pz, fy + 3); if (Number.isFinite(g) && Math.abs(g - fy) < 4 && !blocked(bx, null, px, pz, g + .05, MOVE.height, R)) return [px, pz, g]; }
    return [x - dx * 12, z - dz * 12, fy]; }, [x, z, fy, dx, dz]);
  const walk = async (P, ms, shift) => { if (shift) { await keyEv(P, 'keydown', 'Shift', 'ShiftLeft'); await P.waitForTimeout(80); } await keyEv(P, 'keydown', 'w', 'KeyW'); await P.waitForTimeout(ms); await keyEv(P, 'keyup', 'w', 'KeyW'); await P.waitForTimeout(450); if (shift) await keyEv(P, 'keyup', 'Shift', 'ShiftLeft'); };
  const fromBob = L => L.filter(t => t[3] === 'Bob' && t[1] > 0), ownMove = L => L.filter(t => /^(step|land|water|wade)/.test(t[0]) && (t[3] === null || t[3] === 'me'));
  let jumped = false, shifted = false;
  for (const [name, x, z, fy, dx, dz] of WALKS[MAP]) {
    const [sx, sz, sy] = await spotFor(x, z, fy, dx, dz); await place(D, sx, sz, sy, dx, dz);
    const R = { name };
    for (const [leg, shift, ms] of [['walk', true, 2200], ['run', false, 1150]]) {
      await place(B, x, z, fy, dx, dz); await B.waitForTimeout(900); await taps(D); await taps(B); await watchMv();
      const a0 = await amOf(B); await D.evaluate(() => { window.__fN = 0; window.__f0 = performance.now(); window.__fOn = true; const f = () => { if (!window.__fOn) return; window.__fN++; requestAnimationFrame(f); }; requestAnimationFrame(f); }); await walk(B, ms, shift); const a1 = await amOf(B); const fps = await D.evaluate(() => { window.__fOn = false; return +(window.__fN / ((performance.now() - window.__f0) / 1000)).toFixed(1); });
      let back = null, tdb = [], tbb = [];
      if (shift) await B.waitForTimeout(300); const td = await taps(D), tb = await taps(B);   // (reviewer: the forward walk's sounds — they used to be cleared here, before the check, so only the walk back was checked)
      if (shift) { await B.evaluate(([dx, dz]) => __infra.lab.look(__infra.lab.move.am.x, __infra.lab.move.am.z, __infra.lab.move.am.x - dx * 50, __infra.camera.position.y, __infra.lab.move.am.z - dz * 50, __infra.camera.position.y), [dx, dz]).catch(() => {}); }
      if (shift) { await B.waitForTimeout(600); await taps(D); await taps(B); const b0 = await amOf(B); await walk(B, ms, true); const b1 = await amOf(B); tdb = await taps(D); tbb = await taps(B); back = { from: b0, to: b1 }; }
      const mv = await mvSeen(), dist = a0 && a1 ? Math.hypot(a1.x - a0.x, a1.z - a0.z) / (2.54 / 16.5) : 0, rise = a0 && a1 ? (a1.y - a0.y) / (2.54 / 16.5) : 0;
      R[leg] = { fps, dist: Math.round(dist), rise: Math.round(rise), heard: fromBob(td), own: ownMove(tb), back, heardBack: fromBob(tdb), ownBack: ownMove(tbb), mvWalking: mv.filter(b => b & 2).length, mvN: mv.length, bobDrawn: await D.evaluate(() => window.__visLast) };
      console.log(`INFO ${MAP} · ${name} · ${leg}: ${Math.round(dist)} HU (rise ${Math.round(rise)} HU) · Darja heard ${JSON.stringify(R[leg].heard.slice(0, 6))} · Bob own ${JSON.stringify(R[leg].own.slice(0, 4))}${back ? ` · back: Darja ${JSON.stringify(R[leg].heardBack.slice(0, 6))}, own ${JSON.stringify(R[leg].ownBack.slice(0, 4))}` : ''} · mv walking ${R[leg].mvWalking}/${mv.length} · Darja ${fps} fps`); }
    report.walks.push(R); check(`W4 ${MAP} · ${name}: Darja's frame rate while Bob moves (${PRESET}): ${R.walk.fps} / ${R.run.fps} fps (two browsers on one laptop)`, R.walk.fps >= 50 && R.run.fps >= 50);
    check(`W1 ${MAP} · ${name}: Bob Shift-walks it (${R.walk.dist} HU, ${R.walk.rise >= 0 ? 'up' : 'down'} ${Math.abs(R.walk.rise)} HU) and back — Darja hears nothing of his movement, Bob nothing of his own; the host passed his walk bit`,
      R.walk.dist > 200 && R.walk.heard.length === 0 && R.walk.heardBack.length === 0 && R.walk.own.length === 0 && R.walk.ownBack.length === 0 && R.walk.mvWalking > 10, JSON.stringify({ heard: R.walk.heard, back: R.walk.heardBack, own: R.walk.own, ownBack: R.walk.ownBack, mv: [R.walk.mvWalking, R.walk.mvN] }));
    const steps = R.run.heard.filter(t => /^step\./.test(t[0])).length, lands = R.run.heard.filter(t => /^land\./.test(t[0])).length;
    check(`W2 ${MAP} · ${name}: the same way run, Darja hears his steps (${steps}) and no landing from it (${lands})`, steps >= 2 && lands === 0, JSON.stringify(R.run.heard.slice(0, 8)));
    if (!jumped) { jumped = true; await place(B, x, z, fy, dx, dz); await B.waitForTimeout(900); await taps(D); await keyEv(B, 'keydown', ' ', 'Space'); await B.waitForTimeout(120); await keyEv(B, 'keyup', ' ', 'Space'); await B.waitForTimeout(1600);
      const tj = fromBob(await taps(D)); report.jump = tj; check(`W3 ${MAP}: a jump where Bob stands — Darja hears its landing (the host's count)`, tj.some(t => /^land\./.test(t[0])), JSON.stringify(tj)); }
    if (!shifted) { shifted = true; await place(B, x, z, fy, dx, dz); await B.waitForTimeout(900); await taps(D); await taps(B);
      // W5 (reviewer): a run (0.5 s), then Shift pressed with W still held (0.9 s, inside the route) — the run is heard; no step, splash or
      // wade from 0.3 s after Shift (the slow-down from 250 included; a landing off a ledge past the route end would be a real one).
      await keyEv(B, 'keydown', 'w', 'KeyW'); await B.waitForTimeout(500); await keyEv(B, 'keydown', 'Shift', 'ShiftLeft'); const tB = await B.evaluate(() => performance.now()), tD = await D.evaluate(() => performance.now());
      await B.waitForTimeout(900); await keyEv(B, 'keyup', 'w', 'KeyW'); await B.waitForTimeout(450); await keyEv(B, 'keyup', 'Shift', 'ShiftLeft');
      const ts = fromBob(await taps(D)), ob = ownMove(await taps(B)), before = ts.filter(t => t[4] < tD).length, late = ts.filter(t => t[4] > tD + 300 && !/^land\./.test(t[0])), ownLate = ob.filter(t => t[4] > tB + 60 && !/^land\./.test(t[0]));
      report.shift = { tD, tB, heard: ts, own: ob }; check(`W5 ${MAP} · ${name}: Bob runs (Darja heard ${before} steps), then presses Shift — nothing heard from 0.3 s after it (${late.length}), none of his own after it (${ownLate.length})`, before >= 1 && late.length === 0 && ownLate.length === 0, JSON.stringify({ ts, ob })); }
  }
  check('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
} catch (e) { check('the run finished', false, (e.stack || e.message) + ' · page errors: ' + errs.slice(0, 3).join(' | ')); }
finally { writeFileSync(path.join(out, 'silentwalk-lan-' + MAP + '-' + PRESET + '.json'), JSON.stringify(report, null, 1)); for (const b of browsers) await b.close().catch(() => {}); server.kill(); }
console.log(`${ok}/${n} silent-walk LAN checks passed (${MAP}, ${PRESET})`); process.exit(ok === n ? 0 : 1);
