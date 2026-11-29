// 1.9.4 skins: your own gun in the map's daylight like CS2, the map's brightness kept, and anodized CS2 finishes (Doppler,
// Gamma Doppler, the gems, Fade, Emerald) drawn as candy over chrome. Node: source checks and the rules in numbers (no
// browser, no CS2 files, no assets). The browser side: tests/browser/gd-skin-colour-sheet.mjs (the owner's CS2
// screenshots, icons, the map's brightness) and tests/browser/gd-skins-every-finish.mjs (no bare-gun finish).
//   node tests/gd-fp-daylight.mjs
import { readFileSync } from 'node:fs';
import * as THREE from '../dist/three.module.js';
import { FP_DAY, FP_DAY_REFL, FP_SUN_K, FP_ARMS, FP_SUN_U, FP_SUN_PARS, FP_LOOK, SKIN_ANO, applySkin, prepareSkins, skinInfo } from '../dist/skin-render.js';
import { loadSkinManifest, finishStyle, texEntry } from '../dist/skin-textures.js';
let ok = 0, bad = 0; const check = (name, c, d = '') => { if (c) ok++; else bad++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + d : '')); };
const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const render = src('dist/skin-render.js'), fp = src('dist/fp-view.js'), expo = src('dist/gd-exposure.js'), lab = src('dist/lab.js'), bake = src('tools/cs2-skins/bake.py');

// ── the daylight on your gun (round 3's light, kept: the owner's CS2 screenshots on Mirage's A site) ──
check('the map\'s sun lights your gun and arms where a ray toward it is clear (lab.js setFPSunAt: the map\'s own triangles)', /setFPSunAt\(\(x,y,z,d,out\)=>/.test(lab) && /RE_Direct\(fpSun,/.test(render));
check('under the open sky the gun\'s diffuse is × FP_DAY (16 — 18 until fix round 5: at 5 Gold Arabesque\'s wood drew V .45 for CS2\'s .76, plain paints at their icons\' brightness for CS2\'s × 2.2), its satin metal\'s map light × FP_DAY_REFL (3.2; 3.5 until fix round 5), the sun × FP_SUN_K (2)', FP_DAY.value === 16 && FP_DAY_REFL.value === 3.2 && FP_SUN_K.value === 2);
check('the app\'s fixed light rig is NOT multiplied by the daylight (it carried a blue rim: whites drew blue-white, Asiimov b* 0 for its icon\'s 9)', /reflectedLight\.directDiffuse \*= uSkLight; reflectedLight\.directSpecular \*= uSkLight; reflectedLight\.indirectDiffuse \*= uSkLight; if \(skDay != 1\.0\)/.test(render) && /float skDb = skDay - 1\.0; if \(uFpDayCap > 0\.0\) skDb = min\(skDb, max\(0\.0, uFpDayCap \/ max\(dot\(skIr, vec3\(0\.2126, 0\.7152, 0\.0722\)\), 1e-4\) - 1\.0\)\); reflectedLight\.indirectDiffuse \+= skIr \* skAl \* skDb;/.test(render));
check('the map light a satin metal reflects is grey of its own brightness (uFpReflN 1: Mirage\'s warm light turned Gungnir\'s blue grey-green)', FP_SUN_U.uFpReflN.value === 1 && /skE = mix\(skE, vec3\(dot\(skE, vec3\(0\.2126, 0\.7152, 0\.0722\)\)\) \* mix\(uFpReflG, uFpReflT, smoothstep\(-0\.3, 0\.5, skRv\.y\)\), uFpReflN\);/.test(render) && FP_LOOK.reflT.equals(new THREE.Vector3(1, 1, 1)) && FP_LOOK.reflG.equals(new THREE.Vector3(1, 1, 1)));
check('your arms take a gentler daylight (FP_ARMS day 2 < the gun\'s 5, sun × .5): at × 5 a black glove drew pale grey', FP_ARMS.day.value === 2 && FP_ARMS.sun.value === .5 && /reflectedLight\.indirectDiffuse \*= uArmLight \* uFpDayA;/.test(fp) && /fpSunStep\('', 'uFpSunA'\)/.test(fp));
check('round 3\'s white balance of the view model\'s light is gone (VM_PROBE.neutral: whites blue, Gungnir\'s blue desaturated)', !/neutral/.test(src('dist/gd-vm-probes.js')) && !/VM_PROBE/.test(render));

check('only a CS2 bake\'s paint takes the daylight (× its coverage): the guns\' own unpainted parts keep 1.9.3\'s look (a default AK drew silver-white)', /float skDayK = uSkGr > 0\.5 \? skK \* step\(2\.5, uSkMode\) : 0\.0, skDay = mix\(1\.0, uFpDay, skDayK\);/.test(render) && /fpSunStep\(' && uSkGr > 0\.5 && skDayK > 0\.0', 'skDayK'\)/.test(render) && /mix\(1\.0, mix\(uFpVivid, /.test(render) && /skDayK\), 0\.0\); \}/.test(render));
// ── the map's brightness kept: the exposure reads your gun as it was without the daylight ──
check('exposure: a pixel\'s luminance × its alpha (alpha 1 everywhere but your own view model)', /dot\( c\.rgb, vec3\( 0\.2126, 0\.7152, 0\.0722 \) \) \* \( c\.a > 0\.0 \? min\( c\.a, 1\.0 \) : 1\.0 \)/.test(expo));
check('your gun writes its alpha: fpExpoMark(the light without the daylight, the light with it), opaque only, first person only', /#ifdef OPAQUE\\n\\tif \(uSkGr > 0\.5\) gl_FragColor\.a = fpExpoMark\(skO0, reflectedLight\.directDiffuse \+ reflectedLight\.directSpecular \+ reflectedLight\.indirectDiffuse \+ reflectedLight\.indirectSpecular\);\\n#endif/.test(render));
check('your arms write theirs (fpO0: their light before the daylight)', /vec3 fpO0 = \(reflectedLight\.directDiffuse \+ reflectedLight\.directSpecular \+ reflectedLight\.indirectDiffuse \+ reflectedLight\.indirectSpecular\) \* uArmLight;/.test(fp) && /gl_FragColor\.a = fpExpoMark\(fpO0,/.test(fp));
check('the base light (skO0) is taken before the daylight and holds the map-light floor at its old gain', /skO0 = \(reflectedLight\.directDiffuse \+ reflectedLight\.directSpecular \+ reflectedLight\.indirectDiffuse\) \* uSkLight;/.test(render) && /skIs0 = max\(skIs0, skM\); reflectedLight\.indirectSpecular = max\(reflectedLight\.indirectSpecular, skM \* \(1\.0 \+ uFpOpen \* skDayK\)\);/.test(render) && /skO0 \+= skIs0;/.test(render));
check('fpExpoMark: the display value through the map\'s curve and exposure; 1 where the daylight added nothing', /float fpExpoMark\(vec3 a, vec3 b\) \{[^}]*return lb <= la \? 1\.0 : clamp\(fpDisp\(la, e\) \/ max\(fpDisp\(lb, e\), 1e-4\), 0\.02, 1\.0\); \}/.test(FP_SUN_PARS));
{ // the rule in numbers: Mirage's curve (Hable), a sky of 70 % map pixels; a gun at 30 % of the frame lit × 4 by the daylight
  const hab = x => x * (.22 * x * .30 - .30 * .1 * .01 + .30 * .1 * .30) / (.30 * (x * (.22 * x + .30) + .2 * .30)), disp = (x, e = 1) => Math.min(1, hab(x * e) / hab(11.2));
  const map = [.3, .5, .8, 1.2, .2, .9, .6], gun0 = [.15, .25, .1], gun1 = gun0.map(v => v * 4), logAvg = a => Math.exp(a.reduce((s, v) => s + Math.log(v + 1e-4), 0) / a.length);
  const before = logAvg([...map.map(v => disp(v)), ...gun0.map(v => disp(v))]), raw = logAvg([...map.map(v => disp(v)), ...gun1.map(v => disp(v))]);
  const marked = logAvg([...map.map(v => disp(v)), ...gun1.map((v, i) => disp(v) * Math.min(1, disp(gun0[i]) / disp(v)))]);
  check('a gun lit × 4 read unmarked raises the frame\'s mean (the map drew darker — round 3, −14 %); marked, the mean is the one before', raw > before * 1.1 && Math.abs(marked / before - 1) < 1e-9, `before ${before.toFixed(4)} · unmarked ${raw.toFixed(4)} · marked ${marked.toFixed(4)}`);
}

// fix round 4 (FP_LOOK, under the open sky only): a COOL painted metal (blue over red in its colour: AWP | Gungnir's blue)
// takes its colour ^ metPow and × vividC of chroma — CS2 draws it deep royal blue (owner's screenshot, the game's own blue
// class: H 214 S .77 V .53; here H 208 S .53 V .69 before) — a gold or chrome not at all (Gold Arabesque's receiver kept,
// H 47 S .45 V .69 for CS2's 54 / .39 / .75); the daylight's extra diffuse light is warm, of the light's own brightness
// (dayT: Gold Arabesque's wood S .28 lavender-pink before, CS2 peach S .42 — now H 30 S .41 V .80, Dust II mid, Low).
{ const W = [.2126, .7152, .0722], lum = v => v[0] * W[0] + v[1] * W[1] + v[2] * W[2], ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const cool = c => ss(.1, .4, (c[2] - c[0]) / Math.max(c[2], 1e-3)), blue = [.064, .188, .380], gold = [.393, .278, .095], chrome = [.6, .6, .62];
  check('fix round 4: the cool-metal weight is 1 on Gungnir\'s blue, 0 on a gold and a chrome', cool(blue) > .99 && cool(gold) === 0 && cool(chrome) < .01, `blue ${cool(blue).toFixed(2)} gold ${cool(gold)} chrome ${cool(chrome).toFixed(3)}`);
  check('fix round 4: FP_LOOK in daylight — cool metals ^ 2.2 and × 1.5 chroma, the daylight diffuse warm and as bright (dayT luminance 1)', FP_LOOK.metPow === 2.2 && FP_LOOK.vividC === 1.5 && FP_LOOK.dayN === 1 && Math.abs(lum(FP_LOOK.dayT.toArray()) - 1) < .01 && FP_LOOK.dayT.x > FP_LOOK.dayT.z, JSON.stringify(FP_LOOK));
  check('fix round 4: the cool-metal step and its chroma in the shader (before the lights; skCool in the vivid step)', /skCool = skK \* skMet \* smoothstep\(0\.1, 0\.4, \(skSc\.b - skSc\.r\) \/ max\(skSc\.b, 1e-3\)\)/.test(render) && /\.replace\('#include <lights_fragment_begin>', MET_POW\)/.test(render) && /mix\(1\.0, uFpVividC, skCool\)/.test(render));
  check('fix round 4: all of FP_LOOK eased by the open sky (fpLightTick), reset off a CS2-look map (setFPSunAt null)', /FP_SUN_U\.uFpMetPow\.value = 1 \+ \(L\.metPow - 1\) \* o;/.test(render) && /FP_SUN_U\.uFpMetPow\.value = 1; FP_SUN_U\.uFpDayN\.value = 0;/.test(render)); }

// ── anodized CS2 finishes: candy over chrome ──
const man = { version: 1, made: 't', weapons: { pistol: { finishes: { am_gamma_doppler_phase2_glock: { style: 5, pearl: -.5, paint: 'pistol/a_paint.jpg', mrw: 'pistol/a_mrw.png' }, gs_glock: { style: 9, pearl: .5, paint: 'pistol/b_paint.jpg', mrw: 'pistol/b_mrw.png' } } } },
  knives: { am_blackpearl_marbleized: { style: 5, pearl: 1, models: { karambit: { paint: 'karambit/c_paint.jpg', mrw: 'karambit/c_mrw.png' } } }, aa_fade: { style: 6, pearl: 0, models: { karambit: { paint: 'karambit/d_paint.jpg', mrw: 'karambit/d_mrw.png' } } }, cu_lore: { style: 7, pearl: 0, models: { karambit: { paint: 'karambit/e.jpg', mrw: 'karambit/e.png' } } } } };
await loadSkinManifest(true, man);
const st = (m, f) => finishStyle(m, f);
check('finishStyle: anodized = items_game paint style 4, 5 or 6 (Doppler / Gamma Doppler / gems 5, Fade 6); its pearl the kit\'s g_flPearlescentScale', st('pistol', 'cs2:am_gamma_doppler_phase2_glock').anodized && st('pistol', 'cs2:am_gamma_doppler_phase2_glock').pearl === -.5 && st('karambit', 'cs2k:aa_fade').anodized && !st('pistol', 'cs2:gs_glock').anodized && !st('karambit', 'cs2k:cu_lore').anodized && st('karambit', 'cs2k:am_blackpearl_marbleized').pearl === 1);
check('a finish\'s pair carries its look (texEntry: made once)', texEntry('karambit', 'cs2k:am_blackpearl_marbleized', 'fp')?.look?.anodized === true);
check('shader: anodized reflections sharper (× SKIN_ANO.rough), the map-light floor at SKIN_ANO.floor, highlights to white of their brightest channel', /\* \(uSkAno > 0\.5 \? uAnoR : 1\.0\)/.test(render) && /uSkAno > 0\.5 \? uAnoFloor : smoothstep\(0\.1, 0\.3, material\.roughness\)/.test(render) && /vec3\(max\(skC\.r, max\(skC\.g, skC\.b\)\)\)/.test(render));
check('SKIN_ANO: rough .55, floor .35, white .5 from 3.5 to 9 (fix round 4: from 3 to 8 Sapphire\'s karambit burned .54 of its blade white in Mirage\'s sun, its icon .16), pearl × .1 (a faint turn: at ±.25 Black Pearl and Sapphire drew violet-pink in inspect, at +1 purple)', SKIN_ANO.rough.value === .55 && SKIN_ANO.floor.value === .35 && SKIN_ANO.white.value === .5 && SKIN_ANO.whiteAt.value.x === 3.5 && SKIN_ANO.whiteAt.value.y === 9 && SKIN_ANO.pearl === .1);
// fix round 2: the burn to white by the candy's brightest channel, not its luminance (Emerald's karambit half white in the
// sun — .51 of its blade for its icon's .16 —, Sapphire never)
check('shader: an anodized highlight burns to white by its brightest channel (SKIN_ANO.whiteAt), not by its luminance', /uAnoWhite \* smoothstep\(uAnoWhiteAt\.x \* uAnoKit\.z, uAnoWhiteAt\.y \* uAnoKit\.z, max\(skC\.r, max\(skC\.g, skC\.b\)\)\)/.test(render) && !/smoothstep\(0\.5, 2\.0, skL\)/.test(render));
{ const lum = c => .2126 * c[0] + .7152 * c[1] + .0722 * c[2], mx = c => Math.max(...c);
  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const emer = [.4, 3.2, 1.9], saph = [.5, .9, 5.5];   // (a green and a blue candy in Mirage's sun, linear)
  const oldW = c => .8 * smooth(.5, 2, lum(c)), newW = c => SKIN_ANO.white.value * smooth(SKIN_ANO.whiteAt.value.x, SKIN_ANO.whiteAt.value.y, mx(c));
  check('in numbers: a sunlit green candy no longer burns nearly white, a bright blue one now burns a little (as a display clips its blue)', oldW(emer) > .75 && newW(emer) < .15 && oldW(saph) < .6 && newW(saph) > .1, `green: before ${oldW(emer).toFixed(2)} now ${newW(emer).toFixed(2)} · blue: before ${oldW(saph).toFixed(2)} now ${newW(saph).toFixed(2)}`); }
// 1.9.4 fix round 1: the anodized colour step ran BEFORE the map's sun and its reflection, so those lit the candy in their own
// tint (Mirage's warm sun: Sapphire violet, Gamma Doppler Emerald yellow-green — H 62–85 for its icon's 154 — in inspect)
{ const i = s => render.indexOf(s), L = render.slice(i('const LIGHT ='), render.indexOf('\n', i('const LIGHT =')));
  check('the anodized step runs after every light (the sun step and the map reflection come before it in LIGHT)', /fpSunStep\([^)]*\) \+ MAP_REFL \+ ANO_WHITE;/.test(L));
  check('an anodized finish\'s reflection takes its candy\'s colour (specularColor) at the light\'s brightness, the sun\'s own glint folded in', /vec3 skC = mix\(vec3\(skL\), skF \* \(skL \/ skFl\), min\(1\.0, uAnoChroma \* uAnoKit\.y\)\) \* pow\(max\(skF\.r, max\(skF\.g, skF\.b\)\), 1\.0 - uAnoNorm\);/.test(render) && SKIN_ANO.chroma.value === .65 && /reflectedLight\.directSpecular \*= 1\.0 - skW;/.test(render));
  // the rule in numbers: a cyan candy lit by a warm sun keeps the candy's hue
  const F = [.1, .8, .7], sun = [1, .8, .55], lum = c => .2126 * c[0] + .7152 * c[1] + .0722 * c[2], tinted = F.map((f, k) => f * sun[k]), Ls = lum(tinted), C = F.map(f => Ls + (f * Ls / lum(F) - Ls) * .8);
  const hue = ([r, g, b]) => { const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; return ((mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60); };
  check('in numbers: a cyan candy under a warm sun keeps its hue (the light\'s tint drifted it toward green)', Math.abs(hue(C) - hue(F)) < .5 && Math.abs(hue(tinted) - hue(F)) > 5 && Math.abs(lum(C) - Ls) < 1e-9, `candy ${hue(F).toFixed(0)}° · lit as before ${hue(tinted).toFixed(0)}° · now ${hue(C).toFixed(0)}°`); }
check('pearlescence turns either way (Gamma Doppler\'s is negative: it was skipped as "> 0")', /if \(uSkPearl != 0\.0 && skK > 0\.0\)/.test(render));
check('fp-view.js makes a chrome studio (strip lights, dark floor) of the same size, swapped in only with an anodized finish', /function fpEnvPolish\(r\)/.test(fp) && /pm\.fromScene\(s, \.02, \.1, 100, \{ size: 256 \}\)\.texture; t\.userData\.shared = true;/.test(fp) && /m\.envMap = U\.uSkAno\.value \? E\.polish : E\.base;/.test(render));
check('bake.py: anodized multi\'s pattern alpha (the smoke strands) is its gloss, the kit\'s roughness on average', /if F == 4 and pat is not None and pat\.shape\[2\] > 3 and not/.test(bake) && /rough = rough \* \(1 \+ ANO_STRAND \* 1\.9 \* \(float\(t\.mean\(\)\) - t\)\)/.test(bake) && /^ANO_STRAND = 0\.6/m.test(bake));
{ const t = [0, .25, .5, .75, 1], mean = .6, k = .6, r = t.map(x => 1 + k * 1.9 * (mean - x)); check('the strands\' gloss in numbers: a strand × .54, between them up to × 1.68, × 1 at the mean', Math.abs(r[4] - .544) < 1e-3 && Math.abs(r[0] - 1.684) < 1e-3, r.map(x => x.toFixed(2)).join(' ')); }
// in a material: an anodized CS2 bake sets uSkAno and the scaled pearl once its pair is ready, a gunsmith one does not
{ const m = new THREE.MeshStandardMaterial(); m.userData.skinMask = false; prepareSkins([m], { model: 'pistol', uv: 'cs2', tier: 'fp' }); const I = skinInfo(m);
  const e = texEntry('pistol', 'cs2:am_gamma_doppler_phase2_glock', 'fp'); e.state = 'ready'; e.paint = e.mrw = new THREE.Texture();
  I.U.uSkinVC.value = 2; applySkin([m], { finish: 'cs2:am_gamma_doppler_phase2_glock', wear: .02, seed: 1 }); const a = [I.U.uSkMode.value, I.U.uSkAno.value, I.U.uSkPearl.value, I.U.uSkinVC.value];
  const g = texEntry('pistol', 'cs2:gs_glock', 'fp'); g.state = 'ready'; g.paint = g.mrw = new THREE.Texture();
  applySkin([m], { finish: 'cs2:gs_glock', wear: .02, seed: 1 }); const b = [I.U.uSkMode.value, I.U.uSkAno.value, I.U.uSkPearl.value];
  check('Glock | Gamma Doppler on: mode 3, anodized, pearl −.5 × .1, vertex colours off (a CS2 bake carries its own handle); Glock gunsmith: not anodized, no runtime pearl (its bake keeps its own)', a[0] === 3 && a[1] === 1 && Math.abs(a[2] + .05) < 1e-9 && a[3] === 0 && b[0] === 3 && b[1] === 0 && b[2] === 0, JSON.stringify({ a, b })); }
// fix round 3: a gun's anodized candy is its paint ^ 1.6 (CS2's Emerald SCAR-20 and Glock | Gamma Doppler drew
// 25–30° bluer than their icons at 1 — the paint texture's own hue; at 2 AWP | Man-o'-war drew S .55 for its icon's .38), a knife's at 1 (at 2 the Dopplers drew S .6–.78 for
// their icons' .3–.5); and an anodized blade's reflection follows the map's auto exposure: in Overpass's underpass the
// exposure × 1.7 lifted the studio-lit blade to white (Black Pearl .68 of its blade, Bayonet Phase 1 .54)
check('fix round 5: under the open sky a painted (not anodized) pixel\'s luminance above .4 (linear) rises at .5 (Desert Hydra not burnt white), hue kept', /float skMx = dot\(gl_FragColor\.rgb, vec3\(0\.2126, 0\.7152, 0\.0722\)\), skSo.*if \(skMx > 0\.4 && skSo > 0\.0\) gl_FragColor\.rgb \*= mix\(1\.0, \(0\.4 \+ \(skMx - 0\.4\) \* 0\.5\) \/ skMx, skSo\);/.test(render) && /skDayK > 0\.0 && uSkAno < 0\.5\) \{ float skMx/.test(render));
check('fix round 5: per finish (SKIN_ANO.kit) its candy × gain under the white streaks, chroma ×, whiteAt × — Phase 1 / Black Pearl deeper', SKIN_ANO.kit.am_doppler_phase1[0] < 1 && SKIN_ANO.kit.am_blackpearl_marbleized[0] < 1 && /skC = mix\(skC \* uAnoKit\.x, vec3\(max\(skC\.r, max\(skC\.g, skC\.b\)\)\), skWb\);/.test(render) && /smoothstep\(uAnoWhiteAt\.x \* uAnoKit\.z, uAnoWhiteAt\.y \* uAnoKit\.z/.test(render));
check('anodized: a gun\'s and a knife\'s candy colour ^ 1.6 (SKIN_ANO.gammaGun / gamma), chosen by the finish id (r.cs2 — fix round 5: r.id, the built-in stand-in, never starts with cs2k:), per material', SKIN_ANO.gamma.value === 1.6 && SKIN_ANO.gammaGun.value === 1.6 && /const knife = String\(r\.cs2\)\.startsWith\('cs2k:'\)/.test(render) && /U\.uAnoGamma\.value = \(knife \? SKIN_ANO\.gamma\.value : SKIN_ANO\.gammaGun\.value\) \* \(k\?\.\[2\] \?\? 1\);/.test(render) && /pow\(max\(material\.specularColor, vec3\(1e-3\)\), vec3\(uAnoGamma\)\)/.test(render));
check('anodized: its reflection × (SKIN_ANO.shade.x ÷ the map\'s exposure) ^ shade.y, at most 1 (a dark place the exposure lifts: the blade not white)', SKIN_ANO.shade.value.x === 1.05 && SKIN_ANO.shade.value.y === 1.5 && /skL \*= pow\(clamp\(uAnoShade\.x \/ max\(uExpOn > 0\.5 \? texture2D\(uExpTex, vec2\(0\.5\)\)\.g : uCurveB\.w, 1e-3\), 0\.15, 1\.0\), uAnoShade\.y\);/.test(render));
{ const k = e => Math.pow(Math.min(1, Math.max(.15, SKIN_ANO.shade.value.x / e)), SKIN_ANO.shade.value.y);
  check('in numbers: Mirage\'s sun (exposure .99) × 1; Overpass\'s underpass on Low (1.72) × ~.45', k(.99) === 1 && k(1.716) > .4 && k(1.716) < .5, `${k(.99).toFixed(2)} · ${k(1.716).toFixed(2)}`); }
console.log(`${bad ? 'FAIL' : 'PASS'}: first-person daylight and anodized finishes · ${ok}/${ok + bad}`); process.exit(bad ? 1 : 0);
