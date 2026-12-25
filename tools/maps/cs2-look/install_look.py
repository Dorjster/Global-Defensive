# install_look.py <glb> <map id> <assets dir>: a CS2 map's converted look → <assets>/maps/<id>.glb, listed in the
# manifest (models.maps) with a new hash (browsers fetch the new file). With its baked light when converted
# (render/<id>_lm.png from lm_pack.py, render/<id>_sun.json from convert_world.py): <assets>/maps/<id>_lm.png and
# `light` in its entry — the light map's scale, and the sun in the game's axes (x = Hammer x, y = Hammer z, z = −Hammer y).
import json, shutil, sys, hashlib, os, time
glb, mid, ua = sys.argv[1:4]; os.makedirs(os.path.join(ua, 'maps'), exist_ok=True); dst = os.path.join(ua, 'maps', mid + '.glb')
shutil.copyfile(glb, dst); mp = os.path.join(ua, 'manifest.json'); m = json.load(open(mp)) if os.path.exists(mp) else {'models': {}}   # (a fresh assets folder: its manifest made here)
entry = {'file': 'maps/' + mid + '.glb', 'from': 'CS2: de_' + mid + ' world (Steam depot, converted on this computer)', 'bytes': os.path.getsize(dst)}
base = glb.rsplit('.', 1)[0]; lm, sun = base + '_lm.png', base + '_sun.json'
if os.path.exists(lm) and os.path.exists(sun):
    shutil.copyfile(lm, os.path.join(ua, 'maps', mid + '_lm.png')); S = json.load(open(sun)); L = S['dir_hammer']
    meta = json.load(open(base + '_lm.json')) if os.path.exists(base + '_lm.json') else {}
    entry['light'] = {'file': 'maps/' + mid + '_lm.png', 'scale': meta.get('scale', 4.0), 'sun': [L[0], L[2], -L[1]], 'color': S['color'], 'brightness': S['brightness']}
    if os.path.exists(base + '_sun.png') and meta.get('size', 4096) < 8192: shutil.copyfile(base + '_sun.png', os.path.join(ua, 'maps', mid + '_sunmask.png')); entry['light']['mask'] = 'maps/' + mid + '_sunmask.png'   # (the sun's reach at full size — a full-size light map (8192: CS2's own, its charts' gutters intact) carries it in its alpha)
# GD 1.1 maps Phase 2: CS2's directional light map (lm_pack.py render/<id>_lmdir.png) → <assets>/maps/<id>_lmdir.png as
# light.dir (dist/cs2-render.js: fetched on Medium and up only, for the normal-map pass); none packed: any old one removed.
# (light.nmY / dirFlip / dirK / specK: the decode's knobs — left out, 1 / none; set by hand after a by-eye check.)
if 'light' in entry:
    ld, ldd = base + '_lmdir.png', os.path.join(ua, 'maps', mid + '_lmdir.png')
    for old in (ldd, os.path.join(ua, 'maps', mid + '_lmdir.webp')):
        if os.path.exists(old): os.remove(old)
    if os.path.exists(ld): shutil.copyfile(ld, ldd); entry['light']['dir'] = 'maps/' + mid + '_lmdir.png'
    prev = (m['models'].get('maps', {}).get(mid) or {}).get('light') or {}
    for k in ('nmY', 'dirFlip', 'dirK', 'specK'):   # (a re-install keeps knobs set by hand)
        if k in prev: entry['light'][k] = prev[k]
# CS2's own grading of the map (its post_processing_volume: export/post/maps/post.json, collect_post): the exposure
# range, the filmic curve (Hable's: shoulder, linear strength and angle, toe strength / numerator / denominator, white
# point) and its colour lookup table (32³, RGB bytes, red fastest) → <assets>/maps/<id>_lut.bin.
H = os.environ.get('CS2_EXTRACT') or os.path.expanduser('~/CS2-extract'); pj = os.path.join(H, 'export', 'post', 'maps', 'post.json')   # (CS2_EXTRACT: the work folder)
if 'light' in entry and os.path.exists(pj):
    P = json.load(open(pj)).get(mid)
    if P:
        T = P['tone']; post = {'exposure': P['exposure'], 'bias': T['m_flExposureBias'], 'curve': [T[k] for k in ('m_flShoulderStrength', 'm_flLinearStrength', 'm_flLinearAngle', 'm_flToeStrength', 'm_flToeNum', 'm_flToeDenom', 'm_flWhitePoint')]}
        if P.get('lut') and os.path.getsize(P['lut']) == 32 ** 3 * 3: shutil.copyfile(P['lut'], os.path.join(ua, 'maps', mid + '_lut.bin')); post['lut'] = 'maps/' + mid + '_lut.bin'
        ef = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'exposure_fit.json')   # (the exposure fitted to CS2's footage, when there is one)
        if os.path.exists(ef) and isinstance(json.load(open(ef)).get(mid), (int, float)): post['use'] = json.load(open(ef))[mid]
        entry['light']['post'] = post
# CS2's sky (sky_pack.py: the map's sky panorama graded as the map) → <assets>/maps/<id>_sky.jpg; not a sky made only to
# light the bake (Ancient's "…_lighting": a grey card in a teal sky, never seen in CS2).
sj = base + '_sky.json'
if 'light' in entry and os.path.exists(sj) and os.path.exists(base + '_sky.jpg'):
    K = json.load(open(sj))
    if '_lighting' not in K.get('from', ''): shutil.copyfile(base + '_sky.jpg', os.path.join(ua, 'maps', mid + '_sky.jpg')); entry['light']['sky'] = {'file': 'maps/' + mid + '_sky.jpg', 'yaw': K['yaw'], 'horizon': K['horizon'], 'zenith': K['zenith']}
# CS2's static overlays (collect_overlays.py: graffiti, stains, signs, road paint — blend mode and opacity by material
# name): drawn over their walls as CS2 does, not as solid sheets.
if 'light' in entry:
    import subprocess; ov = json.loads(subprocess.run([sys.executable, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'collect_overlays.py'), mid], capture_output=True, text=True).stdout or '{}')
    if ov: entry['light']['overlays'] = ov
# GD 1.1: the light look for Low / Very Low (look_all.sh: render/<id>_low.glb — fewer triangles, 512 px, no normal maps)
# → <assets>/maps/<id>_low.glb as `low` (dist/cs2-render.js lookFile); none made: any old one removed, Low draws the full.
lg, ldst = base + '_low.glb', os.path.join(ua, 'maps', mid + '_low.glb')
if os.path.exists(lg): shutil.copyfile(lg, ldst); entry['low'] = {'file': 'maps/' + mid + '_low.glb', 'bytes': os.path.getsize(ldst)}
elif os.path.exists(ldst): os.remove(ldst)
# 1.9.14: the Windows Medium look (look_all.sh MID: render/<id>_mid.glb — Mirage's ~1.2M triangles, the full pictures and
# normal maps) → <assets>/maps/<id>_mid.glb as `mid` (dist/cs2-render.js lookFile). None made (a map already that light): none.
mg, mdst = base + '_mid.glb', os.path.join(ua, 'maps', mid + '_mid.glb')
if os.path.exists(mg): shutil.copyfile(mg, mdst); entry['mid'] = {'file': 'maps/' + mid + '_mid.glb', 'bytes': os.path.getsize(mdst)}
elif os.path.exists(mdst): os.remove(mdst)
m['models'].setdefault('maps', {})[mid] = entry
m['hash'] = hashlib.sha1((m.get('hash', '') + str(time.time())).encode()).hexdigest()[:12]
json.dump(m, open(mp, 'w'), indent=1); print('installed', dst, round(os.path.getsize(dst) / 2**20, 1), 'MB' + (' + baked light' if 'light' in entry else '') + (' + light direction' if entry.get('light', {}).get('dir') else '') + (f" + low {round(entry['low']['bytes'] / 2**20, 1)} MB" if 'low' in entry else '') + ', hash', m['hash'])
