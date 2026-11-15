#!/usr/bin/env node
// CS2's own map pictures for the start screen's background (b12 menu step), from the host's Counter-Strike 2 install into
// user-assets/icons/menu/ (or, without a user-assets folder in this checkout, the desktop app's assets folder) — Valve's
// files, local only, never committed (user-assets/ is git-ignored; tests/no-valve-data.mjs). The start screen reads them
// through one menu.json (dist/gd-menu-art.js); without them it draws GD's own dark gradient.
// What it takes: panorama/images/map_icons/screenshots/1080p/de_<map>_png.vtex_c — the picture CS2's own play menu shows
// for each map (FILES: pak01_dir.vpk) — for every GD Defuse map (dust2, mirage, inferno, nuke, cache, anubis, ancient,
// overpass); a map missing from this install is listed and skipped. Each 1920×1080 PNG is written as a JPEG (1600 px wide,
// ~0.3 MB) with macOS sips when it is there, else kept as the PNG.
//   node tools/import-cs2-menu-art.mjs [--cs2 <dir>] [--out <dir>]
//     --cs2 <dir>   the CS2 extract (default ~/CS2-extract: game/game/csgo/pak01_dir.vpk, tools/s2v)
//     --out <dir>   where to install (default user-assets/icons/menu, else the app's assets/icons/menu). An existing
//                   folder is moved to <out>.bak-<stamp> first — nothing is overwritten.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const MENU_MAPS = Object.freeze(['dust2', 'mirage', 'inferno', 'nuke', 'cache', 'anubis', 'ancient', 'overpass']);
export const vpkPath = id => `panorama/images/map_icons/screenshots/1080p/de_${id}_png.vtex_c`;
export function defaultOut(root) {
  if (existsSync(path.join(root, 'user-assets'))) return path.join(root, 'user-assets', 'icons', 'menu');
  const h = os.homedir(), N = 'Global Defensive', app = process.env.GD_APP_DIR ? path.resolve(process.env.GD_APP_DIR) : process.platform === 'darwin' ? path.join(h, 'Library', 'Application Support', N) : process.platform === 'win32' ? path.join(process.env.APPDATA || path.join(h, 'AppData', 'Roaming'), N) : path.join(process.env.XDG_CONFIG_HOME || path.join(h, '.config'), N);
  return path.join(app, 'assets', 'icons', 'menu');
}

function main() {
  const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
  const CS2 = path.resolve(arg('--cs2', path.join(os.homedir(), 'CS2-extract'))), OUT = path.resolve(arg('--out', defaultOut(ROOT)));
  const VPK = path.join(CS2, 'game', 'game', 'csgo', 'pak01_dir.vpk'), S2V = path.join(CS2, 'tools', 's2v', 'Source2Viewer-CLI');
  for (const [what, p] of [['CS2 install (pak01_dir.vpk)', VPK], ['Source2Viewer-CLI', S2V]]) if (!existsSync(p)) { console.error(`No ${what} at ${p} (--cs2 <dir>)`); process.exit(1); }
  console.log('Installing into ' + OUT);
  const tmp = mkdtempSync(path.join(os.tmpdir(), 'gd-menuart-'));
  try {
    execFileSync(S2V, ['-i', VPK, '-f', MENU_MAPS.map(vpkPath).join(','), '-d', '-o', tmp], { stdio: ['ignore', 'ignore', 'inherit'], maxBuffer: 64 << 20 });
    const sips = process.platform === 'darwin' && existsSync('/usr/bin/sips'), files = [], maps = {}, missing = [];
    for (const id of MENU_MAPS) {
      const png = path.join(tmp, vpkPath(id).replace(/_png\.vtex_c$/, '_png.png')); if (!existsSync(png)) { missing.push(id); continue; }
      let src = png, name = id + '.png';
      if (sips) { const jpg = path.join(tmp, id + '.jpg'); try { execFileSync('/usr/bin/sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '72', '--resampleWidth', '1600', png, '--out', jpg], { stdio: 'ignore' }); src = jpg; name = id + '.jpg'; } catch {} }
      files.push([name, src]); maps[id] = name;
    }
    if (missing.length) console.log('Not in this install (the start screen draws ours for them): ' + missing.join(', '));
    if (!files.length) throw Error('None of the map pictures are in this CS2 install');
    if (existsSync(OUT) && readdirSync(OUT).length) { const bak = `${OUT}.bak-${new Date().toISOString().replace(/\D/g, '').slice(0, 12)}`; renameSync(OUT, bak); console.log('Backed up the old folder to ' + bak); }
    mkdirSync(OUT, { recursive: true }); const h = createHash('sha1');
    for (const [rel, src] of files) { const b = readFileSync(src); h.update(rel).update(b); writeFileSync(path.join(OUT, rel), b, { flag: 'wx' }); }
    writeFileSync(path.join(OUT, 'menu.json'), JSON.stringify({ hash: h.digest('hex').slice(0, 12), maps }, null, 1) + '\n', { flag: 'wx' });
    console.log(`${files.length} map pictures (${Object.keys(maps).join(', ')}) -> ${OUT}`);
  } finally { rmSync(tmp, { recursive: true, force: true }); }
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
