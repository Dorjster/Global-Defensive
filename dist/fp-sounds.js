// CS2's own first-person sounds at the very moments its clips play them: every set's draw, reload, inspect, a knife's
// swings, a grenade's pin and throw — magazine out, magazine slide, magazine in, bolt pull, the foley between — from
// the room's assets (models.fpSounds, made by fp_sounds.py from CS2's clip events: [seconds into the clip, sound
// names (takes), volume, pitch, pitch spread]). A clip played faster or slower (a reload stretched to the gun's time)
// moves its sounds with it. Without them (no imported assets) the callers fall back to their own sounds.
// A clip counts as there only once every one of its sounds has a decoded take (GD-AUD-06: before, a clip in the table
// but still decoding — or a file that never decoded — went silent AND skipped the caller's fallback). Asking for a clip
// asks for its whole set to be decoded (sets decode on demand, not all 38 at start); until then the caller's own sound.
// In Global Defensive each sound goes through its event bank (gd-sounds.js): placed, limited and curved like the rest.
import { userAssets } from './user-assets.js';
import { play, ready as bankReady, want, noteVoice, lastVoiceSrc, lastVoiceGain, fadeVoice } from './sound-bank.js';
import { gdOn, gdClip } from './gd-sounds.js';

let table = null;
if (typeof fetch === 'function') userAssets().then(ua => { table = ua?.models?.fpSounds || null; }).catch(() => {});
export const clipSounds = (set, clip) => table?.[set]?.[clip] || null;
export const setClipSounds = t => { table = t; wanted.clear(); };   // (tests: a table of their own)
let isReady = bankReady; export const setClipReady = f => { isReady = f || bankReady; };   // (tests: what counts as decoded)
const wanted = new Set();
// Every sound of a set decoded (once asked; the set's names gathered then, not per call).
export function wantSet(set) { if (!table?.[set] || wanted.has(set)) return; wanted.add(set); const names = new Set(); for (const c of Object.values(table[set])) for (const e of c.ev || []) for (const n of e[1]) names.add(n); want([...names]); }
// Each event has a decoded take (no allocation: a walk over the clip's few events).
export function clipReady(c) { for (let i = 0; i < c.ev.length; i++) { const N = c.ev[i][1]; let ok = false; for (let j = 0; j < N.length; j++) if (isReady(N[j])) { ok = true; break; } if (!ok) return false; } return true; }
const readyClip = (set, clip) => { const c = clipSounds(set, clip); if (!c) return null; if (clipReady(c)) return c; wantSet(set); return null; };
// (clip: which clip it belongs to — v53 RELOAD: Global Defensive plays a reload's takes as their own CS2 events, and
// someone else's inside CS2's WPN_RELOAD_SILENT window suppressed: gd-sounds.js gdClip, with e[0] its moment in the clip)
// (v53 GUNS, open-B#11: in Global Defensive a non-reload clip's sound — draw, inspect, a knife's swing, a pin — plays at its
// own CS2 event's volume e[2] (fp_sounds.py: the event's `volume`), not ×0.9 of it; a reload's takes get their events'
// level in gdClip — reload_empty's too (final review: CS2's empty reload is a reload). Outside Global Defensive the ×0.9 as before.)
function fire(e, at, set = null, src = null, clip = null) { const names = e[1], n = names.length > 1 ? names[Math.random() * names.length | 0] : names[0], vol = Math.min(1.4, e[2]) * (gdOn() && clip !== 'reload' && clip !== 'reloadempty' ? 1 : .9), rate = e[3] * (1 + (Math.random() * 2 - 1) * e[4]);
  if (gdOn() && gdClip(set, n, vol, rate, at, src, clip, e[0])) return;
  play(n, { at, volume: vol, rate, kind: 'handling' }); }
// Your own weapon: one clip's sounds at a time, stepped every frame (no allocation); a new clip or stop() cuts the rest
// (a reload broken off by a weapon switch goes quiet, as in CS2).
// (v53 GUNS8, open-B#14) shells: a shotgun's shell-by-shell reload — { intro, loop, n } (s, CS2's WPN_RELOAD_INTRO / LOOP
// lengths, weapons-data shellIntroMs / shellMs; n shells): the clip at its own speed, its loop's sounds once per shell
// (the Nova's / Sawed-Off's InsertShell and AddAmmo each shell), its intro's before and its outro's (the pump) after the
// last — not one cycle stretched over them all. The schedule is made once per reload (no per-frame allocation).
export function shellSchedule(c, { intro, loop, n }, out = []) { out.length = 0; for (const e of c.ev) { const s = e[0]; if (s < intro) out.push([s, e]); else if (s < intro + loop) for (let j = 0; j < n; j++) out.push([s + j * loop, e]); else out.push([s + (n - 1) * loop, e]); } out.sort((a, b) => a[0] - b[0]); return out; }
// (1.9.3 INSPECT) CS2's stop rule for an event with a length (fp_sounds_add.py e[5..7]: seconds, continue, threshold —
// CNmSoundEvent m_flDuration, m_bContinuePlayingSoundAtDurationEnd, m_flDurationInterruptionThreshold) [CS2 fields]:
// its voice is kept (a fixed set of VOICES slots, no allocation) and faded out over VOICE_FADE s [WEB: the owner's spec,
// ~0.05 s] when its event ends and it may not continue, or — continue flag or not, the two fields are independent
// (Valve gives 122 continuing inspect events thresholds 0.3–0.9) — when the clip is cut (stop(), a new start — F again,
// a reload, a switch) before threshold × its length [GD reading of the threshold]. One-shots (no length) and events
// past their threshold play out. A table from before (five-long events) fades nothing, as before. A free slot is taken
// first; with all VOICES busy (never in CS2's tables: at most 5 at once, skeleton inspect2) the oldest kept voice (the first kept of
// those still held) is let go by the same cut rule, so no kept voice loses it [GD].
export const VOICES = 8, VOICE_FADE = .05;
export function createClipChannel(sound = fire, fade = fadeVoice) {
  let c = null, t0 = 0, k = 1, i = 0, cs = null, cn = null, sch = null, live = 0, sNow = 0; const SCH = [];
  // VS: the tracked voices; n: the order each was kept in (a free slot is taken first; all full: the oldest, lowest n, lets go).
  const VS = []; for (let j = 0; j < VOICES; j++) VS.push({ s: null, g: null, end: 0, thr: 0, cont: false, n: 0 }); let vn = 0;
  const emit = e => { noteVoice(null, null); sound(e, null, cs, 'me', cn); const src = e.length > 5 && e[5] > 0 ? lastVoiceSrc() : null; if (!src) return;
    let v = VS[0]; for (let j = 0; j < VOICES; j++) { const w = VS[j]; if (!w.s) { v = w; break; } if (w.n < v.n) v = w; }
    if (v.s) cutOne(v, e[0]); live++; v.s = src; v.g = lastVoiceGain(); v.n = ++vn; v.end = e[0] + e[5]; v.thr = e[0] + e[5] * (e[7] >= 0 ? Math.min(1, e[7]) : 1); v.cont = !!e[6]; };
  const drop = v => { v.s = v.g = null; live--; };
  // cut: the clip broken off at clip time s — its kept voices cut before their threshold faded (continuing or not); the rest let go.
  const cutOne = (v, s) => { if (s < v.thr) fade(v.s, v.g, VOICE_FADE); drop(v); };
  const cutAll = s => { if (!live) return; for (let j = 0; j < VOICES; j++) { const v = VS[j]; if (v.s) cutOne(v, s); } };
  const ends = s => { for (let j = 0; j < VOICES; j++) { const v = VS[j]; if (v.s && s >= v.end) { if (!v.cont) fade(v.s, v.g, VOICE_FADE); drop(v); } } };
  return {
    // set (a first-person set: 'ak', 'butterfly'…), clip ('reload'…), ms: how long the clip plays here (0: its own
    // length); t: now (ms). True when the room has its sounds, decoded; else false (and the set asked for).
    start(set, clip, ms = 0, t = performance.now(), shells = null) { const nc = readyClip(set, clip); cutAll(sNow); if (!nc) { c = null; return false; } c = nc; cs = set; cn = clip; t0 = t; i = 0; sNow = 0; sch = shells && shells.n > 0 && shells.loop > 0 ? shellSchedule(c, shells, SCH) : null; k = sch ? 1 : ms > 0 ? ms / 1000 / c.dur : 1; return true; },
    stop() { c = null; cutAll(sNow); },
    get playing() { return !!c; }, get voices() { return live; },
    step(t = performance.now()) { if (!c && !live) return; const s = sNow = (t - t0) / 1000 / k; if (live) ends(s); if (!c) return;
      if (sch) { while (i < sch.length && sch[i][0] <= s) sound(sch[i++][1], null, cs, 'me', cn); if (i >= sch.length) c = null; return; }
      while (i < c.ev.length && c.ev[i][0] <= s) emit(c.ev[i++]); if (i >= c.ev.length) c = null; },
  };
}
// Someone else's (another player's, a bot's): the clip's sounds where they stand, each while still() holds (a reload
// cut short leaves no stage behind). src: who (CS2's per-source limits).
// (b13 nadesound) skip (ms): the clip already this far along when it is heard here — someone's throw seen a round trip
// late: its sounds still to come keep their moments, those already past play at once.
export function playClipAt(set, clip, ms, at, still = () => true, src = null, skip = 0) { const c = readyClip(set, clip); if (!c) return false; const k = ms > 0 ? ms / 1000 / c.dur : 1, where = at ? { x: at.x, y: at.y, z: at.z } : null, sk = Math.max(0, +skip || 0);
  for (const e of c.ev) setTimeout(() => { if (still()) fire(e, where, set, src, clip); }, Math.max(0, e[0] * k * 1000 - sk)); return true; }
