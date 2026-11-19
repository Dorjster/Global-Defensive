#!/usr/bin/env node
// 1.9.2 ITEM 15 — CS2's PBR maps for every imported weapon that lacked them ("first- and third-person models use CS2's
// PBR materials: normal, roughness and metal maps").
// The audit (manifest models.weapons.*.maps, fp/cs2_<id>.glb materials, 2026-11-18): the 13 world models world_missing.py
// converted (Galil, SG 553, SSG 08, MAC-10, UMP-45, P90, MP5-SD, XM1014, Nova, M249, HE, flash, smoke) and the zip's
// Five-SeveN had no roughness / metal map at all (a flat metalness 0.3 / roughness 0.5 — the same in your hands: their
// first-person sets had none either); the Glock-18's and P250's world "ORM" pictures were one flat colour (254, 120, 199)
// and the Glock's and P250's had no normal map; the star knives' sets (Butterfly, Karambit, M9, Stiletto) had none.
// This tool reads CS2's own material for each (weapons/models/…/materials/<name>.vmat_c in pak01_dir.vpk, decompiled with
// Source 2 Viewer: csgo_weapon.vfx's TextureColor, TextureRoughness, TextureMetalness, TextureAmbientOcclusion and
// TextureNormal) and makes 2048 px JPEGs: the colour, a glTF ORM (red AO, green roughness, blue metalness — what three.js
// and weapon-models.js read) and the normal map. Then per model:
//   world (weapons/<id>.bin): its picture IS CS2's (mean difference ≤ MATCH on a 128 px copy) → the missing / flat ORM and
//     the missing normal are added; its UVs are CS2's (the UV coverage of the .bin and of the first-person set's CS2 mesh
//     overlap ≥ UV_SAME) but its picture is not (the P250's 16 px one-colour placeholder, the Five-SeveN's older tone) →
//     CS2's colour, ORM and normal replace them; other UVs and a CS2 mesh listed in MODELS (the Glock-18) → CS2's own mesh
//     (world_bin.py) with its maps, the hand point written to the manifest entry (`at`).
//   first person (fp/cs2_<id>.glb, CS2's own mesh): what its 'cs2_weapon' material lacks or holds as a placeholder goes
//     to manifest models.fpPbr.<id> = { color?, orm?, normal?, len } — the world model's files when they are CS2's now,
//     else its own weapons/<id>-fp-*.jpg; len is the set's colour picture's byte length, so a rebuilt set with other UVs
//     is never given them (fp-view.js fpPbr).
// Knives are not here: the star knives' sets take CS2's base colour + ORM from skins/base (fp-view.js knifeBase); the
// default knives' ORM is in their files and CS2's knife normal is its flat default.
// Back-up rule: every file it would replace is moved first to <assets>/weapons.bak-pbr-<stamp>/, the manifest copied to
// manifest.bak-pbr-<stamp>.json and re-read just before it is written. Valve's pictures stay in the app's data folder.
//   node tools/cs2-fp/weapon_pbr.mjs [ids…] [--plan] [--install] [--assets <dir>] [--cs2 <dir>] [--work <dir>]
// Needs macOS sips (JPEG in and out). Without --install it builds into --work and prints what it would install.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync, mkdirSync, copyFileSync, renameSync, readdirSync, rmSync } from 'node:fs';
import os from 'node:os'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { readPng, writePng } from '../cs2-blood/png.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url)), argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv.splice(i, 2)[1] : d; };
const APP = path.join(os.homedir(), 'Library', 'Application Support', 'Global Defensive', 'assets');
const ASSETS = path.resolve(opt('--assets', existsSync(APP) ? APP : path.join(HERE, '..', '..', 'user-assets'))), CS2 = path.resolve(opt('--cs2', path.join(os.homedir(), 'CS2-extract')));
const WORK = path.resolve(opt('--work', path.join(os.tmpdir(), 'gd-weapon-pbr'))), PLAN = argv.includes('--plan'), INSTALL = argv.includes('--install'), only = argv.filter(a => !a.startsWith('--'));
const VPK = path.join(CS2, 'game', 'game', 'csgo', 'pak01_dir.vpk'), S2V = path.join(CS2, 'tools', 's2v', 'Source2Viewer-CLI'), BPY = '/Applications/Blender.app/Contents/Resources/5.2/python/bin/python3.13';
export const SIZE = 2048, MATCH = 8;
// our id → CS2's material (weapons/models/<dir>/materials/<name>.vmat_c)
export const ITEMS = {
  galil: 'galilar/weapon_rif_galilar', sg553: 'sg556/weapon_rif_sg556', ssg08: 'ssg08/weapon_snip_ssg08', mac10: 'mac10/weapon_smg_mac10', ump45: 'ump45/weapon_smg_ump45',
  p90: 'p90/weapon_smg_p90', smg: 'mp5sd/weapon_smg_mp5sd', xm1014: 'xm1014/weapon_shot_xm1014', shotgun: 'nova/weapon_shot_nova', lmg: 'm249/weapon_mach_m249',
  fiveseven: 'fiveseven/weapon_pist_fiveseven', pistol: 'glock18/weapon_pist_glock', p250: 'p250/weapon_pist_p250',
  he: 'grenade/hegrenade/weapon_hegrenade', flash: 'grenade/flashbang/weapon_flashbang', smoke: 'grenade/smokegrenade/weapon_smokegrenade',
  // (export_missing.py's guns whose normal map came out one flat colour, 647 bytes: CS2's own normal map instead)
  // (the Tec-9: the zip's world model has its own UVs — a CS2 finish could not go on it, other players' and dropped Tec-9s
  // drew the built-in stand-in — and the first-person set wore that picture on CS2's mesh: MODELS swaps in CS2's own)
  tec9: 'tec9/weapon_pist_tec9',
  g3sg1: 'g3sg1/weapon_snip_g3sg1', mag7: 'mag7/weapon_shot_mag7', p2000: 'hkp2000/weapon_pist_hkp2000', revolver: 'revolver/weapon_pist_revolver', sawedoff: 'sawedoff/weapon_shot_sawedoff', scar20: 'scar20/weapon_snip_scar20', zeus: 'taser/weapon_pist_taser',
};   // (the star knives are not here: their sets take CS2's base colour + ORM from skins/base at load — fp-view.js knifeBase)
// A world model whose UVs are not CS2's (its picture cannot take CS2's maps): CS2's own mesh instead (the exported
// ~/CS2-extract/export/weapons/<glb>.glb through world_bin.py, Blender's Python) and where the hand holds it (file cm,
// written to the manifest entry's `at`, which weapon-models.js prefers to CS2_FIT): the Glock-18 — the zip's mesh had its
// own UVs and a 16 px one-colour picture. at: CS2's ag1_hand_r bind position (0, −2.13, 2.54) moved as the other CS2
// pistols' grips sit from theirs (USP-S +2.5 / −3.1, P250 +2.0 / −2.7 cm: the hand above the grip's base) [GD].
// The Tec-9 the same way (its grip below the trigger as the Glock's: CS2's trigger bone (0, 11.81, −19.88) moved by the
// Glock's trigger → hand point (−3.3, +4.0) cm) [GD].
export const MODELS = { pistol: { glb: 'weapon_pist_glock18', at: [0, 0.2, -0.4] }, tec9: { glb: 'weapon_pist_tec9', at: [0, 8.5, -15.9] } };
export const UV_SAME = 0.95;
// A model's UV layout as a 128² coverage mask (u right, v down as glTF; flipV for the .bin's V-flipped UVs). U: [u, v…],
// I: triangle indices or null (unindexed).
export function uvMask(U, I, flipV = false, G = 128) {
  const m = new Uint8Array(G * G), n = I ? I.length / 3 : U.length / 6, p = [[0, 0], [0, 0], [0, 0]], e = (a, b, x, y) => (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]);
  for (let t = 0; t < n; t++) { for (let k = 0; k < 3; k++) { const v = I ? I[t * 3 + k] : t * 3 + k; p[k][0] = U[v * 2] * G; p[k][1] = (flipV ? 1 - U[v * 2 + 1] : U[v * 2 + 1]) * G; }
    const x0 = Math.max(0, Math.floor(Math.min(p[0][0], p[1][0], p[2][0]))), x1 = Math.min(G - 1, Math.ceil(Math.max(p[0][0], p[1][0], p[2][0]))), y0 = Math.max(0, Math.floor(Math.min(p[0][1], p[1][1], p[2][1]))), y1 = Math.min(G - 1, Math.ceil(Math.max(p[0][1], p[1][1], p[2][1])));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const a = e(p[0], p[1], x + .5, y + .5), b = e(p[1], p[2], x + .5, y + .5), c = e(p[2], p[0], x + .5, y + .5); if ((a >= 0 && b >= 0 && c >= 0) || (a <= 0 && b <= 0 && c <= 0)) m[y * G + x] = 1; } }
  return m;
}
export const iou = (a, b) => { let i = 0, u = 0; for (let k = 0; k < a.length; k++) { if (a[k] && b[k]) i++; if (a[k] || b[k]) u++; } return u ? i / u : 0; };
// The .bin's UVs (weapon-models.js loadReal's layout: header, then positions, normals, uvs of its first part).
export function binUv(buf) { const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), hl = new DataView(ab).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(ab, 4, hl))), pt = head.parts[0], o = 4 + hl + pt.count * 24; return new Float32Array(ab.slice(o, o + pt.count * 8)); }
// A glb's 'cs2_weapon' primitives' UVs and indices (the set's mesh: CS2's own).
export function glbWeaponUv(buf) {
  const n = buf.readUInt32LE(12), j = JSON.parse(buf.subarray(20, 20 + n).toString('utf8')), bin = 20 + n + 8, mi = (j.materials || []).findIndex(m => m.name === 'cs2_weapon'); if (mi < 0) return null;
  const acc = i => { const a = j.accessors[i], bv = j.bufferViews[a.bufferView], off = bin + (bv.byteOffset || 0) + (a.byteOffset || 0), C = { 5126: Float32Array, 5123: Uint16Array, 5125: Uint32Array, 5121: Uint8Array }[a.componentType], k = { SCALAR: 1, VEC2: 2, VEC3: 3 }[a.type]; return new C(buf.buffer.slice(buf.byteOffset + off, buf.byteOffset + off + a.count * k * C.BYTES_PER_ELEMENT)); };
  const U = [], I = [], P = []; let base = 0; for (const m of j.meshes || []) for (const p of m.primitives) if (p.material === mi && p.attributes.TEXCOORD_0 !== undefined) { const u = acc(p.attributes.TEXCOORD_0), ix = p.indices !== undefined ? acc(p.indices) : Uint32Array.from({ length: u.length / 2 }, (_, k) => k); for (const v of u) U.push(v); for (const v of ix) I.push(v + base); if (p.attributes.POSITION !== undefined) for (const v of acc(p.attributes.POSITION)) P.push(v); base += u.length / 2; }
  return { U: Float32Array.from(U), I: Uint32Array.from(I), P: P.length === U.length / 2 * 3 ? Float32Array.from(P) : null };   // (P: for seamFit)
}

export const vmatPath = rel => { const p = rel.split('/'); return `weapons/models/${p.slice(0, -1).join('/')}/materials/${p.at(-1)}.vmat_c`; };
// The texture names a decompiled csgo_weapon .vmat lists (its "Layer0" keys) → { color, normal, rough, metal, ao } basenames.
export function vmatTextures(text) {
  const get = k => { const m = text.match(new RegExp(`"${k}"\\s+"([^"]+)"`)); return m ? path.basename(m[1]) : null; };
  return { color: get('TextureColor'), normal: get('TextureNormal'), rough: get('TextureRoughness'), metal: get('TextureMetalness'), ao: get('TextureAmbientOcclusion') };
}
// RGBA8 picture → T × T by box averaging (any size in: each output pixel averages the source pixels it covers).
export function boxResize(im, T, TH = T) {
  const out = new Uint8Array(T * TH * 4), fx = im.width / T, fy = im.height / TH;
  for (let y = 0; y < TH; y++) { const y0 = Math.floor(y * fy), y1 = Math.max(y0 + 1, Math.floor((y + 1) * fy));
    for (let x = 0; x < T; x++) { const x0 = Math.floor(x * fx), x1 = Math.max(x0 + 1, Math.floor((x + 1) * fx)); let r = 0, g = 0, b = 0, a = 0, c = 0;
      for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) { const i = (yy * im.width + xx) * 4; r += im.data[i]; g += im.data[i + 1]; b += im.data[i + 2]; a += im.data[i + 3]; c++; }
      const o = (y * T + x) * 4; out[o] = r / c; out[o + 1] = g / c; out[o + 2] = b / c; out[o + 3] = a / c; } }
  return { width: T, height: TH, data: out };
}
// glTF ORM from CS2's single-channel maps (their red channel; null → AO 255, roughness 128, metalness 0).
export function composeOrm(ao, rough, metal, T) {
  const out = new Uint8Array(T * T * 4); for (let i = 0; i < T * T; i++) { const o = i * 4; out[o] = ao ? ao.data[o] : 255; out[o + 1] = rough ? rough.data[o] : 128; out[o + 2] = metal ? metal.data[o] : 0; out[o + 3] = 255; }
  return { width: T, height: T, data: out };
}
export const opaque = im => { const d = new Uint8Array(im.data); for (let i = 3; i < d.length; i += 4) d[i] = 255; return { width: im.width, height: im.height, data: d }; };   // (CS2's normal PNGs carry alpha 0)
export const flipY = im => { const d = new Uint8Array(im.data.length), row = im.width * 4; for (let y = 0; y < im.height; y++) d.set(im.data.subarray(y * row, y * row + row), (im.height - 1 - y) * row); return { width: im.width, height: im.height, data: d }; };
// Mean absolute RGB difference of two same-size pictures (0–255).
export function meanDiff(a, b) { if (a.width !== b.width || a.height !== b.height) return Infinity; let s = 0; for (let i = 0; i < a.data.length; i += 4) s += Math.abs(a.data[i] - b.data[i]) + Math.abs(a.data[i + 1] - b.data[i + 1]) + Math.abs(a.data[i + 2] - b.data[i + 2]); return s / (a.data.length / 4 * 3); }
// Same layout? The correlation of two pictures' edge strength (luminance gradient magnitude) on 128 px copies: 1 for the same
// picture in another tone (the Five-SeveN's older colour), near 0 for another layout (the R8's installed picture).
export function layoutCorr(a, b) {
  const g = im => { const W = im.width, H = im.height, L = new Float32Array(W * H), out = new Float32Array(W * H); for (let i = 0; i < W * H; i++) L[i] = im.data[i * 4] * .3 + im.data[i * 4 + 1] * .59 + im.data[i * 4 + 2] * .11;
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; out[i] = Math.hypot(L[i + 1] - L[i - 1], L[i + W] - L[i - W]); } return out; };
  if (a.width !== b.width || a.height !== b.height) return 0; const A = g(a), B = g(b), n = A.length; let ma = 0, mb = 0; for (let i = 0; i < n; i++) { ma += A[i]; mb += B[i]; } ma /= n; mb /= n;
  let sab = 0, saa = 0, sbb = 0; for (let i = 0; i < n; i++) { const x = A[i] - ma, y = B[i] - mb; sab += x * y; saa += x * x; sbb += y * y; } return saa && sbb ? sab / Math.sqrt(saa * sbb) : 0;
}
export const LAYOUT_SAME = 0.6;
// Does a picture fit a mesh's UVs? (review of ITEM 15: the R8's installed picture is laid out for CS2's second UV set,
// TEXCOORD_1, while its mesh — world and first person — draws with the first, so it showed scrambled.) Every 3D vertex
// that two UV islands share (a seam) should sample about the same colour on both sides when the picture fits; on a picture
// laid out for other UVs the two sides differ as much as two random points do. Returns the mean seam difference over the
// mean difference to a random vertex (0 … ~1): CS2's own pictures on their meshes 0.1–0.5, a misfit ≈ 1. P: positions,
// U: uvs, I: triangle indices or null, im: RGBA8 picture, flipV: the .bin's V-flipped UVs.
export function seamFit(P, U, I, im, flipV = false) {
  const W = im.width, H = im.height, at = (v) => { let u = U[v * 2], w = U[v * 2 + 1]; if (flipV) w = 1 - w; u -= Math.floor(u); w -= Math.floor(w); return (Math.min(H - 1, w * H | 0) * W + Math.min(W - 1, u * W | 0)) * 4; };
  const d = (a, b) => Math.abs(im.data[a] - im.data[b]) + Math.abs(im.data[a + 1] - im.data[b + 1]) + Math.abs(im.data[a + 2] - im.data[b + 2]);
  const nV = P.length / 3, g = new Map(); for (let i = 0; i < nV; i++) { const k = P[i * 3].toFixed(4) + ',' + P[i * 3 + 1].toFixed(4) + ',' + P[i * 3 + 2].toFixed(4), a = g.get(k); if (!a) g.set(k, [i]); else if (a.length < 4) a.push(i); }
  let sd = 0, rd = 0, c = 0, seed = 1; const rnd = () => (seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff) / 0x80000000;
  for (const vs of g.values()) for (let k = 1; k < vs.length; k++) { const i = vs[0], j = vs[k]; if (Math.abs(U[i * 2] - U[j * 2]) + Math.abs(U[i * 2 + 1] - U[j * 2 + 1]) < 1e-4) continue; const a = at(i); sd += d(a, at(j)); rd += d(a, at(rnd() * nV | 0)); c++; }
  return c >= 50 && rd > 0 ? sd / rd : NaN;
}
export const SEAM_FIT = 0.6, SEAM_BAD = 0.85;
// The .bin's positions (its first part, as binUv).
export function binPos(buf) { const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), hl = new DataView(ab).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(ab, 4, hl))), pt = head.parts[0]; return new Float32Array(ab.slice(4 + hl, 4 + hl + pt.count * 12)); }
// One flat colour (a placeholder "ORM": the Glock's and P250's world pictures were all (254, 120, 199)).
export function isFlat(im) { for (let i = 4; i < im.data.length; i += 4) for (let k = 0; k < 3; k++) if (Math.abs(im.data[i + k] - im.data[k]) > 2) return false; return true; }
// A glb's 'cs2_weapon' material: { color, mr, normal } → { bytes, mime } | null (the set's own embedded pictures).
export function glbWeaponMaps(buf) {
  const n = buf.readUInt32LE(12), j = JSON.parse(buf.subarray(20, 20 + n).toString('utf8')), binAt = 20 + n + 8, m = (j.materials || []).find(x => x.name === 'cs2_weapon'); if (!m) return null;
  const img = t => { if (!t) return null; const im = j.images[j.textures[t.index].source], bv = j.bufferViews[im.bufferView]; return { bytes: buf.subarray(binAt + (bv.byteOffset || 0), binAt + (bv.byteOffset || 0) + bv.byteLength), mime: im.mimeType }; };
  const p = m.pbrMetallicRoughness || {}; return { color: img(p.baseColorTexture), mr: img(p.metallicRoughnessTexture), normal: img(m.normalTexture) };
}


if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();

async function main() {
  const man = JSON.parse(readFileSync(path.join(ASSETS, 'manifest.json'), 'utf8')), W = man.models?.weapons || {}, FPD = path.join(ASSETS, 'fp'), WD = path.join(ASSETS, 'weapons');
  const sips = (src, out, args) => execFileSync('/usr/bin/sips', [...args, src, '--out', out], { stdio: 'pipe' });
  const decode = (bytesOrFile, T) => { const i = path.join(WORK, `_i${process.pid}`), o = path.join(WORK, `_d${process.pid}.png`); if (typeof bytesOrFile !== 'string') writeFileSync(i, bytesOrFile); sips(typeof bytesOrFile === 'string' ? bytesOrFile : i, o, ['-s', 'format', 'png', ...(T ? ['-z', String(T), String(T)] : [])]); const im = readPng(readFileSync(o)); rmSync(o, { force: true }); rmSync(i, { force: true }); return im; };
  const toJpg = (im, out) => { const p = out.replace(/\.jpg$/, '.png'); writeFileSync(p, writePng(im)); sips(p, out, ['-s', 'format', 'jpeg', '-s', 'formatOptions', '90']); rmSync(p); return out; };
  mkdirSync(WORK, { recursive: true }); const stage = path.join(WORK, 'stage'); rmSync(stage, { recursive: true, force: true }); mkdirSync(stage, { recursive: true });
  const plan = [], fpPbr = {}, worldEdit = {}, put = (from, name) => { plan.push({ from, to: path.join(WD, name) }); return `weapons/${name}`; };
  for (const id of only.length ? only : Object.keys(ITEMS)) {
    if (!ITEMS[id]) { console.log(id, 'not in ITEMS: skipped'); continue; }
    const w = W[id], maps = w?.maps || [], glbFile = path.join(FPD, `cs2_${id}.glb`), glb = existsSync(glbFile) ? readFileSync(glbFile) : null, fp = glb ? glbWeaponMaps(glb) : null;
    const baseFile = path.join(WD, `${id}-main-base.jpg`), hasWorld = !!w && existsSync(baseFile), flat = f => existsSync(f) && isFlat(decode(f, 64));
    const wFlat = { base: hasWorld && flat(baseFile), orm: hasWorld && maps.includes('orm') && flat(path.join(WD, `${id}-main-orm.jpg`)), normal: hasWorld && maps.includes('normal') && flat(path.join(WD, `${id}-main-normal.jpg`)) };
    const fFlat = { color: !!fp?.color && isFlat(decode(fp.color.bytes, 64)), mr: !!fp?.mr && isFlat(decode(fp.mr.bytes, 64)), normal: !!fp?.normal && isFlat(decode(fp.normal.bytes, 64)) };
    // (swap: a world model MODELS replaces with CS2's own mesh that is still the zip's — every map present, but on other UVs)
    const swap = hasWorld && !!MODELS[id] && !/^CS2:/.test(w.from || '');
    const worldNeeds = hasWorld && (swap || wFlat.base || wFlat.orm || wFlat.normal || !maps.includes('orm') || !maps.includes('normal')), fpNeeds = !!fp?.color && (swap || fFlat.color || fFlat.mr || fFlat.normal || !fp.mr || !fp.normal);
    console.log(id, hasWorld ? `world [${maps}]${wFlat.base ? ' flat base' : ''}${wFlat.orm ? ' flat orm' : ''}${wFlat.normal ? ' flat normal' : ''}` : 'no world', fp ? `· fp ${fp.mr ? 'mr' : 'no mr'}${fFlat.mr ? ' (flat)' : ''} ${fp.normal ? 'normal' : 'no normal'}${fFlat.normal ? ' (flat)' : ''}${fFlat.color ? ' flat colour' : ''}` : '· no fp');
    if (!worldNeeds && !fpNeeds) { console.log('  has every map: kept'); continue; }
    const vm = vmatPath(ITEMS[id]); if (PLAN) { console.log('  ←', vm, MODELS[id] ? `+ CS2 mesh ${MODELS[id].glb}` : ''); continue; }
    const d = path.join(WORK, id); mkdirSync(d, { recursive: true }); const vf = path.join(d, 'm.vmat');
    if (!existsSync(vf)) execFileSync(S2V, ['-i', VPK, '-f', vm, '-o', vf, '-d'], { stdio: 'pipe', maxBuffer: 1 << 26 });
    const T = vmatTextures(readFileSync(vf, 'utf8')), memo = {}, pic = k => {   // (a picture without alpha shrunk to 2048 by sips first: reading CS2's 4096² PNGs in JS is the slow part)
      if (k in memo) return memo[k]; const f = T[k] && path.join(d, T[k]); if (!f || !existsSync(f)) return memo[k] = null;
      const spp = +(execFileSync('/usr/bin/sips', ['-g', 'samplesPerPixel', '-g', 'pixelWidth', f], { encoding: 'utf8' }).match(/samplesPerPixel: (\d+)/)?.[1] || 4), small = path.join(d, `_${k}_${SIZE}.png`);
      if (spp <= 3) { if (!existsSync(small)) sips(f, small, ['-z', String(SIZE), String(SIZE)]); return memo[k] = readPng(readFileSync(small)); }
      return memo[k] = readPng(readFileSync(f)); }, col = pic('color');
    if (!col) { console.log('  no colour picture in', vm, ': skipped'); continue; }
    const cs2 = { c128: boxResize(col, 128) }; let built = null;
    const maps2048 = () => built ??= { color: toJpg(opaque(boxResize(col, SIZE)), path.join(d, 'color.jpg')), orm: toJpg(composeOrm(pic('ao') && boxResize(pic('ao'), SIZE), pic('rough') && boxResize(pic('rough'), SIZE), pic('metal') && boxResize(pic('metal'), SIZE), SIZE), path.join(d, 'orm.jpg')), normal: pic('normal') ? toJpg(opaque(boxResize(pic('normal'), SIZE)), path.join(d, 'normal.jpg')) : null };
    if (!pic('rough')) console.log('  (CS2 lists no roughness map: the ORM keeps roughness 0.5)');
    const fpSame = !!fp?.color && !fFlat.color && meanDiff(cs2.c128, decode(fp.color.bytes, 128)) <= MATCH;
    const fpUv = glb ? glbWeaponUv(glb) : null;
    // ── world ──
    let worldCs2 = false;   // (after this: the world model's base, ORM and normal are CS2's own pictures on CS2's UVs)
    if (hasWorld) {
      const base128 = wFlat.base ? null : decode(baseFile, 128), same = !!base128 && meanDiff(cs2.c128, base128) <= MATCH;
      // (CS2's colour on this model's UVs: the .bin's UVs are the set's CS2 mesh's, and the picture it shows now — or the set's, when the world one is a placeholder — has CS2's layout)
      const binBuf = readFileSync(path.join(WD, `${id}.bin`)), binU = binUv(binBuf), binP = binPos(binBuf);
      // (review: a picture that does not fit its own mesh's UVs while CS2's colour does — the R8's — is replaced, whatever its layout says)
      const fitNow = wFlat.base ? NaN : seamFit(binP, binU, null, decode(baseFile, 512), true), fitCs2 = seamFit(binP, binU, null, boxResize(col, 512), true), misfit = fitNow > SEAM_BAD && fitCs2 < SEAM_FIT;
      if (Number.isFinite(fitNow)) console.log(`  world seam fit: its picture ${fitNow.toFixed(2)}, CS2's colour ${fitCs2.toFixed(2)}${misfit ? ' — its picture does not fit its UVs: CS2\'s instead' : ''}`);
      const ref = base128 || (fp?.color && !fFlat.color ? decode(fp.color.bytes, 128) : null), uvOk = same || (!!fpUv && !!ref && iou(uvMask(binU, null, true), uvMask(fpUv.U, fpUv.I)) >= UV_SAME && (layoutCorr(cs2.c128, ref) >= LAYOUT_SAME || misfit));
      const m = maps2048(), e = worldEdit[id] = { maps: [...maps] };
      if (same) { if (!maps.includes('orm') || wFlat.orm) { put(m.orm, `${id}-main-orm.jpg`); e.maps.push('orm'); } if ((!maps.includes('normal') || wFlat.normal) && m.normal) { put(m.normal, `${id}-main-normal.jpg`); e.maps.push('normal'); } worldCs2 = true; console.log('  world: CS2\'s picture already — maps added'); }
      else if (uvOk) { const c = fpSame ? (writeFileSync(path.join(d, 'fpcolor.jpg'), fp.color.bytes), path.join(d, 'fpcolor.jpg')) : m.color; put(c, `${id}-main-base.jpg`); put(m.orm, `${id}-main-orm.jpg`); e.maps.push('orm'); if (m.normal) { put(m.normal, `${id}-main-normal.jpg`); e.maps.push('normal'); } worldCs2 = true; console.log(`  world: CS2's UVs, another picture (${wFlat.base ? 'a flat placeholder' : 'not CS2\'s'}) — CS2's colour${fpSame ? ' (the set\'s own bytes)' : ''}, ORM and normal`); }
      else if (MODELS[id]) { const M = MODELS[id], src = path.join(CS2, 'export', 'weapons', `${M.glb}.glb`), out = path.join(d, `${id}.bin`); if (!existsSync(src)) { console.log('  world: other UVs and no exported CS2 mesh', src, ': skipped'); delete worldEdit[id]; }
        else { const r = execFileSync(BPY, ['-I', path.join(HERE, 'world_bin.py'), src, id, out], { encoding: 'utf8' }), info = JSON.parse(r.trim().split('\n').at(-1)); put(out, `${id}.bin`); put(m.color, `${id}-main-base.jpg`); put(m.orm, `${id}-main-orm.jpg`); e.maps = ['base', 'orm']; if (m.normal) { put(m.normal, `${id}-main-normal.jpg`); e.maps.push('normal'); }
          Object.assign(e, { tris: info.tris, box: info.box, at: M.at, from: `CS2: ${M.glb}.vmdl (Steam depot, converted on this computer)` }); worldCs2 = true; console.log(`  world: other UVs — CS2's own mesh (${info.tris} tris) and its maps`); } }
      else { console.log('  world: other UVs, no CS2 mesh to swap in: skipped'); delete worldEdit[id]; }
    }
    // ── first person (the set's mesh is CS2's own) ──
    const fpMisfit = !!fp?.color && !!fpUv?.P && !fFlat.color && !fpSame && seamFit(fpUv.P, fpUv.U, fpUv.I, decode(fp.color.bytes, 512)) > SEAM_BAD && seamFit(fpUv.P, fpUv.U, fpUv.I, boxResize(col, 512)) < SEAM_FIT;   // (review: the set's picture does not fit its own UVs, CS2's does — the R8)
    const fpLayout = !!fp?.color && (fFlat.color || fpSame || fpMisfit || layoutCorr(cs2.c128, decode(fp.color.bytes, 128)) >= LAYOUT_SAME);
    if (fpMisfit) console.log('  fp: its picture does not fit its UVs — CS2\'s colour, ORM and normal');
    if (fpNeeds && !fpLayout) console.log('  fp: its picture is not CS2\'s material\'s layout: left alone');
    else if (fpNeeds) { const e = { len: fp.color.bytes.length }, m = maps2048(), via = k => worldCs2 ? `weapons/${id}-main-${k}.jpg` : null;
      if (!fpSame) e.color = via('base') || put(m.color, `${id}-fp-color.jpg`);
      if (!fp.mr || fFlat.mr || !fpSame) e.orm = via('orm') || put(m.orm, `${id}-fp-orm.jpg`);
      if ((!fp.normal || fFlat.normal || !fpSame) && m.normal) e.normal = via('normal') || put(m.normal, `${id}-fp-normal.jpg`);
      fpPbr[id] = e; console.log('  fp:', Object.keys(e).filter(k => k !== 'len').map(k => `${k} ${e[k]}`).join(' · ')); }
  }
  if (PLAN) return;
  console.log(`\n${plan.length} files staged in ${WORK}`); if (!INSTALL) { console.log('(not installed: --install puts them in', ASSETS + ')'); return; }
  if (!plan.length) return;
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15), bak = path.join(ASSETS, `weapons.bak-pbr-${stamp}`);
  copyFileSync(path.join(ASSETS, 'manifest.json'), path.join(ASSETS, `manifest.bak-pbr-${stamp}.json`));
  for (const p of plan) { if (existsSync(p.to)) { mkdirSync(bak, { recursive: true }); renameSync(p.to, path.join(bak, path.basename(p.to))); } copyFileSync(p.from, p.to); }
  const m2 = JSON.parse(readFileSync(path.join(ASSETS, 'manifest.json'), 'utf8')), W2 = m2.models.weapons;   // (re-read: another importer may have written it meanwhile)
  for (const [id, e] of Object.entries(worldEdit)) { if (!W2[id]) continue; const { maps, ...rest } = e; Object.assign(W2[id], rest, { maps: [...new Set(maps)], pbr: 'CS2: ' + vmatPath(ITEMS[id]) }); }
  if (Object.keys(fpPbr).length) m2.models.fpPbr = { ...(m2.models.fpPbr || {}), ...fpPbr };
  m2.hash = Math.random().toString(16).slice(2, 14);
  const tmp = path.join(ASSETS, 'manifest.json.tmp'); writeFileSync(tmp, JSON.stringify(m2, null, 1)); renameSync(tmp, path.join(ASSETS, 'manifest.json'));
  console.log('installed', plan.length, 'files; manifest kept as', `manifest.bak-pbr-${stamp}.json`, existsSync(bak) ? '; the files it replaced in ' + bak : '');
}
