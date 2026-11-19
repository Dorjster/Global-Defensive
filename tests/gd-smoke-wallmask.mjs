// Global Defensive smoke — the wall seams, every class (b15 smoke gap r3; arena-nades.js wallCells / wallSpread / wallMask):
//   the cloud is dense up to the wall's face, whatever the wall — and never on its far side:
//   · A1 a thin wall or a pane with clear air behind it (the leak guard kept its cells empty: a ~12–30 HU seam);
//   · A2 a wall's end, the air round its corner off the cloud;
//   · A3 a wall over a drop behind it (open air below-behind);
//   · B  a lip clipping the cell in front of the wall (the cell solid, the face a cell further: the second ring);
//   · a slanted wall built as a staircase of 16 HU columns (the box grid of the CS2 maps);
//   · host and client: the same bytes and the same mask (no wire change).
// No map files: boxes only.
import assert from 'node:assert/strict';
import { NADES, VOX, SMOKE_MASK, smokeVoxels, setSmokeSolids, smokeDensity } from '../dist/arena-nades.js';
const CLIENT = await import('../dist/arena-nades.js?client');
const B = (minX, maxX, minZ, maxZ, y0, y1) => ({ minX, maxX, minZ, maxZ, y0, y1 });
const solids = g => g.testBoxes || null; setSmokeSolids(solids); CLIENT.setSmokeSolids(solids);
const T0 = 5e9, NOW = T0 + 8000, HU = 2.54 / 16.5, ok = [];
const game = (boxes, nades = []) => { boxes.movers ??= []; return { levels: {}, testBoxes: boxes, combat: { nades, hp: {}, down: {}, clock: NOW }, arena: { bots: [], map: 'wallmask-test' } }; };
const smoke = (id, x, y, z) => ({ id, kind: 'smoke', phase: 'smoke', x, y, z, firedAt: T0 });
const inBox = (bx, x, y, z) => bx.some(b => x > b.minX && x < b.maxX && y > b.y0 && y < b.y1 && z > b.minZ && z < b.maxZ);
const ground = () => B(-300, 300, -300, 300, -4, 0);
// The worst seam in front of a face at z = zf (the cloud on its −z side): over the cloud's inner cells beside it (its outer
// cells are its soft, billowing rim, against a wall as in the open) whose middle is dense, how far short of the face the
// 0.5-density edge stops along +z. `keep(x, y)`: the part of the face looked at.
function seam(g, v, zf, keep) { let n = 0, worst = 0;
  for (let k = 0; k < v.nz; k++) for (let j = 0; j < v.ny; j++) for (let i = 0; i < v.nx; i++) { const c = (k * v.ny + j) * v.nx + i, x = v.x0 + (i + .5) * VOX, y = v.y0 + (j + .5) * VOX, z = v.z0 + (k + .5) * VOX;
    if (v.d[c] === Infinity || v.solid[c] || z > zf || zf - z > 2 * VOX || v.d[c] > v.dFill * .5 || !keep(x, y) || smokeDensity(g, x, y, z, NOW) < .5) continue;
    if (!v.solid[c + v.nx * v.ny] && zf - z > VOX) continue;   // (the cell beside it toward the face: solid, or the face in it)
    n++; let reach = 0; for (let u = 0; z + u <= zf; u += .05) { if (smokeDensity(g, x, y, z + u, NOW) < .5) break; reach = u; } if (process.env.V && zf - z - reach > .4) console.log("  seam at", x.toFixed(1), y.toFixed(1), z.toFixed(1), (zf - z - reach).toFixed(2)); worst = Math.max(worst, zf - z - reach); }
  return { n, worst }; }
// The most smoke in the air (inside no box) of a region: [x0, x1] × [y0, y1] × [z0, z1], every `st` units.
function most(g, bx, x0, x1, y0, y1, z0, z1, st = .25) { let m = 0, at = null; for (let x = x0; x <= x1; x += st) for (let y = y0; y <= y1; y += st) for (let z = z0; z <= z1; z += st) { if (inBox(bx, x, y, z)) continue; const q = smokeDensity(g, x, y, z, NOW); if (q > m) { m = q; at = [x, y, z]; } } return { m, at }; }
const same = (bx, id, x, y, z) => { const a = smokeVoxels(game(bx()), smoke(id, x, y, z)), b = CLIENT.smokeVoxels(game(bx()), smoke(id, x, y, z));
  assert.deepEqual(Buffer.from(b.r8), Buffer.from(a.r8), id + ': host and client, the same bytes'); assert.deepEqual(b.m8 && Buffer.from(b.m8), a.m8 && Buffer.from(a.m8), id + ': host and client, the same mask'); };
const HU1 = q => (q / HU).toFixed(1);

// ── A1: a thin wall (1 unit) and a pane (0.25) with clear air behind, the face anywhere in its cell ──
{ let worst = 0, far = 0, n = 0;
  for (const [t, lbl] of [[1, 'wall'], [.25, 'pane']]) for (let f = 0; f < 3; f += .6) { const zf = 9 + f, bx = () => [ground(), B(-300, 300, zf, zf + t, 0, 80)], s = smoke('a1' + lbl + f, 0, 0, 0), g = game(bx(), [s]), v = smokeVoxels(g, s);
    const r = seam(g, v, zf, () => true); if (process.env.V) console.log(lbl, f.toFixed(1), r.n, HU1(r.worst)); n += r.n; worst = Math.max(worst, r.worst); const q = most(g, bx(), -12, 12, .5, 20, zf + t + .1, zf + t + 4); far = Math.max(far, q.m); if (process.env.V && q.m > 0) console.log("far", lbl, f.toFixed(1), q.m.toFixed(2), q.at);
    if (lbl === 'wall' && f === 0) same(bx, 'a1' + lbl + f, 0, 0, 0); }
  assert(n > 20, `A1: the cloud beside the thin wall (${n} cells)`);
  assert(worst < 1.2, `A1: dense up to a thin wall's / a pane's face, wherever it lies in its cell (worst seam ${HU1(worst)} HU; the leak guard left 12–30 HU)`);
  assert(far === 0, `A1: nothing behind it (density ${far.toFixed(3)} from 0.1 unit past its far face on: the mask is cut on sub-cells, VOX / 4)`);
  ok.push(`A1 thin wall / pane: worst seam ${HU1(worst)} HU over ${n} cells, nothing behind`); }

// ── A2: a wall's end at a corner — a thin wall along x < xe meets a thin wall along z at its end (an L seen from its
// outside: the cloud in front of the first and right of the second); the pocket behind the first, inside the L, is off
// the cloud: the air round the first wall's end ──
{ const zf = 10.2, xe = 4.6, bx = () => [ground(), B(-300, xe, zf, zf + 1, 0, 80), B(xe, xe + 1, zf, zf + 40, 0, 80)], s = smoke('a2', 0, 0, 0), g = game(bx(), [s]), v = smokeVoxels(g, s);
  const r = seam(g, v, zf, x => x < xe - .5), q = most(g, bx(), -12, xe - .1, .5, 20, zf + 1.1, zf + 6);
  assert(r.n > 6 && r.worst < 1, `A2: dense up to the wall by its end (worst seam ${HU1(r.worst)} HU over ${r.n} cells)`);
  assert(q.m === 0, `A2: nothing round its end in the pocket behind it (${q.m.toFixed(3)}${q.at ? ' at ' + q.at.map(u => u.toFixed(2)) : ''})`); same(bx, 'a2', 0, 0, 0);
  ok.push(`A2 wall end at a corner: worst seam ${HU1(r.worst)} HU, nothing round it`); }

// ── A3: a wall on the edge of a drop — behind it the floor is 9 units lower (open air below-behind) ──
{ const zf = 9.6, bx = () => [B(-300, 300, -300, zf + 1, -4, 0), B(-300, 300, zf + 1, 300, -13, -9), B(-300, 300, zf, zf + 1, 0, 80)], s = smoke('a3', 0, 0, 0), g = game(bx(), [s]), v = smokeVoxels(g, s);
  const r = seam(g, v, zf, () => true), q = most(g, bx(), -12, 12, -8.8, 20, zf + 1.02, zf + 5);
  assert(r.n > 10 && r.worst < 1, `A3: dense up to a wall over a drop (worst seam ${HU1(r.worst)} HU over ${r.n} cells)`);
  assert(q.m === 0, `A3: nothing behind it nor down the drop (${q.m.toFixed(3)})`); same(bx, 'a3', 0, 0, 0);
  ok.push(`A3 wall over a drop: worst seam ${HU1(r.worst)} HU`); }

// ── B: a lip 0.7 units high in front of a thick wall — the cells over it solid (the box clips them), the wall's face a
// cell further on ──
{ const zf = 12.6, bx = () => [ground(), B(-300, 300, zf - 3.4, zf, 3, 3.7), B(-300, 300, zf, zf + 9, 0, 80)], s = smoke('b', 0, 0, 0), g = game(bx(), [s]), v = smokeVoxels(g, s);
  let worst = 0, n = 0; for (let x = -9; x <= 9; x += 1.5) for (const y of [4.5, 5.5]) { const z = zf - 3.4 - 1.6; if (smokeDensity(g, x, y, z, NOW) < .5) continue; n++; let reach = 0; for (let u = 0; z + u <= zf; u += .05) { if (smokeDensity(g, x, y, z + u, NOW) < .5 && !inBox(bx(), x, y, z + u)) break; reach = u; } if (process.env.V && zf - z - reach > .4) console.log("  seam at", x.toFixed(1), y.toFixed(1), z.toFixed(1), (zf - z - reach).toFixed(2)); worst = Math.max(worst, zf - z - reach); }
  assert(n > 6 && worst < 1, `B: dense over the lip up to the wall a cell further on (worst seam ${HU1(worst)} HU; the solid rule left up to 30 HU)`); same(bx, 'b', 0, 0, 0);
  ok.push(`B lip in front of a wall: worst seam ${HU1(worst)} HU`); }

// ── a slanted wall: a staircase of 2.46-unit (16 HU) columns, 45° to the grid, 1.6 units thick; behind it, open air ──
{ const bx = () => { const b = [ground()]; for (let q = -12; q <= 12; q++) { const x = q * 2.46, z = 8 - q * 2.46; b.push(B(x, x + 2.46, z, z + 2.46 + 1.6 * Math.SQRT2, 0, 80)); } return b; }, s = smoke('slant', 0, 0, 0), g = game(bx(), [s]);
  let far = 0, at = null; for (let x = -10; x <= 10; x += .25) for (let y = .5; y <= 16; y += .5) for (let u = .05; u <= 3; u += .25) { const zb = 8 - x + 2.46 + 1.6 * Math.SQRT2 + u; if (inBox(bx(), x, y, zb)) continue; const q = smokeDensity(g, x, y, zb, NOW); if (q > far) { far = q; at = [x, y, zb]; } }
  // (the far side measured from the staircase's back plane: its notches are at most one sub-cell, VOX / 4, from that plane)
  let worst = 0, n = 0, sum = 0; for (let x = -6; x <= 6; x += .5) for (const y of [3, 6, 9]) { const z = 8 - x - 4; if (smokeDensity(g, x, y, z, NOW) < .5) continue; n++;
    let face = 0; while (!inBox(bx(), x, y, z + face) && face < 8) face += .05; let reach = 0; for (let u = 0; u <= face; u += .05) { if (smokeDensity(g, x, y, z + u, NOW) < .5) break; reach = u; } worst = Math.max(worst, face - reach); sum += face - reach; }
  // (along z into the staircase: the deepest is a notch's back corner, a 16 HU column deep — 1.9.2 left the same there, a
  // seam of ~1 HU on average along the face; now half that)
  assert(n > 10 && sum / n < .5 && worst < 3.2, `slanted wall: the cloud reaches its staircase (mean seam ${HU1(sum / n)} HU, deepest notch ${HU1(worst)} HU, along z over ${n} cells)`);
  assert(far < .05, `slanted wall: nothing behind it (density ${far.toFixed(3)}${at ? ' at ' + at.map(q => q.toFixed(2)) : ''})`); same(bx, 'slant', 0, 0, 0);
  ok.push(`slanted staircase: mean seam ${HU1(sum / n)} HU, behind it ≤ ${far.toFixed(3)}`); }

// ── open ground: no wall, no mask (the dome as before: tests/gd-smoke-size.mjs) ──
{ const v = smokeVoxels(game([ground()]), smoke('open', 0, 0, 0)); assert(v.m8 === null, 'open ground: no mask'); assert(SMOKE_MASK.k > 0 && SMOKE_MASK.eps > 0 && NADES.smoke.radius > 0, 'the mask\'s scale'); ok.push('open ground: no mask'); }

console.log('PASS: smoke wall seams (b15 r3) · ' + ok.join(' · '));
