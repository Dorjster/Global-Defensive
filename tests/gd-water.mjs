// b13 water (the owner: "make all maps' water exact as CS2. walking effect, weapon drop on water should be different, as
// exact CS2. but don't make it resource eater"): CS2's func_water volumes (dist/cs-maps/cs2-water.js), the queries
// (dist/gd-water.js), Source's water levels, no fall damage into water (client and host), swimming waist deep, a dropped
// item sinking to the bed (gd-drop-body.js), a grenade halving its fall into water (arena-nades.js), CS2's water sound
// events (gd-sounds.js) and, on the user's converted maps when present, the water where CS2 has it.
import WATER from '../dist/cs-maps/cs2-water.js';
import { waterOf, waterTop, waterLevel, waterDepth, waterCross, surfaceOver, HU, SWIM, SINK } from '../dist/gd-water.js';
import { createMoveState, moveStep, fallCheck, TICK, MOVE } from '../dist/arena-move.js';
import { bodyDef, bodyStart, simDrop, wetWorld } from '../dist/gd-drop-body.js';
import { stepNade, NADE_DT } from '../dist/arena-nades.js';
import { EVENTS } from '../dist/gd-sounds.js';
import { REF } from '../dist/gd-sounds-ref.js';
import { readFileSync } from 'node:fs';
let ok = 0, n = 0; const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + d : '')); };
// 1. The data: CS2's volumes where CS2 has water, none elsewhere.
check('CS2 water on Ancient, Anubis, Inferno, Nuke only', ['ancient', 'anubis', 'inferno', 'nuke'].every(k => WATER[k]?.length) && ['dust2', 'mirage', 'cache', 'overpass'].every(k => !WATER[k]), Object.keys(WATER).join(','));
check('every box well formed (min < max, bottom < top)', Object.values(WATER).flat().every(b => b.length === 6 && b[0] < b[3] && b[1] < b[4] && b[2] < b[5]));
const tops = id => new Set(WATER[id].map(b => b[5]));
check('surfaces as CS2: Ancient -152 (+ its upper pool -122.5), Anubis canal -165/-166 and pools -77 / -104.5, Inferno fountain 186.5',
  tops('ancient').has(-152) && tops('ancient').has(-122.5) && tops('anubis').has(-166) && tops('anubis').has(-165) && tops('anubis').has(-77) && tops('anubis').has(-104.5) && tops('inferno').has(186.5));
// 3. The movement on a synthetic pool: a floor at y 0, water 30 HU deep (feet) and a deep one 80 HU (swim).
const pool = (depth) => { const top = depth * HU; return { b: Float32Array.of(-50, 50, -50, 50, -10, top), n: 1, x0: -50, z0: -50, x1: 50, z1: 50, cols: 1, rows: 1, lists: [Int32Array.of(0)], top }; };
// (gd-water's own layout: a fake made with one box over the whole grid — cells 8 units: 13 × 13)
const fakeWater = depth => { const W0 = pool(depth); W0.cols = W0.rows = 13; W0.lists = Array.from({ length: 169 }, () => Int32Array.of(0)); return W0; };
// 2. The frame: a map entry with its Hammer frame (as bsp-map.js makes it) and the arena's middle.
const H = { x0: -3072, y1: 3296, W: 874.3757575757576, D: 1132.9939393939394, zLow: -178, U: 2.54 / 16.5 }, M = { id: 'ancient', hammer: H }, cx = 0, cz = -820, W = waterOf(M, cx, cz);
const toGame = (x, y, z) => [cx + (x - H.x0) * H.U - H.W / 2, (z - H.zLow) * H.U, cz + (H.y1 - y) * H.U - H.D / 2];
check('waterOf: built and cached', !!W && waterOf(M, cx, cz) === W && W.n === WATER.ancient.length);
{ const b = WATER.ancient.find(q => q[5] === -152 && q[3] - q[0] >= 32 && q[4] - q[1] >= 32), [x, y, z] = toGame((b[0] + b[3]) / 2, (b[1] + b[4]) / 2, b[5] - 4), t = waterTop(W, x, y, z);
  check('a point 4 HU under Ancient\'s surface is in the water, its surface -152 HU', Math.abs(t - (-152 - H.zLow) * H.U) < 1e-3, t.toFixed(3));
  const [, y2] = toGame(0, 0, b[5] + 2); check('2 HU over it is dry', Number.isNaN(waterTop(W, x, y2, z)));
  // levels (SDK CheckWater): feet + 1 HU, the body's middle (36 standing), the eyes (64)
  const top = (b[5] - H.zLow) * H.U; { const D = fakeWater(200), T = D.top; check('levels: feet / waist / eyes / dry by the depth over the feet (SDK CheckWater)',
    waterLevel(D, 0, T - 10 * HU, 0) === 1 && waterLevel(D, 0, T - 40 * HU, 0) === 2 && waterLevel(D, 0, T - 70 * HU, 0) === 3 && waterLevel(D, 0, T + .5 * HU, 0) === 0,
    [10, 40, 70, -.5].map(d => waterLevel(D, 0, T - d * HU, 0)).join(',')); }
  check('Ancient: feet 20 HU deep → level 1', waterLevel(W, x, top - 20 * HU, z) === 1);
  check('waterDepth: 18 HU deep → 18 HU', Math.abs(waterDepth(W, x, top - 18 * HU, z) / HU - 18) < .01);
  // a bullet from 100 HU over the water to 20 HU under it meets the surface there; one going up never does
  const o = [0, 0, 0], tt = waterCross(W, x - 3, top + 100 * HU, z, x + 3, top - 20 * HU, z, o);
  check('waterCross: a shot down into it meets the surface (5/6 of the way)', Math.abs(tt - 100 / 120) < 1e-6 && Math.abs(o[1] - top) < 1e-6 && Math.abs(o[0] - x) < 3);
  check('waterCross: going up, none', waterCross(W, x, top - 10 * HU, z, x, top + 50 * HU, z) === -1);
  check('surfaceOver from the bed', Math.abs(surfaceOver(W, x, top - 20 * HU, z) - top) < 1e-6); }
const floor = [{ minX: -60, maxX: 60, minZ: -60, maxZ: 60, y0: -20, y1: 0 }];
{ const s = createMoveState(0); s.x = s.z = 0; s.y = 80 * HU * 2; s.onGround = false; s.vy = 0; const world = { boxes: floor, bounds: null, ladders: [], water: fakeWater(24) };
  for (let i = 0; i < 400 && !s.landed; i++) moveStep(s, { weapon: 'knife' }, world, TICK);
  check('a fall into 24 HU of water lands wet (s.landWet), its speed kept for the sound', s.landed && s.landWet === true && s.landSpeed > 500, s.landSpeed.toFixed(0) + ' HU/s');
  const st = {}; fallCheck(st, { n: 0, v: 0 }, 160 * HU, 0); fallCheck(st, { n: 0, v: 0 }, 0, 10);
  check('host: the same hard landing in water costs nothing, on land it hurts', fallCheck({ ...st }, { n: 1, v: 800 }, 0, 20, true) === 0 && fallCheck({ ...st }, { n: 1, v: 800 }, 0, 20, false) > 0); }
{ const s = createMoveState(0); s.x = s.z = 0; s.y = 0; const world = { boxes: floor, bounds: null, ladders: [], water: fakeWater(24) };
  for (let i = 0; i < 128; i++) moveStep(s, { weapon: 'knife', wish: [1, 0] }, world, TICK);
  check('feet deep (24 HU): level 1, CS2 walking speed (no slow-down in shallow water)', s.wl === 1 && Math.abs(Math.hypot(s.vx, s.vz) / HU - 250) < 2, (Math.hypot(s.vx, s.vz) / HU).toFixed(1)); }
{ const s = createMoveState(0); s.x = s.z = 0; s.y = 150 * HU; s.onGround = false; const world = { boxes: floor, bounds: null, ladders: [], water: fakeWater(200) };
  for (let i = 0; i < 96; i++) moveStep(s, { weapon: 'knife' }, world, TICK);
  check('deep water, no keys: swimming (level 3), sinking no faster than 60 HU/s (SDK WaterMove)', s.wl === 3 && !s.onGround && -s.vy / HU <= 60.5 && -s.vy / HU > 50, (-s.vy / HU).toFixed(1));
  for (let i = 0; i < 64; i++) moveStep(s, { weapon: 'knife', jump: true }, world, TICK);
  check('jump held: swimming up', s.vy > 0, (s.vy / HU).toFixed(1));
  for (let i = 0; i < 128; i++) moveStep(s, { weapon: 'knife', wish: [1, 0] }, world, TICK);
  const sp = Math.hypot(s.vx, s.vz) / HU; check('the wished speed × sv_water_slow_amount 0.9 in it (250 → 225 HU/s)', Math.abs(sp - 250 * SWIM.speed) < 2, sp.toFixed(1) + ' HU/s'); }
// 4. A dropped gun into water sinks to the bed slower than it falls on land, and says where it went in.
{ const def = bodyDef('ak', 'rifle'), fly = { x: 0, y: 12, z: 0, vx: 2, vy: 0, vz: 0, w: 0 };
  const dry = simDrop(wetWorld(Object.assign(floor.slice(), { water: null }), null), def, bodyStart(fly)), wet = simDrop(wetWorld(Object.assign(floor.slice(), { water: fakeWater(60) }), null), def, bodyStart(fly));
  check('dry drop: no splash', !dry.splash);
  check('into water: the splash where it went in, at the surface', Array.isArray(wet.splash) && Math.abs(wet.splash[2] - 60 * HU) < 1e-3, JSON.stringify(wet.splash));
  check('it sinks: the first touch of the bed later than on land, it lies on the bed', wet.t1 > dry.t1 + .1 && wet.low < .3 && wet.low > -.2, `t1 ${dry.t1} → ${wet.t1} s, lies at ${wet.low.toFixed(2)}`); }
// 5. A grenade into water: half its vertical speed (SDK PhysicsCheckWaterTransition), counted for the views.
{ const g = { x: 0, y: 60 * HU + .3, z: 0, vx: 1, vy: -20, vz: 0 }; const boxes = Object.assign(floor.slice(), { water: fakeWater(60) }); let before = null;
  for (let i = 0; i < 6 && !g.wet; i++) { before = g.vy; stepNade(g, boxes, null, NADE_DT); }
  check('a grenade crossing into water: g.wet, its fall halved', g.wet === 1 && g.vy > before * .5 - 1 && g.vy < before * .5 + 1, `${before.toFixed(2)} → ${g.vy.toFixed(2)}`);
  for (let i = 0; i < 20; i++) stepNade(g, boxes, null, NADE_DT); check('once, not again while it stays under', g.wet === 1); }
// 5b. The bed where the export has none (Ancient's pools): a volume's bottom stops grenades and items with no floor under.
{ const raised = fakeWater(60); raised.b[4] = 5; raised.b[5] = raised.top = 15; const noFloor = Object.assign([], { water: raised }), g = { x: 0, y: 18, z: 0, vx: 0, vy: -5, vz: 0 }; for (let i = 0; i < 400 && !g.rest; i++) stepNade(g, noFloor, null, NADE_DT);
  check('a grenade in a pool with no floor under it comes to rest on its bed (the volume\'s bottom), not out of the world', !g.void && Math.abs(g.y - (5 + .3)) < .35 && g.rest === true, `y ${g.y.toFixed(2)} rest ${g.rest}`);
  const def = bodyDef('ak', 'rifle'), R = simDrop(wetWorld(noFloor, null), def, bodyStart({ x: 0, y: 20, z: 0, vx: 1, vy: 0, vz: 0, w: 0 }));
  check('a dropped gun there lies on the bed', Math.abs(R.low - 5) < .3 && R.rest, `low ${R.low.toFixed(2)}`);
  const sheet = fakeWater(60); sheet.b[4] = sheet.b[5] - HU; const g2 = { x: 0, y: 70 * HU, z: 0, vx: 0, vy: -5, vz: 0 }; for (let i = 0; i < 400 && !g2.rest; i++) stepNade(g2, Object.assign([{ minX: -60, maxX: 60, minZ: -60, maxZ: 60, y0: -20, y1: 0 }], { water: sheet }), null, NADE_DT);
  check('a 1 HU sheet (Ancient\'s upper pool) is no bed: it falls to the real floor', g2.y < 1, g2.y.toFixed(2)); }
// 6. CS2's sound events and their reference values.
const EV = { 'step.water': 'CT_Water.StepLeft', 'step.wade': 'ct_wade.StepLeft', 'land.water': 'Land_WaterVol.StepLeft', 'water.enter': 'Water.PlayerEnter', 'water.exit': 'Water.PlayerExit', 'impact.water': 'Water.BulletImpact', 'water.splash': 'Physics.WaterSplash', 'nade.he.water': 'Water.HEGrenade.Splash', 'nade.water': 'BaseEntity.EnterWater' };
check('CS2 water events', Object.entries(EV).every(([k, v]) => EVENTS[k]?.cs === v), Object.keys(EV).filter(k => EVENTS[k]?.cs !== EV[k]).join(','));
check('their CS2 numbers in gd-sounds-ref (CT_Water.StepLeft volume 1, Land_WaterVol 0.4, HE splash delay 0.1)', REF['CT_Water.StepLeft']?.[0] === 1 && REF['Land_WaterVol.StepLeft']?.[0] === .4 && Object.values(EV).every(v => REF[v]));
// 7. The pieces are wired: footsteps' surface, the splash calls, the look.
const src = f => readFileSync(new URL('../dist/' + f, import.meta.url), 'utf8');
check('arena-scene surfaceAt: water / wade by the depth (36 HU: the body\'s middle)', /waterDepth\(waterOf\(ARENA_MAPS\[current\]/.test(src('arena-scene.js')) && /36 \* 2\.54 \/ 16\.5 \? 'wade' : 'water'/.test(src('arena-scene.js')));
check('splashes: steps, landings, in/out, shots (yours and others\'), drops, grenades, HE', /waterStep\(/.test(src('lab.js')) && /waterLand\(/.test(src('lab.js')) && /waterEnter\(/.test(src('lab.js')) && (src('lab.js').match(/waterShot\(/g) || []).length >= 2 && /waterStep\(/.test(src('multiplayer.js')) && /waterDrop\(/.test(src('arena-ui.js')) && /nadeWater\(/.test(src('arena-nades-view.js')) && /waterBlast\(/.test(src('arena-nades-view.js')));
check('the look: CS2 water shading for the untextured water (canal, coast, Ancient, nuke_water), cheaper on Low', /m = cs2WaterMaterial\(s\.name\)/.test(src('cs2-render.js')) && /uDetail > 0\.5/.test(src('cs2-render.js')) && /hr_aztec_water_shallow: \{ fog: \[\.592, \.49, \.349\]/.test(src('cs2-render.js')));
check('the room host: no fall damage into water', /waterLevel\(waterOf\(MAPS\[G\.arena\?\.map\]\)/.test(readFileSync(new URL('../lan/room.mjs', import.meta.url), 'utf8')));
// 8. The user's converted maps, when present: CS2's water over their real floors.
const { mapFile } = await import('./lib/maps-dir.mjs');
if (mapFile('ancient') && mapFile('anubis')) { const { ARENA_MAPS, useMapFile, mapBoxes } = await import('../dist/arena-maps.js'); const { groundAt } = await import('../dist/arena-move.js'); const { ARENA } = await import('../dist/facility-layout.js');
  for (const id of ['ancient', 'anubis']) { useMapFile(id, mapFile(id).buf); const Mi = ARENA_MAPS[id], Wi = waterOf(Mi, ARENA.cx, ARENA.cz), boxes = mapBoxes(Mi, ARENA.cx, ARENA.cz); let wet = 0, tot = 0, deep = 0;
    for (let i = 0; i < Wi.n; i++) { const o = i * 6, x = (Wi.b[o] + Wi.b[o + 1]) / 2, z = (Wi.b[o + 2] + Wi.b[o + 3]) / 2; if (Wi.b[o + 1] - Wi.b[o] < 2 || Wi.b[o + 5] - Wi.b[o + 4] < 2 * HU) continue;   /* (a 1-unit sheet — Ancient's upper pool: CS2's point contents never reach feet 20 HU under it) */ const g = groundAt(boxes, x, z, Wi.b[o + 5] + 1); if (!(g < Wi.b[o + 5]) || Wi.b[o + 5] - g > 40 * HU) continue; tot++; const L = waterLevel(Wi, x, g, z); if (L === 1) wet++; if (L >= 2) deep++; }
    check(`${id}: mapBoxes carries the water; real floors under it are feet deep (CS2: wading, never swimming in play)`, boxes.water === Wi && tot > 3 && wet === tot, `${wet}/${tot} feet, ${deep} deeper`); } }
else console.log('SKIP real maps: no converted CS2 maps on this computer');
// The fill (review): where the export leaves a pool undrawn (Ancient: no drawn bed / surface over much of its volume — the
// sky showed through), one floor under each volume and the water's own shader over the cells no drawn surface covers.
{ const THREE = await import('../dist/three.module.js'), { waterFill } = await import('../dist/gd-water-fx.js'), c = 16 * HU;
  const b = new Float32Array([0, 8 * c, 0, 4 * c, -2, 0, 20, 24 * c, 20, 20 + c, -2, -1.9]);   // (a 8×4-cell pool and a thin sheet)
  const W = { b, n: 2, x0: 0, z0: 0, x1: 24 * c + 20, z1: 20 + c };
  const look = new THREE.Group(); look.position.set(3, 0, 0); look.updateMatrixWorld(true);
  const U = { uDecay: { value: new THREE.Color(.1, .2, .05) }, uFog: { value: new THREE.Color(.3, .2, .1) }, uSunDir: { value: new THREE.Vector3(0, 1, 0) } };
  const g = new THREE.PlaneGeometry(4 * c, 4 * c); g.rotateX(-Math.PI / 2); g.translate(2 * c - 3, 0, 2 * c);   // (drawn water over the pool's left half, in the look's frame)
  const wm = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: U })); wm.userData.water = true; wm.renderOrder = 1; wm.onBeforeRender = () => {}; look.add(wm); look.updateMatrixWorld(true);
  const F = waterFill(look, W), again = waterFill(look, W), top = F?.meshes.find(m => m.userData.water), flo = F?.meshes.find(m => !m.userData.water);
  const tp = top?.geometry.attributes.position, xs = []; if (tp) for (let i = 0; i < tp.count; i++) xs.push(tp.getX(i));   // (world x: the fill's group undoes the look's offset)
  check('the water fill: a floor under the pool (not the sheet) and the water shader only over the undrawn cells', !!F && again === F && F.floorTris === 2 && F.topTris === 32 && top.material === wm.material && top.onBeforeRender === wm.onBeforeRender
    && Math.min(...xs) >= 4 * c - 1e-3 && Math.max(...xs) <= 8 * c + 1e-3 && Math.abs(flo.geometry.attributes.position.getY(0) - (-2 - HU)) < 1e-4 && flo.material.isMeshBasicMaterial && !flo.material.transparent,
    JSON.stringify({ floor: F?.floorTris, top: F?.topTris, x: [Math.min(...xs), Math.max(...xs)].map(v => +v.toFixed(2)) }));
  check('the fill is built when the look is placed (arena-scene build)', /group\.add\(builtLook\); try \{ waterFill\(builtLook, waterOf\(map, cx, cz\)\)/.test(src('arena-scene.js'))); }
console.log(`${ok === n ? 'PASS' : 'FAIL'}: water · ${ok}/${n}`); process.exit(ok === n ? 0 : 1);
