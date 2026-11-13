// b10: the flashbang's screen effect (dist/gd-flash-view.js), CS2's way — node checks with a recording renderer:
// the white / burn-in curves and how the facing, distance and cover set them (arena-nades.js, batch 1's tuning
// unchanged), the composite per pixel (CS2's additive white + captured frame; the lerp switch), one copy per flash
// before the overlay, nothing drawn or copied while not flashed, nothing made across frames, the texture made again
// only on a resize, the fallback, and the hooks in graphics.js / arena-nades-view.js / lab.js.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from '../dist/three.module.js';
import { createFlashOverlay, flashMix, burnAlpha, FLASH_ADD } from '../dist/gd-flash-view.js';
import { flashBlind, stackFlash, flashWhite, FLASH } from '../dist/arena-nades.js';
const near = (a, b, e = 1e-9, m = '') => assert.ok(Math.abs(a - b) <= e, `${m} ${a} vs ${b}`);

// ── Curves: the white (batch 1, unchanged) and the burn-in on the same curve (CS:GO's screenshot alpha = overlay alpha) ──
assert.equal(FLASH.max, 4870); assert.equal(FLASH.sure, 3000); assert.equal(FLASH.fall, 1.4);
{ const st = { peak: 0, holdUntil: 0, fadeEnd: 0 }; stackFlash(st, { dur: 4870, peak: 1 }, 0);
  near(flashWhite(st, 0), 1, 0, 'instant whiteout at the pop'); near(flashWhite(st, 1870), 1, 0, 'solid while more than 3 s is left');
  near(flashWhite(st, 1870 + 1500), .25, 1e-12, 'then (left / 3 s)²'); near(flashWhite(st, 4870), 0, 0, 'clear at the end');
  for (let t = 0; t <= 4870; t += 10) { const w = flashWhite(st, t); near(burnAlpha(w, st.peak), w, 0, 'burn-in = white by default'); }
  // a slower burn-in when asked (__infra.flashBurnExp < 2): never under the white, the same at the start and the end
  for (let t = 1870; t < 4870; t += 50) { const w = flashWhite(st, t), b = burnAlpha(w, 1, 1.5); assert.ok(b >= w - 1e-12 && b <= 1, 'slower burn-in ≥ white'); near(b, ((4870 - t) / 3000) ** 1.5, 1e-9); }
  near(burnAlpha(0, 1, 1.5), 0, 0); near(burnAlpha(1, 1, 1.5), 1, 0); }
// a short flash (D < 3 s) never goes solid; a flash from behind tops out at 200/255
{ const st = { peak: 0, holdUntil: 0, fadeEnd: 0 }; stackFlash(st, { dur: 1500, peak: 1 }, 0); near(flashWhite(st, 0), .25, 1e-12, 'D = 1.5 s starts at a quarter'); }
// intensity: facing, distance and line of sight (the host's / viewer's flashBlind — tiers, fall-off, walls)
{ const at = (dx, dz, d = 100) => flashBlind([], 0, 1, 0, -d, 1, 0, dx, 0, dz);
  const f = at(1, 0), side = at(.5, Math.sqrt(.75)), away = at(-1, 0);
  assert.ok(f.dur > side.dur && side.dur > away.dur && away.dur > 0, 'facing > side > behind');
  near(away.peak, 200 / 255, 1e-12, 'behind: CS’s maxAlpha 200'); near(f.peak, 1, 0);
  assert.ok(at(1, 0, 400).dur < f.dur && at(1, 0, 4000).dur === 0, 'falls off with distance, nothing past the radius');
  const wall = [{ min: [-60, -50, -50], max: [-50, 50, 50] }];
  const behindWall = flashBlind(wall, 0, 1, 0, -100, 1, 0, 1, 0, 0); assert.ok(behindWall.dur < f.dur, 'a wall in between cuts it (' + behindWall.dur + ')'); }

// ── The composite per pixel: CS2's additive white over (1 − s)·live + s·frozen; the lerp switch ──
assert.equal(FLASH_ADD, 1);
for (const [live, frozen, w, s] of [[.4, .1, .25, .25], [.4, .9, .5, .5], [0, 0, 0, 0], [.7, .2, 1, 1], [.3, .6, .1, .3]]) {
  near(flashMix(live, frozen, w, s, 1), Math.min(1, (1 - s) * live + s * frozen + w), 1e-12, 'additive');
  near(flashMix(live, frozen, w, s, 0), (1 - w) * ((1 - s) * live + s * frozen) + w, 1e-12, 'lerp'); }
near(flashMix(.4, .4, .5, .5, 1), .9, 1e-12, 'mid-grey at a = .5 (CS2): far whiter than the lerp'); near(flashMix(.4, .4, .5, .5, 0), .7, 1e-12);
near(flashMix(.4, .9, 0, 0, 1), .4, 0, 'not flashed: the live picture untouched');

// ── The overlay with a recording renderer ──
function fakeRenderer() { const log = []; let W = 1280, H = 800;
  const r = { log, autoClear: true, info: { autoReset: true, render: { calls: 0 } }, resize(w, h) { W = w; H = h; },
    getDrawingBufferSize(v) { log.push('size'); return v.set(W, H); }, setRenderTarget(t) { log.push('target:' + t); },
    copyFramebufferToTexture(t, p) { log.push('copy'); assert.equal(p.x, 0); assert.equal(p.y, 0); assert.equal(t.image.width, W); assert.equal(t.image.height, H); },
    render(sc, cam) { log.push('render'); assert.equal(r.autoClear, false, 'never clears the frame under it'); assert.equal(r.info.autoReset, false, 'leaves the frame stats'); r.info.render.calls++; },
    initTexture() { log.push('init'); }, compile() { log.push('compile'); }, getContext() { return { getError: () => 0 }; } };
  return r; }
{ const R = fakeRenderer(), ov = createFlashOverlay(R); assert.ok(ov && ov.active());
  ov.warm(); assert.deepEqual(ov.stats.tex, [1280, 800], 'the texture made at the loading'); const tex = ov.texture;
  assert.equal(tex.isFramebufferTexture, true); assert.equal(tex.internalFormat, 'RGB8'); assert.equal(tex.colorSpace, THREE.NoColorSpace); assert.equal(tex.generateMipmaps, false);
  const m = ov.material; assert.equal(m.blending, THREE.CustomBlending); assert.equal(m.blendSrc, THREE.OneFactor); assert.equal(m.blendDst, THREE.OneMinusSrcAlphaFactor); assert.equal(m.depthTest, false); assert.equal(m.depthWrite, false);
  assert.ok(!/colorspace_fragment|tonemapping_fragment/.test(m.fragmentShader), 'raw display values in and out');
  // not flashed: nothing at all
  R.log.length = 0; for (let i = 0; i < 1000; i++) { ov.set(0, 0); ov.draw(); } assert.deepEqual(R.log, [], 'not flashed: no copy, no draw, not even a size query');
  // a flash: the copy first, then the overlay, in the same draw(); one copy only
  ov.capture(); ov.set(1, 1); R.log.length = 0; ov.draw(); const i = R.log.indexOf('copy'), j = R.log.indexOf('render');
  assert.ok(i >= 0 && j > i, 'the frame grabbed before the overlay: ' + R.log.join(',')); assert.equal(R.log.filter(x => x === 'copy').length, 1); assert.equal(R.autoClear, true); assert.equal(R.info.autoReset, true);
  const mesh = ov.mesh, U = m.uniforms; R.log.length = 0; R.info.render.calls = 0;
  for (let k = 0; k < 1000; k++) { ov.set(1 - k / 1000, 1 - k / 1000); ov.draw(); }
  assert.equal(R.log.filter(x => x === 'copy').length, 0, 'one copy per flash'); let want = 0; for (let k = 0; k < 1000; k++) if (1 - k / 1000 > .002) want++; assert.equal(R.info.render.calls, want, 'one draw a frame while flashed (none once under .002)');
  assert.equal(ov.texture, tex); assert.equal(ov.mesh, mesh); assert.equal(m.uniforms, U); assert.equal(U.uShot.value, tex, 'nothing made across frames');
  // the uniforms: white and burn-in, additive by default, the lerp with __infra.flashAdd = 0
  ov.set(.5, .4); ov.draw(); near(U.uW.value, .5, 0); near(U.uS.value, .4, 0); near(U.uK.value, 0, 0);
  globalThis.__infra = { flashAdd: 0 }; ov.draw(); near(U.uK.value, 1, 0); delete globalThis.__infra; ov.draw(); near(U.uK.value, 0, 0);
  // a resize while flashed: the texture made again (its picture lost: white only until the next flash)
  R.resize(1000, 600); ov.draw(); assert.notEqual(ov.texture, tex); assert.deepEqual(ov.stats.tex, [1000, 600]); near(U.uS.value, 0, 0, 'no picture after a resize');
  ov.capture(); ov.draw(); near(U.uS.value, .4, 0); const t2 = ov.texture; ov.draw(); assert.equal(ov.texture, t2, 'not again without a resize');
  // clear: let go of; the next flash makes it again
  ov.clear(); assert.equal(ov.texture, null); R.log.length = 0; ov.draw(); assert.deepEqual(R.log, []); ov.capture(); ov.set(1, 1); ov.draw(); assert.ok(ov.texture && R.log.includes('copy'));
  // a stacked weaker flash that doesn't lengthen the white-out grabs nothing (the view's rule: capture only when fadeEnd grew)
  const st = { peak: 0, holdUntil: 0, fadeEnd: 0 }; let fe0 = st.fadeEnd; stackFlash(st, { dur: 4000, peak: 1 }, 0); assert.ok(st.fadeEnd > fe0);
  fe0 = st.fadeEnd; stackFlash(st, { dur: 1000, peak: 1 }, 500); assert.ok(!(st.fadeEnd > fe0), 'weaker: no new grab'); }
// fallback: no renderer, or a copy that fails
assert.equal(createFlashOverlay(null), null); assert.equal(createFlashOverlay({}), null);
{ const R = fakeRenderer(); R.copyFramebufferToTexture = () => { throw Error('no'); }; const ov = createFlashOverlay(R); ov.capture(); ov.set(1, 1); ov.draw(); assert.equal(ov.active(), false, 'a failed copy: the div takes over'); R.log.length = 0; ov.draw(); assert.deepEqual(R.log, []); }
{ const R = fakeRenderer(); let q = [1282, 1281]; R.getContext = () => ({ getError: () => q.shift() || 0 }); const ov = createFlashOverlay(R); ov.capture(); ov.set(1, 1); ov.draw(); assert.equal(ov.active(), true, 'stale GL errors from earlier code drained: not blamed on the copy'); assert.equal(ov.stats.draws, 1); assert.equal(ov.white, 1, 'the white getter'); }
{ const R = fakeRenderer(); R.getContext = () => ({ getError: () => 1282 }); const ov = createFlashOverlay(R); ov.capture(); ov.set(1, 1); ov.draw(); assert.equal(ov.active(), false, 'a GL error on the first copy: the div'); }

// ── The hooks ──
const gfx = readFileSync(new URL('../dist/graphics.js', import.meta.url), 'utf8'), nv = readFileSync(new URL('../dist/arena-nades-view.js', import.meta.url), 'utf8'), lab = readFileSync(new URL('../dist/lab.js', import.meta.url), 'utf8');
assert.match(gfx, /else renderer\.render\(scene, camera\);\n\s*scene\.userData\.gdFlash\?\.draw\(\);/, 'graphics.js draws it right after the frame (every preset, Low included)');
assert.match(nv, /from '\.\/gd-flash-view\.js'/); assert.match(nv, /flashable\(\)\) \{ const fe0 = FL\.fadeEnd; stackFlash\(FL, B, performance\.now\(\)\); if \(FL\.fadeEnd > fe0\) flashView\(\)\?\.capture\(\)/, 'a grab only when the white-out lengthens');
assert.match(nv, /ov\?\.active\(\)\) \{ ov\.set\(w, burnAlpha\(w, FL\.peak/); assert.match(nv, /warm\(post\) \{ flashView\(\)\?\.warm\(\);/);
assert.match(nv, /blind\(\) \{ return flashWhite\(FL, performance\.now\(\)\); \}/, 'the nade view reports the white (the div is pinned at 0 under WebGL)');
assert.match(nv, /flashBurnExp \?\? 1\.5\)/, 'the burn-in fades a little slower than the white by default');
assert.match(lab, /blind:\(\)=>nadeView\?\.blind\?\.\(\)\?\?/, 'weapons.js blind kill: read from the nade view, not the #gd-flash div');
assert.ok(!/blind:\(\)=>\+\(document\.getElementById\('gd-flash'\)/.test(lab), 'lab.js no longer reads blindness from the div first');
{ const pr = readFileSync(new URL('../dist/arena-practice.js', import.meta.url), 'utf8'); assert.match(pr, /afterRender\(\) \{ if \(pipOn && !\(scene\.userData\.gdFlash\?\.white > 0\)\) drawPip\(\); \}/, 'the practice picture is not drawn over the white-out'); }
assert.match(lab, /flashable:\(\)=>!spectator\?\.on\|\|\(!!spectator\.watched&&!spectator\.camOn\)/, 'the living and in-eye spectators only');
console.log('gd-flash-view: all checks passed');
