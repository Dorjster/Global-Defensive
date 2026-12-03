#!/usr/bin/env node
// Iris and pupil on the imported CS2 agents' eyes (1.9.5: "T agents doesnt have pupil in their eye").
//
// CS2 draws an agent's eyes at run time: a csgo_character material with F_EYEBALLS = 1 (of the two agents GD imports only
// Phoenix's balaclava has it; SAS wears a gas mask) paints, inside g_tEyeMask1, an iris picture (g_tEyeAlbedo1 — an iris
// with NO pupil in it — turned by g_flEyeHueShift1 / g_flEyeSaturation1) and a black pupil on a ball of
// g_flEyeBallRadius1 inches around the bones eyeball_l / eyeball_r. GD's import keeps only colour / normal / ORM, so the
// head's colour map has blank white eyeballs. This step bakes the eyes into that colour map, once, at import time:
//   · every texel inside the eye mask gets its 3D place from the head's UV triangles (bind pose);
//   · its direction from the nearer eyeball bone, against that eye's gaze (the model's front, +z, turned OUTWARD about
//     the up axis by g_flEyeBallWalleyeL1 / R1 degrees), gives a point on the plane across the gaze;
//   · iris radius  = iris-k · R · g_flEyeIrisSize1   [GD: iris-k 0.35 is fitted by eye to CS2's portrait, not read from CS2]
//     pupil radius = pupil-k · g_flEyePupilSize1 · R  [GD: PupilSize taken as a share of the ball's radius]
//   · the iris keeps the sclera's own painted lid shadow (× the base's brightness).
// Always baked from the SOURCE g_tColor PNG of the Source2Viewer export (never from an already-baked picture, so a
// --force run with other numbers does not stack), the material marked extras.gdEyes = { v: 1, … }: a second run is a no-op.
// Meshes, skeleton, LOD index lists and every other picture stay byte for byte. Written as agents/<name>-<sha8>.glb
// (named by content: pages and lan/room.mjs cache agent files by name, immutably) and models.agents[side].file pointed
// at it (manifest: copy first, then temp + rename); the file replaced is copied to <assets>/agents.bak-<stamp>/.
// Local only, never committed (tests/no-valve-data.mjs).
//
// Where it belongs in the agent chain: build (CS2-extract agent_body.py) → tools/upgrade-cs2-agent-textures.mjs →
// tools/make-cs2-agent-lods.mjs → THIS (any place after the texture upgrade works: it only swaps one colour picture).
//
//   node tools/bake-cs2-agent-eyes.mjs [--assets <dir>] [--export ~/CS2-extract/export/agents] [--iris-k 0.35]
//        [--pupil-k 1] [--no-walleye] [--size keep|source] [--force] [--dry] [--preview <before-after.png>]
//   --size keep (default): the baked picture at the size the agent file already holds (2048 for Phoenix's head: the 1024
//     export enlarged, the iris painted at 2048); source: at the export's own size (a smaller file, a 1024 head).
//   --iris-k / --pupil-k: the iris's / the pupil's size (× the default); --no-walleye: both eyes straight ahead.
//   --dry: everything worked out (the new file's name too), nothing written into <assets>.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync, copyFileSync, renameSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readPNG, writePNG, shrink, resample } from './cs2-sleeves/png.mjs';
import { readGLB, writeGLB } from './upgrade-cs2-agent-textures.mjs';

export const EYES_V = 1, IRIS_K = .35, PUPIL_K = 1;
export const INCH = .0254;
export const IRIS_TEX_R = 98 / 512;   // the iris disc's radius in CS2's eyeball_*_color pictures (alpha .5 at 98 px of 512)
export const irisRadius = (R, irisSize, k = IRIS_K) => k * R * irisSize;      // same unit as R
export const pupilRadius = (R, pupilSize, k = PUPIL_K) => k * pupilSize * R;
// Hue turned by `shift` radians (HSV), saturation × sat; r g b 0…1.
export function hueSat(r, g, b, shift, sat) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; let h = 0; if (d > 1e-6) h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = ((h / 6 + shift / (2 * Math.PI)) % 1 + 1) % 1; const s = Math.min(1, (mx > 0 ? d / mx : 0) * sat), v = mx, i = Math.floor(h * 6), f = h * 6 - i, p = v * (1 - s), q = v * (1 - f * s), t = v * (1 - (1 - f) * s);
  return [[v, t, p], [q, v, p], [p, v, t], [p, q, v], [t, p, v], [v, p, q]][i % 6];
}
const s2l = c => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4, l2s = c => c <= .0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - .055;

// ── glb reading ──
const CT = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array, 5121: Uint8Array }, NC = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
function acc(G, i) { const a = G.J.accessors[i], v = G.J.bufferViews[a.bufferView], T = CT[a.componentType], c = NC[a.type], es = T.BYTES_PER_ELEMENT * c, st = v.byteStride || es, off = (v.byteOffset || 0) + (a.byteOffset || 0), out = new T(a.count * c);
  for (let k = 0; k < a.count; k++) { const b = G.bin.subarray(off + k * st, off + k * st + es); out.set(new T(b.buffer.slice(b.byteOffset, b.byteOffset + es)), k * c); }
  if (a.normalized) { const f = new Float32Array(out.length), m = { 5121: 255, 5123: 65535 }[a.componentType]; for (let k = 0; k < out.length; k++) f[k] = out[k] / m; return f; } return out; }
const mul = (a, b) => { const o = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
function local(n) { if (n.matrix) return n.matrix; const [x, y, z, w] = n.rotation || [0, 0, 0, 1], s = n.scale || [1, 1, 1], t = n.translation || [0, 0, 0];
  return [(1 - 2 * (y * y + z * z)) * s[0], 2 * (x * y + z * w) * s[0], 2 * (x * z - y * w) * s[0], 0, 2 * (x * y - z * w) * s[1], (1 - 2 * (x * x + z * z)) * s[1], 2 * (y * z + x * w) * s[1], 0, 2 * (x * z + y * w) * s[2], 2 * (y * z - x * w) * s[2], (1 - 2 * (x * x + y * y)) * s[2], 0, t[0], t[1], t[2], 1]; }
function worlds(J) { const par = {}; J.nodes.forEach((n, i) => (n.children || []).forEach(c => par[c] = i)); const memo = {}; const W = i => memo[i] ||= (i in par ? mul(W(par[i]), local(J.nodes[i])) : local(J.nodes[i])); return W; }
function invAffine(a) { const o = new Array(16).fill(0), det = a[0] * (a[5] * a[10] - a[9] * a[6]) - a[4] * (a[1] * a[10] - a[9] * a[2]) + a[8] * (a[1] * a[6] - a[5] * a[2]);
  o[0] = (a[5] * a[10] - a[9] * a[6]) / det; o[1] = -(a[1] * a[10] - a[9] * a[2]) / det; o[2] = (a[1] * a[6] - a[5] * a[2]) / det;
  o[4] = -(a[4] * a[10] - a[8] * a[6]) / det; o[5] = (a[0] * a[10] - a[8] * a[2]) / det; o[6] = -(a[0] * a[6] - a[4] * a[2]) / det;
  o[8] = (a[4] * a[9] - a[8] * a[5]) / det; o[9] = -(a[0] * a[9] - a[8] * a[1]) / det; o[10] = (a[0] * a[5] - a[4] * a[1]) / det;
  o[12] = -(o[0] * a[12] + o[4] * a[13] + o[8] * a[14]); o[13] = -(o[1] * a[12] + o[5] * a[13] + o[9] * a[14]); o[14] = -(o[2] * a[12] + o[6] * a[13] + o[10] * a[14]); o[15] = 1; return o; }
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = a => Math.hypot(...a), nrm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const r4 = v => v.map(x => Math.round(x * 1e4) / 1e4);

// The two eyeball centres of one agent glb in mesh space, bind pose (the inverse of the bone's inverse bind matrix; a
// bone that is no joint of the skin: its node's world place). → { l: { c }, r: { c } } or null (no eyeball bones).
export function eyeFrames(G) {
  const J = G.J, W = worlds(J), byName = {}; J.nodes.forEach((n, i) => { if (n.name && !(n.name in byName)) byName[n.name] = i; });
  const skinNode = J.nodes.findIndex(n => n.mesh !== undefined && n.skin !== undefined), skin = skinNode >= 0 ? J.skins[J.nodes[skinNode].skin] : null, ibm = skin?.inverseBindMatrices !== undefined ? acc(G, skin.inverseBindMatrices) : null;
  const out = {};
  for (const side of ['l', 'r']) { const n = 'eyeball_' + side; if (!(n in byName)) return null; const j = skin && ibm ? skin.joints.indexOf(byName[n]) : -1;
    const m = j >= 0 ? invAffine(Array.from(ibm.subarray(j * 16, j * 16 + 16))) : W(byName[n]); out[side] = { c: m.slice(12, 15) }; }
  return out;
}

// The bake (pure). col, mask (same size), iris: { w, h, data RGBA }; prim: { P, U, I } (positions in metres, uv, indices);
// frames from eyeFrames; p: the vmat's FloatParams; opt: { irisK, pupilK, walleye (false = straight ahead), white }.
// → { data (RGBA, col's size), stat }.
export function bakeEyes(col, mask, iris, prim, frames, p, opt = {}) {
  const { P, U, I } = prim, S = col.w, H = col.h, R = (p.g_flEyeBallRadius1 || .6) * INCH, rI = irisRadius(R, p.g_flEyeIrisSize1 ?? 1, opt.irisK ?? IRIS_K), rP = pupilRadius(R, p.g_flEyePupilSize1 ?? .15, opt.pupilK ?? PUPIL_K);
  const out = new Uint8Array(col.data), M = (x, y) => mask.data[(y * S + x) * 4] / 255;
  let x0 = S, x1 = -1, y0 = H, y1 = -1, nMask = 0; for (let y = 0; y < H; y++) for (let x = 0; x < S; x++) if (M(x, y) > .02) { nMask++; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const up = [0, 1, 0], eye = {};
  for (const s of ['l', 'r']) { const c = frames[s].c, a = (opt.walleye === false ? 0 : (s === 'l' ? p.g_flEyeBallWalleyeL1 : p.g_flEyeBallWalleyeR1) || 0) * Math.PI / 180 * Math.sign(c[0] || 1);
    const f = nrm([Math.sin(a), 0, Math.cos(a)]), right = nrm(cross(up, f)); eye[s] = { c, f, right, up: cross(f, right) }; }
  const cover = new Uint8Array(S * H), stat = { texels: 0, iris: 0, pupil: 0, sides: { l: 0, r: 0 }, irisBox: {} }, px = new Float32Array(S * H * 3), dist = [];
  for (let t = 0; t < I.length; t += 3) { const a = I[t], b = I[t + 1], c = I[t + 2], ua = U[a * 2] * S, va = U[a * 2 + 1] * H, ub = U[b * 2] * S, vb = U[b * 2 + 1] * H, uc = U[c * 2] * S, vc = U[c * 2 + 1] * H;
    const bx0 = Math.max(x0, Math.floor(Math.min(ua, ub, uc))), bx1 = Math.min(x1, Math.ceil(Math.max(ua, ub, uc))), by0 = Math.max(y0, Math.floor(Math.min(va, vb, vc))), by1 = Math.min(y1, Math.ceil(Math.max(va, vb, vc)));
    if (bx0 > bx1 || by0 > by1) continue; const den = (ub - ua) * (vc - va) - (uc - ua) * (vb - va); if (Math.abs(den) < 1e-9) continue;
    for (let y = by0; y <= by1; y++) for (let x = bx0; x <= bx1; x++) { if (M(x, y) <= .02) continue; const qx = x + .5 - ua, qy = y + .5 - va, w1 = (qx * (vc - va) - (uc - ua) * qy) / den, w2 = ((ub - ua) * qy - qx * (vb - va)) / den, w0 = 1 - w1 - w2;
      if (w0 < -1e-3 || w1 < -1e-3 || w2 < -1e-3) continue; const k = y * S + x; if (cover[k]) continue; cover[k] = 1;
      for (let d = 0; d < 3; d++) px[k * 3 + d] = w0 * P[a * 3 + d] + w1 * P[b * 3 + d] + w2 * P[c * 3 + d]; } }
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const k = y * S + x; if (!cover[k]) continue; stat.texels++;
    const q = [px[k * 3], px[k * 3 + 1], px[k * 3 + 2]], s = Math.abs(len(sub(q, frames.l.c)) - R) <= Math.abs(len(sub(q, frames.r.c)) - R) ? 'l' : 'r', E = eye[s]; stat.sides[s]++;
    const d0 = sub(q, E.c), dl = len(d0) || 1e-9; dist.push(dl / INCH); const dv = [d0[0] / dl * R, d0[1] / dl * R, d0[2] / dl * R]; if (dot(dv, E.f) <= 0) continue;
    const u = dot(dv, E.right), v = dot(dv, E.up), rr = Math.hypot(u, v);
    // the iris picture: uv .5 ± IRIS_TEX_R at the iris's edge (the disc and its painted limbus land at rI)
    const tu = .5 + u / rI * IRIS_TEX_R, tv = .5 - v / rI * IRIS_TEX_R; if (tu < 0 || tu > 1 || tv < 0 || tv > 1) continue;
    const fx = Math.min(iris.w - 1.001, Math.max(0, tu * iris.w - .5)), fy = Math.min(iris.h - 1.001, Math.max(0, tv * iris.h - .5)), ix = Math.floor(fx), iy = Math.floor(fy), ax = fx - ix, ay = fy - iy, samp = [0, 0, 0, 0];
    for (let d = 0; d < 4; d++) { const g = (X, Y) => iris.data[(Y * iris.w + X) * 4 + d] / 255; samp[d] = (g(ix, iy) * (1 - ax) + g(ix + 1, iy) * ax) * (1 - ay) + (g(ix, iy + 1) * (1 - ax) + g(ix + 1, iy + 1) * ax) * ay; }
    const al = samp[3] * Math.min(1, M(x, y)); if (al <= .003) continue;
    let [r, g, b] = hueSat(samp[0], samp[1], samp[2], p.g_flEyeHueShift1 || 0, p.g_flEyeSaturation1 ?? 1);
    // pupil: a soft-edged black disc (edge = 6 % of the iris's radius)
    const pup = Math.min(1, Math.max(0, (rP - rr) / (.06 * rI) + .5)); r *= 1 - pup * .97; g *= 1 - pup * .97; b *= 1 - pup * .97;
    // the sclera's own painted shade (lid shadow) stays on the iris: × the base's luminance over the sclera's brightest
    const o = k * 4, base = [col.data[o] / 255, col.data[o + 1] / 255, col.data[o + 2] / 255], shade = Math.min(1, (.2126 * s2l(base[0]) + .7152 * s2l(base[1]) + .0722 * s2l(base[2])) / (opt.white || .6));
    const mix = (B, C) => l2s(s2l(B) * (1 - al) + s2l(C) * shade * al);
    out[o] = Math.round(255 * mix(base[0], r)); out[o + 1] = Math.round(255 * mix(base[1], g)); out[o + 2] = Math.round(255 * mix(base[2], b));
    stat.iris++; if (pup > .5) stat.pupil++; const bb = stat.irisBox[s] ||= [S, H, -1, -1]; bb[0] = Math.min(bb[0], x); bb[1] = Math.min(bb[1], y); bb[2] = Math.max(bb[2], x); bb[3] = Math.max(bb[3], y); }
  dist.sort((a, b) => a - b); stat.surfaceFromBone_in = dist.length ? { p10: +dist[dist.length * .1 | 0].toFixed(3), median: +dist[dist.length >> 1].toFixed(3), p90: +dist[dist.length * .9 | 0].toFixed(3) } : null;
  stat.mask = { texels: nMask, box: [x0, y0, x1, y1] }; stat.rIris_in = +(rI / INCH).toFixed(4); stat.rPupil_in = +(rP / INCH).toFixed(4); stat.eyes = Object.fromEntries(Object.entries(eye).map(([k, e]) => [k, { c: r4(e.c), gaze: r4(e.f) }]));
  return { data: out, stat };
}

// [w, h] of a JPEG or PNG in memory (null: neither).
export function imageSize(b) {
  if (b.length > 24 && b[0] === 0x89 && b[1] === 0x50) return [b.readUInt32BE(16), b.readUInt32BE(20)];
  if (b[0] !== 0xff || b[1] !== 0xd8) return null;
  for (let i = 2; i + 9 < b.length;) { if (b[i] !== 0xff) { i++; continue; } const m = b[i + 1]; if (m === 0xff) { i++; continue; } if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) { i += 2; continue; }
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)]; i += 2 + b.readUInt16BE(i + 2); }
  return null;
}

// A bilinear copy at (W, H) (larger: the source colour map at the size the agent file holds), RGBA.
export function enlarge(img, W, H) {
  if (W === img.w && H === img.h) return img; const out = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) { const fy = Math.min(img.h - 1, Math.max(0, (y + .5) * img.h / H - .5)), y0 = Math.floor(fy), y1 = Math.min(img.h - 1, y0 + 1), ay = fy - y0;
    for (let x = 0; x < W; x++) { const fx = Math.min(img.w - 1, Math.max(0, (x + .5) * img.w / W - .5)), x0 = Math.floor(fx), x1 = Math.min(img.w - 1, x0 + 1), ax = fx - x0, o = (y * W + x) * 4;
      for (let d = 0; d < 4; d++) out[o + d] = (img.data[(y0 * img.w + x0) * 4 + d] * (1 - ax) + img.data[(y0 * img.w + x1) * 4 + d] * ax) * (1 - ay) + (img.data[(y1 * img.w + x0) * 4 + d] * (1 - ax) + img.data[(y1 * img.w + x1) * 4 + d] * ax) * ay + .5; } }
  return { w: W, h: H, data: out };
}

// One agent glb with its F_EYEBALLS materials' colour maps baked. V: Map material name → vmat (Source2Viewer's glb extras);
// pic(vmat, key) → { w, h, data } or null; encode(img, mime) → Buffer. opt: bakeEyes' + { force, size: 'keep' | 'source' }.
// → { glb (null: nothing changed), report, previews: [{ material, col, data, box }] }.
export function bakeAgent(buf, V, pic, encode, opt = {}) {
  const G = readGLB(buf), J = G.J, views = J.bufferViews.map(v => Buffer.from(G.bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength))), report = [], previews = []; let changed = 0, frames;
  (J.materials || []).forEach((M, mi) => { const v = V.get(M.name); if (!v?.IntParams?.F_EYEBALLS) return;
    if (M.extras?.gdEyes && !opt.force) { report.push({ material: M.name, skipped: 'eyes already baked (--force bakes again from the source picture)', gdEyes: M.extras.gdEyes }); return; }
    let col = pic(v, 'g_tColor'), mask = pic(v, 'g_tEyeMask1'); const iris = pic(v, 'g_tEyeAlbedo1');
    if (!col || !iris || !mask) { report.push({ material: M.name, skipped: 'export lacks ' + [!col && 'g_tColor', !mask && 'g_tEyeMask1', !iris && 'g_tEyeAlbedo1'].filter(Boolean).join(', ') }); return; }
    const ti = M.pbrMetallicRoughness?.baseColorTexture?.index, img = ti !== undefined ? J.images[J.textures[ti].source] : null; if (!img || img.bufferView === undefined) { report.push({ material: M.name, skipped: 'no embedded colour map' }); return; }
    // --size keep: the picture the file holds is larger than the export's (agent_body.py writes the colour map at 2048) → the
    // source is enlarged first and the iris painted at that size (sharper than an enlarged iris); smaller → shrunk after.
    const had = imageSize(views[img.bufferView]), srcSize = [col.w, col.h];
    if (opt.size !== 'source' && had && had[0] >= col.w && had[1] >= col.h && (had[0] > col.w || had[1] > col.h)) col = enlarge(col, had[0], had[1]);
    if (mask.w !== col.w || mask.h !== col.h) mask = mask.w < col.w ? enlarge(mask, col.w, col.h) : resample(mask, col.w, col.h);
    frames ??= eyeFrames(G) || 0; if (!frames) { report.push({ material: M.name, skipped: 'no eyeball_l / eyeball_r bones' }); return; }
    const Ps = [], Us = [], Is = []; let nv = 0;
    for (const m of J.meshes) for (const q of m.primitives) if (q.material === mi && q.indices !== undefined && q.attributes.TEXCOORD_0 !== undefined) { const P = acc(G, q.attributes.POSITION); Ps.push(P); Us.push(acc(G, q.attributes.TEXCOORD_0)); Is.push(Array.from(acc(G, q.indices), i => i + nv)); nv += P.length / 3; }
    if (!nv) { report.push({ material: M.name, skipped: 'no mesh uses it' }); return; }
    const cat = (T, arrs) => { const o = new T(arrs.reduce((n, a) => n + a.length, 0)); let k = 0; for (const a of arrs) { o.set(a, k); k += a.length; } return o; };
    const { data, stat } = bakeEyes(col, mask, iris, { P: cat(Float32Array, Ps), U: cat(Float32Array, Us), I: cat(Uint32Array, Is) }, frames, v.FloatParams || {}, opt);
    if (!stat.iris || !stat.pupil) { report.push({ material: M.name, skipped: 'nothing painted (no iris texel landed inside the eye mask)', stat }); return; }
    let outImg = { w: col.w, h: col.h, data };
    if (opt.size !== 'source' && had && (had[0] < col.w || had[1] < col.h)) outImg = shrink(outImg, Math.min(had[0], col.w), Math.min(had[1], col.h));
    const mime = img.mimeType === 'image/png' ? 'image/png' : 'image/jpeg'; views[img.bufferView] = encode(outImg, mime); img.mimeType = mime;
    const mark = { v: EYES_V, tool: 'tools/bake-cs2-agent-eyes.mjs', irisK: opt.irisK ?? IRIS_K, pupilK: opt.pupilK ?? PUPIL_K, walleye: opt.walleye !== false, size: [outImg.w, outImg.h], irisIn: stat.rIris_in, pupilIn: stat.rPupil_in, texels: stat.iris };
    M.extras = { ...(M.extras || {}), gdEyes: mark }; changed++; report.push({ material: M.name, baked: mark, was: had, source: srcSize, stat }); previews.push({ material: M.name, col, data, box: stat.mask.box }); });
  return { glb: changed ? writeGLB(J, views) : null, report, previews };
}

// before | after of the eye region, ×K, as a PNG.
export function previewPNG({ col, data, box }, K = 0, pad = Math.round(col.w / 40)) {
  K ||= Math.max(1, Math.round(1300 / (box[2] - box[0] + 2 * pad))); const cx0 = Math.max(0, box[0] - pad), cy0 = Math.max(0, box[1] - pad), cw = Math.min(col.w, box[2] + pad) - cx0, ch = Math.min(col.h, box[3] + pad) - cy0, gap = 8, W = cw * 2 * K + gap, H = ch * K, o = new Uint8Array(W * H * 4).fill(255);
  for (const [n, src] of [[0, col.data], [1, data]]) for (let y = 0; y < H; y++) for (let x = 0; x < cw * K; x++) { const s = ((cy0 + (y / K | 0)) * col.w + cx0 + (x / K | 0)) * 4, d = (y * W + x + n * (cw * K + gap)) * 4; o[d] = src[s]; o[d + 1] = src[s + 1]; o[d + 2] = src[s + 2]; }
  return writePNG(W, H, o, 3);
}

// Every vmat Source2Viewer exported (its glbs' material extras) by material name.
function vmats(dir) { const m = new Map(); for (const f of readdirSync(dir).filter(f => f.endsWith('.glb'))) { let G; try { G = readGLB(readFileSync(path.join(dir, f))); } catch { continue; }
    for (const M of G.J.materials || []) { const v = M.extras?.vmat; if (!v?.Name) continue; const k = v.Name.split('/').pop().replace(/\.vmat$/, ''); if (!m.has(k)) m.set(k, v); } } return m; }

async function main() {
  const argv = process.argv.slice(2), arg = (k, d = null) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; }, has = k => argv.includes(k);
  if (has('--help') || has('-h')) { console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').filter(l => l.startsWith('//')).map(l => l.slice(3)).join('\n')); return; }
  const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), ASSETS = path.resolve(arg('--assets', path.join(ROOT, 'user-assets'))), EXPORT = path.resolve(arg('--export', path.join(os.homedir(), 'CS2-extract/export/agents'))), DRY = has('--dry'), MAN = path.join(ASSETS, 'manifest.json');
  const size = arg('--size', 'keep'); if (!['keep', 'source'].includes(size)) throw Error('--size keep|source');
  const num = (k, d) => { const s = arg(k); if (s === null) return d; const n = +s; if (!(n > 0) || !isFinite(n)) throw Error(k + ' wants a number above 0'); return n; };
  const opt = { irisK: num('--iris-k', IRIS_K), pupilK: num('--pupil-k', PUPIL_K), walleye: !has('--no-walleye'), force: has('--force'), size };
  if (!existsSync(MAN)) throw Error('no manifest at ' + MAN); if (!existsSync(EXPORT)) throw Error('no Source2Viewer exports at ' + EXPORT);
  const man = JSON.parse(readFileSync(MAN, 'utf8')), agents = man.models?.agents || {}; if (!Object.keys(agents).length) throw Error('no agents in ' + ASSETS);
  const V = vmats(EXPORT), tmp = mkdtempSync(path.join(os.tmpdir(), 'gd-eyes-')), put = {}, out = { assets: ASSETS, dry: DRY, opt };
  const pic = (v, k) => { const f = v.TextureParams?.[k] && path.join(EXPORT, v.TextureParams[k].replace(/\.vtex$/, '.png')); return f && existsSync(f) ? readPNG(readFileSync(f)) : null; };
  const encode = (img, mime) => { if (mime === 'image/png') return writePNG(img.w, img.h, img.data, 3); const a = path.join(tmp, 'x.png'), b = path.join(tmp, 'x.jpg'); writeFileSync(a, writePNG(img.w, img.h, img.data, 3));
    execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '92', a, '--out', b], { stdio: 'ignore' }); return readFileSync(b); };
  try { for (const [side, a] of Object.entries(agents)) { if (!a?.file) continue; const src = readFileSync(path.join(ASSETS, a.file)), { glb, report, previews } = bakeAgent(src, V, pic, encode, opt);
      out[side] = { file: a.file, report }; if (!glb) { out[side].result = report.length ? 'unchanged' : 'no F_EYEBALLS material (nothing to do)'; continue; }
      const f = `agents/${path.basename(a.file, '.glb').replace(/-[0-9a-f]{8}$/, '')}-${createHash('sha1').update(glb).digest('hex').slice(0, 8)}.glb`; Object.assign(out[side], { result: DRY ? 'would write' : 'written', newFile: f, before: src.length, after: glb.length }); put[side] = { f, glb, old: a.file };
      const pv = arg('--preview'); if (pv && previews[0]) { writeFileSync(path.resolve(pv), previewPNG(previews[0])); out[side].preview = path.resolve(pv); } } }
  finally { rmSync(tmp, { recursive: true, force: true }); }
  if (!DRY && Object.keys(put).length) { const stamp = new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15), bak = path.join(ASSETS, 'agents.bak-' + stamp); mkdirSync(bak, { recursive: true });
    for (const s of Object.values(put)) { copyFileSync(path.join(ASSETS, s.old), path.join(bak, path.basename(s.old))); if (!existsSync(path.join(ASSETS, s.f))) writeFileSync(path.join(ASSETS, s.f), s.glb); }
    const manBak = path.join(ASSETS, `manifest.bak-eyes-${stamp}.json`); copyFileSync(MAN, manBak);
    const cur = JSON.parse(readFileSync(MAN, 'utf8')); for (const [side, s] of Object.entries(put)) cur.models.agents[side] = { ...cur.models.agents[side], file: s.f, eyes: EYES_V };
    writeFileSync(MAN + '.eyes-tmp', JSON.stringify(cur, null, 1)); renameSync(MAN + '.eyes-tmp', MAN); out.backup = bak; out.manifestBackup = manBak; out.installed = Object.fromEntries(Object.entries(put).map(([k, s]) => [k, s.f])); }
  else if (DRY) out.note = 'dry run: nothing written into ' + ASSETS;
  console.log(JSON.stringify(out, null, 1));
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(e => { console.error(e?.message || e); process.exit(1); });
