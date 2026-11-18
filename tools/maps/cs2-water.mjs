#!/usr/bin/env node
// CS2's water volumes (b13 water): every func_water of a map (its ents.txt), its brush model's collision (the .vmdl in
// the map's own .vpk, decompiled with Source 2 Viewer into ~/CS2-extract/export/<map>/water/), as boxes on a 16-unit
// grid: [minX, minY, bottom, maxX, maxY, top] in Hammer units — the water's surface is each box's top. Measurements
// only (as cs2-pane-rects.js): nothing of Valve's files goes into the repo, the numbers say where the water lies.
//   node tools/maps/cs2-water.mjs [map …]        (default: the eight maps) → dist/cs-maps/cs2-water.js
// A vertical line through each cell's middle meets the volume's faces: going up, a face turned down enters it, a face
// turned up leaves it (a winding count: CS2's volumes are unions of convex pieces that overlap); the stretches inside
// are the water there. Cells side by side with the same stretch merge into one box.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs'; import path from 'node:path'; import os from 'node:os';
import { fileURLToPath } from 'node:url'; import { execFileSync } from 'node:child_process';
const repo = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..'), CS2 = path.join(os.homedir(), 'CS2-extract');
const S2V = path.join(CS2, 'tools', 's2v', 'Source2Viewer-CLI'), CELL = 16;
const maps = process.argv.slice(2).length ? process.argv.slice(2) : ['ancient', 'anubis', 'cache', 'dust2', 'inferno', 'mirage', 'nuke', 'overpass'];
const vec3 = s => (String(s || '').match(/-?[\d.]+(e-?\d+)?/g) || []).slice(0, 3).map(Number);
function readEnts(file) { return readFileSync(file, 'utf8').split(/\n====\d+====\n/).map(b => { const kv = {}; for (const line of b.split('\n')) { const m = /^(\S+)\s+(.*)$/.exec(line.trim()); if (m && !(m[1] in kv)) kv[m[1]] = m[2].trim().replace(/^"(.*)"$/, '$1'); } return kv; }).filter(e => e.classname); }
// A GLB's triangles (all meshes), as a flat soup [x y z ×3 …] moved by `o`.
function soupOf(file, o) {
  const b = readFileSync(file), n = b.readUInt32LE(12), g = JSON.parse(b.subarray(20, 20 + n).toString()), bin = b.subarray(20 + n + 8), out = [];
  const acc = i => { const a = g.accessors[i], v = g.bufferViews[a.bufferView], off = (v.byteOffset || 0) + (a.byteOffset || 0), k = { SCALAR: 1, VEC3: 3 }[a.type], f = a.componentType, r = new Float64Array(a.count * k);
    for (let j = 0; j < a.count * k; j++) r[j] = f === 5126 ? bin.readFloatLE(off + j * 4) : f === 5125 ? bin.readUInt32LE(off + j * 4) : bin.readUInt16LE(off + j * 2); return r; };
  for (const m of g.meshes) for (const p of m.primitives) { const P = acc(p.attributes.POSITION), I = p.indices != null ? acc(p.indices) : Float64Array.from({ length: P.length / 3 }, (_, i) => i);
    for (let t = 0; t < I.length; t++) out.push(P[I[t] * 3] + o[0], P[I[t] * 3 + 1] + o[1], P[I[t] * 3 + 2] + o[2]); }
  return out; }
function volumesOf(id) {
  const dir = path.join(CS2, 'export', id), entsFile = path.join(dir, 'ents.txt'); if (!existsSync(entsFile)) { console.log(`${id}: no export (${entsFile})`); return null; }
  const W = readEnts(entsFile).filter(e => e.classname === 'func_water' && /\.vmdl/.test(e.model || '')), seen = new Set(), boxes = [];
  for (const e of W) { const rel = /resource_name:"?([^"]+\.vmdl)/.exec(e.model)?.[1] || e.model.replace(/^.*?"|"$/g, ''), name = path.basename(rel, '.vmdl'), o = vec3(e.origin), key = name + '@' + o.join(',');
    if (seen.has(key)) continue; seen.add(key);   // (Ancient lists one twice)
    const cache = path.join(dir, 'water'), glb = path.join(cache, name + '_physics.glb'); mkdirSync(cache, { recursive: true });
    if (!existsSync(glb)) execFileSync(S2V, ['-i', path.join(CS2, 'game', 'game', 'csgo', 'maps', 'de_' + id + '.vpk'), '-f', rel + '_c', '-o', path.join(cache, name), '-d', '--gltf_export_format', 'glb'], { stdio: 'ignore' });
    if (!existsSync(glb)) { console.log(`  ${id} ${name}: no collision`); continue; }
    const T = soupOf(glb, o), nt = T.length / 9; let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < T.length; i += 3) { x0 = Math.min(x0, T[i]); x1 = Math.max(x1, T[i]); y0 = Math.min(y0, T[i + 1]); y1 = Math.max(y1, T[i + 1]); }
    const c0 = Math.floor(x0 / CELL), r0 = Math.floor(y0 / CELL), cols = Math.ceil(x1 / CELL) - c0, rows = Math.ceil(y1 / CELL) - r0, cell = new Array(cols * rows).fill(null);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const px = (c0 + c + .5) * CELL, py = (r0 + r + .5) * CELL, hits = [];
      for (let t = 0; t < nt; t++) { const k = t * 9, ax = T[k], ay = T[k + 1], bx = T[k + 3], by = T[k + 4], cx = T[k + 6], cy = T[k + 7], d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy); if (Math.abs(d) < 1e-9) continue;
        const u = ((by - cy) * (px - cx) + (cx - bx) * (py - cy)) / d, v = ((cy - ay) * (px - cx) + (ax - cx) * (py - cy)) / d, w = 1 - u - v; if (u < -1e-6 || v < -1e-6 || w < -1e-6) continue;
        const nz = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax); hits.push([u * T[k + 2] + v * T[k + 5] + w * T[k + 8], nz > 0 ? -1 : 1]); }   // (a face turned up leaves the volume going up)
      hits.sort((p, q) => p[0] - q[0]); let wind = 0, lo = null; const sp = [];
      for (const [z, s] of hits) { const was = wind; wind += s; if (was <= 0 && wind > 0) lo = z; else if (was > 0 && wind <= 0 && lo !== null) { if (z - lo > .01) sp.push([lo, z]); lo = null; } }
      // (touching stretches join: a sheet on its volume — Anubis' pools, the canal's lip)
      const m = []; for (const s of sp) { const l = m[m.length - 1]; if (l && s[0] <= l[1] + .5) l[1] = Math.max(l[1], s[1]); else m.push([...s]); }
      if (m.length) cell[r * cols + c] = m.map(s => [Math.round(s[0] * 2) / 2, Math.round(s[1] * 2) / 2]); }
    // Merge: runs along x of cells with the same stretches, then runs of the same run along y.
    const same = (a, b) => a && b && a.length === b.length && a.every((s, i) => s[0] === b[i][0] && s[1] === b[i][1]), open = new Map();
    const close = k => { const q = open.get(k); open.delete(k); for (const s of q.sp) boxes.push([q.x0, q.y0, s[0], q.x1, q.y1, s[1]]); };
    for (let r = 0; r <= rows; r++) { const runs = new Map();
      if (r < rows) for (let c = 0; c < cols; ) { const s = cell[r * cols + c]; if (!s) { c++; continue; } let e = c + 1; while (e < cols && same(cell[r * cols + e], s)) e++; runs.set(c + ':' + e + ':' + JSON.stringify(s), { c, e, s }); c = e; }
      for (const k of [...open.keys()]) if (!runs.has(k)) close(k); else open.get(k).y1 = (r0 + r + 1) * CELL;
      for (const [k, q] of runs) if (!open.has(k)) open.set(k, { x0: (c0 + q.c) * CELL, x1: (c0 + q.e) * CELL, y0: (r0 + r) * CELL, y1: (r0 + r + 1) * CELL, sp: q.s }); }
    console.log(`  ${id} ${name}: ${nt} faces, ${cols}×${rows} cells`); }
  return boxes; }
const out = {}; for (const id of maps) { const b = volumesOf(id); if (b) { out[id] = b; console.log(`${id}: ${b.length} water boxes${b.length ? `, surfaces ${[...new Set(b.map(x => x[5]))].join(' ')}` : ''}`); } }
const file = path.join(repo, 'dist', 'cs-maps', 'cs2-water.js');
const body = Object.entries(out).filter(([, b]) => b.length).map(([id, b]) => `  ${id}: [\n${b.map(x => '    [' + x.join(',') + '],').join('\n')}\n  ],`).join('\n');
writeFileSync(file, `// CS2's water (b13 water): each map's func_water volumes as boxes on a 16-unit grid, [minX, minY, bottom, maxX, maxY, top]
// in Hammer units, the water's surface at the top (tools/maps/cs2-water.mjs, measured from the user's own CS2 export:
// the volumes' own collision). Dust II, Mirage, Cache and Overpass have none (b15 water scan of the
// user's install: no func_water in their entities, no "water" surface in their physics; Overpass' canal is CS2's "wet",
// "wet_mud" and "mud" ground — footsteps, not water — and its and Mirage's puddles are urban_puddle01a / puddle_sheet_001
// render meshes with no collision: CS2 has no water there to wade in). Read
// by dist/gd-water.js. Measurements only, as cs2-pane-rects.js.
export default {
${body}
};
`);
console.log('→ ' + file);
