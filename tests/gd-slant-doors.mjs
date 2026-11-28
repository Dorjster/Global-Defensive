// Doors stood open on the slant (1.9.4 doors, the report "Dust II long doors are blocked somehow — check all other maps").
// CS2's open double doors (Dust II's long doors and mid doors: each leaf a wooden slab in a 9.4-unit player clip, at
// ≈ 30–40°) were stored by the importer's thin-wall rule (a face with nothing solid 10 units behind it is a one-face shell:
// solid on every line of each 16-unit column it crosses) as whole columns: a leaf stood 8–28 units proud of its face and
// the way between the two leaves — 43 units for CS2's 32-unit hull at long doors — was 4 to 12.
// The fix is in two places. The importer (tools/maps/import-cs2-map.mjs grid(), the rule in tools/maps/slant-rule.mjs)
// finds the stretches only the old rule (10) makes that thinBack 6 doesn't (a half column kept beside a lone solid line)
// and takes them out of each players' line last, after everything else it does to the line, then writes header.thinBack
// 6 — so every map file imported from 1.9.4 on has the doors open. (Both find the stretches with slant-rule.mjs
// slantTable, from one soup; a fresh import of all eight maps against the old files with the table, b16 doors r3: every
// players' and bullets' line the same.)
// Files imported before (no header.thinBack) get the same stretches taken out on load (cs-maps/cs2-slant-fix.js, made by
// tools/maps/slant-fix.mjs with the same slant-rule.mjs; cs2-map.js slantFix) — only for the exact file the table was
// made from (grid and stretch count); any other old file is left as it is with a console warning to re-import it.
// Part one, always: the rule on a made-up slab (dist/mesh-solids.js thinBack, slant-rule.mjs slantDiff / lessSlant), the
// importer using it and stamping header.thinBack, slantFix on made-up lines, the table's shape and its guard. Part two,
// with the map files (user-maps/, $GD_MAPS or the app's maps folder; skipped without them so CI passes): Dust II's long
// doors and mid doors walked through both ways as CS2's hull goes (they stopped a body before), B doors still, the
// long-door leaves still stop a body walking into them, the body stands where CS2's hull does between the leaves, and on
// every map a straight walk across a slab the table thinned that CS2's triangles block is still stopped.
//   node tests/gd-slant-doors.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const REPO = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');
let n = 0; const ok = (name, c, d = '') => { n++; assert(c, name + (d ? ' · ' + d : '')); };

// ── Part one ──
{ const { meshSolids } = await import(REPO + '/dist/mesh-solids.js');
  // A closed slab 8 units thick, 120 long, 0…100 high, turned 30° (a door leaf stood open): its 8 corners, 12 triangles.
  const c = Math.cos(Math.PI / 6), s = Math.sin(Math.PI / 6), P = [];
  for (const z of [0, 100]) for (const [u, v] of [[0, 0], [120, 0], [120, 8], [0, 8]]) P.push(100 + u * c - v * s, 100 + u * s + v * c, z);
  const I = [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7];
  // (a floor under it, so lines have something; the slab's own pieces closed)
  const pos = new Float32Array(P), idx = new Uint32Array(I), piece = new Int32Array(12), open = new Uint8Array(12);
  const old = meshSolids(pos, idx, 64, open, piece, 8, 4, null, false, true, 10), nw = meshSolids(pos, idx, 64, open, piece, 8, 4, null, false, true, 6);
  let oldN = 0, newN = 0, lost = 0;
  const inSlab = (x, y) => { const dx = x - 100, dy = y - 100, u = dx * c + dy * s, v = -dx * s + dy * c; return u >= -4 && u <= 124 && v >= -4 && v <= 12; };   // (within 4 of the slab: its own lines)
  for (let x = 4; x <= 260; x += 8) for (let y = 4; y <= 260; y += 8) { const a = old.solidSpans(x, y, 40, 60).length > 0, b = nw.solidSpans(x, y, 40, 60).length > 0; if (a) oldN++; if (b) newN++; if (a && !b && inSlab(x, y) && Math.abs((-(x - 100) * s + (y - 100) * c) - 4) <= 4) lost++; }
  ok('thin rule: an 8-unit slab on the slant was made a whole column round it (more lines solid with the old rule)', oldN > newN, oldN + ' vs ' + newN);
  ok('thin rule: with thinBack 6 every line on the slab\'s own middle stays solid (it is no gap)', lost === 0, lost + ' lines lost');
  let shell = 0; const one = meshSolids(pos, idx.slice(12, 18), 64, new Uint8Array(2).fill(1), new Int32Array(2), 8, 4, null, false, true, 6), one10 = meshSolids(pos, idx.slice(12, 18), 64, new Uint8Array(2).fill(1), new Int32Array(2), 8, 4, null, false, true, 10);
  for (let x = 4; x <= 260; x += 8) for (let y = 4; y <= 260; y += 8) if (one.solidSpans(x, y, 40, 60).length !== one10.solidSpans(x, y, 40, 60).length) shell++;
  ok('thin rule: a one-face shell on the slant (Mirage\'s Side Alley) is still made a column thick', shell === 0, shell + ' lines differ'); }
{ const { meshSolids } = await import(REPO + '/dist/mesh-solids.js'), R = await import(REPO + '/tools/maps/slant-rule.mjs');
  ok('slant-rule: THIN_BACK 6, the old rule 10', R.THIN_BACK === 6 && R.OLD_THIN_BACK === 10);
  // the same 8-unit slab at 30°: the importer's way (old rule less slantDiff) — every line on the slab's middle solid, the
  // lines the old rule stood proud of its faces open again, and never more open than thinBack 6 alone
  const c = Math.cos(Math.PI / 6), s = Math.sin(Math.PI / 6), P = [];
  for (const z of [0, 100]) for (const [u, v] of [[0, 0], [120, 0], [120, 8], [0, 8]]) P.push(100 + u * c - v * s, 100 + u * s + v * c, z);
  const pos = new Float32Array(P), idx = new Uint32Array([0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7]), piece = new Int32Array(12), open = new Uint8Array(12);
  const OLD = meshSolids(pos, idx, 64, open, piece, 8, 4, null, false, true, R.OLD_THIN_BACK), NEW = meshSolids(pos, idx, 64, open, piece, 8, 4, null, false, true, R.THIN_BACK);
  const fix = R.slantDiff(OLD, NEW, { x0: 4, y0: 4, cols: 33, rows: 33 }, [0, 0], [260, 260], -10, 110), S = R.lessSlant(OLD, fix);
  let opened = 0, lost = 0, extra = 0; for (let x = 4; x <= 260; x += 8) for (let y = 4; y <= 260; y += 8) { const o = OLD.solidSpans(x, y, 40, 60).length > 0, nw = NEW.solidSpans(x, y, 40, 60).length > 0, f = S.solidSpans(x, y, 40, 60).length > 0;
    if (o && !f) opened++; if (nw && !f) lost++; if (f && !o) extra++; }
  ok('slant-rule: the old rule less slantDiff opens lines the old rule stood proud of the slab', fix.length > 0 && opened > 0, fix.length + ' lines, ' + opened + ' opened');
  ok('slant-rule: nothing thinBack 6 holds solid is opened, nothing new made solid', !lost && !extra, lost + ' lost, ' + extra + ' extra');
  const imp = readFileSync(REPO + '/tools/maps/import-cs2-map.mjs', 'utf8');
  ok('importer: each players\' line is the old rule\'s less slantDiff\'s stretches (slant-rule.mjs cutLine), taken out last as the load-time table does', /import \{ THIN_BACK, OLD_THIN_BACK, slantTable, slantByLine, cutLine \} from '\.\/slant-rule\.mjs'/.test(imp) && /const fix = slantTable\(dir, \{ x0: X0, y0: Y0, cols, rows \}\)/.test(imp) && /SLANT = slantByLine\(kept\)/.test(imp) && /kept = slantOffBreaks\(fix, brk\)/.test(imp) && /if \(SLANT\) \{ const f = SLANT\.get\(x \+ ',' \+ y\); if \(f\) sp = cutLine\(sp\.map\(\(\[b, tp, \.\.\.g\]\) => \[Math\.round\(b \* 2\) \/ 2, Math\.round\(tp \* 2\) \/ 2, \.\.\.g\]\), f\); \}\n\s+for \(const \[b, tp, g\] of sp\) \{ vals\.push/.test(imp));
  ok('importer: the header says so (thinBack: THIN_BACK) — cs2-map.js then skips the load-time table', /pens: PENS, thinBack: THIN_BACK,/.test(imp));
  const sf = readFileSync(REPO + '/tools/maps/slant-fix.mjs', 'utf8');
  ok('slant-fix.mjs: the load-time table is made with the importer\'s own rule and soup (slant-rule.mjs slantTable)', /from '\.\/slant-rule\.mjs'/.test(sf) && /const fix = slantTable\(dir, G\)/.test(sf));
  const rule = readFileSync(REPO + '/tools/maps/slant-rule.mjs', 'utf8');
  ok('slant-rule.mjs slantTable: the soup and the old / new solid tests in one place (b16 doors r3: the importer\'s own soup opened lines the table keeps)', /export function slantTable\(dir, G\)/.test(rule) && /return slantDiff\(OLD, NEW, G, lo, hi, lo\[2\] - 8, hi\[2\] \+ 8\)/.test(rule)); }
{ const { slantFix } = await import(REPO + '/dist/cs2-map.js');
  // three lines (x 4, 12, 20 at y 4): runs in half units; the list takes [10, 30] out of the first and [0, 5] out of the third
  const G = { x0: 4, y0: 4, step: 8, cols: 3, rows: 1 }, P = { offs: Uint32Array.from([0, 2, 4, 6]), vals: Int16Array.from([0, 200, 0, 200, 0, 200]) };
  const at = (g, x, y) => { const c = Math.round((x - G.x0) / G.step), r = Math.round((y - G.y0) / G.step); return c < 0 || r < 0 || c >= G.cols || r >= G.rows ? -1 : r * G.cols + c; };
  const f = slantFix([[4, 4, 10, 30], [20, 4, 0, 5]], G, P, at, null);
  ok('slantFix: a listed stretch comes out of its line (half units), the others stay as they are', f && JSON.stringify(f.get(0)) === '[0,20,60,200]' && JSON.stringify(f.get(2)) === '[10,200]' && !f.has(1), JSON.stringify(f && [...f]));
  ok('slantFix: on top of an earlier fix of the same line', JSON.stringify(slantFix([[4, 4, 10, 30]], G, P, at, new Map([[0, [0, 100]]])).get(0)) === '[0,20,60,100]');
  { const { cutLine } = await import(REPO + '/tools/maps/slant-rule.mjs'), c = cutLine([[0, 100, 7]], [4, 4, 10, 30]), c2 = cutLine([[0, 100, 7]], [20, 4, 0, 5]);
    ok('importer and table cut alike: slant-rule.mjs cutLine (each line as the importer writes it) gives what slantFix gives, the surface kept', JSON.stringify(c) === '[[0,10,7],[30,100,7]]' && JSON.stringify(c2) === '[[5,100,7]]', JSON.stringify([c, c2])); }
  // (b16 doors r3) beside a breakable the old rule's stretches stay: the importer clears the static solid in a breakable's
  // box (CS2's player clip in front of a window with it — Anubis' palace windows), and the old rule's column held a body
  // off where the clip had been; with it taken out a body got 7 units into the frame once the glass broke (CS2: none)
  { const { slantOffBreaks, breakBoxes, SLANT_BREAK_PAD } = await import(REPO + '/dist/cs2-map.js'), box = { mins: [0, 0, 40], maxs: [40, 2, 130] };
    const L = [[20, 20, 36, 172], [20, 60, 36, 172], [20, 20, 300, 340, 36, 50], [100, 1, 40, 100]], k = slantOffBreaks(L, [box]);
    ok('slantOffBreaks: a stretch beside a breakable\'s box stays (out of the list), one further off or above it is taken out as before', JSON.stringify(k) === '[[20,60,36,172],[20,20,300,340],[100,1,40,100]]' && SLANT_BREAK_PAD === 32, JSON.stringify(k));
    const H = { models: [null, box, { mins: [0, 0, 0], maxs: [1, 1, 1] }, { mins: [5, 5, 5], maxs: [6, 6, 6] }], entities: [{ classname: 'func_breakable', model: '*1' }, { classname: 'func_breakable', model: '*2', added: 1 }, { classname: 'prop_door_rotating', model: '*3' }] };
    ok('breakBoxes: the file\'s own breakables only (not panes added on load, not doors)', JSON.stringify(breakBoxes(H)) === JSON.stringify([box]));
    const src = readFileSync(REPO + '/dist/cs2-map.js', 'utf8');
    ok('cs2-map.js: the load-time table leaves out the stretches beside a breakable, as the importer does', /P\.fix = slantFix\(slantOffBreaks\(sf\.l, breakBoxes\(H\)\), G, P, at, P\.fix\)/.test(src) && /import \{ slantOffBreaks \} from '\.\.\/\.\.\/dist\/cs2-map\.js'/.test(readFileSync(REPO + '/tools/maps/import-cs2-map.mjs', 'utf8'))); }
  const T = (await import(REPO + '/dist/cs-maps/cs2-slant-fix.js')).default, ids = Object.keys(T);
  ok('table: the eight CS2 maps', ['dust2', 'mirage', 'inferno', 'nuke', 'overpass', 'ancient', 'anubis', 'cache'].every(id => T[id]), ids.join());
  let bad = null; for (const id of ids) { const e = T[id]; if (!(Array.isArray(e.g) && e.g.length === 5 && e.g.every(Number.isInteger))) bad ??= id + ' g'; for (const L of e.l) { if (((L[0] % 8) + 8) % 8 !== 4 || ((L[1] % 8) + 8) % 8 !== 4 || L.length < 4 || L.length % 2) bad ??= id + ' ' + L; for (let q = 2; q + 1 < L.length; q += 2) if (!(L[q] < L[q + 1])) bad ??= id + ' ' + L; } }
  ok('table: each map names its file (grid, stretch count) and each line is on the 8-unit grid (x, y ≡ 4) with rising stretches', !bad, bad);
  const src = readFileSync(REPO + '/dist/cs2-map.js', 'utf8');
  ok('cs2-map.js: the table only for the very file it was made from (grid and stretch count) and never a file made since (thinBack)', /sf && !H\.thinBack\) \{ if \(sf\.g\[0\] === G\.x0 && sf\.g\[1\] === G\.y0 && sf\.g\[2\] === G\.cols && sf\.g\[3\] === G\.rows && sf\.g\[4\] === P\.offs\[n - 1\]\) P\.fix = slantFix/.test(src));
  ok('cs2-map.js: an old file the table was not made for is named in a warning (re-import), not skipped silently', /else console\.warn\(`\[GD\] \$\{H\.id\}: this map file was imported before 1\.9\.4/.test(src)); }

// ── Part two ──
const { mapFile, skipLoud } = await import(REPO + '/tests/lib/maps-dir.mjs'), file = id => mapFile(id)?.buf || null;
const MAPS = ['dust2', 'mirage', 'nuke', 'overpass', 'inferno', 'ancient', 'anubis', 'cache'], have = MAPS.filter(file);
if (!have.length) { skipLoud('Global Defensive slant doors (part two)'); console.log(`PASS: Global Defensive slant doors · ${n} checks (map files absent: part two skipped)`); process.exit(0); }
const AM = await import(REPO + '/dist/arena-maps.js'), MV = await import(REPO + '/dist/arena-move.js'), T = (await import(REPO + '/dist/cs-maps/cs2-slant-fix.js')).default;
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
if (have.includes('dust2')) { const L = load('dust2'), { boxes, G, gy, toH } = L;
  { const b = file('dust2'), hl = b.readUInt32LE(8), Hd = JSON.parse(b.subarray(12, 12 + hl).toString()), g = Hd.grid, o = 12 + hl + (4 - hl % 4) % 4, nv = b.readUInt32LE(o + (g.cols * g.rows) * 4);
    ok('dust2: the map file was imported with the slant rule (header.thinBack 6) or is the file the load-time table was made for (else its doors are as before 1.9.4)', !!L.M.columns && (Hd.thinBack === 6 || (T.dust2 && g.x0 === T.dust2.g[0] && g.y0 === T.dust2.g[1] && g.cols === T.dust2.g[2] && g.rows === T.dust2.g[3] && nv === T.dust2.g[4])), 'thinBack ' + Hd.thinBack); }
  // CS2's way through long doors: between the two leaves (player clips (568,293)…(635,334) and (647,261)…(712,301)), a
  // channel CS2's hull centre has 594…638 wide at y 282, 622…662 at y 298 (its own triangles, b16 doors).
  for (const [name, pts] of [
    ['long doors, outside long → long (between the leaves)', [[620, 150, 0], [620, 240, 0], [660, 320, 0], [660, 500, 0]]],
    ['long doors, long → outside long', [[660, 500, 0], [660, 320, 0], [620, 240, 0], [620, 150, 0]]],
    ['long doors, straight on the leaves\' slant (560,150 → 700,500)', [[560, 150, 0], [700, 500, 0]]],
    ['mid doors, CT mid → mid (between the leaves)', [[-440, 1540, -126], [-410, 1610, -126], [-450, 1700, -126]]],
    ['mid doors, mid → CT mid', [[-450, 1700, -126], [-410, 1610, -126], [-440, 1540, -126]]],
    ['B doors, tunnels side → B (between the leaves)', [[-1400, 2190, 8], [-1335, 2196, 8], [-1300, 2224, 8], [-1200, 2226, 8]]],
    ['B doors, B → tunnels side', [[-1200, 2226, 8], [-1300, 2224, 8], [-1335, 2196, 8], [-1400, 2190, 8]]]]) { const r = walk(L, pts); ok('dust2: ' + name + ' walked through as CS2\'s hull goes', !r, r); }
  const free = [[612, 270], [616, 282], [630, 290], [642, 298], [656, 306], [668, 314]].filter(([hx, hy]) => { const [x, z] = G(hx, hy), g = MV.groundAt(boxes, x, z, gy(4)); return Math.abs(toH(0, 0, g)[2]) > 6 || MV.blocked(boxes, null, x, z, g); });
  ok('dust2: long doors — a body stands all along the middle of CS2\'s channel between the leaves', !free.length, JSON.stringify(free));
  // Into each leaf square to it, from either side: stopped (L leaf middle ≈ 600,318, R ≈ 680,277; their faces' normal ±(−0.52, 0.85)).
  for (const [name, c] of [['left leaf', [601, 318]], ['right leaf', [680, 277]]]) for (const sg of [1, -1]) { const a = [c[0] + sg * 0.52 * 30, c[1] - sg * 0.85 * 30, 0], b = [c[0] - sg * 0.52 * 30, c[1] + sg * 0.85 * 30, 0];
    const [ax, az] = G(a[0], a[1]), g = MV.groundAt(boxes, ax, az, gy(4)); if (MV.blocked(boxes, null, ax, az, g)) continue; const r = walk(L, [a, b]); ok('dust2: long doors — walking into the ' + name + ' (' + (sg > 0 ? 'front' : 'back') + ') stops at it', !!r, 'got through'); } }
// Every map: a straight walk 80 units across a slab the table thinned (a line it took 40+ units out of, eight ways), where
// CS2's own triangles block the way at 20, 40 and 60 over the floor, never gets across.
for (const id of have) { const E = T[id]; if (!E) continue; const L = load(id), { boxes, world, G, gy, toH, U } = L, N = boxes.nadeMesh; if (!N?.first) continue; let tries = 0; const through = [];
  for (const e of E.l) for (let q = 2; q + 1 < e.length; q += 2) { if (e[q + 1] - e[q] < 40) continue;
    for (let a = 0; a < 8; a++) { const d = [Math.cos(a * Math.PI / 4), Math.sin(a * Math.PI / 4)], [ax, az] = G(e[0] - 40 * d[0], e[1] - 40 * d[1]), [bx, bz] = G(e[0] + 40 * d[0], e[1] + 40 * d[1]);
      const ga = MV.groundAt(boxes, ax, az, gy(e[q] + 24)), gb = MV.groundAt(boxes, bx, bz, gy(e[q] + 24)), fa = toH(0, 0, ga)[2], fb = toH(0, 0, gb)[2];
      if (fa < e[q] - 24 || fa > e[q] + 24 || Math.abs(fa - fb) > 8 || MV.blocked(boxes, null, ax, az, ga) || MV.blocked(boxes, null, bx, bz, gb)) continue;
      if (![20, 40, 60].some(h => N.first(ax, ga + h * U, az, bx, gb + h * U, bz) < 1)) continue; tries++;
      const s = MV.createMoveState(ga); s.x = ax; s.z = az; const len = Math.hypot(bx - ax, bz - az), w = [(bx - ax) / len, (bz - az) / len];
      for (let t = 0; t < 192 && Math.hypot(bx - s.x, bz - s.z) >= 4 * U; t++) MV.moveStep(s, { wish: w, look: w, weapon: 'knife' }, world, 1 / 128);
      if (Math.hypot(bx - s.x, bz - s.z) < 6 * U) through.push([e[0], e[1], Math.round(e[q]), a]); } }
  ok(id + ': no slab the slant table thinned is walked through where CS2 blocks (' + tries + ' walks)', !through.length, JSON.stringify(through.slice(0, 6))); }
// (b16 doors r3) Beside every breakable (window panes, vent grilles) the players' lines are the file's own, the table not
// applied (a body is held off a broken window's frame as in 1.9.3); and Anubis' palace window (glass at y 1075–1077, CS2's
// clip 6 units proud of the wall round it, the importer's cut taking it): broken, a body still stops short of its pane
// (1.9.4 before this: its centre reached 1073, in the frame).
{ const C = await import(REPO + '/dist/cs2-map.js');
  for (const id of have) { const E = T[id]; if (!E) continue; const buf = file(id), hl = buf.readUInt32LE(8), H = JSON.parse(buf.subarray(12, 12 + hl).toString()); if (H.thinBack) continue;
    const A = C.parseCs2Map(buf); delete T[id]; let B; try { B = C.parseCs2Map(buf); } finally { T[id] = E; }
    let lines = 0; const diff = [], pad = 24;
    for (const m of C.breakBoxes(H)) for (let x = Math.ceil((m.mins[0] - pad - 4) / 8) * 8 + 4; x <= m.maxs[0] + pad; x += 8) for (let y = Math.ceil((m.mins[1] - pad - 4) / 8) * 8 + 4; y <= m.maxs[1] + pad; y += 8) { lines++;
      const a = JSON.stringify(A.solidSpans(0, x, y, m.mins[2] - 24, m.maxs[2] + 24)), b = JSON.stringify(B.solidSpans(0, x, y, m.mins[2] - 24, m.maxs[2] + 24)); if (a !== b && diff.length < 4) diff.push([x, y, a, b]); }
    ok(id + ': beside every breakable the players\' lines are as the file has them (the slant table not applied: ' + lines + ' lines)', !diff.length, JSON.stringify(diff)); }
  if (have.includes('anubis')) { const L = load('anubis'); for (const b of L.boxes.movers || []) b.off = true;   // (every window broken)
    const free = [[-810, 1076], [-800, 1078], [-790, 1076]].filter(([hx, hy]) => { const [x, z] = L.G(hx, hy), g = MV.groundAt(L.boxes, x, z, L.gy(60)); return !MV.blocked(L.boxes, null, x, z, g); });
    ok('anubis: palace window broken — the body is still held off its frame (as 1.9.3; CS2\'s clip keeps it out)', !free.length, JSON.stringify(free)); } }
console.log(`PASS: Global Defensive slant doors · ${n} checks · maps ${have.join(', ')}`);
