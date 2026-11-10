# Bounds of every exported entity model (its physics or mesh vertices), Hammer units: name → [mins, maxs].
import json, struct, sys, os, glob
out = {}
for f in glob.glob(sys.argv[1] + '/**/*.glb', recursive=True):
    b = open(f, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; g = json.loads(b[20:20 + n])
    lo = [1e9] * 3; hi = [-1e9] * 3
    for m in g.get('meshes', []):
        for p in m['primitives']:
            a = g['accessors'][p['attributes']['POSITION']]
            if 'min' in a: lo = [min(lo[i], a['min'][i]) for i in range(3)]; hi = [max(hi[i], a['max'][i]) for i in range(3)]
    if lo[0] < 1e9: k = os.path.basename(f).replace('_physics.glb', '').replace('.glb', ''); out[k] = [lo, hi] if k not in out else [[min(out[k][0][i], lo[i]) for i in range(3)], [max(out[k][1][i], hi[i]) for i in range(3)]]
json.dump(out, open(sys.argv[2], 'w')); print(len(out), 'entity models with bounds')
