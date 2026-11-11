// CS2's freeze-time team equipment panel (arena-ui.js): every player on YOUR side — never the other one — with their
// money, primary and pistol, armour (none / Kevlar / Kevlar + Helmet), the grenades they carry (a count beside a
// repeated one), the defuse kit (CT) and the bomb (T, its carrier). Shown in the freeze time while the buy menu is shut (b6:
// CS2 shows the buy menu's pips instead, never this panel over it — and no longer in buy time with the menu open); it fades out when the freeze ends. Everything is read from the state this page already has
// (arena.loadout, combat.armor, combat.d.money / kits / bomb.carrier) and filtered by side here — the panel never names,
// counts or equips an enemy. A row's DOM is rebuilt only when its own data changed (a signature per row; the caller ticks
// it at the HUD's 5 Hz, never per frame), the panel's visibility is a class toggled on its edges.
// Also here: the team pick's side rule as the M menu shows it (sideRoom / autoSide / autoTeam) — arena-logic.js's own
// teamRoom / autoTeam, the functions the host's changeTeam runs, so a full side is greyed before you click it and the
// Auto-select preview is the side the host will pick (the host decides: the button sends team 'auto').
import { weaponById, NADE_ORDER } from './weapons-data.js';
import { teamPistol } from './combat-logic.js';
import { TEAM_COLORS } from './gd-radar.js';
import { teamRoom, autoTeam, sideOrder } from './arena-logic.js';
export { teamRoom, autoTeam };

const key = n => String(n || 'Engineer').trim().toLowerCase().slice(0, 40) || 'engineer';
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// ── the side rule (display only: the host decides) ─────────────────────────────────────────────────────────────────
// teams: d.teams (key → 't' | 'ct' | 'spec'); present: keys in the match now (players and bots); bots: bot keys; o: d
// (its pending moves and bot moves count on their new side). → arena-logic.js teamRoom's { ok, count, humans, … }.
export const sideRoom = (teams, meKey, side, present, bots, o) => teamRoom(teams, meKey, side, present, bots, o);
// Auto-select from counts alone (every player human): the smaller side; a tie → the side behind on score, then CT.
export const autoSide = (count, score = {}) => sideOrder(count, count, score);
// CS2's team select on entering a match (arena-ui.js enterNow opens the M menu by itself when this says so): a Defuse
// match (combat.d — Practice and Deathmatch have none), not entered before (the same match entered twice: the map file
// fetched again), and not the warmup you already picked a side in turning into the match. seen: the last call's
// out.seen (null at first); side: your d.teams side now. → { due, seen } (seen: what to pass next time).
export function teamPickDue(seen, A, d, side) { const lob = !!(A?.lobby && !A.lobby.started), next = { match: A?.match, map: A?.map, lob };
  const due = !!d && !A?.practice && !(seen && (seen.match === A?.match || seen.map === A?.map && seen.lob && !lob && (side === 't' || side === 'ct')));
  return { due, seen: next }; }

// ── the rows ────────────────────────────────────────────────────────────────────────────────────────────────────────
// present: Map key → display name of everyone in the match now. → your side's rows, in the host's join order (d.teams:
// the radar's colour slots, so a name here has the colour of his dot). [] for a spectator, in Deathmatch, or no match.
export function teamRows(G, meKey, present, now = Date.now()) {   // (now: the host's clock — combat.down's times are its)
  const d = G?.combat?.d, mine = d?.teams?.[meKey]; if (mine !== 't' && mine !== 'ct') return [];
  const rows = [], n = { t: 0, ct: 0 };
  for (const k in d.teams) { const s = d.teams[k]; if (s !== 't' && s !== 'ct') continue; const slot = n[s]++ % 5; if (s !== mine || !present.has(k)) continue;
    const name = present.get(k), l = G.arena?.loadout?.[k] || {}, arm = G.combat?.armor?.[k] || {}, nades = Array.isArray(l.nades) ? l.nades : [], util = [];
    for (const id of NADE_ORDER) { let c = 0; for (const x of nades) if (x === id) c++; if (c) util.push([id, c]); }
    rows.push({ k, name, me: k === meKey, color: TEAM_COLORS[slot], money: Math.max(0, d.money?.[k] ?? 0) | 0, primary: l.primary || null, secondary: l.secondary === undefined ? teamPistol(G, name) : l.secondary || null,
      armor: (arm.kevlar || 0) > 0 ? (arm.helmet ? 2 : 1) : 0, util, zeus: !!l.zeus, kit: mine === 'ct' && !!d.kits?.[k], bomb: mine === 't' && d.bomb?.carrier === k, dead: (G.combat?.down?.[k]?.until || 0) > now }); }
  return rows.sort((a, b) => (b.me ? 1 : 0) - (a.me ? 1 : 0));   // (you first, then your team mates in their colour order — a stable sort)
}
export const rowSig = r => [r.name, r.color, r.money, r.primary, r.secondary, r.armor, r.util.join(), r.zeus, r.kit, r.bomb, r.dead].join('|');

// Our own C4 mark (the buy menu has no picture for the bomb).
const C4_SVG = '<svg class="pic gear" viewBox="0 0 64 40"><rect x="6" y="6" width="52" height="28" rx="3" fill="#8b2a22"/><rect x="12" y="11" width="18" height="12" fill="#1b1b1b"/><path d="M36 12h16v3H36zM36 18h16v3H36zM36 24h10v3H36z" fill="#e8d6b0"/></svg>';
const ARMOR = ['', 'kevlar', 'helmet'], ARMOR_T = ['No armor', 'Kevlar', 'Kevlar + Helmet'];

export const TEAM_LOADOUT_CSS = `
#gd-tl{position:fixed;right:16px;top:50%;z-index:36;width:min(290px,calc(100% - 32px));transform:translate3d(12px,-50%,0);opacity:0;visibility:hidden;pointer-events:none;transition:opacity .3s cubic-bezier(.2,.7,.2,1),transform .3s cubic-bezier(.2,.7,.2,1),visibility 0s linear .3s;font:600 13px 'GD UI','GD HUD','Barlow Semi Condensed','Arial Narrow',system-ui,sans-serif;color:#e9eef1}
#gd-tl.on{opacity:1;visibility:visible;transform:translate3d(0,-50%,0);transition-delay:0s}
#gd-tl h4{display:flex;align-items:baseline;gap:8px;margin:0 0 6px;padding:0 2px;font:700 12px/1 inherit;font-family:inherit;letter-spacing:.16em;text-transform:uppercase;color:#cfd6db;text-shadow:0 1px 2px #000}#gd-tl h4 i{flex:none;width:3px;height:12px;background:var(--tl-side,#e9b44c)}#gd-tl h4 small{margin-left:auto;font-size:11px;letter-spacing:.08em;color:#8e9aa4}
#gd-tl .r{display:grid;grid-template-columns:4px minmax(0,1fr) auto;grid-template-rows:auto auto;column-gap:8px;row-gap:3px;margin:0 0 4px;padding:6px 10px 6px 0;background:linear-gradient(90deg,#0d1116e6,#0d1116b8);border:1px solid #ffffff12}
#gd-tl .r>i{grid-row:1/3;align-self:stretch;background:var(--c)}#gd-tl .r .n{overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font-size:14px;color:var(--c)}#gd-tl .r .n small{margin-left:6px;font-size:10px;letter-spacing:.12em;color:#8e9aa4}
#gd-tl .r .m{font-size:14px;color:#8ff59a;font-variant-numeric:tabular-nums}#gd-tl .r.dead{opacity:.45}
#gd-tl .g{grid-column:2/4;display:flex;align-items:center;gap:6px;min-height:22px}#gd-tl .g>span{display:inline-flex;align-items:center;gap:2px;position:relative}
#gd-tl .g .w{min-width:0}#gd-tl .g .w .pic,#gd-tl .g .w img{height:20px;max-width:74px;object-fit:contain;filter:brightness(0) invert(.92)}#gd-tl .g .p .pic,#gd-tl .g .p img{height:16px;max-width:44px;object-fit:contain;filter:brightness(0) invert(.8)}
#gd-tl .g .ic{display:inline-block;width:56px;height:20px;background:#e9eef1;-webkit-mask:var(--m) center/contain no-repeat;mask:var(--m) center/contain no-repeat}#gd-tl .g .p .ic{width:34px;height:16px;background:#c9d0d5}
#gd-tl .g .u .ic,#gd-tl .g .a .ic,#gd-tl .g .x .ic{width:16px;height:16px}#gd-tl .g .u svg.pic,#gd-tl .g .a svg.pic,#gd-tl .g .x svg.pic{width:18px;height:18px}#gd-tl .g .u img,#gd-tl .g .x img{height:16px;width:auto}
#gd-tl .g .u em{font-style:normal;font-size:10px;color:#cfd6db;margin:0 3px 0 -1px}#gd-tl .g .sep{flex:1}#gd-tl .g .none{font-size:11px;color:#6f7b84}
@media (prefers-reduced-motion:reduce){#gd-tl,#gd-tl.on{transition:opacity .01s,visibility 0s;transform:translate3d(0,-50%,0)}}
body:has(#ar-buy:not([hidden])) #gd-tl{display:none}/* (b6 UI: CS2 shows no panel over its buy menu — the team mates' gear is the pips on its tiles, arena-ui.js) */`;

// The panel: art(id) → the buy menu's picture for an item (CS2's imported icon when the room has them, ours otherwise).
export function createTeamLoadout({ doc = globalThis.document, art = id => esc(weaponById(id)?.name || id) } = {}) {
  if (!doc?.body) return { update() {}, get shown() { return false; }, get rows() { return 0; } };
  const el = doc.createElement('aside'); el.id = 'gd-tl'; el.setAttribute('aria-label', 'Team equipment'); el.innerHTML = '<h4><i></i>TEAM EQUIPMENT<small></small></h4><div></div>'; doc.body.append(el);
  const box = el.lastElementChild, sub = el.querySelector('h4 small'), pool = [], sigs = [];
  let on = false, side = '', subText = '', count = 0;
  const gun = (cls, id, t) => `<span class="${cls}" title="${esc(t)}">${id ? art(id) : '<small class="none">—</small>'}</span>`;
  const rowHTML = r => `<i></i><b class="n">${esc(r.name)}${r.me ? '<small>YOU</small>' : ''}</b><span class="m">$${r.money.toLocaleString('en-US')}</span><div class="g">`
    + gun('w', r.primary, weaponById(r.primary)?.name || 'No primary') + gun('p', r.secondary, weaponById(r.secondary)?.name || 'No pistol')
    + `<span class="u">${r.util.map(([id, c]) => `<span title="${esc(weaponById(id)?.name || id)}">${art(id)}</span>${c > 1 ? `<em>×${c}</em>` : ''}`).join('')}${r.zeus ? `<span title="Zeus x27">${art('zeus')}</span>` : ''}</span><span class="sep"></span>`
    + `${r.armor ? `<span class="a" title="${ARMOR_T[r.armor]}">${art(ARMOR[r.armor])}</span>` : ''}${r.kit ? `<span class="x" title="Defuse kit">${art('kit')}</span>` : ''}${r.bomb ? `<span class="x" title="Carrying the bomb">${C4_SVG}</span>` : ''}</div>`;
  return {
    // show: the caller's rule (freeze time, or the buy menu open in buy time); label: the small text beside the title.
    update(G, meKey, present, show, label = '', now = Date.now()) {
      const rows = show ? teamRows(G, meKey, present, now) : null, vis = !!rows?.length;
      if (vis !== on) { on = vis; el.classList.toggle('on', vis); }
      if (!vis) return;   // (fading out: the last rows stay under the fade)
      const s = G.combat.d.teams[meKey]; if (s !== side) { side = s; el.style.setProperty('--tl-side', s === 't' ? 'var(--ui-t,#eabe54)' : 'var(--ui-ct,#96c8fa)'); }
      if (label !== subText) { subText = label; sub.textContent = label; }
      for (let i = 0; i < rows.length; i++) { const r = rows[i], sg = rowSig(r); let row = pool[i]; if (!row) { row = pool[i] = doc.createElement('div'); row.className = 'r'; }
        if (row.parentNode !== box) box.append(row); if (sigs[i] === sg) continue; sigs[i] = sg; row.innerHTML = rowHTML(r); row.style.setProperty('--c', r.color); row.classList.toggle('dead', r.dead); }
      for (let i = rows.length; i < count; i++) { pool[i]?.remove(); sigs[i] = null; } count = rows.length;
    },
    get shown() { return on; }, get rows() { return count; }, el,
  };
}
