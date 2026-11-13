// CS2's radio, host side (b7): the tables (gd-radio.js — CS2's 28 classic commands, its radio panel, its 64 chat-wheel
// options, the same for both sides), the room's builder (gd-radio-host.js: alive / team only, CS2's text and place,
// spectators with a prefix, never the enemy, 1.5 s + 60 a round, the voice take under the ONE 1 s block a voice has —
// shared with grenade lines and bot chatter: gd-vo.js), and the bots' chatter (gd-bot-chatter.js: CS2's triggers, its
// contexts and cooldowns, a controlled bot silent, replies to a human's command). No audio anywhere.
import assert from 'node:assert/strict';
import { RADIO_CMDS, RADIO_PANEL, RADIO_PANEL_TIMEOUT_MS, CHATWHEEL, CHATWHEEL_DEFAULT, RADIO_VO_CONCEPTS, BOT_VO_CONCEPTS, radioCall, wheelCall, chatRecipients, radioLine, teamPrefix, RADIO_GAP_MS, RADIO_PER_ROUND, BACKUP_PLANTED, RADIO_AT } from '../dist/gd-radio.js';
import { voCue, voCtx, voSet, voBlocked, bagLine, VO_BLOCK_MS } from '../dist/gd-vo.js';
import { radioSend, radioTo, RadioError } from '../dist/gd-radio-host.js';
import { botChatter, botHeard, CHATTER, BOT_CD_MS } from '../dist/gd-bot-chatter.js';
import { nadeVoCue } from '../dist/gd-nade-vo.js';
import { startArena } from '../dist/arena-logic.js';
let n = 0; const ok = (c, name, d = '') => { n++; assert(c, name + (d ? ' · ' + d : '')); };
const key = s => String(s).trim().toLowerCase();

// ── 1. The tables are CS2's ──
ok(RADIO_CMDS.length === 28 && new Set(RADIO_CMDS.map(c => c[0])).size === 28, '28 classic commands');
const C = Object.fromEntries(RADIO_CMDS.map(c => [c[0], c]));
ok(C.takingfire[1] === 'radio.takingfire' && C.roger[1] === 'Radio.Affirmitive' && C.go[1] === 'Radio.GoGoGo', 'concepts with CS2\'s exact case and spelling');
ok(C.stormfront[1] === null && C.stormfront[2] === 'Storm the front!', 'stormfront: no rule (silent), its text printed');
ok(C.getinpos[2] === 'Thanks' && C.getinpos[3] === 'Get in Position', 'getinpos prints "Thanks" (CS2\'s own text)');
ok(C.go[2] === 'Go go go!' && C.go_a[2] === 'Bombsite A!' && C.needrop[2] === 'Need a drop, please.' && C.getout[3] === "She's gonna Blow!", 'texts and labels');
ok(RADIO_PANEL.length === 4 && RADIO_PANEL[1][1].join() === 'go,fallback,sticktog,holdpos,followme' && RADIO_PANEL[3][0] === 'Report Radio Message' && RADIO_PANEL.every(([, L]) => L.every(radioCall)) && RADIO_PANEL_TIMEOUT_MS === 5000, 'the radio panel: radiopanel.txt\'s four groups, 5 s');
ok(CHATWHEEL.length === 64 && new Set(CHATWHEEL.map(c => c[0])).size === 64, '64 chat-wheel options, unique ids');
const silent = CHATWHEEL.filter(c => !c[1]).map(c => c[0]).sort();
ok(silent.join() === ['requestleader', 'attacking', 'requestgethostages', 'iseebomb', 'planted', 'bombpickedup', 'seehostagestaken', 'guardinga', 'guardingb', 'plantingata', 'plantingatb', 'plantedata', 'plantedatb', 'lostround', 'ikilledsniper', 'gotheadshot', 'sawheadshot'].sort().join() && silent.length === 17, 'the 17 options with no response rule in any voice are text only', silent.join());
ok(wheelCall('enemyspotted')[1] === 'CW.SeesEnemy' && wheelCall('needbackup')[1] === 'CW.NeedBackup' && wheelCall('affirmative')[2] === 'Yes', 'wheel concepts and texts');
ok(CHATWHEEL_DEFAULT.length === 8 && CHATWHEEL_DEFAULT.every(wheelCall), 'default segments: 8 real options');
ok(RADIO_VO_CONCEPTS.includes(BACKUP_PLANTED) && RADIO_VO_CONCEPTS.indexOf('Radio.CoverMe') === 0 && new Set(RADIO_VO_CONCEPTS).size === RADIO_VO_CONCEPTS.length && !RADIO_VO_CONCEPTS.includes(null), 'the import\'s concept order');
ok(BOT_VO_CONCEPTS.includes('EnemySpotted') && BOT_VO_CONCEPTS.includes('WonRoundClean@IsAllAlive'), 'bot chatter concepts');
ok(!('t' in (await import('../dist/gd-radio.js'))) && radioCall('go-a') === null && radioCall('plant-a') === null, 'no invented side-specific calls left');
ok(radioLine({ name: 'Ann', callout: 'Long A', text: 'Go go go!' }) === 'Ann﹫Long A: Go go go!' && radioLine({ prefix: '[CT] ', name: 'Bo', text: 'Negative.' }) === '[CT] Bo: Negative.' && RADIO_AT === '﹫', 'CS2\'s line: name﹫place: text, [CT] prefix');
ok(teamPrefix('t') === '[T] ' && teamPrefix('ct') === '[CT] ', 'prefixes');
ok(chatRecipients({ team: 't', radio: true }, { team: 't' }) && chatRecipients({ team: 't', radio: true }, { team: 'spec' }) && !chatRecipients({ team: 't', radio: true }, { team: 'ct' }) && !chatRecipients({ team: 't', radio: true }, { team: null }), 'radio: team + spectators, never the enemy');
ok(chatRecipients({ team: 't', toTeam: true }, { team: 't' }) && !chatRecipients({ team: 't', toTeam: true }, { team: 'spec' }), 'team chat unchanged');

// ── 2. The room's builder ──
const g = { mode: 'arena' }; startArena(g, { map: 'dust2', kind: 'defuse', bots: 0 }, 1000);
const D = g.combat.d; D.teams = { ann: 't', bo: 't', cy: 'ct', zed: 'spec' }; D.round.phase = 'live'; D.round.id = 7;
const pose = { x: 100, y: 20, z: -50 }; let t = 1e6;
const m1 = radioSend(g, { name: 'Ann', pose }, { cmd: 'go' }, t, { callout: 'Long' });
ok(m1.text === 'Go go go!' && m1.cn === 'Radio.GoGoGo' && m1.vo === 0 && m1.callout === 'Long' && m1.team === 't' && m1.ping === null && m1.pose.x === 100 && m1.kind === 'radio', 'a classic command: text, concept, take 0, callout, no ping', JSON.stringify(m1));
ok(radioTo(m1, 't') === m1 && radioTo(m1, 'spec').prefix === '[T] ' && radioTo(m1, 'ct') === null && radioTo(m1, null) === null, 'recipients: team, spectator (prefixed copy), never the enemy');
assert.throws(() => radioSend(g, { name: 'Ann', pose }, { cmd: 'go' }, t + 1000), e => e instanceof RadioError && e.status === 429); n++;
const m2 = radioSend(g, { name: 'Bo', pose }, { cmd: 'enemyspot' }, t + 500);
ok(m2.vo === -1 && m2.text === 'Enemy spotted.', 'another call of the side\'s voice inside its 1 s block: text, no voice (CS2\'s IsTalk)');
const m3 = radioSend(g, { name: 'Cy', pose }, { cmd: 'enemyspot' }, t + 500); ok(m3.vo === 0, 'the other side\'s voice is its own');
const m4 = radioSend(g, { name: 'Ann', pose }, { cmd: 'go' }, t + RADIO_GAP_MS); ok(m4.vo === 1, 'after 1.5 s: voiced, the next take');
assert.throws(() => radioSend(g, { name: 'Zed', pose }, { cmd: 'go' }, t + 5000), /spectators/); n++;
assert.throws(() => radioSend(g, { name: 'Ann', pose }, { cmd: 'plant-a' }, t + 9000), /Unknown/); n++;
g.combat.down = { bo: { until: t + 1e9 } }; assert.throws(() => radioSend(g, { name: 'Bo', pose }, { cmd: 'go' }, t + 9000), /dead/); n++; g.combat.down = {};
// The shared block: a grenade line blocks a radio call's voice, and a radio call blocks a grenade's.
t = 2e6; ok(nadeVoCue(g, 'Ann', 'he', t) >= 0, 'grenade line voiced'); const m5 = radioSend(g, { name: 'Bo', pose }, { cmd: 'needbackup' }, t + 300); ok(m5.vo === -1, 'radio inside a grenade line\'s block: silent text');
const m6 = radioSend(g, { name: 'Cy', pose }, { cmd: 'cheer' }, t + 5000); ok(m6.vo >= 0 && nadeVoCue(g, 'Cy', 'flash', t + 5400) === -1, 'a grenade inside a radio call\'s block: not voiced');
// help / CW.NeedBackup speak through the block (their rules don't require IsTalk).
const m7 = radioSend(g, { name: 'Ann', pose }, { wheel: 'needbackup' }, t + 300 + RADIO_GAP_MS); ok(m7.vo >= 0, 'CW.NeedBackup: no IsTalk requirement'); { const t2 = t + 300 + RADIO_GAP_MS; ok(voBlocked(g, 't', t2 + 10) && radioSend(g, { name: 'Bo', pose }, { wheel: 'needbackup' }, t2 + 10).vo >= 0, 'CW.NeedBackup speaks inside the block too'); }
ok(voCtx(g, 't', 'SaidHelp', t + 300 + RADIO_GAP_MS + 1000) && !voCtx(g, 't', 'SaidHelp', t + 300 + RADIO_GAP_MS + 3100), 'CW.NeedBackup sets SaidHelp for 3 s');
// The planted variant of Radio.NeedBackup while SaidBombPlant holds (a PlantingBomb line, 20 s).
t = 3e6; ok(voCue(g, 't', 'PlantingBomb', t) >= 0 && voCtx(g, null, 'SaidBombPlant', t + 19000) && !voCtx(g, null, 'SaidBombPlant', t + 20001), 'PlantingBomb sets SaidBombPlant 20 s (world)');
const m8 = radioSend(g, { name: 'Cy', pose }, { cmd: 'needbackup' }, t + 2000); ok(m8.cn === BACKUP_PLANTED && m8.text === 'Need backup.', 'Radio.NeedBackup@IsSaidBombPlant then', m8.cn);
ok(m8.vo >= 0 && !m8.nb, 'the planted variant outside the block: voiced, plain fallback allowed');
voCue(g, m8.team, 'Radio.GoGoGo', t + 3000); { const m8b = radioSend(g, { name: 'Cy', pose }, { cmd: 'needbackup' }, t + 3600); ok(m8b.cn === BACKUP_PLANTED && m8b.vo >= 0 && m8b.nb === 1, 'the planted variant speaks through the 1 s block (no IsTalk in its rule), flagged nb: no plain-rule fallback', JSON.stringify(m8b)); }
ok(voCue(g, 'ct', 'Radio.GoGoGo', t + 5000) >= 0 && voCue(g, 'ct', 'BombsiteSecure@IsSaidBombPlant', t + 5100) >= 0 && voCue(g, 'ct', 'Radio.GoGoGo', t + 5200) === -1, 'BombsiteSecure@IsSaidBombPlant through the block too; a plain concept still blocked');
const m9 = radioSend(g, { name: 'Cy', pose }, { cmd: 'needbackup' }, t + 25000); ok(m9.cn === 'Radio.NeedBackup', 'and the plain one after');
// Pings: only the wheel's "Ping …" options.
const site = id => ({ A: { x: 1, z: 2 }, B: { x: 3, z: 4 } })[id];
const pA = radioSend(g, { name: 'Cy', pose }, { wheel: 'aplan' }, t + 40000, { site }); ok(pA.ping?.x === 1 && pA.text === 'Ping Site A' && pA.vo >= 0, 'Ping Site A pings site A');
const pM = radioSend(g, { name: 'Ann', pose }, { wheel: 'midplan' }, t + 40000, { site }); ok(pM.ping?.x === 100, 'Ping Middle: the sender\'s place');
const pS = radioSend(g, { name: 'Ann', pose }, { wheel: 'attacking' }, t + 42000); ok(pS.vo === -1 && pS.cn === '' && pS.text === 'Attacking', 'a no-rule option: text only, no block used');
// 60 a round, reset with the round.
t = 4e6; D.round.id = 8; let refused = 0; for (let i = 0; i < 62; i++) { try { radioSend(g, { name: 'Bo', pose }, { cmd: 'roger' }, t + i * RADIO_GAP_MS); } catch (e) { refused++; ok(/this round/.test(e.message), 'refused for the round'); } }
ok(refused === 2 && RADIO_PER_ROUND === 60, '60 calls a round', refused); D.round.id = 9; ok(radioSend(g, { name: 'Bo', pose }, { cmd: 'roger' }, t + 70 * RADIO_GAP_MS).text === 'Affirmative.', 'a new round: again');
// Take order: every line once before repeats (bagLine), the same everywhere.
{ const seen = new Set(); for (let k = 0; k < 6; k++) seen.add(bagLine(6, k, 99)); ok(seen.size === 6, 'six takes, six lines'); }

// ── 3. Bot chatter ──
const b = { mode: 'arena' }; startArena(b, { map: 'dust2', kind: 'defuse', bots: 4 }, 1000);
const B = b.combat.d, bots = b.arena.bots, [b1, b2, b3, b4] = bots, k1 = key(b1.name), k2 = key(b2.name), k3 = key(b3.name), k4 = key(b4.name);
B.teams = { [k1]: 't', [k2]: 't', [k3]: 'ct', [k4]: 'ct', hum: 't' }; B.round.phase = 'live'; B.round.id = 1; B.round.freezeUntil = 0; B.score = { t: 0, ct: 0 }; b.combat.feed = []; b.combat.hp = {};
for (const x of bots) { x.x = 10; x.z = 10; x.y = 0; x.target = null; x.blindUntil = 0; x.ctl = null; }
const players = [{ name: 'Hum', pose: { x: 0, y: 10, z: 0, weapon: 'ak' } }];
t = 1e7; let out = botChatter(b, players, t); ok(Array.isArray(out) && out.length === 0, 'a quiet tick says nothing (no allocation)');
// A bot kills an enemy: the enemies left (one CT left).
b.combat.down = { [k4]: { until: t + 1e9 } }; b.combat.feed.unshift({ at: t + 10, by: b1.name, target: b4.name, weapon: 'AK-47', wid: 'ak' });
out = botChatter(b, players, t + 20); ok(out.length === 2 && out[1].cn === 'LastManStanding' && out[1].name === b3.name && out[1].team === 'ct', 'the last CT alive is a bot: "last man standing"', JSON.stringify(out)); ok(out[0].cn === 'OneEnemyLeft' && out[0].bot === true && out[0].text === '' && out[0].team === 't' && out[0].vo >= 0 && out[0].name === b1.name, 'a bot\'s kill: "one enemy left"', JSON.stringify(out));
ok(radioTo(out[0], 'ct') === null && radioTo(out[0], 'spec').prefix === '[T] ', 'bot chatter: team + spectators only');
out = botChatter(b, players, t + 30); ok(out.length === 0, 'once');
ok(botChatter(b, players, t + 2000).length === 0, 'nothing new');
// A bot engages: EnemySpotted, then not again for its team within 5 s.
t = 2e7; b2.target = 'Hum'; B.teams.hum = 'ct'; out = botChatter(b, players, t); ok(out.length === 1 && out[0].cn === 'EnemySpotted', 'a bot engages: enemy spotted', JSON.stringify(out));
b2.target = null; botChatter(b, players, t + 100); b2.target = 'Hum'; ok(botChatter(b, players, t + 2000).length === 0, 'not again within 5 s (team)');
// An AWP: SniperWarning.
t = 3e7; b2.target = null; botChatter(b, players, t); players[0].pose.weapon = 'sniper'; b2.target = 'Hum'; out = botChatter(b, players, t + 100); ok(out[0]?.cn === 'SniperWarning', 'an AWP: sniper warning'); players[0].pose.weapon = 'ak';
// Flashed > 1 s: Blinded.
t = 4e7; b1.blindUntil = t + 2500; out = botChatter(b, players, t); ok(out[0]?.cn === 'Blinded', 'flashed: blinded');
// Hurt by a team mate with a gun: FriendlyFire@IsBDamage; by an enemy under 40: help.
t = 5e7; b.combat.hp[k1] = 100; botChatter(b, players, t); b.combat.hp[k1] = 80; b.combat.dmg = { [k1]: { [k2]: 20 } }; b2.weapon = 'ak'; out = botChatter(b, players, t + 2000); ok(out[0]?.cn === 'FriendlyFire@IsBDamage', 'team mate\'s bullet: friendly fire', JSON.stringify(out));
b.combat.hp[k1] = 30; b.combat.dmg[k1].hum = 50; out = botChatter(b, players, t + 4000); ok(out[0]?.cn === 'help', 'under 40 HP from an enemy: help');
// Planting / defusing.
t = 6e7; B.round.plant = { by: k1, start: t }; out = botChatter(b, players, t); ok(out[0]?.cn === 'PlantingBomb' && voCtx(b, null, 'SaidBombPlant', t + 1000), 'a bot plants: PlantingBomb (+ SaidBombPlant)');
B.round.plant = null; B.round.phase = 'planted'; B.round.planted = { x: 0, z: 0, at: t, explodeAt: t + 40000 }; B.round.defuse = { by: k3, start: t + 5000 }; out = botChatter(b, players, t + 5000); ok(out[0]?.cn === 'DefusingBomb' && out[0].team === 'ct', 'a bot defuses: DefusingBomb');
B.round.defuse = null; out = botChatter(b, players, t + 32000); ok(out[0]?.cn === 'BombTickingDown', 'under 10 s with no defuse: BombTickingDown (CT)');
// The round won: one line per voice per 10 s (SaidRoundEnd).
t = 7e7; B.round.phase = 'over'; B.round.winner = 'ct'; B.round.reason = 'defuse'; B.round.planted.explodeAt = t + 500; out = botChatter(b, players, t);
ok(out.some(m => m.cn === 'BarelyDefused') , 'defused with < 1 s left: BarelyDefused', JSON.stringify(out.map(m => m.cn)));
B.round.phase = 'live'; B.round.id = 2; b.combat.down = {}; botChatter(b, players, t + 3000); B.round.phase = 'over'; B.round.winner = 't'; B.round.reason = 'elim'; B.round.freezeUntil = t; out = botChatter(b, players, t + 5000);
ok(out.length === 1 && /^WonRound/.test(out[0].cn) && out[0].team === 't' && voCtx(b, 't', 'SaidRoundEnd', t + 9000), 'round won: a WonRound line, SaidRoundEnd 10 s', JSON.stringify(out.map(m => m.cn)));
// Controlled bot: never speaks on its own; level off / minimal.
t = 8e7; B.round.phase = 'live'; B.round.id = 3; b.combat.down = {}; botChatter(b, players, t); b1.ctl = { k: 'hum' }; b1.blindUntil = t + 5000; ok(botChatter(b, players, t + 100).every(m => m.name !== b1.name), 'a bot a player controls: no chatter of its own'); b1.ctl = null;
// A takeover: the controlled bot's body is its controller's, counted once (as arena-defuse.js). CTs: b3, b4 + Hum; Hum takes b4 over, b3 dies → one CT body left.
{ const tt = t + 150000; B.round.id = 4; b.combat.down = {}; B.teams.hum = 'ct'; botChatter(b, players, tt); b4.ctl = { k: 'hum' }; b.combat.down = { [k3]: { until: tt + 1e9 } }; b.combat.feed.unshift({ at: tt + 10, by: b2.name, target: b3.name, weapon: 'AK-47', wid: 'ak' });
  const o = botChatter(b, players, tt + 20); ok(o[0]?.cn === 'OneEnemyLeft' && o[0].name === b2.name && !o.some(m => m.cn === 'LastManStanding'), 'a takeover: the controller and his bot are one body ("one enemy left", no bot\'s "last man standing")', JSON.stringify(o.map(m => m.cn))); b4.ctl = null; b.combat.down = {}; B.teams.hum = 't'; }
CHATTER.level = 'minimal'; b2.blindUntil = t + 5000; ok(botChatter(b, players, t + 200).length === 0, 'minimal: only CS2\'s "Important" phrases'); CHATTER.level = 'off'; ok(botChatter(b, players, t + 300) === botChatter(b, players, t + 300) && botChatter(b, players, t + 300).length === 0, 'off'); CHATTER.level = 'normal';
// A human's command: the nearest bot team mate answers Affirmative 0.5–1.5 s later.
t = 9e7; botChatter(b, players, t); B.teams.hum = 't'; const who = botHeard(b, { cmd: 'holdpos', team: 't', pose: { x: 10, z: 10 } }, t); ok(who === k1 || who === k2, 'the nearest bot team mate heard it');
ok(botChatter(b, players, t + 400).length === 0, 'not at once'); out = botChatter(b, players, t + 1600); ok(out.length === 1 && out[0].cn === 'Affirmative' && out[0].team === 't', 'then "Affirmative"', JSON.stringify(out));
ok(botHeard(b, { cmd: 'cheer', team: 't' }, t) === null, 'no reply to a cheer');
// The per-bot 10 s cooldown on a phrase.
t = 1e8; b1.blindUntil = t + 3000; ok(botChatter(b, players, t)[0]?.cn === 'Blinded', 'blinded'); b1.blindUntil = t + 5000 + 3000; ok(botChatter(b, players, t + 5000).length === 0, 'blinded again within 10 s: silent (cooldown)', BOT_CD_MS);
// Grenade lines share the bots' block: a bot's line, then a team mate's grenade inside 1 s.
t = 2e8; b.combat.hp[k3] = 100; b.combat.dmg = {}; botChatter(b, players, t); b3.target = 'Hum'; B.teams.hum = 't'; out = botChatter(b, players, t + 10); ok(out[0]?.team === 'ct' && nadeVoCue(b, b4.name, 'smoke', t + 500) === -1 && nadeVoCue(b, b4.name, 'smoke', t + 10 + VO_BLOCK_MS) >= 0, 'bot chatter and grenade lines share the voice\'s 1 s block');
voSet(b, 'ct', 'SaidRoundEnd', t); ok(voCtx(b, 'ct', 'SaidRoundEnd', t + 9999) && !voCtx(b, 'ct', 'SaidRoundEnd', t + 10001), 'contexts');

// The freeze's end: the round start radio takes each side's 1 s block (a call right then: text, no voice).
t = 3e8; B.round.phase = 'freeze'; botChatter(b, players, t); B.round.phase = 'live'; B.round.freezeUntil = t + 5; botChatter(b, players, t + 5); ok(voBlocked(b, 't', t + 500) && voBlocked(b, 'ct', t + 500) && !voBlocked(b, 't', t + 1100), 'the round start radio takes both sides\' block');
{ const dm = { mode: 'arena' }; startArena(dm, { map: 'yard', kind: 'dm', bots: 0 }, 1000); assert.throws(() => radioSend(dm, { name: 'Ann' }, { cmd: 'go' }, 5000), /Deathmatch/); n++; ok(botChatter(dm, null, 5000).length === 0, 'deathmatch: no radio, no chatter'); }
console.log(`PASS: gd-radio · ${n} checks (CS2's 28 commands, radio panel, 64-option chat wheel; room builder: alive/team, spectators [T]/[CT], never the enemy, 1.5 s + 60/round, shared 1 s voice block with grenade lines and bots, planted variant, pings; bot chatter: kills, enemies left, spotted, sniper, blinded, friendly fire, help, plant/defuse/ticking/barely, round won once, controlled bot silent, replies, cooldowns)`);
