// Global Defensive (Defuse): CS2's freeze-time team equipment panel (dist/gd-team-loadout.js) on a real match state
// (arena-logic.js startArena + buys through arenaApply): your side only — never an enemy's name, money or gun in the rows
// or the panel's HTML — money, primary / pistol (the team's default pistol when none was picked), armour levels, grenades
// with counts, the CT's kit and the T's bomb carrier, colours in the radar's join order; the panel shown and hidden on its
// edges, a row rebuilt only when its own data changed; and the team pick's side rule (sideRoom / autoSide) against the
// host's own changeTeam (arena-logic.js), across a grid of side sizes with and without bots (sideRoom is arena-logic.js
// teamRoom: the host's Auto-select itself is tests/gd-auto-team.mjs).
//   node tests/gd-team-loadout.mjs
const { startArena, arenaApply } = await import('../dist/arena-logic.js');
const { teamRows, rowSig, createTeamLoadout, sideRoom, autoSide } = await import('../dist/gd-team-loadout.js');
const { TEAM_COLORS } = await import('../dist/gd-radar.js');
const { defaultPistol } = await import('../dist/weapons-data.js');
let fails = 0, n = 0; const ok = (c, m) => { n++; if (!c) { fails++; console.error('FAIL:', m); } };
const key = s => s.toLowerCase();

// ── a match: Ann, Bo (T) · Cy, Di (CT) ─────────────────────────────────────────────────────────────────────────────
const t0 = 7e9, g = { levels: {} }; startArena(g, { map: 'dust2', kind: 'defuse', bots: 0, freezeS: 15 }, t0);
const d = g.combat.d; d.teams = { ann: 't', cy: 'ct', bo: 't', di: 'ct' }; for (const k of Object.keys(d.teams)) d.money[k] = 4000;
g.arena.loadout ??= {}; g.arena.loadout.ann = { primary: 'ak', secondary: 'deagle', nades: ['flash', 'flash', 'smoke', 'he'] }; g.arena.loadout.bo = { primary: null, nades: ['molotov'], zeus: true };
g.arena.loadout.cy = { primary: 'm4', secondary: 'pistol', nades: ['incendiary'] }; g.arena.loadout.di = { primary: 'sniper', nades: [] };
g.combat.armor = { ann: { kevlar: 100, helmet: true }, bo: { kevlar: 100, helmet: false }, cy: { kevlar: 100, helmet: true } }; d.kits = { cy: true }; d.bomb = { ...(d.bomb || {}), carrier: 'bo' };
d.money.ann = 1250; d.money.cy = 9000;
const present = new Map([['ann', 'Ann'], ['bo', 'Bo'], ['cy', 'Cy'], ['di', 'Di']]);

const T = teamRows(g, 'ann', present), CT = teamRows(g, 'cy', present);
ok(T.length === 2 && T.every(r => d.teams[r.k] === 't'), 'T rows: only the Terrorists · ' + T.map(r => r.k));
ok(CT.length === 2 && CT.every(r => d.teams[r.k] === 'ct'), 'CT rows: only the Counter-Terrorists · ' + CT.map(r => r.k));
ok(T[0].me && T[0].k === 'ann', 'you first');
const ann = T.find(r => r.k === 'ann'), bo = T.find(r => r.k === 'bo'), cy = CT.find(r => r.k === 'cy'), di = CT.find(r => r.k === 'di');
ok(ann.money === 1250 && ann.primary === 'ak' && ann.secondary === 'deagle' && ann.armor === 2, 'Ann: money, AK, Deagle, Kevlar + Helmet · ' + JSON.stringify(ann));
ok(JSON.stringify(ann.util) === JSON.stringify([['he', 1], ['flash', 2], ['smoke', 1]].filter(([id]) => ann.util.some(u => u[0] === id))) && ann.util.find(u => u[0] === 'flash')[1] === 2, 'Ann: flash ×2, smoke, HE · ' + JSON.stringify(ann.util));
ok(bo.primary === null && bo.secondary === defaultPistol('t') && bo.armor === 1 && bo.bomb && bo.zeus && bo.util[0][0] === 'molotov', 'Bo: no primary, the T pistol, Kevlar, the bomb, a Zeus, a molotov · ' + JSON.stringify(bo));
ok(!ann.bomb && !ann.kit, 'Ann: no bomb, no kit');
ok(cy.kit && !di.kit && di.armor === 0 && cy.util[0][0] === 'incendiary', 'Cy: kit, incendiary · Di: no armour, no kit');
ok(!CT.some(r => r.bomb), 'a CT row never shows the bomb');
ok(ann.color === TEAM_COLORS[0] && bo.color === TEAM_COLORS[1] && cy.color === TEAM_COLORS[0] && di.color === TEAM_COLORS[1], 'colours: the radar\'s, by the host\'s join order per side');
ok(teamRows(g, 'nobody', present).length === 0, 'not on a side: no rows');
d.teams.zed = 'spec'; present.set('zed', 'Zed'); ok(teamRows(g, 'zed', present).length === 0, 'a spectator: no rows'); delete d.teams.zed; present.delete('zed');
{ const p2 = new Map(present); p2.delete('bo'); ok(teamRows(g, 'ann', p2).length === 1, 'a player who left: not in the rows'); }
{ const G = { combat: { d: null }, arena: {} }; ok(teamRows(G, 'ann', present).length === 0, 'Deathmatch (no d): no rows'); }

// ── the panel (a small fake DOM: what it writes) ────────────────────────────────────────────────────────────────────
function fakeDoc() { let writes = 0; const mk = tag => { const el = { tag, children: [], parentNode: null, style: { setProperty() {} }, classList: { s: new Set(), toggle(c, on) { on ? this.s.add(c) : this.s.delete(c); }, contains(c) { return this.s.has(c); } }, attrs: {}, _h: '', textContent: '',
  setAttribute(k, v) { this.attrs[k] = v; }, append(...c) { for (const x of c) { if (x.parentNode) x.remove(); x.parentNode = this; this.children.push(x); } }, remove() { const p = this.parentNode; if (p) { p.children.splice(p.children.indexOf(this), 1); this.parentNode = null; } },
  get innerHTML() { return this._h; }, set innerHTML(v) { this._h = v; if (this.tag === 'div' && this.className === 'r') writes++; if (this.tag === 'aside') { const h = mk('h4'), b = mk('div'), sm = mk('small'); h.querySel = sm; this.append(h, b); } },
  get lastElementChild() { return this.children[this.children.length - 1]; }, querySelector(s) { return s === 'h4 small' ? this.children[0].querySel : null; } }; return el; };
  const body = mk('body'); return { body, createElement: mk, get writes() { return writes; } }; }
const doc = fakeDoc(), panel = createTeamLoadout({ doc, art: id => `<img data-id="${id}">` }), aside = doc.body.children[0], box = aside.lastElementChild;
panel.update(g, 'ann', present, false); ok(!panel.shown && !aside.classList.contains('on'), 'hidden when not shown');
panel.update(g, 'ann', present, true, 'FREEZE TIME'); ok(panel.shown && aside.classList.contains('on') && panel.rows === 2 && doc.writes === 2, 'shown: two rows written · ' + doc.writes);
const html = box.children.map(r => r.innerHTML).join('');
ok(/Ann/.test(html) && /Bo/.test(html) && !/Cy|Di/.test(html) && !/\$9,000/.test(html), 'the HTML names your side only, never an enemy or his money');
ok(/data-id="ak"/.test(html) && /data-id="deagle"/.test(html) && /×2/.test(html) && /data-id="helmet"/.test(html) && /data-id="kevlar"/.test(html) && /Carrying the bomb/.test(html) && /data-id="zeus"/.test(html), 'icons: guns, flash ×2, helmet / kevlar, bomb, zeus');
panel.update(g, 'ann', present, true, 'FREEZE TIME'); ok(doc.writes === 2, 'nothing changed: no row rewritten · ' + doc.writes);
d.money.bo = 3100; g.arena.loadout.bo.primary = 'smg'; panel.update(g, 'ann', present, true, 'FREEZE TIME'); ok(doc.writes === 3 && /data-id="smg"/.test(box.children.map(r => r.innerHTML).join('')), 'Bo buys: only his row rewritten · ' + doc.writes);
d.money.cy = 100; g.arena.loadout.cy.primary = 'ak'; panel.update(g, 'ann', present, true); ok(doc.writes === 3, 'an enemy buys: nothing rewritten (he is never read into a row)');
panel.update(g, 'ann', present, false); ok(!panel.shown && !aside.classList.contains('on'), 'freeze over: faded out (class off)');
ok(rowSig(ann) !== rowSig({ ...ann, money: 1 }), 'signature follows the money');

// ── the side rule against the host's changeTeam ─────────────────────────────────────────────────────────────────────
let agree = 0, cases = 0;
for (let nt = 0; nt <= 3; nt++) for (let nc = 0; nc <= 3; nc++) for (const bots of [0, 1]) for (const want of ['t', 'ct']) {
  const G = { levels: {} }; startArena(G, { map: 'dust2', kind: 'defuse', bots: 0, freezeS: 1 }, t0); const D = G.combat.d; D.teams = {}; const players = [{ name: 'Me' }];
  for (let i = 0; i < nt; i++) { D.teams['tp' + i] = 't'; players.push({ name: 'TP' + i }); } for (let i = 0; i < nc; i++) { D.teams['cp' + i] = 'ct'; players.push({ name: 'CP' + i }); }
  G.arena.bots = []; if (bots) { G.arena.bots.push({ name: 'BOT Zed' }); D.teams['bot zed'] = want; }
  D.teams.me = want === 't' ? 'ct' : 't'; D.round = { ...(D.round || {}), phase: 'warmup' };
  const P = new Set(['me', ...Object.keys(D.teams)]), B = new Set(G.arena.bots.map(b => key(b.name))), mine = sideRoom(D.teams, 'me', want, P, B);
  let threw = false, r; try { r = arenaApply(G, { type: 'team', team: want }, 'Me', players, t0); } catch (e) { threw = true; r = e.message; }
  if (r?.error) threw = true;
  cases++; if (mine.ok === !threw) agree++; else console.error('  disagree', { nt, nc, bots, want, mine, threw, r });
}
ok(agree === cases, `sideRoom agrees with changeTeam in ${agree} of ${cases} cases`);
{ const teams = { a: 't', b: 'ct' }, P = new Set(['a', 'b']); ok(sideRoom(teams, 'me', 'ct', P, new Set()).ok && !sideRoom(teams, 'me', 'ct', P, new Set(), { pending: { a: 'ct' } }).ok, 'sideRoom counts a move waiting for the next round on its new side (d.pending)'); }
ok(autoSide({ t: 1, ct: 2 }) === 't' && autoSide({ t: 3, ct: 2 }) === 'ct' && autoSide({ t: 2, ct: 2 }, { t: 1, ct: 4 }) === 't' && autoSide({ t: 2, ct: 2 }, { t: 5, ct: 4 }) === 'ct' && autoSide({ t: 2, ct: 2 }) === 'ct', 'auto-select: the smaller side, then the side behind, then CT');

if (fails) { console.error(`FAIL: gd-team-loadout · ${fails} of ${n}`); process.exit(1); }
console.log(`PASS gd-team-loadout · ${n} checks`);
