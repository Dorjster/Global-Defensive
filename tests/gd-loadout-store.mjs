// Global Defensive (b8): the loadout store (dist/gd-loadout-store.js) the main menu's Loadout screen edits and the buy
// menu reads — saved at once, the old { s0 } save migrated, a change event (and another window's 'storage' event), CS2's
// swap on a gun another slot holds, nothing illegal ever stored — and the host (arena-logic 'slots') trusting none of it:
// it cleans whatever a client sends and sells a player only their own loadout's guns.
//   node tests/gd-loadout-store.mjs
import assert from 'node:assert/strict';
const mem = new Map(); globalThis.localStorage = { getItem: k => mem.has(k) ? mem.get(k) : null, setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k) };
const ET = new EventTarget(); globalThis.addEventListener = ET.addEventListener.bind(ET); globalThis.removeEventListener = ET.removeEventListener.bind(ET); globalThis.dispatchEvent = ET.dispatchEvent.bind(ET);
let T = 1000; globalThis.performance = { now: () => T, mark() {}, measure() {}, getEntriesByName: () => [] };
const S = await import('../dist/gd-loadout-store.js');
const W = await import('../dist/weapons-data.js');
const { LOADOUT_KEYS, LOADOUT_DEFAULT, slotChoices } = W;
let n = 0; const ok = (name, c, d = '') => { n++; assert(c, name + (d !== '' ? ' · ' + String(d).slice(0, 300) : '')); console.log('ok  ', name); };
const J = JSON.stringify;

// ── load / migrate ──
ok('nothing saved: CS2\'s defaults for both sides (GD keeps the USP-S as the CT\'s starting pistol)', J(S.loadSlots()) === J({ ct: LOADOUT_DEFAULT.ct, t: LOADOUT_DEFAULT.t }));
mem.set(S.LOADOUT_KEY, J({ s0: 'p2000' })); let s = S.loadSlots();
ok('an old v53 save { s0 } is read as the CT\'s starting pistol; the rest the defaults', s.ct.s0 === 'p2000' && s.t.s0 === 'pistol' && s.ct.r1 === 'm4s', J(s));
mem.set(S.LOADOUT_KEY, '{not json'); ok('a broken save: the defaults, no throw', J(S.loadSlots()) === J({ ct: LOADOUT_DEFAULT.ct, t: LOADOUT_DEFAULT.t }));
mem.set(S.LOADOUT_KEY, J({ ct: { s0: 'pistol', s1: 'tec9', r1: 'ak', m0: 'mag7', m1: 'mag7', r2: 'm4s' }, t: { s0: 'usps', r0: 'm4', m0: 'sawedoff' }, x: 1 })); s = S.loadSlots();
ok('illegal choices dropped: a Glock / Tec-9 / AK-47 for a CT, a USP-S / M4A4 for a T — each slot its default (or the first free choice)', s.ct.s0 === 'usps' && s.ct.s1 === 'elite' && s.ct.r1 === 'm4' /* (its default, the M4A1-S, is in rifle 3 already: the first free choice) */ && s.ct.r2 === 'm4s' && s.t.s0 === 'pistol' && s.t.r0 === 'galil', J(s));
ok('…a gun twice on a side: the second slot takes another (each gun once per side)', s.ct.m0 === 'mag7' && s.ct.m1 !== 'mag7' && new Set(Object.values(s.ct)).size === 15 && new Set(Object.values(s.t)).size === 15, J(s.ct));
ok('…the T\'s Sawed-Off kept (a T Mid-Tier choice)', s.t.m0 === 'sawedoff');
for (const t of ['ct', 't']) ok(`${t}: every stored slot holds a gun the slot may hold`, LOADOUT_KEYS.every(k => slotChoices(k, t).includes(s[t][k])));

// ── save / event / swap ──
mem.clear(); const seen = []; const off = S.onSlots(x => seen.push(x));
let r = S.setSlot('ct', 'r1', 'm4'); ok('setSlot: the M4A4 into rifle 2 (CT) — saved at once, an event', r.changed && JSON.parse(mem.get(S.LOADOUT_KEY)).ct.r1 === 'm4' && seen.length === 1 && seen[0].ct.r1 === 'm4' && r.swappedFrom === null, J([r, seen.length]));
r = S.setSlot('ct', 'r1', 'm4s'); ok('…the M4A1-S back into rifle 2: nothing to swap (it was out)', r.changed && r.slots.ct.r1 === 'm4s' && !Object.values(r.slots.ct).includes('m4') && r.swappedFrom === null);
r = S.setSlot('ct', 'r2', 'm4'); ok('both M4s at once (CS2 allows it): M4A4 into rifle 3', r.changed && r.slots.ct.r1 === 'm4s' && r.slots.ct.r2 === 'm4');
r = S.setSlot('ct', 'r1', 'm4'); ok('a gun another slot holds swaps (CS2): M4A4 rifle 3 → 2, the M4A1-S goes to rifle 3', r.changed && r.slots.ct.r1 === 'm4' && r.slots.ct.r2 === 'm4s' && r.swappedFrom === 'r2', J(r));
r = S.setSlot('t', 's3', 'cz75'); ok('T: CZ75-Auto in pistol 4 (in place of the Tec-9)', r.changed && r.slots.t.s3 === 'cz75' && !Object.values(r.slots.t).includes('tec9'));
r = S.setSlot('t', 's4', 'revolver'); ok('T: R8 Revolver in place of the Desert Eagle', r.slots.t.s4 === 'revolver');
r = S.setSlot('ct', 'm2', 'mp7'); ok('CT: MP7 in place of the MP5-SD', r.slots.ct.m2 === 'mp7' && !Object.values(r.slots.ct).includes('smg'));
r = S.setSlot('ct', 's0', 'p2000'); ok('CT: starting pistol P2000 instead of USP-S', r.slots.ct.s0 === 'p2000');
const before = mem.get(S.LOADOUT_KEY), n0 = seen.length;
for (const [t, k, id] of [['t', 's0', 'usps'], ['t', 'r1', 'm4'], ['ct', 's0', 'pistol'], ['ct', 'm0', 'ak'], ['ct', 'x9', 'ak'], ['spec', 's0', 'pistol'], ['ct', 's1', 'p2000']]) { r = S.setSlot(t, k, id); ok(`refused: ${id} in ${t} ${k} — nothing saved`, !r.changed && mem.get(S.LOADOUT_KEY) === before); }
ok('…and no event for a refused one', seen.length === n0);
r = S.setSlot('ct', 'r1', 'm4'); ok('the same gun into its own slot: no change, no event', !r.changed && seen.length === n0);
// another window: the 'storage' event
mem.set(S.LOADOUT_KEY, J({ ct: { r0: 'm4s' } })); globalThis.dispatchEvent(Object.assign(new Event('storage'), { key: S.LOADOUT_KEY }));
ok('another window\'s save (storage event) reaches the listeners', seen.length === n0 + 1 && seen.at(-1).ct.r0 === 'm4s', J(seen.at(-1)?.ct));
globalThis.dispatchEvent(Object.assign(new Event('storage'), { key: 'other' })); ok('…not another key', seen.length === n0 + 1);
off(); S.setSlot('t', 'r1', 'ak'); S.setSlot('t', 'r0', 'ak'); ok('unsubscribed: no more calls', seen.length === n0 + 1);
ok('slotOfGun: where a gun sits', S.slotOfGun(S.loadSlots(), 't', 'ak') === 'r0' && S.slotOfGun(S.loadSlots(), 't', 'm4') === null);
// the buy menu's own ⇄ (GD extra) is off by default
ok('the buy menu\'s ⇄ badge: off by default, the Loadout screen turns it on', !S.buySwapEnabled() && S.setBuySwap(true) && S.buySwapEnabled() && !S.setBuySwap(false) && !S.buySwapEnabled());

// ── THE HOST: what a client sends is cleaned; the buy is checked against that player's own loadout ──
const { startArena, arenaApply, arenaTick } = await import('../dist/arena-logic.js');
const { ARENA_MAPS } = await import('../dist/arena-maps.js'); const { ARENA } = await import('../dist/facility-layout.js');
const M = ARENA_MAPS.dust2, at = ([x, z]) => ({ x: ARENA.cx + x, y: 9.7 + (M.nav ? M.nav.floorAt(x, z) || 0 : 0), z: ARENA.cz + z, yaw: 0 });
let t = 7e9; const g = { levels: {} }; startArena(g, { map: 'dust2', kind: 'defuse', bots: 0 }, t);
const players = [{ name: 'Ann', pose: at(M.t[0]) }, { name: 'Bo', pose: at(M.ct[0]) }]; for (let i = 0; i < 2; i++) { t += 50; arenaTick(g, players, .05, t); }
const d = g.combat.d, tk = Object.keys(d.teams).find(k => d.teams[k] === 't'), ck = Object.keys(d.teams).find(k => d.teams[k] === 'ct');
const Tn = players.find(p => p.name.toLowerCase() === tk).name, Cn = players.find(p => p.name.toLowerCase() === ck).name;
players.find(p => p.name === Tn).pose = at(M.t[0]); players.find(p => p.name === Cn).pose = at(M.ct[0]); d.money[tk] = d.money[ck] = 16000;
const buy = (who, o) => { try { arenaApply(g, { type: 'buy', ...o }, who, players, t); return ''; } catch (e) { return e.message; } };
// a forged / stale message: illegal slots, duplicates, junk
arenaApply(g, { type: 'slots', slots: { t: { s0: 'usps', r1: 'm4', r0: 'ak', s3: 'cz75', m0: 'mag7', m1: 'sawedoff', m2: 'sawedoff' }, ct: { r4: 'g3sg1', s4: 'revolver' }, junk: { a: 1 } } }, Tn, players, t);
const HS = g.arena.slots[tk]; ok('host: the sent loadout is cleaned (no USP-S / M4A4 / MAG-7 for a T, each gun once; junk dropped)', HS.t.s0 === 'pistol' && !Object.values(HS.t).some(id => ['usps', 'm4', 'mag7'].includes(id)) && new Set(Object.values(HS.t)).size === 15 && !('junk' in HS) && HS.ct.r4 === 'sniper' && HS.ct.s4 === 'revolver', J(HS));
ok('host: …and keeps the legal choices (AK-47 in rifle 1, CZ75-Auto, Sawed-Off once)', HS.t.r0 === 'ak' && HS.t.s3 === 'cz75' && Object.values(HS.t).filter(x => x === 'sawedoff').length === 1, J(HS.t));
ok('host: a T buys a gun in their loadout (CZ75-Auto)', buy(Tn, { secondary: 'cz75' }) === '' && g.arena.loadout[tk].secondary === 'cz75');
ok('host: …and is refused one the loadout no longer holds (Tec-9, replaced by the CZ75-Auto)', /not in your loadout/.test(buy(Tn, { secondary: 'tec9' })));
ok('host: a side\'s gun is still refused to the other side (M4A4 for a T)', /Counter-Terrorist weapon/.test(buy(Tn, { primary: 'm4' })));
ok('host: a CT who never sent a loadout may buy any CT gun (bots, old clients)', buy(Cn, { primary: 'm4' }) === '' && buy(Cn, { primary: 'm4s' }) === '');
arenaApply(g, { type: 'slots', slots: { ct: S.loadSlots().ct } }, Cn, players, t);   // (the store's CT side: rifle 2 the M4A4 …)
const ctSlots = S.loadSlots().ct, out = W.LOADOUT_KEYS.map(k => W.slotChoices(k, 'ct')).flat().find(id => !Object.values(ctSlots).includes(id) && W.weaponById(id)?.kind !== 'pistol');
ok(`host: the store's CT loadout sent — a gun outside it (${out}) refused`, !!out && /not in your loadout/.test(buy(Cn, { primary: out })), out);
ok('host: …one inside it sold', buy(Cn, { primary: ctSlots.r1 }) === '' && g.arena.loadout[ck].primary === ctSlots.r1, ctSlots.r1);
const { arenaView } = await import('../dist/arena-logic.js'); ok('host: the loadouts never go to the clients (arenaView)', !('slots' in arenaView(g)));
console.log(`PASS: gd-loadout-store · ${n} checks`);
