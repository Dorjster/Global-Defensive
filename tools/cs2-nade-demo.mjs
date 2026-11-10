// CS2's own grenade flights from a demo the player recorded (v53 LINEUPS phase B — the ground truth the lineup physics
// is checked against): for each smoke (and, asked for, flash / HE / molotov / decoy) projectile, its position every
// tick, and from that only DERIVED numbers — where and how fast it left (a least-squares fit of the first free arc:
// origin, velocity, the gravity it fell at), each contact (tick, where, the velocity in and out, the speed kept, the
// surface's direction the change points along), where and when it came to rest — matched to the public lineup thrown
// (tests/fixtures/cs2-lineups-public.json) by where it started. Nothing of the demo itself is kept or shipped: the
// output is a small JSON of numbers (the player's own recording, never a Valve file in the repo).
//   node tools/cs2-nade-demo.mjs <demo.dem | rows.json | rows.csv> [--map mirage] [--kinds smoke,flash] [--out flights.json]
//        [--python python3] [--lineups tests/fixtures/cs2-lineups-public.json]
// A .dem is read with demoparser2 (a public, MIT-licensed CS2 demo parser — `python3 -m pip install demoparser2`, in a
// venv if you like; then --python <that venv's python>): its parse_grenades() gives every grenade's x y z each tick.
// rows.json / rows.csv: the same rows from anywhere (tick, entity, type, x, y, z — Hammer units; the test feeds these).
// Recording (CS2, a local server): sv_cheats 1; sv_infinite_ammo 1; mp_roundtime_defuse 60; tv_enable 1; record lineups
// — then setpos/setang and throw each lineup (the practice console's lineup list prints the lines), stop; the demo is in
// game/csgo/. Every flight is numbered; a lineup is matched when its getpos eye is within --near (48 HU) of the start.
import { readFileSync, writeFileSync, existsSync } from 'node:fs'; import { spawnSync } from 'node:child_process'; import path from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url';
export const TICK = 1 / 64, G = 320;   // (CS2's 64 Hz tick; sv_gravity 800 × the grenade's 0.4 — what the fit checks, not assumes: g is fitted too)
const KINDS = { smokegrenade: 'smoke', smoke: 'smoke', flashbang: 'flash', flash: 'flash', hegrenade: 'he', he: 'he', molotov: 'molotov', incgrenade: 'incendiary', incendiary: 'incendiary', decoy: 'decoy' };
const kindOf = t => { const s = String(t ?? '').toLowerCase().replace(/^weapon_|^c|projectile$|_projectile$/g, ''); for (const [k, v] of Object.entries(KINDS)) if (s.includes(k)) return v; return s || 'unknown'; };
// rows (any order) → flights: { entity, kind, ticks: [t…], p: [[x y z]…] } in tick order, one row a tick (a repeated tick: the last)
export function flightsOf(rows) { const by = new Map();
  for (const r of rows) { const e = r.entity ?? r.entity_id ?? r.grenade_entity_id ?? r.entityid, t = +r.tick, x = +r.x, y = +r.y, z = +r.z; if (e === undefined || !Number.isFinite(t + x + y + z)) continue;
    let f = by.get(e); if (!f) by.set(e, f = { entity: e, kind: kindOf(r.type ?? r.grenade_type ?? r.kind), thrower: r.name ?? r.thrower ?? null, rows: new Map() }); f.rows.set(t, [x, y, z]); }
  return [...by.values()].map(f => { const ticks = [...f.rows.keys()].sort((a, b) => a - b); return { entity: f.entity, kind: f.kind, thrower: f.thrower, ticks, p: ticks.map(t => f.rows.get(t)) }; }); }
// The free arc over samples i0..i1 (ticks consecutive or not): x, y straight, z under constant g — least squares for
// (x0, vx), (y0, vy) and (z0, vz, g) with t from the first sample. Returns { o, v, g, rms } (u, u/s, u/s², u).
export function fitArc(ticks, p, i0, i1) { const t0 = ticks[i0], n = i1 - i0 + 1; let s1 = 0, st = 0, stt = 0, sq = 0, stq = 0, sqq = 0; const sx = [0, 0], sy = [0, 0], sz = [0, 0, 0];
  for (let i = i0; i <= i1; i++) { const t = (ticks[i] - t0) * TICK, q = -.5 * t * t, [x, y, z] = p[i]; s1++; st += t; stt += t * t; sq += q; stq += t * q; sqq += q * q; sx[0] += x; sx[1] += t * x; sy[0] += y; sy[1] += t * y; sz[0] += z; sz[1] += t * z; sz[2] += q * z; }
  const lin = (a, b) => { const d = s1 * stt - st * st; return Math.abs(d) < 1e-15 ? [a / s1, 0] : [(a * stt - b * st) / d, (s1 * b - st * a) / d]; };
  const [x0, vx] = lin(sx[0], sx[1]), [y0, vy] = lin(sy[0], sy[1]);
  // z = z0 + vz t + g (−t²/2): the 3 × 3 normal equations, Cramer's rule; under 4 samples (or a degenerate set) g is CS2's
  let z0, vz, g; const A = [[s1, st, sq], [st, stt, stq], [sq, stq, sqq]], det3 = M => M[0][0] * (M[1][1] * M[2][2] - M[1][2] * M[2][1]) - M[0][1] * (M[1][0] * M[2][2] - M[1][2] * M[2][0]) + M[0][2] * (M[1][0] * M[2][1] - M[1][1] * M[2][0]);
  const D = n >= 4 ? det3(A) : 0; if (Math.abs(D) > 1e-18) { const col = k => A.map((r, i) => r.map((v, j) => j === k ? sz[i] : v)); z0 = det3(col(0)) / D; vz = det3(col(1)) / D; g = det3(col(2)) / D; }
  else { g = G; [z0, vz] = lin(sz[0] - g * sq, sz[1] - g * stq); }
  let e2 = 0; for (let i = i0; i <= i1; i++) { const t = (ticks[i] - t0) * TICK, z = z0 + vz * t - .5 * g * t * t; e2 += (p[i][0] - x0 - vx * t) ** 2 + (p[i][1] - y0 - vy * t) ** 2 + (p[i][2] - z) ** 2; }
  return { o: [x0, y0, z0], v: [vx, vy, vz], g, rms: Math.sqrt(e2 / n) }; }
// One flight's derived numbers (a contact that ends it at rest is its rest, not a contact). A contact: the tick whose step breaks the free arc (the second difference off gravity's
// by more than tol, u — the network's rounding is ~1/32 u); at rest: from the first tick it no longer moves (< still, u
// a tick, 4 ticks running). The velocity into and out of a contact: the free arcs on either side (fitted, so the rounding
// cancels), else the tick's own differences.
export function analyse(f, { tol = .35, still = .02 } = {}) { const { ticks, p } = f, n = ticks.length; if (n < 3) return null;
  const g1 = G * TICK * TICK, bad = [];
  for (let i = 1; i < n - 1; i++) { if (ticks[i + 1] - ticks[i] !== 1 || ticks[i] - ticks[i - 1] !== 1) continue; const a = [0, 1, 2].map(k => p[i + 1][k] - 2 * p[i][k] + p[i - 1][k]); if (Math.hypot(a[0], a[1], a[2] + g1) > tol) bad.push(i); }
  let rest = -1; for (let i = 1; i + 3 < n; i++) { let ok = true; for (let j = i; j < i + 4; j++) if (Math.hypot(p[j][0] - p[j - 1][0], p[j][1] - p[j - 1][1], p[j][2] - p[j - 1][2]) >= still) { ok = false; break; } if (ok) { rest = i - 1; break; } }
  // contacts: runs of breaking ticks merged (a contact shows on the tick before and the tick of it), before the rest
  const hits = []; for (const i of bad) { if (rest >= 0 && i >= rest) break; const last = hits.at(-1); if (last && i - last.i1 <= 1) last.i1 = i; else hits.push({ i0: i, i1: i }); }
  const seg = []; let s0 = 0; for (const h of hits) { seg.push([s0, h.i0]); s0 = h.i1; } seg.push([s0, rest >= 0 ? rest : n - 1]);
  const arcs = seg.map(([a, b]) => b - a >= 2 ? fitArc(ticks, p, a, b) : null);
  const at = (arc, i, i0) => { if (!arc) return null; const t = (ticks[i] - ticks[i0]) * TICK; return [arc.v[0], arc.v[1], arc.v[2] - arc.g * t]; };
  const contacts = hits.map((h, k) => { const ci = h.i0 + 1 <= h.i1 ? h.i0 + 1 : h.i0, vin = at(arcs[k], ci, seg[k][0]) ?? dv(p, ci - 1, ci), vout = arcs[k + 1] ? arcs[k + 1].v : dv(p, ci, Math.min(n - 1, ci + 1)), si = Math.hypot(...vin), so = Math.hypot(...vout), e = si > 1e-6 && so > 1e-6 ? so / si : 1, d = [vout[0] / e - vin[0], vout[1] / e - vin[1], vout[2] / e - vin[2]], dl = Math.hypot(...d) || 1;   // (Source's reflection keeps the whole velocity × the elasticity, e: v' / e − v lies along the surface's normal)
    return { tick: ticks[ci], at: p[ci].map(r2), vIn: vin.map(r2), vOut: vout.map(r2), keep: si > 1e-6 ? +(so / si).toFixed(4) : null, normal: d.map(v => +(v / dl).toFixed(3)) }; });
  const first = arcs[0] ?? fitArc(ticks, p, 0, Math.min(n - 1, 2));
  return { entity: f.entity, kind: f.kind, thrower: f.thrower, firstTick: ticks[0], ticks: n, origin: first.o.map(r2), v0: first.v.map(r2), speed: r2(Math.hypot(...first.v)), g: r2(first.g), fitRms: +first.rms.toFixed(4),
    contacts, rest: rest >= 0 ? { tick: ticks[rest], at: p[rest].map(r2), air: +((ticks[rest] - ticks[0]) * TICK).toFixed(4) } : null, end: p[n - 1].map(r2) }; }
const dv = (p, a, b) => [0, 1, 2].map(k => (p[b][k] - p[a][k]) / TICK), r2 = v => +(+v).toFixed(3);
// The public lineup thrown (its getpos eye nearest the flight's start, within near HU, the same map and kind).
export function matchLineup(fl, rows, map, parsePos, near = 48) { let best = null, bd = near;
  for (const r of rows) { const [m, kind, move, button, pos, land, air, name, id] = r; if (m !== map || kind !== fl.kind) continue; const q = parsePos(pos); if (!q) continue;
    const d = Math.hypot(q.x - fl.origin[0], q.y - fl.origin[1], q.z - fl.origin[2]); if (d < bd) { bd = d; best = { id, name, move, button, eyeToStart: r2(d), land, landMiss: fl.rest ? r2(Math.hypot(fl.rest.at[0] - land[0], fl.rest.at[1] - land[1], fl.rest.at[2] - land[2])) : null }; } }
  return best; }
// demoparser2 → rows (python, isolated: -I; the demo path as an argument, never in the code)
const PY = `import sys, json
from demoparser2 import DemoParser
df = DemoParser(sys.argv[1]).parse_grenades()
cols = list(df.columns)
def col(*names):
    for n in names:
        if n in cols: return n
    return None
c = dict(tick=col('tick'), entity=col('grenade_entity_id','entity_id'), type=col('grenade_type'), x=col('x'), y=col('y'), z=col('z'), name=col('name'))
out = []
for row in df.itertuples(index=False):
    d = row._asdict()
    out.append({k: (d.get(v) if v else None) for k, v in c.items()})
json.dump(out, sys.stdout, default=lambda o: o.item() if hasattr(o, 'item') else str(o))`;
export function rowsFromDemo(file, python = 'python3') { const r = spawnSync(python, ['-I', '-c', PY, path.resolve(file)], { encoding: 'utf8', maxBuffer: 1 << 30 });
  if (r.error || r.status !== 0) throw Error('demoparser2 could not read the demo (' + (r.error?.message || r.stderr.trim().split('\n').pop()) + ') — install it: ' + python + ' -m pip install demoparser2');
  return JSON.parse(r.stdout); }
export function rowsFromCsv(text) { const [head, ...lines] = text.trim().split(/\r?\n/), H = head.split(',').map(s => s.trim()); return lines.map(l => { const v = l.split(','), o = {}; H.forEach((h, i) => o[h] = v[i]?.trim()); return o; }); }
// ── the command line ──
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const argv = process.argv.slice(2), opt = (k, d = null) => { const i = argv.indexOf(k); if (i < 0) return d; const v = argv[i + 1]; argv.splice(i, 2); return v; };
  const map = opt('--map'), out = opt('--out'), py = opt('--python', 'python3'), kinds = (opt('--kinds', 'smoke') || '').split(',').filter(Boolean), near = +opt('--near', 48), repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), fx = opt('--lineups', path.join(repo, 'tests', 'fixtures', 'cs2-lineups-public.json')), file = argv[0];
  if (!file || !existsSync(file)) { console.log('usage: node tools/cs2-nade-demo.mjs <demo.dem | rows.json | rows.csv> [--map <id>] [--kinds smoke,flash] [--out flights.json] [--python <python>]'); process.exit(1); }
  const rows = /\.dem$/i.test(file) ? rowsFromDemo(file, py) : /\.csv$/i.test(file) ? rowsFromCsv(readFileSync(file, 'utf8')) : JSON.parse(readFileSync(file, 'utf8'));
  const { parsePos } = await import(pathToFileURL(path.join(repo, 'dist', 'gd-lineups.js')).href), FX = existsSync(fx) ? JSON.parse(readFileSync(fx, 'utf8')).rows : [];
  const flights = flightsOf(rows).filter(f => kinds.includes(f.kind)).map(f => analyse(f)).filter(Boolean).map((fl, i) => ({ n: i + 1, ...fl, lineup: map ? matchLineup(fl, FX, map, parsePos, near) : null }));
  for (const f of flights) console.log(`#${f.n} ${f.kind} from tick ${f.firstTick}: start ${f.origin.join(' ')} · v ${f.v0.join(' ')} (${f.speed} u/s, g ${f.g}) · ${f.contacts.length} contacts${f.contacts.length ? ' (first at tick ' + f.contacts[0].tick + ', kept ' + f.contacts[0].keep + ')' : ''} · ${f.rest ? 'rests at ' + f.rest.at.join(' ') + ' after ' + f.rest.air + ' s' : 'never rests'}${f.lineup ? ' · lineup ' + f.lineup.id + ' (' + f.lineup.landMiss + ' HU from its recorded landing)' : ''}`);
  if (out) { writeFileSync(out, JSON.stringify({ about: 'Derived from a CS2 demo by tools/cs2-nade-demo.mjs: numbers only.', map, flights }, null, 1)); console.log('→ ' + out); } }
