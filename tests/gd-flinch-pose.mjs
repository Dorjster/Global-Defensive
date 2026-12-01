// 1.9.4 AGENTS (final round) — the hit flinch on the hit capsules (dist/gd-flinch-pose.js, dist/gd-hitboxes.js flGroups,
// dist/combat-logic.js traceShot, dist/lab.js shootTargets, dist/multiplayer.js).
// A body hit in the last 0.3 s is drawn flinching (gd-flinch.js: a headshot snaps the head back, a body shot jolts the
// chest). Until this round the capsules kept their pose: for ~0.15 s after a head shot that did not kill, the drawn head
// stood 3–7 HU from its 4.3 HU capsule — a second bullet at the drawn head's far edge missed. Now the capsules take the
// same turns, on the shooter's page and on the host.
// Part 1 needs no CS2 files (CI): the numbers are flinchOf's; a made-up set flinches as computed by hand; rayHit and the
// host's traceShot hit the flinched head; the host takes only a moment and a record number from the shooter.
// Part 2 (skipped without the CS2 agents and a hit box file in user-assets or GD_ASSETS_DIR): the capsules against the
// agent cs2-agents itself draws while it flinches.
//   node tests/gd-flinch-pose.mjs
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
globalThis.self ??= globalThis; globalThis.createImageBitmap ??= async () => ({ width: 1, height: 1, close() {} });
{ const w = console.warn; console.warn = (...a) => { if (!/PropertyBinding|ragdoll/.test(String(a[0]))) w(...a); }; }
const FP = await import('../dist/gd-flinch-pose.js'), H = await import('../dist/gd-hitboxes.js'), A = await import('../dist/gd-agent-anim.js'), W = await import('../dist/weapons-data.js');
const { HU, EYE_STAND } = A, { flinchAt, flinchPoseBuf, flinchTop } = FP;
let pass = 0, fail = 0; const check = (name, ok, info = '') => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + name + (info !== '' ? ' · ' + info : '')); };
const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
let seed = 77; const rnd = () => (seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296;

// ── Part 1 ──
// 1. The same numbers as the drawn flinch (gd-flinch.js flinchOf), from the same records.
const RG = await import('../dist/gd-ragdoll.js'), FL = await import('../dist/gd-flinch.js'), THREE = await import('../dist/three.module.js');
const G = { combat: { bl: [] } }; let NOW = 5e6; RG.setRagdollWorld({ hostNow: () => NOW, game: () => G, world: () => null, quality: () => 'Low' });
{ let same = 0, on = 0, n = 0, worst = 0; const at = new THREE.Group(), fo = FL.flinchBuf(), fb = flinchPoseBuf();
  for (let i = 0; i < 300; i++) { NOW += 1000; const L = []; for (let h = 0, nh = Math.floor(rnd() * 5); h < nh; h++) { const a = rnd() * 6.28; L.push({ i: NOW - 500 + h, at: NOW - Math.floor(rnd() * 450), v: rnd() < .7 ? 'vic' : 'other', z: ['head', 'chest', 'stomach', 'legs', 'arm'][Math.floor(rnd() * 5)], d: rnd() * 120, p: [rnd() * 4, 8, rnd() * 4], r: [Math.cos(a), rnd() - .5, Math.sin(a)], ...(rnd() < .1 ? { k: 1 } : {}) }); }
    L.sort((x, y) => x.at - y.at); G.combat.bl = L; at.position.set(rnd() * 3, 0, rnd() * 3); at.updateMatrixWorld(true);
    const a = FL.flinchOf('Vic', fo, at, NOW), b = flinchAt(L, 'vic', NOW, NaN, at.position.x, at.position.z, fb); n++; if (b) on++; let d = 0; for (let k = 0; k < 15; k++) d = Math.max(d, Math.abs(fo[k] - fb[k])); worst = Math.max(worst, d); if (a === b && d < 1e-12) same++; }
  check('flinchAt gives the drawn flinch\'s own numbers (gd-flinch.js flinchOf) from the same records: 300 random hit lists (0–4 hits, any zone, other victims, kills)', same === n && on > 60, `${same} of ${n} the same (${on} flinching), largest difference ${worst.toExponential(1)}`); }
{ const T = 9e6, rec = (x = {}) => ({ i: T, at: T, v: 'vic', z: 'head', d: 100, p: [0, 9, 0], r: [0, 0, 1], ...x }), fb = flinchPoseBuf(), at = t => flinchAt([rec()], 'vic', T + t, NaN, 0, 0, fb);
  const peak = at(FP.TAU * 1000) && fb[0], late = at(FP.END * 1000 + 1), other = flinchAt([rec()], 'bo', T + 45, NaN, 0, 0, fb), kill = flinchAt([rec({ k: 1 })], 'vic', T + 45, NaN, 0, 0, fb);
  const known = flinchAt([rec({ i: 50 }), rec({ i: 60, r: [1, 0, 0] })], 'vic', T + 45, 50, 0, 0, fb), k0 = fb[0], k1 = fb[1], both = flinchAt([rec({ i: 50 }), rec({ i: 60, r: [1, 0, 0] })], 'vic', T + 45, NaN, 0, 0, fb), b1 = fb[1];
  check('a head shot along +z at its peak (45 ms): the head tips 0.35 rad about +x (its top goes the way the bullet went); over after 0.3 s; nobody else\'s; a kill is the ragdoll\'s; only the records the page had when it drew (maxI) count',
    Math.abs(peak - .35) < 1e-9 && late === false && other === false && kill === false && known && Math.abs(k0 - .35) < 1e-9 && k1 === 0 && both && Math.abs(b1 + .35) < 1e-9 && flinchTop([rec({ i: 7 }), rec({ i: 9 })]) === 9 && flinchTop([]) === 0, `${peak} ${late} ${other} ${kill} ${k0} ${k1} ${b1}`); }

// 2. A made-up set (our numbers, HU): head and neck on their own bones over spine_3, _2, _1, spine_0, the pelvis and a leg.
const caps = [[0, 60, 0, 0, 66, 0, 4, 1], [0, 56, 0, 0, 58, 0, 3, 8], [-5, 50, 0, 5, 50, 0, 5, 2], [-4, 46, 0, 4, 46, 0, 5, 2], [-4, 42, 0, 4, 42, 0, 5, 2], [-3, 38, 0, 3, 38, 0, 5, 3], [-3, 34, 0, 3, 34, 0, 5, 3], [-4, 2, 0, -4, 32, 0, 4, 6]];
const LVL = [3, 3, 3, 2, 1, 0, 0, 0], BONES = ['head_0', 'neck_0', 'spine_3', 'spine_2', 'spine_1', 'spine_0', 'pelvis', 'leg_upper_l'];
const boxes = [{ bone: 'head_0', a: [0, 0, 0], b: [6, 0, 0] }, { bone: 'neck_0', a: [0, 0, 0], b: [2, 0, 0] }, ...BONES.slice(2).map((bone, i) => ({ bone, a: [-3, 0, 0], b: [3, 0, 0] }))];
const pose = dy => ({ caps: caps.map(c => c.map((v, i) => i === 1 || i === 4 ? v - dy : v)), piv: [0, 40 - dy, 0, 0, 44 - dy, 0, 0, 48 - dy, 0], axis: [1, 0, 0] });
const sideJ = { lvl: LVL, poses: { ak: { stand: pose(0), crouch: pose(14) } }, ids: { ak: 'ak' } }, FAKE = { version: 2, from: 'test', sides: { ct: sideJ, t: sideJ }, raw: { ct: { boxes }, t: { boxes } } };
check('the made-up set installs (file version 2 with the raw boxes: each capsule\'s bone and its end points in the bone\'s frame)', H.useHitboxes(FAKE) && H.hitboxesOn());
// by hand: a turn th about +x through pivot (py, pz) of the point (y, z) — the child's turn first, each about its own place as filed (turns about one axis: the same as the drawn order, parent first about the moved place)
const rotX = (p, piv, th) => { const y = p[1] - piv[1], z = p[2] - piv[2]; return [p[0], piv[1] + y * Math.cos(th) - z * Math.sin(th), piv[2] + y * Math.sin(th) + z * Math.cos(th)]; };
const FLH = flinchPoseBuf(); flinchAt([{ i: 1, at: 1000, v: 'bo', z: 'head', d: 100, p: [0, 9, 0], r: [0, 0, 1] }], 'bo', 1045, NaN, 0, 0, FLH);
const E = new Float64Array(6), P0 = H.hitboxAnimPose('ak', 0, 'ct', null, 0);
const byHand = p => { let q = rotX(p, [0, 60, 0], .35 * .6); q = rotX(q, [0, 56, 0], .35 * .4); q = rotX(q, [0, 48, 0], .12); return rotX(q, [0, 44, 0], .06); };
{ H.capsuleAtFl(P0, 0, 0, FLH, 0, E); const a = byHand([0, 60, 0]), b = byHand([0, 66, 0]), d = Math.max(Math.hypot(E[0] / HU - a[0], E[1] / HU - a[1], E[2] / HU - a[2]), Math.hypot(E[3] / HU - b[0], E[4] / HU - b[1], E[5] / HU - b[2]));
  H.capsuleAtFl(P0, 7, 0, FLH, 0, E); const leg = Math.hypot(E[0] / HU + 4, E[1] / HU - 2, E[2] / HU), top = byHand([0, 66, 0]);
  H.capsuleAtFl(P0, 0, 0, null, 0, E); const still = Math.hypot(E[3] / HU, E[4] / HU - 66, E[5] / HU);
  check('a head shot\'s flinch on the capsules, as worked out by hand: the head tipped 0.21 rad about its bone and 0.14 about the neck\'s, 0.12 about spine_3 and 0.06 about spine_2 (gd-flinch\'s head zone; neck 40 % / head 60 %); the leg and a body not flinching stay', d < 1e-6 && leg < 1e-9 && still < 1e-9 && top[2] > 4,
    `end points ${d.toExponential(1)} HU off the hand value; the head's top ${top[2].toFixed(2)} HU back`); }
{ // the same flinch drawn when the body faced 0 while it now faces 1.2 (a frame it was not animated): the turn stays in the body's frame
  H.capsuleAtFl(P0, 0, 0, FLH, 0, E); const a = [E[3], E[4], E[5]]; H.capsuleAtFl(P0, 0, 0, FLH, 1.2, E); const off = Math.hypot(E[3] - a[0], E[4] - a[1], E[5] - a[2]) / HU;
  check('the flinch\'s world axes are taken into the body\'s frame by the facing it was drawn at: another facing, another tilt in the body\'s frame', off > 2, off.toFixed(2) + ' HU'); }
const O = { zone: null, group: 0, box: -1 }, st = (x = {}) => ({ on: false, gp: 0, vx: 0, vz: 0, ly: 0, air: false, lad: false, rl: NaN, pl: NaN, dr: NaN, sh: NaN, df: NaN, th: NaN, pc: NaN, pt: NaN, dc: NaN, dt: NaN, yw: NaN, fl: null, ...x });
const hc = byHand([0, 63, 0]), across = (y, z, an) => { const t = H.rayHit(-40 * HU, y * HU, z * HU, 1, 0, 0, 0, 0, 0, 0, 0, 0, O, 'ak', 'ct', 0, an); return t > 0 ? O.group : 0; };
check('rayHit: a ray through the flinched head\'s far half hits the head — and no longer where the unflinched head was; without a flinch the reverse', across(hc[1], hc[2] + 3, st({ fl: FLH })) === 1 && across(63, -3.5, st({ fl: FLH })) !== 1 && across(hc[1], hc[2] + 3, st()) !== 1 && across(63, -3.5, st()) === 1,
  `head centre ${hc[2].toFixed(2)} HU back · ${across(hc[1], hc[2] + 3, st({ fl: FLH }))} ${across(63, -3.5, st({ fl: FLH }))} ${across(hc[1], hc[2] + 3, st())} ${across(63, -3.5, st())}`);
{ // the bounds: a ray from straight above onto the flinched head
  const t = H.rayHit(0, 120 * HU, (hc[2] + 3) * HU, 0, -1, 0, 0, 0, 0, 0, 0, 0, O, 'ak', 'ct', 0, st({ fl: FLH })); check('…its bounds reach the flinched head (a ray from straight above)', t > 0 && O.group === 1, `${t} ${O.group}`); }
{ // with the look's pitch: flinch over the pitch (the drawn order) — compare to capsuleAtFl sampled as points
  let w = 0; for (const pitch of [-.9, .6]) for (let k = 0; k < 40; k++) { const i = [0, 1, 2, 3][k % 4]; H.capsuleAtFl(P0, i, pitch, FLH, 0, E); const f = rnd(), cx = E[0] + (E[3] - E[0]) * f, cy = E[1] + (E[4] - E[1]) * f, cz = E[2] + (E[5] - E[2]) * f;
      const t = H.rayHit(-60 * HU, cy, cz, 1, 0, 0, 0, 0, 0, 0, 0, 0, O, 'ak', 'ct', pitch, st({ fl: FLH })); if (!(t > 0)) w++; }
  check('with the look\'s pitch under it: a ray at any point of a flinched capsule\'s axis (as capsuleAtFl gives it) hits the body, looking up or down', w === 0, w + ' misses of 80'); }

// 3. The host (combat-logic traceShot): the flinch at the moment the shooter names, from the host's own records.
{ const { traceShot, FLINCH_BACK } = await import('../dist/combat-logic.js'), wpn = W.weaponById('ak'), T = 2e6;
  const game = bl => ({ combat: { d: { teams: { bo: 'ct' } }, bl } }), rec = (x = {}) => ({ i: T, at: T, v: 'bo', z: 'head', d: 100, p: [0, 9, 0], r: [0, 0, 1], ...x });
  const to = { x: 0, y: EYE_STAND, z: 0, ey: EYE_STAND, yaw: 0, crouched: false, weapon: 'ak', shot: { pitch: 0 } };
  const shoot = (y, z, extra, bl = [rec()], now = T + 60) => { try { return traceShot(game(bl), wpn, { eye: [-40 * HU, y * HU, z * HU], look: [0, -Math.PI / 2], pu: [0, 0], ia: 0, ...extra }, 0, null, { ...to }, 'Bo', now).hits[0].zone; } catch (e) { return e.message; } };
  const far = [hc[1], hc[2] + 3], a = shoot(...far, { fa: T + 45, fi: T }), b = shoot(...far, {}), c = shoot(63, 0, {}), d = shoot(63, -3.5, { fa: T + 45, fi: T });
  const old = shoot(...far, { fa: T + 45, fi: T }, [rec()], T + 45 + FLINCH_BACK + 1), ahead = shoot(...far, { fa: T + 45, fi: T }, [rec()], T - 200), unseen = shoot(...far, { fa: T + 45, fi: T - 1 }), forged = shoot(...far, { fa: T + 45, fi: T }, []), nan = shoot(...far, { fa: 'x', fi: T });
  check('the host hits the flinched head at the moment the shooter drew it (action.fa, the newest record it had: action.fi) and not where the head was before the hit; with no moment named, the pose as before',
    a === 'head' && b !== 'head' && c === 'head' && d !== 'head', `${a} | ${b} | ${c} | ${d}`);
  check('…a moment more than FLINCH_BACK (600 ms) back or ahead of the host\'s clock, a record the page had not got yet, a flinch the host has no record of, or not a number: no flinch (the host computes it from its own records — nothing is taken on trust)',
    old !== 'head' && ahead !== 'head' && unseen !== 'head' && forged !== 'head' && nan !== 'head' && FLINCH_BACK === 600, [old, ahead, unseen, forged, nan].join(' | ')); }

// 4. Wiring.
{ const mp = src('dist/multiplayer.js'), lab = src('dist/lab.js'), wp = src('dist/weapons.js'), cl = src('dist/combat-logic.js'), hb = src('dist/gd-hitboxes.js'), fp = src('dist/gd-flinch-pose.js');
  check('multiplayer.js keeps the moment, the newest record and the place a body\'s flinch is drawn with — only on the frames it is animated; lab.js shootTargets poses the shooter\'s own capsules with it and names it in the hit; weapons.js sends fa / fi; no three.js in gd-flinch-pose.js (the host loads it)',
    /if\(adt\)\{[^]*?m\.flT=hn8;m\.flI=flinchTop\(G\.combat\?\.bl\);m\.flX=m\.g\.position\.x;m\.flZ=m\.g\.position\.z;[^]*?m\.cs\.update\(adt,/.test(mp) && lab.includes('flinchAt(g.combat?.bl,') && lab.includes('tg.an.fl=fb;tg.fa=m.flT;tg.fi=m.flI;') && wp.includes('fa: best.tgt.fa, fi: best.tgt.fi') && wp.includes('as: h.as, fa: h.fa, fi: h.fi,')
    && cl.includes('flinchAt(game?.combat?.bl, rk, fa,') && !/three\.module|gd-flinch\.js'/.test(fp.replace(/\/\/.*$/gm, '')) && hb.includes('flGroups(S, fl, bent)')); }

// ── Part 2: CS2's agents ──
const ROOT = [process.env.GD_ASSETS_DIR, 'user-assets'].filter(Boolean).find(r => existsSync(path.join(r, 'manifest.json')));
const MAN = ROOT ? JSON.parse(readFileSync(path.join(ROOT, 'manifest.json'), 'utf8')).models || {} : {};
if (!ROOT || !MAN.agents?.ct || !MAN.agentAnims || !MAN.hitboxes?.file || !existsSync(path.join(ROOT, MAN.agents.ct.file))) { console.log(`SKIP (part 2): no CS2 agents / hit boxes on this computer · ${pass} passed, ${fail} failed`); console.log((fail ? 'FAIL' : 'PASS') + `: the hit flinch on the hit boxes · ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); }
const CA = await import('../dist/cs2-agents.js'), { gltfLoader } = await import('../dist/gltf-loader.js'), S = await import('../tools/import-cs2-sleeves.mjs');
const parse = f => { const b = readFileSync(path.join(ROOT, f)); return new Promise((res, rej) => gltfLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '', res, rej)); };
const jf = f => existsSync(path.join(ROOT, f)) ? JSON.parse(readFileSync(path.join(ROOT, f), 'utf8')) : null;
const [ct, tt, anims] = await Promise.all([parse(MAN.agents.ct.file), parse(MAN.agents.t.file), parse(MAN.agentAnims.file)]);
CA.useAgents({ ct: ct.scene, t: tt.scene }, anims.animations, { holds: jf('holds/holds.json'), clips: jf('holds/holds-clips.json') });
const HB = jf(MAN.hitboxes.file);
if (!HB?.raw?.ct?.boxes || !H.useHitboxes(HB)) check('the imported hit box file carries CS2\'s raw boxes', false);
else { const V = new THREE.Vector3(), full = (x = {}) => ({ on: true, gp: 0, vx: 0, vz: 0, ly: 0, air: false, lad: false, dk: 0, rl: NaN, pl: NaN, dr: NaN, sh: NaN, df: NaN, th: NaN, pc: NaN, pt: NaN, dc: NaN, dt: NaN, yw: NaN, fl: null, ja: NaN, ld: NaN, at: NaN, ...x });
  const drawn = (a, side) => { a.g.updateMatrixWorld(true); const by = {}; a.g.traverse(o => { if (o.isBone && !by[o.name.toLowerCase()]) by[o.name.toLowerCase()] = o; }); return HB.raw[side].boxes.map(b => { const B = by[b.bone], e = v => { V.set(v[0] * .0254, v[1] * .0254, v[2] * .0254).applyMatrix4(B.matrixWorld); return [V.x, V.y, V.z]; }; return [...e(b.a), ...e(b.b)]; }); };
  const capW = (P, i, pitch, fl, yawD, yaw, feet) => { H.capsuleAtFl(P, i, pitch, fl, yawD, E); const c = Math.cos(yaw), s = Math.sin(yaw), o = []; for (let e = 0; e < 6; e += 3) o.push(c * E[e] + s * E[e + 2] + feet.x, E[e + 1] + feet.y, -s * E[e] + c * E[e + 2] + feet.z); return o; };
  const q = (l, p) => [...l].sort((x, y) => x - y)[Math.min(l.length - 1, Math.floor(l.length * p))], h0 = [], h1 = [], w1 = [], turned = [], fb = flinchPoseBuf();
  for (let i = 0; i < 160; i++) { const side = i % 2 ? 'ct' : 't', item = ['ak', 'usps', 'famas', 'knife', 'sniper'][i % 5], aim = S.aimOf(W.weaponById, item), a = CA.makeAgent({ name: 'Vic' }, side); a.setWeapon(item);
    const yaw = rnd() * 6.28, sp = rnd() < .3 ? 0 : (60 + rnd() * 190) * HU, va = rnd() * 6.28, pitch = (rnd() - .5) * 1.6, dk = rnd() < .25 ? 1 : 0, an = full({ gp: rnd(), vx: Math.cos(va) * sp, vz: Math.sin(va) * sp, ly: sp ? 0 : (rnd() - .5) * 1.2, dk });
    a.g.position.set(rnd() * 50, rnd() * 3, rnd() * 50); a.g.rotation.y = yaw; a.g.updateMatrixWorld(true); NOW += 1000; G.combat.bl = [];
    for (let f = 0; f < 3; f++) a.update(1 / 60, { aim, dead: false, pitch, an, duck: dk, crouch: !!dk, timed: true });
    for (let h = 0, nh = 1 + Math.floor(rnd() * 2.2); h < nh; h++) { const ang = rnd() * 6.28; G.combat.bl.push({ i: NOW - 300 + h, at: NOW - Math.floor(rnd() * 200) - 5, v: 'vic', z: ['head', 'chest', 'stomach', 'legs'][Math.floor(rnd() * 3.4)], d: 10 + rnd() * 90, p: [a.g.position.x + (rnd() - .5) * 2, a.g.position.y + 8, a.g.position.z + (rnd() - .5) * 2], r: [Math.cos(ang), (rnd() - .5) * .3, Math.sin(ang)] }); }
    G.combat.bl.sort((x, y) => x.at - y.at); a.update(1 / 60, { aim, dead: false, pitch, an, duck: dk, crouch: !!dk, timed: true });
    const on = flinchAt(G.combat.bl, 'vic', NOW, NaN, a.g.position.x, a.g.position.z, fb), P = H.hitboxAnimPose(item, dk, side, { ...an, yw: yaw }, yaw); let D = drawn(a, side), a0 = 0, a1 = 0, wv = 0;
    for (let j = 0; j < D.length; j++) { const c0 = capW(P, j, pitch, null, yaw, yaw, a.g.position), c1 = capW(P, j, pitch, on ? fb : null, yaw, yaw, a.g.position);
      for (let e = 0; e < 6; e += 3) { const d0 = Math.hypot(c0[e] - D[j][e], c0[e + 1] - D[j][e + 1], c0[e + 2] - D[j][e + 2]) / HU, d1 = Math.hypot(c1[e] - D[j][e], c1[e + 1] - D[j][e + 1], c1[e + 2] - D[j][e + 2]) / HU; if (j === 0) { a0 = Math.max(a0, d0); a1 = Math.max(a1, d1); } wv = Math.max(wv, d1); } }
    h0.push(a0); h1.push(a1); w1.push(wv);
    // …and on the next frame the body turns without being animated (far, every other frame): the limbs, the gait and the flinch stay as drawn at the facing before
    const y2 = yaw + (rnd() - .5) * 2; a.g.rotation.y = y2; D = drawn(a, side); let t1 = 0; for (let e = 0, c1 = capW(P, 0, pitch, on ? fb : null, yaw, y2, a.g.position); e < 6; e += 3) t1 = Math.max(t1, Math.hypot(c1[e] - D[0][e], c1[e + 1] - D[0][e + 1], c1[e + 2] - D[0][e + 2]) / HU); turned.push(t1); a.dispose(); }
  check('CS2\'s agents flinching (160 bodies: both sides, 5 items, still / walking / running, standing / crouched, looking up and down, 1–2 hits in any zone up to 0.2 s old): the head capsule within 1 HU of the drawn head and every capsule within 1.5 HU (before: the capsules did not flinch)', q(h1, 1) < 1 && q(w1, 1) < 1.5,
    `after: head median ${q(h1, .5).toFixed(2)}, worst ${q(h1, 1).toFixed(2)} HU, any capsule worst ${q(w1, 1).toFixed(2)} HU · before: head median ${q(h0, .5).toFixed(2)}, worst ${q(h0, 1).toFixed(2)} HU, ${h0.filter(x => x > 3).length} of ${h0.length} over 3 HU`);
  check('…and after the body turned up to a radian on a frame it was not animated: the head capsule still within 1 HU (the flinch and the gait of the facing they were drawn for)', q(turned, 1) < 1, `worst ${q(turned, 1).toFixed(2)} HU`); }
console.log((fail ? 'FAIL' : 'PASS') + `: the hit flinch on the hit boxes · ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
