// Global Defensive · CS2's radio, exactly as CS2 has it (shared by the room, which builds every radio line itself, and the
// client's menus). CS2 has NO side-specific radio: both teams use the same commands, only the agent's voice differs.
// Read from the user's own CS2 files (b7 radio spec; nothing of Valve's is in the repo — these are short UI strings, CS2's
// current English, and the talker concepts' names):
//  · the classic radio commands (CS2's console commands; resource/ui/radiopanel.txt groups four of them into its panel):
//    each speaks a talker concept (scripts/talker/<voice>.vrr: TLK_<concept>, exact case) in the sender's agent voice and
//    prints its Cstrike_TitlesTXT_* text; the panel shows its SFUI_Radio_* label.
//  · the chat wheel (panorama settingsmenu_chatwheel: every option, its section, its CW.* concept) — 64 options in 7
//    sections, 8 segments a wheel. 17 options have no response rule in any voice (CW.NeedLeader, CW.ImAttacking …): CS2
//    prints their text and says nothing (concept null here).
//  · the chat line: Game_radio_location " %s4%s1﹫%s2: %s3" — [prefix]name﹫place: text — or Game_radio " %s4%s1: %s2"
//    with no place; the prefix game_radio_team_prefix_3 / _2 ("[CT] " / "[T] ") only for a spectator.
// Who hears a radio call (Source's CCSPlayer::ConstructRadioFilter, the public SDK — not in CS2's files): the sender's
// team, alive or dead, and spectators; never the enemy. The sender must be alive (CCSPlayer::Radio).
// CS2 quirks kept on purpose: 'getinpos' prints "Thanks" (Cstrike_TitlesTXT_Get_in_position_and_wait really says so),
// 'stormfront' has no response rule (silent), 'roger' speaks Radio.Affirmitive (Valve's spelling).

// [id (the console command), concept (TLK_ without the prefix; null: no rule — silent), chat text, panel label]
export const RADIO_CMDS = [
  ['coverme', 'Radio.CoverMe', 'Cover Me!', 'Cover Me'],
  ['takepoint', 'Radio.YouTakeThePoint', 'You take the point.', 'You Take the Point'],
  ['holdpos', 'Radio.HoldPosition', 'Hold This Position.', 'Hold This Position'],
  ['regroup', 'Radio.Regroup', 'Regroup Team.', 'Regroup Team'],
  ['followme', 'Radio.FollowMe', 'Follow Me.', 'Follow Me'],
  ['takingfire', 'radio.takingfire', 'Taking fire...need assistance!', 'Taking Fire, Need Assistance'],
  ['go', 'Radio.GoGoGo', 'Go go go!', 'GO'],
  ['fallback', 'Radio.TeamFallBack', 'Team, fall back!', 'Fall Back'],
  ['sticktog', 'Radio.StickTogether', 'Stick together, team.', 'Stick Together Team'],
  ['getinpos', 'Radio.GetInPosition', 'Thanks', 'Get in Position'],
  ['stormfront', null, 'Storm the front!', 'Storm the Front'],
  ['report', 'Radio.ReportInTeam', 'Report in, team.', 'Report In'],
  ['roger', 'Radio.Affirmitive', 'Affirmative.', 'Affirmative/Roger'],
  ['enemyspot', 'Radio.EnemySpotted', 'Enemy spotted.', 'Enemy Spotted'],
  ['needbackup', 'Radio.NeedBackup', 'Need backup.', 'Need Backup'],
  ['sectorclear', 'Radio.SectorClear', 'Sector clear.', 'Sector Clear'],
  ['inposition', 'Radio.InPosition', "I'm in position.", "I'm in Position"],
  ['reportingin', 'Radio.ReportingIn', 'Reporting in.', 'Reporting In'],
  ['getout', 'Radio.GetOutOfThere', "Get out of there, it's gonna blow!", "She's gonna Blow!"],
  ['negative', 'Radio.Negative', 'Negative.', 'Negative'],
  ['enemydown', 'Radio.EnemyDown', 'Enemy down.', 'Enemy Down'],
  ['cheer', 'Radio.Cheer', 'Cheer!', 'Cheer!'],
  ['compliment', 'Radio.Compliment', 'Nice!', 'Compliment'],
  ['thanks', 'Radio.Thanks', 'Thanks!', 'Thanks'],
  ['sorry', 'Radio.Sorry', 'Sorry!', 'Sorry'],
  ['go_a', 'Radio.GoA', 'Bombsite A!', 'Bombsite A!'],
  ['go_b', 'Radio.GoB', 'Bombsite B!', 'Bombsite B!'],
  ['needrop', 'Radio.NeedDrop', 'Need a drop, please.', 'Need a Drop'],
];
// Radio.NeedBackup's conditional rule (IsSaidBombPlant: the world context SaidBombPlant, set for 20 s by a PlantingBomb
// line — CS2's better-matching rule wins while it holds; gd-vo.js voCtx).
export const BACKUP_PLANTED = 'Radio.NeedBackup@IsSaidBombPlant';
// CS2's radio panel (resource/ui/radiopanel.txt): four groups, each closing itself after `timeout` s; keys 1–6 in a group,
// "0. Exit". [title (SFUI_*Radio), [command ids by hotkey]].
export const RADIO_PANEL = [
  ['Radio Message', ['roger', 'negative', 'cheer', 'holdpos', 'followme', 'thanks']],
  ['Command Radio Message', ['go', 'fallback', 'sticktog', 'holdpos', 'followme']],
  ['Standard Radio Message', ['roger', 'negative', 'cheer', 'compliment', 'thanks']],
  ['Report Radio Message', ['enemyspot', 'needbackup', 'takepoint', 'sectorclear', 'inposition']],
];
export const RADIO_PANEL_TIMEOUT_MS = 5000, RADIO_EXIT = '0. Exit';
// The chat wheel (settingsmenu_chatwheel's m_options, in its order): [id (Chatwheel_<id>), concept (CW.*; null: no response
// rule in any of CS2's voices — text only), text (CS2's English), section]. Valve's list has 'bombcarrierspotted' twice (CW.
// BombCarrierHere and CW.ISeeBomb, the same text): the second is 'iseebomb' here.
export const CHATWHEEL = [
  ['requestecoround', 'CW.EcoRound', 'We should save', 'Preparation'], ['requestspend', 'CW.SpendRound', 'We should buy', 'Preparation'],
  ['requestweapon', 'CW.NeedDrop', 'Request a weapon', 'Preparation'], ['requestplan', 'CW.NeedPlan', "What's the plan?", 'Preparation'],
  ['requestleader', null, 'Who will lead?', 'Preparation'],
  ['gogogo', 'CW.GoGoGo', 'Go go go!', 'Movement'], ['onmyway', 'CW.OMW', 'On my way', 'Movement'], ['followme', 'CW.FollowMe', 'Follow me', 'Movement'],
  ['followingyou', 'CW.FollowingYou', 'Following you', 'Movement'], ['aplan', 'CW.GoA', 'Ping Site A', 'Movement'], ['bplan', 'CW.GoB', 'Ping Site B', 'Movement'],
  ['midplan', 'CW.GoToLocMid', 'Ping Middle', 'Movement'],
  ['rotatetome', 'CW.Regroup', 'Rotate to me', 'Commands'], ['sticktogether', 'CW.StickTogether', 'Stay together', 'Commands'], ['spreadout', 'CW.SpreadOut', 'Spread out', 'Commands'],
  ['fallback', 'CW.TeamFallBack', 'Fall back', 'Commands'], ['holdposition', 'CW.HoldPosition', 'Hold this position', 'Commands'], ['gethostage', 'CW.CheckHostage', 'Check the Hostage', 'Commands'],
  ['quiet', 'CW.NeedQuiet', 'Need quiet', 'Commands'], ['attacking', null, 'Attacking', 'Commands'], ['requestgethostages', null, 'Get the hostages', 'Commands'],
  ['heardnoise', 'CW.HeardNoise', 'Heard noise', 'Report'], ['enemyspotted', 'CW.SeesEnemy', 'Enemy spotted', 'Report'], ['oneenemyhere', 'CW.SeesSingleEnemy', 'One enemy here', 'Report'],
  ['multipleenemieshere', 'CW.SeesEnemiesMultiple', 'Multiple enemies here', 'Report'], ['needbackup', 'CW.NeedBackup', 'Need Backup', 'Report'], ['sniperspotted', 'CW.SniperWarning', 'Sniper spotted', 'Report'],
  ['bombcarrierspotted', 'CW.BombCarrierHere', 'Bomb carrier spotted', 'Report'], ['inposition', 'CW.InPosition', 'In position', 'Report'], ['coveringyou', 'CW.CoveringYou', 'Covering you', 'Report'],
  ['sectorclear', 'CW.SectorClear', 'Area clear', 'Report'], ['iseebomb', null, 'Bomb carrier spotted', 'Report'], ['planted', null, 'We planted the bomb', 'Report'],
  ['bombpickedup', null, 'Bomb picked up', 'Report'], ['seehostagestaken', null, 'The hostages are being taken', 'Report'], ['bombsiteclear', 'CW.BombsiteClear', 'Bombsite clear', 'Report'],
  ['guardinga', null, "I'm guarding A", 'Report'], ['guardingb', null, "I'm guarding B", 'Report'],
  ['ifixbomb', 'CW.IFixBomb', "I'll De/Activate Bomb", 'Bomb Status'], ['youfixbomb', 'CW.YouFixBomb', 'You De/Activate Bomb', 'Bomb Status'], ['droppedbomb', 'CW.DroppedBomb', 'Bomb was dropped', 'Bomb Status'],
  ['guardingbomb', 'CW.GuardingDroppedBomb', 'Guarding the Bomb', 'Bomb Status'], ['bombat', 'CW.BombAt', 'Ping Bomb', 'Bomb Status'], ['ihavethebomb', 'CW.WeHaveTheBomb', 'Bomb picked up', 'Bomb Status'],
  ['plantingata', null, "I'm planting at A", 'Bomb Status'], ['plantingatb', null, "I'm planting at B", 'Bomb Status'], ['plantedata', null, 'I planted at A', 'Bomb Status'], ['plantedatb', null, 'I planted at B', 'Bomb Status'],
  ['affirmative', 'CW.Agree', 'Yes', 'Responses'], ['negative', 'CW.Disagree', 'No', 'Responses'], ['compliment', 'CW.Compliment', 'Nice!', 'Responses'], ['thanks', 'CW.Thanks', 'Thanks!', 'Responses'],
  ['cheer', 'CW.Cheer', 'Cheer', 'Responses'], ['peptalk', 'CW.PepTalk', 'Pep talk', 'Responses'], ['sorry', 'CW.Sorry', 'Sorry', 'Responses'], ['lostround', null, 'Lost this round', 'Responses'],
  ['ikilledsniper', null, 'I killed sniper', 'Responses'], ['gotheadshot', null, 'I got a headshot', 'Responses'], ['sawheadshot', null, 'Saw your headshot', 'Responses'],
  ['decoy', 'CW.NeedDecoy', 'Need Decoys', 'Grenades'], ['smoke', 'CW.NeedSmoke', 'Need Smokes', 'Grenades'], ['grenade', 'CW.NeedGrenade', 'Need Frag Grenades', 'Grenades'],
  ['fire', 'CW.NeedFire', 'Need Molotovs', 'Grenades'], ['flashbang', 'CW.NeedFlash', 'Need Flashbangs', 'Grenades'],
];
// The wheel's segments (top, then clockwise: Chatwheel_segment_top … topleft). CS2's default segments are in its binary,
// not its files: OUR choice, editable per viewer (gd-comms.js, kept in this browser).
export const CHATWHEEL_SEGMENTS = ['Top', 'Top Right', 'Right', 'Bottom Right', 'Bottom', 'Bottom Left', 'Left', 'Top Left'];
export const CHATWHEEL_DEFAULT = ['needbackup', 'enemyspotted', 'sectorclear', 'gogogo', 'fallback', 'holdposition', 'thanks', 'sorry'];
// Wheel options that are pings (CS2's "Ping …"): the radar marks the place for the team; the classic commands never ping.
export const WHEEL_PING = { aplan: 'A', bplan: 'B', midplan: 'mid', bombat: 'bomb' };

// Every concept a radio call can speak, in a fixed order: the import's sets (vo.radio.<voice>, gd-sounds.js) follow it —
// the classic commands', Radio.NeedBackup's planted variant, then the wheel's.
export const RADIO_VO_CONCEPTS = [...new Set([...RADIO_CMDS.map(c => c[1]).filter(Boolean), BACKUP_PLANTED, ...CHATWHEEL.map(c => c[1]).filter(Boolean)])];
// The bots' chatter (CS2's botchatter phrases, spoken through the same talker in the bot's agent voice: gd-bot-chatter.js,
// host). Conditional variants as the importer reads them (talkerLines: 'Concept@Criterion'). vo.bot.<voice>'s sets.
export const BOT_VO_CONCEPTS = ['EnemySpotted', 'SniperWarning', 'EnemyDown', 'KilledMyEnemy', 'OneEnemyLeft', 'TwoEnemiesLeft', 'ThreeEnemiesLeft', 'NoEnemiesLeft',
  'LastManStanding', 'help', 'Blinded', 'PlantingBomb', 'DefusingBomb', 'BombTickingDown', 'BarelyDefused', 'WonRound', 'WonRoundQuickly', 'WonRoundClean@IsAllAlive',
  'ScaredEmote@IsEarlyInRound', 'FriendlyFire', 'FriendlyFire@IsBDamage', 'KilledFriend', 'NiceShot', 'OnARollBrag', 'Affirmative', 'ReportingIn', 'SniperKilled',
  'BombsiteSecure@IsSaidBombPlant', 'SpottedLooseBomb', 'TheyPickedUpTheBomb', 'Negative'];
// Concepts whose rules don't require IsTalk<voice> in every voice (help, CW.NeedBackup): CS2 speaks them through the 1 s
// block (they still set it).
export const VO_UNBLOCKED = new Set(['help', 'CW.NeedBackup', 'Radio.NeedBackup@IsSaidBombPlant', 'BombsiteSecure@IsSaidBombPlant']);   // (the planted variants: CS2's rules need Is<voice> + IsSaidBombPlant, no IsTalk<voice>)

const CMD = new Map(RADIO_CMDS.map(c => [c[0], c])), WHEEL = new Map(CHATWHEEL.map(c => [c[0], c]));
// A classic command by id (side-agnostic), or null.
export const radioCall = id => CMD.get(id) || null;
// A chat-wheel option by id, or null.
export const wheelCall = id => WHEEL.get(id) || null;
// The room's spam limit (Source's m_flRadioTime / m_iRadioMessages — the public SDK: 1.5 s between calls and 60 a round,
// reset at the round's start; CS2's own values are not in its files — LOW confidence). Grenade lines don't count.
export const RADIO_GAP_MS = 1500, RADIO_PER_ROUND = 60;
// CS2's chat line for a radio call: '[CT] '/'[T] ' for a spectator, then name﹫place: text (no place: name: text). The
// separator is U+FE6B (Game_radio_location), not '@'.
export const RADIO_AT = '﹫';
export const teamPrefix = side => side === 'ct' ? '[CT] ' : side === 't' ? '[T] ' : '';
export const radioLine = ({ prefix = '', name = '', callout = '', text = '' }) => `${prefix}${name}${callout ? RADIO_AT + callout : ''}: ${text}`;
// Who may read a message (the room applies it): team chat → your own side (spectators → spectators); all chat →
// everyone, except that during a live round the dead and spectators only reach the dead and spectators (no ghosting).
// A radio call (radio: true): the sender's side, alive or dead, and spectators — never the enemy.
export function chatRecipients({ team, toTeam, deadOrSpec, live, radio = false }, other) {
  if (radio) return !!team && (other.team === team || other.team === 'spec');
  if (toTeam) return !!team && other.team === team;
  if (deadOrSpec && live) return other.deadOrSpec;
  return true;
}
