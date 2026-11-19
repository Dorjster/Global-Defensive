// Global Defensive grenades, run by the host: HE, flashbang, smoke, decoy, molotov and incendiary. Shared with every
// client (the trajectory preview and the fire area use the same functions, so what you see is what the host does).
// State machine (one grenade, host side): air (flies, bounces) → effect (boom / pop / smoke / fire / decoy → fizz)
// → gone; or `void` (fell out of the world: removed at once, logged — NADE_LOG).
// Client side (weapons.js): equipped → pin pulled (press) → held → released (throw) → this.
//  · Throw: from your eye along your aim (a little upwards); left = full throw, right = short underhand, both = medium;
//    your running speed carries over. A full throw crosses most of the map.
//  · HE: explodes 1.5 s after the throw · up to 99 damage, falling off over 350 units (CS2's m_nDamage, m_flRange);
//    walls, floors, shut doors and crates block it; kevlar takes some of it.
//  · Flashbang: pops after 1.5 s · each client works out how blinded it is (3D line of sight from the eye, facing,
//    distance; smoke, walls and shut doors block); bots that see it can't shoot for a moment.
//  · Smoke: blooms once it rests (1.5 s at the earliest, 12 s at the latest) · an 18 s cloud no one sees through.
//  · Decoy: once it rests, sounds like the thrower's gun in bursts for 15 s (and shows on the enemies' radar while it
//    fires), then pops.
//  · Molotov (T) / Incendiary (CT): bursts on a floor it hits flat enough (or after 2 s in the air) · CS2's inferno: up
//    to 16 flames 42 HU apart within 150 HU, spreading over floors, down stairs and slopes, stopped by walls, each burning
//    7 s; smoke puts out the flames it covers; burns anyone in it (v53 FIRE: INFERNO below).
// Deterministic flight (v53, SPEC 1.2 — lineups land where CS2's do, on every computer, at every tick and frame rate):
//  · Every grenade has its own clock: g.at (its throw, host ms), g.n (whole 1/64 s steps flown — CS2's 64 Hz tick) and
//    g.acc (the time since its last step, s). However long the host's tick (15–100 ms, late or early), the flight
//    advances in whole NADE_DT steps up to the host's `now` — the leftover waits for the next tick — and each step is
//    the same stepNade(g, …, NADE_DT) with its anti-tunnelling sweep. Fuses, bounces, rest detection and the smoke /
//    decoy 'at rest' wait all count in these steps (age = g.n × NADE_MS), so a flash pops on step 103 whatever the tick.
//  · flyNade is that one stepper: the host (nadesTick), the client's copy of a flight (arena-nades-view.js, phys-smooth.js
//    flightFrame) and the trajectory preview (predictThrow / simThrow) all call it, so all three take the same steps
//    from the same state; nadeDrawn draws a copy between its last two steps (one step behind, smooth at any fps).
//  · The throw itself (throwPacket): from the SIMULATED eye — the movement's feet + CS2's eye height (NADE_EYE, 64.06
//    standing / 46.04 crouched), never the drawn camera (bob, step smoothing, interpolation) — along the raw view
//    angles, with the movement's velocity at the release tick (arena-move.js pressThrow: sub-tick fraction; a jump and a
//    release on the same tick → a jump-throw at the take-off velocity). Sent unrounded (JSON doubles); the host uses it
//    as sent (LAN trust) on the same nadeMesh (both build it with mapBoxes from the same map file).
// After the first contact (v53 LINEUPS — the CS2 feel audit, SPEC ADDENDUM 9; bounce, meshHit / boxWayOut, goesOff):
//  · SOURCE RULES (the public SDK's CBaseCSGrenadeProjectile::ResolveFlyCollisionCustom, PhysicsToss and Spawn, which
//    CS2's grenades inherited; not in the CS2 files): ONE reflection a 1/64 s tick (backoff 2) × elasticity 0.45 × the
//    surface's 1.0 (a player's 0.3), clamped to 0.9 — a later touch in the same tick only pushes it out (the rest of the
//    tick's PhysicsPushEntity), so a rolling grenade loses 55 % a tick; on a floor (normal up > 0.7) it rests once its
//    speed² is under 30² (off a player only stopped); breakable glass: it breaks and the grenade keeps 0.4 of its velocity;
//    the box hull (±2 units: an edge or a corner answers with a plane, never a rounded normal). Ours: BOUNCE .45,
//    PLAYER_BOUNCE, STOP 30 u/s, GLASS_KEEP .4, boxWayOut; the hull's size stays R = .35 (2.27 units: 2.0 and 3.0 both land
//    fewer of the lineups below). The box itself is built (NADE_HULL 'box', nade-mesh.js boxAt) but NOT shipped: see NADE_HULL.
//  · CS2's collision layers: its window props ("window": solid, not blocking light or sight, nothing excluded — scripts/
//    collision_properties.txt; breakable) become breakable glass panes at load (nade-mesh.js windowPanes → cs2-map.js);
//    grenade clips stay in, player-only clips were never in (tools/maps/nade-mesh.mjs). NOT like CS2 yet: csgo_railing
//    and the other layers that exclude thrown grenades are solid here (the map file keeps no layer per triangle).
//  · FITTED to the 366 public CS2 lineups (tests/fixtures/cs2-lineups-public.json, players' setpos/setang and CS2's
//    recorded landing / pop point — not CS2 files): which plane the box answers with at an edge (boxWayOut); a window
//    prop's pane lets the grenade through at full speed (hitMover.win); the window panes' shape rule (nade-mesh.js).
//  · OURS, checked: a smoke / decoy goes off on the step it rests (Source re-checks every 0.2 s — equal on the lineups'
//    air times: goesOff).
//  · Hits within 32 HU (smoke) / 16 HU at the 1.6 s pop (flash), the same measure before and after (tests/gd-lineups.mjs;
//    scratchpad lineups/harness2.mjs): 189 → 209 of 366 (21 more, 1 lost) — smoke standing 48 → 52 of 77, crouched 2 → 2
//    of 3, jump 83 → 94 of 217; flash standing 31 → 32 of 37, crouched 0 of 1, jump 25 → 29 of 31; by map smokes /
//    flashes: Mirage 21 → 22 / 11 → 12, Dust II 29 → 33 / 17 → 19, Inferno 19 → 20 / 5, Nuke 11 → 15 / 3 → 5, Anubis
//    20 → 21 / 3, Ancient 23 → 27 / 9, Overpass 10 / 8; median miss 29.0 → 13.5 HU. The flashes that popped on CS2's
//    point before still do, to the same 5.24 HU on average.
import { nadeVoCue } from './gd-nade-vo.js';   // (CS2's grenade-throw voice line and radio: the host's cue)
import { EYE, weaponById, defaultPistol, hitDamage } from './weapons-data.js';
import { hurt, applyHit, isDown, recording, statOf } from './combat-logic.js';
import { lineOfSight, segmentClear, ARENA_MAPS, floorAt } from './arena-maps.js';
import { ARENA } from './facility-layout.js';
import { boxesNear, boxesAlong } from './box-grid.js';
import { waterTop, bedAt, onWater } from './gd-water.js';
// (b14 defuse: a defuser may throw — CS2 / SDK, the owner's list; b13's refusal here is gone)   // (b13 water: a grenade into CS2's water)
const SO = [], FA = [], FB = [], GU = [];   // nearby boxes per query (box-grid.js)

const HU = 2.54 / 16.5;
export const NADES = {
  // (fuses, CS2's: an HE and a flash go off 1.5 s after the throw; a smoke once it rests, 1.5 s at the earliest; a
  // molotov on the first floor it hits, or bursts after 2 s in the air)
  // HE (weapons.vdata weapon_hegrenade): m_nDamage 99, m_flRange 350 (the blast's reach, HU), m_flArmorRatio 1.2 → ap
  // .6 (half the ratio through kevlar, as every gun's `ap` in weapons-data.js).
  he: { id: 'he', name: 'HE Grenade', kind: 'nade', price: 300, fuse: 1500, think: 200, dmg: 99, radius: 350 * HU, ap: .6 },
  flash: { id: 'flash', name: 'Flashbang', kind: 'nade', price: 200, fuse: 1500, think: 200, radius: 2000 * HU },   // (think: v53 S2 — it pops on the first 0.2 s think after the fuse, 1.609 s: goesOff)
  smoke: { id: 'smoke', name: 'Smoke Grenade', kind: 'nade', price: 300, fuse: 1500, radius: 144 * HU, lasts: 18000, maxAir: 12000 },   // (b15 ITEM 21: CS2's cloud — 144 HU round, about 150 HU high [WEB, the owner's parity doc]; 1.5–1.9.1 had 164 round and 30 % more height (vert .91), the owner's earlier choice, now dropped. On open ground the drawn cloud is 144 HU round, 151 HU high — VOX_UP, SMOKE.fill; tests/gd-smoke-size.mjs)
  // Decoy ($50, m_nPrice): goes off once it rests like a smoke (12 s at the latest), then DECOY below.
  decoy: { id: 'decoy', name: 'Decoy Grenade', kind: 'nade', price: 50, fuse: 1500, maxAir: 12000 },
  // (v53 FIRE: radius — the fire's reach, INFERNO.range + a flame's half width, 180 HU; it was 37 units = 240 HU of
  // flooded cells, ~3× CS2's area. lasts: each flame's 7 s, inferno_flame_lifetime; the whole fire: g.fe)
  molotov: { id: 'molotov', name: 'Molotov', kind: 'nade', team: 't', price: 400, fuse: 2000, radius: 180 * HU, lasts: 7000, dps: 40, airburst: 128 * HU },
  // The Counter-Terrorists' fire grenade (m_nPrice 500, m_nDamage 40 like the molotov's): the same fire, its own id.
  incendiary: { id: 'incendiary', name: 'Incendiary Grenade', kind: 'nade', team: 'ct', price: 500, fuse: 2000, radius: 180 * HU, lasts: 7000, dps: 40, airburst: 128 * HU },
};
export const NADE_IDS = Object.keys(NADES), MAX_NADES = 4, MAX_FLASH = 2;
// The fire grenades (one burning rule set; a player carries one of them at a time — CS2's AMMO_TYPE_MOLOTOV).
export const FIRE_KINDS = { molotov: 1, incendiary: 1 }; export const isFire = kind => FIRE_KINDS[kind] === 1;
// Decoy (CS2): its rest starts a gun show — bursts of the thrower's gun (their primary, else their pistol, picked at the
// throw) for `lasts` ms, then a small pop. Shots: CS:GO's decoy pattern as far as we know it (approximations, not CS2
// figures): bursts of 3–6 for automatic guns at the gun's own rate, 1–3 for the rest (a human's pace at least), a
// pause of 0.6–2.4 s between bursts. Radar (deliberate rule, for gd-radar): while it fires — within `blip` ms of a shot
// — the decoy shows on the thrower's ENEMIES' radar as an enemy at its spot (decoyBlip). The pop: ours (≤ dmg HP
// within `radius`), not a CS2 figure (weapons.vdata's m_nDamage 50 for weapon_decoy is the grenades' shared default —
// the flashbang and smoke list the same 50 — not the pop's).
export const DECOY = { lasts: 15000, start: 300, blip: 1000, dmg: 5, radius: 64 * HU, pop: 600 };
// Flight, exactly CS2's (Source) grenade physics in our units (1 hammer unit = HU): a throw leaves at 675 u/s × the
// strength's power (long 1.0, medium 0.65, short 0.3), under 0.4 × 800 u/s² gravity; bounces keep 45 %.
// (THROW: weapons.vdata m_flThrowVelocity 750.0 — the same for all seven grenades in the user's CS2 scripts/weapons.vdata
// — × 0.9, Source's CBaseCSGrenade::ThrowGrenade clamp(750 × 0.9, 15, 750) = 675; GRAVITY: sv_gravity 800 × the
// grenade's 0.4 gravity scale — CS2's cvar default is in its server binary, not in the install's data files.)
export const GRAVITY = 320 * HU, THROW = 675 * HU, BOUNCE = .45, R = .35;
// v53 LINEUPS (phase C): Source's grenade hull is a box, ±2 units (CBaseCSGrenadeProjectile::Spawn SetSize(-2 -2 -2,
// 2 2 2) — SOURCE RULE, the public SDK); NADE_BOX is its half-size (nade-mesh.js boxAt: an exact box–triangle test). Which
// hull flies on CS2's triangles is NADE_HULL: 'ball' (R + boxWayOut, as before) SHIPS; 'box' only for the tools and tests
// (setNadeHull — never called by the game, so the host and every client always fly the same one). Why not the box:
// MEASURED on the 366 public lineups (tools/lineup-harness.mjs --hull box) it nets 213 vs 210 but by trading in losses of
// 300–400 HU (Dust2 b-site-cutoff-from-doors1, Anubis e-box-one-way, Ancient ct-lane-from-xbox: at a wall's top the SAT
// test's shallowest axis is an edge's cross, a diagonal way out that throws the grenade up onto the ledge), drops three
// shipped seeds and three maps' floors (Mirage 22 → 21, Inferno 20 → 19, Nuke 15 → 13 smokes); which plane a real box
// takes there is our approximation, not a known Source rule (the box with edge crosses never an answer: 206; the box with
// the ball's direction at an edge: 187). Settle it with demo data (tools/cs2-nade-demo.mjs), then flip the default.
export const NADE_BOX = 2 * HU;
export const SPAWN_BACK = 6 * HU;   // (b12: CS2's spawn 6 u back from the throw trace's end — throwStart)
export let NADE_HULL = 'ball', NADE_H = R, NADE_HR = R;   // (NADE_H: the hull's reach from a surface; NADE_HR: the r handed to nadeMesh.contact — negative: the box)
export function setNadeHull(k) { NADE_HULL = k === 'box' ? 'box' : 'ball'; NADE_H = NADE_HULL === 'box' ? NADE_BOX : R; NADE_HR = NADE_HULL === 'box' ? -NADE_BOX : R; }
// v53: the grenades' fixed tick — CS2's 64 Hz (1/64 s = 15.625 ms, exact in binary) — and the eye a throw starts from:
// standing 64.06 HU over the feet (MEASURED: CS2's own getpos lines on Mirage minus CS2's floor under them, from the
// user's map file — 64.062 and 64.063 HU, tests/gd-lineups.mjs's Cart lineups; CS:GO's networked m_vecViewOffset is
// 64.062561), crouched 46.04 HU (CS:GO's VEC_DUCK_VIEW 46.044968 as CS2 networks it — no crouched getpos line or data
// file in the install to measure it from: not verified here), in between with the duck.
export const NADE_HZ = 64, NADE_DT = 1 / NADE_HZ, NADE_MS = 1000 / NADE_HZ;
// b12 PHYSICS (nades): CS2 moves a grenade in two half-tick substeps (1/128 s) a tick (WEB: memorin.app/mechanics/grenade-
// gravity, "CAPTURE-VERIFIED") — so a bounce resolves once a half tick (stepNade's tk), not once a tick (Source's PhysicsToss).
export const NADE_SUB_HZ = 128;
export const NADE_EYE = { stand: 64.0626 * HU, duck: 46.045 * HU };
export const throwEye = duck => NADE_EYE.stand + (NADE_EYE.duck - NADE_EYE.stand) * Math.max(0, Math.min(1, +duck || 0));
export const STRENGTH = { long: 1, medium: .5, short: .25 };   // (kept for old saves / validation)
// CS2's throw strength per mode (m_flThrowStrength): long = 1, medium (both buttons) = 0.5, short (right) = 0.
export const POWER = { long: 1, medium: .5, short: 0 };
// (b14 defuse) CS2's strength is a number, 0…1 (SDK weapon_basecsgrenade.cpp: m_flThrowStrength approaches 0.5 + 0.5·M1 −
// 0.5·M2 at 1.3 a second while the pin is out — weapons.js): a throw carries a name (exactly 1 / 0.5 / 0) or that number.
export const powerOf = s => typeof s === 'number' ? (Number.isFinite(s) ? Math.max(0, Math.min(1, s)) : 1) : POWER[s] ?? 1;
export const strengthOf = s => typeof s === 'number' ? (Number.isFinite(s) ? Math.round(Math.max(0, Math.min(1, s)) * 1e4) / 1e4 : 'long') : POWER[s] !== undefined ? s : 'long';
export const underhand = s => s === 'short' || typeof s === 'number' && s < .5;   // (the underhand clip: OURS below 0.5 — CS2's IsThrownUnderhand threshold is not in the files)
const key = n => String(n || 'Engineer').trim().toLowerCase().slice(0, 40) || 'engineer';
export const nadesOf = l => Array.isArray(l?.nades) ? l.nades : [];
// Room for one more of this kind? (four in all, two flashbangs, one of each other kind — one fire grenade, a molotov or
// an incendiary)
export const canCarry = (list, kind) => list.length < MAX_NADES && (kind === 'flash' ? list.filter(k => k === 'flash').length < MAX_FLASH : !list.some(k => k === kind || (isFire(k) && isFire(kind))));
const num = v => { const n = +v; return Number.isFinite(n) ? n : 0; };   // (a throw's numbers: NaN / ±Infinity → 0)
// The launch velocity for an aim (dx, dy, dz), a strength and the thrower's run velocity (vx, vz), as CS2 does it:
// the aim pitch is remapped so a level aim throws 10° up — looking down by 100/90 of the angle, up by 80/90, so
// straight down still throws straight down and straight up straight up (Source's ThrowGrenade, kept by CS:GO and CS2:
// a lineup's angles land where CS2's do) — speed is 675 × (power × 0.7 + 0.3), and 1.25 × the
// thrower's velocity is added (running throws go further). v53: the thrower's velocity is taken whole — Source's
// ThrowGrenade adds GetAbsVelocity() × 1.25 with no clamp (the old ±60 units/s = ±390 HU/s clamp was ours and cut only
// throws made while falling fast); the flight's own cap is sv_maxvelocity (stepNade's MAX_V, 3500 HU/s).
export function launch(a, o = null) {   // (o: v53 S2 — into this object instead of a new one: the practice preview, allocation-free)
  const n = Math.hypot(num(a.dx), num(a.dy), num(a.dz)) || 1, dx = num(a.dx) / n, dy = num(a.dy) / n, dz = num(a.dz) / n, P = powerOf(a.strength);
  const down = -Math.asin(Math.max(-1, Math.min(1, dy))) * 180 / Math.PI, pitch = down >= 0 ? -10 + down * 100 / 90 : -10 + down * 80 / 90, up = -pitch * Math.PI / 180;
  const h = Math.hypot(dx, dz) || 1, cu = Math.cos(up), speed = THROW * (P * .7 + .3);
  const vx = dx / h * cu * speed + num(a.vx) * 1.25, vy = Math.sin(up) * speed + num(a.vy) * 1.25, vz = dz / h * cu * speed + num(a.vz) * 1.25;
  if (o) { o.vx = vx; o.vy = vy; o.vz = vz; return o; } return { vx, vy, vz }; }
// Where a throw starts (Source): the eye, lower for weaker throws (power × 12 − 12 units), then 22 units ahead along
// the throw's own direction (the remapped pitch: 10° up for a level aim — Source traces along angThrow, not the eye's
// aim) — short of a wall in the way (a grenade thrown against a wall starts on this side of it). On a CS2 map it is
// swept from the eye itself — down to the hand, then out along the throw: a surface crossed on the way (a wall, a low
// ceiling, a railing; one-faced CS2 walls too; a shut door, a whole crate, an intact pane) stops it NADE_H short (the hull's reach), then it steps back along the way until the
// grenade touches nothing — a grenade never starts inside or behind a wall.
// b12 PHYSICS (nades): then SPAWN_BACK (6 u) back along the throw — CS2 spawns the grenade at the 22 u hull trace's end
// minus 6 u along the forward vector, 16 u out when nothing is in the way (WEB: memorin.app/mechanics/grenade-throw,
// reverse-engineered from CS2's server and demos). CHECKED on CS2's own recorded flashbang pops (tests/fixtures/
// cs2-lineups-public.json, 66 standing / jump flashes): the pop point lies on our flight to a median 0.9 HU standing, 2 HU
// jumping (22 u: 5.5 / 5.4 HU, always ~4.4 HU short along the throw); smokes within 32 HU of CS2's rest 147 → 153 of 297.
export function throwStart(a, boxes = null, bounds = null, o = null) {   // (o: v53 S2 — into this object, allocation-free)
  TSA.dx = a.dx; TSA.dy = a.dy; TSA.dz = a.dz; const v = launch(TSA, TSV), n = Math.hypot(v.vx, v.vy, v.vz) || 1, dx = v.vx / n, dy = v.vy / n, dz = v.vz / n;
  const x = num(a.x), ey = num(a.y) || EYE, y = ey + (powerOf(a.strength) * 12 - 12) * HU, z = num(a.z);
  let t = 22 * HU; const M = boxes?.nadeMesh;
  // (The doors, crates and panes too, while shut / whole: their boxes grown by R — where the ball first touches one, as
  // in flight; a pane of no thickness counts — a pane included, the flight then breaks it. A sweep of the triangles
  // alone started a throw 16 HU from a shut door on its far side.)
  if (M) { const mv = boxes.movers, drop = ey - y, reach = (w, wm, L) => Math.min(w <= 1 ? w * L - NADE_H : Infinity, wm <= 1 ? wm * L - 1e-3 : Infinity);
    if (drop > 1e-6) { const d = reach(meshFirst(M, x, ey, z, x, y, z), moverFirst(mv, x, ey, z, x, y, z, true, NADE_H), drop); if (d < Infinity) return backOff(boxes, bounds, x, ey, z, 0, -1, 0, d, o); }   // (something between the eye and the hand: from the eye, short of it)
    const ex = x + dx * t, ey2 = y + dy * t, ez = z + dz * t, r = Math.min(t, reach(meshFirst(M, x, y, z, ex, ey2, ez), moverFirst(mv, x, y, z, ex, ey2, ez, true, NADE_H), t)) - SPAWN_BACK;   // (b12: the trace's end less CS2's 6 u)
    return r >= 0 ? backOff(boxes, bounds, x, y, z, dx, dy, dz, r, o) : pt(o, x + dx * r, y + dy * r, z + dz * r); }   // (a wall nearer than 6 u: CS2's spawn lies behind the hand, on the thrower's side)
  if (boxes) for (let s = 2 * HU; s <= t; s += 2 * HU) if (solid(boxes, bounds, x + dx * s, y + dy * s, z + dz * s)) { t = Math.max(0, s - 2 * HU - R); break; }
  t -= SPAWN_BACK; return pt(o, x + dx * t, y + dy * t, z + dz * t); }
const TSA = { dx: 0, dy: 0, dz: 0, strength: 'long' }, TSV = { vx: 0, vy: 0, vz: 0 }, pt = (o, x, y, z) => { if (!o) return { x, y, z }; o.x = x; o.y = y; o.z = z; return o; };
// From (x, y, z), `t` along (dx, dy, dz) at most: the furthest point where the ball touches nothing, stepping back R/2
// at a time (the start itself at worst).
function backOff(boxes, bounds, x, y, z, dx, dy, dz, t, o = null) { for (; t > 0; t -= R / 2) if (!solid(boxes, bounds, x + dx * t, y + dy * t, z + dz * t)) break; t = Math.max(0, t); return pt(o, x + dx * t, y + dy * t, z + dz * t); }
// The map's grenade bounds for a game (its grid: arena-logic.js geo), or null.
const boundsOf = game => { const m = ARENA_MAPS[game?.arena?.map]; if (!m?.size) return null; const [w, d] = m.size; return { minX: ARENA.cx - w / 2, maxX: ARENA.cx + w / 2, minZ: ARENA.cz - d / 2, maxZ: ARENA.cz + d / 2 }; };
// Throw from the eye along (dx, dy, dz): one grenade leaves the loadout (never two for one throw). The host takes the
// client's eye as sent (fair under lag; LAN trust — it is not pulled to the last pose heard, which test rigs and
// spectator throws do not match); numbers that are not finite are refused (a string such as '1e999' is Infinity, and
// a grenade at Infinity went NaN for its whole fuse on every client).
export function throwNade(game, name, kind, a, now = Date.now()) {
  if (!NADES[kind]) throw Error('Unknown grenade');
  const l = game.arena?.loadout?.[key(name)], list = Array.isArray(l?.nades) ? l.nades : [], i = list.indexOf(kind);   // (no loadout is made for a thrower without one: a throw never hands out a pistol)
  const P = game.arena?.practice, again = !!(P && a.rethrow);   // (v53 S2, practice only: sv_rethrow_last_grenade throws your last one again without one in hand; sv_infinite_ammo 1 keeps a thrown one)
  if (i < 0 && !again) throw Error('You have no ' + NADES[kind].name);
  const r = game.combat?.d?.round; if (r && (['freeze', 'warmup'].includes(r.phase) || r.phase === 'over' && game.combat.d.matchOver) || game.arena?.lobby && !game.arena.lobby.started || game.combat?.d?.paused) throw Error('You can’t throw now');
  for (const f of ['x', 'y', 'z', 'dx', 'dy', 'dz', 'vx', 'vy', 'vz', 'pitch', 'yaw', 'frac', 'jl']) if (a[f] !== undefined && a[f] !== null && !Number.isFinite(+a[f])) throw Error('Bad throw');   // (pitch / yaw / frac: v53's sub-tick release, throwPacket)
  const bx = solidsOf?.(game) || null, boxes = bx?.length ? bx : null, bounds = boundsOf(game);
  if (i >= 0 && !again && !P?.nades) list.splice(i, 1); const C = game.combat; C.nades ??= []; C.nadeSeq = (C.nadeSeq || 0) + 1; const ar = cs2Release(a, THROW_DELAY, boxes, bounds), v = launch(ar), s0 = throwStart(ar, boxes, bounds), id = 'n' + C.nadeSeq;   // (v53 S2: CS2's throw delay — cs2Release, with the map's collision)
  const g = { id, kind, by: String(name).slice(0, 40), ...(game.combat?.d?.ctl?.[key(name)] ? { cb: game.combat.d.ctl[key(name)].n } : {}), ...s0, ...v, at: now, n: 0, acc: 0, phase: 'air', still: 0, strength: typeof a.strength === 'number' ? strengthOf(a.strength) : STRENGTH[a.strength] ? a.strength : 'long', ...(a.jt ? { jt: true } : {}) };   // (n / acc: its own 64 Hz clock — flyNade; jt: a jump-throw, for the practice tools)
  if (kind === 'decoy') { const team = game.combat?.d?.teams?.[key(name)] || null; g.gun = l.primary || l.secondary || defaultPistol(team); g.team = team; g.seed = (C.nadeSeq * 7919 + (now % 100003)) % 2147483646 + 1; }   // (the thrower's primary, else pistol; the side whose enemies hear it)
  { const vo = nadeVoCue(game, name, kind, now); if (vo >= 0) g.vo = vo; }   // (CS2's throw voice line: the host decides whether the side's voice speaks — its 1 s block — and the take; gd-nade-vo.js)
  C.nades.push(g); traceStart(game, g);
  return 'Threw a ' + NADES[kind].name;
}
// Solid at (x, y, z)? (map boxes, the floor, the map edge) hitMover: the door or breakable it was, if any.
// keepPanes (stepNade: a copy's g.panes — a client's replay of the host's toss, which broke them): panes taken as whole
// for that copy though broken here, until it meets each (the host broke it at the first touch: then it is off for the
// copy too), so it slows at them as the host's flight did (no 11-unit snap when it lands).
let hitMover = null, keepPanes = null;
const whole = b => !b.off || keepPanes !== null && b.mat === 'glass' && keepPanes.includes(b.mover);
function solid(boxes, bounds, x, y, z) {
  if (boxes.nadeMesh) return meshHit(boxes, bounds, x, y, z);
  if (y < R) return true; if (bounds && (x < bounds.minX || x > bounds.maxX || z < bounds.minZ || z > bounds.maxZ)) return true;
  // A map file: its own shapes (bsp-map.js nadeSolid: no player clips, gaps as small as the map has them), and its
  // doors and breakables while shut / whole.
  hitMover = null; if (boxes.nadeSolid) { if (boxes.nadeSolid(x, y, z)) return true; for (const b of boxes.movers) if (whole(b) && x > b.minX - R && x < b.maxX + R && z > b.minZ - R && z < b.maxZ + R && y > b.y0 - R && y < b.y1 + R) { hitMover = b; return true; } return false; }
  for (const b of boxesNear(boxes, x - R, z - R, x + R, z + R, SO)) if (x > b.minX - R && x < b.maxX + R && z > b.minZ - R && z < b.maxZ + R && y > b.y0 - R && y < b.y1 + R) return true; return false;
}
// A CS2 map with its grenade triangles (boxes.nadeMesh, dist/nade-mesh.js): does the grenade's ball touch something
// at (x, y, z)? Then N is the way out (the surface's own direction; round at an edge or a corner — boxWayOut turns it
// into a plane) and DEPTH how far in. (NADE_HULL 'box': the box itself, its plane as it is — nade-mesh.js boxAt.)
// The map's edge (its grid's bounds: walls the map file has as clips), its doors and breakables (by their boxes) as
// before — and no floor of our own: under CS2's lowest triangle there is nothing (a grenade falling VOID_DEPTH past
// it has left the world: stepNade marks it g.void; the old plane at the lowest player floor held grenades in mid-air
// over the Anubis canal and caught every lob over an outer wall).
const CT = new Float64Array(7), PEN = new Float64Array(6); let DEPTH = 0;   // (CT[4..6]: the touched face's own normal — v53 LINEUPS boxWayOut)
function meshHit(boxes, bounds, x, y, z) {
  hitMover = null; hitKind = 3;
  if (bounds) { const e = Math.min(x - bounds.minX, bounds.maxX - x, z - bounds.minZ, bounds.maxZ - z); if (e < 0) { N[1] = 0; N[0] = e === x - bounds.minX ? 1 : e === bounds.maxX - x ? -1 : 0; N[2] = N[0] ? 0 : e === z - bounds.minZ ? 1 : -1; DEPTH = -e; return true; } }
  hitKind = 2; for (const b of boxes.movers || NONE) { if (!whole(b) || x <= b.minX - NADE_H || x >= b.maxX + NADE_H || z <= b.minZ - NADE_H || z >= b.maxZ + NADE_H || y <= b.y0 - NADE_H || y >= b.y1 + NADE_H) continue; hitMover = b;   // (a door's box grown by the hull's reach)
    const p = PEN; p[0] = x - (b.minX - NADE_H); p[1] = b.maxX + NADE_H - x; p[2] = y - (b.y0 - NADE_H); p[3] = b.y1 + NADE_H - y; p[4] = z - (b.minZ - NADE_H); p[5] = b.maxZ + NADE_H - z; let k = 0; for (let i = 1; i < 6; i++) if (p[i] < p[k]) k = i;
    N[0] = k === 0 ? -1 : k === 1 ? 1 : 0; N[1] = k === 2 ? -1 : k === 3 ? 1 : 0; N[2] = k === 4 ? -1 : k === 5 ? 1 : 0; DEPTH = p[k]; return true; }
  hitKind = 1; CT[4] = CT[5] = CT[6] = 0; if (boxes.nadeMesh.contact(x, y, z, NADE_HR, CT)) { if (NADE_HR < 0) { N[0] = CT[0]; N[1] = CT[1]; N[2] = CT[2]; } else boxWayOut(); DEPTH = CT[3]; return true; }   // (NADE_HR < 0: the box — its plane is the way out as it is)
  return false;
}
let hitKind = 0;   // (what meshHit met: 1 a CS2 surface, 2 a door / breakable, 3 the map's edge)
// v53 LINEUPS — the way out of a Source grenade's box, into N. Source's grenade is a box, not a ball
// (CBaseCSGrenadeProjectile::Spawn: SetSize(-2 -2 -2, 2 2 2), "smaller, cube bounding box so we rest on the ground" —
// SOURCE RULE, the public SDK, not in the CS2 files), and a box traced against the world answers with a plane — the face
// it met, or an axial (bevel) plane where its flat side or edge meets an edge or a corner — never the rounded direction a
// ball gets there, which threw grenades sideways off ledges, window frames and door edges. So: on a face, the face's
// normal (the ball's way out is the same); at an edge or a corner, whichever of the touched face's normal and the three
// axes (towards the ball) lies nearest the ball's way out. Which plane a real box would pick there is our approximation
// (FITTED: all 366 public CS2 lineups, tests/fixtures/cs2-lineups-public.json, which are not CS2 files — +12 hits, −2,
// no flash pop moved: v53 notes). Without the face's normal (CT[4..6] zero: an older wrapper) the ball's way out stands.
const EDGE_COS = .9999;
function boxWayOut() {
  const rx = CT[0], ry = CT[1], rz = CT[2], k = CT[4] * rx + CT[5] * ry + CT[6] * rz < 0 ? -1 : 1, fx = CT[4] * k, fy = CT[5] * k, fz = CT[6] * k, c = fx * rx + fy * ry + fz * rz;   // (the face turned towards the ball)
  N[0] = rx; N[1] = ry; N[2] = rz; if (!(fx * fx + fy * fy + fz * fz > .5) || !(c < EDGE_COS)) return;
  N[0] = fx; N[1] = fy; N[2] = fz; const ax = Math.abs(rx), ay = Math.abs(ry), az = Math.abs(rz);
  if (ax >= ay && ax >= az) { if (ax > c) { N[0] = rx > 0 ? 1 : -1; N[1] = 0; N[2] = 0; } }
  else if (ay >= az) { if (ay > c) { N[0] = 0; N[1] = ry > 0 ? 1 : -1; N[2] = 0; } }
  else if (az > c) { N[0] = 0; N[1] = 0; N[2] = rz > 0 ? 1 : -1; } }
// Where the segment a→b first crosses CS2's triangles: its fraction (0…1; Infinity: nowhere) and the crossed surface's
// unit normal into FN, turned back towards a (nade-mesh.js first(); without it — an older map wrapper — bisection on
// blocked(), the normal then straight back along the segment). sightOnly: only surfaces that stop sight.
const FN = new Float64Array(3), NONE = [];
function meshFirst(M, ax, ay, az, bx, by, bz, sightOnly = false) {
  const dx = bx - ax, dy = by - ay, dz = bz - az;
  if (M.first) { const w = M.first(ax, ay, az, bx, by, bz, sightOnly, FN); if (!(w <= 1)) return Infinity; if (FN[0] * dx + FN[1] * dy + FN[2] * dz > 0) { FN[0] = -FN[0]; FN[1] = -FN[1]; FN[2] = -FN[2]; } return w; }
  if (!M.blocked(ax, ay, az, bx, by, bz, sightOnly)) return Infinity; let lo = 0, hi = 1; for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (M.blocked(ax, ay, az, ax + dx * m, ay + dy * m, az + dz * m, sightOnly)) hi = m; else lo = m; }
  const L = Math.hypot(dx, dy, dz) || 1; FN[0] = -dx / L; FN[1] = -dy / L; FN[2] = -dz / L; return hi; }
// One physics step of a flying grenade (host tick, client copy, preview, a dropped gun), as Source moves a grenade, in
// substeps never longer than SUB (most of its radius) — as many as its speed and the gravity it gains over dt need, so a
// long host tick or a client catching up takes more of them, never longer ones (the old fixed cap of 24 let a 100 ms
// tick pass thin walls) — and on CS2's triangles each substep's committed path is swept: a surface the centre would
// cross (a one-faced wall, a thin floor) stops it there, R on the side it came from. Nothing is passed through at any
// tick length. On a hit it moves into (Source's ResolveFlyCollisionCustom, once a 1/64 s tick — bounce): reflected off
// the surface's way out (slopes too; at an edge or a corner the box's plane, boxWayOut), 45 % of the speed kept; on a
// floor (normal up more than 0.7, ~45°) it stops dead once slower than 30 u/s, off a wall too slow it drops. A breakable
// glass pane it meets breaks (the host's word) and it flies on at GLASS_KEEP — Source's breakthrough: 'slow our flight a
// little bit', the whole velocity × 0.4, for a func_breakable / func_breakable_surf (SOURCE RULE, the public SDK, not in
// the CS2 files) — or, one of CS2's window props (cs2-map.js: hitMover.win), at full speed: CS2's own lineups through
// them pop where an unslowed grenade does (Nuke T roof → A flash 3.7 HU, silo yard 4.7; at 0.4 they pop short and miss
// — FITTED to tests/fixtures/cs2-lineups-public.json, not CS2 files). Speed is capped at Source's sv_maxvelocity
// (3500 u/s). Falling VOID_DEPTH under the map's lowest triangle marks g.void (out of the world); numbers gone non-
// finite mark g.bad. Allocation-free. Returns true when it hit a floor; lastNy: the most upward-facing surface hit.
// b12 PHYSICS (nades) — CS2's rest rule for a thrown grenade (WEB: memorin.app/mechanics/grenade-bounce, CS2 server
// build 1.41.6.8 reverse-engineered, 983 recorded bounces on Mirage / Dust II): after a bounce slower than 20 u/s it stops;
// on a surface whose normal points up more than 0.1 (any floor or slope, not only Source's 0.7) it is at rest there and
// then. Off a wall (n.z ≤ 0.1) it only stops and drops (Source: never at rest on a wall). STOP (Source's 30 u/s) stays for
// the bodies and the dropped items (gd-drop-phys / b11 DROP). Public lineups: neutral (152 → 152 of 297 within 32 HU).
const NADE_STOP = 20 * HU, REST_NY = .1, PAD_V2 = 96000 * HU * HU;   // (PAD_V2: the floor padding's speed², bounce below)
const STOP = 30 * HU, SUB = R * .8, N = new Float64Array(3), DIRS = [], GLASS_KEEP = .4, MAX_V = 3500 * HU, VOID_DEPTH = 64 * HU, STILL = 1;
let lastNy = -1, probe = null;
// Tests: a function called after each substep a flight moves (g, and where it was: ox, oy, oz) — the sweep test checks
// every committed piece of path against the map's triangles. null (the game): nothing.
export function setNadeProbe(fn) { probe = typeof fn === 'function' ? fn : null; }
// v53 PROPS: the physics props (gd-props.js installs it: the host's simulation, propsTick, or a page's copy of the host's
// word, propsNet; null: none). propHit(x, y, z, R, g, out) — a thrown grenade (g.kind, not a dropped gun's toss) inside
// a prop: out = [nx, ny, nz, depth] its way out; the host's own flight pushes the prop, a preview or a copy (g.view) only
// bounces (so the preview is the host's flight). The grenade bounces off at the world's 0.45 (Source's ResolveFlyCollision-
// Custom keeps the full elasticity off anything that is no player) and may come to rest on top of one (a floor).
let propHit = null; const PROP_N = new Float64Array(4);
export function setNadeProps(fn) { propHit = typeof fn === 'function' ? fn : null; }
for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) if (x || y || z) { const l = Math.hypot(x, y, z); DIRS.push([x / l, y / l, z / l]); }
// The surface's way out at a contact (into N): the mean of the directions round it that are free.
function normalAt(boxes, bounds, x, y, z) {
  let nx = 0, ny = 0, nz = 0; const e = R * 1.6;
  for (const d of DIRS) if (!solid(boxes, bounds, x + d[0] * e, y + d[1] * e, z + d[2] * e)) { nx += d[0]; ny += d[1]; nz += d[2]; }
  const l = Math.hypot(nx, ny, nz); if (l < 1e-6) { N[0] = 0; N[1] = 1; N[2] = 0; } else { N[0] = nx / l; N[1] = ny / l; N[2] = nz / l; } }
// Players (the host's step only: bodies = [{ name, x, y (feet), z, h (hull height; a crouch's is lower) }]): a grenade that meets one bounces off at 30 % of
// its usual 45 % (Source: players are no floor and soak up most of it), never off whoever threw it (Source makes the
// thrower the grenade's owner, and a projectile's traces skip their owner — for the whole flight, not a moment).
const BODY_R = 16 * HU, BODY_H = 72 * HU, PLAYER_BOUNCE = BOUNCE * .3;
function bodyHit(bodies, thrower, x, y, z) {
  for (const b of bodies) { if (b.name === thrower) continue; const cx = Math.max(b.x - BODY_R, Math.min(x, b.x + BODY_R)), cy = Math.max(b.y, Math.min(y, b.y + (b.h ?? BODY_H))), cz = Math.max(b.z - BODY_R, Math.min(z, b.z + BODY_R)), dx = x - cx, dy = y - cy, dz = z - cz, d2 = dx * dx + dy * dy + dz * dz;
    if (d2 >= R * R) continue; const d = Math.sqrt(d2); if (d > 1e-6) { N[0] = dx / d; N[1] = dy / d; N[2] = dz / d; DEPTH = R - d; } else { const hx = x - b.x, hz = z - b.z, hl = Math.hypot(hx, hz) || 1; N[0] = hx / hl; N[1] = 0; N[2] = hz / hl; DEPTH = BODY_R - Math.hypot(hx, hz) + R; } return true; }
  return false; }
// The surface's answer at a contact whose way out is (nx, ny, nz) — Source's CBaseCSGrenadeProjectile::
// ResolveFlyCollisionCustom, run from PhysicsToss once a tick (SOURCE RULES, the public SDK, not in the CS2 files): only
// when the grenade moves into it; PhysicsClipVelocity with a backoff of 2 (a reflection) times the total elasticity — the
// grenade's 0.45 (GetGrenadeElasticity) × the surface's 1.0 (0.3 off a player: PLAYER_BOUNCE), clamped to 0.9. Then on a
// floor (normal up > 0.7) at rest once the speed² is under 30² (a player is no floor — IsStandable — so off a body it is
// only stopped); off a wall that slow it is stopped (and drops). Returns true on a floor.
// (b12: since PHYSICS nades, one a 1/128 s half tick — CS2's substep, NADE_SUB_HZ; the text below is Source's.)
// ONE full reflection a 1/64 s tick (full): Source traces a tick's move once and resolves that one impact; on a floor the
// rest of the tick is a PhysicsPushEntity at the reflected velocity, which stops at whatever it meets without touching
// the velocity. So a later touch in the same tick (full false: our substeps meet the floor again) only pushes it out
// (stepNade) — no second loss, no slide — and the next tick's touch reflects it again: a rolling grenade loses 55 % a
// tick, stopping in as many ticks as Source's (tests/gd-nade-bounce.mjs). (v53 LINEUPS: the old 'a later touch slides
// along' — taking away what goes into the surface — was not Source's; 'every touch reflects' stopped a slide within one
// tick. Harness, all 366 public lineups: slide 206, this 208–209, every-touch 209 — the Source rule kept.)
let reflected = false;   // (set by bounce: this touch was the tick's full reflection)
function bounce(g, nx, ny, nz, keep, full = true, body = false) {
  const d = g.vx * nx + g.vy * ny + g.vz * nz; reflected = false; if (d >= 0) return false; if (ny > lastNy && !body) lastNy = ny;
  if (!full && (g.mu === undefined || body)) return ny > .7 && !body;   // (b11 DROP: a dropped item — a VPhysics body, not a PhysicsToss grenade — answers every touch: a floor under it and a wall beside it both hold it)
  if (g.mu !== undefined && !body) { const tx = g.vx - d * nx, ty = g.vy - d * ny, tz = g.vz - d * nz, tl = Math.hypot(tx, ty, tz), k = tl > 1e-9 ? Math.max(0, 1 - g.mu * (1 + g.e) * -d / tl) : 0;   // (b11 DROP: a dropped item — a VPhysics body: its normal speed back by the pair's elasticity, its slide slowed by the friction impulse, Coulomb)
    g.vx = tx * k - g.e * d * nx; g.vy = ty * k - g.e * d * ny; g.vz = tz * k - g.e * d * nz; }
  else { g.vx = (g.vx - 2 * d * nx) * keep; g.vy = (g.vy - 2 * d * ny) * keep; g.vz = (g.vz - 2 * d * nz) * keep; }
  reflected = true;
  // b13 PHYSICS (lineups review): the floor branch's padding — CS:GO's CBaseCSGrenadeProjectile::ResolveFlyCollisionCustom
  // (the cstrike15 code CS2's grenades came from, SDK; not in the CS2 files, not on memorin's page): on a floor (normal up
  // > 0.7), when the reflected speed² is over 96000 (≈ 310 u/s) and it leaves within 60° of the normal (along > 0.5), the
  // velocity is scaled again by (1 − along) + 0.5 — "to keep it from bouncing up like crazy when you throw it at the
  // ground on the first toss". No parameter fitted; the 297 public smokes with CS2's recorded landing (tests/fixtures/
  // cs2-lineups-public.json): 154 → 251 within 32 HU (100 gained, 3 lost) — Mirage window from T spawn 325 → 0.9 HU, Dust II
  // xbox from T spawn 136 → 8.9, B doors 467 / 216 / 163 → 24 / 25 / 0.5, Anubis window 13 of 16 within 16 HU.
  if (g.mu === undefined && !body && ny > .7) { const s2 = g.vx * g.vx + g.vy * g.vy + g.vz * g.vz; if (s2 > PAD_V2) { const al = (g.vx * nx + g.vy * ny + g.vz * nz) / Math.sqrt(s2); if (al > .5) { const p = 1.5 - al; g.vx *= p; g.vy *= p; g.vz *= p; } } }
  const sp = Math.hypot(g.vx, g.vy, g.vz); if (g.mu === undefined && !body) { if (sp < NADE_STOP) { g.vx = g.vy = g.vz = 0; if (ny > REST_NY) g.rest = true; } return ny > .7; }   // (b12: CS2's rest — below)
  if (ny > .7 && !body) { if (sp < STOP) { g.vx = g.vy = g.vz = 0; g.rest = true; } return true; }
  if (sp < STOP) { g.vx = g.vy = g.vz = 0; if (g.mu !== undefined && !body && ++g.wedge >= 4) g.rest = true; } return false; }   // (b11 DROP: an item stopped against a steep face tick after tick — wedged in a groove — is at rest there, not hopping in place to the toss's end)
// The last contact (the host's development log of a grenade that went wrong: nadesTick → NADE_LOG).
const LC = new Float64Array(7); let lcSet = false;
const note = (x, y, z, nx, ny, nz, what) => { LC[0] = x; LC[1] = y; LC[2] = z; LC[3] = nx; LC[4] = ny; LC[5] = nz; LC[6] = what; lcSet = true; };   // what: 1 mesh, 2 door / breakable, 3 map edge, 4 body, 5 box, 6 crossing caught by the sweep, 7 a physics prop (v53 PROPS)
export function stepNade(g, boxes, bounds, dt, bodies = null) {
  let hitFloor = false; lastNy = -1; lcSet = false;
  if (!Number.isFinite(g.x + g.y + g.z + g.vx + g.vy + g.vz)) { g.bad = true; return false; }
  if (!(dt > 0)) return false; if (dt > 1) dt = 1;   // (callers step ≤ 0.25 s; a guard)
  keepPanes = g.view && g.panes?.length ? g.panes : null;   // (only for this step: reset below)
  const M = boxes.nadeMesh, grav = g.grav ?? GRAVITY, voidY = M ? (M.minY ?? 0) - VOID_DEPTH : -Infinity; let sp = Math.hypot(g.vx, g.vy, g.vz);
  if (sp > MAX_V) { const k = MAX_V / sp; g.vx *= k; g.vy *= k; g.vz *= k; sp = MAX_V; }
  if (g.rest && !solid(boxes, bounds, g.x, g.y - R * 1.2, g.z) && !(boxes.water && bedAt(boxes.water, g.x, g.y, g.z, R * 1.3, .5) === bedAt(boxes.water, g.x, g.y, g.z, R * 1.3, .5))) g.rest = false;   // (b13 water: lying on a pool's bed — gd-water.js bedAt)   // (the floor went: a door opened, a crate broke)
  const n = g.rest ? 0 : Math.max(1, Math.ceil((sp + Math.abs(grav) * dt) * dt / SUB)), h = dt / Math.max(1, n);
  let rk = -1;   // (the tick of this step's last full reflection)
  const sx = g.x, sy = g.y, sz = g.z;   // (b11 DROP: where a dropped item began this step — see the end)
  for (let s = 0; s < n; s++) {
    const ox = g.x, oy = g.y, oz = g.z, tk = Math.floor(s * h * NADE_SUB_HZ + 1e-9);   // (tk: which 1/64 s tick of this step the substep starts in — one full reflection each, bounce)
    const gh = grav * h, x = g.x + g.vx * h, y = g.y + (g.vy - gh * .5) * h, z = g.z + g.vz * h; g.vy -= gh;   // (half the step's gravity before the move, half after: Source's PhysicsAddGravityMove — the exact arc, whatever the step; g.grav: a dropped gun falls at the full 800)
    if (propHit !== null && g.kind && propHit(x, y, z, R, g, PROP_N)) { const nx = PROP_N[0], ny = PROP_N[1], nz = PROP_N[2]; let px = x + nx * PROP_N[3], py = y + ny * PROP_N[3], pz = z + nz * PROP_N[3];   // (v53 PROPS: off a physics prop — pushed by the host's own flight only)
      if (M && meshFirst(M, ox, oy, oz, px, py, pz) <= 1) { px = ox; py = oy; pz = oz; }
      g.x = px; g.y = py; g.z = pz; note(px, py, pz, nx, ny, nz, 7); if (probe !== null) probe(g, ox, oy, oz);
      if (bounce(g, nx, ny, nz, g.keep || BOUNCE, rk !== tk)) hitFloor = true; if (reflected) rk = tk; if (g.rest) break; continue; }
    if (bodies && bodies.length && bodyHit(bodies, g.by, x, y, z)) { const nx = N[0], ny = N[1], nz = N[2], d = g.vx * nx + g.vy * ny + g.vz * nz; let px = x + nx * DEPTH, py = y + ny * DEPTH, pz = z + nz * DEPTH;
      if (M && meshFirst(M, ox, oy, oz, px, py, pz) <= 1) { px = ox; py = oy; pz = oz; }   // (pushed off a body into a wall: stays where it was)
      g.x = px; g.y = py; g.z = pz; note(px, py, pz, nx, ny, nz, 4); if (probe !== null) probe(g, ox, oy, oz);
      bounce(g, nx, ny, nz, PLAYER_BOUNCE, rk !== tk, true); if (reflected) rk = tk; continue; }   // (Source: the same resolve as a wall's — 0.45 × 0.3, stopped under 30 u/s, never at rest on a body)
    // CS2's triangles: out of the surface to just touching it, then off it — reflected about the surface's own way out,
    // 45 % kept; a second surface still touching (a corner) pushes it out of that too. Then the sweep: the way from where
    // it was to where it ends up must cross no surface — if it does, it stops at the crossing, R back.
    if (M) { let px = x, py = y, pz = z, nx = 0, ny = 0, nz = 0, hit = 0;
      if (meshHit(boxes, bounds, x, y, z)) {
        if (hitMover && hitMover.mat === 'glass') { if (!g.view) { (g.glass ??= []).push(hitMover.mover); hitMover.off = true; } else if (hitMover.off) keepPanes = g.panes = g.panes.filter(id => id !== hitMover.mover); else if (g.pastGlass === hitMover) { g.x = x; g.y = y; g.z = z; continue; } else g.pastGlass = hitMover; { const k = hitMover.win ? 1 : GLASS_KEEP; g.vx *= k; g.vy *= k; g.vz *= k; } continue; }   // (g.view: a copy of a flight — a client's, the preview, a client's replay of a dropped gun: the host breaks the pane for everyone; the copy only goes on through it)
        nx = N[0]; ny = N[1]; nz = N[2]; hit = hitKind;
        px = x + nx * DEPTH; py = y + ny * DEPTH; pz = z + nz * DEPTH;
        if (meshHit(boxes, bounds, px, py, pz) && !(hitMover && hitMover.mat === 'glass')) { px += N[0] * DEPTH; py += N[1] * DEPTH; pz += N[2] * DEPTH; } }
      const w = meshFirst(M, ox, oy, oz, px, py, pz);
      if (w <= 1) { nx = FN[0]; ny = FN[1]; nz = FN[2]; hit = 6; const gap = NADE_HR < 0 ? NADE_BOX * (Math.abs(nx) + Math.abs(ny) + Math.abs(nz)) : R; px = ox + (px - ox) * w + nx * gap; py = oy + (py - oy) * w + ny * gap; pz = oz + (pz - oz) * w + nz * gap;   // (gap: just touching it — the ball's R; the box's reach along the face's normal)
        if (meshHit(boxes, bounds, px, py, pz) && !(hitMover && hitMover.mat === 'glass')) { px += N[0] * DEPTH; py += N[1] * DEPTH; pz += N[2] * DEPTH; }
        if (meshFirst(M, ox, oy, oz, px, py, pz) <= 1) { px = ox; py = oy; pz = oz; } }   // (a tight corner: it stays where it was this substep)
      g.x = px; g.y = py; g.z = pz; if (probe !== null) probe(g, ox, oy, oz);
      if (hit) { note(px, py, pz, nx, ny, nz, hit); if (bounce(g, nx, ny, nz, g.keep || BOUNCE, rk !== tk)) hitFloor = true; if (reflected) rk = tk; if (g.rest) break;
        if (g.mu !== undefined && px === ox && py === oy && pz === oz) { g.vx = g.vy = g.vz = 0; if (++g.wedge >= 4) { g.rest = true; break; } } }   // (b11 DROP: a dropped item held fast in a tight corner — it could not move this substep — has no speed there: wedged, at rest, never gaining speed it cannot use)
      if (g.y < voidY) { g.void = true; g.vx = g.vy = g.vz = 0; break; }   // (under the world's lowest surface: out of the world)
      continue; }
    if (!solid(boxes, bounds, x, y, z)) { g.x = x; g.y = y; g.z = z; if (probe !== null) probe(g, ox, oy, oz); continue; }
    // A glass pane in the way: it breaks and the grenade goes on through, slowed (GLASS_KEEP, above; g.glass: which pane —
    // the host breaks it for everyone; a copy of a flight, g.view, only goes on through it).
    if (hitMover && hitMover.mat === 'glass') { if (!g.view) { (g.glass ??= []).push(hitMover.mover); hitMover.off = true; } else if (hitMover.off) keepPanes = g.panes = g.panes.filter(id => id !== hitMover.mover); else if (g.pastGlass === hitMover) { g.x = x; g.y = y; g.z = z; continue; } else g.pastGlass = hitMover; { const k = hitMover.win ? 1 : GLASS_KEEP; g.vx *= k; g.vy *= k; g.vz *= k; } continue; }
    normalAt(boxes, bounds, x, y, z); note(g.x, g.y, g.z, N[0], N[1], N[2], hitMover ? 2 : 5); if (bounce(g, N[0], N[1], N[2], g.keep || BOUNCE, rk !== tk)) hitFloor = true; if (reflected) rk = tk; if (g.rest) break;
    if (g.mu !== undefined && !reflected) { g.vx = g.vz = 0; if (g.vy > 0) g.vy = 0; if (++g.wedge >= 8) { g.vy = 0; g.rest = true; break; } } }   // (b11 DROP: a dropped item that met the map without moving into its face — a corner the face's normal misreads — stays put with no speed: wedged)
  keepPanes = null; if (!Number.isFinite(g.x + g.y + g.z + g.vx + g.vy + g.vz)) g.bad = true;
  if (g.mu !== undefined && !g.rest && n > 0) { if (Math.abs(g.x - sx) + Math.abs(g.y - sy) + Math.abs(g.z - sz) < 1e-4 && Math.hypot(g.vx, g.vy, g.vz) > 0) { if (++g.stall >= 2) { g.vx = g.vy = g.vz = 0; if (++g.wedge >= 4) g.rest = true; } } else g.stall = 0; }   // (b11 DROP: a dropped item that did not move at all this step though it had speed is held fast where it is — wedged: no speed, then at rest, never gaining speed it cannot use)
  // (b13 water: SDK CBaseEntity::PhysicsCheckWaterTransition — a grenade crossing into water keeps half its vertical speed
  // (and plays BaseEntity.EnterWater: the views, g.wet counts the entries); boxes.water: gd-water.js, mapBoxes)
  if (boxes.water && n > 0) { const W = boxes.water, w1 = waterTop(W, g.x, g.y, g.z); if (w1 === w1) { const w0 = waterTop(W, sx, sy, sz); if (w0 !== w0) { g.vy *= .5; g.wet = (g.wet || 0) + 1; } }
    // (and the pool's bed where the map's grenade triangles have none — Ancient: a grenade fell out of the world there)
    const bd = bedAt(W, g.x, g.y, g.z, R, Math.max(.5, sy - g.y + R)); if (bd === bd && g.y - R < bd) { g.y = bd + R; if (bounce(g, 0, 1, 0, g.keep || BOUNCE, true)) hitFloor = true; } }
  const speed = Math.hypot(g.vx, g.vy, g.vz); g.still = speed < STILL ? (g.still || 0) + dt : 0; return hitFloor;
}
// A dropped gun's toss (CS2: thrown forward with your run, it bounces and slides to a stop): the same flight as a
// grenade's, stepped at TOSS_DT until it rests (at most TOSS_MAX s). The host keeps where it ends up (pickups) and
// breaks the panes it went through (glass: their ids — arena-logic.js puts them in the map state, as a grenade's);
// every client replays the same steps as a copy (g.view: never touching its own collision; g.panes = fly.glass, the
// panes the host's toss broke, taken as whole by the copy — the map state has them broken by the time it replays, and
// without them it flew on unslowed and snapped ~11 units back on landing) to show it flying there (arena-ui.js). Out of
// the world: it lies where it was dropped. Returns { x, y (its floor), z, ms, glass }.
export const TOSS_DT = 1 / 32, TOSS_MAX = 3;
export const TOSS_GRAVITY = 800 * HU;
// (b5 DROP: an item keeps TOSS_KEEP of its speed per touch — a weapon on the map, VPhysics metal: it lands, hops a few
// units and skids to a stop, gd-drop-phys.js; a grenade's BOUNCE is .45. t1: the first touch of a floor, for the tumble.)
export const TOSS_KEEP = .3;
// b11 DROP — CS2's own physics numbers for a dropped item meeting the map (FILES: surfaceproperties.vsurf_c of the owner's
// install — the weapons' "weapon" / "WeaponRifle" / "Defuser" surfaces elasticity 0.95, friction 0.8; the map's "concrete"
// 0.2 / 0.8, "default" 0.25 / 0.8; the models' PHYS m_flLinearDamping = m_flAngularDamping = 0: no drag in the air), paired
// as Source's VPhysics pairs two surfaces — the product (SDK: physics surface pairs, from memory; CS2's Rubikon assumed the
// same — its max would bounce a gun off concrete at 0.95, never what CS2 shows). TOSS_E: the normal speed kept at a touch;
// TOSS_MU: the friction impulse's limit (Coulomb: the slide loses at most μ·(1 + e)·the normal speed per touch — at rest on
// the floor that is μ·g: a skid that stops). The old TOSS_KEEP (.3 of everything) stays for nothing else.
export const TOSS_E = .95 * .2, TOSS_MU = .8 * .8;
export const tossState = (fly, view = false) => ({ x: num(fly.x), y: num(fly.y), z: num(fly.z), vx: num(fly.vx), vy: num(fly.vy), vz: num(fly.vz), still: 0, grav: TOSS_GRAVITY, keep: TOSS_KEEP, e: TOSS_E, mu: TOSS_MU, wedge: 0, stall: 0, ...(view ? { view: true, panes: Array.isArray(fly.glass) ? fly.glass : null } : {}) });
export function tossFlight(boxes, bounds, fly, view = false) { const g = tossState(fly, view); let t = 0, t1 = null;
  for (; t < TOSS_MAX && !g.rest && !g.void && !g.bad; t += TOSS_DT) if (stepNade(g, boxes, bounds, TOSS_DT) && t1 === null) t1 = t + TOSS_DT;
  if (g.void || g.bad) { const f = groundUnder(boxes, num(fly.x), num(fly.z), num(fly.y)); return { x: num(fly.x), y: Math.max(0, f ?? 0), z: num(fly.z), ms: 0, t1: 0, glass: g.glass || null }; }
  const reach = boxes.nadeMesh ? NADE_H : R, f = groundUnder(boxes, g.x, g.z, g.y), y = Number.isFinite(f) && f <= g.y && f >= g.y - reach * 3 ? f : g.y - reach;   // (the floor right under it — on a slope the ball's reach along the normal is not straight down: no float, no sink)
  return { x: g.x, y: Math.max(0, y), z: g.z, ms: Math.round(t * 1000), t1: t1 === null ? null : Math.round(t1 * 1000) / 1000, glass: g.glass || null }; }
// The floor under (x, z) from height y down (null: nothing) — gd-drop-phys restPlane's sampler for a lying item.
export const floorUnder = (boxes, x, z, y) => groundUnder(boxes, x, z, y);
// When does it go off? (age in ms since the throw) A molotov / incendiary on the first floor flat enough (CS:GO's
// weapon_molotov_maxdetonateslope 30°: CS2's assumed the same) — on a steeper one it bounces on — else in the air after
// its fuse; a smoke and a decoy once at rest (no faster than STILL for 0.2 s: Source checks every 0.2 s for a speed of
// about nothing), not before the fuse, at the latest after maxAir.
// v53 LINEUPS — checked, NOT taken: gating it to the grenade's 0.2 s thinks (Source's smoke Think_Detonate looks again
// 0.2 s later while its speed is over 0.1 u/s — SOURCE RULE, the public SDK, not in the CS2 files; the flash's pop does
// run on that clock, below). Against the site's air times of the 139 public CS2 smoke lineups we land (tests/fixtures/
// cs2-lineups-public.json, to 0.1 s, not CS2 files; + THROW_DELAY): going off the step it rests is 0.028 s early on
// average (|error| 0.308 s), on the 0.2 s thinks 0.068 s late (0.317 s). Where it rests is the same either way.
const FIRE_SLOPE_NY = Math.cos(30 * Math.PI / 180);
const goesOff = (g, hitFloor, age) => { const N = NADES[g.kind]; return isFire(g.kind) ? (hitFloor && lastNy >= FIRE_SLOPE_NY) || age > N.fuse : g.kind === 'smoke' || g.kind === 'decoy' ? ((g.rest || g.still > .2) && age >= N.fuse) || age > N.maxAir : N.think ? (g.n || 0) >= thinkStep(N) : age >= N.fuse; };
// v53 S2 — a flashbang pops on the first of its 0.2 s thinks after its 1.5 s fuse (Source's grenade DetonateThink runs
// every 0.2 s from the throw): 1.6 s, the first 64 Hz step at or after it = step 103 (1.609 s). MEASURED, not read: 57
// of CS2's own flashbang lineups (www.cs2util.com: setpos/setang + CS2's recorded pop point, effectPosition — 7 maps,
// standing, crouched and jump-throws) against these flights: the pop point lies on the flight at step 103 (median miss
// 5.8 HU; step 96 = 1.5 s: 30+ HU short of it on every one). scratchpad s2/tools/flashstep.mjs; tests/gd-lineups.mjs.
// b12 PHYSICS (nades): one step later — step 104 (1.625 s from the spawn). With CS2's spawn point (throwStart's
// SPAWN_BACK) and its jump-throw latch (cs2Release) CS2's recorded pop points lie on our flights at step 104: median
// 0.9 HU standing (33 of 35 within 8 HU), 2.1 HU jumping (26 of 31), the crouched one 0.2 HU; at step 103 5.4 / 10.3 HU
// (MEASURED on tests/fixtures/cs2-lineups-public.json — WEB data, not CS2 files: the think's moment is 1.6 s, CS2 runs it
// a tick after the 64 Hz step holding it; why exactly is not known).
// b12 PHYSICS (nades): the HE too (think: 200) — SDK: CBaseCSGrenadeProjectile::DangerSoundThink, the 0.2 s think that
// detonates once curtime > m_flDetonateTime, is the HE's and the flashbang's alike (both SetDetonateTimerLength(1.5)); the
// flash's measured 1.6 s pop is that think, so the HE goes off on the same step 104. No CS2 HE recording to check it on.
const thinkStep = N => Math.ceil((Math.floor(N.fuse / N.think + 1e-9) + 1) * N.think / NADE_MS - 1e-9) + 1;
// ── v53: the one fixed-step stepper (host, client copy, preview — see the top of this file) ──
// nadeStep: one CS2 tick of a flight (stepNade over exactly NADE_DT; g.n counts them). Returns true on a floor.
export function nadeStep(g, boxes, bounds, bodies = null) { const hit = stepNade(g, boxes, bounds, NADE_DT, bodies); g.n = (g.n || 0) + 1; return hit; }
// flyNade: a flight's own clock moved on by dt (a client frame, a host word's lateness): as many whole steps as fit, the
// leftover kept in g.acc (at most NADE_MAX_STEPS at once — a stall drops the rest rather than bursting). prev (a
// Float64Array(6), optional): the state before the last step taken (x y z vx vy vz) — what nadeDrawn-style drawing
// interpolates from. Allocation-free. Returns the steps taken.
export const NADE_MAX_STEPS = 256;
export function flyNade(g, boxes, bounds, dt, bodies = null, prev = null) {
  if (!(dt > 0) || g.void || g.bad) return 0; g.acc = (g.acc || 0) + dt; let k = 0;
  while (g.acc >= NADE_DT - 1e-9 && k < NADE_MAX_STEPS) { g.acc -= NADE_DT; if (prev) { prev[0] = g.x; prev[1] = g.y; prev[2] = g.z; prev[3] = g.vx; prev[4] = g.vy; prev[5] = g.vz; } nadeStep(g, boxes, bounds, bodies); k++; if (g.void || g.bad) break; }
  if (g.acc < 0 || k === NADE_MAX_STEPS) g.acc = Math.max(0, Math.min(g.acc, NADE_DT - 1e-9)); return k; }
// A whole throw flown to where it goes off (or maxMs): the host's rules on the host's steps — what the preview shows
// and what tests compare the host and the client copy with. onStep(g) after each step (and once at the start, g.n 0).
// Returns the flight's state: g.n steps, g.off (went off at step g.n — its age g.n × NADE_MS), g.rest, x y z.
// into (v53 S2, optional): a flight object to reuse — every field a flight touches reset, then the same start and the
// same steps (the practice preview each frame without garbage: the same function as the throw, SPEC 1.3).
export function simThrow(kind, a, boxes = [], bounds = null, maxMs = AIR_MAX, onStep = null, view = true, into = null) {
  a = cs2Release(a, THROW_DELAY, boxes?.length ? boxes : null, bounds);   // (v53 S2: CS2's throw delay, as the host's throwNade — the same collision)
  let g; if (into) { g = into; g.kind = kind; throwStart(a, boxes?.length ? boxes : null, bounds, g); launch(a, g); g.n = 0; g.acc = 0; g.still = 0; g.view = view; g.off = false; g.rest = false; g.void = false; g.bad = false; g.panes = null; g.pastGlass = null; g.grav = undefined; g.glass = null; }
  else g = { kind, ...throwStart(a, boxes?.length ? boxes : null, bounds), ...launch(a), n: 0, acc: 0, still: 0, view, off: false };
  const max = Math.ceil(maxMs / NADE_MS);
  if (onStep) onStep(g);
  while (g.n < max) { const hit = nadeStep(g, boxes, bounds); if (onStep) onStep(g); if (g.void || g.bad) break; if (goesOff(g, hit, g.n * NADE_MS)) { g.off = true; break; } }
  return g; }
// The path a throw will take (client preview): the same steps as the host's (simThrow), a point every 3 steps (47 ms)
// and the last, until it goes off (≤ 4 s). A copy of a flight (view): it never breaks a pane in the local collision —
// the real throw does that for everyone. pts.steps / pts.off: where it ends (tests, the practice tools).
export function predictThrow(kind, a, boxes = [], bounds = null) {
  const pts = []; const g = simThrow(kind, a, boxes, bounds, 4000, s => { if (s.n % 3 === 0) pts.push([s.x, s.y, s.z]); });
  if (g.n % 3) pts.push([g.x, g.y, g.z]); pts.steps = g.n; pts.off = g.off; return pts;
}
// The view direction for the game's look angles (radians: pitch up positive, yaw as the camera's rotation.y — the
// same as people() and lab.js use), into out (or a new object).
export function lookDir(pitch, yaw, out = { dx: 0, dy: 0, dz: 0 }) { const cp = Math.cos(pitch); out.dx = -Math.sin(yaw) * cp; out.dy = Math.sin(pitch); out.dz = -Math.cos(yaw) * cp; return out; }
// The throw message (client → host, as the host's own throw): from the movement's simulated state at the release —
// feet (x, y, z), how far ducked, velocity (game units/s), the raw look angles at the moment of release (radians),
// the strength, the sub-tick fraction and whether it is a jump-throw. Every number as computed (JSON carries doubles
// exactly). One object per throw.
// v53 S2 — CS2's throw delay. A grenade leaves the hand THROW_DELAY after the release (Source's m_fThrowTime = release +
// 0.1 s, the grenade made on the tick after it), from where the thrower is THEN: a jump-throw's grenade starts that much
// higher, with that much less of the jump's upward speed; a running throw's that much further along. cs2Release(a): the
// release state (a throwPacket, or a test's/a lineup's plain { x, y (eye), z, vx, vy, vz }) moved on by the delay —
// in the air (a jump-throw, a.jt, or any vertical speed): a free fall under the movement's 800 u/s²; on the ground:
// on at its speed (approximation: no friction over the 0.1 s — a throw just after letting go of the keys goes ≤ 2 HU
// too far). Used by the host's throwNade and by simThrow (the preview, the client's copy, tests): one rule for all.
// (b12: the next three lines are the v53 history — THROW_DELAY is now CS2's 7 ticks, a jump-throw CS2's 0.1 s latch: below.)
// THROW_DELAY is MEASURED, not read (the server code is not in the install): 27 of CS2's own jump-throw flashbang
// lineups (www.cs2util.com: getpos + CS2's recorded pop point, 6 maps) fit best at 0.104 s after the take-off (mean
// miss 5.2 HU, height bias 0); 0.1 s: 7.1 HU, 7 ticks (0.109 s): 7.8 HU; the take-off itself (no delay): 60–1400 HU off.
// scratchpad s2/tools/fitjump*.mjs, flashpath.mjs. Allocation-free: into REL (reused — read at once by the caller).
// WHEN (v53 S2 review): the grenade is MADE at the end of the delay, not at the release — the client sends the throw
// THROW_DELAY after the release moment (arena-ui.js throwNade), so the host's g.at (its arrival) is CS2's spawn moment
// and a flash pops 104 steps (1.625 s) after it (b12: thinkStep).
// COLLISION during the delay (v53 S2 review; boxes given — the host, the preview, the client copy all pass the map's):
// the body meets the map as the movement would, in REL_K sub-steps: across, the eye's level path stops the body's
// radius (16 HU) short of a wall (and the body stops there); rising, the head (the hull's top, 72 HU over the feet:
// HEAD_GAP over the eye) stops under a ceiling and the upward speed goes to 0 (Source clips it), then it falls; falling,
// the feet (the standing eye's height under the eye) land on a floor and it stops there. Without it a jump-throw under
// an 82-HU ceiling started the grenade above the ceiling. Approximation: the grenade mesh stands in for the player's
// collision (no player clips; the eye's ray, not the whole hull); a crouched fall lands by the standing eye height.
// b12 PHYSICS (nades) — CS2's own timing (WEB: memorin.app/mechanics/jump-throw, reverse-engineered from CS2's server
// build 1.41.6.8 and checked on demos), replacing the fitted 0.104 s:
//  · A throw is made 7 ticks after the release (0.1 s, both clocks tick-quantized: THROW_DELAY = 7/64 s), from the
//    thrower's pose THEN.
//  · A jump-throw (a.jt: a jump and a release within CS2's window — arena-move.js resolveThrow) uses the pose CS2 latches
//    JT_LATCH = 0.1 s after the jump, sub-tick exact: the take-off moved on 0.1 s under 800 u/s² from 298.86838 u/s up —
//    the jump impulse 301.99338 less half a 128 Hz gravity step (JT_HALF, 3.125 u/s) — so 218.86838 u/s up at the latch
//    (demos: 218.658 / 218.888 / 218.888); a crouched jump-throw latches JT_HALF faster (221.99, 24 demo throws: a.jd).
//    CHECKED on CS2's recorded jump-flash pops (66 public flashes): 30 of 31 jump flashes within 16 HU, median 2.1 HU.
export const THROW_DELAY = 7 / 64, JT_LATCH = .1, JT_HALF = 800 / 256 * HU; const JUMP_G = 800 * HU, REL = { x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 0, vx: 0, vy: 0, vz: 0, strength: 'long', jt: 0 };
const REL_K = 8, HEAD_GAP = 72 * HU - NADE_EYE.stand, BODY_GAP = 16 * HU;
export function cs2Release(a, d = THROW_DELAY, boxes = null, bounds = null) {
  if (a.jt) { const jl = num(a.jl); d = a.jl !== undefined && a.jl !== null && jl >= 0 && jl < JT_LATCH ? jl : JT_LATCH; }   // (b12: a jump-throw — CS2's latch, 0.1 s after the jump, whenever the release came in its window; b13: a.jl — CS2's deferred band, a release 7.6–13.4 ticks before the jump: the LIVE pose jl s after the take-off, arena-move.js resolveThrow)
  let x = num(a.x), y = num(a.y), z = num(a.z), vx = num(a.vx), vy = num(a.vy) - (a.jt && !a.jd ? JT_HALF : 0), vz = num(a.vz), air = !!a.jt || vy !== 0;
  REL.dx = a.dx; REL.dy = a.dy; REL.dz = a.dz; REL.strength = a.strength; REL.jt = a.jt ? 1 : 0;
  if (!boxes) { REL.x = x + vx * d; REL.z = z + vz * d; REL.vx = vx; REL.vz = vz;
    if (air) { REL.y = y + vy * d - JUMP_G / 2 * d * d; REL.vy = vy - JUMP_G * d; } else { REL.y = a.y; REL.vy = vy; }
    return REL; }
  const h = d / REL_K;
  for (let k = 0; k < REL_K; k++) {
    if (vx || vz) { const sp = Math.hypot(vx, vz), L = sp * h, ux = vx / sp, uz = vz / sp, far = L + BODY_GAP, s = pointFirst(boxes, bounds, x, y, z, x + ux * far, y, z + uz * far), go = Math.max(0, Math.min(L, s - BODY_GAP)); x += ux * go; z += uz * go; if (go < L) vx = vz = 0; }
    if (!air) continue; const dy = vy * h - JUMP_G / 2 * h * h, nvy = vy - JUMP_G * h;
    if (dy > 0) { const s = pointFirst(boxes, bounds, x, y, z, x, y + dy + HEAD_GAP, z), go = Math.max(0, Math.min(dy, s - HEAD_GAP)); y += go; vy = go < dy ? 0 : nvy; }   // (the head on a ceiling)
    else if (dy < 0) { const s = pointFirst(boxes, bounds, x, y, z, x, y + dy - NADE_EYE.stand, z), go = Math.max(0, Math.min(-dy, s - NADE_EYE.stand)); y -= go; if (go < -dy) { vy = 0; air = false; } else vy = nvy; }   // (the feet on a floor)
    else vy = nvy; }
  REL.x = x; REL.y = y; REL.z = z; REL.vx = vx; REL.vy = vy; REL.vz = vz; return REL; }
// How far a point gets from a towards b before it meets the map (game units; Infinity: it gets there): CS2's triangles
// and the shut doors / whole panes on a CS2 map, else the boxes sampled every HU (solid(): a ball's radius early).
function pointFirst(boxes, bounds, ax, ay, az, bx, by, bz) {
  const L = Math.hypot(bx - ax, by - ay, bz - az); if (!(L > 1e-9)) return Infinity; const M = boxes.nadeMesh;
  if (M) { const w = Math.min(meshFirst(M, ax, ay, az, bx, by, bz), moverFirst(boxes.movers, ax, ay, az, bx, by, bz, true, 0)); return w <= 1 ? w * L : Infinity; }
  for (let s = HU; s <= L + 1e-9; s += HU) { const f = s / L; if (solid(boxes, bounds, ax + (bx - ax) * f, ay + (by - ay) * f, az + (bz - az) * f)) return s - HU; } return Infinity; }
export function throwPacket(s, out = null) {   // (out: v53 S2 — into this object: the practice preview, allocation-free)
  const d = lookDir(num(s.pitch), num(s.yaw), out ? TPD : undefined), P = out || {};
  P.x = num(s.x); P.y = num(s.y) + throwEye(s.duck); P.z = num(s.z); P.dx = d.dx; P.dy = d.dy; P.dz = d.dz; P.vx = num(s.vx); P.vy = num(s.vy); P.vz = num(s.vz);
  P.strength = strengthOf(s.strength); P.pitch = num(s.pitch); P.yaw = num(s.yaw); P.frac = Math.max(0, Math.min(1, num(s.frac)));
  if (s.jt) P.jt = 1; else if (out) P.jt = 0; if (s.jt && num(s.duck) >= .5) P.jd = 1; else if (out) P.jd = 0; if (s.jt && num(s.jl) >= 0 && num(s.jl) < JT_LATCH && s.jl !== undefined && s.jl !== null) P.jl = num(s.jl); else if (out) P.jl = undefined; return P; }   // (jd: b12 — a crouched jump-throw: cs2Release)
const TPD = { dx: 0, dy: 0, dz: 0 };
// The living, for grenades (bodies to bounce off, blasts, flashes, fire): players at their pose — feet = the eye less
// its height over them (e: pose.ey, from the client's true feet, lan/room.mjs; else CS2's eye, 64 HU standing / 46
// crouched — as combat-logic.js poseFeet; the old eye − 64 HU put a crouched player's feet 18 HU under the floor, so
// an HE's feet sample hit the slab and crouching took a fifth off its damage) and the hull's top (h: the 72 HU hull,
// lowered as far as the eye is — CS2's 72 → 54 HU as its eye goes 64 → 46); bots at their own feet (bot.y, kept by
// arena-logic.js; the column's top floor only when unknown — a bot on Nuke's lower level is not upstairs), standing;
// with where they look (yaw; bots: bot.yaw).
const DUCK_EYE = 46 * HU;
const people = (game, players) => { const out = []; for (const p of players) if (p.pose && !isDown(game, p.name)) { const q = p.pose, e = Number.isFinite(q.ey) ? q.ey : q.crouched ? DUCK_EYE : EYE; out.push({ name: p.name, x: q.x, z: q.z, y: (q.y || EYE) - e, e, h: BODY_H - Math.max(0, EYE - e), yaw: +q.yaw || 0, pitch: +q.shot?.pitch || 0 }); }
  for (const b of game.arena?.bots || []) if (!isDown(game, b.name)) out.push({ name: b.name, x: b.x, z: b.z, y: Number.isFinite(b.y) ? b.y : floorAt(ARENA_MAPS[game.arena?.map], ARENA.cx, ARENA.cz, b.x, b.z) || 0, e: EYE, h: BODY_H, yaw: +b.yaw || 0, pitch: 0, bot: b }); return out; };
// ── Smoke, one shared model (host rules, bots, radar, flashes and every client's view use it) ──
// CS2's smoke is a volume that fills the space it pops in: from the canister it spreads through the air around it —
// along the floor, round corners, down a corridor, up a stairwell, never through a wall — until it holds its volume
// (an ellipsoid's worth: R wide, flatter than tall). Here: cells of VOX units flood-filled from where it lies, nearest
// first (a path's length, a step up counting VOX_UP, down VOX_DOWN), until that volume is used up or the path gets too long (DMAX).
// The same map and spot give the same cells on the host and every client (smokeVoxels; the map's boxes come from
// setSmokeSolids). It spreads over SMOKE.grow ms (its front follows the path length, so it pours round a corner the
// way it went) and thins over its last SMOKE.fade ms. Density is 1 inside, soft at its front and its outer cells. An
// HE blast in or beside it clears the smoke round where it went off: the cells it reaches through the air (CS2: the
// blast empties the voxels round it, never through a wall — holeField), as far as a cloud is big — one in the middle
// takes the whole cloud away for a moment, one at its side the part near it (the far side stays); it opens over
// holeGrow ms, stays open holeOpen ms, then the smoke pours back in from the hole's edge over holeClose ms — about two
// seconds in all. The holes live in the
// host's grenade state: every client opens the same hole at the same place and time. Bullets cut short-lived tunnels
// (smokeCut, TUNNEL). The density at a point is the one the screen draws (the same bytes, the same billows, the same
// formula as the view's march, arena-nades-view.js), and a sightline is blocked when less than SMOKE.see of the light
// gets through it: e^(−k · ∫density) < see — about SMOKE.block (≈ 3.6) units of dense smoke — the same rule from
// outside, at the edge and from inside, whatever the order or overlap of the clouds (their densities add).
// Without the map's boxes (a test with no map): the ellipsoid alone, lifted a little off the ground.
// (k: light swallowed per unit of full-density smoke — the renderer's and the rules' one figure, picked by look: an
// approximation, not a CS2 value; see: 2 % of the light through counts as unseen)
export const SMOKE = { lift: .42, vert: .8, fill: 1.05, top: 1.54, grow: 1800, fade: 3000, holeR: 217 * HU, holeGrow: 150, holeOpen: 1100, holeClose: 750, k: 1.1, see: .02, block: Math.log(1 / .02) / 1.1, near: 1.2 };   // (vert: the cloud's height to its width — .8, b15 ITEM 21; GD had .91 = .8 × 1.3 × 144 / 164, 30 % taller; fill: the fill's cells as a share of the ellipsoid's volume, VOX_UP below)   // (near: the screen's march starts this far from the eye — arm's length, your gun and hands never in it — and smokeHides' lines too)   // (holes: in the middle it clears the whole cloud, at its side the part round it; about 2 s)
export const VOX = 3, VOX_UP = 1.1, VOX_DMAX = 1.7;   // (CS2's cloud: a dome 288 HU across and about 150 HU high. b15 ITEM 21: a step up costs VOX_UP = 1.1 of a step across and the fill holds SMOKE.fill = 1.05 of the ellipsoid's volume (was 1 and .85 with 164 HU, vert .91) — [GD] figures that make the drawn cloud on open ground 144 HU round and 151 HU high, sight blocked ≈ 137 HU out on average (its lumps to ≈ 151) and 148 HU up — tests/gd-smoke-size.mjs)
// (b13 smoke: the waterfall) CS2's smoke spills: out of open windows, over ledges and roofs, down stairs, pouring to the
// floor below and pooling there (WEB: CS2's launch coverage of its volumetric smoke — "spills out of open windows … seeps
// over staircases"; the exact rule is not public). Here, gravity in the fill: a step down costs VOX_DOWN of a step across
// (OURS, by look against CS2 footage), so a cloud whose floor ends pours over the edge and pools below before it piles
// higher. From a canister on open ground no path gains by going down (it starts in the lowest air), so the dome there is
// as before; on a slope it now runs downhill (the grid used to stop one cell under the canister: a flat cut). The grid
// reaches VOX_DROP cells under the canister (OURS: 48 units ≈ 312 HU — Nuke's heaven down to A site; a deeper fall is not
// filled: it pours only onto a floor in the grid, fillSmoke).
// (1.9.0 prerelease) A pour down a deep drop was a thin column that ended in its soft rim (Nuke heaven, Overpass B heaven):
// the fall's far cells had path lengths near the fill's end. Now a step down costs .15 of a step across, and a step across
// a floor at least two cells under the canister's (the pool, where the fall lands) costs VOX_POOL: the poured smoke runs out
// over the floor below and stays dense there before the cloud above grows (OURS, by look; same cells, grid and budget).
export const VOX_DOWN = .15, VOX_DROP = 16, VOX_POOL = .7;   // (VOX_POOL below .7 ran the pool out as a thin bright sheet ~300 HU over Mirage's A site)
let solidsOf = null;
// (game) → the arena map's collision boxes (arena-logic.js on the host; the client's scene, which has them built).
export function setSmokeSolids(fn) { solidsOf = fn; smokeNoise(); }   // (the billows' bytes made now, at start — not at the first smoke)
const VOXELS = new Map(), VOXW = new WeakMap();   // (VOXW: smoke → its cells while it lies where they were made — a look-up per sample with no key string)
const growOf = (s, now) => { const t = now - (s.firedAt || now); return 1 - Math.pow(1 - Math.min(1, Math.max(0, t) / SMOKE.grow), 3); };
const fadeOf = (s, now) => Math.max(0, Math.min(1, (NADES.smoke.lasts - (now - (s.firedAt || now))) / SMOKE.fade));
export function smokeShape(s, now) { return { r: NADES.smoke.radius * (.35 + .65 * growOf(s, now)), dens: fadeOf(s, now), cy: (s.y || 0) + NADES.smoke.radius * SMOKE.lift }; }
// The cells a smoke fills (cached per smoke and spot): a grid of VOX cells round it; d = each filled cell's path length
// from the canister (Infinity: not filled), solid = 1 where the map is (the view stops its rays there); dFill = the
// longest path filled. Null without the map's boxes.
// The doors and panes it fills round are those of the moment it popped: the first fill (the host's, at the pop) stamps
// them into the smoke (s.mv: the open / broken parts near it), and every later fill — a client's, a cache miss — uses
// that stamp, not the doors as they are now (a door opened later doesn't change where the smoke is, and a client
// filling a moment later can't disagree with the host).
export function smokeVoxels(game, s) {
  const map = game?.arena?.map || '', w = VOXW.get(s); if (w && w.x === s.x && w.y === (s.y || 0) && w.z === s.z && w.map === map) return w.v;
  let boxes = null; if (typeof s.mv !== 'string') { boxes = solidsOf?.(game); if (!boxes?.length) return null; s.mv = moverStamp(boxes, s); }
  const key = s.id + ':' + map + ':' + Math.round(s.x * 10) + ',' + Math.round((s.y || 0) * 10) + ',' + Math.round(s.z * 10) + ':' + s.mv; let v = VOXELS.get(key);
  if (v === undefined) { boxes ??= solidsOf?.(game); if (!boxes?.length) return null; v = fillSmoke(boxes, s, s.mv); if (VOXELS.size > 24) VOXELS.delete(VOXELS.keys().next().value); VOXELS.set(key, v); }
  VOXW.set(s, { v, x: s.x, y: s.y || 0, z: s.z, map }); return v;
}
// The open / broken door and pane parts (mover:role) within a smoke's grid, sorted: its stamp.
const MV = [];
function moverStamp(boxes, s) { const M = boxes.movers; if (!M?.length) return ''; const R = NADES.smoke.radius * VOX_DMAX + 2 * VOX, y0 = (s.y || 0) - (2 + VOX_DROP) * VOX, y1 = (s.y || 0) + NADES.smoke.radius * SMOKE.top + 2 * VOX; MV.length = 0;
  for (const b of M) if (b.off && b.maxX > s.x - R && b.minX < s.x + R && b.maxZ > s.z - R && b.minZ < s.z + R && b.y1 > y0 && b.y0 < y1) MV.push(b.mover + ':' + b.role);
  return MV.sort().join('|'); }
// The 26 neighbours of a cell in an nx × ny × nz grid: offsets (NO), steps (NI, NJ, NK) and lengths (NW).
function neighbours(nx, ny, up = VOX_UP, down = up) { const NI = new Int8Array(26), NJ = new Int8Array(26), NK = new Int8Array(26), NO = new Int32Array(26), NW = new Float32Array(26); let m = 0;
  for (let dk = -1; dk <= 1; dk++) for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) if (di || dj || dk) { NI[m] = di; NJ[m] = dj; NK[m] = dk; NO[m] = (dk * ny + dj) * nx + di; NW[m] = VOX * Math.hypot(di, dj * (dj < 0 ? down : up), dk); m++; }
  return { NI, NJ, NK, NO, NW }; }
// Nearest first through the open cells of a smoke's grid (Dijkstra, buckets of half a unit) from `start`, path lengths
// into d (pre-filled with Infinity, d[start] set), never past dMax; stops after `budget` cells. Returns the cells done
// (in order) and the longest path reached.
function flood(nx, ny, nz, solid, d, start, dMax, budget = Infinity, up = VOX_UP, down = up, hang = null, jPool = -1) {
  const { NI, NJ, NK, NO, NW } = neighbours(nx, ny, up, down), done = new Uint8Array(nx * ny * nz), sx = nx * ny, BW = .5, buckets = [[start]]; let filled = 0, far = 0;
  for (let b = 0; b < buckets.length && filled < budget; b++) { const list = buckets[b]; if (!list) continue;
    for (let q = 0; q < list.length && filled < budget; q++) { const c = list[q]; if (done[c]) continue; done[c] = 1; filled++; const dc = d[c]; far = dc;
      const k = (c / sx) | 0, j = ((c - k * sx) / nx) | 0, i = c - k * sx - j * nx, edge = i === 0 || j === 0 || k === 0 || i === nx - 1 || j === ny - 1 || k === nz - 1;
      for (let t = 0; t < 26; t++) { if (edge) { const ii = i + NI[t], jj = j + NJ[t], kk = k + NK[t]; if (ii < 0 || jj < 0 || kk < 0 || ii >= nx || jj >= ny || kk >= nz) continue; }
        const n = c + NO[t]; if (solid[n] || done[n] || (hang !== null && hang[n])) continue;
        if (NI[t] && NK[t] && (solid[c + NI[t]] || solid[c + NK[t] * sx])) continue;   // (no squeezing diagonally past a wall's corner)
        if (NJ[t] < 0 && (NI[t] || NK[t]) && solid[c + NJ[t] * nx] && solid[c + NI[t] + NK[t] * sx]) continue;   // (b13: nor down through a crack between a floor's edge and a wall)
        const nd = dc + (j < jPool && !NJ[t] && j > 0 && solid[c - nx] ? NW[t] * VOX_POOL : NW[t]); if (nd >= d[n] || nd > dMax) continue; /* (1.9.0: across a floor it fell onto — pooling — VOX_POOL) */ d[n] = nd; const bi = (nd / BW) | 0; (buckets[bi] ??= []).push(n); } } }
  return { done, far };
}
function fillSmoke(boxes, s, mv = null) {
  const R = NADES.smoke.radius, D = R * VOX_DMAX, nx = Math.ceil(2 * D / VOX), nz = nx, ny = Math.ceil((R * SMOKE.top + VOX) / VOX) + VOX_DROP, x0 = s.x - nx * VOX / 2, z0 = s.z - nz * VOX / 2, y0 = (s.y || 0) - VOX * (1 + VOX_DROP);   // (b13: VOX_DROP cells under it, for the spill)
  const N = nx * ny * nz, solid = new Uint8Array(N), mid = new Uint8Array(N), d = new Float32Array(N).fill(Infinity), at = (i, j, k) => (k * ny + j) * nx + i, near = [], off = typeof mv === 'string' ? new Set(mv ? mv.split('|') : []) : null;
  // Solid cells: a box reaching more than half a unit into the cell (a thin wall always fills one; a doorway always
  // leaves one) — each box near drawn into the grid once. Doors and panes as the stamp has them (smokeVoxels).
  const used = [];   // (the boxes drawn: wallMask's sub-cell look at them)
  for (const b of boxesNear(boxes.bullets || boxes, x0, z0, x0 + nx * VOX, z0 + nz * VOX, near)) { if (off && b.mover != null ? off.has(b.mover + ':' + b.role) : b.off) continue;   // (CS2 maps: the bullets' boxes — smoke pours through player clips and fences)
    if (b.maxX > x0 && b.minX < x0 + nx * VOX && b.maxZ > z0 && b.minZ < z0 + nz * VOX && b.y1 > y0 && b.y0 < y0 + ny * VOX) used.push(b);
    let i0 = Math.max(0, Math.floor((b.minX - x0 + .5) / VOX)), i1 = Math.min(nx - 1, Math.ceil((b.maxX - x0 - .5) / VOX) - 1), k0 = Math.max(0, Math.floor((b.minZ - z0 + .5) / VOX)), k1 = Math.min(nz - 1, Math.ceil((b.maxZ - z0 - .5) / VOX) - 1);
    let j0 = Math.max(0, Math.floor((b.y0 - y0 + .5) / VOX)), j1 = Math.min(ny - 1, Math.ceil((b.y1 - y0 - .5) / VOX) - 1);
    // (b15 r3) a box thinner than a unit across a cell's edge reaches half a unit into neither cell: a pane the smoke went
    // through — the cell its middle is in, then
    if (i0 > i1 && b.maxX - b.minX < 1) i0 = i1 = Math.floor(((b.minX + b.maxX) / 2 - x0) / VOX); if (k0 > k1 && b.maxZ - b.minZ < 1) k0 = k1 = Math.floor(((b.minZ + b.maxZ) / 2 - z0) / VOX); if (j0 > j1 && b.y1 - b.y0 < 1) j0 = j1 = Math.floor(((b.y0 + b.y1) / 2 - y0) / VOX);
    if (i0 > i1 || k0 > k1 || j0 > j1 || i0 < 0 || j0 < 0 || k0 < 0 || i1 >= nx || j1 >= ny || k1 >= nz) continue;
    for (let k = k0; k <= k1; k++) for (let j = j0; j <= j1; j++) { const row = (k * ny + j) * nx, yc = y0 + (j + .5) * VOX, zc = z0 + (k + .5) * VOX, yin = yc > b.y0 && yc < b.y1, zin = zc > b.minZ && zc < b.maxZ;
      for (let i = i0; i <= i1; i++) { solid[row + i] = 1; if (!yin) continue; const xc = x0 + (i + .5) * VOX, xin = xc > b.minX && xc < b.maxX;   // (b15: where in the cell the box is — its middle, and a point 1.25 units off it each way across)
        mid[row + i] |= (xin && zin ? 1 : 0) | (zin && xc - 1.25 > b.minX && xc - 1.25 < b.maxX ? 2 : 0) | (zin && xc + 1.25 > b.minX && xc + 1.25 < b.maxX ? 4 : 0) | (xin && zc - 1.25 > b.minZ && zc - 1.25 < b.maxZ ? 8 : 0) | (xin && zc + 1.25 > b.minZ && zc + 1.25 < b.maxZ ? 16 : 0); } } }
  // The canister's cell (or the nearest open one: a smoke in a corner).
  let start = -1; { const ci = Math.floor(nx / 2), ck = Math.floor(nz / 2), cj = Math.max(0, Math.min(ny - 1, Math.floor(((s.y || 0) + 1 - y0) / VOX)));
    for (let r = 0; r < 4 && start < 0; r++) for (let dj = 0; dj <= r && start < 0; dj++) for (let dk = -r; dk <= r && start < 0; dk++) for (let di = -r; di <= r && start < 0; di++) { const j = cj + dj; if (j < ny && !solid[at(ci + di, j, ck + dk)]) start = at(ci + di, j, ck + dk); } }
  let dFill = 0;
  if (start >= 0) {
    // Nearest first, until the volume is used up.
    // (b13) It pours only onto something: a cell more than one under the canister's whose column has no floor under it
    // in the grid (the void beneath a map's floor, reached through a seam; a drop deeper than VOX_DROP) is not filled.
    const jS = ((start / nx) | 0) % ny, hang = new Uint8Array(N); for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) for (let j = 0; j < jS - 1; j++) { const c = at(i, j, k); if (solid[c]) break; hang[c] = 1; }
    d[start] = 0; const { done, far } = flood(nx, ny, nz, solid, d, start, D, Math.round(4 / 3 * Math.PI * R * R * R * SMOKE.vert / VOX ** 3 * SMOKE.fill), VOX_UP, VOX_DOWN, hang, jS - 1); dFill = far;   // (b13: gravity — down is cheap, VOX_DOWN)
    for (let c = 0; c < N; c++) if (!done[c]) d[c] = Infinity;   // (reached but not filled: outside)
  }
  // As the view's texture holds it and the rules read it — the same bytes the GPU filters: r8 = path / scaleD in 8 bits
  // (255: empty); box = the filled cells' bounds, half a cell wider (the filtering's reach), in world units.
  const dF = Math.max(dFill, VOX), scaleD = dF * 1.25, r8 = new Uint8Array(N).fill(255); let li = nx, lj = ny, lk = nz, hi = -1, hj = -1, hk = -1;
  for (let k = 0, c = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++, c++) { const dc = d[c]; if (dc === Infinity) continue; r8[c] = Math.min(254, Math.round(dc / scaleD * 255)); if (i < li) li = i; if (j < lj) lj = j; if (k < lk) lk = k; if (i > hi) hi = i; if (j > hj) hj = j; if (k > hk) hk = k; }
  const rej = [], wall0 = start >= 0 ? wallCells(nx, ny, nz, solid, d, rej) : new Int32Array(0), v = { x0, y0, z0, nx, ny, nz, d, solid, dFill: dF, scaleD, r8, box: null, wall: wall0, wsrc: null, m8: null };
  if (rej.length) v.wall = Int32Array.from([...wall0, ...rej]); wallSpread(v, mid); if (v.wall.length) wallMask(v, wall0.length, used, mid);
  const wall = v.wall;
  for (let w = 0; w < wall.length; w++) { const c = wall[w], k = (c / (nx * ny)) | 0, j = ((c - k * nx * ny) / nx) | 0, i = c - k * nx * ny - j * nx; if (i < li) li = i; if (j < lj) lj = j; if (k < lk) lk = k; if (i > hi) hi = i; if (j > hj) hj = j; if (k > hk) hk = k; }
  v.box = hi < 0 ? null : [x0 + (li - .5) * VOX, y0 + (lj - .5) * VOX, z0 + (lk - .5) * VOX, x0 + (hi + 1.5) * VOX, y0 + (hj + 1.5) * VOX, z0 + (hk + 1.5) * VOX];
  return v;
}
// (b15 smoke gap) A cell is solid when a box reaches half a unit into it, so a wall's face lies anywhere from a unit in
// front of the last open cell's middle to four units past it — and the bytes, filtered from that middle toward the wall
// cell's 255, ran out about half a cell on: a see-through seam of ~15–20 HU between the cloud and the wall, ~10 HU over a
// floor (gd-plans/b15/smokegap). CS2's smoke fills right up to the wall. Now the wall cells the cloud touches (a solid cell
// with a filled one beside it in its own layer) take its bytes (wallFill: the least of their filled neighbours' — the
// cloud as dense as beside them, up to their middle, past the wall's face: the screen's march stops at the face, the depth
// buffer; the rules read the same bytes). A floor under the cloud keeps its 255: the cloud's size at the floor (CS2's
// 144 HU, tests/gd-smoke-size.mjs) is drawn with it. Only where no open cell round the wall cell is left
// out — every open, unfilled cell in the 3 × 3 × 3 round the wall cell must be reached from the cloud's cells there, face to
// face through open cells (the cloud's own rim), never across the wall: a thin wall with clear air on its far side, a
// wall's end with air round its corner, keep 255 (the bytes there would bleed half a cell into that air) — save the void
// under the map (open cells with nothing solid under them in the grid: under a thin floor, never seen) and a seam inside
// the map's solids (an open cell with solid right above and below: a slot no player fits in). And the underside of a
// catwalk's edge (its column's lowest solid, open air under it, beside a column with nothing solid in the grid: a drop
// deeper than it) keeps 255: its bytes would hang under the catwalk, where the smoke never pours. The same cells
// on the host and every client (from the same solid and filled cells). OURS: the rule; CS2's is not public.
// (b15 r3) The cells the guard leaves out (rej) take the cloud's bytes too now: the mask (wallMask) keeps their far side
// empty, to the sub-cell — the guard alone left a 12–30 HU seam at thin walls, wall ends and walls over a drop.
function wallCells(nx, ny, nz, solid, d, rej = null) {
  const out = [], sz = nx * ny, st = new Uint8Array(27), q = new Uint8Array(27), OFF = new Int32Array(27), low = new Int16Array(nx * nz).fill(ny);
  for (let b = 0; b < 27; b++) OFF[b] = (b % 3 - 1) + ((((b / 3) | 0) % 3) - 1) * nx + (((b / 9) | 0) - 1) * sz;
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) if (solid[(k * ny + j) * nx + i]) { low[k * nx + i] = j; break; }   // (each column's lowest solid cell: open cells under it are the void beneath the map)
  const bare = (i, k) => i >= 0 && k >= 0 && i < nx && k < nz && low[k * nx + i] === ny;   // (b15: a column with nothing solid in the grid — the air over a drop deeper than the grid)
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1, c = (k * ny + j) * nx + 1; i < nx - 1; i++, c++) { if (!solid[c]) continue;
    if (d[c - 1] === Infinity && d[c + 1] === Infinity && d[c - sz] === Infinity && d[c + sz] === Infinity && d[c - 1 - sz] === Infinity && d[c + 1 - sz] === Infinity && d[c - 1 + sz] === Infinity && d[c + 1 + sz] === Infinity) continue;   // (none of the cloud beside it in its layer: not a wall it touches)
    let n = 0, open = 0, side = 0; for (let b = 0; b < 27; b++) { const m = c + OFF[b]; const ju = j + ((b / 3) | 0) % 3 - 1; st[b] = solid[m] ? 0 : d[m] !== Infinity ? 2 : ju < low[(k + ((b / 9) | 0) - 1) * nx + i + b % 3 - 1] || (ju > 0 && ju < ny - 1 && solid[m - nx] && solid[m + nx]) ? 0 : 1; if (st[b] === 2) { q[n++] = b; if (((b / 3) | 0) % 3 === 1) side = 1; } else if (st[b] === 1) open++; }
    if (!side) continue;
    if (low[k * nx + i] === j && d[c - nx] === Infinity && (bare(i - 1, k) || bare(i + 1, k) || bare(i, k - 1) || bare(i, k + 1))) continue;   // (the underside of a catwalk's edge over a drop deeper than the grid: its bytes would hang under it)
    for (let h = 0; h < n && open; h++) { const b = q[h], bi = b % 3, bj = ((b / 3) | 0) % 3, bk = (b / 9) | 0;
      if (bi > 0 && st[b - 1] === 1) { st[b - 1] = 3; q[n++] = b - 1; open--; } if (bi < 2 && st[b + 1] === 1) { st[b + 1] = 3; q[n++] = b + 1; open--; }
      if (bj > 0 && st[b - 3] === 1) { st[b - 3] = 3; q[n++] = b - 3; open--; } if (bj < 2 && st[b + 3] === 1) { st[b + 3] = 3; q[n++] = b + 3; open--; }
      if (bk > 0 && st[b - 9] === 1) { st[b - 9] = 3; q[n++] = b - 9; open--; } if (bk < 2 && st[b + 9] === 1) { st[b + 9] = 3; q[n++] = b + 9; open--; } }
    if (!open) out.push(c); else rej?.push(c); }
  return Int32Array.from(out);
}
// The spread's bytes (r8) into its wall cells (wallCells): each the least of its open, filled neighbours' — the cloud as
// dense as beside it. But where the cloud is on two sides of a thin wall, the cell's bytes bleed to both of its faces, and
// one side's dense core must not show (nor block sight) on the other, where the cloud is thin (b15 verify: a 1-unit wall
// the cloud wrapped round carried the near core's density through its far face): its filled neighbours in parts of its
// 3 × 3 × 3 that no open path inside it joins take the thinner side's (the largest of each part's least) — unless its
// middle is in one side's air and the wall goes on solid into the cell across (a thick wall: its far side a cell further
// off), then that side's (the cell is its air). One part, but the cloud right across it both ways in its layer (a thin
// wall's end the cloud wraps round): the thinner side's too. wsrc: each wall cell's source (the neighbour it copies; its
// light too, wallLight). Integer work in a fixed order from the same solid and filled cells: the host's = a client's.
const WG = new Int8Array(27), WQ = new Uint8Array(27), WOFF = new Int32Array(27);
const WM = new Int32Array(28), WSIDE = [12, 2, 14, 4, 4, 8, 22, 16];   // (each part's least filled cell; the face neighbours across — -x, +x, -z, +z — and their mid bits)
function wallSpread(v, mid) { const W = v.wall, src = v.wsrc = new Int32Array(W.length); if (!W.length) return; const { nx, ny, solid, d, r8 } = v, sz = nx * ny, F = c => !solid[c] && d[c] !== Infinity;
  for (let b = 0; b < 27; b++) WOFF[b] = (b % 3 - 1) + ((((b / 3) | 0) % 3) - 1) * nx + (((b / 9) | 0) - 1) * sz;
  for (let w = 0; w < W.length; w++) { const c = W[w]; let at = -1, groups = 0, filledParts = 0, near = -1; WM[0] = -1;
    // the open parts of its 3 × 3 × 3 (face to face, round it): each part's least filled cell (WM); the thinnest of those
    for (let b = 0; b < 27; b++) WG[b] = b === 13 || solid[c + WOFF[b]] ? -1 : 0;
    for (let b0 = 0; b0 < 27; b0++) { if (WG[b0] !== 0) continue; let n = 1, best = -1; const gid = ++groups; WQ[0] = b0; WG[b0] = gid;
      for (let h = 0; h < n; h++) { const b = WQ[h], m = c + WOFF[b], bi = b % 3, bj = ((b / 3) | 0) % 3, bk = (b / 9) | 0; if (d[m] !== Infinity && (best < 0 || r8[m] < r8[best])) best = m;
        if (bi > 0 && WG[b - 1] === 0) { WG[b - 1] = gid; WQ[n++] = b - 1; } if (bi < 2 && WG[b + 1] === 0) { WG[b + 1] = gid; WQ[n++] = b + 1; }
        if (bj > 0 && WG[b - 3] === 0) { WG[b - 3] = gid; WQ[n++] = b - 3; } if (bj < 2 && WG[b + 3] === 0) { WG[b + 3] = gid; WQ[n++] = b + 3; }
        if (bk > 0 && WG[b - 9] === 0) { WG[b - 9] = gid; WQ[n++] = b - 9; } if (bk < 2 && WG[b + 9] === 0) { WG[b + 9] = gid; WQ[n++] = b + 9; } }
      WM[gid] = best; if (best < 0) continue; filledParts++; if (at < 0 || r8[best] > r8[at]) at = best; }
    // its middle in a side's air (the box in its far part) and the wall going on into the cell across (a thick wall: the
    // other side's cloud a cell further off, nothing for its bytes to bleed into) — that side's own least
    if (filledParts >= 2 && !(mid[c] & 1)) for (let e = 0; e < 8; e += 2) { const b = WSIDE[e], o = c + WOFF[WSIDE[e ^ 2]], m = WM[WG[b] > 0 ? WG[b] : 0]; if (WG[b] > 0 && !(mid[c] & WSIDE[e + 1]) && m >= 0 && d[c + WOFF[b]] !== Infinity && solid[o] && (near < 0 || r8[m] < r8[near])) near = m; }
    if (filledParts < 2) { at = -1;   // (one part: but the cloud right across it both ways in its layer — a thin wall's end it wraps round: the thinner side's)
      for (let e = 0; e < 4 && at < 0; e += 2) { const s0 = e ? sz : 1, s1 = e ? 1 : nx, s2 = e ? nx : sz; if (!F(c - s0) || !F(c + s0)) continue; let a = -1, z = -1;
        for (let p = -1; p <= 1; p++) for (let q = -1; q <= 1; q++) { const m = c - s0 + p * s1 + q * s2, n = c + s0 + p * s1 + q * s2; if (F(m) && (a < 0 || r8[m] < r8[a])) a = m; if (F(n) && (z < 0 || r8[n] < r8[z])) z = n; }
        at = r8[z] > r8[a] ? z : a; } }
    else if (near >= 0) at = near;
    if (at < 0) { let best = 256; for (let b = 0; b < 27; b++) { const m = c + WOFF[b]; if (b !== 13 && F(m) && r8[m] < best) { best = r8[m]; at = m; } } }
    src[w] = at; if (at >= 0) r8[c] = r8[at]; } }
// The view's light (arena-smoke-pass.js) into the wall cells: each its source's (wallSpread) — the light of the cloud
// whose density it copies (the brightest neighbour's lit the wall's edge of the cloud near white, b15 verify).
export function wallLight(v, g) { const W = v.wall, S = v.wsrc; if (!W?.length || !S) return g; for (let w = 0; w < W.length; w++) if (S[w] >= 0) g[W[w]] = g[S[w]]; return g; }
// (b15 smoke gap r3) The seams left at walls were the grid's, not the walls': one byte per 3-unit cell can't be dense
// on a wall's near side and empty on its far side, so the leak guard (wallCells) kept a thin wall's cell, a wall's end, a
// wall over a drop, a pane empty — the cloud stopped 12–30 HU short of their face (r3 census: 48 % + 13 % + 7 % of the
// seams) — and a box only clipping the cell in front of a wall made it solid with the face a cell further on (the solid
// rule: shelves, lips, staircases of 16 HU columns, 10 %). Now every wall cell takes the cloud's bytes (wallSpread, its
// two-sided rule kept), a second ring of them where a box only clips the first (wallMask), and a mask cuts the density
// at the air the cloud can't reach: worked out on 4 × 4 × 4 sub-cells (VOX / 4, ≈ 5 HU) of the cells round those wall
// cells from the boxes themselves — the air of their solid cells the cloud's cells reach through the air (never through
// a box, nor a board thinner than a sub-cell), open cells off the cloud (not beside it) and the air it doesn't reach are
// the far side — as the signed distance to that far side at each cell's middle (m8: 127 + 16 · units, the GPU filters
// it as it does the bytes, a straight face exact), the density cut over its last SMOKE_MASK.eps units: dense up to the
// near face, none past the far one. The boxes count as the far side too (the cut runs along every face, straight across
// a cell — the filtered distance to a corner is not straight, and round a box's corner it would run on into the air
// behind it): smoke inside a box is never seen, and at a box's corner the error falls inside the box. The near face's own
// sub-cells (their middle in a box, beside the cloud's air and not the far side's) are the cloud's. The view's atlas carries it in B (the holes
// moved to their own atlas, read only while one is open: no extra read per step); the rules read the same bytes
// (voxDensity). The same cells and mask on the host and every client (integer and float work in a fixed order from the
// same boxes and filled cells); open ground has no mask (the 144 HU dome as before), floors keep theirs. OURS: the rule.
export const SMOKE_MASK = { k: 16, eps: .25 }; const RDEPTH = 8, SUBW = VOX / 4;   // (the mask's bytes: 127 + k · the signed distance in units, −7.9 … +8; the cut at 128: the density cut over its last eps units; RDEPTH: how many sub-cells on from the cloud's its reach through a solid cell's air goes — 6 units)
const offsBy = r => { const o = []; for (let k = -r; k <= r; k++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) o.push([i, j, k, VOX * VOX * (Math.max(0, Math.abs(i) - .5) ** 2 + Math.max(0, Math.abs(j) - .5) ** 2 + Math.max(0, Math.abs(k) - .5) ** 2)]); o.sort((p, q) => p[3] - q[3] || p[2] - q[2] || p[1] - q[1] || p[0] - q[0]);
  return { n: o.length, i: Int8Array.from(o, q => q[0]), j: Int8Array.from(o, q => q[1]), k: Int8Array.from(o, q => q[2]), lb: Float64Array.from(o, q => q[3]) }; };   // (the cells round one, nearest first: their least squared distance from its middle)
const MOFF2 = offsBy(2), MASK_MAX = 3.5, MASK_W = SMOKE_MASK.k * SMOKE_MASK.eps;
// (the sub-cell beside g across face e — −x +x −y +y −z +z — in the cells looked at; −1 off them)
function subNb(nb6, g, e) { const s = g >> 6, t = g & 63; let s2, t2;
  switch (e) { case 0: if (t & 3) return g - 1; s2 = nb6[s * 6]; t2 = t | 3; break; case 1: if ((t & 3) < 3) return g + 1; s2 = nb6[s * 6 + 1]; t2 = t & ~3; break;
    case 2: if (t & 12) return g - 4; s2 = nb6[s * 6 + 2]; t2 = t + 12; break; case 3: if ((t & 12) < 12) return g + 4; s2 = nb6[s * 6 + 3]; t2 = t - 12; break;
    case 4: if (t & 48) return g - 16; s2 = nb6[s * 6 + 4]; t2 = t + 48; break; default: if ((t & 48) < 48) return g + 16; s2 = nb6[s * 6 + 5]; t2 = t - 48; }
  return s2 < 0 ? -1 : s2 * 64 + t2; }
function wallMask(v, n0, use, mid) {
  const { nx, ny, nz, solid, d, r8 } = v, sz = nx * ny, N = sz * nz, W = v.wall, S = v.wsrc, n1 = W.length;
  // the second ring: a solid cell beside a wall cell in its layer whose air reaches on toward it (a box only clipping the
  // wall cell: the face a cell or more further on), nothing filled right above it (not a floor under the cloud) — the
  // wall cell's bytes and light
  const inW = new Uint8Array(N), srcOf = new Int32Array(N); for (let w = 0; w < n1; w++) { inW[W[w]] = 1; srcOf[W[w]] = S[w]; }
  const ring = [], rsrc = [];
  for (let w = 0; w < n1; w++) { const c = W[w]; if (r8[c] === 255 || mid[c] & 1) continue; for (let e = 0; e < 4; e++) { if (mid[c] & (e === 0 ? 4 : e === 1 ? 2 : e === 2 ? 16 : 8)) continue;
      const m = c + (e === 0 ? 1 : e === 1 ? -1 : e === 2 ? sz : -sz); if (inW[m] || !solid[m]) continue; const k = (m / sz) | 0, j = ((m - k * sz) / nx) | 0, i = m - k * sz - j * nx;
      if (i < 1 || j < 1 || k < 1 || i >= nx - 1 || j >= ny - 1 || k >= nz - 1 || d[m + nx] !== Infinity) continue; inW[m] = 2; ring.push(m); } }
  for (let q = 0; q < ring.length; q++) { const m = ring[q]; let at = -1; for (let e = 0; e < 4; e++) { const o = m + (e === 0 ? 1 : e === 1 ? -1 : e === 2 ? sz : -sz); if (inW[o] === 1 && r8[o] < 255 && (at < 0 || r8[o] < r8[at])) at = o; } r8[m] = r8[at]; rsrc.push(srcOf[at]); }
  const X = wmCells(v, [...W.subarray(n0), ...ring], use); wmReach(v, X);
  if (wmFar(X)) v.m8 = wmDist(v, X);
  v.wall = Int32Array.from([...W, ...ring]); v.wsrc = Int32Array.from([...S, ...rsrc]); }
// The cells round the wall cells that take bytes (C): each its state (cs: 0 solid, 2 filled, 3 open beside the cloud —
// its rim, 4 the void under the map, 1 open air off the cloud) and its 4 × 4 × 4 sub-cells (sub: 1 its middle in a box,
// 2 a box touches it, 16 one box holds all of it); the cloud's cells beside the solid ones too (where their air is
// reached from: past nsC). cst: every cell's state.
function wmCells(v, C, use) {
  const { nx, ny, nz, solid, d, x0, y0, z0 } = v, sz = nx * ny, N = sz * nz;
  const low = new Int16Array(nx * nz).fill(ny); for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) if (solid[(k * ny + j) * nx + i]) { low[k * nx + i] = j; break; }
  const slot = new Int32Array(N).fill(-1), cellOf = []; let ns = 0;
  for (const c of C) for (let b = 0; b < 27; b++) { const m = c + (b % 3 - 1) + ((((b / 3) | 0) % 3) - 1) * nx + (((b / 9) | 0) - 1) * sz; if (slot[m] < 0) { slot[m] = ns++; cellOf.push(m); } }
  const nsC = ns;
  for (let s = 0; s < nsC; s++) { const m = cellOf[s]; if (!solid[m]) continue; const k = (m / sz) | 0, j = ((m - k * sz) / nx) | 0, i = m - k * sz - j * nx;
    for (let e = 0; e < 6; e++) { const ax = e >> 1, dir = e & 1 ? 1 : -1, ii = ax === 0 ? i + dir : i, jj = ax === 1 ? j + dir : j, kk = ax === 2 ? k + dir : k; if (ii < 0 || jj < 0 || kk < 0 || ii >= nx || jj >= ny || kk >= nz) continue; const o = (kk * ny + jj) * nx + ii; if (slot[o] < 0 && !solid[o] && d[o] !== Infinity) { slot[o] = ns++; cellOf.push(o); } } }
  const cst = new Uint8Array(N); for (let m = 0; m < N; m++) { const k = (m / sz) | 0, j = ((m - k * sz) / nx) | 0, i = m - k * sz - j * nx;
    cst[m] = solid[m] ? 0 : d[m] !== Infinity ? 2 : j < low[k * nx + i] ? 4 : (i > 0 && d[m - 1] !== Infinity) || (i < nx - 1 && d[m + 1] !== Infinity) || (k > 0 && d[m - sz] !== Infinity) || (k < nz - 1 && d[m + sz] !== Infinity) || (j > 0 && d[m - nx] !== Infinity) || (j < ny - 1 && d[m + nx] !== Infinity) ? 3 : 1; }
  const colB = Array.from({ length: nx * nz }, () => []);   // (the boxes drawn, by column of cells)
  for (const b of use) { const i0 = Math.max(0, Math.floor((b.minX - x0) / VOX)), i1 = Math.min(nx - 1, Math.floor((b.maxX - x0) / VOX)), k0 = Math.max(0, Math.floor((b.minZ - z0) / VOX)), k1 = Math.min(nz - 1, Math.floor((b.maxZ - z0) / VOX)); for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) colB[k * nx + i].push(b); }
  const cs = new Uint8Array(ns), sub = new Uint8Array(ns * 64), tb = new Array(ns), nb6 = new Int32Array(ns * 6).fill(-1);
  for (let s = 0; s < ns; s++) { const m = cellOf[s], k = (m / sz) | 0, j = ((m - k * sz) / nx) | 0, i = m - k * sz - j * nx; cs[s] = cst[m];
    if (i > 0) nb6[s * 6] = slot[m - 1]; if (i < nx - 1) nb6[s * 6 + 1] = slot[m + 1]; if (j > 0) nb6[s * 6 + 2] = slot[m - nx]; if (j < ny - 1) nb6[s * 6 + 3] = slot[m + nx]; if (k > 0) nb6[s * 6 + 4] = slot[m - sz]; if (k < nz - 1) nb6[s * 6 + 5] = slot[m + sz];
    const ax = x0 + i * VOX, ay = y0 + j * VOX, az = z0 + k * VOX, col = colB[k * nx + i];
    for (let q = 0; q < col.length; q++) { const b = col[q]; if (b.maxX <= ax || b.minX >= ax + VOX || b.maxZ <= az || b.minZ >= az + VOX || b.y1 <= ay || b.y0 >= ay + VOX) continue;
      if (b.maxX - b.minX < SUBW || b.y1 - b.y0 < SUBW || b.maxZ - b.minZ < SUBW) (tb[s] ??= []).push(b);   // (a board thinner than a sub-cell: it can stand between two middles)
      let cx = 0, tx = 0, fx = 0, cy = 0, ty = 0, fy = 0, cz = 0, tz = 0, fz = 0;
      for (let t = 0; t < 4; t++) { const lx = ax + t * SUBW, ly = ay + t * SUBW, lz = az + t * SUBW;
        if (lx < b.maxX && lx + SUBW > b.minX) { tx |= 1 << t; if (lx + SUBW / 2 > b.minX && lx + SUBW / 2 < b.maxX) cx |= 1 << t; if (lx >= b.minX && lx + SUBW <= b.maxX) fx |= 1 << t; }
        if (ly < b.y1 && ly + SUBW > b.y0) { ty |= 1 << t; if (ly + SUBW / 2 > b.y0 && ly + SUBW / 2 < b.y1) cy |= 1 << t; if (ly >= b.y0 && ly + SUBW <= b.y1) fy |= 1 << t; }
        if (lz < b.maxZ && lz + SUBW > b.minZ) { tz |= 1 << t; if (lz + SUBW / 2 > b.minZ && lz + SUBW / 2 < b.maxZ) cz |= 1 << t; if (lz >= b.minZ && lz + SUBW <= b.maxZ) fz |= 1 << t; } }
      if (!tx || !ty || !tz) continue; const o = s * 64;
      for (let tk = 0; tk < 4; tk++) if (tz >> tk & 1) for (let tj = 0; tj < 4; tj++) if (ty >> tj & 1) for (let ti = 0; ti < 4; ti++) if (tx >> ti & 1) sub[o + tk * 16 + tj * 4 + ti] |= 2 | (cx >> ti & cy >> tj & cz >> tk & 1) | ((fx >> ti & fy >> tj & fz >> tk & 1) << 4); } }
  return { slot, cellOf, ns, nsC, cst, cs, sub, tb, nb6, fc: new Uint8Array(ns) }; }
// Is the line between two sub-cells' middles (g → g2 across face e) clear of the thin boards there?
function segClear(v, X, g, g2, e) { const s = g >> 6, s2 = g2 >> 6, tb = X.tb; if (!tb[s] && !tb[s2]) return true; const { nx, ny, x0, y0, z0 } = v, sz = nx * ny, t = g & 63, m = X.cellOf[s], k = (m / sz) | 0, j = ((m - k * sz) / nx) | 0, i = m - k * sz - j * nx, ax = e >> 1, h = e & 1 ? SUBW : -SUBW;
  const px = x0 + i * VOX + ((t & 3) + .5) * SUBW, py = y0 + j * VOX + (((t >> 2) & 3) + .5) * SUBW, pz = z0 + k * VOX + ((t >> 4) + .5) * SUBW;
  for (let r = 0; r < 2; r++) { const L = tb[r ? s2 : s]; if (L) for (let q = 0; q < L.length; q++) { const b = L[q];
    if (ax === 0 ? (py > b.y0 && py < b.y1 && pz > b.minZ && pz < b.maxZ && Math.min(px, px + h) < b.maxX && Math.max(px, px + h) > b.minX) : ax === 1 ? (px > b.minX && px < b.maxX && pz > b.minZ && pz < b.maxZ && Math.min(py, py + h) < b.y1 && Math.max(py, py + h) > b.y0) : (px > b.minX && px < b.maxX && py > b.y0 && py < b.y1 && Math.min(pz, pz + h) < b.maxZ && Math.max(pz, pz + h) > b.minZ)) return false; } } return true; }
// The air of the solid cells the cloud's cells reach through the air — sub-cell to sub-cell, never through a box, at
// most RDEPTH sub-cells on from the cloud's: 4.
function wmReach(v, X) { const { ns, cs, sub, nb6 } = X, Q = new Int32Array(ns * 64), dep = new Uint8Array(ns * 64); let qn = 0;
  for (let s = 0; s < ns; s++) if (cs[s] === 2) for (let t = 0; t < 64; t++) if (!(sub[s * 64 + t] & 1)) { sub[s * 64 + t] |= 4; Q[qn++] = s * 64 + t; }
  for (let h = 0; h < qn; h++) { const g = Q[h]; if (dep[g] >= RDEPTH) continue;
    for (let e = 0; e < 6; e++) { const g2 = subNb(nb6, g, e); if (g2 < 0 || cs[g2 >> 6] !== 0 || sub[g2] & 5) continue; if (!segClear(v, X, g, g2, e)) continue; sub[g2] |= 4; dep[g2] = dep[g] + 1; Q[qn++] = g2; } } }
// The far side (32): unreached air in these solid cells and all of an open cell off the cloud (not only the part round a
// wall cell: the distances stay straight across it) — any at all? — and the boxes (64). fc: the cells holding any.
function wmFar(X) { const { ns, cs, sub, nb6, fc } = X; let any = 0;
  for (let s = 0; s < ns; s++) { const c0 = cs[s]; for (let g = s * 64; g < s * 64 + 64; g++) if (c0 === 1 || (c0 === 0 && !(sub[g] & 5))) { sub[g] |= 32; fc[s] = 1; any = 1; } }
  if (!any) return 0;
  // the boxes are the far side too (the mask's zero runs along every face, straight across a cell, never round a box's
  // corner into the air behind it) — but a sub-cell whose middle is in a box and that is beside the cloud's air and not
  // beside that far air holds the near face: the cloud's
  for (let s = 0; s < ns; s++) { const c0 = cs[s]; if (c0 !== 0 && c0 !== 2) continue; for (let g = s * 64; g < s * 64 + 64; g++) { const b = sub[g]; if (!(b & 1)) continue; let near = 0, far = 0;
      if (!(b & 16)) for (let e = 0; e < 6; e++) { const g2 = subNb(nb6, g, e); if (g2 < 0) continue; const b2 = sub[g2], c2 = cs[g2 >> 6]; if (b2 & 1) continue; if (b2 & 32) far = 1; else if (b2 & 4 || c2 === 2 || c2 === 3) near = 1; }
      if (!near || far) { sub[g] |= 64; fc[s] = 1; } } }
  return any; }
const d2c = (px, py, pz, ax, ay, az, w) => { const ex = ax - px > 0 ? ax - px : px - ax - w > 0 ? px - ax - w : 0, ey = ay - py > 0 ? ay - py : py - ay - w > 0 ? py - ay - w : 0, ez = az - pz > 0 ? az - pz : pz - az - w > 0 ? pz - az - w : 0; return ex * ex + ey * ey + ez * ez; };
const d2b = (px, py, pz, B, o) => { const ex = B[o] - px > 0 ? B[o] - px : px - B[o + 3] > 0 ? px - B[o + 3] : 0, ey = B[o + 1] - py > 0 ? B[o + 1] - py : py - B[o + 4] > 0 ? py - B[o + 4] : 0, ez = B[o + 2] - pz > 0 ? B[o + 2] - pz : pz - B[o + 5] > 0 ? pz - B[o + 5] : 0; return ex * ex + ey * ey + ez * ez; };
// The mask: at the middle of each cell round the wall cells near that air, the signed distance to it (+ off it, − in it)
// in bytes, 127 + SMOKE_MASK.k · units — a byte under the cut at the face itself, for the GPU’s filtering — (up to MASK_MAX: past it the filtered mask can't be under its cut), as the GPU filters it.
function wmDist(v, X) { const { nx, ny, nz, r8, x0, y0, z0 } = v, sz = nx * ny, N = sz * nz, { slot, cellOf, ns, nsC, cst, sub, fc } = X;
  const m8 = new Uint8Array(N).fill(255), tg = new Uint8Array(N), hasB = new Uint8Array(N);
  for (let s = 0; s < ns; s++) { if (!fc[s]) continue; const f = cellOf[s], k = (f / sz) | 0, j = ((f - k * sz) / nx) | 0, i = f - k * sz - j * nx; for (let dk = -2; dk <= 2; dk++) for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) { const ii = i + di, jj = j + dj, kk = k + dk; if (ii >= 0 && jj >= 0 && kk >= 0 && ii < nx && jj < ny && kk < nz) tg[(kk * ny + jj) * nx + ii] = 1; } }
  for (let c = 0; c < N; c++) if (r8[c] < 255) { const k = (c / sz) | 0, j = ((c - k * sz) / nx) | 0, i = c - k * sz - j * nx;   // (within a cell of bytes: where the density can be at all)
    for (let dk = -1; dk <= 1; dk++) for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const ii = i + di, jj = j + dj, kk = k + dk; if (ii >= 0 && jj >= 0 && kk >= 0 && ii < nx && jj < ny && kk < nz) hasB[(kk * ny + jj) * nx + ii] = 1; } }
  // (per cell with such air: all of it, or its sub-cells — and the bounds of those, and of the rest)
  const full = new Uint8Array(ns), FL = new Array(ns), FB = new Float64Array(ns * 12);
  for (let s = 0; s < ns; s++) { if (!fc[s]) continue; let n = 0; const m = cellOf[s], k = (m / sz) | 0, j = ((m - k * sz) / nx) | 0, i = m - k * sz - j * nx, ax = x0 + i * VOX, ay = y0 + j * VOX, az = z0 + k * VOX, o = s * 12;
    for (let r = 0; r < 12; r++) FB[o + r] = r % 6 < 3 ? Infinity : -Infinity;
    for (let q = 0; q < 64; q++) { const f = sub[s * 64 + q] & 96 ? 0 : 6, qx = ax + (q & 3) * SUBW, qy = ay + ((q >> 2) & 3) * SUBW, qz = az + (q >> 4) * SUBW; if (!f) n++;
      if (qx < FB[o + f]) FB[o + f] = qx; if (qy < FB[o + f + 1]) FB[o + f + 1] = qy; if (qz < FB[o + f + 2]) FB[o + f + 2] = qz; if (qx + SUBW > FB[o + f + 3]) FB[o + f + 3] = qx + SUBW; if (qy + SUBW > FB[o + f + 4]) FB[o + f + 4] = qy + SUBW; if (qz + SUBW > FB[o + f + 5]) FB[o + f + 5] = qz + SUBW; }
    if (n === 64) { full[s] = 1; continue; } const L = FL[s] = new Uint8Array(n); n = 0; for (let q = 0; q < 64; q++) if (sub[s * 64 + q] & 96) L[n++] = q; }
  const M2 = MASK_MAX * MASK_MAX;
  for (let t = 0; t < N; t++) { if (!tg[t] || !hasB[t] || slot[t] < 0 || slot[t] >= nsC) continue; const k = (t / sz) | 0, j = ((t - k * sz) / nx) | 0, i = t - k * sz - j * nx, px = x0 + (i + .5) * VOX, py = y0 + (j + .5) * VOX, pz = z0 + (k + .5) * VOX; let best = M2, sdf;
    for (let o = 0; o < MOFF2.n; o++) { if (MOFF2.lb[o] >= best) break; const ii = i + MOFF2.i[o], jj = j + MOFF2.j[o], kk = k + MOFF2.k[o]; if (ii < 0 || jj < 0 || kk < 0 || ii >= nx || jj >= ny || kk >= nz) continue; const m = (kk * ny + jj) * nx + ii, s = slot[m], ax = x0 + ii * VOX, ay = y0 + jj * VOX, az = z0 + kk * VOX;
      if (s < 0 ? cst[m] === 1 : full[s]) { const e = d2c(px, py, pz, ax, ay, az, VOX); if (e < best) best = e; continue; } if (s < 0 || !fc[s] || d2b(px, py, pz, FB, s * 12) >= best) continue;
      const L = FL[s]; for (let r = 0; r < L.length; r++) { const q = L[r], e = d2c(px, py, pz, ax + (q & 3) * SUBW, ay + ((q >> 2) & 3) * SUBW, az + (q >> 4) * SUBW, SUBW); if (e < best) best = e; } }
    if (best > 0) sdf = Math.sqrt(best);
    else { let out = 64;   // (in it: how far to the nearest point not in it)
      for (let o = 0; o < MOFF2.n; o++) { if (MOFF2.lb[o] >= out) break; const ii = i + MOFF2.i[o], jj = j + MOFF2.j[o], kk = k + MOFF2.k[o]; if (ii < 0 || jj < 0 || kk < 0 || ii >= nx || jj >= ny || kk >= nz) continue; const m = (kk * ny + jj) * nx + ii, s = slot[m], ax = x0 + ii * VOX, ay = y0 + jj * VOX, az = z0 + kk * VOX;
        if (s < 0 ? cst[m] !== 1 : !fc[s]) { const e = d2c(px, py, pz, ax, ay, az, VOX); if (e < out) out = e; continue; } if (s < 0 || full[s] || d2b(px, py, pz, FB, s * 12 + 6) >= out) continue;
        for (let q = 0; q < 64; q++) if (!(sub[s * 64 + q] & 96)) { const e = d2c(px, py, pz, ax + (q & 3) * SUBW, ay + ((q >> 2) & 3) * SUBW, az + (q >> 4) * SUBW, SUBW); if (e < out) out = e; } }
      sdf = -Math.sqrt(out); }
    m8[t] = Math.max(0, Math.min(255, Math.round(127 + SMOKE_MASK.k * sdf))); }
  return m8; }
// A hole's reach (holeBytes) into the wall cells: each the least of its open, filled neighbours' (a hole clears the
// smoke up to the wall). In place; returns the bytes.
export function wallFill(v, a) { const W = v.wall; if (!W?.length) return a; const { nx, ny, solid, d } = v, sz = nx * ny, done = new Uint8Array(a.length);
  for (let w = 0; w < W.length; w++) { const c = W[w]; let best = 256;
    for (let dk = -sz; dk <= sz; dk += sz) for (let dj = -nx; dj <= nx; dj += nx) for (let di = -1; di <= 1; di++) { const m = c + dk + dj + di; if (solid[m] || d[m] === Infinity) continue; if (a[m] < best) best = a[m]; }
    if (best > 255) for (const m of [c - 1, c + 1, c - sz, c + sz]) if (done[m] && a[m] < best) best = a[m];   // (b15: the second ring, wallMask — its wall cell's)
    if (best <= 255) a[c] = best; done[c] = 1; }
  return a; }
// An HE blast's reach through a smoke's grid: the path length from the blast to each cell through the open cells (the
// air: never through a wall, round a corner only the long way), Infinity past its reach (SMOKE.holeR × HOLE_OUT). From the blast's cell (or the
// nearest open one: a grenade lying on the floor); a blast beside the grid starts at its nearest edge, that far already.
function blastFill(v, x, y, z) {
  const { nx, ny, nz, x0, y0, z0, solid } = v, R = SMOKE.holeR * HOLE_OUT, d = new Float32Array(nx * ny * nz).fill(Infinity), at = (i, j, k) => (k * ny + j) * nx + i, cl = (q, n) => Math.max(0, Math.min(n - 1, q));
  const fi = (x - x0) / VOX, fj = (y - y0) / VOX, fk = (z - z0) / VOX, d0 = VOX * Math.hypot(Math.max(0, -fi, fi - nx), Math.max(0, -fj, fj - ny), Math.max(0, -fk, fk - nz)); if (d0 > R) return d;
  const ci = cl(Math.floor(fi), nx), cj = cl(Math.floor(fj), ny), ck = cl(Math.floor(fk), nz); let start = -1;
  for (let r = 0; r < 3 && start < 0; r++) for (let dj = 0; dj <= r && start < 0; dj++) for (let dk = -r; dk <= r && start < 0; dk++) for (let di = -r; di <= r && start < 0; di++) { const i = ci + di, j = cj + dj, k = ck + dk; if (i >= 0 && k >= 0 && i < nx && j < ny && k < nz && !solid[at(i, j, k)]) start = at(i, j, k); }
  if (start < 0) return d; d[start] = d0; flood(nx, ny, nz, solid, d, start, R, Infinity, HOLE_UP); return d;
}
// A hole's field (blastFill), once per hole: the host when the grenade goes off, each client when it first sees the hole
// (the same cells from the same smoke and spot); HOLEW: hole → field without a key string per sample.
const HOLES = new Map(), HOLEW = new WeakMap();
function holeField(v, s, h) {
  const w = HOLEW.get(h); if (w && w.v === v) return w.d;
  const key = s.id + ':' + h.at + ':' + h.x + ',' + h.y + ',' + h.z; let f = HOLES.get(key);
  if (!f || f.v !== v) { f = { v, d: blastFill(v, h.x, h.y, h.z) }; if (HOLES.size > 16) HOLES.delete(HOLES.keys().next().value); HOLES.set(key, f); }
  HOLEW.set(h, f); return f.d;
}
// For the view: a hole's field in its smoke's grid (null without the map).
export function smokeHoleCells(game, s, h) { const v = smokeVoxels(game, s); return v ? holeField(v, s, h) : null; }
// Does an HE going off at (x, y, z) reach this smoke? The hole it opens (to put in the smoke's state), or null: on a map,
// a cell of the smoke (as far as it has spread) within the blast's reach through the air; with no map, its ellipsoid.
function blastHole(game, s, x, y, z, now) {
  const h = { x: +x.toFixed(2), y: +y.toFixed(2), z: +z.toFixed(2), at: now }, v = smokeVoxels(game, s);
  if (!v) return Math.hypot(s.x - x, s.z - z) < smokeShape(s, now).r + SMOKE.holeR * .5 ? h : null;
  const f = holeField(v, s, h), front = smokeFront(v, s, now); for (let c = 0; c < f.length; c++) if (f[c] < SMOKE.holeR * HOLE_OUT && v.d[c] < front) return h; return null;
}
// The fill run once on a made-up room (the loading screen): the first real smoke of a match then fills at full speed.
// With a map's boxes: once more on them (its box grid's lookups warmed too), at a spot of it. The first HE into a smoke
// (blastFill: ~20 ms cold), the billows' noise and the density the rules march through are warmed with it — none of
// them a first-use stall in play.
export function warmSmoke(boxes = null, x = 0, y = 0, z = 0) { const b = (minX, maxX, minZ, maxZ, y0, y1) => ({ minX, maxX, minZ, maxZ, y0, y1 }), room = [b(-90, 90, -90, 90, -4, 0), b(-90, 90, 20, 23, 0, 30), b(-90, 90, -90, 90, 50, 54)]; smokeNoise();
  const warm = (v, sx, sy, sz) => { if (!v.box) return 0; const h = { x: sx, y: sy + 1, z: sz, at: 0 }; HOLEW.set(h, { v, d: blastFill(v, h.x, h.y, h.z) }); const P = prep({ id: '~warm', x: sx, y: sy, z: sz, firedAt: 0, holes: [h] }, v, 900), B = v.box; let q = 0;
    for (let i = 0; i < 600; i++) q += voxDensity(P, B[0] + (B[3] - B[0]) * (i % 25) / 25, sy + 2 + (i % 7), B[2] + (B[5] - B[2]) * ((i / 25) | 0) / 24); return q; };
  for (let i = 0; i < 2; i++) warm(fillSmoke(room, { x: 0, y: .35, z: 0 }), 0, .35, 0);
  // (b15 r3: and a room with a thin wall, a pane, a lip and a wall's end round it — the wall mask's work, wallMask, warmed
  // the same way: a few fills, each a little elsewhere)
  const walls = [...room, b(-90, 4, 9.4, 10.4, 0, 50), b(4, 5, 9.4, 40, 0, 50), b(-12, -9, -90, 90, 0, 50), b(-9, -8.75, -6, 6, 0, 50), b(-90, 90, -14, -9, 3, 3.7)];
  for (let i = 0; i < 4; i++) warm(fillSmoke(walls, { x: i * .7, y: .35, z: i * .4 }), i * .7, .35, i * .4);
  if (boxes?.length) warm(fillSmoke(boxes, { x, y, z }), x, y, z); }
// The front of a smoke's spread now (path length; cells further along are still empty).
export const smokeFront = (v, s, now) => v.dFill * (.3 + .7 * growOf(s, now)) + VOX;
// Without the map (tests): how dense the ellipsoid is at a point (0 … 1), before its holes.
function ellipsoid(s, x, y, z, now) { const S = smokeShape(s, now), q = Math.hypot(x - s.x, z - s.z, (y - S.cy) / SMOKE.vert) / S.r; return q >= 1 ? 0 : (q < .7 ? 1 : (1 - q) / .3) * S.dens; }
// A hole's radius now (its reach through the air): it opens with the blast, stays, then closes from its edge in as the
// smoke pours back — 0 when closed.
export const HOLE_IN = .8, HOLE_OUT = 1.25, HOLE_UP = .6;   // (cleared out to HOLE_IN × the radius; thinned beyond, less and less, to HOLE_OUT × — the smoke the blast pushed aside; HOLE_UP: height counts less, the blast throws smoke up as well as out)
export const holeRadius = (h, now) => { const a = Math.max(0, now - h.at), G = SMOKE.holeGrow, O = G + SMOKE.holeOpen, u = (a - O) / SMOKE.holeClose;
  return a < G ? SMOKE.holeR * (1 - (1 - a / G) ** 2) : a < O ? SMOKE.holeR : u < 1 ? SMOKE.holeR * (1 - u * u * (3 - 2 * u)) : 0; };
// How open the smoke's HE holes are at a point: 0 (untouched) … 1 (fully cleared).
export function holeOpen(game, s, x, y, z, now) { const H = s.holes; if (!H?.length) return 0; let cut = 0, v;
  for (let n = 0; n < H.length; n++) { const h = H[n], r = holeRadius(h, now); if (r <= 0) continue; let dist;
    if (v === undefined) v = smokeVoxels(game, s);
    if (v) { const i = Math.floor((x - v.x0) / VOX), j = Math.floor((y - v.y0) / VOX), k = Math.floor((z - v.z0) / VOX); dist = i < 0 || j < 0 || k < 0 || i >= v.nx || j >= v.ny || k >= v.nz ? Infinity : holeField(v, s, h)[(k * v.ny + j) * v.nx + i]; }
    else dist = Math.hypot(x - h.x, (y - h.y) * HOLE_UP, z - h.z);
    const hi = r * HOLE_OUT; if (dist < hi) cut = Math.max(cut, Math.min(1, (hi - dist) / (hi - r * HOLE_IN))); }
  return cut; }
// ── The density: what the screen draws (arena-nades-view.js marches exactly this) and what the rules count ──
// The billows (CS2's lumpy, drifting edge): tileable cellular noise (Worley, turned over: 1 at each puff's middle) of
// two sizes, 32³ bytes from a fixed seed — the same bytes here and on the GPU (the view uploads smokeNoise()), sampled
// the same way (trilinear, wrapping), drifting on the host's clock: the edge the rules see is the edge drawn. Made once,
// when first needed (warmSmoke: the loading screen).
let N3 = null;
export function smokeNoise() { if (N3) return N3; const n = 32, a = new Uint8Array(n * n * n); let s = 1234567; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const octave = cells => { const pts = new Float32Array(cells ** 3 * 3); for (let i = 0; i < pts.length; i++) pts[i] = rnd(); return { pts, cells, cs: n / cells }; };
  const worley = ({ pts, cells, cs }, x, y, z) => { const cx = Math.floor(x / cs), cy = Math.floor(y / cs), cz = Math.floor(z / cs); let best = Infinity;
    for (let dz = -1; dz <= 1; dz++) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const ix = cx + dx, iy = cy + dy, iz = cz + dz, c = ((((iz % cells) + cells) % cells * cells + ((iy % cells) + cells) % cells) * cells + ((ix % cells) + cells) % cells) * 3;
      const px = (ix + pts[c]) * cs - x, py = (iy + pts[c + 1]) * cs - y, pz = (iz + pts[c + 2]) * cs - z, d2 = px * px + py * py + pz * pz; if (d2 < best) best = d2; }
    return Math.max(0, 1 - Math.sqrt(best) / cs); };
  const big = octave(4), small = octave(8);
  for (let z = 0, i = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++, i++) a[i] = Math.round(255 * Math.min(1, .68 * worley(big, x + .5, y + .5, z + .5) + .32 * worley(small, x + .5, y + .5, z + .5)));
  return N3 = a; }
// (scale: puffs ~60 units; rise / turn: the drift per second, up and sideways; period: the clock wraps every 1000 s,
// where the drift has moved a whole number of texture repeats — no jump)
export const BILLOW = { scale: .0165, rise: .006, turn: .002, period: 1000 };
function noise3(x, y, z) { const N = N3 || smokeNoise(); x = x * 32 - .5; y = y * 32 - .5; z = z * 32 - .5; const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), fx = x - i, fy = y - j, fz = z - k;
  const i0 = i & 31, i1 = (i + 1) & 31, j0 = (j & 31) << 5, j1 = ((j + 1) & 31) << 5, k0 = (k & 31) << 10, k1 = ((k + 1) & 31) << 10;
  const a = N[k0 + j0 + i0], b = N[k0 + j0 + i1], c = N[k0 + j1 + i0], d = N[k0 + j1 + i1], e = N[k1 + j0 + i0], f = N[k1 + j0 + i1], g = N[k1 + j1 + i0], h = N[k1 + j1 + i1];
  const ab = a + (b - a) * fx, cd = c + (d - c) * fx, ef = e + (f - e) * fx, gh = g + (h - g) * fx, l0 = ab + (cd - ab) * fy; return (l0 + (ef + (gh - ef) * fy - l0) * fz) / 255; }
// Both sizes of billow at a point at host time t (s, within BILLOW.period): 0 … 1.
function billow(x, y, z, t) { const qx = x * BILLOW.scale, qy = y * BILLOW.scale - t * BILLOW.rise, qz = z * BILLOW.scale + t * BILLOW.turn; return noise3(qx, qy, qz) * .72 + noise3(qx * 2.3 + .31, qy * 2.3 + .31, qz * 2.3 + .31) * .28; }
// A grid's bytes (r8: the spread; a hole's reach) at a point, trilinear as the GPU filters them (cell centres at
// (i + ½) VOX); cells outside the grid read 255 (empty — the view's texture has a border of them): 0 … 1.
function voxByte(a, v, x, y, z) { const nx = v.nx, ny = v.ny, nz = v.nz, fx = (x - v.x0) / VOX - .5, fy = (y - v.y0) / VOX - .5, fz = (z - v.z0) / VOX - .5, i = Math.floor(fx), j = Math.floor(fy), k = Math.floor(fz), wx = fx - i, wy = fy - j, wz = fz - k; let c000, c100, c010, c110, c001, c101, c011, c111;
  if (i >= 0 && j >= 0 && k >= 0 && i + 1 < nx && j + 1 < ny && k + 1 < nz) { const o = (k * ny + j) * nx + i, sy = nx, sz = nx * ny; c000 = a[o]; c100 = a[o + 1]; c010 = a[o + sy]; c110 = a[o + sy + 1]; c001 = a[o + sz]; c101 = a[o + sz + 1]; c011 = a[o + sz + sy]; c111 = a[o + sz + sy + 1]; }
  else { if (i < -1 || j < -1 || k < -1 || i >= nx || j >= ny || k >= nz) return 1; const at = (ii, jj, kk) => ii < 0 || jj < 0 || kk < 0 || ii >= nx || jj >= ny || kk >= nz ? 255 : a[(kk * ny + jj) * nx + ii];
    c000 = at(i, j, k); c100 = at(i + 1, j, k); c010 = at(i, j + 1, k); c110 = at(i + 1, j + 1, k); c001 = at(i, j, k + 1); c101 = at(i + 1, j, k + 1); c011 = at(i, j + 1, k + 1); c111 = at(i + 1, j + 1, k + 1); }
  const x00 = c000 + (c100 - c000) * wx, x10 = c010 + (c110 - c010) * wx, x01 = c001 + (c101 - c001) * wx, x11 = c011 + (c111 - c011) * wx, y0 = x00 + (x10 - x00) * wy; return (y0 + (x01 + (x11 - x01) * wy - y0) * wz) / 255; }
const smooth = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
// A hole's reach in bytes (path / HOLE_MAX; 255 out of reach), as the view uploads it (once per hole).
export const HOLE_MAX = SMOKE.holeR * HOLE_OUT * 1.1;
function holeBytes(v, s, h) { holeField(v, s, h); const f = HOLEW.get(h); if (!f.b) { const d = f.d, b = f.b = new Uint8Array(d.length); for (let c = 0; c < d.length; c++) b[c] = d[c] === Infinity ? 255 : Math.min(254, Math.round(d[c] / HOLE_MAX * 255)); wallFill(v, b); } return f.b; }   // (the wall cells too: a hole clears the smoke up to the wall)
export function smokeHoleBytes(game, s, h) { const v = smokeVoxels(game, s); return v ? holeBytes(v, s, h) : null; }
// One smoke's state now (its front, fade, billow time, last two holes): worked out once per smoke per question.
const P = { v: null, front: 0, fade: 0, t: 0, h0: null, r0: 0, h1: null, r1: 0 };
function prep(s, v, now) { P.v = v; P.front = smokeFront(v, s, now); P.fade = fadeOf(s, now); P.t = (now / 1000) % BILLOW.period; P.h0 = P.h1 = null; P.r0 = P.r1 = 0; const H = s.holes;
  if (H?.length) for (let n = Math.max(0, H.length - 2); n < H.length; n++) { const r = holeRadius(H[n], now); if (r <= 0) continue; const b = holeBytes(v, s, H[n]); if (P.h0) { P.h1 = b; P.r1 = r; } else { P.h0 = b; P.r0 = r; } }
  return P; }
// One smoke's density at a point (0 … 1, before bullet tunnels) — line for line the view's march (SMOKE_DENSITY there):
// its spread front grown in over 2 cells, the billows eating its edge (where it lies deeper than ~60 % of its fill,
// solid whatever the billows), HE holes cleared to their radius now, its fade.
function voxDensity(P, x, y, z) { const v = P.v, r = voxByte(v.r8, v, x, y, z); if (r > .99) return 0; const dq = r * v.scaleD, grow = Math.min(1, Math.max(0, (P.front - dq) / (2 * VOX))); if (grow <= .003) return 0;
  const f = Math.min(1, Math.max(0, (v.dFill - dq) / v.dFill)); let n = .5, dens;
  if (f >= .595 && !P.h0) dens = grow; else { n = billow(x, y, z, P.t); dens = grow * smooth(.14, .22, f + (n - .5) * .75); }
  if (v.m8 && dens > 0) dens *= Math.min(1, Math.max(0, (voxByte(v.m8, v, x, y, z) * 255 - 128) / MASK_W));   // (b15: cut at the air the cloud can't reach — wallMask)
  if (P.h0 && dens > 0) { const hd = voxByte(P.h0, v, x, y, z) * HOLE_MAX + (n - .5) * 2 * VOX, lo = P.r0 * HOLE_IN, hi = P.r0 * HOLE_OUT; dens *= Math.min(1, Math.max(0, (hd - lo) / (hi - lo))); }
  if (P.h1 && dens > 0) { const hd = voxByte(P.h1, v, x, y, z) * HOLE_MAX + (n - .5) * 2 * VOX, lo = P.r1 * HOLE_IN, hi = P.r1 * HOLE_OUT; dens *= Math.min(1, Math.max(0, (hd - lo) / (hi - lo))); }
  return dens * P.fade; }
// Bullet tunnels (CS2): a shot through a smoke clears a narrow tube along its path that fills in again within about a
// second — spraying holds it open. The host keeps the last TUNNEL.max shots that crossed a smoke (combat.cuts:
// [ax, ay, az, bx, by, bz, at], host clock — smokeCut); a client adds its own shots at once (smokeLocalCut) until the
// host's copy arrives. The rules subtract the same tubes the view clears (the newest TUNNEL.max of both).
// (radius ≈ 8 HU, open / close ms: approximations by eye, not figures from CS2's files)
export const TUNNEL = { radius: 1.3, open: 250, close: 900, reach: 400, max: 6 };
export const cutOpen = (c, now) => { const a = now - c[6]; return a < TUNNEL.open ? (a < -500 ? 0 : 1) : a < TUNNEL.open + TUNNEL.close ? 1 - (a - TUNNEL.open) / TUNNEL.close : 0; };
// Host: a shot from (x, y, z) along (dx, dy, dz): a tunnel if it crosses a smoke. True when one was cut.
export function smokeCut(game, x, y, z, dx, dy, dz, len = TUNNEL.reach, now = hostNow(game)) { const C = game.combat; if (!C?.nades?.some(s => s.phase === 'smoke')) return false;
  const n = Math.hypot(dx, dy, dz) || 1, L = Math.min(len, TUNNEL.reach), ex = x + dx / n * L, ey = y + dy / n * L, ez = z + dz / n * L; if (!crosses(game, x, y, z, ex, ey, ez, now)) return false;
  const r = q => Math.round(q * 100) / 100; C.cuts = (C.cuts || []).filter(c => cutOpen(c, now) > 0); C.cuts.push([r(x), r(y), r(z), r(ex), r(ey), r(ez), Math.round(now)]); if (C.cuts.length > TUNNEL.max) C.cuts.splice(0, C.cuts.length - TUNNEL.max); return true; }
// Host, each tick: the shots the players' poses count since the last tick (pose.shot.n; where the newest went: the pose's
// yaw and shot.pitch, from its eye) — each player's newest shot cuts its tunnel through any smoke it crosses. One per
// player per tick (a spray's tunnels follow the aim as the poses arrive). SHOTS: the counts seen, per match state.
const SHOTS = new WeakMap();
export function cutShots(game, players, now = hostNow(game)) { const C = game?.combat; if (!C || !players?.length) return 0; let seen = SHOTS.get(C), cut = 0; if (!seen) SHOTS.set(C, seen = new Map());
  const up = smokeUp(game); for (let i = 0; i < players.length; i++) { const p = players[i], q = p?.pose, n = q?.shot?.n; if (!Number.isFinite(n)) continue; const was = seen.get(p.name); seen.set(p.name, n);
    if (!up || was === undefined || n <= was || !Number.isFinite(q.x + q.y + q.z)) continue; const yaw = +q.yaw || 0, pitch = +q.shot.pitch || 0, c = Math.cos(pitch);
    if (smokeCut(game, q.x, q.y, q.z, -Math.sin(yaw) * c, Math.sin(pitch), -Math.cos(yaw) * c, TUNNEL.reach, now)) cut++; }
  return cut; }
// Client: its own shot, at once (a ring of TUNNEL.max, reused) — rule state until the host's copy arrives (cutShots: the
// host cuts the same shot from your pose), so the models it hides agree with your screen meanwhile. `view`: another
// player's shot replayed here (multiplayer.js → fun-pistol onShot) — drawn only (c[7] = 1), never in the rules: its
// origin is this client's copy of his model, its length the full reach (the replay doesn't know where it stopped), so
// every client's would differ; the rules take other players' tunnels from the host alone. A replay's pellets (a
// shotgun: onShot per pellet) cut one tube per shot, so they never push the host's out. `game`: when given, a shot that
// crosses no smoke cuts nothing (the ring keeps the tunnels that matter). True when one was cut.
export const LOCAL_CUTS = []; const byAt = (a, b) => a[6] - b[6];
export function smokeLocalCut(x, y, z, dx, dy, dz, len = TUNNEL.reach, now = Date.now(), view = false, game = null) { const n = Math.hypot(dx, dy, dz) || 1, L = Math.min(len, TUNNEL.reach), ex = x + dx / n * L, ey = y + dy / n * L, ez = z + dz / n * L;
  if (view) for (let i = 0; i < LOCAL_CUTS.length; i++) { const q = LOCAL_CUTS[i]; if (q[7] && Math.abs(q[6] - now) < 30 && Math.abs(q[0] - x) + Math.abs(q[1] - y) + Math.abs(q[2] - z) < .01) return false; }   // (the same replayed shot's other pellets)
  if (game && !crosses(game, x, y, z, ex, ey, ez, now)) return false;
  const c = LOCAL_CUTS.length < TUNNEL.max ? LOCAL_CUTS[LOCAL_CUTS.push(new Float64Array(8)) - 1] : LOCAL_CUTS[0];   // (oldest first: the oldest is reused)
  c[0] = x; c[1] = y; c[2] = z; c[3] = ex; c[4] = ey; c[5] = ez; c[6] = now; c[7] = view ? 1 : 0; LOCAL_CUTS.sort(byAt); return true; }
// The tunnels open now, newest first (TUNNEL.max of them: the host's, then your own the host hasn't sent back yet):
// CUT[n·7 …] = ax, ay, az, bx, by, bz, openness. Returns how many (and smokeCutsNow hands them to the view).
const CUT = new Float64Array(TUNNEL.max * 7); let CUT_N = 0, BARE = false;
// Does a shot's line cross smoke? (the clouds as they are, the open tunnels ignored: a spray down its own tunnel keeps it open)
function crosses(game, ax, ay, az, bx, by, bz, now) { BARE = true; try { return smokeDepth(game, ax, ay, az, bx, by, bz, now, 1e-3) > 1e-3; } finally { BARE = false; } }
const hostHas = (H, c) => { for (let i = 0; i < H.length; i++) { const h = H[i]; if (Math.abs(h[6] - c[6]) < 600 && Math.hypot(h[0] - c[0], h[1] - c[1], h[2] - c[2]) < 4) return true; } return false; };
function cutsNow(game, now, view = false) { const H = game.combat?.cuts, L = LOCAL_CUTS; let i = BARE ? -1 : (H?.length || 0) - 1, j = BARE ? -1 : L.length - 1; CUT_N = 0;   // (view: the screen's set — also others' replayed shots)
  while (CUT_N < TUNNEL.max && (i >= 0 || j >= 0)) { let c; if (j < 0 || (i >= 0 && H[i][6] >= L[j][6])) c = H[i--]; else { c = L[j--]; if ((c[7] && !view) || (H && hostHas(H, c))) continue; }
    const w = cutOpen(c, now); if (w <= 0) continue; const o = CUT_N++ * 7; for (let k = 0; k < 6; k++) CUT[o + k] = c[k]; CUT[o + 6] = w; }
  return CUT_N; }
export const SMOKE_CUTS = CUT; export function smokeCutsNow(game, now = hostNow(game), view = true) { return cutsNow(game, now, view); }   // (how many; SMOKE_CUTS holds them — the screen's set unless view is false)
// How much the open tunnels leave of the smoke at a point (1: none there).
function cutFactor(x, y, z) { let f = 1; const R2 = TUNNEL.radius * TUNNEL.radius; for (let n = 0; n < CUT_N; n++) { const o = n * 7, ax = CUT[o], ay = CUT[o + 1], az = CUT[o + 2], ux = CUT[o + 3] - ax, uy = CUT[o + 4] - ay, uz = CUT[o + 5] - az;
    const t = Math.min(1, Math.max(0, ((x - ax) * ux + (y - ay) * uy + (z - az) * uz) / Math.max(ux * ux + uy * uy + uz * uz, 1e-4))), px = ax + ux * t - x, py = ay + uy * t - y, pz = az + uz * t - z, k2 = (px * px + py * py + pz * pz) / R2;
    if (k2 < 1) f *= 1 - CUT[o + 6] * (1 - k2); } return f; }
// Smoke density at a point (0 … 1, the clouds' densities summed, capped).
export const hostNow = game => game?.combat?.clock ?? Date.now();   // the host's clock (stamped each tick; clients keep an offset)
export function smokeDensity(game, x, y, z, now = hostNow(game)) { const N = game.combat?.nades; if (!N?.length) return 0; let d = 0, cuts = -1;
  for (let m = 0; m < N.length; m++) { const s = N[m]; if (s.phase !== 'smoke') continue; const v = smokeVoxels(game, s); let q;
    if (v) { const B = v.box; if (!B || x < B[0] || y < B[1] || z < B[2] || x > B[3] || y > B[4] || z > B[5]) continue; q = voxDensity(prep(s, v, now), x, y, z); if (q > 0) { if (cuts < 0) cuts = cutsNow(game, now); if (cuts) q *= cutFactor(x, y, z); } }
    else { q = ellipsoid(s, x, y, z, now); if (q > 0) q *= 1 - holeOpen(game, s, x, y, z, now); }
    if (q > 0) { d += q; if (d >= 1) return 1; } }
  return d; }
// Units of full-density smoke between two points (3D): ∫ density along the segment — the clouds' densities add, so the
// answer is the same whatever their order or overlap — sampled every ≤ 1.5 units over the part inside each cloud's
// box (nothing outside it). `limit`: stop as soon as it is passed (smokeBlocks only asks whether it is).
export function smokeDepth(game, ax, ay, az, bx, by, bz, now = hostNow(game), limit = Infinity) {
  const N = game.combat?.nades; if (!N?.length) return 0; let depth = 0, cuts = -1; const dx = bx - ax, dy = by - ay, dz = bz - az, L = Math.hypot(dx, dy, dz) || 1;
  for (let m = 0; m < N.length; m++) { const s = N[m]; if (s.phase !== 'smoke') continue; const v = smokeVoxels(game, s);
    if (!v) { depth += ellipsoidDepth(game, s, ax, ay, az, dx, dy, dz, L, now); if (depth > limit) return depth; continue; }
    const B = v.box; if (!B) continue; let t0 = 0, t1 = 1;   // (the segment's part inside the cloud's box: slabs)
    for (let a = 0; a < 3 && t0 < t1; a++) { const o = a === 0 ? ax : a === 1 ? ay : az, d = a === 0 ? dx : a === 1 ? dy : dz; if (Math.abs(d) < 1e-9) { if (o < B[a] || o > B[a + 3]) t1 = -1; continue; } let u0 = (B[a] - o) / d, u1 = (B[a + 3] - o) / d; if (u0 > u1) { const q = u0; u0 = u1; u1 = q; } if (u0 > t0) t0 = u0; if (u1 < t1) t1 = u1; }
    if (t0 >= t1) continue; const Q = prep(s, v, now); if (Q.fade <= 0) continue; if (cuts < 0) cuts = cutsNow(game, now);
    const n = Math.max(1, Math.ceil((t1 - t0) * L / 1.5)), du = (t1 - t0) / n, ds = du * L;
    for (let i = 0; i < n; i++) { const u = t0 + (i + .5) * du, x = ax + dx * u, y = ay + dy * u, z = az + dz * u; let q = voxDensity(Q, x, y, z); if (q <= 0) continue; if (cuts) q *= cutFactor(x, y, z); depth += q * ds; if (depth > limit) return depth; } }
  return depth;
}
// (no map: the ellipsoid's reach ball, then every 1.5 units along the segment)
function ellipsoidDepth(game, s, ax, ay, az, dx, dy, dz, L, now) { const cx = s.x, cy = (s.y || 0) + NADES.smoke.radius * SMOKE.lift, cz = s.z, t = Math.max(0, Math.min(1, ((cx - ax) * dx + (cy - ay) * dy + (cz - az) * dz) / (L * L)));
  if (Math.hypot(ax + dx * t - cx, (ay + dy * t - cy) / SMOKE.vert, az + dz * t - cz) > NADES.smoke.radius) return 0; let depth = 0;
  const n = Math.ceil(L / 1.5); for (let i = 0; i <= n; i++) { const u = i / n, x = ax + dx * u, y = ay + dy * u, z = az + dz * u, q = ellipsoid(s, x, y, z, now); if (q > 0) depth += q * (1 - holeOpen(game, s, x, y, z, now)) * L / n; } return depth; }
// Blocked: less than SMOKE.see of the light gets through (e^(−k·depth) < see, i.e. depth > SMOKE.block).
export const smokeBlocks = (game, ax, ay, az, bx, by, bz, now = hostNow(game)) => smokeDepth(game, ax, ay, az, bx, by, bz, now, SMOKE.block) > SMOKE.block;
// How much light gets through between two points (1: no smoke … 0): e^(−k · depth) — what the screen shows.
export const smokeSeen = (game, ax, ay, az, bx, by, bz, now = hostNow(game)) => Math.exp(-SMOKE.k * smokeDepth(game, ax, ay, az, bx, by, bz, now));
// Is a player (feet at x, fy, z) hidden by smoke from an eye? Only when it hides all of him — head, chest and knees, each
// by smokeBlocks (what the screen draws): a head above a cloud's edge or legs under it are seen. The remote models'
// hiding (lab.js) and the radar's spotting (gd-radar.js) ask this. (BODY: fractions of the hull's height, CS2's hull 72
// units standing, 54 crouched — the points themselves an approximation, not CS2 figures)
export const BODY = [.95, .72, .3], HULL = 72 * HU, HULL_CROUCH = 54 * HU;
// Each line starts SMOKE.near out from the eye, as the screen's march does (from inside a cloud the rules count what is drawn).
export function smokeHides(game, ex, ey, ez, x, fy, z, crouched = false, now = hostNow(game)) { const h = crouched ? HULL_CROUCH : HULL;
  for (let i = 0; i < BODY.length; i++) { const y = fy + BODY[i] * h, dx = x - ex, dy = y - ey, dz = z - ez, L = Math.hypot(dx, dy, dz), f = L > SMOKE.near ? SMOKE.near / L : 0;
    if (!smokeBlocks(game, ex + dx * f, ey + dy * f, ez + dz * f, x, y, z, now)) return false; } return true; }
// Is any smoke up? (a loop: nothing made per call)
export function smokeUp(game) { const N = game?.combat?.nades; if (N) for (let i = 0; i < N.length; i++) if (N[i].phase === 'smoke') return true; return false; }
const smoked = (game, ax, az, bx, bz, y = 8, now = hostNow(game)) => smokeBlocks(game, ax, y, az, bx, y, bz, now);
// Is the line between two points (at chest height) clear of walls and smoke?
export function clearView(game, boxes, ax, az, bx, bz, y = 8, now = hostNow(game)) { return lineOfSight(boxes, ax, az, bx, bz, y) && !smoked(game, ax, az, bx, bz, y, now); }
// Fire and smoke: see INFERNO below. smokedAt: a point a little over a floor inside smoke (the density the screen draws).
// putOut: the whole fire over — 'out' briefly (the extinguish look and sound: g.ext), then gone; nothing re-ignites it.
const smokedAt = (game, x, y, z, now) => smokeDensity(game, x, y + 2, z, now) > .35;
export function putOut(f, now, ext = true) { f.phase = 'out'; f.outAt = now; f.firedAt = now; if (ext) f.ext = 1; }
// ── Fire (v53 FIRE, SPEC ADDENDUM 1): CS2's inferno ──
// THE RULE. A molotov or an incendiary that bursts on a floor starts an inferno: at most INFERNO.max flames, the first
// where it broke, each later one INFERNO.spacing from a flame already burning (picked at random — seeded, so every
// computer grows the same fire), in a random direction — or, as often as INFERNO.velFactor × the grenade's speed when
// it burst (HU/s; less by INFERNO.velDecay each generation, at most 0.8: our reading of the two cvars), within
// INFERNO.angle (inferno_spawn_angle 45°) of the way it was moving — never further than INFERNO.range from the
// first, never closer than half a spacing to another, only onto a floor a step up (INFERNO.up) or a drop down
// (INFERNO.down) from its parent's and only where nothing stands between the two a little over the higher floor (a
// wall, a doorframe, a shut door: CS2's own triangles on a CS2 map, the boxes elsewhere) — so it runs over floors, down
// stairs and slopes and stops at walls. A new flame is tried every gap (INFERNO.first, × INFERNO.mult after each try, at
// most INFERNO.maxGap); a flame only spawns children for INFERNO.perFlame after its own start; a try that fails (a wall,
// too far, too close) is tried again up to TRIES times in its slot (ours), then the slot is lost. Each flame burns
// INFERNO.life from its own start; the whole fire is over when its last flame is (g.fe: the host's end, ms after the
// burst). Measured here on open ground: all 16 flames within 0.6–0.9 s, 105–145 HU from the first (+30 HU half width).
// STATE (host → every client, small): g.bv — the grenade's horizontal velocity when it burst (units/s, 1 decimal: the
// spread's lean) — g.xm, a 16-bit mask of the flames put out (by smoke) — and g.mv, the open / broken doors and panes
// within its reach when it burst (fireStamp: usually ''). The flames themselves are never sent: every computer works them
// out from the same map, spot, g.id + the spot (the seed: a pause doesn't change it), g.bv and g.mv (infernoFlames, cached).
// SMOKE (CS2): a smoke grenade flying into burning flames goes off there and then; a smoke's volume (smokeDensity, the
// same the screen draws) puts out every flame it covers — each on its own, the rest burn on — and a flame due to start
// inside smoke, or whose parent is already out, never lights (fire can't spread into smoke). A molotov that breaks
// inside smoke fizzles. Once every flame is out the fire is 'out' (g.ext: put out, for its sound and look).
// DAMAGE: a hit every FIRE.hit ms to everyone whose body box (CS2's 32-unit-wide hull) overlaps a lit flame's box
// (INFERNO.half each side, INFERNO.height tall), ramping 1 → FIRE.ramp per hit (40 a second: weapons.vdata m_nDamage 40),
// through kevlar by the grenade's own m_flArmorRatio (molotov 1.8, incendiary 1.475 — weapons.vdata; half of it reaches
// the body, as every gun's `ap`). The thrower burns in his own fire; team mates by the existing friendly-fire rule.
// SOURCES. weapons.vdata (the user's install, scripts/weapons.vdata): m_nDamage 40, m_flArmorRatio 1.8 / 1.475. The
// particle files (particles/inferno_fx, decompiled): molotov_groundfire.vpcf's preview control point 3 = [12, 60, 80]
// (the flame's 60 width and 80 height the inferno passes to the effect), fire_core.vsnap's radius 150 (the range),
// molotov_groundfire_main_center's ContinuousEmitter 7.0 s (the burn). NOT IN THE INSTALL: the spread's own numbers are
// server convars compiled into CS2's server binary (the Mac depot has only the .vpk files) — inferno_max_flames 16,
// inferno_flame_spacing 42, inferno_max_range 150, inferno_flame_lifetime 7, inferno_initial_spawn_interval 0.02,
// inferno_child_spawn_interval_multiplier 1.1, inferno_max_child_spawn_interval 0.5, inferno_per_flame_spawn_duration 3,
// inferno_surface_offset 20, inferno_velocity_factor 0.003, inferno_velocity_decay_factor 0.2, inferno_spawn_angle 45 are CS:GO's published
// defaults, which CS2 kept as far as public cvar lists show: used here, unverified from files. INFERNO.down (32 HU: a 37° stair over one spacing, short of a
// 39 HU crate's side — a fire on a crate stays on it), TRIES, the
// half-spacing minimum gap and the damage ramp are ours.
export const INFERNO = { max: 16, spacing: 42 * HU, range: 150 * HU, life: 7000, first: 20, mult: 1.1, maxGap: 500, perFlame: 3000, half: 30 * HU, height: 80 * HU, up: 20 * HU, down: 32 * HU, velFactor: .003, velDecay: .2, angle: 45 * Math.PI / 180, body: 16 * HU };
export const FIRE = { hit: 200, ramp: 8, rest: 600, lift: .6, fade: 450, grow: 300 };   // (fade / grow: a flame's last / first ms on screen)
// A flame: [x, z, y (its floor), start (ms after the burst), end, parent (−1: the first), generation, its index].
export const FL_X = 0, FL_Z = 1, FL_Y = 2, FL_T = 3, FL_END = 4, FL_PARENT = 5, FL_I = 7;
// (FIRE final, review R1: the seed is the fire's id and where it burst — never g.at, which a pause moves on (holdNades):
// a fire mid-spread through a pause, or a client computing after one, grew a different fire with a stale g.fe)
const TRIES = 3, fireCache = new Map(), seedOf = (g, x, z) => { const s = String(g?.id ?? '') + ':' + num(x).toFixed(2) + ',' + num(z).toFixed(2); let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
// (FIRE final, review R2: the doors and panes a fire spreads round are those of the moment it burst — the host stamps the
// open / broken ones within its reach into g.mv (as a smoke's s.mv: 'mover:role' sorted), every later spread — a client's,
// a late joiner's, a cache miss — reads that stamp, not the doors as they are now; without a stamp (an older state, tests,
// the warm-up): the doors as they are)
const FMV = [];
export function fireStamp(boxes, x, z, y = 0) { const M = boxes?.movers; if (!M?.length) return ''; const R = INFERNO.range + INFERNO.spacing + INFERNO.half, y0 = y - INFERNO.down * 4 - INFERNO.height, y1 = y + INFERNO.up * 4 + INFERNO.height; FMV.length = 0;
  for (const b of M) if (b.off && b.maxX > x - R && b.minX < x + R && b.maxZ > z - R && b.minZ < z + R && b.y1 > y0 && b.y0 < y1) FMV.push(b.mover + ':' + b.role);
  return FMV.sort().join('|'); }
const rng32 = s => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };   // (mulberry32: the same numbers on every computer)
// The flames of fire `g` (or, without g, of a fire at x, z, y with no seed or lean: tests, the warm-up) on these boxes.
// Cached per fire; allocation only when a fire is new.
export function infernoFlames(boxes, x, z, y = 0, g = null) {
  const bvx = num(g?.bv?.[0]), bvz = num(g?.bv?.[1]), seed = g ? seedOf(g, x, z) : 1, mv = typeof g?.mv === 'string' ? g.mv : null;
  const k = x.toFixed(2) + ',' + z.toFixed(2) + ',' + y.toFixed(2) + ',' + seed + ',' + bvx + ',' + bvz + ',' + (boxes?.length || 0) + (boxes?.nadeMesh ? 'm' : '') + (mv === null ? '' : '|' + mv); const hit = fireCache.get(k); if (hit) return hit;
  boxes ||= NONE; const M = boxes.nadeMesh, I = INFERNO, reach = I.range + I.spacing, WT = boxes.water || null;
  const stamp = mv === null ? null : new Set(mv ? mv.split('|') : NONE), off = stamp ? b => b.mover != null ? stamp.has(b.mover + ':' + b.role) : !!b.off : b => !!b.off;   // (g.mv: the doors as they were at the burst — once per new fire)
  const doors = M ? (boxes.movers || NONE).filter(b => !off(b) && b.mat !== 'glass' && b.maxX > x - reach && b.minX < x + reach && b.maxZ > z - reach && b.minZ < z + reach) : NONE;   // (the shut doors and whole crates within its reach: once)
  // The floor under (px, pz) near height ref: the highest top a step up or a drop down from it (the built maps' ground: 0).
  const floorNear = M ? (px, pz, ref) => { const a = ref + I.up, w = meshFirst(M, px, a, pz, px, ref - I.down, pz); let top = w <= 1 ? a - (I.up + I.down) * w : -Infinity;
      for (const b of doors) if (px > b.minX && px < b.maxX && pz > b.minZ && pz < b.maxZ && b.y1 <= ref + I.up && b.y1 >= ref - I.down && b.y1 > top) top = b.y1; return top; }
    : (px, pz, ref) => { let top = -Infinity; for (const b of boxesNear(boxes, px, pz, px, pz, FA)) if (!off(b) && px > b.minX && px < b.maxX && pz > b.minZ && pz < b.maxZ && b.y1 <= ref + I.up && b.y1 >= ref - I.down && b.y1 > top) top = b.y1;
      if (top === -Infinity && 0 <= ref + I.up && 0 >= ref - I.down) top = 0; return top; };
  // Nothing between two flames a little over the higher floor (a step up: nothing over the lower one either); on the
  // built maps a box standing on the way (a wall, a crate) — sampled along it.
  const linked = M ? (ax, az, ay, bx, bz, by) => { const h = Math.max(ay, by) + FIRE.lift; return meshFirst(M, ax, h, az, bx, h, bz) > 1 && moverFirst(doors, ax, h, az, bx, h, bz, false) > 1 && (ay >= by || meshFirst(M, ax, ay + FIRE.lift, az, ax, h, az) > 1); }
    : (ax, az, ay, bx, bz, by) => { const h = Math.max(ay, by) + FIRE.lift; for (let s = 1; s <= 6; s++) { const px = ax + (bx - ax) * s / 6, pz = az + (bz - az) * s / 6; for (const b of boxesNear(boxes, px - .3, pz - .3, px + .3, pz + .3, FB)) if (!off(b) && px > b.minX - .3 && px < b.maxX + .3 && pz > b.minZ - .3 && pz < b.maxZ + .3 && b.y0 < h && b.y1 > h) return false; } return true; };
  const rnd = rng32(seed), out = []; let sy = floorNear(x, z, y + .5); if (!Number.isFinite(sy)) sy = y;
  out.push([+x.toFixed(2), +z.toFixed(2), +sy.toFixed(2), 0, I.life, -1, 0, 0]);
  const sp = Math.hypot(bvx, bvz) / HU, lx = sp > 1e-6 ? bvx / (sp * HU) : 0, lz = sp > 1e-6 ? bvz / (sp * HU) : 0, minGap = I.spacing * .5;
  for (let t = 0, gap = I.first; out.length < I.max; ) {
    t += gap; gap = Math.min(I.maxGap, gap * I.mult);
    let live = 0; for (const f of out) if (t - f[FL_T] <= I.perFlame) live++; if (!live) break;
    for (let tryN = 0; tryN < TRIES; tryN++) {   // (a slot: up to TRIES picks — ours; a slot that finds no room is lost)
      let pick = Math.floor(rnd() * live), p = null; for (const f of out) if (t - f[FL_T] <= I.perFlame && pick-- === 0) { p = f; break; }
      const lean = Math.min(.8, I.velFactor * sp * Math.pow(1 - I.velDecay, p[6])), fwd = rnd() < lean, a = fwd ? Math.atan2(lz, lx) + (rnd() * 2 - 1) * I.angle : rnd() * Math.PI * 2, dx = Math.cos(a), dz = Math.sin(a);   // (leaning: within inferno_spawn_angle of its way, that often)
      const cx = p[FL_X] + dx * I.spacing, cz = p[FL_Z] + dz * I.spacing; if (Math.hypot(cx - x, cz - z) > I.range) continue;
      const cy = floorNear(cx, cz, p[FL_Y]); if (!Number.isFinite(cy)) continue;
      if (WT && onWater(WT, cx, cy, cz)) continue;   // (b15 water: no flame on water — CS2's inferno never lights on a water surface; the slot looks elsewhere)
      let near = false; for (const f of out) if (Math.hypot(f[FL_X] - cx, f[FL_Z] - cz) < minGap && Math.abs(f[FL_Y] - cy) < I.height) { near = true; break; } if (near) continue;
      if (!linked(p[FL_X], p[FL_Z], p[FL_Y], cx, cz, cy)) continue;
      out.push([+cx.toFixed(2), +cz.toFixed(2), +cy.toFixed(2), Math.round(t), Math.round(t) + I.life, p[FL_I], p[6] + 1, out.length]); break; } }
  if (fireCache.size > 64) fireCache.delete(fireCache.keys().next().value); fireCache.set(k, out); return out; }
export const clearFireCache = () => fireCache.clear();   // (tests: the next call works every flame out afresh)
// The flames of a fire in the state (its own seed and lean): what the host burns and every client draws.
export const fireCells = (boxes, x, z, y = 0, g = null) => infernoFlames(boxes, x, z, y, g);
// When the fire is over (ms after the burst): its last flame's end.
export const fireEnd = flames => { let e = 0; for (const f of flames) if (f[FL_END] > e) e = f[FL_END]; return e; };
// A map's first fire, ahead of time (at map load, beside warmSmoke: one spread at a spawn) — so the match's first
// molotov does not pay the cold cost on the frame it lands.
export function warmFire(boxes, x, z, y = 0) { if (boxes && Number.isFinite(x + z + y)) infernoFlames(boxes, x, z, y, { id: '~warm', at: 0, bv: [3, 1] }); }
// Is flame i of fire g burning at `now` (host clock)? Started, not over, not put out.
export const cellEnd = c => c[FL_END];
export const flameOut = (g, i) => ((+g?.xm || 0) >>> i & 1) === 1;
export const cellLit = (g, c, now) => { const t = now - (g.firedAt || now); return t >= c[FL_T] && t < c[FL_END] && !flameOut(g, c[FL_I]); };
// Someone at (x, z), feet at y, in the flames? Their body box (INFERNO.body each side, a standing player's height) over a
// lit flame's box (INFERNO.half each side, INFERNO.height from its floor). Without g: any flame, as it stands.
export function inFire(cells, x, z, y = null, g = null, now = 0) { const r = INFERNO.half + INFERNO.body;
  for (let i = 0; i < cells.length; i++) { const c = cells[i]; if (Math.abs(c[FL_X] - x) >= r || Math.abs(c[FL_Z] - z) >= r) continue; if (y !== null && (y > c[FL_Y] + INFERNO.height || y < c[FL_Y] - 72 * HU)) continue;
    if (!g || cellLit(g, c, now)) return true; } return false; }
// Host: a smoke's volume over the flames of fire g at `now` — each flame it covers goes out, a flame due within the next
// LOOK ms inside smoke or under a parent already out never lights. Returns true when the mask changed.
const LOOK = 300;
function smotherFlames(game, g, flames, now) { const t = now - (g.firedAt || now); let m = +g.xm || 0; const m0 = m;
  for (let i = 0; i < flames.length; i++) { if ((m >>> i) & 1) continue; const f = flames[i]; if (f[FL_T] > t + LOOK || t >= f[FL_END]) continue;
    if (smokedAt(game, f[FL_X], f[FL_Y], f[FL_Z], now)) m |= 1 << i; }
  g.xm = orphans(flames, m, t); return g.xm !== m0; }
// Flames not started yet whose parent is out never light (parents come before their children in the list): the mask with them.
function orphans(flames, m, t) { for (let i = 1; i < flames.length; i++) { const p = flames[i][FL_PARENT]; if (!((m >>> i) & 1) && flames[i][FL_T] > t && p >= 0 && (m >>> p) & 1) m |= 1 << i; } return m >>> 0; }
// Host: are all of fire g's flames over or out?
function allOut(g, flames, now) { const t = now - (g.firedAt || now); for (let i = 0; i < flames.length; i++) if (!flameOut(g, i) && t < flames[i][FL_END]) return false; return true; }
// Is (x, y, z) inside a lit flame's box of any fire? (a smoke grenade flying into the fire goes off there)
function inFlames(game, boxes, x, y, z, now) { for (const f of game.combat?.nades || NONE) { if (f.phase !== 'fire' || Math.hypot(f.x - x, f.z - z) > INFERNO.range + INFERNO.half * 2) continue; const F = infernoFlames(boxes, f.x, f.z, f.y, f);
    for (let i = 0; i < F.length; i++) { const c = F[i]; if (Math.abs(c[FL_X] - x) < INFERNO.half && Math.abs(c[FL_Z] - z) < INFERNO.half && y >= c[FL_Y] - R && y <= c[FL_Y] + INFERNO.height && cellLit(f, c, now)) return true; } } return false; }
// The fire areas now, for bots and the radar: each burning fire's lit flames' boxes into `out` as [x, z, y, half]
// (reused arrays; returns how many). Allocation-free once out has grown.
export function fireAreas(game, boxes, now, out) { let n = 0; for (const f of game?.combat?.nades || NONE) { if (f.phase !== 'fire') continue; const F = infernoFlames(boxes, f.x, f.z, f.y, f);
    for (let i = 0; i < F.length; i++) { if (!cellLit(f, F[i], now)) continue; const o = out[n] ??= [0, 0, 0, 0]; o[0] = F[i][FL_X]; o[1] = F[i][FL_Z]; o[2] = F[i][FL_Y]; o[3] = INFERNO.half; n++; } } return n; }
// One host tick: move, bounce, set off, burn, clean up. Returns true when anything changed.
export function nadesTick(game, players, dt, now, { boxes = [], bounds = null } = {}, onBlast = null, onGlass = null) {   // onBlast(x, y, z, radius, dmg): an HE went off there (arena-logic.js: doors and breakables take it)
  const C = game.combat; if (C) C.clock = now; if (C && players?.length) cutShots(game, players, now);   // (the players' new shots through a smoke cut its tunnels on the host — counted every tick, smoke or not)
  if (!C?.nades?.length) return false; let changed = false; const bodies = C.nades.some(g => g.phase === 'air') ? people(game, players) : null;   // (the living, for grenades in flight to bounce off)
  let fireUp = false; for (const f of C.nades) if (f.phase === 'fire') { fireUp = true; break; }   // (v53 FIRE: a smoke flying into burning flames goes off there — inFlames)
  for (const g of C.nades) {
    const N = NADES[g.kind]; if (!N) { g.phase = 'gone'; continue; }
    if (g.phase === 'air') {
      // v53: its own 64 Hz clock (top of this file) — every whole 1/64 s step due by now (since its throw, g.at; a pause
      // moves g.at on: holdNades), each checked for going off on its own step; the part of a step left waits (g.acc:
      // also how far into the next step the host's state is, for the clients' copies). dt (this tick's length) is not
      // used for the flight any more: a 15 ms tick and a 100 ms one fly the same steps.
      if (!Number.isFinite(g.n)) g.n = Math.max(0, Math.floor((now - g.at) / NADE_MS + 1e-6) - 1);   // (a grenade with no clock of its own — an older state, a hand-made one: it is where it is now, one step due)
      const due = Math.min(g.n + NADE_MAX_STEPS, Math.floor((now - g.at) / NADE_MS + 1e-6)); let hitFloor = false, off = false;
      while ((g.n || 0) < due) { hitFloor = nadeStep(g, boxes, bounds, bodies); traceStep(g); if (g.void || g.bad) break; if (goesOff(g, hitFloor, g.n * NADE_MS) || (fireUp && g.kind === 'smoke' && inFlames(game, boxes, g.x, g.y, g.z, g.at + g.n * NADE_MS))) { off = true; break; } }
      g.n ||= 0; g.acc = Math.max(0, (now - g.at) / 1000 - g.n * NADE_DT); changed = true; const age = g.n * NADE_MS;
      if (g.glass?.length) { for (const id of g.glass) onGlass?.(id); g.glass = null; }   // (panes it broke on the way: broken for everyone)
      // Out of the world (a lob over an outer wall falls past CS2's lowest surface: a deliberate removal, logged — or,
      // with a surface over it, a fall through a gap in the map file: voidWhy), or gone wrong (numbers not finite; in
      // the air past any fuse): removed at once.
      if (g.void || g.bad || age > AIR_MAX) { logNade(game, g, g.void ? voidWhy(boxes, g) : g.bad ? 'not finite' : 'too long in the air', now); g.phase = 'gone'; continue; }
      if (!off) continue;
      if (isFire(g.kind)) g.bv = [Math.round(g.vx * 10) / 10, Math.round(g.vz * 10) / 10];   // (v53 FIRE: its lean when it burst — the inferno's spread, every computer's)
      g.phase = { he: 'boom', flash: 'pop', smoke: 'smoke', decoy: 'decoy', molotov: 'fire', incendiary: 'fire' }[g.kind]; g.firedAt = g.at + age; g.vx = g.vy = g.vz = 0;   // (firedAt: the step it went off on, not the tick that saw it)
      if (isFire(g.kind) || g.kind === 'smoke') { const fy = groundUnder(boxes, g.x, g.z, g.y);   // (the surface it lies on: CS2's triangles on a CS2 map — beside a wall, on a roof or a stair as they are)
        if (fy === null && !isFire(g.kind)) { logNade(game, g, 'out of the world', now); g.phase = 'gone'; continue; }   // (no surface under it at all: out of the world)
        if (isFire(g.kind) && boxes.water && onWater(boxes.water, g.x, g.y, g.z)) { if (fy !== null && fy <= g.y) g.y = fy; }   // (b15 water: under a surface it is never an air burst — Ancient's pools have no bed in the export: it fizzles below)
        else if (isFire(g.kind) && (fy === null || (!(hitFloor && lastNy >= FIRE_SLOPE_NY) && g.y - fy > N.airburst))) { g.phase = 'out'; g.airburst = true; }   // timed out high in the air (or over nothing at all): it bursts there, no fire (CS2)
        else g.y = fy; }
      if (g.phase === 'smoke') smokeVoxels(game, g);   // its cells now, once, where it lies (every sightline after reads them)
      if (isFire(g.kind) && g.phase === 'fire' && boxes.water && onWater(boxes.water, g.x, g.y, g.z)) { putOut(g, now); g.wf = 1; logNade(game, g, 'fizzled in water', now); }   // (b15 water: a fire grenade bursting in water fizzles — no fire, CS2's Molotov.Extinguish and a splash: arena-nades-view.js)
      if (isFire(g.kind) && g.phase === 'fire') { g.xm = 0; g.mv = fireStamp(boxes, g.x, g.z, g.y); g.fe = fireEnd(infernoFlames(boxes, g.x, g.z, g.y, g)); if (smokedAt(game, g.x, g.y, g.z, now)) putOut(g, now); }   // (its end: the last flame's; into smoke: it fizzles)
      if (g.kind === 'smoke') for (const f of C.nades) { if (f.phase !== 'fire') continue; const F = infernoFlames(boxes, f.x, f.z, f.y, f); let m = +f.xm || 0;   // popping in the flames: those round it out at once (then its volume reaches the rest)
        for (let i = 0; i < F.length; i++) if (Math.hypot(F[i][FL_X] - g.x, F[i][FL_Z] - g.z) < NADES.smoke.radius * .35 && Math.abs(F[i][FL_Y] - g.y) < 6) m |= 1 << i; f.xm = orphans(F, m, now - (f.firedAt || now)); if (allOut(f, F, now)) putOut(f, now); }   // popping in the flames: out at once (then its volume reaches the rest)
      if (g.kind === 'he') for (const s of C.nades) { const h = s.phase === 'smoke' && blastHole(game, s, g.x, g.y, g.z, now); if (h) s.holes = [...(s.holes || []), h].slice(-3); }   // a blast clears the smoke round it for a moment
      if (g.kind === 'he') onBlast?.(g.x, g.y, g.z, N.radius, N.dmg);
      if (g.kind === 'he') for (const t of people(game, players)) { const base = heDamage(boxes, g.x, g.y + HU, g.z, t); if (base > 0) applyHit(game, g.by, t.name, { id: 'he', name: N.name, ap: N.ap, hxr: [t.x - g.x, t.z - g.z] /* (v53 FEEDBACK: where it came from — the victim's damage indicator, combat-logic.js hitMarks hxr) */ }, 'chest', Math.hypot(t.x - g.x, t.z - g.z), 1, now, base); }   // (kevlar: applyHit takes `ap` of it through, as a gun's)
      // Flashbang: everyone's own white-out is worked out where they look (arena-nades-view.js); bots here, as the same
      // model at their real eye (their feet + EYE, where they face; everyone's: a crouched player's eye is lower) — blind (can't shoot) for flashBlind's blindMs
      // (the hold and half the fade, CS:GO's m_blindUntilTime); never shortened by a weaker flash. Statistics: enemies whited out 1.96 s or more (dur).
      if (g.kind === 'flash') { const tm = game.combat.d?.teams || {}, mine = tm[key(g.by)], rec = recording(game) && mine;
        for (const t of people(game, players)) { const dir = Math.cos(t.pitch), B = flashBlind(boxes, g.x, g.y, g.z, t.x, t.y + t.e, t.z, -Math.sin(t.yaw) * dir, Math.sin(t.pitch), -Math.cos(t.yaw) * dir, game, FBO), ms = B.dur; if (B.s <= 0) continue;
          if (t.bot) t.bot.blindUntil = Math.max(t.bot.blindUntil || 0, now + B.blindMs);
          if (rec && tm[key(t.name)] && tm[key(t.name)] !== mine && ms >= 1960) { const st = statOf(game, g.cb || g.by); st.flashed++; st.blindMs += Math.round(ms); } } }
    } else if (g.phase === 'fire') {
      // Burning (INFERNO above): a hit every FIRE.hit ms to everyone in lit flames, 1 damage the first hit, one more each
      // hit up to FIRE.ramp (then 40 a second — weapons.vdata m_nDamage 40; the ramp from 1 and the 200 ms beat are ours,
      // an approximation of CS2's build-up — the damage code is in the server binary); out of the flames a moment and it
      // starts again at 1. Through kevlar by the grenade's m_flArmorRatio (FIRE_AP: half of it reaches the body; the
      // vest wears down by half of what it stops, as a gun's hit — weapons-data.js hitDamage). Two fires overlapping both
      // burn. A smoke's volume puts out the flames it covers (smotherFlames); every flame out: the fire is out. The hits
      // keep their own 200 ms beat on the host's clock whatever its tick; after a stall it starts again from now.
      if (now - (g.burnAt || 0) >= FIRE.hit) { g.burnAt = g.burnAt && now - g.burnAt < 2 * FIRE.hit ? g.burnAt + FIRE.hit : now; const cells = infernoFlames(boxes, g.x, g.z, g.y, g), heat = g.heat ??= {};
        if (C.nades.some(s => s.phase === 'smoke') && smotherFlames(game, g, cells, now)) changed = true;
        if (allOut(g, cells, now) && now - g.firedAt < (g.fe ?? NADES.molotov.lasts) - FIRE.hit) { putOut(g, now); changed = true; continue; }   // (put out — not simply burnt out)
        for (const t of people(game, players)) { const k = key(t.name); if (!inFire(cells, t.x, t.z, t.y, g, now)) continue;
          const h = heat[k], n = h && now - h.at < FIRE.rest ? Math.min(FIRE.ramp, h.n + 1) : 1; heat[k] = { n, at: now };
          const arm = C.armor?.[k] || null, ar = hitDamage(FIRE_WPN[g.kind] || FIRE_WPN.molotov, 'chest', 0, 1, arm, n); if (arm && ar.armor) { arm.kevlar = Math.max(0, arm.kevlar - ar.armor); if (!arm.kevlar) arm.helmet = false; }   // (kevlar: the generic hit group is covered)
          const r = hurt(game, g.cb || g.by, t.name, { id: g.kind, name: N.name }, ar.hp, 'legs', now); changed = true;
          if (r?.dmg > 0) { const b = (C.burns ??= {})[k] ??= { d: 0, f: 1, at: 0 }; b.d = (b.d + r.dmg) % 1e9; b.f = FIRE_FLINCH[g.kind] ?? 1; b.at = now; } } }   // (each body's running burn total, sent with its HP: a client tags a drop by it — burnTag)
    } else if (g.phase === 'decoy' && now - g.firedAt >= DECOY.lasts) {
      // The decoy's end: a small pop (ours: up to DECOY.dmg HP within DECOY.radius, through the air only).
      g.phase = 'fizz'; g.firedAt = now; changed = true;
      for (const t of people(game, players)) { const cy = t.y + 5 * t.h / BODY_H, d = Math.hypot(t.x - g.x, t.z - g.z, cy - g.y); if (d > DECOY.radius || !blastClear(boxes, g.x, g.y + HU, g.z, t.x, cy, t.z)) continue; /* (the chest, lower when crouched: as the HE's) */ const dmg = Math.round(DECOY.dmg * (1 - d / DECOY.radius)); if (dmg > 0) hurt(game, g.cb || g.by, t.name, { id: 'decoy', name: N.name }, dmg, 'chest', now); }
    }
  }
  const n = C.nades.length;
  C.nades = C.nades.filter(g => g.phase === 'air' || now - g.firedAt < ({ boom: 1200, pop: 1200, smoke: NADES.smoke.lasts, fire: g.fe ?? NADES.molotov.lasts, out: 900, decoy: DECOY.lasts + 1000, fizz: DECOY.pop }[g.phase] || 0));
  if (C.nades.length !== n) for (const id of TRACE.keys()) if (!C.nades.some(g => g.id === id)) TRACE.delete(id);
  return changed || C.nades.length !== n;
}
const AIR_MAX = 20000;   // ms: no grenade is in the air longer (HE / flash 1.5 s, fire 2 s, smoke / decoy 12 s at most) — past it, a bug
// The surface under a grenade at (x, y, z): on a CS2 map the first of CS2's triangles straight down from its middle (a
// stair, a ledge, a roof, the floor beside a wall — as they are, not the players' 16-unit columns, which put most of
// them at the map's bottom), or a shut door's / whole crate's top under it; null when there is nothing under it at all
// (out of the world). Elsewhere: the highest box top under it (the ground: 0).
function groundUnder(boxes, x, z, y) {
  const M = boxes.nadeMesh;
  if (M) { const lo = (M.minY ?? 0) - VOID_DEPTH, w = meshFirst(M, x, y, z, x, lo, z); let top = w <= 1 ? y + (lo - y) * w : -Infinity;
    for (const b of boxes.movers || NONE) if (!b.off && x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ && b.y1 <= y + R && b.y1 > top) top = b.y1;
    return top === -Infinity ? null : top; }
  let g = 0; for (const b of boxesNear(boxes, x, z, x, z, GU)) if (x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ && b.y1 <= y + 1 && b.y1 > g) g = b.y1; return g; }
// What blocks a blast, light or a body check between a and b: on a CS2 map its triangles that stop sight (not grenade
// clips, fences, grates or glass) and the doors and breakables while shut / whole (by their boxes; `glass`: whether a
// pane counts — light passes it, an HE's blast does not); elsewhere the map's boxes. Fractions along a→b (1: clear).
function moverFirst(movers, ax, ay, az, bx, by, bz, glass = true, pad = 0) { let best = Infinity; const dx = bx - ax, dy = by - ay, dz = bz - az;   // (pad: each box grown by that — a ball's radius: where it first touches)
  for (const b of movers || NONE) { if (b.off || (!glass && b.mat === 'glass')) continue; const t = slabT(b.minX - pad, b.y0 - pad, b.minZ - pad, b.maxX + pad, b.y1 + pad, b.maxZ + pad, ax, ay, az, dx, dy, dz); if (t < best) best = t; } return best; }
const SB = [];
function boxFirst(boxes, ax, ay, az, bx, by, bz) { let best = Infinity; const dx = bx - ax, dy = by - ay, dz = bz - az;
  for (const b of boxesAlong(boxes.bullets || boxes, ax, az, bx, bz, 0, SB)) { if (b.off) continue; const t = slabT(b.minX, b.y0, b.minZ, b.maxX, b.y1, b.maxZ, ax, ay, az, dx, dy, dz); if (t < best) best = t; } return best; }
// Where the segment p + t·d (t 0…1) enters the box (0 when it starts inside; Infinity: misses it).
function slabT(x0, y0, z0, x1, y1, z1, px, py, pz, dx, dy, dz) { let t0 = 0, t1 = 1;
  if (Math.abs(dx) < 1e-12) { if (px <= x0 || px >= x1) return Infinity; } else { let u = (x0 - px) / dx, v = (x1 - px) / dx; if (u > v) { const s = u; u = v; v = s; } if (u > t0) t0 = u; if (v < t1) t1 = v; if (t0 >= t1) return Infinity; }
  if (Math.abs(dy) < 1e-12) { if (py <= y0 || py >= y1) return Infinity; } else { let u = (y0 - py) / dy, v = (y1 - py) / dy; if (u > v) { const s = u; u = v; v = s; } if (u > t0) t0 = u; if (v < t1) t1 = v; if (t0 >= t1) return Infinity; }
  if (Math.abs(dz) < 1e-12) { if (pz <= z0 || pz >= z1) return Infinity; } else { let u = (z0 - pz) / dz, v = (z1 - pz) / dz; if (u > v) { const s = u; u = v; v = s; } if (u > t0) t0 = u; if (v < t1) t1 = v; if (t0 >= t1) return Infinity; }
  return t0 < 1 && t1 > 0 ? t0 : Infinity; }
// Clear between a and b for a blast (HE, the decoy's pop)? Real geometry only: never a player-collision column, never
// through a floor; a pane that survived the blast blocks it too.
function blastClear(boxes, ax, ay, az, bx, by, bz) { const M = boxes.nadeMesh; return M ? meshFirst(M, ax, ay, az, bx, by, bz, true) > 1 && moverFirst(boxes.movers, ax, ay, az, bx, by, bz, true) > 1 : segmentClear(boxes, ax, ay, az, bx, by, bz); }
// An HE's damage to a body `t` (feet t.y, facing t.yaw), before armor — CS:GO's RadiusDamage, kept by CS2 as far as we
// know: dmg × a Gaussian of the distance from the blast to the body's middle (σ = range / 3: ~1 % at the range, 67 % at
// 0.3 of it) × how much of the body the blast sees (CS:GO's GetAmountOfEntityVisible: chest 40 %, head 20 %, feet 20 %,
// each side 10 % — a side 16 units off the middle), through real geometry only (blastClear: no leaking through a floor).
function heDamage(boxes, x, y, z, t) {
  const H = t.h ?? BODY_H, N = NADES.he, cy = t.y + 5 * H / BODY_H, d = Math.hypot(t.x - x, cy - y, t.z - z); if (d > N.radius) return 0; const s = N.radius / 3, rx = Math.cos(t.yaw || 0) * 16 * HU, rz = -Math.sin(t.yaw || 0) * 16 * HU;   // (H: the body's hull — chest and head lower when it crouches; the chest at 5 units of a standing 72 HU hull, the head 1 HU under its top: ours)
  const seen = (blastClear(boxes, x, y, z, t.x, cy, t.z) ? .4 : 0) + (blastClear(boxes, x, y, z, t.x, t.y + H - HU, t.z) ? .2 : 0) + (blastClear(boxes, x, y, z, t.x, t.y + .15, t.z) ? .2 : 0) + (blastClear(boxes, x, y, z, t.x + rx, cy, t.z + rz) ? .1 : 0) + (blastClear(boxes, x, y, z, t.x - rx, cy, t.z - rz) ? .1 : 0);
  return seen > 0 ? Math.round(N.dmg * Math.exp(-d * d / (2 * s * s)) * seen) : 0; }
// How blinded a viewer is by a flash at (fx, fy, fz): 0…1 (1 = fully white), from distance, how much of the flash
// reaches their eye and how directly they look at it. dirX/Y/Z: where the viewer looks.
// How much reaches the eye is CS's PercentageOfFlashForPlayer: seen straight (no wall — CS2's own surfaces that stop
// sight on a CS2 map, so its light passes grenade clips, fences and glass; a shut door or a whole crate by its box; no
// dense smoke in between; never a player's movement box): all of it. Otherwise the light off three points — 50 units
// up from the flash (up as the eye sees it) and 75 units to either side 10 up — a sixth each that gets back to the eye
// from where its own way out stopped (a flash popped against a ceiling or a wall still lights round the corner). Bots
// alike: CS's straight-or-nothing is for entities that are no player (hostages); its bots are players. Then by where the eye looks, as CS's RadiusFlash: within about 53° of it all, to 73°
// 70 %, to 101° 40 %, behind 20 % (flashAmount: the overall measure; flashBlind splits it into how long and how white).
const FLASH_UP = 50 * HU, FLASH_SIDE = 75 * HU, FLASH_SIDE_UP = 10 * HU, LIGHT_BACK = .05;
// How far along a→b the flash's light gets (0…1; 1: all the way).
function lightTo(boxes, game, ax, ay, az, bx, by, bz) {
  const M = boxes.nadeMesh; let w = M ? Math.min(meshFirst(M, ax, ay, az, bx, by, bz, true), moverFirst(boxes.movers, ax, ay, az, bx, by, bz, false)) : boxFirst(boxes, ax, ay, az, bx, by, bz);
  w = Math.min(1, w); if (game && w > 0 && smokeBlocks(game, ax, ay, az, ax + (bx - ax) * w, ay + (by - ay) * w, az + (bz - az) * w)) return 0; return w; }
function flashReach(boxes, game, fx, fy, fz, x, y, z) {
  if (lightTo(boxes, game, fx, fy, fz, x, y, z) >= 1) return 1;
  let ex = x - fx, ey = y - fy, ez = z - fz; const l = Math.hypot(ex, ey, ez) || 1; ex /= l; ey /= l; ez /= l;
  let rx = -ez, rz = ex; const rl = Math.hypot(rx, rz) || 1; rx /= rl; rz /= rl; const ux = -ey * rz, uy = rz * ex - rx * ez, uz = ey * rx;   // (right: level, across the view; up: right × the way to the eye — upward; it pointed down before)
  let got = 0;
  for (let k = 0; k < 3; k++) { const px = k === 0 ? fx + ux * FLASH_UP : fx + (k === 1 ? rx : -rx) * FLASH_SIDE, py = k === 0 ? fy + uy * FLASH_UP : fy + FLASH_SIDE_UP, pz = k === 0 ? fz + uz * FLASH_UP : fz + (k === 1 ? rz : -rz) * FLASH_SIDE;
    const L = Math.hypot(px - fx, py - fy, pz - fz) || 1, w = Math.max(0, lightTo(boxes, game, fx, fy, fz, px, py, pz) - LIGHT_BACK / L);   // (where it stopped, a little back on the flash's side: Source's trace end)
    if (w > 0 && lightTo(boxes, game, fx + (px - fx) * w, fy + (py - fy) * w, fz + (pz - fz) * w, x, y, z) >= 1) got += 1 / 6; }
  return got;
}
// Fall-off with distance, 0…1: 1 − (d / radius)^FLASH.fall out to the flash's 2000 units (ours — a calibration figure:
// CS:GO's RadiusFlash is linear over its radius, CS2's own curve is in the server binary; to be measured against CS2 at
// 250 / 500 / 1000 / 1500 HU). No boost close by: that one (×1.15 under 25 units) kept a flash at full strength far too
// wide (a v1.0 "the flash is too strong" cause).
const flashFall = d => Math.max(0, Math.min(1, 1 - Math.pow(d / NADES.flash.radius, FLASH.fall)));
const lookTier = facing => facing >= .6 ? 0 : facing >= .3 ? 1 : facing >= -.2 ? 2 : 3;
export function flashAmount(boxes, fx, fy, fz, x, y, z, dirX, dirY, dirZ, game = null) {
  const dx = fx - x, dy = fy - y, dz = fz - z, d = Math.hypot(dx, dy, dz); if (d > NADES.flash.radius) return 0;
  const reach = flashReach(boxes, game, fx, Math.max(.6, fy), fz, x, y, z); if (reach <= 0) return 0;
  return Math.max(0, Math.min(1, reach * FLASH.tiers[lookTier((dx * dirX + dy * dirY + dz * dirZ) / (d || 1))][1] * flashFall(d)));   // (the share of the longest white-out: flashBlind's dur / FLASH.max)
}
// A viewer's white-out from one flash (CS:GO's RadiusFlash → CCSPlayer::Blind, and C_CSPlayer::UpdateFlashBangEffect
// on the client; CS2 assumed alike): s = how much of the flash reaches the eye × its fall-off with distance; where the
// eye looks picks a tier (FLASH.tiers: [facing at least, duration ×, blind ×, whiteness]) — CS:GO's fade figure 2.5 /
// 1.75 / 1 / .5 (here relative to the first: 1 / .7 / .4 / .2) is the whole white-out D; its hold figure 1.25 / .8 /
// .5 / .25 (as a share of the fade: .5 / .457 / .5 / .5) only sets how long you are "blind" — m_blindUntilTime = hold
// + half the fade: a bot can't shoot (blindMs). The white: solid while more than FLASH.sure (CS's
// certainBlindnessTimeThresh, 3 s) is left, then peak × (left / 3 s)² — so a flash shorter than 3 s never goes fully
// white (a side flash starts grey, one from behind barely shows). FLASH.max: the longest white-out, a full flash in the
// face at point blank (4.87 s — CS2's as measured by players, not from its files: a named figure to re-tune).
// Into `out` (reused): { s, peak, dur, blindMs, hold, fade } (ms; hold: the solid part, D − 3 s, and fade: the rest —
// hold + fade = dur, for the callers that add them).
export const FLASH = { max: 4870, sure: 3000, fall: 1.4, tiers: [[.6, 1, .5, 1], [.3, .7, .8 / 1.75, 1], [-.2, .4, .5, 1], [-Infinity, .2, .5, 200 / 255]] };
const FBO = { s: 0, peak: 0, dur: 0, blindMs: 0, hold: 0, fade: 0 };
export function flashBlind(boxes, fx, fy, fz, x, y, z, dirX, dirY, dirZ, game = null, out = { s: 0, peak: 0, dur: 0, blindMs: 0, hold: 0, fade: 0 }) {
  out.s = out.peak = out.dur = out.blindMs = out.hold = out.fade = 0; const dx = fx - x, dy = fy - y, dz = fz - z, d = Math.hypot(dx, dy, dz); if (d > NADES.flash.radius) return out;
  const s = flashReach(boxes, game, fx, Math.max(.6, fy), fz, x, y, z) * flashFall(d); if (s <= 0) return out;
  const T = FLASH.tiers[lookTier((dx * dirX + dy * dirY + dz * dirZ) / (d || 1))], D = FLASH.max * s * T[1]; out.s = s; out.peak = T[3]; out.dur = D; out.blindMs = D * T[2] + D * .5; out.hold = Math.max(0, D - FLASH.sure); out.fade = Math.min(D, FLASH.sure); return out; }
// How long one flash alone keeps the screen whiter than `th` (ms): the white is peak × (left / 3 s)² once under 3 s
// left, so it is over th until left = 3 s × √(th / peak). A flash from behind (D ≤ 0.97 s, at most 8 % white) never is.
export const flashSeenMs = (b, th = .1) => !(b.dur > 0) || !(b.peak > th) ? 0 : Math.max(0, b.dur - FLASH.sure * Math.sqrt(th / b.peak));
// Two flashes on one viewer (CS:GO's Blind: the whiteness only rises, the white-out only lengthens): `st` = { peak,
// holdUntil, fadeEnd } (a client's own, reused) and a new white-out `b` at `now`. The white is peak × a curve rising
// with the time left, so the larger peak and the later end — never less, at any moment, than either flash alone would
// give. A white-out already over is forgotten first (its peak with it). holdUntil: where the solid white ends. Returns st.
export function stackFlash(st, b, now) { if (!(b.dur > 0)) return st; if (now >= (st.fadeEnd || 0)) st.peak = 0;
  st.peak = Math.max(st.peak || 0, b.peak); st.fadeEnd = Math.max(st.fadeEnd || 0, now + b.dur); st.holdUntil = st.fadeEnd - FLASH.sure; return st; }
// How white a viewer's screen is at `now` (0…1) from their stacked flashes: solid while more than FLASH.sure is left,
// then falling as the square of the time left (CS's UpdateFlashBangEffect).
export const flashWhite = (st, now) => { const left = (st.fadeEnd || 0) - now; return !st.peak || !(left > 0) ? 0 : left >= FLASH.sure ? st.peak : st.peak * (left / FLASH.sure) ** 2; };
// ── Decoy: its shots (ms after it went off), the same on the host and every client (from its seed and gun), cached ──
const DECOY_SHOTS = new Map(), DECOY_W = new WeakMap();   // (DECOY_W: this state object → its shots, no key string per look-up — the radar and the view ask every frame)
export function decoyShots(g) {
  let s = DECOY_W.get(g); if (s && s.gun === g.gun && s.seed === g.seed) return s.t;
  const k = g.id + ':' + g.seed + ':' + g.gun; s = DECOY_SHOTS.get(k); if (s) { DECOY_W.set(g, { t: s, gun: g.gun, seed: g.seed }); return s; }
  const w = weaponById(g.gun), auto = w?.mode === 'auto', rate = Math.max(50, w?.rateMs || 150), list = []; let r = Math.abs(Math.floor(+g.seed || 1)) % 2147483646 + 1; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
  for (let t = DECOY.start; t < DECOY.lasts - 200;) { const n = auto ? 3 + Math.floor(rnd() * 4) : 1 + Math.floor(rnd() * 3), gap = auto ? rate : Math.max(rate, 180 + rnd() * 220);
    for (let i = 0; i < n && t < DECOY.lasts - 200; i++, t += gap) list.push(Math.round(t)); t += 600 + rnd() * 1800; }
  s = Float64Array.from(list); if (DECOY_SHOTS.size > 32) DECOY_SHOTS.delete(DECOY_SHOTS.keys().next().value); DECOY_SHOTS.set(k, s); DECOY_W.set(g, { t: s, gun: g.gun, seed: g.seed }); return s; }
// The index of a decoy's last shot at or before `now` (-1: none yet).
export function decoyShotAt(g, now) { if (g?.phase !== 'decoy') return -1; const s = decoyShots(g), t = now - g.firedAt; let lo = 0, hi = s.length; while (lo < hi) { const m = (lo + hi) >> 1; if (s[m] <= t) lo = m + 1; else hi = m; } return lo - 1; }
// On the enemies' radar now? (the rule above: within DECOY.blip ms of a shot; the radar shows it to players not on g.team)
export function decoyBlip(g, now) { const i = decoyShotAt(g, now); return i >= 0 && now - g.firedAt - decoyShots(g)[i] < DECOY.blip; }
// ── Tagging by fire (lab.js onHurt) ──
// CS2's burn carries its grenade's flinch (weapons.vdata m_flFlinchVelocityModifierSmall / Large: molotov 1 / 1 — no
// slowdown at all — incendiary 0.8 / 0.7). A burn hit is small (1–8 HP), so the Small one (which of the two CS2 uses for
// a burn tick is our assumption). For someone at (x, z), feet y: standing in lit flames → the lowest flinch of the fires
// they stand in (1: none), else null (not fire: an ordinary hit's tagging).
export const FIRE_FLINCH = { molotov: 1, incendiary: .8 };
// Kevlar against a burn (v53 FIRE): weapons.vdata m_flArmorRatio — weapon_molotov 1.8, weapon_incgrenade 1.475 — as every
// gun's `ap` (half the ratio reaches the body: 0.9 / 0.7375).
export const FIRE_AP = { molotov: .9, incendiary: .7375 }; const FIRE_WPN = { molotov: { ap: FIRE_AP.molotov }, incendiary: { ap: FIRE_AP.incendiary } };
// How a client tags a drop of `drop` HP it just saw (lab.js onHurt) — by the damage's source, not its size: the host
// keeps each body's running burn total with its HP (combat.burns[k] = { d, f: the flinch of the fire that burned last,
// at }); `seen` ({ d: 0 } at first, the caller's, kept) is the total at the last look. All of the drop is burn (and the
// burn is fresh): the fire's flinch (1: no slowdown). A gun, an HE, a fall in it — or a drop the burns don't cover:
// null, an ordinary hit's tagging. Two fires' hits bunched into one drop (a laggy frame) are still a burn.
export function burnTag(game, name, drop, seen, now) { const b = game?.combat?.burns?.[key(name)], d = b ? b.d : 0, burnt = d - (seen.d ?? 0); seen.d = d;
  return b && burnt > 0 && drop <= burnt && now - b.at < 1000 ? b.f : null; }
export function fireFlinch(game, boxes, x, y, z, now) { let f = null;
  for (const g of game?.combat?.nades || NONE) { if (g.phase !== 'fire' || !isFire(g.kind) || Math.hypot(g.x - x, g.z - z) > NADES.molotov.radius + 3) continue;
    if (inFire(infernoFlames(boxes || NONE, g.x, g.z, g.y, g), x, z, y, g, now)) f = Math.min(f ?? 1, FIRE_FLINCH[g.kind] ?? 1); }
  return f; }
// ── A paused match (arena-logic.js): the grenades stand still ──
// Every time a grenade keeps moves on with the pause, a tick at a time (no flight step meanwhile), so fuses, smokes,
// fires, HE holes and decoys pick up where they were — the host and every client read these times.
export function holdNades(game, now) { const C = game?.combat; if (!C) return false; const dt = Number.isFinite(C.clock) ? Math.max(0, now - C.clock) : 0; C.clock = now; if (!dt || !C.nades?.length) return false;
  for (const g of C.nades) { if (Number.isFinite(g.at)) g.at += dt; if (g.firedAt) g.firedAt += dt; if (g.burnAt) g.burnAt += dt; if (g.outAt) g.outAt += dt; for (const h of g.holes || NONE) h.at += dt; if (g.heat) for (const k in g.heat) g.heat[k].at += dt; }
  return true; }
// ── Development log (host) ──
// A grenade that left the world (a legitimate end: a lob over an outer wall — the map file has no sky clips), went off
// over nothing, went non-finite or stayed in the air too long: its map, kind, where it was thrown from and how fast,
// its last contact (where, the surface's way out, what it was) and where it ended. Newest last, at most 40; all but
// "out of the world" are bugs and are printed too (console.warn).
export const NADE_LOG = []; const TRACE = new Map(), r2 = v => Math.round(v * 100) / 100, WHAT = ['', 'CS2 surface', 'door / breakable', 'map edge', 'body', 'box', 'crossing caught by the sweep'];
function traceStart(game, g) { TRACE.set(g.id, { map: game?.arena?.map || '', launch: [r2(g.x), r2(g.y), r2(g.z)], v: [r2(g.vx), r2(g.vy), r2(g.vz)], last: new Float64Array(7), hit: false, top: g.y }); if (TRACE.size > 64) TRACE.delete(TRACE.keys().next().value); }
function traceStep(g) { const T = TRACE.get(g.id); if (!T) return; if (g.y > T.top) T.top = g.y; if (lcSet) { T.last.set(LC); T.hit = true; } }   // (top: the flight's highest point, host ticks)
// Why a grenade fell out of the world: nothing over where it left (a lob over the map's outer edge — CS2's sky clips,
// which the map file lacks, would have bounced it back: a legitimate removal), or one of CS2's surfaces over it there
// (it got under the map through a face the map file is missing — a facade's open back, a wall's hollow: a gap in the
// map's data, not a crossing; logged as a bug of the map file).
export const GAP_WHY = 'fell under the map (a gap in its surfaces)';
function voidWhy(boxes, g) { const M = boxes.nadeMesh, T = TRACE.get(g.id); if (!M) return 'out of the world'; const top = T ? Math.max(T.top, g.y) + 2 : g.y + 100;   // (no trace — not thrown here: 100 units up)
  return meshFirst(M, g.x, g.y, g.z, g.x, top, g.z) <= 1 ? GAP_WHY : 'out of the world'; }
function logNade(game, g, why, now) { const T = TRACE.get(g.id), L = T?.hit ? T.last : null;
  const e = { at: now, why, map: T?.map ?? (game?.arena?.map || ''), kind: g.kind, id: g.id, launch: T?.launch || null, v: T?.v || null, last: L ? { at: [r2(L[0]), r2(L[1]), r2(L[2])], n: [r2(L[3]), r2(L[4]), r2(L[5])], what: WHAT[L[6]] || '' } : null, end: [r2(g.x), r2(g.y), r2(g.z)] };
  NADE_LOG.push(e); if (NADE_LOG.length > 40) NADE_LOG.shift(); if (why !== 'out of the world') try { console.warn('[grenade] ' + why + ' ' + JSON.stringify(e)); } catch {} }
