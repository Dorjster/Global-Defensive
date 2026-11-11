# Blender: a CS2 map's exported world (Source 2 Viewer GLB, metres, glTF axes: X = Hammer y, Y = Hammer z, Z = Hammer x)
# → a light render file for the game: only what lies near the play area, dense props simplified, one object per
# material, base colour textures only (≤ TEX px, WebP), glTF axes kept (the game places it with the map's own transform).
#   blender -b --factory-startup -P convert_world.py -- <in.glb> <out.glb> <xmin,xmax,ymin,ymax Hammer> [target tris] [tex px] [export dir] [keep maps]
# GD 1.1: target tris 0 = no simplifying at all (only the lossless merge of flat stretches: the full look Medium and up
# draw); keep maps 1 (env KEEP_MAPS) = each material's normal map and roughness kept too (≤ TEX px, never 2×: glTF's
# normalTexture / metallicRoughnessTexture — for the game's normal-map pass to come; it frees them at load until then).
# The light look for Low (look_all.sh: render/<id>_low.glb) is target 500000, 512 px, keep maps 0.
import bpy, sys, math, time, bmesh, os, json
import numpy as np
argv = sys.argv[sys.argv.index('--') + 1:]
src, dst, box = argv[0], argv[1], [float(v) for v in argv[2].split(',')]
TARGET = int(argv[3]) if len(argv) > 3 else 900000; TEX = int(argv[4]) if len(argv) > 4 else 512; EXP = argv[5] if len(argv) > 5 and argv[5] not in ('', '-') else None   # (EXP: the export folder — entities.json, movers.json)
KEEP = (argv[6] if len(argv) > 6 else os.environ.get('KEEP_MAPS', '0')) not in ('', '0', 'no', 'false')   # (GD 1.1: normal / roughness maps kept)
M = 39.3701; t0 = time.time()
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
print('imported', len(bpy.data.objects), 'objects', round(time.time() - t0), 's')
# Blender axes after import: (bx, by, bz) = (glTF X, −glTF Z, glTF Y) → Hammer x = −by·M, y = bx·M, z = bz·M.
MARGIN = 1200
def hammer_box(o):
    xs, ys = [], []
    for c in o.bound_box:
        w = o.matrix_world @ __import__('mathutils').Vector(c); xs.append(-w.y * M); ys.append(w.x * M)
    return min(xs), max(xs), min(ys), max(ys)
gone = 0
for o in list(bpy.data.objects):
    if o.type != 'MESH': continue
    x0, x1, y0, y1 = hammer_box(o)
    if x1 < box[0] - MARGIN or x0 > box[1] + MARGIN or y1 < box[2] - MARGIN or y0 > box[3] + MARGIN: bpy.data.objects.remove(o, do_unlink=True); gone += 1
# Not surfaces: the light blockers (no material — CS2's shadow casters: the grey spikes over Dust II) and effect cards
# (dust, steam, light shafts — Anubis's prefixed with its name) its shaders animate, and the game-mode-only barriers.
import re
FX = re.compile(r'(^|_)(dust_00\d|lightshaft|steam_|fog|godray|light_?beam|volum)|wrongway|retakes?_', re.I)   # (wrongway, retakes_blocker: barriers only Retakes / Arms Race show)
fx = 0
for o in list(bpy.data.objects):
    if o.type != 'MESH': continue
    mats = [m for m in o.data.materials]
    if not mats or all(m is None or FX.search(m.name.split('.')[0]) for m in mats): bpy.data.objects.remove(o, do_unlink=True); fx += 1
print('dropped', fx, 'light blockers and effect cards')
# The map's entities (export_ents.py): solid props, brush walls and decoration placed as Source places them, and the
# doors and breakables (movers.json) kept apart, named mover_e<entity> — the game swings, slides or removes them.
MOVERS = set(); ENT_OBJS = set()
if EXP and os.path.exists(os.path.join(EXP, 'entities.json')):
    import json, struct, mathutils
    def bbox(p):
        b = open(p, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; g = json.loads(b[20:20 + n]); lo = [1e9] * 3; hi = [-1e9] * 3
        for m in g.get('meshes', []):
            for q in m['primitives']:
                a = g['accessors'][q['attributes']['POSITION']]
                if 'min' in a: lo = [min(lo[i], a['min'][i]) for i in range(3)]; hi = [max(hi[i], a['max'][i]) for i in range(3)]
        return lo, hi
    def fix_turn(look, phys):   # a model's look may sit turned about the vertical against its collision: the quarter turn that matches
        if not phys: return 0
        lo, hi = bbox(look); plo, phi = bbox(phys); P = [(plo[1] * .0254, phi[1] * .0254), (plo[2] * .0254, phi[2] * .0254), (plo[0] * .0254, phi[0] * .0254)]; L = [(lo[i], hi[i]) for i in range(3)]
        cand = {0: L, 90: [L[2], L[1], (-L[0][1], -L[0][0])], -90: [(-L[2][1], -L[2][0]), L[1], L[0]], 180: [(-L[0][1], -L[0][0]), L[1], (-L[2][1], -L[2][0])]}
        err = {k: sum(abs(a[0] - b[0]) + abs(a[1] - b[1]) for a, b in zip(v, P)) for k, v in cand.items()}; return min(err, key=err.get)
    def amat(p, y, r):   # Source's angles (pitch, yaw, roll) → rotation (Hammer axes)
        sp, cp, sy, cy, sr, cr = math.sin(math.radians(p)), math.cos(math.radians(p)), math.sin(math.radians(y)), math.cos(math.radians(y)), math.sin(math.radians(r)), math.cos(math.radians(r))
        return mathutils.Matrix(((cp * cy, sp * sr * cy - cr * sy, sp * cr * cy + sr * sy, 0), (cp * sy, sp * sr * sy + cr * cy, sp * cr * sy - sr * cy, 0), (-sp, sr * cp, cr * cp, 0), (0, 0, 0, 1)))
    M_ = 39.3701; HfromG = mathutils.Matrix(((0, 0, M_, 0), (M_, 0, 0, 0), (0, M_, 0, 0), (0, 0, 0, 1))); GfromH = HfromG.inverted()
    C = mathutils.Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1))); Ci = C.inverted()   # glTF → Blender axes
    ents = json.load(open(os.path.join(EXP, 'entities.json'))); movers = json.load(open(os.path.join(EXP, 'movers.json'))) if os.path.exists(os.path.join(EXP, 'movers.json')) else []
    mover_of = {(tuple(round(v, 2) for v in m['origin']), m['look']): m['ent'] for m in movers}
    placed_n = 0
    for e in ents:
        if not e.get('look'): continue
        before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=e['look']); new = [o for o in bpy.data.objects if o not in before]
        turn = fix_turn(e['look'], e.get('physics')); R = mathutils.Matrix.Rotation(math.radians(turn), 4, 'Y')
        S = mathutils.Matrix.Diagonal((*e.get('scale', [1, 1, 1]), 1)); T = mathutils.Matrix.Translation(e['origin'])
        Mg = GfromH @ T @ amat(*e['angles']) @ S @ HfromG @ R; Mb = C @ Mg @ Ci
        for o in new:
            if o.parent is None or o.parent not in new: o.matrix_world = Mb @ o.matrix_world
            ENT_OBJS.add(o.name)
        ent = mover_of.get((tuple(round(v, 2) for v in e['origin']), e['look'])) if e['kind'] in ('door', 'break', 'phys') else None
        if ent is not None:   # (physics props — pots, cans, stools: prop_p<i>, pushed about in the game; doors and breakables: mover_e<entity>)
            for k, o in enumerate([o for o in new if o.type == 'MESH']): o.name = (f'prop_{ent}_{k}' if str(ent).startswith('p') else f'mover_e{ent}_{k}'); MOVERS.add(o.name)
        placed_n += 1
    print('entities placed', placed_n, '· movers', len(MOVERS))
meshes = [o for o in bpy.data.objects if o.type == 'MESH' and o.name not in MOVERS]
# Only what the game draws with: the colour UVs and the light-map UVs (CS2's baked light: the world's TEXCOORD_1); no
# paint weights (CS2 blends its two-layer walls by them). What has no light-map UVs (props CS2 lights from its light
# probes, the entities' own models) gets its own copies of its materials (<name>__nolm: lit per vertex, baked below)
# and an empty second set, so everything joins with the same two.
NOLM = {}
def nolm(m):
    if m is None or m.name.endswith('__nolm'): return m
    c = NOLM.get(m.name)
    if c is None: c = m.copy(); c.name = m.name + '__nolm'; NOLM[m.name] = c
    return c
for o in [o for o in bpy.data.objects if o.type == 'MESH']:
    me = o.data; lm = len(me.uv_layers) >= 2 and o.name not in ENT_OBJS and o.name not in MOVERS
    # CS2's light-map UVs are the last set (TEXCOORD_2 where there are three: the second is then a detail layer's —
    # read as the light map it stretched the whole atlas over a wall)
    if lm:
        while len(me.uv_layers) > 2: me.uv_layers.remove(me.uv_layers[1])
    while len(me.uv_layers) > (2 if lm else 1): me.uv_layers.remove(me.uv_layers[-1])
    me.uv_layers[0].name = 'UVMap'
    if lm: me.uv_layers[1].name = 'Lightmap'
    else:
        me.uv_layers.new(name='Lightmap', do_init=False)
        for i, m in enumerate(me.materials): me.materials[i] = nolm(m)
# GD 1.1 b5: what each material is in CS2 — its vmat (the importer keeps it as the material's 'vmat' property): the
# decals and overlays lying on walls and floors (static overlays, F_OVERLAY meshes, translucent decals — kept out of the
# simplifying and set flush on their surface below), the two-layer blends (CS2 paints a second texture over the first by
# vertex: Inferno's stone under its plaster, Dust II's asphalt; the export gives glTF only the first — layer2_of, its
# weight kept as the UV set 'Blend'), the surfaces a decal may rest on (is_rest: opaque, not foliage, glass, water or effects).
def base_of(n): return re.sub(r'(\.\d+)?(__nolm)?$', '', n or '')
VM = {}
def vmat(m):
    if m is None: return {}
    k = base_of(m.name)
    if k not in VM:
        v = m.get('vmat'); VM[k] = v.to_dict() if hasattr(v, 'to_dict') else (dict(v) if v else {})
    return VM[k]
DECAL_NAME = re.compile(r'decal|overlay|graffiti|poster|spray|stain|paint_?patch|paintswatch|puddle|leak|grime|rug', re.I)
def is_decal(m):
    v = vmat(m); sh = v.get('ShaderName', ''); ip = v.get('IntParams') or {}
    if 'static_overlay' in sh or ip.get('F_OVERLAY'): return True
    return bool(m is not None and DECAL_NAME.search(base_of(m.name)) and (ip.get('F_TRANSLUCENT') or ip.get('F_ALPHA_TEST')))
def is_rest(m):
    if m is None: return False
    v = vmat(m); sh = v.get('ShaderName', ''); ip = v.get('IntParams') or {}
    return not (is_decal(m) or re.search(r'foliage|glass|effects|water|unlit', sh) or ip.get('F_TRANSLUCENT') or FX.search(base_of(m.name)))
def layer2_of(m):   # (layer 2's colour, what drives its blend — height or blend modulation — and the blend's softness)
    v = vmat(m); tp = v.get('TextureParams') or {}; fp = v.get('FloatParams') or {}
    c2 = tp.get('g_tColor2') or tp.get('g_tLayer2Color') or tp.get('g_tColorB')
    if not c2 or 'parallax' in v.get('ShaderName', '') or c2 == (tp.get('g_tColor1') or tp.get('g_tColor')): return None
    h, mod = tp.get('g_tHeight2'), tp.get('g_tBlendModulation')
    soft = fp.get('g_flBlendSoftness2', fp.get('g_flBlendSoftness', 0.1 if h else 0.3))
    return c2, h, mod, max(0.02, min(0.5, float(soft)))
for o in meshes:
    me = o.data
    if 'Blend' in me.uv_layers: continue   # (a mesh shared by several objects — CS2's instanced props — is done once: each visit added another 'Blend' set until Blender's 8-set limit, and Cache's build failed)
    if '_TEXCOORD_4' in me.attributes and any(layer2_of(m) for m in me.materials if m):   # (CS2's paint blend: its x)
        a = me.attributes['_TEXCOORD_4']; n = len(a.data); k = {'FLOAT_COLOR': 4, 'BYTE_COLOR': 4, 'FLOAT_VECTOR': 3, 'FLOAT2': 2, 'FLOAT': 1}.get(a.data_type, 0)
        if k:
            buf = np.zeros(n * k, np.float32); a.data.foreach_get('color' if 'COLOR' in a.data_type else 'vector' if k > 1 else 'value', buf)
            w = np.clip(buf[0::k], 0, 1)
            if a.domain == 'POINT': lv = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', lv); w = w[lv]
            uv = me.uv_layers.new(name='Blend', do_init=False); uvw = np.zeros(len(me.loops) * 2, np.float32); uvw[0::2] = w; uv.data.foreach_set('uv', uvw)   # (a third UV set: TEXCOORD_2 — gltfpack keeps it, unlike a custom _ attribute)
for o in meshes:
    me = o.data
    for a in [a.name for a in me.color_attributes]: me.color_attributes.remove(me.color_attributes[a])
    for a in [a.name for a in me.attributes if not a.is_internal and a.name.startswith('_')]:
        me.attributes.remove(me.attributes[a])
DECALS = [o for o in meshes if o.data.materials and all(is_decal(m) for m in o.data.materials if m) and any(o.data.materials)]
DSET = set(o.name for o in DECALS); meshes = [o for o in meshes if o.name not in DSET]
print('decals kept apart:', len(DECALS), 'objects,', sum(len(o.data.polygons) for o in DECALS), 'faces')
tris = {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in meshes}
total = sum(tris.values()); print('kept', len(meshes), 'objects,', gone, 'far away dropped;', total, 'triangles')
# First, losslessly: flat stretches cut into many triangles (CS2 cuts its walls finely for blending paint) merged
# (within half a degree, keeping texture seams and material borders).
dg = bpy.context.evaluated_depsgraph_get()
for o in meshes:
    md = o.modifiers.new('flat', 'DECIMATE'); md.decimate_type = 'DISSOLVE'; md.angle_limit = math.radians(.5); md.delimit = {'UV', 'MATERIAL', 'SEAM', 'SHARP'}
dg = bpy.context.evaluated_depsgraph_get(); dg.update()
for o in meshes:
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); old = o.data; o.modifiers.clear(); o.data = me
    if old.users == 0: bpy.data.meshes.remove(old)
tris = {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in meshes}
total = sum(tris.values()); print('flat stretches merged:', total, 'triangles', round(time.time() - t0), 's')
# Then simplify the whole map at once (one mesh, one pass): the cheapest detail anywhere goes first — wire segments,
# bevels, the far side of dense props — and chunky things (rubble, rocks) keep their shape; each piece cut by the
# same share left Dust II's rubble as shards.
if TARGET > 0 and total > TARGET:
    # GD 1.1 b5: CS2's world is pieces laid against each other — a curb on the road, stair blocks, a frame round a door,
    # floor slabs, a wall's trims. The old pass collapsed the whole map by one share: plain pieces (a 2-triangle slab, a
    # curb, a riser) lost their shape or vanished and their borders crept, opening the cracks and holes you saw the void
    # through (Low: 76 of 160 floor spots on Dust II, 18 on Mirage). Now:
    #  (1) each piece's triangle density (triangles per m² of its surface): the densest — carved doors, roof and wall
    #      trims, wires, rubble, foliage, far scenery (wholly outside the play area + 400 units) first — are released,
    #      densest first, until releasing them can meet the target (assuming LOOSE_KEEP, 15%, of their triangles stay);
    #      the rest — the plain pieces that cover each other — are held whole (their vertices out of the vertex group:
    #      Blender never collapses an edge between two held vertices);
    #  (2) the export's split vertices welded (0.1 mm, WELD: texture / normal seams, pieces meeting corner to corner move
    #      as one; the welded edges marked sharp first, so every corner keeps CS2's normal);
    #  (3) pass 1 collapses only the released pieces' interiors (their borders held too); pass 2, only if the target is
    #      still out of reach (Dust II's light look: 4.5M → 0.5M), their borders as well, at half weight (last).
    # The share each released piece keeps (LOOSE_KEEP) follows the cut: 60% for a light one (the full look: 3.9M → 3M —
    # many pieces trimmed a little, none emptied), down to 15% for the light look. The plain pieces are never touched.
    goal = max(1, TARGET - sum(len(o.data.polygons) for o in DECALS)); need = total - goal; KEEP_ = float(os.environ.get('LOOSE_KEEP') or min(.6, max(.15, 1 - 1.5 * need / total))); P_ = 1500 - 400; rows = []
    for o in meshes:
        me = o.data; n = len(me.polygons); ar = np.empty(n, np.float32); me.polygons.foreach_get('area', ar); sc = o.matrix_world.to_scale(); t = sum(len(p.vertices) - 2 for p in me.polygons)
        x0, x1, y0, y1 = hammer_box(o); far = x1 < box[0] + P_ or x0 > box[1] - P_ or y1 < box[2] + P_ or y0 > box[3] - P_
        rows.append((1e12 if far else t / max(float(ar.sum()) * abs(sc[0] * sc[1]), 1e-4), t, o))
    rel = set(); got = 0.0
    for d, t, o in sorted(rows, key=lambda r: -r[0]):
        if got >= need: break
        rel.add(o.name); got += t * (1 - KEEP_)
    for d, t, o in rows:
        a_ = o.data.attributes.new('gd_loose', 'FLOAT', 'FACE'); a_.data.foreach_set('value', np.full(len(o.data.polygons), 1.0 if o.name in rel else 0.0, np.float32))
    print('pieces released for simplifying:', len(rel), 'of', len(rows), '·', sum(t for d, t, o in rows if o.name in rel), 'of', total, 'triangles')
    with bpy.context.temp_override(active_object=meshes[0], selected_editable_objects=meshes, selected_objects=meshes):
        bpy.ops.object.join()
    one = meshes[0]; meshes = [one]
    bm = bmesh.new(); bm.from_mesh(one.data); fid = bm.faces.layers.int.new('gd_fid')
    for i, f in enumerate(bm.faces): f[fid] = i
    for e in bm.edges:
        if e.is_boundary: e.smooth = False
    nv0, nf0 = len(bm.verts), len(bm.faces); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=float(os.environ.get('WELD', '0.0001'))); bm.verts.ensure_lookup_table(); bm.verts.index_update()
    # (welding drops the faces it makes doubled or degenerate — Dust II: ~11k of 2.5M, one a whole plaster wall by B
    # tunnels: a hole. Those faces are kept as they were, in a piece of their own that is never simplified.)
    lost = np.ones(nf0, bool); lost[[f[fid] for f in bm.faces]] = False
    if lost.any():
        b2 = bmesh.new(); b2.from_mesh(one.data); b2.faces.ensure_lookup_table(); bmesh.ops.delete(b2, geom=[f for f in b2.faces if not lost[f.index]], context='FACES_ONLY')
        bmesh.ops.delete(b2, geom=[v for v in b2.verts if not v.link_faces], context='VERTS'); km = bpy.data.meshes.new('gd_weld_kept'); b2.to_mesh(km); b2.free()
        for m in one.data.materials: km.materials.append(m)
        ko = bpy.data.objects.new('gd_weld_kept', km); ko.matrix_world = one.matrix_world; bpy.context.scene.collection.objects.link(ko)
    print('weld: faces', nf0, '→', len(bm.faces), '·', int(lost.sum()), 'kept apart as they were')
    if lost.any(): goal = max(1, goal - sum(len(p.vertices) - 2 for p in km.polygons))   # (they count against the target too)
    # (held: every corner of a plain piece's face — it never moves, so a plain face never changes — and every vertex on
    # an open border; and the ring round them: an edge between two held vertices is never collapsed, so neither moves)
    lay = bm.faces.layers.float.get('gd_loose'); loose = np.ones(len(bm.verts), bool); border = np.zeros(len(bm.verts), bool)
    if lay:
        for f in bm.faces:
            if f[lay] < .5:
                for v in f.verts: loose[v.index] = False
    for e in bm.edges:
        if not e.is_manifold: border[e.verts[0].index] = border[e.verts[1].index] = True
    def ring(m):
        r = m.copy()
        for e in bm.edges:
            a, b = e.verts[0].index, e.verts[1].index
            if m[a] or m[b]: r[a] = r[b] = True
        return r
    held1 = ring(~loose | border); held2 = ring(~loose)
    bm.to_mesh(one.data); bm.free()
    if 'gd_loose' in one.data.attributes: one.data.attributes.remove(one.data.attributes['gd_loose'])
    print('welded', nv0, '→', len(loose), 'vertices ·', int((~loose).sum()), 'held (plain pieces) ·', int((loose & border).sum()), 'borders of released pieces ·', int(held1.sum()), 'held with their ring in pass 1')
    # (pass 1: the released pieces' interiors only — every border held, nothing can empty; pass 2, only if still over:
    # their borders too, at half weight — after the interiors. The loose mark rides along as gd_loose2 through pass 1.)
    for step in (1, 2):
        now = sum(len(p.vertices) - 2 for p in one.data.polygons)
        if now <= goal * 1.02: break
        if step == 2:   # (the plain pieces as they are now — gd_loose2 rode along through pass 1)
            bm = bmesh.new(); bm.from_mesh(one.data); lay = bm.verts.layers.float.get('gd_loose2'); held2 = np.array([v[lay] for v in bm.verts], np.float32) < .5 if lay else np.ones(len(bm.verts), bool); border = np.zeros(len(bm.verts), bool)
            for e in bm.edges:
                if not e.is_manifold: border[e.verts[0].index] = border[e.verts[1].index] = True
            bm.free(); vg = one.vertex_groups.new(name='gd_free'); vg.add(np.nonzero(~held2 & ~border)[0].tolist(), 1.0, 'REPLACE'); vg.add(np.nonzero(~held2 & border)[0].tolist(), 0.5, 'REPLACE')
        else:
            a_ = one.data.attributes.new('gd_loose2', 'FLOAT', 'POINT'); a_.data.foreach_set('value', (~held2).astype(np.float32))
            vg = one.vertex_groups.new(name='gd_free'); vg.add(np.nonzero(~held1)[0].tolist(), 1.0, 'REPLACE')
        md = one.modifiers.new('dec', 'DECIMATE'); md.decimate_type = 'COLLAPSE'; md.ratio = min(1, goal / now); md.use_collapse_triangulate = True
        md.vertex_group = 'gd_free'; md.vertex_group_factor = float(os.environ.get('LOCK', '100'))
        dg = bpy.context.evaluated_depsgraph_get(); dg.update()
        me = bpy.data.meshes.new_from_object(one.evaluated_get(dg)); old = one.data; one.modifiers.clear(); one.data = me
        if old.users == 0: bpy.data.meshes.remove(old)
        for g_ in list(one.vertex_groups): one.vertex_groups.remove(g_)
        print(f'simplified as one (pass {step}: ' + ('interiors' if step == 1 else 'and released borders') + '):', sum(len(p.vertices) - 2 for p in me.polygons), 'triangles (target', goal, ')', round(time.time() - t0), 's')
    if 'gd_loose2' in one.data.attributes: one.data.attributes.remove(one.data.attributes['gd_loose2'])
for o in meshes:
    if 'gd_loose' in o.data.attributes: o.data.attributes.remove(o.data.attributes['gd_loose'])
# GD 1.1 b5: each decal set on the surface under it, 1.5 mm out along its own normal (the game's polygon offset keeps it
# drawn over). Source 2 Viewer's export puts every overlay mesh 15.5 Hammer units (0.39 m) out in front of the surface it
# lies on — measured on Mirage's rugs, posters, graffiti and site arrows and Dust II's signs, every one the same — which
# is the "paint and carpets floating in mid-air". Each corner looks DECAL_REACH (0.6 m) behind itself along the decal's
# normal for a surface facing the same way (and 5 cm in front: one the simplifying raised over it); the decal's own
# offset is the median of its corners' finds — a corner whose find is that far (± 5 cm) lands on its find, the rest move
# by the median (a corner over a hole or past an edge). A decal with no surface found stays where it was.
def snap_decals():
    if not DECALS: return
    from mathutils.bvhtree import BVHTree; import mathutils
    V, T = [], []; base = 0
    for o in [o for o in bpy.data.objects if o.type == 'MESH' and o.name not in DSET and o.name not in MOVERS]:
        me = o.data; me.calc_loop_triangles(); n = len(me.vertices)
        rest = np.array([is_rest(m) for m in me.materials] or [False]); nt = len(me.loop_triangles)
        if not nt or not rest.any(): continue
        mw = np.array(o.matrix_world, np.float32); co = np.empty(n * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3) @ mw[:3, :3].T + mw[:3, 3]
        tv = np.empty(nt * 3, np.int32); me.loop_triangles.foreach_get('vertices', tv); mi = np.empty(nt, np.int32); me.loop_triangles.foreach_get('material_index', mi)
        tv = tv.reshape(-1, 3)[rest[np.minimum(mi, len(rest) - 1)]]
        V.append(co); T.append(tv + base); base += n
    if not T: return
    bvh = BVHTree.FromPolygons(np.concatenate(V).tolist(), np.concatenate(T).tolist(), all_triangles=True)
    R, EPS, TOL = float(os.environ.get('DECAL_REACH', '0.6')), 0.0015, 0.05; moved, kept, offs = 0, 0, []
    for o in DECALS:
        me = o.data; mw = o.matrix_world; mwi = mw.inverted(); nm = mw.to_3x3().inverted().transposed(); finds = []
        for v in me.vertices:
            p = mw @ v.co; n = (nm @ v.normal).normalized(); best = None
            for d, sgn, r in ((-n, 1, R), (n, -1, TOL)):   # (behind it: it floats; in front: it sank)
                hit = bvh.ray_cast(p, d, r)
                if hit[0] is not None and hit[1].dot(n) > 0.5 and (best is None or hit[3] < abs(best[1])): best = (hit[0], hit[3] * sgn)
            finds.append((v, p, n, best))
        got = [b[1] for _, _, _, b in finds if b]
        if not got: kept += len(finds); continue
        med = float(np.median(got)); offs.append(med)
        for v, p, n, b in finds:
            q = b[0] + n * EPS if b and abs(b[1] - med) < TOL else p - n * (med - EPS)
            v.co = mwi @ q; moved += 1
    o_ = np.array(offs) if offs else np.zeros(1)
    print(f'decals set flush: {len(offs)} decals, {moved} corners (offset median {np.median(o_) * 39.37:.2f} Hammer units, 10–90% {np.percentile(o_, 10) * 39.37:.2f}–{np.percentile(o_, 90) * 39.37:.2f}); {kept} corners of decals with no surface within {R * 39.37:.0f} left as they were')
snap_decals()
# Materials: base colour (and its alpha) only — no normal / roughness / metal maps: the game lights maps simply. With KEEP
# (GD 1.1): the Normal input (its Normal Map node and image) and Roughness (its image, through its Separate Color node)
# stay linked, so glTF exports them; metal, specular, emission and coat still go (CS2's world is not metallic).
used_imgs = set(); spare_imgs = set()
for mat in bpy.data.materials:
    if not mat.use_nodes: continue
    nt = mat.node_tree; bsdf = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if not bsdf: continue
    for name in (('Metallic', 'Specular IOR Level', 'Emission Color', 'Coat Normal') if KEEP else ('Normal', 'Metallic', 'Roughness', 'Specular IOR Level', 'Emission Color', 'Coat Normal')):
        s = bsdf.inputs.get(name)
        if s:
            for l in list(s.links): nt.links.remove(l)
    if bsdf.inputs.get('Metallic'): bsdf.inputs['Metallic'].default_value = 0
    if bsdf.inputs.get('Roughness') and not (KEEP and bsdf.inputs['Roughness'].links): bsdf.inputs['Roughness'].default_value = 1
    for n in list(nt.nodes):
        if n.type == 'BUMP' or (not KEEP and n.type in ('NORMAL_MAP', 'SEPARATE_COLOR', 'SEPARATE_RGB')): nt.nodes.remove(n)
    def feed(sock):
        for l in sock.links:
            n = l.from_node
            if n.type == 'TEX_IMAGE' and n.image: used_imgs.add(n.image.name)
            for i in n.inputs: feed(i)
    for name in ('Base Color', 'Alpha'):
        if bsdf.inputs.get(name): feed(bsdf.inputs[name])
    if KEEP:
        before = set(used_imgs)
        for name in ('Normal', 'Roughness'):
            if bsdf.inputs.get(name): feed(bsdf.inputs[name])
        spare_imgs |= used_imgs - before   # (sized at TEX, never twice it: below)
    for n in list(nt.nodes):   # image nodes left feeding nothing (the dropped maps)
        if n.type == 'TEX_IMAGE' and (not n.image or n.image.name not in used_imgs) and not any(o.links for o in n.outputs): nt.nodes.remove(n)
# Images with no pixels (their texture wasn't in the downloaded archives): their nodes go, the material keeps its colour
# — the exporter would write a texture with no image, and the game's loader refuses the whole file for it.
for mat in bpy.data.materials:
    if not mat.use_nodes: continue
    for n in list(mat.node_tree.nodes):
        if n.type == 'TEX_IMAGE' and (not n.image or not n.image.size[0]): mat.node_tree.nodes.remove(n)
# GD 1.1 b5 "the map needs textures": what CS2 draws that glTF's single base colour leaves out —
#  · two-layer blends (layer2_of): layer 2's colour, with what drives its blend in its alpha (the threshold the vertex's
#    blend weight must pass: 1 − layer 2's height, or the blend modulation's green — Source's blend modulate texture),
#    ≤ TEX px, given glTF as the emissive texture (the world has no emission of its own: unlinked above) and its
#    softness as the material's extras gdL2 — the game mixes it over layer 1 by the vertex's weight, TEXCOORD_2.x (dist/cs2-render.js
#    CS2_L2). Inferno, Cache, Overpass, Ancient: a third to two thirds of their surfaces; Dust II's roads.
#  · a colour that is one constant (Nuke's metal panels, vents, stripes: a 1 × 1 picture — CS2 draws their detail from
#    the ambient occlusion and normal maps): the colour × its AO map, so they have their texture on every preset.
EXPD = [os.path.dirname(os.path.abspath(src))] + ([os.path.join(EXP, 'props')] if EXP else [])
def png_of(vtex):
    if not vtex: return None
    for d in EXPD:
        f = os.path.join(d, vtex.rsplit('.', 1)[0] + '.png')
        if os.path.exists(f): return f
    return None
def pix(img, w, h):   # (an image's pixels at w × h, as stored: sRGB stays sRGB)
    if (img.size[0], img.size[1]) != (w, h): img = img.copy(); img.scale(w, h)
    a = np.empty(w * h * 4, np.float32); img.pixels.foreach_get(a); return a.reshape(h, w, 4)
def made(name, a):
    h, w = a.shape[:2]; im = bpy.data.images.new(name, w, h, alpha=True); im.pixels.foreach_set(a.ravel()); im.pack(); return im
srgb = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.power(np.maximum(c, 0), 1 / 2.4) - .055)
lin = lambda c: np.where(c <= .04045, c / 12.92, np.power((c + .055) / 1.055, 2.4))
L2IMG = {}; nl2 = nao = 0
for mat in bpy.data.materials:
    if not mat.use_nodes: continue
    nt = mat.node_tree; bsdf = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if not bsdf: continue
    L = layer2_of(mat)
    if L and png_of(L[0]):
        key = (L[0], L[1], L[2])
        if key not in L2IMG:
            c = bpy.data.images.load(png_of(L[0]), check_existing=True); w, h = c.size
            if w and h:
                k = min(1, TEX / max(w, h)); w, h = max(4, int(w * k)), max(4, int(h * k)); a = pix(c, w, h).copy()
                g = png_of(L[1]) or png_of(L[2]); t = None
                if g:
                    gi = bpy.data.images.load(g, check_existing=True); ga = pix(gi, w, h)
                    t = 1 - ga[..., 0] if L[1] else ga[..., 1]
                a[..., 3] = t if t is not None else .5
                L2IMG[key] = made('gdl2_' + os.path.basename(png_of(L[0])).rsplit('.', 1)[0], a)
            else: L2IMG[key] = None
        im = L2IMG[key]
        if im:
            node = nt.nodes.new('ShaderNodeTexImage'); node.image = im
            # (the albedo's own UVs: CS2's layers share them unless scaled — g_vTexCoordScale2 is 1 on every map's blends)
            uvsrc = next((l.from_node for n in nt.nodes if n.type == 'TEX_IMAGE' for l in n.inputs['Vector'].links), None)
            if uvsrc is not None: nt.links.new(uvsrc.outputs[0], node.inputs['Vector'])
            nt.links.new(node.outputs['Color'], bsdf.inputs['Emission Color']); bsdf.inputs['Emission Strength'].default_value = 1.0
            mat['gdL2'] = round(L[3], 3); used_imgs.add(im.name); spare_imgs.add(im.name); nl2 += 1
    # a constant colour with an AO map: their product
    v = vmat(mat); tp = v.get('TextureParams') or {}; ao = tp.get('g_tAmbientOcclusion') or tp.get('g_tLayer1AmbientOcclusion')
    if ao and 'default_ao' not in ao and png_of(ao) and bsdf.inputs['Base Color'].links:
        col = None
        def find(sock):
            for l in sock.links:
                n = l.from_node
                if n.type == 'TEX_IMAGE' and n.image: return n
                for i in n.inputs:
                    r = find(i)
                    if r: return r
            return None
        cn = find(bsdf.inputs['Base Color'])
        if cn and cn.image.size[0] and max(cn.image.size) <= 4:
            aoi = bpy.data.images.load(png_of(ao), check_existing=True); w, h = aoi.size
            if w and h:
                k = min(1, TEX / max(w, h)); w, h = max(4, int(w * k)), max(4, int(h * k))
                c = pix(cn.image, 1, 1)[0, 0]; A = pix(aoi, w, h)[..., 0]; out = np.empty((h, w, 4), np.float32)
                for ch in range(3): out[..., ch] = srgb(lin(c[ch]) * A)
                out[..., 3] = c[3]; im = made('gdao_' + base_of(mat.name), out); cn.image = im; used_imgs.add(im.name); nao += 1
print('two-layer blends:', nl2, 'materials,', len([i for i in L2IMG.values() if i]), 'layer-2 pictures · flat colours given their AO:', nao)
# The largest surfaces (ground, walls — the materials covering half the map, at most BIG images) keep twice TEX: what
# you look at most stays sharp; small props stay at TEX. (GD 1.1 b5: BIG_SHARE / BIG_N from the environment — look_all.sh:
# the full look 75% / 128, Medium and up; the light look for Low as before, 50% / 64.)
import numpy as np
area = {}
for o in [o for o in bpy.data.objects if o.type == 'MESH']:
    me = o.data; n = len(me.polygons); a = np.empty(n, np.float32); mi = np.empty(n, np.int32); me.polygons.foreach_get('area', a); me.polygons.foreach_get('material_index', mi)
    for i, m in enumerate(me.materials):
        if m: area[m.name.replace('__nolm', '')] = area.get(m.name.replace('__nolm', ''), 0) + float(a[mi == i].sum())
def images_of(mat):
    out = set()
    if mat and mat.use_nodes:
        for n in mat.node_tree.nodes:
            if n.type == 'TEX_IMAGE' and n.image: out.add(n.image.name)
    return out
BIG = int(os.environ.get('BIG_N', '64')); SHARE = float(os.environ.get('BIG_SHARE', '.5')); big = set(); acc = 0; tot = sum(area.values()) or 1
for name, a in sorted(area.items(), key=lambda kv: -kv[1]):
    if acc > tot * SHARE or len(big) >= BIG: break
    big |= images_of(bpy.data.materials.get(name)); acc += a
for img in bpy.data.images:
    if img.name not in used_imgs or not img.size[0]: continue
    w, h = img.size; k = min(1, (TEX * 2 if img.name in big and img.name not in spare_imgs else TEX) / max(w, h))
    if k < 1: img.scale(max(4, int(w * k)), max(4, int(h * k)))
print('textures', len(used_imgs), '·', len(big), 'at', TEX * 2, 'px', '·', len(spare_imgs), 'normal / roughness kept' if KEEP else '', round(time.time() - t0), 's')
# Baked light for what has no light-map UVs (the __nolm materials), per vertex, the way the light map holds it for the
# rest: RGB = the irradiance of the nearest light-mapped surface (the light map, read there), A = whether the sun
# reaches the vertex (a ray toward the sun, through the map's opaque surfaces). Stored / LSCALE (the game multiplies).
LSCALE = 4.0
def bake_vertex_light():
    import OpenImageIO as oiio, mathutils
    from mathutils.bvhtree import BVHTree
    from mathutils.geometry import barycentric_transform
    if not EXP: return
    irr_f = next((os.path.join(EXP, 'light', f) for f in ('irradiance.exr', 'irradiance.png') if os.path.exists(os.path.join(EXP, 'light', f))), None)
    if not irr_f: print('no light map: vertex light skipped'); return
    b = oiio.ImageBuf(irr_f); sp = b.spec(); N = 2048; b = oiio.ImageBufAlgo.resize(b, roi=oiio.ROI(0, N, 0, N, 0, 1, 0, sp.nchannels)); IRR = np.clip(b.get_pixels(oiio.FLOAT)[..., :3], 0, None)
    sun = sun_of(EXP); S = mathutils.Vector(sun['dir_blender'])
    objs = [o for o in bpy.data.objects if o.type == 'MESH']
    V, T, LT, LUV, MI, OP = [], [], [], [], [], []; base = 0; per = []
    opaque = {}
    for o in objs:
        for m in o.data.materials:
            if m and m.name not in opaque:
                bsdf = next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None) if m.use_nodes else None
                opaque[m.name] = not (bsdf and bsdf.inputs.get('Alpha') and (bsdf.inputs['Alpha'].links or bsdf.inputs['Alpha'].default_value < 1))
    for o in objs:
        me = o.data; me.calc_loop_triangles(); mw = np.array(o.matrix_world, np.float32)
        n = len(me.vertices); co = np.empty(n * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3) @ mw[:3, :3].T + mw[:3, 3]
        nr = np.empty(n * 3, np.float32); me.vertices.foreach_get('normal', nr); nr = nr.reshape(-1, 3) @ mw[:3, :3].T; nr /= np.maximum(np.linalg.norm(nr, axis=1, keepdims=True), 1e-9)
        nt = len(me.loop_triangles); tv = np.empty(nt * 3, np.int32); me.loop_triangles.foreach_get('vertices', tv); tv = tv.reshape(-1, 3)
        tl = np.empty(nt * 3, np.int32); me.loop_triangles.foreach_get('loops', tl); tl = tl.reshape(-1, 3); mi = np.empty(nt, np.int32); me.loop_triangles.foreach_get('material_index', mi)
        uv = np.empty(len(me.loops) * 2, np.float32); me.uv_layers['Lightmap'].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
        names = [m.name if m else '' for m in me.materials]; isno = np.array([nm.endswith('__nolm') for nm in names] or [True]); isop = np.array([opaque.get(nm, True) for nm in names] or [True])
        lm_t = ~isno[mi]; op_t = isop[mi]
        per.append((o, co, nr, tv, mi, isno)); V.append(co); T.append(tv[op_t] + base); LT.append(tv[lm_t] + base); LUV.append(uv[tl[lm_t]]); base += n
    V = np.concatenate(V); T = np.concatenate(T); LT = np.concatenate(LT); LUV = np.concatenate(LUV)
    shadow = BVHTree.FromPolygons(V.tolist(), T.tolist(), all_triangles=True); near = BVHTree.FromPolygons(V.tolist(), LT.tolist(), all_triangles=True)
    print('vertex light: shadow casters', len(T), '· light-mapped', len(LT), round(time.time() - t0), 's')
    Vec = mathutils.Vector; fill = np.median(IRR.reshape(-1, 3), axis=0); done = 0
    for o, co, nr, tv, mi, isno in per:
        me = o.data; want = np.zeros(len(co), bool); want[np.unique(tv[isno[mi]])] = True
        col = np.zeros((len(co), 4), np.float32); col[:, 3] = 1
        for v in np.nonzero(want)[0]:
            p = Vec(co[v].tolist()); n = Vec(nr[v].tolist()); loc, _, i, _ = near.find_nearest(p, 4.0)
            if loc is None: c = fill
            else:
                a, b_, c_ = LT[i]; u = barycentric_transform(loc, Vec(V[a].tolist()), Vec(V[b_].tolist()), Vec(V[c_].tolist()), Vec((*LUV[i][0], 0)), Vec((*LUV[i][1], 0)), Vec((*LUV[i][2], 0)))
                c = IRR[min(N - 1, max(0, int((1 - u.y) * N))), min(N - 1, max(0, int(u.x * N)))] if u.x == u.x and u.y == u.y else fill   # (a degenerate triangle: no UV there)
            d = n.dot(S); org = p + n * (.02 if d >= 0 else -.02) + S * .02
            hit = shadow.ray_cast(org, S, 600.0)[0]
            col[v, :3] = c / LSCALE; col[v, 3] = 0.0 if hit is not None else 1.0
        done += int(want.sum())
        ca = me.color_attributes.new('BakedLight', 'FLOAT_COLOR', 'POINT'); ca.data.foreach_set('color', col.ravel()); me.color_attributes.active_color = ca
    print('vertex light:', done, 'vertices', round(time.time() - t0), 's')
def sun_of(exp):   # the map's light_environment: where the sun shines from (Blender axes), its colour and brightness
    import re
    txt = open(os.path.join(exp, 'ents.txt')).read(); kv = {}
    for blk in re.split(r'\n====\d+====\n', txt):
        if re.search(r'^classname\s+"?light_environment"?\s*$', blk, re.M):
            for line in blk.split('\n'):
                m = re.match(r'^(\S+)\s+(.*)$', line.strip())
                if m and m.group(1) not in kv: kv[m.group(1)] = m.group(2).strip().strip('"')
            break
    nums = lambda v: [float(x) for x in re.findall(r'-?[\d.]+', v or '')]
    p, y = (nums(kv.get('angles')) + [50, 45])[:2]; p, y = math.radians(p), math.radians(y)
    # Toward the sun (Hammer axes). The light's forward axis reversed matched none of CS2's own baked shadows (IoU 0.001 on
    # every map); the entity's up axis (yaw its yaw, 90° − pitch up) comes near on most (Mirage 60/318 → 30° up toward
    # 318°) but not all (Cache: 45° up, its shadows say 24°). So each map's sun as fitted to its baked shadows
    # (build/sun_fit.json: game yaw / elevation, the floors' sun mask against live shadows for every direction), and the
    # up axis where there is no fit.
    LH = (math.sin(p) * math.cos(y), math.sin(p) * math.sin(y), math.cos(p))
    fits = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'sun_fit.json'); mid = os.path.basename(os.path.normpath(exp))
    if os.path.exists(fits) and mid in json.load(open(fits)):
        f = json.load(open(fits))[mid]; Y, E = math.radians(f['yaw']), math.radians(f['elev']); gx, gy, gz = math.cos(E) * math.cos(Y), math.sin(E), math.cos(E) * math.sin(Y)
        LH = (gx, -gz, gy)   # (game x = Hammer x, y = Hammer z, z = −Hammer y)
    col = (nums(kv.get('color')) + [255, 255, 255])[:3]; br = (nums(kv.get('brightness')) or [2.5])[0] * (nums(kv.get('brightnessscale')) or [1])[0]
    return { 'dir_hammer': LH, 'dir_blender': (LH[1], -LH[0], LH[2]), 'color': [c / 255 for c in col], 'brightness': br }
bake_vertex_light()
if EXP: json.dump(sun_of(EXP), open(dst.rsplit('.', 1)[0] + '_sun.json', 'w'))
# One object per material (fewer pieces to draw): group the objects by their first material and join each group.
groups = {}
for o in [o for o in bpy.data.objects if o.type == 'MESH' and o.name not in MOVERS]:
    key = o.data.materials[0].name if o.data.materials and o.data.materials[0] else '-'
    groups.setdefault(key, []).append(o)
for key, objs in groups.items():
    if len(objs) < 2: continue
    with bpy.context.temp_override(active_object=objs[0], selected_editable_objects=objs, selected_objects=objs):
        bpy.ops.object.join()
objs = [o for o in bpy.data.objects if o.type == 'MESH']; total = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in objs)
print('joined into', len(objs), 'objects,', total, 'triangles', round(time.time() - t0), 's')
# (GD 1.1 b5: the blend weight is the third UV set, 'Blend' — glTF TEXCOORD_2, three.js geometry 'uv2' (its x); the
# materials' extras only gdL2; only the baked vertex light as a colour, no stray custom attributes)
for o in [o for o in bpy.data.objects if o.type == 'MESH']:
    for a in [a.name for a in o.data.color_attributes if a.name != 'BakedLight']: o.data.color_attributes.remove(o.data.color_attributes[a])   # (only the baked vertex light is COLOR_0)
    for a in [a.name for a in o.data.attributes if a.name.startswith('_') and not a.is_internal]: o.data.attributes.remove(o.data.attributes[a])
for m in bpy.data.materials:
    for k in [k for k in m.keys() if k != 'gdL2']: del m[k]
for d in (bpy.data.objects, bpy.data.meshes, bpy.data.images, bpy.data.textures):
    for x in d:
        for k in list(x.keys()): del x[k]
bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB', export_image_format='WEBP', export_image_quality=int(os.environ.get('IMG_Q', '80')), export_yup=True,
    export_normals=True, export_texcoords=True, export_vertex_color='ACTIVE', export_materials='EXPORT', export_cameras=False, export_lights=False, export_animations=False,
    export_skins=False, export_morph=False, export_extras=True)
# Check: every texture has its image (else the game's loader refuses the file).
import os, json, struct
b = open(dst, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; g = json.loads(b[20:20 + n]); ni = len(g.get('images', []))
bad = [i for i, t in enumerate(g.get('textures', [])) if (t.get('source', t.get('extensions', {}).get('EXT_texture_webp', {}).get('source'))) is None]
if bad: raise SystemExit(f'ERROR: {len(bad)} textures without an image in {dst}')
print('WROTE', dst, round(os.path.getsize(dst) / 2**20, 1), 'MB', round(time.time() - t0), 's')
