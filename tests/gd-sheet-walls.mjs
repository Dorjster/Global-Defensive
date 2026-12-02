// Sheets on the slant and door mouths (1.9.5 walk, the report "on Inferno and Nuke there are some invisible objects …
// can't go in the balcony room … so many doors I can't get in … some invisible walls").
// What 1.9.4 left of the importer's thin-wall rule made a one-face sheet on the slant (CS2's player clips round
// furniture and along walls: nothing solid 6 units behind the face) solid on all four lines of every 16-unit column it
// crosses: the sheet stood up to a whole column proud of where CS2 has it. Inferno has 27 000 such lines — its balcony
// room's door (55 units wide in CS2) was 32–40 and then shut by the hull zone beside it.
// The fix is in three places. tools/maps/slant-rule.mjs sheetTable (THIN_RULE 2): a sheet is solid on the lines whose
// own cell it passes through, and a column left one solid line keeps one more line (a half box) — never open. The
// importer takes sheetTable's stretches out of each players' line after slantTable's and writes header.thinRule;
// files made before get the same stretches taken out on load (dist/cs-maps/cs2-sheet-fix.js, made by
// tools/maps/sheet-fix.mjs for the app's pre-1.9.4 file (g) and for a 1.9.4 import (g6); cs2-map.js sheetLines).
// And dist/bsp-map.js hullZonesOf: a cell beside a narrow gap's cell (a door's mouth) is no hull zone either.
// Part one, always: the rule on a made-up sheet, the table's packing, its shape and guard, the importer's lines.
// Part two, with the map files (skipped loudly without them): the app's file is one the table fits; Inferno's balcony
// room and the doorways the report named walked both ways with the real moveStep; Nuke's; the wall each side of
// the balcony room's door still stops a body.
//   node tests/gd-sheet-walls.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const REPO = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');
let n = 0; const ok = (name, c, d = '') => { n++; assert(c, name + (d ? ' · ' + d : '')); };

// ── Part one ──
{ const { meshSolids } = await import(REPO + '/dist/mesh-solids.js'), R = await import(REPO + '/tools/maps/slant-rule.mjs'), { sheetLines } = await import(REPO + '/dist/cs2-map.js');
  ok('slant-rule: THIN_RULE 2, sheetTable and packLines there (THIN_BACK still 6)', R.THIN_RULE === 2 && typeof R.sheetTable === 'function' && typeof R.packLines === 'function' && R.THIN_BACK === 6);
  // a one-face sheet 140 long, 0…100 high, at 20° to the grid (a player clip along a wall): two triangles, open
  const c = Math.cos(Math.PI / 9), s = Math.sin(Math.PI / 9), P = [];
  for (const z of [0, 100]) for (const u of [0, 140]) P.push(60 + u * c, 60 + u * s, z);
  const pos = new Float32Array(P), idx = new Uint32Array([0, 1, 3, 0, 3, 2]), piece = new Int32Array(2), open = new Uint8Array(2).fill(1);
  const OLD = meshSolids(pos, idx, 64, open, piece, 8, 4, null, false, true, 6), BARE = meshSolids(pos, idx, 64, open, piece, 8, 4, null, false, false);
  const G = { x0: 4, y0: 4, cols: 33, rows: 33 }, fix = R.slantDiff(OLD, BARE, G, [0, 0], [260, 260], -10, 110, true), S = R.lessSlant(OLD, fix);
  const on = (M, x, y) => M.solidSpans(x, y, 40, 60).length > 0; let oldN = 0, newN = 0, lost = 0, extra = 0, far = 0, holes = 0, cols = 0;
  const dist = (x, y) => { const dx = x - 60, dy = y - 60, u = Math.max(0, Math.min(140, dx * c + dy * s)); return Math.hypot(dx - u * c, dy - u * s); };
  for (let x = 4; x <= 260; x += 8) for (let y = 4; y <= 260; y += 8) { const o = on(OLD, x, y), b = on(BARE, x, y), f = on(S, x, y); if (o) oldN++; if (f) newN++; if (b && !f) lost++; if (f && !o) extra++; if (f && dist(x, y) > 12) far++; }
  for (let cx = 0; cx < 264; cx += 16) for (let cy = 0; cy < 264; cy += 16) { const L = [[4, 4], [12, 4], [4, 12], [12, 12]].map(([a, b]) => [cx + a, cy + b]), o = L.filter(([x, y]) => on(OLD, x, y)).length, b = L.filter(([x, y]) => on(BARE, x, y)).length, f = L.filter(([x, y]) => on(S, x, y)).length;
    if (b >= 1 && o >= 2) { cols++; if (f < 2) holes++; } }   // (o < 2: the sheet's very end, one line in the old rule too)
  ok('sheet rule: the old rule made the sheet whole columns (lines solid up to a column off it); the new one fewer', fix.length > 0 && newN < oldN, oldN + ' → ' + newN + ' lines');
  ok('sheet rule: every line whose own cell the sheet passes through stays solid, none is made solid', !lost && !extra, lost + ' lost, ' + extra + ' extra');
  ok('sheet rule: no line further than 12 units from the sheet is left solid (the old rule: up to 22)', far === 0, far + ' lines');
  ok('sheet rule: every 16-unit column the sheet passes through (a column of the old rule) keeps two solid lines (the builder\'s column, a half box at least) — the sheet is nowhere open', cols > 6 && holes === 0, holes + ' of ' + cols + ' columns');
  // packing: what tools/maps/sheet-fix.mjs writes is what cs2-map.js reads
  const Gp = { x0: -100, y0: -60, cols: 50, rows: 40, step: 8 }, lines = [[-100, -60, -300.5, -200, 10, 20.5], [-92, -60, 0, 1], [140, 100, -4000, 3000], [292, 252, 5, 6, 6, 7.5, -20, -10]];
  const back = sheetLines(R.packLines(lines, Gp), Gp);
  ok('packLines → sheetLines: the same lines back (half units, stretches in any order, the grid\'s first and last line)', JSON.stringify(back) === JSON.stringify(lines), JSON.stringify(back));
  const imp = readFileSync(REPO + '/tools/maps/import-cs2-map.mjs', 'utf8'), rule = readFileSync(REPO + '/tools/maps/slant-rule.mjs', 'utf8'), src = readFileSync(REPO + '/dist/cs2-map.js', 'utf8'), sfx = readFileSync(REPO + '/tools/maps/sheet-fix.mjs', 'utf8');
  ok('importer: sheetTable\'s stretches (less those beside a breakable) join the slant stretches taken out of each players\' line, and the header says so (thinRule)', /import \{ THIN_RULE, sheetTable \} from '\.\/slant-rule\.mjs'/.test(imp) && /slantOffBreaks\(sheetTable\(dir, \{ x0: X0, y0: Y0, cols, rows \}\), brk\)/.test(imp) && /thinBack: THIN_BACK, thinRule: THIN_RULE,/.test(imp));
  ok('slant-rule.mjs sheetTable: the 1.9.4 lines (the old rule less slantTable\'s) against the lines alone, a lone line\'s column held', /const \{ pos, idx, open, piece, OLD, lo, hi \} = soupOf\(dir\), S1 = lessSlant\(OLD, slantTable\(dir, G\)\), BARE = meshSolids\(pos, idx, 64, open, piece, 8, 4, null, false, false\);\s*return slantDiff\(S1, BARE, G, lo, hi, lo\[2\] - 8, hi\[2\] \+ 8, true\);/.test(rule));
  ok('sheet-fix.mjs: the load-time table is made with the importer\'s own rule (slant-rule.mjs sheetTable, packLines)', /from '\.\/slant-rule\.mjs'/.test(sfx) && /sheetTable\(/.test(sfx) && /packLines\(/.test(sfx));
  ok('cs2-map.js: the sheet table only for a file made before the rule (no header.thinRule) and only the very file it was made from (g: the pre-1.9.4 file, g6: a 1.9.4 import), after the slant table, less the stretches beside a breakable; any other file is named in a warning', /if \(sf && !H\.thinRule\) \{ if \(fits\(H\.thinBack \? sf\.g6 : sf\.g\)\) P\.fix = slantFix\(slantOffBreaks\(sheetLines\(sf\.b, G\), breakBoxes\(H\)\), G, P, at, P\.fix\);\s*else console\.warn\(/.test(src));
  const T = (await import(REPO + '/dist/cs-maps/cs2-sheet-fix.js')).default; let bad = null, total = 0;
  for (const id of ['dust2', 'mirage', 'inferno', 'nuke', 'overpass', 'ancient', 'anubis', 'cache']) { const e = T[id]; if (!e) { bad ??= id + ' missing'; continue; }
    for (const g of [e.g, e.g6]) if (g && !(Array.isArray(g) && g.length === 5 && g.every(Number.isInteger))) bad ??= id + ' g'; if (!e.g) bad ??= id + ' no g';
    const L = sheetLines(e.b, { x0: e.g[0], y0: e.g[1], cols: e.g[2], rows: e.g[3], step: 8 }); if (L.length !== e.n) bad ??= id + ' n ' + L.length; total += L.length; let lastI = -1;
    for (const l of L) { const i = (l[1] - e.g[1]) / 8 * e.g[2] + (l[0] - e.g[0]) / 8; if (!(i > lastI) || l[0] > e.g[0] + (e.g[2] - 1) * 8 || l[1] > e.g[1] + (e.g[3] - 1) * 8 || l.length < 4 || l.length % 2) bad ??= id + ' line ' + l.slice(0, 4); lastI = i; for (let q = 2; q + 1 < l.length; q += 2) if (!(l[q + 1] > l[q])) bad ??= id + ' stretches ' + l; } }
  ok('table: the eight CS2 maps, each naming its file (grid, stretch count), its lines in the grid in order, each stretch with its top over its bottom', !bad && total > 50000, bad || total + ' lines');
  const bm = readFileSync(REPO + '/dist/bsp-map.js', 'utf8'), { HULL_SCOPE } = await import(REPO + '/dist/bsp-map.js');
  ok('bsp-map.js: a cell beside a narrow gap\'s cell is no hull zone (HULL_SCOPE.mouth, on in the game)', HULL_SCOPE.mouth === true && /if \(!HULL_SCOPE\.mouth\) return clash1\(j, lo, hi\)/.test(bm)); }

// ── Part two ──
const { mapFile, skipLoud } = await import(REPO + '/tests/lib/maps-dir.mjs'), file = id => mapFile(id)?.buf || null;
const MAPS = ['inferno', 'nuke', 'dust2', 'mirage', 'overpass', 'ancient', 'anubis', 'cache'], have = MAPS.filter(file);
if (!have.length) { skipLoud('Global Defensive sheet walls (part two)'); console.log(`PASS: Global Defensive sheet walls · ${n} checks (map files absent: part two skipped)`); process.exit(0); }
const AM = await import(REPO + '/dist/arena-maps.js'), MV = await import(REPO + '/dist/arena-move.js'), CM = await import(REPO + '/dist/cs2-map.js'), T = (await import(REPO + '/dist/cs-maps/cs2-sheet-fix.js')).default;
const load = id => { AM.useMapFile(id, file(id)); const M = AM.ARENA_MAPS[id], Hm = M.hammer, [W, D] = M.size, U = Hm.U, boxes = AM.mapBoxes(M, 0, 0);
  for (const b of boxes.movers || []) b.off = b.mat === 'door' ? true : b.role !== 'shut'; for (const q of boxes.bodyMovers || []) q.off = true;   // (doors open, glass whole)
  const world = { boxes, bounds: { minX: -W / 2, maxX: W / 2, minZ: -D / 2, maxZ: D / 2 }, ladders: [], others: [] };
  return { M, U, boxes, world, G: (hx, hy) => [(hx - Hm.x0) * U - W / 2, (Hm.y1 - hy) * U - D / 2], gy: hz => (hz - Hm.zLow) * U, toH: (x, z, y) => [(x + W / 2) / U + Hm.x0, Hm.y1 - (z + D / 2) / U, y / U + Hm.zLow] }; };
// W held toward each point in turn (knife, 128 Hz): '' when every leg gets within 8 units of its end, else where it stopped
const walk = (L, pts) => { const { boxes, world, G, gy, toH, U } = L, [x0, z0] = G(pts[0][0], pts[0][1]), s = MV.createMoveState(MV.groundAt(boxes, x0, z0, gy(pts[0][2] + 2))); s.x = x0; s.z = z0;
  for (let k = 1; k < pts.length; k++) { const [bx, bz] = G(pts[k][0], pts[k][1]); let still = 0, last = [s.x, s.z];
    for (let t = 0; t < 128 * 6; t++) { const r = [bx - s.x, bz - s.z], d = Math.hypot(...r); if (d < 4 * U) break; const w = [r[0] / d, r[1] / d]; MV.moveStep(s, { wish: w, look: w, weapon: 'knife' }, world, 1 / 128);
      if (t % 64 === 63) { if (Math.hypot(s.x - last[0], s.z - last[1]) < 4 * U) { if (++still > 2) break; } else still = 0; last = [s.x, s.z]; } }
    if (Math.hypot(bx - s.x, bz - s.z) / U > 8) return 'leg ' + k + ' stopped at ' + toH(s.x, s.z, s.y).map(Math.round).join(','); }
  return ''; };
const both = (L, id, what, pts) => { const a = walk(L, pts), b = walk(L, [...pts].reverse()); ok(`${id}: ${what} — walked both ways`, !a && !b, a || b); };
const head = id => { const b = file(id), hl = b.readUInt32LE(8), Hd = JSON.parse(b.subarray(12, 12 + hl).toString()), g = Hd.grid, o = 12 + hl + (4 - hl % 4) % 4; return { Hd, g, nv: b.readUInt32LE(o + (g.cols * g.rows) * 4) }; };
const fits = id => { const { Hd, g, nv } = head(id), e = T[id], t = Hd.thinRule ? null : Hd.thinBack ? e?.g6 : e?.g; return Hd.thinRule === 2 || (!!t && g.x0 === t[0] && g.y0 === t[1] && g.cols === t[2] && g.rows === t[3] && nv === t[4]); };
for (const id of have) ok(`${id}: the map file was imported with the sheet rule (header.thinRule 2) or is a file the load-time table was made for (else its walls stand as before)`, fits(id));

if (have.includes('inferno')) { const L = load('inferno');
  // The balcony room (CS2's place "Balcony": the upper apartment's room over the alley, x 916…1147, y −283…37, floor
  // 256). Its door from the stairs' landing: CS2's opening y −40…15 at x 1147…1190 (55 wide).
  both(L, 'inferno', 'the balcony room\'s door from the landing (CS2: 55 wide; it was 32 and shut)', [[1215, -12, 256], [1168, -12, 256], [1100, -12, 256]]);
  { const a = walk(L, [[1215, 30, 256], [1100, 30, 256]]), b = walk(L, [[1215, -60, 256], [1100, -60, 256]]);
    ok('inferno: the wall each side of that door still stops a body short of it', /^leg 1 stopped at 1(18|19|2)\d,/.test(a) && /^leg 1 stopped at 1(18|19|2)\d,/.test(b), a + ' | ' + b); }
  both(L, 'inferno', 'on through the balcony room to its far end', [[1100, -12, 256], [1040, -60, 256], [1050, -255, 256]]);
  both(L, 'inferno', 'and through its inner door to the side room', [[1040, -120, 256], [925, -120, 256]]);
  both(L, 'inferno', 'the doorway at −1600, 760 (66 wide in CS2\'s nav)', [[-1580, 757, -60], [-1637, 756, -60]]);
  both(L, 'inferno', 'the doorway at 2508, −468 (62 wide)', [[2483, -456, 104], [2519, -454, 103]]);
  both(L, 'inferno', 'the doorway at 2490, 1127 (65 wide)', [[2496, 1176, 163], [2489, 1117, 162]]);
  both(L, 'inferno', 'the steps at 664, 3373 (60 wide)', [[643, 3360, 166], [646, 3378, 160]]);
  both(L, 'inferno', 'the passage at 721, 3243 (37 wide)', [[732, 3228, 164], [733, 3248, 164]]); }
if (have.includes('nuke')) { const L = load('nuke');
  both(L, 'nuke', 'along the wall at 1577, −2208 (Secret side)', [[1575, -2192, -636], [1583, -2225, -636]]);
  both(L, 'nuke', 'the gap at 247, −1497 (lower level)', [[229, -1496, -771], [252, -1495, -771]]);
  both(L, 'nuke', 'the door mouth at −1343, −870', [[-1344, -893, -412], [-1346, -867, -412]]); }

console.log(`PASS: Global Defensive sheet walls · ${n} checks · maps ${have.join(', ')}`);
