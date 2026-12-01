// Global Defensive · the hit flinch on living third-person bodies (2d: dist/gd-flinch.js on cs2-agents.js / gd-soldiers.js).
//  · Always (CI): the jolt's shape (peak at τ, none by 0.3 s); the pool reads the host's blood records (combat.bl) and
//    skips kills, stale records, others' hits; a headshot tips the head the way the bullet went (four ways), a chest
//    shot the chest, a hit on the side turns it; the clamp; on the built-in soldier: the head goes back at the peak,
//    nothing on a dead body, the pose back exactly as an unhit twin's after 0.3 s; the hit boxes never read it (visual
//    only, LAN-safe); nothing allocated per frame — and the check shown to catch a frame that does allocate.
//  · With CS2's agents imported on this computer (user-assets/agents, or the desktop app's data dir; skipped without):
//    on the clips and on the posed-here path, the head goes back at the peak, the gun stays in the hand, no bone goes
//    wild, and a still body comes back exactly to its twin's pose (the flinch never builds up under the mixer).
//   node --expose-gc tests/gd-flinch.mjs        (re-runs itself with --expose-gc and a 64 MB young generation)
import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url'; import { readFileSync, existsSync } from 'node:fs'; import { homedir } from 'node:os';
if (typeof gc !== 'function' || !process.execArgv.some(a => a.startsWith('--max-semi-space-size'))) { const r = spawnSync(process.execPath, ['--expose-gc', '--max-semi-space-size=64', '--min-semi-space-size=64', fileURLToPath(import.meta.url), ...process.argv.slice(2)], { stdio: 'inherit' }); process.exit(r.status ?? 1); }
const allocOf = loop => { gc(); gc(); const h0 = process.memoryUsage().heapUsed; loop(); return process.memoryUsage().heapUsed - h0; };
let n = 0, ok = 0; const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d === '' ? '' : ' · ' + String(d).slice(0, 300))); };
globalThis.self ??= globalThis; globalThis.createImageBitmap ??= async () => ({ width: 1, height: 1, close() {} });
{ const w = console.warn; console.warn = (...a) => { if (!/PropertyBinding/.test(String(a[0]))) w(...a); }; }
const ctx = new Proxy({}, { get: (t, k) => k === 'measureText' ? () => ({ width: 10 }) : /^(get|create)ImageData$/.test(k) ? () => ({ data: new Uint8ClampedArray(4) }) : /Gradient$/.test(k) ? () => ({ addColorStop() {} }) : typeof k === 'string' ? (t[k] ?? (() => {})) : undefined, set: (t, k, x) => { t[k] = x; return true; } });
globalThis.document ??= { createElement: () => ({ width: 64, height: 64, style: {}, getContext: () => ctx, toDataURL: () => '' }), createElementNS: () => ({ style: {} }) };
const THREE = await import('../dist/three.module.js');
const F = await import('../dist/gd-flinch.js'), R = await import('../dist/gd-ragdoll.js'), { makeSoldier } = await import('../dist/gd-soldiers.js');
let T = 1e6, GAME = null; R.setRagdollWorld({ hostNow: () => T, game: () => GAME, quality: () => 'High' });
let I = 0; const rec = (v, z, rx, rz, o = {}) => ({ i: ++I, at: T, v, z, d: 100, p: [0, z === 'head' ? 10 : 7, 0], r: [rx, 0, rz], ...o });
const game = (...L) => (GAME = { mode: 'arena', combat: { bl: L, down: {} } });
const out = F.flinchBuf(), V = (b, o = out) => [o[b * 2], o[b * 2 + 1]];
// 1. the shape
check(`envelope: 1 at τ (${F.TAU * 1000} ms), rising before, falling after, 0 from ${F.END} s`, Math.abs(F.envelope(F.TAU) - 1) < 1e-12 && F.envelope(F.TAU / 2) < 1 && F.envelope(F.TAU * 2) < 1 && F.envelope(0) === 0 && F.envelope(F.END) === 0 && F.envelope(F.END - .001) < .03, [F.envelope(F.TAU / 2), F.envelope(.1), F.envelope(F.END - .001)].map(x => x.toFixed(3)));
// 2. the pool
game(rec('foe', 'head', 0, 1), rec('foe', 'chest', 0, 1, { k: 1 }), rec('foe', 'chest', 0, 1, { at: T - 500 }), rec('bob', 'chest', 1, 0)); T += 1;
check('the pool: fresh, non-lethal records only (a kill is the ragdoll\'s, a record older than 0.4 s gone)', F.flinchFrame(GAME, T) === 2, F.flinchCount());
GAME = null; check('no records / no game: an empty pool, no flinch', F.flinchFrame(null, T) === 0 && F.flinchFrame({ combat: {} }, T) === 0 && !F.flinchOf('Foe', out, null, T + 1) && out.every(x => x === 0));
// the scan's cache: a client's host clock is new on every call (performance.now() + offset) — still one scan a frame
{ game(rec('foe', 'head', 0, 1)); T = Math.floor(T) + 1.1; const c0 = F.flinchScans(); for (let i = 0; i < 10; i++) { T += .05; F.flinchOf('Foe', out); F.flinchOf('Bob', out); }
  const c1 = F.flinchScans(); game(rec('bob', 'head', 0, 1)); T += .01; const bob = F.flinchOf('Bob', out); GAME.combat.bl.push(rec('cat', 'head', 0, 1)); T += .01; const cat = F.flinchOf('Cat', out), c2 = F.flinchScans(); T += 1; F.flinchOf('Foe', out);
  check('the scan: once per host-clock millisecond, however many bodies and sub-ms clock reads; a list swapped or pushed to within it still seen', c1 - c0 === 1 && bob && cat && c2 - c1 === 2 && F.flinchScans() - c2 === 1, [c1 - c0, bob, cat, c2 - c1, F.flinchScans() - c2]); }
// 3. the direction: a headshot along (dx, dz) tips the head's top that way (axis up × r: rotating up about it moves it along r)
{ let worst = 1; for (const [dx, dz] of [[0, 1], [1, 0], [0, -1], [-.6, .8]]) { game(rec('foe', 'head', dx, dz)); T += F.TAU * 1000; F.flinchOf(' Foe', out); const [x, z] = V(F.FH), m = Math.hypot(x, z), top = new THREE.Vector3(0, 1, 0).applyAxisAngle(new THREE.Vector3(x / m, 0, z / m), m);
    worst = Math.min(worst, (top.x * dx + top.z * dz) / Math.hypot(top.x, top.z)); }
  check('a headshot tips the head along the bullet (four ways; the name keyed as the host keys it: " Foe" → foe)', worst > .999, worst.toFixed(4)); }
game(rec('foe', 'head', 0, 1)); T += F.TAU * 1000; F.flinchOf('Foe', out);
check('a headshot at the peak: the head 0.35 rad, spine_3 0.12, spine_2 0.06, the lower spine still; the soldier\'s torso their sum', Math.abs(Math.hypot(...V(F.FH)) - .35) < 1e-9 && Math.abs(Math.hypot(...V(F.FS3)) - .12) < 1e-9 && Math.abs(Math.hypot(...V(F.FS2)) - .06) < 1e-9 && Math.hypot(...V(F.FS1)) === 0 && Math.abs(Math.hypot(...V(F.FT)) - .18) < 1e-9, [F.FH, F.FS3, F.FS2, F.FT].map(b => Math.hypot(...V(b)).toFixed(3)));
check('…another player\'s hit is not this one\'s', !F.flinchOf('Bob', out) && out.every(x => x === 0));
T += 300; check('…gone 0.3 s on', !F.flinchOf('Foe', out));
game(rec('foe', 'chest', 0, 1, { d: 10 })); T += F.TAU * 1000; F.flinchOf('Foe', out); const graze = Math.hypot(...V(F.FT));
game(rec('foe', 'chest', 0, 1)); T += F.TAU * 1000; F.flinchOf('Foe', out);
check('a chest shot jolts the chest (0.10 rad), not the head; a graze (10 dmg) less', Math.abs(Math.hypot(...V(F.FT)) - .1) < 1e-9 && Math.hypot(...V(F.FH)) === 0 && graze < .08 && graze > .03, [Math.hypot(...V(F.FT)).toFixed(3), graze.toFixed(3)]);
// the twist: a shot along +z on the body's +x side (an arm) pushes that side forward → a turn about up of (p − c) × r: y = (pz·rx − px·rz) < 0
{ const at = new THREE.Group(); at.position.set(5, 0, 5); at.updateMatrixWorld(true); game(rec('foe', 'chest', 0, 1, { p: [6.5, 7, 5] })); T += F.TAU * 1000; F.flinchOf('Foe', out, at); const r = out[F.FTW];
  game(rec('foe', 'chest', 0, 1, { p: [5, 7, 5] })); T += F.TAU * 1000; F.flinchOf('Foe', out, at); const mid = out[F.FTW];
  check(`a hit on the right side (an arm) turns the chest (−${F.TW} rad: that side pushed forward); one through the middle does not`, Math.abs(r + F.TW) < 1e-9 && mid === 0, [r.toFixed(3), mid]); }
{ const L = []; for (let i = 0; i < 12; i++) L.push(rec('foe', 'head', 0, 1)); game(...L); T += F.TAU * 1000; F.flinchOf('Foe', out); check(`a spray to the head (12 hits at once): no bone past ${F.MAX} rad`, Math.hypot(...V(F.FH)) <= F.MAX + 1e-9, Math.hypot(...V(F.FH)).toFixed(3)); }
// 4. the built-in soldier
const HEADY = o => o.isGroup && o.children.some(c => c.isMesh) && o.parent?.parent && o.position.y > 3.5 && o.position.y < 4.5;
const headOf = s => { let h = null; s.g.traverse(o => { if (!h && HEADY(o)) h = o; }); return h; };
const soldier = name => { const s = makeSoldier({ name, pose: {} }, 't'); s.setWeapon('ak'); new THREE.Group().add(s.g); return s; };
const STILL = { speed: 0, crouch: false, aim: true }, DEAD = { dead: true }, DT = 1 / 60;
{ GAME = { mode: 'arena', combat: { bl: [], down: {} } }; const a = soldier('Foe'), b = soldier('Twin'); for (let i = 0; i < 30; i++) { T += DT * 1000; a.update(DT, STILL); b.update(DT, STILL); }
  const ha = headOf(a), hb = headOf(b), pa = new THREE.Vector3(), pb = new THREE.Vector3(); game(rec('foe', 'head', 0, 1)); let peak = 0, side = 0;
  for (let i = 0; i < 30; i++) { T += DT * 1000; a.update(DT, STILL); b.update(DT, STILL); a.g.updateMatrixWorld(true); b.g.updateMatrixWorld(true); ha.getWorldPosition(pa); hb.getWorldPosition(pb); if (pa.z - pb.z > peak) peak = pa.z - pb.z; side = Math.max(side, Math.abs(pa.x - pb.x)); }
  ha.getWorldPosition(pa); hb.getWorldPosition(pb); const back = pa.distanceTo(pb);
  check('the soldier: a headshot along +z puts the head back along +z (vs an unhit twin) and not sideways', peak > .5 && side < .05 * peak, [peak.toFixed(3), side.toFixed(3)]);
  check('…0.5 s on, the pose is exactly the twin\'s (nothing built up)', back < 1e-9, back);
  const c = soldier('Foe'); T += 1; game(rec('foe', 'head', 0, 1)); c.update(DT, STILL); const hc = headOf(c); c.g.updateMatrixWorld(true); const q0 = hc.getWorldQuaternion(new THREE.Quaternion()).clone(); T += F.TAU * 1000; c.update(DT, DEAD); c.g.updateMatrixWorld(true);
  check('…a dead body: no flinch (the ragdoll has it)', c.ragdoll?.active === true || hc.getWorldQuaternion(new THREE.Quaternion()).angleTo(q0) < .3); a.dispose(); b.dispose(); c.dispose(); }
// 5. (1.9.4 final) the hit boxes take the same flinch — from gd-flinch-pose.js (no three.js: the host loads it), never from this drawing module
{ const src = f => readFileSync(new URL('../dist/' + f, import.meta.url), 'utf8'); const readers = ['gd-hitboxes.js', 'combat-logic.js', 'arena-logic.js'].filter(f => existsSync(new URL('../dist/' + f, import.meta.url)) && /from '\.\/gd-flinch\.js'/.test(src(f))), pose = src('gd-flinch-pose.js');
  check('the hit boxes and the host\'s combat never import gd-flinch.js (three.js, the drawing); the host and the shooter pose the capsules\' flinch from gd-flinch-pose.js — the same constants (tests/gd-flinch-pose.mjs compares the numbers)', readers.length === 0 && !/three\.module/.test(pose) && /flinchAt/.test(src('combat-logic.js')) && [['TAU', F.TAU], ['END', F.END], ['FRESH', F.FRESH], ['MAX', F.MAX], ['TW', F.TW], ['TW_R', F.TW_R]].every(([k, v]) => new RegExp('\\b' + k + ' = ' + String(v).replace('0.', '\\.?0?\\.').replace('.', '\\.')).test(pose) || pose.includes(k + ' = ' + String(v).replace(/^0\./, '.'))), readers.join(', ')); }
// 6. nothing allocated per frame
{ let sink = 0; const bad = () => { for (let i = 0; i < 2000; i++) { const a = [1, 2, 3].map(x => x * 2); sink = (sink + a[1] + ('Foe' + i).toLowerCase().length) % 7; } };
  bad(); const db = allocOf(bad); check('the allocation check sees allocation (a 3-number array and a string a frame, 2000 frames: > 100 KB)', db > 100000, db + ' bytes');
  const s = soldier('Foe'); s.update(DT, STILL); const P = [], at = s.g; s.g.traverse(o => { if (o.isGroup && o.children.some(c => c.isMesh)) P.push(o); }); const torso = P.find(o => o.children.some(HEADY)), head = headOf(s);
  game(rec('foe', 'head', 0, 1), rec('foe', 'chest', 1, 0, { p: [1, 7, 0] }), rec('bob', 'legs', 0, 1)); const t0 = T;
  const frame = k => { for (let i = 0; i < k; i++) { T = t0 + (i % 250); if (F.flinchOf('Foe', out, at)) { F.flinchTurn(torso, out, F.FT, 1, 1); F.flinchTurn(head, out, F.FH); } F.flinchOf('Nobody', out, at); } };
  const clock = k => { for (let i = 0; i < k; i++) T = t0 + (i % 250); };   // (the test's own clock alone: its number written each frame)
  for (let r = 0; r < 60; r++) { frame(2000); clock(2000); } let da = Infinity, dc = 0; for (let r = 0; r < 5; r++) { const c = allocOf(() => clock(20000)), a = allocOf(() => frame(20000)); if (a - c < da) { da = a - c; dc = c; } }
  check('flinchOf + flinchTurn: 20 000 frames with fresh hits allocate nothing (< 1 byte a frame over the test\'s own clock)', da < 20000, `${da} bytes over the clock's ${dc}`); s.dispose(); }
// 7. CS2's agents (imported on this computer)
const DIRS = ['user-assets/agents/', homedir() + '/Library/Application Support/Global Defensive/assets/agents/', homedir() + '/Library/Application Support/Global Defensive/user-assets/agents/'], FILES = ['cs2_ct.glb', 'cs2_t.glb', 'cs2_anims.glb'];
const DIR = DIRS.find(d => FILES.every(f => existsSync(d + f)));
if (!DIR) console.log('SKIP (CS2 agents): none imported on this computer (tools/import-cs2-models.mjs)');
else { const { useAgents, makeAgent } = await import('../dist/cs2-agents.js'), { gltfLoader } = await import('../dist/gltf-loader.js');
  const parse = f => { const b = readFileSync(DIR + f); return new Promise((res, rej) => gltfLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '', res, rej)); };
  const [ct, t, anims] = await Promise.all(FILES.map(parse)); useAgents({ ct: ct.scene, t: t.scene });
  const bone = (a, n) => { let r = null; a.g.traverse(o => { if (!r && o.isBone && o.name.toLowerCase() === n) r = o; }); return r; };
  const sane = a => { let bad = null; a.g.updateMatrixWorld(true); a.g.traverse(o => { if (!bad && o.isBone && !o.matrixWorld.elements.every(Number.isFinite)) bad = o.name; }); return bad; };
  const pair = (label, S) => { GAME = { mode: 'arena', combat: { bl: [], down: {} } }; const a = makeAgent({ name: 'Foe' }, 'ct'), b = makeAgent({ name: 'Twin' }, 'ct'); new THREE.Group().add(a.g); new THREE.Group().add(b.g); a.setWeapon('ak'); b.setWeapon('ak');
    for (let i = 0; i < 40; i++) { T += DT * 1000; a.update(DT, S); b.update(DT, S); }
    const ha = bone(a, 'head_0'), hb = bone(b, 'head_0'), ra = bone(a, 'hand_r'), rb = bone(b, 'hand_r'), pa = new THREE.Vector3(), pb = new THREE.Vector3(), w = new THREE.Vector3(); let peak = 0, gunOff = 0, bad = null;
    const gunOf = x => x.g.getObjectByName('wpn-turn') || null, ga = gunOf(a), gb = gunOf(b);
    game(rec('foe', 'head', 0, 1));
    for (let i = 0; i < 40; i++) { T += DT * 1000; a.update(DT, S); b.update(DT, S); a.g.updateMatrixWorld(true); b.g.updateMatrixWorld(true); ha.getWorldPosition(pa); hb.getWorldPosition(pb); peak = Math.max(peak, pa.z - pb.z);
      if (ga && gb && ra && rb) { ga.getWorldPosition(w); const da = w.distanceTo(ra.getWorldPosition(pa)); gb.getWorldPosition(w); gunOff = Math.max(gunOff, Math.abs(da - w.distanceTo(rb.getWorldPosition(pb)))); }
      bad ??= sane(a); }
    let worst = 0; const qa = new THREE.Vector3(), qb = new THREE.Vector3(); a.g.updateMatrixWorld(true); b.g.updateMatrixWorld(true); const BA = [], BB = []; a.g.traverse(o => { if (o.isBone) BA.push(o); }); b.g.traverse(o => { if (o.isBone) BB.push(o); });
    for (let i = 0; i < BA.length; i++) worst = Math.max(worst, BA[i].getWorldPosition(qa).distanceTo(BB[i].getWorldPosition(qb)));
    check(`CS2 agent (${label}): a headshot along +z puts the head back along +z vs an unhit twin, no bone NaN`, peak > .3 && !bad, [peak.toFixed(3), bad || 'sane']);
    check(`…the gun stays in the right hand (hand ↔ gun as the twin's within 0.05 units)`, gunOff < .05, gunOff.toFixed(4));
    check(`…0.67 s on, every bone where the twin's is (nothing built up under the clips)`, worst < 1e-3, worst.toExponential(2)); a.dispose?.(); b.dispose?.(); };
  pair('posed here, no clips', STILL); useAgents({}, anims.animations); pair('CS2 clips, standing still', STILL); pair('CS2 clips, walking', { ...STILL, speed: 20 }); }
console.log(`${ok === n ? 'PASS' : 'FAIL'}: gd-flinch · ${ok} of ${n}`); process.exit(ok === n ? 0 : 1);
