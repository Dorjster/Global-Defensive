// Night Defuse: the eight CS2 maps' lamps → dist/gd-night-lamps.js (a small numeric table — Hammer positions, colour,
// range, strength — derived from the maps' entity lumps; no Valve data is copied).
// Input: a JSON of the maps' light entities, { <id>: { light_omni2: [...], light_barn: [...], light_rect: [...] } } with
// each entity's keys as the entity lump has them (Source2Viewer-CLI → export/<id>/ents.txt → the research tool's
// cs2-lights.json). Usage: node tools/maps/night-lamps.mjs <cs2-lights.json> [out.js]
// Kept: enabled lights that light the world (directlight 1 baked, 2 / 3 mixed / dynamic — 0 is a bounce-only fill).
// Colour: the colour temperature when colormode is 1, else its colour (sRGB → linear), brightest channel 1. Strength:
// √(lumens / 400) held to 0.25 … 1.5 (CS2's lumens: 20 for a candle-like omni, 350–1200 for room lights).
import fs from 'node:fs';
import { kelvinRGB } from '../../dist/gd-night.js';
const src = process.argv[2], out = process.argv[3] || new URL('../../dist/gd-night-lamps.js', import.meta.url).pathname;
if (!src) { console.error('usage: node tools/maps/night-lamps.mjs <cs2-lights.json> [out.js]'); process.exit(1); }
const A = JSON.parse(fs.readFileSync(src, 'utf8')), num = s => (String(s ?? '').match(/-?[\d.]+(?:e-?\d+)?/g) || []).map(Number);
const lin = v => { const s = Math.max(0, Math.min(255, v)) / 255; return s <= .04045 ? s / 12.92 : Math.pow((s + .055) / 1.055, 2.4); };
const r2 = v => Math.round(v * 100) / 100, table = {};
for (const id of Object.keys(A).sort()) { const L = [];
  for (const c of ['light_omni2', 'light_barn', 'light_rect']) for (const e of A[id][c] || []) {
    if (e.enabled === 'false' || String(e.directlight) === '0') continue; const o = num(e.origin); if (o.length !== 3 || !o.every(Number.isFinite)) continue;
    let rgb = String(e.colormode) === '1' ? kelvinRGB(+e.colortemperature) : num(e.color).slice(0, 3).map(lin); if (rgb.length !== 3) rgb = [1, 1, 1];
    const m = Math.max(...rgb) || 1; rgb = rgb.map(v => v / m);
    const lm = +e.brightness_lumens, k = Number.isFinite(lm) && lm > 0 ? Math.max(.25, Math.min(1.5, Math.sqrt(lm / 400))) : .6, range = Math.max(64, Math.min(1500, +e.range || 300));
    L.push(Math.round(o[0]), Math.round(o[1]), Math.round(o[2]), r2(rgb[0]), r2(rgb[1]), r2(rgb[2]), Math.round(range), r2(k)); }
  table[id] = L; console.log(id, L.length / 8, 'lamps'); }
const body = Object.entries(table).map(([id, L]) => `  ${id}: [${L.join(',')}]`).join(',\n');
fs.writeFileSync(out, `// Night Defuse: each CS2 map's lamps (its light_omni2 / light_barn / light_rect entities) — 8 numbers a lamp: Hammer x, y, z,
// linear colour r, g, b (brightest 1), range (Hammer units), strength. Made by tools/maps/night-lamps.mjs; read by gd-night.js.
export const NIGHT_LAMPS = {\n${body}\n};\n`);
console.log('written', out);
