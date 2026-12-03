#!/usr/bin/env node
// 1.9.4 breakable doors: imports CS2's damage models of its breakable doors (Nuke's metal_door_001_br, Overpass's
// metal_door_112, Inferno's break_wooden_door_01 — their models' door_options damage1 … damage4) from THIS computer's
// CS2 install into the game's user assets (never shipped): doors/<model>_<stage>.glb, each stage's meshes only (no
// materials or pictures — the game draws them with the door's own material from the map's look, dist/gd-door-look.js),
// as Source 2 Viewer exports them (the model's own frame, as the door's mesh in the look), and models.doors in
// manifest.json: { <model>: { stages: [null, 'doors/<model>_1.glb', … 4] } }. Without it the game keeps drawing the whole
// door at every stage (its holes are there for bullets all the same: dist/cs-maps/cs2-door-holes.js).
// 1.9.5 PAINT (the owner: "doors look like they have blurred shield fix that to normal door looking"): each of those
// models' materials also gets its paint — CS2's own pictures out of the pak (the material's g_tColor, g_tNormal,
// g_tAmbientOcclusion, g_tTintMask), baked as dist/gd-door-paint.js says: doors/<material>-paint.webp = colour × AO ×
// the normal map's relief, from the full-size pictures, 1024 wide at most, quality 92; doors/<material>-mask.webp = the
// tint mask (grey, 512 wide at most) when the material has one (F_TINT_MASK and a g_tTintMask that is a mask — Inferno's
// wooden door's "mask" picture is its height map, not used; a material without one is tinted whole, as CS2 does at
// g_flModelTintAmount 1). manifest.json: models.doors[model].paint = { <material>: { map, mask | null } } — the game
// (dist/gd-door-look.js paintDoor) draws the door with it; without it the whole-tint look stays. The pictures are
// written as .webp by Blender's Python (OpenImageIO), else as .png (bigger, drawn the same).
//   node tools/import-cs2-doors.mjs [--dry-run] [--cs2 <dir>] [--assets <dir>] [--python <Blender's python3>]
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
const PAINT_W = 1024, MASK_W = 512, QUALITY = 92;
function findPython() { const p = opt('--python'); if (p) return p; const R = '/Applications/Blender.app/Contents/Resources'; if (!existsSync(R)) return null;
  for (const v of readdirSync(R).filter(n => /^\d/.test(n)).sort().reverse()) { const bin = path.join(R, v, 'python', 'bin'); if (existsSync(bin)) { const py = readdirSync(bin).find(n => /^python3\.\d+$/.test(n)); if (py) return path.join(bin, py); } }
  return null; }
// A PNG as a .webp beside it (lossy at QUALITY), the PNG removed; false: no Python with OpenImageIO — the PNG stays.
const TO_WEBP = "import sys, OpenImageIO as oiio\nc = oiio.ImageSpec(); c.attribute('oiio:UnassociatedAlpha', 1); i = oiio.ImageInput.open(sys.argv[1], c); s = i.spec(); px = i.read_image(0, 0, 0, s.nchannels, 'uint8'); i.close()\nq = oiio.ImageSpec(s.width, s.height, s.nchannels, 'uint8'); q.attribute('Compression', 'webp:' + sys.argv[3]); q.attribute('oiio:UnassociatedAlpha', 1)\no = oiio.ImageOutput.create(sys.argv[2])\nassert o and o.open(sys.argv[2], q) and o.write_image(px) and o.close()\n";
function toWebp(py, png) { if (!py) return png; const out = png.replace(/\.png$/, '.webp'); try { execFileSync(py, ['-I', '-c', TO_WEBP, png, out, String(QUALITY)], { stdio: ['ignore', 'ignore', 'pipe'] }); if (!existsSync(out) || statSync(out).size < 100) throw Error('nothing written'); rmSync(png, { force: true }); return out; } catch (e) { console.warn('  (no .webp for ' + path.basename(png) + ': ' + String(e.stderr || e.message).trim().split('\n').pop() + ' — kept as .png)'); rmSync(out, { force: true }); return png; } }
// A model's materials and each one's pictures by shader slot (the compiled material's own text), defaults dropped.
const s2v = (f, block = 'DATA') => execFileSync(S2V, ['-i', VPK, '-f', f, '-b', block], { encoding: 'utf8', maxBuffer: 64 << 20, stdio: ['ignore', 'pipe', 'ignore'] });
function materialsOf(modelText) { const out = []; for (const v of new Set([...modelText.matchAll(/materials\/[\w\/.-]+\.vmat/g)].map(q => q[0]))) { let t; try { t = s2v(v + '_c'); } catch { continue; }
    const slot = {}; for (const q of t.matchAll(/m_name = "(g_t\w+)"\s+m_pValue = resource:"([^"]+\.vtex)"/g)) if (!/^materials\/default\//.test(q[2])) slot[q[1]] = q[2];
    const tintMask = /m_name = "F_TINT_MASK"\s+m_nValue = 1/.test(t); const cut = /m_name = "F_(ALPHA_TEST|TRANSLUCENT)"\s+m_nValue = 1/.test(t);
    out.push({ name: path.basename(v, '.vmat'), vmat: v, col: slot.g_tColor || slot.g_tColor1 || null, nrm: slot.g_tNormal || slot.g_tNormal1 || null, ao: slot.g_tAmbientOcclusion || null, mask: tintMask ? slot.g_tTintMask || null : null, alpha: cut }); }
  return out; }

export const DOOR_MODELS = ['models/props/de_nuke/hr_nuke/metal_door_001/metal_door_001_br', 'models/props_downtown/metal_door_112', 'models/breakable_props/break_wooden_door_01/break_wooden_door_01'];
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(e => die(e?.stack || String(e)));
async function main() {
  for (const [what, p] of [['CS2 install (pak01_dir.vpk)', VPK], ['Source2Viewer-CLI', S2V]]) if (!existsSync(p)) die(`No ${what} at ${p} (--cs2 <dir>)`);
  const manP = path.join(ASSETS, 'manifest.json'); if (!existsSync(manP)) die('no ' + manP + ' (import the CS2 models first: tools/import-cs2-models.mjs)');
  const plan = DOOR_MODELS.map(m => { const t = execFileSync(S2V, ['-i', VPK, '-f', m + '.vmdl_c', '-b', 'DATA'], { encoding: 'utf8', maxBuffer: 64 << 20, stdio: ['ignore', 'pipe', 'ignore'] });
    const st = [...t.matchAll(/damage\d = "([^"]+)"/g)].map(q => 'models/' + q[1].replace(/\\+/g, '/').toLowerCase()); if (st.length !== 4) die(m + ': expected 4 damage models, found ' + st.length); return { model: path.basename(m), stages: st, mats: materialsOf(t) }; });
  if (DRY) { for (const p of plan) { console.log(p.model + ': ' + p.stages.join(', ') + ' → ' + path.join(ASSETS, 'doors', p.model + '_<1-4>.glb')); for (const m of p.mats) console.log('  paint ' + m.name + ': colour ' + (m.col ? 'yes' : 'NONE') + ', normal ' + (m.nrm ? 'yes' : 'no') + ', AO ' + (m.ao ? 'yes' : 'no') + ', tint mask ' + (m.mask ? 'yes' : 'no (tinted whole)')); } process.exit(0); }
  const NEW = path.join(ASSETS, 'doors.new'), DST = path.join(ASSETS, 'doors'); rmSync(NEW, { recursive: true, force: true }); mkdirSync(NEW, { recursive: true });
  const out = {};
  for (const p of plan) { out[p.model] = { stages: [null] };
    p.stages.forEach((s, i) => { const k = i + 1, f = path.join(NEW, p.model + '_' + k + '.glb');
      execFileSync('nice', ['-n', '10', S2V, '-i', VPK, '--game', path.join(G, 'gameinfo.gi'), '-f', s + '.vmdl_c', '-o', f, '-d', '--gltf_export_format', 'glb'], { stdio: 'ignore' });
      for (const n of readdirSync(NEW)) if (n.startsWith(p.model + '_' + k) && n !== path.basename(f)) rmSync(path.join(NEW, n), { force: true });   // (its collision export: not needed)
      if (!existsSync(f) || statSync(f).size < 200) die('Source 2 Viewer exported nothing for ' + s); out[p.model].stages.push('doors/' + path.basename(f)); });
    console.log(p.model + ': ' + out[p.model].stages.slice(1).join(', ')); }
  await paints(plan, out, NEW);
  writeFileSync(path.join(NEW, 'doors.json'), JSON.stringify({ version: 2, made: new Date().toISOString(), models: plan }, null, 1));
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
// The doors' paints (1.9.5): each material's pictures out of the pak as PNGs (a throwaway folder in the new doors
// folder), baked (dist/gd-door-paint.js), written beside the damage models; out[model].paint filled. A material whose
// colour picture is missing gets none (the game keeps its whole tint) — said, never fatal: the damage models stand.
async function paints(plan, out, NEW) { const { readPNG, writePNG } = await import('./cs2-sleeves/png.mjs'), { bakePaint, greyOf, maskShare } = await import('../dist/gd-door-paint.js');
  const py = findPython(); if (!py) console.warn('(no Blender Python: the paints are written as .png — install Blender or pass --python for .webp)');
  const tmp = path.join(NEW, '.tex'), done = new Map();
  mkdirSync(tmp, { recursive: true });
  const png = v => { if (!v) return null; const f = path.join(tmp, path.basename(v, '.vtex') + '.png');   // (one file asked for: -o is the file Source 2 Viewer writes)
    try { execFileSync('nice', ['-n', '10', S2V, '-i', VPK, '-f', v + '_c', '-o', f, '-d'], { stdio: 'ignore' }); return readPNG(readFileSync(f)); } catch (e) { console.warn('  (' + v + ': ' + e.message + ')'); return null; } };
  for (const p of plan) for (const m of p.mats) { let e = done.get(m.name);
    if (e === undefined) { e = null; const col = png(m.col);
      if (!col) console.warn(p.model + ': no colour picture for ' + m.name + ' — no paint (the whole tint stays)');
      else { const nrm = png(m.nrm), ao = png(m.ao); let mask = png(m.mask); const share = mask ? maskShare(mask) : 0;
        if (mask && share < .6) { console.warn('  (' + m.name + ': its tint mask does not look like one — ' + (share * 100).toFixed(0) + ' % of it near black or white; tinted whole)'); mask = null; }
        const W = Math.min(PAINT_W, Math.max(col.w, nrm ? nrm.w : 0)), H = Math.round(W * col.h / col.w), px = bakePaint({ col, nrm, ao, W, H, alpha: m.alpha }); let alpha = false; for (let i = 3; i < px.length; i += 4) if (px[i] < 255) { alpha = true; break; }
        const f = path.join(NEW, m.name + '-paint.png'); writeFileSync(f, writePNG(W, H, px, alpha ? 4 : 3)); e = { map: 'doors/' + path.basename(toWebp(py, f)), mask: null };
        if (mask) { const mw = Math.min(MASK_W, mask.w), mh = Math.round(mw * mask.h / mask.w), g = greyOf(mask, mw, mh), rgba = new Uint8Array(mw * mh * 4); for (let i = 0; i < g.length; i++) { rgba[i * 4] = rgba[i * 4 + 1] = rgba[i * 4 + 2] = g[i]; rgba[i * 4 + 3] = 255; }
          const fm = path.join(NEW, m.name + '-mask.png'); writeFileSync(fm, writePNG(mw, mh, rgba, 3)); e.mask = 'doors/' + path.basename(toWebp(py, fm)); }
        console.log(p.model + ': paint ' + m.name + ' ' + W + '×' + H + (nrm ? ' relief' : '') + (ao ? ' AO' : '') + ' → ' + e.map + (e.mask ? ', ' + e.mask : ' (no tint mask: tinted whole)')); }
      done.set(m.name, e); }
    if (e) (out[p.model].paint ??= {})[m.name] = e; }
  rmSync(tmp, { recursive: true, force: true }); }
