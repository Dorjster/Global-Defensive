// Global Defensive 1.9.4 AGENTS (final round) — the hit flinch as numbers, for the hit capsules.
//
// gd-flinch.js tips a hit body's drawn bones for 0.3 s (CS2: a headshot snaps the head back, a body shot jolts the chest).
// It was "visual only": the capsules kept their pose, so after a head shot that did not kill (a helmet, a pistol, an SMG)
// the drawn head stood 3–4 HU from its 4.3 HU capsule for ~0.15 s — the next bullet at the drawn head's far edge missed
// (the dev-app probe's last frames over 3 HU: bots hit while they walked). Now the capsules take the same turns
// (gd-hitboxes.js flGroups): this file gives the same numbers flinchOf gives the drawn bones, from the same host records
// (combat.bl), with no three.js — the host loads it too (combat-logic.js traceShot), as does the shooter's own trace
// (lab.js shootTargets). The shooter names the host-clock moment the target's flinch was drawn at (action.fa) and the
// newest record it had then (action.fi); the host recomputes it from its own records, never trusts a number.
//
// The same constants as gd-flinch.js (tests/gd-flinch-pose.mjs compares the two on random records).
export const TAU = .045, END = .3, FRESH = .4, MAX = .6, TW = .1, TW_R = 1.5, FTW = 14, FN = 15;
const ZI = ['head', 'chest', 'stomach', 'legs'], ZT = [[.35, .12, .06, 0, 0, 0], [0, .04, .06, 0, 0, 0], [0, 0, 0, .05, .03, 0], [0, 0, 0, 0, 0, .03]];
export const flinchPoseBuf = () => new Float64Array(FN);
// L: the host's blood records (combat.bl); key: the victim's record key (combat-logic key()); now: the host clock's moment
// (ms) the flinch is drawn at; maxI: the newest record's number (rec.i) known then (not finite: all); (fx, fz): the body's
// feet (the twist's lever). → true and out filled (as flinchOf's: per bone a world axis-angle (x, z), FTW the twist) when
// the body flinches then, else false and out zeroed. Allocation-free.
export function flinchAt(L, key, now, maxI, fx, fz, out) {
  out.fill(0); if (!Array.isArray(L) || !L.length || !Number.isFinite(now)) return false; let any = false, n = 0;
  for (let k = L.length - 1; k >= 0 && n < 16; k--) { const r = L[k]; if (!r || r.k) continue; const age = now - r.at; if (!(age > -50 && age < FRESH * 1000)) continue;
    const d = r.r, p = r.p; if (!d || !Number.isFinite(d[0]) || !Number.isFinite(d[2]) || typeof r.v !== 'string') continue; n++;   // (the 16 newest fresh hits: gd-flinch's pool)
    if (r.v !== key || (Number.isFinite(maxI) && r.i > maxI)) continue;
    const t = Math.max(0, age) / 1000, e = t < END ? (t / TAU) * Math.exp(1 - t / TAU) : 0; if (!(e > 1e-4)) continue;
    let zi = ZI.indexOf(r.z); if (zi < 0) zi = 1; const dm = r.d > 0 ? r.d : 0, rh = Math.sqrt(d[0] * d[0] + d[2] * d[2]), z = ZT[zi], s = e * Math.min(1, .4 + dm / 50);
    if (rh > .2) { const ax = d[2] / rh, az = -d[0] / rh; for (let b = 0; b < 6; b++) if (z[b]) { out[b * 2] += ax * z[b] * s; out[b * 2 + 1] += az * z[b] * s; } }
    if (zi !== 0 && zi !== 3 && p && Number.isFinite(p[0]) && Number.isFinite(p[2]) && Number.isFinite(fx) && Number.isFinite(fz)) { const lat = (p[2] - fz) * d[0] - (p[0] - fx) * d[2]; out[FTW] += TW * s * Math.max(-1, Math.min(1, lat / TW_R)); }
    any = true; }
  if (!any) return false;
  for (let b = 0; b < 6; b++) { const x = out[b * 2], z = out[b * 2 + 1], m = Math.sqrt(x * x + z * z); if (m > MAX) { out[b * 2] = x * MAX / m; out[b * 2 + 1] = z * MAX / m; } out[12] += out[b * 2]; out[13] += out[b * 2 + 1]; }
  out[12] -= out[0]; out[13] -= out[1]; out[FTW] = Math.max(-MAX, Math.min(MAX, out[FTW])); return true;
}
// The newest record's number in the list (0: none) — what a page had when it drew a flinch.
export const flinchTop = L => Array.isArray(L) && L.length ? +L[L.length - 1].i || 0 : 0;
