// b13 fx2 molotov (the owner's CS2 recording of a Cache molotov): the inferno's carpet, its magenta / purple rim and its
// boundary, against CS2's files where they say it and the recording where they don't.
//  · the carpet: molotov_groundfire_main_center / _main_fancy / incendiary_groundfire_main_center's VelocityFromNormal
//    (−75…−100 / −75…−150) pushes them along the floor, not up — their parent's normals (fire_filler.vsnap) are horizontal —
//    so only their gravity (35 / 75 / 15 HU/s²) lifts them: SYS holds that speed as the inward one, none upward; read back
//    from the install's files when it is on this computer (decompiled with Source2Viewer-CLI into a temp folder).
//  · the rim: the outlines' colour lookup (EDGE_LUT) — texel alpha × the tongue's alpha over its life — lands a fading
//    tongue on the outline gradient's purple (0.50) and blue (0.40) stops: magenta; the incendiary's on cyan. The gradient
//    replaces the picture (no vertex tint over it).
//  · the boundary (edgeSides): a flame's open sides have no flame within EDGE_NEAR spacings inside ±EDGE_ARC; a side a
//    later flame fills shuts when it lights; flames in the middle of a full fire have none; the outline's slots stand
//    EDGE_R HU out on those sides, end when their side shuts, and every computer lays the same ones (same flames).
//  · Low still draws the carpet and the rim (fewer sprites, no light); no allocation per frame with two fires.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process'; import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { createFireView, SYS, GRAD, K, DENSITY, HU, BASE, PER_FIRE, EDGE_LUT, EDGE_L0, EDGE_DIRS, EDGE_ARC, EDGE_NEAR, EDGE_R, edgeSides } from '../dist/gd-fire-view.js';
import { INFERNO, infernoFlames, FL_X, FL_Z, FL_T, FL_END, clearFireCache } from '../dist/arena-nades.js';
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const near = (a, b, t = 1e-3) => Math.abs(a - b) <= t;

// ── the carpet: along the floor, lifted only by gravity ──
for (const k of ['center', 'fancy', 'iCenter']) ok(SYS[k].up[0] === 0 && SYS[k].up[1] === 0 && SYS[k].inward[0] >= 75 && SYS[k].inward[1] >= 100 && SYS[k].grav > 0 && SYS[k].vmax > 0, k + ': CS2\'s speed off its filler point along the floor (' + SYS[k].inward.join('–') + ' HU/s, capped ' + SYS[k].vmax + '), none upward; its gravity ' + SYS[k].grav + ' HU/s² lifts it');
{ // how high a carpet sprite gets while it is still bright (its first half: it fades out over the rest) — a carpet, not a column of tongues
  const s = SYS.center, L = s.life[1] / 2; ok(.5 * s.grav * L * L < 25, 'a center sprite rises under ' + (.5 * s.grav * L * L).toFixed(1) + ' HU in the bright half of its longest life (v53 FIRELOOK rose 40 HU a second from birth)'); }

// ── the rim: magenta (molotov) / cyan (incendiary) on a fading tongue ──
const grad = (S, x) => { let c = S[0].slice(1); for (let i = 1; i < S.length; i++) { const t = Math.min(1, Math.max(0, (x - S[i - 1][0]) / (S[i][0] - S[i - 1][0]))); c = c.map((v, j) => v + (S[i][j + 1] - v) * t); } return c; };
{ const src = readFileSync(new URL('../dist/gd-fire-view.js', import.meta.url), 'utf8');
  ok(/edgeL \? mix\(\$\{EDGE_L0\.toFixed\(3\)\}, 1\.0, clamp\(tx\.a \* min\(vA, 1\.0\) \* \$\{EDGE_LUT/.test(src) && /c = edgeL \? g :/.test(src) && /edgeL \? vec3\(1\.0\) : vTint/.test(src), 'the shader: the outlines\' lookup reads texel alpha × the tongue\'s alpha (EDGE_LUT ' + EDGE_LUT + '), the gradient replaces the picture, no vertex tint over it');
  ok(/gid > 1\.5 && gid < 2\.5 \|\| gid > 4\.5 && gid < 5\.5/.test(src) && SYS.outline.grad === 'outline' && SYS.iOutline.grad === 'incOutline', 'only the outlines (molotov_groundfire_outline, incendiary_groundfire_outline) read it so; the carpet keeps its own lookup');
  // a tongue's texel at 0.6 over its life: alpha 2 → fading (C_OP_FadeOut over its last 0.8–0.9)
  const seen = []; for (const va of [1, .75, .5, .25, .1]) { const L = EDGE_L0 + (1 - EDGE_L0) * Math.min(1, .6 * Math.min(va, 1) * EDGE_LUT), c = grad(GRAD.outline, L); seen.push(c); }
  const purple = seen.filter(([r, g, b]) => b > 2 * g && r > 2 * g && b > 60).length; ok(purple >= 2, 'a fading molotov tongue passes through magenta / purple (' + purple + ' of 5 steps): ' + seen.map(c => c.map(Math.round).join(',')).join(' · '));
  const young = grad(GRAD.outline, EDGE_L0 + (1 - EDGE_L0) * Math.min(1, 1 * 1 * EDGE_LUT));
  { const low = grad(GRAD.outline, EDGE_L0); ok(low[0] > 1.5 * low[1] && low[2] > 2 * low[1] && low[0] * 3 > 200, 'the faintest rim tongue sits on purple, not the blue stop (EDGE_L0 ' + EDGE_L0 + ': ' + low.map(Math.round) + ' × overbright ' + SYS.outline.ob + ' clips to magenta, as the recording)'); }
  ok(/vec3 ax = normalize\(vec3\(dirIn\.x \* vcap, max\(vy, 0\.0\) \+ 0\.1 \* vcap/.test(src) && /p -= ax \* \(hh \* 0\.5 - rw \* 0\.5\)/.test(src), 'the rim\'s tongues lie along their velocity — in along the floor, lifted by gravity only — trailing back to the edge (not standing up)'); ok(young[0] > 200 && young[1] > 120, 'a young tongue\'s thick texel is warm white / orange (' + young.map(Math.round) + ')');
  const cy = grad(GRAD.incOutline, EDGE_L0 * .86); ok(cy[2] > 200 && cy[1] > 200 && cy[0] < 80, 'the incendiary\'s rim: its file\'s cyan (' + cy.map(Math.round) + ')'); }

// ── the boundary ──
clearFireCache();
const g1 = { id: 'edge-a', bv: [0, 0] }, F = infernoFlames([], 0, 0, 0, g1), S = edgeSides(F), sp = INFERNO.spacing * EDGE_NEAR;
ok(F.length === INFERNO.max && S.length === F.length, 'a fire on open ground: ' + F.length + ' flames, each with its sides');
{ let bad = 0; for (let i = 0; i < F.length; i++) for (const s of S[i]) for (let k = 0; k < F.length; k++) { if (k === i) continue; const dx = F[k][FL_X] - F[i][FL_X], dz = F[k][FL_Z] - F[i][FL_Z], d = Math.hypot(dx, dz); if (d > sp) continue; let da = Math.abs(Math.atan2(dz, dx) - s.a) % (2 * Math.PI); if (da > Math.PI) da = 2 * Math.PI - da; if (da <= EDGE_ARC && F[k][FL_T] < s.shut) bad++; }
  ok(bad === 0, 'no open side faces a flame already burning there (EDGE_NEAR ' + EDGE_NEAR + ' spacings, ±' + Math.round(EDGE_ARC * 180 / Math.PI) + '°)'); }
{ // the outermost flame (farthest from the middle) faces out: it has an open side pointing away from the middle
  let cx = 0, cz = 0; for (const f of F) { cx += f[FL_X]; cz += f[FL_Z]; } cx /= F.length; cz /= F.length; let o = 0, d0 = -1; F.forEach((f, i) => { const d = Math.hypot(f[FL_X] - cx, f[FL_Z] - cz); if (d > d0) { d0 = d; o = i; } });
  const out = Math.atan2(F[o][FL_Z] - cz, F[o][FL_X] - cx), faces = S[o].some(s => { let da = Math.abs(s.a - out) % (2 * Math.PI); if (da > Math.PI) da = 2 * Math.PI - da; return da < Math.PI / 3 && !Number.isFinite(s.shut); });
  ok(faces, 'the fire\'s outermost flame keeps an open side facing out for its whole life (the rim)');
  const atEnd = S.map(s => s.filter(x => !Number.isFinite(x.shut)).length), inner = atEnd.filter(c => c === 0).length, rim = atEnd.filter(c => c > 0).length;
  ok(rim >= 6 && rim < F.length + 1, rim + ' flames on the final rim, ' + inner + ' wholly inside (no rim there)'); }
{ const shut = S.flat().filter(s => Number.isFinite(s.shut)); ok(shut.length > 0 && shut.every(s => s.shut > 0), shut.length + ' sides close as the fire grows (each when a flame lights there)'); }
{ clearFireCache(); const F2 = infernoFlames([], 0, 0, 0, { id: 'edge-a', bv: [0, 0] }); ok(JSON.stringify(edgeSides(F2)) === JSON.stringify(S), 'the same fire gives the same rim on every computer (it is worked out from the host\'s flames, nothing more is sent)'); }
ok(EDGE_DIRS >= 8 && near(EDGE_R, INFERNO.half / HU, 1e-6), 'the rim stands ' + EDGE_R + ' HU out — where a flame\'s damage box (INFERNO.half) ends');

// ── the view: the outline's slots on the rim, the carpet's on the flames, on High and Low ──
for (const q of ['High', 'Medium', 'Low']) { clearFireCache(); const v = createFireView({ hostNow: () => 0, quality: () => q, assets: false }), T0 = 7e6, list = [{ id: 'edge-a', kind: 'molotov', phase: 'fire', x: 0, y: 0, z: 0, firedAt: T0, bv: [0, 0] }, { id: 'edge-b', kind: 'incendiary', phase: 'fire', x: 60, y: 0, z: 0, firedAt: T0, bv: [0, 0] }];
  v.update(list, T0 + 16); const A = v.mesh.geometry.getAttribute('aA').array, B = v.mesh.geometry.getAttribute('aB').array;
  const slots = (k, f) => { const o = []; for (let i = BASE.fires + f * PER_FIRE; i < BASE.fires + (f + 1) * PER_FIRE; i++) if (A[i * 4 + 3] === K[k] && B[i * 4] > 0 && B[i * 4 + 2] > B[i * 4 + 1]) o.push(i); return o; };
  const out = slots('outline', 0), Fm = infernoFlames([], 0, 0, 0, list[0]);
  const fired = (T0 - (T0 + 16 - 1000)) / 1000;   // (the view's clock: seconds since its first update − 1 s)
  let onRim = 0; for (const i of out) { const x = A[i * 4], z = A[i * 4 + 2], te = B[i * 4 + 2], d = Math.min(...Fm.filter(f => fired + f[FL_T] / 1000 < te - 1e-6).map(f => Math.hypot(f[FL_X] - x, f[FL_Z] - z))); if (near(d, EDGE_R * HU, .02) || d > EDGE_R * HU * .5) onRim++; }
  ok(out.length > 0 && onRim === out.length, q + ': ' + out.length + ' outline tongues, every one on the rim (' + EDGE_R + ' HU off its flame, clear of every flame lit while it stands)');
  { const t1 = []; for (const i of out) t1.push(B[i * 4 + 2] - B[i * 4 + 1]); ok(t1.every(d => d > 0 && d <= INFERNO.life / 1000 + 1e-3) && t1.some(d => d < INFERNO.life / 1000 - .05), q + ': each tongue lives within its flame\'s ' + INFERNO.life / 1000 + ' s, those on a side a later flame fills end sooner (' + Math.min(...t1).toFixed(2) + ' s)'); }
  ok(slots('center', 0).length >= Fm.length * DENSITY[q].center * .99 && slots('iCenter', 1).length > 0 && slots('iOutline', 1).length > 0, q + ': the carpet on every flame (' + slots('center', 0).length + ' center sprites), the incendiary\'s carpet and rim');
  ok(q !== 'Low' || v.lights.every(l => !(l.intensity > 0)), q + ': no point light on Low (the floor fake instead)'); }

// ── CS2's files (when the install is here): the normals horizontal, the speeds ──
const CS2 = path.join(os.homedir(), 'CS2-extract'), VPK = path.join(CS2, 'game', 'game', 'csgo', 'pak01_dir.vpk'), S2V = path.join(CS2, 'tools', 's2v', 'Source2Viewer-CLI');
let files = 'CS2 install not here: the shipped numbers only';
if (existsSync(VPK) && existsSync(S2V)) { const tmp = mkdtempSync(path.join(os.tmpdir(), 'gd-molotov-edge-'));
  try { for (const f of ['fire_filler.vsnap_c', 'fire_edge.vsnap_c', 'molotov_groundfire_main_center.vpcf_c', 'molotov_groundfire_main_fancy.vpcf_c', 'incendiary_groundfire_main_center.vpcf_c', 'molotov_groundfire_outline.vpcf_c']) execFileSync(S2V, ['-i', VPK, '-f', 'particles/inferno_fx/' + f, '-o', tmp, '-d'], { stdio: 'ignore' });
    const rd = f => readFileSync(path.join(tmp, 'particles', 'inferno_fx', f), 'utf8');
    for (const sn of ['fire_filler', 'fire_edge']) { const t = rd(sn + '.vsnap'), blk = t.split('name = "normal"')[1].split('name = ')[0], v = [...blk.matchAll(/\[\s*([-\d.e]+),\s*([-\d.e]+),\s*([-\d.e]+)\s*\]/g)].map(m => +m[3]);
      ok(v.length > 100 && v.every(z => Math.abs(z) < .2), sn + '.vsnap: ' + v.length + ' normals, all in the floor\'s plane (|z| < 0.2)'); }
    for (const [k, f] of [['center', 'molotov_groundfire_main_center'], ['fancy', 'molotov_groundfire_main_fancy'], ['iCenter', 'incendiary_groundfire_main_center']]) { const t = rd(f + '.vpcf'), m = /C_INIT_VelocityFromNormal"[^}]*?m_fSpeedMin = ([-\d.]+)[^}]*?m_fSpeedMax = ([-\d.]+)/s.exec(t);
      ok(m && near(-+m[1], SYS[k].inward[0]) && near(-+m[2], SYS[k].inward[1]), f + ': VelocityFromNormal ' + (m ? m[1] + '…' + m[2] : '?') + ' = SYS.' + k + '.inward ' + SYS[k].inward.join('…')); }
    { const t = rd('molotov_groundfire_outline.vpcf'); ok(/m_bReplaceTextureWithGradient = true/.test(t) && /\[ 108, 10, 128 \]/.test(t) && /\[ 21, 21, 199 \]/.test(t), 'molotov_groundfire_outline: the gradient replaces its texture, purple (108,10,128) and blue (21,21,199) on it'); }
    files = 'CS2\'s files read back';
  } finally { rmSync(tmp, { recursive: true, force: true }); } }
// ── burnt out: the scorch (b13 fx2 review) — its shader branch sets its own picture and its darkening blend in code, not in a
// comment (its `cell` / `vBlend` sat after the `//`, so the scorch drew as red additive flame strokes for 45 s)
{ const src = readFileSync(new URL('../dist/gd-fire-view.js', import.meta.url), 'utf8'), line = src.split('\n').find(l => l.includes('the scorch on the floor (darkens)'));
  const idx = src.split('\n').indexOf(line), body = src.split('\n')[idx + 1] || '', code = body.split('//')[0];
  ok(/vBlend = 4\.0;/.test(code) && /cell = \$\{A_\.scorch\[0\]\}\.0;/.test(code), 'the scorch\'s branch picks its own picture (A_.scorch) and the darkening blend (vBlend 4) in code, not inside its comment');
  const glsl = src.slice(src.indexOf('void main() {'), src.lastIndexOf('gl_FragColor')).split('\n'); let bad = 0; for (const l of glsl) { const i = l.indexOf('//'); if (i >= 0 && /\)\s+(cell|vBlend|vTint|mode|a)\s*=\s*[^=;]+;/.test(l.slice(i)) && !/[`]/.test(l.slice(i))) bad++; }
  ok(bad === 0, 'no shader statement left inside a // comment (' + bad + ')'); }
console.log('PASS gd-molotov-edge · ' + n + ' checks (' + files + '; the carpet along the floor, the magenta rim on the fire\'s real boundary, Low keeps both)');
