// 1.9.5 walk — CS2's one-face sheets on the slant in map files made before it (no header.thinRule): the stretches the
// thin-wall rule left on every line of each 16-unit column such a sheet crosses, less the half column kept where the
// sheet would otherwise leave a column one solid line (tools/maps/slant-rule.mjs sheetTable — the rule and why).
// Written into dist/cs-maps/cs2-sheet-fix.js, packed (slant-rule.mjs packLines), for the exact map files it fits:
// g — the file imported before 1.9.4 (cs2-slant-fix.js's own: its grid and players' stretch count; the slant table is
// taken out first, then this one), g6 — the same map imported with 1.9.4 (header.thinBack 6: the slant table already in
// it). cs2-map.js takes the stretches out of the players' lines on load; the importer does it itself from 1.9.5 on and
// writes header.thinRule. Numbers only (where the importer's own rule stood CS2's collision proud), as cs2-slant-fix.js.
//   node tools/maps/sheet-fix.mjs <id> [export dir] [--v194 <folder of 1.9.4 imports>] [--dry]
import { readFileSync, writeFileSync, existsSync } from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { fileURLToPath } from 'node:url';
import { sheetTable, packLines } from './slant-rule.mjs';
const repo = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const args = process.argv.slice(2), id = args[0], dry = args.includes('--dry'), vi = args.indexOf('--v194'), v194 = vi > 0 ? args.splice(vi, 2)[1] : null, dir = args.find((a, i) => i > 0 && !a.startsWith('--')) || path.join(os.homedir(), 'CS2-extract', 'export', id || '');
if (!id || !existsSync(path.join(dir, 'world_physics_physics.glb'))) { console.log('usage: node tools/maps/sheet-fix.mjs <id> [export dir] [--v194 <folder>] [--dry]   (needs world_physics_physics.glb there)'); process.exit(1); }
// a map file's grid, players' stretch count and header marks
const sig = b => { const hl = b.readUInt32LE(8), H = JSON.parse(b.subarray(12, 12 + hl).toString()), G = H.grid, o = 12 + hl + (4 - hl % 4) % 4, n = G.cols * G.rows + 1; return { G, NV: b.readUInt32LE(o + (n - 1) * 4), thinBack: H.thinBack, thinRule: H.thinRule }; };
const { mapFile } = await import(path.join(repo, 'tests', 'lib', 'maps-dir.mjs')), f = mapFile(id); if (!f) { console.log('no converted map file for ' + id + ' (the table is made for one): user-maps/, $GD_MAPS or the app\'s maps folder'); process.exit(1); }
const A = sig(f.buf); if (A.thinRule) { console.log(id + ': its map file was imported with the sheet rule (header.thinRule ' + A.thinRule + '): no table needed'); process.exit(0); }
let B = null; if (v194 && existsSync(path.join(v194, id + '.bsp'))) { B = sig(readFileSync(path.join(v194, id + '.bsp'))); if (B.thinBack !== 6 || B.thinRule || ['x0', 'y0', 'cols', 'rows'].some(k => B.G[k] !== A.G[k])) { console.log('  --v194: not a 1.9.4 import of the same grid — left out'); B = null; } }
const t0 = Date.now(), G = A.G, fix = sheetTable(dir, G), n = fix.reduce((s, e) => s + (e.length - 2) / 2, 0);
console.log(`${id}: ${fix.length} lines, ${n} stretches of sheets' whole columns (${fix.kept} kept beside a column's lone solid line; ${((Date.now() - t0) / 1000).toFixed(1)} s)`);
if (dry) process.exit(0);
const out = path.join(repo, 'dist', 'cs-maps', 'cs2-sheet-fix.js'); let all = {}; if (existsSync(out)) { const m = /export default (\{[\s\S]*\});\s*$/.exec(readFileSync(out, 'utf8')); if (m) all = JSON.parse(m[1]); }
const sg = S => [S.G.x0, S.G.y0, S.G.cols, S.G.rows, S.NV];
all[id] = { ...(A.thinBack ? { g6: sg(A) } : { g: sg(A) }), ...(B ? { g6: sg(B) } : {}), n: fix.length, b: packLines(fix, G) };
writeFileSync(out, `// Written by tools/maps/sheet-fix.mjs (do not edit by hand). For each CS2 map: b — the players' stretches a map file made\n// before 1.9.5 has only from the importer's thin-wall rule for one-face sheets on the slant (a whole 16-unit column round\n// each), packed (tools/maps/slant-rule.mjs packLines; cs2-map.js sheetLines reads it when that map loads); g / g6 — the\n// files it fits (grid x0, y0, cols, rows and players' stretch count: imported before 1.9.4 / with 1.9.4); n — its lines.\n// Numbers only, as cs2-slant-fix.js.\nexport default ${JSON.stringify(all, null, 0).replace(/\},"/g, '},\n"')};\n`);
console.log('wrote ' + path.relative(repo, out) + ' (' + Object.entries(all).map(([k, v]) => k + ' ' + v.n + ' lines, ' + Math.round(v.b.length / 1024) + ' KB').join('; ') + ')');
