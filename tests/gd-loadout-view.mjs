// Global Defensive (b8): CS2's LOADOUT screen as drawn (dist/gd-loadout-view.js) — every slot's choices per side equal
// CS2's items_game rules (spec §2.4), the drop targets, the item list's filters and sorts, the rendered grid (5 + 5 + 5
// weapon slots, 4 / 5 skinny slots, both team pills, the selected side in front) and CS2's sizes; the CS2 UI import
// (dist/gd-cs2-ui.js: buymenu.json → icons, words, @font-face) and its importer's pure parts (tools/import-cs2-buymenu.mjs);
// the main menu's Loadout card and Esc entry (dist/gd-menu.js).
//   node tests/gd-loadout-view.mjs
import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
const V = await import('../dist/gd-loadout-view.js');
const W = await import('../dist/weapons-data.js'); const { LOADOUT_KEYS, LOADOUT_DEFAULT, slotChoices } = W;
const UI = await import('../dist/gd-cs2-ui.js');
const IMP = await import('../tools/import-cs2-buymenu.mjs');
let n = 0; const ok = (name, c, d = '') => { n++; assert(c, name + (d !== '' ? ' · ' + String(d).slice(0, 400) : '')); console.log('ok  ', name); };
const J = JSON.stringify, set = a => [...a].sort().join();

// ── CS2's rules: what each slot may hold (items_game flexible_loadout_group / used_by_classes; spec §2.4) ──
const CS2 = {
  t: { s0: ['pistol'], secondary: ['elite', 'p250', 'tec9', 'deagle', 'cz75', 'revolver'], smg: ['shotgun', 'xm1014', 'sawedoff', 'lmg', 'negev', 'mac10', 'mp7', 'smg', 'ump45', 'p90', 'bizon'], rifle: ['galil', 'ak', 'ssg08', 'sg553', 'sniper', 'g3sg1'] },
  ct: { s0: ['usps', 'p2000'], secondary: ['elite', 'p250', 'fiveseven', 'deagle', 'cz75', 'revolver'], smg: ['shotgun', 'xm1014', 'mag7', 'lmg', 'negev', 'mp9', 'mp7', 'smg', 'ump45', 'p90', 'bizon'], rifle: ['famas', 'm4', 'm4s', 'ssg08', 'aug', 'sniper', 'scar20'] } };
const KEYS = { s0: ['s0'], ...W.LOADOUT_GROUPS };
for (const t of ['t', 'ct']) for (const [g, ids] of Object.entries(CS2[t])) for (const k of KEYS[g]) ok(`${t} ${k}: CS2's choices (${ids.length})`, set(slotChoices(k, t)) === set(ids), slotChoices(k, t).join());
ok('T Starting Pistol: a single choice (the Glock-18)', slotChoices('s0', 't').length === 1);
ok('CS2\'s CZ75-Auto / R8 sit in Other Pistols (with the Tec-9 / Five-SeveN and the Deagle), both M4s in Rifles, MP7 / MP5-SD in Mid-Tier', ['cz75', 'revolver'].every(id => slotChoices('s3', 'ct').includes(id)) && ['m4', 'm4s'].every(id => slotChoices('r1', 'ct').includes(id)) && ['mp7', 'smg'].every(id => slotChoices('m2', 't').includes(id)));
// drop targets
ok('drop targets: the M4A4 → every CT rifle slot, no T slot', J(V.loTargets('ct', 'm4')) === J(W.LOADOUT_GROUPS.rifle) && !V.loTargets('t', 'm4').length);
ok('drop targets: the USP-S → only the CT starting pistol; the CZ75-Auto → pistols 2–5 only', J(V.loTargets('ct', 'usps')) === J(['s0']) && J(V.loTargets('t', 'cz75')) === J(W.LOADOUT_GROUPS.secondary));
// the list
ok('list: All Items = every loadout gun of the side (T 24, CT 26 with both starting pistols)', V.loList('t').length === 1 + 6 + 11 + 6 && V.loList('ct').length === 2 + 6 + 11 + 7, V.loList('t').length + ' / ' + V.loList('ct').length);
ok('list: grouped in CS2\'s order (starting pistol, pistols, Mid-Tier, rifles)', V.loList('t')[0] === 'pistol' && V.loList('t').at(-1) && W.slotChoices('r0', 't').includes(V.loList('t').at(-1)));
ok('list: a group (Rifles, CT) and one gun (def)', set(V.loList('ct', 'rifle')) === set(CS2.ct.rifle) && J(V.loList('ct', 'rifle', 'm4s')) === J(['m4s']));
ok('list: by price ascending; alphabetical', V.loList('t', 'rifle', '', 'price')[0] === 'ssg08' && V.loList('t', 'rifle', '', 'price').at(-1) === 'g3sg1' && V.loList('ct', 'rifle', '', 'name')[0] === 'aug');
ok('fixed columns: T 3 gear (no Defuse Kit: equipment3 empty), CT 4; grenades: molotov for T, incendiary for CT', V.loEquipment('t').filter(Boolean).length === 3 && V.loEquipment('t')[3] === null && V.loEquipment('ct')[3] === 'kit' && V.loGrenades('t')[3] === 'molotov' && V.loGrenades('ct')[3] === 'incendiary');

// ── the markup ──
const slots = { ct: { ...LOADOUT_DEFAULT.ct, r1: 'm4', r2: 'm4s' }, t: { ...LOADOUT_DEFAULT.t, s3: 'cz75' } };
const m = { side: 'ct', slots, sel: 'r1', pick: null, group: 'rifle', def: '', sort: 'group', anim: { k: 'r1', old: 'r2' }, agent: { ct: '<i id=ag-ct></i>', t: '<i id=ag-t></i>' }, swap: false };
const html = V.renderLoadout(m), count = re => (html.match(re) || []).length;
ok('rendered: 15 weapon slots per side (30), each side\'s own guns', count(/data-lo-slot="/g) === 30 && count(/data-lo-slot="\w+" data-team="ct"/g) === 15 && count(/data-lo-slot="\w+" data-team="t"/g) === 15, count(/data-lo-slot="/g));
ok('rendered: 5 pistols (s0 + 4), 5 Mid-Tier, 5 rifles a side', ['s0', 's1', 's2', 's3', 's4', 'm0', 'm1', 'm2', 'm3', 'm4', 'r0', 'r1', 'r2', 'r3', 'r4'].every(k => count(new RegExp(`data-lo-slot="${k}"`, 'g')) === 2));
ok('rendered: skinny slots — Equipment 4 a side, Grenades 5 a side (18)', count(/class="lo-sk/g) === 2 * (4 + 5));
ok('rendered: the T Equipment column\'s 4th slot is empty (no kit)', /<div class="lo-col sk c0">.*?<\/div>/.test(html) && (html.split('<section class="lo-team t')[1].match(/<div class="lo-col sk c0">(.*?)<\/div>/)[1].match(/<i class="ic"/g) || []).length === 3);
ok('rendered: both team pills "Equip CT" / "Equip T" (CS2 loadout_equip_ct / _t), shown upper case', /data-lo-side="ct"[^>]*>Equip CT</.test(html) && /data-lo-side="t"[^>]*>Equip T</.test(html) && /\.lo-pill\{[^}]*text-transform:uppercase/.test(V.LOADOUT_CSS));
ok('rendered: the selected side in front (on), the other off; its slots out of the tab order', /class="lo-team ct on"/.test(html) && /class="lo-team t off"/.test(html) && /data-lo-slot="r1" data-team="t" tabindex="-1"/.test(html));
ok('rendered: column titles STARTING PISTOL · OTHER PISTOLS · MID-TIER · RIFLES and the disabled EQUIPMENT / GRENADES', ['Starting Pistol', 'Other Pistols', 'Mid-Tier', 'Rifles'].every(t => html.includes('<i class="fl"></i>' + t)) && count(/class="lo-ct dis">(Equipment|Grenades)</g) === 4);
ok('rendered: the selected slot (filter icon) and its group title lit; the dropped slot and the swapped one animate', /class="lo-slot sel drop" data-lo-slot="r1" data-team="ct"/.test(html) && /class="lo-slot old" data-lo-slot="r2" data-team="ct"/.test(html) && /class="lo-ct on" data-lo-group="rifle"/.test(html));
ok('rendered: the CT\'s rifle 2 shows the M4A4 (name, price), rifle 3 the M4A1-S', /data-lo-slot="r1" data-team="ct" title="M4A4"[^>]*><img class="im" src="[^"]*w-m4\.png"[^>]*><i class="rb"><\/i><span class="pr">\$2900<\/span><span class="nm">M4A4</.test(html) && /data-lo-slot="r2" data-team="ct" title="M4A1-S"/.test(html));
ok('rendered: the T\'s pistol 4 is the CZ75-Auto', /data-lo-slot="s3" data-team="t" tabindex="-1" title="CZ75-Auto"/.test(html));
ok('rendered: the agents (portraits passed in) and the row slots (Agent, Gloves, Knife, Zeus, C4 for T only, Music Kit)', html.includes('<i id=ag-ct></i>') && html.includes('<i id=ag-t></i>') && count(/data-lo-row="c4"/g) === 1 && count(/data-lo-row="music"/g) === 2 && count(/data-lo-row="knife"/g) === 2);
const list = html.split('class="lo-list"')[1];
ok('item list: the selected slot\'s group (CT rifles, 7), the equipped dot filled for each one in the loadout, the slot\'s gun outlined', (list.match(/data-lo-item=/g) || []).length === 7 && (list.match(/class="eq f"/g) || []).length === 5 && /class="lo-tile hl" data-lo-item="m4"/.test(list), (list.match(/data-lo-item="\w+"/g) || []).join());
ok('nav: group filter (All Items … Rifles), item filter "All Rifles", clear, sort, the ⇄ option off', /data-lo-f="group"[\s\S]*<option value="rifle" selected>Rifles/.test(html) && /data-lo-f="def"[^>]*><option value="">All Rifles</.test(html) && /data-lo-act="clear"/.test(html) && /data-lo-f="sort"/.test(html) && /data-lo-f="swap">/.test(html));
const pick = V.renderLoadout({ ...m, sel: null, pick: 'ak', side: 't', anim: null });
ok('a gun picked (click, GD\'s fallback): the dashed valid targets — the T rifle slots only', (pick.match(/class="lo-slot[^"]* ok"/g) || []).length === 5 && !/class="lo-slot[^"]* ok" data-lo-slot="r\d" data-team="ct"/.test(pick) && /class="lo-tile pick" data-lo-item="ak"/.test(pick));
// CSS: CS2's numbers at u = 1 (1080 p)
const C = V.LOADOUT_CSS, has = (sel, re) => { const r = new RegExp(sel.replace(/[.#]/g, '\\$&') + '\\{([^}]*)\\}').exec(C); return !!r && re.test(r[1]); };
ok('CSS: the column is 528 tall, slots 160 × 98 (pistols 93), the skinny columns 60', has('#gd-loadout .lo-col', /height:calc\(528\*var\(--u\)\)/) && has('#gd-loadout .lo-col', /width:calc\(160\*var\(--u\)\)/) && has('#gd-loadout .lo-slot', /height:calc\(98\*var\(--u\)\)/) && has('#gd-loadout .lo-col.c1 .lo-slot', /height:calc\(93\*var\(--u\)\)/) && has('#gd-loadout .lo-col.sk', /width:calc\(60\*var\(--u\)\)/));
ok('CSS: team sections 1284 wide at ∓308, buttons 620, agents 332, row slots 64, the grid 664', has('#gd-loadout .lo-team', /width:calc\(1284\*var\(--u\)\)/) && /translateX\(calc\(-308\*var\(--u\)\)\)/.test(C) && /translateX\(calc\(308\*var\(--u\)\)\)/.test(C) && has('#gd-loadout .lo-btn', /width:calc\(620\*var\(--u\)\)/) && has('#gd-loadout .lo-agent', /width:calc\(332\*var\(--u\)\)/) && has('#gd-loadout .lo-row', /width:calc\(64\*var\(--u\)\)/) && has('#gd-loadout .lo-grid', /width:calc\(664\*var\(--u\)\)/));
ok('CSS: CS2\'s team gradients and borders (T rgba(100,81,6,.5) / rgba(214,180,45,.562), CT rgba(29,86,135,.422) / rgba(48,147,234,.679))', /rgba\(100,81,6,\.5\) 75%/.test(C) && /rgba\(214,180,45,\.562\)/.test(C) && /rgba\(29,86,135,\.422\) 75%/.test(C) && /rgba\(48,147,234,\.679\)/.test(C) && /--tc:#eabe54/.test(C) && /--tc:rgb\(150,200,250\)/.test(C));
ok('CSS: the valid drop target — 2 px dashed team colour, inset shadow; dragged-away dark; drop animation 0.2 s', has('#gd-loadout .lo-slot.ok', /outline:calc\(2\*var\(--u\)\) dashed var\(--tc\)/) && /\.lo-slot\.away\{background:rgba\(0,0,0,\.7\)\}/.test(C) && /animation:loDrop \.2s ease-out/.test(C));
ok('CSS: names and prices hidden until the column is hovered (.7)', has('#gd-loadout .lo-slot .nm,#gd-loadout .lo-slot .pr', /opacity:0/) && /\.lo-col:hover \.nm,[^{]*\{opacity:\.7\}/.test(C));
ok('CSS: the item tiles 192 × 184, image box 121 with CS2\'s gradient, a 5 px rarity bar, the 16 px equipped dot', has('#gd-loadout .lo-tile', /width:calc\(192\*var\(--u\)\);height:calc\(184\*var\(--u\)\)/) && /linear-gradient\(rgba\(75,75,75,\.75\),rgba\(175,175,175,\.75\)\)/.test(C) && /height:calc\(5\*var\(--u\)\)/.test(C) && has('#gd-loadout .lo-tile .eq', /width:calc\(16\*var\(--u\)\)/));
ok('CSS: Stratum2 first, GD\'s Barlow ("GD UI") next — never a monospace face', /'Stratum2'/.test(C) && /'GD UI'/.test(C) && !/Menlo|monospace/.test(C));
ok('no per-frame work: no requestAnimationFrame loop, no setInterval in the view', !/setInterval/.test(readFileSync(new URL('../dist/gd-loadout-view.js', import.meta.url), 'utf8')) && (readFileSync(new URL('../dist/gd-loadout-view.js', import.meta.url), 'utf8').match(/requestAnimationFrame/g) || []).length <= 2);

// ── the CS2 UI import as the page reads it (gd-cs2-ui.js) ──
ok('no import: everything null (GD\'s own pictures and words stay)', UI.cs2Icon('kevlar') === null && UI.cs2Name('helmet') === null && UI.cs2Desc('ak') === null && UI.cs2UiFrom(null) === null && UI.cs2UiFrom({}) === null);
const st = UI.cs2UiFrom({ hash: 'ab12', icons: { kevlar: 'equipment/kevlar.svg', helmet: 'equipment/assaultsuit.svg', bad: '../../etc/passwd', 'x y': 'a.svg' }, ui: { undo: 'ui/undo.svg' }, dots: 'bluedots_large.png',
  fonts: [{ family: 'Stratum2 Bold Monodigit', weight: 700, style: 'normal', file: 'fonts/stratum2-bold-monodigit-700.ttf.bin' }, { family: 'x}</style>', file: 'f.bin' }], strings: { names: { helmet: 'Kevlar & Helmet' }, desc: { ak: 'Powerful and reliable.' } } });
ok('buymenu.json → URLs under /user-assets/icons/buymenu/ with the hash; unsafe paths and keys dropped', st.icons.kevlar === '/user-assets/icons/buymenu/equipment/kevlar.svg?h=ab12' && st.icons.helmet.endsWith('assaultsuit.svg?h=ab12') && !st.icons.bad && !st.icons['x y'] && st.ui.undo.endsWith('ui/undo.svg?h=ab12') && st.dots.endsWith('bluedots_large.png?h=ab12'), J(st.icons));
ok('…fonts under CS2\'s own family names (a bad family dropped); @font-face with swap', st.fonts.length === 1 && /@font-face\{font-family:'Stratum2 Bold Monodigit';src:url\('\/user-assets\/icons\/buymenu\/fonts\/stratum2-bold-monodigit-700\.ttf\.bin\?h=ab12'\) format\('truetype'\);font-weight:700;font-style:normal;font-display:swap\}/.test(UI.fontFaceCSS(st.fonts)), UI.fontFaceCSS(st.fonts));
UI.applyCs2Ui(st, null); ok('applied: cs2Icon / cs2UiIcon / cs2Name / cs2Desc answer', UI.cs2Icon('helmet').includes('assaultsuit') && UI.cs2UiIcon('undo').includes('undo.svg') && UI.cs2Name('helmet') === 'Kevlar & Helmet' && UI.cs2Desc('ak') === 'Powerful and reliable.');
const html2 = V.renderLoadout(m); ok('…and the Loadout screen draws CS2\'s gear icons in the skinny slots then', html2.includes('/user-assets/icons/buymenu/equipment/assaultsuit.svg?h=ab12'));
UI.applyCs2Ui(null, null);

// ── the importer (pure parts; the run itself needs the user's CS2 install) ──
ok('importer: every GD gun has a CS2 equipment icon name; the gear the buy menu\'s own (kevlar, assaultsuit, taser, defuser)', W.WEAPONS.every(w => IMP.BUY_ICONS[w.id]) && IMP.BUY_ICONS.kevlar === 'kevlar' && IMP.BUY_ICONS.helmet === 'assaultsuit' && IMP.BUY_ICONS.zeus === 'taser' && IMP.BUY_ICONS.kit === 'defuser' && IMP.BUY_ICONS.incendiary === 'incgrenade' && IMP.BUY_ICONS.decoy === 'decoy');
ok('importer: a description token for every GD gun and the gear', W.WEAPONS.every(w => IMP.DESC_TOKENS[w.id]) && ['kevlar', 'helmet', 'zeus', 'kit', 'flash', 'smoke', 'he', 'molotov', 'incendiary', 'decoy'].every(id => IMP.DESC_TOKENS[id] && IMP.NAME_TOKENS[id]));
const en = Buffer.from('﻿"lang"\n{\n"Tokens"\n{\n\t\t"SFUI_WPNHUD_ASSAULTSUIT"\t\t"Kevlar & Helmet"\n\t\t"csgo_item_desc_ak47"\t"Powerful <b>and</b> reliable.<br>Short \\"bursts\\"."\n\t\t"Other"\t"x"\n}\n}\n', 'utf8');
const tok = IMP.readTokens(en, ['SFUI_WPNHUD_ASSAULTSUIT', 'CSGO_Item_Desc_AK47', 'Missing']);
ok('importer: csgo_english tokens, any case, tags dropped, quotes kept; only those asked for', tok.SFUI_WPNHUD_ASSAULTSUIT === 'Kevlar & Helmet' && tok.CSGO_Item_Desc_AK47 === 'Powerful and reliable. Short "bursts".' && Object.keys(tok).length === 2, J(tok));
ok('importer: UTF-16 csgo_english too', IMP.readTokens(Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from('"SFUI_WPNHUD_KEVLAR" "Kevlar Vest"\n', 'utf16le')]), ['SFUI_WPNHUD_KEVLAR']).SFUI_WPNHUD_KEVLAR === 'Kevlar Vest');
// a minimal TrueType header with a name table (family 16/17) and OS/2 (weight 700, italic)
{ const nm = [[16, 'Stratum2'], [17, 'Bold Italic']], strs = nm.map(([, s]) => Buffer.from(s, 'utf16le').swap16()), nameLen = 6 + nm.length * 12 + strs.reduce((a, b) => a + b.length, 0);
  const head = 12 + 2 * 16, b = Buffer.alloc(head + nameLen + 96); b.writeUInt32BE(0x00010000, 0); b.writeUInt16BE(2, 4);
  b.write('name', 12, 'latin1'); b.writeUInt32BE(head, 20); b.write('OS/2', 28, 'latin1'); b.writeUInt32BE(head + nameLen, 36);
  let o = head; b.writeUInt16BE(0, o); b.writeUInt16BE(nm.length, o + 2); b.writeUInt16BE(6 + nm.length * 12, o + 4); let so = 0;
  nm.forEach(([id], i) => { const r = o + 6 + i * 12; b.writeUInt16BE(3, r); b.writeUInt16BE(1, r + 2); b.writeUInt16BE(0x409, r + 4); b.writeUInt16BE(id, r + 6); b.writeUInt16BE(strs[i].length, r + 8); b.writeUInt16BE(so, r + 10); strs[i].copy(b, o + 6 + nm.length * 12 + so); so += strs[i].length; });
  b.writeUInt16BE(700, head + nameLen + 4); b.writeUInt16BE(1, head + nameLen + 62);
  ok('importer: a font\'s family, weight and style from its name / OS/2 tables', J(IMP.fontInfo(b)) === J({ family: 'Stratum2', sub: 'Bold Italic', weight: 700, style: 'italic' }), J(IMP.fontInfo(b)));
  ok('importer: not a font → null', IMP.fontInfo(Buffer.from('VFONT1 junk junk junk')) === null); }
ok('importer: the font fetch is printed (the user\'s Steam login), never run', /DepotDownloader -app 730 -os windows -depot 2347770 -filelist files_fonts\.txt -dir game -username <your Steam login>/.test(IMP.fontCommand('/x')) && /game\/csgo\/panorama\/fonts\/stratum2\.uifont/.test(IMP.fontCommand('/x')));
const tool = readFileSync(new URL('../tools/import-cs2-buymenu.mjs', import.meta.url), 'utf8');
ok('importer: a main guard, backs up an existing folder, never overwrites (wx)', /process\.argv\[1\][^\n]*fileURLToPath\(import\.meta\.url\)\) await main\(\)/.test(tool) && /\.bak-\$\{/.test(tool) && /flag: 'wx'/.test(tool) && !/DepotDownloader['"`]?\s*,\s*\[/.test(tool));

// ── the main menu: the Loadout card (key 2) and the Esc menu's entry; loaded on first use ──
const menu = readFileSync(new URL('../dist/gd-menu.js', import.meta.url), 'utf8');
ok('main menu: the "Loadout" card (b12 menu: the 2nd of Play · Loadout · Settings · Quit, key 2), its click opens the Loadout screen', /card\('loadout', 'Loadout',/.test(menu) && /else if \(k === 'loadout'\) \{ closeSub\(\); openLoadout\(\); \}/.test(menu) && /\/\^\[1-3\]\$\//.test(menu));
ok('main menu: the Esc menu in a match has Loadout too (back to the Esc menu on close)', /<button data-gm="loadout">Loadout<\/button>/.test(menu) && /act === 'loadout'\) openLoadout\(\(\) => gdMenu\(true\)\)/.test(menu));
ok('main menu: the view is imported lazily (no start-up cost); while open the game counts it as a menu', /import\('\.\/gd-loadout-view\.js'\)/.test(menu) && !/^import[^\n]*gd-loadout-view/m.test(menu) && /get isOpen\(\) \{ return open \|\| startOpen \|\| !!loView; \}/.test(menu));
const ui = readFileSync(new URL('../dist/arena-ui.js', import.meta.url), 'utf8');
ok('arena-ui: the loadout from the store; every change sent to the host and redrawn in an open buy menu', /let mySlots = loadSlots\(\);/.test(ui) && /onSlots\(s => \{ mySlots = s; if \(inArena\(\)\) Promise\.resolve\(sendRaw\(\{ type: 'slots', slots: s \}\)\)/.test(ui) && !/localStorage\.(get|set)Item\('gd\.loadoutSlots'/.test(ui));
console.log(`PASS: gd-loadout-view · ${n} checks`);
