// 1.9.5 way out of the map — the real movement code on the real CS2 map files (tests/lib/maps-dir.mjs):
//   · Mirage's ladder under the palace: its wall is one line of a one-face sheet, hollow behind; the importer's rung
//     clearing took it (the ladder's own 16-unit column) — walking into the ladder looking down went through the wall,
//     down the hollow onto the map's bottom plane and on under the map (cs2-map.js ladderBackFix: the one-line wall).
//   · Overpass's rock banks: one-face sheets steeper than 4 in 8, no solid at all in the game's columns — a running
//     jump went through them onto the bottom plane (bsp-map.js underOf: the ground has no underside).
//   · every ladder of every map, walked into from both faces at three places, looking down, level and up: nobody ends
//     on the bottom plane.
//   · at a grid of places under every map, a crouched body on the bottom plane has no room unless the map's own solid
//     reaches the bottom there (a real lowest floor).
import assert from 'node:assert'; import { mapFile, skipLoud } from './lib/maps-dir.mjs';
const AM = await import('../dist/arena-maps.js'), MV = await import('../dist/arena-move.js'), CM = await import('../dist/cs2-map.js');
const IDS = ['mirage', 'overpass', 'nuke', 'cache', 'dust2', 'inferno', 'ancient', 'anubis']; let n = 0, maps = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
function load(id) { const mf = mapFile(id); if (!mf) return null; AM.useMapFile(id, mf.buf); const M = AM.ARENA_MAPS[id], Hm = M.hammer, [W, D] = M.size, U = Hm.U, boxes = AM.mapBoxes(M, 0, 0);
  for (const b of [...(boxes.movers || []), ...(boxes.bodyMovers || [])]) b.off = b.mat === 'door' ? true : b.mat === 'glass' ? (b.base || b.role) !== 'shut' : true;
  const world = { boxes, bounds: { minX: -W / 2, maxX: W / 2, minZ: -D / 2, maxZ: D / 2 }, ladders: (M.ladders || []).map(([a, b, c, d, y0, y1]) => ({ minX: a, maxX: b, minZ: c, maxZ: d, y0, y1 })), others: [] };
  return { M, Hm, U, boxes, world, raw: CM.parseCs2Map(mf.buf), G: (hx, hy) => [(hx - Hm.x0) * U - W / 2, (Hm.y1 - hy) * U - D / 2], gy: hz => (hz - Hm.zLow) * U, toH: (x, z, y) => [(x + W / 2) / U + Hm.x0, Hm.y1 - (z + D / 2) / U, y / U + Hm.zLow] }; }
// forward held toward (tx, ty) for `secs`, the eyes at `pd` degrees; → where the body ends (Hammer units)
function walk(L, from, to, pd, secs = 5) { const [x0, z0] = L.G(from[0], from[1]), [tx, tz] = L.G(to[0], to[1]), g = MV.groundAt(L.boxes, x0, z0, L.gy(from[2] + 18)), s = MV.createMoveState(g); s.x = x0; s.z = z0;
  for (let t = 0; t < secs * 128; t++) { const dx = tx - s.x, dz = tz - s.z, d = Math.hypot(dx, dz) || 1, w = [dx / d, dz / d]; MV.moveStep(s, { wish: w, look: w, pitch: pd * Math.PI / 180, weapon: 'knife' }, L.world, 1 / 128); }
  return L.toH(s.x, s.z, s.y); }
// a run at 250 and a crouch-jump along (dx, dy); → where it lands
function jump(L, from, dir) { const [x0, z0] = L.G(from[0], from[1]), y0 = MV.groundAt(L.boxes, x0, z0, L.gy(from[2] + 18)), s = MV.createMoveState(y0), k = Math.hypot(...dir), d = [dir[0] / k, -dir[1] / k]; s.x = x0; s.z = z0; s.vx = d[0] * 250 * MV.HU; s.vz = d[1] * 250 * MV.HU;
  for (let t = 0; t < 160; t++) { MV.moveStep(s, { wish: d, look: d, weapon: 'knife', jump: t < 2, jumpPress: t === 0, duck: t > 0 && t < 80 }, L.world, 1 / 64); if (t > 3 && s.onGround) break; } return L.toH(s.x, s.z, s.y); }
for (const id of IDS) { const L = load(id); if (!L) { skipLoud(`gd-way-out: no CS2 map file for ${id}`); continue; } maps++; const zl = L.Hm.zLow, onBottom = h => h[2] <= zl + 1;
  if (id === 'mirage') { for (const pd of [-30, -60]) { const h = walk(L, [100, -1972, -166], [400, -1972], pd); ok(!onBottom(h) && h[0] < 172, `mirage: walking into the palace ladder looking ${-pd}° down stays this side of its wall (ends ${h.map(Math.round)})`); }
    const up = walk(L, [100, -1972, -166], [400, -1972], 30, 3); ok(up[2] > -60 && up[0] < 172, `mirage: the ladder is still climbed (ends ${up.map(Math.round)})`);
    for (const y of [-1996, -1972, -1948]) ok(L.raw.solidSpans(0, 172, y, -160, -10).some(([b, t]) => b <= -150 && t >= -20), `mirage: the wall behind the ladder stands on line 172, ${y}`); }
  if (id === 'overpass') for (const [from, dir] of [[[-272, 176, 6], [1, -1]], [[-1600, 336, 18], [0, 1]], [[-1664, 328, 32], [-1, -.4]], [[-176, -1072, 30], [0, 1]], [[-256, -1200, 66], [1, 1]]]) { const h = jump(L, from, dir); ok(!onBottom(h), `overpass: a running jump from ${from} along ${dir} does not land on the bottom plane (lands ${h.map(Math.round)})`); }
  // every ladder, both faces
  (L.raw.ladderBoxes || []).forEach((B, li) => { const a = B.maxs[0] - B.mins[0] < B.maxs[1] - B.mins[1] ? 0 : 1, b = 1 - a, mid = (B.mins[a] + B.maxs[a]) / 2; let bad = '';
    for (const sg of [1, -1]) for (const f of [.2, .5, .8]) for (const pd of [-30, 0, 30]) { const p = [0, 0, B.mins[2] + 12], q = [0, 0]; p[a] = mid + sg * 56; q[a] = mid - sg * 300; p[b] = q[b] = B.mins[b] + f * (B.maxs[b] - B.mins[b]);
      const [x0, z0] = L.G(p[0], p[1]), g = MV.groundAt(L.boxes, x0, z0, L.gy(B.mins[2] + 30)); if (Math.abs(g / L.U + zl - B.mins[2]) > 40 || MV.blocked(L.boxes, null, x0, z0, g)) continue;
      const h = walk(L, p, q, pd); if (onBottom(h) && !L.raw.solidSpans(0, Math.floor(h[0] / 8) * 8 + 4, Math.floor(h[1] / 8) * 8 + 4, zl - 8, zl + 2).length) bad += ` side ${sg} at ${f} pitch ${pd} → ${h.map(Math.round)};`; }
    ok(!bad, `${id}: ladder ${li} (${B.mins.map(Math.round)} → ${B.maxs.map(Math.round)}) leads nobody onto the bottom plane:${bad}`); });
  // under the map: no room on the bottom plane where two or more of a column's four lines have their lowest solid well over it (a step and more: no lowest floor of the map)
  { const m = L.raw.models[0]; let open = 0, all = 0; for (let y = Math.ceil(m.mins[1] / 16) * 16 + 40; y < m.maxs[1] - 32; y += 48) for (let x = Math.ceil(m.mins[0] / 16) * 16 + 40; x < m.maxs[0] - 32; x += 48) { let over = 0;
      for (const [dx, dy] of [[-4, -4], [4, -4], [-4, 4], [4, 4]]) { const sp = L.raw.solidSpans(0, x + dx, y + dy, -1e5, 1e5); if (sp.length && sp[0][1] > zl + 24) over++; } if (over < 2) continue;
      all++; const [gx, gz] = L.G(x, y); if (!MV.blocked(L.boxes, null, gx, gz, 0, MV.MOVE.duckHeight)) open++; }
    ok(all > 1000 && open === 0, `${id}: under the map a crouched body has no room on the bottom plane (${open} of ${all} places open)`); }
}
console.log(maps ? `PASS: way out of the map · ${n} checks · ${maps} maps` : 'SKIP: way out of the map (no CS2 map files)');
