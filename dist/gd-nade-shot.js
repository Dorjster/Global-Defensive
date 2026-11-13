// Global Defensive · shooting grenades sets them off (b9) — OUR ADDITION, asked for by the player: CS2 (and CS:GO) does
// NOT do this (a dropped grenade is a weapon item with no health; a thrown one is not hit by bullets; blasts don't set off
// other grenades — gd-plans/b9/spec.md §3, about 90 % sure). In CS2 a bullet only pushes a dropped grenade, as any gun
// (gd-drop-knock.js does that too, for anything this module doesn't set off).
//
// THE RULE (host only, lan/room.mjs, before the arena's tick so the grenade goes off in the same tick — no client ever
// sees the item and the grenade together): each bullet of the tick (gd-drop-knock.js shotRays: the players' and bots'
// pose records, stopped by the map's bullet layer) is tested against the grenade items on the ground (a ball of 3.5 HU:
// the grenade's hull + 1) and, with SHOOT_LIVE_NADES, the thrown grenades not gone off yet (in flight or lying; OFF by default). A hit:
//   the item leaves the ground and the grenade goes off at its spot as if its fuse ran out — owned by the SHOOTER (the HE's
//   damage and kills, the flash's "blinded by", the fire's burns, the decoy fakes the shooter's gun: kill feed icon,
//   credit and team rules as their own grenade). HE explodes, a molotov / incendiary bursts into fire on the floor under
//   it (its own kind), a flash pops, a smoke starts its cloud, a decoy starts. A live grenade hit is taken over by the
//   shooter the same way. Each goes off once (the item is gone; a live one is marked g.shot).
// How it goes off: a grenade record put in arena-nades.js's list (combat.nades) whose own 64 Hz clock is already past
// every kind's fuse (12 s: the smoke's and decoy's longest wait), so the next nadesTick — the same host tick — takes one
// step from where it lies and sets it off by the ordinary path (arena-nades.js: damage, flash, smoke cells, fire spread,
// decoy shots, sounds and effects on every computer, as a thrown one). No change in arena-nades.js.
// NADE_CHAIN (off): an HE blast (or the C4's wave, gd-c4-blast-host.js) reaching a grenade item sets it off too.
import { NADES, NADE_MS } from './arena-nades.js';
import { defaultPistol } from './weapons-data.js';
import { shotRays, stateOf, boxesOf, blastClear, HU } from './gd-drop-knock.js';
import { itemAt } from './gd-use.js';

// SHOOT_LIVE_NADES (off): thrown grenades are not hit by bullets — the player asked for DROPPED utility only, and CS2 does
// neither; on, an enemy could spray a thrown HE / flash so it goes off at the thrower with his credit. Kept for tests.
export let SHOOT_LIVE_NADES = false; export const NADE_CHAIN = false;
export function setShootLiveNades(on) { SHOOT_LIVE_NADES = !!on; }
export const NADE_SHOT_R = 3.5 * HU;
// The step every kind has gone off by (past the smoke's and decoy's 12 s wait; under arena-nades' 20 s air limit).
export const OFF_STEP = Math.ceil(12000 / (1000 / 64)) + 1;   // (NADE_MS = 1000 / 64: written out — this module is reached through an import cycle before arena-nades.js has run)
const key = n => String(n || 'Engineer').trim().toLowerCase().slice(0, 40) || 'engineer';
const isNade = id => !!NADES[id];
// Set the grenade's clock so it goes off on its next step (arena-nades nadesTick), owned by `by`.
function armNow(game, g, by, now) { const ctl = game.combat?.d?.ctl?.[key(by)]; g.by = String(by).slice(0, 40); if (ctl) g.cb = ctl.n; else delete g.cb; g.n = OFF_STEP; g.at = now - (OFF_STEP + 1) * NADE_MS; g.acc = 0; g.shot = 1; return g; }
// A grenade of `kind` going off at (x, y: the floor under it, z), owned by `by`: pushed into combat.nades.
export function detonateAt(game, kind, x, y, z, by, now = Date.now()) {
  if (!NADES[kind]) return null; const C = game.combat; C.nades ??= []; C.nadeSeq = (C.nadeSeq || 0) + 1;
  const g = { id: 'n' + C.nadeSeq, kind, by: '', x, y: y + .37, z, vx: 0, vy: 0, vz: 0, at: now, n: 0, acc: 0, phase: 'air', still: 0, strength: 'long', rest: 1, item: 1 };
  if (kind === 'decoy') { const team = C.d?.teams?.[key(by)] || null, l = game.arena?.loadout?.[key(by)], bot = (game.arena?.bots || []).find(b => key(b.name) === key(by)); g.gun = bot?.weapon || l?.primary || l?.secondary || defaultPistol(team); g.team = team; g.seed = (C.nadeSeq * 7919 + (now % 100003)) % 2147483646 + 1; }
  armNow(game, g, by, now); C.nades.push(g); return g; }
// Ground item `it` set off (owner `by`): removed from combat.ground, its grenade going off. true when it was a grenade.
export function chainItem(game, it, by, now) { const C = game.combat, i = C?.ground?.indexOf(it) ?? -1; if (i < 0 || !isNade(it.item)) return false; C.ground.splice(i, 1); detonateAt(game, it.item, it.x, +it.y || 0, it.z, by, now); return true; }
const AT = { x: 0, y: 0, z: 0, air: 0 };
// Does the ray (o, d, len) pass within rr of (x, y, z)?
const near = (r, x, y, z, rr) => { const qx = x - r.ox, qy = y - r.oy, qz = z - r.oz, t = qx * r.dx + qy * r.dy + qz * r.dz; if (t < -rr || t > r.len + rr) return false; const px = qx - r.dx * t, py = qy - r.dy * t, pz = qz - r.dz * t; return px * px + py * py + pz * pz <= rr * rr; };
// One host tick: true when anything went off.
export function nadeShotTick(game, players, now = Date.now()) {
  const C = game?.combat; if (game?.mode !== 'arena' || !C || C.d?.paused) return false; const rays = shotRays(game, players, now); let changed = false;
  if (rays.length) {
    for (let i = (C.ground?.length || 0) - 1; i >= 0; i--) { const it = C.ground[i]; if (!isNade(it.item)) continue; const p = itemAt(it, now, AT), cy = p.air ? AT.y : (+it.y || 0) + NADE_SHOT_R;
      const r = rays.find(r => near(r, AT.x, cy, AT.z, NADE_SHOT_R)); if (!r) continue; C.ground.splice(i, 1); detonateAt(game, it.item, AT.x, p.air ? AT.y - .37 : +it.y || 0, AT.z, r.by, now); changed = true; }
    if (SHOOT_LIVE_NADES) for (const g of C.nades || []) { if (g.phase !== 'air' || g.shot || !NADES[g.kind]) continue; const r = rays.find(r => near(r, g.x, g.y, g.z, NADE_SHOT_R)); if (!r) continue; armNow(game, g, r.by, now); changed = true; } }
  if (NADE_CHAIN && C.ground?.length) { const s = stateOf(game), boxes = boxesOf(game); s.chain ??= new Set(); if (s.chain.size > 64) { const live = new Set((C.nades || []).map(n => n.id)); for (const id of s.chain) if (!live.has(id)) s.chain.delete(id); }
    for (const g of C.nades || []) { if (g.kind !== 'he' || g.phase !== 'boom' || s.chain.has(g.id)) continue; s.chain.add(g.id);
      for (const it of [...C.ground]) if (isNade(it.item) && Math.hypot(it.x - g.x, (+it.y || 0) - g.y, it.z - g.z) <= NADES.he.radius && blastClear(boxes, g.x, g.y + HU, g.z, it.x, (+it.y || 0) + NADE_SHOT_R, it.z) && chainItem(game, it, g.cb || g.by, now)) changed = true; } }
  return changed; }
