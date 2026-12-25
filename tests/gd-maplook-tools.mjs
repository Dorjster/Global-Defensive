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
ok(/MID_TRIS=\$\{MID_TRIS:-1200000\}/.test(la) && /MID_MAPS=\$\{MID_MAPS-dust2 inferno ancient nuke anubis overpass cache\}/.test(la) && /convert_world\.py -- \$O\/world\.glb \$\{OUT:-\$H\/render\}\/\$\{id\}_mid\.glb \$BOX \$MID_TRIS \$TEX \$H\/export\/\$id \$KEEP_MAPS/.test(la), '1.9.14 look_all.sh: the Windows Medium look — 1.2M triangles (Mirage\'s), the full pictures and normal maps, every map but Mirage');
ok(/LOW_DENSE=\$\{LOW_DENSE:-dust2 mirage inferno ancient nuke anubis overpass cache\}/.test(la) && /LOW_DENSE_TRIS=\$\{LOW_DENSE_TRIS:-1500000\}/.test(la) && /\[ -z "\$LOW_TRIS_FIXED" \]/.test(la), 'look_all.sh: every map (GD 1.5 mapfix3: Mirage too) gets a light look of at most 1.5M triangles unless --low-tris was given');
// GD 1.5 mapfix-boxes: Mirage's light look 800k (a light cut of its 1.16M: held, clean, 1/160 see-through) — the
// look_all.sh lines run in zsh for each map, and with a hand-picked count (LOW_TRIS_FIXED) that wins everywhere.
if (has('zsh')) { const lowFor = (id, env = {}) => spawnSync('zsh', ['-c', 'LOW_TRIS=${LOW_TRIS:-500000}\n' + la.match(/^LOW_DENSE=.*$/m)[0] + '\n' + la.match(/^LOW_MID=.*$/m)?.[0] + '\nid=' + id + '\n' + la.match(/^  LOW_TRIS=\$LOW_BASE;.*$/m)[0].trim() + '\n' + (la.match(/^  \[ -z "\$LOW_TRIS_FIXED" \] && \[\[ " \$LOW_MID " .*$/m)?.[0] || '').trim() + '\necho $LOW_TRIS'], { encoding: 'utf8', env: { ...process.env, ...env } }).stdout.trim();
  const got = ['dust2', 'mirage', 'inferno', 'nuke', 'cache'].map(id => id + ':' + lowFor(id)).join(' ');
  ok(got === 'dust2:1500000 mirage:1500000 inferno:1500000 nuke:1500000 cache:1500000' && lowFor('mirage', { LOW_TRIS: '400000', LOW_TRIS_FIXED: '1' }) === '400000' && lowFor('mirage', { LOW_MID: 'mirage' }) === '800000' && lowFor('mirage', { LOW_DENSE: 'dust2' }) === '500000', 'look_all.sh: the light look\'s triangles per map (1.5M everywhere — Mirage\'s 1.16M is then not cut; --low-tris wins; LOW_MID still gives its maps LOW_MID_TRIS)', got); }
if (has('zsh')) for (const f of ['look_all.sh', 'lightmaps.sh', 'rebuild_looks.sh', 'env.sh', 'export_map.sh']) ok(spawnSync('zsh', ['-n', path.join(LOOK, f)]).status === 0, `${f}: zsh syntax`);
const cw = readFileSync(path.join(LOOK, 'convert_world.py'), 'utf8');
ok(/if target <= 0 or total <= target: return 'none'/.test(cw) && /KEEP = \(argv\[6\] if len\(argv\) > 6 else os\.environ\.get\('KEEP_MAPS', '0'\)\)/.test(cw) && /TEX \* 2 if img\.name in big and img\.name not in spare_imgs else TEX/.test(cw), 'convert_world.py: TRIS 0 keeps every triangle; normal / roughness maps only with KEEP, at TEX (never twice it)');
// GD 1.5 mapfix: the simplifier per map — look_all.sh gives b5's held pass (weld + hold) only to SIMP_HELD (Dust II, Mirage:
// their b5 looks checked good), every other map the pre-b5 single collapse of the unwelded map (b5's held pass smeared
// Inferno, Nuke, Anubis, Ancient, Overpass and Cache and opened strips along their curbs); convert_world.py's simp_mode
// run for real: held only for a light cut, at most HELD_MAX (.4) of the triangles (mapfix-boxes: Dust II's full look,
// .24, and Mirage's light look at 800k, .31, stay held); a deeper cut on a held map is 'plain' — plain pieces held, the
// rest collapsed unwelded in one pass (held's weld + pass 2 tore Dust II's crate tarps and emptied pots, barrels and
// Mirage's shell racks on their light looks). Every other map: the collapse, as before.
ok(/SIMP_HELD=\$\{SIMP_HELD-dust2 mirage\}; SIMP_FULL=\$\{SIMP_FULL:-seam\}; SIMP_LOW=\$\{SIMP_LOW:-seam\}/.test(la) && /SIMP=\$SIMP_FULL; \[\[ " \$SIMP_HELD " == \*" \$id "\* \]\] && SIMP=held; export SIMP/.test(la) && /SIMP=\$SIMP_LOW BIG_N=64 /.test(la), 'look_all.sh: the full look held for Dust II and Mirage (SIMP_HELD: their looks as they are), the seam simplifier for every other full look and every light look (GD 1.5 mapfix3)');
if (has('zsh')) { const pick = (id, env = {}) => spawnSync('zsh', ['-c', la.match(/^SIMP_HELD=.*$/m)[0] + '\nid=' + id + '\n' + la.match(/^  SIMP=\$SIMP_FULL;.*$/m)[0].trim() + '\necho $SIMP'], { encoding: 'utf8', env: { ...process.env, ...env } }).stdout.trim();
  const got = ['dust2', 'mirage', 'inferno', 'nuke', 'anubis', 'ancient', 'overpass', 'cache'].map(id => id + ':' + pick(id)).join(' ');
  ok(got === 'dust2:held mirage:held inferno:seam nuke:seam anubis:seam ancient:seam overpass:seam cache:seam' && pick('dust2', { SIMP_HELD: '' }) === 'seam' && pick('inferno', { SIMP_FULL: 'collapse' }) === 'collapse', 'look_all.sh: the full look\'s simplifier per map (SIMP_HELD="" : the seam simplifier everywhere; SIMP_FULL=collapse: the old pass)', got); }
if (has('python3')) { const def = cw.match(/^def simp_mode\(env, target, total, decal_faces\):\n(?:    .*\n)+/m)?.[0] || '';
  // (Dust II as exported: 3,927,576 triangles after the flat merge, 5,312 decal faces; Mirage ~1.15M — its full look under 3M)
  const cases = [[{}, 0, 9e6, 0, 'none'], [{}, 3e6, 2e6, 0, 'none'], [{}, 3e6, 4e6, 0, 'collapse'], [{ SIMP: 'held' }, 3e6, 3927576, 5312, 'held'], [{ SIMP: 'held' }, 1.2e6, 3927576, 5312, 'plain'],
    [{ SIMP: 'held' }, 3e6, 1158303, 6698, 'none'], [{ SIMP: 'held' }, 8e5, 1158303, 6698, 'held'], [{ SIMP: 'held' }, 5e5, 1158303, 6698, 'plain'], [{ SIMP: 'held' }, 1.2e6, 8.1e6, 0, 'plain'], [{ SIMP: 'held' }, 3e6, 5e6, 0, 'held'], [{ SIMP: 'held' }, 3e6, 5e6, 4e5, 'plain'],
    [{ SIMP: 'held', HELD_MAX: '.8' }, 1.2e6, 3927576, 5312, 'held'], [{ SIMP: 'plain' }, 3e6, 4e6, 0, 'plain'], [{ SIMP: 'plain' }, 3e6, 2e6, 0, 'none'], [{ SIMP: 'nope' }, 3e6, 4e6, 0, 'collapse'], [{}, 1.2e6, 3927576, 5312, 'collapse'],
    [{ SIMP: 'seam' }, 1.5e6, 8.1e6, 24217, 'seam'], [{ SIMP: 'seam' }, 1.5e6, 1158303, 6698, 'none'], [{ SIMP: 'seam' }, 0, 8.1e6, 0, 'none']];
  const r = spawnSync('python3', ['-I', '-c', def + '\nimport json,sys\nprint(json.dumps([simp_mode(*c[:4]) for c in json.loads(sys.argv[1])]))', JSON.stringify(cases)], { encoding: 'utf8' });
  const out = (() => { try { return JSON.parse(r.stdout); } catch { return null; } })();
  ok(def && out && out.every((v, i) => v === cases[i][4]), 'convert_world.py simp_mode: none under the target; the collapse by default; held only when asked and only for a light cut, at most .4 of the triangles (Dust II full, Mirage light at 800k), a deeper one plain (Dust II light); decals counted', out ? JSON.stringify(out) : (r.stderr || '').trim().split('\n').pop()); }
if (has('python3')) { for (const f of ['convert_world.py', 'install_look.py', 'compress_installed.py', 'lm_pack.py', 'sky_pack.py', 'collect_post.py', 'collect_overlays.py', 'export_ents.py', 'bounds.py'])
    ok(spawnSync('python3', ['-I', '-c', 'import ast,sys; ast.parse(open(sys.argv[1]).read())', path.join(LOOK, f)]).status === 0, `${f}: parses`);
  // install_look.py for real, on dummy files (no light: nothing of CS2's needed)
  const T = mkdtempSync(path.join(os.tmpdir(), 'gd-maplook-')), R = path.join(T, 'render'), UA = path.join(T, 'ua'); mkdirSync(R); mkdirSync(UA);
  try { writeFileSync(path.join(R, 'testmap.glb'), Buffer.alloc(64, 1)); writeFileSync(path.join(R, 'testmap_low.glb'), Buffer.alloc(32, 2)); writeFileSync(path.join(R, 'testmap_mid.glb'), Buffer.alloc(48, 3));
    const run = () => spawnSync('python3', ['-I', path.join(LOOK, 'install_look.py'), path.join(R, 'testmap.glb'), 'testmap', UA], { encoding: 'utf8', env: { ...process.env, CS2_EXTRACT: T } });
    let r = run(), m = JSON.parse(readFileSync(path.join(UA, 'manifest.json'), 'utf8')).models.maps.testmap;
    ok(r.status === 0 && m.file === 'maps/testmap.glb' && m.low?.file === 'maps/testmap_low.glb' && m.low.bytes === 32 && existsSync(path.join(UA, 'maps/testmap_low.glb')), 'install_look.py: the light look installed as models.maps.<id>.low', (r.stdout + r.stderr).trim().split('\n').pop());
    ok(m.mid?.file === 'maps/testmap_mid.glb' && m.mid.bytes === 48 && existsSync(path.join(UA, 'maps/testmap_mid.glb')), '1.9.14 install_look.py: the Windows Medium look installed as models.maps.<id>.mid');
    rmSync(path.join(R, 'testmap_low.glb')); rmSync(path.join(R, 'testmap_mid.glb')); r = run(); m = JSON.parse(readFileSync(path.join(UA, 'manifest.json'), 'utf8')).models.maps.testmap;
    ok(r.status === 0 && !m.low && !existsSync(path.join(UA, 'maps/testmap_low.glb')) && !m.mid && !existsSync(path.join(UA, 'maps/testmap_mid.glb')), 'install_look.py: none made (LOW=0) — the old light look removed, Low draws the full one');
  } finally { rmSync(T, { recursive: true, force: true }); } }
else console.log('  (no python3: the Python scripts not run)');
// GD 1.5 mapfix3: seam_simplify.mjs (convert_world.py SIMP=seam) run for real on a made-up map, when the player's
// meshoptimizer is there ($CS2_EXTRACT/tools/node/node_modules/meshoptimizer, gltfpack's): two floor slabs laid edge to
// edge with their own UVs (a seam: the shared edge must stay shared — no gap), a thin 2 m pipe (it must keep its section),
// cut hard (goal 24 triangles, any error).
{ const MO = path.join(process.env.CS2_EXTRACT || path.join(os.homedir(), 'CS2-extract'), 'tools/node/node_modules/meshoptimizer/meshopt_simplifier.module.js');
  ok(/elif SIMP == 'seam':/.test(cw) && /seam_simplify\.mjs/.test(cw) && !/remove_doubles|DECIMATE/.test(cw.slice(cw.indexOf("elif SIMP == 'seam':"), cw.indexOf("for o in meshes:\n    if 'gd_loose'"))) && /normals_split_custom_set/.test(cw) && /cols = \[lspot, lmat\.astype\(np\.int64\), lside\]/.test(cw) && /dup\[f1\] = False/.test(cw) && /ccx = \(cx\[c1\] \+ \.5\) \* CELL/.test(cw), 'convert_world.py: SIMP=seam hands the joined map to seam_simplify.mjs — no weld, no Blender decimate — and rebuilds it with each corner\'s own UVs and normal; a two-sided card\'s faces are two sheets (never folded away), kept as two in the rebuilt mesh; each square\'s play-area factor from its own position');
  if (existsSync(MO)) { const T = mkdtempSync(path.join(os.tmpdir(), 'gd-seam-')); try {
    const P = [], A = [], I = [], PID = [], key = new Map(); const spot = (x, y, z) => { const k = [x, y, z].map(v => Math.round(v * 1e4)).join(','); if (!key.has(k)) key.set(k, key.size); return key.get(k); };
    const wedge = (x, y, z, u, v) => { P.push(x, y, z); A.push(u, v, 0, 0, 0); PID.push(spot(x, y, z)); return PID.length - 1; };
    const N = 10; for (const [x0, du] of [[0, 0], [1, 5]]) { const w = []; for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) w.push(wedge(x0 + i / N, j / N, 0, x0 + i / N + du, j / N));
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = w[j * (N + 1) + i], b = a + 1, c = a + N + 1, d = c + 1; I.push(a, b, d, a, d, c); } }
    const slabs = I.length / 3, R = .01, S = 12, L = 20, tube = []; for (let k = 0; k <= L; k++) for (let a = 0; a < S; a++) tube.push(wedge(5 + 2 * k / L, R * Math.cos(2 * Math.PI * a / S), 1 + R * Math.sin(2 * Math.PI * a / S), k / L, a / S));
    for (let k = 0; k < L; k++) for (let a = 0; a < S; a++) { const p = tube[k * S + a], q = tube[k * S + (a + 1) % S], r = tube[(k + 1) * S + a], t = tube[(k + 1) * S + (a + 1) % S]; I.push(p, q, t, p, t, r); }
    const T3 = I.length / 3, wf = (f, a, C) => writeFileSync(path.join(T, f), Buffer.from(new C(a).buffer));
    wf('pos.f32', P, Float32Array); wf('attr.f32', A, Float32Array); wf('idx.u32', I, Uint32Array); wf('pid.u32', PID, Uint32Array); wf('chunk.u32', new Array(T3).fill(0), Uint32Array); wf('mul.f32', [1], Float32Array);
    writeFileSync(path.join(T, 'meta.json'), JSON.stringify({ W: PID.length, T: T3, K: 5, weights: [.5, .5, 5, 5, .1], goal: 24, emax: 64, thinK: .35, thinMin: .002, elong: 12, pruneDiag: 0 }));
    const r = spawnSync(process.execPath, [path.join(LOOK, 'seam_simplify.mjs'), T], { encoding: 'utf8' }); let st = null; try { st = JSON.parse(r.stdout.trim().split('\n').pop()); } catch {}
    const out = existsSync(path.join(T, 'out.u32')) ? (b => [...new Uint32Array(b.buffer, b.byteOffset, b.byteLength / 4)])(readFileSync(path.join(T, 'out.u32'))) : [];
    const onSeam = side => new Set(out.filter(w => Math.abs(P[w * 3] - 1) < 1e-6 && (A[w * 5] < 2) === side).map(w => PID[w]));
    const sa = onSeam(true), sb = onSeam(false), tubeW = out.filter(w => P[w * 3] >= 5), ys = tubeW.map(w => P[w * 3 + 1]), zs = tubeW.map(w => P[w * 3 + 2]);
    ok(st && st.kept < T3 / 3 && sa.size >= 2 && sa.size === sb.size && [...sa].every(p => sb.has(p)), 'seam_simplify.mjs: two slabs laid edge to edge, cut hard — their shared edge keeps the very same corners on both sides (no crack opens)', JSON.stringify(st) + ' seam ' + sa.size + '/' + sb.size);
    ok(tubeW.length > 0 && Math.max(...ys) - Math.min(...ys) > 1.9 * R * .97 && Math.max(...zs) - Math.min(...zs) > 1.9 * R * .97 && new Set(tubeW.map(w => PID[w])).size >= 12, 'seam_simplify.mjs: a thin pipe (2 cm across, 2 m long) keeps its round section while its length is cut', tubeW.length / 3 + ' triangles');
  } finally { rmSync(T, { recursive: true, force: true }); } } else console.log('  (no meshoptimizer in the work folder: seam_simplify.mjs not run)'); }
// the driver passes the sizes on (a dry run: nothing runs, nothing is written)
{ const r = spawnSync(process.execPath, [path.join(repo, 'tools/import-cs2-maplook.mjs'), 'dust2', '--dry-run', '--no-app', '--out', path.join(os.tmpdir(), 'gd-maplook-none'), '--low-tris', '400000'], { encoding: 'utf8' });
  ok(/full 1024 px, 3000000 triangles, normal maps kept · low 400000 triangles, 512 px/.test(r.stdout) && !existsSync(path.join(os.tmpdir(), 'gd-maplook-none')), 'import-cs2-maplook.mjs: TEX 1024, 3M, normal maps and the low look by default; --low-tris passed on; a dry run writes nothing', r.stdout.split('\n')[0].slice(0, 120));
  const r3 = spawnSync(process.execPath, [path.join(repo, 'tools/import-cs2-maplook.mjs'), 'dust2', '--dry-run', '--no-app', '--out', path.join(os.tmpdir(), 'gd-maplook-none')], { encoding: 'utf8', env: { ...process.env, LOW_TRIS: '' } });
  ok(/low 500000 \(dense dust2 mirage inferno ancient nuke anubis overpass cache: 1500000, seam simplifier\) triangles/.test(r3.stdout), 'import-cs2-maplook.mjs: by default every map gets a light look of at most 1.5M, cut by the seam simplifier', r3.stdout.split('\n')[0].slice(0, 160));
  const r2 = spawnSync(process.execPath, [path.join(repo, 'tools/import-cs2-maplook.mjs'), 'dust2', '--dry-run', '--no-app', '--out', path.join(os.tmpdir(), 'gd-maplook-none'), '--no-low', '--no-normals', '--tris', '0', '--tex', '512'], { encoding: 'utf8' });
  ok(/full 512 px, every triangle · no low look/.test(r2.stdout), 'import-cs2-maplook.mjs: --no-low, --no-normals, --tris 0, --tex 512', r2.stdout.split('\n')[0].slice(0, 100)); }
console.log(bad ? `FAIL: gd-maplook-tools · ${bad} of ${n}` : `PASS: gd-maplook-tools · ${n} checks (two looks a map: full 1024 px / 3M / normal maps, low 500k / 512 px; installed as models.maps.<id>.low)`);
if (bad) process.exit(1);
