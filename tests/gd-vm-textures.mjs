// 3b: first-person texture quality and VRAM (fp-view.js residency + gunOrm, gd-preset.js fpCap / fpStandby / armsCap,
// texture-quality.js fpAnisotropy, glove-assets.js 'fp' tier) and the importer side (tools/cs2-fp textures.py PNG,
// build_set.py ORM, export_missing.py, retexture_sets.py; tools/cs2-skins/bake.py's equal-channel ORM guard;
// tools/cs2-gloves/bake_v2.py's unbiased textile normals — with Blender's Python when this computer has it).
//   node tests/gd-vm-textures.mjs
import { readFileSync, writeFileSync, existsSync, mkdtempSync, mkdirSync, rmSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process'; import os from 'node:os'; import path from 'node:path';
globalThis.self ??= globalThis; globalThis.document ??= { createElementNS: () => ({ addEventListener() {}, removeEventListener() {}, style: {} }), createElement: () => ({ getContext: () => new Proxy({}, { get: () => () => {} }) }), getElementById: () => null };
// Pictures without a browser: an image-like { width, height, close } — createImageBitmap(src, { resizeWidth }) at that size.
let decodes = 0; globalThis.createImageBitmap = async (src, o = {}) => { decodes++; const w = o.resizeWidth || src?.width || src?.w || 2048, h = o.resizeHeight || src?.height || src?.h || 2048; return { width: w, height: h, closed: false, close() { this.closed = true; } }; };
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..'), src = f => readFileSync(path.join(root, 'dist', f), 'utf8');
const THREE = await import('../dist/three.module.js'), P = await import('../dist/gd-preset.js'), TQ = await import('../dist/texture-quality.js'), F = await import('../dist/fp-view.js'), ST = await import('../dist/skin-textures.js'), GA = await import('../dist/glove-assets.js');
let n = 0, bad = 0; const ok = (c, m, info = '') => { n++; if (!c) bad++; console.log((c ? 'PASS ' : 'FAIL ') + m + (info !== '' ? ' · ' + info : '')); };
const MB = b => +(b / 1048576).toFixed(0), tex = s => s * s * 4 * 4 / 3;

// ── 1. the preset table ──
const G = P.GD_PRESETS, N = P.PRESET_NAMES;
ok(G.Ultra.armsCap === 2048 && G.High.armsCap === 2048 && G.Medium.armsCap === 1024 && G.Low.armsCap === 512 && G['Very Low'].armsCap === 512, 'armsCap: Ultra / High 2048, Medium 1024, Low / Very Low 512 (Medium and below as before 3b)');
ok(N.every(k => [512, 1024, 2048].includes(G[k].fpCap) && [256, 512].includes(G[k].fpStandby) && [512, 1024, 2048].includes(G[k].armsCap)), 'every preset has fpCap, fpStandby and armsCap', N.map(k => `${k} ${G[k].fpCap}/${G[k].fpStandby}/${G[k].armsCap}`).join(' · '));
ok(G.Ultra.fpCap === 2048 && G.High.fpCap === 2048 && G.Medium.fpCap === 2048 && G.Low.fpCap === 1024 && G['Very Low'].fpCap === 512, 'fpCap: Ultra / High / Medium 2048 (CS2\'s own), Low 1024, Very Low 512');
ok(G.Ultra.fpStandby === 512 && G.High.fpStandby === 512 && G.Medium.fpStandby === 256 && G.Low.fpStandby === 256 && G['Very Low'].fpStandby === 256, 'fpStandby: Ultra / High 512, Medium and below 256');
ok(['fpCap', 'fpStandby', 'armsCap'].every(k => N.every((p, i) => i === 0 || G[p][k] <= G[N[i - 1]][k])), 'never higher on a lower preset');
P.setGdPresetNow('Low', true); ok(P.gdFpTexSize(4096) === 1024 && P.gdFpTexSize(4096, true) === 256 && P.gdFpTexSize(512) === 512 && P.gdArmsTexSize(4096) === 512, 'gdFpTexSize / gdArmsTexSize: under the row\'s caps, never above the size asked');
P.setGdPresetNow('High', true); ok(P.gdFpTexSize(4096) === 2048 && P.gdFpTexSize(4096, true) === 512 && P.gdArmsTexSize(4096) === 2048, 'High: 2048 carried, 512 standby, arms 2048');
P.setGdPresetNow('Medium', false); ok(F.fpBigSize() === 2048 && F.fpStandbySize() === 256, 'outside a GD match (the Medium row): 2048 carried (Settings 1024 × 2), 256 standby', F.fpBigSize() + '/' + F.fpStandbySize());
// The VRAM the plan was cut to (RGBA8 + mips; 53 sets × their own 3 pictures — colour, normal, ORM: more than before —
// 8 carried, 15 CS2 arm pictures, your glove finish's 3): before 3b every set sat at 2048 on Medium and up (the audit's
// count: 1767 MB for the 53 sets).
{ const est = k => { const r = G[k]; return 53 * 3 * tex(r.fpStandby) + 8 * 3 * (tex(r.fpCap) - tex(r.fpStandby)) + 15 * tex(r.armsCap) + 3 * tex(r.armsCap); }, before = 1767 * 1048576 + 18 * tex(1024);   // (+ the arms and glove at 1024, as Medium / High drew them)
  const e = Object.fromEntries(N.map(k => [k, MB(est(k))]));
  ok(e.Low <= 200 && e['Very Low'] <= 120 && e.Medium <= 700 && e.High <= 1200 && N.every(k => est(k) < before * .65), 'first-person VRAM (pessimistic: 3 pictures a set, 8 carried): Low ≤ 200 MB — a 2 GB laptop keeps the rest for the map — and every preset ≥ 35 % under the old all-at-2048', `before ${MB(before)} MB · ` + N.map(k => `${k} ${e[k]}`).join(' · ')); }

// ── 2. filtering ──
ok(TQ.fpAnisotropy({ graphics: 'Low' }) === 8 && TQ.fpAnisotropy({ graphics: 'Medium' }) === 16 && TQ.fpAnisotropy({ graphics: 'Low', filtering: '16' }) === 16, 'fpAnisotropy: 8× on Low, 16× on Medium and up, never below the setting (outside GD: Settings\' Graphics)');
P.setGdPresetNow('Medium', true); ok(TQ.fpAnisotropy({ graphics: 'Low' }) === 16, 'in a GD match: the preset\'s base decides (Medium → 16× though Settings say Low)'); P.setGdPresetNow('Medium', false);
{ const sc = new THREE.Scene(), a = new THREE.Texture(), b = new THREE.Texture(); b.userData.fp = true; sc.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ map: a, normalMap: b })));
  TQ.applyFiltering(sc, 4, 16); ok(a.anisotropy === 4 && b.anisotropy === 16, 'applyFiltering (Settings changed): world textures to the setting, first-person ones (userData.fp) to fpAnisotropy', a.anisotropy + ' / ' + b.anisotropy); }

// ── 3. a texture's picture inside its glb ──
{ const img = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 5]), json = { asset: { version: '2.0' }, buffers: [{ byteLength: 16 }], bufferViews: [{ buffer: 0, byteOffset: 4, byteLength: img.length }], images: [{ bufferView: 0, mimeType: 'image/jpeg' }], textures: [{ source: 0 }] };
  let js = Buffer.from(JSON.stringify(json)); js = Buffer.concat([js, Buffer.alloc((4 - js.length % 4) % 4, 32)]); const bin = Buffer.alloc(16); bin.set(img, 4);
  const glb = Buffer.concat([Buffer.from(new Uint32Array([0x46546c67, 2, 12 + 8 + js.length + 8 + 16]).buffer), Buffer.from(new Uint32Array([js.length, 0x4e4f534a]).buffer), js, Buffer.from(new Uint32Array([16, 0x004e4942]).buffer), bin]);
  const t = new THREE.Texture(), gltf = { parser: { json, associations: new Map([[t, { textures: 0 }]]) } }, ref = F.glbRef(gltf, t), blob = F.glbSlice(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.length), ref), got = new Uint8Array(await blob.arrayBuffer());
  ok(ref?.off === 4 && ref.len === img.length && blob.type === 'image/jpeg' && got.every((v, i) => v === img[i]), 'glbRef / glbSlice: a set\'s picture cut out of its binary chunk (fetched again to promote it)');
  ok(F.glbRef({ parser: { json: { ...json, bufferViews: [{ ...json.bufferViews[0], extensions: { EXT_meshopt_compression: {} } }] }, associations: new Map([[t, { textures: 0 }]]) } }, t) === null && F.glbRef(gltf, new THREE.Texture()) === null, '…none for a compressed view or a texture the loader did not make'); }

// ── 4. the equal-channel ORM (the Karambit's old bake) ──
{ const flat = new Uint8Array(16 * 16 * 4), real = new Uint8Array(16 * 16 * 4); for (let i = 0; i < flat.length; i += 4) { const v = 70 + (i % 7); flat[i] = flat[i + 1] = flat[i + 2] = v; real[i] = 255; real[i + 1] = 120 + (i % 50); real[i + 2] = i % 3 ? 255 : 0; }
  flat[0] = 200;   // (a JPEG's chroma noise: single texels far apart)
  ok(F.flatChannels(flat) && !F.flatChannels(real), 'an ORM with R = G = B (on average) is refused; a real one is kept'); }

// ── 5. residency: standby until carried, then fpCap; gated; back to standby ──
{ let gate = true, fgate = true, uploads = 0, fetches = 0; ST.setSkinGate(() => gate, () => fgate); globalThis.__infra = { renderer: { initTexture() { uploads++; } } };
  const mkTex = (size, data) => { const t = new THREE.Texture({ width: size, height: size, close() {} }); t.userData.fpSrc = async s => (fetches++, { width: Math.min(s, size), height: Math.min(s, size), close() {} }); let d = 0; t.addEventListener('dispose', () => d++); t.disposed = () => d; return t; };
  const map = mkTex(2048), nrm = mkTex(2048), orm = mkTex(2048), m = new THREE.MeshStandardMaterial({ map, normalMap: nrm, roughnessMap: orm }); m.name = 'cs2_weapon';
  const shared = new THREE.Texture({ width: 2048, height: 2048 });   // (the CS2 arms' / glove's: never in a set's residency)
  const set = { weaponMats: [m], textures: [map, nrm, orm, shared] }, sizes = () => [map, nrm, orm].map(t => t.image.width).join(',');
  F.promoteFP([]); await F.fpRegister('ak', set, null, null);
  ok(sizes() === '256,256,256' && shared.image.width === 2048 && map.userData.fp && map.anisotropy === TQ.fpAnisotropy(), 'a set you do not carry: its own pictures at standby (256 on Medium) as it loads; the shared arms\' untouched', sizes());
  ok(F.fpTexBytes().per.ak === Math.round(3 * tex(256)), 'its footprint counted (RGBA8 + mips)', MB(F.fpTexBytes().all * 1000) / 1000 + ' MB');
  const idle = () => new Promise(r => { const c = () => F.fpResidencyIdle() ? r() : setTimeout(c, 5); setTimeout(c, 5); });
  gate = false; F.holdFPLoads(() => true); F.promoteFP(['ak', 'usps']); await new Promise(r => setTimeout(r, 400));
  ok(map.image.width === 256 && uploads === 0, 'bought mid-round (gate shut, playing): nothing goes to the GPU yet', sizes());
  gate = true; await idle(); ok(sizes() === '2048,2048,2048' && uploads === 3 && map.disposed() >= 1, 'the gate open (freeze / buy time): promoted to fpCap 2048, one upload per picture, the old GPU copy freed first', sizes() + ' · ' + uploads + ' uploads');
  F.promoteFP(['usps']); await idle(); ok(sizes() === '256,256,256', 'dropped: back to standby', sizes());
  gate = false; F.holdFPLoads(() => false); F.promoteFP(['ak']); await idle(); ok(sizes() === '2048,2048,2048', 'dead / spectating (not playing: lab.js held false) — promoted even mid-round', sizes());
  // (review) a promotion fetches the set's file again: only with the room's FETCH gate open (a guest on Wi-Fi: nothing mid-round)
  F.promoteFP([]); await idle(); gate = true; fgate = false; F.holdFPLoads(() => true); const f0 = fetches; F.promoteFP(['ak']); await new Promise(r => setTimeout(r, 400));
  ok(fetches === f0 && sizes() === '256,256,256', 'fetch gate shut, playing (GPU gate open): no file fetched for a promotion', fetches - f0 + ' fetches');
  fgate = true; await idle(); ok(fetches > f0 && sizes() === '2048,2048,2048', 'fetch gate open: fetched and promoted', sizes());
  // (review) spectating: the set last held by anyone (its hold(): spectate-view.js too) promoted beside what you carry
  F.holdFPLoads(() => false); F.promoteFP([]); await idle(); F.promoteFP(['ak'], 'view'); await idle(); ok(sizes() === '2048,2048,2048', "'view' channel (a spectated team mate's AK): promoted though you carry nothing", sizes());
  F.promoteFP(['usps']); await idle(); ok(sizes() === '2048,2048,2048' && F.fpTexBytes().carried.join() === 'usps,ak', "weapons.js' resend replaces only its own channel: the spectated set stays", F.fpTexBytes().carried.join());
  F.promoteFP([], 'view'); await idle(); ok(sizes() === '256,256,256', "another set held: back to standby", sizes()); F.promoteFP([]);
  ok(/set\.hold = function \(\.\.\.a\) \{ fpHeld\(id\); return h\.apply\(this, a\); \}/.test(readFileSync(new URL('../dist/fp-view.js', import.meta.url), 'utf8')), "fp-view.js pump: every authored set's hold() promotes it ('view') — spectate-view.js needs no hook");
  P.setGdPresetNow('Low', true); F.promoteFP(['ak', 'x']); F.promoteFP(['ak']); await idle(); P.setGdPresetNow('Medium', false); F.holdFPLoads(() => false); gate = true; ST.setSkinGate(() => true); }

// ── 6. gunOrm: the world model's ORM for a set without one, only on a byte-identical base ──
{ const realFetch = globalThis.fetch; globalThis.location ??= { href: 'http://localhost/', protocol: 'http:' };
  const files = { '/user-assets/weapons/ak-main-base.jpg': 839767, '/user-assets/weapons/ak-main-orm.jpg': 5000, '/user-assets/weapons/p250-main-base.jpg': 761, '/user-assets/weapons/p250-main-orm.jpg': 5000 };
  globalThis.fetch = async u => { const p = new URL(u).pathname, len = files[p]; return len ? new Response(new Uint8Array(Math.min(len, 64)), { headers: { 'content-length': String(len) } }) : new Response(null, { status: 404 }); };
  const mk = (len) => { const t = new THREE.Texture({ width: 2048, height: 2048 }), m = new THREE.MeshStandardMaterial({ map: t, roughness: .5, metalness: .3 }); m.name = 'cs2_weapon'; return { m, set: { weaponMats: [m], textures: [t] }, gltf: { parser: { json: { images: [{ bufferView: 0 }], textures: [{ source: 0 }], bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: len }] }, associations: new Map([[t, { textures: 0 }]]) } } }; };
  const ua = { hash: 'h', models: { weapons: { ak: { maps: ['base', 'normal', 'orm'] }, p250: { maps: ['base', 'normal', 'orm'] } } } };
  const A = mk(839767), t = await F.fpGunOrm('ak', A.set, A.gltf, ua);
  ok(t && A.m.roughnessMap === t && A.m.metalnessMap === t && A.m.aoMap === t && A.m.roughness === 1 && A.m.metalness === 1 && t.flipY === false && t.colorSpace === THREE.NoColorSpace && A.set.textures.includes(t) && typeof t.userData.fpSrc === 'function', 'a gun set without an ORM takes its world model\'s (the same colour picture): rough / metal / AO per texel, factors 1, no flip, data colour space');
  const B = mk(338412); ok(await F.fpGunOrm('p250', B.set, B.gltf, ua) === null && !B.m.roughnessMap && B.m.roughness === .5, 'another picture (the P250\'s world model is the P2000\'s): left alone');
  const C = mk(839767); C.m.roughnessMap = new THREE.Texture(); ok(await F.fpGunOrm('ak', C.set, C.gltf, ua) === null, 'a set with its own ORM (built since 3b): nothing borrowed');
  globalThis.fetch = realFetch; }

// ── 7. wiring (source) ──
{ const fv = src('fp-view.js'), w = src('weapons.js'), sr = src('skin-render.js'), ga = src('glove-assets.js');
  ok(/await gunOrm\(id, set, g, ctx\.ua\); await residency\(id, set, g, userAssetURL\(ctx\.ua, v\.file\)\);\s*\/\/[^\n]*\n\s*await fitTextures\(\[\.\.\.set\.textures\], gdTexSize\(1 << 15\)\);/.test(fv), 'fp-view.js pump: the world ORM and the residency before the cap, the shader build and any upload');
  ok(/promoteFP\(carriedSets\(kf\)\); fpSet = kf;/.test(w) && /if \(now\(\) - promAt > 500\) \{ promAt = now\(\); promoteFP\(carriedSets\(\)\); \}/.test(w), 'weapons.js: what you carry promoted on every view change and twice a second');
  ok(/fitTextures\(a\.textures, gdArmsTexSize\(textureSize\(\) \* 2\)\)/.test(fv) && /fitTextures\(\[m\?\.material\?\.map, m\?\.material\?\.normalMap\], gdArmsTexSize\(textureSize\(\) \* 2\)\)/.test(fv) && /t === 'fp' \? gdArmsTexSize\(textureSize\(\) \* 2\)/.test(ga), 'the CS2 arms, the glove and the glove finishes\' first-person tier at the preset\'s armsCap');
  ok(/if \(flatImage\(orm\.image\)\)/.test(fv) && /for \(const t of \[old, oldOrm\]\)/.test(fv), 'knifeBase: an equal-channel ORM refused (the set\'s own look); a set\'s own ORM dropped when the CS2 base replaces it');
  P.setGdPresetNow('High', true); ok(GA.tierSize('fp') === 2048 && GA.gloveBudget() === 2 * GA.GLOVE_BUDGET && GA.tierSize('tp') <= 512, 'High: glove finishes at 2048 first-person (budget doubled: your own and a team mate\'s fit), 512 for others'); P.setGdPresetNow('Medium', false);
  ok(GA.tierSize('fp') === 1024 && GA.gloveBudget() === GA.GLOVE_BUDGET, 'Medium: 1024 as before'); }

// ── 8. the importer ──
{ const T = readFileSync(path.join(root, 'tools/cs2-fp/textures.py'), 'utf8'), B = readFileSync(path.join(root, 'tools/cs2-fp/build_set.py'), 'utf8'), X = readFileSync(path.join(root, 'tools/cs2-fp/export_missing.py'), 'utf8'), K = readFileSync(path.join(root, 'tools/cs2-skins/bake.py'), 'utf8');
  ok(/png = j\['out'\]\.lower\(\)\.endswith\('\.png'\)/.test(T) && /S\.file_format = 'PNG'; S\.color_mode = 'RGB'; S\.color_depth = '8'/.test(T), 'textures.py: a .png out is lossless 8-bit (a set\'s normal and ORM)');
  ok(/'metallicRoughnessTexture': \{'index': oi\}, 'metallicFactor': 1\.0, 'roughnessFactor': 1\.0/.test(B) && /m\['occlusionTexture'\] = \{'index': oi\}/.test(B), 'build_set.py: a third --weapon-tex picture is the set\'s ORM (metallicRoughness + occlusion, factors 1)');
  ok(/jobs \+= \[\{\*\*jobs\[1\], 'out': os\.path\.join\(d, 'normal\.png'\)\}, \{\*\*jobs\[2\], 'out': os\.path\.join\(d, 'orm\.png'\)\}\]/.test(X) && /','\.join\(\(jobs\[0\]\['out'\], jobs\[3\]\['out'\], jobs\[4\]\['out'\]\)\)/.test(X) && /jobs\[0\]\['out'\] \+ ',,' \+ jobs\[4\]\['out'\]/.test(X), 'export_missing.py: the set gets the lossless normal and its ORM (jobs[2]\'s map); a knife colour + ORM');
  ok(/def tex_arg\(c, n=None\):/.test(X) && /','\.join\(x if x and os\.path\.exists\(x\) else '' for x in \(c, n, o\)\)\.rstrip\(','\)/.test(X) && /REBUILD\[gid\]; return g, \['--weapon-tex', tex_arg\(/.test(X) && /return g, \['--weapon-tex', tex_arg\(c, n\)\]/.test(X), 'export_missing.py rebuild_src: positional colour,normal,orm (a missing normal leaves its slot empty) and the world ORM when the colour is the world base — a rebuilt set keeps its ORM');
  ok(/stale = os\.path\.exists\(po_\) and flat3\(load\(po_\)\[\.\.\., :3\]\)/.test(K) && /if flat3\(orm, 1e-4\): raise SystemExit/.test(K), 'cs2-skins/bake.py: an installed equal-channel base ORM is baked again; a bake that would write one stops'); }

// ── 9. retexture_sets.py (stdlib Python, a synthetic install) ──
{ const py = ['python3', '/usr/bin/python3'].find(p => { try { execFileSync(p, ['-c', 'import json'], { stdio: 'ignore' }); return true; } catch { return false; } });
  if (!py) ok(true, 'SKIP retexture_sets.py: no python3');
  else {
    const A = mkdtempSync(path.join(os.tmpdir(), 'gd-retex-')), W = path.join(A, 'work'), O = path.join(A, 'out'); for (const d of ['fp', 'weapons', 'skins/base', 'work/ak']) mkdirSync(path.join(A, d), { recursive: true });
    const jpg = (k, n = 40) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(n, k)]);
    const glb = (base) => { const bin = Buffer.concat([Buffer.alloc(32, 7), base, Buffer.alloc((4 - base.length % 4) % 4)]);
      const J = { asset: { version: '2.0' }, buffers: [{ byteLength: bin.length }], bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: 32 }, { buffer: 0, byteOffset: 32, byteLength: base.length }], images: [{ bufferView: 1, mimeType: 'image/jpeg' }], samplers: [{}], textures: [{ source: 0, sampler: 0 }],
        materials: [{ name: 'cs2_glove' }, { name: 'cs2_weapon', pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicFactor: .3, roughnessFactor: .5 } }], meshes: [], nodes: [] };
      let js = Buffer.from(JSON.stringify(J)); js = Buffer.concat([js, Buffer.alloc((4 - js.length % 4) % 4, 32)]);
      return Buffer.concat([Buffer.from(new Uint32Array([0x46546c67, 2, 28 + js.length + bin.length]).buffer), Buffer.from(new Uint32Array([js.length, 0x4e4f534a]).buffer), js, Buffer.from(new Uint32Array([bin.length, 0x004e4942]).buffer), bin]); };
    const readG = f => { const b = readFileSync(f), jl = b.readUInt32LE(12); return JSON.parse(b.subarray(20, 20 + jl).toString()); };
    writeFileSync(path.join(A, 'fp/cs2_ak.glb'), glb(jpg(1))); writeFileSync(path.join(A, 'fp/cs2_p250.glb'), glb(jpg(2)));
    writeFileSync(path.join(A, 'weapons/ak-main-base.jpg'), jpg(1)); writeFileSync(path.join(A, 'weapons/ak-main-orm.jpg'), jpg(3)); writeFileSync(path.join(A, 'weapons/p250-main-base.jpg'), jpg(9)); writeFileSync(path.join(A, 'weapons/p250-main-orm.jpg'), jpg(4));
    writeFileSync(path.join(A, 'work/ak/normal.png'), Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(30, 5)]));
    const man = { version: 1, hash: 'h0', models: { viewmodels: { cs2_ak: { file: 'fp/cs2_ak.glb', bytes: 1 }, cs2_p250: { file: 'fp/cs2_p250.glb', bytes: 1 } } } }; writeFileSync(path.join(A, 'manifest.json'), JSON.stringify(man));
    const run = (...a) => execFileSync(py, ['-I', path.join(root, 'tools/cs2-fp/retexture_sets.py'), '--assets', A, '--out', O, ...a], { encoding: 'utf8' });
    const dry = run('--work', W, '--dry-run'); ok(/ak\s+normal \(lossless ak\/normal\.png\), orm \(world model ORM\)/.test(dry) && /p250\s+unchanged · colour picture differs/.test(dry) && !existsSync(path.join(O, 'cs2_ak.glb')), '--dry-run: the AK gets the lossless normal and its world ORM, the P250 (another picture) nothing; nothing written', dry.trim().split('\n').slice(0, 2).join(' | '));
    const out = run('--work', W, '--install'), g = readG(path.join(A, 'fp/cs2_ak.glb')), wm = g.materials.find(m => m.name === 'cs2_weapon'), m2 = JSON.parse(readFileSync(path.join(A, 'manifest.json'), 'utf8')), baks = readdirSync(A).filter(f => /bak-/.test(f));
    const oi = wm.pbrMetallicRoughness.metallicRoughnessTexture?.index, img = i => g.images[g.textures[i].source];
    ok(oi !== undefined && wm.occlusionTexture?.index === oi && wm.pbrMetallicRoughness.metallicFactor === 1 && wm.pbrMetallicRoughness.roughnessFactor === 1 && img(oi).mimeType === 'image/jpeg' && img(wm.normalTexture.index).mimeType === 'image/png', 'installed: ORM as metallicRoughness + occlusion (factors 1), the normal lossless PNG');
    { const b = readFileSync(path.join(A, 'fp/cs2_ak.glb')), jl = b.readUInt32LE(12), bin = b.subarray(20 + jl + 8), bv = g.bufferViews[img(oi).bufferView]; ok(bin.subarray(bv.byteOffset, bv.byteOffset + bv.byteLength).equals(jpg(3)) && bin.subarray(0, 32).equals(Buffer.alloc(32, 7)) && b.readUInt32LE(8) === b.length, 'the glb\'s bytes: the ORM file verbatim, the old data untouched, lengths consistent'); }
    ok(baks.some(f => /^manifest\.bak-/.test(f)) && baks.some(f => /^fp\.bak-/.test(f) && existsSync(path.join(A, f, 'cs2_ak.glb'))) && !existsSync(path.join(A, baks.find(f => /^fp\.bak-/.test(f)), 'cs2_p250.glb')) && m2.hash !== 'h0' && m2.models.viewmodels.cs2_ak.bytes === readFileSync(path.join(A, 'fp/cs2_ak.glb')).length && m2.models.viewmodels.cs2_p250.bytes === 1, 'the back-up rule: the old set and the manifest kept, a new hash, only the changed set replaced', out.trim().split('\n').pop());
    rmSync(A, { recursive: true, force: true }); } }

// ── 10. bake_v2's textile normals (Blender's Python: numpy) ──
{ const R = '/Applications/Blender.app/Contents/Resources'; let PY = null; if (existsSync(R)) for (const v of readdirSync(R).filter(x => /^\d/.test(x)).sort().reverse()) { const b = path.join(R, v, 'python', 'bin'); if (existsSync(b)) { const p = readdirSync(b).find(x => /^python3\.\d+$/.test(x)); if (p) { PY = path.join(b, p); break; } } }
  if (!PY) ok(true, 'SKIP bake_v2 textile normals: no Blender Python');
  else { const code = `import sys; sys.path.insert(0, ${JSON.stringify(path.join(root, 'tools/cs2-skins'))}); sys.path.insert(0, ${JSON.stringify(path.join(root, 'tools/cs2-gloves'))})
import numpy as np, bake_v2 as B
r = np.random.default_rng(1); a = np.zeros((64, 64, 4), np.float32); a[..., 0] = a[..., 2] = .88; a[..., 1] = .5 + r.normal(0, .06, (64, 64)); a[..., 3] = .5 + r.normal(0, .06, (64, 64))
u, v = r.random((128, 128)).astype(np.float32), r.random((128, 128)).astype(np.float32)
n = B.textile_normal(a, (u, v)); o = B.hemi(B.sample(a, u, v)); h = np.zeros((64, 64, 2), np.float32); h[..., 0] = .5 + r.normal(0, .05, (64, 64)); h[..., 1] = .5 + r.normal(0, .05, (64, 64)) + .03
m = B.textile_normal(h, (u, v)); print(round(float(n[..., 0].mean()), 4), round(float(n[..., 1].mean()), 4), round(float(o[..., 0].mean()), 4), round(float(m[..., 1].mean()), 4), round(float(np.linalg.norm(n, axis=-1).mean()), 3))`;
    try { const [nx, ny, ox, my, len] = execFileSync(PY, ['-I', '-B', '-c', code], { encoding: 'utf8' }).trim().split(/\s+/).map(Number);
      ok(Math.abs(nx) < .01 && Math.abs(ny) < .01 && ox > .3 && Math.abs(my) < .01 && Math.abs(len - 1) < .02, 'bake_v2: a DXT5nm-style textile (red = blue .88, x in alpha) decodes flat on average — hemi() read it 0.3+ off; a 2-channel one\'s mean slope is taken out', `x ${nx} y ${ny} (hemi x ${ox}) · 2ch y ${my}`); }
    catch (e) { ok(false, 'bake_v2 textile normals ran', String(e.stderr || e.message).slice(-300)); } } }

// ── 11. bake_v2's colours (1.9.3; Blender's Python: numpy) — an id colour is the colour where the textile's alpha lets
// colour in, not a multiply over the tinted textile (Driver Gloves | Brocade Crane's hand came out rgb 24, 0, 1 for a red
// icon), a printed textile (alpha 0: brocade) keeps its own colours, a tint keeps the textile's brightness ──
{ const R = '/Applications/Blender.app/Contents/Resources'; let PY = null; if (existsSync(R)) for (const v of readdirSync(R).filter(x => /^\d/.test(x)).sort().reverse()) { const b = path.join(R, v, 'python', 'bin'); if (existsSync(b)) { const p = readdirSync(b).find(x => /^python3\.\d+$/.test(x)); if (p) { PY = path.join(b, p); break; } } }
  if (!PY) ok(true, 'SKIP bake_v2 colours: no Blender Python');
  else { const code = `import sys; sys.path.insert(0, ${JSON.stringify(path.join(root, 'tools/cs2-skins'))}); sys.path.insert(0, ${JSON.stringify(path.join(root, 'tools/cs2-gloves'))})
import numpy as np, bake_v2 as B
from imglib import lin2srgb
N = 32
def img(rgb, a): x = np.zeros((16, 16, 4), np.float32); x[..., :3] = rgb; x[..., 3] = a; return x
TEX = {'lid': img((1, 0, 0), 1), 'tid': img((.55, .55, .55), 1), 'suede': img((.57, .44, .31), .9), 'brocade': img((.7, .7, .7), 0)}
B.T.load = lambda V, p: TEX[p]
class Ctx: pass
C = Ctx(); C.R = N; C.V = None; v, u = np.mgrid[0:N, 0:N].astype(np.float32); C.u = (u + .5) / N; C.v = (v + .5) / N; C.uvmap = lambda p: np.broadcast_to(TEX[p][:1, :1], (N, N, 4)).copy()
def bake(surf, tint, idc): return lin2srgb(np.clip(B.bake_v2(C, {'tex': {'g_tLayerId': 'lid', 'g_tTintId': 'tid', 'g_tSurface1': surf}, 'params': {'F_TINT_ID': 1, 'g_vSurfaceColorTint1': tint, 'g_vId5Color': idc}})[0], 0, 1)).reshape(-1, 3).mean(0)
crane = bake('suede', [.27451, .027451, .027451, 0], [.298039, .101961, .168627, 1])
flower = bake('brocade', [1, 1, 1, 0], [.02, .07, .09, 1])
blue = bake('suede', [.02, .04, .33, 0], [1, 1, 1, 0])
print(*[round(float(x), 3) for x in (*crane, *flower, *blue)])`;
    try { const x = execFileSync(PY, ['-I', '-B', '-c', code], { encoding: 'utf8' }).trim().split(/\s+/).map(Number), [cr, cg, cb, fr, fg, fb, br, bg, bb] = x;
      ok(cr > .28 && cr < .5 && cg > .06 && cg < .18 && cb > .12 && cb < .25, 'bake_v2: Brocade Crane\'s hand (dark red tint on tan suede, id 5 at alpha 1) is the id colour (sRGB .30 .10 .17) where the suede\'s alpha (.9) lets it in, not near-black (the multiply: .09 .00 .00)', x.slice(0, 3).join(' '));
      ok(fr > .6 && fg > .6 && fb > .6, 'bake_v2: a printed textile (alpha 0, Brocade Flower\'s cuff) keeps its own light colours under a near-black id', x.slice(3, 6).join(' '));
      ok(bb > .3 && bb > 3 * br, 'bake_v2: a dark blue tint (alpha 0) on a textile: its hue at the textile\'s brightness (a blue, not black)', x.slice(6).join(' ')); }
    catch (e) { ok(false, 'bake_v2 colours ran', String(e.stderr || e.message).slice(-300)); } } }

console.log(`${bad ? 'FAIL' : 'PASS'}: gd-vm-textures · ${n} checks (fpCap / fpStandby / armsCap, fpAnisotropy, residency promote / demote under the gate, the world ORM on byte-identical sets, the importer's lossless maps and ORM, retexture_sets.py, the equal-channel ORM, bake_v2's normals and colours)`);
process.exit(bad ? 1 : 0);
