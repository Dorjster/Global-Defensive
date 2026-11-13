// Global Defensive: the flashbang's screen effect, CS2's way (b10, gd-plans/b10/spec.md). One full-screen WebGL draw,
// after the whole 3D frame (post-processing and the view model included) and under the page's HUD, which stays visible
// above it as CS2's does.
//  · Burn-in: CS2's own overlay shader (materials/effects/flashbang_overlay/csgo_flashbang_overlay) samples a texture it
//    is handed at run time: the frame captured when the flash takes hold (CS:GO's screenshot of the finished 3D frame).
//    Here: one GPU copy of the canvas (copyFramebufferToTexture) on the frame a flash lengthens your white-out, before
//    that frame's overlay is drawn. A weaker flash that does not lengthen it does not grab a new one.
//  · White: CS2's materials/effects/flashbang_white is additive and unlit, so it is ADDED to the screen. Drawn with the
//    captured frame at the same alpha: out = (1 − s)·live + s·frozen + w·white, clamped at white. That clamp is the
//    washed-out, low-contrast recovery; CS2 ships no flash bloom, desaturation, blur or chromatic aberration, and no
//    black flash. FLASH_ADD = 0 (live: __infra.flashAdd = 0) gives batch 1's plain fade to white instead:
//    out = lerp(lerp(live, frozen, s), white, w).
//  · Curves: w is arena-nades.js flashWhite (solid while more than 3 s is left, then the square of the time left); the
//    burn-in s uses the same curve (CS:GO's m_flFlashScreenshotAlpha = m_flFlashOverlayAlpha). Because the white is
//    added, the frozen frame only shows once the white is under about a half, and stays until the end: the lingering
//    ghost. The burn-in fades a little slower than the white (the user's spec: the frozen frame outlasts the white):
//    s = peak · (left / 3 s)^1.5, from arena-nades-view.js; __infra.flashBurnExp = 2 gives CS:GO's same-curve fade.
// Cost: not flashed, one comparison a frame. Flashed (at most 4.87 s): one full-screen draw with one texture read per
// pixel, on every preset (Low included: no composer needed), and one copy per flash. Nothing made per frame: the
// texture (one RGB8 drawing-buffer-sized picture) is made at the match's loading (warm), again only on a resize.
// Fallback (no renderer, or the copy fails): the caller keeps its white div (active() false).
import * as THREE from './three.module.js';

export const FLASH_ADD = 1;
const MIN = .002;
// What one pixel becomes (per channel, 0…1): the shader's output and the blend below, as the GPU does it — for tests.
// k: 1 − add (0 = CS2's additive white, 1 = fade to white).
export function flashMix(live, frozen, w, s, add = FLASH_ADD) {
  const k = (1 - add) * w, rgb = s * frozen * (1 - k) + w, a = 1 - (1 - s) * (1 - k);
  return Math.min(1, rgb + live * (1 - a));
}
// The burn-in's alpha from the white's (w = peak · (left / 3 s)²): the same by default; exp < 2 fades it slower.
export function burnAlpha(w, peak, exp = 2) {
  if (!(w > 0) || !(peak > 0)) return 0; if (exp === 2 || w >= peak) return Math.min(w, peak);
  return peak * Math.pow(w / peak, exp / 2);
}

const VERT = 'varying vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }';
const FRAG = 'uniform sampler2D uShot; uniform float uW; uniform float uS; uniform float uK; varying vec2 vUv;\n' +
  'void main() { vec3 f = texture2D(uShot, vUv).rgb; float k = uK * uW; gl_FragColor = vec4(uS * f * (1. - k) + vec3(uW), 1. - (1. - uS) * (1. - k)); }';

export function createFlashOverlay(renderer, { T = THREE } = {}) {
  if (!renderer || typeof renderer.copyFramebufferToTexture !== 'function') return null;
  const SIZE = new T.Vector2(), POS = new T.Vector2(0, 0);
  const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const U = { uShot: { value: null }, uW: { value: 0 }, uS: { value: 0 }, uK: { value: 0 } };
  // (the canvas holds display values already: read and written back raw — no colour-space or tone-mapping chunk)
  const mat = new T.ShaderMaterial({ uniforms: U, vertexShader: VERT, fragmentShader: FRAG, depthTest: false, depthWrite: false, transparent: true, toneMapped: false,
    blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor });
  const quad = new T.Mesh(geo, mat); quad.frustumCulled = false;
  const QS = new T.Scene(), QC = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); QS.add(quad); QS.matrixWorldAutoUpdate = false; quad.matrixAutoUpdate = false; quad.updateMatrixWorld(true);
  let tex = null, w = 0, s = 0, pending = false, shot = false, ok = true, checked = false, copies = 0, draws = 0;
  const size = () => { renderer.getDrawingBufferSize(SIZE); return SIZE; };
  function make() {   // (the captured frame's texture at the drawing buffer's size; only at warm or on a resize)
    const z = size(), W = Math.max(1, z.x | 0), H = Math.max(1, z.y | 0); if (tex && tex.image.width === W && tex.image.height === H) return false;
    tex?.dispose(); tex = new T.FramebufferTexture(W, H); tex.format = T.RGBFormat; tex.internalFormat = 'RGB8'; tex.colorSpace = T.NoColorSpace; tex.generateMipmaps = false; tex.minFilter = tex.magFilter = T.NearestFilter; U.uShot.value = tex; shot = false; return true;
  }
  return {
    // A flash took hold this frame (it lengthened the white-out): grab the finished frame at the next draw().
    capture() { pending = true; },
    // This frame's white and burn-in alpha (0…1).
    set(white, burn) { w = white > MIN ? white : 0; s = burn > MIN ? burn : 0; },
    // After the frame's render (graphics.js): the grab, then the overlay. Nothing when not flashed.
    draw() {
      if (!ok || (!pending && w === 0)) return;
      const z = size(); if (!tex || tex.image.width !== (z.x | 0) || tex.image.height !== (z.y | 0)) make();
      if (pending) { pending = false; const gl = checked ? null : renderer.getContext?.();   // (first copy only: errors left by earlier code drained first, so only the copy's own error counts)
        try { if (gl) for (let i = 0; i < 16 && gl.getError() !== 0; i++); renderer.setRenderTarget(null); renderer.copyFramebufferToTexture(tex, POS); shot = true; copies++;
          if (gl) { checked = true; if (gl.getError() !== 0) { shot = false; ok = false; return; } } } catch { shot = false; ok = false; return; } }
      if (w === 0) return;
      const add = globalThis.__infra?.flashAdd; U.uK.value = 1 - (add === 0 || add === false ? 0 : add == null ? FLASH_ADD : Math.max(0, Math.min(1, +add) || 0));
      U.uW.value = w; U.uS.value = shot ? s : 0;
      const ac = renderer.autoClear, info = renderer.info, ar = info?.autoReset; renderer.autoClear = false; if (info) info.autoReset = false;
      try { renderer.render(QS, QC); draws++; } finally { renderer.autoClear = ac; if (info) info.autoReset = ar; }
    },
    // At the match's loading: the texture made and the shader compiled, so the first flash costs no hitch.
    warm() { try { make(); renderer.initTexture?.(tex); renderer.compile?.(QS, QC); } catch {} },
    // Leaving the match: the texture let go of (made again at the next warm or flash).
    clear() { w = s = 0; pending = false; shot = false; tex?.dispose(); tex = null; U.uShot.value = null; },
    dispose() { this.clear(); geo.dispose(); mat.dispose(); },
    active() { return ok; },
    get white() { return w; },   // (this frame's white, 0…1; nothing made)
    get stats() { return { copies, draws, w, s, shot, tex: tex ? [tex.image.width, tex.image.height] : null }; },
    get texture() { return tex; }, get material() { return mat; }, get mesh() { return quad; },
  };
}
