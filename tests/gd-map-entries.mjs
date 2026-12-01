// CS2's entries on the eight maps — doors, vents and their covers, breakable windows — usable as CS2's own player hull uses
// them (b11 maps · entries, the report "on cache vent is non goable"). Part one, always: the collision attributes the importer
// now honours (tools/maps/phys-surfaces.mjs --attrs: a triangle CS2 makes not solid to players — "InteractExclude player",
// a bullets-only detail mesh — is no wall for players; one not solid to thrown grenades none for grenades), on a made-up
// physics dump. Part two, with the map files (user-maps/, $GD_MAPS or the app's maps folder; skipped without them): each
// passage CS2's hull goes through (found with CS2's own triangles, its 32-unit hull standing 72 / crouched 54, an 18-unit
// step and a crouch-jump — scratch tooling, the CS2 export isn't in the repo; this keeps its findings) walked by GD's body
// (arena-move.js moveStep, 128 Hz, W held, crouched where CS2's hull is): a door opened, a cover or window broken (the
// round's map state, arena-maps.js applyMapState). And shut / whole, none of them lets a body through.
//   Cache: its vent — mid → vent room through cover 2 (545,−169) crouched, vent room → B through cover 1 (374,−276), a drop
//          (models/de_cache_s2/newvent: prop_data health 1 — before, both covers were walls for good); its door; Long A's
//          west doorway as wide as CS2's (open span y 2118…2214: the hull stands at 2134…2198); no "pane" made of the
//          bullets-only detail mesh (613 before: the doorway "glass" there is metal by CS2's own surface).
//   Nuke:  B's double doors, Decon's and the Hut's; A's vent dropped into from A through the slats down its shaft (−608);
//          B's Observation windows (nuke_window_93x76, prop_data health 1) crouch-jumped through once broken.
//   Mirage: both sheet-metal vent covers crawled through. Overpass's and Inferno's doors.
//   node tests/gd-map-entries.mjs
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import os from 'node:os'; import path from 'node:path';
import { fileURLToPath } from 'node:url';
const REPO = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');
let n = 0; const ok = (name, c, d = '') => { n++; assert(c, name + (d ? ' · ' + d : '')); };

// ── Part one: collision attributes (phys-surfaces.mjs attrBits / attrRuns / attrFlags) ──
{ const PS = await import(REPO + '/tools/maps/phys-surfaces.mjs');
  ok('attrBits: "exclude player" → NOPLAYER, "exclude csgo_thrown_grenade" → NOGRENADE, both, none', PS.attrBits({ ex: ['player'] }) === PS.NOPLAYER && PS.attrBits({ ex: ['csgo_thrown_grenade'] }) === PS.NOGRENADE && PS.attrBits({ ex: ['csgo_thrown_grenade', 'player'] }) === (PS.NOPLAYER | PS.NOGRENADE) && PS.attrBits({ ex: [] }) === 0 && PS.attrBits(null) === 0);
  // two meshes of a made-up dump: mesh 0 (attr 1: bullets only) two triangles, mesh 1 (attr 0: solid to all) one; the glb has
  // their triangles in its own order, plus one of a hull (attr 2: no grenades) and one matched to nothing
  const V0 = new Float32Array([0, 0, 0, 10, 0, 0, 0, 10, 0, 10, 10, 0]), V1 = new Float32Array([0, 0, 50, 10, 0, 50, 0, 10, 50]);
  const phys = { meshes: [{ attr: 1, surf: 0, mats: null, verts: V0, tris: new Uint32Array([0, 1, 2, 1, 3, 2]) }, { attr: 0, surf: 0, mats: null, verts: V1, tris: new Uint32Array([0, 1, 2]) }],
    hulls: [{ attr: 2, surf: 0, verts: new Float32Array([100, 0, 0, 110, 0, 0, 100, 10, 0]) }], hashes: [1], attrs: [{ group: 'a', as: [], ex: [] }, { group: 'b', as: [], ex: ['player', 'csgo_thrown_grenade'] }, { group: 'c', as: [], ex: ['csgo_thrown_grenade'] }] };
  const glb = [{ name: 'physics_group_glass', pos: new Float32Array([10, 0, 0, 0, 10, 0, 0, 0, 0, 10, 10, 0, 0, 0, 50, 10, 0, 50, 0, 10, 50, 100, 0, 0, 110, 0, 0, 100, 10, 0, 7, 7, 7, 8, 7, 7, 7, 8, 7]), idx: new Uint32Array([0, 1, 2, 0, 3, 1, 4, 5, 6, 7, 8, 9, 10, 11, 12]) }];
  const A = PS.attrRuns(glb, phys), dir = mkdtempSync(path.join(os.tmpdir(), 'gd-attrs-'));
  ok('attrRuns: each glb triangle finds its CS2 attribute (by its corners; a hull face by its hull\'s corners)', JSON.stringify(A.meshes[0].runs) === JSON.stringify([[3, 2], [0, 1], [2, 1], [0, 1]]) && A.tagged === 3, JSON.stringify(A.meshes[0].runs));
  writeFileSync(path.join(dir, PS.ATTR_SIDECAR), JSON.stringify({ v: A.v, meshes: A.meshes })); const F = PS.attrFlags(glb, dir)[0];
  ok('attrFlags: the sidecar read back, a byte a triangle', Array.from(F).join() === '3,3,0,2,0', Array.from(F).join());
  ok('attrFlags: a sidecar that doesn\'t fit the export is ignored (every triangle solid to all)', PS.attrFlags([{ ...glb[0], name: 'other' }], dir)[0].every(v => v === 0));
  // the importer: players take the triangles without NOPLAYER, grenades without NOGRENADE; a bullets-only glass piece is no
  // pane; a prop CS2 breaks (its model's prop_data) is a breakable; a non-solid func_button is no wall
  const { readFileSync } = await import('node:fs'), src = readFileSync(REPO + '/tools/maps/import-cs2-map.mjs', 'utf8');
  ok('importer: players\' layer leaves out NOPLAYER triangles, grenades\' NOGRENADE ones', /isLadder\(m\)\)\.map\(m => without\(m, NOPLAYER\)\)/.test(src) && /isSky\(m\)\)\.map\(m => without\(m, NOGRENADE\)\)/.test(src));
  ok('importer: bullets-only glass is no pane; prop_data breakables; non-solid buttons', /every\(t => m\.attr\[t\] & NOPLAYER\)/.test(src) && /prop_data/.test(src) && /spawnflags & 16384/.test(src));
  ok('importer: a near-vertical face\'s top is no "floor over nothing" (no fill up to the next solid: Nuke\'s rafters)', /if \(steepTop\(S, x, y, tp\)\) \{ steepN\+\+; continue; \}/.test(src) && /const steepTop = \(S, x, y, tp\)/.test(src)); }

// ── Part two: the passages on the map files ──
const { mapFile, skipLoud } = await import(REPO + '/tests/lib/maps-dir.mjs'), file = id => mapFile(id)?.buf || null;
const MAPS = ['cache', 'nuke', 'mirage', 'overpass', 'inferno'], have = MAPS.filter(file);
if (!have.length) { skipLoud('Global Defensive map entries (part two)'); console.log(`PASS: Global Defensive map entries · ${n} checks (map files absent: part two skipped)`); process.exit(0); }
const AM = await import(REPO + '/dist/arena-maps.js'), MV = await import(REPO + '/dist/arena-move.js');
// Each passage: [name, path (Hammer feet points), { crouch, jump, open: [[hx, hy] near a door's box middle], broken: [[hx, hy, hz] a breakable's], drop }]
const P = {
  cache: [
    ['vent: mid → vent room through cover 2 (crouched)', [[548, -112, 1746], [548, -200, 1748]], { crouch: true, broken: [[545, -169, 1770]] }],
    ['vent: vent room → B through cover 1 (a drop to 1662)', [[548, -200, 1748], [548, -276, 1748], [420, -276, 1748], [320, -276, 1662]], { broken: [[374, -276, 1770]] }],
    ['door (ch2_door_001), north → south', [[233, 2002, 1688], [233, 2090, 1688]], { open: [[233, 2046]] }],
    ['door, south → north', [[233, 2090, 1688], [233, 2002, 1688]], { open: [[233, 2046]] }],
  ],
  nuke: [
    ['B\'s double doors to Secret (north leaf)', [[1003, -950, -768], [1091, -950, -768]], { open: [[1047, -950]] }],
    ['B\'s double doors to Secret (south leaf)', [[1091, -1010, -768], [1003, -1010, -768]], { open: [[1047, -1010]] }],
    ['Decon\'s door', [[349, -1320, -768], [261, -1320, -776]], { open: [[305, -1320]] }],
    ['the Hut\'s door', [[213, -1280, -416], [301, -1280, -416]], { open: [[257, -1280]] }],
    ['A\'s vent: from A through the slats, down its shaft to the duct', [[448, -1370, -416], [448, -1436, -608]], { broken: [[448, -1402, -380]] }],
    ['B\'s Observation window (north): crouch-jumped through from B\'s side', [[994, -465, -640], [1082, -465, -606]], { crouch: true, jump: true, broken: [[1038, -465, -560]] }],
    ['B\'s Observation window (south): crouch-jumped through', [[994, -559, -640], [1082, -559, -606]], { crouch: true, jump: true, broken: [[1038, -559, -560]] }],
  ],
  mirage: [
    ['vent cover (wall_hole_cover, −1326,−973): crawled through', [[-1370, -973, -168], [-1282, -973, -168]], { crouch: true, broken: [[-1326, -973, -150]] }],
    ['vent cover (wall_hole_b_cover, −1171,−439): crawled through and dropped', [[-1171, -395, -56], [-1171, -483, -168]], { crouch: true, broken: [[-1171, -439, -60]] }],
  ],
  overpass: [['the bathrooms\' metal door', [[-1720, -933, 100], [-1720, -845, 100]], { open: [[-1720, -889]] }]],
  inferno: [['the wooden door', [[316, -365, 96], [316, -277, 97]], { open: [[316, -321]] }]],
};
for (const id of have) { AM.useMapFile(id, file(id)); const M = AM.ARENA_MAPS[id], Hm = M.hammer, [W, D] = M.size, U = Hm.U, boxes = AM.mapBoxes(M, 0, 0);
  const world = { boxes, bounds: { minX: -W / 2, maxX: W / 2, minZ: -D / 2, maxZ: D / 2 }, ladders: (M.ladders || []).map(([a, b, c, d, y0, y1]) => ({ minX: a, maxX: b, minZ: c, maxZ: d, y0, y1 })), others: [] };
  const G = (hx, hy) => [(hx - Hm.x0) * U - W / 2, (Hm.y1 - hy) * U - D / 2], gy = hz => (hz - Hm.zLow) * U, toH = (x, z, y) => [(x + W / 2) / U + Hm.x0, Hm.y1 - (z + D / 2) / U, y / U + Hm.zLow];
  const boxH = m => { const a = toH(m.box[0], m.box[3], m.box[4]), c = toH(m.box[1], m.box[2], m.box[5]); return [a[0], a[1], a[2], c[0], c[1], c[2]]; };
  const moverAt = (p, kind) => { let best = -1, bd = 40; M.movers.forEach((m, i) => { if (kind === 'door' ? m.kind !== 'rotdoor' : m.kind === 'rotdoor') return; const b = boxH(m), d = Math.hypot((b[0] + b[3]) / 2 - p[0], (b[1] + b[4]) / 2 - p[1], p.length > 2 ? (b[2] + b[5]) / 2 - p[2] : 0); if (d < bd) { bd = d; best = i; } }); return best; };
  const walk = (pts, o, state) => { AM.applyMapState(boxes, state); const [x0, z0] = G(pts[0][0], pts[0][1]), s = MV.createMoveState(MV.groundAt(boxes, x0, z0, gy(pts[0][2] + 2))); s.x = x0; s.z = z0; let bad = null;
    for (let k = 1; k < pts.length && !bad; k++) { const A = pts[k - 1], B = pts[k], [bx, bz] = G(B[0], B[1]), [ax, az] = G(A[0], A[1]), L = Math.hypot(bx - ax, bz - az), dir = [(bx - ax) / L, (bz - az) / L]; let still = 0, last = [s.x, s.z], t = 0;
      for (; t < 128 * 5; t++) { const r = [bx - s.x, bz - s.z]; if (Math.hypot(...r) < 6 * U || r[0] * dir[0] + r[1] * dir[1] < 0) break; if (t % 32 === 0) { still = Math.hypot(s.x - last[0], s.z - last[1]) < 2 * U ? still + 1 : 0; last = [s.x, s.z]; }
        const w = [r[0] / Math.hypot(...r), r[1] / Math.hypot(...r)]; MV.moveStep(s, { wish: w, look: w, weapon: 'knife', duck: !!o.crouch, jump: !!o.jump && still > 0 && t % 64 < 2 }, world, 1 / 128); }
      for (let q = 0; q < 256 && !s.onGround; q++) MV.moveStep(s, { wish: [0, 0], look: dir, weapon: 'knife', duck: !!o.crouch }, world, 1 / 128);
      const h = toH(s.x, s.z, s.y), along = ((h[0] - A[0]) * (B[0] - A[0]) + (h[1] - A[1]) * (B[1] - A[1])) / Math.hypot(B[0] - A[0], B[1] - A[1]);
      if (!(along >= Math.hypot(B[0] - A[0], B[1] - A[1]) - 10 && Math.abs(h[2] - B[2]) < 24)) bad = 'leg ' + k + ' stopped at ' + h.map(Math.round).join(','); }
    return bad; };
  for (const [name, pts, o] of P[id]) { const open = (o.open || []).map(p => moverAt(p, 'door')), broken = (o.broken || []).map(p => moverAt(p, 'break'));
    ok(id + ': ' + name + ' — its door / cover is in the map file', open.every(i => i >= 0) && broken.every(i => i >= 0), JSON.stringify({ open, broken }));
    let res = null; for (const side of [1, -1]) { const st = { doors: {}, broken: {} }; for (const i of open) { st.doors[i] = { open: true, side, at: -1e9 }; if (M.movers[i].pair != null) st.doors[M.movers[i].pair] = { open: true, side: side * (M.movers[i].pairFlip || 1), at: -1e9 }; } for (const i of broken) st.broken[i] = 1;
      res = walk(pts, o, st); if (!res) break; }
    ok(id + ': ' + name + ' — walked through as CS2\'s hull goes', !res, res || '');
    const shut = walk(pts, o, { doors: {}, broken: {} }); ok(id + ': ' + name + ' — shut / whole, no way through', !!shut, 'got through'); }
  if (id === 'cache') { for (const m of boxes.movers) m.off = m.mat === 'door' ? true : m.role !== 'shut'; for (const q of boxes.bodyMovers || []) q.off = true;
    const span = []; for (let y = 2100; y <= 2232; y += 4) { const [x, z] = G(514, y), g = MV.groundAt(boxes, x, z, gy(1704)); span.push(MV.blocked(boxes, null, x, z, g) ? '#' : '.'); }
    const free = span.map((c, i) => c === '.' ? 2100 + 4 * i : null).filter(v => v !== null), lo = Math.min(...free), hi = Math.max(...free);
    ok('cache: Long A west doorway as wide as CS2\'s (a standing body\'s middle free over y ≈ 2134…2198, ±8)', Math.abs(lo - 2134) <= 8 && Math.abs(hi - 2198) <= 8, lo + '…' + hi + ' ' + span.join(''));
    ok('cache: no breakable pane made of the bullets-only detail mesh (real glass only: ≤ 140 panes)', M.movers.filter(m => m.pane).length <= 140, M.movers.filter(m => m.pane).length + ' panes');
    const vents = M.movers.filter(m => m.kind === 'break' && m.lookBounds && !m.pane && m.health === 1); ok('cache: its two vent covers are breakables (prop_data health 1, their look the meshes in their box)', vents.length === 2, vents.length); }
  // (review: the rafters beam over A, z −128 — CS2's hull walks it past its post at y −768…−752 on the west side; once the
  // bullets-only flange over the clip ramp beside it left the players' layer, the importer's "floor over nothing" fill
  // stood that ramp up to the clip at z 32, a wall the length of the beam. A near-vertical face's top is no floor now.)
  if (id === 'nuke') { const res = walk([[968, -900, -128], [950, -800, -128], [950, -700, -128], [968, -600, -128]], {}, { doors: {}, broken: {} });
    ok('nuke: the rafters beam over A walked along, past its post on the west side (no wall over the clip ramp)', !res, res || ''); } }
console.log(`PASS: Global Defensive map entries · ${n} checks · maps ${have.join(', ')}`);
