// Global Defensive (b12 DROP LANDING) in real browsers over LAN, on the CS2 Dust II map file with the imported assets:
// a G drop tumbles in 3D, touches down in the pose its tumble left it in and tips over onto a face (a rifle on either
// side, at whatever heading it came down; on stairs along the steps) instead of snapping flat. The host (Darja) drops;
// a client (Bob) watches. Each drop's motion is recorded frame by frame on Bob's page and laid out as a frame sheet
// (the recorded poses re-posed one by one and photographed): flat landings, landings on an end, on stairs, a jump-throw.
// Bob's drawn rest pose must equal the host's (it.q) and the host's own drawing; E still picks a toppled gun up.
//   GD_MAPS_DIR=<maps> GD_ASSETS_DIR=<assets> node tests/browser/gd-drop-land-e2e.mjs <repo-root> <out-dir>
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import { mkdtempSync, mkdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root = '.', out = path.join(os.tmpdir(), 'gd-drop-land-e2e')] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const MAPS = process.env.GD_MAPS_DIR || path.join(root, 'user-maps'), ASSETS = process.env.GD_ASSETS_DIR || path.join(root, 'user-assets');
if (!existsSync(path.join(MAPS, 'dust2.bsp'))) { console.log('SKIP: no Dust II map file in ' + MAPS); process.exit(0); }
const server = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'GDLND1', HOST_KEY: 'k', GD_MAPS_DIR: MAPS, GD_ASSETS_DIR: ASSETS, CAMPAIGN_SAVE: path.join(mkdtempSync(path.join(os.tmpdir(), 'gdlnd-')), 's.json') }, stdio: ['ignore', 'pipe', 'pipe'] });
process.on('exit', () => { try { server.kill(); } catch {} });
let serr = ''; server.stderr.on('data', d => { serr += d; });
const base = await new Promise((r, j) => { const t = setTimeout(() => j(Error('no server: ' + serr.slice(-300))), 120000); server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) { clearTimeout(t); r('http://127.0.0.1:' + m[1]); } }); });
let ok = 0, n = 0; const errs = []; const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 400) : '')); };
const bw = await chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--mute-audio', '--use-angle=metal'] });
async function open(who) { const p = await (await bw.newContext({ viewport: { width: 1100, height: 700 } })).newPage(); p.on('pageerror', e => errs.push(who + ': ' + e.message)); p.on('dialog', d => d.accept());
  await p.addInitScript(n => { localStorage.setItem('infra-face', 'smile'); localStorage.setItem('infra-name', n); localStorage.setItem('infra-face-name', n); }, who);
  await p.goto(base + '/', { waitUntil: 'domcontentloaded', timeout: 120000 }); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 120000 }); await p.waitForTimeout(800); return p; }
const inArena = () => document.getElementById('ar-load')?.hidden !== false && __infra.lab.arenaScene?.inArena(__infra.camera.position.z);
const HU = 2.54 / 16.5, EYE = 9.7;
try {
  const D = await open('Darja'), B = await open('Bob');
  await D.evaluate(() => document.querySelector('[data-start=arena]').click()); await D.waitForTimeout(400); await D.selectOption('#ss-ar-kind', 'practice'); await D.waitForTimeout(300); await D.selectOption('#ss-ar-map', 'dust2'); await D.evaluate(() => { const b = document.getElementById('ss-ar-bots'); if (b) { b.value = '0'; b.dispatchEvent(new Event('change', { bubbles: true })); } const s = document.getElementById('ss-pr-bots'); if (s) { s.value = 'stand'; s.dispatchEvent(new Event('change', { bubbles: true })); } const f = document.getElementById('ss-ar-freeze'); if (f) { f.value = '0'; f.dispatchEvent(new Event('change', { bubbles: true })); } });   // (Practice on Dust II: no rounds, freeze 0; Bob joins the room)
  await D.evaluate(() => document.getElementById('ss-ar-host').click()); await D.waitForFunction(inArena, null, { timeout: 300000 });
  const code = await D.evaluate(() => __infra.lab.lan.roomCode);
  await B.evaluate(() => document.querySelector('[data-start=join]').click()); await B.waitForSelector('#ss-code'); await B.fill('#ss-jname', 'Bob'); await B.fill('#ss-code', code); await B.evaluate(() => document.getElementById('ss-join').click());
  await B.waitForFunction(inArena, null, { timeout: 300000 }); await B.waitForTimeout(2500);
  for (const P of [D, B]) { if (await P.evaluate(() => { const e = document.getElementById('start-screen'); return !!e && !e.hidden; })) await P.keyboard.press('Escape'); await P.evaluate(() => { try { __infra.lab.arenaUI.buy(false); } catch {} try { if (!document.getElementById('ar-team').hidden) __infra.lab.arenaUI.teamMenu(false); } catch {} }); }
  check('the CS2 Dust II map file is in use (imported map, not the built-in stand-in)', await D.evaluate(async () => !!(await import('/arena-maps.js')).ARENA_MAPS.dust2.fromFile));
  check('the CS2 weapon models are the imported ones', await B.evaluate(async () => (await import('/weapon-models.js')).modelFromFile('ak')));
  const act = (p, a) => p.evaluate(a => __infra.lab.lan.act({ type: 'arena', action: a }).then(r => r ?? null, e => ({ error: e.message })), a);
  // Spots: an open run (flat for 30 units ahead, nothing in the way) and one whose landing zone (16–28 ahead) is stairs.
  const spots = await D.evaluate(async () => { const { ARENA } = await import('/facility-layout.js'), { ARENA_MAPS, segmentClear } = await import('/arena-maps.js'), M = ARENA_MAPS.dust2, Bx = __infra.lab.arenaScene.boxes;
    const fl = (x, z) => M.nav ? M.nav.floorAt(x - ARENA.cx, z - ARENA.cz) : 0; let flat = null, stairs = [];
    const starts = [...M.ct, ...M.t]; for (let gx = -12; gx <= 12; gx++) for (let gz = -12; gz <= 12; gz++) starts.push([gx * 22, gz * 22]);
    for (const s of starts) for (let a = 0; a < 8; a++) { const x0 = ARENA.cx + s[0], z0 = ARENA.cz + s[1], f0 = fl(x0, z0); if (!Number.isFinite(f0)) continue;
      const yaw = a * Math.PI / 4, dx = -Math.sin(yaw), dz = -Math.cos(yaw), px = -dz, pz = dx; let clear = true;
      for (const h of [2, 6, 12]) for (const o of [-1.5, 1.5]) if (clear && !(segmentClear(Bx, x0 + px * o, f0 + h, z0 + pz * o, x0 + px * o + dx * 30, f0 + h + 0, z0 + pz * o + dz * 30))) clear = false;
      if (!clear) continue; const prof = []; for (let d = 0; d <= 30; d += 1) prof.push(fl(x0 + dx * d, z0 + dz * d)); if (prof.some(v => !Number.isFinite(v))) continue;
      const bx = x0 + dx * 21 + px * 11, bz = z0 + dz * 21 + pz * 11, bf = fl(bx, bz); if (!Number.isFinite(bf) || !segmentClear(Bx, bx, bf + 9.7, bz, x0 + dx * 21, f0 + 1, z0 + dz * 21)) continue;   // (Bob's watching place: beside the landing zone, a clear view onto it)
      const zone = prof.slice(14, 29), steps = zone.slice(1).filter((v, i) => Math.abs(v - zone[i]) > .25).length, rise = Math.max(...zone) - Math.min(...zone);
      if (!flat && prof.every(v => Math.abs(v - f0) < .2)) flat = { x: x0, z: z0, f: f0, yaw, bx, bz, bf };
      if (prof.slice(0, 12).every(v => Math.abs(v - f0) < .3) && steps >= 2 && rise > .8 && rise < 5 && stairs.length < 6) stairs.push({ x: x0, z: z0, f: f0, yaw, bx, bz, bf, rise: +rise.toFixed(2), steps }); }
    return { flat, stairs }; });
  check('spots found on Dust II: an open flat run and stairs in a landing zone', !!spots.flat && spots.stairs.length > 0, JSON.stringify({ flat: spots.flat && [spots.flat.x, spots.flat.z].map(v => v.toFixed(0)), stairs: spots.stairs.map(s => s.rise + '/' + s.steps) }));
  const ITEM = { ak: 'primary', sniper: 'primary', deagle: 'secondary', m4: 'primary', negev: 'primary' };
  // One drop: Darja at the spot looking along its yaw (the room's copy of her pose), Bob beside the landing zone watching.
  async function dropOnce(spot, id, extra = {}) {
    await act(D, { type: 'loadout', ...(ITEM[id] === 'secondary' ? { secondary: id } : { primary: id }) }); await D.waitForTimeout(250);
    await D.evaluate(s => { const y = s.f + 9.7; __infra.lab.look(s.x, s.z, s.x - Math.sin(s.yaw) * 30, y - (s.pitch || 0), s.z - Math.cos(s.yaw) * 30, y); }, { ...spot, pitch: extra.pitch || 0 });
    await B.evaluate(s => { const y = s.bf + 9.7, tx = s.x - Math.sin(s.yaw) * 21, tz = s.z - Math.cos(s.yaw) * 21; __infra.lab.look(s.bx, s.bz, tx, s.f + .5, tz, y); }, spot);
    await D.waitForTimeout(700);
    await B.evaluate(() => { const W = window; W.__rec = {}; const known = new Set(); for (const o of __infra.lab.arenaScene.group.children) if (o.userData.gid) known.add(o.userData.gid); W.__known = known; W.__recOn = true;
      const loop = () => { if (!W.__recOn) return; const t = performance.now(); for (const o of __infra.lab.arenaScene.group.children) { const g = o.userData.gid; if (!g || W.__known.has(g)) continue; (W.__rec[g] ??= []).push([t, o.quaternion.x, o.quaternion.y, o.quaternion.z, o.quaternion.w, o.position.x, o.position.y, o.position.z]); } requestAnimationFrame(loop); }; requestAnimationFrame(loop); });
    const before = await D.evaluate(() => (__infra.lab.world.operations.game.combat.ground || []).map(x => x.id));
    const dir = { dx: -Math.sin(spot.yaw) * Math.cos(extra.pitch || 0), dy: -Math.sin(extra.pitch || 0), dz: -Math.cos(spot.yaw) * Math.cos(extra.pitch || 0) };
    const r = await act(D, { type: 'drop', slot: ITEM[id], ...dir, vx: 0, vy: extra.vy || 0, vz: 0 });
    const it = await D.waitForFunction(b => (__infra.lab.world.operations.game.combat.ground || []).find(x => !b.includes(x.id)) || null, before, { timeout: 5000 }).then(h => h.jsonValue()).catch(() => null);
    if (!it) return { it: null, r };
    await B.waitForTimeout((it.fly?.ms || 800) + 2200);   // (the flight, then the topple and its rock)
    await B.evaluate(() => { window.__recOn = false; });
    const land = await D.evaluate(async it => { const P = await import('/gd-drop-phys.js'), W = await import('/weapons-data.js'), L = P.landPose(it.item, W.weaponById(it.item)?.kind, it.fly, it.id); return { ang: L.ang, dx: L.dx, dz: L.dz }; }, it);
    const meshOf = p => p.evaluate(id => { for (const o of __infra.lab.arenaScene.group.children) if (o.userData.gid === id) return [o.quaternion.x, o.quaternion.y, o.quaternion.z, o.quaternion.w, o.position.x, o.position.y, o.position.z]; return null; }, it.id);
    const mb = await meshOf(B), md = await meshOf(D), seenB = await B.evaluate(id => (__infra.lab.world.operations.game.combat.ground || []).find(x => x.id === id) || null, it.id), rec = await B.evaluate(id => window.__rec[id] || [], it.id);
    const sink = await B.evaluate(async ([id, item, fy]) => { const P = await import('/gd-drop-phys.js'), Wm = await import('/weapon-models.js'), Wd = await import('/weapons-data.js'), r = Wm.groundRest(item), S0 = P.restShape(item, Wd.weaponById(item)?.kind), S = r.c && r.hs ? { c: r.c, h: r.hs, ax: S0.ax, cyl: S0.cyl } : S0;
      let m = Infinity; for (const f of (window.__rec[id] || [])) m = Math.min(m, f[6] - P.liftOf(S, [f[1], f[2], f[3], f[4]]) - fy); return m; }, [it.id, it.item, spot.f ?? (it.y || 0)]);   // (b13: against the spot's own floor, as gd-drop-body-e2e: a later drop may come to rest on the guns lying there, so it.y is not the floor; the rigid body's hull edges are rounded by <= 0.2 u) (review: the lowest point of the drawn body over the floor it rests on, through the whole recording)
    return { it, land, mb, md, seenB, rec, spot, sink };
  }
  const restIndex = R => { const fin = R[R.length - 1]; let i = R.length - 1; while (i > 0 && Math.hypot(...R[i - 1].slice(1, 8).map((v, k) => v - fin[k + 1])) < 1e-5) i--; return i; };   // (the first frame of its rest pose)
  const qAng = (a, b) => 2 * Math.acos(Math.min(1, Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]) / (Math.hypot(a[0], a[1], a[2], a[3]) * Math.hypot(b[0], b[1], b[2], b[3]))));
  const deg = r => (r * 180 / Math.PI).toFixed(1) + '°';
  // The frame sheet of one drop: the last ~1.1 s of Bob's recording before it came to rest (its touch-down, the topple,
  // the rock), re-posed frame by frame on Bob's page and photographed around the landing zone.
  async function sheet(name, d) { const R = d.rec; if (R.length < 4) return 0; const fin = R[R.length - 1], restI = restIndex(R);
    await B.evaluate(([s, f]) => { const a = Math.atan2(s.bx - f[5], s.bz - f[7]); __infra.lab.look(f[5] + Math.sin(a) * 6, f[7] + Math.cos(a) * 6, f[5], f[6], f[7], s.bf + 9.7); }, [d.spot, fin]); await B.waitForTimeout(800);   // (Bob steps over to 6 units from where it came to rest, on his side, and looks at it)
    const t1 = R[restI][0], t0 = t1 - 650, pick = [];   /* (its last 0.65 s: the end of the flight, the touch-down, the topple and the rock) */ for (let k = 0; k < 10; k++) { const tt = t0 + (t1 - t0) * k / 9; let best = 0; for (let i = 0; i < R.length; i++) if (Math.abs(R[i][0] - tt) < Math.abs(R[best][0] - tt)) best = i; pick.push(best); }
    await B.evaluate(id => { for (const o of __infra.lab.arenaScene.group.children) if (o.userData.gid && o.userData.gid !== id && o.visible) { o.visible = false; o.userData.sheetHid = true; } }, d.it.id);   // (the other drops lying there hidden for the photos)
    const shots = []; for (const i of pick) { await B.evaluate(([id, f]) => { for (const o of __infra.lab.arenaScene.group.children) if (o.userData.gid === id) { o.quaternion.set(f[1], f[2], f[3], f[4]); o.position.set(f[5], f[6], f[7]); } }, [d.it.id, R[i]]);
      await B.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))); shots.push({ t: Math.round(R[i][0] - t1), png: (await B.screenshot({ type: 'png', clip: { x: 300, y: 175, width: 500, height: 350 } })).toString('base64') }); }
    await B.evaluate(([id, f]) => { for (const o of __infra.lab.arenaScene.group.children) if (o.userData.gid === id) { o.quaternion.set(f[1], f[2], f[3], f[4]); o.position.set(f[5], f[6], f[7]); } }, [d.it.id, fin]);
    await B.evaluate(() => { for (const o of __infra.lab.arenaScene.group.children) if (o.userData.sheetHid) { o.visible = true; delete o.userData.sheetHid; } });
    const S = await (await bw.newContext({ viewport: { width: 1250, height: 760 } })).newPage();
    await S.setContent(`<body style="margin:0;background:#111;color:#eee;font:13px sans-serif"><div style="padding:6px 8px">${name} — ${d.it.item} · touch-down tip ${deg(d.land.ang)} · ${R.length} frames recorded on the LAN client (ms before rest)</div><div style="display:grid;grid-template-columns:repeat(5,246px);gap:4px;padding:4px">${shots.map(s => `<div><img style="width:246px;height:172px;display:block" src="data:image/png;base64,${s.png}"><div>${s.t} ms</div></div>`).join('')}</div></body>`);
    await S.waitForFunction(() => [...document.images].every(i => i.complete && i.naturalWidth > 0), null, { timeout: 15000 }).catch(() => {}); await S.waitForTimeout(300);   // (every frame decoded before the photo)
    await S.screenshot({ path: path.join(out, name + '.png') }); await S.close(); return shots.length; }
  const results = [], want = { flat: null, end: null };
  // Flat ground: drops until one came down nearly flat (< 25° to tip) and one on an end (> 65°) — the item's own tumble decides.
  for (let k = 0; k < 10 && (!want.flat || !want.end); k++) { const id = ['ak', 'sniper', 'deagle', 'm4', 'negev'][k % 5], d = await dropOnce(spots.flat, id); if (!d.it) { check('dropped ' + id, false, JSON.stringify(d.r)); continue; } results.push(['flat#' + k, d]);
    if (!want.flat && d.land.ang < .45) want.flat = d; if (!want.end && d.land.ang > 1.13) want.end = d; }
  const jt = await dropOnce(spots.flat, 'ak', { vy: 301.993 * HU }); if (jt.it) results.push(['jump-throw', jt]);
  let st = null; for (const s of spots.stairs) { const d = await dropOnce(s, 'ak'); if (!d.it) continue; results.push(['stairs', d]); if (d.it.tn || Math.abs(d.it.y - s.f) > .3) { st = d; break; } }   // (b13: the rigid-body drop (gd-drop-body) keeps a full 3D pose and no rest plane (tn): on the steps = it came to rest below the top step)
  for (const [nm, d] of results) { const it = d.it, q = it.q;
    check(`${nm} (${it.item}): the host decided a 3D rest pose (it.q) and the client drew exactly it — same pose, same place (LAN, no jitter)`, Array.isArray(q) && d.mb && d.md && qAng(q, d.mb) < .02 && qAng(d.mb, d.md) < .02 && Math.hypot(d.mb[4] - d.md[4], d.mb[5] - d.md[5], d.mb[6] - d.md[6]) < .05 && Math.hypot(d.mb[4] - it.x, d.mb[6] - it.z) < .8,
      'client vs host ' + (d.mb && d.md ? deg(qAng(d.mb, d.md)) + ' / ' + Math.hypot(d.mb[4] - d.md[4], d.mb[5] - d.md[5], d.mb[6] - d.md[6]).toFixed(3) : 'missing') + ' · tip ' + deg(d.land.ang) + ' · ' + d.rec.length + ' frames');
    check(`${nm}: the client's own copy of the item carries the same pose`, d.seenB && JSON.stringify(d.seenB.q) === JSON.stringify(q));
    if (nm !== 'stairs') check(`${nm}: no end of it sinks into the floor in flight, on a bounce, the skid or the topple (its turned body, not just a point)`, d.sink > -.2, 'lowest point ' + d.sink.toFixed(2) + ' units from the floor at worst'); }
  // (b13 integrate: 10° → 15°. The b13 rigid body (gd-drop-body) rocks onto its face under gravity instead of b12's eased
  // settle: 10.2–10.9° in one 60 Hz frame is a physical tip, not a snap; snaps are judged by gd-drop-body-e2e — every frame the
  // LAN client draws lies on the host's flight.)
  if (want.flat) { const R = want.flat.rec, ri = restIndex(R); let a = 0; for (let i = ri; i > 0 && R[ri][0] - R[i - 1][0] < 500; i--) a = Math.max(a, qAng(R[i - 1].slice(1, 5), R[i].slice(1, 5)) / Math.max(1, (R[i][0] - R[i - 1][0]) / 16.7)); check('a drop that comes down nearly flat settles smoothly into the pose it landed in (no snap: under 15° a 60 Hz frame in its last 0.5 s)', a < .262 && want.flat.land.ang < .45, deg(a) + ' per frame at most · tip ' + deg(want.flat.land.ang)); await sheet('drop-land-flat', want.flat); }
  else check('a drop came down nearly flat in 10 tries', false);
  if (want.end) { const R = want.end.rec; let biggest = 0; for (let i = 1; i < R.length; i++) biggest = Math.max(biggest, qAng(R[i - 1].slice(1, 5), R[i].slice(1, 5)));
    const dur = (() => { const fin = R[R.length - 1]; let i = R.length - 1; while (i > 0 && qAng(R[i - 1].slice(1, 5), fin.slice(1, 5)) < .01) i--; let j = i; while (j > 0 && qAng(R[j - 1].slice(1, 5), fin.slice(1, 5)) < want.end.land.ang * .9) j--; return R[i][0] - R[j][0]; })();
    check('a drop that lands on an end tips over through the frames (no one-frame snap: no turn over 25° between frames)', biggest < .44 && dur > 80, 'largest frame-to-frame turn ' + deg(biggest) + ' · last 90% of the tip over ' + dur.toFixed(0) + ' ms'); await sheet('drop-land-on-end', want.end); }
  else check('a drop came down on an end in 10 tries', false);
  if (jt.it) await sheet('drop-land-jump-throw', jt);
  if (st) { check('on stairs it rests along the steps (below the top step, in its own 3D pose)', Math.abs(st.it.y - st.spot.f) > .3 && Array.isArray(st.it.q), 'floor ' + (+st.it.y).toFixed(2) + ' vs the top ' + st.spot.f.toFixed(2) + ' · q ' + JSON.stringify(st.it.q)); await sheet('drop-land-stairs', st); }
  else check('a drop came to rest tilted on stairs', false, spots.stairs.length + ' stair spots tried');
  // E still finds a toppled gun in whatever pose it lies (the host judges the press: CS2's use radius, the look).
  { const d = want.end || results[results.length - 1][1], it = d.it, p0 = { x: it.x + 4, z: it.z + 1 };
    await D.evaluate(([s, it]) => { __infra.lab.look(s.x, s.z, it.x, (it.y || 0) + .3, it.z); }, [p0, it]); await D.waitForTimeout(700);
    const look = await D.evaluate(() => { const v = new (__infra.camera.position.constructor)(0, 0, -1).applyQuaternion(__infra.camera.quaternion); return { dx: v.x, dy: v.y, dz: v.z }; });
    await act(D, { type: 'pickup', id: it.id, use: 1, swap: true, ...look }); await D.waitForTimeout(600);
    check('E picks up a gun that toppled (any pose: the aim test is the item\'s place, not its pose)', !(await D.evaluate(id => (__infra.lab.world.operations.game.combat.ground || []).some(x => x.id === id), it.id)), it.id + ' (' + it.item + ')'); }
  check('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  writeFileSync(path.join(out, 'drops.json'), JSON.stringify(results.map(([nm, d]) => ({ nm, item: d.it.item, id: d.it.id, q: d.it.q, tn: d.it.tn || null, tip: +d.land.ang.toFixed(3), shift: [+d.land.dx.toFixed(2), +d.land.dz.toFixed(2)], frames: d.rec.length, client: d.mb, host: d.md })), null, 1));
} catch (e) { check('ran', false, e.stack || e.message); }
console.log(ok + '/' + n); await bw.close().catch(() => {}); server.kill(); process.exit(ok === n ? 0 : 1);
