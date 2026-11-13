// Global Defensive · the HOST's side of a radio call (lan/room.mjs /api/comms, and the bots' chatter): it decides
// everything once, so every computer shows and says the same — CS2's rules (gd-radio.js, gd-vo.js):
//  · the sender must be on a team and alive (CCSPlayer::Radio); a classic command (cmd) or a chat-wheel option (wheel)
//  · spam limit 1.5 s per call and 60 a round (Source's m_flRadioTime / m_iRadioMessages — LOW confidence: not in CS2's
//    files), per player, the count reset with the round
//  · the line: CS2's text, the sender's place (callout), and the voice — voCue: the take, or -1 when the side's voice is
//    in its shared 1 s block (a grenade line, another call or a bot's chatter just before) or CS2 has no rule (silent):
//    the text still prints. Radio.NeedBackup speaks its planted variant while SaidBombPlant holds (CS2's better match).
//  · a chat-wheel "Ping …" option marks the radar (site A / B, the bomb, or the sender's place); classic commands don't
//  · recipients (radioTo): the sender's team, alive or dead, and spectators — who see '[CT] ' / '[T] ' before it
// The message: { id, from, name, team, kind 'radio', toTeam, text, callout, ping, at, cn (concept), vo (take), pose }.
import { radioCall, wheelCall, chatRecipients, teamPrefix, RADIO_GAP_MS, RADIO_PER_ROUND, BACKUP_PLANTED, WHEEL_PING } from './gd-radio.js';
import { voCue, voCtx, voBlocked } from './gd-vo.js';
const key = n => String(n || '').trim().toLowerCase().slice(0, 40);
const SPAM = new WeakMap(); let seq = 0;
const spamOf = game => { const C = game.combat; let s = SPAM.get(C); if (!s) SPAM.set(C, s = {}); return s; };
const r1 = v => Math.round(v * 10) / 10;
export class RadioError extends Error { constructor(msg, status = 400) { super(msg); this.status = status; } }
// A call by a player { name, pose (eye) } with d { cmd | wheel }: the message, or a RadioError (status 400 / 429).
// opts: callout (the place name), site(id) → { x, z } of a bomb site (absolute), bombAt() → the bomb's { x, z } or null.
export function radioSend(game, { name, pose = null, from = null }, d, now = Date.now(), { callout = '', site = () => null, bombAt = () => null } = {}) {
  const C = game?.combat, D = C?.d, k = key(name), team = D?.teams?.[k] || null;
  if (!D) throw new RadioError('No radio in Deathmatch'); if (team !== 't' && team !== 'ct') throw new RadioError('No radio for spectators');
  if ((C.down?.[k]?.until || 0) > now) throw new RadioError('The dead can’t use the radio');
  const cmd = d?.cmd ? radioCall(d.cmd) : null, wh = !cmd && d?.wheel ? wheelCall(d.wheel) : null; if (!cmd && !wh) throw new RadioError('Unknown radio call');
  const S = spamOf(game), me = S[k] ??= { last: 0, n: 0, round: null }, rid = D.round?.id ?? D.n ?? 0;
  if (me.round !== rid) { me.round = rid; me.n = 0; }
  if (now - me.last < RADIO_GAP_MS) throw new RadioError('Wait a moment before sending again', 429);
  if (me.n >= RADIO_PER_ROUND) throw new RadioError('No more radio this round', 429);
  me.last = now; me.n++;
  let cn = cmd ? cmd[1] : wh[1]; if (cn === 'Radio.NeedBackup' && voCtx(game, null, 'SaidBombPlant', now)) cn = BACKUP_PLANTED;
  const nb = cn === BACKUP_PLANTED && voBlocked(game, team, now), vo = cn ? voCue(game, team, cn, now) : -1;   // (nb: said through the block — only a voice with the planted rule speaks; CS2's plain rule needs IsTalk<voice>)
  let ping = null; const pk = wh && WHEEL_PING[wh[0]];
  if (pk === 'A' || pk === 'B') ping = site(pk); else if (pk === 'bomb') ping = bombAt() || null; if (pk && !ping && pose) ping = { x: r1(pose.x), z: r1(pose.z) };
  return { id: 'r' + (++seq).toString(36) + now.toString(36), from, name: String(name).slice(0, 40), team, kind: 'radio', toTeam: true, text: cmd ? cmd[2] : wh[2], callout: callout || '', ping, dead: false, at: now, cn: cn || '', vo, ...(nb && vo >= 0 ? { nb: 1 } : {}),
    ...(pose ? { pose: { x: r1(pose.x), y: r1(pose.y), z: r1(pose.z) } } : {}), ...(wh ? { wheel: wh[0] } : { cmd: cmd[0] }) };
}
// Who gets a radio message, and what: null (not them), the message, or a spectator's copy with CS2's [CT] / [T] prefix.
export function radioTo(msg, qTeam) { if (!chatRecipients({ team: msg.team, radio: true }, { team: qTeam })) return null; return qTeam === 'spec' ? { ...msg, prefix: teamPrefix(msg.team) } : msg; }
