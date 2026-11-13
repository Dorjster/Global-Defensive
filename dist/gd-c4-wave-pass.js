// Global Defensive · the C4 explosion wave on screen (b9): one full-screen pass in a GD composer (graphics.js, after the
// scene and its smoke, before the exposure, the glow and the output), on only while a wave is up (a disabled pass costs
// nothing). State: WAVE_POST, written by gd-c4-wave-view.js (the boom, the host's clock, Low or not, the warp picture).
//
// What it draws (gd-plans/b9/spec.md §1; the recording's frames 7.583–7.75 s):
//   (a) CS2's explosion_c4_distort01d_1k: a camera-facing refraction disc at the bomb, radius r(t) = 225 + 2100 t HU, 0.75 s,
//       refract −0.5 through the warp picture warp5_explosion (imported by tools/import-cs2-c4fx.mjs; else a procedural ring
//       of the same dome shape), tint 255,195,158 at its alpha (.25, faded over its life with bias .667). Depth-tested at the
//       bomb's plane: only what lies beyond the bomb is bent (the recording: the near wall is not), never your gun and hands
//       (the viewmodel is drawn at depth 0…0.01: weapons.js onTop) and never the HUD (it is the page, not the canvas).
//   (b) the moment the front reaches the camera: a radial smear away from the bomb's screen point (zoom blur, 8 taps; Low:
//       4 taps for 0.15 s) for 0.25 s, its strength ∝ e^(−d/1500 HU), and the picture brighter by 12 % fading over 0.3 s
//       (the recording: luma +14 %, the world smeared outward, the viewmodel sharp). Shake: not done (SDK only, low confidence).
//   Low / Very Low: no (a) here — gd-c4-wave-view.js draws an additive ring sprite instead.
// Cost while on: one full-screen pass, ≤ 1 + 1 + 8 × 2 texture reads a pixel, for under a second. Nothing allocated per frame.
import * as THREE from './three.module.js';
import { Pass, FullScreenQuad } from './post/Pass.js';
import { WAVE, waveRadius, spriteAlpha, HU } from './gd-c4-blast.js';

export const WAVE_POST = { alive: -1e9, stats: { on: 0, drawn: 0, depth: 0, a: 0, smear: 0 }, boom: null, clock: () => Date.now(), low: false, warp: null, smearK: .2, refractK: 1 };
const VS = `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }`;
const FS = `uniform sampler2D tDiffuse; uniform sampler2D tDepth; uniform sampler2D tWarp; uniform float uHasDepth; uniform float uHasWarp;
uniform vec2 uC; uniform float uRs; uniform float uAspect; uniform float uZb; uniform float uRw; uniform float uNear; uniform float uFar; uniform float uA; uniform vec3 uTint;
uniform vec2 uSC; uniform float uSmear; uniform float uExpo; uniform int uTaps; varying vec2 vUv;
float dist( float d ) { return ( uNear * uFar ) / ( uFar - ( uFar - uNear ) * d ); }
bool vm( vec2 uv ) { return uHasDepth > 0.5 && texture2D( tDepth, uv ).r < 0.0101; }
vec4 warpAt( vec2 t ) { if ( uHasWarp > 0.5 ) return texture2D( tWarp, t );
  vec2 p = t * 2.0 - 1.0; float r = length( p ), a = exp( -pow( ( r - 0.72 ) / 0.16, 2.0 ) ) * smoothstep( -0.42, -0.25, p.y );
  vec2 n = r > 1e-4 ? p / r : vec2( 0.0 ); return vec4( n * 0.5 + 0.5, 0.5, a ); }
void main() {
  vec4 base = texture2D( tDiffuse, vUv ); if ( vm( vUv ) ) { gl_FragColor = base; return; }
  vec3 col = base.rgb;
  if ( uA > 0.0 ) { vec2 p = ( vUv - uC ) * vec2( uAspect, 1.0 ); float rho = length( p ) / uRs;
    bool beyond = uHasDepth < 0.5 || dist( texture2D( tDepth, vUv ).r ) > uZb - uRw;   // (inside the wave's shell: beyond the bomb, or nearer by less than the front's radius — a wall beside the bomb bends too, the near wall not)
    if ( rho < 1.0 && beyond ) { vec4 w = warpAt( 0.5 + p / uRs * 0.5 ); vec2 n = ( w.rg * 2.0 - 1.0 ) * w.a; float m = clamp( w.a + 0.6 * smoothstep( 1.0, 0.35, rho ), 0.0, 1.0 );
      vec2 suv = clamp( vUv + n * uA * uRs * vec2( 1.0 / uAspect, 1.0 ), vec2( 0.001 ), vec2( 0.999 ) ); if ( !vm( suv ) ) col = texture2D( tDiffuse, suv ).rgb;
      // the refracted picture smeared outward from the bomb (REC 7.583 s: the far building radially smeared and washed out)
      vec2 rd = ( vUv - uC ) * uA * m * 0.35; vec3 s = col; float k = 1.0; for ( int i = 1; i <= 6; i++ ) { vec2 q = clamp( suv - rd * float( i ) / 6.0, vec2( 0.001 ), vec2( 0.999 ) ); if ( vm( q ) ) continue; s += texture2D( tDiffuse, q ).rgb; k += 1.0; } col = s / k;
      col = mix( col, col * uTint * 1.45, clamp( uA * m * 1.6, 0.0, 1.0 ) ); } }
  if ( uSmear > 0.0 ) { vec2 dir = vUv - uSC; vec3 s = col; float n = 1.0;
    for ( int i = 1; i <= 8; i++ ) { if ( i > uTaps ) break; vec2 q = clamp( vUv - dir * uSmear * float( i ) / float( uTaps ), vec2( 0.001 ), vec2( 0.999 ) ); if ( vm( q ) ) continue; s += texture2D( tDiffuse, q ).rgb; n += 1.0; }
    col = s / n; }
  col = col * ( 1.0 + uExpo ) + uExpo * 0.35 * uTint;   // (brighter and washed warm: REC luma +14 %)
  gl_FragColor = vec4( col, base.a ); }`;
const V3 = new THREE.Vector3(), VC = new THREE.Vector3();
export class C4WavePass extends Pass {
  constructor(camera) { super(); this.camera = camera; this.enabled = false; this.needsSwap = true;
    this.uniforms = { tDiffuse: { value: null }, tDepth: { value: null }, tWarp: { value: null }, uHasDepth: { value: 0 }, uHasWarp: { value: 0 }, uC: { value: new THREE.Vector2(.5, .5) }, uRs: { value: 0 }, uAspect: { value: 1 }, uZb: { value: 1 }, uRw: { value: 0 }, uNear: { value: .1 }, uFar: { value: 1000 },
      uA: { value: 0 }, uTint: { value: new THREE.Vector3(WAVE.tint[0] / 255, WAVE.tint[1] / 255, WAVE.tint[2] / 255) }, uSC: { value: new THREE.Vector2(.5, .5) }, uSmear: { value: 0 }, uExpo: { value: 0 }, uTaps: { value: 8 } };
    this.material = new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: VS, fragmentShader: FS, depthTest: false, depthWrite: false }); this.fsQuad = new FullScreenQuad(this.material); }
  // On only while a wave shows (graphics.js, every frame): its uniforms for this frame.
  sync(gd = true) { this.enabled = false; if (gd) WAVE_POST.alive = performance.now();   // (alive: a composer draws this pass — gd-c4-wave-view.js draws its sprite and flash only when none does)
    const b = WAVE_POST.boom, cam = this.camera; if (!gd || !b || !cam) return false; const t = (WAVE_POST.clock() - b.at) / 1000; if (!(t >= 0) || t > 3) return false;
    const U = this.uniforms; cam.updateMatrixWorld(); V3.set(b.x, (b.y || 0) + 1, b.z); const dHU = V3.distanceTo(cam.getWorldPosition(VC)) / HU;
    V3.applyMatrix4(cam.matrixWorldInverse); const zb = -V3.z, P = cam.projectionMatrix.elements;
    const life = WAVE_POST.low ? WAVE.smearLow : WAVE.smear, tA = Math.max(0, dHU - WAVE.r0) / WAVE.v, ts = t - tA;
    const a = WAVE_POST.low ? 0 : spriteAlpha(t) * -WAVE.refract * WAVE_POST.refractK, sm = ts >= 0 && ts < life ? (1 - ts / life) * WAVE_POST.smearK * Math.exp(-dHU / 1500) : 0, ex = ts >= 0 && ts < WAVE.expoLife ? WAVE.expo * (1 - ts / WAVE.expoLife) : 0;
    if (!(a > 0) && !(sm > 0) && !(ex > 0)) return false;
    if (zb > cam.near) { const nx = (P[0] * V3.x + P[8] * V3.z) / zb, ny = (P[5] * V3.y + P[9] * V3.z) / zb; U.uC.value.set(nx * .5 + .5, ny * .5 + .5); U.uSC.value.copy(U.uC.value); U.uRs.value = waveRadius(t) * HU * P[5] / (2 * zb); U.uRw.value = Math.min(waveRadius(t) * HU * .85, Math.max(0, zb - cam.near * 4)); U.uA.value = a; }
    else { U.uA.value = 0; U.uRw.value = 0; U.uSC.value.set(.5, .5); }   // (the bomb behind you: no disc; the smear from the middle)
    U.uZb.value = zb; U.uNear.value = cam.near; U.uFar.value = cam.far; U.uAspect.value = cam.aspect || 1; U.uSmear.value = sm; U.uExpo.value = ex; U.uTaps.value = WAVE_POST.low ? 4 : 8;
    U.tWarp.value = WAVE_POST.warp; U.uHasWarp.value = WAVE_POST.warp ? 1 : 0; this.enabled = true; const S = WAVE_POST.stats; S.on++; S.a = U.uA.value; S.smear = sm; return true; }   // (stats: tests)
  render(renderer, writeBuffer, readBuffer) { const U = this.uniforms; U.tDiffuse.value = readBuffer.texture; U.tDepth.value = readBuffer.depthTexture || null; U.uHasDepth.value = readBuffer.depthTexture ? 1 : 0; WAVE_POST.stats.drawn++; if (readBuffer.depthTexture) WAVE_POST.stats.depth++;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer); this.fsQuad.render(renderer); }
  // Its program now (behind the loading card), never at the first wave.
  warm(renderer, rt) { if (!rt) return; const U = this.uniforms, tmp = new THREE.WebGLRenderTarget(1, 1); U.tDiffuse.value = rt.texture; U.tDepth.value = rt.depthTexture || null; U.uHasDepth.value = rt.depthTexture ? 1 : 0; const was = renderer.getRenderTarget(); try { renderer.setRenderTarget(tmp); this.fsQuad.render(renderer); } finally { renderer.setRenderTarget(was); tmp.dispose(); U.tDiffuse.value = U.tDepth.value = null; } }
  dispose() { this.material.dispose(); this.fsQuad.dispose(); }
}
