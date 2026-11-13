// Nothing derived from Valve's files may be committed: no imported assets (user-assets/, user-maps/, skins/), no
// Source 2 files (.vpk, .vtex, .vmat, .vcompmat), no copies of items_game.txt / csgo_english.txt, and no paint-kit
// colour tables or wear ranges pasted into code (the CS2 finishes importer reads them from the user's own install at
// run time; tools/cs2-skins holds only identifiers and logic). Checks the files git tracks plus the untracked files
// that are not ignored (what the next commit could add). Guards the obvious cases only.
import { execFileSync } from 'node:child_process'; import { readFileSync, statSync } from 'node:fs';
import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let files;
try { files = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd: root, encoding: 'utf8', maxBuffer: 64 << 20 }).split('\0').filter(Boolean); }
catch { console.log('SKIP: no-valve-data · not a git checkout'); process.exit(0); }
// (user-assets / user-maps may be local SYMLINKS to a checkout's folders: git lists a symlink as the bare name, no slash)
const bad = [], PATHS = [[/(^|\/)user-assets\//, 'imported assets folder'], [/(^|\/)user-maps\//, 'imported maps folder'], [/^user-(assets|maps)$/, 'imported assets / maps symlink'], [/(^|\/)skins(\.new|\.bak-[^/]*)?\/.*\.(jpe?g|png|webp)$/i, 'baked finish'],
  [/(^|\/)skins\.json$/, 'finishes manifest'], [/\.(vpk|vtex(_c)?|vmat(_c)?|vcompmat(_c)?|vmdl(_c)?)$/i, 'Source 2 file'], [/(^|\/)(items_game|csgo_english)[^/]*\.txt$/i, 'CS2 game text'], [/\.(npz|pyc)$/i, 'tool cache'],
  [/\.uifont$/i, 'CS2 font package'], [/(^|\/)stratum2[^/]*\.(ttf|otf)(\.bin)?$/i, 'CS2 font'], [/(^|\/)buymenu\.json$/i, 'CS2 buy-menu import']];   // (b8: tools/import-cs2-buymenu.mjs output)
for (const f of files) for (const [re, what] of PATHS) if (re.test(f)) bad.push(`${f}: ${what}`);
// The CS2 map-look pipeline (tools/maps/cs2-look/, run by tools/import-cs2-maplook.mjs) is code beside the Valve files
// it reads and writes in the work folder: only scripts and small hand-fitted numbers (sun_fit.json, exposure_fit.json)
// belong here — never a dump, a converted look, a light map, a sky or a LUT. The folder is scanned like everything else
// (and must be: a checkout that has it on disk lists it).
// (GD 1.5 mapfix3: and the Node scripts the pipeline runs, by name: seam_simplify.mjs — convert_world.py SIMP=seam.)
const LOOK = 'tools/maps/cs2-look/', lookFiles = files.filter(f => f.startsWith(LOOK)), LOOK_JS = new Set(['seam_simplify.mjs']);
try { if (statSync(path.join(root, LOOK)).isDirectory() && !lookFiles.length) bad.push(`${LOOK}: on disk but not scanned (ignored?)`); } catch {}
for (const f of lookFiles) { let size = 0; try { size = statSync(path.join(root, f)).size; } catch {}
  if (!/\.(py|sh|json|md)$/i.test(f) && !LOOK_JS.has(f.slice(LOOK.length))) bad.push(`${f}: not a script in the map-look pipeline folder`);
  else if (/\.json$/i.test(f) && size > 16 << 10) bad.push(`${f}: a large data file in the map-look pipeline folder`); }
// Text content: vmat colour tables (g_vColor0 = [0.86, …]), items_game paint-kit blocks, wear ranges with numbers.
const TEXT = /\.(m?js|cjs|py|json|txt|md|html|css|swift|sh)$/i, CONTENT = [
  [/g_vColor\d["'\s]*[:=]\s*[[(]\s*-?\d*\.\d+/, 'vmat colour table'], [/"paint_kits"\s*\{/, 'items_game paint kits'], [/"wear_remap_(min|max)"\s*"[\d.]+"/, 'items_game wear range'],
  [/"description_tag"\s*"#PaintKit_/, 'items_game paint kit'], [/"PaintKit_[A-Za-z0-9_]+_Tag"\s*"/, 'csgo_english finish names']];
for (const f of files) {
  if (!TEXT.test(f) || /^tests\/no-valve-data\.mjs$/.test(f)) continue;
  let s; try { if (statSync(path.join(root, f)).size > 4 << 20) continue; s = readFileSync(path.join(root, f), 'utf8'); } catch { continue; }
  for (const [re, what] of CONTENT) if (re.test(s)) bad.push(`${f}: ${what}`);
}
if (bad.length) { console.error('Valve data in the repo:\n  ' + bad.slice(0, 40).join('\n  ')); process.exit(1); }
console.log(`PASS: no-valve-data · ${files.length} files (${lookFiles.length} in ${LOOK}: scripts only): no imported assets, Source 2 files, game text or paint-kit tables`);
