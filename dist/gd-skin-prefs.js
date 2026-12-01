// Your skins, knife and gloves as the main menu's LOADOUT screen edits them (CS2: Inventory → Loadout, an item's finish),
// kept on this computer and handed to the room you play in. The room host is the real store (lan/gd-skins.json, checked
// by arena-logic 'skin' / 'skins' / 'knife'); this is the page's own copy, read by the Loadout screen and sent:
//   · at once, when a match is open (gd-menu.js → lan.act 'skin' / 'knife'), and
//   · on the next join (multiplayer.js skinsIn, the room's full table): what you changed while no room had it.
// Keys: gd.skins.v1 (the table { slot: skin } — the key multiplayer.js has always mirrored the host's copy into),
// gd.knife.v1 (the knife you carry: 'default' or a gd-knives.js id) and gd.skins.pending ({ set: { slot: skin|null },
// knife }: the changes no room has yet). Pure apart from localStorage / window events (both optional: node tests).
import { plainSkin } from './skins.js';
export const SKINS_LS = 'gd.skins.v1', KNIFE_LS = 'gd.knife.v1', PENDING_LS = 'gd.skins.pending', SKINS_EVENT = 'gd-my-skins';
const ls = () => { try { return globalThis.localStorage || null; } catch { return null; } };
const read = (k, d) => { try { const v = JSON.parse(ls()?.getItem(k) ?? 'null'); return v ?? d; } catch { return d; } };
const write = (k, v) => { try { ls()?.setItem(k, JSON.stringify(v)); } catch {} };
const isObj = o => !!o && typeof o === 'object' && !Array.isArray(o);
const SLOT = /^[a-z0-9]{1,24}$/;
// The table as saved (anything malformed dropped).
// [GD 1.9.4] An old save's stickers and StatTrak™ are dropped on the way out (plainSkin): never shown, never sent.
export function loadMySkins() { const t = read(SKINS_LS, {}); if (!isObj(t)) return {}; const out = {}; for (const [k, v] of Object.entries(t)) if (SLOT.test(k) && isObj(v) && typeof v.finish === 'string') out[k] = plainSkin(v); return out; }
export const mySkin = slot => loadMySkins()[slot] || null;
export function myKnife() { const k = read(KNIFE_LS, null); return typeof k === 'string' && SLOT.test(k) ? k : null; }
export function loadPending() { const p = read(PENDING_LS, null); return isObj(p) ? { set: isObj(p.set) ? p.set : {}, knife: typeof p.knife === 'string' ? p.knife : null } : { set: {}, knife: null }; }
const tell = () => { try { globalThis.dispatchEvent?.(new CustomEvent(SKINS_EVENT, { detail: loadMySkins() })); } catch {} };
// A skin record for a slot from the one it had (its name tag and seed kept: CS2 keeps them on the item) with a new
// finish and wear. [GD 1.9.4] Never stickers or StatTrak™ (removed). fb: the built-in look drawn where the CS2 pictures are missing.
export function skinRecord(cur, finish, fb = 'none', wear = .01) {
  const w = Math.max(0, Math.min(1, +wear || 0));
  return { finish, fb: fb || 'none', wear: w, seed: cur?.seed ?? 1, stickers: [], name: typeof cur?.name === 'string' ? cur.name : '', st: false };
}
export const gloveRecord = (finish, wear) => ({ finish, wear: Math.max(0, Math.min(1, +wear || 0)) });
// Put (or, with null, take off) a slot's skin: saved, marked for the next room, told to the page. → the new table.
export function setMySkin(slot, rec) {
  if (!SLOT.test(String(slot))) return loadMySkins();
  const t = loadMySkins(); if (rec) t[slot] = rec; else delete t[slot]; write(SKINS_LS, t);
  const p = loadPending(); p.set[slot] = rec || null; write(PENDING_LS, p); tell(); return t;
}
export function setMyKnife(k) { if (!SLOT.test(String(k))) return myKnife(); write(KNIFE_LS, k); const p = loadPending(); p.knife = k; write(PENDING_LS, p); tell(); return k; }
// A room took these (sent at once in a match): no longer pending. slots: the ones sent ('knife:model' for the knife model).
export function clearPending(slots = null, knife = false) {
  if (!slots && !knife) { try { ls()?.removeItem(PENDING_LS); } catch {} return; }
  const p = loadPending(); for (const s of slots || []) delete p.set[s]; if (knife) p.knife = null; write(PENDING_LS, p);
}
// Everything pending, taken (cleared): { set, knife } or null when nothing is.
export function takePending() { const p = loadPending(); if (!Object.keys(p.set).length && !p.knife) return null; clearPending(); return p; }
// cb(table) on every change (this page's, another window's). Returns the unsubscribe.
export function onMySkins(cb) {
  const a = () => cb(loadMySkins()), b = e => { if (e?.key === SKINS_LS || e?.key === KNIFE_LS) cb(loadMySkins()); };
  globalThis.addEventListener?.(SKINS_EVENT, a); globalThis.addEventListener?.('storage', b);
  return () => { globalThis.removeEventListener?.(SKINS_EVENT, a); globalThis.removeEventListener?.('storage', b); };
}
// CS2's wear conditions (Factory New … Battle-Scarred: skins.js wearName's ranges) for a finish's wear range [lo, hi]:
// each condition's float (the lowest of its range, clamped into the finish's) or none when the finish can't have it.
export const WEAR_CONDITIONS = [['Factory New', 0, .07, 'FN'], ['Minimal Wear', .07, .15, 'MW'], ['Field-Tested', .15, .38, 'FT'], ['Well-Worn', .38, .45, 'WW'], ['Battle-Scarred', .45, 1, 'BS']];   // (1.9.2 ITEM 16: with CS2's short forms)
export function wearChoices(range = [0, 1]) {
  const lo = Math.max(0, +range?.[0] || 0), hi = Math.min(1, range?.[1] ?? 1);
  return WEAR_CONDITIONS.filter(([, a, b]) => b > lo && a < hi).map(([name, a, b, short]) => ({ name, short, wear: +Math.min(Math.max(a, lo) + .0001, hi).toFixed(4), from: a, to: b }));
}
