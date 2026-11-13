// Your CS2 loadout (Inventory → LOADOUT): which gun sits in each of the 15 slots per side, kept on this computer and shared
// by every screen that shows or edits it — the main menu's Loadout screen (gd-loadout-view.js, edits), the buy menu
// (arena-ui.js, shows exactly these and sends them to the host: arena-logic 'slots', which cleans them again and sells
// only these). One store, one change event: an edit made in the menu reaches an open match at once (no reload), and a
// second window of the same browser through the 'storage' event.
//   Saved as localStorage gd.loadoutSlots = { ct: { s0…r4 }, t: { … } } (the key the buy menu has always used). Older
// saves: { s0 } (the v53 starting-pistol choice) is read as the CT's; anything a slot may not hold, a gun twice or a
// missing slot is cleaned by weapons-data.js cleanSlots (the slot's default, else its first free choice). Changes save at
// once, as CS2's (no Save button). Pure apart from localStorage / the window events (both optional: node tests run it).
import { LOADOUT_KEYS, cleanSlots, withSlot, slotChoices } from './weapons-data.js';

export const LOADOUT_KEY = 'gd.loadoutSlots', LOADOUT_EVENT = 'gd-loadout';
// The ⇄ loadout badge in the buy menu (GD's own, not CS2's: off by default — the Loadout screen turns it on).
export const BUY_SWAP_KEY = 'gd.buySwap';
const ls = () => { try { return globalThis.localStorage || null; } catch { return null; } };
// A saved value (JSON text or an object) → { ct, t }, both sides complete and legal.
export function parseSlots(raw) {
  let o = raw; if (typeof raw === 'string') { try { o = JSON.parse(raw || '{}'); } catch { o = {}; } }
  if (!o || typeof o !== 'object' || Array.isArray(o)) o = {};
  if (typeof o.s0 === 'string' && !o.ct) o = { ...o, ct: { s0: o.s0 } };   // (v53's { s0 }: the CT's starting pistol)
  return cleanSlots({ ct: o.ct && typeof o.ct === 'object' ? o.ct : {}, t: o.t && typeof o.t === 'object' ? o.t : {} });
}
export function loadSlots() { let raw = null; try { raw = ls()?.getItem(LOADOUT_KEY) ?? null; } catch {} return parseSlots(raw); }
// Save (cleaned) and tell every listener in this page; returns what was saved.
export function saveSlots(slots) {
  const s = parseSlots(slots && typeof slots === 'object' ? { ct: slots.ct, t: slots.t } : slots);
  try { ls()?.setItem(LOADOUT_KEY, JSON.stringify(s)); } catch {}
  try { globalThis.dispatchEvent?.(new CustomEvent(LOADOUT_EVENT, { detail: s })); } catch {}
  return s;
}
// Put a gun in a slot of a side (CS2's EquipItemInSlot): a gun another slot of that side holds swaps with the slot's
// old one. → { slots, changed, swappedFrom } (swappedFrom: the slot that got the old gun, for its animation; null).
// A gun the slot may not hold (or an unknown side / slot) changes nothing.
export function setSlot(team, k, id, slots = loadSlots()) {
  const cur = parseSlots(slots), side = cur[team];
  if (!side || !LOADOUT_KEYS.includes(k) || !slotChoices(k, team).includes(id) || side[k] === id) return { slots: cur, changed: false, swappedFrom: null };
  const swappedFrom = LOADOUT_KEYS.find(j => j !== k && side[j] === id) || null;
  return { slots: saveSlots({ ...cur, [team]: withSlot(cur, team, k, id) }), changed: true, swappedFrom };
}
// Where a gun sits in a side's loadout (null: not in it).
export const slotOfGun = (slots, team, id) => LOADOUT_KEYS.find(k => slots?.[team]?.[k] === id) || null;
// Every change (this page's saves, another window's): cb(slots). Returns the unsubscribe.
export function onSlots(cb) {
  const a = e => cb(e?.detail ? parseSlots(e.detail) : loadSlots()), b = e => { if (e?.key === LOADOUT_KEY) cb(loadSlots()); };
  globalThis.addEventListener?.(LOADOUT_EVENT, a); globalThis.addEventListener?.('storage', b);
  return () => { globalThis.removeEventListener?.(LOADOUT_EVENT, a); globalThis.removeEventListener?.('storage', b); };
}
export function buySwapEnabled() { try { return ls()?.getItem(BUY_SWAP_KEY) === '1'; } catch { return false; } }
export function setBuySwap(on) { try { ls()?.setItem(BUY_SWAP_KEY, on ? '1' : '0'); } catch {} try { globalThis.dispatchEvent?.(new CustomEvent(LOADOUT_EVENT, { detail: loadSlots() })); } catch {} return !!on; }
