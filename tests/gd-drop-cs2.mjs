// b11 DROP — items dropped as CS2 throws them: the numbers (FILES: the owner's CS2 install, surfaceproperties.vsurf_c
// and the weapon models' PHYS; SDK: Source's CSWeaponDrop / Weapon_Drop / VecCheckToss; OURS where neither says), the
// distances standing / running / jumping / jump-throw at the peak / crouching on flat ground against a closed-form
// VecCheckToss written out here (not the game's code), the landing (normal speed × 0.19, the slide stopped by friction:
// a short skid, never a grenade's bounces), death drops thrown like a G drop (the gun, the grenade in hand, the Zeus —
// mp_death_drop_*), a buy's replaced gun thrown too, and a dropped item never left hopping in a corner.
//   node tests/gd-drop-cs2.mjs
import { startArena, arenaApply, arenaTick } from '../dist/arena-logic.js';
import { TOSS_E, TOSS_MU, TOSS_GRAVITY, tossState, stepNade, TOSS_DT } from '../dist/arena-nades.js';
import { DEFUSE } from '../dist/arena-defuse.js';
import { applyHit, isDown } from '../dist/combat-logic.js';
import { ARENA_MAPS, mapBoxes, segmentClear } from '../dist/arena-maps.js';
import { floorUnder, tossFlight } from '../dist/arena-nades.js';
import { ARENA } from '../dist/facility-layout.js';
import { weaponById } from '../dist/weapons-data.js';
import { landPose, restShape, qRot } from '../dist/gd-drop-phys.js';
let seed = 5; Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
let pass = 0, fail = 0; const ok = (name, c, info = '') => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + name + (info !== '' ? ' · ' + info : '')); };
const HU = 2.54 / 16.5, cx = ARENA.cx, cz = ARENA.cz, EYE = 9.7, m = u => (u * .0254).toFixed(2) + ' m';   // (Hammer units → metres)

ok('FILES: weapon / defuser surfaces elasticity 0.95 × the map\'s concrete 0.2, friction 0.8 × 0.8', Math.abs(TOSS_E - .19) < 1e-9 && Math.abs(TOSS_MU - .64) < 1e-9);
ok('SDK: sv_gravity 800 for a dropped item', Math.abs(TOSS_GRAVITY / HU - 800) < 1e-9);

// Closed form (Hammer units): released at eye − 12, aimed 100 u along the view from the body's middle (eye − 28),
// VecCheckToss with a 0.2 apex ratio, + your velocity; first touch on the floor at 0.
function cs2(eye, run = 0, vy0 = 0) { const sy = eye - 12, tx = 100, ty = eye - 28, len = Math.hypot(tx, ty - sy), mid = Math.max(sy, ty) + .2 * len;
  const t1 = Math.sqrt((mid - sy) / 400), t2 = Math.sqrt((mid - ty) / 400), vx = tx / (t1 + t2) + run, vy = 800 * t1 + vy0;
  const t = (vy + Math.sqrt(vy * vy + 1600 * sy)) / 800; return { vx, vy, t, d: vx * t }; }
const T = { stand: cs2(64), run: cs2(64, 250), jump: cs2(64, 0, 301.993), runJump: cs2(64, 250, 301.993), peak: cs2(64 + 301.993 ** 2 / 1600), crouch: cs2(46) };
ok('CS2 targets (closed form, first touch): standing ≈ 124 u (3.1 m), running ≈ 7.3 m, standing jump ≈ 6.3 m, running jump-throw ≈ 14.6 m, at the jump\'s peak ≈ 3.8 m, crouched ≈ 2.9 m (1 u = 2.54 cm)',
  T.stand.d > 115 && T.stand.d < 135 && T.runJump.d > 2 * T.run.d * .9, Object.entries(T).map(([k, v]) => k + ' ' + m(v.d)).join(' · '));

// The game on the flat yard (open ground towards −z from (cx, cz + 50)); the toss straight ahead.
// Open ground on the yard: a floor at 0 with nothing over it for 16 m along −z, up to 4 m high (searched, not assumed).
const OPEN = (() => { const B = mapBoxes(ARENA_MAPS.yard, cx, cz), S = [].concat(ARENA_MAPS.yard.size)[0] / 2 - 30; for (let ix = -40; ix <= 40; ix++) for (let iz = -40; iz <= 40; iz++) { const x = cx + ix * 4, z = cz + iz * 4; if (Math.abs(x - cx) > S || Math.abs(z - cz) > S || Math.abs(z - 100 - cz) > S) continue;
  if ([0, 30, 60, 98].some(d => floorUnder(B, x, z - d, 2) !== 0)) continue; if (![.5, 1, 4, 8, 14, 20, 26].every(h => [-1, 0, 1].every(o => segmentClear(B, x + o, h, z + 4, x + o, h, z - 100) && segmentClear(B, x + o, h, z - 100, x + o, h, z + 4)))) continue;   // (both ways: a segment starting inside a box reads clear)
  const f = tossFlight(B, null, { x, y: 52 * HU, z, vx: 0, vy: 180 * HU, vz: -190 * HU }); if (f.t1 > .6 && f.t1 < .7) return { x, z }; } return null; })();
ok('open ground found on the yard (16 m along −z, 4 m up)', !!OPEN, JSON.stringify(OPEN));
const flat = (eyeHU, vz = 0, vy = 0) => { const g = { levels: {} }, t = 3e9; startArena(g, { map: 'yard', bots: 0 }, t); const z0 = OPEN.z, y = eyeHU * HU;
  const P = [{ name: 'Ann', pose: { x: OPEN.x, y, z: z0, yaw: 0 } }]; arenaApply(g, { type: 'loadout', primary: 'ak' }, 'Ann', P, t);
  arenaApply(g, { type: 'drop', slot: 'primary', dx: 0, dy: 0, dz: -1, vx: 0, vy: vy * HU, vz: -vz * HU }, 'Ann', P, t); const it = g.combat.ground.find(x => x.item === 'ak');
  if (it.fly?.b) { const c = qRot(it.q, restShape(it.item, weaponById(it.item)?.kind).c); return { it, d: (z0 - (it.z + c[2])) / HU, t1: it.fly.t1, ms: it.fly.ms }; }   // (b13 GUN DROP: the rigid body — where its middle (centre of mass) came to rest)
  const LP = landPose(it.item, weaponById(it.item)?.kind, it.fly, it.id); return { it, d: (z0 - (it.z - LP.dz)) / HU, t1: it.fly.t1, ms: it.fly.ms }; };   // (b12 DROP: where its flight ends — the topple onto a face after it moves it by up to half its length)
const yardFloor = 0;   // (the yard's floor at the drop spot: 0)
for (const [k, eye, run, vy, room] of [['standing', 64, 0, 0, true], ['running (250 u/s)', 64, 250, 0, true], ['standing jump-throw', 64, 0, 301.993, true], ['at the jump\'s peak', 64 + 301.993 ** 2 / 1600, 0, 0, true], ['crouched', 46, 0, 0, true]]) {
  const want = cs2(eye, run, vy), r = flat(eye + yardFloor, run, vy), first = want.vx * r.t1;
  ok(`${k}: the first touch where CS2's toss comes down (${m(want.d)}, ${want.t.toFixed(2)} s)`, Math.abs(r.t1 - want.t) < TOSS_DT + .01 && Math.abs(first - want.d) < want.vx * (TOSS_DT + .01), m(first) + ', ' + r.t1 + ' s');
  ok(`${k}: …then a short skid — no grenade bounces (≤ 1 m, at rest ≤ 0.45 s later; b13 rigid body: ≤ 2 m from where an end first touches, ≤ 0.8 s — after a jump-throw’s higher fall it bounces and tumbles on a little)`, r.d >= first - 8 && r.d - first < (r.it.fly?.b ? 2 : 1) / .0254 && r.ms / 1000 - r.t1 < (r.it.fly?.b ? .8 : .45), 'rests ' + m(r.d) + ' · ' + (r.ms / 1000 - r.t1).toFixed(2) + ' s after'); }
{ const s = flat(64).d, rj = cs2(64, 250, 301.993).d; ok('a running jump-throw goes ≈ 4–5× a standing drop (CS2\'s jump-throw)', rj / s > 4 && rj / s < 5.5, (rj / s).toFixed(2) + '×'); }

// The landing itself: a fall onto the floor keeps 0.19 of its normal speed; the slide loses μ·(1 + e)·the normal speed.
{ const g = tossState({ x: cx, y: 1, z: cz + 50, vx: 0, vy: -300 * HU, vz: -200 * HU }), boxes = mapBoxes(ARENA_MAPS.yard, cx, cz); let hit = false, guard = 0;
  while (!hit && guard++ < 40) { const vy0 = g.vy, vz0 = g.vz; if (stepNade(g, boxes, null, 1 / 256)) { hit = true; const vn = -vy0, keepN = g.vy / vn, lostT = (g.vz - vz0) / (TOSS_MU * (1 + TOSS_E) * vn);
    ok('a fall onto the floor: 0.19 of the normal speed back up; the slide slowed by the friction impulse (or stopped)', Math.abs(keepN - TOSS_E) < .03 && (Math.abs(lostT - 1) < .05 || Math.abs(g.vz) < 1e-6), keepN.toFixed(3) + ' · ' + lostT.toFixed(3)); } }
  if (!hit) ok('a fall onto the floor', false, 'no touch'); }

// Death drops: thrown from the hands like a G drop, ahead where the body faced; the grenade in hand and the Zeus too.
{ let t = 8e9; const g = { levels: {} }; startArena(g, { map: 'dust2', kind: 'defuse', bots: 0 }, t); const d = g.combat.d, M = ARENA_MAPS.dust2;
  const at = ([x, z], yaw = 0) => ({ x: cx + x, y: EYE + (M.nav ? M.nav.floorAt(x, z) || 0 : 0), z: cz + z, yaw });
  const P = [{ name: 'Ann', pose: at(M.t[0]) }, { name: 'Cy', pose: at(M.ct[0], .7) }]; const tick = ms => { for (let i = 0; i < ms / 50; i++) { t += 50; arenaTick(g, P, .05, t); } };
  tick(50); P[0].pose = at(M.t[0]); P[1].pose = at(M.ct[0], .7);
  d.money.cy = 16000; arenaApply(g, { type: 'loadout', primary: 'm4' }, 'Cy', P, t); arenaApply(g, { type: 'buy-nade', kind: 'smoke' }, 'Cy', P, t); arenaApply(g, { type: 'buy-nade', kind: 'flash' }, 'Cy', P, t); arenaApply(g, { type: 'buy-zeus' }, 'Cy', P, t);
  // a buy over a gun you hold: the old one is thrown (not put at your feet)
  arenaApply(g, { type: 'loadout', primary: 'famas' }, 'Cy', P, t); const old = g.combat.ground.find(x => x.item === 'm4');
  ok('a buy that replaces your gun throws the old one as G does', !!old?.fly && old.fly.ms > 300, JSON.stringify(old && { ms: old.fly?.ms }));
  g.combat.ground.length = 0; tick(DEFUSE.freezeMs + 100); P[1].pose = { ...at(M.ct[0], .7), weapon: 'flash' }; const body = { ...P[1].pose };
  for (let i = 0; i < 6 && !isDown(g, 'Cy', t); i++) { applyHit(g, 'Ann', 'Cy', weaponById('ak'), 'head', 20, 1, t); t += 200; }
  tick(100); const G = g.combat.ground, gun = G.find(x => x.item === 'famas'), nade = G.find(x => x.item === 'flash'), zeus = G.find(x => x.item === 'zeus');
  ok('Cy dies: his gun, the grenade in his hand (the flashbang, not the smoke) and his Zeus drop — CS2 mp_death_drop_gun / _grenade / _taser', isDown(g, 'Cy', t) && !!gun && !!nade && !!zeus && !G.some(x => x.item === 'smoke'), G.map(x => x.item).join(','));
  const fx = -Math.sin(body.yaw), fz = -Math.cos(body.yaw), ahead = it => ((it.x - body.x) * fx + (it.z - body.z) * fz);
  // b13 GUN DROP (SDK cstrike15: DropWeapons → DropWeaponSlot → CSWeaponDrop(w, false) — no throw forward, the toss aimed at the body's
  // middle, too short for VecCheckToss): they leave his hands with no throw of their own — only his own motion — and fall by him.
  ok('…each leaving his hands (12 u under the eye) with no throw of its own — CS2\'s death drop, not a G toss — not the old random fall', [gun, nade, zeus].every(it => it.fly && it.fly.b === 1 && Math.abs(it.fly.vy) < 1e-6 && Math.abs(it.fly.y - (body.y ?? 9.7) + 12 * HU) < .05), [gun, nade, zeus].map(it => (it.fly.vy / HU).toFixed(0) + '@' + it.fly.y).join(' / '));
  ok('…falling by the body (within 1.5 m), spread a little to the sides (OURS, so they don\'t lie in one heap)', [gun, nade, zeus].every(it => Math.hypot(it.x - body.x, it.z - body.z) < 1.5 / .0254 * HU) && new Set([gun, nade, zeus].map(it => it.fly.vx + ',' + it.fly.vz)).size === 3, [gun, nade, zeus].map(it => (Math.hypot(it.x - body.x, it.z - body.z) / HU * .0254).toFixed(2) + ' m').join(' / '));
  ok('…and not all in one spot', Math.hypot(gun.x - nade.x, gun.z - nade.z) > .5 && Math.hypot(gun.x - zeus.x, gun.z - zeus.z) > .5 && Math.hypot(nade.x - zeus.x, nade.z - zeus.z) > .5); }

// Never left hopping: 200 drops round dust2's spawns, every way, running and jump-throwing — each comes to rest well before the toss's limit.
{ const g = { levels: {} }; let t = 5e9; startArena(g, { map: 'dust2', kind: 'defuse', bots: 0 }, t); const M = ARENA_MAPS.dust2; let worst = 0, n = 0;
  for (const sp of [...M.t, ...M.ct]) for (let k = 0; k < 16; k++) { const yaw = k * Math.PI / 8, P = [{ name: 'Ann', pose: { x: cx + sp[0], y: EYE + (M.nav ? M.nav.floorAt(sp[0], sp[1]) || 0 : 0), z: cz + sp[1], yaw } }];
    (g.arena.loadout.ann ??= { primary: null, secondary: 'pistol', nades: [] }).primary = 'ak'; const run = k % 3, a = { type: 'drop', slot: 'primary', vx: -Math.sin(yaw) * 250 * HU * (run ? 1 : 0), vy: run === 2 ? 301.993 * HU : 0, vz: -Math.cos(yaw) * 250 * HU * (run ? 1 : 0) };
    arenaApply(g, a, 'Ann', P, t += 50); const it = g.combat.ground.pop(); worst = Math.max(worst, it.fly?.ms || 0); n++; }
  ok(n + ' drops: every one at rest before the toss\'s limit (no item hopping in a corner; a fall off a ledge may take 3.3 s)', worst < 6950, worst + ' ms worst'); }   // (b13: the rigid body's own limit is 7 s — gd-drop-body BODY.maxS; a running jump-throw off a ledge ≈ 3.3 s)

console.log((fail ? 'FAIL' : 'PASS') + ': gd-drop-cs2 · ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
