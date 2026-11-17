// b15 movefeel (ITEM 5 "speed feels faster than CS2"): a deterministic measurement harness for the player mover, run
// headless on moveStep / moveTicks, against CS2's movement rules worked out independently here.
//
// The CS2 reference (cs2Step below) is Source's ground and air movement with CS2's cvars, stepped as CS2's server steps it:
// 64 Hz ticks, a tick split at a key's sub-tick moment (CS2 runs each part of the tick with its own keys and its share of
// the tick). Values: sv_friction 5.2, sv_stopspeed 80, sv_accelerate 5.5, sv_accelerate_use_weapon_speed 1,
// sv_airaccelerate 12, sv_air_max_wishspeed 30, sv_gravity 800, sv_jump_impulse 301.99338 [WEB-depot: the build's
// convars.txt]; weapon m_flMaxSpeed [CS2: scripts/weapons.vdata]; walk 0.52 / crouch 0.34 [WEB: compiled constants];
// eye 64.0626 HU [CS2 getpos]; FOV 90° across at 4:3 (default_fov 90), m_yaw = m_pitch 0.022, sensitivity 1.25
// [WEB-depot convars.txt]. Nothing here is a remembered number; the expectations are what those rules give.
//
//   node tests/gd-move-measure.mjs                 checks (exit 1 on a failure)
//   node tests/gd-move-measure.mjs --table [--mod=<path to an arena-move.js>]   the measurement table (markdown) for
//                                                  measure.md — --mod measures another build (e.g. 1.9.1's) the same way
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const args = process.argv.slice(2), TABLE = args.includes('--table'), modArg = args.find(a => a.startsWith('--mod='));
const M = await import(modArg ? pathToFileURL(modArg.slice(6)).href : '../dist/arena-move.js');
const { createMoveState, moveStep, moveTicks, createMoveClock, pressKeys, maxSpeed, MOVE, HU, TICK, MAX_TICKS, EYE_GD, LADDER } = M;
let n = 0; const ok = (name, c, d = '') => { n++; if (!TABLE) console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + d : '')); assert(c, name + (d !== '' ? ' · ' + d : '')); };
const src = f => readFileSync(new URL('../dist/' + f, import.meta.url), 'utf8');

// ---------------------------------------------------------------- CS2's rules (independent of arena-move.js), in HU
const CS2 = { tick: 1 / 64, F: 5.2, S: 80, A: 5.5, AA: 12, AIR: 30, G: 800, J: 301.99338, walk: .52, duck: .34 };
// speeds [CS2 weapons.vdata m_flMaxSpeed: run, alt/scoped] for the GD ids
const CS2_SPEED = { knife: [250, 250], c4: [250, 250], he: [245, 245], flash: [245, 245], smoke: [245, 245], molotov: [245, 245], incendiary: [245, 245], decoy: [245, 245], zeus: [230, 230],
  pistol: [240, 240], usps: [240, 240], p2000: [240, 240], p250: [240, 240], fiveseven: [240, 240], tec9: [240, 240], cz75: [240, 240], elite: [240, 240], deagle: [230, 230], revolver: [180, 220],
  mac10: [240, 240], mp9: [240, 240], bizon: [240, 240], p90: [230, 230], ump45: [230, 230], smg: [235, 220], mp7: [220, 220],
  ak: [215, 215], galil: [215, 215], m4: [225, 225], m4s: [225, 225], famas: [220, 220], aug: [220, 150], sg553: [210, 150],
  ssg08: [230, 230], sniper: [200, 100], g3sg1: [215, 120], scar20: [215, 120], xm1014: [215, 215], mag7: [225, 225], shotgun: [220, 220], sawedoff: [210, 210], lmg: [195, 195], negev: [150, 150] };
// One Source step of h seconds on flat open ground or in the air. b: { x, vx, y, vy, ground }, k: { wish: −1/0/1 along x, walk, duck (0–1), max (HU/s) }.
function cs2Step(b, k, h) {
  const wish = k.wish ? k.max * Math.min(k.walk ? CS2.walk : 1, 1 - (1 - CS2.duck) * (b.ground ? k.duck || 0 : 0)) : 0;
  if (b.ground) {
    const sp = Math.abs(b.vx); if (sp > 0) { const drop = Math.max(sp, CS2.S) * CS2.F * h; b.vx *= Math.max(0, sp - drop) / sp; }
    if (wish) { const cur = b.vx * k.wish, add = wish - cur; if (add > 0) b.vx += Math.min(add, CS2.A * h * Math.max(250, wish) * Math.min(1, k.max / 250)) * k.wish; }
    if (Math.abs(b.vx) < 1) b.vx = 0;
  } else if (wish) { const cur = b.vx * k.wish, add = Math.min(wish, CS2.AIR) - cur; if (add > 0) b.vx += Math.min(add, CS2.AA * h * wish) * k.wish; }
  b.x += b.vx * h;
  if (!b.ground) { b.y += b.vy * h - CS2.G * h * h / 2; b.vy -= CS2.G * h; if (b.y <= 0) { b.y = 0; b.vy = 0; b.ground = true; } }
}
// keys(t) → the keys at moment t (s); `at` = the moment of the one key change (sub-tick split there); run T seconds on CS2's
// tick grid shifted so the change falls `phase` (0–1) into its tick; samples [t from the change, b] after every part.
function cs2Run(b, keys, at, phase, T, out = []) {
  const t0 = at - phase * CS2.tick; let t = t0;
  while (t < at + T) { const e = t + CS2.tick; if (at > t && at < e) { cs2Step(b, keys(t), at - t); out.push([at - at, { ...b }]); cs2Step(b, keys(at), e - at); } else cs2Step(b, keys(t), CS2.tick); t = e; out.push([t - at, { ...b }]); }
  return out;
}
// ------------------------------------------------------------------- GD's mover, the game's clock (sub-tick keys)
const W0 = { boxes: [], bounds: null, ladders: [] };
// Frames of `fdt` s; keys change once at `at` (s, on the clock's own time) from mask m0 to m1 (bits: w 1, s 4, walk 16,
// duck 32; W = +x here); state s; T seconds after the change; samples [t from the change, {x, vx}] after each tick.
function gdRun(s, weapon, m0, m1, at, T, fdt = 1 / 60, scoped = false) {
  const clk = createMoveClock(); const I = { wish: [0, 0], look: [1, 0], walk: false, duck: false, jump: false, weapon, scoped, firing: false, pitch: 0, sub: true, fwd: [1, 0], rgt: [0, 1], mask: m0 };
  const wishOf = m => { I.wish[0] = (m & 1 ? 1 : 0) - (m & 4 ? 1 : 0); I.wish[1] = 0; I.walk = !!(m & 16); I.duck = !!(m & 32); I.mask = m; };
  clk.kb = m0; const out = []; let now = at - .5, sent = false;
  while (now < at + T) { now += fdt; if (!sent && now >= at) { pressKeys(clk, at, m1); sent = true; } wishOf(sent ? m1 : m0);
    const t0 = clk.hn ?? 0; moveTicks(s, clk, I, W0, fdt, now); const H = clk.hist;   // (each tick's moment and end state: the clock's own tick history)
    for (let k = t0; k < clk.hn; k++) { const o = (k % 32) * 25; out.push([H[o] - at, { x: H[o + 9] / HU, vx: H[o + 12] / HU }]); } }
  return out;
}
const firstT = (smp, f) => { for (const [t, b] of smp) if (t >= -1e-9 && f(b)) return t; return NaN; };
const PH = [0, .125, .25, .375, .5, .625, .75, .875];   // sub-tick phases of the change in CS2's 64 Hz tick / GD's 128 Hz tick
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
// Time from W pressed (standing) to 95 % of the max; stop time and distance after letting go at full speed; the
// counter-strafe (W let go and S pressed at full speed) to 34 % of the max and to a stop.
function cs2Metrics(id, scoped = false) { const max = CS2_SPEED[id][scoped ? 1 : 0], key = (on, dir = 1) => t => ({ wish: on(t) ? dir : 0, max });
  const t95 = mean(PH.map(ph => firstT(cs2Run({ x: 0, vx: 0, y: 0, vy: 0, ground: true }, key(t => t >= 1), 1, ph, 1.5), b => b.vx >= .95 * max)));
  const stop = PH.map(ph => { const s = cs2Run({ x: 0, vx: max, y: 0, vy: 0, ground: true }, key(t => t < 1), 1, ph, 1.5), at = s.find(([t]) => t >= 0)[1].x, end = s.find(([t, b]) => t >= 0 && b.vx === 0); return [end[0], end[1].x - at]; });
  const cs = PH.map(ph => { const s = cs2Run({ x: 0, vx: max, y: 0, vy: 0, ground: true }, t => ({ wish: t < 1 ? 1 : -1, max }), 1, ph, 1); return [firstT(s, b => b.vx <= .34 * max), firstT(s, b => b.vx <= 0)]; });
  return { max, t95, stopT: mean(stop.map(a => a[0])), stopD: mean(stop.map(a => a[1])), cs34: mean(cs.map(a => a[0])), cs0: mean(cs.map(a => a[1])) }; }
function gdMetrics(id, scoped = false) { const max = maxSpeed(id, scoped) / HU, fresh = (v = 0) => { const s = createMoveState(0); s.x = s.z = 0; s.vx = v * HU; return s; };
  const ph = PH.map(p => 10 + p * TICK);   // the change's moment within GD's own tick
  const t95 = mean(ph.map(at => firstT(gdRun(fresh(), id, 0, 1, at, 1.5, 1 / 60, scoped), b => b.vx >= .95 * max)));
  const stop = ph.map(at => { const s = gdRun(fresh(max), id, 1, 0, at, 1.5, 1 / 60, scoped), a = s.find(([t]) => t >= 0), x0 = a[1].x - a[1].vx * a[0] /* (back to the moment itself) */, end = s.find(([t, b]) => t >= 0 && b.vx === 0); return [end[0], end[1].x - x0]; });
  const cs = ph.map(at => { const s = gdRun(fresh(max), id, 1, 4, at, 1, 1 / 60, scoped); return [firstT(s, b => b.vx <= .34 * max), firstT(s, b => b.vx <= 0)]; });
  return { max, t95, stopT: mean(stop.map(a => a[0])), stopD: mean(stop.map(a => a[1])), cs34: mean(cs.map(a => a[0])), cs0: mean(cs.map(a => a[1])) }; }
// Steady speeds: walk, crouch (held long enough to be fully down), both.
function steady(id, mask) { const s = createMoveState(0); s.x = s.z = 0; const smp = gdRun(s, id, mask & ~1, mask, 10, 2); return smp[smp.length - 1][1].vx; }
// A jump from standing: apex of the feet and time in the air; a running knife jump: landing speed and the time back to 99 %.
function jump() { const s = createMoveState(0); s.x = s.z = 0; let peak = 0, t = 0; moveStep(s, { weapon: 'knife', jump: true }, W0, TICK); t = TICK; while (!s.onGround && t < 3) { moveStep(s, { weapon: 'knife' }, W0, TICK); peak = Math.max(peak, s.y / HU); t += TICK; } return { apex: peak, air: t }; }
function runJump() { const s = createMoveState(0); s.x = s.z = 0; const I = { wish: [1, 0], weapon: 'knife' }; for (let i = 0; i < 128; i++) moveStep(s, I, W0, TICK);
  moveStep(s, { ...I, jump: true }, W0, TICK); while (!s.onGround) moveStep(s, I, W0, TICK); let lo = Infinity, t = 0; I.jump = false;
  for (; t < 3; t += TICK) { moveStep(s, I, W0, TICK); const v = Math.hypot(s.vx, s.vz) / HU; lo = Math.min(lo, v); if (v >= 247.5 && lo < 247.5) break; } return { land: lo, back: t }; }
// Ladder: climbing a ladder face (arena-move.js test geometry), HU/s.
function ladder() { const wall = { minX: -10, maxX: 10, minZ: -12, maxZ: -2, y0: 0, y1: 30 }, lad = { minX: -2, maxX: 2, minZ: -2.1, maxZ: -1.8, y0: 0, y1: 30 }, w = { boxes: [wall], bounds: null, ladders: [lad] };
  const s = createMoveState(0); s.x = 0; s.z = -.7; s.y = 5; s.onGround = false; const up = { wish: [0, -1], weapon: 'knife', look: [0, -1], pitch: .2 };
  for (let i = 0; i < 32; i++) moveStep(s, up, w, TICK); const y0 = s.y; for (let i = 0; i < 32; i++) moveStep(s, up, w, TICK); return (s.y - y0) / HU / (32 * TICK); }

const GUNS = [['knife', false, 'Knife'], ['usps', false, 'USP-S'], ['ak', false, 'AK-47'], ['m4', false, 'M4A4'], ['sniper', false, 'AWP'], ['sniper', true, 'AWP scoped'], ['lmg', false, 'M249']];
const rows = GUNS.map(([id, sc, name]) => ({ id, sc, name, gd: gdMetrics(id, sc), cs: cs2Metrics(id, sc) }));
const J = jump(), RJ = runJump(), LAD = ladder();
const walkK = steady('knife', 1 | 16), duckK = steady('knife', 1 | 32), walkAk = steady('ak', 1 | 16), duckAk = steady('ak', 1 | 32);
const cs2Jump = { apex: CS2.J * CS2.J / (2 * CS2.G), air: 2 * CS2.J / CS2.G };

if (TABLE) {
  const f = (v, d = 3) => Number.isFinite(v) ? v.toFixed(d) : '—';
  console.log(`Measured with ${modArg ? modArg.slice(6) : 'dist/arena-move.js'} · GD on its real clock (moveTicks, 60 fps frames, sub-tick keys), CS2 = Source rules at 64 Hz with the sub-tick split · each time is the mean over 8 phases of the key in its tick\n`);
  console.log('| Weapon | max HU/s | 0 → 95 % (s) GD / CS2 | stop from max (s) GD / CS2 | stop distance (HU) GD / CS2 | counter-strafe to 34 % (s) GD / CS2 | counter-strafe to 0 (s) GD / CS2 |');
  console.log('|---|---|---|---|---|---|---|');
  for (const r of rows) console.log(`| ${r.name} | ${f(r.gd.max, 0)} | ${f(r.gd.t95)} / ${f(r.cs.t95)} | ${f(r.gd.stopT)} / ${f(r.cs.stopT)} | ${f(r.gd.stopD, 1)} / ${f(r.cs.stopD, 1)} | ${f(r.gd.cs34)} / ${f(r.cs.cs34)} | ${f(r.gd.cs0)} / ${f(r.cs.cs0)} |`);
  console.log(`\n| Other | GD | CS2 rule |\n|---|---|---|`);
  console.log(`| Walk, knife / AK (HU/s) | ${f(walkK, 1)} / ${f(walkAk, 1)} | ${f(250 * .52, 1)} / ${f(215 * .52, 1)} |`);
  console.log(`| Crouch, knife / AK (HU/s) | ${f(duckK, 1)} / ${f(duckAk, 1)} | ${f(250 * .34, 1)} / ${f(215 * .34, 1)} |`);
  console.log(`| Jump apex (HU) / air time (s) | ${f(J.apex, 2)} / ${f(J.air)} | ${f(cs2Jump.apex, 2)} / ${f(cs2Jump.air)} |`);
  console.log(`| Running knife jump: slowest after landing (HU/s) / back to 99 % (s) | ${f(RJ.land, 1)} / ${f(RJ.back)} | not published (CS2 Jan 2026: "a simple function of landing time") |`);
  console.log(`| Ladder climb (HU/s) | ${f(LAD, 1)} | 200 (Source MAX_CLIMB_SPEED; sv_ladder_scale_speed 0.78 unresolved) |`);
  console.log(`| Eye height standing (HU) | ${f(EYE_GD.stand / HU, 4)} | 64.0626 |`);
  process.exit(0);
}

// ---------------------------------------------------------------------------------------------------- the checks
const tick64 = CS2.tick;
for (const r of rows) {
  const g = r.gd, c = r.cs, tag = `${r.name} (max ${g.max.toFixed(0)})`;
  ok(`${tag}: max speed is CS2's m_flMaxSpeed`, Math.abs(g.max - CS2_SPEED[r.id][r.sc ? 1 : 0]) < 1e-6, `${g.max}`);
  ok(`${tag}: 0 → 95 % of the max in ${g.t95.toFixed(3)} s, CS2 ${c.t95.toFixed(3)} s (within one CS2 tick)`, Math.abs(g.t95 - c.t95) <= tick64 + 1e-9);
  ok(`${tag}: letting go stops you in ${g.stopT.toFixed(3)} s after ${g.stopD.toFixed(1)} HU, CS2 ${c.stopT.toFixed(3)} s after ${c.stopD.toFixed(1)} HU (a tick, 2 %)`, Math.abs(g.stopT - c.stopT) <= tick64 + 1e-9 && Math.abs(g.stopD - c.stopD) <= .02 * c.stopD);
  ok(`${tag}: counter-strafe to 34 % in ${g.cs34.toFixed(3)} s and to 0 in ${g.cs0.toFixed(3)} s, CS2 ${c.cs34.toFixed(3)} / ${c.cs0.toFixed(3)} s (a tick)`, Math.abs(g.cs34 - c.cs34) <= tick64 + 1e-9 && Math.abs(g.cs0 - c.cs0) <= tick64 + 1e-9);
}
// CS2's sv_accelerate_use_weapon_speed: every weapon reaches 95 % of its own max in the same time (none snappier than the knife).
{ const k = rows[0].gd.t95, spread = Math.max(...rows.filter(r => !r.sc).map(r => Math.abs(r.gd.t95 - k))); ok(`Acceleration scales with the weapon: every weapon (unscoped) reaches 95 % of its own max within 20 ms of the knife's ${k.toFixed(3)} s (1.9.1: an AK 0.30 s, an AWP 0.26 s)`, spread <= .02, `spread ${(spread * 1000).toFixed(1)} ms`); }
ok(`Walk = 0.52 × max: knife ${walkK.toFixed(2)}, AK ${walkAk.toFixed(2)} HU/s`, Math.abs(walkK - 130) < .01 && Math.abs(walkAk - 111.8) < .01);
ok(`Crouch = 0.34 × max: knife ${duckK.toFixed(2)}, AK ${duckAk.toFixed(2)} HU/s`, Math.abs(duckK - 85) < .01 && Math.abs(duckAk - 73.1) < .01);
ok(`Jump: apex ${J.apex.toFixed(2)} HU (CS2 ${cs2Jump.apex.toFixed(2)}), ${J.air.toFixed(3)} s in the air (CS2 ${cs2Jump.air.toFixed(3)}, within a tick)`, Math.abs(J.apex - cs2Jump.apex) < .05 && Math.abs(J.air - cs2Jump.air) <= TICK + 1e-9);
ok(`Landing slows a running jump (${RJ.land.toFixed(0)} HU/s at worst) and you are back to 99 % within 0.6 s (${RJ.back.toFixed(2)} s); never faster than the max`, RJ.land < 250 && RJ.back < .6);
ok(`Ladder: ${LAD.toFixed(1)} HU/s (200)`, Math.abs(LAD - 200) < 1 && Math.abs(LADDER.climb / HU - 200) < 1e-9);
ok('Eye height standing 64.0626 HU', Math.abs(EYE_GD.stand / HU - 64.0626) < 1e-9);
// The frame clock: the same keys move the same path at any frame rate (no frame-delta speed-up); a stall drops time, never adds it.
{ const ends = [], jit = [1 / 30, 1 / 60, 1 / 144, 1 / 240, 'jitter'].map(fr => { const s = createMoveState(0); s.x = s.z = 0; const clk = createMoveClock(), I = { wish: [1, 0], weapon: 'ak', look: [1, 0] }; let now = 1, t = 0, seed = 7;
    while (t < 2 - 1e-9) { const d = fr === 'jitter' ? Math.min(2 - t, (4 + ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) % 2900) / 100) / 1000) : fr; now += d; t += d; moveTicks(s, clk, I, W0, d, now); } ends.push(s.x / HU); return s.x / HU; });
  const ref = (() => { const s = createMoveState(0); s.x = s.z = 0; for (let i = 0; i < 256; i++) moveStep(s, { wish: [1, 0], weapon: 'ak' }, W0, TICK); return s.x / HU; })();
  ok(`Frame clock: 2 s of W with an AK covers ${ref.toFixed(2)} HU at 30 / 60 / 144 / 240 fps and with 4–33 ms jittered frames (never more)`, ends.every(x => Math.abs(x - ref) < .5 + 1e-6 && x <= ref + 1e-9), ends.map(x => x.toFixed(2)).join(' / ')); }
{ const s = createMoveState(0); s.x = s.z = 0; const clk = createMoveClock(), I = { wish: [1, 0], weapon: 'knife', look: [1, 0] }; let now = 1; for (let i = 0; i < 20; i++) { now += .1; moveTicks(s, clk, I, W0, .1, now); }
  ok(`A 10 fps stall: at most MAX_TICKS (${MAX_TICKS}) ticks a frame — the game runs slower than real time, never faster`, s.x / HU <= 250 * 2 + 1e-6, `${(s.x / HU).toFixed(1)} HU in 2 s (250 HU/s would be 500)`); }
// Non-physics sources of speed.
const D = await import('../dist/gd-display.js'), hu = (id, sc = false) => Math.round(maxSpeed(id, sc) / HU * 1e6) / 1e6;
ok('FOV: 73.74° up and down in a match (CS2: 90° across at 4:3, Hor+)', /inArena\(\)&&!fovOwn\?73\.74:settings\.fov/.test(src('lab.js')));
ok(`FOV across: 4:3 ${D.hfovOf(73.74, 4 / 3).toFixed(2)}°, 16:10 ${D.hfovOf(73.74, 16 / 10).toFixed(2)}°, 16:9 ${D.hfovOf(73.74, 16 / 9).toFixed(2)}° (CS2: 90 / 100.4 / 106.3)`, Math.abs(D.hfovOf(73.74, 4 / 3) - 90) < .01 && Math.abs(D.hfovOf(73.74, 16 / 9) - 106.26) < .02 && Math.abs(D.hfovOf(73.74, 1.6) - 100.39) < .02);
ok(`Mouse: sensitivity ${D.gdSens.v} × 0.022° a count (CS2 sensitivity 1.25, m_yaw = m_pitch 0.022)`, D.gdSens.v === 1.25 && Math.abs(D.lookStep(1.25) - 1.25 * .022 * Math.PI / 180) < 1e-15 && Math.abs(D.gdSens.yaw - D.gdSens.pitch) < 1e-15);
ok('Mouse: raw input (pointer lock with unadjustedMovement, no OS acceleration)', /requestPointerLock\?\.\(\{unadjustedMovement:true\}\)/.test(src('lab.js')));
ok('No view bob in a match: the bob only moves the camera outside the arena mover (CS2 has no cl_bob)', /if\(!am\)camera\.position\.y=/.test(src('lab.js')));
const MB = await import('../dist/cs-mapbuild.js');
ok('Map scale: 1 HU = 2.54 cm in the map build and the mover (1 unit = 16.5 cm)', MB.U === HU && HU === 2.54 / 16.5);
ok('Every weapon\'s run and scoped speed is CS2\'s (weapons.vdata m_flMaxSpeed)', Object.entries(CS2_SPEED).every(([id, [r, a]]) => hu(id) === r && (!['aug', 'sg553', 'sniper', 'g3sg1', 'scar20', 'revolver'].includes(id) || hu(id, true) === a)),
  Object.entries(CS2_SPEED).filter(([id, [r]]) => hu(id) !== r).map(([id]) => id).join(',') || 'all match');
// Others on your screen (multiplayer.js): the drawn moment never runs ahead of real time by more than 2 % (playOffset), and
// each pose is stamped with its frame's own moment (the position it carries follows that clock), kept to 0.1 ms by the room.
{ const MP = await import('../dist/multiplayer.js'), m = {}; let want = -100, po = MP.playOffset(m, want, 16), fast = 0, slow = 0;
  for (let i = 0; i < 600; i++) { const prev = po; want = -100 + (i > 300 ? -180 : 0) + 30 * Math.sin(i / 7); po = MP.playOffset(m, want, 16); const rate = 1 + (po - prev) / 16; fast = Math.max(fast, rate); slow = Math.min(slow || 1, rate); }
  ok(`Remote playback: the drawn moment runs at most ${((fast - 1) * 100).toFixed(1)} % faster than real time near its target (cap 2 %), slows down to ${(slow * 100).toFixed(0)} % while it grows`, fast <= 1 + MP.PLAY_UP + 1e-9 && slow >= .65 - 1e-9);
  const q = {}; MP.playOffset(q, 0, 16); ok('Remote playback: a new clock (serverNow reset the offset, or over 1 s off) is taken at once', MP.playOffset(q, 5000, 16) === 5000 && MP.playOffset(q, 5300, 16, true) === 5300);
  // (review: after a stall the delay eases 400 → 100 ms while the clock offset eases up to 240 ms — serverNow's own rates, 5 % each. Before the
  // review fix the drawn moment fell 250 ms behind and then snapped: a running body teleported ≈ 60 HU forward.)
  { const s = {}; let clk = 0, dly = 400, p = MP.playOffset(s, clk - dly, 16), step = 0, lag = 0, back = null;
    for (let i = 0; i < 2500; i++) { const e = (a, b) => { const d = b - a, k = 16 * .05; return a + (d > k ? k : d < -k ? -k : d); }; clk = e(clk, 240); dly = e(dly, 100); const prev = p; p = MP.playOffset(s, clk - dly, 16); step = Math.max(step, (p - prev) / 16); lag = Math.max(lag, clk - dly - p); if (back === null && i > 10 && Math.abs(clk - dly - p) < 1) back = i * 16; }
    ok(`Remote playback after a stall: no snap (fastest ${(step * 100).toFixed(1)} % of real time ≤ 1.9.1's 10 %), at most ${lag.toFixed(0)} ms behind, back on target in ${(back / 1000).toFixed(1)} s`, step <= 1 + MP.PLAY_CATCH + 1e-9 && lag < 250 && back !== null && back < 20000); }
  ok('Pose stamps: the frame\'s requestAnimationFrame moment (app.js → lab.update → lan.update extras.at) to 0.1 ms, kept to 0.1 ms by the room',
    /lab\.update\(dt,now\)/.test(src('app.js')) && /function update\(dt,frameAt\)/.test(src('lab.js')) && /lan\.update\(dt,active,gm\?am\.ducked:crouched,\{at:frameAt/.test(src('lab.js')) && /ct:Math\.round\(\(Number\.isFinite\(extras\.at\)\?extras\.at:performance\.now\(\)\)\*10\)\/10/.test(src('multiplayer.js')) && /ct:Number\.isFinite\(v\.ct\)\?Math\.round\(v\.ct\*10\)\/10/.test(readFileSync(new URL('../lan/room.mjs', import.meta.url), 'utf8'))); }
console.log(`PASS: movement measured against CS2 · ${n} checks`);
