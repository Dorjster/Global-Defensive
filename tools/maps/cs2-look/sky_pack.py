# sky_pack.py <map ids…>: each CS2 map's sky (its env_sky's material → the sky texture, HDR, as a panorama: Source 2
# Viewer) graded as the map is (its post-processing: its exposure as fitted, filmic curve, colour lookup
# table — export/post/maps/post.json) → render/<id>_sky.jpg (sRGB) and render/<id>_sky.json (the env_sky's turn, the
# horizon's colour). Run with Blender's Python (OpenImageIO, numpy): python3.13 -I sky_pack.py <ids>.
import OpenImageIO as oiio, numpy as np, sys, os, re, json, subprocess
H = os.environ.get('CS2_EXTRACT') or os.path.expanduser('~/CS2-extract'); X = os.environ.get('S2V') or H + '/tools/s2v/Source2Viewer-CLI'; G = os.environ.get('CS2_GAME') or H + '/game/game/csgo'; OUT = H + '/export/sky'
post = json.load(open(H + '/export/post/maps/post.json'))
def extract(m, f):
    for src in (f'{G}/maps/de_{m}.vpk', f'{G}/pak01_dir.vpk'): subprocess.run([X, '-i', src, '-f', f + '_c', '-o', OUT, '-d'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
def hable(x, A, B, C, D, E, F): return x * (A * x * (F - E) + B * (C * F - E)) / (F * (x * (A * x + B) + D * F))
for m in sys.argv[1:]:
    ents = open(f'{H}/export/{m}/ents.txt').read(); skies = []
    for b in re.split(r'\n====\d+====\n', ents):
        if not re.search(r'^classname\s+"?env_sky', b, re.M): continue
        nm = re.search(r'skyname\s+resource_name:"([^"]+)"', b); ang = re.search(r'^angles\s+\[\s*(-?[\d.]+),\s*(-?[\d.]+)', b, re.M); br = re.search(r'^brightnessscale\s+(-?[\d.]+)', b, re.M)
        if nm: skies.append((nm.group(1), float(ang.group(2)) if ang else 0.0, float(br.group(1)) if br else 1.0))
    skies.sort(key=lambda s: 'skymodel' in s[0])   # (a reference sky model for the bake goes last: the drawn one first)
    if not skies: print(m, 'no sky'); continue
    vm, yaw, bright = skies[0]; extract(m, vm); vmf = f'{OUT}/{vm}'
    tex = re.search(r'"g_tSkyTexture"\s+"([^"]+)"', open(vmf).read()).group(1); extract(m, tex); exr = f'{OUT}/{tex[:-5]}.exr'
    if not os.path.exists(exr): print(m, 'sky texture not exported', tex); continue
    a = oiio.ImageBuf(exr).get_pixels(oiio.FLOAT)[..., :3].astype(np.float32) * bright
    P = post.get(m); T = P['tone']; A, B, C, D, E, F, W = (T[k] for k in ('m_flShoulderStrength', 'm_flLinearStrength', 'm_flLinearAngle', 'm_flToeStrength', 'm_flToeNum', 'm_flToeDenom', 'm_flWhitePoint'))
    ef = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'exposure_fit.json'); use = json.load(open(ef)).get(m) if os.path.exists(ef) else None   # (the map's exposure as fitted to CS2's footage; else the top of its range, as the game)
    k = (use if isinstance(use, (int, float)) else max(P['exposure'])) * 2 ** T['m_flExposureBias']; t = np.clip(hable(np.maximum(a * k, 0), A, B, C, D, E, F) / hable(W, A, B, C, D, E, F), 0, 1)
    s = np.where(t <= .0031308, 12.92 * t, 1.055 * np.power(t, 1 / 2.4) - .055)
    if P.get('lut'):   # (the table, trilinear: [b][g][r], red fastest)
        L = np.fromfile(P['lut'], np.uint8).astype(np.float32).reshape(32, 32, 32, 3) / 255; q = s * 31; i0 = np.clip(np.floor(q).astype(int), 0, 30); f = q - i0; o = np.zeros_like(s)
        for dr in (0, 1):
            for dg in (0, 1):
                for db in (0, 1):
                    w = (f[..., 0] if dr else 1 - f[..., 0]) * (f[..., 1] if dg else 1 - f[..., 1]) * (f[..., 2] if db else 1 - f[..., 2])
                    o += w[..., None] * L[i0[..., 2] + db, i0[..., 1] + dg, i0[..., 0] + dr]
        s = o
    img = (np.clip(s, 0, 1) * 255 + .5).astype(np.uint8); h = img.shape[0]
    b = oiio.ImageBuf(oiio.ImageSpec(img.shape[1], h, 3, oiio.UINT8)); b.set_pixels(oiio.ROI(), np.ascontiguousarray(img)); b.specmod().attribute('Compression', 'jpeg:90'); b.write(f'{H}/render/{m}_sky.jpg')
    hz = img[int(h * .47):int(h * .5)].reshape(-1, 3).mean(0); zen = img[: int(h * .05)].reshape(-1, 3).mean(0)
    json.dump({'yaw': yaw, 'horizon': [round(float(v) / 255, 4) for v in hz], 'zenith': [round(float(v) / 255, 4) for v in zen], 'from': vm}, open(f'{H}/render/{m}_sky.json', 'w'))
    print(m, vm, 'yaw', yaw, 'horizon', [int(v) for v in hz], 'zenith', [int(v) for v in zen])
