// b13 BOMB — picking up a dropped C4 as CS2 does, and a C4 that can always be picked up. Pure (no three.js): the room
// host (arena-logic.js) and the tests share it.
//
// Touch (SDK — Source SDK 2013, the code CS2's weapons come from):
//  · a dropped weapon is touched when its TRIGGER box meets the player's hull: its own box grown by m_triggerBloat on x
//    and y and by half of it upward, never downward ("Don't bloat below": CCollisionProperty::WorldSpaceTriggerBounds).
//    CBaseCombatWeapon::Spawn uses 36; Counter-Strike's CWeaponCSBase overrides it to 30 (a box so big you'd take a
//    dropped gun straight back; WEB: CS:S source weapon_csbase.cpp CWeaponCSBase::Spawn UseTriggerBounds( true, 30 ) — the 36 is confirmed in SDK 2013). The hull is 32 × 32 × 72
//    (54 crouched).
//  · the weapon must see the player (CBasePlayer::BumpWeapon: "Don't let the player fetch weapons through walls",
//    FVisible MASK_SOLID) — here the bullets' layer from the eye (or a little under it) to the bomb.
//  · nobody can touch it for 1 s after it leaves a hand (CBaseCombatWeapon::Drop: SetPickupTouch 1.0 s later) — the
//    dropper included, so a bomb dropped at your feet comes back to you after a second, as in CS. (GD also waits for
//    the toss every client replays to land: OURS.)
// Before: a 3.2-unit circle (≈ 21 HU) round the hull's middle and feet within 4 units of the bomb's floor. GD's player
// collision is 16-HU columns while the toss flies on CS2's triangles, so a bomb at the foot of a wall often lay where
// no body could come within 3.2 — "if I drop the bomb someone can't pick it up" (b13 sweep: 3.8 % of 2,400 drops on
// the eight CS2 maps). CS2's box reaches 46 HU + the bomb's half past the body's middle.
//
// Always reachable: CS2 maps carry trigger_bomb_reset volumes (cs-maps/cs2-bomb-reset.js: de_cache's two); a bomb that
// lands in one goes back to where a Terrorist last held it standing on the ground (CS:GO CC4: the last valid
// player-held position). GD also does that (OURS) for a bomb no Terrorist could touch from any floor of the map's
// navigation (fallen out of the map, onto a roof): the work CS2's mappers do with those volumes, on GD's collision.
import { MOVE, groundAt, blocked } from './arena-move.js';
import RESET from './cs-maps/cs2-bomb-reset.js';

const HU = 2.54 / 16.5;
// The C4 lying on a broad face (b12 REST_SHAPES c4: half 0.81 × 0.25 × 0.57 GD units — the imported model's box).
export const C4_BOX = { hx: .81, hz: .57, h: .5 };
export const BOMB_TOUCH = { hull: 16 * HU, bloat: 30 * HU, standH: 72 * HU, duckH: 54 * HU, lockMs: 1000 };
const DUCK_UP = 46.0625 * HU;   // (CS2's crouched eye: the lowest a Terrorist looks from)

// How far past the body's middle the touch reaches along x and z for a bomb lying at `yaw` (its box turned).
export function touchReach(yaw = 0) { const c = Math.abs(Math.cos(+yaw || 0)), s = Math.abs(Math.sin(+yaw || 0)), B = BOMB_TOUCH;
  return [B.hull + B.bloat + c * C4_BOX.hx + s * C4_BOX.hz, B.hull + B.bloat + s * C4_BOX.hx + c * C4_BOX.hz]; }

// Do the boxes meet? it: the ground item ({ x, z, y: the floor it lies on, yaw }); a body at (px, pz) with feet at `feet`.
export function bombTouches(it, px, pz, feet, ducked = false) { const [rx, rz] = touchReach(it.yaw), B = BOMB_TOUCH, iy = +it.y || 0;
  if (Math.abs(it.x - px) > rx || Math.abs(it.z - pz) > rz) return false;
  return iy <= feet + (ducked ? B.duckH : B.standH) && iy + C4_BOX.h + B.bloat * .5 >= feet; }

// The 1 s after a drop (and the toss's flight).
export const bombReady = (it, now) => now - (+it.at || 0) >= Math.max(BOMB_TOUCH.lockMs, it.fly?.b && Number.isFinite(+it.fly.t1) ? +it.fly.t1 * 1000 : +it.fly?.ms || 0);   // (b13 GUN DROP: a rigid-body toss — fly.b — is down at its first touch; it may still slide a little, as CS2's)

// The weapon sees the player (segmentClear: the bullets' layer and its fine triangles). From just over the bomb (a bomb
// at a wall's foot is inside GD's coarse player column but not in the bullets' triangles) to the eye or 6 units under it.
export function bombSees(segmentClear, boxes, it, px, pz, eye) { const ty = (+it.y || 0) + .3;
  return segmentClear(boxes, px, eye, pz, it.x, ty, it.z) || segmentClear(boxes, px, eye - 6, pz, it.x, ty, it.z); }

// The whole touch for a living Terrorist body (pose: x, z, feet; eye height from the pose). Returns true when it takes it.
export function bombTouch(segmentClear, boxes, it, now, px, pz, feet, eye, ducked = false) {
  return bombReady(it, now) && bombTouches(it, px, pz, feet, ducked) && bombSees(segmentClear, boxes, it, px, pz, eye); }

// ── always reachable ──
// map: the ARENA map object (hammer frame, nav); cx, cz: where the map's middle is in the world (ARENA.cx / cz).
const hammerOf = (M, cx, cz, x, z, y) => { const H = M.hammer, [W, D] = M.size; return [(x - cx + W / 2) / H.U + H.x0, H.y1 - (z - cz + D / 2) / H.U, y / H.U + H.zLow]; };
// In one of the map's trigger_bomb_reset volumes (the bomb's middle, a little slack: its box is not a point).
export function inBombReset(M, cx, cz, it) { const L = RESET[M?.id]; if (!L || !M.hammer) return false; const [hx, hy, hz] = hammerOf(M, cx, cz, it.x, it.z, (+it.y || 0) + C4_BOX.h / 2), e = 4;
  return L.some(b => hx >= b[0] - e && hx <= b[3] + e && hy >= b[1] - e && hy <= b[4] + e && hz >= b[2] - e && hz <= b[5] + e); }

// Some floor of the map's navigation (where CS2's players walk), standing room, within the touch box and in sight —
// searched on rings round the bomb. ≈ 150 floor probes, once per landed drop (host only).
export function bombReachable(segmentClear, boxes, M, cx, cz, it) { const nav = M?.nav, [rx, rz] = touchReach(it.yaw), iy = +it.y || 0, B = BOMB_TOUCH;
  const top = iy + C4_BOX.h + B.bloat * .5, R = Math.max(rx, rz);
  for (let r = 0; r <= R + 1e-6; r += R / 6) { const n = r ? 16 : 1;
    for (let a = 0; a < n; a++) { const px = it.x + Math.cos(a / n * 2 * Math.PI) * Math.min(r, rx), pz = it.z + Math.sin(a / n * 2 * Math.PI) * Math.min(r, rz);
      for (const probe of [top, iy - 4]) { const feet = groundAt(boxes, px, pz, probe); if (!(feet > 0) || feet > top + .01 || feet < iy - B.standH) continue;
        if (blocked(boxes, null, px, pz, feet, MOVE.duckHeight)) continue;
        if (nav && !onNav(nav, px - cx, pz - cz, feet) && !jumpUp(nav, boxes, px, pz, cx, cz, feet)) continue;
        if (bombSees(segmentClear, boxes, it, px, pz, feet + DUCK_UP)) return true; } } }
  return false; }
// A floor of the navigation within a cell or two and 3 units of these feet (its columns are 16 HU: a floor at a wall's
// foot may sit in the next one).
// b13 review: a floor the navigation leaves out (a crate top, a sill) that a Terrorist can JUMP onto from a navigation floor
// right beside it counts too — CS2 leaves a bomb there, it does not reset it. Jump apex = jump² / 2·gravity = 57 HU
// (SDK: sv_jump_impulse 301.993, sv_gravity 800 — GD's MOVE); the column over that floor up to the ledge plus a crouched
// body must be free (no ceiling / overhang in the way).
const JUMP_UP = MOVE.jump * MOVE.jump / (2 * MOVE.gravity);
export function jumpUp(nav, boxes, x, z, cx, cz, feet) { for (const d of [2.5, 4.5]) for (let a = 0; a < 8; a++) { const qx = x + Math.cos(a * Math.PI / 4) * d, qz = z + Math.sin(a * Math.PI / 4) * d, f = nav.floorAt(qx - cx, qz - cz, feet);
    if (!Number.isFinite(f) || f > feet - .5 || f < feet - JUMP_UP) continue; const g = groundAt(boxes, qx, qz, f + .5); if (!(Math.abs(g - f) <= .6)) continue;
    if (!blocked(boxes, null, qx, qz, f, feet - f + MOVE.duckHeight)) return true; } return false; }
function onNav(nav, x, z, feet) { for (const [dx, dz] of [[0, 0], [2.5, 0], [-2.5, 0], [0, 2.5], [0, -2.5]]) { const f = nav.floorAt(x + dx, z + dz, feet + 1); if (Number.isFinite(f) && Math.abs(f - feet) <= 3) return true; } return false; }

// Where a Terrorist last held the bomb standing on a floor (host only, per match: never streamed). A WeakMap on the game.
const LAST = new WeakMap();
export function noteHeld(game, boxes, M, cx, cz, x, z, feet) { if (!Number.isFinite(x) || !Number.isFinite(z) || !Number.isFinite(feet)) return false;
  const g = groundAt(boxes, x, z, feet + .5); if (Math.abs(g - feet) > .6 || !(g > 0)) return false;   /* (in the air, on a ladder: not a place to put it back) */
  if (M?.nav && !onNav(M.nav, x - cx, z - cz, g)) return false; if (inBombReset(M, cx, cz, { x, z, y: g })) return false;
  LAST.set(game, { x, z, y: g, map: M?.id }); return true; }
export const lastHeld = (game, M) => { const v = LAST.get(game); return v && (!M || v.map === M.id) ? v : null; };
export const forgetHeld = game => LAST.delete(game);
