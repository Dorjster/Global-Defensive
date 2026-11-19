// CS2 finishes' material per paint style (1.9.3 "pale skins"): the baker (tools/cs2-skins/bake.py) follows CS2's
// csgo_customweapon composite for patina (7) and gunsmith (8): the material mask (masks R — the kit's own masks when it
// overrides the model's, else the model's composite masks) is the patina part — metal 1, the pattern tinted by
// g_vColor1 (toward g_vColor2 / g_vColor3 with wear, g_vColor0 × luminance where the wear scratches); off it a gunsmith
// artwork is plain paint at g_flPaintMetalness, a patina leaves the gun's own base (coverage = mask). The colour-
// adjustment mode puts g_flColorBrightness on the whole pattern (1) or on the metal part only (0). AWP | Gungnir,
// AK | Gold Arabesque, M4A4 | Royal Paladin (gold only in g_vColor1), Sawed-Off | Highwayman (black: g_vColor0 used as
// the patina) and Desert Eagle | Kumicho Dragon (grey) were pale or wrong. No power on the artwork, no alpha as metal
// (the alpha is the paint's durability in CS2). Case-hardened patina reads its colour from the kit's ramp. The paint
// picture is sRGB and converted once; the game reads the paint as sRGB, the mrw as data, R = metalness unscaled.
// Node, source checks and the colour rule in numbers (no CS2 files, no Blender, no assets).
//   node tests/gd-skin-paint-styles.mjs
import { readFileSync } from 'node:fs';
let ok = 0, bad = 0; const check = (name, c, d = '') => { if (c) ok++; else bad++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + d : '')); };
const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const bake = src('tools/cs2-skins/bake.py'), tex = src('dist/skin-textures.js'), render = src('dist/skin-render.js');
// the per-style table
const m = /^STYLE_METAL = \{([^}]*)\}/m.exec(bake);
const table = m ? Object.fromEntries(m[1].split(',').map(s => s.split(':').map(x => x.trim())).map(([k, v]) => [+k, /^'.*'$/.test(v) ? v.slice(1, -1) : +v])) : null;
check('bake.py has one per-style metalness table (STYLE_METAL)', !!table && Object.keys(table).length === 9, JSON.stringify(table));
check('paint styles 0 solid, 1 hydro, 2 spray, 6 custom: paint (metal 0)', table && [0, 1, 2, 6].every(k => table[k] === 0));
check('styles 3 anodized, 4 anodized multi, 5 anodized airbrush: coloured metal (1)', table && [3, 4, 5].every(k => table[k] === 1));
check('styles 7 patina and 8 gunsmith: metal from the material mask (CS2), not a flat value or the artwork alpha', table?.[7] === 'mask' && table?.[8] === 'mask');
check('composite() takes metal_d from that table', /metal_d = STYLE_METAL\.get\(F, 0\.0\)/.test(bake));
check('mask metal: 1 on masks R, g_flPaintMetalness (gunsmith) off it', /if metal_d == 'mask':[^\n]*\n\s+m0 = float\(P\.get\('g_flPaintMetalness', 0\) or 0\) if F == 8 else 0\.0; mxx = np\.clip\(mr, 0, 1\)\n\s+metal = \(mxx \+ m0 \* \(1 - mxx\)\)/.test(bake));
const iM = bake.indexOf("if metal_d == 'mask':"), iP = bake.indexOf("elif 'g_flPaintMetalness' in P"), iT = bake.indexOf("if (P.get('F_METALNESS_TEXTURE')");
check('a kit\'s own metalness texture still wins over the mask', iM > 0 && iP > iM && iT > iP);
check('no artwork alpha as metal, no gunsmith power left (the 1.9.3 first try darkened Gungnir, dE 3.3 -> 12.4)', !/GUNSMITH_GAMMA/.test(bake) && !/metal = np\.clip\(pat\[\.\.\., 3\]/.test(bake));
check('a gunsmith kit with no pattern at all bakes as a solid (style 0, metal 0)', /if F in \(6, 8\) and not pt: F = 0/.test(bake));
check('kit masks override the model\'s (g_bOverrideDefaultMasks -> paint-by-number masks)', /pbn = T\.get\('g_tPaintByNumberMasks'\) if P\.get\('g_bOverrideDefaultMasks'\)/.test(bake));
// the colour rule
check('patina / gunsmith: brightness on max(mask, colour-adjust mode)', /cpat = np\.maximum\(srgb2lin\(pat\[\.\.\., :3\]\), 0\) \* \(1 \+ \(bright - 1\) \* np\.maximum\(mx, float\(mode\)\)\)/.test(bake));
check('gunsmith: artwork off the mask, patina on it; patina: patina everywhere', /pc = pat_c if F == 7 else cpat \* \(1 - mx\) \+ pat_c \* mx/.test(bake));
check('patina tint: g_vColor1 new, toward g_vColor2 with wear, g_vColor3 with oil rub; scratches g_vColor0 × luminance', /c_pat = C\[1\] \* \(1 - wear\) \+ C\[2\] \* wear; c_oil = C\[1\] \* \(1 - wear \*\* 0\.5\) \+ C\[3\] \* wear \*\* 0\.5/.test(bake) && /return patina \* \(1 - pb\) \+ C\[0\] \* lum \* pb/.test(bake));
check('patina and the anodized styles keep the gun\'s own base off the mask (coverage = mask on guns too: AWP | Man-o\'war\'s barrel and scope, Glock | Gamma Doppler\'s frame)', /cover = \(mr if KNIFE or F in \(3, 4, 5, 7\) else np\.ones_like\(u\)\)/.test(bake));
check('gunsmith: the artwork\'s alpha near 1 is the gun\'s own base (coverage 0: M4A1-S | Golden Coil\'s grey-violet ground is the M4\'s dark steel in CS2), at or below ½ the paint', /if F == 8 and pat is not None and pat\.shape\[2\] > 3:[^\n]*\n\s+cover = cover \* np\.clip\(\(0\.95 - pat\[\.\.\., 3\]\) \/ 0\.1, 0, 1\)/.test(bake));
check('case-hardened patina: colour from the ramp at the pattern\'s (R, G)', /rc = sample\(tex\(ramp\)\[\.\.\., :3\], pat\[\.\.\., 0\], pat\[\.\.\., 1\], True, True\)/.test(bake));
check('anodized keeps one brightness factor (CS2\'s shader applies it twice; tried in 1.9.3: SCAR-20 | Emerald and Glock | Gamma Doppler went mint-bright, S .55 against the icon\'s .36)', /elif F == 3: pc = np\.broadcast_to\(C\[0\] \* bright, u\.shape \+ \(3,\)\)\.copy\(\)\n\s+elif F in \(4, 5\): pc = chain\(C, pat\) \* bright\n/.test(bake));
// numbers (the formula at wear 0, mirrored here): Royal Paladin's grey artwork turns gold on the metal, Highwayman's
// patina is its picture (g_vColor1 white), not g_vColor0's dark grey; mode 0 leaves the paint part's brightness alone
const s2l = c => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4, l2s = c => c <= .0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - .055;
const hsv = c => { const mx = Math.max(...c), mn = Math.min(...c); return [mx ? (mx - mn) / mx : 0, mx]; };
const gs = (pat, c1, mask, bright = 1, mode = 1) => pat.map((p, i) => { const cp = s2l(p) * (1 + (bright - 1) * Math.max(mask, mode)); return l2s(cp * (1 - mask) + cp * s2l(c1[i]) * mask); });
const royal = gs([.6, .6, .6], [1, .847, .671], 1, 1, 0), [sR] = hsv(royal);
check('M4A4 | Royal Paladin: grey artwork × g_vColor1 is gold on the metal', sR > .2 && royal[0] > royal[2], royal.map(x => x.toFixed(2)).join(' '));
check('the same artwork off the mask stays grey', hsv(gs([.6, .6, .6], [1, .847, .671], 0))[0] < 1e-9);
const hw = gs([.5, .4, .3], [1, 1, 1], 1), hwOld = [.5, .4, .3].map((p, i) => l2s(s2l(p) * s2l([.435, .388, .357][i]) * .85));
check('Sawed-Off | Highwayman: patina is its picture (g_vColor1 white), not 3× darker under g_vColor0', hw[0] > .49 && hsv(hwOld)[1] < .3, `V ${hsv(hw)[1].toFixed(2)} (was ${hsv(hwOld)[1].toFixed(2)})`);
check('mode 0: brightness on the metal part only', Math.abs(gs([.5, .5, .5], [1, 1, 1], 0, 2, 0)[0] - .5) < 1e-9 && gs([.5, .5, .5], [1, 1, 1], 0, 2, 1)[0] > .6);
// the game, 1.9.3 round 3: your own gun in the map's daylight (the owner's CS2 screenshots: the whole view model drew darker
// than CS2, plain paints too) — the map's sun where a ray reaches it, the sky's weight where the sky is open, the light
// taken toward grey (CS2 white-balances it); uniforms only, nothing allocated on the tick
const probes = src('dist/gd-vm-probes.js'), labSrc = src('dist/lab.js'), tick = /export function fpLightTick\(dt, obj\) \{[\s\S]*?\n\s+if \(n > 0\)[^\n]*\n/.exec(render)?.[0] || '';
check('game: the map\'s sun lights your gun and arms through three.js RE_Direct (first person only), its direction and colour the map\'s own (cs2-render.js BAKED)', /export const fpSunStep = [^\n]*RE_Direct\(fpSun, geometryPosition, geometryNormal/.test(render) && /uFpSunDir: BAKED\.uSunDir/.test(render) && /fpSunStep\(' && uSkGr > 0\.5'\)/.test(render) && /\+ fpSunStep\(\);/.test(src('dist/fp-view.js')));
check('game: open sky (a ray straight up) ×FP_DAY on the diffuse, ×FP_DAY_REFL on a bake\'s metal reflection; 1 under a roof', /FP_DAY = \{ value: 4 \}, FP_DAY_REFL = \{ value: 4\.5 \}/.test(render) && /const day = 1 \+ \(FP_DAY\.value - 1\) \* skyOpen;/.test(render) && /uFpOpen\.value = \(FP_DAY_REFL\.value - 1\) \* skyOpen/.test(render));
check('game: the view model\'s light toward grey of its own luminance (probe and sun), VM_PROBE.neutral .85', /neutral: \.85 \}/.test(probes) && /const n = VM_PROBE\.neutral; if \(n > 0\) for \(let c = 0; c < 27; c \+= 3\)/.test(probes) && /n = VM_PROBE\.neutral;\n\s+if \(n > 0\) \{ const L = \.2126 \* c\.r/.test(render));
check('game: fpLightTick allocates nothing (no new, no closure, no array literal), a few times a second', tick.length > 200 && !/\bnew\b|=>|\[\s*[^\]\s]/.test(tick.replace(/sunOut\[[01]\]/g, '')), tick.length);
check('lab.js: the sun and sky rays through the map\'s own triangles, one preallocated hit record', /const sunHit=new Float64Array\(4\),L=400;setFPSunAt\(/.test(labSrc));
// colour: one sRGB → linear on the way in, one linear → sRGB on the way out
check('artwork (custom, patina / gunsmith) decoded from sRGB to linear once each', (bake.match(/srgb2lin\(pat\[\.\.\., :3\]\)/g) || []).length === 2);
check('material colours g_vColor0..3 are sRGB, decoded once', /def colours\(P\):\n\s+return \[srgb2lin\(/.test(bake));
check('the paint picture written once as sRGB (lin2srgb of the albedo), the mrw as data', /dilate\(np\.concatenate\(\[lin2srgb\(alb\), mrw\[\.\.\., :3\]\]/.test(bake) && (bake.match(/lin2srgb\(alb/g) || []).length === 1);
// the game
check('game: the paint texture is sRGB, the mrw texture has no colour space', /t\.colorSpace = data \? THREE\.NoColorSpace : THREE\.SRGBColorSpace/.test(tex));
check('game: the mrw picture decoded with no colour management', /colorSpaceConversion: data \? 'none' : 'default'/.test(tex));
check('game: a CS2 bake\'s metalness is the mrw red channel, unscaled', /skMet = mrw\.r;/.test(render) && /metalnessFactor = mix\(mix\(metalnessFactor, skMet, skK\), 0\.0, skHnd\)/.test(render));
check('game: a CS2 bake\'s paint goes in as the albedo (no extra tint or gamma)', /vec3 paint = texture2D\(uSkPaint, suv\)\.rgb;/.test(render));
// the game: a CS2 bake's satin metal reflects the map where you stand (the view-model probe), not only the dark studio box
// (Gungnir's white knotwork drew black, Gold Arabesque's gold brass): a floor of E/π × the metal's colour, rough ≥ .1 only
check('game: bake metal in first person takes the map\'s light along its reflection (probe SH, else the ambient irradiance) as a floor under the studio sweep', /const MAP_REFL = `[^`]*uSkGr > 0\.5 && uSkMapRefl > 0\.0 && uSkMode > 2\.5 && skK \* skMet > 0\.0[^`]*fpShIrr\(skRv\)[^`]*irradiance \* uSkLight[^`]*reflectedLight\.indirectSpecular = max\(reflectedLight\.indirectSpecular, skE \* material\.specularColor \* \(uSkMapRefl \* \(1\.0 \+ uFpOpen\) \* skK \* skMet \* smoothstep\(0\.1, 0\.3, material\.roughness\)\)\)/.test(render) && /indirectSpecular \*= uSkLight \* \([^;]*\);' \+ fpSunStep\(' && uSkGr > 0\.5'\) \+ MAP_REFL;/.test(render));
check('game: the floor is on for every skinned material (one shared uniform, SKIN_MAP_REFL 1)', /export const SKIN_MAP_REFL = \{ value: 1 \}/.test(render) && /uSkMapRefl: SKIN_MAP_REFL/.test(render));
{ const w = r => { const t = Math.min(1, Math.max(0, (r - .1) / .2)); return t * t * (3 - 2 * t); }, E = .5, white = r => E * 1 * w(r);   // (the floor: E × colour × the roughness ramp)
  check('the floor: a rough white metal (Gungnir\'s knots, rough .4) gets E × its colour, π × the E / π that left them grey; a mirror (rough .05) keeps the studio box', Math.abs(white(.4) - .5) < 1e-9 && white(.05) === 0 && w(.2) > 0 && w(.2) < 1, `rough .4 ${white(.4).toFixed(2)} · .2 ${white(.2).toFixed(2)} · .05 ${white(.05)}`); }
console.log(`${bad ? 'FAIL' : 'PASS'}: skin paint styles · ${ok}/${ok + bad}`); process.exit(bad ? 1 : 0);
