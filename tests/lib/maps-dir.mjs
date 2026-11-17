// Where this computer's converted CS2 maps are, for the tests that measure grenades on the real maps (v53 LINEUPS,
// phase A): the repo's user-maps/ (git-ignored; tools/import-* fill it, or a link to another folder), else $GD_MAPS
// (any folder of <id>.bsp), else $GD_MAPS_DIR (the folder lan/server.mjs is pointed at), else the desktop app's data folder's maps/ (where the app's own CS2 import puts them —
// ~/Library/Application Support/Global Defensive/maps, %APPDATA%\Global Defensive\maps, ~/.config/Global Defensive/maps:
// lan/room.mjs gdAppDir's folders). The old tests read user-maps/ only, which a player who imported through the app does
// not have: they all SKIPPED quietly and the real maps were never measured. Now a test that finds none says so loudly.
//   mapsDir()        the first of those folders holding at least one converted CS2 map (a CS2M <id>.bsp), or null — an
//                    empty or half-filled user-maps/ (or a dead link) does not hide $GD_MAPS or the app's folder
//   mapFile(id)      { file, buf } for <dir>/<id>.bsp when it is a CS2M file, else null
//   skipLoud(what)   prints a SKIP line that cannot be missed in a test run
import { existsSync, readFileSync, statSync, readdirSync, openSync, readSync, closeSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const isDir = d => { try { return statSync(d).isDirectory(); } catch { return false; } };
// (a folder with a CS2M map in it: the 4-byte magic only, not the whole 20–60 MB file)
const isCs2m = f => { let fd; try { fd = openSync(f, 'r'); const b = Buffer.alloc(4); return readSync(fd, b, 0, 4, 0) === 4 && b.toString() === 'CS2M'; } catch { return false; } finally { if (fd !== undefined) closeSync(fd); } };
const hasMaps = d => { if (!isDir(d)) return false; try { return readdirSync(d).some(f => /\.bsp$/i.test(f) && isCs2m(path.join(d, f))); } catch { return false; } };
export function appMapsDir() { const h = os.homedir(), N = 'Global Defensive';
  const app = process.env.GD_APP_DIR ? path.resolve(process.env.GD_APP_DIR) : process.platform === 'darwin' ? path.join(h, 'Library', 'Application Support', N) : process.platform === 'win32' ? path.join(process.env.APPDATA || path.join(h, 'AppData', 'Roaming'), N) : path.join(process.env.XDG_CONFIG_HOME || path.join(h, '.config'), N);
  return path.join(app, 'maps'); }
export function mapsDirs() { return [path.join(repo, 'user-maps'), process.env.GD_MAPS ? path.resolve(process.env.GD_MAPS) : null, process.env.GD_MAPS_DIR ? path.resolve(process.env.GD_MAPS_DIR) : null, appMapsDir()].filter(Boolean); }
let found;
export function mapsDir() { if (found !== undefined) return found; if (process.env.GD_MAPS === 'off') return found = null; found = mapsDirs().find(hasMaps) || null; return found; }
export function mapFile(id) { const d = mapsDir(); if (!d) return null; const file = path.join(d, id + '.bsp'); if (!existsSync(file)) return null; const buf = readFileSync(file); return buf.subarray(0, 4).toString() === 'CS2M' ? { file, buf } : null; }
export function skipLoud(what) { console.log('\n  ********************************************************************************\n  SKIP ' + what + '\n  no converted CS2 maps found in: ' + mapsDirs().join(' | ') + '\n  (GD_MAPS=<folder of <id>.bsp> points the tests at them)\n  ********************************************************************************\n'); }
