#!/usr/bin/env node
// CS2's full material set on the third-person agents (b12 AGENTS), from the Source2Viewer exports on this computer into
// the installed agent files (user-assets/agents/cs2_ct.glb, cs2_t.glb — local only, never committed: tests/no-valve-data.mjs).
//
// The agents were built (CS2-extract build/agent_body.py) with the colour map at 2048 and the normal map at 1024 only,
// every material at one roughness (0.75) and no ambient occlusion — flat, plastic-looking bodies next to CS2's. CS2's
// csgo_character materials (the vmat in Source2Viewer's glb extras) carry per-pixel maps for all of it:
//   · g_tNormal — the normal (RGB) at full size (2048 here, was 1024), its alpha the roughness;
//   · roughness = that alpha with the vmat's g_vRoughnessAdjustBrightnessContrast ((r − .5) · contrast + .5 + brightness,
//     clamped to .04–1) — the same rule as tools/import-cs2-sleeves.mjs. A normal map whose alpha is empty (SAS's body:
//     F_ANISOTROPIC_GLOSS keeps its gloss elsewhere) keeps the material's present roughness;
//   · g_tAmbientOcclusion — the baked occlusion (R of the ORM map);
//   · g_tMetalness — metalness (its G channel as Source2Viewer writes it: the lenses' constant 1 is G 255), 0 on a
//     F_CLOTH_SHADING material (there the map is the cloth mask, not metal — as import-cs2-sleeves.mjs).
// Written as one ORM picture per material (glTF's occlusion + metallicRoughness, R = AO, G = roughness, B = metal) at half
// the normal map's size; three.js reads it as aoMap / roughnessMap / metalnessMap. Colour space: colour stays sRGB, the
// normal and ORM are data (GLTFLoader: linear). The game fits every one of these pictures to Settings → Texture quality
// and the preset's cap at load (cs2-agents.js fitTextures: Low ≤ 1024, Very Low ≤ 512), so Low stays as cheap as before.
// Meshes, skeleton, UVs and colour maps are untouched (byte for byte). The files replaced are first copied to
// <assets>/agents.bak-<stamp>/.
//
//   node tools/upgrade-cs2-agent-textures.mjs --assets "<app>/assets" [--export ~/CS2-extract/export/agents] [--dry]
// Next in the agent chain: tools/bake-cs2-agent-eyes.mjs (iris + pupil painted into the T head's colour map).
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync, copyFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { readPNG, writePNG, shrink, resample } from './cs2-sleeves/png.mjs';

const arg = (k, d = null) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const ASSETS = arg('--assets', 'user-assets'), EXPORT = arg('--export', path.join(os.homedir(), 'CS2-extract/export/agents')), DRY = process.argv.includes('--dry');
const stamp = () => new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);

export function readGLB(buf) { const n = buf.readUInt32LE(12), J = JSON.parse(buf.toString('utf8', 20, 20 + n)), bin = buf.subarray(20 + n + 8, 20 + n + 8 + buf.readUInt32LE(20 + n)); return { J, bin }; }
export function writeGLB(J, views) {   // views: Buffer per bufferView (same order) → laid out again, 4-byte aligned
  const parts = []; let len = 0; J.bufferViews.forEach((v, i) => { while (len % 4) { parts.push(Buffer.alloc(1)); len++; } v.byteOffset = len; v.byteLength = views[i].length; parts.push(views[i]); len += views[i].length; });
  while (len % 4) { parts.push(Buffer.alloc(1)); len++; } const bin = Buffer.concat(parts); J.buffers = [{ byteLength: bin.length }];
  let js = Buffer.from(JSON.stringify(J)); if (js.length % 4) js = Buffer.concat([js, Buffer.alloc(4 - js.length % 4, 0x20)]);
  const h = Buffer.alloc(12); h.writeUInt32LE(0x46546c67, 0); h.writeUInt32LE(2, 4); h.writeUInt32LE(12 + 8 + js.length + 8 + bin.length, 8);
  const c = (b, t) => { const x = Buffer.alloc(8); x.writeUInt32LE(b.length, 0); x.writeUInt32LE(t, 4); return x; };
  return Buffer.concat([h, c(js, 0x4e4f534a), js, c(bin, 0x004e4942), bin]);
}
// Roughness of one normal-map alpha byte under the vmat's brightness / contrast (import-cs2-sleeves.mjs's rule).
export const roughOf = (a, bc = [0, 1]) => Math.min(1, Math.max(.04, (a / 255 - .5) * bc[1] + .5 + bc[0]));
// One material's ORM (RGBA, the normal's size): R = AO, G = roughness, B = metal; → { orm, roughMean, roughFrom }.
export function buildORM(nor, ao, met, bc, fallbackRough) {
  const n = nor.w * nor.h, orm = { w: nor.w, h: nor.h, data: new Uint8Array(n * 4) }; let amax = 0; for (let q = 0; q < n; q++) amax = Math.max(amax, nor.data[q * 4 + 3]);
  const fromAlpha = amax >= 8; let rs = 0;
  for (let q = 0; q < n; q++) { const r = fromAlpha ? roughOf(nor.data[q * 4 + 3], bc) : fallbackRough; rs += r; orm.data[q * 4] = ao ? ao.data[q * 4] : 255; orm.data[q * 4 + 1] = Math.round(r * 255); orm.data[q * 4 + 2] = met ? met.data[q * 4 + 1] : 0; orm.data[q * 4 + 3] = 255; }
  return { orm, roughMean: Math.round(rs / n * 1e3) / 1e3, roughFrom: fromAlpha ? 'normal alpha' : 'material constant' };
}
const toJPEG = (img, tmp, q = 92) => { const a = path.join(tmp, 'x.png'), b = path.join(tmp, 'x.jpg'); writeFileSync(a, writePNG(img.w, img.h, img.data, 3)); execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', String(q), a, '--out', b], { stdio: 'ignore' }); return readFileSync(b); };

// Every vmat Source2Viewer exported (its glbs' material extras) by material name.
function vmats(dir) { const m = new Map(); for (const f of readdirSync(dir).filter(f => f.endsWith('.glb'))) { let G; try { G = readGLB(readFileSync(path.join(dir, f))); } catch { continue; }
    for (const M of G.J.materials || []) { const v = M.extras?.vmat; if (!v?.Name) continue; const k = v.Name.split('/').pop().replace(/\.vmat$/, ''); if (!m.has(k)) m.set(k, v); } } return m; }

export function upgrade(glb, V, dir, tmp, log = console.log) {
  const G = readGLB(glb), J = G.J, views = J.bufferViews.map(v => Buffer.from(G.bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength))), report = [];
  const pic = (v, k) => { const f = v.TextureParams?.[k] && path.join(dir, v.TextureParams[k].replace(/\.vtex$/, '.png')); return f && existsSync(f) ? readPNG(readFileSync(f)) : null; };
  const addImage = (buf, mime, name) => { views.push(buf); J.bufferViews.push({ buffer: 0, byteOffset: 0, byteLength: buf.length }); J.images.push({ bufferView: J.bufferViews.length - 1, mimeType: mime, name }); J.textures.push({ source: J.images.length - 1, ...(J.textures[0]?.sampler !== undefined ? { sampler: J.textures[0].sampler } : {}) }); return J.textures.length - 1; };
  for (const M of J.materials) { const v = V.get(M.name); if (!v) { report.push({ material: M.name, skipped: 'no vmat exported' }); continue; }
    if (M.extras?.gdUpgrade) { report.push({ material: M.name, skipped: 'already upgraded' }); continue; }
    const nor = pic(v, 'g_tNormal'); if (!nor) { report.push({ material: M.name, skipped: 'no normal map' }); continue; }
    const cloth = !!v.IntParams?.F_CLOTH_SHADING, aoP = pic(v, 'g_tAmbientOcclusion'), metP = cloth ? null : pic(v, 'g_tMetalness');
    const bc = v.VectorParams?.g_vRoughnessAdjustBrightnessContrast || [0, 1, 0, 0], pbr = M.pbrMetallicRoughness ||= {};
    const { orm, roughMean, roughFrom } = buildORM(nor, aoP && resample(aoP, nor.w, nor.h), metP && resample(metP, nor.w, nor.h), bc, pbr.roughnessFactor ?? .75);
    const S = Math.min(2048, Math.max(nor.w, nor.h)), k = S / Math.max(nor.w, nor.h), nW = Math.round(nor.w * k), nH = Math.round(nor.h * k);
    const nImg = nW === nor.w ? nor : shrink(nor, nW, nH), ormImg = shrink(orm, Math.max(4, nImg.w >> 1), Math.max(4, nImg.h >> 1));
    const nT = addImage(toJPEG(nImg, tmp), 'image/jpeg', M.name + '_normal'), oT = addImage(toJPEG(ormImg, tmp, 95), 'image/jpeg', M.name + '_orm');
    M.normalTexture = { index: nT }; M.occlusionTexture = { index: oT }; pbr.metallicRoughnessTexture = { index: oT }; pbr.metallicFactor = 1; pbr.roughnessFactor = 1;
    M.extras = { ...(M.extras || {}), gdUpgrade: 'tools/upgrade-cs2-agent-textures.mjs', vmat: v.Name, cloth, roughMean, roughFrom, normalSize: [nImg.w, nImg.h], ormSize: [ormImg.w, ormImg.h] };
    report.push({ material: M.name, normal: `${nImg.w}x${nImg.h}`, orm: `${ormImg.w}x${ormImg.h}`, roughMean, roughFrom, ao: !!aoP, metal: !!metP, cloth }); }
  // drop the pictures no material uses any more (the old 1024 normals)
  const used = new Set(); for (const M of J.materials) { for (const t of [M.pbrMetallicRoughness?.baseColorTexture, M.pbrMetallicRoughness?.metallicRoughnessTexture, M.normalTexture, M.occlusionTexture, M.emissiveTexture]) if (t) used.add(t.index); }
  const keepT = J.textures.map((_, i) => used.has(i)), tMap = []; let nt = 0; keepT.forEach((k, i) => { if (k) tMap[i] = nt++; });
  const keepI = new Set(J.textures.filter((_, i) => keepT[i]).map(t => t.source)), iMap = []; let ni = 0; J.images.forEach((_, i) => { if (keepI.has(i)) iMap[i] = ni++; });
  const keepV = new Set(); J.bufferViews.forEach((_, i) => keepV.add(i)); J.images.forEach((im, i) => { if (!keepI.has(i)) keepV.delete(im.bufferView); });
  const vMap = []; let nv = 0; J.bufferViews.forEach((_, i) => { if (keepV.has(i)) vMap[i] = nv++; });
  for (const a of J.accessors || []) if (a.bufferView !== undefined) a.bufferView = vMap[a.bufferView];
  J.images = J.images.filter((_, i) => keepI.has(i)).map(im => ({ ...im, bufferView: vMap[im.bufferView] })); J.textures = J.textures.filter((_, i) => keepT[i]).map(t => ({ ...t, source: iMap[t.source] }));
  for (const M of J.materials) for (const t of [M.pbrMetallicRoughness?.baseColorTexture, M.pbrMetallicRoughness?.metallicRoughnessTexture, M.normalTexture, M.occlusionTexture, M.emissiveTexture]) if (t) t.index = tMap[t.index];
  const outViews = views.filter((_, i) => keepV.has(i)); J.bufferViews = J.bufferViews.filter((_, i) => keepV.has(i));
  J.asset = { ...J.asset, generator: (J.asset?.generator || '') + ' + upgrade-cs2-agent-textures' };
  return { glb: writeGLB(J, outViews), report };
}

async function main() {
  const man = JSON.parse(readFileSync(path.join(ASSETS, 'manifest.json'), 'utf8')), agents = man.models?.agents || {}; if (!Object.keys(agents).length) throw Error('no agents in ' + ASSETS);
  if (!existsSync(EXPORT)) throw Error('no Source2Viewer exports at ' + EXPORT); const V = vmats(EXPORT), tmp = mkdtempSync(path.join(os.tmpdir(), 'gd-agtex-')), out = {};
  try { for (const [side, a] of Object.entries(agents)) { const f = path.join(ASSETS, a.file), src = readFileSync(f), { glb, report } = upgrade(src, V, EXPORT, tmp); out[side] = { file: a.file, before: src.length, after: glb.length, report }; if (!DRY) out[side].buf = glb; } }
  finally { rmSync(tmp, { recursive: true, force: true }); }
  if (!DRY) { const bak = path.join(ASSETS, 'agents.bak-' + stamp()); mkdirSync(bak, { recursive: true });
    for (const s of Object.values(out)) { copyFileSync(path.join(ASSETS, s.file), path.join(bak, path.basename(s.file))); }
    for (const s of Object.values(out)) { writeFileSync(path.join(ASSETS, s.file), s.buf); delete s.buf; } out.backup = bak; }
  console.log(JSON.stringify(out, null, 1));
}
if (import.meta.url === `file://${process.argv[1]}`) main().catch(e => { console.error(e.message); process.exit(1); });
