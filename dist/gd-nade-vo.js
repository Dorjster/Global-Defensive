// Global Defensive · CS2's grenade-throw voice lines ("Fire in the hole!", "Flashbang out!", "Smoke out!", "Molotov!" …)
// and their radio chat line. Read from CS2's own files (the user's install; nothing of Valve's audio is in the repo):
//  · scripts/talker/<voice>.vrr — the concepts CS2 speaks on a throw: TLK_Radio.FireInTheHole (HE), .Flashbang, .Smoke,
//    .Decoy, .Molotov, .Incendiary; each voice's response group lists its lines (3–6 a concept; e.g. sas: HE 4, flash 3,
//    smoke 3, decoy 3, molotov / incendiary the same group). A voice with no rule for a concept (phoenix has no
//    Incendiary rule) says nothing for it. Every rule sets the world context Talk<voice>:1:1 and requires it not set
//    (IsTalk<voice>: worldTalk<voice> != 1): after one of a voice's lines, that voice says nothing for 1 s (VO_BLOCK_MS).
//  · soundevents/vo/agents/game_sounds_<voice>.vsndevts — each line: volume 1, mixgroup VO, a flat distance curve (1.0 at
//    0 and at 300 HU, held past it: no fall-off), no occlusion, distance_effect_mix 0, from the player 60 HU up
//    (position_offset), heard unplaced within 25 HU (distance_unfiltered_stereo_mapping_curve: the thrower himself).
//  · resource/csgo_english.txt — the radio chat line ("SFUI_TitlesTXT_<kind>_in_the_hole": HE Grenade! / Flashbang! /
//    Smoke! / Decoy! / Molotov! / Incendiary!) as Game_radio_location (name﹫callout: text), [CT] / [T] before it for a
//    spectator (game_radio_team_prefix_3 / _2).
// Who hears it (Source's radio filter, CCSPlayer::ConstructRadioFilter — SOURCE RULE, the public SDK, not in CS2's files):
// the thrower's own team (dead team mates too) and spectators; never the enemy. A flat distance curve fits that: a team
// radio, heard at full level from wherever the thrower is.
// Split: the HOST (arena-nades.js throwNade) decides once per throw whether the voice speaks (the 1 s block) and which take
// (a counter per side and grenade kind: g.vo on the grenade, replicated with it — no extra message); every CLIENT
// (createNadeVo, arena-ui.js) plays it once, placed at the thrower's head (2D for the thrower), in the side's agent voice
// (gd-sounds.js teamVoice), picking the line from the same counter (bagLine: CS2's response groups never repeat a line
// before all have played — the Source response system's default without 'permitrepeats'). No import: silent, no stand-in.
import { voCue, bagLine, seedOf, VO_BLOCK_MS, VO_FRESH_MS, VO_HEAD } from './gd-vo.js';   // (the 1 s block is every line's, shared: gd-vo.js)
export { bagLine, VO_BLOCK_MS, VO_FRESH_MS, VO_HEAD };
const key = n => String(n || 'Engineer').trim().toLowerCase().slice(0, 40) || 'engineer';
// The grenade → CS2's talker concept (scripts/talker/*.vrr, TLK_<concept>); the order is the import's sets' order.
export const NADE_VO_KINDS = ['he', 'flash', 'smoke', 'decoy', 'molotov', 'incendiary'];
export const NADE_VO_CONCEPTS = ['Radio.FireInTheHole', 'Radio.Flashbang', 'Radio.Smoke', 'Radio.Decoy', 'Radio.Molotov', 'Radio.Incendiary'];
// The radio chat line (csgo_english SFUI_TitlesTXT_*_in_the_hole, CS2's current English).
export const NADE_VO_TEXT = { he: 'HE Grenade!', flash: 'Flashbang!', smoke: 'Smoke!', decoy: 'Decoy!', molotov: 'Molotov!', incendiary: 'Incendiary!' };
// ── Host ──
// A throw by `name` of `kind` at `now` (host ms): the take counter (≥ 0, stored as g.vo) when the voice speaks, -1 when
// the voice is still blocked — by ANY of its lines: a radio call, a chat-wheel call, a bot's chatter (gd-vo.js) — or the
// thrower has no side (no agent voice). A voice is a side's (the room's agent per side, gd-sounds.js teamVoice): a bot,
// and a player controlling a bot (the bot's side is his), speak in it.
export function nadeVoCue(game, name, kind, now = Date.now()) {
  const C = game?.combat, ki = NADE_VO_KINDS.indexOf(kind); if (!C || ki < 0) return -1;
  return voCue(game, C.d?.teams?.[key(name)], NADE_VO_CONCEPTS[ki], now); }
const SEEDS = {}; for (const s of ['t', 'ct']) for (const k of NADE_VO_KINDS) SEEDS[s + k] = seedOf('nadevo:' + s + ':' + k);

// ── Client ──
// deps: play(id, o) → gdPlay; event(side) → the side's voice event id with its import ('vo.nade.<voice>'), or null;
// res(id) → gdEvent (files, sets); me() → your key; team() → your side ('t' / 'ct' / 'spec' / null); poseOf(key) → a
// pose { x, y (eye), z } or null; callout(pose) → the place name; chat(line) → the feed (gd-comms.js 'gd-radio-line').
// update(game, hostNow) every frame: a few compares when nothing is new (no allocation).
export function createNadeVo({ play, event, res, me, team, poseOf = () => null, callout = () => '', chat = () => {}, fresh = VO_FRESH_MS } = {}) {
  const seen = new Set(), pend = [], stats = { voiced: 0, chat: 0, enemy: 0, stale: 0, silent: 0, retry: 0, last: null };
  const AT = { x: 0, y: 0, z: 0 }, PO = { at: null, src: null, name: null };
  function voice(g, side, mine, now) { const ev = event(side), R = ev && res(ev), ci = NADE_VO_KINDS.indexOf(g.kind), set = R?.sets?.[ci];
    if (!R?.files?.length || !set?.length) { stats.silent++; return true; }   // (not imported, or this voice has no line for it: CS2's phoenix has no Incendiary rule)
    const i = set[bagLine(set.length, g.vo, SEEDS[side + g.kind])]; if (!(i >= 0 && i < R.files.length)) { stats.silent++; return true; }
    const p = mine ? null : poseOf(key(g.by)); if (!mine) { if (p) { AT.x = p.x; AT.y = p.y - VO_HEAD; AT.z = p.z; } else { AT.x = g.x; AT.y = g.y; AT.z = g.z; } }
    PO.at = mine ? null : AT; PO.src = key(g.by); PO.name = R.files[i];   // (no gdPlay key: once per grenade is this module's seen/pend — a key would be spent by a still-decoding first try, and the retry would play nothing)
    if (play(ev, PO) === false) return false;   // (the line still decoding: tried again next frame, while fresh)
    stats.voiced++; stats.last = R.files[i]; return true; }
  function cue(g, now) { const by = key(g.by), side = cueTeams?.[by], mine = by === me(), my = team();
    if (side !== 't' && side !== 'ct') return;   // (no side: no voice, no radio)
    const spec = my !== 't' && my !== 'ct'; if (!mine && !spec && my !== side) { stats.enemy++; return; }   // (team radio: never the enemy)
    const p = poseOf(by); chat({ name: g.by, team: side, kind: 'radio', toTeam: true, text: NADE_VO_TEXT[g.kind], callout: p ? callout(p) || '' : '', prefix: spec ? (side === 'ct' ? '[CT] ' : '[T] ') : '', at: now }); stats.chat++;
    if (!(g.vo >= 0)) return;   // (the host's 1 s block: the radio line, no voice)
    if (!voice(g, side, mine, now)) { if (pend.length < 8) pend.push(g); else stats.silent++; } }
  let cueTeams = null;
  return { stats,
    update(game, now) { const C = game?.combat, list = C?.nades; cueTeams = C?.d?.teams || null;
      for (let i = pend.length - 1; i >= 0; i--) { const g = pend[i]; if (now - g.at > fresh) { pend.splice(i, 1); stats.silent++; continue; } const side = cueTeams?.[key(g.by)]; if ((side === 't' || side === 'ct') && voice(g, side, key(g.by) === me(), now)) { pend.splice(i, 1); stats.retry++; } }
      if (!list?.length) return;
      for (let i = 0; i < list.length; i++) { const g = list[i]; if (seen.has(g.id)) continue; seen.add(g.id);
        if (!(now - g.at <= fresh) || !NADE_VO_TEXT[g.kind]) { stats.stale++; continue; }   // (thrown before you saw it: a late joiner, a reconnect — never heard)
        cue(g, now); }
      if (seen.size > 96) { seen.clear(); for (let i = 0; i < list.length; i++) seen.add(list[i].id); } },
    reset() { seen.clear(); pend.length = 0; } };
}
