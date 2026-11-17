// b13 BOMB — "if I drop the bomb someone can't pick it up". A dropped C4 is taken as CS2 takes it (gd-bomb-pickup.js):
// its trigger box (its own box grown 30 HU on x / z and 15 up — SDK CCollisionProperty::WorldSpaceTriggerBounds,
// CWeaponCSBase's bloat) meeting a Terrorist's hull (32 × 32 × 72, 54 crouched), the bomb seeing him (BumpWeapon's
// FVisible), nobody for 1 s after a drop (CBaseCombatWeapon::Drop: SetPickupTouch 1 s later — the dropper too). It is
// always reachable: in a trigger_bomb_reset volume (de_cache) or out of every floor's reach, it goes back to where a
// Terrorist last held it standing (CS:GO's last valid player-held position); a carrier who leaves the room drops it;
// a Terrorist bot fetches a loose bomb. Built-in Dust II everywhere; the CS2 maps (tests/lib/maps-dir.mjs) when found.
//   node tests/gd-bomb-drop.mjs
import { startArena, arenaApply, arenaTick } from '../dist/arena-logic.js';
import { DEFUSE, teamOf } from '../dist/arena-defuse.js';
import { isDown, applyHit } from '../dist/combat-logic.js';
import { ARENA_MAPS, useMapFile, mapBoxes, segmentClear } from '../dist/arena-maps.js';
import { ARENA } from '../dist/facility-layout.js';
import { weaponById, EYE } from '../dist/weapons-data.js';
import { HU, MOVE, groundAt, blocked, createMoveState, moveStep } from '../dist/arena-move.js';
import { touchReach, bombTouches, bombReady, BOMB_TOUCH, C4_BOX, inBombReset, bombReachable, jumpUp } from '../dist/gd-bomb-pickup.js';
import RESET from '../dist/cs-maps/cs2-bomb-reset.js';
const { mapFile, skipLoud } = await import('./lib/maps-dir.mjs');
let seed = 41; Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
let pass = 0, fail = 0; const ok = (name, c, info = '') => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + name + (info !== '' ? ' · ' + info : '')); };
const tryA = (...a) => { try { return arenaApply(...a); } catch (e) { return 'ERR ' + e.message; } };
const cx = ARENA.cx, cz = ARENA.cz;

// ── the touch box (pure) ──
{ const [rx, rz] = touchReach(0), it = { x: 0, z: 0, y: 10, yaw: 0 };
  ok('reach past the body\'s middle: hull 16 + bloat 30 HU + the bomb\'s half (≈ 7.6 units, 49 HU)', Math.abs(rx - (46 * HU + C4_BOX.hx)) < 1e-9 && Math.abs(rz - (46 * HU + C4_BOX.hz)) < 1e-9, (rx / HU).toFixed(1) + ' / ' + (rz / HU).toFixed(1) + ' HU');
  ok('a body 7 units off takes it, 8 units off does not (it was 3.2)', bombTouches(it, 7, 0, 10) && !bombTouches(it, 8, 0, 10) && bombTouches(it, 0, 6.9, 10) && bombTouches(it, 5, 5, 10));
  ok('a box, not a circle: 7 × 7 units off along both axes still meets', bombTouches(it, 6.9, 6.9, 10));
  ok('on a ledge up to a standing body\'s height over the feet (72 HU): touched; above it: not', bombTouches({ ...it, y: 10 + 70 * HU }, 2, 0, 10) && !bombTouches({ ...it, y: 10 + 74 * HU }, 2, 0, 10));
  ok('…crouched: up to 54 HU', bombTouches({ ...it, y: 10 + 52 * HU }, 2, 0, 10, true) && !bombTouches({ ...it, y: 10 + 56 * HU }, 2, 0, 10, true));
  ok('under the feet: within its own height + 15 HU of bloat up (never bloated down: SDK)', bombTouches({ ...it, y: 10 - 17 * HU }, 2, 0, 10) && !bombTouches({ ...it, y: 10 - 22 * HU }, 2, 0, 10));
  ok('1 s after it leaves a hand, for everyone (SetPickupTouch), and not while the toss flies', !bombReady({ at: 0 }, 999) && bombReady({ at: 0 }, 1000) && !bombReady({ at: 0, fly: { ms: 1600 } }, 1500) && bombReady({ at: 0, fly: { ms: 1600 } }, 1600) && BOMB_TOUCH.lockMs === 1000);
  ok('trigger_bomb_reset volumes: de_cache\'s two, no other map has one', RESET.cache?.length === 2 && Object.keys(RESET).length === 1); }

// ── built-in Dust II: G, the dropper, a T, a CT, a crouch, a wall ──
const M = ARENA_MAPS.dust2, at = ([x, z], yaw = 0) => ({ x: cx + x, y: EYE + (M.nav ? M.nav.floorAt(x, z) || 0 : 0), z: cz + z, yaw });
const c4s = g => (g.combat.ground || []).filter(x => x.item === 'c4');
{ let t = 8e9; const g = { levels: {} }; startArena(g, { map: 'dust2', kind: 'defuse', bots: 0, freezeS: 0 }, t); const d = g.combat.d;
  const P = [{ name: 'Ann', pose: at(M.t[0]) }, { name: 'Dee', pose: at(M.t[1]) }, { name: 'Cy', pose: at(M.ct[0]) }, { name: 'Bo', pose: at(M.ct[1]) }];
  const tick = ms => { for (let i = 0; i < ms / 50; i++) { t += 50; arenaTick(g, P, .05, t); } };
  tick(200); d.teams.ann = d.teams.dee = 't'; d.teams.cy = d.teams.bo = 'ct'; tick(DEFUSE.freezeMs + 200); d.round.phase = 'live'; d.round.endsAt = t + 1e7; d.bomb.carrier = 'ann';
  const away = p => ({ ...p, x: p.x + 200 });
  // Ann drops it at her feet (looking down): back to her after 1 s, not before
  const A0 = at(M.t[0]); P[0].pose = A0; P[1].pose = away(A0); P[2].pose = away(away(A0)); tick(100);
  const r1 = tryA(g, { type: 'drop', slot: 'bomb', yaw: 0, dx: 0, dy: -1, dz: -.05 }, 'Ann', P, t); const b1 = c4s(g)[0];
  ok('G drops it: it lies near her feet', /Dropped the bomb/.test(r1) && !!b1 && d.bomb.carrier === null && Math.hypot(b1.x - A0.x, b1.z - A0.z) < 6, r1 + ' ' + (b1 && Math.hypot(b1.x - A0.x, b1.z - A0.z).toFixed(2)));
  tick(800); ok('…not hers again before 1 s (SetPickupTouch)', d.bomb.carrier === null && c4s(g).length === 1);
  tick(400); ok('…hers again after 1 s, standing there (CS: a bomb dropped at your feet comes back)', d.bomb.carrier === 'ann' && c4s(g).length === 0, String(d.bomb.carrier));
  // A hitch on the host (2 s with no tick: a busy laptop) right after Ann drops it at her feet: the first tick after it does
  // not hand it back from where she stood — she walked off meanwhile and that pose is read first (her page posted it)
  { P[0].pose = A0; tryA(g, { type: 'drop', slot: 'bomb', yaw: 0, dx: 0, dy: -1, dz: -.05 }, 'Ann', P, t); t += 2000; arenaTick(g, P, .05, t); const kept = d.bomb.carrier === null && c4s(g).length === 1;
    P[0].pose = away(A0); tick(100); ok('a 2 s host hitch after a drop at her feet: not hers from the pose she left during it (the moves first, then the touch)', kept && d.bomb.carrier === null && c4s(g).length === 1, String(d.bomb.carrier));
    P[0].pose = A0; tick(100); ok('…back on it: hers (the touch is only put off one tick)', d.bomb.carrier === 'ann', String(d.bomb.carrier)); }
  // b13 review: a host that ticks slowly ALL the time (every 300 ms: a busy low-end laptop) still hands it out — the wait after a stall is one tick, never every tick
  { P[0].pose = A0; tryA(g, { type: 'drop', slot: 'bomb', yaw: 0, dx: 0, dy: -1, dz: -.05 }, 'Ann', P, t); let got = -1; for (let i = 0; i < 20 && got < 0; i++) { t += 300; arenaTick(g, P, .05, t); if (d.bomb.carrier === 'ann') got = (i + 1) * 300; }
    ok('a host ticking every 300 ms: the dropper standing on it has it back within 1.5 s', got > 0 && got <= 1500, got + ' ms'); }
  // Ann throws it; a CT stands on it: never; Dee 7 units off: his
  P[0].pose = A0; tryA(g, { type: 'drop', slot: 'bomb', yaw: 0, dx: 0, dy: 0, dz: -1 }, 'Ann', P, t); const b2 = c4s(g)[0]; P[0].pose = away(A0);
  P[2].pose = { x: b2.x, z: b2.z, y: b2.y + EYE, yaw: 0 }; tick(1600);
  ok('a CT standing on it: it stays (only Terrorists carry the bomb)', d.bomb.carrier === null && c4s(g).length === 1);
  P[2].pose = away(away(A0));
  const sx = [7, -7].map(dx => b2.x + dx).find(x => Math.abs(groundAt(mapBoxes(M, cx, cz), x, b2.z, b2.y + 2) - b2.y) < 1 && !blocked(mapBoxes(M, cx, cz), null, x, b2.z, b2.y));
  P[1].pose = { x: sx ?? b2.x + 3, z: b2.z, y: b2.y + EYE, yaw: 0 }; tick(100);
  ok('Dee, 7 units off (out of the old 3.2-unit reach), takes it by touch', d.bomb.carrier === 'dee' && g.combat.picked?.dee?.item === 'c4', 'from ' + (P[1].pose.x - b2.x).toFixed(2));
  // Dee dies with it: it drops; Ann crouched beside it takes it
  P[1].pose = A0; for (let i = 0; i < 8 && !isDown(g, 'Dee', t); i++) applyHit(g, 'Cy', 'Dee', weaponById('ak'), 'head', 20, 1, t); tick(100);
  const b3 = c4s(g)[0]; ok('Dee dies: the bomb falls from his hands', isDown(g, 'Dee', t) && !!b3 && d.bomb.carrier === null);
  P[0].pose = { x: b3.x + 4, z: b3.z, y: b3.y + 46.0625 * HU, crouched: true, yaw: 0 }; tick((b3.fly?.ms || 0) + 1100);
  ok('…Ann, crouched 4 units off, takes it', d.bomb.carrier === 'ann', String(d.bomb.carrier));
  // the carrier leaves the room: it drops where she last stood with it (CS2 drops a leaver's weapons)
  delete g.combat.down.dee; (g.combat.hp ??= {}).dee = 100; P[1].pose = away(at(M.t[0])); d.round.phase = 'live'; P[0].pose = at(M.t[2] || M.t[0]); tick(200); const left = P.splice(0, 1)[0]; tick(2500);
  ok('the carrier leaves: still hers for a moment (a blip that comes back keeps it)', d.bomb.carrier === 'ann');
  tick(700); const b4 = c4s(g)[0];
  ok('…gone 3 s: the bomb lies where she last stood with it', d.bomb.carrier === null && !!b4 && Math.hypot(b4.x - left.pose.x, b4.z - left.pose.z) < 1.5, JSON.stringify({ carrier: d.bomb.carrier, b4: b4 && [b4.x - left.pose.x, b4.z - left.pose.z, b4.y, left.pose.y] }));
  P.unshift(left); tick(100);
  ok('…and back in the same round she stays dead (CS2 mp_disconnect_kills_players: leaving killed her)', isDown(g, 'Ann', t) && g.combat.down.ann?.weapon === 'disconnected');
  delete g.combat.down.ann; g.combat.hp.ann = 100;   // (the checks below need her alive)
  // out of every floor's reach (fallen out of the map): back to where a T last held it
  g.combat.ground = g.combat.ground.filter(x => x.item !== 'c4'); d.bomb.carrier = 'ann'; P[0].pose = at(M.t[0]); tick(200); const held = { ...P[0].pose };
  d.bomb.carrier = null; g.combat.ground.push({ id: 'gout', item: 'c4', x: cx + M.size[0] / 2 + 40, z: cz, y: 0, yaw: 0, at: t, by: 'ann' }); P[0].pose = away(held); tick(150);
  const b5 = c4s(g)[0]; ok('a bomb out of every floor\'s reach goes back to where Ann last held it', !!b5 && b5.id !== 'gout' && Math.hypot(b5.x - held.x, b5.z - held.z) < 1.5 && b5.rs === 1, b5 && JSON.stringify({ d: Math.hypot(b5.x - held.x, b5.z - held.z).toFixed(2), rs: b5.rs }));
  tick(1200); P[1].pose = { x: b5.x + 3, z: b5.z, y: b5.y + EYE, yaw: 0 }; if (isDown(g, 'Dee', t)) P[1].pose = null; P[0].pose = { x: b5.x + 3, z: b5.z, y: b5.y + EYE, yaw: 0 }; tick(100);
  ok('…and is picked up there', d.bomb.carrier === 'ann', String(d.bomb.carrier));
}

// ── a page's own pick-up requests (LAN guests: the walk-over a page sends, and E) follow the same CS2 rules ──
{ let t = 8.5e9; const g = { levels: {} }; startArena(g, { map: 'dust2', kind: 'defuse', bots: 0, freezeS: 0 }, t); const d = g.combat.d;
  const P = [{ name: 'Ann', pose: at(M.t[0]) }, { name: 'Dee', pose: at(M.t[1]) }, { name: 'Cy', pose: at(M.ct[0]) }, { name: 'Bo', pose: at(M.ct[1]) }];
  const tick = ms => { for (let i = 0; i < ms / 50; i++) { t += 50; arenaTick(g, P, .05, t); } };
  tick(200); d.teams.ann = d.teams.dee = 't'; d.teams.cy = d.teams.bo = 'ct'; tick(DEFUSE.freezeMs + 200); d.round.phase = 'live'; d.round.endsAt = t + 1e7; d.bomb.carrier = 'ann';
  const A0 = at(M.t[0]); P[0].pose = A0; P[1].pose = { ...A0, x: A0.x + 300 }; tick(100);
  tryA(g, { type: 'drop', slot: 'bomb', yaw: 0, dx: 0, dy: -1, dz: -.05 }, 'Ann', P, t); const b = c4s(g)[0]; P[0].pose = { ...A0, x: A0.x + 200 };
  const near = { x: b.x + 5, z: b.z, y: b.y + EYE, yaw: Math.PI / 2 }, far = { x: b.x + 15, z: b.z, y: b.y + EYE, yaw: 0 };
  P[1].pose = near; const w1 = tryA(g, { type: 'pickup', id: b.id, walk: true }, 'Dee', P, t + 300);
  ok('a page\'s walk-over request in the bomb\'s first second: refused (CS2\'s 1 s, as the host\'s own touch)', /Just dropped/.test(w1) && d.bomb.carrier === null, w1);
  P[1].pose = far; const w2 = tryA(g, { type: 'pickup', id: b.id, walk: true }, 'Dee', P, t + 1100);
  ok('…15 units off (outside the touch box): refused', /ERR/.test(w2) && d.bomb.carrier === null, w2);
  P[2].pose = near; const w3 = tryA(g, { type: 'pickup', id: b.id, use: true, dx: 0, dy: 0, dz: -1 }, 'Cy', P, t + 1100);
  ok('…a CT pressing E on it: refused', /ERR/.test(w3) && d.bomb.carrier === null, w3); P[2].pose = at(M.ct[0]);
  P[1].pose = near; const w4 = tryA(g, { type: 'pickup', id: b.id, use: true, dx: 0, dy: 1, dz: 0 }, 'Dee', P, t + 1100);
  ok('…Dee 5 units off pressing E while looking up, away from it: the touch box meets him — his (no more "Not looking at it")', d.bomb.carrier === 'dee', w4); }

// ── a T bot fetches a loose bomb (CS2's FetchBombState) and goes on to the site ──
{ let t = 9e9; const g = { levels: {} }; startArena(g, { map: 'dust2', kind: 'defuse', bots: 2, freezeS: 0 }, t); const d = g.combat.d;
  const P = [{ name: 'Ann', pose: at(M.t[0]) }]; const tick = ms => { for (let i = 0; i < ms / 50; i++) { t += 50; arenaTick(g, P, .05, t); } };
  tick(200); const key = b => b.name.trim().toLowerCase().slice(0, 40), bots = g.arena.bots; d.teams.ann = 't'; for (const b of bots) d.teams[key(b)] = b === bots[0] ? 't' : 'ct';
  tick(DEFUSE.freezeMs + 300); d.round.phase = 'live'; d.round.endsAt = t + 1e7; d.bomb.carrier = 'ann';
  const tb = bots[0], cb = bots[1]; cb.x = cx + 9999; cb.z = cz;   // (the CT bot far off: no fight)
  const spot = M.routes.t[d.round.tSite || 'A'], mid = spot[Math.floor(spot.length / 2)]; P[0].pose = at([mid[0], mid[1]]); tick(100);
  tryA(g, { type: 'drop', slot: 'bomb', yaw: 0, dx: 0, dy: -1, dz: -.05 }, 'Ann', P, t); P[0].pose = null; const b = c4s(g)[0];
  let took = -1; for (let s = 0; s < 60 * 20 && took < 0; s++) { tick(50); if (d.bomb.carrier === key(tb)) took = s * 50; }
  ok('the T bot walks to the loose bomb and takes it', took >= 0 && !!b, took >= 0 ? (took / 1000).toFixed(1) + ' s' : 'bot at ' + [tb.x - b.x, tb.z - b.z].map(v => v.toFixed(1)) + ' fetch ' + tb.fetch);
  ok('…then heads for the site (a route of its own, not the fetch)', !tb.fetch && Array.isArray(tb.path) && tb.path.length > 0);
}
// b13 review: the host kicks the bot carrying the bomb mid-round (bots 2 → 0): it drops where the bot stood (before: gone for the round)
{ let t = 9.2e9; const g = { levels: {} }; startArena(g, { map: 'dust2', kind: 'defuse', bots: 1, freezeS: 0 }, t); const d = g.combat.d;
  const P = [{ name: 'Ann', pose: at(M.t[0]) }]; const tick = ms => { for (let i = 0; i < ms / 50; i++) { t += 50; arenaTick(g, P, .05, t); } };
  tick(200); const key = b => b.name.trim().toLowerCase().slice(0, 40), tb = g.arena.bots[0]; d.teams.ann = 't'; d.teams[key(tb)] = 't';
  tick(DEFUSE.freezeMs + 300); d.round.phase = 'live'; d.round.endsAt = t + 1e7; d.bomb.carrier = key(tb); const bx = tb.x, bz = tb.z;
  const r = tryA(g, { type: 'settings', bots: 0 }, 'Ann', P, t, { isHost: true }); const c = c4s(g)[0];
  ok('a bot kicked mid-round with the bomb drops it where it stood', !d.bomb.carrier && !!c && Math.hypot(c.x - bx, c.z - bz) < 3, String(r).slice(0, 40) + ' · ' + (c ? Math.hypot(c.x - bx, c.z - bz).toFixed(2) : 'no bomb'));
  P[0].pose = { ...at([c.x - cx + 3, c.z - cz]) }; tick(1200); ok('…and a Terrorist walking up takes it', d.bomb.carrier === 'ann', d.bomb.carrier + ' ' + d.round.phase + ' ' + JSON.stringify(c4s(g).map(x => [x.x - c.x, x.z - c.z, x.y, x.rs])));
}
// b13 review: a crate top / sill the navigation leaves out but a T can jump onto from a navigation floor beside it (57 HU
// apex, SDK jump impulse / gravity) is not 'out of reach' (jumpUp); a floor 2× that height over the nav is.
{ const nav = { floorAt: (x, z) => 0 }, box = (x0, x1, y0, y1, z0, z1) => [x0, x1, y0, y1, z0, z1];
  ok('jump apex from GD MOVE = 57 HU (sv_jump_impulse 301.993, sv_gravity 800)', Math.abs(MOVE.jump * MOVE.jump / (2 * MOVE.gravity) / HU - 57) < .1, (MOVE.jump * MOVE.jump / (2 * MOVE.gravity) / HU).toFixed(2));
  ok('jumpUp: 40 HU over a nav floor beside it: reachable; 100 HU over it: not', jumpUp(nav, [], 0, 0, 0, 0, 40 * HU) && !jumpUp(nav, [], 0, 0, 0, 0, 100 * HU));
}

// ── CS2 maps: many drops on each, a second T walks at it (moveStep on the map's collision); de_cache's reset volumes ──
const IDS = ['dust2', 'mirage', 'inferno', 'nuke', 'anubis', 'ancient', 'overpass', 'cache'].filter(id => mapFile(id));
if (!IDS.length) skipLoud('gd-bomb-drop on the CS2 maps');
let drops = 0, taken = 0; const missed = [];
for (const id of IDS) { useMapFile(id, mapFile(id).buf); const M2 = ARENA_MAPS[id], [W, D] = M2.size, boxes = mapBoxes(M2, cx, cz);
  const world = { boxes, bounds: { minX: cx - W / 2, maxX: cx + W / 2, minZ: cz - D / 2, maxZ: cz + D / 2 }, ladders: [], others: [] };
  let t = 7e9; const g = { levels: {} }; startArena(g, { map: id, kind: 'defuse', bots: 0, freezeS: 0 }, t); const d = g.combat.d;
  const sp = s => ({ x: cx + s[0], z: cz + s[1], y: (M2.nav.floorAt(s[0], s[1]) || 0) + EYE, yaw: 0 });
  const P = [{ name: 'Ann', pose: sp(M2.t[0]) }, { name: 'Dee', pose: sp(M2.t[1]) }, { name: 'Cy', pose: sp(M2.ct[0]) }];
  const tick = ms => { for (let i = 0; i < ms / 50; i++) { t += 50; arenaTick(g, P, .05, t); } };
  tick(300); d.teams.ann = d.teams.dee = 't'; d.teams.cy = 'ct'; if (d.round.phase !== 'live') tick(DEFUSE.freezeMs + 200);
  // spots: the bots' route points on both sides (where people walk), each dropped from three ways
  const pts = []; for (const side of ['t', 'ct']) for (const s of ['A', 'B']) for (const p of M2.routes?.[side]?.[s] || []) pts.push(p);
  for (let n = 0; n < 6; n++) { const p = pts[Math.floor(Math.random() * pts.length)], x = cx + p[0], z = cz + p[1], fy0 = Number.isFinite(p[2]) ? p[2] : M2.nav.floorAt(p[0], p[1]), fy = groundAt(boxes, x, z, fy0 + 1);
    if (blocked(boxes, null, x, z, fy)) continue;
    for (const pitch of [0, -.6, .7]) { const yaw = Math.random() * Math.PI * 2, fx = -Math.sin(yaw), fz = -Math.cos(yaw), c = Math.cos(pitch);
      g.combat.ground = (g.combat.ground || []).filter(q => q.item !== 'c4'); d.bomb.carrier = 'ann'; d.round.phase = 'live'; d.round.endsAt = t + 1e7; for (const k of Object.keys(g.combat.down || {})) delete g.combat.down[k];
      P[0].pose = { x, z, y: fy + EYE, yaw }; P[1].pose = { x: x + 300, z, y: fy + EYE, yaw: 0 }; tick(50);
      tryA(g, { type: 'drop', slot: 'bomb', yaw, dx: fx * c, dy: Math.sin(pitch), dz: fz * c }, 'Ann', P, t); P[0].pose = { x: x + 600, z, y: fy + EYE };
      let it = g.combat.ground.find(q => q.item === 'c4'); if (!it) continue; drops++; tick(Math.max(1100, (it.fly?.ms || 0) + 1100)); it = g.combat.ground.find(q => q.item === 'c4') || it;
      const s = createMoveState(fy); s.x = x; s.z = z;
      const route = (M2.nav.route(x - cx, z - cz, fy, it.x - cx, it.z - cz, null, it.y) || []).map(([a, b, y]) => [a + cx, b + cz, y]); route.push([it.x, it.z, it.y]); let ri = 0, jump = 0, lp = [x, z];
      for (let step = 0; step < 64 * 12 && d.bomb.carrier !== 'dee'; step++) { while (ri < route.length - 1 && Math.hypot(route[ri][0] - s.x, route[ri][1] - s.z) < 1.2) ri++; const tg = route[ri], dx = tg[0] - s.x, dz = tg[1] - s.z, dl = Math.hypot(dx, dz) || 1;
        if (step % 32 === 31) { if (Math.hypot(s.x - lp[0], s.z - lp[1]) < .3) { jump = 40; if (ri < route.length - 1) ri++; } lp = [s.x, s.z]; }
        moveStep(s, { wish: dl > .2 ? [dx / dl, dz / dl] : [0, 0], look: [dx / dl, dz / dl], weapon: 'knife', jump: jump > 30, duck: jump > 0 }, world, 1 / 64); if (jump > 0) jump--;
        P[1].pose = { x: s.x, z: s.z, y: s.y + EYE, yaw: 0 }; if (step % 3 === 2) { t += 50; arenaTick(g, P, .05, t); } }
      if (d.bomb.carrier === 'dee') taken++; else missed.push(id + ' ' + [it.x - cx, it.z - cz, it.y].map(v => v.toFixed(1)).join(',')); d.bomb.carrier = null; } }
  // de_cache: a bomb on one of the reset volumes' ledges goes back
  if (id === 'cache') { const H = M2.hammer, v = RESET.cache[0], hx = (v[0] + v[3]) / 2, hy = (v[1] + v[4]) / 2, gx = cx + (hx - H.x0) * H.U - W / 2, gz = cz + (H.y1 - hy) * H.U - D / 2, gyy = groundAt(boxes, gx, gz, (v[5] - H.zLow) * H.U);
    const it = { id: 'gr', item: 'c4', x: gx, z: gz, y: gyy, yaw: 0, at: t, by: 'ann' }; ok('de_cache: the reset volume\'s ledge holds a floor inside the volume', inBombReset(M2, cx, cz, it), (gyy / H.U + H.zLow).toFixed(0) + ' HU');
    d.bomb.carrier = 'ann'; P[0].pose = sp(M2.t[0]); tick(100); const held = { ...P[0].pose }; d.bomb.carrier = null; g.combat.ground = [it]; P[0].pose = { ...held, x: held.x + 600 }; tick(100);
    const b = g.combat.ground.find(q => q.item === 'c4'); ok('de_cache: a bomb landing in a trigger_bomb_reset volume goes back to where a T last held it (CS2)', !!b && b.id !== 'gr' && Math.hypot(b.x - held.x, b.z - held.z) < 1.5, b && Math.hypot(b.x - held.x, b.z - held.z).toFixed(2)); }
  if (id === 'dust2') { const sx = cx + M2.t[0][0], sz = cz + M2.t[0][1], it = { x: sx, z: sz, y: M2.nav.floorAt(M2.t[0][0], M2.t[0][1]), yaw: 0 };
    ok('Dust II: a bomb on the T spawn\'s floor is reachable; one 40 units under the map is not', bombReachable(segmentClear, boxes, M2, cx, cz, it) && !bombReachable(segmentClear, boxes, M2, cx, cz, { ...it, y: 0, x: cx - W / 2 + 1 })); } }
if (IDS.length) ok(`CS2 maps: a second Terrorist walking at a dropped bomb gets it (${IDS.length} maps, ${drops} drops; before b13 ≈ 4 % could not be taken by anyone)`, drops >= 12 * IDS.length && taken >= drops * .97, taken + '/' + drops + (missed.length ? ' · missed ' + missed.slice(0, 4).join(' | ') : ''));
console.log((fail ? 'FAIL' : 'PASS') + ': gd-bomb-drop · ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
