// Global Defensive · a knife meeting the world, as CS2 shows it (b12 knife). The rules and numbers — pure (the host
// imports it in Node: combat-logic.js knifeFx, gd-drop-knock.js); the drawing and sounds are gd-knife-fx-view.js.
//
// WHAT CS2 DOES (the swing — left slash or right stab, every knife alike: gd-knives.js):
//  · a miss: only the swing's whoosh (the view model's clip sounds; others hear Weapon_Knife.Slash — FILES:
//    game_sounds_weapons.vsndevts, vol 0.3, curve 72 → 352 → 800 HU, position_offset z 60).
//  · the world or an object: Weapon_Knife.HitWall (FILES: knife_hit_01…05, vol 1, mixgroup Weapons, occlusion 1, curve
//    62.9 → 302.9 → 1000 HU, delay 0.09 s — the blade reaching the wall in the swing — played at the swinger's origin
//    + 60 HU: position_offset [0, 0, 60]), the surface's impact sound and effect, and the slash mark — the decal group
//    ManhackCut (FILES: scripts/decalgroups.vdata → materials/decals/manhackcut.vmat / manhackcut2 / manhackcut3, each
//    probability 1: knife_scuff_1 / knife_scuff_1 / knife_scuff_2, DecalWorldWidth 25 HU, DecalWorldHeight 18 / 20 / 18,
//    DecalSizeVariance 6, DecalHeightVariance 4, shader csgo_projected_decals). Which decal a slash gets is Source's own
//    rule (SDK: CBaseEntity::DamageDecal — DMG_SLASH → "ManhackCut", whatever the surface; the knife's damage is
//    DMG_SLASH). The impact sound and particles are the surface's (SDK, CS:GO fx_cs_knifeslash.cpp KnifeSlash →
//    Impact / PerformCustomEffects / PlayImpactSound; CS2: surfaceproperties_impact_effects.txt `effect`, the
//    soundevents' <Surface>.BulletImpact — the same gd-impacts.js / gd-sounds.js tables the bullets use).
//  · a player: Weapon_Knife.Hit for a slash, Weapon_Knife.Stab for a stab (FILES: vol 0.6 / 1.0, offset z 60; SDK:
//    weapon_knife.cpp WeaponSound(bStab ? SPECIAL1 : MELEE_HIT)) and the blood (gd-blood.js, the host's record).
//  · the view model plays its hit clip on any hit, world or body (SDK: CS:GO's SendWeaponAnim(bDidHit ? HITCENTER …);
//    CS2's lighthit / heavyhit clips carry the blade's non-flesh hit sound — Weapon_Knife.Hit.Light, knife_hit_heavy_*).
// WHEN: the trace is made at the click (weapons-data KNIFE hitMs 0, as CS:GO's SwingOrStab); the wall sound carries
// CS2's own 0.09 s delay, and the mark, dust and surface sound come with it (OURS: at the HitWall's moment — CS:GO's
// Smack think "delays the decal a bit", its exact delay not in CS2's files).
// OURS (labelled): how the variance is applied (± half of it, seeded by the hit so every computer draws the same), the
// mark's turn (along the swinger's right on the surface, ± 12°), no mark on a moving or breakable box (a door, a pane,
// a vent — it would float when it moves or breaks; CS2 sticks it to the entity), and a prop gets the HitWall alone.
// LAN: the swinger's own computer draws and plays its hit at once and sends it to the host (/api/combat 'knifefx');
// the host checks it against the swinger's pose (alive, the knife out, in reach, not faster than the knife) and keeps a
// small record on the combat state (combat.kf — as the blood's combat.bl); every other computer draws and plays it from
// that record, where it happened. Cost: one record per world hit (≤ 2.5 a second a player), nothing per frame.
import { KNIFE } from './weapons-data.js';

export const HU = 2.54 / 16.5;
export const HIT_WALL_DELAY = .09;   // FILES: Weapon_Knife.HitWall delay
export const EYE_UP_HU = 60;   // FILES: position_offset z of Weapon_Knife.Slash / Hit / Stab / HitWall (HU over the swinger's origin)
export const CUT = { group: 'ManhackCut', opts: [{ tex: 0, w: 25, h: 18 }, { tex: 0, w: 25, h: 20 }, { tex: 1, w: 25, h: 18 }], wVar: 6, hVar: 4, turn: 12 };   // FILES (decalgroups + manhackcut*.vmat); turn: OURS
export const KF_MS = 1500, KF_MAX = 8;   // records kept (host ms) and at most (as the blood's BLEED_MS / 12)
export const REACH_SLACK = 4;   // units past the attack's reach the host allows (pose lag; ≈ 26 HU) — OURS, as combat-logic BODY_REACH
// SDK (CalculateMeleeDamageForce): the push of a melee hit = damage × ImpulseScale(75, 4) = damage × 300 (kg·in/s);
// the knife's damage on an object as gd-props.js propsKnife: 40 a slash, 65 a stab.
export const MELEE_J_PER_DMG = 300, OBJECT_DMG = { light: 40, heavy: 65 };
export const knifeJ = attack => (attack === 'heavy' || attack === 1 ? OBJECT_DMG.heavy : OBJECT_DMG.light) * MELEE_J_PER_DMG;

// The sound events of a knife hit (gd-sounds.js ids): on the world the HitWall at the swinger and the surface's impact at
// the hit (a prop: the HitWall only); on a player the slash's Hit or the stab's Stab, at the swinger.
export const fleshEvent = heavy => heavy ? 'knife.stab' : 'knife.hit';
export const WALL_EVENT = 'knife.hitwall';

// Where a swing meets the world: from a bulletPath result P (arena-maps.js) along unit d from the eye o, within `range`,
// with the ground plane y = 0 as the bullets' (lab.js traceRemote). → { t, x, y, z, nx, ny, nz, mat, mover } or null.
export function worldHit(P, ox, oy, oz, dx, dy, dz, range, out = {}) {
  if (!P) return null; const fl = dy < -1e-6 ? -oy / dy : Infinity, stop = Number.isFinite(P.stop) ? P.stop : Infinity, t = Math.min(stop, fl);
  if (!(t >= 0) || t > range - 1e-6) return null; const floor = fl < stop, sn = P.stopNormal, b = P.stopBox || P.embedded || null;
  out.t = t; out.x = ox + dx * t; out.y = oy + dy * t; out.z = oz + dz * t;
  if (floor) { out.nx = 0; out.ny = 1; out.nz = 0; } else if (sn) { out.nx = sn[0]; out.ny = sn[1]; out.nz = sn[2]; } else { out.nx = -dx; out.ny = -dy; out.nz = -dz; }
  out.mat = floor ? null : b?.surf || b?.mat || null; out.mover = !floor && b?.mover != null; return out; }

// ── the host's record (combat.kf) ───────────────────────────────────────────────────────────────────────────────────
const r2 = v => Math.round(v * 100) / 100, r3 = v => Math.round(v * 1000) / 1000;
const vec3 = (v, unit) => { if (!Array.isArray(v) || v.length !== 3 || !v.every(Number.isFinite)) return null; if (!unit) return v; const l = Math.hypot(v[0], v[1], v[2]); return l > .5 && l < 1.5 ? [v[0] / l, v[1] / l, v[2] / l] : null; };
export const cleanMat = m => typeof m === 'string' && m.length <= 64 && /^[\w .:/-]*$/.test(m) ? m : null;
// A client's 'knifefx' action checked against the swinger's eye (its pose: x, y, z — y is the eye). → the record's
// fields, or throws (the error is the reply).
export function checkKnifeFx(a, eye) {
  const p = vec3(a?.p), n = vec3(a?.n, true), d = vec3(a?.d, true); if (!p || !n || !d) throw Error('Bad knife hit');
  const heavy = a.a === 'heavy', K = KNIFE[heavy ? 'heavy' : 'light'];
  if (eye && [eye.x, eye.y, eye.z].every(Number.isFinite) && Math.hypot(p[0] - eye.x, p[1] - eye.y, p[2] - eye.z) > K.range + REACH_SLACK) throw Error('Out of reach');
  const rec = { p: [r2(p[0]), r2(p[1]), r2(p[2])], n: [r3(n[0]), r3(n[1]), r3(n[2])], d: [r3(d[0]), r3(d[1]), r3(d[2])], m: cleanMat(a.m) };
  if (heavy) rec.a = 1; if (a.mv) rec.mv = 1; if (a.pr) rec.pr = 1; return rec; }
// Into the combat state's list: the last KF_MS of hits, KF_MAX at most; i rises (as the blood's: max(last + 1, host ms)).
export function pushKnifeFx(C, rec, s, now = Date.now()) {
  const L = C.kf ??= []; while (L.length && (now - L[0].at > KF_MS || L.length >= KF_MAX)) L.shift();
  const r = { i: C.kfI = Math.max((C.kfI || 0) + 1, now), at: now, s, ...rec }; L.push(r); return r; }

// ── the mark (ManhackCut), deterministic per hit ───────────────────────────────────────────────────────────────────
const SS = new Int32Array([1]);
const seed = s => { SS[0] = (s >>> 0) || 1; }, rnd = () => { const S = SS[0] = (SS[0] + 0x6D2B79F5) | 0; let t = Math.imul(S ^ (S >>> 15), 1 | S); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export const cutSeed = (x, y, z) => (Math.imul(Math.round(x * 64) | 0, 73856093) ^ Math.imul(Math.round(y * 64) | 0, 19349663) ^ Math.imul(Math.round(z * 64) | 0, 83492791) ^ 0x5EED) >>> 0;
// The cut on the surface at p (normal n), slashed along d: its centre (lifted off the surface), the half-width axis U
// and half-height axis W (units), the texture cell (0: knife_scuff_1, 1: knife_scuff_2) — into out.
export function cutQuad(px, py, pz, nx, ny, nz, dx, dy, dz, out = { c: [0, 0, 0], u: [0, 0, 0], w: [0, 0, 0], tex: 0, size: [0, 0] }) {
  seed(cutSeed(px, py, pz)); const o = CUT.opts[Math.min(CUT.opts.length - 1, Math.floor(rnd() * CUT.opts.length))];
  const W = (o.w + (rnd() - .5) * CUT.wVar) * HU, H = (o.h + (rnd() - .5) * CUT.hVar) * HU, a = (rnd() * 2 - 1) * CUT.turn * Math.PI / 180;
  let nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
  // the swinger's right: the swing's direction × up (three.js: −z ahead, so right = d × up), projected on the surface
  let rx = -dz, ry = 0, rz = dx; const k = rx * nx + ry * ny + rz * nz; rx -= nx * k; ry -= ny * k; rz -= nz * k; let rl = Math.hypot(rx, ry, rz);
  if (rl < 1e-3) { rx = 1; ry = 0; rz = 0; const k2 = nx; rx -= nx * k2; ry -= ny * k2; rz -= nz * k2; rl = Math.hypot(rx, ry, rz) || 1; }
  rx /= rl; ry /= rl; rz /= rl; const ux = ny * rz - nz * ry, uy = nz * rx - nx * rz, uz = nx * ry - ny * rx;   // (up on the surface: n × right)
  const ca = Math.cos(a), sa = Math.sin(a), hw = W * .5, hh = H * .5, lift = .02 * HU;
  out.c[0] = px + nx * lift; out.c[1] = py + ny * lift; out.c[2] = pz + nz * lift;
  out.u[0] = (rx * ca + ux * sa) * hw; out.u[1] = (ry * ca + uy * sa) * hw; out.u[2] = (rz * ca + uz * sa) * hw;
  out.w[0] = (-rx * sa + ux * ca) * hh; out.w[1] = (-ry * sa + uy * ca) * hh; out.w[2] = (-rz * sa + uz * ca) * hh;
  out.tex = o.tex; out.size[0] = W / HU; out.size[1] = H / HU; return out; }
