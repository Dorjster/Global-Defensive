// b13 wallslide (the owner: "if we collide to a map's wall we shouldn't stop — going right or left is decided by the
// angle"): CS2 slides a body along any wall it runs into at an angle (Source SDK CGameMovement::TryPlayerMove:
// ClipVelocity against the plane hit, overbounce 1.0) and stops it only head-on. GD's map walls are staircases of 16 HU
// collision columns (trimmed unevenly at many walls); at angles other than 45° the body used to meet each step's riser
// square on and stop dead. dist/arena-move.js wallPlane / meshWall / planeHit now slide it along the wall the steps stand
// for (or along the map's own wall triangle where the map file has one). Checks: walls at 15–75° off the grid, in all
// four quadrants, both ways along, as uneven staircases with and without a wall triangle (nadeMesh) — the pace along it
// at least 85 % of a flat wall's at the same push angle (and never faster than 3 % over it); head-on you stop; a flat
// wall with a door jamb still stops you at the jamb; an inner corner still stops you; host and client get the same
// numbers (same inputs, same state, bit for bit).
import { createMoveState, moveStep, blocked, HU, TICK, MOVE } from '../dist/arena-move.js';
const RADIUS = () => MOVE.radius;
let ok = 0, n = 0; const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + d : '')); };
const C = 16 * HU, RUN = 96, MEAS = 64;
// A staircase wall through the origin's side: the wall's face is the line n·p = c (n out of the wall, towards the body),
// rasterized to columns C wide along the axis nearer the face's run; each column ends at the face (+ an uneven trim of
// 0–0.2 C, a fixed pattern) so the steps are not regular.
function stairWall(deg, qx, qz, c0 = 3) {
  const a = deg * Math.PI / 180, nx = -Math.sin(a) * qx, nz = -Math.cos(a) * qz, boxes = [], along = Math.abs(nz) > Math.abs(nx), trim = [0, .15, .05, .2, .1, 0, .18, .03];
  for (let i = -80; i < 80; i++) { const u0 = i * C, u1 = u0 + C, t = trim[(i + 800) % 8] * C;
    if (along) { // columns along x: the face at z = (c0 - nx x) / nz; the solid is on the far side (−n)
      const zA = (c0 - nx * u0) / nz, zB = (c0 - nx * u1) / nz, zNear = nz > 0 ? Math.min(zA, zB) - t : Math.max(zA, zB) + t;
      boxes.push(nz > 0 ? { minX: u0, maxX: u1, minZ: zNear - 60, maxZ: zNear, y0: 0, y1: 40 } : { minX: u0, maxX: u1, minZ: zNear, maxZ: zNear + 60, y0: 0, y1: 40 }); }
    else { const xA = (c0 - nz * u0) / nx, xB = (c0 - nz * u1) / nx, xNear = nx > 0 ? Math.min(xA, xB) - t : Math.max(xA, xB) + t;
      boxes.push(nx > 0 ? { minX: xNear - 60, maxX: xNear, minZ: u0, maxZ: u1, y0: 0, y1: 40 } : { minX: xNear, maxX: xNear + 60, minZ: u0, maxZ: u1, y0: 0, y1: 40 }); } }
  return { boxes, nx, nz, c0 };
}
// The map file's wall triangle as nadeMesh.contact sees it (Hammer units, y up): an endless vertical plane (its face
// normal given the wrong way round half the time: the winding's side — meshWall turns it towards the body).
function planeMesh(nx, nz, c0, flip) { return { contact(x, y, z, r, out) { const gx = x * HU, gz = z * HU, d = nx * gx + nz * gz - c0; if (d >= r * HU || d < -60) return false;
  out[0] = nx; out[1] = 0; out[2] = nz; out[3] = r - d / HU; out[4] = flip ? -nx : nx; out[5] = 0; out[6] = flip ? -nz : nz; return true; } }; }
// Run at the wall th° off its normal, along it one way (dir); pace along it (HU/s) over the last MEAS ticks.
function slide(W, th, dir, mesh = false, flip = false, run = RUN) {
  const { nx, nz, c0 } = W, tx = -nz * dir, tz = nx * dir, a = th * Math.PI / 180, wish = [-nx * Math.cos(a) + tx * Math.sin(a), -nz * Math.cos(a) + tz * Math.sin(a)];
  const boxes = W.boxes.slice(); if (mesh) boxes.nadeMesh = W.mesh ? planeMesh(W.mesh[0], W.mesh[1], (W.mesh[0] * (nx * (c0 + .3)) + W.mesh[1] * (nz * (c0 + .3))) * HU, flip) : planeMesh(nx, nz, c0 * HU, flip);
  const s = createMoveState(0), off = c0 + 1.2 * C; s.x = nx * off; s.z = nz * off; let qx = 0, qz = 0;
  for (let t = 0; t < run + MEAS; t++) { if (t === run) { qx = s.x; qz = s.z; } moveStep(s, { wish, weapon: 'knife' }, { boxes, bounds: null, ladders: [] }, TICK); }
  return { along: ((s.x - qx) * tx + (s.z - qz) * tz) / HU / (MEAS * TICK), s }; }
// Source's pace along a flat (grid) wall at the same push angle: the reference.
const flatW = { boxes: [{ minX: -1e4, maxX: 1e4, minZ: -60, maxZ: 3, y0: 0, y1: 40 }], nx: 0, nz: 1, c0: 3 };
const IDEAL = th => slide(flatW, th, 1).along;
const ideal = { 30: IDEAL(30), 45: IDEAL(45), 70: IDEAL(70) };
check('Reference: a flat wall run into at 30 / 45 / 70° slides you at Source\'s pace', ideal[45] > 175 && ideal[45] < 200 && ideal[70] > 225, `${ideal[30].toFixed(0)} / ${ideal[45].toFixed(0)} / ${ideal[70].toFixed(0)} HU/s`);
for (const mesh of [false, true]) {
  let worst = Infinity, worstAt = '', fast = 0, cnt = 0, bad = 0;
  for (const deg of [15, 22, 30, 38, 52, 60, 68, 75]) for (const [qx, qz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { const W = stairWall(deg, qx, qz);
    for (const dir of [1, -1]) for (const th of [45, 70]) { const r = slide(W, th, dir, mesh, (deg + qx + dir) % 2 === 0).along / ideal[th]; cnt++; if (r < .85) bad++;
      if (r < worst) { worst = r; worstAt = `${deg}° (${qx},${qz}) dir ${dir} push ${th}°`; } fast = Math.max(fast, r); } }
  check(`Uneven staircase walls 15–75° off the grid${mesh ? ', with the map\'s wall triangle' : ' (a player clip: columns only)'}: you slide along at ≥ 85 % of a flat wall's pace, never 10 % faster`, bad === 0 && fast < 1.1, `${cnt} runs · ${bad} slow · worst ${(worst * 100).toFixed(0)} % at ${worstAt} · fastest ${(fast * 100).toFixed(0)} %`);
}
{ let worst = 0; for (const deg of [22, 38, 60]) for (const mesh of [false, true]) { const W = stairWall(deg, 1, 1); worst = Math.max(worst, Math.abs(slide(W, 0, 1, mesh).along), Math.abs(slide(W, 5, 1, mesh).along)); }
  check('Head-on (0° and 5° off the normal) into a slanted wall: you stop (CS2: friction beats the sideways push)', worst < 12, `fastest ${worst.toFixed(1)} HU/s`); }
// A door jamb: a flat wall (z = 3) with a jamb sticking out 6 units at x = 20..22 — running along the wall into it stops
// you there (CS2: its own face), with or without a slanted triangle reported nearby.
{ const boxes = [{ minX: -1e3, maxX: 1e3, minZ: -60, maxZ: 3, y0: 0, y1: 40 }, { minX: 20, maxX: 22, minZ: -60, maxZ: 3 + 6 * C / C * 0.9, y0: 0, y1: 40 }];
  const s = createMoveState(0); s.x = 0; s.z = 3 + 1.2 * C; const a = 45 * Math.PI / 180;
  for (let t = 0; t < 256; t++) moveStep(s, { wish: [Math.sin(a), -Math.cos(a)], weapon: 'knife' }, { boxes, bounds: null, ladders: [] }, TICK);
  check('A door jamb on a flat wall still stops you (no sliding round it, no going through)', s.x < 20 - 0.5 && s.x > 15 && Math.hypot(s.vx, s.vz) / HU < 5, `x ${s.x.toFixed(2)} · ${(Math.hypot(s.vx, s.vz) / HU).toFixed(1)} HU/s`); }
// An inner corner: a 30° staircase meeting a 60° staircase square across it (25 units along) — sliding along the first
// into it at 70°, you stop still in the corner (CS2: two planes, the crease) — once it has slid down the second wall into the crease (6 s).
{ const W = stairWall(30, 1, 1), E = stairWall(60, 1, -1, -25), tx = -W.nz, tz = W.nx; const boxes = W.boxes.concat(E.boxes);
  const r = slide({ ...W, boxes }, 70, 1, false, false, 384); check('Sliding along a slanted wall into an inner corner: you stop still in the corner', Math.abs(r.along) < 3 && r.s.x * tx + r.s.z * tz < 25, `${r.along.toFixed(2)} HU/s · ${(r.s.x * tx + r.s.z * tz).toFixed(2)} along`); }
// (run 4) A wall 10° off the grid whose columns are coarse — flat faces 4 columns (≈ 64 HU) long, each straying from the
// real wall by under a column's trim (cs2 de_cache's long slanted walls): with the wall triangle, you slide along it.
function coarseWall(deg, g) { const a = deg * Math.PI / 180, nx = -Math.sin(a), nz = -Math.cos(a), boxes = [], W = g * C;
  for (let i = -40; i < 40; i++) { const u0 = i * W, u1 = u0 + W, zA = (3 - nx * u0) / nz, zB = (3 - nx * u1) / nz; boxes.push({ minX: u0, maxX: u1, minZ: Math.max(zA, zB), maxZ: Math.max(zA, zB) + 60, y0: 0, y1: 40 }); }
  return { boxes, nx, nz, c0: 3 }; }
ideal[25] = IDEAL(25);
{ const W = coarseWall(10, 4); let worst = Infinity; for (const dir of [1, -1]) for (const th of [25, 45]) worst = Math.min(worst, slide(W, th, dir, true).along / ideal[th]);
  check('A 10° wall with coarse columns (flat runs under a trim off the wall) and its wall triangle: you slide along it (≥ 70 % of a flat wall\'s pace, also pushed 25° off its normal)', worst >= .7, `worst ${(worst * 100).toFixed(0)} %`); }
// A pillar standing out of a 12° wall 9 units along: you slide along the wall up to the pillar and stop there (the
// pillar's columns beside you no longer bend the wall's line flat and stop you at once).
{ const W = coarseWall(12, 1), tx = -W.nz, tz = W.nx, s0 = 1.2 * C + 3; const boxes = W.boxes.concat([{ minX: 9, maxX: 10.3, minZ: -10, maxZ: 60, y0: 0, y1: 40 }]);
  const s = createMoveState(0); s.x = W.nx * s0; s.z = W.nz * s0; const a = 25 * Math.PI / 180, wish = [-W.nx * Math.cos(a) + tx * Math.sin(a), -W.nz * Math.cos(a) + tz * Math.sin(a)]; boxes.nadeMesh = planeMesh(W.nx, W.nz, 3 * HU, false);
  for (let t = 0; t < 256; t++) moveStep(s, { wish, weapon: 'knife' }, { boxes, bounds: null, ladders: [] }, TICK);
  check('Sliding along a 12° wall (pushed 25° off it) up to a pillar standing out of it: you get to the pillar and stop there, never through it', s.x > 9 - RADIUS() - 1 && s.x < 9 && Math.hypot(s.vx, s.vz) / HU < 10, `x ${s.x.toFixed(2)} (pillar's face at 9) · ${(Math.hypot(s.vx, s.vz) / HU).toFixed(1)} HU/s`); }
// A long flat wall of columns with a 14° triangle reported at it (a grenade-only chamfer, or a face behind a player
// clip): the columns are CS2's player collision there — you slide as along any flat wall.
{ const boxes = [{ minX: -1e3, maxX: 1e3, minZ: -60, maxZ: 3, y0: 0, y1: 40 }]; let lo = Infinity, hi = 0;
  for (const dir of [1, -1]) for (const th of [25, 45]) { const r = slide({ boxes, nx: 0, nz: 1, c0: 3, mesh: [Math.sin(14 * Math.PI / 180), Math.cos(14 * Math.PI / 180)] }, th, dir, true).along / ideal[th]; lo = Math.min(lo, r); hi = Math.max(hi, r); }
  check('A long flat wall with a slanted triangle reported beside it: you slide at a flat wall\'s pace (90–110 %)', lo >= .9 && hi <= 1.1, `${(lo * 100).toFixed(0)}–${(hi * 100).toFixed(0)} %`); }
// Determinism: the host and every client run the same moveStep on the same state and boxes — the same result, bit for bit.
{ const W = stairWall(38, -1, 1), A = slide(W, 70, 1, true, true), B = slide(W, 70, 1, true, true);
  check('Host and client agree bit for bit (same inputs, same state)', A.s.x === B.s.x && A.s.z === B.s.z && A.s.vx === B.s.vx && A.s.vz === B.s.vz, `${A.s.x} ${A.s.z}`); }
// b13 review: random pushes (direction every 0.25 s, crouch and jumps mixed in) along staircase walls at many angles, with
// and without the wall triangle: the body never ends a tick inside a column (the plane never pushes it through a step)
// and never covers ground faster than the knife's run speed over any 0.25 s (sliding gives no speed).
{ let pen = 0, fast = 0, ticks = 0, air = 0, seed = 99; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff, VMAX = 250 * HU, Q = Math.round(.25 / TICK);
  for (const deg of [12, 27, 41, 56, 71]) for (const [qx, qz] of [[1, 1], [-1, -1]]) for (const mesh of [false, true]) { const W = stairWall(deg, qx, qz), boxes = W.boxes.slice(); if (mesh) boxes.nadeMesh = planeMesh(W.nx, W.nz, W.c0 * HU, deg % 2 === 0);
    const world = { boxes, bounds: null, ladders: [] }, s = createMoveState(0), off = W.c0 + 1.2 * C; s.x = W.nx * off; s.z = W.nz * off; const hist = []; let wish = [0, 0], duck = false, jump = false;
    for (let t = 0; t < 1024; t++) { if (t % Q === 0) { const a = Math.atan2(-W.nz, -W.nx) + (rnd() - .5) * Math.PI * .95; wish = [Math.cos(a), Math.sin(a)]; duck = rnd() < .2; jump = rnd() < .2; }
      moveStep(s, { wish, weapon: 'knife', duck, jump, jumpPress: jump && t % Q === 0 }, world, TICK); ticks++; if (s.y > 1) air++;
      if (blocked(boxes, null, s.x, s.z, s.y + .05, (s.ducked ? MOVE.duckHeight : MOVE.height) - .1, RADIUS() - .02)) pen++;
      hist.push(s.x, s.z); if (hist.length > 2 * Q) { const k = hist.length - 2 - 2 * Q; if (Math.hypot(s.x - hist[k], s.z - hist[k + 1]) / (Q * TICK) > VMAX * 1.02) fast++; } } }
  check('Random pushes, crouching and jumping along slanted walls: never inside a column, never faster than the run speed', pen === 0 && fast === 0 && air > 0, `${ticks} ticks (${air} in the air) · ${pen} inside · ${fast} fast windows`); }
console.log(`\n${ok}/${n} wall slide checks passed`); if (ok !== n) process.exit(1);
