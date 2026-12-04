// CS2's buy menu (B), drawn: pure HTML / CSS strings and a few DOM helpers that touch only the nodes they are given —
// no three.js, no game state (arena-ui.js builds the model from the room's state and keeps the orchestration: buying,
// keys, refunds, the loadout). Reimplemented from CS2's panorama (buymenu.vxml / buymenu.vcss / hudmoney, read with the
// b5 buymenu research: gd-plans/b5/buymenu/cs2.md) — sizes, colours, order and wording; no Valve file is shipped.
//   Scale: every size is CS2's 1080 p pixel × --u (view height / 1080; letterboxed: the game view's), and smaller when
//   the window is too narrow for the 1348 px row (950 left + 32 + 350 right + margins), so nothing is clipped.
//   Layout: .bm-left (info bar · five columns · Dropped Weapons strip) and .bm-right (failure banner · hover box), the
//   nav bar at the bottom; full-screen rgba(0,0,0,.95), no open / close animation (CS2: visibility collapse).
export const BUY_NADE_ORDER = ['flash', 'smoke', 'he', 'molotov', 'incendiary', 'decoy'];   // (CS2's grenade0–4 slot order: flash, smoke, HE, fire, decoy — M, 80 %)
export const COL_W = ['18%', '18%', '22%', '24%', '18%'];                                  // (ccequip · ccpistols · ccmidtier · ccrifles · ccgrenades)
export const COL_TITLES = ['Gear', 'Pistols', 'Mid-Tier', 'Rifles', 'Grenades'];           // (shown upper case: GEAR · PISTOLS · MID-TIER · RIFLES · GRENADES)
export const LOSS_BONUS = [1400, 1900, 2400, 2900, 3400];                                  // (CS2's mp_match_end… loss bonus ladder — arena-defuse.js LOSS, the same numbers)
// CS2's strings (csgo_english.txt), reimplemented.
export const BUY_STRINGS = {
  timer: 'Buy Time Remaining', minNext: 'Next Round Minimum:', ground: 'Dropped Weapons', rebuy: 'Re-Buy Previous', auto: 'Auto Buy', refundAll: 'Refund All', back: 'Back', refund: 'Refund',
  notInZone: 'You have left the buy zone', outOfTime: s => `The ${s} second buy period has expired`, cantBuy: 'You cannot buy', need: n => `Need $${n} more`,
  owned: 'You already own this', armor: 'You already have armor', grenades: n => `You can only carry ${n} grenade(s)`, ofType: n => `You can only carry ${n} of this type`, team: 'Not allowed on your current team',
  pickup: 'Pick up', swap: 'Swap for',
};
// Gear and the grenades CS2 describes in its own words (SFUI_BuyMenu_InfoDescription_*); the rest: GD's own text.
export const GEAR_DESC = { sfl: 'Tactical Flashlight: a far stronger beam on your gun — lights further and brighter (L). Night Defuse only; kept while you live, lost when you die.', nvg: 'Night vision goggles: the little light there is, amplified — see in the dark (V). Night Defuse only; kept while you live, lost when you die.', kevlar: 'Body protection against projectiles and explosives.', helmet: 'Body and head protection against projectiles and explosives.', zeus: 'A close range, one shot weapon that delivers a lethal dose of electricity to the target.', decoy: 'A diversionary device that can be used to simulate weapons discharge.' };
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const money = n => '$' + Math.max(0, Math.round(+n || 0));   // (CS2's buy menu: '$2700', no thousands separator — same as the rolling money)
// (CS2's Stratum2 when tools/import-cs2-buymenu.mjs brought it in — gd-cs2-ui.js; else GD's own Barlow 'GD UI', gd.css. Digits:
// tabular figures, never a monospace face — CS2's "Mono" faces are Stratum2 with fixed-width digits.)
export const F = "'Stratum2','Stratum2 Web','GD UI','Arial Narrow','Helvetica Neue',system-ui,sans-serif", FC = "'Stratum2 Condensed','Stratum2','Stratum2 Web','GD UI','Arial Narrow',system-ui,sans-serif", FM = "'Stratum2 Mono','Stratum2 Bold Monodigit','Stratum2','GD UI','Arial Narrow',system-ui,sans-serif";
const u = n => `calc(${n}*var(--u))`;
// An own undo arrow (GD's path, not Valve's undo.vsvg).
export const UNDO_SVG = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M7.5 4 2 9l5.5 5v-3.2h4.2c2.4 0 4.3 1.7 4.3 3.9 0 .8-.2 1.5-.6 2.1 1.9-.9 3.1-2.8 3.1-4.9 0-3.3-2.9-6-6.6-6H7.5z" fill="currentColor"/></svg>';
// GD's own white silhouettes for the gear CS2 draws from its equipment icons (used as masks, washed like CS2's): a vest
// (Kevlar Vest, 26 × 32 as kevlar.svg), a helmet beside a vest (Kevlar & Helmet, 58 × 40 as assaultsuit.svg), the Zeus
// x27 taser (41.5 × 32 as taser.svg) and wire cutters (Defuse Kit, 36 × 32). Our drawings, not Valve's.
export const OWN_GEAR = {
  kevlar: ['0 0 26 32', 'M7 1h4l2 4 2-4h4l1 6 4 2v20c0 1.7-1.3 3-3 3H5c-1.7 0-3-1.3-3-3V9l4-2zM6 13v3h14v-3zM6 19v3h14v-3z'],
  helmet: ['0 0 58 40', 'M2 24C2 12 10 5 20 5s18 7 18 19v2h-6l-1-3H9l-1 3H2zM8 27h24l-2 4H10zM37 9h4l2 4 2-4h4l1 5 4 2v19c0 1.7-1.3 3-3 3H37c-1.7 0-3-1.3-3-3V16l3-2zM38 20v3h14v-3zM38 26v3h14v-3z'],
  zeus: ['0 0 41.5 32', 'M1 7h27l3-3h6l3 3v2l1.5 1v3L40 14v2H22l-1 3h-5l-2 11H6l3-14H3l-2-3zM31 1h2v3h-2zM36 1h2v3h-2z'],
  kit: ['0 0 36 32', 'M3 3c3-2 7-1 9 2l6 9 6-9c2-3 6-4 9-2l-9 13 5 8c1 2 1 5-1 6s-5 1-6-1l-4-7-4 7c-1 2-4 2-6 1s-2-4-1-6l5-8z'],
  nvg: ['0 0 48 30', 'M10 1h9v8h-9zM29 1h9v8h-9zM5 9h38c2.8 0 5 2.2 5 5v8c0 2.8-2.2 5-5 5H31l-3-5h-8l-3 5H5c-2.8 0-5-2.2-5-5v-8c0-2.8 2.2-5 5-5z'],   // (GD 1.9.6 Night Defuse: night vision goggles — ours)
  sfl: ['0 0 48 24', 'M2 7h6l4-5h10v20H12l-4-5H2zM24 5h18c1.7 0 3 1.3 3 3v8c0 1.7-1.3 3-3 3H24zM44 9h4v6h-4z'],   // (the Tactical Flashlight — ours)
};
export const ownGearMask = id => OWN_GEAR[id] ? `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='${OWN_GEAR[id][0]}'><path fill='#fff' d='${OWN_GEAR[id][1]}'/></svg>`)}")` : null;

export const BUYMENU_CSS = `
#ar-buy{--u:min(calc(100vh/1080),calc((100vw - 32px)/1400));position:fixed;inset:0;z-index:44;background:rgba(0,0,0,.95);color:#ccc;font-family:${F};user-select:none}#ar-buy[hidden]{display:none}
body.gd-bars #ar-buy{--u:min(calc(var(--gd-view-h,100vh)/1080),calc((var(--gd-view-w,100vw) - 32px)/1400))}
#ar-buy>div.bm-root{position:absolute;left:0;top:0;right:0;bottom:0;width:auto;height:auto}
body.gd-bars #ar-buy>div.bm-root{left:var(--gd-view-left,0px);top:var(--gd-view-top,0px);right:auto;bottom:auto;width:var(--gd-view-w,100vw);height:var(--gd-view-h,100vh)}
#ar-buy button{font-family:inherit;color:inherit}
#ar-buy .bm-contents{position:absolute;inset:0 0 ${u(60)};display:flex;justify-content:center;transform:translateX(${u(-50)})}
#ar-buy .bm-left{display:flex;flex-direction:column;margin-left:${u(16)};margin-top:${u(180)};width:${u(950)};max-height:calc(100% - ${u(190)});min-height:0}
#ar-buy .bm-right{position:relative;padding-top:${u(38)};margin-left:${u(32)};width:${u(350)}}
#ar-buy .bm-info,#ar-buy .bm-body,#ar-buy .bm-ground{position:relative;flex:none;width:${u(950)};background:rgba(0,0,0,.75)}
#ar-buy.dots .bm-body::before,#ar-buy.dots .bm-ground::before{content:'';position:absolute;inset:0;background:var(--bm-dots,var(--gd-cs2-dots)) 0 0/${u(360)} ${u(360)};opacity:.01;pointer-events:none}
#ar-buy .bm-info{display:flex;align-items:center;margin-bottom:${u(4)};font:700 ${u(22)} ${F};font-variant-numeric:tabular-nums;color:#fff}
#ar-buy .bm-info>*{padding:${u(6)} 0;margin-left:${u(10)}}
#ar-buy .bm-money{display:flex;height:${u(30)};overflow:hidden;line-height:${u(30)};color:var(--bm-wash,#fff)}#ar-buy .bm-money .dg{display:block;width:${u(11)};height:${u(30)};overflow:hidden;text-align:center}
#ar-buy .bm-money .dg i{display:block;font-style:normal;transition:transform .6s ease-in-out}#ar-buy .bm-money .dg i b{display:block;height:${u(30)};font-weight:500}
#ar-buy .bm-money.free{color:#8ff59a}#ar-buy .bm-money .dgs{display:flex}#ar-buy .bm-money .dgs[hidden]{display:none}#ar-buy .bm-money .sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}#ar-buy .bm-money.free .sr{position:static;width:auto;height:auto;clip:auto}
#ar-buy .bm-time{flex:1;display:flex;justify-content:center;align-items:center}#ar-buy .bm-time span{font-weight:400;color:rgba(255,255,255,.356)}#ar-buy .bm-time b{display:inline-block;width:${u(102)};margin-left:${u(10)};color:#fff;font-weight:700;text-align:left}
#ar-buy .bm-time.wide b{width:auto}
#ar-buy .bm-min{margin-right:${u(10)};font:400 ${u(14)} ${F};color:rgb(128,128,128);text-align:right;white-space:nowrap}#ar-buy .bm-min[hidden]{display:none}
#ar-buy .bm-body{display:flex;flex-direction:row;padding:0;min-height:0;overflow-y:auto;scrollbar-width:thin}
#ar-buy .col{display:flex;flex-direction:column;flex:none;box-sizing:border-box;padding:0 ${u(15)};transition:filter .1s ease-in-out}
#ar-buy .col h3{position:relative;display:flex;align-items:center;justify-content:center;height:${u(34)};padding-left:${u(14)};white-space:nowrap;margin:0 0 ${u(15)};font:500 ${u(28)}/1 ${F};font-stretch:condensed;text-transform:uppercase;color:#ccc;letter-spacing:0}
#ar-buy .col h3 i{position:absolute;left:0;top:50%;transform:translateY(-50%);font:${u(18)} ${FM};font-style:normal;color:#ccc;transition:opacity .1s}
#ar-buy .col.sel{filter:brightness(1.5)}#ar-buy.catsel .col:not(.sel){filter:brightness(.3)}#ar-buy.catsel .col h3 i{opacity:0}
#ar-buy .cards{display:flex;flex-direction:column}#ar-buy .col.wide .cards{display:grid;grid-template-columns:1fr 1fr;column-gap:${u(8)};grid-auto-flow:row}
#ar-buy .card{position:relative;margin-bottom:${u(10)}}
#ar-buy .tile{position:relative;display:block;width:100%;height:${u(90)};box-sizing:border-box;padding:${u(4)} ${u(10)};border:${u(1)} solid transparent;border-radius:${u(5)};background:radial-gradient(circle at 50% 50%,rgba(141,141,141,.2),rgba(85,85,85,.2));color:#ccc;font:500 ${u(14)} ${F};text-align:left;cursor:pointer;transition:filter 0s}
#ar-buy .tile:hover,#ar-buy .tile:focus-visible{filter:brightness(2.2);transition:filter .2s;outline:none}
#ar-buy .tile .k{position:absolute;left:${u(10)};top:${u(4)};font:${u(18)} ${FM};font-variant-numeric:tabular-nums;font-style:normal;opacity:.4;transition:opacity .1s,filter .1s}
#ar-buy.catsel .col.sel .tile .k{opacity:1;filter:brightness(2)}
#ar-buy .tile .nm{position:absolute;right:${u(10)};top:${u(4)};width:70%;overflow:hidden;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;line-height:1.15;white-space:normal;text-align:right;font:500 ${u(14)} ${F};color:var(--bm-wash,#ccc)}
#ar-buy .tile .ic{position:absolute;left:12%;right:12%;top:27.5%;height:45%;background:var(--bm-wash,#fff);-webkit-mask:var(--m) center/contain no-repeat;mask:var(--m) center/contain no-repeat}
#ar-buy .tile .pic{position:absolute;left:50%;top:50%;height:45%;max-width:76%;transform:translate(-50%,-50%);object-fit:contain;filter:brightness(0) invert(1)}#ar-buy .tile svg.pic{width:auto;filter:grayscale(1) brightness(1.8)}
#ar-buy .tile .pr{position:absolute;right:${u(10)};bottom:${u(4)};font:700 ${u(14)} ${FM};font-variant-numeric:tabular-nums;font-style:normal;color:var(--bm-wash,#ccc);text-shadow:1px 1px #00000088;transition:color .2s ease-out}
#ar-buy .tile .pr s{margin-right:${u(6)};color:rgb(128,128,128);font-weight:400}
#ar-buy .tile .cv{position:absolute;top:calc(50% + ${u(8)});transform:translateY(-50%);width:${u(20)};font:500 ${u(18)} 'Stratum2 Medium Condensed',${FC};font-stretch:condensed;font-style:normal;color:#000;text-align:center;z-index:1}#ar-buy .tile .cv.kevlar{left:${u(57)}}#ar-buy .tile .cv.helmet{left:${u(68)}}
#ar-buy .card.own .tile{border-color:#fff}
#ar-buy .tile .nm{transition:color .2s ease-out}#ar-buy .tile .ic{transition:background-color .2s ease-out}#ar-buy .tile .pic{transition:filter .2s ease-out}
#ar-buy .card.poor .tile{background:rgba(43,43,43,.897)}#ar-buy .card.poor .tile .ic{background:rgb(64,64,64)}#ar-buy .card.poor .tile .pic{filter:brightness(0) invert(.25)}#ar-buy .card.poor .tile .nm,#ar-buy .card.poor .tile .pr{color:rgb(128,128,128)}#ar-buy .card.poor .tile .nm,#ar-buy .card.poor .tile .ic,#ar-buy .card.poor .tile .pic{transition:none}
#ar-buy .card.no .tile{background:rgba(43,43,43,.897);cursor:default}#ar-buy .card.no .tile .ic{background:rgb(64,64,64)}#ar-buy .card.poor .tile .pr,#ar-buy .card.no .tile .pr{transition:none}#ar-buy .card.no .tile .pic{filter:brightness(0) invert(.25)}#ar-buy .card.no .tile .nm,#ar-buy .card.no .tile .pr{color:rgb(128,128,128)}
#ar-buy .card.bought .tile{animation:bmBought .5s ease-in-out}@keyframes bmBought{from{filter:brightness(2)}to{filter:brightness(1)}}
#ar-buy .undo{position:absolute;left:${u(8)};bottom:${u(5)};width:${u(20)};height:${u(20)};margin:0;padding:0;border:0;background:none;color:rgb(133,133,133);cursor:pointer;z-index:2}#ar-buy .undo:hover{color:#fff}#ar-buy .undo svg{width:100%;height:100%;display:block}#ar-buy .undo .um{display:block;width:100%;height:100%;background:currentColor;-webkit-mask:var(--m) center/contain no-repeat;mask:var(--m) center/contain no-repeat}
#ar-buy .swap{position:absolute;left:${u(6)};bottom:${u(4)};z-index:2;padding:0 ${u(4)};border:0;background:none;color:#fff;opacity:.4;font:600 ${u(14)} ${F};cursor:pointer}#ar-buy .swap:hover,#ar-buy .swap.on{opacity:1}
#ar-buy .pips{position:absolute;left:0;right:0;bottom:0;height:${u(15)};display:flex;flex-direction:row-reverse;justify-content:center;align-items:center;pointer-events:none}#ar-buy .pips i{width:${u(5)};height:${u(5)};margin:0 ${u(2)};border-radius:50%;background:#fff}
#ar-buy .bm-ground{margin-top:${u(10)};height:0;opacity:0;overflow:hidden;transition:height .2s,opacity .2s}#ar-buy.show-ground .bm-ground{height:${u(216)};opacity:1}
#ar-buy .bm-ground-t{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font:900 ${u(90)} 'Stratum2 Medium Condensed',${FC};letter-spacing:${u(10)};color:#ffffff04;text-transform:uppercase;white-space:nowrap;pointer-events:none}
#ar-buy .bm-gls{position:relative;display:flex;height:100%}
#ar-buy .bm-gl{display:flex;flex-direction:column;flex:none;box-sizing:border-box;padding:0 ${u(15)};margin-top:${u(7)};height:calc(100% - ${u(7)});overflow-y:auto;scrollbar-width:none}#ar-buy .bm-gl::-webkit-scrollbar{display:none}
#ar-buy .gw{display:flex;align-items:center;flex:none;width:100%;height:${u(30)};box-sizing:border-box;margin-bottom:${u(4)};padding:${u(4)} ${u(6)};border:0;border-radius:${u(5)};background:#30303080;color:var(--bm-wash,#ccc);cursor:pointer;transition:filter 0s;text-align:right}
#ar-buy .gw:hover:not(.gone),#ar-buy .gw:focus-visible:not(.gone){filter:brightness(2.2);transition:filter .2s;outline:none}#ar-buy .gw.gone{filter:brightness(.04);cursor:default}#ar-buy.spec .gw{cursor:default}
#ar-buy .gw .gi{position:relative;flex:none;width:${u(48)};height:${u(20)};margin-right:${u(5)}}#ar-buy .gw .gi .ic{position:absolute;inset:0;background:var(--bm-wash,#fff);-webkit-mask:var(--m) left center/contain no-repeat;mask:var(--m) left center/contain no-repeat}#ar-buy .gw .gi .pic{height:100%;max-width:100%;object-fit:contain;filter:brightness(0) invert(1)}#ar-buy .gw .gi svg.pic{width:auto}
#ar-buy .gw .gn{flex:1;min-width:0;max-height:${u(16)};overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font:500 ${u(14)}/${u(16)} ${F}}#ar-buy .gw .gn b{font-weight:500}
#ar-buy .bm-fail{height:${u(30)};margin-top:${u(-120)};margin-bottom:${u(90)};overflow:hidden;font:${u(22)}/${u(30)} ${FC};color:#fff;text-align:center;background:rgba(163,148,14,.87);opacity:1;transition:opacity .5s,height .1s}
#ar-buy .bm-fail.go{animation:bmPulse .5s ease-in-out 2}#ar-buy .bm-fail.hide{height:0;opacity:0;transition:opacity .1s,height .1s}@keyframes bmPulse{0%{filter:saturate(1)}50%{filter:saturate(0)}100%{filter:saturate(1)}}
#ar-buy .bm-desc{position:absolute;top:${u(708)};left:0;width:${u(350)};height:${u(110)};overflow:hidden;box-sizing:border-box;padding:${u(10)};background:#000000d0;font:${u(14)}/1.3 ${F};color:#ccc;opacity:0;transition:opacity .1s;pointer-events:none}
#ar-buy .bm-desc.on{opacity:1;pointer-events:auto}#ar-buy .bm-desc.tall{top:${u(420)};height:auto;max-height:${u(360)}}
#ar-buy .bm-desc h4{margin:0 0 ${u(10)};font:700 ${u(16)} ${F};color:rgb(153,153,153)}#ar-buy .bm-desc p{margin:0 0 ${u(4)};font:inherit;line-height:1.3;letter-spacing:0}#ar-buy .bm-desc h4{line-height:1.15}#ar-buy .bm-desc .hint{color:rgb(161,161,161)}#ar-buy .bm-desc .st{color:#9a9a9a}#ar-buy .bm-desc .st i{font-style:normal;color:#ddd}#ar-buy .bm-desc:not(.tall) h4{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#ar-buy .bm-desc:not(.tall) .st{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#ar-buy .bm-desc:not(.tall) p:not(.st){display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;overflow:hidden}
#ar-buy .bm-desc .lo{margin:${u(2)} ${u(4)} ${u(2)} 0;padding:${u(3)} ${u(8)};border:1px solid #ffffff30;border-radius:${u(3)};background:#ffffff10;font:500 ${u(13)} ${F};cursor:pointer}#ar-buy .bm-desc .lo.on{border-color:#fff;color:#fff}#ar-buy .bm-desc .lo:hover{background:#ffffff26}
#ar-buy .bm-nav{position:absolute;left:50%;right:auto;bottom:0;transform:translateX(-50%);display:flex;justify-content:center;max-width:100%;border-top:1px solid rgba(255,255,255,.05);color:var(--bm-wash,#fff)}
#ar-buy .bm-nav .in{display:flex;align-items:center;gap:0;width:auto;white-space:nowrap}
#ar-buy .bm-nav button{margin:${u(4)};padding:${u(10)} ${u(12)} ${u(8)};border:0;border-radius:${u(3)};background:linear-gradient(270deg,#00000000,#00000010);font:700 ${u(24)}/1 ${FC};font-stretch:condensed;text-transform:uppercase;color:inherit;cursor:pointer;transition:background-color .2s}#ar-buy .bm-nav button:hover,#ar-buy .bm-nav button:focus-visible{background-color:rgba(255,255,255,.05);outline:none}
#ar-buy .bm-agent{position:absolute;left:0;bottom:${u(60)};height:calc(100% - ${u(120)});max-width:30%;object-fit:contain;object-position:left bottom;opacity:.6;pointer-events:none}#ar-buy .bm-agent[hidden]{display:none}
body.buy-open #gd-hud{z-index:45}body.buy-open #gd-hud #gd-scope,body.buy-open #gd-hud #gd-x,body.buy-open #gd-hud #gd-hp,body.buy-open #gd-hud #gd-wp>:not(.wl),body.buy-open #gd-hud .act,body.buy-open #gd-hud .tc{visibility:hidden}body.buy-open #game-notifications{z-index:43}
`;

// A tile's state (CS2 classes): 'no' (buywheel-cant-buy: side, limit, buy block — the reason), 'poor' (cant-afford: drawn
// greyed out with CS2's cant-buy look — dark tile, icon rgb(64,64,64), name and price rgb(128,128,128) (buymenu.vcss) — as
// CS2 shows a gun you can't afford; still clickable: the banner says how much is missing), 'own' (white border), ''.
// Live: arena-ui redraws on any money / gear change (bmSig, 4× a second) through morphInto, so the same nodes change class
// and CS2's 0.2 s ease-out back to normal plays when the money rolls up (going grey is instant, as CS2's .wont-afford).
// ctx: { price, money, owned, full (armour full), refusal (GD text: side / limit), block (GD text: buy time / zone), free }
export function tileState(item, ctx = {}) {
  const why = ctx.block || ctx.refusal || '';
  if (why) return { state: 'no', own: !!(ctx.owned || ctx.full), reason: cs2BuyError(why, { item, price: ctx.price, money: ctx.money, buyS: ctx.buyS }) };
  const own = !!(ctx.owned || ctx.full);
  if (!ctx.free && Number.isFinite(+ctx.price) && Number.isFinite(+ctx.money) && +ctx.price > +ctx.money) return { state: 'poor', own, reason: BUY_STRINGS.need(+ctx.price - +ctx.money) };
  if (own) return { state: 'own', own, reason: ctx.full ? BUY_STRINGS.armor : BUY_STRINGS.owned };
  return { state: '', own: false, reason: '' };
}
// GD's host / client refusals in CS2's words (matched here, so a host from before keeps working). ctx: { price, money, buyS }.
export function cs2BuyError(msg, ctx = {}) {
  const m = String(msg ?? '').trim(), S = BUY_STRINGS; if (!m) return '';
  if (/^(buy only in your spawn|you can only buy in your spawn|you have left the buy zone)/i.test(m)) return S.notInZone;
  if (/^(buy time is over|the buy time has expired|your buy period)/i.test(m)) return S.outOfTime(Math.round((+ctx.buyS || 20)));
  if (/^not enough money/i.test(m)) { const p = +ctx.price || +(/\$(\d+)/.exec(m)?.[1]) || 0, have = +ctx.money; return Number.isFinite(have) && p > have ? S.need(p - have) : S.need(p || 0); }
  if (/^(you have full armor|your vest is full|you already have armor)/i.test(m)) return S.armor;
  if (/^(owned|full|you have a kit|you already have a zeus|you already own)/i.test(m)) return S.owned;
  if (/^you carry four grenades/i.test(m) || /^no room for more grenades/i.test(m)) return S.grenades(4);
  if (/^two flashbangs/i.test(m)) return S.ofType(2);
  if (/^(you already have a |one fire grenade)/i.test(m)) return S.ofType(1);
  if (/ is a (terrorist|counter-terrorist) (grenade|weapon)/i.test(m) || /^only cts use/i.test(m) || /^not allowed on your/i.test(m)) return S.team;
  if (/^already used/i.test(m)) return S.cantBuy + ' · already used';
  if (/^(no buying while you control a bot|you are dead|join a team first|the match is paused|you cannot buy)/i.test(m)) return S.cantBuy;
  return m;
}
// The money you are sure of next round (CS2 BuyMenu_MinMoneyNextRound): yours + the loss bonus your side would get, capped.
export function nextRoundMin(d, meKey, side) {
  if (!d || (side !== 't' && side !== 'ct')) return null; const max = +(d.rules?.max) || 16000, have = +(d.money?.[meKey] ?? d.rules?.start ?? 800) || 0;
  return Math.min(max, have + LOSS_BONUS[Math.max(0, Math.min(4, +(d.loss?.[side]) || 0))]);
}

// ── The markup ──
// model: { d (Defuse: prices count), cols: [[title, [tile…]]…], col (selected, -1), wideCols: [bool…], nav: {…}, info: {…} }
// tile: { id, k, name, price, state, own, reason, tip, cv, cvKind, sell, swap, swapOn, pips, bought }
let undoArt = UNDO_SVG;   // (CS2's undo.vsvg as a mask when imported: setUndoIcon)
export const setUndoIcon = url => { undoArt = url ? `<i class="um" style="--m:url('${esc(url)}')"></i>` : UNDO_SVG; };
const tileHTML = (t, d) => `<div class="card${t.state ? ' ' + t.state : ''}${t.own && t.state !== 'own' ? ' own' : ''}${t.sell ? ' can-sell' : ''}${t.bought ? ' bought' : ''}" data-card="${esc(t.id)}">`
  + `<button class="item tile" data-pick="${esc(t.id)}"${t.state === 'no' ? ' data-no="1" aria-disabled="true"' : ''} title="${esc([t.state === 'no' ? t.reason : '', t.tip].filter(Boolean).join(' · '))}"><i class="k">${t.k}</i><span class="nm">${esc(t.name)}</span>${t.art || ''}`
  + `${t.cv ? `<i class="cv ${t.cvKind || 'kevlar'}">${t.cv}</i>` : ''}<em class="pr">${d ? money(t.price) : `<s>${money(t.price)}</s>FREE`}</em></button>`
  + `${t.swap ? `<button class="swap${t.swapOn ? ' on' : ''}" data-swap="${esc(t.swap)}" title="${esc(t.swapTip || 'Loadout')}">⇄</button>` : ''}`
  + `${t.sell ? `<button class="undo" data-sell="${esc(t.id)}" title="${BUY_STRINGS.refund} ${money(t.sell)}">${undoArt}</button>` : ''}`
  + `${t.pips ? `<span class="pips">${'<i></i>'.repeat(Math.min(5, t.pips))}</span>` : ''}</div>`;
export function renderColumns(model) {
  return (model.cols || []).map(([title, tiles], i) => `<div class="col${model.col === i ? ' sel' : ''}${model.wideCols?.[i] ? ' wide' : ''}" data-col="${i}" style="width:${COL_W[i] || '18%'}"><h3><i>${i + 1}</i>${esc(title)}</h3><div class="cards">${tiles.map(t => tileHTML(t, model.d)).join('')}</div></div>`).join('');
}
// The nav bar: [F4] Re-Buy Previous · [F3] Auto Buy · [⌫] Refund All (Defuse) · [ESC] Back — CS2's PopupButtons, centred on
// the screen, the key part of the label in the same colour (BuyMenu_Buyprev "[{s:bind_rebuy}] Re-Buy Previous"), never
// greyed out: a refused one says why in the failure banner. nav: { d, rebuyTip, autoTip, keys: {rebuy, auto, refund, back} }
export function renderNav(nav = {}) {
  const K = { rebuy: 'F4', auto: 'F3', refund: '⌫', back: 'ESC', ...(nav.keys || {}) }, S = BUY_STRINGS, b = (act, k, label, tip) => `<button data-act="${act}"${tip ? ` title="${esc(tip)}"` : ''}>[${esc(k)}] ${label}</button>`;
  return `<div class="in">${nav.d ? b('rebuy', K.rebuy, S.rebuy, nav.rebuyTip) + b('full', K.auto, S.auto, nav.autoTip) + b('refund-all', K.refund, S.refundAll) : ''}${b('close', K.back, S.back)}</div>`;
}
// The whole menu once (later refreshes replace .bm-body, .bm-nav and .bm-ground only; the info bar's digits persist).
export function renderBuyMenu(model) {
  const i = model.info || {};
  return `<img class="bm-agent" alt="" hidden draggable="false"><div class="bm-contents"><div class="bm-left"><div class="bm-info"><span class="bm-money${i.free ? ' free' : ''}"></span><span class="bm-time"><span>${esc(i.label ?? BUY_STRINGS.timer)}</span><b>${esc(i.time || '')}</b></span><span class="bm-min"${i.min == null ? ' hidden' : ''}>${BUY_STRINGS.minNext} ${money(i.min)}</span></div>`
    + `<div class="bm-body">${renderColumns(model)}</div><div class="bm-ground"></div></div>`
    + `<div class="bm-right"><div class="bm-fail hide"></div><div class="bm-desc"></div></div></div><div class="bm-nav">${renderNav(model.nav || { d: model.d })}</div>`;
}
// (b11 buy) Rewrite a part of the menu without replacing its nodes: same-shaped markup only changes attributes and text,
// so class changes animate (CS2's price wash transition), the hovered tile stays hovered and images never reload.
export function morphInto(el, html) { if (!el) return; const t = el.ownerDocument.createElement('template'); t.innerHTML = html; morphKids(el, t.content); }
function morphKids(a, b) { const A = a.childNodes, B = b.childNodes; if (A.length !== B.length) { a.replaceChildren(...[...B]); return; } for (let i = B.length - 1; i >= 0; i--) morphNode(a, A[i], B[i]); }
function morphNode(parent, x, y) { if (x.nodeType !== y.nodeType || x.nodeName !== y.nodeName) { parent.replaceChild(y, x); return; }
  if (x.nodeType === 3) { if (x.nodeValue !== y.nodeValue) x.nodeValue = y.nodeValue; return; } if (x.nodeType !== 1) return;
  for (const at of [...x.attributes]) if (!y.hasAttribute(at.name)) x.removeAttribute(at.name);
  for (const at of y.attributes) if (x.getAttribute(at.name) !== at.value) x.setAttribute(at.name, at.value);
  morphKids(x, y); }
// The info bar, written in place (only what changed). info: { free, money ('$1,234' digits), label, time, wide, min }
const DIGITS = ' $0123456789';
export function syncInfo(root, info) {
  const st = root.__bm || (root.__bm = {}), m = root.querySelector('.bm-money'), tm = root.querySelector('.bm-time'), mn = root.querySelector('.bm-min');
  if (m) { if (st.free !== !!info.free) { st.free = !!info.free; m.classList.toggle('free', st.free); }
    const s = info.free ? 'FREE' : String(info.money ?? ''); if (st.money !== s) { st.money = s; if (!st.dgs) { m.innerHTML = '<span class="dgs" aria-hidden="true"></span><span class="sr"></span>'; st.dgs = m.firstElementChild; st.sr = m.lastElementChild; }
      st.sr.textContent = s; st.dgs.hidden = !!info.free; if (!info.free) rollDigits(st.dgs, s); } }
  if (tm) { const lb = tm.firstElementChild, b = tm.lastElementChild; if (st.label !== info.label) { st.label = info.label; lb.textContent = info.label; } if (st.time !== info.time) { st.time = info.time; b.textContent = info.time || ''; b.hidden = !info.time; }
    if (st.wide !== !!info.wide) { st.wide = !!info.wide; tm.classList.toggle('wide', st.wide); } }
  if (mn) { const t = info.min == null ? '' : BUY_STRINGS.minNext + ' ' + money(info.min); if (st.min !== t) { st.min = t; mn.textContent = t; mn.hidden = !t; } }
}
// CS2's rolling money digits (hudmoney DigitPanel: one strip " $0123456789" per character, rolled with a transform — the
// nodes are kept, so a purchase rolls the changed digits; speed factor 0.6 → 0.6 s, M).
function rollDigits(m, s) {
  while (m.children.length < s.length) { const d = document.createElement('span'); d.className = 'dg'; d.innerHTML = '<i>' + [...DIGITS].map(c => `<b>${c === ' ' ? '&nbsp;' : c}</b>`).join('') + '</i>'; m.prepend(d); }
  while (m.children.length > s.length) m.firstElementChild.remove();
  for (let i = 0; i < s.length; i++) { const k = Math.max(0, DIGITS.indexOf(s[i])); m.children[i].firstElementChild.style.transform = `translateY(calc(${-k * 30}*var(--u)))`; }
}
// The failure banner (CS2 buymenu__purchase-failure): fade in, pulse ×2, hide 3 s after the last error.
export function flashBanner(el, text, ms = 3000) {
  if (!el) return; el.textContent = text; el.classList.remove('hide', 'go'); void el.offsetWidth; el.classList.add('go');
  clearTimeout(el.__t); el.__t = setTimeout(() => el.classList.add('hide'), ms);
}
// The hover box: a title, then lines (strings, already escaped by the caller when they hold markup: { html }).
export function descHTML(title, lines = []) { return `<h4>${esc(title)}</h4>` + lines.filter(Boolean).map(l => typeof l === 'string' ? `<p>${esc(l)}</p>` : `<p class="${l.cls || ''}">${l.html}</p>`).join(''); }
// A gun's stat line split as CS2's description box (2–3 lines): "Price $2,700 · Kill award $300" …
export function statLines(parts) { const out = []; for (let i = 0; i < parts.length; i += 3) out.push({ cls: 'st', html: parts.slice(i, i + 3).join(' · ') }); return out; }

// ── The Dropped Weapons strip ──
// res: gd-ground-strip.js groundLanes; gone: Map key → { group, lane } (ghosts); opts: { art(id), tip(group) }.
export function renderGroundStrip(res, gone, opts = {}) {
  const lanes = [[], [], [], [], []];
  for (let l = 0; l < 5; l++) for (const g of res.lanes[l]) lanes[l].push(pillHTML(g, false, opts));
  if (gone) for (const [, v] of gone) if (v.lane >= 0 && v.lane < 5) lanes[v.lane].push(pillHTML(v.group, true, opts));
  return `<div class="bm-ground-t">${BUY_STRINGS.ground}</div><div class="bm-gls">${lanes.map((L, i) => `<div class="bm-gl" style="width:${COL_W[i]}">${L.join('')}</div>`).join('')}</div>`;
}
function pillHTML(g, gone, opts) {
  const tip = gone ? '' : (opts.tip ? opts.tip(g) : g.title);
  return `<button class="gw${gone ? ' gone' : ''}" data-gw="${esc(g.key)}"${gone ? ' tabindex="-1"' : ''}${tip ? ` title="${esc(tip)}"` : ''}><span class="gi">${opts.art ? opts.art(g.item) : ''}</span><span class="gn">${g.count > 1 ? `<b class="n">${g.count}x </b>` : ''}${esc(g.name)}</span></button>`;
}

// ── CS2's pickup prompt under the crosshair (hudreticle #TargetID; Panorama_HUD_weaponid_pickup / _swap / _lookat) ──
// "[E] Pick up" / "[E] Swap for" in #6a6156, then the item's name in its rarity colour (stock: desc_default #ded6cc).
export const TARGETID_CSS = `#ar-look{position:fixed;left:calc(var(--gd-view-left,0px) + var(--gd-view-w,100vw)/2 - 520*var(--gd-u,calc(100vh/1080)));top:calc(var(--gd-view-top,0px) + 580*var(--gd-u,calc(100vh/1080)));width:calc(1040*var(--gd-u,calc(100vh/1080)));height:calc(74*var(--gd-u,calc(100vh/1080)));z-index:38;text-align:center;font:700 calc(22*var(--gd-u,calc(100vh/1080))) 'Stratum2','Stratum2 Web','Arial Narrow',system-ui,sans-serif;color:#fff;mix-blend-mode:plus-lighter;pointer-events:none;background:none;border-radius:0;padding:0;opacity:1;transform:none;transition:opacity .1s ease-in-out,transform .1s ease-in-out}#ar-look[hidden]{display:block;opacity:0;transform:translateY(7px)}`;
export const RARITY_HEX = { default: 'ded6cc', consumer: 'b0c3d9', industrial: '5e98d9', 'mil-spec': '4b69ff', restricted: '8847ff', classified: 'd32ce6', covert: 'eb4b4b', contraband: 'e4ae39' };
export const rarityHex = r => RARITY_HEX[String(r || 'default').toLowerCase().replace(/ grade$/, '')] || RARITY_HEX.default;
// verb: 'pickup' | 'swap' | 'lookat' (name only: aimed at but not takeable).
export function pickupPromptHTML({ key = 'E', verb = 'pickup', name = '', rarity = 'default' } = {}) {
  const n = `<span style="color:#${rarityHex(rarity)}">${esc(name)}</span>`;
  return verb === 'lookat' ? n : `<span style="color:#6a6156">[${esc(key)}] ${verb === 'swap' ? BUY_STRINGS.swap : BUY_STRINGS.pickup}</span> ${n}`;
}
