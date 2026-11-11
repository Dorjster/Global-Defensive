# world_missing.py [ids…] [--assets <dir>] [--work <dir>] [--install] [--plan] [--rebuild]
# b6 ITEMS: the CS2 world models still missing for items that already have a CS2 first-person set — so a dropped gun
# (and the same gun in another player's hands) is CS2's own mesh and picture, exactly the gun in your hands, not the
# CC0 stand-in (weapon-models.js VARIANTS: the Galil was a tinted AK, the SG 553 an AK with a tube, the grenades the old
# pack's cans). Made from what ~/CS2-extract already holds on this computer (build_all.py's exports):
#   export/weapons/<CS2 model>.glb  → world_bin.py → <assets>/weapons/<id>.bin (centimetres, muzzle −z, CS2's hand point)
#   tex/wj/<name>_color.jpg, _normal.jpg → <assets>/weapons/<id>-main-base.jpg, -main-normal.jpg (the very pictures the
#   first-person set was built with: build_all.py / export_missing.py rebuild_src)
# Never written over (a model already installed is skipped). --install lists them in <assets>/manifest.json (the old
# manifest kept first as manifest.bak-<stamp>.json; a new hash so pages fetch them). --plan: print what would be made.
# A model already converted in --work (its .bin and info.json) is reused unless --rebuild: build into a scratch folder
# (--assets <scratch> --work <scratch>/work --install), then install the same files later with --work <scratch>/work --install.
# Valve's files: they stay on this computer (the app's data folder or the git-ignored user-assets), never in the repo.
import json, os, shutil, subprocess, sys, time, hashlib
H = os.path.expanduser('~/CS2-extract'); HERE = os.path.dirname(os.path.abspath(__file__))
BPY = '/Applications/Blender.app/Contents/Resources/5.2/python/bin/python3.13'
argv = sys.argv[1:]; opt = lambda k, d: (argv.pop(argv.index(k) + 1), argv.remove(k))[0] if k in argv else d
APP = os.path.expanduser('~/Library/Application Support/Global Defensive/assets')
ASSETS = os.path.abspath(opt('--assets', APP if os.path.isdir(APP) else os.path.join(HERE, '..', '..', 'user-assets')))
WORK = os.path.abspath(opt('--work', os.path.join(os.environ.get('TMPDIR', '/tmp'), 'cs2-world-missing')))
INSTALL, PLAN, REBUILD = '--install' in argv, '--plan' in argv, '--rebuild' in argv; ids = [a for a in argv if not a.startswith('--')]
# id: (the exported CS2 model, its wj picture name, world_bin.py options…) — export_missing.py BA / WJ. The XM1014's four
# reload shells (bones shell1–4: at the bind pose a row of loose shells beside the grip) and the Nova's one ('shell', at its
# loading port) are left out: CS2 shows them only while reloading.
ITEMS = {'galil': ('weapon_rif_galilar', 'galilar'), 'sg553': ('weapon_rif_sg556', 'sg556'), 'ssg08': ('weapon_snip_ssg08', 'ssg08'),
         'mac10': ('weapon_smg_mac10', 'mac10'), 'ump45': ('weapon_smg_ump45', 'ump45'), 'p90': ('weapon_smg_p90', 'p90'), 'smg': ('weapon_smg_mp5sd', 'mp5sd'),
         'xm1014': ('weapon_shot_xm1014', 'xm1014', '--drop-joints', 'shell1,shell2,shell3,shell4'), 'shotgun': ('weapon_shot_nova', 'nova', '--drop-joints', 'shell'), 'lmg': ('weapon_mach_m249', 'm249'),
         'he': ('weapon_hegrenade', 'grenade_hegrenade'), 'flash': ('weapon_flashbang', 'grenade_flashbang'), 'smoke': ('weapon_smokegrenade', 'grenade_smokegrenade')}
man_path = os.path.join(ASSETS, 'manifest.json'); man = json.load(open(man_path)) if os.path.exists(man_path) else {'models': {}}
have = man.get('models', {}).get('weapons', {})
made = {}
for gid in ids or list(ITEMS):
    if gid not in ITEMS: sys.exit(f'{gid}: not one of {", ".join(ITEMS)}')
    glbn, wj, *extra = ITEMS[gid]; glb = f'{H}/export/weapons/{glbn}.glb'; col, nor = f'{H}/tex/wj/{wj}_color.jpg', f'{H}/tex/wj/{wj}_normal.jpg'
    dst = os.path.join(ASSETS, 'weapons', f'{gid}.bin')
    if gid in have or os.path.exists(dst): print(gid, 'already installed: kept'); continue
    miss = [p for p in (glb, col) if not os.path.exists(p)]
    if miss: print(gid, 'skipped, missing', ', '.join(miss)); continue
    if PLAN: print(gid, glb, col, nor if os.path.exists(nor) else '(no normal)'); continue
    d = os.path.join(WORK, gid); os.makedirs(d, exist_ok=True); out = os.path.join(d, f'{gid}.bin'); ij = os.path.join(d, 'info.json')
    if os.path.exists(out) and os.path.exists(ij) and not REBUILD: info = json.load(open(ij)); print(gid, 'world (built before, in', d + ')', info)   # (built into a scratch --work first, installed later: not converted twice)
    else:
        r = subprocess.run([BPY, '-I', os.path.join(HERE, 'world_bin.py'), glb, gid, out, *extra], capture_output=True, text=True)
        if r.returncode: sys.exit(f'{gid}: world_bin failed\n{(r.stdout + r.stderr)[-1500:]}')
        info = json.loads(r.stdout.strip().splitlines()[-1]); json.dump(info, open(ij, 'w')); print(gid, 'world', info)
    made[gid] = (out, col, nor if os.path.exists(nor) else None, info, glbn)
if INSTALL and made:
    stamp = time.strftime('%Y%m%d-%H%M%S'); bak = os.path.join(ASSETS, f'manifest.bak-{stamp}.json')
    if os.path.exists(man_path): shutil.copyfile(man_path, bak); print('manifest kept as', bak)
    man = json.load(open(man_path)) if os.path.exists(man_path) else {'models': {}}   # (read again just before writing: another tool may have written it meanwhile)
    W = man.setdefault('models', {}).setdefault('weapons', {})
    for gid, (out, col, nor, info, glbn) in made.items():
        wd = os.path.join(ASSETS, 'weapons'); os.makedirs(wd, exist_ok=True)
        shutil.copyfile(out, os.path.join(wd, f'{gid}.bin')); shutil.copyfile(col, os.path.join(wd, f'{gid}-main-base.jpg'))
        maps = ['base']
        if nor: shutil.copyfile(nor, os.path.join(wd, f'{gid}-main-normal.jpg')); maps.append('normal')
        W[gid] = {'file': f'weapons/{gid}.bin', 'maps': maps, 'tris': info['tris'], 'box': info['box'], 'from': f'CS2: {glbn}.vmdl (Steam depot, converted on this computer)'}
    man['hash'] = hashlib.sha1((man.get('hash', '') + str(time.time())).encode()).hexdigest()[:12]
    tmp = man_path + '.tmp'; json.dump(man, open(tmp, 'w'), indent=1); os.replace(tmp, man_path)
    print('installed', ', '.join(made), '→', ASSETS, 'hash', man['hash'])
