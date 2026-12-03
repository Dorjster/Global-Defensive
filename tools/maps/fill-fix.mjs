// 1.9.5 fixes — rails you jump over (the report: "can't jump in or out over the balcony rail" — Inferno's balcony, Nuke's
// rafters, Dust II, Overpass). The importer's "floors over nothing" fill takes the top of a rail or low wall nobody sees
// drawn from below for a floor over nothing and makes the line solid up to the next thing above it (the roof): a slab
// over the rail, where CS2 lets a body over. This table lists those fills — only the ones whose top is no face (surface
// id 255: a wall's top) AND whose line lies within 12 units in x and y of a node CS2's own hull reaches (walked or jumped
// to) AND whose heights share 54 units or more with that node's z … z + 128. (The plain "top id 255" rule is unsafe —
// it opens walls nobody can be at; it is not used.) cs2-map.js takes the stretches out of the players' lines on load,
// after the sheet table, on the very map file the table was made for (g: grid x0, y0, cols, rows, players' stretch count).
// The stretches come from the research run (the importer re-run with a fill dump, then CS2's reach nodes): a JSON of
// { <map>: [[x, y, bottom, top, …], …] } (Hammer units) — numbers only, as cs2-sheet-fix.js.
//   node tools/maps/fill-fix.mjs <fills.json> [--dry]
import { readFileSync, writeFileSync, existsSync } from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { packLines } from './slant-rule.mjs';
const repo = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const args = process.argv.slice(2), dry = args.includes('--dry'), src = args.find(a => !a.startsWith('--'));
if (!src || !existsSync(src)) { console.log('usage: node tools/maps/fill-fix.mjs <fills.json> [--dry]   ({ <map>: [[x, y, bottom, top, …], …] })'); process.exit(1); }
const sig = b => { const hl = b.readUInt32LE(8), H = JSON.parse(b.subarray(12, 12 + hl).toString()), G = H.grid, o = 12 + hl + (4 - hl % 4) % 4, n = G.cols * G.rows + 1; return { G, NV: b.readUInt32LE(o + (n - 1) * 4) }; };
const { mapFile } = await import(path.join(repo, 'tests', 'lib', 'maps-dir.mjs')), IN = JSON.parse(readFileSync(src, 'utf8'));
const out = path.join(repo, 'dist', 'cs-maps', 'cs2-fill-fix.js'); let all = {}; if (existsSync(out)) { const m = /export default (\{[\s\S]*\});\s*$/.exec(readFileSync(out, 'utf8')); if (m) all = JSON.parse(m[1]); }
for (const [id, list] of Object.entries(IN)) { if (!list.length) { delete all[id]; continue; }
  const f = mapFile(id); if (!f) { console.log(id + ': no converted map file (the table is made for one) — left as it was'); continue; }
  const A = sig(f.buf), G = A.G, byLine = new Map();
  for (const e of list) { if (e.length < 4 || e.length % 2 || (e[0] - G.x0) % 8 || (e[1] - G.y0) % 8 || e[0] < G.x0 || e[1] < G.y0 || e[0] > G.x0 + (G.cols - 1) * 8 || e[1] > G.y0 + (G.rows - 1) * 8) throw new Error(id + ': not a line of this file\'s grid: ' + e);
    const k = e[0] + ',' + e[1], L = byLine.get(k) || byLine.set(k, [e[0], e[1]]).get(k); for (let q = 2; q + 1 < e.length; q += 2) { if (!(e[q + 1] > e[q])) throw new Error(id + ': stretch ' + e); L.push(e[q], e[q + 1]); } }
  const fix = [...byLine.values()].map(L => { const s = []; for (let q = 2; q < L.length; q += 2) s.push([L[q], L[q + 1]]); s.sort((a, b) => a[0] - b[0]); return [L[0], L[1], ...s.flat()]; }), n = fix.reduce((s, e) => s + (e.length - 2) / 2, 0);
  all[id] = { g: [G.x0, G.y0, G.cols, G.rows, A.NV], n: fix.length, b: packLines(fix, G) }; console.log(`${id}: ${fix.length} lines, ${n} fills over a rail CS2's hull gets over`); }
if (dry) process.exit(0);
writeFileSync(out, `// Written by tools/maps/fill-fix.mjs (do not edit by hand). For each CS2 map: b — the players' stretches the importer's\n// "floors over nothing" fill stood over a rail or low wall CS2's hull gets over (Inferno's balcony, Nuke's rafters), packed\n// (tools/maps/slant-rule.mjs packLines; cs2-map.js sheetLines reads it when that map loads); g — the file it fits (grid\n// x0, y0, cols, rows and players' stretch count); n — its lines. Numbers only, as cs2-sheet-fix.js.\nexport default ${JSON.stringify(all, null, 0).replace(/\},"/g, '},\n"')};\n`);
console.log('wrote ' + path.relative(repo, out) + ' (' + Object.entries(all).map(([k, v]) => k + ' ' + v.n + ' lines').join('; ') + ')');
