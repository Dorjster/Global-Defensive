#!/usr/bin/env node
// Imports Counter-Strike 2's own knife slash marks from THIS computer's CS2 install into the game's git-ignored user
// assets (b12 knife): the decal group a knife leaves on the world — ManhackCut in scripts/decalgroups.vdata (Source's
// DMG_SLASH decal) → materials/decals/manhackcut.vmat, manhackcut2.vmat, manhackcut3.vmat → their colour pictures
// materials/decals/knife_scuff/knife_scuff_1_color / knife_scuff_2_color (.vtex). dist/gd-knife-fx-view.js draws them
// (without them: its own drawn streaks of the same layout).
// Also writes knifefx.json: what came from where and every material's numbers as read (DecalWorldWidth / Height, size and
// height variance, probability) — tests/gd-knife-fx.mjs checks gd-knife-fx.js CUT against it — and lists the pictures in
// manifest.json (models.knifefx: { scuffs: [1, 2] }). The knife's CS2 sounds (Weapon_Knife.HitWall / Hit / Stab / Slash and the
// surfaces' impacts) come with tools/import-cs2-sounds.mjs (gd-sounds.js knife.* / impact.*).
// Valve's files stay on this computer: the assets folder is outside the repo / git-ignored; this tool holds only logic
// (tests/no-valve-data.mjs). Back-up rule (as the other importers): the current knifefx/ and manifest.json are copied to
// <cs2>/backup/knifefx-YYYYMMDD-HHMM/ (the 2 newest kept) before anything changes; the new folder is built beside and swapped in.
//   node tools/import-cs2-knifefx.mjs [--dry-run] [--force]
//     --cs2 <dir>      the CS2 extract (default ~/CS2-extract: game/game/csgo/pak01_dir.vpk, tools/s2v/Source2Viewer-CLI)
//     --assets <dir>   the game's user assets (default: ~/Library/Application Support/Global Defensive/assets when it
//                      exists, else <repo>/user-assets)
//     --work <dir>     cache: Source2Viewer exports (default ~/Library/Caches/infra-cs2-knifefx)
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, rmSync, renameSync, cpSync, copyFileSync, statSync } from 'node:fs';
import os from 'node:os'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { readPng, writePng } from './cs2-blood/png.mjs';   // (b13 knifedecal: the normal maps' alpha set opaque — a canvas would premultiply it into the RGB)

const here = path.dirname(fileURLToPath(import.meta.url)), repo = path.join(here, '..');
const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; }, flag = k => argv.includes(k);
const home = os.homedir(), APP = path.join(home, 'Library', 'Application Support', 'Global Defensive', 'assets');
const CS2 = path.resolve(opt('--cs2', path.join(home, 'CS2-extract'))), ASSETS = path.resolve(opt('--assets', existsSync(APP) ? APP : path.join(repo, 'user-assets')));
const WORK = path.resolve(opt('--work', process.platform === 'darwin' ? path.join(home, 'Library', 'Caches', 'infra-cs2-knifefx') : path.join(home, '.cache', 'infra-cs2-knifefx')));
const DRY = flag('--dry-run'), FORCE = flag('--force');
const VPK = path.join(CS2, 'game', 'game', 'csgo', 'pak01_dir.vpk'), S2V = path.join(CS2, 'tools', 's2v', 'Source2Viewer-CLI');
export const GROUP = 'ManhackCut', DECALGROUPS = 'scripts/decalgroups.vdata';
const die = s => { console.error(s); process.exit(1); };

// The group's materials out of decalgroups.vdata's text: [{ vmat, p }].
export function groupMaterials(txt, group = GROUP) {
  const i = txt.search(new RegExp('\\b' + group + '\\s*=')); if (i < 0) return [];
  const body = txt.slice(i, i + 2000), end = body.search(/\n\t\}/); const blk = end > 0 ? body.slice(0, end) : body, out = [];
  for (const m of blk.matchAll(/m_hMaterial\s*=\s*resource:"([^"]+)"[\s\S]*?m_flProbability\s*=\s*([\d.]+)/g)) out.push({ vmat: m[1], p: +m[2] });
  return out; }
// A decompiled .vmat's colour picture (its compiled vtex) and decal numbers.
export function vmatNumbers(txt) { const str = k => { const m = txt.match(new RegExp('"' + k + '"\\s+"([^"]*)"')); return m ? m[1] : null; }, num = k => { const v = str(k); return v === null ? null : +v; };
  return { shader: str('shader'), color: str('g_tColor'), colorSrc: str('TextureColor'), normal: str('g_tNormal'), normalSrc: str('TextureNormal'), w: num('DecalWorldWidth'), h: num('DecalWorldHeight'), wVar: num('DecalSizeVariance'), hVar: num('DecalHeightVariance') }; }

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
function main() {
  if (DRY) { console.log('would read', DECALGROUPS, GROUP, '→ its materials\' colour pictures →', path.join(ASSETS, 'knifefx', 'knife_scuff_<n>.png'), '+ knifefx.json, and models.knifefx in manifest.json'); process.exit(0); }
  for (const [what, p] of [['CS2 install (pak01_dir.vpk)', VPK], ['Source2Viewer-CLI', S2V]]) if (!existsSync(p)) die(`No ${what} at ${p} (--cs2 <dir>)`);
  const manP = path.join(ASSETS, 'manifest.json'); if (!existsSync(manP)) die('no ' + manP + ' (import the CS2 models first: tools/import-cs2-models.mjs)');
  const s2v = (args, o = {}) => execFileSync('nice', ['-n', '10', S2V, '-i', VPK, ...args], { maxBuffer: 64 << 20, encoding: 'utf8', ...o });
  let s2vVersion = '?'; try { s2vVersion = (execFileSync(S2V, ['--version'], { encoding: 'utf8' }).match(/Version:\s*([\d.]+)/) || [])[1] || '?'; } catch {}
  const TXT = path.join(WORK, 'txt'), TEX = path.join(WORK, 'tex'); mkdirSync(TXT, { recursive: true }); mkdirSync(TEX, { recursive: true });
  const text = rel => { const f = path.join(TXT, rel); if (FORCE || !existsSync(f)) { try { s2v(['-f', rel + '_c', '-o', TXT, '-d'], { stdio: ['ignore', 'ignore', 'pipe'] }); } catch (e) { die('Source 2 Viewer could not decompile ' + rel + ': ' + (e.stderr || e.message)); } } if (!existsSync(f)) die('missing ' + f); return readFileSync(f, 'utf8'); };
  const mats = groupMaterials(text(DECALGROUPS)); if (!mats.length) die('no ' + GROUP + ' group in ' + DECALGROUPS);
  const read = mats.map(m => ({ ...m, ...vmatNumbers(text(m.vmat)) }));
  // each distinct colour picture once (manhackcut and manhackcut2 both draw knife_scuff_1 — two compiles of it: the first kept)
  const pics = []; for (const r of read) { const src = r.colorSrc || r.color; if (!r.color || pics.some(p => p.src === src)) continue; pics.push({ src, vtex: r.color, png: 'knife_scuff_' + (pics.length + 1) + '.png' }); }
  if (pics.length < 2) die('expected two scuff pictures, found ' + pics.length + ': ' + JSON.stringify(read));
  for (const p of pics) { const out = path.join(TEX, p.png); if (!FORCE && existsSync(out)) continue; const tmp = path.join(TEX, 'x-' + path.basename(p.png, '.png')); rmSync(tmp, { recursive: true, force: true }); mkdirSync(tmp, { recursive: true });
    console.log('exporting', p.vtex); try { s2v(['-f', p.vtex + '_c', '-o', tmp, '-d'], { stdio: ['ignore', 'ignore', 'pipe'] }); } catch (e) { die('Source 2 Viewer could not export ' + p.vtex + ': ' + (e.stderr || e.message)); }
    const found = []; const walk = d => { for (const n of readdirSync(d)) { const f = path.join(d, n); if (statSync(f).isDirectory()) walk(f); else if (/\.png$/i.test(n)) found.push(f); } }; walk(tmp);
    if (!found.length) die('no picture out of ' + p.vtex); copyFileSync(found[0], out); rmSync(tmp, { recursive: true, force: true }); }
  // b13 knifedecal: each colour picture's normal map (the vmat's g_tNormal: knife_scuff_<n>_normal — CS2's projected decal
  // shades the cut with it, F_NORMAL_MAP 1), RGB as exported (tangent space, flat = 126 126 254), alpha made 255.
  for (const p of pics) { const r = read.find(x => (x.colorSrc || x.color) === p.src); if (!r?.normal) die('no g_tNormal in the material of ' + p.src); p.normalVtex = r.normal; p.normalSrc = r.normalSrc; p.normalPng = path.basename(p.png, '.png') + '_normal.png';
    const out = path.join(TEX, p.normalPng); if (!FORCE && existsSync(out)) continue; const tmp = path.join(TEX, 'x-' + path.basename(p.normalPng, '.png')); rmSync(tmp, { recursive: true, force: true }); mkdirSync(tmp, { recursive: true });
    console.log('exporting', p.normalVtex); try { s2v(['-f', p.normalVtex + '_c', '-o', tmp, '-d'], { stdio: ['ignore', 'ignore', 'pipe'] }); } catch (e) { die('Source 2 Viewer could not export ' + p.normalVtex + ': ' + (e.stderr || e.message)); }
    const found = []; const walk = d => { for (const n of readdirSync(d)) { const f = path.join(d, n); if (statSync(f).isDirectory()) walk(f); else if (/\.png$/i.test(n)) found.push(f); } }; walk(tmp);
    if (!found.length) die('no picture out of ' + p.normalVtex); const im = readPng(readFileSync(found[0])); for (let i = 3; i < im.data.length; i += 4) im.data[i] = 255; writeFileSync(out, writePng(im)); rmSync(tmp, { recursive: true, force: true }); }
  const stamp = (() => { const d = new Date(), p = v => String(v).padStart(2, '0'); return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`; })();
  const backups = path.join(CS2, 'backup'), bak = path.join(backups, 'knifefx-' + stamp); mkdirSync(bak, { recursive: true });
  cpSync(manP, path.join(bak, 'manifest.json')); if (existsSync(path.join(ASSETS, 'knifefx'))) cpSync(path.join(ASSETS, 'knifefx'), path.join(bak, 'knifefx'), { recursive: true });
  for (const old of readdirSync(backups).filter(n => /^knifefx-\d{8}-\d{4}$/.test(n)).sort().reverse().slice(2)) rmSync(path.join(backups, old), { recursive: true, force: true });
  const NEW = path.join(ASSETS, 'knifefx.new'), DST = path.join(ASSETS, 'knifefx'); rmSync(NEW, { recursive: true, force: true }); mkdirSync(NEW, { recursive: true });
  for (const p of pics) { copyFileSync(path.join(TEX, p.png), path.join(NEW, p.png)); copyFileSync(path.join(TEX, p.normalPng), path.join(NEW, p.normalPng)); }
  writeFileSync(path.join(NEW, 'knifefx.json'), JSON.stringify({ version: 2, made: new Date().toISOString(), s2v: s2vVersion, group: GROUP, from: DECALGROUPS, materials: read, pictures: pics }, null, 1));
  rmSync(DST, { recursive: true, force: true }); renameSync(NEW, DST);
  // the manifest: read again right before writing (other importers may have written it meanwhile), written through a temp file
  const man = JSON.parse(readFileSync(manP, 'utf8')); man.models ??= {}; man.models.knifefx = { scuffs: pics.map(p => 'knifefx/' + p.png), normals: pics.map(p => 'knifefx/' + p.normalPng), json: 'knifefx/knifefx.json', from: 'CS2 (this computer): ' + DECALGROUPS + ' ' + GROUP };
  man.hash = (Date.now().toString(36) + Math.random().toString(36).slice(2, 6)).slice(0, 12);
  const tmp = manP + '.knifefx-tmp'; writeFileSync(tmp, JSON.stringify(man, null, 1)); renameSync(tmp, manP);
  console.log(`→ ${DST}: ${pics.map(p => p.png + ' + ' + p.normalPng).join(', ')}, knifefx.json · manifest models.knifefx · backup ${bak}`);
  for (const r of read) console.log(' ', r.vmat, 'p', r.p, 'w', r.w, 'h', r.h, 'var', r.wVar, r.hVar, r.color);
}
