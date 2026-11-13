// Global Defensive · the bots' chatter, as CS2's bots talk (HOST: lan/room.mjs calls botChatter every tick and sends what
// it returns as voice-only radio messages to the bot's team and spectators — gd-radio-host.js radioTo). The phrases are
// CS2's (botchatter.db), spoken through the talker in the bot's agent voice (scripts/talker/<voice>.vrr TLK_<phrase>:
// gd-radio.js BOT_VO_CONCEPTS; vo.bot.<voice>), through the same 1 s voice block as every other line (gd-vo.js) — a
// phrase inside it is dropped, as CS2's. No chat line (bot chatter is voice only). A bot a player controls says nothing on
// its own (the player is a human: CS2 speaks only grenade lines and the round start for humans).
// Triggers — from what the host already keeps (game.combat: the kill feed, HP and per-attacker damage, the round, the
// bomb, the bots' targets and flash blindness), compared tick to tick; nothing is added to the replicated state:
//  · a bot's kill: KilledFriend (a team mate), else OnARollBrag (its 3rd kill this round), SniperKilled (the victim held an
//    AWP), the enemies left — NoEnemiesLeft / OneEnemyLeft / TwoEnemiesLeft / ThreeEnemiesLeft — else EnemyDown or
//    KilledMyEnemy (alternating) · a human team mate's kill: a bot team mate's NiceShot (half the time)
//  · the last one alive on a side is a bot: LastManStanding
//  · a bot first engages an enemy: SniperWarning (an AWP) or EnemySpotted (at most once per 5 s a team)
//  · a bot flashed for over a second: Blinded · hurt by a team mate: FriendlyFire@IsBDamage (a gun) / FriendlyFire ·
//    dropping under 40 HP from an enemy: help
//  · a bot starts planting: PlantingBomb (sets SaidBombPlant for 20 s: gd-vo.js) · starts defusing: DefusingBomb · the bomb
//    under 10 s with no defuse: BombTickingDown (a CT bot) · defused with under 1 s left: BarelyDefused (the defuser)
//  · the bomb dropped (its carrier dead or it thrown): a T bot's SpottedLooseBomb (the T side sees it on its radar)
//  · the round won: a living bot of the winners — WonRoundClean@IsAllAlive (all five alive), WonRoundQuickly (inside
//    30 s of the live round), else WonRound; once per voice per 10 s (SaidRoundEnd)
//  · the live round's first seconds (CS2's IsEarlyInRound, under 20 s) with the bot's side 3+ rounds behind:
//    ScaredEmote@IsEarlyInRound (once per voice per 15 s: SaidPepTalkScared)
//  · a human's radio command to the team: the nearest living bot team mate answers Affirmative (ReportingIn for "Report
//    in") 0.5–1.5 s later
// Conditions and timings beyond CS2's files (which bot speaks, the thresholds, the cooldown of 10 s per bot and phrase)
// are the public SDK's bot chatter (cs_bot_chatter.cpp) where it says, our choice otherwise — LOW-MEDIUM confidence.
// level: 'normal' (all) · 'minimal' (CS2's "Important" phrases only) · 'off'. Light per tick (a few compares a bot; no
// array made unless something is said).
import { EYE, isFirearm, weaponById } from './weapons-data.js';
import { voCue, voCtx, voSet, voBlocked } from './gd-vo.js';
const key = n => String(n || '').trim().toLowerCase().slice(0, 40);
export const CHATTER = { level: 'normal' };
export const IMPORTANT = new Set(['Affirmative', 'Negative', 'DefusingBomb', 'FriendlyFire', 'FriendlyFire@IsBDamage', 'SpottedLooseBomb', 'TheyPickedUpTheBomb', 'BombsiteSecure@IsSaidBombPlant']);
const AWP = 'sniper';   // (this game's id of CS2's AWP)
export const BOT_CD_MS = 10000, SPOT_TEAM_MS = 5000, EARLY_MS = 20000, QUICK_MS = 30000, HELP_HP = 40;
const REPLY = { go: 'Affirmative', followme: 'Affirmative', holdpos: 'Affirmative', regroup: 'Affirmative', takepoint: 'Affirmative', sticktog: 'Affirmative', fallback: 'Affirmative', getinpos: 'Affirmative', stormfront: 'Affirmative', coverme: 'Affirmative', report: 'ReportingIn',
  gogogo: 'Affirmative', rotatetome: 'Affirmative', sticktogether: 'Affirmative', spreadout: 'Affirmative', holdposition: 'Affirmative' };
const ST = new WeakMap(), NONE = Object.freeze([]);
function stateOf(game) { const C = game.combat; let s = ST.get(C); if (!s) ST.set(C, s = { feedAt: null, bots: new Map(), round: null, phase: null, plantBy: null, defBy: null, lastDef: null, carrier: undefined, ticked: false, early: false, said: {}, spot: { t: 0, ct: 0 }, kills: {}, last: { t: false, ct: false }, alt: 0, replies: [], seq: 0 }); return s; }
const down = (C, k, now) => (C.down?.[k]?.until || 0) > now;
const active = (b, C, now) => !b.ctl && !b.ctlGone && !down(C, key(b.name), now);
function alive(game, side, now, players) { const C = game.combat, D = C.d, ctl = new Set(); for (const b of game.arena?.bots || []) if (b.ctl) ctl.add(key(b.name)); let n = 0, last = null; for (const k in D.teams) if (D.teams[k] === side && !ctl.has(k) && !down(C, k, now) && present(game, k, players)) { n++; last = k; } return [n, last]; }
// (a controlled bot's body is its controller's: counted once, as arena-defuse.js)
// (a team member who is in the match: a bot of the arena, or a player of the room's roster)
function present(game, k, players) { for (const b of game.arena?.bots || []) if (key(b.name) === k) return true; if (!players) return true; for (const p of players) if (!p.bot && key(p.name) === k) return true; return false; }
const weaponOf = (game, k, players) => { for (const b of game.arena?.bots || []) if (key(b.name) === k) return b.weapon || null; for (const p of players || []) if (key(p.name) === k) return p.pose?.weapon || null; return null; };
// What the bots say this tick: [radio message…] (empty: nothing). players: the room's roster (poses, weapons).
export function botChatter(game, players = null, now = Date.now()) {
  if (game?.mode !== 'arena' || !game.combat?.d || !game.arena) return NONE;
  const C = game.combat, D = C.d, r = D.round, S = stateOf(game), bots = game.arena.bots || NONE; let out = NONE; if (S.feedAt === null) S.feedAt = C.feed?.[0]?.at || 0;   // (what was in the feed before: never said)
  const say = (b, cn, force = false) => { if (CHATTER.level === 'off') return false; const k = key(b.name), side = D.teams[k]; if (side !== 't' && side !== 'ct') return false; if (CHATTER.level === 'minimal' && !IMPORTANT.has(cn)) return false;
    const m = S.bots.get(k); if (!force && m && (m.cd[cn] || 0) > now) return false; const vo = voCue(game, side, cn, now); if (vo < 0) return false; if (m) m.cd[cn] = now + BOT_CD_MS;
    if (out === NONE) out = []; out.push({ id: 'b' + (++S.seq).toString(36) + now.toString(36), from: 'bot:' + k, name: b.name, team: side, kind: 'radio', toTeam: true, text: '', callout: '', ping: null, dead: false, at: now, cn, vo, bot: true, pose: { x: Math.round(b.x * 10) / 10, y: Math.round(((Number.isFinite(b.y) ? b.y : 0) + EYE) * 10) / 10, z: Math.round(b.z * 10) / 10 } }); return true; };
  const botOf = k => { for (const b of bots) if (key(b.name) === k) return b; return null; };
  const anyBot = (side, pred = null) => { for (const b of bots) if (D.teams[key(b.name)] === side && active(b, C, now) && (!pred || pred(b))) return b; return null; };
  for (const b of bots) { const k = key(b.name); if (!S.bots.has(k)) S.bots.set(k, { target: b.target || null, blind: b.blindUntil || 0, hp: C.hp?.[k] ?? 100, dmg: {}, cd: {} }); }
  // ── The round ──
  const rid = r?.id ?? D.n; if (S.round !== rid) { S.round = rid; S.kills = {}; S.said = {}; S.last.t = S.last.ct = false; S.ticked = false; S.early = false; S.plantBy = S.defBy = null; S.carrier = D.bomb?.carrier ?? null; }
  const phase = r?.phase || null;
  if (phase !== S.phase) { const was = S.phase; S.phase = phase;
    if (phase === 'live' && was === 'freeze') { voCue(game, 't', 'radio.go', now); voCue(game, 'ct', 'radio.go', now); }   // (the freeze's end: each side's round start radio — gd-sounds.js createRoundSounds plays it — takes its voice's 1 s block, as every CS2 line)
    if (phase === 'over' && was && was !== 'over' && (r.winner === 't' || r.winner === 'ct')) {
      if (r.reason === 'defuse' && r.planted && S.lastDef && r.planted.explodeAt - now < 1000) { const b = botOf(S.lastDef); if (b && !b.ctl) say(b, 'BarelyDefused', true); }
      if (!voCtx(game, r.winner, 'SaidRoundEnd', now)) { const b = anyBot(r.winner); if (b) { const [n] = alive(game, r.winner, now, players), live = Number.isFinite(r.freezeUntil) ? now - r.freezeUntil : Infinity;
        if (say(b, n >= 5 ? 'WonRoundClean@IsAllAlive' : live < QUICK_MS ? 'WonRoundQuickly' : 'WonRound', true)) voSet(game, r.winner, 'SaidRoundEnd', now); } } } }
  if (phase !== 'live' && phase !== 'planted') { S.feedAt = Math.max(S.feedAt, C.feed?.[0]?.at || 0); return out; }   // (freeze / over / warmup: only the round's end above)
  // Early in the live round, a side 3+ rounds behind: one bot's scared emote.
  if (!S.early && phase === 'live' && now - (r.freezeUntil || 0) < EARLY_MS) { S.early = true; for (const side of ['t', 'ct']) { const o = side === 't' ? 'ct' : 't'; if ((D.score?.[o] || 0) - (D.score?.[side] || 0) >= 3 && !voCtx(game, side, 'SaidPepTalkScared', now)) { const b = anyBot(side); if (b && say(b, 'ScaredEmote@IsEarlyInRound')) voSet(game, side, 'SaidPepTalkScared', now); } } }
  // ── Kills (the feed, newest first: oldest new one first) ──
  const F = C.feed || NONE; let i = 0; while (i < F.length && F[i].at > S.feedAt) i++;
  for (let j = i - 1; j >= 0; j--) { const f = F[j], kk = key(f.by), tk = key(f.target), ks = D.teams[kk], ts = D.teams[tk], kb = botOf(kk);
    if (kk !== tk && ks && kb && !kb.ctl && !down(C, kk, now)) { S.kills[kk] = (S.kills[kk] || 0) + 1;
      if (ks === ts) say(kb, 'KilledFriend');
      else { const [n] = alive(game, ts, now, players);
        if (S.kills[kk] === 3) say(kb, 'OnARollBrag'); else if (weaponOf(game, tk, players) === AWP) say(kb, 'SniperKilled');
        else if (n === 0) say(kb, 'NoEnemiesLeft'); else if (n <= 3) say(kb, n === 1 ? 'OneEnemyLeft' : n === 2 ? 'TwoEnemiesLeft' : 'ThreeEnemiesLeft');
        else say(kb, (S.alt++ & 1) ? 'KilledMyEnemy' : 'EnemyDown'); } }
    else if (kk !== tk && ks && ks !== ts && (!kb || kb.ctl) && Math.random() < .5) { const b = anyBot(ks); if (b) say(b, 'NiceShot'); }
    for (const side of ['t', 'ct']) if (!S.last[side]) { const [n, k] = alive(game, side, now, players); if (n === 1) { S.last[side] = true; const b = botOf(k); if (b && !b.ctl) say(b, 'LastManStanding', true); } } }
  if (i > 0) S.feedAt = F[0].at;
  // ── Each living bot: engaging, flashed, hurt ──
  for (const b of bots) { const k = key(b.name), m = S.bots.get(k), side = D.teams[k]; if (side !== 't' && side !== 'ct') continue;
    const hp = C.hp?.[k] ?? 100, act = active(b, C, now);
    if (act && b.target && b.target !== m.target) { const tk = key(b.target); if (D.teams[tk] && D.teams[tk] !== side) { if (weaponOf(game, tk, players) === AWP) say(b, 'SniperWarning'); else if (now >= S.spot[side]) { if (say(b, 'EnemySpotted')) S.spot[side] = now + SPOT_TEAM_MS; } } }
    m.target = b.target || null;
    const bu = b.blindUntil || 0; if (act && bu > m.blind && bu - now > 1000) say(b, 'Blinded'); m.blind = bu;
    if (hp < m.hp) { const dm = C.dmg?.[k]; let by = null; if (dm) for (const a in dm) if (dm[a] > (m.dmg[a] || 0)) { by = a; m.dmg[a] = dm[a]; }
      if (act && by) { if (D.teams[by] === side) { const w = weaponById(weaponOf(game, by, players)); say(b, w && isFirearm(w) ? 'FriendlyFire@IsBDamage' : 'FriendlyFire'); } else if (hp < HELP_HP && m.hp >= HELP_HP) say(b, 'help'); } }
    else if (hp > m.hp) m.dmg = {};   // (a new life: the damage counts start again)
    m.hp = hp; }
  // ── The bomb ──
  const pb = r.plant?.by || null; if (pb && pb !== S.plantBy) { const b = botOf(pb); if (b && active(b, C, now)) say(b, 'PlantingBomb', true); } S.plantBy = pb;
  const db = r.defuse?.by || null; if (db && db !== S.defBy) { S.lastDef = db; const b = botOf(db); if (b && active(b, C, now)) say(b, 'DefusingBomb', true); } S.defBy = db;
  if (phase === 'planted' && r.planted && !S.ticked && r.planted.explodeAt - now < 10000 && !r.defuse) { S.ticked = true; const b = anyBot('ct'); if (b) say(b, 'BombTickingDown', true); }
  const car = D.bomb?.carrier ?? null; if (S.carrier !== undefined && S.carrier && !car && phase === 'live' && !r.planted && !r.plant) { const b = anyBot('t'); if (b) say(b, 'SpottedLooseBomb'); } S.carrier = car;
  // ── Replies to a human's radio command ──
  for (let q = S.replies.length - 1; q >= 0; q--) { const R = S.replies[q]; if (now < R.at) continue; const side = D.teams[R.k]; if (voBlocked(game, side, now) && now < R.at + 2000) continue;   /* (the voice still busy — the call it answers, as a rule: it waits, as a bot waits for the radio to finish) */ S.replies.splice(q, 1); const b = botOf(R.k); if (b && active(b, C, now)) say(b, R.cn); }
  return out;
}
// A human's radio call was sent (the room, after radioSend): the nearest living bot of his team answers a command.
export function botHeard(game, msg, now = Date.now()) {
  const cn = REPLY[msg?.cmd || msg?.wheel]; if (!cn || msg.bot || !game?.combat?.d || !game.arena?.bots?.length || CHATTER.level === 'off') return null;
  const C = game.combat, D = C.d, S = stateOf(game); let best = null, bd = Infinity;
  for (const b of game.arena.bots) { const k = key(b.name); if (D.teams[k] !== msg.team || !active(b, C, now)) continue; const d = msg.pose ? Math.hypot(b.x - msg.pose.x, b.z - msg.pose.z) : 0; if (d < bd) { bd = d; best = k; } }
  if (!best) return null; if (S.replies.length < 4) S.replies.push({ k: best, cn, at: now + 500 + Math.random() * 1000 }); return best;
}
