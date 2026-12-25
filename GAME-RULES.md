# Global Defensive 1.9.2 — Game Rules

This file lists every mechanical rule of Global Defensive (GD) 1.9.2.
Each rule describes what the 1.9.2 code does today (`release/1.9.2`).
That is not always what CS2 does.
Graphics and audio mixing are left out, unless they change play
(for example flash blindness, smoke blocking sight, or who can hear footsteps).

**Units**
- HU = Hammer units, the CS2 distance unit.
- GD's own world unit ("u") is 16.5 cm and 1 HU is 2.54 cm (1 inch): 1 u = 16.5 / 2.54 ≈ 6.496 HU, 1 HU ≈ 0.154 u.
  The map import and the mover use the same scale. (cs-mapbuild.js · U; arena-move.js · HU)
- Times are in s or ms. Money is in $. Health and armor are in HP and points.
- All match clocks are the LAN host's clock. The host ticks every 50 ms.
  Host-side times therefore have up to ~50 ms resolution.

**Where a number comes from**
- [CS2] means CS2's own data: the install files (weapons.vdata, items_game, map entities, sounds),
  CS2 cvar defaults, or measurements of CS2 itself.
- [CS:GO] means the value comes from CS:GO or the Source SDK and is assumed to be unchanged in CS2.
  Many of these are marked "unverified for CS2" in the code.
- [WEB] means public reverse-engineering or community data about CS2.
- [GD] means GD's own value, choice or approximation.
- No tag means the code comment gives no source.

**Code references**
Each rule ends with a short reference in brackets: (file · function or constant).
Files are in `dist/` unless the path says `lan/` or `desktop/`.

**Who decides**
- The host (the LAN room, which also runs solo games) decides everything:
  damage, money, rounds, the bomb, grenades, drops and bots.
- The one exception is your own movement and pose. Your own computer simulates them,
  and the host only checks them loosely (see Movement, "LAN host checks").

---

## Contents

1. [Match and rounds](#1-match-and-rounds)
2. [Economy](#2-economy)
3. [Movement](#3-movement)
4. [Health, armor and damage](#4-health-armor-and-damage)
5. [Weapons](#5-weapons)
6. [Grenades](#6-grenades)
7. [Bomb, plant and defuse](#7-bomb-plant-and-defuse)
8. [Dropping and picking up](#8-dropping-and-picking-up)
9. [Game modes, LAN and bots](#9-game-modes-lan-and-bots)
10. [Radar and sound information](#10-radar-and-sound-information)
11. [Not in GD / differs from CS2](#11-not-in-gd--differs-from-cs2)

---

## 1. Match and rounds

This section covers Defuse matches (T vs CT with the bomb).
Deathmatch and Practice are in section 9.

### 1.1 Match rules and presets

- The match rules are: round length, rounds to win, start money, money cap, friendly fire, and overtime type.
  Each is clamped. (arena-defuse.js · RULE_LIMITS, cleanRules)

| Rule | Allowed | Default |
|---|---|---|
| Round length | 60–300 s | 115 s (1:55) |
| Rounds to win | 2–16 | 13 |
| Start money | $0–$16,000 (never above the cap) | $800 |
| Money cap | $1,000–$16,000 | $16,000 |
| Friendly fire | on / off | on |
| At (win−1)–(win−1) | sudden / draw / mr3 | mr3 (MR3 overtime) |

- Presets: (arena-defuse.js · MATCH_PRESETS)

| Preset | Round | First to | Start $ | Cap $ | Friendly fire | Tie rule |
|---|---|---|---|---|---|---|
| default (start screen) | 115 s | 13 | 800 | 16,000 | on | MR3 overtime |
| competitive | 115 s | 13 | 800 | 16,000 | on | MR3 overtime |
| short | 115 s | 9 | 800 | 16,000 | on | sudden death |
| casual | 135 s | 8 | 1,000 | 10,000 | off | draw |

- A match started from the start screen passes no rules, so it uses the defaults:
  first to 13 with MR3 overtime at 12–12, the same as the competitive preset.
  [WEB: CS2 Premier, gamemode_competitive_tmm.cfg mp_overtime_enable 1; plain gamemode_competitive.cfg leaves overtime off]
  An unknown tie rule also falls back to MR3. (gd-world.js · startArena; arena-defuse.js · DEFAULT_RULES, cleanRules)
- Only the host can change the rules.
  A change made in the lobby or warmup applies at once.
  A change made during a match waits for the next match. A running match never changes its rules. (arena-logic.js · arenaApply 'settings', A.rulesNext)
- A rematch carries forward any queued rules. (arena-logic.js · rematch)

### 1.2 Timers

The timer table is CS2's competitive mode. Freeze, buy, round and bomb time are lines of gamemode_competitive.cfg.
The round-end, halftime and match-end timers are not in that cfg (nor in the _tmm or server_default cfg), so CS2 runs them
at the build's compiled defaults. They were read from Valve's depot files and DumpSource2's convars.txt,
as mirrored by SteamDatabase/GameTracking-CS2 (November 2026). (arena-defuse.js · DEFUSE)
`node tools/check-cs2-rules.mjs --cfg <cfg folder> --convars <convars.txt>` compares them with GD.

| Timer | Value | Note |
|---|---|---|
| Freeze time | 15 s | host may set 0–15 s; never longer than 15 s [CS2 mp_freezetime] |
| Buy time | 20 s after the freeze ends | buying is allowed during the whole freeze too [CS2 mp_buytime] |
| Round time | 115 s (rules: 60–300 s), counted from the end of the freeze | [CS2 mp_roundtime_defuse 1.92] |
| Round-end delay | 7 s | [WEB mp_round_restart_delay 7, build default; the cfg sets none] |
| Halftime pause | +15 s (so 22 s before the swap round), also before each overtime side swap | [WEB mp_halftime_duration 15, build default; mp_halftime_pausetimer and mp_overtime_halftime_pausetimer 0, so never held] |
| Match-over delay | 25 s | [WEB mp_match_restart_delay 25, build default] (was 12 s from memory) |
| Bomb timer | 40 s | [CS2 mp_c4timer] |
| Plant time | 3.2 s | |
| Defuse time | 10 s, 5 s with a kit | |
| Buy zone radius | 45 u (292.5 HU) | [GD] |

- A freeze-time change made during a match applies from the next round. (arena-logic.js · TIMER_LIMITS.freeze, A.freezeNext)
- Round end time = round start + freeze + round length. (arena-defuse.js · newRound)
- Buy time ends at round start + freeze + 20 s. (arena-defuse.js · DEFUSE.buyMs, buyError)
- Round 1 waits for players still loading the map:
  while anyone is loading, the freeze holds at 3 s left, and buy time and round end move later by the same amount.
  The hold stops 30 s after the match started. [GD] (arena-defuse.js · LOAD_WAIT_MS 30000, LOAD_TAIL_MS 3000)

### 1.3 Lobby (warmup)

- A hosted LAN match opens with a lobby. Solo games and Practice have none. (gd-menu.js · go `lobby: !!host && !practice`)
- Lobby length is the host's warmup setting: 0–600 s, default 120 s.
  The host can change it only while the lobby runs. It counts from the arena's start. (arena-logic.js · LOBBY_MS, TIMER_LIMITS.warmup)
- In a Defuse lobby the round phase is "warmup":
  - no clocks (freeze, buy and end times are effectively infinite);
  - buying works with no time limit, where the buy-zone rule allows;
  - the dead come back after 3 s at a free spot on their side (spectators do not);
  - nothing counts toward stats or the round tally. (arena-defuse.js · newRound, defuseTick warmup branch)
- In any lobby, gun and knife hits are refused ("Warmup · the match has not started") and bots do not fight.
  Grenades and falls still hurt. (combat-logic.js · combatApply; arena-logic.js · arenaTick)
- Planting is refused in warmup ("Not now"). (arena-defuse.js · defuseApply)
- The Ready flag is shown in the lobby list only. It never starts the match. (arena-logic.js · arenaApply 'ready')
- The lobby ends at its timeout, or when the host presses End warmup now (host only).
  Both need at least 2 participants (people + bots), and in Defuse at least one on T and one on CT.
  People still loading do not count. (arena-logic.js · lobbyShort)
- If the timer runs out and the match still cannot start, the lobby gets 30 s more and shows why.
  This repeats. (arena-logic.js · LOBBY_MORE_MS)
- The lobby's end is a clean new match: money back to the start amount; loadouts, ammo, armor, kits,
  scores, drops and kills cleared; a new match id.
  Sides are kept, including picks queued for the next round. Warmup money never carries over. (arena-logic.js · beginMatch, freshMatch)

### 1.4 Round flow

- Phases: freeze → live → (planted) → over. With a freeze of 0 the round starts live. (arena-defuse.js · newRound)
- During the freeze and a pause you cannot move or jump, but you are not stopped dead:
  you slide to a stop by friction. Crouching still works. (lab.js · frozen)
- No shots, slashes or throws during the freeze, after the match is over, or while paused. (weapons.js · fire; arena-nades.js · throwNade)
- The round ends on the first of these checks, in this order: (arena-defuse.js · defuseTick, end)
  1. Defuse completed → CT win ("defuse").
  2. Bomb timer reached → T win ("bomb"), even if every T is dead.
  3. No CT alive (and someone is on CT) → T win ("elim"). This also applies after the plant.
  4. No T alive while still live, before the plant (and someone is on T) → CT win ("elim").
     After the plant, killing every T does not end the round: the CTs must defuse.
  5. Round clock reaches 0 while still live (not planted) → CT win ("time").
- A defuse that completes in the same host tick as the bomb timer wins for the CTs,
  because the defuse is checked first. (arena-defuse.js · defuseTick order)
- If all CTs die after the plant, the round ends at once as a T elimination win ($3,250), but the bomb keeps ticking
  through the round-end phase and can still explode before the next round (see 7.4). [WEB] (arena-defuse.js · defuseTick)
- A plant still in progress when the round clock reaches 0 loses the round on time. (arena-defuse.js · defuseTick)
- A side with nobody on it never loses by elimination. A bot controlled by a player counts once. (arena-defuse.js · alive)
- After the round ends, play goes on until the next round: you can move, shots still count and bots keep fighting.
  Bots stop only in the freeze, after the match ends, or while paused. (combat-logic.js · combatApply; arena-logic.js · arenaTick; lab.js · frozen)
- The round-end phase shows CS2's win panel with the MVP, plays the round-end music (or the MVP's anthem) and shows
  your damage report under the enemy portraits. The win panel lasts the whole round-end phase, until the next freeze (7 s; 22 s before a side swap) [GD];
  the damage report lasts until the next round goes live [CS2 flow: hudwinpanel.vts keeps the round's report for mp_round_restart_delay + mp_freezetime − 1 s].
  mp_win_panel_display_time 3 [WEB-depot] is not applied to rounds (see 11). (gd-round-panel.js · roundPanelHTML, roundDamageFor; gd-sounds.js · createRoundSounds; gd-hud.js)
- The next round starts 7 s after the round ends, or 22 s before a side swap (regulation's halftime and each overtime half). [WEB] (arena-defuse.js · nextRoundAt)
  The round clock counts down to it, with HALFTIME over it before a side swap. (gd-hud.js · timer)
  If a bomb that went off is still sending its blast wave out at that moment, the next round waits until the wave has passed
  its range: at most ≈ 1.1 s (Dust II). The countdown shown moves with it. [GD] (arena-defuse.js · nextRoundAt; gd-c4-blast.js · blastDoneAt)
- The start of an overtime block (no side swap) keeps the plain 7 s gap. [GD] (arena-defuse.js · halftimeNext)

### 1.5 Round start

- Every new round: doors close and are whole again (1.9.4: breakable doors' damage cleared), glass is restored, HP resets to 100 for everyone (survivors too),
  and grenades in flight, smokes, fires, dropped items, the damage tally and the buy log are cleared. (arena-defuse.js · newRound)
  Every item lying on the ground goes: guns, grenades, the Zeus, kits and the C4. CS2 does the same: its round restart (CleanUpMap)
  removes every weapon that has no owner [CS:GO SDK cs_gamerules CleanUpMap; WEB for CS2: no cvar keeps them, and both cleanup cvars are off].
- Anyone who died last round loses everything (gun, grenades, armor, kit)
  and restarts with the side's default pistol. (arena-defuse.js · newRound)
- Survivors keep their gear, with every gun refilled to a full magazine and reserve. (combat-logic.js · refillAll)
- Default pistol: Glock-18 for T. For CT, the loadout's starting pistol slot: USP-S by default, or P2000. (weapons-data.js · defaultPistol)
- The bomb goes to a random T. (arena-defuse.js · newRound)
- Everyone on a side gets their own spawn spot, in order, wrapping round if there are more players than spots. (arena-defuse.js · newRound spawnSlots)
- A player controlling a bot is released at the round start. (arena-defuse.js · releaseAll)
- There is no special pistol-round code. The first round of each half is a pistol round
  only because money resets and everyone has the side pistol. (arena-defuse.js · newRound)

### 1.6 Joining a round in progress

- Someone new to this round gets a side if they have none, and the start money if they have none. (arena-defuse.js · defuseTick)
- They spawn if the round is in freeze or warmup, or within the first 8 s of the round.
  The 8 s count from the freeze's start, so they matter only with a freeze under 8 s.
  Later joiners are down ("joined mid-round") until the next round. (arena-defuse.js · JOIN_GRACE_MS 8000)
- Someone already down this round stays down.
- Rejoining under the same name keeps your side, money and, in the same round, your state.
  The host neither respawns nor kills you again. This also holds across a map change. (arena-defuse.js · defuseTick r.here)

### 1.7 Halftime, overtime and match end

- Regulation is 2 × (win − 1) rounds: 24 by default. Halftime comes after round win − 1 (12). (arena-defuse.js · halftimeNext)
- At halftime: (arena-defuse.js · newRound)
  - T and CT swap; spectators stay spectators;
  - every wallet goes back to the start money;
  - all loadouts (survivors' guns and grenades too), armor and kits are cleared;
  - scores swap with the sides, so each team keeps its score;
  - both loss streaks go back to 1 (mp_starting_losses), so each side's first loss of the half pays $1,900 [WEB: CS2 gamemode_competitive.cfg, Valve's depot file via SteamDatabase/GameTracking-CS2];
  - bots lose their weapons.
- A side wins the match the moment its score reaches "rounds to win". (arena-defuse.js · end)
- At (win−1)–(win−1): (arena-defuse.js · end, newRound, OT_START_MONEY, otMoney)
  - sudden (short preset): nothing special. The next round decides the match. No money reset.
  - draw (casual): after exactly 2 × (win − 1) rounds with a tie, the match ends as a draw.
  - mr3 (default and competitive): overtime blocks of 6 rounds. [WEB: mp_overtime_maxrounds 6]
    - At each block start (after round 24, 30, 36…) every wallet is set to $10,000 [WEB: mp_overtime_startmoney 10000],
      or to the money cap if the host set one lower [GD]; loadouts, armor and kits are cleared,
      and both loss streaks go back to 1 [WEB: mp_starting_losses]. Sides do not swap here.
    - Sides swap after the 3rd round of each block (after round 27, 33…),
      again with $10,000 (or the lower cap), cleared gear and streaks back to 1. Scores swap with the sides.
    - A side wins block b on reaching win − 1 + 3(b − 1) + 4: 16 for block 1, 19 for block 2, and so on.
- After the deciding round, the next match starts 25 s later [WEB mp_match_restart_delay] on the host's chosen next map (or the same map)
  (a bomb blast still in progress then finishes first, as between rounds [GD]),
  as a full new match with start money. The round clock and the MATCH OVER banner count down to it. (arena-defuse.js · matchOverUntil, d.matchOver.nextAt; arena-logic.js · arenaTick) Sides are kept, including pending moves. Bots are rebalanced. (arena-logic.js · arenaTick, rematch)
- The last 40 rounds are kept with winner, reason and score. (arena-defuse.js · end d.history)

### 1.8 Pause, restart and clock jumps

- Pause (host only, Defuse only): every clock stops (freeze, buy, round, round-end gap, halftime, the match-end countdown, bomb, plant, defuse, lobby, grenades).
  This includes a bomb still ticking after the round has ended, and the 25 s match-over scoreboard: a pause there holds
  the next match by the paused time (d.matchOver.hold), so a bomb held by the pause can still go off before it. [GD]
  (arena-defuse.js · matchOverEnd)
  On resume every deadline moves later by the pause length. (arena-logic.js · arenaApply 'pause'; arena-nades.js · holdNades)
  While paused, the round clock (freeze, round, bomb, next round, next match) shows the time left at the pause and does not run down. (gd-hud.js · timer; arena-ui.js · defuseHud)
- While paused: hits, throws, plant and defuse are refused, bots stop, grenades in flight are held,
  and your movement is frozen. Buying and loadout changes still work. (arena-defuse.js · defuseApply; lab.js · frozen)
- Restart round (host only, not after the match is over): a new round without adding to the round count.
  Money, score and loss streaks stay. The gear of anyone who is down is cleared as at any round start. (arena-logic.js · 'restart-round', A.restarting)
- If the host's clock jumps ahead with nothing running (sleep, a stall over 3 s),
  every match timer moves forward by the gap, as if paused. No round ends or bomb blasts on waking,
  also for a bomb still ticking after the round has ended. (arena-logic.js · shiftClock)
- A request tied to a round or match that has already ended (buy, loadout, refund, plant, defuse, takeover, throw,
  drop, pickup, use, break, hit…) is refused: "That round has ended" / "That match has ended". (arena-logic.js · EPOCH_BOUND, epochError)

### 1.9 MVP, kill feed and stats

- Round MVP: the defuser for a defuse; the planter for an explosion.
  Both are credited to the bot if done in a controlled bot.
  Otherwise the winning side's player with the most enemy kills this round, ties to the most damage.
  No kills and no damage on the winning side means no MVP. [CS:GO CalculateEndOfRoundMVP] (arena-defuse.js · roundMvp)
- The MVP card says Ace Round (5 kills), 4k, 3k, planting or defusing. (gd-round-panel.js · mvpReason)
- On death a kill-feed line is added; the feed keeps the newest 6.
  Marks: wallbang and through-smoke are found by the host;
  no-scope (zoom guns only), in the air and blind (flash over 0.5) are reported by the shooter;
  distance in metres = u × 0.165. (combat-logic.js · hurt, combatApply `how`)
- Match stats per player: kills, assists, deaths, MVPs, headshot kills, damage to enemies.
  Warmup rounds do not count. A headshot kill must be a firearm kill on the head.
  Damage counts only up to the victim's remaining HP (the ADR rule). (arena-defuse.js · defuseHurt, matchStats)
- Scoreboard order: kills (high first), then deaths (low first). There is no CS2 score column. (arena-ui.js · sortK)
- Scoreboard status column (1.9.2 ITEM 17): each row's first cell, 24 px, before the ping [CS2: scoreboard.vxml STATUS · PING · … · NAME;
  scoreboard.vcss .sb-row__cell--status]. One picture: dead (CS2's icons/ui/elimination), carrying the bomb (icons/ui/bomb_c4) or holding a
  defuse kit (icons/equipment/defuser) [CS2: panorama/scripts/common/gamerules_constants dictPlayerStatusImage 1, 2, 7]. When more than one
  applies: dead, then the bomb, then the kit [GD: CS2's order is server code]. Who sees what is unchanged: the bomb only by the carrier's own
  team, the kit by everyone [GD]. It replaces the ☠ / 💣 / 🔧 marks after the name; without a CS2 icon import those marks stay in the cell.
  Deathmatch has the same first cell (dead only). (gd-equip-icons.js · STATUS_ICON, boardStatus; gd-round-panel.js · boardHTML status;
  arena-ui.js · stCell; tools/import-cs2-killfeed.mjs · STATUS_ICONS)
- Weapon and gear icons (1.9.2 ITEM 17): the buy menu and its Dropped Weapons strip, the Loadout screen, the kill feed, the death panel,
  the HUD's weapon list and the scoreboard all take CS2's panorama SVG icons (panorama/images/icons/equipment/<name>) from one table
  of GD id → CS2 name [CS2: weapons.vdata names without weapon_; the buy menu's gear: Kevlar & Helmet assaultsuit, Zeus x27 taser, kit defuser].
  Either CS2 import is enough (the kill-feed one or the buy-menu one): the lookup goes by CS2's file name.
  A Terrorist's stock knife is CS2's knife_t, a CT's knife [CS2: weapon_knife_t / weapon_knife]; a chosen knife its own icon
  (gd-knives.js · STAR_KNIVES icon); in the feed and the death panel the side is the killer's.
  The Loadout screen draws a stock item (no finish applied) with CS2's icon; an item with a finish keeps its finish picture
  [GD: the owner's choice — CS2's Loadout shows item renders]. An older import without knife_t or the _off icons shows CS2's knife / the gun's
  own icon; with no import at all every page keeps GD's own pictures (its renders and drawn shapes). Valve's files stay on the host's
  computer (tests/no-valve-data.mjs). (gd-equip-icons.js · EQUIP_ICON, equipIconName, equipIcon; arena-ui.js · kfGun, art;
  gd-hud.js · iconOf; gd-loadout-view.js · loPic; gd-death-panel.js; tools/import-cs2-killfeed.mjs · WEAPON_ICONS knife_t)
- The post-match report's MVP is GD's own formula:
  kills × 2 + assists + ADR / 25 + plants + defuses × 2 + flashed × 0.3. [GD] (gd-report.js · buildReport)
- No weapon counts its kills: StatTrak™ is removed in 1.9.4 at the owner's decision. [GD] (combat-logic.js · hurt)

---

## 2. Economy

Only Defuse has money, buying, rounds and score.
In Deathmatch and Practice everything is free (see section 9).
A refund in Deathmatch says "Nothing to refund in deathmatch". (arena-logic.js · arenaApply)

### 2.1 Wallet

- Start money is the rule value (default $800). It is given when a player first appears in a match
  (on a side or as a spectator), and at the first round of a half if they have none. (arena-defuse.js · startDefuse, newRound, assignTeam)
- Every gain and spend is clamped to $0 – cap (default $16,000; casual $10,000). (arena-defuse.js · gain)
- MR3 overtime sets every wallet to $10,000 [WEB: mp_overtime_startmoney], never above the match's cap [GD].
  (arena-defuse.js · newRound, OT_START_MONEY, otMoney)
- Bots' wallets follow the same rules. (arena-defuse.js · botBuy, gain)
- A side change keeps your money. (arena-logic.js · applyTeam)
- While you control a bot, everything you earn (kills, plant, defuse) goes to the bot's wallet,
  and you cannot buy, refund or sell ("No buying while you control a bot"). (arena-defuse.js · creditKey; arena-logic.js · arenaApply)

### 2.2 Round income

| Round result | Each winner gets |
|---|---|
| Elimination (either side) | $3,250 [WEB cash_team_elimination_bomb_map] |
| Time ran out, not planted (CT) | $3,250 [WEB cash_team_win_by_time_running_out_bomb] |
| Bomb exploded (T) | $3,500 [WEB cash_team_terrorist_win_bomb] |
| Bomb defused (CT) | $3,500 [WEB cash_team_win_by_defusing_bomb] |

All money values in this section were checked against CS2 gamemode_competitive.cfg, Valve's depot file via SteamDatabase/GameTracking-CS2 (2026-10-14) and the build's convar list (DumpSource2 convars.txt). The local install ships no cfg files. mp_startmoney 800, mp_maxmoney 16000 and mp_afterroundmoney 0 match. (arena-defuse.js · WIN, end)

- Loss bonus ladder: $1,400 → $1,900 → $2,400 → $2,900 → $3,400
  [WEB cash_team_loser_bonus 1400, cash_team_loser_bonus_consecutive_rounds 500, mp_consecutive_loss_max 4].
  Each loser is paid the step for the losing side's streak before this loss is added.
  Streaks start at 1 [WEB mp_starting_losses 1], so a side's first loss (the pistol round) pays $1,900,
  then $2,400, $2,900, and $3,400 for the 4th and later losses in a row. (arena-defuse.js · LOSS, STARTING_LOSSES, lossBonus, end)
- Streak counter: the loser's streak goes up 1, but never past 4 [WEB mp_consecutive_loss_max 4]; the winner's goes down 1 (never below 0).
  A win moves the ladder one step back; it does not reset it. So a win after five losses in a row makes the next loss pay $2,900, not $3,400.
  A side that wins the pistol round drops to 0, so its next loss pays $1,400.
  Streaks start at 1 each match and go back to 1 at halftime and at each overtime half. (arena-defuse.js · end, LOSS_MAX, startLoss)
- Plant bonus: when T loses a round in which the bomb was planted (that is, a defuse),
  every T gets +$600 on top of the loss bonus, alive or dead [WEB cash_team_planted_bomb_but_defused 600]. (arena-defuse.js · PLANT_LOSS_BONUS, end)
- No income for Ts who survive a time-out: if T loses on time without a plant, Ts still alive get $0.
  Only dead Ts get the loss bonus. The loss still counts for the streak.
  [CS:GO rule; HUD string CS2 "Team_Cash_Award_no_income"] (arena-defuse.js · noIncome)
- Spectators and unassigned players earn nothing at the round's end; only players on T or CT are paid. (arena-defuse.js · end)
- Personal awards, paid at once: planter +$300 when the plant completes; defuser +$300 when the defuse completes.
  [WEB cash_player_bomb_planted 300, cash_player_bomb_defused 300] (arena-defuse.js · defuseTick, PLANT_AWARD, DEFUSE_AWARD)
- The buy menu's "Next Round Minimum" = your money + your side's current loss step, capped (at a match's start: + $1,900).
  It is display only and ignores the time-out and plant-bonus rules. (gd-buymenu-view.js · nextRoundMin)

### 2.3 Kill rewards

- The killer of an enemy gets the weapon's kill award [CS2 weapons.vdata].
  HE, Molotov, Incendiary and Decoy kills are fixed at $300. The C4 pays $0 (it is "the world": no credit at all).
  A weapon with no entry pays $300 [WEB cash_player_killed_enemy_default 300, factor 1]. Rewards are the same in every preset.
  Every weapon's award was checked against the install's weapons.vdata m_nKillAward [CS2]: all match. (arena-defuse.js · defuseKill)

| Weapon class | Kill reward |
|---|---|
| Knife (any skin) | $1,500 |
| Zeus x27 | $100 |
| All pistols | $300 |
| MAC-10, MP9, MP7, MP5-SD, UMP-45, PP-Bizon | $600 |
| P90 | $300 |
| Nova, MAG-7, Sawed-Off | $900 |
| XM1014 | $600 |
| Rifles (Galil AR, FAMAS, AK-47, M4A4, M4A1-S, SG 553, AUG) | $300 |
| SSG 08, SCAR-20, G3SG1 | $300 |
| AWP | $100 |
| M249, Negev | $300 |
| HE, Molotov, Incendiary, Decoy | $300 (fixed) |
| Flashbang, Smoke (impact kill) | $300 |
| C4 | $0 |

- Team kill: −$300 (never below $0), only with friendly fire on [WEB cash_player_killed_teammate −300].
  With friendly fire off, teammates take no damage, so there are no team kills.
  A team kill adds no kill to the count. (arena-defuse.js · defuseKill; combat-logic.js · hurt)
- Suicide (your own grenade, a fall): no money change, no kill credit. (arena-defuse.js · defuseKill)
- Assists earn no money. (combat-logic.js · hurt)
- A kill made while controlling a bot is credited to the bot. (arena-defuse.js · creditKey)

### 2.4 Who can buy, where and when

- A purchase is refused with: (arena-defuse.js · buyError)
  - "Join a team first" — no side;
  - "Buy time is over" — no round, past buy time and not in freeze, or the round is over;
  - "You are dead";
  - "Buy only in your spawn" — outside your side's buy zone.
- Buy zone: (arena-maps.js · inBuyZone)
  - map-file (classic) maps: within 40.5 u (0.9 × 45 u, ≈ 263 HU) of any of your side's spawn points;
  - other maps: within 45 u (292.5 HU) of the centre of your side's spawn points;
  - a map with no spawns for that side counts as buy zone everywhere.
- B opens the buy menu only in buy time and in your spawn; it closes when buy time ends.
  The host checks again regardless. (arena-ui.js · buyBlock)

### 2.5 Prices and limits

| Item | Price | Limit / rule |
|---|---|---|
| Kevlar Vest | $650 | refused if your vest is at 100 ("Your vest is full"); otherwise sets the vest to 100 |
| Kevlar + Helmet | $1,000 | $350 as an upgrade when the vest is at 100 and you have no helmet; a damaged vest with a helmet pays the full $1,000; refused with vest 100 + helmet ("You have full armor") |
| Zeus x27 | $200 | one; either side |
| Defuse Kit | $400 | CT only; one |
| HE Grenade | $300 | 1 |
| Flashbang | $200 | 2 |
| Smoke Grenade | $300 | 1 |
| Decoy Grenade | $50 | 1 |
| Molotov | $400 | T only; one fire grenade in total |
| Incendiary Grenade | $500 | CT only; one fire grenade in total |
| Grenades in total | — | 4 |
| Night Vision Goggles | $3,500 | Night Defuse only; either side; one pair (rule 2.10) |

(weapons-data.js · ARMOR, ZEUS, NADE_MAX, FLASH_MAX, nadeRefusal; arena-defuse.js · PRICE; gd-night.js · NV_PRICE)

Gun prices [CS2 weapons.vdata] (weapons-data.js · CS2 `pr`):

| Gun | Side | Price | | Gun | Side | Price |
|---|---|---|---|---|---|---|
| Glock-18 | T | $200 | | MP5-SD | both | $1,400 |
| USP-S | CT | $200 | | P90 | both | $2,350 |
| P2000 | CT | $200 | | Nova | both | $1,050 |
| P250 | both | $300 | | XM1014 | both | $2,000 |
| Dual Berettas | both | $300 | | MAG-7 | CT | $1,300 |
| Five-SeveN | CT | $500 | | Sawed-Off | T | $1,100 |
| Tec-9 | T | $500 | | Galil AR | T | $1,800 |
| CZ75-Auto | both | $500 | | FAMAS | CT | $1,950 |
| R8 Revolver | both | $600 | | AK-47 | T | $2,700 |
| Desert Eagle | both | $700 | | M4A4 | CT | $2,900 |
| MAC-10 | T | $1,050 | | M4A1-S | CT | $2,900 |
| MP9 | CT | $1,250 | | SG 553 | T | $3,000 |
| UMP-45 | both | $1,200 | | AUG | CT | $3,300 |
| PP-Bizon | both | $1,300 | | SSG 08 | both | $1,700 |
| MP7 | both | $1,400 | | AWP | both | $4,750 |
| M249 | both | $5,200 | | SCAR-20 | CT | $5,000 |
| Negev | both | $1,700 | | G3SG1 | T | $5,000 |

- You carry one primary and one pistol. A gun of the other side is refused ("… is a Terrorist / Counter-Terrorist weapon"). (weapons-data.js · slotRefusal)
- A gun purchase is all or nothing: the total is checked before anything is charged ("Not enough money ($N)"). (arena-logic.js · arenaApply 'loadout')
- A bought gun replaces the gun in that slot. The old one is tossed from your hands like a G drop,
  keeping its ammo and owner. A new gun comes with full ammo and is owned by the buyer. (arena-logic.js · dropFrom, setOwner)
- Armor cannot be topped up: there is no repair price and no money back for armor you own.
- Only your side's fire grenade can be bought (T Molotov, CT Incendiary). (weapons-data.js · nadeSideRefusal)

### 2.6 Loadout

- CS2-style loadout per side: a starting pistol slot (s0), 4 pistol slots (s1–s4),
  5 mid-tier slots (m0–m4: SMGs, shotguns, machine guns) and 5 rifle slots (r0–r4: rifles and snipers).
  Each gun at most once per side; equipping a gun held by another slot swaps them. [CS2] (weapons-data.js · LOADOUT_GROUPS, withSlot)
- The CT s0 slot is USP-S or P2000; the T s0 is always the Glock-18. (weapons-data.js · slotChoices)
- In Defuse you can buy only the 15 guns in your saved loadout ("X is not in your loadout").
  A player who never sent a loadout (bots, scripts) may buy any gun of their side. Deathmatch sells everything. (weapons-data.js · slotRefusal)
- Default loadouts: (weapons-data.js · LOADOUT_DEFAULT)
  - CT: USP-S [GD; CS2's file default is P2000], Dual Berettas, P250, Five-SeveN, Desert Eagle,
    Nova, XM1014, MP5-SD, P90, MP9, FAMAS, M4A1-S, SSG 08, AUG, AWP.
  - T: Glock-18, Dual Berettas, P250, Tec-9, Desert Eagle,
    Nova, XM1014, MP5-SD, P90, MAC-10, Galil AR, AK-47, SSG 08, SG 553, AWP.
  - So M249, Negev, MAG-7, Sawed-Off, UMP-45, PP-Bizon, MP7, CZ75-Auto, R8, P2000, SCAR-20, G3SG1 and M4A4
    need a loadout change before they can be bought.

### 2.6a Skins (finishes)

- Every gun and the Zeus x27 take a finish, kept per player per weapon; one knife finish is worn by whichever knife you carry.
  Grenades, the C4 and the defuse kit take none. [CS2: items_game.txt weapon_taser_prefab is paintable and nameable (and StatTrak and sticker-capable: GD has neither, below);
  grenades are not paintable] (skins.js · skinKeyOf, SKIN_SLOTS, skinKindOf)
- The finishes are CS2's own paint kits, imported from this computer's CS2 install (items_game.txt, the paint materials, the econ icons):
  per gun the 12 best known (rarest first; the Zeus has 6: Olympus, Dragon Snore, Charged Up, Tosai, Electric Blue, Swamp DDPAT) and every
  knife family CS2 makes for each star knife — at least 5 for every gun and every star knife. Without the import every weapon offers GD's 14
  built-in finishes. Valve's pictures stay on the computer (user-assets/skins), never in GD. [CS2] (tools/import-cs2-skins.mjs; tools/cs2-skins/models.mjs · GUNS)
- Wear float 0–1, kept inside the kit's own wear range: Factory New (FN) below 0.07, Minimal Wear (MW) below 0.15, Field-Tested (FT) below 0.38,
  Well-Worn (WW) below 0.45, Battle-Scarred (BS) up to 1. The paint wears off where the kit's wear rank is under the float. [CS2]
  (skins.js · wearName, wearShort, cleanSkinNote; gd-skin-prefs.js · WEAR_CONDITIONS)
- Pattern seed 1–1000 (it moves and turns the built-in finishes' pattern) and a name tag (20 characters). [CS2] (skins.js · cleanSkinNote)
- Stickers and StatTrak™ are removed in 1.9.4 at the owner's decision: no weapon takes a sticker or a StatTrak™ counter, none is drawn
  (your gun, other players', dropped guns, the inspect, spectating), counted or sent. A pick, a saved loadout or an older page's message that
  still carries stickers or StatTrak™ is taken without them, never refused; a page also drops any a host on an earlier build sends. [GD]
  (skins.js · cleanSkinNote, plainSkin; gd-skin-prefs.js · loadMySkins; multiplayer.js · mergeSkins)
- A gun or Zeus shows its OWNER's finish (the player who bought it), whoever holds it: in first person, in the inspect (with its name tag), in other players' hands, on the ground after a drop or a death, and in the loadout preview. A bot's own guns show none.
  [CS2] (skins.js · skinFor, setOwner, gunSlot; arena-logic.js · takeZeus, drop 'zeus', death drops)
- The host checks every pick (unknown finish, out-of-range numbers, a CS2 finish it has not imported → its built-in look) and sends everyone's
  finishes in the room's own 'skins' message; a pick made in a live round applies from the next freeze. Each page loads a CS2 finish's pictures
  at a quiet moment (freeze, buy time, warmup, a menu open, dead in Deathmatch); in the fight your own gun, knife and gloves load at once, and
  another player's gun, a dropped gun and another player's CS2 gloves on screen load slowly (one set of pictures every 1.5 s, one picture to the
  graphics card every 0.25 s), drawn meanwhile in the gun's own look or the agent's own gloves; what nobody shows waits for a quiet moment
  (Low / Medium / High: the same pictures; no per-frame cost). (arena-logic.js · 'skin'; lan/room.mjs · skins; skin-sync.js · wanted, skinFight;
  skin-textures.js · TRICKLE_FETCH, TRICKLE_UP; glove-assets.js · gloveLook)
  1.9.4: every CS2 gun finish any player has picked is also loaded ahead on every page as a 128-pixel preview, in the fight too (the same
  slow trickle, the latest picked first; ≈ 0.17 MB of graphics memory a finish). A gun someone buys then wears its finish from the first
  frame it is drawn (the preview until its own 512 pictures are in, read from the browser's cache), not the plain gun first — before, a
  guest saw the host's newly bought AK, Galil, Tec-9 plain for 0.3–1.9 s. [GD] (skin-sync.js · wantedAhead; skin-textures.js · 'pv',
  readyAlt; skin-render.js · bindTex)
  Checked in 1.9.4 in the fight (a LAN guest alive, no menu, nothing forced; his page looks at the gun every frame): all 35 guns in
  Deathmatch on Low and on Medium, and 8 guns in a live Dust II round on Medium (AK, Galil, Tec-9, Sawed-Off, G3SG1, MAG-7, AUG, Zeus)
  and on Low (the SCAR-20 for the Galil): the host's gun wears its CS2 finish from its first frame, 0 plain or stand-in frames; dropped, at once (≤ 4 ms); the
  host's CS2 gloves on her agent; with nothing to load, the loaders don't wake (0 timers, 0 frame callbacks in 5 s). A finish picked in
  the fight reaches the others' pages as a preview within ~1.6 s (18 picks at once: 25–29 s, the latest first): a gun bought before its
  preview is in still shows plain until it is. [GD] (tests/browser/gd-skins-all-guns-lan-e2e.mjs)

### 2.7 Refunds ("sell back")

- Allowed only while you may buy: buy time, in your spawn, alive. (arena-logic.js · arenaApply 'refund')
- Only items bought this round can be refunded, for their full price. Items from earlier rounds can never be sold.
- With no item named, the last purchase is refunded (Backspace). "Refund All" repeats it.
- Per item:
  - Gun: you must still have it, with a full magazine and full reserve ("Already used").
    If the gun it replaced is still on the ground (or was never dropped), that gun comes back with its ammo and owner.
  - Grenade: still carried ("Already thrown").
  - Armor: vest still at 100 ("Already damaged"); your armor goes back to what it was.
  - Kit: still carried.
  - Zeus: still held and never fired ("Already used").

### 2.8 Quick buys (client features; each item still goes through the host's checks)

- Re-Buy (R / F4): buys again the list from the last round you bought anything, minus refunds.
  A fire grenade becomes your current side's. (arena-ui.js · quickBuy, trackBuys)
- Full/Auto buy (F / F3): Kevlar + Helmet, your loadout's r1 rifle (or whichever of M4A1-S / M4A4 / AK-47 it holds),
  a kit on CT, a smoke and a flash. (arena-ui.js · fullBuy)
- Anything you own or cannot afford is skipped. A quick buy stops at the first buy-time or spawn refusal.
- Skins picked during a live round apply from the next freeze. No economic effect. (arena-logic.js · 'skin')

### 2.9 Bot economy

- A bot buys at the round start only if it holds its side's default pistol (it died, or it is round 1).
  A bot that survived keeps its gun and buys nothing. (arena-defuse.js · botBuy)
- It takes the first gun in its template that its side may use and it can afford,
  keeping $650 back (for a vest) when the gun costs $2,000 or more. [GD reserve] (arena-defuse.js · botBuy)
- Templates [CS2 botprofile.db]:
  - Rifle: M4A4, AK-47, FAMAS, Galil AR, MP7
  - Punch: AUG, SG 553, FAMAS, Galil AR, MP7
  - Sniper: AWP, SCAR-20, G3SG1, SSG 08, FAMAS, Galil AR, MP7
  - Power: M249, XM1014, Nova, FAMAS, Galil AR, MP7
  - Shotgun: XM1014, Nova, FAMAS, Galil AR, MP7
  - Spray: P90, MP9, MAC-10, MP7
- Template by bot number, cycling: rifle, rifle, punch, rifle, sniper, rifle, spray, rifle, power, rifle, shotgun. [GD]
- If nothing fits: AK-47 / M4A4 at $3,100+, Galil AR / FAMAS at $2,050+, MAC-10 / MP9 at $1,250+, else nothing.
- Bots never buy armor or grenades, and ignore loadout slots (they can buy an M249 or SCAR-20). (arena-defuse.js · botBuy)
- A CT bot without a kit buys one ($400) in about half its rounds, if it still has $400 after its gun.
  The choice is seeded per bot and round. [CS:GO buyDefuseKitChance 50%, from memory] (arena-defuse.js · botKit)

### 2.10 Night vision goggles

[GD 1.9.8; CS2 has none. CS 1.6 sold them for $1,250.] (gd-night.js · NV_PRICE; arena-defuse.js · 'buy-nv', newRound; arena-ui.js · nightGear)

- Price $3,500. Either side may buy them; one pair per player ("You have night vision goggles").
- Sold only in a Night Defuse match: they appear in the buy menu's Gear (equipment) column only then. In a day match they
  are hidden and the host refuses the purchase ("Night vision goggles are sold in Night Defuse only").
- The usual buy checks apply: buy time, your buy zone, alive. The purchase is all or nothing: without $3,500 nothing is charged.
- They can be refunded for the full price during the same buy time (rule 2.7).
- Re-Buy buys them again (they count as gear). Full/Auto buy never buys them.
- Kept like armor: a survivor keeps them into the next round. Death, halftime, each overtime block and a side change remove them.
- They are never dropped: not on death and not with G. Nothing about them lies on the ground.
- Bots never buy them.
- V switches them on and off while you own them. What they do is on your own screen only: a green amplified-light picture
  (brighter, green, film grain, a light vignette; one extra drawing pass, skipped while they are off, so no cost on any preset).
  Flashbang flashes and muzzle flashes bloom harder through them; how long a flashbang blinds you does not change.
- The switch plays an on / off sound for the wearer only. Nobody else hears it.
- Radar (rule 10, 1.9.7): at night an enemy shows on your radar only while your flashlight beam or your goggles (switched on)
  reveal them. (gd-radar-spot.js · nightShows)

---

## 3. Movement

Your movement runs only on your own computer (client-authoritative).
The host never simulates it; it only gates speed and applies fall damage (3.13).
Bots use a much simpler mover on the host (3.16).

### 3.1 Clock and input

- Movement runs in fixed ticks of 1/128 s at any frame rate. [GD rate; CS2 servers run 64 Hz with sub-tick] (arena-move.js · MOVE_HZ)
  Measured against CS2's 64 Hz ticks split at each key's moment, GD's ticks give the same times within one CS2 tick
  and the same stop distances within 2 % (every weapon in 3.2). (tests/gd-move-measure.mjs)
- At most 8 ticks (62.5 ms) run per frame. A longer stall is dropped, not caught up,
  so below ~16 fps game time runs slower than real time. (arena-move.js · MAX_TICKS)
- Sub-tick keys [CS2 behaviour]: each W/A/S/D/walk/duck change carries its own timestamp
  and counts from the first tick at or after it. Up to 32 changes queue.
  Sub-tick input is off during the freeze and auto-walk. (arena-move.js · pressKeys, KEYQ)
- Jump presses are stamped too and count on the first tick at or after the press.
  You jump only if that tick starts on the ground. A press in the air is used up: jumps are never buffered. Up to 8 presses queue. (arena-move.js · pressJump)
- Only a fresh press jumps; holding jump never jumps again. [CS2 sv_autobunnyhopping 0] (arena-move.js · moveStep)
- The mouse wheel is bound to jump by default. (input.js)
- The wish direction is normalised: diagonal is never faster than straight. (arena-move.js · moveStep)
- A key waits at most about one tick + 4 ms for its tick. (arena-move.js · moveTicks)
- Look pitch is limited to ±89°. The host also clamps relayed pitch to ±89°. [CS2, from memory] (arena-move.js · PITCH_GD; lan/room.mjs)

### 3.2 Speed

- Run speed = the weapon in hand's max speed [CS2 m_flMaxSpeed]. Per-weapon values are in the Weapons tables (5.3).
  Unknown ids use a class table (knife 250, pistol 240, Deagle 230, SMG 235, shotgun 220, AK 215, M4 225, sniper 200, LMG 195), then 250. (arena-move.js · maxSpeed, MAX_SPEED)
- Knife, C4: 250 HU/s. Any grenade: 245 HU/s. (weapons-data.js · KNIVES, C4, GRENADES)
- Walk (Shift) = 0.52 × max speed. [CS2] (arena-move.js · MOVE.walk)
- Crouch = 0.34 × max speed, blended by how far down you are: factor = 1 − 0.66 × duck (0–1).
  In the air, crouching does not scale speed. [CS2] (arena-move.js · MOVE.duck)
- Walking while crouched uses the slower factor, min(0.52, crouch factor); they do not stack. (arena-move.js · moveStep)
- Scoped speed: AUG 150, SG 553 150, AWP 100, SSG 08 230, SCAR-20 120, G3SG1 120 HU/s. [CS2 m_flMaxSpeed second value] (arena-move.js · SCOPED)
- R8 Revolver: 220 HU/s instead of 180 from a fanned (right-click) shot until a primary shot or a switch,
  because its "alt mode" counts as scoped. (arena-move.js · maxSpeed; weapons.js · altMode)
- Negev: × 0.5 (150 → 75 HU/s) while the trigger is held and it is firing
  (last shot within one cycle + 50 ms). All other guns × 1. [CS2 m_flAttackMovespeedFactor; duration GD] (arena-move.js · moveStep)
- Typical results with no obstacles, on the game's clock with sub-tick keys (each the mean over the key's moment in its tick):

| Weapon (max HU/s) | 0 → 95 % | Let go: stop time / distance | Counter-strafe to 34 % / to 0 |
|---|---|---|---|
| Knife (250) | 0.44 s | 0.40 s / 36.9 HU | 0.07 s / 0.12 s |
| USP-S (240) | 0.44 s | 0.39 s / 35.1 HU | 0.07 s / 0.12 s |
| AK-47 (215) | 0.45 s | 0.38 s / 30.7 HU | 0.07 s / 0.12 s |
| AWP (200) | 0.45 s | 0.36 s / 28.0 HU | 0.07 s / 0.11 s |
| AWP scoped (100) | 0.73 s | 0.23 s / 10.3 HU | 0.06 s / 0.09 s |

  CS2's rules stepped at 64 Hz give the same within a tick and 2 %. Before 1.9.2 a gun reached 95 % sooner than the knife
  (AK 0.29 s, AWP 0.25 s, scoped AWP 0.09 s), so guns felt quicker than in CS2 (see 3.3). (tests/gd-move-measure.mjs --table)

### 3.3 Ground physics

- Friction: each tick speed drops by max(speed, 80) × 5.2 × dt, never below 0. [CS2 sv_stopspeed 80, sv_friction 5.2] (arena-move.js · MOVE.friction)
- Acceleration: add = min(5.5 × dt × max(250, wish speed) × min(1, weapon max / 250), wish speed − speed along the wish).
  The weapon max is the run speed of the weapon in hand (scoped, or the R8's fan mode, when in force).
  So every weapon takes the same ≈ 0.44 s to reach 95 % of its own max, and a crouch-walk or walk starts as fast as a run with the same weapon.
  [CS2 sv_accelerate 5.5, sv_accelerate_use_weapon_speed 1 [WEB] (the build's convar list: the weapon in hand affects acceleration); the formula's form is GD's reading] (arena-move.js · accelScaleOf, accelerate)
- A ground speed under 1 HU/s snaps to 0, so a "standing" throw carries none of the walk. [CS:GO] (arena-move.js · STOP_SNAP)
- Tick order on the ground: friction → landing-stamina slow-down → acceleration → stop snap. (arena-move.js · moveStep)
- While planting on a site or defusing: velocity set to 0 at once, no moving or jumping. The look stays free. (lab.js · frozen)
- Planting forces a crouch for the whole plant. [CS2 planting_crouch] (gd-bomb-rules.js · plantDuck)

### 3.4 Jumping, air and gravity

- Gravity 800 HU/s². The vertical motion is an exact parabola, so jump height does not depend on tick rate. [CS2 sv_gravity] (arena-move.js · MOVE.gravity)
- Jump impulse = 301.993 HU/s × (100 − stamina) / 100. [CS2 sv_jump_impulse] (arena-move.js · MOVE.jump)
- A plain jump from zero stamina lifts the feet 57.0 HU, lasts ≈ 0.76 s and lands at ≈ 304 HU/s. (arena-move.js)
- Crouch-jump: ducking in the air is instant and tucks the feet up 9 HU, so the feet clear ≈ 66 HU instead of ≈ 57. [GD approximation] (arena-move.js · MOVE.lift)
- Air acceleration 12, with the wish speed capped at 30 HU/s toward the gain:
  add = min(12 × dt × wish speed, min(wish speed, 30) − speed along the wish).
  Walk applies in the air, crouch does not. Air strafing works. [CS2 sv_airaccelerate 12, sv_air_max_wishspeed 30] (arena-move.js · accelerate)
- No friction in the air. (arena-move.js · moveStep)
- No bunny hopping: on take-off, horizontal speed is trimmed to 1.1 × the weapon's max speed
  (scoped max when scoped; walk and crouch ignored). Knife: 275 HU/s. [CS:GO rule] (arena-move.js · MOVE.bhop)
- Stamina [CS2 cvars, used as CS:GO used them]: a jump adds 0.08 × take-off speed (≈ 24);
  a landing adds 0.05 × landing speed (≈ 15 off a flat jump). Cap 80, drains 60 per second. (arena-move.js · STAMINA)
- Landing slow-down: on the ground, horizontal speed × ((100 − stamina)/100)^(dt × 70) per tick. [CS:GO]
  A running knife jump lands down to ≈ 137 HU/s and is back to 250 in ≈ 0.5 s. A step down is never a landing. (arena-move.js · STAMINA.ref)
- A jump right after landing reaches ≈ 41 HU instead of 57, so jump spam misses a box a plain jump reaches. (arena-move.js)
- Hitting a ceiling (a map box or a player's feet above you) while rising sets vertical speed to 0. (arena-move.js · ceilingIn, headIn)
- A ceiling already inside your head blocks a jump, so you cannot jump through a low roof onto it. (arena-move.js · ceilingIn)
- In a hull zone (3.5) the real lines over your hull are a ceiling too: a vent's roof stops a jump there (feet ≈ 14 HU up under an 86 HU roof). (arena-move.js · hullUp)
- Jump-throw timing is in Grenades (6.5).

### 3.5 Crouching and heights

- Hull: 32 HU wide (half-width 16), 72 HU tall standing, 54 HU crouched. [CS2] (arena-move.js · MOVE.height, duckHeight, hull)
- Against the map your body radius is 1.3 u (≈ 8.45 HU), not 16 HU, because GD's map collision is in 16 HU columns.
  A map may override it. Other players use the full 16 HU hull. [GD] (arena-move.js · MOVE.radius)
- Hull zones (CS2 map files): in the vents (every floor whose place name contains "vent", e.g. Nuke's A–B vents and the drop shaft from A)
  and in doorways and narrow ways (axis-aligned walls on both sides 56–96 HU apart at waist height, 19–53 HU over the floor),
  your body is also CS2's full hull (16 HU half-width) against the map's real player collision, sampled as vertical lines every 8 HU
  (each line's solid counts 4 HU to each side). So you stop 16 HU from a vent's wall (±4), as in CS2, not 8.45 HU.
  A zone runs from 24 HU under its floor to 72 HU over it (vents: to the ceiling, for the shaft drop). Gaps under 56 HU by the lines keep the columns' body.
  So does a floor in a cell beside such a gap's cell (a door's mouth: the hull's sampled lines closed 32–40 HU door mouths CS2's hull walks). [GD, 1.9.5] (bsp-map.js · HULL_SCOPE.mouth)
  [CS2 hull; zones GD] (bsp-map.js · hullZonesOf, HULL_TIGHT, HULL_MIN; arena-maps.js · hullOf; arena-move.js · blocked)
- Why only in zones, not everywhere (measured in 1.9.2 on the eight imported CS2 maps, tests/gd-hull-scope.mjs --all): the cost fits.
  The hull everywhere ('wide': 93–99 % of floors) adds at most 1.9 µs a tick per player (zones: at most 0.4 µs; 4.3–9.8 µs base),
  119k–171k sampled lines (2.8–6.7 MB, zones 0.1–0.7 MB) and a map build from no change to +0.6 s. It is turned down for behaviour: with it,
  the 8 HU sampling (each wall up to 4 HU off) closes places where CS2's hull fits. Nuke's secret vent mouth can no longer be jumped
  into from 16 HU out (gd-nuke-vents N5 37/39), Nuke's ladder #3 at 234,-848 has no side to climb from (gd-cs2-passages),
  Inferno's wooden door stops a walk (gd-map-entries), and Dust II gets 2 edge snags at Hammer -2008/-1960,-936 (gd-map-sweep). On every floor ('every', narrow gaps too) the results are the same. On the plus side the
  wall stand-off would be closer to CS2's 16 HU (p90 16.4–19.5 HU against 19.4–29.6 HU). An exact hull trace is not possible from the map
  file: its triangle mesh (the grenades' collision) has no player clips; only the sampled lines have them. [GD, measured]
  (bsp-map.js · HULL_SCOPE; tests/gd-hull-scope.mjs --run <zones|wide|every> <test> to re-run any test with it)
- In a hull zone a body already in the lines (put there by a spawn, the network or a drop) is never moved standing still,
  never moved deeper, and while you press a key it is eased out up to 0.25 HU a tick (32 HU/s), never back against your keys.
  Where no such step helps (a pocket narrower than the hull every way), the hull lets go for that tick and the columns alone hold you, so nobody is trapped. [GD] (arena-move.js · moveStep, HULL_EASE)
- In a hull zone you stand up only if a 72 HU hull fits the lines too (CS2's unduck trace). (arena-move.js · roomToStand)
- Duck speed: fully down or up in 1/8 s at full duck speed (8 per second).
  The rate is fixed when the key changes, at max(1.5, duck speed then). A fresh crouch is down in 0.125 s. [CS:GO; base timing GD] (arena-move.js · DUCK)
- The hull becomes 54 only once fully down. Standing up returns to 72 at once if there is room. (arena-move.js · moveStep)
- Crouch spam [CS:GO SDK]: every press and every release takes 2 off duck speed (floor 0).
  Below 1.5 ducking is off and the key counts as released, so spamming stands you up.
  Duck speed recovers 3 per second up to 8, or 9 per second when fully up/down and more than 64 HU from where it was last full.
  From full: press 1 at rate 8, release at 6, press 2 at 4, release at 2; press 3 leaves 0 and does not duck; back to 1.5 takes 0.5 s. (arena-move.js · DUCK.spam)
- While defusing, duck and stand-up rate × 0.4. [CS:GO SDK] (arena-move.js · DUCK.defuse)
- In the air, un-ducking drops the feet back 9 HU if there is room, else stands in place if there is room. (arena-move.js · moveStep)
- You stand only with room for a 72 HU hull (map and players). Under a low ceiling you stay down. (arena-move.js · roomToStand)
- Crouch boost: standing up lifts anyone on your head (up to 4 deep) if the map gives them room; otherwise you stay crouched. [CS2 behaviour] (arena-move.js · liftRoom)
- Crouch is hold by default (C or Ctrl), or toggle in settings. Holding crouch through a respawn still crouches. (lab.js · crouched)
- Eye height over the feet: standing 64.0626 HU [CS2, measured with getpos], crouched 46.045 HU [CS:GO VEC_DUCK_VIEW; checked in 1.9.2 ITEM 23:
  not in the CS2 install (no vdata or cvar holds it, the binaries are not in it); CS2's measured standing 64.0626 is CS:GO's VEC_VIEW exactly, so the crouched one is kept],
  linear in between. The host's shot origin uses the same values. (arena-move.js · EYE_GD, eyeAt; weapons-data.js · EYE)
- The host clamps a pose's eye-over-feet to 3–15 u (≈ 19.5–97.5 HU). (lan/room.mjs)

### 3.6 Steps, ground and edges

- Step height 18 HU. On the ground any top within 18 HU above the feet is walked onto (exactly 18 counts). [CS2] (arena-move.js · MOVE.step)
- In the air you step only onto a top at or under the feet, or within one step of the highest top under you,
  so a ledge is reached in the air only once your feet are over it. A step-up in the air also needs head room. [Source rule] (arena-move.js · STEP_TOP, blocked)
- A floor that drops by ≤ 18 HU snaps you down onto it (walking down stairs). A bigger drop leaves you in the air. (arena-move.js · moveStep)
- You rest on the highest top your 16 HU half-width hull overlaps, so you never sink into a dip narrower than the hull. [Source rule] (arena-move.js · groundAt)
- In a hull zone (3.5) your hull also stands on the real lines under any part of it that have crouching room over them (a vent's lip under its front edge, the next stair),
  never on a gap in a railing's lattice. In the air you land only on a top you came down past. [Source rule] (arena-maps.js · hullOf.ground; arena-move.js · groundBy)
- In a hull zone, going down stairs under a roof that comes down with them, you are never held up on the step behind with your head in the roof:
  a move whose hull hits the lines at your feet is taken when the floor there is up to 18 HU lower and the hull fits over it (Source's StayOnGround). [Source rule] (arena-move.js · hullDown)
- Map columns at a wall's groove: a stretch of a wall column whose solid sides belong to no single face (a groove of a few HU the column was merged across)
  takes the trim of the neighbouring stretch it lies in, so it no longer stands 8 HU out from the wall as a shin-high ledge.
  Nuke's east vent had one (a 3.5 HU groove at −596…−592.5): you stepped onto it and wedged your head in the vent's roof. [GD] (bsp-map.js · trimOf, PAIR)
- A ceiling exactly 72 HU above the feet is touched, not entered: you can stand under it. (arena-move.js · blocked)
- The arena's bounds are solid walls. (arena-move.js · blocked)

### 3.7 Walls

- Movement is solved one axis at a time (x, then z). An axis-aligned wall removes the blocked part and you slide. You never slide round a wall's end. (arena-move.js · moveStep)
- Corner nudge: a small corner shifts you sideways by the least of 0.12, 0.25 or 0.45 u (max ≈ 2.9 HU) instead of stopping you.
  The shift is paid back from later moves, so hugging a zig-zag wall is never faster. [GD] (arena-move.js · CORNER)
- 45° staircase walls (16 HU columns in steps) act as a smooth 45° plane; you glide along without bumping. (arena-move.js · stairSide, STAIR)
- Walls at any angle: the map's real wall triangle is used where there is one; otherwise a plane fitted through ≥ 3 column corners. You slide along it.
  Accepted planes: 5° (ground) or 10° (air) to 85° off the blocked axis; a mesh wall must agree with the columns within 20°;
  faces within 3° of the grid count as flat. Door jambs, inner corners, pillars and doorways get no plane, so you stop in corners. (arena-move.js · meshWall, wallPlane, PL)
- Running into a wall at under ~17.6° from square stops you; at steeper angles you slide. [GD, derived] (arena-move.js · wallPlane)
- In a hull zone (3.5), a move blocked only by the real lines is a flat wall on that axis: you slide along it, with the corner nudge, never along the columns' staircase planes. (arena-move.js · hullOnly)
- Doors CS2 leaves standing open on the slant (Dust II's long doors and mid doors: each leaf a wooden slab inside a 9.4 HU player clip, at ≈ 30–40°)
  block only where their clip is. You walk between the two leaves where CS2's 32 HU hull walks (at long doors a gap ≈ 43 HU wide for the hull's centre). [CS2: the map's own collision]
  The importer's thin-wall rule makes a slanted face with nothing solid behind it a whole 16 HU column (for one-face shells). Before 1.9.4 it looked
  10 HU behind the face, so a slab 6–10 HU thick got the whole column too, which closed both doorways. From 1.9.4 it looks 6 HU behind
  (slant-rule.mjs THIN_BACK): the stretches only the old rule made come out of each players' line (a half column kept beside a lone solid line),
  so slabs 6–10 HU thick keep only their real collision. One-face shells and slabs under 6 HU keep the whole column, so nothing becomes walk-through.
  - Map files imported from 1.9.4 on are built this way and say so in their header (thinBack 6). [GD] (tools/maps/import-cs2-map.mjs · grid, tools/maps/slant-rule.mjs)
  - Map files imported before 1.9.4 (no thinBack) get the same stretches taken out when the map loads, from a table made from CS2's collision
    (tools/maps/slant-fix.mjs). The table is used only for the exact file it was made from (its grid and stretch count). Any other old file
    is loaded as it is, with a console warning to re-import it. The importer and the table find the stretches from the same soup in one
    place (slant-rule.mjs · slantTable). A fresh import of all eight maps against the old files with the table, every players' and bullets'
    line compared: 0 differences. [GD] (cs2-map.js · slantFix, cs-maps/cs2-slant-fix.js)
  - Next to a breakable (its box, header entities func_breakable, 32 HU round it) the lines stay as the old rule made them. The importer
    clears the static solid inside a breakable's box, CS2's player clip in front of a window too (Anubis' palace windows). The old rule's
    column one line further out is then what keeps a body out of a broken window's frame, as in 1.9.3 (CS2: the clip). The importer and
    the load-time table leave out the same stretches. [GD] (cs2-map.js · slantOffBreaks, breakBoxes)
  - Players only. Bullets have no thin columns, and grenades and smoke use CS2's own triangles, so neither changes. [GD]
- Walls of one-face sheets (CS2's player clips round furniture and along walls, on the slant to the grid) stand where CS2 has them, to within 8 HU.
  What 1.9.4 left of the thin-wall rule made such a sheet solid on all four lines of every 16 HU column it crosses: it stood up to a whole
  column proud. Inferno has 27 000 such lines: the door of its balcony room (55 HU wide in CS2) was 32–40 and shut. From 1.9.5
  (slant-rule.mjs THIN_RULE 2) a sheet is solid on the lines whose own 8 HU cell it passes through, and a column that leaves with one solid
  line keeps one more beside it (a half column), so no sheet is anywhere open. [GD; CS2: the map's own collision]
  - Map files imported from 1.9.5 on are built this way (header thinRule 2). Files imported before get the same stretches taken out when
    the map loads (cs-maps/cs2-sheet-fix.js, made by tools/maps/sheet-fix.mjs), only for the exact file the table was made from: the
    app's pre-1.9.4 file, or a 1.9.4 import. Any other file is left as it is, with a console warning to re-import it. Inferno and Nuke
    imported fresh against the app's files with both tables, every players' line compared: 0 differences. Beside a breakable nothing
    is taken out, as above. Players only. [GD] (slant-rule.mjs · sheetTable, packLines; cs2-map.js · sheetLines, slantFix)
  - On all eight CS2 maps: no new standing spot inside CS2's collision, and no slab walked through where CS2's triangles block it. [GD]
- Players never give a wall plane: a player blocks as a flat box. (arena-move.js · planeHit)
- Known limit: sliding is still a little off on walls 10–15° off the map grid. (UPDATE-1.9.0.md)

### 3.8 Players: collision and boosting

- Living players and bots are solid. Bodies touch when their centres are closer than 32 HU on x or on z (a square, not a circle).
  The dead never block. Teammates block like enemies. [CS2 hull] (arena-move.js · hullsFor, blockedBy)
- A hull blocks only between your step height and your top: a body under your feet, or one standing on you, does not block. (arena-move.js · solidTo)
- You can stand on heads. A supporter who stands up lifts you; one who crouches lowers you.
  A moving supporter does not carry you sideways. (arena-move.js · groundBy)
- If a head rises under you and there is no room above, you stay where you are. (arena-move.js · moveStep)
- If you overlap a body (spawned inside, late position), only moves deeper toward its centre are refused.
  You walk out, never through. Nobody pushes anybody; there is no soft push-apart. (arena-move.js · hullsFor)

### 3.9 Ladders

- A ladder grabs you while your body overlaps its volume grown by 16 HU + 2 × 1 HU. Grabbing is blocked for 0.35 s after jumping off. (arena-move.js · ladderAt, LADDER)
- On a ladder: no gravity, friction or acceleration; climb speed 200 HU/s. [Source/CS] (arena-move.js · LADDER.climb)
- Forward/back climbs along the look: pitch above −8.6° climbs up at full speed, below −25.8° climbs down at full speed,
  blended between (0 at −17.2°). Moving away from the ladder reverses it. Strafing slides along it. No keys: you hang still. [GD thresholds] (arena-move.js · moveStep)
- You are held 17 HU out from the ladder face. (arena-move.js · moveStep)
- On the floor at a ladder, not pushing up, you just walk. (arena-move.js · moveStep)
- Jump (pressed or held) on a ladder, off the floor, pushes you off at 270 HU/s away from the face, vertical speed 0. [Source/CS] (arena-move.js · LADDER.jumpOff)
- Over the top: with feet within 18 HU of the top, pushing in carries you over the lip (rising at least 120 HU/s to the lip).
  Not where another ladder piece continues, or a wall stands over the top. (arena-move.js · overTop)
- For 0.75 s after leaving a ladder, map boxes you are already inside do not block you. Floors a ladder climbs through are not ceilings. (arena-move.js · ladGrace)
- Climbing is never a landing: no stamina and no fall damage. (arena-move.js · moveStep)
- Guns use their "ladder" inaccuracy on a ladder, with no air penalty. (weapons-data.js · accFloor)
- The client allows a plant while on a ladder (see 7.2).

### 3.10 Water

- Water exists only where CS2 maps have func_water: Ancient (95 volumes), Anubis (402), Inferno (13, the fountain), Nuke (24). [CS2] (cs-maps/cs2-water.js)
  Dust II, Mirage, Cache and Overpass have none: no func_water in their entities and no "water" surface in their physics. Overpass' canal is
  CS2's "wet", "wet_mud" and "mud" ground, and its and Mirage's puddles are urban_puddle01a / puddle_sheet_001 render meshes with no collision. [CS2, b15 scan of the install]
- Water level [CS:GO SDK CheckWater]: 1 = feet (surface ≥ 1 HU above the feet);
  2 = waist (surface ≥ half the hull: 36 HU standing, 27 crouched); 3 = eyes (surface ≥ hull − 8 HU).
  Feet up to 16 HU below a volume's bottom still count as in it. [GD] (gd-water.js · waterLevel, BED_SLACK)
- Wading (level 1) changes nothing in movement. (arena-move.js · moveStep)
- Level ≥ 2, not on a ladder: wish speed × sv_water_slow_amount 0.9 (was 0.8), also when standing on the bed. [WEB-depot, CS2 cvar] (gd-water.js · SWIM.speed)
- Swimming (level ≥ 2, off the ground, not on a ladder): friction 1/s, acceleration 10 with no air cap, no gravity;
  vertical speed eases to +100 HU/s with jump held, else to −60 HU/s (sinking). [CS:GO SDK] (gd-water.js · SWIM)
- On the bed, normal ground rules apply (with the × 0.9) and you can jump. (arena-move.js · moveStep)
- Landing with your feet in water costs no fall damage; checked on the client and the host. [CS:GO SDK] (arena-move.js · landWet, fallCheck)
- Level 3 (eyes under) has no effect: no drowning or breath. On CS2's maps no reachable water is eye deep: the walkable floors inside
  the volumes lie at most 25 HU (Ancient) and 31 HU (Anubis) under the surface, against a 46 HU crouched eye; CS2 has no drowning cvar,
  only the old Player.DrownStart event. So no drowning, as in CS2 on these maps. [CS2 install; awpy nav areas] (tests/gd-water-item13.mjs)
  A crouched body is waist deep (level 2) in Anubis' deepest water (31 > 27 HU), so it swims there.
- The water's look: Low and Very Low draw a planar surface (four travelling waves, the sky's Fresnel reflection, the sun's glint).
  Medium adds two octaves of ripple noise in the same single pass. High and Ultra add refraction: once a frame, at the first water drawn,
  the scene drawn so far is copied from the composer's buffer (one framebuffer copy, no extra scene pass) and the water samples it
  bent by its ripples and tinted by its decay colour. Not with Ultra's multisampled buffer: there it looks as on Medium.
  [GD; CS2 r_csgo_water_refraction — WEB-depot] (cs2-render.js · cs2WaterMaterial, waterRefraction)
- Every CS2 water material is drawn as water, by name: an untextured material named "water", or Inferno's fountain (CS2's inferno_fountain,
  csgo_water_fancy, whose name doesn't say water; it was drawn as a still white sheet before). Its look is from its vmat: decay colour
  (0.122 0.635 0.522), fog colour at its 0.3 strength, wave speed 0.8, ripples about 2.5× finer than the canals (g_vWaveScale 6–8).
  The ripples move with real time, the same at any frame rate, on every preset (Low's four waves too). Finer ripples are steeper
  ones, and the fountain's are lit and shadowed across the sun, so a look straight down into the basin from its rim moves on Low too
  (there the reflection alone barely changes). No falling or spouting water: CS2's Inferno has none (no fountain prop, particle or
  second water material in the map). [CS2 vmat; opacity and ripple shading GD] (cs2-render.js · isCs2Water, WATER_LOOK)
  Checked in 1.9.4 as a player sees it, Low / Medium / High, from the rim (4 m), across B site (15 m) and 18 m off: it moves
  (17–54 % of its pixels change in 0.5 s), no shimmer (one frame changes ≤ 5 % of what 0.5 s does), no tiling (self-match
  ≤ 0.62), gd-water-fx.js's extra floor unseen (≤ 2 px), its cost inside the frame-time noise; Ancient's, Nuke's and Anubis'
  water as before. [GD] (tests/browser/gd-water-fountain-check.mjs)

### 3.11 Fall damage

- A landing faster than 580 HU/s does round((v − 580) × 100 / 444) HP, reaching 100 at 1024 HU/s.
  [CS:GO PLAYER_MAX_SAFE_FALL_SPEED / FATAL_FALL_SPEED; not in CS2's files (1.9.2 ITEM 23). CS2's sv_falldamage_scale is 1, so nothing scales it [WEB-depot convars.txt]]
  (arena-move.js · FALL, fallDamage)
- Drops: up to ≈ 210 HU is safe; 300 HU → 25; 400 → 50; 500 → 71; 600 → 90; ≈ 655 HU → 100. (derived)
- Landing speed is the downward speed at contact. Ladders and step-downs never count. (arena-move.js · moveStep)
- Your client reports hard landings; the host applies the damage.
  The host caps the landing speed by the drop it saw itself over the last 3–6 s: √(2 × 800 × drop) × 1.15 + 40 HU/s. [GD margin] (arena-move.js · fallCheck; lan/room.mjs)
- Fall damage is self-damage, zone legs. Armor never reduces it. No kill credit or money, but it counts as a death. (lan/room.mjs; combat-logic.js · hurt)
- Not applied to someone already down, under deathmatch spawn protection, or in practice god mode. (combat-logic.js · hurt)
- Bots take no fall damage. (lan/room.mjs)

### 3.12 Tagging (slowed when hit)

- A hit sets a slow factor (velMod): wish speed × velMod, and ground speed is capped at max × velMod.
  It recovers 0.4 per second (1.25 s after a 0.5 hit). [CS:GO, not in CS2's files] (arena-move.js · TAG)
- How much depends on the attacker's weapon [CS2 m_flFlinchVelocityModifierLarge / Small; the rule is CS:GO's, unverified for CS2]:
  the first hit at full speed (velMod ≥ 0.999) sets velMod to Large;
  a hit while still slowed sets min(velMod, velMod × Small). (combat-logic.js · flinchTag, hitTag)
- Per-weapon values are in 5.2; all 35 match weapons.vdata (prefabs resolved; checked again in 1.9.2 ITEM 23). [CS2]
  Every SMG's own prefab sets 0.0 / 0.0 (overriding the shared smg prefab's 0.53 / 0.3), so GD keeps its 0.5 fallback:
  how CS2 reads a 0 is in its code, not its files. [GD] (combat-logic.js · TAG_FALLBACK)
- CS2's mp_tagging_scale is 1 (no change to these values). [WEB-depot convars.txt]
- The slow lands 2 CS2 ticks (31.25 ms) after the host's hit, not at once: sv_predictable_damage_tag_ticks 2
  [WEB-depot convars.txt; Valve's 8/14/2024 release notes: "slightly delayed tagging effects"]. Your page holds it until
  31.25 ms after the hit's host time (at once if the news came later than that). Fall damage and fire slow at once. (combat-logic.js · TAG_DELAY_MS, tagWait; arena-move.js · tag)
- Knife 0.3 / 0.3. HE 0.3 / 0.1. The C4 blast uses the HE values. (combat-logic.js · FLINCH_KNIFE, FLINCH_HE, hitMarks)
- Fall damage uses the default 0.5. (lab.js · onHurt; arena-move.js · TAG.hit)
- Fire: a Molotov burn does not slow (1); an Incendiary burn slows to 0.8. [CS2] (arena-nades.js · FIRE_FLINCH)
- Only hits fresher than 1500 ms tag, so a player who just joined never takes an old one. (combat-logic.js · HIT_FRESH)
- Tagging runs on the victim's own computer; the host does not enforce it. Bots are never tagged.

### 3.13 LAN host checks on movement

- The host takes each client's pose as sent (client-authoritative). (lan/room.mjs)
- Speed gate: a pose that moved horizontally faster than 500 HU/s since the last accepted one is refused,
  and the host keeps the last good spot. Slack 0.25 u per pose (1.5 u without a client clock).
  Height is never checked. Spawns and announced teleports (spawn picks, practice, noclip) pass.
  It is a sanity gate, not anti-cheat. [GD] (arena-move.js · POSE_GATE, poseGate)
- The host clamps poses to the arena's bounds and height to 1–260 u. (lan/room.mjs · /api/pose)
- The dead never walk on the host: a body lies where it fell until the next spawn. (lan/room.mjs · deadBody)
- Movement-sound state [GD, 1.9.2]: each pose carries the mover's state bits (moving, walking, ducked, on the ground, landed, on a ladder;
  see 10.2). The host checks them against the path it sees over 250 ms: a walk, crouch or ladder bit held over 0.4 s while moving faster
  than 190 HU/s is dropped (the steps are heard); over 150 HU/s always counts as moving; a crouch bit needs the crouch others see;
  "in the air" for over 1.5 s whose feet fell less than 250 HU over the last 0.5 s counts as on the ground (a real fall that long drops at least ~350 HU in 0.5 s; running down stairs or a ramp under ~190 HU). [GD] A teleport restarts the check.
  Landings are counted by the host (lc), so none is lost between two position updates. A dead body makes no movement sound.
  (190, not 135: a walk pushed into a wall at 45° slides along it at up to 130 × √2 ≈ 184 HU/s in GD's movement.) (gd-step-state.js · hostMoveBits, MV_HOST; lan/room.mjs · /api/pose)

### 3.14 Practice movement

- noclip flies through everything at 1000 HU/s (250 HU/s walking). W/S follow the view including pitch, jump goes up, crouch goes down.
  Each move is a teleport for the host. [GD; CS2's sv_noclipspeed is not in the install] (arena-practice.js · fly)
- A practice round's freeze time freezes you like the normal freeze. (arena-practice.js · frozen)

### 3.15 What you see: view, mouse and others

- Field of view in a match: 73.74° up and down, which is CS2's 90° across a 4:3 screen (Hor+): 100.4° across at 16:10, 106.3° at 16:9.
  It is the same on Retina screens (the drawing buffer keeps the window's shape).
  A field of view you chose yourself in Settings replaces it (that slider is up and down, 60–100°). [CS2 default_fov 90 [WEB]] (lab.js · viewFov; gd-display.js · hfovOf)
- Your own gun is drawn with its own field of view, CS2's viewmodel_fov: 68 by default, `viewmodel_fov 54–68` in the console (5.14).
- Mouse: each count turns the view sensitivity × 0.022° (yaw and pitch); default sensitivity 1.25. Raw input: the pointer lock asks for unadjusted movement (no OS acceleration).
  [CS2 sensitivity 1.25, m_yaw / m_pitch 0.022 [WEB]] (gd-display.js · lookStep, SENS_DEFAULT; lab.js · lock)
  Nothing else enters the turn: not the display scaling (100 / 125 / 150 % on Windows), not the frame time, no smoothing; the view turns
  in the mouse event itself, so the next frame drawn shows it. Every count counts at any frame rate (1.9.8: before, one frame could turn at
  most 1,200 counts, so a fast flick on a slow PC came up short). Only a pointer-lock glitch is cut: more than 1,200 counts in one sample,
  or per 8 ms since the last event. [GD] (gd-mouse.js · lookSamples, lookTurn, spikeLimit)
  The performance overlay (F9) shows the mouse: raw (m_rawinput 1) or not, counts per frame, events and samples per second. (gd-mouse.js · mouseMeter)
  It also shows the input latency (1.9.8): from the mouse event to the moment its frame is handed to the GPU, for a movement (p50 / p95) and a
  click. The GPU, the compositor and the screen come on top; for those, gd_latency_test 1 in the console (any match, not saved) draws a bar on the
  right edge of the picture, black, white for 120 ms from the first frame after a left click: film the mouse and the screen in slow motion and
  count the frames from the click to white. [GD] (gd-latency.js · createLatency, drawLatencyBar)
- A held trigger (automatic guns) lets go on the left button's release, a lost pointer lock, a lost focus, and on a mouse move or wheel turn
  that says the left button is up (a release that never arrived as an event). On Windows a move or wheel turn ends the hold only once a move of
  the same hold has shown the button down (1.9.8): Chromium's raw input gives moves the button only from the raw presses it saw, and the click
  that takes the mouse also fires (one click, one action), before raw input starts, so a spray was cut at the first pull down. [GD]
  (gd-mouse.js · createTriggerGuard; lab.js; tests/browser/gd-windows-spray-e2e.mjs)
- Eye 64.06 HU over the feet standing (3.5). No view bob in a match: the camera only eases over steps (≈ 0.1 s). [CS2 has no cl_bob cvar [WEB]] (lab.js · amStepOff)
- Others are drawn from their poses on the sender's clock. Each pose is stamped with its frame's own moment (requestAnimationFrame time, 0.1 ms; the room keeps 0.1 ms),
  and the moment drawn never runs more than 2 % faster than real time while it is within 100 ms of where it should be (slower: up to 35 %, while the delay grows).
  Only when it has fallen further behind (after a stall: the delay easing down while the clock offset eases up) does it catch up faster, rising to 10 % at 250 ms behind (1.9.1's own rate), and it never jumps;
  only a new clock (an offset over 250 ms off) or more than 1 s off is taken at once.
  A running player is drawn at his own speed (within 3 % over 100 ms). Before 1.9.2 others could be drawn up to 14 % fast over 100 ms. [GD] (multiplayer.js · playOffset, pose ct; lan/room.mjs · /api/pose)

- Render scale never changes play: hit boxes, aim, spread, recoil, sight lines, smokes and the clock are the same at any resolution or frame rate.
  Settings → Video → Dynamic resolution (b15): Auto (default) is on for Very Low, Low and Medium and off for High and Ultra; On / Off override it.
- Auto preset on Windows (1.9.9): an ordinary integrated GPU (Intel office-laptop graphics) starts on Very Low, not Low;
  the Mac and stronger GPUs keep their pick; a preset chosen in Settings is kept. [GD] (gd-preset.js · windowsAuto, autoPreset)
- Lowest preset (1.9.9, Windows only, under Very Low): the picture at half size (dynamic resolution down to 40 %), no
  post-processing at all (no sharpen or smoothing pass), 256 px textures, 16 decals, 2 ragdolls; everything else as Low.
  Auto may step down to it on Windows when Very Low misses the FPS target. [GD] (gd-preset.js · Lowest, presetsFor; graphics.js · post)
- The start screen (1.9.9): while it covers the window and no match is drawn, the 3D view under it is not drawn (it held
  an office laptop's GPU at 100 % in the menu). [GD] (app.js · menuCovers)
- Performance test (1.9.10): Esc in a match → Performance test (25 s): five steps of 5 s (as is, no HUD, half size, empty
  scene, empty + half size; the first second of each not counted), each step's fps, p50 / p95 frame ms, CPU ms and GPU ms
  (timer queries, where the browser has them), shown as a table selected for copying. The dynamic resolution and Auto
  graphics hold still while it runs; leaving the match stops it. [GD] (gd-perf-test.js; app.js · ptest)
  When on, the picture's render scale steps down only at a quiet moment (freeze time, round end, warmup, practice, dead, a loading card) to hold
  the frame rate target, and back up when it can; off, the preset's own render scale is kept (put back at the next quiet moment). Picking a
  graphics quality sets it back to Auto. [GD: CS2 has no dynamic resolution on PC] (gd-preset.js · dynResOn; app.js · scaleResolution; frame-gate.js · createScaler)

### 3.16 Bots' movement (host-side)

- Bots do not use the player mover. They step at fixed speeds, with no acceleration, friction, jumping, crouch or stamina:
  - patrol / path 26 u/s (≈ 169 HU/s);
  - to cover 30 u/s (≈ 195 HU/s);
  - fleeing a live HE or fire 34 u/s (≈ 221 HU/s);
  - strafing while fighting 14 u/s (≈ 91 HU/s), changing direction about every 0.7 s. (arena-logic.js · botStep)
- On map-file maps bots walk the nav columns (up steps and stairs, down ledges). They try heading offsets of 0, ±0.5, ±1, ±1.5 rad
  (patrol 0, ±0.6, ±1.2) to steer round things, and open shut doors on their path. (arena-logic.js · tryMove, openDoorOnPath)
  A bot never steps down more than 3 u (≈ 20 HU) at once to a floor more than 3 u below the waypoint it is walking to:
  bots cannot jump back up, and a step round a corner once left one in a pit on Inferno that no route leaves. [GD] (arena-logic.js · tryMove)
- Bots do not use the ladders. A defusing or planting bot holds still. With practice "bots stand", bots do not move. (arena-logic.js)

### 3.17 Others' bodies in 3D (1.9.2)

Applies with the imported CS2 agents (the built-in soldiers are posed by GD's own IK, unchanged).

- The animation state is the moving player's own: each page advances its third-person cycle from its own mover's real velocity
  and sends it in every pose (`ga`: the cycle's phase, the velocity, the legs' yaw) with the mover bits (in the air, on a ladder).
  Everyone draws, and the host hits (4.9), that same state at the same moment, interpolated with the position (phase the short way round). Bots get theirs from their own steps, once a tick. The host caps the velocity at 600 HU/s and the legs' yaw at ±45°. NET_PROTOCOL gd1-4. [GD] (gd-agent-anim.js · stepGait, gaWire, gaCheck, animBetween; multiplayer.js · place; lan/room.mjs · /api/pose; arena-logic.js · botGait)
- Walk / run / crouch walk: CS2's 8-way locomotion clips of the item's class (rifle, pistol, knife: grenades and the bomb walk with the knife's),
  the two nearest directions blended, walk ↔ run by speed (130 → 250 HU/s), standing below 26 HU/s. (cs2-agents.js · animator update)
- No foot sliding: CS2's world clips are authored in place (vnmclip m_rootMotion zero). Each is played at the rate at which its planted foot keeps pace with the ground,
  from its own measured foot speed: walk 93–114 HU/s, run 180–229, crouch walk 88 (by direction; clip lengths 1.0 / 0.733 / 0.8 s) [CS2 clips, measured: tests/gd-agent-anim.mjs].
  Before 1.9.2 the clips were assumed authored at 130 / 250 / 85 HU/s. Measured planted-foot slide: walk 6.8 HU/s (was 21.0), run 22.6 HU/s (was 42.7; the rest is CS2's run clip's own uneven feet, which CS2 hides with foot IK). (gd-agent-anim.js · GAIT, cycleRate)
- Aim yaw layer: standing still, the legs keep their facing while the look turns, up to 45° either way, then they are dragged along.
  Moving, in the air or on a ladder they turn back under the look (8/s). The chest, arms, gun and head always face the look. [GD: CS2's limit is in its animation graph, not in the install's text files] (gd-agent-anim.js · LEG_MAX; cs2-agents.js · root_motion turn)
- Aim pitch layer: the chest bends where the player looks, as before (±1.2 rad over spine_1..3). 1.9.4: at the pose's pitch at once (it is already interpolated with the place),
  as the capsules bend; before, the drawn chest eased toward it again (12/s) and lagged the capsules up to ~3 HU at the head in a quick look up or down. (cs2-agents.js)
- In the air: CS2's jump clip of the class from the take-off (0.4 s), then its in-air pose; crouched in the air, the crouch's legs. A landing bends the knees for 0.25 s. (cs2-agents.js)
- On a ladder: CS2's ladder climb (ladder_facing_fast_<class>, 1.6 s), one cycle per 24 HU climbed [CS2 clip, measured], at most 2.5 cycles a second [GD] (GD climbs at 200 HU/s: 8 a second would be a blur).
  The clip comes from the CS2 install (tools/import-cs2-agent-clips.mjs). Without it the walk's legs stand. (gd-agent-anim.js · LADDER_CYCLE, LADDER_RATE)
- The gun in an agent's hands hangs where CS2 hangs it: the world model's `weapon` bone on the agent's `wpn` bone, for every gun the game sells but the Dual Berettas and the R8, and the Zeus x27 [CS2] (tools/export-cs2-holds.mjs → assets/holds/holds.json; cs2-agents.js · holdFit).
  1.9.4: the P2000, MAG-7, Sawed-Off, SCAR-20, G3SG1 and Zeus x27 were missing from that export and hung by a grip point guessed from their file (weapon-models.js CS2_FIT; eb3cbbd's hand point for the MAG-7, G3SG1, Sawed-Off). They now hang by CS2's weapon bone like the AK and M4. [CS2]
  They keep the AK's / the Glock's idle, not their own CS2 idles (rifle_mag7, rifle_scar, pistol_taser …): the host's hit boxes are posed from the idles when they are imported, and a new idle without that import puts the drawn arms 15–23 cm off the hit boxes. [GD]
  The Dual Berettas and the R8 keep their palm grip: their exports have no `weapon` bone on the bore, so the export leaves them out. [GD]
- The Zeus x27 is held as a pistol, in the Glock's hold (CS2: pistol_taser, a pistol's idle). Before 1.9.4 it stood in the AK's two-handed rifle stance with the left hand 15 cm from where a pistol's is. Its hit boxes are the pistol's too, even with a hit box file imported before 1.9.4, which names the Zeus the AK's. [CS2] (cs2-agents.js · setWeapon; gd-hitboxes.js · holdOf)
- Plant, defuse, reload, shot, throw, knife swing and draw clips are played over the walk as before (b12–b14).
- Draw, shot, throw and defuse at the moment drawn (1.9.4) [CS2 clips; GD timing], as the reload and plant below: a draw starts at the first pose with another item in hand
  (its clip sped to end with the item's deploy time; a body's first pose — joined, respawned — starts none), the shot's kick (a knife: its swing) at the first pose with a new
  shot number (another within 0.2 s of its start is the same clip, as before), the throw (nade/throw; crouched, nade/throw_crouch, the two blended by how far down) at the
  grenade's release on the host's clock, the defuse (defuse/enter, then its loop; standing or crouched) at the round's defuse start. The plant comes first, then the reload,
  then whichever of the draw, the shot and the throw began last, then the defuse; while defusing, a draw, shot or throw begun before the defuse started gives way to it (round 6:
  the AWP's shot clip, fired as E was let go, came back over the next crouched defuse; nobody fires while defusing — gd-agent-anim.js · beforeDefuse). No shot clip with a grenade or the bomb in hand. A clip past its end is gone at once (a body not
  animated for a while — hidden in smoke, a stalled page — used to play the rest of an old draw from where it was held). Before 1.9.4 these clips started when their pose arrived,
  one interpolation delay ahead of the body, and the draw after a throw waited for the throw clip. (gd-agent-anim.js · oneStep, newestOf, defuseT, throwT; cs2-agents.js · timedClips)
- The eye others see (1.9.4): a pose's eye is the movement's own — the feet plus the duck's eye height — not your view, which eases over each step (up to 18 HU) and after a
  teleport. Before 1.9.4 a player walking up stairs sent a lowered eye and was drawn half crouched (his head 6.5 HU low, the hit capsules with it). [CS2: the server's eye has no
  step smoothing] Spectating in the eye, the watched eye is eased over steps as your own view is (16/s; a teleport or another player: at once). (lab.js · eyeY; arena-spectate.js · easeStep)
- A bot planting holds the bomb (its pose's item is the C4 for the plant), as a player does: drawn in his hands, not his gun with the bomb still on his back. (arena-logic.js · botRoster)
- How far ducked (1.9.4): the body crouches with the eye. Every pose carries the eye's height over the feet; between 64.06 HU (standing) and 46.05 HU (ducked) the
  body is drawn part way down by that amount, the crouched hold's chest and gun blended with the standing hold's [CS2 eye heights; GD blend]. Before 1.9.4 the drawn body eased
  toward the crouch bit (set only when fully down, cleared at once on standing up) and its chest snapped about 7 HU at half way. (gd-agent-anim.js · duckOf; cs2-agents.js · animator)
- Reload and plant at the moment drawn (1.9.4): a reload starts at the first pose with a new reload-start number (shot.rs; bots shot.r) and is drawn at the time since then on
  the clock the body is drawn at (a switch or a shot ends it; a shotgun's next shell is the same reload); crouched, CS2's crouched reload, the two blended part way down.
  The planter's clip (c4/plant_crouch) is drawn at the time since the round's plant began. Before 1.9.4 a reload started when its pose arrived, one interpolation delay ahead of
  the body. Just planted, the plant clip runs on to its end (it fades back into the hold) for the planter, drawn and hit alike. (gd-agent-anim.js · reloadStep, sinceStamp, plantT, PLANT_S; multiplayer.js · place; cs2-agents.js · synced)
- Whole-body clips (plant, defuse) take over the chest gradually (1.9.4): the hold's chest turn and the aim pitch fade out by the clip's weight. Before 1.9.4 both
  were dropped at half the fade-in, and the chest snapped about 5 HU 0.04 s into a plant. [GD] (cs2-agents.js · animator)
- Others' shots, muzzle flashes and tracers leave the drawn gun's own muzzle on the agent (the gun as it hangs on CS2's weapon bone that frame; a silencer off: CS2's m_vecMuzzlePos0), not a fixed spot off the eye. (cs2-agents.js · muzzleAt; multiplayer.js)
- Levels of detail: CS2 ships its agents with one level (model_lod_count 0) [CS2]. GD makes two more [GD] (tools/make-cs2-agent-lods.mjs):
  LOD1 half the triangles, LOD2 a fifth to a third (UV seams and borders never move). They share the agent's vertices, skin and PBR pictures (base colour, normal, ORM).
  Used beyond 12 m (LOD1) and 30 m (LOD2); on Low / Very Low at half those distances. Measured on SAS: 16 470 → 8 232 → 6 092 triangles; LOD1 within 2.1 cm of the full mesh, LOD2 within 10 cm (≈ 2 px at 30 m in 1080p). (gd-anim-lod.js · agentLodOf; cs2-agents.js · setLod)

---

## 4. Health, armor and damage

### 4.1 Health

- Every player and bot has at most 100 HP and starts each life with 100. (weapons-data.js · MAX_HP)
- HP drops by the whole-number damage of each hit, never below 0. At 0 you are down (dead). (combat-logic.js · hurt)
- A hit on a body already down, or for 0 or less, does nothing. (combat-logic.js · hurt)
- No healing exists: no health shot, regeneration or medkit. HP comes back only at a respawn or a new Defuse round. (arena-defuse.js · newRound)
- HP and armor are host state. Clients never decide damage. (weapons-data.js · hitDamage)

### 4.2 Armor

- Armor = kevlar 0–100 and a helmet yes/no. No record means 0 and no helmet. (combat-logic.js · armorOf)
- Prices and buy refusals are in 2.5. In Deathmatch and Practice armor is free, anywhere, while alive. (arena-logic.js · buy-armor)
- Buying the vest sets kevlar to 100 and keeps a helmet you have. (arena-logic.js · buy-armor)
- When kevlar reaches 0, the helmet is lost too. (combat-logic.js · applyHit)
- Defuse: survivors keep armor into the next round; the dead lose it.
  Halftime, each MR3 overtime block start and each overtime side swap wipe everyone's armor. (arena-defuse.js · newRound)
- Deathmatch: every spawn (your first life and each respawn) gives a full vest and a helmet, players and bots alike [WEB-depot
  gamemode_deathmatch.cfg mp_free_armor 2]. Once per life: a vest shot away is not topped up until you respawn (the B menu still refills it, free).
  Not in Defuse (mp_free_armor 0) or Practice. (combat-logic.js · spawnArmor, freeArmorMode; arena-logic.js · arenaTick)
- A hit that does no damage (spawn protection, god mode, a body already down) wears no armor either. (combat-logic.js · armorSafe)
- Bots never buy armor. (arena-defuse.js · botBuy)

### 4.3 Bullet damage

- Raw damage = gun damage × hit-group multiplier × range modifier^(distance HU / 500) × pellets.
  It stays a fraction through falloff, hit group, walls and armor; only HP and armor lost are rounded at the end. [CS2 model, values CS2] (weapons-data.js · damageRaw)
- Distance is the 3D distance along the bullet (u × 6.5 HU).
- Hit groups: [CS2] (weapons-data.js · HIT_GROUPS)

| Group | Multiplier | Covered by |
|---|---|---|
| Head | the gun's head multiplier: 4 (Desert Eagle 3.9, M4A1-S 3.475) | helmet, if kevlar > 0 |
| Chest (and arms and neck) | 1 | kevlar |
| Stomach (and pelvis) | 1.25 | kevlar |
| Legs (and ankles) | 0.75 | never |

- Arms and neck count as chest (× 1, armored). CS:GO's rule; CS2's install has the hit groups on the models but not the armor rule
  (code). Public CS2 damage tools agree arms are armored [WEB]; the neck is unconfirmed. Kept in 1.9.2 ITEM 23. (gd-hitboxes.js · GROUP_ZONE)
- Covered hit (ap = armor ratio / 2) [CS2 m_flArmorRatio]: (weapons-data.js · hitDamage)
  - HP damage = raw × ap;
  - armor lost = (raw − HP damage) × 0.5;
  - if armor lost > kevlar: armor lost = kevlar and HP damage = raw − 2 × kevlar.
- Rounding: HP damage = max(1, floor). Armor lost rounds up (4.05 → 5).
  The armor rounding is GD's reading of CS2 (±1 armor per hit); not in CS2's files, kept in 1.9.2 ITEM 23. (weapons-data.js · hitDamage)
- Uncovered hits (legs, head without helmet, anything at 0 kevlar) take max(1, floor(raw)) and cost no armor.
- Every hit does at least 1 HP. (weapons-data.js · hitDamage)
- There is no "a head shot always kills" rule. A head shot kills only if its damage does
  (Glock-18 to a helmeted head = 56). (weapons-data.js · hitDamage `headKill: false`)
- For damage tallies, ADR and assists, a hit counts only up to the HP the victim had. [CS2 ADR rule] (combat-logic.js · hurt)
- Each shotgun pellet is its own hit: its own group, wall factor and armor wear.
  If the vest breaks mid-shot the helmet goes and later pellets are uncovered.
  The kill feed shows the group that took the most HP. (weapons-data.js · pelletDamage)
- A bullet stops at the first body it meets: no collaterals through players. Different pellets can hit different bodies. (weapons.js · fire)
- A bullet that hits the floor plane before the body is ignored. (combat-logic.js · traceShot)
- Smoke does not reduce bullet damage; it only adds the "through smoke" kill-feed mark. (combat-logic.js · combatApply)
- Per-gun damage, falloff and breakpoints are in 5.2.

### 4.4 Wallbangs

- Every bullet (client and host) walks through the map's solids.
  Each solid has a CS2 surface (built-in map materials are mapped: adobe → stucco, roof → tile, containers → metal, door → Wood_Panel). (arena-maps.js · bulletPath; gd-surface-props.js · MAT_SURFACE)
- Loss per solid [CS:GO HandleBulletPenetration; CS2's server code is not in the install]:
  lost = D × 0.16 + (3 / P × 1.25) × (3 / mod) + (1 / mod) × T² / 24,
  where D = damage on arrival (starting from the gun's base damage), P = the gun's penetration,
  T = thickness in HU, mod = average of the entry and exit surfaces' distance modifiers. (gd-surface-props.js · penLoss, PEN)
- Wood to wood and cardboard to cardboard: mod 3. Plastic to plastic: mod 2.
  Entering glass or a grate: mod 3 and a 5% base loss instead of 16%. (gd-surface-props.js · penMod)
- The bullet stops when: penetration ≤ 0 (Zeus, grenades); the entry surface's modifier or the average is under 0.1
  (metal barrels, blockbullets 0.01); a solid is over 90 HU thick; it would cross a 5th solid;
  the wall starts more than 3000 HU from the eye; or under 1 damage would be left. (gd-surface-props.js · PEN; arena-maps.js · bulletPath)
- Solids closer than 0.5 HU end to end count as one wall. (arena-maps.js · JOIN)
- Damage behind walls = full hit damage (with falloff and group) × (1 − HP lost in walls / gun's base damage). (arena-maps.js · BulletPath.factor)
- The surface damage modifier is read but unused (CS:GO's formula never uses it). (gd-surface-props.js)
- Penetration per gun [CS2 m_flPenetration]: 1 for pistols, SMGs and shotguns; 2 for rifles, LMGs, Desert Eagle and R8;
  2.5 for AWP, SSG 08, SCAR-20 and G3SG1; 0 for the Zeus. (weapons-data.js · CS2 `cpen`)
- Surface distance modifiers [CS2 surfaceproperties]: default 0.5, concrete 0.5, brick 0.47, plaster 0.7, sheetrock 0.85, tile 0.7,
  Wood 0.9, Wood_Plank 0.85, Wood_Solid 0.8, Wood_Crate 0.9, solidmetal 0.27, metal 0.4, Metal_Box 0.5, metalvent 0.6, metalgrate 0.95,
  chainlink 0.99, glass 0.99, sand 0.3, dirt 0.6, cardboard 0.95, plastic 0.75, rubber 0.85, computer 0.4, gravel 0.4, rock 0.5. (gd-surface-props.js · CS2_SURFACES)
- A hit sent without a shot record is checked by sampling head and chest lines; it is refused only if all are blocked ("Blocked by a wall"). (combat-logic.js · lineOfFire)
- The kill feed marks a wallbang when the host's own trace lost damage in walls. (combat-logic.js · combatApply)

### 4.5 Grenade, fire and bomb damage (summary)

Full rules are in sections 6 and 7.

- HE: round(99 × exp(−d² / (2σ²)) × seen), σ = 350/3 HU, 0 beyond 350 HU. Chest hit with ap 0.6. (arena-nades.js · heDamage)

| Distance to the chest point, HU (fully exposed) | 0 | 50 | 100 | 150 | 200 | 250 | 300 | 350 |
|---|---|---|---|---|---|---|---|---|
| No armor | 99 | 90 | 69 | 43 | 23 | 10 | 4 | 1 |
| Kevlar | 59 | 54 | 41 | 25 | 13 | 6 | 2 | 1 |

- Fire: a hit every 200 ms ramping 1, 2 … 8 HP (40 HP/s); first second 15 HP, second 37, then 40/s.
  Kevlar applies with ap 0.9 (Molotov) or 0.7375 (Incendiary): an 8 HP tick through kevlar is 7 or 5. Helmet irrelevant. (arena-nades.js · FIRE, FIRE_AP)
- Decoy end pop: up to 5 HP within 64 HU, walls block, no armor. [GD] (arena-nades.js · DECOY)
- Flashbangs do no damage.
- C4: D per map, range 3.5 × D, armor ratio 0.5, walls ignored (7.4).

### 4.6 Friendly fire and self-damage

- Friendly fire is a match rule: on for default, competitive and short; off for casual. (arena-defuse.js · MATCH_PRESETS)
- With it on, teammates take round(damage × 0.33) from bullets, knife and Zeus,
  and round(damage × 0.85) from HE, Molotov, Incendiary and the decoy pop. Scaling is after armor. (arena-defuse.js · defuseDamage)
- With it off, teammates take 0 from everything, grenades and fire included. (arena-defuse.js · defuseDamage)
- Self-damage is always full: your own HE, fire, decoy pop and falls. (arena-defuse.js · defuseDamage)
- The C4 is never scaled: teammates take full damage. (arena-defuse.js · defuseDamage)
- A team kill: no kill credit (the death counts), −$300. Team damage gives no assist, ADR or damage stat. (combat-logic.js · hurt; arena-defuse.js · defuseKill)
- A teammate's head shot is never an instant kill. (combat-logic.js · hurt)
- No team-damage kick or other punishment.
- Deathmatch: no teams; everyone takes full damage from everyone. (arena-defuse.js · defuseDamage)
- Bots never shoot teammates. (arena-logic.js · bot loop)

### 4.7 Assists

- When someone dies, every other player who did 41 HP or more to them in this life gets an assist.
  In Defuse they must not be the victim's teammate. (combat-logic.js · hurt)
- Each hit counts only up to the HP the victim had. The tally clears at death and at each new round.
- The feed shows one assister. The C4 gives no assists. There are no flash assists.

### 4.8 Aim punch from being hit

- Each hit kicks your view and bullets up by min(4°, damage × 0.06° × (0.15 if you have any kevlar)). [GD approximation] (weapons-data.js · FLINCH, flinchPunch)
  CS2 has a scale for it, mp_flinch_punch_scale 3 ("Scalar for first person view punch when getting hit") [WEB-depot convars.txt],
  but the base formula is in its code, not its files, so GD's approximation stays (checked in 1.9.2 ITEM 23).
- "Armored" means any kevlar at all, not the part hit. Total flinch is capped at 2 × punch + 1°. The camera shows 45% of it. (weapons.js · flinch)
- It decays exponentially 8/s + linearly 18°/s, always (the spray punch's decay constants, 5.6; it has no velocity). A burn tick never gives aim punch. (weapons-data.js · RECOIL_DECAY; lab.js · onHurt)
- It runs on the victim's computer only. The third-person flinch (gd-flinch.js) changes no damage or aim; from 1.9.4's final round the hit capsules follow it (11: hit boxes on a moving body). (gd-flinch.js)

### 4.9 Hit boxes

- With the imported CS2 agents: CS2's 19 capsules per agent [CS2] follow the animated pose (1.9.2), on the host and every page alike:
  the legs, pelvis and spine_0 hang on the leg bones posed from the body's animation state (3.17: walk / run / crouch cycle, direction, in the air, on a ladder, the legs' yaw),
  blended as the drawn clips are; everything above spine_1 keeps the held item's hold (standing or crouched) and moves with spine_1; then the yaw and the pitch (±1.2 rad) as before.
  The host poses the target at the moment the shooter saw (lag-comp keeps the state with each pose). Measured against the drawn agent: median 0.02 HU, worst 1.2 HU
  (before 1.9.2, the still hold: median 20 HU, worst 40 HU). Host and client use the same shapes.
  The samples come from the import (tools/import-cs2-sleeves.mjs, hit box file version 3); a version 2 file keeps the still hold. (gd-hitboxes.js · animPose; combat-logic.js · traceShot)
- 1.9.4: the capsules also follow the body as drawn while it ducks, reloads and plants (3.17), on the host and every page alike [CS2 capsules and clips; GD sampling]:
  - Part way down: every capsule between its standing and crouched place by how far down the eye is (the host from the eye height of the pose at the moment the shooter saw;
    the shooter's page from the body as it draws it). Before 1.9.4 the capsules jumped at the crouch bit, up to 16 HU off the drawn head for 0.2–0.3 s at each duck and stand-up.
  - Mid-reload: every capsule above spine_1 (head, neck, chest, arms, hands) where the gun's own reload clip has it at that moment — CS2's reload clips move the head up to
    6.7 HU (sniper, M4) and the arms much more; the head's capsule has a 4.3 HU radius (8.6 HU across), so before 1.9.4 only the middle of a reloading player's drawn head counted. The legs still
    walk under it. Crouched: the crouched reload's capsules, the two blended part way down.
  - Planting: every capsule where the planter's clip has it (the kneel moves the head up to 19 HU from the crouched hold), no aim pitch over it (as drawn). The host takes the
    round's plant time 25 ms before the hit arrived (PLANT_SEEN: about when a LAN shooter saw it).
  - The plant's end (round 5) [CS2 clip c4/plant_crouch, 3.3 s; GD fade]: over the clip's last 0.15 s (its fade out, as drawn) the capsules go from the plant to the hold the
    body has then (standing or still part way down, the item now in hand) by the clip's weight w = (3.3 s − t) / 0.15 s; the look's pitch comes back at w < ½. The samples
    were made over the bomb's crouched hold, so that hold's share is taken out (gd-hitboxes.js · plantOut). Before: the full plant pose to the last sample, then the hold
    at once — the head capsule up to 13.7 HU from the drawn head over the last 0.1 s. Now: within 2.8 HU (1.0 HU when the eye rises with CS2's duck's end).
  - A body that comes back (a new round, a respawn) comes back as its new life (round 6) [GD; CS2 spawns a player standing, holding his gun]. Every page draws others one
    interpolation delay (~0.1 s) in the past, but "down" was the host's word now, so for that delay a respawned body stood on its last life's poses: no gun in its hands (a
    dead bot's pose names none), its last life's reload or shot clip playing on, a corpse frame at the spawn, and the host's hit test rewound those same poses. Now:
    - the host marks every pose of a down player `dn` (lan/room.mjs for players, arena-logic.js · botRoster for bots); NET_PROTOCOL gd1-5;
    - a page keeps the body down while the pose it draws is a down one, and stands him up with his new life's first pose drawn: its place, its item, standing at once;
    - that first pose starts nothing of the last life: no reload, draw or shot clip (multiplayer.js and the host's pose history alike: lag-comp.js · record);
    - each life is numbered on every frame, seen or not, and the agent drops whatever it was playing once (a shot's kick, a swing, a reload, a throw, a draw) on a new life,
      even when it was never drawn dead (killed and kept hidden by a smoke or out of view until the next round) (cs2-agents.js · revive, s.life);
    - a hit on the moment of a last life's pose (the shooter saw the body still lying) is refused by the host: nothing standing there to hit (lag-comp.js · rewound hbDown;
      combat-logic.js · traceShot).
    Checked in Node (tests/gd-agent-life.mjs) and over LAN on the host's and the guest's screen (tests/browser/gd-agent-hitboxes-lan-e2e.mjs).
  - A bot's eye (round 6) [CS2 forced duck at a plant; duck speed 8/s, arena-move.js DUCK]: a bot's pose carries its eye over its feet (`ey`), so its duck is the same number
    on every page and in its hit capsules. A planting bot goes down at the duck speed from the plant's start and stands back up as fast once it is planted (1/8 s); standing
    otherwise. Before, a bot rose from the plant by an easing of its own on each page (about 0.3 s) while its capsules stood at once: the head capsule up to 11.5 HU off the
    drawn head for 4–5 frames at every plant's end. (gd-agent-anim.js · botEye; arena-logic.js · botRoster)
  - The samples: the import plays each gun's reload (standing and crouched, both sides) and the plant through cs2-agents' own animator and keeps the capsules 20 times a
    second (`acts` in the version 3 file: 1.9.3 and older read past it, so one file serves both). tools/import-cs2-sleeves.mjs --hitboxes-only --rebake re-poses from the
    CS2 set already read. (gd-hitboxes.js · upperAt, plantAt, blendInto, composed; combat-logic.js · traceShot, PLANT_SEEN; lag-comp.js · record, at)
  - Measured against the drawn agent (tests/gd-hitboxes-acts.mjs, both sides, every gun): mid-reload worst end point 1.8 HU (a fast hand between two samples), the head within
    0.1 HU (before: median 9 HU, worst 40 HU); walking mid-reload worst 0.8 HU; the plant worst 0.2 HU (before 32 HU); ducking worst 1.3 HU (before: the 16 HU jump);
    ducking mid-reload: head within 1.2 HU. A plant started on the run (a bot planting as it arrives): over the clip's 0.08 s fade-in the head within 0.9 HU and
    every end point within 2.0 HU (final 2; the round before: 2.1 and 2.2 HU; before the legs stood under the fade: 3.1 HU and an ankle 5.3 HU).
  - 1.9.4 also: the draw, the shot's kick (a knife's swing), the throw and the defuse, at the moments the body is drawn in them (3.17): every capsule above spine_1 (the defuse:
    the whole body, its chest bent by the look as drawn) where that clip has it; samples per item, standing and crouched, both sides (`acts.upper`, `acts.defuse`).
    Measured against the drawn agent (tests/gd-hitboxes-acts.mjs): the head within 0.9 HU at every moment of every such clip (before: the still hold's, up to 5.7 HU off);
    every capsule within 3 HU firing, 2 HU defusing, 7 HU drawing and throwing (a hand moving fast between two of the 20 samples a second: a draw's first 0.1 s, a throw's swing).
  - Grid of rays across the drawn silhouette (4 views, 0.5 HU apart, 177 poses): head pixels hit as head 80.7 % → 91.2 % on average; mid-reload 62.6 % → 91.5 %, planting
    20.8 % → 98.9 %, ducking 55.1 % → 91.5 %, standing up 56.6 % → 91.4 %; still and moving poses unchanged (91.7 %). The CT agent (SAS) reaches 84 % still: his helmet and mask
    stand outside CS2's head capsule, as in CS2; the T agent (Phoenix) 99 %.
  - The hit test allocates nothing per ray in any state (still, part way down, walking, mid-reload, planting, standing up from the plant,
    jumping, landing) (1.9.4 round 9) [GD]: the doubles it computes go to its helpers through typed scratch slots, not as arguments, and it
    uses Math.sqrt, not Math.hypot. Counted in a child Node with a 64 MB new space (no garbage collection inside a pass, so every byte shows),
    less the caller's own argument boxing measured on a do-nothing function (tests/gd-hitboxes.mjs part 6). Final round: the states' test
    (tests/gd-hitboxes-acts.mjs 9) takes nothing off — its loop passes numbers boxed once beforehand and is never optimized, so it allocates
    nothing itself (it reads 0.01 bytes a ray on a do-nothing function) — and reads 0.01 bytes a ray over 13 states (also: a plant let go of,
    a body turned since it was animated, the hit flinch walking and mid-reload); one 16-byte heap number a ray added to rayHit reads 16.01 and
    fails both tests. (Round 9's states' test took off ~40 bytes a ray too much — its loop boxed for the do-nothing call but not for rayHit —
    and passed with that number added.) The states handed to rayHit are one object shape (the same keys in the same order: lag-comp acts,
    multiplayer place): the same keys made a dozen different ways are read through V8's generic path, which boxes every double it loads.
    (Before round 9: about 3.4–3.9 KB a ray at a moving body — walking, jumping, landing — whenever its pose is not the one cached for the
    shot before, 117 bytes mid-reload, 32 standing up from the plant, 6 planting; the old least-of-N heap check could not see it.) (gd-hitboxes.js · DA, PT, PLT, BWS, WL, GAV; gd-agent-anim.js · gaitOfA)
- Without the import, GD's own body [GD]: torso cylinder radius 1.5 u (9.75 HU) from feet to 9.4 u (61.1 HU);
  head sphere radius 0.7 u (≈ 4.55 HU) centred at 10.25 u (66.6 HU), top ≈ 71 HU.
  Torso zones: chest above 6.85 u (44.5 HU), stomach above 4.77 u (31 HU), legs below. Crouched heights × 0.78. (weapons-data.js · rayBody, zoneAt)
- Bots never crouch. (combat-logic.js · poseFeet)
- Dead bodies and ragdolls never block bullets, grenades or movement. (lab.js · livingOthers; gd-ragdoll.js)

### 4.10 Host checks on hits

- The host refuses a hit when: not in a GD match; Defuse freeze, match over, lobby not started, or paused;
  the shooter is down, does not own the weapon, is defusing (after 120 ms), or ended a defuse less than 100 ms ago;
  the target is self, missing, already down, or still loading the map ("Not in the match yet"). (combat-logic.js · combatApply; lan/room.mjs · /api/combat)
- The host re-traces every shot from its record (eye, raw look, aim punch, inaccuracy, shot number)
  against the target where the shooter saw it, through the walls. The client's zone and pellet count are only hints.
  A shot that misses on the host is refused ("Missed"). (combat-logic.js · traceShot)
- Tolerances [GD]: eye within 4 u of the pose (+0.06 u/ms of lead, up to 200 ms); look yaw within 1.2 rad of the pose
  (judged once a later pose arrives); body padded 0.35 u for near misses. (combat-logic.js · SHOT_TOL)
  1.9.4: the pose's eye is the movement's own (feet + the duck's eye height, 3.17) and a shot leaves the view, which eases over a step
  (18 HU = 2.77 u) or after a teleport. Round 8: the host takes off the shot's height check only what the shooter's own pose history shows of
  that ease — each pose's jump in the feet's height beyond the climb or fall the poses before it were on (a riser taken, a duck's tuck in the
  air, a teleport), faded as the view lets go of it (e^(−16 t), 62 ms), at most 3 u. A shooter who has not stepped (standing, crouched behind
  cover, walking on the flat) gets nothing off it. Before round 8 a flat 3 u (about 19.5 HU) came off every shot's height check, so a client
  could claim an eye up to ~45 HU above or below its pose at any time. Final round: a pose's jump counts only where the view really eases —
  between two poses on the ground (a stair, a kerb, a teleport) or when the eye's height changed in the air (the duck's tuck). A jump's
  take-off, a landing or a fall is not eased by the view and buys nothing (round 8 still gave a take-off 9.5 HU and a ledge 2.1 HU for
  ~60 ms; measured now: standing, ducking on the ground, running on the flat, jumping, walking off a ledge 0 HU; an 18 HU stair 18.8 HU,
  the air tuck 17.6 HU; the first 33 ms of a 30° ramp taken at a run 4.1 HU, once). [GD] (lag-comp.js · ease, onGround; combat-logic.js · traceShot, STEP_EASE)
- Aim punch must be within the gun's bound + 2 × 4° flinch + 2° ("Recoil out of bounds"). The bound [GD]: the highest and lowest pitch
  and widest yaw the punch reaches (read every 1/128 s) firing CS2's recoil at 0.75 × the cycle (both modes, a magazine or 66 rounds,
  whichever is longer), × 1.2. (weapons-data.js · punchBound; combat-logic.js · punchMax)
- Inaccuracy is never accepted below min(stand, crouch) × 0.999,
  plus 30% of the move term when poses show over 85% of max speed, plus 30% of the jump term when vertical speed is over 300 HU/s. (combat-logic.js · minInaccuracy)
- Lag compensation: poses are kept 1000 ms; a hit is judged where the shooter saw the target, at most 400 ms behind the newest pose.
  The shooter's speed is the slower of the 150 ms before and after the shot. (lag-comp.js · KEEP_MS, MAX_UNLAG, VEL_MS)
- Range gate: a hit farther (horizontally) than reach × 1.15 + 4 u is refused ("Out of range").
  Hits without a shot record use the legacy range: e.g. AK 600 u (3900 HU), Glock 450 u (2925 HU), AWP 1000 u (6500 HU),
  shotguns 120 u (780 HU), Sawed-Off 100 u. (combat-logic.js · combatApply)
- Fire-rate gate: n shots apart must be ≥ n × cycle × 0.8 − 25 ms on the shooter's trigger clock
  (× 0.5 − 25 ms by arrival time without trigger stamps; 0.6 × cycle without shot numbers). (combat-logic.js · combatApply)
  1.9.2: in burst mode the time is the burst cadence's shortest span instead (Glock-18: 1 round 50 ms, 2 rounds 100, 3 rounds 500, 4 rounds 550 …),
  checked against the last 4 accepted rounds of the gun; a mode switched in between takes the shorter of the two. (gd-weapon-modes.js · minSpanMs; combat-logic.js · modeSpan)
- Weapon mode (1.9.2) [GD]: a hit with the Glock-18, FAMAS, USP-S or M4A1-S is traced in the host's mode, not the hit's claim.
  A hit with no mode at all (older callers) is traced in the host's mode. A burst gun's hit claiming a mode the host never saw asked for is taken as that toggle (the toggle is instant and may beat its pose).
  A silencer gun's hit never switches it: one claiming the other mode is traced in the host's mode (its pose asked for the switch 3.3 s before). With the silencer guns, a hit in the new mode is refused
  until the switch's time (3.267–3.433 s) less 600 ms has passed since the host saw the switch ("Still attaching the silencer" / "Still detaching the silencer");
  a hit in the old mode up to 1 s after the switch still counts (fired before it). A switch undone before its moment is a cancel (no wait).
  A pose showing another weapon in hand before the switch's moment breaks the switch off on the host too: the gun keeps its old mode,
  as on the shooter's screen. Not once a hit in the new mode was taken (the shooter's switch was over). When the two clocks disagree
  by less than the 600 ms slack at the moment (the host broke it off, the shooter saw it finish, or the other way round), the
  shooter's next pose for the gun settles it with no second wait. A gun dropped (or dropped on death) before the moment lies in its old mode.
  (combat-logic.js · shotMode, takeMode, cutSwitch, settledMode, MODE_SWITCH_SLACK_MS, MODE_LATE_MS; arena-logic.js · dropFrom)
- One shot number counts once per body ("Already counted"); the room keeps the last 96. (combat-logic.js; lan/room.mjs)
- Ammo is host state: one round per new shot number; a hit from a shot fired with an empty magazine is refused ("Out of ammo");
  shots arriving during the freeze are not charged. (combat-logic.js · takeShots)

### 4.11 Death and respawn

| Mode | Respawn |
|---|---|
| Deathmatch, Practice | 2.5 s, 100 HP, every carried gun refilled |
| Defuse | not until the next round |

(combat-logic.js · respawnMs; arena-logic.js · startArena respawnMs 2500)

- Deathmatch spawn protection [GD]: no damage of any kind for 2 s after a spawn, or until you fire.
  Bots' first shot ends theirs too. Defuse has none. (combat-logic.js · SPAWN_SAFE_MS)
- Practice god mode: that player takes no damage. (combat-logic.js · hurt)
- What drops on death is in section 8. Deathmatch deaths drop nothing.
- A death's detail record (death cam, damage given / taken) is kept 10 s. (combat-logic.js · DEATH_DETAIL_MS)
- Damage does not cancel a defuse (see 7.5).

### 4.12 Death ragdolls

Visual only: a body never blocks bullets, grenades or movement (4.9). Every computer simulates it from the host's kill record. (gd-ragdoll.js)

- Parts and joints: CS2's own, read from the agents' model physics when imported (tools/import-cs2-ragdoll.mjs) [CS2]:
  15 capsules and spheres (pelvis, spine, head, upper and lower arms, hands, upper and lower legs, ankles), CS2's masses (272 kg in all),
  linear and angular damping, inertia scale, and 14 joints (knees hinges, the rest cone joints) with CS2's swing and twist limits and joint friction.
  Without the import: the same 15 bones with CS2's masses and GD's capsules and limits. The built-in soldier: 8 parts with CS2's masses summed onto them
  (272 kg), GD's limits, and four small balls on each boot sole so a heel or toe never lies under the floor [GD]. (gd-ragdoll.js · FALLBACK_CS2, SOLDIER)
- Contact friction 0.48 = the agents' surface "playerflesh" friction 0.8 [CS2 surfaceproperties] × ragdoll_friction_scale 0.6 [WEB-depot convars.txt].
  One friction for every map surface [GD]. (gd-ragdoll.js · FRICTION)
- The killing bullet pushes the bone it hit (a headshot: the head) along its line. Impulse = the gun's ammo impulse × phys_pushscale 1 × phys_playerscale 10,
  × phys_headshotscale 1.3 on a headshot [ammo type: CS2 weapons.vdata; impulses and scales: WEB-depot convars.txt]. Ammo impulses (kg·HU/s): 2000 (9 mm,
  .357 SIG incl. USP-S / CZ75-Auto / P250, 5.7 mm), 2100 (.45 ACP), 2400 (5.56, 5.56 box, 7.62, .50 AE), 2800 (.338, AWP), 600 per buckshot pellet × the gun's pellets.
  So an AK-47 body kill is 24,000 and its headshot 31,200. A knife kill pushes with damage × 300 [CS:GO SDK]. The Zeus, fire, falls and the world push nothing.
  The body keeps the speed it had when it died. (gd-ragdoll.js · killImpulse, applyKill; weapons-data.js · AMMO_OF, AMMO_IMPULSE)
- Blasts throw the whole body away from the blast and a little up: min(damage there × 300, 30,000) kg·HU/s over the body's mass [CS:GO SDK; as items and props, 8.2, 8.6].
  The damage is the one a living body would take there: an HE's 99 × exp(−d² / 2σ²) within 350 HU with a clear line (6.9), the C4's through walls (7.4).
  Bodies already down are pushed too and wake if asleep: by an HE when it goes off, by the C4 when its wave reaches them (225 + 2100 × t HU).
  A body killed by that blast is pushed once. A blast record seen more than 3 s late pushes nothing. Several blasts reaching one body (two HEs together, an HE inside
  the C4's wave) each push it, in time order, up to 4 waiting at once; a body that comes to rest before a C4 wave reaches it still waits for it. [GD] (gd-ragdoll.js · blastJ, heDmgAt, scanBlasts, queueBlast, PB_N)
- The push, the hit bone and the clock come from the host's records, so every computer pushes alike. Each computer starts from its own drawn pose at the death.
- Physics: fixed 1/64 s steps [CS2 tick], 8 sub-steps, Low and Very Low presets 4 [GD]; gravity 800 HU/s² [CS2 sv_gravity; ragdoll_gravity_scale 1, WEB-depot].
  Parts collide with the map's own triangles (CS2 maps: their collision mesh, doors and breakables; built-in maps: their boxes and ground); each part's step is swept and never ends through a surface.
  Parts do not collide with each other, with other bodies [CS2 cl_player_ragdolls_collide 0, WEB-depot] or with living players. (gd-ragdoll.js · STEP, SUB, SUB_LOW, mapWorld)
- Rest: a body sleeps once every part moves slower than 0.8 u/s for 0.5 s (Low presets 0.3 s) [GD], or slower than 3.2 u/s for 4 s
  [CS2 ragdoll_prop_sleepaftertime 4, WEB-depot] (Low presets 1.5 s [GD]); never before 1.5 s after the death [CS2 ragdoll_prop_sleepdisabletime 1.5, WEB-depot];
  at the latest 8 s after the death or the blast that woke it [GD]. A sleeping body costs nothing and does not move until a blast. (gd-ragdoll.js · SLEEP_V, SLEEP_S, SETTLE_SLOW_S, SLEEP_MIN_S, MAX_S)
- Lifetime: a body lies until its player is alive again (next round or respawn) [CS2]. At most 20 bodies are shown [CS2 cl_ragdoll_limit 20, WEB-depot]:
  past that, the oldest body at least 10 s old is hidden [ragdoll_lru_min_age 10, WEB-depot]. (gd-ragdoll.js · RAGDOLL_LIMIT, LRU_MIN_AGE_S)
- At most 10 bodies are simulated at once (Low presets 4) [GD]. A death past that puts the slowest trembling body to sleep where it lies; if every body is still falling,
  the new body falls the old way (a stiff topple). (gd-ragdoll.js · CAP, CAP_LOW)
- Standing up again (next round or respawn): the body's bones get back the pose they had when it fell, and its animation takes over from there
  in the same frame. Every bone is where a never-killed agent's is: the hold, the gun in the hand, the hit boxes on the drawn head [GD].
  (1.9.4: they were given the model's rest pose, and a bone whose clip value had not changed since the death kept it — a bent-back
  right forearm, a hanging gun, the body ~7 HU off its feet — and the head capsule was up to 6.9 HU off the drawn head.) (gd-ragdoll.js · read, restore)
- The frame a player dies or comes back is always drawn, even for a far or unseen body that is otherwise animated every other
  frame [GD]. (1.9.4 round 4: a body skipped on that frame lay in its ragdoll at his spawn for one frame while his hit boxes
  stood.) (gd-anim-lod.js · agentAnimDt changed; multiplayer.js · csDdDrawn)
- A body animated every other frame keeps its limbs a frame back on the frames it is not animated, while its place and facing move on
  every frame (1.9.4 round 9) [GD]. A shot names both moments: `seen`, the moment of its place and facing, and `as`, the moment its
  limbs were last animated at (multiplayer.js aSeen; lab.js shootTargets passes the clips, duck, look and item of that moment). The host
  takes the place and facing from `seen` and the clips, look, item and duck from `as`, so the hit capsules sit on the limbs drawn, not a
  frame newer. `as` counts only up to 120 ms before `seen` (lag-comp.js AS_MS) and never after it; else the limbs come from `seen`.
  A body last animated 0.12 s back or more (out of a smoke, back in view) is animated on the frame it is drawn again. Both are one
  number (gd-agent-anim.js DRAWN_MS = 120): every skipped frame's moment is one the host accepts. (Round 9 had 100 and 120: at
  17–20 fps every skipped frame's limbs were 100–118 ms old and the host ignored `as`.) The crouch bit comes from `as` too (the
  capsules' duck when a pose has no eye height); the eye's height stays the one at `seen` — with the eye it gives the feet, placed at `seen`.
  The limbs' gait is the one of the facing they were animated at (final round): the shooter's page keeps it (anD.yw) and the host takes
  the facing at `as` (hbAnim.yw); the walk / run clips are blended by the way moved relative to the facing, so a body that turned on a
  frame it was not animated keeps the blend drawn. (The dev-app probe: bots looking round at their spawn turn ~1 rad in a frame — their
  head capsule stood 3.1–3.6 HU off the drawn head on those frames, 12 of the 15 frames over 3 HU on Nuke Low; with the drawn facing 0.01 HU.)
  The shooter's own capsules hold the item the limbs are drawn holding (multiplayer.js wAnim, lab.js shootTargets), as the host's do —
  not the newest pose's (round 9 stored it and never read it). (Round 8 drew a
  far body every frame through a shot, a draw or a reload instead, seen or not, and still left a running far bot's head capsule up to
  4.07 HU off the drawn head on every other frame (Nuke Low, bots 2,164 to 3,029 HU away), 2.3–2.5 HU nearer than 2,000 HU; the camera's
  distance alone picks the rate, so through a scope that was about half the head's width.) (multiplayer.js · aSeen, anD; lag-comp.js · rewound)
- A plant, a defuse, one of them let go of, or a throw in view is still animated every frame (1.9.4 round 9) [GD]: the host poses those from
  the round's own clock at its now, not from the moment the shot names. Out of view they keep the animation LOD. (multiplayer.js · fast)
- A plant or a defuse that stops short fades out (final round) [GD]: the host leaves who, when and how far into the clip on the round
  (round.pc / round.dc — the key let go, a step, a look away, down, the round over), every page holds the clip where it stopped and
  fades it out over 0.15 s, and the hit capsules fade with it (the defuse straight between the two poses; the plant along the bend of the
  clip's own sampled last 0.15 s, the same fade out of the kneel). Rounds 8–9 dropped the clip at once: the kneeling body stood in one
  frame. Measured against the drawn CS2 agent, 6 cases: the head capsule within 2.2 HU through the fade, the drawn head at most 2.1 HU a
  frame. (arena-defuse.js · stopPlant, stopDefuse; gd-agent-anim.js · cancelT, LET_GO; cs2-agents.js · timedClips, outK; gd-hitboxes.js · pickAct, composed)
- Under a plant or a defuse the clip owns the legs (final round) [GD]: the legs' own yaw (4.9: up to 45° behind the look after turning on
  the spot) lets go as the clip takes the body, and through the clip's 0.08 s fade-in the legs stand (drawn and hit alike — nobody
  walks while kneeling down). Before, the drawn root stayed turned under the clip while the capsules knelt as filed: a planter who had
  turned on the spot had his head 9–12 HU from its capsule for the whole plant, a defuser 3.5 HU; and a plant begun on the run had the
  head up to 3.3 HU off for 2–3 frames. Now 0.0 HU once the clip has the body, at most 2.0 HU in its fade-in (the defuse's 0.8). (cs2-agents.js · lyD, stillIn; gd-hitboxes.js · wholeBody, STILL)
- The fade into a plant or defuse turns each part round the part it hangs on (final 2) [GD]: over the clip's first 0.08 s the drawn
  body's mixer blends every bone's turn from the pose it has to the clip's. The hit capsules moved each end point straight between
  the two poses: a planter who began standing (a bot with its gun still drawn, a player whose eye is still going down) had his head
  capsule up to 2.4 HU from the drawn head for 2–5 frames, and a shot at the edge of the drawn head could miss the body. Now each
  capsule's centre swings round the centre of the capsule it hangs on (head → neck → spine_3 … spine_0 → pelvis; arms from spine_3;
  legs from the pelvis — by the bone names in CS2's hit box file), by the fade's share of the turn between its two poses; the hips'
  own place goes straight, as the mixer blends a place. In a plant the chest, neck and head come in later than the hips and legs —
  the drawn mixer holds the hold on those bones twice (the hold and the hold's own standing legs clip) against the clip once: at
  clip weight w they are w / (2 − w) of the way (measured on the drawn agent for every hold: 0.11 / 0.27 / 0.47 / 0.72 at
  w 0.21 / 0.42 / 0.63 / 0.83); a defuse's clips come in on the chest as on the legs. Measured against the drawn CS2 agent
  (tests/gd-hitboxes-acts.mjs): a plant begun standing with the bomb, a pistol, a rifle, the AWP or the knife in hand, every frame
  of the fade-in at 60 and 240 fps: head within 1.4 HU (before 2.4); begun on the run: 0.9 HU (before 2.1); a defuse: 0.8 HU. In
  the dev app (9 bots, 150 s a map): worst 1.2 HU on Nuke and 0.93 HU on Mirage (before 2.25 and 2.23). A hit box file without
  bone names keeps the straight blend. (gd-hitboxes.js · arcIn, arcVec, flinchSetup par / ord / lag)
- The moment another body is drawn at never steps back (1.9.4 round 8) [GD]: after a dry buffer the play-out clock could step back about
  0.1 s, which un-started a reload (or a draw) already drawn — the drawn reload then ran on at full weight while the hit capsules had the
  hold, the head up to 4.1 HU off for 0.4–0.6 s. Now the body is held at the moment already shown until the clock catches up (a step back
  of 0.6 s or more, or any step over a new clock — serverNow's jump of more than 250 ms, a host clock reset — is taken at once:
  round 8 held the body there for as long as the clock stepped back, up to 0.6 s, round 9 takes it at once, as before 1.9.4), and the host rewinds a hit to that same moment. A clip at its moment (reload, draw,
  shot, throw, defuse) that is no longer asked for goes at once on every page, as the capsules drop it; before, a clip past its end
  could let go of the held one without its fade. (multiplayer.js · place rtHi; cs2-agents.js · synced, letGo)

---

## 5. Weapons

Per-gun numbers below are the merged values the game uses.
weapons-data.js holds a CS2 table [CS2 weapons.vdata] that overwrites the older rows for:
price, kill award, damage, armor ratio, range modifier, cycle, reach, head multiplier, penetration, deploy, reload, flinch, accuracy, recoil and zoom.
Not overwritten (GD literals): run speed, scoped speed, legacy range, pellets, fire mode and side. (weapons-data.js · withCS2)
The spray pattern is made from the CS2 recoil fields (5.6). (weapons-data.js · sprayPattern)

### 5.1 Roster, sides and slots

- 34 guns + Zeus x27 + knife + 6 grenades + C4. (weapons-data.js · WEAPONS, ZEUS, KNIVES, GRENADES, C4)
- Sides come from CS2's items_game [CS2]. The host refuses a gun outside your side's loadout in Defuse. (weapons-data.js · slotRefusal)
- Guns exist only in GD matches; any combat action elsewhere is refused. (combat-logic.js · combatOn)
- Keys: 1 primary, 2 pistol, 3 knife (3 again with the knife out → Zeus), 4 next grenade (HE → flash → smoke → decoy → fire, wraps),
  5 bomb, 6 HE, 7 flash, 8 smoke, 9 decoy, 0 Molotov / Incendiary. An empty slot shows a notice. (input.js; lab.js; weapons-data.js · nextNade)
- There is no "last weapon" (Q) key and no mouse-wheel weapon switch (the wheel is jump by default). (input.js)

### 5.2 Table A — economy, damage and tagging [CS2]

AR = armor ratio; ap = AR / 2 = share that reaches HP on a covered hit.
RM = range modifier per 500 HU. Reach = max range in HU (beyond it the bullet hits nobody).
Pen = penetration. Tag L / S = slow factor this weapon gives its victim (first hit / later hits).

| Gun | Side | Price | Kill $ | Dmg | AR | ap | RM | Head × | Reach HU | Pen | Tag L / S |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Glock-18 | T | 200 | 300 | 30 | 0.94 | 0.47 | 0.85 | 4 | 4096 | 1 | .5 / .65 |
| USP-S | CT | 200 | 300 | 35 | 1.01 | 0.505 | 0.91 | 4 | 4096 | 1 | .5 / .65 |
| P2000 | CT | 200 | 300 | 35 | 1.01 | 0.505 | 0.91 | 4 | 4096 | 1 | .5 / .65 |
| Dual Berettas | both | 300 | 300 | 38 | 1.15 | 0.575 | 0.79 | 4 | 4096 | 1 | .5 / .65 |
| P250 | both | 300 | 300 | 38 | 1.28 | 0.64 | 0.90 | 4 | 4096 | 1 | .5 / .65 |
| Five-SeveN | CT | 500 | 300 | 32 | 1.823 | 0.9115 | 0.81 | 4 | 4096 | 1 | .5 / .65 |
| Tec-9 | T | 500 | 300 | 33 | 1.812 | 0.906 | 0.79 | 4 | 4096 | 1 | .5 / .65 |
| CZ75-Auto | both | 500 | 300 | 31 | 1.553 | 0.7765 | 0.85 | 4 | 4096 | 1 | .5 / .65 |
| Desert Eagle | both | 700 | 300 | 53 | 1.864 | 0.932 | 0.85 | 3.9 | 4096 | 2 | .4 / .55 |
| R8 Revolver | both | 600 | 300 | 86 | 1.864 | 0.932 | 0.94 | 4 | 4096 | 2 | .4 / .4 |
| MAC-10 | T | 1050 | 600 | 29 | 1.15 | 0.575 | 0.80 | 4 | 3600 | 1 | 0 / 0 → 0.5 [GD] |
| MP9 | CT | 1250 | 600 | 26 | 1.20 | 0.60 | 0.87 | 4 | 3600 | 1 | 0 / 0 → 0.5 |
| MP7 | both | 1400 | 600 | 30 | 1.25 | 0.625 | 0.87 | 4 | 3600 | 1 | 0 / 0 → 0.5 |
| MP5-SD | both | 1400 | 600 | 28 | 1.25 | 0.625 | 0.87 | 4 | 3600 | 1 | 0 / 0 → 0.5 |
| PP-Bizon | both | 1300 | 600 | 27 | 1.26 | 0.63 | 0.80 | 4 | 3600 | 1 | 0 / 0 → 0.5 |
| UMP-45 | both | 1200 | 600 | 35 | 1.30 | 0.65 | 0.75 | 4 | 3700 | 1 | 0 / 0 → 0.5 |
| P90 | both | 2350 | 300 | 26 | 1.38 | 0.69 | 0.86 | 4 | 3700 | 1 | 0 / 0 → 0.5 |
| Nova | both | 1050 | 900 | 26 × 9 pellets | 1.00 | 0.50 | 0.70 | 4 | 3000 | 1 | .4 / .45 |
| XM1014 | both | 2000 | 600 | 20 × 6 | 1.60 | 0.80 | 0.70 | 4 | 3000 | 1 | .4 / .45 |
| MAG-7 | CT | 1300 | 900 | 30 × 8 | 1.50 | 0.75 | 0.45 | 4 | 1400 | 1 | .4 / .45 |
| Sawed-Off | T | 1100 | 900 | 32 × 8 | 1.50 | 0.75 | 0.45 | 4 | 1400 | 1 | .4 / .45 |
| Galil AR | T | 1800 | 300 | 30 | 1.55 | 0.775 | 0.98 | 4 | 8192 | 2 | .4 / .55 |
| FAMAS | CT | 1950 | 300 | 30 | 1.40 | 0.70 | 0.96 | 4 | 8192 | 2 | .4 / .55 |
| AK-47 | T | 2700 | 300 | 36 | 1.55 | 0.775 | 0.98 | 4 | 8192 | 2 | .4 / .55 |
| M4A4 | CT | 2900 | 300 | 33 | 1.40 | 0.70 | 0.97 | 4 | 8192 | 2 | .4 / .55 |
| M4A1-S | CT | 2900 | 300 | 38 | 1.40 | 0.70 | 0.94 | 3.475 | 8192 | 2 | .4 / .4 |
| SG 553 | T | 3000 | 300 | 30 | 2.00 | 1.00 | 0.98 | 4 | 8192 | 2 | .4 / .55 |
| AUG | CT | 3300 | 300 | 28 | 1.80 | 0.90 | 0.98 | 4 | 8192 | 2 | .4 / .55 |
| SSG 08 | both | 1700 | 300 | 88 | 1.70 | 0.85 | 0.98 | 4 | 8192 | 2.5 | .35 / .4 |
| AWP | both | 4750 | 100 | 115 | 1.95 | 0.975 | 0.99 | 4 | 8192 | 2.5 | .35 / .4 |
| SCAR-20 | CT | 5000 | 300 | 80 | 1.65 | 0.825 | 0.98 | 4 | 8192 | 2.5 | .35 / .4 |
| G3SG1 | T | 5000 | 300 | 80 | 1.65 | 0.825 | 0.98 | 4 | 8192 | 2.5 | .5 / .65 |
| M249 | both | 5200 | 300 | 32 | 1.60 | 0.80 | 0.97 | 4 | 8192 | 2 | .4 / .55 |
| Negev | both | 1700 | 300 | 35 | 1.42 | 0.71 | 0.97 | 4 | 8192 | 2 | .4 / .55 |
| Zeus x27 | both | 200 | 100 | 500 | 2.00 | 1.00 | 0.99 | 4 | 120 | 0 | .5 / .65 |
| Knife (any) | both | 0 | 1500 | see 5.10 | 1.70 | 0.85 | 1 | — | 64 / 48 | — | .3 / .3 |

(weapons-data.js · CS2 pr, ka, dmg, ar, rmod, rng, hs, cpen, fl; combat-logic.js · FLINCH_KNIFE, TAG_FALLBACK)

Point-blank damage, one bullet or pellet, in HP (computed with hitDamage):

| Gun | Head | Head + helmet | Chest | Chest + vest | Stomach + vest | Legs |
|---|---|---|---|---|---|---|
| Glock-18 | 120 | 56 | 30 | 14 | 17 | 22 |
| USP-S / P2000 | 140 | 70 | 35 | 17 | 22 | 26 |
| Dual Berettas | 152 | 87 | 38 | 21 | 27 | 28 |
| P250 | 152 | 97 | 38 | 24 | 30 | 28 |
| Five-SeveN | 128 | 116 | 32 | 29 | 36 | 24 |
| Tec-9 | 132 | 119 | 33 | 29 | 37 | 24 |
| CZ75-Auto | 124 | 96 | 31 | 24 | 30 | 23 |
| Desert Eagle | 206 | 192 | 53 | 49 | 61 | 39 |
| R8 Revolver | 344 | 320 | 86 | 80 | 100 | 64 |
| MAC-10 | 116 | 66 | 29 | 16 | 20 | 21 |
| MP9 | 104 | 62 | 26 | 15 | 19 | 19 |
| MP7 | 120 | 75 | 30 | 18 | 23 | 22 |
| MP5-SD | 112 | 70 | 28 | 17 | 21 | 21 |
| PP-Bizon | 108 | 68 | 27 | 17 | 21 | 20 |
| UMP-45 | 140 | 91 | 35 | 22 | 28 | 26 |
| P90 | 104 | 71 | 26 | 17 | 22 | 19 |
| Nova (pellet) | 104 | 52 | 26 | 13 | 16 | 19 |
| XM1014 (pellet) | 80 | 64 | 20 | 16 | 20 | 15 |
| MAG-7 (pellet) | 120 | 90 | 30 | 22 | 28 | 22 |
| Sawed-Off (pellet) | 128 | 96 | 32 | 24 | 30 | 24 |
| Galil AR | 120 | 93 | 30 | 23 | 29 | 22 |
| FAMAS | 120 | 84 | 30 | 21 | 26 | 22 |
| AK-47 | 144 | 111 | 36 | 27 | 34 | 27 |
| M4A4 | 132 | 92 | 33 | 23 | 28 | 24 |
| M4A1-S | 132 | 92 | 38 | 26 | 33 | 28 |
| SG 553 | 120 | 120 | 30 | 30 | 37 | 22 |
| AUG | 112 | 100 | 28 | 25 | 31 | 21 |
| SSG 08 | 352 | 299 | 88 | 74 | 93 | 66 |
| AWP | 460 | 448 | 115 | 112 | 140 | 86 |
| SCAR-20 / G3SG1 | 320 | 264 | 80 | 66 | 82 | 60 |
| M249 | 128 | 102 | 32 | 25 | 32 | 24 |
| Negev | 140 | 99 | 35 | 24 | 31 | 26 |
| Zeus x27 | 2000 | 2000 | 500 | 500 | 625 | 375 |

- An AK-47 head shot through a helmet costs the victim 17 armor.
- Falloff (chest, no armor, at 500 / 1000 / 2000 / 3000 HU): AK-47 35/34/33/31; M4A4 32/31/29/27; M4A1-S 35/33/29/26;
  AWP 113/112/110/108; Glock-18 25/21/15/11; USP-S 31/28/24/19; Desert Eagle 45/38/27/19; MAC-10 23/18/11/7;
  UMP-45 19 at 1000; Nova per pellet 18/12/6/3. (weapons-data.js · damageFor)

### 5.3 Table B — handling [CS2 unless noted]

Cycle = time between shots. No-fire = time from reload start before you can shoot (the reload length for magazine guns).
Mag-in = when the new rounds count (from empty in brackets).
Reserve: Bullets model (default) / Magazines model, in rounds.
Run / scoped speed in HU/s: GD literals, checked equal to CS2's weapons.vdata m_flMaxSpeed [CS2] (tests/gd-move-measure.mjs). Walk = 0.52 ×, crouch = 0.34 × run.
Recover = spray index wind-down in bullets per second [GD].

| Gun | Mode | Cycle ms | RPM | Mag | Reserve B / M | No-fire ms | Mag-in ms | Deploy ms | Run | Scoped | Recover |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Glock-18 | semi / burst | 150 (burst: 3 × 50, 500 a burst) | 400 | 20 | 120 / 60 | 2267 | 933 (1267) | 1000 | 240 | — | 5 |
| USP-S | semi | 170 | 353 | 12 | 24 / 24 | 2200 | 900 (1000) | 1000 | 240 | — | 5 |
| P2000 | semi | 170 | 353 | 13 | 52 / 52 | 2267 | 933 (1200) | 1000 | 240 | — | 5 |
| Dual Berettas | semi | 120 | 500 | 30 | 120 / 60 | 3767 | 2933 (2933) | 1000 | 240 | — | 5 |
| P250 | semi | 150 | 400 | 13 | 26 / 39 | 2267 | 933 (1200) | 1000 | 240 | — | 5 |
| Five-SeveN | semi | 150 | 400 | 20 | 100 / 40 | 2267 | 967 (1200) | 1000 | 240 | — | 5 |
| Tec-9 | semi | 120 | 500 | 18 | 90 / 54 | 2567 | 1433 (1433) | 1000 | 240 | — | 5 |
| CZ75-Auto | auto | 100 | 600 | 12 | 12 / 24 | 2733 | 1567 (1667); later reloads 1233 (1700) | 1833 | 240 | — | 5 |
| Desert Eagle | semi | 225 | 267 | 7 | 35 / 21 | 2200 | 767 (1033) | 1000 | 230 | — | 3 |
| R8 Revolver | hammer / fan | 500 / 400 | 120 / 150 | 8 | 8 / 16 | 2267 | 1967 | 1167 | 180 | 220 after a fan | 3 |
| MAC-10 | auto | 75 | 800 | 30 | 100 / 90 | 2567 | 1200 | 1000 | 240 | — | 15 |
| MP9 | auto | 70 | 857 | 30 | 120 / 60 | 2133 | 867 | 1200 | 240 | — | 15 |
| MP7 | auto | 80 | 750 | 30 | 120 / 90 | 3167 | 1433 | 1000 | 220 | — | 15 |
| MP5-SD | auto | 80 | 750 | 30 | 120 / 90 | 2967 | 2000 | 1000 | 235 | — | 15 |
| PP-Bizon | auto | 80 | 750 | 64 | 120 / 128 | 2433 | 1133 | 1100 | 240 | — | 15 |
| UMP-45 | auto | 90 | 667 | 25 | 100 / 75 | 3467 | 1533 | 1000 | 230 | — | 15 |
| P90 | auto | 70 | 857 | 50 | 100 / 100 | 3367 | 2000 | 1000 | 230 | — | 15 |
| Nova | pump | 880 | 68 | 8 | 32 shells | 467 (first shell) | intro 367, +1 per 433 (counted 300 in), outro 833 | 1000 | 220 | — | 5 |
| XM1014 | auto | 350 | 171 | 7 | 32 shells | 600 | intro 700, loop 600, add 333, outro 433 | 1000 | 215 | — | 6 |
| MAG-7 | pump, magazine | 850 | 71 | 5 | 32 / 15 | 2500 | 1067 | 1000 | 225 | — | 5 |
| Sawed-Off | pump | 850 | 71 | 7 | 32 shells | 467 | intro 400, loop 533, add 267, outro 800 | 1000 | 210 | — | 5 |
| Galil AR | auto | 90 | 667 | 35 | 90 / 140 | 3033 | 1167 | 1100 | 215 | — | 12 |
| FAMAS | auto / burst | 90 (burst: 3 × 75, 550 a burst) | 667 | 25 | 90 / 100 | 3300 | 1667 | 1000 | 220 | — | 12 |
| AK-47 | auto | 100 | 600 | 30 | 90 / 90 | 2467 | 1100 | 1000 | 215 | — | 12 |
| M4A4 | auto | 90 | 667 | 30 | 90 / 120 | 3067 | 1367 | 1133 | 225 | — | 12 |
| M4A1-S | auto | 100 | 600 | 20 | 80 / 60 | 3067 | 1367 | 1133 | 225 | — | 12 |
| SG 553 | auto, scope | 110 | 545 | 30 | 90 / 90 | 2767 | 1033 | 1000 | 210 | 150 | 12 |
| AUG | auto, scope | 100 | 600 | 30 | 90 / 90 | 3200 | 1400 | 1167 | 220 | 150 | 12 |
| SSG 08 | bolt | 1250 | 48 | 10 | 90 / 20 | 3700 | 2000 | 1000 | 230 | 230 | 4 |
| AWP | bolt | 1455 | 41 | 5 | 30 / 10 | 3667 | 2000 | 1267 | 200 | 100 | 4 |
| SCAR-20 | auto, scope | 250 | 240 | 20 | 90 / 40 | 3067 | 1533 (1467) | 1000 | 215 | 120 | 4 |
| G3SG1 | auto, scope | 250 | 240 | 20 | 90 / 40 | 4667 | 2667 | 1000 | 215 | 120 | 4 |
| M249 | auto | 80 | 750 | 100 | 200 / 200 | 5700 | 3733 | 1100 | 195 | — | 10 |
| Negev | auto | 75 | 800 | 150 | 300 / 300 | 5700 | 3833 | 1100 | 150 (75 firing) | — | 10 |
| Zeus x27 | 1 charge | 150 | — | 1 | recharges | — | — | 1000 | 230 | — | — |
| Knife | light / heavy | 400 / 1000 | — | — | — | — | — | 1000 | 250 | — | — |
| Grenades | — | — | — | — | — | — | — | 1000 | 245 | — | — |
| C4 | — | — | — | — | — | — | — | 1233 | 250 | — | — |

(weapons-data.js · CS2 cyc, dep, rl, reloadOf, CLASSIC_RESERVE; gd-reload-ref.js · RELOAD_REF; arena-move.js · SCOPED)

- Bullets-model reserves are CS2's pre-March-2026 counts, unverified against Valve files.
  Magazines-model reserves are [CS2] (max reserve × magazine). (weapons-data.js · CLASSIC_RESERVE)
- Unknown ids draw in: pistol 600, SMG 750, rifle 900, sniper 1050, shotgun 850, LMG 1100 ms. (weapons.js · DRAW_BY_KIND)

### 5.4 Firing

- Hitscan: bullets are instant (no travel time). The client's ray stops at the gun's reach and at the first wall it cannot pass.
  The shot trace is cut at 2000 u (13,000 HU). (weapons.js · fire)
- The next shot is due exactly one cycle after the previous one's due time, so a held trigger keeps exact cadence at any frame rate.
  A fresh click after a pause starts from the click. Up to 4 owed shots fire in one long frame. (weapons-data.js · nextFireAt)
- Semi-automatic: a click while the gun is not ready fires the moment it is ready, if still held. [CS2] Automatic fires while held. (weapons.js · button)
- A click fires at its own timestamp (sub-tick), no older than 100 ms. (weapons.js · clickAt)
- No shot while: drawing (deploy time), defusing, freeze / round not started / match over, lobby not started, paused, dead, or empty. (weapons.js · fire)
- Empty magazine: a dry click at most every 250 ms; with reserve the press starts a reload.
  A semi, pump or bolt gun that fires its last round auto-reloads one cycle later if still in hand. (weapons.js · fire)
- You can hit only with a weapon you own. (combat-logic.js · ownedWeapons)
- Random numbers are seeded by the shot number, so the host recomputes the exact same bullets. (weapons-data.js · shotRand)
- Burst fire (1.9.2): right click on the Glock-18 or FAMAS toggles burst mode, with CS2's hint "Switched to burst-fire mode" /
  "Switched to semi-automatic" [CS2 csgo_english] in the centre bar for 2 s [GD]. Bought and spawned guns start in their normal mode.
  A click in burst mode fires 3 rounds [CS2: resource/csgo_english.txt Attrib_HasBurstMode "3 Round Burst Option", CSGO_Item_Desc_Glock18 "three-round bursts"] m_flTimeBetweenBurstShots apart (Glock-18 50 ms, FAMAS 75 ms) [CS2];
  the next burst comes no sooner than m_flCycleTimeWhenInBurstMode after the burst's first round (Glock-18 500 ms, FAMAS 550 ms) [CS2].
  One burst per click: the FAMAS is not automatic in burst mode [WEB]. A burst stops when the magazine runs dry. Burst rounds use
  the burst's stats (Table C "burst" rows, CS2's second weapon mode) and its recoil table (5.6). A new toggle is ignored within 300 ms of the last one or while a burst fires [WEB].
  (gd-weapon-modes.js · BURST, burstSpanMs; weapons.js · toggleMode, fire)
- Silencer (1.9.2): right click on the USP-S or M4A1-S detaches or attaches the silencer. Bought and spawned guns have it on [CS2 default].
  The switch is CS2's first-person clip (silencer_attach_* / silencer_detach_*, 4.833 s at 30 fps) [CS2]: the mode changes at its
  WPN_SILENCER_ATTACH / _DETACH event — M4A1-S attach 3.433 s, detach 3.267 s; USP-S 3.367 s both [CS2].
  No shot, reload or inspect until then [GD: CS2's trigger lock is in its code, not its files]. The next switch is allowed once the mode has changed.
  Drawing another weapon (or dropping the gun, dying) before that moment cancels the switch: the gun keeps its old mode, on the host too (4.10), and the switch leaves no wait on it: drawn again, it fires after its deploy (5.9) [GD]. With the silencer off the gun uses
  CS2's silencer-off stats (Table C) and recoil table (5.6), sound (Weapon_USP.Single / Weapon_M4A1.Single with its distant layer), muzzle flash, tracers
  (M4A1-S every 3rd, USP-S every shot) and a muzzle 6.88 / 7.78 HU nearer (m_vecMuzzlePos0 vs Pos1) [CS2]; it is heard on the radar (10.1).
  Damage, armour penetration, range and cycle are single values in CS2's weapons.vdata, so they do not change with the silencer [CS2].
  The MP5-SD is built-in suppressed. (gd-weapon-modes.js · SILENCER; weapons.js · toggleMode, cancelSwitch; weapons-data.js · CS2 usps / m4s)
- The silencer and burst state are the host's: the pose asks for the mode of the gun in hand (shot.wm), the host stamps the switch
  on its clock and sends its own mode back to everyone (pose shot.wm, combat.wm). Hits are traced in the host's mode (4.10).
  The mode stays with the gun: dropped, it lies with it; picked up, the new holder has it; a bought gun and the pistol after a death
  start in the default mode. (combat-logic.js · poseMode, shotMode, weaponMode; arena-logic.js · dropFrom, pickup, buy; lan/room.mjs · /api/pose)
- What others see of a silencer (1.9.2 stage 2): another player's USP-S / M4A1-S, and one lying on the floor, is drawn without its silencer
  when the host has it off, with it when on (the pose's shot.wm; a dropped gun's ground item wm). CS2's world model weights the silencer to its own
  'silencer' bone, the part CS2 hides; GD's imported model has no bones, so the same triangles are split off at load by a rule read from CS2's model
  (a box and the UV cells of the gun's body there: 2648 of 18918 triangles on the USP-S, 2116 of 45372 on the M4A1-S) [CS2-derived: tools/cs2-fp/silencer_split.mjs].
  A model the rule does not fit is drawn whole, as before. The stand-in models' silencer cylinders hide the same way.
  The HUD's weapon slot, the kill feed and the death panel show CS2's usp_silencer_off / m4a1_silencer_off icons for a gun whose silencer is off
  (the slot: the host's mode; the feed and the death panel: the mode of the killing shot, stamped by the host as wm 0) [CS2: panorama/images/icons/equipment;
  CS2's player_death names that weapon usp_silencer_off / m4a1_silencer_off]. An older icon import without them shows the gun's own icon.
  (weapon-models.js · SILENCER_SPLIT, splitSilencer, gunMode; cs2-agents.js / avatar.js · setWeaponMode; multiplayer.js; arena-ui.js · ground, kfGun;
  gd-hud.js · slotIcon; combat-logic.js · feed / down wm; tools/import-cs2-killfeed.mjs · usps_off, m4s_off)
- Dual Berettas: one 30-round magazine, one 120 ms cadence; the "dual" flag does nothing. (weapons-data.js · WEAPONS elite)
- R8 primary: holding the trigger pulls the hammer; the shot leaves 234 ms after the press [CS:GO code value]. Letting go earlier fires nothing.
  Cycle 500 ms; a held trigger keeps cocking and firing. (weapons-data.js · REVOLVER.prepMs)
- R8 fan (right click): no hammer wait, automatic while held, cycle 400 ms, uses the second mode's spread and recoil.
  Host gate: 400 ms per fanned shot, 634 ms per primary. (weapons-data.js · cycAlt; combat-logic.js · r8Cycle)

### 5.5 Accuracy [CS2 model]

Values are in tangent units (0.01 = 1 unit off per 100 units of distance). Times in s.

- Each shot: one inaccuracy offset for the whole shot (radius = inaccuracy × random 0–1, any direction),
  plus each bullet's own spread offset (radius = spread × random 0–1). (weapons-data.js · shotOffsets)
- Shotgun pellets use a fixed pattern (centre, a ring at 0.55 × spread, an outer ring), offset as a whole by the seeded inaccuracy. (weapons-data.js · pelletPattern)
- Inaccuracy = min(1, penalty + movement term). (weapons-data.js · inaccuracyOf)
- Penalty floor: crouch value when fully crouched, stand value otherwise, ladder value on a ladder.
  Above the floor the penalty decays toward it by × 0.1 per recovery time. (weapons-data.js · accFloor, accuracyDecay)
- Recovery time: crouched or standing, blended from the first to the final value as the spray index goes over the "transition bullets". (weapons-data.js · recoveryTime)
- Each shot adds the "fire" value after the shot, so the first shot from rest has only the floor (+ movement).
  First shot standing still = stand + spread: AK-47 0.00641 + 0.0006; AWP scoped 0.002 + 0.0002; AWP unscoped 0.0808. (weapons.js · fire)
- Movement: from 34% to 95% of the current max speed the "move" value is added linearly; under 34% nothing (counter-strafing).
  Max is the scoped max when scoped (AWP scoped: accurate under 34 HU/s). (weapons-data.js · movePenalty)
- In the air (not on a ladder): jump value × k, with k = (√|vertical speed| − ¼√301.99) / (¾√301.99), clamped 0–2
  (least at the apex, up to 2 × falling fast), plus "jump apex" × (1 − k) — only the Desert Eagle's is non-zero (0.33155) [GD reading]. (weapons-data.js · movePenalty)
- Take-off sets penalty = max(penalty, stand) + jump-initial. A landing (within 0.2 s) sets max(penalty, stand) + land × landing speed. (weapons.js · update)
- Scoped accuracy starts only after the zoom time (AUG / SG 553 100 ms; snipers 50 ms per level).
  When scoping in, the penalty drops by the difference between the unscoped and scoped floors, so a re-scoped AWP is accurate at once [GD reading]. (weapons.js · scopedMode)
- The movement-spread multiplier in arena-move.js (× 1–6) is unused. (arena-move.js · moveSpread)

Table C — accuracy [CS2 weapons.vdata]. "Z" = the second mode (scoped; the R8's fan; 1.9.2: the Glock-18 / FAMAS burst and the USP-S / M4A1-S silencer on). Rec = recovery time (first → final).
Recoil magnitude ± variance per mode [CS2]: Glock-18 18 / burst 30 ± 5; FAMAS 20 ± 1 both; USP-S off 29 / on 23; M4A1-S off 25 ± 3 / on 21.

| Gun | Spread | Stand | Crouch | Move | Jump | Jump init | Land | Ladder | Fire | Rec stand | Rec crouch | Trans. bullets |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Glock-18 | .002 | .0056 | .0042 | .01 | .08787 | .09662 | .000185 | .137 | .056 | .2→.33 | .2→.33 | 0–5 |
| Glock-18 burst (Z) | .015 | .0056 | .003 | .01295 | .08787 | .09662 | .000185 | .11925 | .045 | .2→.33 | .2→.33 | 0–5 |
| USP-S silencer off | .0025 | .0049 | .00368 | .01387 | .09448 | .0966 | .000191 | .13832 | .071 | .3495 | .2913 | 3–10 |
| USP-S silencer on (Z, default) | .0015 | .0049 | .00368 | .01387 | .09448 | .0966 | .000198 | .1199 | .052 | .3495 | .2913 | 3–10 |
| P2000 | .002 | .0049 | .00368 | .013 | .09448 | .0966 | .000191 | .13832 | .05 | .3495 | .2913 | 3–10 |
| Dual Berettas | .002 | .007 | .00525 | .01785 | .15842 | .09586 | .000255 | .102 | .01116 | .525 | .4375 | 3–10 |
| P250 | .002 | .0091 | .00683 | .02 | .09296 | .09662 | .00019 | .138 | .05245 | .3454 | .2878 | 3–10 |
| Five-SeveN | .002 | .0091 | .00683 | .04 | .0897 | .09988 | .00019 | .138 | .025 | .2→.5 | .2→.5 | 0–5 |
| Tec-9 | .002 | .0049 | .00368 | .00381 | .07978 | .07117 | .000211 | .1206 | .045 | .391 | .315 | 3–10 |
| CZ75-Auto | .003 | .01043 | .0076 | .01341 | .09296 | .09662 | .00019 | .138 | .035 | .2425→.3454 | .2275→.2878 | 3–10 |
| Desert Eagle | .002 | .0042 | .00218 | .0481 | .04055 | .54882 | .000043 | .152 | .07223 | .8112 | .4499 | 3–10 |
| R8 primary | .00052 | .002 | .001 | .0065 | .05323 | .01865 | .00013 | .012 | .05 | .9→.8112 | .7→.4499 | 3–10 |
| R8 fan (Z) | .068 | .012 | .005 | .036 | .05323 | .01865 | .00015 | .035 | .055 | .9→.8112 | .7→.4499 | 3–10 |
| MAC-10 | .0006 | .0133 | .00998 | .01399 | .0333 | .03499 | .000069 | .03426 | .00476 | .3997 | .2855 | 2–5 |
| MP9 | .0006 | .009 | .008 | .02904 | .05 | .03728 | .000056 | .1489 | .0037 | .2579 | .1842 | 2–5 |
| MP7 | .0006 | .01 | .0085 | .01986 | .0596 | .05541 | .000115 | .05756 | .00218 | .4375 | .3125 | 2–5 |
| MP5-SD | .0006 | .01 | .0085 | .03 | .0596 | .05541 | .000115 | .05756 | .00218 | .4375 | .3125 | 2–5 |
| PP-Bizon | .001 | .014 | .0105 | .02757 | .03347 | .0459 | .00008 | .16965 | .00288 | .3316 | .2368 | 2–5 |
| UMP-45 | .001 | .01343 | .01007 | .02876 | .03725 | .04721 | .000085 | .04235 | .00342 | .35 | .25 | 2–5 |
| P90 | .001 | .01365 | .01024 | .031 | .09008 | .1046 | .000082 | .13217 | .00285 | .3721 | .2658 | 2–5 |
| Nova | .04 | .007 | .00525 | .03675 | .12631 | .1097 | .000236 | .07875 | .00972 | .4605 | .3289 | 2–5 |
| XM1014 | .038 | .007 | .00525 | .03603 | .13083 | .10038 | .000232 | .07721 | .00883 | .5066 | .3618 | 2–5 |
| MAG-7 | .04 | .007 | .00525 | .01599 | .05009 | .05264 | .000103 | .13426 | .01119 | .3997 | .2855 | 2–5 |
| Sawed-Off | .062 | .007 | .00525 | .0168 | .0577 | .05012 | .000108 | .036 | .00972 | .4605 | .3289 | 2–5 |
| Galil AR | .0006 | .00877 | .00658 | .12356 | .14978 | .10539 | .000256 | .11358 | .007 | .3→.5 | .15→.47 | 2–5 |
| FAMAS | .0006 | .00759 | .0055 | .09934 | .11039 | .09477 | .000205 | .1187 | .00605 | .25→.5 | .12→.48 | 2–5 |
| FAMAS burst (Z) | .0006 | .00369 | .00325 | .09934 | .11039 | .09477 | .000205 | .1187 | .00335 | .25→.5 | .12→.48 | 2–5 |
| AK-47 | .0006 | .00641 | .00481 | .17506 | .14076 | .10094 | .000242 | .14 | .0078 | .368→.506 | .3053→.4197 | 2–5 |
| M4A4 | .0006 | .0049 | .0041 | .13788 | .09727 | .09441 | .000192 | .111 | .007 | .3389→.466 | .2421→.3329 | 2–5 |
| M4A1-S silencer off | .0006 | .0049 | .0041 | .09288 | .0997 | .09677 | .000197 | .111 | .012 | .3389→.466 | .2421→.3329 | 2–5 |
| M4A1-S silencer on (Z, default) | .0005 | .0049 | .0041 | .122 | .0997 | .09677 | .000197 | .1137 | .007 | .3389→.466 | .2421→.3329 | 2–5 |
| SG 553 | .0006 | .00581 | .00381 | .13601 | .109 | .07879 | .000188 | .08366 | .00795 | .4529 | .3792 | 2–5 |
| SG 553 Z | .0003 | .00381 | .00305 | .13601 | .109 | .07879 | .000188 | .1388 | .0092 | .4529 | .3792 | 2–5 |
| AUG | .0005 | .0049 | .00368 | .13545 | .10599 | .10156 | .000208 | .11004 | .00729 | .4297 | .3055 | 2–5 |
| AUG Z | .0003 | .00368 | .00311 | .10545 | .10599 | .10156 | .000208 | .10004 | .00729 | .4297 | .3055 | 2–5 |
| SSG 08 | .00028 | .0317 | .02378 | .12345 | .00572 | .20872 | .000215 | .09549 | .02292 | .1421 | .0558 | 2–5 |
| SSG 08 Z | .00023 | .003 | .0028 | .12345 | .00572 | .20872 | .000215 | .09549 | .02292 | .1421 | .0558 | 2–5 |
| AWP | .0002 | .0808 | .0606 | .17648 | .13383 | .17286 | .000307 | .1365 | .05385 | .3454 | .2467 | 2–5 |
| AWP Z | .0002 | .002 | .0015 | .17648 | .13383 | .17286 | .0001 | .1365 | .05385 | .3454 | .2467 | 2–5 |
| SCAR-20 / G3SG1 | .0003 | .0258 | .01935 | .15048 | .15377 | .10769 | .000262 | .11639 | .01861 | .5443 | .3888 | 2–5 |
| SCAR-20 / G3SG1 Z | .0003 | .002 | .0015 | .15048 | .15377 | .10769 | .000262 | .11639 | .01861 | .5443 | .3888 | 2–5 |
| M249 | .002 | .0077 | .00534 | .15625 | .27947 | .11827 | .000398 | .13281 | .00356 | .8289 | .5921 | 2–5 |
| Negev | .002 | .01017 | .00763 | .15914 | .29223 | .11629 | .000409 | .13643 | .03 | .3→.1 | .25→.08 | 9–12 |
| Zeus x27 | 0 | .06 | .05 | .013 | .01 | 0 | .0001 | .01 | .05 | 0 | 0 | — |

(weapons-data.js · CS2 acc, accZ)

### 5.6 Recoil and spray

- Spray patterns are CS2's, made from weapons.vdata's recoil fields [CS2]: m_nRecoilSeed, m_flRecoilAngle ± m_flRecoilAngleVariance,
  m_flRecoilMagnitude ± m_flRecoilMagnitudeVariance (the scoped / second-mode values when scoped, and for the R8's fan).
  The weapon modes (4.10) spray with their own mode's table: the Glock-18 / FAMAS burst and the USP-S / M4A1-S silencer on take the arrays' [1]
  (recoilZ), semi-auto and the silencer off [0] — USP-S 23 on / 29 off, M4A1-S 21 ± 0 on / 25 ± 3 off, Glock-18 18 semi / 30 ± 5 burst. (weapons-data.js · CS2, recoilTable; weapons.js · fire zs)
  The host's spray bound covers both modes (bursts fired at 0.8 of their cadence stay inside it: tests/gd-weapon-modes.mjs). (weapons-data.js · punchBound)
- The recoil table: 64 entries [angle°, magnitude] per gun and mode, drawn from the Source engine's random stream
  (CUniformRandomStream, seeded with m_nRecoilSeed afresh for each mode) [WEB: Source SDK 2013 vstdlib random.cpp].
  Each entry draws its angle, then its magnitude, uniformly within ± the variance. On an automatic gun (m_bIsFullAuto) each entry
  after the first moves 55 % of the way from the last one to the new draw, and the first 4 magnitudes are × 0.75 → 1 (0.75, 0.8125,
  0.875, 0.9375). Semi-automatic, pump and bolt guns use each draw as it is. The index wraps after 64. [WEB: CS:GO recoil code and
  weapon_recoil_variance / _suppression_shots / _suppression_factor defaults; CS2 has no such cvars] (weapons-data.js · uniformStream, recoilTable, RECOIL)
- Each shot (after its bullets) pushes the aim punch's velocity by 2 × the entry's magnitude (weapon_recoil_scale 2 [CS2 whitelist names it; value WEB]),
  straight up turned by the entry's angle (positive angle = right: CS's Recoil() adds −sin·magnitude to the Source yaw, whose + is left) [WEB]. The first bullet from rest is exactly on the crosshair.
  The recoil index then moves on one bullet (capped at magazine + 2). (weapons-data.js · recoilShot)
- The punch always decays, firing or not, in fixed 1/128 s steps of the clock (the same at any frame rate) [WEB: CS:GO DecayAimPunchAngle]:
  first it shrinks along its own line, × e^(−8 × dt), then 18°/s × dt shorter (36°/s of the bullets' punch), never past the crosshair;
  then it moves by its velocity, which decays × e^(−4.5 × dt). (weapon_recoil_decay2_exp 8, _decay2_lin 18, weapon_recoil_vel_decay 4.5:
  CS:GO defaults; CS2's convar dump has no weapon_recoil_* cvar, so they are compiled in) (weapons-data.js · RECOIL_DECAY, recoilAdvance)
- Checked against CS2 [WEB: csstats.gg CS2 spray measurements, 22 Aug 2023]: spray height × width, GD / CS2 —
  AK-47 11.40° × 7.20° / 11.06° × 7.14°, M4A4 9.29° × 6.38° / 9.06° × 6.29°, M4A1-S (silencer on) 6.15° × 4.72° / 5.93° × 4.62°,
  Galil AR 7.57° × 7.19° / 7.31° × 7.06°, FAMAS 7.23° × 4.97° / 6.96° × 4.89° (all within 4 %; tests/gd-spray.mjs).
  The shapes: AK-47 climbs almost straight for 8 bullets (drifting a little left), swings right (bullets 10–16), then left (19–26), then right at the end;
  M4A4 climbs, goes a little left (8–11), then right (12–20), then left. [WEB: cs2pulse.com CS2 spray guides; the CS:GO-era wall-spray compensation tables agree]
- Spray size (max pitch° / max |yaw|° of a full-cadence magazine): see tests/gd-spray.mjs and weapons-data.js · sprayPattern (pattern, patternZ).
  The MP7 and MP5-SD have identical recoil fields and cadence in CS2, so they share one spray. The Negev (angle variance 0) climbs straight and levels into a beam.
  Bolt and pump guns (and the autosnipers at 250 ms) are back near the crosshair by their next shot: their kick is felt per shot.
- Bullets land at the full aim punch; the camera follows only 45 % of it, so a spray climbs above the crosshair.
  [WEB: CS:GO view_recoil_tracking 0.45; CS2 has no such cvar and the install cannot show the value] (weapons-data.js · RECOIL.view)
- Visual view punch (camera only, never bullets): 0.055 × recoil magnitude, capped at 4° [GD], decays at 18/s [CS2 view_punch_decay 18]. (weapons-data.js · viewKick)
- Recoil index wind-down: after cycle × 1.1 with no shot (bolt and pump guns: 60 ms) the index winds down at the Recover rate in 5.3
  [GD]; bolt and pump guns wind down one step per 0.6 cycle. (weapons-data.js · RECOIL_REST, recoilRest)
- Switching weapons or respawning drops the punch and its velocity (5.9). (weapons.js · resetAim)

### 5.7 Scopes

- SG 553 and AUG: one zoom level (FOV 45). SSG 08: 40 → 15. AWP: 40 → 10. SCAR-20 / G3SG1: 40 → 15. [CS2 m_nZoomFOV]
  Right click cycles unscoped → level 1 → level 2 → unscoped. (weapons-data.js · zoom; weapons.js · button)
- Scoped camera vertical FOV: 45 → 34.5°, 40 → 30.5°, 15 → 11.3°, 10 → 7.5° (unscoped 73.74°).
  Scoped mouse sensitivity × zoom / 90. (weapons-data.js · zoomVfov, zoomSens)
- AWP and SSG 08: firing drops the scope; with Auto re-scope on (default) it comes back to the same level at 0.9 × cycle
  (AWP 1310 ms, SSG 08 1125 ms). Right click during the bolt cancels an automatic re-scope, or asks for one when the setting is off. (weapons.js · rescope)
- Reloading or switching unscopes; you cannot scope while reloading. (weapons.js · reload, equip)
- AWP, SSG 08, SCAR-20 and G3SG1 hide the gun model when scoped; AUG and SG 553 do not. [CS2] (weapons-data.js · hz)
- A kill with a zoom gun while unscoped is marked "no-scope". (weapons.js · fire)

### 5.8 Reloads and ammo

- R reloads a firearm with a non-full magazine and reserve > 0. Otherwise a fresh R inspects.
  Zeus, knife, grenades and C4 cannot reload. (weapons.js · reload)
- Magazine guns: no shot until the No-fire time; rounds count only at the mag-in moment (the empty-reload moment if the magazine was at 0).
  Switching away after mag-in keeps the full magazine; before it, nothing changes. (weapons.js · seatMag)
- CZ75-Auto: its first reload (reserve still full) uses the spare-magazine timing; later ones 1233 ms (1700 from empty). (weapons-data.js · magInMs)
- Shotguns except the MAG-7 load shell by shell: intro, one shell per loop, outro.
  A click with at least one shell loaded after the first-shell time (Nova / Sawed-Off 467 ms, XM1014 600 ms) fires and ends the reload.
  The MAG-7 reloads a whole magazine. (weapons-data.js · reloadOf; weapons.js · seatShells)
- Reserve model (host setting): Bullets (default) — a reload moves only the missing rounds;
  Magazines (CS2 since March 2026) — a reload takes a full magazine from the reserve and the rounds left in the old one are lost
  (source: press reports, not Valve files). Shotguns use a shell pool in both. (weapons-data.js · RESERVE_MODES, MAG_DROPS_REST)
- A reserve-model change applies at once in the lobby, warmup and Practice (refilling every gun), from the next round in Defuse, from the next match in Deathmatch. (combat-logic.js · applyReserveNext)
- The host accepts a reload's completion only once the earliest mag-in has passed on its clock, less 600 ms slack. (combat-logic.js · takeReload)
- Spawn, new round and Deathmatch respawn refill every carried gun. (combat-logic.js · refillAll)
- Practice: infinite magazine and / or infinite reserve (9.3). (combat-logic.js · takeShots)

### 5.9 Switching, deploy and inspect

- No shot, slash or throw until the deploy time ends (5.3). Deploy = CS2's m_flDeployDuration [CS2] (weapons-data.js · deployMs; weapons.js · DRAW_MS)
- No zoom (right click) while the weapon is being drawn: the deploy holds the secondary attack too. [GD] (weapons.js · button)
- A switch never shortens a cycle. Each weapon keeps its own next-attack time while it is holstered, and the draw comes on top:
  next shot = the later of (last shot + cycle) and (draw start + deploy). So an AWP quick-switched straight after a shot
  (out and back in 60 ms) fires at 1455 ms (its cycle), not at 1327 ms (60 ms + its 1267 ms deploy); an SSG 08 at 1250 ms, not 1060 ms.
  Switched back later, the deploy is the wait. Death, a respawn and a new round forget the kept times.
  [GD]: the conservative reading of "Q must not bypass the cycle"; CS2 itself not measured (no CS2 client on this machine). (weapons.js · equip cyc, readyAt)
- The host refuses a numbered hit that comes sooner than 80 % of the cycle (less 25 ms) after the last numbered hit of the same weapon,
  on the shooter's clock. A switch between the two shots changes nothing there. (combat-logic.js · combatApply 'Too fast')
- A bolt-action re-scope: a scoped AWP / SSG 08 shot unzooms (m_bUnzoomsAfterShot [CS2]) and zooms back after 90 % of the bolt if auto re-scope is on.
  Right click during the bolt (this weapon's own cycle) cancels that, or asks for one when it is off. Switching away cancels it: the weapon comes back unscoped. (weapons.js · fire, button, equip)
- Weapon keys [CS2 commands: slot1–slot11, lastinv, invprev, invnext; labels from csgo_english]:
  1 primary · 2 pistol · 3 knife (again: the Zeus) · 4 grenades (cycle) · 5 bomb · 6–0 each grenade · Zeus x27 (CS2 slot11, unbound) ·
  Q last weapon used · wheel up previous weapon · next weapon (unbound). All are rebindable in Settings → Keyboard & Mouse.
  CS2 puts invnext on wheel down; GD keeps wheel down on Jump, so the next weapon starts unbound and the wheel only moves the other way. [GD] (input.js · ACTIONS)
- Q (lastinv) switches to the weapon you held before the one in hand. That memory moves on every switch:
  keys, the wheel, Q, a pickup or buy that draws the item, a grenade's auto-return and the bomb. [CS2] (weapons.js · equip lastInv; lab.js)
- If that weapon is gone (dropped, thrown, sold, died with it), Q goes to the primary, else the pistol, else the knife,
  skipping the one already in hand. A grenade remembered and gone: another grenade if you still have one (the next kind in slot order). (weapons-data.js · lastInvPick, bestPick)
- The previous / next weapon (invprev / invnext) steps through what you carry in slot order, wrapping:
  primary, pistol, knife, Zeus, each grenade kind (two flashbangs one stop), bomb. One step per wheel notch;
  within a scroll burst one step per 100 px. A held key switches once. (weapons-data.js · invStep; lab.js)
- Dead or spectating, Q, the wheel's previous / next weapon and the slot keys switch nothing (no hands to switch; Q's memory stays as it was). [CS2] (lab.js · keydown)
- Switching resets the aim state (penalty, spray index, aim punch and its velocity, R8 hammer / fan), unscopes,
  and cancels inspect, a knife swing, a re-scope, a half-pulled grenade (pin back, nothing thrown) and a reload (a seated magazine is kept). (weapons.js · equip, resetAim)
- After a grenade throw (450 ms), another of the same kind is drawn if you have one, else the last weapon you held that was not a grenade or the bomb,
  else the primary, then the pistol, then the knife. The same goes when the bomb is planted or a weapon in hand is dropped by the host.
  That return is a switch, so Q afterwards goes back to grenades only if you still have one. (weapons.js · fallback, equip)
- Inspect (F) has no gameplay effect; the host is not involved (purely your own view and sounds). (weapons.js · inspectPress)
- Every weapon plays CS2's own inspect clips at their own length, with CS2's weighted variants, re-rolled on every press [CS2 view-model graphs,
  viewmodel_inspects / knife graphs; clips from the imported sets]. Lengths (s; weights): AK 4.57 / 7.60 (5 : 1); Deagle 5.67 / 8.50 spin (2 : 1);
  Glock, USP-S, P2000, P250, Five-SeveN, CZ75, Zeus 6.43; Tec-9 4.83; Dualies 4.60; R8 5.83; M4A4, M4A1-S, SSG 08, SCAR-20 5.30; AWP 5.00; G3SG1 4.40;
  Galil 4.57; FAMAS, AUG, SG 553, Bizon 4.33; MAC-10 5.27; MP9 7.33; MP7 6.67; MP5-SD 7.67; UMP-45 6.83; P90 5.33; Nova 5.60; XM1014 4.57; MAG-7 4.23;
  Sawed-Off 5.77; M249, Negev 6.87; default knives, Bayonet, Flip, M9 6.20; Karambit 4.87; Butterfly 4.10 / 4.50 / 4.87 (2 : 1 : 1); Talon 4.87 / 2.70 (1 : 1);
  Stiletto 4.00 / 5.00, Skeleton 6.13 / 2.27, Nomad 5.00 / 6.20 (2 : 1); HE 5.80 / 3.00, flashbang 5.80 / 4.43, smoke 7.07 / 3.07, decoy 7.03 / 4.03,
  molotov 5.37 / 4.77, incendiary 5.27 / 3.53 (2 : 1); C4 4.10 / 4.10 / 3.87 (2 : 1 : 1). GD's baked MAG-7 and Skeleton lookat02 end one frame short (4.20, 2.23) [GD].
  Every inspect clip has its Intro / Loop / Outro marks. Blends, block windows, the draw / fix versions: (fp-view.js · INSPECT_PROFILES, inspectVariants)
- F again while an inspect plays restarts it (1.9.3): back to the start with a new weighted roll, crossfaded from the pose on screen — 0.30 s
  InOutQuad; the Butterfly and Talon 0.20 s, a press during that 0.20 s dropped (not forcible); the Karambit 0.20 s [CS2: the blends and
  forcibility are viewmodel_inspects' ForceRestart (action_inspect and action_reset) and the knife graphs' Restart; WEB / GD: that each F
  key-down raises action_reset is game code, not in the install — the owner's spec; an earlier GD note had tapping keep the Deagle's
  spin going]. No inertialization: the install has only these eased crossfades. F held is the loop
  gate: at WPN_INSPECT_OUTRO the clip goes back to WPN_INSPECT_LOOP until F is let go, then its outro plays [CS2: inspect_should_loop;
  that it means "F held": WEB]. A press inside a WPN_BLOCK_INSPECT window is ignored; one in a draw's or a shot's block window waits for its end.
  F in the last 0.15 s of a reload or a knife swing is kept and starts the inspect as that clip ends; earlier in a reload F does nothing
  [WEB: the owner's spec; the install has no rule]. (fp-view.js · INSPECT_REPRESS, INSPECT_BUFFER)
- Inspect sounds are the clips' own CS2 events at their frames, heard only by you and whoever watches you in first person [CS2: ClientOnly,
  "localplayeronly" on 129 of 140 event names]. An event with a length stops when it ends unless it may continue past it; and any event
  with a length, continuing or not, stops when the inspect is cut (F again, a reload, a switch) before its interruption threshold × its
  length; both faded over 0.05 s [CS2: the event's m_flDuration, m_bContinuePlayingSoundAtDurationEnd, m_flDurationInterruptionThreshold —
  independent fields: 122 of the 262 inspect events with a length continue yet have thresholds 0.3–0.9; reading the threshold as the
  cut point GD; the fade WEB]. One-shots play out. At most 8 such voices are tracked (CS2's tables reach 5); a 9th lets the oldest
  go by the same cut rule [GD]. (fp-sounds.js · createClipChannel)
- Hand IK (1.9.4): both hands stay on the weapon through every crossfade — an inspect's start and end, F again, E / G, a reload or
  a shot cutting in, an inspect started during a draw. After the clips, the left hand is put on the weapon's left-hand target, then
  the right hand on its right-hand target (place and turn). The targets ride on the weapon and blend with it, so in a crossfade the
  hands follow the gun instead of drifting off it [CS2: animation/graphs/viewmodel/viewmodel.vnmgraph — LeftHandIK, a Two Bone IK on
  hand_L to the bone wpnHand_L, 0.2 s blend, enabled unless the event WPN_DISABLE_LEFT_HAND_IK is on; then RightHandIK, hand_R to
  wpnHand_R, 0 s blend, always on; wpnHand_L / _R are children of the clip skeleton's wpn bone keyed to each hand's own pose in every
  clip (all 104 inspect clips: within 0.06 cm), so a clip played alone looks as made]. The left hand's IK is off [CS2]:
  - on every knife, the whole time: the KnifeGraph state of every knife variation (default CT and T, Bayonet, Bowie, Butterfly,
    Classic, M9, Gut, Huntsman, Flip, Navaja, Falchion, Survival, Talon, Paracord, Nomad, Skeleton, Stiletto, Ursus, Kukri,
    Karambit) carries WPN_DISABLE_LEFT_HAND_IK as a state event (entry, fully in state and exit all on); only the Shadow Daggers'
    has none (not in GD). LeftHandIK's event condition is Or / SearchAll, so a knife's left hand goes where the clips put it,
    crossfades too; its right hand is still IK'd. A gun drawn after a knife takes its left hand's IK back over 0.2 s (the state's
    exit) [CS2; the blend time GD]. GD makes no left target on a knife set [GD].
  - inside a clip's own WPN_DISABLE_LEFT_HAND_IK event: the Deagle's flips, 0.30–5.00 s of lookat01 and 0.27–5.10 s of lookat02,
    blended out and back in over 0.2 s (the only clip events of the kind in the 412 CS2 clips GD's sets use).
  GD's sets have no wpnHand bones: they are made when a set loads, from each clip's own frames — keyed wherever the weapon's or the
  arm's chain has a key (not only the hand's own: the Smoke, Flash and Decoy hold their left arm on 2 keys while the gun moves), and
  halved down to 1/8 of the gap wherever a straight blend between two keys would leave the hand more than 0.03 cm / 0.2° off the
  clip's own pose [GD]. Each frame the arms are put back to the clips' pose before the clips run again (three.js writes a bone only
  when its value changes, so a bone a clip holds still kept the IK's last pose) [GD]. The arm GD draws is one straight piece
  (arm_upper is rigid on arm_lower in every CS2 clip; CS2's real upper arm, armUpperShoulder, is not in the sets), so it is turned
  about its root and slid to reach, where CS2 bends about its shoulder: the hands land where CS2's do, the arm's far end may sit
  differently in a blend [GD]. Measured on all 53 installed sets (69 inspects) against 1.9.3 (gd-plans/b16/inspect/r3): a hand's
  worst distance from its grip in a blend went from 49.9 cm (Sawed-Off, F again) to 0.00 cm; a clip played alone stays on CS2's
  clip within 0.03 cm (the 1.9.4 draft: up to 64 cm on the Smoke's left hand); a knife's left hand is where 1.9.3 and CS2 put it
  (the draft pinned it, up to 53.8 cm off). The arm's root moves up to 41 cm from 1.9.3's in a blend (Sawed-Off F again late in
  its inspect, the left arm back from hanging below the view); over 43 000 measured blend frames the far end of the sleeve came
  into a 16:9 view where 1.9.3's did not on 2 (that one case, about 33 ms) [GD].
  (fp-view.js · addHandTargets, handIK, handIKRestore, leftIKOffState, NO_LEFT_IK; tools/cs2-fp/export_missing.py · windows: noLeftIK)
- Sway (look lag), the walking bob and breathing act on top of an inspect, after its clip [WEB / GD: not in CS2's graphs]. (fp-view.js · update; weapons.js · update)
- R with a full magazine, or with no reserve, is a fresh inspect press on a gun (not the Zeus, a knife, a grenade or the C4); a held R never is. (weapons.js · R_INSPECTS_WHEN_FULL)
- Ends an inspect at once: a shot, a knife swing, scoping in (0 s cut), a reload, a weapon switch (number keys, Q, the wheel's invprev / invnext — a 0 s cut, the new weapon's draw takes over), a grenade's pin,
  a mode switch (right click: Glock-18 / FAMAS burst, USP-S / M4A1-S silencer — the item's Inspect → Idle blend; a secondary attack, as fire and scope [GD]),
  dropping the item (G), use (E: pick up, door, defuse) [GD: the owner's CS2 list], the plant or the defuse starting. Moving, walking, crouching, jumping and landing never end it. (weapons.js · endInspect, cancelInspect, equip, toggleMode; lab.js · adrop, ause)
- Inspect works in freeze time (only firing is blocked there). No inspect while planting, while defusing, while E is held at the bomb, or while a silencer goes on or off. Dead or spectating, E and G end nothing (no hands). (weapons.js · inspectPress, busy; lab.js · adrop, ause)
- Your skin and its name tag stay on the weapon through every inspect. The name plate hangs at each weapon model's own "nametag" attachment
  [CS2: weapon .vmdl m_attachments]; it is GD's own model of CS2's size, its face painted only when the name changes (Low / Medium / High:
  paint size and material). No StatTrak™ counter module and no ERROR! display: StatTrak™ is removed in 1.9.4 at the owner's decision [GD].
  (gd-vm-modules.js · ATTACH, STATTRAK, refreshModules)

### 5.10 Knife

- Every knife skin is the same weapon; the choice is only a look. [CS2: identical vdata] (gd-knives.js)

| Attack | Front | Chained (within 400 ms of the last attack's end) | Backstab | Cycle | Reach |
|---|---|---|---|---|---|
| Light (left) | 40 | 25 | 90 | 400 ms | 64 HU |
| Heavy (right) | 65 | — | 180 | 1000 ms | 48 HU |

(weapons-data.js · KNIFE)

- Each attack locks both buttons for its cycle. (weapons.js · attack)
- Fixed damage: no head multiplier, no falloff. Zone is head or chest only. Armor applies with ap 0.85
  (chest always covered with a vest; head only with a helmet). A 40 slash into a vest = 34; a 180 backstab into a vest = 153. (combat-logic.js · combatApply)
- Backstab: attacker within 61.6° behind the victim's facing (dot > 0.475). (weapons-data.js · KNIFE.backDot)
- Client reach: along the aim; if nothing is on the line, the body nearest the crosshair within 16 HU of the line, never round a wall.
  The hit is decided the moment you click. (weapons.js · knifeHit)
- Host check: horizontal distance ≤ reach + hull + 3.5 u (light ≈ 103 HU, heavy ≈ 87 HU);
  target ahead within ~70° (dot > 0.34), anything ahead within 6 u; no wall between the chests;
  attacks of one kind no faster than 0.6 × cycle ("Too fast"). (combat-logic.js · knifeCheck)
- Knife: kill reward $1,500, deploy 1000 ms, run speed 250 HU/s, tag 0.3 / 0.3, cannot be dropped.
- The knife breaks glass and breakables (40 slash, 65 stab). (weapons.js · knifeHit)

### 5.11 Zeus x27

- $200, kill reward $100, one per player ("You already have a Zeus x27"), slot 3 (press 3 with the knife out). (weapons-data.js · ZEUS)
- 500 damage, armor ratio 2: armor takes nothing and is not worn, so any hit kills. Range 120 HU; nothing past it.
  Penetration 0: no wallbangs. Host range gate: reach × 1.15 + 4 u. (weapons-data.js · CS2.zeus; combat-logic.js · combatApply)
- One charge. After firing it stays with you and recharges 30 s later on the host's clock [WEB-depot mp_taser_recharge_time 30, "Determines recharge time for taser"; competitive sets nothing else].
  It recharges only for a living holder. A dry click never restarts the timer. Not charged: a "not ready" sound instead of a shot. (weapons-data.js · rechargeMs; combat-logic.js · combatTick)
- A Zeus spent up to 2000 ms before its hit arrives still counts for that hit. (combat-logic.js · ZEUS_HIT_MS)
- It can be dropped with its charge or remaining recharge time. A fired Zeus cannot be refunded. (arena-logic.js · drop, refund)
- Accuracy: stand 0.06, crouch 0.05, spread 0. Run speed 230 HU/s. Deploy 1000 ms.

### 5.12 Glass and breakables

- A bullet crossing glass, a vent grate or a breakable breaks it (damage = gun damage × pellets). (weapons.js · fire)
- Breakables take 1–500 per hit and break at their health; glass breaks on any hit. (arena-logic.js · 'break')
- 1.9.4 doors' looks: each door is drawn in its entity's rendercolor (Cache's 101 161 191 blue, Nuke's 223 149 32 /
  255 153 0, Inferno's 161 74 74, Overpass's 117 134 93). [CS2: the entity lump] A door the look's export baked no light
  for (its vertex light a flat 1.0 — Cache's) takes, per corner, the baked light of the nearest fixed surface facing the
  same way within 0.8 m: a light-mapped surface read in the light map at its triangles' middles (rgb^2.2, sun reach from
  the sun mask), a vertex-lit one at its corners; CS2 lights doors from its light probes. [GD] (gd-door-look.js ·
  tintDoor, lightUnbaked)
- A breakable door's damage models take, per corner, the whole door's baked light at the nearest point of the whole
  door's surface facing its way (triangles whose corners' normals are within 60° of its own), interpolated across that
  triangle as the whole door draws it (rgb and the sun's reach); a corner nothing near faces like (a hole's rim) takes
  the nearest triangle's. The leaf is about 2 HU thick and Overpass's is sunlit on one side: by the nearest corner by
  position its sunny face went near-black at damage1; by the nearest facing corner the sun's spread broke into a dark
  wedge. Each stage mesh is lit in a task of its own at the map's load (about 10–15 ms each). [GD]
  (gd-door-look.js · lightFrom, doorStages)
- 1.9.4 breakable doors. A CS2 door breaks when its model has damage models (door_options damage1 … damage4): all four of
  Nuke's doors (metal_door_001_br), Overpass's bathrooms door (metal_door_112) and Inferno's wooden door
  (break_wooden_door_01). [CS2: the models' keyvalues] Cache's door never breaks: its model has none and the map sends it
  SetUnbreakable on spawn. [CS2: the entity lump] Doors of GD's own maps never break. (gd-doors.js · doorBreakOf)
- Health 1000 (prop_data base Door.Standard). A bullet takes its damage × 1.0, an HE × 1.5, a knife × 1 (CS2's knife is
  DMG_SLASH, which Door.Standard has no multiplier for). [CS2 scripts/propdata.vdata; Source SDK GetBreakableDamage] A
  bullet's damage is what it has where it meets the door: the gun's, × its range modifier per 500 HU, less what walls and
  doors before took off it (wallbangs). Each pellet counts; a pellet meets a door once. Each pellet is its own hit,
  counted one after another (a shotgun's blast is several damage events [CS2]): a pellet that takes the door to damage4
  leaves the rest of the blast doing nothing. A bot's shotgun the same. (weapons.js · doorHit; arena-logic.js ·
  hurtDoorHits, hurtDoor, shotGlass)
- The host checks a player's door hit [GD]: never from the dead; with a gun they own and hold (the pose's gun, or the
  one its newest shot names; with no pose yet, the strongest they own); a bullet hit at most the gun's pellets, each at
  most the gun's damage; a knife hit (slash) at most 65 (the heavy stab), within 7 units; and no faster than the gun
  fires — per player and door a burst of 12 hits, one more back each cycle (the gun's rateMs; the knife's 400 ms).
  Anything else is refused. (arena-logic.js · doorHits)
- Damage models: whole above 800, damage1 at 800 or less, damage2 at 600, damage3 at 400, damage4 at 200 (four models
  spread evenly over the health). [GD: CS2's files do not say where the models change]
- Each damage model is the leaf with more of it shot away (Nuke's: none at damage1, ≈ 15 × 12 HU at damage2,
  ≈ 35 × 24 at damage3, ≈ 36 × 63 at damage4). Bullets, sight lines, the knife and grenades go through the hole; a
  player never fits through it (the biggest has no 32 × 54 HU space), so bodies are stopped by the whole door until it
  breaks. The hole turns with the door when it swings. [CS2: each stage model's collision, tools/maps/door-holes.mjs →
  cs-maps/cs2-door-holes.js, 4 HU cells] (arena-maps.js · mapBoxes, applyMapState)
- damage4's own prop_data has dmg.bullets 0: at damage4 bullets do nothing more, so guns alone never remove a door —
  an HE or the knife finishes it. [CS2: the stage models' prop_data; GD reading: the door takes its current model's
  multiplier] At 0 the door is broken: gone, the doorway open to everyone and to bots' paths; its double-door leaf stays.
- A door stands whole and shut from the map's build, before the round's first map state: what reads the boxes first
  (grenade lineups, the practice tools, a guest before its first frame) meets the shut door. [GD] (arena-maps.js · mapBoxes)
- The knife at a damaged door: its swing is a line first; when the line meets nothing in reach (through damage4's hole),
  a hull ±16 × ±16 × ±18 HU along the same reach, the nearest door, pane or vent it meets taking the blow — so a swing
  at the hole still hits the rim and finishes the door. [WEB/Source SDK CKnife::SwingOrStab: TraceLine, then TraceHull
  with head_hull ±16/±18; GD: the hull as 12 rays on its edges] (weapons.js · knifeHull)
- Each stage change and the break throw shards from the door (GD's shards; CS2 throws the old model's break pieces).
  Without the damage models imported (node tools/import-cs2-doors.mjs) the whole door stays drawn at every stage; its
  holes are there all the same. (gd-door-look.js)
- Bots' bullets hurt doors the same way. The host keeps each door's health (the map state's hp); every page draws the
  stage from it, and a late joiner gets it with the map state. (arena-logic.js · shotGlass, hurtDoor)

### 5.13 Bots' guns (host)

- Bots do not trace bullets. Each shot hits with probability
  clamp(skill × aim × (1 − distance / (legacy range × 1.3)) × (0.3 for a shotgun beyond 40 u), 5%, 90%). (arena-logic.js · bot fire)
- Hit zone: head with the difficulty's share (easy 3%, normal 6%, hard 12%), then chest up to 55%, stomach up to 80%, legs the rest.
  Damage uses hitDamage with horizontal distance. (arena-logic.js · DIFFICULTY)
- Shotgun hits land 1 + floor(random × pellets × 0.6) pellets in one zone, armor applied once. (arena-logic.js)
- Bots need a clear line of sight (smoke included), so they never wallbang. Their bullets break glass on the line. (arena-logic.js · sees, shotGlass)
- Bots fire only within 0.12 rad of the target, after react + (1 − skill) × 300 ms, and no faster than cycle × 1.6 (automatic) or × 1.1 (others).
  They stop to reload and cannot fire while flash-blinded. (arena-logic.js · bot fire)
- Bots pick up a better gun they walk over (an AK-47, M4A4 or AWP within 4 u on their floor instead of anything else); the old one drops there. (arena-logic.js · BOT_UPGRADE)
- With no reserve, a bot falls back to its side's pistol. (arena-logic.js · botReload)

### 5.14 How weapons look (client-side; nothing on the wire)

- Materials (1.9.2): first- and third-person guns use CS2's own PBR maps — colour, normal and an ORM (AO red, roughness green, metalness blue) —
  read from each gun's CS2 material (weapons/models/…/materials/*.vmat_c: csgo_weapon's TextureColor, TextureNormal, TextureRoughness,
  TextureMetalness, TextureAmbientOcclusion) [CS2]. Before 1.9.2 the Galil AR, SG 553, SSG 08, MAC-10, UMP-45, P90, MP5-SD, XM1014, Nova, M249,
  Five-SeveN and the HE, flash and smoke grenades had no roughness / metal map (a flat metalness 0.3 / roughness 0.5), the Glock-18's and P250's world
  pictures were a 16 px single colour (the Glock's first-person picture too), and the G3SG1, MAG-7, P2000, Sawed-Off, SCAR-20 and Zeus had a
  one-colour normal map. The R8 Revolver's imported picture (world and first person) was laid out for CS2's second UV set while its mesh — CS2's
  body_hd — draws with the first, so it showed scrambled; it now has CS2's weapon_pist_revolver colour, ORM and normal (the tool checks that a
  picture fits its own UVs: the colours on both sides of every UV seam must agree, seamFit). Made on the host's computer from the CS2 install into the app's data folder (tools/cs2-fp/weapon_pbr.mjs); a first-person
  set gets them only while its own picture is unchanged. The world model's ORM is also its AO now. The Glock-18 on the ground and in other hands is
  CS2's own mesh (weapon_pist_glock18, 15 263 triangles), held at CS2's hand bone moved as the other CS2 pistols' grips sit from theirs
  (2.3 cm up, 2.9 cm back) [GD].
  (fp-view.js · fpPbr, gunOrm; weapon-models.js · loadReal, loadRealWeapons)
- Wear: a CS2 finish's wear removes its paint where the finish's wear rank is below the wear value and roughens it (a CS2 finish's own bake) [CS2];
  under the paint the gun's own CS2 colour, metal and roughness show. (skin-render.js)
- View model: drawn with CS2's viewmodel_fov, 68 by default [GD measured against a CS2 picture] (vertical: 53.7°); console `viewmodel_fov 54–68`
  changes it at once (out of range: clamped) and keeps it on this computer [cvar CS2; range WEB]. Your own gun, knife and gloves are lit by the
  map's light probes (SH9, 4 nearest blended) [GD]. (weapons-data.js · VM_FOV, setViewmodelFov; gd-console.js; gd-vm-probes.js)
- Daylight on your own view model (1.9.4): under the open sky (a ray straight up from your gun through the map is clear) your
  gun's diffuse light is ×16 (×18 until fix round 5, which drew Mirage's A site 10–25 % over CS2; 1.9.4 fix: at ×5 the paint's wood and plain paints stayed at about their albedo — Gold
  Arabesque's wood V .45 for CS2's .76 — while its metal took the map's light) and its satin metal's reflection of the map's light ×2.9 (×3.5 until fix round 5; that light taken grey of its own
  brightness), and where a ray toward the map's sun is clear the map's own sun lights it (×2, its colour and direction);
  your arms and gloves take a gentler ×2 and half that sun, and the gun's chroma is ×1.2 after the map's grade (its filmic
  curve greys bright colours). 1.9.4 fix round 5, under the open sky: a cool painted metal (blue over red: AWP | Gungnir)
  is drawn ^ 2.2 and ×1.3 chroma — CS2 shows Gungnir's blue H 214 S .77 V .53 (the owner's screenshot, the game's own blue
  pixel class), GD drew H 208 S .53 V .69 — golds and chromes untouched; the extra daylight diffuse is warm (the sun's colour
  at the light's brightness: under Dust II's blue sky Gold Arabesque's wood drew lavender-pink) [GD measured against CS2 pictures].
  Only a CS2 finish's paint takes this (a gun's own unpainted metal and polymer, and a gun
  with no finish, look as before). Indoors and in shade: as before. Chosen against the owner's
  CS2 screenshots on Mirage's A site [GD measured against CS2 pictures: AWP | Gungnir's blue H 207 S .59 V .69, AK-47 |
  Gold Arabesque's receiver H 54 S .35 V .79, its wood H 24 S .36 V .75]. The map's auto exposure reads your gun and arms
  as they would be without that daylight, so the map draws as bright as before whatever you hold or where (measured
  1.3–1.7 % darker on Mirage's A site, Low and Medium, against 1.9.3's code — fix round 5: the gun's edge pixels, half gun
  half map, are read with the daylight) [GD]. A daylit painted pixel brighter than a luminance of .4 (linear) rises at half
  the rate, hue kept (fix round 5: AWP | Desert Hydra burned white on Mirage) [GD].
  (skin-render.js · FP_DAY, FP_DAY_REFL, FP_SUN_K, FP_ARMS, FP_VIVID, fpExpoMark; fp-view.js · armsShader; gd-exposure.js · DOWN_FS)
- Anodized CS2 finishes (paint styles 4–6: Doppler phases 1–4, Ruby, Sapphire, Black Pearl, Gamma Doppler phases 1–4,
  Emerald, Marble Fade, Fade, the anodized gun finishes) are coloured chrome: sharper reflections, highlights burning to
  white, deep colour where they reflect the dark, a chrome studio in your hand (strip lights, dark floor), and CS2's
  pearlescence (the hue that turns with the view angle, the kit's g_flPearlescentScale × .1: at ±.25 Black Pearl and
  Sapphire drew violet-pink in inspect). The anodized colour is taken after every light (the map's sun and its reflection
  included): its candy's colour at the light's brightness, never the light's tint (Mirage's warm sun had turned Gamma
  Doppler Emerald yellow-green, H 62–85 for its icon's 154, while inspecting). A highlight burns toward white by its
  candy's brightest channel (×.5 from 3 to 8 in linear light, as a display clips a channel: 1.9.4 fix round 2 — by
  its luminance from .5 at ×.8, the karambit's Emerald drew half its blade white in Mirage's sun and Sapphire never
  burned) [GD measured against CS2's icons]. 1.9.4 fix round 3: a candy colour is its paint ^ 1.6, guns and knives
  (SCAR-20 | Emerald and Glock | Gamma Doppler drew 25–30° bluer than their icons at 1) [GD measured against CS2's icons];
  fix round 5, per finish: its candy (not its white streaks) × a gain — Doppler Phase 1 ×.85, Black Pearl ×.88 (they drew
  pale lavender: karambit V .83 for its icon's .51), Ruby ×1.15, Sapphire ×.85, Phase 4 ×.9; Phase 3's chroma ×.75, Phase 4's ×.9; Phase 1
  burns to white from ×.6 of the light, Gamma Doppler Phase 1 from ×2.6 and ×.9; Golden Koi ×1.35, SCAR-20 Emerald ^ ×1.4, the Glock's
  Gamma Doppler Phase 2 ^ ×1.25 [GD measured against CS2's icons, every knife family];
  an anodized reflection × (1.05 ÷ the map's auto exposure)^1.5, at most 1, so a dark place the exposure lifts does not
  turn the blade white (Overpass's underpass on Low) [GD]. Anodized multi's smoke
  strands (its pattern's alpha) are its gloss [CS2 values: style, pearl, pattern; how they are drawn: GD]. Every knife
  family, first person, inspect and world. (skin-render.js · SKIN_ANO; skin-textures.js · finishStyle; fp-view.js ·
  fpEnvPolish; tools/cs2-skins/bake.py · ANO_STRAND)
- CS2 finish bakes onto a gun with two body layouts (body_legacy → body_hd): texels CS2 leaves at the gun's base are a
  scope's second material, a never-composited lens, or a minor HD part. A minor part is under 5 % of the HD texels, and a
  "second material" covering half the gun or more is not one (the Nova: 72 % of its body was left bare under five
  finishes) [GD]. (tools/cs2-skins/legacy_lookup.py · MINOR_HD; tools/import-cs2-skins.mjs · LUT_VERSION 5)
- Muzzle flashes (first- and third-person effects), tracers and shell cases come from CS2's particle files (gd-gunfx.js, gd-tracers.js) [CS2].
  Shell cases (1.9.2) are CS2's own casing models — glock_casing (9 mm), ak47_casing (rifles), xm1014_casing (shotguns) — at CS2's size, their colour
  picture baked into vertex colours (tools/import-cs2-casings.mjs); without that import a brass box. One instanced draw per casing model,
  only while one flies. [CS2] (gd-gunfx.js · addCasings, eject)
- LODs (1.9.2): every imported world weapon model of 4 000 triangles or more gets two lower levels at load, made off the frame (one level per idle slot):
  LOD1 (vertex clustering at 110 cells across the model, hard edges kept: AK-47 26 133 → 8 020 triangles) and LOD2 (44 cells: → 1 221).
  The level follows the model's size on screen: its bounding radius over half the view's height below 0.11 → LOD1, below 0.04 → LOD2
  (a rifle: past ≈ 5.4 m and ≈ 15 m at the default field of view; a scope brings the detail back), coming nearer only 15 % past the threshold.
  Low / Very Low switch sooner (× 1.6 / × 2.2), Ultra later (× 0.7). Your own first-person gun is never reduced. [GD] (gd-weapon-lod.js · simplify, pickLevel, LodProbe)

---

## 6. Grenades

The host flies every grenade. Clients fly copies with the same stepper.

### 6.1 Grenade table

| Grenade | Price | Side | Key | Goes off | Effect lasts | Main numbers |
|---|---|---|---|---|---|---|
| HE Grenade | $300 | both | 6 | 1.625 s after spawn (64 Hz step 104) | — | 99 damage, 350 HU radius, ap 0.6 |
| Flashbang | $200 | both | 7 | 1.625 s after spawn (step 104) | up to 4.87 s white-out | reach 2000 HU |
| Smoke Grenade | $300 | both | 8 | at rest and ≥ 1.5 s old; at most 12 s in the air; at once in lit fire | 18 s cloud (last 3 s fade) | 144 HU round, ≈ 150 HU high |
| Decoy Grenade | $50 | both | 9 | like the smoke | 15 s of fake shots, then a pop | pop ≤ 5 HP within 64 HU |
| Molotov | $400 | T | 0 | first floor hit at ≤ 30° slope; else after 2 s in the air | each flame 7 s | 16 flames, 40 HP/s, ap 0.9 |
| Incendiary | $500 | CT | 0 | like the Molotov | each flame 7 s | same fire, ap 0.7375, slows to 0.8 |

(arena-nades.js · NADES, DECOY, INFERNO, FIRE, FIRE_AP, FIRE_FLINCH, goesOff, thinkStep; weapons-data.js · GRENADES)

- Every grenade: kill reward $300, deploy 1000 ms, carry speed 245 HU/s, no reload, no skins. [CS2] (weapons-data.js · GRENADES)

### 6.2 Buying and carrying

- At most 4 grenades: up to 2 flashbangs and 1 of each other kind. [CS2 ammo_grenade_limit_total 4, _flashbang 2] (weapons-data.js · NADE_MAX, FLASH_MAX)
- One fire grenade at a time: Molotov and Incendiary share a slot. [CS2] (weapons-data.js · FIRE_NADES)
- Refusals: "You carry four grenades already", "Two flashbangs at most", "You already have a …",
  "One fire grenade at a time (Molotov or Incendiary)". (weapons-data.js · nadeRefusal)
- Defuse: only your side's fire grenade; normal buy rules; dead players cannot buy. (weapons-data.js · nadeSideRefusal; arena-logic.js · buy-nade)
- Deathmatch: free, no side or zone check; only the carry limits apply. (arena-logic.js · buy-nade)
- A slot key selects exactly that grenade. Key 4 cycles HE → flash → smoke → decoy → fire from the one in hand; two flashbangs are one stop. (weapons-data.js · nadeInSlot, nextNade)
- Pressing a key for a grenade you lack shows "No … · B to buy some". (lab.js)

### 6.3 Death and rounds

- On death a player drops one grenade: the one in hand, else the first of Molotov, Incendiary, Smoke, HE, Flash, Decoy.
  [CS2 mp_death_drop_grenade 2; order GD] The rest are deleted. (arena-logic.js · death drop)
- A grenade in the air when its thrower dies keeps flying and goes off normally. (arena-nades.js · nadesTick)
- Survivors keep grenades into the next round; the dead start with none. Halftime and overtime clear everyone's loadout, grenades included. (arena-defuse.js · newRound)
- Every round start removes all grenades in flight, smokes, fires and decoys, and dropped grenades. (arena-defuse.js · newRound)
- A practice round's end removes all grenades. (arena-logic.js · practice round)
- A pause freezes every grenade: fuses, smoke and fire timers, HE holes, decoy shots and burn ramps move on by the pause length. (arena-nades.js · holdNades)
- Bots never buy, carry or throw grenades. (arena-logic.js)

### 6.4 Pulling the pin and strength

- The pin takes 350 ms, counted from the end of the 1000 ms draw: the earliest throw is 1.35 s after selecting. (weapons-data.js · THROW.primeMs)
- Letting go before the pin is out queues the throw for the moment it is out. (weapons.js · nadeButton)
- Strength 0–1 [CS:GO SDK m_flThrowStrength]: a Mouse1 pin starts at 1, a Mouse2 pin at 0. (weapons.js · pullPin)
- While the pin is out and a button is held, strength moves toward 0.5 + 0.5 × M1 − 0.5 × M2
  (M1 only → 1, M2 only → 0, both → 0.5) at 1.3 per second. From medium to full takes 0.38 s. [CS:GO SDK] (weapons.js · NADE_TRANSITION)
- The throw happens only when both buttons are up, at the strength reached then. (weapons.js · nadeButton)
- Below 0.5 the underhand animation is used. [GD threshold] (weapons.js · isUnder)
- Switching weapons, opening a menu or leaving the window before release cancels the throw; you keep the grenade. (weapons.js · cancelNade)
- No throw while dead, frozen or after the match. (lab.js · canFire)
- Defusing: Mouse1 cannot pull a pin, and a held Mouse1 also blocks Mouse2; Mouse2 can pull a pin; a pin already out throws normally;
  throwing never ends the defuse; a Mouse1 still held when the defuse ends pulls the pin then. [CS:GO SDK] (weapons.js · nadeButton)
- The release time is the input event's own timestamp, and the look is the raw view (no recoil or smoothing). (weapons.js · releaseAt)

### 6.5 Release, jump-throw and throw delay

- The release state comes from the movement simulation (the 128 Hz tick containing the release, blended by the sub-tick fraction),
  not the drawn camera. Vertical speed is 0 on the ground. (arena-move.js · resolveThrow)
- Throw eye height: 64.0626 HU standing, 46.045 HU crouched, linear between. (arena-nades.js · throwEye)
- Jump-throw: a release from 7/64 s (109 ms) before the jump press to 12.2/64 s (190.6 ms) after it is a jump-throw (nearest take-off wins). [WEB]
  (A 7.6/64 constant is declared, but the window uses 7/64.) (arena-move.js · JT_WIN, JT_POST)
- A jump-throw uses the take-off state, then CS2's latch: the pose 0.1 s after the jump under 800 HU/s² gravity,
  with the upward speed reduced by 3.125 HU/s (not for a crouched jump-throw). [WEB, checked on 66 public flashes] (arena-nades.js · cs2Release, JT_LATCH)
- A release more than 0.6 ticks before the jump (inside the window) is sent 7/64 + 0.1 s after the release. [WEB] (arena-move.js · resolveThrow)
- A release 7.6–13.4 ticks before a jump stays a plain ground throw. (arena-move.js)
- The bindable "Jump-throw" action presses jump and releases at the same moment, so it is always a jump-throw. (input.js · a-jumpthrow)
- Throw delay: the grenade is made 7/64 s (≈ 109 ms) after the release, from where you are then
  (on the ground moved on at your speed with no friction; in the air in free fall).
  The body stops 16 HU short of a wall, the head at a ceiling, the feet on a floor. (arena-nades.js · THROW_DELAY)
- The client sends the throw at release + 109 ms so the host's arrival time is the spawn time. (arena-ui.js · throwNade)

### 6.6 Host acceptance

- Refused if you are dead, have none of that kind, or it is freeze, warmup, paused, lobby or after the match ("You can't throw now"),
  or if any number is not finite ("Bad throw"). (arena-nades.js · throwNade; arena-logic.js)
- The host trusts the eye position and velocity you send (LAN trust). (arena-nades.js · throwNade)
- One grenade of that kind leaves your loadout per throw. (arena-nades.js · throwNade)
- Practice: infinite grenades keeps the thrown one; sv_rethrow_last_grenade throws your last one again. (arena-nades.js)
- A decoy copies your primary, else pistol, else your side's default pistol. (arena-nades.js · g.gun)
- The flight clock starts when the throw arrives at the host. (arena-nades.js · g.at)

### 6.7 Launch

- Aim pitch: level aim throws 10° up; looking down is scaled by 100/90, looking up by 80/90 (straight up and down stay straight). [Source] (arena-nades.js · launch)
- Speed = 675 HU/s × (0.7 × strength + 0.3): long 675, medium 438.75, short 202.5 HU/s. [CS2 m_flThrowVelocity 750 × 0.9] (arena-nades.js · THROW)
- 1.25 × your velocity at the throw moment is added, with no cap. [Source] (arena-nades.js · launch)
- Spawn point: from the eye, lowered by 12 − 12 × strength HU (long 0, medium 6, short 12),
  then 22 HU along the throw minus 6 HU (16 HU out in the open). [WEB; Source 22 HU] (arena-nades.js · throwStart)
- A wall, ceiling, railing, shut door, crate or pane in that path makes it start short of it, never inside or behind a wall. (arena-nades.js · throwStart, backOff)

### 6.8 Flight

- Fixed 64 Hz steps; each grenade has its own clock. (arena-nades.js · NADE_HZ)
- Gravity 320 HU/s² (800 × 0.4). Max speed 3500 HU/s. [Source] (arena-nades.js · GRAVITY, MAX_V)
- Sub-steps of at most ≈ 1.82 HU, swept against CS2's triangles, so nothing tunnels through. (arena-nades.js · SUB)
- The grenade is a ball of radius ≈ 2.27 HU with corners answered like Source's box. (arena-nades.js · R, boxWayOut)
- Bounce: reflect × 0.45. [Source] One full reflection per 1/128 s half-tick. [WEB] (arena-nades.js · BOUNCE)
- Off a player: × 0.135 (0.45 × 0.3), and it never rests on a player.
  Player box for this: 16 HU half-width, 72 HU tall (lower when crouched). (arena-nades.js · PLAYER_BOUNCE, BODY_R, BODY_H)
- A grenade never hits its own thrower. [Source] (arena-nades.js · bodyHit)
- Floor padding: on a floor, a bounce faster than ≈ 310 HU/s leaving within 60° of straight up is slowed again by (1.5 − cos). [CS:GO SDK] (arena-nades.js · PAD_V2)
- Rest: a bounce slower than 20 HU/s stops it; it rests on anything pointing up more than 0.1; on a wall it just drops. [WEB] (arena-nades.js · NADE_STOP, REST_NY)
- A resting grenade falls again if its floor goes (a door opens, a crate breaks). (arena-nades.js · stepNade)
- Glass: the grenade breaks it for everyone and keeps 0.4 of its speed [Source]; CS2 window props let it through at full speed. (arena-nades.js · GLASS_KEEP)
- Physics props: bounce at 0.45, can rest on them, and are pushed. (arena-nades.js · propHit)
- Water halves the vertical speed on entry; a grenade can rest on a pool bed. [CS:GO SDK] (arena-nades.js · stepNade)
- 64 HU below the map's lowest triangle the grenade is removed. In the air over 20 s: removed. (arena-nades.js · VOID_DEPTH, AIR_MAX)
- CS2 maps: grenades hit the map's grenade mesh (grenade clips yes, player-only clips no), shut doors, crates and panes.
  Railings and grenade-excluded meshes let grenades through only on maps re-imported with CS2's collision data. (arena-nades.js · meshHit)
- The practice trajectory preview uses the same steps as the host (up to 4 s). (arena-nades.js · simThrow)

### 6.9 HE grenade

- Goes off on 64 Hz step 104: 1.625 s after spawn, ≈ 1.734 s after release.
  [CS:GO 0.2 s think; step measured on CS2 flashes, applied to HE by analogy] (arena-nades.js · thinkStep)
- Damage to each living body: round(99 × exp(−d² / (2σ²)) × seen), σ = 350/3 ≈ 116.7 HU,
  d = 3D distance from 1 HU above the grenade to the chest point; 0 beyond 350 HU. [CS:GO RadiusDamage] (arena-nades.js · heDamage)
- Chest point = feet + 5 u (≈ 32.5 HU) on a standing hull, lower when crouched. [GD] (arena-nades.js · heDamage)
- "Seen": chest 0.4, head (1 HU under the hull's top) 0.2, feet 0.2, and two side points 16 HU left and right of the chest 0.1 each; each counts only with a clear line
  (walls, floors, shut doors, crates, panes block). [CS:GO GetAmountOfEntityVisible] (arena-nades.js · blastClear)
- Armor: a chest hit with ap 0.6 [CS2 armor ratio 1.2]; at least 1 HP. Helmet irrelevant. (arena-nades.js · NADES.he.ap)
- Breakables within 350 HU take damage × (1 − d/r)^1.3, with no line-of-sight check; glass breaks; a breakable door takes it × 1.5 (1.9.4). (arena-logic.js · blastMovers, hurtDoor)
- An HE in or next to a smoke opens a hole (6.11). The victim's damage indicator points to the blast.
- HE and fire damage count as "utility damage" (not against teammates). (combat-logic.js · hurt)

### 6.10 Flashbang

- Pops on step 104 (1.625 s after spawn). [CS2, measured: median 0.9 HU] (arena-nades.js · thinkStep)
- Nothing beyond 2000 HU. (arena-nades.js · NADES.flash.radius)
- Light reaching the eye: 1 if the line flash → eye is clear; otherwise 1/6 for each of three bounce points
  (50 HU above the flash; 75 HU to each side, 10 HU up) that can see the eye. [CS:GO PercentageOfFlashForPlayer] (arena-nades.js · flashReach)
- Blocked by CS2 surfaces that block sight (not grenade clips, fences, grates or glass), shut doors, crates, and dense smoke. Never by bodies. (arena-nades.js · lightTo)
- Distance fall-off: 1 − (d / 2000)^1.4. [GD calibration; CS:GO is linear] (arena-nades.js · FLASH.fall)
- Facing (cosine between your view and the flash): ≥ 0.6 (within ~53°) × 1; ≥ 0.3 (~73°) × 0.7; ≥ −0.2 (~101°) × 0.4;
  behind × 0.2 and peak whiteness 200/255. [CS:GO figures] (arena-nades.js · FLASH.tiers)
- White-out duration = 4870 ms × light × fall-off × facing. 4.87 s is a point-blank flash in the face. [GD, measured by players] (arena-nades.js · FLASH.max)
- Screen fully white while more than 3 s is left, then fades as (left / 3 s)². Under 3 s never goes fully white. [CS:GO] (arena-nades.js · FLASH.sure)
- Two flashes stack: the stronger peak and the later end are kept. (arena-nades.js · stackFlash)
- Everyone in reach is flashed: enemies, teammates and the thrower. (arena-nades.js · nadesTick)
- Humans: blindness is worked out on each client from its own camera. It whites the screen but does not stop you shooting. (arena-nades-view.js · effect)
- Those whited out: the living, and spectators watching a player in first person. (lab.js · flashable)
- Bots: the host runs the same model at the bot's eye. A blinded bot cannot shoot for about the white-out time; a weaker flash never shortens it. (arena-nades.js · blindUntil)
- Stats: an enemy whited out ≥ 1.96 s counts as "flashed" for the thrower. No flash assists. (arena-nades.js · nadesTick)
- A kill by a blinded shooter (flash over 0.5) gets the "blind" mark. (combat-logic.js · how.blind)

### 6.11 Smoke grenade

- Goes off at rest (or nearly still for 0.2 s) and at least 1.5 s old; at most 12 s in the air; at once if it flies into lit fire. [GD timing] (arena-nades.js · goesOff)
- With no surface under it when it pops, it is removed. (arena-nades.js · nadesTick)
- The cloud lasts 18 s: grows over 1.8 s (radius 35% → 100%) and thins over the last 3 s. (arena-nades.js · SMOKE.grow, fade)
- Size: as CS2's, 144 HU round and about 150 HU high [WEB, the owner's parity doc] (1.9.2 ITEM 21; 1.9.1 had 164 HU and 30% more height).
  Measured on open ground: drawn (density over 5%) 144 HU round and 151 HU high; sight blocked about 137 HU out at the floor
  on average (its lumpy edge reaching ≈ 151), 122 HU at eye height and 148 HU up. (arena-nades.js · NADES.smoke.radius, SMOKE.vert .8; tests/gd-smoke-size.mjs)
  On a map it is a flood fill of ~19.5 HU cells, about 1420 cells (1.05 × the ellipsoid's volume), path length at most ≈ 245 HU, up to ≈ 222 HU high.
  The fill's step-up cost 1.1 and volume share 1.05 are GD's, set so the open-ground cloud has CS2's size. [GD] (arena-nades.js · fillSmoke, SMOKE.fill, VOX_UP)
- The fill spreads nearest-first through open air, never through walls or diagonally past a corner.
  Up steps cost 1.1 (1.9.1: 1), down steps 0.15, steps across a floor 2+ cells below the canister 0.7 (pooling). [GD] (arena-nades.js · flood)
- It pours over ledges, out of windows and down stairs, up to 16 cells (≈ 312 HU) below the canister, only onto a floor. (arena-nades.js · VOX_DROP)
- It passes player clips and fences, not walls. Doors and panes count as they were at the pop. (arena-nades.js · fillSmoke)
- It fills right up to a wall it touches: the wall's cells take the cloud's density beside them (drawn to the wall's face, the same for sight),
  and so do the cells one further where a box only clips the first (a lip, a shelf board, a 16 HU column of a slanted wall).
  A mask stops it at the far side: on sub-cells of about 5 HU, the air the cloud can't reach (behind a thin wall, a pane, round a
  wall's end, down a drop behind a wall) and the boxes themselves get none, so the cloud is dense up to the near face and empty
  past the far one. Not the floor (the 144 HU size is measured with it). A box thinner than 1 unit lying across a cell edge is
  solid too (smoke went through such panes and floors before).
  A wall with the cloud on both sides takes the thinner side's density, so the dense side never shows (or blocks sight) behind it.
  Not a catwalk's edge over a drop deeper than the grid (the smoke would hang under it). Wall cells take the light of the cell they copy.
  1.9.2 left a see-through seam of ~15–20 HU at walls; the first fixes still left 12–30 HU at thin walls, wall ends and slanted walls
  (1,190 seams over 1 unit on 45 lineups); now 152, 5 of them over 20 HU. [GD] (arena-nades.js · wallCells, wallSpread, wallMask, wallLight)
- Sight is blocked when under 2% of light gets through: ≈ 23 HU of full-density smoke. Overlapping clouds add. [GD constant, by eye] (arena-nades.js · SMOKE.k, smokeBlocks)
- The edge is lumpy (seeded noise, the same on every computer); the dense core is always solid. (arena-nades.js · smokeNoise)
- A player is hidden only if head, chest and knee lines are all blocked. (arena-nades.js · smokeHides)
- Smoke hides player models, blocks radar spotting, blocks bots' sight and blocks flashes. (arena-nades.js; gd-radar.js; arena-logic.js · sees)
- Bullets pass through smoke at full damage; the kill gets the "smoke" mark. (combat-logic.js · how.smoke)
- Each shot through smoke clears a tube ≈ 8.4 HU in radius along up to 400 u (2600 HU), open 250 ms, closing over 900 ms; the newest 6 count. [GD, by eye] (arena-nades.js · TUNNEL)
- An HE whose blast reaches the smoke opens a hole of radius 217 HU: opens over 150 ms, stays 1100 ms, closes over 750 ms (~2 s).
  A blast in the middle clears the whole cloud for that time. (arena-nades.js · SMOKE.holeR, blastHole)

### 6.12 Molotov and Incendiary

- Bursts on the first floor hit within 30° of level; steeper surfaces bounce it on. [CS:GO molotov_maxdetonateslope 30] (arena-nades.js · FIRE_SLOPE_NY)
- Not burst by 2 s: it goes off in the air. More than 128 HU above the ground (or over nothing): no fire. Else fire on the ground below. (arena-nades.js · airburst)
- A Molotov breaking where smoke is dense (> 0.35) fizzles: no fire. (arena-nades.js · smokedAt)
- Flames: up to 16. Each new flame 42 HU from a parent, never more than 150 HU from the first, never within 21 HU of another on a similar height.
  [CS:GO cvars, unverified for CS2] (arena-nades.js · INFERNO)
- Spread timing: first try after 20 ms, each gap × 1.1, at most 500 ms; a flame spawns children for 3 s; failed tries retry 3 times. [CS:GO; retries GD]
  On open ground all 16 flames appear within 0.6–0.9 s, spread 105–145 HU. (arena-nades.js · INFERNO.first)
- Direction: random, or with chance min(0.8, 0.003 × burst speed × 0.8^generation) within ±45° of the grenade's direction. [CS:GO cvars] (arena-nades.js · velFactor)
- A child flame lands up to 20 HU above or 32 HU below its parent, and only with nothing (wall, door frame, shut door) between them. (arena-nades.js · INFERNO.up, down)
- The spread is seeded and identical on host and clients. (arena-nades.js · seedOf)
- Each flame burns 7 s from its own start; the fire ends with its last flame. [CS2 particle 7.0 s] (arena-nades.js · INFERNO.life)
- Flame box: 60 HU wide, 80 HU tall. [CS2] (arena-nades.js · INFERNO.half)
- You burn when your 32 HU body box overlaps a lit flame box and your feet are between the flame floor − 72 HU and + 80 HU. (arena-nades.js · inFire)
- Damage: a hit every 200 ms, 1 HP then +1 per hit up to 8 (40 HP/s). Out of the fire 600 ms or more: back to 1.
  Two fires both burn. [40/s CS2; ramp and beat GD] (arena-nades.js · FIRE)
- Armor: ap 0.9 (Molotov) / 0.7375 (Incendiary); at least 1 HP; the vest wears by half the stopped damage, rounded up. [CS2] (arena-nades.js · FIRE_AP)
- The thrower burns at full damage; teammates × 0.85 (0 with friendly fire off). (arena-defuse.js · defuseDamage)
- Slow: Molotov none, Incendiary 0.8. (arena-nades.js · FIRE_FLINCH)
- Smoke puts fire out: a smoke popping in the fire puts out every flame within ≈ 50 HU across (0.35 × the smoke's radius) and 39 HU up;
  then every 200 ms each flame under dense smoke goes out; flames due within 300 ms inside smoke, or whose parent is out, never light.
  An out fire never re-lights. (arena-nades.js · smotherFlames)
- A flame never lights on water: a spreading flame whose floor is under a water surface is skipped and the slot looks elsewhere.
  A Molotov or Incendiary that bursts in water fizzles. No fire; CS2's Molotov.Extinguish and a splash (g.wf). High over water it is still an air burst.
  Every computer works out a fire's flames the same way (NET_PROTOCOL gd1-4). [CS2] (arena-nades.js · infernoFlames, nadesTick; gd-water.js · onWater)
- Water does not put out a fire already burning on dry ground next to it.
- Bots avoid lit fire on their floor. (arena-logic.js · danger)

### 6.13 Decoy

- Goes off like a smoke. (arena-nades.js · goesOff)
- Plays fake shots of the copied gun for 15 s (from 300 ms after it goes off to 200 ms before the end):
  automatic guns in bursts of 3–6 at the gun's rate, others 1–3 shots 180–400 ms apart; 0.6–2.4 s between bursts. Seeded. [GD approximation] (arena-nades.js · decoyShots)
- Within 1 s of each fake shot it shows as an enemy dot on the other side's radar. [GD] (arena-nades.js · decoyBlip)
- End pop at 15 s: round(5 × (1 − d / 64 HU)) HP within 64 HU, clear line only, no armor. Teammates × 0.85. [GD] (arena-nades.js · DECOY)

### 6.14 After it goes off

- States are kept for: HE 1.2 s, flash 1.2 s, smoke 18 s, fire until its last flame, out 0.9 s, decoy 16 s, fizzle 0.6 s. (arena-nades.js · nadesTick)
- The go-off time is the exact 64 Hz step, not the host tick that saw it. (arena-nades.js · firedAt)

---

## 7. Bomb, plant and defuse

### 7.1 The carrier

- One bomb per round, given at each new round to a random T (players and bots). No Ts → no carrier. (arena-defuse.js · newRound)
- During the freeze, if nobody carries it and no C4 is on the ground, a random T gets it.
  A bomb dropped during the freeze stays on the ground and is not re-issued. (arena-defuse.js · defuseTick)
- The C4: own slot (key 5), price $0, kill reward $0, deploy 1233 ms, carry speed 250 HU/s, no damage as a weapon. (weapons-data.js · C4)
- Only Ts can carry it ("Only Terrorists carry the bomb"). (arena-logic.js · pickup)
- A carrier who changes side drops it where they stand, quietly. A queued side change that reaches the carrier at the next round clears the carrier. (arena-logic.js · applyTeam; arena-defuse.js · newRound)
- A bot removed mid-round while carrying drops it where it stood (live phase). (arena-logic.js · removeBot)
- A carrier missing from the room for 3 s [GD grace] loses it: in a live round it goes to the last spot a T held it on a floor (else the T spawn);
  in the freeze it goes to another T. In a running round the carrier also dies (8.4). (arena-logic.js · bombKeep BOMB_GONE, leavers)
- Taking over a bot that carries the bomb moves it to you; giving the bot back returns it. (arena-defuse.js · takeover)
- Others see the C4 on the carrier's back unless it is in his hands. (gd-c4-back.js)

### 7.2 Planting

| Value | GD |
|---|---|
| Plant time | 3.2 s |
| Bomb timer | 40 s |
| Planter reward | +$300 [WEB cash_player_bomb_planted] |
| Move allowance, first 500 ms | 8 u (≈ 52 HU) from either start point [GD] |
| Move allowance, after 500 ms | 5 u (≈ 32.5 HU) from the start [GD] |

(arena-defuse.js · DEFUSE, ACT_TOL)

- Only the carrier ("You don't have the bomb"), only in a live round ("Not now"). (arena-defuse.js · defuseApply)
- You must be in site A or B when you start ("Plant on site A or B").
  On the CS2 Defuse maps the site is the nav column marked SITE whose place name is BombsiteA / BombsiteB, on the floor nearest your feet within 48 HU.
  Maps without nav use circles. GD does not use func_bomb_target here. (arena-defuse.js · siteAt)
- The site is checked only at the start; after that only the move allowance matters. (arena-defuse.js · defuseTick)
- Hold Mouse1 with the C4 in hand; let go → "Stopped planting".
  The client re-sends the press every 250 ms at most, so walking onto a site with the button held starts it. A second press never restarts the timer. (lab.js; arena-ui.js · holdSync)
- The C4's 1233 ms deploy is not waited for: a plant can start on any Mouse1 with the C4 selected. (lab.js)
- The client refuses a plant in the air ("You must be standing on the ground to plant the C4"), except on a ladder.
  The host never checks the ground. [CS2 string] (lab.js; gd-bomb-rules.js · MSG.plantGround)
- While planting: no moving or jumping (velocity zeroed), forced crouch, look free.
  Switching away from the C4 ends the plant. No firing, no inspect. (lab.js · frozen; gd-bomb-rules.js · plantDuck)
- The host cancels the plant when the planter's pose is gone, he dies, he no longer carries the bomb (e.g. dropped it), or he moves beyond the allowance. (arena-defuse.js · actMoved)
- The client's start position is used if within 8 u of the host's copy; else the host's. The bomb lies where the planter stood and faces his yaw at completion. (arena-logic.js; arena-defuse.js)
- Completion after 3.2 s while still live: bomb planted, timer 40 s, planter +$300 (to the bot if controlled), plant stat +1. (arena-defuse.js · defuseTick)
- A plant not finished when the round clock hits 0 loses on time.
- Bots: a T bot with the bomb plants the moment it stands in a site in a live round, even under fire, and holds still.
  No ground or C4-in-hand check. T bots all go to this round's site (A or B at random; warmup A). (arena-logic.js · defuseBot; arena-defuse.js · tSite)
- Sound: everyone but the planter hears the plant start at the planter (full to 104 HU, silent at 1102 HU), even for a fake.
  The completion sound at the bomb reaches 299 HU. (arena-ui.js · bombActs)

### 7.3 Planted bomb

- It explodes 40 s after the plant. A pause stops it. (arena-defuse.js · DEFUSE.bombMs)
- It keeps its own timer when the round ends some other way while it is planted (all CTs dead: the T elimination win).
  Its beeps, lights, the bomb icon in place of the round clock, the radar mark and the health-bar damage preview all go on
  through the round-end phase until it explodes or the next round starts. Only a defuse or the blast stops it. [WEB]
  (gd-bomb-rules.js · liveBomb; arena-ui.js · bombView; gd-hud.js · timer; gd-radar.js; gd-c4-preview.js · previewFor)
- The round clock is replaced by a pulsing bomb icon: 0.8 s pulse above 20 s left, 0.5 s to 10 s, 0.3 s in the last 10 s.
  The time-out no longer applies. (gd-hud.js)
- Beeps: one at the plant, then each next after max(0.15, 0.1 + 0.9 × time left / 40 s) s:
  1.0 s at the plant, 0.775 s at 30 s left, 0.55 at 20, 0.325 at 10, 0.15 s from 2.2 s before the end.
  [CS:GO rule, unverified for CS2] (arena-defuse.js · C4_BEEP, beepGapMs)
- Last 10 s: the 10-second beep and "10 seconds" sound. 1 s before the blast: the trip and warning sounds. [CS:GO from memory, unverified] (arena-defuse.js · C4_END)
- Banner: "The bomb has been planted / 40 seconds till detonation". [CS2 strings] (gd-hud-alerts.js)
- While planted, your health bar shows in pulsing red the HP the blast would take at your spot with your armor. [CS2 ExpectedBombHealthBar; pulse thresholds GD] (gd-c4-preview.js)

### 7.4 Explosion

- At the bomb timer, the round ends at once as a T win ("bomb"), even if every T is dead. (arena-defuse.js · defuseTick)
- If all Ts die after the plant, the round goes on: the CTs must defuse or the bomb explodes.
- If all CTs die after the plant, the round ends at once as a T elimination win ($3,250) and the bomb keeps ticking. [WEB]
  This holds for any round end while the bomb is planted and not defused. (arena-defuse.js · defuseTick)
  - If its timer reaches 0 before the next round starts (7 s after the round end, or 22 s before a side swap),
    it explodes with the full blast below: the same wave timing, map D / R, armor, and pushes on items and props.
    After the deciding round it can still explode during the 25 s scoreboard. [WEB]
  - Its victims (either side, the saving players too) are dead going into the next round:
    they lose their gear like any death, and their death drops happen. [WEB] (arena-defuse.js · newRound)
  - The kill gives no credit or money. The round's winner, reason, score and payout do not change. [WEB]
  - If the next round starts first, the new round clears the bomb and nothing explodes. (arena-defuse.js · newRound)
  - A pause or a host clock jump holds this timer too. (arena-logic.js · 'pause', shiftClock)

Blast per map [CS2 info_map_parameters bombradius; range R = 3.5 × D, CS:GO SDK; σ = R/3]:

| Map | Damage at the bomb (D) | Range R | Kills 100 HP, no armor, within | Kills 100 HP, 100 kevlar, within |
|---|---|---|---|---|
| Dust II | 700 | 2450 HU | 1613 HU | 1293 HU |
| Mirage, Nuke, Ancient, Overpass | 650 | 2275 HU | 1469 HU | 1165 HU |
| Inferno, Cache | 600 | 2100 HU | 1326 HU | 1038 HU |
| Anubis | 450 | 1575 HU | 912 HU | 669 HU |
| Other maps (GD's Freight Yard, Old Town) | 500 | 1750 HU | 1048 HU | 790 HU |

(gd-c4-blast.js · C4_MAP_DMG, C4_DEFAULT_DMG, C4_RANGE_K)

Damage at distance (no armor / kevlar):

| Map | 0 HU | 250 | 500 | 1000 | 1500 | 2000 |
|---|---|---|---|---|---|---|
| Dust II | 700/500 | 668/468 | 580/380 | 331/165 | 130/65 | 35/17 |
| Mirage / Nuke / Ancient / Overpass | 650/450 | 616/416 | 523/323 | 272/136 | 92/46 | 20/10 |
| Inferno / Cache | 600/400 | 563/363 | 465/265 | 216/108 | 60/30 | 10/5 |
| Anubis | 450/250 | 402/202 | 286/143 | 73/36 | 8/4 | 0/0 |
| GD maps | 500/300 | 456/256 | 346/173 | 115/57 | 18/9 | 0/0 |

- Damage = round(D × exp(−d² / (2σ²))), 0 beyond R. d = 3D distance from the bomb's floor point to the body's centre (feet + 36 HU). [CS:GO RadiusDamage] (gd-c4-blast.js · c4Raw)
- Walls are ignored ("IGNORE THE WORLD"). [CS:GO SDK] (gd-c4-blast.js)
- Armor: chest hit with ap 0.5. With kevlar: HP takes 50%, the vest loses half of what it stopped; if the vest runs out, HP takes raw − 2 × kevlar.
  At least 1 HP. Helmet irrelevant. Dust II at 0 HU with 100 kevlar: 500 HP, −100 armor. [CS:GO SDK] (gd-c4-blast.js · C4_ARMOR)
- Each living body (both teams, the planter too) is hurt once, when the blast wave reaches it: wave radius = 225 + 2100 × t HU. [CS2 particle]
  1000 HU away → hurt ≈ 369 ms after the blast; 2450 HU → ≈ 1060 ms. Walking into range before the wave passes still catches you. (gd-c4-blast.js · waveRadius)
- The bomb is "the world": no killer, no kill credit, no money, no damage tally or assist; full damage to teammates. (combat-logic.js · WORLD_BY)
- Dropped items are pushed by the wave (through walls); map props once, 0.3 s in. Grenades on the ground are not set off. (gd-c4-blast-host.js · NADE_CHAIN off)
- The C4 blast slows victims like an HE (0.3 / 0.1). (combat-logic.js · hitMarks)

### 7.5 Defusing

| Value | GD |
|---|---|
| Defuse time | 10 s, 5 s with a kit |
| Max distance (start and keep) | 62 HU across (≈ 9.54 u) [CS:GO m_flMaxUseDistance] |
| Start cone | bomb within ≈ 45.57° of the crosshair [CS:GO] |
| Keep cone | within 60° (a 120° cone) [CS:GO] |
| Aim point | bomb floor + 3 HU |
| Line-of-sight test | only beyond 36 HU across; eye to 98% of the way to the aim point |
| Height window (humans) | eye not below the bomb's floor; feet at most 12 u (≈ 78 HU) above it [GD] |
| Host keep-test grace | 150 ms after the start [GD] |
| Shots refused after | 120 ms of defusing [GD] |
| Defuser reward | +$300 [WEB cash_player_bomb_defused] |
| Crouch speed | × 0.4 |
| Fire delay after the defuse | 150 ms [CS2 live, 2025-10-15 update notes]; the host enforces 100 ms of it [GD slack] |

(gd-bomb-rules.js · DEFUSE_VIEW, defuseView, DEFUSE_FIRE_DELAY_MS, DEFUSE_FIRE_SLACK_MS; arena-defuse.js · DEFUSE, ACT_TOL)

- CTs only, only while planted ("Nothing to defuse"), one defuser at a time ("Someone is already defusing"). (arena-defuse.js · defuseApply)
- Press or hold E. The client starts a defuse only within 62 HU, inside the start cone, with line of sight; otherwise E does its normal use. (lab.js)
- The client refuses a start in the air ("You must be on the ground to defuse the bomb"). The host does not check the ground. [CS2 string] (gd-bomb-rules.js · MSG.defuseGround)
- Host start checks: distance and height ("Get closer to the bomb"), then cone and line of sight ("Look at the bomb"). (arena-defuse.js · defuseApply)
- Once started you may look around: the bomb only has to stay in the 60° keep cone, within 62 HU, and in sight beyond 36 HU.
  Standing on it looking down, any yaw passes. There is no turn-rate limit. (gd-bomb-rules.js)
- The keep test runs on the client every frame and on the host every tick (from 150 ms in).
  Failing it ends the defuse with a spark sound at the bomb. Letting go of E or dying never sparks. (arena-defuse.js · spark)
- After a spark, if E is still held and you look back into the start cone, the defuse restarts from 0. After any other end you must press E again. (lab.js · defuseLookFrame)
- Progress is never kept: every defuse starts from 0. (arena-defuse.js · defuseApply)
- Cancelled (no spark) if your pose is gone, you die, or you move beyond the allowance (8 u / 5 u, as for planting). Damage does not cancel it. (arena-defuse.js · actMoved)
- No walking or jumping while defusing. Crouch works at 0.4 × duck speed; the crouch-spam rule still applies. (lab.js · frozen; arena-move.js · DUCK.defuse)
- Weapons while defusing: the gun stays up; scoping, reloading, switching and dropping work and do not stop the defuse.
  The primary attack is refused: no shot, knife slash, Zeus, R8 fan, knife stab or inspect.
  A held Mouse1 fires 150 ms after the defuse ends: after you let go of E, or after the host ends it, whichever is later.
  The weapon stays raised during the delay; only the primary attack (shot, slash, Zeus, R8 fan) waits. (gd-bomb-rules.js · handsTied, DEFUSE_FIRE_DELAY_MS; weapons.js · busy, fireHoldUntil)
- The host refuses any hit from a player who has been defusing 120 ms or more ("You can't shoot while defusing"),
  and any hit that arrives less than 100 ms (150 ms − 50 ms slack) after the last moment the host saw that player's defuse running
  ("You can't shoot right after defusing"). Throws are never refused. (gd-bomb-rules.js · bombActRefusal, noteDefuse, defuseEndedAgo)
- Bots have no post-defuse delay: a bot never lets go of a defuse to fight, so its defuse only ends when the round ends or it dies.
- Grenades while defusing: see 6.4.
- Completion (10 s, or 5 s with a kit held at the start): CT win ("defuse"), defuser +$300 (to the bot if controlled), defuse stat +1. (arena-defuse.js · defuseTick)
- A defuse that completes in the same tick as the timer wins for the CTs (up to ~50 ms of grace).
- If the bomb would go off before the defuse can finish, the progress bar turns red (it still runs). (arena-ui.js · progBar)
- The kit counts only if you have it at the start. (arena-defuse.js · defuseApply)
- The client re-sends a held E every 250 ms at most while no defuse runs. (arena-ui.js · holdSync)
- Bots: a CT bot heads to the bomb once planted. It defuses within 5 u (≈ 32.5 HU) across and with feet within 6 u (≈ 39 HU) of the bomb's floor,
  if nobody else is — with no look or sight test. It holds still and does not shoot while defusing. (arena-logic.js · defuseBot)
- Bot takeover is refused while the bot plants or defuses. (arena-defuse.js · takeover)

### 7.6 Defuse kit

- $400, CTs only ("Only CTs use a defuse kit"), one each ("You have a kit"); normal buy rules; refundable in buy time. (arena-defuse.js · PRICE.kit, 'buy-kit')
- It halves the defuse: 10 s → 5 s. (arena-defuse.js · DEFUSE.kitMs)
- It cannot be dropped with G; it leaves only when its owner dies. (arena-logic.js · drop)
- On death it falls from the body: from 36 HU up, 200 HU/s along the facing and up to ±50 HU/s sideways (seeded). Bots' kits drop too. [CS:GO SDK] (arena-logic.js · dropKit)
- A living CT without a kit takes a dropped one by walking over it or by E. Ts cannot.
  It lies until the round ends (never removed by the item cap). CTs see dropped kits on the radar. (arena-logic.js)
- The dead lose their kit at the next round; everyone loses it at halftime and each overtime block. (arena-defuse.js · newRound)
- A CT bot without a kit takes one within 4 u on its floor. (arena-logic.js · defuseBot)

### 7.7 Dropped bomb

- G drops it only for the carrier ("You don't have the bomb") and only once the host has your pose ("Not in position yet · try again"); allowed in any phase.
  It is tossed like a dropped gun and lands silently. Dropping during a plant cancels the plant. (arena-logic.js · drop)
- On death it leaves the hands silently, with the body's velocity. [CS2 mp_death_drop_c4] (arena-logic.js)
- Pickup: Ts only, only while nobody carries it.
  The C4's touch box (its box grown 30 HU across and 15 HU upward) must meet the T's hull (32 × 32 HU, 72 HU tall, 54 crouched). [CS:GO SDK] (gd-bomb-pickup.js · BOMB_TOUCH, bombTouches)
- Line of sight from the eye (or 6 u lower) to the bomb is needed. (gd-bomb-pickup.js · bombSees)
- Nobody, the dropper included, can take it for 1 s after it leaves a hand [CS:GO SDK], nor before it has landed ("Just dropped"). (gd-bomb-pickup.js · bombReady)
- Taken by walking over it or by E whenever the touch box touches (no aiming needed). "You have the bomb". (arena-logic.js · pickup)
- A dropped bomb never expires and is never removed by the item cap; it lies until picked up or the round ends. (arena-logic.js · GROUND_MS)
- Reset: a dropped bomb at rest goes back to the last place a T held it standing on a nav floor (else the first T spawn) if it lies in
  a trigger_bomb_reset volume [CS2; only Cache has them: two ledges], or if no T could reach it from any nav floor (jump apex 57 HU) [GD]. (gd-bomb-pickup.js · inBombReset, bombReachable)
- Bots fetch a loose bomb in a live round: the nearest living, uncontrolled T bot (re-chosen every 1 s) walks to it, then to the site.
  After 20 s without reaching it, the next nearest tries. Any T bot touching it takes it. (arena-logic.js · fetchBomb)

### 7.8 Bomb results and money

| Outcome | Each winner | Each loser | Extra |
|---|---|---|---|
| Bomb explodes | T $3,500 | CT loss bonus | planter got $300 at the plant |
| Defused | CT $3,500 | T loss bonus + $600 | defuser +$300 |
| CTs eliminated after the plant | T $3,250 | CT loss bonus | bomb never explodes |
| Time out, not planted | CT $3,250 | dead Ts: loss bonus; living Ts: $0 | — |
| Ts eliminated before the plant | CT $3,250 | T loss bonus | — |

(arena-defuse.js · WIN, LOSS, end)

- MVP: the defuser for a defuse, the planter for an explosion. (arena-defuse.js · roundMvp)

### 7.9 Who decides

- The host decides every bomb rule: starts, timers, completion, cancel, spark, explosion, damage, pickup.
  Clients only predict (freeze, crouch, ground message, cone test). (arena-defuse.js)

---

## 8. Dropping and picking up

### 8.1 Dropping (G)

- G drops the item in hand: primary, pistol, a grenade (one at a time), the Zeus (with its charge) or the bomb.
  Never the knife ("You can't drop the knife") or the kit ("You can't drop the defuse kit"). The dead cannot drop. (arena-logic.js · 'drop')
- A dropped gun keeps its rounds [magazine, reserve] and its owner (whose skin it shows) wherever it goes.
  1.9.2: it also keeps its burst / silencer mode (ground item wm, only when not the default). (arena-logic.js · dropFrom)
  Anyone can pick it up. It refills to full only if it had no rounds. Bot-owned guns show no skin. (arena-logic.js · dropItem; skins.js · setOwner)
- Dropping has no money effect; you can give guns to teammates.
- The toss [CS:GO SDK CSWeaponDrop / VecCheckToss]: released 12 HU under the eye, aimed at a point 100 HU along the view from the body's centre,
  apex at most 0.2 × the distance, gravity 800 HU/s². Looking level ≈ 191 HU/s forward and 179 HU/s up, landing ≈ 124 HU ahead after ≈ 0.65 s.
  Your own velocity is added, clamped to 320 HU/s across, +320 up and −900 down. (gd-drop-phys.js · dropToss)
- The toss starts from the host's copy of you, with your view and velocity. (arena-logic.js · tossOf)

### 8.2 Flight and rest

- The host flies each drop once as a rigid box (the CS2 world model's box; a grenade as a can), bouncing, sliding and tipping on surfaces, doors, breakables and other items.
  Every client replays the same flight. (gd-drop-body.js)
- Steps of 1/64 s in 6 sub-steps, at most 7 s. Restitution 0.19, friction 0.64 [CS2 surface values; pairing GD].
  Spin from the hand ±100°/s [CS:GO SDK]. At rest under 0.35 u/s for 0.25 s [GD]. An impact over 25 HU/s makes a sound. (gd-drop-body.js · BODY)
- A pane a drop flies through breaks for everyone. (arena-logic.js · tossFlight)
- A dropped item lies tilted with stairs and slopes up to 35°, never with an end inside a wall; if needed it is moved 0.4–1.2 u to fit. (gd-drop-phys.js · restPlane)
- In water a dropped item slows (speed decays 4/s) and sinks at most 60 HU/s to the bed. [GD] (gd-water.js · WATER_DRAG, SINK)
- Bullets passing a lying item push it (it is no cover). Impulse per bullet: 2400 (7.62 / 5.56 / .50AE), 2800 (AWP), 2000 (9 mm / .357 incl. USP-S / 5.7), 2100 (.45), 600 per pellet [CS2 ammo types, WEB-depot ammo_*_impulse];
  speed change = impulse / mass. Masses [CS2]: rifles 4 kg, SG 553 / AUG 4.5, snipers 5, machine guns 6, shotguns 4, SMGs 3.5, pistols 3,
  Desert Eagle / R8 / Dual Berettas 4, C4 4, Zeus 3, grenades 3. (gd-drop-knock.js)
- HE blasts (350 HU, line of sight) and the C4 blast (through walls) push items with min(damage × 300, 30,000) × 0.85–1.15.
  Caps 2000 HU/s and 30 rad/s; pushes under 5 HU/s are ignored. (gd-drop-knock.js)

### 8.3 Picking up

- Walking over: within 3.2 u (≈ 21 HU) across and 4 u (≈ 26 HU) up or down, once landed (at least 300 ms after the drop),
  not your own drop for 1.5 s, and only into an empty slot. An occupied slot is never swapped by walking. (arena-logic.js · walk-over)
- Grenades follow the carry limits; one Zeus at most; the kit for a CT without one; the bomb for a T when nobody carries it (by its touch box, 7.7).
- E (use) [CS2 +use]: reach 80 HU from the eye [CS:GO PLAYER_USE_RADIUS] + 2.5 u network slack (+2 u for an item in the air).
  The item you aim at wins (its size seen from you + 0.12 rad slack), not the nearest.
  E can catch an item in flight. Not your own drop for 1 s. A clear line is needed ("Behind a wall").
  Into an occupied slot E swaps: the old gun is tossed with its rounds. (gd-use.js · USE_R, useAim)
- The host uses your view direction if within 50° of turn and 45° of pitch of its copy, else its own. (gd-use.js)
- Older request form (no aim): the nearest item within 9 u, with a clear line. (arena-logic.js · PICK_R)
- B-menu Dropped Weapons strip (Defuse): while you may buy, a landed item lying in your side's buy zone can be swapped in from anywhere in the spawn. (gd-ground-strip.js; arena-logic.js · menuReach)
- Two claims race safely: the second gets "Already taken". (arena-logic.js · 'pickup')

### 8.4 Death drops (Defuse only)

- A dead player drops: the primary (else the pistol) with its rounds; one grenade (6.3); the Zeus with its charge [CS2 mp_death_drop_taser 1];
  the bomb; the kit. Everything else (the other pistol, other grenades, armor) is gone. (arena-logic.js · death drops)
- Death drops leave the hands with only the body's motion [CS:GO SDK]; several items spread 40 HU/s to alternating sides [GD]. The C4 is tossed like a G drop.
- A dead bot drops its gun and its kit.
- Deathmatch and Practice: nothing drops on death.
- A player who leaves mid-round dies and drops like any death. [WEB mp_disconnect_kills_players 1: "When a player disconnects, kill them first
  (triggering item drops, stats, etc.)", convars.txt]. GD waits 3 s after the room drops them [GD grace], so a quick reconnect keeps everything.
  The room drops a closed page after 10 s (lan/room.mjs), so this happens about 13 s after a crash, or 3 s after Leave.
  They die where they last stood, with no killer, no money for anyone and one death on the scoreboard.
  The C4 goes as in 7.1. Not in the warmup, a paused match [GD: a pause waits for a reconnect] or after the match.
  Back in the same round they stay dead; next round they spawn with the side's pistol. (arena-logic.js · leavers, LEAVE_MS, goneBody)

### 8.5 Ground limits

- Defuse: a dropped item lies until it is picked up or the round restarts. CS2 has no lifetime and no count cap.
  [WEB weapon_auto_cleanup_time 0, weapon_max_before_cleanup 0: compiled defaults, not set by gamemode_competitive.cfg]
  GD keeps a ceiling of 48 items for low-end computers [GD]. A round's deaths leave about 25, so only a buy-and-drop spree reaches it.
  Beyond 48, the oldest item that is not the C4 or a kit is removed. (arena-logic.js · GROUND_MAX_DEFUSE)
- Deathmatch and Practice: at most 24 items, and each vanishes 60 s after it was dropped or last knocked (the C4 and kits excepted) [GD].
  (arena-logic.js · GROUND_MAX, GROUND_MS)
- In Defuse every dropped item, the C4 and kits included, is cleared at each new round, as in CS2 (1.5). (arena-defuse.js · newRound)
- A refunded gun brings back the gun it replaced only if that gun is still on the ground. (arena-logic.js · refund)

### 8.6 Physics props

- CS2 maps' loose props (prop_physics / prop_physics_multiplayer: pots, cans, bottles, buckets, crates, stools) are simulated by the host alone,
  in fixed 1/64 s steps with gravity 800 HU/s²; clients draw them about 109 ms (7 steps) behind the host. Every new round puts every prop back, whole. (gd-props.js · PROP_HZ, PROP_INTERP)
- They never block players: a living player's or bot's body standing in a prop pushes it out of the way. Dead bodies push nothing. (gd-props.js)
- Pushes (kg·in/s; speed change = impulse / mass) [CS:GO SDK values, from memory, not in CS2's files]:
  a bullet 2400 along its own line (a shotgun pellet 600), up to the gun's range; a knife swing 24,000;
  an HE blast min(base damage × 300, 30,000) × 0.85–1.15 (seeded) away from the blast, the same for every prop in its radius;
  a grenade in flight 0.4 kg × 1.45 × its speed into the prop [GD], and the grenade bounces off at 0.45.
  Caps: 2000 HU/s and 30 rad/s. (gd-props.js · BULLET_J, PELLET_J, KNIFE_J, BLAST_J_PER_DMG, BLAST_J_MAX, NADE_KG)
- Mass, bounce and friction come from CS2's model data when imported (else GD's 0.0018 kg/HU³ from the box);
  surfaces combine with the world's default (bounce 0.25, friction 0.8) as a product [GD]. Tall props tip over toward the knock. (gd-props.js)
- Breakable props (health > 0 in CS2's prop data) take a bullet's damage at range, the knife's, an HE's and 10 from a grenade striking them, and break at 0.
  Without the imported data, one hit breaks pots and bottles. A grenade through a broken prop flies on at 0.4 × its speed. (gd-props.js · NADE_DMG, NADE_THROUGH)
- At most 24 props move at once per map; a knock on a sleeping prop beyond that is refused (a pot still breaks). (gd-props.js · MAX_AWAKE)
- The C4 blast pushes map props once, 0.3 s in (7.4).

---

## 9. Game modes, LAN and bots

### 9.1 Starting a game

- Modes: Deathmatch, Defuse (T vs CT with the bomb) and Practice (any map, helpers). "Casual" is only a Defuse rules preset. (gd-menu.js)
- Match form defaults: (gd-menu.js · startArena)

| Field | Values | Default |
|---|---|---|
| Name | up to 20 letters, digits, space, _ or - | last used, else "Player" |
| Mode | Deathmatch / Defuse / Practice | Deathmatch |
| Bots | 0, 1, 2, 3, 4, 5, 7, 9, 11 | 5 |
| Bot difficulty | Easy / Normal / Hard | Normal |
| Warmup | 0–600 s, step 5 | 120 s |
| Freeze time | 0–15 s | 15 s |
| LAN passcode (desktop host) | 4–12 letters or digits | the room's saved code |
| Practice bots | Stand still / Move, don't shoot / Fight back | Stand still |
| Practice options | Infinite ammo, Show bullet impacts, Show grenade paths | all on |

- Play solo (you and bots), Host LAN game (only on the computer running the room), Join LAN game. (gd-menu.js)
- The host clamps the start: bots 0–11, warmup 0–600 s (only with a lobby), freeze 0–15 s, difficulty easy / normal / hard.
  A map of the wrong kind is refused ("… is not a Defuse map") except in Practice. A map the room has no file for is refused.
  No map given: Dust II for Defuse, Freight Yard for Deathmatch. A refused start leaves the old game running. (arena-logic.js · startArena)

| Mode | Maps |
|---|---|
| Deathmatch | Freight Yard (260 × 260 u), Old Town (240 × 240 u) |
| Defuse | Dust II, Mirage, Inferno, Nuke, Cache, Anubis, Ancient; Overpass only once the room has its .bsp |
| Practice | every map |

(arena-maps.js · MAP_LIST, mapOffered)

- Leaving: solo "Leave match" ends it; the host's "Stop hosting" ends the match for everyone and closes the room; a guest's "Leave game" only disconnects them. (gd-menu.js · gdLeave)

### 9.2 Deathmatch

- Everyone against everyone: no teams, money, rounds or bomb. (arena-logic.js)
- 10-minute match. Most kills wins (a tie goes to the first in the kill table). The result shows 12 s, then a new match on the next map (or the same). (arena-logic.js · DM_MS)
- Everything is free from the B menu, anytime, anywhere, while alive: any guns, armor, grenades (carry limits apply) and the Zeus. (arena-logic.js · arenaApply)
- Respawn 2.5 s after death with full HP, your loadout refilled, and a full vest and a helmet (CS2 mp_free_armor 2; 4.2); nothing drops. (combat-logic.js · respawnMs, spawnArmor)
- Respawn spot: of the map's spawns (plus spots 6.5 u and 13 u around each), the one farthest from everyone alive and from spawns given in the last 4 s; random if nobody else is there. (arena-logic.js · bestSpot)
- Spawn protection 2 s, ended by your first shot; bots too. (combat-logic.js · SPAWN_SAFE_MS)
- No team voice, radio or pings; no name tags. (gd-radio-host.js; lab.js · setLabelRule)
- Bots do not fight during a lobby. (arena-logic.js)

### 9.3 Practice

- Any map, Deathmatch rules (free buying, 2.5 s respawn, 2 s spawn protection, no teams), no time limit, no lobby, no team menu, no bot takeover. (arena-logic.js · startArena)

| Setting | Values | Default | Effect |
|---|---|---|---|
| Bots | stand / move / fight | stand | stand: never move or shoot; move: wander, never shoot; fight: normal bots |
| Infinite reserve | on/off | on | reserve never runs down |
| Infinite magazine | on/off | off | magazine never empties |
| Infinite grenades | on/off | off | a thrown grenade stays with you |
| Bullet impacts | on/off | on | your impacts drawn 4 s (your screen) |
| Grenade paths | on/off | on | your paths drawn 8 s (your screen) |
| God | per player | off | that player takes no damage |
| Round time | 0–60 min | 0 (none) | practice round clock |
| Freeze time | 0–60 s | 0 | still time at each practice round start |

(arena-logic.js · cleanPractice, PR_LIMIT)

- Any player (not only the host) can change practice settings, toggle their own god, kick bots and set the practice round. (arena-logic.js · arenaApply)
- A practice round: still until the freeze ends, then runs for the round time. At its end everyone (bots too) is alive at full HP,
  players go to a spawn, grenades are removed, and the next round starts. Round time 0 removes the clock. (arena-logic.js · practiceRound)
- Practice-only console commands: setpos, setang, noclip, god, sv_infinite_ammo 0/1/2, bot_kick [name], mp_roundtime, mp_freezetime,
  sv_rethrow_last_grenade, lineup_save. Anywhere: sensitivity, fps_max, cl_showfps (9.12), getpos, lineups, clear, help, echo. (gd-console.js · PRACTICE_ONLY)
- sv_infinite_ammo 1 = reserve + magazine + grenades; 2 = reserve only; 0 = all off. (arena-practice.js)
- bot_kick with a name removes that bot; without, all bots. (arena-logic.js · 'practice-kick')
- Lineups: standing within 8 HU of a lineup mark shows how to throw it; the aim target turns yellow within 1° and green within 0.1°.
  Only the host can save lineups to a file. (arena-practice.js; lan/room.mjs)

### 9.4 Teams and sides (Defuse)

- In a match started from the menu, a newcomer has no side: they are a spectator with start money credited, and the team menu (M) opens until they pick.
  Bots always get a side. (arena-defuse.js · unassigned)
- M choices: Terrorists, Counter-Terrorists, Auto-select, Spectate. Deathmatch has no teams. (arena-logic.js · changeTeam)
- A change applies at once in the lobby or warmup, and when a spectator joins a side during the freeze.
  Otherwise it waits for the next round ("You join the … next round"), including T ↔ CT in the freeze. Picking your current side cancels a queued move. (arena-logic.js · changeTeam)
- Side limit: a side may be at most one player ahead of the other once you join.
  Otherwise a bot of that side moves across to make room; with no such bot the move is refused ("… would have too many players").
  With Manual bot teams only people count and no bot moves. (arena-logic.js · teamRoom)
- Auto-select picks: fewer humans → fewer players → your current side → the side behind on score → CT; never a side the limit refuses. [WEB] (arena-logic.js · autoTeam)
- A side change keeps your money, clears your loadout and ammo, and releases a bot you control. (arena-logic.js · applyTeam)
- Joining a side at once: full HP, a free spawn spot with nobody within 4.5 u (else a random spot of the side). (arena-defuse.js · freeSpot)
- Bot auto-balance (Auto bot teams): at each round start, while sides differ by 2 or more, bots move from the bigger side and lose their guns. People are never moved. (arena-defuse.js · balanceBots)
- Spectators are down for the whole match and never spawn. (arena-logic.js · applyTeam)
- Queued picks carry over into a restarted match (host restart, map change, rematch, warmup end). [WEB; queue GD] (arena-logic.js · sidesNext)
- Someone who leaves and is not back under the same name within 10 s loses their queued move; their side stays theirs. [GD grace] (lan/room.mjs · forgetLeft)
- Name tags (Defuse): alive on a side → none; dead, spectating or watching → your own side's only; never on the player you watch. (lab.js · setLabelRule)

### 9.5 Watching when dead

- In-eye first person only (no chase or free camera). Click cycles through living players of your own side (Deathmatch: anyone alive). (arena-spectate.js)
- With nobody to watch, the frozen death view stays. Spectators can watch nobody, so they keep a frozen view. (arena-spectate.js)

### 9.6 Bots

- At most 11 bots on top of up to 12 people (23 bodies). (arena-logic.js · MAX_BOTS)
- Anyone in the room can add (1–11 at a time) or remove bots in any mode. The host's Bots setting sets the count exactly. (arena-logic.js · 'add-bot', 'remove-bot')
- Names: "BOT " + Bat, Tuya, Saraa, Temuulen, Oyun, Ganaa, Bold, Anu, Khulan, Erdene, Naraa, then " 2", " 3"… (arena-logic.js · BOT_NAMES)

| Difficulty | Reaction | Head share | Aim factor |
|---|---|---|---|
| Easy | 800 ms | 3% | 0.5 |
| Normal | 480 ms | 6% | 1.0 |
| Hard | 260 ms | 12% | 1.4 |

(arena-logic.js · DIFFICULTY)

- Each bot's skill = 0.55 + (number mod 4) × 0.08 (0.55, 0.63, 0.71, 0.79). The table's own skill values are unused. (arena-logic.js · addBot)
- Sight: targets within min(gun range, 300 u ≈ 1950 HU) with a real line of sight (walls and full-body smoke block). The nearest visible enemy is chosen. (arena-logic.js · sees)
- Aim: turn rate 6 rad/s; strafe at 14 u/s while fighting. Firing rules are in 5.13. (arena-logic.js)
- Reload from reserve when empty; with no reserve, the side pistol. Rounds go in at CS2's mag-in moment. (arena-logic.js · botReload)
- Reloading or under 40 HP, a bot steps to cover: the nearest walkable spot within 20 u hidden from the target, at 30 u/s, re-chosen every 1.5 s. (arena-logic.js · findCover)
- Bots run (34 u/s) from an HE in the air within 40 u (≈ 260 HU) and from fire on their floor. (arena-logic.js · danger)
- Bots walk at 26 u/s. Deathmatch: wander between spawns. Defuse: Ts to the round's site; CTs to a site by bot number (odd A, even B); all CTs retake a planted bomb. (arena-logic.js · defuseBot)
- Bots open doors on their path and smash non-glass breakables in their way. (arena-logic.js · openDoorOnPath)
- Deathmatch bots start, by creation order, with AK-47, M4A4, AK-47, SMG, M4A4, shotgun, AK-47, AWP (repeating). Defuse bots buy (2.9). (arena-logic.js · BOT_GUNS)
- Bot teams (host, Defuse): Auto (fill and balance) or Manual (host sets T and CT counts, T + CT ≤ 11, and moves single bots; never auto-moved).
  Applies at once in the lobby or warmup, else next round. The setting carries between matches. (arena-logic.js · 'settings', moveBot)
- Bot chatter is voice-only radio to the bot's team and spectators. A human radio command gets "Affirmative" from the nearest living bot teammate 0.5–1.5 s later.
  Bots never act on radio commands. (gd-bot-chatter.js)
- The host plans at most one new bot route per 50 ms tick. [GD] (arena-logic.js · ROUTES_PER_TICK)
- Bots never crouch, jump, use ladders, buy armor or grenades, or take fall damage.

### 9.7 Bot takeover (Defuse only)

- When dead, watching a living bot of your side, press E. (arena-defuse.js · takeover)
- Only in live or planted rounds; not in warmup, freeze, after the round or match, while paused, in Practice or Deathmatch.
- Once a round per player, and each bot once a round. Not while it plants or defuses, or if someone else controls it.
- You get its position, look, HP, armor, gun with its rounds (plus your side's pistol), no grenades, and its bomb and kit.
- Everything done in it (kills, damage, money, plant, defuse, MVP) is the bot's. Buying is refused.
- Control ends at your death in it, the round's end, a side change, a new match or your leaving; on leaving, the bot carries on.

### 9.8 LAN room

- One computer runs the room. Ports: TCP 8090 (game), 8091 (HTTPS, for browser team voice), UDP 47791 (desktop game list). (lan/room.mjs; desktop/main.mjs)
- At most 12 people, host included. The 13th gets "Room full (12/12)." (lan/room.mjs)
- Passcode: a random 6-character code saved across restarts; the host may set 4–12 letters or digits.
  A wrong code gets "Incorrect passcode. Ask the host." People already in stay when it changes. The broadcast never sends the code. (lan/room.mjs · roomCode)
- Host identity: a secret key known only to a page on the room's own computer. Only one host may be connected. (lan/room.mjs · hostKey)
- Names are made unique by adding " 2", " 3"… (lan/room.mjs · uniqueName)
- Joining under a name already in the room replaces that seat if its stream is closed or it has been quiet over 3 s. A guest can never take the host's seat. (lan/room.mjs · /api/join)
- Page and host must run the same protocol version; another version is told to reload. 1.9.2 is `gd1-4` (stage 2's weapon modes;
  stage 4's fire on water and the pose's animation state `ga`); 1.9.1 was `gd1-1`. [GD] (arena-logic.js · NET_PROTOCOL)
- A seat is freed by Leave, by 30 s with no request, or by a closed stream not back within 10 s. Pages rejoin by themselves every 2.5 s. (lan/room.mjs; multiplayer.js)
- A guest loads the host's map file once (22–56 MB per CS2 map), then from cache. Until it reports the same file loaded, it is "loading":
  not spawned, not shootable, not counted alive, never given the bomb, not reached by grenades. (lan/room.mjs · /api/arena-ready)
- The desktop app announces a hosted game every second; where broadcasts are blocked, Join scans the local /24 network on port 8090 (at most every 5 s). A game is dropped after 9 s without news. (desktop/main.mjs)
- While hosting, the desktop app blocks app suspension. (desktop/main.mjs · keepAwake)
- No player kick: the host can only move a person to Spectator. (lan/room.mjs)

### 9.9 Host vs client

- The host decides: match start and end, every action (buy, drop, pickup, throw, plant, defuse, door, team, takeover…), HP and damage
  (every hit re-traced), respawns, rounds, money, the bomb, grenades, drops, bots, radar spotting, and voice / chat / radio delivery. (arena-logic.js; lan/room.mjs)
- Your client decides your own movement and pose (sent ≈ 30 times a second), within the host's gates (3.13). Fall damage is judged by the host from your reported landing.
  Your movement-sound state (walking, ducked, landed…) is sent with the pose and checked by the host (3.13); everyone's footsteps follow it (10.2).
- Host-only actions ("Only the host …"): End warmup now, pause, restart round, move to spectator, next map, move bot, settings, change map, restart.
  Everything else is open to every player under its own rules. (arena-logic.js · arenaApply)

| Host setting | Applies |
|---|---|
| Change map | at once: a full new match on it (sides kept) |
| Restart | at once |
| Next match map | at the next match |
| Bots (0–11), difficulty | at once |
| Freeze time (0–15 s) | lobby, warmup, Deathmatch: at once; Defuse match: next round |
| Warmup (0–600 s) | only while the lobby runs |
| Reserve ammo (Magazines / Bullets) | lobby, warmup, Practice: at once; Defuse: next round; Deathmatch: next match |
| Rules / preset | lobby, warmup: at once; during a match: next match |
| Bot teams | lobby, warmup: at once; else next round |
| Pause, restart round, move to spectator (Defuse) | at once |

(arena-logic.js · arenaApply 'settings')

- Request limits per player per second: poses 45, hits 60, voice signalling 60, anything else 35; over that "Too many updates". (lan/room.mjs · RATE)

| What | Rate |
|---|---|
| Host tick (bots, rounds, grenades, drops) | every 50 ms (20 Hz) |
| Positions to every page | every tick, and when a pose arrives (at most every 30 ms) |
| Your pose to the host | every 33 ms in a match, 66 ms outside |
| Radar spotting | at most every 66 ms (≈ 15 Hz) |

(lan/room.mjs; multiplayer.js)

- Every match time is the host's clock; each page learns the offset, so computers whose clocks differ still agree. (host-clock.js)
- Remote players are drawn in the past by clamp(50 ms + network lateness + their send interval, 100, 400) ms; motion is extrapolated at most 100 ms.
  The delay and the clock offset ease together; the moment drawn runs at most 2 % fast, up to 10 % only while catching up after a stall (3.15). (multiplayer.js · playOffset)
  A jump over 80 u/s (≈ 520 HU/s) or a sample over 600 ms old snaps at once. (multiplayer.js · DELAY)

### 9.10 Communication

- Team voice (hold K) only between current teammates in Defuse; spectators with spectators; the dead still talk to their team. No voice in Deathmatch. (lan/room.mjs · voiceTeam)
- Chat: team chat reaches your side. All chat reaches everyone, except that during a live round the dead and spectators reach only the dead and spectators.
  One message per 0.7 s per kind, 120 characters. (gd-radio.js · chatRecipients)
- Radio (Z): only living T or CT players; reaches your side (alive or dead) and spectators, never the enemy. The host adds your callout (place name).
  One call per 1.5 s, 60 per round. [CS:GO, low confidence] (gd-radio-host.js; gd-radio.js)
- Pings (mouse3): only in a match, on a side, alive. Within 4000 u. Five tokens, each back 20 s after use [WEB]. Reach your side and spectators. (lan/room.mjs · /api/gdping)

### 9.11 Map rules

- Spawns: each side's spawn points plus spots 6.5 u and 13 u around them (8 directions), each with floor all round, 72 HU headroom and at least 5.5 u apart. (arena-maps.js · spawnSlots)
- Doors [CS2 prop_door_rotating]: E within 7 u opens a door away from you or shuts it; walking into a door never opens it.
  A swing takes ≈ 0.445 s (200°/s, metal doors: Nuke, Overpass, Cache) or ≈ 0.556 s (160°/s, Inferno's wooden door).
  A door will not shut onto or swing into a living body (it tries its other side). A second press within 300 ms is ignored. Double doors swing together.
  Nuke's, Overpass's and Inferno's doors break (5.12, 1.9.4); Cache's never. Every round shuts all doors, makes them whole and restores all glass. (gd-doors.js)
- Doors that stand open in CS2 and never move (Dust II's long doors, mid doors and B doors) are part of the map: no E, always open, passable between and around the leaves as in CS2 (3.7). [CS2]
- Water: see 3.10. Bomb reset volumes: Cache only (7.7).
- CS2's Wingman / Retakes-only walls, doors and props are removed from maps imported before v52. (cs-maps/cs2-mode-props.js)
- Nuke's radar shows the lower level when your feet are below −495 HU. [CS2] (gd-radar.js · lowerFeet)

### 9.12 Frame rate (your computer only)

The frame rate never changes a rule: movement and the clocks run in fixed ticks (3, "128 Hz at any frame rate") and the host decides everything else.
These settings are each player's own and are never sent. (1.9.2 ITEM 19)

- Maximum FPS in game (console fps_max): Auto by default — the display's refresh clamped to 120–240 (120 on a 60 Hz laptop, the same as CS2's
  fps_max default 120 [WEB DumpSource2 convars.txt; the install ships no cfg]); 60–1000, or 0 = unlimited. Below 60 is set to 60 [GD].
  (player-preferences.js · FPS_DEFAULT, fpsDefaultFor, fpsMaxCommand)
- VSync (Settings → Video, beside Maximum FPS): On by default [GD: CS2's default is not in the install, and a fanless laptop drawing frames its
  screen cannot show only heats up]. With VSync on the game draws at most one frame per display refresh — so on a 60 Hz screen
  every preset stops at exactly 60 fps whatever the limit, and "Unlimited" means one frame per refresh. That was the 60 fps "cap" on Macs:
  requestAnimationFrame is tied to the refresh in Chrome and in the desktop app alike. (gd-vsync.js; frame-gate.js · createFrameGate)
- VSync Off (desktop app only; applies after a restart, which Settings offers): the app starts Chromium with --disable-gpu-vsync and
  --disable-frame-rate-limit, and Maximum FPS in game alone caps the frames, on a fixed schedule (fps_max 0: no limit). Screen tearing is possible.
  Under a limit the next frame is drawn from a timer right after the last one (an empty rAF tick would make Chromium wait for the display),
  unless a frame keeps the main thread over 0.8 of the limit's slot (back under 0.6): then frames run as fast as they finish, as with fps_max 0. [GD]
  A browser always runs with VSync on (the option is disabled there). (desktop/main.mjs · switchesFor; frame-gate.js · free run, ahead; app.js · rafSleep)
- Graphics backend (Settings → Video, the Windows desktop app only; 1.9.8): how WebGL reaches the graphics card. Direct3D 11,
  Windows' own default, adds nothing; OpenGL or Vulkan start the app with --use-angle=gl / vulkan, for a PC whose Direct3D 11 driver
  stutters. Saved with VSync, applies after a restart. The Windows app also draws on a low-latency canvas (frames reach the screen
  without waiting for the page compositor) and never treats a covered window as hidden. (gd-vsync.js · ANGLE_BACKENDS, switchesFor;
  desktop/main.mjs; app.js · desynchronized)
- Graphics backend Auto (1.9.13, the Windows desktop app): until the player picks a backend in Settings, the app checks the active
  graphics chip at start-up. On Intel graphics it uses OpenGL, else Vulkan if OpenGL gave no WebGL on the GPU, else Direct3D 11. When
  that is not the backend it started with, it saves it and restarts once, before any window opens. Other graphics chips keep Direct3D 11.
  A backend picked in Settings (or a non-default one saved before 1.9.13) is never changed. The page reports the WebGL renderer it got;
  a software renderer, no WebGL, or a start that never reported back moves Auto to the next backend. [GD: measured on a Dell Latitude
  5550 with Intel graphics, 1.9.12's performance test — Direct3D 11 55–56 fps with a frame a refresh late several times a second,
  even with an empty scene; OpenGL and Vulkan a steady 60.] Settings shows the backend in use with "(Auto)".
  (gd-vsync.js · autoAngle, softwareRenderer; desktop/main.mjs · autoBackend, desktop:renderer)
- Shooting as CS:GO (1.9.13): every gun's accuracy, recoil and spray seed are CS:GO's (its last items_game.txt, CS:GO 1568).
  CS2 kept them for 30 of 35 guns; the MP9, MP7, MP5-SD, FAMAS and Zeus take CS:GO's. The recoil index recovers as the accuracy
  does, ×0.1 per the gun's recovery time (crouched or standing, toward its Final value deep in a spray); under 0.05 it is 0
  (bolt and pump guns: one step per 0.6 cycle, as before). The view shows 45 % of the aim punch at once. [GD: Valve never
  published the index's reset rule; the gun's own CS:GO recovery times, matching the ~0.5 s players measure.]
  (weapons-data.js · recoilRest, CS2 table; lab.js · viewPunch; tests/gd-csgo-shooting.mjs)
- Medium on Windows (1.9.13): the HUD's backdrop blur off (Low's flat fill), the baked light map capped at 4096, and the dynamic
  resolution's floor 0.6 of the preset's pixels (instead of 0.75), to hold 60 fps on a laptop's Intel graphics. Full map, live sun
  shadows, bloom, textures, decals and ragdolls as on Medium elsewhere; macOS unchanged. [GD] (gd-preset.js · windowsMedium)
- Quitting the desktop app closes the room's open connections at once (1.9.13), so a request still in flight never keeps the app
  open. (lan/room.mjs · close)
- VSync's default: On everywhere (1.9.9). 1.9.8 started the Windows app with VSync Off; on a real Windows office laptop that
  stuttered worse than On (frames timed on GD's own clock beat against the compositor's refresh). A VSync the player saved is
  kept. [GD]
  (gd-vsync.js · vsyncDefaultFor, VSYNC_DEFAULT_WIN; desktop/main.mjs)
- With VSync off the dynamic resolution still aims at the display's refresh at most (it never blurs the picture to draw frames the screen
  cannot show) and Auto graphics' FPS target may go above the refresh. [GD] (frame-gate.js · interval; gd-auto-quality.js · effectiveTarget)
- Performance overlay (F9, Settings, or console cl_showfps 1 — CS2's fps meter cvar, default 0 [WEB convars.txt]): fps, frame time
  p50 / p95 / p99, CPU time, GPU time (timer queries) or, where the GPU gives none (Apple's Metal), the "GPU tail" — the GPU work left
  after the CPU finished a frame, probed once a second while the overlay is on — draw calls, triangles, texture memory, fps_max, VSync and
  the display's refresh, and what holds the frame rate ("limit: display 60 Hz (VSync)", "CPU", "GPU"). (gd-perf-overlay.js · limitOf; app.js · gpuTailDue)
  The overlay's (and Settings') "VSync off" is also shown when the start-up refresh probe saw rAF run free, or when 28 of the last 32 frames
  came faster than 3/4 of a known display refresh (Chrome started by hand with the two switches at fps_max 0 never has the < 2 ms gaps the
  frame gate looks for); this is display only, the frame schedule is unchanged. [GD] (frame-gate.js · looksFree, PROBE; gd-vsync.js · VSYNC_LIVE)


### 9.13 Night Defuse [GD; CS2 has no night mode]

- Its own mode on the start screen: Defuse's rules and maps, at night. The host chooses it; every computer in the room
  draws night from that one choice. (gd-night.js · isNight; gd-world.js · setMode)
- The map is dark: no sun, no fog, no moonlit patches; CS2's own lamps light their pools. The host's Moonlight (0–100 %,
  25 % by default) brightens or darkens it for everyone. (gd-night.js · moonOf, moonScale; gd-night-view.js)
- A flashlight on every gun, free, on at the start of each life; L switches it. Others see your beam. The Tactical
  Flashlight ($500, Gear column, Night Defuse only) gives a stronger, wider beam, kept like armor. (gd-night.js · FLASH, STRONG)
- Night vision goggles: rule 2.10. Radar at night: rule 10 (an enemy shows only while your beam or your goggles reveal him).
- Bots see an unlit enemy only up close, or in their own beam, or when he is lit or just fired. (gd-night.js · botSeesAtNight)
- A night match never changes a day match (1.9.8): each map keeps its own day light as its loader set it (sun, fog,
  exposure, bloom: the day profile). Night is built from that profile and never writes it, and leaving night rebuilds the
  day from it. Nothing about night is saved between matches. (cs2-render.js · DAY_LIGHT; gd-exposure.js · GD_LOOK_DAY;
  gd-night-view.js · look, day; tests/gd-day-after-night.mjs, tests/browser/gd-day-after-night-shots.mjs)

---

## 10. Radar and sound information

### 10.1 Radar spotting (Defuse)

- The host decides who is spotted, about 15 times a second: not spotted, spotted by a living enemy, or heard firing.
  Clients draw enemies only by that, so a modified page cannot see more. (gd-radar-spot.js)
- Spotted: an enemy in line of sight within 1000 HU is spotted whichever way the spotter looks;
  beyond that only when the spotter looks within ≈ 5.1° of him (dot 0.996), at any range. [WEB radar cvars] (gd-radar-spot.js)
- The line of sight is the host's (map sight lines; smoke hiding the whole body blocks), to the eye, else the chest. Dead players spot nobody. (gd-radar-spot.js)
- Heard firing: an enemy who fires an unsuppressed gun within 90 u (≈ 585 HU) of any living opponent shows for 600 ms.
  The MP5-SD never reveals; the M4A1-S and USP-S only with the silencer on (1.9.2: the host's mode in the pose). [GD 90 u] (gd-radar-spot.js · HEAR, QUIET, quietPose)
- A spotted enemy is shown where he is, with a ring when first spotted. Lost, he stays 2 s as a faded "?" at his last spot. A killed enemy shows a red ✕. (gd-radar.js · LINGER)
- Teammates always show (with facing); dead teammates as ✕. (gd-radar.js)

| Bomb state | Terrorists | Counter-Terrorists | Spectators |
|---|---|---|---|
| Carried | C4 by the carrier | not shown | C4 by the carrier |
| Dropped | always | only while a living CT has line of sight to it (within 500 u on map-file / nav maps, 220 u on built-in maps) | always |
| Planted | always (blinking) | always (CS:GO's "spotted" rule is off) | always |

(gd-radar.js · CT_BOMB_SPOTTED = false)

- Dropped kits show to CTs and spectators. A defusing CT gets the defuser icon for his side and spectators. (gd-radar.js)
- Spectator radar: every T and CT. Dead radar: centred on and turned with the player you watch. (gd-radar.js)
- Deathmatch radar (no host spotting): an enemy shows only while you (alive) see him within 500 u on map-file / nav maps or 220 u on built-in maps, all round,
  walls and smoke blocking, or when he fires unsuppressed within 90 u of you. (gd-radar.js)
- Enemy decoys show as an enemy dot on the other side's radar while firing. (gd-radar.js; arena-nades.js · decoyBlip)
- Radio calls pulse at the caller's spot for 3 s; pings ring at their mark, for the side that gets them. (gd-radar.js)
- Your own noise ring (you only) shows how far your sound reaches: steps (running over 135 HU/s) and landings 1100 HU;
  a jump's push-off 494 HU; a shot your gun's distance (AK-47 2500 HU; USP-S / M4A1-S 1400 HU) [CS2 curves]; walking, crouching, standing: none.
  The step ring follows the same movement state as your steps (10.2), so slowing from a run with Shift held shows none. (gd-radar.js · PlayerSound; gd-step-state.js · stepAudible)

### 10.2 Sounds that give information

- Footsteps come from the mover's own movement state, never from guessing at snapshots. [GD 1.9.2; CS2's server plays every footstep, mp_footsteps_serverside 1 — WEB]
  Each pose carries state bits: moving (over 135 HU/s on the ground, over 40 HU/s on a ladder), walking (Shift held), ducked (crouched hull),
  on the ground (not on a ladder), landed (a landing from the air since the last pose), on a ladder. The host checks them (3.13). (gd-step-state.js · MV, moveBits)
- A step is heard only when moving on the ground and not walking, not ducked, not on a ladder. [CS2 135 HU/s rule; walking and ducked silent]
  So a Shift-walk is silent to everyone, the slow-down from a run after Shift is pressed included, and so is a walk sliding along a wall
  (up to ≈ 184 HU/s). Crouch-walking (85 HU/s) is silent. Up or down stairs, ramps and through shallow water the same. (gd-step-state.js · stepAudible)
- Your own walk is silent to you as well: CS2 has no quiet local walk step (its game_sounds_footsteps.vsndevts has only the run step, landings,
  ladder and wade events). [CS2] (lab.js)
- Your own steps play every 0.32 s; others' every 0.3 s, the first the moment the step becomes audible (a peek is heard as it starts),
  0.1 s later after a landing. The state used is the one at the moment the body is drawn. Steps are heard from 20 HU above the feet. (lab.js; gd-step-state.js · stepDueBits)
- Step surfaces: concrete, metal, wood, grass, carpet, and on CS2 maps metal vent and metal grate (a metal floor whose CS2 surface property is metalvent / metalgrate,
  e.g. Nuke's vents). They play CS2's CT_MetalVent.StepLeft / Land_MetalVent.StepLeft (reverb 0.3) and CT_MetalGrate.StepLeft / Land_MetalGrate.StepLeft
  [CS2 surfaceproperties_footsteps.txt, game_sounds_footsteps.vsndevts]; until those are imported they play CS2's solid-metal steps. (map-light.js · SURFACES; gd-sounds.js · STEP_BASE)
- Host bots carry no state bits: their steps are judged from their speed over 250 ms of snapshots (over 135 HU/s, a start over 160 HU/s
  in the last 125 ms at once, the drawn body over 60 HU/s); bots never make landing or ladder sounds. (gd-sounds.js · stepDue; multiplayer.js)
- Footstep range: full volume within 116.6 HU, fading to silence at 1100 HU. [CS2 curve] (gd-sounds.js · GD_RANGE.step)
- Landings: every landing from the air plays, for you and for others (the host's landing count). A step down stairs (≤ 18 HU, the feet
  snapped down, never in the air) is never a landing. [GD 1.9.2] (arena-move.js · moveStep; multiplayer.js)
  Others hear a landing when the host's count moves on by 1–8; a count that starts again (a rejoin) is none. [GD] (gd-step-state.js · landedSince)
- Ladder rungs every ≈ 0.4 s while climbing faster than 40 HU/s, not while walking (Shift). [GD] (lab.js; gd-step-state.js · ladderAudible)
- Water has its own step, wade and splash sounds. Going into or out of water splashes, except while walking or ducked; a walk in water is silent.
  A landing in water always splashes (land.water / land.wade, Water.PlayerEnter when not walking or ducked), as loud as it hit:
  0.4 at a step-off, rising to full at 500 HU/s. [WEB: CS2's shift-walk in water is meant to be silent (a 2024 bug report) and its silent
  drops into water were fixed; the gain curve GD] (multiplayer.js; lab.js; gd-step-state.js · quietMove; gd-water.js · splashGain)
- Swimming (waist deep or more, level ≥ 2, moving over 40 HU/s): CS2's Player.Swim (water_wade_01…06, volume 0.55, heard to 620 HU) at once,
  then once a second, never sooner after the last stroke (a stalled frame or a flicker at the waist line does not restart it); silent while walking (Shift). [CS2 sound; the 1 s cadence, the speed floor and the rest GD: CS2's swim cadence is not in its files] (gd-water.js · swimDue, SWIM_SND; gd-water-fx.js · waterSwim)
- With your eye under a water surface the world sounds muffled: a low-pass at 700 Hz and −6 dB, eased in over 50 ms.
  CS2's Player.AmbientUnderWater is at volume 0 and its underwater dsp is not in the files. [GD] (spatial-audio.js · underwater; gd-water.js · UNDERWATER)
- Bullets into water: CS2's splash and Water.BulletImpact where the bullet meets the surface; no decal on water (CS2's "water" impact has no
  impactDecalName). The bullet goes on to the bed, which takes its impact. Grenades (BaseEntity.EnterWater) and dropped items (Physics.WaterSplash) splash too. [CS2] (gd-water-fx.js)
- Walls muffle sounds: up to −24 dB and a low-pass down to 500 Hz, by the thickness crossed (one 26 HU concrete wall ≈ −9.6 dB). (gd-sounds.js)
- Suppressed guns (USP-S and M4A1-S with the silencer on, MP5-SD) have no distant sound layer. With the silencer off the USP-S plays Weapon_USP.Single
  (CS2 gives it no distant layer either) and the M4A1-S Weapon_M4A1.Single with Weapon_M4A1.SingleDistant [CS2]. Everyone hears the host's mode. (gd-sounds.js · gun.usps_off / gun.m4s_off; multiplayer.js)
- The silencer switch's screw sounds (CS2's clip events, ClientOnly) and the burst toggle (Weapon.AutoSemiAutoSwitch [GD pick]) are heard only by you. (weapons.js; gd-weapon-modes.js · SILENCER_SND)
- Bullet crack: an enemy bullet whose path (eye to where it stopped) passes within 72 HU of a short upright segment from your eye down 24 HU,
  without hitting you, cracks at its nearest point, at most once per 0.1 s. Worked out on your own computer from the shots it already draws.
  [CS2 sound BulletBy.Supersonic.Crack; the rule is Source's FX_TracerSound, from memory] (gd-nearmiss.js)
- Bomb sounds: the plant start reaches 1102 HU; the plant completion 299 HU; the defuse start plays at the bomb for everyone; a spark (cone cut) is heard to 1000 HU. (arena-ui.js · bombActs)
- A flash ring plays when you are blinded over 1.9 s. (arena-nades-view.js)

---

## 11. Not in GD / differs from CS2

### Not in GD

- No Casual, Wingman, Arms Race or Retakes mode; no map rotation beyond the host's single "next match map".
- No radial weapon menu (CS2 cl_quickinventory_lastinv: a tap selects the last weapon); Q and the wheel do that job.
- No healing of any kind, no environmental damage besides falls, fire and the bomb. No drowning: as in CS2, no reachable water on its maps is eye deep (3.10).
- No flash assists; no CS2 scoreboard score column.
- No collateral penetration through players: a bullet stops at the first body.
- No surf, no slippery surfaces, no moving platforms for players, no soft push-apart between players.
- No armor repair price: a damaged vest with a helmet pays the full $1,000 (or $650 for the vest alone).
- No selling of items from earlier rounds; no giving or dropping money; no buying for a teammate.
- No money for assists, killing the bomb carrier or surviving.
- No short-handed team bonus (CS2 competitive: cash_team_bonus_shorthanded 1000); its trigger is not in the data.
- No player kick, ban, vote-kick, team-kill kick or AFK kick; no votes or timeouts besides the host's pause.
- No coach slots, GOTV or spectator delay; no free camera or third-person spectating; spectators cannot watch anyone.
- No mp_limitteams or mp_autoteambalance settings; no per-team cap beyond "one ahead"; no bot quota fill.
- Bots: never buy or carry armor or grenades, never throw, never crouch, jump or use ladders, take no fall damage, are never slowed when hit,
  ignore loadout slots, do not trace bullets (dice rolls by distance and skill, no wallbangs, shotgun pellets in one zone), and ignore radio commands.
- No practice-mode bomb or bomb console command.

### Differs from CS2 or unverified

- Icons (1.9.2 ITEM 17): the Loadout screen draws stock items with CS2's equipment SVGs (the owner's choice); CS2's own Loadout shows item renders.
  The scoreboard's round-history strip still uses GD's own marks, not CS2's icons/ui (kill, timer, bomb, defuser). (gd-loadout-view.js · loPic; gd-round-panel.js · historyHTML)
- Movement is client-authoritative: the host only checks a 500 HU/s horizontal speed gate (never heights) and applies fall damage.
- Tick rate is GD's own 128 Hz, not 64 Hz + sub-tick (measured: same times within a CS2 tick, distances within 2 %). Below ~16 fps the game runs slower than real time.
- GD has a Dynamic resolution setting (3.15; Auto: on for Very Low / Low / Medium). CS2 has none on PC. It never changes play. [GD]
- Medium at 1080p is not shown to hold 60 fps with a 1 % low of 45 on weak hardware (1.9.2 ITEM 20). npm run bench on an M3: 60 / 56–57 at CPU ×1; at CPU ×2.5
  (≈ i5-8250U / M1 main thread) Dust II 59.7 / 41.3, Mirage 59.7 / 37.1, Inferno 56.9 / 21.2; at ×4 41–44 / 15–22. The M1 8 GB and UHD 620 were not measured. [GD]
- UNVERIFIED, waiting for the owner: jumping and landing still use the pre-2026 stamina rules (GD behaves as sv_legacy_jump 1, with sv_staminajumpcost 0.08
  and sv_staminalandcost 0.05). The build default is sv_legacy_jump false [WEB convars.txt]: CS2's January 2026 jump costs no stamina and slows a landing by
  "a simple function of landing time" that Valve has not published. GD measured: a running knife jump lands to a slowest 137 HU/s and is back to 99 % in 0.57 s
  (tests/gd-move-measure.mjs). No CS2 reference has been measured: this computer cannot run CS2 (it has only CS2's extracted files) and no demo of a
  running-jump landing is at hand. To close it: offline CS2 with cl_showpos 1 (or a demo), a running knife jump on flat ground; record the slowest speed after
  landing and the time back to 99 %, then model the 2026 landing or keep this line.
- UNVERIFIED, waiting for the owner: ladder climb is 200 HU/s (the parity document's target); the build's sv_ladder_scale_speed 0.78 ("scale top speed on ladders")
  [WEB convars.txt] is not applied. If it scaled the 200 HU/s climb, CS2 would climb at 156 HU/s. To close it: getpos twice over a timed climb in offline CS2.
- UNVERIFIED, waiting for the owner: the quick switch keeps each weapon's cycle (5.9: an AWP shot, Q out and back, fires at 1455 ms, not at 60 ms + its 1267 ms deploy). That is the safe reading of the parity document's "Q must not bypass the cycle beyond what CS2 allows"; whether CS2 lets the deploy replace the remaining bolt has not been measured (this computer cannot run CS2). To close it: offline CS2, host_timescale 0.1, AWP shot then Q-Q at once; time the next shot (or read m_flNextPrimaryAttack / the next-attack tick) against 1.455 s and 1.267 s. The same applies to the no-zoom-while-drawing rule. [GD] (weapons.js · equip cyc)
- Mouse wheel: CS2's defaults are wheel up invprev and wheel down invnext; GD keeps wheel down on Jump (its own default since 1.x), so the next weapon starts unbound. [GD] (input.js · ACTIONS)
- The acceleration's weapon scale (3.3) is GD's reading of sv_accelerate_use_weapon_speed; it matches its documented effect.
- Body radius against the map is ≈ 8.45 HU, not 16 HU, except in hull zones (vents, doorways, narrow ways: 3.5), where it is CS2's 16 HU hull against the real collision sampled every 8 HU (±4 HU). The hull everywhere was measured (1.9.2, 8 maps): the cost fits (≤ 1.9 µs a tick), but the 8 HU sampling then blocks a Nuke vent-mouth jump, a Nuke ladder, Inferno's wooden door and adds 2 Dust II edge snags, so it stays in the zones (3.5). The map file's triangles have no player clips, so no exact hull trace. Player collision uses axis-aligned square hulls. Wall sliding is a little off on walls 10–15° off the grid.
- Crouch-spam and duck timing are CS:GO SDK values. Crouched eye height 46.045 HU is CS:GO's (not in CS2's files; 1.9.2 ITEM 23 kept it). The 9 HU crouch-jump tuck is an approximation.
- Fall damage (580 / 1024 HU/s) is CS:GO's (not in CS2's files; CS2's sv_falldamage_scale 1); armor does not reduce it.
- Tagging (the slow rule and 0.4/s recovery) is CS:GO's, unverified. SMGs' 0/0 values use GD's 0.5 (CS2's own handling of a 0 is in its code). Tagging and aim punch run only on the victim's computer.
- Aim punch from being hit (0.06°/HP, × 0.15 with any armor, 4° cap) and the 4° view-punch cap are GD's approximations (CS2 has only mp_flinch_punch_scale 3 in its files).
- Spray patterns are made from CS2's weapons.vdata recoil fields, but the table and decay rules around them (random stream, 55 % blend,
  4-shot suppression, decay 8/s + 18°/s, velocity 4.5/s, scale 2) are the Source SDK's and CS:GO's [WEB]: CS2's binaries are not in the install.
  Measured result: sprays within 4 % of CS2's measured sizes (5.6). The yaw sign is the Source one (a positive table angle kicks right), and it gives the
  AK-47 (a little left, right, left) and M4A4 (a little left, right, left) the directions CS2 spray guides describe. Whether CS2 seeds the
  second (scoped / fan, and the weapon modes' burst / silencer-on) table afresh or carries on the first one's stream is not shown by the install: GD reseeds per mode [WEB].
- 45 % recoil tracking and the 0.055 view punch are CS:GO values; CS2 has no such cvars and the install cannot show the values.
  CS2's cl_crosshair_recoil option (the crosshair follows the aim punch) is not in GD.
- The wallbang formula is CS:GO's; the loss is taken from base damage and turned into a multiplier; the surface damage modifier is unused.
- Armor rounding is GD's reading of CS2. Arms and neck counting as armored chest is CS:GO's rule (arms: public CS2 tools agree; neck: unconfirmed).
- Hit boxes on a moving body (4.9): the hit flinch is followed by the capsules (1.9.4 final round) [GD; CS2 poses its hit boxes from the animated body]. A body hit in the last 0.3 s is
  drawn flinching (gd-flinch.js: pelvis, spine_0 … _3, neck_0 and head_0 tipped about a horizontal world axis and twisted about up); the capsules take the same turns
  in the same order, each group about its bone's place (spine_1 … _3: the pose's pivots; pelvis, spine_0, neck and head: the point of their capsule's axis nearest
  the bone, from the file's raw boxes). The numbers are flinchOf's own (gd-flinch-pose.js flinchAt: no three.js, the host loads it). The shooter's page keeps the
  host-clock moment, the newest hit record and the place it drew the flinch with (multiplayer.js flT / flI / flX / flZ — on animated frames only), poses its own
  capsules with it and names the moment and the record in the hit (action.fa / fi); the host recomputes the flinch from its own records at that moment
  (within 600 ms back, 100 ms ahead of its clock; only records the page had) — nothing is taken on trust. Not while planting or defusing (the drawn body does not
  flinch then). Before: after a head shot that did not kill, the drawn head stood 3–7 HU from its 4.3 HU capsule for ~0.15 s (measured against the drawn CS2
  agent, 400 random flinches: 61 over 3 HU, worst 7.1 HU; now worst 0.36 HU). (gd-flinch-pose.js; gd-hitboxes.js · flGroups, capsuleAtFl; combat-logic.js · traceShot, FLINCH_BACK)
  Reloads, plants, the crouch's ease, draws, shots, knife swings, throws and
  defuses are followed (1.9.4); a fast hand can sit up to 7 HU off between two of the 20 samples a second (a draw's first 0.1 s, a throw's swing). [GD]
- The jump (1.9.4 round 8) [CS2 clips rifle/pistol/knife jump, air, idle_crouch; GD weights]: the take-off and the landing are stamped from the pose stream (the moment the
  in-air bit flips, half way between a ground pose and an air pose), on the host and every page alike. From the take-off CS2's jump clip plays (0.4 s, then the in-air pose)
  and its share of the legs eases in as 1 − e^(−15 t); from the landing that share eases out at the same rate from where the jump left it, and the knee dip (CS2's crouch
  idle legs) is 0.45 at the touch-down, gone in 0.25 s. Crouched in the air: the crouch legs. The capsules' legs blend the same clips by the same weights (the file's
  `loco.cls.*.jump` 20 samples a second and `dip`, an addition 1.9.3 reads past). Before: the capsules took the in-air pose at once at the take-off and the standing pose
  at once on landing while the drawn body eased — the head 2.5 HU off at the take-off and 4.2 HU on landing; now within 0.1 HU (every capsule within 1 HU).
  (gd-agent-anim.js · airStep, airAt, airWeights; gd-hitboxes.js · animPoseNow; cs2-agents.js · animator; tools/import-cs2-sleeves.mjs · poseLoco)
- The legs' 45° turn limit standing still and the ladder clip's 2.5 cycles a second cap are GD's (3.17). The agents' second and third levels of detail are GD's own (CS2 has one).
- The R8 hammer delay (234 ms) is a CS:GO code value. The R8's fan mode raises its run speed to 220 HU/s.
- The Negev's slow-while-firing lasts one cycle + 50 ms after the last shot (CS2's duration unknown).
- Skins: the pattern seed moves only GD's built-in finishes; a CS2 finish is drawn from one bake per kit (CS2's own pattern placement for one seed), so two
  CS2 finishes of one kit look the same whatever their seeds (a Case Hardened's blue share does not change) [GD]. Stickers and StatTrak™: removed in 1.9.4 at the
  owner's decision (CS2 has both) [GD].
- Bullets-model reserve counts are unverified; the Magazines model's "rest of the old magazine is lost" comes from press reports.
- The legacy range field (used by bots and record-less hits) can differ from CS2's range.
- The jump-apex inaccuracy term is GD's reading of the field name.
- Inspect: E (use) ending an inspect follows the owner's CS2 list; CS2's game code is not in the extract to confirm it. R with a full magazine inspecting
  rests on the owner's CS2 observation (medium confidence). That inspect_should_loop means "F held", that every F key-down raises action_reset (so
  F again restarts the inspect at all — the graph only has the ForceRestart it would take), that each press re-rolls (not only each state
  entry) and the 0.15 s buffer come from the web and the owner's spec, not the install. The owner's spec checked against the install (1.9.3):
  inertialized pose matching (~0.15 s) and an 85 / 15 split are contradicted (eased crossfades of 0.30 / 0.20 s; weights 2 : 1, AK 5 : 1,
  2 : 1 : 1); Intro / Loop / Outro is on every inspect clip, not only the Butterfly, Talon, Revolver and Molotov; 11 inspect sound events lack
  "localplayeronly" (Inspect.Gear.*, the Skeleton's spin, …). Weapon charms and inspect links / paint seeds are not done: GD has neither. [GD]
- Hand IK: CS2's Two Bone IK bends the arm about armUpperShoulder (animated in CS2's clips, moving up to 55 cm over an inspect; not
  baked into GD's sets); GD turns its straight arm piece about arm_upper's root and slides it (the least root movement that puts the
  hand on its target), so during a crossfade the arm's far end can sit differently from CS2 while the hands match — once measured in
  view where 1.9.3's was not (Sawed-Off, F again late in its inspect, 2 frames; a 60° 16:9 test camera — filmed in the game at 1/20
  speed the sleeve's end never shows). The pivot was compared with CS2's own Two Bone IK rebuilt from CS2's raw clips (which keep
  armUpperShoulder; F again at 25 / 50 / 75 / 90 % and E, 0.3 s crossfades): about the root, the elbow, the middle or 30 cm behind the
  root, none is closest on every weapon (worst arm-root offset from CS2: root 115 cm, elbow 77 cm, Sawed-Off; elbow worse on the P90),
  and the elbow pivot puts the sleeve's end in view on the MAC-10 (32 frames against 2), so the root stays (gd-plans/b16/inspect/r4
  sim.mjs, eval.mjs). CS2's own IK in the same raw crossfades shows the Sawed-Off's sleeve end too (7 frames). Carrying
  armUpperShoulder in the sets (a new import) would let GD bend the arm as CS2 does. That an unwired Enabled pin (RightHandIK) means "always on", and the 0.2 s for a gun's left
  hand after a knife, are GD's reading of the graph. [GD]
- Name tag: GD draws its own plate at CS2's attachment point (Valve's models never ship). The name plate's font is not CS2's uid character set. Only first-person
  weapons show it (yours, and the watched player's when spectating), not other players' third-person guns or guns on the ground. In left-hand mode the
  mirrored view mirrors its text too. StatTrak™ (its counter module and the ERROR! display on a gun not in its owner's hands) is removed in 1.9.4 at the
  owner's decision. [GD]
- While defusing, the weapon stays raised and scoping works, as in CS2 before its October 2025 update. Live CS2 lowers the weapon and blocks scoping; GD keeps them on purpose. The 150 ms fire delay after a defuse is live CS2's.
- The CT default starting pistol is USP-S (CS2's file default is P2000).
- Weapon modes (1.9.2): "one burst per click" and the 300 ms toggle cooldown are CS:GO code as remembered [WEB] (CS2's game code is not in the extract;
  the 3-round count is CS2's own text, csgo_english Attrib_HasBurstMode); waiting for an offline CS2 check or the owner's acceptance of the [WEB] tag;
  the silencer switch's fire lock ends at the clip's WPN_SILENCER_* event [GD reading]; the first-person sets carry no attach / detach clip,
  so the gun dips while the silencer is screwed on or off and the silencer appears or vanishes on the gun at the mode change [GD].
  Other players' and dropped guns hide CS2's silencer triangles (split from the bone-less imported model by a CS2-derived rule; on the owner's M4A1-S file 4 of
  45376 triangles differ from CS2's bone weights). The silencer pops on or off at the host's mode change; CS2's third-person attach / detach clip is not played. [GD]
  CS2's "Detach Silencer on M4A1-S and USP-S" setting (Cstrike_Fiddle_With_Silencers) is not offered: right click always switches.
  The burst hint is shown in the centre alert bar, not CS2's hint text. The host allows a silencer switch 600 ms early (network slack).
- Weapon looks (5.14, 1.9.2): the world models' LODs are GD's own (vertex clustering, picked by screen size); CS2's own LOD meshes are not in the imported
  files. The shell's ejection point is GD's (a distance behind the muzzle per gun kind), not the model's shell_eject attachment; the casing models tumble
  with GD's spin, not CS2's physics. viewmodel_fov's 54–68 range is the public one [WEB] (the install lists the cvar's name only); GD's default is 68,
  measured, not CS2's 60. The Glock-18's world hand point is GD's estimate (5.14). The view model's light probes are GD's own bake of the map, not CS2's
  baked probes (item 12, the map's own textures and light, was dropped by the owner).
- Ragdolls (4.12): phys_playerscale 10 and phys_headshotscale 1.3 are applied as GD reads their convar text, the whole impulse on the hit bone; CS2's game code is not in the install.
  The blast push is the CS:GO SDK's explosive force. GD's ragdoll parts never collide with each other (CS2 turns collision off across every joint; whether its other parts collide is unchecked).
  Map surfaces share one friction. A blast on a body that is still moving is given at the body's next step after the client sees the record, so a client that sees it late
  pushes it a few steps later than one that sees it early (a sleeping body is re-timed to the blast exactly). A Low preset computer (4 sub-steps) can draw the same body about 1 u from where a High one does (up to 12 u when a body tips off a ledge one way and not the other). [GD]
- The planted bomb shows on every CT's radar at once; CS:GO's "spotted C4" rule is off until confirmed for CS2 (the radar is engine code; no file or cvar in the install says, 1.9.2 ITEM 23).
- Beep timing and the 1 s trip / warning sounds are CS:GO values, unverified (not in CS2's files or cvars, 1.9.2 ITEM 23). The $300 plant and defuse awards are confirmed (cash_player_bomb_planted / _defused 300).
- "On the ground" for plant and defuse is checked only on the client; a client on a ladder may plant. The C4 deploy (1233 ms) is not waited for.
- Bots plant with no ground or C4-in-hand check and defuse with no look or sight test, from 32.5 HU instead of 62 HU.
- The defuse sight test uses only map collision: smoke and players do not block it. Damage does not interrupt a defuse.
- A defuse that completes in the same tick as the timer wins (up to ~50 ms of grace for CTs).
- A bomb still ticking after the round's end that explodes just before the next round holds that round for up to ≈ 1.1 s,
  until its blast wave has passed. What CS2 does with a blast at the restart moment is not known. [GD]
- Bomb sites come from nav place names plus the overview mask, not func_bomb_target.
- Defuse keeps at most 48 items on the ground (CS2 has no cap). A leaver dies 3 s after the room drops them, not at once.
- The win panel stays for the whole round-end phase (7 s, or 22 s before a side swap), not CS2's mp_win_panel_display_time 3 [WEB-depot, gamemode_competitive.cfg]. [GD]
  No CS2 panel script reads that cvar (in pak01_dir.vpk only a list of cvar names holds it), and CS2's round-end report
  (panorama/scripts/hud/hudwinpanel.vts) runs for mp_round_restart_delay + mp_freezetime − 1 s, so in CS2 the round's panel is tied to the round restart, not to a 3 s timer.
  What the 3 s does in CS2 (halftime / match end) is unconfirmed. GD's damage report stays 1 s longer than that CS2 report (until the round goes live).
- The round-end gap, halftime and match-end timers are CS2's build defaults, read from SteamDatabase's mirror of Valve's files [WEB], not from a local cfg (the install has none).
- CS2 may enter its halftime phase before the first overtime half too ("before every half of overtime"); GD keeps the plain 7 s gap and no side swap there.
- Overtime blocks go on until one side wins a block. CS2 Premier's cfg sets mp_overtime_limit 1; what it does on a second tie is unconfirmed. Plain CS2 competitive has no overtime at all.
- The loss streak going back to 1 at halftime and at each overtime half is GD's reading of mp_starting_losses; the cfg does not say when the streak resets.
- Joining mid-round always waits for the next round, except within 8 s of the round start (only matters with a freeze under 8 s).
- Interpolation delay is automatic (100–400 ms); there is no cl_interp setting.
- Frame rate (9.12): fps_max's default is Auto (the display's refresh clamped to 120–240), not CS2's fixed 120 — the same on displays up to 120 Hz;
  VSync On by default is GD's choice (CS2's default is not in the install); no fps_max_ui (CS2's menu limit, default 0) — GD's menus have their own
  10 / 60 fps governor; no NVIDIA Reflex / AMD Anti-Lag; a browser cannot turn VSync off. The overlay's "GPU tail" is GD's estimate where timer queries are missing. [GD]
- Movement sounds (1.9.2): the host's state check (190 HU/s, 0.4 s, 1.5 s) is GD's own; a client can still hide its sounds by staying under it
  (a walk bit at up to 190 HU/s). Ladder silence while walking is GD's choice. Ducked water entries are quiet by GD's choice; the swim sound's cadence and speed floor, the landing splash's gain and the underwater muffle are GD's.
  A walk pushed diagonally into a wall slides along it at up to ≈ 184 HU/s (130 × √2) in GD's movement; CS2's speed there is unmeasured.
  Bots make no landing sounds.
- Grenades: HE pop timing (step 104) is taken from flash measurements; inferno spread values are CS:GO defaults; the fire ramp (1 → 8 every 200 ms, 600 ms reset),
  the flash fall-off exponent 1.4, the 4.87 s maximum and the decoy pop (5 HP / 64 HU) are GD's own.
- Human flash blindness is cosmetic (a white screen; you can still shoot) and computed from your camera; only bots are prevented from shooting.
- Smoke has CS2's size (1.9.2 ITEM 21), but its fill (step-up cost, volume share), spill, bullet tunnels and light constant are tuned by eye; CS2's voxel rules are not in its data.
- HE damage to breakables and doors has no line-of-sight check.
- A grenade release 7.6–13.4 ticks before a jump is a ground throw (CS2 builds it mid-jump). The ground part of the 109 ms throw delay ignores friction (up to ~2 HU off).
- Railings and grenade-excluded meshes pass grenades only on maps re-imported with CS2 collision data.
- Anyone, not just the host, can add or remove bots and change Practice settings.
- Each bot's skill comes from its creation order; the difficulty table's skill value is unused.
- The desktop LAN list labels a Practice room "Deathmatch".
- In the lobby warmup, guns and knives do no damage, but grenades and falls do.
- Unused code: the "one head shot kills" path, the friendly-fire headshot cap, the old linear C4 damage (1750 HU), the ladder look-down constant, and the movement spread multiplier.

## 1.9.14 — Windows Medium at Mirage's weight [GD]
- Windows Medium draws each map's mid look (`models.maps.<id>.mid`: ~1.2M triangles, Mirage's count, full pictures and normal maps — look_all.sh MID). Without one installed, a dense map's light look stands in; Mirage keeps its full look. The Mac and every other preset are unchanged.
- Windows Medium sizes like Low: 0.8 of the screen's pixels (capped at 1080p's count), sharpened, the dynamic resolution down to 0.6 (app.js mediumOn leaves a preset with its own scale to the general scaler).
