// Global Defensive 1.9.4 AGENTS · a CS2 agent stands up from its death ragdoll in its animated pose, not in pieces of the
// rest pose. three.js's AnimationMixer writes a bone only when its blended value changes; the ragdoll gave its driven
// bones back their REST pose when the player respawned, so every bone whose clip value had not changed since the death
// (a still hold: the arms, the hips, the gun bone) stayed in the rest pose — the right forearm bent back, the body off
// its feet, the gun hanging, and the host's hit boxes (posed from the hold) no longer on the drawn head. Now the ragdoll
// gives back the pose the body had when it fell (gd-ragdoll.js read / restore), which is the mixer's own last write.
// CI: a small skeleton with CS2's bone names held by a static clip (as cs2-agents holds a gun), its rig (agentRig), a real
// fall (startRagdoll / updateRagdoll on flat ground), the respawn (stopRagdoll), then the mixer runs on: every bone must be
// back where the clip holds it.   node tests/gd-ragdoll-respawn.mjs
globalThis.self ??= globalThis;
const THREE = await import('../dist/three.module.js'), R = await import('../dist/gd-ragdoll.js');
let n = 0, ok = 0; const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d === '' ? '' : ' · ' + d)); };
// A CS2-named skeleton (y up, facing +z; units ≈ inches as the agents' bones): pelvis → spine_0..3 → neck_0 → head_0; clavicles → arms → hands; legs.
const B = {}, mk = (name, parent, x, y, z) => { const b = new THREE.Bone(); b.name = name; b.position.set(x, y, z); (parent ? B[parent] : null)?.add(b); B[name] = b; return b; };
mk('root_motion', null, 0, 0, 0); mk('pelvis', 'root_motion', 0, 38, 0); mk('spine_0', 'pelvis', 0, 3, 0); mk('spine_1', 'spine_0', 0, 4, 0); mk('spine_2', 'spine_1', 0, 4, 0); mk('spine_3', 'spine_2', 0, 4, 0); mk('neck_0', 'spine_3', 0, 4, 0); mk('head_0', 'neck_0', 0, 4, 0);
for (const [s, k] of [['l', 1], ['r', -1]]) { mk('clavicle_' + s, 'spine_3', k * 2, 2, 0); mk('arm_upper_' + s, 'clavicle_' + s, k * 5, 0, 0); mk('arm_lower_' + s, 'arm_upper_' + s, k * 11, 0, 0); mk('hand_' + s, 'arm_lower_' + s, k * 10, 0, 0); mk('finger_' + s, 'hand_' + s, k * 3, 0, 0);
  mk('leg_upper_' + s, 'pelvis', k * 4, -2, 0); mk('leg_lower_' + s, 'leg_upper_' + s, 0, -17, 0); mk('ankle_' + s, 'leg_lower_' + s, 0, -17, 0); mk('ball_' + s, 'ankle_' + s, 0, -2, 4); }
const body = new THREE.Group(), holder = new THREE.Group(); body.add(B.root_motion); holder.scale.setScalar(2.54 / 16.5); holder.add(body); holder.updateMatrixWorld(true);
// The hold: a static clip (one key) — the gun shouldered: arms forward and bent, the hips turned and lowered, knees bent.
const q = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z)).toArray(), tracks = [];
const HOLD = { pelvis: q(0, .35, 0), spine_1: q(.1, -.2, 0), arm_upper_r: q(0, -1.1, -.9), arm_lower_r: q(0, -1.6, 0), hand_r: q(.3, 0, .2), arm_upper_l: q(0, 1.2, .7), arm_lower_l: q(0, .9, 0), hand_l: q(-.2, 0, 0), leg_upper_l: q(-.3, 0, 0), leg_lower_l: q(.5, 0, 0), leg_upper_r: q(-.2, 0, 0), leg_lower_r: q(.4, 0, 0), head_0: q(-.1, .2, 0) };
for (const [b, v] of Object.entries(HOLD)) tracks.push(new THREE.QuaternionKeyframeTrack(b + '.quaternion', [0], v));
tracks.push(new THREE.VectorKeyframeTrack('pelvis.position', [0], [1.5, 35, -.8]));
const mixer = new THREE.AnimationMixer(body), act = mixer.clipAction(new THREE.AnimationClip('hold', 1, tracks)); act.play(); act.timeScale = 0;
const world = () => { holder.updateMatrixWorld(true); const m = new Map(); body.traverse(o => { if (o.isBone) m.set(o.name, o.getWorldPosition(new THREE.Vector3())); }); return m; };
let T = 1e6; R.setRagdollWorld({ world: () => R.FLAT, hostNow: () => T, quality: () => 'High', game: () => null });
// the rig made with the agent, before it is animated (cs2-agents makeAgent): its bones in the rest pose then
const rig = R.agentRig(body, 'ct', {}, THREE); check('a rig is made for the CS2-named skeleton (ours: no CS2 ragdoll imported here)', !!rig);
for (let i = 0; i < 10; i++) mixer.update(1 / 60); const held = world();
// The death: the ragdoll takes the body (the mixer is not run while it lies: cs2-agents returns before the animator).
const started = R.startRagdoll(rig, null, 0, 0, 0, null); let moved = 0; for (let i = 0; i < 90; i++) { T += 1000 / 60; R.ragdollFrame(); if (R.updateRagdoll(rig)) moved++; }
const lying = world(); let fell = 0; for (const [k, p] of lying) fell = Math.max(fell, p.distanceTo(held.get(k)));
check('the body falls (the ragdoll moved its bones)', started && fell > 1, `started ${started}, ${moved} frames posed, a bone ${fell.toFixed(2)} u from the hold`);
// The respawn: the ragdoll lets go, the animation runs on with the same still hold.
R.stopRagdoll(rig); for (let i = 0; i < 30; i++) mixer.update(1 / 60);
const up = world(); let worst = 0, wn = ''; for (const [k, p] of up) { const d = p.distanceTo(held.get(k)); if (d > worst) { worst = d; wn = k; } }
check('respawned: every bone is back in the clip\'s hold (none left in the rest pose)', worst < 1e-4, `worst ${wn} ${worst.toFixed(4)} u off`);
// A second death and respawn: the same.
R.startRagdoll(rig, null, 1, 0, 0, null); for (let i = 0; i < 60; i++) { T += 1000 / 60; R.ragdollFrame(); R.updateRagdoll(rig); } R.stopRagdoll(rig); for (let i = 0; i < 5; i++) mixer.update(1 / 60);
let w2 = 0; for (const [k, p] of world()) w2 = Math.max(w2, p.distanceTo(held.get(k))); check('a second death and respawn: back in the hold too', w2 < 1e-4, w2.toFixed(4) + ' u');

// Part 2 (skipped without the CS2 agents in user-assets or GD_ASSETS_DIR): CS2's own agents through cs2-agents.js — each side
// with a rifle, the new MAG-7 / Sawed-Off holds, a pistol, a knife: alive, killed (the ragdoll falls), respawned and stood
// still — every bone where a fresh agent's are, and the host's head capsule (gd-hitboxes) on the drawn head.
const { existsSync, readFileSync } = await import('node:fs'), path = await import('node:path');
const ROOT = [process.env.GD_ASSETS_DIR, 'user-assets'].filter(Boolean).find(r => existsSync(path.join(r, 'manifest.json')));
const MAN = ROOT ? JSON.parse(readFileSync(path.join(ROOT, 'manifest.json'), 'utf8')).models || {} : {};
if (!ROOT || !MAN.agents?.ct || !MAN.agentAnims || !MAN.hitboxes?.file || !existsSync(path.join(ROOT, MAN.agents.ct.file))) console.log('SKIP (part 2): no CS2 agents on this computer');
else { globalThis.createImageBitmap ??= async () => ({ width: 1, height: 1, close() {} }); { const w = console.warn; console.warn = (...a) => { if (!/PropertyBinding|ragdoll/.test(String(a[0]))) w(...a); }; }
  const CA = await import('../dist/cs2-agents.js'), H = await import('../dist/gd-hitboxes.js'), W = await import('../dist/weapons-data.js'), S = await import('../tools/import-cs2-sleeves.mjs'), { gltfLoader } = await import('../dist/gltf-loader.js');
  const parse = f => { const b = readFileSync(path.join(ROOT, f)); return new Promise((res, rej) => gltfLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '', res, rej)); };
  const jf = f => existsSync(path.join(ROOT, f)) ? JSON.parse(readFileSync(path.join(ROOT, f), 'utf8')) : null;
  const [ct, tt, anims] = await Promise.all([parse(MAN.agents.ct.file), parse(MAN.agents.t.file), parse(MAN.agentAnims.file)]);
  CA.useAgents({ ct: ct.scene, t: tt.scene }, anims.animations, { holds: jf('holds/holds.json'), clips: jf('holds/holds-clips.json') }); const HB = jf(MAN.hitboxes.file); H.useHitboxes(HB); const HU = W.HU;
  const AN = { on: true, gp: 0, vx: 0, vz: 0, ly: 0, air: false, lad: false }, bonesOf = a => { a.g.updateMatrixWorld(true); const m = new Map(); a.g.traverse(o => { if (o.isBone) m.set(o.name, o.getWorldPosition(new THREE.Vector3())); }); return m; };
  const headErr = (a, item, side) => { const drawn = S.hangBoxes(THREE, a, HB.raw[side].boxes), P = H.hitboxAnimPose(item, 0, side, AN, 0); let w = 0; for (let e = 0; e < 6; e += 3) w = Math.max(w, Math.hypot(P.caps[e] / HU - drawn[0][e], P.caps[e + 1] / HU - drawn[0][e + 1], P.caps[e + 2] / HU - drawn[0][e + 2])); return w; };
  let worst = 0, wAt = '', head = 0, n2 = 0;
  for (const side of ['ct', 't']) for (const item of ['ak', 'mag7', 'sawedoff', 'usps', 'knife']) { const st = dead => ({ speed: 0, crouch: false, duck: 0, aim: S.aimOf(W.weaponById, item), dead, pitch: 0, an: AN, timed: true });
    const f = CA.makeAgent({ name: 'F' }, side); f.setWeapon(item); for (let i = 0; i < 60; i++) f.update(1 / 60, st(false)); const ref = bonesOf(f); f.dispose();
    const a = CA.makeAgent({ name: 'A' }, side); a.setWeapon(item); for (let i = 0; i < 30; i++) a.update(1 / 60, st(false));
    for (let i = 0; i < 60; i++) { T += 1000 / 60; R.ragdollFrame(); a.update(1 / 60, st(true)); } for (let i = 0; i < 30; i++) a.update(1 / 60, st(false));
    for (const [k, p] of bonesOf(a)) { const d = p.distanceTo(ref.get(k)) / HU; if (d > worst) { worst = d; wAt = `${side} ${item} ${k}`; } } head = Math.max(head, headErr(a, item, side)); n2++; a.dispose(); }
  check(`CS2 agents killed and respawned (${n2}: both sides, rifle, MAG-7, Sawed-Off, pistol, knife): every bone where a fresh agent has it`, worst < .05, `worst ${wAt} ${worst.toFixed(2)} HU`);
  check('…and the host\'s head capsule sits on the drawn head (within 1 HU)', head < 1, head.toFixed(2) + ' HU');
  // Part 3: killed in other states (crouched, looking up, running, mid-reload, mid-shot, in the air) and back up into
  // others (crouched, looking down, walking): every bone where a never-killed agent fed the same states has it.
  const AX = x => ({ ...AN, ...x }), DIE = { crouched: { crouch: true, duck: 1 }, 'looking up': { pitch: -.6 }, running: { speed: 250, an: AX({ vx: 250 }) }, reloading: { act: 'reload', rlT: .3 }, shooting: { shT: .05 }, 'in the air': { an: AX({ air: true }) } };
  const BACK = { crouched: { crouch: true, duck: 1 }, 'looking down': { pitch: .5 }, walking: { speed: 120, an: AX({ vx: 120 }) } };
  let w3 = 0, w3At = '', n3 = 0;
  for (const side of ['ct', 't']) for (const item of ['ak', 'g3sg1', 'deagle', 'he']) for (const [dn, dx] of Object.entries(DIE)) for (const [bn, bx] of Object.entries(BACK)) {
    const st = x => ({ speed: 0, crouch: false, duck: 0, aim: S.aimOf(W.weaponById, item), dead: false, pitch: 0, an: AN, timed: true, ...x });
    const a = CA.makeAgent({ name: 'A' }, side); a.setWeapon(item); for (let i = 0; i < 30; i++) a.update(1 / 60, st(dx));
    for (let i = 0; i < 45; i++) { T += 1000 / 60; R.ragdollFrame(); a.update(1 / 60, st({ ...dx, dead: true })); }
    const f = CA.makeAgent({ name: 'F' }, side); f.setWeapon(item); for (let i = 0; i < 30; i++) { a.update(1 / 60, st(bx)); f.update(1 / 60, st(bx)); }
    const ref = bonesOf(f); for (const [k, p] of bonesOf(a)) { const d = p.distanceTo(ref.get(k)) / HU; if (d > w3) { w3 = d; w3At = `${side} ${item} killed ${dn}, back ${bn}: ${k}`; } } n3++; a.dispose(); f.dispose(); }
  check(`killed in other states and back up in others (${n3}): every bone where a never-killed agent has it`, w3 < .05, `worst ${w3At} ${w3.toFixed(2)} HU`);
  // Part 4 (round 5): killed while firing (the shot's clip, a knife's swing, playing at the death) and back next round with the
  // same or another item, the draw from the pose stream or none — the FIRST frame back must be a fresh agent's: the body is not
  // animated while it lies, so the last life's shot clip came back with it (a CT up with both arms out over his new FAMAS).
  let w4 = 0, w4At = '', n4 = 0, left = 0;
  for (const side of ['ct', 't']) for (const [died, back] of [['usps', 'famas'], ['famas', 'm4a1'], ['ak', 'ak'], ['glock', 'galil'], ['knife', 'usps'], ['awp', 'm4a1']]) for (const [mn, bx] of [['no draw', {}], ['drawing', { drT: 0 }], ['an old shot stamp', { shT: 4, shotAt: 1 }]]) {
    const st = (item, x) => ({ speed: 0, crouch: false, duck: 0, aim: S.aimOf(W.weaponById, item), dead: false, pitch: 0, an: AN, timed: true, ...x });
    const a = CA.makeAgent({ name: 'A' }, side); a.setWeapon(died); for (let i = 0; i < 30; i++) a.update(1 / 60, st(died));
    for (let i = 0; i < 6; i++) a.update(1 / 60, st(died, { shT: i / 60, shotAt: 1 }));
    for (let i = 0; i < 45; i++) { T += 1000 / 60; R.ragdollFrame(); a.update(1 / 60, st(died, { dead: true, shT: (6 + i) / 60, shotAt: 1 })); }
    a.setWeapon(back); a.update(1 / 60, st(back, bx)); if (a.clip && /shoot|swing/.test(a.clip)) left++;
    const f = CA.makeAgent({ name: 'F' }, side); f.setWeapon(back); f.update(1 / 60, st(back, bx));
    const ref = bonesOf(f); for (const [k, p] of bonesOf(a)) { const d = p.distanceTo(ref.get(k)) / HU; if (d > w4) { w4 = d; w4At = `${side} ${died} → ${back}, ${mn}: ${k}`; } } n4++; a.dispose(); f.dispose(); }
  check(`killed while firing and back next round (${n4}: USP-S, FAMAS, AK, Glock, knife, AWP; the same or another item; drawing or not): the first frame back is a fresh agent's — no shot clip left from the last life`, w4 < .05 && left === 0, `worst ${w4At} ${w4.toFixed(2)} HU, ${left} still playing the old shot`); }
console.log(`${ok}/${n} passed`); process.exit(ok === n ? 0 : 1);
