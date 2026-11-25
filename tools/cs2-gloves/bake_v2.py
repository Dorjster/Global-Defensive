# The newer CS2 glove shader (csgo_customglove_preview.vfx, the "volatile" finishes) rebuilt for tools/cs2-gloves/bake.py:
# g_tLayerId RGB = weights of layers 1-3, layer 4 where RGB is 0 (not v1's order: checked against CS2's icons, layers()); g_tTintId (8-bit) = id 1..8 (which eighth of 0..1) -> g_vId<id>Color
# (A = how much of it, where the textile's alpha lets colour in: the id colour shaded by the textile); per layer a tiled
# textile g_tSurface<i> (colour + normal, A = its tint mask) with brightness / contrast / saturation and tint (the tint's
# hue at the textile's brightness); g_tPattern on the ids with
# g_bId<id>Pattern (F_PATTERN: printed into the textile, F_PATTERN_PAINT: painted on it; A = coverage; a translucency
# pattern takes its colour from TexturePatternColor), g_tPatternProperties G = its roughness; g_tObjectProperties
# R = ambient occlusion, G = edges. An approximation (the shader is not in the install). No Valve data lives here.
import numpy as np
import tex as T
from imglib import srgb2lin
from bake import P, vec, default_tex, sample, xform, hemi, detail_blend, lum, sat


def layers(m):
    # v2's layer ids: R, G, B = layers 1, 2, 3, layer 4 where all are 0. (v1's mask is the other way round, bake.weights:
    # with v1's order the driver gloves lose their brocade / argyle / embroidery and Violet Beadwork its beads.)
    w = np.stack([m[..., 0], m[..., 1], m[..., 2], np.clip(1 - m[..., 0] - m[..., 1] - m[..., 2], 0, 1)], -1)
    return w / np.maximum(w.sum(-1, keepdims=True), 1e-4)


# (3b) A layer's tiled textile normal, unbiased. The v2 finishes' baked normals leaned one way over the whole glove: the
# encoded x and y averaged 145-177 instead of 128 (v1's: 126-128), so every v2 glove was lit as if tilted toward one
# corner. The volatile_02 textiles (leather_full_grain_normal, suede_normal…) are 4-channel DXT5nm-style maps: x in
# ALPHA, y in green, red = blue another value (means .45-.88 — suede_damage_normal .88); hemi() read that red as x, a
# slope of up to 40° everywhere. So a map with red = blue is decoded from (A, G) as a plain tangent normal, any other as
# CS2's hemi-octahedral RG (the 2-channel stitches / carbon maps, centred at .5); then the texture's mean slope (over the
# whole texture, before tiling: a tiling height field's slopes average zero) is taken out, and it is sampled.
def textile_normal(a, uv):
    if a.ndim == 3 and a.shape[2] >= 4 and float(np.abs(a[..., 0] - a[..., 2]).max()) < 0.02:
        x = a[..., 3] * 2 - 1; y = a[..., 1] * 2 - 1; n = np.stack([x, y, np.sqrt(np.clip(1 - x * x - y * y, 0, 1))], -1)
    else: n = hemi(a)
    s = n[..., :2] / np.maximum(n[..., 2:3], 0.05); s = s - s.reshape(-1, 2).mean(0)
    n = np.concatenate([s, np.ones_like(s[..., :1])], -1); n = n / np.linalg.norm(n, axis=-1, keepdims=True)
    return sample(n * 0.5 + 0.5, *uv) * 2 - 1   # (sampled as a picture, decoded back: bilinear between texels as before)


def bake_v2(C, f):
    t = f['tex']; R = C.R
    W = layers(C.uvmap(t['g_tLayerId']))
    if t.get('g_tTintId'):
        a = T.load(C.V, t['g_tTintId'])[..., 0]; h, w = a.shape   # nearest texel: ids must not blend
        tid = a[np.minimum((C.v * h).astype(np.int64), h - 1), np.minimum((C.u * w).astype(np.int64), w - 1)]
        idx = np.clip(np.floor(tid * 8), 0, 7).astype(np.int64)   # (id = which eighth of 0..1 the value falls in: maps hold 18, 49, 77 … or 31, 61, 107 … levels)
    else: idx = np.zeros((R, R), np.int64)
    col = np.zeros((R, R, 3), np.float32); tmask = np.zeros((R, R), np.float32); shade = np.zeros((R, R), np.float32); rough = np.zeros((R, R), np.float32); metal = np.zeros((R, R), np.float32); dnx = np.zeros((R, R, 3), np.float32)
    for i in range(1, 5):
        w = W[..., i - 1]
        if w.max() < 1e-3 or default_tex(t.get(f'g_tSurface{i}')): continue
        sc = vec(f, f'g_vUvScale{i}', (1, 1, 0, 0))[:2]; off = vec(f, f'g_vUvOffset{i}', (0, 0, 0, 0))[:2]
        uv = xform(C.u, C.v, (sc[0] or 1, sc[1] or 1), 0, off)
        sa = sample(T.load(C.V, t[f'g_tSurface{i}']), *uv); s = srgb2lin(sa[..., :3])
        m = float(lum(s).mean()) or 1e-3
        # (1.9.3) A textile's ALPHA says where it takes colour (its tint mask): ~.8-1 on the plain leathers, suedes, ponte,
        # plastic; 0 on the printed ones (brocade, beadwork), which keep their own colours. And its shading (brightness over
        # its mean) is what an id colour keeps.
        tmask += w * (sa[..., 3] if sa.shape[2] > 3 else 1.0); shade += w * np.clip(lum(s) / m, 0, 2.5)
        c = (s - m) * float(P(f, f'g_fSurfaceColorContrast{i}', 1)) + m
        c = sat(c, float(P(f, f'g_fSurfaceColorSaturation{i}', 1))) * float(P(f, f'g_fSurfaceColorBrightness{i}', 1))
        tint = vec(f, f'g_vSurfaceColorTint{i}'); tl = srgb2lin(np.array(tint[:3], np.float32))
        # The tint: its hue at the textile's own brightness (a white tint leaves the textile's colours, e.g. Plum Quill's
        # ostrich). (1.9.3: a tint with alpha 0 multiplied the textile instead — a dark tint on a dark textile came out
        # black: Specialist Gloves | Tortue's velvet black, not CS2's royal blue.)
        if min(tint[:3]) < 0.98: c = tl / max(float(lum(tl)), 1e-3) * lum(c)[..., None]
        col += w[..., None] * np.clip(c, 0, 1)
        r0 = vec(f, f'TextureSurfaceRoughness{i}', (0.6, 0.6, 0.6, 0))[0] if f'TextureSurfaceRoughness{i}' in f['params'] else 0.6
        rough += w * r0; metal += w * (vec(f, f'TextureSurfaceMetalness{i}', (0, 0, 0, 0))[0] if f'TextureSurfaceMetalness{i}' in f['params'] else 0)
        if not default_tex(t.get(f'g_tSurfaceNormal{i}')): dnx += w[..., None] * textile_normal(T.load(C.V, t[f'g_tSurfaceNormal{i}']), uv)
        else: dnx += w[..., None] * np.array([0, 0, 1], np.float32)
    if int(P(f, 'F_TINT_ID', 0)):
        ids = np.array([vec(f, f'g_vId{i}Color') for i in range(1, 9)], np.float32); ic = srgb2lin(ids[:, :3]); ia = ids[:, 3]
        # An id colour IS the colour where it applies (its alpha × the textile's tint mask), shaded by the textile: 1.9.3 —
        # it multiplied the tinted textile, a dark red id over a dark red tint over tan suede gave Driver Gloves | Brocade
        # Crane a near-black hand (texture mean rgb 24, 0, 1; CS2's icon a red one), and a near-black id painted over
        # Brocade Flower's light brocade cuff. Checked on all 22 v2 finishes against CS2's icons (studio renders,
        # tools/cs2-gloves/render.py): icon / bake brightness median 2.1 → 1.5 (v1: 2.0), worst 5.2 → 2.3.
        col = col + (ic[idx] * shade[..., None] - col) * (ia[idx] * tmask)[..., None]
    pat_a = np.zeros((R, R), np.float32)
    if (int(P(f, 'F_PATTERN', 0)) or int(P(f, 'F_PATTERN_PAINT', 0))) and not default_tex(t.get('g_tPattern')):
        sc = vec(f, 'g_vPatternTexCoordScale', (1, 1, 0, 0))[:2]; off = vec(f, 'g_vPatternTexCoordOffset', (0, 0, 0, 0))[:2]; ce = vec(f, 'g_vPatternTexCoordCenter', (0.5, 0.5, 0, 0))[:2]
        pu, pv = xform(C.u, C.v, (sc[0] or 1, sc[1] or 1), float(P(f, 'g_fPatternTexCoordRotation', 0)), off, ce)
        pt = sample(T.load(C.V, t['g_tPattern']), pu, pv)
        allow = np.array([float(P(f, f'g_bId{i}Pattern', 1)) for i in range(1, 9)], np.float32)[idx]
        pat_a = np.clip((pt[..., 3] if pt.shape[2] > 3 else 1.0) * allow, 0, 1)
        shade = np.clip(lum(col) / max(float(lum(col).mean()), 1e-3), 0.6, 1.3)
        pc = srgb2lin(pt[..., :3])
        if isinstance(f['params'].get('TexturePatternColor'), list):   # a translucency pattern: its colour is a constant, shaded by the pattern
            pl = lum(pc); ref = float((pl * pat_a).sum() / max(pat_a.sum(), 1e-3)) or 1e-3
            pc = srgb2lin(np.array(f['params']['TexturePatternColor'][:3], np.float32)) * np.clip(pl / ref, 0.5, 1.5)[..., None]
        col = col + (pc * shade[..., None] - col) * pat_a[..., None]
        if not default_tex(t.get('g_tPatternProperties')):
            pp = sample(T.load(C.V, t['g_tPatternProperties']), pu, pv); pr = pp[..., 1] if pp.shape[2] > 1 else pp[..., 0]
            rough = rough + (pr - rough) * pat_a
    base = hemi(C.uvmap(t['g_tNormal'])) if not default_tex(t.get('g_tNormal')) else np.dstack([np.zeros((R, R, 2)), np.ones((R, R, 1))]).astype(np.float32)
    nrm = detail_blend(base, dnx / np.maximum(np.linalg.norm(dnx, axis=-1, keepdims=True), 1e-6), 0.5 * (1 - pat_a * 0.7))
    O = C.uvmap(t['g_tObjectProperties']) if not default_tex(t.get('g_tObjectProperties')) else np.ones((R, R, 4), np.float32)
    ao = O[..., 0]; edge = O[..., 1] if O.shape[2] > 1 else np.zeros((R, R), np.float32)
    dmg = np.clip(np.clip(edge - 0.35, 0, 1) * 1.6, 0, 1)
    return col, nrm, ao, np.clip(rough, 0.04, 1), np.clip(metal, 0, 1), dmg, {'brightness': 0.25, 'saturation': -0.4, 'roughness': 1.2}, bool(P(f, 'F_CLOTH_SHADING', 0))

