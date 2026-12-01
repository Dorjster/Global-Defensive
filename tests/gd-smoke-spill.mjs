// Global Defensive smoke — the fill and its waterfall (b13; arena-nades.js fillSmoke / flood, arena-smoke-pass.js light):
//   · on open ground the cloud is the same dome as before: nothing under the canister, the volume budget used;
//   · from a ledge it spills: over the edge, down the drop, pooling on the floor below (gravity in the fill: a step down
//     is cheap, VOX_DOWN) — the curtain under the ledge blocks a sightline as the cloud does; far from any edge it doesn't;
//   · it pours only onto a floor: a drop with no floor within VOX_DROP cells (a seam into the void) is not filled;
//   · walls stop it, a doorway lets it through (and never round a wall's corner diagonally, nor down a crack);
//   · deterministic: the same cells on the host and on a client's own copy of the module (LAN), whatever was filled before;
//   · bounded: never more cells than the budget, a fill costs a few ms; an HE hole in the waterfall clears it and refills;
//   · the view's light: a cell under the ledge is greyer than one in the open (the map shades the voxels).
import assert from 'node:assert/strict';
import { NADES, SMOKE, VOX, VOX_DOWN, VOX_DROP, VOX_POOL, smokeVoxels, setSmokeSolids, smokeBlocks, smokeDensity, smokeHoleCells, nadesTick, warmSmoke } from '../dist/arena-nades.js';
const CLIENT = await import('../dist/arena-nades.js?client');
const B = (minX, maxX, minZ, maxZ, y0, y1) => ({ minX, maxX, minZ, maxZ, y0, y1 });
const solids = g => g.testBoxes || null; setSmokeSolids(solids); CLIENT.setSmokeSolids(solids);
const T0 = 5e9, R = NADES.smoke.radius, ok = [];
const game = (boxes, nades = [], now = T0 + 6000) => { boxes.movers ??= []; return { levels: {}, testBoxes: boxes, combat: { nades, hp: {}, down: {}, clock: now }, arena: { bots: [], map: 'spill-test' } }; };
const smoke = (id, x, y, z) => ({ id, kind: 'smoke', phase: 'smoke', x, y, z, firedAt: T0 });
const cells = v => { const o = []; for (let k = 0, c = 0; k < v.nz; k++) for (let j = 0; j < v.ny; j++) for (let i = 0; i < v.nx; i++, c++) if (v.d[c] !== Infinity) o.push({ c, x: v.x0 + (i + .5) * VOX, y: v.y0 + (j + .5) * VOX, z: v.z0 + (k + .5) * VOX }); return o; };
const budget = Math.round(4 / 3 * Math.PI * R ** 3 * SMOKE.vert / VOX ** 3 * SMOKE.fill);
assert(VOX_DOWN > 0 && VOX_DOWN < 1 && VOX_DROP >= 8, 'gravity: a step down costs less than one across; the grid reaches under the canister');

// ── open ground: the dome, as before ──
const flat = [B(-300, 300, -300, 300, -4, 0)];
{ const v = smokeVoxels(game(flat), smoke('flat', 0, 0, 0)), C = cells(v);
  assert(C.length > budget * .95 && C.length <= budget, `the volume budget used and never passed (${C.length} of ${budget})`);
  assert(C.every(q => q.y > 0), 'nothing filled under the floor');
  const top = Math.max(...C.map(q => q.y)), wide = Math.max(...C.map(q => Math.hypot(q.x, q.z)));
  assert(wide > R * .9 && top > R * .45 && top < R * 1.6, `a dome: ${wide.toFixed(1)} wide, ${top.toFixed(1)} high (R ${R.toFixed(1)})`);
  ok.push(`open ground: a dome ${C.length} cells (budget ${budget}), ${(2 * wide / (2.54 / 16.5)).toFixed(0)} HU across, ${(top / (2.54 / 16.5)).toFixed(0)} HU high`); }

// ── a ledge: a platform 15 units up, its edge at x = 12; the canister 4 units from the edge ──
const H = 15, ledge = () => [B(-300, 300, -300, 300, -4, 0), B(-300, 12, -300, 300, 0, H)];
{ const g = game(ledge()), s = smoke('ledge', 8, H, 0), v = smokeVoxels(g, s), C = cells(v);
  const under = C.filter(q => q.y < H && q.x > 12), floorPool = under.filter(q => q.y < 3), curtain = under.filter(q => q.x < 18 && q.y > 4 && q.y < H - 3);
  assert(under.length > 150, `it spills over the edge (${under.length} cells under the ledge's top)`);
  assert(floorPool.length > 40, `and pools on the floor below (${floorPool.length} cells within 3 units of it)`);
  assert(curtain.length > 10, `a curtain down the drop by the edge (${curtain.length} cells)`);
  assert(C.every(q => !(q.x < 12 && q.y < H)), 'never inside the platform');
  // the curtain blocks a sightline along the drop, on the lower floor, once grown — one cell (3 units) off the face: the
  // grid is centred on the canister, so the face's own cell is solid or open by where the canister lies (b15 ITEM 21:
  // with CS2's 144 HU cloud the grid shifted and the face's cell is the platform's; the line was 1.5 units off)
  const g2 = game(ledge(), [s], T0 + 6000); assert(smokeBlocks(g2, 12 + VOX, 6, -40, 12 + VOX, 6, 40, T0 + 6000), 'the waterfall hides a line along the face of the drop');
  assert(smokeDensity(g2, 16, 1.5, 0, T0 + 6000) > .5, 'the pool below is dense');
  const pool = floorPool.length; ok.push(`ledge: ${under.length} cells spilled, ${pool} pooled on the floor ${H} u (${(H / (2.54 / 16.5)).toFixed(0)} HU) below`);
  // far from the edge: no spill
  const far = cells(smokeVoxels(game(ledge()), smoke('ledge-far', -80, H, 0))); assert(far.every(q => q.y > H), 'far from any edge: nothing under the ledge');
  // a client (its own module, nothing cached) fills exactly the same cells
  const vc = CLIENT.smokeVoxels(game(ledge()), smoke('ledge', 8, H, 0)); assert.deepEqual(Buffer.from(vc.r8), Buffer.from(v.r8), 'host and client: the same bytes');
  assert(vc.dFill === v.dFill && vc.ny === v.ny && vc.y0 === v.y0, 'host and client: the same grid'); ok.push('the same cells on the host and a client'); }

// ── a drop with no floor in reach (the void under a map, a seam): not filled ──
{ const C = cells(smokeVoxels(game([B(-300, 12, -300, 300, -4, H)]), smoke('void', 8, H, 0)));
  assert(!C.some(q => q.y < H - VOX), `it pours only onto a floor (${C.filter(q => q.y < H - VOX).length} cells hanging in the void)`);
  // a floor deeper than the grid reaches: none either
  const deep = cells(smokeVoxels(game([B(-300, 300, -300, 300, -(VOX_DROP + 4) * VOX - 4, -(VOX_DROP + 4) * VOX), B(-300, 12, -300, 300, -(VOX_DROP + 4) * VOX, H)]), smoke('deep', 8, H, 0)));
  assert(!deep.some(q => q.y < H - VOX), 'a fall deeper than VOX_DROP cells is not filled'); ok.push('pours only onto a floor (no void fill)'); }

// ── stairs: steps of 2.5 units going down along +x from a landing: it runs down them ──
{ const b = [B(-300, 300, -300, 300, -4, 0), B(-300, 6, -300, 300, 0, 20)]; for (let n = 0; n < 8; n++) b.push(B(6 + n * 4, 10 + n * 4, -12, 12, 0, 20 - (n + 1) * 2.5));
  const C = cells(smokeVoxels(game(b), smoke('stairs', 2, 20, 0))), low = Math.min(...C.filter(q => Math.abs(q.z) < 10).map(q => q.y));
  assert(low < 10, `it runs down the stairs (lowest cell on them at ${low.toFixed(1)}, landing at 20)`); ok.push(`stairs: down to ${low.toFixed(1)} from a landing at 20`); }

// ── walls and doors ──
{ const wall = [B(-300, 300, -300, 300, -4, 0), B(20, 22, -300, 300, 0, 80)], C = cells(smokeVoxels(game(wall), smoke('wall', 0, 0, 0)));
  assert(C.length > budget * .95 && !C.some(q => q.x > 22), 'a wall stops it (it fills its volume on this side)');
  const door = [B(-300, 300, -300, 300, -4, 0), B(20, 22, -300, -4, 0, 80), B(20, 22, 4, 300, 0, 80), B(20, 22, -4, 4, 13, 80)], D = cells(smokeVoxels(game(door), smoke('door', 0, 0, 0)));
  const beyond = D.filter(q => q.x > 22); assert(beyond.length > 20, `a doorway lets it through (${beyond.length} cells beyond)`);
  assert(beyond.every(q => q.y < 14 || q.x > 24), 'through the doorway, not over the wall'); ok.push(`walls stop it; ${beyond.length} cells through an 8-unit doorway`); }

// ── an HE in the waterfall clears it and it refills ──
{ const s = smoke('he', 8, H, 0), g = game(ledge(), [s], T0 + 6000), f = smokeHoleCells(g, s, { x: 16, y: 2, z: 0, at: T0 + 6000 }); assert(f && f.some(d => d < 5), 'the blast reaches the pool');
  s.holes = [{ x: 16, y: 2, z: 0, at: T0 + 6000 }]; const d0 = smokeDensity(g, 16, 1.5, 0, T0 + 6000), d1 = smokeDensity(g, 16, 1.5, 0, T0 + 6500), d2 = smokeDensity(g, 16, 1.5, 0, T0 + 9000);
  assert(d1 < .1 && d2 > .5, `a hole in the pool (${d1.toFixed(2)}) that fills again (${d2.toFixed(2)} 3 s later)`); ok.push('HE hole in the waterfall and refill'); }

// ── the host's grenade state: a smoke that pops on a ledge in a running match spills there too ──
{ const s = smoke('tick', 8, H, 0), g = game(ledge(), [s], T0 + 6000); const v = smokeVoxels(g, s); assert(typeof s.mv === 'string' && v.box[1] < H - 8, 'the cloud\'s bounds reach under the ledge (the view marches them)'); void nadesTick; }

// ── molotov under the ledge: the spill puts it out (the flames the volume reaches — arena-nades.js smokedAt) ──
{ const fire = { id: 'f1', kind: 'molotov', phase: 'fire', x: 22, y: 0, z: 0, firedAt: T0 + 1000, at: T0 + 1000 }, sm = smoke('fs', 8, H, 0), g = game(ledge(), [fire, sm], T0 + 1000);
  for (let i = 0; i < 80 && fire.phase === 'fire'; i++) nadesTick(g, [], .05, T0 + 1000 + 50 * i, {});
  assert(fire.phase !== 'fire', 'a molotov burning on the floor below the ledge goes out as the waterfall reaches it'); ok.push('the spill puts out a molotov below'); }

// ── the light: under the ledge greyer than in the open ──
{ const { createSmokePass } = await import('../dist/arena-smoke-pass.js'); void createSmokePass;
  const src = (await import('node:fs')).readFileSync(new URL('../dist/arena-smoke-pass.js', import.meta.url), 'utf8'); assert(/SHADE_SUN/.test(src) && /hit\(i, j \+ s, k\)/.test(src), 'the voxels\' light meets the map\'s solid cells');
  ok.push('the voxel light is shaded by the map'); }

// ── cost: a fill on a busy ledge is a few ms (once warmed as the map's load warms it, arena-scene.js warmSmoke: the
// cold module's first fills measure V8's compiling, b15 r3 — 55 ms on a loaded machine) ──
{ const b = ledge(); for (let i = 0; i < 400; i++) b.push(B(-100 + (i % 20) * 10, -98 + (i % 20) * 10, -100 + ((i / 20) | 0) * 10, -98 + ((i / 20) | 0) * 10, H, H + 6));
  // (the slowest of 5 fills; on a machine busy with other work one fill can stall 20× its usual 3 ms — 67.6 ms in a full
  // run while a browser test ran beside it — so a round over 40 ms is measured again, up to 3 rounds: a fill that is
  // really slow is slow in every round and still fails)
  b.movers = []; warmSmoke(b, 8, H, 0); const rounds = []; let ms = Infinity;
  for (let k = 0; k < 3 && ms >= 40; k++) { let m = 0; for (let n = 0; n < 5; n++) { const t = performance.now(); smokeVoxels(game(b), smoke('cost' + k + '.' + n, 8 + n * .3, H, 0)); m = Math.max(m, performance.now() - t); } rounds.push(m.toFixed(1)); ms = Math.min(ms, m); }
  assert(ms < 40, `a fill takes ${ms.toFixed(1)} ms (the slowest of 5, each of ${rounds.length} rounds: ${rounds.join(', ')} ms)`); ok.push(`a fill ≤ ${ms.toFixed(1)} ms` + (rounds.length > 1 ? ` (rounds ${rounds.join(', ')} ms)` : '')); }

// ── review: a smoke on a small crate pours off it to the floor; one on a catwalk over a drop deeper than the grid stays on
// the catwalk (no curtain hanging into the air); the budget is still used in both ──
{ const ground = B(-300, 300, -300, 300, -4, 0);
  const crate = cells(smokeVoxels(game([B(-2, 2, -2, 2, 0, 5), ground]), smoke('crate', 0, 5, 0)));
  assert(crate.length > budget * .95 && crate.length <= budget && crate.some(q => q.y < 4) && crate.some(q => q.y < 5 && Math.hypot(q.x, q.z) > 10), 'off a small crate the cloud reaches the floor round it');
  const deep = VOX * (VOX_DROP + 4), walk = cells(smokeVoxels(game([B(-300, 300, -3, 3, deep - 4, deep), ground]), smoke('catwalk', 0, deep, 0)));
  assert(walk.length > budget * .95 && walk.length <= budget && walk.every(q => q.y > deep - VOX), `on a catwalk over a ${deep}-unit drop nothing hangs under it (lowest ${Math.min(...walk.map(q => q.y)).toFixed(1)})`);
  ok.push('off a crate to the floor; nothing hangs under a catwalk over a deep drop'); }

// ── 1.9.0 prerelease: a deep drop (40 units ≈ 260 HU, Nuke heaven to A site) pours all the way and POOLS dense on the floor
// below (it was a thin column ending in its soft rim, 3 cells on the floor and no density there) ──
{ const DH = 40, s = smoke('deep', 6, DH, 0), g = game([B(-300, 300, -300, 300, -4, 0), B(-300, 12, -300, 300, 0, DH)], [s]), C = cells(smokeVoxels(g, s));
  const pool = C.filter(q => q.y < 3 && q.x > 12).length, dens = smokeDensity(g, 16.5, 2.5, 0, T0 + 6000);
  assert(VOX_POOL > 0 && VOX_POOL < 1 && C.length > budget * .95 && C.length <= budget, 'pooling uses the same volume budget');
  assert(pool > 40 && dens > .5, `a 40-unit fall pools on the floor (${pool} cells there, density ${dens.toFixed(2)} by the foot of the drop)`);
  assert(smokeBlocks(g, 16, 2, -40, 16, 2, 40, T0 + 6000), 'the pool under a deep drop blocks a sightline along the floor');
  ok.push(`deep drop (${DH} u): ${pool} cells pooled on the floor, density ${dens.toFixed(2)}`); }

// ── b15 "waterfall smokes have gaps with walls": the cloud reaches the wall's face (the wall beside the drop, the pool's
// wall below), and never crosses a wall — a thin one with clear air behind it included. The wall's face 2.4 units into a
// cell (the worst case: the cell is solid, the last open cell's middle 3.9 units off the face) ──
{ const ZF = 11.4, thick = () => [...ledge(), B(-300, 300, ZF, 40, 0, 60)], s = smoke('wallgap', 8, H, 0), now = T0 + 6000, g = game(thick(), [s], now), v = smokeVoxels(g, s);
  // every cell beside the wall under the ledge's top (the curtain and the pool) in the cloud's inner half (its outer cells
  // are the soft, billowing rim, against a wall as in the open): the 0.5-density edge reaches the face
  let n = 0, worst = 0; for (const q of cells(v)) { if (q.y > H || q.z > ZF || ZF - q.z > 2 * VOX || v.d[q.c] > v.dFill * .5 || smokeDensity(g, q.x, q.y, q.z, now) < .5) continue; n++;
    let reach = 0; for (let u = 0; q.z + u <= ZF; u += .05) { if (smokeDensity(g, q.x, q.y, q.z + u, now) < .5) break; reach = u; } worst = Math.max(worst, ZF - q.z - reach); }
  assert(n > 8, `the waterfall touches the wall (${n} dense cells beside it)`);
  assert(worst < .3, `no see-through seam: the cloud is dense up to the wall's face (worst gap ${worst.toFixed(2)} u = ${(worst * 16.5 / 2.54).toFixed(1)} HU; 1.9.2 left ~2.4 u ≈ 16 HU)`);
  assert(cells(v).every(q => q.z < ZF), 'no cell inside the wall');
  const vc = CLIENT.smokeVoxels(game(thick()), smoke('wallgap', 8, H, 0)); assert.deepEqual(Buffer.from(vc.r8), Buffer.from(v.r8), 'host and client: the same bytes (the wall cells\' too)'); assert.deepEqual([...vc.wall], [...v.wall], 'host and client: the same wall cells');
  // a thin wall (1 unit, clear air behind it): nothing in the air on its far side, anywhere (b15 r3: its cell takes the
  // cloud's bytes, the mask — wallMask — cuts them at its far face; tests/gd-smoke-wallmask.mjs: dense at its near face)
  const thin = () => [...ledge(), B(-300, 300, ZF, ZF + 1, 0, 80)], st = smoke('thinwall', 8, H, 0), gt = game(thin(), [st], now), vt = smokeVoxels(gt, st); let far = 0, near = 0;
  for (let x = vt.box[0]; x < vt.box[3]; x += .5) for (let y = vt.box[1]; y < vt.box[4]; y += .5) { for (let z = ZF + 1.02; z < ZF + 6; z += .25) if (!(x < 12 && y < H)) far = Math.max(far, smokeDensity(gt, x, y, z, now)); if (y < H && x > 13) near = Math.max(near, smokeDensity(gt, x, y, ZF - .05, now)); }
  assert(far === 0, `nothing behind a thin wall (density ${far.toFixed(3)} past its far face)`);
  // the same thin wall with the cloud on both sides of it (a doorway in it at the floor): its cells take the bytes, dense at
  // both faces, and the two sides' bytes are each their own cells' (the host's = a client's)
  const door = () => [...ledge(), B(-300, 16, ZF, ZF + 1, 0, 80), B(24, 300, ZF, ZF + 1, 0, 80), B(16, 24, ZF, ZF + 1, 9, 80)], sd = smoke('doorwall', 8, H, 0), gd = game(door(), [sd], now), vd = smokeVoxels(gd, sd); let both = 0;
  for (let x = 9; x < 15.5; x += .5) for (let y = 3; y < 8; y += .5) both = Math.max(both, Math.min(smokeDensity(gd, x, y, ZF - .05, now), smokeDensity(gd, x, y, ZF + 1.05, now)));
  assert(vd.wall.length > 0 && both > .5, `a thin wall with the cloud on both sides: dense at both faces (${both.toFixed(2)})`);
  assert.deepEqual(Buffer.from(CLIENT.smokeVoxels(game(door()), smoke('doorwall', 8, H, 0)).r8), Buffer.from(vd.r8), 'host and client: the same bytes');
  ok.push(`the cloud reaches the wall (worst seam ${(worst * 16.5 / 2.54).toFixed(1)} HU over ${n} cells, 1.9.2 ~19 HU); nothing behind a thin wall (near face ${near.toFixed(2)}); dense on both faces of a wall it surrounds (${both.toFixed(2)})`); }

// ── b15 smoke-gap verify: (1) a thin wall the cloud wraps round its end, thin on the far side — the wall's cells take the far
// side's bytes, never the near side's core (which bled through the wall: dense, sight-blocking smoke behind it); the near
// face stays dense. (2) A thin catwalk over a drop deeper than the grid: its edge cells keep 255 (the bytes hung under
// it). (3) Each wall cell's light is the light of the cell whose bytes it took (the brightest neighbour's lit the wall's
// edge of the cloud near white). ──
{ const ZF = 11.4, now = T0 + 8000, wrap = () => [...ledge(), B(-300, 20, ZF, ZF + 1, 0, 80)], s = smoke('wrapwall', 8, H, 0), g = game(wrap(), [s], now), v = smokeVoxels(g, s), sz = v.nx * v.ny;
  const kW = Math.floor((ZF + .5 - v.z0) / VOX); let n = 0, bad = 0;
  for (let j = 0; v.y0 + (j + .5) * VOX < H; j++) for (let i = 0; i < v.nx; i++) { const c = (kW * v.ny + j) * v.nx + i; if (!v.solid[c] || v.r8[c] === 255) continue; let far = 256;   // (under the ledge's top: the waterfall's side of the wall)
    let near = 256; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const m = c + sz + a * v.nx + b, q = c - sz + a * v.nx + b; if (!v.solid[m] && v.d[m] !== Infinity) far = Math.min(far, v.r8[m]); if (!v.solid[q] && v.d[q] !== Infinity) near = Math.min(near, v.r8[q]); }
    if (far < 256 && far > near) { n++; if (v.r8[c] <= near) bad++; } }
  assert(n > 4 && bad === 0, `a thin wall the cloud wraps round: its cells never carry the near side's core where the far side is thinner (${bad} of ${n} cells)`);
  let nearMin = 1; for (let x = 13; x <= 19.5; x += .5) nearMin = Math.min(nearMin, smokeDensity(g, x, 3, ZF - .05, now));
  assert(nearMin > .5, `and the near face stays dense (${nearMin.toFixed(2)})`);
  const vc = CLIENT.smokeVoxels(game(wrap()), smoke('wrapwall', 8, H, 0)); assert.deepEqual(Buffer.from(vc.r8), Buffer.from(v.r8), 'host and client: the same bytes'); assert.deepEqual([...vc.wsrc], [...v.wsrc], 'host and client: the same sources');
  const deep = -(VOX_DROP + 6) * VOX, cw = () => [B(-300, 300, -300, 300, deep - 4, deep), B(-300, 12, -300, 300, H - 1.2, H)], sc = smoke('slab', 8, H, 0), gc = game(cw(), [sc], now); smokeVoxels(gc, sc); let under = 0;
  for (let x = 9; x < 12; x += .25) for (let y = H - 4; y < H - 1.2; y += .25) under = Math.max(under, smokeDensity(gc, x, y, 0, now));
  assert(under === 0, `nothing hangs under a thin catwalk's edge over a deep drop (density ${under.toFixed(2)})`);
  const { wallLight } = await import('../dist/arena-nades.js'), L = new Uint8Array(v.r8.length); for (let c = 0; c < L.length; c++) L[c] = c % 251; wallLight(v, L);
  assert(v.wall.every((c, w) => v.wsrc[w] < 0 || (L[c] === L[v.wsrc[w]] && v.r8[c] === v.r8[v.wsrc[w]])), 'each wall cell: the bytes and the light of one source cell');
  ok.push(`a thin wall the cloud wraps round: far side's bytes in ${n} cells, near face ${nearMin.toFixed(2)}; nothing under a catwalk's edge; wall light = its source's`); }

console.log('PASS: smoke spill (b13 waterfall) · ' + ok.join(' · '));
