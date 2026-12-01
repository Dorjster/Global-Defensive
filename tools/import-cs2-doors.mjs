#!/usr/bin/env node
// 1.9.4 breakable doors: imports CS2's damage models of its breakable doors (Nuke's metal_door_001_br, Overpass's
// metal_door_112, Inferno's break_wooden_door_01 — their models' door_options damage1 … damage4) from THIS computer's
// CS2 install into the game's user assets (never shipped): doors/<model>_<stage>.glb, each stage's meshes only (no
// materials or pictures — the game draws them with the door's own material from the map's look, dist/gd-door-look.js),
// as Source 2 Viewer exports them (the model's own frame, as the door's mesh in the look), and models.doors in
// manifest.json: { <model>: { stages: [null, 'doors/<model>_1.glb', … 4] } }. Without it the game keeps drawing the whole
// door at every stage (its holes are there for bullets all the same: dist/cs-maps/cs2-door-holes.js).
//   node tools/import-cs2-doors.mjs [--dry-run] [--cs2 <dir>] [--assets <dir>]
//     --cs2 <dir>      the CS2 extract (default ~/CS2-extract: game/game/csgo/pak01_dir.vpk, tools/s2v/Source2Viewer-CLI)
//     --assets <dir>   the game's user assets (default: ~/Library/Application Support/Global Defensive/assets when it
//                      exists, else <repo>/user-assets)
// BACK-UP RULE (as the other importers): manifest.json and an existing doors/ are copied to <cs2>/backup/doors-<stamp>/
// first (the 2 newest kept); the manifest is read again right before it is written, through a temp file.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, rmSync, renameSync, cpSync, statSync } from 'node:fs';
import os from 'node:os'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const repo = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; }, DRY = argv.includes('--dry-run');
const home = os.homedir(), APP = path.join(home, 'Library', 'Application Support', 'Global Defensive', 'assets');
const CS2 = path.resolve(opt('--cs2', path.join(home, 'CS2-extract'))), ASSETS = path.resolve(opt('--assets', existsSync(APP) ? APP : path.join(repo, 'user-assets')));
const G = path.join(CS2, 'game', 'game', 'csgo'), VPK = path.join(G, 'pak01_dir.vpk'), S2V = path.join(CS2, 'tools', 's2v', 'Source2Viewer-CLI');
const die = s => { console.error(s); process.exit(1); };
export const DOOR_MODELS = ['models/props/de_nuke/hr_nuke/metal_door_001/metal_door_001_br', 'models/props_downtown/metal_door_112', 'models/breakable_props/break_wooden_door_01/break_wooden_door_01'];
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
function main() {
  for (const [what, p] of [['CS2 install (pak01_dir.vpk)', VPK], ['Source2Viewer-CLI', S2V]]) if (!existsSync(p)) die(`No ${what} at ${p} (--cs2 <dir>)`);
  const manP = path.join(ASSETS, 'manifest.json'); if (!existsSync(manP)) die('no ' + manP + ' (import the CS2 models first: tools/import-cs2-models.mjs)');
  const plan = DOOR_MODELS.map(m => { const t = execFileSync(S2V, ['-i', VPK, '-f', m + '.vmdl_c', '-b', 'DATA'], { encoding: 'utf8', maxBuffer: 64 << 20, stdio: ['ignore', 'pipe', 'ignore'] });
    const st = [...t.matchAll(/damage\d = "([^"]+)"/g)].map(q => 'models/' + q[1].replace(/\\+/g, '/').toLowerCase()); if (st.length !== 4) die(m + ': expected 4 damage models, found ' + st.length); return { model: path.basename(m), stages: st }; });
  if (DRY) { for (const p of plan) console.log(p.model + ': ' + p.stages.join(', ') + ' → ' + path.join(ASSETS, 'doors', p.model + '_<1-4>.glb')); process.exit(0); }
  const NEW = path.join(ASSETS, 'doors.new'), DST = path.join(ASSETS, 'doors'); rmSync(NEW, { recursive: true, force: true }); mkdirSync(NEW, { recursive: true });
  const out = {};
  for (const p of plan) { out[p.model] = { stages: [null] };
    p.stages.forEach((s, i) => { const k = i + 1, f = path.join(NEW, p.model + '_' + k + '.glb');
      execFileSync('nice', ['-n', '10', S2V, '-i', VPK, '--game', path.join(G, 'gameinfo.gi'), '-f', s + '.vmdl_c', '-o', f, '-d', '--gltf_export_format', 'glb'], { stdio: 'ignore' });
      for (const n of readdirSync(NEW)) if (n.startsWith(p.model + '_' + k) && n !== path.basename(f)) rmSync(path.join(NEW, n), { force: true });   // (its collision export: not needed)
      if (!existsSync(f) || statSync(f).size < 200) die('Source 2 Viewer exported nothing for ' + s); out[p.model].stages.push('doors/' + path.basename(f)); });
    console.log(p.model + ': ' + out[p.model].stages.slice(1).join(', ')); }
  writeFileSync(path.join(NEW, 'doors.json'), JSON.stringify({ version: 1, made: new Date().toISOString(), models: plan }, null, 1));
  const stamp = (() => { const d = new Date(), q = v => String(v).padStart(2, '0'); return `${d.getFullYear()}${q(d.getMonth() + 1)}${q(d.getDate())}-${q(d.getHours())}${q(d.getMinutes())}`; })();
  const backups = path.join(CS2, 'backup'), bak = path.join(backups, 'doors-' + stamp); mkdirSync(bak, { recursive: true });
  cpSync(manP, path.join(bak, 'manifest.json')); if (existsSync(DST)) cpSync(DST, path.join(bak, 'doors'), { recursive: true });
  for (const old of readdirSync(backups).filter(n => /^doors-\d{8}-\d{4}$/.test(n)).sort().reverse().slice(2)) rmSync(path.join(backups, old), { recursive: true, force: true });
  rmSync(DST, { recursive: true, force: true }); renameSync(NEW, DST);
  const man = JSON.parse(readFileSync(manP, 'utf8')); man.models ??= {}; man.models.doors = out;
  // (the manifest's hash stays: only new files are added, at paths no page has cached — a new hash would have every
  // browser fetch every imported file again, the maps' looks too)
  const tmp = manP + '.doors-tmp'; writeFileSync(tmp, JSON.stringify(man, null, 1)); renameSync(tmp, manP);
  console.log('→ ' + DST + ' · manifest models.doors · backup ' + bak); }
