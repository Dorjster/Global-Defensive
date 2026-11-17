// Global Defensive · the planted C4's blast (b9): CS2's damage numbers, its expanding wave and the red death screen.
// Pure numbers, shared by the host (gd-c4-blast-host.js: who is hurt, when, how much) and every client (gd-c4-wave-view.js:
// the wave drawn from the same front). Units: game units unless a name says HU (1 HU = 2.54 / 16.5 game units).
//
// WHERE THE NUMBERS COME FROM (gd-plans/b9/spec.md; FILES = the user's CS2 install, SDK = the public Source / CS:GO
// code from memory, REC = the user's screen recording "NEW CS2 UPDATE C4 Explosion Wave", OURS = a choice made here):
//   damage D            each map's info_map_parameters.bombradius (FILES: entities/default_ents.vents_c) — dust2 700,
//                       mirage / nuke / ancient / overpass 650, inferno / cache 600, anubis 450; our own maps the
//                       engine default 500
//   range R = 3.5 · D   SDK planted_c4.cpp ("changed to 3.5 from 3.0 for CS:GO")
//   falloff             SDK RadiusDamage: D · exp(−d² / 2σ²), σ = R / 3 — d from the bomb to the body's centre, 3D
//   walls               SDK: the bomb's RadiusDamage ignores the world ("IGNORE THE WORLD!!") — no line-of-sight test
//   armour              SDK CCSPlayer::OnTakeDamage, no weapon: ratio .5, bonus .5 — kevlar halves it, the vest loses
//                       half of what it stopped (weapons-data hitDamage with ap .5, as GD's guns)
//   wave front          FILES particles/explosions_fx/explosion_c4_distort01d_1k.vpcf: radius 6 × (37.5 → 300) =
//                       225 → 1800 HU over its 0.75 s life, linear → r(t) = 225 + 2100 t HU (REC: ~1300 HU in 0.43–0.53 s)
//   when it hurts       REC: a player ~1300 HU away dies ~0.6 s after the flash, the round already won — each body is
//                       hurt when the front reaches it (arriveAt); old CS:GO hurt everyone at once
//   red screen          FILES particles/explosions_fx/explosion_screen_c4_red.vpcf: red, 20 % grey, alpha .784, in .1 s,
//                       life 6.6 s, out .5 s
export const HU = 2.54 / 16.5;
export const C4_MAP_DMG = Object.freeze({ dust2: 700, mirage: 650, nuke: 650, ancient: 650, overpass: 650, inferno: 600, cache: 600, anubis: 450 });
export const C4_DEFAULT_DMG = 500;
export const C4_RANGE_K = 3.5, C4_ARMOR = Object.freeze({ ap: .5 });   // (the armour ratio as weapons-data's `ap`: half through the vest)
export const BODY_MID_HU = 36;   // (the body's centre over its feet: Source's BodyTarget / WorldSpaceCenter, 72 HU hull)
// The blast of the bomb on map `mapId`: { D (damage at the bomb), R (HU), sigma (HU) }.
export function c4Blast(mapId) { const D = C4_MAP_DMG[mapId] ?? C4_DEFAULT_DMG, R = C4_RANGE_K * D; return { D, R, sigma: R / 3 }; }
// The bomb going off (arena-defuse.js): the round's boom record { x, y, z, at (host ms), D, done (keys hurt) }.
export function c4Boom(game, p, now) { const { D } = c4Blast(game?.arena?.map); return { x: +(+p.x).toFixed(3), y: +(+(p.y || 0)).toFixed(3), z: +(+p.z).toFixed(3), at: Math.round(now), D, done: [] }; }
// Damage before armour at dHU Hammer units (0 past the range), rounded as CS2 shows it.
export function c4Raw(dHU, D = C4_DEFAULT_DMG) { const R = C4_RANGE_K * D, s = R / 3; if (!(dHU >= 0) || dHU > R) return 0; return Math.round(D * Math.exp(-dHU * dHU / (2 * s * s))); }
// What a body takes at dHU with `armor` ({ kevlar, helmet } or null): { hp, armorLoss, raw }. hitDamage: weapons-data's
// own armour rule, passed in (keeps this module free of the weapon tables for the client).
export function c4Damage(dHU, armor, D = C4_DEFAULT_DMG, hitDamage = null) {
  const raw = c4Raw(dHU, D); if (raw <= 0) return { hp: 0, armorLoss: 0, raw: 0 };
  const kev = armor?.kevlar || 0; if (!(kev > 0)) return { hp: raw, armorLoss: 0, raw };
  if (hitDamage) { const r = hitDamage(C4_ARMOR, 'chest', 0, 1, armor, raw); return { hp: r.hp, armorLoss: r.armor, raw }; }
  let hp = Math.round(raw * C4_ARMOR.ap), lost = (raw - hp) * .5; if (lost > kev) { lost = kev; hp = raw - kev * 2; } return { hp: Math.max(1, hp), armorLoss: Math.ceil(lost - 1e-9), raw }; }
// The wave (CS2's explosion_c4_distort01d_1k): its front, sprite life, refraction and tint.
export const WAVE = Object.freeze({ r0: 225, v: 2100, spriteLife: .75, refract: -.5, tint: [255, 195, 158], alpha: .25, fadeBias: .667, smear: .25, smearLow: .15, expo: .12, expoLife: .3 });
// The front's radius in HU, t seconds after the blast (none before it).
export const waveRadius = tSec => tSec < 0 ? 0 : WAVE.r0 + WAVE.v * tSec;
// When (host ms) the front reaches something dHU away from a bomb that went off at boomAt (host ms).
export const arriveAt = (boomAt, dHU) => boomAt + Math.max(0, dHU - WAVE.r0) / WAVE.v * 1000;
// 3D distance (HU) from the bomb (x, y = its floor, z) to a body standing with its feet at fy.
export const bodyDistHU = (b, x, fy, z) => Math.hypot(x - b.x, fy + BODY_MID_HU * HU - (b.y || 0), z - b.z) / HU;
// The arrival list: bodies [{ name, x, z, fy }] → [{ name, d (HU), at (host ms) }] in the order the front reaches them,
// only those inside the range.
export function c4Pending(boom, bodies) { const R = C4_RANGE_K * (boom.D ?? C4_DEFAULT_DMG), out = [];
  for (const t of bodies || []) { const d = bodyDistHU(boom, t.x, t.fy ?? 0, t.z); if (d <= R) out.push({ name: t.name, d, at: arriveAt(boom.at, d) }); }
  return out.sort((a, b) => a.at - b.at); }
// The red death screen (explosion_screen_c4_red): alpha .784 of red with 20 % grey; in .1 s, held to 6.6 s, out .5 s.
// SCALE: how much of it our multiply layer shows over the death cam's own #ff9494 (FITTED to REC: the frame's luma
// 133 → 85 with both — CS2 draws the particle in its own blend, not in the files).
// SOLO: once the death cam's tint is gone (it ends with the cam, ~3 s; the recording stays red to 9 s+), the layer alone
// at full opacity in this colour gives REC's frame: grey 133 → R 110 / G 74 (luma 85, Cr 146) — multiply (.83, .56, .56).
export const RED = Object.freeze({ a: .784, in: .1, life: 6.6, out: .5, rgb: [255, 51, 51], scale: .25, solo: [212, 143, 143] });
export function redAlpha(tSec) { if (!(tSec >= 0) || tSec >= RED.life) return 0; const a = RED.a * RED.scale; if (tSec < RED.in) return a * tSec / RED.in; if (tSec > RED.life - RED.out) return a * (RED.life - tSec) / RED.out; return a; }
// The wave sprite's alpha over its life (FadeOut over the whole life, bias .667: a bias curve on the linear fade).
export function spriteAlpha(tSec) { if (!(tSec >= 0) || tSec >= WAVE.spriteLife) return 0; const u = 1 - tSec / WAVE.spriteLife, b = WAVE.fadeBias; return u / ((1 / b - 2) * (1 - u) + 1); }   // (Schlick's bias)
// b15 bombtick: when the blast's work is done — the front past the range (every body in it hurt, every item pushed) and the
// map's props kicked (C4_PROPS_DELAY_MS 300 in gd-c4-blast-host.js). The next round waits for it (arena-defuse.js nextRoundAt).
export const blastDoneAt = b => Math.max(arriveAt(b.at, C4_RANGE_K * (b.D ?? C4_DEFAULT_DMG)), b.at + 300) + 50;
