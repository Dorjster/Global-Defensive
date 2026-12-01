// Global Defensive (b11 hud/loadout): skins on the main menu's LOADOUT screen. Your choices kept on this computer
// (dist/gd-skin-prefs.js: the table, the knife, what no room has yet), the finishes panel (dist/gd-loadout-skins.js: a
// gun's / the knife's CS2 finishes from this computer's import, best rarity first, CS2's rarity colours and wear
// conditions; built-in finishes without an import), the screen showing them (dist/gd-loadout-view.js: skinned slot and
// tile pictures, the ★ Finishes button, the knife and glove rows open their finishes), the main menu sending them to a
// match (dist/gd-menu.js sendSkins) and a join sending what is pending (dist/multiplayer.js skinsIn).
//   node tests/gd-loadout-skins.mjs
import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
const store = new Map(); const events = [];
globalThis.localStorage = { getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
globalThis.addEventListener = (t, f) => events.push([t, f]); globalThis.removeEventListener = () => {};
globalThis.dispatchEvent = e => { for (const [t, f] of events) if (t === e.type) f(e); return true; };
globalThis.CustomEvent ??= class extends Event { constructor(t, o) { super(t); this.detail = o?.detail; } };
const P = await import('../dist/gd-skin-prefs.js');
const T = await import('../dist/skin-textures.js');
const S = await import('../dist/gd-loadout-skins.js');
const V = await import('../dist/gd-loadout-view.js');
const W = await import('../dist/weapons-data.js');
let n = 0; const ok = (name, c, d = '') => { n++; assert(c, name + (d !== '' ? ' · ' + String(d).slice(0, 400) : '')); console.log('ok  ', name); };

// ── the store ──
ok('nothing saved: an empty table, no knife, nothing pending', JSON.stringify(P.loadMySkins()) === '{}' && P.myKnife() === null && P.takePending() === null);
let seen = null; const off = P.onMySkins(t => { seen = t; });
const rec = P.skinRecord({ seed: 7, stickers: [{ id: 'gg' }], name: 'mine', st: true, kills: 12 }, 'cs2:ak_porcelain', 'asiimov', .02);
ok('a new finish keeps the item\'s seed and name tag (CS2 keeps them on the item); its old stickers and StatTrak™ count are not carried (removed in 1.9.4)', rec.finish === 'cs2:ak_porcelain' && rec.fb === 'asiimov' && rec.wear === .02 && rec.seed === 7 && Array.isArray(rec.stickers) && rec.stickers.length === 0 && rec.name === 'mine' && rec.st === false && !rec.kills, JSON.stringify(rec));
// (1.9.4) A Loadout saved by 1.9.3 with stickers and StatTrak™: read back with neither (the finish, wear, seed and name tag kept)
store.set('gd.skins.v1', JSON.stringify({ ak: { finish: 'cs2:ak_x', fb: 'web', wear: .1, seed: 9, name: 'old', st: true, kills: 77, stickers: [{ id: 'gg', slot: 0, x: .5, y: .5, scale: 1, rot: 0, wear: 0 }] }, usps: { finish: 'hex', wear: .2, seed: 1, stickers: [], name: '', st: false } }));
{ const t = P.loadMySkins(); ok('an old saved Loadout with stickers and st: true loads without them', t.ak.finish === 'cs2:ak_x' && t.ak.seed === 9 && t.ak.name === 'old' && t.ak.wear === .1 && !t.ak.stickers.length && t.ak.st === false && !t.ak.kills && t.usps.finish === 'hex' && !t.usps.st, JSON.stringify(t)); }
store.delete('gd.skins.v1');
P.setMySkin('ak', rec); P.setMySkin('gloves', P.gloveRecord('cs2g:sporty_hunter', .2));
ok('saved under gd.skins.v1 (the key multiplayer.js mirrors the host\'s copy into), the page told', JSON.parse(store.get('gd.skins.v1')).ak.finish === 'cs2:ak_porcelain' && seen?.gloves?.finish === 'cs2g:sporty_hunter');
P.setMyKnife('karambit'); P.setMySkin('m4', null);
const pend = JSON.parse(store.get('gd.skins.pending'));
ok('pending for the next room: the slots changed (a removal as null) and the knife', pend.set.ak && pend.set.gloves && pend.set.m4 === null && pend.knife === 'karambit');
P.clearPending(['ak'], false);
ok('a slot the match took is no longer pending', !P.loadPending().set.ak && P.loadPending().set.gloves && P.loadPending().knife === 'karambit');
const took = P.takePending();
ok('takePending: everything once, then nothing', took.knife === 'karambit' && 'gloves' in took.set && P.takePending() === null);
ok('bad slot names are refused', JSON.stringify(P.setMySkin('../x', rec)) === JSON.stringify(P.loadMySkins()) && P.setMyKnife('<b>') === 'karambit');
store.set('gd.skins.v1', '{"ak":{"finish":"cs2:x"},"bad":5,"m4":{"nofinish":1}}');
ok('a malformed saved table: only proper records read', Object.keys(P.loadMySkins()).join() === 'ak');
off();
ok('wear conditions (CS2: FN < .07 ≤ MW < .15 ≤ FT < .38 ≤ WW < .45 ≤ BS) clamped to a finish\'s range', P.wearChoices([0, .08]).map(c => c.name).join() === 'Factory New,Minimal Wear' && P.wearChoices([.06, .8]).length === 5 && P.wearChoices([.06, .8])[0].wear > .06 && P.wearChoices([0, 1]).every(c => c.wear >= c.from && c.wear < c.to));

// ── the finishes ──
ok('no import: the built-in finishes (GD\'s own), none of CS2\'s', S.finishesFor('ak', 'default').length > 5 && S.finishesFor('ak', 'default').every(f => f.builtin && !f.icon));
const man = { version: 1, made: 't', weapons: { ak: { finishes: { a: { name: 'Bravo', rarity: 'Restricted', wear: [0, .5], paint: 'ak/a.jpg', mrw: 'ak/a.png', icon: 'icons/ak_a.webp', fbId: 'camo' }, b: { name: 'Alpha', rarity: 'Covert', wear: [0, 1], paint: 'p', mrw: 'm', icon: 'icons/ak_b.webp' }, c: { name: 'Charlie', rarity: 'Mil-Spec Grade', wear: [.1, .4], paint: 'p', mrw: 'm' } } } },
  knives: { aa_fade: { name: 'Fade', rarity: 'Covert', wear: [0, .08], models: { karambit: { paint: 'k', mrw: 'm' } }, icon: { karambit: 'icons/karambit_aa_fade.webp' }, fbId: 'fade' }, lore: { name: 'Lore', rarity: 'Covert', models: { m9: { paint: 'k', mrw: 'm' } } } } };
await T.loadSkinManifest(false, man);
const L = S.finishesFor('ak', 'default');
ok('imported: the gun\'s CS2 finishes, best rarity first (Covert, Restricted, Mil-Spec)', L.map(f => f.id).join() === 'cs2:b,cs2:a,cs2:c', L.map(f => f.id));
ok('…each with CS2\'s rarity colour and its picture (none: GD\'s swatch)', L[0].color === '#eb4b4b' && L[1].color === '#8847ff' && L[2].color === '#4b69ff' && /icons\/ak_b\.webp/.test(L[0].icon) && L[2].icon === null);
ok('the knife: only the finishes CS2 makes for the knife carried', S.finishesFor('knife', 'karambit').map(f => f.id).join() === 'cs2k:aa_fade' && S.finishesFor('knife', 'm9').map(f => f.id).join() === 'cs2k:lore');
ok('a default knife takes none of CS2\'s: the built-in set', S.finishesFor('knife', 'default').every(f => f.builtin));
ok('what is worn: the picture and the name / rarity', /ak_b\.webp/.test(S.wornIcon('ak', { finish: 'cs2:b' })) && S.wornInfo('ak', { finish: 'cs2:a' }).name === 'Bravo' && S.wornInfo('ak', null).name === 'Default');
const panel = S.skinsPanelHTML({ target: 'ak', knife: 'default', rec: { finish: 'cs2:a', wear: .2 }, defaultIcon: 'w-ak.png' });
ok('panel: Default + every finish as a tile with its rarity bar; the worn one ticked', (panel.match(/data-lk-finish="/g) || []).length === 4 && /class="lk-tile on" data-lk-finish="cs2:a"/.test(panel) && /background:#8847ff/.test(panel) && /<i class="ck">/.test(panel));
ok('panel: the preview names it "AK-47 | Bravo" with its rarity and wear condition, CS2\'s conditions to pick', /AK-47 \| Bravo/.test(panel) && /Restricted · Field-Tested/.test(panel) && (panel.match(/data-lk-wear="/g) || []).length === 5);
const kp = S.skinsPanelHTML({ target: 'knife', knife: 'karambit', rec: null });
ok('knife panel: every knife kind to pick (default + the star knives), Default ticked', (kp.match(/data-lk-knife="/g) || []).length === (await import('../dist/gd-knives.js')).KNIFE_IDS.length && /class="lk-k on" data-lk-knife="karambit"/.test(kp) && /class="lk-tile on" data-lk-finish=""/.test(kp));
ok('gloves panel without an import: says so (the agent\'s own gloves are worn)', /No CS2 gloves imported/.test(S.skinsPanelHTML({ target: 'gloves', rec: null })));
ok('search filters the tiles', (S.skinsPanelHTML({ target: 'ak', knife: 'default', rec: null, q: 'alp' }).match(/data-lk-finish="cs2/g) || []).length === 1);

// ── the screen ──
const slots = { ct: { ...W.LOADOUT_DEFAULT.ct }, t: { ...W.LOADOUT_DEFAULT.t } };
const m = { side: 't', slots, sel: 'r1', pick: null, group: 'rifle', def: '', sort: 'group', anim: null, agent: { ct: '', t: '' }, swap: false, skins: { ak: { finish: 'cs2:b', wear: .1 } }, knifeModel: 'karambit', skin: null };
const html = V.renderLoadout(m);
ok('the T\'s AK slot shows its CS2 finish picture, its rarity colour and "AK-47 | Alpha"', /data-lo-slot="r1" data-team="t" title="AK-47 \| Alpha"[^>]*><img class="im" src="[^"]*ak_b\.webp/.test(html) && /class="rb sk" style="background:#eb4b4b"/.test(html));
ok('every gun slot carries its finishes badge; the selected slot a ★ Finishes button', (html.match(/data-lo-skin="/g) || []).length === 30 && /data-lo-act="skins">★ Finishes · AK-47/.test(html));
ok('the knife and glove rows are live (finishes), the knife row named by the knife carried', /data-lo-row="knife" title="★ Karambit · finishes"/.test(html) && /data-lo-row="gloves" title="Gloves · finishes"/.test(html) && /lo-row\[data-lo-row=knife\],#gd-loadout \.lo-row\[data-lo-row=gloves\]\{cursor:pointer/.test(S.SKINS_CSS));
const html2 = V.renderLoadout({ ...m, skin: { target: 'ak', q: '' } });
ok('the finishes panel takes the item list\'s place', /class="lk"/.test(html2) && !/class="lo-list"/.test(html2) && /data-lk-act="back"/.test(html2));

// ── the main menu and the join ──
const menu = readFileSync(new URL('../dist/gd-menu.js', import.meta.url), 'utf8'), mp = readFileSync(new URL('../dist/multiplayer.js', import.meta.url), 'utf8'), view = readFileSync(new URL('../dist/gd-loadout-view.js', import.meta.url), 'utf8');
ok('menu: the Loadout gets the knife carried and sends skins / knives to a match (\'skin\' / \'knife\', gloves as the gloves slot)', /knifeNow: \(\) =>/.test(menu) && /onSkin: \(slot, rec\) => sendSkins\(\{ slot, rec \}\)/.test(menu) && /type: 'knife', knife \}/.test(menu) && /weapon: 'gloves', skin: rec/.test(menu) && /P\.clearPending\(/.test(menu));
ok('join: what is pending goes once, the knife first, then the skins (a host with none of yours: the whole saved set, fill)', /SKINS_PENDING='gd\.skins\.pending'/.test(mp) && /skinsPendingSent!==token/.test(mp) && /action:\{type:'knife',knife:pd\.knife\}/.test(mp) && /action:\{type:'skins',set\}/.test(mp));
ok('view: the knife / glove rows open the finishes (not only in a match), Esc closes the panel first, right-click a gun opens its finishes', /D\.loRow === 'knife' \|\| D\.loRow === 'gloves' \|\| D\.loRow === 'zeus'\) \{ openSkins\(D\.loRow\)/.test(view) && /if \(m\.skin\) \{ m\.skin = null; render\(\); return; \}/.test(view) && /addEventListener\('contextmenu', onCtx\)/.test(view));
ok('join: the knife the room has you carry is mirrored for the Loadout screen (unless one is pending)', /localStorage\.setItem\('gd\.knife\.v1',JSON\.stringify\(kn\)\)/.test(mp) && /!JSON\.parse\(localStorage\.getItem\(SKINS_PENDING\)\|\|'null'\)\?\.knife/.test(mp));
console.log(`PASS: gd-loadout-skins · ${n} checks`);
