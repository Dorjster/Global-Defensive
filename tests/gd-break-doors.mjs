// 1.9.4 breakable doors (dist/gd-doors.js, arena-maps.js, arena-logic.js; the owner: "Doors can be destroyed with much
// amount of shooting exactly as CS2, with that hole we can shoot through … Nuke doors are breakable with guns"), and the
// doors' tints ("cache blue door looks white"). Part one, always (no Valve data, no map files): the rules on made-up
// doors — CS2's health and multipliers, the stages, the last stage bullets cannot hurt, the holes as boxes for shots
// only (a body never fits), the host's damage → stages → broken → passable, the round's reset, and the state a LAN guest
// or a late joiner gets drawing the same. Part two, with the converted map files (tests/lib/maps-dir.mjs; skipped
// loudly without them): Nuke's four doors break, Cache's never; a shot through Nuke's door's hole at its last stage
// passes, a shot beside it stops; and every door's tint is CS2's.
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
const REPO = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');
const D = await import(REPO + '/dist/gd-doors.js'), AM = await import(REPO + '/dist/arena-maps.js');
let n = 0; const ok = (name, c, d = '') => { n++; assert(c, name + (d ? ' · ' + d : '')); };

// ── The rules (gd-doors.js) ──
const nuke = D.doorBreakOf('models/props/de_nuke/hr_nuke/metal_door_001/metal_door_001_br.vmdl');
ok('Nuke\'s, Overpass\'s and Inferno\'s door models break; Cache\'s does not', !!nuke && !!D.doorBreakOf('metal_door_112') && !!D.doorBreakOf('break_wooden_door_01') && !D.doorBreakOf('models/de_cache_s2/doors/ch2_door_001.vmdl'));
ok('a door\'s health is Door.Standard\'s 1000', D.DOOR_HEALTH === 1000);
ok('stages: whole above 80 %, then damage1 … damage4 at 80 / 60 / 40 / 20 %', [1000, 801, 800, 601, 600, 401, 400, 201, 200, 1].map(D.doorStage).join() === '0,0,1,1,2,2,3,3,4,4');
ok('a bullet × 1.0 (Door.Standard), an HE × 1.5, a knife (DMG_SLASH) × 1', D.doorDamage(nuke, 1000, 36) === 36 && D.doorDamage(nuke, 1000, 100, 'blast') === 150 && D.doorDamage(nuke, 1000, 40, 'slash') === 40);
ok('the last stage (damage4\'s dmg.bullets 0): bullets do nothing; an HE and a knife still do', D.doorDamage(nuke, 150, 36) === 0 && D.doorDamage(nuke, 150, 40, 'slash') === 40 && D.doorDamage(nuke, 150, 60, 'blast') === 90);
ok('every breakable door\'s data has the whole door and four damage models, the last bullet-proof', ['metal_door_001_br', 'metal_door_112', 'break_wooden_door_01'].every(k => { const d = D.doorBreakOf(k); return d.stages.length === 5 && d.bullets[4] === 0 && d.bullets.slice(0, 4).every(v => v < 0); }));
// The rectangles cover exactly the solid cells, at every stage.
for (const k of ['metal_door_001_br', 'metal_door_112', 'break_wooden_door_01']) { const d = D.doorBreakOf(k);
  for (let s = 0; s < 5; s++) { const R = D.doorRects(d, s), C = d.cell; let bad = 0;
    d.stages[s].forEach((row, r) => { for (let c = 0; c < row.length; c++) { const u = Math.min((c + .5) * C, d.w - .5), v = Math.min((r + .5) * C, d.h - .5), inR = R.filter(q => u > q[0] && u < q[1] && v > q[2] && v < q[3]).length; if ((row[c] === '#') !== (inR === 1)) bad++; } });
    ok(k + ' stage ' + s + ': its rectangles are its solid cells, once each', bad === 0, bad + ' cells wrong'); } }
ok('Nuke\'s door: whole at 0 and 1, a hole from damage2 on, the biggest at damage4', D.doorRects(nuke, 0).length === 1 && D.doorShapes(nuke).join() === '0,0,1,2,3' && nuke.stages[4].join('').split('').filter(c => c === '.').length > nuke.stages[3].join('').split('').filter(c => c === '.').length);
// The biggest hole: no player fits through it (CS2's hull 32 wide, 54 tall crouched), as the stage's collision says.
{ const rows = nuke.stages[4], C = nuke.cell; let fits = false; for (let r = 0; r + 54 / C <= rows.length && !fits; r++) for (let c = 0; c + 32 / C <= rows[0].length && !fits; c++) { let all = true; for (let y = r; y < r + Math.ceil(54 / C) && all; y++) for (let x = c; x < c + Math.ceil(32 / C); x++) if (rows[y][x] !== '.') { all = false; break; } if (all) fits = true; }
  ok('Nuke\'s door at damage4: its hole is too small for a body (32 × 54 never fits)', !fits); }

// ── A made-up map with one breakable door (game units, map-relative; arena-maps.js mapBoxes) ──
const U = 2.54 / 16.5, W = 60 * U, H = 110 * U, T = 2 * U;   // (Nuke's leaf: 60 × 110 × 2 HU, standing along z from its hinge at the origin)
const door = { e: 0, kind: 'rotdoor', model: 'metal_door_001_br', breaks: true, box: [-T / 2, T / 2, 0, W, 0, H], hinge: [0, 0, 0], angle: 89 * Math.PI / 180, open: {} };
for (const sg of [1, -1]) { const t = sg * door.angle, c = Math.cos(t), s = Math.sin(t), xs = [], zs = []; for (const x of [door.box[0], door.box[1]]) for (const z of [door.box[2], door.box[3]]) { xs.push(x * c + z * s); zs.push(-x * s + z * c); } door.open[sg > 0 ? '+' : '-'] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs), 0, H]; }
const map = { id: 'bdtest', size: [200, 200], solids: [], bulletSolids: [], movers: [door] };
const boxes = AM.mapBoxes(map, 0, 0);
ok('the door\'s whole boxes stop players (in the players\' boxes), not shots', boxes.bodyMovers.length === 3 && boxes.bodyMovers.every(b => b.body) && !boxes.bullets.some(b => b.body));
ok('what shots meet is in pieces, by stage, only in the shots\' boxes', boxes.movers.length > 3 && boxes.movers.every(b => b.stg && b.base) && !boxes.some?.(b => b.stg));
// As built, before any map state (what grenades' lineups, the practice tools and a guest before its first frame read):
// the door stands shut and whole, as a new round has it. Before the fix every piece started off, so a grenade flew
// through the shut door (Nuke's Squeaky smoke from Heaven landed 96 HU from CS2's spot).
ok('as built: the whole door\'s shut parts stand, nothing of its other stages or swung sides', boxes.movers.some(b => !b.off) && boxes.movers.every(b => b.off === !(b.base === 'shut' && b.stg.includes(0))));
ok('as built: a shot (and a grenade: the same movers) meets the shut door', (() => { const P = new AM.BulletPath(); AM.bulletPath(boxes, -40 * U, 30 * U, 28 * U, 1, 0, 0, 80 * U, 0, P); return P.stop < Infinity || P.crossed.some(c => c.b?.mover === 0); })());
const st = { doors: {}, broken: {}, hp: {} };
const shot = (hp, u, v, open = null) => { st.hp[0] = hp; if (open) st.doors[0] = { open: 1, side: 1, at: 0 }; else delete st.doors[0]; AM.applyMapState(boxes, st); const P = new AM.BulletPath();
  // (a shot across the leaf's plane at (u, v) Hammer units from its hinge and foot — or across the swung-open leaf)
  if (!open) { AM.bulletPath(boxes, -40 * U, v * U, u * U, 1, 0, 0, 80 * U, 0, P); } else { const t = door.angle, x = u * U * Math.sin(t), z = u * U * Math.cos(t); AM.bulletPath(boxes, x - 40 * U * Math.cos(t), v * U, z + 40 * U * Math.sin(t), Math.cos(t), 0, -Math.sin(t), 80 * U, 0, P); }
  return P.stop < Infinity || P.crossed.some(c => c.b?.mover === 0); };
// Nuke's damage4 hole low down (u ≈ 24…36, v ≈ 16…44: its lower part, solid at damage3) — a cell solid at every stage: u 4, v 100.
const holeU = 28, holeV = 30; ok('the test spot is a hole at damage4 and solid at damage3', nuke.stages[4][Math.floor(holeV / 4)][Math.floor(holeU / 4)] === '.' && nuke.stages[3][Math.floor(holeV / 4)][Math.floor(holeU / 4)] === '#');
ok('a whole door stops the shot', shot(undefined, holeU, holeV));
ok('at damage3 the spot still stops it', shot(450, holeU, holeV));
ok('at damage4 the shot goes through the hole', !shot(150, holeU, holeV));
ok('at damage4 a shot beside the hole stops (the leaf\'s rim)', shot(150, 4, 100));
ok('at damage4, swung open, the hole is still a hole (its parts turn with the leaf)', !shot(150, holeU, holeV, true) && shot(150, 4, 100, true));
st.hp[0] = 150; delete st.doors[0]; AM.applyMapState(boxes, st);
ok('at damage4 the body box still stops players (no body fits the hole)', boxes.bodyMovers.some(b => !b.off && b.base === 'shut' || (!b.off && b.role === 'shut')));
st.broken[0] = 1; AM.applyMapState(boxes, st); ok('broken: nothing of it stands for shots or bodies', boxes.movers.every(b => b.off) && boxes.bodyMovers.every(b => b.off));
ok('broken: a shot through where it stood passes', (() => { const P = new AM.BulletPath(); AM.bulletPath(boxes, -40 * U, 100 * U, 4 * U, 1, 0, 0, 80 * U, 0, P); return P.stop === Infinity && !P.crossed.length; })());

// The knife at damage4 (weapons.js knifeHull): its line through the hole meets nothing; CS's knife then sweeps its hull
// (±16 HU) along the same reach and meets the rim — the swing that finishes the door (in play it failed: 40 swings at the
// hole, the door untouched). The hull never reaches a door out of reach.
{ const { knifeHull } = await import(REPO + '/dist/weapons.js'), { KNIFE } = await import(REPO + '/dist/weapons-data.js');
  st.hp[0] = 150; st.broken[0] = 0; delete st.doors[0]; AM.applyMapState(boxes, st);
  const eye = { x: -16 * U, y: holeV * U, z: holeU * U }, dir = { x: 1, y: 0, z: 0 }, P = new AM.BulletPath(); AM.bulletPath(boxes, eye.x, eye.y, eye.z, 1, 0, 0, KNIFE.heavy.range, 0, P);
  ok('damage4: the knife\'s line at the hole meets nothing of the door', P.stop === Infinity && !P.crossed.some(c => c.b?.mover === 0));
  const hb = knifeHull(boxes, eye, dir, KNIFE.heavy.range); ok('damage4: its hull meets the door\'s rim (a part of the door, in reach)', hb?.mover === 0 && !!hb.stg);
  ok('the hull: a door beyond the reach is not met', knifeHull(boxes, { ...eye, x: -60 * U }, dir, KNIFE.heavy.range) === null);
  st.hp[0] = undefined; AM.applyMapState(boxes, st); }

// ── The host (arena-logic.js): damage → stages → broken, the round's reset, the state on the wire ──
{ const AL = await import(REPO + '/dist/arena-logic.js'), AD = await import(REPO + '/dist/arena-defuse.js');
  AM.ARENA_MAPS.bdtest = { ...map, id: 'bdtest' }; const game = { mode: 'arena', arena: { map: 'bdtest', kind: 'defuse', bots: [] }, combat: {} };
  const S = AL.mapStateOf(game); let v0 = S.v;
  // An AK's 36 a shot (CS2's damage, no range lost): 6 shots take it to 784 — damage1.
  for (let i = 0; i < 6; i++) AL.hurtDoor(game, 0, 36, 'bullet'); ok('six AK shots: 784 left, damage1 (its shape bumps the map state\'s version)', S.hp[0] === 784 && D.doorStage(S.hp[0]) === 1 && S.v > v0, JSON.stringify(S));
  let shots = 6; while (D.doorStage(S.hp[0]) < 4 && shots < 200) { AL.hurtDoor(game, 0, 36, 'bullet'); shots++; }
  ok('an AK takes it to its last stage in 23 shots (800 of its 1000)', shots === 23 && D.doorStage(S.hp[0]) === 4, shots + ' shots, ' + S.hp[0] + ' left');
  const left = S.hp[0]; for (let i = 0; i < 30; i++) AL.hurtDoor(game, 0, 36, 'bullet'); ok('bullets do nothing more at the last stage; it never breaks from them', S.hp[0] === left && !S.broken[0]);
  AL.hurtDoor(game, 0, 65, 'slash'); ok('a knife stab still hurts it', S.hp[0] === left - 65);
  while (!S.broken[0]) AL.hurtDoor(game, 0, 40, 'slash'); ok('knifed to 0: broken (the doorway open), its hp 0', S.broken[0] === 1 && S.hp[0] === 0);
  ok('a broken door takes no more damage', AL.hurtDoor(game, 0, 100, 'blast') === false);
  // The 'break' action a player's shot sends (lab.js): the host counts it; a knife from across the map is refused.
  AD.startDefuse(game, Date.now(), []); for (let i = 0; i < 25; i++) AL.hurtDoor(game, 0, 36, 'bullet'); AL.hurtDoor(game, 0, 500, 'slash'); ok('in the match: shot and knifed, it is broken', AL.mapStateOf(game).broken[0] === 1);
  AD.newRound(game, [], Date.now()); const S2 = AL.mapStateOf(game); ok('a new round: the door is whole again (no health kept, not broken)', !S2.broken[0] && S2.hp[0] === undefined, JSON.stringify(S2));
  // A late joiner / LAN guest: gets the map state (the combat frame carries it as is) and draws the same stage.
  for (let i = 0; i < 20; i++) AL.hurtDoor(game, 0, 36, 'bullet'); const wire = JSON.parse(JSON.stringify(game.combat.mapState)), gb = AM.mapBoxes({ ...map, id: 'bdtest-guest' }, 0, 0);
  AM.applyMapState(gb, wire); const on = b => b.filter(q => !q.off).map(q => q.role).sort().join(); AM.applyMapState(boxes, game.combat.mapState);
  ok('a guest given the frame\'s map state stands the same parts as the host (stage ' + D.doorStage(wire.hp[0]) + ')', on(gb.movers) === on(boxes.movers) && on(gb.bodyMovers) === on(boxes.bodyMovers) && D.doorStage(wire.hp[0]) === 3);
  // An HE beside it: × 1.5, by distance as any breakable (blastMovers through arena-logic's grenade blast).
  const hp0 = AL.mapStateOf(game).hp[0]; AL.hurtDoor(game, 0, 99, 'blast'); ok('an HE\'s 99 takes 148.5 (× 1.5)', Math.abs(AL.mapStateOf(game).hp[0] - (hp0 - 148.5)) < .01);
  // A shotgun's blast is several hits (CS2: each pellet its own damage event): at damage3 with 220 left, a MAG-7's eight
  // pellets of 30 — the first takes it to damage4 (190), the other seven do nothing. Before, the blast came as one 240
  // and broke the door on bullets alone.
  AD.newRound(game, [], Date.now()); AL.mapStateOf(game).hp[0] = 220; AL.hurtDoorHits(game, 0, Array(8).fill(30), 'bullet');
  ok('a MAG-7 blast at damage3 (220 left): pellet by pellet it stops at damage4 (190), never broken by bullets', AL.mapStateOf(game).hp[0] === 190 && !AL.mapStateOf(game).broken[0], JSON.stringify(AL.mapStateOf(game)));
  // The 'break' action as a player sends it: the host takes no more than the gun in their hands can do, never from the dead.
  { AD.newRound(game, [], Date.now()); const t0 = Date.now() + 1e6, S3 = () => AL.mapStateOf(game);
    game.arena.loadout ??= {}; game.arena.loadout.ann = { primary: 'mag7', secondary: 'pistol', nades: [] }; const { ARENA } = await import(REPO + '/dist/facility-layout.js'), ann = w => [{ name: 'Ann', pose: { x: ARENA.cx - 2, z: ARENA.cz + 3, weapon: w } }];   // (beside the door: in a knife's reach)
    const act = (a, w = 'mag7', now = t0) => { try { return AL.arenaApply(game, { type: 'break', id: 0, ...a }, 'Ann', ann(w), now); } catch (e) { return 'ERR ' + e.message; } };
    S3().hp[0] = 220; act({ dmg: 240, hits: Array(8).fill(30) }); ok('a player\'s MAG-7 blast at damage3: per pellet, 190 left, not broken', S3().hp[0] === 190 && !S3().broken[0], JSON.stringify(S3()));
    S3().hp[0] = 1000; act({ dmg: 99999 }); ok('a forged 99999 bullet: no more than one pellet of the gun held (MAG-7: 30)', S3().hp[0] === 970, String(S3().hp[0]));
    S3().hp[0] = 1000; act({ dmg: 99999, hits: Array(40).fill(99999) }); ok('a forged blast of 40 pellets: at most the MAG-7\'s 8 of 30', S3().hp[0] === 760, String(S3().hp[0]));
    S3().hp[0] = 1000; act({ dmg: 99999, hits: [99999] }, 'pistol'); ok('with the Glock in hand: at most its 30 a shot', S3().hp[0] === 970, String(S3().hp[0]));
    S3().hp[0] = 1000; ok('a gun they do not own: refused', /Not with that/.test(act({ dmg: 100 }, 'awp')) && S3().hp[0] === 1000);
    S3().hp[0] = 1000; act({ dmg: 99999, kind: 'slash' }, 'knife'); ok('a forged knife hit: at most the heavy stab\'s 65', S3().hp[0] === 935, String(S3().hp[0]));
    game.combat.down = { ann: { until: t0 + 5000 } }; S3().hp[0] = 1000; ok('a dead player\'s shot is refused', /dead/.test(act({ dmg: 30 })) && S3().hp[0] === 1000); delete game.combat.down;
    // no faster than the gun fires: a burst (a stalled link's queued shots) counts, a flood beyond it does not
    S3().hp[0] = 1000; let took = 0; for (let i = 0; i < 40; i++) if (!/^ERR/.test(act({ dmg: 1, hits: [1] }, 'pistol', t0 + 10))) took++;
    ok('a flood of 40 Glock actions at once: only a burst of them counts (the rest refused)', took > 0 && took <= 12, took + ' taken');
    const before = S3().hp[0]; act({ dmg: 1, hits: [1] }, 'pistol', t0 + 10 + 2000); ok('…and a shot after the gun\'s cycle counts again', S3().hp[0] === before - 1);
    AD.newRound(game, [], Date.now()); }
  delete AM.ARENA_MAPS.bdtest; }

// ── The doors' tints (gd-doors.js doorTint) ──
ok('Cache\'s door is CS2\'s blue (101 161 191) — from the table for an older file', JSON.stringify(D.doorTint('cache', { cs2: 'models/de_cache_s2/doors/ch2_door_001.vmdl', origin: '204 2046 1688' })) === '[101,161,191]');
ok('a file\'s own rendercolor wins', JSON.stringify(D.doorTint('cache', { cs2: 'x/ch2_door_001.vmdl', origin: '204 2046 1688', rendercolor: '10 20 30' })) === '[10,20,30]');
ok('Nuke\'s doors are orange (223 149 32; the lower one 255 153 0), Inferno\'s red-brown, Overpass\'s green', JSON.stringify(D.doorTint('nuke', { cs2: 'metal_door_001_br', origin: '305.192474 -1350.382202 -767.98999' })) === '[255,153,0]' && JSON.stringify(D.doorTint('inferno', { cs2: 'break_wooden_door_01', origin: '287.857727 -321.250153 96.0' })) === '[161,74,74]' && JSON.stringify(D.doorTint('overpass', { cs2: 'metal_door_112', origin: '-1748 -889 100' })) === '[117,134,93]');
ok('another model at that spot, or a door elsewhere: no tint', D.doorTint('cache', { cs2: 'x/other.vmdl', origin: '204 2046 1688' }) === null && D.doorTint('cache', { cs2: 'ch2_door_001', origin: '0 0 0' }) === null);

// ── A door the look baked no light for (gd-door-look.js lightUnbaked: Cache's) ──
// Its vertex light is a flat 1.0 (drawn at full light in a dim hall: white). It takes the light round it: a light-mapped
// wall (its own vertex colours all 0 — not light) read in its light map, a vertex-lit trim at its corners. Before the
// fix the wall's zero vertex colours were taken as light and the door drew black (in play: Cache's door, light 0 0 0).
{ const THREE = await import(REPO + '/dist/three.module.js'), LK = await import(REPO + '/dist/gd-door-look.js');
  const quad = (x0, x1, y0, y1, z, nz, rgba, uv1 = null) => { const g = new THREE.BufferGeometry(), P = [x0, y0, z, x1, y0, z, x1, y1, z, x0, y1, z];
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, nz, 0, 0, nz, 0, 0, nz, 0, 0, nz], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('color', new THREE.Float32BufferAttribute([...rgba, ...rgba, ...rgba, ...rgba], 4)); if (uv1) g.setAttribute('uv1', new THREE.Float32BufferAttribute(uv1, 2)); return g; };
  const doorG = new THREE.Group(), leaf = new THREE.Mesh(quad(0, .9, 0, 2, 0, 1, [1, 1, 1, 1]), new THREE.MeshBasicMaterial({ vertexColors: true })); doorG.add(leaf);
  const lmImg = { width: 4, height: 4, tag: 'lm' }, wall = new THREE.Mesh(quad(-.5, 1.4, -.1, 2.4, -.02, 1, [0, 0, 0, 1], [.6, .6, .6, .6, .6, .6, .6, .6]), new THREE.MeshBasicMaterial({ lightMap: new THREE.Texture(), vertexColors: true }));
  const back = new THREE.Mesh(quad(-.5, 1.4, -.1, 2.4, .05, -1, [.02, .03, .04, 0]), new THREE.MeshBasicMaterial({ vertexColors: true }));   // (vertex-lit, facing the other way)
  const far = new THREE.Mesh(quad(5, 6, 0, 2, 0, 1, [.9, .9, .9, 1]), new THREE.MeshBasicMaterial({ vertexColors: true }));   // (out of reach)
  let asked = null; const read = async (img, uvs, n) => { asked ??= { img, n, u: uvs[0], v: uvs[1] }; const px = new Uint8Array(n * 4); for (let j = 0; j < n; j++) px.set(img === lmImg ? [128, 64, 32, 255] : [51, 0, 0, 0], j * 4); return px; };
  const lit = await LK.lightUnbaked(doorG, [wall, back, far], { lm: lmImg, mask: { width: 4, height: 4 }, read });
  const C = leaf.geometry.attributes.color, at = (i, c) => C.getComponent(i, c), want = [(128 / 255) ** 2.2, (64 / 255) ** 2.2, (32 / 255) ** 2.2, .2];
  ok('a door with no baked light takes the light-mapped wall\'s light (its light map, not its zero vertex colours)', lit === 4 && asked?.img === lmImg && Math.abs(asked.u - .6) < 1e-6 && [0, 1, 2, 3].every(i => want.every((w, c) => Math.abs(at(i, c) - w) < 1e-3)), JSON.stringify([0, 1, 2, 3].map(c => +at(0, c).toFixed(3))));
  ok('…not black, not the flat 1.0', at(0, 0) > .05 && at(0, 0) < .999);
  // its back face (facing −z) takes the vertex-lit surface facing that way
  const doorB = new THREE.Group(), leafB = new THREE.Mesh(quad(0, .9, 0, 2, 0, -1, [1, 1, 1, 1]), new THREE.MeshBasicMaterial({ vertexColors: true })); doorB.add(leafB);
  await LK.lightUnbaked(doorB, [wall, back, far], { lm: lmImg, read }); ok('the side facing the other way takes the vertex-lit surface facing that way', Math.abs(leafB.geometry.attributes.color.getX(0) - .02) < 1e-6);
  // a door with its own baked light is left as it is; nothing round it to light it: it keeps its own
  const doorC = new THREE.Group(), leafC = new THREE.Mesh(quad(0, .9, 0, 2, 0, 1, [.3, .3, .3, 1]), new THREE.MeshBasicMaterial({ vertexColors: true })); doorC.add(leafC);
  ok('a door with baked light of its own is left as it is', await LK.lightUnbaked(doorC, [wall], { lm: lmImg, read }) === 0 && Math.abs(leafC.geometry.attributes.color.getX(0) - .3) < 1e-6);
  const doorD = new THREE.Group(), leafD = new THREE.Mesh(quad(0, .9, 0, 2, 0, 1, [1, 1, 1, 1]), new THREE.MeshBasicMaterial({ vertexColors: true })); doorD.add(leafD);
  ok('nothing in reach: the door keeps its own', await LK.lightUnbaked(doorD, [far], { lm: lmImg, read }) === 0 && leafD.geometry.attributes.color.getX(0) === 1); }

// ── A damage model's light (gd-door-look.js lightFrom): Overpass's door is sunlit outside, dark inside, its leaf ~2 HU
// thick, its light (the sun's reach in alpha) spread over a few big triangles. A damage model's corner takes the whole
// door's light at the nearest point of its surface facing its way, interpolated across that triangle. Before: the
// nearest corner by position (a sunny-face corner near the dark face went dark: screen 56 → 32 at damage1), then the
// nearest facing corner (the sun's soft spread cut into patches: a dark wedge, 80 → 42).
{ const THREE = await import(REPO + '/dist/three.module.js'), LK = await import(REPO + '/dist/gd-door-look.js');
  const t = .15, top = [.8, .7, .5, 1], low = [.2, .2, .2, 0], dark = [.04, .05, .04, 0];
  // the whole door: the sunny face (z = +t/2, sun on its top edge, none at its foot) and the dark face (z = −t/2), two triangles each
  const V = [[0, 0, t / 2], [.9, 0, t / 2], [.9, 2, t / 2], [0, 2, t / 2], [0, 0, -t / 2], [.9, 0, -t / 2], [.9, 2, -t / 2], [0, 2, -t / 2]], L = [low, low, top, top, dark, dark, dark, dark];
  const whole = new THREE.BufferGeometry(); whole.setAttribute('position', new THREE.Float32BufferAttribute(V.flat(), 3)); whole.setAttribute('normal', new THREE.Float32BufferAttribute(V.flatMap((p, i) => [0, 0, i < 4 ? 1 : -1]), 3));
  whole.setAttribute('color', new THREE.Float32BufferAttribute(L.flat(), 4)); whole.setIndex([0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6]);
  // a damage model's corners: on the sunny face half way up (by a hole: nearer the dark face's plane than any sunny
  // corner), its twin on the dark face, and one on a hole's rim (facing along the leaf)
  const st = new THREE.BufferGeometry(); st.setAttribute('position', new THREE.Float32BufferAttribute([.45, 1, t / 2, .45, 1, -t / 2, .45, 1, 0], 3)); st.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, -1, 1, 0, 0], 3));
  LK.lightFrom(st, whole); const C = st.attributes.color, mid = top.map((v, c) => (v + low[c]) / 2);
  ok('a damage model\'s corner half way up the sunny face takes the sunny face\'s light there (between its foot and top: rgb and the sun\'s reach)', [0, 1, 2, 3].every(c => Math.abs(C.getComponent(0, c) - mid[c]) < 1e-5), [0, 1, 2, 3].map(c => C.getComponent(0, c).toFixed(3)).join());
  ok('…its twin on the dark face takes the dark face\'s', Math.abs(C.getX(1) - .04) < 1e-6 && C.getW(1) === 0);
  ok('a hole\'s rim (no triangle faces its way) takes the nearest triangle\'s light', C.getW(2) >= 0 && C.getX(2) > 0); }

// ── The map files ──
const { mapFile, skipLoud } = await import(REPO + '/tests/lib/maps-dir.mjs'), file = id => mapFile(id)?.buf || null;
if (!file('nuke')) { skipLoud('gd-break-doors: map files (Nuke\'s doors, Cache\'s, the tints)'); console.log(`PASS: gd-break-doors · ${n} checks (map files absent: their part skipped)`); process.exit(0); }
{ AM.useMapFile('nuke', file('nuke')); const M = AM.ARENA_MAPS.nuke, B = AM.mapBoxes(M, 0, 0), doors = M.movers.map((m, id) => ({ m, id })).filter(q => q.m.kind === 'rotdoor');
  ok('nuke: all four doors break (metal_door_001_br), tinted as CS2', doors.length === 4 && doors.every(q => q.m.breaks && q.m.model === 'metal_door_001_br' && q.m.tint), JSON.stringify(doors.map(q => [q.m.model, q.m.tint])));
  // A shot straight through each door's middle at damage4's hole, and one through its rim; whole, then at damage4.
  const st = { doors: {}, broken: {}, hp: {} }, P = new AM.BulletPath(); let through = 0, rim = 0, whole = 0;
  for (const { m, id } of doors) { const b = m.box, thinX = b[1] - b[0] < b[3] - b[2], a0 = thinX ? b[2] : b[0], a1 = thinX ? b[3] : b[1], hc = thinX ? m.hinge[2] : m.hinge[0], from = Math.abs(hc - a0) < Math.abs(hc - a1) ? a0 : a1, sg = from === a0 ? 1 : -1, len = a1 - a0;
    const at = (u, v, hp) => { st.hp = { [id]: hp }; AM.applyMapState(B, st); const p = from + sg * len * u / nuke.w, y = b[4] + (b[5] - b[4]) * v / nuke.h, mid = thinX ? (b[0] + b[1]) / 2 : (b[2] + b[3]) / 2;
      const o = thinX ? [mid - 30 * U, y, p] : [p, y, mid - 30 * U], d = thinX ? [1, 0, 0] : [0, 0, 1]; AM.bulletPath(B, o[0], o[1], o[2], d[0], d[1], d[2], 60 * U, 0, P); return P.crossed.some(c => c.b?.mover === id) || P.stopBox?.mover === id; };
    if (at(holeU, holeV)) whole++; if (!at(holeU, holeV, 150)) through++; if (at(4, 100, 150)) rim++; }
  ok('nuke: each whole door stops a shot at its middle', whole === 4, whole + '/4');
  ok('nuke: at damage4 a shot through each door\'s hole meets nothing of the door', through === 4, through + '/4');
  ok('nuke: at damage4 the rim still stops it', rim === 4, rim + '/4'); }
if (file('cache')) { AM.useMapFile('cache', file('cache')); const M = AM.ARENA_MAPS.cache, d = M.movers.find(m => m.kind === 'rotdoor');
  ok('cache: its door never breaks (CS2 sends it SetUnbreakable; its model has no damage models) and is CS2\'s blue', d && !d.breaks && !D.doorBreakOf(d) && JSON.stringify(d.tint) === '[101,161,191]', JSON.stringify(d && [d.model, d.tint])); }
for (const [id, model, rgb] of [['inferno', 'break_wooden_door_01', '[161,74,74]'], ['overpass', 'metal_door_112', '[117,134,93]']]) if (file(id)) { AM.useMapFile(id, file(id)); const d = AM.ARENA_MAPS[id].movers.find(m => m.kind === 'rotdoor' && m.model === model);
  ok(id + ': its door (' + model + ') breaks and is tinted ' + rgb, d && d.breaks && JSON.stringify(d.tint) === rgb, JSON.stringify(d && [d.model, d.tint])); }
console.log(`PASS: gd-break-doors · ${n} checks`);
