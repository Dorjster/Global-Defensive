// Global Defensive: your player name. Set on the start screen's match form (gd-menu.js sends a 'gd-name' event; lab.js
// calls setName) or given by the room when yours is taken (multiplayer.js onName), and remembered in this browser under
// the same key Infra Simulator used ('infra-name'). Global Defensive has no engineer face picker and no emotes: pose() is
// what they added to the LAN pose, and adds nothing here (one frozen object, read 30 times a second: no garbage).
import { cleanName } from './play-rules.js';

const NAME_KEY = 'infra-name', NO_POSE = Object.freeze({});
export function createGdName() {
  let name = 'Engineer';
  try { const n = localStorage.getItem(NAME_KEY); if (n) name = cleanName(n); } catch { /* storage blocked */ }
  // A name typed or given: cleaned (play-rules.js), saved, and returned as kept (an empty one keeps the last).
  function setName(n) { const c = cleanName(n || ''); if (!c) return name; name = c; try { localStorage.setItem(NAME_KEY, name); } catch { /* storage blocked */ } return name; }
  return { get name() { return name; }, setName, pose() { return NO_POSE; } };
}
