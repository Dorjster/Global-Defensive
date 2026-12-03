// 1.9.5 fixes — rails you jump over (Inferno's balcony rail, Nuke's rafters, Dust II, Overpass): the importer's "floors
// over nothing" fill stood a slab from a rail's top up to the roof. dist/cs-maps/cs2-fill-fix.js (tools/maps/fill-fix.mjs)
// lists those fills for the app's map files; dist/cs2-map.js takes them out of the players' lines on load.
//   · the table: same shape as cs2-sheet-fix.js (g: grid x0, y0, cols, rows, stretch count; b: packLines), numbers only
//   · on the real map files (tests/lib/maps-dir.mjs): where the file is the one the table was made for, every listed
//     stretch is gone from the players' line; Inferno's balcony line x 884, y −160 … −80 is no longer solid above
//     z 290 and the rail beside it (line 892) still stands.
// Skips the map part loudly without converted maps.
import assert from 'node:assert'; import { readFileSync } from 'node:fs'; import { mapFile, skipLoud } from './lib/maps-dir.mjs';
const CM = await import('../dist/cs2-map.js'), T = (await import('../dist/cs-maps/cs2-fill-fix.js')).default; let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const src = readFileSync(new URL('../dist/cs2-map.js', import.meta.url), 'utf8'), tool = readFileSync(new URL('../tools/maps/fill-fix.mjs', import.meta.url), 'utf8');
ok(/import FILL_FIX from '\.\/cs-maps\/cs2-fill-fix\.js'/.test(src) && /ff\.g\[4\] === P\.offs\[n - 1\]\) P\.fix = slantFix\(slantOffBreaks\(sheetLines\(ff\.b, G\), breakBoxes\(H\)\), G, P, at, P\.fix\)/.test(src) && src.indexOf('FILL_FIX[H.id]') > src.indexOf('SHEET_FIX[H.id]'), 'cs2-map.js: the fill table after the sheet table, beside a breakable none, only on the very file it was made for');
ok(/from '\.\/slant-rule\.mjs'/.test(tool) && /packLines\(/.test(tool), 'fill-fix.mjs packs with the importer\'s packLines');
for (const [id, e] of Object.entries(T)) ok(Array.isArray(e.g) && e.g.length === 5 && e.g.every(Number.isInteger) && Number.isInteger(e.n) && e.n > 0 && typeof e.b === 'string' && /^[A-Za-z0-9+/=]+$/.test(e.b) && Object.keys(e).length === 3, id + ': g (5 numbers), n, b (base64) and nothing else');
// the packing reads back: n lines on the grid, stretches bottom < top
for (const [id, e] of Object.entries(T)) { const G = { x0: e.g[0], y0: e.g[1], cols: e.g[2], rows: e.g[3], step: 8 }, L = CM.sheetLines(e.b, G);
  ok(L.length === e.n && L.every(l => l.length >= 4 && l.length % 2 === 0 && l[0] >= G.x0 && l[0] <= G.x0 + (G.cols - 1) * 8 && l[1] >= G.y0 && l[1] <= G.y0 + (G.rows - 1) * 8 && l.slice(2).every((v, k, a) => k % 2 === 0 || v > a[k - 1])), id + ': ' + e.n + ' lines read back on the grid'); }
let maps = 0, fitted = 0;
for (const [id, e] of Object.entries(T)) { const mf = mapFile(id); if (!mf) { skipLoud(`gd-fill-fix: no CS2 map file for ${id}`); continue; } maps++;
  const b = mf.buf, hl = b.readUInt32LE(8), H = JSON.parse(b.subarray(12, 12 + hl).toString()), G = H.grid, o = 12 + hl + (4 - hl % 4) % 4, NV = b.readUInt32LE(o + G.cols * G.rows * 4);
  const fits = e.g[0] === G.x0 && e.g[1] === G.y0 && e.g[2] === G.cols && e.g[3] === G.rows && e.g[4] === NV;
  if (!fits) { console.log(`  note: ${id}: this map file is not the one cs2-fill-fix.js was made for (${[G.x0, G.y0, G.cols, G.rows, NV]} vs ${e.g}) — the table is not applied to it (run tools/maps/fill-fix.mjs for it)`); continue; } fitted++;
  ok(true, id + ': the table\'s signature is this map file\'s');
  const M = CM.parseCs2Map(mf.buf), L = CM.sheetLines(e.b, { ...G, step: 8 }), boxes = CM.breakBoxes(H), kept = CM.slantOffBreaks(L, boxes); let bad = null;
  for (const l of kept) for (let q = 2; q + 1 < l.length; q += 2) { const lo = l[q], hi = l[q + 1]; if (M.solidSpans(0, l[0], l[1], lo + .5, hi - .5).length) bad ??= [l[0], l[1], lo, hi]; }
  ok(!bad, id + ': a listed fill is still solid at ' + bad);
  if (id === 'inferno') { for (let y = -156; y <= -84; y += 8) { ok(M.solidSpans(0, 884, y, 291, 440).length === 0, `inferno: the balcony rail's line 884, ${y} is open above z 290`); ok(M.solidSpans(0, 892, y, 254, 290).length > 0, `inferno: the balcony rail itself stands (line 892, ${y})`); } } }
if (!maps) skipLoud('gd-fill-fix: the map part'); else if (!fitted) console.log('  note: no map file here is one the table fits — nothing measured on the maps');
console.log(`PASS: gd-fill-fix · ${n} checks · ${fitted} of ${maps} map files fitted`);
