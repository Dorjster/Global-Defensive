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

// ── b13 knifedecal: the mark laid on the surface it cuts, not a card in the air ─────────────────────────────────────
// CS2 draws ManhackCut with csgo_projected_decals (FILES: manhackcut*.vmat — F_NORMAL_MAP 1, F_SAMPLE_LIGHTMAP 1,
// g_flDecalZAlphaScale 0.01): a box projected on whatever is under it, so the mark lies on the wall, takes the map's
// light, never hangs past an edge and shows only where there is surface. Ours (one instanced quad, no depth pass): at
// placement the mark is fitted to CS2's own triangles (the map file's nadeMesh: `probe` = its first(), sightOnly = the
// surfaces that stop sight). OURS, labelled:
//  · the surface under the hit: a short probe along −n (from FIT.front HU in front to FIT.back behind) on the surfaces
//    that stop sight → the mark's plane and normal (the collision box's face may sit a little off the drawn wall). Only
//    a see-through surface there (a grate, a fence, a grenade clip — sight 0) → no mark: CS2's projection would land on
//    the bars only, ours would span the holes. Nothing there at all (a box the triangles do not have) → no mark either.
//  · clipped to the face: from the centre out along ±U (FIT.U) and ±W (FIT.W) each sample must find a surface facing
//    the same way (|cos| ≥ FIT.cos) within the probe's depth; the first that does not stops that side (the picture is
//    cut there, never squeezed: the quad's corners and its UVs move together). Then each corner of the kept rectangle
//    is tried and pulled in one step on both its sides while it misses (FIT.tries). Narrower than FIT.minU of the width
//    or FIT.minW of the height (the scuff's streaks fill the middle band, rows 0.43…0.57 of knife_scuff_1 — FILES) →
//    no mark (a rail, a pipe, a thin edge).
export const FIT = { front: 1.5, back: 3, edgeFront: 1, edgeBack: 1.5, U: [.2, .4, .6, .8, 1], W: [.15, .3, .6, 1], cos: .9, tries: 3, minU: .5, minW: .2, sun: 3000, visFront: 3, visBack: 3 };
const PF = new Float64Array(4);
// probe(ax, ay, az, bx, by, bz, sightOnly, out) → the fraction of a→b where it first crosses a surface (> 1 / Infinity:
// none; null: the map has no triangles) and that surface's unit normal into out (either way round). Q: cutQuad's (its c, u, w are changed: the centre
// moved onto the surface, the axes turned into its plane). crop ← [u0, u1, v0, v1] (−1…1 of the half axes).
// → 1 fitted, 0 no probe (the mark as placed), −1 no mark.
//  · onto the DRAWN surface (b13, run 3 — measured on Dust II: the collision triangles sit 3 cm in front of a drawn stone
//    wall, burying the mark, and 2 HU in front of a drawn plank, floating it): vis(ax…bz, out) — the map's visual
//    triangles' first crossing (as probe) — is tried once along −n through the fitted centre (FIT.visFront HU in front to
//    FIT.visBack behind); a drawn face there turned the same way (|cos| ≥ FIT.cos) moves the mark onto it, after the
//    edges were found on the collision. No vis / nothing drawn there: as fitted. (CS2 projects into the depth buffer:
//    the drawn surface is what it lands on.)
export function fitCut(Q, probe, crop, vis = null) {
  crop[0] = -1; crop[1] = 1; crop[2] = -1; crop[3] = 1; Q.vis = null; if (typeof probe !== 'function') return 0;   // (Q.vis ← how far the drawn surface moved the mark along n, HU·m: null not tried / not found)
  const c = Q.c, u = Q.u, w = Q.w; let nx = u[1] * w[2] - u[2] * w[1], ny = u[2] * w[0] - u[0] * w[2], nz = u[0] * w[1] - u[1] * w[0]; const nl = Math.hypot(nx, ny, nz); if (!(nl > 0)) return -1; nx /= nl; ny /= nl; nz /= nl;
  const f = FIT.front * HU, b = FIT.back * HU, ax = c[0] + nx * f, ay = c[1] + ny * f, az = c[2] + nz * f, bx = c[0] - nx * b, by = c[1] - ny * b, bz = c[2] - nz * b;
  const t = probe(ax, ay, az, bx, by, bz, true, PF); if (t === null) return 0;   // (null: no triangles on this map — a built-in one: the mark as placed)
  if (!(t <= 1)) return -1;   // (nothing that stops sight under it: see-through only, or no surface)
  let mx = PF[0], my = PF[1], mz = PF[2]; const ml = Math.hypot(mx, my, mz) || 1; mx /= ml; my /= ml; mz /= ml; if (mx * nx + my * ny + mz * nz < 0) { mx = -mx; my = -my; mz = -mz; }
  if (mx * nx + my * ny + mz * nz < .7) return -1;   // (an edge or a corner under the hit: no face to lie on)
  // onto the surface: the centre to the crossing (+ the same lift), the axes into the found plane (lengths kept)
  const lift = .02 * HU, px = ax + (bx - ax) * t, py = ay + (by - ay) * t, pz = az + (bz - az) * t; c[0] = px + mx * lift; c[1] = py + my * lift; c[2] = pz + mz * lift;
  for (const a of [u, w]) { const L = Math.hypot(a[0], a[1], a[2]), k = a[0] * mx + a[1] * my + a[2] * mz; a[0] -= mx * k; a[1] -= my * k; a[2] -= mz * k; const L2 = Math.hypot(a[0], a[1], a[2]) || 1; a[0] *= L / L2; a[1] *= L / L2; a[2] *= L / L2; }
  { const k = u[0] * w[0] + u[1] * w[1] + u[2] * w[2], Lu = Math.hypot(u[0], u[1], u[2]), Lw = Math.hypot(w[0], w[1], w[2]); if (Lu > 0 && Lw > 0) { const s = k / (Lu * Lu); w[0] -= u[0] * s; w[1] -= u[1] * s; w[2] -= u[2] * s; const L2 = Math.hypot(w[0], w[1], w[2]) || 1; w[0] *= Lw / L2; w[1] *= Lw / L2; w[2] *= Lw / L2; } }
  const ef = FIT.edgeFront * HU, eb = FIT.edgeBack * HU;
  const ok = (su, sw) => { const qx = c[0] + u[0] * su + w[0] * sw, qy = c[1] + u[1] * su + w[1] * sw, qz = c[2] + u[2] * su + w[2] * sw;
    const r = probe(qx + mx * ef, qy + my * ef, qz + mz * ef, qx - mx * eb, qy - my * eb, qz - mz * eb, true, PF); if (!(r <= 1)) return false;
    const l = Math.hypot(PF[0], PF[1], PF[2]) || 1; return Math.abs(PF[0] * mx + PF[1] * my + PF[2] * mz) / l >= FIT.cos; };
  const side = (S, du, dw) => { let e = 0; for (const s of S) { if (!ok(du * s, dw * s)) break; e = s; } return e; };
  let u1 = side(FIT.U, 1, 0), u0 = side(FIT.U, -1, 0), w1 = side(FIT.W, 0, 1), w0 = side(FIT.W, 0, -1);
  const down = (S, e) => { const i = S.indexOf(e); return i > 0 ? S[i - 1] : 0; };
  for (const [su, sw] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) for (let k = 0; k < FIT.tries; k++) { const eu = su > 0 ? u1 : u0, ew = sw > 0 ? w1 : w0; if (!eu || !ew || ok(su * eu, sw * ew)) break;
    if (su > 0) u1 = down(FIT.U, u1); else u0 = down(FIT.U, u0); if (sw > 0) w1 = down(FIT.W, w1); else w0 = down(FIT.W, w0); }
  if ((u0 + u1) / 2 < FIT.minU || (w0 + w1) / 2 < FIT.minW) return -1;
  if (typeof vis === 'function') { const vf = FIT.visFront * HU, vb = FIT.visBack * HU, sx = c[0] + mx * (vf - lift), sy = c[1] + my * (vf - lift), sz = c[2] + mz * (vf - lift); const r = vis(sx, sy, sz, sx - mx * (vf + vb), sy - my * (vf + vb), sz - mz * (vf + vb), PF);
    if (r !== null && r <= 1 && r >= 0) { const l = Math.hypot(PF[0], PF[1], PF[2]) || 1; if (Math.abs(PF[0] * mx + PF[1] * my + PF[2] * mz) / l >= FIT.cos) { const d = r * (vf + vb); c[0] = sx - mx * d + mx * lift; c[1] = sy - my * d + my * lift; c[2] = sz - mz * d + mz * lift; Q.vis = vf - d; } } }
  crop[0] = -u0; crop[1] = u1; crop[2] = -w0; crop[3] = w1; return 1; }
// The light the cut's relief is shaded by (OURS — CS2 reads its directional lightmap there, F_SAMPLE_LIGHTMAP; ours
// has no lightmap at a decal): the sun when it reaches the mark (a probe towards it, FIT.sun HU, on the surfaces that
// stop sight) and the surface faces it, else the sky from above. out ← [Lt·T, Lt·B, Lt·N, share]: the light in the
// mark's own frame (T = U, B = W, N = U × W) and how much of the light comes from that direction.
export function cutLight(Q, sunDir, probe, out) {
  const u = Q.u, w = Q.w, c = Q.c, Lu = Math.hypot(u[0], u[1], u[2]) || 1, Lw = Math.hypot(w[0], w[1], w[2]) || 1, tx = u[0] / Lu, ty = u[1] / Lu, tz = u[2] / Lu, bx = w[0] / Lw, by = w[1] / Lw, bz = w[2] / Lw;
  const nx = ty * bz - tz * by, ny = tz * bx - tx * bz, nz = tx * by - ty * bx; let lx, ly, lz, share = .5;
  const sl = sunDir ? Math.hypot(sunDir[0], sunDir[1], sunDir[2]) : 0, sx = sl ? sunDir[0] / sl : 0, sy = sl ? sunDir[1] / sl : 0, sz = sl ? sunDir[2] / sl : 0;
  let lit = sl > 0 && sx * nx + sy * ny + sz * nz > .05;
  if (lit && typeof probe === 'function') { const o = .5 * HU, d = FIT.sun * HU; const r = probe(c[0] + nx * o, c[1] + ny * o, c[2] + nz * o, c[0] + sx * d, c[1] + sy * d, c[2] + sz * d, true, PF); lit = r === null || !(r <= 1); }
  if (lit) { lx = sx; ly = sy; lz = sz; share = .8; }
  else { lx = nx * .5; ly = 1 + ny * .5; lz = nz * .5; const l = Math.hypot(lx, ly, lz) || 1; lx /= l; ly /= l; lz /= l; if (lx * nx + ly * ny + lz * nz < .2) { lx = nx; ly = ny; lz = nz; } }   // (a ceiling: from below, along its normal)
  out[0] = lx * tx + ly * ty + lz * tz; out[1] = lx * bx + ly * by + lz * bz; out[2] = lx * nx + ly * ny + lz * nz; out[3] = share; return lit; }
