# retexture_sets.py [ids…] [--assets <user-assets>] [--work <dir>] [--install] [--dry-run]
# (3b) The first-person sets already installed in <assets>/fp, retextured in place — no Blender, no CS2 export, no clip
# rebuilt (stdlib Python only: the glb's JSON and binary chunk edited, every mesh, skin and animation byte kept):
#  · ORM: a set whose 'cs2_weapon' material has none gets one — its world model's (<assets>/weapons/<id>-main-orm.jpg,
#    tools/cs2-fp/export_missing.py / the world-model import: CS2's own '_rough' + AO in glTF's layout) — but only when
#    the set's colour picture is byte-identical to that world model's base (-main-base.jpg): the same CS2 texture set on
#    the same UV0 (the P250's world model is the P2000's: not its UVs, left alone). Bound as metallicRoughness and
#    occlusion, factors 1. A star knife's set takes its CS2 base ORM (<assets>/skins/base/<knife>_orm.jpg) when that
#    map is a real one (its three channels differ: the old Karambit bake's was its colour's grey three times).
#  · lossless maps (--work <dir>, optional): where <dir>/<id>/normal.png or orm.png exist (export_missing.py's work
#    folder since 3b: textures.py writes them), they replace the set's JPEG normal / ORM (4:2:0 at q90: a normal map's
#    x and y in the halved chroma — blocky folds and seams 30 cm from the eye).
# The game binds a world ORM at run time already (fp-view.js gunOrm) — this makes it part of the set (no extra fetch,
# and the lossless maps). The back-up rule: nothing deleted or written over — --install moves each old set to
# <assets>/fp.bak-<stamp>/, copies the manifest to <assets>/manifest.bak-<stamp>.json, then puts the new sets in and
# gives the manifest a new hash (browsers fetch them again). Without --install the new sets are left in --work/out.
# --dry-run: what would change, nothing written. Valve's files stay on this computer; this script holds only logic.
import json, os, shutil, struct, sys, time, hashlib
argv = sys.argv[1:]
def opt(k, d):
    if k not in argv: return d
    i = argv.index(k); v = argv[i + 1]; del argv[i:i + 2]; return v
HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.abspath(opt('--assets', os.path.join(HERE, '..', '..', 'user-assets'))); WORK = opt('--work', None)
OUT = os.path.abspath(opt('--out', os.path.join(os.environ.get('TMPDIR', '/tmp'), 'cs2-fp-retexture')))
INSTALL = '--install' in argv; DRY = '--dry-run' in argv; ids = [a for a in argv if not a.startswith('--')]
STAMP = time.strftime('%Y%m%d-%H%M%S')
GLB, JSON_, BIN = 0x46546C67, 0x4E4F534A, 0x004E4942

def read_glb(path):
    b = open(path, 'rb').read(); magic, ver, total = struct.unpack('<III', b[:12])
    if magic != GLB or ver != 2: raise ValueError(path + ': not a glTF 2 binary')
    jl, jt = struct.unpack('<II', b[12:20]); assert jt == JSON_, path + ': no JSON chunk'
    J = json.loads(b[20:20 + jl]); o = 20 + jl; bin_ = b''
    if o + 8 <= len(b): bl, bt = struct.unpack('<II', b[o:o + 8]); bin_ = b[o + 8:o + 8 + bl] if bt == BIN else b''
    return J, bytearray(bin_)

def write_glb(path, J, bin_):
    while len(bin_) % 4: bin_.append(0)
    if J.get('buffers'): J['buffers'][0]['byteLength'] = len(bin_)
    js = json.dumps(J, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
    out = struct.pack('<III', GLB, 2, 12 + 8 + len(js) + 8 + len(bin_)) + struct.pack('<II', len(js), JSON_) + js + struct.pack('<II', len(bin_), BIN) + bytes(bin_)
    tmp = path + '.tmp'; open(tmp, 'wb').write(out); os.replace(tmp, path)

def image_bytes(J, bin_, ti):
    im = J['images'][J['textures'][ti]['source']]; bv = J['bufferViews'][im['bufferView']]
    if bv.get('buffer', 0) != 0 or bv.get('extensions'): return None
    o = bv.get('byteOffset', 0); return bytes(bin_[o:o + bv['byteLength']])

def add_image(J, bin_, data, mime):
    while len(bin_) % 4: bin_.append(0)
    o = len(bin_); bin_.extend(data); J.setdefault('bufferViews', []).append({'buffer': 0, 'byteOffset': o, 'byteLength': len(data)})
    J.setdefault('images', []).append({'bufferView': len(J['bufferViews']) - 1, 'mimeType': mime})
    sampler = J['textures'][0].get('sampler') if J.get('textures') else None
    if sampler is None: J.setdefault('samplers', []).append({'magFilter': 9729, 'minFilter': 9987, 'wrapS': 10497, 'wrapT': 10497}); sampler = len(J['samplers']) - 1
    J.setdefault('textures', []).append({'source': len(J['images']) - 1, 'sampler': sampler}); return len(J['textures']) - 1

def replace_image(J, bin_, ti, data, mime):   # a texture's picture swapped (its old bytes stay in the chunk, unreferenced: cheap, and no offset moves)
    while len(bin_) % 4: bin_.append(0)
    o = len(bin_); bin_.extend(data); J['bufferViews'].append({'buffer': 0, 'byteOffset': o, 'byteLength': len(data)})
    J['images'].append({'bufferView': len(J['bufferViews']) - 1, 'mimeType': mime}); J['textures'][ti] = {**J['textures'][ti], 'source': len(J['images']) - 1}

def mime_of(data): return 'image/png' if data[:8] == b'\x89PNG\r\n\x1a\n' else 'image/jpeg'

def plan(gid, J, bin_, m):
    """→ (changes, reasons): what this set gets"""
    W = next((x for x in J.get('materials', []) if x.get('name') == 'cs2_weapon'), None); ch, why = [], []
    if not W: return ch, ['no cs2_weapon material']
    pbr = W.setdefault('pbrMetallicRoughness', {}); base_ti = pbr.get('baseColorTexture', {}).get('index'); has_orm = 'metallicRoughnessTexture' in pbr
    work = os.path.join(WORK, gid) if WORK else None
    for k, slot in (('normal', 'normalTexture'), ('orm', 'metallicRoughnessTexture')):
        p = work and os.path.join(work, k + '.png')
        if p and os.path.exists(p): ch.append((k, open(p, 'rb').read(), 'lossless ' + os.path.relpath(p, WORK)))
    if not has_orm and not any(c[0] == 'orm' for c in ch):
        wb, wo = os.path.join(ASSETS, 'weapons', f'{gid}-main-base.jpg'), os.path.join(ASSETS, 'weapons', f'{gid}-main-orm.jpg')
        kb = (m.get('skins') or {}).get('base', {}).get(gid) or {}
        if base_ti is not None and os.path.exists(wb) and os.path.exists(wo) and image_bytes(J, bin_, base_ti) == open(wb, 'rb').read(): ch.append(('orm', open(wo, 'rb').read(), 'world model ORM'))
        elif kb.get('orm') and os.path.exists(os.path.join(ASSETS, 'skins', kb['orm'])):
            if FLAT is None: why.append('knife base ORM not checked (run with Blender\'s Python: numpy + OpenImageIO)')
            elif kb.get('flat'): why.append('knife base ORM has equal channels (re-run tools/import-cs2-skins.mjs first)')
            else: ch.append(('orm', open(os.path.join(ASSETS, 'skins', kb['orm']), 'rb').read(), 'CS2 knife base ORM'))
        elif os.path.exists(wo): why.append('colour picture differs from the world model\'s: not its UVs')
        else: why.append('no ORM to take')
    return ch, why

def apply(J, bin_, changes):
    W = next(x for x in J['materials'] if x.get('name') == 'cs2_weapon'); pbr = W['pbrMetallicRoughness']
    for k, data, _ in changes:
        mime = mime_of(data)
        if k == 'normal':
            if 'normalTexture' in W: replace_image(J, bin_, W['normalTexture']['index'], data, mime)
            else: W['normalTexture'] = {'index': add_image(J, bin_, data, mime)}
        else:
            if 'metallicRoughnessTexture' in pbr: replace_image(J, bin_, pbr['metallicRoughnessTexture']['index'], data, mime); ti = pbr['metallicRoughnessTexture']['index']
            else: ti = add_image(J, bin_, data, mime)
            pbr['metallicRoughnessTexture'] = {'index': ti}; W['occlusionTexture'] = {'index': ti}; pbr['metallicFactor'] = 1.0; pbr['roughnessFactor'] = 1.0

def main():
    mp = os.path.join(ASSETS, 'manifest.json'); m = json.load(open(mp)); vm = m.get('models', {}).get('viewmodels', {})
    sk = os.path.join(ASSETS, 'skins', 'skins.json'); m['skins'] = json.load(open(sk)) if os.path.exists(sk) else {}
    for b in (m['skins'].get('base') or {}).values():
        f = os.path.join(ASSETS, 'skins', b.get('orm', ''))
        if b.get('orm') and os.path.exists(f) and FLAT is not None: b['flat'] = FLAT(f)
    todo = [k[4:] for k in vm if k.startswith('cs2_') and (not ids or k[4:] in ids)]; done = {}
    os.makedirs(OUT, exist_ok=True)
    for gid in todo:
        src = os.path.join(ASSETS, vm['cs2_' + gid]['file'])
        if not os.path.exists(src): print(gid, 'missing', src); continue
        J, bin_ = read_glb(src); ch, why = plan(gid, J, bin_, m)
        print(gid.ljust(12), ', '.join(c[0] + ' (' + c[2] + ')' for c in ch) or 'unchanged', ('· ' + '; '.join(why)) if why else '')
        if not ch or DRY: continue
        apply(J, bin_, ch); out = os.path.join(OUT, f'cs2_{gid}.glb'); write_glb(out, J, bin_); done[gid] = out
    m.pop('skins', None)
    if not INSTALL or DRY or not done: print(f'{len(done)} sets written to {OUT}' + ('' if INSTALL or not done else ' (not installed: --install)')); return
    bak = os.path.join(ASSETS, f'manifest.bak-{STAMP}.json'); assert not os.path.exists(bak); shutil.copyfile(mp, bak); print('manifest kept as', bak)
    kd = os.path.join(ASSETS, f'fp.bak-{STAMP}'); os.makedirs(kd, exist_ok=True)
    m = json.load(open(mp))
    for gid, out in done.items():
        e = m['models']['viewmodels']['cs2_' + gid]; dst = os.path.join(ASSETS, e['file']); keep = os.path.join(kd, os.path.basename(dst))
        assert not os.path.exists(keep); shutil.move(dst, keep); shutil.copyfile(out, dst); e['bytes'] = os.path.getsize(dst); e['retextured'] = STAMP
    m['hash'] = hashlib.sha1((m.get('hash', '') + STAMP).encode()).hexdigest()[:12]
    tmp = mp + '.tmp'; json.dump(m, open(tmp, 'w'), indent=1); os.replace(tmp, mp)
    print('installed', ', '.join(done), '→', ASSETS, '· old sets in', kd, '· hash', m['hash'])

# Equal-channel test for the knife base ORM: Blender's Python (numpy + OpenImageIO) when this runs there, else skipped
# (plan() then leaves the knife's set without it — an unchecked map is never put in; fp-view.js binds the base ORM at run
# time, refusing an equal-channel one).
try:
    import numpy as np, OpenImageIO as oiio
    def FLAT(p):
        a = np.array(oiio.ImageBuf(p).get_pixels(oiio.FLOAT), np.float32)
        return a.ndim == 3 and a.shape[2] >= 3 and float(np.abs(a[..., 0] - a[..., 1]).mean()) <= 2 / 255 and float(np.abs(a[..., 1] - a[..., 2]).mean()) <= 2 / 255   # (on average: JPEG's chroma noise puts single texels far apart)
except Exception: FLAT = None

if __name__ == '__main__': main()
