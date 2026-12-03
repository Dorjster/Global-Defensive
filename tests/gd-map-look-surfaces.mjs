// GD 1.1 b5 maps · the CS2 look's surfaces (dist/cs2-render.js, tools/maps/cs2-look convert_world.py, collect_overlays.py,
// look_all.sh) — what the user saw: "the map needs textures", "paints, the A / B site paint, carpets … look like they
// float in mid-air", "floors, some walls and some doors have gaps you can see through":
//  · CS2's second texture layer (CS2_L2): a material given layer 2 (the import's emissive slot, extras gdL2, the vertex
//    weight TEXCOORD_2.x) mixes it over its albedo by the weight against layer 2's alpha (its height / blend modulation), on
//    every preset; nothing changes for a material without it — the program text byte for byte, its key unchanged; the
//    layer survives merges and prop batches, two layers never merge, and the texture cap covers it;
//  · decals: CS2's overlay meshes (F_OVERLAY, static overlays, translucent decals by name) listed by collect_overlays.py,
//    drawn over their surface (blended, polygon offset, after the walls); convert_world.py keeps them out of the
//    simplifying and sets their corners flush on the surface under them;
//  · no cracks: GD 1.5 mapfix3 — every light look and the full looks but Dust II's are cut by the seam simplifier
//    (meshoptimizer: nothing moved or welded, every seam kept — tests/gd-maplook-tools.mjs runs it); the older collapse
//    / held / plain passes stay for SIMP=… — the see-through probe (tests/browser/gd-map-surfaces-shots.mjs) measured them;
//  · CS2's layer coordinates (UV set, scale, rotation) and environment_blend's weighing (GD 1.5 mapfix3);
//  · quality: the full look's largest surfaces at twice TEX over 75% of the map (128 materials), the light look's as before.
//   node tests/gd-map-look-surfaces.mjs
import { readFileSync, mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'; import { spawnSync } from 'node:child_process'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
const THREE = await import('../dist/three.module.js'), P = await import('../dist/gd-preset.js'), C = await import('../dist/cs2-render.js');
let n = 0, bad = 0; const ok = (c, name, d = '') => { n++; if (!c) bad++; if (!c || process.argv.includes('-v')) console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + d : '')); };
const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

// ── 1. CS2_L2 in the program text ──
const sh = () => ({ uniforms: {}, vertexShader: THREE.ShaderLib.basic.vertexShader, fragmentShader: '#define USE_MAP\n' + THREE.ShaderLib.basic.fragmentShader });
// 1.9.5 cut-outs far away: the cut reads the texture copy sampled (CUT_K per mip level) — in every baked program, lit by light map or by corner
{ for (const vl of [false, true]) { const a = sh(); C.bakedShader(a, vl); const t = a.fragmentShader; ok(!t.includes('#include <alphatest_fragment>') && /cutLod = 0\.5 \* log2/.test(t) && t.includes('diffuseColor.a * ( 1.0 + max( 0.0, cutLod ) * ' + C.CUT_K.toFixed(3) + ' ) < alphaTest') && /#else\s+if \( diffuseColor\.a < alphaTest \) discard;/.test(t), 'a cut-out keeps its wires far away: alpha raised by the mip level before the cut (' + (vl ? 'corner-lit' : 'light-mapped') + ')'); }
  ok(C.CUT_K > 0 && C.CUT_K <= .5, 'CUT_K in the measured range (0.25: Nuke\'s chain link keeps 0.19 → 0.23–0.31 of its area at mips 4–5)'); }
{ const a = sh(), b = sh(), l2 = { map: new THREE.Texture(), soft: .1 }, c = sh(), d = sh(); C.bakedShader(a, false); C.bakedShader(b, false, null, null); C.bakedShader(c, false, null, l2); C.bakedShader(d, true, { n: null, ns: new THREE.Vector2(1, -1), rough: 1 }, l2);
  ok(a.fragmentShader === b.fragmentShader && a.vertexShader === b.vertexShader && !/uMap2|vL2/.test(a.fragmentShader + a.vertexShader), 'without a second layer the program is as before, byte for byte');
  ok(/#ifndef USE_UV2\nattribute vec2 uv2;\n#endif\nvarying float vL2;/.test(c.vertexShader) && /vL2 = uv2\.x;/.test(c.vertexShader), 'the vertex\'s blend weight (the third UV set\'s x, TEXCOORD_2) handed to the fragment');
  const f = c.fragmentShader; ok(/vec3 cs2Base = diffuseColor\.rgb;\n#include <map_fragment>/.test(f) && /texture2D\( uMap2, vMapUv \)/.test(f) && /smoothstep\( l2\.a - uL2Soft, l2\.a \+ uL2Soft, vL2 \)/.test(f) && /mix\( diffuseColor\.rgb, cs2Base \* l2\.rgb/.test(f), 'layer 2 mixed over the albedo on its UVs where the weight passes its alpha (height / modulation), softened by the material\'s softness, with the same tint');
  ok(c.uniforms.uMap2.value === l2.map && c.uniforms.uL2Soft.value === .1 && c.uniforms.uSunDir === C.BAKED.uSunDir, 'its own layer-2 uniforms per material, the light uniforms still shared');
  ok(/texture2D\( uMap2, vMapUv \)/.test(d.fragmentShader) && /cs2Perturb/.test(d.fragmentShader) && /vColor\.rgb \* uLScale/.test(d.fragmentShader), 'a vertex-lit material with normal maps takes the layer too (one program per kind: -vl-n-l2)'); }

// ── 2. cs2L2Of: only with the layer, its softness and the weight ──
{ const map = new THREE.Texture(), t2 = new THREE.Texture(), g = new THREE.BufferGeometry(); g.setAttribute('uv2', new THREE.BufferAttribute(new Float32Array(8), 2));
  const s = { emissiveMap: t2, userData: { gdL2: .1 } }; ok(C.cs2L2Of(s, map, g)?.map === t2 && C.cs2L2Of(s, map, g).soft === .1, 'a material with layer 2, its softness and a geometry with the weight: the layer');
  ok(!C.cs2L2Of({ emissiveMap: t2, userData: {} }, map, g) && !C.cs2L2Of({ emissiveMap: null, userData: { gdL2: .1 } }, map, g) && !C.cs2L2Of(s, map, new THREE.BufferGeometry()) && !C.cs2L2Of(s, null, g), 'none without the import\'s mark (a real emissive map), the picture, the weight or an albedo');
  const t3 = new THREE.Texture(); t3.channel = 1; ok(!C.cs2L2Of({ emissiveMap: t3, userData: { gdL2: .1 } }, map, g), 'none when layer 2 reads other UVs than the albedo (the shader samples it at vMapUv)');
  ok(C.cs2L2Of({ emissiveMap: t2, userData: { gdL2: 9 } }, map, g).soft === .5 && C.cs2L2Of({ emissiveMap: t2, userData: { gdL2: .001 } }, map, g).soft === .02, 'the softness clamped to 0.02 … 0.5'); }

// GD 1.5 mapfix3: a layer 2 on its own UV set / scale / rotation reads TEXCOORD_3 (geometry 'uv3', extras gdL2u)
{ const map = new THREE.Texture(), t2 = new THREE.Texture(), g = new THREE.BufferGeometry(); g.setAttribute('uv2', new THREE.BufferAttribute(new Float32Array(8), 2));
  const s = { emissiveMap: t2, userData: { gdL2: .1, gdL2u: 1 } }; ok(C.cs2L2Of(s, map, g)?.uv3 === false, 'gdL2u without a fourth UV set on the geometry: layer 2 on the albedo\'s UVs, as before');
  g.setAttribute('uv3', new THREE.BufferAttribute(new Float32Array(8), 2)); const l2 = C.cs2L2Of(s, map, g); ok(l2?.uv3 === true && C.cs2L2Of({ emissiveMap: t2, userData: { gdL2: .1 } }, map, g).uv3 === false, 'gdL2u with TEXCOORD_3: layer 2 reads its own UVs; without the mark it does not');
  const a = sh(), b = sh(); C.bakedShader(a, false, null, l2); C.bakedShader(b, false, null, { map: t2, soft: .1 });
  ok(/#ifndef USE_UV3\nattribute vec2 uv3;\n#endif\nvarying vec2 vL2Uv;/.test(a.vertexShader) && /vL2Uv = uv3;/.test(a.vertexShader) && /texture2D\( uMap2, vL2Uv \)/.test(a.fragmentShader) && !/vL2Uv/.test(b.vertexShader + b.fragmentShader) && /texture2D\( uMap2, vMapUv \)/.test(b.fragmentShader), 'the program samples layer 2 at uv3 only for such a material; every other layer-2 program is as before');
  const cr = src('dist/cs2-render.js'); ok(/l2\.uv3 \? \(\) => 'cs2-baked-lm-l2u'/.test(cr) && /l2\.uv3 \? \(\) => 'cs2-baked-vl-n-l2u'/.test(cr) && /M\.cs2L2\.uv3 \? '\/u' : ''/.test(cr), 'its own program key (-l2u), and merges never mix the two'); }
// ── 3. a look prepared with layer-2 materials, on Low and High ──
const quad = (x, blend = true, uv1 = true) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([x, 0, 0, x + 1, 0, 0, x, 0, 1, x + 1, 0, 1]), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), 2)); if (uv1) g.setAttribute('uv1', new THREE.BufferAttribute(new Float32Array([0, 0, .1, 0, 0, .1, .1, .1]), 2));
  if (blend) g.setAttribute('uv2', new THREE.BufferAttribute(new Float32Array([0, 0, .3, 0, .6, 0, 1, 0]), 2)); g.setIndex([0, 2, 1, 1, 2, 3]); return g; };
const pic = (w, log) => ({ width: w, height: w, close() { log?.push(w); } });
function scene(log) {
  const T = w => { const t = new THREE.Texture(pic(w, log)); t.flipY = false; return t; }, albedo = T(1024), stone = T(1024), dirt = T(1024), other = T(1024);
  const mat = (name, map, l2, soft = .1, extra = {}) => { const m = new THREE.MeshStandardMaterial({ name, map, emissiveMap: l2, ...extra }); if (l2) m.userData.gdL2 = soft; return m; };
  const G = new THREE.Group(), add = (g, m) => { const o = new THREE.Mesh(g, m); G.add(o); return o; };
  add(quad(0), mat('wall_blend', albedo, stone)); add(quad(2), mat('wall_blend', albedo, stone));   // (the same layers: one merge)
  add(quad(4), mat('wall_blend', albedo, dirt)); add(quad(6), mat('wall_blend', albedo, dirt));   // (the same albedo, another layer 2: its own merge)
  add(quad(8, false), mat('plain', other, null)); add(quad(10, false), mat('plain', other, null));
  add(quad(12), mat('bombsite_x_spray', other, null, .1, { transparent: true, opacity: 1 }));   // (a decal: an overlay by name)
  return { gltf: { scene: G }, tex: { albedo, stone, dirt, other } };
}
const lightOf = () => ({ tex: Object.assign(new THREE.Texture(pic(4096)), { channel: 1 }), mask: null, sun: [0, 1, 0], color: [1, 1, 1], brightness: 2.5, scale: 4, overlays: { bombsite_x_spray: [1, 1] } });
const disposed = t => { let d = false; t.addEventListener('dispose', () => { d = true; }); return () => d; };
for (const name of ['Low', 'High']) {
  P.setGdPresetNow(name, false); const { gltf, tex } = scene(), gone = Object.fromEntries(Object.entries(tex).map(([k, t]) => [k, disposed(t)]));
  const root = C.__prepareLook('l2-test', gltf, lightOf()), mats = new Set(), keys = new Set(); let decal = null; root.traverse(o => { if (o.isMesh) { mats.add(o.material); keys.add(o.material.customProgramCacheKey()); if (o.material.name === 'bombsite_x_spray') decal = o; } });
  const L = [...mats].filter(m => m.cs2L2), byMap = new Map(L.map(m => [m.cs2L2.map, m]));
  ok(L.length === 2 && byMap.has(tex.stone) && byMap.has(tex.dirt) && root.userData.merged.fixed[1] >= 3, `${name}: the two layer-2 pairs merged apart (one albedo, two second layers), each keeping its layer`, JSON.stringify(root.userData.merged.fixed));
  ok([...keys].filter(k => /-l2$/.test(k)).length === 1 && keys.has('cs2-baked-lm-l2') && keys.has('cs2-baked-lm'), `${name}: one '-l2' program key beside the plain one (a look without normal maps: no '-n')`, [...keys].join(' '));
  ok(!gone.stone() && !gone.dirt(), `${name}: the second layers kept for upload (not freed with the spare maps)`);
  const s0 = { uniforms: {}, vertexShader: THREE.ShaderLib.basic.vertexShader, fragmentShader: '#define USE_MAP\n' + THREE.ShaderLib.basic.fragmentShader }; L[0].onBeforeCompile(s0);
  ok(s0.uniforms.uMap2?.value === L[0].cs2L2.map && /vL2 = uv2\.x/.test(s0.vertexShader), `${name}: three.js's onBeforeCompile (this = the material) hands the program its own layer`);
  ok(decal && decal.material.transparent && !decal.material.depthWrite && decal.material.polygonOffset && decal.material.polygonOffsetFactor < 0 && decal.renderOrder === 1 && !decal.material.cs2L2, `${name}: a decal (an overlay by name) blended over its surface with a polygon offset, drawn after the walls`);
}
P.setGdPresetNow('High', false);
{ const cr = src('dist/cs2-render.js'); ok(/for \(const t of \[m\?\.map, m\?\.emissiveMap\]\)/.test(cr), 'the preset\'s texture cap covers layer 2 as it does the albedo (Low 1024, Very Low 512)');
  ok(/if \(list\[0\]\.material\.cs2L2\) mat\.cs2L2 = list\[0\]\.material\.cs2L2;/.test(cr), 'prop batches keep the layer (clone() copies none)'); }

// ── 4. the import ──
const cw = src('tools/maps/cs2-look/convert_world.py'), la = src('tools/maps/cs2-look/look_all.sh');
ok(/def is_decal\(m\):/.test(cw) && /'static_overlay' in sh or ip\.get\('F_OVERLAY'\)/.test(cw) && /DECALS = \[o for o in meshes if/.test(cw) && /meshes = \[o for o in meshes if o\.name not in DSET\]/.test(cw), 'convert_world.py: CS2\'s overlays and decals found by their vmat (F_OVERLAY, static overlays, translucent decals by name) and kept out of the simplifying');
ok(/bmesh\.ops\.remove_doubles\(bm, verts=bm\.verts/.test(cw) && /if e\.is_boundary: e\.smooth = False/.test(cw) && /for d, t, o in sorted\(rows, key=lambda r: -r\[0\]\):/.test(cw) && /held1 = ring\(~loose \| border\); held2 = ring\(~loose\)/.test(cw) && /vg\.add\(np\.nonzero\(~held1\)\[0\]\.tolist\(\), 1\.0, 'REPLACE'\)/.test(cw) && /vg\.add\(np\.nonzero\(~held2 & border\)\[0\]\.tolist\(\), 0\.5, 'REPLACE'\)/.test(cw) && /attributes\.new\('gd_loose', 'FLOAT', 'FACE'\)/.test(cw) && /min\(\.6, max\(\.15, 1 - 1\.5 \* need \/ total\)\)/.test(cw) && /md\.vertex_group = 'gd_free'; md\.vertex_group_factor = /.test(cw), 'convert_world.py: seams welded (sharp first); the plain pieces\' faces never change (their corners and the ring round them held), only the densest pieces released (densest first, as far as the target needs), their interiors first and their borders only in a second pass — no emptied slabs, curbs or risers');
// GD 1.5 mapfix-boxes: 'plain' — a deep cut on a held map (Dust II's light look): held's plain pieces kept whole (out of
// the decimate's vertex group), the rest one collapse of the UNWELDED map: no weld, no second pass (held's weld + pass 2
// tore the crate tarps and emptied pots, barrels and shell racks).
{ const pl = cw.slice(cw.indexOf("elif SIMP == 'plain':"), cw.indexOf("for o in meshes:\n    if 'gd_loose' in o.data.attributes"));
  ok(pl.length > 0 && !/remove_doubles|for step in/.test(pl) && (pl.match(/modifiers\.new\('dec', 'DECIMATE'\)/g) || []).length === 1 && /md\.vertex_group = 'gd_free'/.test(pl) && /vg\.add\(np\.nonzero\(lv > \.5\)\[0\]\.tolist\(\), 1\.0, 'REPLACE'\)/.test(pl) && /md\.ratio = min\(1, goal \/ total\)/.test(pl) && /goal = max\(1, TARGET - sum\(len\(o\.data\.polygons\) for o in DECALS\)\)/.test(pl) && /return 'held' if need \/ total <= float\(env\.get\('HELD_MAX'\) or \.4\) else 'plain'/.test(cw), 'convert_world.py (GD 1.5 mapfix-boxes): a deep cut on a held map is plain — the plain pieces held, the rest collapsed once, unwelded (no weld, no second pass), the decals counted against the target'); }
{ const col = cw.slice(cw.indexOf("if SIMP == 'collapse':"), cw.indexOf("elif SIMP == 'held':"));
  ok(col.length > 0 && /md\.decimate_type = 'COLLAPSE'; md\.ratio = min\(1, goal \/ total\)/.test(col) && /goal = max\(1, TARGET - sum\(len\(o\.data\.polygons\) for o in DECALS\)\)/.test(col) && !/remove_doubles|vertex_group/.test(col) && /SIMP = simp_mode\(os\.environ, TARGET, total,/.test(cw) && /return 'held' if need \/ total <= float\(env\.get\('HELD_MAX'\) or \.4\) else 'plain'/.test(cw), 'convert_world.py (GD 1.5 mapfix): the default simplifier is one collapse of the unwelded map (its UV seams and piece borders stay open borders the collapse keeps: no smear, no emptied curbs), the decals counted against the target; b5\'s held pass only when asked and only for a light cut (HELD_MAX .4: never the light looks, never past the release cliff)'); }
ok(/def snap_decals\(\):/.test(cw) && /bvh\.ray_cast\(p, d, r\)/.test(cw) && /hit\[1\]\.dot\(n\) > 0\.5/.test(cw) && /med = float\(np\.median\(got\)\)/.test(cw) && /q = b\[0\] \+ n \* EPS if b and abs\(b\[1\] - med\) < TOL else p - n \* \(med - EPS\)/.test(cw) && /DECAL_REACH', '0\.6'/.test(cw) && /^snap_decals\(\)$/m.test(cw), 'convert_world.py: each decal set on the surface behind it (the export\'s 15.5 Hammer-unit offset found per decal, 0.6 m reach), 1.5 mm out');
ok(/def layer2_of\(m\):/.test(cw) && /g_tColor2'\) or tp\.get\('g_tLayer2Color'\) or tp\.get\('g_tColorB'\)/.test(cw) && /nt\.links\.new\(node\.outputs\['Color'\], bsdf\.inputs\['Emission Color'\]\)/.test(cw) && /mat\['gdL2'\]/.test(cw) && /me\.uv_layers\.new\(name='Blend'/.test(cw) && /export_extras=True/.test(cw), 'convert_world.py: CS2\'s second layer exported as the emissive texture, its softness as extras gdL2, its weight as the third UV set (TEXCOORD_2)');
ok(/'default_ao' not in ao/.test(cw) && /max\(cn\.image\.size\) <= 4/.test(cw) && /srgb\(lin\(c\[ch\]\) \* A\)/.test(cw), 'convert_world.py: a flat one-colour material with a real AO map takes the colour × its AO (linear), as its texture');
ok(/BIG = int\(os\.environ\.get\('BIG_N', '64'\)\)/.test(cw) && /BIG_N=\$\{BIG_N:-128\} BIG_SHARE=\$\{BIG_SHARE:-\.75\} IMG_Q=\$\{IMG_Q:-88\}/.test(la) && /BIG_N=64 BIG_SHARE=\.5 IMG_Q=80 \$B/.test(la), 'look_all.sh: the full look\'s largest surfaces (75%, 128 materials) at twice TEX, WebP quality 88; the light look for Low as before (50%, 64, 80)');
// GD 1.5 mapfix3: CS2's layer coordinates and environment_blend's own weighing, in the import (convert_world.py)
ok(/def layer_xf\(m, k\):/.test(cw) && /g_nUVSet\{k\}', 2 if k == 2 and ip\.get\('F_SECONDARY_UV'\) else 1/.test(cw) && /g_vTexCoordScale\{k\}/.test(cw) && /g_flTexCoordRotation\{k\}/.test(cw) && /if not env_blend\(m\): return None/.test(cw) && /me\.uv_layers\.new\(name='Layer2'/.test(cw) && /m\['gdL2u'\] = 1/.test(cw) && /k not in \('gdL2', 'gdL2u'\)/.test(cw), 'convert_world.py: layer 1\'s UVs written as CS2 computes them (UV set 2 = the secondary UVs, scale, rotation, offset), layer 2\'s in their own set (TEXCOORD_3, gdL2u) — csgo_environment_blend only (Dust II and Mirage untouched)');
ok(/def eb_model\(m\):/.test(cw) && /F_USE_NEW_BLENDING/.test(cw) && /\(1 - \(h2 - z2\) \* s2\) \/ 2/.test(cw) && /w\[sel\] = np\.clip\(w\[sel\] \* 1\.1 - \.05, 0, 1\)/.test(cw), 'convert_world.py: environment_blend\'s paint read as saturate(1.1 x − 0.05) and layer 2\'s threshold from its height as GetOldBlend / BlendLayer weigh it (no layer 2 where unpainted)');
// collect_overlays.py on a made-up export: the F_OVERLAY and translucent decal materials listed, not the rest
{ const H = mkdtempSync(join(tmpdir(), 'gd-ov-')), d = join(H, 'export', 'xx', 'world2'); mkdirSync(d, { recursive: true });
  const mats = [{ name: 'site_paint', extras: { vmat: { ShaderName: 'csgo_lightmappedgeneric.vfx', IntParams: { F_OVERLAY: 1, F_TRANSLUCENT: 1 }, FloatParams: { g_flOpacityScale: .8 } } } },
    { name: 'grime_static', extras: { vmat: { ShaderName: 'csgo_static_overlay.vfx', IntParams: { F_BLEND_MODE: 3 } } } },
    { name: 'wall_stain002', extras: { vmat: { ShaderName: 'csgo_complex.vfx', IntParams: { F_ALPHA_TEST: 1 } } } },
    { name: 'crate_painted_decals', extras: { vmat: { ShaderName: 'csgo_vertexlitgeneric.vfx', IntParams: { F_DECAL_TEXTURE: 1 } } } },
    { name: 'brick', extras: { vmat: { ShaderName: 'csgo_complex.vfx', IntParams: {} } } }];
  const j = Buffer.from(JSON.stringify({ asset: { version: '2.0' }, materials: mats })), pad = Buffer.alloc((4 - j.length % 4) % 4, 32), J = Buffer.concat([j, pad]), hd = Buffer.alloc(20);
  hd.write('glTF', 0); hd.writeUInt32LE(2, 4); hd.writeUInt32LE(20 + J.length, 8); hd.writeUInt32LE(J.length, 12); hd.write('JSON', 16); writeFileSync(join(d, 'world.glb'), Buffer.concat([hd, J]));
  const r = spawnSync('python3', ['-I', new URL('../tools/maps/cs2-look/collect_overlays.py', import.meta.url).pathname, 'xx'], { env: { ...process.env, CS2_EXTRACT: H }, encoding: 'utf8' });
  let o = null; try { o = JSON.parse(r.stdout); } catch {}
  ok(o && JSON.stringify(o.site_paint) === '[1,0.8]' && JSON.stringify(o.grime_static) === '[3,1]' && JSON.stringify(o.wall_stain002) === '[2,1]' && !('crate_painted_decals' in o) && !('brick' in o), 'collect_overlays.py: overlay meshes (blended, their opacity), static overlays (their mode) and alpha-tested decals (cut out) listed; a decal texture layer on a prop and a plain wall not', r.stdout + r.stderr); }
console.log(bad ? `FAIL: gd-map-look-surfaces · ${bad} of ${n}` : `PASS: gd-map-look-surfaces · ${n} checks (CS2's second texture layer on every preset, decals drawn over and set flush, borders held while simplifying, overlays listed)`); process.exit(bad ? 1 : 0);
