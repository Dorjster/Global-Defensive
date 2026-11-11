// GD 1.1 · the CS2 map-look pipeline's own logic (tools/maps/cs2-look, tools/import-cs2-maplook.mjs) — without CS2,
// Blender or Source 2 Viewer (those run on the player's computer only):
//  · look_all.sh: two looks a map — the full one at TEX 1024 (largest surfaces 2048), 3M triangles, normal / roughness
//    maps kept; the light one for Low (render/<id>_low.glb) at 500k triangles, 512 px, no normal maps;
//  · convert_world.py: parses; TRIS 0 = no simplifying; normal / roughness maps only with KEEP, never at twice TEX;
//  · install_look.py: a made <id>_low.glb is installed as models.maps.<id>.low (dist/cs2-render.js lookFile), and an old
//    one removed when none was made — run for real on dummy files in a temp folder;
//  · import-cs2-maplook.mjs --dry-run passes the sizes on.
//   node tests/gd-maplook-tools.mjs
import { readFileSync, writeFileSync, mkdirSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const repo = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), LOOK = path.join(repo, 'tools/maps/cs2-look');
let n = 0, bad = 0; const ok = (c, name, d = '') => { n++; if (!c) bad++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + d : '')); };
const has = cmd => spawnSync(cmd, ['--version'], { stdio: 'ignore' }).status === 0;

const la = readFileSync(path.join(LOOK, 'look_all.sh'), 'utf8');
ok(/TEX=\$\{TEX:-1024\}/.test(la) && /TRIS=\$\{TRIS:-3000000\}/.test(la) && /KEEP_MAPS=\$\{KEEP_MAPS:-1\}/.test(la) && /LOW_TRIS=\$\{LOW_TRIS:-500000\}/.test(la) && /LOW_TEX=\$\{LOW_TEX:-512\}/.test(la), 'look_all.sh: full look 1024 px (2048 on the largest surfaces), 3M triangles, normal maps kept; low look 500k, 512 px');
ok(/convert_world\.py -- \$O\/world\.glb \$\{OUT:-\$H\/render\}\/\$id\.glb \$BOX \$TRIS \$TEX \$H\/export\/\$id \$KEEP_MAPS/.test(la) && /convert_world\.py -- \$O\/world\.glb \$\{OUT:-\$H\/render\}\/\$\{id\}_low\.glb \$BOX \$LOW_TRIS \$LOW_TEX \$H\/export\/\$id 0/.test(la), 'look_all.sh: the two conversions (the low one never keeps normal maps)');
ok(/LOW_DENSE=\$\{LOW_DENSE:-dust2 inferno ancient\}/.test(la) && /LOW_DENSE_TRIS=\$\{LOW_DENSE_TRIS:-1200000\}/.test(la) && /\[ -z "\$LOW_TRIS_FIXED" \]/.test(la), 'look_all.sh: the dense maps (Dust II, Inferno, Ancient) get a 1.2M light look unless --low-tris was given (no see-through cracks)');
if (has('zsh')) for (const f of ['look_all.sh', 'lightmaps.sh', 'rebuild_looks.sh', 'env.sh', 'export_map.sh']) ok(spawnSync('zsh', ['-n', path.join(LOOK, f)]).status === 0, `${f}: zsh syntax`);
const cw = readFileSync(path.join(LOOK, 'convert_world.py'), 'utf8');
ok(/if TARGET > 0 and total > TARGET:/.test(cw) && /KEEP = \(argv\[6\] if len\(argv\) > 6 else os\.environ\.get\('KEEP_MAPS', '0'\)\)/.test(cw) && /TEX \* 2 if img\.name in big and img\.name not in spare_imgs else TEX/.test(cw), 'convert_world.py: TRIS 0 keeps every triangle; normal / roughness maps only with KEEP, at TEX (never twice it)');
if (has('python3')) { for (const f of ['convert_world.py', 'install_look.py', 'compress_installed.py', 'lm_pack.py', 'sky_pack.py', 'collect_post.py', 'collect_overlays.py', 'export_ents.py', 'bounds.py'])
    ok(spawnSync('python3', ['-I', '-c', 'import ast,sys; ast.parse(open(sys.argv[1]).read())', path.join(LOOK, f)]).status === 0, `${f}: parses`);
  // install_look.py for real, on dummy files (no light: nothing of CS2's needed)
  const T = mkdtempSync(path.join(os.tmpdir(), 'gd-maplook-')), R = path.join(T, 'render'), UA = path.join(T, 'ua'); mkdirSync(R); mkdirSync(UA);
  try { writeFileSync(path.join(R, 'testmap.glb'), Buffer.alloc(64, 1)); writeFileSync(path.join(R, 'testmap_low.glb'), Buffer.alloc(32, 2));
    const run = () => spawnSync('python3', ['-I', path.join(LOOK, 'install_look.py'), path.join(R, 'testmap.glb'), 'testmap', UA], { encoding: 'utf8', env: { ...process.env, CS2_EXTRACT: T } });
    let r = run(), m = JSON.parse(readFileSync(path.join(UA, 'manifest.json'), 'utf8')).models.maps.testmap;
    ok(r.status === 0 && m.file === 'maps/testmap.glb' && m.low?.file === 'maps/testmap_low.glb' && m.low.bytes === 32 && existsSync(path.join(UA, 'maps/testmap_low.glb')), 'install_look.py: the light look installed as models.maps.<id>.low', (r.stdout + r.stderr).trim().split('\n').pop());
    rmSync(path.join(R, 'testmap_low.glb')); r = run(); m = JSON.parse(readFileSync(path.join(UA, 'manifest.json'), 'utf8')).models.maps.testmap;
    ok(r.status === 0 && !m.low && !existsSync(path.join(UA, 'maps/testmap_low.glb')), 'install_look.py: none made (LOW=0) — the old light look removed, Low draws the full one');
  } finally { rmSync(T, { recursive: true, force: true }); } }
else console.log('  (no python3: the Python scripts not run)');
// the driver passes the sizes on (a dry run: nothing runs, nothing is written)
{ const r = spawnSync(process.execPath, [path.join(repo, 'tools/import-cs2-maplook.mjs'), 'dust2', '--dry-run', '--no-app', '--out', path.join(os.tmpdir(), 'gd-maplook-none'), '--low-tris', '400000'], { encoding: 'utf8' });
  ok(/full 1024 px, 3000000 triangles, normal maps kept · low 400000 triangles, 512 px/.test(r.stdout) && !existsSync(path.join(os.tmpdir(), 'gd-maplook-none')), 'import-cs2-maplook.mjs: TEX 1024, 3M, normal maps and the low look by default; --low-tris passed on; a dry run writes nothing', r.stdout.split('\n')[0].slice(0, 120));
  const r3 = spawnSync(process.execPath, [path.join(repo, 'tools/import-cs2-maplook.mjs'), 'dust2', '--dry-run', '--no-app', '--out', path.join(os.tmpdir(), 'gd-maplook-none')], { encoding: 'utf8', env: { ...process.env, LOW_TRIS: '' } });
  ok(/low 500000 \(dense dust2 inferno ancient: 1200000\) triangles/.test(r3.stdout), 'import-cs2-maplook.mjs: by default the dense maps get the 1.2M light look', r3.stdout.split('\n')[0].slice(0, 160));
  const r2 = spawnSync(process.execPath, [path.join(repo, 'tools/import-cs2-maplook.mjs'), 'dust2', '--dry-run', '--no-app', '--out', path.join(os.tmpdir(), 'gd-maplook-none'), '--no-low', '--no-normals', '--tris', '0', '--tex', '512'], { encoding: 'utf8' });
  ok(/full 512 px, every triangle · no low look/.test(r2.stdout), 'import-cs2-maplook.mjs: --no-low, --no-normals, --tris 0, --tex 512', r2.stdout.split('\n')[0].slice(0, 100)); }
console.log(bad ? `FAIL: gd-maplook-tools · ${bad} of ${n}` : `PASS: gd-maplook-tools · ${n} checks (two looks a map: full 1024 px / 3M / normal maps, low 500k / 512 px; installed as models.maps.<id>.low)`);
if (bad) process.exit(1);
