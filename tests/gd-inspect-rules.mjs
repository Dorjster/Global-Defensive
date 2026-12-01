// ITEM 9 (1.9.2): inspect as CS2 — the rules round it, and the skin / name tag on the weapon (StatTrak™ removed in 1.9.4).
//  1. weapons.js on a fake clock with a synthetic CS2-like set (no Valve data): what ends an inspect (fire, scope, reload,
//     switch, drop and use — G and E in lab.js), what does not (moving, crouching, jumping, landing), F in freeze time
//     (no firing allowed, inspect allowed), R with a full magazine (an inspect press), no inspect while planting or
//     defusing (and one playing is cut when the plant or the defuse starts), a re-press during an inspect (1.9.3: CS2's
//     ForceRestart — from the start with a new roll; the b6 loop latch is gone);
//  2. gd-vm-modules.js: CS2's attachments for every skinnable set, the name plate under its bone, the name, painted only
//     on change, the Low/Medium/High paint sizes; no StatTrak™ module ever built or shown (1.9.4: removed) — not for a
//     record that still says st: true, not ERROR! in another player's hands; through weapons.js: the plate on a
//     name-tagged weapon in hand, still there mid-inspect with the skin, and never a counter;
//  3. lab.js wiring; and, when GD_ASSETS_DIR holds the CS2 first-person sets, each module sits on its real weapon.
//   node tests/gd-inspect-rules.mjs
import assert from 'node:assert/strict'; import { readFileSync, existsSync } from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..') + '/';
let n = 0; const ok = (name, c, d = '') => { n++; assert(c, name + (d !== '' ? ' · ' + String(d).slice(0, 400) : '')); console.log('PASS ' + name + (d !== '' ? ' · ' + String(d).slice(0, 160) : '')); };
let T = 1000; globalThis.performance = { now: () => T, mark() {}, measure() {}, getEntriesByName: () => [] };
globalThis.self ??= globalThis; globalThis.createImageBitmap ??= async () => ({ width: 1, height: 1, close() {} });
globalThis.document ??= { createElementNS: () => ({ addEventListener() {}, removeEventListener() {}, style: {} }), createElement: () => ({ getContext: () => new Proxy({}, { get: () => () => {} }) }), getElementById: () => null };
{ const w = console.warn; console.warn = (...a) => { if (!/PropertyBinding|fetch failed/.test(String(a[0]) + String(a[2] ?? ''))) w(...a); }; const l = console.log; console.log = (...a) => { if (!/^model .* fetch failed/.test(String(a.join(' ')))) l(...a); }; }
const THREE = await import('../dist/three.module.js'), F = await import('../dist/fp-view.js'), M = await import('../dist/gd-vm-modules.js'), B = await import('../dist/gd-bomb-anim.js');
// A canvas that records what was painted (fillRect colours, fillText) — the faces' content without a browser.
const paints = []; M.setCanvasForTest((w, h) => { const c = { width: w, height: h, log: [] }; const ctx = new Proxy({ fillRect(...a) { c.log.push(['rect', ctx.fillStyle]); }, fillText(t) { c.log.push(['text', t]); }, measureText: t => ({ width: t.length * h * .35 }) }, { get: (o, k) => k in o ? o[k] : (() => {}), set: (o, k, v) => { o[k] = v; return true; } }); c.getContext = () => ctx; paints.push(c); return c; });
const RND = Math.random, Q = []; Math.random = () => Q.length ? Q.shift() : RND(); const pin = (...r) => { Q.length = 0; Q.push(...r); };
const D = { idle: 1, draw: 1, fire: .5, reload: 2.2, inspect: 5.667, inspect2: 8.5 };
// a set with CS2's bones: hand_R and weapon_offset (the attachments' bone)
const gltf = (names, dur = D) => { const sc = new THREE.Group(), b = new THREE.Bone(), w = new THREE.Bone(); b.name = 'hand_R'; w.name = 'weapon_offset'; sc.add(b); b.add(w); const m = new THREE.Mesh(new THREE.BoxGeometry(.1, .1, .1), new THREE.MeshStandardMaterial({ name: 'cs2_weapon', map: new THREE.Texture() })); w.add(m);
  return { scene: sc, animations: names.map(nm => new THREE.AnimationClip(nm, dur[nm], [new THREE.VectorKeyframeTrack('hand_R.position', [0, dur[nm]], [0, 0, 0, 0, 0, 1])])) }; };
const DEAGLE = { variants: { inspect: [2, 1], t: { inspect: { loop: [2.933, 4.267] }, inspect2: { loop: [2.767, 3.667] } } } };
const mk = (id, names = ['idle', 'draw', 'fire', 'reload', 'inspect', 'inspect2'], meta = DEAGLE) => F.buildAuthored(gltf(names), null, id, null, null, meta);
const { createWeapons } = await import('../dist/weapons.js'), W = await import('../dist/weapons-data.js');
const MV = { speed: 0, max: 215 * W.HU, onGround: true, landedAgo: 9, ducked: false, vy: 0 };
const env = { fire: true, planting: false, tied: false, skin: null, mine: true };
function rig(id, set, own = [id, 'knife', 'he', 'c4']) { F.setAuthoredForTest(id, set); const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(74, 1.6, .1, 1000); scene.add(camera);
  const P = createWeapons({ scene, camera, effects: { shoot() {}, shootAt() {} }, arsenal: () => own, report: () => {}, canFire: () => env.fire, targets: () => [], move: () => MV, planting: () => env.planting, tied: () => env.tied, skinOf: () => env.skin, skinMine: () => env.mine });
  P.equip(id); const dm = (W.weaponById(id)?.deployMs || 1000) + 50; T += dm; P.update(dm / 1000); return P; }
const frames = (P, sec, each = null) => { for (let left = sec * 1000; left > 1e-6; left -= 1000 / 60) { const dt = Math.min(left, 1000 / 60); T += dt; P.update(dt / 1000); each?.(); } };
const fKey = P => { P.inspectHeld(true); const r = P.inspect('F'); P.inspectHeld(false); return r; };
const reset = () => { Object.assign(env, { fire: true, planting: false, tied: false, skin: null, mine: true }); Object.assign(MV, { speed: 0, onGround: true, landedAgo: 9, ducked: false, vy: 0 }); };

// ── 1. what ends an inspect, what doesn't ──
{ reset(); const s = mk('deagle'), P = rig('deagle', s);
  // moving, crouching, jumping, landing: the inspect plays on to its own end
  pin(.1); fKey(P); let lost = 0;
  frames(P, 4.5, () => { const t = T % 1500; MV.speed = t < 500 ? 250 * W.HU : 0; MV.ducked = t >= 500 && t < 900; MV.onGround = !(t >= 900 && t < 1300); MV.vy = MV.onGround ? 0 : 200; MV.landedAgo = MV.onGround ? (t - 1300) / 1000 : 0; if (!P.inspecting || !s.clipNow.startsWith('inspect')) lost++; });
  ok('running, walking, crouching, jumping and landing never end an inspect (4.5 s of lookat01: on screen every frame)', lost === 0 && P.inspecting, lost);
  frames(P, 2); ok('…and it ends by itself at its clip\'s end (5.667 s)', !P.inspecting && s.clipNow === 'idle'); reset();
  // E (use) / G (drop): cancelInspect — back to idle with the gun's Inspect → Idle blend (0.3 s InOutQuad), its sounds cut
  pin(.1); fKey(P); frames(P, 1); const c = P.cancelInspect(); frames(P, .15); const mid = s.blending; frames(P, .3);
  ok('E / G (cancelInspect): the inspect ends at once, the arms blend back to idle (gun: 0.3 s), nothing left pending', c === true && !P.inspecting && mid && s.clipNow === 'idle' && !s.inspectPending);
  ok('…with nothing playing it does nothing', P.cancelInspect() === false);
  // switch
  pin(.1); fKey(P); frames(P, .5); P.equip('knife'); ok('a switch ends it', !P.inspecting); P.equip('deagle'); frames(P, 1.5);
  // (stage 2 gap fix) Q — lastinv, the same equip path as invprev / invnext (lab.js): the inspect ends through endInspect,
  // the old set's clip cut to idle at once, F held let go of and any pending press dropped
  pin(.1); fKey(P); P.inspectHeld(true); pin(.1); P.inspect('F'); frames(P, .5); const q = P.lastInv; P.equip(q); P.inspectHeld(false);
  ok('Q (lastinv → the knife, as lab.js does): the inspect ends, the Deagle\'s clip cut to idle (0 s), no pending press', q === 'knife' && !P.inspecting && s.clipNow === 'idle' && !s.inspectLatched && !s.inspectPending, `${q} ${s.clipNow}`);
  P.equip('deagle'); frames(P, 1.5);
  // fire
  pin(.1); fKey(P); frames(P, .5); P.fire(); ok('a shot ends it at once', !P.inspecting && s.clipNow === 'fire'); frames(P, 1);
  // reload (magazine not full) / R with a full magazine
  pin(.1); fKey(P); frames(P, .5); const rl = P.reload({ repeat: false }); ok('R with a magazine that is not full reloads and ends it', rl === true && !P.inspecting); frames(P, 3);
  const r0 = P.reload({ repeat: false }); ok('R with a full magazine (no inspect playing): an inspect press, the inspect starts', r0 === true && P.inspecting && s.clipNow.startsWith('inspect')); frames(P, 9);
  // re-press (1.9.3): CS2's ForceRestart — from the start, a new roll, crossfaded (the gun's 0.3 s InOutQuad)
  pin(.1); fKey(P); frames(P, 3.2); const t1 = s.clipTime; pin(.9); const rp = fKey(P); frames(P, .1);
  ok('F again during an inspect: a restart from the start with a new roll (lookat02 now), blended in, not latched', rp === true && t1 > 3 && s.clipNow === 'inspect2' && s.clipTime < .15 && s.blending && !s.inspectLatched, `${t1} → ${s.clipNow} ${s.clipTime}`); frames(P, 9);
  // freeze time: canFire false (no shot), F still inspects
  env.fire = false; pin(.1); const fz = fKey(P); P.fire(); frames(P, .1);
  ok('freeze time (no firing): F inspects, a click does not end it (no shot)', fz === true && P.inspecting && s.clipNow.startsWith('inspect')); frames(P, 9); reset();
  F.setAuthoredForTest('deagle', null); }
// scope (AWP): scoping in cuts it at once
{ reset(); const s = mk('sniper', ['idle', 'draw', 'fire', 'reload', 'inspect'], { variants: { inspect: [1], t: { inspect: { loop: [2, 3] } } } }), P = rig('sniper', s); frames(P, .5);
  pin(.1); fKey(P); frames(P, .5); P.button(2, true, T); P.button(2, false, T); frames(P, 1 / 60);
  ok('scoping in ends it at once (0 s, CS2\'s ironsight cut)', P.scope > 0 && !P.inspecting && s.clipNow === 'idle' && !s.blending); F.setAuthoredForTest('sniper', null); }
// planting / defusing: no inspect, and the plant or defuse cuts one that is playing
{ reset(); const s = mk('c4', ['idle', 'draw', 'inspect', 'plant'], { variants: { inspect: [1] } }), P = rig('c4', s, ['knife', 'c4']);
  pin(.1); fKey(P); frames(P, .3); env.planting = true; frames(P, .1); ok('the plant starting ends an inspect of the C4', !P.inspecting);
  ok('F while planting: refused', fKey(P) === false && !P.inspecting); env.planting = false; frames(P, 5); F.setAuthoredForTest('c4', null); }
{ reset(); const s = mk('deagle'), P = rig('deagle', s);
  env.tied = true; ok('F with E held at the bomb (the defuse being asked for): refused', fKey(P) === false); env.tied = false; frames(P, .2);
  pin(.1); fKey(P); frames(P, .3); B.bombAnimFeed({ phase: 'planted', planted: {}, defuse: { by: 'me', start: T - 100, ms: 10000 } }, 'me', T); frames(P, .05);
  ok('the defuse starting ends an inspect', !P.inspecting); ok('F while defusing: refused', fKey(P) === false && !P.inspecting);
  B.resetBombAnim(); frames(P, 1); F.setAuthoredForTest('deagle', null); }

// ── 2. the name plate; no StatTrak™ module (removed in 1.9.4) ──
{ const SKIN = ['ak', 'aug', 'bizon', 'cz75', 'deagle', 'elite', 'famas', 'fiveseven', 'g3sg1', 'galil', 'lmg', 'm4', 'm4s', 'mac10', 'mag7', 'mp7', 'mp9', 'negev', 'p2000', 'p250', 'p90', 'pistol', 'revolver', 'sawedoff', 'scar20', 'sg553', 'shotgun', 'smg', 'sniper', 'ssg08', 'tec9', 'ump45', 'usps', 'xm1014', 'zeus',
    'knife', 'knife-t', 'bayonet', 'butterfly', 'flip', 'karambit', 'm9', 'nomad', 'skeleton', 'stiletto', 'talon'];
  ok('CS2\'s name tag attachment for every gun and knife set (46; the AUG\'s read through kv3_compat.py); no grenade or C4 entry', SKIN.every(id => M.ATTACH[id]?.nt?.length === 8) && !M.ATTACH.he && !M.ATTACH.c4);
  ok('every attachment rotation is a unit quaternion and every offset within 12 in of its bone', Object.values(M.ATTACH).every(a => [a.st, a.nt].filter(Boolean).every(q => Math.abs(Math.hypot(q[4], q[5], q[6], q[7]) - 1) < 1e-3 && Math.hypot(q[1], q[2], q[3]) < 12)));
  ok('StatTrak™ is switched off in the module (STATTRAK false)', M.STATTRAK === false);
  ok('Graphics preset → name plate paint size: Low 256 × 32 (unlit), Medium 384 × 48 (Lambert), High 512 × 64', M.tierOf('Low') === 'low' && M.tierOf('Medium') === 'medium' && M.tierOf('High') === 'high' && M.tierOf('Ultra') === 'high' && M.TIERS.low.nt[0] === 256 && M.TIERS.high.nt[0] === 512 && M.TIERS.low.lit === 'basic' && M.TIERS.medium.lit === 'lambert');
  const root = mk('ak').root, before = paints.length, mods = M.buildModules(root, 'ak', 'low'), bone = root.getObjectByName('weapon_offset');
  let stNodes = 0; root.traverse(o => { if (o.name === 'gd-stattrak') stNodes++; });
  ok('built: the name plate under the weapon_offset bone, hidden until a skin asks; no StatTrak™ module (no mesh, no canvas)', mods.nt.parent === bone && !mods.nt.visible && mods.st === null && mods.stFace === null && stNodes === 0 && paints.length === before + 1, paints.length - before);
  M.refreshModules(mods, { finish: 'x', st: true, kills: 17, name: 'Lucky' }, true);
  stNodes = 0; root.traverse(o => { if (o.name === 'gd-stattrak') stNodes++; });
  ok('a record that still says StatTrak™ (st: true, 17 kills) with a name tag: the plate "Lucky" only, no counter anywhere', mods.nt.visible && mods.ntFace.userData.text === 'Lucky' && mods.ntFace.userData.canvas.log.some(e => e[0] === 'text' && e[1] === 'Lucky') && mods.st === null && stNodes === 0 && !mods.ntFace.userData.canvas.log.some(e => e[1] === '#ff8a24'));
  const logN = mods.ntFace.userData.canvas.log.length; ok('the same skin again, or another count on it: nothing repainted', M.refreshModules(mods, { finish: 'x', st: true, kills: 17, name: 'Lucky' }, true) === false && M.refreshModules(mods, { finish: 'x', st: true, kills: 18, name: 'Lucky' }, true) === false && mods.ntFace.userData.canvas.log.length === logN);
  ok('in another player\'s hands: no ERROR! painted (nothing changes)', M.refreshModules(mods, { finish: 'x', st: true, kills: 18, name: 'Lucky' }, false) === false && paints.length === before + 1 && !paints.slice(before).some(c => c.log.some(e => /ERROR/.test(String(e[1])))), paints.length - before);
  M.refreshModules(mods, { finish: 'x' }, true); ok('a plain skin: no plate shown', !mods.nt.visible);
  M.refreshModules(mods, { finish: 'x', st: true, kills: 3 }, true); ok('StatTrak™ asked for without a name tag: nothing shown at all', !mods.nt.visible && mods.st === null);
  const k = M.buildModules(mk('karambit', ['idle', 'draw', 'inspect'], { variants: { inspect: [1] } }).root, 'karambit', 'high');
  ok('a knife: its name plate only, no StatTrak™ display on the blade', k && k.nt && k.st === null && k.stFace === null);
  ok('no attachment bone (an old set): nothing built', M.buildModules(new THREE.Group(), 'ak') === null && M.buildModules(root, 'he') === null);
  ok('no new allocation per frame: the modules have no update of their own (weapons.js refreshes at most once a second or on a skin change)', !/requestAnimationFrame|onBeforeRender/.test(readFileSync(ROOT + 'dist/gd-vm-modules.js', 'utf8'))); }
// through weapons.js: the skin and the name stay on the weapon all through an inspect; never a StatTrak™ counter
{ reset(); env.skin = { finish: 'x', wear: .1, seed: 1, st: true, kills: 3, name: 'Pocket Rocket' }; const s = mk('deagle'), P = rig('deagle', s);
  const m = P.vmModules, stIn = () => { let c = 0; s.root.traverse(o => { if (o.name === 'gd-stattrak') c++; }); return c; }; pin(.9); fKey(P); let gone = 0, st = 0; frames(P, 8, () => { if (!m.nt.visible || !P.viewShown) gone++; st += stIn(); });
  ok('your name-tagged Deagle (an old record still saying StatTrak™): the plate on its bone through the whole spin inspect (8 s), the skin\'s materials applied, no counter in any frame', m && gone === 0 && st === 0 && m.st === null && m.ntFace.userData.text === 'Pocket Rocket' && P.viewInfo.skinMats.length > 0, gone + ' ' + st);
  env.skin = { ...env.skin, kills: 4 }; env.mine = false; frames(P, 1.1); ok('another count or a team mate\'s gun in your hands: still no counter, no ERROR!', stIn() === 0 && m.st === null && m.ntFace.userData.text === 'Pocket Rocket');
  env.mine = true;
  { const L = (await import('../dist/live-settings.js')).live, was = L.vmTier; L.vmTier = 'high'; frames(P, 1.1); const m2 = P.vmModules;
    ok('the Graphics preset changed mid-hold: the plate rebuilt at the new tier within a second, the old one gone, the new drawn with the arms (onTop); still no counter', m2 && m2 !== m && m2.tier === 'high' && !m.nt.parent && m2.nt.parent && m2.nt.visible && m2.st === null && stIn() === 0 && typeof m2.ntFace.onBeforeRender === 'function' && m2.ntFace.frustumCulled === false);
    L.vmTier = was; frames(P, 1.1); }
  F.setAuthoredForTest('deagle', null); reset(); }

// ── 1b. (stage 2 gap fix) a mode switch is a secondary attack: right click ends an inspect, as fire and scope do; F waits for the silencer ──
{ reset(); for (const id of ['usps', 'm4s', 'pistol', 'famas']) { const s = mk(id), P = rig(id, s), sil = id === 'usps' || id === 'm4s', m0 = P.weaponMode;
  pin(.1); fKey(P); frames(P, .5); const was = !!P.inspecting && s.clipNow.startsWith('inspect'); P.button(2, true, T); P.button(2, false, T); frames(P, .05);
  ok(`${id}: right click (${sil ? 'silencer ' + (m0 ? 'off' : 'on') : 'burst ' + (m0 ? 'off' : 'on')}) ends an inspect — the clip blends back to idle (the item's Inspect → Idle blend)`, was && P.weaponMode !== m0 && !P.inspecting && s.clipNow === 'idle', `${was} ${m0}→${P.weaponMode} ${s.clipNow}`);
  if (sil) ok(`${id}: F while the silencer goes ${m0 ? 'off' : 'on'}: refused (ITEM 10's switch lock)`, !!P.switching && fKey(P) === false && !P.inspecting);
  frames(P, 4); F.setAuthoredForTest(id, null); } reset(); }

// ── 3. wiring ──
{ const lab = readFileSync(ROOT + 'dist/lab.js', 'utf8'), wpn = readFileSync(ROOT + 'dist/weapons.js', 'utf8'), sk = await import('../dist/skins.js');
  ok('lab.js: E ends an inspect first thing; G ends it when the item can be dropped (not a refused knife drop)', lab.includes("if(inArena()&&k==='ause'){eHeld=true;if(!spectator?.on)pistol.cancelInspect?.();") && lab.includes("if(!spectator?.on&&slotOf(pistol.current?.id))pistol.cancelInspect?.();"));
  ok('lab.js (stage 2 merge): ITEM 8\'s dead / spectator guard kept on Q, invprev / invnext and the slot keys, beside ITEM 9\'s E / G cancel', lab.includes("(k==='lastinv'||k==='invprev'||k==='invnext')){if(e.repeat||spectator?.on)return;") && /slot\(\[1-9\]\|1\[01\]\)\$\/\.test\(k\)\)\{if\(spectator\?\.on\)return;/.test(lab) && lab.includes('pistol.equip(pick)'));
  ok('weapons.js: equip, toggleMode and cancelInspect all end an inspect through endInspect', (wpn.match(/endInspect\(/g) || []).length >= 4 && wpn.includes('if (inspecting || pendingInspect) endInspect(false); /* (gap fix: Q'));
  ok('lab.js: F inspects with no freeze-time, movement or crouch check (only the key\'s own repeat)', lab.includes("if(k==='inspect'&&!e.repeat){e.preventDefault();pistol.inspectHeld?.(true);pistol.inspect?.('F');return;}"));
  ok('lab.js passes skinMine; weapons.js builds the modules before onTop (drawn with the arms)', lab.includes('skinMine:id=>skinMine(') && wpn.indexOf('vmMods = modulesFor(f, live.vmTier)') < wpn.indexOf('onTop(view); sideView(view); if (!camera.parent) scene.add(camera); return; }'));
  const sv = readFileSync(ROOT + 'dist/spectate-view.js', 'utf8');
  ok('spectate-view.js: a borrowed set shows the watched player\'s name tag (refreshed with their skin), drawn on top', sv.includes('refreshModules(vmSeen = modulesFor(f, live.vmTier), skinSeen, t.mine !== false); f.root.traverse(onTopMesh);') && sv.includes('vm.st?.traverse(onTopMesh); vm.nt?.traverse(onTopMesh); } refreshModules(vm, skinSeen, t.mine !== false);'));
  const arena = { loadout: { ann: { own: { primary: { w: 'ak', k: 'bo' } } } }, skins: {} };
  { const as = readFileSync(ROOT + 'dist/arena-spectate.js', 'utf8'); ok('arena-spectate.js: the watched player\'s gun is theirs or not (skins.js skinMine, a bot\'s hint too) (no StatTrak™ or ERROR! since 1.9.4: the flag is passed and unused)', as.includes("VR.mine = !t.weapon || skinMine(G.arena, t.name, t.weapon, t.p?.bot ? pose?.own : undefined);")); }
  ok('skins.js skinMine: your own gun and any knife are yours; a team mate\'s AK in your hands is not', sk.skinMine(arena, 'Ann', 'm4') && sk.skinMine(arena, 'Ann', 'knife') && !sk.skinMine(arena, 'Ann', 'ak')); }

// ── 4. on the real CS2 sets (GD_ASSETS_DIR): each module sits on its weapon ──
const FP = (process.env.GD_ASSETS_DIR || ROOT + 'user-assets') + '/fp/';
if (!existsSync(FP + 'cs2_ak.glb')) console.log('SKIP: real-set placement · no CS2 first-person sets (set GD_ASSETS_DIR)');
else { M.setCanvasForTest(() => null); const { gltfLoader } = await import('../dist/gltf-loader.js');
  const parse = f => { const b = readFileSync(f); return new Promise((res, rej) => gltfLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '', res, rej)); };
  const v = new THREE.Vector3(), c = new THREE.Vector3(), rows = []; let worst = 0;
  for (const id of Object.keys(M.ATTACH)) { if (!existsSync(FP + 'cs2_' + id + '.glb')) continue;
    const set = F.buildAuthored(await parse(FP + 'cs2_' + id + '.glb'), null, id); set.hold(id, { draw: false }); set.update(0); const mods = M.buildModules(set.root, id, 'low'); set.root.updateMatrixWorld(true);
    const bone = set.root.getObjectByName(M.ATTACH[id].nt[0]), inv = bone.matrixWorld.clone().invert(), sc = new THREE.Vector3(); bone.matrixWorld.decompose(new THREE.Vector3(), new THREE.Quaternion(), sc);
    const pts = []; set.root.traverse(o => { if (o.isSkinnedMesh && [].concat(o.material)[0]?.name === 'cs2_weapon') { const p = o.geometry.attributes.position, step = Math.max(1, p.count / 20000 | 0); for (let i = 0; i < p.count; i += step) { o.getVertexPosition(i, v); o.localToWorld(v); pts.push(v.clone()); } } });
    for (const k of ['st', 'nt']) { const g = mods?.[k]; if (!g) continue; g.getWorldPosition(c); let d = 1e9; for (const p of pts) d = Math.min(d, p.distanceTo(c)); d = d / sc.x / .0254; worst = Math.max(worst, d); rows.push(`${id}.${k} ${d.toFixed(2)}in`); } }
  ok('real sets: every name plate within 1.5 in of its weapon\'s surface (bone scale removed); no StatTrak™ module built', rows.length >= 40 && !rows.some(r => /\.st /.test(r)) && worst < 1.5, `worst ${worst.toFixed(2)} in · ` + rows.join(' ')); }
console.log(`gd-inspect-rules: ${n} checks passed`);
