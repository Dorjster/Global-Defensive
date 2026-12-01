// b15 ITEM 13 — water on every map that has water, with sounds (the owner's CS2 parity list):
//  1. the scan: CS2's func_water only on Ancient, Anubis, Inferno, Nuke; none on Dust II, Mirage, Cache, Overpass (their
//     canals and puddles are wet ground and decal meshes in CS2 — no water to wade in); no map's reachable water is eye
//     deep (no drowning: CS2 has none on these maps);
//  2. the movement: CS2's sv_water_slow_amount 0.9 waist deep (a scripted swim replay);
//  3. fire on water: no flame lights on water; a Molotov / Incendiary bursting in water fizzles (CS2's
//     Molotov.Extinguish and a splash, never a fire), over water high in the air it is still an air burst;
//  4. sounds: CS2's Player.Swim (cadence, walking quiet), a landing's splash by its speed, the underwater muffle (the eye
//     under a surface), CS2's walk-in-water rule (walking in and out is silent, a landing in water always splashes);
//  5. the look: refraction on High / Ultra only (one framebuffer copy a frame, while water is drawn), Medium and Low as
//     before; the bullet's splash and no decal on the surface (CS2's "water" surface has no impactDecalName).
//   node tests/gd-water-item13.mjs
import WATER from '../dist/cs-maps/cs2-water.js';
import { HU, SWIM, onWater, eyeUnder, swimDue, SWIM_SND, splashGain, UNDERWATER, waterLevel } from '../dist/gd-water.js';
import { createMoveState, moveStep, TICK } from '../dist/arena-move.js';
import { nadesTick, infernoFlames, clearFireCache, FL_X, FL_Z, FL_Y, NADES, INFERNO } from '../dist/arena-nades.js';
import { EVENTS } from '../dist/gd-sounds.js';
import { REF } from '../dist/gd-sounds-ref.js';
import { quietMove, MV } from '../dist/gd-step-state.js';
import { NET_PROTOCOL } from '../dist/arena-logic.js';
import { readFileSync } from 'node:fs';
let ok = 0, n = 0; const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + d : '')); };
const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

// A water layout as gd-water.js waterOf builds it, from boxes [minX, maxX, minZ, maxZ, bottom, surface] in game units.
function makeW(list) { const CELL = 8, nb = list.length, b = new Float32Array(nb * 6); let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity, top = -Infinity;
  list.forEach((q, i) => { b.set(q, i * 6); x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[1]); z0 = Math.min(z0, q[2]); z1 = Math.max(z1, q[3]); top = Math.max(top, q[5]); });
  const cols = Math.max(1, Math.ceil((x1 - x0) / CELL)), rows = Math.max(1, Math.ceil((z1 - z0) / CELL)), lists = new Array(cols * rows).fill(null).map(() => []);
  for (let i = 0; i < nb; i++) { const o = i * 6; for (let r = Math.max(0, Math.floor((b[o + 2] - z0) / CELL)); r <= Math.min(rows - 1, Math.floor((b[o + 3] - z0) / CELL)); r++) for (let c = Math.max(0, Math.floor((b[o] - x0) / CELL)); c <= Math.min(cols - 1, Math.floor((b[o + 1] - x0) / CELL)); c++) lists[r * cols + c].push(o); }
  return { b, n: nb, x0, z0, x1, z1, cols, rows, lists: lists.map(l => l.length ? Int32Array.from(l) : null), top }; }

// 1. The scan (the numbers measured from the user's install: tools/maps/cs2-water.mjs; the depths from awpy's walkable
// areas inside each volume — gd-plans/b15/water/report.md).
check('func_water as CS2: Ancient, Anubis, Inferno, Nuke; none on Dust II, Mirage, Cache, Overpass (canal / puddles are wet ground and decals in CS2)',
  ['ancient', 'anubis', 'inferno', 'nuke'].every(k => WATER[k]?.length) && ['dust2', 'mirage', 'cache', 'overpass'].every(k => !WATER[k]) && /Overpass' canal is CS2's "wet"/.test(src('dist/cs-maps/cs2-water.js')));
{ const deepest = { ancient: 25, anubis: 31 }, NAV = {};
  for (const id of ['ancient', 'anubis', 'inferno', 'nuke']) NAV[id] = (await import(`../dist/cs-maps/${id}-nav.js`)).default;
  let worst = 0, where = '';
  for (const [id, N] of Object.entries(NAV)) for (const a of N.areas) { const z = Math.min(a[4], a[5]); for (let x = a[0] + 4; x < a[2]; x += 8) for (let y = a[1] + 4; y < a[3]; y += 8) for (const q of WATER[id]) if (x >= q[0] && x <= q[3] && y >= q[1] && y <= q[4] && z <= q[5] && z >= q[2] - 16) { if (q[5] - z > worst) { worst = q[5] - z; where = id; } break; } }
  check('no reachable water is eye deep (walkable areas in the volumes ≤ 32 HU deep; a crouched eye is 46 HU): no drowning, as CS2 on these maps', worst <= 32 && worst < 46, `deepest ${worst} HU (${where}); measured ${JSON.stringify(deepest)}`);
  check('… but Anubis\' deepest is waist deep for a crouched body (31 > 27 HU): the swim rules and sounds can happen there', worst > 27); }
check('GAME-RULES: no drowning, the reason written', /no drowning/i.test(src('GAME-RULES.md')) && /eye deep/i.test(src('GAME-RULES.md')));

// 2. The movement: waist deep (a body in 80 HU of water on its bed), CS2's 0.9.
check('SWIM.speed is CS2\'s sv_water_slow_amount 0.9 (was CS:GO\'s 0.8)', SWIM.speed === .9 && SWIM.accelerate === 10 && SWIM.friction === 1);
{ const floor = [{ minX: -200, maxX: 200, minZ: -200, maxZ: 200, y0: -20, y1: 0 }], W = makeW([[-200, 200, -200, 200, -5, 80 * HU]]);
  const s = createMoveState(0); s.x = s.z = 0; s.y = 0; const world = { boxes: floor, bounds: null, ladders: [], water: W };
  for (let i = 0; i < 256; i++) moveStep(s, { weapon: 'knife', wish: [1, 0] }, world, TICK);
  const sp = Math.hypot(s.vx, s.vz) / HU; check('scripted swim replay: 2 s of W waist deep on the bed → 250 × 0.9 = 225 HU/s, level 3 (80 HU)', s.wl === 3 && Math.abs(sp - 225) < 2, sp.toFixed(1) + ' HU/s, level ' + s.wl);
  const W2 = makeW([[-200, 200, -200, 200, -5, 40 * HU]]), s2 = createMoveState(0); s2.x = s2.z = 0; s2.y = 0;
  for (let i = 0; i < 256; i++) moveStep(s2, { weapon: 'knife', wish: [1, 0] }, { ...world, water: W2 }, TICK);
  const sp2 = Math.hypot(s2.vx, s2.vz) / HU; check('40 HU deep (waist, level 2): the same 225 HU/s', s2.wl === 2 && Math.abs(sp2 - 225) < 2, sp2.toFixed(1)); }

// 3. Fire on water. A floor, and a pool over x < 0 (surface 20 HU over the floor).
const T0 = 7e9, top = 20 * HU, floorB = [{ minX: -300, maxX: 300, minZ: -300, maxZ: 300, y0: -4, y1: 0 }];
const W = makeW([[-300, 0, -300, 300, -2, top]]), wet = Object.assign([...floorB], { water: W }), dry = Object.assign([...floorB], { water: null });
check('onWater: a floor point under the surface is on water; on the dry side or above the surface not', onWater(W, -10, 0, 0) && !onWater(W, 10, 0, 0) && !onWater(W, -10, top + 1, 0) && !onWater(null, -10, 0, 0));
{ clearFireCache(); const g = { id: 'edge', bv: [-30, 0] }, F = infernoFlames(wet, 1.5, 0, 0, g); clearFireCache(); const Fd = infernoFlames(dry, 1.5, 0, 0, g);
  const onW = F.filter(f => onWater(W, f[FL_X], f[FL_Y], f[FL_Z])).length, westDry = Fd.filter(f => f[FL_X] < 0).length;
  check('a fire at the water\'s edge, leaning in: no flame on the water (without the pool the same fire spreads onto that floor)', onW === 0 && F.length >= 4 && westDry >= 2, `${F.length} flames, ${onW} on water; dry: ${westDry} of ${Fd.length} west`);
  clearFireCache(); const F2 = infernoFlames(wet, 1.5, 0, 0, g); check('the spread is the same on every computer (deterministic with the water)', JSON.stringify(F2) === JSON.stringify(F)); }
const tick = (game, from, steps = 40) => { for (let i = 0; i < steps; i++) nadesTick(game, [], .05, from + 50 * i, { boxes: game.boxes }); };
{ const game = { levels: {}, boxes: wet, combat: { nades: [{ id: 'mw', kind: 'molotov', phase: 'air', x: -40, y: 3, z: 0, vx: 0, vy: -3, vz: 0, at: T0, still: 0 }], hp: {}, down: {} }, arena: { bots: [] } };
  let lit = false; for (let i = 0; i < 60; i++) { nadesTick(game, [], .05, T0 + 50 * i, { boxes: wet }); if (game.combat.nades.some(g => g.id === 'mw' && g.phase === 'fire')) lit = true; }
  const log = game.combat.nades.find(g => g.id === 'mw'); check('a Molotov landing in water fizzles: never a fire, put out (its extinguish) and marked wet', !lit, log ? `${log.phase} ext ${log.ext} wf ${log.wf}` : 'gone (fizzled and cleared)'); }
{ const game = { levels: {}, boxes: wet, combat: { nades: [{ id: 'mw2', kind: 'incendiary', phase: 'air', x: -40, y: 3, z: 0, vx: 0, vy: -3, vz: 0, at: T0, still: 0 }], hp: {}, down: {} }, arena: { bots: [] } };
  let seen = null; for (let i = 0; i < 60; i++) { nadesTick(game, [], .05, T0 + 50 * i, { boxes: wet }); const g = game.combat.nades.find(q => q.id === 'mw2'); if (g && g.phase !== 'air') { seen ??= { phase: g.phase, ext: g.ext, wf: g.wf, air: !!g.airburst }; } }
  check('an Incendiary bursting in water: phase out, ext 1, wf 1 (the view plays Molotov.Extinguish and a splash), no air burst', seen && seen.phase === 'out' && seen.ext === 1 && seen.wf === 1 && !seen.air, JSON.stringify(seen)); }
{ const game = { levels: {}, boxes: wet, combat: { nades: [{ id: 'md', kind: 'molotov', phase: 'air', x: 40, y: 3, z: 0, vx: 0, vy: -3, vz: 0, at: T0, still: 0 }], hp: {}, down: {} }, arena: { bots: [] } };
  let seen = null; for (let i = 0; i < 60; i++) { nadesTick(game, [], .05, T0 + 50 * i, { boxes: wet }); const g = game.combat.nades.find(q => q.id === 'md'); if (g && g.phase !== 'air') { seen ??= g.phase; } }
  check('the same Molotov on the dry side burns', seen === 'fire', seen); }
{ const game = { levels: {}, boxes: wet, combat: { nades: [{ id: 'ma', kind: 'molotov', phase: 'air', x: -40, y: top + 40, z: 0, vx: 0, vy: 0, vz: 0, at: T0 - NADES.molotov.fuse + 30, still: 0 }], hp: {}, down: {} }, arena: { bots: [] } };
  let seen = null; for (let i = 0; i < 6; i++) { nadesTick(game, [], .05, T0 + 50 * i, { boxes: wet }); const g = game.combat.nades.find(q => q.id === 'ma'); if (g && g.phase !== 'air') { seen ??= { phase: g.phase, air: !!g.airburst, wf: g.wf }; } }
  check('timed out high over the water: still CS2\'s air burst (fireball, no fire), not a fizzle', seen && seen.phase === 'out' && seen.air && !seen.wf, JSON.stringify(seen)); }
check('the view: a wet fizzle splashes instead of throwing embers (arena-nades-view g.wf → nadeWater)', /if \(g\.wf\) nadeWater\(g\.x, g\.y, g\.z, 250\); else/.test(src('dist/arena-nades-view.js')));
check('NET_PROTOCOL gd1-5 (1.9.4: breakable doors\' health in the map state, the pose\'s dn): every computer works out a fire\'s flames itself (an older page would draw fire on water)', NET_PROTOCOL === 'gd1-5');

// 4. Sounds.
check('Player.Swim registered (water.swim) with CS2\'s event name; the ref has it', EVENTS['water.swim']?.cs === 'Player.Swim' && REF['Player.Swim']?.[0] === .55, JSON.stringify(REF['Player.Swim'] || null));
{ const st = {}, dt = 1 / 60; let k = 0, firstAt = -1; for (let i = 0; i < 300; i++) if (swimDue(st, dt, 2, 30, false)) { k++; if (firstAt < 0) firstAt = i; }
  check('swimming: the first stroke at once, then one a second (5 s → 5)', firstAt === 0 && k === 5, `${k} strokes, first at frame ${firstAt}`);
  const q = {}; let kw = 0; for (let i = 0; i < 300; i++) if (swimDue(q, dt, 2, 30, true)) kw++;
  const r = {}; let kf = 0; for (let i = 0; i < 300; i++) if (swimDue(r, dt, 1, 30, false)) kf++;
  const s = {}; let ks = 0; for (let i = 0; i < 300; i++) if (swimDue(s, dt, 3, SWIM_SND.minSpeed * .5, false)) ks++;
  check('…silent while walking (Shift: CS2\'s quiet walk in water), feet deep (level 1: those are wade steps) or nearly still', kw === 0 && kf === 0 && ks === 0, [kw, kf, ks].join(',')); }
{ const dt = 1 / 60, a = {}, b = {}, c = {}; let ka = 0, kb = 0, kc = 0;   // (review: a remote body's stalled frame / a flicker at the waist line must not restart the stroke)
  for (let i = 0; i < 300; i++) { if (swimDue(a, dt, 2, i % 10 === 9 ? 0 : 30, false)) ka++; if (swimDue(b, dt, i % 20 === 19 ? 1 : 2, 30, false)) kb++; }
  for (let i = 0; i < 300; i++) if (swimDue(c, dt, i < 30 || i >= 60 ? 2 : 1, 30, false)) kc++;   // (out for half a second, back in: the next stroke when a second has passed since the last)
  check('swim strokes keep their second through a stalled frame (1 in 10) or a waist-line flicker (5 s → 5 each)', ka === 5 && kb === 5 && kc === 5, [ka, kb, kc].join(',')); }
check('a landing splash by its speed: 0.4 at a step-off, louder to full at 500 HU/s and over', splashGain(0) === .4 && splashGain(250) === .5 && splashGain(500) === 1 && splashGain(900) === 1 && splashGain(300) > splashGain(200));
check('the underwater muffle: a low-pass well under the voice band and a level cut (OURS), only while the eye is under a surface',
  UNDERWATER.hz <= 1000 && UNDERWATER.db < 0 && eyeUnder(W, -10, top - 1, 0) && !eyeUnder(W, -10, top + 1, 0) && !eyeUnder(W, 10, 1, 0) && !eyeUnder(W, -10, NaN, 0));
{ const sa = src('dist/spatial-audio.js');
  check('spatial-audio: the world chain carries the underwater low-pass (open at Nyquist) and underwater() moves it only on a change', /connect\(duckG\)\.connect\(uwF\)\.connect\(uwG\)\.connect\(bus\)/.test(sa) && /if \(on === uwOn \|\| !uwF \|\| !ctx\)/.test(sa)); }
check('wired: your swimming, others\' swimming, the eye each frame, a landing\'s gain',
  /waterSwim\(am,dtMove,/.test(src('dist/lab.js')) && /eyeWater\(camera\.position\.x,inArena\(\)\?camera\.position\.y:NaN,camera\.position\.z\)/.test(src('dist/lab.js')) && /gain:landSplashGain\(/.test(src('dist/lab.js')) && /if\(heard\)waterSwim\(m,dt,/.test(src('dist/multiplayer.js')));
// CS2's walk-in-water rule: walking (Shift) or ducked, going in or out of water is silent; a landing into water is a
// landing — always heard (CS2 fixed silent drops into water).
check('walk-in-water: in / out quiet while walking or ducked; landings always play (their surface\'s land sound: land.water / land.wade)',
  quietMove(MV.walking) && quietMove(MV.ducked) && !quietMove(MV.moving | MV.ground) && /!quietMove\(amMv\)\)waterEnter\(/.test(src('dist/lab.js')) && /gdPlay\('land\.'\+ls,/.test(src('dist/lab.js')) && !!EVENTS['land.water'] && !!EVENTS['land.wade']);

// 5. The look.
{ const r = src('dist/cs2-render.js');
  check('refraction on High / Ultra only, into the full-size single-sample buffer, one copy a frame; Medium and Low keep the one pass',
    /if \(!\(b === 'High' \|\| b === 'Ultra'\) \|\| !t \|\| t\.samples > 0/.test(r) && /if \(f === refrFrame && t === refrTarget\) return;/.test(r) && /r\.copyFramebufferToTexture\(refrTex\)/.test(r) && /uRefrOn > 0\.5/.test(r) && /uDetail\.value = b === 'Low' \|\| b === 'Very Low' \? 0 : 1; waterRefraction\(r, b\);/.test(r)); }
{ const THREE = await import('../dist/three.module.js'); const P = await import('../dist/gd-preset.js'); const R = await import('../dist/cs2-render.js');
  const m = R.cs2WaterMaterial('anubis_water_canal'), mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m); let copies = 0, frame = 1; const tgt = { width: 320, height: 200, samples: 0, texture: { type: THREE.HalfFloatType } };
  const fake = { getRenderTarget: () => tgt, info: { render: { get frame() { return frame; } } }, copyFramebufferToTexture: () => { copies++; }, getDrawingBufferSize: v => v.set(320, 200) };
  // the water mesh's per-frame hook, as the CS2 loader sets it (cs2-render.js: mesh.onBeforeRender = waterFrame)
  const wf = R._waterFrame; check('the water\'s frame hook is exported for this test', typeof wf === 'function');
  if (typeof wf === 'function') {
    P.setGdPresetNow('High', true); wf(fake, null); wf(fake, null); frame++; wf(fake, null);
    check('High: one copy a frame however many water meshes draw (2 frames, 3 draws → 2 copies), refraction on', copies === 2 && R.waterRefractionOn(), `${copies} copies`);
    tgt.samples = 4; wf(fake, null); check('a multisampled buffer: no copy, refraction off', copies === 2 && !R.waterRefractionOn()); tgt.samples = 0;
    P.setGdPresetNow('Medium', true); frame++; wf(fake, null); check('Medium: no copy, refraction off (the same single pass as before)', copies === 2 && !R.waterRefractionOn());
    P.setGdPresetNow('Low', true); frame++; wf(fake, null); check('Low: no copy, no noise octaves (uDetail 0)', copies === 2 && !R.waterRefractionOn() && m.uniforms.uDetail.value === 0);
    P.setGdPresetNow('High', true); frame++; tgt.width = 160; wf(fake, null); check('High, a small pass\'s target (a probe): never copied', copies === 2 && !R.waterRefractionOn()); }
  m.dispose(); }
{ const ie = readFileSync(new URL('../dist/gd-water-fx.js', import.meta.url), 'utf8');
  check('bullets: CS2\'s splash and Water.BulletImpact on the surface; no decal on water (CS2\'s "water" impact has no impactDecalName) — the bullet goes on to the bed',
    /export function waterShot\(/.test(ie) && /say\('impact\.water'/.test(ie) && EVENTS['impact.water']?.cs === 'Water.BulletImpact' && !/decal/i.test(ie.slice(ie.indexOf('export function waterShot'), ie.indexOf('export function waterShot') + 900))); }
check('grenade and dropped-item splashes (BaseEntity.EnterWater, Physics.WaterSplash) are there', EVENTS['nade.water']?.cs === 'BaseEntity.EnterWater' && EVENTS['water.splash']?.cs === 'Physics.WaterSplash' && /waterDrop\(/.test(src('dist/arena-ui.js')));
check('GAME-RULES 3.10 / 6.12 / 10.2 updated (0.9, fire on water, swim, muffle)', /sv_water_slow_amount 0\.9/.test(src('GAME-RULES.md')) && /A flame never lights on water/.test(src('GAME-RULES.md')) && /Player\.Swim/.test(src('GAME-RULES.md')) && /under a water surface/i.test(src('GAME-RULES.md')));
// 6. Inferno's fountain (the owner: "on inferno fountain's water is like frozen"): CS2's materials/liquids/inferno_fountain
// is csgo_water_fancy (mapbuilder.water) but its name has no "water" — the loader drew it as a plain untextured material, a
// still white sheet. It is CS2 water now, drawn with the moving water shader on every preset, its time real time.
{ const THREE = await import('../dist/three.module.js'); const P = await import('../dist/gd-preset.js'); const R = await import('../dist/cs2-render.js'), r = src('dist/cs2-render.js');
  check('isCs2Water: inferno_fountain (and its Blender copies / __nolm) is water; its floor, a textured "water" (a watering can, Nuke\'s river decal) are not; the named water still is',
    R.isCs2Water('inferno_fountain', null) && R.isCs2Water('inferno_fountain.001__nolm', null) && !R.isCs2Water('inferno_fountain_floor_01', null) && !R.isCs2Water('fountain_large_01', null)
    && !R.isCs2Water('wateringcan_01__nolm', {}) && !R.isCs2Water('hr_river_water_001', {}) && !R.isCs2Water('inferno_fountain', {}) && ['anubis_water_canal', 'anubis_water_coast', 'hr_aztec_water_shallow', 'nuke_water'].every(k => R.isCs2Water(k, null)));
  check('the CS2 loader draws every isCs2Water material with cs2WaterMaterial (its moving shader and per-frame hook), and keeps normal maps off it',
    /if \(isCs2Water\(s\.name, map\)\) \{ m = cs2WaterMaterial\(s\.name\);[^\n]*mesh\.userData\.water = true; mesh\.onBeforeRender = waterFrame;/.test(r) && /!isCs2Water\(s\.name, map\) \? cs2NmOf/.test(r) && !/!map && \/water\/i\.test\(s\.name\)/.test(r));
  const L = R.waterLook('inferno_fountain'), m = R.cs2WaterMaterial('inferno_fountain.001'), c = (u, v) => { const k = new THREE.Color().setRGB(v[0], v[1], v[2], THREE.SRGBColorSpace); return Math.abs(u.r - k.r) + Math.abs(u.g - k.g) + Math.abs(u.b - k.b) < 1e-6; };
  check('the fountain\'s look from its vmat: decay (0.122 0.635 0.522), fog at its 0.3 strength, g_flWavesSpeed 0.8, finer ripples (g_vWaveScale 6–8: k 2.2)', L !== R.waterLook('anubis_water_canal') && c(m.uniforms.uDecay.value, [.122, .635, .522]) && c(m.uniforms.uFog.value, [.355, .73, .603]) && m.uniforms.uWave.value === .8 && m.uniforms.uK.value === 2.2 && R.cs2WaterMaterial('anubis_water_canal').uniforms.uK.value === 1, JSON.stringify(L));
  check('its ripples move on every preset: the four travelling waves use uTime outside the Medium-only noise (Low is never still)', /vec2 p = vW\.xz \* uK; float t = uTime \* uWave;/.test(r) && /k = vec2\( 0\.31, 0\.12 \); s = cos\( dot\( k, p \) \+ t \* 1\.3 \)/.test(r) && r.indexOf('cos( dot( k, p ) + t * 1.3 )') < r.indexOf('if ( uDetail > 0.5 )'));
  // (verify: on Low a look straight down at the rim showed only the four waves, as fine as uK made them but no steeper, and
  // a 0.06 Fresnel: a still tinted sheet. Their slopes now scale with uK, and uShade lights them across the sun)
  check('Low, looking straight down into the fountain: the waves\' slopes scale with uK and uShade lights them (0 / 1 elsewhere: the other maps\' water unchanged)',
    /\+ ' {2}g \*= uK;\\n'/.test(r) && r.indexOf('g *= uK;') < r.indexOf('if ( uDetail > 0.5 )') && /body \*= 1\.0 \+ uShade \* dot\( N\.xz, normalize\( uSunDir\.xz \+ vec2\( 1e-4 \) \) \);/.test(r)
    && m.uniforms.uShade.value === 1.4 && ['anubis_water_canal', 'anubis_water_coast', 'hr_aztec_water_shallow', 'nuke_water'].every(k => { const o = R.cs2WaterMaterial(k), ok = o.uniforms.uShade.value === 0 && o.uniforms.uK.value === 1; o.dispose(); return ok; }));
  // (the Low path in JS, eye straight above: the body's brightness a pixel apart in time, 0.5 s — as a frame grab sees it)
  const lowBody = (x, z, T, K, S) => { const p = [x * K, z * K], t = T * .8; let gx = 0, gz = 0; for (const [kx, kz, w, a] of [[.31, .12, 1.3, .1], [-.17, .39, 1.7, .08], [.52, -.33, -2.1, .05], [-.71, -.58, 2.6, .03]]) { const s = Math.cos(kx * p[0] + kz * p[1] + t * w); gx += kx * s * a; gz += kz * s * a; }
    gx *= K; gz *= K; const n = Math.hypot(gx, 1, gz), sd = [.6, .8]; return 1 + S * ((-gx / n) * sd[0] + (-gz / n) * sd[1]); };
  const sweep = (K, S) => { let d = 0, k = 0; for (let x = 0; x < 40; x += .5) for (let z = 0; z < 40; z += .5) { d += Math.abs(lowBody(x, z, 3.5, K, S) - lowBody(x, z, 3, K, S)); k++; } return d / k; };
  const was = sweep(2.2, 0), now = sweep(2.2, 1.4);
  check('…so its brightness moves frame to frame from above (the body: mean change in 0.5 s ≥ 5% now, it was ~0 — only the Fresnel term saw the waves)', now >= .05 && was < 1e-9, JSON.stringify({ was, now: +now.toFixed(4) }));
  const fake = { getRenderTarget: () => null, info: { render: { frame: 1 } }, getDrawingBufferSize: v => v.set(1, 1) }, wf = R._waterFrame, dt = [];
  for (const pre of ['Low', 'Medium', 'High']) { P.setGdPresetNow(pre, true); wf(fake, null); const t0 = m.uniforms.uTime.value, w0 = performance.now(); while (performance.now() - w0 < 40); wf(fake, null); wf(fake, null); dt.push([pre, +(m.uniforms.uTime.value - t0).toFixed(4), +((performance.now() - w0) / 1000).toFixed(4)]); }
  check('its uTime advances with real time, the same on Low / Medium / High however many frames (draws) there are: its look is fps independent', dt.every(([, d, w]) => d > .035 && d <= w + 1e-3 && d > w - .01), JSON.stringify(dt));
  const body = r.slice(r.indexOf('function waterFrame('), r.indexOf('const ZEN ='));
  check('the per-frame hook allocates nothing (no new objects a frame: the cost on Low is the one shader the fountain already had a draw for)', body.length > 50 && !/new |\[\]|\{ *\}/.test(body.replace(/new THREE\.FramebufferTexture/g, '')), body.length);
  check('GAME-RULES 3.10 has Inferno\'s fountain drawn as CS2 water', /Inferno's fountain \(CS2's inferno_fountain/.test(src('GAME-RULES.md')));
  m.dispose(); }
console.log(`${ok === n ? 'PASS' : 'FAIL'}: water (ITEM 13) · ${ok}/${n}`); if (ok !== n) process.exit(1);
