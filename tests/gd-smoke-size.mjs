// b15 ITEM 21 — smoke size as in CS2: a cloud 144 HU round and about 150 HU high (GD 1.5–1.9.1 had 164 HU and 30 % more
// height, the owner's earlier choice, now dropped). arena-nades.js · NADES.smoke.radius, SMOKE.vert; every size below
// (the fill's volume budget, its grid, the view's atlas slot, the no-map ellipsoid, the smoke-on-fire reach) comes from them.
//   · the constants: 144 HU, vert .8 (CS2's dome);
//   · open ground: the drawn cloud (density over 5 %) is 144 HU round and ≈ 150 HU high; the rules' sight test (the
//     screen's transmittance, smokeBlocks) blocks about as far (its soft, lumpy edge a little less); lines the 1.9.1 cloud
//     blocked (160 HU up, 158 HU out) now see past it; the fill holds fewer cells (cheaper on every preset);
//   · a scripted host replay: a smoke thrown in a real arena (yard) lands, pops, hides a player at the canister and blocks
//     an eye line 110 HU beside it, not one 145 HU beside it (1.9.1 blocked 140; b15 r3: the cloud now reaches a crate's face 130 HU out); the client's own copy of the module fills the very same cells (LAN: every computer draws the host's cloud).
import assert from 'node:assert/strict';
import { NADES, SMOKE, VOX_UP, smokeVoxels, setSmokeSolids, smokeBlocks, smokeDensity, smokeHides } from '../dist/arena-nades.js';
import { startArena, arenaApply, arenaTick } from '../dist/arena-logic.js';
import { ARENA } from '../dist/facility-layout.js';
import { ARENA_MAPS, mapBoxes } from '../dist/arena-maps.js';
const CLIENT = await import('../dist/arena-nades.js?client');
const HU = 2.54 / 16.5, ok = [], B = (minX, maxX, minZ, maxZ, y0, y1) => ({ minX, maxX, minZ, maxZ, y0, y1 });

// ── the constants ──
assert(Math.abs(NADES.smoke.radius / HU - 144) < .01, 'smoke radius: CS2\'s 144 HU · ' + (NADES.smoke.radius / HU).toFixed(2));
assert(Math.abs(SMOKE.vert - .8) < 1e-9 && VOX_UP > 1 && SMOKE.fill > .85, 'smoke height to width .8 (1.9.1: 30 % taller .91), a step up a little dearer than across, the fill a little fuller');
ok.push('constants: 144 HU, vert .8');

// ── a scripted host replay on a real arena (yard): thrown, lands, pops; who it hides (first: the host's own map boxes,
// arena-logic.js setSmokeSolids, before the open-ground part below swaps in a test floor) ──
{ let t = 5e9; const g = { levels: {} }; startArena(g, { map: 'yard', bots: 0 }, t);
  const cx = ARENA.cx, cz = ARENA.cz + 102, P = (name, x, z) => ({ name, pose: { x, y: 9.7, z, yaw: 0 } }), players = [P('Ann', cx - 40, cz)];
  const tick = ms => { for (let i = 0; i < ms / 50; i++) { t += 50; arenaTick(g, players, .05, t); } };
  tick(2100); arenaApply(g, { type: 'buy-nade', kind: 'smoke' }, 'Ann');
  assert.match(arenaApply(g, { type: 'throw', kind: 'smoke', x: cx, y: 9.7, z: cz, dx: 0, dy: -1, dz: 0, strength: 'short' }, 'Ann', players, t), /Threw/);
  tick(3200); const s = g.combat.nades.find(n => n.kind === 'smoke'); assert.equal(s?.phase, 'smoke', 'the smoke popped');
  const now = t + 2500, ey = s.y + 64 * HU; tick(2500);   // (grown: SMOKE.grow is 1.8 s)
  // someone standing at the canister, looked at from 600 HU off: hidden
  assert(smokeHides(g, s.x + 600 * HU, ey, s.z, s.x, s.y, s.z, false, now) && smokeHides(g, s.x, ey, s.z - 600 * HU, s.x, s.y, s.z, false, now), 'a player at the canister is hidden');
  // two players across the lane, their eye line passing x HU beside the canister: 110 HU — blocked; 140 HU — they see each
  // other (1.9.1's cloud blocked both lines at 140)
  const line = dx => smokeBlocks(g, s.x + dx * HU, ey, s.z - 400 * HU, s.x + dx * HU, ey, s.z + 400 * HU, now);
  assert(line(110) && line(-110), 'an eye line 110 HU beside the canister is blocked');
  // (b15 r3: the crate beside it, its faces 130 HU out, now has the cloud right up to them — the wall seams closed — so a
  // line 10 HU off its face is in the cloud on one side; 145 HU out, clear of the crate's edge, both are open)
  assert(!line(145) && !line(-145) && !line(-140), 'an eye line 145 HU beside it is open (1.9.1 blocked 140)');
  const yard = mapBoxes(ARENA_MAPS.yard, ARENA.cx, ARENA.cz); yard.movers ??= []; CLIENT.setSmokeSolids(() => yard);   // (a client builds the map's boxes from its own copy of the map)
  const v = smokeVoxels(g, s), vc = CLIENT.smokeVoxels(g, { ...s }); assert.deepEqual(Buffer.from(vc.r8), Buffer.from(v.r8), 'the client fills the host\'s cells on the map');
  ok.push('yard replay: thrown, popped; hides a player at the canister; eye lines blocked 110 HU beside it, open at 145 HU; client = host'); }

// ── open ground: what the screen draws and what the rules (the same transmittance, smokeBlocks) block ──
{ const T0 = 5e9, now = T0 + 6000, flat = [B(-300, 300, -300, 300, -4, 0)]; flat.movers = [];
  setSmokeSolids(g => g.testBoxes || null); CLIENT.setSmokeSolids(g => g.testBoxes || null);
  const s = { id: 'size', kind: 'smoke', phase: 'smoke', x: 0, y: 0, z: 0, firedAt: T0 }, g = { levels: {}, testBoxes: flat, combat: { nades: [s], hp: {}, down: {}, clock: now }, arena: { bots: [], map: 'size-test' } };
  const v = smokeVoxels(g, s); let cells = 0; for (let c = 0; c < v.d.length; c++) if (v.d[c] !== Infinity) cells++;
  // drawn: how far out (32 rays, averaged) and how high (over its middle) the density is over 5 %
  const drawnR = y => { let sum = 0; for (let a = 0; a < 32; a++) { const ca = Math.cos(a * Math.PI / 16), sa = Math.sin(a * Math.PI / 16); let r = 0; for (let q = 0; q < 60; q += .2) if (smokeDensity(g, ca * q, y, sa * q, now) > .05) r = q; sum += r; } return sum / 32 / HU; };
  const drawnH = () => { let h = 0; for (let y = 0; y < 60; y += .2) if (smokeDensity(g, 0, y, 0, now) > .05) h = y; return h / HU; };
  // blocked: the furthest line across it still blocked (16 directions, averaged and the furthest), at height y; and how high
  const out = y => { let sum = 0, mx = 0; for (let a = 0; a < 16; a++) { const ca = Math.cos(a * Math.PI / 16), sa = Math.sin(a * Math.PI / 16); let r = 0;
      for (let d = 0; d < 60; d += .25) if (smokeBlocks(g, -100 * ca - d * sa, y, -100 * sa + d * ca, 100 * ca - d * sa, y, 100 * sa + d * ca, now)) r = d; sum += r; mx = Math.max(mx, r); } return [sum / 16 / HU, mx / HU]; };
  const up = () => { let h = 0; for (let y = 0; y < 60; y += .25) if (smokeBlocks(g, -100, y, 0, 100, y, 0, now) && smokeBlocks(g, 0, y, -100, 0, y, 100, now)) h = y; return h / HU; };
  const dR = drawnR(8 * HU), dH = drawnH(), [bR, bMax] = out(8 * HU), [bEye] = out(64 * HU), bH = up();
  assert(Math.abs(dR - 144) < 144 * .05, 'drawn: 144 HU round at the floor (CS2) · ' + dR.toFixed(1));
  assert(Math.abs(dH - 150) < 150 * .05, 'drawn: about 150 HU high (CS2) · ' + dH.toFixed(1));
  assert(bR > 144 * .9 && bR <= dR && bMax > 144 * .97 && bMax < 144 * 1.1, 'blocked: about 144 HU out at the floor (its soft, lumpy edge a little less) · ' + bR.toFixed(1) + ' (furthest ' + bMax.toFixed(1) + ')');
  assert(bH > 150 * .93 && bH <= dH, 'blocked: about 150 HU up · ' + bH.toFixed(1));
  assert(bEye < bR && bEye > 100, 'a dome: narrower at eye height · ' + bEye.toFixed(1));
  assert(!smokeBlocks(g, -100, 160 * HU, 0, 100, 160 * HU, 0, now), 'a line 160 HU up over its middle sees past it (1.9.1\'s cloud, 166 HU high, blocked it)');
  assert(!smokeBlocks(g, -100, 8 * HU, 158 * HU, 100, 8 * HU, 158 * HU, now) && !smokeBlocks(g, -158 * HU, 8 * HU, -100, -158 * HU, 8 * HU, 100, now), 'lines 158 HU out at the floor see past it (1.9.1\'s, 156 HU on average, blocked to ≈ 175)');
  assert(cells < 1931 * .8 && cells > 1200, 'the fill holds ≈ 1420 cells (1.9.1: 1931) · ' + cells);
  const vc = CLIENT.smokeVoxels(g, { ...s }); assert.deepEqual(Buffer.from(vc.r8), Buffer.from(v.r8), 'host and client fill the same cells');
  ok.push(`open ground: drawn ${dR.toFixed(0)} HU round, ${dH.toFixed(0)} HU high; blocked ${bR.toFixed(0)} HU out (furthest ${bMax.toFixed(0)}), ${bEye.toFixed(0)} at eye height, ${bH.toFixed(0)} HU up; ${cells} cells`); }
console.log('gd-smoke-size: ' + ok.length + ' groups passed\n  ' + ok.join('\n  '));
