# collect_overlays.py <map id>: CS2's static overlays (and, GD 1.1 b5, its overlay meshes and translucent decals) of a map (graffiti, stains, signs, road paint: csgo_static_overlay
# materials, drawn on walls and floors) from its exported world (Source 2 Viewer GLB: each material's vmat in its
# extras) → {name: [blend mode, opacity]} on stdout (JSON). Blend modes as CS2's shader: 1 translucent (lit), 2 cut out
# by alpha (lit), 3 mod2x (unlit: grey 128 leaves the surface as it is), others drawn as 1. The converted look keeps
# the material names (Blender adds .001 … to repeats), not their vmat — the game matches them by name.
import json, struct, sys, os, re
DECAL = re.compile(r'decal|overlay|graffiti|poster|spray|stain|paint_?patch|paintswatch|puddle|leak|grime|rug', re.I)   # (as convert_world.py is_decal)
mid = sys.argv[1]; f = os.path.join(os.environ.get('CS2_EXTRACT') or os.path.expanduser('~/CS2-extract'), 'export', mid, 'world2', 'world.glb'); out = {}
if os.path.exists(f):
    b = open(f, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n])
    for m in j.get('materials', []):
        v = (m.get('extras') or {}).get('vmat') or {}; ip, fp = v.get('IntParams', {}), v.get('FloatParams', {})
        # GD 1.1 b5: also CS2's overlay meshes in its other world shaders (F_OVERLAY: Dust II's site paint and signs,
        # Mirage's rugs, posters and graffiti) and translucent decals by name — the same decals convert_world.py sets
        # flush on their surface: drawn over it (blended, or cut out where alpha-tested), never as solid sheets.
        if 'static_overlay' not in v.get('ShaderName', ''):
            if ip.get('F_OVERLAY') or (DECAL.search(m['name']) and (ip.get('F_TRANSLUCENT') or ip.get('F_ALPHA_TEST'))):
                out[m['name']] = [2 if ip.get('F_ALPHA_TEST') and not ip.get('F_TRANSLUCENT') else 1, round(fp.get('g_flOpacityScale', 1) if fp.get('g_flOpacityScale') is not None else 1, 3)]
            continue
        mode = ip.get('F_BLEND_MODE') or 1
        out[m['name']] = [mode if mode in (1, 2, 3) else 1, round(fp.get('g_flOpacityScale', 1) if fp.get('g_flOpacityScale') is not None else 1, 3)]
print(json.dumps(out, separators=(',', ':')))
