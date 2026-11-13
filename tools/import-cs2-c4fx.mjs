#!/usr/bin/env node
// Imports Counter-Strike 2's own C4 explosion-wave picture from THIS computer's CS2 install into the game's git-ignored
// user assets (b9): materials/particle/warp5_explosion.vtex — the warp (normal) map of the refraction sprite
// particles/explosions_fx/explosion_c4_distort01d_1k.vpcf, the expanding wave of CS2's new C4 explosion. dist/gd-c4-wave-pass.js
// bends the picture through it (without it: its own procedural ring of the same dome shape).
// Also writes c4fx.json: what came from where, and the wave particle's numbers as read from the .vpcf (radius scale and
// InterpolateRadius, lifespan, refraction, colour, alpha) — so a CS2 update that changes them shows up here — and lists the
// picture in manifest.json (models.c4fx: { warp }). Valve's files stay on this computer: the assets folder is outside the
// repo / git-ignored; this tool holds only logic (tests/no-valve-data.mjs).
// Back-up rule (as the other importers): the current c4fx/ and manifest.json are copied to <cs2>/backup/c4fx-YYYYMMDD-HHMM/
// (the 2 newest kept) before anything changes; the new folder is built beside and swapped in.
//   node tools/import-cs2-c4fx.mjs [--dry-run] [--force]
//     --cs2 <dir>      the CS2 extract (default ~/CS2-extract: game/game/csgo/pak01_dir.vpk, tools/s2v/Source2Viewer-CLI)
//     --assets <dir>   the game's user assets (default: ~/Library/Application Support/Global Defensive/assets when it
//                      exists, else <repo>/user-assets)
//     --work <dir>     cache: Source2Viewer exports (default ~/Library/Caches/infra-cs2-c4fx)
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, rmSync, renameSync, cpSync, copyFileSync } from 'node:fs';
import os from 'node:os'; import path from 'node:path'; import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url)), repo = path.join(here, '..');
const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; }, flag = k => argv.includes(k);
const home = os.homedir(), APP = path.join(home, 'Library', 'Application Support', 'Global Defensive', 'assets');
const CS2 = path.resolve(opt('--cs2', path.join(home, 'CS2-extract'))), ASSETS = path.resolve(opt('--assets', existsSync(APP) ? APP : path.join(repo, 'user-assets')));
const WORK = path.resolve(opt('--work', process.platform === 'darwin' ? path.join(home, 'Library', 'Caches', 'infra-cs2-c4fx') : path.join(home, '.cache', 'infra-cs2-c4fx')));
const DRY = flag('--dry-run'), FORCE = flag('--force');
const VPK = path.join(CS2, 'game', 'game', 'csgo', 'pak01_dir.vpk'), S2V = path.join(CS2, 'tools', 's2v', 'Source2Viewer-CLI');
export const WARP = 'materials/particle/warp5_explosion', WAVE_VPCF = 'particles/explosions_fx/explosion_c4_distort01d_1k.vpcf';
const die = s => { console.error(s); process.exit(1); };
// The wave particle's numbers out of its decompiled text (best effort: null where the text doesn't say).
export function waveNumbers(txt) { const num = re => { const m = txt.match(re); return m ? +m[1] : null; };
  const blk = (txt.split('C_OP_InterpolateRadius')[1] || '').slice(0, 400), sc = k => { const m = blk.match(new RegExp(k + '\\s*=\\s*([-\\d.]+)')); return m ? +m[1] : null; }, interp = blk ? [null, sc('m_flStartScale'), sc('m_flEndScale')] : null;
  return { radius: num(/m_flRadius\s*=\s*\[?\s*([-\d.]+)/) ?? num(/m_nInputMax[\s\S]{0,40}?m_flOutputMax\s*=\s*([-\d.]+)/), interpolateRadius: interp && interp[1] !== null ? [interp[1], interp[2]] : null,
    lifespan: num(/m_flLifetimeMin\s*=\s*([-\d.]+)/) ?? num(/m_flLifespan\s*=\s*([-\d.]+)/), refract: num(/m_flRefractAmount\s*=\s*([-\d.]+)/), alpha: num(/m_flAlphaScale\s*=\s*([-\d.]+)/) ?? num(/m_nAlpha\s*=\s*([-\d.]+)/) };
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
function main() {
  if (DRY) { console.log('would export', WARP + '.vtex_c', '→', path.join(ASSETS, 'c4fx', 'warp5_explosion.png'), '+ c4fx.json, and models.c4fx in manifest.json'); process.exit(0); }
  for (const [what, p] of [['CS2 install (pak01_dir.vpk)', VPK], ['Source2Viewer-CLI', S2V]]) if (!existsSync(p)) die(`No ${what} at ${p} (--cs2 <dir>)`);
  const manP = path.join(ASSETS, 'manifest.json'); if (!existsSync(manP)) die('no ' + manP + ' (import the CS2 models first: tools/import-cs2-models.mjs)');
  const s2v = (args, o = {}) => execFileSync('nice', ['-n', '10', S2V, '-i', VPK, ...args], { maxBuffer: 64 << 20, encoding: 'utf8', ...o });
  let s2vVersion = '?'; try { s2vVersion = (execFileSync(S2V, ['--version'], { encoding: 'utf8' }).match(/Version:\s*([\d.]+)/) || [])[1] || '?'; } catch {}
  const TEX = path.join(WORK, 'tex'), png = path.join(TEX, WARP + '.png'); mkdirSync(TEX, { recursive: true });
  if (FORCE || !existsSync(png)) { console.log('exporting', WARP); try { s2v(['-f', WARP + '.vtex_c', '-o', TEX, '-d'], { stdio: ['ignore', 'ignore', 'pipe'] }); } catch (e) { die('Source 2 Viewer could not export ' + WARP + ': ' + (e.stderr || e.message)); } }
  if (!existsSync(png)) die('missing ' + png);
  let wave = null; try { wave = waveNumbers(s2v(['-f', WAVE_VPCF + '_c', '-b', 'DATA'], { stdio: ['ignore', 'pipe', 'ignore'] })); } catch { wave = null; }
  const stamp = (() => { const d = new Date(), p = v => String(v).padStart(2, '0'); return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`; })();
  const backups = path.join(CS2, 'backup'), bak = path.join(backups, 'c4fx-' + stamp); mkdirSync(bak, { recursive: true });
  cpSync(manP, path.join(bak, 'manifest.json')); if (existsSync(path.join(ASSETS, 'c4fx'))) cpSync(path.join(ASSETS, 'c4fx'), path.join(bak, 'c4fx'), { recursive: true });
  for (const old of readdirSync(backups).filter(n => /^c4fx-\d{8}-\d{4}$/.test(n)).sort().reverse().slice(2)) rmSync(path.join(backups, old), { recursive: true, force: true });
  const NEW = path.join(ASSETS, 'c4fx.new'), DST = path.join(ASSETS, 'c4fx'); rmSync(NEW, { recursive: true, force: true }); mkdirSync(NEW, { recursive: true });
  copyFileSync(png, path.join(NEW, 'warp5_explosion.png'));
  writeFileSync(path.join(NEW, 'c4fx.json'), JSON.stringify({ version: 1, made: new Date().toISOString(), s2v: s2vVersion, warp: { file: WARP + '.vtex', png: 'warp5_explosion.png' }, wave: { file: WAVE_VPCF, read: wave } }, null, 1));
  rmSync(DST, { recursive: true, force: true }); renameSync(NEW, DST);
  const man = JSON.parse(readFileSync(manP, 'utf8')); man.models ??= {}; man.models.c4fx = { warp: 'c4fx/warp5_explosion.png', from: 'CS2 (this computer): ' + WARP };
  man.hash = (Date.now().toString(36) + Math.random().toString(36).slice(2, 6)).slice(0, 12);
  const tmp = manP + '.c4fx-tmp'; writeFileSync(tmp, JSON.stringify(man, null, 1)); renameSync(tmp, manP);
  console.log(`→ ${DST}: warp5_explosion.png, c4fx.json · manifest models.c4fx · backup ${bak}`); console.log('wave particle as read:', JSON.stringify(wave));
}
