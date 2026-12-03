// GD 1.1 maps Phase 2 · CS2's normal maps, roughness and directional light map on the baked map look (dist/cs2-render.js
// CS2_NM; tools/maps/cs2-look lightmaps.sh, lm_pack.py, install_look.py, compress_installed.py):
//  · only on Medium and up (nmPreset: a preset without the light geometry) — Low and Very Low keep their programs byte
//    for byte, upload no normal map (each freed at load) and fetch no directional map; Medium caps the normal maps at
//    512 px, High / Ultra draw them as imported;
//  · one program per kind ('-n' keys: every baked material of a look with normal maps takes the pass, a flat 1 × 1 map
//    where it has none) — at most 6 program keys per preset, the uniforms per material, the merged and tinted meshes keep
//    their material's maps (and two materials with other normal maps are never merged into one);
//  · the program text: the derivative tangent frame (no tangent attribute), the roughness from the normal map's alpha
//    (CS2's g_tNormal; one texture read), the sun's highlight after the albedo, the directional light map in the light-
//    map program only, decoded in one function (dirDecode);
//  · the pipeline (made-up files in a temporary work folder — nothing of CS2's): lm_pack.py packs the directional map
//    (RGB, its own size), install_look.py lists it as light.dir and keeps knobs set by hand, compress_installed.py turns
//    it into lossless WebP — the Python steps that need Blender's OpenImageIO are skipped (and said so) without it.
//   node tests/gd-map-normals.mjs
import { readFileSync, mkdtempSync, mkdirSync, writeFileSync, existsSync, readdirSync, rmSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const THREE = await import('../dist/three.module.js'), P = await import('../dist/gd-preset.js'), C = await import('../dist/cs2-render.js');
let n = 0, bad = 0; const ok = (c, name, d = '') => { n++; if (!c) bad++; if (!c || process.argv.includes('-v')) console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + d : '')); };
const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

// ── 1. which presets ──
{ const R = P.GD_PRESETS; ok(C.nmPreset(R.Ultra) && C.nmPreset(R.High) && C.nmPreset(R.Medium) && !C.nmPreset(R.Low) && !C.nmPreset(R['Very Low']), 'the CS2_NM pass on Medium, High and Ultra; never on Low or Very Low');
  ok(C.nmCap(R.Medium) === 512 && C.nmCap(R.High) === 0 && C.nmCap(R.Ultra) === 0 && C.nmCap(R.Low) === 0 && C.nmCap(R['Very Low']) === 0, 'normal maps capped at 512 px on Medium; as imported on High / Ultra; none to cap on Low / Very Low');
  const cr = src('dist/cs2-render.js');
  ok(/const dl = v\.light\?\.dir && nmPreset\(\) && globalThis\.__gdLmDir !== false \? loadLightMap\(/.test(cr), 'the directional light map is fetched only on a CS2_NM preset (and not when switched off for a by-eye A/B)');
  ok(/const nc = nmCap\(\); if \(nc\)/.test(cr) && /srcs\.set\(s, \[\.\.\.ts, nc\]\)/.test(cr), 'capMapTextures resizes the normal maps to the preset\'s cap as they load'); }

// ── 2. the program text ──
const sh = () => ({ uniforms: {}, vertexShader: THREE.ShaderLib.basic.vertexShader, fragmentShader: '#define USE_MAP\n' + THREE.ShaderLib.basic.fragmentShader });
const nmA = { n: new THREE.Texture(), ns: new THREE.Vector2(1, -1), rough: 1 }, nmB = { n: null, ns: new THREE.Vector2(1, -1), rough: .5 };
{ const plain = sh(), plain0 = sh(); C.bakedShader(plain, false); C.bakedShader(plain0, false, null); const lm = sh(), vl = sh(), vl0 = sh(), lm2 = sh(); C.bakedShader(lm, false, nmA); C.bakedShader(vl, true, nmA); C.bakedShader(vl0, true); C.bakedShader(lm2, false, nmB);
  const noCut = t => t.replace(/#ifdef USE_ALPHATEST[\s\S]*?#endif\n#endif/, '');   // (1.9.5: the cut-outs' own UV step, only in programs with a cut — cs2-render.js CUT_K)
  const NMW = ['cs2MapN', 'cs2Perturb', 'cs2Spec', 'uNormalMap', 'dirDecode', 'uLmDir', 'dFdx'];
  ok(plain.fragmentShader === plain0.fragmentShader && NMW.every(w => !noCut(plain.fragmentShader).includes(w) && !noCut(vl0.fragmentShader).includes(w)), 'without CS2_NM (Low, Very Low, an import without normal maps): none of the pass in the program — as before');
  const f = lm.fragmentShader, g = vl.fragmentShader;
  ok(f.includes('vec3 cs2Perturb( vec3 N, vec3 t )') && /dFdx\( vBakedW \)/.test(f) && /dFdx\( vMapUv \)/.test(f) && !/attribute vec4 tangent/.test(lm.vertexShader), 'the tangent frame from screen derivatives of the world position and the albedo\'s UVs (no tangent attribute)');
  ok(/vec4 c = texture2D\( uNormalMap, vMapUv \); cs2R = c\.a;/.test(f) && !/uRoughMap|roughnessMap/.test(f) && f.split('texture2D( uNormalMap').length === 2, 'roughness from the normal map\'s alpha (CS2\'s g_tNormal), in its one texture read — glTF\'s metallicRoughness unused');
  ok(/t\.xy \*= uNmScale \* vec2\( 1\.0, uNmY \)/.test(f) && lm.uniforms.uNmScale.value === nmA.ns && lm.uniforms.uNmY === C.BAKED.uNmY, 'the green as GLTFLoader set it for a derivative frame, × the import\'s sign (manifest nmY)');
  ok(f.includes('vec3 outgoingLight = reflectedLight.indirectDiffuse + cs2Spec;') && /cs2Spec = bakedLight\( cs2SunSpec\( nB, nl, cs2Rough\(\) \) \* sR \)/.test(f), 'the sun\'s highlight added after the albedo (white), × the baked sun reach');
  ok(/sR \* nl \) \+ gdPoints\( nB \)/.test(f) && /sunReach\( \( uHasMask > 0\.5 \? texture2D\( uSunMask, vLightMapUv \)\.r : lightMapTexel\.a \), bakedN \)/.test(f) && /smoothstep\( - 0\.05, 0\.1, dot\( bakedN, uSunDir \) \)/.test(f), 'the sun and the fire / gun lights on the map\'s normal; the sun-shadow lookup still offset along the surface\'s own; no bump lit on a face turned from the sun');
  ok(f.includes('pow( lightMapTexel.rgb, vec3( 2.2 ) ) * uLScale * cs2Dir( tN )') && f.split('vec4 dirDecode(').length === 2 && /D\.w \)/.test(f), 'light map: the irradiance × the directional term, decoded in one function (dirDecode)');
  ok(!g.includes('dirDecode') && !g.includes('uLmDir') && g.includes('vColor.rgb * uLScale * 1.0') && g.includes('cs2Perturb( bakedN, tN )'), 'vertex light: normal map and highlight, no directional map (the props have no light-map UVs)');
  ok(lm.uniforms.uNormalMap.value === nmA.n && lm2.uniforms.uNormalMap.value === C.flatTex() && lm.uniforms.uNormalMap !== lm2.uniforms.uNormalMap && lm.uniforms.uRough.value === 1 && lm2.uniforms.uRough.value === .5 && lm.uniforms.uSunDir === lm2.uniforms.uSunDir, 'each material its own map / roughness uniforms (one program); a material without a map samples the shared flat one; the map\'s settings stay shared');
  const fl = C.flatTex(); ok(fl === C.flatTex() && Array.from(fl.image.data).join() === '128,128,255,255' && fl.colorSpace === THREE.NoColorSpace, 'the flat stand-in: a normal straight out, roughness 1, linear, made once');
  // the decode, as the shader does it (dirDecode / cs2Dir): a flat texel keeps its light exactly whatever the direction
  const dec = (r, g, b) => { let x = r * 2 - 1, y = g * 2 - 1, s = x * x + y * y; if (s > 1) { x /= Math.sqrt(s); y /= Math.sqrt(s); s = 1; } return [x, y, Math.sqrt(1 - s), Math.min(1, Math.max(0, b))]; };
  const term = (D, t) => 1 + (Math.min(Math.max(D[0] * t[0] + D[1] * t[1] + D[2] * t[2], 0) / Math.max(D[2], .05), 2) - 1) * D[3];
  ok([[.5, .5, 1], [.7, .4, .6], [.9, .5, .3], [.2, .8, 1]].every(c => Math.abs(term(dec(...c), [0, 0, 1]) - 1) < 1e-9) && term(dec(.8, .5, 1), [.6, 0, .8]) > 1.2 && term(dec(.8, .5, 1), [-.6, 0, .8]) < .8 && term(dec(.8, .5, 0), [-.6, 0, .8]) === 1, 'the directional term: 1 on a flat texel (no light added or lost), brighter where the bump faces the light, darker away, nothing at directionality 0'); }

// ── 3. a look prepared on each preset (a made-up scene, no renderer) ──
const quad = (x, uv1 = true, color = false) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([x, 0, 0, x + 1, 0, 0, x, 0, 1, x + 1, 0, 1]), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), 2)); if (uv1) g.setAttribute('uv1', new THREE.BufferAttribute(new Float32Array([0, 0, .1, 0, 0, .1, .1, .1]), 2));
  if (color) g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(16).fill(.5), 4)); g.setIndex([0, 2, 1, 1, 2, 3]); return g; };
const pic = (w, log) => ({ width: w, height: w, close() { log?.push(w); } });
function scene(log) {
  const T = w => { const t = new THREE.Texture(pic(w, log)); t.flipY = false; return t; }, albedo = T(1024), albedo2 = T(1024), nA = T(1024), nB = T(1024), nP = T(512), rough = T(1);
  const mat = (name, map, normalMap, color = 0xffffff) => { const m = new THREE.MeshStandardMaterial({ name, map, normalMap, roughnessMap: rough, metalnessMap: rough, color }); m.normalScale.set(1, -1); return m; };
  const G = new THREE.Group(), add = (g, m) => { const o = new THREE.Mesh(g, m); G.add(o); return o; };
  const wallM = mat('wall', albedo, nA), wallM2 = mat('wall', albedo, nA, 0xff8080);
  add(quad(0), wallM); add(quad(2), wallM2);   // (the same maps, another tint: merged, tinted)
  add(quad(4), mat('wall', albedo, nB)); add(quad(6), mat('wall', albedo, nB));   // (the same albedo, another normal map: their own merge)
  add(quad(8), mat('floor', albedo2, null)); add(quad(10), mat('floor', albedo2, null));   // (no normal map: the flat one)
  add(quad(12, false, true), mat('crate__nolm', albedo2, nP)); add(quad(14, false, true), mat('crate__nolm', albedo2, nP));   // (lit per vertex)
  return { gltf: { scene: G }, tex: { albedo, nA, nB, nP, rough } };
}
const lightOf = () => ({ tex: Object.assign(new THREE.Texture(pic(4096)), { channel: 1 }), mask: null, sun: [0, 1, 0], color: [1, 1, 1], brightness: 2.5, scale: 4, dirTex: Object.assign(new THREE.Texture(pic(4096)), { channel: 1 }) });
const keysOf = root => { const k = new Set(), mats = new Set(); root.traverse(o => { if (o.isMesh) { k.add(o.material.customProgramCacheKey()); mats.add(o.material); } }); return { k, mats: [...mats] }; };
const disposed = t => { let d = false; t.addEventListener('dispose', () => { d = true; }); return () => d; };
for (const name of ['Medium', 'High', 'Ultra']) {
  P.setGdPresetNow(name, false); const log = [], { gltf, tex } = scene(log), gone = Object.fromEntries(Object.entries(tex).map(([k, t]) => [k, disposed(t)])), L = lightOf();
  const root = C.__prepareLook('nm-test', gltf, L), { k, mats } = keysOf(root), baked = mats.filter(m => m.cs2Nm);
  ok(root.userData.nm.on && root.userData.nm.maps === 6 && root.userData.nm.dir, `${name}: the pass on (6 meshes with normal maps), the directional map in`, JSON.stringify(root.userData.nm));
  ok([...k].every(x => /^cs2-baked-(lm|vl)-n(-t)?$/.test(x)) && k.size <= 6 && k.has('cs2-baked-lm-n') && k.has('cs2-baked-lm-n-t') && k.has('cs2-baked-vl-n'), `${name}: one '-n' program per kind (light map, vertex light, tinted) — ${k.size} keys, at most 6`, [...k].join(' '));
  ok(baked.length === mats.length && root.userData.merged.fixed[1] === 4, `${name}: the 8 meshes merged into 4 draws, each merged material keeping its maps`, JSON.stringify(root.userData.merged.fixed));
  const byN = new Map(baked.map(m => [m.cs2Nm.n, m])); ok(byN.has(tex.nA) && byN.has(tex.nB) && byN.has(null) && byN.has(tex.nP) && byN.size === 4, `${name}: the two normal maps on one albedo never merged together; the floor on the flat map; the props their own`);
  const tinted = baked.find(m => m.customProgramCacheKey().endsWith('-t')); ok(tinted && tinted.cs2Nm.n === tex.nA && 'CS2_TINT' in tinted.defines, `${name}: the tinted merge keeps its normal map`);
  const s = { uniforms: {}, vertexShader: THREE.ShaderLib.basic.vertexShader, fragmentShader: THREE.ShaderLib.basic.fragmentShader }; tinted.onBeforeCompile(s); ok(s.uniforms.uNormalMap.value === tex.nA && s.fragmentShader.includes('cs2Dir( tN )'), `${name}: three.js's onBeforeCompile (this = the material) hands the program its own map`);
  ok(!gone.nA() && !gone.nB() && !gone.nP() && gone.rough() && log.includes(1) && !log.includes(1024) && !log.includes(512), `${name}: the normal maps kept for upload; glTF's roughness / metal maps (1 × 1, roughness 0 from the import) freed, never uploaded`);
  ok(C.BAKED.uDirOn.value === 1 && C.BAKED.uLmDir.value === L.dirTex && C.BAKED.uNmY.value === 1 && C.BAKED.uDirK.value === 1, `${name}: the directional map on, the decode's knobs at 1 with none in the manifest`); }
{ P.setGdPresetNow('Medium', false); const { gltf } = scene(), L = { ...lightOf(), nmY: -1, dirFlip: [1, -1], dirK: .5, specK: 3 }; C.__prepareLook('nm-test', gltf, L);
  ok(C.BAKED.uNmY.value === -1 && C.BAKED.uDirFlip.value.y === -1 && C.BAKED.uDirK.value === .5 && C.BAKED.uSpecK.value === 2, 'the manifest\'s knobs (nmY, dirFlip, dirK, specK — the last clamped to 2) set the decode');
  const t = C.lookTweak({ dir: 0, nmY: 1, specK: 0 }); ok(t.dir === 0 && C.BAKED.uDirOn.value === 0 && t.nmY === 1 && t.specK === 0 && globalThis.__cs2LookTweak === C.lookTweak, 'the console tweak (__cs2LookTweak) flips the knobs live, uniforms only'); C.lookTweak({ dir: 1 }); ok(C.BAKED.uDirOn.value === 1, 'and back'); }
{ const L = lightOf(); P.setGdPresetNow('Medium', false); const { gltf } = scene(); gltf.scene.traverse(o => { if (o.isMesh) o.material.normalMap = null; }); const root = C.__prepareLook('nm-test', gltf, L), { k } = keysOf(root);
  ok(!root.userData.nm.on && [...k].every(x => !x.includes('-n')) && C.BAKED.uDirOn.value === 0, 'Medium, an import without normal maps: the programs as before, no directional term'); }
for (const name of ['Low', 'Very Low']) {
  P.setGdPresetNow(name, false); const log = [], { gltf, tex } = scene(log), gone = Object.fromEntries(Object.entries(tex).map(([k, t]) => [k, disposed(t)])), L = lightOf(); L.dirTex = null;
  const root = C.__prepareLook('nm-test', gltf, L), { k, mats } = keysOf(root);
  ok(!root.userData.nm.on && [...k].every(x => /^cs2-baked-(lm|vl)(-t)?$/.test(x)) && k.size <= 6 && mats.every(m => !m.cs2Nm), `${name}: no '-n' program, no material with maps — the programs as before`, [...k].join(' '));
  ok(gone.nA() && gone.nB() && gone.nP() && log.filter(w => w === 1024).length === 2 && log.includes(512), `${name}: every normal map freed at load (its decoded picture closed: never sent to the GPU)`);
  ok(C.BAKED.uDirOn.value === 0 && C.BAKED.uLmDir.value === null, `${name}: no directional map`);
  const s = { uniforms: {}, vertexShader: THREE.ShaderLib.basic.vertexShader, fragmentShader: THREE.ShaderLib.basic.fragmentShader }, s0 = { ...s, uniforms: {} }; mats[0].onBeforeCompile(s); C.bakedShader(s0, mats[0].customProgramCacheKey().startsWith('cs2-baked-vl'));
  ok(s.fragmentShader === s0.fragmentShader, `${name}: its program text the plain baked one, byte for byte`); }
P.setGdPresetNow('Medium', false);

// ── 4. the pipeline (made-up files; tools/maps/cs2-look) ──
{ const H = mkdtempSync(join(tmpdir(), 'gd-nm-')), T = new URL('../tools/maps/cs2-look/', import.meta.url).pathname, py = process.env.BLENDER_PY || (() => { try { const b = '/Applications/Blender.app/Contents/Resources'; for (const v of readdirSync(b).sort().reverse()) { const d = join(b, v, 'python/bin'); if (!existsSync(d)) continue; const f = readdirSync(d).filter(x => /^python3\.\d+$/.test(x)).sort().pop(); if (f) return join(d, f); } } catch {} return null; })();
  const sh = readFileSync(T + 'lightmaps.sh', 'utf8'); ok(/for f in irradiance direct_light_shadows directional_irradiance; do/.test(sh) && /CUBEMAPS:-0/.test(sh) && /env_cubemap_array\.vtex_c/.test(sh), 'lightmaps.sh: dumps the directional light map with the others (the cube maps only with CUBEMAPS=1: nothing reads them yet)');
  ok(/zsh \$HERE\/lightmaps\.sh \$id/.test(readFileSync(T + 'rebuild_looks.sh', 'utf8')), 'rebuild_looks.sh: the light re-exported where a file is missing (the directional map on an older look), then packed');
  mkdirSync(join(H, 'render'), { recursive: true }); mkdirSync(join(H, 'export/t/light'), { recursive: true }); const ua = join(H, 'ua'); mkdirSync(ua);
  const jb = Buffer.from(JSON.stringify({ asset: { version: '2.0' }, meshes: [], nodes: [] }).padEnd(64, ' ')), glb = Buffer.alloc(20 + jb.length); glb.write('glTF', 0); glb.writeUInt32LE(2, 4); glb.writeUInt32LE(glb.length, 8); glb.writeUInt32LE(jb.length, 12); glb.write('JSON', 16); jb.copy(glb, 20); writeFileSync(join(H, 'render/t.glb'), glb);
  writeFileSync(join(H, 'render/t_sun.json'), JSON.stringify({ dir_hammer: [0, 0, 1], color: [1, 1, 1], brightness: 2 }));
  if (!py) console.log('SKIP lm_pack.py / compress_installed.py (no Blender Python with OpenImageIO here; BLENDER_PY to point at one)');
  else {
    const mk = `import OpenImageIO as oiio, numpy as np, sys
H = sys.argv[1]; L = H + '/export/t/light/'
irr = np.zeros((64, 64, 3), np.float32); irr[8:56, 8:56] = .5; b = oiio.ImageBuf(oiio.ImageSpec(64, 64, 3, oiio.FLOAT)); b.set_pixels(oiio.ROI(), irr); b.write(L + 'irradiance.exr')
sun = np.full((64, 64, 1), 255, np.uint8); b = oiio.ImageBuf(oiio.ImageSpec(64, 64, 1, oiio.UINT8)); b.set_pixels(oiio.ROI(), sun); b.write(L + 'direct_light_shadows.png')
d = np.zeros((32, 32, 4), np.uint8); d[..., 0] = 128; d[..., 1] = 128; d[..., 2] = np.arange(32, dtype=np.uint8)[None, :] * 8; d[..., 3] = 255; d[0, 0] = (200, 60, 77, 255)
s = oiio.ImageSpec(32, 32, 4, oiio.UINT8); s.attribute('oiio:UnassociatedAlpha', 1); b = oiio.ImageBuf(s); b.set_pixels(oiio.ROI(), d); b.write(L + 'directional_irradiance.png')`;
    writeFileSync(join(H, 'mk.py'), mk); execFileSync(py, ['-I', join(H, 'mk.py'), H]);
    const env = { ...process.env, CS2_EXTRACT: H, GLTFPACK: '/usr/bin/false' }, out = execFileSync(py, ['-I', T + 'lm_pack.py', 't', '64'], { env, encoding: 'utf8' });
    const rd = f => JSON.parse(execFileSync(py, ['-I', '-c', `import OpenImageIO as oiio, json, sys; b = oiio.ImageBuf(sys.argv[1]); a = b.get_pixels(oiio.UINT8); print(json.dumps({ 'w': b.spec().width, 'ch': b.spec().nchannels, 'px': a[0, 0].tolist(), 'b31': int(a[5, 31, 2]) }))`, f], { encoding: 'utf8' }));
    const D = existsSync(join(H, 'render/t_lmdir.png')) ? rd(join(H, 'render/t_lmdir.png')) : null, meta = JSON.parse(readFileSync(join(H, 'render/t_lm.json'), 'utf8'));
    ok(D && D.w === 32 && D.ch === 3 && D.px.join() === '200,60,77' && D.b31 === 248 && meta.dir?.size === 32 && /directional light map/.test(out), 'lm_pack.py: the directional map packed as stored — RGB (direction, directionality), its own 32 px under the light map\'s 64, never scaled up', JSON.stringify(D));
    execFileSync('python3', ['-I', T + 'install_look.py', join(H, 'render/t.glb'), 't', ua], { env, encoding: 'utf8' }); let M = JSON.parse(readFileSync(join(ua, 'manifest.json'), 'utf8')).models.maps.t;
    ok(M.light?.dir === 'maps/t_lmdir.png' && existsSync(join(ua, 'maps/t_lmdir.png')), 'install_look.py: light.dir in the manifest, the file beside the light map');
    const man = JSON.parse(readFileSync(join(ua, 'manifest.json'), 'utf8')); man.models.maps.t.light.nmY = -1; man.models.maps.t.light.dirK = .7; writeFileSync(join(ua, 'manifest.json'), JSON.stringify(man));
    execFileSync('python3', ['-I', T + 'install_look.py', join(H, 'render/t.glb'), 't', ua], { env, encoding: 'utf8' }); M = JSON.parse(readFileSync(join(ua, 'manifest.json'), 'utf8')).models.maps.t;
    ok(M.light.nmY === -1 && M.light.dirK === .7, 'install_look.py: a re-install keeps the decode\'s knobs set by hand');
    const c = spawnSync(py, ['-I', T + 'compress_installed.py', ua, 't'], { env, encoding: 'utf8' }); M = JSON.parse(readFileSync(join(ua, 'manifest.json'), 'utf8')).models.maps.t;
    const W = M.light.dir?.endsWith('.webp') && existsSync(join(ua, M.light.dir)) ? rd(join(ua, M.light.dir)) : null;
    ok(c.status === 0 && W && W.px.join() === '200,60,77' && W.b31 === 248 && !existsSync(join(ua, 'maps/t_lmdir.png')), 'compress_installed.py: the directional map as lossless WebP, read back exactly, the PNG gone', (c.stdout + c.stderr).trim().split('\n').pop());
    rmSync(join(H, 'export/t/light/directional_irradiance.png')); execFileSync(py, ['-I', T + 'lm_pack.py', 't', '64'], { env }); execFileSync('python3', ['-I', T + 'install_look.py', join(H, 'render/t.glb'), 't', ua], { env }); M = JSON.parse(readFileSync(join(ua, 'manifest.json'), 'utf8')).models.maps.t;
    ok(!existsSync(join(H, 'render/t_lmdir.png')) && !M.light.dir && !existsSync(join(ua, 'maps/t_lmdir.webp')), 'no directional map exported: none packed, none listed, the old one removed');
  }
  rmSync(H, { recursive: true, force: true }); }

console.log(bad ? `FAIL: gd-map-normals · ${bad} of ${n}` : `PASS: gd-map-normals · ${n} checks (CS2_NM on Medium+ only, ≤ 6 program keys, maps kept through merges, roughness from the normal's alpha, the directional light map packed / installed / compressed)`);
if (bad) process.exit(1);
