// v53 batch 4b: the Zeus x27 as CS2 plays it now —
//  · THE HOST (combat-logic / arena-logic): a fired Zeus stays in the loadout, empty, and recharges 30 s later on the
//    host's clock (loadout.zeusReady, combatTick); a dry click never restarts the 30 s; a hit from a dry number is
//    refused; no refund once fired; a new round (refillAll) and a new purchase clear it; the pages see zeusReady (arenaView)
//  · weapons.js: the Zeus stays in hand after its shot (no switch away), takes the host's charge back (sync), stops its
//    wire and impacts at 120 HU; the charge it hands the view model's meter
//  · fp-view.js setCharge: CS2's chargemeter DynamicParams (offset floor(charge × 99) / 128, .9 when ready; the tint's
//    flicker while it charges), writes only on a change; never a skin's material
//  · gd-tracers.js: two sagging, crackling blue wires + the hit glow + sparks in one added draw, nothing allocated per
//    frame, culled past 1000 HU, gone after 0.4 s; fun-pistol: other players' Zeus shots draw it (third person), ≤ 120 HU,
//    a blue muzzle light; gd-gunfx: a blue glow, no shell
//  · the sounds (gd-sounds.js): CS2's Weapon_Taser.Charging / Hit / ChargeReady(+Zap) / ChargeNotReady(+Empty) and
//    Player.DeathTaser named, our synthesized stand-ins; gd-hit-feedback plays the hit (and the death) where a Zeus record lands
//  · the importer: build_set.py's 'cs2_taser_meter' slot (unlit, clamped), export_missing.py's numerals picture (static checks)
import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
let n = 0; const ok = (name, c, d = '') => { n++; assert(c, name + (d !== '' ? ' · ' + String(d).slice(0, 300) : '')); };
const J = x => JSON.stringify(x);
let T = 1000; globalThis.performance = { now: () => T, mark() {}, measure() {}, getEntriesByName: () => [] };
globalThis.self ??= globalThis; globalThis.createImageBitmap ??= async () => ({ width: 1, height: 1, close() {} });
class El { constructor() { this.className = ''; this.style = {}; this.innerHTML = ''; this.kids = []; } append(...k) { this.kids.push(...k); } }
globalThis.document ??= { createElementNS: () => ({ addEventListener() {}, removeEventListener() {}, style: {} }), createElement: () => Object.assign(new El(), { getContext: () => new Proxy({}, { get: () => () => {} }) }), getElementById: () => null, head: new El(), body: new El() };
const THREE = await import('../dist/three.module.js');
const W = await import('../dist/weapons-data.js'), { ZEUS, HU } = W;
const { startArena, arenaApply, arenaTick, arenaView } = await import('../dist/arena-logic.js');
const { combatApply, combatTick, ammoOf, takeShots, arenaArsenalOf, refillAll } = await import('../dist/combat-logic.js');

// ── 1. THE HOST ──
ok('ZEUS recharges in 30 s (CS2: "Taser recharges in 30 seconds")', ZEUS.rechargeMs === 30000 && /Recharges/.test(ZEUS.desc));
{ const t0 = 3e9, g = { levels: {} }; startArena(g, { map: 'yard', bots: 0 }, t0); const P = [{ id: 'a', name: 'Ann', pose: { x: 0, y: 9.7, z: 0 } }, { id: 'b', name: 'Bo', pose: { x: 5, y: 9.7, z: 0 } }];
  arenaApply(g, { type: 'buy-zeus' }, 'Ann', P, t0); takeShots(g, 'Ann', 4e6, 'zeus', false, true, t0);   // (first contact: synced)
  takeShots(g, 'Ann', 4e6 + 1, 'zeus', false, true, t0 + 100); const L = g.arena.loadout.ann;
  ok('fired: the Zeus stays in the loadout and the arsenal, its magazine empty', L.zeus === true && arenaArsenalOf(g, 'Ann').includes('zeus') && J(ammoOf(g, 'Ann', 'zeus')) === '[0,0]', J(L));
  ok('…its recharge stamped on the host\'s clock: the shot\'s moment + 30 s; fired this round', L.zeusReady === t0 + 100 + 30000 && L.zeusFired === true);
  takeShots(g, 'Ann', 4e6 + 2, 'zeus', false, true, t0 + 9000);
  ok('a dry click while it charges: no round, the 30 s not restarted, the number counted dry', L.zeusReady === t0 + 30100 && g.combat.shots.ann.dry.includes(4e6 + 2));
  assert.throws(() => combatApply(g, { type: 'hit', target: 'b', weapon: 'zeus', n: 4e6 + 2, ft: 9000, eye: [0, 9.7, 0], look: [0, -Math.PI / 2], pu: [0, 0], ia: 0, zone: 'chest' }, 'Ann', P, 'a', t0 + 9000), /Out of ammo/); n++;
  ok('…a hit from that dry number is refused (Out of ammo)', true);
  ok('arenaView carries zeusReady: every page draws the meter from the host\'s stamp', arenaView(g).loadout.ann.zeusReady === t0 + 30100);
  combatTick(g, t0 + 30099); ok('combatTick: 1 ms early — still empty', J(ammoOf(g, 'Ann', 'zeus')) === '[0,0]' && L.zeusReady === t0 + 30100);
  const ch = combatTick(g, t0 + 30100); ok('…at 30 s: the charge is back ([1, 0]), the stamp gone, the arena marked dirty', ch === true && J(ammoOf(g, 'Ann', 'zeus')) === '[1,0]' && !('zeusReady' in L) && g.arena.dirty === true);
  takeShots(g, 'Ann', 4e6 + 3, 'zeus', false, true, t0 + 31000); ok('it fires again after its recharge (a new 30 s)', J(ammoOf(g, 'Ann', 'zeus')) === '[0,0]' && L.zeusReady === t0 + 61000);
  refillAll(g, 'Ann'); ok('a new round / respawn (refillAll): full, nothing pending, nothing fired', J(ammoOf(g, 'Ann', 'zeus')) === '[1,0]' && !('zeusReady' in L) && !('zeusFired' in L));
  g.arena.practice = { mag: true }; takeShots(g, 'Ann', 4e6 + 4, 'zeus', false, true, t0 + 40000); ok('practice (sv_infinite_ammo 1): the magazine never empties, no recharge stamped', J(ammoOf(g, 'Ann', 'zeus')) === '[1,0]' && !('zeusReady' in L)); delete g.arena.practice; }
// Defuse: refunds
{ const { ARENA_MAPS } = await import('../dist/arena-maps.js'), { ARENA } = await import('../dist/facility-layout.js'); const M = ARENA_MAPS.dust2, at = ([x, z]) => ({ x: ARENA.cx + x, y: 9.7 + (M.nav ? M.nav.floorAt(x, z) || 0 : 0), z: ARENA.cz + z, yaw: 0 });
  let t = 7e9; const g = { levels: {} }; startArena(g, { map: 'dust2', kind: 'defuse', bots: 0 }, t); const players = [{ name: 'Ann', pose: at(M.t[0]) }, { name: 'Bo', pose: at(M.ct[0]) }];
  for (let i = 0; i < 1; i++) { t += 50; arenaTick(g, players, .05, t); } const d = g.combat.d, tk = Object.keys(d.teams).find(k => d.teams[k] === 't'), Tn = players.find(p => p.name.toLowerCase() === tk).name; players.find(p => p.name === Tn).pose = at(M.t[0]); d.money[tk] = 16000;
  arenaApply(g, { type: 'buy-zeus' }, Tn, players, t); takeShots(g, Tn, 5e6, 'zeus', false, true, t); d.round.phase = 'live';
  takeShots(g, Tn, 5e6 + 1, 'zeus', false, true, t + 10); d.round.phase = 'buy'; const m0 = d.money[tk];
  assert.throws(() => arenaApply(g, { type: 'refund', item: 'zeus' }, Tn, players, t + 20), /Already used/); n++;
  ok('a fired Zeus never refunds (it recharges in your hands, not back for $200)', d.money[tk] === m0 && g.arena.loadout[tk].zeus === true);
  assert.throws(() => arenaApply(g, { type: 'buy-zeus' }, Tn, players, t + 30), /already have/); n++; ok('…and a second one is refused while you hold it', true); }

// ── 2. weapons.js ──
const { createWeapons } = await import('../dist/weapons.js');
{ const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(74, 1.6, .1, 1000); scene.add(camera); camera.position.set(0, 9.7, 0); camera.updateMatrixWorld(); let host = null, charge = .25; const ends = [];   /* (the eye above the floor: a shot's seeded spread may dip) */
  const P = createWeapons({ scene, camera, effects: { shoot() {}, shootAt(m, e) { ends.push(e); } }, arsenal: () => ['zeus', 'knife'], report: () => {}, canFire: () => true, targets: () => [], move: () => ({ speed: 0, max: 230 * HU, onGround: true, landedAgo: 9 }), host: () => host, zeusCharge: () => charge });
  T = 5e6; P.equip('zeus'); T += 1100; P.update(.016); const s0 = P.shots; P.button(0, true); P.update(.016); P.button(0, false);
  ok('the Zeus fires its one charge', P.shots === s0 + 1 && P.ammo === 0, J([P.shots - s0, P.ammo]));
  for (let i = 0; i < 90; i++) { T += 16; P.update(.016); } ok('…and stays in your hand (CS2 recharges it: no switch away after shoot1_taser)', P.current?.id === 'zeus');
  const e = ends.at(-1), last = e.at(-1); ok('a miss: the wire stops at 120 HU (m_flRange), and no impact past it (sky)', Math.abs(last.point.distanceTo(camera.position) - ZEUS.reach) < 1e-3 && last.sky === true && !last.far, J([last.point.distanceTo(camera.position), last.sky]));
  P.button(0, true); P.update(.016); P.button(0, false); ok('clicking while it charges: no shot', P.shots === s0 + 1);
  host = { ammo: { zeus: [1, 0] }, shots: { n: P.shots, r: P.reloads } }; ok('the host\'s charge back: taken at the next sync', P.sync() === true && P.ammo === 1); }

// ── 3. fp-view setCharge ──
{ const F = await import('../dist/fp-view.js'); const sc = new THREE.Group(), b = new THREE.Bone(); b.name = 'hand_R'; sc.add(b);
  const tex = new THREE.DataTexture(new Uint8Array(128 * 32 * 4), 128, 32), meterM = new THREE.MeshBasicMaterial({ map: tex }); meterM.name = 'cs2_taser_meter';
  const gun = new THREE.MeshStandardMaterial({ map: new THREE.DataTexture(new Uint8Array(4), 1, 1) }); gun.name = 'cs2_weapon';
  sc.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), meterM), new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), gun));
  const set = F.buildAuthored({ scene: sc, animations: [new THREE.AnimationClip('idle', 1, [new THREE.VectorKeyframeTrack('hand_R.position', [0, 1], [0, 0, 0, 0, 0, 1])])] }, null, 'zeus');
  ok('the meter is the set\'s own (not a skin\'s material, not texture residency\'s)', set.meter === meterM && !set.weaponMats.includes(meterM) && !set.textures.includes(tex) && set.weaponMats.includes(gun));
  ok('…drawn added, unlit, clamped (csgo_unlitgeneric F_BLEND_MODE 2, texture address clamp)', meterM.blending === THREE.AdditiveBlending && meterM.depthWrite === false && tex.wrapS === THREE.ClampToEdgeWrapping);
  set.setCharge(.5, false); ok('charging: offset floor(.5 × 99) / 128 (CS2\'s g_vTexCoordOffset), tint in .7…1 (the flicker)', Math.abs(tex.offset.x - 49 / 128) < 1e-9 && meterM.color.r >= .69 && meterM.color.r <= 1.001, J([tex.offset.x, meterM.color.r]));
  tex.offset.x = 123; set.setCharge(.501, false); ok('…the same step: no write', tex.offset.x === 123); tex.offset.x = 49 / 128;
  set.setCharge(1, true); ok('ready ($ent_ammo): offset .9, tint 1', tex.offset.x === .9 && meterM.color.r === 1);
  const plain = F.buildAuthored({ scene: new THREE.Group(), animations: [] }, null, 'pistol'); ok('a set without the meter: setCharge does nothing', plain.setCharge(.3, false) === false); }

// ── 4. gd-tracers.js: the arcs ──
const { createTracers, TASER, ARCS } = await import('../dist/gd-tracers.js');
{ const cam = new THREE.PerspectiveCamera(74, 1.6, .1, 1000); cam.position.set(0, 9, 5); cam.updateMatrixWorld(); const Z = createTracers(new THREE.Scene(), { camera: () => cam }), q1 = TASER.wires * TASER.segs + 1;
  Z.arc(0, 9, 0, 0, 9, -15, 0, 0); Z.update(.016); ok('a miss: two wires of 12 segments and the end glow, one added draw of its own', Z.arcQuads === q1 && Z.arcMesh.visible && Z.arcMesh.material.blending === THREE.CustomBlending && Z.arcMesh.material.blendDst === THREE.OneFactor, Z.arcQuads);
  Z.clear(); Z.arc(0, 9, 0, 0, 9, -15, 0, 1); Z.update(.016); ok('…a hit adds its sparks', Z.arcQuads === q1 + TASER.sparks.n);
  const P = Z.buffers.apos, mid = () => { let y = 0; for (let k = 0; k < 4; k++) y += P[(5 * 12) + 1 + 3 * k]; return y / 4; }; const y0 = mid(); Z.update(.3); const y1 = mid();
  ok('the wire sags as it ages (CS2\'s gravity on its rope), the ends held', y1 < y0 - .1, J([y0, y1]));
  Z.update(.11); ok('gone after its life', Z.arcs === 0 && !Z.arcMesh.visible);
  Z.clear(); Z.spawn(0, 9, 0, 0, 0, -1, 100, 0, 1, 0); Z.update(.016); ok('the Zeus look through spawn(): capped at 120 HU (+ the muzzle\'s 20)', Z.arcs === 1 && Z.drawn === 0 && Math.abs(Z.buffers.apos[(TASER.segs - 1) * 12 + 8] + TASER.reach + 20 * HU) < .2, Z.buffers.apos[(TASER.segs - 1) * 12 + 8]);
  Z.clear(); cam.position.set(0, 9, 1200 * HU); cam.updateMatrixWorld(); Z.arc(0, 9, 0, 0, 9, -15, 0, 1); Z.update(.016); ok('past 1000 HU: not drawn, still timed', Z.arcs === 1 && Z.arcQuads === 0); cam.position.set(0, 9, 5); cam.updateMatrixWorld();
  Z.clear(); for (let i = 0; i < ARCS + 2; i++) Z.arc(0, 9, 0, i, 9, -15); ok(`a full pool (${ARCS}) takes the oldest`, Z.arcs === ARCS);
  if (globalThis.gc) { Z.clear(); for (let i = 0; i < 300; i++) { Z.update(1 / 120); if (Z.arcs < 3) Z.arc(0, 9, 0, 0, 9, -15, 0, 1); } gc(); const h0 = process.memoryUsage().heapUsed; for (let i = 0; i < 30000; i++) { Z.update(1 / 120); if (Z.arcs < 3) Z.arc(0, 9, 0, 0, 9, -15, 0, 1); } gc(); const h1 = process.memoryUsage().heapUsed;
    ok('arcs: update() + arc() allocate nothing per frame (heap flat over 30 000 frames: even 8 bytes a frame would be 240 KB)', h1 - h0 < 160 * 1024, h1 - h0); /* (the margin: the page modules' own background loads settling meanwhile) */ } else console.log('  (run with --expose-gc for the allocation check)'); }

// ── 5. fun-pistol (others' Zeus) and gd-gunfx ──
{ const { createPistolEffects } = await import('../dist/fun-pistol.js'), { fxOf } = await import('../dist/gd-gunfx.js'); const cam = new THREE.PerspectiveCamera(74, 1.6, .1, 1000); cam.position.set(0, 9, 5);
  const sc5 = new THREE.Scene(), fx = createPistolEffects(sc5, { camera: () => cam, trace: (o, d, src, nn) => ({ t: 300, flesh: false, n: null, mat: null }) }), o = new THREE.Vector3(0, 9, 0), d = new THREE.Vector3(0, 0, -1);
  fx.shoot(o, d, { id: 'zeus', dirs: [d], src: 'x', n: 1 }); fx.update(.016);
  ok('another player\'s Zeus: its arcs, not a bullet streak (the look flag fun-pistol lacked)', fx.tracers.arcs === 1 && fx.tracers.drawn === 0);
  { let L = null; sc5.traverse(o => { if (o.isPointLight) L = o; }); ok('…its muzzle light CS2\'s blue (89, 105, 255)', L && L.color.getHex() === 0x5969ff, L?.color.getHex().toString(16)); }
  const z = fxOf('zeus'); ok('gd-gunfx: the Zeus\'s own blue glow, no shell case', z.family === 'taser' && z.shell === null && z.flash[0].c0[2] === 255 && z.flash[0].c0[0] === 89); }

// ── 6. sounds ──
{ const S = await import('../dist/gd-sounds.js'), E = S.EVENTS;
  ok('CS2\'s taser events named (Single → its child Charging, delay .25 for our stand-in)', E['gun.zeus.fire'].with === 'gun.zeus.charging' && E['gun.zeus.charging'].cs === 'Weapon_Taser.Charging' && E['gun.zeus.charging'].pd === .25);
  ok('…Hit, ChargeReady + its Zap (yours only), ChargeNotReady + its Empty click (yours only), Player.DeathTaser', E['gun.zeus.hit'].cs === 'Weapon_Taser.Hit' && E['gun.zeus.ready'].cs === 'Weapon_Taser.ChargeReady' && E['gun.zeus.ready'].with === 'gun.zeus.ready.zap' && E['gun.zeus.ready'].cat === 'own'
    && E['gun.zeus.notready'].cs === 'Weapon_Taser.ChargeNotReady' && E['gun.zeus.notready.empty'].cs === 'Weapon_Taser.ChargeNotReady_Empty' && E['gun.zeus.notready'].cat === 'own' && E['player.death.taser'].cs === 'Player.DeathTaser');
  ok('our synthesized stand-ins for each (CS2\'s files only from the user\'s install)', ['zeus.charge', 'zeus.hit', 'zeus.ready', 'zeus.notready'].every(k => S.SYNTH_KINDS.includes(k) && S.synthSamples(k) instanceof Float32Array) && E['gun.zeus.charging'].syn === 'zeus.charge' && E['gun.zeus.hit'].syn === 'zeus.hit');
  const heard = []; const { createHitFeedback } = await import('../dist/gd-hit-feedback.js'); const bl = [], G = { combat: { bl } };
  const F = createHitFeedback({ parent: new El(), hit: () => {}, hurt: () => {}, zap: (at, k) => heard.push([at.x, at.y, at.z, k]), frame: out => { out.fx = 0; out.fz = -1; return out; } });
  F.update(G, 'me', 1000); bl.push({ i: 1, at: 1000, v: 'bo', s: 'ann', z: 'chest', w: 'zeus', k: true, p: [1, 2, 3] }, { i: 2, at: 1000, v: 'bo', s: 'ann', z: 'chest', w: 'ak', p: [4, 5, 6] }); F.update(G, 'me', 1010);
  ok('a Zeus record: its hit (and, killed, the taser death) where it landed — a gun\'s record not', J(heard) === J([[1, 2, 3, true]]) && F.stats.zaps === 1, J(heard)); }

// ── 7. the importer (static: Valve's files stay on the user's computer) ──
{ const b = readFileSync(new URL('../tools/cs2-fp/build_set.py', import.meta.url), 'utf8'), x = readFileSync(new URL('../tools/cs2-fp/export_missing.py', import.meta.url), 'utf8');
  ok('build_set.py: a *chargemeter* material gets the cs2_taser_meter slot — unlit, clamped, --meter-tex', /'chargemeter' in old: return meter_mat\(\)/.test(b) && /KHR_materials_unlit/.test(b) && /33071/.test(b) && /--meter-tex/.test(b));
  ok('export_missing.py: the Zeus set takes CS2\'s numerals picture (taser_numerals_color), never as the gun\'s colour', /def meter_png/.test(x) && /weapon_pist_taser_chargemeter\.vmat_c/.test(x) && /'numerals' not in f/.test(x) && /'--meter-tex'/.test(x)); }

console.log(`PASS: gd-zeus · ${n} checks (the host's 30 s recharge, dry clicks, refunds, new rounds, practice; the Zeus held after its shot, 120 HU, sync; CS2's chargemeter; two blue wires + glow + sparks, culled, allocation-free; others' Zeus in third person; no shell; CS2's taser sounds and our stand-ins; the importer's meter slot)`);
