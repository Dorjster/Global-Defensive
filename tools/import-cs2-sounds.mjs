#!/usr/bin/env node
// Global Defensive's CS2 sounds, from YOUR OWN CS2 install, for YOUR OWN computer: every GD event's CS2 sound event
// (dist/gd-sounds.js EVENTS[id].cs) resolved through CS2's soundevents (files, volume, distance curve, instance limit,
// occlusion, pitch), each file decoded once from the depot with Source 2 Viewer, made Ogg Opus with ffmpeg, written to
// user-assets/sounds/cs2/… and listed in user-assets/manifest.json (models.sounds: name → file; models.gdSounds: event →
// files + CS2's tuning). Valve's audio is never committed or shipped: user-assets/ is git-ignored, and a LAN host serves
// it to the players in its own room only. The shipped placeholders in dist/sounds are never touched.
//   node tools/import-cs2-sounds.mjs                 import (backs up user-assets/sounds + manifest.json first, once,
//                                                    to ~/CS2-extract/backup/sounds-v50/)
//   node tools/import-cs2-sounds.mjs --dry           list what it would do
//   node tools/import-cs2-sounds.mjs --ref [dir]     rewrite dist/gd-sounds-ref.js (CS2's reference values per event)
//   node tools/import-cs2-sounds.mjs --doc           rewrite docs/GD-SOUNDS.md (events, CS2 sources, local coverage)
// --kits all|none|<kit,kit…>: CS2's music kits (soundevents/music/<kit>/game_sounds_music — 102 in a 2026 install), each
//   kit's round tracks (WonRound, LostRound, MVPAnthem, StartRound, StartAction, TenSecCount, BombPlanted,
//   BombTenSecCount, DeathCam) as models.gdSounds 'music.<role>@<kit>' (CS2's default kit, valve_cs2_01, under the plain
//   'music.<role>'), with their loop points, stop time and fades; models.musicKits lists the kits that came with their
//   round's end, models.musicKitNames their names (items_game + csgo_english). Each player picks one in Settings → Audio.
//   Default: all on a full import (~9 tracks a kit at 96k Opus: some 200–300 MB for every kit), none with --only unless
//   --only names music (e.g. --only music: every kit's tracks alone; give --kits valve_cs2_01,halo_01 for a few).
// --only <id,id…>: import just those GD events (e.g. c4.beep,c4.disarm.start), keeping the other events as they are.
//   The round sounds: --only music.won,music.lost,music.mvp,radio.start (radio.start: the round start radio of the
//   voices of this computer's agents — models.agents — and of the sides' defaults, gd-sounds.js roundStartVoices).
//   The grenade-throw voice lines ("Fire in the hole!", "Flashbang out!" …): --only vo.nade (the same voices; or
//   vo.nade.<voice>,… for named ones — gd-sounds.js RADIO_VOICES).
//   The radio (every CS2 radio command and chat-wheel option, in the agent's voice): --only vo.radio; the bots' chatter:
//   --only vo.bot; all the voice lines at once (radio.start, vo.nade, vo.radio, vo.bot): --only vo. Same voices.
// Options: --cs2 <dir> (default ~/CS2-extract: tools/s2v/Source2Viewer-CLI, game/game/csgo/pak01_dir.vpk),
// --assets <dir> (default <repo>/user-assets), --events <dir> (decompiled *.vsndevts — flat, or at their depot paths with
// soundevents/music/…, soundevents/vo/agents/… and scripts/talker/*.vrr; default: decompiled from the depot),
// --cache <dir> (the decoded CS2 files kept between runs; default ~/CS2-extract/export/sounds).
// Merges, never replaces: every other models.sounds entry (the fp-* clip sounds fp_sounds.py adds, the older game
// names sounds_cs2.py adds) is kept (GD-AUD-19).
import { existsSync, readFileSync, writeFileSync, mkdirSync, cpSync, statSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseKV3, mergeEvents, resolveEvent, rawEvent } from './cs2-soundevents.mjs';
const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');
export const EVENT_FILES = ['weapons', 'footsteps', 'player', 'physics', 'world', 'ui', 'music/valve_cs2_01/game_sounds_music'];   // (the last: CS2's default music kit — its round-end events)
export const MAX_TAKES = 8;   // (CS2 has up to 17 takes of a footstep; 8 keep the variety at half the memory)
export const MAX_LINES = 40;  // (a voice's round start radio: every line of CS2's four concepts — at most 29 in CS2's sets, ~1 s each)
export const MAX_VO_LINES = 400;   // (a voice's radio commands + chat wheel, or its bot chatter: some 100–250 playable lines in CS2's sets)
// CS2's round start radio (talker concepts, scripts/talker/<voice>.vrr): when the freeze ends one player of each team says
// one of these on the team radio, in their agent's voice (the four concepts every voice's response rules list).
export const ROUND_START_CONCEPTS = ['radio.go', 'radio.letsgo', 'radio.locknload', 'radio.moveout'];
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : d; };
const has = k => process.argv.includes(k);
// --only aliases that expand to every agent voice the game can use (this computer's agents and the sides' defaults); 'vo'
// is all of them: the round start radio, the grenade lines, the radio commands + chat wheel, and the bots' chatter.
export const VO_ALIASES = ['radio.start', 'vo.nade', 'vo.radio', 'vo.bot'];
// A kit's roles → CS2's event names, Music.<Role>.<kit> (dist/gd-sounds.js MUSIC_ROLES: the same table — tests check).
export const MUSIC_ROLES = { won: 'WonRound', lost: 'LostRound', mvp: 'MVPAnthem', start: 'StartRound', action: 'StartAction', ten: 'TenSecCount', bomb: 'BombPlanted', bomb10: 'BombTenSecCount', death: 'DeathCam' };
export const DEFAULT_KIT = 'valve_cs2_01';
const S2V = cs2 => join(cs2, 'tools/s2v/Source2Viewer-CLI'), VPK = cs2 => join(cs2, 'game/game/csgo/pak01_dir.vpk');
const relOf = f => f.includes('/') ? `soundevents/${f}.vsndevts` : `soundevents/game_sounds_${f}.vsndevts`;
// One decompiled file (a path inside the depot, e.g. soundevents/vo/agents/game_sounds_sas.vsndevts): from a folder of
// decompiled files (at its depot path, without the leading soundevents/, or flat by name), or decompiled now from the
// depot into the cache. null when neither has it.
export function eventFile(rel, { dir = null, cs2 = join(homedir(), 'CS2-extract') } = {}) {
  if (dir) { for (const p of [join(dir, rel), join(dir, rel.replace(/^soundevents\//, '')), join(dir, rel.split('/').pop())]) if (existsSync(p)) return p; return null; }
  const src = join(cs2, 'export', 'soundevents-txt'), out = join(src, rel); if (existsSync(out)) return out; mkdirSync(src, { recursive: true });
  try { execFileSync(join(cs2, 'tools/s2v/Source2Viewer-CLI'), ['-i', join(cs2, 'game/game/csgo/pak01_dir.vpk'), '-f', rel + '_c', '-o', src, '-d'], { stdio: 'ignore' }); } catch {}
  return existsSync(out) ? out : null;
}
// The soundevents as one table: from a folder of decompiled .vsndevts, or decompiled now from the depot (cached).
export function loadEvents({ dir = null, cs2 = join(homedir(), 'CS2-extract') } = {}) {
  return mergeEvents(...EVENT_FILES.map(f => eventFile(relOf(f), { dir, cs2 })).filter(Boolean).map(p => parseKV3(readFileSync(p, 'utf8'))));
}
// A voice's lines for some talker concepts, from CS2's response rules (scripts/talker/<voice>.vrr): [[sound event…] per
// concept]. A concept is matched with its exact case (TLK_radio.takingfire, TLK_Radio.Affirmitive) and EVERY rule that
// requires it is read (a concept can have several: '(1)' groups, conditional variants), each rule's RESPONSE groups
// expanded to their SPEAK lines. 'Concept' alone takes the rules with no other criterion; 'Concept@Crit' (or
// 'Concept@A+B') takes the conditional variant whose rule also needs exactly those criteria (Radio.NeedBackup@IsSaidBombPlant:
// CS2 picks it, the better match, once the bomb is planted). Criteria that always hold here are not counted: Is<voice>,
// IsTalk<voice> (the 1 s block: gd-vo.js), IsNottraining1 / IsNotar_shoots (not those maps) and the Not<context><voice>
// guards the host keeps itself (gd-vo.js voCtx: SaidRoundEnd, SaidPepTalkScared); a rule for a map we don't have
// (Isde_bank) never matches. A rule with no responses is an empty set (silent, as CS2).
export const TALK_ALWAYS = /^(Is(Talk)?[a-z_0-9]+|IsNottraining1|IsNotar_shoots|NotSaid(RoundEnd|PepTalkScared)[a-z_0-9]+)$/;
const TALK_KEEP = /^(Is(BombSite[ABC]?|SaidBombPlant|AllAlive|OneLeft|EarlyInRound|BDamage|BlindFromFlashbang)$|Is(de|cs|ar|gd)_|TDM_)/;   // (real conditions, never 'always': a map's own rule — Isde_bank — never matches here)
export function talkerLines(vrr, concepts = ROUND_START_CONCEPTS) { const G = {}; for (const g of vrr?.m_ResponseGroups || []) G[g.m_name] = g;
  const speak = (rs, d) => (rs || []).flatMap(r => r.m_type === 'SPEAK' ? [r.m_value] : r.m_type === 'RESPONSE' && d < 5 ? speak(G[r.m_value]?.m_responses, d + 1) : []);
  const rules = Object.values(G).filter(g => g.m_pEmbeddedRule?.m_Requirements?.length);
  return concepts.map(c => { const at = c.indexOf('@'), base = at < 0 ? c : c.slice(0, at), want = at < 0 ? '' : c.slice(at + 1).split('+').sort().join('+'), out = [];
    for (const g of rules) { const R = g.m_pEmbeddedRule.m_Requirements; if (!R.includes('TLK_' + base)) continue;
      const extra = R.filter(r => !r.startsWith('TLK_') && (TALK_KEEP.test(r) || !TALK_ALWAYS.test(r))).sort().join('+'); if (extra !== want) continue;
      for (const e of speak(g.m_responses, 0)) if (!out.includes(e)) out.push(e); }
    return out; }); }
// The agent voices' sound events as one table (every vo/agents/game_sounds_*.vsndevts there is): some rules speak another
// voice's line (16 of CS2's: sas's Bombsite A! is seal's ctmap_de_aztec04). Cached per folder.
const AGENT_EV = new Map();
export function agentEvents(voice, { dir = null, cs2 = join(homedir(), 'CS2-extract') } = {}) {
  const own = eventFile(`soundevents/vo/agents/game_sounds_${voice}.vsndevts`, { dir, cs2 }); if (!own) return null; eventFile('soundevents/vo/agents/game_sounds_seal.vsndevts', { dir, cs2 });
  const folder = dirname(own); let EV = AGENT_EV.get(folder);
  if (!EV) { EV = {}; for (const f of readdirSync(folder).filter(f => /^game_sounds_[\w]+\.vsndevts$/.test(f)).sort()) try { Object.assign(EV, parseKV3(readFileSync(join(folder, f), 'utf8'))); } catch {} AGENT_EV.set(folder, EV); }
  return EV; }
// A voice's lines for some concepts, resolved: the files of every line (deduplicated, at most `max`) and, per concept, the
// indices of its lines in them (sets: the game picks a concept, then one of its lines — as CS2 does), plus the tuning of
// the first line; skipped: the lines CS2's rules name that are no sound event in the install (2.8k of them across the
// voices — newer voices' rules list lines never shipped: CS2 can't play them either). null when the voice's response
// rules or sound events are not there.
// concepts: the talker concepts to read (default the round start's; a grenade throw's: gd-nade-vo.js NADE_VO_CONCEPTS;
// the radio's and bot chatter's: gd-radio.js RADIO_VO_CONCEPTS / BOT_VO_CONCEPTS — max MAX_VO_LINES for those).
export function loadTalker(voice, { dir = null, cs2 = join(homedir(), 'CS2-extract') } = {}, concepts = ROUND_START_CONCEPTS, max = MAX_LINES) {
  const vp = eventFile(`scripts/talker/${voice}.vrr`, { dir, cs2 }), EV = agentEvents(voice, { dir, cs2 }); if (!vp || !EV) return null;
  const per = talkerLines(parseKV3(readFileSync(vp, 'utf8')), concepts), files = []; let first = null, skipped = 0;
  const sets = per.map(evs => { const s = []; for (const n of evs) { const r = resolveEvent(EV, n); if (!r?.files?.length) { skipped++; continue; } first ??= r; let i = files.indexOf(r.files[0]); if (i < 0 && files.length < max) { files.push(r.files[0]); i = files.length - 1; } if (i >= 0 && !s.includes(i)) s.push(i); } return s; });
  return first ? { voice, concepts, files, sets, r: first, skipped } : null; }
// ── Music kits ──
// The kits in a depot listing (Source2Viewer-CLI -l -f soundevents/music/: 'soundevents/music/<kit>/game_sounds_music.vsndevts_c CRC:… size:…').
export const parseKitList = text => [...new Set([...String(text).matchAll(/soundevents\/music\/([\w.-]+)\/game_sounds_music\.vsndevts(?:_c)?\b/g)].map(m => m[1]))].sort();
// Every kit of the install: from a folder of decompiled files (<dir>/soundevents/music/<kit>/, or <dir>/music/<kit>/), or
// the depot's listing.
export function listKits({ dir = null, cs2 = join(homedir(), 'CS2-extract') } = {}) {
  if (dir) { for (const d of [join(dir, 'soundevents', 'music'), join(dir, 'music')]) if (existsSync(d)) return readdirSync(d).filter(k => existsSync(join(d, k, 'game_sounds_music.vsndevts'))).sort(); return []; }
  try { return parseKitList(execFileSync(S2V(cs2), ['-i', VPK(cs2), '-l', '-f', 'soundevents/music/'], { encoding: 'utf8', maxBuffer: 1 << 24, stdio: ['ignore', 'pipe', 'ignore'] })); } catch { return []; } }
// One kit's events (decompiled, cached like the rest), or null.
export function loadKit(kit, { dir = null, cs2 = join(homedir(), 'CS2-extract') } = {}) { const p = eventFile(relOf('music/' + kit + '/game_sounds_music'), { dir, cs2 }); return p ? parseKV3(readFileSync(p, 'utf8')) : null; }
const truthy = v => v === true || v === 'true' || v === 1;
// A kit track's csgo_music play rules (gd-sounds.js musicStart): pts — per file [startpoint_0N, endpoint_0N] (s); loop —
// loop_track; stopAt — stop_at_time; fadeIn — [volume_fade_initial_input_min, _max, _map_min, _map_max]; fadeOut —
// volume_fade_out_input_max. Numbers and flags only.
export function musicFields(raw, n = 1) { const num = k => Number.isFinite(+raw?.[k]) && raw[k] !== '' && raw[k] !== undefined ? +raw[k] : 0, out = {};
  const pts = Array.from({ length: n }, (_, i) => { const k = String(i + 1).padStart(2, '0'); return [r3(num('startpoint_' + k)), r3(num('endpoint_' + k))]; }); if (pts.some(([a, b]) => a > 0 || b > 0)) out.pts = pts;
  if (truthy(raw?.loop_track)) out.loop = true; if (num('stop_at_time') > 0) out.stopAt = r3(num('stop_at_time'));
  if (raw && ['min', 'max', 'map_min', 'map_max'].every(k => raw['volume_fade_initial_input_' + k] !== undefined)) out.fadeIn = ['min', 'max', 'map_min', 'map_max'].map(k => r3(num('volume_fade_initial_input_' + k)));
  if (num('volume_fade_out_input_max') > 0) out.fadeOut = r3(num('volume_fade_out_input_max')); return out; }
// What one kit needs: per role, its event's files (all of them, at most MAX_TAKES: StartAction has two) and tuning, with
// its play rules. Keys: 'music.<role>@<kit>' — the default kit's 'music.<role>' (the plain events of dist/gd-sounds.js).
export function kitPlan(kit, EVk) { const out = {};
  for (const [role, R] of Object.entries(MUSIC_ROLES)) { const id = kit === DEFAULT_KIT ? 'music.' + role : 'music.' + role + '@' + kit, name = `Music.${R}.${kit}`, r = EVk && resolveEvent(EVk, name);
    if (!r || !r.files.length) { out[id] = { cs2: name, files: [], missing: r ? 'no files in the event' : 'event not in this kit' }; continue; }
    const files = r.files.slice(0, MAX_TAKES); out[id] = { cs2: name, files, ...tuning(r), ...musicFields(rawEvent(EVk, name), files.length) }; }
  return out; }
// The kits' names (CS2's own, English): items_game's music_definitions (name → loc_name) and csgo_english's tokens.
// Short UI strings, kept in the user's own manifest only.
export function kitNamesOf(itemsGame, english) { const tok = {}, out = {};
  for (const m of String(english || '').matchAll(/"(musickit_[^"]+)"\s+"([^"]*)"/gi)) tok[m[1].toLowerCase()] = m[2];
  for (const m of String(itemsGame || '').matchAll(/"name"\s+"([\w.-]+)"\s+"loc_name"\s+"#(musickit_[^"]+)"/gi)) { const n = tok[m[2].toLowerCase()]; if (n && !out[m[1]]) out[m[1]] = n; }
  return out; }
// A plain file of the depot (no decompiling: items_game.txt, csgo_english.txt), cached; from <dir> by its path or name.
export function depotText(rel, { dir = null, cs2 = join(homedir(), 'CS2-extract') } = {}) {
  if (dir) { for (const p of [join(dir, rel), join(dir, rel.split('/').pop())]) if (existsSync(p)) return readFileSync(p, 'utf8'); return null; }
  const src = join(cs2, 'export', 'depot-txt'), out = join(src, rel); if (!existsSync(out)) { mkdirSync(src, { recursive: true }); try { execFileSync(S2V(cs2), ['-i', VPK(cs2), '-f', rel, '-o', src], { stdio: 'ignore' }); } catch {} }
  return existsSync(out) ? readFileSync(out, 'utf8') : null; }
export const kitNames = o => kitNamesOf(depotText('scripts/items/items_game.txt', o), depotText('resource/csgo_english.txt', o));
// The --kits list: 'all' (every kit of the install), 'none', or named kits (unknown ones dropped, the default kit always
// with any: its tracks carry the plain ids' loop points).
export function kitsWanted(arg, all) { if (!arg || arg === 'none') return []; const want = arg === 'all' ? all : arg.split(',').map(k => k.trim()).filter(k => all.includes(k)); return [...new Set([...(all.includes(DEFAULT_KIT) ? [DEFAULT_KIT] : []), ...want])]; }
const r3 = v => Math.round(v * 1000) / 1000, r1 = v => Math.round(v * 10) / 10;
// CS2's tuning of one event as the game stores it.
export const tuning = r => ({ vol: r3(r.volume), curve: (r.curve || []).map(p => [r1(p[0]), r3(p[1])]), limit: r.limit, occl: r3(r.occl), pitch: [r3(r.pitch + r.pitchRand[0]), r3(r.pitch + r.pitchRand[1])], delay: r3(r.delay) });
// dist/gd-sounds-ref.js: [volume, curve, instance limit, occlusion, pitch lo, pitch hi, delay] per CS2 event GD uses.
export function refModule(EV, EVENTS) { const out = {}, miss = [];
  for (const e of Object.values(EVENTS)) { if (!e.cs || out[e.cs]) continue; const r = resolveEvent(EV, e.cs); if (!r) { miss.push(e.cs); continue; } const t = tuning(r); out[e.cs] = [t.vol, t.curve, t.limit, t.occl, t.pitch[0], t.pitch[1], t.delay]; }
  let s = '// Generated by tools/import-cs2-sounds.mjs --ref from CS2\'s soundevents (game_sounds_*.vsndevts of the local install):\n// CS2\'s reference values for the events Global Defensive uses (dist/gd-sounds.js) — [volume, distance curve [[Hammer\n// units, gain]…], instance limit per source (0: none), occlusion intensity, pitch lo, pitch hi, delay s]. Numbers only;\n// no audio. Regenerate after a CS2 update; do not edit by hand.\nexport const REF = {\n';
  const ks = Object.keys(out); for (let i = 0; i < ks.length; i += 3) s += '  ' + ks.slice(i, i + 3).map(k => `'${k}': ${JSON.stringify(out[k])}`).join(', ') + ',\n';
  return { text: s + '};\n', miss }; }
// A CS2 file path → this computer's name and file for it ('sounds/weapons/c4/c4_disarmstart' → cs2:weapons/c4/c4_disarmstart).
export const nameOf = path => 'cs2:' + path.replace(/^sounds\//, ''), fileOf = path => 'sounds/cs2/' + path.replace(/^sounds\//, '') + '.ogg';
// What one event needs: CS2's event, its files (at most MAX_TAKES) and tuning.
// talk(voice, concepts): loadTalker, for the events that are a voice's talker lines (e.talker: the round start radio,
// e.concepts: another set of concepts — vo.nade.<voice>, the grenade-throw lines).
export function plan(EV, EVENTS, talk = null) { const out = {};
  for (const e of Object.values(EVENTS)) { if (e.talker) { const T = talk?.(e.talker, e.concepts || ROUND_START_CONCEPTS, e.maxLines || MAX_LINES); out[e.id] = T?.files.length ? { cs2: `${e.talker}.vrr: TLK_${T.concepts.length > 8 ? T.concepts.slice(0, 3).join('|') + `|… (${T.concepts.length} concepts)` : T.concepts.join('|')}`, files: T.files, sets: T.sets, ...(T.skipped ? { skipped: T.skipped } : {}), ...tuning(T.r) } : { cs2: `${e.talker}.vrr`, files: [], missing: 'voice not in this install' }; continue; }
    if (!e.cs) continue; const r = resolveEvent(EV, e.cs); if (!r || !r.files.length) { out[e.id] = { cs2: e.cs, files: [], missing: r ? 'no files in the event' : 'event not in these soundevents' }; continue; }
    out[e.id] = { cs2: e.cs, files: r.files.slice(0, MAX_TAKES), ...tuning(r) }; }
  return out; }
function backup(assets, cs2) { const to = join(cs2, 'backup', 'sounds-v50'); if (existsSync(join(to, 'manifest.json'))) return to; mkdirSync(to, { recursive: true });
  if (existsSync(join(assets, 'sounds'))) cpSync(join(assets, 'sounds'), join(to, 'sounds'), { recursive: true }); cpSync(join(assets, 'manifest.json'), join(to, 'manifest.json')); return to; }
// Decode one CS2 file (Source 2 Viewer: the sound inside, WAV or MP3, cached under export/sounds like sounds_cs2.py),
// then Ogg Opus (kept stereo: the game folds a placed sound to mono itself, and your own gun keeps its stereo).
function extract(path, cs2, assets, cache = join(cs2, 'export', 'sounds')) { const tmp = join(cache, path.replace(/\//g, '__') + '.snd'), dst = join(assets, fileOf(path)); mkdirSync(dirname(tmp), { recursive: true });
  if (!existsSync(tmp)) try { execFileSync(join(cs2, 'tools/s2v/Source2Viewer-CLI'), ['-i', join(cs2, 'game/game/csgo/pak01_dir.vpk'), '-f', path + '.vsnd_c', '-o', tmp, '-d'], { stdio: 'ignore', cwd: dirname(tmp) }); } catch {}
  if (!existsSync(tmp) || statSync(tmp).size < 64) return false;
  if (!existsSync(dst) || statSync(dst).mtimeMs < statSync(tmp).mtimeMs) { mkdirSync(dirname(dst), { recursive: true }); execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', tmp, '-c:a', 'libopus', '-b:a', /weapons\/[^/]+\/[^/]*(_0\d|-1|distant)/.test(path) ? '112k' : '96k', dst]); }
  return true; }
// cache: where the decoded CS2 files are kept between runs (default ~/CS2-extract/export/sounds); talk: loadTalker.
// kits: { <kit>: its events (loadKit) } — every role of each merged into the plan (kitPlan); names: models.musicKitNames.
export function importSounds({ EV, EVENTS, assets, cs2, dry = false, only = null, log = console.log, cache = undefined, talk = null, kits = null, names = null }) {
  const manP = join(assets, 'manifest.json'); if (!existsSync(manP)) throw new Error('no ' + manP + ' (import the CS2 models first: tools/import-cs2-models.mjs)');
  const man = JSON.parse(readFileSync(manP, 'utf8')); man.models ??= {}; const snd = man.models.sounds ??= {}, P = plan(EV, only ? Object.fromEntries(Object.entries(EVENTS).filter(([id]) => only.includes(id))) : EVENTS, talk);   // (--only: just those events; the rest of models.gdSounds is kept)
  for (const [kit, EVk] of Object.entries(kits || {})) Object.assign(P, kitPlan(kit, EVk));   // (--kits: every kit's round — the default kit's replaces its plain ids' entries, with the loop points)
  if (kits) log(`${Object.keys(kits).length} music kits`);
  const byFrom = new Map(Object.entries(snd).map(([n, s]) => [String(s.from || '').replace(/^CS2: /, ''), n]));   // (a file already imported under another name: reused, not copied again)
  const paths = [...new Set(Object.values(P).flatMap(p => p.files))]; log(`${Object.keys(P).length} GD events with a CS2 event · ${paths.length} CS2 files (${paths.filter(p => byFrom.has(p)).length} already imported)`);
  if (dry) return { plan: P, paths };
  log('backup:', backup(assets, cs2));
  { const d = new Date(), z = v => String(v).padStart(2, '0'), bak = join(assets, `manifest.bak-sounds-${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}-${z(d.getHours())}${z(d.getMinutes())}${z(d.getSeconds())}.json`);
    cpSync(manP, bak); log('manifest backup:', bak); }   // (every run: the one-time sounds-v50 copy above is the first import's only)
  const done = new Map(); let n = 0;
  for (const p of paths) { if (byFrom.has(p) && existsSync(join(assets, snd[byFrom.get(p)].file))) { done.set(p, byFrom.get(p)); continue; }
    if (extract(p, cs2, assets, cache)) { const name = nameOf(p); snd[name] = { file: fileOf(p), from: 'CS2: ' + p }; done.set(p, name); } if (++n % 25 === 0) log(`  ${n} decoded…`); }
  const gd = {}, missing = {};
  for (const [id, p] of Object.entries(P)) { const files = p.files.map(f => done.get(f)).filter(Boolean); if (!files.length) { missing[id] = { cs2: p.cs2, need: p.files, why: p.missing || 'not decoded' }; continue; } const { files: _, missing: __, ...t } = p;
    if (p.sets) { const at = []; let j = 0; for (const f of p.files) at.push(done.get(f) ? j++ : -1); t.sets = p.sets.map(s => s.map(i => at[i]).filter(i => i >= 0)); }   // (a radio line that failed to decode: its concept keeps the others)
    gd[id] = { ...t, files }; }
  man.models.gdSounds = only ? { ...(man.models.gdSounds || {}), ...gd } : gd;
  if (kits) { const G = man.models.gdSounds, got = Object.keys(kits).filter(k => ['won', 'lost', 'mvp'].every(ro => G[k === DEFAULT_KIT ? 'music.' + ro : 'music.' + ro + '@' + k]?.files?.length));   // (a kit that came with its round's end; the menu lists these)
    man.models.musicKits = [...new Set([...(only ? man.models.musicKits || [] : []), ...got])].sort((a, b) => (b === DEFAULT_KIT) - (a === DEFAULT_KIT) || a.localeCompare(b));
    if (names) man.models.musicKitNames = { ...(man.models.musicKitNames || {}), ...names }; log(`music kits: ${man.models.musicKits.length}`); }
  man.hash = (Date.now().toString(36) + Math.random().toString(36).slice(2, 6)).slice(0, 12);
  // (the manifest read again just before writing, and only this import's parts changed in it: another tool — the map
  // import — may have written it while the files decoded; its changes are kept)
  { let cur = null; try { cur = JSON.parse(readFileSync(manP, 'utf8')); } catch {} if (cur && cur !== man) { cur.models ??= {}; cur.models.sounds = { ...(cur.models.sounds || {}), ...snd }; cur.models.gdSounds = only ? { ...(cur.models.gdSounds || {}), ...gd } : man.models.gdSounds;
      if (kits) { cur.models.musicKits = man.models.musicKits; if (names) cur.models.musicKitNames = man.models.musicKitNames; } cur.hash = man.hash; Object.keys(man).forEach(k => delete man[k]); Object.assign(man, cur); } }
  writeFileSync(manP, JSON.stringify(man, null, 1)); log(`installed ${Object.keys(gd).length} GD events · ${Object.keys(missing).length} without files · manifest hash ${man.hash}`);
  return { gd, missing }; }
// docs/GD-SOUNDS.md: every event, CS2's event and file(s), whether this computer's import covers it, and what is missing.
export function docText(EV, EVENTS, gd = {}) { const rows = [], miss = [];
  const cat = e => e.cat === 'ui' ? 'UI 2D' : e.cat === 'own' ? 'own 2D' : e.cat === 'music' ? 'music 2D' : e.cat === 'radio' ? 'team radio 2D' : 'world (yours 2D)';
  for (const e of Object.values(EVENTS)) { if (e.talker) { const have = gd[e.id]?.files?.length || 0; rows.push(`| \`${e.id}\` | ${cat(e)} | ${e.talker}.vrr: TLK_${(e.concepts || ROUND_START_CONCEPTS).join(' / ')} | \`sounds/vo/agents/${e.talker}/…\` | silent | | ${have ? `yes (${have})` : 'not imported'} |`); continue; }
    const r = e.cs ? resolveEvent(EV, e.cs) : null, files = r?.files || [], have = gd[e.id]?.files?.length || 0;
    const status = !e.cs ? 'no CS2 event' : !r ? 'CS2 event not found' : have ? `yes (${have})` : 'missing';
    if (e.cs && !have) miss.push(`- \`${e.id}\` — ${e.cs}: ${files.length ? files.slice(0, MAX_TAKES).map(f => '`' + f + '.vsnd_c`').join(', ') : '(no files in the event)'}`);
    rows.push(`| \`${e.id}\` | ${cat(e)} | ${e.cs || '—'} | ${files.length ? '`' + files[0] + '`' + (files.length > 1 ? ` +${files.length - 1}` : '') : '—'} | ${e.f.length ? '`' + e.f[0] + '`' + (e.f.length > 1 ? ` +${e.f.length - 1}` : '') : e.syn ? 'synth: ' + e.syn : 'silent'} | ${e.clip ? 'clip `' + e.clip + '`' : ''} | ${status} |`); }
  const kits = {}; for (const [id, e] of Object.entries(gd)) { const m = /^music\.(\w+)@([\w.-]+)$/.exec(id); if (m && e?.files?.length) (kits[m[2]] ??= []).push(m[1]); }   // (one summary row per imported kit)
  return { rows, miss, kits: Object.entries(kits).sort(([a], [b]) => a.localeCompare(b)).map(([k, ro]) => `| \`${k}\` | ${ro.length} | ${ro.join(', ')} |`) }; }
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const cs2 = arg('--cs2', join(homedir(), 'CS2-extract')), assets = arg('--assets', join(REPO, 'user-assets'));
  const { EVENTS } = await import('../dist/gd-sounds.js');
  if (has('--ref')) { const EV = loadEvents({ dir: arg('--ref', null) || arg('--events', null), cs2 }), { text, miss } = refModule(EV, EVENTS); writeFileSync(join(REPO, 'dist/gd-sounds-ref.js'), text); console.log('dist/gd-sounds-ref.js written', miss.length ? 'missing: ' + miss.join(', ') : ''); }
  else if (has('--doc')) { const EV = loadEvents({ dir: arg('--events', null), cs2 }), man = existsSync(join(assets, 'manifest.json')) ? JSON.parse(readFileSync(join(assets, 'manifest.json'), 'utf8')) : {}, { rows, miss } = docText(EV, EVENTS, man.models?.gdSounds || {});
    const p = join(REPO, 'docs/GD-SOUNDS.md'), old = existsSync(p) ? readFileSync(p, 'utf8') : '', head = old.includes('<!-- table -->') ? old.slice(0, old.indexOf('<!-- table -->')) : '# Global Defensive sounds\n\n', kitRows = docText(EV, EVENTS, man.models?.gdSounds || {}).kits;
    writeFileSync(p, head + '<!-- table -->\n| Event | Category | CS2 event | CS2 file | Shipped placeholder | Tied to | Local CS2 copy |\n|---|---|---|---|---|---|---|\n' + rows.join('\n') + `\n\n## Missing on this computer (${new Date().toISOString().slice(0, 10)})\n\nEach is a \`.vsnd_c\` in \`game/csgo/pak01_dir.vpk\`; the import decodes it with Source 2 Viewer (WAV or MP3 inside) and stores Ogg Opus (96–112 kbps, the file's own channels) in \`user-assets/sounds/cs2/\`.\n\n` + (miss.join('\n') || '- none') + '\n' + (kitRows.length ? `\n## Music kits on this computer (besides ${DEFAULT_KIT}, under the plain music.* ids)\n\n| Kit | Tracks | Roles |\n|---|---|---|\n${kitRows.join('\n')}\n` : ''));
    console.log('docs/GD-SOUNDS.md written:', rows.length, 'events,', miss.length, 'missing'); }
  else { const dir = arg('--events', null), EV = loadEvents({ dir, cs2 }), { roundStartVoices } = await import('../dist/gd-sounds.js');
    const man = existsSync(join(assets, 'manifest.json')) ? JSON.parse(readFileSync(join(assets, 'manifest.json'), 'utf8')) : {};
    const voices = roundStartVoices(man.models?.agents), only = arg('--only', null)?.split(',').flatMap(id => id === 'vo' ? VO_ALIASES : [id]).flatMap(id => id === 'radio.start' || VO_ALIASES.includes(id) ? voices.map(v => id + '.' + v) : [id]) || null;   // (radio.start / vo.nade / vo.radio / vo.bot — and vo: all four — the voices of this computer's agents and the sides' defaults)
    const events = only ? EVENTS : Object.fromEntries(Object.entries(EVENTS).filter(([, e]) => !e.talker || voices.includes(e.talker)));   // (a full import: those voices only, not all of CS2's)
    const kitArg = arg('--kits', only ? (only.some(id => id === 'music' || id.startsWith('music.')) ? 'all' : 'none') : 'all'), kitIds = kitsWanted(kitArg, kitArg === 'none' ? [] : listKits({ dir, cs2 }));   // (--kits: all on a full import — the user's own install, every kit)
    const kits = kitIds.length ? Object.fromEntries(kitIds.map(k => [k, loadKit(k, { dir, cs2 })]).filter(([, e]) => e)) : null, names = kits ? kitNames({ dir, cs2 }) : null;
    const onlyIds = only?.filter(id => id !== 'music') || null;   // ('music' alone: the kits' tracks, no other event)
    importSounds({ EV, EVENTS: events, assets, cs2, dry: has('--dry'), only: onlyIds, cache: arg('--cache', undefined), talk: (v, c, m) => loadTalker(v, { dir, cs2 }, c, m), kits, names }); }
}
