// 1.9.5 · Map atmosphere: every CS2 map is drawn with its OWN CS2 atmosphere — there is no "Rich (Ancient's look on
// every map)" any more (the owner: "remove the 'Rich as Ancient' option"). b12's Rich laid Ancient's haze profile, tone
// curve, exposure range, bloom and a CPU-built colour table over the other seven maps and was the default; this file
// checked it. Now it checks that it is gone and that what is drawn is the map's own import:
//  · the fog uniforms are exactly the map's own env_gradient_fog / env_cubemap_fog (fogUniforms), whatever
//    preferences.mapAtmo holds ('rich' saved by 1.9.4, 'cs2', nonsense, nothing) — a saved 'rich' loads without error;
//  · a prepared look takes its own curve, exposure, colour table, exposure range and bloom (Mirage's SCREEN bloom on
//    Mirage, not Ancient's ADD bloom; no 'cs2-rich-lut' table), and Ancient's import is never read for another map;
//  · the settings event changes nothing of the map in play (no fog or grade switch, no exposure restart);
//  · the Settings page has no Map atmosphere choice; the Rich code (its constants, tables and listeners) is not in dist/.
//   node tests/gd-map-atmo.mjs
import { readFileSync, readdirSync } from 'node:fs';
let n = 0, bad = 0; const ok = (c, name, d = '') => { n++; if (!c) bad++; if (!c || process.argv.includes('-v')) console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + d : '')); };
const src = f => readFileSync(new URL('../dist/' + f, import.meta.url), 'utf8');
if (!globalThis.dispatchEvent) { const et = new EventTarget(); globalThis.addEventListener = et.addEventListener.bind(et); globalThis.dispatchEvent = et.dispatchEvent.bind(et); }   // (the page's window events)
// (a 1.9.4 computer: Rich was the default and could be saved — the preferences are read as the modules load)
const store = new Map([['infra-player-preferences', JSON.stringify({ mapAtmo: 'rich' })]]);
globalThis.localStorage ??= { getItem: k => store.get(k) ?? null, setItem: (k, v) => { store.set(k, String(v)); }, removeItem: k => { store.delete(k); } };
let C = null, loadErr = ''; try { C = await import('../dist/cs2-render.js'); } catch (e) { loadErr = e?.message || String(e); }
ok(!!C, 'the map renderer loads with a saved preference mapAtmo: "rich"', loadErr); if (!C) { console.log(`${n - bad}/${n} map atmosphere checks passed`); process.exit(1); }
const B = C.BAKED, hm = { U: 2.54 / 16.5, zLow: -178 };
const snap = () => ({ G: B.uFogG.value.toArray(), GH: B.uFogGH.value.toArray(), Gc: B.uFogGc.value.toArray(), C: B.uFogC.value.toArray(), CH: B.uFogCH.value.toArray(), Cc: B.uFogCc.value.toArray(), on: B.uFogOn.value });
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
// Ancient's and Mirage's CS2 fog (FILES: export/<id>/ents.txt, as tools/import-cs2-look.mjs writes them)
const ancient = { gradient: { start: 1, end: 4000, maxopacity: .4, color: [197, 204, 217], strength: 1, falloff: 1.4, heightfog: true, heightstart: -200, heightend: 600, vertical: 1.5 }, cubemap: { start: 200, end: 6000, maxopacity: 1, falloff: 1.5, heightfog: false, heightstart: 1, heightend: 1000, vertical: .7, source: '2' } };
const mirage = { cubemap: { start: 384, end: 8000, maxopacity: 1, falloff: 1.6, heightfog: true, heightstart: -500, heightend: 5000, vertical: 1, source: '1' } }, mirageSky = [.8423, .8239, .7811];

// 1. the Rich code is gone from the game: no export, no constant, no setting, no listener on the setting
{ const gone = ['ANCIENT_ATMO', 'mapAtmoOf', 'richHaze', 'atmoFog', 'RICH', 'richKey', 'richExposure', 'richLutData', 'richGradeOf', 'mapGrade', 'mapFog', 'toneOf', 'ownExposure'];
  ok(gone.every(k => !(k in C)), 'cs2-render.js exports none of the Rich path', gone.filter(k => k in C).join(' '));
  const RE = /mapAtmo|ANCIENT_ATMO|richHaze|richGrade|richLut|cs2-rich-lut|\bRICH\b|atmoFog/, code = f => src(f).replace(/^\s*\/\/.*$/gm, '');   // (whole-line comments aside: the note that says it is gone)
  const files = readdirSync(new URL('../dist/', import.meta.url)).filter(f => f.endsWith('.js') && !f.startsWith('three.')), hit = files.filter(f => RE.test(code(f)));
  ok(files.length > 50 && hit.length === 0, 'no module of the game names the Rich path or its setting (code, not the note that it is gone)', hit.join(' '));
  ok(!/mapAtmo|Map atmosphere|Rich \(/.test(src('gd-menu.js')), 'Settings → Video has no Map atmosphere choice');
  ok(!/models\?\.maps\?\.ancient/.test(src('cs2-render.js')), 'another map never loads Ancient\'s colour table or post data'); }
// 2. the fog drawn is the map's own: Mirage only its cube-map fog (no gradient), Ancient its two — the numbers of the import
{ const r = C.fogUniforms(mirage, hm, mirageSky), a = snap();
  ok(!r.gradient && r.cubemap && a.G[3] === 0 && a.on === 1, 'Mirage: only its own cube-map fog, no gradient fog');
  ok(Math.abs(a.C[0] - 384 * hm.U) < 1e-4 && Math.abs(1 / a.C[1] - (8000 - 384) * hm.U) < 1e-2 && Math.abs(a.C[2] - 1.6) < 1e-6 && a.C[3] === 1 && a.CH[3] === 1, 'its numbers are CS2\'s (384 → 8000, falloff 1.6, opacity 1, its height band)', a.C.map(v => +v.toFixed(3)).join(' '));
  const q = C.fogUniforms(ancient, hm, null), b = snap();
  ok(q.gradient && q.cubemap && Math.abs(b.G[3] - .4) < 1e-6 && Math.abs(b.G[2] - 1.4) < 1e-6 && Math.abs(b.C[0] - 200 * hm.U) < 1e-4 && Math.abs(1 / b.C[1] - 5800 * hm.U) < 1e-2, 'Ancient: its own gradient (opacity 0.4, falloff 1.4) and cube-map fog (200 → 6000)');
  C.fogUniforms(null, hm, mirageSky); ok(B.uFogOn.value === 0, 'no fog in look.json: none'); }
// 3. a prepared look (no renderer) takes its own grade and fog whatever the saved setting says, and the settings event
//    changes nothing of it
{ const THREE = await import('../dist/three.module.js'), X = await import('../dist/gd-exposure.js');
  const lutT = () => { const d = new Uint8Array(32 ** 3 * 4).fill(128); return new THREE.Data3DTexture(d, 32, 32, 32); };
  const bloomS = { m_blendMode: 'BLOOM_BLEND_SCREEN', m_flScreenBloomStrength: .1261, m_flBloomStrength: 0, m_flBloomThreshold: 1.055, m_flBloomThresholdWidth: 1.661 };
  const light = () => ({ tex: new THREE.Texture(), post: { exposure: [.8, 1], bias: 0, curve: [0, .001, .001, 1, 1, 1, 1.5], use: 1 }, lutTex: lutT(), fog: mirage, sky: { horizon: mirageSky }, skyTex: new THREE.Texture(),
    look: { volume: { minexposure: .8, maxexposure: 1, exposurespeedup: 1, exposurespeeddown: 1 }, tone: { m_flExposureBias: 0 }, bloom: bloomS },
    ancient: { post: { exposure: [1, 1.7], bias: 0, curve: [.1499, .5012, .0999, .1999, .02, .2999, 4], use: 1.7 }, look: { volume: { minexposure: 1, maxexposure: 1.7 }, bloom: { m_blendMode: 'BLOOM_BLEND_ADD', m_flBloomStrength: .163 } }, lut: lutT() } });   // (what 1.9.4's loader handed over for Rich: must be ignored)
  const g = () => ({ A: B.uCurveA.value.toArray(), Bv: B.uCurveB.value.toArray(), lut: B.uLut.value, lo: X.GD_LOOK.lo, hi: X.GD_LOOK.hi, use: X.GD_LOOK.use, key: X.GD_LOOK.key, bloom: X.GD_LOOK.bloom, fog: snap() });
  for (const pref of [{ mapAtmo: 'rich' }, { mapAtmo: 'cs2' }, { mapAtmo: 42 }, {}]) {
    store.set('infra-player-preferences', JSON.stringify(pref)); let err = ''; const Lm = light(); try { C.__prepareLook('mirage', { scene: new THREE.Group() }, Lm); } catch (e) { err = e?.message || String(e); }
    const r = g(), tag = 'saved mapAtmo ' + JSON.stringify(pref.mapAtmo) + ': ';
    ok(!err, tag + 'the look is prepared without error', err);
    ok(r.A[0] === 0 && r.Bv[2] === 1.5 && r.Bv[3] === 1 && r.lut === Lm.lutTex && r.lut?.name !== 'cs2-rich-lut', tag + 'Mirage\'s own curve (white 1.5), exposure 1 and colour table', r.Bv.join(' '));
    ok(r.lo === .8 && r.hi === 1 && r.use === 1 && Math.abs(r.key - X.EXPOSURE_KEY_FIT.mirage) < 1e-12 && r.bloom?.screen && Math.abs(r.bloom.strength - .1261) < 1e-9, tag + 'its own exposure range 0.8–1.0, key and SCREEN bloom 0.1261 (not Ancient\'s 1.7 : 1 range or ADD 0.163)');
    ok(r.fog.on === 1 && r.fog.G[3] === 0 && r.fog.C[0] > 0 && r.fog.C[3] === 1 && Math.abs(r.fog.C[2] - 1.6) < 1e-6, tag + 'its own fog: no gradient haze, the cube-map fog with falloff 1.6', r.fog.C.join(' ')); }
  const before = g(), v0 = X.GD_LOOK.ver;
  for (const d of [{ mapAtmo: 'rich' }, { mapAtmo: 'cs2' }, {}, { mapAtmo: 'rich', sunLight: 1.2 }]) globalThis.dispatchEvent(new CustomEvent('infra-preferences', { detail: d }));
  const after = g(); ok(same(before.fog, after.fog) && same(before.A, after.A) && same(before.Bv, after.Bv) && before.lut === after.lut && X.GD_LOOK.ver === v0, 'a settings change (a stale Map atmosphere value in it or not) leaves the fog, the grade and the exposure alone');
  ok(B.uSunK.value === 1.2, 'the Sun light setting still applies live (the listener that stays)'); }
console.log(`${n - bad}/${n} map atmosphere checks passed`); if (bad) process.exit(1);
