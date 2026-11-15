// b12 knife — CS2's knife hits on the world, objects and players (gd-knife-fx.js rules, gd-knife-fx-view.js drawing and
// sounds, combat-logic.js the host's check, gd-drop-knock.js items pushed, weapons.js the swing):
//  · CS2's numbers, read back from the install when it is on this computer (scripts/decalgroups.vdata ManhackCut and its
//    three materials via the importer's knifefx.json; game_sounds_weapons.vsndevts Weapon_Knife.HitWall / Hit / Stab /
//    Slash: delay, position offset, volume) — skipped, not failed, without them;
//  · where a swing meets the world (floor, wall, a mover, nothing in reach), the mark's size / turn / determinism;
//  · the host: a 'knifefx' action is checked (alive, the knife out, in reach, not too fast, a sane hit) and leaves one
//    record on combat.kf (kept 1.5 s / 8, rising numbers); a stab's blood record says so (ka); a record pushes a
//    dropped gun lying on the swing's line (CS:GO's melee force);
//  · the view: your own hit plays the HitWall at once (2D) and the surface's impact + its CS2 particles + the mark at the
//    HitWall's 0.09 s; a moving box gets no mark; a prop gets the HitWall alone; others' records are drawn and heard where
//    they happened (the HitWall at the swinger's eye) — never your own, never an old one on joining; a knife's blood
//    record plays Weapon_Knife.Hit / .Stab at the swinger; a new round clears the marks; Low keeps 16 marks;
//  · weapons.js: a world hit picks CS2's hit clip, never the flesh sound; the pose numbers the swings (room.mjs relays it).
//   node tests/gd-knife-fx.mjs
import { readFileSync, existsSync } from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let n = 0, ok = 0; const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (c || d === '' ? '' : ' · ' + String(d).slice(0, 500))); };
const near = (a, b, e = 1e-6) => Math.abs(a - b) <= e;
let T = 1000; performance.now = () => T;
const KF = await import('../dist/gd-knife-fx.js'); const { HU, CUT, HIT_WALL_DELAY, EYE_UP_HU, worldHit, checkKnifeFx, pushKnifeFx, cutQuad, knifeJ, KF_MS, KF_MAX, fleshEvent, WALL_EVENT } = KF;
const { KNIFE } = await import('../dist/weapons-data.js');

// ── CS2's numbers (FILES) ───────────────────────────────────────────────────────────────────────────────────────────
{ const J = path.join(os.homedir(), 'Library', 'Application Support', 'Global Defensive', 'assets', 'knifefx', 'knifefx.json');
  if (existsSync(J)) { const K = JSON.parse(readFileSync(J, 'utf8')), M = K.materials || [];
    check('the install\'s ManhackCut: three materials, each probability 1, as CUT.opts', K.group === 'ManhackCut' && M.length === CUT.opts.length && M.every(m => m.p === 1), JSON.stringify(M));
    check('…their DecalWorldWidth / Height (25 × 18, 25 × 20, 25 × 18) and variances (6, 4)', M.every((m, i) => m.w === CUT.opts[i].w && m.h === CUT.opts[i].h && m.wVar === CUT.wVar && m.hVar === CUT.hVar), JSON.stringify(M.map(m => [m.w, m.h, m.wVar, m.hVar])));
    check('…knife_scuff_1 twice, knife_scuff_2 once (CUT.opts tex 0, 0, 1); the projected-decal shader', /knife_scuff_1/.test(M[0].color) && /knife_scuff_1/.test(M[1].color) && /knife_scuff_2/.test(M[2].color) && CUT.opts.map(o => o.tex).join() === '0,0,1' && M.every(m => m.shader === 'csgo_projected_decals.vfx'), JSON.stringify(M.map(m => m.color))); }
  else console.log('SKIP the ManhackCut numbers: no knifefx.json (node tools/import-cs2-knifefx.mjs)');
  const EV = path.join(os.homedir(), 'CS2-extract', 'export', 'soundevents-txt', 'soundevents', 'game_sounds_weapons.vsndevts');
  if (existsSync(EV)) { const s = readFileSync(EV, 'utf8'), blk = name => { const i = s.search(new RegExp('\\n\\t' + name.replace(/\./g, '\\.') + ' = ')); if (i < 0) return ''; const e = s.indexOf('\n\t}', i); return s.slice(i, e); }, num = (b, k) => { const m = b.match(new RegExp('\\b' + k + ' = ([-\\d.]+)')); return m ? +m[1] : null; };
    const hw = blk('Weapon_Knife.HitWall'), hit = blk('Weapon_Knife.Hit'), st = blk('Weapon_Knife.Stab'), sl = blk('Weapon_Knife.Slash');
    check('Weapon_Knife.HitWall: delay ' + HIT_WALL_DELAY + ' s, volume 1, knife_hit_01…05', num(hw, 'delay') === HIT_WALL_DELAY && num(hw, 'volume') === 1 && /knife_hit_05\.vsnd/.test(hw), hw.slice(0, 200));
    check('HitWall / Hit / Stab / Slash all at the swinger + ' + EYE_UP_HU + ' HU (position_offset)', [hw, hit, st, sl].every(b => /position_offset = \[ 0\.0, 0\.0, 60\.0 \]/.test(b)));
    check('Hit (a slash on a body: knife_hit1/2, vol .6) and Stab (knife_stab, vol 1)', /knife_hit1\.vsnd/.test(hit) && /knife_stab\.vsnd/.test(st) && near(num(hit, 'volume'), .6, .001) && num(st, 'volume') === 1); }
  else console.log('SKIP the knife soundevents: no ' + EV); }
check('the sound ids: a slash on a body knife.hit, a stab knife.stab, the world knife.hitwall', fleshEvent(false) === 'knife.hit' && fleshEvent(true) === 'knife.stab' && WALL_EVENT === 'knife.hitwall');
check('the push of a knife on an object: CS:GO melee force 40 / 65 × 300', knifeJ('light') === 12000 && knifeJ('heavy') === 19500 && knifeJ(1) === 19500);
{ const S = await import('../dist/gd-sounds.js'); check('gd-sounds.js has CS2\'s knife events (HitWall, Hit, Stab) and the surfaces\' impacts', ['knife.hitwall', 'knife.hit', 'knife.stab', 'impact.metal', 'impact.wood', 'impact.glass', 'impact.concrete'].every(id => S.EVENTS[id]) && S.EVENTS['knife.hitwall'].cs === 'Weapon_Knife.HitWall'); }

// ── where a swing meets the world ───────────────────────────────────────────────────────────────────────────────────
{ const R = KNIFE.light.range;
  const wall = worldHit({ stop: 5, stopNormal: [-1, 0, 0], stopBox: { surf: 'metal' } }, 0, 9.7, 0, 1, 0, 0, R);
  check('a wall 5 units ahead: the point, its normal, its surface', wall && near(wall.x, 5) && near(wall.y, 9.7) && wall.nx === -1 && wall.mat === 'metal' && !wall.mover, JSON.stringify(wall));
  check('beyond the slash\'s 64 HU (' + R.toFixed(2) + ' units): nothing', worldHit({ stop: R + .5, stopBox: { surf: 'metal' } }, 0, 9.7, 0, 1, 0, 0, R) === null && worldHit({ stop: Infinity }, 0, 9.7, 0, 1, 0, 0, R) === null);
  const dn = Math.SQRT1_2, fl = worldHit({ stop: 99, stopBox: null }, 0, 5, 0, dn, -dn, 0, R);
  check('looking down: the ground plane (y = 0, as the bullets\' — no surface: the map\'s default)', fl && near(fl.y, 0, 1e-9) && fl.ny === 1 && fl.mat === null, JSON.stringify(fl));
  const mv = worldHit({ stop: 3, stopNormal: [0, 0, 1], stopBox: { surf: 'glass', mover: 4 } }, 0, 9.7, 0, 0, 0, -1, R);
  check('a door / pane / vent (a mover): marked as one (no mark drawn on it)', mv && mv.mover === true && mv.mat === 'glass'); }

// ── the mark ────────────────────────────────────────────────────────────────────────────────────────────────────────
{ const a = cutQuad(10, 5, 3, -1, 0, 0, 1, 0, 0), a2 = cutQuad(10, 5, 3, -1, 0, 0, 1, 0, 0), dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2], L = v => Math.hypot(v[0], v[1], v[2]);
  check('the same hit gives the same mark on every computer (seeded by the point)', JSON.stringify(a) === JSON.stringify(a2));
  check('its axes lie on the surface (⟂ the normal), lifted off it', near(dot(a.u, [-1, 0, 0]), 0, 1e-9) && near(dot(a.w, [-1, 0, 0]), 0, 1e-9) && a.c[0] < 10);
  const sizes = []; for (let k = 0; k < 400; k++) { const q = cutQuad(k * .37, 3, k * .11, 0, 0, 1, 0, 0, -1); sizes.push(q.size); }
  check('its width 25 ± 3 HU and height 18 / 20 ± 2 HU (DecalSizeVariance 6, DecalHeightVariance 4 — ± half: ours)', sizes.every(s => s[0] >= 22 - 1e-9 && s[0] <= 28 + 1e-9 && s[1] >= 16 - 1e-9 && s[1] <= 22 + 1e-9) && sizes.some(s => s[1] > 20.5), JSON.stringify(sizes.slice(0, 4)));
  check('half-axes in world units: |U| = width / 2 × HU', near(L(a.u), a.size[0] * HU / 2, 1e-9) && near(L(a.w), a.size[1] * HU / 2, 1e-9));
  let maxTilt = 0; for (let k = 0; k < 200; k++) { const q = cutQuad(k, 4, -k, 0, 0, 1, 0, 0, -1); maxTilt = Math.max(maxTilt, Math.abs(q.u[1]) / L(q.u)); }
  check('on a wall the slash runs along the swinger\'s right, turned ±' + CUT.turn + '° at most', maxTilt <= Math.sin(CUT.turn * Math.PI / 180) + 1e-9 && maxTilt > .05, maxTilt.toFixed(3));
  const f = cutQuad(1, 0, 1, 0, 1, 0, 0, -.7, -.7); check('on the floor too (axes on the floor)', near(f.u[1], 0, 1e-9) && near(f.w[1], 0, 1e-9) && L(f.u) > 0); }

// ── the host ────────────────────────────────────────────────────────────────────────────────────────────────────────
const { combatApply } = await import('../dist/combat-logic.js');
const { startArena, arenaApply } = await import('../dist/arena-logic.js');
const { ARENA_MAPS, mapBoxes, segmentClear } = await import('../dist/arena-maps.js');
const { ARENA } = await import('../dist/facility-layout.js');
const map = ARENA_MAPS.yard, yb = mapBoxes(map, ARENA.cx, ARENA.cz);
const spot = (() => { for (let x = -120; x < 120; x += 4) for (let z = -120; z < 120; z += 4) { const a = { x: ARENA.cx + x, z: ARENA.cz + z }, b = { x: a.x + 8, z: a.z }; if ([a, b].every(p => !yb.some(q => p.x > q.minX - 3 && p.x < q.maxX + 3 && p.z > q.minZ - 3 && p.z < q.maxZ + 3)) && segmentClear(yb, a.x, 9.7, a.z, b.x, 9.7, b.z)) return a; } return null; })();
check('(a clear spot on the yard)', !!spot);
const t0 = 3e9, g = { levels: {} }; startArena(g, { map: 'yard', bots: 0 }, t0);
const A = { x: spot.x, y: 9.7, z: spot.z, yaw: -Math.PI / 2, weapon: 'knife' }, B = { x: spot.x + 6, y: 9.7, z: spot.z, yaw: Math.PI / 2, weapon: 'knife', fy: 0 }, P = [{ id: 'a', name: 'Ann', pose: A }, { id: 'b', name: 'Bo', pose: B }];
let t = t0 + 6000; const kfx = (o = {}) => ({ type: 'knifefx', p: [A.x + 5, 9.7, A.z], n: [-1, 0, 0], d: [1, 0, 0], m: 'metal', a: 'light', ...o });
const tryApply = (a, who = 'Ann', id = 'a') => { try { return combatApply(g, a, who, P, id, t); } catch (e) { return 'ERR ' + e.message; } };
{ const r = tryApply(kfx()), L = g.combat.kf;
  check('a knife on a wall in reach: accepted, one record (point, normal, swing, surface, swinger)', r === 'Hit' && L?.length === 1 && L[0].s === 'ann' && L[0].m === 'metal' && L[0].p[0] === Math.round((A.x + 5) * 100) / 100 && L[0].n[0] === -1 && L[0].d[0] === 1 && !L[0].a, JSON.stringify({ r, L }));
  check('…a second one at once is too fast (the slash\'s 0.4 s × .6)', /Too fast/.test(tryApply(kfx())));
  t += 300; check('…0.3 s later fine; a stab says so (a: 1)', tryApply(kfx({ a: 'heavy', p: [A.x + 4, 9.7, A.z] })) === 'Hit' && g.combat.kf.at(-1).a === 1 && g.combat.kf.at(-1).i > g.combat.kf[0].i);
  t += 300; check('out of reach (15 units from the eye): refused', /Out of reach/.test(tryApply(kfx({ p: [A.x + 15, 9.7, A.z] }))));
  t += 300; check('a bad normal / point: refused', /Bad knife hit/.test(tryApply(kfx({ n: [0, 0, 0] }))) && /Bad knife hit/.test(tryApply(kfx({ p: [1, NaN, 2] }))));
  t += 300; check('a surface name is cleaned (junk → none); a mover / prop flagged', tryApply(kfx({ m: '<script>', mv: 1 })) === 'Hit' && g.combat.kf.at(-1).m === null && g.combat.kf.at(-1).mv === 1);
  t += 300; A.weapon = 'ak'; check('no knife out (holding the AK): refused', /No knife out/.test(tryApply(kfx()))); A.weapon = 'knife';
  const c = { last: {} }; for (let k = 0; k < 20; k++) pushKnifeFx(c, { p: [0, 0, 0] }, 'x', 1e6 + k); check('the list keeps ' + KF_MAX + ' at most', c.kf.length === KF_MAX);
  pushKnifeFx(c, { p: [0, 0, 0] }, 'x', 1e6 + KF_MS + 100); check('…and only the last ' + KF_MS + ' ms', c.kf.length === 1);
  // a knife hit on Bo (a stab): the blood record carries ka
  t += 2000; const hr = tryApply({ type: 'hit', target: 'b', weapon: 'knife', attack: 'heavy', zone: 'chest' }); const br = g.combat.bl?.at(-1);
  check('a stab on a player: its blood record is a knife\'s (kn) and a stab\'s (ka: onlookers hear Weapon_Knife.Stab)', hr && typeof hr === 'object' && br?.kn === 1 && br?.ka === 1, JSON.stringify({ hr, br }));
  t += 1200; tryApply({ type: 'hit', target: 'b', weapon: 'knife', attack: 'light', zone: 'chest' }); const br2 = g.combat.bl?.at(-1);
  check('…a slash\'s has no ka (Weapon_Knife.Hit)', br2 && br2 !== br && br2.kn === 1 && !br2.ka, JSON.stringify(br2)); }

// ── a dropped gun on the swing's line is pushed ─────────────────────────────────────────────────────────────────────
{ const { dropKnockTick } = await import('../dist/gd-drop-knock.js'); const g2 = { levels: {} }; let tt = 3e9; startArena(g2, { map: 'yard', bots: 0 }, tt); const C = g2.combat;
  C.ground = [{ id: 'g1', item: 'ak', x: spot.x + 3, z: spot.z, y: 0, yaw: 0, at: tt - 5000, by: 'Ann', team: null, ammo: [30, 90] }];
  dropKnockTick(g2, [], tt); tt += 60;
  const d = [3, -9.4, 0], l = Math.hypot(...d); pushKnifeFx(C, { p: [spot.x + 3.6, 0, spot.z], n: [0, 1, 0], d: d.map(v => v / l) }, 'ann', tt);
  const moved = dropKnockTick(g2, [], tt), nw = C.ground.find(x => x.kb === 'g1');
  check('a knife hit on the floor just past a lying AK pushes it (re-tossed, along the swing)', moved && !!nw, JSON.stringify(C.ground).slice(0, 300));
  tt += 400; const before = JSON.stringify(C.ground); dropKnockTick(g2, [], tt); check('…once (the record is not read again)', JSON.stringify(C.ground) === before); }

// ── the view ────────────────────────────────────────────────────────────────────────────────────────────────────────
{ const { createKnifeFx, cutCap } = await import('../dist/gd-knife-fx-view.js'); const THREE = await import('../dist/three.module.js'); const scene = new THREE.Scene();
  const plays = [], sch = [], G = { mode: 'arena', arena: { map: 'yard' }, combat: { d: { match: 1, n: 1 }, kf: [], bl: [] } }; let hn = 5e6, dec = 128;
  const fx = createKnifeFx(scene, { impacts: { schedule: (...a) => { sch.push(a); return true; } }, play: (id, o) => { plays.push({ id, at: o?.at ? { ...o.at } : null, src: o?.src ?? null, t: T }); return true; }, game: () => G, me: () => 'ann', on: () => true, hostNow: () => hn,
    posOf: k => k === 'bo' ? { x: 50, y: 9.7, z: 60 } : null, send: a => { sent.push(a); }, decals: () => dec, pick: () => -1 });
  const sent = []; await new Promise(r => setTimeout(r, 30));   // (gd-sounds.js's impactFamily, imported lazily)
  check('nothing drawn before any hit: the marks\' mesh hidden (no draw call)', fx.mesh.visible === false && scene.children.includes(fx.mesh));
  const H = { t: 5, x: 10, y: 9.7, z: 0, nx: -1, ny: 0, nz: 0, mat: 'metal', mover: false };
  fx.local({ ox: 5, oy: 9.7, oz: 0, dx: 1, dy: 0, dz: 0, reach: 9.85, attack: 'light', hit: H });
  check('your hit: the HitWall at once, yours (2D, no place; its 0.09 s is the event\'s own delay)', plays.length === 1 && plays[0].id === 'knife.hitwall' && plays[0].at === null && plays[0].src === 'me', JSON.stringify(plays));
  check('…the surface\'s CS2 particles scheduled at the HitWall\'s 0.09 s, no bullet hole, no extra impact sound', sch.length === 1 && near(sch[0][0], HIT_WALL_DELAY) && sch[0][10] === 'metal' && sch[0][11] === false && sch[0][12] === false, JSON.stringify(sch[0]));
  check('…sent to the host (point, normal, swing, surface, attack)', sent.length === 1 && sent[0].type === 'knifefx' && sent[0].m === 'metal' && sent[0].a === 'light' && sent[0].p[0] === 10 && !sent[0].mv);
  fx.update(); check('…before 0.09 s: no mark, no surface sound yet', fx.stats.marks === 0 && plays.length === 1);
  T += 95; fx.update(); check('at 0.09 s: the metal impact sound at the hit and the slash mark (visible)', plays.length === 2 && plays[1].id === 'impact.metal' && plays[1].at?.x === 10 && fx.stats.marks === 1 && fx.mesh.visible && fx.pools.aW.array[3] === 1, JSON.stringify(plays[1]));
  fx.local({ ox: 5, oy: 9.7, oz: 0, dx: 0, dy: 0, dz: -1, reach: 9.85, attack: 'heavy', hit: { ...H, mat: 'glass', mover: true } }); T += 100; fx.update();
  check('a pane / door (a mover): its glass impact and particles, no mark; sent flagged', fx.stats.marks === 1 && plays.at(-1).id === 'impact.glass' && sent.at(-1).mv === 1 && sent.at(-1).a === 'heavy');
  const fx2 = createKnifeFx(null, { impacts: { schedule: (...a) => { sch.push(a); } }, play: (id, o) => { plays.push({ id, at: o?.at || null, src: o?.src ?? null }); }, game: () => G, me: () => 'ann', on: () => true, send: a => sent.push(a), pick: () => 3 });
  const s0 = sch.length, p0 = plays.length, pd = { ox: 5, oy: 9.7, oz: 0, dx: 1, dy: 0, dz: 0, reach: 9.85, attack: 'light', hit: H }; fx2.local(pd); T += 100; fx2.update();
  check('review: a prop hit marks the event detail (weapons.js then plays the hit clip and the pose says it met something)', pd.prop === 3);
  check('a physics prop in front: the HitWall alone (no particles, no mark), sent as a prop', sch.length === s0 && plays.length === p0 + 1 && plays.at(-1).id === 'knife.hitwall' && fx2.stats.marks === 0 && sent.at(-1).pr === 1);
  check('a miss (no hit, no prop): nothing at all (the swing\'s whoosh is the view model\'s)', fx.local({ ox: 5, oy: 9.7, oz: 0, dx: 1, dy: 0, dz: 0, reach: 9.85, attack: 'light', hit: null }) === false);
  { const T0 = []; let dec2 = 128; const fx4 = createKnifeFx(null, { play: () => {}, game: () => G, me: () => 'ann', on: () => true, decals: () => dec2, pick: () => -1 });
    for (let k = 0; k < 20; k++) fx4.hit(k, 1, 0, 0, 0, 1, 0, 0, -1, 'concrete', 1, null, 'me', NaN); T += 100; fx4.update(); const before = fx4.stats.marks; dec2 = 32; fx4.hit(99, 1, 0, 0, 0, 1, 0, 0, -1, 'concrete', 1, null, 'me', NaN); T += 100; fx4.update();
    const live = []; for (let q = 0; q < 32; q++) if (fx4.pools.aW.array[q * 4 + 3] > 0) live.push(q);
    check('review: the preset lowered mid-round (decals 128 → 32: cap 32 → 8): the marks past the new cap are hidden', before > 8 && fx4.stats.marks === 8 && live.length <= 8 && live.every(q => q < 8), JSON.stringify({ before, marks: fx4.stats.marks, live })); }
  // others' records
  G.combat.kf.push({ i: 1, at: hn - 100, s: 'bo', p: [1, 2, 3], n: [0, 1, 0], d: [0, -1, 0], m: 'wood' }); fx.update(); T += 100; fx.update(); const pk = plays.length;
  { const P3 = []; const fx3 = createKnifeFx(null, { play: id => P3.push(id), game: () => G, me: () => 'ann', on: () => true, hostNow: () => hn }); fx3.update(); T += 100; fx3.update(); check('joining: a record already there is not replayed (a page whose first frame sees it)', P3.length === 0, P3.join()); }
  G.combat.kf.push({ i: 2, at: hn, s: 'bo', p: [40, 0, 55], n: [0, 1, 0], d: [0, -1, 0], m: 'wood' }); G.combat.kf.push({ i: 3, at: hn, s: 'ann', p: [9, 9, 9], n: [0, 1, 0], d: [0, -1, 0], m: 'metal' }); const sk = sch.length, m0 = fx.stats.marks; fx.update();
  check('another player\'s hit: the HitWall at HIS eye (origin + 60 HU — his pose), placed; your own record skipped', plays.length === pk + 1 && plays.at(-1).id === 'knife.hitwall' && plays.at(-1).at?.x === 50 && plays.at(-1).at?.z === 60 && plays.at(-1).src === 'bo' && sch.length === sk + 1 && sch.at(-1)[1] === 40, JSON.stringify(plays.slice(pk)));
  T += 100; fx.update(); check('…then its wood impact at the hit and its mark', plays.at(-1).id === 'impact.wood' && plays.at(-1).at?.x === 40 && fx.stats.marks === m0 + 1);
  G.combat.kf.push({ i: 4, at: hn - 5000, s: 'bo', p: [1, 0, 1], n: [0, 1, 0], d: [0, -1, 0], m: 'wood' }); const p4 = plays.length; fx.update(); check('a stale record (5 s old: a stalled stream) is not played', plays.length === p4);
  G.combat.bl.push({ i: 10, at: hn, v: 'cy', s: 'bo', kn: 1, ka: 1, p: [45, 8, 55], r: [1, 0, 0] }); fx.update(); const p5 = plays.length;
  G.combat.bl.push({ i: 11, at: hn, v: 'cy', s: 'bo', kn: 1, p: [45, 8, 55], r: [1, 0, 0] }, { i: 12, at: hn, v: 'cy', s: 'bo', p: [45, 8, 55], r: [1, 0, 0] }, { i: 13, at: hn, v: 'bo', s: 'ann', kn: 1, p: [45, 8, 55], r: [1, 0, 0] }); fx.update();
  check('a knife\'s blood record: Weapon_Knife.Hit at the swinger (a bullet\'s none; your own knife none — your view model plays it)', plays.length === p5 + 1 && plays.at(-1).id === 'knife.hit' && plays.at(-1).at?.x === 50 && plays.at(-1).src === 'bo', JSON.stringify(plays.slice(p5 - 1)));
  G.combat.bl.push({ i: 14, at: hn, v: 'cy', s: 'bo', kn: 1, ka: 1, p: [45, 8, 55], r: [1, 0, 0] }); fx.update(); check('…a stab\'s: Weapon_Knife.Stab', plays.at(-1).id === 'knife.stab');
  G.combat.d.n = 2; fx.update(); check('a new round clears the marks (hidden)', fx.mesh.visible === false && fx.stats.marks === 0);
  check('the marks\' cap by the preset: Ultra…Medium 32, Low 16, Very Low 8', cutCap(128) === 32 && cutCap(64) === 16 && cutCap(32) === 8);
  dec = 64; for (let k = 0; k < 24; k++) fx.hit(k, 0, 0, 0, 1, 0, 0, -1, 0, 'concrete', 1, null, 'me', NaN); T += 100; fx.update();
  check('Low: at most 16 marks live, the oldest reused', fx.stats.marks === 16);
  check('one draw for every mark (one instanced mesh)', fx.warmObjects().length === 1 && fx.mesh.geometry.instanceCount === 32); }

// ── the wiring ──────────────────────────────────────────────────────────────────────────────────────────────────────
{ const W = readFileSync(path.join(root, 'dist/weapons.js'), 'utf8'), R = readFileSync(path.join(root, 'lan/room.mjs'), 'utf8'), M = readFileSync(path.join(root, 'dist/multiplayer.js'), 'utf8'), L = readFileSync(path.join(root, 'dist/lab.js'), 'utf8');
  check('weapons.js: a world hit is res 3 → CS2\'s hit clip (index 1), no flesh sound for it', /if \(H\) res = 3;/.test(W) && /const ci = res === 3 \? 1 : res/.test(W) && /if \(res && res !== 3 && /.test(W));
  check('weapons.js: the swing\'s hit goes out on the gd-knife event; the pose numbers swings (k, ka, kr)', /attack: knife\.kind, hit: H \}/.test(W) && /dispatchEvent\(new CustomEvent\('gd-knife', \{ detail: kd \}\)\); if \(kd\.prop >= 0\) res = 3;/.test(W) && /poseShot\(pitch, yaw\) \{ const s = shotRec; return \{ k: knifeN, ka: /.test(W));
  check('room.mjs relays k / ka / kr; multiplayer.js sends a swing at once and plays a miss\'s Weapon_Knife.Slash at the swinger', /k:Number\.isInteger\(s\.k\)\?s\.k%1e9:undefined,ka:s\.ka\?1:0,kr:s\.kr\?1:0/.test(R) && /pose\.shot\.k===lastPose\.shot\?\.k/.test(M) && /if\(!sh\.kr\)sounds\.slash\(/.test(M));
  check('lab.js: the view made, fed by the gd-knife event, updated every frame', /createKnifeFx\(scene,\{impacts:gdImpacts,play:gdPlay/.test(L) && /addEventListener\('gd-knife',e=>gdKnifeFx\.local\(e\.detail\)\)/.test(L) && /gdImpacts\.update\(\);gdKnifeFx\.update\(\);/.test(L)); }

console.log(`\n${ok}/${n} passed`); process.exit(ok === n ? 0 : 1);
