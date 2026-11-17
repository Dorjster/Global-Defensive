#!/usr/bin/env node
// Global Defensive's round timers and money against YOUR OWN CS2 install's competitive config: reads
// game/csgo/cfg/gamemode_competitive.cfg (and gamemode_competitive_server.cfg after it — a later line wins, as CS2 execs
// them), prints each convar next to dist/arena-defuse.js DEFUSE, and exits 1 on a mismatch. Numbers only: nothing of
// Valve's is copied or written anywhere. The cfg folder is a loose folder of the install (not in pak01_dir.vpk):
//   node tools/check-cs2-rules.mjs --cfg "<Steam library>/steamapps/common/Counter-Strike Global Offensive/game/csgo/cfg"
//   (macOS default library: ~/Library/Application Support/Steam/steamapps/common/…; tried when --cfg is not given)
// The round-end timers (mp_round_restart_delay, mp_halftime_duration, mp_match_restart_delay) are not in the competitive
// cfg: CS2 runs them at the build's compiled defaults. Give those with --convars <file> — a convar dump in DumpSource2's
// convars.txt form ("name value (flags…)" per line, e.g. SteamDatabase/GameTracking-CS2's DumpSource2/convars.txt, or
// your own console's cvarlist saved to a file): a convar the cfg leaves out is then compared at its default (noted).
// mp_freezetime above 15 is not a mismatch: the user's rule caps the freeze at 15 s (arena-logic.js TIMER_LIMITS) — noted.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { DEFUSE, DEFAULT_RULES, MATCH_PRESETS } from '../dist/arena-defuse.js';
import { TIMER_LIMITS } from '../dist/arena-logic.js';

// A cfg's convars: `name value` per line (value quoted or bare; // comments; exec / other commands ignored). Later wins.
export function parseCfg(text, into = {}) { for (const raw of String(text).split(/\r?\n/)) { const line = raw.replace(/\/\/.*$/, '').trim(); const m = /^([a-z_][\w]*)\s+"?([^"\s;]+)"?/i.exec(line); if (!m || /^(exec|alias|bind|echo)$/i.test(m[1])) continue; const v = Number(m[2]); into[m[1].toLowerCase()] = Number.isFinite(v) ? v : m[2]; } return into; }
// The competitive mode's convars from a cfg folder (null when its file is not there).
export function loadRules(dir) { const base = join(dir, 'gamemode_competitive.cfg'); if (!existsSync(base)) return null; const out = parseCfg(readFileSync(base, 'utf8'));
  for (const f of ['gamemode_competitive_server.cfg']) if (existsSync(join(dir, f))) parseCfg(readFileSync(join(dir, f), 'utf8'), out); return out; }
// A convar dump's defaults: "name value (…)" or "name = value (…) :: help" per line (DumpSource2 convars.txt; cvarlist).
export function parseDefaults(text, into = {}) { for (const raw of String(text).split(/\r?\n/)) { const m = /^([a-z_][\w]*)\s+(?:=\s+)?"?([^"\s(]+)"?\s*(?:\(|$)/i.exec(raw.trim()); if (!m) continue; const k = m[1].toLowerCase(); if (k in into) continue; const v = m[2] === 'true' ? 1 : m[2] === 'false' ? 0 : Number(m[2]); into[k] = Number.isFinite(v) ? v : m[2]; } return into; }
// Each convar: CS2's value → ours (the same unit), and how close counts (mp_roundtime_defuse 1.92 min = 115.2 s, shown 1:55).
const C = MATCH_PRESETS.competitive;
export const CHECKS = [
  ['mp_freezetime', v => v, DEFUSE.freezeMs / 1000, 0, 'freeze s (host setting, at most ' + TIMER_LIMITS.freeze[1] + ')'],
  ['mp_buytime', v => v, DEFUSE.buyMs / 1000, 0, 'buy time s from the freeze\'s end'],
  ['mp_roundtime_defuse', v => v * 60, DEFUSE.roundMs / 1000, .5, 'round s'],
  ['mp_c4timer', v => v, DEFUSE.bombMs / 1000, 0, 'bomb s'],
  ['mp_round_restart_delay', v => v, DEFUSE.overMs / 1000, 0, 'round-end gap s'],
  ['mp_halftime_duration', v => v, DEFUSE.halftimeMs / 1000, 0, 'halftime pause s'],
  ['mp_match_restart_delay', v => v, DEFUSE.matchOverMs / 1000, 0, 'match end to rematch s'],
  ['mp_halftime_pausetimer', v => v, 0, 0, 'halftime held until resumed (GD: never)'],
  ['mp_overtime_halftime_pausetimer', v => v, 0, 0, 'overtime halftime held until resumed (GD: never)'],
  ['mp_maxrounds', v => v / 2 + 1, C.win, 0, 'first to (competitive preset)'],
  ['mp_startmoney', v => v, DEFAULT_RULES.start, 0, 'start money'],
  ['mp_maxmoney', v => v, DEFAULT_RULES.max, 0, 'money cap'],
];
// Rows { cvar, cs2, ours, what, ok, note }; a convar the cfg leaves out is skipped (CS2's engine default applies — unknown here).
// defaults (optional): the build's compiled defaults (parseDefaults) for a convar the cfg leaves out — noted on its row.
export function compare(rules, defaults = null) { const out = [];
  for (const [cvar, conv, ours, tol, what] of CHECKS) { const inCfg = typeof rules?.[cvar] === 'number', raw = inCfg ? rules[cvar] : defaults?.[cvar]; if (typeof raw !== 'number') continue; const cs2 = conv(raw);
    const capped = cvar === 'mp_freezetime' && cs2 > TIMER_LIMITS.freeze[1] && ours === TIMER_LIMITS.freeze[1];
    out.push({ cvar, cs2: Math.round(cs2 * 1000) / 1000, ours, what, ok: Math.abs(cs2 - ours) <= tol || capped, note: [capped ? 'CS2 is longer; ours stays at the user\'s 15 s cap' : '', inCfg ? '' : 'compiled default (not in the cfg)'].filter(Boolean).join('; ') }); }
  return out; }
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const i = process.argv.indexOf('--cfg'), guess = join(homedir(), 'Library/Application Support/Steam/steamapps/common/Counter-Strike Global Offensive/game/csgo/cfg'), dir = i > 0 ? process.argv[i + 1] : guess;
  const rules = dir && loadRules(dir); if (!rules) { console.error('No gamemode_competitive.cfg in ' + dir + ' — give --cfg <your CS2 install>/game/csgo/cfg'); process.exit(2); }
  const ci = process.argv.indexOf('--convars'), defaults = ci > 0 ? parseDefaults(readFileSync(process.argv[ci + 1], 'utf8')) : null;
  const rows = compare(rules, defaults); for (const r of rows) console.log(`${r.ok ? 'ok  ' : 'DIFF'} ${r.cvar.padEnd(24)} CS2 ${String(r.cs2).padStart(7)} · GD ${String(r.ours).padStart(7)}  ${r.what}${r.note ? ' — ' + r.note : ''}`);
  const bad = rows.filter(r => !r.ok); console.log(bad.length ? `${bad.length} differ: change dist/arena-defuse.js DEFUSE (or the competitive preset) to match` : `all ${rows.length} match`); process.exitCode = bad.length ? 1 : 0;
}
