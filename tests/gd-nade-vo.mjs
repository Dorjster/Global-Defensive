// Global Defensive · CS2's grenade-throw voice lines (dist/gd-nade-vo.js), against a recording stand-in for Web Audio
// (nothing is heard). Checks:
//  · the host's cue (arena-nades.js throwNade → nadeVoCue): every kind maps to CS2's talker concept, the take counter is
//    the host's (g.vo on the grenade), the 1 s block per side voice (Talk<voice>:1:1), no cue without a side, a bot and
//    a player controlling a bot speak in their side's voice;
//  · bagLine: CS2's no-repeat response groups, the same on every computer;
//  · the client (createNadeVo): once per grenade, the team and spectators only (never the enemy), yours 2D and others
//    placed at the head, the radio chat line ([CT] / [T] for a spectator), a late joiner's stale grenade never heard, a
//    line still decoding tried again, nothing played (no stand-in) without the import;
//  · gd-sounds.js: the vo.nade.<voice> events (placed, flat curve, VO group), nadeVoEvent's fallback, gdPlay's real path;
//  · the importer: --only vo.nade, the concepts read from a voice's response rules (synthetic files).
import assert from 'node:assert/strict'; import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
let n = 0; const ok = (c, m) => { assert(c, m); n++; if (process.env.V) console.log('  ok ' + m); };
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// (a recording Web Audio, as tests/gd-c4-sounds.mjs)
class Param { constructor(v) { this.value = v; } setValueAtTime(v) { this.value = v; return this; } linearRampToValueAtTime() { return this; } exponentialRampToValueAtTime() { return this; } cancelScheduledValues() { return this; } setTargetAtTime() { return this; } }
class Node { constructor(c, kind) { this.ctx = c; this.kind = kind; this.out = []; this.channelCount = 2; this.channelCountMode = 'max'; } connect(d) { this.out.push(d); return d; } disconnect() {} }
const fakeBuffer = (ch, len, sr) => { const data = Array.from({ length: ch }, () => new Float32Array(len)); return { numberOfChannels: ch, length: len, sampleRate: sr, duration: len / sr, getChannelData: i => data[i], copyToChannel: (s, i) => data[i].set(s) }; };
class FakeCtx {
  constructor() { this.currentTime = 0; this.sampleRate = 48000; this.state = 'running'; this.started = []; this.destination = new Node(this, 'dest');
    const P = v => new Param(v); this.listener = { positionX: P(0), positionY: P(0), positionZ: P(0), forwardX: P(0), forwardY: P(0), forwardZ: P(-1), upX: P(0), upY: P(1), upZ: P(0) }; }
  resume() {}
  createBufferSource() { const s = new Node(this, 'src'); s.playbackRate = new Param(1); s.buffer = null; s.start = t => { s.t0 = t; this.started.push(s); }; s.stop = () => {}; return s; }
  createGain() { const g = new Node(this, 'gain'); g.gain = new Param(1); return g; }
  createBiquadFilter() { const f = new Node(this, 'biquad'); f.type = 'lowpass'; f.frequency = new Param(350); f.Q = new Param(1); f.gain = new Param(0); return f; }
  createPanner() { const p = new Node(this, 'panner'); Object.assign(p, { panningModel: 'equalpower', distanceModel: 'inverse', refDistance: 1, rolloffFactor: 1, maxDistance: 10000, positionX: new Param(0), positionY: new Param(0), positionZ: new Param(0) }); return p; }
  createDynamicsCompressor() { const d = new Node(this, 'comp'); for (const k of ['threshold', 'knee', 'ratio', 'attack', 'release']) d[k] = new Param(0); return d; }
  createWaveShaper() { const w = new Node(this, 'shaper'); w.curve = null; return w; }
  createConvolver() { const v = new Node(this, 'conv'); v.buffer = null; return v; }
  createDelay() { const d = new Node(this, 'delay'); d.delayTime = new Param(0); return d; }
  createBuffer(ch, len, sr) { return fakeBuffer(ch, len, sr); }
  decodeAudioData() { return Promise.resolve(fakeBuffer(1, 48000, 48000)); }
}
globalThis.AudioContext = FakeCtx; globalThis.localStorage ??= { getItem: () => null, setItem() {} };
globalThis.fetch = async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8), json: async () => ({}) });

const VO = await import('../dist/gd-nade-vo.js');
const { nadeVoCue, bagLine, createNadeVo, NADE_VO_KINDS, NADE_VO_CONCEPTS, NADE_VO_TEXT, VO_BLOCK_MS, VO_FRESH_MS, VO_HEAD } = VO;
const { throwNade, NADES } = await import('../dist/arena-nades.js');

// ── 1. The concepts ──
assert.deepEqual(NADE_VO_KINDS, ['he', 'flash', 'smoke', 'decoy', 'molotov', 'incendiary']); n++;
assert.deepEqual(NADE_VO_CONCEPTS, ['Radio.FireInTheHole', 'Radio.Flashbang', 'Radio.Smoke', 'Radio.Decoy', 'Radio.Molotov', 'Radio.Incendiary']); n++;
ok(NADE_VO_KINDS.every(k => NADES[k] && typeof NADE_VO_TEXT[k] === 'string'), 'every grenade of the game has its concept and radio text');
ok(NADE_VO_TEXT.he === 'HE Grenade!' && NADE_VO_TEXT.flash === 'Flashbang!' && NADE_VO_TEXT.smoke === 'Smoke!', "CS2's chat text (SFUI_TitlesTXT_*_in_the_hole)");

// ── 2. The host's cue ──
const A = { x: 0, y: 10, z: 0, dx: 0, dy: 0, dz: -1 };
const mkGame = () => ({ arena: { loadout: { bob: { nades: ['he', 'flash', 'smoke', 'decoy'] }, cat: { nades: ['he', 'flash', 'smoke', 'incendiary'] }, ann: { nades: ['he', 'molotov', 'flash', 'smoke'] }, 'bot eli': { nades: ['he', 'flash'] }, dm: { nades: ['he'] } } },
  combat: { d: { teams: { bob: 'ct', cat: 'ct', ann: 't', 'bot eli': 't' }, round: { phase: 'live' } } } });
{ const G = mkGame(), last = () => G.combat.nades[G.combat.nades.length - 1];
  throwNade(G, 'Bob', 'he', A, 10000); ok(last().vo === 0 && last().kind === 'he', 'a throw: the host decides the take (g.vo = 0, the first of its group)');
  throwNade(G, 'Bob', 'flash', A, 10500); ok(last().vo === undefined, 'within 1 s the same side voice says nothing (Talk<voice>:1:1) — no g.vo');
  throwNade(G, 'Cat', 'smoke', A, 10900); ok(last().vo === undefined, 'the block is the voice\'s: a team mate of the same side too');
  throwNade(G, 'Ann', 'he', A, 10600); ok(last().vo === 0, 'the other side\'s voice is not blocked');
  throwNade(G, 'Bob', 'smoke', A, 11000); ok(last().vo === 0, 'after 1 s the voice speaks again (smoke: its own counter)');
  throwNade(G, 'Cat', 'he', A, 12100); ok(last().vo === 1, 'the HE counter of the side goes on: take 1');
  throwNade(G, 'Bot Eli', 'flash', A, 13000); ok(last().vo === 0 && last().by === 'Bot Eli', 'a bot speaks in its side\'s voice');
  G.combat.d.ctl = { ann: { n: 'Bot Eli' } }; throwNade(G, 'Ann', 'molotov', A, 14200); ok(last().vo === 0 && last().cb === 'Bot Eli', 'a player controlling a bot: the cue on his grenade (his side is the bot\'s)');
  throwNade(G, 'DM', 'he', A, 20000); ok(last().vo === undefined, 'no side (deathmatch): no voice cue');
  ok(nadeVoCue(G, 'Bob', 'nope', 30000) === -1 && nadeVoCue({}, 'Bob', 'he', 30000) === -1, 'unknown grenade or no match: -1');
  const s0 = nadeVoCue(G, 'Bob', 'decoy', 40000), s1 = nadeVoCue(G, 'Bob', 'decoy', 40000 + VO_BLOCK_MS - 1), s2 = nadeVoCue(G, 'Bob', 'decoy', 40000 + VO_BLOCK_MS);
  ok(s0 === 0 && s1 === -1 && s2 === 1, 'the block lasts exactly VO_BLOCK_MS');
  const G2 = mkGame(); G2.combat.d.teams = { bob: 'ct' }; throwNade(G2, 'Bob', 'he', A, 10000); ok(G2.combat.nades[0].vo === 0, 'a new match: counters and blocks start afresh'); }

// ── 3. bagLine ──
for (const len of [1, 2, 3, 4, 6, 7]) { let prev = -1, rep = 0; const runs = [];
  for (let k = 0; k < len * 12; k++) { const i = bagLine(len, k, 12345); assert(i >= 0 && i < len); if (i === prev && len > 1) rep++; prev = i; if (k % len === 0) runs.push(new Set()); runs[runs.length - 1].add(i); }
  ok(rep === 0 && runs.every(s => s.size === len), `bagLine(${len}): every line once per run, never the same twice in a row`); }
ok(bagLine(4, 9, 77) === bagLine(4, 9, 77) && bagLine(0, 3) === -1, 'deterministic (every computer the same line); none without lines');

// ── 4. The client ──
const SAS = { files: ['g1', 'g3', 'g4', 'g5', 'f1', 'f2', 'f3', 's1', 's2', 's3', 'd1', 'd2', 'd3', 'm1', 'm2', 'm3', 'm4'], sets: [[0, 1, 2, 3], [4, 5, 6], [7, 8, 9], [10, 11, 12], [13, 14, 15, 16], [13, 14, 15, 16]] };
const PHX = { files: ['t1', 't2', 't3', 'tf1', 'tf2', 'tf3', 'ts1', 'ts2', 'ts3', 'td1', 'td2', 'td3', 'tm1', 'tm2', 'tm3'], sets: [[0, 1, 2], [3, 4, 5], [6, 7, 8], [9, 10, 11], [12, 13, 14], []] };
function rig({ myKey = 'bob', myTeam = 'ct', imported = true, decoded = () => true } = {}) {
  const plays = [], chats = [], poses = { bob: { x: 1, y: 9.86, z: 2 }, ann: { x: 50, y: 9.86, z: -40 }, cat: { x: 5, y: 9.86, z: 5 }, 'bot eli': { x: -30, y: 9.86, z: 7 } };
  const V = createNadeVo({ play: (id, o) => { if (!decoded(o.name)) return false; plays.push({ id, at: o.at ? { ...o.at } : null, name: o.name, src: o.src, key: o.key }); return true; },
    event: side => imported ? (side === 'ct' ? 'vo.nade.sas' : 'vo.nade.phoenix') : null, res: id => id === 'vo.nade.sas' ? SAS : id === 'vo.nade.phoenix' ? PHX : null,
    me: () => myKey, team: () => myTeam, poseOf: k => poses[k] || null, callout: p => p.x > 40 ? 'Long A' : 'CT Spawn', chat: m => chats.push(m) });
  return { V, plays, chats }; }
const frame = (nades, teams = { bob: 'ct', cat: 'ct', ann: 't', 'bot eli': 't' }) => ({ combat: { nades, d: { teams } } });
const nd = (id, kind, by, at, vo) => ({ id, kind, by, at, x: 0, y: 3, z: 0, ...(vo >= 0 ? { vo } : {}) });
{ const { V, plays, chats } = rig();
  const L = [nd('n1', 'he', 'Cat', 1000, 0)]; V.update(frame(L), 1050); V.update(frame(L), 1100); V.update(frame(L), 1500);
  ok(plays.length === 1 && plays[0].id === 'vo.nade.sas' && SAS.sets[0].includes(SAS.files.indexOf(plays[0].name)), 'a team mate\'s HE: one of the voice\'s Fire-in-the-hole lines, once');
  ok(plays[0].at && plays[0].at.x === 5 && Math.abs(plays[0].at.y - (9.86 - VO_HEAD)) < 1e-9 && plays[0].src === 'cat' && plays[0].key === undefined, 'placed at the thrower\'s head, his source (no gdPlay key: a still-decoding try must not spend it)');
  ok(chats.length === 1 && chats[0].text === 'HE Grenade!' && chats[0].kind === 'radio' && chats[0].name === 'Cat' && chats[0].callout === 'CT Spawn' && !chats[0].prefix, 'the radio chat line, with the callout');
  V.update(frame([...L, nd('n2', 'flash', 'Bob', 1600, 0)]), 1650); ok(plays.length === 2 && plays[1].at === null && SAS.sets[1].includes(SAS.files.indexOf(plays[1].name)), 'your own flash: 2D (CS2: unplaced within 25 HU)');
  V.update(frame([nd('n3', 'smoke', 'Ann', 1700, 0)]), 1710); ok(plays.length === 2 && chats.length === 2 && V.stats.enemy === 1, 'an enemy\'s throw: no voice, no chat line (team radio)');
  V.update(frame([nd('n4', 'smoke', 'Cat', 1800)]), 1810); ok(plays.length === 2 && chats.length === 3, 'blocked by the host (no g.vo): the chat line, no voice');
  V.update(frame([nd('n5', 'decoy', 'Cat', 1000, 0)]), 1000 + VO_FRESH_MS + 1); ok(plays.length === 2 && chats.length === 3 && V.stats.stale === 1, 'a grenade thrown before you saw it (a late joiner): never heard'); }
{ const { V, plays, chats } = rig({ myKey: 'spec1', myTeam: 'spec' });
  V.update(frame([nd('n1', 'he', 'Cat', 1000, 0), nd('n2', 'molotov', 'Ann', 1000, 2)]), 1010);
  ok(plays.length === 2 && plays[1].id === 'vo.nade.phoenix' && PHX.sets[4].includes(PHX.files.indexOf(plays[1].name)), 'a spectator hears both sides, each in its voice');
  ok(chats[0].prefix === '[CT] ' && chats[1].prefix === '[T] ' && chats[1].callout === 'Long A', 'a spectator\'s chat: CS2\'s [CT] / [T] prefix'); }
{ const { V, plays } = rig({ myKey: 'ann', myTeam: 't' });
  V.update(frame([nd('n1', 'incendiary', 'Bot Eli', 1000, 0)]), 1010); ok(plays.length === 0 && V.stats.silent === 1, 'a voice with no line for the concept (phoenix: no Incendiary rule) says nothing');
  V.update(frame([nd('n2', 'flash', 'Bot Eli', 2000, 0)]), 2010); ok(plays.length === 1 && plays[0].at.x === -30, 'a bot\'s flash: its voice from its own head'); }
{ const C = [nd('n1', 'he', 'Cat', 1000, 0)];
  const A1 = rig({ myKey: 'bob' }), A2 = rig({ myKey: 'cat' }), A3 = rig({ myKey: 'x', myTeam: 'spec' }); A1.V.update(frame(C), 1010); A2.V.update(frame(C), 1010); A3.V.update(frame(C), 1010);
  ok(A1.plays[0].name === A2.plays[0].name && A2.plays[0].name === A3.plays[0].name, 'every computer plays the same take'); }
{ let ready = false; const { V, plays } = rig({ decoded: () => ready });
  V.update(frame([nd('n1', 'he', 'Cat', 1000, 0)]), 1010); ok(plays.length === 0, 'still decoding: not played yet');
  ready = true; V.update(frame([nd('n1', 'he', 'Cat', 1000, 0)]), 1100); ok(plays.length === 1 && V.stats.retry === 1, '…played on a later frame while fresh');
  ready = false; V.update(frame([nd('n2', 'he', 'Cat', 2000, 1)]), 2010); ready = true; V.update(frame([nd('n2', 'he', 'Cat', 2000, 1)]), 2000 + VO_FRESH_MS + 5); ok(plays.length === 1, '…and dropped once stale'); }
{ const { V, plays, chats } = rig({ imported: false }); V.update(frame([nd('n1', 'he', 'Cat', 1000, 0)]), 1010); ok(plays.length === 0 && chats.length === 1, 'without the import: silent (no stand-in), the radio chat line still'); }

// ── 5. gd-sounds.js: the events and the real play path ──
const SA = await import('../dist/spatial-audio.js'); const GS = await import('../dist/gd-sounds.js');
const { EVENTS, gdEvent, gdPlay, setGdOverrides, nadeVoEvent, setAgentVoices, RADIO_VOICES, MIXGROUP_VOL, resetVoices, setGdOcclusion } = GS;
ok(RADIO_VOICES.every(v => EVENTS['vo.nade.' + v]?.talker === v && EVENTS['vo.nade.' + v].concepts === NADE_VO_CONCEPTS && !EVENTS['vo.nade.' + v].f.length && !EVENTS['vo.nade.' + v].cs), 'vo.nade.<voice> for every agent voice: talker concepts, nothing shipped');
ok(nadeVoEvent('ct') === null && nadeVoEvent('t') === null, 'nothing imported: no event (silent)');
const TAKE = { cs2: 'sas.vrr', vol: 1, curve: [[0, 1], [300, 1]], limit: 0, occl: 0, pitch: [1, 1], delay: 0 };
setGdOverrides({ 'vo.nade.sas': { ...TAKE, files: ['shot-ak'], sets: [[0], [0], [0], [0], [0], [0]] }, 'vo.nade.phoenix': { ...TAKE, files: ['shot-m4'], sets: [[0], [0], [0], [0], [0], []] } });
ok(nadeVoEvent('ct') === 'vo.nade.sas' && nadeVoEvent('t') === 'vo.nade.phoenix', 'the sides\' default voices');
setAgentVoices({ ct: { from: 'agents/models/ctm_fbi/ctm_fbi_variantb' } }); ok(nadeVoEvent('ct') === 'vo.nade.sas', 'the room\'s agent voice not imported: the side\'s default'); setAgentVoices(null);
{ const r = gdEvent('vo.nade.sas'); ok(r.cs2 && !r.flat && r.cat === 'world' && r.curve.length === 2 && r.occl === 0 && r.dm === 0 && Math.abs(r.vol - MIXGROUP_VOL.VO) < 1e-9 && r.sets.length === 6, 'placed, CS2\'s flat curve, no occlusion, on the VO mix group (CS2 volume × .34)'); }
{ const c = SA.audioCtx(); SA.setListener({ position: { x: 0, y: 0, z: 0 }, quaternion: { x: 0, y: 0, z: 0, w: 1 }, parent: null }); setGdOcclusion?.(null);
  const { ready } = await import('../dist/sound-bank.js'); gdPlay('vo.nade.sas', { at: { x: 1, y: 0, z: 0 }, name: 'shot-ak' }); for (let i = 0; i < 200 && !ready('shot-ak'); i++) await new Promise(r => setTimeout(r, 5));
  ok(ready('shot-ak'), 'the take decoded'); resetVoices(); c.started.length = 0; c.currentTime = 10;
  const far = { x: 2000 * 2.54 / 16.5, y: 0, z: 0 }; ok(gdPlay('vo.nade.sas', { at: far, src: 'cat', name: 'shot-ak', key: 'vo:t1' }) === true && c.started.length === 1, 'a team mate 2000 HU away: played (no fall-off)');
  const s = c.started[0], g = s.out[0]; let p = g; while (p && p.kind !== 'panner') p = p.out[0];
  if (process.env.V) { const ch = []; let x = s; while (x) { ch.push(x.kind + (x.gain ? ":" + x.gain.value : "") + (x.panningModel ? ":" + x.panningModel : "")); x = x.out[0]; } console.log(ch.join(" > ")); }
  ok(Math.abs(g.gain.value - MIXGROUP_VOL.VO) < .02 && p?.kind === 'panner', 'at full VO level, through a panner (its direction)');
  ok(gdPlay('vo.nade.sas', { at: far, src: 'cat', name: 'shot-ak', key: 'vo:t1' }) === true && c.started.length === 1, 'the same grenade\'s key plays once');
  { c.currentTime = 11; gdPlay('vo.nade.sas', { at: { x: 1200 * 2.54 / 16.5, y: 0, z: 0 }, src: 'cat', name: 'shot-ak', key: 'vo:t3' }); let x = c.started[c.started.length - 1]; while (x && x.kind !== 'panner') x = x.out[0]; ok(x?.panningModel === 'HRTF', 'within 1500 HU: HRTF (the game\'s rule for pr ≥ 2)'); }
  c.currentTime = 12; gdPlay('vo.nade.sas', { at: null, name: 'shot-ak', key: 'vo:t2' }); let q = c.started[c.started.length - 1].out[0], hasPan = false; while (q && q.out) { if (q.kind === 'panner') hasPan = true; q = q.out[0]; } ok(!hasPan, 'yours: unplaced');
  // the real path: createNadeVo → gdPlay with a take still decoding — false first (nothing started), then played once on a later frame
  setGdOverrides({ 'vo.nade.sas': { ...TAKE, files: ['shot-aug'], sets: [[0], [0], [0], [0], [0], [0]] } }); resetVoices(); c.started.length = 0; c.currentTime = 20;
  ok(!ready('shot-aug'), 'a take not decoded yet');
  const RV = createNadeVo({ play: gdPlay, event: nadeVoEvent, res: gdEvent, me: () => 'bob', team: () => 'ct', poseOf: () => ({ x: 3, y: 9.86, z: 0 }) });
  const fr = { combat: { d: { teams: { cat: 'ct', bob: 'ct' } }, nades: [{ id: 'r1', kind: 'he', by: 'Cat', at: 1000, vo: 0, x: 0, y: 0, z: 0 }] } };
  RV.update(fr, 1010); ok(c.started.length === 0 && RV.stats.voiced === 0, 'real gdPlay, take decoding: not played yet (pending)');
  for (let i = 0; i < 200 && !ready('shot-aug'); i++) await new Promise(r => setTimeout(r, 5)); ok(ready('shot-aug'), '…the take decoded');
  RV.update(fr, 1100); ok(c.started.length === 1 && RV.stats.voiced === 1 && RV.stats.retry === 1, '…the retry really plays it (one voice started)');
  RV.update(fr, 1200); ok(c.started.length === 1, '…and only once'); }
setGdOverrides({});

// ── 6. The importer ──
const IMP = await import('../tools/import-cs2-sounds.mjs');
{ const dir = mkdtempSync(path.join(os.tmpdir(), 'gd-nadevo-')); mkdirSync(path.join(dir, 'scripts/talker'), { recursive: true }); mkdirSync(path.join(dir, 'soundevents/vo/agents'), { recursive: true });
  const grp = (name, req, lines) => `{ m_name = "${name}" m_responses = [ ${lines.map(l => l.startsWith('>') ? `{ m_type = "RESPONSE" m_value = "${l.slice(1)}" },` : `{ m_type = "SPEAK" m_value = "${l}" },`).join(' ')} ] m_pEmbeddedRule = { m_name = "${name}" m_Requirements = [ "${req}", "Isvx", "IsTalkvx", ] m_context = "Talkvx:1:1" } },`;
  writeFileSync(path.join(dir, 'scripts/talker/vx.vrr'), `<!-- kv3 -->\n{ m_ResponseGroups = [ ${grp('Radio.FireInTheHolevx', 'TLK_Radio.FireInTheHole', ['vx.g1', 'vx.g2'])} ${grp('Radio.Flashbangvx', 'TLK_Radio.Flashbang', ['vx.f1'])} ${grp('Radio.Molotovvx', 'TLK_Radio.Molotov', ['vx.m1', 'vx.m2'])} ${grp('Radio.Incendiaryvx', 'TLK_Radio.Incendiary', ['>Radio.Molotovvx'])} ${grp('Govx', 'TLK_radio.go', ['vx.go'])} ] }`);
  const ev = l => `${l} = { volume = 1.0 mixgroup = "VO" vsnd_files_track_01 = "sounds/vo/agents/vx/${l.split('.')[1]}.vsnd" distance_volume_mapping_curve = [ [ 0.0, 1.0, 0.0, 0.0, 2.0, 3.0, ], [ 300.0, 1.0, 0.0, 0.0, 2.0, 3.0, ], ] }`;
  writeFileSync(path.join(dir, 'soundevents/vo/agents/game_sounds_vx.vsndevts'), `<!-- kv3 -->\n{ ${['vx.g1', 'vx.g2', 'vx.f1', 'vx.m1', 'vx.m2', 'vx.go'].map(ev).join('\n')} }`);
  const T = IMP.loadTalker('vx', { dir }, NADE_VO_CONCEPTS); ok(T && T.concepts === NADE_VO_CONCEPTS && T.files.length === 5 && !T.files.some(f => /go$/.test(f)), 'a voice\'s grenade lines from its response rules (not its round start lines)');
  assert.deepEqual(T.sets, [[0, 1], [2], [], [], [3, 4], [3, 4]]); n++;
  const P = IMP.plan({}, { a: { ...EVENTS['vo.nade.sas'], id: 'vo.nade.vx', talker: 'vx' }, b: { ...EVENTS['radio.start.sas'], id: 'radio.start.vx', talker: 'vx' } }, (v, c) => IMP.loadTalker(v, { dir }, c));
  ok(P['vo.nade.vx'].files.length === 5 && P['vo.nade.vx'].sets.length === 6 && P['vo.nade.vx'].curve[1][0] === 300 && P['radio.start.vx'].files.length === 1, 'the plan: grenade lines and round start radio each from their own concepts');
  ok(/'vo\.nade'/.test(readFileSync(path.join(root, 'tools/import-cs2-sounds.mjs'), 'utf8')), 'the importer\'s --only knows vo.nade (the computer\'s voices)'); }

console.log(`PASS: gd-nade-vo · ${n} checks`);
