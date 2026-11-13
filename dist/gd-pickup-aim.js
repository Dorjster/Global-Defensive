// CS2's +use on a dropped item, the page's half (b6 UI): which item the crosshair is on — E takes THAT one, not the
// nearest — and what the prompt under the crosshair says. The aim test is the host's own (gd-use.js useAim: CS2's
// 80-unit use radius from the eye, the item's size as seen from you, a small slack for the network), so the item the
// prompt names is the item the host gives; the host still judges every press (arena-logic.js 'pickup' with use: 1 —
// reach, line of sight, the slot rules). No DOM, no allocation per call: arena-ui.js runs it 6× a second.
import { useAim, USE_OWN_MS } from './gd-use.js';
import { weaponById } from './weapons-data.js';

// ground: game.combat.ground; eye: {x, y, z} (where(): eye height); dir: the camera's unit view vector;
// o: { now (host ms), ok(it) → may be offered at all, mine: your key (your own drop is not offered for USE_OWN_MS), keyOf }
export function aimedItem(ground, eye, dir, o = {}) {
  if (!eye || !dir || !Array.isArray(ground)) return null; const now = +o.now || 0; let best = null, bs = 0;
  for (let i = 0; i < ground.length; i++) { const it = ground[i]; if (!it || (o.ok && !o.ok(it))) continue;
    if (o.mine && it.by && (o.keyOf ? o.keyOf(it.by) : it.by) === o.mine && now - (+it.at || 0) < USE_OWN_MS) continue;
    const s = useAim(it, weaponById(it.item)?.kind, eye.x, eye.y, eye.z, dir.x, dir.y, dir.z, now); if (s >= bs && (best === null || s > bs)) { bs = s; best = it; } }
  return best;
}
// The walk-over pickup (CS2): only into an EMPTY slot — it never swaps. A pistol slot left undefined holds the starting
// pistol (not empty); null is empty (arena-logic.js loadouts).
export function walkSlotFree(slot, l) { l = l || {}; return slot === 'primary' ? !l.primary : slot === 'secondary' ? l.secondary === null : slot === 'zeus' ? !l.zeus : false; }
// What E would do (the prompt's verb): 'pickup' (room for it), 'swap' (your gun in that slot drops — CS2 "Swap for"),
// 'lookat' (CS2 shows only its name: you cannot take it — a second Zeus, a grenade over the limit, the bomb as a CT).
// slot: arena-logic slotOf(item); l: your loadout; side 't' | 'ct' | null; nadeWhy(list, id) → '' when it fits.
export function pickupVerb(it, slot, l, side, nadeWhy, hasKit = false) {
  if (!it || !slot) return null; l = l || {};
  if (slot === 'kit') return side === 'ct' && !hasKit ? 'pickup' : 'lookat';   // (b11 KIT: a defuse kit — a CT without one; hasKit: combat.d.kits[you])
  if (slot === 'bomb') return side === 't' ? 'pickup' : 'lookat';
  if (slot === 'zeus') return l.zeus ? 'lookat' : 'pickup';
  if (slot === 'nades') return nadeWhy && nadeWhy(l.nades || [], it.item) || (l.nades || []).length >= 4 ? 'lookat' : 'pickup';
  return walkSlotFree(slot, l) ? 'pickup' : 'swap';
}
