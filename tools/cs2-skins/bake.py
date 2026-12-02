# Bakes CS2 finishes for one game model (a gun or a star knife) from the user's own CS2 install, with Blender's Python
# (numpy + OpenImageIO): an offline re-implementation of CS2's weapon-finish composite (csgo_customweapon.vfx is not in
# the install, so each F_PAINT_STYLE is rebuilt from the paint material's parameters and the model's composite inputs).
# Per finish, in the model's HD UV0 layout (images: row 0 = v 0, the glTF convention; three.js flipY = false):
#   <kit>_paint.jpg  paint albedo, sRGB, AO + cavity baked in; on knives the handle (outside CS2's blade mask) is
#                    matte near-black paint (the game's black-handle rule)
#   <kit>_mrw.png    data: R paint metalness, G paint roughness, B wear rank (the wear float at which the paint is
#                    gone: the shader keeps paint where rank > wear), A paint coverage
# Legacy finishes (CS2 paints them in body_legacy's layout) are composited in that layout and resampled into HD UV0
# through the gun's lookup (legacy_lookup.py, transfer.py). Knives also get base maps (base/<knife>_color.jpg, _orm.jpg).
# usage: python3 -I bake.py <job.json>   (written by tools/import-cs2-skins.mjs). Prints one "RESULT {json}" per finish.
# job: {vpk, res, kind gun|knife, model, out, root, cache, composite, legacy_composite?, lut?, base?, wear_tex, finishes[], suffix?, force?}
# Only identifiers and logic live here; every texture and parameter is read from the install at run time.
import sys, os, json, math, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from vpk import VPK
import vtex
from imglib import load, resize, save, rgb, chan, srgb2lin, lin2srgb, smooth, dilate
from transfer import Lookup

job = json.load(open(sys.argv[1])); V = VPK(job['vpk']); RES = int(job['res']); KNIFE = job['kind'] == 'knife'
OUT = job['out']; os.makedirs(OUT, exist_ok=True)
_cache = {}
KNIFE_WEAR_K = 0.85   # knives lose paint faster than guns: measured on the light → heavy econ icons (Crimson Web, Lore, Autotronic: 18–32% of the knife changes; 0.4 gave 5–15%, 0.85 gives ~24%)
BAKE_V = job.get('bake_version', '')
LENS_GLASS = (0.012, 0.6)   # a scope lens in every finish: linear colour, roughness (dark dull glass; paint-mask guns only)


def tex(path, res=None, keep=False):
    """a texture from the VPK as float (H, W, C), resized to res (square) if given; patterns are capped at 2048"""
    key = (path, res)
    if key in _cache: return _cache[key]
    a = vtex.decode(V.read(vtex.compiled_name(path)))
    if res: a = resize(a, res)
    elif a.shape[0] > 2048: a = resize(a, 2048, int(a.shape[0] * 2048 / a.shape[1]))
    if keep or len(_cache) < 6: _cache[key] = a
    return a


def sample(img, u, v, clampu=False, clampv=False):
    h, w = img.shape[:2]; u = np.clip(u, 0, 0.9999) if clampu else u % 1.0; v = np.clip(v, 0, 0.9999) if clampv else v % 1.0
    x = u * w - 0.5; y = v * h - 0.5; x0 = np.floor(x).astype(np.int64); y0 = np.floor(y).astype(np.int64); fx = (x - x0)[..., None]; fy = (y - y0)[..., None]
    x1 = (x0 + 1) % w; y1 = (y0 + 1) % h; x0 %= w; y0 %= h
    return (img[y0, x0] * (1 - fx) + img[y0, x1] * fx) * (1 - fy) + (img[y1, x0] * (1 - fx) + img[y1, x1] * fx) * fy


def xform(u, v, scale, rot, off):
    r = math.radians(rot); c, s = math.cos(r), math.sin(r); u = u - 0.5; v = v - 0.5
    return (u * c - v * s) * scale + 0.5 + off[0], (u * s + v * c) * scale + 0.5 + off[1]


# The paint's metalness per F_PAINT_STYLE when the kit gives no metalness texture: 0 solid, 1 hydro, 2 spray, 6 custom
# are paint (dielectric); 3 anodized, 4 anodized multi, 5 anodized airbrush (fades) are coloured metal; 7 patina and 8
# gunsmith take it from the material mask (CS2's csgo_customweapon: masks R — the kit's own paint-by-number / masks
# texture when it overrides the model's, else the model's composite masks — is the patina (metal) part: metal 1 there,
# g_flPaintMetalness (default 0) elsewhere). 1.9.3: style 8 was a flat 0, then the pattern's alpha; in CS2 the gunsmith
# alpha is the paint's durability (0..½) and, above ½, where the gun's own base shows — never metal.
ANO_STRAND = 0.6   # anodized multi: the pattern alpha's strands as gloss (composite(): F 4)
STYLE_METAL = {0: 0.0, 1: 0.0, 2: 0.0, 3: 1.0, 4: 1.0, 5: 1.0, 6: 0.0, 7: 'mask', 8: 'mask'}


def patina_colour(cpat, C, wear, occ, cav, wtex):
    """CS2's patina colour (F_PAINT_STYLE 7, and 8's metal part) at the given wear: the pattern (linear, brightness
    applied) tinted by the patina colour — g_vColor1 when new, toward g_vColor2 with wear (toward g_vColor3 where oil
    rubs into cavities) — and, where the wear texture scratches through, g_vColor0 × the pattern's luminance.
    1.9.3: the baker used g_vColor0 × 0.85 everywhere — the scratch colour, not the patina: Highwayman black
    (g_vColor0 .44 grey), Kumicho Dragon grey (its g_vColor1 is the green-blue steel tint)."""
    sm = lambda e0, e1, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - e0) / (e1 - e0), 0, 1))
    oil = sm(0.0, 0.15, np.clip(cav * occ - wear * 0.1, 0, 1) + 0.08)
    c_pat = C[1] * (1 - wear) + C[2] * wear; c_oil = C[1] * (1 - wear ** 0.5) + C[3] * wear ** 0.5
    tint = c_oil * (1 - oil[..., None]) + c_pat * oil[..., None]
    patina = tint * cpat
    lum = (cpat @ np.array([0.2125, 0.7154, 0.0721], np.float32))[..., None]
    pb = sm(0.1, 0.2, wtex * occ * cav * cav * wear)[..., None]
    return patina * (1 - pb) + C[0] * lum * pb


def is_default(p): return (not p) or '/default/' in p or os.path.basename(p).startswith('default_')


class Layout:
    """a model's composite inputs at one resolution (the HD/knife layout, or a gun's legacy layout)"""
    def __init__(self, comp, res, island=None):
        self.res = res; self.uvscale = comp['uvscale']; self.len = comp['len']
        ao = tex(comp['ao'], res, True); self.occ = chan(ao, 1, 1.0); self.cav = chan(ao, 0, 1.0); self.edge = chan(ao, 3, 1.0) if ao.shape[2] > 3 else 1 - 0 * self.cav
        # the AO texture's alpha is CS2's paint mask for the pattern styles (see paint_mask()); None where the model has none
        self.mask = chan(ao, 3, 0.0) if ao.shape[2] > 3 else None
        m = tex(comp['masks'], res, True); self.mr, self.mg, self.mb = chan(m, 0), chan(m, 1), chan(m, 2)
        self.comp = comp; self._pos = None
        v, u = np.mgrid[0:res, 0:res].astype(np.float32); self.u = (u + 0.5) / res; self.v = (v + 0.5) / res
        self.island = island if island is not None else ((self.occ > 0.01) | (self.mr + self.mg + self.mb > 0.01))

    def pos(self):
        if self._pos is None: self._pos = tex(self.comp['pos'], self.res, True)
        return self._pos


MASK_STYLES = (1, 2, 3, 4, 5)   # hydrographic, spray, anodized, anodized multicolour, anodized airbrush


def lens_mask():
    """(RES, RES) 0/1 or None: the scope's glass — the lookup's flagged discs plus the job's lens_discs ([u, v, r] at 1024²)"""
    if 'lens' not in _cache:
        m = lut.lens() if lut is not None else np.zeros((RES, RES), np.float32)
        yy, xx = np.mgrid[0:RES, 0:RES]; k = RES / 1024.0
        for u, v, r in job.get('lens_discs') or []: m = np.maximum(m, (np.hypot(xx + 0.5 - u * k, yy + 0.5 - v * k) <= r * k).astype(np.float32))
        _cache['lens'] = m if m.any() else None
    return _cache['lens']


def paint_mask(L, f):
    """-> (H, W) 1 where this finish's paint lies, 0 where CS2 keeps the gun's own base; None = no mask for this finish.
    CS2 (as CS:GO's customweapon shader) blends the paint out by the alpha of the model's composite AO texture: the
    parts a pattern style does not paint. On the AWP that is the scope, its rings and mount, the barrel, the bolt, the
    bipod, the magazine, the cheek rest and the butt pad: every hydrographic / anodized / fade AWP econ icon shows them
    in the gun's own dark metal and rubber, the finish on the stock's body alone (1.9.4: the bake painted the whole gun —
    AWP | Fade's scope pink and its butt pad silver, Man-o'-war's scope and barrel gold, Lightning Strike's purple).
    (0.58 – 0.68: the blend edge of CS:GO's shader, from memory; the AWP's alpha is 0 or 1 on 95 % of its texels.)
    Custom and gunsmith finishes (their artwork covers every part and its own alpha is something else), patinas (their
    material mask, composite()) and solid finishes that bring their own paint-by-number masks are not masked.
    Only for the models the job names (job paint_mask, tools/cs2-skins/models.mjs PAINT_MASK): the other guns' looks
    were approved as they are baked."""
    if KNIFE or not job.get('paint_mask') or L.mask is None: return None
    F = int(f['F'])
    if F not in MASK_STYLES and not (F == 0 and not f['params'].get('g_bOverrideDefaultMasks')): return None
    t = np.clip((L.mask - 0.58) / 0.10, 0, 1)
    # ... and only on the model's first material (masks R: the AWP's stock): its muzzle clamp and bipod feet are open in
    # the alpha too (masks B), yet BOOM's, Lightning Strike's, Man-o'-war's and Fade's icons show them plain (only
    # Electric Hive's are purple there — not reproduced)
    return ((1 - t * t * (3 - 2 * t)) * np.clip(L.mr, 0, 1)).astype(np.float32)


def colours(P):
    return [srgb2lin(np.array((P.get(f'g_vColor{i}') or [1, 1, 1, 1])[:3], np.float32)) for i in range(4)]


def chain(C, p):   # colour 0, then toward colours 1..3 by pattern R, G, B (hydro / spray / anodized-multi)
    c = np.broadcast_to(C[0], p.shape[:2] + (3,)).copy()
    for k in range(3): c = c * (1 - p[..., k:k + 1]) + C[k + 1] * p[..., k:k + 1]
    return c


def chain1(vals, p):
    c = np.full(p.shape[:2], vals[0], np.float32)
    for k in range(3): c = c * (1 - p[..., k]) + vals[k + 1] * p[..., k]
    return c


def uvtex0(path, L, pat_uv):   # a texture in the pattern's coordinates
    if pat_uv == 'uv' or pat_uv is None: return tex(path, L.res)
    return sample(tex(path), *pat_uv)


def composite(L, f):
    """-> layers (H, W, 8): paint rgb (linear), metal, rough, wear driver e, coverage, occlusion"""
    P, T, F = f['params'], f['tex'], int(f['F']); u, v = L.u, L.v
    ign = int(P.get('g_bIgnoreWeaponSizeScale', 0)); scale = float(P.get('g_flPatternTexCoordScale', 1)) * (1.0 if ign else L.uvscale * 2.0)   # (×2: calibrated by eye against the econ icons)
    rot = float(P.get('g_flPatternTexCoordRotation', 0)); off = (P.get('g_vPatternTexCoordOffset') or [0, 0])[:2]
    bright = float(P.get('g_flColorBrightness', 1)); C = colours(P)
    occ = L.occ
    if P.get('g_bOverrideAmbientOcclusion') and not is_default(T.get('g_tFinalAmbientOcclusion')): occ = chan(tex(T['g_tFinalAmbientOcclusion'], L.res), 0, 1.0)
    mr, mg, mb = L.mr, L.mg, L.mb
    pbn = T.get('g_tPaintByNumberMasks') if P.get('g_bOverrideDefaultMasks') else (T.get('g_tMasks') if not is_default(T.get('g_tMasks')) else None)
    if pbn and not is_default(pbn): m = tex(pbn, L.res); mr, mg, mb = chan(m, 0), chan(m, 1), chan(m, 2)
    pat_uv = None; pat = None
    pt = T.get('g_tPattern')
    if F in (6, 8) and not pt: F = 0                   # (a custom/gunsmith kit with no pattern texture, e.g. the AK's Nouveau Rouge: its colours on the paint-by-number masks, as a solid)
    if F in (6, 8):                                    # custom / gunsmith: the pattern is the artwork, in the model's UVs
        if abs(scale - 1) < 1e-6 and abs(rot) < 1e-6 and abs(off[0]) + abs(off[1]) < 1e-6: pat = tex(pt, L.res); pat_uv = 'uv'
        else: uu, vv = xform(u, v, scale, rot, off); pat = sample(tex(pt), uu, vv); pat_uv = (uu, vv)
    elif F in (2, 5):                                  # spray / airbrush: projected through the model's position map
        pos = L.pos(); pu, pv = 1 - pos[..., 2], 1 - pos[..., 1]
        uu, vv = xform(pu, pv, scale, -rot, off)        # (rotation sense mirrored vs our position-map axes: calibrated against the knife Fade icons)
        if F == 5:                                     # (the fade spans the painted part: CS2's exact projection is unknown)
            pm = paint_mask(L, f)
            live = (mr > .5) & L.island if KNIFE else L.island if pm is None else L.island & (pm > .5) & getattr(L, 'uvcover', True)
            lo, hi = np.percentile(uu[live], [2, 98]) if live.any() else (0, 1)
            if pm is None: uu = 0.05 + 0.95 * (hi - uu) / max(1e-4, hi - lo)
            else: uu = 0.18 + 0.80 * (uu - lo) / max(1e-4, hi - lo)
            # (a masked gun — the AWP: the fade spans the painted stock, colour 1 at its front to colour 3 at the butt,
            #  as AWP | Fade's econ icon: gold by the barrel, pink at the grip, purple-blue at the butt; calibrated on it)
            pat = sample(tex(pt), uu, vv * 0 + 0.5, True, True)
        else: pat = sample(tex(pt), uu, vv)
    elif F in (1, 4, 7):
        uu, vv = xform(u, v, scale, rot, off); pat = sample(tex(pt), uu, vv); pat_uv = (uu, vv)
    if pat is not None and pat.shape[2] < 3: pat = np.repeat(pat[..., :1], 3, 2)
    ramp = T.get('g_tCaseHardeningColorRamp')
    if F == 7 and pat is not None and P.get('F_CASE_HARDENING') and P.get('F_SEPARATE_CHANNEL_INPUTS') and ramp and not is_default(ramp):
        # case-hardened patina (Rainbow Spoon, Heat Treated): the pattern is data, not colour — its R picks the place
        # along the kit's colour ramp, G across it; the ramp's colour is the patina's picture. 1.9.3: the data drawn as
        # colour (Rainbow Spoon neon green / magenta where CS2 is dark blue-teal steel).
        rc = sample(tex(ramp)[..., :3], pat[..., 0], pat[..., 1], True, True)
        pat = np.concatenate([rc, pat[..., 3:]], 2) if pat.shape[2] > 3 else rc
    metal_d = STYLE_METAL.get(F, 0.0)
    if F == 0:                                         # solid: colour 0, colours 1..3 on the model's mask channels R, G, B
        pc = np.broadcast_to(C[0], u.shape + (3,)).copy()
        for c_, m_ in ((C[1], mr), (C[2], mg), (C[3], mb)): pc = pc * (1 - m_[..., None]) + c_ * m_[..., None]
    elif F in (1, 2): pc = chain(C, pat)
    elif F == 3: pc = np.broadcast_to(C[0] * bright, u.shape + (3,)).copy()
    elif F in (4, 5): pc = chain(C, pat) * bright
    elif F == 6: pc = srgb2lin(pat[..., :3]) * bright
    elif F in (7, 8):                                  # patina / gunsmith (CS2's csgo_customweapon, at the finish's lowest wear):
        mx = np.clip(mr, 0, 1)[..., None]               # masks R = the patina (metal) part; g_nColorAdjustmentMode 1 puts
        mode = int(P.get('g_nColorAdjustmentMode', 1) or 0)   # the brightness on the whole pattern, 0 on the metal part only
        cpat = np.maximum(srgb2lin(pat[..., :3]), 0) * (1 + (bright - 1) * np.maximum(mx, float(mode)))
        wear0 = float(np.clip((f.get('wear') or [0])[0], 0, 1)); wtx = sample(tex(job['wear_tex'], keep=True)[..., :1], u * 1.6, v * 1.6)[..., 0]
        pat_c = patina_colour(cpat, C, wear0, occ, L.cav, wtx)
        pc = pat_c if F == 7 else cpat * (1 - mx) + pat_c * mx   # gunsmith: the custom-paint artwork off the mask, patina on it
    else: raise ValueError(f'paint style {F} not supported')
    pc = np.clip(pc, 0, 1)
    pearl = abs(float(P.get('g_flPearlescentScale', 0) or 0))
    if pearl > 0 and F in (6, 8):                      # pearlescent (Printstream): CS2 turns the hue with the view angle, which
        pm = T.get('g_tPearlescenceMask')              # averages to a neutral pearl in the icons; the bake keeps that average
        mk = chan(uvtex0(pm, L, pat_uv), 0, 1.0) if (pm and not is_default(pm) and (P.get('F_PEARLESCENCE_MASK') or P.get('g_bUsePearlescenceMask'))) else np.ones(u.shape, np.float32)
        lum = (pc @ np.array([0.2126, 0.7152, 0.0722], np.float32))[..., None]
        d = (np.clip(mk * min(1.0, pearl / 20.0), 0, 1) * 0.85)[..., None]; pc = pc * (1 - d) + lum * d
    # paint metalness / roughness
    def uvtex(path):
        if pat_uv == 'uv' or pat_uv is None: return tex(path, L.res)
        return sample(tex(path), *pat_uv)
    if metal_d == 'mask':                              # patina / gunsmith: metal on the material mask, g_flPaintMetalness off it
        m0 = float(P.get('g_flPaintMetalness', 0) or 0) if F == 8 else 0.0; mxx = np.clip(mr, 0, 1)
        metal = (mxx + m0 * (1 - mxx)).astype(np.float32)
    elif 'g_flPaintMetalness' in P: metal = np.full(u.shape, float(P['g_flPaintMetalness']), np.float32)
    elif 'g_vPaintMetalness' in P and pat is not None and F in (1, 2): metal = chain1([float(x) for x in P['g_vPaintMetalness'][:4]], pat)
    else: metal = np.full(u.shape, metal_d, np.float32)
    if (P.get('F_METALNESS_TEXTURE') or P.get('g_bUseMetalness')) and not is_default(T.get('g_tPaintMetalness')): metal = chan(uvtex(T['g_tPaintMetalness']), 0)
    rough = np.full(u.shape, float(P.get('g_flPaintRoughness', 0.5 if F in (6, 8) else 0.45)), np.float32)
    if P.get('F_ROUGHNESS_PER_COLOR') and 'g_vPaintRoughness' in P and pat is not None: rough = chain1([float(x) for x in P['g_vPaintRoughness'][:4]], pat)
    if (P.get('F_ROUGHNESS_TEXTURE') or P.get('g_bUseRoughness')) and not is_default(T.get('g_tPaintRoughness')): rough = chan(uvtex(T['g_tPaintRoughness']), 0)
    if F == 4 and pat is not None and pat.shape[2] > 3 and not (P.get('F_ROUGHNESS_TEXTURE') or P.get('g_bUseRoughness')):
        # 1.9.4 knives: anodized multi (Doppler, Gamma Doppler, their gems, Marble Fade) — the pattern's alpha is its smoke
        # strands (smoke / smoke2: .1 – .4, the fine wisps the econ icons show as bright streaks over the colour); its colour
        # channels pick the colours (chain), so the alpha is the finish's gloss: a strand polished, between them duller.
        # The strands catch the light as CS2's do (the icons' white wisps), the kit's g_flPaintRoughness on average (×1 at
        # the pattern's mean). ANO_STRAND = how far (.6: a strand at ×.55, the dullest at ×1.7).
        a = pat[..., 3]; lo, hi = float(np.percentile(a, 2)), float(np.percentile(a, 98))
        if hi - lo > 0.04:
            t = np.clip((a - lo) / (hi - lo), 0, 1); rough = rough * (1 + ANO_STRAND * 1.9 * (float(t.mean()) - t)).astype(np.float32)
    # wear driver: low = worn first (CS2's shared wear texture, pushed down in cavities and on edges)
    wt = tex(job['wear_tex'], keep=True)[..., :1]; ws = 1.0 if KNIFE else 1.6
    w = sample(wt, u * ws, v * ws)[..., 0]
    e = (w * (0.6 + 0.4 * occ) + 0.3 * (1 - L.edge) - 0.15) if KNIFE else (w * (0.55 + 0.45 * occ) + 0.25 * (1 - L.cav))
    cover = (mr if KNIFE or F == 7 else np.ones_like(u)).astype(np.float32)
    pm = paint_mask(L, f)
    if pm is not None: cover = cover * pm              # (the parts CS2's pattern styles leave unpainted: paint_mask())   # (patina: CS2 keeps the gun's own base off the material
    # mask — the Sawed-Off | Highwayman's wooden pump and stock, Rainbow Spoon's grips; 1.9.3 painted the pattern there)
    return np.concatenate([pc, metal[..., None], rough[..., None], e[..., None], cover[..., None], occ[..., None]], 2).astype(np.float32)


def finalize(layers, island, path_paint, path_mrw, under=None):
    pc, metal, rough, e, cover, occ = layers[..., :3], layers[..., 3], layers[..., 4], layers[..., 5], layers[..., 6], layers[..., 7]
    painted = island & (cover > 0.5)
    es = np.sort(e[painted][::3]) if painted.any() else np.array([0.0, 1.0], np.float32)
    cdf = np.searchsorted(es, e).astype(np.float32) / max(1, len(es))
    p, k = 1.5, (float(job.get('knife_wear_k', KNIFE_WEAR_K)) if KNIFE else 0.4)
    rank = np.clip((cdf / k) ** (1 / p) + 0.02, 0, 1)            # paint is gone where rank < wear: about k·wear^1.5 of the paint is lost (calibrated
                                                                  # against the light / heavy econ icons: guns 0.4, ~29% at 0.8; knives KNIFE_WEAR_K)
    aof = (0.4 + 0.6 * occ) if KNIFE else (0.35 + 0.65 * occ)
    alb = pc * aof[..., None]
    if KNIFE:   # the handle: matte near-black "paint", never worn, never metal (black-handle rule; Lore inlays are masked out)
        k = np.clip(cover, 0, 1); hb = (1 - k)
        alb = alb * k[..., None] + (0.045 * aof)[..., None] * hb[..., None]
        metal = metal * k; rough = rough * k + 0.7 * hb; rank = rank * k + hb; cov = island.astype(np.float32)
    else: cov = np.clip(cover, 0, 1) * island
    if under is not None and not KNIFE:
        # where this finish leaves a part unpainted CS2 shows the weapon's SUBSTRATE (the composite inputs' colour and
        # rough / metal maps: the AWP's a neutral dark gunmetal), never the default finish — whose olive green is itself a
        # paint on that substrate. The game's base texture is the default finish's look, so with coverage 0 an unpainted
        # scope drew default green (owner: "some scopes are default green"). The substrate is written into the bake there
        # (coverage 1, never worn); `under` = (linear rgb, metal, rough, keep) — keep 0 where the game's own base must
        # show (the scope's lenses: glass).
        sub, sm, sr, keep, lens = under; w = np.clip(cover, 0, 1)[..., None]; k1 = w[..., 0]
        alb = alb * w + sub * aof[..., None] * (1 - w); metal = metal * k1 + sm * (1 - k1); rough = rough * k1 + sr * (1 - k1)
        rank = rank * k1 + (1 - k1); cov = keep * island
        if lens is not None:
            # the scope's lenses (owner: "rear glass of the scope has some color in all of the skins"): the game's base
            # there is mirror-smooth glass (roughness .09), which drew the sky and the studio sweep as a coloured
            # patch — and the HD finishes painted it. Every finish gets the same dark, dull glass: no paint, no metal.
            g = lens > 0.5; alb[g] = LENS_GLASS[0]; metal[g] = 0.0; rough[g] = LENS_GLASS[1]; rank[g] = 1.0; cov = np.where(g, island.astype(np.float32), cov)
    mrw = np.stack([metal, rough, rank, cov], -1)
    a1, _ = dilate(np.concatenate([lin2srgb(alb), mrw[..., :3]], 2), island, 8)
    srgb, mrw3 = a1[..., :3], a1[..., 3:6]
    mrw = np.concatenate([mrw3, cov[..., None]], 2)
    save(path_paint + '.tmp.jpg', srgb, quality=90); os.replace(path_paint + '.tmp.jpg', path_paint)
    save(path_mrw + '.tmp.png', mrw); os.replace(path_mrw + '.tmp.png', path_mrw)
    # three representative colours of the paint (for the built-in fallback pick) and its coverage
    sel = painted & (cover > 0.5)
    if KNIFE: sel = sel & (layers[..., 6] > 0.5)
    px = pc[sel][::max(1, int(sel.sum() // 20000))] if sel.any() else np.zeros((3, 3), np.float32)
    lum = px @ np.array([0.2126, 0.7152, 0.0722], np.float32); o = np.argsort(lum); parts = np.array_split(px[o], 3)
    pal = ['#' + ''.join(f'{int(round(float(c) * 255)):02x}' for c in lin2srgb(q.mean(0) if len(q) else np.zeros(3))) for q in parts]
    sat = px.max(1) - px.min(1) if len(px) else np.zeros(1); top = px[sat >= np.quantile(sat, 0.95)] if len(px) > 20 else px   # the most colourful 5%: stripes, accents
    acc = '#' + ''.join(f'{int(round(float(c) * 255)):02x}' for c in lin2srgb(top.mean(0) if len(top) else np.zeros(3)))
    return dict(pal=pal, accent=acc, cover=round(float(cov[island].mean()) if island.any() else 0.0, 4), metal=round(float(metal[sel].mean()) if sel.any() else 0.0, 3), rough=round(float(rough[sel].mean()) if sel.any() else 0.0, 3))


def relief_tex(f):
    """the finish's own normal map (CS2: F_OVERRIDE_NORMAL on the old paints, g_bUseNormalMap on the new ones — the
    engraving of Gungnir, Chrome Cannon's raised scrollwork), or None: no map, the default / template flat one, or
    switched off"""
    P, n = f['params'], f['tex'].get('g_tNormal')
    if not n or is_default(n) or '/templates/' in n: return None
    if 'g_bUseNormalMap' in P and not P['g_bUseNormalMap']: return None
    return n if (P.get('F_OVERRIDE_NORMAL') or P.get('g_bUseNormalMap')) else None


def own_normal():
    """the HD gun's own normal map (x, y, z; flat where the install has none): the default material's, beside its
    rough / metal map (weapons/models/<gun>/materials/<gun>_default_normal_*)"""
    if 'own_n' not in _cache:
        d = os.path.dirname(job['composite']['metal']) + '/'
        c = sorted(p for p in V.find(d, '.vtex_c') if '/' not in p[len(d):] and '_normal_' in p[len(d):] and 'default' in p[len(d):])
        _cache['own_n'] = decode_normal(resize(vtex.decode(V.read(c[0])), RES)) if c else np.broadcast_to(np.array([0, 0, 1], np.float32), (RES, RES, 3)).copy()
        print(f"{job['model']}: the gun's own normal map: {c[0] if c else 'none (flat)'}", flush=True)
    return _cache['own_n']


def decode_normal(a):
    """CS2's compiled normal maps hold two channels, hemi-octahedral (checked on the AWP's own: this decode gives the
    exported glTF normal map within .02): x = (r + g) / 2, y = (r - g) / 2 of the -1..1 values, z = 1 - |x| - |y|"""
    if a.shape[2] >= 3 and float(np.abs(a[..., 2] - 0.5).mean()) > 0.2: n = a[..., :3] * 2 - 1   # (a plain x, y, z picture)
    else:
        fx, fy = a[..., 0] * 2 - 1, a[..., 1] * 2 - 1; x, y = (fx + fy) / 2, (fx - fy) / 2; n = np.stack([x, y, 1 - np.abs(x) - np.abs(y)], -1)
    return (n / np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-6)).astype(np.float32)


lut = Lookup(job['lut'], RES) if job.get('lut') else None
hd = Layout(job['composite'], RES, island=lut.hd_cover if lut is not None else None)
leg = None
if KNIFE and job.get('base'):   # CS2's own knife base maps (replacing the pale CS:GO texture + constant gloss of the first-person knives)
    # (CS2's own knife material uses the flat default normal map, so there is no base normal map to bake)
    b = job['base']; bdir = os.path.join(job['root'], 'base'); os.makedirs(bdir, exist_ok=True)
    pc_, po_ = os.path.join(bdir, f"{job['model']}_color.jpg"), os.path.join(bdir, f"{job['model']}_orm.jpg")
    # (3b) An ORM whose three channels agree everywhere is no ORM: the Karambit's installed base_orm.jpg was its colour
    # picture's grey three times (R = G = B ≈ .29 — fp-view.js now refuses such a map and keeps the set's own look). Its
    # CS2 inputs are right (g_tMetalness = karam_rough: R rough .57, G metal .27; AO G .76), so such a file is baked again
    # however its marker reads, and a bake that would write one stops instead of installing it.
    def flat3(a, tol=2 / 255): return a.ndim == 3 and a.shape[2] >= 3 and float(np.abs(a[..., 0] - a[..., 1]).mean()) <= tol and float(np.abs(a[..., 1] - a[..., 2]).mean()) <= tol   # (on average: a JPEG's chroma noise puts single texels far apart)
    stale = os.path.exists(po_) and flat3(load(po_)[..., :3])
    if stale: print(f"{job['model']}: base ORM has equal channels: baked again", flush=True)
    if job.get('force') or job.get('base_force') or stale or not (os.path.exists(pc_) and os.path.exists(po_)):
        col = rgb(tex(b['color'], RES)); mt = tex(b['metal'], RES)   # metal texture: R roughness, G metalness
        if b.get('metal') == b.get('color') or mt.shape[2] < 2: raise SystemExit(f"{job['model']}: g_tMetalness is not a rough / metal map ({b.get('metal')}, {mt.shape[2]} channels)")
        orm = np.stack([hd.occ, chan(mt, 0, 0.5), chan(mt, 1, 0.0)], -1)
        if flat3(orm, 1e-4): raise SystemExit(f"{job['model']}: the base ORM came out with three equal channels — not written")
        c2, _ = dilate(np.concatenate([col, orm], 2), hd.island, 8)
        save(pc_ + '.tmp.jpg', c2[..., :3]); os.replace(pc_ + '.tmp.jpg', pc_); save(po_ + '.tmp.jpg', c2[..., 3:6]); os.replace(po_ + '.tmp.jpg', po_)
        open(os.path.join(bdir, f".{job['model']}.v"), 'w').write(BAKE_V)
    print('RESULT ' + json.dumps(dict(base=job['model'])), flush=True)
for f in job['finishes']:
    t0 = time.time(); kit = f['kit']; sfx = job.get('suffix', ''); pp = os.path.join(OUT, f'{kit}_paint{sfx}.jpg'); pm = os.path.join(OUT, f'{kit}_mrw{sfx}.png')
    side = os.path.join(job['cache'], f"{job['model']}_{kit}_{RES}.json")   # (results of earlier runs: a re-run skips finished finishes)
    if not job.get('force') and os.path.exists(pp) and os.path.exists(pm) and os.path.exists(side):
        try: old = json.load(open(side))
        except Exception: old = {}
        if old.get('v') == BAKE_V: print('RESULT ' + json.dumps(old), flush=True); continue
    try:
        # (a pattern-style paint from CS2's weapons/paints/legacy folder without items_game's use_legacy_model — AWP | Fade:
        #  its econ icon shows the legacy layout's paint mask (scope, rings and mount plain); the HD layout's would paint them)
        old = bool(f.get('legacy')) or (bool(job.get('paint_mask')) and lut is not None and bool(job.get('legacy_composite')) and int(f['F']) in MASK_STYLES and '/paints/legacy/' in (f.get('src') or ''))
        if old and not KNIFE:
            if lut is None or not job.get('legacy_composite'): raise RuntimeError('legacy finish but no legacy lookup / composite inputs')
            if leg is None: leg = Layout(job['legacy_composite'], min(2048, RES * 2), island=None)
            if leg.res != lut.legacy_cover.shape[0]:
                cov = resize(lut.legacy_cover[..., None].astype(np.float32), leg.res)[..., 0] > 0.5
            else: cov = lut.legacy_cover
            leg.uvcover = cov                           # (the legacy mesh's own texels: a masked fade spans these — composite(), F 5)
            layers = composite(leg, f)
            layers, _ = dilate(layers, cov, 6)
            if job.get('dump_legacy'):   # (check renders: the finish in CS2's legacy layout, before the move)
                save(os.path.join(job['dump_legacy'], f'{kit}_legacy_paint.png'), lin2srgb(layers[..., :3] * (0.35 + 0.65 * layers[..., 7:8])))
            layers = lut.apply(layers)
            if job.get('legacy_far', 'paint') != 'paint': layers[..., 6] *= lut.valid
            # (default 'paint': HD texels whose nearest legacy point is farther than 2% of the gun — parts CS2 remodelled,
            #  e.g. the Five-SeveN grip — take the paint of that nearest same-facing point instead of showing bare base)
        else: layers = composite(hd, f)
        keep = lut.keep(old, int(f['F'])) if lut is not None and not KNIFE else None
        under = None
        if job.get('paint_mask') and not KNIFE:
            if 'sub' not in _cache:
                mt = tex(job['composite']['metal'], RES)   # (R roughness, G metalness, as the knives' base maps)
                _cache['sub'] = (srgb2lin(rgb(tex(job['composite']['color'], RES))), chan(mt, 1, 0.0), chan(mt, 0, 0.5))
            under = _cache['sub'] + (keep if keep is not None else np.ones((RES, RES), np.float32), lens_mask())
        elif keep is not None: layers[..., 6] *= keep   # (scope lenses, the SSG 08's scope: CS2's base)
        r = finalize(layers, hd.island, pp, pm, under)
        # the finish's relief (first person: dist/skin-render.js): <kit>_nrm.jpg in the HD layout, x y z as 0..1.
        # 'replace': a paint made for the HD mesh — its map is the whole gun's (the gun's own detail with the relief on
        # it), drawn instead of the gun's; 'add': an old paint — its map holds the engraving alone on the flat old
        # mesh, moved to the HD layout (its lean turned into each HD island's frame) and laid over the gun's own.
        nt = relief_tex(f) if job.get('relief') and not KNIFE else None; pn = os.path.join(OUT, f'{kit}_nrm{sfx}.jpg')
        if nt:
            if old:   # the engraving's lean added to the gun's own normal's (its z kept: the detail tilts the gun's surface)
                nm = lut.apply_normal(decode_normal(tex(nt, leg.res))); own = own_normal(); mode = 'add'
                nm = np.concatenate([own[..., :2] + nm[..., :2], own[..., 2:3]], -1); nm = nm / np.maximum(np.linalg.norm(nm, axis=-1, keepdims=True), 1e-6)
            else: nm = decode_normal(tex(nt, RES)); mode = 'replace'
            nm = np.where(hd.island[..., None], nm, np.array([0, 0, 1], np.float32)); nm, _ = dilate(nm, hd.island, 4)
            save(pn + '.tmp.jpg', nm * 0.5 + 0.5, quality=95); os.replace(pn + '.tmp.jpg', pn); r['nrm'] = mode
        elif os.path.exists(pn): os.remove(pn)
        r.update(kit=kit, ok=True, s=round(time.time() - t0, 2), v=BAKE_V)
    except Exception as ex:
        r = dict(kit=kit, ok=False, error=f'{type(ex).__name__}: {ex}')
    if r.get('ok'): os.makedirs(job['cache'], exist_ok=True); open(side, 'w').write(json.dumps(r))
    print('RESULT ' + json.dumps(r), flush=True)
    for k in [k for k in _cache if k[1] is None and k[0] != job['wear_tex']]: _cache.pop(k)   # patterns: per finish
