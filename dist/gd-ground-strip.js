// The buy menu's "Dropped Weapons" strip (CS2 buymenu__ground-weapons): which guns, grenades and gear lie in your spawn,
// sorted into the shop's five columns and merged ("2x Glock-18"). Pure data, no DOM, no three.js: arena-ui.js feeds it
// the room's game.combat.ground (every client has it — nothing new is sent, nothing is asked of the host) inside its
// 160 ms tick, only while the menu is open, and draws the result with gd-buymenu-view.js renderGroundStrip.
//   Scope (CS2's is native code; cs2.md's recommendation): an item that has LANDED and lies inside your side's buy zone
//   (arena-maps inBuyZone, the host's own test) or within reach of you (PICK_R + 3, so Deathmatch and off-side drops
//   still show). The C4 is listed for the Terrorists only (gear lane, "C4 Explosive"). Knives are never ground items.
//   Groups: the same item with the same look (owner's skin: lookKey) merges; nearest first in each lane, ties by id.
//   Cost: at most GROUND_MAX_DEFUSE (48) items in Defuse, O(n) plus a sort of ≤ 48 — about a microsecond on a low-end laptop.
import { weaponById } from './weapons-data.js';

export const GONE_MS = 1500;   // (a group picked up / despawned while shown stays as a near-black ghost this long — CS2 .gone)
// The shop's columns: 0 GEAR · 1 PISTOLS · 2 MID-TIER · 3 RIFLES · 4 GRENADES (-1: not listed).
const LANE_BY_KIND = { pistol: 1, smg: 2, shotgun: 2, lmg: 2, rifle: 3, sniper: 3, nade: 4, taser: 0, bomb: 0 };
export function laneOf(id, side = null) {
  if (id === 'kevlar' || id === 'helmet' || id === 'kit' || id === 'zeus') return 0;
  if (id === 'c4') return side === 't' ? 0 : -1;   // (the bomb: Terrorists only — L: CS2's own rule is unknown)
  const k = weaponById(id)?.kind; const n = k ? LANE_BY_KIND[k] : undefined; return n === undefined ? -1 : n;
}
// Down yet? (the host's clock): an item in flight sits at its rest point already, so it is left out until it lands.
export const landed = (it, now) => !it?.fly || now >= (+it.at || 0) + (+it.fly.ms || 0);

// ctx: { me: {x, z} | null, side, hostNow, reach, inZone(x, z) → bool (your side's buy zone; null: none),
//        skinOf(it) → skin | null, lookKey(skin) → string, nameOf(item, skin) → short pill name, titleOf(item, skin) → full }
// → { lanes: [[group…] ×5], count }, a group = { key, item, lane, name, title, count, ids, nearest, d, droppers, ammo }.
export function groundLanes(ground, ctx) {
  const lanes = [[], [], [], [], []], byKey = new Map(), me = ctx.me, side = ctx.side || null; let count = 0;
  if (!Array.isArray(ground) || !me) return { lanes, count };
  const reach = +ctx.reach || 0, now = +ctx.hostNow || 0;
  for (let i = 0; i < ground.length; i++) { const it = ground[i]; if (!it || !it.item) continue;
    const lane = laneOf(it.item, side); if (lane < 0 || !landed(it, now)) continue;
    const d = Math.hypot(it.x - me.x, it.z - me.z); if (!(d <= reach) && !(ctx.inZone && ctx.inZone(it.x, it.z))) continue;
    const skin = ctx.skinOf ? ctx.skinOf(it) : null, key = it.item + '|' + (skin && ctx.lookKey ? ctx.lookKey(skin) : '');
    let g = byKey.get(key);
    if (!g) { g = { key, item: it.item, lane, name: ctx.nameOf ? ctx.nameOf(it.item, skin) : it.item, title: ctx.titleOf ? ctx.titleOf(it.item, skin) : it.item, count: 0, ids: [], nearest: it, d, droppers: [], ammo: it.ammo || null }; byKey.set(key, g); lanes[lane].push(g); count++; }
    g.count++; g.ids.push(it.id); if (d < g.d || (d === g.d && it.id < g.nearest.id)) { g.d = d; g.nearest = it; g.ammo = it.ammo || null; }
    if (it.by && g.droppers.length < 8 && !g.droppers.some(x => x.by === it.by)) g.droppers.push({ by: it.by, team: it.team || null }); }
  for (const L of lanes) if (L.length > 1) L.sort((a, b) => a.d - b.d || (a.nearest.id < b.nearest.id ? -1 : a.nearest.id > b.nearest.id ? 1 : 0));
  return { lanes, count };
}
// What decides a redraw: every group's key and count, in lane order, and the ghosts shown.
export function stripSignature(res, gone = null) {
  let s = ''; for (let l = 0; l < 5; l++) { s += '|' + l; for (const g of res.lanes[l]) s += ';' + g.key + '*' + g.count; }
  if (gone && gone.size) for (const [k, v] of gone) s += '~' + k + '@' + v.lane; return s;
}
// The ghosts (CS2 .gone): a group shown last time and missing now stays GONE_MS, dimmed. Keeps `gone` (Map key → {at,
// group, lane}) and `prev` (Map key → group) between calls; returns true when a ghost was added or expired.
export function trackGone(res, prev, gone, now) {
  let changed = false; const seen = new Set();
  for (const L of res.lanes) for (const g of L) { seen.add(g.key); if (gone.delete(g.key)) changed = true; }
  for (const [k, g] of prev) if (!seen.has(k) && !gone.has(k)) { gone.set(k, { at: now, group: g, lane: g.lane }); changed = true; }
  for (const [k, v] of gone) if (now - v.at >= GONE_MS) { gone.delete(k); changed = true; }
  prev.clear(); for (const L of res.lanes) for (const g of L) prev.set(g.key, g);
  return changed;
}
// The pill's short name: the full CS2 title without the wear "(Factory New)" — "Gun | Finish" and a name tag kept (no StatTrak™ since 1.9.4).
export const shortTitle = t => String(t || '').replace(/\s*\((Factory New|Minimal Wear|Field-Tested|Well-Worn|Battle-Scarred)\)\s*$/, '');
