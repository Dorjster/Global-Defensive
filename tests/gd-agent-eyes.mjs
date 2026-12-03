// 1.9.5 (owner: "T agents doesnt have pupil in their eye"): tools/bake-cs2-agent-eyes.mjs, the pure parts, on a made-up
// head — two patches of a 0.6 in ball in front of two bones, a white sclera, an eye mask and a brown iris picture with no
// pupil (as CS2's). No Valve data, no sips (the made-up glb holds a PNG).
// Run: node tests/gd-agent-eyes.mjs
import { bakeEyes, bakeAgent, eyeFrames, hueSat, irisRadius, pupilRadius, imageSize, enlarge, INCH, IRIS_K, EYES_V } from '../tools/bake-cs2-agent-eyes.mjs';
import { readGLB, writeGLB } from '../tools/upgrade-cs2-agent-textures.mjs';
import { readPNG, writePNG } from '../tools/cs2-sleeves/png.mjs';
let n = 0, bad = 0; const ok = (what, c, extra = '') => { n++; if (!c) { bad++; console.log('  FAIL ' + what + (extra ? ' · ' + extra : '')); } };

const S = 128, R = .6 * INCH, CX = .03, CY = 1.8, SPAN = .8;   // each patch: ± SPAN · R around the eye's front
const FP = { g_flEyeBallRadius1: .6, g_flEyeIrisSize1: 1.026, g_flEyePupilSize1: .156, g_flEyeBallWalleyeL1: 4.578, g_flEyeBallWalleyeR1: 5, g_flEyeHueShift1: Math.PI, g_flEyeSaturation1: 1 };
const EYES = [{ c: [CX, CY, 0], uv: [.1, .3, .4, .7] }, { c: [-CX, CY, 0], uv: [.6, .3, .9, .7] }];
// mesh: per eye a 9 × 9 grid on the ball's front, uv a rectangle
const P = [], U = [], I = [], N = 8;
for (const e of EYES) { const base = P.length / 3;
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const x = (i / N * 2 - 1) * SPAN * R, y = (1 - j / N * 2) * SPAN * R; P.push(e.c[0] + x, e.c[1] + y, e.c[2] + Math.sqrt(Math.max(0, R * R - x * x - y * y))); U.push(e.uv[0] + (e.uv[2] - e.uv[0]) * i / N, e.uv[1] + (e.uv[3] - e.uv[1]) * j / N); }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = base + j * (N + 1) + i; I.push(a, a + 1, a + N + 1, a + 1, a + N + 2, a + N + 1); } }
const prim = { P: new Float32Array(P), U: new Float32Array(U), I: new Uint32Array(I) };
const pic = (w, h, f) => { const d = new Uint8Array(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) d.set(f(x, y), (y * w + x) * 4); return { w, h, data: d }; };
const inPatch = (x, y) => EYES.some(e => x + .5 > e.uv[0] * S + 1 && x + .5 < e.uv[2] * S - 1 && y + .5 > e.uv[1] * S + 1 && y + .5 < e.uv[3] * S - 1);
const col = pic(S, S, (x, y) => inPatch(x, y) ? [232, 226, 220, 255] : [150, 110, 90, 255]), mask = pic(S, S, (x, y) => inPatch(x, y) ? [255, 255, 255, 255] : [0, 0, 0, 255]);
const iris = pic(64, 64, (x, y) => Math.hypot(x + .5 - 32, y + .5 - 32) < 98 / 512 * 64 ? [150, 90, 40, 255] : [0, 0, 0, 0]);   // brown, no pupil
const frames = { l: { c: EYES[0].c }, r: { c: EYES[1].c } };
const at = (data, x, y) => [...data.subarray((y * S + x) * 4, (y * S + x) * 4 + 3)];
const centre = e => [Math.floor((e.uv[0] + e.uv[2]) / 2 * S), Math.floor((e.uv[1] + e.uv[3]) / 2 * S)], pxPerR = (EYES[0].uv[2] - EYES[0].uv[0]) * S / (2 * SPAN);

// the rule's sizes
ok('iris radius = iris-k · R · IrisSize (0.35 · 0.6 · 1.026 ≈ 0.215 in)', Math.abs(irisRadius(.6, 1.026) - .21546) < 1e-4 && IRIS_K === .35, String(irisRadius(.6, 1.026)));
ok('pupil radius = pupil-k · PupilSize · R (≈ 0.0936 in)', Math.abs(pupilRadius(.6, .156) - .0936) < 1e-6);
{ const [r, g, b] = hueSat(150 / 255, 90 / 255, 40 / 255, Math.PI, 1); ok('hue shift π turns the brown iris blue', b > r * 1.5 && b > g, [r, g, b].join(' ')); const k = hueSat(.3, .5, .7, 0, 1); ok('no shift: the colour stays', Math.abs(k[0] - .3) + Math.abs(k[1] - .5) + Math.abs(k[2] - .7) < 1e-6); }

// straight-ahead bake: pupil at each eye's centre, a blue ring around it, white outside
{ const { data, stat } = bakeEyes(col, mask, iris, prim, frames, FP, { walleye: false });
  for (const [k, e] of EYES.entries()) { const [cx, cy] = centre(e), c = at(data, cx, cy), ringR = Math.round(pxPerR * (.156 + .35 * 1.026) / 2), ring = at(data, cx + ringR, cy), ring2 = at(data, cx, cy - ringR), far = at(data, cx + Math.round(pxPerR * .6), cy);
    ok(`eye ${k}: the centre texel is the pupil (dark)`, Math.max(...c) < 40, c.join(' '));
    ok(`eye ${k}: the ring between pupil and iris edge is coloured (blue over red)`, ring[2] > ring[0] + 30 && ring[2] > 60 && ring2[2] > ring2[0] + 30, ring.join(' ') + ' / ' + ring2.join(' '));
    ok(`eye ${k}: the sclera past the iris stays light and untouched`, far[0] === 232 && far[1] === 226 && far[2] === 220, far.join(' ')); }
  ok('both eyes painted, each from its own bone', stat.irisBox.l && stat.irisBox.r && stat.sides.l > 0 && stat.sides.r > 0 && stat.irisBox.l[2] < stat.irisBox.r[0]);
  const w = stat.irisBox.l[2] - stat.irisBox.l[0] + 1, want = 2 * pxPerR * .35 * 1.026; ok('the iris is as wide as the rule says', Math.abs(w - want) <= 2.5, `${w} px, rule ${want.toFixed(1)}`);
  ok('pupil smaller than the iris', stat.pupil > 0 && stat.pupil < stat.iris * .35, `${stat.pupil} of ${stat.iris}`);
  let out = 0; for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) if (!inPatch(x, y)) for (let d = 0; d < 4; d++) if (data[(y * S + x) * 4 + d] !== col.data[(y * S + x) * 4 + d]) out++;
  ok('nothing outside the eye mask changes', out === 0, String(out));
  ok('the source picture is not written to', at(col.data, ...centre(EYES[0])).join() === '232,226,220');
  const big = bakeEyes(col, mask, iris, prim, frames, FP, { walleye: false, irisK: .5 }), small = bakeEyes(col, mask, iris, prim, frames, FP, { walleye: false, pupilK: .5 });
  ok('--iris-k grows the iris, --pupil-k shrinks the pupil', big.stat.iris > stat.iris * 1.5 && small.stat.pupil < stat.pupil * .5 && small.stat.iris === stat.iris, `${big.stat.iris} ${small.stat.pupil}`); }
// walleye: each eye's pupil moves outward (away from the nose)
{ const a = bakeEyes(col, mask, iris, prim, frames, FP, { walleye: false }).stat.irisBox, b = bakeEyes(col, mask, iris, prim, frames, FP, {}).stat.irisBox, mid = q => (q[0] + q[2]) / 2;
  ok('walleye turns the eyes outward (the +x eye to +x, the −x eye to −x)', mid(b.l) > mid(a.l) && mid(b.r) < mid(a.r), JSON.stringify([a, b])); }

// a made-up agent glb: bones eyeball_l / eyeball_r, a skinned head with the white colour map (PNG)
{ const f32 = a => Buffer.from(new Float32Array(a).buffer), ibm = []; for (const e of EYES) ibm.push(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -e.c[0], -e.c[1], -e.c[2], 1);
  const J = { asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0, 1, 2] }],
    nodes: [{ name: 'head', mesh: 0, skin: 0 }, { name: 'eyeball_l', translation: [9, 9, 9] }, { name: 'eyeball_r', translation: [8, 8, 8] }],   // (bind pose comes from the inverse bind matrices, not the nodes)
    skins: [{ joints: [1, 2], inverseBindMatrices: 3 }], meshes: [{ primitives: [{ attributes: { POSITION: 0, TEXCOORD_0: 1 }, indices: 2, material: 0 }], extras: { gdLods: { ratios: [], prims: [] } } }],
    materials: [{ name: 'head_mat', pbrMetallicRoughness: { baseColorTexture: { index: 0 } }, extras: { gdUpgrade: 'x' } }, { name: 'other' }], textures: [{ source: 0 }], images: [{ bufferView: 4, mimeType: 'image/png' }],
    accessors: [{ bufferView: 0, componentType: 5126, count: P.length / 3, type: 'VEC3' }, { bufferView: 1, componentType: 5126, count: U.length / 2, type: 'VEC2' }, { bufferView: 2, componentType: 5125, count: I.length, type: 'SCALAR' }, { bufferView: 3, componentType: 5126, count: 2, type: 'MAT4' }],
    bufferViews: [{ buffer: 0 }, { buffer: 0 }, { buffer: 0 }, { buffer: 0 }, { buffer: 0 }] };
  const half = pic(S / 2, S / 2, (x, y) => [...col.data.subarray(((y * 2) * S + x * 2) * 4, ((y * 2) * S + x * 2) * 4 + 4)]);   // the "export" at half the file's size
  const glb = writeGLB(J, [f32(P), f32(U), Buffer.from(new Uint32Array(I).buffer), f32(ibm), writePNG(S, S, col.data, 3)]);
  const fr = eyeFrames(readGLB(glb)); ok('eye centres come from the bind pose (inverse bind matrices)', fr && Math.abs(fr.l.c[0] - CX) < 1e-6 && Math.abs(fr.r.c[0] + CX) < 1e-6 && Math.abs(fr.l.c[1] - CY) < 1e-6, JSON.stringify(fr));
  const V = new Map([['head_mat', { Name: 'x/head_mat.vmat', IntParams: { F_EYEBALLS: 1 }, FloatParams: FP, TextureParams: {} }], ['other', { Name: 'x/other.vmat', IntParams: {} }]]);
  const pics = { g_tColor: half, g_tEyeMask1: pic(S / 2, S / 2, (x, y) => [...mask.data.subarray(((y * 2) * S + x * 2) * 4, ((y * 2) * S + x * 2) * 4 + 4)]), g_tEyeAlbedo1: iris }; let reads = 0;
  const get = (v, k) => { reads++; return pics[k] || null; }, enc = (img, mime) => { if (mime !== 'image/png') throw Error('mime ' + mime); return writePNG(img.w, img.h, img.data, 3); };
  const r1 = bakeAgent(glb, V, get, enc, { walleye: false }), G1 = r1.glb && readGLB(r1.glb), M1 = G1?.J.materials[0];
  ok('bakeAgent: the F_EYEBALLS material is baked and marked extras.gdEyes = { v: 1, … }', !!r1.glb && M1.extras.gdEyes?.v === EYES_V && EYES_V === 1 && M1.extras.gdEyes.irisK === .35 && M1.extras.gdUpgrade === 'x' && !G1.J.materials[1].extras, JSON.stringify(r1.report).slice(0, 300));
  if (G1) { const v = G1.J.bufferViews, im = readPNG(Buffer.from(G1.bin.subarray(v[4].byteOffset, v[4].byteOffset + v[4].byteLength))), [cx, cy] = centre(EYES[0]), c = at(im.data, cx, cy);
    ok('--size keep: the picture keeps the file\'s size (the smaller export enlarged first)', im.w === S && im.h === S && String(imageSize(Buffer.from(G1.bin.subarray(v[4].byteOffset, v[4].byteOffset + v[4].byteLength)))) === `${S},${S}`, `${im.w}x${im.h}`);
    ok('the embedded picture has the pupil', Math.max(...c) < 40, c.join(' '));
    const same = [0, 1, 2, 3].every(i => Buffer.compare(Buffer.from(G1.bin.subarray(v[i].byteOffset, v[i].byteOffset + v[i].byteLength)), [f32(P), f32(U), Buffer.from(new Uint32Array(I).buffer), f32(ibm)][i]) === 0);
    ok('mesh, uv, indices and skin stay byte for byte; LOD marks stay', same && !!G1.J.meshes[0].extras.gdLods);
    const r2 = bakeAgent(r1.glb, V, get, enc, { walleye: false }); ok('a second run is a no-op (already marked)', r2.glb === null && /already/.test(r2.report[0].skipped));
    const r3 = bakeAgent(r1.glb, V, get, enc, { walleye: false, force: true }); ok('--force bakes again from the SOURCE picture: the same file, nothing stacked', !!r3.glb && Buffer.compare(r3.glb, r1.glb) === 0);
    const r4 = bakeAgent(glb, V, get, enc, { walleye: false, size: 'source' }), G4 = readGLB(r4.glb), v4 = G4.J.bufferViews[4]; ok('--size source: the export\'s size', String(imageSize(Buffer.from(G4.bin.subarray(v4.byteOffset, v4.byteOffset + v4.byteLength)))) === `${S / 2},${S / 2}`); }
  const r5 = bakeAgent(glb, new Map([['head_mat', { Name: 'x', IntParams: {} }]]), get, enc); ok('no F_EYEBALLS material (SAS): nothing to do', r5.glb === null && r5.report.length === 0);
  const r6 = bakeAgent(glb, V, () => null, enc); ok('export pictures missing: skipped, not baked', r6.glb === null && /lacks/.test(r6.report[0].skipped));
  ok('enlarge: bilinear, exact size', enlarge(half, S, S).data.length === S * S * 4 && enlarge(half, S / 2, S / 2) === half); }

console.log(`${bad ? 'FAIL' : 'PASS'}: gd-agent-eyes · ${n - bad}/${n} checks`); if (bad) process.exit(1);
