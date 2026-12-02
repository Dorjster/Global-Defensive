// CS2 finishes' pictures (skin-textures.js, PLAN §5.4 / §5.6): looked up in the host's manifest (guns 'cs2:<kit>', knives
// 'cs2k:<family>' per knife model), nothing only prefetched fetched or uploaded while a round is live (the gate) but
// your own hand's at once and a shown gun's trickled, one texture to the GPU
// per frame, one pair per (model, finish, tier) shared by everyone, the mrw picture kept as data (no colour space),
// the budget evicting only pictures nobody shows, and a material switching to the CS2 bake (mode 3) only once its
// pictures are on the GPU — the gun's own look until then (its built-in stand-in when they cannot load); a gun on
// screen trickling in mid-round. Node, a fake manifest and loader (no user-assets needed).
//   node tests/gd-skin-textures.mjs
import * as THREE from '../dist/three.module.js';
import * as T from '../dist/skin-textures.js';
import { applySkin, prepareSkins, skinObject, unskinObject, prepareModel } from '../dist/skin-render.js';
let ok = 0, bad = 0; const check = (name, c, d = '') => { if (c) ok++; else bad++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + d : '')); };
const tick = (ms = 30) => new Promise(r => setTimeout(r, ms));
const MAN = { version: 1, made: 'test-1', res: 1024, shared: {}, base: {},
  weapons: { ak: { model: 'cs2_ak', uv: 0, len: 37, finishes: { cu_ak47_cobra: { name: 'Line', style: 7, wear: [.1, .7], paint: 'ak/a_paint.jpg', mrw: 'ak/a_mrw.png', fbId: 'redline' }, 'cu_p90-x': { paint: 'ak/b_paint.jpg', mrw: 'ak/b_mrw.png', fbId: 'hex' }, cu_z: { paint: 'ak/c_paint.jpg', mrw: 'ak/c_mrw.png', fbId: 'hex' }, cu_w: { paint: 'ak/d_paint.jpg', mrw: 'ak/d_mrw.png', fbId: 'hex' } } } },
  knives: { aa_fade: { name: 'F', style: 6, wear: [0, .08], fbId: 'fade', models: { karambit: { kit: 'aa_fade', paint: 'karambit/f_paint.jpg', mrw: 'karambit/f_mrw.png' } } } } };
const fetched = [], uploads = []; let size = 512;
T.resetSkinTextures(); T.setSkinLoader((url, o) => { fetched.push({ url, ...o }); return Promise.resolve({ width: o.size, height: o.size, close() {} }); }, '/s/');
T.setSkinRenderer({ initTexture: t => uploads.push(t) }); let live = true; T.setSkinGate(() => !live);
await T.loadSkinManifest(false, MAN);
check('manifest lookups: a gun kit on its gun, a knife family on a knife model; none elsewhere (built-in stand-in)', !!T.finishFiles('ak', 'cs2:cu_ak47_cobra') && !!T.finishFiles('karambit', 'cs2k:aa_fade') && !T.finishFiles('m9', 'cs2k:aa_fade') && !T.finishFiles('m4', 'cs2:cu_ak47_cobra') && !!T.finishFiles('ak', 'cs2:cu_p90-x'));
check('the manifest\'s stand-in (fbId) when a skin carries none', T.fbOf('cs2k:aa_fade') === 'fade' && T.fbOf('cs2:cu_ak47_cobra') === 'redline');
// another player's AK skinned mid-round (tier 'tp'): the gun's own look until its pictures are in (never the stand-in:
// a different finish), then a trickle — one pair fetched, one texture per TRICKLE_UP — so a guest sees the host's finish
// on a deathmatch map with no quiet moment (1.9.2); a pair only prefetched (nobody shows it) waits for the gate
T.prefetchSkins([{ model: 'ak', finish: 'cs2:cu_ak47_cobra', tier: 'tp' }]);
const other = prepareModel((() => { const r = new THREE.Group(); r.add(new THREE.Mesh(new THREE.BoxGeometry(.2, .3, 3), new THREE.MeshStandardMaterial({ map: new THREE.Texture() }))); return r; })(), { model: 'ak', uv: 'cs2flip', tier: 'tp' });
skinObject(other, { finish: 'cs2:cu_p90-x', wear: .1, seed: 1 }); const UO = other.children[0].material.userData.skinU, mode0 = UO.uSkMode.value, pearl0 = UO.uSkPearl.value;
const eo = T.texEntry('ak', 'cs2:cu_p90-x', 'tp'), upAt = []; { const r0 = { initTexture: t => { uploads.push(t); upAt.push(performance.now()); } }; T.setSkinRenderer(r0); }
for (let i = 0; i < 60 && eo.state !== 'ready'; i++) await tick(20);
check('live round: another player\'s CS2 finish, on screen — the gun\'s own look meanwhile (mode 0, no pearl), never its built-in stand-in', mode0 === 0 && pearl0 === 0, `mode ${mode0}`);
check('…then trickled in, the gate shut: its pair fetched at 512, one texture per TRICKLE_UP, shown (mode 3)', eo.state === 'ready' && UO.uSkMode.value === 3 && live && fetched.length === 2 && fetched.every(f => /ak\/b_/.test(f.url) && f.size === 512) && upAt.length === 2 && upAt[1] - upAt[0] >= T.TRICKLE_UP - 5, `state ${eo.state} mode ${UO.uSkMode.value} fetched ${fetched.length} gap ${(upAt[1] - upAt[0]) | 0}`);
check('…a pair only prefetched (nobody shows it) still waits for a quiet moment', T.texEntry('ak', 'cs2:cu_ak47_cobra', 'tp').state === 'queued' && !fetched.some(f => /ak\/a_/.test(f.url)));
T.setSkinRenderer({ initTexture: t => uploads.push(t) }); fetched.length = 0; uploads.length = 0;
// your own knife skinned mid-round (tier 'fp'): loaded at once, the gate shut (1.9.2: on a deathmatch map, alive, the gate
// never opened — the finish you equipped stayed its stand-in until you died)
const knife = new THREE.MeshStandardMaterial({ map: new THREE.Texture() }); prepareSkins([knife], { model: 'karambit', uv: 'cs2', tier: 'fp', M: new THREE.Matrix4() });
applySkin([knife], { finish: 'cs2k:aa_fade', wear: .02, seed: 1 }, false); const U = knife.userData.skinU;
check('…until its pictures are in, your own knife draws its own look (mode 0), not the stand-in', U.uSkMode.value === 0, `mode ${U.uSkMode.value}`);
for (let i = 0; i < 20 && fetched.length < 2; i++) await tick(10);
check('live round: your own hand\'s pictures fetched at once at the tier\'s size (your own view 1024), the mrw as data; the prefetched pair not', fetched.length === 2 && fetched.every(f => f.size === 1024 && /karambit/.test(f.url)) && fetched.find(f => /mrw/.test(f.url))?.data === true && fetched.find(f => /paint/.test(f.url))?.data === false && fetched[0].url.includes('?m=test-1'), JSON.stringify(fetched.map(f => [f.url, f.size, f.data])));
await tick(5); const e = T.texEntry('karambit', 'cs2k:aa_fade', 'fp'); let perFrame = []; for (let i = 0; i < 6 && e.state !== 'ready'; i++) { const n = uploads.length; T.pumpSkinTextures(); perFrame.push(uploads.length - n); }
for (let i = 0; i < 10 && e.state !== 'ready'; i++) await tick(20);
check('one texture to the GPU per frame (paint, then mrw), the gate still shut (your own hand only)', perFrame.every(n => n <= 1) && uploads.length === 2 && live, perFrame.join(','));
check('…the paint sRGB, the mrw no colour space, repeat wrap, flipY off (glTF UVs)', e.paint.colorSpace === THREE.SRGBColorSpace && e.mrw.colorSpace === THREE.NoColorSpace && e.paint.wrapS === THREE.RepeatWrapping && !e.paint.flipY);
check('pictures in: the knife switches to the CS2 bake (mode 3), its pictures bound, the vertex-colour mask off (the bake has the black handle), the skin\'s wear as given', U.uSkMode.value === 3 && U.uSkPaint.value === e.paint && U.uSkMRW.value === e.mrw && U.uSkinVC.value === 0 && U.uSkWear.value === .02, `mode ${U.uSkMode.value}`);
live = false; T.setSkinGate(() => !live); { const ep = T.texEntry('ak', 'cs2:cu_ak47_cobra', 'tp'); for (let i = 0; i < 40 && ep.state !== 'ready'; i++) await tick(20);
  check('freeze time: the prefetched finish fetched (512, third person) and uploaded', ep.state === 'ready' && fetched.filter(f => /ak\/a_/.test(f.url)).length === 2 && fetched.filter(f => /ak\/a_/.test(f.url)).every(f => f.size === 512), `state ${ep.state}`); unskinObject(other); }
// a finish whose pictures cannot load: its built-in stand-in (mode 2), not the plain gun for good
{ const bad0 = T.texEntry('ak', 'cs2:cu_ak47_cobra', 'fp'); T.setSkinLoader(() => Promise.reject(Error('404'))); const w = console.warn; console.warn = () => {};
  const mm = new THREE.MeshStandardMaterial({ map: new THREE.Texture() }); prepareSkins([mm], { model: 'ak', uv: 'cs2', tier: 'fp', M: new THREE.Matrix4() }); applySkin([mm], { finish: 'cs2:cu_ak47_cobra', fb: 'redline', wear: .1, seed: 1 });
  for (let i = 0; i < 20 && bad0.state !== 'failed'; i++) await tick(10); console.warn = w;
  const ep5 = T.texEntry('ak', 'cs2:cu_ak47_cobra', 'tp'), Um = mm.userData.skinU;   // (1.9.4: its 512 is in — drawn instead of the stand-in)
  check('pictures failed, the same finish\'s 512 in: that pair drawn (mode 3), not the stand-in', bad0.state === 'failed' && ep5.state === 'ready' && Um.uSkMode.value === 3 && Um.uSkPaint.value === ep5.paint, `state ${bad0.state} mode ${Um.uSkMode.value}`); applySkin([mm], null);
  check('…put away: the 512 it borrowed released', ep5.refs === 0, `refs ${ep5.refs}`); }
{ const bad1 = T.texEntry('ak', 'cs2:cu_z', 'fp'), w = console.warn; console.warn = () => {};
  const mm = new THREE.MeshStandardMaterial({ map: new THREE.Texture() }); prepareSkins([mm], { model: 'ak', uv: 'cs2', tier: 'fp', M: new THREE.Matrix4() }); applySkin([mm], { finish: 'cs2:cu_z', fb: 'redline', wear: .1, seed: 1 });
  for (let i = 0; i < 20 && bad1.state !== 'failed'; i++) await tick(10); console.warn = w;
  check('pictures failed, no other size of it in: its built-in stand-in (mode 2), not the plain gun for good', bad1.state === 'failed' && mm.userData.skinU.uSkMode.value === 2, `state ${bad1.state} mode ${mm.userData.skinU.uSkMode.value}`); applySkin([mm], null);
  T.setSkinLoader((url, o) => { fetched.push({ url, ...o }); return Promise.resolve({ width: o.size, height: o.size, close() {} }); }); }
// shared by every holder at a tier; refcounts
const g = prepareModel((() => { const r = new THREE.Group(); r.add(new THREE.Mesh(new THREE.BoxGeometry(.2, .3, 3), Object.assign(new THREE.MeshStandardMaterial({ map: new THREE.Texture() }), { userData: { shared: true } }))); return r; })(), { model: 'ak', uv: 'cs2flip', tier: 'tp' });
const holders = Array.from({ length: 10 }, () => g.clone()), red = { finish: 'cs2:cu_ak47_cobra', fb: 'redline', wear: .3, seed: 1 };
for (const h of holders) skinObject(h, red); for (let i = 0; i < 40 && T.texEntry('ak', 'cs2:cu_ak47_cobra', 'tp').state !== 'ready'; i++) await tick(20);
const eA = T.texEntry('ak', 'cs2:cu_ak47_cobra', 'tp'), mat = holders[0].children[0].material, UA = mat.userData.skinU;
check('ten players with the same AK finish: one pair of textures at 512 (third person), one shared material, the .bin\'s flipped V', eA.state === 'ready' && eA.refs === 1 && holders.every(h => h.children[0].material === mat) && UA.uSkMode.value === 3 && UA.uSkFlip.value === 1 && fetched.filter(f => /ak\/a_/.test(f.url)).every(f => f.size === 512), `refs ${eA.refs} state ${eA.state}`);
for (const h of holders) unskinObject(h); check('all put away: the pair unreferenced (kept for reuse until the budget needs the room)', eA.refs === 0 && eA.state === 'ready');
// budget: never frees a referenced pair; never while live
const st0 = T.skinTexStats(); live = true; T.setSkinGate(() => !live); check('eviction never runs in a live round', T.evict(0) === 0 && T.skinTexStats().ready === st0.ready);
live = false; T.setSkinGate(() => !live); const n = T.evict(0); const st1 = T.skinTexStats();
check('over budget between rounds: the unreferenced pairs freed (two AK finishes), the knife you hold kept', n === 2 && e.state === 'ready' && e.refs === 1 && st1.ready === 1, `evicted ${n}, ready ${st1.ready}`);
// the knife put down (skin off): its reference released
applySkin([knife], null, false); check('skin off: the knife\'s reference released, back to its own look', e.refs === 0 && U.uSkinOn.value === 0 && U.uSkPaint.value.image?.width === 1);
check('memory accounted (RGBA + mips) and within the 128 MiB budget', st0.bytes > 0 && st0.bytes <= T.SKIN_BUDGET && T.SKIN_BUDGET === 128 * 1024 * 1024, `${(st0.bytes / 1048576).toFixed(1)} MiB`);
// no manifest (CI, a host without the import): nothing at all to fetch
T.resetSkinTextures(); await T.loadSkinManifest(false, null); check('no manifest: no entries, CS2 finishes fall back (texEntry null)', T.texEntry('ak', 'cs2:cu_ak47_cobra') === null && T.skinManifest() === null);
// (3b) an --fp2k bake (paint2k / mrw2k) at 2048 in your own view where the preset's first-person cap reaches it; 1024 on Low
{ const P = await import('../dist/gd-preset.js'), M2 = JSON.parse(JSON.stringify(MAN)); Object.assign(M2.knives.aa_fade.models.karambit, { paint2k: 'karambit/f_paint2k.jpg', mrw2k: 'karambit/f_mrw2k.png' });
  const run = async preset => { T.resetSkinTextures(); fetched.length = 0; P.setGdPresetNow(preset, true); T.setSkinGate(() => true); await T.loadSkinManifest(false, M2); T.texEntry('karambit', 'cs2k:aa_fade', 'fp'); T.acquire?.(T.texEntry('karambit', 'cs2k:aa_fade', 'fp')); T.want?.(T.texEntry('karambit', 'cs2k:aa_fade', 'fp'));
    for (let i = 0; i < 20 && fetched.length < 2; i++) await tick(10); return fetched.map(f => [f.url.replace(/\?.*/, ''), f.size]); };
  const hi = await run('High'), lo = await run('Low'); P.setGdPresetNow('Medium', false);
  check('your own knife\'s --fp2k bake: 2048 on High (its paint2k / mrw2k), 1024 files on Low', hi.length === 2 && hi.every(([u, s]) => /2k\./.test(u) && s === 2048) && lo.length === 2 && lo.every(([u, s]) => !/2k\./.test(u) && s <= 1024), JSON.stringify(hi) + ' · ' + JSON.stringify(lo)); }
// (1.9.3) the gate shut, a decoded pair only prefetched in the upload queue (nobody shows it): the pump idles on a 250 ms
// timer, not every ~2 frames (a past nextUpT used to give 16 ms, two closures each wake)
{ T.resetSkinTextures(); fetched.length = 0; T.setSkinLoader((url, o) => { fetched.push({ url, ...o }); return Promise.resolve({ width: o.size, height: o.size, close() {} }); }, '/s/');
  T.setSkinGate(() => false, () => true); await T.loadSkinManifest(false, MAN); T.prefetchSkins([{ model: 'ak', finish: 'cs2:cu_ak47_cobra', tier: 'tp' }]);
  const ep = T.texEntry('ak', 'cs2:cu_ak47_cobra', 'tp'); for (let i = 0; i < 20 && ep.state !== 'decoded'; i++) await tick(10); await tick(300);
  const st = globalThis.setTimeout; let wakes = 0; globalThis.setTimeout = (f, ms, ...a) => { wakes++; return st(f, ms, ...a); }; await new Promise(r => st(r, 1000)); globalThis.setTimeout = st;
  check('the gate shut, only a prefetched pair decoded: the upload pump idles (≤ 10 timers a second, not ~60), nothing uploaded', ep.state === 'decoded' && wakes <= 10, `state ${ep.state} · ${wakes} timers in 1 s`);
  T.setSkinGate(() => true); for (let i = 0; i < 40 && ep.state !== 'ready'; i++) await tick(20); check('…the gate open: it goes up', ep.state === 'ready', ep.state); T.resetSkinTextures(); }
// (1.9.4) previews ('pv', 128): every picked finish of a gun nobody holds, in the fight too (the trickle, the latest picked
// first) — a gun bought mid-round wears its finish from its first frame (the 128 meanwhile), then its own 512
{ T.resetSkinTextures(); fetched.length = 0; const ok0 = (url, o) => { fetched.push({ url, ...o }); return Promise.resolve({ width: o.size, height: o.size, close() {} }); }; T.setSkinLoader(ok0, '/s/');
  T.setSkinGate(() => false); await T.loadSkinManifest(false, MAN);
  T.prefetchSkins([{ model: 'ak', finish: 'cs2:cu_ak47_cobra', tier: 'pv' }, { model: 'ak', finish: 'cs2:cu_z', tier: 'pv' }]);
  const pz = T.texEntry('ak', 'cs2:cu_z', 'pv'), pa = T.texEntry('ak', 'cs2:cu_ak47_cobra', 'pv'); for (let i = 0; i < 100 && pz.state !== 'ready'; i++) await tick(20);
  check('in the fight (the gate shut): a picked finish\'s preview trickles in at 128, the latest picked first', pz.state === 'ready' && fetched.length >= 2 && fetched.slice(0, 2).every(f => /ak\/c_/.test(f.url) && f.size === 128), `${pz.state} ${fetched.slice(0, 2).map(f => f.url + '@' + f.size)}`);
  const gun = prepareModel((() => { const r = new THREE.Group(); r.add(new THREE.Mesh(new THREE.BoxGeometry(.2, .3, 3), new THREE.MeshStandardMaterial({ map: new THREE.Texture() }))); return r; })(), { model: 'ak', uv: 'cs2flip', tier: 'tp' });
  skinObject(gun, { finish: 'cs2:cu_z', wear: .1, seed: 1 }); const Ug = gun.children[0].material.userData.skinU, m0 = Ug.uSkMode.value, p0 = Ug.uSkPaint.value, t512 = T.texEntry('ak', 'cs2:cu_z', 'tp');
  check('…the gun bought: from its first frame its finish from the preview (mode 3), not its plain look; its 512 asked for', m0 === 3 && p0 === pz.paint && pz.refs === 1 && t512.state !== 'idle', `mode ${m0} refs ${pz.refs} 512 ${t512.state}`);
  for (let i = 0; i < 100 && t512.state !== 'ready'; i++) await tick(20);
  check('…then its own 512 (still mode 3), the preview released', t512.state === 'ready' && Ug.uSkMode.value === 3 && Ug.uSkPaint.value === t512.paint && pz.refs === 0, `512 ${t512.state} mode ${Ug.uSkMode.value} pv refs ${pz.refs}`); unskinObject(gun);
  // a gun already drawn plain (its 512 slow): the preview, in first, is drawn from then on
  T.setSkinGate(() => true); T.setSkinLoader((url, o) => /d_/.test(url) && o.size === 512 ? new Promise(r => setTimeout(() => r(ok0(url, o)), 400)) : ok0(url, o));
  const g2 = prepareModel((() => { const r = new THREE.Group(); r.add(new THREE.Mesh(new THREE.BoxGeometry(.2, .3, 3), new THREE.MeshStandardMaterial({ map: new THREE.Texture() }))); return r; })(), { model: 'ak', uv: 'cs2flip', tier: 'tp' });
  skinObject(g2, { finish: 'cs2:cu_w', wear: .1, seed: 1 }); const U2 = g2.children[0].material.userData.skinU, m20 = U2.uSkMode.value; T.prefetchSkins([{ model: 'ak', finish: 'cs2:cu_w', tier: 'pv' }]);
  const pw = T.texEntry('ak', 'cs2:cu_w', 'pv'), w512 = T.texEntry('ak', 'cs2:cu_w', 'tp'); for (let i = 0; i < 50 && pw.state !== 'ready'; i++) await tick(10); const m21 = U2.uSkMode.value, early = w512.state !== 'ready';
  for (let i = 0; i < 60 && w512.state !== 'ready'; i++) await tick(20);
  check('…a gun drawn plain while nothing was in: its preview drawn the moment it is in, then its 512', m20 === 0 && early && m21 === 3 && U2.uSkMode.value === 3 && U2.uSkPaint.value === w512.paint, `before ${m20} preview ${m21} (512 ${early ? 'not yet' : 'already'}) after ${U2.uSkMode.value}`); unskinObject(g2);
  T.setSkinLoader(ok0); T.resetSkinTextures(); }
// 1.9.4, a finish's relief (CS2's engraved finishes bring a normal map: manifest finish.nrm): your own gun (tier 'fp')
// loads it as a third picture and draws it in place of the gun's own normal map while that finish is on; another
// player's gun (tier 'tp') and a finish without one load two pictures, as before, and keep their normal map.
{ T.resetSkinTextures(); T.setSkinGate(() => true); fetched.length = 0;
  await T.loadSkinManifest(false, { ...MAN, made: 'test-relief', weapons: { sniper: { model: 'cs2_sniper', uv: 0, len: 53, finishes: {
    relief: { style: 9, paint: 'sniper/r_paint.jpg', mrw: 'sniper/r_mrw.png', nrm: 'sniper/r_nrm.jpg', relief: 'replace' }, flat: { style: 7, paint: 'sniper/f_paint.jpg', mrw: 'sniper/f_mrw.png' } } } } });
  const mk = tier => { const own = new THREE.Texture(), r = new THREE.Group(); r.add(new THREE.Mesh(new THREE.BoxGeometry(.2, .3, 3), new THREE.MeshStandardMaterial({ map: new THREE.Texture(), normalMap: own }))); prepareModel(r, { model: 'sniper', uv: 'cs2', tier }); return { r, own, get m() { return r.children[0].material; } }; };
  const mine = mk('fp'), theirs = mk('tp'), bare = (() => { const r = new THREE.Group(); r.add(new THREE.Mesh(new THREE.BoxGeometry(.2, .3, 3), new THREE.MeshStandardMaterial({ map: new THREE.Texture() }))); prepareModel(r, { model: 'sniper', uv: 'cs2', tier: 'fp' }); return r; })();
  const wait = async e => { for (let i = 0; i < 80 && e.state !== 'ready'; i++) await tick(20); };
  skinObject(mine.r, { finish: 'cs2:relief', wear: 0, seed: 1 }); skinObject(theirs.r, { finish: 'cs2:relief', wear: 0, seed: 1 }); skinObject(bare, { finish: 'cs2:relief', wear: 0, seed: 1 });
  const ef = T.texEntry('sniper', 'cs2:relief', 'fp'), et = T.texEntry('sniper', 'cs2:relief', 'tp'); await wait(ef); await wait(et);
  check('a finish with relief: your own gun fetches its normal map as a third picture (data, not colour-managed); another player\'s gun fetches two', ef.state === 'ready' && !!ef.nrm && et.state === 'ready' && !et.nrm && fetched.filter(f => /r_nrm\.jpg/.test(f.url)).length === 1 && fetched.find(f => /r_nrm\.jpg/.test(f.url)).data === true, `fp ${ef.state} nrm ${!!ef.nrm} · tp ${et.state} nrm ${!!et.nrm} · ${fetched.filter(f => /r_nrm/.test(f.url)).length} relief fetches`);
  check('…and draws it in place of the gun\'s own normal map (the same sampler: no new program); the other player\'s gun and a material without a normal map keep theirs', mine.m.normalMap === ef.nrm && theirs.m.normalMap === theirs.own && !bare.children[0].material.normalMap);
  skinObject(mine.r, { finish: 'cs2:flat', wear: 0, seed: 1 }); await wait(T.texEntry('sniper', 'cs2:flat', 'fp'));
  check('a finish without relief after it: the gun\'s own normal map is back, and no relief was fetched for it', mine.m.normalMap === mine.own && !fetched.some(f => /f_nrm/.test(f.url)) && !T.texEntry('sniper', 'cs2:flat', 'fp').nrm);
  skinObject(mine.r, { finish: 'cs2:relief', wear: 0, seed: 1 }); await tick(60); const on = mine.m.normalMap === ef.nrm; unskinObject(mine.r); await tick(20);
  check('the relief finish again, then no skin: on, then the gun\'s own normal map', on && mine.m.normalMap === mine.own); T.resetSkinTextures(); }
console.log(`${bad ? 'FAIL' : 'PASS'}: skin textures · ${ok} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
