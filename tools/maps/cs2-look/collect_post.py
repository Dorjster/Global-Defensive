# collect_post.py [map ids…]: each CS2 map's grading — its post_processing_volume's .vpost (Source 2 Viewer: the map's
# own package, else pak01) with its colour lookup table (.raw: 32³ RGB) and the volume's exposure range →
# export/post/maps/post.json (install_look.py puts it in the game's manifest and copies the table).
import re, json, os, sys, subprocess
H = os.environ.get('CS2_EXTRACT') or os.path.expanduser('~/CS2-extract'); X = os.environ.get('S2V') or H + '/tools/s2v/Source2Viewer-CLI'; G = os.environ.get('CS2_GAME') or H + '/game/game/csgo'   # (env: the work folder, Source 2 Viewer's CLI, the game's csgo folder)
ids = sys.argv[1:] or ['mirage', 'dust2', 'inferno', 'nuke', 'anubis', 'ancient', 'overpass', 'cache']
pj = f'{H}/export/post/maps/post.json'; os.makedirs(os.path.dirname(pj), exist_ok=True); out = json.load(open(pj)) if os.path.exists(pj) else {}
for m in ids:
    ents = open(f'{H}/export/{m}/ents.txt').read(); r = re.search(r'postprocessing\s+resource_name:"([^"]+)"', ents)
    if not r: print(m, 'no post-processing volume'); continue
    for src in (f'{G}/maps/de_{m}.vpk', f'{G}/pak01_dir.vpk'):
        subprocess.run([X, '-i', src, '-f', r.group(1) + '_c', '-o', H + '/export/post', '-d'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    blk = [b for b in re.split(r'\n====\d+====\n', ents) if re.search(r'^classname\s+"?post_processing_volume', b, re.M)][0]
    num = lambda k: float(re.search(rf'^\s*{k}\s+(-?[\d.]+)', blk, re.M | re.I).group(1))
    f = f'{H}/export/post/{r.group(1)}'; t = open(f).read()
    tone = {k: float(re.search(rf'{k}\s*=\s*(-?[\d.e]+)', t).group(1)) for k in ['m_flExposureBias', 'm_flShoulderStrength', 'm_flLinearStrength', 'm_flLinearAngle', 'm_flToeStrength', 'm_flToeNum', 'm_flToeDenom', 'm_flWhitePoint']}
    lut = f[:-6] + '.raw' if os.path.exists(f[:-6] + '.raw') else None; bloom = re.search(r'm_flScreenBloomStrength\s*=\s*(-?[\d.]+)', t)
    out[m] = {'vpost': r.group(1), 'exposure': [num('minexposure'), num('maxexposure')], 'tone': tone, 'lut': lut, 'lutSize': os.path.getsize(lut) if lut else 0, 'screenBloom': float(bloom.group(1)) if bloom else None}
    print(m, out[m]['exposure'], out[m]['tone']['m_flWhitePoint'], 'lut' if lut else 'no lut')
json.dump(out, open(pj, 'w'), indent=1)
