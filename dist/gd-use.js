// CS2's E pickup (b6 ITEMS): which dropped item a player is aiming at, and whether the host accepts an E press on it.
// Pure math shared by the host (arena-logic.js 'pickup' with use: 1 — the judge) and the page (arena-ui.js: the prompt
// and the item id it sends), so the item the prompt names is the item the host gives. No allocation per call.
//
// CS2 facts used (confidence in brackets):
// - +use reaches PLAYER_USE_RADIUS = 80 Hammer units from the eye (Source's baseplayer: high for the Source base, medium
//   that CS2 keeps it for weapons — it feels the same in play). 80 HU = 12.3 game units (1 unit = 16.5 cm, 1 HU = 2.54 cm):
//   standing over a gun on the floor that is ≈ 8 units (1.3 m) out from your feet.
// - The item looked at wins (FindUseEntity: the best dot product within reach), not the nearest.
// - A weapon the same player has just dropped is not taken back at once: Source's CBaseCombatWeapon::Drop clears its
//   touch and re-arms pickup 1 s later (SetPickupTouch, curtime + 1.0: high for the touch; medium that +use waits the
//   same in CS2). The walk-over keeps the game's own 1.5 s for your own drop (arena-logic.js, the page's pickPause).
// The host's copy of a player is a few frames old (the network): reach and the cone get a little slack (USE_SLACK,
// USE_ANG), and the page's own view direction is used when it agrees with the host's copy (useDir).
const HU = 2.54 / 16.5;
export const USE_R = 80 * HU, USE_SLACK = 2.5, USE_ANG = .12, USE_OWN_MS = 1000, USE_LIFT = .3;
// Half the length of an item as it lies, game units (arena-logic.js LIE: (muzzle + butt) / 2) — its size seen from you.
const HALF = { pistol: 1, smg: 2.4, rifle: 3.05, sniper: 3.9, shotgun: 3.25, lmg: 3.5, knife: 1.3 };
export const itemHalf = (item, kind) => item === 'c4' ? 1.1 : HALF[kind] ?? .6;
// Where an item is now ({ x, y, z, air }: its middle): lying where it rests, or on its way there (E catches one in the
// air, as CS2's +use does: the straight line from the hand to where it lands — the arc is ≤ 1 unit above it at the
// toss's top for a level drop, covered by the slack a flying item gets).
export function itemAt(it, now, out) {
  const f = it.fly, k = f && f.ms > 0 ? (now - it.at) / f.ms : 1;
  if (f && k < 1 && Number.isFinite(+f.x) && Number.isFinite(+f.y) && Number.isFinite(+f.z)) { const t = Math.max(0, k);
    out.x = +f.x + (it.x - f.x) * t; out.y = +f.y + ((it.y || 0) + USE_LIFT - f.y) * t; out.z = +f.z + (it.z - f.z) * t; out.air = 1; return out; }
  out.x = it.x; out.y = (it.y || 0) + USE_LIFT; out.z = it.z; out.air = 0; return out;
}
const AT = { x: 0, y: 0, z: 0, air: 0 };
// How well an eye at (ex, ey, ez) looking along d aims at the item: the cone's margin in radians (≥ 0: aimed at it,
// larger is better), or -Infinity out of reach. flat: the look's height is unknown (an old page's pose has no pitch) —
// the turn only. kind: weaponById(item)?.kind (the caller has it).
export function useAim(it, kind, ex, ey, ez, dx, dy, dz, now, flat = false) {
  const P = itemAt(it, now, AT), vx = P.x - ex, vy = P.y - ey, vz = P.z - ez, d = Math.hypot(vx, vy, vz);
  if (!(d <= USE_R + USE_SLACK + (P.air ? 2 : 0))) return -Infinity;
  const r = itemHalf(it.item, kind) + (P.air ? 1.5 : 0), allow = Math.atan2(r, Math.max(d, .5)) + USE_ANG;
  if (d < .75) return allow;   // (at your eye: aimed whichever way)
  let c;
  if (flat) { const h = Math.hypot(vx, vz), L = Math.hypot(dx, dz); if (h < .75) return allow; c = L > 0 ? (vx * dx + vz * dz) / (h * L) : 1; }
  else { const L = Math.hypot(dx, dy, dz); c = L > 0 ? (vx * dx + vy * dy + vz * dz) / (d * L) : 1; }
  return allow - Math.acos(Math.max(-1, Math.min(1, c)));
}
// The look the host judges a press by ({ x, y, z, flat }, written into out): the page's own view direction (a.dx, dy, dz:
// its camera at the press) when it agrees with the host's copy of the player (within 50° of their turn, and 45° of
// their look up / down when the pose carries it — never a look the other way), else the host's copy itself.
const DEG = Math.PI / 180;
export function useDir(pose, a, out) {
  const yaw = +pose?.yaw || 0, pp = +pose?.shot?.pitch, hasP = Number.isFinite(pp), pt = hasP ? pp : 0;
  const dx = +a?.dx, dy = +a?.dy, dz = +a?.dz, L = Math.hypot(dx, dy, dz);
  if (L > 1e-6 && Number.isFinite(L)) { const x = dx / L, y = dy / L, z = dz / L, cy = Math.atan2(-x, -z); let dyw = (cy - yaw) % (2 * Math.PI); if (dyw > Math.PI) dyw -= 2 * Math.PI; if (dyw < -Math.PI) dyw += 2 * Math.PI;
    if (Math.abs(dyw) <= 50 * DEG && (!hasP || Math.abs(Math.asin(Math.max(-1, Math.min(1, y))) - pt) <= 45 * DEG)) { out.x = x; out.y = y; out.z = z; out.flat = false; return out; } }
  out.x = -Math.sin(yaw) * Math.cos(pt); out.y = Math.sin(pt); out.z = -Math.cos(yaw) * Math.cos(pt); out.flat = !hasP; return out;
}
