#!/usr/bin/env node
// Checks Global Defensive's CS2 gun table (dist/weapons-data.js, the CS2 rows) against YOUR OWN CS2 install's
// scripts/weapons.vdata, read-only: it prints the mismatches and writes nothing into the repo (no Valve file, no number
// copied anywhere). Run it after a CS2 update, before touching a damage number by hand.
//   node tools/check-cs2-weapons.mjs              print mismatches only (exit 1 if any)
//   node tools/check-cs2-weapons.mjs --all        print every compared field
//   options: --vdata <file> (an already decompiled weapons.vdata), --cs2 <dir> (default ~/CS2-extract)
// Where it reads: <cs2>/export/reloads/deco/scripts/weapons.vdata (or the .dec.txt cache next to it), the decompile
// tools/import-cs2-reloads.mjs leaves behind; with neither present it decompiles scripts/weapons.vdata_c from
// <cs2>/game/game/csgo/pak01_dir.vpk with <cs2>/tools/s2v/Source2Viewer-CLI into that same cache (the user's extract
// folder, outside the repo), exactly as the reload importer does.
// Fields: m_nDamage (dmg), m_flArmorRatio (ar; the game's ap = ar/2), m_flRangeModifier (rmod), m_flRange (rng),
// m_flHeadshotMultiplier (hs), m_flPenetration (cpen), m_flCycleTime (cyc; [0] — cycAlt [1], the R8's fan),
// m_flDeployDuration (dep), m_nPrice (pr), m_nKillAward (ka), m_nNumBullets (the WEAPONS record's pellets).
import { existsSync, readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { GUNS } from './import-cs2-reloads.mjs';
import { WEAPONS, ZEUS } from '../dist/weapons-data.js';
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : d; };
const CS2DIR = arg('--cs2', join(homedir(), 'CS2-extract')), CACHE = join(CS2DIR, 'export', 'reloads');
function vdataText() {
  const own = arg('--vdata'); if (own) return readFileSync(own, 'utf8');
  for (const f of [join(CACHE, 'deco/scripts/weapons.vdata'), join(CACHE, 'scripts__weapons.vdata_c.dec.txt')]) if (existsSync(f) && readFileSync(f, 'utf8').length > 100) return readFileSync(f, 'utf8');
  const X = join(CS2DIR, 'tools/s2v/Source2Viewer-CLI'), P = join(CS2DIR, 'game/game/csgo/pak01_dir.vpk');
  if (!existsSync(X) || !existsSync(P)) throw Error(`no weapons.vdata: pass --vdata <file>, or --cs2 <dir> with tools/s2v/Source2Viewer-CLI and game/game/csgo/pak01_dir.vpk (looked in ${CS2DIR})`);
  const dir = join(CACHE, 'deco'); mkdirSync(dir, { recursive: true }); execFileSync(X, ['-i', P, '-f', 'scripts/weapons.vdata_c', '-d', '-o', dir], { stdio: 'ignore' });
  const t = readFileSync(join(dir, 'scripts/weapons.vdata'), 'utf8'); writeFileSync(join(CACHE, 'scripts__weapons.vdata_c.dec.txt'), t); return t;
}
// The prefabs (one tab in) → their own top-level fields; a two-mode value `[ a, b ]` becomes an array (import-cs2-reloads'
// vdataPrefabs keeps those as strings).
function prefabs(text) { const out = {}; let cur = null;
  for (const line of text.split('\n')) { let m = /^\t([a-z0-9_]+) = *$/.exec(line); if (m) { cur = out[m[1]] = {}; continue; }
    if (cur && (m = /^\t\t(m_\w+) = (.*)$/.exec(line))) { const v = m[2].trim(), a = /^\[([^\]]*)\]$/.exec(v);
      cur[m[1]] = a ? a[1].split(',').map(s => +s.trim()) : Number.isFinite(+v) ? +v : v; } }
  return out; }
// The CS2 rows aren't exported: each WEAPONS record carries them back (withCS2: ap = ar/2, reach = rng/6.5, ms = s·1000).
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps * Math.max(1, Math.abs(b));
const first = v => Array.isArray(v) ? v[0] : v;
const V = prefabs(vdataText()), names = { ...Object.fromEntries(Object.entries(GUNS).map(([g, [v]]) => [g, v])), zeus: 'weapon_taser' };
let bad = 0, n = 0; const all = process.argv.includes('--all');
for (const w of [...WEAPONS, ZEUS]) {
  const vn = names[w.id]; if (!vn) { console.log(`?? ${w.id}: no weapons.vdata name in GUNS`); bad++; continue; }
  const v = V[vn] || V[vn + '_prefab']; if (!v) { console.log(`?? ${w.id}: weapons.vdata has no ${vn}`); bad++; continue; }
  const cyc = v.m_flCycleTime, rows = [
    ['m_nDamage', w.dmg, first(v.m_nDamage)], ['m_flArmorRatio', w.ap * 2, first(v.m_flArmorRatio)], ['m_flRangeModifier', w.rangeMod, first(v.m_flRangeModifier)],
    ['m_flRange', w.reach * 6.5, first(v.m_flRange)], ['m_flHeadshotMultiplier', w.hs, first(v.m_flHeadshotMultiplier)], ['m_flPenetration', w.pen, first(v.m_flPenetration)],
    ['m_flCycleTime', w.rateMs, Math.round(first(cyc) * 1000)], ['m_flDeployDuration', w.deployMs, Math.round(first(v.m_flDeployDuration) * 1000)],
    ['m_nPrice', w.price, v.m_nPrice], ['m_nKillAward', w.reward, v.m_nKillAward], ['m_nNumBullets', w.pellets || 1, first(v.m_nNumBullets) ?? 1],
    ...(Array.isArray(cyc) && cyc[1] !== cyc[0] && w.altRateMs ? [['m_flCycleTime[1]', w.altRateMs, Math.round(cyc[1] * 1000)]] : []),
  ];
  for (const [k, ours, cs] of rows) { n++; const ok = typeof cs === 'number' && near(ours, cs, 1e-4);
    if (!ok) bad++; if (!ok || all) console.log(`${ok ? 'ok' : 'DIFF'} ${w.id.padEnd(9)} ${vn.padEnd(21)} ${k.padEnd(24)} ours ${ours}  cs2 ${cs}`); }
}
console.log(`${n} fields, ${bad} mismatch${bad === 1 ? '' : 'es'} (${WEAPONS.length + 1} guns vs weapons.vdata)`);
process.exit(bad ? 1 : 0);
