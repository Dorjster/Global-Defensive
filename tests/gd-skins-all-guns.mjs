// 1.9.2 ITEM 16 — skins for every gun (CS2): every gun and the Zeus x27 take a finish, grenades / the bomb / the kit
// none; the wear float's exterior names and short forms (FN, MW, FT, WW, BS) at CS2's bounds; a pattern seed and a name
// tag on any of them (stickers and StatTrak™ removed in 1.9.4: asked for, dropped) (the Zeus too); at least five finishes for every gun and every knife (the built-in set
// everywhere; CS2's own when this computer imported them); and the Zeus's owner kept as a gun's (bought, dropped with G,
// picked up, dropped at death, bought again) so others see the OWNER's finish on it and no kill counts on it
// in anyone's hands — a scripted host replay through arena-logic (the LAN host's code).
//   node tests/gd-skins-all-guns.mjs
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import os from 'node:os'; import path from 'node:path';
import { skinKeyOf, skinKindOf, SKIN_SLOTS, cleanSkin, wearName, wearShort, WEAR_SHORT, skinTitle, skinFor, skinOwner, skinMine, groundSkin, setSkinCatalog, FINISHES } from '../dist/skins.js';
import { startArena, arenaApply, arenaTick } from '../dist/arena-logic.js';
import { hurt } from '../dist/combat-logic.js';
import { WEAPONS, GRENADES, weaponById, EYE } from '../dist/weapons-data.js';
import { KNIFE_IDS } from '../dist/gd-knives.js';
import { wearChoices, WEAR_CONDITIONS } from '../dist/gd-skin-prefs.js';
import { wanted } from '../dist/skin-sync.js';
import { ARENA_MAPS, spawnSlots } from '../dist/arena-maps.js'; import { ARENA } from '../dist/facility-layout.js';
let n = 0; const ok = (name, c, d = '') => { n++; assert(c, name + (d ? ' · ' + d : '')); };
setSkinCatalog(null);

// ── Which items take a skin ──
const GUNS = [...WEAPONS.map(w => w.id), 'zeus'];
ok('every gun and the Zeus x27 is its own skin slot', GUNS.every(id => skinKeyOf(id) === id && SKIN_SLOTS.includes(id)) && GUNS.length === 35);
ok('the Zeus is checked as a taser (its own kind)', skinKindOf('zeus') === 'taser');
const NONE = [...GRENADES.map(g => g.id), 'c4', 'kit'];
ok('grenades, the bomb and the kit take no skin (CS2)', NONE.length >= 8 && NONE.every(id => skinKeyOf(id) === null && skinKindOf(id) === null && !SKIN_SLOTS.includes(id)), NONE.join());
ok('the knife slot: every knife', skinKeyOf('knife') === 'knife' && skinKeyOf('karambit') === 'knife');

// ── Wear: CS2's exterior bounds (FN < .07 ≤ MW < .15 ≤ FT < .38 ≤ WW < .45 ≤ BS) and short forms ──
const W = [[0, 'Factory New', 'FN'], [.0699, 'Factory New', 'FN'], [.07, 'Minimal Wear', 'MW'], [.1499, 'Minimal Wear', 'MW'], [.15, 'Field-Tested', 'FT'], [.3799, 'Field-Tested', 'FT'], [.38, 'Well-Worn', 'WW'], [.4499, 'Well-Worn', 'WW'], [.45, 'Battle-Scarred', 'BS'], [1, 'Battle-Scarred', 'BS']];
ok('wear float → exterior name and short form at every CS2 bound', W.every(([w, nm, sh]) => wearName(w) === nm && wearShort(w) === sh), JSON.stringify(W.map(([w]) => [w, wearName(w), wearShort(w)])));
ok('five exteriors, each with its short form', Object.keys(WEAR_SHORT).length === 5 && WEAR_CONDITIONS.every(([nm, , , sh]) => WEAR_SHORT[nm] === sh));
ok('the loadout\'s wear buttons carry the short forms', wearChoices([0, 1]).map(c => c.short).join() === 'FN,MW,FT,WW,BS' && wearChoices([0, .08]).map(c => c.short).join() === 'FN,MW');

// ── Seed and name tag on every gun; stickers and StatTrak™ asked for are dropped (the host's check, 1.9.4) ──
for (const id of GUNS) { const kind = skinKindOf(id), s = cleanSkin({ finish: 'web', wear: .2, seed: 661, st: true, name: 'My ' + id, stickers: [{ id: 'gg', slot: 0 }] }, kind, null, id);
  ok(`${id}: finish, wear, seed and name tag kept; the sticker and StatTrak™ dropped`, s.finish === 'web' && s.wear === .2 && s.seed === 661 && s.st === false && s.kills === 0 && s.name === 'My ' + id && Array.isArray(s.stickers) && s.stickers.length === 0); }
ok('the Zeus: five stickers sent are dropped, not refused', (() => { const z = cleanSkin({ finish: 'web', stickers: [0, 1, 2, 3, 4].map(i => ({ id: 'gg', slot: i })) }, 'taser', null, 'zeus'); return z.finish === 'web' && !z.stickers.length; })());
ok('a StatTrak™ ask and a count sent: neither kept', (() => { const z = cleanSkin({ finish: 'web', st: true, kills: 999 }, 'taser', null, 'zeus'); return z.kills === 0 && z.st === false; })());
ok('a seed outside 1…1000 is refused', ['0', 1001, 1.5].every(v => { try { cleanSkin({ finish: 'web', seed: v }, 'rifle', null, 'ak'); return false; } catch { return true; } }));
ok('CS2\'s full title: Zeus x27 | Crimson Web (Field-Tested) (no StatTrak™, even on a record that asks)', skinTitle('Zeus x27', { finish: 'web', wear: .2, st: true }) === 'Zeus x27 | Crimson Web (Field-Tested)');

// ── At least five finishes for every gun and every knife ──
const built = Object.keys(FINISHES).filter(f => f !== 'none');
ok('the built-in set (no import): ' + built.length + ' finishes for every gun, the Zeus and every knife', built.length >= 5);
// CS2's own, when this computer imported them (the owner's app folder; CI has none: skipped there)
const APP = process.env.GD_ASSETS_DIR || path.join(os.homedir(), 'Library', 'Application Support', 'Global Defensive', 'assets'), CAT = path.join(APP, 'skins', 'skins.json');
if (existsSync(CAT)) { const cat = JSON.parse(readFileSync(CAT, 'utf8')), few = GUNS.filter(id => Object.keys(cat.weapons?.[id]?.finishes || {}).length < 5);
  ok('imported CS2 finishes: at least five for every gun and the Zeus · short: ' + few.join(','), !few.length);
  const stars = KNIFE_IDS.filter(k => k !== 'default'), perKnife = Object.fromEntries(stars.map(k => [k, Object.values(cat.knives || {}).filter(f => f.models?.[k]).length]));
  ok('imported CS2 knife finishes: at least five for every star knife', stars.every(k => perKnife[k] >= 5), JSON.stringify(perKnife));
  setSkinCatalog(cat); const z = cleanSkin({ finish: 'cs2:zeus_thunder_god', wear: .3, seed: 7 }, 'taser', null, 'zeus');
  ok('a CS2 Zeus finish (Olympus) passes the host\'s check with its wear range', z.finish === 'cs2:zeus_thunder_god' && z.wear === .3);
  setSkinCatalog(null);
} else console.log('  (no imported CS2 finishes at ' + CAT + ': the per-gun CS2 counts are skipped)');

// ── The Zeus keeps its owner, as a gun (host replay) ──
const sp = spawnSlots(ARENA_MAPS.dust2, 't')[0], X = ARENA.cx + sp[0], Z = ARENA.cz + sp[1], Y = sp[2] + EYE, T0 = 1e9;
const pose = (dx = 0) => ({ x: X + dx, y: Y, z: Z, yaw: 0, fy: sp[2] });
const cp = spawnSlots(ARENA_MAPS.dust2, 'ct')[0], ctPose = { x: ARENA.cx + cp[0], y: cp[2] + EYE, z: ARENA.cz + cp[1], yaw: 0, fy: cp[2] };   // (Ann is a CT: she buys in her own spawn)
function match() { const g = { levels: {} }; startArena(g, { map: 'dust2', kind: 'defuse', bots: 0 }, T0); const d = g.combat.d; d.teams = { ann: 'ct', bo: 't', cy: 't' }; d.money = { ann: 16000, bo: 16000, cy: 16000 };
  const P = [{ name: 'Ann', pose: ctPose }, { name: 'Bo', pose: pose(1) }, { name: 'Cy', pose: pose(2) }];
  for (const [who, f] of [['Ann', 'asiimov'], ['Bo', 'web'], ['Cy', 'gold']]) arenaApply(g, { type: 'skin', weapon: 'zeus', skin: { finish: f, st: true, name: who + ' tag' } }, who, P, T0);
  return { g, P }; }
const take = (g, who, it, t) => arenaApply(g, { type: 'pickup', id: it.id }, who, [{ name: who, pose: { x: it.x, y: (it.y || 0) + EYE, z: it.z, yaw: 0 } }], t);
const fin = (g, holder) => skinFor(g.arena, holder, 'zeus')?.finish ?? null;
{ const { g, P } = match();
  ok('the room keeps a Zeus skin per player (the host checked it)', g.arena.skins.ann.zeus?.finish === 'asiimov' && g.arena.skins.ann.zeus.name === 'Ann tag' && g.arena.skins.ann.zeus.st === false);
  arenaApply(g, { type: 'buy-zeus' }, 'Ann', P, T0 + 1);
  ok('bought: the buyer\'s Zeus wears her skin, no owner mark', g.arena.loadout.ann.zeus && fin(g, 'Ann') === 'asiimov' && !g.arena.loadout.ann.own);
  arenaApply(g, { type: 'drop', slot: 'zeus' }, 'Ann', P, T0 + 2); const it = g.combat.ground.find(x => x.item === 'zeus');
  ok('dropped with G: the Zeus on the ground carries its owner and shows her finish', it?.own === 'ann' && groundSkin(g.arena, it)?.finish === 'asiimov', JSON.stringify(it));
  ok('the owner rides the combat frame to every page', JSON.parse(JSON.stringify(g.combat)).ground.find(x => x.item === 'zeus').own === 'ann');
  take(g, 'Bo', it, T0 + 2000);
  ok('Bo picks it up: Ann\'s finish in Bo\'s hands (CS2: the owner\'s), not his own', g.arena.loadout.bo.zeus && fin(g, 'Bo') === 'asiimov' && skinOwner(g.arena, 'Bo', 'zeus') === 'ann' && g.arena.loadout.bo.own?.zeus?.k === 'ann', JSON.stringify(g.arena.loadout.bo));
  ok('…not his (skinMine false; no StatTrak™ display to read ERROR!)', skinMine(g.arena, 'Bo', 'zeus') === false && skinMine(g.arena, 'Ann', 'zeus') === true);
  const k0 = g.arena.skins.ann.zeus.kills | 0; hurt(g, 'Bo', 'Ann', weaponById('zeus'), 500, 'chest', T0 + 2100);
  ok('Bo kills with Ann\'s Zeus: no count moves', k0 === 0 && (g.arena.skins.ann.zeus.kills | 0) === 0 && (g.arena.skins.bo.zeus.kills | 0) === 0);
  g.combat.down = {}; g.combat.hp = {};
  arenaApply(g, { type: 'drop', slot: 'zeus' }, 'Bo', P, T0 + 3000); const it2 = g.combat.ground.find(x => x.item === 'zeus');
  ok('dropped again by Bo: still Ann\'s, Bo\'s owner mark gone', it2?.own === 'ann' && !g.arena.loadout.bo.own?.zeus && !g.arena.loadout.bo.zeus);
  g.arena.loadout.ann.zeus = false; take(g, 'Ann', it2, T0 + 6000);
  ok('back in the owner\'s hands: hers, no mark', fin(g, 'Ann') === 'asiimov' && !g.arena.loadout.ann.own);
  hurt(g, 'Ann', 'Bo', weaponById('zeus'), 500, 'chest', T0 + 6100);
  ok('…nor her own kill with it (no StatTrak™)', g.arena.skins.ann.zeus.kills === 0 && !g.arena.skins.ann.zeus.st); }
{ const { g, P } = match(); g.arena.loadout.cy = { primary: null, secondary: 'pistol', nades: [], zeus: true, own: { zeus: { w: 'zeus', k: 'ann' } } };
  ok('Cy carries Ann\'s Zeus (picked up earlier): Ann\'s finish', fin(g, 'Cy') === 'asiimov');
  g.arena.loadout.cy.zeus = false; delete g.arena.loadout.cy.own; arenaApply(g, { type: 'buy-zeus' }, 'Cy', P, T0 + 1);
  ok('a Zeus Cy buys is Cy\'s: her own finish', fin(g, 'Cy') === 'gold' && !g.arena.loadout.cy.own); }
{ const { g, P } = match(); g.arena.loadout.cy = { primary: null, secondary: 'pistol', nades: [], zeus: true, own: { zeus: { w: 'zeus', k: 'ann' } } };
  hurt(g, 'Ann', 'Cy', weaponById('m4'), 500, 'head', T0 + 10); arenaTick(g, P, .05, T0 + 20);
  const it = g.combat.ground.find(x => x.item === 'zeus');
  ok('dropped at death (mp_death_drop_taser 1): the Zeus keeps its owner Ann', it?.own === 'ann' && groundSkin(g.arena, it)?.finish === 'asiimov', JSON.stringify(g.combat.ground.map(x => [x.item, x.own])));
  ok('the dead start again with a clean loadout (no owner marks)', !g.arena.loadout.cy.own); }
{ const { g, P } = match(); arenaApply(g, { type: 'buy-zeus' }, 'Bo', P, T0 + 1); hurt(g, 'Ann', 'Bo', weaponById('m4'), 500, 'head', T0 + 10); arenaTick(g, P, .05, T0 + 20);
  const it = g.combat.ground.find(x => x.item === 'zeus');
  ok('Bo\'s own Zeus dropped at death: Bo\'s finish on the ground', it?.own === 'bo' && groundSkin(g.arena, it)?.finish === 'web'); }

// ── Every view draws it through the same lookups (no per-weapon lists left out) ──
const src = f => readFileSync(new URL('../dist/' + f, import.meta.url), 'utf8');
ok('world models: the Zeus is skinnable (only grenades, the bomb and the kit are left plain)', /NO_SKIN = new Set\(\['he', 'flash', 'smoke', 'molotov', 'decoy', 'incendiary', 'c4', 'kit'\]\)/.test(src('weapon-models.js')));
ok('the inspect\'s name tag hangs on the Zeus (CS2 attachments); the StatTrak™ module is never built (STATTRAK = false)', /\bzeus: \{ st: \[[^\]]*\], nt: \[/.test(src('gd-vm-modules.js')) && /export const STATTRAK = false;/.test(src('gd-vm-modules.js')) && /if \(STATTRAK && A\.st\)/.test(src('gd-vm-modules.js')));
ok('the loadout\'s Zeus row opens its finishes and shows the one worn', /D\.loRow === 'zeus'\) \{ openSkins/.test(src('gd-loadout-view.js')) && /wornIcon\('zeus', m\.skins\?\.zeus\)/.test(src('gd-loadout-view.js')));
ok('every page prefetches a carried Zeus\'s CS2 finish (skin-sync wanted) and re-plans when a Zeus changes hands', /if \(l\?\.zeus\) add\('zeus', skinFor\(A, who, 'zeus'\)/.test(src('skin-sync.js')) && /A\.loadout\[n\]\?\.zeus \? 1 : 0/.test(src('skin-sync.js')) && Array.isArray(wanted({ loadout: { bo: { zeus: true } }, skins: {} }, [], 'bo')));
ok('the in-match skins menu files the Zeus under Gear', /\['gear', 'Gear'\]/.test(src('arena-ui.js')) && /taser: 'gear'/.test(src('arena-ui.js')));
// (1.9.4) the browser check of every gun over LAN sees the fight as it is: it never opens the skin gate itself — with
// setSkinGate(() => true) it measured a quiet moment, never a guest alive and out of menus
{ const b = readFileSync(new URL('./browser/gd-skins-all-guns-lan-e2e.mjs', import.meta.url), 'utf8');
  ok('tests/browser/gd-skins-all-guns-lan-e2e.mjs never forces the skin gate (no setSkinGate / setFetchGate), checks every gun imported, the ground, the gloves and the loaders\' idle', !/setSkinGate|setFetchGate|skinGate\s*=/.test(b) && /Object\.keys\(man\.weapons\)/.test(b) && /groundModes/.test(b) && /gloveMeshes/.test(b) && /__wake/.test(b)); }
console.log(`PASS: gd-skins-all-guns · ${n} checks`);
