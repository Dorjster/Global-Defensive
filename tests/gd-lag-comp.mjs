// Lag compensation (lag-comp.js): the host judges a hit where the shooter saw the target. The pose history plays a
// player back between their poses on their own clock, keeps a second, never reaches back further than MAX_UNLAG behind
// the newest pose and starts over when a clock restarts; and in a match, a target that ran behind a wall after the
// shooter fired is still hit (the moment seen), not refused as "blocked" — while a moment older than the limit buys
// nothing, and a shot at someone who was behind the wall all along is still refused.
import assert from 'node:assert/strict';
import { createPoseHistory, rewound, MAX_UNLAG, AS_MS } from '../dist/lag-comp.js';
import { readFileSync } from 'node:fs';
import { startArena, arenaApply } from '../dist/arena-logic.js';
import { combatApply, lineOfFire } from '../dist/combat-logic.js';
import { ARENA_MAPS, mapBoxes } from '../dist/arena-maps.js';
import { ARENA } from '../dist/facility-layout.js';
let n = 0; const ok = (name, c, d = '') => { n++; assert(c, name + (d !== '' ? ' · ' + d : '')); };

// ── The history ──
{ const h = createPoseHistory(); for (let s = 0; s <= 1500; s += 50) h.record('p', s, { x: s / 10, y: 9.7, z: 0, yaw: s < 750 ? 3.1 : -3.1, crouched: s >= 1000 });
  ok('between two poses: in between', Math.abs(h.at('p', 1225).x - 122.5) < 1e-9, h.at('p', 1225).x);
  ok('a moment ahead of the newest pose: the newest', h.at('p', 9999).x === 150);
  ok('older than MAX_UNLAG behind the newest: held at the limit', Math.abs(h.at('p', 0).x - (1500 - MAX_UNLAG) / 10) < 1e-9, h.at('p', 0).x);
  ok('no moment: the newest', h.at('p', undefined).x === 150 && h.at('p', NaN).x === 150);
  { const q = createPoseHistory(); q.record('y', 0, { x: 0, y: 0, z: 0, yaw: 3.1 }); q.record('y', 100, { x: 0, y: 0, z: 0, yaw: -3.1 }); const m = q.at('y', 50).yaw;
    ok('turning through ±π takes the short way', Math.abs(Math.abs(m) - Math.PI) < .02, m); }
  ok('kept about a second', h.at('p', 1500 - 999, 5000).x >= 49 && h.at('p', 0, 5000).x >= 45, h.at('p', 0, 5000).x);
  ok('crouching goes with the nearer pose', h.at('p', 1010, 5000).crouched && !h.at('p', 940, 5000).crouched);
  h.record('p', 1500, { x: -1, y: 0, z: 0, yaw: 0 }); ok('a repeated moment is ignored', h.at('p', 1500).x === 150);
  h.record('p', 9000, { x: 9, y: 9.7, z: 0, yaw: 0 }); h.record('p', 20, { x: 7, y: 9.7, z: 0, yaw: 0 }); ok('a restarted clock (more than 5 s back) starts over', h.at('p', 20).x === 7);
  h.forget('p'); ok('a player who left: no history', h.at('p', 20) === null);
  const R = [{ id: 'a', pose: { x: 0, y: 9.7, z: 0, yaw: 0, gun: true } }, { id: 'b', pose: { x: 5, y: 9.7, z: 5, yaw: 0, gun: true } }], H = createPoseHistory();
  for (let s = 0; s <= 300; s += 30) { H.record('b', s, { x: s, y: 9.7, z: 0, yaw: 0 }); H.record('a', 5000 + s, { x: -s, y: 9.7, z: 0, yaw: 0 }); }
  const rw = rewound(H, R, { type: 'hit', target: 'b', seen: 120, ct: 5150 }, 'a');
  ok('rewound: the target where seen, the shooter where it fired, the rest of the pose kept', rw[1].pose.x === 120 && rw[0].pose.x === -150 && rw[1].pose.gun && R[1].pose.x === 5, JSON.stringify(rw.map(p => p.pose.x)));
  ok('not a hit: unchanged', rewound(H, R, { type: 'loadout' }, 'a') === R); }

// ── In a match: a target who ran behind a wall ──
const t = 3e9, g = { levels: {} }; startArena(g, { map: 'yard', bots: 0 }, t);
const boxes = mapBoxes(ARENA_MAPS.yard, ARENA.cx, ARENA.cz);
const wall = boxes.find(b => b.y1 - b.y0 >= 12 && b.y0 === 0 && b.maxX - b.minX > 10 && b.maxZ - b.minZ > 10);
const a = { x: wall.minX - 3, y: 9.7, z: (wall.minZ + wall.maxZ) / 2, yaw: 0 }, hidden = { x: wall.maxX + 3, y: 9.7, z: a.z, yaw: 0 };
// In the open: past the wall's side (north or south), in line of fire from the shooter.
let open = null; for (let d = 2; d < 60 && !open; d += 1) for (let x = wall.maxX + 3; x >= wall.minX - 6 && !open; x -= 2) for (const z of [wall.maxZ + d, wall.minZ - d]) { const q = { x, y: 9.7, z, yaw: 0 }; if (!open && lineOfFire(g, a, q, 'chest') === 1 && lineOfFire(g, a, q, 'head') === 1 && !boxes.some(b => q.x > b.minX - 2 && q.x < b.maxX + 2 && q.z > b.minZ - 2 && q.z < b.maxZ + 2)) open = q; }
ok('a spot in the open past the wall', !!open && lineOfFire(g, a, hidden, 'chest') === 0, JSON.stringify(open));
const P = [{ id: 'a', name: 'Ann', pose: a }, { id: 'b', name: 'Bo', pose: hidden }];
arenaApply(g, { type: 'loadout', primary: 'm4' }, 'Ann', P, t);
// The target's poses (its clock: 0…990 ms) for each case; the shooter stands still (its own clock).
const hist = openUntil => { const H = createPoseHistory(); for (let s = 0; s <= 1000; s += 33) { H.record('b', s, s < openUntil ? open : hidden); H.record('a', s + 50000, a); } return H; };
let k = 0; const shot = (H, extra) => { k++; return combatApply(g, { type: 'hit', target: 'b', weapon: 'm4', zone: 'chest', n: k, ...extra }, 'Ann', rewound(H, P, { type: 'hit', target: 'b', ...extra }, 'a'), 'a', t + 1000 + k * 200); };
assert.throws(() => shot(hist(800), {}), /wall/); n++;   // no moment given: judged where the host has the target now
const r = shot(hist(800), { seen: 760, ct: 50900 }); ok('ran behind the wall just after the shot: hit where it was seen', r && r.dmg > 0, JSON.stringify(r));
assert.throws(() => shot(hist(300), { seen: 100 }), /wall/); n++;   // behind the wall for 700 ms: a moment older than the limit (400) buys nothing
assert.throws(() => shot(hist(-1), { seen: 900 }), /wall/); n++;    // behind the wall all along
// ── The shot's own moment and body state (package F): ey (crouched then, not now), the shooter's speed, ft ──
{ const H = createPoseHistory(); for (let s = 0; s <= 600; s += 30) { H.record('b', s, { x: 0, y: s < 300 ? 7.08 : 9.7, z: 0, yaw: 0, crouched: s < 300, ey: s < 300 ? 7.08 : 9.7 }); H.record('a', 9000 + s, { x: s / 10, y: 9.7, z: 0, yaw: 0 }); }
  const R = [{ id: 'a', pose: { x: 60, y: 9.7, z: 0, yaw: 0 } }, { id: 'b', pose: { x: 0, y: 9.7, z: 0, yaw: 0, crouched: false, ey: 9.7 } }];
  const rw = rewound(H, R, { type: 'hit', target: 'b', seen: 240, ct: 9590, ft: 9420 }, 'a');
  ok('a target crouched when seen: rewound with its crouched eye height (ey), not today\'s standing one', rw[1].pose.crouched && rw[1].pose.ey === 7.08, JSON.stringify(rw[1].pose));
  ok('the shooter at its trigger moment (ft), not when the hit was sent (ct)', Math.abs(rw[0].pose.x - 42) < 1e-9, rw[0].pose.x);
  ok('…with how fast it moved then (100 units/s across: 1 unit per 10 ms)', Math.abs(rw[0].pose.vel.h - 100) < 1e-6 && Math.abs(rw[0].pose.vel.v) < 1e-9, JSON.stringify(rw[0].pose.vel)); }
// ── (1.9.4 AGENTS round 9) The moment the limbs were drawn at (as) ──
// A far body animated every other frame keeps its limbs a frame back while its place moves on (multiplayer.js aSeen):
// the shot names both moments, and the host takes the place and facing from `seen`, the clips, look, hold and duck from
// `as` — but only up to AS_MS before `seen`, never after it.
{ const H = createPoseHistory(); for (let s = 0; s <= 600; s += 16) H.record('b', s, { x: s / 10, y: 9.7, z: 0, yaw: s / 1000, ey: s < 300 ? 11 : 7, weapon: s < 400 ? 'ak' : 'deagle', ga: [(s / 500) % 1, 0, -10, 0], mv: 1, shot: { pitch: s / 1000, n: Math.floor(s / 100) } });
  const R = [{ id: 'b', name: 'Bob', pose: { x: 60, y: 9.7, z: 0, yaw: 0, weapon: 'deagle', shot: { pitch: 0 } } }], b = (a) => rewound(H, R, { type: 'hit', target: 'b', ...a }, 'x')[0].pose;
  const P = b({ seen: 400, as: 384 }), Q = b({ seen: 400 }), A = b({ seen: 384 });
  ok('as: the place and facing at seen, the look, hold and clips at as', Math.abs(P.x - 40) < 1e-9 && Math.abs(P.yaw - .4) < 1e-9 && Math.abs(P.hbPitch - .384) < 1e-9 && P.hbWeapon === 'ak' && Math.abs(P.hbAnim.gp - A.hbAnim.gp) < 1e-12 && P.hbAnim.sh === A.hbAnim.sh && Q.hbWeapon === 'deagle' && Math.abs(Q.hbAnim.gp - A.hbAnim.gp) > 1e-3, JSON.stringify([P.x, P.yaw, P.hbPitch, P.hbWeapon, P.hbAnim.gp, A.hbAnim.gp, Q.hbAnim.gp]));
  const old = b({ seen: 400, as: 400 - AS_MS - 1 }), late = b({ seen: 400, as: 416 }), bad = b({ seen: 400, as: 'x' });
  ok('as more than AS_MS before seen, after it, or not a number: ignored (the limbs at seen)', [old, late, bad].every(q => q.hbWeapon === Q.hbWeapon && q.hbPitch === Q.hbPitch && q.hbAnim.gp === Q.hbAnim.gp), JSON.stringify([old.hbPitch, late.hbPitch, bad.hbPitch])); }
// ── (1.9.4 AGENTS final) One number for how old drawn limbs may be; the crouch bit and the gait's facing at `as`; the eye's ease ──
{ const AN = await import('../dist/gd-agent-anim.js'), mp = readFileSync(new URL('../dist/multiplayer.js', import.meta.url), 'utf8');
  ok('AS_MS is gd-agent-anim DRAWN_MS (120 ms), the same number multiplayer.js forces an animation at: every skipped frame\'s drawn moment is one the host accepts (they were 100 and 120)', AS_MS === AN.DRAWN_MS && AN.DRAWN_MS === 120 && mp.includes('m.seen-m.aSeen>=DRAWN_MS') && !/aSeen>=\d/.test(mp), `${AS_MS} ${AN.DRAWN_MS}`);
  // poses every 10 ms: crouched (the bit and the eye) until 300 ms, the look turning 1 rad a second
  const H = createPoseHistory(); for (let s = 0; s <= 600; s += 10) H.record('b', s, { x: s / 10, y: 9.7, z: 0, yaw: s / 1000, crouched: s < 300, ey: s < 300 ? 7 : 9.7, weapon: 'ak', ga: [(s / 500) % 1, 0, -10, 0], mv: 8, shot: { pitch: s / 1000, n: 0 } });
  const R = [{ id: 'b', name: 'Bob', pose: { x: 60, y: 9.7, z: 0, yaw: 0, weapon: 'ak', shot: { pitch: 0 } } }], b = a => rewound(H, R, { type: 'hit', target: 'b', ...a }, 'x')[0].pose;
  const at = d => b({ seen: 400, as: 400 - d }), plain = b({ seen: 400 });
  ok('limbs 100 to 120 ms old (a body animated every other frame at 17–20 fps) are posed at the moment drawn — the round 9 limit of 100 ms put them back at `seen`; 121 ms is too old',
    [100, 105, 110, 115, 119, 120].every(d => Math.abs(at(d).hbPitch - (400 - d) / 1000) < 1e-9) && at(121).hbPitch === plain.hbPitch, [100, 110, 119, 120, 121].map(d => at(d).hbPitch).join(' '));
  const c = b({ seen: 310, as: 290 }), c0 = b({ seen: 310 });
  ok('the crouch bit is the one at `as` too (the capsules\' duck when a pose has no eye height); the eye stays the one at `seen` — with y it gives the feet, which are placed at `seen`', c.crouched === true && c0.crouched === false && c.ey === c0.ey && c.y === c0.y && c.hbAnim.dk === 1 && c0.hbAnim.dk < .1, JSON.stringify([c.crouched, c0.crouched, c.ey, c0.ey, c.hbAnim.dk, c0.hbAnim.dk]));
  ok('the facing the limbs\' gait was drawn for goes with them (hbAnim.yw: the yaw at `as`); without `as` none (the facing at `seen`)', Math.abs(at(16).hbAnim.yw - .384) < 1e-9 && Math.abs(at(16).yaw - .4) < 1e-9 && Number.isNaN(plain.hbAnim.yw), `${at(16).hbAnim.yw} ${plain.hbAnim.yw}`);
  // the shooter's eye allowance (ease): only a step on the ground or a tuck in the air
  const HUu = AN.HU, E = AN.EYE_STAND, D = AN.EYE_DUCK, G = 8, run = f => { const h = createPoseHistory(); let mx = 0; for (let s = 0; s <= 2000; s += 33) { h.record('me', s, f(s)); for (let t = s; t < s + 33; t += 11) mx = Math.max(mx, h.ease('me', t)); } return mx / HUu; };
  const stand = run(() => ({ x: 0, y: E, z: 0, yaw: 0, ey: E, mv: G })), duck = run(s => { const d = Math.floor(s / 300) % 2 ? D : E; return { x: 0, y: d, z: 0, yaw: 0, ey: d, mv: G }; }), flat = run(s => ({ x: s / 4 * HUu, y: E, z: 0, yaw: 0, ey: E, mv: G }));
  const jump = run(s => { const t = (s % 900) / 1000, y = Math.max(0, 301.99 * t - 400 * t * t) * HUu; return { x: 0, y: y + E, z: 0, yaw: 0, ey: E, mv: y > 0 ? 0 : G }; }), ledge = run(s => { const t = Math.max(0, (s - 500) / 1000), y = Math.max(-100, -400 * t * t) * HUu; return { x: 0, y: y + E, z: 0, yaw: 0, ey: E, mv: y > -100 * HUu && t > 0 ? 0 : G }; });
  const stairs = run(s => ({ x: 0, y: Math.floor(s / 200) * 18 * HUu + E, z: 0, yaw: 0, ey: E, mv: G })), tuck = run(s => { const t = (s % 900) / 1000, y = Math.max(0, 301.99 * t - 400 * t * t) * HUu, dk = t > .2 && y > 0; return { x: 0, y: y + (dk ? 18 * HUu : 0) + (dk ? D : E), z: 0, yaw: 0, ey: dk ? D : E, mv: y > 0 ? 0 : G }; });
  ok('the host\'s eye check gives way only where the view really eases: nothing standing, ducking on the ground, running on the flat, jumping (was 9.5 HU at the take-off) or walking off a ledge (was 2.1 HU); an 18 HU stair or a duck\'s tuck in the air their own size, never over STEP_EASE',
    stand === 0 && duck === 0 && flat === 0 && jump === 0 && ledge === 0 && stairs > 15 && stairs < 19.5 && tuck > 15 && tuck < 19.5, `HU: standing ${stand}, ducking ${duck}, flat ${flat}, jump ${jump.toFixed(1)}, ledge ${ledge.toFixed(1)}, stairs ${stairs.toFixed(1)}, air tuck ${tuck.toFixed(1)}`); }

// ── (1.9.4) A bot stands, on the shooter's page, where the host has it ──
// A bot's pose names its eye (y) and its eye's height (ey), no feet (fy). The host's feet: y − ey (combat-logic poseFeet).
// The page drew — and traced — every pose without fy at y − 9.7 (the hall's eye): a bot 1.05 HU above the host's body, so
// a bullet at a capsule's edge was one hit group on the page and another on the host (Deathmatch on Yard, 7 bots: 8 of 137
// hits traced differently, the page's "chest" the host's "head"; 0 of 324 with the page's feet the host's and the drawn
// moment named unrounded). One rule now for what multiplayer.js draws: gd-agent-anim drawnFeet.
{ const { botRoster } = await import('../dist/arena-logic.js'), { drawnFeet, EYE_STAND, EYE_DUCK } = await import('../dist/gd-agent-anim.js'), { poseFeet } = await import('../dist/combat-logic.js'), { rayHit } = await import('../dist/gd-hitboxes.js');
  const HUu = 2.54 / 16.5, g = { levels: {} }, t0 = 1e9; startArena(g, { map: 'yard', bots: 3 }, t0); g.arena.bots[1].y = 37 * HUu;   // (one bot on a raised floor)
  const R0 = botRoster(g); ok('a bot\'s pose has its eye and its eye\'s height, no feet', R0.length === 3 && R0.every(b => Number.isFinite(b.pose.y) && Math.abs(b.pose.ey - EYE_STAND) < 1e-3 && b.pose.fy === undefined));
  const off = R0.map(b => (drawnFeet(b.pose) - poseFeet(b.pose)) / HUu);
  ok('the page draws each bot\'s feet where the host judges them (y − ey; before: y − 9.7, 1.05 HU above)', off.every(v => Math.abs(v) < 1e-6) && Math.abs(drawnFeet(R0[1].pose) - 37 * HUu) < 1e-3, off.map(v => v.toFixed(3)).join(' / ') + ' HU; the old guess: ' + ((R0[0].pose.y - 9.7 - poseFeet(R0[0].pose)) / HUu).toFixed(3) + ' HU');
  // a planting bot goes down (its eye to 46 HU): its feet stay on its floor (the old guess sank them 17 HU, or to height 0)
  { const b1 = g.arena.bots[1], k = String(b1.name).trim().toLowerCase().slice(0, 40), was = g.combat; g.arena.botAt = t0 + 1000; g.combat = { ...(was || {}), d: { ...(was?.d || {}), round: { plant: { by: k, start: t0 } } } };
    const q = botRoster(g).find(x => x.id === b1.id).pose; g.combat = was;
    ok('a planting bot (eye down to 46 HU): its drawn feet stay on its floor, as the host\'s', Math.abs(q.ey - EYE_DUCK) < 1e-3 && Math.abs(drawnFeet(q) - 37 * HUu) < 1e-3 && Math.abs(drawnFeet(q) - poseFeet(q)) < 1e-9, [q.ey, drawnFeet(q) / HUu, (q.y - 9.7) / HUu].map(v => v.toFixed(2)).join(' / ')); }
  ok('a player\'s own feet (fy) are taken as sent; a pose with neither (the hall) keeps the old eye heights (9.7, 5.9 crouched)', drawnFeet({ y: 30, ey: 9.86, fy: 12.5 }) === 12.5 && Math.abs(drawnFeet({ y: 30 }) - 20.3) < 1e-9 && Math.abs(drawnFeet({ y: 30, crouched: true }) - 24.1) < 1e-9 && drawnFeet({ y: 3 }) === 0);
  // the same bullet on the page's body and on the host's: a ray just over the bot's head (the highest height the host's
  // body is hit at, plus 0.5 HU) — a hit on the page's old body, a miss on the host's; now the same on both
  { const q = R0[0].pose, hostF = poseFeet(q), Z = { zone: null, group: 0, box: -1 }, at = (feet, h) => rayHit(q.x - 40, hostF + h, q.z, 1, 0, 0, q.x, feet, q.z, q.yaw, false, 0, Z, q.weapon, 'ct', 0, null);
    let top = 0; for (let h = 8; h < 13; h += .005) if (at(hostF, h) > 0) top = h; const h = top + .5 * HUu;
    ok('a bullet 0.5 HU over a bot\'s head: a miss on the host\'s body and on the page\'s (the old page body, 1.05 HU higher, was hit)', top > 9 && !(at(hostF, h) > 0) && !(at(drawnFeet(q), h) > 0) && at(q.y - 9.7, h) > 0, 'top ' + (top / HUu).toFixed(1) + ' HU'); }
  const mp = readFileSync(new URL('../dist/multiplayer.js', import.meta.url), 'utf8');
  ok('multiplayer.js places every body by drawnFeet (no eye-height guess of its own)', /model\.target\.set\(p\.pose\.x,drawnFeet\(p\.pose\),p\.pose\.z\)/.test(mp) && !/crouched\?5\.9:9\.7/.test(mp));
  // the moment a body is drawn at is named to the host as it is, not rounded to a whole ms: the host places the body at
  // the moment named — half a ms of a run is 0.12 HU (measured: up to 0.14 HU between the page's body and the host's)
  ok('multiplayer.js names the moment drawn unrounded (m.seen: the very moment the body is placed at)', /m\.seen=a\.t\+\(b\.t-a\.t\)\*k;/.test(mp) && !/m\.seen=Math\.round/.test(mp));
  { const h = createPoseHistory(), v = 250 * HUu / 1000; for (let s = 0; s <= 400; s += 50) h.record('b', 1000 + s, { x: v * s, y: 9.86, ey: 9.86, z: 0, yaw: 0 });
    const k = .329, seen = 1100 + 50 * k, drawnX = v * 100 + (v * 150 - v * 100) * k;   // (the page: between the poses at 1100 and 1150, as multiplayer.js place)
    ok('the host places a running body at a moment named with its fraction exactly where the page drew it; at the whole ms it would be off', Math.abs(h.at('b', seen).x - drawnX) / HUu < 1e-9 && Math.abs(h.at('b', Math.round(seen)).x - drawnX) / HUu > .05, [(h.at('b', seen).x - drawnX) / HUu, (h.at('b', Math.round(seen)).x - drawnX) / HUu].map(x => x.toFixed(4)).join(' / ') + ' HU'); } }
console.log('PASS: lag compensation · ' + n + ' checks (history, limit, clock restart; in a match: hit where seen, too old and always hidden refused; the crouch then, the trigger moment, the shooter\'s speed)');
