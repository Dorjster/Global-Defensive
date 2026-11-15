// b12 maps/atmo · Map atmosphere (dist/cs2-render.js atmoFog / mapFog): every CS2 map can take Ancient's haze.
//  · "Rich" (the default): each of a map's two fogs takes Ancient's own CS2 profile (de_ancient env_gradient_fog /
//    env_cubemap_fog) wherever the map's own is thinner at 3000 units, in the map's own sky colour (lifted to Ancient's
//    haze brightness); a thicker fog of the map's own stays; Ancient itself is unchanged;
//  · "CS2": exactly the imported fog (fogUniforms as before);
//  · only uniforms change (no new shader code, no extra pass): free on Low and Very Low;
//  · the Settings page offers it and changing it re-applies the fog of the map in play;
//  · (b12 maps/atmo2) Rich is also Ancient's GRADE on the other maps: its tone curve at the exposure that keeps each
//    map's mid-tone, its 1.7 : 1 exposure range and bloom, the map's own colour table with Ancient's on top and Ancient's
//    muted, airy mood (a CPU-built table); the haze nearer and toward Ancient's blue-grey — uniforms and tables only.
//   node tests/gd-map-atmo.mjs
import { readFileSync } from 'node:fs';
let n = 0, bad = 0; const ok = (c, name, d = '') => { n++; if (!c) bad++; if (!c || process.argv.includes('-v')) console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + d : '')); };
const src = f => readFileSync(new URL('../dist/' + f, import.meta.url), 'utf8');
if (!globalThis.dispatchEvent) { const et = new EventTarget(); globalThis.addEventListener = et.addEventListener.bind(et); globalThis.dispatchEvent = et.dispatchEvent.bind(et); }   // (the page's window events, for check 7)
const C = await import('../dist/cs2-render.js'), B = C.BAKED, hm = { U: 2.54 / 16.5, zLow: -178 };
const snap = () => ({ G: B.uFogG.value.toArray(), GH: B.uFogGH.value.toArray(), Gc: B.uFogGc.value.toArray(), C: B.uFogC.value.toArray(), CH: B.uFogCH.value.toArray(), Cc: B.uFogCc.value.toArray(), on: B.uFogOn.value });
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
// Ancient's and Mirage's CS2 fog (FILES: export/<id>/ents.txt, as tools/import-cs2-look.mjs writes them)
const ancient = { gradient: { start: 1, end: 4000, maxopacity: .4, color: [197, 204, 217], strength: 1, falloff: 1.4, heightfog: true, heightstart: -200, heightend: 600, vertical: 1.5 }, cubemap: { start: 200, end: 6000, maxopacity: 1, falloff: 1.5, heightfog: false, heightstart: 1, heightend: 1000, vertical: .7, source: '2' } };
const mirage = { cubemap: { start: 384, end: 8000, maxopacity: 1, falloff: 1.6, heightfog: true, heightstart: -500, heightend: 5000, vertical: 1, source: '1' } }, mirageSky = [.8423, .8239, .7811];
const thick = { gradient: { start: 1, end: 1500, maxopacity: .9, color: [90, 120, 150], strength: 1, falloff: 1, heightfog: false, heightstart: 0, heightend: 1, vertical: 1 }, cubemap: { start: 10, end: 2000, maxopacity: 1, falloff: 1, heightfog: false, heightstart: 0, heightend: 1, vertical: 1 } };

// 1. Ancient: Rich = CS2 (its own fog is the profile)
{ C.mapFog(ancient, hm, null, 'cs2'); const a = snap(); const r = C.mapFog(ancient, hm, null, 'rich'); const b = snap();
  ok(r.atmo === 'rich' && !r.rich.gradient && !r.rich.cubemap, 'Ancient keeps its own two fogs under Rich');
  ok(same(a, b), 'Ancient: Rich draws exactly its CS2 fog'); }
// 2. Mirage: no gradient fog, a thin cube-map fog → both take Ancient's profile, in Mirage's sky colour
{ const cs = C.mapFog(mirage, hm, mirageSky, 'cs2'), a = snap(); ok(cs.atmo === 'cs2' && !cs.gradient && cs.cubemap && a.G[3] === 0, 'Mirage under CS2: only its own cube-map fog');
  const ri = C.mapFog(mirage, hm, mirageSky, 'rich'), b = snap();
  ok(ri.gradient && ri.cubemap && ri.rich.gradient && ri.rich.cubemap, 'Mirage under Rich: Ancient\'s gradient and cube-map profiles');
  const k = C.RICH.near; ok(k > .4 && k <= 1 && Math.abs(b.G[3] - .4) < 1e-6 && Math.abs(b.G[2] - 1.4) < 1e-6 && b.GH[3] === 1 && Math.abs(b.C[0] - 200 * k * hm.U) < 1e-4 && Math.abs(1 / b.C[1] - 5800 * k * hm.U) < 1e-3, 'the profile is Ancient\'s numbers (opacity 0.4, falloff 1.4, height band; 200 → 6000) at RICH.near of its distances (atmo2)', k);
  ok(Math.abs(b.GH[0] - (hm.zLow - 22 - hm.zLow) * hm.U) < 1e-4, 'the height band sits on the map\'s own lowest floor, as Ancient\'s does on its');
  const h = C.richHaze(mirage, mirageSky), A = C.ANCIENT_ATMO.color.map(v => v / 255); ok(h[2] - h[0] > mirageSky[2] - mirageSky[0] && h[2] - h[0] < A[2] - A[0] && Math.abs(h[0] - A[0]) > .01, 'the haze moves from Mirage\'s warm sky toward Ancient\'s blue-grey, part of the way (atmo2: RICH.hazeMix)', h.map(v => v.toFixed(3)).join(' ')); }
// 3. a dark horizon is lifted to Ancient's haze brightness (no darkening veil); a thicker own fog stays
{ const r = C.atmoFog(mirage, hm, [.37, .46, .51]); ok(Math.max(...r.horizon) > .55 && Math.max(...r.horizon) <= Math.max(.51 * 1.25, 217 / 255) + 1e-6, 'a dark sky horizon is lifted toward Ancient\'s haze brightness (at most × 1.25: it melts into the sky)', r.horizon.map(v => v.toFixed(3)).join(' '));
  const t = C.atmoFog(thick, hm, [.6, .6, .6]); ok(!t.rich.gradient && !t.rich.cubemap && t.fog.gradient === thick.gradient && t.horizon[0] === .6, 'a map whose own fog is already thicker keeps it, colour and all'); }
// 4. no fog in the look: none either way (an old import)
{ const r = C.mapFog(null, hm, mirageSky, 'rich'); ok(B.uFogOn.value === 0 && r.atmo === 'cs2', 'no fog in look.json: none, also under Rich'); }
// 5. free: uniforms only (the shader text is the same either way), default Rich, Settings and live re-apply
{ const s = src('cs2-render.js'); ok(C.mapAtmoOf({}) === 'rich' && C.mapAtmoOf({ mapAtmo: 'cs2' }) === 'cs2', 'default Rich; "cs2" picks the exact import');
  ok(/root\.userData\.fog = light \? mapFog\(light\.fog,/.test(s) && /addEventListener\?\.\('infra-preferences', e => \{ if \(fogLast\) mapFog\(/.test(s), 'the map look uses mapFog; a settings change re-applies the fog of the map in play');
  ok(!/uniform[^;]*uAtmo/.test(s), 'no new uniform or shader branch (the same programs on every preset)');
  ok(/sel\('mapAtmo', 'Map atmosphere', \[\['rich'/.test(src('gd-menu.js')), 'Settings → Video offers Map atmosphere (Rich first)'); }
// 6. (b12 review) every uniform Rich writes is a finite number (Ancient's cube-map profile once left its height start
//    undefined: NaN in uFogCH), for a map with no gradient fog, one with no sky colour, and none of either
{ const fin = () => Object.values(snap()).flat().every(v => Number.isFinite(v));
  C.mapFog(mirage, hm, mirageSky, 'rich'); const a = fin(); C.mapFog(mirage, hm, null, 'rich'); const b = fin(); C.mapFog({ cubemap: { ...mirage.cubemap } }, {}, null, 'rich'); const c = fin();
  ok(a && b && c, 'Rich writes only finite fog uniforms (sky colour or not, map scale or not)'); }
// 7. (b12 review) the setting re-applies live: the event the settings page sends switches the map in play both ways
{ C.mapFog(mirage, hm, mirageSky, 'rich'); const r = snap(); globalThis.dispatchEvent(new CustomEvent('infra-preferences', { detail: { mapAtmo: 'cs2' } })); const c = snap();
  globalThis.dispatchEvent(new CustomEvent('infra-preferences', { detail: {} })); const r2 = snap();
  ok(c.G[3] === 0 && r.G[3] > 0 && same(r, r2), 'changing Map atmosphere switches the fog of the map in play (CS2 → none of Ancient\'s; back → Rich again)'); }
// 8. (atmo2) Ancient's exposure for another map's curve: the map's own mid-tone kept (its key shown at its key), a map
//    already on Ancient's curve keeps its own exposure, and a nonsense curve falls back to the map's own exposure
{ const anc = { exposure: [1, 1.7], bias: 0, curve: [.1499, .5012, .0999, .1999, .02, .2999, 4], use: 1.7 }, mir = { exposure: [.8, 1], bias: 0, curve: [0, .001, .001, 1, 1, 1, 1.5], use: 1 }, inf = { exposure: [.8, 1.1], bias: 0, curve: [.1499, .5012, .0999, .1999, .02, .2999, 4], use: .8 };
  const w = C.richExposure(mir, anc, .24), x = (() => { let lo = 0, hi = 64; for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (C.toneOf(m, mir.curve) < .24) lo = m; else hi = m; } return lo; })();
  ok(w > 1.2 && w < 1.6 && Math.abs(C.toneOf(x * w, anc.curve) - .24) < 2e-3, 'Mirage on Ancient\'s curve: exposure ~1.38 keeps its mid-tone (0.24 at its key)', w.toFixed(3));
  ok(C.toneOf(4 * x * w, anc.curve) < C.toneOf(4 * x, mir.curve) - .15, 'and its highlights roll off instead of clipping (4× the key: lower than Mirage\'s linear curve)');
  ok(Math.abs(C.richExposure(inf, anc, .0875) - .8) < 1e-3, 'a map already on Ancient\'s curve (Inferno) keeps its own exposure');
  ok(C.richKey(.24) < .24 && C.richKey(.24) > .15 && C.richKey(.0309) > .0309 && Math.abs(C.richKey(.0886) - .0886) < 1e-9, 'the Rich key moves part of the way toward Ancient\'s (glaring maps darker, dim ones brighter, Ancient\'s own unchanged)', C.richKey(.24).toFixed(4));
  ok(Math.abs(C.ownExposure({ exposure: [1, 1.2], bias: -.1, use: 1 }) - 2 ** -.1) < 1e-9, 'the own exposure includes the tone bias (Cache −0.1)'); }
// 9. (atmo2) the Rich colour table: built from the map's own (identity here), greys stay grey, colours muted to RICH.sat,
//    black lifted into the haze, white kept white; Ancient's table on top pulls its shadows down as Ancient's does
{ const id = new Uint8Array(32 ** 3 * 4); for (let t = 0; t < 32 ** 3; t++) { id[t * 4] = Math.round((t % 32) / 31 * 255); id[t * 4 + 1] = Math.round(((t / 32 | 0) % 32) / 31 * 255); id[t * 4 + 2] = Math.round((t / 1024 | 0) / 31 * 255); id[t * 4 + 3] = 255; }
  const H = [.7, .75, .8], d = C.richLutData(id, H), at = (r, g, b, D = d) => { const i = ((b * 32 + g) * 32 + r) * 4; return [D[i], D[i + 1], D[i + 2]].map(v => v / 255); };
  const k = C.RICH, blk = at(0, 0, 0), wht = at(31, 31, 31), red = at(31, 4, 4), g16 = at(16, 16, 16);
  ok(Math.abs(blk[0] - k.lift * H[0]) < .01 && Math.abs(blk[2] - k.lift * H[2]) < .01 && blk[2] > blk[0], 'black is lifted into the haze colour (RICH.lift of it)', blk.map(v => v.toFixed(3)).join(' '));
  ok(wht.every(v => v > .99), 'white stays white');
  ok(Math.abs(g16[0] - g16[1]) < .02 && Math.abs(g16[1] - g16[2]) < .02, 'a mid grey stays (near) grey');
  { const hi = at(19, 19, 19), lo = at(4, 4, 4), yh = 19 / 31, yl = 4 / 31; ok(k.pop > 0 && hi[1] > yh + .05 && lo[1] >= yl - .01 && lo[1] < yl + .03, 'Ancient\'s contrast (RICH.pop): a light grey stands brighter, a dark grey is not crushed (the lift holds it)', `${yh.toFixed(3)}→${hi[1].toFixed(3)} ${yl.toFixed(3)}→${lo[1].toFixed(3)}`); }
  const ci = 1 - 4 / 31, co = Math.max(...red) - Math.min(...red); ok(co < ci * k.sat + .02 && co > ci * k.sat * .8, 'a saturated red is muted to about RICH.sat of its chroma', co.toFixed(3));
  { const e = C.richLutData(null, H); ok(e.every((v, i) => Math.abs(v - d[i]) <= 1), 'no table of its own: the same as from the identity'); }
  const dark = new Uint8Array(id); for (let i = 0; i < dark.length; i += 4) for (let c = 0; c < 3; c++) dark[i + c] = Math.round(dark[i + c] * .5);   // (a stand-in "Ancient" table: halves everything)
  const da = C.richLutData(id, H, k, dark); ok(k.anc > 0 && at(16, 16, 16, da)[0] < g16[0] - .1, 'Ancient\'s table is laid on top (RICH.anc of it)'); }
// 10. (atmo2) richGradeOf / mapGrade on a prepared look (no renderer): Rich puts Ancient's curve, the fitted exposure, its
//     1.7 : 1 range, its bloom and the Rich table on Mirage; CS2 puts every number back; Ancient and a map without an
//     Ancient import get no Rich grade; the setting's event switches it live, once per change
{ const THREE = await import('../dist/three.module.js'), X = await import('../dist/gd-exposure.js');
  const lutT = () => { const d = new Uint8Array(32 ** 3 * 4).fill(128); return new THREE.Data3DTexture(d, 32, 32, 32); };
  const ancPost = { exposure: [1, 1.7], bias: 0, curve: [.1499, .5012, .0999, .1999, .02, .2999, 4], use: 1.7 }, ancLook = { volume: { minexposure: 1, maxexposure: 1.7, exposurespeedup: 1, exposurespeeddown: 1 }, tone: { m_flExposureBias: 0, m_flShoulderStrength: .1499, m_flLinearStrength: .5012, m_flLinearAngle: .0999, m_flToeStrength: .1999, m_flToeNum: .02, m_flToeDenom: .2999, m_flWhitePoint: 4 }, bloom: { m_blendMode: 'BLOOM_BLEND_ADD', m_flBloomStrength: .163, m_flBloomThreshold: 1.143, m_flBloomThresholdWidth: 1.02 } };
  const light = (id, anc = true) => ({ tex: new THREE.Texture(), post: id === 'ancient' ? ancPost : { exposure: [.8, 1], bias: 0, curve: [0, .001, .001, 1, 1, 1, 1.5], use: 1 }, lutTex: lutT(), look: id === 'ancient' ? ancLook : { volume: { minexposure: .8, maxexposure: 1, exposurespeedup: 1, exposurespeeddown: 1 }, tone: { m_flExposureBias: 0 }, bloom: { m_blendMode: 'BLOOM_BLEND_SCREEN', m_flScreenBloomStrength: .1261, m_flBloomThreshold: 1.055, m_flBloomThresholdWidth: 1.661 } }, ancient: anc ? { post: ancPost, look: ancLook, lut: lutT() } : { post: null, look: null, lut: null }, fog: mirage, sky: { horizon: mirageSky } });
  const g = () => ({ B: B.uCurveB.value.toArray(), A: B.uCurveA.value.toArray(), lut: B.uLut.value, lo: X.GD_LOOK.lo, hi: X.GD_LOOK.hi, use: X.GD_LOOK.use, bloom: X.GD_LOOK.bloom });
  globalThis.dispatchEvent(new CustomEvent('infra-preferences', { detail: {} }));   // (Rich: the default)
  const Lm = light('mirage'); C.__prepareLook('mirage', { scene: new THREE.Group() }, Lm); const r = g();
  ok(Math.abs(r.A[0] - .1499) < 1e-6 && r.B[2] === 4 && r.B[3] > .9 && r.B[3] < 1.2 && Math.abs(X.GD_LOOK.key - C.richKey(.24)) < 1e-9 && r.lut?.name === 'cs2-rich-lut' && r.lut !== Lm.lutTex, 'Rich on Mirage: Ancient\'s curve, the fitted exposure (its key pulled toward Ancient\'s), the auto exposure aiming there, and the Rich table', r.B[3].toFixed(3));
  ok(Math.abs(r.hi - r.B[3]) < 1e-9 && Math.abs(r.hi / r.lo - 1.7) < 1e-6 && r.use === r.hi && r.bloom && !r.bloom.screen && Math.abs(r.bloom.strength - .163) < 1e-9, 'its auto exposure has Ancient\'s 1.7 : 1 range under that exposure, and Ancient\'s ADD bloom 0.163');
  globalThis.dispatchEvent(new CustomEvent('infra-preferences', { detail: { mapAtmo: 'cs2' } })); const c = g();
  ok(c.A[0] === 0 && c.B[2] === 1.5 && c.B[3] === 1 && c.lut === Lm.lutTex && c.lo === .8 && c.hi === 1 && c.bloom?.screen, 'Map atmosphere CS2: Mirage\'s own curve, exposure, table, range and SCREEN bloom, live');
  const v0 = X.GD_LOOK.ver; globalThis.dispatchEvent(new CustomEvent('infra-preferences', { detail: { mapAtmo: 'cs2', sunLight: 1.2 } })); ok(X.GD_LOOK.ver === v0, 'another setting changing leaves the exposure alone (no restart)');
  globalThis.dispatchEvent(new CustomEvent('infra-preferences', { detail: {} })); ok(JSON.stringify(g().B) === JSON.stringify(r.B) && B.uLut.value === r.lut, 'back to Rich: the same Rich grade again');
  const La = light('ancient'); C.__prepareLook('ancient', { scene: new THREE.Group() }, La); const a = g(); C.mapGrade('cs2'); const a2 = g();
  ok(a.lut === La.lutTex && a.B[3] === 1.7 && JSON.stringify(a.B) === JSON.stringify(a2.B) && a.lo === 1 && a.hi === 1.7, 'Ancient under Rich is exactly its own grade');
  C.__prepareLook('mirage', { scene: new THREE.Group() }, light('mirage', false)); ok(B.uCurveB.value.z === 1.5 && B.uLut.value?.name !== 'cs2-rich-lut', 'no Ancient in the import: every map keeps its own grade (the haze still applies)');
  ok(C.richGradeOf('ancient', ancPost, ancLook, { post: ancPost, look: ancLook }, null, [.7, .7, .7]) === null, 'richGradeOf: none for Ancient itself'); }
console.log(`${n - bad}/${n} map atmosphere checks passed`); if (bad) process.exit(1);
