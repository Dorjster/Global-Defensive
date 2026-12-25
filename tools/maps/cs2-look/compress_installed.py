# compress_installed.py <assets dir> [map ids…] (Blender's Python: OpenImageIO): the CS2 looks installed in the game's
# user-assets made smaller, losslessly, in place (the originals stay in $CS2_EXTRACT/render; install_look.py puts them back):
#   · the look (maps/<id>.glb): meshopt-compressed by gltfpack (-cc -noq: no quantization, every vertex attribute,
#     named node, material and extra kept — the light map's UVs and the baked vertex light are attributes no material
#     names); kept only if its meshes carry the very same attributes and its nodes the same names.
#   · the light map: RGB as lossless WebP (maps/<id>_lm.webp), the sun's reach as its own lossless grey WebP
#     (maps/<id>_sunmask.webp: the light map's alpha, or the separate mask) — WebP keeps no exact colour under an alpha
#     that isn't full, so the two are split; kept only if both read back bit for bit.
#   · GD 1.1: the directional light map (maps/<id>_lmdir.png → .webp, lossless, kept only if it reads back bit for bit).
# Then the manifest (file names, sizes, a new hash: browsers fetch the new files).
import sys, os, json, struct, subprocess, hashlib, time, collections, tempfile, shutil
import OpenImageIO as oiio
ua = sys.argv[1]; only = set(sys.argv[2:]); mp = os.path.join(ua, 'manifest.json'); m = json.load(open(mp))
GLTFPACK = os.environ.get('GLTFPACK') or next((p for p in [os.path.join(os.environ.get('CS2_EXTRACT') or os.path.expanduser('~/CS2-extract'), 'tools/node/node_modules/.bin/gltfpack')] if os.path.exists(p)), None) or shutil.which('gltfpack') or 'gltfpack'   # (env GLTFPACK, the work folder's npm copy, else on PATH)
def glb_json(f):
    b = open(f, 'rb').read(32 * 2**20); n = struct.unpack('<I', b[12:16])[0]; return json.loads(open(f, 'rb').read(20 + n)[20:])
def shape(j):
    c = collections.Counter(','.join(sorted(p['attributes'])) for me in j['meshes'] for p in me['primitives']); return c, sorted(x.get('name', '') for x in j['nodes']), len(j.get('materials', []))
RAW = oiio.ImageSpec(); RAW.attribute('oiio:UnassociatedAlpha', 1)   # (reading: OpenImageIO premultiplies a PNG's colour by its alpha unless asked not to, at open)
def webp(buf, out):
    buf.specmod().attribute('compression', 'lossless'); ok = buf.write(out); return ok and os.path.exists(out)
for mid, e in m['models'].get('maps', {}).items():
    if only and mid not in only: continue
    say = []
    for what, ent in (('look', e), ('low look', e.get('low')), ('mid look', e.get('mid'))):   # (GD 1.1: and the light look for Low, models.maps.<id>.low; 1.9.14: the Windows Medium look, .mid)
        g = os.path.join(ua, ent['file']) if ent else None
        if g and os.path.exists(g) and 'EXT_meshopt_compression' not in glb_json(g).get('extensionsUsed', []):
            tmp = g + '.mopt.glb'; r = subprocess.run([GLTFPACK, '-i', g, '-o', tmp, '-cc', '-noq', '-kn', '-km', '-ke', '-kv'], capture_output=True, text=True)
            if r.returncode == 0 and os.path.exists(tmp) and shape(glb_json(tmp)) == shape(glb_json(g)) and os.path.getsize(tmp) < os.path.getsize(g):
                say.append(f"{what} {os.path.getsize(g) / 2**20:.0f} → {os.path.getsize(tmp) / 2**20:.0f} MB"); os.replace(tmp, g); ent['bytes'] = os.path.getsize(g)
            else:
                say.append(what + ' kept as it was (' + (r.stderr.strip()[:80] or 'not the same shape') + ')'); os.path.exists(tmp) and os.remove(tmp)
    L = e.get('light')
    if L and L.get('file', '').endswith('.png'):
        src = os.path.join(ua, L['file']); lm = oiio.ImageBuf(src, 0, 0, RAW); A = lm.get_pixels(oiio.UINT8); nc = A.shape[2]   # (read as stored: no premultiplying by the alpha — the sun's reach, not coverage)
        if nc == 4 and (A[..., 3] == 0).any() and not A[A[..., 3] == 0][:, :3].any(): print(mid + ': its light map reads premultiplied (colour 0 wherever there is no sun) — stopping'); sys.exit(1)   # (a shadowed texel keeps its light: never all black)
        if L.get('mask'): mk = oiio.ImageBuf(os.path.join(ua, L['mask']), 0, 0, RAW); MK = mk.get_pixels(oiio.UINT8)[..., 0]; maskbuf = oiio.ImageBufAlgo.channels(mk, (0, 0, 0))
        elif nc == 4: MK = A[..., 3]; maskbuf = oiio.ImageBufAlgo.channels(lm, (3, 3, 3))
        else: MK = None; maskbuf = None
        lo, mo = os.path.join(ua, 'maps', mid + '_lm.webp'), os.path.join(ua, 'maps', mid + '_sunmask.webp')
        okl = webp(oiio.ImageBufAlgo.channels(lm, (0, 1, 2)), lo) and (oiio.ImageBuf(lo).get_pixels(oiio.UINT8)[..., :3] == A[..., :3]).all()
        okm = maskbuf is None or (webp(maskbuf, mo) and (oiio.ImageBuf(mo).get_pixels(oiio.UINT8)[..., 0] == MK).all())
        if okl and okm:
            before = os.path.getsize(src) + (os.path.getsize(os.path.join(ua, L['mask'])) if L.get('mask') else 0)
            for old in [L['file']] + ([L['mask']] if L.get('mask') else []): os.remove(os.path.join(ua, old))
            L['file'] = 'maps/' + mid + '_lm.webp'
            if maskbuf is not None: L['mask'] = 'maps/' + mid + '_sunmask.webp'
            after = os.path.getsize(lo) + (os.path.getsize(mo) if maskbuf is not None else 0); say.append(f"light map {before / 2**20:.0f} → {after / 2**20:.0f} MB (lossless)")
        else:
            for f in (lo, mo): os.path.exists(f) and os.remove(f)
            say.append('light map kept as PNG (WebP did not read back exactly)')
    # GD 1.1 maps Phase 2: the directional light map (light.dir: RGB, no alpha — WebP keeps it exactly) → maps/<id>_lmdir.webp
    if L and L.get('dir', '').endswith('.png') and os.path.exists(os.path.join(ua, L['dir'])):
        src = os.path.join(ua, L['dir']); db = oiio.ImageBuf(src, 0, 0, RAW); D = db.get_pixels(oiio.UINT8); do = os.path.join(ua, 'maps', mid + '_lmdir.webp')
        if webp(oiio.ImageBufAlgo.channels(db, (0, 1, 2)), do) and (oiio.ImageBuf(do).get_pixels(oiio.UINT8)[..., :3] == D[..., :3]).all():
            say.append(f"light direction {os.path.getsize(src) / 2**20:.0f} → {os.path.getsize(do) / 2**20:.0f} MB (lossless)"); os.remove(src); L['dir'] = 'maps/' + mid + '_lmdir.webp'
        else:
            os.path.exists(do) and os.remove(do); say.append('light direction kept as PNG (WebP did not read back exactly)')
    print(mid + ':', ' · '.join(say) or 'already compressed')
m['hash'] = hashlib.sha1((m.get('hash', '') + str(time.time())).encode()).hexdigest()[:12]; json.dump(m, open(mp, 'w'), indent=1); print('manifest hash', m['hash'])
