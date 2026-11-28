// Global Defensive 1.9.4 AGENTS round 6 · a body comes back as its NEW life, drawn and hit alike.
// Pages draw others ~100 ms in the past (multiplayer.js place), while "down" was the host's word NOW: so for those 100 ms a
// respawned body stood on its last life's poses — no gun in its hands (a dead bot's pose names none), its last reload or
// shot clip playing on, a corpse flashing where it came back — and the host's hit test rewound those same poses. Now the host
// marks a down player's poses (dn: lan/room.mjs, arena-logic botRoster); every page keeps the body down until his new life's
// first pose is drawn, that pose starts nothing of the last life (no reload, draw or shot clip), and the host refuses a hit on
// the moment of a last life's pose (lag-comp.js hbDown → combat-logic traceShot). Also: a bot's eye (ey) follows CS2's forced
// duck at a plant, so its hit capsules and every page rise from the plant together (gd-agent-anim botEye); a draw, shot or
// throw begun before a defuse gives way to it (beforeDefuse), drawn and hit alike.
// CI: pure logic (no CS2 files). Part 2 (CS2 agents in GD_ASSETS_DIR / user-assets): cs2-agents killed while firing and kept
// hidden (never animated while down) comes back as a fresh agent on its next life; an old shot does not play over a defuse.
//   node tests/gd-agent-life.mjs
globalThis.self ??= globalThis;
let n = 0, ok = 0; const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d === '' ? '' : ' · ' + d)); };
const LC = await import('../dist/lag-comp.js'), GA = await import('../dist/gd-agent-anim.js'), CL = await import('../dist/combat-logic.js'), AL = await import('../dist/arena-logic.js'), W = await import('../dist/weapons-data.js');
const { readFileSync } = await import('node:fs');

// 1. The pose history (the host's lag compensation): a life's stamps end with it.
{ const h = LC.createPoseHistory(); let t = 1000, sn = 0, rs = 0; const pose = x => ({ x: 0, y: 9.85, z: 0, yaw: 0, ey: GA.EYE_STAND, weapon: 'ak', shot: { n: sn, rs, pitch: 0 }, ...x });
  for (let i = 0; i < 5; i++) { h.record('p', t, pose()); t += 33; }
  rs++; h.record('p', t, pose()); t += 33; sn++; h.record('p', t - 10 + 10, pose({ shot: { n: sn, rs, pitch: 0 } })); t += 33;   // a reload starts, then (a shotgun) a shot
  rs++; h.record('p', t, pose({ shot: { n: sn, rs, pitch: 0 } })); const relT = t; t += 33;   // another reload under way when he dies
  for (let i = 0; i < 6; i++) { h.record('p', t, pose({ dn: 1, weapon: null, shot: { n: sn, rs, pitch: 0 } })); t += 33; }   // down: the host marks his poses
  const deadQ = h.at('p', t - 50); check('a pose the host marked down is down in the history (dn) — the hit test sees a last life\'s moment', deadQ?.dn === 1 || deadQ?.dn === true, JSON.stringify({ dn: deadQ?.dn }));
  const back = t; h.record('p', t, pose({ x: 40, z: 40, shot: { n: sn, rs, pitch: 0 } })); t += 33; for (let i = 0; i < 4; i++) { h.record('p', t, pose({ x: 40, z: 40, shot: { n: sn, rs, pitch: 0 } })); t += 33; }
  const q = h.at('p', back + 40); check('the new life\'s first poses start nothing of the last life: no reload, draw or shot clip under way', !q.dn && !Number.isFinite(q.an.rl) && !Number.isFinite(q.an.dr) && !Number.isFinite(q.an.sh), JSON.stringify({ dn: q.dn, rl: q.an.rl, dr: q.an.dr, sh: q.an.sh, relT }));
  rs++; h.record('p', t, pose({ x: 40, z: 40, shot: { n: sn, rs, pitch: 0 } })); const r2 = t; t += 33; h.record('p', t, pose({ x: 40, z: 40, shot: { n: sn, rs, pitch: 0 } })); t += 33;
  const q2 = h.at('p', r2 + 20); check('…and a reload of this life still starts at its own pose', Math.abs(q2.an.rl - .02) < 1e-9, String(q2.an.rl));
  const between = h.at('p', back - 10); check('a moment between the last down pose and the first of the new life: still down (as the page draws it: the older pose until the newer is reached)', !!between.dn, JSON.stringify({ dn: between.dn, x: between.x }));
  // rewound: the target seen at a down moment → hbDown; traceShot refuses it
  const roster = [{ id: 'p', name: 'P', pose: pose({ x: 40, z: 40 }) }, { id: 's', name: 'S', pose: pose({ x: 0, z: -40 }) }];
  const rw = LC.rewound(h, roster, { type: 'hit', target: 'p', seen: back - 40 }, 's'), tp = rw.find(p => p.id === 'p').pose;
  check('rewound to a last life\'s moment: the target is marked down where the shooter saw him (hbDown)', tp.hbDown === 1);
  const rw2 = LC.rewound(h, roster, { type: 'hit', target: 'p', seen: back + 40 }, 's'); check('…and not at the new life\'s', !rw2.find(p => p.id === 'p').pose.hbDown);
  let threw = ''; try { CL.traceShot({ mode: 'arena', combat: {} }, W.weaponById('ak'), { eye: [0, 9.85, -40], look: [0, 0], pu: [0, 0], ia: 0, zone: 'head' }, 0, null, tp, 'P'); } catch (e) { threw = e.message; }
  check('traceShot refuses a hit on a body the shooter saw lying (the moment of a last life\'s pose)', /Down where you saw him/.test(threw), threw); }

// 2. The host marks them: bots in botRoster, players in lan/room.mjs.
{ const now = Date.now(), game = { mode: 'arena', arena: { botAt: now, map: null, bots: [{ id: 'b1', name: 'BOT Ann', x: 1, z: 2, y: 3, yaw: 0, weapon: 'ak', shotN: 0 }, { id: 'b2', name: 'BOT Bo', x: 5, z: 6, y: 3, yaw: 0, weapon: 'm4a1', shotN: 0 }] }, combat: { down: { 'bot bo': { until: now + 2000 } }, d: { round: { plant: { by: 'bot ann', start: now - 1000 } } } } };
  const R = AL.botRoster(game), a = R.find(p => p.name === 'BOT Ann').pose, b = R.find(p => p.name === 'BOT Bo').pose;
  check('a down bot\'s pose is marked down (dn 1, not active); a living one\'s is not', b.dn === 1 && b.active === false && a.dn === undefined && a.active === true, JSON.stringify({ a: a.dn, b: b.dn }));
  check('a planting bot\'s eye is CS2\'s ducked eye (46.05 HU over the feet), its feet where they were', Math.abs(a.ey - GA.EYE_DUCK) < 1e-3 && Math.abs((a.y - a.ey) - 3) < 1e-6, JSON.stringify({ ey: a.ey / GA.HU, feet: a.y - a.ey }));
  game.combat.d.round = { planted: { by: 'bot ann', at: now - 62.5 } }; const a2 = AL.botRoster(game).find(p => p.name === 'BOT Ann').pose;
  check('…62.5 ms after the plant: half way up (the duck speed, 8 a second)', Math.abs(GA.duckOf(a2.ey) - .5) < .01, String(GA.duckOf(a2.ey)));
  game.combat.d.round = { planted: { by: 'bot ann', at: now - 200 } }; const a3 = AL.botRoster(game).find(p => p.name === 'BOT Ann').pose;
  check('…and standing from 1/8 s on (64.06 HU), as a bot standing anywhere else', Math.abs(a3.ey - GA.EYE_STAND) < 1e-3 && Math.abs(AL.botRoster({ ...game, combat: { down: {} } })[0].pose.ey - GA.EYE_STAND) < 1e-3);
  const rm = readFileSync(new URL('../lan/room.mjs', import.meta.url), 'utf8');
  check('the host marks a down player\'s poses too (lan/room.mjs), before they are kept in the pose history', /if\(inArena&&isDown\(world\.operations\.game,p\.name\)\)p\.pose\.dn=1;/.test(rm) && rm.indexOf('p.pose.dn=1') < rm.indexOf('poseHistory.record(p.id'));
  check('NET_PROTOCOL gd1-5: a gd1-4 page would stand a body up early and shoot one the host has lying there', AL.NET_PROTOCOL === 'gd1-5'); }

// 3. The defuse takes the body from its start: a clip begun before it gives way, one begun during it plays.
check('beforeDefuse: a shot 2.1 s ago over a defuse 1.3 s in → none; a draw 0.3 s ago → plays; no defuse → as it was', Number.isNaN(GA.beforeDefuse(2.1, 1.3)) && GA.beforeDefuse(.3, 1.3) === .3 && GA.beforeDefuse(2.1, NaN) === 2.1 && GA.beforeDefuse(2.1, -1) === 2.1);
{ const src = readFileSync(new URL('../dist/multiplayer.js', import.meta.url), 'utf8');
  check('multiplayer.js: the body is down while the pose drawn is a down one (dnDrawn), lives are numbered every frame (seen or not) and handed to the agent (life)', src.includes('const dd=(m.csDeadFn?m.csDeadFn():m.csDead)||!!m.dnDrawn;') && src.includes('if(m.ddPrev&&!dd)m.lifeN=(m.lifeN|0)+1;') && src.includes('m.cs.update(adt,{life:m.lifeN|0,') && src.includes('if(!dn&&model.dnLast){model.rk={};model.ok={};}')); }

// Part 2: CS2's agents (skipped without them).
const { existsSync } = await import('node:fs'), path = await import('node:path');
const ROOT = [process.env.GD_ASSETS_DIR, 'user-assets'].filter(Boolean).find(r => existsSync(path.join(r, 'manifest.json')));
const MAN = ROOT ? JSON.parse(readFileSync(path.join(ROOT, 'manifest.json'), 'utf8')).models || {} : {};
if (!ROOT || !MAN.agents?.ct || !MAN.agentAnims || !MAN.hitboxes?.file || !existsSync(path.join(ROOT, MAN.agents.ct.file))) console.log('SKIP (part 2): no CS2 agents on this computer');
else { globalThis.createImageBitmap ??= async () => ({ width: 1, height: 1, close() {} }); { const w = console.warn; console.warn = (...a) => { if (!/PropertyBinding|ragdoll/.test(String(a[0]))) w(...a); }; }
  const THREE = await import('../dist/three.module.js'), RG = await import('../dist/gd-ragdoll.js'), CA = await import('../dist/cs2-agents.js'), H = await import('../dist/gd-hitboxes.js'), S = await import('../tools/import-cs2-sleeves.mjs'), { gltfLoader } = await import('../dist/gltf-loader.js');
  let T = 1e6; RG.setRagdollWorld({ world: () => RG.FLAT, hostNow: () => T, quality: () => 'High', game: () => null });
  const parse = f => { const b = readFileSync(path.join(ROOT, f)); return new Promise((res, rej) => gltfLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '', res, rej)); };
  const jf = f => existsSync(path.join(ROOT, f)) ? JSON.parse(readFileSync(path.join(ROOT, f), 'utf8')) : null;
  const [ct, tt, anims] = await Promise.all([parse(MAN.agents.ct.file), parse(MAN.agents.t.file), parse(MAN.agentAnims.file)]);
  CA.useAgents({ ct: ct.scene, t: tt.scene }, anims.animations, { holds: jf('holds/holds.json'), clips: jf('holds/holds-clips.json') }); H.useHitboxes(jf(MAN.hitboxes.file)); const HU = W.HU;
  const AN = { on: true, gp: 0, vx: 0, vz: 0, ly: 0, air: false, lad: false }, bonesOf = a => { a.g.updateMatrixWorld(true); const m = new Map(); a.g.traverse(o => { if (o.isBone) m.set(o.name, o.getWorldPosition(new THREE.Vector3())); }); return m; };
  // Killed while firing, hidden the whole time he is down (multiplayer.js runs no update on a hidden body), back next life.
  let w = 0, wAt = '', left = 0, n2 = 0;
  for (const side of ['ct', 't']) for (const [died, back] of [['usps', 'famas'], ['ak', 'ak'], ['sniper', 'm4a1'], ['knife', 'usps'], ['nova', 'mag7']]) {
    const st = (item, x) => ({ speed: 0, crouch: false, duck: 0, aim: S.aimOf(W.weaponById, item), dead: false, pitch: 0, an: AN, timed: true, life: 0, ...x });
    const a = CA.makeAgent({ name: 'A' }, side); a.setWeapon(died); for (let i = 0; i < 30; i++) a.update(1 / 60, st(died));
    for (let i = 0; i < 6; i++) a.update(1 / 60, st(died, { shT: i / 60, shotAt: 1 }));
    // (down and hidden: no update at all) — then the new life, first frame drawn
    a.setWeapon(back); a.update(1 / 60, st(back, { life: 1 })); if (a.clip && /shoot|swing/.test(a.clip)) left++;
    const f = CA.makeAgent({ name: 'F' }, side); f.setWeapon(back); f.update(1 / 60, st(back, { life: 1 }));
    for (const [k, p] of bonesOf(a)) { const d = p.distanceTo(bonesOf(f).get(k)) / HU; if (d > w) { w = d; wAt = `${side} ${died} → ${back}: ${k}`; } } n2++; a.dispose(); f.dispose(); }
  check(`killed while firing and hidden until his next life (${n2}, never animated while down): the first frame back is a fresh agent's, no old shot clip`, w < .05 && left === 0, `worst ${wAt} ${w.toFixed(2)} HU, ${left} still in the old shot`);
  // The AWP fired as E was let go, a new crouched defuse begun 0.8 s later: the defuse clip, drawn and in the capsules.
  { const a = CA.makeAgent({ name: 'C' }, 'ct'); a.setWeapon('sniper'); const st = x => ({ speed: 0, crouch: true, duck: 1, aim: S.aimOf(W.weaponById, 'sniper'), dead: false, pitch: 0, an: AN, timed: true, life: 0, ...x });
    const clips = new Set(); for (let i = 0; i < 90; i++) { const t = i / 60; a.update(1 / 60, st({ act: t >= .8 ? 'defuse' : null, shT: t, dfT: t >= .8 ? t - .8 : NaN })); if (t >= .85) clips.add(a.clip); }
    const P = (x) => Array.from(H.hitboxAnimPose('sniper', 1, 'ct', { ...AN, dk: 1, rl: NaN, dr: NaN, pl: NaN, th: NaN, df: .65, ...x }, 0).caps.slice(0, 6)), pOld = P({ sh: 1.45 }), pDef = P({ sh: NaN }), pNew = P({ sh: .1 });
    const dOld = Math.max(...pOld.map((v, i) => Math.abs(v - pDef[i]))) / HU, dNew = Math.max(...pNew.map((v, i) => Math.abs(v - pDef[i]))) / HU;
    check('an AWP shot fired just before a crouched defuse: the defuser is drawn in CS2\'s defuse clips, not the shot', clips.size > 0 && [...clips].every(c => /^defuse\//.test(c || '')), JSON.stringify([...clips]));
    check('…and the host\'s capsules pose the defuse too (the head where the defuse alone has it); a shot during it would still show (it cannot happen: no firing while defusing)', dOld < 1e-9, `old shot ${dOld.toFixed(3)} HU off the defuse pose; a newer one ${dNew.toFixed(2)} HU`);
    a.dispose(); } }
console.log(`${ok}/${n} passed`); process.exit(ok === n ? 0 : 1);
