// Global Defensive 1.9.2 — a silent Shift-walk (the owner's ITEM 6: "others must hear no footsteps; your own client plays at
// most CS2's quiet local walk sound if CS2 has one, otherwise nothing"). CS2 has no quiet local walk step: its
// game_sounds_footsteps.vsndevts has only <Team>_<Surface>.StepLeft (the run step), Land_*, Ladder and wade events.
//  1. Units (dist/gd-step-state.js): the mover's bits, what each one lets be heard, the host's check (a walk bit on a run,
//     a crouch bit without the crouch, a flight that never comes down, a teleport), the remote step timer.
//  2. Scripted replays on the converted CS2 maps (skips loudly without them): Dust II's Short Stairs and Tunnel Stairs,
//     Nuke's Ramp and Inferno's water (CS2 has water on Ancient, Anubis, Inferno and Nuke: dist/cs-maps/cs2-water.js — the
//     Inferno basin the owner named exists), walked up and down with Shift held by the game's movement (arena-move.js, 128
//     ticks a second at 60 frames a second), its poses sent 30 a second through the host's check with jittery stamps, and
//     replayed as another player draws them 100 ms behind: zero footsteps, landings, rungs or splashes for the other player
//     and none for the walker. The same runs without Shift are heard (the replay is not deaf), and the 1.9.1 guesswork on the
//     same snapshots (stepDue's peek, the landing over ~78 HU/s) is counted beside it for the report.
//   node tests/gd-silentwalk.mjs [map ids…]
import { readFileSync, existsSync } from 'node:fs';
import { MV, MV_HOST, moveBits, stepAudible, ladderAudible, quietMove, hostMoveBits, stepDueBits, landedSince, STEP_SPEED } from '../dist/gd-step-state.js';
import { stepDue, bufSpeed } from '../dist/gd-sounds.js';
import { mapsDir, skipLoud } from './lib/maps-dir.mjs';
let ok = 0, n = 0; const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + d : '')); if (!c) process.exitCode = 1; };
const HU = 2.54 / 16.5;

// ── 1. Units ──
{ const S = (o) => ({ vx: 0, vz: 0, vy: 0, onGround: true, onLadder: false, ducked: false, ...o });
  const run = moveBits(S({ vx: 250 * HU }), false), walk = moveBits(S({ vx: 130 * HU }), true), slow = moveBits(S({ vx: 200 * HU }), true), duck = moveBits(S({ vx: 160 * HU, ducked: true }), false);
  check('a run (250 HU/s on the ground) is heard', stepAudible(run) && run === (MV.moving | MV.ground), run);
  check('a Shift-walk (130 HU/s) is not', !stepAudible(walk) && walk === (MV.walking | MV.ground), walk);
  check('Shift held while still slowing from a run (200 HU/s) is not (the walk/run overshoot)', !stepAudible(slow) && (slow & MV.moving), slow);
  check('ducked at 160 HU/s (a crouch while running) is not', !stepAudible(duck));
  check('135 HU/s exactly is not; 136 is (CS2\'s step rule)', !stepAudible(moveBits(S({ vx: STEP_SPEED }), false)) && stepAudible(moveBits(S({ vx: 136 * HU }), false)));
  check('in the air nothing is a step', !stepAudible(moveBits(S({ vx: 250 * HU, onGround: false }), false)));
  const lad = moveBits(S({ onLadder: true, onGround: true, vy: 100 * HU }), false), ladW = moveBits(S({ onLadder: true, vy: 70 * HU }), true);
  check('a ladder climbed (100 HU/s) rings; walking up it does not; a ladder is never a step', ladderAudible(lad) && !ladderAudible(ladW) && !stepAudible(lad) && !(lad & MV.ground), [lad, ladW].join(','));
  check('landed bit', (moveBits(S({}), false, true) & MV.landed) === MV.landed);
  check('quiet in water: walking or ducked', quietMove(walk) && quietMove(duck) && !quietMove(run));
  // The host: poses 33 ms apart.
  const feed = (st, list) => list.map(([t, x, mv, fy = 0, cr = false]) => hostMoveBits(st, mv, x, 0, fy, t, t, cr));
  { const st = {}, out = feed(st, Array.from({ length: 30 }, (_, i) => [i * 33, i * 33 / 1000 * 130 * HU, MV.walking | MV.ground])); check('host: an honest walk keeps its walk bit (silent)', out.every(b => !stepAudible(b)), out.slice(-3).join(',')); }
  { const st = {}, out = feed(st, Array.from({ length: 30 }, (_, i) => [i * 33, i * 33 / 1000 * 250 * HU, MV.walking | MV.ground]));
    const firstLoud = out.findIndex(stepAudible); check(`host: a "walk" at 250 HU/s is heard once past the ${MV_HOST.grace / 1000} s grace`, firstLoud > 0 && firstLoud * 33 > MV_HOST.grace && firstLoud * 33 < MV_HOST.grace + 120, 'first heard at ' + firstLoud * 33 + ' ms'); }
  { // Shift pressed at a run: 250 → 130 HU/s with CS2's friction (5.2/s), the bit set at once — silent all the way.
    const st = {}; let x = 0, v = 250, L = []; for (let i = 0; i < 40; i++) { L.push([i * 33, x, MV.walking | MV.ground | (v > 135 ? MV.moving : 0)]); for (let k = 0; k < 33; k++) { v = Math.max(130, v - v * 5.2 / 1000); x += v * HU / 1000; } }
    const out = feed(st, L); check('host: Shift pressed at a full run (the slow-down to 130 HU/s) stays silent', out.every(b => !stepAudible(b)), out.map(b => b & 3).join('')); }
  { const st = {}, out = feed(st, Array.from({ length: 40 }, (_, i) => [i * 33, i * 33 / 1000 * 184 * HU, MV.moving | MV.walking | MV.ground])); check('host: a walk sliding along a wall at 45° (130·√2 ≈ 184 HU/s in the movement) stays silent', out.every(b => !stepAudible(b))); }
  { const st = {}, out = feed(st, Array.from({ length: 20 }, (_, i) => [i * 33, i * 33 / 1000 * 250 * HU, MV.moving | MV.ground | MV.ducked, 0, false])); check('host: a ducked bit without the crouch others see is dropped', out.every(stepAudible)); }
  { const st = {}, out = feed(st, Array.from({ length: 30 }, (_, i) => [i * 33, i * 33 / 1000 * 85 * HU, MV.ground | MV.ducked, 0, true])); check('host: a real crouch-walk stays silent', out.every(b => !stepAudible(b))); }
  { const st = {}, out = feed(st, Array.from({ length: 80 }, (_, i) => [i * 33, i * 33 / 1000 * 250 * HU, 0, 5])); const k = out.findIndex(stepAudible);
    check('host: a run claimed "in the air" for over 1.5 s with the feet level is heard', k > 0 && k * 33 > MV_HOST.air && k * 33 < MV_HOST.air + 100, 'heard from ' + k * 33 + ' ms'); }
  { const st = {}, out = feed(st, Array.from({ length: 80 }, (_, i) => [i * 33, i * 33 / 1000 * 250 * HU, 0, 5 - i * 33 / 1000 * 190 * HU])); const k = out.findIndex(stepAudible);
    check('host: a run down stairs or a ramp claimed "in the air" (the feet dropping 190 HU/s) is heard after 1.5 s', k > 0 && k * 33 > MV_HOST.air && k * 33 < MV_HOST.air + 100, 'heard from ' + k * 33 + ' ms'); }
  { const st = {}, out = feed(st, Array.from({ length: 80 }, (_, i) => { const t = i * 33 / 1000; return [i * 33, t * 250 * HU, 0, 400 * HU + (302 * t - 400 * t * t) * HU]; })); check('host: a long real fall from a jump (gravity 800 HU/s²) stays in the air', out.every(b => !(b & MV.ground))); }
  { const st = {}, out = feed(st, Array.from({ length: 80 }, (_, i) => { const t = i * 33 / 1000; return [i * 33, t * 250 * HU, 0, 400 * HU - 400 * t * t * HU]; })); check('host: a long real fall off a ledge stays in the air', out.every(b => !(b & MV.ground))); }
  { const st = {}; feed(st, [[0, 0, MV.ground], [33, .1, MV.ground | MV.landed], [66, .2, MV.ground], [99, .3, MV.ground | MV.landed]]); check('host: landings counted (lc 2), the bit itself not sent on', st.lc === 2 && !(hostMoveBits(st, MV.ground | MV.landed, .4, 0, 0, 132, 132, false) & MV.landed) && st.lc === 3); }
  { const st = {}, out = feed(st, [[0, 0, 7.2]]); check('host: a bad value is masked (no stray bits)', (hostMoveBits({}, 1 << 9, 0, 0, 0, 0, 0, false) & ~63) === 0 && out.length === 1); }
  { const m = {}; let s = 0, first = NaN; for (let i = 0; i < 100; i++) { const mv = i < 30 ? MV.walking | MV.ground : MV.moving | MV.ground; if (stepDueBits(m, .01, mv)) { s++; if (first !== first) first = i; } }
    check('remote: silent while walking, the first step the moment it is a run, then every 0.3 s', first === 30 && s === 3, `first at tick ${first}, ${s} steps`); }
  check('remote: a landing is the host count moving on (1, 2, past the wrap); never a count started again (5 → 0, a rejoin), never the same', landedSince(3, 4) && landedSince(3, 5) && landedSince(999999, 0) && !landedSince(5, 0) && !landedSince(4, 4) && !landedSince(undefined, 1) && !landedSince(0, 500));
  { const m = {}; let s = 0; for (let i = 0; i < 100; i++) if (stepDueBits(m, .01, MV.moving | MV.ground, false)) s++; check('remote: a body not drawn (and not smoke-hidden) is not heard', s === 0); }
}

// ── 2. Scripted replays on the CS2 maps ──
const dir = mapsDir(), only = process.argv.slice(2);
if (!dir) { skipLoud('gd-silentwalk replays (Dust II stairs, Nuke ramp, Inferno water)'); }
else {
  const { ARENA_MAPS, useMapFile, mapBoxes, floorTop } = await import('../dist/arena-maps.js');
  const { createMoveState, createMoveClock, moveTicks, MOVE, groundAt, blocked } = await import('../dist/arena-move.js');
  const { ARENA } = await import('../dist/facility-layout.js');
  const { calloutsOf } = await import('../dist/gd-radar-art.js');
  const { waterOf, waterDepth } = await import('../dist/gd-water.js');
  const cx = ARENA.cx, cz = ARENA.cz;
  // [map, what, callout, kind]: kind 'stairs' (steps of 6–18 HU), 'ramp' (a slope, no step over 3 HU), 'water' (through CS2's water)
  const AT = { dust2a: [104.0364, -924.0636, 28.9406, -0.3827, -0.9239], dust2b: [-154.5939, -841.5061, 32.6352, 0.7071, -0.7071], nuke: [81.8939, -1062.0242, 44.0267, 0.7071, 0.7071], inferno: [-27.7091, -993.0279, 40.9479, 0.7071, -0.7071] };
  // at: a walk found by the search below on the 1.9.2 converted maps (game units: x, z, heading) — checked against its kind
  // each run and searched again (slow: ~30 s a map) when the map has changed so that it no longer fits.
  const SCEN = [['dust2', 'Short Stairs', 'Short Stairs', 'stairs', AT.dust2a], ['dust2', 'Tunnel Stairs', 'Tunnel Stairs', 'stairs', AT.dust2b], ['nuke', 'Ramp', 'Ramp', 'ramp', AT.nuke], ['inferno', 'water', null, 'water', AT.inferno]];
  const maps = {};
  const load = id => { if (maps[id]) return maps[id]; const f = `${dir}/${id}.bsp`; if (!existsSync(f)) return null; useMapFile(id, readFileSync(f)); const M = ARENA_MAPS[id], boxes = mapBoxes(M, cx, cz);
    for (const b of boxes.movers || []) b.off = true; for (const q of boxes.bodyMovers || []) q.off = true; const [W, D] = M.size;
    const world = { boxes, bounds: { minX: cx - W / 2, maxX: cx + W / 2, minZ: cz - D / 2, maxZ: cz + D / 2 }, ladders: (M.ladders || []).map(([a, b, c, d, y0, y1]) => ({ minX: cx + a, maxX: cx + b, minZ: cz + c, maxZ: cz + d, y0, y1 })), water: waterOf(M, cx, cz), others: [] };
    return maps[id] = { M, world }; };
  // One walk: from (x, z) heading (dx, dz) for `secs`, walk held or not; frames of 1/60 s; returns the frames.
  const walkRun = (world, x, z, y, dx, dz, secs, walk) => { const s = createMoveState(y); s.x = x; s.z = z; const clk = createMoveClock(), inp = { wish: [dx, dz], walk, duck: false, weapon: 'knife', look: [dx, dz], pitch: 0 };
    const F = []; let landC = 0; for (let f = 0; f < secs * 60; f++) { moveTicks(s, clk, inp, world, 1 / 60); if (clk.landed) landC++; F.push({ t: f * 1000 / 60, x: s.x, z: s.z, y: s.y, mv: moveBits(s, walk), landC, ground: s.onGround, vx: s.vx, vz: s.vz }); } return F; };
  const prof = F => { let up = 0, dn = 0, big = 0, small = 0, air = 0, top = 0; for (let i = 1; i < F.length; i++) { const d = (F[i].y - F[i - 1].y) / HU; if (d > 0) up += d; else dn -= d; top = Math.max(top, Math.abs(d)); if (Math.abs(d) >= 5) big++; else if (Math.abs(d) > .05) small++; if (!F[i].ground) air++; }
    const dist = Math.hypot(F.at(-1).x - F[0].x, F.at(-1).z - F[0].z) / HU; return { up, dn, big, small, air, dist, top }; };
  // Find the walk: around the callout (or across the water), 16 headings, starts on a 24 HU grid within 360 HU; walking 2.4 s.
  const find = (id, kind, callout) => { const { M, world } = load(id); const W = world.water; let C;
    if (kind === 'water') { let bx = 0, bz = 0, k = 0; for (let i = 0; i < W.n; i++) { const o = i * 6; bx += (W.b[o] + W.b[o + 1]) / 2; bz += (W.b[o + 2] + W.b[o + 3]) / 2; k++; } C = { x: bx / k, z: bz / k, y: W.b[5] }; }
    else { const c = calloutsOf(M).find(q => q.name === callout); if (!c) return null; C = { x: c.x + cx, z: c.z + cz, y: c.y }; }
    let best = null; const R = 300 * HU, step = 40 * HU;
    for (let ox = -R; ox <= R; ox += step) for (let oz = -R; oz <= R; oz += step) { const x = C.x + ox, z = C.z + oz, y = groundAt(world.boxes, x, z, C.y + 12); if (!Number.isFinite(y) || y < C.y - 14 || blocked(world.boxes, null, x, z, y + .05, MOVE.height, world.boxes.bodyRadius || MOVE.radius)) continue;   // (floors within ~90 HU of the place's own, never a roof over it)
      for (let h = 0; h < 16; h++) { const a = h * Math.PI / 8, dx = Math.cos(a), dz = Math.sin(a), F = walkRun(world, x, z, y, dx, dz, 2.4, true), P = prof(F);
        if (P.air > 0 || P.dist < 280) continue; let score;
        if (kind === 'stairs') { if (P.big < 3 || P.up + P.dn < 40) continue; score = P.big * 10 + P.up + P.dn; }
        else if (kind === 'ramp') { if (P.top > 8 || Math.min(P.up, P.dn) > 4 || P.up + P.dn < 40 || P.big + P.small < 12) continue; score = P.up + P.dn - P.big * 3; }   // (a slope one way: CS2's ramp in 16 HU columns rises a few HU at a time)
        else { let wet = 0, dry = 0; for (const q of F) (waterDepth(W, q.x, q.y, q.z) > 0 ? wet++ : dry++); if (wet < 30 || dry < 15) continue; score = wet + Math.min(wet, dry) * 2; }
        if (!best || score > best.score) best = { x, z, y, dx, dz, score, P, found: true }; } }
    return best; };
  const fits = (id, kind, x, z, fy, dx, dz) => { const { world } = load(id), y = groundAt(world.boxes, x, z, fy + 1); const P = prof(walkRun(world, x, z, y, dx, dz, 2.4, true)); if (P.air > 0 || P.dist < 280) return null;
    if (kind === 'stairs' ? P.big >= 3 && P.up + P.dn >= 40 : kind === 'ramp' ? P.top <= 8 && Math.min(P.up, P.dn) <= 4 && P.up + P.dn >= 40 : true) return { x, z, y, dx, dz, P }; return null; };
  // The pose stream (30 a second, the sender's stamp jittered ±6 ms as a frame's moment is), through the host's check;
  // the other player draws it 100 ms behind on its own frames (60 a second) and hears by the bits; the 1.9.1 guess beside.
  const replay = (world, F, mode) => { const st = {}, buf = []; let sent = -1e9, landSent = 0, seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (const f of F) if (f.t - sent >= 33) { sent = f.t; const mv = f.mv | (f.landC !== landSent ? MV.landed : 0); landSent = f.landC; const ct = Math.round(f.t + (rnd() - .5) * 12);
      const b = hostMoveBits(st, mv, f.x, f.z, f.y, ct, ct, false); buf.push({ t: ct, x: f.x, y: f.y, z: f.z, m: b, l: st.lc || 0 }); }
    const m = {}, old = {}; let steps = 0, lands = 0, rungs = 0, wets = 0, oldSteps = 0, oldLands = 0, lc0, wet0, py, fallV = 0, air = false;
    for (let t = 200; t < F.at(-1).t; t += 1000 / 60) { const rt = t - 100; let a = null, b = null; for (let i = buf.length - 1; i > 0; i--) if (buf[i - 1].t <= rt) { a = buf[i - 1]; b = buf[i]; break; } if (!a) continue;
      const k = Math.min(1, (rt - a.t) / Math.max(1, b.t - a.t)), x = a.x + (b.x - a.x) * k, y = a.y + (b.y - a.y) * k, z = a.z + (b.z - a.z) * k, hb = k >= 1 ? b : a, dt = 1 / 60;
      if (mode === 'new') { if (lc0 !== undefined && landedSince(lc0, hb.l)) lands++; lc0 = hb.l; if (ladderAudible(hb.m)) rungs++; if (stepDueBits(m, dt, hb.m)) steps++;
        const wet = waterDepth(world.water, x, y, z) > 0; if (wet0 !== undefined && wet !== wet0 && !quietMove(hb.m)) wets++; wet0 = wet; }
      // 1.9.1's guess (multiplayer.js before 1.9.2): the fall from the drawn height over a coarse floor, the step from the snapshots' speed.
      const vy = py === undefined ? 0 : (y - py) / dt; py = y; if (air || vy * vy > .0025) { const fl = floorTop(world.boxes, x, z, y + .5); const was = air; air = Number.isFinite(fl) && y - fl > 1.2; if (air && vy < 0) fallV = Math.max(fallV, -vy); if (was && !air && fallV > 12) oldLands++; if (!air) fallV = 0; }
      if (stepDue(old, dt, x, z, false, !air, bufSpeed(buf, Math.round(a.t + (b.t - a.t) * k)), bufSpeed(buf, Math.round(a.t + (b.t - a.t) * k), 125))) oldSteps++; }
    let own = 0, ownT = .28; for (let i = 1; i < F.length; i++) { if (stepAudible(F[i].mv)) { ownT += 1 / 60; if (ownT > .32) { ownT = 0; own++; } } else ownT = .28; }
    return { steps, lands, rungs, wets, oldSteps, oldLands, own }; };
  const ids = new Set(); let ran = 0;
  for (const [id, what, callout, kind, at] of SCEN) { if (only.length && !only.includes(id)) continue; if (!load(id)) { console.log(`SKIP ${id}: no ${id}.bsp in ${dir}`); continue; } ids.add(id);
    const { world } = load(id), w = (at && fits(id, kind, ...at)) || find(id, kind, callout); if (!w) { check(`${id} · ${what}: a ${kind} walk found`, false, 'none'); continue; } ran++;
    const P = w.P; console.log(`INFO ${id} · ${what}: ${w.found ? 'searched' : 'known'} walk [${[w.x, w.z, w.y, w.dx, w.dz].map(v => +v.toFixed(4)).join(', ')}] start (${w.x.toFixed(1)}, ${w.z.toFixed(1)}) feet ${(w.y / HU).toFixed(0)} HU, heading (${w.dx.toFixed(2)}, ${w.dz.toFixed(2)}): ${P.dist.toFixed(0)} HU walked, up ${P.up.toFixed(0)} / down ${P.dn.toFixed(0)} HU, ${P.big} steps ≥ 5 HU`);
    for (const back of [false, true]) { let x = w.x, z = w.z, y = w.y, dx = w.dx, dz = w.dz;
      if (back) { const F0 = walkRun(world, x, z, y, dx, dz, 2.4, true), e = F0.at(-1); x = e.x; z = e.z; y = e.y; dx = -dx; dz = -dz; }
      const Fw = walkRun(world, x, z, y, dx, dz, 2.4, true), Fr = walkRun(world, x, z, y, dx, dz, 2.4 * 130 / 250, false), rw = replay(world, Fw, 'new'), rr = replay(world, Fr, 'new'), Pw = prof(Fw);
      const dirn = back ? 'back' : 'forward', heard = rw.steps + rw.lands + rw.rungs + rw.wets;
      console.log(`INFO   ${dirn}: Shift-walk ${Pw.dist.toFixed(0)} HU (up ${Pw.up.toFixed(0)}, down ${Pw.dn.toFixed(0)} HU) → others hear steps ${rw.steps}, landings ${rw.lands}, rungs ${rw.rungs}, splashes ${rw.wets}; 1.9.1 guessed steps ${rw.oldSteps}, landings ${rw.oldLands} · run → steps ${rr.steps}, landings ${rr.lands}`);
      check(`${id} · ${what} (${kind}, ${dirn}): a Shift-walk is heard by no one — 0 steps, landings, rungs or splashes for others, 0 own steps`, heard === 0 && rw.own === 0 && Pw.dist > 250, JSON.stringify(rw));
      check(`${id} · ${what} (${kind}, ${dirn}): the same way run is heard (${rr.steps} steps, ${rr.own} own${kind === 'water' ? `, ${rr.wets} splashes in / out` : ''}), no landing from stairs or a ramp`, rr.steps >= 2 && rr.own >= 2 && rr.lands === 0 && (kind !== 'water' || rr.wets >= 1), JSON.stringify(rr)); } }
  if (!ran) skipLoud('gd-silentwalk replays: none of dust2 / nuke / inferno converted');
}
console.log(`${ok}/${n} silent-walk checks passed`);
