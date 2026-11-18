// CS2's LOADOUT screen (main menu → Loadout; CS2's top-nav tab, panorama/layout/loadout_grid.vxml + .vcss + .vts, read
// with the b8 research: gd-plans/b8/spec.md §2) — reimplemented, no Valve file shipped. Per side (T / CT) the guns in each
// loadout slot: STARTING PISTOL (secondary0) · OTHER PISTOLS (secondary1–4) · MID-TIER (smg0–4) · RIFLES (rifle0–4), with
// the fixed EQUIPMENT and GRENADES columns either side; the two team sections overlap in the middle (CT at −308, T at
// +308), the selected one's grid in front, the other side's agent dimmed beside it. Below, the item list: that side's
// guns for a slot group (weapons-data.js slotChoices — CS2's items_game flexible_loadout_group rules).
//   Equip, as CS2: drag a gun (from the list, or from a slot) onto a slot — every slot that may hold it gets the dashed
// team-colour border; a gun already in another slot of that side swaps with the slot's old one (gd-loadout-store.js
// setSlot → weapons-data withSlot). GD's fallback for the keyboard, touch and slow machines: click a slot, then a gun in
// the list (or a gun, then a slot). Q switches the side; arrows move between the controls; Esc clears a choice first.
// Changes save at once (CS2: no Save button) — the buy menu shows exactly this loadout and the host sells only it.
//   Static DOM, rebuilt only on a change (a few dozen nodes); a drag moves one transformed element; the agents are one
// cached portrait per side (gd-team-art.js, passed in) — no 3D view and nothing per frame (cheap on Low).
import { LOADOUT_KEYS, LOADOUT_GROUPS, slotChoices, slotGroup, weaponById } from './weapons-data.js';
import { loadSlots, setSlot as storeSet, onSlots, buySwapEnabled, setBuySwap } from './gd-loadout-store.js';
import { F, FC, FM, ownGearMask } from './gd-buymenu-view.js';
import { cs2Icon, cs2UiIcon, cs2Name, loadCs2Ui, onCs2Ui } from './gd-cs2-ui.js';
import { equipIcon, loadEquipIcons } from './gd-equip-icons.js';   // (1.9.2 ITEM 17: CS2's equipment icons for the stock items)
// (skins: the finishes panel — gd-loadout-skins.js; your choices — gd-skin-prefs.js; the imported catalogues)
import { skinsPanelHTML, SKINS_CSS, wornIcon, wornInfo, finishesFor, gloveOf, targetName } from './gd-loadout-skins.js';
import { loadMySkins, setMySkin, setMyKnife, myKnife, onMySkins, skinRecord, gloveRecord } from './gd-skin-prefs.js';
import { loadSkinManifest, onSkinManifest } from './skin-textures.js';
import { loadGloveManifest, onGloves } from './glove-assets.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const u = n => `calc(${n}*var(--u))`;
// CS2's team colours (csgostyles t-color / ct-color) and the sections' gradients and borders (loadout_grid.vcss).
export const LO_TEAM = {
  ct: { color: 'rgb(150,200,250)', grad: 'rgba(29,86,135,.422)', grad0: 'rgba(5,66,120,0)', border: 'rgba(48,147,234,.679)', label: 'Equip CT', x: -308 },
  t: { color: '#eabe54', grad: 'rgba(100,81,6,.5)', grad0: 'rgba(100,81,6,0)', border: 'rgba(214,180,45,.562)', label: 'Equip T', x: 308 },
};
// The list's group filter (CS2 #id-loadout-filter-group, the gun groups GD has) and the slot groups' titles.
export const LO_GROUPS = [['all', 'All Items'], ['s0', 'Starting Pistol'], ['secondary', 'Other Pistols'], ['smg', 'Mid-Tier'], ['rifle', 'Rifles']];
export const LO_ALL_OF = { secondary: 'All Other Pistols', smg: 'All Mid-tier', rifle: 'All Rifles' };   // (inv_filter_all_*)
const GROUP_KEYS = { s0: ['s0'], ...LOADOUT_GROUPS };
// The fixed columns (not editable: hittest false in CS2). T has no Defuse Kit (equipment3 empty, BTeamHasIconForSlot).
export const loEquipment = team => ['kevlar', 'helmet', 'zeus', team === 'ct' ? 'kit' : null];
export const loGrenades = team => ['flash', 'smoke', 'he', team === 't' ? 'molotov' : 'incendiary', 'decoy'];
// GD's own grenade silhouettes for the skinny slots when CS2's icons are not imported (our drawings).
const NADE_SIL = { flash: ['0 0 14 20', 'M4 0h6v3H4zM3 3h8v17H3z'], smoke: ['0 0 14 20', 'M4 0h6v3H4zM2 3h10v17H2z'], he: ['0 0 16 20', 'M6 0h4v3H6zM8 4a8 8 0 1 1-.01 0z'],
  molotov: ['0 0 12 22', 'M5 0h2v5H5zM4 5h4v2l3 3v12H1V10l3-3z'], incendiary: ['0 0 12 20', 'M4 0h4v2H4zM2 2h8l1 2v16H1V4z'], decoy: ['0 0 14 20', 'M5 0h4v2H5zM2 2h10v18H2z'] };
const silMask = id => NADE_SIL[id] ? `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='${NADE_SIL[id][0]}'><path fill='#fff' d='${NADE_SIL[id][1]}'/></svg>`)}")` : null;
const svgMask = (vb, d) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='${vb}'><path fill='#fff' fill-rule='evenodd' d='${d}'/></svg>`)}")`;
// Our own small icons for the controls (CS2's filter / filter_line / cancel / sort when imported).
const OWN_UI = { filter: svgMask('0 0 16 16', 'M1 2h14l-5.5 6.5V14l-3-1.5V8.5z'), filter_line: svgMask('0 0 16 16', 'M1 2h14l-5.5 6.5V14l-3-1.5V8.5zM3.6 3.3l4.2 5v3.4l.4.2V8.3l4.2-5z'), cancel: svgMask('0 0 16 16', 'M3.4 2 8 6.6 12.6 2 14 3.4 9.4 8l4.6 4.6-1.4 1.4L8 9.4 3.4 14 2 12.6 6.6 8 2 3.4z'),
  sort: svgMask('0 0 16 16', 'M4 1l3.5 4H5v10H3V5H.5zM12 15l-3.5-4H11V1h2v10h2.5z'), gloves: svgMask('0 0 20 20', 'M5 19v-5L2 9l1.4-1.2L6 10V2.5a1.2 1.2 0 0 1 2.4 0V8h.6V1.5a1.2 1.2 0 0 1 2.4 0V8h.6V2.5a1.2 1.2 0 0 1 2.4 0V9h.6V4.5a1.2 1.2 0 0 1 2.4 0V13l-2 6z'),
  brush: svgMask('0 0 20 20', 'M17.6 1.2 19 2.6 10.4 12.6 7.6 9.8zM6.6 10.8l2.8 2.8c-.2 2.8-2.4 5.2-6.6 5.2-1.2 0-2.2-.3-2.8-.6 1.6-.8 1.8-2 2-3.6.3-2.2 2.2-3.8 4.6-3.8z'),
  agent: svgMask('0 0 20 20', 'M10 1a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM2 19c0-5 3.5-8 8-8s8 3 8 8z'), music: svgMask('0 0 20 20', 'M7 3l11-2v13a3 3 0 1 1-2-2.8V5.4L9 6.7V16a3 3 0 1 1-2-2.8z'), c4: svgMask('0 0 22 16', 'M1 3h20v12H1zM3 5v4h7V5zM12 5v2h7V5zM12 9v2h7V9zM3 11v2h16v-2zM6 0h2v3H6z') };
const uiMask = n => { const c = cs2UiIcon(n); return c ? `url('${c}')` : OWN_UI[n] || null; };
const gearMask = id => { const c = equipIcon(id) || cs2Icon(id); return c ? `url('${c}')` : ownGearMask(id) || silMask(id); };
export const loImg = id => new URL(`./icons/w-${id}.png`, import.meta.url).href;   // (the coloured renders: tools/render-weapon-icons.mjs)
// (1.9.2 ITEM 17) A stock item's picture: CS2's equipment icon when this computer imported one (gd-equip-icons.js; the
// owner's ask — every weapon icon CS2's panorama SVG), else GD's render. A skinned item keeps its finish's picture.
export const loPic = (id, opts) => equipIcon(id, opts) || loImg(id);
const picCls = (id, opts) => equipIcon(id, opts) ? 'cs2' : '';
const STOCK = '#b0c3d9';   // (a stock item's rarity bar: L — CS2's colour for default items not read)
const nameOf = id => cs2Name(id) || weaponById(id)?.name || ({ kevlar: 'Kevlar Vest', helmet: 'Kevlar + Helmet', kit: 'Defuse Kit', zeus: 'Zeus x27' })[id] || id;

// ── pure helpers (tests/gd-loadout-view.mjs) ──
// Every slot of a side that may hold a gun (CS2 UpdateValidDropTargets → LoadoutAPI.CanEquipItemInSlot).
export const loTargets = (team, id) => LOADOUT_KEYS.filter(k => slotChoices(k, team).includes(id));
// The list for a side and a group ('all' = every loadout gun of the side), one gun ('def') or all; sorted.
export function loList(team, group = 'all', def = '', sort = 'group') {
  const keys = group === 'all' ? LOADOUT_KEYS : GROUP_KEYS[group] || [], ids = [...new Set(keys.flatMap(k => slotChoices(k, team)))].filter(id => !def || id === def);
  const gi = id => ['s0', 'secondary', 'smg', 'rifle'].indexOf(slotGroup(LOADOUT_KEYS.find(k => slotChoices(k, team).includes(id))));
  const nm = id => weaponById(id)?.name || id, pr = id => weaponById(id)?.price || 0;
  return ids.sort(sort === 'name' ? (a, b) => nm(a).localeCompare(nm(b)) : sort === 'price' ? (a, b) => pr(a) - pr(b) || nm(a).localeCompare(nm(b)) : (a, b) => gi(a) - gi(b) || nm(a).localeCompare(nm(b)));
}

export const LOADOUT_CSS = `
#gd-loadout{--u:min(calc(100vh/1080),calc(100vw/1920));position:fixed;inset:0;z-index:95;background:rgba(0,0,0,.75);color:#ccc;font:400 ${u(14)} ${F};user-select:none;-webkit-user-select:none;overflow:hidden;touch-action:none}#gd-loadout[hidden]{display:none}
body.gd-lo-open #start-screen .ss-wrap,body.gd-lo-open #gd-menu,body.gd-lo-open #resume-hint,body.gd-lo-open #gd-tl,body.gd-lo-open #ar-look{visibility:hidden}body.in-game:not(.at-start) #gd-loadout{background:rgba(0,0,0,.88)}body.in-game.gd-lo-open:not(.at-start) #gd-hud,body.in-game.gd-lo-open:not(.at-start) #ar-top{visibility:hidden}
#gd-loadout::before{content:'';position:absolute;inset:0;background:var(--gd-cs2-dots,none) 0 0/${u(360)} ${u(360)};opacity:.01;pointer-events:none}
#gd-loadout button{font-family:inherit;color:inherit;-webkit-tap-highlight-color:transparent}#gd-loadout button:focus-visible{outline:2px solid #fff;outline-offset:-2px}
#gd-loadout .lo-top{position:absolute;left:0;right:0;top:0;height:${u(64)};display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.35);border-bottom:1px solid rgba(255,255,255,.08)}
#gd-loadout .lo-tab{height:100%;display:flex;align-items:center;padding:0 ${u(18)};font:700 ${u(24)} ${FC};font-stretch:condensed;letter-spacing:.02em;text-transform:uppercase;color:#fff;box-shadow:inset 0 ${u(-2)} 0 #fff}
#gd-loadout .lo-hint{position:absolute;left:${u(24)};top:50%;transform:translateY(-50%);font:400 ${u(14)} ${F};color:rgb(161,161,161);white-space:nowrap}
#gd-loadout .lo-saved{position:absolute;right:${u(200)};top:50%;transform:translateY(-50%);font:700 ${u(16)} ${FC};text-transform:uppercase;color:#fff;opacity:0;transition:opacity .6s}#gd-loadout .lo-saved.on{opacity:.8;transition:opacity .1s}
#gd-loadout .lo-back{position:absolute;right:${u(20)};top:50%;transform:translateY(-50%);margin:0;padding:${u(10)} ${u(12)} ${u(8)};border:0;border-radius:${u(3)};background:linear-gradient(270deg,#00000000,#00000010);font:700 ${u(22)}/1 ${FC};font-stretch:condensed;text-transform:uppercase;color:#fff;cursor:pointer;transition:background-color .2s}#gd-loadout .lo-back:hover{background-color:rgba(255,255,255,.05)}
#gd-loadout .lo-main{position:absolute;left:0;right:0;top:${u(64)};bottom:0;display:flex;flex-direction:column}
#gd-loadout .lo-slots{position:relative;flex:none;height:56%;width:100%;background:rgba(0,0,0,.25);border-bottom:1px solid rgba(255,255,255,.1);margin-bottom:${u(8)};overflow:hidden}
#gd-loadout .lo-team{position:absolute;top:0;bottom:0;left:50%;width:${u(1284)};margin-left:${u(-642)};display:flex;z-index:1;--tc:${LO_TEAM.ct.color};transition:background-color .25s,border-color .25s}
#gd-loadout .lo-team.ct{transform:translateX(${u(LO_TEAM.ct.x)});flex-direction:row;background:linear-gradient(to left,${LO_TEAM.ct.grad},${LO_TEAM.ct.grad} 75%,${LO_TEAM.ct.grad0});border-right:${u(4)} solid ${LO_TEAM.ct.border}}
#gd-loadout .lo-team.t{--tc:${LO_TEAM.t.color};transform:translateX(${u(LO_TEAM.t.x)});flex-direction:row-reverse;background:linear-gradient(to right,${LO_TEAM.t.grad},${LO_TEAM.t.grad} 75%,${LO_TEAM.t.grad0});border-left:${u(4)} solid ${LO_TEAM.t.border}}
#gd-loadout .lo-team.on{z-index:2}#gd-loadout .lo-team.off{background:none;border-color:transparent}
#gd-loadout .lo-btn{position:relative;flex:none;width:${u(620)};height:100%}#gd-loadout .lo-team.off .lo-btn{cursor:pointer}
#gd-loadout .lo-agent{position:absolute;top:0;bottom:0;width:${u(332)};display:flex;align-items:flex-end;justify-content:center;overflow:hidden;transition:opacity .25s,filter .25s;pointer-events:none}
#gd-loadout .ct .lo-agent{right:0}#gd-loadout .t .lo-agent{left:0}
#gd-loadout .lo-agent img{width:100%;height:100%;object-fit:contain;object-position:50% 100%}#gd-loadout .lo-agent .ag-sil{height:82%;color:var(--tc);opacity:.32}
#gd-loadout .lo-team.off .lo-agent{opacity:.5;filter:brightness(.5)}#gd-loadout .lo-team.off .lo-btn:hover .lo-agent{opacity:.6;filter:brightness(.8)}
#gd-loadout .lo-pill{position:absolute;top:${u(16)};transform:translateX(-50%);z-index:3;margin:0;padding:${u(4)} ${u(8)};border:1px solid var(--tc);border-radius:${u(3)};background:var(--tc);font:italic 700 ${u(20)}/1.1 ${F};text-transform:uppercase;white-space:nowrap;color:#000;cursor:pointer}
#gd-loadout .ct .lo-pill{left:${u(620 - 166)}}#gd-loadout .t .lo-pill{left:${u(166)}}
#gd-loadout .lo-team.off .lo-pill{background:none;color:var(--tc);opacity:.3}#gd-loadout .lo-team.ct.off .lo-pill{opacity:.8}#gd-loadout .lo-team.off .lo-btn:hover .lo-pill{opacity:.6}
#gd-loadout .lo-rows{position:absolute;top:50%;transform:translateY(-50%);z-index:2;display:flex;flex-direction:column;transition:opacity .25s}
#gd-loadout .ct .lo-rows{right:${u(268)}}#gd-loadout .t .lo-rows{left:${u(268)}}#gd-loadout .lo-team.off .lo-rows{opacity:.3}
#gd-loadout .lo-row{position:relative;display:flex;align-items:center;justify-content:center;width:${u(64)};height:${u(64)};margin:0 0 ${u(5)};padding:0;border:0;background:rgba(0,0,0,.25);transition:background-color .15s;cursor:default}
#gd-loadout .lo-row:hover{background:rgba(205,205,205,.25)}#gd-loadout .lo-row[data-lo-row=music],#gd-loadout.lo-kn .lo-row[data-lo-row=knife]{cursor:pointer}
#gd-loadout .lo-row img{width:100%;height:73%;object-fit:contain}
#gd-loadout img.cs2{box-sizing:border-box;padding:5% 9%;filter:drop-shadow(0 1px 1px #0008)}#gd-loadout .lo-row .ic{width:62%;height:62%;background:#fff;opacity:.8;-webkit-mask:var(--m) center/contain no-repeat;mask:var(--m) center/contain no-repeat}
#gd-loadout .rb{position:absolute;left:0;right:0;bottom:0;height:${u(2)};background:${STOCK}}
#gd-loadout .lo-grid{flex:none;display:flex;align-items:center;width:${u(664)};height:100%;transition:opacity .25s,visibility .25s}#gd-loadout .lo-team.off .lo-grid{opacity:0;visibility:hidden}
#gd-loadout .lo-col{flex:none;display:flex;flex-direction:column;width:${u(160)};height:${u(528)};margin:0 ${u(8)}}
#gd-loadout .lo-col.sk{width:${u(60)};margin:0}#gd-loadout .lo-col.c0{margin-left:${u(8)}}#gd-loadout .lo-col.c4{margin-right:${u(8)}}
#gd-loadout .lo-ct{flex:none;display:flex;align-items:center;width:100%;height:${u(22)};margin:0;padding:0;border:0;background:none;font:400 ${u(18)}/${u(22)} ${FC};font-stretch:condensed;text-transform:uppercase;text-align:left;white-space:nowrap;color:var(--tc);cursor:pointer;transition:background-color .25s,color .25s}
#gd-loadout .lo-ct .fl{flex:none;width:${u(14)};height:${u(14)};margin-right:${u(6)};background:currentColor;-webkit-mask:var(--fl) center/contain no-repeat;mask:var(--fl) center/contain no-repeat}
#gd-loadout .lo-ct:hover{color:#fff}#gd-loadout .lo-ct.on{background:var(--tc);color:#000}#gd-loadout .lo-ct.on .fl{-webkit-mask-image:var(--fi);mask-image:var(--fi)}
#gd-loadout .lo-ct.dis{justify-content:center;color:#000;opacity:.5;cursor:default;overflow:visible}html:not(.gd-cs2-font) #gd-loadout .lo-ct.dis{font-size:${u(13)};letter-spacing:-.01em}
#gd-loadout .lo-slot{position:relative;display:block;flex:0 1 ${u(98)};width:100%;height:${u(98)};min-height:0;margin:0 0 ${u(6)};padding:0;border:0;background:rgba(0,0,0,.25);cursor:grab;transition:background-color .15s}
#gd-loadout .lo-col.c1 .lo-slot{flex-basis:${u(93)};height:${u(93)}}#gd-loadout .lo-slot.end{margin-bottom:0}
#gd-loadout .lo-slot .im{position:absolute;left:${u(6)};right:${u(6)};top:${u(4)};width:calc(100% - ${u(12)});height:calc(100% - ${u(18)});object-fit:contain;transition:transform .15s,filter .15s,opacity .15s;pointer-events:none}
#gd-loadout .lo-slot:hover{background:rgba(143,143,143,.144)}#gd-loadout .lo-slot:hover .im{transform:translateY(${u(-6)});filter:brightness(1.6) drop-shadow(${u(-3)} ${u(6)} ${u(6)} rgba(0,0,0,.2))}
#gd-loadout .lo-slot .nm,#gd-loadout .lo-slot .pr{position:absolute;bottom:${u(4)};font:400 ${u(12)}/1 ${F};white-space:nowrap;opacity:0;transition:opacity .15s;pointer-events:none}
#gd-loadout .lo-slot .nm{right:${u(4)};color:var(--tc)}#gd-loadout .lo-slot .pr{left:${u(4)};font-family:${FM};font-variant-numeric:tabular-nums;color:#ccc}
#gd-loadout .lo-col:hover .nm,#gd-loadout .lo-col:hover .pr,#gd-loadout .lo-slot.sel .nm,#gd-loadout .lo-slot.sel .pr,#gd-loadout .lo-slot:focus-visible .nm{opacity:.7}
#gd-loadout .lo-slot .fi{position:absolute;left:0;top:${u(2)};display:none;width:${u(20)};height:${u(20)};background:var(--tc);opacity:.8;-webkit-mask:var(--fi) center/${u(14)} ${u(14)} no-repeat;mask:var(--fi) center/${u(14)} ${u(14)} no-repeat}
#gd-loadout .lo-slot.sel .fi{display:block}#gd-loadout .lo-slot.sel{box-shadow:inset 0 0 0 1px var(--tc)}
#gd-loadout .lo-slot.away{background:rgba(0,0,0,.7)}#gd-loadout .lo-slot.away .im{filter:saturate(.6) brightness(.2);opacity:.4}
#gd-loadout .lo-slot.ok{outline:${u(2)} dashed var(--tc);outline-offset:${u(-2)};box-shadow:inset 0 0 ${u(12)} rgba(26,26,26,.404)}#gd-loadout .lo-slot.ok.enter{background:rgba(0,0,0,.7)}#gd-loadout .lo-slot.ok.enter .im{opacity:.3}
#gd-loadout .lo-slot.drop .im,#gd-loadout .lo-slot.old .im{animation:loDrop .2s ease-out}@keyframes loDrop{0%{filter:brightness(5);transform:scale(1.2)}100%{filter:brightness(1);transform:scale(1)}}
#gd-loadout .lo-sk{flex:1 1 0;min-height:0;display:flex;align-items:center;justify-content:center;margin:0 0 ${u(6)};background:rgba(0,0,0,.15)}#gd-loadout .lo-sk.end{margin-bottom:0}
#gd-loadout .lo-sk .ic{width:76%;height:44%;background:rgba(0,0,0,.963);opacity:.6;-webkit-mask:var(--m) center/contain no-repeat;mask:var(--m) center/contain no-repeat}
#gd-loadout .lo-inv{flex:1;min-height:0;display:flex;flex-direction:column}
#gd-loadout .lo-nav{flex:none;display:flex;align-items:center;gap:${u(10)};height:${u(44)};margin:0 ${u(16)}}
#gd-loadout .lo-nav .ico{flex:none;width:${u(16)};height:${u(16)};background:#ccc;-webkit-mask:var(--m) center/contain no-repeat;mask:var(--m) center/contain no-repeat}
#gd-loadout .lo-nav select{height:${u(30)};padding:0 ${u(8)};border:1px solid rgba(255,255,255,.12);border-radius:${u(3)};background:rgba(0,0,0,.45);color:#fff;font:500 ${u(16)} ${F};cursor:pointer}#gd-loadout .lo-nav select[hidden]{display:none}
#gd-loadout .lo-nav .clr{display:flex;align-items:center;gap:${u(6)};margin:${u(4)} ${u(8)};padding:0;border:0;background:none;color:#ccc;font:400 ${u(14)} ${F};cursor:pointer}#gd-loadout .lo-nav .clr .ico{width:${u(18)};height:${u(18)}}#gd-loadout .lo-nav .clr:hover{color:#fff}#gd-loadout .lo-nav .clr[hidden]{display:none}
#gd-loadout .lo-nav .sp{flex:1}#gd-loadout .lo-nav label{display:flex;align-items:center;gap:${u(6)};font:400 ${u(14)} ${F};color:rgb(161,161,161);cursor:pointer;white-space:nowrap}
#gd-loadout .lo-list{flex:1;min-height:0;overflow-y:auto;display:flex;flex-wrap:wrap;align-content:flex-start;padding:0 ${u(16)} ${u(16)};scrollbar-width:thin}
#gd-loadout .lo-tile{position:relative;flex:none;width:${u(192)};height:${u(184)};margin:0;padding:0 ${u(13)};border:0;background:none;color:#fff;text-align:left;cursor:grab}
#gd-loadout .lo-tile .bg{position:absolute;left:${u(13)};right:${u(13)};top:0;height:${u(121)};box-sizing:border-box;border:1px solid rgba(0,0,0,.25);background:linear-gradient(rgba(75,75,75,.75),rgba(175,175,175,.75));box-shadow:0 ${u(1)} ${u(4)} ${u(2)} rgba(0,0,0,.1);transition:box-shadow .25s,border-color .25s}
#gd-loadout .lo-tile:hover .bg{box-shadow:0 ${u(2)} ${u(8)} ${u(2)} rgba(0,0,0,.5)}#gd-loadout .lo-tile.hl .bg{border-color:var(--tc)}#gd-loadout .lo-tile.pick .bg{border:${u(2)} solid var(--tc)}
#gd-loadout .lo-tile img{position:absolute;left:${u(19)};top:${u(10)};width:calc(100% - ${u(38)});height:${u(100)};object-fit:contain;transition:transform .15s;pointer-events:none}#gd-loadout .lo-tile:hover img{transform:translateY(${u(-3)})}
#gd-loadout .lo-tile .rb{left:${u(13)};right:${u(13)};top:${u(121)};bottom:auto;height:${u(5)};box-shadow:0 0 ${u(4)} ${u(1)} rgba(0,0,0,.25)}
#gd-loadout .lo-tile .nm{position:absolute;left:${u(13)};right:${u(13)};top:${u(129)};font:400 ${u(14)}/1.25 ${F};text-shadow:1px 1px 4px #000;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#gd-loadout .lo-tile .sl{position:absolute;left:${u(13)};right:${u(13)};top:${u(149)};font:400 ${u(12)}/1.2 ${F};color:var(--tc);opacity:.8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#gd-loadout .lo-tile .eq{position:absolute;right:${u(18)};top:${u(10)};width:${u(16)};height:${u(16)};box-sizing:border-box;border:1px solid #fff;border-radius:50%;box-shadow:0 0 ${u(2)} ${u(2)} #00000025}#gd-loadout .lo-tile .eq.f{background:radial-gradient(circle,#fff 0 45%,#fff0 55%)}
#gd-loadout.drag,#gd-loadout.drag *{cursor:grabbing!important}
#gd-loadout .lo-ghost{position:fixed;left:0;top:0;z-index:9;pointer-events:none;will-change:transform}#gd-loadout .lo-ghost img{display:block;height:${u(128)};width:${u(170)};object-fit:contain;transform:translate(-50%,-25%) scale(.7);transition:transform .15s ease-in-out}#gd-loadout .lo-ghost.go img{transform:translate(-50%,-25%) scale(1)}
`;

// ── the markup ──
// m: { side, slots {ct,t}, sel, pick, group, def, sort, anim {k, old}, agent {ct, t} (html), knife, swap }
function slotHTML(m, team, k, end) {
  const id = m.slots[team][k], w = weaponById(id) || {}, on = team === m.side;
  const cls = ['lo-slot', end ? 'end' : '', on && m.sel === k ? 'sel' : '', on && m.anim?.k === k ? 'drop' : '', on && m.anim?.old === k ? 'old' : '', on && m.pick && slotChoices(k, team).includes(m.pick) ? 'ok' : ''].filter(Boolean).join(' ');
  return `<button class="${cls}" data-lo-slot="${k}" data-team="${team}"${on ? '' : ' tabindex="-1"'} title="${esc(w.name + skinOf(m, id).t)}" aria-label="${esc(loSlotTitle(k) + ': ' + (w.name || id))}"><img class="im${skinOf(m, id).img ? '' : picCls(id) ? ' cs2' : ''}" src="${esc(skinOf(m, id).img || loPic(id))}" alt="" draggable="false"><i class="rb${skinOf(m, id).img ? ' sk' : ''}"${skinOf(m, id).c ? ` style="background:${esc(skinOf(m, id).c)}"` : ''}></i><span class="pr">$${w.price ?? 0}</span><span class="nm">${esc(w.name || id)}</span><i class="fi"></i><i class="bs" data-lo-skin="${id}" title="Finishes"></i></button>`;
}
// A gun's finish on this screen: { img (its CS2 picture, else null: GD's own render), c (rarity colour, '' for stock), t (' | name') }.
export function skinOf(m, id) { const rec = m.skins?.[id]; if (!rec?.finish || rec.finish === 'none') return { img: null, c: '', t: '' }; const i = wornInfo(id, rec, m.knifeModel); return { img: wornIcon(id, rec, m.knifeModel), c: i.color, t: ' | ' + i.name }; }
export const loSlotTitle = k => k === 's0' ? 'Starting Pistol' : k[0] === 's' ? 'Pistol ' + (+k[1] + 1) : k[0] === 'm' ? 'Mid-Tier ' + (+k[1] + 1) : 'Rifle ' + (+k[1] + 1);
const title = (m, team, g, text) => `<button class="lo-ct${team === m.side && m.group === g ? ' on' : ''}" data-lo-group="${g}"${team === m.side ? '' : ' tabindex="-1"'}><i class="fl"></i>${text}</button>`;
const skinny = (ids, n) => Array.from({ length: n }, (_, i) => { const id = ids[i], mk = id && gearMask(id); return `<i class="lo-sk${i === n - 1 ? ' end' : ''}"${id ? ` title="${esc(nameOf(id))}"` : ''}>${mk ? `<i class="ic" style="--m:${mk.replace(/"/g, '&quot;')}"></i>` : ''}</i>`; }).join('');
function gridHTML(m, team) {
  const S = (keys) => keys.map((k, i) => slotHTML(m, team, k, i === keys.length - 1)).join('');
  return `<div class="lo-grid">`
    + `<div class="lo-col sk c0"><span class="lo-ct dis">Equipment</span>${skinny(loEquipment(team), 4)}</div>`
    + `<div class="lo-col c1">${title(m, team, 's0', 'Starting Pistol')}${slotHTML(m, team, 's0', false)}${title(m, team, 'secondary', 'Other Pistols')}${S(LOADOUT_GROUPS.secondary)}</div>`
    + `<div class="lo-col c2">${title(m, team, 'smg', 'Mid-Tier')}${S(LOADOUT_GROUPS.smg)}</div>`
    + `<div class="lo-col c3">${title(m, team, 'rifle', 'Rifles')}${S(LOADOUT_GROUPS.rifle)}</div>`
    + `<div class="lo-col sk c4"><span class="lo-ct dis">Grenades</span>${skinny(loGrenades(team), 5)}</div></div>`;
}
function rowsHTML(m, team) {
  const row = (k, t, inner) => `<button class="lo-row" data-lo-row="${k}" title="${esc(t)}" tabindex="-1">${inner}<i class="rb"></i></button>`, mk = n => `<i class="ic" style="--m:${(uiMask(n) || '').replace(/"/g, '&quot;')}"></i>`;
  const c4 = cs2Icon('c4');
  return `<div class="lo-rows">${row('agent', 'Agent', m.agentSq?.[team] ? `<img src="${esc(m.agentSq[team])}" alt="" draggable="false">` : mk('agent'))}${row('gloves', 'Gloves · finishes', (() => { const g = wornIcon('gloves', m.skins?.gloves); return g ? `<img class="sk" src="${esc(g)}" alt="" draggable="false">` : mk('gloves'); })())}${row('knife', targetName('knife', m.knifeModel || 'default') + ' · finishes', (() => { const k = wornIcon('knife', m.skins?.knife, m.knifeModel); const kid = m.knife?.[team] || (m.knifeModel === 'karambit' ? 'karambit' : 'knife'), ko = { knife: m.knifeModel, side: team }; return `<img${k ? ' class="sk"' : picCls(kid, ko) ? ' class="cs2"' : ''} src="${esc(k || equipIcon(kid, ko) || loImg(kid))}" alt="" draggable="false">`; })())}`
    + `${row('zeus', 'Zeus x27 · finishes', (() => { const z = wornIcon('zeus', m.skins?.zeus); return z ? `<img class="sk" src="${esc(z)}" alt="" draggable="false">` : `<img${picCls('zeus') ? ' class="cs2"' : ''} src="${esc(loPic('zeus'))}" alt="" draggable="false">`; })())}${team === 't' ? row('c4', 'C4 Explosive', c4 ? `<i class="ic" style="--m:url('${esc(c4)}')"></i>` : mk('c4')) : ''}${row('music', 'Music Kit · Settings → Audio', mk('music'))}</div>`;
}
function teamHTML(m, team) {
  const T = LO_TEAM[team], on = team === m.side;
  return `<section class="lo-team ${team} ${on ? 'on' : 'off'}" data-team="${team}"><div class="lo-btn" data-lo-team="${team}"><div class="lo-agent">${m.agent?.[team] || ''}</div>`
    + `<button class="lo-pill" data-lo-side="${team}" aria-pressed="${on}">${T.label}</button>${rowsHTML(m, team)}</div>${gridHTML(m, team)}</section>`;
}
function navHTML(m) {
  const g = m.group || 'all', defs = LO_ALL_OF[g] ? loList(m.side, g, '', 'name') : [], mask = n => (uiMask(n) || '').replace(/"/g, '&quot;');
  return `<div class="lo-nav"><i class="ico" style="--m:${mask('filter')}"></i><select data-lo-f="group" aria-label="Group">${LO_GROUPS.map(([k, t]) => `<option value="${k}"${k === g ? ' selected' : ''}>${t}</option>`).join('')}</select>`
    + `<select data-lo-f="def" aria-label="Item"${defs.length ? '' : ' hidden'}><option value="">${esc(LO_ALL_OF[g] || '')}</option>${defs.map(id => `<option value="${id}"${id === m.def ? ' selected' : ''}>${esc(weaponById(id).name)}</option>`).join('')}</select>`
    + `<button class="clr" data-lo-act="clear" title="Clear filters"${g === 'all' && !m.def && !m.sel && !m.pick ? ' hidden' : ''}><i class="ico" style="--m:${mask('cancel')}"></i></button>${m.sel ? `<button class="lo-fin" data-lo-act="skins">★ Finishes · ${esc(weaponById(m.slots[m.side][m.sel])?.name || '')}</button>` : ''}<span class="sp"></span>`
    + `<label title="GD's own: a ⇄ badge on each loadout gun in the buy menu to change it there (CS2 has none)"><input type="checkbox" data-lo-f="swap"${m.swap ? ' checked' : ''}> ⇄ in the buy menu</label>`
    + `<i class="ico" style="--m:${mask('sort')}"></i><select data-lo-f="sort" aria-label="Sort">${[['group', 'Loadout group'], ['name', 'Alphabetical'], ['price', 'Price']].map(([k, t]) => `<option value="${k}"${k === (m.sort || 'group') ? ' selected' : ''}>${t}</option>`).join('')}</select></div>`;
}
function listHTML(m) {
  const team = m.side, cur = m.sel ? m.slots[team][m.sel] : null;
  return loList(team, m.group || 'all', m.def || '', m.sort).map(id => { const w = weaponById(id), at = LOADOUT_KEYS.find(k => m.slots[team][k] === id);
    return `<button class="lo-tile${id === cur ? ' hl' : ''}${id === m.pick ? ' pick' : ''}" data-lo-item="${id}" title="${esc(w.name + (at ? ' · in your ' + loSlotTitle(at) : ''))}"><i class="bg"></i><img${skinOf(m, id).img ? '' : picCls(id) ? ' class="cs2"' : ''} src="${esc(skinOf(m, id).img || loPic(id))}" alt="" draggable="false"><i class="rb"${skinOf(m, id).c ? ` style="background:${esc(skinOf(m, id).c)}"` : ''}></i><span class="nm">${esc(w.name + skinOf(m, id).t)}</span>${at ? `<span class="sl">${esc(loSlotTitle(at))}</span>` : ''}<i class="eq${at ? ' f' : ''}" title="${at ? 'Equipped' : 'Not equipped'}"></i></button>`; }).join('');
}
export function renderLoadout(m) {
  const fl = (uiMask('filter_line') || '').replace(/"/g, '&quot;'), fi = (uiMask('filter') || '').replace(/"/g, '&quot;');
  return `<div class="lo-top"><span class="lo-hint">Drag a gun onto a slot · or click a slot, then a gun · right-click a gun: its finishes · <b>[Q]</b> other side</span><b class="lo-tab">Loadout</b><span class="lo-saved" aria-live="polite">Saved</span><button class="lo-back" data-lo-act="close">[ESC] Back</button></div>`
    + `<div class="lo-main" style="--fl:${fl};--fi:${fi}"><div class="lo-slots">${teamHTML(m, 'ct')}${teamHTML(m, 't')}</div><div class="lo-inv" style="--tc:${LO_TEAM[m.side].color};--bm:${(uiMask('brush') || '').replace(/"/g, '&quot;')}">${m.skin ? skinsPanelHTML({ ...m.skin, knife: m.knifeModel || 'default', rec: m.skins?.[m.skin.target] || null, defaultIcon: m.skin.target === 'gloves' ? null : m.skin.target === 'knife' ? loPic(m.knifeModel === 'karambit' ? 'karambit' : 'knife', { knife: m.knifeModel, side: m.side }) : loPic(m.skin.target) }) : `${navHTML(m)}<div class="lo-list" role="list">${listHTML(m)}</div>`}</div></div>`;
}

// ── mounted: state, drag, keys ──
// opts: { side, onClose(), portrait(side) → Promise<url|null>, silhouette(side) → html, onMusicKit(), onKnife() (in a match only), agentSquares → Promise<{ct,t}> }
export function mountLoadout(root, opts = {}) {
  if (!document.getElementById('gd-loadout-css')) { const s = document.createElement('style'); s.id = 'gd-loadout-css'; s.textContent = LOADOUT_CSS + SKINS_CSS; document.head.append(s); }
  const m = { side: opts.side === 'ct' ? 'ct' : 't', slots: loadSlots(), sel: null, pick: null, group: 'all', def: '', sort: 'group', anim: null, agent: { ct: opts.silhouette?.('ct') || '', t: opts.silhouette?.('t') || '' }, agentSq: null, knife: null, swap: buySwapEnabled(), skins: loadMySkins(), knifeModel: opts.knifeNow?.() || myKnife() || opts.defaultKnife || 'default', skin: null };
  let drag = null, justDragged = false, savedT = 0, alive = true;
  const render = () => { if (!alive) return; const f = document.activeElement && root.contains(document.activeElement) ? focusKey(document.activeElement) : null; root.innerHTML = renderLoadout(m); m.anim = null; if (f) refocus(f); };
  const focusKey = el => { const b = el.closest('[data-lo-slot],[data-lo-item],[data-lo-group],[data-lo-side],[data-lo-act],[data-lo-f]'); if (!b) return null; for (const a of ['loSlot', 'loItem', 'loGroup', 'loSide', 'loAct', 'loF']) if (b.dataset[a] !== undefined) return [a, b.dataset[a], b.dataset.team]; return null; };
  const refocus = ([a, v, t]) => { const attr = a.replace(/[A-Z]/g, c => '-' + c.toLowerCase()); root.querySelector(`[data-${attr}="${v}"]${t ? `[data-team="${t}"]` : ''}`)?.focus({ preventScroll: true }); };
  const saved = () => { const el = root.querySelector('.lo-saved'); if (!el) return; el.classList.add('on'); clearTimeout(savedT); savedT = setTimeout(() => el.classList.remove('on'), 900); };
  function equip(k, id) { const r = storeSet(m.side, k, id, m.slots); m.pick = null; if (r.changed) { m.slots = r.slots; m.anim = { k, old: r.swappedFrom }; } render(); if (r.changed) { saved(); opts.onChange?.(r.slots); } return r.changed; }
  const setSide = s => { if (s !== 'ct' && s !== 't' || s === m.side) return; m.side = s; try { localStorage.setItem('gd-lo-side', s); } catch {} m.sel = null; m.pick = null; m.def = ''; render(); root.querySelector(`.lo-team.${s} [data-lo-slot]`)?.focus({ preventScroll: true }); };
  // portraits (one render per side, cached by gd-team-art) and CS2's agent squares, when the page has them
  for (const s of ['ct', 't']) Promise.resolve(opts.portrait?.(s)).then(url => { if (url && alive) { m.agent[s] = `<img src="${esc(url)}" alt="" draggable="false">`; const el = root.querySelector(`.lo-team.${s} .lo-agent`); if (el) el.innerHTML = m.agent[s]; } }).catch(() => {});
  Promise.resolve(opts.agentSquares?.()).then(sq => { if (sq && alive) { m.agentSq = sq; render(); } }).catch(() => {});
  const offEq = loadEquipIcons(() => { if (alive && !drag) render(); }), offCs2 = onCs2Ui(() => { if (alive && !drag) render(); }); loadCs2Ui();
  const offSkins = onMySkins(t => { if (!alive) return; m.skins = t; if (!drag) render(); }), reSkin = () => { if (alive && !drag) render(); }, offMan = onSkinManifest(reSkin), offGl = onGloves(reSkin); loadSkinManifest(); loadGloveManifest();
  const offSlots = onSlots(s => { if (!alive || drag) return; const a = JSON.stringify(s), b = JSON.stringify(m.slots); if (a !== b) { m.slots = s; render(); } });
  // ── pointer drag (CS2 SetDraggable / UpdateValidDropTargets / EquipItemInSlot) ──
  const targetAt = (x, y) => { const el = document.elementFromPoint(x, y)?.closest?.('[data-lo-slot]'); return el && el.dataset.team === m.side && root.contains(el) ? el : null; };
  function onDown(e) {
    if (e.button !== 0 || drag) return; const src = e.target.closest?.('[data-lo-item],[data-lo-slot]'); if (!src || !root.contains(src)) return;
    if (src.dataset.loSlot && src.dataset.team !== m.side) return; const id = src.dataset.loItem || m.slots[m.side][src.dataset.loSlot];
    drag = { id, from: src.dataset.loSlot || null, x0: e.clientX, y0: e.clientY, on: false, el: null, over: null, pid: e.pointerId };
  }
  function start() {
    drag.on = true; root.classList.add('drag'); const g = document.createElement('div'); g.className = 'lo-ghost'; g.innerHTML = `<img src="${esc(loPic(drag.id))}" alt="">`; root.append(g); drag.el = g; requestAnimationFrame(() => g.classList.add('go'));
    const ok = new Set(loTargets(m.side, drag.id)); root.querySelectorAll(`.lo-team.${m.side} [data-lo-slot]`).forEach(b => { b.classList.toggle('ok', ok.has(b.dataset.loSlot)); b.classList.toggle('away', b.dataset.loSlot === drag.from); });
    try { root.setPointerCapture?.(drag.pid); } catch {}
  }
  function onMove(e) {
    if (!drag) return; if (!drag.on) { if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 6) return; start(); }
    drag.el.style.transform = `translate(${e.clientX}px,${e.clientY}px)`; const t = targetAt(e.clientX, e.clientY);
    if (t !== drag.over) { drag.over?.classList.remove('enter'); drag.over = t && t.classList.contains('ok') ? t : null; drag.over?.classList.add('enter'); }
  }
  function onUp(e) {
    if (!drag) return; const d = drag; drag = null; if (!d.on) return; justDragged = true; setTimeout(() => { justDragged = false; }, 0);
    try { root.releasePointerCapture?.(d.pid); } catch {} root.classList.remove('drag'); d.el?.remove();
    const t = e.type === 'pointerup' ? targetAt(e.clientX, e.clientY) : null; if (t && slotChoices(t.dataset.loSlot, m.side).includes(d.id)) equip(t.dataset.loSlot, d.id); else render();
  }
  // ── finishes (CS2: an item's paint kit, equipped at once) ──
  const openSkins = target => { m.skin = { target, q: '', gloveType: '' }; m.pick = null; render(); root.querySelector('.lk-grid .lk-tile.on')?.focus({ preventScroll: true }); };
  const putSkin = (slot, rec) => { m.skins = setMySkin(slot, rec); opts.onSkin?.(slot, rec); render(); saved(); };
  function pickFinish(id) {
    const t = m.skin.target, cur = m.skins[t] || null; if (!id) { if (cur) putSkin(t, null); return; }
    const f = t === 'gloves' ? (gloveOf({ finish: id }) ? { wear: gloveOf({ finish: id }).wearRange || [.06, .8] } : null) : finishesFor(t, m.knifeModel || 'default').find(x => x.id === id); if (!f) return;
    const w = cur && cur.finish === id ? cur.wear : cur && +cur.wear >= f.wear[0] && +cur.wear <= f.wear[1] ? +cur.wear : +(f.wear[0] + .0001).toFixed(4);
    putSkin(t, t === 'gloves' ? gloveRecord(id, w) : skinRecord(cur, id, f.fb, w)); }
  function pickKnife(k) {
    if (k === m.knifeModel) return; m.knifeModel = setMyKnife(k); opts.onKnifeModel?.(k); const cur = m.skins.knife;
    if (cur && /^cs2k:/.test(cur.finish) && !finishesFor('knife', k).some(f => f.id === cur.finish)) putSkin('knife', null); else render(); saved(); }   // (a CS2 finish this knife isn't made in: back to Default, as the host would refuse it)
  function onClick(e) {
    if (justDragged) { e.preventDefault(); return; } const b = e.target.closest?.('button,[data-lo-team]'); if (!b || !root.contains(b)) return; const D = b.dataset;
    if (D.loAct === 'close') { opts.onClose?.(); return; }
    if (D.lkAct === 'back') { m.skin = null; render(); return; }
    if (D.lkFinish !== undefined && m.skin) { pickFinish(D.lkFinish); return; }
    if (D.lkKnife) { pickKnife(D.lkKnife); return; }
    if (D.lkGtype !== undefined && m.skin) { m.skin.gloveType = D.lkGtype; render(); return; }
    if (D.lkWear && m.skin) { const t = m.skin.target, cur = m.skins[t]; if (cur) putSkin(t, t === 'gloves' ? gloveRecord(cur.finish, +D.lkWear) : { ...cur, wear: +D.lkWear }); return; }
    if (D.loAct === 'skins' && m.sel) { openSkins(m.slots[m.side][m.sel]); return; }
    { const bs = e.target.closest?.('[data-lo-skin]'); if (bs && root.contains(bs) && (!bs.closest('[data-team]') || bs.closest('[data-team]').dataset.team === m.side)) { e.stopPropagation(); openSkins(bs.dataset.loSkin); return; } }
    if (D.loAct === 'clear') { m.group = 'all'; m.def = ''; m.sel = null; m.pick = null; render(); return; }
    if (D.loSide) { setSide(D.loSide); return; }
    const team = b.closest('[data-team]')?.dataset.team; if (team && team !== m.side) { setSide(team); return; }   // (the dim side: clicking it switches — CS2 ChangeSelectedTeam)
    if (D.loRow === 'music') { opts.onMusicKit?.(); return; }
    if (D.loRow === 'knife' || D.loRow === 'gloves' || D.loRow === 'zeus') { openSkins(D.loRow); return; }   /* (1.9.2 ITEM 16: the Zeus x27 takes finishes too, as in CS2) */   // (CS2: the knife and glove slots open their items: here, their finishes — and the knife's kind)
    if (D.loGroup) { m.group = m.group === D.loGroup ? 'all' : D.loGroup; m.def = ''; m.sel = null; render(); return; }
    if (D.loSlot) { const k = D.loSlot; if (m.pick && slotChoices(k, m.side).includes(m.pick)) { equip(k, m.pick); return; } m.pick = null; m.sel = m.sel === k ? null : k; if (m.sel) { m.group = slotGroup(k); m.def = ''; } render(); return; }
    if (D.loItem) { const id = D.loItem; if (m.sel && slotChoices(m.sel, m.side).includes(id)) { const k = m.sel; m.sel = null; equip(k, id); return; } m.sel = null; m.pick = m.pick === id ? null : id; render(); return; }
  }
  function onInput(e) { if (e.target.dataset?.lkQ === undefined || !m.skin) return; m.skin.q = e.target.value; const pos = e.target.selectionStart; render(); const q = root.querySelector('[data-lk-q]'); if (q) { q.focus({ preventScroll: true }); try { q.setSelectionRange(pos, pos); } catch {} } }
  function onCtx(e) { const b = e.target.closest?.('[data-lo-slot],[data-lo-item]'); if (!b || !root.contains(b)) return; e.preventDefault(); if (b.dataset.loSlot && b.dataset.team !== m.side) return; openSkins(b.dataset.loItem || m.slots[m.side][b.dataset.loSlot]); }
  function onChange(e) { const f = e.target.dataset?.loF; if (!f) return; if (f === 'swap') { m.swap = setBuySwap(e.target.checked); return; } if (f === 'group') { m.group = e.target.value; m.def = ''; m.sel = null; } else m[f] = e.target.value; render(); }
  function onKey(e) {
    if (!alive || root.hidden || e.metaKey || e.ctrlKey || e.altKey) return; const tag = e.target?.tagName, stop = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    if (e.key === 'Escape') { stop(); if (drag) { onUp({ type: 'cancel' }); return; } if (tag === 'SELECT') { e.target.blur(); return; } if (m.skin) { m.skin = null; render(); return; } if (m.pick || m.sel) { m.pick = null; m.sel = null; render(); return; } opts.onClose?.(); return; }
    if (tag === 'SELECT') return; if (tag === 'INPUT') { e.stopImmediatePropagation(); return; }   // (typing in the finishes search: nothing reaches the game)
    if (e.code === 'KeyQ') { stop(); if (!e.repeat) setSide(m.side === 't' ? 'ct' : 't'); return; }
    const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (dir) { stop(); moveFocus(dir); return; }
    if (e.key !== 'Tab' && e.key !== 'Enter' && e.key !== ' ') e.stopImmediatePropagation();   // (nothing else reaches the game or the menu behind)
  }
  // Arrows: the nearest visible control that way (rects read on the key press only).
  function moveFocus([dx, dy]) {
    const all = [...root.querySelectorAll(`.lo-team.${m.side} [data-lo-slot],.lo-team.${m.side} [data-lo-group],[data-lo-item],[data-lo-side],[data-lo-act]`)].filter(b => b.offsetParent && !b.hidden), cur = document.activeElement;
    if (!all.includes(cur)) { all[0]?.focus(); return; } const r0 = cur.getBoundingClientRect(), cx = r0.left + r0.width / 2, cy = r0.top + r0.height / 2; let best = null, bd = Infinity;
    for (const b of all) { if (b === cur) continue; const r = b.getBoundingClientRect(), x = r.left + r.width / 2 - cx, y = r.top + r.height / 2 - cy, along = x * dx + y * dy; if (along <= 2) continue; const d = along + 2.5 * Math.abs(x * dy + y * dx); if (d < bd) { bd = d; best = b; } }
    best?.focus(); best?.scrollIntoView?.({ block: 'nearest' });
  }
  root.addEventListener('pointerdown', onDown); root.addEventListener('pointermove', onMove); root.addEventListener('pointerup', onUp); root.addEventListener('pointercancel', onUp); const onLost = () => { if (drag?.on) onUp({ type: 'cancel' }); }, noDrag = e => e.preventDefault(); root.addEventListener('lostpointercapture', onLost);
  root.addEventListener('click', onClick, true); root.addEventListener('change', onChange); root.addEventListener('input', onInput); root.addEventListener('contextmenu', onCtx); addEventListener('keydown', onKey, true);   // (the window, first: the menu's and the game's keys wait while this is open)
  root.addEventListener('dragstart', noDrag);
  root.classList.toggle('lo-kn', !!opts.onKnife); document.body.classList.add('gd-lo-open');   // (the start screen's menu text hidden behind it: CS2's content sits over the menu backdrop only)
  render(); requestAnimationFrame(() => { if (alive) root.querySelector(`.lo-team.${m.side} [data-lo-slot]`)?.focus({ preventScroll: true }); });
  return { root, state: m, render, setSide, equip, openSkins, destroy() { alive = false; document.body.classList.remove('gd-lo-open'); root.classList.remove('lo-kn'); offCs2(); offEq(); offSlots(); offSkins(); offMan?.(); offGl?.(); clearTimeout(savedT); root.removeEventListener('input', onInput); root.removeEventListener('contextmenu', onCtx); root.removeEventListener('pointerdown', onDown); root.removeEventListener('pointermove', onMove); root.removeEventListener('pointerup', onUp); root.removeEventListener('pointercancel', onUp); root.removeEventListener('lostpointercapture', onLost); root.removeEventListener('dragstart', noDrag); root.removeEventListener('click', onClick, true); root.removeEventListener('change', onChange); removeEventListener('keydown', onKey, true); root.innerHTML = ''; } };
}
