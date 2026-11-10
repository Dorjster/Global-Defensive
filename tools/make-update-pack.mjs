// An update pack: only the asset files that changed since a date, for computers that already have the earlier pack.
//   node tools/make-update-pack.mjs --since <date> [--assets <dir>] [--maps <dir>] [--out <zip>] [--label 1.1.0]
//     --since   ISO date or time (e.g. 2026-11-10T23:00); files modified after it go in. Required.
//     --assets  default: the desktop app's assets folder (~/Library/Application Support/Global Defensive/assets)
//     --maps    default: the desktop app's maps folder; changed .bsp files go in as maps/<id>.bsp
//     --out     default: ~/Desktop/Global Defensive <label> Update.zip
// The pack is an ordinary asset pack (infra-pack.json + assets/… + maps/…): Settings → Models and maps → Import asset
// pack installs it file by file over what is there (lan/room.mjs installPack), so files it leaves out stay as they are.
// assets/manifest.json always goes in, so the manifest matches the new files. Skins, gloves and importer back-ups are
// never packed (the rule in asset-pack-files.mjs). The pack holds your own imported files: keep it to your own computers.
import { existsSync, statSync, readdirSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { writeZipFile } from '../lan/zip.mjs'; import { packFiles } from './asset-pack-files.mjs';

const argv = process.argv.slice(2), opt = k => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : null; };
const APP = process.platform === 'darwin' ? path.join(os.homedir(), 'Library', 'Application Support', 'Global Defensive')
  : process.platform === 'win32' ? path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), 'Global Defensive')
  : path.join(os.homedir(), '.config', 'Global Defensive');
const since = opt('--since'), label = opt('--label') || '1.1.0';
const assets = path.resolve(opt('--assets') || path.join(APP, 'assets')), maps = path.resolve(opt('--maps') || path.join(APP, 'maps'));
const out = path.resolve(opt('--out') || path.join(os.homedir(), 'Desktop', `Global Defensive ${label} Update.zip`));
const cut = since ? Date.parse(since) : NaN;
if (!Number.isFinite(cut)) { console.error('usage: node tools/make-update-pack.mjs --since <date, e.g. 2026-11-10T23:00> [--assets dir] [--maps dir] [--out zip] [--label 1.1.0]'); process.exit(2); }
if (!existsSync(path.join(assets, 'manifest.json'))) { console.error(`no manifest.json in ${assets}`); process.exit(1); }

// The file types a room's pack import accepts (lan/room.mjs ASSET_MIME); anything else it would skip anyway.
const OK = /\.(bin|jpg|png|glb|json|ogg|svg|webp)$/i, rel = f => path.relative(assets, f).split(path.sep).join('/');
const changed = packFiles(assets).filter(f => OK.test(f) && !rel(f).split('/').some(s => s.startsWith('.')) && (rel(f) === 'manifest.json' || statSync(f).mtimeMs > cut));
const bsps = existsSync(maps) ? readdirSync(maps).filter(f => /^[a-z0-9]+\.bsp$/.test(f) && statSync(path.join(maps, f)).mtimeMs > cut) : [];
const info = { version: 1, made: new Date().toISOString(), update: label, since: new Date(cut).toISOString(), files: changed.length, maps: bsps.map(f => f.replace(/\.bsp$/, '')) };
const entries = [{ name: 'infra-pack.json', data: Buffer.from(JSON.stringify(info, null, 1)) },
  ...changed.map(f => ({ name: 'assets/' + rel(f), file: f })), ...bsps.map(f => ({ name: 'maps/' + f, file: path.join(maps, f) }))];
if (argv.includes('--list')) { for (const e of entries.slice(1)) console.log(e.name); process.exit(0); }
writeZipFile(out, entries);
const mb = n => (n / 1048576).toFixed(0) + ' MB', top = new Map();
for (const f of changed) { const k = rel(f).split('/').slice(0, 2).join('/'); top.set(k, (top.get(k) || 0) + 1); }
console.log(`→ ${out} (${mb(statSync(out).size)}): ${changed.length} asset files, ${bsps.length} map files changed since ${info.since}`);
for (const [k, n] of [...top].sort((a, b) => b[1] - a[1])) console.log(`   ${String(n).padStart(5)}  ${k}`);
console.log('On the other computer (with the earlier pack already imported): Settings → Models and maps → Import asset pack.');
