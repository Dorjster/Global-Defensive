// b13 knifedecal in a real browser (muted), on a CS2 map file with the imported assets: the knife's slash mark as CS2's
// projected decal — CS2's knife_scuff colour + normal map, multiplied over the map's own lit surface, fitted onto CS2's
// triangles (cut at edges, none on grates). For each surface family found (concrete, wood, metal, plaster, …) the host
// slashes it; the mark is shot close up as drawn now (AFTER) and with the 1.8.0 look (BEFORE: a flat alpha card × the
// baked light — the old shader, swapped in on the same mark). Also: a slash at a wall's edge (cut there), a grate (no
// mark), the fit's cost and a burst's frame times. The round's freeze time is 0.
//   GD_MAPS_DIR=<maps> GD_ASSETS_DIR=<assets> [MAP=dust2] [PRESET=Low] node tests/browser/gd-knife-decal-shots.mjs <repo-root> <out-dir>
import { chromium } from 'playwright-core'; import { spawn, spawnSync } from 'node:child_process'; import { mkdtempSync, mkdirSync, existsSync, writeFileSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root = '.', out = path.join(os.tmpdir(), 'gd-knife-decal')] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const MAPS = process.env.GD_MAPS_DIR || path.join(root, 'user-maps'), ASSETS = process.env.GD_ASSETS_DIR || path.join(root, 'user-assets'), MAP = process.env.MAP || 'dust2';
if (!existsSync(path.join(MAPS, MAP + '.bsp')) && !existsSync(path.join(MAPS, MAP + '.glb'))) { console.log('SKIP: no ' + MAP + ' map file in ' + MAPS); process.exit(0); }
const server = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'GDKNDC', HOST_KEY: 'k', GD_MAPS_DIR: MAPS, GD_ASSETS_DIR: ASSETS, CAMPAIGN_SAVE: path.join(mkdtempSync(path.join(os.tmpdir(), 'gdkd-')), 's.json') }, stdio: ['ignore', 'pipe', 'pipe'] });
process.on('exit', () => { try { server.kill(); } catch {} });
let serr = ''; server.stderr.on('data', d => { serr += d; });
const base = await new Promise((r, j) => { const t = setTimeout(() => j(Error('no server: ' + serr.slice(-300))), 120000); server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) { clearTimeout(t); r('http://127.0.0.1:' + m[1]); } }); });
let ok = 0, n = 0; const errs = []; const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 500) : '')); };
const bw = await chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--mute-audio', '--use-angle=metal', '--autoplay-policy=no-user-gesture-required'] });
const p = await (await bw.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 })).newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
await p.addInitScript(pr => { localStorage.setItem('infra-face', 'smile'); localStorage.setItem('infra-name', 'Host'); localStorage.setItem('infra-face-name', 'Host'); if (pr) localStorage.setItem('infra-player-preferences', JSON.stringify({ graphics: pr === 'Very Low' ? 'Low' : pr, gdPreset: pr })); }, process.env.PRESET || '');
await p.goto(base + '/', { timeout: 120000 }); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 120000 }); await p.waitForTimeout(800);
await p.evaluate(() => document.querySelector('[data-start=arena]').click()); await p.waitForTimeout(400); await p.selectOption('#ss-ar-kind', 'defuse');
await p.selectOption('#ss-ar-map', MAP); await p.selectOption('#ss-ar-bots', '0'); await p.evaluate(() => document.getElementById('ss-ar-host').click());
await p.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.world.operations.game.combat?.d?.teams?.host, null, { timeout: 300000 });
const act = a => p.evaluate(a => __infra.lab.lan.send({ type: 'arena', action: a }), a);
await act({ type: 'team', team: 't' }); await p.waitForTimeout(600); await act({ type: 'settings', freeze: 0 }); await act({ type: 'start-match' });
// (one player, no bots: the match cannot start — 'Need at least 2 players' — so the marks are made in the warm-up, alive and armed as in a round)
await p.waitForFunction(() => ['live', 'warmup'].includes(__infra.lab.world.operations.game.combat.d.round.phase), null, { timeout: 30000 }).catch(async e => { console.log('round state: ' + JSON.stringify(await p.evaluate(() => { const G = __infra.lab.world.operations.game; return { lobby: G.arena.lobby, phase: G.combat?.d?.round?.phase, teams: G.combat?.d?.teams }; }))); throw e; });
await p.evaluate(() => { if (!document.getElementById('ar-team').hidden) __infra.lab.arenaUI.teamMenu(false); });
const mi = await p.evaluate(async map => { const { ARENA_MAPS } = await import('/arena-maps.js'); let tris = 0; __infra.lab.arenaScene?.group?.traverse?.(o => { if (o.isMesh && o.geometry?.index) tris += o.geometry.index.count / 3; }); return { fromFile: !!ARENA_MAPS[map].fromFile, tris: Math.round(tris), mesh: !!__infra.lab.arenaScene?.boxes?.nadeMesh?.first, preset: __infra.scene?.userData?.gdPreset?.name ?? null }; }, MAP);
check('the CS2 ' + MAP + ' map file (millions of triangles) and its CS2 triangles for the fit', mi.fromFile && mi.tris > 5e5 && mi.mesh, JSON.stringify(mi));
const tex = await p.waitForFunction(() => __gdKnifeFx?.stats?.cs2 && __gdKnifeFx.stats.cs2n, null, { timeout: 10000 }).then(() => true).catch(() => false);
check('CS2\'s knife_scuff colour AND normal maps loaded (models.knifefx.normals)', tex, JSON.stringify(await p.evaluate(() => ({ cs2: __gdKnifeFx.stats.cs2, cs2n: __gdKnifeFx.stats.cs2n, flat: __gdKnifeFx.mesh.material.uniforms.uFlat.value.toArray().map(v => +v.toFixed(4)) }))));

// spots: as gd-knife-fx-lan-e2e.mjs — standing places, 16 directions level, a slash's reach; one per surface family, plus
// an edge (a wall hit whose fit gets cut) and a grate (a see-through metal surface)
const spots = await p.evaluate(async () => { const { ARENA } = await import('/facility-layout.js'), { ARENA_MAPS, bulletPath, BulletPath, floorTop } = await import('/arena-maps.js'), { impactOf } = await import('/gd-impacts.js'), { KNIFE } = await import('/weapons-data.js'), KF = await import('/gd-knife-fx.js');
  const G = __infra.lab.world.operations.game, M = ARENA_MAPS[G.arena.map], B = __infra.lab.arenaScene.boxes, NM = B.nadeMesh, P = new BulletPath(), R = KNIFE.light.range * .8, found = {}; let lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
  const probe = (ax, ay, az, bx, by, bz, so, o) => NM.first(ax, ay, az, bx, by, bz, so, o), crop = [0, 0, 0, 0];
  for (const b of B) { if (!Number.isFinite(b.minX + b.maxX + b.minZ + b.maxZ)) continue; lo[0] = Math.min(lo[0], b.minX); lo[1] = Math.min(lo[1], b.minZ); hi[0] = Math.max(hi[0], b.maxX); hi[1] = Math.max(hi[1], b.maxZ); }
  let s = 11; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, want = ['concrete', 'metal', 'wood', 'plaster', 'tile', 'edge', 'grate'];
  for (let k = 0; k < 9000 && want.some(w => !found[w]); k++) { const x = lo[0] + (hi[0] - lo[0]) * rnd(), z = lo[1] + (hi[1] - lo[1]) * rnd(), nf = M.nav?.floorAt?.(x - ARENA.cx, z - ARENA.cz); if (!Number.isFinite(nf)) continue;
    const fl = floorTop(B, x, z, nf + 3); if (!Number.isFinite(fl) || Math.abs(fl - nf) > 2) continue; const ey = fl + 9.7;
    for (let a = 0; a < 16; a++) { const yaw = a / 16 * Math.PI * 2, dx = -Math.sin(yaw), dy = 0, dz = -Math.cos(yaw); const r = bulletPath(B, x, ey, z, dx, dy, dz, R, 0, P);
      if (!(r.stop > 3 && r.stop < R) || !r.stopNormal) continue; const b = r.stopBox, mat = b?.surf || b?.mat || null; if (b?.mover != null) continue; let kind = impactOf(mat);
      const back = bulletPath(B, x, ey, z, -dx, 0, -dz, 2, 0, new BulletPath()); if (back.stop < 1.5) continue;
      const H = { x: x + dx * r.stop, y: ey, z: z + dz * r.stop }, sn = r.stopNormal, Q = KF.cutQuad(H.x, H.y, H.z, sn[0], sn[1], sn[2], dx, dy, dz), fit = KF.fitCut(Q, probe, crop);
      if (fit < 0 && /grate|fence|chain|vent/i.test(String(mat))) kind = 'grate'; else if (fit === 1 && (crop[0] > -.7 || crop[1] < .7) && Math.abs(sn[1]) < .3) kind = found.edge || !(crop[1] - crop[0] >= 1.3 && crop[3] - crop[2] >= .8) ? kind : 'edge'; else if (fit !== 1) continue;
      if (found[kind] || !want.includes(kind)) continue;
      found[kind] = { kind, mat, x, y: ey, z, tx: H.x, ty: H.y, tz: H.z, dx, dz, t: r.stop, fit, crop: crop.slice() }; } }
  return found; });
check('surfaces found on ' + MAP + ': ' + Object.keys(spots).join(', '), ['concrete', 'metal', 'wood'].filter(k => spots[k]).length >= 2, JSON.stringify(Object.values(spots).map(s => [s.kind, s.mat, s.fit, s.crop.map(v => +v.toFixed(2))])));
const wt0 = Date.now(), warmed = await p.waitForFunction(() => __gdKnifeFx.stats.warm === true, null, { timeout: 60000 }).then(() => true).catch(() => false);
check('the drawn triangles\' block bounds made ahead of the first slash (≤ 1 ms a frame), in ' + ((Date.now() - wt0) / 1000).toFixed(1) + ' s after the map loaded', warmed);
await p.evaluate(() => { __infra.lab.pistol.equip('knife'); }); await p.waitForTimeout(1300);

// the 1.8.0 look on the same mark (BEFORE): its flat alpha shader, the baked light at the hit as its shade
await p.evaluate(async () => { const THREE = await import('/three.module.js'), { shadeOf } = await import('/gd-impacts.js'), { ARENA } = await import('/facility-layout.js'), { ARENA_MAPS } = await import('/arena-maps.js'); const fx = __gdKnifeFx, now = fx.mesh.material;
  const old = new THREE.ShaderMaterial({ uniforms: { uMap: now.uniforms.uMap, uL: { value: 1 } }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, toneMapped: false,
    vertexShader: `attribute vec4 aC; attribute vec4 aU; attribute vec4 aW; varying vec2 vUv; void main() { vec3 p = aC.xyz + aU.xyz * (position.x * 2.0) + aW.xyz * (position.y * 2.0); vUv = vec2((aU.w + uv.x) * 0.5, uv.y); gl_Position = aW.w > 0.0 ? projectionMatrix * viewMatrix * vec4(p, 1.0) : vec4(0.0, 0.0, 2.0, 1.0); }`,
    fragmentShader: `uniform sampler2D uMap; uniform float uL; varying vec2 vUv; void main() { vec4 t = texture2D(uMap, vUv); if (t.a < 0.02) discard; gl_FragColor = vec4(t.rgb * uL, t.a);\n#include <colorspace_fragment>\n}` });
  globalThis.__kdLook = (before, at) => { if (before && at) { const l = ARENA_MAPS[__infra.lab.world.operations.game.arena.map]?.lightAt?.(at.x - ARENA.cx, at.z - ARENA.cz, at.y); old.uniforms.uL.value = Number.isFinite(l) ? shadeOf(l) : 1; } fx.mesh.material = before ? old : now; }; });
const project = () => p.evaluate(() => { const L = __gdKnifeFx.stats.lastCut; if (!L?.c) return null; const v = new (__infra.camera.position.constructor)(L.c[0], L.c[1], L.c[2]).project(__infra.camera); return { x: (v.x * .5 + .5) * innerWidth, y: (.5 - v.y * .5) * innerHeight }; });
const rows = {}, shots = [];
for (const sp of Object.values(spots)) {
  await p.evaluate(() => __gdKnifeFx.clear()); await p.evaluate(s => __infra.lab.look(s.x, s.z, s.tx, s.ty, s.tz, s.y), sp); await p.waitForTimeout(600);
  if (await p.evaluate(() => __infra.lab.pistol.current?.kind !== 'knife')) { await p.evaluate(() => __infra.lab.pistol.equip('knife')); await p.waitForTimeout(1300); }
  const s0 = await p.evaluate(() => __gdKnifeFx.stats);
  await p.mouse.move(640, 400); await p.mouse.down(); await p.mouse.up(); await p.waitForTimeout(450);
  const st = await p.evaluate(() => __gdKnifeFx.stats); const lc = st.lastCut;
  // close up: from where the slash was made (a slash's reach: 20–40 HU), a 480 × 300 crop of the 2× screen round the mark;
  // the view model hidden for the shot. Is the mark in front of the drawn surface? (the map's visual triangles raycast)
  await p.evaluate(() => __infra.lab.pistol?.hideView?.(true)); await p.waitForTimeout(300);
  const vis = await p.evaluate(async () => { const L = __gdKnifeFx.stats.lastCut; if (!L?.c) return null; const THREE = await import('/three.module.js'), cam = __infra.camera, c = new THREE.Vector3(L.c[0], L.c[1], L.c[2]), e = cam.getWorldPosition(new THREE.Vector3()), n = new THREE.Vector3(...L.u).cross(new THREE.Vector3(...L.w)).normalize(); if (n.dot(e.clone().sub(c)) < 0) n.negate(); const D = .3, o = c.clone().addScaledVector(n, D), d = n.clone().negate();   // (along the mark's own normal from just in front of it: a pole between the camera and the wall does not count)
    const rc = new THREE.Raycaster(o, d.normalize(), 0, D + 2); rc.camera = cam; const hits = [], t0 = performance.now(); let nm = 0; __infra.lab.arenaScene.group.traverse(m => { nm++; if (!m.isMesh || m.isInstancedMesh || m.isSkinnedMesh || !m.visible || m.name === 'gd-knife-cuts' || m.userData?.gd) return; try { rc.intersectObject(m, false, hits); } catch {} }); hits.sort((a, b) => a.distance - b.distance); return { mark: +D.toFixed(3), surface: hits[0] ? +hits[0].distance.toFixed(3) : null, rayMs: +(performance.now() - t0).toFixed(2), meshes: nm, obj: hits[0]?.object?.name || null }; }); console.log('  vis ' + JSON.stringify(vis));
  const at = await project(); const clip = at ? { x: Math.max(0, Math.min(1280 - 480, at.x - 240)), y: Math.max(0, Math.min(800 - 300, at.y - 150)), width: 480, height: 300 } : { x: 400, y: 250, width: 480, height: 300 };
  const fa = `${sp.kind}-after.png`, fb = `${sp.kind}-before.png`;
  await p.screenshot({ path: path.join(out, fa), clip }); if (st.marks > s0.marks || st.cuts > s0.cuts) { await p.evaluate(s => __kdLook(true, { x: s.tx, y: s.ty, z: s.tz }), sp); await p.waitForTimeout(120); await p.screenshot({ path: path.join(out, fb), clip }); await p.evaluate(() => __kdLook(false)); } else await p.screenshot({ path: path.join(out, fb), clip });
  shots.push(fb, fa); rows[sp.kind] = { sp, vis, fit: lc?.fit, crop: lc?.crop, light: lc?.light, fitMs: st.fitMs, onDrawn: lc?.vis ?? null, marks: st.marks, skipped: st.skipped - s0.skipped };
  await p.evaluate(() => __infra.lab.pistol?.hideView?.(false));
  if (sp.kind !== 'grate' && lc?.fit === 1) check(`[${sp.kind}] the mark lies on the drawn surface, not behind it nor floating (0.3 m in front of the mark along its normal → mark ${vis?.mark}, → map triangles ${vis?.surface})`, vis && vis.surface !== null && vis.mark <= vis.surface + .03 && vis.surface - vis.mark < .05);
  if (sp.kind === 'grate') check(`[grate · ${sp.mat}] no mark on a see-through grate (the sound and particles still play)`, st.skipped === s0.skipped + 1 && st.cuts === s0.cuts, JSON.stringify(rows[sp.kind]));
  else if (sp.kind === 'edge') check(`[edge · ${sp.mat}] the mark is cut at the wall's end, not hanging past it`, st.cuts === s0.cuts + 1 && lc?.crop && (lc.crop[0] > -1 || lc.crop[1] < 1), JSON.stringify(rows[sp.kind]));
  else check(`[${sp.kind} · ${sp.mat}] the mark fitted on the surface and lit (fit ${lc?.fit}, light share ${lc?.light?.[3]})`, st.cuts === s0.cuts + 1 && lc?.fit === 1, JSON.stringify(rows[sp.kind]));
  check(`[${sp.kind}] the fit's cost: ${(+st.fitMs).toFixed(2)} ms (< 3 ms, once a hit)`, st.fitMs < 3);
}
// AFTER pixels differ from BEFORE (the relief and the multiply): the mean absolute difference over the crop
for (const k of Object.keys(rows)) if (k !== 'grate') { const r = spawnSync('ffmpeg', ['-loglevel', 'info', '-i', path.join(out, k + '-before.png'), '-i', path.join(out, k + '-after.png'), '-filter_complex', 'blend=all_mode=difference,signalstats,metadata=print:key=lavfi.signalstats.YAVG', '-f', 'null', '-'], { encoding: 'utf8' }); const m = /YAVG=([\d.]+)/.exec(r.stderr || r.stdout || ''); rows[k].diff = m ? +m[1] : null; }
// frame cost: idle vs a burst of hits on the first wall
const sp0 = spots.concrete || Object.values(spots)[0]; await p.evaluate(s => __infra.lab.look(s.x, s.z, s.tx, s.ty, s.tz, s.y), sp0); await p.waitForTimeout(800);
const frames = ms => p.evaluate(ms => new Promise(r => { const d = []; let l = performance.now(); const t0 = l; const f = t => { d.push(t - l); l = t; if (t - t0 < ms) requestAnimationFrame(f); else { d.sort((a, b) => a - b); r({ n: d.length, p50: +d[d.length >> 1].toFixed(2), p95: +d[Math.floor(d.length * .95)].toFixed(2) }); } }; requestAnimationFrame(f); }), ms);
const idle = await frames(2000); const burst = frames(2400); for (let k = 0; k < 5; k++) { await p.mouse.down(); await p.mouse.up(); await p.waitForTimeout(440); } const hit = await burst;
check('a burst of knife hits adds no frame spikes (p95 within 2 ms of idle)', hit.p95 <= idle.p95 + 2, JSON.stringify({ preset: mi.preset, idle, hit }));
// sheet: BEFORE | AFTER per row
const list = shots.map(f => path.join(out, f)); const W = 480, H = 300, cols = 2, rowsN = Math.ceil(list.length / cols);
const ff = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', ...list.flatMap(f => ['-i', f]), '-filter_complex', list.map((_, i) => `[${i}:v]scale=${W}:${H}[v${i}]`).join(';') + ';' + list.map((_, i) => `[v${i}]`).join('') + `xstack=inputs=${list.length}:layout=` + list.map((_, i) => `${(i % cols) * W}_${Math.floor(i / cols) * H}`).join('|'), path.join(out, 'knife-decal-sheet.png')]);
check('before / after sheet written (left 1.8.0, right now)', ff.status === 0, String(ff.stderr || '').slice(0, 300));
writeFileSync(path.join(out, 'knife-decal.json'), JSON.stringify({ MAP, mi, rows, idle, hit }, null, 1)); console.log('rows: ' + JSON.stringify(Object.fromEntries(Object.entries(rows).map(([k, r]) => [k, { mat: r.sp.mat, fit: r.fit, crop: r.crop?.map(v => +v.toFixed(2)), light: r.light?.map(v => +v.toFixed(2)), ms: +(+r.fitMs).toFixed(2), diff: r.diff }]))));
check('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
console.log(ok + '/' + n); await bw.close().catch(() => {}); server.kill(); process.exit(ok === n ? 0 : 1);
