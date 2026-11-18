// CS2's equipment icons (panorama/images/icons/equipment/<name>.vsvg), one table and one lookup for every place GD draws a
// weapon, a grenade or a piece of gear: the buy menu and its Dropped Weapons strip, the Loadout screen, the kill feed and
// the death panel, the HUD's weapon list, and the scoreboard's status column (1.9.2 ITEM 17). Before this, each page kept
// its own table and its own order of fallbacks, so the same item could be drawn three ways (the T knife as the CT one in
// the feed and the HUD, GD's coloured renders in the Loadout screen, emoji on the scoreboard).
//   The files are Valve's, imported on the host's computer only (tools/import-cs2-killfeed.mjs → icons/killfeed/,
//   tools/import-cs2-buymenu.mjs → icons/buymenu/equipment/) and never shipped (tests/no-valve-data.mjs). Either import
//   is enough: the lookup goes by CS2's file name, so an icon found in one folder serves every page. Nothing imported →
//   every lookup returns null and the page keeps GD's own pictures (its renders and drawn shapes).
// Cost: one fetch of killfeed.json per page (buymenu.json comes through gd-cs2-ui.js), then a Map lookup per icon drawn —
// nothing per frame (the HUD asks only when its weapon list changes).
import { STAR_KNIVES } from './gd-knives.js';

// GD id → CS2's icon name [CS2: panorama/images/icons/equipment; weapons.vdata m_szName without "weapon_"; the buy menu's
// gear: buymenu.vxml #ItemIcon — Kevlar & Helmet is assaultsuit, Zeus x27 taser, the kit defuser]. 'cannon' is GD's own
// gun (drawn as the Desert Eagle, its model); '<id>_off': the USP-S / M4A1-S with the silencer off (CS2's player_death
// names those weapons usp_silencer_off / m4a1_silencer_off); inferno: a fire kill (CS2's player_death weapon for a burn).
export const EQUIP_ICON = Object.freeze({
  pistol: 'glock', usps: 'usp_silencer', p2000: 'hkp2000', elite: 'elite', p250: 'p250', fiveseven: 'fiveseven', tec9: 'tec9', cz75: 'cz75a', deagle: 'deagle', revolver: 'revolver', cannon: 'deagle',
  mac10: 'mac10', mp9: 'mp9', mp7: 'mp7', smg: 'mp5sd', ump45: 'ump45', p90: 'p90', bizon: 'bizon',
  shotgun: 'nova', xm1014: 'xm1014', mag7: 'mag7', sawedoff: 'sawedoff', lmg: 'm249', negev: 'negev',
  galil: 'galilar', famas: 'famas', ak: 'ak47', m4: 'm4a1', m4s: 'm4a1_silencer', sg553: 'sg556', aug: 'aug', ssg08: 'ssg08', sniper: 'awp', scar20: 'scar20', g3sg1: 'g3sg1',
  usps_off: 'usp_silencer_off', m4s_off: 'm4a1_silencer_off',
  knife: 'knife', knife_t: 'knife_t', karambit: 'knife_karambit', zeus: 'taser',
  he: 'hegrenade', flash: 'flashbang', smoke: 'smokegrenade', decoy: 'decoy', molotov: 'molotov', incendiary: 'incgrenade', inferno: 'inferno',
  kevlar: 'kevlar', helmet: 'assaultsuit', kit: 'defuser', c4: 'c4', world: 'world',
});
// When the install lacks a name, the nearest one it has (an older kill-feed import: no _off icons, no knife_t).
const NEAR = { usp_silencer_off: 'usp_silencer', m4a1_silencer_off: 'm4a1_silencer', knife_t: 'knife', bomb_c4: 'c4' };   // (bomb_c4: the scoreboard's bomb mark — an import without it shows the C4's equipment icon)

// The icon name for an item as CS2 draws it. opts.knife: the player's chosen knife (gd-knives.js id; 'default' or none:
// the team's stock knife); opts.side: 't' | 'ct' | null — the stock knife is knife_t for a Terrorist [CS2: the T default
// knife is weapon_knife_t, its icon knife_t; the kill feed and the HUD show it]. Unknown ids → null.
export function equipIconName(id, { knife = null, side = null } = {}) {
  if (typeof id !== 'string' || !id) return null;
  if (id === 'knife' || id === 'knife_t') { const s = knife && knife !== 'default' && STAR_KNIVES[knife]; if (s?.icon) return s.icon; return id === 'knife_t' || side === 't' ? 'knife_t' : 'knife'; }
  return Object.prototype.hasOwnProperty.call(EQUIP_ICON, id) ? EQUIP_ICON[id] : null;
}

// The scoreboard's status column [CS2: scoreboard.vxml's first cell, .sb-row__cell--status (24 px, the row's height);
// its picture from panorama/scripts/common/gamerules_constants dictPlayerStatusImage: 1 icons/ui/elimination (dead),
// 2 icons/ui/bomb_c4 (carries the bomb), 7 icons/equipment/defuser (has a kit)]. One picture per row; the order when more
// than one applies is the server's and not in the panorama files [GD: dead, then the bomb, then the kit].
export const STATUS_ICON = Object.freeze({ dead: 'elimination', bomb: 'bomb_c4', kit: 'defuser' });
export const boardStatus = ({ dead = false, bomb = false, kit = false } = {}) => dead ? 'dead' : bomb ? 'bomb' : kit ? 'kit' : null;

// ── The icons this computer has: CS2 file name → URL ──
const SAFE = /^[\w.-]{1,64}$/;
// killfeed.json ({ hash, weapons: {gdId: name}, status?: {kind: name} }) → [[name, url]] (files at <base><name>.svg).
export function killfeedNames(m, base = '/user-assets/icons/killfeed/') {
  if (!m || typeof m !== 'object' || !m.weapons || typeof m.weapons !== 'object') return [];
  const q = '?h=' + encodeURIComponent(String(m.hash || '')), out = [];
  for (const t of [m.weapons, m.status && typeof m.status === 'object' ? m.status : {}]) for (const n of Object.values(t)) if (typeof n === 'string' && SAFE.test(n)) out.push([n, base + encodeURIComponent(n) + '.svg' + q]);
  return out;
}
// gd-cs2-ui.js state.icons ({gdId: url of …/equipment/<name>.svg?h=…}) → [[name, url]].
export function buymenuNames(icons) {
  const out = []; if (!icons || typeof icons !== 'object') return out;
  for (const u of Object.values(icons)) { const m = typeof u === 'string' && /\/equipment\/([\w.-]+)\.svg(?:\?|$)/.exec(u); if (m) out.push([decodeURIComponent(m[1]), u]); }
  return out;
}
// A lookup over both: the kill-feed import first (the feed's own files), then the buy menu's.
export function equipIconTable(kf, bm) { const t = new Map(); for (const [n, u] of [...buymenuNames(bm), ...killfeedNames(kf)]) t.set(n, u); return t; }
// name → URL with the near fallback; null when this computer has neither.
export const iconUrlIn = (table, name) => !table || !name ? null : table.get(name) || (NEAR[name] && table.get(NEAR[name])) || null;
// An item's URL (equipIconName then iconUrlIn).
export const equipIconIn = (table, id, opts) => iconUrlIn(table, equipIconName(id, opts));

// ── This page's table (browser) ──
let KF = null, BM = null, table = null, started = false, ver = 0; const subs = new Set();
const rebuild = () => { table = KF || BM ? equipIconTable(KF, BM) : null; ver++; for (const cb of subs) { try { cb(); } catch {} } };
// Start loading (once per page, over http(s) only); cb() whenever the icons change. Returns the unsubscribe.
export function loadEquipIcons(cb) {
  if (cb) subs.add(cb);
  if (!started) { started = true;
    const web = typeof fetch === 'function' && typeof location !== 'undefined' && /^https?:$/.test(location.protocol);
    if (web) {
      fetch('/user-assets/icons/killfeed/killfeed.json').then(r => r.ok ? r.json() : null).then(m => { if (m?.weapons) { KF = m; rebuild(); } }).catch(() => {});
      import('./gd-cs2-ui.js').then(U => { U.loadCs2Ui(); U.onCs2Ui(st => { if (st?.icons && Object.keys(st.icons).length) { BM = st.icons; rebuild(); } }); }).catch(() => {});
    } }
  return () => subs.delete(cb);
}
// For tests and tools: set the sources directly (kf: killfeed.json, bm: gd-cs2-ui state.icons).
export function setEquipIconSources(kf, bm) { KF = kf || null; BM = bm || null; rebuild(); }
export const equipIcon = (id, opts) => equipIconIn(table, id, opts);
export const statusIcon = kind => iconUrlIn(table, STATUS_ICON[kind]);
export const equipIconsVersion = () => ver;
export const hasEquipIcons = () => !!table;
