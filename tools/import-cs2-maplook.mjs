// Imports CS2 maps' looks (their world as CS2 draws it: textures, baked light map and sun mask, grading, sky, overlays)
// from the player's own CS2 install into the game: user-assets/maps/<id>.glb + its light files, listed in the manifest
// (models.maps), and the desktop app's assets folder when the app has been run here. Valve's: converted on this
// computer, never shipped (user-assets/ is git-ignored). The look sits on the map's collision (user-maps/<id>.bsp,
// tools/maps/import-cs2-map.mjs), which is imported first: its play area bounds the look.
//   node tools/import-cs2-maplook.mjs <id…> (mirage dust2 inferno nuke anubis ancient overpass cache)
//     --extract <dir>  the work folder: Source 2 Viewer dumps (export/), converted looks (render/) (env CS2_EXTRACT, ~/CS2-extract)
//     --game <dir>     CS2's csgo folder: maps/de_<id>.vpk, pak01_dir.vpk, gameinfo.gi (env CS2_GAME,
//                      <extract>/game/game/csgo; Steam's own: …/steamapps/common/Counter-Strike Global Offensive/game/csgo)
//     --s2v <file>     Source 2 Viewer's CLI (env S2V, <extract>/tools/s2v/Source2Viewer-CLI)
//     --blender <file> Blender (env BLENDER, /Applications/Blender.app/Contents/MacOS/Blender); its own Python (env BLENDER_PY) runs the image steps
//     --tex <px>       the full look's texture size, the largest surfaces at twice it (env TEX, 1024 — GD 1.1; was 512)
//     --tris <n>       the full look's triangle cap, Medium and up (env TRIS, 3000000 — twice v53's; 0 = none: flat stretches merged only)
//     --low-tris <n>   the light look for Low / Very Low, render/<id>_low.glb at 512 px (env LOW_TRIS, 500000) · --no-low: not made
//     --no-normals     the full look without its normal / roughness maps (env KEEP_MAPS=0; kept by default for a later pass)
//     --out <dir>      the one assets folder to install into (default: <repo>/user-assets if it is there — never through a
//                      link — and the desktop app's assets folder if the app has been run; <repo>/user-assets made if neither)
//     --no-app         not into the desktop app's folder · --dry-run: say what would run, run nothing
// Steps per map (each skipped when its output is already in the work folder, so a rerun redoes only the conversion):
// export (export_map.sh: entities, physics; export_ents.py: props) → light (lightmaps.sh: irradiance + sun mask, packed
// at CS2's 8192) → look (look_all.sh → convert_world.py in Blender) → grading and sky (collect_post.py, sky_pack.py) →
// installed and losslessly compressed (install_look.py, compress_installed.py). The scripts: tools/maps/cs2-look/ (paths
// from env.sh). macOS / Linux (zsh); on Windows run the scripts' steps by hand or under WSL.
import { spawnSync } from 'node:child_process'; import { existsSync, lstatSync, statSync, mkdirSync, readdirSync } from 'node:fs';
import os from 'node:os'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), repo = path.join(here, '..'), LOOK = path.join(here, 'maps', 'cs2-look');
const argv = process.argv.slice(2), opt = k => { const i = argv.indexOf(k); return i >= 0 ? argv.splice(i, 2)[1] : null; };
const o = { extract: opt('--extract'), game: opt('--game'), s2v: opt('--s2v'), blender: opt('--blender'), tex: opt('--tex'), out: opt('--out'), tris: opt('--tris'), lowTris: opt('--low-tris') };
const noApp = argv.includes('--no-app'), dry = argv.includes('--dry-run'), noLow = argv.includes('--no-low'), noNormals = argv.includes('--no-normals'), ids = argv.filter(a => !a.startsWith('--'));
if (!ids.length || argv.includes('--help')) { console.log('usage: node tools/import-cs2-maplook.mjs <map id…> [--extract dir] [--game csgo dir] [--s2v cli] [--blender app] [--tex px] [--tris n] [--low-tris n] [--no-low] [--no-normals] [--out assets dir] [--no-app] [--dry-run]'); process.exit(ids.length ? 0 : 1); }
if (process.platform === 'win32') { console.error('The map-look scripts are zsh (macOS / Linux): on Windows run them under WSL, with CS2_GAME pointing at the install.'); process.exit(1); }
const { FILE_MAP_IDS } = await import(new URL('../dist/cs-maps/themes.js', import.meta.url).href);
for (const id of ids) if (!FILE_MAP_IDS.includes(id)) { console.error(`${id}: not one of the game's maps (${FILE_MAP_IDS.join(', ')})`); process.exit(1); }
// The pipeline's folders and programs, as env.sh reads them (options over env over defaults).
const H = path.resolve(o.extract || process.env.CS2_EXTRACT || path.join(os.homedir(), 'CS2-extract'));
const env = { ...process.env, CS2_EXTRACT: H, CS2_GAME: path.resolve(o.game || process.env.CS2_GAME || path.join(H, 'game/game/csgo')), S2V: path.resolve(o.s2v || process.env.S2V || path.join(H, 'tools/s2v/Source2Viewer-CLI')),
  BLENDER: path.resolve(o.blender || process.env.BLENDER || '/Applications/Blender.app/Contents/MacOS/Blender'), TEX: String(+(o.tex || process.env.TEX) || 1024),
  TRIS: String(Math.max(0, +(o.tris ?? process.env.TRIS ?? 3000000) || 0)), LOW: noLow ? '0' : String(process.env.LOW ?? 1), LOW_TRIS: String(+(o.lowTris || process.env.LOW_TRIS) || 500000), ...(+(o.lowTris || process.env.LOW_TRIS) ? { LOW_TRIS_FIXED: '1' } : {}), KEEP_MAPS: noNormals ? '0' : String(process.env.KEEP_MAPS ?? 1) };
// Blender's own Python (OpenImageIO, numpy): the newest Resources/<version>/python/bin/python3.* beside the Blender binary.
if (!env.BLENDER_PY) { const R = path.join(path.dirname(path.dirname(env.BLENDER)), 'Resources'); let best = null;
  try { for (const v of readdirSync(R).filter(v => /^\d+\.\d+$/.test(v)).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))) { const bin = path.join(R, v, 'python', 'bin'); for (const f of existsSync(bin) ? readdirSync(bin) : []) if (/^python3\.\d+$/.test(f)) best = path.join(bin, f); } } catch {}
  if (best) env.BLENDER_PY = best; }
const need = [[env.S2V, 'Source 2 Viewer CLI (--s2v)'], [env.BLENDER, 'Blender (--blender)'], [env.BLENDER_PY, "Blender's Python (BLENDER_PY)"], [env.CS2_GAME, "CS2's csgo folder (--game)"]];
for (const [f, what] of need) if (!f || !existsSync(f)) { console.error(`No ${what}${f ? ': ' + f : ''}`); if (!dry) process.exit(1); }
// Where to install: the repo's user-assets (as tools/import-cs2-models.mjs: never written through a link unless named) and
// the desktop app's assets folder (Electron's userData for "Global Defensive" — lan/room.mjs falls back to it for npm start).
const APP = process.platform === 'darwin' ? path.join(os.homedir(), 'Library', 'Application Support', 'Global Defensive') : path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'), 'Global Defensive');
const isDir = d => { try { return statSync(d).isDirectory(); } catch { return false; } }, isLink = d => { try { return lstatSync(d).isSymbolicLink(); } catch { return false; } };
let targets;
if (o.out) targets = [path.resolve(o.out)];
else { const own = path.join(repo, 'user-assets'), app = path.join(APP, 'assets');
  targets = [...(isDir(own) && !isLink(own) ? [own] : []), ...(!noApp && isDir(app) ? [app] : [])];
  if (isLink(own)) console.log(`${own} is a link: not written (name it with --out to)`);
  // (no repo folder and no app: the repo's made — a repo folder made beside the app's would hide the app's other imports from npm start)
  if (!targets.length) targets = [own]; }
const map = id => [path.join(H, 'staged-maps'), path.join(repo, 'user-maps'), path.join(APP, 'maps')].find(d => existsSync(path.join(d, id + '.bsp')));
const run = (what, cmd, args, extra = {}) => { console.log(`  ${what}: ${[cmd, ...args].map(a => /\s/.test(a) ? JSON.stringify(a) : a).join(' ')}`); if (dry) return true;
  const r = spawnSync(cmd, args, { stdio: 'inherit', env: { ...env, ...extra } }); if (r.status !== 0) console.error(`  ${what} failed (${r.error?.message || 'exit ' + r.status})`); return r.status === 0; };
const sh = (f, ...a) => [path.join(LOOK, f), ...a], has = (...p) => existsSync(path.join(H, ...p));
console.log(`CS2 map looks: ${ids.join(', ')} · full ${env.TEX} px, ${+env.TRIS ? env.TRIS + ' triangles' : 'every triangle'}${env.KEEP_MAPS !== '0' ? ', normal maps kept' : ''} · ${env.LOW !== '0' ? 'low ' + env.LOW_TRIS + (env.LOW_TRIS_FIXED ? '' : ' (dense ' + (process.env.LOW_DENSE || 'dust2 mirage inferno ancient nuke anubis overpass cache') + ': ' + (process.env.LOW_DENSE_TRIS || 1500000) + (process.env.LOW_MID ? '; ' + process.env.LOW_MID + ': ' + (process.env.LOW_MID_TRIS || 800000) : '') + ', seam simplifier)') + ' triangles, 512 px' : 'no low look'} · work folder ${H} · game ${env.CS2_GAME} · into ${targets.join(', ')}${dry ? ' (dry run)' : ''}`);
let done = 0;
for (const id of ids) {
  console.log(`== ${id}`); const mapsDir = map(id);
  if (!mapsDir) { console.error(`  ${id}: no collision map (${id}.bsp in ${H}/staged-maps, user-maps or the app's maps): import it first, tools/maps/import-cs2-map.mjs ${id}`); continue; }
  if (!existsSync(path.join(env.CS2_GAME, 'maps', `de_${id}.vpk`))) { console.error(`  ${id}: no maps/de_${id}.vpk in ${env.CS2_GAME}`); if (!dry) continue; }
  const ok = (has('export', id, 'ents.txt') || run('export', 'zsh', sh('export_map.sh', id)))
    && (has('export', id, 'entities.json') || run('props', 'python3', ['-I', ...sh('export_ents.py', id)]))
    && run('light', 'zsh', sh('lightmaps.sh', id))
    && run('look', 'zsh', sh('look_all.sh', id), { CS2_MAPS: mapsDir })
    && (dry || has('render', id + '.glb') || (console.error(`  ${id}: no render/${id}.glb written`), false))
    // (grading and sky are extras: a map without a post-processing volume or sky still gets its look — install_look.py
    // leaves out what isn't there)
    && (run('grading', 'python3', ['-I', ...sh('collect_post.py', id)]) && run('sky', env.BLENDER_PY, ['-I', ...sh('sky_pack.py', id)]), true)
    && targets.every(t => (dry || mkdirSync(t, { recursive: true }), run('install', 'python3', ['-I', ...sh('install_look.py', path.join(H, 'render', id + '.glb'), id, t)]) && run('compress', env.BLENDER_PY, ['-I', ...sh('compress_installed.py', t, id)])));
  if (ok) done++; }
console.log(`${done} of ${ids.length} map looks ${dry ? 'planned' : 'installed'}${done ? ' — restart the room (npm start / the app) so players fetch them' : ''}`);
if (done) console.log('Each map\'s own fog (GD 1.1) is read with its other look settings: node tools/import-cs2-look.mjs --cs2 ' + JSON.stringify(H) + ' --assets <assets dir> (all maps at once — it rewrites look.json)');
process.exit(done === ids.length ? 0 : 1);
