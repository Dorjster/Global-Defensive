// Global Defensive combat, decided by the host (the LAN room, also for solo play). A shooter's client reports a hit
// on another player; the host checks it (they own the gun, it has a round for that shot, it isn't firing faster than
// the gun can, the target is in range and not behind a wall) and only then applies the damage through the one shared
// rule (weapons-data.js hitDamage: armor, one head shot kills). At 0 HP a player is down: in deathmatch they respawn,
// in Defuse they watch until the next round.
//
// Ammo is host state too: game.combat.ammo[player][gun] = [magazine, reserve]. Clients number their shots (pose
// shot.n, and every hit carries its shot number); the host takes one round per new shot number, in order, whichever
// arrives first. A hit for a shot fired with an empty magazine is refused. A reload (pose shot.r) only moves rounds
// from the reserve into the magazine. Clients show their own count and take the host's whenever they are in sync.
// v53 RESERVE: the reserve follows the host's model (weapons-data reserveModeOf(game): Bullets, a pool of rounds; or
// Magazines, a reload takes one whole magazine and drops the old one's rounds) — full ammo and every reload here.
import { skinKeyOf, skinOwner, touchSkin } from './skins.js';
import { REVOLVER, punchBound } from './weapons-data.js';   // (v53 GUNS8: the R8's hammer, r8Cycle)
import { seatAmmo, reserveModeOf, cleanReserveMode, magInMinMs, weaponById, MAX_HP, RESPAWN_MS, hitDamage, damageFor, HIT_GROUPS, isFirearm, fullAmmo, defaultPistol, KNIFE, EYE, HEAD_KILL_HP, CROUCH_H, NADE_ORDER, BODY_R, accOf, shotBase, shotOffsets, offsetDir, rayBody, pelletDamage, HU, JUMP_IMPULSE, FLINCH } from './weapons-data.js';
import { defuseDamage, defuseKill, defuseHurt, defuseAssist, pairDamage, ctlBy } from './arena-defuse.js';
import { ARENA_MAPS, mapBoxes, segmentClear, bulletPath, BulletPath } from './arena-maps.js';
import { ARENA } from './facility-layout.js';
import { smokeBlocks } from './arena-nades.js';
import { KNIFE_IDS } from './gd-knives.js';   // (v53 KNIVES: the knives a player may pick)   /* kill-feed mark: shot through smoke (only used at call time: no load-order issue) */
import { checkKnifeFx, pushKnifeFx } from './gd-knife-fx.js';   // (b12 knife: a knife's hit on the world — the record everyone draws)
import { rayHit, hitboxesOn, bodyFor } from './gd-hitboxes.js'; import { animOf, duckOf, plantT, defuseT, throwT, cancelT } from './gd-agent-anim.js'; import { flinchAt, flinchPoseBuf } from './gd-flinch-pose.js';
import { modeOf, modeDefault, cleanMode, switchMs, minSpanMs, isSilencerGun, MODE_SWITCH_SLACK_MS, MODE_LATE_MS } from './gd-weapon-modes.js';   // (1.9.2 ITEM 10: burst fire and the detachable silencer — the host's mode)
import { bombActRefusal } from './gd-bomb-rules.js';   // (b13 plantdefuse: a defuser fires nothing — CS2)   // (v53 AGENTS H8: CS2's hit capsules from the agents' models when imported, else rayBody — traceShot below)

const key = name => String(name || 'Engineer').trim().toLowerCase().slice(0, 40) || 'engineer';
const state = game => game.combat ??= { hp: {}, down: {}, kills: {}, deaths: {}, last: {}, respawns: {}, feed: [] };
export const hpOf = (game, name) => game.combat?.hp?.[key(name)] ?? MAX_HP;
export const armorOf = (game, name) => game.combat?.armor?.[key(name)] || { kevlar: 0, helmet: false };
export const isDown = (game, name, now = Date.now()) => (game.combat?.down?.[key(name)]?.until || 0) > now;

// What a player carries in Global Defensive: primary, pistol (the team's starting pistol unless they dropped it),
// knife, grenades (each kind once, in CS2's slot order 6–10 — HE, flash, smoke, decoy, molotov / incendiary — not the
// order they were bought: key 4 cycles them so), the bomb.
const DARJA = n => /^darja$/.test(key(n));
// (v53 GUNS8) The R8's shortest cycle for a shot: fanned (the shot's sc flag, its second mode) m_flCycleTime[1] 0.4 s; a
// primary shot also waits for the hammer (REVOLVER.prepMs) after the shorter of the two cycles (the shot before may
// have been a fan), so a 'primary' shot at the fan's rate is refused.
const r8Cycle = (w, fan) => fan ? w.altRateMs ?? w.rateMs : Math.min(w.rateMs, w.altRateMs ?? Infinity) + REVOLVER.prepMs;
// (1.9.2 ITEM 10) The shortest time k rounds may follow one (ms): k cycles, or in burst mode CS2's burst cadence
// (gd-weapon-modes burstSpanMs); a mode switched since the round before: the shorter of the two.
const modeSpan = (game, name, w, k, alt, since) => { if (!modeOf(w.id)) return k * w.rateMs; const sw = lastSwitch(game, name), a = minSpanMs(w, k, alt); return sw && sw.id === w.id && sw.at >= since ? Math.min(a, minSpanMs(w, k, !alt)) : a; };
export const teamPistol = (game, name) => { const k = key(name), team = game?.combat?.d?.teams?.[k] || null, sl = game?.arena?.slots?.[k]; return !sl && team === 'ct' && game?.arena?.s0?.[k] || defaultPistol(team, sl); };   // (v53 GUNS8: the CT's loadout slot s0 — USP-S or P2000; the host reads arena.slots, a page arenaView's s0)
export function arenaArsenalOf(game, name) { const l = game.arena?.loadout?.[key(name)] || {}; return [l.primary, l.secondary === undefined ? teamPistol(game, name) : l.secondary, (DARJA(name) && !(KNIFE_IDS.includes(game.arena?.knives?.[key(name)]) && game.arena.knives[key(name)] !== 'karambit'))   /* (v53 KNIVES: Darja's karambit unless she picked another knife — any of gd-knives.js's) */ || game.arena?.knives?.[key(name)] === 'karambit' ? 'karambit' : 'knife', l.zeus ? 'zeus' : null,   /* (v53 GUNS8: the Zeus x27 after the knife — CS2's slot 3, position 1) */   /* (Darja's karambit; or one she equipped on you) */ ...(Array.isArray(l.nades) && l.nades.length ? NADE_ORDER.filter(id => l.nades.includes(id)) : []), game.combat?.d?.bomb?.carrier === key(name) ? 'c4' : null].filter(Boolean); }
export const ownedWeapons = (game, name) => game.mode === 'arena' ? withSpent(game, name, arenaArsenalOf(game, name)) : [];
// (v53 GUNS8) A Zeus spent by its pose a moment before its hit arrives still counts for that hit (ZEUS_HIT_MS).
const ZEUS_HIT_MS = 2000, withSpent = (game, name, own) => { const at = game.arena?.loadout?.[key(name)]?.zeusSpent; if (at && Date.now() - at < ZEUS_HIT_MS && !own.includes('zeus')) own.push('zeus'); return own; };
// Guns exist only in Global Defensive (the arena): never in Campaign, Free Build, Challenges or Payday.
export const combatOn = game => game.mode === 'arena';
// Defuse: the dead stay down until the next round (arena-defuse.js clears them).
// Deathmatch spawn protection: no damage for this long after a (re)spawn, or until you fire (our own value; you could be
// shot while still choosing a gun at your spawn).
export const SPAWN_SAFE_MS = 2000;
// 1.9.2 ITEM 23: CS2's deathmatch gives every spawn a full vest and a helmet (gamemode_deathmatch.cfg mp_free_armor 2:
// "kevlar (1+) and/or helmet (2+) are given automatically" [WEB-depot, SteamDatabase GameTracking-CS2]) — the first life
// and every respawn. Not Defuse (mp_free_armor 0) and not GD's Practice (its armor is free from the B menu). life: the
// spawn it was given for (respawns count), so a vest shot away is never topped up mid-life. Returns true when it gave.
export const DM_FREE_ARMOR = 2;
export const freeArmorMode = game => game?.mode === 'arena' && !!game.arena && game.arena.kind === 'dm' && !game.arena.practice && !game.combat?.d;
export function spawnArmor(game, name) { const C = game?.combat; if (!C || !freeArmorMode(game)) return false; const k = key(name);
  if (C.down?.[k]) return false; const life = C.respawns?.[k] || 0, L = C.armedLife ??= {}; if (L[k] === life) return false; L[k] = life;
  (C.armor ??= {})[k] = { kevlar: 100, helmet: DM_FREE_ARMOR >= 2 }; return true; }
const respawnMs = game => game.mode === 'arena' ? (game.arena?.kind === 'defuse' ? 4e15 : game.arena?.respawnMs ?? 2500) : RESPAWN_MS;

// ── Ammo ────────────────────────────────────────────────────────────────────────────────────────────────────
export function ammoOf(game, name, id) { const a = game.combat?.ammo?.[key(name)]?.[id]; return a ? [a[0], a[1]] : fullAmmo(id, reserveModeOf(game)); }
export function setAmmo(game, name, id, ammo) { if (!isFirearm(weaponById(id))) return; const C = state(game), k = key(name); ((C.ammo ??= {})[k] ??= {})[id] = ammo ? [Math.max(0, ammo[0] | 0), Math.max(0, ammo[1] | 0)] : fullAmmo(id, reserveModeOf(game)); }
// v53 RESERVE: the host's reserve model queued with the match settings (arena.reserveModeNext, arena-logic 'settings')
// takes over here — a new round (arena-defuse newRound) or a new match (arena-logic startArena / beginMatch); the bots
// carry it (bot.rm: their reloads and full reserves). Returns true when it changed.
export function applyReserveNext(game) { const A = game?.arena; if (!A || A.reserveModeNext === undefined) return false; A.reserveMode = cleanReserveMode(A.reserveModeNext); delete A.reserveModeNext; for (const b of A.bots || []) b.rm = A.reserveMode; return true; }
// Every gun a player carries, full (spawn, new round, deathmatch respawn). Guns no longer carried are forgotten.
export function refillAll(game, name) { const C = state(game), k = key(name), own = arenaArsenalOf(game, name), next = {}; for (const id of own) if (isFirearm(weaponById(id))) next[id] = fullAmmo(id, reserveModeOf(game)); (C.ammo ??= {})[k] = next; C.shots ??= {}; const l = game.arena?.loadout?.[k]; if (l) { delete l.zeusReady; delete l.zeusFired; } }   // (v53 ZEUS: a full Zeus — no recharge pending, nothing fired this round)
// Shots numbered by the client: take one round for each new number (from the gun named), in order.
// Returns the set of shot numbers that had no round (their hits are refused).
// Match statistics (the post-match report): recorded from the host's own events while a Defuse match is live (not in
// warmup or the lobby). One hit is counted once, damage only up to the HP the victim had (CS2's ADR rule).
export const recording = game => !!game.combat?.d && !(game.arena?.lobby && !game.arena.lobby.started) && game.combat.d.round?.phase !== 'warmup';
export const statOf = (game, name) => ((game.combat.stats ??= {})[key(name)] ??= { shots: 0, hits: 0, hsHits: 0, hsKills: 0, dmg: 0, util: 0, flashed: 0, blindMs: 0, plants: 0, defuses: 0 });
// fromHit: a hit's own number — never the resync below (a forged jump would skip the ammo): the caller refuses it.
const SESSION_N = 1e6;   // (weapons.js numbers shots from 1e6 + a random start: lower ones are test rigs and old callers)
// Freeze time (Defuse): nobody can fire, so new numbers are shots from the round before arriving late — counted, not
// charged to the new round's fresh magazine (SHOOT-15).
// fromPose: the pose stream's numbers — only a new shot in them ends the spawn protection (every pose used to: the
// first pose after a deathmatch spawn took the 2 s of protection away before anyone had fired).
export function takeShots(game, name, n, id, fromHit = false, fromPose = false, now = Date.now()) {   // (now: the host's clock — v53 ZEUS: the recharge's stamp)
  const C = state(game), k = key(name), s = (C.shots ??= {})[k] ??= { n: null, r: null, dry: [] }; n = Math.floor(+n);
  if (game.combat?.safe && (!fromPose || (s.n !== null && n > s.n && n <= s.n + 500))) delete game.combat.safe[k];   // firing ends your spawn protection
  if (!Number.isFinite(n)) return s; if (fromHit && s.n >= SESSION_N && n > s.n + 500) return s;
  if (s.n === null || n < s.n - 1e6 || n > s.n + 500) { s.n = n; return s; }   // first contact (or a client restart): sync, take nothing
  const w = weaponById(id); if (!isFirearm(w) || game.combat?.d?.round?.phase === 'freeze') { s.n = Math.max(s.n, n); return s; }
  const keepMag = game.mode === 'arena' && !!game.arena?.practice?.mag;   // (v53 S2 review: Global Defensive practice, sv_infinite_ammo 1 — the magazine never empties, no reloading)
  let took = 0; while (s.n < n) { s.n++; const a = ammoOf(game, name, id); if (a[0] > 0) { if (!keepMag) { a[0]--; took++; } setAmmo(game, name, id, a); if (recording(game)) statOf(game, name).shots++; } else { s.dry.push(s.n); if (s.dry.length > 24) s.dry.shift(); } }
  // (v53 ZEUS, batch 4b) The Zeus x27's one charge, spent: it stays yours (CS2 recharges it) — the host stamps when it is
  // full again (zeusReady, the host's clock: combatTick refills it then; every page draws the on-gun meter from it) and
  // that it was fired this round (zeusFired: no refund). Only a round really taken stamps it — a dry click (the meter
  // not full) never restarts the 30 s. (Before: ITEM_FLAG_EXHAUSTIBLE, l.zeus = false — gone once fired.)
  if (w.kind === 'taser' && took > 0 && ammoOf(game, name, id)[0] <= 0) { const l = game.arena?.loadout?.[k]; if (l?.zeus) { l.zeusReady = now + (w.rechargeMs ?? 30000); l.zeusFired = true; if (game.arena) game.arena.dirty = true; } }
  return s;
}
// A reload numbered by the client (pose shot.r): moves rounds from the reserve to the magazine, once per number — a
// magazine fills it; a shotgun (shell by shell, CS2) takes one shell per number.
// v53 RELOAD — on the host's clock: a reload's start (pose shot.rs, numbered by the client when it presses R) is stamped
// when the host first sees it (takeReloadStart: s.rsAt, with the gun in hand s.rsW). Its completion counts for that gun
// only once CS2's mag-in moment has passed on the host's clock since then (weapons-data magInMinMs: the gun's earliest
// WPN_RELOAD_ADD_AMMO; a shotgun's k-th shell: its first shell's moment + (k − 1) loops), less RELOAD_SLACK_MS — start
// and completion travel the same ordered pose stream, so the gap the host sees is the client's own up to jitter. Too
// early: the number is taken (the client stays in step) and nothing moves; the client then takes the host's magazine
// at its next sync. A guest who switches right after the mag-in has the full magazine on both sides; one who switches
// before it never sends the completion. No start seen (older clients, bots, direct calls): no check, as before.
// (RELOAD final: RELOAD_SLACK_MS was 250. Poses go one at a time (multiplayer.js: the next waits for the last one's
// answer), so a network spike on the pose in flight when R is pressed holds the START back by up to the spike while the
// completion leaves on time: the host's gap is short by the spike, and a LAN sim refused a fair AK and Glock reload
// after a single 350 ms spike — the count snapped back. 600 ms takes a spike up to ~600 ms; a modified client could
// seat a magazine at most that much early. The pose's client clock (ct) would not help: it is the send time, not R's.)
export const RELOAD_SLACK_MS = 600;
export function takeReloadStart(game, name, rs, id, now = Date.now()) {
  const C = state(game), k = key(name), s = (C.shots ??= {})[k] ??= { n: null, r: null, dry: [] }; rs = Math.floor(+rs); if (!Number.isFinite(rs)) return false;
  if (s.rs == null || rs < s.rs || rs > s.rs + 50) { s.rs = rs; s.rsAt = null; return false; }   // (first contact or a new numbering: synced, nothing stamped)
  if (rs === s.rs) return false; s.rs = rs; s.rsAt = now; s.rsW = id; s.rsK = 0; return true; }
export function takeReload(game, name, r, id, now = null) {
  const C = state(game), k = key(name), s = (C.shots ??= {})[k] ??= { n: null, r: null, dry: [] }; r = Math.floor(+r);
  if (!Number.isFinite(r)) return false; if (s.r === null || r < s.r || r > s.r + 50) { s.r = r; return false; }
  if (r === s.r) return false; const steps = r - s.r; s.r = r; const w = weaponById(id); if (!isFirearm(w)) return false;
  if (now != null && s.rsAt != null && s.rsW === id) { const kk = (s.rsK || 0) + steps, need = w.shellMs ? magInMinMs(w) + (kk - 1) * w.shellMs : magInMinMs(w); s.rsK = kk;
    if (now - s.rsAt < need - RELOAD_SLACK_MS) { s.early = (s.early || 0) + 1; return false; } }   // (before CS2's mag-in on the host's clock: refused)
  const a = ammoOf(game, name, id); if (!w.shellMs) { const s2 = seatAmmo(w, a[0], a[1], reserveModeOf(game), !!game.arena?.practice?.ammo); if (!s2) return false; setAmmo(game, name, id, s2); return true; }   // (v53 RESERVE: a magazine — the model's rule, weapons-data seatAmmo)
  const move = Math.min(steps, w.mag - a[0], a[1]); if (move <= 0) return false; a[0] += move; if (!game.arena?.practice?.ammo) a[1] -= move; setAmmo(game, name, id, a); return true;   // shells, one per number (both models); practice: the reserve never runs down
}
// The pose stream (room.mjs): shots and reloads since the last pose. They are charged to the gun that fired (shot.w)
// and the one that reloaded (shot.rw) when the pose names them (a quick switch before the next pose no longer refunds
// an AWP round or charges an AK's to the pistol: SHOOT-13), else to the gun in hand. Returns true on change.
// (RELOAD final: charged in the client's order: the shots the magazine
// still covers, then a completion in the same pose, then the rest — a shotgun's shell and the click that cuts its reload
// share a pose (the shell seats and the click fires in one frame), and charging the click first made it a dry shot on
// the host: its pellets refused, the shell left in the host's tube.)
export function poseAmmo(game, name, shot, weapon, now = Date.now()) {
  if (game?.mode !== 'arena' || !shot || isDown(game, name)) return false; const own = ownedWeapons(game, name);
  const sw = own.includes(shot.w) ? shot.w : weapon, rw = own.includes(shot.rw) ? shot.rw : weapon; if (!own.includes(sw) && !own.includes(rw)) return false;
  const C = state(game), k = key(name), snap = () => JSON.stringify([C.ammo?.[k]?.[sw], C.ammo?.[k]?.[rw], C.shots?.[k]?.n, C.shots?.[k]?.r]), before = snap();
  if (Number.isInteger(shot.rs) && own.includes(weapon)) takeReloadStart(game, name, shot.rs, weapon, now);   // (v53 RELOAD: a reload begun, stamped on the host's clock)
  const rNow = Number.isInteger(shot.rs) ? now : null, s0 = C.shots?.[k], n = Math.floor(+shot.n), r = Math.floor(+shot.r);
  if (sw === rw && own.includes(sw) && s0 && s0.n !== null && s0.r !== null && n > s0.n && n <= s0.n + 500 && r > s0.r && r <= s0.r + 50) { const cover = s0.n + ammoOf(game, name, sw)[0]; if (n > cover) { takeShots(game, name, cover, sw, false, true, now); takeReload(game, name, shot.r, rw, rNow); } }
  if (own.includes(sw)) takeShots(game, name, shot.n, sw, false, true, now); if (own.includes(rw)) takeReload(game, name, shot.r, rw, rNow);
  return before !== snap();
}

// ── Weapon modes (1.9.2 ITEM 10: CS2's burst fire and detachable silencer, gd-weapon-modes.js) ──────────────────────────
// The host's word: game.combat.wm[player][gun] = 0 | 1 (only the four guns with modes; absent = the gun's default — the
// silencer on, no burst). It goes to everyone with the combat state (their pages draw and hear it) and in the pose
// (lan/room.mjs: shot.wm, set here from the host's state). A client asks for a mode in its pose (shot.wm: the mode of the
// gun in its hands); the host takes it when it sees it (takeMode) and stamps the switch on its own clock (host-only, the
// SWITCH map). A hit is judged in the host's mode (shotMode): a silencer gun fires in its new mode only once CS2's clip has
// reached WPN_SILENCER_ATTACH / _DETACH since the switch (switchMs, less MODE_SWITCH_SLACK_MS) — "Still attaching the
// silencer" before; a hit fired in the old mode just before the switch (overtaken by the pose) counts in the old mode for
// MODE_LATE_MS; a hit claiming a mode the host never saw asked for is the switch itself, stamped then. The mode stays with
// the gun: dropped, it lies with it (ground item wm) and comes back on a pickup; a buy brings the default (arena-logic).
export const weaponMode = (game, name, id) => modeOf(id) ? cleanMode(id, game?.combat?.wm?.[key(name)]?.[id]) : 0;
export function setWeaponMode(game, name, id, v) { if (!modeOf(id)) return false; const C = state(game), k = key(name), want = cleanMode(id, v), was = weaponMode(game, name, id);
  if (want === modeDefault(id)) { if (C.wm?.[k]) { delete C.wm[k][id]; if (!Object.keys(C.wm[k]).length) delete C.wm[k]; } } else ((C.wm ??= {})[k] ??= {})[id] = want; return want !== was; }
const SWITCH = new WeakMap(), switchesOf = c => { let s = SWITCH.get(c); if (!s) SWITCH.set(c, s = {}); return s; };
// A switch asked for (v: 0 | 1): taken and stamped when it changes the mode. Returns true on a change.
export function takeMode(game, name, id, v, now = Date.now()) { if (!modeOf(id) || (v !== 0 && v !== 1)) return false; const cur = weaponMode(game, name, id); if (v === cur) return false;
  const S = switchesOf(state(game)), k = key(name), sw = S[k], mine = !!sw && sw.id === id, ms = switchMs(id, cur);
  // (review) A switch the host broke off when the gun left the hand (poseMode: cut) that the shooter saw finish — the
  // two clocks a pose apart at the moment: back to its new mode with no second wait.
  if (mine && sw.cancelled && v === sw.to && sw.cut - sw.at >= switchMs(id, v) - MODE_SWITCH_SLACK_MS) { setWeaponMode(game, name, id, v); S[k] = { id, from: cur, to: v, at: -Infinity }; return true; }
  const undo = mine && !sw.cancelled && sw.to === cur && sw.from === v && (now - sw.at < ms || (sw.cut !== undefined && sw.cut - sw.at < ms + MODE_SWITCH_SLACK_MS));   // (a silencer switch broken off before its moment — weapons.js cancelSwitch: nothing changed, no wait; or the gun put away just before it, the shooter's clock behind the host's)
  setWeaponMode(game, name, id, v); S[k] = { id, from: cur, to: v, at: undo ? -Infinity : now }; return true; }
// The pose stream (lan/room.mjs): the mode of the gun in hand as the client asks; afterwards shot.wm is the host's (what
// everyone else sees). Returns true when the mode changed.
export function poseMode(game, name, shot, weapon, now = Date.now()) {
  if (!shot || typeof shot !== 'object') return false; const cut = cutSwitch(game, name, weapon, now); if (!modeOf(weapon) || game?.mode !== 'arena' || !ownedWeapons(game, name).includes(weapon)) { delete shot.wm; return cut; }
  const ch = !isDown(game, name, now) && takeMode(game, name, weapon, shot.wm, now); shot.wm = weaponMode(game, name, weapon); return ch || cut; }
// (review) Another weapon in hand while a silencer switch runs: the switch is broken off as the shooter's weapons.js does
// (cancelSwitch — "drawing another weapon before that moment cancels the switch"): the gun keeps its old mode. Before,
// the host kept the new one and the shooter took it back 2 s later (sync), so a quick swap took the silencer off in
// about 0.5 s of the 3.3 s clip. The moment is kept (cut) for a pose that shows the shooter saw the clip end first. Never
// once a hit in the new mode was taken (fired: the shooter's switch was over — its weapons.js fires no sooner).
function cutSwitch(game, name, weapon, now) { const S = switchesOf(state(game)), k = key(name), sw = S[k];
  if (!sw || sw.id === weapon || sw.cut !== undefined || sw.fired || !isSilencerGun(sw.id) || !(sw.at > -Infinity) || now - sw.at >= switchMs(sw.id, sw.to) + MODE_SWITCH_SLACK_MS) return false;
  sw.cut = now; if (now - sw.at >= switchMs(sw.id, sw.to) || weaponMode(game, name, sw.id) !== sw.to) return false;
  setWeaponMode(game, name, sw.id, sw.from); sw.cancelled = true; return true; }
// The mode a hit was fired in ({ alt }) or why it is refused ({ no }). claimed: the hit's sc flag.
export function shotMode(game, name, id, claimed, now = Date.now()) {
  const c = claimed ? 1 : 0; if (!modeOf(id)) return { alt: c }; const cur = weaponMode(game, name, id), S = switchesOf(state(game)), k = key(name), sw = S[k], mine = sw && sw.id === id;
  const busy = to => { const w = S[k]; return isSilencerGun(id) && !!w && w.id === id && w.to === to && now - w.at < switchMs(id, to) - MODE_SWITCH_SLACK_MS; };
  const no = to => (to ? 'Still attaching the silencer' : 'Still detaching the silencer');
  if (c === cur) { if (busy(cur)) return { no: no(cur) }; if (mine && sw.to === cur) sw.fired = true; return { alt: cur }; }   // (fired: a hit taken in the switch's new mode — the shooter's clip has reached its moment, so a weapon drawn after it breaks nothing off: cutSwitch)
  if (mine && !sw.cancelled && sw.from === c && now - sw.at < MODE_LATE_MS) return { alt: c };   // (fired before the switch the host has already taken)
  // (review) A silencer gun's hit never switches it: its switch is 3.3 s long and the pose asks for it at once, so the
  // host has it long before a shot in the new mode. A hit claiming the other mode is judged in the host's (a hit held up
  // past MODE_LATE_MS used to flip the host's mode back and stamp a new switch: the next hits refused for 2.7 s).
  if (isSilencerGun(id)) return busy(cur) ? { no: no(cur) } : { alt: cur };
  takeMode(game, name, id, c, now); return busy(c) ? { no: no(c) } : { alt: c }; }
// (review) The mode a gun has if it leaves the hand now (a drop, a death): a silencer switch still short of its moment
// (and with no hit taken in its new mode) never happened — the old mode, as cutSwitch / the shooter's cancelSwitch.
export function settledMode(game, name, id, now = Date.now()) { const cur = weaponMode(game, name, id), sw = switchesOf(state(game))[key(name)];
  return sw && sw.id === id && sw.to === cur && !sw.fired && !sw.cancelled && isSilencerGun(id) && now - sw.at < switchMs(id, cur) ? sw.from : cur; }
// The switch the host stamped last for this player (tests, the fire-rate gate).
export const lastSwitch = (game, name) => switchesOf(state(game))[key(name)] || null;

// 1.9.2 ITEM 23: a hit that hurt() refuses (deathmatch spawn protection, practice god mode, a body already down) wears no
// armor either — with deathmatch's free vest on every spawn, a protected spawn was losing armor to shots that did nothing.
const armorSafe = (game, tk, now) => { const C = game.combat; return (!C?.d && (C?.safe?.[tk] || 0) > now) || !!(game.mode === 'arena' && game.arena?.practice?.god?.[tk]) || !!(C?.down?.[tk] && C.down[tk].until > now); };
// ── Damage ──────────────────────────────────────────────────────────────────────────────────────────────────
// Damage one player (or bot) with a weapon hit: armor and the head-shot rule apply (weapons-data.js hitDamage).
export function applyHit(game, shooter, targetName, wpn, zone, dist, pellets = 1, now = Date.now(), base = null, how = null) {
  const C = state(game), tk = key(targetName), arm = C.armor?.[tk] || null, r = hitDamage(wpn, zone, dist, pellets, arm, base), helm = zone === 'head' && !!arm?.helmet && arm.kevlar > 0, kev = (arm?.kevlar || 0) > 0;
  if (arm && r.armor && !armorSafe(game, tk, now)) { arm.kevlar = Math.max(0, arm.kevlar - r.armor); if (!arm.kevlar) arm.helmet = false; }
  return hitMarks(game, hurt(game, shooter, targetName, wpn, r.hp, zone, now, r.headKill, how), shooter, helm, wpn, kev, tk, now);
}
// (v53 S3) Who hit (sk: the shooter's key) and whether the bullet met a helmet (hm: the victim wore one as it struck the
// head) on a hit's result — the shooter's headshot sound (gd-sounds.js hitEvents) — and so on its blood record (bleed:
// s, hm), from which the victim and the onlookers hear the right headshot (gd-hit-feedback.js). Additive fields only,
// Global Defensive only (other modes' hit results stay as in 52.0.5 — v53 integration, tests/gd-other-modes-untouched.mjs).
// (v53 HITS) Two more, as small: w — the attacker's weapon id (the victim's tagging: its weapons.vdata flinch, hitTag below) —
// and ar 1 when the bullet met body armour (kevlar > 0 before the hit, on the chest or stomach: CS2's
// Player.DamageBodyArmor / DeathBodyArmor events instead of the flesh ones — gd-sounds.js). An HE's hit makes no blood
// record: it stamps hx (victim key → the host's clock of their newest HE hit, ms — v53 HITS final: a count could be read
// as new by a page that just joined), so the victim's computer tags it with the HE's own flinch.
function hitMarks(game, out, shooter, helm, wpn = null, kev = false, tk = null, now = Date.now()) { if (game?.mode === 'arena' && out && out.dmg > 0) { out.sk = key(shooter); if (helm && out.zone === 'head') out.hm = 1;
    if (wpn?.id) out.w = String(wpn.id).slice(0, 16); if (kev && (out.zone === 'chest' || out.zone === 'stomach')) out.ar = 1;
    if ((wpn?.id === 'he' || wpn?.id === 'c4') && tk) { const hx = state(game).hx ??= {}, t = Math.round(Number.isFinite(+now) ? +now : Date.now()); hx[tk] = t > (hx[tk] || 0) ? t : (hx[tk] || 0) + 1;
      if (Array.isArray(wpn.hxr)) { const l = Math.hypot(wpn.hxr[0], wpn.hxr[1]); (state(game).hxr ??= {})[tk] = l > 1e-6 ? [Math.round(wpn.hxr[0] / l * 100) / 100, Math.round(wpn.hxr[1] / l * 100) / 100] : [0, 0]; }   /* (v53 FEEDBACK final: a blast right on you → [0, 0], never the last HE's side under a new stamp — the victim lights all four) */ } } return out; }   // (two HEs in one ms: still a new stamp) (v53 FEEDBACK: hxr — victim key → the level direction blast → victim, 2 decimals, beside the stamp: the victim's CS2 damage indicator, gd-hit-feedback.js; arena-nades.js puts it on the HE's weapon record)
// Take `dmg` HP (grenades and fire pass their own damage); knocks out at 0 with a kill-feed line; assists for
// anyone else who did 41+ damage to the victim in this life (CS2).
// `how`: CS2 kill-feed marks { wallbang, smoke, noscope, air, blind, far (metres) }.
export function hurt(game, shooter, targetName, wpn, dmg, zone = 'chest', now = Date.now(), headKill = false, how = null) {
  const body = shooter; { const cs = game.combat?.d?.ctl?.[key(shooter)]; if (cs && key(targetName) !== key(shooter)) shooter = cs.n; }   // (bot takeover, b5: what you do in a bot is the BOT's — kills, damage, assists, money, the feed's name: arena-defuse.js creditKey; body: who fired, for the death cam)
  if (!game.combat?.d && (game.combat?.safe?.[key(targetName)] || 0) > now) return { message: 'Spawn protection', dmg: 0, hp: hpOf(game, targetName), safe: true };   // deathmatch: just (re)spawned
  if (game.mode === 'arena' && game.arena?.practice?.god?.[key(targetName)]) return { message: 'God mode', dmg: 0, hp: hpOf(game, targetName), safe: true };   // (v53 S2: Global Defensive practice, the console's god)
  if (game.combat?.d && !headKill) dmg = defuseDamage(game, shooter, targetName, wpn, dmg);   // friendly fire: reduced, not off
  else if (game.combat?.d && headKill && friendly(game, shooter, targetName)) dmg = Math.round(defuseDamage(game, shooter, targetName, wpn, damageCap(wpn)));   // a team mate's head shot is not an instant kill
  const c = state(game), me = key(shooter), tk = key(targetName); if (isDown(game, targetName, now) || dmg <= 0 || (c.d?.ctl && ctlBy(c.d, tk))) return { message: 'Already down', dmg: 0, hp: hpOf(game, targetName) };   // (bot takeover: a controlled bot's body is its controller — arena-defuse.js)
  const before = hpOf(game, targetName), hp = Math.max(0, before - dmg); c.hp[tk] = hp; const nm = c.names ??= {}; nm[me] = String(shooter).slice(0, 40); nm[tk] = String(targetName).slice(0, 40);
  const world = wpn?.id === 'c4';   // (b9: the bomb is the world — no attacker: no kill, money, damage tally or stats for anyone; the feed's C4 icon and the victim only: world 1 on its row, by stays 'C4' — never a player's key)
  if (me !== tk && !world) { const d = ((c.dmg ??= {})[tk] ??= {}); d[me] = (d[me] || 0) + Math.min(before, dmg); }
  const shown = Math.min(before, dmg);
  if (game.mode === 'arena' && !c.d && me !== tk && !world) lifeHit(c, me, tk, shown);   // (v53 DEATH: deathmatch's damage between two players this life — deathReport)
  if (c.d && me !== tk) defuseHurt(game, shooter, targetName, shown, wpn, hp <= 0, zone === 'head' && isFirearm(wpn));   // (the round's damage report and head shots: arena-defuse.js)
  if (me !== tk && !world && recording(game) && !friendly(game, shooter, targetName)) { const st = statOf(game, shooter), util = wpn.id === 'he' || wpn.id === 'molotov' || wpn.id === 'incendiary'; st.dmg += shown; if (util) st.util += shown; else if (isFirearm(wpn)) { st.hits++; if (zone === 'head') st.hsHits++; } if (hp <= 0 && zone === 'head' && isFirearm(wpn)) st.hsKills++; }
  if (hp > 0) return { message: 'Hit ' + targetName + ' · −' + shown + ' HP', dmg: shown, hp, zone, head: zone === 'head' };
  c.down[tk] = { until: now + respawnMs(game), by: body, cr: shooter, weapon: wpn.name, wid: wpn.id, ...(how?.wm === 0 ? { wm: 0 } : {}), head: zone === 'head', at: now };
  const sb = c.d?.ctl?.[me]?.n, vb = c.d?.ctl?.[tk]?.n;   // (bot takeover: the bots a killer / victim controls — the feed's '<player> (BOT <name>)'; read before the death ends it)
  deathReport(game, c, me, tk, wpn);   // (v53 DEATH: dg / dt on the down record; o: the gun's owner)
  const teamKill = c.d && c.d.teams[me] && c.d.teams[me] === c.d.teams[tk];
  if (me !== tk && !teamKill && !world) { c.kills[me] = (c.kills[me] || 0) + 1; const sk = game.arena && skinOwner(game.arena, me, wpn.id) === me && game.arena.skins?.[me]?.[skinKeyOf(wpn.id)]; if (sk?.st) { sk.kills = (sk.kills | 0) + 1; touchSkin(game.arena, me, skinKeyOf(wpn.id)); } }   /* (StatTrak™: the weapon counts its own kills — only in its owner's hands, CS2's "does not belong to you"; the room sends the new count) */ { const dk = c.d?.ctl?.[tk]?.b || tk; c.deaths[dk] = (c.deaths[dk] || 0) + 1; }   /* (a controlled body's death is the bot's: arena-defuse.js takeover) */ if (c.d) defuseKill(game, shooter, targetName, wpn, zone === 'head', how);   /* (head / how: the round's kill kinds, r.kc — CS2's kill cards and the team counter's skulls) */
  let assist = null; if (!world) for (const [a, n] of Object.entries(c.dmg?.[tk] || {})) if (a !== me && a !== tk && n >= 41 && !(c.d && c.d.teams[a] === c.d.teams[tk])) { (c.assists ??= {})[a] = (c.assists[a] || 0) + 1; if (c.d) defuseAssist(game, a); assist = c.names?.[a] || a; }
  if (c.dmg) delete c.dmg[tk];
  c.feed.unshift({ at: now, by: shooter, ...(world ? { world: 1 } : {}), target: targetName, weapon: wpn.name, wid: wpn.id, ...(how?.wm === 0 ? { wm: 0 } : {}), head: zone === 'head', assist, ...(how ? { how } : {}), ...(sb ? { bb: sb } : {}), ...(vb ? { tb: vb } : {}) }); c.feed.length = Math.min(c.feed.length, 6);
  return { message: 'Killed ' + targetName + (zone === 'head' ? ' · head shot' : ''), dmg: shown, hp: 0, down: true, zone, head: zone === 'head' };
}
// (b9) A hurt from the world — the planted C4's blast (gd-c4-blast-host.js): `dmg` after armour, the victim's CS2 damage
// indicator stamped as an HE's (combat.hx / hxr: wpn.hxr, the level direction bomb → victim) and the body-armour hit
// sound when kev. The attacker WORLD_BY ('#C4': '#' is a character no player or bot name can hold — play-rules cleanName —
// so a player called "C4" is never taken for the bomb: no self-hit, friendly-fire or takeover rule on its key) is no
// player: hurt() credits nothing to it (wpn.id 'c4'); the feed row hides it (world 1).
export const WORLD_BY = '#C4';
export function worldHurt(game, targetName, wpn, dmg, now = Date.now(), kev = false) { return hitMarks(game, hurt(game, WORLD_BY, targetName, wpn, dmg, 'chest', now), WORLD_BY, false, wpn, kev, key(targetName), now); }
// (v53 DEATH) The death panel's "Damage given / taken" (CS2's DeathPanel_DamageGiven / _DamageTaken): between the victim
// and the one who killed them — this round in Defuse (the round's report: arena-defuse.js pairDamage), this life in
// deathmatch (counted here, host-side: LIFE, never sent) — as [damage, hits] on the down record: dg (the victim's to the
// killer), dt (the killer's to the victim). Global Defensive only; two small arrays once per death.
const LIFE = new WeakMap();
function lifeHit(c, me, tk, dmg) { let m = LIFE.get(c); if (!m) LIFE.set(c, m = {}); const p = ((m[me] ??= {})[tk] ??= [0, 0]); p[0] += dmg; p[1]++; }
function deathReport(game, c, me, tk, wpn) { const dn = c.down[tk]; if (!dn || game.mode !== 'arena' || me === tk) return; let g, t;
  { const o = game.arena && wpn ? skinOwner(game.arena, me, wpn.id) : null; if (o && o !== me) dn.o = o; }   // (v53 DEATH r2: a gun the killer picked up — its owner's key, for CS2's "your own" / "<name>'s" line: gd-death-panel.js)
  if (c.d) { g = pairDamage(game, tk, me); t = pairDamage(game, me, tk); } else { const m = LIFE.get(c) || {}; g = m[tk]?.[me] || [0, 0]; t = m[me]?.[tk] || [0, 0]; delete m[tk]; for (const k in m) if (m[k]) delete m[k][tk]; }
  dn.dg = [Math.round(g[0]), g[1] | 0]; dn.dt = [Math.round(t[0]), t[1] | 0]; }
const friendly = (game, a, b) => { const t = game.combat?.d?.teams; return !!t && key(a) !== key(b) && !!t[key(a)] && t[key(a)] === t[key(b)]; };
const damageCap = wpn => Math.round((wpn.dmg || 30) * 4);
// A Global Defensive body's feet (game units): the eye (pose.y) less its height over the feet as the pose told it (ey,
// from the client's true feet fy: lan/room.mjs; a pose rewound for a hit, lag-comp.js, keeps its own y), else less
// CS2's eye — 64 HU standing, 46 crouched (bots, which send no feet, never crouch).
const DUCK_EYE = 46.045 * 2.54 / 16.5;   // (arena-move.js EYE_GD.duck: 46.045 HU — v53 HITS, as the GUNS package's eye)
export const poseFeet = q => Math.max(0, (q.y ?? EYE) - (Number.isFinite(q.ey) ? q.ey : q.crouched ? DUCK_EYE : EYE));

// Line of fire: shooter's eye to the target point is clear of the map's walls and crates (3D). Lenient: refused only
// when the head, chest and the zone hit are all hidden (positions are a few frames old on the host).
const ZONE_Y = { head: 10.2, chest: 7.9, stomach: 5.8, legs: 2.7 };   // (the middle of each zone: weapons-data.js zoneAt)
// Blood (gd-blood.js): each bullet or knife hit the host applies leaves a small record on the combat state, combat.bl —
// the last BLEED_MS of hits, 12 at most: { i (rising: max(last + 1, host ms)), at (host ms), v (the victim's key), z
// (zone), d (damage taken), k (1: it killed), kn (1: a knife), p (where it met the body, units, 2 decimals), r (its
// direction, 3 decimals), s (the shooter's key), hm (1: a helmet), w (the attacker's weapon id), ar (1: body armour met —
// v53 HITS) }. Every computer draws the same blood from it (seeded by i); clients only draw. A page
// without gd-blood.js ignores the field (gd-52 unchanged: nothing it sends or checks moved).
export const BLEED_MS = 1500;
// (v53 HITS, mv-tagging-per-weapon) Tagging — being hit slows you (arena-move.js tag: velMod, back by 0.4 a second — CS:GO's,
// not in CS2's files). How much: the ATTACKER'S weapon's weapons.vdata m_flFlinchVelocityModifierLarge / Small
// (weapons-data.js flinch; the knife .3 / .3, weapon_hegrenade .3 / .1). The rule is CS:GO's, UNVERIFIED for CS2 (its code
// is not in the install): the first hit while velMod ≈ 1 takes you to Large; a hit while still slowed to
// min(velMod, velMod × Small). A 0 (every SMG's vdata: Large and Small 0.0) is not explained by the files: read as
// "no value", our TAG_FALLBACK .5 (labelled, until a CS2 clip says otherwise).
export const FLINCH_HE = [.3, .1], FLINCH_KNIFE = [.3, .3], TAG_FALLBACK = .5;   // (weapon_hegrenade, weapon_knife: weapons.vdata)
export function flinchTag(cur, fl) { const v = Number.isFinite(cur) ? cur : 1, L = fl?.[0], S = fl?.[1];
  if (!(L > 0)) return Math.min(v, TAG_FALLBACK);
  return v >= .999 ? Math.min(v, L) : Math.min(v, v * (S > 0 ? S : L)); }
// Your newest hit (lab.js onHurt, once per HP drop): its blood record (combat.bl, v your key, newer than seen.i) → the
// attacker's gun's flinch; and an HE stamp on hx newer than seen.hx → the HE's too (both in one drop: both, in turn);
// neither: null (fall damage, the bomb, fire: the caller's own rule). now (the host's clock, ms): a record or stamp older
// than HIT_FRESH ms is no news — a page that just joined never takes an old one (v53 HITS final; seen.hx is kept up to
// date on every call, so an HE read with a bullet is not read again later). seen: the caller's small memory (i, hx).
// Nothing allocated.
export const HIT_FRESH = 1500;
// 1.9.2 ITEM 23: CS2 slows you sv_predictable_damage_tag_ticks (2) ticks after the damage, not at once (Valve's 8/14/2024
// release notes: "slightly delayed tagging effects to reduce cases where players appeared to teleport"; default 2 in
// the build's convars.txt [WEB-depot]): 2 ticks of CS2's 64 = 31.25 ms after the host's hit (seen.at, set below).
// tagWait(seen, now): the seconds still to wait (0 when the news came late enough already).
export const TAG_DELAY_TICKS = 2, TAG_DELAY_MS = TAG_DELAY_TICKS * 1000 / 64;
export const tagWait = (seen, now) => { const at = +seen?.at; return Number.isFinite(at) && Number.isFinite(now) ? Math.max(0, Math.min(TAG_DELAY_MS, at + TAG_DELAY_MS - now)) / 1000 : 0; };
export function hitTag(game, me, cur, seen, now = NaN) { const C = game?.combat, k = key(me), L = C?.bl, fresh = t => !Number.isFinite(now) || !(now - t > HIT_FRESH); let rec = null, v = cur, any = false; seen.at = NaN;   /* (seen.at: the newest hit read this call — tagWait) */
  if (L) for (let j = L.length - 1; j >= 0; j--) { const r = L[j]; if (r && r.v === k && !(+r.i <= (seen.i ?? -Infinity))) { rec = r; break; } }
  if (rec) { seen.i = +rec.i; if (fresh(+rec.at)) { seen.at = +rec.at; const w = weaponById(rec.w); v = flinchTag(v, rec.w === 'he' ? FLINCH_HE : w?.kind === 'knife' ? FLINCH_KNIFE : w?.flinch); any = true; } }
  const hx = +(C?.hx?.[k]) || 0; if (hx > (seen.hx ?? 0)) { seen.hx = hx; if (fresh(hx)) { seen.at = any ? Math.max(seen.at, hx) : hx; v = flinchTag(v, FLINCH_HE); any = true; } }
  return any ? v : null; }
const r2 = v => Math.round(v * 100) / 100, r3 = v => Math.round(v * 1000) / 1000;
export function bleed(game, victim, res, px, py, pz, dx, dy, dz, now = Date.now(), knife = false) {
  if (!res || typeof res !== 'object' || !(res.dmg > 0) || !combatOn(game) || ![px, py, pz, dx, dy, dz].every(Number.isFinite)) return null;
  const c = state(game), L = c.bl ??= [], len = Math.hypot(dx, dy, dz); if (!(len > 1e-6)) return null;
  while (L.length && (now - L[0].at > BLEED_MS || L.length >= 12)) L.shift();
  const rec = { i: c.blI = Math.max((c.blI || 0) + 1, now), at: now, v: key(victim), z: res.zone || 'chest', d: Math.round(res.dmg), p: [r2(px), r2(py), r2(pz)], r: [r3(dx / len), r3(dy / len), r3(dz / len)] };
  if (res.down) { rec.k = 1; const dn = game.mode === 'arena' ? c.down?.[rec.v] : null; if (dn && Math.abs((dn.at || 0) - now) < 5) { dn.rg = [rec.p[0], rec.p[1], rec.p[2], rec.r[0], rec.r[1], rec.r[2]]; if (rec.z !== 'chest') dn.z = rec.z; } }   // (v53 DEATH: the killing hit's point and direction on the down record — every computer's ragdoll pushed the same way, gd-ragdoll.js)
  if (knife) rec.kn = 1; if (res.hm) rec.hm = 1; if (typeof res.sk === 'string') rec.s = res.sk; if (typeof res.w === 'string') rec.w = res.w; if (res.ar) rec.ar = 1; L.push(rec); return rec;   // (hm, s: v53 S3 — hitMarks; w, ar: v53 HITS)
}
// From a shooter's eye to a body (its pose: x, z, feet — poseFeet — or fy, crouched / cr) at the hit's zone: the point on
// the body's near side, along that line (bots' shots, knives, hits without a shot record).
export function bleedFrom(game, victim, res, ex, ey, ez, to, now = Date.now(), knife = false) {
  if (!res || typeof res !== 'object' || !(res.dmg > 0) || !to) return null;
  const cr = !!(to.crouched ?? to.cr), feet = Number.isFinite(to.fy) ? to.fy : poseFeet(to), ty = feet + (ZONE_Y[res.zone] ?? ZONE_Y.chest) * (cr ? CROUCH_H : 1);
  let dx = to.x - ex, dy = ty - ey, dz = to.z - ez; const L = Math.hypot(dx, dy, dz) || 1, h = Math.hypot(dx, dz) || 1; dx /= L; dy /= L; dz /= L;
  const back = BODY_R * Math.min(1, h / L * 1.2);   // (the body's near side, along the line)
  return bleed(game, victim, res, to.x - dx * back, ty - dy * back, to.z - dz * back, dx, dy, dz, now, knife);
}
// (Kept per map object, not its name: a map file loaded for a map in play replaces the built-in one of the same name.)
let boxCache = { map: null, boxes: [] };
const boxesOf = game => { const m = game.arena?.map, M = m ? ARENA_MAPS[m] : null; if (!M) return []; if (boxCache.map !== M) boxCache = { map: M, boxes: mapBoxes(M, ARENA.cx, ARENA.cz) }; return boxCache.boxes; };
// Returns the damage multiplier: 1 in the open, less through crates / thin walls (wallbang, `pen` = the gun's
// penetration budget), 0 when blocked. The best of the zone hit, the head and the chest — each on the body's axis and at
// its two edges as the shooter sees it (EDGE of the capsule's radius either side: the client hits the whole capsule,
// weapons.js rayCapsule, so a shoulder past a corner is a hit the host must see too).
const LOF = new BulletPath(), EDGE = .8;
export function lineOfFire(game, from, to, zone = 'chest', pen = 0, dmg = 0) {   // (dmg: the gun's damage — CS2's wallbang loss is in hit points, v53)
  const boxes = boxesOf(game); if (!boxes.length || !from || !to) return 1; const feet = poseFeet(to), ey = from.y ?? EYE;
  const hx = to.x - from.x, hz = to.z - from.z, hl = Math.hypot(hx, hz) || 1e-6, px = -hz / hl * BODY_R * EDGE, pz = hx / hl * BODY_R * EDGE;
  let best = 0; for (const z of [zone, 'head', 'chest']) for (let s = 0; s < 3; s++) { const tx = to.x + (s === 1 ? px : s === 2 ? -px : 0), tz = to.z + (s === 1 ? pz : s === 2 ? -pz : 0), ty = feet + (ZONE_Y[z] ?? 7) * (to.crouched ? CROUCH_H : 1), dx = tx - from.x, dy = ty - ey, dz = tz - from.z, L = Math.hypot(dx, dy, dz) || 1e-6;
    const f = pen > 0 ? bulletPath(boxes, from.x, ey, from.z, dx / L, dy / L, dz / L, L + .01, pen, LOF, false, dmg).factor(L) : segmentClear(boxes, from.x, ey, from.z, tx, ty, tz) ? 1 : 0; if (f > best) best = f; if (best >= 1) return best; }
  return best;
}
// Knife: in front of the attacker (within ~70°; up close, anywhere ahead — the hull is wide), within reach (CS2's
// 64 / 48 units, its hull, the bodies); `back` when the attacker stands behind the target — the line from attacker to
// target within 61.6° of the way the target faces (CS: dot > 0.475).
export function knifeCheck(from, to, attack) {
  const K = KNIFE[attack] || KNIFE.light, dx = to.x - from.x, dz = to.z - from.z, d = Math.hypot(dx, dz) || 1e-6;
  const fx = -Math.sin(from.yaw || 0), fz = -Math.cos(from.yaw || 0), facing = (dx * fx + dz * fz) / d;
  const tx = -Math.sin(to.yaw || 0), tz = -Math.cos(to.yaw || 0), back = (dx * tx + dz * tz) / d > KNIFE.backDot;
  return { reach: d <= K.range + KNIFE.hull + BODY_REACH, facing: facing > (d < 6 ? 0 : .34), back, dist: d };
}
const BODY_REACH = 3.5;   // capsule radius + position lag on the host

export function combatApply(game, a, name, players = [], actor = null, now = Date.now()) {
  if (!combatOn(game)) throw Error('Guns are only in Global Defensive');
  const r = game.combat?.d?.round; if (r && (r.phase === 'freeze' || r.phase === 'over' && game.combat.d.matchOver)) throw Error('The round hasn’t started');   // defuse freeze time
  if (game.arena?.lobby && !game.arena.lobby.started) throw Error('Warmup · the match has not started');
  if (game.combat?.d?.paused) throw Error('The match is paused');
  const c = state(game), me = key(name);
  // (b12 knife) A knife swing that met the world or an object (gd-knife-fx.js): the swinger alive, the knife out, the point
  // in reach of the pose's eye, no faster than the slash — then a small record (combat.kf) every computer draws and hears.
  if (a?.type === 'knifefx') { if (isDown(game, name, now)) throw Error('You are knocked out'); const from = players.find(p => p.id === actor)?.pose, w = weaponById(from?.weapon);
    if (from && (!w || w.kind !== 'knife')) throw Error('No knife out'); const lk = me + ':kfx';
    if (now - (c.last[lk] || 0) < KNIFE.light.rateMs * .6) throw Error('Too fast'); const rec = checkKnifeFx(a, from || null); c.last[lk] = now; return pushKnifeFx(c, rec, me, now) && 'Hit'; }
  if (a?.type !== 'hit') throw Error('Unknown combat action');
  const wpn = weaponById(a.weapon); if (!wpn || !ownedWeapons(game, name).includes(wpn.id)) throw Error('You do not own that weapon');
  if (isDown(game, name, now)) throw Error('You are knocked out');
  { const no = bombActRefusal(game.combat?.d?.round, name, now, 'shoot'); if (no) throw Error(no); }   // (b13 plantdefuse: CS2 — no shot, slash or Zeus while defusing)
  const target = players.find(p => p.id === a.target), tk = key(target?.name);
  if (!target || target.id === actor || tk === me) throw Error('No target');
  if (isDown(game, target.name, now)) return 'Already down';
  const from = players.find(p => p.id === actor)?.pose, to = target.pose;
  if (wpn.kind === 'knife') {
    const attack = a.attack === 'heavy' ? 'heavy' : 'light', K = KNIFE[attack], lk = me + ':' + attack;
    if (now - (c.last[lk] || 0) < K.rateMs * .6) throw Error('Too fast');
    const chk = from && to ? knifeCheck(from, to, attack) : { reach: true, facing: true, back: false, dist: 0 };
    if (!chk.reach) throw Error('Out of reach'); if (!chk.facing) throw Error('Not facing the target');
    if (from && to && !lineOfFire(game, from, to, 'chest', 0)) throw Error('Blocked by a wall');
    // A slash right after another attack is the weaker follow-up (CS2): the attacker says so (it knows its misses too),
    // or the host sees it from its own hits — within chainMs of the last attack's end.
    const prev = c.last[me + ':knife'] || 0, chain = attack === 'light' && (a.chain === true || (prev > 0 && now < prev + (c.last[me + ':knifeMs'] || 0) + KNIFE.chainMs));
    c.last[lk] = now; c.last[me + ':knife'] = now; c.last[me + ':knifeMs'] = K.rateMs; const base = chk.back ? K.back : chain ? K.chain : K.front;
    const out = applyHit(game, name, target.name, wpn, a.zone === 'head' ? 'head' : 'chest', 0, 1, now, base);
    if (from && to) { const br = bleedFrom(game, target.name, out, from.x, from.y ?? EYE, from.z, to, now, true); if (br && attack === 'heavy') br.ka = 1; }   // (b12 knife: ka — a stab: onlookers hear CS2's Weapon_Knife.Stab, a slash Weapon_Knife.Hit — gd-knife-fx-view.js)
    return out;
  }
  if (!isFirearm(wpn)) throw Error('Not a gun');
  // (1.9.2 ITEM 10) A gun with modes fires in the host's mode — never the client's word alone: the hit's sc becomes it.
  if (modeOf(wpn.id)) { const m = a.sc === undefined || a.sc === null ? { alt: weaponMode(game, name, wpn.id) } : shotMode(game, name, wpn.id, a.sc, now); if (m.no) throw Error(m.no); a.sc = m.alt; }   // (no sc at all — an older caller: the host's mode, never a switch)
  // Once per shot and body: the same shot number on the same target again (a resent, replayed or duplicated request)
  // never adds damage (SHOOT-12; the room refuses it before this too). A number far past the last one of a numbering
  // session (game clients number from 1e6 up, weapons.js) is no resync here (a forged jump would skip the ammo): refused.
  // (Poses still resync — a reloaded page starts a new numbering — so this is defence in depth, not a lock.)
  const shotN = Math.floor(+a.n), sd = sideOf(c), hk = shotN + ':' + tk;
  if (Number.isFinite(shotN)) { if ((sd.seen[me] ||= []).includes(hk)) throw Error('Already counted'); const s0 = c.shots?.[me]; if (s0 && s0.n >= SESSION_N && shotN > s0.n + 500) throw Error('Unknown shot');
    // The round for this shot: take any shots not yet counted (the hit may arrive before the pose that numbers it).
    const s = takeShots(game, name, shotN, wpn.id, true, false, now); if (s.dry.includes(shotN)) throw Error('Out of ammo'); }
  // Fire rate (SHOOT-02): by shot numbers on the shooter's own clock (ft: when its trigger fired), never the arrival
  // times — a LAN that bunches two requests together no longer throws a real hit away. n shots apart must be at least
  // n cycles apart (less 20 % and 25 ms for the clock's grain). The same number (a second body) is the same shot.
  // A hit with no number (older callers): the arrival-time gate as before. The last shot only counts from the same
  // numbering session on the same clock: a reloaded page or a rejoin starts a new random numbering and a fresh page
  // clock (weapons.js) — measured against the old one, every hit was 'Too fast' (or never gated) for the rest of the match.
  const ft = Number.isFinite(+a.ft) && a.ft !== null ? +a.ft : null, p0 = sd.last[me], prev = p0 && Math.abs(shotN - p0.n) <= 500 && !(ft !== null && p0.ft !== null && ft < p0.ft - 5000) ? p0 : null;
  if (Number.isFinite(shotN)) { if (prev && prev.wid === wpn.id && shotN > prev.n) { const gap = ft !== null && prev.ft !== null ? ft - prev.ft : now - prev.at, need = (wpn.revolver ? (shotN - prev.n) * r8Cycle(wpn, !!a.sc) : modeSpan(game, name, wpn, shotN - prev.n, !!a.sc, prev.at)) * (ft !== null && prev.ft !== null ? .8 : .5) - 25;   /* (1.9.2 ITEM 10: a burst's rounds 50 / 75 ms apart — modeSpan) */   /* (v53 GUNS8: the R8 — r8Cycle below) */ if (gap < need) throw Error('Too fast for the ' + wpn.name); }
    // (1.9.2 ITEM 10) A burst gun: also against its last few rounds — 3 rounds 50 ms apart, then the next only after the burst's cycle.
    if (modeOf(wpn.id) && ft !== null) for (const q of sd.hist?.[me] || []) if (q !== prev && q.wid === wpn.id && q.ft !== null && shotN > q.n && shotN - q.n <= 500 && !(ft < q.ft - 5000)) { if (ft - q.ft < modeSpan(game, name, wpn, shotN - q.n, !!a.sc, q.at) * .8 - 25) throw Error('Too fast for the ' + wpn.name); } }
  else { const lk = me + ':' + wpn.id; if (now - (c.last[lk] || 0) < wpn.rateMs * .6) throw Error('Too fast for the ' + wpn.name); c.last[lk] = now; }
  // Range: a shot with its record, CS2's m_flRange (reach: 8192 HU for rifles); a hit without one keeps the old rules.
  const reach = Array.isArray(a.eye) ? wpn.reach ?? wpn.range : wpn.range;
  if (from && to && Math.hypot(from.x - to.x, from.z - to.z) > reach * 1.15 + 4) throw Error('Out of range');
  // The shot itself (SHOOT-07): with its record (eye, raw look, aim punch, inaccuracy) the host traces the very bullets
  // the shooter fired — the same seeded spread — against the target where the shooter saw it (lag-comp.js), through the
  // walls (bulletPath: the wallbang factor along the real line), each pellet in its own hit group: the client's zone and
  // pellet count are only hints. Without a record (older callers, tests): the centre-line check and the zone claimed.
  let res, dist, through = 1, wound = null;
  if (Array.isArray(a.eye) && Array.isArray(a.look)) {
    const T = traceShot(game, wpn, a, shotN, from, to, target.name, now); dist = T.dist; if (T.at) wound = T;
    res = pelletDamage(wpn, T.hits, dist, armorOf(game, target.name)); through = T.factor;
  } else {
    const zone = HIT_GROUPS[a.zone] ? a.zone : a.head ? 'head' : 'chest';
    through = from && to ? lineOfFire(game, from, to, zone, wpn.pen || 0, wpn.dmg) : 1; if (!through) throw Error('Blocked by a wall');
    dist = from && to ? Math.hypot(from.x - to.x, from.y - to.y, from.z - to.z) : 0;
    // Shotgun pellets each in their own group (SHOOT-04: one head pellet no longer makes every pellet a head shot).
    const zs = wpn.pellets && a.zones && typeof a.zones === 'object' ? a.zones : { [zone]: wpn.pellets ? Math.floor(Number(a.pellets) || 1) : 1 }, hits = [];
    for (const z of ['head', 'chest', 'stomach', 'legs']) for (let i = Math.max(0, Math.floor(+zs[z] || 0)); i > 0 && hits.length < (wpn.pellets || 1); i--) hits.push({ zone: z, f: through });
    if (!hits.length) hits.push({ zone, f: through }); res = pelletDamage(wpn, hits, dist, armorOf(game, target.name));
  }
  if (Number.isFinite(shotN)) { const seen = sd.seen[me]; seen.push(hk); if (seen.length > 96) seen.shift(); if (!prev || shotN > prev.n) { sd.last[me] = { n: shotN, ft, at: now, wid: wpn.id }; if (modeOf(wpn.id)) { const H = (sd.hist ??= {})[me] ??= []; H.push(sd.last[me]); if (H.length > 4) H.shift(); } } }   // (hist: 1.9.2 ITEM 10 — a burst gun's last rounds, for the burst's cadence)
  // Damage is computed here from the real distance and what the bullet went through, never trusted from the shooter.
  // Kill-feed marks: wallbang and through smoke are the host's own findings; no-scope, airborne and blind come from the shooter.
  const eyeA = from ? (from.y ?? 9.7) : 0, eyeB = to ? (to.y ?? 9.7) - 1.5 : 0, how = { wallbang: through < 1, smoke: !!(from && to && smokeBlocks(game, from.x, eyeA, from.z, to.x, eyeB, to.z, now)), noscope: !!a.noscope && !!wpn.zoom, air: !!a.air, blind: !!a.blind, far: Math.round(dist * .165) }; if (isSilencerGun(wpn.id) && a.sc === 0) how.wm = 0;   /* (1.9.2 stage 2 gap fix: a USP-S / M4A1-S hit with the silencer off — the feed shows CS2's _off icon, as its player_death weapon usp_silencer_off) */
  const arm = c.armor?.[tk], helm = !!arm?.helmet && arm.kevlar > 0, kev0 = (arm?.kevlar || 0) > 0; if (arm && res.armor && !armorSafe(game, tk, now)) { arm.kevlar = Math.max(0, arm.kevlar - res.armor); if (!arm.kevlar) arm.helmet = false; }
  const out = hitMarks(game, hurt(game, name, target.name, wpn, res.hp, res.zone, now, false, how), name, helm, wpn, kev0, tk, now);
  if (wound) bleed(game, target.name, out, wound.at[0], wound.at[1], wound.at[2], wound.dir[0], wound.dir[1], wound.dir[2], now);
  else if (from && to) bleedFrom(game, target.name, out, from.x, from.y ?? EYE, from.z, to, now);
  return out;
}
// Host-side records per combat state (never sent to anyone): the shot numbers and bodies already counted, and each
// shooter's newest shot (number, trigger clock, arrival, gun) for the fire-rate gate.
const SIDE = new WeakMap(), sideOf = c => { let s = SIDE.get(c); if (!s) SIDE.set(c, s = { seen: {}, last: {} }); return s; };
// How far a shot's record may stray from the shooter's pose at its moment (lag-comp.js: poses 33 ms apart at best, ~100
// on a slow LAN, interpolated): the eye (units: a run at full speed covers ~4 in 100 ms), the look's yaw (rad: a flick
// turns 20+ rad/s, and the pose's yaw also carries the camera's view punch — this only stops a shot sent sideways or
// back), the target's body (pad, units: where the shooter drew it against where the host has it then). Our tolerances.
// A hit usually beats its own moment's pose to the host (sent at the trigger; poses go at 30 Hz, later on Wi-Fi or a slow
// laptop): for the time past the newest pose (lead, ms, credited up to `lead`) the eye may have moved `run` units/ms
// (~390 HU/s: CS2's 250 run plus air gain), and the look is not judged at all until a pose at or after the moment has
// arrived (as the speed floor: a flick-and-fire — turn onto someone and click at once — was refused as 'Not where you
// looked' whenever the hit beat the pose that showed the turn); between two poses it is judged against either one's
// facing (a flick between them faces anywhere along the turn). Approximations, ours.
export const SHOT_TOL = { eye: 4, look: 1.2, pad: .35, run: .06, lead: 200 };
export const STEP_EASE = 3;   // (1.9.4 AGENTS: game units — the most lab.js's view easing puts the shot's eye off the pose's eye: a step, MOVE.step = 18 HU = 2.77, or a teleport's ±3. Round 8: only as much as the shooter's own recent step left — lag-comp.js ease, from.ease — not a flat 3 off every shot)
// The biggest aim punch a gun's spray reaches (°: weapons-data punchBound — CS2's recoil at 0.75 of the cycle, both
// modes, × 1.2), plus the flinch's.
const punchMax = w => punchBound(w);
// The least inaccuracy the host is sure of: the gun's lower floor (standing or crouched: the pose's crouch may lag), and —
// only when its poses show it clearly — running (over 85 % of the gun's speed) or a fast rise / fall (over 300 HU/s,
// faster than stairs), each counted at 30 % (poses are coarse). The speed is lag-comp vel(): the slower of the windows
// before and after the trigger, unknown until a pose after it has arrived — so a counter-strafe (fast before, still
// after) is never caught, and a hit that beats its pose to the host gets the floor only.
function minInaccuracy(wpn, acc, from, sc) {
  let lo = Math.min(acc.stand, acc.crouch) * .999; const v = from?.vel; if (!v) return lo;
  const max = (sc && wpn.scopedSpeed ? wpn.scopedSpeed : wpn.speed || 250) * HU; if (v.h > max * .85) lo += .3 * Math.min(1, (v.h - max * .34) / (max * .61)) * acc.move;
  const vv = Math.abs(v.v) / HU; if (vv > 300) { const sj = Math.sqrt(JUMP_IMPULSE); lo += .3 * acc.jump * Math.min(2, (Math.sqrt(vv) - sj * .25) / (sj * .75)); }
  return lo;
}
const SB = [0, 0, 0], SD = [0, 0, 0], SO = new Float64Array(32), SZ = { zone: null, group: 0, box: -1 }, SP = new BulletPath(), TB = { side: 'ct', held: null, pitch: 0 }, TA = {};   // (TB: the target's body, gd-hitboxes bodyFor — v53 AGENTS)
const wrapA = x => Math.atan2(Math.sin(x), Math.cos(x));
// The host's own trace of a shot on one body. Returns { hits: [{ zone, f }], dist, factor (the weakest pellet's wall
// factor: < 1 a wallbang) }; throws when the record is out of bounds or no bullet reaches the body.
// (v53 AGENTS H8) who: the target's name — its body is the agent its side is drawn as (gd-hitboxes bodyFor), turned to
// the pose's yaw, in the hold of the item in its hands (to.weapon: the chosen knife as drawn, heldId), bent by its look's
// pitch — both as they were at the moment the shooter saw (to.hbWeapon / to.hbPitch: lag-comp.js rewound; else the live
// pose's): CS2's capsules and hit groups when the host has them.
// (1.9.4 AGENTS) And as far ducked as the eye then was (an.dk: the capsules between standing and crouched, as the body is
// drawn — not all at once at the crouch bit), mid-reload (an.rl: CS2's reload clip's chest, arms and head at that moment)
// and planting (an.pl: the planter's clip, from the round's plant — now: the host's clock, PLANT_SEEN before it: about
// when the shooter saw it).
export const FLINCH_BACK = 600;   // (ms: how far back a hit may name the moment its target's flinch was drawn — lag compensation's 400 ms and two slow frames)
const FLH = flinchPoseBuf();
export const PLANT_SEEN = 25;   // (ms: a LAN hit arrives a few ms after its trigger; every page draws the planter at the host clock's now — multiplayer.js)
export function traceShot(game, wpn, a, n, from, to, who = null, now = Date.now()) {
  const eye = a.eye.map(Number), look = a.look.map(Number), pu = Array.isArray(a.pu) ? a.pu.map(Number) : [0, 0], sc = !!a.sc && !!wpn.accZ, acc = accOf(wpn, sc);
  if (eye.length !== 3 || look.length !== 2 || pu.length !== 2 || ![...eye, ...look, ...pu].every(Number.isFinite) || !Number.isFinite(n)) throw Error('Bad shot');
  const lead = from && Number.isFinite(from.lead) ? Math.min(SHOT_TOL.lead, Math.max(0, from.lead)) : 0;
  if (from && Math.hypot(eye[0] - from.x, Math.max(0, Math.abs(eye[1] - (from.y ?? EYE)) - (Number.isFinite(from.ease) ? Math.min(STEP_EASE, Math.max(0, from.ease)) : 0)), eye[2] - from.z) > SHOT_TOL.eye + lead * SHOT_TOL.run) throw Error('Not where you stood');   // (1.9.4 AGENTS: the pose's eye is the movement's own, the shot leaves from the view — which eases over a step or a teleport: lab.js eyeY; round 8: by what the pose history shows of the shooter's last step, from.ease ≤ STEP_EASE, else nothing)
  if (from && Number.isFinite(from.yaw) && !(from.lead > 0)) { let dv = Math.abs(wrapA(look[1] - from.yaw)); if (Number.isFinite(from.ya)) dv = Math.min(dv, Math.abs(wrapA(look[1] - from.ya))); if (Number.isFinite(from.yb)) dv = Math.min(dv, Math.abs(wrapA(look[1] - from.yb)));
    if (dv > SHOT_TOL.look) throw Error('Not where you looked'); }
  const pm = punchMax(wpn), fl = 2 * FLINCH.max + 1; if (pu[0] < pm.lo - fl || pu[0] > pm.p + fl + 1 || Math.abs(pu[1]) > pm.y + fl + 1) throw Error('Recoil out of bounds');
  const ia = Math.min(1, Math.max(minInaccuracy(wpn, acc, from, sc), Number.isFinite(+a.ia) ? +a.ia : 0)), reach = wpn.reach ?? wpn.range, boxes = to ? boxesOf(game) : [];
  if (!to) return { hits: [{ zone: HIT_GROUPS[a.zone] ? a.zone : 'chest', f: 1 }], dist: 0, factor: 1 };
  if (to.hbDown) throw Error('Down where you saw him');   // (1.9.4 AGENTS round 6: the moment seen was of his last life — a body still lying there on the shooter's page (multiplayer.js keeps him down until his new life's first pose is drawn): nothing standing to hit, lag-comp.js hbDown)   // (no pose for the target: nothing to trace against)
  const fx = to.x, fy = poseFeet(to), fz = to.z, cr = !!to.crouched, hits = [], dir = [0, 0, 0], tyaw = Number.isFinite(to.yaw) ? to.yaw : 0, hbOn = hitboxesOn(), B = bodyFor(game, who, to.hbWeapon || to.weapon, Number.isFinite(to.hbPitch) ? to.hbPitch : +to.shot?.pitch, TB), tside = B.side, theld = B.held, tpitch = B.pitch, tan = to.hbAnim || animOf(to.ga, to.mv, TA); let dist = Infinity, factor = 1;
  if (tan === TA) { TA.dk = duckOf(to.ey); TA.rl = NaN; TA.dr = NaN; TA.sh = NaN; } { const rk = String(who || 'Engineer').trim().toLowerCase().slice(0, 40) || 'engineer', rr = game?.combat?.d?.round; tan.pl = plantT(rr, rk, now - PLANT_SEEN); tan.df = defuseT(rr, rk, now - PLANT_SEEN); tan.th = throwT(game?.combat?.nades, who, now - PLANT_SEEN); tan.pc = cancelT(rr?.pc, rk, now - PLANT_SEEN); tan.pt = rr?.pc ? +rr.pc.t : NaN; tan.dc = cancelT(rr?.dc, rk, now - PLANT_SEEN); tan.dt = rr?.dc ? +rr.dc.t : NaN;   /* (final: a plant / defuse let go of — fading out as drawn, gd-agent-anim cancelT) */
    // (final) The hit flinch the shooter saw on him: the host-clock moment it was drawn at (a.fa: within FLINCH_BACK of now) and the newest hit record that page had (a.fi) — recomputed here from the host's own records, so a forged pair only picks a moment of a flinch that happened.
    const fa = +a.fa; tan.fl = hbOn && Number.isFinite(fa) && now - fa <= FLINCH_BACK && fa - now <= 100 && flinchAt(game?.combat?.bl, rk, fa, Number.isFinite(+a.fi) ? +a.fi : NaN, fx, fz, FLH) ? FLH : null; }   /* (round 2: and the defuser's clip, from the round's defuse) */ const crd = Number.isFinite(tan.dk) ? tan.dk : cr ? 1 : 0;   // (1.9.4 AGENTS)   // (1.9.2 ITEM 14: tan — the body's animation state then: its capsules posed as it moved, gd-hitboxes.js)
  shotBase(look[0], look[1], pu[0], pu[1], SB); const k = shotOffsets(wpn, n, ia, acc.spread, SO);
  for (let i = 0; i < k; i++) { offsetDir(SB, SO[2 * i], SO[2 * i + 1], SD); let t = hbOn ? rayHit(eye[0], eye[1], eye[2], SD[0], SD[1], SD[2], fx, fy, fz, tyaw, crd, 0, SZ, theld, tside, tpitch, tan) : -1; if (t < 0) t = rayHit(eye[0], eye[1], eye[2], SD[0], SD[1], SD[2], fx, fy, fz, tyaw, hbOn ? crd : cr, SHOT_TOL.pad, SZ, theld, tside, tpitch, tan); if (t < 0 || t > reach) continue;   // (CS2's capsules: their own hit group first — the shooter's — the pad only to accept a near miss)
    if (SD[1] < -1e-6 && -eye[1] / SD[1] < t) continue;   // (the floor plane first: as the shooter's own trace)
    const f = boxes.length ? bulletPath(boxes, eye[0], eye[1], eye[2], SD[0], SD[1], SD[2], t + .01, wpn.pen || 0, SP, false, wpn.dmg).factor(t) : 1; if (!(f > 0)) continue;
    hits.push({ zone: SZ.zone, f }); if (t < dist) { dist = t; dir[0] = SD[0]; dir[1] = SD[1]; dir[2] = SD[2]; } factor = Math.min(factor, f); }
  if (!hits.length) throw Error('Missed');
  return { hits, dist, factor, at: [eye[0] + dir[0] * dist, eye[1] + dir[1] * dist, eye[2] + dir[2] * dist], dir };   // (at, dir: the nearest bullet's entry on the body — the blood, bleed)
}
// Respawn knocked-out players (deathmatch) with full HP and full ammo. Returns true when something changed.
export const DEATH_DETAIL_MS = 10000;   // (v53 DEATH: longer than the cam (4.1 s) and the ragdoll's limit (8 s) — a body first seen late still gets its push)
export function combatTick(game, now = Date.now()) {
  const c = game.combat; if (!c) return false; let changed = false;
  // (v53 DEATH final) a death's details for the cam, the panel and the ragdoll (rg, z, dg, dt) are needed once, at the
  // death: dropped DEATH_DETAIL_MS after it, so they don't ride every combat frame to every guest for the rest of a round
  for (const k in c.down) { const d = c.down[k]; if (d.rg !== undefined || d.dg !== undefined) { if (now - (d.at || 0) > DEATH_DETAIL_MS) { delete d.rg; delete d.z; delete d.dg; delete d.dt; delete d.o; changed = true; } } }
  // (v53 ZEUS, batch 4b) A Zeus whose 30 s have passed on the host's clock gets its charge back (the pages take the
  // magazine at their next sync — weapons.js plays CS2's ChargeReady then). Only for a living holder who still has it.
  const L = game.arena?.loadout; if (L) for (const k in L) { const l = L[k]; if (!l?.zeusReady || l.zeusReady > now) continue; delete l.zeusReady; if (l.zeus && !c.down?.[k]) { setAmmo(game, c.names?.[k] || k, 'zeus', [1, 0]); } if (game.arena) game.arena.dirty = true; changed = true; }
  for (const [k, d] of Object.entries(c.down)) if (d.until <= now) { delete c.down[k]; c.hp[k] = MAX_HP; c.respawns[k] = (c.respawns[k] || 0) + 1; (c.respawnedAt ??= {})[k] = now; if (game.mode === 'arena' && !c.d) (c.safe ??= {})[k] = now + SPAWN_SAFE_MS; if (game.mode === 'arena') refillAll(game, c.names?.[k] || k); spawnArmor(game, c.names?.[k] || k); changed = true; }   // (1.9.2 ITEM 23: deathmatch's free armor — spawnArmor)
  return changed;
}
export { HEAD_KILL_HP };
