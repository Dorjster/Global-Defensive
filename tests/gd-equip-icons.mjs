// 1.9.2 ITEM 17: CS2's equipment icons everywhere GD draws a weapon (dist/gd-equip-icons.js) — the audit of the one table
// (every GD gun, knife, grenade and piece of gear has CS2's icon name; the two importers agree with it), the lookup over
// either import (kill feed / buy menu), the T stock knife (knife_t), the silencer-off and older-import fallbacks, the
// scoreboard's status column (CS2's elimination / bomb_c4 / defuser), and that every page uses this lookup (the buy
// menu and its Dropped Weapons strip, the Loadout screen, the kill feed and the death panel, the HUD, the scoreboard).
// With the CS2 install at ~/CS2-extract, every name is also checked against its panorama/images/icons list.
//   node tests/gd-equip-icons.mjs
import assert from 'node:assert/strict'; import { existsSync, readFileSync } from 'node:fs'; import { execFileSync } from 'node:child_process';
import os from 'node:os'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), src = f => readFileSync(path.join(ROOT, f), 'utf8');
const E = await import('../dist/gd-equip-icons.js');
const { WEAPONS, KNIVES, GRENADES, C4, ZEUS, DARJA_GUN } = await import('../dist/weapons-data.js');
const { STAR_KNIVES, KNIFE_IDS } = await import('../dist/gd-knives.js');
const { BUY_ICONS } = await import('../tools/import-cs2-buymenu.mjs');
const RP = await import('../dist/gd-round-panel.js');
let n = 0; const ok = (name, c, d = '') => { n++; assert(c, name + (d !== '' ? ' · ' + String(d).slice(0, 400) : '')); console.log('ok  ', name); };

// ── the audit: every item GD can draw has CS2's icon ──
const GEAR = ['kevlar', 'helmet', 'kit'], items = [...WEAPONS, ...KNIVES, ...GRENADES, C4, ZEUS, DARJA_GUN].filter(Boolean).map(w => w.id).concat(GEAR, 'usps_off', 'm4s_off', 'inferno', 'knife_t');
const noName = items.filter(id => !E.equipIconName(id));
ok(`all ${items.length} GD items have a CS2 icon name`, !noName.length, noName.join());
// CS2's names (weapons.vdata m_szName without weapon_; panorama/images/icons/equipment)
const CS2 = { pistol: 'glock', usps: 'usp_silencer', p2000: 'hkp2000', elite: 'elite', p250: 'p250', fiveseven: 'fiveseven', tec9: 'tec9', cz75: 'cz75a', deagle: 'deagle', revolver: 'revolver',
  mac10: 'mac10', mp9: 'mp9', mp7: 'mp7', smg: 'mp5sd', ump45: 'ump45', p90: 'p90', bizon: 'bizon', shotgun: 'nova', xm1014: 'xm1014', mag7: 'mag7', sawedoff: 'sawedoff', lmg: 'm249', negev: 'negev',
  galil: 'galilar', famas: 'famas', ak: 'ak47', m4: 'm4a1', m4s: 'm4a1_silencer', sg553: 'sg556', aug: 'aug', ssg08: 'ssg08', sniper: 'awp', scar20: 'scar20', g3sg1: 'g3sg1',
  he: 'hegrenade', flash: 'flashbang', smoke: 'smokegrenade', decoy: 'decoy', molotov: 'molotov', incendiary: 'incgrenade', c4: 'c4', zeus: 'taser', kevlar: 'kevlar', helmet: 'assaultsuit', kit: 'defuser',
  knife: 'knife', karambit: 'knife_karambit', usps_off: 'usp_silencer_off', m4s_off: 'm4a1_silencer_off' };
const wrong = Object.entries(CS2).filter(([id, nm]) => E.equipIconName(id) !== nm).map(([id, nm]) => `${id}: ${E.equipIconName(id)} ≠ ${nm}`);
ok('each GD id maps to CS2\'s own icon name', !wrong.length, wrong.join('; '));
ok('every gun in weapons-data.js is in the CS2 list above (none left on a GD picture)', WEAPONS.every(w => CS2[w.id]), WEAPONS.filter(w => !CS2[w.id]).map(w => w.id).join());
// knives: every chosen knife its own CS2 icon; the stock knife per side
for (const k of KNIFE_IDS) if (k !== 'default') ok(`knife ${k} → ${STAR_KNIVES[k].icon}`, E.equipIconName('knife', { knife: k, side: 't' }) === STAR_KNIVES[k].icon && E.equipIconName('knife', { knife: k, side: 'ct' }) === STAR_KNIVES[k].icon);
ok('a Terrorist\'s stock knife is CS2\'s knife_t', E.equipIconName('knife', { side: 't' }) === 'knife_t' && E.equipIconName('knife', { knife: 'default', side: 't' }) === 'knife_t');
ok('a CT\'s (or no side\'s) stock knife is CS2\'s knife', E.equipIconName('knife', { side: 'ct' }) === 'knife' && E.equipIconName('knife') === 'knife');
ok('unknown ids → null', E.equipIconName('nope') === null && E.equipIconName('') === null && E.equipIconName(null) === null && E.equipIconName('toString') === null);

// ── the two importers agree with the table ──
const kfSrc = src('tools/import-cs2-killfeed.mjs'), lit = /const WEAPON_ICONS = (\{[\s\S]*?\n\});/.exec(kfSrc);
ok('the kill-feed importer has its WEAPON_ICONS table', !!lit);
const KFW = Function('return ' + lit[1].replace(/\/\/[^\n]*/g, ''))();
const kfOff = Object.entries(KFW).filter(([id, nm]) => { if (id.startsWith('knife:')) return nm !== STAR_KNIVES[id.slice(6)]?.icon; if (id === 'helmet') return nm !== 'armor_helmet'; return E.equipIconName(id) !== nm; }).map(([id, nm]) => id + ':' + nm);
ok('kill-feed importer = the table (helmet: the HUD\'s armor_helmet; knife:<style>: gd-knives.js icons)', !kfOff.length, kfOff.join());
ok('kill-feed importer brings knife_t and the status icons', KFW.knife_t === 'knife_t' && /STATUS_ICONS = \{ dead: 'elimination', bomb: 'bomb_c4' \}/.test(kfSrc) && /\.\.\.\(Object\.keys\(status\)\.length \? \{ status \} : \{\}\)/.test(kfSrc));
const bmOff = Object.entries(BUY_ICONS).filter(([id, nm]) => E.equipIconName(id) !== String(nm).replace(/^equipment\//, '').replace(/\.svg$/, '')).map(([id, nm]) => id + ':' + nm);
ok('buy-menu importer = the table', !bmOff.length, bmOff.join());

// ── the lookup over the imports ──
const KF = { hash: 'abc', weapons: { ak: 'ak47', knife: 'knife', usps: 'usp_silencer', kit: 'defuser', c4: 'c4' }, status: { dead: 'elimination', bomb: 'bomb_c4' } };
const BM = { ak: '/user-assets/icons/buymenu/equipment/ak47.svg?h=9', knife_t: '/user-assets/icons/buymenu/equipment/knife_t.svg?h=9', helmet: '/user-assets/icons/buymenu/equipment/assaultsuit.svg?h=9', zeus: '/user-assets/icons/buymenu/equipment/taser.svg?h=9' };
let t = E.equipIconTable(KF, null);
ok('kill-feed only: ak → its file', E.equipIconIn(t, 'ak') === '/user-assets/icons/killfeed/ak47.svg?h=abc', E.equipIconIn(t, 'ak'));
ok('kill-feed only: a T knife falls back to knife (an older import)', E.equipIconIn(t, 'knife', { side: 't' }) === '/user-assets/icons/killfeed/knife.svg?h=abc');
ok('kill-feed only: USP-S silencer off falls back to the USP-S', E.equipIconIn(t, 'usps_off') === '/user-assets/icons/killfeed/usp_silencer.svg?h=abc');
ok('kill-feed only: the gear the buy menu draws (no Zeus) → null, the page keeps its own', E.equipIconIn(t, 'zeus') === null);
t = E.equipIconTable(null, BM);
ok('buy-menu only: the feed\'s guns come from the buy menu\'s folder', E.equipIconIn(t, 'ak') === BM.ak);
t = E.equipIconTable(KF, BM);
ok('both: knife_t from the buy menu, the rest from the feed', E.equipIconIn(t, 'knife', { side: 't' }) === BM.knife_t && E.equipIconIn(t, 'ak') === '/user-assets/icons/killfeed/ak47.svg?h=abc');
ok('both: Kevlar & Helmet is assaultsuit, the Zeus taser', E.equipIconIn(t, 'helmet') === BM.helmet && E.equipIconIn(t, 'zeus') === BM.zeus);
ok('a bad name in a manifest is dropped', E.killfeedNames({ weapons: { a: '../x', b: 'ok_1' } }).map(x => x[0]).join() === 'ok_1');
ok('no imports → null everywhere', E.equipIconIn(null, 'ak') === null && E.equipIconIn(E.equipIconTable(null, null), 'ak') === null);
// the page's own table
E.setEquipIconSources(KF, BM);
ok('page table: equipIcon / statusIcon', E.equipIcon('knife', { side: 't' }) === BM.knife_t && E.statusIcon('dead') === '/user-assets/icons/killfeed/elimination.svg?h=abc' && E.statusIcon('bomb') === '/user-assets/icons/killfeed/bomb_c4.svg?h=abc' && E.statusIcon('kit') === '/user-assets/icons/killfeed/defuser.svg?h=abc');
E.setEquipIconSources({ hash: 'z', weapons: { c4: 'c4' } }, null);
ok('status: an import without bomb_c4 shows the C4\'s icon; without elimination → null (GD\'s mark)', E.statusIcon('bomb') === '/user-assets/icons/killfeed/c4.svg?h=z' && E.statusIcon('dead') === null);
const v0 = E.equipIconsVersion(); let hit = 0; const off = E.loadEquipIcons(() => hit++); E.setEquipIconSources(null, null); off();
ok('subscribers hear a change; the version moves; no imports → hasEquipIcons false', hit === 1 && E.equipIconsVersion() > v0 && !E.hasEquipIcons());

// ── the scoreboard's status column ──
ok('status order: dead, then the bomb, then the kit', E.boardStatus({ dead: true, bomb: true, kit: true }) === 'dead' && E.boardStatus({ bomb: true, kit: true }) === 'bomb' && E.boardStatus({ kit: true }) === 'kit' && E.boardStatus({}) === null);
ok('CS2\'s status pictures', E.STATUS_ICON.dead === 'elimination' && E.STATUS_ICON.bomb === 'bomb_c4' && E.STATUS_ICON.kit === 'defuser');
{ const d = { teams: { a: 'ct', b: 't' }, score: { ct: 1, t: 2 }, money: {}, kits: { a: 1 } }, C = { kills: {}, deaths: {}, assists: {}, names: { a: 'a', b: 'b' } };
  const html = RP.boardHTML({ d, C, ms: null, list: ['a', 'b'], viewerTeam: 'ct', me: 'a', isDown: () => false, status: nm => nm === 'a' ? '<img src="/k.svg">' : '' });
  ok('Defuse board: the status cell is the first header and the first cell of each row', /<tr><th class="gb-st"><\/th><th class="gb-ping">PING<\/th>/.test(html) && /<tr class="[^"]*"><td class="gb-st"><img src="\/k\.svg"><\/td><td class="gb-ping">/.test(html), html.slice(0, 600));
  ok('Defuse board: an empty status cell for the others', /<td class="gb-st"><\/td><td class="gb-ping">/.test(html));
  ok('Defuse board: the status column has CS2\'s 24 px cell', /#ar-board \.gb-st\{width:24px;padding:2px/.test(RP.ROUND_PANEL_CSS)); }

// ── every page draws through the one lookup (source audit) ──
const ui = src('dist/arena-ui.js'), hud = src('dist/gd-hud.js'), lo = src('dist/gd-loadout-view.js'), dp = src('dist/gd-death-panel.js');
ok('arena-ui: imports gd-equip-icons', /import \{ equipIcon, statusIcon, boardStatus, loadEquipIcons \} from '\.\/gd-equip-icons\.js'/.test(ui));
ok('kill feed: kfGun draws equipIcon with the killer\'s knife and side', /const kfGun = \(id, kn, side\) => \{[^\n]*\n\s*const u = equipIcon\(id, \{ knife: kn, side \}\)/.test(ui) && /kfGun\(f\.wm === 0 \? f\.wid \+ '_off' : f\.wid, kn, side\)/.test(ui) && /g\(\)\.arena\?\.knives\?\.\[key\(f\.by\)\], d\.teams\[key\(f\.by\)\]\)/.test(ui));
ok('kill feed: no weapon icon is read from killfeed.json\'s own table any more', !/KF\.w\[/.test(ui) && !/KF\?\.w\[/.test(ui) && !/KF\.w\.knife/.test(ui));
ok('death panel: the gun with the killer\'s side', /art\.gun\(dn\.wm === 0 \? dn\.wid \+ '_off' : dn\.wid, kn, G\.combat\?\.d\?\.teams\?\.\[key\(dn\.by\)\] \|\| null\)/.test(dp) && /gun: \(id, kn, side\) => kfGun\(id, kn, side\)/.test(ui));
ok('buy menu + Dropped Weapons strip: art() takes equipIcon first', /const art = id => \{ const u = equipIcon\(id, \{ side: myTeam\(\) \}\)/.test(ui) && /renderGroundStrip\(res, gGone, \{ art,/.test(ui));
ok('buy menu redraws when the icons arrive', /loadEquipIcons\(\(\) => \{ if \(buyOpen\) buy\(true\); \}\)/.test(ui));
ok('scoreboard: status cells (Defuse and Deathmatch), no emoji marks for bomb / kit / dead', /status: stCell \}\)/.test(ui) && /<td class="gb-st">\$\{stCell\(n\)\}<\/td>/.test(ui) && !/title="bomb">💣<\/span>/.test(ui) && !/title="defuse kit">🔧<\/span>/.test(ui) && !/<small>☠<\/small>/.test(ui));
ok('scoreboard: the bomb mark only for your own team (as before)', /bomb: !!d && d\.bomb\?\.carrier === k && myTeam\(\) === d\.teams\?\.\[k\]/.test(ui));
ok('HUD: iconOf → equipIcon with the side; the list redraws on a side or icon change', /const iconOf = \(id, knife, side\) => equipIcon\(id, \{ knife, side \}\)/.test(hud) && /iconOf\(ic, kn, side\)/.test(hud) && /WL\.side === side && WL\.iv === iv/.test(hud) && /side = d\?\.teams\?\.\[k\] \|\| null, iv = equipIconsVersion\(\)/.test(hud));
ok('Loadout: stock items, the knife row, the Zeus, the drag ghost and the finishes panel use CS2\'s icon', /src="\$\{esc\(skinOf\(m, id\)\.img \|\| loPic\(id\)\)\}"/.test(lo) && /equipIcon\(kid, ko\) \|\| loImg\(kid\)/.test(lo) && /loPic\('zeus'\)/.test(lo) && /loPic\(drag\.id\)/.test(lo) && /defaultIcon: m\.skin\.target === 'gloves' \? null : m\.skin\.target === 'knife' \? loPic\(/.test(lo));
ok('Loadout: the GD renders only behind loPic (no direct loImg in the pages)', (lo.match(/loImg\(/g) || []).length === 2, (lo.match(/loImg\(/g) || []).length);

// ── the Loadout screen, rendered (node: no DOM needed for the HTML) ──
{ const LV = await import('../dist/gd-loadout-view.js');
  E.setEquipIconSources(KF, { ...BM, usps: '/user-assets/icons/buymenu/equipment/usp_silencer.svg?h=9' });
  ok('loPic: CS2\'s icon when imported, GD\'s render otherwise', LV.loPic('ak') === '/user-assets/icons/killfeed/ak47.svg?h=abc' && /icons\/w-negev\.png$/.test(LV.loPic('negev')));
  ok('loPic: the T stock knife', LV.loPic('knife', { side: 't' }) === BM.knife_t);
  E.setEquipIconSources(null, null); }

// ── against the CS2 install (when this computer has it) ──
const VPK = path.join(os.homedir(), 'CS2-extract/game/game/csgo/pak01_dir.vpk'), S2V = path.join(os.homedir(), 'CS2-extract/tools/s2v/Source2Viewer-CLI');
if (existsSync(VPK) && existsSync(S2V)) {
  let list = ''; try { list = execFileSync(S2V, ['-i', VPK, '-l'], { encoding: 'utf8', maxBuffer: 1 << 30, stdio: ['ignore', 'pipe', 'ignore'] }); } catch (e) { list = e.stdout || ''; }
  const have = new Set([...list.matchAll(/^panorama\/images\/icons\/(equipment|ui)\/([\w.-]+)\.vsvg_c/gm)].map(m => m[1] + '/' + m[2]));
  if (have.size) {
    const names = new Set(Object.values(E.EQUIP_ICON).concat(Object.values(STAR_KNIVES).map(k => k.icon), 'knife_t')), miss = [...names].filter(nm => !have.has('equipment/' + nm));
    ok(`CS2 install: all ${names.size} equipment icon names exist (panorama/images/icons/equipment)`, !miss.length, miss.join());
    ok('CS2 install: the status icons exist (icons/ui/elimination, bomb_c4; equipment/defuser)', have.has('ui/elimination') && have.has('ui/bomb_c4') && have.has('equipment/defuser'));
  } else console.log('skip CS2 install check (listing failed)');
} else console.log('skip CS2 install check (no ~/CS2-extract)');
console.log(`gd-equip-icons: ${n} checks passed`);
