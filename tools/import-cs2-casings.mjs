#!/usr/bin/env node
// 1.9.2 ITEM 15 ("muzzle flash, shell ejection and tracers" as CS2): CS2's own shell casing models for the ejected shells.
// dist/gd-gunfx.js drew every case as a brass box. CS2's eject effects (particles/weapons/cs_weapon_fx/
// weapon_shell_casing_*.vpcf) draw a model each — C_OP_RenderModels' model, which tools/import-cs2-gunfx.mjs already
// wrote into gunfx.json (shell.<effect>.model: glock_casing for 9 mm, ak47_casing for rifles, xm1014_casing for
// shotguns). This tool exports each of those .vmdl_c from pak01_dir.vpk with Source 2 Viewer (glb with its material),
// takes its first mesh's triangles (the 'high' LOD: 572–1116 triangles), turns metres into Hammer units, and bakes its
// colour picture into vertex colours (sampled at each vertex's UV: the shotgun shell's red hull and brass head, the brass
// cases' tone) so the game draws them in ONE instanced draw per model with a plain material — no texture, no new shader
// kind. Writes <assets>/gunfx/casings.json { version, models: { <vmdl path>: { pos, nrm, col, idx, len } } } (pos in HU,
// long axis z; col 0–255 RGB) and lists it in the manifest as models.gunfx.casings.
// Back-up rule: the manifest is copied to manifest.bak-casings-<stamp>.json and re-read just before it is written; an
// older casings.json is moved to casings.bak-<stamp>.json. Valve's data stays in the app's data folder (never the repo).
//   node tools/import-cs2-casings.mjs [--plan] [--assets <dir>] [--cs2 <dir>] [--work <dir>]
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync, mkdirSync, copyFileSync, renameSync, readdirSync } from 'node:fs';
import os from 'node:os'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { readPng } from './cs2-blood/png.mjs';

export const M_TO_HU = 100 / 2.54;
// A glb's first mesh primitive → { pos, nrm, uv, idx } (typed arrays), and its base colour picture's bytes (or null).
export function glbMesh(buf) {
  const n = buf.readUInt32LE(12), j = JSON.parse(buf.subarray(20, 20 + n).toString('utf8')), bin = 20 + n + 8;
  const acc = i => { const a = j.accessors[i], bv = j.bufferViews[a.bufferView], off = bin + (bv.byteOffset || 0) + (a.byteOffset || 0), C = { 5126: Float32Array, 5123: Uint16Array, 5125: Uint32Array, 5121: Uint8Array }[a.componentType], k = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type];
    const stride = bv.byteStride || k * C.BYTES_PER_ELEMENT, out = new C(a.count * k), dv = new DataView(buf.buffer, buf.byteOffset); for (let e = 0; e < a.count; e++) for (let c = 0; c < k; c++) { const o = off + e * stride + c * C.BYTES_PER_ELEMENT; out[e * k + c] = C === Float32Array ? dv.getFloat32(o, true) : C === Uint16Array ? dv.getUint16(o, true) : C === Uint32Array ? dv.getUint32(o, true) : dv.getUint8(o); } return out; };
  const p = j.meshes[0].primitives[0], A = p.attributes, pos = acc(A.POSITION), mesh = { pos, nrm: A.NORMAL !== undefined ? acc(A.NORMAL) : null, uv: A.TEXCOORD_0 !== undefined ? acc(A.TEXCOORD_0) : null, idx: p.indices !== undefined ? acc(p.indices) : Uint32Array.from({ length: pos.length / 3 }, (_, i) => i) };
  const mat = p.material !== undefined ? j.materials[p.material] : null, tex = mat?.pbrMetallicRoughness?.baseColorTexture, im = tex ? j.images[j.textures[tex.index].source] : null;
  return { ...mesh, colorUri: im?.uri || null };
}
// Vertex colours from a picture (RGBA8 { width, height, data }) at each vertex's UV (glTF: v down); no picture → brass.
export function bakeColours(uv, count, img, brass = [200, 154, 70]) {
  const col = new Uint8Array(count * 3); for (let i = 0; i < count; i++) { if (!img || !uv) { col.set(brass, i * 3); continue; }
    const x = Math.min(img.width - 1, Math.max(0, Math.floor((uv[i * 2] - Math.floor(uv[i * 2])) * img.width))), y = Math.min(img.height - 1, Math.max(0, Math.floor((uv[i * 2 + 1] - Math.floor(uv[i * 2 + 1])) * img.height))), o = (y * img.width + x) * 4;
    col[i * 3] = img.data[o]; col[i * 3 + 1] = img.data[o + 1]; col[i * 3 + 2] = img.data[o + 2]; }
  return col;
}
// The game's record: positions in HU (×M_TO_HU), centred, long axis z; normals; colours; indices; its length (HU).
export function casingRecord(mesh, img) {
  const P = mesh.pos, n = P.length / 3, mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity]; for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], P[i * 3 + k]); mx[k] = Math.max(mx[k], P[i * 3 + k]); }
  const ext = [0, 1, 2].map(k => mx[k] - mn[k]), ax = ext.indexOf(Math.max(...ext)), order = ax === 2 ? [0, 1, 2] : ax === 0 ? [1, 2, 0] : [2, 0, 1], c = [0, 1, 2].map(k => (mn[k] + mx[k]) / 2);   // (the long axis made z)
  const r = a => Math.round(a * 1000) / 1000, pos = [], nrm = [];
  for (let i = 0; i < n; i++) for (const k of order) { pos.push(r((P[i * 3 + k] - c[k]) * M_TO_HU)); if (mesh.nrm) nrm.push(r(mesh.nrm[i * 3 + k])); }
  return { pos, nrm: mesh.nrm ? nrm : null, col: Array.from(bakeColours(mesh.uv, n, img)), idx: Array.from(mesh.idx), len: r(ext[ax] * M_TO_HU) };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const HERE = path.dirname(fileURLToPath(import.meta.url)), argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
  const APP = path.join(os.homedir(), 'Library', 'Application Support', 'Global Defensive', 'assets'), ASSETS = path.resolve(opt('--assets', existsSync(APP) ? APP : path.join(HERE, '..', 'user-assets')));
  const CS2 = path.resolve(opt('--cs2', path.join(os.homedir(), 'CS2-extract'))), WORK = path.resolve(opt('--work', path.join(os.tmpdir(), 'gd-cs2-casings'))), PLAN = argv.includes('--plan');
  const VPK = path.join(CS2, 'game', 'game', 'csgo', 'pak01_dir.vpk'), S2V = path.join(CS2, 'tools', 's2v', 'Source2Viewer-CLI');
  const man = JSON.parse(readFileSync(path.join(ASSETS, 'manifest.json'), 'utf8')), gf = man.models?.gunfx; if (!gf?.file) { console.error('import-cs2-casings: no gunfx import (run tools/import-cs2-gunfx.mjs first)'); process.exit(1); }
  const fx = JSON.parse(readFileSync(path.join(ASSETS, gf.file), 'utf8')), models = [...new Set(Object.values(fx.shell || {}).map(s => s.model).filter(Boolean))];
  console.log('casing models:', models.join(', ')); if (PLAN) process.exit(0);
  const out = { version: 1, made: new Date().toISOString(), models: {} };
  for (const m of models) { const d = path.join(WORK, path.basename(m, '.vmdl')); mkdirSync(d, { recursive: true }); const g = path.join(d, 'm.glb');
    if (!existsSync(g)) execFileSync(S2V, ['-i', VPK, '-f', m + '_c', '-o', g, '-d', '--gltf_export_format', 'glb', '--gltf_export_materials'], { stdio: 'pipe' });
    const mesh = glbMesh(readFileSync(g)), pngName = mesh.colorUri ? path.basename(decodeURIComponent(mesh.colorUri)) : readdirSync(d).find(f => /_color_.*\.png$/.test(f)), img = pngName && existsSync(path.join(d, pngName)) ? readPng(readFileSync(path.join(d, pngName))) : null;
    const rec = casingRecord(mesh, img); out.models[m] = rec; console.log(' ', m, `${rec.idx.length / 3} tris, ${rec.len} HU long, colour ${img ? pngName : 'brass (no picture)'}`); }
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15), dir = path.join(ASSETS, 'gunfx'), file = path.join(dir, 'casings.json');
  if (existsSync(file)) renameSync(file, path.join(dir, `casings.bak-${stamp}.json`)); writeFileSync(file, JSON.stringify(out));
  copyFileSync(path.join(ASSETS, 'manifest.json'), path.join(ASSETS, `manifest.bak-casings-${stamp}.json`));
  const m2 = JSON.parse(readFileSync(path.join(ASSETS, 'manifest.json'), 'utf8')); m2.models.gunfx = { ...m2.models.gunfx, casings: 'gunfx/casings.json' }; m2.hash = Math.random().toString(16).slice(2, 14);
  const tmp = path.join(ASSETS, 'manifest.json.tmp'); writeFileSync(tmp, JSON.stringify(m2, null, 1)); renameSync(tmp, path.join(ASSETS, 'manifest.json'));
  console.log('wrote', file, '— manifest kept as', `manifest.bak-casings-${stamp}.json`);
}
