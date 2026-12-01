# Resamples an image made in a gun's body_legacy UV0 layout into its body_hd UV0 layout through the lookup that
# legacy_lookup.py bakes (numpy only, ~0.3 s per 1024² map). No Valve data.
import numpy as np
from imglib import dilate, resize


ART_STYLES = (4, 6, 8)   # paint styles CS2 leaves off a second composited material (the SSG 08's scope stays black under
                          # anodized-multicolour, custom and gunsmith finishes in its econ icons; hydrographic / patina paint it)


class Lookup:
    def __init__(self, path, res):
        z = np.load(path); lut = z['lut']
        if lut.shape[0] != res: lut = resize(lut, res)
        self.u, self.v, self.valid = lut[..., 0], lut[..., 1], lut[..., 2] > 0.5
        self.legacy_cover = z['legacy_cover'].astype(bool); self.hd_cover = z['hd_cover'].astype(bool)
        if self.hd_cover.shape[0] != res: self.hd_cover = resize(self.hd_cover[..., None].astype(np.float32), res)[..., 0] > 0.5
        self.stats = z['stats'].tolist()
        # texels CS2 leaves at the gun's base (legacy_lookup.py 'plain' bits; lookups before v4 have none): 1 a second
        # composited legacy material (the SSG 08's scope), 2 a material CS2 never composites (lenses), 4 a minor HD part
        pl = z['plain'] if 'plain' in z.files else np.zeros(lut.shape[:2], np.uint8)
        if pl.shape[0] != res: pl = pl[(np.arange(res) * pl.shape[0]) // res][:, (np.arange(res) * pl.shape[1]) // res]   # (nearest: bit flags)
        self.plain = pl.astype(np.uint8)

    def keep(self, legacy, style):
        """coverage multiplier (res, res) for a finish: 0 where CS2 shows the gun's own base instead of this finish's paint"""
        drop = 4 | ((2 | (1 if style in ART_STYLES else 0)) if legacy else 0)
        return ((self.plain & drop) == 0).astype(np.float32)

    def lens(self, win=15, grow=20):
        """(res, res) 0/1: the scope's glass — the never-composited texels (bit 2) that form a disc, not the thin rims and
        seams that carry the same flag: a win x win window lies wholly inside the disc, and the disc is those windows
        grown back over the flagged texels around them."""
        f = ((self.plain & 2) > 0).astype(np.int32); h, w = f.shape
        if not f.any(): return np.zeros((h, w), np.float32)
        box = lambda a, k: (lambda c: c[k:, k:] - c[:-k, k:] - c[k:, :-k] + c[:-k, :-k])(np.pad(a, ((k // 2 + 1, k // 2), (k // 2 + 1, k // 2))).cumsum(0).cumsum(1))
        core = (box(f, win) == win * win).astype(np.int32)
        return ((box(core, 2 * grow + 1) > 0) & (f > 0)).astype(np.float32)

    def pad_legacy(self, img, steps=6):
        """grow a legacy-layout image past its UV islands so bilinear lookups at island edges do not pick up the background"""
        cov = self.legacy_cover
        if cov.shape[0] != img.shape[0]: cov = resize(cov[..., None].astype(np.float32), img.shape[1], img.shape[0])[..., 0] > 0.5
        out, _ = dilate(img, cov, steps); return out

    def apply(self, img):
        """legacy-layout image (H, W, C) -> HD-layout image at the lookup's resolution (bilinear, wrapping)"""
        h, w = img.shape[:2]; x = self.u * w - 0.5; y = self.v * h - 0.5
        x0 = np.floor(x).astype(np.int64); y0 = np.floor(y).astype(np.int64); fx = (x - x0)[..., None]; fy = (y - y0)[..., None]
        x1 = (x0 + 1) % w; y1 = (y0 + 1) % h; x0 %= w; y0 %= h
        out = (img[y0, x0] * (1 - fx) + img[y0, x1] * fx) * (1 - fy) + (img[y1, x0] * (1 - fx) + img[y1, x1] * fx) * fy
        return out.astype(np.float32)

    def apply_normal(self, n):
        """a tangent-space normal map (H, W, 3: x, y, z in -1..1, y along image-up, the glTF sense) made in the legacy
        layout -> the HD layout: sampled through the lookup, its x / y turned from the legacy island's tangent frame
        into the HD island's (the two layouts unwrap the same surface with their islands turned and mirrored
        differently: without the turn a ridge is lit from the wrong side). The frame change is the lookup's own
        Jacobian d(legacy uv) / d(HD uv), inverted, per texel; where it is unknown (island edges, invalid texels) the
        normal is left flat."""
        res = self.u.shape[0]; out = self.apply(n)
        u, v, ok = self.u, self.v, self.valid & self.hd_cover
        def d(a, ax):   # central difference inside the island (per HD texel -> per unit HD uv)
            f, b = np.roll(a, -1, ax), np.roll(a, 1, ax); g = np.roll(ok, -1, ax) & np.roll(ok, 1, ax) & ok
            return np.where(g, (f - b) * (res / 2.0), 0.0), g
        (ulx, g1), (uly, g2), (vlx, g3), (vly, g4) = d(u, 1), d(u, 0), d(v, 1), d(v, 0)
        # J = [[du_l/du_h, du_l/dv_h], [dv_l/du_h, dv_l/dv_h]] (v = image rows, down); M = J^-1 = d(uv_h)/d(uv_l)
        det = ulx * vly - uly * vlx; good = g1 & g2 & (np.abs(det) > 1e-3) & (np.abs(det) < 1e3)
        det = np.where(good, det, 1.0); m00, m01, m10, m11 = vly / det, -uly / det, -vlx / det, ulx / det
        a, b = out[..., 0], -out[..., 1]              # the normal's lean along +u and along +v (image-down) in the legacy frame
        ah, bh = m00 * a + m01 * b, m10 * a + m11 * b
        k = np.sqrt(a * a + b * b) / np.maximum(np.sqrt(ah * ah + bh * bh), 1e-9)   # (a turn, not a stretch: the lean keeps its size)
        x = np.where(good, ah * k, 0.0); y = np.where(good, -bh * k, 0.0)
        z = np.sqrt(np.clip(1 - x * x - y * y, 0.0, 1.0))
        return np.stack([x, y, z], -1).astype(np.float32)
