// Global Defensive · a radio call's voice line on this computer: CS2's classic radio commands and chat wheel (a player's
// call) and the bots' chatter, in the speaker's side's agent voice (gd-sounds.js radioVoEvent), placed at the speaker's
// head — yours unplaced (2D), as CS2's lines within 25 HU of the listener. The host decided everything (lan/room.mjs: who
// hears it — the speaker's team and spectators; whether the voice speaks — gd-vo.js's shared 1 s block; which take — the
// message's vo counter): this only plays it, once per message, while fresh (≤ VO_FRESH_MS on the host's clock: a late
// joiner or a reconnect never hears a stale call), picking the line with bagLine from the counter, the same on every
// computer. Not imported, or no line for the concept in this voice (CS2: sas and phoenix have none for Sorry): silent.
// Memory (cheap on Low): never prewarmed — a line is decoded when first said (the first time ~30–80 ms late, fine for a
// radio call) and at most `cap` decoded lines are kept (24 on Low / Very Low, 64 otherwise): the oldest are let go.
import { RADIO_VO_CONCEPTS, BOT_VO_CONCEPTS } from './gd-radio.js';
import { bagLine, seedOf, VO_FRESH_MS, VO_HEAD } from './gd-vo.js';
const key = n => String(n || '').trim().toLowerCase().slice(0, 40);
const RI = new Map(RADIO_VO_CONCEPTS.map((c, i) => [c, i])), BI = new Map(BOT_VO_CONCEPTS.map((c, i) => [c, i])), SEEDS = new Map();
const seedFor = (side, cn) => { const k = side + ':' + cn; let s = SEEDS.get(k); if (s === undefined) { s = seedOf('vo:' + k); SEEDS.set(k, s); } return s; };
// The concept's set index in its event (vo.radio / vo.bot), or -1.
export const conceptIndex = (cn, bot = false) => (bot ? BI : RI).get(cn) ?? -1;
// deps: play(id, o) → gdPlay; event(side, bot) → the voice event id with its import, or null; res(id) → gdEvent; me() →
// your key; team() → your side; poseOf(key) → the speaker's pose { x, y (eye), z } now, or null; forget(names) → let
// decoded lines go (sound-bank.js); cap() → how many decoded lines to keep.
export function createRadioVo({ play, event, res, me = () => '', team = () => null, poseOf = () => null, forget = () => {}, cap = () => 64, fresh = VO_FRESH_MS } = {}) {
  const stats = { voiced: 0, silent: 0, stale: 0, enemy: 0, retry: 0, dup: 0, evicted: 0, last: null, lastConcept: null }, seen = new Set(), pend = [], kept = new Map();
  const AT = { x: 0, y: 0, z: 0 }, PO = { at: null, src: null, name: null };
  const idOf = m => m.id || (m.from + ':' + m.at + ':' + m.cn);
  function keep(name) { kept.delete(name); kept.set(name, 1); const n = Math.max(4, cap() | 0); if (kept.size <= n) return; const out = []; for (const k of kept.keys()) { if (kept.size - out.length <= n) break; out.push(k); } for (const k of out) kept.delete(k); stats.evicted += out.length; forget(out); }
  // true: done (played, or silent on purpose) · false: the line is still decoding (tried again while fresh).
  function voice(m) { const side = m.team, ev = event(side, !!m.bot), R = ev && res(ev); let cn = m.cn, ci = conceptIndex(cn, !!m.bot), set = ci >= 0 ? R?.sets?.[ci] : null;
    // A conditional variant this voice has no rule for (phoenix: no Radio.NeedBackup@IsSaidBombPlant): CS2 matches the plain
    // rule — unless the host said it through the 1 s block (nb), which the plain rule (IsTalk<voice>) wouldn't pass.
    if (!set?.length && cn.indexOf('@') > 0 && !m.nb) { cn = cn.slice(0, cn.indexOf('@')); ci = conceptIndex(cn, !!m.bot); set = ci >= 0 ? R?.sets?.[ci] : null; }
    if (!R?.files?.length || !set?.length) { stats.silent++; return true; }
    const i = set[bagLine(set.length, m.vo, seedFor(side, cn))]; if (!(i >= 0 && i < R.files.length)) { stats.silent++; return true; }
    const sk = key(m.name), mine = sk === me(), p = mine ? null : poseOf(sk) || m.pose || null;
    if (!mine && p) { AT.x = p.x; AT.y = p.y - VO_HEAD; AT.z = p.z; }
    PO.at = mine ? null : p ? AT : null; PO.src = sk; PO.name = R.files[i];   // (no pose: unplaced — never at the world's origin)
    if (play(ev, PO) === false) return false;
    keep(R.files[i]); stats.voiced++; stats.last = R.files[i]; stats.lastConcept = m.cn; return true; }
  return { stats, get kept() { return kept.size; },
    // A radio message from the room (lan comms, kind 'radio'): voiced when it carries a take (vo ≥ 0) and is fresh.
    cue(m, now) { if (!m || m.kind !== 'radio' || !m.cn) return false; const id = idOf(m); if (seen.has(id)) { stats.dup++; return false; } seen.add(id); if (seen.size > 128) { seen.clear(); seen.add(id); }
      if (!(m.vo >= 0)) return false;   // (the 1 s block on the host, or no rule: text only)
      if (!(now - m.at <= fresh)) { stats.stale++; return false; }
      const my = team(), spec = my !== 't' && my !== 'ct'; if (!spec && my !== m.team && key(m.name) !== me()) { stats.enemy++; return false; }   // (the room never sends one: a guard)
      if (!voice(m)) { if (pend.length < 8) pend.push(m); else stats.silent++; } return true; },
    update(now) { for (let i = pend.length - 1; i >= 0; i--) { const m = pend[i]; if (now - m.at > fresh) { pend.splice(i, 1); stats.silent++; continue; } if (voice(m)) { pend.splice(i, 1); stats.retry++; } } },
    reset() { seen.clear(); pend.length = 0; } };
}
