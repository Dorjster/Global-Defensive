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
for o in meshes:
    me = o.data
    for a in [a.name for a in me.color_attributes]: me.color_attributes.remove(me.color_attributes[a])
    for a in [a.name for a in me.attributes if not a.is_internal and a.name.startswith('_')]:
        me.attributes.remove(me.attributes[a])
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
    with bpy.context.temp_override(active_object=meshes[0], selected_editable_objects=meshes, selected_objects=meshes):
        bpy.ops.object.join()
    one = meshes[0]; meshes = [one]
    md = one.modifiers.new('dec', 'DECIMATE'); md.decimate_type = 'COLLAPSE'; md.ratio = TARGET / total; md.use_collapse_triangulate = True
    dg = bpy.context.evaluated_depsgraph_get(); dg.update()
    me = bpy.data.meshes.new_from_object(one.evaluated_get(dg)); old = one.data; one.modifiers.clear(); one.data = me
    if old.users == 0: bpy.data.meshes.remove(old)
    print('simplified as one:', sum(len(p.vertices) - 2 for p in me.polygons), 'triangles', round(time.time() - t0), 's')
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
# The largest surfaces (ground, walls — the materials covering half the map, at most BIG images) keep twice TEX: what
# you look at most stays sharp; small props stay at TEX.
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
BIG = 64; big = set(); acc = 0; tot = sum(area.values()) or 1
for name, a in sorted(area.items(), key=lambda kv: -kv[1]):
    if acc > tot * .5 or len(big) >= BIG: break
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
bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB', export_image_format='WEBP', export_image_quality=80, export_yup=True,
    export_normals=True, export_texcoords=True, export_vertex_color='ACTIVE', export_materials='EXPORT', export_cameras=False, export_lights=False, export_animations=False,
    export_skins=False, export_morph=False, export_extras=False)
# Check: every texture has its image (else the game's loader refuses the file).
import os, json, struct
b = open(dst, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; g = json.loads(b[20:20 + n]); ni = len(g.get('images', []))
bad = [i for i, t in enumerate(g.get('textures', [])) if (t.get('source', t.get('extensions', {}).get('EXT_texture_webp', {}).get('source'))) is None]
if bad: raise SystemExit(f'ERROR: {len(bad)} textures without an image in {dst}')
print('WROTE', dst, round(os.path.getsize(dst) / 2**20, 1), 'MB', round(time.time() - t0), 's')
