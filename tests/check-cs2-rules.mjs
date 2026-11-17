// Global Defensive · tools/check-cs2-rules.mjs on synthetic cfg text (no Valve file in the repo): the parser (quoted and
// bare values, comments, commands skipped), the _server cfg after the base one (a later line wins), the comparison with
// DEFUSE (a match, a mismatch, mp_roundtime_defuse in minutes within half a second, a freeze over the 15 s cap noted
// and not a mismatch), a convar the cfg leaves out skipped — or, with a convar dump's compiled defaults (--convars, DumpSource2
// convars.txt form), compared at its default and noted (b15 roundtiming: the round-end, halftime and match-end timers).
//   node tests/check-cs2-rules.mjs
import assert from 'node:assert/strict'; import { mkdtempSync, writeFileSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { parseCfg, parseDefaults, loadRules, compare } from '../tools/check-cs2-rules.mjs';
import { DEFUSE } from '../dist/arena-defuse.js';
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const P = parseCfg('// header\nmp_freezetime 15 // comment\nmp_buytime "20"\nexec something.cfg\nmp_roundtime_defuse 1.92\n  mp_c4timer\t40\nsv_tags "a,b"\n');
ok(P.mp_freezetime === 15 && P.mp_buytime === 20 && P.mp_roundtime_defuse === 1.92 && P.mp_c4timer === 40 && P.exec === undefined && P.sv_tags === 'a,b', 'cfg lines: bare and quoted values, comments, exec skipped: ' + JSON.stringify(P));
const dir = mkdtempSync(path.join(os.tmpdir(), 'gdcfg-'));
writeFileSync(path.join(dir, 'gamemode_competitive.cfg'), 'mp_freezetime 15\nmp_round_restart_delay 5\nmp_roundtime_defuse 1.92\nmp_c4timer 40\nmp_halftime_duration 15\nmp_maxrounds 24\nmp_startmoney 800\n');
writeFileSync(path.join(dir, 'gamemode_competitive_server.cfg'), 'mp_round_restart_delay 7\n');
const R = loadRules(dir); ok(R.mp_round_restart_delay === 7, 'the _server cfg is read after the base one (a later line wins)');
ok(loadRules(path.join(dir, 'nope')) === null, 'no cfg: null');
const rows = compare(R), by = Object.fromEntries(rows.map(r => [r.cvar, r]));
ok(DEFUSE.overMs === 7000 && by.mp_round_restart_delay.ok && by.mp_c4timer.ok && by.mp_halftime_duration.ok && by.mp_maxrounds.ok && by.mp_startmoney.ok, 'CS2\'s competitive values match DEFUSE: ' + JSON.stringify(rows));
ok(by.mp_roundtime_defuse.ok && Math.abs(by.mp_roundtime_defuse.cs2 - 115.2) < 1e-9, '1.92 min = 115.2 s ≈ our 115 s (shown 1:55)');
ok(!by.mp_buytime && !by.mp_match_restart_delay, 'a convar the cfg leaves out is skipped');
ok(compare({ mp_round_restart_delay: 6 })[0].ok === false, 'a different value is a mismatch');
const fz = compare({ mp_freezetime: 20 })[0]; ok(fz.ok && /15 s cap/.test(fz.note), 'a CS2 freeze over 15 s: noted, not a mismatch (the user\'s cap)');
ok(compare({ mp_freezetime: 10 })[0].ok === false, 'a shorter CS2 freeze is a mismatch');
// (b15 roundtiming) a convar dump's defaults: both of DumpSource2's line forms, true / false, the first line of a name wins.
const DF = parseDefaults('mp_round_restart_delay 7 (min: 0, gamedll replicated)\nmp_halftime_duration = 15  (min: 0, max: 300, gamedll) :: Target number of seconds\nmp_match_restart_delay 25 (min: 1, max: 9999)\nmp_halftime false (gamedll)\nmp_round_restart_delay = 9 (dup)\nmp_halftime_pausetimer 0 (gamedll)\nmp_overtime_halftime_pausetimer 0 (gamedll)\n');
ok(DF.mp_round_restart_delay === 7 && DF.mp_halftime_duration === 15 && DF.mp_match_restart_delay === 25 && DF.mp_halftime === 0, 'convar dump: "name value (…)" and "name = value (…) :: help", false → 0, first wins: ' + JSON.stringify(DF));
const rd = compare({ mp_freezetime: 15 }, DF), bd = Object.fromEntries(rd.map(r => [r.cvar, r]));
ok(bd.mp_match_restart_delay?.ok && bd.mp_round_restart_delay?.ok && bd.mp_halftime_duration?.ok && bd.mp_halftime_pausetimer?.ok && bd.mp_overtime_halftime_pausetimer?.ok && DEFUSE.matchOverMs === 25000 && DEFUSE.halftimeMs === 15000, 'the round-end timers at the build\'s defaults match DEFUSE (7 / 15 / 25 s, no halftime hold): ' + JSON.stringify(rd));
ok(/compiled default/.test(bd.mp_match_restart_delay.note) && !bd.mp_freezetime.note, 'a default is noted on its row; a cfg line is not');
ok(compare({ mp_round_restart_delay: 5 }, DF).find(r => r.cvar === 'mp_round_restart_delay').ok === false, 'the cfg\'s own line wins over the default');
ok(compare({}, { mp_match_restart_delay: 12 })[0].ok === false, 'a default that differs is a mismatch (GD\'s old 12 s)');
console.log('PASS: check-cs2-rules · ' + n + ' checks (cfg parse, _server override, DEFUSE comparison, freeze cap, compiled defaults for the round-end timers)');
