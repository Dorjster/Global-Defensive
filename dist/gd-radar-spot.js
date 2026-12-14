// Global Defensive radar spotting, decided by the HOST (lan/room.mjs, 15 times a second) — b12 radar: CS2's "spotted"
// state is the server's (EntitySpottedState_t m_bSpotted / m_bSpottedByMask on every pawn — CS2 schema, WEB s2v.app), and
// every client draws an enemy on its radar only while the server says a player of its side spots him. Here the room
// works it out once for everyone and sends one small number per player in its roster ('sp': 0 not spotted, 1 spotted by
// the other side, 2 heard firing): a client never decides from the enemy positions it holds (no radar wallhack from a
// modified page: what it draws is the host's word), and every client of a side draws the same enemies.
//
// The rule (CS:GO / CS2 radar visibility cvars, WEB totalcsgo.com radar command list):
//   radarvismethod 1    the "realistic" method (default);
//   radarvisdistance 1000 HU: within it an enemy in line of sight is spotted whatever way you look;
//   radarvismaxdot .996: beyond it only when you point at him that closely (|angle| ≤ 5.1°).
//   (radarvispow — "the degree to which you can look away and still see them" — has no published formula: not used.)
// Line of sight: the host's own sight test (arena-logic.js radarSees: the map's nav sight lines on map files, the boxes on
// the built-in maps; smoke that hides the whole body blocks, the rule bots and players use), to his eye, else his chest.
// Dead players spot nobody; spectators are on no side.
// Firing: an enemy who fires an unsuppressed gun within HEAR of a living player of the other side shows for HEARD_MS
// (OURS: v51's 90-unit "heard" rule, now judged by the host for the whole side; the suppressed M4A1-S, USP-S and MP5-SD
// — sound-bank.js SHOT[id][2] — never reveal; the first two only with the silencer on: quietPose).
// Night Defuse (1.9.7, the owner: "on radar without flashlight or night vision no enemy red should appear"): in the dark a
// player spots an enemy for the radar only when he could see him — the enemy stands in his own flashlight's beam (on, in
// its cone and range: gd-night.js FLASH, the Tactical Flashlight's STRONG) or his goggles are on (the pose's nv bit, and
// the host's record that he owns them). The line of sight as by day. A shot heard nearby still shows (the ear's, not the eye's).
import { isSilencerGun, poseModeOf } from './gd-weapon-modes.js';
import { isNight, FLASH, STRONG, hasStrong } from './gd-night.js';
// Does the eye e ({ x, y, z, yaw, pitch, fl, nv, st }) show a spot at night? (exported for tests)
export function nightShows(e, x, y, z) {
  if (e.nv) return true; if (!e.fl) return false; const dx = x - e.x, dy = y - e.y, dz = z - e.z, d = Math.hypot(dx, dy, dz);
  if (d > FLASH.range * (e.st ? STRONG.range : 1)) return false; if (d < 1e-3) return true; const cp = Math.cos(e.pitch || 0);
  return (-Math.sin(e.yaw || 0) * cp * dx + Math.sin(e.pitch || 0) * dy - Math.cos(e.yaw || 0) * cp * dz) / d >= (e.st ? STRONG.cosOuter : FLASH.cosOuter); }
export const HU = 2.54 / 16.5;                       // game units per Hammer unit
export const RADARVIS_DISTANCE = 1000 * HU;          // radarvisdistance 1000 HU (≈ 154 game units)
export const RADARVIS_MAXDOT = .996;                 // radarvismaxdot
export const HEAR = 90, HEARD_MS = 600, SPOT_MS = 66, JUMP = 3;   // (JUMP: game units moved since the last answer that force a fresh one — a run covers ~1.1 in 66 ms)
export const QUIET = new Set(['m4s', 'usps', 'smg']);
// (1.9.2 ITEM 10) The USP-S and M4A1-S are quiet only with the silencer on — the mode the pose shows, the host's word
// (combat-logic poseMode writes shot.wm; none: the default, on). With it off, a shot is heard as any other.
export const quietPose = o => QUIET.has(o?.weapon) && !(isSilencerGun(o.weapon) && poseModeOf(o) === 0);
const EYE = 9.7, DUCK_EYE = 46 * 2.54 / 16.5;
const key = n => String(n || '').trim().toLowerCase().slice(0, 40);

// An eye at (ex, ey, ez) looking along yaw (camera forward (−sin yaw, −cos yaw)) — may it spot a target at (x, z) by
// distance and angle alone (before the sight line)? Within radarvisdistance: yes; beyond: within radarvismaxdot.
export function spotAngleOk(ex, ez, yaw, x, z) {
  const dx = x - ex, dz = z - ez, d = Math.hypot(dx, dz); if (d <= RADARVIS_DISTANCE) return true; if (!Number.isFinite(yaw)) return false;
  return (-Math.sin(yaw) * dx - Math.cos(yaw) * dz) / d >= RADARVIS_MAXDOT; }

// createSpotter(sight): sight(ax, ay, az, bx, by, bz, fy, crouched) → true when the line is clear (the host's map test).
// tick(game, players, now) → the Map key → 0 | 1 | 2 (reused), worked out at most every SPOT_MS; mark(list) writes 'sp'
// on each arena player of the roster list (0 when not spotted, so a client knows the host decides).
export function createSpotter(sight) {
  const out = new Map(), lastShot = new Map(), heardUntil = new Map(), eyes = [], posAt = new Map(); let at = -1e9, rid = null;   // (posAt: where each player stood when last worked out)
  function tick(game, players, now = Date.now()) {
    if (now - at < SPOT_MS && !jumped(players)) return out; at = now;   /* (sooner when someone moved more than a step since: a teleport or a spawn must never carry the old answer to the new spot) */
    const D = game?.combat?.d, T = D?.teams; out.clear(); if (game?.mode !== 'arena' || !T) return out;
    const r = D.round?.id ?? D.n ?? null; if (r !== rid) { rid = r; heardUntil.clear(); lastShot.clear(); }
    const down = game.combat?.down || {}, dead = k => (down[k]?.until || 0) > now, night = isNight(game), NV = night ? D.nv || {} : null; let ne = 0;
    for (const p of players) { const k = key(p.name), s = T[k], o = p.pose; if ((s !== 't' && s !== 'ct') || !o || dead(k) || o.active === false && p.bot) continue;
      const e = eyes[ne] ??= {}; ne++; e.k = k; e.s = s; e.x = o.x; e.y = Number.isFinite(o.y) ? o.y : EYE; e.z = o.z; e.yaw = o.yaw; if (night) { e.pitch = +o.shot?.pitch || 0; e.fl = o.fl === 1; e.nv = o.nv === 1 && !!NV[k]; e.st = hasStrong(game, p.name); } }
    for (const p of players) { const k = key(p.name), s = T[k], o = p.pose; if ((s !== 't' && s !== 'ct') || !o) continue;
      if (dead(k)) { out.set(k, 0); lastShot.delete(k); continue; }
      const oy = Number.isFinite(o.y) ? o.y : EYE, cr = !!o.crouched, fy = Number.isFinite(o.fy) ? o.fy : oy - (cr ? DUCK_EYE : EYE), chest = fy + (oy - fy) * .55;
      let seen = false, near = false;
      for (let j = 0; j < ne && !seen; j++) { const e = eyes[j]; if (e.s === s) continue; if (!near && Math.hypot(e.x - o.x, e.z - o.z) < HEAR) near = true;
        if (!spotAngleOk(e.x, e.z, e.yaw, o.x, o.z)) continue;
        if (night && !nightShows(e, o.x, chest, o.z)) continue;   // (in the dark: only what his beam or his goggles show)
        if (sight(e.x, e.y, e.z, o.x, oy, o.z, fy, cr) || sight(e.x, e.y, e.z, o.x, chest, o.z, fy, cr)) seen = true; }
      if (!near && !seen) for (let j = 0; j < ne; j++) { const e = eyes[j]; if (e.s !== s && Math.hypot(e.x - o.x, e.z - o.z) < HEAR) { near = true; break; } }
      const n = o.shot?.n, ls = lastShot.get(k); if (ls !== undefined && n !== ls && near && !quietPose(o)) heardUntil.set(k, now + HEARD_MS); lastShot.set(k, n);
      out.set(k, seen ? 1 : (heardUntil.get(k) || 0) > now ? 2 : 0); const q = posAt.get(k) || posAt.set(k, { x: 0, z: 0 }).get(k); q.x = o.x; q.z = o.z; }
    return out; }
  function jumped(players) { for (const p of players) { const o = p.pose, q = o && posAt.get(key(p.name)); if (q && Math.abs(o.x - q.x) + Math.abs(o.z - q.z) > JUMP) return true; } return false; }
  // Writes each arena player's spotted number on the roster entries (fresh objects every roster()).
  function mark(list) { if (!out.size) return list; for (const q of list) { const v = out.get(key(q.name)); if (v !== undefined) q.sp = v; } return list; }
  return { tick, mark, get state() { return out; } };
}
