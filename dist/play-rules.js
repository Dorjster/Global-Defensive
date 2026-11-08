// Room rules shared by the LAN host (lan/room.mjs, gd-world.js) and the page (multiplayer.js, avatar.js).
// Only the host starts or ends a match for the room (the menu's 'mode' action).
export const HOST_ACTIONS=new Set(['mode']);
export function hostActionError(isHost,action){
 if(!isHost&&action?.type==='engineering'&&HOST_ACTIONS.has(action.action?.type))return 'Host only · the host chooses the mode';
 return null;
}
// Emotes a player may broadcast in the LAN pose (the host rejects anything else).
export const EMOTE_IDS=['salute','wave','wait','shrug','panic','dead'];
// Face styles a player can choose for their avatar.
export const FACE_IDS=['cute','smile','bigeyes','grumpy','angry','sleepy'];
// Head colours a player can choose for their avatar.
export const SKIN_IDS=['yellow','red','blue','green','pink','mint'];
// Character options (headwear, outfit style) and what a player is visibly carrying (host-validated).
export const HAT_IDS=['cap','helmet','beanie','headset','hair'];
export const OUTFIT_IDS=['bands','vest','plain'];
export const CARRY_IDS=['box','rack','cable'];
// Player display names: letters, digits, space, _ and -; at most 20 characters.
export function cleanName(value){return String(value||'').replace(/[^\p{L}\p{N} _-]/gu,'').trim().slice(0,20)||'Engineer';}
