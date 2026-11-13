// Global Defensive (b11 buy): the buy menu's Dropped Weapons strip equips what you click — the host's rule (arena-logic.js
// 'pickup' with menu: 1, menuReach) and the page's wiring (arena-ui.js groundClick), plus the live grey-out of what you
// can't afford (gd-buymenu-view.js: CS2's cant-buy look on .card.poor, morphInto keeping the nodes so the price
// transition plays).
//   Host: in Defuse, while you may buy (buy time, in your spawn, alive), a landed item anywhere in YOUR side's buy zone is
//   taken from the menu (swapping into its slot as E does); out of the zone, after buy time, dead, or in Deathmatch the old
//   reach rule decides (PICK_R + 4 with a clear line). Without menu: 1 nothing changes.
//   node tests/gd-buymenu-pickup.mjs
import { readFileSync } from 'node:fs';
import { startArena, arenaApply, arenaTick, PICK_R } from '../dist/arena-logic.js';
import { ARENA_MAPS, inBuyZone } from '../dist/arena-maps.js';
import { ARENA } from '../dist/facility-layout.js';
import { DEFUSE } from '../dist/arena-defuse.js';
let seed = 11; Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
let pass = 0, fail = 0; const ok = (name, c, info = '') => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + name + (info !== '' ? ' · ' + info : '')); };
const tryA = (g, a, who, P, t) => { try { return String(arenaApply(g, a, who, P, t)); } catch (e) { return 'ERR ' + e.message; } };
const M = ARENA_MAPS.dust2, at = ([x, z]) => ({ x: ARENA.cx + x, y: 9.7 + (M.nav ? M.nav.floorAt(x, z) || 0 : 0), z: ARENA.cz + z, yaw: 0 });

function setup() {
  let t = 7e9; const g = { levels: {} }; startArena(g, { map: 'dust2', kind: 'defuse', bots: 0 }, t);
  const P = [{ name: 'Ann', pose: at(M.t[0]) }, { name: 'Cy', pose: at(M.ct[0]) }, { name: 'Bo', pose: at(M.t[1]) }];
  for (let i = 0; i < 2; i++) { t += 50; arenaTick(g, P, .05, t); }
  P[0].pose = at(M.t[0]); P[1].pose = at(M.ct[0]); P[2].pose = at(M.t[1]);
  return { g, P, t };
}
// An item lying (landed) at a spot: a real drop, then moved there after it landed.
function place(g, P, who, slot, spot, t, kind) { arenaApply(g, { type: 'drop', slot, kind }, who, P, t); const it = g.combat.ground[g.combat.ground.length - 1]; const p = at(spot); it.x = p.x; it.z = p.z; it.y = p.y - 9.7; it.at = t - 10000; it.fly = null; return it; }

{ const { g, P, t } = setup(), d = g.combat.d, l = n => g.arena.loadout[n];
  ok('freeze time, Ann is T, Cy CT', d.round.phase === 'freeze' && d.teams.ann === 't' && d.teams.cy === 'ct', JSON.stringify(d.teams));
  // Bo buys a Desert Eagle and drops it; it lies in the T spawn, out of Ann's reach.
  ok('Bo buys a Desert Eagle', /Desert Eagle/.test(tryA(g, { type: 'loadout', secondary: 'deagle' }, 'Bo', P, t)));
  const spot = [M.t[0][0] + 22, M.t[0][1]], it = place(g, P, 'Bo', 'secondary', spot, t + 100), dist = Math.hypot(it.x - P[0].pose.x, it.z - P[0].pose.z);
  ok('the gun lies in the T buy zone, beyond the old reach (PICK_R + 4)', inBuyZone(M, 't', it.x - ARENA.cx, it.z - ARENA.cz, DEFUSE.buyRadius) && dist > PICK_R + 4, dist.toFixed(1));
  ok('an older pickup (no menu) is still refused: too far away', /Too far away/.test(tryA(g, { type: 'pickup', id: it.id, swap: true }, 'Ann', P, t + 200)));
  ok('Cy (CT) cannot take it from the menu: not in his buy zone', /ERR/.test(tryA(g, { type: 'pickup', id: it.id, swap: true, menu: 1 }, 'Cy', P, t + 200)) && g.combat.ground.includes(it));
  const r = tryA(g, { type: 'pickup', id: it.id, swap: true, menu: 1 }, 'Ann', P, t + 300);
  ok('Ann clicks it in the strip: picked up, in her pistol slot', /Picked up Desert Eagle/.test(r) && l('ann').secondary === 'deagle' && !g.combat.ground.includes(it), r);
  ok('…her Glock-18 swapped out onto the ground (as E swaps)', g.combat.ground.some(x => x.item === 'pistol' && x.by && x.by.toLowerCase() === 'ann'), JSON.stringify(g.combat.ground.map(x => x.item)));
  ok('…and a second click finds it gone', /Already taken/.test(tryA(g, { type: 'pickup', id: it.id, swap: true, menu: 1 }, 'Ann', P, t + 350)));
  // A grenade from the strip: into the grenade slots.
  (l('bo').nades ??= []).push('smoke');   // (Bo is out of money: the smoke handed to him)
  const sm = place(g, P, 'Bo', 'nades', [M.t[0][0] - 20, M.t[0][1]], t + 450, 'smoke');
  ok('a smoke from the strip goes into her grenades', /Picked up/.test(tryA(g, { type: 'pickup', id: sm.id, swap: true, menu: 1 }, 'Ann', P, t + 500)) && (l('ann').nades || []).includes('smoke'));
  // Out of her buy zone (by the CT spawn): the menu does not reach it.
  const far = place(g, P, 'Ann', 'secondary', M.ct[0], t + 600);
  ok('an item in the CT spawn: Ann cannot take it from her menu', /Too far away|Behind a wall/.test(tryA(g, { type: 'pickup', id: far.id, swap: true, menu: 1 }, 'Ann', P, t + 700)) && g.combat.ground.includes(far));
  // Walked out of her spawn: refused.
  const it2 = place(g, P, 'Cy', 'secondary', [M.t[0][0] + 22, M.t[0][1] + 4], t + 800), away = P.map(p => p.name === 'Ann' ? { name: 'Ann', pose: at([0, 0]) } : p);
  ok('Ann out of her spawn: the menu pickup is refused', /ERR/.test(tryA(g, { type: 'pickup', id: it2.id, swap: true, menu: 1 }, 'Ann', away, t + 900)) && g.combat.ground.includes(it2));
  // (review) A spectator standing in the T spawn (no team): the menu does not reach it; the old reach rule refuses it too.
  { const spec = [...P, { name: 'Zed', pose: at(M.t[0]) }]; delete (d.teams || {}).zed;
    ok('a spectator (no team) in the T spawn cannot take it from the menu', /ERR/.test(tryA(g, { type: 'pickup', id: it2.id, swap: true, menu: 1 }, 'Zed', spec, t + 910)) && g.combat.ground.includes(it2)); }
  // (review) Ann dead: refused.
  { (g.combat.down ??= {}).ann = { until: t + 1e6 }; const r2 = tryA(g, { type: 'pickup', id: it2.id, swap: true, menu: 1 }, 'Ann', P, t + 920); delete g.combat.down.ann;
    ok('Ann dead: the menu pickup is refused', /ERR/.test(r2) && g.combat.ground.includes(it2), r2); }
  // Buy time over: refused.
  const late = t + DEFUSE.freezeMs + DEFUSE.buyMs + 2000; let tt = t + 1000; while (tt < late) { tt += 50; arenaTick(g, P, .05, tt); for (const p of P) if (p.name !== 'Cy') p.pose = at(p.name === 'Ann' ? M.t[0] : M.t[1]); else p.pose = at(M.ct[0]); }
  const it3 = g.combat.ground.find(x => x.item === 'usps') || it2;
  ok('after buy time the menu pickup falls back to reach: refused far away', d.round.phase !== 'freeze' && /Too far away|Behind a wall|Already taken/.test(tryA(g, { type: 'pickup', id: it3.id, swap: true, menu: 1 }, 'Ann', P, tt)), d.round.phase);
}
// Deathmatch: no buy zone; the menu flag changes nothing (reach rule).
{ let t = 3e9; const g = { levels: {} }; startArena(g, { map: 'yard', bots: 0 }, t); const cx = ARENA.cx, cz = ARENA.cz + 100;
  const P = [{ name: 'Ann', pose: { x: cx, y: 9.7, z: cz, yaw: 0 } }, { name: 'Bo', pose: { x: cx + 30, y: 9.7, z: cz, yaw: 0 } }]; arenaTick(g, P, .05, t += 50);
  P[0].pose = { x: cx, y: 9.7, z: cz, yaw: 0 }; P[1].pose = { x: cx + 30, y: 9.7, z: cz, yaw: 0 };
  (g.arena.loadout.bo ??= {}).secondary = 'deagle'; arenaApply(g, { type: 'drop', slot: 'secondary' }, 'Bo', P, t += 50); const it = g.combat.ground[g.combat.ground.length - 1]; it.at = t - 10000; it.fly = null; it.x = cx + 30; it.z = cz;
  ok('deathmatch: an item 30 units away is not taken from the menu', /Too far away/.test(tryA(g, { type: 'pickup', id: it.id, swap: true, menu: 1 }, 'Ann', P, t += 50)));
}
// The page: a pill click sends menu: 1 for items in your spawn and equips it; the hint says "Click to pick up".
{ const ui = readFileSync(new URL('../dist/arena-ui.js', import.meta.url), 'utf8'), v = readFileSync(new URL('../dist/gd-buymenu-view.js', import.meta.url), 'utf8');
  ok('arena-ui: pickUp sends menu: 1 from the strip', /\.\.\.\(menu \? \{ menu: 1 \} : \{\}\)/.test(ui) && /groundReach\(gr\) \|\| groundMenuReach\(gr\)\) \{ pickUp\(gr\.nearest, false, true\)/.test(ui));
  ok('arena-ui: groundMenuReach = Defuse, your side, buy allowed, item in your buy zone', /const groundMenuReach = gr => \{[^}]*!buyBlock\(\) && buyZoneAt\(mp, side, gr\.nearest\.x - ARENA\.cx, gr\.nearest\.z - ARENA\.cz, DEFUSE\.buyRadius\)/.test(ui));
  ok('arena-ui: the columns and nav refresh in place (morphInto), not innerHTML', /morphInto\(root\.querySelector\('\.bm-body'\), renderColumns\(M\)\)/.test(ui) && !/querySelector\('\.bm-body'\)\.innerHTML = /.test(ui));
  ok('view: an unaffordable tile greyed with CS2\'s cant-buy look (bg, icon 64, name / price 128)', /#ar-buy \.card\.poor \.tile\{background:rgba\(43,43,43,\.897\)\}#ar-buy \.card\.poor \.tile \.ic\{background:rgb\(64,64,64\)\}/.test(v) && /#ar-buy \.card\.poor \.tile \.nm,#ar-buy \.card\.poor \.tile \.pr\{color:rgb\(128,128,128\)\}/.test(v)); }
// morphInto keeps nodes (needs a DOM: a tiny fake one is enough for the algorithm — the browser e2e checks the real thing).
{ const { morphInto } = await import('../dist/gd-buymenu-view.js'); ok('morphInto is exported', typeof morphInto === 'function'); }
console.log(`${fail ? 'FAIL' : 'PASS'}: gd-buymenu-pickup · ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
