// Global Defensive · the agent voices' shared rules: CS2's 1 s talk block, its talker contexts, and the line take every
// computer picks the same. Used by every voice line: grenade throws (gd-nade-vo.js), radio commands and the chat wheel
// (lan/room.mjs, gd-radio.js), the bots' chatter (gd-bot-chatter.js) — from CS2's own files (scripts/talker/*.vrr):
//  · every response rule sets the world context Talk<voice>:1:1 and (nearly all) require worldTalk<voice> != 1
//    (shared.vrr IsTalk<voice>): after any line of a voice, that voice says nothing for 1 s — whichever kind of line it
//    was. The room has one agent per side, so a voice is a side here: the block is per side. (help and CW.NeedBackup
//    don't require it: gd-radio.js VO_UNBLOCKED — they speak through it, and still set it.)
//  · other contexts the rules set: SaidRoundEnd<voice>:1:10 (WonRound*: requires NotSaidRoundEnd), SaidPepTalkScared<voice>
//    :1:15 (ScaredEmote early in the round), SaidHelp<voice>:1:3 (help, CW.NeedBackup), and the world-wide SaidBombPlant
//    :1:20 set by a PlantingBomb line (IsSaidBombPlant: Radio.NeedBackup's and BombsiteSecure's planted variants).
//  · a response group plays every line once before any repeats (the Source response system's default without
//    'permitrepeats'): bagLine — seeded, so every computer picks the same line from the host's take counter.
// HOST: voCue decides once per line whether the voice speaks and which take (a counter per side and concept); the
// counter rides on the message (a grenade's g.vo, a radio message's vo). CLIENTS play it (gd-nade-vo.js, gd-radio-vo.js).
import { VO_UNBLOCKED } from './gd-radio.js';
const HU = 2.54 / 16.5;
export const VO_BLOCK_MS = 1000;   // (Talk<voice>:1:1 — the context's value 1 for 1 s, world-wide)
export const VO_FRESH_MS = 1200;   // (a client plays a cue only this soon after it was said on the host's clock: no stale cue for a late joiner)
export const VO_HEAD = 4 * HU;     // (the pose's eye at 64 HU; CS2's position_offset 60 HU above the feet)
// CS2's contexts (seconds): the rule that sets each, and how long it holds.
export const VO_CTX = { SaidRoundEnd: 10, SaidPepTalkScared: 15, SaidHelp: 3, SaidBombPlant: 20 };

// ── Host ──
// Per match (game.combat): the block per side, the take counters, the contexts. Host-only, never in the frame.
const HOST = new WeakMap();
export function voState(game) { const C = game?.combat; if (!C) return null; let s = HOST.get(C); if (!s) HOST.set(C, s = { until: { t: 0, ct: 0 }, n: {}, ctx: {}, world: {} }); return s; }
// A line of `concept` by `side` at `now` (host ms): the take counter (≥ 0) when the voice speaks, -1 when the voice is still
// in its 1 s block, there is no side (no agent voice: deathmatch, spectators) or no concept (CS2 has no rule: silent).
export function voCue(game, side, concept, now = Date.now()) {
  if (!concept || (side !== 't' && side !== 'ct')) return -1; const s = voState(game); if (!s) return -1;
  const base = concept.indexOf('@') < 0 ? concept : concept.slice(0, concept.indexOf('@'));
  if (now < s.until[side] && !VO_UNBLOCKED.has(base) && !VO_UNBLOCKED.has(concept)) return -1;
  s.until[side] = now + VO_BLOCK_MS; const k = side + ':' + concept, i = s.n[k] || 0; s.n[k] = i + 1;
  if (base === 'PlantingBomb') s.world.SaidBombPlant = now + VO_CTX.SaidBombPlant * 1000;   // (PlantingBomb's rule: SaidBombPlant:1:20, applied to the world)
  if (base === 'help' || base === 'CW.NeedBackup') voSet(game, side, 'SaidHelp', now);
  return i; }
// The voice's 1 s block: still on at `now`?
export const voBlocked = (game, side, now = Date.now()) => { const s = voState(game); return !!s && now < (s.until[side] || 0); };
// A voice's context (per side) or a world one (side null): set now for its CS2 duration / still set at `now`?
export function voSet(game, side, name, now = Date.now()) { const s = voState(game); if (!s) return; const until = now + (VO_CTX[name] || 1) * 1000; if (side) s.ctx[side + ':' + name] = until; else s.world[name] = until; }
export function voCtx(game, side, name, now = Date.now()) { const s = voState(game); if (!s) return false; return now < ((side ? s.ctx[side + ':' + name] : s.world[name]) || 0); }

// ── Lines ──
// The take for counter k of a group of n lines: each run of n plays every line once in a shuffled order (seeded: the same
// on every computer), and a run never starts with the line the last run ended on. Allocation-free.
const PERM = new Int32Array(64);
function perm(n, run, seed) { for (let i = 0; i < n; i++) PERM[i] = i; let s = (Math.imul(seed ^ Math.imul(run + 1, 0x9e3779b1), 0x85ebca6b) >>> 0) || 1;
  for (let i = n - 1; i > 0; i--) { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; s >>>= 0; const j = s % (i + 1), t = PERM[i]; PERM[i] = PERM[j]; PERM[j] = t; } }
export function bagLine(n, k, seed = 0) { n = Math.min(64, n | 0); if (n <= 0) return -1; if (n === 1) return 0; k = Math.max(0, k | 0); if (n === 2) return (k + seed) % 2;   // (two lines: they alternate)
  const run = Math.floor(k / n), at = k % n; let last = -1; if (run > 0) { perm(n, run - 1, seed); last = PERM[n - 1]; }
  perm(n, run, seed); if (PERM[0] === last) { const t = PERM[0]; PERM[0] = PERM[1]; PERM[1] = t; } return PERM[at]; }
export const seedOf = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
