// Global Defensive · b13 plantdefuse + b14 defuse: CS2's rules for the planter and the defuser (dist/gd-bomb-rules.js and
// where they are used). The planter is forced into a crouch for the whole plant (CS:GO / CS2) — the view lowers, others see
// CS2's planting_crouch clip, and the host still puts the bomb on the floor. The defuser (b14 — the owner's list "What you
// can do while defusing", research gd-plans/b14/defuse/research.md): looks around inside CS2's cone (60° to keep, 45.57°
// to start, 62 HU, a line of sight past 36 HU — up to a 360° turn on top of the bomb), sparks when turning away cuts it,
// throws grenades (a pin pulled before E; the Mouse2 → Mouse1 → let go of Mouse2 full throw), scopes, reloads, switches,
// crouches (0.4×, CS:GO's duck-spam rule) — only shots wait, and a trigger held through the defuse fires the moment it
// ends. The host decides all of it. Run: node tests/gd-plant-defuse.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
let T = 1000; globalThis.performance = { now: () => T, mark() {}, measure() {}, getEntriesByName: () => [] };   // (weapons.js reads the page clock: a fake one)
const R = await import('../dist/gd-bomb-rules.js');
const { startArena, arenaApply, arenaTick } = await import('../dist/arena-logic.js');
const { DEFUSE, teamOf, DEFUSE_REACH, defuseTick } = await import('../dist/arena-defuse.js');
const { combatApply, poseFeet, arenaArsenalOf } = await import('../dist/combat-logic.js');
const { ARENA_MAPS } = await import('../dist/arena-maps.js');
const { ARENA } = await import('../dist/facility-layout.js');
const { EYE, weaponById, isFirearm, THROW } = await import('../dist/weapons-data.js');
const { powerOf, launch } = await import('../dist/arena-nades.js');

let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const near = (a, b, e, m) => { assert(Math.abs(a - b) <= e, `${m}: ${a} vs ${b}`); n++; };
const HU = 2.54 / 16.5, DUCK = 46.045 * HU, D2R = Math.PI / 180;

// 1. The pure rules.
near(R.DEFUSE_FIRE_DELAY_MS, 150, 0, 'a held trigger fires 150 ms after the defuse ends (live CS2 since 2025-10-15; b15)');
near(R.feetOfPose({ y: 20, crouched: true }), poseFeet({ y: 20, crouched: true }), 1e-9, 'feet = combat-logic poseFeet (crouched)');
near(R.feetOfPose({ y: 20 }), poseFeet({ y: 20 }), 1e-9, 'feet = poseFeet (standing)');
near(R.feetOfPose({ y: 20, fy: 3 }), 3, 0, 'the movement feet win');
const rd = { plant: { by: 'ann', start: 1000 }, defuse: { by: 'cy', start: 5000 } };
ok(R.plantDuck(rd, 'Ann', false) && R.plantDuck(null, 'Ann', true) && !R.plantDuck(rd, 'Cy', false), 'forced duck: the host plant yours, or the button held on a site — never a defuse');
ok(R.handsTied(rd, 'Cy', false) && R.handsTied({ phase: 'planted' }, 'Cy', true) && !R.handsTied(rd, 'Ann', false), 'defusing (the primary attack waits): E held at the bomb, or the host defuse yours');
ok(!R.handsTied({ phase: 'live' }, 'Cy', true) && !R.handsTied({ phase: 'over' }, 'Cy', true) && !R.handsTied(null, 'Cy', true), 'an E held with no bomb down counts for nothing');
ok(R.agentCrouch(rd, 'Ann', false) && !R.agentCrouch(rd, 'Cy', false) && R.agentCrouch(rd, 'Cy', true), 'third person: a planter always crouched, a defuser by his own crouch');
ok(R.agentAct(rd, 'Ann') === 'plant' && R.agentAct(rd, 'Cy') === 'defuse' && R.agentAct(rd, 'Bo') === null, 'acts');
ok(R.bombActRefusal(rd, 'Cy', 5000 + R.DEFUSE_ACT_GRACE_MS - 1) === null, 'a shot right at the press may still be on its way');
ok(/defusing/.test(R.bombActRefusal(rd, 'Cy', 6000)) && R.bombActRefusal(rd, 'Cy', 6000, 'throw') === null, 'shots refused while defusing, throws never (b14)');
ok(R.bombActRefusal(rd, 'Ann', 6000) === null, 'not the planter / others');
// (b15) The host's side of the 150 ms fire delay: it notes the defuse each tick; after the end it refuses a hit for
// DEFUSE_FIRE_DELAY_MS − DEFUSE_FIRE_SLACK_MS (100 ms) from the last moment it saw the defuse running.
{ const r2 = { phase: 'planted', defuse: { by: 'cy', start: 5000 } }; R.noteDefuse(r2, 7000); r2.defuse = null;
  ok(R.defuseEndedAgo(r2, 'Cy', 7040) === 40 && R.defuseEndedAgo(r2, 'Ann', 7040) === -1, 'the host knows how long ago Cy stopped defusing');
  ok(/right after defusing/.test(R.bombActRefusal(r2, 'Cy', 7000 + R.DEFUSE_FIRE_DELAY_MS - R.DEFUSE_FIRE_SLACK_MS - 1)) && R.bombActRefusal(r2, 'Cy', 7000 + R.DEFUSE_FIRE_DELAY_MS - R.DEFUSE_FIRE_SLACK_MS) === null, 'a hit sooner than 100 ms after the end is refused, then allowed');
  ok(R.bombActRefusal(r2, 'Cy', 7010, 'throw') === null && R.bombActRefusal(r2, 'Ann', 7010) === null, '…never a throw, never anyone else');
  r2.defuse = { by: 'cy', start: 7020 }; ok(R.bombActRefusal(r2, 'Cy', 7030) === null && R.defuseEndedAgo(r2, 'Cy', 7030) === -1, 'a new defuse: its own 120 ms press grace, not the after-delay');
  ok(R.defuseEndedAgo({ phase: 'planted' }, 'Cy', 1) === -1, 'a round never noted: nothing to refuse'); }
// The look test (SDK: 62 HU 2D, dot −0.7 start / −0.5 keep, LOS past 36 HU, the bomb point 3 HU up).
ok(R.DEFUSE_VIEW.maxHU === 62 && R.DEFUSE_VIEW.losHU === 36 && R.DEFUSE_VIEW.dotStart === -0.7 && R.DEFUSE_VIEW.dotKeep === -0.5 && R.DEFUSE_VIEW.upHU === 3 && R.DEFUSE_DUCK_MUL === 0.4, 'CS2 / SDK numbers');
const bomb0 = { x: 0, y: 0, z: 0 }, eyeAt = (hu, eye = 64.0626) => [0, eye * HU, hu * HU];   // (the eye hu units "south" (+z) of the bomb: looking at it is yaw 0)
const V = (hu, pitchDeg, yawDeg, phase = 'keep', los = null, eye) => { const e = eyeAt(hu, eye); return { ...R.defuseView(e[0], e[1], e[2], yawDeg * D2R, pitchDeg * D2R, bomb0, phase, los) }; };
ok([0, 90, 180, 270].every(y => V(1, -89, y).ok && V(5, -89, y).ok), 'on top of the bomb looking down: any yaw keeps it (a 360° turn)');
ok([0, 90, 180, 270].every(y => V(30, -75, y).ok) && !V(30, -40, 180).ok, '…within ~35 HU aiming ≥ 60° down any yaw keeps it; level-ish aim the other way does not');
ok(V(62, 10, 0).ok && !V(62, 20, 0).ok && V(62, 20, 0).why === 'cone', 'at 62 HU you can hold an angle 10° above the horizon, not 20° (the cone)');
ok(V(62, 0, 40).ok && !V(62, 0, 70).ok && V(62, -45, 70).ok, 'at 62 HU level aim: 40° off keeps, 70° off breaks; aimed down at the bomb 70° off still keeps (the further away, the more you scan)');
{ const pb = Math.atan2(-(64.0626 - 3), 40) / D2R, e50 = V(40, pb + 50, 0, 'start'), k50 = V(40, pb + 50, 0, 'keep');   // (aimed 50° above the bomb)
  ok(!e50.ok && e50.why === 'cone' && k50.ok, 'the bomb 50° off the crosshair: too far off to start (45.57°), still inside the keep cone (60°)'); }
ok(V(63, -45, 0).why === 'far' && !V(63, -45, 0).ok && V(61.9, -45, 0).ok, 'past 62 HU in 2D: too far');
ok(V(50, -50, 0, 'keep', () => false).why === 'los' && V(30, -60, 0, 'keep', () => false).ok, 'past 36 HU a blocked line breaks it; closer the line is not traced (SDK)');
ok(V(50, 5, 0, 'keep', null, 46.045).ok && V(50, 15, 0, 'keep', null, 46.045).ok && !V(50, 15, 0).ok, 'crouched (eye 46) the cone sits higher: 15° up at 50 HU keeps crouched, breaks standing');
ok(R.SPARK_EVENT === 'c4.spark', 'the spark event');

// 2. The host.
let seed = 7; Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const M = ARENA_MAPS.dust2, floor = (x, z) => M.nav ? M.nav.floorAt(x, z) || 0 : 0;
const at = ([x, z], crouched = false) => { const f = floor(x, z); return { x: ARENA.cx + x, y: (crouched ? DUCK : EYE) + f, z: ARENA.cz + z, yaw: 0, crouched, fy: f }; };
let t = 7e9; const g = { levels: {} }; startArena(g, { map: 'dust2', kind: 'defuse', bots: 0, freeze: 0 }, t); const d = g.combat.d;
const P = [{ name: 'Ann', id: 'pa', pose: at(M.t[0]) }, { name: 'Cy', id: 'pc', pose: at(M.ct[0]) }];
const pistolOf = nm => arenaArsenalOf(g, nm).find(id => isFirearm(weaponById(id)));
const tick = ms => { for (let i = 0; i < ms / 50; i++) { t += 50; arenaTick(g, P, .05, t); } };
tick(50); ok(teamOf(g, 'Ann') === 't' && teamOf(g, 'Cy') === 'ct', 'sides');
P[0].pose = at(M.t[0]); P[1].pose = at(M.ct[0]);
arenaApply(g, { type: 'buy-nade', kind: 'flash' }, 'Cy', P, t); arenaApply(g, { type: 'buy-nade', kind: 'smoke' }, 'Cy', P, t);
tick(DEFUSE.freezeMs + 100); ok(d.round.phase === 'live', 'live');
const sA = M.siteGoals?.A || M.sites.A.slice(0, 2), fA = floor(sA[0], sA[1]);
P[0].pose = at(sA, true);   // crouched (the forced duck), eye 46 HU over the floor
const cp = P[0].pose; ok(/Planting/.test(arenaApply(g, { type: 'plant', hold: true, x: cp.x, y: cp.y, z: cp.z, fy: cp.fy }, 'Ann', P, t)), 'a crouched planter plants');
near(d.round.plant.y, fA, .01, 'the bomb on the floor under a crouched planter (with fy)');
{ arenaApply(g, { type: 'plant', hold: false }, 'Ann', P, t); arenaApply(g, { type: 'plant', hold: true, x: cp.x, y: cp.y, z: cp.z, cr: true }, 'Ann', [{ ...P[0], pose: { ...cp, fy: undefined } }, P[1]], t);
  near(d.round.plant.y, fA, .01, 'and from the crouch flag alone (the eye 46 HU up, not 64)'); }
tick(DEFUSE.plantMs + 100); ok(d.round.phase === 'planted', 'planted'); near(d.round.planted.y, fA, .01, 'the planted bomb lies on the floor');
const b = d.round.planted, bp = { x: b.x, y: b.y + 3 * HU, z: b.z };
// a look at the bomb from (x, y, z): GD yaw / pitch
const lookAt = (p, yawOff = 0) => ({ yaw: Math.atan2(-(bp.x - p.x), -(bp.z - p.z)) + yawOff, pitch: Math.atan2(bp.y - p.y, Math.hypot(bp.x - p.x, bp.z - p.z)) });
const HD = (() => { for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, ux = Math.cos(a), uz = Math.sin(a); if ([1.5, 5, 9.3, 9.8].every(r => Math.abs(floor(b.x - ARENA.cx + ux * r, b.z - ARENA.cz + uz * r) - b.y) < .05)) return [ux, uz]; } return [1, 0]; })();   // (a heading from the bomb on its own floor)
const poseNear = (dx, crouched = false, yawOff = 0, pitchOv = null) => { const p = { ...at([b.x - ARENA.cx + dx * HD[0], b.z - ARENA.cz + dx * HD[1]], crouched), crouched }; const L = lookAt(p, yawOff); p.yaw = L.yaw; p.shot = { pitch: pitchOv ?? L.pitch }; return p; };
const press = (p, extra = {}) => arenaApply(g, { type: 'defuse', hold: true, x: p.x, y: p.y, z: p.z, fy: p.fy, yaw: p.yaw, pitch: p.shot.pitch, ...extra }, 'Cy', P, t);
const letGo = (why) => arenaApply(g, { type: 'defuse', hold: false, ...(why ? { why } : {}) }, 'Cy', P, t);
near(DEFUSE_REACH, 62 * HU, 1e-9, 'the host\'s reach is CS2\'s 62 HU (was 7 units, 45 HU)');
P[1].pose = poseNear(1.5, false, Math.PI, 0); assert.throws(() => press(P[1].pose), /Look at the bomb/); n++;
ok(!d.round.defuse, 'looking away: no defuse starts (the start cone)');
P[1].pose = poseNear(9.3); ok(/Defusing/.test(press(P[1].pose)), 'from 60 HU away (9.3 units — past b13\'s 7) looking at it: defusing'); letGo();
P[1].pose = poseNear(9.8); assert.throws(() => press(P[1].pose), /closer/); n++;
const q = P[1].pose = poseNear(1.5); ok(/Defusing/.test(press(q)), 'defusing');
tick(200);
// grenades: the host takes a defuser's throw, and the defuse runs on
ok(/Threw/.test(arenaApply(g, { type: 'throw', kind: 'flash', x: q.x, y: q.y, z: q.z, dx: 1, dy: 0, dz: 0 }, 'Cy', P, t)), 'a defuser throws (the host takes it — b14)');
ok(!g.arena.loadout.cy.nades.includes('flash') && d.round.defuse?.by === 'cy', '…the flashbang left the pocket, the defuse runs on (SDK: a throw never ends it)');
{ const th = arenaApply(g, { type: 'throw', kind: 'smoke', x: q.x, y: q.y, z: q.z, dx: 0, dy: 0, dz: 1, strength: .73 }, 'Cy', P, t); const nd = (g.combat.nades || []).find(x => x.kind === 'smoke');
  ok(/Threw/.test(th) && nd && nd.strength === .73 && d.round.defuse?.by === 'cy', `a strength between the names goes to the host as a number (CS2's m_flThrowStrength): ${nd?.strength}`); }
ok(powerOf(.73) === .73 && powerOf('medium') === .5 && powerOf('long') === 1 && powerOf('short') === 0 && powerOf(7) === 1 && powerOf(NaN) === 1, 'powerOf: names and numbers');
{ const L = s => { const v = launch({ dx: 0, dy: 0, dz: -1, strength: s }, 0, 0); return Math.hypot(v.vx, v.vy, v.vz); }; ok(L(.5) < L(.73) && L(.73) < L(1), 'a 0.73 throw flies between medium and full'); }
// shots / slashes still refused while defusing
assert.throws(() => combatApply(g, { type: 'hit', target: 'pa', weapon: pistolOf('Cy'), zone: 'chest', n: 1e6 + 1 }, 'Cy', P, 'pc', t), /defusing/); n++;
assert.throws(() => combatApply(g, { type: 'hit', target: 'pa', weapon: 'knife', zone: 'chest' }, 'Cy', P, 'pc', t), /defusing/); n++;
ok(d.round.defuse?.by === 'cy', 'refusals never cancel the defuse');
// looking around inside the cone, crouching: the defuse runs on (the host's tick reads the pose's look)
P[1].pose = { ...poseNear(1.5, false, Math.PI), shot: { pitch: -88 * D2R } }; tick(300); ok(d.round.defuse?.by === 'cy', 'turned 180° but looking straight down on top of the bomb: still defusing (360°)');
P[1].pose = poseNear(1.5, true); tick(300); ok(d.round.defuse?.by === 'cy', 'crouched mid-defuse (eye 46 HU): still defusing');
// turned away: the host cuts it and sparks
const sp0 = d.round.spark?.n || 0; P[1].pose = poseNear(1.5, false, Math.PI, 0); tick(100);
ok(!d.round.defuse && d.round.spark?.n === sp0 + 1 && d.round.spark.by === 'cy', 'turned away (level aim, the bomb behind): the host cuts the defuse and records the spark (CS2: cut short by spinning)');
// a plain let-go: no spark; the client's own look test let-go (why 'cone'): a spark
P[1].pose = poseNear(1.5); press(P[1].pose); tick(100); letGo(); ok(!d.round.defuse && d.round.spark.n === sp0 + 1, 'letting go of E: stopped, no spark');
press(P[1].pose); tick(100); letGo('cone'); ok(!d.round.defuse && d.round.spark.n === sp0 + 2, 'the client\'s own look test let go (why: cone): the spark');
// (b14 review) a defuser killed mid-defuse whose dead body's look (the death cam's free yaw / pitch — room.mjs keeps only its
// x / y / z) has turned away: the defuse ends with no spark (no players passed: the elimination check stays out of it) (CS2's spark is for a defuse "cut short due to player spinning")
{ P[1].pose = poseNear(1.5); press(P[1].pose); tick(200); const C = g.combat, down0 = C.down; C.down = { ...(down0 || {}), cy: { at: t } };
  const dead = poseNear(1.5, false, Math.PI, 0); defuseTick(g, [], t + 50, { hurtAll: () => {}, posOf: k => k === 'cy' ? dead : null, los: null });
  const killedNoSpark = !d.round.defuse && d.round.spark.n === sp0 + 2; C.down = down0;
  ok(killedNoSpark, 'killed mid-defuse, the dead body\'s look turned away: the defuse ends, no spark'); }
// the start the look of the press decides (a host copy a frame old turned away still lets it start), and the tick waits a moment
{ P[1].pose = poseNear(1.5, false, Math.PI, 0); const L = lookAt(P[1].pose); ok(/Defusing/.test(arenaApply(g, { type: 'defuse', hold: true, x: P[1].pose.x, y: P[1].pose.y, z: P[1].pose.z, fy: P[1].pose.fy, yaw: L.yaw, pitch: L.pitch }, 'Cy', P, t)), 'the press\'s own look starts it (the host\'s copy is older)');
  P[1].pose = poseNear(1.5); tick(400); ok(d.round.defuse?.by === 'cy', '…and the host\'s copy catching up keeps it'); letGo(); }
// a pose with no look (old saves, scripted tests, bots): no look test
{ const p = at([b.x - ARENA.cx + 1.5, b.z - ARENA.cz]); P[1].pose = p; ok(/Defusing/.test(arenaApply(g, { type: 'defuse', hold: true, x: p.x, y: p.y, z: p.z, fy: p.fy }, 'Cy', P, t)), 'no look anywhere: no look test (b13 behaviour)'); tick(200); ok(d.round.defuse?.by === 'cy', '…and the tick keeps it'); letGo(); }

// 3. A defusing bot holds fire (it no longer shoots, strafes and so breaks off its own defuse) — and skips the look test.
{ let t2 = 8e9; const g2 = { levels: {} }; startArena(g2, { map: 'dust2', kind: 'defuse', bots: 0, freeze: 0 }, t2); const d2 = g2.combat.d;
  const P2 = [{ name: 'Tee', id: 'pt', pose: at(M.t[0]) }]; arenaTick(g2, P2, .05, t2 += 50);
  arenaApply(g2, { type: 'add-bot' }, 'Tee', P2, t2); for (let i = 0; i < 4; i++) arenaTick(g2, P2, .05, t2 += 50);
  const bot = g2.arena.bots[0], bk = bot.name.toLowerCase(); d2.teams[bk] = 'ct'; d2.teams.tee = 't';
  for (let i = 0; i < 120 && d2.round.phase !== 'live'; i++) arenaTick(g2, P2, .05, t2 += 50);
  const f = floor(sA[0], sA[1]); bot.x = ARENA.cx + sA[0]; bot.z = ARENA.cz + sA[1]; bot.y = f; bot.path = null; bot.weapon ||= 'usps'; bot.ammo = 12;
  d2.round.phase = 'planted'; d2.bomb.carrier = null; d2.round.planted = { x: bot.x + 1, z: bot.z, y: f, site: 'A', at: t2, explodeAt: t2 + 40000, by: 'tee' };
  d2.round.defuse = { by: bk, start: t2, ms: DEFUSE.defuseMs, x: bot.x, z: bot.z };
  P2[0].pose = { ...at([sA[0] + 12, sA[1]]), yaw: Math.PI / 2 };   // a Terrorist in plain view, 12 units away
  const s0 = bot.shotN || 0, x0 = bot.x, z0 = bot.z; for (let i = 0; i < 40; i++) arenaTick(g2, P2, .05, t2 += 50);
  ok((bot.shotN || 0) === s0, `a defusing bot fires nothing (${(bot.shotN || 0) - s0} shots)`);
  ok(Math.hypot(bot.x - x0, bot.z - z0) < .01 && d2.round.defuse?.by === bk && !d2.round.spark, 'and stays on the bomb, still defusing, no spark (bots skip the look test — SDK)'); }

// 4. weapons.js while defusing (a fake clock; `tied` = lab.js's "defusing now")
{ const THREE = await import('../dist/three.module.js'); const { createWeapons } = await import('../dist/weapons.js');
  let tied = false; const rig = (id, own = [id]) => { const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(74, 1.6, .1, 1000); scene.add(camera); const thrown = [], shots = [];
    const W = createWeapons({ scene, camera, effects: { shoot() {}, shootAt() {} }, arsenal: () => own, report: r => shots.push(r), canFire: () => true, targets: () => [], aim: () => ({ pitch: -.3, yaw: .4 }), move: () => ({ speed: 0, max: 245 * HU, onGround: true, landedAgo: 9, ducked: false }), throwNade: (k, strength, rel) => thrown.push({ k, strength, rel }), tied: () => tied });
    W.equip(id); T += (weaponById(id).deployMs || 1000) + 50; W.update(.016); return { W, thrown, shots }; };
  const frames = (W, ms) => { for (let left = ms; left > 0; left -= 7) { T += 7; W.update(.007); } };
  // a pin pulled before E: thrown on its release mid-defuse
  { tied = false; const { W, thrown } = rig('flash'); W.button(0, true); frames(W, THROW.primeMs + 40); tied = true; frames(W, 300); ok(W.nade.state === 'held', 'a pin pulled before E stays out when the defuse starts');
    W.button(0, false); frames(W, 50); ok(thrown.length === 1 && thrown[0].strength === 'long', `…and its release throws mid-defuse, full (${JSON.stringify(thrown[0]?.strength)})`); tied = false; }
  // mid-defuse: Mouse1 alone pulls nothing; Mouse2 → Mouse1 → let go of Mouse2 → full; let go of Mouse1 throws
  { tied = true; const { W, thrown } = rig('flash'); W.button(0, true); frames(W, 600); ok(W.nade.state === 'idle' && thrown.length === 0, 'defusing: Mouse1 pulls no pin (SDK: the primary attack waits)');
    W.button(2, true); frames(W, 50); ok(W.nade.state === 'idle', '…and while Mouse1 is held Mouse2 does nothing either (ItemPostFrame else-if)'); W.button(2, false); W.button(0, false); frames(W, 50);
    W.button(2, true); frames(W, 20); ok(W.nade.state === 'priming' && W.nade.s === 0, 'Mouse2 pulls the pin mid-defuse (strength 0: underhand)');
    W.button(0, true); frames(W, THROW.primeMs + 400); near(W.nade.s, .5, 1e-9, 'Mouse1 added: towards medium at 1.3/s (both held = 0.5)');
    W.button(2, false); frames(W, 200); ok(W.nade.s > .5 && W.nade.s < 1 && thrown.length === 0, `Mouse2 let go: no throw yet (Mouse1 still down), the strength climbs (${W.nade.s.toFixed(3)})`);
    frames(W, 250); near(W.nade.s, 1, 1e-9, '…full 0.385 s after medium (0.5 / 1.3)'); W.button(0, false); frames(W, 30);
    ok(thrown.length === 1 && thrown[0].strength === 'long' && tied, `let go of Mouse1: a full throw, mid-defuse (${JSON.stringify(thrown[0]?.strength)})`); tied = false; }
  { tied = true; const { W, thrown } = rig('flash'); W.button(2, true); frames(W, THROW.primeMs + 40); W.button(0, true); frames(W, 100); W.button(2, false); W.button(0, false); frames(W, 30);
    ok(thrown.length === 1 && typeof thrown[0].strength === 'number' && thrown[0].strength > 0 && thrown[0].strength < .5, `…let go quickly: the strength reached (${thrown[0]?.strength}) — CS2's continuous strength`); tied = false; }
  { tied = false; const { W, thrown } = rig('flash'); W.button(0, true); W.button(2, true); frames(W, THROW.primeMs + 60); W.button(0, false); W.button(2, false); frames(W, 30);
    ok(thrown.length === 1 && thrown[0].strength === 'medium', `not defusing: both held and let go together = medium (${JSON.stringify(thrown[0]?.strength)})`); }
  // a Mouse1 held through the defuse pulls the pin as it ends
  { tied = true; const { W } = rig('flash'); W.button(0, true); frames(W, 300); ok(W.nade.state === 'idle', 'Mouse1 held while defusing: no pin'); tied = false; frames(W, 20); ok(W.nade.state === 'priming', '…the defuse ends with it still held: the pin comes out then'); W.button(0, false); frames(W, 600); }
  // snipers: scope in while defusing; a held trigger fires 150 ms after the defuse ends (b15)
  for (const id of ['sniper', 'ssg08', 'aug']) { tied = true; const { W } = rig(id), s0 = W.shots; W.button(2, true); W.button(2, false); frames(W, 50); ok(W.scope === 1, `${id}: scoped in while defusing (the owner's list; SDK: no defuse check)`);
    W.button(0, true); frames(W, 400); ok(W.shots === s0, `${id}: Mouse1 held mid-defuse — no shot yet`); tied = false; T += 7; W.update(.007);
    ok(W.shots === s0, `${id}: let go of E (or the defuse done) — not on that frame (b15: live CS2's 150 ms)`); frames(W, 133); ok(W.shots === s0, `${id}: …nor 140 ms after`);
    frames(W, 21); ok(W.shots === s0 + 1, `${id}: the held trigger fires once 150 ms have passed (${W.shots - s0})`); W.button(0, false); frames(W, 200); }
  { tied = true; const { W } = rig('ak'), s0 = W.shots; W.button(0, true); frames(W, 100); W.button(0, false); tied = false; frames(W, 200); ok(W.shots === s0, 'a click let go before the defuse ends fires nothing after (SDK)'); }
  { tied = true; const { W } = rig('deagle'); W.setAmmo?.('deagle', [2, 35]); ok(W.reload() === true, 'reload while defusing (SDK, thespike.gg)'); tied = false; }
  { tied = true; const { W } = rig('revolver'), s0 = W.shots; W.button(2, true); frames(W, 300); W.button(2, false); frames(W, 50); ok(W.shots === s0, 'the R8\'s fan (alt-fire) stays refused while defusing (SDK, the guide\'s "not the R8")'); tied = false; }
  { tied = true; const { W } = rig('ak', ['ak', 'deagle', 'knife']); ok(W.equip('deagle')?.id === 'deagle', 'switch weapons while defusing (SDK Weapon_CanSwitchTo)'); tied = false; } }

// 5. The movement: crouching while defusing at 0.4×; the duck-spam rule.
{ const { createMoveState, moveStep, DUCK } = await import('../dist/arena-move.js'); const open = { boxes: [], bounds: null };
  const run = (defusing) => { const s = createMoveState(0); s.x = 0; s.z = 0; let k = 0; const I = { wish: [0, 0], weapon: 'knife', duck: true, defusing }; while (!s.ducked && k < 300) { moveStep(s, I, open, 1 / 128); k++; } return k; };
  ok(run(false) === 16 && run(true) === 40 && DUCK.defuse === .4, `a fresh crouch: 16 ticks; defusing 40 (0.4× — SDK) · ${run(false)} / ${run(true)}`); }

// 6. The client wiring (source checks: the browser test drives it for real — tests/browser/gd-plant-defuse-lan-e2e.mjs).
const lab = readFileSync(new URL('../dist/lab.js', import.meta.url), 'utf8'), wp = readFileSync(new URL('../dist/weapons.js', import.meta.url), 'utf8');
const mp = readFileSync(new URL('../dist/multiplayer.js', import.meta.url), 'utf8'), ag = readFileSync(new URL('../dist/cs2-agents.js', import.meta.url), 'utf8'), ui = readFileSync(new URL('../dist/arena-ui.js', import.meta.url), 'utf8');
const nd = readFileSync(new URL('../dist/arena-nades.js', import.meta.url), 'utf8'), snd = readFileSync(new URL('../dist/gd-sounds.js', import.meta.url), 'utf8');
ok(/I\.duck=[^;]*plantDuck\(dz,mk,/.test(lab), 'lab.js: the planter is forced to duck (movement input)');
ok(!/if\(tiedHands\(\)\)return;/.test(lab) && !/slot\(\[1-9\]\|10\)\$\/\.test\(k\)&&tiedHands\(\)/.test(lab) && !/k==='reload'&&pistol\.equipped&&!\(inArena\(\)&&tiedHands\(\)\)/.test(lab), 'lab.js: no b13 refusals of the mouse, switching or reload while defusing');
ok(!/defusing=true;pistol\.cancelUtility/.test(lab), 'lab.js: E at the bomb no longer lets go of a primed grenade');
ok(/tied:\(\)=>inArena\(\)&&tiedHands\(\)/.test(lab) && /I\.defusing=defusing\|\|dz\?\.defuse\?\.by===mk/.test(lab), 'lab.js: weapons.js knows "defusing" (the primary attack waits); the movement ducks at 0.4×');
ok(/defuseLookFrame\(\);const dz=/.test(lab) && /bombLook\('keep'\)/.test(lab) && /defuseHold\(false,null,'cone'\)/.test(lab) && /arenaUI\?\.nearBomb\(\)&&bombLook\('start'\)/.test(lab), 'lab.js: the look test each frame (out of the cone → let go with why cone) and at the press');
ok(lab.includes('notify(BOMB_MSG.plantGround)') && lab.includes('notify(BOMB_MSG.defuseGround)'), 'lab.js: on the ground only (CS2 messages)');
ok(!/defHide/.test(wp) && !/view\.visible = false;   \/\/ \(b5 anim: holstered/.test(wp), 'weapons.js: the weapon is not lowered or hidden while defusing');
ok(/btn === 2 && on && busy\(\) && \(current\.revolver \|\| current\.kind === 'knife'\)\) return/.test(wp), 'weapons.js: scoping works while defusing; the R8 fan and the knife stab stay refused');
ok(/if \(current\) syncDefuse\(\);/.test(wp), 'weapons.js: the defuse\'s end is seen before the trigger (a held trigger fires that frame)');
ok(/yaw: L\.yaw, pitch: L\.pitch/.test(ui) && /DEFUSE_REACH/.test(ui) && /gdPlay\('c4\.spark'/.test(ui), 'arena-ui.js: the look goes with the press; CS2\'s reach; the spark at the bomb');
ok(!/bombActRefusal/.test(nd), 'arena-nades.js: no throw refusal while defusing');
ok(/E\('c4\.spark', 'DoSpark'/.test(snd), 'gd-sounds.js: CS2\'s DoSpark');
ok(/crouch:m\.crouch\|\|\(kneel&&rr\.plant\?\.by===rk\)/.test(mp), 'multiplayer.js: a planter crouched, a defuser by his own crouch');
ok(/PLANT_CLIP = 'c4\/plant_crouch'/.test(ag) && /act === 'plant'\) \{ if \(plT < 0\) play\(PLANT_CLIP, true\); \}/.test(ag) && /if \(plT >= 0\) synced\(PLANT_CLIP, true, plT, dt\)/.test(ag), 'cs2-agents.js: CS2 planting_crouch clip (1.9.4: held at the round\'s plant moment, plT)');
ok(/defChain = \(lastAct === 'defuse' \|\| outK < 1\) && !!oneName\?\.startsWith\('defuse\/'\)/.test(ag) && /else if \(defChain\) \{ play\(cr > \.5 \? 'defuse\/loop_crouch' : 'defuse\/loop', true\); oneT = \.08; \}/.test(ag), 'cs2-agents.js: the defuse loop repeats while the defuse runs');
ok(/defChain \? 1 : \(D - oneT\) \/ \.15/.test(ag), 'cs2-agents.js: no fade between enter / loop / loop');
ok(/\(prevAct === 'defuse' \|\| prevAct === 'plant'\) && one && oneName && .{0,40}oneT = Math\.max\(oneT, oneD - \.15\)/.test(ag), 'cs2-agents.js: a plant / defuse that ends lets go of its clip in 0.15 s');
ok(/const pw = lastAct === 'defuse' \? pitch : pitch \* \(1 - fw\);/.test(ag) && /Math\.abs\(pw\) > 1e-3/.test(ag), 'cs2-agents.js: aim pitch stays on over the defuse clip (1.9.4: faded, not dropped, as a plant takes the whole body)');
console.log(`PASS: gd-plant-defuse · ${n} checks (planter: forced duck + the bomb on the floor; defuser — CS2's look cone (360° on top, more room further away, 62 HU, LOS), the host's cut + spark, throws mid-defuse (pin before E, Mouse2→Mouse1→let go full), continuous strength to the host, scope + held trigger fires 150 ms after the end (host refuses hits sooner), reload, switch, crouch 0.4× + duck-spam; shots still refused; bots hold fire; client wiring)`);
