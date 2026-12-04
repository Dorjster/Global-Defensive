// Night Defuse's night vision goggles (gd-night.js; switched by gd-night-view.js): one pass in the composer (graphics.js,
// after the bloom, before the last pass — GD matches only), off unless the goggles are on (a disabled pass is skipped:
// nothing by day, nothing in other modes). On the linear frame: its luminance × NV_GAIN through a soft shoulder, in a
// green phosphor tint; what is still over the top burns toward white-green (lamps, a flashlight in your face, muzzle
// flashes — the bloom before it already spread them, so they bloom harder through the goggles); grain that moves each
// frame and a round vignette. One texture read and ~30 ALU a pixel.
import * as THREE from './three.module.js';
import { Pass, FullScreenQuad } from './post/Pass.js';
export const NV_GAIN = 120;   // (× the darker night: the goggles show what they showed before)
export const NV_U = { on: false, uTime: { value: 0 }, uGain: { value: NV_GAIN } };
const VS = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }';
const FS = `uniform sampler2D tDiffuse; uniform float uTime; uniform float uGain; uniform float uAspect; varying vec2 vUv;
float nvHash( vec2 p ) { return fract( sin( dot( p, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ); }
void main() { vec4 t = texture2D( tDiffuse, vUv ); float l = dot( t.rgb, vec3( 0.2126, 0.7152, 0.0722 ) ) * uGain;
  float burn = max( l - 1.0, 0.0 ); l = l / ( 1.0 + 0.35 * l );
  float g = nvHash( floor( vUv * vec2( 960.0 * uAspect, 960.0 ) ) + fract( uTime * 13.37 ) * 97.0 ) - 0.5; l = max( l * ( 1.0 + g * 0.22 ) + g * 0.025, 0.0 );
  vec2 q = ( vUv - 0.5 ) * vec2( uAspect, 1.0 ); float vig = 1.0 - smoothstep( 0.42, 0.78, length( q ) );
  vec3 c = vec3( 0.16, 1.0, 0.22 ) * l * 1.35 + vec3( 0.75, 1.0, 0.7 ) * min( burn * 0.35, 2.0 );
  gl_FragColor = vec4( c * vig, t.a ); }`;
export class NightVisionPass extends Pass {
  constructor() { super(); this.isGdNv = true; this.enabled = false; this.needsSwap = true;
    this.mat = new THREE.ShaderMaterial({ uniforms: { tDiffuse: { value: null }, uTime: NV_U.uTime, uGain: NV_U.uGain, uAspect: { value: 16 / 9 } }, vertexShader: VS, fragmentShader: FS, depthTest: false, depthWrite: false });
    this.mat.name = 'GDNightVision'; this.quad = new FullScreenQuad(this.mat); }
  setSize(w, h) { this.mat.uniforms.uAspect.value = Math.max(1, w) / Math.max(1, h); }
  sync(gd = true) { this.enabled = !!gd && NV_U.on; }   // (per frame, graphics.js: on only while the goggles are)
  warm(renderer, target) { const was = renderer.getRenderTarget(); try { this.mat.uniforms.tDiffuse.value = null; renderer.setRenderTarget(target || null); this.quad.render(renderer); } finally { renderer.setRenderTarget(was); } }
  render(renderer, writeBuffer, readBuffer) { this.mat.uniforms.tDiffuse.value = readBuffer.texture; renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer); if (this.clear) renderer.clear(); this.quad.render(renderer); }
  dispose() { this.mat.dispose(); this.quad.dispose(); }
}
