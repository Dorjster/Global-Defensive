// The LOADOUT screen's finishes (CS2: an item's paint kits in your inventory, chosen on the Loadout screen): for a gun, the
// knife you carry or your gloves, the grid of the finishes this computer imported from its own CS2 install (skins.json /
// gloves.json — user-assets, never shipped: tools/import-cs2-skins.mjs, tools/import-cs2-gloves.mjs), each with its CS2
// picture and its rarity colour, a large preview of the one equipped and CS2's wear conditions. Without the import: GD's
// own built-in finishes (skins.js FINISHES). Pure markup + CSS for gd-loadout-view.js (tests/gd-loadout-skins.mjs).
//   Rarity colours: the CS2 item rarity colours (items_game.txt "rarities" → "colors": desc_common #b0c3d9, uncommon
// #5e98d9, rare #4b69ff, mythical #8847ff, legendary #d32ce6, ancient #eb4b4b, contraband #e4ae39 — the same table
// arena-ui.js and glove-assets.js RARITY_COLOR use).
import { FINISHES, WEAR_SHORT } from './skins.js';
import { skinManifest, skinIconURL } from './skin-textures.js';
import { gloveManifest, gloveTypeList, gloveFinishes, gloveFinish, gloveIconURL, RARITY_COLOR } from './glove-assets.js';
import { KNIFE_IDS, knifeTitle, isStarKnife } from './gd-knives.js';
import { weaponById } from './weapons-data.js';
import { wearChoices } from './gd-skin-prefs.js';
import { F, FC, FM } from './gd-buymenu-view.js';   // (the menus' font stacks)

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const u = n => `calc(${n}*var(--u))`;
export const RARITY_RC = { Covert: '#eb4b4b', Classified: '#d32ce6', Restricted: '#8847ff', 'Mil-Spec Grade': '#4b69ff', 'Mil-Spec': '#4b69ff', 'Industrial Grade': '#5e98d9', 'Consumer Grade': '#b0c3d9', Contraband: '#e4ae39', Extraordinary: '#eb4b4b' };
export const RARITY_ORDER = ['Contraband', 'Extraordinary', 'Covert', 'Classified', 'Restricted', 'Mil-Spec Grade', 'Mil-Spec', 'Industrial Grade', 'Consumer Grade'];
export const STOCK_RC = '#b0c3d9';
const rk = r => { const i = RARITY_ORDER.indexOf(r); return i < 0 ? 99 : i; };
export const rarityColor = r => RARITY_RC[r] || RARITY_COLOR[r] || STOCK_RC;
// Whose CS2 pictures a target uses: a gun's own, the knife's model (the knife you carry).
export const skinModel = (target, knife) => target === 'knife' ? knife : target;
export function targetName(target, knife) { if (target === 'gloves') return 'Gloves'; if (target === 'knife') return knifeTitle(knife) || 'Default Knife'; return weaponById(target)?.name || target; }
// The finishes a gun or the knife may take: [{ id, name, rarity, color, wear: [lo, hi], fb, icon }] (CS2's when this
// computer imported them, else the built-in set), best rarity first. The knife: only the finishes CS2 makes for it
// (a default knife takes none of CS2's: the built-in set).
export function finishesFor(target, knife, man = skinManifest()) {
  let L = [];
  if (man && target === 'knife' && isStarKnife(knife)) L = Object.entries(man.knives || {}).filter(([, f]) => f.models?.[knife]).map(([k, f]) => ({ id: 'cs2k:' + k, name: f.name || k, rarity: f.rarity || '', wear: f.wear || [0, 1], fb: f.fbId || 'none' }));
  else if (man && target !== 'knife') L = Object.entries(man.weapons?.[target]?.finishes || {}).map(([k, f]) => ({ id: 'cs2:' + k, name: f.name || k, rarity: f.rarity || '', wear: f.wear || [0, 1], fb: f.fbId || 'none' }));
  if (!L.length) L = Object.entries(FINISHES).filter(([id]) => id !== 'none').map(([id, f]) => ({ id, name: f.name, rarity: f.rarity || '', wear: f.wear || [0, 1], fb: id, builtin: true }));
  for (const f of L) { f.color = rarityColor(f.rarity); f.icon = f.builtin ? null : skinIconURL(skinModel(target, knife), f.id); }
  return L.sort((a, b) => rk(a.rarity) - rk(b.rarity) || a.name.localeCompare(b.name));
}
// Gloves: the types (Sport, Driver …) and a type's finishes, as [{ id: 'cs2g:<kit>', name, rarity, color, wear, icon }].
export const gloveTypes = () => gloveManifest() ? gloveTypeList() : [];
export const gloveList = type => gloveFinishes(type).map(f => ({ id: 'cs2g:' + f.kit, name: f.name, rarity: f.rarityName || f.rarity || '', color: RARITY_COLOR[f.rarity] || rarityColor(f.rarityName), wear: f.wearRange || [.06, .8], icon: gloveIconURL(f.kit), type: f.type }));
export const gloveOf = rec => typeof rec?.finish === 'string' && rec.finish.startsWith('cs2g:') ? gloveFinish(rec.finish.slice(5)) : null;
// The picture of what a target wears (null: none — the screen draws GD's own icon).
export function wornIcon(target, rec, knife) {
  if (!rec?.finish) return null;
  if (target === 'gloves') { const g = gloveOf(rec); return g ? gloveIconURL(rec.finish.slice(5)) : null; }
  return skinIconURL(skinModel(target, knife), rec.finish);
}
// What a target wears, described: { name, rarity, color, wear range } (Default when nothing or unknown).
export function wornInfo(target, rec, knife) {
  if (!rec?.finish || rec.finish === 'none') return { name: 'Default', rarity: target === 'knife' && isStarKnife(knife) ? '★ Covert' : 'Stock', color: STOCK_RC, wear: [0, 1] };
  if (target === 'gloves') { const g = gloveOf(rec); return g ? { name: g.name, rarity: g.rarityName || '', color: RARITY_COLOR[g.rarity] || STOCK_RC, wear: g.wearRange || [.06, .8] } : { name: 'Unknown gloves', rarity: '', color: STOCK_RC, wear: [0, 1] }; }
  const f = finishesFor(target, knife).find(x => x.id === rec.finish); return f ? { name: f.name, rarity: f.rarity, color: f.color, wear: f.wear } : { name: FINISHES[rec.fb]?.name || 'Unknown finish', rarity: '', color: STOCK_RC, wear: [0, 1] };
}
const wearNameOf = w => w < .07 ? 'Factory New' : w < .15 ? 'Minimal Wear' : w < .38 ? 'Field-Tested' : w < .45 ? 'Well-Worn' : 'Battle-Scarred';   // (skins.js wearName: CS2's ranges)
// A built-in finish's swatch (GD's own colours: no picture).
const swatch = f => { const c = FINISHES[f.fb]?.colors || []; return `<i class="sw" style="background:${c.length ? `linear-gradient(135deg,${c.map(esc).join(',')})` : '#555'}"></i>`; };
const pic = (f, cls = '') => f.icon ? `<img class="${cls}" src="${esc(f.icon)}" alt="" loading="lazy" draggable="false">` : swatch(f);

// The panel: s = { target, knife, rec (worn), gloveType, defaultIcon (GD's own picture of the bare item), q }.
export function skinsPanelHTML(s) {
  const { target, knife, rec } = s, on = rec?.finish && rec.finish !== 'none' ? rec.finish : '', info = wornInfo(target, rec, knife);
  let head = '', list = [];
  if (target === 'knife') head = `<div class="lk-kn" role="list">${KNIFE_IDS.map(k => `<button class="lk-k${k === knife ? ' on' : ''}" data-lk-knife="${k}">${esc(k === 'default' ? 'Default Knife' : knifeTitle(k))}</button>`).join('')}</div>`;
  if (target === 'gloves') { const types = gloveTypes(), gt = s.gloveType || gloveOf(rec)?.type || types[0]?.id || '';
    head = types.length ? `<div class="lk-kn" role="list">${types.map(t => `<button class="lk-k${t.id === gt ? ' on' : ''}" data-lk-gtype="${esc(t.id)}">★ ${esc(t.name)} <small>${t.count}</small></button>`).join('')}</div>` : '';
    list = gt ? gloveList(gt) : []; }
  else list = finishesFor(target, knife);
  const q = (s.q || '').trim().toLowerCase(); if (q) list = list.filter(f => f.name.toLowerCase().includes(q));
  const none = target === 'gloves' && !gloveTypes().length ? '<p class="lk-note">No CS2 gloves imported on this computer (File → Import CS2 gloves): your agent\'s own gloves are worn.</p>' : '';
  const def = `<button class="lk-tile${on ? '' : ' on'}" data-lk-finish="" title="Default"><i class="bg"></i>${s.defaultIcon ? `<img src="${esc(s.defaultIcon)}" alt="" draggable="false">` : '<i class="sw" style="background:#3a3f44"></i>'}<i class="rb" style="background:${STOCK_RC}"></i><span class="nm">Default</span><span class="ra">${target === 'gloves' ? "The agent's own" : 'Stock'}</span>${on ? '' : '<i class="ck"></i>'}</button>`;
  const tiles = def + list.map(f => `<button class="lk-tile${f.id === on ? ' on' : ''}" data-lk-finish="${esc(f.id)}" title="${esc(targetName(target, knife) + ' | ' + f.name + (f.rarity ? ' · ' + f.rarity : ''))}"><i class="bg"></i>${pic(f)}<i class="rb" style="background:${esc(f.color)}"></i><span class="nm">${esc(f.name)}</span><span class="ra" style="color:${esc(f.color)}">${esc(f.rarity)}</span>${f.id === on ? '<i class="ck"></i>' : ''}</button>`).join('');
  const big = on ? (wornIcon(target, rec, knife) || null) : s.defaultIcon || null, w = +rec?.wear || 0;
  const wears = on ? wearChoices(info.wear).map(c => `<button class="lk-w${w >= c.from && w < c.to ? ' on' : ''}" data-lk-wear="${c.wear}" title="${esc(c.name)}">${esc(c.name)} <small>${esc(c.short)}</small></button>`).join('') : '';
  return `<div class="lk"><div class="lk-bar"><button class="lk-back" data-lk-act="back">‹ Items</button><b class="lk-t">${esc(targetName(target, knife))}</b><span class="lk-c">${list.length} finish${list.length === 1 ? '' : 'es'}</span><span class="sp"></span><input class="lk-q" data-lk-q type="search" placeholder="Search" value="${esc(s.q || '')}" aria-label="Search finishes"></div>`
    + `<div class="lk-body"><div class="lk-prev" style="--rc:${esc(info.color)}"><div class="lk-big">${big ? `<img src="${esc(big)}" alt="" draggable="false">` : on ? swatch({ fb: rec.fb }) : ''}</div><i class="rb" style="background:${esc(info.color)}"></i>`
    + `<div class="lk-nm">${esc(targetName(target, knife))}${on ? ' | ' + esc(info.name) : ''}</div><div class="lk-ra" style="color:${esc(info.color)}">${esc(info.rarity)}${on ? ' · ' + esc(wearNameOf(w)) + ` (${esc(WEAR_SHORT[wearNameOf(w)])}) <small>${w.toFixed(4)}</small>` : ''}</div>`
    + (wears ? `<div class="lk-ws">${wears}</div>` : '') + `<p class="lk-hint">Equipped at once · used in first and third person, on the guns you drop, and seen by everyone in your LAN game.</p></div>`
    + `<div class="lk-right">${head}${none}<div class="lk-grid" role="list">${tiles}</div></div></div></div>`;
}

export const SKINS_CSS = `
#gd-loadout .lo-row img.sk{height:86%}#gd-loadout .lo-row[data-lo-row=knife],#gd-loadout .lo-row[data-lo-row=gloves]{cursor:pointer}
#gd-loadout .lo-slot .bs{position:absolute;right:${u(3)};top:${u(3)};width:${u(18)};height:${u(18)};opacity:0;background:var(--tc);-webkit-mask:var(--bm) center/contain no-repeat;mask:var(--bm) center/contain no-repeat;transition:opacity .15s}
#gd-loadout .lo-slot:hover .bs,#gd-loadout .lo-slot.sel .bs{opacity:.85}#gd-loadout .lo-slot .rb.sk{height:${u(3)}}
#gd-loadout .lo-nav .lo-fin{margin:0;padding:${u(4)} ${u(10)};border:1px solid var(--tc);border-radius:${u(3)};background:rgba(0,0,0,.4);color:var(--tc);font:700 ${u(14)} ${F};text-transform:uppercase;cursor:pointer}#gd-loadout .lo-nav .lo-fin:hover{background:var(--tc);color:#000}
#gd-loadout .lk{flex:1;min-height:0;display:flex;flex-direction:column}
#gd-loadout .lk-bar{flex:none;display:flex;align-items:center;gap:${u(14)};height:${u(44)};margin:0 ${u(16)}}
#gd-loadout .lk-back{margin:0;padding:${u(4)} ${u(10)};border:1px solid rgba(255,255,255,.15);border-radius:${u(3)};background:rgba(0,0,0,.45);font:500 ${u(15)} ${F};cursor:pointer}#gd-loadout .lk-back:hover{background:rgba(255,255,255,.1)}
#gd-loadout .lk-t{font:700 ${u(20)} ${FC};font-stretch:condensed;text-transform:uppercase;color:#fff}#gd-loadout .lk-c{color:rgb(161,161,161);font-size:${u(14)}}#gd-loadout .lk .sp{flex:1}
#gd-loadout .lk-q{width:${u(220)};height:${u(30)};padding:0 ${u(8)};border:1px solid rgba(255,255,255,.12);border-radius:${u(3)};background:rgba(0,0,0,.45);color:#fff;font:400 ${u(15)} ${F};user-select:text;-webkit-user-select:text}
#gd-loadout .lk-body{flex:1;min-height:0;display:flex;gap:${u(16)};padding:0 ${u(16)} ${u(16)}}
#gd-loadout .lk-prev{position:relative;flex:none;width:${u(380)};display:flex;flex-direction:column;padding:${u(10)};box-sizing:border-box;background:linear-gradient(rgba(60,60,60,.6),rgba(20,20,20,.6));border:1px solid rgba(255,255,255,.08)}
#gd-loadout .lk-big{flex:1;min-height:${u(80)};display:flex;align-items:center;justify-content:center;background:radial-gradient(ellipse at 50% 60%,color-mix(in srgb,var(--rc) 30%,transparent),transparent 70%)}
#gd-loadout .lk-big img{max-width:100%;max-height:100%;object-fit:contain;filter:drop-shadow(0 ${u(6)} ${u(8)} rgba(0,0,0,.6))}#gd-loadout .lk-big .sw{width:70%;height:50%}
#gd-loadout .lk-prev>.rb{position:static;height:${u(4)};margin:${u(6)} 0}
#gd-loadout .lk-nm{font:700 ${u(18)} ${F};color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#gd-loadout .lk-ra{font:400 ${u(14)} ${F}}#gd-loadout .lk-ra small{color:#999;font-family:${FM}}
#gd-loadout .lk-ws{display:flex;flex-wrap:wrap;gap:${u(4)};margin-top:${u(8)}}#gd-loadout .lk-w{margin:0;padding:${u(3)} ${u(7)};border:1px solid rgba(255,255,255,.15);border-radius:${u(3)};background:rgba(0,0,0,.4);font:400 ${u(12)} ${F};cursor:pointer}#gd-loadout .lk-w.on{border-color:var(--rc);color:#fff;background:rgba(255,255,255,.12)}
#gd-loadout .lk-hint{margin:${u(8)} 0 0;font:400 ${u(12)}/1.3 ${F};color:#888}
#gd-loadout .lk-right{flex:1;min-width:0;display:flex;flex-direction:column}
#gd-loadout .lk-kn{flex:none;display:flex;flex-wrap:wrap;gap:${u(4)};margin-bottom:${u(8)}}#gd-loadout .lk-k{margin:0;padding:${u(4)} ${u(10)};border:1px solid rgba(255,255,255,.12);border-radius:${u(3)};background:rgba(0,0,0,.45);font:500 ${u(14)} ${F};cursor:pointer}#gd-loadout .lk-k:hover{background:rgba(255,255,255,.1)}#gd-loadout .lk-k.on{background:var(--tc);border-color:var(--tc);color:#000}#gd-loadout .lk-k small{opacity:.6}
#gd-loadout .lk-note{margin:0 0 ${u(8)};color:#aaa;font-size:${u(14)}}
#gd-loadout .lk-grid{flex:1;min-height:0;overflow-y:auto;display:flex;flex-wrap:wrap;align-content:flex-start;scrollbar-width:thin}
#gd-loadout .lk-tile{position:relative;flex:none;width:${u(184)};height:${u(170)};margin:0;padding:0 ${u(9)};border:0;background:none;color:#fff;text-align:left;cursor:pointer}
#gd-loadout .lk-tile .bg{position:absolute;left:${u(9)};right:${u(9)};top:0;height:${u(112)};box-sizing:border-box;border:1px solid rgba(0,0,0,.25);background:linear-gradient(rgba(75,75,75,.75),rgba(175,175,175,.75));transition:box-shadow .2s}
#gd-loadout .lk-tile:hover .bg{box-shadow:0 ${u(2)} ${u(8)} ${u(2)} rgba(0,0,0,.5)}#gd-loadout .lk-tile.on .bg{border:${u(2)} solid #fff}
#gd-loadout .lk-tile img,#gd-loadout .lk-tile .sw{position:absolute;left:${u(15)};top:${u(6)};width:calc(100% - ${u(30)});height:${u(100)};object-fit:contain;pointer-events:none;transition:transform .15s}#gd-loadout .lk-tile .sw{left:${u(30)};top:${u(26)};width:calc(100% - ${u(60)});height:${u(60)};border-radius:${u(4)}}#gd-loadout .lk-tile:hover img{transform:translateY(${u(-3)})}
#gd-loadout .lk-tile .rb{left:${u(9)};right:${u(9)};top:${u(112)};bottom:auto;height:${u(5)}}
#gd-loadout .lk-tile .nm{position:absolute;left:${u(9)};right:${u(9)};top:${u(121)};font:400 ${u(14)}/1.25 ${F};white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-shadow:1px 1px 4px #000}
#gd-loadout .lk-tile .ra{position:absolute;left:${u(9)};right:${u(9)};top:${u(140)};font:400 ${u(12)}/1.2 ${F};color:#aaa;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#gd-loadout .lk-tile .ck{position:absolute;right:${u(14)};top:${u(6)};width:${u(16)};height:${u(16)};border-radius:50%;border:1px solid #fff;background:radial-gradient(circle,#fff 0 45%,#fff0 55%)}
`;
