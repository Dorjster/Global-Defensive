# export_missing.py [ids…] [--assets <user-assets>] [--work <dir>] [--install]
# The CS2 items the game offers that had no CS2 model here yet — the AUG, the decoy and the incendiary grenade (no
# cs2_aug / cs2_decoy / cs2_incendiary first-person set, no world model: the old pack's AUG, recoloured smoke cans) —
# made from the CS2 install on this computer (~/CS2-extract: its pak01 and Source 2 Viewer CLI), the same way as the
# 37 sets already in user-assets/fp (~/CS2-extract/build/build_all.py → build_set.py: CS2's Driver Gloves view-model
# mesh with the set's 'cs2_glove' slot, which the game paints with the imported glove's material; the weapon's HD body;
# CS2's own view-model clips baked on; CS2's camera offset) and the CS2 world models in user-assets/weapons (the
# weapon's own mesh, centimetres, muzzle −z: world_bin.py). Per id:
#   fp/cs2_<id>.glb                    first-person set: idle, draw, fire / prime, throw, throwlow, reload, inspect
#   weapons/<id>.bin + -main-{base,normal,orm}.jpg   world model: other players' hands, in flight, landed, dropped
#   (the molotov: the world model only — its set was made with the others; CS2's bottle without the lighter or flame card)
# Never written over an existing file (each name is new). --install puts them in <assets> and lists them in its
# manifest.json (the old one kept first as <assets>/manifest.bak-<stamp>.json), with a new hash so browsers fetch them.
# --replace (knives, and v53 GUNS' rebuilt pistol sets): a set already installed is moved to <assets>/fp.bak-<stamp>/ first, then the new one
# goes in (the back-up rule: nothing deleted; the asset pack leaves the *.bak-* copies out).
# v53 INSPECT: every set gets CS2's draw and inspect VARIANTS (all of them, by CS2's graphs' weights — see GRAPHS) and a
# numbers-only 'variants' entry in the manifest; the sets ~/CS2-extract/build/build_all.py made (the default knives,
# Butterfly, Stiletto, M9, Karambit, every other gun, the grenades, the C4) are rebuilt the same way when named (BA:
# 'knifeset' / 'inspectset' / 'nadeset' / 'c4set', with --install --replace). --plan: print each id's clips and variants,
# build nothing (no Blender). --world <id>: the world model only (the molotov's, v53 — its set is a 'nadeset' now).
# The AUG's model is from CS2's October 2026 update (KV3 node types 26 / 27) which Source 2 Viewer 20.0 cannot read:
# kv3_compat.py rewrites a scratch copy first. Valve's files: they stay on this computer, never shipped.
import json, os, re, shutil, subprocess, sys, hashlib, time, functools
H = os.path.expanduser('~/CS2-extract'); X = H + '/tools/s2v/Source2Viewer-CLI'; PAK = H + '/game/game/csgo/pak01_dir.vpk'; GI = H + '/game/game/csgo/gameinfo.gi'
C = H + '/export/clips/animation/anims/viewmodel'; GLOVE = os.environ.get('GLOVE', H + '/export/arms/glove_slick2.glb')
BPY = '/Applications/Blender.app/Contents/Resources/5.2/python/bin/python3.13'; BLENDER = '/Applications/Blender.app/Contents/MacOS/Blender'; HERE = os.path.dirname(os.path.abspath(__file__))
argv = sys.argv[1:]; opt = lambda k, d: (argv.pop(argv.index(k) + 1), argv.remove(k))[0] if k in argv else d
ASSETS = os.path.abspath(opt('--assets', os.path.join(HERE, '..', '..', 'user-assets'))); WORK = os.path.abspath(opt('--work', os.path.join(os.environ.get('TMPDIR', '/tmp'), 'cs2-fp-missing')))
INSTALL = '--install' in argv; REPLACE = '--replace' in argv; PLAN = '--plan' in argv; WORLD = '--world' in argv; ids = [a for a in argv if not a.startswith('--')]
STAMP = time.strftime('%Y%m%d-%H%M%S')
R, G, K = 'rifle/_default_rifle', 'grenade/_default_grenade', 'knife/_default_knife'
# id: (CS2 model path in pak01, own clip folder, default clip folder, kind, textures: colour / normal / rough / ao — the names Source 2 Viewer writes)
ITEMS = {
 'aug': ('weapons/models/aug/weapon_rif_aug', 'rifle/rifle_aug', R, 'gun', ('aug_default_color_psd_e209ca89', 'aug_default_normal_tga_31e3d49f', 'aug_default_rough_psd_3b83f877', 'aug_ao_tga_c1ddac19')),
 'decoy': ('weapons/models/grenade/decoy/weapon_decoy', None, G, 'nade', ('decoy_color_tga_98f734ae', 'decoy_normal_tga_73ed28cb', 'decoy_rough_tga_ccd5a76c', 'decoy_ao_tga_2329195e')),   # (CS2 has no decoy clips of its own: its graph plays the default grenade's)
 'incendiary': ('weapons/models/grenade/incendiary/weapon_incendiarygrenade', 'grenade/grenade_incendiary', G, 'nade', ('incendiary_grenade_color_tga_1a0321a7', 'incendiary_grenade_normal_tga_ed9c9b24', 'incendiary_grenade_rough_tga_cc1cc38a', 'incendiary_grenade_ao_tga_e55fed76')),
 # the molotov: its first-person set exists (build_all.py cs2_molotov); only the world model is new (other players' hands,
 # in flight, dropped: it was the CC0 bottle) — the bottle, its rag and its liquid hull on the bottle's own texture (as the
 # set paints them), without the lighter (left hand) or the flame card. (v53 INSPECT: --world molotov makes it; named alone
 # it is now its first-person set rebuilt with CS2's variants — 'nadeset', BA.)
 'molotov': ('weapons/models/grenade/molotov/weapon_molotov', 'grenade/grenade_molotov', G, 'nadeset', ('molotov_color_tga_799db119', 'molotov_normal_tga_f176d626', 'molotov_rough_tga_733f549c', 'molotov_ao_tga_e9ab63da')),
 # v53 KNIVES: CS2's Bayonet, Skeleton, Talon (CS2's class weapon_knife_widowmaker, model knife_talon), Flip and Nomad
 # (weapon_knife_outdoor) — first-person sets only, as the four star knives before them (build_all.py): their third-person
 # model is baked from the set at load (fp-view.js bakeKnife), so no world .bin. Textures: None = found in the export by
 # CS2's own suffixes (<name>_color_psd_*, _rough_psd_*, _ao_psd_*; the knives' normal is CS2's flat default_normal).
 'bayonet': ('weapons/models/knife/knife_bayonet/weapon_knife_bayonet', 'knife/knife_bayonet', K, 'knife', None),
 'skeleton': ('weapons/models/knife/knife_skeleton/weapon_knife_skeleton', 'knife/knife_skeleton', K, 'knife', None),
 'talon': ('weapons/models/knife/knife_talon/weapon_knife_talon', 'knife/knife_talon', K, 'knife', None),
 'flip': ('weapons/models/knife/knife_flip/weapon_knife_flip', 'knife/knife_flip', K, 'knife', None),
 'nomad': ('weapons/models/knife/knife_outdoor/weapon_knife_outdoor', 'knife/knife_outdoor', K, 'knife', None),
}
# v53 GUNS (G7, open-B#12): the six pistols whose CS2 animgraph has an empty magazine's clips (gd-reload-ref.js RELOAD_REF
# .empty: the Glock-18, USP-S, P250, Five-SeveN, CZ75-Auto, Desert Eagle) — their sets REBUILT (kind 'gunset'; the USP-S
# 'uspset': CS2's silencer-on draw) as build_all.py made them (the same exported weapon model, textures and clips) plus
# CS2's fireempty (shoot_empty_*: the last shot, the slide locking back), idleempty (idle_slide_back_*: held open) and
# reloadempty (reload_empty_*). Set only, no world model; installed with --install --replace (the old set moved to
# <assets>/fp.bak-<stamp>/ first). REBUILD: (the exported weapon glb's name, the weapon texture args build_all.py gave).
UA_W = os.path.join(ASSETS, 'weapons')   # (v53 INSPECT: the installed world models' pictures in --assets — the desktop app keeps them in its data folder, not the repo)
REBUILD = {'pistol': ('weapon_pist_glock18', [UA_W + '/pistol-main-base.jpg']), 'usps': ('weapon_pist_usp_silencer', [UA_W + '/usps-main-base.jpg', UA_W + '/usps-main-normal.jpg']),
           'p250': ('weapon_pist_p250', [H + '/tex/wj/p250_color.jpg', H + '/tex/wj/p250_normal.jpg']), 'fiveseven': ('weapon_pist_fiveseven', [UA_W + '/fiveseven-main-base.jpg', UA_W + '/fiveseven-main-normal.jpg']),
           'cz75': ('weapon_pist_cz75a', [UA_W + '/cz75-main-base.jpg', UA_W + '/cz75-main-normal.jpg']), 'deagle': ('weapon_pist_deagle', [UA_W + '/deagle-main-base.jpg', UA_W + '/deagle-main-normal.jpg'])}
P = 'pistol/_default_pistol'
ITEMS.update({'pistol': (None, 'pistol/pistol_glock18', P, 'gunset', None), 'usps': (None, None, P, 'uspset', None), 'p250': (None, 'pistol/pistol_p250', P, 'gunset', None),
              'fiveseven': (None, 'pistol/pistol_fiveseven', P, 'gunset', None), 'cz75': (None, 'pistol/pistol_cz75a', P, 'gunset', None), 'deagle': (None, 'pistol/pistol_deagle', P, 'gunset', None)})
# v53 GUNS8: CS2's eight guns the game lacked — the P2000 (weapon_hkp2000), Dual Berettas (weapon_elite), R8 Revolver,
# Zeus x27 (weapon_taser), MAG-7, Sawed-Off, SCAR-20 and G3SG1 — first-person set + world model each, as the AUG
# ('gun': CS2's own clips in its own folder, the default pistol's / rifle's where it has none). The Dual Berettas
# ('elite'), the R8 ('revolver') and the Zeus ('taser') play clips of their own (WANT below). Textures by CS2's suffixes.
for gid, model, own, dflt, kind in [('p2000', 'weapons/models/hkp2000/weapon_pist_hkp2000', 'pistol/pistol_hkp2000', P, 'gun'),
                                    ('elite', 'weapons/models/elite/weapon_pist_elite', 'pistol/pistol_elite', P, 'elite'),
                                    ('revolver', 'weapons/models/revolver/weapon_pist_revolver', 'pistol/pistol_revolver', P, 'revolver'),
                                    ('zeus', 'weapons/models/taser/weapon_pist_taser', 'pistol/pistol_taser', P, 'taser'),
                                    ('mag7', 'weapons/models/mag7/weapon_shot_mag7', 'rifle/rifle_mag7', R, 'gun'),
                                    ('sawedoff', 'weapons/models/sawedoff/weapon_shot_sawedoff', 'rifle/rifle_sawedoff', R, 'gun'),
                                    ('scar20', 'weapons/models/scar20/weapon_snip_scar20', 'rifle/rifle_scar20', R, 'gun'),
                                    ('g3sg1', 'weapons/models/g3sg1/weapon_snip_g3sg1', 'rifle/rifle_g3sg1', R, 'gun')]:
    ITEMS[gid] = (model, own, dflt, kind, None)
WORLD_ARGS = {'molotov': ['--drop-joints', 'lighter,lighter_flame,lighter_hinge,lighter_lever', '--drop-mats', 'flame']}
# The clips each kind plays (build_all.py's WANT: the game's clip name, CS2's file prefix, prefixes left out)
WANT = {'gun': [('idle', 'idle', ('slide_back', 'idle2', 'from_activity')), ('draw', 'draw', ('lookat', 'crouch', 'silenced')), ('fire', 'shoot1', ()), ('reload', 'reload', ('empty',)), ('inspect', 'lookat01', ('draw', 'transfix', 'lgcy'))],
        # (v53 GUNS: a gun's empty magazine, where CS2 has the clips — the pistols: shoot_empty_* the last shot into slide
        # lock, idle_slide_back_* held open, reload_empty_* the slide-locked reload; reload2_empty is the CZ75's other)
        'gunset': None, 'uspset': None,
        'nade': [('idle', 'idle', ()), ('draw', 'draw', ()), ('prime', 'pullpin', ()), ('throw', 'throw_overhand', ()), ('throwlow', 'throw_underhand', ()), ('inspect', 'lookat01', ())],
        # (v53 KNIVES: CS2's own knife clips, as viewmodel_knife.vnmgraph+<knife> plays them (decompiled with s2v):
        #  draw    — 'DeployOptions': a Parameterized Clip Selector on deploy_variation, option weights [1, 8, 1] over
        #            deploy0 = draw_<k>, deploy1 = draw2_<k>, deploy2 = none (m_bIgnoreInvalidOptions): where a knife has a
        #            draw2 (the Skeleton, the Nomad) it is the usual draw (8 in 9) and draw_<k> the rare one ('drawrare');
        #  light / light2 — LightMiss: a Parameterized Selector on attack_variation over light_miss1 / light_miss2;
        #  lighthit / lighthit2 — LightHit (light_hit1 / 2); backstab / backstab2 — LightBackstab (light_backstab / 2);
        #  heavy, heavyhit, heavystab — HeavyMiss (heavy_miss1), HeavyHit (heavy_hit1), HeavyBackstab (heavy_backstab);
        #  inspect / inspect2 — lookat01 / lookat02 (viewmodel_inspects graph, weights [2, 1, 1]); inspectdraw —
        #            lookat01_draw, the inspects graph's 'Draw' state (the Bayonet's and the Flip's), entered while the draw
        #            clip's WPN_INSPECT_USE_DRAW_VERSION event is on;
        #  idle    — idle1 (idle2 is CS2's idle breaker, not played here).
        # A prefix tuple: the first that the knife has. own: only the knife's own folder (no default-knife stand-in).)
        'knife': [('idle', 'idle', ('idle2',)), ('draw', ('draw2', 'draw'), ()), ('drawrare', 'draw', ('draw2',), 'own'),
                  ('light', 'light_miss1', ()), ('light2', 'light_miss2', ()), ('lighthit', 'light_hit1', ()), ('lighthit2', 'light_hit2', ()),
                  ('backstab', 'light_backstab', ('backstab2',)), ('backstab2', 'light_backstab2', ()),
                  ('heavy', 'heavy_miss1', ()), ('heavyhit', 'heavy_hit1', ()), ('heavystab', 'heavy_backstab', ()),
                  ('inspect', 'lookat01', ('lookat01_draw',)), ('inspect2', 'lookat02', (), 'own'), ('inspectdraw', 'lookat01_draw', (), 'own')]}
EMPTY = [('fireempty', 'shoot_empty', ()), ('idleempty', 'idle_slide_back', ()), ('reloadempty', 'reload_empty', ())]
WANT['gun'] = WANT['gun'] + EMPTY   # (a gun without them — every rifle — just has none)
# (v53 GUNS8) The Dual Berettas: CS2's elites graph fires one barrel at a time — shoot_right1 / shoot_left1, and the
# *last clips as a pistol runs dry (idle_leftempty: the left slide locked, idle_leftrightempty: both); the R8:
# prepare_shoot (the hammer drawn back before a primary shot), shoot1 (primary), shoot_alt1 (fan the hammer: secondary),
# dryfire; the Zeus: idle, draw, its one shot, inspect (CS2 has no recharge clip: its on-gun charge meter — meter_png — is
# the recharge's look, fp-view.js setCharge).
WANT['elite'] = [('idle', 'idle', ('leftempty', 'leftrightempty')), ('draw', 'draw', ()), ('fire', 'shoot_right1', ()), ('fire2', 'shoot_left1', ()),
                 ('firelast', 'shoot_rightlast', ()), ('fire2last', 'shoot_leftlast', ()), ('idleempty', 'idle_leftrightempty', ()), ('idleleft', 'idle_leftempty', ()),
                 ('reload', 'reload', ()), ('inspect', 'lookat01', ())]
WANT['revolver'] = [('idle', 'idle', ()), ('draw', 'draw_revolver', ()), ('prepare', 'prepare_shoot', ()), ('fire', 'shoot1', ()), ('firealt', 'shoot_alt1', ()),
                    ('dryfire', 'dryfire', ()), ('reload', 'reload', ()), ('inspect', 'lookat01', ())]
WANT['taser'] = [('idle', 'idle', ()), ('draw', 'draw', ()), ('fire', 'shoot1', ()), ('inspect', 'lookat01', ())]
WANT['gunset'] = WANT['gun']; WANT['uspset'] = [('draw', 'draw_silenced', ())] + [w for w in WANT['gun'] if w[0] != 'draw']   # (build_all.py's WANT['usp'])
def pick(dirs, prefix, exclude=()):
    for pre in (prefix if isinstance(prefix, tuple) else (prefix,)):
        for d in dirs:
            if not d or not os.path.isdir(f'{C}/{d}'): continue
            for f in sorted(os.listdir(f'{C}/{d}')):
                if f.startswith(pre) and f.endswith('.glb') and 'non_additive' not in f and not any(x in f for x in exclude): return f'{C}/{d}/{f}'
# v53 INSPECT: the sets build_all.py made, rebuilt here with CS2's variants (named on the command line, --install
# --replace): its SETS (CS2 model, own clip folder, default folder, texture id) and its texture rule (ba_args). Kinds:
# 'knifeset' — the default CT / T knives and the four star knives of before v53, now with every CS2 knife clip
# (WANT['knife']: both light swings, the hits and backstabs, as the v53 knives); 'inspectset' — every other gun (and its
# CS2 empty-magazine clips where it has them, WANT['gun']); 'nadeset' — the HE, flash, smoke and molotov; 'c4set'.
BA = {'tec9': ('weapon_pist_tec9', 'pistol/pistol_tec9', P, 'tec9'), 'mac10': ('weapon_smg_mac10', 'rifle/rifle_mac10', R, None), 'mp9': ('weapon_smg_mp9', 'rifle/rifle_mp9', R, 'mp9'),
      'mp7': ('weapon_smg_mp7', 'rifle/rifle_mp7', R, 'mp7'), 'smg': ('weapon_smg_mp5sd', 'rifle/rifle_mp5sd', R, None), 'bizon': ('weapon_smg_bizon', 'rifle/rifle_bizon', R, 'bizon'),
      'ump45': ('weapon_smg_ump45', 'rifle/rifle_ump45', R, None), 'p90': ('weapon_smg_p90', 'rifle/rifle_p90', R, None), 'shotgun': ('weapon_shot_nova', 'rifle/rifle_nova', R, None),
      'xm1014': ('weapon_shot_xm1014', 'rifle/rifle_xm1014', R, None), 'galil': ('weapon_rif_galilar', 'rifle/rifle_galilar', R, None), 'famas': ('weapon_rif_famas', 'rifle/rifle_famas', R, 'famas'),
      'ak': ('weapon_rif_ak47', 'rifle/rifle_ak', R, 'ak'), 'm4': ('weapon_rif_m4a4', 'rifle/rifle_m4a4', R, 'm4'), 'm4s': ('weapon_rif_m4a1_silencer', None, R, 'm4s'),
      'sg553': ('weapon_rif_sg556', 'rifle/rifle_sg556', R, None), 'ssg08': ('weapon_snip_ssg08', 'rifle/rifle_ssg08', R, None), 'sniper': ('weapon_snip_awp', 'rifle/rifle_awp', R, 'sniper'),
      'lmg': ('weapon_mach_m249', 'rifle/rifle_m249', R, None), 'negev': ('weapon_mach_negev', 'rifle/rifle_negev', R, 'negev'),
      'knife': ('weapon_knife_default_ct', None, K, 'knife'), 'knife-t': ('weapon_knife_default_t', 'knife/knife_default_t', K, 'knife-t'),
      'butterfly': ('weapon_knife_butterfly', 'knife/knife_butterfly', K, None), 'stiletto': ('weapon_knife_stiletto', 'knife/knife_stiletto', K, None), 'm9': ('weapon_knife_m9', 'knife/knife_m9', K, None),
      'karambit': ('weapon_knife_karambit', 'knife/knife_karambit', K, None), 'he': ('weapon_hegrenade', 'grenade/grenade_hegrenade', G, None), 'flash': ('weapon_flashbang', 'grenade/grenade_flashbang', G, None),
      'smoke': ('weapon_smokegrenade', 'grenade/grenade_smokegrenade', G, None), 'molotov': ('weapon_molotov', 'grenade/grenade_molotov', G, None), 'c4': ('weapon_c4', 'equipment/c4', 'equipment/c4', 'c4')}
WJ = {'p250': 'p250', 'mac10': 'mac10', 'smg': 'mp5sd', 'ump45': 'ump45', 'p90': 'p90', 'shotgun': 'nova', 'xm1014': 'xm1014', 'galil': 'galilar', 'sg553': 'sg556', 'ssg08': 'ssg08', 'lmg': 'm249',
      'he': 'grenade_hegrenade', 'flash': 'grenade_flashbang', 'smoke': 'grenade_smokegrenade', 'molotov': 'grenade_molotov'}
for gid, (wglb, own, dflt, tex) in BA.items():
    if gid not in ITEMS: ITEMS[gid] = (None, own, dflt, 'knifeset' if dflt == K else 'nadeset' if dflt == G else 'c4set' if gid == 'c4' else 'inspectset', None)
WANT['knifeset'] = WANT['knife']; WANT['inspectset'] = WANT['gun']; WANT['nadeset'] = WANT['nade']; WANT['c4set'] = [('idle', 'idle', ()), ('draw', 'draw', ()), ('plant', 'plant', ()), ('inspect', 'lookat01', ())]
REBUILT = ('gunset', 'uspset', 'knifeset', 'inspectset', 'nadeset', 'c4set')
# build_set.py's --weapon-tex 'colour,normal,orm' — positional: a missing normal leaves its slot empty ('colour,,orm'), never
# shifts the ORM into it. 3b: the world model's ORM goes in too when the colour IS the world model's base (<id>-main-base.jpg
# → <id>-main-orm.jpg: same picture, same UVs — fp-view.js gunOrm's rule), so a set rebuilt for its inspect variants keeps
# the ORM retexture_sets.py gave it. Another colour (the P250's wj picture) gets none: not that ORM's UVs.
def tex_arg(c, n=None):
    o = c[:-len('-main-base.jpg')] + '-main-orm.jpg' if c.startswith(UA_W + '/') and c.endswith('-main-base.jpg') else None
    return ','.join(x if x and os.path.exists(x) else '' for x in (c, n, o)).rstrip(',')
def rebuild_src(gid):   # (the exported weapon glb's name, build_set.py's texture options) — build_all.py's, for a rebuilt set
    if gid in REBUILD: g, t = REBUILD[gid]; return g, ['--weapon-tex', tex_arg(t[0], t[1] if len(t) > 1 else None)]
    g, tex, wj = BA[gid][0], BA[gid][3], WJ.get(gid)
    if gid in ('butterfly', 'stiletto', 'm9', 'karambit'): return g, ['--weapon-tex', f'{H}/tex/knives/{gid}_color.jpg', '--weapon-ruby', '1']   # (build_all.py: the knives' own default colour, the Ruby mask)
    for c, n in ([(f'{H}/tex/wj/{wj}_color.jpg', f'{H}/tex/wj/{wj}_normal.jpg')] if wj else []) + ([(f'{UA_W}/{tex}-main-base.jpg', f'{UA_W}/{tex}-main-normal.jpg')] if tex else []):
        if os.path.exists(c): return g, ['--weapon-tex', tex_arg(c, n)]
    return g, []
# v53 INSPECT (item 2c): CS2's draw and inspect VARIANTS. CS2 picks one of several clips — a weighted random, re-rolled
# on every inspect and every deploy — and its view-model graphs (decompiled on this computer with s2v -d, KV3 text) say
# which and how often: a Parameterized Clip Selector (on inspect_variation / deploy_variation) per state — the inspects
# graph's 'Default' (the inspects) and 'Draw' (the versions played while the draw clip's WPN_INSPECT_USE_DRAW_VERSION
# event is on), the gun / knife graph's 'Deploying' (the draws); the Butterfly's, Karambit's and Talon's graphs of their
# own (inspects inside). m_bIgnoreInvalidOptions: an option with no clip is dropped with its weight; no weights = even.
# Read 2026-11-11: the AK lookat01 : lookat03 5 : 1; the Butterfly's three inspects 2 : 1 : 1 and its two draws even;
# the Talon's two inspects even (its own graph); the Desert Eagle, every grenade, the Stiletto, Skeleton and Nomad
# lookat01 : lookat02 2 : 1; the C4's three 2 : 1 : 1; a draw2 8 to draw_<k> 1 (the Skeleton, Nomad, MP5-SD, R8);
# a draw version (lookat01_draw) on the AK (lookat03_draw too), AUG, PP-Bizon, M9, Bayonet, Flip (the Galil: its
# transfix). Named by weight, highest first: draw, draw2…; inspect, inspect2, inspect3; inspectdraw<N> beside inspect<N>.
VG = 'animation/graphs/viewmodel/'
GRAPHS = {}   # id: (its graph with the draws — or its own, with its inspects too — and its inspects graph), CS2's names; None: no choice there
for gid, g in {'pistol': 'glock', 'usps': 'usp', 'p250': 'p250', 'fiveseven': 'five_seven', 'tec9': 'tec9', 'deagle': 'deagle', 'p2000': 'hkp2000', 'zeus': 'taser', 'mac10': 'mac10', 'mp9': 'mp9',
               'mp7': 'mp7', 'smg': 'mp5sd', 'bizon': 'bizon', 'ump45': 'ump45', 'p90': 'p90', 'shotgun': 'nova', 'xm1014': 'xm1014', 'galil': 'galil', 'famas': 'famas', 'ak': 'ak47', 'm4': 'm4a4',
               'm4s': 'm4a1s', 'sg553': 'sg556', 'aug': 'aug', 'ssg08': 'ssg08', 'sniper': 'awp', 'lmg': 'm249', 'negev': 'negev', 'mag7': 'mag7', 'sawedoff': 'sawedoff', 'scar20': 'scar20', 'g3sg1': 'g3sg1'}.items():
    GRAPHS[gid] = (f'viewmodel_gun.vnmgraph+{g}.vnmgraph', f'viewmodel_inspects.vnmgraph+{g}.vnmgraph')
GRAPHS.update({'cz75': (None, 'viewmodel_inspects.vnmgraph+cz75a.vnmgraph'), 'elite': (None, 'viewmodel_inspects.vnmgraph+elite.vnmgraph'),   # (the CZ75's draw2 is its no-magazine draw, the Berettas' graph has one draw: no random pick)
               'revolver': ('viewmodel_gun_revolver.vnmgraph', 'viewmodel_inspects.vnmgraph+revolver.vnmgraph')})
for gid, k in {'knife': 'default_ct', 'knife-t': 'default_t', 'stiletto': 'stiletto', 'm9': 'm9', 'bayonet': 'bayonet', 'skeleton': 'skeleton', 'flip': 'flip', 'nomad': 'outdoor'}.items():
    GRAPHS[gid] = (f'viewmodel_knife.vnmgraph+{k}.vnmgraph', f'viewmodel_inspects.vnmgraph+knife_{k}.vnmgraph')
for gid in ('butterfly', 'karambit', 'talon'): GRAPHS[gid] = (f'viewmodel_knife_{gid}.vnmgraph', None if gid == 'butterfly' else f'viewmodel_inspects.vnmgraph+knife_{gid}.vnmgraph')
for gid, n in {'he': 'he_grenade', 'flash': 'flashbang_grenade', 'smoke': 'smoke_grenade', 'decoy': 'decoy_grenade', 'molotov': 'molotov', 'incendiary': 'incendiary_grenade', 'c4': 'c4'}.items():
    GRAPHS[gid] = (None, f'viewmodel_inspects.vnmgraph+{n}.vnmgraph')
def kv3(s):   # KV3 text (s2v's decompiled graphs) → dicts / lists / values; typed values (resource_name:"…") as their string
    T = re.findall(r'"(?:[^"\\]|\\.)*"|[\[\]{}=,]|[^\s\[\]{}=,"]+', re.sub(r'<!--.*?-->', '', s, flags=re.S)); i = 0
    def val():
        nonlocal i
        t = T[i]; i += 1
        if t.endswith(':') and t[0] != '"': return val()
        if t == '{':
            o = {}
            while T[i] != '}':
                k = T[i].strip('"'); i += 2; o[k] = val()   # (key, '=', value)
                if T[i] == ',': i += 1
            i += 1; return o
        if t == '[':
            a = []
            while T[i] != ']':
                a.append(val())
                if T[i] == ',': i += 1
            i += 1; return a
        if t[0] == '"': return t[1:-1]
        if t in ('true', 'false'): return t == 'true'
        try: return int(t)
        except ValueError:
            try: return float(t)
            except ValueError: return t
    return val()
def selectors(g, path=()):   # every Parameterized Clip Selector in a graph: (the state names it sits in, [(weight, clip path or None)])
    out = []; nodes = g.get('m_nodes') or []; by = {n.get('m_ID'): n for n in nodes}; src = {c.get('m_inputPinID'): c.get('m_fromNodeID') for c in g.get('m_connections') or []}
    for n in nodes:
        if n.get('_class') == 'CNmGraphDocParameterizedClipSelectorNode':
            w = (n.get('m_pDefaultVariationData') or {}).get('m_optionWeights') or []
            pins = [p for p in n.get('m_inputPins') or [] if p.get('m_type') == 'Pose']
            clips = [((by.get(src.get(p.get('m_ID'))) or {}).get('m_pDefaultVariationData') or {}).get('m_clip') or None for p in pins]
            out.append((path, [(w[j] if j < len(w) else 1, c) for j, c in enumerate(clips)]))
        sub = path + (n.get('m_name', ''),) if n.get('_class') in ('CNmGraphDocStateNode', 'CNmGraphDocStateMachineNode') else path
        for k in ('m_pChildGraph', 'm_pSecondaryGraph'):
            if isinstance(n.get(k), dict): out += selectors(n[k], sub)
    return out
def graph_doc(name):   # a view-model graph decompiled (s2v -d → <work>/graphs, cached), parsed; None where there is none
    if not name: return None
    out = os.path.join(WORK, 'graphs', name)
    if not os.path.exists(out) or os.path.getsize(out) < 100: os.makedirs(os.path.dirname(out), exist_ok=True); subprocess.run([X, '-i', PAK, '-f', VG + name + '_c', '-d', '-o', out], capture_output=True)
    return kv3(open(out).read()) if os.path.exists(out) and os.path.getsize(out) >= 100 else None
def variants_from(docs):   # graph docs (the own / deploy one first) → {'draw': [(name, weight, clip)], 'inspect': [(name, weight, clip, draw version's name, its clip)]}
    sd = [s for d in docs if d for s in selectors(d.get('m_pRootGraph') or {})]; valid = lambda o: [(w, c) for w, c in o if c and w > 0]
    first = lambda f: next((o for p, o in sd if f(p) and valid(o)), None)
    dr = first(lambda p: 'Deploying' in p); ins = first(lambda p: 'Inspect' in p and p[-1] in ('Default', 'inspect0')); dv = first(lambda p: 'Inspect' in p and p[-1] == 'Draw')
    fx = first(lambda p: 'Inspect' in p and p[-1] == 'Transition Fix')   # (b6: the inspects graph's 'Transition Fix' state — entered on WPN_INSPECT_USE_FIXUP_VERSION: the AK's / Bizon's lookat*_transfix)
    D = sorted(valid(dr or []), key=lambda x: -x[0])   # (stable: ties keep CS2's order)
    I = sorted([(w, c, dv[j][1] if dv and j < len(dv) else None, fx[j][1] if fx and j < len(fx) else None) for j, (w, c) in enumerate(ins or []) if c and w > 0], key=lambda x: -x[0])
    nm = lambda b, k: b + (str(k + 1) if k else '')
    return {'draw': [(nm('draw', k), w, c) for k, (w, c) in enumerate(D)],
            'inspect': [(nm('inspect', k), w, c) + ((nm('inspectdraw', k), v) if v and v != c else (None, None)) for k, (w, c, v, f) in enumerate(I)],
            'fix': [(nm('inspectfix', k), f) for k, (w, c, v, f) in enumerate(I) if f and f != c],   # (b6: inspectfix<N> beside inspect<N>, only where it is another clip)
            'drawBlock': deploy_block(docs)}
def deploy_block(docs):   # (b6) a Deploying state's own WPN_BLOCK_INSPECT (m_timedStateEvents: TimeElapsed ≤ X s — the Butterfly's 0.24 s, on both draws) → X, else None
    out = []
    def walk(o):
        if isinstance(o, dict):
            if o.get('m_name') == 'Deploying':
                for e in o.get('m_timedStateEvents') or []:
                    if isinstance(e, dict) and e.get('m_ID') == 'WPN_BLOCK_INSPECT' and e.get('m_type') == 'TimeElapsed' and e.get('m_comparisonOperator') in ('LessThanEqual', 'LessThan') and isinstance(e.get('m_flTimeValueSeconds'), (int, float)): out.append(float(e['m_flTimeValueSeconds']))
            for v in o.values(): walk(v)
        elif isinstance(o, list):
            for v in o: walk(v)
    for d in docs:
        if d: walk(d)
    return round(max(out), 3) if out else None
@functools.lru_cache(None)
def variant_clips(gid): return variants_from([graph_doc(g) for g in GRAPHS[gid]]) if gid in GRAPHS else None
def clip_glb(c): return f'{H}/export/clips/{c[:-8]}.glb' if c and c.endswith('.vnmclip') else None   # (CS2's clip → its export: build_all.py's clips)
def with_variants(out, kind, V, has=os.path.exists):   # the WANT picks with CS2's draws (where it picks among 2+) and inspects in place of draw / drawrare / inspect(2) / inspectdraw
    if not V: return out
    dr = [(n, clip_glb(c)) for n, w, c in V['draw']] if len(V['draw']) > 1 and kind != 'uspset' else None   # (the USP-S: its silenced draw is the silencer's, not this pick)
    ins = [(n, clip_glb(c)) for n, w, c, dn, dc in V['inspect']] + [(dn, clip_glb(dc)) for n, w, c, dn, dc in V['inspect'] if dn] + [(fn, clip_glb(fc)) for fn, fc in V.get('fix') or []]   # (b6: + the Transition Fix versions)
    if dr and not all(p and has(p) for n, p in dr): dr = None   # (a clip not exported: the old pick)
    if not ins or not all(p and has(p) for n, p in ins): ins = None
    res = []
    for n, p in out:
        if dr and n in ('draw', 'drawrare'): res += dr if n == 'draw' else []; continue
        if ins and n in ('inspect', 'inspect2', 'inspectdraw', 'inspectfix'): res += ins if n == 'inspect' else []; continue
        res.append((n, p))
    return res
# (b6) A clip pinned for one item: the CZ75's deploy is a Clip Selector on weapon_has_front_mag_removed — draw_cz75a with
# its front magazine in (GD's always), draw2_cz75a without; the sorted folder put draw2 first.
PIN = {('cz75', 'draw'): ('draw', 'draw_cz75a', ())}
def clip_list(gid):   # [(the game's clip name, CS2's clip file)] for an item (fp_sounds_add.py reads the same)
    model, own, dflt, kind, _ = ITEMS[gid]; out = []
    for w in WANT.get(kind, []):
        w = PIN.get((gid, w[0]), w); name, prefix, excl = w[:3]; p = pick([own] if w[3:] == ('own',) else [own, dflt], prefix, excl)
        if p: out.append((name, p))
    got = dict(out)   # (the rare draw only where the usual one is a draw2)
    out = [(n, p) for n, p in out if n != 'drawrare' or 'draw2' in os.path.basename(got.get('draw', ''))]
    return with_variants(out, kind, variant_clips(gid) if os.path.exists(PAK) else None)
# Each clip's own windows (its DATA block, s2v -b DATA: m_flDuration, CNmIDEvent start / length as fractions of it —
# as fp_sounds.py reads its sound events), seconds: WPN_BLOCK_INSPECT (a press inside one is ignored), WPN_INSPECT_LOOP's
# start to WPN_INSPECT_OUTRO's (F held: the graph's 'Loop' transition — on inspect_should_loop and the outro's event —
# goes back to the loop's mark, MatchSyncEventID, no blend), WPN_INSPECT_USE_DRAW_VERSION (an inspect then plays the
# draw version). Into the manifest as numbers only: models.viewmodels.cs2_<id>.variants = {draw: [weights of draw,
# draw2…], inspect: [weights of inspect, inspect2…], t: {clip: {block: [[s, e]…], loop: [s, e], useDraw: [s, e]}}}.
DUMP = H + '/export/fpsnd'
def clip_data(glb):   # its DATA block as text (cached in export/fpsnd, shared with fp_sounds.py / fp_sounds_add.py)
    rel = os.path.relpath(glb, H + '/export/clips').replace('.glb', '.vnmclip_c'); out = DUMP + '/' + rel.replace('/', '__') + '.txt'
    if not os.path.exists(out) or os.path.getsize(out) < 100: os.makedirs(DUMP, exist_ok=True); r = subprocess.run([X, '-i', PAK, '-f', rel, '-b', 'DATA'], capture_output=True, text=True); open(out, 'w').write(r.stdout)
    return open(out).read()
def clip_events(text):   # → (seconds long, {CNmIDEvent id: [[start s, end s]…]})
    dur = float(m.group(1)) if (m := re.search(r'^\tm_flDuration = ([\d.]+)', text, re.M)) else 0; ev = {}
    for blk in text.split('_class = ')[1:]:
        if not blk.startswith('"CNmIDEvent"'): continue
        st, du, nm = re.search(r'm_flStartTime = \s*\{\s*m_flValue = ([\d.e\-]+)', blk), re.search(r'm_flDuration = \s*\{\s*m_flValue = ([\d.e\-]+)', blk), re.search(r'm_ID = "([^"]+)"', blk)
        if st and du and nm: s = float(st.group(1)) * dur; ev.setdefault(nm.group(1), []).append([round(s, 3), round(s + float(du.group(1)) * dur, 3)])
    return dur, ev
def windows(ev):
    o = {}; bl, lp, ou, ud = ev.get('WPN_BLOCK_INSPECT'), ev.get('WPN_INSPECT_LOOP'), ev.get('WPN_INSPECT_OUTRO'), ev.get('WPN_INSPECT_USE_DRAW_VERSION')
    if bl: o['block'] = sorted(bl)
    if lp: e = min(x[0] for x in ou) if ou else lp[0][1]; o.update({'loop': [lp[0][0], e]} if e > lp[0][0] + .05 else {})
    if ud: o['useDraw'] = [min(a for a, b in ud), max(b for a, b in ud)]
    fx = ev.get('WPN_INSPECT_USE_FIXUP_VERSION')   # (b6: the draw's Transition Fix window — the AK's 0.167–0.667 s)
    if fx: o['useFix'] = [min(a for a, b in fx), max(b for a, b in fx)]
    nl = ev.get('WPN_DISABLE_LEFT_HAND_IK')   # (1.9.4: viewmodel.vnmgraph's LeftHandIK is off inside it — the Deagle's flips; fp-view.js handIK)
    if nl: o['noLeftIK'] = sorted(nl)
    return o
def merge_spans(sp):   # sorted, overlapping spans joined
    out = []
    for a, b in sorted(sp):
        if out and a <= out[-1][1]: out[-1][1] = max(out[-1][1], b)
        else: out.append([a, b])
    return out
def variants_meta(gid, clips, data=None, V=None):   # the manifest entry (numbers only) for a set with these clips; data: a clip's DATA text (tests)
    V = V or (variant_clips(gid) if gid in GRAPHS and os.path.exists(PAK) else None); names = [n for n, _ in clips]; out = {}   # (V: tests)
    if V:
        d = [w for n, w, c in V['draw'] if n in names]; i = [w for n, w, *_ in V['inspect'] if n in names]
        if len(d) > 1 and 'draw2' in names: out['draw'] = d
        if i: out['inspect'] = i
    t = {n: w for n, p in clips if (w := windows(clip_events((data or clip_data)(p))[1]))}
    xb = V.get('drawBlock') if V else None
    if xb:   # (b6: the Deploying state's own block, [0, X] on every draw clip, merged with the clip's own)
        for n in names:
            if re.fullmatch(r'draw\d*|drawrare', n): w = t.setdefault(n, {}); w['block'] = merge_spans((w.get('block') or []) + [[0.0, xb]])
    if t: out['t'] = t
    return out or None
def run(cmd, **kw): r = subprocess.run(cmd, capture_output=True, text=True, **kw); return r.returncode, (r.stdout or '') + (r.stderr or '')
def glb_ok(p):   # an export with the weapon's skeleton ('weapon' bone) and a mesh
    if not os.path.exists(p): return False
    import struct; b = open(p, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; g = json.loads(b[20:20 + n]); return any(nd.get('name') == 'weapon' for nd in g['nodes']) and bool(g.get('meshes'))
def export(gid, model):   # → <work>/<gid>/<name>.glb with its textures (PNG) beside it; --gltf_export_animations: without it no skeleton is written
    d = os.path.join(WORK, gid); os.makedirs(d, exist_ok=True); out = os.path.join(d, os.path.basename(model) + '.glb')
    if glb_ok(out): return out, d
    flags = ['-d', '--gltf_export_format', 'glb', '--gltf_export_materials', '--gltf_export_animations']
    rc, log = run([X, '-i', PAK, '-f', model + '.vmdl_c', '-o', out] + flags, cwd=d)
    if not glb_ok(out) and 'Unknown KVType' in log:   # (newer KV3 than this Source 2 Viewer reads: a rewritten copy, exported by its relative path so the mesh names stay CS2's)
        raw = os.path.join(d, 'raw.vmdl_c'); run([X, '-i', PAK, '-f', model + '.vmdl_c', '-o', raw]); fixed = os.path.join(d, 'fixed'); os.makedirs(os.path.join(fixed, os.path.dirname(model)), exist_ok=True)
        rc, l2 = run(['python3', '-I', os.path.join(HERE, 'kv3_compat.py'), raw, os.path.join(fixed, model + '.vmdl_c')]); print(l2.strip())
        rc, log = run([X, '-i', model + '.vmdl_c', '--game', GI, '-o', out] + flags, cwd=fixed)
        for f in os.listdir(fixed):
            if f.endswith('.png'): shutil.move(os.path.join(fixed, f), os.path.join(d, f))
    if not glb_ok(out): sys.exit(f'{gid}: export failed\n{log[-1500:]}')
    return out, d
# (v53 ZEUS, batch 4b) The Zeus's charge meter: CS2's weapon_pist_taser_chargemeter.vmat draws taser_numerals_color (a
# 128 × 32 numerals strip, compiled taser_numerals_color_psd_*.vtex) — the model's export usually writes it beside the
# glb; else the material alone is decompiled (s2v -d) into <work>/zeus/meter, which writes the picture as
# taser_numerals_color.png. Valve's picture: it stays in the work folder and the user's built set, never in the repo.
METER_VMAT = 'weapons/models/taser/materials/weapon_pist_taser_chargemeter.vmat_c'
def meter_png(d):
    def find(root):
        for r, _, fs in os.walk(root):
            for f in sorted(fs):
                if f.endswith('.png') and 'numerals' in f.lower(): return os.path.join(r, f)
    got = find(d)
    if got: return got
    md = os.path.join(d, 'meter'); os.makedirs(md, exist_ok=True); run([X, '-i', PAK, '-f', METER_VMAT, '-d', '-o', md]); return find(md)
def new(path):   # never over an existing file
    if os.path.exists(path): sys.exit(f'{path} exists: not written over (move it away first if it is to be rebuilt)')
    return path
made = {}
if PLAN:   # (v53 INSPECT: what a build would take — each id's clips and its variants entry — nothing built)
    for gid in (ids or list(ITEMS)): cl = clip_list(gid); print(gid, ITEMS[gid][3], ' '.join(n + ':' + os.path.basename(p) for n, p in cl), json.dumps(variants_meta(gid, cl), separators=(',', ':')))
    sys.exit(0)
for gid in (ids or [k for k in ITEMS if ITEMS[k][3] not in REBUILT]):   # (v53 GUNS: the rebuilt sets only when named; v53 INSPECT: every build_all.py set too)
    model, own, dflt, kind, tex = ITEMS[gid]
    if WORLD: kind = 'world'   # (v53 INSPECT: --world — the world model only; the molotov's)
    if kind in REBUILT:   # (v53 GUNS: build_all.py's set again, with the empty clips; v53 INSPECT: with CS2's variants; no world model)
        wglb, wargs = rebuild_src(gid); d = os.path.join(WORK, gid); os.makedirs(d, exist_ok=True); cl = clip_list(gid); clips = [f'{name}={p}' for name, p in cl]
        wt = [x for x in (wargs[1].split(',') if len(wargs) > 1 else []) if x]
        if not wt or not all(os.path.exists(x) for x in wt): sys.exit(f'{gid}: the weapon\'s pictures are missing ({wargs[1:2] or UA_W}) — a set would be built untextured; --assets must be the folder with weapons/<id>-main-*.jpg')   # (b6: never a bare set)
        fp = os.path.join(d, f'cs2_{gid}.glb'); rc, log = run([BPY, '-I', os.path.join(HERE, 'build_set.py'), '--glove-shared', '1'] + wargs + [fp, GLOVE, f'{H}/export/weapons/{wglb}.glb'] + clips)
        if rc: sys.exit(f'{gid}: first-person set failed\n{log[-1500:]}')
        print(gid, 'set', ' '.join(c.split('=')[0] + ':' + os.path.basename(c.split('=')[1]) for c in clips), os.path.getsize(fp) // 1024, 'KB'); made[gid] = (fp, None, None, None, [c.split('=')[0] for c in clips], variants_meta(gid, cl)); continue
    glb, d = export(gid, model); png = lambda n: os.path.join(d, n + '.png')
    if tex is None:   # (by suffix: the export's own texture names)
        fs = sorted(os.listdir(d)); by = lambda k: next((f[:-4] for f in fs if f.endswith('.png') and f'_{k}_' in f and not f.startswith('physics') and 'numerals' not in f), None)   # (v53 ZEUS: never the charge meter's numerals strip — meter_png)
        tex = (by('color'), by('normal') or 'default_normal_tga_4fc2d3dd', by('rough'), by('ao'))
    tc, tn, tr, ta = tex
    for n in (tc, tn, tr): assert os.path.exists(png(n)), f'{gid}: no {n}.png from the export'
    jobs = [{'out': os.path.join(d, 'color.jpg'), 'kind': 'rgb', 'src': png(tc), 'size': 2048}, {'out': os.path.join(d, 'normal.jpg'), 'kind': 'rgb', 'src': png(tn), 'size': 2048},
            {'out': os.path.join(d, 'orm.jpg'), 'kind': 'orm', 'src': png(tr), 'ao': png(ta) if os.path.exists(png(ta)) else None, 'size': 2048}]
    # (3b) The first-person set's normal and ORM lossless (textures.py: '.png' out) — jobs[3], jobs[4]; the world model's
    # three JPEGs (jobs[0..2], installed as -main-{base,normal,orm}.jpg) as before.
    jobs += [{**jobs[1], 'out': os.path.join(d, 'normal.png')}, {**jobs[2], 'out': os.path.join(d, 'orm.png')}]
    jf = os.path.join(d, 'tex.json'); json.dump(jobs, open(jf, 'w')); rc, log = run([BLENDER, '-b', '--factory-startup', '--python', os.path.join(HERE, 'textures.py'), '--', jf])
    if rc or not all(os.path.exists(j['out']) for j in jobs): sys.exit(f'{gid}: textures failed\n{log[-1500:]}')
    cl = clip_list(gid); clips = [f'{name}={p}' for name, p in cl]; fp = None
    if kind != 'world':   # ('world': its set is already made — the world model only)
        # (a knife: its colour alone (CS2's normal is flat) and --weapon-ruby, the blade mask in vertex colours that
        # bakeKnife and the skins read — the four star knives' build_all.py options)
        # (3b: and its ORM — jobs[2]'s map, lossless — as the set's metallicRoughness + occlusion: build_set.py; a knife
        # 'colour,,orm': still no normal)
        wt = ['--weapon-tex', jobs[0]['out'] + ',,' + jobs[4]['out'], '--weapon-ruby', '1'] if kind == 'knife' else ['--weapon-tex', ','.join((jobs[0]['out'], jobs[3]['out'], jobs[4]['out']))]
        if kind == 'knife':   # (its blade mask from CS2's own paint coverage, knife_mask.py: the Bayonet, Skeleton and Talon have no 'blade' bone to tell it)
            mk = os.path.join(d, 'mask.png'); rc, log = run([BPY, '-I', os.path.join(HERE, 'knife_mask.py'), model.split('/')[3], mk])
            if rc: sys.exit(f'{gid}: blade mask failed\n{log[-1500:]}')
            wt += ['--blade-mask', mk]
        if kind == 'taser':   # (v53 ZEUS: the on-gun charge meter's numerals strip — build_set.py's 'cs2_taser_meter' slot)
            mt = meter_png(d)
            if mt: wt += ['--meter-tex', mt]
            else: print(gid, 'no charge meter picture found: the meter slot stays plain')
        fp = os.path.join(d, f'cs2_{gid}.glb'); rc, log = run([BPY, '-I', os.path.join(HERE, 'build_set.py'), '--glove-shared', '1'] + wt + [fp, GLOVE, glb] + clips)
        if rc: sys.exit(f'{gid}: first-person set failed\n{log[-1500:]}')
        print(gid, 'set', ' '.join(c.split('=')[0] + ':' + os.path.basename(c.split('=')[1]) for c in clips), os.path.getsize(fp) // 1024, 'KB')
    if kind == 'knife': made[gid] = (fp, None, jobs, None, [c.split('=')[0] for c in clips], variants_meta(gid, cl)); continue   # (no world model: see ITEMS)
    wb = os.path.join(d, f'{gid}.bin'); rc, log = run([BPY, '-I', os.path.join(HERE, 'world_bin.py'), glb, gid, wb] + WORLD_ARGS.get(gid, []))
    if rc: sys.exit(f'{gid}: world model failed\n{log[-1500:]}')
    info = json.loads(log.strip().splitlines()[-1]); print(gid, 'world', info); made[gid] = (fp, wb, jobs, info, [c.split('=')[0] for c in clips], variants_meta(gid, cl) if fp else None)
if INSTALL:
    # (the back-up rule: the manifest copied next to itself first — <assets>/manifest.bak-<stamp>.json, left out of the
    # asset pack — and to the work folder; v53 KNIVES final: it used to be kept only in the temporary work folder)
    mp = os.path.join(ASSETS, 'manifest.json'); m = json.load(open(mp)); bak = os.path.join(ASSETS, f'manifest.bak-{STAMP}.json'); shutil.copyfile(mp, new(bak)); shutil.copyfile(mp, os.path.join(WORK, f'manifest.before-{STAMP}.json')); print('manifest kept as', bak)
    for gid, (fp, wb, jobs, info, clips, var) in made.items():
        dst = os.path.join(ASSETS, 'fp', f'cs2_{gid}.glb')
        if fp and REPLACE and os.path.exists(dst):   # (v53 INSPECT: any set — every one gets CS2's variants)   # (v53 GUNS: a rebuilt pistol set too)   # (--replace, a knife set made by this script before: the old one moved to <assets>/fp.bak-<stamp>/ first, never deleted)
            kd = os.path.join(ASSETS, f'fp.bak-{STAMP}'); os.makedirs(kd, exist_ok=True); shutil.move(dst, new(os.path.join(kd, f'cs2_{gid}.glb'))); print('old set kept as', os.path.join(kd, f'cs2_{gid}.glb'))
        if fp: shutil.copyfile(fp, new(dst))
        if fp: m['models'].setdefault('viewmodels', {})[f'cs2_{gid}'] = {'file': f'fp/cs2_{gid}.glb', 'from': f'CS2: its own view-model clips, Driver Gloves and {gid} model (Steam depot, converted on this computer)', 'bytes': os.path.getsize(fp), 'clips': clips, **({'variants': var} if var else {})}   # (v53 INSPECT: CS2's draw / inspect weights and windows, numbers only)
        if not wb: continue   # (a knife: the set only)
        if REPLACE and os.path.exists(os.path.join(ASSETS, 'weapons', f'{gid}.bin')): print(gid, 'world model already installed: kept'); continue   # (v53 INSPECT: a gun's set rebuilt for its variants; its world model stays)
        shutil.copyfile(wb, new(os.path.join(ASSETS, 'weapons', f'{gid}.bin')))
        for j, k in zip(jobs, ('base', 'normal', 'orm')): shutil.copyfile(j['out'], new(os.path.join(ASSETS, 'weapons', f'{gid}-main-{k}.jpg')))
        m['models'].setdefault('weapons', {})[gid] = {'file': f'weapons/{gid}.bin', 'maps': ['base', 'normal', 'orm'], 'tris': info['tris'], 'box': info['box'], 'from': f'CS2: {ITEMS[gid][0]}.vmdl (Steam depot, converted on this computer)'}
    m['hash'] = hashlib.sha1((m.get('hash', '') + str(time.time())).encode()).hexdigest()[:12]
    json.dump(m, open(mp, 'w'), indent=1); print('installed', ', '.join(made), '→', ASSETS, 'hash', m['hash'])
