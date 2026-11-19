// Global Defensive smoke against walls (b15 "waterfall smokes have gaps with walls"): a hosted practice room on an
// imported CS2 map, a smoke dropped on a ledge spot that spills (tests/browser/gd-smoke-spill-shots.mjs's spots and a few
// more), then close-ups from where the gap showed: looking along the wall beside the curtain (the wall the fall runs
// down), into a corner of the pool below, and across the ledge's lip — each view filmed with the cloud grown and again,
// from the same spot, once it has gone (side by side in a sheet), and measured by the smoke pass itself: the share of its
// march's pixels whose transmittance the smoke brings under 0.5 (opaque) and under 0.9 (visibly there). Also prints how far the cloud's drawn density reaches toward
// each wall it touches (the rules' smokeDensity: the gap between the wall's face and the 0.5-density edge).
//   GD_ASSETS_DIR=… GD_MAPS_DIR=… node tests/browser/gd-smoke-wallgap-shots.mjs <repo> <out> <map> [Low|Medium|High] [tag]
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import { mkdtempSync, mkdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root = '.', out = path.join(os.tmpdir(), 'gd-smoke-wallgap'), map = 'nuke', preset = 'Medium', tag = 'shot'] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const MAPS = process.env.GD_MAPS_DIR || path.join(root, 'user-maps'), ASSETS = process.env.GD_ASSETS_DIR || path.join(root, 'user-assets');
if (!existsSync(path.join(MAPS, map + '.bsp'))) { console.log('SKIP: no ' + map + '.bsp in ' + MAPS + ' (this test needs the imported CS2 maps)'); process.exit(0); }
// [label, x, y, z]: canister rest spots (the game's frame) — public lineups' landings (tests/fixtures/cs2-lineups-public.json)
const SPOTS = { nuke: [['heaven from tetris (heaven → A site)', 122.36, 100.1, -914.52]], mirage: [['B short from T spawn', -76.37, 48.53, -965.7]],
  inferno: [['balcony / mini pit from A long', 252.64, 50.8, -552.72]] }[map] || [];
const server = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'GDWGAP', HOST_KEY: 'k', GD_MAPS_DIR: MAPS, GD_ASSETS_DIR: ASSETS, CAMPAIGN_SAVE: path.join(mkdtempSync(path.join(os.tmpdir(), 'gdwgap-')), 's.json') }, stdio: ['ignore', 'pipe', 'pipe'] });
process.on('exit', () => { try { server.kill(); } catch {} });
let serr = ''; server.stderr.on('data', d => { serr += d; });
const base = await new Promise((r, j) => { const t = setTimeout(() => j(Error('no server: ' + serr.slice(-300))), 120000); server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) { clearTimeout(t); r('http://127.0.0.1:' + m[1]); } }); });
const errs = []; let ok = 0, n = 0; const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 300) : '')); };
const bw = await chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--mute-audio', '--use-angle=metal', '--ignore-gpu-blocklist', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows'] });
const host = await (await bw.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 })).newPage(); host.on('pageerror', e => errs.push(e.message)); host.on('dialog', d => d.accept());
await host.addInitScript(pr => { localStorage.setItem('infra-face', 'smile'); localStorage.setItem('infra-name', 'Host'); localStorage.setItem('infra-face-name', 'Host'); localStorage.setItem('infra-player-preferences', JSON.stringify({ graphics: pr, gdPreset: pr })); }, preset);
await host.goto(base + '/', { timeout: 120000 }); await host.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 120000 }); await host.waitForTimeout(800);
await host.evaluate(() => document.querySelector('[data-start=arena]').click()); await host.waitForTimeout(400); await host.selectOption('#ss-ar-kind', 'practice'); await host.waitForTimeout(300); await host.selectOption('#ss-ar-map', map);
await host.evaluate(() => { const b = document.getElementById('ss-ar-bots'); if (b) b.value = '0'; }); await host.evaluate(() => document.getElementById('ss-ar-host').click());
await host.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), null, { timeout: 300000 }); await host.waitForTimeout(1500);
await host.keyboard.press('Escape'); await host.evaluate(() => { try { __infra.lab.campaignUI?.close?.(); __infra.lab.arenaUI?.buy?.(false); if (!document.getElementById('ar-team')?.hidden) __infra.lab.arenaUI.teamMenu?.(false); } catch {} });
check('the imported CS2 map is loaded', await host.evaluate(m => __infra.lab.world.operations.game.arena?.map === m && !!__infra.lab.arenaScene?.boxes?.nadeMesh, map));
const act = a => host.evaluate(a => Promise.resolve(__infra.lab.lan.act({ type: 'arena', action: a })).then(x => JSON.stringify(x), e => 'ERR ' + e), a);
const nades = () => host.evaluate(() => (__infra.lab.world.operations.game.combat?.nades || []).map(n => ({ id: n.id, kind: n.kind, phase: n.phase, x: n.x, y: n.y, z: n.z, firedAt: n.firedAt })));
const hostNow = () => host.evaluate(() => __infra.lab.lan.hostNow?.() ?? Date.now());
const gone = async () => { for (let i = 0; i < 400; i++) { if (!(await nades()).some(q => q.kind === 'smoke')) return; await host.waitForTimeout(100); } };
const look = (pos, t) => host.evaluate(({ pos, t }) => __infra.lab.look(pos.x, pos.z, t.x, t.y, t.z, pos.y), { pos, t });
// Views from the cloud's cells: a wall the curtain runs down (a solid cell with a filled cell beside it in its layer, under
// the canister), filmed along the wall; a corner of the pool (a filled cell on the lowest floor with walls on two sides);
// the ledge's lip (the solid cell at the canister's level with the fall beside it). Each camera in open air, in sight.
const viewsOf = id => host.evaluate(async id => { const N = await import('./arena-nades.js'), A = await import('./arena-maps.js'), G = __infra.lab.world.operations.game, s = G.combat.nades.find(q => q.id === id), v = N.smokeVoxels(G, s), V = N.VOX, { nx, ny, nz } = v, S = __infra.lab.arenaScene;
  const at = (i, j, k) => (k * ny + j) * nx + i, P = (i, j, k) => ({ x: v.x0 + (i + .5) * V, y: v.y0 + (j + .5) * V, z: v.z0 + (k + .5) * V }), filled = c => v.d[c] !== Infinity, jS = Math.floor((s.y + 1 - v.y0) / V);
  const clear = (a, b) => nav?.sight ? nav.sight(a.x - F.ARENA.cx, a.y, a.z - F.ARENA.cz, b.x - F.ARENA.cx, b.y, b.z - F.ARENA.cz) : A.segmentClear(S.boxes, a.x, a.y, a.z, b.x, b.y, b.z), nav = A.ARENA_MAPS[G.arena.map]?.nav, F = await import('./facility-layout.js'), floorAt = (x, z, y) => { const f = nav?.floorAt ? nav.floorAt(x - F.ARENA.cx, z - F.ARENA.cz, y) : A.floorTop(S.boxes, x, z, y); return Number.isFinite(f) ? f : NaN; }, H = [[1, 0], [-1, 0], [0, 1], [0, -1]], views = [];
  let lowJ = ny; for (let c = 0; c < v.d.length; c++) if (filled(c)) lowJ = Math.min(lowJ, ((c / nx) | 0) % ny);
  // along a wall under the ledge: the wall cell with the longest filled run beside it, the camera 30–45 units along the wall
  let best = null; for (let k = 2; k < nz - 2; k++) for (let i = 2; i < nx - 2; i++) for (const [di, dk] of H) { let run = 0; for (let j = lowJ; j < jS - 1; j++) if (v.solid[at(i, j, k)] && filled(at(i - di, j, k)) && !v.solid[at(i - di, j, k)]) run++;
    if (run > (best?.run || 2)) best = { run, i, k, di, dk }; }
  if (best) { const { i, k, di, dk } = best, jm = Math.round((lowJ + jS) / 2) - 1, w = P(i - di, jm, k - dk), t = { x: w.x + di * V * .5, y: w.y, z: w.z + dk * V * .5 };
    for (const d of [40, 32, 48, 26, 56]) for (const sg of [1, -1]) for (const off of [2.6, 4, 6]) { const x = w.x - di * off + dk * d * sg, z = w.z - dk * off - di * d * sg, f = floorAt(x, z, s.y - 4); if (!Number.isFinite(f) || f > s.y - 6) continue;
      const cam = { x, y: f + 9.7, z }; if (!views.some(q => q.name === 'along-wall') && clear(cam, w)) views.push({ name: 'along-wall', cam, t, note: `wall run ${best.run} cells` }); } }
  // a corner of the pool: a filled cell on the lowest floor with solid on two perpendicular sides
  let cor = null; for (let j = lowJ; j <= lowJ + 1 && !cor; j++) for (let k = 2; k < nz - 2 && !cor; k++) for (let i = 2; i < nx - 2 && !cor; i++) { const c = at(i, j, k); if (!filled(c)) continue;
    for (const [a, b] of [[[1, 0], [0, 1]], [[1, 0], [0, -1]], [[-1, 0], [0, 1]], [[-1, 0], [0, -1]]]) if (!cor && v.solid[at(i + a[0], j, k + a[1])] && v.solid[at(i + b[0], j, k + b[1])]) cor = { i, j, k, ex: a[0] + b[0], ez: a[1] + b[1] }; }
  if (cor) { const w = P(cor.i, cor.j + 1, cor.k), t = { x: w.x + cor.ex * V * .5, y: w.y, z: w.z + cor.ez * V * .5 };
    for (const d of [30, 24, 38, 18, 46]) { const x = w.x - cor.ex * d, z = w.z - cor.ez * d, f = floorAt(x, z, s.y - 4); if (!Number.isFinite(f) || f > s.y - 6) continue; const cam = { x, y: f + 9.7, z }; if (!views.some(q => q.name === 'pool-corner') && clear(cam, w)) views.push({ name: 'pool-corner', cam, t }); } }
  // the lip: the solid cell at the canister's level with the fall beside it, seen from below and to the side
  let lip = null; for (let k = 2; k < nz - 2 && !lip; k++) for (let i = 2; i < nx - 2 && !lip; i++) for (const [di, dk] of H) if (!lip && v.solid[at(i, jS - 1, k)] && filled(at(i - di, jS - 2, k - dk)) && filled(at(i - di, jS - 4, k - dk))) lip = { i, k, di, dk };
  if (lip) { const w = P(lip.i - lip.di, jS - 2, lip.k - lip.dk), t = w; for (const d of [36, 28, 44]) for (const sg of [1, -1]) { const x = w.x - lip.di * d * .7 + lip.dk * d * .7 * sg, z = w.z - lip.dk * d * .7 - lip.di * d * .7 * sg, f = floorAt(x, z, s.y - 4); if (!Number.isFinite(f) || f > s.y - 6) continue; const cam = { x, y: f + 9.7, z }; if (!views.some(q => q.name === 'lip') && clear(cam, w)) views.push({ name: 'lip', cam, t }); } }
  // the drawn density's reach toward each wall beside a dense cell: (face − reach) in units, along the axis
  const NB = (S.boxes.bullets || S.boxes).filter(b => !b.off && b.maxX > v.x0 && b.minX < v.x0 + nx * V && b.maxZ > v.z0 && b.minZ < v.z0 + nz * V && b.y1 > v.y0 && b.y0 < v.y0 + ny * V), inside = (x, y, z) => NB.some(b => x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ && y > b.y0 && y < b.y1), now = __infra.lab.lan.hostNow?.() ?? Date.now(), gaps = [];
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const c = at(i, j, k); if (!filled(c)) continue; const p = P(i, j, k); if (N.smokeDensity(G, p.x, p.y, p.z, now) < .5) continue;
    for (const [di, dk] of H) { if (!v.solid[at(i + di, j, k + dk)]) continue; let f = -1; for (let u = 0; u < 2 * V; u += .05) if (inside(p.x + di * u, p.y, p.z + dk * u)) { f = u; break; } if (f < 0) continue;
      let r = 0; for (let u = 0; u <= f; u += .05) { if (N.smokeDensity(G, p.x + di * u, p.y, p.z + dk * u, now) < .5) break; r = u; } gaps.push(+(f - r).toFixed(2)); } }
  gaps.sort((a, b) => a - b); return { views, gaps: { n: gaps.length, over1: gaps.filter(g => g > 1).length, p50: gaps[gaps.length >> 1] ?? null, p90: gaps[Math.floor(gaps.length * .9)] ?? null, max: gaps[gaps.length - 1] ?? null } }; }, id);
const HU = 16.5 / 2.54, report = { map, preset, tag, spots: [] };
for (const [si, [label, x, y, z]] of SPOTS.entries()) { await gone(); const t0 = await hostNow(); await act({ type: 'buy-nade', kind: 'smoke' }); await host.waitForTimeout(100); await act({ type: 'throw', kind: 'smoke', x, y: y + 5, z, dx: 0, dy: -1, dz: 0, strength: 'short' });
  let s = null; for (let i = 0; i < 80 && !s; i++) { s = (await nades()).find(q => q.kind === 'smoke' && q.phase === 'smoke' && Math.hypot(q.x - x, q.z - z) < 10 && q.firedAt >= t0 - 50); if (!s) await host.waitForTimeout(100); }
  check(`${label}: the smoke popped`, !!s, JSON.stringify(s)); if (!s) continue;
  const wait = s.firedAt + 3500 - await hostNow(); if (wait > 0) await host.waitForTimeout(wait);
  const { views, gaps } = await viewsOf(s.id); console.log(`${label}: views ${views.map(q => q.name).join(', ')} · wall gaps (units, face − 0.5-density edge, dense cells beside a wall): n ${gaps.n}, over 1 u ${gaps.over1}, p50 ${(gaps.p50 * HU).toFixed(1)} HU, p90 ${(gaps.p90 * HU).toFixed(1)} HU, max ${(gaps.max * HU).toFixed(1)} HU`);
  const files = [], marchT = [];
  for (const q of views) { await look(q.cam, q.t); await host.waitForTimeout(450); const f = path.join(out, `${map}-${si}-${q.name}-${tag}-smoke.png`); await host.screenshot({ path: f }); files.push(f);
    marchT.push(await host.evaluate(() => { const M = __infra.scene.userData.gdSmoke?.marchTarget; if (!M) return null; const w = M.width, h = M.height, b = new Uint16Array(w * h * 4); __infra.renderer.readRenderTargetPixels(M, 0, 0, w, h, b, undefined, 0);
      const half = u => { const e = (u >> 10) & 31, m = u & 1023, s = u >> 15 ? -1 : 1; return e === 0 ? s * m * 2 ** -24 : e === 31 ? NaN : s * (1 + m / 1024) * 2 ** (e - 15); }; let op = 0, vis = 0; for (let p = 0; p < w * h; p++) { const T = half(b[p * 4 + 3]); if (T < .5) op++; if (T < .9) vis++; } return { opaque: +(op / (w * h) * 100).toFixed(2), visible: +(vis / (w * h) * 100).toFixed(2), w, h }; })); }
  await gone(); const plain = [];
  for (const q of views) { await look(q.cam, q.t); await host.waitForTimeout(450); const f = path.join(out, `${map}-${si}-${q.name}-${tag}-clear.png`); await host.screenshot({ path: f }); plain.push(f); }
  const pg = await bw.newPage({ viewport: { width: 1300, height: 820 } }), rows = [];
  for (let i = 0; i < views.length; i++) { const a = 'data:image/png;base64,' + readFileSync(files[i]).toString('base64'), b = 'data:image/png;base64,' + readFileSync(plain[i]).toString('base64');
    const cov = await pg.evaluate(async ([a, b]) => { const load = s => new Promise(r => { const im = new Image(); im.onload = () => r(im); im.src = s; }), A = await load(a), B = await load(b), c = document.createElement('canvas'); c.width = A.width; c.height = A.height; const g = c.getContext('2d');
      g.drawImage(A, 0, 0); const da = g.getImageData(0, 0, c.width, c.height).data; g.drawImage(B, 0, 0); const db = g.getImageData(0, 0, c.width, c.height).data; let k = 0; for (let p = 0; p < da.length; p += 4) if ((Math.abs(da[p] - db[p]) + Math.abs(da[p + 1] - db[p + 1]) + Math.abs(da[p + 2] - db[p + 2])) / 3 > 10) k++; return k / (da.length / 4); }, [a, b]);
    rows.push({ view: views[i].name, covered: +(cov * 100).toFixed(2), march: marchT[i], smoke: files[i], clear: plain[i], cam: views[i].cam, t: views[i].t }); console.log(`  ${views[i].name}: the smoke pass's transmittance under 0.5 on ${marchT[i]?.opaque} % of the frame, under 0.9 on ${marchT[i]?.visible} % · frame changed by the smoke ${(cov * 100).toFixed(2)} % · ${files[i]}`); }
  await pg.setContent(`<body style="margin:0;background:#111;color:#eee;font:14px sans-serif"><div style="padding:6px 10px">${map} · ${label} · ${tag}</div>${rows.map(r => `<div style="display:grid;grid-template-columns:1fr 1fr;gap:4px;padding:4px"><div><img src="data:image/png;base64,${readFileSync(r.smoke).toString('base64')}" style="width:100%"><div>${r.view}: smoke (T&lt;0.5 on ${r.march?.opaque} %, T&lt;0.9 on ${r.march?.visible} %)</div></div><div><img src="data:image/png;base64,${readFileSync(r.clear).toString('base64')}" style="width:100%"><div>${r.view}: gone</div></div></div>`).join('')}</body>`);
  await pg.waitForTimeout(300); const sh = path.join(out, `${map}-${si}-${tag}-wallgap-sheet.jpg`); await pg.screenshot({ path: sh, type: 'jpeg', quality: 85, fullPage: true }); await pg.close(); console.log('sheet', sh);
  check(`${label}: close-up views found`, views.length >= 2, views.map(q => q.name).join(','));
  report.spots.push({ label, gaps, rows: rows.map(({ smoke, clear, ...r }) => ({ ...r, smoke })) }); }
writeFileSync(path.join(out, `wallgap-${map}-${tag}.json`), JSON.stringify(report, null, 1));
check('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
console.log(ok + '/' + n); await bw.close().catch(() => {}); server.kill(); process.exit(ok === n ? 0 : 1);
