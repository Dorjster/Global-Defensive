// Global Defensive · the bullet crack (v53 batch 4b): an ENEMY's bullet that passes close by your head without hitting
// you cracks past your ear — CS2's near-miss "sonic boom". Computed on each computer from the shot every client already
// draws (lab.js traceRemote: the shooter's eye, the seeded direction and where the bullet stopped — the host's own trace
// rebuilt), never sent over the LAN and never about anyone but you: one closest-point test per enemy shot.
//  · CS2's sound: BulletBy.Supersonic.Crack (game_sounds_weapons.vsndevts in the user's install, read 2026-11-11: volume
//    1, pitch 1.5, mixgroup PlayerDamage, use_world_position, its child BulletBy.Supersonic.TailM; a flat distance curve
//    to 1000 HU, a 0.097 s fadetime). CS2 has no Bullets.DefaultNearmiss any more — that was the Source 1 name.
//  · WHEN it plays is engine code, not in the files. Ours follows the Source engine's FX_TracerSound (Source SDK 2013
//    fx.cpp, from memory — NOT in the user's install, CS2's own rule is in its code): the listener is a short upright
//    segment from the eye down LISTENER_HEIGHT 24 HU; a bullet whose segment (eye → where it stopped) comes within
//    TRACER_MAX_HEAR_DIST 72 HU (6 × 12) of it cracks, at the bullet's point nearest you (placed, 3D: you hear which
//    side it went by); at most once per 0.1 s (TRACER_SOUND_TIME_MIN / _MAX). Source's TRACER_TYPE_DEFAULT declares a
//    local flWhizDist 24 that shadows nothing it reads — the 72 is what its test uses. ~60 % sure of those numbers for
//    CS2; a CS2 demo heard side by side would settle the radius.
//  · Ours on top: once per SHOT (a shotgun's pellets are one crack: dedup by shooter and shot number), never your own or
//    a team mate's bullets, never one that hit you (lab.js tests your own body — the host's hit sounds play then), never
//    while you are dead or spectating. Nothing allocated per shot (typed scratch; a Map entry per shooter).
import { HU } from './weapons-data.js';

export const NEARMISS = Object.freeze({ radius: 72 * HU, listenerDrop: 24 * HU, gapMs: 100, event: 'bullet.nearmiss' });

// The closest approach of a bullet — from (sx, sy, sz) along the unit (dx, dy, dz) for len units — to the listener's
// upright segment from (lx, ly, lz) down drop units. Writes the bullet's nearest point into out[0..2] and returns the
// distance. (Two segments' closest points — Ericson, Real-Time Collision Detection 5.1.9 — with unit directions.)
export function closestToListener(sx, sy, sz, dx, dy, dz, len, lx, ly, lz, drop, out) {
  const rx = sx - lx, ry = sy - ly, rz = sz - lz, b = -dy, c = dx * rx + dy * ry + dz * rz, f = -ry, den = 1 - b * b, L = Math.max(0, +len || 0);
  let s = den > 1e-9 ? Math.min(L, Math.max(0, (b * f - c) / den)) : 0, t = b * s + f;
  if (t < 0) { t = 0; s = Math.min(L, Math.max(0, -c)); } else if (t > drop) { t = drop; s = Math.min(L, Math.max(0, b * drop - c)); }
  const px = sx + dx * s, py = sy + dy * s, pz = sz + dz * s; if (out) { out[0] = px; out[1] = py; out[2] = pz; }
  return Math.hypot(px - lx, py - (ly - t), pz - lz);
}

// play(x, y, z, delay s) — the crack at the bullet's nearest point; hitsMe(ex, ey, ez, dx, dy, dz, len) — true when that
// bullet met your body (asked only for a bullet already within the radius); now() ms.
export function createNearMiss({ play = () => false, hitsMe = () => false, now = () => performance.now(), radius = NEARMISS.radius, drop = NEARMISS.listenerDrop, gapMs = NEARMISS.gapMs } = {}) {
  const last = new Map(), P = new Float64Array(3), stats = { checked: 0, near: 0, cracked: 0, hitMe: 0, dup: 0, gated: 0, dist: Infinity };
  let nextAt = -Infinity;
  // One enemy bullet (src: who fired, n: their shot's number — a shotgun's pellets share it; eye, unit direction, the
  // length to where it stopped) against your ear at (lx, ly, lz). Returns true when it cracked.
  function shot(src, n, ex, ey, ez, dx, dy, dz, len, lx, ly, lz, delay = 0) {
    stats.checked++; if (!Number.isFinite(ex + ey + ez + dx + dy + dz + lx + ly + lz) || !(len > 0)) return false;
    const has = Number.isFinite(n); if (has && last.get(src) === n) { stats.dup++; return false; }
    const d = closestToListener(ex, ey, ez, dx, dy, dz, len, lx, ly, lz, drop, P); stats.dist = d; if (d > radius) return false; stats.near++;
    if (hitsMe(ex, ey, ez, dx, dy, dz, len)) { stats.hitMe++; if (has) last.set(src, n); return false; }
    const t = now(); if (t < nextAt) { stats.gated++; return false; } nextAt = t + gapMs; if (has) last.set(src, n);
    play(P[0], P[1], P[2], delay); stats.cracked++; return true; }
  return { shot, stats, forget(src) { last.delete(src); }, reset() { last.clear(); nextAt = -Infinity; } };
}
