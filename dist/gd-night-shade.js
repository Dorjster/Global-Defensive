// Night Defuse (gd-night.js) in the CS2 map's baked shader (cs2-render.js BAKED_PARS): two functions, both a skipped
// branch while uNight is 0 (a uniform: the same for every pixel) — every other mode draws exactly as before, with the
// same programs (no program changes between day and night, nothing compiled when a Night match starts).
//  · gdNightIrr(irr): CS2's baked light at night — its moonlit share (uNAmb, a cool blue) plus, where the lamp mask says a
//    lamp shines (gd-night.js lampMask: one texture read at the surface's spot, top-down, and the lamp's height so a pool
//    stays on its own floor), that share of the baked light again in the lamp's colour (uNLampK). CS2 baked its lamps into
//    that light, so their pools keep its shapes and shadows; the open ground the sky lit goes dark.
//  · gdSpots(n): the flashlights — FLASH.slots fixed spot slots (uNSpP position + range, uNSpD direction + cos of the
//    outer cone, uNSpC colour × power + cos of the inner cone; range 0 = off): a soft-edged cone, the distance falloff
//    and a range window, as three.js lights a Lambert surface. Fixed count: the cost never grows with the players.
import * as THREE from './three.module.js';
import { FLASH, LAMP_DOWN, LAMP_UP, LAMP_RGB_MAX } from './gd-night.js';
const N = FLASH.slots, black = (() => { const t = new THREE.DataTexture(new Uint8Array(4), 1, 1); t.needsUpdate = true; t.userData.shared = true; return t; })();
export const NIGHT_U = { uNight: { value: 0 }, uNAmb: { value: new THREE.Vector3(1, 1, 1) }, uNLampK: { value: 0 }, uNLamp: { value: black }, uNBox: { value: new THREE.Vector4(0, 0, 1, 1) }, uNY: { value: new THREE.Vector2(0, 1) },
  uNSpP: { value: new Float32Array(N * 4) }, uNSpD: { value: new Float32Array(N * 4) }, uNSpC: { value: new Float32Array(N * 4) } };
export const NIGHT_BLACK = black;
// The water's brightness (cs2-render.js cs2WaterMaterial: × this at the end; 1 by day — exactly as before).
export const NIGHT_WATER_U = { uNWater: { value: 1 } };
const f = v => (+v).toFixed(4);
// (1.9.7, the owner: "make flashlight so real") The beam across its cone — t: 0 at the outer edge … 1 at the inner angle.
// A torch's reflector throws a hot spot in the middle, a dimmer corona round it and a soft rim with a faint brighter ring
// (was one even disc with a smooth edge). CONE: [corona, hot, power, ring]; coneAt: the same on the CPU (gd-night-view.js).
export const CONE = Object.freeze({ corona: .2, hot: .95, pow: 2.4, ring: .05 });
export const coneAt = t => { t = Math.max(0, Math.min(1, t)); const s = x => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); }; return s(t / .16) * (CONE.corona + CONE.hot * Math.pow(t, CONE.pow)) + CONE.ring * s((t - .06) / .1) * (1 - s((t - .18) / .14)); };
const CONE_GLSL = `float gdCone( float c, float co, float ci ) { float t = clamp( ( c - co ) / max( ci - co, 1e-4 ), 0.0, 1.0 ); return smoothstep( 0.0, 0.16, t ) * ( ${f(CONE.corona)} + ${f(CONE.hot)} * pow( t, ${f(CONE.pow)} ) ) + ${f(CONE.ring)} * smoothstep( 0.06, 0.16, t ) * ( 1.0 - smoothstep( 0.18, 0.32, t ) ); }\n`;
export const NIGHT_PARS = 'uniform float uNight; uniform vec3 uNAmb; uniform float uNLampK; uniform sampler2D uNLamp; uniform vec4 uNBox; uniform vec2 uNY;\n'
  + `uniform vec4 uNSpP[ ${N} ]; uniform vec4 uNSpD[ ${N} ]; uniform vec4 uNSpC[ ${N} ];\n`
  + CONE_GLSL + 'vec3 gdNightIrr( vec3 irr, float sky ) { if ( uNight < 0.5 ) return irr; vec4 L = texture2D( uNLamp, ( vBakedW.xz - uNBox.xy ) * uNBox.zw );\n'
  + `  float dy = vBakedW.y - ( uNY.x + L.a * uNY.y ), v = smoothstep( ${f(-LAMP_DOWN * 1.25)}, ${f(-LAMP_DOWN)}, dy ) * ( 1.0 - smoothstep( 0.0, ${f(LAMP_UP)}, dy ) );\n`
  + `  return irr * ( uNAmb * clamp( sky, 0.0, 1.0 ) + uNLampK * ${f(LAMP_RGB_MAX)} * L.rgb * v ); }\n`
  + `vec3 gdSpots( vec3 n ) { if ( uNight < 0.5 ) return vec3( 0.0 ); vec3 s = vec3( 0.0 ); for ( int i = 0; i < ${N}; i ++ ) { vec4 P = uNSpP[ i ]; if ( P.w <= 0.0 ) continue;\n`
  + '  vec3 d = P.xyz - vBakedW; float r2 = max( dot( d, d ), 0.25 ), r = sqrt( r2 ); vec3 l = d / r; vec4 D = uNSpD[ i ], C = uNSpC[ i ]; float cone = gdCone( dot( - l, D.xyz ), D.w, C.w ); if ( cone <= 0.0 ) continue;\n'
  + `  float w = clamp( 1.0 - pow( r / P.w, 4.0 ), 0.0, 1.0 ); s += C.rgb * ( cone * w * w / ( r2 + ${f(FLASH.near)} ) ) * max( dot( n, l ), 0.0 ); } return s; }\n`;
// The same flashlights on what is not the map (1.9.7: agents, the guns they hold, guns and the bomb on the ground — the
// owner: "with no lights, items and agents are not visible"): gdSpotsAt(w, n) at a world spot, for a MeshStandardMaterial
// hook (skin-render.js, cs2-agents.js). At night those materials take no light from the scene (its fill, the sky,
// reflections): only these beams, and — agents — the moon where the sky is open. A skipped branch by day, the same
// programs day and night.
export const NIGHT_OBJ = { k: 1, wrap: .25 };
export const NIGHT_OBJ_U = { uNight: NIGHT_U.uNight, uNSpP: NIGHT_U.uNSpP, uNSpD: NIGHT_U.uNSpD, uNSpC: NIGHT_U.uNSpC, uNObjK: { value: NIGHT_OBJ.k } };
export const NIGHT_OBJ_PARS = `uniform float uNight; uniform float uNObjK; uniform vec4 uNSpP[ ${N} ]; uniform vec4 uNSpD[ ${N} ]; uniform vec4 uNSpC[ ${N} ];\n`
  + CONE_GLSL + `vec3 gdSpotsAt( vec3 w, vec3 n ) { vec3 s = vec3( 0.0 ); for ( int i = 0; i < ${N}; i ++ ) { vec4 P = uNSpP[ i ]; if ( P.w <= 0.0 ) continue;\n`
  + '  vec3 d = P.xyz - w; float r2 = max( dot( d, d ), 0.25 ), r = sqrt( r2 ); vec3 l = d / r; vec4 D = uNSpD[ i ], C = uNSpC[ i ]; float cone = gdCone( dot( - l, D.xyz ), D.w, C.w ); if ( cone <= 0.0 ) continue;\n'
  + `  float q = clamp( 1.0 - pow( r / P.w, 4.0 ), 0.0, 1.0 ); s += C.rgb * ( cone * q * q / ( r2 + ${f(FLASH.near)} ) ) * ( ${f(NIGHT_OBJ.wrap)} + ${f(1 - NIGHT_OBJ.wrap)} * max( dot( n, l ), 0.0 ) ); } return s * uNObjK; }\n`
  + 'vec3 gdObjW() { return cameraPosition - ( vec4( vViewPosition, 0.0 ) * viewMatrix ).xyz; }\n';
// Your own gun and arms at night (skin-render.js tier 'fp', fp-view.js armsShader): × uNFp — the moon where the sky above you
// is open and a little of your own beam's spill (skin-render.js fpLightTick sets it); nothing from the scene's lights, the
// map's daytime light probes (they made the hands sky-blue at night) or reflections.
export const NIGHT_FP = Object.freeze({ moon: .004, spill: .08, tint: [.8, .9, 1.25] });
export const NIGHT_FP_U = { uNight: NIGHT_U.uNight, uNFp: { value: new THREE.Vector3() } };
// One spot slot (k < FLASH.slots): at (x, y, z) toward (dx, dy, dz) (unit), colour × power, range (0: off).
export function setSpot(k, x, y, z, dx, dy, dz, r, g, b, range = FLASH.range, cosOuter = FLASH.cosOuter, cosInner = FLASH.cosInner) { const P = NIGHT_U.uNSpP.value, D = NIGHT_U.uNSpD.value, C = NIGHT_U.uNSpC.value, i = k * 4;
  P[i] = x; P[i + 1] = y; P[i + 2] = z; P[i + 3] = range; D[i] = dx; D[i + 1] = dy; D[i + 2] = dz; D[i + 3] = cosOuter; C[i] = r; C[i + 1] = g; C[i + 2] = b; C[i + 3] = cosInner; }
export const spotOff = k => { NIGHT_U.uNSpP.value[k * 4 + 3] = 0; };
export const spotsOn = () => { let c = 0; for (let k = 0; k < N; k++) if (NIGHT_U.uNSpP.value[k * 4 + 3] > 0) c++; return c; };
