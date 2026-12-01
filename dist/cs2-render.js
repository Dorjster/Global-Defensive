// How a Counter-Strike 2 map looks (its own walls, floors and props with their textures), on the client: converted on
// the host's computer from the game's files (<cs2 extract folder>/build/convert_world.py — never shipped) into
// user-assets/maps/<id>.glb, listed in the import's manifest (models.maps) and served by the room like every imported
// model. The collision stays the map file's (cs2-map.js); this is only what is drawn in place of its plain columns.
// Loaded on the loading screen, textures uploaded there; one map's look is kept at a time.
import * as THREE from './three.module.js';
import { gltfLoader } from './gltf-loader.js';
import { userAssets, userAssetURL } from './user-assets.js';
import { borrowDoorMaps, tintDoor, doorStages, lightUnbaked } from './gd-door-look.js';   // (1.9.4: doors' tints and pictures, breakable doors' damage models)
import { mapFileOf, ARENA_MAPS } from './arena-maps.js'; import { modeOffHit } from './bsp-map.js'; import { islandsOf, sizeOf, dupCut, modeCut, doorTurn, seeThroughName } from './look-cuts.js';
import { anisotropy } from './texture-quality.js'; import { EXPOSURE_U, BAKED_LIGHTS_U, BAKED_LIGHT_N, setLook, GD_LOOK, EXPOSURE_KEY, EXPOSURE_KEY_FIT } from './gd-exposure.js'; /* (v53 LOOK: CS2's auto exposure and bloom per map — gd-exposure.js) */ import { gdPresetNow } from './gd-preset.js'; /* (v53 stage 6: Very Low's 512 px texture cap on the map's own pictures too) */ import { loadPreferences } from './player-preferences.js'; import { walkFixed } from './render-optimizer.js'; import { noteProgress } from './load-progress.js';

let kept = null; const loading = new Map(), none = new Set();   // kept: { id, root, textures, meshes }; none: maps without a look (or whose look failed)
// CS2's textures are made for its own baked light (soft, with ambient occlusion); under this game's sun and sky their
// light plaster would burn out to white: a little darker. (Only for a look without its baked light.)
const LIT = .75;
// Where CS2's auto exposure sits in its range when a map has no exposure of its own fitted (install_look.py: post.use,
// fitted to CS2's own footage of the map — Mirage at the top of its range, Dust II and Nuke at the bottom): the top.
export const EXPOSURE_AT = 1;
// CS2's baked light (convert_world.py, lm_pack.py): the light map (RGB = irradiance / scale, gamma 2.2; A = where the
// sun reaches) on what has light-map UVs, the same per vertex (vertex colour: irradiance / scale, A = sun) on the
// props CS2 lights from probes. A surface's light = irradiance + the sun (its colour × brightness × facing × reach),
// rolled off softly (CS2 tone-maps its scenes), times its texture. No light loop, no shadow map: the cheapest shading
// there is, and CS2's own light and shadows (props sit in their shadows instead of floating on flat light).
export const BAKED = { uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSun: { value: new THREE.Color(1, 1, 1) }, uLScale: { value: 4 }, uExposure: { value: .6 }, uWhite: { value: 4 }, uSunMask: { value: null }, uHasMask: { value: 0 },
  uPSh: { value: null }, uPShMat: { value: new THREE.Matrix4() }, uPShOn: { value: 0 }, uPShSpan: { value: 2048 }, uPShDebug: { value: 0 },
  uSunK: { value: 1 }, uExpTex: EXPOSURE_U.uExpTex, uExpOn: EXPOSURE_U.uExpOn, uBPLp: BAKED_LIGHTS_U.uBPLp, uBPLc: BAKED_LIGHTS_U.uBPLc, uGrade: { value: 0 }, uCurveA: { value: new THREE.Vector4() }, uCurveB: { value: new THREE.Vector4() }, uLut: { value: null }, uLutOn: { value: 0 },
  uFreeze: { value: 0 }, uFogOn: { value: 0 }, uFogG: { value: new THREE.Vector4() }, uFogGH: { value: new THREE.Vector4() }, uFogGc: { value: new THREE.Color(0, 0, 0) }, uFogC: { value: new THREE.Vector4() }, uFogCH: { value: new THREE.Vector4() }, uFogCc: { value: new THREE.Color(0, 0, 0) },
  uNmY: { value: 1 }, uLmDir: { value: null }, uDirOn: { value: 0 }, uDirFlip: { value: new THREE.Vector2(1, 1) }, uDirK: { value: 1 }, uSpecK: { value: 1 } };   // (GD 1.1 maps Phase 2, the CS2_NM programs only — NM_PARS below: the normal map's green sign, the directional light map and its switch / sign / strength, the sun's highlight strength)   // (GD 1.1: uFreeze the freeze-time grade, uFog* the map's own fog — below)   // (the sun's live shadows near the camera: sun-shadows.js — the casters' depth from the sun, where to look it up, its size)   // (uSunMask: the sun's reach at the atlas's full size, when the map has it)
// GD 1.1 (the user's call, not a CS2 effect): freeze time drawn in a cool blue grade, eased back to the map's own colours
// over FREEZE.fadeMs once the round goes live (freezeTint: the host's round clock, so every computer fades together).
// One uniform in the grade the map (and the first-person gun, GRADE_U) is already drawn through — no extra pass; 0 is a
// skipped branch (a uniform: the same for every pixel). On the graded, display-linear colour: a little of its grey
// mixed in, then a cool tint of about its own brightness (luminance 0.98: the picture keeps its exposure).
export const FREEZE = Object.freeze({ tint: Object.freeze([.86, .99, 1.24]), desat: .2, fadeMs: 750 });
const f3 = v => v.map(x => (+x).toFixed(4)).join(', ');
export const FREEZE_PARS = 'uniform float uFreeze;\n'
  + `vec3 gdFreeze( vec3 c ) { if ( uFreeze <= 0.0 ) return c; return mix( c, mix( c, vec3( dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ) ), ${FREEZE.desat.toFixed(4)} ) * vec3( ${f3(FREEZE.tint)} ), uFreeze ); }\n`;
// How blue the freeze grade is now (0 … 1) for the round `r` (game.combat.d.round) at host time `now`: all of it in freeze
// time, then eased out (smoothstep) over FREEZE.fadeMs from the round's freezeUntil — by the clock, not the phase flag,
// so a guest whose 'live' arrives a frame late fades on the same frames as the host. Warmup, a round with no freeze
// (freezeUntil = its start), the end of a round, no round: 0.
export function freezeTint(r, now) {
  if (!r || !(r.freezeUntil > r.at) || r.freezeUntil >= 4e15 || !(r.phase === 'freeze' || r.phase === 'live' || r.phase === 'planted')) return 0;
  const t = (now - r.freezeUntil) / FREEZE.fadeMs; if (t <= 0) return 1; if (t >= 1) return 0; return 1 - t * t * (3 - 2 * t); }
export const FREEZE_U = { uFreeze: BAKED.uFreeze };   // (arena-scene.js sets it each frame; its sky dome takes it too)
const BAKED_PARS = 'uniform vec3 uSunDir; uniform vec3 uSun; uniform float uSunK; uniform float uLScale; uniform float uExposure; uniform float uWhite; uniform sampler2D uSunMask; uniform float uHasMask; varying vec3 vBakedN;\n'
  + 'uniform float uGrade; uniform vec4 uCurveA; uniform vec4 uCurveB; uniform highp sampler3D uLut; uniform float uLutOn; uniform sampler2D uExpTex; uniform float uExpOn; uniform float uFreeze;\n'
  + 'vec3 bakedLight( vec3 L ) { return uGrade > 0.5 ? L : uExposure * L / ( 1.0 + L / uWhite ); }\n'
  // CS2's grading of the map (its post_processing_volume, install_look.py): the colour × the exposure through its filmic
  // curve (Hable's: shoulder A, linear strength B and angle C, toe strength D, numerator E, denominator F; white point
  // W) — f(x) = x (A x (F − E) + B (C F − E)) / (F (x (A x + B) + D F)), the usual form with its constants cancelled out
  // (Mirage's near-straight curve lost its darks to rounding in the usual one) — then its colour lookup table (32³, on
  // the sRGB colour). Light stays linear up to here (bakedLight), as CS2's does.
  + 'vec3 cs2Hable( vec3 x ) { float A = uCurveA.x, B = uCurveA.y, C = uCurveA.z, D = uCurveA.w, E = uCurveB.x, F = uCurveB.y; return x * ( A * x * ( F - E ) + B * ( C * F - E ) ) / ( F * ( x * ( A * x + B ) + D * F ) ); }\n'
  + FREEZE_PARS.slice(FREEZE_PARS.indexOf('\n') + 1)
  + 'vec3 cs2Grade0( vec3 c ) { vec3 t = clamp( cs2Hable( max( c * ( uExpOn > 0.5 ? texture2D( uExpTex, vec2( 0.5 ) ).g : uCurveB.w ), 0.0 ) ) / cs2Hable( vec3( uCurveB.z ) ), 0.0, 1.0 ); if ( uLutOn < 0.5 ) return t;\n'
  + '  vec3 s = mix( 12.92 * t, 1.055 * pow( t, vec3( 1.0 / 2.4 ) ) - 0.055, step( 0.0031308, t ) ); s = texture( uLut, s * ( 31.0 / 32.0 ) + 0.5 / 32.0 ).rgb;\n'
  + '  return mix( s / 12.92, pow( ( s + 0.055 ) / 1.055, vec3( 2.4 ) ), step( 0.04045, s ) ); }\n'
  + 'vec3 cs2Grade( vec3 c ) { return gdFreeze( cs2Grade0( c ) ); }\n'   // (the first-person gun's grade: the freeze tint with it)
  // The sun's reach: CS2's baked one, darkened near the camera by what moves (sun-shadows.js: players, props, doors,
  // drawn from the sun): 5 taps a texel apart (a crisp edge, not a hard one), the spot nudged off its surface along its
  // normal (no self-shadowing), fading out at the edge of the covered square. (uPShDebug 1, tests: the live shadows of
  // the map itself against the baked ones, to fit the sun.)
  + 'uniform sampler2D uPSh; uniform mat4 uPShMat; uniform float uPShOn; uniform float uPShSpan; uniform float uPShDebug; varying vec3 vBakedW; vec4 shDbg = vec4( 0.0 );\n'
  + 'float sunReach( float baked, vec3 n ) { if ( uPShOn < 0.5 ) return baked; vec4 c = uPShMat * vec4( vBakedW + n * 0.12, 1.0 ); vec3 p = c.xyz / c.w * 0.5 + 0.5;\n'
  + '  float e = max( abs( p.x - 0.5 ), abs( p.y - 0.5 ) ) * 2.0; if ( e >= 1.0 || p.z >= 1.0 || p.z <= 0.0 ) return baked; float t = 1.0 / uPShSpan, z = p.z - 0.0006;\n'
  + '  float s = step( z, texture2D( uPSh, p.xy ).r ) * 2.0 + step( z, texture2D( uPSh, p.xy + vec2( t, t ) ).r ) + step( z, texture2D( uPSh, p.xy + vec2( - t, t ) ).r ) + step( z, texture2D( uPSh, p.xy + vec2( t, - t ) ).r ) + step( z, texture2D( uPSh, p.xy + vec2( - t, - t ) ).r );\n'
  + '  if ( uPShDebug > 0.5 && uPShDebug < 1.5 && n.y > 0.8 ) { float l = s / 6.0; shDbg = vec4( baked < 0.5 && l > 0.5 ? 1.0 : 0.0, l < 0.5 && baked > 0.5 ? 1.0 : 0.0, l < 0.5 && baked < 0.5 ? 1.0 : 0.0, 1.0 ); }\n'
  + '  return uPShDebug > 0.5 && uPShDebug < 1.5 ? mix( baked, s / 6.0, 1.0 - smoothstep( 0.8, 0.97, e ) ) : baked * mix( 1.0, s / 6.0, 1.0 - smoothstep( 0.8, 0.97, e ) ); }\n'
  // v53 LOOK (look-dynamic-lights-on-baked): the baked materials are MeshBasicMaterials (no three.js light loop), so the
  // fire's and the guns' lights never reached the map. A FIXED six-light term instead (BAKED_LIGHT_N, the count never
  // changes from load: no program change in a round): graphics.js copies its pool's four lights (the strongest point
  // sources near the camera — gd-fire-view.js's fire lights among them) and up to two unpooled GD lights (fun-pistol.js's
  // muzzle flash) into uBPLp (position, range; range 0 = off) and uBPLc (colour × intensity) each frame. Each light as
  // three.js lights a Lambert surface: irradiance = colour · intensity · facing · its range window / d² (decay 2), the
  // diffuse ÷ π.
  + 'uniform vec4 uBPLp[ ' + BAKED_LIGHT_N + ' ]; uniform vec3 uBPLc[ ' + BAKED_LIGHT_N + ' ];\n'
  + 'vec3 gdPoints( vec3 n ) { vec3 s = vec3( 0.0 ); for ( int i = 0; i < ' + BAKED_LIGHT_N + '; i ++ ) { vec4 P = uBPLp[ i ]; if ( P.w <= 0.0 ) continue; vec3 d = P.xyz - vBakedW; float r2 = max( dot( d, d ), 0.01 ), r = sqrt( r2 ), w = clamp( 1.0 - pow( r / P.w, 4.0 ), 0.0, 1.0 );\n'
  + '  s += uBPLc[ i ] * ( w * w / r2 ) * max( dot( n, d / r ), 0.0 ); } return s * RECIPROCAL_PI; }\n'
  // GD 1.1: the map's own fog (CS2's env_gradient_fog and env_cubemap_fog, imported into look.json by
  // tools/import-cs2-look.mjs — fogUniforms below) in place of the made-up bluish FogExp2 haze the scene had over every
  // CS2 look. Each: maxopacity × ((distance − start) / (end − start))^falloff, times its height term when it has one
  // ((1 − (height − start) / (end − start))^exponent: thickest low down), the fragment's own height (CS2 integrates
  // along the view ray — close enough at these densities). The gradient fog in scene light, before the grade (its
  // colour × strength, linear: as CS2 adds it before tone mapping); the cube-map fog is CS2's sky seen through the
  // haze: the sky's own horizon colour (display, as our sky panorama is drawn), after the grade. No fog: skipped.
  + 'uniform float uFogOn; uniform vec4 uFogG; uniform vec4 uFogGH; uniform vec3 uFogGc; uniform vec4 uFogC; uniform vec4 uFogCH; uniform vec3 uFogCc;\n'
  + 'float cs2FogK( vec4 F, vec4 H ) { float k = F.w * pow( clamp( ( distance( vBakedW, cameraPosition ) - F.x ) * F.y, 0.0, 1.0 ), F.z ); return H.w > 0.5 ? k * pow( clamp( 1.0 - ( vBakedW.y - H.x ) * H.y, 0.0, 1.0 ), H.z ) : k; }\n'
  + 'vec3 bakedFog( vec3 c ) { return uFogOn > 0.5 && uFogG.w > 0.0 ? mix( c, uFogGc, cs2FogK( uFogG, uFogGH ) ) : c; }\n'
  + 'vec3 skyFog( vec3 c ) { return uFogOn > 0.5 && uFogC.w > 0.0 ? mix( c, uFogCc, cs2FogK( uFogC, uFogCH ) ) : c; }\n';   // (uPShDebug: tests — red: only the baked reach is shaded there, green: only the live one, blue: both)
// GD 1.1 maps Phase 2 (maps audit; what made the looks read as CS:Source: flat walls under a flat light): the full look's
// own normal and roughness maps (convert_world.py KEEP_MAPS), on Medium and up only — the CS2_NM programs ('-n' keys:
// every baked material of a look that has normal maps takes them, a flat 1 × 1 map where it has none, so there is one
// program per kind, never one per material). Low and Very Low keep the programs above byte for byte. Per pixel:
//  · the normal: the map's, through a tangent frame from the screen derivatives of the world position and the texture's
//    UVs (three.js's getTangentFrame — no tangent attribute, nothing added to the vertices), the green as GLTFLoader
//    hands it for that frame (its normalScale, y negated) × uNmY (the import's sign, manifest light.nmY: 1 unless the
//    by-eye check says otherwise);
//  · the sun: CS2's baked reach × the perturbed normal's facing, eased out where the surface itself turns from the sun
//    (a bump never lights a wall's back); its highlight: GGX from CS2's roughness — the normal map's own alpha (CS2's
//    g_tNormal is normal + roughness: Mirage's plaster 0.98, its glass 0.1; Blender's export keeps the alpha, checked),
//    in the same texture read; not glTF's metallicRoughness, which Source 2 Viewer fills with 1 × 1 metal maps, roughness
//    0 — × the material's roughness factor; F0 0.04 (CS2's world is not metal); floored at 0.3 (no specular
//    anti-aliasing: a mirror-smooth floor would sparkle); not × the albedo;
//  · the bounce light (light map only): CS2's directional light map (lightmaps/directional_irradiance, lm_pack.py
//    <id>_lmdir: R G the light's main direction in the surface's tangent space, B its directionality — decoded in
//    dirDecode alone, so a wrong guess is fixed in one place), the irradiance × mix(1, N·L / L.z, directionality): a flat
//    texel keeps its light exactly, a bump shades as CS2 shades it. Medium confidence on the encoding (the dump: A is 1
//    everywhere, B no z) — uDirOn off without the map, or with globalThis.__gdLmDir = false (by-eye A/B).
// Cost: 1 texture read (+1 with the directional map) and ~40 ALU a pixel, Medium and up.
const NM_PARS = 'uniform sampler2D uNormalMap; uniform vec2 uNmScale; uniform float uRough; uniform float uNmY; uniform float uSpecK; vec3 cs2Spec = vec3( 0.0 ); float cs2R = 1.0;\n'
  + 'vec3 cs2MapN() {\n#ifdef USE_MAP\n\tvec4 c = texture2D( uNormalMap, vMapUv ); cs2R = c.a; vec3 t = c.xyz * 2.0 - 1.0; t.xy *= uNmScale * vec2( 1.0, uNmY ); return normalize( t );\n#else\n\treturn vec3( 0.0, 0.0, 1.0 );\n#endif\n}\n'
  + 'vec3 cs2Perturb( vec3 N, vec3 t ) {\n#ifdef USE_MAP\n\tvec3 q0 = dFdx( vBakedW ), q1 = dFdy( vBakedW ); vec2 st0 = dFdx( vMapUv ), st1 = dFdy( vMapUv ); vec3 q1p = cross( q1, N ), q0p = cross( N, q0 ), T = q1p * st0.x + q0p * st1.x, B = q1p * st0.y + q0p * st1.y;\n'
  + '\tfloat det = max( dot( T, T ), dot( B, B ) ), s = det == 0.0 ? 0.0 : inversesqrt( det ); return normalize( ( T * t.x + B * t.y ) * ( s * ( gl_FrontFacing ? 1.0 : - 1.0 ) ) + N * t.z );\n#else\n\treturn N;\n#endif\n}\n'
  + 'float cs2Rough() { return clamp( cs2R * uRough, 0.3, 1.0 ); }\n'   // (after cs2MapN: its texel's alpha)
  + 'vec3 cs2SunSpec( vec3 n, float nl, float r ) { if ( nl <= 0.0 || uSpecK <= 0.0 ) return vec3( 0.0 ); vec3 v = normalize( cameraPosition - vBakedW ), h = normalize( uSunDir + v ); float a = r * r, a2 = a * a, nh = max( dot( n, h ), 0.0 ), d = nh * nh * ( a2 - 1.0 ) + 1.0, vh = max( dot( v, h ), 0.0 ), F = 0.04 + 0.96 * pow( 1.0 - vh, 5.0 );\n'
  + '\treturn uSun * ( uSunK * uSpecK * nl * F * a2 / ( 4.0 * d * d * max( vh * vh, 0.1 ) ) ); }\n';   // (GGX D × Schlick F × Kelemen's visibility; the light's own π cancels the BRDF's, as the diffuse here is albedo × E)
// (the light map's: vLightMapUv exists only in that program)
const NM_DIR_PARS = 'uniform sampler2D uLmDir; uniform float uDirOn; uniform vec2 uDirFlip; uniform float uDirK;\n'
  + 'vec4 dirDecode( vec4 c ) { vec2 xy = ( c.xy * 2.0 - 1.0 ) * uDirFlip; float s = dot( xy, xy ); if ( s > 1.0 ) { xy *= inversesqrt( s ); s = 1.0; } return vec4( xy, sqrt( 1.0 - s ), clamp( c.z * uDirK, 0.0, 1.0 ) ); }\n'
  + 'float cs2Dir( vec3 t ) { if ( uDirOn < 0.5 ) return 1.0; vec4 D = dirDecode( texture2D( uLmDir, vLightMapUv ) ); vec3 tD = vec3( t.x, t.y * sign( uNmScale.y ), t.z ); return mix( 1.0, min( max( dot( D.xyz, tD ), 0.0 ) / max( D.z, 0.05 ), 2.0 ), D.w ); }\n';   // (tD: the map's own green — undoing the frame's flip; the light's tangent space is the surface's, as the map's)
// The grade alone (skin-render.js: your first-person gun graded as the map it is drawn over, PLAN §5.5): its uniforms
// (the same objects, so one map setting serves both) and its functions, cut from the chunk above.
export const GRADE_U = { uGrade: BAKED.uGrade, uCurveA: BAKED.uCurveA, uCurveB: BAKED.uCurveB, uLut: BAKED.uLut, uLutOn: BAKED.uLutOn, uExpTex: BAKED.uExpTex, uExpOn: BAKED.uExpOn, uFreeze: BAKED.uFreeze };
export const GRADE_PARS = BAKED_PARS.slice(BAKED_PARS.indexOf('uniform float uGrade;'), BAKED_PARS.indexOf('vec3 bakedLight')) + BAKED_PARS.slice(BAKED_PARS.indexOf('vec3 cs2Hable'), BAKED_PARS.indexOf('uniform sampler2D uPSh;'));
export function bakedShader(shader, vertexLight, nm = null, l2 = null) {   // (exported for tests: the patched program text; nm: a CS2_NM material's maps — cs2NmOf; l2: its CS2_L2 layer — cs2L2Of)
  Object.assign(shader.uniforms, BAKED); if (l2) { Object.assign(shader.uniforms, { uMap2: { value: l2.map }, uL2Soft: { value: l2.soft } }); shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\n' + L2_VERT + (l2.uv3 ? L2_VERT3 : '')).replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvL2 = uv2.x;' + (l2.uv3 ? ' vL2Uv = uv3;' : '')); shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\n' + L2_FRAG + (l2.uv3 ? 'varying vec2 vL2Uv;\n' : '')).replace('#include <map_fragment>', l2.uv3 ? L2_MIX.replace('texture2D( uMap2, vMapUv )', 'texture2D( uMap2, vL2Uv )') : L2_MIX); }   /* (GD 1.1 b5: CS2's second texture layer, mixed by the vertex's blend weight) */ if (nm) Object.assign(shader.uniforms, { uNormalMap: { value: nm.n || flatTex() }, uNmScale: { value: nm.ns }, uRough: { value: nm.rough } });   // (its own maps: uniforms per material, the program shared)
  shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBakedN; varying vec3 vBakedW;\n#ifdef CS2_TINT\nattribute vec4 tint; varying vec3 vTint;\n#endif').replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvBakedN = normalize( mat3( modelMatrix ) * normal ); vBakedW = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;\n#ifdef CS2_TINT\n\tvTint = tint.rgb;\n#endif');   // (CS2_TINT: meshes merged into one, each one's colour per vertex — prepare)
  const light = (irr, sun, uvDbg = 'vec3( 0.0 )') => `{ vec3 bakedN = normalize( vBakedN ) * ( gl_FrontFacing ? 1.0 : - 1.0 ); reflectedLight.indirectDiffuse += bakedLight( ${irr} + uSun * uSunK * ( sunReach( ${sun}, bakedN ) * max( dot( bakedN, uSunDir ), 0.0 ) ) + gdPoints( bakedN ) ); if ( uPShDebug > 2.5 ) shDbg = vec4( ${uvDbg}, 1.0 ); else if ( uPShDebug > 1.5 ) shDbg = vec4( bakedLight( ${irr} ), 1.0 ); }`;   // (uPShDebug 2: the baked light alone, no texture — tests)
  const lit = !nm ? light : (irr, sun, uvDbg = 'vec3( 0.0 )', dir = '1.0') => `{ vec3 bakedN = normalize( vBakedN ) * ( gl_FrontFacing ? 1.0 : - 1.0 ); vec3 tN = cs2MapN(), nB = cs2Perturb( bakedN, tN ); float sR = sunReach( ${sun}, bakedN ), nl = max( dot( nB, uSunDir ), 0.0 ) * smoothstep( - 0.05, 0.1, dot( bakedN, uSunDir ) ); reflectedLight.indirectDiffuse += bakedLight( ${irr} * ${dir} + uSun * uSunK * ( sR * nl ) + gdPoints( nB ) ); cs2Spec = bakedLight( cs2SunSpec( nB, nl, cs2Rough() ) * sR ); if ( uPShDebug > 2.5 ) shDbg = vec4( ${uvDbg}, 1.0 ); else if ( uPShDebug > 1.5 ) shDbg = vec4( bakedLight( ${irr} * ${dir} ), 1.0 ); }`;   // (CS2_NM — NM_PARS: the sun's reach offset along the surface's own normal, the rest along the map's)
  let f = shader.fragmentShader.replace('#include <common>', '#include <common>\n' + BAKED_PARS + '#ifdef CS2_TINT\nvarying vec3 vTint;\n#endif\n').replace('vec4 diffuseColor = vec4( diffuse, opacity );', 'vec4 diffuseColor = vec4( diffuse, opacity );\n#ifdef CS2_TINT\n\tdiffuseColor.rgb *= vTint;\n#endif');
  if (vertexLight) f = f.replace('#include <color_fragment>', '').replace('reflectedLight.indirectDiffuse += vec3( 1.0 );', lit('vColor.rgb * uLScale', 'vColor.a'));   // (the vertex colour is light, not tint)
  else f = f.replace('reflectedLight.indirectDiffuse += lightMapTexel.rgb * lightMapIntensity * RECIPROCAL_PI;', lit('pow( lightMapTexel.rgb, vec3( 2.2 ) ) * uLScale', '( uHasMask > 0.5 ? texture2D( uSunMask, vLightMapUv ).r : lightMapTexel.a )', '( uPShDebug > 4.5 ? vec3( floor( vLightMapUv.y * 255.0 ) / 255.0, fract( vLightMapUv.y * 255.0 ), 0.0 ) : uPShDebug > 3.5 ? vec3( floor( vLightMapUv.x * 255.0 ) / 255.0, fract( vLightMapUv.x * 255.0 ), 0.0 ) : vec3( fract( vLightMapUv * 16.0 ), 0.0 ) )', 'cs2Dir( tN )'));
  f = f.replace('#include <tonemapping_fragment>', '\tgl_FragColor.rgb = bakedFog( gl_FragColor.rgb );\n\tif ( uGrade > 0.5 ) gl_FragColor.rgb = cs2Grade0( gl_FragColor.rgb );\n\tgl_FragColor.rgb = gdFreeze( skyFog( gl_FragColor.rgb ) );\n#include <tonemapping_fragment>');   // (GD 1.1: the map's fog either side of its grade, then the freeze tint; three.js's own tone mapping is linear on this path — graphics.js)
  f = f.replace('#include <dithering_fragment>', '#include <dithering_fragment>\n\tif ( uPShDebug > 0.5 && shDbg.a > 0.0 ) gl_FragColor = vec4( uPShDebug > 1.5 && uPShDebug < 2.5 ? pow( shDbg.rgb, vec3( 0.4545 ) ) : shDbg.rgb, 1.0 );');
  if (nm) f = f.replace('void main() {', NM_PARS + (vertexLight ? '' : NM_DIR_PARS) + 'void main() {').replace('vec3 outgoingLight = reflectedLight.indirectDiffuse;', 'vec3 outgoingLight = reflectedLight.indirectDiffuse + cs2Spec;');   // (NM_PARS just before main: after three.js's own declarations — vMapUv, vLightMapUv)   // (the highlight after the albedo: a dielectric's is white)
  shader.fragmentShader = f;
}
// (regular functions: three.js calls material.onBeforeCompile(…) — `this` is the material, its cs2Nm the CS2_NM maps)
function bakedLM(s) { bakedShader(s, false, this?.cs2Nm || null, this?.cs2L2 || null); } function bakedVL(s) { bakedShader(s, true, this?.cs2Nm || null, this?.cs2L2 || null); }
// GD 1.1 b5 "the map needs textures": CS2's two-layer surfaces (csgo_environment_blend, the two-layer lightmappedgeneric,
// simple_2way_blend — Inferno's stone under its plaster, Cache's and Ancient's walls, Dust II's roads) paint a second
// texture over the first by a weight per vertex. convert_world.py gives it as the material's emissive texture (its alpha:
// the threshold the weight must pass — 1 − layer 2's height, or its blend modulation), its softness as extras gdL2, the
// weight as the third UV set's x (TEXCOORD_2: geometry 'uv2' — no map of the look reads channel 2). Every preset (one more texture fetch, those materials only; the program keys get -l2).
// GD 1.5 mapfix3: a layer 2 on its own UV set, scale or rotation (CS2's g_nUVSet2 / g_vTexCoordScale2 /
// g_flTexCoordRotation2 — Ancient's moss at 2–8×, Cache's relief at 18×; or a layer 1 moved to its own: Cache's paths)
// reads its colour through TEXCOORD_3, geometry 'uv3', as convert_world.py computed it (the material's extras gdL2u).
const L2_VERT3 = '#ifndef USE_UV3\nattribute vec2 uv3;\n#endif\nvarying vec2 vL2Uv;\n';
const L2_VERT = '#ifndef USE_UV2\nattribute vec2 uv2;\n#endif\nvarying float vL2;\n', L2_FRAG = 'uniform sampler2D uMap2; uniform float uL2Soft; varying float vL2;\n';
const L2_MIX = 'vec3 cs2Base = diffuseColor.rgb;\n#include <map_fragment>\n\t{ vec4 l2 = texture2D( uMap2, vMapUv ); diffuseColor.rgb = mix( diffuseColor.rgb, cs2Base * l2.rgb, smoothstep( l2.a - uL2Soft, l2.a + uL2Soft, vL2 ) ); }';
export const cs2L2Of = (s, map, g) => { const t = s?.emissiveMap, k = +s?.userData?.gdL2; return t?.isTexture && map && t.channel === map.channel && Number.isFinite(k) && k > 0 && g?.attributes?.uv2 ? { map: t, soft: Math.max(.02, Math.min(.5, k)), uv3: !!(+s?.userData?.gdL2u && g?.attributes?.uv3) } : null; };
// The flat stand-in a CS2_NM material without its own normal map samples (1 × 1, made once, never disposed): a normal
// straight out, roughness 1 (alpha 255: no highlight to speak of).
let flat = null; export const flatTex = () => flat ??= Object.assign(new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1), { colorSpace: THREE.NoColorSpace, needsUpdate: true, name: 'cs2-flat-normal' });
// The by-eye check of the Phase 2 decode (critic: the directional map's encoding is medium confidence), live from the
// developer console, no reload, no program change — uniforms only: __cs2LookTweak({ dir: 0 | 1, dirK, dirFlip: [±1, ±1],
// nmY: ±1, specK }). What looks right goes into the manifest's light entry (nmY, dirFlip, dirK, specK) for good.
export function lookTweak(o = {}) { const B = BAKED; if ('dir' in o) B.uDirOn.value = o.dir && B.uLmDir.value ? 1 : 0; if (Number.isFinite(+o.dirK)) B.uDirK.value = +o.dirK; if (Array.isArray(o.dirFlip)) B.uDirFlip.value.set(+o.dirFlip[0] || 1, +o.dirFlip[1] || 1);
  if (o.nmY === 1 || o.nmY === -1) B.uNmY.value = o.nmY; if (Number.isFinite(+o.specK)) B.uSpecK.value = +o.specK; return { dir: B.uDirOn.value, dirK: B.uDirK.value, dirFlip: B.uDirFlip.value.toArray(), nmY: B.uNmY.value, specK: B.uSpecK.value }; }
globalThis.__cs2LookTweak = lookTweak;
export { BAKED_LIGHT_N };   // (v53 LOOK: the baked shader's fixed point-light count, gd-exposure.js — see BAKED_PARS)
// v53 LOOK: CS2's per-map look settings (tools/import-cs2-look.mjs → user-assets/look/look.json: the post_processing_volume's
// exposure range and speeds, the .vpost's bloom) — read once per page; without it the map keeps its fixed exposure, no bloom.
let lookJson = null; const lookData = ua => lookJson ??= (ua.models?.look?.file ? fetch(new URL('/user-assets/' + ua.models.look.file + '?h=' + encodeURIComponent(ua.models.look.v || ''), location.href).href).then(r => r.ok ? r.json() : null).catch(() => null) : Promise.resolve(null));
// GD 1.1: the map's own fog (look.json maps.<id>.fog: its env_gradient_fog / env_cubemap_fog, Hammer units) into the
// baked shader's uniforms, in game units (distances × U; heights over the map's lowest floor, as placeRender lays the
// look). `horizon`: the sky panorama's horizon colour (sRGB 0–1) — the cube-map fog's colour; without a sky, the
// gradient fog's own colour; neither: no cube-map fog. A fog that is off (startdisabled), reaches nothing (end ≤ start)
// or is see-through (maxopacity 0) is left out. No fog in the file (or an import from before GD 1.1): none at all —
// CS2's look as graded, no haze of ours. Returns which are on (tests).
// b12 maps/atmo — the owner: "make the other maps look like Ancient's atmosphere". Every map already runs the same
// pipeline (its own CS2 exposure, curve, colour table, bloom and fog: tools/import-cs2-look.mjs); what sets Ancient apart
// is its fog. Its env_gradient_fog (start 1, end 4000, max opacity 0.4, falloff 1.4, a height band 22 units under its
// lowest floor to 778 over it, exponent 1.5) and env_cubemap_fog (200 → 6000, opacity 1, falloff 1.5, no height band)
// haze its middle distance; the other maps' CS2 fog starts thinning in only past their play space (at 3000 units: Ancient
// 0.15 / 0.34, Mirage 0 / 0.16, Dust2 0 / 0.10, Anubis 0.03 / 0.01 — FILES: each de_<id> entity lump). Map atmosphere
// "Rich" (the default, Settings → Video): each fog takes Ancient's profile wherever the map's own is thinner there, in
// the map's own sky colour (its CS2 sky panorama's horizon, lifted toward Ancient's haze brightness, at most
// × 1.25 so it still melts into the sky behind it, and softened a fifth toward grey as Ancient's is — no sky: its gradient fog's colour, then Ancient's); a fog of the map's own that is already
// thicker stays. "CS2" leaves every map exactly as imported. Only the fog uniforms change: the same programs on every
// preset, nothing more drawn (Low and Very Low included).
export const ANCIENT_ATMO = { gradient: { start: 1, end: 4000, maxopacity: .4, falloff: 1.4, heightfog: true, heightstart: -22, heightend: 778, vertical: 1.5 }, cubemap: { start: 200, end: 6000, maxopacity: 1, falloff: 1.5, heightfog: false, heightstart: 1, heightend: 1000, vertical: .7 }, color: [197, 204, 217] };   // (b12 review: the cube-map fog keeps Ancient's own height numbers, unused with heightfog off, so no NaN reaches its uniform)
export const mapAtmoOf = p => (p?.mapAtmo === 'cs2' ? 'cs2' : 'rich');
const hazeAt = (f, d, hz) => { if (!f || !(+f.end > +f.start) || !(+f.maxopacity > 0)) return 0; let k = Math.min(1, +f.maxopacity) * Math.pow(Math.min(1, Math.max(0, (d - f.start) / (f.end - f.start))), Math.max(.05, +f.falloff || 1)); if (f.heightfog && +f.heightend > +f.heightstart) k *= Math.pow(Math.min(1, Math.max(0, 1 - (hz - f.heightstart) / (f.heightend - f.heightstart))), Math.max(.05, +f.vertical || 1)); return k; };
// b12 maps/atmo2 (the owner judges by eye; atmo's exact-strength haze did not show): the haze is drawn RICH.near of
// Ancient's distances (OURS: about the share of Ancient's long sight lines the other maps' lanes have — its haze reaches
// the same part of a map's play space as on Ancient) and its colour moved RICH.hazeMix of the way to Ancient's own pale
// blue-grey (FILES: de_ancient env_gradient_fog 197 204 217) — the cool air that reads as Ancient, still the map's sky
// underneath. A map whose own fog is at least Ancient's (as CS2 has it) keeps its own: Ancient itself, Inferno's gradient.
export const richHaze = (own, horizon) => { const A = ANCIENT_ATMO; let c = Array.isArray(horizon) ? horizon.slice(0, 3) : Array.isArray(own?.gradient?.color) ? own.gradient.color.map(v => v / 255) : A.color.map(v => v / 255);
  const m = Math.max(...c, 1e-3), lift = Math.min(1.25, Math.max(1, A.color[2] / 255 / m)); c = c.map(v => Math.min(1, v * lift)); const y = .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; c = c.map(v => v + (y - v) * .2);   // (lifted at most a quarter: the haze still melts into the sky behind it)
  return c.map((v, i) => v + (A.color[i] / 255 - v) * RICH.hazeMix); };
export function atmoFog(fog, hm, horizon = null) {
  const z0 = hm?.zLow || 0, A = ANCIENT_ATMO, d = 3000, hz = z0 + 64, own = fog || {}, k = RICH.near, c = richHaze(own, horizon);
  const gA = { ...A.gradient, heightstart: z0 + A.gradient.heightstart, heightend: z0 + A.gradient.heightend }, g = { ...gA, start: A.gradient.start * k, end: A.gradient.end * k, color: c.map(v => Math.round(v * 255)), strength: 1 }, cm = { ...A.cubemap, start: A.cubemap.start * k, end: A.cubemap.end * k };
  const keepG = hazeAt(own.gradient, d, hz) >= hazeAt(gA, d, hz), keepC = (Array.isArray(horizon) || Array.isArray(own.gradient?.color)) && hazeAt(own.cubemap, d, hz) >= hazeAt(A.cubemap, d, hz);   // (kept: in the colour CS2's own would take — fogUniforms)
  return { fog: { ...own, gradient: keepG ? own.gradient : g, cubemap: keepC ? own.cubemap : cm }, horizon: keepC ? horizon : c, rich: { gradient: !keepG, cubemap: !keepC } };
}
let fogLast = null;   // (the map in play: its fog again when the player changes Map atmosphere)
export function mapFog(fog, hm, horizon, mode = mapAtmoOf(loadPreferences())) { fogLast = { fog, hm, horizon }; if (mode !== 'rich' || !fog) return { ...fogUniforms(fog, hm, horizon), atmo: 'cs2' }; const a = atmoFog(fog, hm, horizon); return { ...fogUniforms(a.fog, hm, a.horizon), atmo: 'rich', rich: a.rich }; }
globalThis.addEventListener?.('infra-preferences', e => { if (fogLast) mapFog(fogLast.fog, fogLast.hm, fogLast.horizon, mapAtmoOf(e.detail)); });
// b12 maps/atmo2 — Ancient's GRADE on every map too (Map atmosphere "Rich"; "CS2", and Ancient itself: each map's own).
// What sets Ancient's picture apart besides its haze (measured on our CS2-mode frames of the 8 maps, OURS: atmo2 sheets):
// its filmic curve at exposure 1.7 rolls the highlights off instead of clipping them (95th percentile ~0.7, nothing at
// white), its colours are muted (mean saturation 0.16–0.18 against 0.21–0.52 on the others) and its shadows sit in a
// cool, lifted air (5th percentile ~0.14). Rich gives every other map:
//  · Ancient's tone curve (FILES: de_ancient_postprocess_v1.vpost — Hable 0.15 / 0.50 / 0.10 / 0.20 / 0.02 / 0.30, white
//    4; Inferno, Anubis and Cache already share it) at the exposure that keeps the map's own mid-tone where its CS2 grade
//    shows it (the scene light its own curve and exposure take to its key, EXPOSURE_KEY_FIT, taken to that key again:
//    richExposure) — that key itself moved RICH.keyPull of the way (in log) toward Ancient's own (0.0886): glaring
//    Anubis and Mirage settle a little darker, dim Overpass a little brighter, as Ancient sits — times RICH.expo; the
//    auto exposure aims for that key (a map without a fitted key keeps its own). And Ancient's exposure behaviour (FILES: its post_processing_volume, 1.0 – 1.7,
//    speeds 1 / 1): a range of 1.7 : 1 under that exposure — bright places settle darker, as on Ancient;
//  · Ancient's bloom (FILES: its CBloomLayer, ADD 0.163 — Medium and up, in the bloom pass the preset already has);
//  · the map's own colour table, then Ancient's own on top of it, RICH.anc of the way (FILES: ancient_lut — mostly a deeper
//    shadow curve, grey 0.13 → 0.07), then Ancient's mood (OURS, fitted by eye on the sheets): colours at RICH.sat of their
//    own saturation, shadows lifted RICH.lift into the haze's colour (richHaze — the same air as the fog). A new 32³
//    table, built once per map on the CPU (richLutData) and swapped into uLut.
// Uniform and texture values only: the same programs, passes and draws on every preset (Low and Very Low included).
export const RICH = Object.freeze({ near: .7, hazeMix: .4, anc: .5, sat: .82, lift: .06, pop: .3, keyPull: .3, expo: 1, range: 1.7 });
const habY = (x, c) => x * (c[0] * x * (c[5] - c[4]) + c[1] * (c[2] * c[5] - c[4])) / (c[5] * (x * (c[0] * x + c[1]) + c[3] * c[5]));
export const toneOf = (x, c) => { const y = habY(Math.max(0, x), c) / habY(c[6], c); return Number.isFinite(y) ? Math.min(1, Math.max(0, y)) : 0; };   // (cs2Grade0 before its table: scene light × exposure → display-linear)
const toneInv = (y, c) => { let lo = 0, hi = 256; for (let i = 0; i < 64; i++) { const m = (lo + hi) / 2; if (toneOf(m, c) < y) lo = m; else hi = m; } return (lo + hi) / 2; };
export const ownExposure = P => (Number.isFinite(P.use) ? P.use : Math.min(...P.exposure) + (Math.max(...P.exposure) - Math.min(...P.exposure)) * EXPOSURE_AT) * 2 ** (P.bias || 0);
export const richKey = (key, fit = true) => fit ? key * Math.pow((EXPOSURE_KEY_FIT.ancient ?? key) / key, RICH.keyPull) : key;   // (a map without a fitted key — Cache: one key for all — keeps its own: no measured mid-tone to move)
export function richExposure(P, anc, key, to = key) { const e = ownExposure(P), x = toneInv(Math.min(.9, key), P.curve) / e, r = toneInv(Math.min(.9, to), anc.curve) / Math.max(x, 1e-6) * RICH.expo; return Number.isFinite(r) && r > 0 ? r : e; }
const lutAt = (L, r, g, b) => { const n = 32, f = v => Math.min(n - 1.0001, Math.max(0, v * (n - 1))), x = f(r), y = f(g), z = f(b), x0 = x | 0, y0 = y | 0, z0 = z | 0, dx = x - x0, dy = y - y0, dz = z - z0, o = [0, 0, 0];   // (a 32³ RGBA table, trilinear, as the GPU samples it)
  for (let k = 0; k < 8; k++) { const ix = x0 + (k & 1), iy = y0 + (k >> 1 & 1), iz = z0 + (k >> 2), w = (k & 1 ? dx : 1 - dx) * (k >> 1 & 1 ? dy : 1 - dy) * (k >> 2 ? dz : 1 - dz), i = ((iz * n + iy) * n + ix) * 4; o[0] += w * L[i]; o[1] += w * L[i + 1]; o[2] += w * L[i + 2]; }
  return [o[0] / 255, o[1] / 255, o[2] / 255]; };
export function richLutData(src, haze, k = RICH, anc = null) {   // (src: the map's own table, RGBA 32³ as loadLut keeps it — none: the identity; anc: Ancient's)
  const n = 32, out = new Uint8Array(n * n * n * 4), q = v => Math.round(Math.min(1, Math.max(0, v)) * 255);
  for (let t = 0, i = 0; t < n * n * n; t++, i += 4) { let r = src ? src[i] / 255 : (t % n) / 31, g = src ? src[i + 1] / 255 : ((t / n | 0) % n) / 31, b = src ? src[i + 2] / 255 : (t / (n * n) | 0) / 31;
    if (anc && k.anc > 0) { const a = lutAt(anc, r, g, b); r += (a[0] - r) * k.anc; g += (a[1] - g) * k.anc; b += (a[2] - b) * k.anc; }
    if (k.pop > 0) { const y0 = .2126 * r + .7152 * g + .0722 * b; if (y0 > 1e-3) { const s = (y0 + k.pop * 4 * y0 * (1 - y0) * (y0 - .3)) / y0; r *= s; g *= s; b *= s; } }   // (atmo2: Ancient's contrast — its mid-tones and highlights stand clear of its shadows; the filmic roll-off alone leaves the other maps flat: OURS, by eye)
    const y = .2126 * r + .7152 * g + .0722 * b, a = k.lift * (1 - y) * (1 - y); r = y + (r - y) * k.sat; g = y + (g - y) * k.sat; b = y + (b - y) * k.sat;
    out[i] = q(r + (haze[0] - r) * a); out[i + 1] = q(g + (haze[1] - g) * a); out[i + 2] = q(b + (haze[2] - b) * a); out[i + 3] = 255; }
  return out; }
const lut3 = data => { const t = new THREE.Data3DTexture(data, 32, 32, 32); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = THREE.NoColorSpace; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.ClampToEdgeWrapping; t.unpackAlignment = 1; t.needsUpdate = true; t.name = 'cs2-rich-lut'; return t; };
// The grade of the map in play, both ways (prepare fills it): { id, own: { curve, w, use }, lut, look, rich: { curve, w, lut, look } | null }.
let gradeLast = null, gradeMode = null;
export function richGradeOf(id, P, look, anc, lutData, haze, ancLut = null) {   // (exported for tests: Rich's numbers for map id, or null — Ancient, no Ancient import, no curve)
  const AP = anc?.post, AL = anc?.look; if (id === 'ancient' || !AP || !Array.isArray(AP.curve) || AP.curve.length !== 7 || !Array.isArray(P?.curve) || P.curve.length !== 7) return null;
  const key = EXPOSURE_KEY_FIT[id] ?? EXPOSURE_KEY, rk = richKey(key, id in EXPOSURE_KEY_FIT), w = richExposure(P, AP, key, rk), V = look?.volume, AV = AL?.volume;
  const rl = look && V ? { ...look, volume: { ...V, minexposure: w / RICH.range, maxexposure: w, exposurespeedup: AV?.exposurespeedup ?? 1, exposurespeeddown: AV?.exposurespeeddown ?? 1 }, tone: { ...(AL?.tone || {}), m_flExposureBias: 0 }, bloom: AL?.bloom || look.bloom } : null;
  return { curve: AP.curve.slice(), w, key: rk, look: rl, lut: richLutData(lutData, haze, RICH, ancLut) }; }
export function mapGrade(mode = mapAtmoOf(loadPreferences())) {
  const G = gradeLast; if (!G) return null; gradeMode = mode; const r = mode === 'rich' && G.rich ? G.rich : null, c = r ? r.curve : G.own.curve;
  BAKED.uCurveA.value.set(c[0], c[1], c[2], c[3]); BAKED.uCurveB.value.set(c[4], c[5], c[6], r ? r.w : G.own.w); BAKED.uLut.value = r ? r.tex : G.lut; BAKED.uLutOn.value = BAKED.uLut.value ? 1 : 0;
  setLook(G.id, r ? r.look : G.look, r ? r.w : G.own.use); if (r && GD_LOOK.id !== null) GD_LOOK.key = r.key; return r ? 'rich' : 'cs2'; }
globalThis.addEventListener?.('infra-preferences', e => { const m = mapAtmoOf(e.detail); if (gradeLast && m !== gradeMode) mapGrade(m); });   // (only on a change: setLook restarts the auto exposure)
export function fogUniforms(fog, hm, horizon = null) {
  const U = hm?.U || 1, z0 = hm?.zLow || 0, ok = f => f && Number.isFinite(+f.start) && +f.end > +f.start && +f.maxopacity > 0;
  const set = (F, H, f) => { F.set(f.start * U, 1 / ((f.end - f.start) * U), Math.max(.05, +f.falloff || 1), Math.min(1, +f.maxopacity));
    const on = !!f.heightfog && +f.heightend > +f.heightstart; H.set((f.heightstart - z0) * U, on ? 1 / ((f.heightend - f.heightstart) * U) : 0, Math.max(.05, +f.vertical || 1), on ? 1 : 0); };
  const g = ok(fog?.gradient) ? fog.gradient : null, c = ok(fog?.cubemap) ? fog.cubemap : null, col = Array.isArray(horizon) ? horizon : Array.isArray(g?.color) ? g.color.map(v => v / 255) : null;
  if (g) { set(BAKED.uFogG.value, BAKED.uFogGH.value, g); const k = Number.isFinite(+g.strength) ? +g.strength : 1, C = Array.isArray(g.color) ? g.color : [255, 255, 255]; BAKED.uFogGc.value.setRGB(C[0] / 255, C[1] / 255, C[2] / 255, THREE.SRGBColorSpace).multiplyScalar(k); } else BAKED.uFogG.value.set(0, 0, 1, 0);
  if (c && col) { set(BAKED.uFogC.value, BAKED.uFogCH.value, c); BAKED.uFogCc.value.setRGB(col[0], col[1], col[2], THREE.SRGBColorSpace); } else BAKED.uFogC.value.set(0, 0, 1, 0);
  BAKED.uFogOn.value = g || (c && col) ? 1 : 0; return { gradient: !!g, cubemap: !!(c && col) };
}
// The player's Sun light setting (Settings → Graphics: 30–150 %): the sun's own light on a CS2 map, shade and bounce
// light as they are — set now and whenever the settings change.
const sunK = p => Math.max(.3, Math.min(1.5, +p?.sunLight || 1));
BAKED.uSunK.value = sunK(loadPreferences()); globalThis.addEventListener?.('infra-preferences', e => { BAKED.uSunK.value = sunK(e.detail); });   // (one function each: three.js keeps one program per kind)
// CS2's mod2x overlays (stains, grime, scuffs, worn road paint: static overlays in blend mode 3): the texture × its tint,
// unlit, eased to neutral grey by its alpha, then the surface under it × 2 × that (grey 128 leaves it as it is).
const mod2x = s => { s.fragmentShader = s.fragmentShader.replace('#include <colorspace_fragment>', '#include <colorspace_fragment>\n\tgl_FragColor = vec4( mix( vec3( 0.5 ), gl_FragColor.rgb, gl_FragColor.a ), 1.0 );'); };
// The map's light map, as stored (no colour conversion, no premultiplied alpha: RGB and A are separate data).
// The sun's reach (one channel, the atlas's full size): stored on the GPU as one byte a texel.
function loadSunMask(url) {
  return fetch(url).then(r => { if (!r.ok) throw Error('sun mask ' + r.status); return r.blob(); }).then(b => createImageBitmap(b, { imageOrientation: 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }))
    .then(img => { const t = new THREE.Texture(img); t.flipY = false; t.format = THREE.RedFormat; t.type = THREE.UnsignedByteType; t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; });
}
// The map's colour lookup table (CS2's, 32³ RGB bytes, red fastest) as a 3D texture, filtered between its entries.
function loadLut(url) {
  return fetch(url).then(r => { if (!r.ok) throw Error('lookup table ' + r.status); return r.arrayBuffer(); }).then(b => { const rgb = new Uint8Array(b), n = 32; if (rgb.length !== n * n * n * 3) throw Error('lookup table size ' + rgb.length);
    const rgba = new Uint8Array(n * n * n * 4); for (let i = 0, j = 0; i < rgb.length; i += 3, j += 4) { rgba[j] = rgb[i]; rgba[j + 1] = rgb[i + 1]; rgba[j + 2] = rgb[i + 2]; rgba[j + 3] = 255; }
    const t = new THREE.Data3DTexture(rgba, n, n, n); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = THREE.NoColorSpace; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.ClampToEdgeWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return t; });
}
function loadLightMap(url) {
  return fetch(url).then(r => { if (!r.ok) throw Error('light map ' + r.status); return r.blob(); }).then(b => createImageBitmap(b, { imageOrientation: 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }))
    .then(img => { const t = new THREE.Texture(img); t.flipY = false; t.channel = 1; t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; });
}
// glTF axes of the converted file (metres: X = Hammer y, Y = Hammer z, Z = Hammer x) → the map's game units, the way
// bsp-map.js lays the map file out (`hammer`: its x0, y1, size and lowest floor).
export function placeRender(root, { x0, y1, W, D, zLow, U }, cx = 0, cz = 0) {
  const k = 39.3701 * U; root.matrixAutoUpdate = false;
  root.matrix.set(0, 0, k, cx - x0 * U - W / 2, 0, k, 0, -zLow * U, -k, 0, 0, cz + y1 * U - D / 2, 0, 0, 0, 1); walkFixed(root); root.updateMatrixWorld(true); }   // (walkFixed: its fixed surfaces out of the per-frame matrix walk — render-optimizer.js)
// The look of map `id` when it is loaded (a Group to add), else null.
export const mapRender = id => kept?.id === id ? kept.root : null;
// A promise (with .done) while map `id`'s look still has to load; null when there is none or it is in.
export function ensureMapRender(id) {
  if (!mapFileOf(id)?.cs2 || typeof document === 'undefined' || kept?.id === id && kept.key === lookKey() || none.has(id)) return null; /* (v53 stage 6: a kept look drawn at another preset's caps — GD 1.1: its light map cap, geometry, tiles — is loaded again, behind this loading card) */ if (loading.has(id)) return loading.get(id);   // (the manifest is read once per page: a kept look is current)
  const p = userAssets().then(ua => { const v = ua.models?.maps?.[id]; if (!v) return null; const key = lookKey(), file = lookFile(v, gdPresetNow());
      const lm = v.light?.file ? loadLightMap(userAssetURL(ua, v.light.file)).catch(e => { console.warn('map light', id, e?.message); return null; }) : null;   // (without it: lit by the sun and sky as before)
      const mk = v.light?.mask ? loadSunMask(userAssetURL(ua, v.light.mask)).catch(e => { console.warn('map sun', id, e?.message); return null; }) : null;
      const lt = v.light?.post?.lut ? loadLut(userAssetURL(ua, v.light.post.lut)).catch(e => { console.warn('map grading', id, e?.message); return null; }) : null;
      const al = id !== 'ancient' && ua.models?.maps?.ancient?.light?.post?.lut && v.light?.post?.lut ? loadLut(userAssetURL(ua, ua.models.maps.ancient.light.post.lut)).catch(() => null) : null;   // (b12 maps/atmo2: Ancient's colour table, for Rich's — richLutData; read on the CPU only, never uploaded)
      const dl = v.light?.dir && nmPreset() && globalThis.__gdLmDir !== false ? loadLightMap(userAssetURL(ua, v.light.dir)).catch(e => { console.warn('map light direction', id, e?.message); return null; }) : null;   // (GD 1.1 Phase 2: Medium and up — CS2_NM)
      const sk = v.light?.sky?.file ? new THREE.TextureLoader().loadAsync(userAssetURL(ua, v.light.sky.file)).then(t => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }).catch(e => { console.warn('map sky', id, e?.message); return null; }) : null;
      return Promise.all([gltfLoader().loadAsync(userAssetURL(ua, file), e => noteProgress('Downloading the map\'s look', e.loaded, e.total || 0)), lm, mk, lt, sk, lookData(ua), dl, al]).then(([g, t, m, l, k, lj, dd, aL]) => { if (!t && dd) { dd.image?.close?.(); dd = null; }   /* (no light map: no baked look to shade) */ setLook(id, t ? lj?.maps?.[id] : null, v.light?.post?.use); /* (v53 LOOK: GD_LOOK for gd-exposure.js / graphics.js) */ return capMapTextures(g, mapTexCap(), { tex: t, mask: m }, lightCapNow()).then(() => prepare(id, g, t ? { ...v.light, tex: t, mask: m, lutTex: l, skyTex: k, dirTex: dd, fog: lj?.maps?.[id]?.fog || null, look: lj?.maps?.[id] || null, ancient: { post: ua.models?.maps?.ancient?.light?.post || null, look: lj?.maps?.ancient || null, lut: aL || null } } : null, key)); }); })
    .catch(e => { console.warn('map look', id, e?.message); return null; });
  p.done = false; p.then(r => { p.done = true; loading.delete(id); if (!r) none.add(id); }); loading.set(id, p); return p;   // (none, or it failed: the map is drawn from its columns — not asked again this page)
}
// The look's own fixed surfaces as sun casters (sun-shadows.js), cut into 13 m tiles by each triangle's middle — each
// tile its own index on the same vertices (nothing copied but the indices), with its own tight bounds. Not drawn in
// play: the map's fixed shadows are CS2's own, baked (its sun mask, at the light map's full size); live, only what
// moves casts — players, props, doors (sun-shadows.js) — darkening that baked reach. The world drawn live as well, in a
// sun direction fitted to CS2's bake, shaded walls CS2 has in the sun (Mirage's A site: a third as bright). Built on
// demand (root.userData.worldCasters()) for the tests that fit the sun: its shadows against the baked ones. Glass,
// decals and water cast nothing; foliage and fences cut out by their alpha as drawn.
const TILE = 13, CASTER_LAYER = 7;   // (sun-shadows.js CASTER)
const casterDepth = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }), alphaDepth = new Map(); casterDepth.userData.shared = true;
function buildCasters(list) {
  const out = new THREE.Group(); out.name = 'sun-casters'; const v = new THREE.Vector3(); let tris = 0;
  for (const mesh of list) { const m = mesh.material, g = mesh.geometry, I = g.index, P = g.attributes.position; if (!I || !P || (m.transparent && !(m.alphaTest > 0)) || /water/i.test(m.name || '')) continue;
    const E = mesh.matrix.elements, ia = I.array, r0 = g.drawRange.start || 0, ix = Number.isFinite(g.drawRange.count) || r0 ? ia.subarray(r0, Math.min(ia.length, r0 + g.drawRange.count)) : ia, n = (ix.length / 3) | 0, key = new Int32Array(n), groups = new Map(), px = i => P.getX(i), pz = i => P.getZ(i);   // (GD 1.1: a tile's own range of its shared index)
    for (let t = 0; t < n; t++) { const a = ix[t * 3], b = ix[t * 3 + 1], c = ix[t * 3 + 2], x = (px(a) + px(b) + px(c)) / 3, y = (P.getY(a) + P.getY(b) + P.getY(c)) / 3, z = (pz(a) + pz(b) + pz(c)) / 3;
      const wx = E[0] * x + E[4] * y + E[8] * z + E[12], wz = E[2] * x + E[6] * y + E[10] * z + E[14], k = (Math.floor(wx / TILE) + 4096) * 8192 + Math.floor(wz / TILE) + 4096; key[t] = k; groups.set(k, (groups.get(k) || 0) + 1); }
    const at = new Map(); let o = 0; for (const [k, c] of groups) { at.set(k, o); o += c * 3; }
    const sorted = new ix.constructor(ix.length), fill = new Map(at); for (let t = 0; t < n; t++) { const p = fill.get(key[t]); sorted[p] = ix[t * 3]; sorted[p + 1] = ix[t * 3 + 1]; sorted[p + 2] = ix[t * 3 + 2]; fill.set(key[t], p + 3); }
    const index = new THREE.BufferAttribute(sorted, 1), alpha = m.alphaTest > 0 && m.map ? (alphaDepth.get(m.map) || alphaDepth.set(m.map, Object.assign(new THREE.MeshDepthMaterial({ map: m.map, alphaTest: m.alphaTest, side: THREE.DoubleSide }), { userData: { shared: true } })).get(m.map)) : null;
    for (const [k, c] of groups) { const start = at.get(k), cg = new THREE.BufferGeometry(); cg.setAttribute('position', P); if (alpha && g.attributes.uv) cg.setAttribute('uv', g.attributes.uv); cg.setIndex(index); cg.setDrawRange(start, c * 3);
      const box = new THREE.Box3(); for (let j = start; j < start + c * 3; j++) box.expandByPoint(v.fromBufferAttribute(P, sorted[j])); cg.boundingBox = box; cg.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
      const cm = new THREE.Mesh(cg, alpha || casterDepth); cm.matrixAutoUpdate = false; cm.matrix.copy(mesh.matrix); cm.layers.set(CASTER_LAYER); cm.userData.noShadow = true; out.add(cm); tris += c; } }
  out.userData.triangles = tris; return walkFixed(out);
}
// Meshes merged into one (one draw): each one's place baked into its points, its normals turned as the baked shader
// turns them (by the matrix's 3×3), its triangles wound the other way where its matrix mirrors, its colour per vertex
// (`tint`) when they differ. Returns the geometry and each mesh's vertices [first, count], in order.
const comp = (a, j, c) => c === 0 ? a.getX(j) : c === 1 ? a.getY(j) : c === 2 ? a.getZ(j) : a.getW(j);
export function mergeGeometry(list, tint) {
  const first = list[0].geometry, names = Object.keys(first.attributes), A = {}, out = new THREE.BufferGeometry(); let nv = 0, ni = 0;
  for (const m of list) { const g = m.geometry, n = g.attributes.position.count; nv += n; ni += g.index ? g.index.count : n; }
  for (const k of names) { const a = first.attributes[k], f = k === 'position' || k === 'normal'; A[k] = new THREE.BufferAttribute(f ? new Float32Array(nv * 3) : new a.array.constructor(nv * a.itemSize), f ? 3 : a.itemSize, f ? false : a.normalized); out.setAttribute(k, A[k]); }
  const T = tint ? new Uint16Array(nv * 4) : null; if (T) out.setAttribute('tint', new THREE.BufferAttribute(T, 4, true));
  const index = new (nv > 65535 ? Uint32Array : Uint16Array)(ni), spans = [], nm = new THREE.Matrix3(); let v = 0, i = 0;
  for (const m of list) { const g = m.geometry, n = g.attributes.position.count, E = m.matrix.elements, N = nm.setFromMatrix4(m.matrix).elements, flip = m.matrix.determinant() < 0;
    for (const k of names) { const s = g.attributes[k], d = A[k].array, sz = A[k].itemSize;
      if (k === 'position') for (let j = 0, o = v * 3; j < n; j++, o += 3) { const x = s.getX(j), y = s.getY(j), z = s.getZ(j); d[o] = E[0] * x + E[4] * y + E[8] * z + E[12]; d[o + 1] = E[1] * x + E[5] * y + E[9] * z + E[13]; d[o + 2] = E[2] * x + E[6] * y + E[10] * z + E[14]; }
      else if (k === 'normal') for (let j = 0, o = v * 3; j < n; j++, o += 3) { const x = s.getX(j), y = s.getY(j), z = s.getZ(j); d[o] = N[0] * x + N[3] * y + N[6] * z; d[o + 1] = N[1] * x + N[4] * y + N[7] * z; d[o + 2] = N[2] * x + N[5] * y + N[8] * z; }
      else if (!s.isInterleavedBufferAttribute && s.array.constructor === d.constructor && s.itemSize === sz) d.set(s.array.subarray(0, n * sz), v * sz);
      else for (let j = 0; j < n; j++) for (let c = 0; c < sz; c++) A[k].setComponent(v + j, c, comp(s, j, c)); }
    if (T) { const c = m.material.color, r = Math.round(Math.min(1, c.r) * 65535), gg = Math.round(Math.min(1, c.g) * 65535), b = Math.round(Math.min(1, c.b) * 65535); for (let j = 0, o = v * 4; j < n; j++, o += 4) { T[o] = r; T[o + 1] = gg; T[o + 2] = b; T[o + 3] = 65535; } }
    const I = g.index; if (I) { const ia = I.array; for (let t = 0; t + 2 < I.count; t += 3) { index[i++] = ia[t] + v; index[i++] = ia[flip ? t + 2 : t + 1] + v; index[i++] = ia[flip ? t + 1 : t + 2] + v; } }
    else for (let t = 0; t + 2 < n; t += 3) { index[i++] = v + t; index[i++] = v + (flip ? t + 2 : t + 1); index[i++] = v + (flip ? t + 1 : t + 2); }
    spans.push([v, n]); v += n; }
  out.setIndex(new THREE.BufferAttribute(i === ni ? index : index.slice(0, i), 1)); out.computeBoundingBox(); out.computeBoundingSphere(); return { geometry: out, spans };
}
// A merged mesh drawn with the first one's material (white, the colours per vertex, when they differ).
function mergedMesh(list) {
  const mat = list[0].material, tint = list.some(m => !m.material.color.equals(mat.color)), { geometry, spans } = mergeGeometry(list, tint);
  if (tint) { mat.color.setRGB(1, 1, 1); mat.defines = { ...(mat.defines || {}), CS2_TINT: '' }; const key = mat.customProgramCacheKey(); mat.customProgramCacheKey = () => key + '-t'; mat.needsUpdate = true; }
  const mesh = new THREE.Mesh(geometry, mat); mesh.matrixAutoUpdate = false; mesh.castShadow = mesh.receiveShadow = false; mesh.userData.noShadow = true; mesh.userData.cs2 = true; geometry.userData.shared = true; return { mesh, spans };
}
const GLASS_OPACITY = .28, GLASS_TINT = new THREE.Color(.82, .9, .92), CLAIMED_OPACITY = .55;   // (CS2's glass: see-through, a faint green-blue; a textured window a pane claims: half)
const PROP_CELL = 50;   // (metres, the look's units: ≈ 320 game units — props merged per square of this)
// GD 1.1: the full look's normal / roughness maps (convert_world.py KEEP_MAPS) — drawn by the CS2_NM pass on Medium and
// up (cs2NmOf: added to the look's textures). The rest — every one on Low and Very Low, metal / AO / emission always —
// freed at load unless also a picture drawn (its decoded image closed — never sent to the GPU).
// GD 1.1 Phase 2: a baked material's CS2_NM maps from the loader's material `s` — its normal map (CS2's roughness in its
// alpha) when it reads the albedo's UVs (vMapUv: the shader samples it there), else the flat stand-in; the map's scale
// as GLTFLoader set it for a derivative frame (y negated), the roughness factor. (glTF's roughnessMap stays unused.)
// b13 water — CS2's water shading, cheaply (the owner: "make all maps' water exact as CS2 … but don't make it resource
// eater"). CS2 draws its water with csgo_water (Anubis's canal and coast) and csgo_water_fancy (Ancient's pools, Nuke's
// nuke_water): a surface whose ripples come from scrolling normal maps, a Fresnel blend of the reflected sky over the water's
// own colour seen through it (refraction tinted by its fog colour over its depth), and the sun's sharp highlight. Here, in
// one pass with no extra target: the ripples as a few travelling waves (and on Medium and up two octaves of noise), the
// reflection as the map's sky colours, the water's body as CS2's fog / decay colours seen through at a fixed opacity that
// rises to opaque with the Fresnel term (what lies under shallow water stays visible — a dropped gun on the bed). No screen
// reflection, caustics or edge foam (CS2's need depth or extra passes); refraction on High only (b15 water, below).
// FILES (materials/*.vmat, the owner's install): anubis_water_canal / _coast: g_vWaterFogColor (0.196 0.369 0.400) /
// (0.212 0.298 0.357), g_flReflectionAmount 0.9, g_flRefractionAmount 0.8, g_flNormalUvScale 800, g_flBumpStrength 4;
// hr_aztec_water_shallow: g_vWaterFogColor (0.592 0.490 0.349), g_vWaterDecayColor (0.380 0.502 0.231),
// g_flFresnelExponent 5, g_flReflectance 0.025, g_flSpecularPower 300, g_vWaveScale (20 15), g_flWavesSpeed 0.8;
// nuke_water: g_vWaterFogColor (0.427 0.737 0.894), g_vWaterDecayColor (0.439 0.878 0.957).
// inferno_fountain (materials/liquids/, Inferno's B-site fountain — 1.9.3 fountain fix): csgo_water_fancy, mapbuilder.water,
// g_vWaterFogColor (0.898 0.953 0.792) at g_flWaterFogStrength 0.3, g_vWaterDecayColor (0.122 0.635 0.522),
// g_flReflectance 0.2, g_flFresnelExponent 4, g_flSpecularPower 300, g_flWaterRoughnessMin 0.4, g_vWaveScale (6 8),
// g_flWavesSpeed 0.8. Its name has no "water" in it: the loader drew it as the map's plain untextured material — a still,
// white sheet ("like frozen"). CS2_WATER_MATS names the CS2 water materials whose names don't say so.
// OURS: the opacities, the wave set, the body's brightness (fitted to the maps' baked light by the look sheet); `k` the
// ripples' size (1: the canal's; the fountain's waves are ~2.5× finer in CS2: g_vWaveScale 6–8 against Ancient's 15–20).
// `shade` (0 elsewhere): the fountain's ripples lit across the sun — from its rim, looking down, the Fresnel reflection alone
// barely changed and Low's four waves read as a still sheet (1.9.3 fountain verify: 0.4–0.9% of its pixels moving in 0.5 s).
const WATER_LOOK = {
  anubis_water_canal: { fog: [.196, .369, .4], decay: [.25, .42, .43], r0: .02, spec: 300, alpha: .72, wave: 1, refl: .9 },
  anubis_water_coast: { fog: [.212, .298, .357], decay: [.25, .36, .4], r0: .02, spec: 300, alpha: .8, wave: 1.4, refl: .9 },
  hr_aztec_water_shallow: { fog: [.592, .49, .349], decay: [.38, .502, .231], r0: .025, spec: 300, alpha: .8, wave: .8, refl: .45 },   // (rough: g_flWaterRoughnessMin 0.8 — a dim, blurred reflection)
  nuke_water: { fog: [.427, .737, .894], decay: [.439, .878, .957], r0: .02, spec: 300, alpha: .55, wave: .8, refl: .6 },
  // (fog: its fog colour at its 0.3 strength over the decay colour — a clear basin, not CS2's fog colour at full)
  inferno_fountain: { fog: [.355, .73, .603], decay: [.122, .635, .522], r0: .06, spec: 300, alpha: .5, wave: .8, refl: .6, k: 2.2, shade: 1.4 },
};
// CS2's water materials (csgo_water / csgo_water_fancy, mapbuilder.water) whose names lack "water": of the 23 untextured
// materials in the eight maps' looks, only Inferno's fountain (the rest are glass, black_simple and four named water).
const CS2_WATER_MATS = new Set(['inferno_fountain']);
const waterKey = name => String(name || '').replace(/__nolm$/, '').replace(/\.\d+$/, '');
// Is a map look's material CS2 water (drawn with cs2WaterMaterial)? Untextured, named water or one of CS2_WATER_MATS
// (a textured "water" — Anubis' boat, Nuke's river decal, a watering can — is not).
export const isCs2Water = (name, map) => !map && (/water/i.test(String(name || '')) || CS2_WATER_MATS.has(waterKey(name)));
export const waterLook = name => WATER_LOOK[waterKey(name)] || WATER_LOOK.anubis_water_canal;
const WATER_U = { uTime: { value: 0 }, uDetail: { value: 1 }, uSkyH: { value: new THREE.Color(.62, .7, .78) }, uSkyZ: { value: new THREE.Color(.36, .5, .7) }, uRefr: { value: null }, uRefrOn: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) } };
const WATER_T0 = performance.now();
// b15 water (ITEM 13) — the three paths: Low / Very Low the planar surface (four travelling waves, the sky's Fresnel
// reflection, the sun's glint; no noise); Medium adds two octaves of ripple noise (the same single pass: never slower than
// before); High / Ultra add REFRACTION (CS2's csgo_water refraction layer, r_csgo_water_refraction [WEB-depot]): once a frame,
// at the first water drawn, the scene drawn so far (every opaque thing: the bed, a gun lying in it, a body wading) is copied
// out of the composer's buffer (one copyTexSubImage2D — no extra scene pass, no depth) and the water samples it through its
// ripple normal, tinted by the water's decay colour, under its own surface colour. Only into the composer's full-size,
// single-sample buffer (Ultra's MSAA buffer can't be copied from: there the High look stays the Medium one); never on a map
// without water (no water drawn, no copy). Cost (OURS): one full-buffer copy a frame on High while water is on screen.
let refrTex = null, refrFrame = -1, refrTarget = null; const REFR_SIZE = new THREE.Vector2();
export const waterRefractionOn = () => WATER_U.uRefrOn.value > .5;   // (tests)
export const _waterFrame = (r, scene) => waterFrame(r, scene);   // (tests: the water meshes' onBeforeRender)
function waterRefraction(r, b) { const t = r.getRenderTarget?.(), f = r.info?.render?.frame ?? -1;
  if (!(b === 'High' || b === 'Ultra') || !t || t.samples > 0 || !r.copyFramebufferToTexture) { WATER_U.uRefrOn.value = 0; return; }
  if (f === refrFrame && t === refrTarget) return;   // (this frame's copy is made: the other water meshes share it)
  r.getDrawingBufferSize(REFR_SIZE); if (t.width !== REFR_SIZE.x || t.height !== REFR_SIZE.y) { WATER_U.uRefrOn.value = 0; return; }   // (a probe's or a small pass's target: never)
  const type = t.texture?.type ?? THREE.UnsignedByteType;
  if (!refrTex || refrTex.image.width !== t.width || refrTex.image.height !== t.height || refrTex.type !== type) { refrTex?.dispose(); refrTex = new THREE.FramebufferTexture(t.width, t.height); refrTex.type = type; refrTex.minFilter = refrTex.magFilter = THREE.LinearFilter; refrTex.generateMipmaps = false; }
  try { r.copyFramebufferToTexture(refrTex); } catch { WATER_U.uRefrOn.value = 0; return; }
  refrFrame = f; refrTarget = t; WATER_U.uRefr.value = refrTex; WATER_U.uRes.value.set(t.width, t.height); WATER_U.uRefrOn.value = 1; }
function waterFrame(r, scene) { WATER_U.uTime.value = (performance.now() - WATER_T0) / 1000; const b = gdPresetNow?.()?.base; WATER_U.uDetail.value = b === 'Low' || b === 'Very Low' ? 0 : 1; waterRefraction(r, b);
  const L = scene?.userData?.outdoor; if (L?.horizon !== undefined) { WATER_U.uSkyH.value.set(L.horizon); WATER_U.uSkyZ.value.set(L.zenith ?? L.horizon).multiply(ZEN); } }
const ZEN = new THREE.Color(.8, .88, 1);
export function cs2WaterMaterial(name) { const W = waterLook(name), lin = c => new THREE.Color().setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace);
  const m = new THREE.ShaderMaterial({ name, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, fog: false,
    uniforms: { ...WATER_U, uSunDir: BAKED.uSunDir, uSun: BAKED.uSun, uFreeze: BAKED.uFreeze, uFog: { value: lin(W.fog) }, uDecay: { value: lin(W.decay) }, uR0: { value: W.r0 }, uSpec: { value: W.spec }, uAlpha: { value: W.alpha }, uWave: { value: W.wave }, uRefl: { value: W.refl }, uK: { value: W.k || 1 }, uShade: { value: W.shade || 0 } },
    vertexShader: 'varying vec3 vW;\nvoid main() { vec4 w = modelMatrix * vec4( position, 1.0 ); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: FREEZE_PARS + 'uniform float uTime; uniform float uDetail; uniform vec3 uSkyH; uniform vec3 uSkyZ; uniform vec3 uSunDir; uniform vec3 uSun; uniform vec3 uFog; uniform vec3 uDecay; uniform float uR0; uniform float uSpec; uniform float uAlpha; uniform float uWave; uniform float uRefl; uniform float uK; uniform float uShade; uniform sampler2D uRefr; uniform float uRefrOn; uniform vec2 uRes; varying vec3 vW;\n'
      + 'float h2( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }\n'
      + 'vec2 ng( vec2 p ) { vec2 i = floor( p ), f = fract( p ), u = f * f * ( 3.0 - 2.0 * f ), du = 6.0 * f * ( 1.0 - f ); float a = h2( i ), b = h2( i + vec2( 1.0, 0.0 ) ), c = h2( i + vec2( 0.0, 1.0 ) ), d = h2( i + vec2( 1.0, 1.0 ) );\n'
      + '  return du * vec2( ( b - a ) + ( a - b - c + d ) * u.y, ( c - a ) + ( a - b - c + d ) * u.x ); }\n'
      + 'void main() { vec2 p = vW.xz * uK; float t = uTime * uWave;\n'
      // (four travelling waves, 6–20 game units long — ~40–130 HU, CS2's normal tiles; their slopes the ripple normal)
      + '  vec2 g = vec2( 0.0 ); vec2 k; float s;\n'
      + '  k = vec2( 0.31, 0.12 ); s = cos( dot( k, p ) + t * 1.3 ); g += k * s * 0.10;\n'
      + '  k = vec2( -0.17, 0.39 ); s = cos( dot( k, p ) + t * 1.7 ); g += k * s * 0.08;\n'
      + '  k = vec2( 0.52, -0.33 ); s = cos( dot( k, p ) - t * 2.1 ); g += k * s * 0.05;\n'
      + '  k = vec2( -0.71, -0.58 ); s = cos( dot( k, p ) + t * 2.6 ); g += k * s * 0.03;\n'
      // (uK: waves uK× finer are uK× steeper — d/dx cos( k·x·uK ) = uK·k·… — or a fine pattern is a flat one)
      + '  g *= uK;\n'
      + '  if ( uDetail > 0.5 ) { g += ng( p * 0.9 + vec2( t * 0.35, t * 0.21 ) ) * 0.09 + ng( p * 2.3 - vec2( t * 0.5, -t * 0.3 ) ) * 0.04; }\n'
      + '  vec3 N = normalize( vec3( -g.x, 1.0, -g.y ) ); vec3 V = normalize( cameraPosition - vW ); if ( V.y < 0.0 ) N.y = -N.y;\n'
      + '  float c = clamp( abs( dot( N, V ) ), 0.0, 1.0 ), F = uR0 + ( 1.0 - uR0 ) * pow( 1.0 - c, 5.0 );\n'
      + '  vec3 R = reflect( -V, N ), sky = mix( uSkyH, uSkyZ, clamp( R.y * 1.5, 0.0, 1.0 ) );\n'
      // (the water's own colour: the decay tint looking down into it, its fog colour along a long path at a grazing look)
      + '  vec3 body = mix( uDecay, uFog, clamp( 1.0 - c, 0.0, 1.0 ) ) * ( 0.55 + 0.45 * clamp( uSunDir.y, 0.0, 1.0 ) );\n'
      // (uShade: a shallow basin seen from above — its ripples lit and shadowed across the sun, the light they bend onto the
      // bed; where the Fresnel sky can't show them, a steep look down into the fountain is never a still sheet. 0: the rest)
      + '  body *= 1.0 + uShade * dot( N.xz, normalize( uSunDir.xz + vec2( 1e-4 ) ) );\n'
      + '  float sp = pow( max( dot( R, normalize( uSunDir ) ), 0.0 ), uSpec ) * 4.0;\n'
      + '  vec3 col = mix( body, sky * 0.85, F * uRefl ) + uSun * sp * 0.25 * uRefl; float a = clamp( mix( uAlpha, 1.0, F * uRefl ) + sp * 0.2, 0.0, 1.0 );\n'
      // (High: refraction — the scene behind, bent by the ripples (less far off), seen through the water's own colour at
      // most of its opacity; the result is opaque: it already holds what lies behind)
      + '  if ( uRefrOn > 0.5 ) { vec2 suv = gl_FragCoord.xy / uRes, off = N.xz * ( 0.05 / ( 1.0 + length( cameraPosition - vW ) * 0.08 ) );\n'
      + '    vec3 under = texture2D( uRefr, clamp( suv + off, vec2( 0.002 ), vec2( 0.998 ) ) ).rgb, tint = uDecay / max( max( uDecay.r, uDecay.g ), max( uDecay.b, 0.001 ) );\n'
      + '    gl_FragColor = vec4( mix( under * mix( vec3( 1.0 ), tint, 0.35 ), gdFreeze( col ), clamp( a * 0.8, 0.0, 1.0 ) ), 1.0 ); }\n'
      + '  else gl_FragColor = vec4( gdFreeze( col ), a );\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });
  return m; }
export function cs2NmOf(s, map) { const n = s?.normalMap?.isTexture && map && s.normalMap.channel === map.channel ? s.normalMap : null;
  return { n, ns: s?.normalScale?.isVector2 ? s.normalScale.clone() : new THREE.Vector2(1, -1), rough: Number.isFinite(s?.roughness) ? Math.max(0, Math.min(1, s.roughness)) : 1 }; }
const nmKey = M => M.cs2Nm ? [M.cs2Nm.n?.uuid || 'f', M.cs2Nm.ns.x, M.cs2Nm.ns.y, M.cs2Nm.rough].join('/') : '';   // (merging: one material's maps per merged mesh)
const SPARE_MAPS = ['normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'clearcoatNormalMap'];
// v53 stage 6 (spec §5.2 "textures capped at 512–1024 with mip-maps"), GD 1.1: the GD preset's texture cap (gd-preset.js
// texCap) on the look's own pictures (walls, floors, props — the map's albedo) as they load: Low 1024, Very Low 512 (the
// import keeps 1024, its largest surfaces 2048, since GD 1.1: Medium and up draw them as imported). And its light map cap
// (lightCap) on the baked light map and its sun mask (8192 px on Dust II: 341 MB of the ~930 MB measured): Low 4096 (a
// quarter of the memory, the baked light softer, still CS2's own), Very Low 2048; Medium and up as imported. Each picture
// once (GLTFLoader's clones share their source); its mip-maps stay (three.js builds them at upload); the grading table
// and the sky keep their size. Resized with no premultiply / colour conversion (the light map's channels are data).
// 0: no cap. (Measured texture memory per preset: UPDATE-v53.0.md.)
const mapTexCap = () => { const c = gdPresetNow().texCap; return c > 0 ? c : 0; };
const lightCapNow = () => { const c = gdPresetNow().lightCap; return c > 0 ? c : 0; };
// GD 1.1 maps Phase 2: the CS2_NM pass (NM_PARS) on a preset without the light geometry — Medium, High, Ultra; never Low
// or Very Low (their programs, draws and memory as before: no normal map uploaded, no directional map fetched). Its
// normal maps' cap (px; 0: as imported, ≤ the import's TEX 1024): Medium 512 (a quarter of the memory: at full size
// they would add about as much as the look's own pictures — ~930 MB on Dust II before them), High and Ultra (ssao: the
// High tier) as imported. (lookKey needs nothing more: Medium and High differ in lightCap already.)
export const nmPreset = (P = gdPresetNow()) => !!P && !P.mapLow;
export const nmCap = (P = gdPresetNow()) => !nmPreset(P) || P.ssao ? 0 : 512;
// The look's file for preset row P: the light geometry (models.maps.<id>.low — ~500k triangles, 512 px pictures, no normal
// maps: look_all.sh) on a preset with mapLow (Low, Very Low) when the import made one; else the full one. (A LAN guest on
// Low downloads only the light file.)
export const lookFile = (v, P) => { const low = typeof v?.low === 'string' ? v.low : v?.low?.file; return P?.mapLow && low ? low : v?.file; };
// What a kept look was prepared for: a preset with other caps, geometry or tiles loads it again (behind a loading card).
const lookKey = () => { const P = gdPresetNow(); return [mapTexCap(), lightCapNow(), P.mapLow ? 1 : 0, P.tiles | 0].join('|'); };
const fitData = async (img, size) => { const w = img?.width || 0, h = img?.height || 0; if (!w || !h || Math.max(w, h) <= size) return img; const k = size / Math.max(w, h);
  const out = await createImageBitmap(img, { resizeWidth: Math.max(1, Math.round(w * k)), resizeHeight: Math.max(1, Math.round(h * k)), resizeQuality: 'high', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); img.close?.(); return out; };
async function capMapTextures(gltf, cap, light = null, lightCap = 0) {
  if (!cap && !lightCap) return; const srcs = new Map();
  if (cap) gltf.scene.traverse(o => { if (!o.isMesh) return; for (const m of [].concat(o.material || [])) for (const t of [m?.map, m?.emissiveMap]) { if (t?.isTexture && t.image?.width > cap) { const s = t.source || t; if (!srcs.has(s)) srcs.set(s, []); srcs.get(s).push(t); } } });   // (GD 1.1 b5: and CS2_L2's layer 2, the emissive slot)
  if (lightCap) for (const t of [light?.tex, light?.mask]) if (t?.isTexture && t.image?.width > lightCap) srcs.set(t.source || t, [t, lightCap]);
  { const nc = nmCap(); if (nc) { const more = new Map(); gltf.scene.traverse(o => { if (!o.isMesh) return; for (const m of [].concat(o.material || [])) { const t = m?.normalMap; if (!t?.isTexture || !(t.image?.width > nc)) continue; const s = t.source || t; if (!srcs.has(s)) (more.get(s) || more.set(s, []).get(s)).push(t); } });   // (Medium: the CS2_NM pass's normal maps; one also an albedo — never — keeps the albedo's cap)
    for (const [s, ts] of more) srcs.set(s, [...ts, nc]); } }
  await Promise.all([...srcs.values()].map(async ts => { const size = typeof ts[ts.length - 1] === 'number' ? ts.pop() : cap; try { const im = await fitData(ts[0].image, size); for (const t of ts) { t.image = im; t.needsUpdate = true; } } catch {} }));
}
// GD 1.1: the map-wide merged world meshes (one per material: a camera's frustum rejected none of them) cut into squares
// of about TILE_M (≈ 260 game units) by each triangle's middle, at most `tiles` a mesh (the preset's: Medium and up 9 —
// a 3 × 3 at most, the squares grown to fit; Low / Very Low 0, kept whole: there the draw calls are the limit and the
// light geometry is drawn) — each tile its own draw on the same vertices (only the index is sorted, one copy), with its
// own tight bounds, so what is behind the camera is skipped. Only a mesh worth it: wider than 2 squares, TILE_MIN_TRIS
// triangles or more. tileIndex: the pure part (tests/cs2-merge.mjs) — the triangles of geometry g (its draw range) by
// square: [x0, z0] the corner, cw × ch a square, nx × nz of them (world x / z through matrix elements E); returns the
// sorted index and each tile's { start, count, box } (box in the geometry's own space).
export const TILE_M = 40, TILE_MIN_TRIS = 4096;
export function tileIndex(g, E, x0, z0, cw, ch, nx, nz) {
  const I = g.index, P = g.attributes.position, ix = I.array, s0 = g.drawRange.start || 0, s1 = Math.min(ix.length, s0 + (Number.isFinite(g.drawRange.count) ? g.drawRange.count : ix.length)), n = ((s1 - s0) / 3) | 0, key = new Uint16Array(n), cnt = new Uint32Array(nx * nz);
  for (let t = 0; t < n; t++) { const a = ix[s0 + t * 3], b = ix[s0 + t * 3 + 1], c = ix[s0 + t * 3 + 2], x = (P.getX(a) + P.getX(b) + P.getX(c)) / 3, y = (P.getY(a) + P.getY(b) + P.getY(c)) / 3, z = (P.getZ(a) + P.getZ(b) + P.getZ(c)) / 3;
    const wx = E[0] * x + E[4] * y + E[8] * z + E[12], wz = E[2] * x + E[6] * y + E[10] * z + E[14], kx = Math.min(nx - 1, Math.max(0, Math.floor((wx - x0) / cw))), kz = Math.min(nz - 1, Math.max(0, Math.floor((wz - z0) / ch))); key[t] = kz * nx + kx; cnt[key[t]]++; }
  const at = new Uint32Array(nx * nz); for (let k = 1; k < nx * nz; k++) at[k] = at[k - 1] + cnt[k - 1] * 3;
  const sorted = new ix.constructor(n * 3), fill = at.slice(); for (let t = 0; t < n; t++) { const p = fill[key[t]]; sorted[p] = ix[s0 + t * 3]; sorted[p + 1] = ix[s0 + t * 3 + 1]; sorted[p + 2] = ix[s0 + t * 3 + 2]; fill[key[t]] = p + 3; }
  const tiles = [], v = new THREE.Vector3(); for (let k = 0; k < nx * nz; k++) { if (!cnt[k]) continue; const box = new THREE.Box3(); for (let j = at[k]; j < at[k] + cnt[k] * 3; j++) box.expandByPoint(v.fromBufferAttribute(P, sorted[j])); tiles.push({ start: at[k], count: cnt[k] * 3, box }); }
  return { index: sorted, tiles };
}
export function tileMesh(mesh, tiles) {
  const g = mesh.geometry; if (!(tiles >= 2) || !g.index || !g.attributes.position || g.groups.length || g.index.count / 3 < TILE_MIN_TRIS) return null;
  if (!g.boundingBox) g.computeBoundingBox(); const wb = g.boundingBox.clone().applyMatrix4(mesh.matrix), sx = wb.max.x - wb.min.x, sz = wb.max.z - wb.min.z; if (Math.max(sx, sz) <= 2 * TILE_M) return null;
  const per = Math.max(1, Math.floor(Math.sqrt(tiles))), nx = Math.min(per, Math.max(1, Math.ceil(sx / TILE_M))), nz = Math.min(per, Math.max(1, Math.ceil(sz / TILE_M))); if (nx * nz < 2) return null;
  const { index, tiles: T } = tileIndex(g, mesh.matrix.elements, wb.min.x, wb.min.z, sx / nx || 1, sz / nz || 1, nx, nz); if (T.length < 2) return null; const ia = new THREE.BufferAttribute(index, 1);
  return T.map(t => { const tg = new THREE.BufferGeometry(); for (const k in g.attributes) tg.setAttribute(k, g.attributes[k]); tg.setIndex(ia); tg.setDrawRange(t.start, t.count); tg.boundingBox = t.box; tg.boundingSphere = t.box.getBoundingSphere(new THREE.Sphere()); tg.userData.shared = true;
    const m = new THREE.Mesh(tg, mesh.material); m.matrixAutoUpdate = false; m.matrix.copy(mesh.matrix); m.castShadow = mesh.castShadow; m.receiveShadow = mesh.receiveShadow; m.renderOrder = mesh.renderOrder; m.layers.mask = mesh.layers.mask; Object.assign(m.userData, mesh.userData, { tile: true }); return m; });
}
// b15 ITEM 20 (Medium = 60 fps on weak hardware): the tiles of one mesh drawn as ONE draw. Measured (tools/gd-benchmark.mjs
// census, Dust II, Medium, 1920×1080): ~520 of a frame's ~600 scene draws were the map's tiles — 9 objects a material, each
// its own walk, cull, sort entry, uniform refresh, VAO bind and draw; three.js's per-draw work was ~35 % of the main thread at
// CPU ×4. Here the tiles of a mesh stay ONE object (one geometry, one VAO, the shared sorted index): culled whole by its
// bounds, then just before it is drawn (onBeforeRender, per camera) its draw range is set to the span from the first to the
// last tile the camera's frustum touches. The tiles are in rows (tileIndex), so the span is the visible tiles plus at most
// the ones between them — the same triangles as the tiles drew, sometimes a few more off-screen ones (the vertex stage
// only: clipped, no pixels), never the whole mesh when only a corner is in view. The picture is the same. [GD]
const SPAN_F = new THREE.Frustum(), SPAN_M = new THREE.Matrix4(); let spanCam = null, spanFrame = -1;
export function tileSpan(T) {
  if (!T?.length) return null; const g0 = T[0].geometry, g = new THREE.BufferGeometry(); for (const k in g0.attributes) g.setAttribute(k, g0.attributes[k]); g.setIndex(g0.index);
  const ts = T.map(t => ({ start: t.geometry.drawRange.start, count: t.geometry.drawRange.count, box: t.geometry.boundingBox, wbox: new THREE.Box3() })).sort((a, b) => a.start - b.start);
  const bb = new THREE.Box3(); for (const t of ts) bb.union(t.box); g.boundingBox = bb; g.boundingSphere = bb.getBoundingSphere(new THREE.Sphere()); g.userData.shared = true;
  const first = ts[0].start, last = ts[ts.length - 1].start + ts[ts.length - 1].count; g.setDrawRange(first, last - first);
  const m = new THREE.Mesh(g, T[0].material), src = T[0]; m.matrixAutoUpdate = false; m.matrix.copy(src.matrix); m.castShadow = src.castShadow; m.receiveShadow = src.receiveShadow; m.renderOrder = src.renderOrder; m.layers.mask = src.layers.mask; Object.assign(m.userData, src.userData, { tile: true, span: ts.length });
  const at = new Float32Array(16).fill(NaN);
  m.onBeforeRender = (renderer, scene, camera, geo) => {
    const E = m.matrixWorld.elements; let moved = false; for (let i = 0; i < 16; i++) if (at[i] !== E[i]) { moved = true; break; }
    if (moved) { at.set(E); for (const t of ts) t.wbox.copy(t.box).applyMatrix4(m.matrixWorld); }
    const fr = renderer.info.render.frame; if (camera !== spanCam || fr !== spanFrame) { spanCam = camera; spanFrame = fr; SPAN_F.setFromProjectionMatrix(SPAN_M.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); }
    let a = -1, b = -1; for (let i = 0; i < ts.length; i++) if (SPAN_F.intersectsBox(ts[i].wbox)) { if (a < 0) a = i; b = i; }
    if (a < 0) geo.drawRange.count = 0; else { geo.drawRange.start = ts[a].start; geo.drawRange.count = ts[b].start + ts[b].count - ts[a].start; }
  };
  return m;
}
export const __prepareLook = (id, gltf, light) => prepare(id, gltf, light);   // (tests: a look prepared from a made-up scene, no renderer)
function prepare(id, gltf, light, key = '') {
  if (kept) dispose(kept); const textures = new Set(), meshes = [], still = [], root = new THREE.Group(), r = globalThis.__infra?.renderer, an = anisotropy();
  gltf.scene.updateMatrixWorld(true); const movers = new Map(), spare = new Set();   // (doors and breakables, by their entity: convert_world.py names them mover_e<entity>)
  // (GD 1.1 Phase 2: the CS2_NM pass when the preset has it and the look carries normal maps — an older import has none)
  let nmN = 0; if (light && nmPreset()) gltf.scene.traverse(o => { if (o.isMesh && o.material?.normalMap?.isTexture) nmN++; }); const nmOn = nmN > 0;
  const moverOf = o => { for (let q = o; q; q = q.parent) { const m = /^mover_e(\d+)/.exec(q.name || ''); if (m) return +m[1]; } return -1; };
  const props = new Map(), propOf = o => { for (let q = o; q; q = q.parent) { const m = /^prop_p(\d+)/.exec(q.name || ''); if (m) return +m[1]; } return -1; };   // (physics props: prop_p<i> — arena-physprops.js moves them)
  if (light) { const d = light.sun || [0, 1, 0], c = light.color || [1, 1, 1], k = light.brightness ?? 2.5; BAKED.uSunDir.value.set(d[0], d[1], d[2]).normalize(); BAKED.uSun.value.setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace).multiplyScalar(k);   /* (the colour is sRGB; its brightness scales the linear light) */ BAKED.uLScale.value = light.scale || 4; textures.add(light.tex); BAKED.uSunMask.value = light.mask || null; BAKED.uHasMask.value = light.mask ? 1 : 0; if (light.mask) textures.add(light.mask);
    /* (GD 1.1 Phase 2: the directional light map, its decode's knobs from the manifest — 1 / none unless the by-eye check moved them) */ BAKED.uLmDir.value = nmOn && light.dirTex || null; BAKED.uDirOn.value = BAKED.uLmDir.value ? 1 : 0; if (BAKED.uLmDir.value) textures.add(light.dirTex); else light.dirTex?.image?.close?.();
    BAKED.uNmY.value = light.nmY === -1 ? -1 : 1; BAKED.uDirFlip.value.set(light.dirFlip?.[0] === -1 ? -1 : 1, light.dirFlip?.[1] === -1 ? -1 : 1); BAKED.uDirK.value = Number.isFinite(+light.dirK) ? Math.max(0, Math.min(1, +light.dirK)) : 1; BAKED.uSpecK.value = Number.isFinite(+light.specK) ? Math.max(0, Math.min(2, +light.specK)) : 1; }
  // (CS2's grading: the map's exposure — as fitted to CS2's footage, else its auto exposure's range at EXPOSURE_AT — curve and table)
  { const P = light?.post; if (P && Array.isArray(P.curve) && P.curve.length === 7) { const [A, B, C, D, E, F, W] = P.curve, e0 = Math.min(...P.exposure), e1 = Math.max(...P.exposure);
      BAKED.uCurveA.value.set(A, B, C, D); BAKED.uCurveB.value.set(E, F, W, (Number.isFinite(P.use) ? P.use : e0 + (e1 - e0) * EXPOSURE_AT) * 2 ** (P.bias || 0)); BAKED.uGrade.value = 1; BAKED.uLut.value = light.lutTex || null; BAKED.uLutOn.value = light.lutTex ? 1 : 0; if (light.lutTex) textures.add(light.lutTex);
      /* (b12 maps/atmo2: Ancient's grade for Map atmosphere Rich, beside the map's own — mapGrade picks) */ gradeLast = null; const rg = richGradeOf(id, P, light.look, light.ancient, light.lutTex?.image?.data || null, richHaze(light.fog, light.skyTex ? light.sky?.horizon : null), light.ancient?.lut?.image?.data || null); light.ancient?.lut?.dispose?.();
      if (rg) { rg.tex = lut3(rg.lut); rg.lut = null; textures.add(rg.tex); } gradeLast = { id, own: { curve: P.curve.slice(), w: BAKED.uCurveB.value.w, use: P.use }, lut: light.lutTex || null, look: light.look || null, rich: rg }; mapGrade(); }
    else { gradeLast = null; BAKED.uGrade.value = 0; BAKED.uLutOn.value = 0; BAKED.uLut.value = null; } }
  // (CS2's sky, graded as the map: arena-scene.js lays it on its sky dome)
  if (light?.skyTex) { textures.add(light.skyTex); root.userData.sky = { tex: light.skyTex, yaw: light.sky?.yaw || 0, horizon: light.sky?.horizon || null }; }
  // (GD 1.1: the map's own fog, when its look.json has it — else none; arena-scene.js turns the scene's haze off on a baked look)
  root.userData.fog = light ? mapFog(light.fog, ARENA_MAPS[id]?.hammer, light.skyTex ? light.sky?.horizon : null) : (fogLast = null, BAKED.uFogOn.value = 0, null);   /* (b12 maps/atmo: Map atmosphere — mapFog) */
  // Movers the look has no node for (import-cs2-map.mjs: look 'bounds' — Nuke's vent grille on A, a prop CS2 opens and
  // breaks): theirs are the meshes wholly in the mover's box (game units, as placeRender puts the look's metres).
  const Mp = ARENA_MAPS[id], Hm = Mp?.hammer, claims = Hm ? (Mp.movers || []).filter(m => m.lookBounds && !m.pane).map(m => ({ e: m.e, b: m.box, pad: 8 * Hm.U })) : [];
  const gameBox = (g, mat) => { if (!g.boundingBox) g.computeBoundingBox(); const bb = new THREE.Box3().copy(g.boundingBox).applyMatrix4(mat), k = 39.3701 * Hm.U;
    return [k * bb.min.z - Hm.x0 * Hm.U - Hm.W / 2, k * bb.max.z - Hm.x0 * Hm.U - Hm.W / 2, k * bb.min.y - Hm.zLow * Hm.U, k * bb.max.y - Hm.zLow * Hm.U, -k * bb.max.x + Hm.y1 * Hm.U - Hm.D / 2, -k * bb.min.x + Hm.y1 * Hm.U - Hm.D / 2]; };
  const within = (q, b, pad) => q[0] >= b[0] - pad && q[1] <= b[1] + pad && q[4] >= b[2] - pad && q[5] <= b[3] + pad && q[2] >= b[4] - pad && q[3] <= b[5] + pad;   // (q: x0 x1 y0 y1 z0 z1; b: a mover's box)
  const claimOf = (o, g) => { if (!claims.length || !g.attributes.position) return -1; const q = gameBox(g, o.matrixWorld); for (const { e, b, pad } of claims) if (within(q, b, pad)) return e; return -1; };
  // (1.9.4: a door whose picture the export lost — Cache's — takes the look's own picture of its material: gd-door-look.js)
  const doorEnts = new Set((Mp?.movers || []).filter(m => m.kind === 'rotdoor').map(m => m.e)), lent = doorEnts.size ? borrowDoorMaps(gltf.scene, moverOf) : null;
  gltf.scene.traverse(o => { if (!o.isMesh) return; const s = o.material, g = o.geometry; let mv = moverOf(o); if (mv < 0) mv = claimOf(o, g); const map = s.map || (mv >= 0 && doorEnts.has(mv) && lent?.get(s.name.replace(/__nolm$/, '').replace(/\.\d+$/, ''))) || null;
    if (map) { map.anisotropy = an; textures.add(map); }
    for (const k of SPARE_MAPS) if (s[k]?.isTexture) spare.add(s[k]);   // (GD 1.1: kept in the file for the normal-map pass to come — freed below)
    const kind = !light ? null : /__nolm$/.test(s.name) ? (g.attributes.color?.itemSize === 4 ? 'vertex' : null) : g.attributes.uv1 ? 'map' : null;
    // CS2's glass (its own shader: the export gives it no texture and calls it opaque — drawn solid white): see-through,
    // a faint tint, drawn after the walls, not hiding what is behind it (look-cuts.js seeThroughName).
    const glassy = seeThroughName(s.name.replace(/__nolm$/, '').replace(/\.\d+$/, ''), !!map), clear = s.transparent || glassy;
    const common = { map, side: s.side, alphaTest: s.alphaTest, transparent: clear, depthWrite: !clear, name: s.name, fog: !light };   // (GD 1.1: baked, the map's own fog is in its shader — bakedFog / skyFog — never the scene's)
    // CS2's static overlays (graffiti, signs, stains, road paint — install_look.py: blend mode and opacity by material
    // name; Blender's .001 … and the __nolm mark dropped): exported as solid sheets, drawn here as CS2 draws them.
    const ov = light?.overlays?.[s.name.replace(/__nolm$/, '').replace(/\.\d+$/, '')] || null;
    let m;
    const nm = nmOn && kind && !(ov?.[0] === 3 && map) && !isCs2Water(s.name, map) ? cs2NmOf(s, map) : null; if (nm?.n) { nm.n.anisotropy = an; textures.add(nm.n); }
    const l2 = kind && !ov ? cs2L2Of(s, map, g) : null; if (l2) { l2.map.anisotropy = an; textures.add(l2.map); }   // (GD 1.1 b5: CS2_L2 — kept, not freed with the spare maps)   // (CS2_NM, the baked materials: their normal maps uploaded with the look's — the rest freed below)
    // CS2's water (Anubis's canal, coast) has its own shader and no texture: a clear teal surface the sun glints on.
    if (isCs2Water(s.name, map)) { m = cs2WaterMaterial(s.name); /* (b13 water: CS2's water shading — cs2WaterMaterial above; was a flat teal Lambert at 0.84) */ /* (v53 LOOK: was a MeshStandardMaterial at roughness 0.1 — on High it mirrored graphics.js's global room environment (scene.environment: its ceiling light) as a white square on Ancient's water, which the bloom spread; a material's envMapIntensity does not reach scene.environment. CS2 reflects the map's own cube maps there (look.json probes: not converted yet) — until then no reflection, as on Medium) */ const mesh = new THREE.Mesh(g, m); mesh.matrixAutoUpdate = false; mesh.matrix.copy(o.matrixWorld); mesh.renderOrder = 1; mesh.userData.noShadow = true; mesh.userData.cs2 = true; mesh.userData.water = true; mesh.onBeforeRender = waterFrame; g.userData.shared = true; meshes.push(mesh); s.dispose(); root.add(mesh); return; }
    if (ov?.[0] === 3 && map) { m = new THREE.MeshBasicMaterial({ map, color: s.color, opacity: ov[1], side: s.side, name: s.name, transparent: true, depthWrite: false, toneMapped: false, fog: false, blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.SrcColorFactor }); m.onBeforeCompile = mod2x; m.customProgramCacheKey = () => 'cs2-mod2x'; }
    else if (kind === 'map') { m = new THREE.MeshBasicMaterial({ ...common, color: s.color, lightMap: light.tex }); m.onBeforeCompile = bakedLM; m.customProgramCacheKey = nm ? (l2 ? (l2.uv3 ? () => 'cs2-baked-lm-n-l2u' : () => 'cs2-baked-lm-n-l2') : () => 'cs2-baked-lm-n') : l2 ? (l2.uv3 ? () => 'cs2-baked-lm-l2u' : () => 'cs2-baked-lm-l2') : () => 'cs2-baked-lm'; if (nm) m.cs2Nm = nm; if (l2) m.cs2L2 = l2; }
    else if (kind === 'vertex') { m = new THREE.MeshBasicMaterial({ ...common, color: s.color, vertexColors: true }); m.onBeforeCompile = bakedVL; m.customProgramCacheKey = nm ? (l2 ? (l2.uv3 ? () => 'cs2-baked-vl-n-l2u' : () => 'cs2-baked-vl-n-l2') : () => 'cs2-baked-vl-n') : l2 ? (l2.uv3 ? () => 'cs2-baked-vl-l2u' : () => 'cs2-baked-vl-l2') : () => 'cs2-baked-vl'; if (nm) m.cs2Nm = nm; if (l2) m.cs2L2 = l2; }
    // Without baked light: Lambert (lit by the sun and sky, as the other maps), cheaper than the loader's standard material.
    else { m = new THREE.MeshLambertMaterial({ ...common, color: s.color.clone().multiplyScalar(LIT) }); m.userData.litK = LIT; }
    if (ov && ov[0] === 2) { if (!(m.alphaTest > 0)) m.alphaTest = .5; } else if (ov && ov[0] !== 3) { m.transparent = true; m.depthWrite = false; m.opacity = ov[1]; }   // (2: cut out by its alpha; 1: blended, times its opacity)
    if (s.transparent || ov) { m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -4; }
    if (glassy) { m.opacity = GLASS_OPACITY; m.color.multiply(GLASS_TINT); }
    m.userData.noGlow = true;   // (v53 LOOK: graphics.js's High glow never boosts the map's own unlit materials ×2.6 — a white untextured one under Ancient's water drew a white square; CS2's own bloom is the map's .vpost)
    m.forceSinglePass = true;   // (three.js draws a transparent double-sided material twice a frame, flagging it for a new program each time: one pass)   // (decals, signs and overlays lie on walls: drawn over them, whatever the order, even seen head-on)
    s.dispose(); const mesh = new THREE.Mesh(g, m); mesh.matrixAutoUpdate = false; mesh.matrix.copy(o.matrixWorld); if (m.transparent) mesh.renderOrder = 1;
    // Baked: its shadows are in its light; it neither casts nor takes the sun's shadow map (graphics.js flags it so).
    if (kind || ov) { mesh.castShadow = mesh.receiveShadow = false; mesh.userData.noShadow = true; } else { mesh.castShadow = !clear; mesh.receiveShadow = true; }
    if (glassy) mesh.userData.glass = true;
    mesh.userData.cs2 = true; g.userData.shared = true; meshes.push(mesh);
    const pp = mv >= 0 ? -1 : propOf(o);
    if (mv < 0 && pp < 0) still.push(mesh);   // (the map's fixed surfaces: its sun casters, below)
    if (mv >= 0) { let G = movers.get(mv); if (!G) { G = new THREE.Group(); G.name = 'mover_e' + mv; movers.set(mv, G); root.add(G); } G.add(mesh); } else if (pp >= 0) { let G = props.get(pp); if (!G) { G = new THREE.Group(); G.name = 'prop_p' + pp; props.set(pp, G); root.add(G); } G.add(mesh); } else root.add(mesh); });
  { const drawn = new Set([...textures].map(t => t?.source)); for (const t of spare) if (!textures.has(t) && !drawn.has(t.source)) { t.dispose(); t.image?.close?.(); } }
  // All of a mesh's corners in game units (x, y up, z: as placeRender puts the look's metres), its matrix applied.
  const gameOf = mesh => { const P = mesh.geometry.attributes.position, E = mesh.matrix.elements, k = 39.3701 * Hm.U, g = new Float64Array(P.count * 3);
    for (let v = 0; v < P.count; v++) { const sx = P.getX(v), sy = P.getY(v), sz = P.getZ(v);
      g[v * 3] = k * (E[2] * sx + E[6] * sy + E[10] * sz + E[14]) - Hm.x0 * Hm.U - Hm.W / 2; g[v * 3 + 1] = k * (E[1] * sx + E[5] * sy + E[9] * sz + E[13]) - Hm.zLow * Hm.U; g[v * 3 + 2] = -k * (E[0] * sx + E[4] * sy + E[8] * sz + E[12]) + Hm.y1 * Hm.U - Hm.D / 2; } return g; };
  const moverBox = G => { const b = [Infinity, -Infinity, Infinity, -Infinity, Infinity, -Infinity]; G.traverse(o => { if (!o.isMesh || !o.geometry.attributes.position) return; const q = gameBox(o.geometry, o.matrix); b[0] = Math.min(b[0], q[0]); b[1] = Math.max(b[1], q[1]); b[2] = Math.min(b[2], q[4]); b[3] = Math.max(b[3], q[5]); b[4] = Math.min(b[4], q[2]); b[5] = Math.max(b[5], q[3]); }); return b; };   // ([minX, maxX, minZ, maxZ, y0, y1], as a mover's box)
  // A door whose look stands another way than its collision (Overpass's metal door: its model's up is its own x — the
  // export drew it lying across the doorway while its collision stood shut in it): turned a quarter about its hinge onto
  // its collision (look-cuts.js doorTurn). Its flat place is kept for the cut below (CS2's own static copy lies there).
  const flatOf = new Map();
  if (Hm) for (const m of Mp.movers || []) { const G = m.kind === 'rotdoor' && movers.get(m.e); if (!G) continue; const lb = moverBox(G), t = doorTurn(lb, m.box, m.hinge, 8 * Hm.U); if (!t) continue;
    const k = 39.3701 * Hm.U, h = new THREE.Vector3(-(m.hinge[2] - Hm.y1 * Hm.U + Hm.D / 2) / k, (m.hinge[1] + Hm.zLow * Hm.U) / k, (m.hinge[0] + Hm.x0 * Hm.U + Hm.W / 2) / k);
    const ax = t.axis === 'x' ? new THREE.Vector3(0, 0, 1) : t.axis === 'y' ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(-1, 0, 0);   // (game x, y, z: the look's z, y, −x)
    const M = new THREE.Matrix4().makeTranslation(h.x, h.y, h.z).multiply(new THREE.Matrix4().makeRotationAxis(ax, t.angle)).multiply(new THREE.Matrix4().makeTranslation(-h.x, -h.y, -h.z));
    G.traverse(o => { if (o.isMesh) o.matrix.premultiply(M); }); flatOf.set(m.e, lb); (root.userData.doorTurns ??= []).push(m.e); }
  // A mover's own model a second time as fixed scenery — Nuke's doors: CS2's own copy of each door stood swung open beside
  // the doorway while the door you open stood in it: two doors. The export merges the fixed copies of a material across
  // the map into one mesh, so the copy goes by its pieces (look-cuts.js dupCut): of a mesh of the mover's model (its
  // material, or its handle's or glass's: the same name plus a suffix), each island wholly inside the mover's closed or
  // open space shaped like one of the mover's own islands. The frame, jambs and trims round the door (often the same
  // metal) stay: cut by triangle they left 2–4 unit see-through strips round every door. Its colour goes to the door that
  // moves (that one came without CS2's tint). Decorative doors elsewhere stay.
  if (Hm && movers.size && !globalThis.__noDedupe) {   /* (__noDedupe: pictures without it, to compare) */ const base = n => String(n || '').replace(/__nolm$/, '').replace(/\.\d+$/, ''), own = new Map(), shapes = new Map(), pad = 6 * Hm.U, tol = 1.2 * Hm.U;
    for (const [e, G] of movers) { const set = new Set(), sh = []; G.traverse(o => { if (!o.isMesh) return; set.add(base(o.material.name)); const I = o.geometry.index; if (!I || !o.geometry.attributes.position) return; const L = islandsOf(gameOf(o), I.array, 4 / tol); for (let i = 0; i < L.n.length; i++) sh.push(sizeOf(L, i)); }); own.set(e, set); shapes.set(e, sh); }
    const white = c => c.r > .97 && c.g > .97 && c.b > .97, overlap = (q, b) => q[0] <= b[1] + pad && q[1] >= b[0] - pad && q[4] <= b[3] + pad && q[5] >= b[2] - pad && q[2] <= b[5] + pad && q[3] >= b[4] - pad;
    let cut = 0; const gone = [];
    for (const mesh of still) { const n = base(mesh.material.name), g = mesh.geometry, I = g.index, P = g.attributes.position; if (!I || !P) continue; let q = null; const near = [];
      for (const m of Mp.movers || []) { const set = own.get(m.e); if (!set) continue; let match = false; for (const b of set) if (n === b || n.startsWith(b + '_')) { match = true; break; } if (!match) continue;
        q ??= gameBox(g, mesh.matrix); for (const b of [m.box, ...(m.kind === 'rotdoor' && m.open ? [m.open['+'], m.open['-']] : []), flatOf.get(m.e)]) if (b && overlap(q, b)) near.push({ b, shapes: shapes.get(m.e), m, set }); }
      if (!near.length) continue; const ia = I.array, go = dupCut(gameOf(mesh), ia, near, pad, tol); if (!go) continue;
      const keep = []; for (let t = 0; t < ia.length; t += 3) if (!go[t / 3]) keep.push(ia[t], ia[t + 1], ia[t + 2]);
      cut += (ia.length - keep.length) / 3; (root.userData.dupBy ??= {})[n] = ((root.userData.dupBy[n] || 0) + (ia.length - keep.length) / 3);
      for (const h of near) if (h.set.has(n) && !white(mesh.material.color)) movers.get(h.m.e).traverse(o => { if (o.isMesh && base(o.material.name) === n && white(o.material.color)) o.material.color.copy(mesh.material.color); });
      if (!keep.length) { gone.push(mesh); continue; }
      const ng = new THREE.BufferGeometry(); for (const a in g.attributes) ng.setAttribute(a, g.attributes[a]); ng.setIndex(new THREE.BufferAttribute(new ia.constructor(keep), 1)); ng.userData.shared = true; mesh.geometry = ng; }
    for (const mesh of gone) { mesh.removeFromParent(); still.splice(still.indexOf(mesh), 1); meshes.splice(meshes.indexOf(mesh), 1); mesh.material.dispose(); }
    root.userData.duplicates = cut; }
  // 1.9.4: each door in CS2's own tint (its entity's rendercolor — gd-doors.js doorTint), after the copies above lent
  // theirs; a breakable door's damage models (gd-door-look.js).
  if (Hm) for (const m of Mp.movers || []) { if (m.kind !== 'rotdoor') continue; const G = movers.get(m.e); if (!G) continue; if (m.tint) tintDoor(G, m.tint); lightUnbaked(G, still, { lm: light?.tex?.image, mask: light?.mask?.image }).catch(() => 0); if (m.breaks) doorStages(G, m.model); }   // (lightUnbaked: a door the export baked no light for — Cache's — lit as the props round it)
  // v53 PROPS final: a physics prop's own model a second time as fixed scenery. The export's world holds a copy of each
  // prop_physics model where the map put it (Mirage: a node per model — its seven cinder blocks, pots, cans, bottles —
  // Overpass and Inferno inside the merged world), so a prop the host knocked left its copy standing where it stood, lit
  // by the world's light (Overpass's spray can turned bright white). Cut from the fixed surfaces by whole islands, as the
  // doors' copies: of a mesh of one of the prop's materials, each island (look-cuts.js islandsOf) wholly inside the prop's
  // own box — the copy, a lid, a label (the export's copy is not always split into islands shaped like the prop's own:
  // Overpass's food box and spray can were not, so no shape test). The same model elsewhere (scenery, another prop) is in
  // no box: it stays.
  if (Hm && props.size && !globalThis.__noPropCut) {   /* (__noPropCut: pictures without it, to compare) */ const base = n => String(n || '').replace(/__nolm$/, '').replace(/\.\d+$/, ''), own = new Map(), pad = 2 * Hm.U, tol = 1.2 * Hm.U, gone = []; let cut = 0;
    for (const G of props.values()) { const b = moverBox(G), mats = new Set(); G.traverse(o => { if (o.isMesh) mats.add(base(o.material.name)); });
      if (!Number.isFinite(b[0])) continue; for (const m of mats) (own.get(m) || own.set(m, []).get(m)).push({ b }); }
    for (const mesh of still) { const L = own.get(base(mesh.material.name)), g = mesh.geometry, I = g.index; if (!L || !I || !g.attributes.position) continue;
      const q = gameBox(g, mesh.matrix), near = L.filter(o => q[0] <= o.b[1] + pad && q[1] >= o.b[0] - pad && q[4] <= o.b[3] + pad && q[5] >= o.b[2] - pad && q[2] <= o.b[5] + pad && q[3] >= o.b[4] - pad); if (!near.length) continue;
      const ia = I.array, Il = islandsOf(gameOf(mesh), ia, 4 / tol), go = new Uint8Array(Il.n.length); let any = false;
      for (let j = 0; j < Il.n.length; j++) for (const o of near) { const b = o.b; if (Il.lo[j * 3] >= b[0] - pad && Il.hi[j * 3] <= b[1] + pad && Il.lo[j * 3 + 2] >= b[2] - pad && Il.hi[j * 3 + 2] <= b[3] + pad && Il.lo[j * 3 + 1] >= b[4] - pad && Il.hi[j * 3 + 1] <= b[5] + pad) { go[j] = 1; any = true; break; } }
      if (!any) continue; const keep = []; for (let t = 0; t < ia.length; t += 3) if (!go[Il.of[t / 3]]) keep.push(ia[t], ia[t + 1], ia[t + 2]);
      cut += (ia.length - keep.length) / 3; if (!keep.length) { gone.push(mesh); continue; }
      const ng = new THREE.BufferGeometry(); for (const a in g.attributes) ng.setAttribute(a, g.attributes[a]); ng.setIndex(new THREE.BufferAttribute(new ia.constructor(keep), 1)); ng.userData.shared = true; mesh.geometry = ng; }
    for (const mesh of gone) { mesh.removeFromParent(); still.splice(still.indexOf(mesh), 1); meshes.splice(meshes.indexOf(mesh), 1); mesh.material.dispose(); }
    root.userData.propCopies = cut; }   // (triangles cut: tests)
  // Another game mode's walls and props (bsp-map.js modeOffOf — Nuke's 2v2 silo doors on both sides of Ramp and its
  // roll-up door across Outside → Secret, Overpass's 2v2 walls, Inferno's barricades): CS2 never shows them in a match and
  // no collision stands there, but the export drew them — doors and walls you walked through. Out of the look by whole
  // islands (look-cuts.js modeCut: the export merges each material across the map): of a mesh of one of their materials,
  // an island all of whose triangles have their three corners (Hammer: 39.37 × the look's metres, glTF z x y) inside one
  // entity's own box (bsp-map.js modeOffHit). A frame reaching past the box, the door beside it, stay whole (cut by
  // triangle they left a 1-unit slit down Ramp's silo doorways). Once, at load.
  if (Hm && Mp.modeOff?.length && !globalThis.__noModeCut) {   /* (__noModeCut: pictures without it, to compare) */ const base = n => String(n || '').replace(/__nolm$/, '').replace(/\.\d+$/, ''), K = 39.3701, gone = []; let cut = 0;
    for (const mesh of still) { const n = base(mesh.material.name), L = Mp.modeOff.filter(o => o.mats.includes(n)), g = mesh.geometry, I = g.index, P = g.attributes.position; if (!L.length || !I || !P) continue;
      const E = mesh.matrix.elements, ia = I.array, h = new Float64Array(P.count * 3);
      for (let v = 0; v < P.count; v++) { const sx = P.getX(v), sy = P.getY(v), sz = P.getZ(v); h[v * 3] = K * (E[2] * sx + E[6] * sy + E[10] * sz + E[14]); h[v * 3 + 1] = K * (E[0] * sx + E[4] * sy + E[8] * sz + E[12]); h[v * 3 + 2] = K * (E[1] * sx + E[5] * sy + E[9] * sz + E[13]); }
      const go = modeCut(h, ia, L, modeOffHit); if (!go) continue; const keep = []; for (let t = 0; t < ia.length; t += 3) if (!go[t / 3]) keep.push(ia[t], ia[t + 1], ia[t + 2]);
      cut += (ia.length - keep.length) / 3; if (!keep.length) { gone.push(mesh); continue; }
      const ng = new THREE.BufferGeometry(); for (const a in g.attributes) ng.setAttribute(a, g.attributes[a]); ng.setIndex(new THREE.BufferAttribute(new ia.constructor(keep), 1)); ng.userData.shared = true; mesh.geometry = ng; }
    for (const mesh of gone) { mesh.removeFromParent(); still.splice(still.indexOf(mesh), 1); meshes.splice(meshes.indexOf(mesh), 1); mesh.material.dispose(); }
    root.userData.modeCut = cut; }
  // Windows (import-cs2-map.mjs: every glass pane a breakable): each pane's triangles in the look's glass meshes — the
  // export merges a material's glass across the map — found by their middles in the pane's box; broken, they fold to
  // nothing (their indices made one point: no new draws, shared corners untouched), whole again next round. Those meshes
  // stay out of the merge (they change).
  const panes = Hm ? (Mp.movers || []).filter(m => m.pane) : [];
  if (panes.length) { const k = 39.3701 * Hm.U, pad = 6 * Hm.U, grid = new Map(), cell = 6, own = new Map();
    panes.forEach((m, i) => { const b = m.box; for (let x = Math.floor((b[0] - pad) / cell); x <= Math.floor((b[1] + pad) / cell); x++) for (let z = Math.floor((b[2] - pad) / cell); z <= Math.floor((b[3] + pad) / cell); z++) { const key = x + ',' + z; (grid.get(key) || grid.set(key, []).get(key)).push(i); } });
    for (const mesh of meshes) { const mn = mesh.material.name || ''; if (!/glass|window/i.test(mn) || /frame|sill|shutter|curtain|blind|bars|grill|trim/i.test(mn)) continue;   /* (Dust II's are 'dust_windows_01') */ const g = mesh.geometry, I = g.index, P = g.attributes.position; if (!I || !P) continue; const E = mesh.matrix.elements, ia = I.array;
      for (let t = 0; t < ia.length; t += 3) { let sx = 0, sy = 0, sz = 0; for (let c = 0; c < 3; c++) { const v = ia[t + c]; sx += P.getX(v); sy += P.getY(v); sz += P.getZ(v); } sx /= 3; sy /= 3; sz /= 3;
        const wx = E[0] * sx + E[4] * sy + E[8] * sz + E[12], wy = E[1] * sx + E[5] * sy + E[9] * sz + E[13], wz = E[2] * sx + E[6] * sy + E[10] * sz + E[14], gx = k * wz - Hm.x0 * Hm.U - Hm.W / 2, gy = k * wy - Hm.zLow * Hm.U, gz = -k * wx + Hm.y1 * Hm.U - Hm.D / 2;
        for (const i of grid.get(Math.floor(gx / cell) + ',' + Math.floor(gz / cell)) || []) { const b = panes[i].box; if (gx >= b[0] - pad && gx <= b[1] + pad && gz >= b[2] - pad && gz <= b[3] + pad && gy >= b[4] - pad && gy <= b[5] + pad) {
          let o = own.get(i); if (!o) own.set(i, o = new Map()); let list = o.get(mesh); if (!list) o.set(mesh, list = []); list.push(t); mesh.userData.noMerge = true; break; } } } }
    // (a window a pane claims is glass whatever its name: see-through too — a textured one at half, its texture kept)
    for (const o of own.values()) for (const mesh of o.keys()) { const M = mesh.material; if (M.transparent) continue; M.transparent = true; M.depthWrite = false; M.opacity = M.map ? CLAIMED_OPACITY : GLASS_OPACITY; if (!M.map) M.color.multiply(GLASS_TINT); M.needsUpdate = true; mesh.renderOrder = 1; mesh.castShadow = false; mesh.userData.glass = true; }
    for (const [i, o] of own) { const m = panes[i], G = new THREE.Group(), parts = [...o].map(([mesh, tris]) => ({ I: mesh.geometry.index, tris, saved: Uint32Array.from(tris.flatMap(t => [mesh.geometry.index.array[t], mesh.geometry.index.array[t + 1], mesh.geometry.index.array[t + 2]])) }));
      G.name = 'mover_e' + m.e; G.userData.setBroken = br => { for (const q of parts) { const a = q.I.array; q.tris.forEach((t, j) => { if (br) a[t] = a[t + 1] = a[t + 2] = q.saved[j * 3]; else { a[t] = q.saved[j * 3]; a[t + 1] = q.saved[j * 3 + 1]; a[t + 2] = q.saved[j * 3 + 2]; } }); q.I.needsUpdate = true; } };
      G.userData.glassTris = () => { let n = 0; for (const q of parts) { const a = q.I.array; for (const t of q.tris) if (a[t] !== a[t + 1] || a[t + 1] !== a[t + 2]) n++; } return n; };   // (v53 DETAILS final, tests: the pane's glass triangles still drawn — 0 once broken)
      movers.set(m.e, G); root.add(G); }
    root.userData.panes = [panes.length, own.size]; }
  // Fewer draws (the main thread's cost a frame is mostly per draw: 950 meshes on Inferno and 450 props). The map's fixed,
  // opaque surfaces merged into one mesh per material over the whole map (a camera sees most of a map's meshes at once
  // anyway, and Apple's GPUs drop hidden pixels whatever the order), each one's tint kept per vertex. The physics props,
  // while they rest, merged per material in squares of PROP_CELL (they cast the live sun shadows: those near the camera
  // only); a prop knocked or broken is taken out (its vertices folded to a point) and drawn on its own until the next
  // round (propBatch.wake / rest: arena-scene.js, arena-physprops.js). Glass, decals and water stay apart (drawn in order).
  if (light) {
    const keyOf = m => { const M = m.material, G = m.geometry; return [M.customProgramCacheKey(), M.map?.uuid, nmKey(M), M.cs2L2 ? M.cs2L2.map.uuid + '/' + M.cs2L2.soft + (M.cs2L2.uv3 ? '/u' : '') : '', M.side, M.alphaTest, M.polygonOffset, Object.keys(G.attributes).sort().map(k => { const a = G.attributes[k]; return k + (k === 'position' || k === 'normal' ? '' : a.itemSize + a.array.constructor.name + a.normalized); }).join('|')].join(','); };
    const mergeable = m => !m.material.transparent && !m.userData.noMerge && (m.material.onBeforeCompile === bakedLM || m.material.onBeforeCompile === bakedVL) && !m.geometry.groups.length && m.geometry.drawRange.start === 0 && m.geometry.drawRange.count === Infinity && !!m.geometry.attributes.position && !!m.geometry.attributes.normal;
    const merged = new Set(), made = [], groups = new Map(); for (const m of still) if (mergeable(m)) { const k = keyOf(m); (groups.get(k) || groups.set(k, []).get(k)).push(m); }
    for (const list of groups.values()) { if (list.length < 2) continue; const { mesh } = mergedMesh(list); root.add(mesh); made.push(mesh); for (const m of list) merged.add(m); }
    // The physics props: each wholly mergeable one into its square's batch for each of its materials.
    const spans = new Map(), woke = new Set(), batches = new Map(), cellOf = m => Math.floor(m.matrix.elements[12] / PROP_CELL) + ',' + Math.floor(m.matrix.elements[14] / PROP_CELL);
    for (const [i, G] of props) { const ms = G.children.filter(o => o.isMesh); if (!ms.length || ms.length !== G.children.length || !ms.every(mergeable)) continue;
      for (const m of ms) { const k = keyOf(m) + '@' + cellOf(m); (batches.get(k) || batches.set(k, []).get(k)).push(m); m.userData.prop = i; } spans.set(i, []); }
    for (const list of batches.values()) { const mat = list[0].material.clone(); mat.onBeforeCompile = list[0].material.onBeforeCompile; mat.customProgramCacheKey = list[0].material.customProgramCacheKey; if (list[0].material.cs2Nm) mat.cs2Nm = list[0].material.cs2Nm; if (list[0].material.cs2L2) mat.cs2L2 = list[0].material.cs2L2;   /* (clone() copies no CS2_NM maps) */
      const own = list.map(m => Object.assign(Object.create(m), { material: m === list[0] ? mat : m.material }));   // (the batch's own material: each prop keeps its own for when it is drawn alone)
      const { mesh, spans: sp } = mergedMesh(own), pos = mesh.geometry.attributes.position, saved = pos.array.slice(); mesh.layers.enable(CASTER_LAYER); root.add(mesh); made.push(mesh);
      list.forEach((m, j) => spans.get(m.userData.prop).push({ pos, saved, first: sp[j][0], count: sp[j][1] })); }
    for (const i of spans.keys()) props.get(i).visible = false;   // (drawn in their batches until knocked)
    root.userData.propBatch = {
      wake(i) { const B = spans.get(i); if (!B || woke.has(i)) return; woke.add(i); props.get(i).visible = true;
        for (const s of B) { const a = s.pos.array, o = s.first * 3, x = a[o], y = a[o + 1], z = a[o + 2]; for (let j = o; j < o + s.count * 3; j += 3) { a[j] = x; a[j + 1] = y; a[j + 2] = z; } s.pos.addUpdateRange(o, s.count * 3); s.pos.needsUpdate = true; } },
      rest() { for (const i of woke) { props.get(i).visible = false; for (const s of spans.get(i)) { const o = s.first * 3, e = o + s.count * 3; s.pos.array.set(s.saved.subarray(o, e), o); s.pos.addUpdateRange(o, s.count * 3); s.pos.needsUpdate = true; } } woke.clear(); },
      batched: i => spans.has(i) && !woke.has(i),
    };
    if (merged.size) { const keepGeo = new Set(); for (const m of meshes) if (!merged.has(m)) keepGeo.add(m.geometry); const mats = new Set(made.map(m => m.material));
      for (const m of merged) { m.removeFromParent(); if (!keepGeo.has(m.geometry)) m.geometry.dispose(); if (!mats.has(m.material)) m.material.dispose(); } }
    root.userData.merged = { fixed: [still.length, still.length - merged.size + made.length - batches.size], props: [[...spans.values()].reduce((n, B) => n + B.length, 0), batches.size] };   // (meshes before → after: tests)
    const keepM = meshes.filter(m => !merged.has(m)), keepS = still.filter(m => !merged.has(m)); meshes.length = 0; meshes.push(...keepM, ...made); still.length = 0; still.push(...keepS, ...made.filter(m => !m.layers.isEnabled(CASTER_LAYER)));
    // (GD 1.1: the fixed opaque world — merged or single — in squares for the frustum: tileMesh; the casters take the tiles)
    const nT = gdPresetNow().tiles | 0; let tiled = 0, tileN = 0;
    if (nT >= 2) for (let i = 0; i < still.length; i++) { const m = still[i]; if (m.material.transparent || m.userData.noMerge || !(m.material.onBeforeCompile === bakedLM || m.material.onBeforeCompile === bakedVL) || m.parent !== root) continue; let T = tileMesh(m, nT); if (!T) continue; if (!globalThis.GD_PERF_AB?.noTileSpan) T = [tileSpan(T)];   /* (b15 ITEM 20: one draw a mesh — tileSpan; GD_PERF_AB.noTileSpan: the old tiles, for A/B runs) */
      m.removeFromParent(); for (const t of T) root.add(t); meshes.splice(meshes.indexOf(m), 1, ...T); still.splice(i, 1, ...T); i += T.length - 1; tiled++; tileN += T[0].userData.span || T.length; }   // (the source's index is left to the collector: its attributes are the tiles')
    root.userData.merged.tiles = [tiled, tileN];
  }
  root.userData.nm = { on: nmOn, maps: nmN, dir: !!BAKED.uLmDir.value && nmOn };   // (GD 1.1 Phase 2: tests, the F9 overlay)
  root.userData.keep = false; root.userData.cs2Render = id; root.userData.baked = !!light; root.userData.graded = !!light && BAKED.uGrade.value > 0;
  if (r) { for (const t of textures) r.initTexture(t); const sc = globalThis.__infra?.scene, cam = globalThis.__infra?.camera; const hid = []; for (const G of props.values()) if (!G.visible) { G.visible = true; hid.push(G); }   /* v53 PROPS: the batched props' own look (drawn alone once the host knocks one) warmed here too — compile() walks visible objects only */ if (sc && cam && r.compileAsync) { const all = cam.clone(); all.layers.enableAll(); r.compileAsync(root.userData.casters || root, all, sc).catch(() => {}); } if (sc && cam && r.compileAsync) r.compileAsync(root, cam, sc).catch(() => {}); for (const G of hid) G.visible = false; }   // textures uploaded and shaders built now, on the loading screen
  root.userData.worldCasters = () => { if (!root.userData.casters) { const cr = buildCasters(still); root.add(cr); root.userData.casters = cr; } return root.userData.casters; };   // (tests: the sun's fit)
  root.userData.movers = movers; root.userData.props = props; kept = { id, root, textures, meshes, key }; return root;
}
function dispose(k) { k.root.userData.casters?.traverse(o => { if (o.isMesh) o.geometry.dispose(); }); for (const m of k.meshes) { m.geometry.dispose(); m.material.dispose(); m.removeFromParent(); } for (const t of k.textures) t.dispose(); for (const G of k.root.userData.movers.values()) G.removeFromParent(); for (const G of k.root.userData.props?.values() || []) G.removeFromParent(); k.root.removeFromParent(); }   // (a door's group may hang from its hinge, outside the root)
