// Global Defensive: the hit flinch on a living third-person body (CS2: a headshot snaps the head back, a body shot jolts
// the chest) — cs2-agents.js (CS2's agents: the clip pose and the posed-here path) and gd-soldiers.js (the built-in
// soldier). Visual only: the hit boxes keep their fixed pose (gd-hitboxes.js), so nothing here touches the host's
// gameplay, and every computer reads the same host records — the same flinch on every screen (LAN-safe).
// Data: the host's blood records, combat.bl (combat-logic.js bleed(): { at, v victim key, z zone, d damage, k killed,
// p entry point, r unit direction }; at most 12, kept 1.5 s) — the list every client already gets. No new hook in the
// frame: flinchOf() scans it itself, once per host-clock millisecond (scan(); flinchFrame() scans on demand), through the game and clock lab.js
// already gives gd-ragdoll.js (setRagdollWorld). A kill (k) is the ragdoll's (gd-ragdoll.js applyKill) — not flinched.
// Cost: ≤ 12 records a frame into a 16-slot pool of typed arrays; a body not hit in the last 0.3 s returns at once.
// Nothing allocated per frame (tests/gd-flinch.mjs, --expose-gc). It runs where the body is animated (the anim LOD,
// gd-anim-lod.js: a far body animated every other frame flinches every other frame) — no extra pass on any preset.
import * as THREE from './three.module.js';
import { envGame, envNow } from './gd-ragdoll.js';

// The jolt's shape: (t/τ)·e^(1−t/τ) — 1 at t = τ (45 ms: a snap, not a sway), 2 % of it by 0.3 s, cut to 0 there.
export const TAU = .045, END = .3, FRESH = .4, SLOTS = 16, MAX = .6;   // (s, s, s, records, rad: the most any bone tips however many hits)
export const envelope = t => t >= 0 && t < END ? (t / TAU) * Math.exp(1 - t / TAU) : 0;
// The out buffer (flinchBuf()): per bone a tip as a world axis-angle vector about a horizontal axis (x, z: the axis times
// the angle), then the twist about up. CS2 agents: head → neck_0 / head_0 (shared 40 / 60), spine_3, _2, _1, _0, pelvis;
// the soldier: its head, and its torso the sum of the rest (FT).
export const FH = 0, FS3 = 1, FS2 = 2, FS1 = 3, FS0 = 4, FP = 5, FT = 6, FTW = 14, FN = 15;
export const flinchBuf = () => new Float64Array(FN);
// Per zone, the tip of each bone at the peak (rad; × the damage scale): a headshot snaps the head (0.35) with the upper
// chest under it; chest and stomach shots jolt the spine where they land; legs barely move the hips. A hit off the body's
// axis (the arms, a side) turns the chest about up — up to TW, by how far off (TW_R units ≈ CS2's 10 HU shoulder).
const ZONES = { head: [.35, .12, .06, 0, 0, 0], chest: [0, .04, .06, 0, 0, 0], stomach: [0, 0, 0, .05, .03, 0], legs: [0, 0, 0, 0, 0, .03] };
const ZI = ['head', 'chest', 'stomach', 'legs'], ZT = ZI.map(z => ZONES[z]);
export const TW = .1, TW_R = 1.5;
// The pool: the fresh, non-lethal hits of this frame.
const PA = new Float64Array(SLOTS), PD = new Float64Array(SLOTS), PRX = new Float64Array(SLOTS), PRZ = new Float64Array(SLOTS), PPX = new Float64Array(SLOTS), PPZ = new Float64Array(SLOTS), PZ = new Int8Array(SLOTS), PV = new Array(SLOTS).fill('');
// The scan's key: the host clock's whole millisecond, the list, its length and newest record. Not the exact clock: a
// client's hostNow() (host-clock.js: performance.now() + offset) is new on every call, which rescanned once per body.
// The list's identity and newest record: records swapped or pushed within one millisecond are still seen.
// Doubles cross no call of ours: kept in typed arrays (SN, LAST) and read there — a double handed to a call V8 has not
// inlined is boxed (a 16-byte heap number), and whether it inlines changes from run to run.
let N = 0, LASTL = null, LASTR = null, LASTN = -1; const LAST = new Float64Array([NaN]), SN = new Float64Array(1);
let SCANS = 0; export const flinchCount = () => N, flinchScans = () => SCANS;   // (SCANS: how many times the list was read — tests/gd-flinch.mjs)
// G: the game; now: the host's clock (ms). → how many hits are in the pool. Newest first (a full pool keeps the newest).
export function flinchFrame(G, now) { SN[0] = now; LASTL = null; return scan(G); }   // (LASTL cleared: a direct scan is not flinchOf's cached one)
function scan(G) {
  N = 0; SCANS++; const L = G?.combat?.bl, now = SN[0]; if (!L || !L.length || !Number.isFinite(now)) return 0;
  for (let k = L.length - 1; k >= 0 && N < SLOTS; k--) { const r = L[k]; if (!r || r.k) continue; const age = now - r.at; if (!(age > -50 && age < FRESH * 1000)) continue;   // (−50 ms: a record stamped a hair ahead of this clock)
    const d = r.r, p = r.p, zi = ZI.indexOf(r.z); if (!d || !Number.isFinite(d[0]) || !Number.isFinite(d[2]) || typeof r.v !== 'string') continue;
    PA[N] = r.at; PD[N] = r.d; PRX[N] = d[0]; PRZ[N] = d[2]; PPX[N] = p && Number.isFinite(p[0]) ? p[0] : NaN; PPZ[N] = p && Number.isFinite(p[2]) ? p[2] : NaN; PZ[N] = zi < 0 ? 1 : zi; PV[N] = r.v; N++; }
  return N;
}
// Player name → its record key (combat-logic.js key()), cached: a key made per call allocates a string.
const KEYS = new Map(), keyOf = n => { let k = KEYS.get(n); if (k === undefined) { if (KEYS.size > 128) KEYS.clear(); k = String(n || 'Engineer').trim().toLowerCase().slice(0, 40) || 'engineer'; KEYS.set(n, k); } return k; };
const AT = new THREE.Vector3();
// The flinch of a player now: out (flinchBuf()) filled, → true when there is one. at: the body's group (its world place:
// how far off its axis each hit landed, for the twist) — optional. now: the host's clock (ms), else gd-ragdoll's.
export function flinchOf(name, out, at = null, now = envNow()) {
  SN[0] = now; const G = envGame(), L = G?.combat?.bl || null, ms = Math.floor(SN[0]), n = L ? L.length : 0, top = n ? L[n - 1] : null;
  if (ms !== LAST[0] || L !== LASTL || n !== LASTN || top !== LASTR) { LAST[0] = ms; LASTL = L; LASTN = n; LASTR = top; scan(G); }
  out.fill(0); if (!N) return false; const v = keyOf(name), t0 = SN[0]; let any = false, placed = false;
  for (let i = 0; i < N; i++) { if (PV[i] !== v) continue; const t = Math.max(0, t0 - PA[i]) / 1000, e = t < END ? (t / TAU) * Math.exp(1 - t / TAU) : 0; if (!(e > 1e-4)) continue;   // (envelope() and dmgScale() written out: see SN above)
    const d = PD[i] > 0 ? PD[i] : 0, rh = Math.sqrt(PRX[i] * PRX[i] + PRZ[i] * PRZ[i]), z = ZT[PZ[i]], s = e * Math.min(1, .4 + d / 50); if (rh > .2) { const ax = PRZ[i] / rh, az = -PRX[i] / rh;   // (the damage scale: a graze or an armoured pistol hit jolts less, any rifle hit full; Math.sqrt, not Math.hypot: its rest arguments make an array a call; axis up × r: the top of the body goes the way the bullet went)
      for (let b = 0; b < 6; b++) if (z[b]) { out[b * 2] += ax * z[b] * s; out[b * 2 + 1] += az * z[b] * s; } }
    if (at && PZ[i] !== 0 && PZ[i] !== 3 && Number.isFinite(PPX[i])) { if (!placed) { at.getWorldPosition(AT); placed = true; }   // (chest / stomach: an arm or a side turns the chest)
      const lat = ((PPZ[i] - AT.z) * PRX[i] - (PPX[i] - AT.x) * PRZ[i]); out[FTW] += TW * s * Math.max(-1, Math.min(1, lat / TW_R)); }   // ((p − c) × r, its up part: the torque's way)
    any = true; }
  if (!any) return false;
  for (let b = 0; b < 6; b++) { const x = out[b * 2], z = out[b * 2 + 1], m = Math.sqrt(x * x + z * z); if (m > MAX) { out[b * 2] = x * MAX / m; out[b * 2 + 1] = z * MAX / m; } out[FT * 2] += out[b * 2]; out[FT * 2 + 1] += out[b * 2 + 1]; }
  out[FT * 2] -= out[FH * 2]; out[FT * 2 + 1] -= out[FH * 2 + 1]; out[FTW] = Math.max(-MAX, Math.min(MAX, out[FTW]));   // (FT: the torso's share — all but the head)
  return true;
}
// Turn a bone by bone slot b of out (share of it; tw: its share of the twist), about world axes — after the pose is set,
// parent before child (each child's world turn then holds its parent's). Allocation-free (module scratch).
const Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), Q3 = new THREE.Quaternion();
// A node's world turn from its own and its ancestors' quaternions (the bodies' scales are uniform): no world matrix
// recomputed — three's getWorldQuaternion updates the whole chain's matrices on each call, and allocates doing it.
const worldQ = (o, q) => { q.identity(); for (let p = o; p; p = p.parent) q.premultiply(p.quaternion); return q; };
// The turns are written out (no setFromAxisAngle(axis, angle)): an angle handed to a call not inlined is boxed (SN above).
export function flinchTurn(bone, out, b, share = 1, tw = 0) {
  if (!bone?.parent) return; const x = out[b * 2] * share, z = out[b * 2 + 1] * share, m = Math.sqrt(x * x + z * z), t = out[FTW] * tw; if (!(m > 1e-5) && !(Math.abs(t) > 1e-5)) return;
  if (m > 1e-5) { const h = Math.sin(m / 2) / m; Q1._x = x * h; Q1._y = 0; Q1._z = z * h; Q1._w = Math.cos(m / 2); } else Q1.identity();   // (about the horizontal axis (x, 0, z) / m by m)
  if (Math.abs(t) > 1e-5) { Q3._x = 0; Q3._y = Math.sin(t / 2); Q3._z = 0; Q3._w = Math.cos(t / 2); Q1.multiply(Q3); }   // (then about up by t)
  worldQ(bone.parent, Q3); Q2.copy(Q3).invert().multiply(Q1).multiply(Q3).multiply(bone.quaternion); bone.quaternion.copy(Q2);   // (local ← P⁻¹ · R · P · local, P the parent's world turn)
}
