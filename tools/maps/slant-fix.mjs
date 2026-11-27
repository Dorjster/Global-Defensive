// 1.9.4 doors — CS2's slabs on the slant (door leaves stood open, their player clips round them) in map files made before
// it (no header.thinBack). The importer before 1.9.4 (import-cs2-map.mjs → dist/mesh-solids.js thinCols) made every
// slanted steep face with nothing solid 10 units behind it solid on all four lines of each 16-unit column it crosses — for one-face shells (Mirage's Side Alley
// buildings), which the columns' two-lines-of-four rule left open. A slab 6 to 10 units thick got the same, though its
// own lines already hold it: Dust II's long-door leaves (a 9.4-unit player clip round each, ≈ 31° and 38°) stood 8–28
// units proud of their faces, and the way between them — 43 units for CS2's hull — was 4 to 12 (the report "Dust II long
// doors are blocked"). The importer now takes the rule of tools/maps/slant-rule.mjs (THIN_BACK, 6 units) itself and
// writes header.thinBack; this table is only for the files made before it.
// This finds the stretches the old rule (10) added that THIN_BACK doesn't — per line (x, y ≡ 4 mod 8), Hammer units —
// and writes them into dist/cs-maps/cs2-slant-fix.js with the map file's grid (cs2-map.js takes them out of the
// file's players' lines on load, for that file only). Numbers only (where CS2's collision is), as cs2-pane-rects.js.
//   node tools/maps/slant-fix.mjs <id> [export dir]     (export dir: ~/CS2-extract/export/<id> by default)
//   node tools/maps/slant-fix.mjs <id> --dry           (print, don't write)
import { readFileSync, writeFileSync, existsSync } from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { fileURLToPath } from 'node:url';
import { slantTable } from './slant-rule.mjs';
const repo = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const args = process.argv.slice(2), id = args[0], dry = args.includes('--dry'), dir = args.find((a, i) => i > 0 && !a.startsWith('--')) || path.join(os.homedir(), 'CS2-extract', 'export', id || '');
if (!id || !existsSync(path.join(dir, 'world_physics_physics.glb'))) { console.log('usage: node tools/maps/slant-fix.mjs <id> [export dir] [--dry]   (needs world_physics_physics.glb there)'); process.exit(1); }
const t0 = Date.now();
// The lines: the map file's grid (user-maps / the app's maps folder) — else the soup's bounds.
let G = null, NV = 0; try { const { mapFile } = await import(path.join(repo, 'tests', 'lib', 'maps-dir.mjs')); const f = mapFile(id); if (f) { const b = f.buf, hl = b.readUInt32LE(8); const H = JSON.parse(b.subarray(12, 12 + hl).toString()); if (H.thinBack) { console.log(id + ': its map file was imported with the slant rule (header.thinBack ' + H.thinBack + '): no table needed'); process.exit(0); } G = H.grid; const o = 12 + hl + (4 - hl % 4) % 4, n = G.cols * G.rows + 1; NV = b.readUInt32LE(o + (n - 1) * 4); } } catch {}
if (!G) { console.log('no converted map file for ' + id + ' (the table is made for one): user-maps/, $GD_MAPS or the app\'s maps folder'); process.exit(1); }
const fix = slantTable(dir, G), kept = fix.kept;   // (the soup and the rule: slant-rule.mjs, as the importer)
const lines = fix.length; console.log(`  ${kept} stretches kept beside a column's lone solid line`);
console.log(`${id}: ${lines} lines with stretches only the old thin rule made (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
if (dry) { console.log(JSON.stringify(fix.slice(0, 20))); process.exit(0); }
const out = path.join(repo, 'dist', 'cs-maps', 'cs2-slant-fix.js'); let all = {}; if (existsSync(out)) { const m = /export default (\{[\s\S]*\});\s*$/.exec(readFileSync(out, 'utf8')); if (m) all = JSON.parse(m[1]); }
all[id] = { g: [G.x0, G.y0, G.cols, G.rows, NV], l: fix };   // (g: the file it is for — its grid and its players' stretch count)
writeFileSync(out, `// Written by tools/maps/slant-fix.mjs (do not edit by hand). For each CS2 map: [x, y, bottom, top, …] — on the players'\n// line through (x, y) (Hammer units), the stretches the map file (g: its grid x0, y0, cols, rows and players' stretch count)\n// has only from the importer's thin-wall rule (a slab 6–10 units thick on the slant made solid a whole column round it). cs2-map.js slantFix.\n// Numbers only, as cs2-pane-rects.js.\nexport default ${JSON.stringify(all)};\n`);
console.log('wrote ' + path.relative(repo, out) + ' (' + Object.entries(all).map(([k, v]) => k + ' ' + (v.l || v).length).join(', ') + ')');
