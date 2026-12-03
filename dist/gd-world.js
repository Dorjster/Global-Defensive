// Global Defensive's world: the game state the LAN room (lan/room.mjs) runs and every page keeps a copy of. Replaces
// Infra Simulator's shared world (shared-world.js + operations.js + network-sim.js + lan/world.json): there is no facility,
// only the match.
//  · world.operations.game (a getter: the object is replaced when a match starts or ends) is
//    { version: 1, mode: 'free' | 'arena', arena, combat } — 'free' means "no match" (the menu: gd-menu's leave sends it).
//  · world.apply(action, actorId, roster, { isHost }) runs one action: 'arena' (arena-logic.js arenaApply), 'combat'
//    (combat-logic.js combatApply), and { type: 'engineering', action: { type: 'mode', mode: 'arena' | 'free', … } } — a
//    match started from the menu, or the match left. The host-only rule is play-rules.js hostActionError.
//  · world.snapshot() / snapshotFor() → { format: 'gd-1', operations: <a copy of the game> }, what the room sends on a
//    join, a reconnect and after a mode change; world.restore(snapshot) takes it (a page applying the host's world).
//  · world.operations.seedArena(r): the skins and knives read from the room's save (gd-skins.json), kept across matches.
import {startArena,arenaApply} from './arena-logic.js';
import {ARENA_MAPS} from './arena-maps.js';
import {combatApply,combatTick} from './combat-logic.js';
import {hostActionError} from './play-rules.js';
export const WORLD_FORMAT='gd-1';
const clone=x=>structuredClone(x);
export function createGdWorld(){
 function fresh(mode){return {version:1,mode};}
 let game=fresh('free');
 // Global Defensive: the knives and skins people chose are theirs, not the match's — kept across fresh() (a match started
 // from the mode menu, a detour to the menu and back; v51 lost them there) and seeded from the room's save (seedArena).
 let arenaKeep=null;const keepArena=()=>{const A=game.arena;if(A)arenaKeep={knives:A.knives||{},skins:A.skins||{},srev:A.srev||0,...(A.skinsNext?{skinsNext:A.skinsNext}:{})};};
 function seedArena(p){if(!p)return;const A=game.arena||(arenaKeep??={knives:{},skins:{},srev:0});A.skins={...(A.skins||{})};/* (a new table object: the room sends pages the whole of it) */A.knives??={};for(const [k,v] of Object.entries(p.skins||{}))if(!A.skins[k])A.skins[k]=v;for(const [k,v] of Object.entries(p.knives||{}))if(!A.knives[k])A.knives[k]=v;A.srev=(A.srev||0)+1;}   // (what is already here wins: a live choice over the file's)
 // The match from the menu (operations.js's 'mode' action, its arena branch as it was): 'arena' starts one (the map must
 // be of the kind asked for, practice takes any map), 'free' ends it. Either way the skins and knives carry over. (One
 // change: the new match is built aside and only then becomes the game, so a refused start — a map of the other kind, a
 // file-only map without its file — leaves the game as it was. v53 left a half-made arena there, which the room's tick
 // could not run.)
 function setMode(a,actor){if(!['free','arena'].includes(a.mode))throw Error('Unknown mode');keepArena();
  if(a.mode==='arena'){const next=fresh(a.mode);if(arenaKeep)next.arena={...arenaKeep};/* (read by startArena: the skins and knives carried over) */const night=a.kind==='night'/* (GD 1.9.6 Night Defuse: Defuse's rules at night — gd-night.js) */,want=a.kind==='defuse'||night?'defuse':'dm',practice=a.kind==='practice'?(a.practice||{}):null;/* practice: any map, its own rules (arena-logic) */if(a.map&&!practice&&ARENA_MAPS[a.map]?.kind!==want)throw Error((ARENA_MAPS[a.map]?.name||'That map')+' is not a '+(want==='defuse'?'Defuse':'Deathmatch')+' map');startArena(next,{map:a.map||(want==='defuse'?'dust2':'yard'),kind:want,bots:Math.max(0,Math.min(11,+a.bots||0)),lobbyMs:a.lobby?Math.max(0,Math.min(600,Number.isFinite(+a.warmup)?Math.round(+a.warmup):120))*1000:0,freezeS:Number.isFinite(+a.freeze)?+a.freeze:15,difficulty:['easy','normal','hard'].includes(a.difficulty)?a.difficulty:'normal',practice,teamSelect:!!a.teamSelect/* (the start screen's pages: CS2's team select — arena-logic startArena) */,night});game=next;return 'Arena · '+(ARENA_MAPS[game.arena.map]?.name||game.arena.map)+' · '+(game.arena.kind==='defuse'?(game.arena.night?'night defuse':'defuse'):'deathmatch');}
  game=fresh(a.mode);return 'Left the match';}
 // Wallet owner for an action: the room roster name on the host, the local player's name when solo.
 function nameOf(actor,players){return players?.find?.(p=>p.id===actor)?.name||api.localName||'Engineer';}
 function apply(action,actor,players,permissions={isHost:true}){if(!action||typeof action!=='object')throw Error('Invalid action');
  const denied=hostActionError(permissions?.isHost!==false,action);if(denied)throw Error(denied);
  if(action.type==='arena')return arenaApply(game,action.action||{},nameOf(actor,players),players||[],Date.now(),{isHost:permissions?.isHost!==false});
  if(action.type==='combat')return combatApply(game,action.action||{},nameOf(actor,players),players||[],actor);
  if(action.type==='engineering'&&action.action?.type==='mode')return setMode(action.action,actor);
  throw Error('Unknown world action');}
 function snapshot(){return {format:WORLD_FORMAT,operations:clone(game)};}
 // A world from the host (or a test): its game, as sent. Anything else is ignored.
 function restore(data){const g=data?.operations;if(!g||typeof g!=='object'||typeof g.mode!=='string')return;game=clone(g);}
 const operations={get game(){return game;},seedArena,keepArena,
  // The combat clock off the room's 20 Hz tick (respawns, burns, dropped guns): what operations.tick ran for Global Defensive.
  tick:(now=Date.now())=>combatTick(game,now),
  snapshot:()=>clone(game)};
 const api={operations,apply,snapshot,snapshotFor:snapshot,restore,localName:null,office:null,campaign:null};
 return api;
}
