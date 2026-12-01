# export_ents.py <map id>: a CS2 map's solid and moving entities — the parts of the map that aren't in its world mesh
# (doors, breakable grates and glass, solid props, brush walls) — each model exported once (look + collision, Source 2
# Viewer) to export/<id>/props/, and export/<id>/entities.json: what each is, where (Hammer origin, angles, scale), its
# files. import-cs2-map.mjs adds their collision (doors and breakables as the game's movers), convert_world.py their look.
# glass: a func_breakable of material 0, or a breakable prop whose model is glass (Inferno's shop fronts and apartment windows,
# Overpass's door glass — prop_dynamic, no material key); speed / slave: a door's swing pace and its double-door leaf.
import json, os, re, subprocess, sys
mid = sys.argv[1]; H = os.environ.get('CS2_EXTRACT') or os.path.expanduser('~/CS2-extract'); X = os.environ.get('S2V') or H + '/tools/s2v/Source2Viewer-CLI'; OUT = H + f'/export/{mid}/props'; os.makedirs(OUT, exist_ok=True)
G = os.environ.get('CS2_GAME') or H + '/game/game/csgo'; PAK = G + '/pak01_dir.vpk'; MAPV = G + f'/maps/de_{mid}.vpk'
def ents():
    out = []
    for b in re.split(r'\n====\d+====\n', open(H + f'/export/{mid}/ents.txt').read()):
        kv = {}
        for line in b.split('\n'):
            m = re.match(r'^(\S+)\s+(.*)$', line.strip())
            if m and m.group(1).lower() not in kv: kv[m.group(1).lower()] = m.group(2).strip().strip('"')   # (keys as the dump spells them, any case: StartDisabled = startdisabled)
        if 'classname' in kv: out.append(kv)
    return out
vec = lambda s: [float(v) for v in re.findall(r'-?[\d.]+(?:e-?\d+)?', s or '')][:3]
# Mode-only walls (Retakes, Wingman, …) stay out: in a normal match they're off.
OFF = re.compile(r'2v2|1v1|retake|wingman|blocker|hostage|armsrace|arms_race|gungame|coop|guardian|deathmatch|dm_|tutorial|training|danger', re.I)
keep = []
for e in ents():
    c = e['classname']; res = re.search(r'resource_name:"?([^"]+?)"?$', e.get('model', '')); model = res.group(1) if res else None
    if not model: continue
    if c == 'prop_door_rotating': kind = 'door'
    elif c == 'func_breakable': kind = 'break'
    # Physics props (pots, cans, bottles, stools, cinder blocks): CS2 pushes them about — they never stop a player.
    elif c in ('prop_physics_multiplayer', 'prop_physics_override', 'prop_physics'): kind = 'phys'
    # A breakable prop (Mirage's sheet-metal vent covers, its shutters): it breaks like a func_breakable.
    elif c in ('prop_dynamic', 'prop_dynamic_override') and e.get('solid', '6') != '0' and re.search(r'breakable', model + ' ' + e.get('targetname', ''), re.I): kind = 'break'
    elif c in ('prop_dynamic', 'prop_dynamic_override'): kind = 'solid' if e.get('solid', '6') != '0' else 'look'
    # func_brush: solidity 0 toggles (solid while enabled), 1 never solid (only seen), 2 always solid.
    elif c in ('func_brush', 'func_physbox', 'func_button', 'func_wall'): kind = 'look' if e.get('solidity') == '1' else 'solid'
    else: continue
    if OFF.search(e.get('targetname', '')) or e.get('startdisabled') in ('1', 'true') or e.get('rendermode') in ('kRenderNone', '10'): continue
    keep.append({ 'class': c, 'kind': kind, 'model': model, 'origin': vec(e.get('origin')) or [0, 0, 0], 'angles': vec(e.get('angles')) or [0, 0, 0],
                  'scale': vec(e.get('scales')) or [1, 1, 1], 'name': e.get('targetname', ''), 'distance': float(e.get('distance') or 90), 'health': float(e.get('health') or 0),
                  'material': e.get('material', ''), 'glass': (c == 'func_breakable' and e.get('material', '0') in ('', '0')) or (kind == 'break' and bool(re.search(r'glass|window', model, re.I))), 'mass': float(e.get('massscale') or 1),
                  # doors (gd-doors.js): degrees a second (CS2: 200; Inferno's wooden door 160) and the leaf this one moves with (Nuke's double doors)
                  'speed': float(e.get('speed') or 0), 'slave': e.get('slavename', ''),
                  # 1.9.4: its tint (Source's rendercolor, 0–255: the model's colour × it — Cache's blue door, Nuke's orange ones)
                  'rendercolor': vec(e.get('rendercolor')) or [255, 255, 255] })
# Each model once: its look (with materials) and its collision.
done = {}
for k in keep:
    m = k['model']
    if m in done: k.update(done[m]); continue
    base = os.path.join(OUT, re.sub(r'[^a-z0-9_]+', '_', m.lower().rsplit('.', 1)[0]))
    if not os.path.exists(base + '.glb'):
        src = MAPV if m.startswith('maps/') else PAK
        subprocess.run([X, '-i', src, '--game', G + '/gameinfo.gi', '-f', m + '_c', '-o', base + '.glb', '-d', '--gltf_export_format', 'glb', '--gltf_export_materials'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, cwd=OUT)
    files = { 'look': base + '.glb' if os.path.exists(base + '.glb') else None, 'physics': base + '_physics.glb' if os.path.exists(base + '_physics.glb') else None }
    done[m] = files; k.update(files)
json.dump(keep, open(H + f'/export/{mid}/entities.json', 'w'), indent=1)
from collections import Counter
print(mid, len(keep), 'entities', dict(Counter(k['kind'] for k in keep)), '· models', len(done), '· no look', sum(1 for v in done.values() if not v['look']), '· no collision', sum(1 for v in done.values() if not v['physics']))
