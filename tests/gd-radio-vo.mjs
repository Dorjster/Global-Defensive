// CS2's radio on this computer (b7), no audio: the voice player (gd-radio-vo.js — once per message, fresh only on the
// host's clock, the line from the host's take the same everywhere, at the speaker's head / 2D for yourself, silent without
// the import, a still-decoding line retried, at most `cap` decoded lines kept: 24 on Low), the radio icon (gd-radio-icon.js
// — shown ~0.9 s over the speaker, a fixed pool), the sound events (gd-sounds.js vo.radio / vo.bot for every agent voice,
// the room's agent's voice else the side's default, never prewarmed) and the importer (tools/import-cs2-sounds.mjs: every
// rule of a concept, conditional variants, another voice's events, missing events skipped and counted, exact case,
// --only vo.radio / vo.bot / vo).
import assert from 'node:assert/strict'; import os from 'node:os'; import path from 'node:path'; import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs'; import { fileURLToPath } from 'node:url';
import { createRadioVo, conceptIndex } from '../dist/gd-radio-vo.js';
import { createRadioIcons, ICON_MS, MAX as ICON_MAX } from '../dist/gd-radio-icon.js';
import { RADIO_VO_CONCEPTS, BOT_VO_CONCEPTS, BACKUP_PLANTED } from '../dist/gd-radio.js';
import { bagLine, seedOf, VO_HEAD } from '../dist/gd-vo.js';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let n = 0; const ok = (c, name, d = '') => { n++; assert(c, name + (d ? ' · ' + d : '')); };

// ── 1. The voice player ──
const files = Array.from({ length: 30 }, (_, i) => 'cs2:vo/agents/sas/l' + i);
const gi = conceptIndex('Radio.GoGoGo'), si = conceptIndex('Radio.Sorry'), pi = conceptIndex(BACKUP_PLANTED);
const sets = RADIO_VO_CONCEPTS.map((c, i) => i === gi ? [0, 1, 2, 3, 4, 5] : i === si || i === pi ? [] : [6 + (i % 24)]);   // (sas here: no planted Radio.NeedBackup rule, as phoenix)
const RES = { 'vo.radio.sas': { files, sets }, 'vo.bot.phoenix': { files: ['cs2:vo/agents/phoenix/b0', 'cs2:vo/agents/phoenix/b1'], sets: BOT_VO_CONCEPTS.map(() => [0, 1]) } };
const played = [], forgot = []; let decoding = false, imported = true, myTeam = 'ct', cap = 24;
const P = createRadioVo({ play: (id, o) => { if (decoding) return false; played.push({ id, at: o.at ? { ...o.at } : null, name: o.name, src: o.src }); return true; }, event: (side, bot) => imported ? (bot ? (side === 't' ? 'vo.bot.phoenix' : null) : (side === 'ct' ? 'vo.radio.sas' : null)) : null,
  res: id => RES[id] || null, me: () => 'me', team: () => myTeam, poseOf: k => k === 'ann' ? { x: 10, y: 20, z: 30 } : null, forget: L => forgot.push(...L), cap: () => cap });
const msg = (o = {}) => ({ id: 'r' + Math.random(), kind: 'radio', name: 'Ann', team: 'ct', cn: 'Radio.GoGoGo', vo: 0, at: 1000, text: 'Go go go!', ...o });
let m = msg(); ok(P.cue(m, 1100) && played.length === 1 && played[0].id === 'vo.radio.sas', 'a fresh call is voiced in the side\'s voice event');
ok(played[0].name === files[[0, 1, 2, 3, 4, 5][bagLine(6, 0, seedOf('vo:ct:Radio.GoGoGo'))]], 'the line: the host\'s take through bagLine (the same on every computer)');
ok(played[0].at.x === 10 && Math.abs(played[0].at.y - (20 - VO_HEAD)) < 1e-9 && played[0].at.z === 30 && played[0].src === 'ann', 'placed at the speaker\'s head (now), as CS2\'s position_offset');
ok(!P.cue(m, 1100) && played.length === 1 && P.stats.dup === 1, 'once per message');
P.cue(msg({ at: 1000 }), 2300); ok(played.length === 1 && P.stats.stale === 1, 'stale (> 1.2 s on the host clock): never heard — a late joiner');
P.cue(msg({ vo: -1 }), 1100); ok(played.length === 1, 'vo -1 (the host\'s block, or no rule): no voice');
P.cue(msg({ name: 'Me' }), 1100); ok(played.at(-1).at === null, 'your own call: unplaced (2D)');
P.cue(msg({ name: 'Zed' }), 1100); ok(played.at(-1).at === null, 'no pose known: unplaced, never at the world origin');
const before = played.length; P.cue(msg({ cn: 'Radio.Sorry' }), 1100); ok(played.length === before && P.stats.silent >= 1, 'a concept with no line in this voice (sas Sorry): silent');
P.cue(msg({ team: 't' }), 1100); ok(played.length === before && P.stats.enemy === 1, 'an enemy\'s call (the room never sends one): a guard');
myTeam = 'spec'; P.cue(msg({ team: 't', bot: true, cn: 'EnemySpotted' }), 1100); ok(played.at(-1).id === 'vo.bot.phoenix', 'a spectator hears both sides; a bot\'s chatter from vo.bot'); myTeam = 'ct';
imported = false; const b2 = played.length; P.cue(msg(), 1100); ok(played.length === b2, 'not imported: silent, no stand-in'); imported = true;
decoding = true; const pend = msg(); P.cue(pend, 1100); ok(played.length === b2, 'still decoding: nothing yet'); decoding = false; P.update(1200); ok(played.length === b2 + 1 && P.stats.retry === 1, 'played when decoded, while fresh');
decoding = true; P.cue(msg({ at: 2000 }), 2000); P.update(3300); decoding = false; P.update(3400); ok(played.length === b2 + 1, 'dropped once stale');
// LRU: at most cap decoded lines kept, the oldest let go.
forgot.length = 0; for (let i = 0; i < 40; i++) P.cue(msg({ cn: RADIO_VO_CONCEPTS[i % RADIO_VO_CONCEPTS.length] === 'Radio.Sorry' ? 'Radio.CoverMe' : RADIO_VO_CONCEPTS[i % RADIO_VO_CONCEPTS.length], vo: i }), 1100);
ok(P.kept <= 24 && forgot.length > 0 && P.stats.evicted === forgot.length, 'Low: at most 24 decoded lines kept, the rest let go', P.kept + ' ' + forgot.length);
cap = 64; ok(P.kept <= 64, 'other presets: 64');
ok(conceptIndex(BACKUP_PLANTED) >= 0 && conceptIndex('EnemySpotted', true) === 0 && conceptIndex('Nope') === -1, 'concept → set index');
{ const nbI = conceptIndex('Radio.NeedBackup'), want = files[sets[nbI][0]]; const n0 = played.length; P.cue(msg({ cn: BACKUP_PLANTED, vo: 0 }), 1100); ok(played.length === n0 + 1 && played.at(-1).name === want, 'a voice without the planted rule: the plain Radio.NeedBackup line (CS2\'s next-best rule)', played.at(-1)?.name);
  P.cue(msg({ cn: BACKUP_PLANTED, vo: 0, nb: 1 }), 1100); ok(played.length === n0 + 1, 'said through the block (nb): silent — the plain rule needs IsTalk'); }

// ── 2. The radio icon ──
class V3 { constructor() { this.x = this.y = this.z = 0; } set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } }
const added = []; const THREE = { CanvasTexture: class { }, SRGBColorSpace: 'srgb', SpriteMaterial: class { constructor(o) { Object.assign(this, o); } }, Sprite: class { constructor(mat) { this.material = mat; this.position = new V3(); this.scale = new V3(); this.visible = true; this.userData = {}; } } };
const I = createRadioIcons({ THREE, group: { add: s => added.push(s) }, doc: { createElement: () => ({ getContext: () => null }) } });
const models = new Map([['a', { g: { position: { x: 1, y: 2, z: 3 } }, pname: 'Ann' }], ['b', { g: { position: { x: 5, y: 0, z: 5 } }, pname: 'BOT Bat' }]]);
I.show('ann', 0); I.update(models, 50, 'me'); ok(added.length === 1 && added[0].visible && added[0].position.x === 1 && added[0].position.y > 2 && I.stats.visible === 1, 'shown over the speaker\'s head');
ok(added[0].material.opacity > 0 && added[0].material.opacity < .94, 'fading in');
I.update(models, 500, 'me'); ok(Math.abs(added[0].material.opacity - .94) < 1e-9, 'held');
I.update(models, ICON_MS + 1, 'me'); ok(!added[0].visible && I.active === 0, 'gone after ~0.9 s');
I.show('ann', 2000); I.update(models, 2010, 'me'); ok(added.length === 1 && added[0].visible, 'the sprite reused (a fixed pool)');
I.show('me', 2000); I.update(models, 2020, 'me'); ok(I.stats.visible === 1, 'never over your own head');
for (let i = 0; i < 20; i++) I.show('p' + i, 3000 + i); I.update(models, 3030, 'me'); ok(I.active <= ICON_MAX && added.length <= ICON_MAX, 'at most MAX at once');

// ── 3. The sound events ──
const S = await import('../dist/gd-sounds.js');
for (const v of ['sas', 'phoenix', 'seal', 'professional_epic']) ok(S.EVENTS['vo.radio.' + v]?.concepts === RADIO_VO_CONCEPTS && S.EVENTS['vo.bot.' + v]?.concepts === BOT_VO_CONCEPTS && S.EVENTS['vo.radio.' + v].talker === v, 'vo.radio / vo.bot for ' + v);
ok(S.EVENTS['vo.radio.sas'].cat === 'world' && S.EVENTS['vo.radio.sas'].mix === 'radio' && S.EVENTS['vo.radio.sas'].maxLines === 400, 'placed, on the VO mix group');
ok(S.radioVoEvent('ct') === null, 'nothing imported: no event (silent)');
S.setGdOverrides({ 'vo.radio.sas': { files: ['x'], sets: [[0]] }, 'vo.bot.phoenix': { files: ['y'], sets: [[0]] }, 'vo.radio.leet': { files: ['z'], sets: [[0]] } });
ok(S.radioVoEvent('ct') === 'vo.radio.sas' && S.radioVoEvent('t', true) === 'vo.bot.phoenix' && S.radioVoEvent('t') === null, 'the side\'s default voice when the room\'s agent has none');
S.setAgentVoices({ t: { from: 'CS2: agents/models/tm_leet/tm_leet_varianta' } }); ok(S.radioVoEvent('t') === 'vo.radio.leet', 'the room\'s agent\'s voice first', S.radioVoEvent('t'));
const src = readFileSync(path.join(root, 'dist/gd-sounds.js'), 'utf8'), pw = /const PREWARM = (\/.*?\/);/.exec(src)[1];
ok(!new RegExp(pw.slice(1, -1)).test('vo.radio.sas') && !new RegExp(pw.slice(1, -1)).test('vo.bot.sas'), 'never prewarmed (decoded when first said)');
S.setGdOverrides({ 'vo.radio.sas': { files: ['cs2:vo/agents/sas/go1', 'cs2:vo/agents/sas/letsgo'], sets: [[0, 1]] }, 'radio.start.sas': { files: ['cs2:vo/agents/sas/letsgo'] } });
{ const pin = S.gdPrewarmed(); ok(pin.has('cs2:vo/agents/sas/letsgo') && !pin.has('cs2:vo/agents/sas/go1'), 'a radio line shared with the prewarmed round-start radio is pinned (never forgotten); a radio-only line is not', [...pin].filter(n => n.includes('sas')).join()); }
{ const ui = readFileSync(path.join(root, 'dist/arena-ui.js'), 'utf8'); ok(/forget: names => \{ const pin = pinnedVo\(\); forgetSounds\(names\.filter\(n => !pin\.has\(n\)\)\)/.test(ui) && ui.includes('const pinnedVo = () => gdPrewarmed()'), 'the radio cache\'s eviction skips every prewarmed name'); }
S.setGdOverrides({}); S.setAgentVoices({});

// ── 4. The importer (synthetic CS2-format files: no Valve data in the repo) ──
const IMP = await import('../tools/import-cs2-sounds.mjs');
{ const dir = mkdtempSync(path.join(os.tmpdir(), 'gd-radiovo-')); mkdirSync(path.join(dir, 'scripts/talker'), { recursive: true }); mkdirSync(path.join(dir, 'soundevents/vo/agents'), { recursive: true });
  const grp = (name, req, lines, ctx = 'Talkvx:1:1') => `{ m_name = "${name}" m_responses = [ ${lines.map(l => l.startsWith('>') ? `{ m_type = "RESPONSE" m_value = "${l.slice(1)}" },` : `{ m_type = "SPEAK" m_value = "${l}" },`).join(' ')} ] m_pEmbeddedRule = { m_name = "${name}" m_Requirements = [ ${req.map(r => `"${r}",`).join(' ')} ] m_context = "${ctx}" } },`;
  writeFileSync(path.join(dir, 'scripts/talker/vx.vrr'), `<!-- kv3 -->\n{ m_ResponseGroups = [ ${grp('Gvx', ['TLK_Radio.GoGoGo', 'Isvx', 'IsTalkvx'], ['vx.go1', 'vx.go2'])} ${grp('Gvx(1)', ['TLK_Radio.GoGoGo', 'Isvx', 'IsTalkvx'], ['vx.go3', 'vx.go1'])}
    ${grp('Bvx', ['TLK_Radio.NeedBackup', 'Isvx', 'IsTalkvx'], ['vx.bk1'])} ${grp('BPvx', ['TLK_Radio.NeedBackup', 'Isvx', 'IsSaidBombPlant'], ['vx.bk2', 'vx.bk3'])} ${grp('Avx', ['TLK_Radio.GoA', 'Isvx', 'IsTalkvx'], ['seal.ctmap_a', 'vx.missing1'])}
    ${grp('Svx', ['TLK_Radio.Sorry', 'Isvx', 'IsTalkvx'], [])} ${grp('Tfvx', ['TLK_radio.takingfire', 'Isvx', 'IsTalkvx'], ['vx.tf'])} ${grp('TFvx', ['TLK_Radio.TakingFire', 'Isvx'], ['vx.wrongcase'])}
    ${grp('Pvx', ['TLK_PlantingBomb', 'Isvx', 'IsTalkvx'], ['vx.pl'], 'Talkvx:1:1,SaidBombPlant:1:20')} ${grp('PBvx', ['TLK_PlantingBomb', 'Isvx', 'Isde_bank'], ['vx.bank'])} ${grp('Wvx', ['TLK_WonRound', 'Isvx', 'NotSaidRoundEndvx'], ['vx.won'])} ] }`);
  const ev = (l, f = l.split('.')[1]) => `${l} = { volume = 1.0 mixgroup = "VO" vsnd_files_track_01 = "sounds/vo/agents/${l.split('.')[0]}/${f}.vsnd" }`;
  writeFileSync(path.join(dir, 'soundevents/vo/agents/game_sounds_vx.vsndevts'), `<!-- kv3 -->\n{ ${['vx.go1', 'vx.go2', 'vx.go3', 'vx.bk1', 'vx.bk2', 'vx.bk3', 'vx.tf', 'vx.wrongcase', 'vx.pl', 'vx.bank', 'vx.won'].map(l => ev(l)).join('\n')} }`);
  writeFileSync(path.join(dir, 'soundevents/vo/agents/game_sounds_seal.vsndevts'), `<!-- kv3 -->\n{ ${ev('seal.ctmap_a')} }`);
  const C = ['Radio.GoGoGo', 'Radio.NeedBackup', 'Radio.NeedBackup@IsSaidBombPlant', 'Radio.GoA', 'Radio.Sorry', 'radio.takingfire', 'PlantingBomb', 'WonRound', 'CW.NeedLeader'];
  const L = IMP.talkerLines(JSON.parse(JSON.stringify((await import('../tools/cs2-soundevents.mjs')).parseKV3(readFileSync(path.join(dir, 'scripts/talker/vx.vrr'), 'utf8')))), C);
  ok(L[0].join() === 'vx.go1,vx.go2,vx.go3', 'every rule of a concept (the "(1)" group too), lines once', L[0].join());
  ok(L[1].join() === 'vx.bk1' && L[2].join() === 'vx.bk2,vx.bk3', 'the conditional variant apart (Concept@Criterion)');
  ok(L[4].length === 0 && L[8].length === 0, 'a rule with no responses / no rule: an empty set (silent)');
  ok(L[5].join() === 'vx.tf', 'exact case: radio.takingfire, not Radio.TakingFire');
  ok(L[6].join() === 'vx.pl', 'a map\'s own rule (Isde_bank) never matches'); ok(L[7].join() === 'vx.won', 'NotSaidRoundEnd<voice>: kept by the host, not a variant');
  const T = IMP.loadTalker('vx', { dir }, C, IMP.MAX_VO_LINES);
  ok(T.files.includes('sounds/vo/agents/seal/ctmap_a') && T.sets[3].length === 1, 'another voice\'s line (sas\'s Bombsite A! is seal\'s): resolved across the agents\' events');
  ok(T.skipped === 1, 'a line CS2\'s rules name that is no sound event: skipped and counted', T.skipped);
  ok(IMP.loadTalker('vx', { dir }, C, 3).files.length === 3, 'max lines');
  const Pl = IMP.plan({}, { a: { ...(await import('../dist/gd-sounds.js')).EVENTS['vo.radio.sas'], id: 'vo.radio.vx', talker: 'vx' } }, (v, c, mx) => IMP.loadTalker(v, { dir }, c, mx));
  ok(Pl['vo.radio.vx'].sets.length === RADIO_VO_CONCEPTS.length && Pl['vo.radio.vx'].files.length >= 3 && /concepts\)/.test(Pl['vo.radio.vx'].cs2) && Pl['vo.radio.vx'].skipped === 1, 'the plan: one set per radio concept', JSON.stringify(Pl['vo.radio.vx']).slice(0, 200));
  ok(IMP.VO_ALIASES.join() === 'radio.start,vo.nade,vo.radio,vo.bot' && /VO_ALIASES\.includes\(id\)/.test(readFileSync(path.join(root, 'tools/import-cs2-sounds.mjs'), 'utf8')), '--only vo.radio / vo.bot / vo expand to the computer\'s agent voices'); }

console.log(`PASS: gd-radio-vo · ${n} checks (voice player: once, fresh, take, head / 2D, silent without import or line, retry, LRU 24 on Low; radio icon: shown 0.9 s over the head, pool, never yours; vo.radio / vo.bot events for every voice, agent voice else default, never prewarmed; importer: every rule, variants, exact case, cross-voice events, missing skipped, aliases)`);
