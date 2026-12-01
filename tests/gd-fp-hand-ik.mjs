// 1.9.4 INSPECT ("some guns' inspect has mis-timing with hand"): CS2's hand IK in first person (fp-view.js addHandTargets
// / handIK). CS2's viewmodel.vnmgraph puts every item's pose through LeftHandIK (hand_L onto wpnHand_L, 0.2 s blend, off
// inside WPN_DISABLE_LEFT_HAND_IK) and RightHandIK (hand_R onto wpnHand_R, always): the targets ride on the gun, so a
// crossfade — the 0.3 s re-press restart, an inspect's start and end, E / G — keeps the hands on it. GD's sets have no
// wpnHand bones; before 1.9.4 a crossfade blended the arms on their own and the hands left the gun (up to 57 cm on the
// installed sets, gd-plans/b16/inspect). Synthetic sets (no CS2 files): a rigid arm (arm_upper → arm_lower → hand, as
// in every CS2 clip) holding a grip on a gun that turns ±50° between two inspect clips; then the installed sets, when
// this computer has them (user-assets/fp).
//   node tests/gd-fp-hand-ik.mjs
import assert from 'node:assert/strict'; import { readFileSync, existsSync, writeFileSync, mkdtempSync } from 'node:fs'; import { execFileSync } from 'node:child_process'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..') + '/';
let n = 0; const ok = (name, c, d = '') => { n++; assert(c, name + (d !== '' ? ' · ' + String(d).slice(0, 400) : '')); console.log('PASS ' + name + (d !== '' ? ' · ' + String(d).slice(0, 200) : '')); };
let T = 1000; globalThis.performance = { now: () => T, mark() {}, measure() {}, getEntriesByName: () => [] };
globalThis.self ??= globalThis; globalThis.createImageBitmap ??= async () => ({ width: 1, height: 1, close() {} });
globalThis.document ??= { createElementNS: () => ({ addEventListener() {}, removeEventListener() {}, style: {} }), createElement: () => ({ getContext: () => new Proxy({}, { get: () => () => {} }) }), getElementById: () => null };
{ const w = console.warn; console.warn = (...a) => { if (!/PropertyBinding|fetch failed/.test(String(a[0]) + String(a[2] ?? ''))) w(...a); }; const l = console.log; console.log = (...a) => { if (!/^model .* fetch failed/.test(String(a.join(' ')))) l(...a); }; }
const THREE = await import('../dist/three.module.js'), F = await import('../dist/fp-view.js');
const RND = Math.random, Q = []; Math.random = () => Q.length ? Q.shift() : RND(); const pin = (...r) => { Q.length = 0; Q.push(...r); };
// ── a synthetic CS2-data set ──
// The grip (the hand in the gun's frame) is the same in every clip; the gun's pose differs: idle straight ahead,
// inspect turned +50° (yaw) and up, inspect2 −50° and rolled. Each clip: the hand = gun × grip, the rigid arm behind it.
const GRIP = { L: [new THREE.Vector3(-.04, -.02, -.22), new THREE.Quaternion().setFromEuler(new THREE.Euler(.3, .2, -.4))], R: [new THREE.Vector3(.02, -.06, .05), new THREE.Quaternion().setFromEuler(new THREE.Euler(-.2, .1, .5))] };
const UP_TO_HAND = new THREE.Vector3(0, 0, -.58);   // (arm_lower 0.30 m down arm_upper, the hand 0.28 m on: a straight arm)
const gunAt = (name, t) => { const k = name === 'idle' ? 0 : name === 'inspect' ? Math.min(1, t / .6) : -Math.min(1, t / .6), wob = name === 'idle' ? 0 : .1 * Math.sin(t * 3);
  return [new THREE.Vector3(.12 + .05 * k, -.14 + .04 * Math.abs(k), -.45), new THREE.Quaternion().setFromEuler(new THREE.Euler(.35 * Math.abs(k) + wob, .87 * k, name === 'inspect2' ? .6 * k : 0))]; };
function mkGltf(names, dur, extra = [], sparseL = []) {   // (sparseL: clips whose left arm has 2 keys only while the gun moves — the Smoke's, Flash's and Decoy's inspects)
  const sc = new THREE.Group(), cam = new THREE.PerspectiveCamera(); cam.name = 'FPCam'; cam.userData = { metres: true, vfov: 60 }; sc.add(cam);
  const glove = new THREE.Group(); glove.name = 'glove_root'; sc.add(glove); const wm = new THREE.Group(); wm.name = 'weapon_model'; sc.add(wm); const wb = new THREE.Bone(); wb.name = 'weapon'; wm.add(wb);
  for (const s of ['L', 'R']) { const up = new THREE.Bone(), lo = new THREE.Bone(), h = new THREE.Bone(); up.name = 'arm_upper_' + s; lo.name = 'arm_lower_' + s; h.name = 'hand_' + s; lo.position.set(0, 0, -.3); h.position.set(0, 0, -.28); up.add(lo); lo.add(h); glove.add(up); }
  const clips = names.map(nm => { const D = dur[nm], times = []; for (let t = 0; t < D - 1e-6; t += 1 / 30) times.push(+t.toFixed(5)); times.push(D); const tr = { wp: [], wq: [], L: [[], []], R: [[], []] };
    for (const t of times) { const [gp, gq] = gunAt(nm, t); tr.wp.push(...gp.toArray()); tr.wq.push(...gq.toArray());
      for (const s of ['L', 'R']) { const hq = gq.clone().multiply(GRIP[s][1]), hp = GRIP[s][0].clone().applyQuaternion(gq).add(gp), up = hp.clone().sub(UP_TO_HAND.clone().applyQuaternion(hq)); tr[s][0].push(...up.toArray()); tr[s][1].push(...hq.toArray()); } }
    return new THREE.AnimationClip(nm, D, [new THREE.VectorKeyframeTrack('weapon.position', times, tr.wp), new THREE.QuaternionKeyframeTrack('weapon.quaternion', times, tr.wq),
      ...['L', 'R'].flatMap(s => { if (s === 'L' && sparseL.includes(nm)) { const n = times.length - 1; return [new THREE.VectorKeyframeTrack('arm_upper_L.position', [0, D], [...tr.L[0].slice(0, 3), ...tr.L[0].slice(3 * n, 3 * n + 3)]), new THREE.QuaternionKeyframeTrack('arm_upper_L.quaternion', [0, D], [...tr.L[1].slice(0, 4), ...tr.L[1].slice(4 * n, 4 * n + 4)])]; }
        return [new THREE.VectorKeyframeTrack('arm_upper_' + s + '.position', times, tr[s][0]), new THREE.QuaternionKeyframeTrack('arm_upper_' + s + '.quaternion', times, tr[s][1])]; })]); });
  return { scene: sc, animations: clips.concat(extra) };
}
const DUR = { idle: 1, draw: 1, inspect: 5.6, inspect2: 5.6, reload: 2, fire: .5 };
const NAMES = ['idle', 'draw', 'inspect', 'inspect2', 'reload', 'fire'];
const META = { variants: { inspect: [1, 1], t: {} } };
const mk = (id, meta = META, names = NAMES, extra = [], sparseL = []) => { const g = mkGltf(names, DUR, extra, sparseL); const s = F.buildAuthored(g, null, id, null, null, meta); return { s, g }; };
const step = (s, sec, each) => { for (let l = sec; l > 1e-9; l -= 1 / 60) { const w = Math.min(l, 1 / 60); T += w * 1000; s.update(w); each?.(); } };
// the hand's distance from its grip on the gun (cm), in the set's own frame
const gripErr = (g, side) => { const sc = g.scene, wb = sc.getObjectByName('weapon'), h = sc.getObjectByName('hand_' + side); sc.parent?.updateMatrixWorld?.(true); let top = sc; while (top.parent) top = top.parent; top.updateMatrixWorld(true);
  const rel = new THREE.Matrix4().copy(wb.matrixWorld).invert().multiply(h.matrixWorld), p = new THREE.Vector3(), q = new THREE.Quaternion(), s3 = new THREE.Vector3(); rel.decompose(p, q, s3); return [p.distanceTo(GRIP[side][0]) * 100, q.angleTo(GRIP[side][1]) * 180 / Math.PI]; };
const worst = (g, A) => { for (const s of ['L', 'R']) { const e = gripErr(g, s); A[0] = Math.max(A[0], e[0]); A[1] = Math.max(A[1], e[1]); } };
ok('H0 fp-view.js has CS2\'s hand IK (addHandTargets, handIK, the Deagle\'s WPN_DISABLE_LEFT_HAND_IK windows, the knives\' state event)', typeof F.addHandTargets === 'function' && typeof F.handIK === 'function' && F.HAND_IK_BLEND?.L === .2 && F.HAND_IK_BLEND?.R === 0 && F.NO_LEFT_IK?.deagle?.inspect?.[0]?.[0] === .3 && typeof F.leftIKOffState === 'function');
// H1: F, then F again 1.2 s in (the ForceRestart, 0.3 s InOutQuad) from the +50° gun to the −50° one — the hands stay on
// the grip all through the blend (the old pipeline: blended arm and gun apart)
{ const { s, g } = mk('ak'); s.hold('ak', { draw: false }); s.update(0); step(s, .5); pin(.25); s.inspect('F'); const enter = [0, 0]; step(s, 1.2, () => worst(g, enter));
  pin(.75); s.inspect('F'); const re = [0, 0]; let blendFrames = 0; step(s, .5, () => { worst(g, re); if (s.blending) blendFrames++; });
  ok('H1 re-press (inspect → inspect2, 0.3 s blend): both hands on the grip every frame, within 0.05 cm / 0.05° (the clips\' own play between keys: the gun and the arm interpolate apart by up to 0.02 cm, and the targets follow the clip)', blendFrames >= 15 && re[0] < .05 && re[1] < .05, `${re[0].toFixed(4)} cm ${re[1].toFixed(4)}° over ${blendFrames} blend frames`);
  ok('H1 …and through the inspect\'s own 0.3 s enter blend from idle', enter[0] < .05 && enter[1] < .05, enter.map(x => x.toFixed(4)).join(' '));
  const ex = [0, 0]; step(s, .8); s.cancelInspect({ exit: true }); step(s, .5, () => worst(g, ex));
  ok('H1 …and E / G: back to idle with the 0.3 s Inspect → Idle blend', ex[0] < .05 && ex[1] < .05, ex.map(x => x.toFixed(4)).join(' '));
  const rl = [0, 0]; pin(.25); s.inspect('F'); step(s, 1); s.reload(); step(s, .3, () => worst(g, rl));
  ok('H1 …and an inspect cut by a reload (0.2 s GLOBAL → Reload)', rl[0] < .05 && rl[1] < .05, rl.map(x => x.toFixed(4)).join(' ')); }
// H2: one clip on its own plays as made — the IK leaves the arm where the clip has it (FK = target)
{ const { s, g } = mk('ak'); s.hold('ak', { draw: false }); s.update(0); pin(.25); s.inspect('F'); step(s, 1.5); const up = g.scene.getObjectByName('arm_upper_L'), c = g.animations.find(a => a.name === 'inspect');
  const t = s.clipTime, ip = c.tracks.find(x => x.name === 'arm_upper_L.position').createInterpolant(), want = new THREE.Vector3().fromArray(ip.evaluate(t));
  ok('H2 a clip alone (no blend): the IK leaves the arm on the clip\'s own keys (≤ 0.01 mm) and the hand on the grip', !s.blending && up.position.distanceTo(want) < 1e-5 && gripErr(g, 'L')[0] < .01, `${(up.position.distanceTo(want) * 1000).toFixed(4)} mm`); }
// H3: the Deagle's WPN_DISABLE_LEFT_HAND_IK (its two inspects, 0.3–5.0 s / 0.267–5.1 s): the left hand's IK blends out
// over 0.2 s inside it, back in over 0.2 s after; the right hand's never
{ const { s } = mk('deagle', { variants: { inspect: [2, 1], t: {} } }); s.hold('deagle', { draw: false }); s.update(0); pin(.1); s.inspect('F'); const W = s.handIKWeights; const at = [];
  step(s, .25); at.push(W.L); step(s, .15); at.push(W.L); step(s, .2); at.push(W.L); step(s, 4.35); at.push(W.L); step(s, .15); at.push(W.L); step(s, .15); at.push(W.L, W.R);
  ok('H3 Deagle lookat01: left-hand IK 1 before 0.3 s, ramps to 0 by 0.5 s, stays 0 to 5.0 s, back to 1 by 5.2 s; right hand 1 throughout', at[0] === 1 && at[1] > .2 && at[1] < .8 && at[2] === 0 && at[3] === 0 && at[4] > .2 && at[4] < .8 && at[5] === 1 && at[6] === 1, at.map(x => x.toFixed(2)).join(' '));
  const { s: s2 } = mk('ak'); s2.hold('ak', { draw: false }); s2.update(0); pin(.1); s2.inspect('F'); step(s2, 2); ok('H3 …the AK has no such window: its left hand stays on the gun (weight 1)', s2.handIKWeights.L === 1); }
// H4: a manifest that carries the window (export_missing.py from 1.9.4: t[clip].noLeftIK) — read, and used before the table
{ const meta = { variants: { inspect: [1, 1], t: { inspect: { noLeftIK: [[1, 2]] }, inspect2: { noLeftIK: [[0, 'x']] } } } }; const V = F.inspectVariants(meta.variants, n => NAMES.includes(n), 'ak');
  ok('H4 inspectVariants keeps a clip\'s noLeftIK spans (bad ones dropped)', JSON.stringify(V.t.inspect?.noLeftIK) === '[[1,2]]' && !V.t.inspect2, JSON.stringify(V.t));
  const { s } = mk('ak', meta); s.hold('ak', { draw: false }); s.update(0); pin(.25); s.inspect('F'); step(s, 1.4); const mid = s.handIKWeights.L; step(s, 1); ok('H4 …and played: off inside 1–2 s, on after', mid === 0 && s.handIKWeights.L === 1, `${mid} ${s.handIKWeights.L}`); }
// H5: the targets — two per set, made once; every clip gets their tracks except the R8's additive prepare layer
{ const zero = new THREE.VectorKeyframeTrack('arm_upper_L.position', [0, .5], [0, 0, 0, 0, 0, 0]), prep = new THREE.AnimationClip('prepare', .5, [zero, new THREE.QuaternionKeyframeTrack('weapon.quaternion', [0, .5], [0, 0, 0, 1, 0, 0, 0, 1])]);
  const { s, g } = mk('revolver', META, NAMES, [prep]); const tg = []; g.scene.traverse(o => { if (/^wpnHand_/.test(o.name)) tg.push(o.name); });
  const tracks = c => c.tracks.filter(t => t.name.startsWith('wpnHand_')).length;
  ok('H5 wpnHand_L / wpnHand_R made once under the weapon bone; 4 tracks on every clip, none on the additive prepare layer', tg.sort().join() === 'wpnHand_L,wpnHand_R' && g.animations.filter(c => c.name !== 'prepare').every(c => tracks(c) === 4) && tracks(prep) === 0 && !!s.handIK?.L && !!s.handIK?.R, tg.join() + ' ' + g.animations.map(c => c.name + ':' + tracks(c)).join(' '));
  F.addHandTargets(g.scene, g.animations); ok('H5 …made again on the same scene: no second set of targets or tracks', g.animations.filter(c => c.name !== 'prepare').every(c => tracks(c) === 4) && g.scene.getObjectByName('weapon').children.length === 2); }
// H6: the left-hand view (Settings: the whole view mirrored, a negative scale above the set) — the IK works in the set's
// own frame, so the hands stay on the grip the same
{ const { s, g } = mk('ak'); const mirror = new THREE.Group(); mirror.scale.set(-1.3, 1.3, 1); mirror.add(s.root); s.hold('ak', { draw: false }); s.update(0); pin(.25); s.inspect('F'); step(s, 1.2); pin(.75); s.inspect('F'); const re = [0, 0]; step(s, .5, () => worst(g, re));
  ok('H6 mirrored (left-hand) view: the re-press keeps both hands on the grip (≤ 0.05 cm)', re[0] < .05 && re[1] < .05, re.map(x => x.toFixed(4)).join(' ')); }
// H7: a set from before CS2 data (no metres camera: the packs) gets no targets; nothing else changes for it
{ const g = mkGltf(NAMES, DUR); g.scene.getObjectByName('FPCam').userData = {}; const s = F.buildAuthored(g, null, 'ak', null, null, META); ok('H7 a non-CS2 set: no hand IK', s.handIK === null && !g.scene.getObjectByName('wpnHand_L')); }
// H8: the importer writes the window (tools/cs2-fp/export_missing.py windows: WPN_DISABLE_LEFT_HAND_IK → noLeftIK, seconds)
{ const EM = ROOT + 'tools/cs2-fp/export_missing.py', tmp = mkdtempSync(path.join(os.tmpdir(), 'gd-handik-'));
  writeFileSync(tmp + '/d.txt', `{\n\tm_flDuration = 5.6667\n\tm_events = \n\t[\n\t\t{\n\t\t\t_class = "CNmIDEvent"\n\t\t\tm_flStartTime = \n\t\t\t{\n\t\t\t\tm_flValue = 0.052941\n\t\t\t}\n\t\t\tm_flDuration = \n\t\t\t{\n\t\t\t\tm_flValue = 0.829412\n\t\t\t}\n\t\t\tm_ID = "WPN_DISABLE_LEFT_HAND_IK"\n\t\t},\n\t]\n}`);
  const PY = `import sys, json\np, t = sys.argv[1], sys.argv[2]; src = open(p).read(); ns = {'__file__': p}; sys.argv = [p, '--work', t]; exec(src[:src.index('def run(')], ns)\nprint(json.dumps(ns['windows'](ns['clip_events'](open(t + '/d.txt').read())[1])))`;
  const R = JSON.parse(execFileSync('python3', ['-I', '-c', PY, EM, tmp], { encoding: 'utf8' }));
  ok('H8 export_missing.py: the Deagle lookat01\'s WPN_DISABLE_LEFT_HAND_IK event → noLeftIK [[0.3, 5.0]] s', JSON.stringify(R.noLeftIK) === '[[0.3,5]]', JSON.stringify(R)); }
// H10: the knives (CS2: the KnifeGraph state of every knife variation carries WPN_DISABLE_LEFT_HAND_IK — entry, fully in
// state, exit — so LeftHandIK is never on there; only the right hand is IK'd): no left target, left weight 0 through an
// inspect, a re-press and E, and in the re-press blend the left hand goes where the blended clips put it (off the grip, as in
// CS2), the right hand stays on its grip
{ ok('H10 leftIKOffState: every knife set GD has (the default CT / T, the eight star knives, the Karambit), no gun, grenade, C4 or Zeus', ['knife', 'knife-t', 'karambit', 'butterfly', 'stiletto', 'm9', 'bayonet', 'skeleton', 'talon', 'flip', 'nomad', 'cs2_flip'].every(F.leftIKOffState) && !['ak', 'deagle', 'usps', 'zeus', 'c4', 'smoke', 'he', 'molotov', 'revolver', 'elite'].some(F.leftIKOffState));
  const { s, g } = mk('flip', { variants: { inspect: [1, 1], t: {} } }); s.hold('flip', { draw: false }); s.update(0); step(s, .5); const Ls = [];
  pin(.25); s.inspect('F'); step(s, 1.2, () => Ls.push(s.handIKWeights.L)); pin(.75); s.inspect('F'); let offL = 0, onR = 0, bf = 0; step(s, .5, () => { Ls.push(s.handIKWeights.L); if (s.blending) { bf++; offL = Math.max(offL, gripErr(g, 'L')[0]); onR = Math.max(onR, gripErr(g, 'R')[0]); } });
  s.cancelInspect({ exit: true }); step(s, .4, () => Ls.push(s.handIKWeights.L));
  ok('H10 a knife: no left-hand target, the left weight 0 every frame of an inspect, a re-press and E', !s.handIK?.L && !!s.handIK?.R && !g.scene.getObjectByName('wpnHand_L') && Ls.length > 100 && Ls.every(w => w === 0), `${Ls.length} frames, max ${Math.max(...Ls)}`);
  ok('H10 …in its re-press blend the left hand is the blended clips\' (off the grip, > 1 cm), the right hand on its grip (< 0.05 cm)', bf >= 15 && offL > 1 && onR < .05, `L ${offL.toFixed(2)} cm, R ${onR.toFixed(4)} cm over ${bf} blend frames`);
  // a gun drawn after a knife: its left hand's IK blends in over 0.2 s (the knife state's exit); after a gun: on at once
  const { s: gun } = mk('ak'); gun.hold('ak', { draw: false }); gun.hold('ak', { draw: true }); const w0 = gun.handIKWeights.L; step(gun, .1); const w1 = gun.handIKWeights.L; step(gun, .15); const w2 = gun.handIKWeights.L;
  s.hold('flip', { draw: false }); gun.hold('ak', { draw: true }); const w3 = gun.handIKWeights.L; step(gun, .1); const w4 = gun.handIKWeights.L; step(gun, .15);
  ok('H10 …a gun drawn after the knife: left weight 0 → 1 over 0.2 s; after a gun: 1 at once', w3 === 0 && w4 > .3 && w4 < .7 && gun.handIKWeights.L === 1 && w0 === 1 && w1 === 1 && w2 === 1, [w0, w1, w2, w3, w4, gun.handIKWeights.L].map(x => x.toFixed(2)).join(' ')); }
// H11: a clip whose left arm has two keys while the gun moves at 30 keys a second (the Smoke's, Flash's and Decoy's
// inspects): played alone, the IK leaves the left hand where the clip puts it every frame (the target keyed only at the
// hand's own key times was a straight blend between its end poses — the left hand pulled up to an arm's length away)
{ const { s, g } = mk('smoke', { variants: { inspect: [1], t: {} } }, NAMES, [], ['inspect']); const c = g.animations.find(a => a.name === 'inspect'), up = g.scene.getObjectByName('arm_upper_L'), ip = c.tracks.find(x => x.name === 'arm_upper_L.position').createInterpolant();
  s.hold('smoke', { draw: false }); s.update(0); step(s, .5); pin(.1); s.inspect('F'); let worstMm = 0, nf = 0; step(s, 5, () => { if (s.blending) return; nf++; worstMm = Math.max(worstMm, up.position.distanceTo(new THREE.Vector3().fromArray(ip.evaluate(s.clipTime))) * 1000); });
  ok('H11 sparse left-arm keys, a clip alone: the left arm stays on the clip\'s own pose (≤ 0.5 mm) every frame', nf > 200 && worstMm <= .5, `${worstMm.toFixed(3)} mm over ${nf} frames`); }
// H9: the installed CS2 sets (skipped without them): every set's every inspect variant, F again at 25 %, 50 % and 75 %
// of it into each variant, and E at 50 %: both hands on CS2's targets every frame (the Deagle's left hand inside its
// window excepted: it lets go there in CS2 too)
const UA = ROOT + 'user-assets/';
if (!existsSync(UA + 'fp/cs2_ak.glb') || !existsSync(UA + 'manifest.json')) console.log('SKIP H9: no CS2 first-person sets on this computer');
else { const { gltfLoader } = await import('../dist/gltf-loader.js'), VM = JSON.parse(readFileSync(UA + 'manifest.json', 'utf8')).models.viewmodels;
  const parse = f => { const b = readFileSync(f); return new Promise((res, rej) => gltfLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '', res, rej)); };
  const I = new THREE.Matrix4(), a = new THREE.Vector3(), c = new THREE.Vector3(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion(); const rows = []; let sets = 0, frames = 0, worstAll = [0, ''], soloN = 0, soloW = [0, ''];
  for (const key of Object.keys(VM).filter(k => k.startsWith('cs2_')).sort()) { const id = key.slice(4); if (!existsSync(UA + 'fp/' + key + '.glb')) continue; const g = await parse(UA + 'fp/' + key + '.glb'), s = F.buildAuthored(g, null, id, null, null, VM[key]), K = s.handIK; sets++;
    if (!K) { rows.push(id + ': no targets'); continue; } const sc = g.scene, V = F.inspectVariants(VM[key]?.variants, x => s.hasClip(x), id), names = V.inspect.map(d => d[0]);
    const roll = i => { let t = 0; for (const w of V.inspW) t += w; let u = 0; for (let k = 0; k < i; k++) u += V.inspW[k]; return (u + V.inspW[i] / 2) / t; };
    const own = {}; for (const nm of names) { const c = g.animations.find(x => x.name === nm); own[nm] = {}; for (const sd of ['L', 'R']) { const tr = c.tracks.find(x => x.name === 'arm_upper_' + sd + '.position'); if (tr) own[nm][sd] = tr.createInterpolant(); } }
    const solo = () => { if (s.blending || !s.inspectActive || [...s.liveActions].filter(x => x.getEffectiveWeight() > 0).length !== 1) return; const O = own[s.inspectClip]; if (!O) return; soloN++; for (const sd of ['L', 'R']) { const ip = O[sd]; if (!ip) continue; const d = K[sd] || sd === 'L' ? sc.getObjectByName('arm_upper_' + sd).position.distanceTo(a.fromArray(ip.evaluate(s.clipTime))) * 100 : 0; if (d > soloW[0]) soloW = [d, `${id} ${sd} ${s.inspectClip}@${s.clipTime.toFixed(2)}`]; } };
    let W = [0, 0, '']; const meas = tag => { frames++; solo(); s.root.updateMatrixWorld(true); I.copy(sc.matrixWorld).invert(); for (const sd of ['L', 'R']) { const k = K[sd]; if (!k || (sd === 'L' && s.handIKWeights.L < 1)) continue;
      a.setFromMatrixPosition(k.h.matrixWorld).applyMatrix4(I); c.setFromMatrixPosition(k.t.matrixWorld).applyMatrix4(I); k.h.getWorldQuaternion(qa); k.t.getWorldQuaternion(qb); const d = a.distanceTo(c) * 100, an = qa.angleTo(qb) * 180 / Math.PI; if (d > W[0] || an > W[1]) W = [Math.max(d, W[0]), Math.max(an, W[1]), sd + ' ' + tag]; } };
    for (const [vi, nm] of names.entries()) { const D = g.animations.find(x => x.name === nm).duration;
      for (const f of [.25, .5, .75]) for (const [vj, nj] of names.entries()) { s.cancelInspect(); s.hold(id, { draw: false }); s.update(0); step(s, .3); pin(roll(vi)); s.inspect('F'); step(s, D * f); pin(roll(vj)); s.inspect('F'); step(s, .45, () => meas(`${nm}@${(D * f).toFixed(2)}→${nj}`)); }
      s.cancelInspect(); s.hold(id, { draw: false }); s.update(0); step(s, .3); pin(roll(vi)); s.inspect('F'); step(s, D + .2, solo);   // (the whole clip alone: H12)
      s.cancelInspect(); s.hold(id, { draw: false }); s.update(0); step(s, .3); pin(roll(vi)); s.inspect('F'); step(s, D * .5); s.cancelInspect({ exit: true }); step(s, .4, () => meas(`${nm} E@${(D * .5).toFixed(2)}`)); }
    if (W[0] > worstAll[0]) worstAll = [W[0], id + ' ' + W[2]]; if (W[0] >= .1 || W[1] >= .5) rows.push(`${id} ${W[0].toFixed(3)} cm ${W[1].toFixed(2)}° (${W[2]})`); }
  ok(`H9 the installed sets (${sets}): through re-press restarts and E, both hands on CS2's targets (< 0.1 cm, < 0.5°) every frame`, sets > 0 && rows.length === 0, rows.join(' | ') || `${frames} frames, worst ${worstAll[0].toFixed(4)} cm (${worstAll[1]})`);
  ok(`H12 the installed sets: every inspect clip played alone keeps both arms on the clip's own pose (< 0.1 cm) — the IK changes nothing CS2's clip did not have`, soloN > 1000 && soloW[0] < .1, `${soloN} frames, worst ${soloW[0].toFixed(4)} cm (${soloW[1]})`); }
console.log(`gd-fp-hand-ik: ${n} checks passed`);
