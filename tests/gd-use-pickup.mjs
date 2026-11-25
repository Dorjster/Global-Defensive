// b6 ITEMS — CS2's E pickup on the host (arena-logic.js 'pickup' with use: 1, gd-use.js) and dropped items that look
// like the held gun (weapon-models.js: CS2's own world models of every item with a CS2 first-person set, CS2's finish
// UVs on every model converted from CS2's .vmdl; tools/cs2-fp/world_missing.py).
//   E: the item aimed at, within CS2's use range (80 HU from the eye) and cone, with slack for the network; the look
//   the page sends when it agrees with the host's copy, else the host's; swaps (the old gun tossed as G throws it); not
//   your own drop in its first second; the bomb only for a Terrorist; an E naming no item takes the best aimed.
//   Walk-over: never a swap, never your own fresh drop. Older requests (no use) behave as before.
//   node tests/gd-use-pickup.mjs
import fs from 'node:fs';
import { startArena, arenaApply } from '../dist/arena-logic.js';
import { ARENA } from '../dist/facility-layout.js';
import { USE_R, USE_OWN_MS, useAim, useDir, itemAt } from '../dist/gd-use.js';
let seed = 11; Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
let pass = 0, fail = 0; const ok = (name, c, info = '') => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + name + (info !== '' ? ' · ' + info : '')); };
const cx = ARENA.cx, cz = ARENA.cz + 100, EYE = 9.7;
const tryA = (g, a, who, P, t) => { try { return String(arenaApply(g, a, who, P, t)); } catch (e) { return 'ERR ' + e.message; } };
const look = (p, it, turn = 0) => { const dx = it.x - p.x, dy = (it.y || 0) + .3 - p.y, dz = it.z - p.z, L = Math.hypot(dx, dy, dz), c = Math.cos(turn), s = Math.sin(turn); return { dx: (dx * c - dz * s) / L, dy: dy / L, dz: (dx * s + dz * c) / L }; };
const place = (g, item, x, z, extra = {}) => { const C = g.combat; C.groundSeq = (C.groundSeq || 0) + 1; const it = { id: 'g' + C.groundSeq, item, x, z, y: 0, yaw: 0, at: 1, by: 'Someone', team: null, ammo: item === 'ak' || item === 'm4' || item === 'pistol' ? [30, 90] : null, ...extra }; C.ground.push(it); return it; };
const fresh = t => { const g = { levels: {} }; startArena(g, { map: 'yard', bots: 0 }, t); return g; };

// ── pure: gd-use ──
{ const it = { item: 'ak', x: 0, z: -5, y: 0, at: 0 }, ey = EYE;
  const m0 = useAim(it, 'rifle', 0, ey, 0, 0, -(ey - .3) / Math.hypot(5, ey - .3), -5 / Math.hypot(5, ey - .3), 10);
  const m1 = useAim(it, 'rifle', 0, ey, 0, 1, 0, 0, 10);
  const far = useAim({ ...it, z: -14 }, 'rifle', 0, ey, 0, 0, -.5, -.86, 10);
  ok('useAim: straight at it is inside the cone, 90° off is not, beyond 80 HU (+ slack) is out of reach', m0 > 0 && m1 < 0 && far === -Infinity, [m0.toFixed(2), m1.toFixed(2), far].join(' / '));
  ok('USE_R is CS2\'s 80 Hammer units in game units (12.3)', Math.abs(USE_R - 80 * 2.54 / 16.5) < 1e-9, USE_R.toFixed(2));
  const D = { x: 0, y: 0, z: 0, flat: false }, pose = { yaw: 0, shot: { pitch: -.5 } };
  useDir(pose, { dx: 0, dy: -.6, dz: -.8 }, D); const agree = Math.abs(D.y + .6) < 1e-9 && !D.flat;
  useDir(pose, { dx: 0, dy: 0, dz: 1 }, D); const back = D.z < 0 && Math.abs(D.y - Math.sin(-.5)) < 1e-9;
  useDir({ yaw: 0 }, {}, D); const flat = D.flat && D.z === -1;
  ok('useDir: the page\'s look when it agrees with the host\'s copy, the host\'s own when it looks the other way, flat with no pitch known', agree && back && flat);
  const fl = { item: 'ak', x: 10, z: 0, y: 0, at: 0, fly: { x: 0, y: 8, z: 0, ms: 1000 } }, A = { x: 0, y: 0, z: 0, air: 0 }; itemAt(fl, 500, A);
  ok('itemAt: an item in the air is on its way from the hand to where it lands', A.air === 1 && Math.abs(A.x - 5) < 1e-9 && itemAt(fl, 2000, A).air === 0 && A.x === 10);
}

// ── host: E on the item aimed at ──
{ const t = 5e9, g = fresh(t), P = [{ name: 'Ann', pose: { x: cx, y: EYE, z: cz, yaw: 0 } }, { name: 'Bo', pose: { x: cx + 60, y: EYE, z: cz, yaw: 0 } }];
  arenaApply(g, { type: 'loadout', primary: 'm4' }, 'Ann', P, t); g.combat.ground.length = 0;
  const ak = place(g, 'ak', cx, cz - 5), p = P[0].pose;
  P[0].pose.yaw = Math.PI / 2; let r = tryA(g, { type: 'pickup', id: ak.id, use: 1, dx: -.95, dy: -.3, dz: 0 }, 'Ann', P, t + 10);   // (facing west, the gun to the north)
  ok('E looking 90° away from the gun: refused (and its look is not trusted beyond the host\'s copy)', /Not looking/.test(r), r);
  P[0].pose.yaw = Math.PI; r = tryA(g, { type: 'pickup', id: ak.id, use: 1, ...look(p, ak) }, 'Ann', P, t + 20);
  ok('E with a look the host\'s copy contradicts (it faces away): judged by the host\'s copy → refused', /Not looking/.test(r), r);
  P[0].pose.yaw = 0; r = tryA(g, { type: 'pickup', id: ak.id, use: 1, ...look(p, ak) }, 'Ann', P, t + 30);
  const m4 = g.combat.ground.find(x => x.item === 'm4');
  ok('E aimed at the AK with an M4 in hand: swapped (CS2), the M4 tossed as G throws it', /Picked up AK-47/.test(r) && g.arena.loadout.ann.primary === 'ak' && !!m4?.fly?.ms, r + ' · m4 fly ' + m4?.fly?.ms);
  // latency: the aim drifted 5° off the gun since the press — still taken
  g.combat.ground.length = 0; const ak2 = place(g, 'ak', cx + 1, cz - 6); g.arena.loadout.ann.primary = null;
  r = tryA(g, { type: 'pickup', id: ak2.id, use: 1, ...look(p, ak2, 5 * Math.PI / 180) }, 'Ann', P, t + 40);
  ok('E with the aim a few degrees off (the network): accepted', /Picked up/.test(r), r);
  // range: 3D from the eye
  g.combat.ground.length = 0; const farIt = place(g, 'ak', cx, cz - 13); g.arena.loadout.ann.primary = null;
  r = tryA(g, { type: 'pickup', id: farIt.id, use: 1, ...look(p, farIt) }, 'Ann', P, t + 50);
  ok('E on a gun ≈ 2.7 m away (beyond CS2\'s 80 HU use range): too far', /Too far/.test(r), r);
  // the item looked at, not the nearest: an E naming no item
  g.combat.ground.length = 0; const near = place(g, 'pistol', cx - 2.5, cz - 2), aimed = place(g, 'ak', cx + 3, cz - 6); g.arena.loadout.ann.secondary = null;
  r = tryA(g, { type: 'pickup', use: 1, ...look(p, aimed) }, 'Ann', P, t + 60);
  ok('E naming no item (an older page): the one aimed at wins over the nearer one', /AK-47/.test(r) && g.combat.ground.some(x => x.id === near.id), r);
  // own fresh drop
  arenaApply(g, { type: 'drop', slot: 'primary' }, 'Ann', P, t + 1000); const dr = g.combat.ground.find(x => x.item === 'ak' && x.by === 'Ann');
  const at3 = itemAt(dr, t + 1300, { x: 0, y: 0, z: 0, air: 0 }), toward = (q, A) => { const dx = A.x - q.x, dy = A.y - q.y, dz = A.z - q.z, L = Math.hypot(dx, dy, dz); return { dx: dx / L, dy: dy / L, dz: dz / L }; };
  r = tryA(g, { type: 'pickup', id: dr.id, use: 1, ...toward(P[0].pose, at3) }, 'Ann', P, t + 1300);
  P[0].pose.x = dr.x; P[0].pose.z = dr.z + 4;
  const r2 = tryA(g, { type: 'pickup', id: dr.id, use: 1, ...look(P[0].pose, dr) }, 'Ann', P, t + 1000 + Math.max(USE_OWN_MS, dr.fly?.ms || 0) + 20);
  ok('your own drop: not taken back by E in its first second, taken after', /Just dropped/.test(r) && /Picked up/.test(r2), r + ' | ' + r2);
  // in the air: E catches it (CS2's +use)
  arenaApply(g, { type: 'loadout', primary: 'm4' }, 'Bo', P, t + 3000); P[1].pose.x = cx; P[1].pose.z = cz + 3; arenaApply(g, { type: 'drop', slot: 'primary' }, 'Bo', P, t + 3000); g.arena.loadout.ann.primary = null;
  const fl = g.combat.ground.find(x => x.item === 'm4' && x.by === 'Bo'), A = itemAt(fl, t + 3080, { x: 0, y: 0, z: 0, air: 0 }); P[0].pose.x = A.x + 1; P[0].pose.z = A.z + 4; P[0].pose.y = EYE;
  const lk = (() => { const dx = A.x - P[0].pose.x, dy = A.y - EYE, dz = A.z - P[0].pose.z, L = Math.hypot(dx, dy, dz); return { dx: dx / L, dy: dy / L, dz: dz / L }; })();
  r = tryA(g, { type: 'pickup', id: fl.id, use: 1, ...lk }, 'Ann', P, t + 3080);
  ok('E on a gun still in the air (aimed at where it is now): caught', /Picked up/.test(r), r + ' · flight ' + fl.fly?.ms);
}

// ── bomb only for a Terrorist; walk-over never swaps; older requests unchanged ──
{ const t = 7e9, g = fresh(t), P = [{ name: 'Ann', pose: { x: cx, y: EYE, z: cz, yaw: 0 } }];
  arenaApply(g, { type: 'loadout', primary: 'm4' }, 'Ann', P, t); g.combat.ground.length = 0; const ak = place(g, 'ak', cx, cz - 4);
  const w1 = tryA(g, { type: 'pickup', id: ak.id, walk: true, swap: true }, 'Ann', P, t + 10);
  ok('walk-over into a full slot: never a swap, even if asked', /Slot taken/.test(w1) && g.arena.loadout.ann.primary === 'm4', w1);
  const o1 = tryA(g, { type: 'pickup', id: ak.id }, 'Ann', P, t + 20), o2 = tryA(g, { type: 'pickup', id: ak.id, swap: true }, 'Ann', P, t + 30);
  ok('older requests (no use): reach only, swap when asked — as before', /E to swap/.test(o1) && /Picked up AK-47/.test(o2), o1 + ' | ' + o2);
  // the gun's owner (its skin) goes with it through an E swap
  g.combat.ground.length = 0; const own = place(g, 'm4', cx, cz - 4, { own: 'cy' }); g.arena.loadout.ann.primary = 'ak';
  const r = tryA(g, { type: 'pickup', id: own.id, use: 1, ...look(P[0].pose, own) }, 'Ann', P, t + 40); const back = g.combat.ground.find(x => x.item === 'ak');
  arenaApply(g, { type: 'drop', slot: 'primary' }, 'Ann', P, t + 5000); const again = g.combat.ground.find(x => x.item === 'm4');
  ok('a picked-up gun keeps its owner (skin) in your hands and on the floor again; yours stays yours', /M4A4/.test(r) && g.arena.loadout.ann.own === undefined && again?.own === 'cy' && back && back.own === undefined, JSON.stringify({ r, own: again?.own, back: back?.own }));
}
{ // the bomb: E by a Counter-Terrorist refused, by a Terrorist taken
  const t = 8e9, g = { levels: {} }; startArena(g, { map: 'yard', bots: 0 }, t); g.combat.d = { teams: { ann: 'ct', bo: 't' }, bomb: { carrier: null } };
  const P = [{ name: 'Ann', pose: { x: cx, y: EYE, z: cz, yaw: 0 } }, { name: 'Bo', pose: { x: cx, y: EYE, z: cz, yaw: 0 } }]; g.combat.ground.length = 0; const c4 = place(g, 'c4', cx, cz - 4);
  const a = tryA(g, { type: 'pickup', id: c4.id, use: 1, ...look(P[0].pose, c4) }, 'Ann', P, t + 10), b = tryA(g, { type: 'pickup', id: c4.id, use: 1, ...look(P[1].pose, c4) }, 'Bo', P, t + 20);
  const none = (() => { g.combat.ground.length = 0; place(g, 'c4', cx, cz - 4); g.combat.d.bomb.carrier = null; return tryA(g, { type: 'pickup', use: 1, ...look(P[0].pose, { x: cx, z: cz - 4, y: 0 }) }, 'Ann', P, t + 30); })();
  ok('the bomb: a CT\'s E refused, a T\'s taken; an id-less E never offers a CT the bomb', /Only Terrorists/.test(a) && /bomb/i.test(b) && g.combat.d.bomb.carrier !== 'ann' && /Nothing to pick up/.test(none), [a, b, none].join(' | '));
}

// ── dropped items look like the held gun (weapon-models.js, world_missing.py) ──
{ const W = await import('../dist/weapon-models.js'), src = fs.readFileSync(new URL('../tools/cs2-fp/world_missing.py', import.meta.url), 'utf8');
  const ids = [...src.matchAll(/'([a-z0-9]+)': \('weapon_/g)].map(m => m[1]);
  ok('world_missing.py lists the 13 items whose world model was a stand-in (Galil, SG 553, SSG 08, MAC-10, UMP-45, P90, MP5-SD, XM1014, Nova, M249, HE, flash, smoke)', ids.length === 13 && ['galil', 'sg553', 'ssg08', 'mac10', 'ump45', 'p90', 'smg', 'xm1014', 'shotgun', 'lmg', 'he', 'flash', 'smoke'].every(k => ids.includes(k)), ids.join(','));
  ok('…each with a CS2 hold in weapon-models CS2_FIT (guns by CS2\'s hand point, grenades by their origin)', ids.every(k => W.CS2_FIT[k] && (['he', 'flash', 'smoke'].includes(k) ? !W.CS2_FIT[k].gun : W.CS2_FIT[k].gun)), ids.filter(k => !W.CS2_FIT[k]).join(','));
  ok('1.9.3: the MAG-7, G3SG1 and Sawed-Off held by CS2\'s hand point (their files\' ag1_hand_r bind position), not their file origin', [['mag7', [0, 9.5, .3]], ['g3sg1', [0, 3.1, -36.9]], ['sawedoff', [0, -5.9, -.1]]].every(([k, a]) => W.CS2_FIT[k]?.gun && W.CS2_FIT[k].at.every((v, i) => Math.abs(v - a[i]) < .05)));
  ok('…never written into the repo, and the XM1014\'s / Nova\'s loose reload shells left out', !/user-assets\/weapons'\s*\)\s*$/m.test(src) && /'xm1014'.*--drop-joints', 'shell1,shell2,shell3,shell4'/.test(src) && /'shotgun'.*'--drop-joints', 'shell'/.test(src));
  ok('a model converted from CS2\'s .vmdl takes CS2\'s finish UVs (manifest from "CS2: …"); a zip\'s or the CC0 pack\'s not by that rule', W.isVmdl({ from: 'CS2: weapons/models/galilar/weapon_rif_galilar.vmdl (Steam depot, converted on this computer)' }) && !W.isVmdl({ from: 'rifle-ak-47-weapon-model-cs2.zip' }) && !W.isVmdl(null) && W.worldUv('galil') === null /* (not loaded in node: no file) */);
  // the scratch build (when this computer made one): CS2's centimetres, muzzle along −z, sane sizes, no stray shells
  const dir = process.env.GD_WORLD_WORK || '';   // (set GD_WORLD_WORK to a world_missing.py --work folder to check a scratch build)
  if (dir && fs.existsSync(dir)) { const bad = [];
    for (const id of ids) { const f = `${dir}/${id}/${id}.bin`; if (!fs.existsSync(f)) { bad.push(id + ' missing'); continue; } const b = fs.readFileSync(f), hl = b.readUInt32LE(0), h = JSON.parse(b.subarray(4, 4 + hl).toString()), [lo, hi] = h.box, L = hi[2] - lo[2];
      const nade = ['he', 'flash', 'smoke'].includes(id); if (nade ? L > 15 || hi[1] - lo[1] > 20 : !(L > 25 && L < 140 && -lo[2] > hi[2] && hi[0] - lo[0] < 25)) bad.push(id + ' box ' + JSON.stringify(h.box));
      if (id === 'xm1014' && lo[0] < -4) bad.push('xm1014 still has its loose shells'); if (h.parts?.[0]?.count * 32 + 4 + hl !== b.length) bad.push(id + ' size'); }
    ok('the built world models (scratch): centimetres, muzzle along −z, gun-sized, whole files', !bad.length, bad.join('; ') || ids.length + ' models'); }
  else console.log('SKIP the built world models: GD_WORLD_WORK unset or missing (' + dir + ')');
}
console.log(`${fail ? 'FAIL' : 'PASS'}: gd-use-pickup · ${pass} passed, ${fail} failed`); if (fail) process.exit(1);
