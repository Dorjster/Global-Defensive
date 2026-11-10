# collect_overlays.py <map id>: CS2's static overlays of a map (graffiti, stains, signs, road paint: csgo_static_overlay
# materials, drawn on walls and floors) from its exported world (Source 2 Viewer GLB: each material's vmat in its
# extras) → {name: [blend mode, opacity]} on stdout (JSON). Blend modes as CS2's shader: 1 translucent (lit), 2 cut out
# by alpha (lit), 3 mod2x (unlit: grey 128 leaves the surface as it is), others drawn as 1. The converted look keeps
# the material names (Blender adds .001 … to repeats), not their vmat — the game matches them by name.
import json, struct, sys, os
mid = sys.argv[1]; f = os.path.join(os.environ.get('CS2_EXTRACT') or os.path.expanduser('~/CS2-extract'), 'export', mid, 'world2', 'world.glb'); out = {}
if os.path.exists(f):
    b = open(f, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n])
    for m in j.get('materials', []):
        v = (m.get('extras') or {}).get('vmat') or {}
        if 'static_overlay' not in v.get('ShaderName', ''): continue
        ip, fp = v.get('IntParams', {}), v.get('FloatParams', {}); mode = ip.get('F_BLEND_MODE') or 1
        out[m['name']] = [mode if mode in (1, 2, 3) else 1, round(fp.get('g_flOpacityScale', 1) if fp.get('g_flOpacityScale') is not None else 1, 3)]
print(json.dumps(out, separators=(',', ':')))
