// Global Defensive · dropped items under bullets and blasts (b9), host-authoritative like CS2. Guns, the dropped C4, the
// Zeus and grenade items lying on the ground (combat.ground, b5 drop physics) are pushed by the bullets that pass them and
// by HE blasts (and the C4's wave: gd-c4-blast-host.js), tumble and settle again — CS2's weapons are VPhysics props.
//
// THE RULE: the host decides every push. Each tick it reads the players' and bots' new shots (their pose records:
// weapons.js poseShot — the very bullets fired, as gd-props.js reads them for the props), tests each bullet against the
// ground items (a capsule along a lying gun, a ball for a grenade or the bomb; the bullet stopped by the map's bullet
// layer; it flies on through the item — dropped guns are no cover), sums the pushes of the tick per item and turns them
// into a NEW toss from where the item lies (arena-logic.js retossItem: the b5 flight, never into walls or floors, the
// rest pose found as for a drop). Clients replay that toss exactly as a G drop (arena-ui.js): one small record per push,
// nothing per frame. At most one re-toss per item per KNOCK_GAP_MS.
//
// NUMBERS (gd-plans/b9/spec.md §2):
//   mass            CS2's weapon models, PHYS m_flMass (FILES): rifles 4, SG 553 4.5, snipers 5, MGs 6, shotguns 4, SMGs
//                   3.5, pistols 3, Deagle / R8 / Dualies 4, C4 4, Zeus 3, every grenade 3 kg (AUG 4.5, MAG-7 4: OURS)
//   bullet impulse  CS:GO cs_ammodef DamageForce per ammo (SDK, from memory): 2400 (50AE, 7.62, 5.56), 2800 (.338 —
//                   the AWP), 2000 (9 mm, .357 SIG, 5.7 mm), 2100 (.45 ACP), 600 a buckshot pellet; Δv = J / m (in/s = HU/s)
//   blast impulse   Source CalculateExplosiveDamageForce: min(damage × 300, 30000) × 0.85…1.15 (seeded by item and blast),
//                   away from the blast, no falloff in range; HE in its 350 HU with line of sight; the C4 ignores walls
//   caps            2000 HU/s (Source's default max velocity), 30 rad/s spin (gd-props MAX_W)
//   spin            the push at the hit point: ω = (r × J) / I, a rod's I = m L² / 12 across it; a blast ±π rad/s a
//                   axis (SDK RandomAngularImpulse, seeded)
// Cost: a broad-phase distance check per bullet and item, then one closest-points test; ≤ 40 items: well under 0.05 ms a
// tick. No allocation per bullet.
import { ARENA } from './facility-layout.js';
import { ARENA_MAPS, mapBoxes, rayBoxes, segmentClear } from './arena-maps.js';
import { weaponById, shotBase, isFirearm, accOf, shotOffsets, offsetDir } from './weapons-data.js';
import { NADES } from './arena-nades.js';
import { itemAt } from './gd-use.js';
import { knifeJ } from './gd-knife-fx.js';   // (b12 knife: a knife's swing pushes what it meets — CS:GO's melee force, damage × 300)

export const HU = 2.54 / 16.5;
export const MAX_V = 2000 * HU, MAX_W = 30, KNOCK_GAP_MS = 50, MIN_DV = 5 * HU, MAX_SHOT_GAP = 8;
export const BLAST_J_PER_DMG = 300, BLAST_J_MAX = 30000;
// Ammo impulse by weapon id (the gun's m_nPrimaryAmmoType → cs_ammodef DamageForce).
export const AMMO_J = Object.freeze({ pistol: 2000, usps: 2100, p2000: 2000, p250: 2000, fiveseven: 2000, cz75: 2000, tec9: 2000, elite: 2000, deagle: 2400, revolver: 2400,
  mac10: 2100, ump45: 2100, mp9: 2000, mp7: 2000, smg: 2000, bizon: 2000, p90: 2000, shotgun: 600, xm1014: 600, mag7: 600, sawedoff: 600,
  galil: 2400, famas: 2400, ak: 2400, m4: 2400, m4s: 2400, sg553: 2400, aug: 2400, ssg08: 2400, sniper: 2800, scar20: 2400, g3sg1: 2400, lmg: 2400, negev: 2400 });
export const ammoJ = w => AMMO_J[w?.id] ?? (w?.pellets > 1 ? 600 : 2400);
// Mass (kg) by item id.
const KIND_KG = { rifle: 4, sniper: 5, lmg: 6, shotgun: 4, smg: 3.5, pistol: 3 };
export const ITEM_KG = Object.freeze({ sg553: 4.5, aug: 4.5, deagle: 4, revolver: 4, elite: 4, c4: 4, zeus: 3, he: 3, flash: 3, smoke: 3, decoy: 3, molotov: 3, incendiary: 3 });
export const itemKg = id => ITEM_KG[id] ?? KIND_KG[weaponById(id)?.kind] ?? 3;
// The item's shape, game units: [ahead (muzzle), behind, radius] — a gun lying along its yaw (arena-logic LIE's lengths),
// a ball for a grenade (3.5 HU: its hull + 1, spec §3) or the bomb.
const LIE_LEN = { pistol: [1.4, .6], smg: [2.9, 1.9], rifle: [3.8, 2.3], sniper: [5.4, 2.4], shotgun: [4.2, 2.3], lmg: [4.4, 2.6] };
export const NADE_HIT_R = 3.5 * HU, GUN_R = 4 * HU, BOMB_R = 6 * HU;
export function itemShape(id, out = [0, 0, 0]) { const L = LIE_LEN[weaponById(id)?.kind];
  if (L && id !== 'zeus') { out[0] = L[0]; out[1] = L[1]; out[2] = GUN_R; } else { out[0] = out[1] = 0; out[2] = id === 'c4' ? BOMB_R : id === 'zeus' ? GUN_R : NADE_HIT_R; } return out; }
// Closest approach between the ray o + t·d (t in [0, len], d unit) and the segment a→b: writes [t along the ray, s along
// the segment 0…1, distance²] into out.
export function raySegment(ox, oy, oz, dx, dy, dz, len, ax, ay, az, bx, by, bz, out) {
  const ex = bx - ax, ey = by - ay, ez = bz - az, wx = ox - ax, wy = oy - ay, wz = oz - az, b = dx * ex + dy * ey + dz * ez, c = ex * ex + ey * ey + ez * ez, d = dx * wx + dy * wy + dz * wz, e = ex * wx + ey * wy + ez * wz;
  let t, s; if (c < 1e-12) { s = 0; t = -d; } else { const den = c - b * b; t = den > 1e-12 ? (b * e - c * d) / den : 0; t = t < 0 ? 0 : t > len ? len : t; s = (b * t + e) / c; if (s < 0) { s = 0; t = -d; } else if (s > 1) { s = 1; t = b - d; } }
  t = t < 0 ? 0 : t > len ? len : t; s = c < 1e-12 ? 0 : Math.max(0, Math.min(1, (b * t + e) / c));
  const px = ox + dx * t - (ax + ex * s), py = oy + dy * t - (ay + ey * s), pz = oz + dz * t - (az + ez * s); out[0] = t; out[1] = s; out[2] = px * px + py * py + pz * pz; return out; }
const SH = [0, 0, 0], RS = [0, 0, 0], AT = { x: 0, y: 0, z: 0, air: 0 };
// Where item `it` is now and its axis: into o = { cx, cy, cz, ax, az, ahead, behind, r }. false: unknown.
function pose(it, now, o) { itemShape(it.item, SH); const p = itemAt(it, now, AT); if (!p || !Number.isFinite(AT.x + AT.y + AT.z)) return false;
  o.ahead = SH[0]; o.behind = SH[1]; o.r = SH[2]; o.cx = AT.x; o.cz = AT.z; o.cy = AT.air ? AT.y : (+it.y || 0) + o.r; const yaw = +it.yaw || 0; o.ax = -Math.sin(yaw); o.az = -Math.cos(yaw); o.air = !!AT.air; return true; }
// A bullet along (o, d, len) against item it: the hit [t along the ray, u along the item axis (units from its middle)] or null.
const PO = { cx: 0, cy: 0, cz: 0, ax: 0, az: 0, ahead: 0, behind: 0, r: 0, air: false };
export function rayItem(it, ox, oy, oz, dx, dy, dz, len, now, out = [0, 0]) { if (!pose(it, now, PO)) return null; const P = PO;
  { const qx = P.cx - ox, qy = P.cy - oy, qz = P.cz - oz, t = qx * dx + qy * dy + qz * dz, reach = P.ahead + P.behind + P.r + 1; if (t < -reach || t > len + reach) return null; const px = qx - dx * t, py = qy - dy * t, pz = qz - dz * t; if (px * px + py * py + pz * pz > reach * reach) return null; }   // (broad phase)
  raySegment(ox, oy, oz, dx, dy, dz, len, P.cx - P.ax * P.behind, P.cy, P.cz - P.az * P.behind, P.cx + P.ax * P.ahead, P.cy, P.cz + P.az * P.ahead, RS);
  if (RS[2] > P.r * P.r) return null; out[0] = RS[0]; out[1] = -P.behind + (P.ahead + P.behind) * RS[1]; return out; }

// ── The shots of this tick (players' and bots' pose records, as gd-props reads them), once per game and host tick ──
const STATE = new WeakMap();
export function stateOf(game) { const C = game.combat; let s = STATE.get(C); if (!s) STATE.set(C, s = { now: -1, rays: [], n: 0, seen: new Map(), booms: new Set(), round: null, dir: [0, 0, 0], bd: [0, 0, 0], offs: new Float64Array(64), acc: new Map() }); return s; }
export const boxesOf = game => { const m = ARENA_MAPS[game?.arena?.map]; return m?.solids ? mapBoxes(m, ARENA.cx, ARENA.cz) : null; };
// The bullets fired since the last call (a call again in the same `now` returns the same list): [{ by, w, ox, oy, oz, dx,
// dy, dz, len, J }]. The ray objects are reused between ticks.
export function shotRays(game, players, now) {
  const s = stateOf(game); if (s.now === now) return s.rays.slice(0, s.n); s.now = now; s.n = 0; const boxes = boxesOf(game);
  for (const p of players || []) { const q = p?.pose, sh = q?.shot, nn = sh?.n; if (!Number.isFinite(nn)) continue; const was = s.seen.get(p.name); s.seen.set(p.name, nn);
    if (was === undefined || nn <= was || nn - was > MAX_SHOT_GAP || !Number.isFinite(q.x + q.y + q.z) || p.loading) continue; const w = weaponById(sh.w || q.weapon); if (!w || !isFirearm(w)) continue;
    // (the gun's own fire rate: a token bucket per shooter — at most 3 banked, refilled at 1.25 × the gun's rate; the room already
    //  holds sh.w / q.weapon to the guns the host says the player owns, so a modified client can't push or set off items faster
    //  or harder than its real gun could)
    const bk = (s.bk ??= new Map()).get(p.name) || { c: 3, t: now }, rate = Math.max(30, +w.rateMs || 100); bk.c = Math.min(3, bk.c + Math.max(0, now - bk.t) * 1.25 / rate); bk.t = now; s.bk.set(p.name, bk); const take = Math.min(3, nn - was, Math.floor(bk.c)); if (take < 1) continue; bk.c -= take;
    const pu = Array.isArray(sh.pu) ? sh.pu : null, sp = Number.isFinite(sh.sp) ? sh.sp : +sh.pitch || 0, yaw = Number.isFinite(sh.yaw) ? sh.yaw : +q.yaw || 0, d = shotBase(sp, yaw, pu ? +pu[0] || 0 : 0, pu ? +pu[1] || 0 : 0, s.dir);
    const o = Array.isArray(sh.o) && sh.o.length === 3 && Number.isFinite(sh.o[0] + sh.o[1] + sh.o[2]) && Math.hypot(sh.o[0] - q.x, sh.o[2] - q.z) < 40 ? sh.o : null;
    const ox = o ? o[0] : q.x, oy = o ? o[1] : q.y, oz = o ? o[2] : q.z, reach = w.reach > 0 ? w.reach : w.range > 0 ? w.range : 400, J = ammoJ(w), ia = Number.isFinite(sh.ia) ? sh.ia : 0, spread = accOf(w, !!sh.sc)?.spread || 0;
    for (let c = take; c > 0; c--) { const nb = shotOffsets(w, nn - c + 1, ia, spread, s.offs);
      for (let i = 0; i < nb; i++) { offsetDir(d, s.offs[2 * i], s.offs[2 * i + 1], s.bd); const r = s.rays[s.n] ??= { by: '', w: '', ox: 0, oy: 0, oz: 0, dx: 0, dy: 0, dz: 0, len: 0, J: 0 }; s.n++;
        r.by = p.name; r.w = w.id; r.ox = ox; r.oy = oy; r.oz = oz; r.dx = s.bd[0]; r.dy = s.bd[1]; r.dz = s.bd[2]; r.J = J; r.len = boxes ? Math.min(reach, rayBoxes(boxes, ox, oy, oz, r.dx, r.dy, r.dz, reach)) : reach; } } }
  return s.rays.slice(0, s.n); }

// ── Pushes ──
let retoss = null;   // (arena-logic.js installs its retossItem: (game, index, fly, now) → the new id)
export function setRetoss(fn) { retoss = typeof fn === 'function' ? fn : null; }
const hash = s => { let h = 2166136261; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h; };
const rnd01 = (seed, k) => { let h = (seed ^ Math.imul(k + 1, 0x9e3779b1)) >>> 0; h ^= h << 13; h >>>= 0; h ^= h >>> 17; h ^= h << 5; h >>>= 0; return h / 4294967296; };
// A pending push of item `id`: velocity (units/s) and spin (rad/s about the item's own x, world y, its z), summed in a tick.
function acc(s, id) { let a = s.acc.get(id); if (!a) s.acc.set(id, a = { vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, n: 0 }); return a; }
// A bullet's push on item it: impulse J (kg·in/s) along the unit direction d at u units along the item's axis from its middle.
export function knockShot(it, dx, dy, dz, J, u, a = { vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, n: 0 }) {
  const m = itemKg(it.item), dv = J / m * HU; a.vx += dx * dv; a.vy += dy * dv; a.vz += dz * dv;
  itemShape(it.item, SH); const L = (SH[0] + SH[1]) / HU, yaw = +it.yaw || 0, axx = -Math.sin(yaw), axz = -Math.cos(yaw);
  if (L > 1) { const I = m * L * L / 12, r = u / HU;   // (r × J with r along the axis (axx, 0, axz): its y part spins the yaw, the part across tips it end over end)
    const ty = r * (axz * dx - axx * dz) * J, tl = r * dy * J; a.wy += ty / I; a.wx += tl / I; }
  a.n++; return a; }
// A blast's push: impulse J away from (bx, by, bz) on item it (its middle at cy), spin seeded by the item and the blast.
export function knockBlast(it, bx, by, bz, cy, J, seed, a = { vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, n: 0 }) {
  let dx = it.x - bx, dy = cy - by, dz = it.z - bz; const l = Math.hypot(dx, dy, dz); if (l < 1e-6) { dx = 0; dy = 1; dz = 0; } else { dx /= l; dy /= l; dz /= l; }
  const h = hash(it.id + '|' + seed), j = J * (.85 + .3 * rnd01(h, 0)), dv = j / itemKg(it.item) * HU; a.vx += dx * dv; a.vy += dy * dv; a.vz += dz * dv;
  a.wx += (rnd01(h, 1) * 2 - 1) * Math.PI; a.wy += (rnd01(h, 2) * 2 - 1) * Math.PI; a.wz += (rnd01(h, 3) * 2 - 1) * Math.PI; a.n++; return a; }
export const blastJ = dmg => Math.min(dmg * BLAST_J_PER_DMG, BLAST_J_MAX);
const cap = (v, m) => v > m ? m : v < -m ? -m : v;
// The new toss for item it from a summed push a (null: too small). Starts where it lies, its lying pose (k: 1 — the
// client starts the tumble from it), with the push's spin (sp).
export function knockFly(it, a, now) { let { vx, vy, vz } = a; const sp = Math.hypot(vx, vy, vz); if (!(sp >= MIN_DV)) return null; if (sp > MAX_V) { const k = MAX_V / sp; vx *= k; vy *= k; vz *= k; }
  const air = itemAt(it, now, AT) && AT.air, r3 = v => Math.round(v * 1000) / 1000;
  return { x: r3(air ? AT.x : it.x), y: r3(air ? AT.y : (+it.y || 0) + .37), z: r3(air ? AT.z : it.z), vx: r3(vx), vy: r3(vy), vz: r3(vz), w: r3(+it.yaw || 0), ...(air ? {} : { k: 1 }), sp: [r3(cap(a.wx, MAX_W)), r3(cap(a.wy, MAX_W)), r3(cap(a.wz, MAX_W))] }; }
// Every pending push of this tick: one re-toss per item (not one re-tossed in the last KNOCK_GAP_MS). The new ids by old id.
export function flushKnocks(game, now) { const s = stateOf(game), C = game.combat, out = new Map(); if (!s.acc.size || !C?.ground?.length || !retoss) { s.acc.clear(); return out; }
  for (const [id, a] of s.acc) { const i = C.ground.findIndex(x => x.id === id); if (i < 0) continue; const it = C.ground[i]; if (it.kb && now - it.at < KNOCK_GAP_MS) continue;
    const fly = knockFly(it, a, now); if (!fly) continue; const nid = retoss(game, i, fly, now); if (nid) out.set(id, nid); }
  s.acc.clear(); return out; }
// Queue a push (C4 wave arrivals: gd-c4-blast-host.js).
export function queueBlast(game, it, bx, by, bz, J, seed) { const s = stateOf(game); itemShape(it.item, SH); return knockBlast(it, bx, by, bz, (+it.y || 0) + SH[2], J, seed, acc(s, it.id)); }
// Clear between two points for a blast (CS2's surfaces that stop sight, else the map's boxes).
const FN = new Float64Array(3);
export function blastClear(boxes, ax, ay, az, bx, by, bz) { if (!boxes) return true; const M = boxes.nadeMesh; if (M?.first) { const w = M.first(ax, ay, az, bx, by, bz, true, FN); if (w <= 1) return false; for (const b of boxes.movers || []) { if (b.off) continue; if (segBox(b, ax, ay, az, bx, by, bz)) return false; } return true; } return segmentClear(boxes, ax, ay, az, bx, by, bz); }
function segBox(b, ax, ay, az, bx, by, bz) { let t0 = 0, t1 = 1; const d = [bx - ax, by - ay, bz - az], o = [ax, ay, az], lo = [b.minX, b.y0, b.minZ], hi = [b.maxX, b.y1, b.maxZ];
  for (let k = 0; k < 3; k++) { if (Math.abs(d[k]) < 1e-12) { if (o[k] <= lo[k] || o[k] >= hi[k]) return false; continue; } let u = (lo[k] - o[k]) / d[k], v = (hi[k] - o[k]) / d[k]; if (u > v) { const t = u; u = v; v = t; } if (u > t0) t0 = u; if (v < t1) t1 = v; if (t0 >= t1) return false; } return true; }

// One host tick (lan/room.mjs, before the arena's tick): the bullets of this tick and the HE blasts that went off push
// the items on the ground. True when an item moved (the frame must go out).
const HIT = [0, 0], KNIFE_PROBE = 64 * HU;   // (b12 knife: the slash's reach, weapons-data KNIFE.light — 64 HU)
export function dropKnockTick(game, players, now = Date.now()) {
  const C = game?.combat; if (game?.mode !== 'arena' || !C || C.d?.paused) return false; const s = stateOf(game);
  const rk = (C.d?.round?.id ?? '') + '|' + (C.d?.match ?? game.arena?.match ?? ''); if (s.round !== rk) { s.round = rk; s.booms.clear(); s.acc.clear(); }
  const rays = shotRays(game, players, now); if (!C.ground?.length) return false;
  for (const r of rays) for (const it of C.ground) { if (!rayItem(it, r.ox, r.oy, r.oz, r.dx, r.dy, r.dz, r.len, now, HIT)) continue; knockShot(it, r.dx, r.dy, r.dz, r.J, HIT[1], acc(s, it.id)); }
  // (b12 knife) A knife's swing that met the world (the host's checked records, combat.kf — gd-knife-fx.js): an item lying on
  // its last KNIFE_PROBE units before the hit is pushed along the swing (SDK CalculateMeleeDamageForce: 40 / 65 × 300).
  for (const r of C.kf || []) { if (!(+r.i > (s.kfI ?? -1))) continue; s.kfI = +r.i; if (r.pr || !Array.isArray(r.p) || !Array.isArray(r.d)) continue; const L = KNIFE_PROBE, ox = r.p[0] - r.d[0] * L, oy = r.p[1] - r.d[1] * L, oz = r.p[2] - r.d[2] * L;
    for (const it of C.ground) { if (!rayItem(it, ox, oy, oz, r.d[0], r.d[1], r.d[2], L + .5, now, HIT)) continue; knockShot(it, r.d[0], r.d[1], r.d[2], knifeJ(r.a), HIT[1], acc(s, it.id)); } }
  // HE blasts: each of the host's grenades once, as it goes off — every item it sees within its 350 HU.
  const boxes = boxesOf(game);
  for (const g of C.nades || []) { if (g.kind !== 'he' || g.phase !== 'boom' || s.booms.has(g.id)) continue; s.booms.add(g.id); if (s.booms.size > 64) { const live = new Set((C.nades || []).map(n => n.id)); for (const id of s.booms) if (!live.has(id)) s.booms.delete(id); }   /* (deathmatch never changes round: forget grenades that are gone) */ const R = NADES.he.radius, J = blastJ(NADES.he.dmg);
    for (const it of C.ground) { itemShape(it.item, SH); const cy = (+it.y || 0) + SH[2]; if (Math.hypot(it.x - g.x, cy - g.y, it.z - g.z) > R) continue; if (!blastClear(boxes, g.x, g.y + HU, g.z, it.x, cy, it.z)) continue; knockBlast(it, g.x, g.y, g.z, cy, J, g.id, acc(s, it.id)); } }
  return flushKnocks(game, now).size > 0; }
