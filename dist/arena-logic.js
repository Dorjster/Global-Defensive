// Shooting arena rules, run by the host (the LAN room, also for solo play). State lives on game.arena (map,
// loadouts, bots) and on game.combat (HP, kills, kill feed, spawn orders: the small state the room streams).
// Arena state is never written into Campaign / Payday saves: the room only saves in Campaign mode.
//  · Deathmatch: everyone against everyone, pick any primary + pistol (free), knife always; respawn after 2.5 s
//    at the spawn point farthest from enemies; most kills when the 10-minute clock runs out wins.
//  · Dropped items (CS2): G drops the gun in hand; walking over one whose slot is empty picks it up, E swaps;
//    the dead drop their primary (or pistol). Anyone — players and bots — can pick them up. They lie on
//    game.combat.ground (streamed with HP and kills) and vanish after a minute.
//  · Bots: added and removed by any player; they walk between spawn points, need real line of sight (map walls),
//    react after a short delay, miss more at range and reload. They hit through the same damage rules as players.
import { ARENA } from './facility-layout.js';
import { gaitOf, cycleRate, wrapPhase, gaWire, botEye } from './gd-agent-anim.js';   // (1.9.2 ITEM 14: bots' animation state)
import { ARENA_MAPS, mapBoxes, walkable, lineOfSight, segmentClear, spawnSlots, floorAt, applyMapState, mapMeta, bulletPath, BulletPath } from './arena-maps.js';
import { magInMs, WEAPONS, weaponById, MAX_HP, EYE, isFirearm, fullAmmo as fullAmmoFor, reserveModeOf, cleanReserveMode, RESERVE_MODES, reserveFor, seatAmmo, defaultPistol, ARMOR, NADE_SLOT, nadeRefusal, nadeSideRefusal } from './weapons-data.js';
import { cleanSlots, slotRefusal, LOADOUT_DEFAULT, KNIFE } from './weapons-data.js';   // (v53 GUNS8: the loadout slots)
import { cleanSkinNote, skinTitle, skinKeyOf, skinKindOf, putSkin, stageSkin, flushSkins, ownerIn, setOwner, catalogHash, gloveTitle, gloveCatalogHash, knifeLacks, finishName } from './skins.js';
import { modeOf, modeDefault } from './gd-weapon-modes.js';
import { applyHit, bleedFrom, isDown, hpOf, ammoOf, setAmmo, refillAll, teamPistol, SPAWN_SAFE_MS, applyReserveNext, setWeaponMode, settledMode, spawnArmor, freeArmorMode } from './combat-logic.js';   // (setWeaponMode / settledMode: 1.9.2 ITEM 10 — a gun's burst / silencer mode goes with it)
// (v53 RESERVE: a gun's full ammo in this game's reserve model — the host's choice, weapons-data reserveModeOf.)
const fullAmmo = (game, id) => fullAmmoFor(id, reserveModeOf(game));
import { NADES, NADE_IDS, canCarry, nadesOf, throwNade, nadesTick, holdNades, clearView, fireCells, warmFire, inFire, smokeBlocks, smokeHides, setSmokeSolids, tossFlight, floorUnder } from './arena-nades.js';
import { dropToss, restYaw, restPlane, dropSpin, landPose, flatPose, restShape, turnYaw, tiltTo, roundQ, headingOf, liftOf } from './gd-drop-phys.js';
import { bodyLand, BODY_VER } from './gd-drop-body.js';   // (b13 GUN DROP: the toss as a rigid body)
let DROP_BODY = true; export const setDropBody = on => { DROP_BODY = !!on; };   // (tests: the b12 point toss + topple to compare)
const itemKind = item => weaponById(item)?.kind;
// The floor a rigid-body drop lies on (it.y: what pickups, the bomb's touch box and E aim measure from): the floor right
// under its origin when that is between its lowest point and its origin (one end down a step, a kerb: the step it lies on),
// else its lowest point (overhanging a ledge: never the floor far under the drop).
const bodyFloor = (g, B) => { const f = floorUnder(g.boxes, B.x, B.z, B.oy + .05), y = Number.isFinite(f) && f >= B.y - .05 && f <= B.oy + 1e-6 ? f : B.y; return Math.max(0, Math.min(250, +(+y).toFixed(3))); };   // (b12 DROP: the landing as a rigid body — landPose)
import { USE_R, USE_OWN_MS, itemAt, useAim, useDir } from './gd-use.js';   // (b6 ITEMS: CS2's E pickup — the item aimed at, judged here)
import { inBuyZone as inBuyZoneAt } from './arena-maps.js';   // (b11 buy: the Dropped Weapons strip's pickup — an item lying in your spawn)
import { setDoor, doorBreakOf, doorDamage, doorStage, DOOR_HEALTH } from './gd-doors.js';   // (b5 WORLD: CS2's double doors swing together; 1.9.4: CS2's doors break)   // (b5 DROP: CS2's G toss, tumble and rest pose)
import { isDefuse, startDefuse, defuseTick, defuseApply, buyError, pay, charge, teamOf, siteAt, assignTeam, balanceBots, DEFUSE, PRICE, newRound, freeSpot, rulesOf, cleanRules, MATCH_PRESETS, stillLoading, manualBots, seatBot, takeover, releaseCtl, ctlBy, matchOverUntil } from './arena-defuse.js';
import { hurt, poseFeet, ownedWeapons } from './combat-logic.js';
import { c4BlastTick } from './gd-c4-blast-host.js'; import { blastDoneAt } from './gd-c4-blast.js'; import { setRetoss } from './gd-drop-knock.js';   // (b9: the C4's blast; dropped items pushed by bullets and blasts)
import { bombTouch, bombReady, bombReachable, inBombReset, noteHeld, lastHeld } from './gd-bomb-pickup.js';   // (b13 BOMB: CS2's touch box for the dropped C4; a bomb nobody can reach goes back to where a T last held it)
import { propsKnife } from './gd-props.js';   // (v53 PROPS: the host's physics props — a knife hit, the arena action 'prop')
import { KNIFE_IDS, STAR_KNIVES, knifeTitle } from './gd-knives.js';
import { isNight, botSeesAtNight, NIGHT_SIGHT, lampMask, lampsFor, lampAt, maskBox } from './gd-night.js'; import { NIGHT_LAMPS } from './gd-night-lamps.js';   // (GD 1.9.6 Night Defuse: bots in the dark)   // (v53 KNIVES: the knives a player may pick)

const key = n => String(n || 'Engineer').trim().toLowerCase().slice(0, 40) || 'engineer';
export const PRIMARIES = WEAPONS.filter(w => w.kind !== 'pistol').map(w => w.id), SECONDARIES = WEAPONS.filter(w => w.kind === 'pistol').map(w => w.id);
export const DM_MS = 10 * 60000, MAX_BOTS = 11, GROUND_MAX = 24, GROUND_MS = 60000, PICK_R = 5;
// keepdrops — Defuse follows CS2 competitive: weapon_auto_cleanup_time 0 and weapon_max_before_cleanup 0 [WEB-depot convars.txt +
// gamemode_competitive.cfg], so a dropped item lies until the round restart (arena-defuse.js newRound clears them all, as
// CS's CleanUpMap removes every weapon with no owner). GROUND_MS / GROUND_MAX stay for Deathmatch and Practice (no round
// restart there). GROUND_MAX_DEFUSE is OURS: a ceiling only a buy-and-drop spree reaches (a 5v5 round's deaths leave ≈ 25),
// so a low-end page never draws or parses more than this many items.
export const GROUND_MAX_DEFUSE = 48;
// Loadout slot an item goes in (grenades and the bomb join this when they arrive).
export const slotOf = id => SECONDARIES.includes(id) ? 'secondary' : PRIMARIES.includes(id) ? 'primary' : NADE_SLOT[id] || NADE_IDS.includes(id) ? 'nades' : id === 'c4' ? 'bomb' : id === 'zeus' ? 'zeus' : id === 'kit' ? 'kit' : null;   // (b11 KIT: a dead CT's defuse kit lies on the ground — a CT without one takes it; never dropped by hand) (b5 DROP: the Zeus x27 drops and is picked up as CS2's — only the knife never leaves your hands)   // (grenades: weapons-data's list — HE, flash, smoke, decoy, molotov, incendiary — slots 6–10)
const itemName = id => id === 'c4' ? 'C4 bomb' : id === 'kit' ? 'Defuse Kit' : NADES[id]?.name || weaponById(id).name;
const BOT_UPGRADE = ['ak', 'm4', 'sniper'];
const BOT_NAMES = ['Bat', 'Tuya', 'Saraa', 'Temuulen', 'Oyun', 'Ganaa', 'Bold', 'Anu', 'Khulan', 'Erdene', 'Naraa'];
const BOT_GUNS = ['ak', 'm4', 'ak', 'smg', 'm4', 'shotgun', 'ak', 'sniper'];

// A LAN match opens with a lobby (`lobbyMs`, normally 2 minutes): players join, pick teams and ready up, walking
// around with no fighting; it starts at the timeout (if there are enough players) or when the host starts it.
export const LOBBY_MS = 120000, LOBBY_MORE_MS = 30000, DIFFICULTY = { easy: { skill: .35, react: 800, head: .03, aim: .5 }, normal: { skill: .55, react: 480, head: .06, aim: 1 }, hard: { skill: .8, react: 260, head: .12, aim: 1.4 } };
export const TIMER_LIMITS = { warmup: [0, 600], freeze: [0, 15] };   // seconds (host settings; freeze at most CS2's mp_freezetime 15 — the user's rule: a host may shorten it, never lengthen it)
const clampS = (v, [lo, hi], dflt) => { const n = Math.round(+v); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : dflt; };
// Practice (spec §15): any map, deathmatch rules (free buying, respawns) with no time limit, and its settings: bots
// stand still / move without shooting / fight back, infinite ammo, and the assists the client draws (bullet impacts,
// your recoil pattern, grenade flight paths). Only a practice session carries arena.practice: no assist reaches a
// normal match.
// v53 S2 (SPEC 1.3, the console's practice commands — gd-console.js): nades (sv_infinite_ammo 1: a thrown grenade stays
// in your loadout), god (by player: no damage — CS2's god), roundtime (min, 0 = none) / freezetime (s): a practice round
// (practiceRound) — its clock in the top bar, and at its end everyone back at a spawn, grenades gone, the freeze time
// still, the clock again (CS2's mp_roundtime / mp_freezetime, on this session only).
const PR_LIMIT = { roundtime: [0, 60], freezetime: [0, 60] };
const prNum = (v, k) => { const n = +v, [lo, hi] = PR_LIMIT[k]; return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : 0; };
export function cleanPractice(p = {}) { const god = {}; if (p.god && typeof p.god === 'object') for (const k of Object.keys(p.god).slice(0, 32)) if (p.god[k]) god[String(k).slice(0, 40)] = 1;
  const out = { bots: ['stand', 'move', 'fight'].includes(p.bots) ? p.bots : 'stand', ammo: p.ammo !== false, impacts: p.impacts !== false, recoil: p.recoil !== false, paths: p.paths !== false, nades: p.nades === true, mag: p.mag === true, god, roundtime: prNum(p.roundtime, 'roundtime'), freezetime: prNum(p.freezetime, 'freezetime') };
  if (out.roundtime > 0 && p.round && Number.isFinite(p.round.start) && Number.isFinite(p.round.ends) && Number.isFinite(p.round.free)) out.round = { start: p.round.start, free: p.round.free, ends: p.round.ends, n: p.round.n | 0 };
  return out; }
// A practice round from `now`: still until free (the freeze time), its clock running out at ends.
export function practiceRound(P, now, n = (P.round?.n || 0) + 1) { if (!(P.roundtime > 0)) { delete P.round; return null; } const free = now + P.freezetime * 1000; return P.round = { start: now, free, ends: free + P.roundtime * 60000, n }; }
export function startArena(game, { map = 'yard', kind = 'dm', bots = 0, lobbyMs = 0, difficulty = 'normal', freezeS = 15, warmupS = null, rules = null, practice = null, reserve = null, teamSelect = false, night = false } = {}, now = Date.now()) {
  if (!ARENA_MAPS[map] || ARENA_MAPS[map].stub) throw Error(ARENA_MAPS[map]?.stub ? ARENA_MAPS[map].name + ': the room has no map file for it' : 'Unknown arena map');   // (a file-only map's stand-in: arena-maps.js)
  if (practice) kind = 'dm';
  else if (ARENA_MAPS[map].kind !== kind) throw Error(ARENA_MAPS[map].name + ' is not a ' + (kind === 'defuse' ? 'Defuse' : 'Deathmatch') + ' map');
  game.mode = 'arena'; game.payday = false;
  const rm = cleanReserveMode(reserve ?? game.arena?.reserveModeNext ?? game.arena?.reserveMode);   // (v53 RESERVE: the host's reserve-ammo model — a choice queued during the last match starts with this one)
  const botTeams = game.arena?.botTeams === 'manual' ? 'manual' : null, slots = game.arena?.slots, knives = game.arena?.knives || {}, skins = game.arena?.skins || {}, skinsNext = game.arena?.skinsNext, srev = game.arena?.srev || 0;   // (the knives and skins people chose stay theirs from match to match; srev keeps rising: a page never takes a new table for an old one)
  const seq = { g: game.combat?.groundSeq || 0, n: game.combat?.nadeSeq || 0, shots: game.mode === 'arena' ? game.combat?.shots : null };   // (ground items and grenades keep counting: an id never names two things on a client; shots: each client's shot numbering, freshMatch)
  game.arena = { kind, map, match: matchId(now), startedAt: now, endsAt: now + DM_MS, loadout: {}, bots: [], botSeq: 0, respawnMs: 2500, over: null, difficulty: DIFFICULTY[difficulty] ? difficulty : 'normal', lobby: lobbyMs > 0 ? { until: now + lobbyMs, started: false, ready: {}, note: '' } : null, freezeMs: clampS(freezeS, TIMER_LIMITS.freeze, 15) * 1000, warmupS: Math.round(lobbyMs / 1000), nextMap: null };
  game.arena.knives = knives; game.arena.skins = skins; game.arena.srev = srev + 1; if (skinsNext) game.arena.skinsNext = skinsNext;
  // teamSelect (Defuse, the start screen's matches — gd-menu.js): CS2's team select — a person entering is on no side and
  // watches until they pick one (arena-defuse.js unassigned; the M menu opens by itself). Without it (headless callers:
  // tests, tools — no menu to pick in) a newcomer is put on the smaller side as before (assignTeam). Kept by rematch.
  if (night && kind === 'defuse') game.arena.night = true;   // (GD 1.9.6 Night Defuse — gd-night.js: Defuse's rules, drawn at night on every page; kept by rematch)
  if (teamSelect) game.arena.teamSelect = true;   // (a Deathmatch map in the rotation keeps it for the next Defuse one)
  if (botTeams) game.arena.botTeams = botTeams;   // (the host's 'Bot teams: Manual' stays from match to match — before the bots and startDefuse read it)
  if (slots) game.arena.slots = slots;   // (v53 GUNS8: the players' CS2 loadouts stay theirs from match to match — a rematch's pistol round is set up before any client sends them again)
  game.arena.rules = cleanRules(rules || {});   // Defuse match rules (host settings), fixed for this match
  game.arena.reserveMode = rm;   // (v53 RESERVE: before the bots: addBot gives them the model)
  if (practice) { game.arena.practice = cleanPractice(practice); game.arena.endsAt = 4e15; }   // no time limit
  game.combat = { match: game.arena.match, hp: {}, down: {}, kills: {}, deaths: {}, last: {}, respawns: {}, feed: [], spawnTo: {}, ground: [], groundSeq: seq.g, nades: [], nadeSeq: seq.n, ...(seq.shots ? { shots: seq.shots } : {}) };
  for (let i = 0; i < bots; i++) addBot(game, now);
  if (kind === 'defuse') startDefuse(game, now);
  warmMap(game);
}
// The LAN protocol this code speaks (lan/room.mjs /api/room and the join reply; multiplayer.js checks it): a page kept open
// from an older version that reconnects to an updated host is told to reload instead of half-working.
// gd-52: the host traces each shot from its record (eye, look, aim punch, inaccuracy) on CS2 body shapes and gates the
// fire rate on the shooter's clock; a 51 page would be judged by the old centre-line rules beside 52 players (unequal).
// Also gd-52 (v52 unreleased when it changed, so no 52 page is out there with the old form): skins left the arena frame for
// their own 'skins' message (srev), every gun takes one, guns carry their owner (loadout own, ground item own).
// gd1-1: Global Defensive 1.0.0, its own game (the counter starts again; same messages as gd-52): /api/room says
// protocol 'gd-lan-v1', app 'global-defensive', so an Infra Simulator room and page never take each other for theirs.
// gd1-2: Global Defensive 1.9.2 — the pose carries the mover's state bits (mv) and the host's landing count (lc): others'
// footsteps, landings and ladder rungs come from them (gd-step-state.js), a 1.9.1 page would guess them from snapshots.
// gd1-3: Global Defensive 1.9.2 stage 2 (ITEM 10) — the pose's shot.wm (the burst / silencer mode of the gun in hand, the
// host's word back) and combat.wm (every player's modes); a stage-1 (gd1-2) test build would ignore them and shoot in the
// wrong mode, so it is told apart. One value for the stage.
// gd1-4: Global Defensive 1.9.2 stage 4, one value for the stage. ITEM 13 (water): no flame lights on water and a fire grenade
// bursting in water fizzles (arena-nades.js infernoFlames / nadesTick, g.wf): every computer works a fire's flames out itself,
// so a gd1-3 page would draw flames on water the host never burns. ITEM 14: the pose's `ga` (the body's animation state: cycle
// phase, velocity, legs' yaw — gd-agent-anim.js): everyone draws it and the host poses the hit capsules by it; a gd1-3 page sends none.
// gd1-5: Global Defensive 1.9.4, one value for the release (neither part was released alone). Breakable doors — CS2's breakable doors (gd-doors.js): the map state's hp now holds a door's health too,
// and every page draws its damage model and stands its holes for shots from it (arena-maps.js applyMapState); a gd1-4 page
// would keep the whole door, its own shots stopping where the host's go through the hole.
// Agents — the host marks a down player's poses `dn` (lan/room.mjs, botRoster): every page
// keeps the body down until his new life's first pose is drawn, and the host refuses a hit on the moment of a last life's
// pose (lag-comp.js hbDown); a gd1-4 page stands him up early and shoots a body the host has lying there. Bots' poses carry
// their eye (`ey`: a planter's forced duck, gd-agent-anim botEye).
export const NET_PROTOCOL = 'gd1-5';
// A new match's id (combat.d.match too): requests and frames carry it, so nothing from an earlier match counts in this one.
const matchId = now => now.toString(36) + Math.floor(Math.random() * 1296).toString(36).padStart(2, '0');
// Built before play, not inside the host's 50 ms tick: the map's boxes for the host's checks, and on Defuse maps the bots'
// site routes (lazily planned on first use — about 0.4 s on a CS2 map file, which froze every player and bot at the first
// live tick of round 1). Called where the host already waits (starting a match, changing or scheduling the map).
function warmMap(game, id = game.arena?.map) { const m = ARENA_MAPS[id]; if (!m || m.stub) return; const bx = game.arena?.map === id ? G(game).boxes : mapBoxes(m, ARENA.cx, ARENA.cz); if (m.kind === 'defuse' && m.nav) void m.routes; const sp = m.spawns?.[0]; if (sp && Array.isArray(bx)) warmFire(bx, ARENA.cx + sp[0], ARENA.cz + sp[1], sp[2] || 0); }   /* + the first fire's flood (cold ~40–100 ms, then 2–12 ms: arena-nades.js warmFire) out of the host's first molotov tick */   // (the next map's boxes too: cached, so the tick that switches to it only looks them up)
// Can a match be played on this map — without building it (a CS2 map, built-in or from a file, is built on first use:
// seconds; arena-maps.js): a stand-in for a missing file is not.
const mapReady = id => { const d = Object.getOwnPropertyDescriptor(ARENA_MAPS, id); return !!d && (d.get ? true : !!d.value && !d.value.stub); };
// The next match's map is built during the scoreboard (nobody plays; the end went out WARM_AFTER_MS before): its geometry,
// boxes and the bots' routes — so neither the host's 'next-map' request mid-match nor the tick that switches waits on it.
// (One build per match and map: warmedMatch / warmedMap.)
const WARM_AFTER_MS = 1000; let warmedMatch = null, warmedMap = null;
function warmNext(game, over, now) { const A = game.arena, id = A.nextMap || A.map; if (now - over.at < WARM_AFTER_MS || (warmedMatch === A.match && warmedMap === id)) return; warmedMatch = A.match; warmedMap = id; warmMap(game, id); }   // (warmMap skips a stand-in without its file)
// A bot's fresh route (m.nav.route) costs 1–70 ms on a CS2 map file (median ≈ 24 ms, measured on Dust II): a few bots
// re-planning in one tick (a retake: every CT heads for the bomb) stalled the host's 50 ms tick for 90–150 ms — every
// player and bot froze. One re-plan per tick; a bot whose turn hasn't come waits a tick (20 a second in all).
const ROUTES_PER_TICK = 1; let routesLeft = ROUTES_PER_TICK; const routeTurn = () => routesLeft > 0 ? (routesLeft--, true) : false;
const geo = game => { const map = ARENA_MAPS[game.arena.map], [sw, sd] = map.size; return { map, boxes: mapBoxes(map, ARENA.cx, ARENA.cz), bounds: { minX: ARENA.cx - sw / 2, maxX: ARENA.cx + sw / 2, minZ: ARENA.cz - sd / 2, maxZ: ARENA.cz + sd / 2 } }; };
let cache = { map: null, g: null }; const G = game => cache.map === ARENA_MAPS[game.arena.map] ? cache.g : (cache = { map: ARENA_MAPS[game.arena.map], g: geo(game) }).g;   // (per map object: a map file loaded for the map in play replaces the built-in one of its name)
setSmokeSolids(game => game?.arena?.map && ARENA_MAPS[game.arena.map] ? G(game).boxes : null);   // (smoke fills the map's space: arena-nades.js smokeVoxels)

// Bot movement and sight. Classic maps (map.nav): the bot walks the map's columns — up steps and stairs, down ledges,
// on its own level of stacked floors — and keeps its feet height (bot.y); it sees along a real 3D line. Other maps:
// the flat checks against the boxes.
const feetOf = (g, bot) => { if (!g.map.nav) return 0; if (!Number.isFinite(bot.y)) { const f = g.map.nav.floorAt(bot.x - ARENA.cx, bot.z - ARENA.cz); bot.y = Number.isFinite(f) ? f : 0; } return bot.y; };
// Bots open the doors on their way, as CS2's do (their walking map has no doors): a shut door their step reaches swings
// open away from them. TICK: the game and time of the tick running (arenaTick sets them).
const TICK = { game: null, now: 0, gap: 0, c4wait: false };
function openDoorOnPath(g, bot, nx, nz) { const movers = g.map.movers, game = TICK.game; if (!movers?.length || !game) return; const st = mapStateOf(game), y = feetOf(g, bot), x1 = nx - ARENA.cx, z1 = nz - ARENA.cz, r = 1.7;   /* (a body's radius and a little) */
  for (let id = 0; id < movers.length; id++) { const m = movers[id]; if (m.kind === 'break' || st.broken[id] || st.doors[id]?.open) continue; const b = m.box;
    if (y + 6 < b[4] || y > b[5] || x1 < b[0] - r || x1 > b[1] + r || z1 < b[2] - r || z1 > b[3] + r) continue;
    setDoor(st, m, id, { open: 1, side: awaySide(m, bot.x - ARENA.cx, bot.z - ARENA.cz), at: TICK.now }); st.v++; syncMapState(game); } }
function tryMove(g, bot, nx, nz) { const nav = g.map.nav; if (!nav) { if (!walkable(g.boxes, g.bounds, nx, nz)) return false; bot.x = nx; bot.z = nz; return true; }
  openDoorOnPath(g, bot, nx, nz);
  const f0 = feetOf(g, bot), y = nav.step(bot.x - ARENA.cx, bot.z - ARENA.cz, f0, nx - ARENA.cx, nz - ARENA.cz); if (!Number.isFinite(y)) return false;
  // (b15 merge: never jump down a ledge to a floor below the waypoint being walked to — bots cannot climb back. A step
  // round a corner beside a route took one into a 45 HU pit on Inferno that no route leaves, stuck for the round.)
  if (y < f0 - 3 && bot.path?.length) { const w = bot.path[Math.min(bot.pi || 0, bot.path.length - 1)]; if (w && Number.isFinite(w[2]) && w[2] > y + 3) return false; }
  bot.x = nx; bot.z = nz; bot.y = y; return true; }
export const botTryMove = tryMove;   // (tests: tests/gd-bots.mjs — the ledge rule)
const standable = (g, x, z, nearY = Infinity) => g.map.nav ? Number.isFinite(g.map.nav.floorAt(x - ARENA.cx, z - ARENA.cz, nearY)) : walkable(g.boxes, g.bounds, x, z);
// Can a (eye at ay) see b (eye at by)? Walls, levels and smoke block.
// Smoke: with the target's feet (fy) and hull (cr) known, the players' rule (smokeHides: head, chest and legs, each line
// from SMOKE.near out of the eye) — a head over a cloud's edge is seen by bots as by players; else the one eye line.
const sees = (game, g, ax, ay, az, bx, by, bz, fy = null, cr = false) => g.map.nav ? g.map.nav.sight(ax - ARENA.cx, ay, az - ARENA.cz, bx - ARENA.cx, by, bz - ARENA.cz) && (Number.isFinite(fy) ? !smokeHides(game, ax, ay, az, bx, fy, bz, cr) : !smokeBlocks(game, ax, ay, az, bx, by, bz)) : clearView(game, g.boxes, ax, az, bx, bz);
// b12 radar: the host's spotting (gd-radar-spot.js) asks the same sight test the bots use, through the room.
// (b14 defuse) The defuse's line of sight, eye → the bomb (CS2's trace, SDK m_flLosCheckDistance): the bullets' boxes, as a
// shot sees (gd-bomb-rules.js defuseView). One function per map object (no allocation per tick).
let losGame = null; const LOS_FN = (ax, ay, az, bx, by, bz) => segmentClear(G(losGame).boxes, ax, ay, az, bx, by, bz);
export function losOf(game) { if (!game?.arena?.map || !ARENA_MAPS[game.arena.map]) return null; losGame = game; return LOS_FN; }
export const radarSees = (game, ax, ay, az, bx, by, bz, fy = null, cr = false) => sees(game, G(game), ax, ay, az, bx, by, bz, fy, cr);
// One bot step towards heading h (steering round obstacles); true when it moved.
function botStep(g, bot, h, step) { for (const turn of [0, .5, -.5, 1, -1, 1.5, -1.5]) { const hh = h + turn, nx = bot.x + Math.sin(hh) * step, nz = bot.z + Math.cos(hh) * step; if (tryMove(g, bot, nx, nz)) return true; } return false; }
// The nearest walkable spot (within 20 units, reachable in a straight line) that a wall or crate hides from `from`.
function findCover(g, bot, from) {
  let best = null, bd = Infinity;
  const fy = feetOf(g, bot);
  for (let a = 0; a < 12; a++) for (const r of [5, 10, 15, 20]) { const h = a / 12 * Math.PI * 2, x = bot.x + Math.sin(h) * r, z = bot.z + Math.cos(h) * r; if (r >= bd || !standable(g, x, z, fy + 2.8)) continue;
    if (g.map.nav ? g.map.nav.sight(from.x - ARENA.cx, (from.y ?? EYE), from.z - ARENA.cz, x - ARENA.cx, fy + EYE, z - ARENA.cz) : lineOfSight(g.boxes, from.x, from.z, x, z, 9)) continue; let clear = true; for (let t = .25; t < 1; t += .25) if (!standable(g, bot.x + (x - bot.x) * t, bot.z + (z - bot.z) * t, fy + 2.8)) { clear = false; break; } if (clear) { best = { x, z }; bd = r; } }
  return best;
}
// A bot's gun with its rounds (finite like everyone's): full unless `ammo` [magazine, reserve] is given.
export function botArm(bot, id, ammo = null) { const w = weaponById(id) || weaponById('pistol'); bot.weapon = w.id; bot.ammo = ammo ? ammo[0] : w.mag; bot.reserve = ammo ? ammo[1] : reserveFor(w, bot.rm); bot.reloadUntil = 0; bot.magInAt = 0; }   // (v53 RESERVE: bot.rm — the host's reserve model, set by addBot and combat-logic applyReserveNext)
// Reload from the reserve; empty reserve: fall back to the team pistol. Returns true when a reload started.
// (v53 RELOAD: the rounds go in at CS2's mag-in moment — the gun's WPN_RELOAD_ADD_AMMO, weapons-data magInMs — not at the
// start: bot.magInAt, seated by botSeat; anyone watching the bot sees its count change then, as a player's.)
// (RELOAD final: a shotgun — CS2's m_bReloadsSingleShells — loads shell by shell, as a player's: the first at shellIntroMs +
// shellAddMs, then one per shellMs (the Nova's 0.667 s, then every 0.433 s), the reload over after its outro — the Nova
// from empty 0.367 + 8 × 0.433 + 0.833 = 4.67 s; before, all 8 went in at once after 1.2 s. botReload returns how long
// the bot reloads (ms, 0: none); botSeat runs for every live bot every tick, in sight of an enemy or not.)
export function botReload(game, bot, now = Date.now()) { const w = weaponById(bot.weapon), move = Math.min(w.mag - bot.ammo, bot.reserve || 0); if (move > 0) { if (w.shellMs) { bot.magInAt = now + w.shellIntroMs + w.shellAddMs; return w.shellIntroMs + move * w.shellMs + w.shellOutroMs; } bot.magInAt = now + magInMs(w, bot.ammo, true); return w.reloadMs; } botArm(bot, defaultPistol(game.combat?.d?.teams?.[key(bot.name)])); return 0; }
export function botSeat(bot, now) { if (!bot.magInAt || now < bot.magInAt) return false; const w = weaponById(bot.weapon);
  if (w?.shellMs) { while (bot.magInAt && now >= bot.magInAt) { if (bot.ammo < w.mag && bot.reserve > 0) { bot.ammo++; bot.reserve--; } bot.magInAt = bot.ammo < w.mag && bot.reserve > 0 ? bot.magInAt + w.shellMs : 0; } return true; }
  bot.magInAt = 0; const s2 = seatAmmo(w, bot.ammo, bot.reserve || 0, bot.rm); if (s2) { bot.ammo = s2[0]; bot.reserve = s2[1]; } return true; }   // (v53 RESERVE: a magazine by the model's rule, as a player's — weapons-data seatAmmo)
function addBot(game, now = Date.now(), players = []) {
  const A = game.arena; if (A.bots.length >= MAX_BOTS) throw Error('The arena is full of bots (' + MAX_BOTS + ')');
  const n = A.botSeq++, name = 'BOT ' + BOT_NAMES[n % BOT_NAMES.length] + (n >= BOT_NAMES.length ? ' ' + (Math.floor(n / BOT_NAMES.length) + 1) : '');
  const bot = { id: 'bot-' + n, name, weapon: BOT_GUNS[n % BOT_GUNS.length], x: 0, z: 0, yaw: 0, pitch: 0, wp: -1, shotN: 0, lastShot: 0, ammo: 0, reloadUntil: 0, target: null, seenAt: 0, skill: .55 + (n % 4) * .08, rm: reserveModeOf(game) };   // (rm: v53 RESERVE)
  botArm(bot, bot.weapon); place(game, bot); A.bots.push(bot); if (game.combat?.d) { const t = assignTeam(game, bot.name, players); botArm(bot, defaultPistol(t)); } return bot;
}
// Deathmatch spawn: the spot (of the map's spawn spots, spawnSlots) farthest from everyone alive — never on someone.
function bestSpot(game, others) {
  const { map } = G(game), slots = spawnSlots(map, 'dm'); let best = slots[0], bestD = -1;
  for (const [sx, sz] of slots) { const x = ARENA.cx + sx, z = ARENA.cz + sz, d = others.length ? Math.min(...others.map(o => Math.hypot(o.x - x, o.z - z))) : Math.random() * 100; if (d > bestD) { bestD = d; best = [sx, sz]; } }
  return { x: ARENA.cx + best[0], z: ARENA.cz + best[1] };
}
// Everyone alive plus where players were just sent (they may not be there yet): what a new spawn must avoid.
const occupied = (game, players, but, now = Date.now()) => [...alive(game, players, but), ...Object.entries(game.combat.spawnTo || {}).filter(([k, s]) => k !== key(but) && Number.isFinite(s.x) && now - (s.at || 0) < 4000).map(([, s]) => ({ x: s.x, z: s.z }))];
function place(game, bot, players = []) { const s = bestSpot(game, occupied(game, players, bot.name)); bot.x = s.x; bot.z = s.z; bot.wp = -1; }
// GD 1.9.6 Night Defuse (gd-night.js botSeesAtNight): a bot makes out a foe in the dark only close by, unless the foe is
// lit — its flashlight on (every bot's is), in a lamp's pool (the map's lamp mask, built once per map on the host), or it
// fired in the last NIGHT_SIGHT.shotMs — or the bot's own beam is on it. Walls and smoke still block (sees).
const NIGHT_SEEN = new Map(), NIGHT_MASKS = new Map();
function nightShot(f, now) { const k = key(f.name), s = NIGHT_SEEN.get(k); if (!s) { NIGHT_SEEN.set(k, { n: f.sn, at: 0 }); return; } if (s.n !== f.sn) { s.n = f.sn; s.at = now; } if (NIGHT_SEEN.size > 256) NIGHT_SEEN.clear(); }
function nightMask(game) { const id = game.arena?.map, H = ARENA_MAPS[id]?.hammer; if (!H || !NIGHT_LAMPS[id]) return null; let m = NIGHT_MASKS.get(id); if (m?.H !== H) { m = { H, M: lampMask(lampsFor(NIGHT_LAMPS[id], H), maskBox(H), 128) }; NIGHT_MASKS.clear(); NIGHT_MASKS.set(id, m); } return m.M; }
function nightSees(game, bot, f, d, now) { const s = NIGHT_SEEN.get(key(f.name)), M = nightMask(game);
  const lit = f.fl || (s && now - s.at < NIGHT_SIGHT.shotMs) || (M && lampAt(M, f.x - ARENA.cx, f.fy ?? 0, f.z - ARENA.cz) > .25);
  return botSeesAtNight(d, !!lit, d > 0 ? (-Math.sin(bot.yaw || 0) * (f.x - bot.x) - Math.cos(bot.yaw || 0) * (f.z - bot.z)) / d : 1); }
// Everyone alive (players in the arena + bots), except `but`.
function alive(game, players, but) {
  const out = []; for (const p of players) if (p.pose && !stillLoading(game, p) && p.pose.z < ARENA.maxZ && key(p.name) !== key(but) && !isDown(game, p.name)) out.push({ name: p.name, x: p.pose.x, z: p.pose.z, y: p.pose.y, fy: poseFeet(p.pose), cr: !!p.pose.crouched, fl: p.pose.fl === 1, sn: p.pose.shot?.n | 0 });   // (fl / sn: GD 1.9.6 Night Defuse — the flashlight on, the shot count: a bot's sight at night)   // (fy / cr: feet and hull for the bots' smoke check, sees)
  for (const b of game.arena?.bots || []) if (key(b.name) !== key(but) && !b.ctl && !isDown(game, b.name)) { const fy = botFloor(game, b);   /* (a controlled bot: its controller is the body — arena-defuse.js takeover) */ out.push({ name: b.name, x: b.x, z: b.z, y: EYE + fy, fy, cr: false, fl: true, sn: b.shotN | 0 }); } return out;
}

// A pane a grenade or a tossed gun went through (its id: map movers): broken in the map state for everyone, once.
const breakPane = (game, id) => { const m = ARENA_MAPS[game.arena.map]?.movers?.[id], st = mapStateOf(game); if (m?.kind !== 'break' || st.broken[id]) return false; st.broken[id] = 1; st.v++; syncMapState(game); return true; };
// A shot through glass (a bot's — its bullets fly on the host only: weapons.js sends a player's): every pane on the line
// from the eye (ex, ey, ez) toward (tx, ty, tz) before what stops it breaks for everyone, the way a player's bullet breaks
// it (CS2: a bot's bullets break glass as anyone's). World coordinates (game units); returns how many broke. One reused
// path (no garbage per shot).
const GLASS_PATH = new BulletPath();
export function shotGlass(game, ex, ey, ez, tx, ty, tz, pen = 0, dmg = 0, rangeMod = 1, pellets = 1) { const movers = ARENA_MAPS[game.arena?.map]?.movers; if (!movers?.length) return 0; const B = G(game).boxes; if (!B?.movers?.length) return 0;
  let dx = tx - ex, dy = ty - ey, dz = tz - ez; const L = Math.hypot(dx, dy, dz); if (!(L > .01)) return 0; dx /= L; dy /= L; dz /= L;
  const P = bulletPath(B, ex, ey, ez, dx, dy, dz, L, pen, GLASS_PATH, false, dmg), end = Math.min(P.stop, L); let n = 0, lastDoor = -1;   // (lastDoor: two of a leaf's parts on the line are one hit)
  for (let i = 0; i <= P.crossed.length; i++) { const b = i < P.crossed.length ? (P.crossed[i].t0 <= end ? P.crossed[i].b : null) : P.stop <= L ? P.stopBox : null;
    const m = b?.mover != null && b.role === 'shut' ? movers[b.mover] : null; if (m?.kind === 'break' && m.glass && breakPane(game, b.mover)) n++;
    // (1.9.4: a breakable door the bot's bullet hits: its damage there — the gun's, its range and what it went through before)
    if (b?.mover != null && dmg > 0 && b.stg && b.mover !== lastDoor && movers[b.mover]?.breaks) { lastDoor = b.mover; const t = i < P.crossed.length ? P.crossed[i].t0 : P.stop; const d = dmg * Math.pow(rangeMod > 0 ? rangeMod : 1, t / (2.54 / 16.5) / 500) * P.factor(t - 1e-6); let hit = false; for (let q = 0; q < pellets; q++) hit = hurtDoor(game, b.mover, d, 'bullet', false) || hit; if (hit) n++; } }   // (a shotgun's pellets one by one, as a player's: weapons.js)
  if (n) syncMapState(game); return n; }
// Put an item on the ground at (x, z), resting at height y.
// A gun keeps its rounds on the ground ([magazine, reserve]); `by` and their team are shown to whoever finds it.
// fly (optional): tossed from { x, y, z } with { vx, vy, vz } — where it comes to rest is where it lies (tossFlight);
// the item keeps the toss so every player sees it fly there.
// own: the gun's owner (a player key; null: a bot's) — its skin is the owner's wherever it goes (CS2, skins.js skinFor).
function dropItem(game, item, x, z, y, by, now, ammo = null, fly = null, own = null) {
  const C = game.combat; C.ground ??= []; C.groundSeq = (C.groundSeq || 0) + 1;
  // b13 GUN DROP: a toss flies as a rigid body (gd-drop-body.js: the item's box against the map and the items lying there —
  // it bounces, slides, tips and settles on whatever face its motion leaves it on). The host runs it once: where it lies
  // (x, z; y its lowest point — the floor; oy the origin's height), its pose (q) and the toss (fly.b: every page replays
  // the same flight from it). The point toss still runs for the glass it breaks (a pane it flies through breaks for everyone).
  if (fly && DROP_BODY) { const g = G(game), end = tossFlight(g.boxes, g.bounds, fly); for (const id of end.glass || []) breakPane(game, id);
    const F0 = Object.fromEntries(Object.entries(fly).filter(([, v]) => Number.isFinite(+v) && typeof v !== 'object').map(([k, v]) => [k, +(+v).toFixed(3)])), gid = 'g' + C.groundSeq, B = bodyLand(g.boxes, g.bounds, item, weaponById(item)?.kind, F0, C.ground, now, gid, itemKind);   // (from the toss exactly as it is sent: every page starts from the same numbers)
    const F = { ...F0, b: BODY_VER, ms: B.ms, ...(B.t1 !== null ? { t1: B.t1 } : {}), ...(B.on.length ? { on: B.on } : {}), ...(end.glass?.length ? { glass: end.glass.slice(0, 8) } : {}) };
    C.ground.push({ id: gid, item, x: B.x, z: B.z, y: bodyFloor(g, B), oy: B.oy, yaw: +(((headingOf(B.q) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)).toFixed(3), q: B.q, at: now, by, team: C.d?.teams?.[key(by)] || null, ammo: isFirearm(weaponById(item)) ? (ammo || fullAmmo(game, item)) : null, fly: F, ...(own && skinKeyOf(item) ? { own } : {}) });
    while (C.ground.length > (C.d ? GROUND_MAX_DEFUSE : GROUND_MAX)) { const i = C.ground.findIndex(it => it.item !== 'c4' && it.item !== 'kit'); C.ground.splice(i < 0 ? 0 : i, 1); }
    return gid; }
  if (fly) { const g = G(game), end = tossFlight(g.boxes, g.bounds, fly); x = end.x; z = end.z; y = end.y; fly = { ...Object.fromEntries(Object.entries(fly).map(([k, v]) => [k, +(+v).toFixed(3)])), ms: end.ms, ...(end.t1 !== null && end.t1 !== undefined ? { t1: end.t1 } : {}), ...(end.glass?.length ? { glass: end.glass.slice(0, 8) } : {}) }; for (const id of end.glass || []) breakPane(game, id); }   // (fly.glass: the panes it broke — every client's replay slows at them as this toss did, though they are broken there by then) (a pane the gun went through breaks for everyone, as under a grenade — never a hole in the collision alone)
  y = Math.max(0, Math.min(250, +y || 0)); const gid = 'g' + C.groundSeq, G0 = G(game), LD = fly ? landAt(G0, item, x, y, z, fly, gid) : null;   /* (a toss without a facing — the kit off a body — tumbles from its flight's heading, tumbleStart) */ if (LD) { x = LD.x; z = LD.z; } const y0 = LD ? LD.yaw : Math.random() * Math.PI * 2, LP = liePlace(G0, item, x, y, z, y0); x = LP.x; z = LP.z;   /* (b12 DROP: it comes down in its tumble's pose and tips over onto a face — landAt) */   /* (b11 DROP: pushed out of a wall as a body is — liePlace) */   // (b5 DROP: a tossed item starts its lying-direction search at the yaw its tumble comes down at — it settles without a turn)
  const yaw = +(((LP.yaw % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)).toFixed(3), L = LIE[weaponById(item)?.kind] || (item === 'c4' ? LIE.bomb : LIE.nade);
  // On stairs, a kerb or a slope it lies along the floor (CS2's physics: on its side, tilted, one end on the step) — the
  // plane through its supports (gd-drop-phys restPlane: 5 floor samples, once per drop), never with an end in a step.
  const pl = restPlane((px, pz, py) => floorUnder(G0.boxes, px, pz, py), x, y, z, yaw, L); y = Math.max(0, Math.min(250, +pl.y.toFixed(3)));
  const q = roundQ(tiltTo(LD ? turnYaw(LD.q, LP.yaw - LD.yaw) : flatPose(restShape(item, weaponById(item)?.kind), yaw), pl.nx, pl.nz));   // (b12 DROP: the rest pose in 3D — which face, turned however it landed, on the floor's tilt; it.yaw / tn stay for older pages)
  C.ground.push({ id: gid, item, x, z, y, yaw, q, at: now, by, team: C.d?.teams?.[key(by)] || null, ammo: isFirearm(weaponById(item)) ? (ammo || fullAmmo(game, item)) : null, ...(fly ? { fly } : {}), ...(pl.nx || pl.nz ? { tn: [pl.nx, pl.nz] } : {}), ...(own && skinKeyOf(item) ? { own } : {}) });
  while (C.ground.length > (C.d ? GROUND_MAX_DEFUSE : GROUND_MAX)) { const i = C.ground.findIndex(it => it.item !== 'c4' && it.item !== 'kit'); C.ground.splice(i < 0 ? 0 : i, 1); }
  return 'g' + C.groundSeq;
}
// The floor a bot stands on (raised floors and stairs of grid maps).
// b13 BOMB — the bomb stays reachable (gd-bomb-pickup.js): each tick, where its carrier stands on a floor is noted (CS:GO's
// last valid player-held position); a dropped bomb, once it lies still (a knock that moved it: again), is checked once —
// in one of the map's trigger_bomb_reset volumes (CS2's, de_cache) or out of reach of every floor a T can stand on (OURS:
// fallen out of the map, onto a roof), it is put back there (no carrier noted yet: the T spawn). Host only.
const BOMB_SEEN = new WeakMap(), BOMB_GONE = new WeakMap();
const bombHome = (game, M) => { const h = lastHeld(game, M), t0 = M.t?.[0]; return h || (t0 ? { x: ARENA.cx + t0[0], z: ARENA.cz + t0[1], y: Number.isFinite(t0[2]) ? t0[2] : floorAt(M, ARENA.cx, ARENA.cz, ARENA.cx + t0[0], ARENA.cz + t0[1]) } : null); };   // (where it goes back to: the last place a T held it standing, else the T spawn)
// keepdrops — CS2's mp_disconnect_kills_players 1 [WEB-depot convars.txt: "When a player disconnects, kill them first
// (triggering item drops, stats, etc.)"]: someone on a side, alive this round, who left the room and is not back within
// LEAVE_MS (OURS: a Wi-Fi blip that comes back keeps everything — the same 3 s the bomb waited) dies where they last stood:
// no killer, no money, one death on the scoreboard. The death drops below then take their best gun, a grenade, the Zeus
// and the kit from that spot (goneBody); the C4 goes as bombKeep put it before (where they last held it standing; in the
// freeze to another T). Not in the warmup (everyone respawns there), a paused match (a pause waits for a reconnect: OURS)
// or after the match. Back in the same round they stay dead (CS2); next round they spawn with the side's pistol.
export const LEAVE_MS = 3000;
const GONE = new WeakMap();   // game → { rid, m: key → { name, pose, seen, gone, dead } }: this round's human bodies (host only)
function leavers(game, players, now) { const C = game.combat, d = C.d, r = d?.round; if (!r || r.phase === 'warmup' || d.paused || d.matchOver) return false;
  let S = GONE.get(game); if (!S || S.rid !== r.id) GONE.set(game, S = { rid: r.id, m: new Map() });
  for (const p of players) { if (p.bot) continue; const k = key(p.name); let e = S.m.get(k); if (!e) { if (!p.pose || stillLoading(game, p)) continue; S.m.set(k, e = { name: p.name, pose: null, seen: 0, gone: 0, dead: 0 }); }
    e.seen = now; e.gone = 0; if (p.pose) e.pose = p.pose; }   // (in the room at all — a page reloading its map too — is not gone)
  let changed = false;
  for (const [k, e] of S.m) { if (e.seen === now || e.dead) continue; const t = d.teams[k]; if ((t !== 't' && t !== 'ct') || isDown(game, e.name, now) || !e.pose) continue;
    if (!e.gone) { e.gone = now; continue; } if (now - e.gone < LEAVE_MS) continue;
    e.dead = 1; e.pose = { ...e.pose, vx: 0, vy: 0, vz: 0 };   // (a body that stopped: its items fall where it stood)
    if (d.bomb?.carrier === k) { d.bomb.carrier = null; BOMB_GONE.delete(game); if (r.phase === 'live') { const h = bombHome(game, G(game).map); if (h) dropItem(game, 'c4', h.x, h.z, h.y, k, now); } }
    (C.down ??= {})[k] = { until: 4e15, by: '', weapon: 'disconnected', at: now }; (C.hp ??= {})[k] = 0; (C.deaths ??= {})[k] = (C.deaths[k] || 0) + 1; if (C.dmg) delete C.dmg[k]; changed = true; }
  return changed; }
// The body of someone leavers() just killed (name + last pose), for the death drops; null for anyone else.
const goneBody = (game, k) => { const e = GONE.get(game)?.m.get(k); return e?.dead && e.seen !== TICK.now ? e : null; };
function bombKeep(game, players, now) { const C = game.combat, d = C.d, g = G(game), M = g.map, cx = ARENA.cx, cz = ARENA.cz, ck = d.bomb?.carrier;
  if (ck) { const bb = game.arena.bots.find(b => key(b.name) === ck), pl = bb ? null : players.find(x => key(x.name) === ck); if (bb) noteHeld(game, g.boxes, M, cx, cz, bb.x, bb.z, botFloor(game, bb)); else if (pl?.pose) noteHeld(game, g.boxes, M, cx, cz, pl.pose.x, pl.pose.z, poseFeet(pl.pose));
    // The carrier left the room: CS2 drops a leaver's weapons, the C4 too — here after 3 s gone (a Wi-Fi blip that comes back keeps it: OURS), where they last stood with it (the freeze: it goes to another T).
    if (bb || pl) { BOMB_GONE.delete(game); return false; } const gone = BOMB_GONE.get(game); if (!gone || gone.k !== ck) { BOMB_GONE.set(game, { k: ck, at: now }); return false; } if (now - gone.at < 3000) return false;
    BOMB_GONE.delete(game); d.bomb.carrier = null; if (d.round?.phase === 'live') { const h = bombHome(game, M); if (h) dropItem(game, 'c4', h.x, h.z, h.y, ck, now); } return true; }
  const L = C.ground; if (!L?.length) return false;
  for (let i = 0; i < L.length; i++) { const it = L[i]; if (it.item !== 'c4' || !landed(it, now, 0)) continue; const tag = it.x + ',' + it.z + ',' + it.y; if (BOMB_SEEN.get(it) === tag) continue; BOMB_SEEN.set(it, tag);
    if (!inBombReset(M, cx, cz, it) && bombReachable(segmentClear, g.boxes, M, cx, cz, it)) continue;
    const at = bombHome(game, M); if (!at) return false;
    L.splice(i, 1); const id = dropItem(game, 'c4', at.x, at.z, at.y, it.by, now), nu = L.find(x => x.id === id); if (nu) { nu.rs = 1; BOMB_SEEN.set(nu, nu.x + ',' + nu.z + ',' + nu.y); }   /* (rs: put back — a page may show it appear) */
    return true; }
  return false; }
const botFloor = (game, b) => Number.isFinite(b.y) ? b.y : floorAt(ARENA_MAPS[game.arena?.map], ARENA.cx, ARENA.cz, b.x, b.z);
// Rules changed before the match: the warmup round has no clock, so nothing to retime (kept for clarity).
// This round's purchases per player (for refunds), newest last.
function bought(game, name, b) { const d = game.combat.d; ((d.bought ??= {})[key(name)] ??= []).push(b); }
// Take a gun out of a player's hands onto the ground (with its rounds); forgets their ammo for it.
function dropFrom(game, name, item, x, z, y, now, fly = null) { const k = key(name), a = ammoOf(game, name, item), l = game.arena.loadout[k], own = ownerIn(l, item, name), wm = modeOf(item) ? settledMode(game, name, item, now) : undefined;   /* (review: a silencer switch short of its moment never happened) */ if (game.combat.ammo?.[k]) delete game.combat.ammo[k][item]; setWeaponMode(game, name, item, undefined); setOwner(l, item, k, name);
  const id = dropItem(game, item, x, z, y, name, now, a, fly, own); if (wm !== undefined && wm !== modeDefault(item)) { const it = game.combat.ground.find(g => g.id === id); if (it) it.wm = wm; } return id; }   // (1.9.2 ITEM 10: a detached silencer / burst mode lies with the gun — it.wm; the default isn't written)   // (its owner goes with it: the slot is the holder's again)
// b11 KIT: a dead CT's defuse kit falls from the body (CS2 CCSPlayer::DropWeapons: an item_defuser made at the body's middle,
// pushed 200 HU/s along its facing and up to 50 to a side) — a toss like a dropped gun's (fly: every client replays it).
// The side push is seeded by the drop (no Math.random: the host's other draws stay as they were).
function dropKit(game, by, at, fy, now) { const yaw = +at.yaw || 0, fx = -Math.sin(yaw), fz = -Math.cos(yaw), s = ((((game.combat.groundSeq || 0) + 1) * 7919) % 101 / 50 - 1) * 50;
  return dropItem(game, 'kit', at.x, at.z, fy, by, now, null, { x: at.x, y: fy + 36 * HU_, z: at.z, vx: (fx * 200 + fz * s) * HU_, vy: 0, vz: (fz * 200 - fx * s) * HU_ }); }
// A Zeus x27 off the ground (b5 DROP): its round, or the moment it is full again (combat-logic recharges it then).
function takeZeus(game, name, l, it, now) { l.zeus = true; delete l.zeusSpent; setOwner(l, 'zeus', it.own ?? null, name);   /* (1.9.2 ITEM 16: its owner's skin comes with it, as a gun's) */ if (it.zr > now) { l.zeusReady = it.zr; setAmmo(game, name, 'zeus', [0, 0]); } else { delete l.zeusReady; setAmmo(game, name, 'zeus', [1, 0]); }   /* (empty only while its recharge is still to come) */ game.arena.dirty = true; }
// A toss (CS2's drop): from the hands, forward where you face at 200 u/s and up at 100, plus your own run.
// b5 DROP: CS2's own toss (gd-drop-phys dropToss — Source's CSWeaponDrop / VecCheckToss: from the hands 12 u under the
// eye towards 100 u along your view from your middle: ≈ 190 u/s ahead and 180 up looking level; look up and it goes up)
// plus your own velocity, a jump-throw's too (its 301 u/s up and your run: much farther). Where from: the host's copy of
// you; the view and your velocity: the request's (a client's own movement — clamped there: never across the map).
const tossOf = (p, a = null) => dropToss({ x: p.x, y: p.y ?? EYE, z: p.z, yaw: Number.isFinite(+a?.yaw) ? +a.yaw : +p.yaw || 0, dx: a?.dx, dy: a?.dy, dz: a?.dz, vx: a?.vx ?? p.vx, vy: a?.vy ?? p.vy, vz: a?.vz ?? p.vz });
const HU_ = 2.54 / 16.5;
// Can a player at pose reach an item on the ground (close enough, no wall between)?
// (no pose known yet — just joined, or stale: never from anywhere; every live GD player posts one)
function reachable(game, p, it, at = null) { if (!p) return 'Too far away'; const g = G(game), d = Math.hypot(p.x - it.x, p.z - it.z); if (!at && d > PICK_R + 4) return 'Too far away'; const eye = p.y ?? EYE, tx = at ? at.x : it.x, ty = at ? at.y + .3 : (it.y || 0) + .6, tz = at ? at.z : it.z; return segmentClear(g.boxes, p.x, eye, p.z, tx, ty, tz) || segmentClear(g.boxes, p.x, eye - 6, p.z, tx, ty, tz) ? true : 'Behind a wall'; }   // (at: an E press — where the item is now (gd-use itemAt, in the air too); its reach is the use range, judged by useError)
// b6 ITEMS: an E press (pickup with use: 1) — on the item the player aims at, within CS2's use range (gd-use.js: the host's
// copy of them, with slack for the network), not one they dropped this second. null, or the refusal.
const USE_D = { x: 0, y: 0, z: 0, flat: false }, USE_AT = { x: 0, y: 0, z: 0, air: 0 };
function useError(it, p, D, now) { const m = useAim(it, weaponById(it.item)?.kind, p.x, p.y ?? EYE, p.z, D.x, D.y, D.z, now, D.flat); return m === -Infinity ? 'Too far away' : m < 0 ? 'Not looking at it' : null; }
// An E press naming no item (an older page): the best-aimed one in reach (or, with no look at all, the nearest).
function bestUse(game, p, D, name, now) { const L = game.combat.ground || [], t = teamOf(game, name); let bi = -1, bs = -Infinity;
  for (let i = 0; i < L.length; i++) { const it = L[i], sl = slotOf(it.item); if (!sl || (sl === 'bomb' && t !== 't') || (sl === 'kit' && (t !== 'ct' || game.combat.d?.kits?.[key(name)])) || (key(it.by) === key(name) && now - it.at < USE_OWN_MS)) continue; const s = D ? useAim(it, weaponById(it.item)?.kind, p.x, p.y ?? EYE, p.z, D.x, D.y, D.z, now, D.flat) : -Math.hypot(it.x - p.x, it.z - p.z);
    if (s > bs && (D ? s >= 0 : -s <= PICK_R + 4) && reachable(game, p, it, D ? itemAt(it, now, USE_AT) : null) === true) { bs = s; bi = i; } }
  return bi; }
const poseOf = (players, name) => players.find(p => key(p.name) === key(name))?.pose || null;
// b11 buy: may a Dropped Weapons pill be taken from where you stand? Defuse, you may buy now (buy time, in your spawn, alive),
// the item has landed and lies in your side's buy zone (the strip's own scope). true, or false (then the reach rule decides).
function menuReach(game, name, p, it, now) { if (!p || !isDefuse(game) || buyError(game, name, p, now) || !landed(it, now)) return false; const t = teamOf(game, name), m = ARENA_MAPS[game.arena.map];
  return !!m && (t === 't' || t === 'ct') && inBuyZoneAt(m, t, it.x - ARENA.cx, it.z - ARENA.cz, DEFUSE.buyRadius); }
// Down where it lies yet? The host knows the landing point the moment it's thrown; every screen replays the flight
// (it.fly.ms: 0.5–1 s on most floors, up to 3 s), so walking over that point or a bot reaching it waits for the landing
// (it used to vanish mid-air after 300 ms). An explicit E still catches it in flight, as CS2 lets you.
const landed = (it, now, min = 300) => now - it.at >= Math.max(min, it.fly?.ms || 0);   // (min: players' short grace after any drop; bots none)
// A dropped item's lying direction (DROP-5): the host tossed only the grip (a .35 sphere), and a rifle (≈ 4 units
// ahead of its grip, 2 behind) or the AWP lying at a random yaw beside a wall poked through it. From a random start,
// turned in eighths until the grip → muzzle and grip → butt lines just over the floor are clear of the map.
// [muzzle ahead of the grip, butt behind it, widest reach sideways lying on its side (magazine, scope, bipod)] in game
// units: approximations of the models as they lie (weapon-models groundRest: AK 3.5 / 2.2 / 1.6, AWP 5.2 / 2.3 / 1.0, Negev 4.1 / 2.5 / 1.1).
const LIE = { pistol: [1.4, .6, .9], smg: [2.9, 1.9, 1.3], rifle: [3.8, 2.3, 1.6], sniper: [5.4, 2.4, 1.1], shotgun: [4.2, 2.3, 1], lmg: [4.4, 2.6, 1.1], knife: [1.7, .9, .3], nade: [.6, .6, .6], bomb: [1.1, 1.1, 1.1] };
// How badly a model lying at this yaw pokes into the map: the bore line (grip → muzzle, grip → butt) counts 100 each,
// each of the footprint's 4 corners and 2 sides 1 (sideways reach taken on both sides: which side the magazine ends up
// on is the drawn model's, not known here).
const LIE_PTS = [[1, 0, 100], [-1, 0, 100], [1, 1, 1], [1, -1, 1], [-1, 1, 1], [-1, -1, 1], [0, 1, 1], [0, -1, 1]];
const lieCost = (g, x, h, z, L, yaw) => { const sx = -Math.sin(yaw), sz = -Math.cos(yaw), px = -sz, pz = sx; let c = 0;   // (sx, sz: the muzzle of a model at this yaw, −z turned; px, pz: sideways)
  for (const [f, s, w] of LIE_PTS) { const a = f > 0 ? L[0] : f < 0 ? -L[1] : 0, b = s * L[2]; if (!segmentClear(g.boxes, x, h, z, x + sx * a + px * b, h, z + sz * a + pz * b)) c += w; } return c; };
function lieYaw(g, item, x, y, z, yaw0) { const w = weaponById(item), L = LIE[w?.kind] || LIE.nade, h = y + .35; let best = yaw0, bestC = Infinity;
  for (let k = 0; k < 32; k++) { const yaw = yaw0 + k * Math.PI / 16, c = lieCost(g, x, h, z, L, yaw); if (c < bestC) { best = yaw; bestC = c; if (!c) break; } }   // (11.25° turns: by a wall few yaws fit. Host only, once per drop)
  return best; }
// b11 DROP: where a dropped item comes to lie when no turn fits it where its centre stopped (dropped into a wall: the
// centre's flight is a point's, the gun is a body — CS2's VPhysics pushes the whole shape out of the wall). The yaw
// search there; if it still pokes in, the same search a little way off (0.4–1.2 units, 8 ways, on the same floor, with a
// clear way there) — the nearest place it fits. Host only, once per drop: { x, z, yaw }.
function liePlace(g, item, x, y, z, yaw0) { const L = LIE[weaponById(item)?.kind] || LIE.nade, h = y + .35; let yaw = lieYaw(g, item, x, y, z, yaw0);
  if (!lieCost(g, x, h, z, L, yaw)) return { x, z, yaw };
  let best = { x, z, yaw, c: lieCost(g, x, h, z, L, yaw) };
  for (const r of [.4, .8, 1.2]) { for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r, f = floorUnder(g.boxes, px, pz, y + .5);
      if (!Number.isFinite(f) || Math.abs(f - y) > .3 || !segmentClear(g.boxes, x, h, z, px, h, pz)) continue; const w = lieYaw(g, item, px, y, pz, yaw0), c = lieCost(g, px, h, pz, L, w); if (c < best.c) best = { x: px, z: pz, yaw: w, c }; }
    if (!best.c) break; }
  return best; }
// b12 DROP: where a toss comes to lie once it has tipped over (gd-drop-phys landPose: the pose it touches down in → the
// face it falls onto, about its lowest corner — the origin moves over by up to half the gun's length). The move only on
// the same floor with a clear way (never through a wall or off a ledge: then it tips where it is). { x, z, yaw, q }.
function landAt(g, item, x, y, z, fly, gid, spin) { const L = landPose(item, weaponById(item)?.kind, fly, gid, spin || undefined), sx = x + L.dx, sz = z + L.dz, h = y + .35, f = floorUnder(g.boxes, sx, sz, y + .5);
  const ok = Number.isFinite(f) && Math.abs(f - y) <= .3 && segmentClear(g.boxes, x, h, z, sx, h, sz) && (L.dx * L.dx + L.dz * L.dz < 1e-6 || !lieCost(g, sx, h, sz, LIE[weaponById(item)?.kind] || LIE.nade, lieYaw(g, item, sx, y, sz, L.yaw)));   // (and it fits there lying: by a wall it tips where it stopped and the wall search turns it)
  return { x: ok ? sx : x, z: ok ? sz : z, yaw: L.yaw, q: L.q }; }
// A player's loadout (created with the team's starting pistol).
export const loadoutOf = (game, name) => game.arena.loadout[key(name)] ??= { primary: null, secondary: teamPistol(game, name), nades: [] };
// A live Defuse round (fighting, bomb down, round end): a skin chosen now waits for the next freeze (arena.skinsNext) —
// skin textures load in freeze time, never mid-fight. Freeze, warmup, the lobby and Deathmatch take it at once.
export const skinsLive = game => { const r = game.combat?.d?.round; return !!r && (r.phase === 'live' || r.phase === 'planted' || r.phase === 'over'); };
export const ROUND_BOUND = new Set(['buy', 'loadout', 'buy-armor', 'buy-nade', 'buy-kit', 'buy-nv', 'buy-sfl', 'buy-zeus', 'refund', 'plant', 'defuse', 'takeover']);   // (v53 GUNS8: buy-zeus; bot takeover: one asked for in a round that has ended does nothing)
export function arenaApply(game, a, name, players = [], now = Date.now(), perm = { isHost: true }) {
  if (game.mode !== 'arena' || !game.arena) throw Error('Start the arena first');
  const A = game.arena;
  // A request made in a round or match that has ended (it crossed the change on the network) does nothing.
  { const late = epochError(game, a); if (late) throw Error(late); }
  // ── Match: lobby, teams, host settings, map ──
  // v53 S2: the console's practice commands — your god mode, bot_kick (one by name, or all), a new practice round
  if (a.type === 'practice-god') { if (!A.practice) throw Error('Only in practice'); const k = key(name); if (a.on) A.practice.god[k] = 1; else delete A.practice.god[k]; return 'god ' + (a.on ? 'ON' : 'OFF'); }
  if (a.type === 'practice-kick') { if (!A.practice) throw Error('Only in practice'); const want = a.name ? key(a.name) : null; let n = 0;
    for (let i = A.bots.length - 1; i >= 0; i--) { if (want && key(A.bots[i].name) !== want) continue; const b = A.bots.splice(i, 1)[0]; A.bots.push(b); removeBot(game, now); n++; }
    if (!n) throw Error(want ? 'No bot named ' + a.name : 'No bots to kick'); return 'Kicked ' + n + ' bot' + (n > 1 ? 's' : ''); }
  if (a.type === 'practice' && a.settings && ('roundtime' in a.settings || 'freezetime' in a.settings)) { if (!A.practice) throw Error('Only in practice'); A.practice = cleanPractice({ ...A.practice, ...a.settings }); practiceRound(A.practice, now); return 'Practice round: ' + (A.practice.roundtime ? A.practice.roundtime + ' min, freeze ' + A.practice.freezetime + ' s' : 'no clock'); }
  if (a.type === 'practice') { if (!A.practice) throw Error('Only in practice'); A.practice = cleanPractice({ ...A.practice, ...(a.settings || {}) }); return 'Practice: ' + ({ stand: 'bots stand still', move: 'bots move', fight: 'bots fight back' })[A.practice.bots]; }   // its settings, changed during the session
  if (a.type === 'ready') { if (!A.lobby || A.lobby.started) throw Error('The match is running'); A.lobby.ready[key(name)] = a.ready !== false; return a.ready === false ? 'Not ready' : 'Ready'; }
  if (a.type === 'start-match') { if (!perm.isHost) throw Error('Only the host starts the match'); if (!A.lobby || A.lobby.started) throw Error('The match is already running'); const e = lobbyShort(game, players); if (e) throw Error(e); beginMatch(game, players, now); return 'Match started'; }
  // Your knife (the M menu): a CS2 knife on the knife slot — Butterfly, Stiletto, M9 Bayonet (the same blade for the
  // rules), Darja's karambit (hers alone), or the default. Any time; it's yours from match to match.
  // Darja may equip any knife on anyone in the room (a.for: their name), the karambit too.
  // A weapon's skin (skins.js: finish, wear, pattern seed, name tag; stickers and StatTrak™ removed in 1.9.4 — ignored if
  // sent): checked here (never trusted),
  // then everyone's view draws it. { weapon, skin } sets one, { weapon, clear: true } goes back to the default. Every gun
  // takes one (CS2), kept per gun; the one knife skin on whichever knife you carry. Grenades and the bomb take none.
  // Darja may give a skin to anyone in the room (a.for: their name), as she equips knives. In a live Defuse round it waits for the next freeze (skinsLive); the room sends skins
  // in their own message (lan/room.mjs 'skins'), never in the arena frame.
  // { type: 'skins', set: { slot: skin | null, … } }: many at once (a page restoring its own after a join: fill only
  // fills slots the host has none for); { type: 'skins', clearAll: true }: every one back to the default.
  if (a.type === 'skin' || a.type === 'skins') { const darja = /^darja$/.test(key(name)); if (a.for != null && !darja) throw Error('Only Darja gives skins to others');
    const who = a.for != null ? String(a.for).trim().slice(0, 40) : name; if (key(who) !== key(name) && (!who || /^bot /i.test(who) || (players.length && !players.some(p => !p.bot && key(p.name) === key(who))))) throw Error('No such player in the room');
    const k = key(who), on = k !== key(name) ? ' on ' + who : '', live = skinsLive(game), later = live ? ' · applies next round' : '', put = (sk, s) => live ? stageSkin(A, k, sk, s) : putSkin(A, k, sk, s), mine = A.skins?.[k] || {};
    // (v53 KNIVES final: a CS2 knife finish only on a knife CS2 makes it for — skins.js knifeLacks; the carried knife's)
    const carried = A.knives?.[k] || (/^darja$/.test(k) ? 'karambit' : 'default'), noKit = (sk, s) => { if (sk === 'knife' && s && knifeLacks(carried, s.finish)) throw Error(`CS2 has no ${finishName(s)} for the ${STAR_KNIVES[carried]?.name || 'knife'}`); return s; };
    if (a.type === 'skins') { if (a.clearAll) { const all = [...new Set([...Object.keys(mine), ...(live ? Object.keys(A.skinsNext?.[k] || {}) : [])])]; for (const sk of all) put(sk, null);   /* (a pick staged earlier this round is cancelled too) */ return 'All skins back to default' + on + (all.length ? later : ''); }
      const set = a.set; if (!set || typeof set !== 'object' || Array.isArray(set)) throw Error('No skins given'); const slots = Object.keys(set); if (slots.length > 40) throw Error('40 skins at most at once'); if (JSON.stringify(set).length > 16384) throw Error('Too much skin data (16 KB at most)');
      let n = 0, refused = 0; for (const sk of slots) { const kind = skinKindOf(sk); if (!kind) { refused++; continue; } if (a.fill && mine[sk]) continue; try { put(sk, set[sk] === null ? null : noKit(sk, cleanSkinNote(set[sk], kind, mine[sk], sk).skin)); n++; } catch { refused++; } }
      return 'Skins: ' + n + ' set' + on + (refused ? ' · ' + refused + ' refused' : '') + (n ? later : ''); }
    if (a.weapon === 'gloves') {   // (CS2 gloves: the one 'gloves' slot, the kit checked against the host's gloves.json — skins.js cleanGloveNote)
      if (a.clear) { put('gloves', null); return 'Default gloves' + on + later; }
      const { skin: s } = cleanSkinNote(a.skin, 'gloves', mine.gloves, 'gloves'); put('gloves', s); return gloveTitle(s) + (on ? ' given to ' + who : ' equipped') + later; }
    const w = weaponById(String(a.weapon || '')), sk = w && skinKeyOf(w.id); if (!w) throw Error('Unknown weapon'); if (!sk) throw Error('Grenades and the bomb take no skins');
    const label = sk === 'knife' ? knifeTitle(A.knives?.[k] || (/^darja$/.test(k) ? 'karambit' : '')) || 'Knife' : w.name;   // (the knife they carry)
    if (a.clear) { put(sk, null); return (sk === 'knife' ? 'Default knife' : label + ' · default finish') + on + later; }
    const { skin: s, note } = cleanSkinNote(a.skin, skinKindOf(sk), mine[sk], sk); noKit(sk, s); put(sk, s); return skinTitle(label, s) + (on ? ' given to ' + who : ' equipped') + (note ? ' · ' + note : '') + later; }
  if (a.type === 'knife') { const k = String(a.knife || ''), darja = /^darja$/.test(key(name)), who = a.for != null ? String(a.for).trim().slice(0, 40) : name; if (!KNIFE_IDS.includes(k)) throw Error('Unknown knife');   /* (v53 KNIVES: gd-knives.js — the five new ones too) */
    if (key(who) !== key(name) && !darja) throw Error('Only Darja gives knives to others');   // (everyone picks their own knife — any of them — and the skin on it)
    if (key(who) !== key(name) && (!who || /^bot /i.test(who) || (players.length && !players.some(p => !p.bot && key(p.name) === key(who))))) throw Error('No such player in the room');
    const kn = (A.knives ??= {}); kn[key(who)] = k; const ks = A.skins?.[key(who)]?.knife;   /* (v53 KNIVES final: a finish CS2 doesn't make for this knife shows its built-in look — said so) */
    return (STAR_KNIVES[k]?.name || 'Default knife') + ' equipped' + (key(who) !== key(name) ? ' on ' + who : '') + (ks && knifeLacks(k, ks.finish) ? ` · CS2 has no ${finishName(ks)} for it: its built-in look` : ''); }
  if (a.type === 'team') return changeTeam(game, name, a.team, players, now);
  // CS2's bot takeover (Defuse): dead, watching a living bot of your side — E plays on in its body (arena-defuse.js takeover:
  // every rule checked here on the host; the client only asks and is sent there). While you control one, no buying (CS2:
  // the bot's wallet is its own, yours stays yours).
  if (a.type === 'takeover') return takeover(game, name, String(a.bot || '').slice(0, 40), players, now);
  if (['buy', 'loadout', 'buy-armor', 'buy-nade', 'buy-kit', 'buy-nv', 'buy-sfl', 'buy-zeus', 'refund'].includes(a.type) && game.combat?.d?.ctl?.[key(name)]) throw Error('No buying while you control a bot');
  // Host administration (the room checks the host): pause, restart the round, move someone to spectator, the next
  // match's map. Disruptive ones are confirmed in the host's menu first.
  if (['pause', 'restart-round', 'move-spec', 'next-map'].includes(a.type)) { if (!perm.isHost) throw Error('Only the host can do that'); const d = game.combat?.d;
    if (a.type === 'next-map') { if (a.map && !mapReady(a.map)) throw Error('That map is not available'); A.nextMap = a.map || null;   /* (not built here: mid-match, this request held the room's one thread — every tick, pose and hit — for 3–7 s on a CS2 file; built during the scoreboard instead, arenaTick) */ return A.nextMap ? 'Next match: ' + (mapMeta(A.nextMap)?.name || A.nextMap) : 'Next match: same map'; }
    if (!d) throw Error('Defuse matches only');
    if (a.type === 'pause') { const on = !!a.on; if (on === !!d.paused) return on ? 'Already paused' : 'Not paused'; if (on) { d.paused = { at: now }; return 'Match paused'; }
      const dt = now - d.paused.at, r = d.round; d.paused = null; if (r) { for (const f of ['freezeUntil', 'buyUntil', 'endsAt', 'overAt', 'nextAt']) if (Number.isFinite(r[f]) && r[f] < 4e15) r[f] += dt; if (r.planted) r.planted.explodeAt += dt; if (r.plant) r.plant.start += dt; if (r.defuse) r.defuse.start += dt; if (r.boom) r.boom.at += dt; }
      if (d.matchOver) { d.matchOver.nextAt = matchOverUntil(d.matchOver) + dt; d.matchOver.hold = (d.matchOver.hold || 0) + dt; }   // (b15 roundtiming + bombtick review: the match's end holds too — the countdown to the next match stops; hold = the time paused on it)
      if (A.lobby && !A.lobby.started) A.lobby.until += dt; return 'Match resumed'; }
    if (a.type === 'restart-round') { if (d.matchOver) throw Error('The match is over'); A.restarting = true; newRound(game, players, now); return 'Round restarted'; }
    if (a.type === 'move-spec') { const k = key(a.name); if (!d.teams[k]) throw Error('No such player'); applyTeam(game, k, 'spec', players, now); return a.name + ' is now a spectator'; } }
  // The host's Bot teams (Defuse): Auto — CS2's (the bots even the sides out and one gives way for a person: balanceBots,
  // teamRoom); Manual — the host sets how many bots play T and CT (settings botsT / botsCT) and moves single bots
  // ('move-bot'); they stay exactly there, and the side limit counts people only. In the lobby / warmup at once, during
  // a match from the next round (d.botNext). Everyone sees the same sides: they are d.teams, in the arena state.
  if (a.type === 'move-bot') { if (!perm.isHost) throw Error('Only the host moves bots'); const d = game.combat?.d; if (!d) throw Error('Defuse matches only'); if (!manualBots(game)) throw Error('Set Bot teams to Manual first');
    const b = A.bots.find(x => key(x.name) === key(a.name)); if (!b) throw Error('No such bot'); const k = key(b.name), at = d.botNext?.[k] ?? d.teams[k];
    return moveBot(game, b, a.team === 't' || a.team === 'ct' ? a.team : at === 't' ? 'ct' : 't', players); }
  if (a.type === 'settings') { if (!perm.isHost) throw Error('Only the host changes match settings');
    if (a.moon !== undefined) { if (!A.night) throw Error('Moonlight is for Night Defuse'); const m = Math.round(+a.moon); if (!Number.isFinite(m)) throw Error('Moonlight: 0 to 100'); A.moon = Math.max(0, Math.min(100, m)); return 'Moonlight: ' + A.moon + ' %'; }   // (GD 1.9.6 Night Defuse: the host's Moonlight — gd-night.js moonOf; everyone draws it)
    if (a.botTeams !== undefined || a.botsT !== undefined || a.botsCT !== undefined) { const d = game.combat?.d;
      if (a.botTeams !== undefined) { if (a.botTeams !== 'auto' && a.botTeams !== 'manual') throw Error('Bot teams: Auto or Manual'); if (a.botTeams === 'manual') A.botTeams = 'manual'; else delete A.botTeams; if (d) { d.botTeams = a.botTeams; if (a.botTeams === 'auto') d.botNext = {}; } }
      let msg = 'Bot teams: ' + (manualBots(game) ? 'Manual' : 'Auto');
      if (a.botsT !== undefined || a.botsCT !== undefined) { if (!d) throw Error('Defuse matches only'); if (!manualBots(game)) throw Error('Set Bot teams to Manual first'); msg += ' · ' + splitBots(game, players, now, a.botsT, a.botsCT); }
      if (a.freeze === undefined && a.warmup === undefined && a.difficulty === undefined && a.bots === undefined && a.reserve === undefined && a.preset === undefined && a.rules === undefined) return msg; }
    // Match rules: a preset and / or single fields. Before the match starts (lobby / warmup) they apply now; during a
    // match, from the next match (a running match never changes its rules mid-way).
    if (a.preset !== undefined || a.rules !== undefined) { if (a.preset !== undefined && !MATCH_PRESETS[a.preset]) throw Error('Unknown preset');
      const next = cleanRules({ ...(A.rulesNext || A.rules || {}), ...(MATCH_PRESETS[a.preset] || {}), ...(a.rules || {}) }), live = !!game.combat?.d && !(A.lobby && !A.lobby.started);
      if (live) A.rulesNext = next; else { A.rules = next; delete A.rulesNext; if (game.combat?.d) game.combat.d.rules = { ...next }; }
      return 'Rules: first to ' + next.win + ' · ' + next.roundS + ' s rounds · $' + next.start + ' start · friendly fire ' + (next.ff ? 'on' : 'off') + ' · ' + { sudden: 'sudden death', draw: 'draws allowed', mr3: 'MR3 overtime' }[next.ot] + (live ? ' · from the next match' : ''); }
    // v53 RESERVE (spec addendum 13): "Reserve ammo: Magazines | Bullets" (weapons-data RESERVE_MODES), the host's alone
    // (checked above). During a Defuse match it waits for the next round (arena-defuse newRound → combat-logic
    // applyReserveNext) or the next match (startArena); a Deathmatch waits for its next match (the spec's "from the next
    // round or match start": a DM match ends at endsAt → rematch → startArena). Before the match starts (lobby /
    // warmup) and in practice (no rounds, no match end) it applies now, and every gun carried AND every gun lying on
    // the ground is refilled in it — a round reset of the ammo, so no gun mixes the two models (v53 RESERVE final: the
    // ground guns kept the old model's ammo, a Bullets AK [30,120] picked up in Magazines showed 4 icons where the
    // model allows 3). It rides the arena to every computer (arenaView, arenaEpochKey).
    if (a.reserve !== undefined) { if (!RESERVE_MODES.includes(a.reserve)) throw Error('Reserve ammo is Magazines or Bullets');
      const live = (!!game.combat?.d || !A.practice) && !(A.lobby && !A.lobby.started), v = a.reserve;
      if (live) { if (v === reserveModeOf(game)) delete A.reserveModeNext; else A.reserveModeNext = v; }
      else { A.reserveModeNext = v; applyReserveNext(game); for (const guns of Object.values(game.combat?.ammo || {})) for (const id of Object.keys(guns)) guns[id] = fullAmmoFor(id, v); for (const b of A.bots) if (b.weapon) botArm(b, b.weapon);
        for (const it of game.combat?.ground || []) if (it.ammo) it.ammo = fullAmmoFor(it.item, v); }
      const msg = 'Reserve ammo: ' + (v === 'mags' ? 'Magazines' : 'Bullets') + (live && A.reserveModeNext ? (game.combat?.d ? ' · from the next round' : ' · from the next match') : '');
      if (a.freeze === undefined && a.warmup === undefined && a.difficulty === undefined && a.bots === undefined) return msg; }
    if (a.freeze !== undefined) { const v = clampS(a.freeze, TIMER_LIMITS.freeze, 15) * 1000, live = !!game.combat?.d && !(A.lobby && !A.lobby.started); if (live) A.freezeNext = v; else A.freezeMs = v; }
    if (a.warmup !== undefined && A.lobby && !A.lobby.started) { A.warmupS = clampS(a.warmup, TIMER_LIMITS.warmup, 120); A.lobby.until = A.startedAt + A.warmupS * 1000; }
    if (a.difficulty !== undefined) { if (!DIFFICULTY[a.difficulty]) throw Error('Unknown difficulty'); A.difficulty = a.difficulty; }
    if (a.bots !== undefined) { const want = Math.max(0, Math.min(MAX_BOTS, Math.floor(+a.bots) || 0)); while (A.bots.length < want) addBot(game, now, players); while (A.bots.length > want) removeBot(game, now); }
    return 'Bots: ' + A.bots.length + ' · ' + A.difficulty + (a.freeze !== undefined ? ' · freeze ' + Math.round((A.freezeNext ?? A.freezeMs) / 1000) + ' s' + (A.freezeNext !== undefined ? ' from the next round' : '') : '') + (a.warmup !== undefined && A.lobby && !A.lobby.started ? ' · warmup ' + A.warmupS + ' s' : ''); }
  if (a.type === 'change-map') { if (!perm.isHost) throw Error('Only the host changes the map'); const m = ARENA_MAPS[a.map]; if (!m) throw Error('That map is not available');
    rematch(game, players, now, a.map);   // a new match there with the host's settings; people keep their side, the new bots even the sides, round 1 on everyone's own side's spots
    return 'Map · ' + m.name + ' · ' + (m.kind === 'defuse' ? 'Defuse' : 'Deathmatch'); }
  if (a.type === 'drop') {
    if (isDown(game, name, now)) throw Error('You are dead');
    if (a.slot === 'kit') throw Error('You can\u2019t drop the defuse kit');   // (b11 KIT: CS2 has no G for it — it leaves only with its owner's death)
    if (a.slot !== undefined && a.slot !== null && !['primary', 'secondary', 'nades', 'zeus', 'bomb'].includes(a.slot)) throw Error('You can\u2019t drop the knife');   // (b5 DROP: only the knife stays — an unknown slot used to drop your primary)
    if (a.slot === 'bomb') { const k = key(name); if (game.combat.d?.bomb?.carrier !== k) throw Error('You don\u2019t have the bomb'); const pp = poseOf(players, name); if (!pp) throw Error('Not in position yet · try again'); game.combat.d.bomb.carrier = null;   // (no host pose yet: refused — never at the place and height the client sent)
      // As a gun drops (it used to be put 6 units ahead whatever was there — inside a wall, past a window — at the height the client sent): tossed from your hands, where the swept flight on the map stops it (arena-nades tossFlight: a wall in the way stops it on your side).
      // (fly.q: a quiet landing — a dropped bomb made no sound in v51 and sound is closed; arena-ui flyGround skips it)
      dropItem(game, 'c4', pp.x, pp.z, Math.max(0, (pp.y ?? EYE) - EYE), name, now, null, { ...tossOf(pp, a), q: 1 }); return 'Dropped the bomb'; }
    if (a.slot === 'zeus') { const l = loadoutOf(game, name), k = key(name); if (!l.zeus) throw Error('Nothing to drop'); const pp = poseOf(players, name); if (!pp) throw Error('Not in position yet · try again');   // (b5 DROP: the Zeus x27 — its charge goes with it: one round in it, or the time it is full again)
      const id = dropItem(game, 'zeus', pp.x, pp.z, Math.max(0, (pp.y ?? EYE) - EYE), name, now, ammoOf(game, name, 'zeus') || null, tossOf(pp, a), ownerIn(l, 'zeus', name)), it = game.combat.ground.find(x => x.id === id); if (it && l.zeusReady > now) it.zr = l.zeusReady; setOwner(l, 'zeus', key(name), name);   /* (1.9.2 ITEM 16: its owner's skin lies with it) */
      l.zeus = false; delete l.zeusReady; delete l.zeusSpent; if (game.combat.ammo?.[k]) delete game.combat.ammo[k].zeus; game.arena.dirty = true; return 'Dropped Zeus x27'; }
    const l = loadoutOf(game, name), slot = a.slot === 'secondary' ? 'secondary' : a.slot === 'nades' ? 'nades' : 'primary', item = slot === 'nades' ? (nadesOf(l).includes(a.kind) ? a.kind : null) : l[slot];
    if (!item) throw Error('Nothing to drop');
    // About 1 m ahead of you (the camera looks along (−sin yaw, −cos yaw)); at your feet if a wall is in the way.
    const p = poseOf(players, name) || { x: +a.x || 0, z: +a.z || 0, yaw: +a.yaw || 0 }, g = G(game); let x = p.x - Math.sin(p.yaw || 0) * 6, z = p.z - Math.cos(p.yaw || 0) * 6;
    if (!walkable(g.boxes, g.bounds, x, z, .5)) { x = p.x; z = p.z; }
    const fly = poseOf(players, name) ? tossOf(p, a) : null;   // (thrown forward with your run, as CS2's G — bounces, slides, lands where it stops)
    if (slot === 'nades') { l.nades.splice(l.nades.indexOf(item), 1); dropItem(game, item, x, z, a.y, name, now, null, fly); } else { l[slot] = null; dropFrom(game, name, item, x, z, a.y, now, fly); } return 'Dropped ' + itemName(item);
  }
  // b6 ITEMS — the pickup contract (the page: arena-ui.js; the host judges here):
  //   E:         { type: 'pickup', id, use: 1, dx, dy, dz }   the item aimed at (its ground id), the camera's view at the press
  //              (unit vector; vx, vy, vz: your velocity, for the toss of the gun it swaps out). Within CS2's use range and
  //              aim cone (gd-use.js), in the air too; swaps with what that slot holds — the old one tossed as G throws it
  //              (gd-drop-phys); not your own drop in its first second; the bomb only for a Terrorist. No id: the best aimed.
  //   walk-over: { type: 'pickup', id, walk: true }          only into an empty slot, only landed, not your own drop for 1.5 s.
  //   older:     { type: 'pickup', id, swap? }               as before (reach, no aim): the B menu's swap and older pages.
  //   B menu:    { type: 'pickup', id, swap: true, menu: 1 } (b11) a Dropped Weapons pill clicked: in Defuse, while you may buy
  //              (buy time, in your spawn, alive: buyError), any landed item lying in your side's buy zone — the strip lists
  //              exactly those (gd-ground-strip.js) — swaps into its slot as E does; otherwise the reach rule as before.
  if (a.type === 'pickup') {
    if (isDown(game, name, now)) throw Error('You are dead');
    const C = game.combat, p = poseOf(players, name), use = !!a.use && !a.walk, D = use && p ? useDir(p, a, USE_D) : null;
    let i = (C.ground || []).findIndex(it => it.id === a.id); if (use && (a.id === undefined || a.id === null || a.id === '')) { i = p ? bestUse(game, p, D, name, now) : -1; if (i < 0) throw Error(p ? 'Nothing to pick up' : 'Too far away'); }
    const it = C.ground?.[i]; if (!it) throw Error('Already taken');
    // b13 BOMB: the C4 by CS2's rules whoever asks — a page's walk-over (a.walk) only by the touch box (gd-bomb-pickup.js), never in its first second
    // (CBaseCombatWeapon::Drop's 1 s, the dropper too); E on it is also granted when the box touches (a bomb at a wall's foot: inside GD's player column, in no line of aim).
    const c4t = it.item === 'c4' && p && (use || a.walk) ? (bombReady(it, now) ? bombTouch(segmentClear, G(game).boxes, it, now, p.x, p.z, poseFeet(p), p.y ?? EYE, !!p.crouched) : (() => { throw Error('Just dropped'); })()) : false;
    if (it.item === 'c4' && a.walk && !c4t) throw Error('Too far away');
    if (D && !c4t) { const why = useError(it, p, D, now); if (why) throw Error(why); }   // (reach and aim first: the wall check is the dearer one)
    const ok = c4t || a.menu && !use && !a.walk && menuReach(game, name, p, it, now) || reachable(game, p, it, D ? itemAt(it, now, USE_AT) : null); if (ok !== true) throw Error(ok);
    if (a.walk && !landed(it, now)) throw Error('Not landed yet');
    if ((use || a.walk) && it.item !== 'c4' && key(it.by) === key(name) && now - it.at < (a.walk ? 1500 : USE_OWN_MS)) throw Error('Just dropped');   /* (b13 BOMB: the C4's own 1 s is above) */   // (as the host's own walk-over: your own drop is not taken straight back)   // (the walk-over pickup a client sends 6×/s (a.walk) waits for the landing, as the host's own walk-over does — v52 review: it took guns 50 ms into a 1.5 s flight; an E press may still take one out of the air, as CS2's +use does)
    const slot = slotOf(it.item); if (!slot) throw Error('Cannot pick that up');
    if (slot === 'bomb') { if (teamOf(game, name) !== 't') throw Error('Only Terrorists carry the bomb'); if (!game.combat.d?.bomb || game.combat.d.bomb.carrier) throw Error('Cannot pick that up'); C.ground.splice(i, 1); game.combat.d.bomb.carrier = key(name); return 'You have the bomb'; }
    if (slot === 'kit') { const d = game.combat.d; if (!d) throw Error('Cannot pick that up'); if (teamOf(game, name) !== 'ct') throw Error('Only CTs use a defuse kit'); if ((d.kits ??= {})[key(name)]) throw Error('You already have a defuse kit'); C.ground.splice(i, 1); d.kits[key(name)] = true; return 'Picked up a defuse kit'; }   // (b11 KIT)
    const l = loadoutOf(game, name);
    if (slot === 'zeus') { if (l.zeus) throw Error('You already have a Zeus x27'); C.ground.splice(i, 1); takeZeus(game, name, l, it, now); return 'Picked up Zeus x27'; }
    if (slot === 'nades') { const why = nadeRefusal(l.nades ??= [], it.item) || (canCarry(l.nades, it.item) ? '' : 'No room for more grenades'); if (why) throw Error(why); C.ground.splice(i, 1);   /* (the real reason, as a buy says it: four already, two flashbangs, one of a kind, one fire grenade) */ l.nades.push(it.item); return 'Picked up ' + itemName(it.item); }
    const old = l[slot]; if (old && (a.walk || !(a.swap || use))) throw Error('Slot taken · E to swap');   // (a walk-over never swaps)
    // Claimed: off the ground first (a second claim finds it gone), then the old gun leaves your hands as G throws it (b6 ITEMS: CS2 drops it with the same toss — it used to appear at your feet).
    C.ground.splice(i, 1); if (old) dropFrom(game, name, old, p ? p.x : it.x, p ? p.z : it.z, p ? Math.max(0, (p.y ?? EYE) - EYE) : it.y, now, p ? tossOf(p, a) : null);
    l[slot] = it.item; setOwner(l, it.item, it.own ?? null, name); setAmmo(game, name, it.item, it.ammo || fullAmmo(game, it.item)); setWeaponMode(game, name, it.item, it.wm);   // (the owner's skin comes with it; 1.9.2 ITEM 10: and its mode)
    const am = it.ammo || fullAmmo(game, it.item); return 'Picked up ' + itemName(it.item) + (am ? ' · ' + am[0] + ' / ' + am[1] : '');
  }
  // Plant / defuse: where the client says it stands (the host's copy of its position is a few frames old and a
  // CS2 stop still slides), as long as that agrees with the host's copy within a few units (8: arena-defuse.js ACT_TOL.accept).
  // The host's copy goes along as the record's second anchor, so the tick never cancels what this just accepted (ACT_TOL).
  if (isDefuse(game) && ['buy-kit', 'buy-nv', 'buy-sfl', 'plant', 'defuse'].includes(a.type)) { const hp = poseOf(players, name), cp = Number.isFinite(+a.x) && Number.isFinite(+a.z) ? { x: +a.x, y: Number.isFinite(+a.y) ? +a.y : hp?.y, z: +a.z, ...(a.fy !== undefined && a.fy !== null && Number.isFinite(+a.fy) ? { fy: +a.fy } : {}), crouched: a.cr === true } : null;   /* (b13 plantdefuse: fy / cr — the client's feet and crouch: CS2's planter is crouched, arena-defuse feetOfPose) */
    return defuseApply(game, a, name, cp && (!hp || Math.hypot(cp.x - hp.x, cp.z - hp.z) < 8) ? cp : hp || cp, now, hp, { los: losOf(game) }); }   // (b14 defuse: a.yaw / a.pitch — the client's look at the press — and the map's line test: CS2's start cone)
  if (['loadout', 'buy-nade', 'buy-armor'].includes(a.type) && isDown(game, name, now)) throw Error('You are dead');
  // Undo a purchase (CS2): during buy time, in your spawn, an item bought this round and not used yet goes back for
  // its full price; a gun brings back the one it replaced if that is still lying where it was dropped.
  if (a.type === 'refund') { if (!isDefuse(game)) throw Error('Nothing to refund in deathmatch'); const e = buyError(game, name, poseOf(players, name), now); if (e) throw Error(e);
    const k = key(name), log = game.combat.d.bought?.[k] || [], i = a.item ? log.findLastIndex(b => b.item === a.item) : log.length - 1, b = log[i]; if (!b) throw Error('Nothing to refund');
    const l = loadoutOf(game, name), C = game.combat, d = C.d;
    if (b.kind === 'gun') { if (l[b.slot] !== b.item) throw Error('You no longer have it'); const am = ammoOf(game, name, b.item), full = fullAmmo(game, b.item); if (am && full && (am[0] !== full[0] || am[1] !== full[1])) throw Error('Already used');
      if (game.combat.ammo?.[k]) delete game.combat.ammo[k][b.item]; l[b.slot] = null;
      if (b.prev) { const gi = (C.ground || []).findIndex(it => it.id === b.prev.ground); if (gi >= 0 || !b.prev.ground) { const it = gi >= 0 ? C.ground.splice(gi, 1)[0] : null; l[b.slot] = b.prev.item; setOwner(l, b.prev.item, it ? it.own ?? null : 'own' in b.prev ? b.prev.own : k, name); setAmmo(game, name, b.prev.item, it?.ammo || b.prev.ammo); } } }   // (back with its owner: a team mate's gun is still theirs)
    else if (b.kind === 'nade') { const list = l.nades || [], j = list.lastIndexOf(b.item); if (j < 0) throw Error('Already thrown'); list.splice(j, 1); }
    else if (b.kind === 'armor') { const arm = C.armor?.[k]; if (!arm || arm.kevlar < 100) throw Error('Already damaged'); arm.kevlar = b.prev.kevlar; arm.helmet = b.prev.helmet; }
    else if (b.kind === 'kit') { if (!d.kits[k]) throw Error('You no longer have it'); delete d.kits[k]; }
    else if (b.kind === 'nv') { if (!d.nv?.[k]) throw Error('You no longer have them'); delete d.nv[k]; }
    else if (b.kind === 'sfl') { if (!d.sfl?.[k]) throw Error('You no longer have it'); delete d.sfl[k]; }   // (GD 1.9.6 Night Defuse: the goggles)
    else if (b.kind === 'zeus') { if (!l.zeus) throw Error('You no longer have it'); if (l.zeusFired || l.zeusReady) throw Error('Already used'); l.zeus = false; if (game.combat.ammo?.[k]) delete game.combat.ammo[k].zeus; }   // (v53 GUNS8: the Zeus x27, unfired — v53 ZEUS: a fired one recharges in your hands, never back for $200)
    log.splice(i, 1); charge(game, name, -b.price); return 'Refunded ' + (b.kind === 'armor' ? (b.item === 'helmet' ? 'Kevlar + Helmet' : 'Kevlar Vest') : b.kind === 'kit' ? 'Defuse kit' : b.kind === 'nv' ? 'Night vision goggles' : b.kind === 'sfl' ? 'Tactical Flashlight' : itemName(b.item)) + ' · +$' + b.price; }
  if (a.type === 'loadout' || a.type === 'buy') {
    // Buying a gun: one primary and one pistol at most; the one you had drops at your feet with its rounds.
    const primary = a.primary === null ? null : PRIMARIES.includes(a.primary) ? a.primary : undefined, secondary = SECONDARIES.includes(a.secondary) ? a.secondary : undefined;
    if (primary === undefined && secondary === undefined) throw Error('Choose a weapon');
    const team = teamOf(game, name), buys = [['primary', primary], ['secondary', secondary]].filter(([, it]) => it !== undefined), l = loadoutOf(game, name), dropped = [];
    if (isDefuse(game)) { const e = buyError(game, name, poseOf(players, name), now); if (e) throw Error(e); let cost = 0;
      for (const [, it] of buys) { const w = it && weaponById(it); if (w?.team && team && w.team !== team) throw Error(w.name + ' is a ' + (w.team === 't' ? 'Terrorist' : 'Counter-Terrorist') + ' weapon'); const no = it && team ? slotRefusal(it, team, A.slots?.[key(name)]) : ''; if (no) throw Error(no); cost += it ? PRICE[it] : 0; }   // (v53 GUNS8: only your loadout's one of a CS2 pair)
      if ((game.combat.d.money[key(name)] ?? rulesOf(game).start) < cost) throw Error('Not enough money ($' + cost + ')'); for (const [, it] of buys) if (it) pay(game, name, it); }   // all or nothing: never charged without the gun
    const p = poseOf(players, name) || (a.x !== undefined ? { x: +a.x, z: +a.z, y: +a.y } : null);
    for (const [slot, item] of buys) { const old = l[slot], had = old && ammoOf(game, name, old), was = old ? ownerIn(l, old, name) : null; let ground = null;
      if (old && item) { if (p) ground = dropFrom(game, name, old, p.x, p.z, Math.max(0, (p.y ?? EYE) - EYE), now, tossOf(p));   /* (b11 DROP: the gun a buy replaces leaves your hands as G throws it — CS2) */ else if (game.combat.ammo?.[key(name)]) delete game.combat.ammo[key(name)][old]; dropped.push(weaponById(old).name); }
      l[slot] = item; if (item || old) setOwner(l, item || old, key(name), name); if (item) { setAmmo(game, name, item, fullAmmo(game, item)); setWeaponMode(game, name, item, undefined); }   // (bought: yours, your skin on it; 1.9.2 ITEM 10: in its default mode — the silencer on)
      if (isDefuse(game) && item) bought(game, name, { kind: 'gun', item, slot, price: PRICE[item] ?? 0, prev: old ? { item: old, ammo: had, ground, ...(was !== key(name) ? { own: was } : {}) } : null }); }
    return (isDefuse(game) ? 'Bought ' : 'Loadout · ') + [l.primary && weaponById(l.primary).name, l.secondary && weaponById(l.secondary).name].filter(Boolean).join(' + ') + (dropped.length ? ' · dropped your ' + dropped.join(' and ') : '');
  }
  // v53 GUNS8: the Zeus x27 (CS2's Equipment column, $200: one charge — combat-logic takeShots spends it, combatTick recharges it 30 s later: v53 ZEUS) and the
  // player's CS2 loadouts (weapons-data LOADOUT_KEYS: per side the starting pistol s0, 4 pistols, 5 Mid-Tier, 5 rifles —
  // what the buy menu offers and, in Defuse, the host sells; s0 the CT starting pistol from the next spawn). Small fields:
  // loadout.zeus (true); arena.slots[name] { ct: { s0: 'usps', … }, t: { … } } (host only: not in arenaView).
  if (a.type === 'buy-zeus') { const l = loadoutOf(game, name); if (l.zeus) throw Error('You already have a Zeus x27');
    if (isDefuse(game)) { const e = buyError(game, name, poseOf(players, name), now); if (e) throw Error(e); if ((game.combat.d.money[key(name)] ?? rulesOf(game).start) < PRICE.zeus) throw Error('Not enough money ($' + PRICE.zeus + ')'); pay(game, name, 'zeus'); bought(game, name, { kind: 'zeus', item: 'zeus', price: PRICE.zeus }); }
    l.zeus = true; delete l.zeusSpent; delete l.zeusReady; delete l.zeusFired; setOwner(l, 'zeus', key(name), name); setAmmo(game, name, 'zeus', null); return 'Bought Zeus x27'; }   // (v53 ZEUS: a new one, full — no recharge pending)
  if (a.type === 'slots') { const sl = cleanSlots(a.slots); (A.slots ??= {})[key(name)] = sl; A.dirty = true; return 'Loadout saved'; }
  if (a.type === 'buy-armor') {
    const kind = a.kind === 'helmet' ? 'helmet' : 'kevlar', C = game.combat, k = key(name), arm = (C.armor ??= {})[k] ??= { kevlar: 0, helmet: false };
    if (kind === 'kevlar' && arm.kevlar >= 100) throw Error('Your vest is full');
    if (kind === 'helmet' && arm.kevlar >= 100 && arm.helmet) throw Error('You have full armor');
    const cost = kind === 'helmet' && arm.kevlar >= 100 ? ARMOR.helmet.upgrade : ARMOR[kind].price;
    if (isDefuse(game)) { const e = buyError(game, name, poseOf(players, name), now); if (e) throw Error(e); charge(game, name, cost); bought(game, name, { kind: 'armor', item: kind, price: cost, prev: { kevlar: arm.kevlar, helmet: arm.helmet } }); }
    arm.kevlar = 100; if (kind === 'helmet') arm.helmet = true; return 'Bought ' + ARMOR[kind].name;
  }
  if (isDefuse(game) && a.type === 'buy-nade') { const e = buyError(game, name, poseOf(players, name), now); if (e) throw Error(e); if (!NADE_SLOT[a.kind]) throw Error('Unknown grenade'); const list = loadoutOf(game, name).nades ??= [], no = nadeSideRefusal(a.kind, teamOf(game, name)) || nadeRefusal(list, a.kind); if (no) throw Error(no); pay(game, name, a.kind);   /* (your side's fire grenade only: Molotov T, Incendiary CT) */ bought(game, name, { kind: 'nade', item: a.kind, price: PRICE[a.kind] ?? 0 }); }
  if (a.type === 'buy-nade') { const kind = a.kind; if (!NADE_SLOT[kind]) throw Error('Unknown grenade'); const l = loadoutOf(game, name), list = l.nades ??= [];
    const no = nadeRefusal(list, kind); if (no) throw Error(no);   // (CS2: four in all, two flashbangs, one of each other kind, one fire grenade — weapons-data.js)
    list.push(kind); return 'Bought ' + weaponById(kind).name; }
  if (a.type === 'throw') { if (isDown(game, name, now)) throw Error('You are dead'); return throwNade(game, name, a.kind, a, now); }
  if (a.type === 'add-bot') { const n = Math.max(1, Math.min(MAX_BOTS, Math.floor(+a.count || 1))); let added = 0; for (let i = 0; i < n && A.bots.length < MAX_BOTS; i++, added++) addBot(game, now, players); return added ? 'Added ' + added + ' bot' + (added > 1 ? 's' : '') : 'The arena is full of bots'; }
  if (a.type === 'remove-bot') { const b = removeBot(game, now); if (!b) throw Error('No bots to remove'); return 'Removed ' + b.name; }
  if (a.type === 'restart') { if (!perm.isHost) throw Error('Only the host starts a new match'); if (a.map && (!ARENA_MAPS[a.map] || ARENA_MAPS[a.map].stub)) throw Error('That map is not available'); const map = a.map && ARENA_MAPS[a.map]?.kind === A.kind ? a.map : A.map; rematch(game, players, now, map); return 'New match · ' + ARENA_MAPS[game.arena.map].name; }
  // E at a door: opens it away from you, or shuts it. A shot into a breakable: its damage, broken at its health (glass:
  // a hit) — the client sends what its bullet crossed (weapons.js).
  if (a.type === 'use' || a.type === 'break') { const m = ARENA_MAPS[A.map]?.movers?.[+a.id], id = +a.id, p = poseOf(players, name); if (!m) throw Error('Nothing to use there');
    const st = mapStateOf(game);
    if (a.type === 'use') { if (m.kind === 'break') throw Error('Nothing to use there'); if (isDown(game, name, now)) throw Error('You are dead'); if (st.broken[id]) throw Error('The door is broken');
      const d = st.doors[id];   /* (1.9.5: CS's use reach ≈ 80 HU = 12 (+2 for lag), measured from where the door IS — the shut leaf, or the open one where it swung to (the host's boxes, door state applied) — not from the doorway) */
      if (p) { syncMapState(game, now); let far = Infinity; for (const b of G(game).boxes?.movers || NO_BOXES_USE) if (b.mover === id && !b.off) far = Math.min(far, Math.hypot(Math.max(b.minX - p.x, 0, p.x - b.maxX), Math.max(b.minZ - p.z, 0, p.z - b.maxZ)));
        if (far === Infinity) far = boxDist(m.box, p.x - ARENA.cx, p.z - ARENA.cz); if (far > 14) throw Error('Too far from the door'); }
      if (d && now - (d.at || 0) < 300) return d.open ? 'Door open' : 'Door shut';   // (a double press)
      // Shut onto someone in the doorway, or swung open into someone: it won't (the other way round if that side is free).
      let side = 1; if (d?.open) { if (bodyIn(game, m.box, players, now)) throw Error('Something is in the way'); }
      else { side = p ? awaySide(m, p.x - ARENA.cx, p.z - ARENA.cz) : 1; const bx = sg => m.open?.[m.kind === 'rotdoor' ? (sg < 0 ? '-' : '+') : 'open'];
        if (bx(side) && bodyIn(game, bx(side), players, now)) { if (m.kind === 'rotdoor' && !bodyIn(game, bx(-side), players, now)) side = -side; else throw Error('Something is in the way'); } }
      setDoor(st, m, id, d?.open ? { open: 0, side: d.side, at: now } : { open: 1, side, at: now }); st.v++; syncMapState(game, now, players); return st.doors[id].open ? 'Door open' : 'Door shut'; }
    if (m.kind !== 'break') { if (!doorBreakOf(m)) throw Error('Not breakable'); if (st.broken[id]) return 'Already broken';   // (1.9.4: a CS2 door: a shot, a knife — its damage as CS2 counts it, gd-doors.js)
      const kind = a.kind === 'slash' || a.kind === 'club' ? a.kind : 'bullet'; if (isDown(game, name, now)) throw Error('You are dead'); if (kind !== 'bullet' && p && boxDist(m.box, p.x - ARENA.cx, p.z - ARENA.cz) > 7) throw Error('Too far from the door');
      const hits = doorHits(game, name, p, id, a, kind, now); if (!hits) throw Error('Not with that'); hurtDoorHits(game, id, hits, kind); return st.broken[id] ? 'Broken' : 'Hit'; }
    if (st.broken[id]) return 'Already broken';
    st.hp[id] = (st.hp[id] ?? m.health) - Math.max(1, Math.min(500, +a.dmg || 1)); if (st.hp[id] > 0 && !m.glass) return 'Hit';
    st.broken[id] = 1; st.v++; syncMapState(game); return 'Broken'; }
  if (a.type === 'prop') { if (isDown(game, name, now)) throw Error('You are dead'); return propsKnife(game, name, a, players); }   // (v53 PROPS: a knife hit on a physics prop — the host's simulation knocks it, gd-props.js)
  throw Error('Unknown arena action');
}

// Manual bot teams: a bot to `side` — at once in the lobby / warmup (its side's pistol, a spot there), else at the next round.
const botsNow = game => !!game.arena.lobby && !game.arena.lobby.started || game.combat.d?.round?.phase === 'warmup';
function moveBot(game, b, side, players) { const d = game.combat.d, k = key(b.name);
  if (botsNow(game)) { if (d.botNext) delete d.botNext[k]; if (d.teams[k] !== side) seatBot(game, players, b, side); return b.name + ' is now ' + TEAM_NAME[side]; }
  if (d.teams[k] === side) { if (d.botNext) delete d.botNext[k]; return b.name + ' stays ' + TEAM_NAME[side]; }
  (d.botNext ??= {})[k] = side; return b.name + ' joins the ' + TEAM_NAME[side] + ' next round'; }
// Manual bot teams: wantT bots on T and wantCT on CT (either left out: as it is) — bots added or removed (the last ones
// of a side with too many) now, as the Bots setting does, then moved with moveBot. → 'T n · CT m' (+ when).
function splitBots(game, players, now, wantT, wantCT) { const A = game.arena, d = game.combat.d, sideOf = b => d.botNext?.[key(b.name)] ?? d.teams[key(b.name)];
  const has = s => A.bots.filter(b => sideOf(b) === s), num = (v, s) => v === undefined ? has(s).length : Math.max(0, Math.min(MAX_BOTS, Math.floor(+v) || 0));
  const want = { t: num(wantT, 't'), ct: num(wantCT, 'ct') }; if (want.t + want.ct > MAX_BOTS) throw Error('At most ' + MAX_BOTS + ' bots');
  for (const b of A.bots.filter(b => sideOf(b) !== 't' && sideOf(b) !== 'ct')) { A.bots.splice(A.bots.indexOf(b), 1); A.bots.push(b); removeBot(game, now); }   // (a bot with no side: none should be — dropped)
  for (const s of ['t', 'ct']) while (A.bots.length > want.t + want.ct && has(s).length > want[s]) { const b = has(s).pop(); A.bots.splice(A.bots.indexOf(b), 1); A.bots.push(b); removeBot(game, now); }
  while (A.bots.length < want.t + want.ct) { const s = has('t').length < want.t ? 't' : 'ct', b = addBot(game, now, players); if (botsNow(game)) seatBot(game, players, b, s); else { d.teams[key(b.name)] = s; botArm(b, defaultPistol(s)); } }   // (a bot added mid-round sits it out: defuseTick's newcomer rule)
  for (const s of ['t', 'ct']) { const o = s === 't' ? 'ct' : 't'; for (const b of has(s).slice(want[s]).reverse()) moveBot(game, b, o, players); }
  return 'T ' + want.t + ' · CT ' + want.ct + (botsNow(game) || !Object.keys(d.botNext || {}).length ? '' : ' from the next round'); }
function removeBot(game, now = Date.now()) { const A = game.arena, b = A.bots.pop(); if (!b) return null; const k = key(b.name), C = game.combat; for (const f of ['hp', 'down', 'kills', 'deaths', 'assists']) if (C[f]) delete C[f][k]; if (C.d) { delete C.d.teams[k]; delete C.d.money[k]; if (C.d.bomb?.carrier === k) { C.d.bomb.carrier = null; if (C.d.round?.phase === 'live') dropItem(game, 'c4', b.x, b.z, botFloor(game, b), k, now); }   /* (b13 BOMB review: a bot kicked mid-round with the bomb drops it where it stood — before, the bomb was gone for the round) */ const D = C.d, i = (D.botMoves || []).indexOf(k); if (i >= 0) D.botMoves.splice(i, 1); for (const [p, g] of Object.entries(D.gave || {})) if (g === k) delete D.gave[p]; if (D.botNext) delete D.botNext[k]; } return b; }   // (b13: a removed bot leaves no queued move behind — the person it was giving way for keeps theirs)
// Players present in the arena (from the room roster): not bots.
const humans = (players, game) => players.filter(p => !p.bot && p.pose && !stillLoading(game, p));   // (still loading this map: not here yet — arena-defuse.js members)
// The players in this map (the host's tick, per tick: one reused list): someone still loading it stands at their last map's
// pose — an HE, fire, a flash, a decoy or a bouncing grenade there must not reach them (arena-nades.js people()).
const PRESENT = []; const present = (game, players) => { PRESENT.length = 0; for (const p of players) if (!stillLoading(game, p)) PRESENT.push(p); return PRESENT; };
// Why the lobby can't start yet (null = it can): two participants; in Defuse someone on each side (bots count).
function lobbyShort(game, players) {
  const n = humans(players, game).length + game.arena.bots.length; if (n < 2) return 'Need at least 2 players · add bots or wait for friends';
  const d = game.combat.d; if (d) { const c = { t: 0, ct: 0 }; for (const p of humans(players, game)) { const t = d.teams[key(p.name)]; if (c[t] !== undefined) c[t]++; } for (const b of game.arena.bots) { const t = d.teams[key(b.name)]; if (c[t] !== undefined) c[t]++; } if (!c.t || !c.ct) return 'Need someone on both teams'; }
  return null;
}
// The lobby ends: a clean match for everyone in it (fresh money, loadouts, scores; sides kept).
function beginMatch(game, players, now) {
  const A = game.arena, teams = game.combat.d ? sidesNext(game.combat.d) : null, lobby = A.lobby; lobby.started = true; lobby.startedAt = now; A.startedAt = now; A.endsAt = now + DM_MS; A.match = matchId(now);   // (a new startedAt: every client re-enters — fresh hands, recoil, reload, HUD)
  freshMatch(game);
  if (A.kind === 'defuse') startDefuse(game, now, players, teams);
  for (const b of A.bots) { botArm(b, game.combat.d ? defaultPistol(game.combat.d.teams[key(b.name)]) : BOT_GUNS[(+b.id.slice(4) || 0) % BOT_GUNS.length]); if (!game.combat.d) place(game, b, players); }
  A.dirty = true;
}
// ── Match lifecycle (host): one authority for every transition ──
//  · NEW MATCH — the start screen ('mode' → startArena), the lobby running out or the host starting it (beginMatch), the
//    end of a match (rematch: the same map again or the host's next map, Defuse and Deathmatch alike), the host's map
//    change or restart. Everything a match plays with starts again: guns, ammo, grenades, armor, kits, the bomb, HP,
//    kills / deaths / assists / damage, the report, dropped items, grenades in flight, smoke and fire, doors and glass,
//    spawn orders, buy logs, the economy (the rules' start money), bots (side pistol, no target, no route). It keeps what
//    is the players' own — their knife and its skin — and the host's settings (map rotation, bots, difficulty, freeze,
//    rules queued for the next match). A new id (arena.match = combat.d.match) and a new startedAt: clients re-enter on it.
//  · NEW ROUND (arena-defuse.js newRound) — survivors keep what they carry (CS2), the dead get their side's pistol;
//    HP, grenades in flight, drops, doors, damage tallies and spawn spots start again. A new round id.
//  · SIDE SWAP (halftime, overtime halves: newRound) — money back to the start, gear gone.
// Requests carry the match and round they were made in (multiplayer.js) and frames carry their revisions (lan/room.mjs):
// a late hit, throw, buy, drop or use from an earlier round or match is refused here (epochError) and on clients a stale
// frame never replaces a newer one.
function freshMatch(game) { const A = game.arena, C = game.combat, keep = { groundSeq: C.groundSeq || 0, nadeSeq: C.nadeSeq || 0, rev: C.rev, clock: C.clock, mapState: C.mapState, shots: C.shots };
  for (const k of Object.keys(C)) delete C[k];   // in place (arenaTick holds this object): whatever a match added goes — shots, picks, spawn protection, stats
  Object.assign(C, { match: A.match, hp: {}, down: {}, kills: {}, deaths: {}, assists: {}, last: {}, respawns: {}, feed: [], spawnTo: {}, ground: [], groundSeq: keep.groundSeq, nades: [], nadeSeq: keep.nadeSeq, ammo: {}, armor: {}, dmg: {} });
  if (keep.rev !== undefined) C.rev = keep.rev; if (keep.clock !== undefined) C.clock = keep.clock; if (keep.shots) C.shots = keep.shots;   // (shots: where each client's shot / reload numbering is — a sequence, not match state: the next match's first shot costs its round)
  if (keep.mapState) C.mapState = { map: A.map, v: (keep.mapState.v || 0) + 1, doors: {}, broken: {}, hp: {} };   // doors shut, glass whole
  A.loadout = {}; A.deathDrops = {}; A.over = null; A.restarting = false;
  for (const b of A.bots) { b.ctl = null; b.ctlDown = null; b.ctlGone = false; b.ctlPose = null; b.weapon = null; b.target = null; b.cover = null; b.path = null; b.avoid = null; b.retake = false; b.dead = false; b.blindUntil = 0; b.reloadUntil = 0; b.magInAt = 0; } }
// The match is over: the next one, on the host's next map or the same map, with the host's settings (bots, difficulty,
// freeze time, the rules queued during this match) — a full new match (startArena). People keep their sides (Defuse);
// new bots even them out, and round 1 places everyone on their own side's spots.
// (map: the host's change-map / restart choice; else the scheduled next map, else this one.)
export function rematch(game, players = [], now = Date.now(), map = null) {
  const A = game.arena, C = game.combat, manual = manualBots(game), id = map || (A.nextMap && ARENA_MAPS[A.nextMap] && !ARENA_MAPS[A.nextMap].stub ? A.nextMap : A.map), m = ARENA_MAPS[id], teams = C.d?.teams ? sidesNext(C.d) : null;   // (b13: with the moves waiting for the next round — a spectator's mid-round pick survives a restart / map change)
  startArena(game, { map: id, kind: m.kind, bots: A.bots.length, difficulty: A.difficulty, freezeS: (A.freezeNext ?? A.freezeMs ?? 15000) / 1000, rules: A.rulesNext || A.rules, practice: A.practice || null, teamSelect: !!A.teamSelect, night: !!A.night }, now);
  if (teams && game.combat.d) { for (const [k, t] of Object.entries(teams)) if (!/^bot /.test(k) || manual && game.combat.d.teams[k]) game.combat.d.teams[k] = t; balanceBots(game, players); game.arena.restarting = true; newRound(game, players, now); }   // (Manual bot teams: the bots keep the host's sides too — same names, same order; balanceBots is off)
  return game.arena; }
// A request made in a match or round that has since ended (it crossed the change on the network) — a hit, a throw, a buy,
// a drop, a pickup, a door: refused (the message), else null. Requests without ids (older clients, tests) are not judged.
export const EPOCH_BOUND = new Set(['buy', 'loadout', 'buy-armor', 'buy-nade', 'buy-kit', 'buy-nv', 'buy-sfl', 'buy-zeus', 'refund', 'plant', 'defuse', 'takeover', 'throw', 'drop', 'pickup', 'use', 'break', 'hit']);
export function epochError(game, a) { if (!a || !EPOCH_BOUND.has(a.type) || game?.mode !== 'arena') return null; const A = game.arena, rid = game.combat?.d?.round?.id;
  if (a.match !== undefined && A?.match && a.match !== A.match) return 'That match has ended';
  if (a.round !== undefined && rid && a.round !== rid) return 'That round has ended'; return null; }
// What changes the clients' arena (map, a new match, the lobby, the end, the host's settings): the room sends the arena
// (arenaView) whenever this key changes — also for changes made by the host's tick, not only by requests.
export const arenaEpochKey = game => { const A = game?.mode === 'arena' && game.arena; if (!A) return ''; return A.map + '|' + A.match + '|' + A.startedAt + '|' + (A.over ? A.over.at : 0) + '|' + (A.lobby ? (A.lobby.started ? 1 : 0) + ':' + A.lobby.until + ':' + A.lobby.note : '') + '|' + A.freezeMs + '|' + A.bots.length + '|' + A.nextMap + '|' + A.difficulty + '|' + (game.combat?.d?.match || '') + '|' + (A.reserveMode || '') + (A.reserveModeNext || '') + (A.night ? '|n' : ''); };   // (reserveMode: v53 RESERVE — a model change made by newRound reaches every computer)
// The arena as clients need it: no host-only bot brains (routes, targets, cover) and no host bookkeeping.
const BOT_VIEW = ['id', 'name', 'weapon', 'x', 'y', 'z', 'yaw', 'dead', 'skill'];
// Skins are not in it (skins.js; lan/room.mjs 'skins' message, by srev): every gun's skin for 10 players reached 28–140 KB
// per frame, past the stream's 128 KB limit. skinCat: the host's CS2 finish catalogue (a page fetches the same one).
const VIEW_SKIP = new Set(['bots', 'deathDrops', 'dirty', 'botAt', 'restarting', 'skins', 'skinsNext', 'skinsDirty', 'srev', 'slots']);   // (v53 GUNS8: slots, the players' loadouts, stay on the host)
export function arenaView(game) { const A = game.arena; if (!A) return null; const out = {}; for (const k of Object.keys(A)) if (!VIEW_SKIP.has(k)) out[k] = A[k]; const cat = catalogHash(); if (cat) out.skinCat = cat; const gc = gloveCatalogHash(); if (gc) out.gloveCat = gc;   /* (gloveCat: the host's CS2 glove catalogue — a page fetches gloves.json again when it changes; gloves themselves ride the 'skins' message) */
  out.bots = A.bots.map(b => { const v = {}; for (const k of BOT_VIEW) if (b[k] !== undefined) v[k] = b[k]; return v; });
  // (v53 GUNS8: s0 — each player's CT starting pistol where it is not the USP-S (the P2000), so every page builds the same
  // hands as the host (teamPistol reads it); the rest of a loadout stays host-only. A few bytes: { name: 'p2000' }.)
  if (A.slots) { let s0 = null; for (const k of Object.keys(A.slots)) { const p = A.slots[k]?.ct?.s0; if (p && p !== LOADOUT_DEFAULT.ct.s0) (s0 ??= {})[k] = p; } if (s0) out.s0 = s0; }
  return out; }
// The host's clock jumped ahead with nothing run in between (a laptop asleep, the process stopped): every match timer moves
// on by that gap, as if the match had been paused (no rounds ended, bombs gone off or respawns all at once on waking).
// Shifts every timestamp-sized number (epoch ms within a day of now) in the arena and combat state — but not the stamps
// clients act on when they change (startedAt: re-enter; spawn orders: teleport; the kill feed: death sounds; drops: their
// toss), which stay as they were.
const NO_SHIFT = new Set(['startedAt', 'spawnTo', 'respawnedAt', 'feed', 'ground', 'picked', 'clock']);
export function shiftClock(game, ms, now = Date.now()) { if (!(ms > 0) || game?.mode !== 'arena') return 0; let n = 0; const lo = now - ms - 864e5, hi = now + 864e5;
  const walk = (o, depth) => { if (!o || typeof o !== 'object' || depth > 6) return; for (const k of Object.keys(o)) { if (depth === 0 && NO_SHIFT.has(k)) continue; const v = o[k]; if (typeof v === 'number') { if (v > lo && v < hi && v > 1e12) { o[k] = v + ms; n++; } } else if (v && typeof v === 'object') walk(v, depth + 1); } };
  walk(game.arena, 0); walk(game.combat, 0); return n; }
// The team pick's side rule: ONE function for the host (changeTeam below) and the M menu (gd-team-loadout.js sideRoom:
// the FULL chip, the Auto-select preview), so what the menu greys and what the host refuses cannot drift.
// teams: d.teams (key → 't' | 'ct' | 'spec'); meKey: the one asking (his own seat left out); present: the keys in the match
// now (players and bots); bots: the bot keys (in the arena's bot order); o.pending / o.botMoves: d's moves waiting for the
// next round, counted on their NEW side (two Auto-selects in one round must not both see the same smaller side).
// → { ok, over, giveWay, count: { t, ct }, humans: { t, ct } } — a side may be at most one ahead of the other once you join
// it (over: it would be more), unless a bot of that side gives way (giveWay: its key — one not already moving).
// o.botTeams 'manual' (the host's Bot teams: Manual, d.botTeams): people alone are counted for the limit, no bot gives way.
export function teamRoom(teams, meKey, side, present, bots, o = {}) {
  const pending = o?.pending || null, flip = new Set(); for (const b of o?.botMoves || []) flip.has(b) ? flip.delete(b) : flip.add(b);
  const sideOf = k => { let s = pending?.[k] ?? teams?.[k]; if (flip.has(k) && (s === 't' || s === 'ct')) s = s === 't' ? 'ct' : 't'; return s; };
  const c = { t: 0, ct: 0 }, h = { t: 0, ct: 0 };
  for (const k of new Set([...Object.keys(teams || {}), ...Object.keys(pending || {})])) { if (k === meKey || !present.has(k)) continue; const s = sideOf(k); if (s !== 't' && s !== 'ct') continue; c[s]++; if (!bots.has(k)) h[s]++; }
  if (side !== 't' && side !== 'ct') return { ok: true, over: false, giveWay: null, count: c, humans: h };
  const manual = o?.botTeams === 'manual', other = side === 't' ? 'ct' : 't', over = manual ? h[side] + 1 - h[other] > 1 : c[side] + 1 - c[other] > 1; let giveWay = null;   // (Manual bot teams: the host placed the bots — only people are balanced, and no bot gives way)
  if (over && !manual) for (const b of bots) if (b !== meKey && present.has(b) && !flip.has(b) && sideOf(b) === side) { giveWay = b; break; }
  return { ok: !over || !!giveWay, over, giveWay, count: c, humans: h };
}
// CS2's Auto-select, in order: the side with fewer humans; then fewer players (bots too); then the side you are on (no
// needless move); then the side behind on score; then CT. humans / count: teamRoom's (you left out).
export function sideOrder(humans, count, score = {}, cur = null) {
  if (humans.t !== humans.ct) return humans.t < humans.ct ? 't' : 'ct'; if (count.t !== count.ct) return count.t < count.ct ? 't' : 'ct';
  if (cur === 't' || cur === 'ct') return cur; const st = score?.t || 0, sc = score?.ct || 0; return st !== sc ? (st < sc ? 't' : 'ct') : 'ct';
}
// → the side Auto-select puts meKey on (o: teamRoom's, plus score: d.score) — never one the balance rule refuses.
export function autoTeam(teams, meKey, present, bots, o = {}) {
  const r = { t: teamRoom(teams, meKey, 't', present, bots, o), ct: teamRoom(teams, meKey, 'ct', present, bots, o) };
  const want = sideOrder(r.t.humans, r.t.count, o?.score, o?.pending?.[meKey] ?? teams?.[meKey]), other = want === 't' ? 'ct' : 't';
  return r[want].ok || !r[other].ok ? want : other;
}
// M: change team. In the lobby / warmup at once; during a match at the next round (the round in play stays fair).
// Balance: a side may not get two more players than the other, unless a bot gives way (teamRoom). 'auto': Auto-select —
// the HOST picks the side (autoTeam) and applies it in this same call, so two players pressing it at once are decided one
// after the other on the room's one thread and land on different sides (older clients still send 't' / 'ct').
function changeTeam(game, name, team, players, now) {
  const d = game.combat.d, k = key(name); if (!d) throw Error('Deathmatch has no teams');
  const bots = new Set(game.arena.bots.map(b => key(b.name))), present = new Set(bots); for (const p of players) present.add(key(p.name));
  const auto = team === 'auto', say = m => auto ? 'Auto-select: ' + m[0].toLowerCase() + m.slice(1) : m, cur = d.teams[k];
  // A move already waiting for the next round is taken back first (and the bot that was to give way for it stays): the
  // new pick is judged without it — picking the side you are on now cancels it (before: it queued a move to the same
  // side, and the next round took the loadout and ammo as for a side change).
  const old = d.pending?.[k] !== undefined ? { side: d.pending[k], gave: d.gave?.[k] } : null; if (old) dropPending(d, k);
  const undo = e => { if (old) { d.pending[k] = old.side; if (old.gave) { (d.botMoves ??= []).push(old.gave); (d.gave ??= {})[k] = old.gave; } } throw e; };
  if (auto) team = autoTeam(d.teams, k, present, bots, d);
  if (!['t', 'ct', 'spec'].includes(team)) undo(Error('Choose Terrorists, Counter-Terrorists, Auto-select or Spectator'));
  if (old && cur === team) return say('You stay on ' + TEAM_NAME[team]);
  if (cur === team) return say('You are already ' + TEAM_NAME[team]);
  let give = null; if (team !== 'spec') { const r = teamRoom(d.teams, k, team, present, bots, d);
    if (r.over) { if (!r.giveWay) undo(Error(TEAM_NAME[team] + ' would have too many players')); give = r.giveWay; } }
  // At once: in the lobby / warmup, and a spectator (one who has not picked yet too) joining a side in the freeze time —
  // CS2 spawns you then; later in a round you wait for the next one.
  const now_ = game.arena.lobby && !game.arena.lobby.started || d.round?.phase === 'warmup' || (cur === 'spec' || !cur) && team !== 'spec' && d.round?.phase === 'freeze' && !d.matchOver;
  if (now_) { applyTeam(game, k, team, players, now, give); return say('You are now ' + TEAM_NAME[team]); }
  (d.pending ??= {})[k] = team; if (give) { (d.botMoves ??= []).push(give); (d.gave ??= {})[k] = give; } return say('You join the ' + TEAM_NAME[team] + ' next round');
}
// k's move waiting for the next round taken back, with the bot move queued to make room for it (d.gave: person → bot).
function dropPending(d, k) { const b = d.gave?.[k]; if (b) { const i = (d.botMoves || []).indexOf(b); if (i >= 0) d.botMoves.splice(i, 1); delete d.gave[k]; } if (d.pending) delete d.pending[k]; }
// b13 (the owner: "a spectator's mid-round team pick is lost if the host restarts the match"): the sides as the next round
// start would make them — d.teams with the moves waiting for it, in newRound's order (people's picks d.pending, the bots
// giving way for them d.botMoves, the host's Manual bot moves d.botNext). A NEW MATCH (restart, map change, rematch, the
// warmup ending: rematch / beginMatch) starts from these: CS2 applies a pending team change at the next round start, and
// a restart (mp_restartgame) or a new map is a round start too: the pick plays from its first round (WEB: CS2 / CS:GO
// community docs of the team menu; the side switch itself is OURS — changeTeam). Before, startDefuse's fresh d dropped them.
export function sidesNext(d) { const s = { ...(d?.teams || {}) }; for (const [k, t] of Object.entries(d?.pending || {})) if (t === 't' || t === 'ct' || t === 'spec') s[k] = t;
  for (const b of d?.botMoves || []) if (s[b] === 't' || s[b] === 'ct') s[b] = s[b] === 't' ? 'ct' : 't';
  for (const [b, t] of Object.entries(d?.botNext || {})) if (s[b] && (t === 't' || t === 'ct')) s[b] = t; return s; }
// b13: a person who LEFT the room (lan/room.mjs: /api/leave, or gone 30 s / stream closed 10 s — not a reloaded page coming
// back) loses the move they had waiting, and the bot that was to give way for it stays (CS2: a disconnect drops a queued
// team change; their side itself stays theirs for a rejoin, as before). true when something was dropped (a frame to send).
export function forgetPending(game, name) { const d = game?.mode === 'arena' && game.combat?.d, k = key(name); if (!d || d.pending?.[k] === undefined) return false; dropPending(d, k); return true; }
const TEAM_NAME = { t: 'Terrorists', ct: 'Counter-Terrorists', spec: 'Spectator' };
// give: the bot that gives way for this move (teamRoom), moved now too. Only k's own queued moves are touched (another
// player's move waiting for the next round keeps its bot move: before, every queued bot move was applied here).
export function applyTeam(game, k, team, players, now, give = null) {
  const d = game.combat.d, C = game.combat; if (d.ctl) { const ck = d.ctl[k] ? k : ctlBy(d, k); if (ck) releaseCtl(game, ck, 'back', players, now); }   // (bot takeover: a move (the host's move-spec, of the controller or of the bot) gives the body back first — the bot plays on where it is with its HP, gear and the bomb; never its death)
  // The bomb leaves with its carrier's move: dropped where they stand (a quiet toss, as G) — before, it vanished for the round.
  if (d.bomb?.carrier === k) { const bb = game.arena.bots.find(x => key(x.name) === k), pp = bb ? null : poseOf(players, k);   // (a bot: at its feet, as its death drop)
    if (bb) dropItem(game, 'c4', bb.x, bb.z, botFloor(game, bb), k, now); else if (pp) dropItem(game, 'c4', pp.x, pp.z, Math.max(0, (pp.y ?? EYE) - EYE), k, now, null, { x: pp.x, y: (pp.y ?? EYE) - 12 * HU_, z: pp.z, vx: 0, vy: 0, vz: 0, w: +(+pp.yaw || 0).toFixed(3), q: 1 }   /* (b5 DROP: it falls from their hands where they stood, as a death drop — not thrown) */); d.bomb.carrier = null; }
  dropPending(d, k); d.teams[k] = team; delete game.arena.loadout[k]; delete (C.ammo ??= {})[k];
  // The bot giving way is seated on its new side now too (its side's pistol, a spot in that spawn): flipping its side alone
  // left it in the old spawn holding the old side's pistol for the round (a freeze-time join).
  const gb = give && (d.teams[give] === 't' || d.teams[give] === 'ct') && game.arena.bots.find(x => key(x.name) === give); if (gb) seatBot(game, players, gb, d.teams[give] === 't' ? 'ct' : 't');
  if (team === 'spec') { C.down[k] = { until: 4e15, by: '', weapon: 'spectating' }; return; }
  delete C.down[k]; C.hp[k] = MAX_HP; const at = freeSpot(game, players, team, k); C.spawnTo[k] = { at: now, x: at.x, z: at.z, ...(at.y !== undefined ? { y: at.y } : {}) };
}
// Host tick (~20×/s): bots think, move and shoot; respawned players get a spawn point; the match clock.
// Returns true when the streamed combat state changed.
// The round's doors and breakables (map files: bsp-map.js movers), shared on the combat frame: doors[id] = { open, side,
// at }, broken[id], hp[id] (damage taken so far); v counts changes. A new map starts them fresh; so does every round
// (arena-defuse.js newRound: CS closes the doors and puts the glass back).
export function mapStateOf(game) { const A = game.arena, C = game.combat; if (!C.mapState || C.mapState.map !== A.map) C.mapState = { map: A.map, v: (C.mapState?.v || 0) + 1, doors: {}, broken: {}, hp: {} }; return C.mapState; }
let appliedState = null, appliedV = -1, appliedNext = Infinity, appliedTo = null;   // (appliedNext: a door still swinging switches its collision then — arena-maps.js applyMapState; appliedTo: the boxes — a map file loaded for the map in play has new ones)
// No state (a new match: startArena's fresh combat): every door shut and every pane whole, as clients draw it (arena-scene.js
// mapState(undefined)) — the boxes are cached per map, so without this the last match's open doors and broken glass stayed
// in the host's collision (bots' sight, grenades, smoke) for the whole next match.
// A door box never turns solid round a live body (one who stepped into the doorway mid-swing): it waits till they have
// left (applyMapState inWay; doorPlayers: the last tick's players — bots are in game.arena).
let doorPlayers = [], doorPlayersOf = null, doorGame = null, doorNow = 0; const WB = [0, 0, 0, 0, 0, 0], NO_PLAYERS = [];
const doorInWay = b => { WB[0] = b.minX - ARENA.cx; WB[1] = b.maxX - ARENA.cx; WB[2] = b.minZ - ARENA.cz; WB[3] = b.maxZ - ARENA.cz; WB[4] = b.y0; WB[5] = b.y1; return bodyIn(doorGame, WB, doorPlayersOf === doorGame ? doorPlayers : NO_PLAYERS, doorNow); };
const syncMapState = (game, now = Date.now(), players = null) => { const st = game.combat?.mapState || null; if (players) { doorPlayers = players; doorPlayersOf = game; } if (!ARENA_MAPS[game.arena?.map]) return; const B = G(game).boxes; if (st === appliedState && B === appliedTo && (st ? st.v === appliedV : true) && now < appliedNext) return; appliedState = st; appliedV = st ? st.v : -1; appliedTo = B; doorGame = game; doorNow = now; appliedNext = applyMapState(B, st, now, null, doorInWay); };
// A door may not swing into a body (CS2's doors stop at what is in their way): is any live player or bot inside box b
// (map-relative [minX, maxX, minZ, maxZ, y0, y1]) — a body's radius round it, from its feet to its height?
function bodyIn(game, b, players, now) { const r = 1.3, H = 72 * 2.54 / 16.5, inside = (x, z, feet) => x > b[0] - r && x < b[1] + r && z > b[2] - r && z < b[3] + r && feet < b[5] && feet + H > b[4];   // (arena-move.js MOVE.radius, CS2's 72-unit hull)
  for (const p of players) { const q = p.pose; if (!q || isDown(game, p.name, now) || stillLoading(game, p)) continue; if (inside(q.x - ARENA.cx, q.z - ARENA.cz, poseFeet(q))) return true; }   /* (feet: the pose's own eye height, ey / 46 HU crouched — combat-logic poseFeet) */   // (still loading: their pose is of the last map)
  for (const bot of game.arena?.bots || []) if (!isDown(game, bot.name, now) && inside(bot.x - ARENA.cx, bot.z - ARENA.cz, botFloor(game, bot))) return true;
  return false; }
const NO_BOXES_USE = []; const boxDist = (b, x, z) => Math.hypot(Math.max(b[0] - x, 0, x - b[1]), Math.max(b[2] - z, 0, z - b[3]));
// An HE blast at (x, y, z) (map-relative): each door and breakable within its radius takes its damage (falling off as a
// player's does); glass and grates break at their own health. 1.9.4: a breakable door (CS2's, gd-doors.js) takes it × 1.5
// (Door.Standard's dmg.explosive) off its 1000 and breaks at 0; Cache's door and a classic map's never.
function blastMovers(game, x, y, z, r, dmg) { const movers = ARENA_MAPS[game.arena.map]?.movers; if (!movers?.length) return false; let hit = false;
  movers.forEach((m, id) => { const st = mapStateOf(game); if (st.broken[id]) return; if (m.kind !== 'break' && !doorBreakOf(m)) return; const b = m.box, d = Math.hypot(Math.max(b[0] - x, 0, x - b[1]), Math.max(b[4] - y, 0, y - b[5]), Math.max(b[2] - z, 0, z - b[3]));
    if (d >= r) return; const take = dmg * Math.pow(1 - d / r, 1.3); if (m.kind !== 'break') { hit = hurtDoor(game, id, take, 'blast', false) || hit; return; } st.hp[id] = (st.hp[id] ?? m.health) - take;
    if (st.hp[id] <= 0 || m.glass) { st.broken[id] = 1; if (st.doors[id]) delete st.doors[id]; } st.v++; hit = true; });
  if (hit) syncMapState(game); return hit; }
// 1.9.4: damage to a breakable door (id: its mover) — `dmg` of a kind ('bullet', 'blast', 'club', 'slash') as CS2 counts
// it (gd-doors.js doorDamage: its current model's multiplier — bullets do nothing to its last stage), off the health it
// has left (mapState.hp[id], from 1000); broken at 0 (its pieces fall, the doorway open; its double-door leaf stays).
// Returns whether anything changed; sync: apply the state to the host's collision now.
export function hurtDoor(game, id, dmg, kind = 'bullet', sync = true) { const m = ARENA_MAPS[game.arena?.map]?.movers?.[id], def = doorBreakOf(m); if (!def) return false; const st = mapStateOf(game); if (st.broken[id]) return false;
  const hp = st.hp[id] ?? DOOR_HEALTH, take = doorDamage(def, hp, Math.min(500, dmg), kind); if (!(take > 0)) return false;
  const left = Math.max(0, +(hp - take).toFixed(2)), s0 = doorStage(hp); st.hp[id] = left; if (left <= 0) { st.broken[id] = 1; if (st.doors[id]) delete st.doors[id]; }
  if (left <= 0 || doorStage(left) !== s0) st.v++;   // (the shape changed: collision and look follow — every page draws the stage from hp)
  if (sync) syncMapState(game); return true; }
// 1.9.4 review: what the host takes of a player's 'break' action on a door — never more than the gun in their hands can
// do. The gun: the one their pose holds (or the one its newest shot names: a switch right after the shot), owned; with no
// pose yet, the strongest they own. A bullet action: each pellet's damage (a.hits, else a.dmg as one), at most the gun's
// pellets, each at most its damage (CS2's per bullet before range and what it went through); a knife's (slash / club):
// one hit, at most the heavy stab's 65. And no faster than the gun fires: per player and door a bucket of DOOR_BURST
// actions, one back each cycle (the gun's rateMs) — a stalled link's queued shots still count, a flood does not.
// Returns the list of hits (game units of damage) or null (refused).
const DOOR_BURST = 12, DOOR_RATE = new WeakMap();
function doorHits(game, name, p, id, a, kind, now) { const own = ownedWeapons(game, name), ids = p ? [p.weapon, p.shot?.w].filter(w => w && own.includes(w)) : own;
  const ws = [...new Set(ids)].map(weaponById).filter(w => w && (kind === 'bullet' ? isFirearm(w) && w.kind !== 'knife' : w.kind === 'knife')); if (!ws.length) return null;
  let cap, n, rate; if (kind === 'bullet') { const w = ws.reduce((b, w) => (w.dmg * (w.pellets || 1) > b.dmg * (b.pellets || 1) ? w : b)); cap = w.dmg; n = Math.max(1, w.pellets || 1); rate = Math.min(...ws.map(w => w.rateMs || 100)); }
  else { cap = Math.max(KNIFE.light.front, KNIFE.heavy.front); n = 1; rate = KNIFE.light.rateMs; }
  let R = DOOR_RATE.get(game); if (!R) DOOR_RATE.set(game, R = new Map()); const k = key(name) + '#' + id, b = R.get(k) || { t: DOOR_BURST, at: now };
  b.t = Math.min(DOOR_BURST, b.t + Math.max(0, now - b.at) / Math.max(30, rate)); b.at = now; if (b.t < 1) { R.set(k, b); return null; } b.t -= 1; R.set(k, b);
  const raw = Array.isArray(a.hits) && a.hits.length ? a.hits : [a.dmg], out = []; for (let i = 0; i < raw.length && out.length < n; i++) { const d = Math.min(cap, +raw[i] || 0); if (d > 0) out.push(d); }
  return out.length ? out : null; }
// The hits one action brings, counted one by one (a shotgun's pellets: each its own damage event, as CS2 — the stage a
// pellet takes the door to sets what the next one does: none from bullets at damage4). Then the state goes out once.
export function hurtDoorHits(game, id, hits, kind = 'bullet', sync = true) { let any = false; for (const d of hits) any = hurtDoor(game, id, d, kind, false) || any; if (any && sync) syncMapState(game); return any; }
// The way a rotating door swings open from (x, z) (map-relative): away from you (CS) — the side whose swung middle is farther.
function awaySide(m, x, z) { if (m.kind !== 'rotdoor') return 1; const cx = (m.box[0] + m.box[1]) / 2 - m.hinge[0], cz = (m.box[2] + m.box[3]) / 2 - m.hinge[2], far = sg => { const t = sg * m.angle; return Math.hypot(m.hinge[0] + cx * Math.cos(t) + cz * Math.sin(t) - x, m.hinge[2] - cx * Math.sin(t) + cz * Math.cos(t) - z); };
  return far(1) >= far(-1) ? 1 : -1; }
export function arenaTick(game, players = [], dt = .05, now = Date.now()) { TICK.game = game; TICK.now = now; TICK.gap = game.arena?.botAt ? now - game.arena.botAt : 0; TICK.c4wait = TICK.gap > 250 && !TICK.c4wait;   /* (b13 BOMB review: the C4 touch waits ONE tick after a host stall, never two in a row — a host ticking slowly all the time still hands it out) */ routesLeft = ROUTES_PER_TICK; if (game.arena) game.arena.botAt = now;   // (the bots' positions are of this moment: botRoster stamps them so)
  if (game.mode !== 'arena' || !game.arena) return false; const A = game.arena, C = game.combat, g = G(game); let changed = false;
  if (A.skinsNext && !skinsLive(game)) flushSkins(A);   // skins chosen during the last round: on at the freeze (the room sends them; no arena frame needed)
  // Doors and breakables: bots open the doors they reach and smash what blocks their way (they walk the map's paths,
  // which run through doorways and vents); the host's collision follows the state.
  { const movers = ARENA_MAPS[A.map]?.movers; if (movers?.length && A.bots.length) { let st = null;
      for (const b of A.bots) { if (b.ctl || isDown(game, b.name, now)) continue; const x = b.x - ARENA.cx, z = b.z - ARENA.cz;
        movers.forEach((m, id) => { const d = boxDist(m.box, x, z); if (d > 2.2) return; st ??= mapStateOf(game);
          if (m.kind === 'break') { const feet = botFloor(game, b); if (!m.pane && !st.broken[id] && d < 1.2 && feet > m.box[4] - 3 && feet < m.box[5]) { st.broken[id] = 1; st.v++; changed = true; } }   // (what's in their way at their height — a vent, boards; never a window they pass)
          else if (!st.doors[id]?.open) { let side = awaySide(m, x, z); const bx = sg => m.open?.[m.kind === 'rotdoor' ? (sg < 0 ? '-' : '+') : 'open'];   // (never swung into a body: the other way, or not yet)
            if (bx(side) && bodyIn(game, bx(side), players, now)) { if (m.kind === 'rotdoor' && !bodyIn(game, bx(-side), players, now)) side = -side; else return; }
            setDoor(st, m, id, { open: 1, side, at: now }); st.v++; changed = true; } }); } } }
  syncMapState(game, now, players);
  // Lobby: start at the timeout when there are enough players, else wait 30 s more and say why.
  if (A.lobby && !A.lobby.started) { A.endsAt = now + DM_MS; if (now >= A.lobby.until) { const e = lobbyShort(game, players); if (e) { A.lobby.until = now + LOBBY_MORE_MS; A.lobby.note = e; } else beginMatch(game, players, now); changed = true; } }
  // v53 S2: a practice round's clock ran out (mp_roundtime): everyone back at a spawn, alive, the grenades gone, and the
  // next round (its freeze time first: the clients hold still until round.free — lab.js).
  { const P = A.practice; if (P?.round && now >= P.round.ends) { for (const p of players) { if (p.bot) continue; const k = key(p.name); delete C.down[k]; C.hp[k] = MAX_HP; const s = bestSpot(game, occupied(game, players, p.name, now)); C.spawnTo[k] = { at: now, x: s.x, z: s.z }; }
    for (const b of A.bots) { const k = key(b.name); delete C.down[k]; C.hp[k] = MAX_HP; } if (C.nades) C.nades.length = 0; practiceRound(P, now); changed = true; } }
  // Spawn orders for players who just respawned (their client moves them there).
  for (const [k, at] of Object.entries(C.respawnedAt || {})) { if (C.spawnTo[k]?.at === at) continue; const p = players.find(x => key(x.name) === k); if (!p) continue; const s = bestSpot(game, occupied(game, players, p.name, now)); C.spawnTo[k] = { at, x: s.x, z: s.z }; changed = true; }
  // Deathmatch: a player seen for the first time gets a spot of their own too (not the client's guess).
  if (!C.d) for (const p of players) { const k = key(p.name); if (p.bot || stillLoading(game, p) || C.spawnTo[k]) continue; const s = bestSpot(game, occupied(game, players, p.name, now)); C.spawnTo[k] = { at: now, x: s.x, z: s.z }; (C.safe ??= {})[k] = now + SPAWN_SAFE_MS; changed = true; }
  // 1.9.2 ITEM 23: CS2 deathmatch's mp_free_armor 2 — every life starts with a full vest and a helmet (players and bots;
  // a respawn gets it in combatTick, this covers a first life: a joiner, a new match, a new bot). combat-logic.js spawnArmor
  if (freeArmorMode(game)) { for (const p of players) if (spawnArmor(game, p.name)) changed = true; for (const b of A.bots) if (spawnArmor(game, b.name)) changed = true; }
  // Defuse: the dead drop their best gun (with its rounds) and the bomb where they fell; it leaves their hands, so
  // nothing is duplicated. Deathmatch: you respawn with your loadout, nothing drops.
  A.deathDrops ??= {};
  if (C.d && leavers(game, players, now)) changed = true;   // (keepdrops: someone who left mid-round dies first and drops as a death does — mp_disconnect_kills_players)
  for (const [k, d] of Object.entries(C.down || {})) { const tag = (C.deaths?.[k] || 0) + ':' + d.until; if (A.deathDrops[k] === tag) continue; A.deathDrops[k] = tag;
    if (C.d?.bomb?.carrier === k) { const bb = A.bots.find(b => key(b.name) === k), bt = bb || players.find(x => key(x.name) === k)?.pose; if (bt) { const fy = bb ? botFloor(game, bb) : Math.max(0, (bt.y ?? EYE) - EYE); dropItem(game, 'c4', bt.x, bt.z, fy, k, now, null, { ...tossOf({ x: bt.x, y: fy + EYE, z: bt.z, yaw: +bt.yaw || 0, vx: bb ? 0 : bt.vx, vy: bb ? 0 : bt.vy, vz: bb ? 0 : bt.vz }), q: 1 }); }   /* (b11 DROP: mp_death_drop_c4 — thrown from the hands as every death drop is: deathToss below) */ C.d.bomb.carrier = null; changed = true; }   // (b5 DROP: it falls from the body's hands to the floor — never left in the air on a ledge's edge)   // where they fell, on their floor
    if (!C.d) continue;
    const bot = A.bots.find(b => key(b.name) === k), p = bot ? null : players.find(x => key(x.name) === k) || goneBody(game, k), at = bot || p?.pose; if (!at) continue;
    // b11 DROP: a body's items leave its hands as a G drop does (CS2: CCSPlayer::DropWeapons → CSWeaponDrop, the same
    // Weapon_Drop toss — SDK, from memory: 100 u ahead of the body's middle, VecCheckToss — plus the body's own velocity),
    // never v52's random 50–90 u/s fall. Several items (a gun, a grenade, the Zeus): each a little to a side (40 u/s per
    // item, alternating — OURS: CS2's bodies collide with one another; ours are points), so they don't lie in one spot.
    const fy0 = bot ? botFloor(game, bot) : Math.max(0, (at.y ?? EYE) - EYE), deathToss = (i = 0) => { const yaw = +at.yaw || 0, f = dropToss({ x: at.x, y: fy0 + EYE, z: at.z, yaw, ...(DROP_BODY ? { ahead: 0 } : {}), vx: bot ? 0 : at.vx, vy: bot ? 0 : at.vy, vz: bot ? 0 : at.vz });   /* (b13 GUN DROP: SDK cstrike15 — DropWeapons → DropWeaponSlot → CSWeaponDrop(w, false): no throw forward, the toss aimed at the body's middle (too short for VecCheckToss: none of its own); it leaves the hands with the body's motion — the ragdoll keeps the body's velocity, m_vecRagdollVelocity) */ if (i) { const s = (i % 2 ? 1 : -1) * 40 * HU_ * Math.ceil(i / 2); f.vx = +(f.vx + Math.cos(yaw) * s).toFixed(3); f.vz = +(f.vz - Math.sin(yaw) * s).toFixed(3); } return f; };
    if (bot) { if (bot.weapon && slotOf(bot.weapon)) { dropItem(game, bot.weapon, bot.x, bot.z, botFloor(game, bot), bot.name, now, [bot.ammo, bot.reserve ?? reserveFor(weaponById(bot.weapon), bot.rm)], deathToss(), botOwn(bot)); bot.weapon = null; changed = true; } if (C.d.kits?.[k]) { delete C.d.kits[k]; dropKit(game, bot.name, bot, botFloor(game, bot), now); changed = true; } if (C.d.nv?.[k]) delete C.d.nv[k]; if (C.d.sfl?.[k]) delete C.d.sfl[k]; continue; }   // (b11 KIT: a bot CT's kit falls too)
    const l = A.loadout[k] || {}, slot = l.primary ? 'primary' : l.secondary ? 'secondary' : null;
    if (slot) dropFrom(game, p.name, l[slot], at.x, at.z, fy0, now, deathToss());
    // b11 DROP: CS2's mp_death_drop_grenade 2 (the grenade in hand, else the best one — the order OURS: fire, smoke, HE,
    // flash, decoy) and mp_death_drop_taser 1 (the Zeus, its charge with it) — the rest of the grenades go with them.
    { let i = slot ? 1 : 0; const ns = nadesOf(l), nd = ns.includes(at.weapon) ? at.weapon : ['molotov', 'incendiary', 'smoke', 'he', 'flash', 'decoy'].find(n => ns.includes(n)); if (nd) dropItem(game, nd, at.x, at.z, fy0, p.name, now, null, deathToss(i++));
      if (l.zeus) { const id = dropItem(game, 'zeus', at.x, at.z, fy0, p.name, now, ammoOf(game, p.name, 'zeus') || null, deathToss(i++), ownerIn(l, 'zeus', p.name)), it = C.ground.find(x => x.id === id); if (it && l.zeusReady > now) it.zr = l.zeusReady; } }
    // Everything else is gone with them right away (pistol, grenades, armor, kit), so nothing old shows while dead or
    // at the next round: they come back with the team's starting pistol only (CS2).
    A.loadout[k] = { primary: null, secondary: defaultPistol(C.d.teams[k], A.slots?.[k]), nades: [] }; delete (C.armor ??= {})[k]; if (C.wm) delete C.wm[k];   /* (1.9.2 ITEM 10: the new pistol in its default mode — the silencer on) */ if (C.d.kits?.[k]) { delete C.d.kits[k]; dropKit(game, p.name, at, Math.max(0, (at.y ?? EYE) - EYE), now); } if (C.d.nv?.[k]) delete C.d.nv[k]; if (C.d.sfl?.[k]) delete C.d.sfl[k]; /* (GD 1.9.6 Night Defuse: the goggles and the Tactical Flashlight are lost with the life — CS 1.6) */ A.dirty = true; changed = true; }   // (b11 KIT: the kit falls from the body — CS2 — for a living CT without one to take)
  if (C.d && bombKeep(game, players, now)) changed = true;   // (b13 BOMB: a dropped bomb no Terrorist can reach goes back to where one last held it)
  // Walking over a dropped gun with that slot empty picks it up (CS2): a rifle into an empty primary, a pistol into an
  // empty secondary; grenades while there's room; the bomb (Terrorists). An occupied slot is never replaced (E or the
  // B menu swap); your own drop isn't picked straight back up. One claim: it leaves the ground as it's taken.
  if (C.ground?.length) for (const p of players) { if (!p.pose || stillLoading(game, p) || !(p.pose.z < ARENA.maxZ) || isDown(game, p.name, now)) continue; const k = key(p.name), l = loadoutOf(game, p.name), fy = Math.max(0, (p.pose.y ?? EYE) - EYE);
    for (let i = C.ground.length - 1; i >= 0; i--) { const it = C.ground[i]; if (it.item === 'c4' ? !(!TICK.c4wait && C.d && !C.d.bomb.carrier && teamOf(game, p.name) === 't' && bombTouch(segmentClear, G(game).boxes, it, now, p.pose.x, p.pose.z, poseFeet(p.pose), p.pose.y ?? EYE, !!p.pose.crouched)) : (Math.hypot(it.x - p.pose.x, it.z - p.pose.z) > 3.2 || Math.abs((it.y || 0) - fy) > 4 || !landed(it, now) || (key(it.by) === k && now - it.at < 1500))) continue;   /* (b13 BOMB: the C4 by CS2's touch — its trigger box on the hull, in sight, 1 s after any drop, the dropper's too: gd-bomb-pickup.js); not in the first tick after the host stood still > 250 ms — the poses that came in meanwhile are read first, as Source runs the players' queued moves before the world's touches: a dropper who walked off during a hitch doesn't get it back from where he stood) */
      const slot = slotOf(it.item); let took = false;
      if (slot === 'bomb') { if (C.d && teamOf(game, p.name) === 't' && !C.d.bomb.carrier) { C.d.bomb.carrier = k; took = true; } }
      else if (slot === 'kit') { if (C.d && teamOf(game, p.name) === 'ct' && !(C.d.kits ??= {})[k]) { C.d.kits[k] = true; took = true; } }   // (b11 KIT: CS2's item_defuser is taken by touch — a living CT without one)
      else if (slot === 'nades') { if (canCarry(l.nades ??= [], it.item) && !nadeRefusal(l.nades, it.item)) { l.nades.push(it.item); took = true; } }
      else if (slot === 'zeus') { if (!l.zeus) { takeZeus(game, p.name, l, it, now); took = true; } }   // (one fire grenade: a CT walking over a T's molotov with an incendiary leaves it)
      else if (slot === 'primary' ? !l.primary : slot === 'secondary' && l.secondary === null) { l[slot] = it.item; setOwner(l, it.item, it.own ?? null, p.name); setAmmo(game, p.name, it.item, it.ammo || fullAmmo(game, it.item)); setWeaponMode(game, p.name, it.item, it.wm); took = true; }
      if (took) { C.ground.splice(i, 1); (C.picked ??= {})[k] = { item: it.item, at: now, ammo: it.ammo || null }; A.dirty = true; changed = true; } } }
  if (C.d?.paused ? holdNades(game, now) : nadesTick(game, present(game, players), dt, now, g, (x, y, z, r, dmg) => { if (blastMovers(game, x - ARENA.cx, y, z - ARENA.cz, r, dmg)) changed = true; }, id => { if (breakPane(game, id)) changed = true; })) changed = true;   // (a grenade through a pane breaks it; a paused match holds every grenade where it is, its times moving on with the pause)
  if (C.ground?.length && !C.d) { const n = C.ground.length; C.ground = C.ground.filter(it => it.item === 'c4' || it.item === 'kit' || now - (it.b0 ?? it.at) < GROUND_MS);   /* (b11 KIT: a kit lies until the round ends, as the bomb) */ if (C.ground.length !== n) changed = true; }
  for (const bot of A.bots) {
    if (isDown(game, bot.name, now)) { bot.dead = true; continue; }
    if (bot.ctl) continue;   // (bot takeover: a player plays it — no AI, no reload, no pickups: arena-defuse.js)
    if (bot.dead && !C.d) { bot.dead = false; place(game, bot, players); botArm(bot, bot.weapon || 'pistol'); changed = true; }
    if (!bot.weapon) botArm(bot, defaultPistol(C.d?.teams?.[key(bot.name)]));
    if (botSeat(bot, now)) changed = true;   // (v53 RELOAD: its magazine seated at CS2's moment — every tick, in sight of an enemy or behind cover)
    if (C.d && (C.d.round?.phase === 'freeze' || C.d.matchOver || C.d.paused)) continue;   // defuse: frozen while buying (after a round's end they fight on until the next, as in CS2)
    if (A.lobby && !A.lobby.started) continue;   // lobby: no fighting
    const team = C.d ? C.d.teams[key(bot.name)] : null;
    if (A.practice?.bots === 'stand') continue;   // practice: targets that stand still
    // Defuse: the bomb carrier on a site plants straight away (even under fire) and keeps at it.
    if (C.d && C.d.round?.defuse?.by === key(bot.name)) continue;   // (b13 plantdefuse: a defusing bot holds still, weapon down — CS2: no shot while defusing; defuseBot below would cancel it on a move)
    if (C.d && team === 't' && C.d.bomb.carrier === key(bot.name) && C.d.round.phase === 'live') { if (C.d.round.plant?.by === key(bot.name)) continue; if (!C.d.round.plant) { const site = siteAt(game, { x: bot.x, z: bot.z, y: feetOf(g, bot) + EYE }); if (site) { C.d.round.plant = { by: key(bot.name), start: now, x: bot.x, z: bot.z, y: feetOf(g, bot), site }; changed = true; continue; } } }
    const wpn = weaponById(bot.weapon), foes = alive(game, players, bot.name).filter(f => !team || C.d.teams[key(f.name)] !== team), DF = DIFFICULTY[A.difficulty] || DIFFICULTY.normal;
    // Grenades: run from a live HE close by; never stand in fire.
    { const danger = (C.nades || []).find(n => (n.phase === 'air' && n.kind === 'he' && Math.hypot(n.x - bot.x, n.z - bot.z) < 40) || (n.phase === 'fire' && Math.hypot(n.x - bot.x, n.z - bot.z) < NADES.molotov.radius + 2 && inFire(fireCells(g.boxes, n.x, n.z, n.y, n), bot.x, bot.z, feetOf(g, bot), n, now)));   // (fire on the bot's own floor: not one above or below it; v53 FIRE: this fire's own flames — its seed and lean — lit at the host's now)
      if (danger && botStep(g, bot, Math.atan2(bot.x - danger.x, bot.z - danger.z), 34 * dt)) { changed = true; continue; } }
    // Nearest visible enemy within range.
    const dark = isNight(game); if (dark) for (const f of foes) nightShot(f, now);   // (GD 1.9.6 Night Defuse: who just fired — a muzzle flash gives them away)
    let tgt = null, td = Infinity; if (!A.practice || A.practice.bots === 'fight') for (const f of foes) { const d = Math.hypot(f.x - bot.x, f.z - bot.z); if (d < Math.min(wpn.range, 300) && d < td && (!dark || nightSees(game, bot, f, d, now)) && sees(game, g, bot.x, feetOf(g, bot) + EYE, bot.z, f.x, f.y ?? EYE, f.z, f.fy, f.cr)) { tgt = f; td = d; } }   // walls and smoke block
    if (tgt) {
      if (bot.target !== tgt.name) { bot.target = tgt.name; bot.seenAt = now; }
      const want = Math.atan2(-(tgt.x - bot.x), -(tgt.z - bot.z)), diff = Math.atan2(Math.sin(want - bot.yaw), Math.cos(want - bot.yaw)); bot.yaw += Math.sign(diff) * Math.min(Math.abs(diff), dt * 6);
      // Strafe while fighting (side to side, changing direction every ~0.7 s), never into walls.
      { const side = Math.floor(now / 700 + bot.shotN * .37 + (+bot.id.slice(4) || 0)) % 2 ? 1 : -1, sx = Math.cos(bot.yaw) * side, sz = -Math.sin(bot.yaw) * side, st = 14 * dt, nx = bot.x + sx * st, nz = bot.z + sz * st; if (tryMove(g, bot, nx, nz)) changed = true; }
      const react = DF.react + (1 - bot.skill) * 300;
      // Cover: while reloading, or hurt, step behind the nearest wall or crate that hides you from the target.
      if ((now < bot.reloadUntil || hpOf(game, bot.name) < 40) && !bot.noCover) { if (!bot.cover || now > bot.cover.until) bot.cover = { at: findCover(g, bot, tgt), until: now + 1500 }; const cv = bot.cover.at; if (cv && Math.hypot(cv.x - bot.x, cv.z - bot.z) > 1.5 && botStep(g, bot, Math.atan2(cv.x - bot.x, cv.z - bot.z), 30 * dt)) changed = true; }
      if (now < bot.reloadUntil || now < (bot.blindUntil || 0)) continue;   // reloading, or blinded by a flashbang
      if (bot.ammo <= 0) { const rl = botReload(game, bot, now); if (rl) { bot.reloadUntil = now + rl; bot.reloadN = (bot.reloadN || 0) + 1; } changed = true; continue; }
      if (Math.abs(diff) < .12 && now - bot.seenAt > react && now - bot.lastShot > wpn.rateMs * (wpn.auto ? 1.6 : 1.1)) {
        bot.lastShot = now; bot.ammo--; bot.shotN++; changed = true; if (C.safe) delete C.safe[key(bot.name)];   // firing ends spawn protection
        { const fy = feetOf(g, bot), ty = Number.isFinite(tgt.fy) ? tgt.fy + (tgt.cr ? 5.6 : 7.9) : (tgt.y ?? EYE) - 2; bot.pitch = Math.atan2(ty - (fy + EYE), Math.max(td, 1));   /* (its shot's pitch: at the target's chest — everyone's tracer for it climbs or dips there, gd-tracers.js) */ if (shotGlass(game, bot.x, fy + EYE, bot.z, tgt.x, ty, tgt.z, wpn.pen || 0, wpn.dmg, wpn.rangeMod, wpn.pellets || 1)) changed = true; }   // (glass on its line breaks, hit or miss)
        // Difficulty: accuracy, head-shot share and reaction time (easy · normal · hard, host setting).
        const pHit = Math.max(.05, Math.min(.9, bot.skill * DF.aim * (1 - td / (wpn.range * 1.3)) * (wpn.kind === 'shotgun' && td > 40 ? .3 : 1)));
        if (Math.random() < pHit) { const r = Math.random(), zone = r < DF.head ? 'head' : r < .55 ? 'chest' : r < .8 ? 'stomach' : 'legs'; bleedFrom(game, tgt.name, applyHit(game, bot.name, tgt.name, wpn, zone, td, wpn.pellets ? 1 + Math.floor(Math.random() * wpn.pellets * .6) : 1, now), bot.x, feetOf(g, bot) + EYE, bot.z, tgt, now); }   /* (blood: combat-logic.js bleedFrom — gd-blood.js draws it) */
      }
      continue;
    }
    bot.target = null; bot.pitch = 0;   // (no one in sight: level again)
    // Bots pick up better guns they walk over (a rifle or the AWP instead of an SMG, shotgun or LMG).
    if (C.ground?.length && !BOT_UPGRADE.includes(bot.weapon)) { const bf = botFloor(game, bot), i = C.ground.findIndex(it => BOT_UPGRADE.includes(it.item) && Math.hypot(it.x - bot.x, it.z - bot.z) < 4 && Math.abs((it.y || 0) - bf) <= 4 && landed(it, now, 0));   // (on its own floor — not a rifle on the catwalk over its head — and landed, as for players)
      if (i >= 0) { const it = C.ground.splice(i, 1)[0]; if (bot.weapon) dropItem(game, bot.weapon, it.x, it.z, it.y, bot.name, now, [bot.ammo, bot.reserve], null, botOwn(bot)); botArm(bot, it.item, it.ammo); bot.own = it.own ? { w: it.item, k: it.own } : null; changed = true; } }   // (a player's gun keeps its owner's skin in a bot's hands too)
    if (C.d) { if (defuseBot(game, bot, team, g, dt, now)) changed = true; continue; }
    // Wander: walk towards a spawn point used as a waypoint; steer round obstacles; pick another when stuck.
    if (bot.wp < 0 || Math.hypot(...wp(g, bot.wp).map((v, i) => v - (i ? bot.z : bot.x))) < 6) bot.wp = Math.floor(Math.random() * g.map.spawns.length);
    const [wx, wz] = wp(g, bot.wp), head = Math.atan2(wx - bot.x, wz - bot.z), step = 26 * dt;
    let moved = false; for (const turn of [0, .6, -.6, 1.2, -1.2]) { const h = head + turn, nx = bot.x + Math.sin(h) * step, nz = bot.z + Math.cos(h) * step; if (tryMove(g, bot, nx, nz)) { bot.yaw = h + Math.PI; moved = true; break; } }
    if (!moved) bot.wp = -1;
  }
  // The match is over: after the scoreboard, a full new match — the host's next map or this one again (people keep their side).
  { const over = C.d?.matchOver || A.over; if (over) warmNext(game, over, now); }   // (the next map, built while the scoreboard shows)
  if (C.d?.matchOver && !C.d.paused && now >= matchOverUntil(C.d.matchOver) && !(C.d.round?.boom && now < blastDoneAt(C.d.round.boom))) { rematch(game, players, now); return true; }   // (b15 roundtiming: CS2's mp_match_restart_delay 25 s; held while paused. b15 bombtick: a bomb that went off after the deciding round finishes its wave first)
  if (C.d?.round?.boom && c4BlastTick(game, players, now, { bodies: () => alive(game, players, '') })) changed = true;   // (b9: the C4's wave hurts each body as it arrives — after the round is won; gd-c4-blast-host.js)
  if (C.d) { if (defuseTick(game, players, now, { hurtAll: (x, z, y, dmg, R) => { for (const t of alive(game, players, '')) { const dd = Math.hypot(t.x - x, t.z - z); if (dd < R) hurt(game, 'C4', t.name, { id: 'c4', name: 'C4' }, Math.round(dmg * Math.pow(1 - dd / R, 1.4)), 'chest', now); } }, posOf: k => { const b = A.bots.find(b => key(b.name) === k); if (b) return b; const p = players.find(x => key(x.name) === k)?.pose; return p || null; }, los: losOf(game) })) changed = true; return changed; }   // (los: b14 defuse — the keep cone's line of sight)
  if (!A.over && now > A.endsAt) { const kills = C.kills || {}, top = Object.entries(kills).sort((a, b) => b[1] - a[1])[0]; A.over = { at: now, winner: top ? top[0] : null }; changed = true; }
  if (A.over && now - A.over.at > 12000) { rematch(game, players, now); changed = true; }   // (the host's settings stay: bots, difficulty, the next map)
  return changed;
}

// b13 BOMB — CS2's bots fetch a loose bomb (cs_bot's FetchBombState: a Terrorist bot that knows where the dropped C4
// lies walks to it; the radar shows a dropped bomb to every T). One bot goes: the living T bot nearest to it (a straight
// line), chosen again each second (it died, someone nearer); it walks the navigation's route to the bomb's floor, takes
// it by touch and walks on to this round's site. Host only; FETCH per game (never streamed).
const FETCH = new WeakMap(), FETCH_MS = 20000;
function fetchBomb(game, bot, g, k, now) { const d = game.combat.d, r = d.round, it = r.phase === 'live' ? (game.combat.ground || []).find(x => x.item === 'c4') : null;
  if (!it || !landed(it, now, 0)) { if (bot.fetch) { bot.fetch = null; bot.path = null; } return false; }
  let f = FETCH.get(game); if (!f || f.id !== it.id) FETCH.set(game, f = { id: it.id, k: null, until: 0, since: now, bad: new Set() });
  if (f.k && now - f.since > FETCH_MS) { f.bad.add(f.k); f.k = null; f.until = 0; }   // (20 s and not there: that bot gives up, the next nearest tries)
  if (now >= f.until) { let bk = null, bd = Infinity; for (const b of game.arena.bots) { const bk2 = key(b.name); if (b.ctl || d.teams[bk2] !== 't' || f.bad.has(bk2) || isDown(game, b.name, now)) continue; const dd = Math.hypot(b.x - it.x, b.z - it.z); if (dd < bd) { bd = dd; bk = bk2; } } if (bk !== f.k) { f.k = bk; f.since = now; } f.until = now + 1000; }
  if (f.k !== k) { if (bot.fetch) { bot.fetch = null; bot.path = null; } return false; }
  if (bot.fetch === it.id || !routeTurn()) return false;
  // The navigation's way to the bomb's floor; none (on a crate the navigation doesn't reach): to any floor under it, then
  // to a floor beside it within the touch box (a ring 4 units out).
  const m = g.map, cx = ARENA.cx, cz = ARENA.cz, fy = feetOf(g, bot); let fresh = [];
  if (m.nav) for (let a = -2; a < 8 && !fresh.length; a++) { const tx = a < 0 ? it.x : it.x + Math.cos(a * Math.PI / 4) * 4, tz = a < 0 ? it.z : it.z + Math.sin(a * Math.PI / 4) * 4; fresh = m.nav.route(bot.x - cx, bot.z - cz, fy, tx - cx, tz - cz, null, a === -2 ? it.y : null) || []; }
  if (!fresh.length) { f.bad.add(k); f.until = 0; return false; }   // (no way at all from here: another bot tries)
  bot.fetch = it.id; bot.path = [...fresh.map(([x, z, y]) => [cx + x, cz + z, y]), [it.x, it.z, it.y]]; bot.pi = 0; bot.replanAt = now; return true; }
// With the bomb: on to this round's site from where it stands (the site route's end, by the navigation).
function toSite(game, bot, g) { const r = game.combat.d.round, m = g.map, cx = ARENA.cx, cz = ARENA.cz, R = m.routes?.t?.[r.tSite]; bot.fetch = null; bot.path = null; if (!R?.length || !m.nav) return;
  const e = R[R.length - 1], fresh = m.nav.route(bot.x - cx, bot.z - cz, feetOf(g, bot), e[0], e[1], null, e[2]); if (fresh.length) { bot.path = fresh.map(([x, z, y]) => [cx + x, cz + z, y]); bot.pi = 0; bot.site = r.tSite; } }
// Defuse bots: Terrorists walk a route to this round's site (the carrier plants there); CTs hold a site and, once the
// bomb is down, walk to it and defuse. Same steering as deathmatch bots.
function defuseBot(game, bot, team, g, dt, now) {
  const d = game.combat.d, r = d.round, m = g.map, k = key(bot.name), cx = ARENA.cx, cz = ARENA.cz;
  if (!bot.path) { const routes = m.routes[team], site = team === 't' ? r.tSite : parseInt(bot.id.slice(4)) % 2 ? 'A' : 'B'; bot.site = site; bot.path = routes[site].map(([x, z, y]) => [cx + x, cz + z, y]); bot.pi = 0; }
  if (r.phase === 'planted' && team === 'ct' && !bot.retake) { bot.retake = true; bot.path = [...bot.path.slice(bot.pi), [r.planted.x, r.planted.z, r.planted.y]]; bot.pi = 0; }   // (on the bomb's own floor: Nuke's B lies under A — a CT on A over the bomb re-plans down to it, never to A's floor over it)
  // At the bomb: defuse. At the site with the bomb: plant.
  if (team === 'ct' && r.phase === 'planted' && Math.hypot(bot.x - r.planted.x, bot.z - r.planted.z) < 5 && !(Number.isFinite(r.planted.y) && Math.abs(feetOf(g, bot) - r.planted.y) > 6)) {   /* (at it: on its floor, not over it on A) */ if (!r.defuse) { r.defuse = { by: k, start: now, ms: d.kits[k] ? DEFUSE.kitMs : DEFUSE.defuseMs, x: bot.x, z: bot.z }; return true; } return false; }
  if (team === 't' && d.bomb.carrier === k && r.phase === 'live' && !r.plant) { const site = siteAt(game, { x: bot.x, z: bot.z, y: feetOf(g, bot) + EYE }); if (site) { r.plant = { by: k, start: now, x: bot.x, z: bot.z, y: feetOf(g, bot), site }; return true; } }
  if (r.plant?.by === k) return false;   // standing still while planting
  // A Terrorist without the bomb picks it up if it lies near.
  if (team === 't' && !d.bomb.carrier) { const bf = botFloor(game, bot), i = (game.combat.ground || []).findIndex(it => it.item === 'c4' && bombTouch(segmentClear, g.boxes, it, now, bot.x, bot.z, bf, bf + EYE)); if (i >= 0) { game.combat.ground.splice(i, 1); d.bomb.carrier = k; if (bot.fetch) toSite(game, bot, g); return true; }   /* (b13 BOMB: CS2's touch, as a player's; a bot that walked to it goes on to the site) */
    if (fetchBomb(game, bot, g, k, now)) return true; } else if (bot.fetch) { bot.fetch = null; bot.path = null; }
  if (!bot.path) return true;   // (b13 BOMB: a fetch ended — the site route is planned again next tick)   // (b13 BOMB: CS2's bots fetch a loose bomb — the nearest T bot walks to it; someone else took it: back to the site)
  // b11 KIT: a CT without a kit takes one it walks over (CS2: by touch).
  if (team === 'ct' && !d.kits[k]) { const bf = botFloor(game, bot), i = (game.combat.ground || []).findIndex(it => it.item === 'kit' && Math.hypot(it.x - bot.x, it.z - bot.z) < 4 && Math.abs((it.y || 0) - bf) <= 4 && landed(it, now, 0)); if (i >= 0) { game.combat.ground.splice(i, 1); d.kits[k] = true; return true; } }   // (landed and on its own floor, as a gun: a dropped bomb flies now — v52 review: a bot took it mid-air from the floor below)
  // Past the last waypoint but not there (it was skipped while stuck): walk a fresh route to it (at most every 2 s).
  if (bot.pi >= bot.path.length) { const end = bot.path[bot.path.length - 1]; if (!m.nav || !end || (Math.hypot(end[0] - bot.x, end[1] - bot.z) < 4 && !(Number.isFinite(end[2]) && Math.abs(feetOf(g, bot) - end[2]) > 6)) || now - (bot.replanAt || 0) <= 2000 || !routeTurn()) return false;
    bot.replanAt = now; const fresh = m.nav.route(bot.x - cx, bot.z - cz, feetOf(g, bot), end[0] - cx, end[1] - cz, null, end[2]); if (!fresh.length) return false; bot.path = fresh.map(([x, z, y]) => [cx + x, cz + z, y]); bot.pi = 0; return true; }
  // Reached when close: on the classic maps within 1.5 units (a tick's step), so a bot never cuts a corner off the walk the
  // route checked (4 units let bots shortcut round ledges and wedge there).
  // A waypoint is reached on its own floor (classic maps: a point below a ledge is not reached from the ledge above
  // it). Above a lower waypoint, keep going the way the route goes until off the edge, then come back to it.
  const [wx, wz, wy] = bot.path[bot.pi], above = m.nav && Number.isFinite(wy) && feetOf(g, bot) - wy > 6,   /* a ledge, not a ramp (on a steep ramp the body rides a few units above the next point) */ dw = Math.hypot(wx - bot.x, wz - bot.z);
  if (dw < (m.nav ? 1.5 : 4) && (!above || now - (bot.stillSince ?? now) > 1000)) { bot.pi++; return true; }   // (above it and stuck a second: on to the next point — a vent's way down)
  // Progress towards the waypoint (distance, and height still to drop): none for 3 s means this way does not work for a
  // body here (a drop or gap the route allowed) — re-plan from where the bot stands, round the spot it failed at.
  { const prog = dw + (Number.isFinite(wy) ? Math.max(0, feetOf(g, bot) - wy) : 0);
    if (bot.wpI !== bot.pi || bot.wpPath !== bot.path) { bot.wpI = bot.pi; bot.wpPath = bot.path; bot.wpBest = prog; bot.wpAt = now; }
    else if (prog < bot.wpBest - 1) { bot.wpBest = prog; bot.wpAt = now; }
    else if (m.nav && now - bot.wpAt > 3000 && routeTurn()) { bot.wpAt = now; (bot.avoid ??= []).push([wx - cx, wz - cz]); if (bot.avoid.length > 8) bot.avoid.shift();
      const end = bot.path[bot.path.length - 1], fresh = m.nav.route(bot.x - cx, bot.z - cz, feetOf(g, bot), end[0] - cx, end[1] - cz, bot.avoid, end[2]);
      if (fresh.length) { bot.path = fresh.map(([x, z, y]) => [cx + x, cz + z, y]); bot.pi = 0; return true; } } }
  let tx = wx, tz = wz; if (above && dw < 4) { const [px, pz] = bot.pi > 0 ? bot.path[bot.pi - 1] : [bot.x - (wx - bot.x), bot.z - (wz - bot.z)], L = Math.hypot(wx - px, wz - pz) || 1; tx = wx + (wx - px) / L * 3; tz = wz + (wz - pz) / L * 3; }
  const head0 = Math.atan2(tx - bot.x, tz - bot.z), step = 26 * dt;
  // No progress for a second: sidestep for half a second (out of a corner between two obstacles), then carry on.
  if (Math.hypot(bot.x - (bot.lastX ?? 1e9), bot.z - (bot.lastZ ?? 1e9)) > 1.5) { bot.lastX = bot.x; bot.lastZ = bot.z; bot.stillSince = now; }
  const stuckFor = now - (bot.stillSince ?? now), head = stuckFor > 1000 && stuckFor % 1500 < 500 ? head0 + (Math.floor(stuckFor / 1500) % 2 ? 2.2 : -2.2) : head0;
  for (const turn of [0, .6, -.6, 1.2, -1.2]) { const h = head + turn, nx = bot.x + Math.sin(h) * step, nz = bot.z + Math.cos(h) * step; if (tryMove(g, bot, nx, nz)) { bot.yaw = h + Math.PI; return true; } }
  // Stuck: on classic maps walk a fresh route from here to where this one ends (at most every 2 s); else skip the waypoint.
  if (m.nav && now - (bot.replanAt || 0) > 2000) { if (!routeTurn()) return false;   /* (another bot re-planned this tick: wait for the next one) */ bot.replanAt = now; const end = bot.path[bot.path.length - 1], fresh = m.nav.route(bot.x - cx, bot.z - cz, feetOf(g, bot), end[0] - cx, end[1] - cz, null, end[2]);
    if (fresh.length) { bot.path = fresh.map(([x, z, y]) => [cx + x, cz + z, y]); bot.pi = 0; return true; } }
  bot.pi++; return true;   // stuck: skip this waypoint
}
const wp = (g, i) => { const [x, z] = g.map.spawns[i]; return [ARENA.cx + x, ARENA.cz + z]; };
// Bots as roster entries, so every client draws, hears and can shoot them like players.
// (each pose stamped with the tick that moved it — not when the roster went out: rosters also go out between ticks, as
// players' poses arrive, and a later stamp on a position that hadn't moved made bots stop and lurch on everyone's screen)
// (bot takeover: a controlled bot — and one that died controlled, for the rest of the round — is not in it: its body is its
// controller's, drawn, heard and hit as that player)
// (1.9.2 ITEM 14) A bot's animation state, as a player's page makes its own (gd-agent-anim.js): its velocity from its own
// steps between two ticks (botAt: one update a tick, however often the roster goes out), the cycle at the planted foot's
// pace, legs under the look. Kept beside the bot (a WeakMap: nothing added to the game state or its saves).
const BOT_GAIT = new WeakMap(), BOT_GO = { sp: 0, i0: 0, i1: 1, f: 0, moving: 0, run: 0 };
function botGait(b, at) {
  let s = BOT_GAIT.get(b); if (!s) BOT_GAIT.set(b, s = { at, x: b.x, z: b.z, gp: 0, vx: 0, vz: 0 });
  if (at !== s.at) { const dt = (at - s.at) / 1000; if (dt > 0 && dt < 1) { s.vx = (b.x - s.x) / dt; s.vz = (b.z - s.z) / dt; if (Math.hypot(s.vx, s.vz) > 60) s.vx = s.vz = 0;   // (a respawn's jump is no run)
      s.gp = wrapPhase(s.gp + dt * cycleRate(gaitOf(s.vx, s.vz, b.yaw || 0, BOT_GO), false)); } else s.vx = s.vz = 0; s.at = at; s.x = b.x; s.z = b.z; }
  return gaWire({ gp: s.gp, vx: s.vx, vz: s.vz, ly: 0 });
}
export function botRoster(game) {
  const plantBy = game.combat?.d?.round?.plant?.by ?? null, rnd = game.combat?.d?.round || null; let ey = EYE, dn = false;   // (1.9.4 AGENTS round 6: ey — the eye over the feet, a planter's forced duck: gd-agent-anim botEye; dn — down: the host's mark on a dead player's poses, so every page and the pose history know the last life's poses from the new life's, multiplayer.js / lag-comp.js)   // (1.9.4 AGENTS: a bot planting holds the bomb, as CS2's planter — drawn in his hands, not his gun with the bomb still on his back: gd-c4-back.js)
  return (game.mode === 'arena' && game.arena?.bots || []).map((b, i) => b.ctl || b.ctlGone ? null : ({ id: b.id, name: b.name, role: 'bot', bot: true, color: [0xff879e, 0xe2e779, 0x7ca1ff, 0xc5a27d][i % 4], slot: -1,
    pose: { t: game.arena.botAt || Date.now(), x: b.x, y: (ey = Math.round(botEye(rnd, key(b.name), game.arena.botAt || Date.now()) * 1e4) / 1e4) + botFloor(game, b), ey, z: b.z, yaw: b.yaw, crouched: false, active: !(dn = isDown(game, b.name)), ...(dn ? { dn: 1 } : {}), face: 'smile', skin: ['red', 'blue', 'green', 'pink'][i % 4], hat: 'helmet', outfit: 'vest', carry: null, point: false, gun: true, weapon: plantBy !== null && plantBy === key(b.name) ? 'c4' : b.weapon, ...(botOwn(b) ? { own: botOwn(b) } : {}), shot: { n: b.shotN, pitch: Math.round((b.pitch || 0) * 1e4) / 1e4, r: b.reloadN || 0 }, emote: { id: null, n: 0 }, ga: botGait(b, game.arena.botAt || 0), ...(game.arena.night ? { fl: 1 } : {}) } })).filter(Boolean);   // (fl: GD 1.9.6 Night Defuse — a bot's flashlight is always on)   // (own: the player whose gun it carries — skins.js skinFor's hint)
}
// The player whose gun a bot carries (picked up from the ground), or null: a bot's own guns take no skin.
const botOwn = b => b.own && b.own.w === b.weapon ? b.own.k : null;
export const arenaHp = (game, name) => hpOf(game, name) ?? MAX_HP;
// b9 KNOCK: ground item C.ground[i] pushed by a bullet or a blast (gd-drop-knock.js decides): taken off the ground and put
// back as a new toss from where it is (fly: { x, y, z, vx, vy, vz, w (its yaw), k (1: it starts from its lying pose),
// sp: [x, y, z] its spin, rad/s }) — the same flight, rest yaw and rest plane as a G drop (dropItem), its own spin, its
// rounds, owner, Zeus recharge and team kept. A new id (every client draws the new flight as a drop's); kb: the id it
// was. A refund that would take it back (this round's purchases) follows the new id. Returns the new id.
export function retossItem(game, i, fly, now = Date.now()) {
  const C = game.combat, it = C?.ground?.[i]; if (!it || !fly) return null; const g = G(game), end = tossFlight(g.boxes, g.bounds, fly);
  // b13 GUN DROP: knocked, it flies on as the same rigid body (gd-drop-body.js) from the pose it lay in (q0) — lying, from its
  // origin where it lay; in the air (no k), from the point the knock found it at — with the knock's spin (sp, world rad/s).
  if (DROP_BODY && Array.isArray(it.q)) { for (const id of end.glass || []) breakPane(game, id);
    const kind = weaponById(it.item)?.kind, oy = Number.isFinite(+it.oy) ? +it.oy : (+it.y || 0) + liftOf(restShape(it.item, kind), it.q.map(Number));
    const r3 = v => +(+v).toFixed(3), F0 = { x: r3(fly.k ? it.x : fly.x), y: r3(fly.k ? oy : fly.y), z: r3(fly.k ? it.z : fly.z), vx: r3(fly.vx), vy: r3(fly.vy), vz: r3(fly.vz), w: r3(fly.w || 0), q0: it.q.slice(0, 4), ...(Array.isArray(fly.sp) ? { sp: fly.sp.slice(0, 3).map(r3) } : {}) };
    C.groundSeq = (C.groundSeq || 0) + 1; const gid = 'g' + C.groundSeq, B = bodyLand(g.boxes, g.bounds, it.item, kind, F0, C.ground, now, it.id, itemKind);
    const F = { ...F0, b: BODY_VER, ms: B.ms, ...(B.t1 !== null ? { t1: B.t1 } : {}), ...(B.on.length ? { on: B.on } : {}), ...(end.glass?.length ? { glass: end.glass.slice(0, 8) } : {}) };
    const { id: _i, x: _x, y: _y, z: _z, oy: _o, yaw: _w, q: _q, at: _a, fly: _f, tn: _t, kb: _k, ...keep } = it;
    C.ground.splice(i, 1, { ...keep, id: gid, x: B.x, z: B.z, y: bodyFloor(g, B), oy: B.oy, yaw: +(((headingOf(B.q) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)).toFixed(3), q: B.q, at: now, fly: F, kb: it.id, b0: it.b0 ?? it.at });
    for (const list of Object.values(C.d?.bought || {})) for (const b of list || []) if (b?.prev?.ground === it.id) b.prev.ground = gid;
    return gid; }
  const sp = Array.isArray(fly.sp) ? { x: +fly.sp[0] || 0, y: +fly.sp[1] || 0, z: +fly.sp[2] || 0 } : null;
  const F = { ...Object.fromEntries(Object.entries(fly).filter(([k]) => k !== 'sp' && k !== 'q0').map(([k, v]) => [k, +(+v).toFixed(3)])), ...(sp ? { sp: [sp.x, sp.y, sp.z] } : {}), ...(fly.k && Array.isArray(it.q) ? { q0: it.q } : {}) /* (b12: its tumble starts from the pose it lay in) */, ms: end.ms, ...(end.t1 !== null && end.t1 !== undefined ? { t1: end.t1 } : {}), ...(end.glass?.length ? { glass: end.glass.slice(0, 8) } : {}) }; for (const id of end.glass || []) breakPane(game, id);
  C.groundSeq = (C.groundSeq || 0) + 1; const gid = 'g' + C.groundSeq; let y = Math.max(0, Math.min(250, +end.y || 0)); const LD = landAt(g, it.item, end.x, y, end.z, F, gid, sp), x = LD.x, z = LD.z, y0 = LD.yaw, yw = lieYaw(g, it.item, x, y, z, y0);   // (b12 DROP: tipped over as a G drop — landAt)
  const yaw = +(((yw % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)).toFixed(3), L = LIE[weaponById(it.item)?.kind] || (it.item === 'c4' ? LIE.bomb : LIE.nade);
  const pl = restPlane((px, pz, py) => floorUnder(g.boxes, px, pz, py), x, y, z, yaw, L); y = Math.max(0, Math.min(250, +pl.y.toFixed(3)));
  const { id: _i, x: _x, y: _y, z: _z, yaw: _w, q: _q, at: _a, fly: _f, tn: _t, kb: _k, ...keep } = it, q = roundQ(tiltTo(turnYaw(LD.q, yw - y0), pl.nx, pl.nz));
  C.ground.splice(i, 1, { ...keep, id: gid, x, z, y, yaw, q, at: now, fly: F, ...(pl.nx || pl.nz ? { tn: [pl.nx, pl.nz] } : {}), kb: it.id, b0: it.b0 ?? it.at });
  for (const list of Object.values(C.d?.bought || {})) for (const b of list || []) if (b?.prev?.ground === it.id) b.prev.ground = gid;
  return gid; }
setRetoss(retossItem);
