# lm_pack.py <map id> [size]: a CS2 map's baked light (Source 2 Viewer exports of its lightmaps: irradiance, HDR; the sun's
# shadow mask) → render/<id>_lm.png, one RGBA texture for the game: RGB = irradiance / SCALE, gamma 2.2 (8 bits hold the
# darks), A = where the sun reaches; render/<id>_sun.png, the sun's reach at the atlas's own size (one channel); and, when
# exported, render/<id>_lmdir.png, CS2's directional light map (below).
# The atlas's padding between charts (black irradiance; the mask white there) is first filled from each chart's edge,
# a few texels out: read across a chart's edge (filtering, mip maps, the halved size) it drew bright outlines round
# walls and trims. Run with Blender's Python (OpenImageIO, numpy): python3.13 -I lm_pack.py <id>.
# CS2_EXTRACT (~/CS2-extract): the work folder (export/<id>/light in, render/ out).
import OpenImageIO as oiio, numpy as np, sys, os, json
mid = sys.argv[1]; N = int(sys.argv[2]) if len(sys.argv) > 2 else 4096; SCALE = 4.0
H = os.environ.get('CS2_EXTRACT') or os.path.expanduser('~/CS2-extract'); L = f'{H}/export/{mid}/light/'
def full(name):
    for f in (name + '.exr', name + '.png'):
        if os.path.exists(L + f): return oiio.ImageBuf(L + f).get_pixels(oiio.FLOAT)
    raise SystemExit(f'{mid}: no {name} lightmap in {L}')
irr = np.clip(full('irradiance')[..., :3], 0, None).astype(np.float32); sun = full('direct_light_shadows')[..., 0].astype(np.float32)
cap = float(np.percentile(irr, 99.7)) * 1.3; np.minimum(irr, cap, out=irr)   # (stray HDR values: capped at the brightest real light)
valid = irr.max(-1) > 1e-5
for _ in range(6):   # each pass fills the padding texels next to a chart with their charted neighbours' mean
    acc = np.zeros_like(irr); accs = np.zeros_like(sun); cnt = np.zeros(sun.shape, np.float32)
    for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        v = np.roll(valid, (dy, dx), (0, 1)); acc += np.roll(irr, (dy, dx), (0, 1)) * v[..., None]; accs += np.roll(sun, (dy, dx), (0, 1)) * v; cnt += v
    grow = ~valid & (cnt > 0); c = cnt[grow]; irr[grow] = acc[grow] / c[:, None]; sun[grow] = accs[grow] / c; valid |= grow
def resized(a, n):
    ch = 1 if a.ndim == 2 else a.shape[2]; b = oiio.ImageBuf(oiio.ImageSpec(a.shape[1], a.shape[0], ch, oiio.FLOAT)); b.set_pixels(oiio.ROI(), np.ascontiguousarray(a.reshape(a.shape[0], a.shape[1], ch)))
    return oiio.ImageBufAlgo.resize(b, roi=oiio.ROI(0, n, 0, n, 0, 1, 0, ch)).get_pixels(oiio.FLOAT).reshape(n, n, ch) if a.shape[0] != n else a.reshape(n, n, ch)
ir = resized(irr, N); sn = resized(sun, N)[..., 0]
out = np.empty((N, N, 4), np.uint8)
out[..., :3] = (np.clip(ir / SCALE, 0, 1) ** (1 / 2.2) * 255 + .5).astype(np.uint8); out[..., 3] = (np.clip(sn, 0, 1) * 255 + .5).astype(np.uint8)
# (written as is: OpenImageIO takes RGBA as premultiplied and divides the colour by alpha writing a PNG — every texel at
# a shadow's edge, the sun's reach between 0 and 1, came out white: the thin white lines round shadows on walls)
spec = oiio.ImageSpec(N, N, 4, oiio.UINT8); spec.attribute('oiio:UnassociatedAlpha', 1); b = oiio.ImageBuf(spec); b.set_pixels(oiio.ROI(), out); dst = f'{H}/render/{mid}_lm.png'; b.write(dst)
so = oiio.ImageBuf(oiio.ImageSpec(sun.shape[1], sun.shape[0], 1, oiio.UINT8)); so.set_pixels(oiio.ROI(), np.ascontiguousarray((np.clip(sun, 0, 1) * 255 + .5).astype(np.uint8)[..., None])); so.write(f'{H}/render/{mid}_sun.png')
# GD 1.1 maps Phase 2: CS2's directional light map (lightmaps/directional_irradiance: 8-bit RGBA on the same charts — Mirage's
# at 4096, half its irradiance) → render/<id>_lmdir.png, RGB as stored: R G the bounce light's main direction in the
# surface's tangent space (× 0.5 + 0.5), B its directionality (the dump: A is 255 everywhere and B is no z — z is
# rebuilt from R G; dist/cs2-render.js dirDecode). Kept at its own size (never scaled up), ≤ LMDIR_SIZE (4096: 64 MB on
# the GPU, Medium and up only); no padding fill (its gutters already hold a flat, straight-out direction). Channel
# means printed: a dump whose R G don't centre on 0.5 is not this encoding — check it by eye before shipping it.
dmeta = None
for f in ('directional_irradiance.png', 'directional_irradiance.exr'):
    if not os.path.exists(L + f): continue
    RAW = oiio.ImageSpec(); RAW.attribute('oiio:UnassociatedAlpha', 1); db = oiio.ImageBuf(L + f, 0, 0, RAW); d = db.get_pixels(oiio.FLOAT)
    if d.ndim == 2: d = d[..., None]
    if d.shape[2] < 3: print(mid, 'directional light map: only', d.shape[2], 'channels — skipped'); break
    d = np.clip(d[..., :3], 0, 1).astype(np.float32); DN = min(d.shape[0], int(os.environ.get('LMDIR_SIZE') or 4096), N)
    d = resized(d, DN) if d.shape[0] != DN or d.shape[1] != DN else d
    dq = (np.clip(d, 0, 1) * 255 + .5).astype(np.uint8); dd = oiio.ImageBuf(oiio.ImageSpec(DN, DN, 3, oiio.UINT8)); dd.set_pixels(oiio.ROI(), np.ascontiguousarray(dq)); dd.write(f'{H}/render/{mid}_lmdir.png')
    dmeta = { 'size': DN, 'mean': [round(float(dq[..., c].mean()) / 255, 3) for c in range(3)] }
    print(mid, 'directional light map', f'{H}/render/{mid}_lmdir.png', DN, 'px · channel means', dmeta['mean'], '' if abs(dmeta['mean'][0] - .5) < .08 and abs(dmeta['mean'][1] - .5) < .08 else '· R G NOT centred on 0.5: another encoding?')
    break
else:
    if os.path.exists(f'{H}/render/{mid}_lmdir.png'): os.remove(f'{H}/render/{mid}_lmdir.png')   # (none exported: no stale one installed)
json.dump({ 'scale': SCALE, 'size': N, 'p50': float(np.median(ir)), 'cap': cap, 'sunlit': float((sun > .5).mean()), **({ 'dir': dmeta } if dmeta else {}) }, open(f'{H}/render/{mid}_lm.json', 'w'))
print(mid, 'lightmap', dst, round(os.path.getsize(dst) / 2**20, 1), 'MB · padding filled · cap %.2f' % cap)
