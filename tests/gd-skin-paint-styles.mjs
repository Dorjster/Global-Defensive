// CS2 finishes' material per paint style (1.9.3 "pale skins"): the baker (tools/cs2-skins/bake.py) gives each
// F_PAINT_STYLE its metalness — gunsmith (8) per texel from the artwork's alpha, not a flat 0 (AWP | Gungnir,
// AK | Gold Arabesque, M4A1-S | Golden Coil were pale plastic with white highlights), and a kit's g_flPaintMetalness
// does not replace that mask; a gunsmith artwork is drawn darker and more saturated than the picture (the linear
// artwork to a power on guns: GUNSMITH_GAMMA, legacy 1.6 / HD 1.45 — at 1 the golds baked beige; knives keep 1); the paint picture is sRGB and converted once (linear inside the bake, sRGB out); the game
// reads the paint as sRGB, the mrw picture as data, and draws its R channel as the metalness unscaled.
// Node, source checks only (no CS2 files, no Blender, no assets).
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
check('styles 3 anodized, 4 anodized multi, 5 anodized airbrush, 7 patina: coloured metal (1)', table && [3, 4, 5, 7].every(k => table[k] === 1));
check('style 8 gunsmith: metal from the artwork\'s alpha (was a flat 0: pale golds and chromes)', table?.[8] === 'alpha');
check('composite() takes metal_d from that table', /metal_d = STYLE_METAL\.get\(F, 0\.0\)/.test(bake));
// the order: the alpha mask first, then a constant g_flPaintMetalness, then the per-colour vector, then the style's default; a metalness texture over all
const iA = bake.indexOf("if metal_d == 'alpha' and pat is not None and pat.shape[2] > 3: metal = np.clip(pat[..., 3]"), iP = bake.indexOf("elif 'g_flPaintMetalness' in P"), iT = bake.indexOf("if (P.get('F_METALNESS_TEXTURE')");
check('gunsmith: the pattern alpha comes before g_flPaintMetalness (Gold Arabesque says 0, its gold is metal in CS2\'s icon)', iA > 0 && iP > iA, `${iA} ${iP}`);
check('a kit\'s own metalness texture still wins over both', iT > iP);
check('a gunsmith kit with no pattern alpha falls back to 0 (never the string)', /else: metal = np\.full\(u\.shape, 0\.0 if metal_d == 'alpha' else metal_d/.test(bake));
check('a gunsmith kit with no pattern at all bakes as a solid (style 0, metal 0)', /if F in \(6, 8\) and not pt: F = 0/.test(bake));
// gunsmith colour: the linear artwork to a power, by legacy / HD (fitted on the econ icons)
const g = /^GUNSMITH_GAMMA = \{True: ([\d.]+), False: ([\d.]+)\}/m.exec(bake);
check('bake.py has GUNSMITH_GAMMA {legacy, HD}', !!g, g ? `${g[1]} / ${g[2]}` : '');
check('gunsmith powers darken and saturate (1.3..2), never 1 (the pale golds)', g && [+g[1], +g[2]].every(x => x >= 1.3 && x <= 2), g ? `${g[1]} ${g[2]}` : '');
check('style 8 takes the power on the linear artwork (negatives clamped), by the finish\'s legacy flag; knives keep the picture', /pc = np\.maximum\(srgb2lin\(pat\[\.\.\., :3\]\), 0\) \*\* \(1\.0 if KNIFE else GUNSMITH_GAMMA\[bool\(f\.get\('legacy'\)\)\]\)/.test(bake));
check('custom (6) keeps the picture as it is (no power: its icons match the picture)', /elif F == 6: pc = srgb2lin\(pat\[\.\.\., :3\]\) \* bright\n/.test(bake));
// numbers: an artwork gold (sRGB .75 .62 .40) comes out darker and more saturated, a white stays white
const s2l = c => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4, l2s = c => c <= .0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - .055;
const hsv = c => { const mx = Math.max(...c), mn = Math.min(...c); return [mx ? (mx - mn) / mx : 0, mx]; };
if (g) { const gold = [.75, .62, .40], out = gold.map(c => l2s(s2l(c) ** +g[1])), [s0, v0] = hsv(gold), [s1, v1] = hsv(out);
  check('legacy gunsmith gold: darker and more saturated after the power', v1 < v0 - .05 && s1 > s0 + .05, `S ${s0.toFixed(2)}→${s1.toFixed(2)} V ${v0.toFixed(2)}→${v1.toFixed(2)}`);
  check('white artwork stays white, black stays black', Math.abs(l2s(s2l(1) ** +g[1]) - 1) < 1e-9 && l2s(s2l(0) ** +g[2]) === 0); }
// colour: one sRGB → linear on the way in, one linear → sRGB on the way out
check('artwork (custom, patina, gunsmith) decoded from sRGB to linear once', (bake.match(/srgb2lin\(pat\[\.\.\., :3\]\)/g) || []).length === 3);
check('material colours g_vColor0..3 are sRGB, decoded once', /def colours\(P\):\n\s+return \[srgb2lin\(/.test(bake));
check('the paint picture written once as sRGB (lin2srgb of the albedo), the mrw as data', /dilate\(np\.concatenate\(\[lin2srgb\(alb\), mrw\[\.\.\., :3\]\]/.test(bake) && (bake.match(/lin2srgb\(alb/g) || []).length === 1);
// the game
check('game: the paint texture is sRGB, the mrw texture has no colour space', /t\.colorSpace = data \? THREE\.NoColorSpace : THREE\.SRGBColorSpace/.test(tex));
check('game: the mrw picture decoded with no colour management', /colorSpaceConversion: data \? 'none' : 'default'/.test(tex));
check('game: a CS2 bake\'s metalness is the mrw red channel, unscaled', /skMet = mrw\.r;/.test(render) && /metalnessFactor = mix\(mix\(metalnessFactor, skMet, skK\), 0\.0, skHnd\)/.test(render));
check('game: a CS2 bake\'s paint goes in as the albedo (no extra tint or gamma)', /vec3 paint = texture2D\(uSkPaint, suv\)\.rgb;/.test(render));
console.log(`${bad ? 'FAIL' : 'PASS'}: skin paint styles · ${ok}/${ok + bad}`); process.exit(bad ? 1 : 0);
