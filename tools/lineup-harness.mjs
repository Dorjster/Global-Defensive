// Throws every public CS2 lineup (tests/fixtures/cs2-lineups-public.json: cs2util.com's getpos lines with CS2's RECORDED
// landing / pop point — players' data, not CS2 files) on this computer's converted CS2 maps with the game's own flight
// (gd-lineups.js lineupThrow → arena-nades.js throwPacket → simThrow) and prints how far each lands from CS2's point,
// in Hammer units: per kind and movement, per map, and the hits (a smoke's rest within 32 HU, a flash's pop — step 103,
// 1.6 s — within 16 HU). Read-only: it never writes the maps. The yardstick for every grenade-physics change (v53 LINEUPS
// phase A; the floors in tests/gd-lineups.mjs are what it measured) — run it before and after, compare with --vs.
//   node tools/lineup-harness.mjs [--dist dist] [--maps <folder>] [--out now.json] [--vs before.json] [--misses] [--hull ball|box] [map ids…]
// --hull: which grenade hull flies on CS2's triangles (arena-nades.js NADE_HULL; the game ships 'ball' — 'box' is Source's ±2 box, held back).
// Maps: --maps, else (as the tests: tests/lib/maps-dir.mjs) the repo's user-maps/ → $GD_MAPS → the desktop app's maps/.
import { readFileSync, existsSync, writeFileSync } from 'node:fs'; import path from 'node:path'; import { pathToFileURL, fileURLToPath } from 'node:url';
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), argv = process.argv.slice(2), flags = new Set();
const opt = k => { const i = argv.indexOf(k); if (i < 0) return null; const v = argv[i + 1]; argv.splice(i, 2); return v; };
const DIST = path.resolve(opt('--dist') || path.join(repo, 'dist')), OUT = opt('--out'), VS = opt('--vs'), MAPS_OPT = opt('--maps'), HULL = opt('--hull');
for (const f of ['--misses']) { const i = argv.indexOf(f); if (i >= 0) { flags.add(f); argv.splice(i, 1); } }
const MAPS = MAPS_OPT ? path.resolve(MAPS_OPT) : (await import(pathToFileURL(path.join(repo, 'tests', 'lib', 'maps-dir.mjs')).href)).mapsDir();
if (!MAPS) { console.log('No converted CS2 maps found (repo user-maps/, $GD_MAPS, the desktop app\'s maps/): nothing to measure. --maps <folder> points it at them.'); process.exit(2); }
const imp = f => import(pathToFileURL(path.join(DIST, f)).href);
const AM = await imp('arena-maps.js'), { ARENA } = await imp('facility-layout.js'), { parseCs2Map } = await imp('cs2-map.js'), N = await imp('arena-nades.js'), LB = await imp('gd-lineups.js');
if (HULL) { if (!N.setNadeHull) { console.log('--hull: this dist has no setNadeHull'); process.exit(2); } N.setNadeHull(HULL); console.log('hull: ' + N.NADE_HULL); }
const FX = JSON.parse(readFileSync(path.join(repo, 'tests', 'fixtures', 'cs2-lineups-public.json'), 'utf8'));
const ALL = ['mirage', 'dust2', 'inferno', 'nuke', 'anubis', 'ancient', 'overpass'], only = argv.length ? argv : ALL;
const cx = ARENA.cx, cz = ARENA.cz, rows = [], t0 = performance.now(); let steps = 0;
// one lineup's flight → its row
function measure(F, map, fr, bx, bd) { const [, kind, move, button, pos, land, air, name, id] = F, L = { kind, button, move, pos: LB.formatPos(LB.parsePos(pos)) }, flash = kind === 'flash', ds = [];
  let firstHit = null, pv = null;
  const g = N.simThrow(flash ? 'smoke' : kind, N.throwPacket(LB.lineupThrow(L, fr)), bx, bd, flash ? 1800 : 20000, s => { const q = fr.toHammer(s.x, s.y, s.z); ds[s.n] = Math.hypot(q[0] - land[0], q[1] - land[1], q[2] - land[2]);
    if (pv && firstHit === null && Math.hypot(s.vx - pv[0], s.vz - pv[1]) > 1e-6) firstHit = s.n; pv = [s.vx, s.vz]; });
  steps += g.n; const end = fr.toHammer(g.x, g.y, g.z);
  // (a flash: where it is at its pop, step 103 — or where it lies, when it came to rest before then: tests/gd-lineups.mjs's measure)
  const miss = flash ? ds[103] ?? (g.off ? ds[g.n] : Infinity) : Math.hypot(end[0] - land[0], end[1] - land[1], end[2] - land[2]), near = Math.min(...ds.filter(Number.isFinite));
  return { map, kind, move, button, id, name, miss: +miss.toFixed(1), dz: +(end[2] - land[2]).toFixed(1), near: +near.toFixed(1), t: +(g.n / 64 + N.THROW_DELAY).toFixed(3), air, firstHitT: firstHit === null ? null : +(firstHit / 64).toFixed(3), void: !!g.void, end: end.map(v => +v.toFixed(1)), land }; }
for (const map of only) { const F = path.join(MAPS, map + '.bsp'); if (!existsSync(F)) { console.log('  (' + map + ': not converted in ' + MAPS + ')'); continue; }
  const b = readFileSync(F); if (b.subarray(0, 4).toString() !== 'CS2M' || !parseCs2Map(b).nadeMesh) { console.log('  (' + map + ': no grenade mesh — convert it again)'); continue; }
  AM.useMapFile(map, b); const M = AM.ARENA_MAPS[map], bx = AM.mapBoxes(M, cx, cz), [W, D] = M.size, bd = { minX: cx - W / 2, maxX: cx + W / 2, minZ: cz - D / 2, maxZ: cz + D / 2 }, fr = LB.mapFrame(M, cx, cz);
  for (const r of FX.rows) if (r[0] === map) rows.push(measure(r, map, fr, bx, bd)); }
const ms = performance.now() - t0, hit = r => !r.void && r.miss <= (r.kind === 'flash' ? 16 : 32), cat = r => r.kind + ' ' + (r.move === 'jump' ? 'jump' : 'stand'), med = v => { v = v.slice().sort((a, b) => a - b); return v.length ? v[v.length >> 1] : NaN; };
if (OUT) writeFileSync(OUT, JSON.stringify(rows));
console.log(`${rows.length} lineups on ${new Set(rows.map(r => r.map)).size} maps (${MAPS}) · ${(ms / 1000).toFixed(1)} s · ${(ms / Math.max(1, rows.length)).toFixed(2)} ms a flight (${(1000 * ms / Math.max(1, steps)).toFixed(1)} µs a 1/64 s step)`);
const T = {}; for (const r of rows) (T[cat(r)] ??= []).push(r);
for (const [k, rs] of Object.entries(T)) console.log('  ' + k.padEnd(12) + ` ${rs.filter(hit).length}/${rs.length} (${(100 * rs.filter(hit).length / rs.length).toFixed(0)}%) · ≤16 ${rs.filter(r => r.miss <= 16).length} ≤32 ${rs.filter(r => r.miss <= 32).length} ≤64 ${rs.filter(r => r.miss <= 64).length} · median ${med(rs.map(r => r.miss)).toFixed(1)} HU`);
const PM = {}; for (const r of rows) (PM[r.map] ??= []).push(r);
for (const [m, rs] of Object.entries(PM)) { const s = rs.filter(r => r.kind !== 'flash'), f = rs.filter(r => r.kind === 'flash'); console.log('  ' + m.padEnd(9) + ` smokes ${s.filter(hit).length}/${s.length} (median ${med(s.map(r => r.miss)).toFixed(1)}) · flashes ${f.filter(hit).length}/${f.length}`); }
const sm = rows.filter(r => r.kind !== 'flash'); console.log(`SMOKES ${sm.filter(hit).length}/${sm.length} (median ${med(sm.map(r => r.miss)).toFixed(1)} HU) · ALL ${rows.filter(hit).length}/${rows.length}`);
if (flags.has('--misses')) for (const r of rows) if (!hit(r)) console.log(`  miss ${r.map} · ${r.kind} ${r.move} ${r.button} · ${r.id}: ${r.miss} HU (its flight passes ${r.near} HU from CS2's point${r.firstHitT !== null ? '; first contact ' + r.firstHitT + ' s' : ''})`);
if (VS) { const key = r => [r.map, r.id, r.kind, r.move, r.button].join('|'), was = new Map(JSON.parse(readFileSync(VS, 'utf8')).map(r => [key(r), r])); let gain = 0, lost = 0;
  for (const r of rows) { const w = was.get(key(r)); if (!w) continue; const a = hit(w), b = hit(r); if (a !== b) { b ? gain++ : lost++; console.log(`  ${b ? 'GAIN' : 'LOST'} ${key(r)}: ${w.miss} → ${r.miss} HU`); } }
  console.log(`vs ${VS}: ${gain} gained, ${lost} lost`); }
