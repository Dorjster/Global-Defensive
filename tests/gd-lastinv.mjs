// b15 ITEM 8 — CS2's quick switch (lastinv, Q), invprev / invnext (the mouse wheel) and the slot keys.
//  · Q toggles between the weapon in hand and the one before it; that memory moves on every switch (keys, wheel, Q,
//    pickup, buy, a grenade's auto-return, the bomb) — weapons.js equip lastInv.
//  · The one remembered is gone (dropped, thrown, sold, died with it): the primary, else the pistol, else the knife;
//    a grenade remembered: another grenade if you still have one — weapons-data lastInvPick.
//  · After a throw the hands go back to the previous weapon (fallback); Q then goes back to grenades only if you have one.
//  · Deploy times are CS2's m_flDeployDuration; a switch never shortens a cycle (the AWP's / SSG 08's bolt): the weapon
//    keeps its next-attack time while holstered and the draw comes on top; no zoom while drawing.
//  · The host's rate gate is by shot numbers of the same weapon: a switch in between does not open it.
//  · Bindings: Q, wheel up (previous weapon), next weapon and the Zeus slot (11) bindable — tests/input-bindings.mjs too.
//   node tests/gd-lastinv.mjs
import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
let T = 1000; globalThis.performance = { now: () => T, mark() {}, measure() {}, getEntriesByName: () => [] };
const store = {}; globalThis.localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
globalThis.dispatchEvent ??= () => {}; globalThis.Event ??= class { constructor(t) { this.type = t; } };
const THREE = await import('../dist/three.module.js');
const { createWeapons, DRAW_MS } = await import('../dist/weapons.js');
const W = await import('../dist/weapons-data.js'), { weaponById, invRank, invStep, lastInvPick, bestPick, HU } = W;
const I = await import('../dist/input.js');
let n = 0; const ok = (name, c, d = '') => { n++; assert(c, name + (d !== '' ? ' · ' + String(d).slice(0, 300) : '')); console.log('PASS ' + name + (d !== '' ? ' · ' + String(d).slice(0, 160) : '')); };
const J = x => JSON.stringify(x), src = f => readFileSync(new URL('../dist/' + f, import.meta.url), 'utf8');
const step = (P, ms, fps = 144) => { let left = ms; while (left > 0) { const dt = Math.min(left, 1000 / fps); T += dt; left -= dt; P.update(dt / 1000); } };

// ── 1. The rules as pure functions (weapons-data.js) ──
const FULL = ['ak', 'usps', 'knife', 'zeus', 'he', 'flash', 'flash', 'smoke', 'c4'];
ok('CS2 inventory order: primary 1 · pistol 2 · knife, Zeus 3 · grenades 4 in slot order · bomb 5', [...new Set(FULL)].sort((a, b) => invRank(a) - invRank(b)).join() === 'ak,usps,knife,zeus,he,flash,smoke,c4' && invRank('kit') === -1);
{ const nx = [], pv = []; let c = 'knife'; for (let i = 0; i < 9; i++) { c = invStep(FULL, c, 1); nx.push(c); } c = 'knife'; for (let i = 0; i < 9; i++) { c = invStep(FULL, c, -1); pv.push(c); }
  ok('invnext from the knife: Zeus, HE, flash (two: one stop), smoke, bomb, then round to the rifle', nx.join() === 'zeus,he,flash,smoke,c4,ak,usps,knife,zeus', nx.join());
  ok('invprev from the knife: the reverse, wrapping', pv.join() === 'usps,ak,c4,smoke,flash,he,zeus,knife,usps', pv.join()); }
ok('invnext / invprev with nothing in hand: the first / the last item; nothing carried: null', invStep(FULL, null, 1) === 'ak' && invStep(FULL, null, -1) === 'c4' && invStep([], null, 1) === null);
ok('invnext with one weapon: nothing else to go to (null: the key does nothing)', invStep(['knife'], 'knife', 1) === null);
ok('Q: the previous weapon when you still have it', lastInvPick(FULL, 'ak', 'usps') === 'usps' && lastInvPick(FULL, 'usps', 'ak') === 'ak' && lastInvPick(FULL, 'ak', 'flash') === 'flash');
ok('Q, previous gone: the primary', lastInvPick(['ak', 'usps', 'knife'], 'knife', 'deagle') === 'ak');
ok('…else the pistol (holding the primary, or no primary)', lastInvPick(['ak', 'usps', 'knife'], 'ak', 'awp') === 'usps' && lastInvPick(['usps', 'knife'], 'knife', 'ak') === 'usps');
ok('…else the knife', lastInvPick(['usps', 'knife'], 'usps', 'ak') === 'knife' && lastInvPick(['knife', 'he'], 'he', 'ak') === 'knife');
ok('…nothing at all to go to: null (Q does nothing)', lastInvPick(['knife'], 'knife', 'ak') === null && lastInvPick(['knife'], 'knife', null) === null);
ok('Q, the grenade remembered was thrown: another grenade if you still have one', lastInvPick(['ak', 'usps', 'knife', 'smoke'], 'ak', 'he') === 'smoke' && lastInvPick(['ak', 'knife', 'flash'], 'ak', 'flash') === 'flash');
ok('…no grenade left: back to the gun rule (the pistol when the rifle is in hand)', lastInvPick(['ak', 'usps', 'knife'], 'ak', 'he') === 'usps');
ok('bestPick never returns the weapon in hand', bestPick(['ak', 'usps', 'knife'], 'ak') === 'usps' && bestPick(['ak', 'usps', 'knife']) === 'ak');

// ── 2. The weapons in node (weapons.js on a fake clock): what Q remembers, on every switch ──
let own = ['ak', 'usps', 'knife'];
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(74, 1.6, .1, 1000); camera.position.set(0, 9.7, 0); scene.add(camera);
const reports = [], thrown = [];
const P = createWeapons({ scene, camera, effects: { shoot() {}, shootAt() {} }, arsenal: () => own, report: a => reports.push(a), canFire: () => true,
  targets: () => [{ id: 'b', feet: new THREE.Vector3(0, 0, -3), crouched: false, seen: 1 }], aim: () => ({ pitch: -.6, yaw: 0 }), move: () => ({ speed: 0, max: 215 * HU, onGround: true, landedAgo: 9, ducked: false }),
  throwNade: id => { thrown.push(id); const i = own.indexOf(id); if (i >= 0) own = own.filter((_, k) => k !== i); } });   // (the host takes the grenade away)
const Q = () => { const p = lastInvPick(own, P.current?.id, P.lastInv); if (p && p !== P.current?.id) P.equip(p); return P.current?.id; };   // (lab.js's Q, as written there)
const wheel = d => { const p = invStep(own, P.current?.id, d); if (p && p !== P.current?.id) P.equip(p); return P.current?.id; };
T = 2e6; P.equip('usps'); P.equip('ak');
ok('keys: pistol then rifle — Q remembers the pistol', P.lastInv === 'usps');
ok('Q toggles: pistol, rifle, pistol', [Q(), Q(), Q()].join() === 'usps,ak,usps');
ok('the wheel moves it too: wheel down (next) from the pistol → knife; Q → pistol', wheel(1) === 'knife' && P.lastInv === 'usps' && Q() === 'usps');
own = ['ak', 'usps', 'knife', 'deagle'].filter(x => x !== 'usps'); P.equip('deagle');   // (a pickup / buy: the new pistol drawn — arena-ui equip)
ok('pickup / buy: the Deagle drawn, Q remembers the pistol you held (gone now, dropped for it) → the primary', P.lastInv === 'usps' && Q() === 'ak' && P.lastInv === 'deagle' && Q() === 'deagle');
own = ['ak', 'deagle', 'knife', 'c4']; P.equip('ak'); P.equip('c4');
ok('the bomb: rifle → bomb, Q → rifle, Q → bomb', P.lastInv === 'ak' && Q() === 'ak' && Q() === 'c4');
own = own.filter(x => x !== 'c4'); { const fb = P.fallback(); P.equip(fb); }   // (lab.js: the bomb planted / dropped leaves your hands → fallback)
ok('bomb planted: back to the rifle; Q then (bomb gone) → the pistol', P.current?.id === 'ak' && P.lastInv === 'c4' && Q() === 'deagle');
P.equip(null); P.equip('ak');
ok('the hands emptied (spectating, a menu) and back: Q still remembers what was before', P.lastInv === 'deagle');

// ── 3. A grenade's auto-return, and Q after it ──
own = ['ak', 'deagle', 'knife', 'he', 'smoke']; P.equip('ak'); step(P, 1100); P.equip('he'); step(P, 1100);
const throwIt = () => { P.button(0, true, T); step(P, 300); P.button(0, false, T); step(P, 900); };
throwIt();
ok('HE thrown: the hands go back to the previous weapon (the rifle)', thrown.at(-1) === 'he' && P.current?.id === 'ak', J([thrown, P.current?.id]));
ok('…which counts as a switch: Q remembers the HE', P.lastInv === 'he');
ok('…Q goes back to grenades while you still have one (the smoke)', Q() === 'smoke');
step(P, 1100); throwIt();
ok('smoke thrown: back to the rifle again', thrown.at(-1) === 'smoke' && P.current?.id === 'ak', J([thrown, P.current?.id]));
ok('…no grenade left: Q goes to the pistol (the rule for a weapon gone), never a grenade', Q() === 'deagle', P.current?.id);
own = ['ak', 'deagle', 'knife', 'flash', 'flash']; P.equip('knife'); P.equip('flash'); step(P, 1100); throwIt();
ok('two flashbangs: one thrown, the second stays in hand (CS2)', thrown.at(-1) === 'flash' && P.current?.id === 'flash');
step(P, 1100); throwIt();
ok('…the second thrown: back to the knife, the weapon held before the grenades', P.current?.id === 'knife', P.current?.id);

// ── 4. Deploy and the bolt: Q never shortens a cycle ──
ok('deploy times are CS2\'s m_flDeployDuration: AWP 1267 · SSG 08 1000 · knife 1000 · grenade 1000 · C4 1233 · CZ75 1833 ms',
  DRAW_MS.sniper === 1267 && DRAW_MS.ssg08 === 1000 && DRAW_MS.knife === 1000 && DRAW_MS.he === 1000 && DRAW_MS.c4 === 1233 && DRAW_MS.cz75 === 1833, J([DRAW_MS.sniper, DRAW_MS.ssg08, DRAW_MS.knife, DRAW_MS.c4, DRAW_MS.cz75]));
for (const id of ['sniper', 'ssg08']) { const w = weaponById(id), cyc = w.rateMs, dep = DRAW_MS[id];
  own = [id, 'usps', 'knife']; T += 5000; P.equip('knife'); P.equip(id); P.setAmmo?.(id, [5, 30]); step(P, dep + 20);
  const r0 = reports.length; P.button(0, true, T); P.update(0); P.button(0, false, T); const shotAt = T;
  ok(id + ': the shot fired', reports.length === r0 + 1, reports.length - r0);
  // Quick switch at once: Q to the knife 30 ms on, Q back 30 ms later.
  step(P, 30); Q(); step(P, 30); Q(); const back = T;
  ok(id + ': quick switch out and back (60 ms): ready at the bolt\'s end (' + cyc + ' ms), not at the draw\'s (' + Math.round(back - shotAt + dep) + ' ms)', P.current?.id === id && Math.abs(P.readyAt - (shotAt + cyc)) < 1e-6, J([P.readyAt - shotAt]));
  const r1 = reports.length; P.button(0, true, T); step(P, 1); P.button(0, false, T); step(P, (shotAt + cyc - 40) - T); P.button(0, true, T); step(P, 1); P.button(0, false, T);
  ok(id + ': clicks before the bolt ends fire nothing', reports.length === r1, reports.length - r1);
  step(P, shotAt + cyc + 5 - T); P.button(0, true, T); step(P, 1); P.button(0, false, T);
  ok(id + ': the click after it fires', reports.length === r1 + 1);
  // A later switch: the draw is the longer wait.
  step(P, 2000); P.equip('knife'); step(P, 50); P.equip(id); const drawn = T;
  ok(id + ': switched back long after the shot: the draw (' + dep + ' ms) is the wait', Math.abs(P.readyAt - (drawn + dep)) < 1e-6, J([P.readyAt - drawn]));
  P.button(2, true, T); P.button(2, false, T); ok(id + ': no zoom while it is being drawn', P.scope === 0, P.scope);
  step(P, dep + 5); P.button(2, true, T); P.button(2, false, T); ok(id + ': zoom once drawn', P.scope === 1, P.scope);
  // Scoped shot, switch during the bolt: the re-scope is cancelled and the weapon comes back unscoped.
  P.button(0, true, T); step(P, 1); P.button(0, false, T); ok(id + ': the scoped shot unzooms for the bolt (m_bUnzoomsAfterShot)', P.scope === 0 && !!P.rescope);
  step(P, 20); Q(); step(P, 20); Q(); step(P, cyc + dep);
  ok(id + ': a switch during the bolt drops the automatic re-scope (comes back unscoped)', P.scope === 0 && !P.rescope && P.current?.id === id, J([P.scope, P.rescope])); }
{ own = ['ak', 'usps', 'knife']; P.equip('ak'); step(P, 1100); P.reset(); P.equip('usps'); P.equip('ak'); ok('reset (death, new round) forgets every weapon\'s cycle: the draw alone', Math.abs(P.readyAt - (T + DRAW_MS.ak)) < 1e-6); }

// ── 5. The host: n shots apart of the same weapon stay a cycle apart (80 %), a switch between does not reset it ──
{ const cl = src('combat-logic.js'); ok('host rate gate: same weapon id, by shot numbers on the shooter\'s clock (a switch between shots sends no hit: the gate holds)', cl.includes("if (prev && prev.wid === wpn.id && shotN > prev.n)") && cl.includes("sd.last[me] = { n: shotN, ft, at: now, wid: wpn.id }"));
  const { startArena, arenaApply } = await import('../dist/arena-logic.js'), { combatApply } = await import('../dist/combat-logic.js'), { ARENA_MAPS, mapBoxes, segmentClear } = await import('../dist/arena-maps.js'), { ARENA } = await import('../dist/facility-layout.js');
  const boxes = mapBoxes(ARENA_MAPS.yard, ARENA.cx, ARENA.cz);
  const spot = (() => { for (let x = -120; x < 120; x += 4) for (let z = -120; z < 120; z += 4) { const a = { x: ARENA.cx + x, z: ARENA.cz + z }, b = { x: a.x + 30, z: a.z }; if ([a, b].every(p => !boxes.some(q => p.x > q.minX - 3 && p.x < q.maxX + 3 && p.z > q.minZ - 3 && p.z < q.maxZ + 3)) && segmentClear(boxes, a.x, 9.7, a.z, b.x, 7, b.z) && segmentClear(boxes, a.x, 9.7, a.z, b.x, 2, b.z)) return a; } })();
  const g = { levels: {} }, t0 = 3e9; startArena(g, { map: 'yard', bots: 0 }, t0); const a = { x: spot.x, y: 9.7, z: spot.z }, b = { x: spot.x + 30, y: 9.7, z: spot.z, yaw: 0 }; a.yaw = Math.atan2(-(b.x - a.x), -(b.z - a.z));
  const PL = [{ id: 'a', name: 'Ann', pose: a }, { id: 'b', name: 'Bo', pose: b }]; arenaApply(g, { type: 'loadout', primary: 'sniper' }, 'Ann', PL, t0);
  const rec = (nn, ft) => ({ type: 'hit', target: 'b', weapon: 'sniper', n: nn, ft, eye: [a.x, a.y, a.z], look: [Math.atan2(3 - 9.7, 30), a.yaw], pu: [0, 0], ia: 0, zone: 'legs' });
  const tryHit = (nn, ft, at) => { try { combatApply(g, rec(nn, ft), 'Ann', PL, 'a', at); return 'ok'; } catch (e) { return e.message; } finally { delete g.combat.down?.bo; g.combat.hp.bo = 100; } };
  const r1 = tryHit(5e6 + 1, 1000, t0 + 5000), r2 = tryHit(5e6 + 2, 1000 + 1000, t0 + 6000), r3 = tryHit(5e6 + 3, 1000 + 1000 + 1460, t0 + 7460);
  ok('host: an AWP hit 1000 ms after the last (a forged quick switch past the bolt) is refused; one a cycle on is taken', r1 !== 'Too fast for the ' + weaponById('sniper').name && /Too fast/.test(r2) && !/Too fast/.test(r3), J([r1, r2, r3])); }

// ── 6. Wiring: lab.js handles Q / the wheel / slot 11, the controls list them ──
{ const lab = src('lab.js');
  ok('lab.js: Q / invprev / invnext switch through lastInvPick / invStep, once per press (no autorepeat)', lab.includes("if(inArena()&&(k==='lastinv'||k==='invprev'||k==='invnext')){if(e.repeat||spectator?.on)return;") && lab.includes("pick=k==='lastinv'?lastInvPick(own,cur,pistol.lastInv):invStep(own,cur,k==='invnext'?1:-1)"));
  ok('lab.js: the wheel fires invprev / invnext when bound to it (one step a notch), jump stays as it was', lab.includes("else if(wk==='invprev'||wk==='invnext')") && lab.includes("if(wk==='jump'){e.preventDefault();e.stopImmediatePropagation();pressJump(amClk,evSec(e));}"));
  ok('lab.js: slot 11 takes the Zeus x27', lab.includes("/^slot([1-9]|1[01])$/.test(k)") && lab.includes("n===11?(own.includes('zeus')?'zeus':null)"));
  // (review: dead or spectating, Q / the wheel / the slot keys switch nothing — before, a dead player's Q or wheel up drew a weapon: its
  // draw sound played and the CS2 view-model set the spectate view borrows was taken back, and Q's memory moved while dead)
  ok('lab.js: dead / spectating — Q, invprev / invnext and the slot keys do nothing', lab.includes("{if(e.repeat||spectator?.on)return;") && lab.includes("/^slot([1-9]|1[01])$/.test(k)){if(spectator?.on)return;")); }
ok('controls: Q = last weapon used, wheel up = previous weapon, next weapon and Zeus slot listed (bindable)', I.legacyKey('arena', 'KeyQ') === 'lastinv' && I.legacyKey('arena', 'WheelUp') === 'invprev' && I.actionsIn('arena').some(a => a.id === 'a-invnext' && a.legacy === 'invnext') && I.actionsIn('arena').some(a => a.id === 'a-zeus' && a.legacy === 'slot11') && I.labelOf('arena', 'a-lastinv') === 'Q');
{ const used = new Map(); for (const a of I.actionsIn('arena')) for (const c of a.def) { assert(!used.has(c), c + ' is the default of both ' + used.get(c) + ' and ' + a.id); used.set(c, a.id); } ok('no default key is shared by two actions (Q and wheel up were free)', used.get('KeyQ') === 'a-lastinv' && used.get('WheelUp') === 'a-invprev' && used.get('WheelDown') === 'a-jump'); }
console.log(`PASS gd-lastinv: ${n} checks`);
