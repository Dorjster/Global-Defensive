// tools/cs2-nade-demo.mjs (v53 LINEUPS phase B: CS2's own grenade flights from the player's demo → derived numbers) on
// SYNTHETIC rows — no demo in the repo: flights made here with Source's own toss (64 Hz, gravity 320 u/s², the
// half-before / half-after gravity move, one reflection keeping 0.45 off the floor, at rest under 30 u/s), their
// positions rounded to 1/32 unit as the network sends them, two grenades interleaved and a flash among them. The tool
// must find each start (origin, velocity, the gravity — fitted, not assumed), the bounce ticks and the speed kept, the
// rest tick and point; group rows by entity; read CSV the same; match a flight to the public lineup thrown from there;
// and its command line must write the numbers only.
//   node tests/gd-nade-demo.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process'; import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { flightsOf, analyse, fitArc, matchLineup, rowsFromCsv, TICK } from '../tools/cs2-nade-demo.mjs';
import { parsePos } from '../dist/gd-lineups.js';
let n = 0; const ok = (name, c, d = '') => { n++; assert(c, name + (d !== '' ? ' · ' + d : '')); if (process.env.VERBOSE) console.log('  ok ' + name); };
const near = (a, b, e) => Math.abs(a - b) <= e;
// Source's toss on a floor at z = 0 (the box's bottom: its middle 2 over it), Hammer axes (z up).
function toss(o, v, t0, entity, type, ticks = 400) { const p = o.slice(), w = v.slice(), rows = [], bounces = []; let rest = -1;
  for (let k = 0; k < ticks; k++) { rows.push({ tick: t0 + k, entity, type, x: Math.round(p[0] * 32) / 32, y: Math.round(p[1] * 32) / 32, z: Math.round(p[2] * 32) / 32 });
    if (rest >= 0) continue; const g = 320 * TICK; p[0] += w[0] * TICK; p[1] += w[1] * TICK; p[2] += (w[2] - g / 2) * TICK; w[2] -= g;
    if (p[2] < 2) { p[2] = 2; w[0] *= .45; w[1] *= .45; w[2] = -w[2] * .45; bounces.push(t0 + k + 1); if (Math.hypot(...w) < 30) { w[0] = w[1] = w[2] = 0; rest = t0 + k + 1; } } }
  return { rows, bounces, rest }; }
const A = toss([100, -200, 66], [500, 120, 260], 1000, 7, 'smokegrenade'), B = toss([-50, 40, 80], [-300, 0, 150], 1010, 9, 'CSmokeGrenadeProjectile'), C = toss([0, 0, 60], [200, 0, 100], 1000, 11, 'flashbang', 100);
const rows = [...A.rows, ...B.rows, ...C.rows].sort((a, b) => a.tick - b.tick || a.entity - b.entity);
const F = flightsOf(rows); ok('rows grouped by entity, in tick order, each kind named', F.length === 3 && F.find(f => f.entity === 7).kind === 'smoke' && F.find(f => f.entity === 9).kind === 'smoke' && F.find(f => f.entity === 11).kind === 'flash' && F.every(f => f.ticks.every((t, i) => !i || t > f.ticks[i - 1])), F.map(f => f.entity + ':' + f.kind).join(' '));
const a = analyse(F.find(f => f.entity === 7)), b = analyse(F.find(f => f.entity === 9));
ok('the start: origin within 0.05 u, velocity within 0.5 u/s, the gravity fitted within 1 % of 320', near(a.origin[0], 100, .05) && near(a.origin[1], -200, .05) && near(a.origin[2], 66, .05) && near(a.v0[0], 500, .5) && near(a.v0[1], 120, .5) && near(a.v0[2], 260, .5) && near(a.g, 320, 3.2), JSON.stringify([a.origin, a.v0, a.g, a.fitRms]));
ok('…the other flight too (thrown 10 ticks later, interleaved)', near(b.origin[0], -50, .05) && near(b.v0[0], -300, .5) && near(b.g, 320, 3.2) && b.firstTick === 1010, JSON.stringify([b.origin, b.v0, b.g]));
ok('every bounce found on its tick (±1) — the last, where it stops dead, is its rest — the speed kept ≈ 0.45, the surface\'s direction up', a.contacts.length === A.bounces.length - 1 && a.contacts.every((c, i) => Math.abs(c.tick - A.bounces[i]) <= 1) && a.contacts.every(c => near(c.keep, .45, .03) && c.normal[2] > .99), JSON.stringify({ want: A.bounces, got: a.contacts.map(c => [c.tick, c.keep, c.normal]) }));
ok('at rest: its tick (±1) and where it lies, the air time from the first tick', a.rest && Math.abs(a.rest.tick - A.rest) <= 1 && near(a.rest.at[2], 2, .05) && near(a.rest.air, (a.rest.tick - 1000) * TICK, 1e-4), JSON.stringify([a.rest, A.rest]));
// a straight free arc fitted exactly (no rounding): the fit itself
{ const ticks = [], p = []; for (let k = 0; k < 20; k++) { const t = k * TICK; ticks.push(k); p.push([1 + 2 * t, 3 - t, 5 + 7 * t - 160 * t * t]); } const f = fitArc(ticks, p, 0, 19);
  ok('fitArc: an exact arc gives its own numbers back', near(f.o[0], 1, 1e-9) && near(f.v[0], 2, 1e-7) && near(f.v[2], 7, 1e-6) && near(f.g, 320, 1e-5) && f.rms < 1e-9, JSON.stringify(f)); }
// CSV reads the same
{ const csv = 'tick,entity_id,grenade_type,x,y,z\n' + A.rows.map(r => [r.tick, r.entity, r.type, r.x, r.y, r.z].join(',')).join('\n'), c = analyse(flightsOf(rowsFromCsv(csv))[0]);
  ok('CSV rows (demoparser2\'s column names) give the same numbers', JSON.stringify(c.origin) === JSON.stringify(a.origin) && c.contacts.length === a.contacts.length && c.rest.tick === a.rest.tick); }
// matched to the lineup thrown from there: a getpos eye 22 u behind the start
{ const FX = [['mirage', 'smoke', 'stand', 'left', 'setpos 80.000000 -205.000000 64.000000;setang -30 10 0', [600, 0, 2], 5, 'Test smoke', 'test-smoke'], ['mirage', 'smoke', 'stand', 'left', 'setpos 900 900 64;setang 0 0 0', [0, 0, 0], 5, 'Far', 'far'], ['dust2', 'smoke', 'stand', 'left', 'setpos 80 -205 64;setang 0 0 0', [0, 0, 0], 5, 'Other map', 'other']];
  const m = matchLineup(a, FX, 'mirage', parsePos); ok('matched to the public lineup whose getpos eye is nearest its start (same map, same kind)', m?.id === 'test-smoke' && near(m.eyeToStart, Math.hypot(20, 5, 2), .1) && m.landMiss !== null, JSON.stringify(m));
  ok('…and none when no eye is within 48 u', matchLineup(a, FX.slice(1), 'mirage', parsePos) === null); }
// the command line: rows.json in, numbers out (no positions per tick kept)
{ const dir = mkdtempSync(path.join(os.tmpdir(), 'gd-demo-')), inp = path.join(dir, 'rows.json'), out = path.join(dir, 'flights.json'); writeFileSync(inp, JSON.stringify(rows));
  const r = spawnSync(process.execPath, [new URL('../tools/cs2-nade-demo.mjs', import.meta.url).pathname, inp, '--map', 'mirage', '--out', out], { encoding: 'utf8' }), J = JSON.parse(readFileSync(out, 'utf8'));
  ok('the command line: two smoke flights (the flash left out unless asked), derived numbers only', r.status === 0 && J.flights.length === 2 && J.flights.every(f => !('p' in f) && !('rows' in f) && Array.isArray(f.origin)) && /#1 smoke from tick 1000/.test(r.stdout), r.stdout + r.stderr);
  const bad = spawnSync(process.execPath, [new URL('../tools/cs2-nade-demo.mjs', import.meta.url).pathname, path.join(dir, 'none.dem')], { encoding: 'utf8' }); ok('…a missing file: the usage line, exit 1', bad.status === 1 && /usage/.test(bad.stdout)); }
console.log('PASS: CS2 demo grenade flights (tools/cs2-nade-demo.mjs, synthetic rows) · ' + n + ' checks');
