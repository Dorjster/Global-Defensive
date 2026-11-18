// Global Defensive (b6 UI): CS2's buy menu as drawn (dist/gd-buymenu-view.js) and its wiring in arena-ui.js — the five
// columns GEAR · PISTOLS · MID-TIER · RIFLES · GRENADES at CS2's widths, the grenade column in CS2's slot order, tile
// states (own / poor / no) with CS2's refusal wording, the failure-banner wording for every GD host string, the info
// bar's "Next Round Minimum", the nav bar, the undo control only on refundable items; the M team menu closing itself on
// a side pick; Esc leaving a column before the menu; the tick redrawing only the Dropped Weapons strip.
//   node tests/gd-buymenu.mjs
import { readFileSync } from 'node:fs';
const V = await import('../dist/gd-buymenu-view.js');
const { weaponById, nadeRefusal, nadeSideRefusal } = await import('../dist/weapons-data.js');
let fails = 0, n = 0; const ok = (c, m, x = '') => { n++; if (!c) { fails++; console.error('FAIL:', m, x); } else console.log('ok  ', m); };

// ── columns and their order ──
ok(V.COL_TITLES.map(t => t.toUpperCase()).join(' · ') === 'GEAR · PISTOLS · MID-TIER · RIFLES · GRENADES', 'headers GEAR · PISTOLS · MID-TIER · RIFLES · GRENADES');
ok(V.COL_W.join() === '18%,18%,22%,24%,18%', 'column widths 18 / 18 / 22 / 24 / 18 %');
const side = (ids, t) => ids.filter(id => !weaponById(id)?.team || weaponById(id).team === t);
ok(side(V.BUY_NADE_ORDER, 't').join() === 'flash,smoke,he,molotov,decoy', 'T grenades: flash, smoke, HE, molotov, decoy', side(V.BUY_NADE_ORDER, 't').join());
ok(side(V.BUY_NADE_ORDER, 'ct').join() === 'flash,smoke,he,incendiary,decoy', 'CT grenades: flash, smoke, HE, incendiary, decoy', side(V.BUY_NADE_ORDER, 'ct').join());
const ui = readFileSync(new URL('../dist/arena-ui.js', import.meta.url), 'utf8');
const gear = ['kevlar', 'helmet', 'zeus', 'kit'], mine = (id, t) => id === 'kit' ? t === 'ct' : true;
ok(gear.filter(id => mine(id, 't')).length === 3 && gear.filter(id => mine(id, 'ct')).length === 4, 'T gear 3 tiles, CT gear 4 (the kit)');
ok(/const colsFor = \(d, team\) => d && loSide\(team\) \? \[\['Gear', \['kevlar', 'helmet', 'zeus', 'kit'\]\], \['Pistols'.*\['Grenades', BUY_NADE_ORDER\]\] : COLS;/.test(ui) && /const COLS = \[\['Gear',.*\['Grenades', BUY_NADE_ORDER\]\];/.test(ui), 'arena-ui colsFor / COLS: Gear first, CS2 grenade order');
ok(/id === 'kit' \? !!d && team === 'ct'/.test(ui), 'arena-ui: the kit only for CTs in Defuse');

// ── tile states ──
let s = V.tileState('ak', { price: 2700, money: 5000, owned: true }); ok(s.state === 'own' && s.own, 'owned → own', JSON.stringify(s));
s = V.tileState('ak', { price: 2700, money: 2000 }); ok(s.state === 'poor' && s.reason === 'Need $700 more', 'money below price → poor, "Need $700 more"', JSON.stringify(s));
s = V.tileState('molotov', { price: 400, money: 5000, refusal: nadeSideRefusal('molotov', 'ct') }); ok(s.state === 'no' && s.reason === 'Not allowed on your current team', 'side refusal → no, "Not allowed on your current team"', JSON.stringify(s));
s = V.tileState('flash', { price: 200, money: 5000, owned: true, refusal: nadeRefusal(['flash', 'flash'], 'flash') }); ok(s.state === 'no' && s.own && s.reason === 'You can only carry 2 of this type', 'flash limit → no + own, "You can only carry 2 of this type"', JSON.stringify(s));
s = V.tileState('kevlar', { price: 650, money: 5000, full: true }); ok(s.state === 'own' && s.reason === 'You already have armor', 'full armour → own (white border), "You already have armor"');
s = V.tileState('ak', { price: 2700, money: 0, free: true }); ok(s.state === '', 'Deathmatch: free, never poor');
s = V.tileState('ak', { price: 2700, money: 9000, block: 'Buy time is over', buyS: 20 }); ok(s.state === 'no' && s.reason === 'The 20 second buy period has expired', 'buy block → no');

// ── CS2's failure-banner wording (every row of the spec table) ──
const E = (m, c) => V.cs2BuyError(m, c);
const rows = [
  ['Buy only in your spawn', {}, 'You have left the buy zone'], ['You can only buy in your spawn', {}, 'You have left the buy zone'],
  ['Buy time is over', { buyS: 20 }, 'The 20 second buy period has expired'], ['The buy time has expired', { buyS: 20 }, 'The 20 second buy period has expired'],
  ['Not enough money ($2700)', { price: 2700, money: 1900 }, 'Need $800 more'], ['Not enough money ($650)', {}, 'Need $650 more'],
  ['Owned', {}, 'You already own this'], ['Full', {}, 'You already own this'], ['You have a kit', {}, 'You already own this'], ['You already have a Zeus x27', {}, 'You already own this'],
  ['You have full armor', {}, 'You already have armor'], ['Your vest is full', {}, 'You already have armor'],
  ['You carry four grenades already', {}, 'You can only carry 4 grenade(s)'], ['Two flashbangs at most', {}, 'You can only carry 2 of this type'],
  ['You already have a Smoke Grenade', {}, 'You can only carry 1 of this type'], ['One fire grenade at a time (Molotov or Incendiary)', {}, 'You can only carry 1 of this type'],
  [nadeSideRefusal('incendiary', 't'), {}, 'Not allowed on your current team'], ['AK-47 is a Terrorist weapon', {}, 'Not allowed on your current team'], ['Only CTs use a defuse kit', {}, 'Not allowed on your current team'],
  ['Already used', {}, 'You cannot buy · already used'], ['No buying while you control a bot', {}, 'You cannot buy'], ['You are dead', {}, 'You cannot buy'], ['Join a team first', {}, 'You cannot buy'],
  ['Something new from a newer host', {}, 'Something new from a newer host'],
];
for (const [m, c, want] of rows) ok(E(m, c) === want, `banner: "${m}" → "${want}"`, E(m, c));

// ── next round minimum: money + the loss bonus your side would get, capped ──
const d = { money: { ann: 3000, max: 15000 }, loss: { t: 2, ct: 0 }, rules: { max: 16000 } };
ok(V.nextRoundMin(d, 'ann', 't') === 3000 + 2400, 'Next Round Minimum: $3,000 + the third loss bonus $2,400');
ok(V.nextRoundMin(d, 'max', 'ct') === 16000, '…capped at the money max');
ok(V.nextRoundMin(d, 'ann', 'spec') === null, '…none off a side');

// ── the markup ──
const tile = (id, k, extra = {}) => ({ id, k, name: id.toUpperCase(), price: 1000, state: '', own: false, reason: '', tip: '', cv: 0, art: '<i class="ic"></i>', sell: 0, swap: '', pips: 0, ...extra });
const model = { d: true, col: -1, cols: [['Gear', [tile('kevlar', 1, { cv: 67, cvKind: 'kevlar' }), tile('helmet', 2)]], ['Pistols', [tile('deagle', 1, { sell: 700, own: true, state: 'own' })]], ['Mid-Tier', [tile('mac10', 1, { pips: 2 })]], ['Rifles', [tile('ak', 1, { state: 'poor' })]], ['Grenades', [tile('flash', 1, { state: 'no', reason: 'You can only carry 2 of this type' })]]],
  info: { money: '$4,000', label: 'Buy Time Remaining', time: '0:17', min: 5400 }, nav: { d: true } };
const html = V.renderBuyMenu(model), widths = [...html.matchAll(/class="col[^"]*" data-col="\d" style="width:(\d+%)"/g)].map(m => m[1]);
ok(widths.join() === '18%,18%,22%,24%,18%', 'renderBuyMenu: column widths in order', widths.join());
for (const t of ['Buy Time Remaining', 'Next Round Minimum:', 'Re-Buy Previous', 'Auto Buy', 'Refund All', 'Back']) ok(html.includes(t), `renderBuyMenu: "${t}"`);
ok((html.match(/data-sell=/g) || []).length === 1 && html.includes('data-sell="deagle"'), 'the undo control only on the refundable item');
ok(/class="card own can-sell"/.test(html) && /class="card poor"/.test(html) && /class="card no" data-card="flash"/.test(html) && /data-no="1"/.test(html), 'tile classes own / poor / no');
ok(/<i class="cv kevlar">67<\/i>/.test(html), 'the kevlar tile shows the armour now');
ok(/<span class="pips"><i><\/i><i><\/i><\/span>/.test(html), 'teammate pips: one dot per team mate who carries it');
ok(!V.renderNav({ d: false }).includes('Refund All') && V.renderNav({ d: false }).includes('data-act="close"'), 'Deathmatch nav: only Back');
ok(!V.renderNav({ d: true, refundOff: true, rebuyOff: true, autoOff: true }).includes('disabled'), 'nav buttons never greyed out (CS2: a refused one says why in the banner)');
ok(V.renderNav({ d: true }).includes('<button data-act="rebuy">[F4] Re-Buy Previous</button>') && !V.renderNav({ d: true }).includes('<kbd'), 'nav: "[F4] Re-Buy Previous" — the key inline, the same colour (BuyMenu_Buyprev)');
// ── b8: CS2's exact values (gd-plans/b8/spec.md §3) ──
const CSS = V.BUYMENU_CSS, rule = sel => { const r = new RegExp(sel.replace(/[.#()]/g, '\\$&') + '\\{([^}]*)\\}').exec(CSS); return r ? r[1] : ''; };
ok(/padding:0;/.test(rule('#ar-buy .bm-body')), 'body: no padding (CS2: the column headers start at the body\'s top)', rule('#ar-buy .bm-body'));
ok(/color:#ccc/.test(rule('#ar-buy .col h3')), 'column headers #ccc (CS2 baseText), not white');
ok(/font:calc\(18\*var\(--u\)\)/.test(rule('#ar-buy .tile .k')), 'item key number 18 px (CS2 .keybind)');
ok(/left:calc\(8\*var\(--u\)\);bottom:calc\(5\*var\(--u\)\)/.test(rule('#ar-buy .undo')) && !/can-sell\{/.test(CSS), 'refund arrow inside the tile, bottom-left 8 / 5 px — the column does not move (no .can-sell margin)');
ok(/top:calc\(50% \+ calc\(8\*var\(--u\)\)\);transform:translateY\(-50%\)/.test(rule('#ar-buy .tile .cv')) && /\.cv\.kevlar\{left:calc\(57\*var\(--u\)\)\}/.test(CSS) && /\.cv\.helmet\{left:calc\(68\*var\(--u\)\)\}/.test(CSS) && !/font:900/.test(rule('#ar-buy .tile .cv')), 'armour number: vertical centre + 8, x 57 / 68 from the tile edge, no extra weight');
ok(/height:calc\(110\*var\(--u\)\);overflow:hidden/.test(rule('#ar-buy .bm-desc')) && /top:calc\(708\*var\(--u\)\)/.test(rule('#ar-buy .bm-desc')) && /color:rgb\(153,153,153\)/.test(rule('#ar-buy .bm-desc h4')), 'hover box: fixed 350 × 110 at y 708, the name in the stock rarity grey');
ok(/left:50%;right:auto;bottom:0;transform:translateX\(-50%\)/.test(rule('#ar-buy .bm-nav')) && /background-color:rgba\(255,255,255,\.05\)/.test(CSS), 'nav bar centred on the screen, as wide as its buttons; PopupButton hover');
ok(/color:var\(--bm-wash,#ccc\)/.test(rule('#ar-buy .tile .nm')) && /background:var\(--bm-wash,#fff\)/.test(rule('#ar-buy .tile .ic')) && /color:var\(--bm-wash,#ccc\)/.test(rule('#ar-buy .tile .pr')) && /var\(--bm-wash/.test(rule('#ar-buy .bm-money')) && /var\(--bm-wash/.test(rule('#ar-buy .bm-nav')) && /var\(--bm-wash/.test(rule('#ar-buy .gw .gi .ic')), 'HUD colour wash on names, icons, prices, money, nav and the ground pills (CS2 hud-colorize-wash)');
ok(/\.card\.poor \.tile \.pr\{color:rgb\(128,128,128\)\}/.test(CSS) && /\.card\.no \.tile \.ic\{background:rgb\(64,64,64\)\}/.test(CSS), '…the cant-afford / cant-buy greys still override the wash');
ok(!/Menlo|monospace/.test(CSS) && /'GD UI'/.test(V.F) && /'GD UI'/.test(V.FM) && /tabular-nums/.test(rule('#ar-buy .tile .pr')), 'fonts: Stratum2, then GD\'s Barlow — no monospace fallback; tabular digits');
ok(/body\.buy-open #gd-hud\{z-index:45\}/.test(CSS) && /#gd-wp>:not\(\.wl\)/.test(CSS) && /body\.buy-open #game-notifications\{z-index:43\}/.test(CSS), 'the HUD money and weapon list drawn over the 95 % black; notices under it');
ok(/var\(--bm-dots,var\(--gd-cs2-dots\)\)/.test(CSS), 'the dots from either import');
for (const id of ['kevlar', 'helmet', 'zeus', 'kit']) ok(/^url\("data:image\/svg\+xml,/.test(V.ownGearMask(id)) && !V.ownGearMask('ak'), `${id}: GD's own silhouette (no T-shirt / pistol)`);
V.setUndoIcon('/user-assets/icons/buymenu/ui/undo.svg'); ok(V.renderColumns({ d: true, cols: [['Gear', [tile('kevlar', 1, { sell: 650 })]]] }).includes(`<i class="um" style="--m:url('/user-assets/icons/buymenu/ui/undo.svg')"></i>`), 'CS2\'s undo.svg as the refund arrow when imported'); V.setUndoIcon(null);
ok(/const art = id => \{ const u = equipIcon\(id, \{ side: myTeam\(\) \}\) \|\|/.test(ui) && /helmet: 'assaultsuit'/.test(readFileSync(new URL('../dist/gd-equip-icons.js', import.meta.url), 'utf8')) && /HAS_PIC\.has\(id\) \? `<i class="ic" style="--m:url\('\$\{ICON_DIR\}w-\$\{id\}\.png'\)"><\/i>`/.test(ui), 'arena-ui art: CS2\'s buy-menu icons first (kevlar / assaultsuit win over the HUD\'s armor icons), GD\'s renders as washed masks');
ok(/if \(sk && buySwapEnabled\(\) && slotChoices\(sk, team\)\.length > 1\)/.test(ui), 'the ⇄ badge only when the Loadout screen\'s option is on (CS2 has none: off by default)');
ok(/R\.style\.setProperty\('--bm-wash', hudColorOf\(loadHudPrefs\(\), myTeam\(\) === 'ct' \? 'ct' : 't'\)\)/.test(ui) && /document\.body\.classList\.toggle\('buy-open', buyOpen\)/.test(ui), 'arena-ui: the wash from the HUD colour setting (team colour by default); body.buy-open while open');
ok(/const cd = cs2Desc\(id\); el\.innerHTML = cd \? descHTML\(itemName\(id\), \[cd\]\)/.test(ui) && /const itemName = id => cs2Name\(id\) \|\|/.test(ui), 'arena-ui: CS2\'s names and descriptions when imported');
ok(/#ar-buy\{--u:min\(calc\(100vh\/1080\)/.test(V.BUYMENU_CSS) && /background:rgba\(0,0,0,\.95\)/.test(V.BUYMENU_CSS) && /body\.gd-bars #ar-buy>div\.bm-root/.test(V.BUYMENU_CSS), 'CSS: CS2 px × --u, rgba(0,0,0,.95), letterbox box beats gd-display\'s old rule');
ok(/background:rgba\(163,148,14,\.87\)/.test(V.BUYMENU_CSS) && /@keyframes bmPulse/.test(V.BUYMENU_CSS), 'CSS: the mustard failure banner, pulsing');
ok(/\.bm-ground\{[^}]*height:0;opacity:0/.test(V.BUYMENU_CSS) && /show-ground \.bm-ground\{height:calc\(216\*var\(--u\)\)/.test(V.BUYMENU_CSS), 'CSS: the strip slides open to 216 u');

// ── arena-ui wiring ──
ok(/R\.querySelectorAll\('\[data-team\]'\)\.forEach\(b => b\.onclick = \(\) => b\.dataset\.team !== 'auto' \? act\(\{ type: 'team', team: b\.dataset\.team \}, picked\)/.test(ui) && /const picked = r => \{ if \(!r\?\.error\) teamMenu\(false\); \};/.test(ui) && (ui.match(/, picked\)/g) || []).length >= 2 && /act\(null, picked, r\)/.test(ui), 'M menu: T, CT, Spectate and Auto-select close it once the host accepts');
ok(/if \(e\.code === 'Escape' && \(col >= 0 \|\| slotPick\)\) \{ e\.preventDefault\(\); e\.stopImmediatePropagation\(\); col = -1;/.test(ui), 'Esc leaves the column first (capture, before lab.js closes the menu)');
ok(!/lastNear/.test(ui) && /if \(buyOpen\) groundStrip\(false\);/.test(ui), 'the 160 ms tick redraws only the strip (no whole-menu rebuild on nearby items)');
ok(/gdPlay\('ui\.buy'\)/.test(ui) && /gdPlay\('ui\.buy\.fail'\)/.test(ui) && /gdPlay\('ui\.menu'\)/.test(ui), 'CS2 menu sounds: buy, failure, column select');
ok(/!buyOpen && ph === 'freeze'/.test(ui), 'team equipment panel hidden while the buy menu is open (the pips replace it)');
ok(/async function refundAll\(\) \{ const n = refundable\(\)\.length \+ 1;/.test(ui), 'Refund All: the existing refund action repeated, bounded');

// ── the pickup prompt (CS2 hudreticle #TargetID) ──
ok(V.pickupPromptHTML({ verb: 'pickup', name: 'AK-47 | Redline', rarity: 'Classified' }) === '<span style="color:#6a6156">[E] Pick up</span> <span style="color:#d32ce6">AK-47 | Redline</span>', 'prompt: "[E] Pick up AK-47 | Redline" in CS2\'s colours');
ok(V.pickupPromptHTML({ verb: 'swap', name: 'AWP', key: 'F' }).startsWith('<span style="color:#6a6156">[F] Swap for</span> <span style="color:#ded6cc">AWP'), 'prompt: swap wording, the bound key, the stock colour');
ok(V.pickupPromptHTML({ verb: 'lookat', name: 'Zeus x27' }) === '<span style="color:#ded6cc">Zeus x27</span>', 'prompt: name only when it cannot be taken');
ok(/top:calc\(var\(--gd-view-top,0px\) \+ 580\*/.test(V.TARGETID_CSS) && /font:700 calc\(22\*/.test(V.TARGETID_CSS) && /mix-blend-mode:plus-lighter/.test(V.TARGETID_CSS), 'prompt CSS: y 580 of 1080, 22 px bold, additive (CS2 .targetid)');

console.log(fails ? `FAIL: gd-buymenu · ${fails} of ${n}` : `PASS: gd-buymenu · ${n} checks`); process.exit(fails ? 1 : 0);
