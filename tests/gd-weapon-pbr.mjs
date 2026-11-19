// 1.9.2 ITEM 15: CS2's PBR maps on every imported weapon (tools/cs2-fp/weapon_pbr.mjs → the app folder; fp-view.js fpPbr;
// weapon-models.js loadReal's AO and the manifest's own hand point) and CS2's viewmodel_fov in the console.
//   node tests/gd-weapon-pbr.mjs
// The tool's pure parts on made-up pictures and glbs; fpPbr on a set with a fake fetch; and — when this computer has the
// imported CS2 assets — that every first-person set and world model now has non-flat roughness / metal and normal maps.
import { readFileSync, existsSync, readdirSync } from 'node:fs'; import path from 'node:path'; import os from 'node:os';
globalThis.self ??= globalThis; globalThis.document ??= { createElementNS: () => ({ addEventListener() {}, removeEventListener() {}, style: {} }), createElement: () => ({ getContext: () => new Proxy({}, { get: () => () => {} }) }), getElementById: () => null };
globalThis.createImageBitmap = async (src, o = {}) => ({ width: o.resizeWidth || 2048, height: o.resizeHeight || 2048, close() {} });
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..'), src = f => readFileSync(path.join(root, f), 'utf8');
const THREE = await import('../dist/three.module.js'), T = await import('../tools/cs2-fp/weapon_pbr.mjs'), F = await import('../dist/fp-view.js'), WD = await import('../dist/weapons-data.js'), C = await import('../dist/gd-console.js');
let n = 0, bad = 0; const ok = (c, m, info = '') => { n++; if (!c) bad++; console.log((c ? 'PASS ' : 'FAIL ') + m + (info !== '' ? ' · ' + info : '')); };
const pic = (W, H, f) => { const d = new Uint8Array(W * H * 4); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const v = f(x, y), o = (y * W + x) * 4; d.set(Array.isArray(v) ? v : [v, v, v, 255], o); } return { width: W, height: H, data: d }; };

// ── 1. the tool's parts ──
{ const vm = `"Layer0"\n{\n\t"shader"\t"csgo_weapon.vfx"\n\t"TextureAmbientOcclusion"\t"weapons/models/sg556/materials/sg556_ao.png"\n\t"TextureColor"\t"weapons/models/sg556/materials/sg556_default_color.png"\n\t"TextureRoughness"\t"weapons/models/sg556/materials/sg556_default_rough.png"\n\t"TextureMetalness"\t"weapons/models/sg556/materials/sg556_default_ee6613f7_metal.png"\n\t"TextureNormal"\t"weapons/models/sg556/materials/sg556_default_normal.png"\n\t"TextureNormalRoughnessSticker0"\t"materials/default/default_normal.tga"\n}`;
  const t = T.vmatTextures(vm); ok(t.color === 'sg556_default_color.png' && t.rough === 'sg556_default_rough.png' && t.metal === 'sg556_default_ee6613f7_metal.png' && t.ao === 'sg556_ao.png' && t.normal === 'sg556_default_normal.png', 'vmatTextures: csgo_weapon\'s colour, roughness, metalness, AO and normal (not a sticker\'s)');
  ok(T.vmatPath(T.ITEMS.sg553) === 'weapons/models/sg556/materials/weapon_rif_sg556.vmat_c' && T.vmatPath(T.ITEMS.he) === 'weapons/models/grenade/hegrenade/materials/weapon_hegrenade.vmat_c', 'vmatPath: our id → CS2\'s material in pak01');
  ok(['galil', 'sg553', 'ssg08', 'mac10', 'ump45', 'p90', 'smg', 'xm1014', 'shotgun', 'lmg', 'fiveseven', 'pistol', 'p250', 'he', 'flash', 'smoke', 'g3sg1', 'mag7', 'p2000', 'revolver', 'sawedoff', 'scar20', 'zeus'].every(k => T.ITEMS[k]) && !T.ITEMS.karambit, 'ITEMS: every gun the audit found without CS2 maps (the star knives take skins/base: not here)');
  const ao = pic(8, 8, () => 200), r = pic(8, 8, x => x * 30), m = pic(8, 8, (x, y) => y * 30), orm = T.composeOrm(ao, r, m, 8);
  ok(orm.data[(3 * 8 + 5) * 4] === 200 && orm.data[(3 * 8 + 5) * 4 + 1] === 150 && orm.data[(3 * 8 + 5) * 4 + 2] === 90, 'composeOrm: glTF ORM — red AO, green roughness, blue metalness');
  const o2 = T.composeOrm(null, null, null, 2); ok(o2.data[0] === 255 && o2.data[1] === 128 && o2.data[2] === 0, 'no AO / roughness / metal map: AO 1, roughness 0.5, metal 0');
  const big = pic(16, 16, x => x < 8 ? 0 : 255), s = T.boxResize(big, 2); ok(s.width === 2 && s.data[0] === 0 && s.data[4] === 255, 'boxResize averages each output pixel\'s source block');
  ok(T.isFlat(pic(8, 8, () => [254, 120, 199, 255])) && !T.isFlat(r), 'isFlat: a one-colour placeholder (the Glock\'s and P250\'s 16 px world pictures) is told from a real map');
  { const a = pic(64, 64, (x, y) => ((x >> 3) + (y >> 3)) % 2 ? 200 : 40), tone = pic(64, 64, (x, y) => ((x >> 3) + (y >> 3)) % 2 ? 150 : 90), other = pic(64, 64, (x, y) => (((x + 4) >> 4) + (y >> 2)) % 2 ? 200 : 40);
    ok(T.layoutCorr(a, tone) > .95 && T.layoutCorr(a, other) < T.LAYOUT_SAME, 'layoutCorr: the same layout in another tone matches (the Five-SeveN), another layout does not (the R8\'s installed picture)', T.layoutCorr(a, other).toFixed(2)); }
  const g = pic(8, 8, (x, y) => y * 30); ok(T.meanDiff(g, g) === 0 && T.meanDiff(g, T.flipY(g)) > 50 && T.meanDiff(g, T.flipY(T.flipY(g))) === 0, 'meanDiff / flipY');
  const nrm = pic(2, 2, () => [128, 128, 255, 0]); ok(T.opaque(nrm).data[3] === 255, 'opaque: CS2\'s normal PNGs carry alpha 0 — made opaque before the JPEG');
  // UV coverage: the same triangles agree; V-flipped they agree only once flipped back
  const U = new Float32Array([.1, .1, .6, .1, .1, .4, .6, .6, .9, .6, .9, .95]), Uf = U.map((v, i) => i % 2 ? 1 - v : v);
  ok(T.iou(T.uvMask(U, null), T.uvMask(U, null)) === 1 && T.iou(T.uvMask(Uf, null, true), T.uvMask(U, null)) > .97 && T.iou(T.uvMask(Uf, null), T.uvMask(U, null)) < .5, 'uvMask / iou: a .bin\'s V-flipped UVs match CS2\'s once flipped (UV_SAME ' + T.UV_SAME + ')');
  ok(T.MODELS.pistol?.glb === 'weapon_pist_glock18' && T.MODELS.pistol.at.length === 3, 'MODELS: the Glock-18\'s world model becomes CS2\'s own mesh, with its hand point');
  ok(T.MODELS.tec9?.glb === 'weapon_pist_tec9' && T.MODELS.tec9.at.length === 3 && T.vmatPath(T.ITEMS.tec9) === 'weapons/models/tec9/materials/weapon_pist_tec9.vmat_c', 'MODELS: the Tec-9 too (the zip\'s mesh had its own UVs: no CS2 finish on other players\' or dropped Tec-9s)');
  { // (review) seamFit: 400 seam points, each the same 3D point in two UV islands (left and right half); a picture whose halves agree fits, a picture laid out for other UVs (noise here) does not
    const P = [], U = []; for (let k = 0; k < 400; k++) { const u = (k % 20 + .5) / 40, v = ((k / 20 | 0) + .5) / 20; P.push(k, 0, 0, k, 0, 0); U.push(u, v, u + .5, v); }
    const fit = pic(128, 128, (x, y) => [(x % 64) * 4, y * 2, 100, 255]), misfit = pic(128, 128, (x, y) => { const h = Math.imul(x * 73856093 ^ y * 19349663, 2654435761) >>> 0; return [h & 255, h >> 8 & 255, h >> 16 & 255, 255]; });
    const r1 = T.seamFit(Float32Array.from(P), Float32Array.from(U), null, fit), r2 = T.seamFit(Float32Array.from(P), Float32Array.from(U), null, misfit);
    ok(r1 < T.SEAM_FIT && r2 > T.SEAM_BAD, 'seamFit: a picture that fits its UVs scores low, one laid out for other UVs ≈ 1 (the R8\'s)', `${r1.toFixed(2)} / ${r2.toFixed(2)}`); } }
{ // a tiny glb: one 'cs2_weapon' material with colour + normal, its pictures and UVs
  const img = Buffer.from([0xff, 0xd8, 1, 2, 3, 4, 5, 6]), nimg = Buffer.from([0x89, 0x50, 9, 9]), uv = Buffer.from(new Float32Array([0, 0, 1, 0, 0, 1]).buffer), idx = Buffer.from(new Uint16Array([0, 1, 2, 0]).buffer);
  const bin = Buffer.concat([img, nimg, Buffer.alloc(4), uv, idx]), json = { asset: { version: '2.0' }, buffers: [{ byteLength: bin.length }],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: 8 }, { buffer: 0, byteOffset: 8, byteLength: 4 }, { buffer: 0, byteOffset: 16, byteLength: 24 }, { buffer: 0, byteOffset: 40, byteLength: 6 }],
    accessors: [{ bufferView: 2, componentType: 5126, count: 3, type: 'VEC2' }, { bufferView: 3, componentType: 5123, count: 3, type: 'SCALAR' }],
    images: [{ bufferView: 0, mimeType: 'image/jpeg' }, { bufferView: 1, mimeType: 'image/png' }], textures: [{ source: 0 }, { source: 1 }],
    materials: [{ name: 'cs2_glove' }, { name: 'cs2_weapon', pbrMetallicRoughness: { baseColorTexture: { index: 0 } }, normalTexture: { index: 1 } }], meshes: [{ primitives: [{ attributes: { TEXCOORD_0: 0 }, indices: 1, material: 1 }] }] };
  let js = Buffer.from(JSON.stringify(json)); js = Buffer.concat([js, Buffer.alloc((4 - js.length % 4) % 4, 32)]);
  const head = Buffer.alloc(12), jh = Buffer.alloc(8), bh = Buffer.alloc(8); head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + js.length + 8 + bin.length, 8); jh.writeUInt32LE(js.length, 0); jh.writeUInt32LE(0x4e4f534a, 4); bh.writeUInt32LE(bin.length, 0); bh.writeUInt32LE(0x004e4942, 4);
  const glb = Buffer.concat([head, jh, js, bh, bin]), M = T.glbWeaponMaps(glb), W = T.glbWeaponUv(glb);
  ok(M && M.color.bytes.equals(img) && M.normal.bytes.equals(nimg) && M.normal.mime === 'image/png' && M.mr === null, 'glbWeaponMaps: the set\'s own colour / normal pictures; no ORM → null');
  ok(W && W.U.length === 6 && W.I.length === 3 && W.U[2] === 1, 'glbWeaponUv: the weapon primitives\' UVs and indices'); }

// ── 2. fpPbr: a set gets CS2's maps it lacks ──
{ globalThis.location ??= { href: 'http://localhost/', protocol: 'http:' }; const asked = [];
  globalThis.fetch = async u => { asked.push(new URL(u).pathname); return new Response(new Uint8Array(16)); };
  const mk = len => { const t = new THREE.Texture({ width: 16, height: 16 }), fr = new THREE.Texture({ width: 16, height: 16 }), m = new THREE.MeshStandardMaterial({ map: t, roughnessMap: fr, metalnessMap: fr, roughness: 1, metalness: 1 }); m.name = 'cs2_weapon';
    const mesh = new THREE.Mesh(new THREE.BufferGeometry(), m), r = new THREE.Group(); r.add(mesh);
    return { m, t, fr, set: { weaponMats: [m], textures: [t, fr], root: r }, gltf: { parser: { json: { images: [{ bufferView: 0 }], textures: [{ source: 0 }], bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: len }] }, associations: new Map([[t, { textures: 0 }]]) } } }; };
  const ua = { hash: 'h', models: { fpPbr: { pistol: { len: 761, color: 'weapons/pistol-main-base.jpg', orm: 'weapons/pistol-main-orm.jpg', normal: 'weapons/pistol-main-normal.jpg' } } } };
  const A = mk(761), got = await F.fpPbrMaps('pistol', A.set, A.gltf, ua);
  ok(got === 3 && A.m.map !== A.t && A.m.map.colorSpace === THREE.SRGBColorSpace && A.m.roughnessMap === A.m.metalnessMap && A.m.aoMap === A.m.roughnessMap && A.m.roughnessMap !== A.fr && A.m.normalMap?.isTexture, 'the Glock\'s set (16 px picture, flat ORM, no normal): CS2\'s colour, ORM (rough / metal / AO) and normal bound', got);
  ok(A.m.map.flipY === false && A.m.roughnessMap.colorSpace === THREE.NoColorSpace && A.m.normalScale.y === -1 && typeof A.m.map.userData.fpSrc === 'function', 'glTF\'s conventions (no flip, data maps linear, normal y as GLTFLoader turns it without tangents); each kept with its file for residency');
  ok(!A.set.textures.includes(A.t) && !A.set.textures.includes(A.fr) && A.set.textures.length === 3, 'the placeholders leave the set\'s texture list (never uploaded)');
  ok(asked.some(p => p.endsWith('/weapons/pistol-main-orm.jpg')), 'fetched from the app\'s weapons folder');
  const B = mk(9999); ok(await F.fpPbrMaps('pistol', B.set, B.gltf, ua) === 0 && B.m.map === B.t, 'a set whose picture has another length (rebuilt, other UVs): left alone');
  const D = mk(761); ok(await F.fpPbrMaps('ak', D.set, D.gltf, ua) === 0, 'a set with no entry: nothing');
  ok(/await fpPbr\(id, set, g, ctx\.ua\); await gunOrm\(id, set, g, ctx\.ua\); await residency/.test(src('dist/fp-view.js')), 'pump: fpPbr before gunOrm and residency (before the first compile)'); }

// ── 3. the world model ──
{ const W = src('dist/weapon-models.js');
  ok(/aoMap: orm, aoMapIntensity: 1/.test(W), 'loadReal: the ORM\'s red is the AO (as your own gun), roughness green, metal blue');
  ok(/Array\.isArray\(own\[id\]\.at\) && own\[id\]\.at\.length === 3 \? \{ at: own\[id\]\.at \}/.test(W), 'loadRealWeapons: a manifest entry\'s own hand point (a swapped CS2 mesh) wins over CS2_FIT'); }

// ── 4. viewmodel_fov ──
{ const ctx = { practice: false }; WD.setViewmodelFov(68, false);
  ok(/"viewmodel_fov" = "68"/.test(C.runCommand('viewmodel_fov', ctx).lines[0]), 'viewmodel_fov prints the value, CS2\'s way', C.runCommand('viewmodel_fov', ctx).lines[0]);
  const v0 = WD.vmVfov(); ok(C.runCommand('viewmodel_fov 60', ctx).lines[0] === 'viewmodel_fov 60' && WD.VM_FOV.h === 60 && WD.vmVfov() < v0, 'viewmodel_fov 60: set, the view model\'s vertical angle narrower (applies at once: weapons.js fitHand each frame)', WD.vmVfov().toFixed(2));
  ok(C.runCommand('viewmodel_fov 90', ctx).lines[0] === 'viewmodel_fov 68' && C.runCommand('viewmodel_fov 10', ctx).lines[0] === 'viewmodel_fov 54', 'clamped to 54–68');
  ok(C.COMMANDS.includes('viewmodel_fov') && C.runCommand('viewmodel_fov 60', { practice: false }).lines?.length === 1, 'any match, not practice-only (your own view)');
  WD.setViewmodelFov(68, false); }

// ── 4b. CS2's casing models for the ejected shells (tools/import-cs2-casings.mjs, gd-gunfx.js) ──
{ const IC = await import('../tools/import-cs2-casings.mjs'), X = await import('../dist/gd-gunfx.js');
  // a 1 × 1 × 4 cm box lying along x, in metres: made z-long, centred, in HU
  const pos = [], idx = []; for (const x of [0, .04]) for (const y of [0, .01]) for (const z of [0, .01]) pos.push(x, y, z); idx.push(0, 1, 2, 1, 3, 2);
  const uv = new Float32Array(16).fill(.25), rec = IC.casingRecord({ pos: Float32Array.from(pos), nrm: null, uv, idx: Uint32Array.from(idx) }, { width: 2, height: 2, data: Uint8Array.from([200, 30, 30, 255, 0, 0, 0, 255, 0, 0, 0, 255, 0, 0, 0, 255]) });
  const zs = rec.pos.filter((_, i) => i % 3 === 2), xs = rec.pos.filter((_, i) => i % 3 === 0);
  ok(Math.abs(rec.len - 4 / 2.54) < .01 && Math.abs(Math.max(...zs) - 2 / 2.54) < .01 && Math.abs(Math.min(...zs) + 2 / 2.54) < .01 && Math.max(...xs) < .2, 'casingRecord: metres → Hammer units, the long axis made z, centred', rec.len);
  ok(rec.col.slice(0, 3).join() === '200,30,30' && rec.idx.length === 6, 'bakeColours: the colour picture at each vertex\'s UV (the shotgun hull\'s red, the brass)');
  ok(IC.bakeColours(null, 2, null).join() === '200,154,70,200,154,70', 'no picture: brass');
  const sc = new THREE.Scene(), fx = X.createGunFx(sc); X.setData({ muzzle: { m: [] }, shell: { r: { model: 'weapons/models/shared/shells/ak47/ak47_casing.vmdl', speedMin: [200, 0, 50], speedMax: [250, 0, 75], life: [3, 3], gravity: [0, 0, -600] } }, guns: { ak: { muzzle: 'm', shell: 'r' } } });
  fx.addCasings({ 'weapons/models/shared/shells/ak47/ak47_casing.vmdl': rec });
  const cm = fx.casings[0]; ok(fx.casings.length === 1 && cm.isInstancedMesh && cm.material.vertexColors && cm.geometry.attributes.color.count === 8 && cm.parent === sc && !cm.visible, 'addCasings: one instanced mesh per CS2 casing model, in the scene, hidden while none flies');
  const at = new THREE.Vector3(0, 10, 0), dir = new THREE.Vector3(0, 0, -1); fx.eject(at, dir, 'ak', 0); fx.update(1 / 60);
  const mtx = new THREE.Matrix4(); cm.getMatrixAt(0, mtx); const sz = new THREE.Vector3().setFromMatrixScale(mtx); fx.shells.getMatrixAt(0, mtx); const bz = new THREE.Vector3().setFromMatrixScale(mtx);
  ok(cm.visible && !fx.shells.visible && Math.abs(sz.x - 1) < 1e-6 && bz.length() === 0, 'an AK case flies as CS2\'s ak47_casing at its own size; the brass box is not drawn for it');
  X.setData(null); fx.eject(at, dir, 'pistol', 0); fx.update(1 / 60); ok(fx.shells.visible && cm.visible, 'without the import (built-in data: no model) the box again, beside the casing still flying');
  for (let i = 0; i < 400; i++) fx.update(1 / 60); ok(!cm.visible && !fx.shells.visible && fx.counts.shells === 0, 'every case gone after its life: nothing drawn'); }

// ── 5. the imported assets on this computer ──
{ const A = path.join(os.homedir(), 'Library', 'Application Support', 'Global Defensive', 'assets'), mf = path.join(A, 'manifest.json');
  if (!existsSync(mf)) console.log('SKIP the imported CS2 assets are not on this computer');
  else { const man = JSON.parse(readFileSync(mf, 'utf8')), W = man.models.weapons, P = man.models.fpPbr || {}, guns = Object.keys(T.ITEMS).filter(k => W[k]);
    const noOrm = guns.filter(k => !(W[k].maps || []).includes('orm')), noNor = guns.filter(k => !(W[k].maps || []).includes('normal'));
    ok(!noOrm.length && !noNor.length, 'every audited world model lists CS2\'s ORM and normal', noOrm.concat(noNor).join(' ') || guns.length + ' models');
    const KNOWN = new Set(), tiny = readdirSync(path.join(A, 'weapons')).filter(f => /-main-(base|orm|normal)\.jpg$/.test(f) && !KNOWN.has(f) && readFileSync(path.join(A, 'weapons', f)).length < 4096);   // (the R8's: its installed picture is not CS2's material's layout — left alone, an open issue)
    ok(!tiny.length, 'no one-colour placeholder pictures left among the world models\' maps (each under 4 KB was one; the R8\'s too since the review)', tiny.join(' '));
    const sets = Object.keys(T.ITEMS).filter(k => existsSync(path.join(A, 'fp', `cs2_${k}.glb`))), miss = sets.filter(k => { const m = T.glbWeaponMaps(readFileSync(path.join(A, 'fp', `cs2_${k}.glb`))), e = P[k]; return !((m.mr || e?.orm || (W[k]?.maps || []).includes('orm')) && (m.normal || e?.normal)) || (e && e.len !== m.color.bytes.length); });
    ok(!miss.length, 'every audited first-person set has (or is given) an ORM and a normal map, for its own picture', miss.join(' ') || sets.length + ' sets');
    ok(W.pistol?.from?.startsWith('CS2:') && Array.isArray(W.pistol.at) && W.pistol.tris < 20000, 'the Glock-18 on the ground and in other hands is CS2\'s own mesh', `${W.pistol?.tris} tris`);
    { // (review) every world gun's picture fits its own UVs (seamFit on the .bin, as loaded: V flipped) — the R8's did not (1.03) until CS2's own colour went on it
      const { execFileSync } = await import('node:child_process'), { readPng } = await import('../tools/cs2-blood/png.mjs'), tmp = path.join(os.tmpdir(), `gd-seam-${process.pid}.png`), bad = [], rows = [];
      for (const id of Object.keys(W).filter(k => !/^knife|^kit$|^c4$/.test(k) && existsSync(path.join(A, 'weapons', `${k}.bin`)) && existsSync(path.join(A, 'weapons', `${k}-main-base.jpg`)))) {
        const b = readFileSync(path.join(A, 'weapons', `${id}.bin`)); execFileSync('/usr/bin/sips', ['-s', 'format', 'png', '-z', '512', '512', path.join(A, 'weapons', `${id}-main-base.jpg`), '--out', tmp], { stdio: 'pipe' });
        const r = T.seamFit(T.binPos(b), T.binUv(b), null, readPng(readFileSync(tmp)), true); rows.push(`${id} ${r.toFixed(2)}`); if (!(r < T.SEAM_FIT)) bad.push(`${id} ${r.toFixed(2)}`); }
      try { (await import('node:fs')).rmSync(tmp, { force: true }); } catch {}
      ok(!bad.length && rows.length > 30, `every imported world gun's picture fits its UVs (seam / random < ${T.SEAM_FIT}; the knives' two-tone pictures are not measurable this way)`, bad.join(' ') || rows.length + ' guns, worst ' + rows.sort((a, b) => +b.split(' ')[1] - +a.split(' ')[1])[0]);
      ok(P.revolver?.color === 'weapons/revolver-main-base.jpg' && P.revolver?.normal && P.revolver?.orm && W.revolver?.pbr?.includes('weapon_pist_revolver'), 'the R8 in your hands and on the ground: CS2\'s weapon_pist_revolver colour, ORM and normal', JSON.stringify(P.revolver)); }
    const cf = man.models.gunfx?.casings && path.join(A, man.models.gunfx.casings), cj = cf && existsSync(cf) ? JSON.parse(readFileSync(cf, 'utf8')) : null;
    ok(cj && ['glock_casing', 'ak47_casing', 'xm1014_casing'].every(k => Object.keys(cj.models).some(m => m.includes(k))), 'CS2\'s three casing models are imported (gunfx/casings.json)', cj ? Object.values(cj.models).map(m => m.idx.length / 3 + ' tris').join(' / ') : 'none'); } }

console.log(`\n${n - bad}/${n} passed`); if (bad) process.exit(1);
