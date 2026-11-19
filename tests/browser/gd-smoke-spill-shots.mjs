// Global Defensive smoke spill (b13 "waterfall") in a real browser, on the imported CS2 maps: a hosted practice room
// (and a LAN guest joined to it), smokes dropped on ledges / rooftops / stairs tops / a doorway (the canister spots the
// public CS2 lineups land on — tests/gd-smoke-lineups.mjs, computed by gd-plans scratch spots.mjs), each filmed from the
// floor below as it pops, spills over the edge and pools (a frame sheet per spot), an HE into the pool (the hole and its
// refill), and checks: the cloud reaches under the ledge (cells below the canister), the pool is dense and blocks sight by
// the rules, the guest's cells are byte-for-byte the host's, no page errors. perf=1: no guest, 2 smokes in view, frame
// times (rAF p50 / p95, frames over 20 ms) with and without the smokes at the page's preset.
//   GD_ASSETS_DIR=… GD_MAPS_DIR=… node tests/browser/gd-smoke-spill-shots.mjs <repo> <out> <map> [Low|Medium|High] [perf 0|1]
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import { mkdtempSync, mkdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root = '.', out = path.join(os.tmpdir(), 'gd-smoke-spill'), map = 'nuke', preset = 'Medium', perfArg = '0'] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const PERF = perfArg === '1', MAPS = process.env.GD_MAPS_DIR || path.join(root, 'user-maps'), ASSETS = process.env.GD_ASSETS_DIR || path.join(root, 'user-assets');
if (!existsSync(path.join(MAPS, map + '.bsp'))) { console.log('SKIP: no ' + map + '.bsp in ' + MAPS + ' (this test needs the imported CS2 maps)'); process.exit(0); }
// Canister rest spots (world units, the game's frame) — where the public lineups' smokes land; [label, x, y, z]. (Inferno's
// A balcony is left out: a canister dropped onto it from above lands on the floor under it, so the spot can't be staged here.)
const SPOTS = { nuke: [['heaven from tetris (heaven → A site)', 122.36, 100.1, -914.52]], mirage: [['A stairs from T roof', -11.06, 50.84, -731.52]],
  inferno: [['balcony / mini pit from A long (b15 wall gaps)', 252.64, 50.8, -552.72]],
  overpass: [['B heaven from water', -12.84, 41.92, -1100.22]], dust2: [['B doors inside (doorway)', -170.87, 35.94, -1045.34], ['mid xbox from long', -10.47, 24.54, -895.05]] }[map] || [];
const server = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'GDSPIL', HOST_KEY: 'k', GD_MAPS_DIR: MAPS, GD_ASSETS_DIR: ASSETS, CAMPAIGN_SAVE: path.join(mkdtempSync(path.join(os.tmpdir(), 'gdspill-')), 's.json') }, stdio: ['ignore', 'pipe', 'pipe'] });
process.on('exit', () => { try { server.kill(); } catch {} });
let slog = '', serr = ''; server.stdout.on('data', d => { slog += d; }); server.stderr.on('data', d => { serr += d; });
const base = await new Promise((r, j) => { const t = setTimeout(() => j(Error('no server: ' + serr.slice(-300))), 120000); server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) { clearTimeout(t); r('http://127.0.0.1:' + m[1]); } }); });
const browsers = []; let ok = 0, n = 0; const errs = []; const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 300) : '')); };
async function open(who, w, h, dpr) { const bw = await chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--mute-audio', '--use-angle=metal', '--ignore-gpu-blocklist', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows'] }); browsers.push(bw);
  const p = await (await bw.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr })).newPage(); p.on('pageerror', e => errs.push(who + ': ' + e.message)); p.on('dialog', d => d.accept());
  await p.addInitScript(([n, pr]) => { localStorage.setItem('infra-face', 'smile'); localStorage.setItem('infra-name', n); localStorage.setItem('infra-face-name', n); localStorage.setItem('infra-player-preferences', JSON.stringify({ graphics: pr, gdPreset: pr })); }, [who, preset]);
  await p.goto(base + '/', { timeout: 120000 }); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 120000 }); await p.waitForTimeout(800); return p; }
const host = PERF ? await open('Host', 1470, 956, 2) : await open('Host', 1280, 800, 1);
await host.evaluate(() => document.querySelector('[data-start=arena]').click()); await host.waitForTimeout(400); await host.selectOption('#ss-ar-kind', 'practice'); await host.waitForTimeout(300); await host.selectOption('#ss-ar-map', map);
await host.evaluate(() => { const s = document.getElementById('ss-pr-bots'); if (s) { const z = [...s.options].map(o => o.value).find(v => /^(0|none|off)$/i.test(v)); if (z) s.value = z; } const b = document.getElementById('ss-ar-bots'); if (b) b.value = '0'; });
await host.evaluate(() => document.getElementById('ss-ar-host').click());
await host.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), null, { timeout: 300000 }); await host.waitForTimeout(1500);
const close = q => q.evaluate(() => { try { __infra.lab.campaignUI?.close?.(); __infra.lab.arenaUI?.buy?.(false); if (!document.getElementById('ar-team')?.hidden) __infra.lab.arenaUI.teamMenu?.(false); } catch {} });
await host.keyboard.press('Escape'); await close(host);
const info = await host.evaluate(() => ({ map: __infra.lab.world.operations.game.arena?.map, file: !!__infra.lab.arenaScene?.boxes?.nadeMesh, boxes: __infra.lab.arenaScene?.boxes?.length, preset: (p => p.gdPreset || p.graphics || null)(JSON.parse(localStorage.getItem('infra-player-preferences') || '{}')), ratio: __infra.renderer.getPixelRatio() }));
console.log('host', JSON.stringify(info)); check('the imported CS2 map is loaded (map file collision)', info.map === map && info.file, JSON.stringify(info));
let guest = null;
if (!PERF) { const code = await host.evaluate(() => __infra.lab.lan.roomCode); guest = await open('Gus', 960, 600, 1);
  await guest.evaluate(() => document.querySelector('[data-start=join]').click()); await guest.waitForSelector('#ss-code'); await guest.fill('#ss-jname', 'Gus'); await guest.fill('#ss-code', code); await guest.evaluate(() => document.getElementById('ss-join').click());
  await guest.waitForFunction(m => document.getElementById('ar-load')?.hidden !== false && __infra.lab.arenaScene?.map === m && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), map, { timeout: 300000 }).catch(() => {}); await guest.waitForTimeout(1500); await close(guest);
  check('a LAN guest joined the room on the same map', await guest.evaluate(m => __infra.lab.arenaScene?.map === m && !!__infra.lab.arenaScene?.boxes?.nadeMesh, map)); }
const act = a => host.evaluate(a => Promise.resolve(__infra.lab.lan.act({ type: 'arena', action: a })).then(x => JSON.stringify(x), e => 'ERR ' + e), a);
const nades = q => q.evaluate(() => (__infra.lab.world.operations.game.combat?.nades || []).map(n => ({ id: n.id, kind: n.kind, phase: n.phase, x: n.x, y: n.y, z: n.z, firedAt: n.firedAt })));
const hostNow = () => host.evaluate(() => __infra.lab.lan.hostNow?.() ?? __infra.lab.world.operations.game.combat?.clock ?? Date.now());
async function drop(kind, x, y, z) { await act({ type: 'buy-nade', kind }); await host.waitForTimeout(100); const r = await act({ type: 'throw', kind, x, y: y + 5, z, dx: 0, dy: -1, dz: 0, strength: 'short' }); if (!/Threw/.test(r)) console.log('throw:', r); return r; }
async function popped(x, z, since) { for (let i = 0; i < 80; i++) { const s = (await nades(host)).find(q => q.kind === 'smoke' && q.phase === 'smoke' && Math.hypot(q.x - x, q.z - z) < 10 && q.firedAt >= since); if (s) return s; await host.waitForTimeout(100); } return null; }
const gone = async () => { for (let i = 0; i < 300; i++) { if (!(await nades(host)).some(q => q.kind === 'smoke')) return; await host.waitForTimeout(100); } };
const shot = async name => { const f = path.join(out, name + '.jpg'); await host.screenshot({ path: f, type: 'jpeg', quality: 82 }); return f; };
// The cells of a smoke on a page: its bytes' hash, count, how far under the canister, the lowest cell, the pool's density.
const cellsOn = (q, id) => q.evaluate(async id => { const N = await import('./arena-nades.js'), G = __infra.lab.world.operations.game, s = (G.combat?.nades || []).find(n => n.id === id); if (!s) return null; const v = N.smokeVoxels(G, s); if (!v) return { none: true };
  let h = 2166136261, cells = 0, lo = null, reach = 0, far = null; for (let c = 0; c < v.r8.length; c++) { h = Math.imul(h ^ v.r8[c], 16777619); }
  for (let k = 0, c = 0; k < v.nz; k++) for (let j = 0; j < v.ny; j++) for (let i = 0; i < v.nx; i++, c++) if (v.d[c] !== Infinity) { cells++; const y = v.y0 + (j + .5) * N.VOX; if (!lo || y < lo.y) lo = { x: v.x0 + (i + .5) * N.VOX, y, z: v.z0 + (k + .5) * N.VOX }; { const r = Math.hypot(v.x0 + (i + .5) * N.VOX - s.x, v.z0 + (k + .5) * N.VOX - s.z); if (r > reach) { reach = r; far = { x: v.x0 + (i + .5) * N.VOX, y, z: v.z0 + (k + .5) * N.VOX }; } } }
  return { hash: (h >>> 0).toString(16), cells, dFill: +v.dFill.toFixed(2), ny: v.ny, below: +(s.y - lo.y).toFixed(1), reach: +reach.toFixed(1), lo, far }; }, id);
// A camera spot on the floor the spill pools on, 30–60 units from the pool, that sees the pool and the canister.
const viewFor = (C, L) => host.evaluate(async ({ C, L }) => { const A = await import('./arena-maps.js'), F = await import('./facility-layout.js'); const S = __infra.lab.arenaScene, nav = A.ARENA_MAPS[__infra.lab.world.operations.game.arena.map]?.nav, cx = F.ARENA.cx, cz = F.ARENA.cz;
  const floor = (x, z, y) => { const f = nav?.floorAt ? nav.floorAt(x - cx, z - cz, y) : A.floorTop(S.boxes, x, z, y); return Number.isFinite(f) ? f : NaN; }, see = (ax, ay, az, bx, by, bz) => nav?.sight ? nav.sight(ax - cx, ay, az - cz, bx - cx, by, bz - cz) : A.segmentClear(S.boxes, ax, ay, az, bx, by, bz);
  let best = null; for (const d of [45, 38, 55, 32, 62, 26, 70, 20, 80]) for (let k = 0; k < 32; k++) { const a = k / 32 * Math.PI * 2, x = L.x + Math.cos(a) * d, z = L.z + Math.sin(a) * d, f = floor(x, z, L.y + 4); if (!Number.isFinite(f) || Math.abs(f - (L.y - 1.5)) > 4) continue; const ey = f + 9.7;
    const sc = (see(x, ey, z, L.x, L.y + 1, L.z) ? 2 : 0) + (see(x, ey, z, C.x, C.y + 3, C.z) ? 3 : 0) + (see(x, ey, z, C.x, C.y + 12, C.z) ? 1 : 0); if (!best || sc > best.sc) best = { x, y: ey, z, sc, d }; if (sc === 6) return best; }
  return best; }, { C, L });
const look = (q, pos, t) => q.evaluate(({ pos, t }) => __infra.lab.look(pos.x, pos.z, t.x, t.y, t.z, pos.y), { pos, t });
const sheet = async (title, files, cap) => { const imgs = files.map(f => 'data:image/jpeg;base64,' + readFileSync(f).toString('base64')); const pg = await browsers[0].newPage({ viewport: { width: 1600, height: 900 } });
  await pg.setContent(`<body style="margin:0;background:#111;color:#eee;font:14px sans-serif"><div style="padding:6px 10px">${title}</div><div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:4px;padding:4px">${imgs.map((s, i) => `<div><img src="${s}" style="width:100%"><div>${cap[i]}</div></div>`).join('')}</div></body>`);
  await pg.waitForTimeout(300); const f = path.join(out, title.replace(/[^\w]+/g, '-').slice(0, 60) + '-sheet.jpg'); await pg.screenshot({ path: f, type: 'jpeg', quality: 85, fullPage: true }); await pg.close(); console.log('sheet', f); };

if (!PERF) for (const [si, [label, x, y, z]] of SPOTS.entries()) { await gone(); const t0 = await hostNow(); await drop('smoke', x, y, z); const s = await popped(x, z, t0 - 50);
  check(`${label}: the smoke popped on the ledge`, !!s, JSON.stringify(s)); if (!s) continue;
  const hc = await cellsOn(host, s.id); if (/doorway/.test(label)) check(`${label}: walls hold it, so it runs on through the doorway (cells ${hc?.reach} units — ${Math.round((hc?.reach || 0) * 16.5 / 2.54)} HU — out; an open-ground dome reaches ~30)`, hc && hc.reach > 33, JSON.stringify(hc));
  else check(`${label}: it spills under the ledge (cells ${hc?.below} units — ${Math.round((hc?.below || 0) * 16.5 / 2.54)} HU — below the canister)`, hc && hc.below > 6, JSON.stringify(hc));
  if (guest) { let gc = null; for (let i = 0; i < 40 && !gc?.hash; i++) { gc = await cellsOn(guest, s.id); if (!gc?.hash) await guest.waitForTimeout(150); } check(`${label}: the LAN guest fills the same cells, byte for byte`, gc?.hash === hc.hash && gc.cells === hc.cells, JSON.stringify({ host: hc.hash, guest: gc })); }
  const C = { x: s.x, y: s.y, z: s.z }, L = hc.lo, V = /doorway/.test(label) && hc.far ? { x: C.x + (hc.far.x - C.x) * 1.25, y: C.y + 9.7, z: C.z + (hc.far.z - C.z) * 1.25, sc: 'along the flow' } : await viewFor(C, L),   // (a doorway: filmed from past where the flow ran out, looking back at the door)
    tgt = { x: (C.x + L.x) / 2, y: (C.y + L.y) / 2 + 2, z: (C.z + L.z) / 2 }; console.log('view', JSON.stringify(V));
  await look(host, V || { x: L.x + 40, y: L.y + 9, z: L.z }, tgt); const files = [], cap = [];
  for (const ms of [250, 700, 1200, 1900, 3500]) { const now = await hostNow(), wait = s.firedAt + ms - now; if (wait > 0) await host.waitForTimeout(wait); files.push(await shot(`${map}-${si}-t${ms}`)); cap.push(`+${(ms / 1000).toFixed(2)} s`); }
  const dens = await host.evaluate(async ({ L, V }) => { const N = await import('./arena-nades.js'), G = __infra.lab.world.operations.game, now = __infra.lab.lan.hostNow?.() ?? Date.now(); const s = (G.combat?.nades || []).find(n => n.kind === 'smoke' && n.phase === 'smoke'), v = s && N.smokeVoxels(G, s); let P = L, pool = N.smokeDensity(G, L.x, L.y, L.z, now);   // the densest cell of the fall's lower half (the lowest cell itself is the soft rim)
    if (v) for (let k = 0, c = 0; k < v.nz; k++) for (let j = 0; j < v.ny; j++) for (let i = 0; i < v.nx; i++, c++) { const y = v.y0 + (j + .5) * N.VOX; if (v.d[c] === Infinity || y > (L.y + s.y) / 2) continue; const q = { x: v.x0 + (i + .5) * N.VOX, y, z: v.z0 + (k + .5) * N.VOX }, dn = N.smokeDensity(G, q.x, q.y, q.z, now); if (dn > pool) { pool = dn; P = q; } }
    return { pool: +pool.toFixed(2), at: { x: +P.x.toFixed(1), y: +P.y.toFixed(1), z: +P.z.toFixed(1) }, blocks: [0, 1, 2, 3, 4, 5, 6, 7].filter(a => { const c = Math.cos(a * Math.PI / 8) * 15, d = Math.sin(a * Math.PI / 8) * 15; return N.smokeBlocks(G, P.x - c, P.y, P.z - d, P.x + c, P.y, P.z + d, now); }).length }; }, { L, V });   // (lines across the fall through its densest cell, 8 headings)
  check(`${label}: the lower half of the fall is dense (the rules see it as the screen does)`, dens.pool > .5, JSON.stringify(dens));
  console.log(`  (${label}: lines across the fall at its densest low cell hidden on ${dens.blocks} of 8 headings — a thin pour down a deep drop hides less than a pool)`);
  // an HE into the pool: the hole, then the refill
  await drop('he', L.x, L.y + 2, L.z); let h = null; for (let i = 0; i < 60 && !h; i++) { h = await host.evaluate(id => (__infra.lab.world.operations.game.combat?.nades || []).find(n => n.id === id)?.holes?.slice(-1)[0] || null, s.id); if (!h) await host.waitForTimeout(100); }
  check(`${label}: an HE in the pool opens a hole (host state)`, !!h, JSON.stringify(h));
  if (h) { for (const ms of [350, 2600]) { const now = await hostNow(), wait = h.at + ms - now; if (wait > 0) await host.waitForTimeout(wait); files.push(await shot(`${map}-${si}-he${ms}`)); cap.push(ms < 1000 ? `HE +${ms} ms: hole` : `HE +${(ms / 1000).toFixed(1)} s: refilled`); }
    if (guest) check(`${label}: the guest has the same hole`, await guest.evaluate(([id, at]) => (__infra.lab.world.operations.game.combat?.nades || []).find(n => n.id === id)?.holes?.some(q => q.at === at) || false, [s.id, h.at])); }
  if (guest) { const G0 = V || { x: L.x + 40, y: L.y + 9, z: L.z }, gl = Math.hypot(tgt.x - G0.x, tgt.z - G0.z) || 1; await look(guest, { x: G0.x + (tgt.x - G0.x) / gl * 5, y: G0.y, z: G0.z + (tgt.z - G0.z) / gl * 5 }, tgt);   // (5 units ahead of the host's own body, which stands at G0)
    { const gc = await guest.evaluate(() => __infra.camera.position.toArray()), hd = Math.hypot(gc[0] - G0.x, gc[2] - G0.z);   // (prerelease 1.9.0: an earlier sheet put the guest's camera inside the host's own body — white inside-out agent shapes; players can't stand there, so the frame must not either)
      check(`${label}: the guest's camera stands outside the host's body (${hd.toFixed(1)} u from it; the hull's radius is 16 HU = 2.5 u)`, hd > 3.5, JSON.stringify({ guest: gc, host: G0 })); }
    await guest.waitForTimeout(300); const f = path.join(out, `${map}-${si}-guest.jpg`); await guest.screenshot({ path: f, type: 'jpeg', quality: 82 }); files.push(f); cap.push('LAN guest, same view'); }
  await sheet(`${map} ${label}`, files, cap); }

if (PERF) { // two smokes in view (the first spot and a second beside it), the camera where the sheet films them; frame times
  await host.evaluate(() => { const T = globalThis.__F = { on: false, raf: [] }; let last = 0; const tick = t => { if (T.on && last) T.raf.push(t - last); last = t; requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
  const q = (a, k) => { const s = [...a].sort((x, y) => x - y); return +s[Math.min(s.length - 1, Math.floor(s.length * k))].toFixed(2); };
  const measure = async name => { await host.evaluate(() => { __F.raf = []; __F.on = true; }); await host.waitForTimeout(5000); const r = await host.evaluate(() => { __F.on = false; return __F.raf; }); const res = { view: name, frames: r.length, fps: +(1000 / q(r, .5)).toFixed(1), p50: q(r, .5), p95: q(r, .95), over20: r.filter(x => x > 20).length, smoke: await host.evaluate(() => __infra.scene.userData.gdSmoke?.stats?.() || null) }; console.log(JSON.stringify(res)); return res; };
  const [label, x, y, z] = SPOTS[0]; const t0 = await hostNow(); await drop('smoke', x, y, z); const s = await popped(x, z, t0 - 50); const hc = s && await cellsOn(host, s.id); const L = hc.lo, C = { x, y, z }, V = await viewFor(C, L), tgt = { x: (C.x + L.x) / 2, y: (C.y + L.y) / 2 + 2, z: (C.z + L.z) / 2 };
  await gone(); await look(host, V, tgt); await host.waitForTimeout(800); const none = await measure('no smoke');
  const t1 = await hostNow(); console.log('perf throw 1', await drop('smoke', x, y, z)); await host.waitForTimeout(1200); console.log('perf throw 2', await drop('smoke', L.x, L.y, L.z)); await host.waitForTimeout(600); console.log('perf nades +0.6 s', JSON.stringify(await nades(host)));   // (the second on the floor the first pours onto) await popped(x, z, t1 - 50); await host.waitForTimeout(2200); console.log('perf nades', JSON.stringify(await nades(host))); await look(host, V, tgt); await host.waitForTimeout(300);
  const two = await measure('2 smokes (spill) in view'); await shot(`${map}-perf-${preset}`);
  const inside = { x: L.x, y: L.y + 9, z: L.z }; await look(host, inside, { x: C.x, y: C.y, z: C.z }); await host.waitForTimeout(300); const ins = await measure('inside the pool');
  writeFileSync(path.join(out, `perf-${map}-${preset}.json`), JSON.stringify({ map, preset, info, none, two, ins }, null, 1));
  check(`${preset}: 60 fps with 2 smokes in view (p50 ≤ 17.5 ms)`, two.p50 <= 17.5, JSON.stringify(two)); check(`${preset}: 60 fps inside the spill`, ins.p50 <= 17.5, JSON.stringify(ins)); }

check('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
console.log('server map log:', slog.split('\n').filter(l => /tris|file/i.test(l)).slice(0, 2).join(' | ').slice(0, 300));
console.log(ok + '/' + n); for (const bw of browsers) await bw.close().catch(() => {}); server.kill(); process.exit(ok === n ? 0 : 1);
