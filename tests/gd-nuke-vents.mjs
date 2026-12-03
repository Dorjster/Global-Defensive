// b15 ITEM 7 — Nuke's vents walked and run through as in CS2, and CS2's hull against the real player collision where it
// matters (the vents, doorways and narrow ways: arena-maps.js hullOf, bsp-map.js hullZonesOf, arena-move.js).
//  Part 1 (no map): a duct of sampled lines (8 HU apart, as the CS2 map files hold CS2's player collision) — the body
//   runs along it at full pace, stops 16 HU from its walls (CS2's hull half-width, not the columns' 8.45), is eased
//   out of them while it moves (never stuck, never moved standing still), bonks its head on the duct's roof, stays down
//   where a standing hull has no room, can't walk up a 32-unit lip but jumps onto it and stands on its edge as CS2's hull
//   does; the hull's ground skips a railing's lattice; outside a zone nothing changes; in a doorway's zone (not a vent's)
//   the hull reaches 16 HU, forgiving the lines' 4-HU overhang (1.9.5).
//  Part 2 (the imported CS2 Nuke, skipped loudly without it): every vent route — A's grille → the shaft drop → the
//   ducts → both mouths → the tunnels → B, both mouths to each other and to the shaft — run, walked, crouch-run and
//   crouch-walked (W held, a player steering along the route; also on lanes 6 HU either side), never stuck, never in
//   the lines past the first moment; the grille whole holds you on A; jumping and crouch-jumping into both mouths from
//   the tunnels (16–72 HU out); the shaft's ladder up to A; the east duct's groove (the 4-unit ledge the old trim left)
//   never lifts you; the vents' floor steps as CS2's metal vent (CT_MetalVent.StepLeft); hull zones on all eight maps
//   with their build time and per-call cost.
//   node tests/gd-nuke-vents.mjs
import { fileURLToPath } from 'node:url';
const REPO = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');
const MV = await import(REPO + '/dist/arena-move.js'), AM = await import(REPO + '/dist/arena-maps.js'), SND = await import(REPO + '/dist/gd-sounds.js');
const { mapFile, skipLoud } = await import(REPO + '/tests/lib/maps-dir.mjs');
const { HU, MOVE } = MV, T = 1 / 128;
let pass = 0, fail = 0; const check = (name, ok, info = '') => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + name + (info !== '' ? ' · ' + info : '')); };

// ── Part 1: a synthetic duct of lines ──
// Hammer frame: x0 0, y1 1024, 1024 × 1024 units; the duct runs along x between walls whose lines are solid at y ≤ 476
// and ≥ 532 (faces 480 / 528: 48 wide, as a vent), its roof `roof` units up; from x 600 on (lines x ≥ 604) its floor is
// a `lip`-unit step. Every line also has the floor under it (−8 … floor). `extra(lx, ly)`: more spans on a line.
function duct({ roof = 86, lip = 0, extra = null, lo = -24, hi = 104, floorAt = null, half = 28, strict = true } = {}) {
  const U = HU, x0 = 0, y1 = 1024, W = 1024 * U, D = 1024 * U, cols = 64, LC = 2 * cols + 8, lines = new Map(), vals = [];
  for (let iy = -2; iy < 130; iy++) for (let ix = -2; ix < 130; ix++) { const lx = x0 + 4 + 8 * ix, ly = y1 - 4 - 8 * iy, fl = floorAt ? floorAt(lx) : lx >= 604 ? lip : 0, wall = Math.abs(ly - 504) >= (typeof half === 'function' ? half(lx) : half), sp = [];
    if (wall) sp.push([-8, 300]); else { sp.push([-8, fl]); if (extra) sp.push(...extra(lx, ly)); sp.push([fl + roof, 300]); }
    sp.sort((a, b) => a[0] - b[0]); lines.set((iy + 4) * LC + ix + 4, vals.length); vals.push(sp.length); for (const [b, t] of sp) vals.push(b * U, t * U); }
  const cells = new Map(); for (let r = 28; r <= 36; r++) for (let c = 0; c < cols; c++) cells.set(r * cols + c, Float32Array.from([lo * U, hi * U]));
  const Z = { x0, y1, W, D, U, cols, LC, cells, ...(strict ? { vcells: cells } : {}), lines, vals: new Float32Array(vals) }, boxes = []; boxes.hull = AM.hullOf(Z, 0, 0);   // (strict: a vent's cells — the full 20-HU reach; else a doorway's zone, reach 16: arena-maps.js HULL_REACH_DOOR)
  return { boxes, world: { boxes, bounds: null, ladders: [], others: [] }, G: (hx, hy) => [(hx - x0) * U - W / 2, (y1 - hy) * U - D / 2], H: (x, z) => [(x + W / 2) / U + x0, y1 - (z + D / 2) / U] };
}
const body = (G, hx, hy, feet = 0, duck = false) => { const [x, z] = G(hx, hy), s = MV.createMoveState(feet * HU); s.x = x; s.z = z; s.y = feet * HU; if (duck) { s.ducked = true; s.duck = 1; s.duckHeld = true; } return s; };
const run = (s, world, wish, ticks, extra = {}) => { for (let t = 0; t < ticks; t++) MV.moveStep(s, { wish, look: wish, weapon: 'knife', ...extra }, world, T); return s; };
{ const { world, G, H, boxes } = duct();
  const s = run(body(G, 100, 504), world, [1, 0], 128), [hx, hy] = H(s.x, s.z);
  check('U1 along a 48-unit duct the body runs at full pace (a knife: 250 HU/s), centred', hx - 100 > 200 && Math.abs(hy - 504) < .5, `${(hx - 100).toFixed(1)} HU in 1 s`);
  const w = run(body(G, 200, 504), world, [0, -1], 128), [, wy] = H(w.x, w.z), d = 528 - wy;   // (game −z: Hammer +y, toward the wall at 528)
  check('U2 into its wall it stops with CS2\'s hull half-width (16 HU) between its centre and the wall — not the columns\' 8.45', Math.abs(d - 16) < .6, `${d.toFixed(2)} HU`);
  const e = body(G, 300, 522); run(e, world, [0, 0], 64); const [ex, ey] = H(e.x, e.z);
  check('U3 a body put inside the lines (6 HU off the wall) is never moved standing still (a lineup thrown from CS2\'s own spot)', Math.abs(ey - 522) < 1e-6 && Math.abs(ex - 300) < 1e-6);
  let freeAt = -1; for (let t = 0; t < 64; t++) { run(e, world, [1, 0], 1); if (freeAt < 0 && boxes.hull(e.x, e.z, e.y, e.y + MOVE.step, e.y + MOVE.height - 1e-6) <= 1e-6) freeAt = t; }
  const [, ey2] = H(e.x, e.z);
  check('U3 …moving, it is eased out to where CS2\'s hull stands (≥ 16 HU off) within 0.25 s, and runs on', freeAt >= 0 && freeAt <= 32 && 528 - ey2 >= 15.9 && H(e.x, e.z)[0] - 300 > 40, `clear after ${freeAt} ticks, ${(528 - ey2).toFixed(2)} HU off, ${(H(e.x, e.z)[0] - 300).toFixed(1)} HU on`);
  const j = body(G, 400, 504); let top = 0; for (let t = 0; t < 128; t++) { MV.moveStep(j, { wish: [0, 0], weapon: 'knife', jump: t === 0 }, world, T); top = Math.max(top, j.y / HU); }
  check('U4 jumping under the duct\'s roof (86 HU) the head stops at it: feet ≤ 14 HU up (a free jump: 57)', top <= 14.6 && top >= 12, `${top.toFixed(2)} HU`); }
{ const { world, G } = duct({ roof: 60 }); const s = body(G, 100, 504, 0, true); run(s, world, [1, 0], 128, { duck: false });
  check('U5 a crouched body under a 60-unit roof of lines stays down when the key is let go (no room to stand: CS2\'s unduck trace)', s.ducked && s.y < .1 * HU); }
{ const { world, G, H, boxes } = duct({ lip: 32, roof: 120 });
  const a = run(body(G, 520, 504), world, [1, 0], 128), [ax] = H(a.x, a.z);
  check('U6 a 32-unit lip stops the body walking (no step that high) with its hull against the lip\'s face', a.y < .01 && Math.abs(600 - ax - 16) < .6, `${(600 - ax).toFixed(2)} HU from the face`);
  let on = false; for (let t = 0; t < 128 * 2 && !on; t++) { MV.moveStep(a, { wish: [1, 0], look: [1, 0], weapon: 'knife', jump: t === 2 }, world, T); if (a.onGround && Math.abs(a.y / HU - 32) < .1) on = true; }
  check('U6 …a jump gets it onto the lip', on, `feet ${(a.y / HU).toFixed(1)} at x ${H(a.x, a.z)[0].toFixed(1)}`);
  const e = body(G, 590, 504, 32); run(e, world, [0, 0], 64);
  check('U6 …and standing with its centre 10 HU short of the lip (hull 6 HU over it) it stays on it — CS2\'s hull rests on any floor under it', e.onGround && Math.abs(e.y / HU - 32) < .1, `feet ${(e.y / HU).toFixed(2)}`);
  check('U7 outside a zone (feet far over it) the hull says nothing', boxes.hull(...G(100, 504), 500 * HU, 518 * HU, 572 * HU) === 0 && boxes.hull.ground(...G(100, 504), 500 * HU) === -Infinity); }
{ const { boxes, G } = duct({ roof: 120, extra: (lx, ly) => lx >= 300 && lx <= 340 ? Array.from({ length: 26 }, (_, k) => [10 + 4 * k, 12 + 4 * k]) : [] });   // (a railing's lattice of short spans up to its rail, by x 300–340)
  const g = boxes.hull.ground(...G(320, 504), 30 * HU) / HU, f = boxes.hull.ground(...G(200, 504), 30 * HU) / HU;
  check('U7 the hull\'s ground is a floor with a crouched body\'s room over it — never a gap in a railing\'s lattice', g === -Infinity && Math.abs(f) < 1e-6, `in the lattice ${g}, beside it ${f.toFixed(2)} HU`); }
{ // stairs down (80 → 0, 8 units a step every 16, x 300–460) under a roof that comes down with them (72 + 14 over each step)
  const fa = lx => lx < 300 ? 80 : lx >= 460 ? 0 : 72 - 8 * Math.floor((lx - 300) / 16); const { world, G, H } = duct({ roof: 86, floorAt: fa, lo: -24, hi: 184 });
  const s = run(body(G, 240, 504, 80), world, [1, 0], 256), [sx] = H(s.x, s.z);
  check('U8 down stairs under a roof that comes down with them the body walks on down (the hull is kept on the floor, never held up on the step behind into the roof)', sx > 600 && Math.abs(s.y / HU) < .1, `x ${sx.toFixed(1)}, feet ${(s.y / HU).toFixed(1)}`);
  const b = run(body(G, 520, 504, 0), world, [-1, 0], 256), [bx] = H(b.x, b.z);
  check('U8 …and back up them', bx < 260 && Math.abs(b.y / HU - 80) < .1, `x ${bx.toFixed(1)}, feet ${(b.y / HU).toFixed(1)}`); }
{ // a crack 16 units wide (lines 500 / 508 open) with a 32-unit pocket at x 196–212: the hull fits nowhere, and from the
  // pocket's middle every step makes it worse — no easing step helps, the hull lets go
  const { world, G, H } = duct({ half: lx => lx >= 196 && lx <= 212 ? 20 : 12 }); const s = run(body(G, 204, 504), world, [1, 0], 128), [sx] = H(s.x, s.z);
  check('U9 a body somehow in a pocket narrower than the hull every way is never trapped there: no easing step frees it, so the hull lets go and it walks on', sx - 204 > 150, `${(sx - 204).toFixed(1)} HU in 1 s`); }
{ // 1.9.5: a doorway's zone (no vent, no breakable near) reaches 16 HU, not 20 — the sampled lines' 4-HU overhang is
  // forgiven, so the body stops 12 HU from the wall's face (CS2's hull at the solid's true face) and fits doorways CS2's does
  const { world, G, H } = duct({ strict: false }); const w = run(body(G, 200, 504), world, [0, -1], 128), [, wy] = H(w.x, w.z), d = 528 - wy;
  check('U10 in a doorway\'s zone the hull reaches 16 HU: into the wall it stops 12 HU from the lines\' face (their 4-HU overhang forgiven)', Math.abs(d - 12) < .6, `${d.toFixed(2)} HU`); }

// ── Part 2: the imported CS2 Nuke ──
const nuke = mapFile('nuke');
if (!nuke) { skipLoud('Nuke vents on the CS2 map (part 2)'); console.log(`${fail ? 'FAIL' : 'PASS'}: Nuke vents · ${pass}/${pass + fail}`); process.exit(fail ? 1 : 0); }
AM.useMapFile('nuke', nuke.buf); const M = AM.ARENA_MAPS.nuke, Hm = M.hammer, [W, D] = M.size, U = Hm.U, boxes = AM.mapBoxes(M, 0, 0), Z = M.hullZones;
const world = { boxes, bounds: { minX: -W / 2, maxX: W / 2, minZ: -D / 2, maxZ: D / 2 }, ladders: (M.ladders || []).map(([a, b, c, d, y0, y1]) => ({ minX: a, maxX: b, minZ: c, maxZ: d, y0, y1 })), others: [] };
const G = (hx, hy) => [(hx - Hm.x0) * U - W / 2, (Hm.y1 - hy) * U - D / 2], gy = hz => (hz - Hm.zLow) * U, toH = (x, z, y) => [(x + W / 2) / U + Hm.x0, Hm.y1 - (z + D / 2) / U, y / U + Hm.zLow];
const grille = b => b.mat === 'crate' && b.role === 'shut';   // (Nuke's three vent grilles: A's over the shaft, the two over the mouths' floors)
const setGrilles = broken => { for (const q of boxes.bodyMovers || []) q.off = true; for (const b of boxes.movers || []) { if (b.mat === 'door') b.off = true; else if (grille(b)) b.off = broken; else b.off = b.role !== 'shut'; } };
const pen = s => boxes.hull(s.x, s.z, s.y, s.y + MOVE.step + 1e-6, s.y + (s.ducked ? MOVE.duckHeight : MOVE.height) - 1e-6);
check('N1 Nuke builds its hull zones: the vents (A shaft and ducts) and its narrow ways', Z && Z.vents >= 100 && Z.cells.size > 500 && Z.lines.size > 1000, Z ? `${Z.vents} vent floors, ${Z.tight} narrow-way floors, ${Z.cells.size} cells, ${Z.lines.size} lines` : 'none');
// A player steering along a Hammer polyline: the wish points 24 HU ahead of the nearest point (pure pursuit). Done when
// the end is within 8 HU. Records the deepest the body was in the lines after its first 0.25 s in the vents.
function pursue(path, { duck = false, walk = false, maxT = 30, z0 } = {}) {
  const P = path.map(p => [p[0], p[1]]), segL = []; let tot = 0; for (let i = 1; i < P.length; i++) { segL.push(Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); tot += segL[i - 1]; }
  const at = d => { for (let i = 0; i < segL.length; i++) { if (d <= segL[i]) { const f = d / segL[i]; return [P[i][0] + (P[i + 1][0] - P[i][0]) * f, P[i][1] + (P[i + 1][1] - P[i][1]) * f]; } d -= segL[i]; } return P[P.length - 1]; };
  const [sx, sz] = G(P[0][0], P[0][1]), s = MV.createMoveState(gy(z0 ?? path[0][2])); s.x = sx; s.z = sz; s.y = MV.groundAt(boxes, sx, sz, s.y + 1e-3); if (duck) { s.ducked = true; s.duck = 1; s.duckHeld = true; }
  let prog = 0, t = 0, stuck = 0, last = 0, inVent = 0, deep = 0, minZ = Infinity;
  for (; t < maxT * 128; t++) { const h = toH(s.x, s.z, s.y); let best = prog, bd = Infinity; for (let d = prog; d <= Math.min(tot, prog + 40); d += 1) { const q = at(d), e = Math.hypot(q[0] - h[0], q[1] - h[1]); if (e < bd) { bd = e; best = d; } } prog = best;
    if (tot - prog < 4 && Math.hypot(P[P.length - 1][0] - h[0], P[P.length - 1][1] - h[1]) < 8) break;
    const tg = at(Math.min(tot, prog + 24)); let dx = tg[0] - h[0], dy = tg[1] - h[1]; const L = Math.hypot(dx, dy) || 1, w = [dx / L, -dy / L];
    MV.moveStep(s, { wish: w, look: w, weapon: 'knife', duck, walk }, world, T); const q = toH(s.x, s.z, s.y); minZ = Math.min(minZ, q[2]);
    if (Math.abs(q[2] + 608) < 2 && s.onGround) { if (++inVent > 32) deep = Math.max(deep, pen(s)); } else inVent = 0;
    if (t % 64 === 63) { if (prog - last < 2) stuck++; else stuck = 0; last = prog; if (stuck >= 4) break; } }
  const end = toH(s.x, s.z, s.y); return { done: tot - prog < 4 && Math.hypot(P[P.length - 1][0] - end[0], P[P.length - 1][1] - end[1]) < 8, t: t / 128, end: end.map(Math.round), deep, minZ, tot };
}
const ROUTES = {   // Hammer (x, y[, start z]) — the ducts' floor −608; A −416; the tunnels −640; B −768
  'A grille → shaft drop → ducts → secret mouth → tunnel → B': [[400, -1390, -416], [452, -1398], [452, -1436], [644, -1436], [644, -1530], [644, -1610], [500, -1616], [310, -1616]],
  'A grille → shaft drop → ducts → ramp mouth → tunnel → B': [[400, -1390, -416], [452, -1398], [452, -1436], [772, -1436], [772, -1376], [1030, -1376], [1136, -1376], [1136, -1300], [1136, -1040]],
  'shaft → secret mouth': [[452, -1436, -608], [644, -1436], [644, -1530], [644, -1600]],
  'shaft → ramp mouth': [[452, -1436, -608], [772, -1436], [772, -1376], [1030, -1376], [1100, -1376]],
  'ramp mouth → secret mouth': [[1030, -1376, -608], [772, -1376], [772, -1436], [644, -1436], [644, -1530], [644, -1600]],
  'secret mouth → ramp mouth': [[644, -1520, -608], [644, -1436], [772, -1436], [772, -1376], [1030, -1376], [1100, -1376]],
  'ramp mouth → shaft': [[1030, -1376, -608], [772, -1376], [772, -1436], [470, -1436]],
  'secret mouth → shaft': [[644, -1520, -608], [644, -1436], [470, -1436]],
};
const MODES = { run: {}, walk: { walk: true }, 'crouch-run': { duck: true }, 'crouch-walk': { duck: true, walk: true } };
setGrilles(true);
for (const [name, path] of Object.entries(ROUTES)) { const row = [], bad = []; let deep = 0;
  for (const [m, o] of Object.entries(MODES)) { const r = pursue(path, { ...o, maxT: 40 }); deep = Math.max(deep, r.deep); row.push(`${m} ${r.done ? r.t.toFixed(1) + ' s' : 'STUCK at ' + r.end.join(',')}`); if (!r.done) bad.push(m); }
  check(`N2 ${name}: run, walked, crouch-run and crouch-walked through (W held, steering), never stuck, never in the real lines past the first moment`, !bad.length && deep < .5, row.join(' · ') + ` · deepest in the lines ${deep.toFixed(2)}`); }
// Lanes: the duct routes again 6 HU to either side of their middles (a player hugging one side).
for (const name of ['shaft → secret mouth', 'shaft → ramp mouth', 'ramp mouth → secret mouth', 'secret mouth → ramp mouth']) { const bad = [];
  for (const off of [-6, 6]) for (const [m, o] of Object.entries(MODES)) { const p = ROUTES[name].map((q, i) => i === 0 || i === ROUTES[name].length - 1 ? q : [q[0] + off, q[1] + off]); const r = pursue(p, { ...o, maxT: 40, z0: ROUTES[name][0][2] }); if (!r.done) bad.push(`${m} ${off > 0 ? '+' : ''}${off}: ${r.end.join(',')}`); }
  check(`N3 ${name} on lanes 6 HU either side of the middle, every mode`, !bad.length, bad.join(' | ')); }
// A's grille whole: walking into the opening never drops you in (it is in the way until shot).
setGrilles(false); { const r = pursue([[400, -1390, -416], [452, -1398], [452, -1436], [644, -1436]], { maxT: 3 });
  check('N4 A\'s vent grille whole holds you on A (it must be shot first, as in CS2)', !r.done && r.minZ > -420, `lowest feet ${r.minZ.toFixed(1)}`); }
setGrilles(true);
// Back in from the tunnels: a jump or a crouch-jump from 16–72 HU out gets you into each mouth (32 HU up, under its lintel).
for (const [name, from, dir, face, inside] of [['secret mouth', [648, -1640], [0, 1], h => -1536 - h[1], q => q[1] > -1525], ['ramp mouth', [1160, -1372], [-1, 0], h => h[0] - 1068, q => q[0] < 1040]]) for (const mode of ['jump', 'crouch-jump']) { const miss = [];
  for (let jd = 16; jd <= 72; jd += 8) { const [x, z] = G(...from), s = MV.createMoveState(gy(-640)); s.x = x; s.z = z; s.y = MV.groundAt(boxes, x, z, s.y); const w = [dir[0], -dir[1]]; let jumped = false, ok = false;
    for (let t = 0; t < 128 * 3 && !ok; t++) { const j = !jumped && face(toH(s.x, s.z, s.y)) <= jd; if (j) jumped = true; MV.moveStep(s, { wish: w, look: w, weapon: 'knife', jump: j, duck: mode === 'crouch-jump' && jumped && !s.onGround }, world, T); const q = toH(s.x, s.z, s.y); if (s.onGround && Math.abs(q[2] + 608) < 3 && inside(q)) ok = true; }
    if (!ok) miss.push(jd); }
  check(`N5 into the ${name} from the tunnel: a ${mode} from 16–72 HU out gets in`, !miss.length, miss.length ? 'missed from ' + miss.join(', ') + ' HU' : ''); }
// The shaft's ladder: from the ducts up to A (standing, and crouched once off it).
for (const duck of [false, true]) { const [x, z] = G(470, -1436), s = MV.createMoveState(gy(-608)); s.x = x; s.z = z; s.y = MV.groundAt(boxes, x, z, s.y + 1e-3); let phase = 0, lad = false;
  for (let t = 0; t < 128 * 8 && phase < 2; t++) { const h = toH(s.x, s.z, s.y); lad ||= !!s.onLadder; if (h[2] > -420 && phase === 0) phase = 1; const wish = phase ? [0, -1] : [-1, 0];
    MV.moveStep(s, { wish, look: wish, pitch: phase ? 0 : .6, weapon: 'knife', duck: duck && phase === 1 }, world, T); const q = toH(s.x, s.z, s.y); if (s.onGround && q[1] > -1392 && Math.abs(q[2] + 416) < 2) phase = 2; }
  check(`N6 the shaft's ladder climbs from the ducts back up to A (${duck ? 'crouching' : 'standing'} off its top)`, lad && phase === 2); }
// The east duct's groove (b15 root cause 1: bsp-map.js trimOf — a 3.5-unit groove in its wall at −596…−592 left an
// untrimmed 4-unit ledge 8 HU out into the duct at shin height: the body stepped onto it and wedged its head in the roof).
{ let worst = -Infinity, n = 0; for (let hx = 796; hx <= 868; hx += 8) for (const hy of [-1388, -1380, -1372]) for (const w of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const [x, z] = G(hx, hy), s = MV.createMoveState(gy(-608)); s.x = x; s.z = z; s.y = MV.groundAt(boxes, x, z, s.y + 1e-3); if (Math.abs(toH(0, 0, s.y)[2] + 608) > 1) continue; n++; for (let t = 0; t < 64; t++) { MV.moveStep(s, { wish: w, look: w, weapon: 'knife' }, world, T); worst = Math.max(worst, toH(0, 0, s.y)[2]); } }
  check('N7 the east duct\'s wall groove lifts nobody onto a ledge: walking every way along it the feet stay within 4 HU of the duct\'s floor (−608; the old ledge put them at −596, the head in the roof — the 4-unit sliver at the wall\'s foot is the columns\' floor, as before)', n > 20 && worst <= -603.9, `${n} walks, highest feet ${worst.toFixed(1)}`); }
// What the vents' floor is made of, and how it steps.
{ const sv = M.surfaceAt(...G(600, -1436), gy(-608)), st = M.surfaceAt(...G(648, -1600), gy(-640)), ev = SND.EVENTS['step.metalvent'], lv = SND.EVENTS['land.metalvent'];
  check('N8 the vents\' floor steps as CS2\'s metal vent (its own CS2 surface property, metalvent), the tunnels\' as concrete', sv === 'metalvent' && st === 'concrete', `${sv} / ${st}`);
  check('N8 …CS2\'s events: CT_MetalVent.StepLeft / Land_MetalVent.StepLeft (and the grates\' CT_MetalGrate)', ev?.cs === 'CT_MetalVent.StepLeft' && lv?.cs === 'Land_MetalVent.StepLeft' && SND.EVENTS['step.metalgrate']?.cs === 'CT_MetalGrate.StepLeft', `${ev?.cs} · ${lv?.cs}`);
  SND.setGdOverrides({ 'step.metal': { files: ['cs2:player/footsteps/metal_solid_40'] } }); const fb = SND.gdEvent('step.metalvent');
  SND.setGdOverrides({ 'step.metal': { files: ['cs2:player/footsteps/metal_solid_40'] }, 'step.metalvent': { files: ['cs2:player/footsteps/metal_auto_01'] } }); const own = SND.gdEvent('step.metalvent'); SND.setGdOverrides({});
  check('N8 …until CS2\'s vent steps are imported they sound as CS2\'s solid metal; imported, as themselves', fb?.files?.[0] === 'cs2:player/footsteps/metal_solid_40' && own?.files?.[0] === 'cs2:player/footsteps/metal_auto_01', `${fb?.files?.[0]} → ${own?.files?.[0]}`); }
// Every map: its zones, their build cost, and the hull's cost per call (in a zone and out of one).
{ const rows = []; let ok = true;
  for (const id of ['nuke', 'ancient', 'anubis', 'cache', 'dust2', 'inferno', 'mirage', 'overpass']) { const f = mapFile(id); if (!f) { rows.push(id + ' (no file)'); continue; }
    const t0 = performance.now(); if (id !== 'nuke') AM.useMapFile(id, f.buf); const m = AM.ARENA_MAPS[id]; void m.columns; const ms = id === 'nuke' ? NaN : performance.now() - t0, z = m.hullZones, bx = AM.mapBoxes(m, 0, 0);
    if (!z || !z.cells.size) { ok = false; rows.push(id + ' NO ZONES'); continue; }
    const keys = [...z.cells.keys()], pts = keys.slice(0, 2000).map(k => { const c = k % z.cols, r = (k / z.cols) | 0, a = z.cells.get(k); return [(c * 16 + 8) * z.U - z.W / 2, (r * 16 + 8) * z.U - z.D / 2, a[0] + 24 * z.U]; });
    let sink = 0; const N = 200000, t1 = performance.now(); for (let i = 0; i < N; i++) { const p = pts[i % pts.length]; sink += bx.hull(p[0], p[1], p[2], p[2] + MOVE.step, p[2] + MOVE.height); } const inUs = (performance.now() - t1) * 1000 / N;
    const t2 = performance.now(); for (let i = 0; i < N; i++) sink += bx.hull(-W / 2 + (i % 997) * .37, -D / 2 + (i % 991) * .41, 1e4, 1e4 + 1, 1e4 + 2); const outUs = (performance.now() - t2) * 1000 / N;
    rows.push(`${id} ${z.vents}+${z.tight} floors, ${z.cells.size} cells, ${z.lines.size} lines (${(z.vals.length * 4 / 1024).toFixed(0)} KB), map built in ${ms === ms ? ms.toFixed(0) + ' ms' : '(loaded above)'}, hull ${inUs.toFixed(2)} µs in a zone / ${outUs.toFixed(3)} µs out${sink < -1 ? '' : ''}`);
    if (inUs > 20) ok = false; }
  check('N9 every map builds its hull zones (vents, doorways, narrow ways) and the hull costs a few µs a call in one, next to nothing out of one', ok, '\n    ' + rows.join('\n    ')); }
console.log(`${fail ? 'FAIL' : 'PASS'}: Nuke vents · ${pass}/${pass + fail}`); process.exit(fail ? 1 : 0);
