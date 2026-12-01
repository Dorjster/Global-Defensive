// Third-person draws and switches on the CS2 agents (b12 AGENTS): another player's (or a bot's) new weapon never rides
// a clip of the old one — a knife drawn mid-reload sat 25–30 cm over the eyes on the AK's reload, a rifle drawn after a
// throw flew over the head with the throwing arm — and every switch plays the new item's own CS2 draw (cs2_anims.glb
// <item>/draw), its length the first-person deploy's (weapons-data deployMs). During a draw the item follows the clip's
// own hand ↔ weapon relation (a rifle comes off the back, a pistol out of the holster), not the hold's. And P no longer
// toggles first / third person (CS2 has no such key in a match).
// The clip-level checks need the CS2 agents (user-assets/agents, or GD_ASSETS_DIR): skipped without them.
//   node tests/gd-agent-draw.mjs
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
globalThis.self ??= globalThis; globalThis.createImageBitmap ??= async () => ({ width: 1, height: 1, close() {} });
{ const w = console.warn; console.warn = (...a) => { if (!/PropertyBinding/.test(String(a[0]))) w(...a); }; }
const THREE = await import('../dist/three.module.js');
const CA = await import('../dist/cs2-agents.js');
const { weaponById } = await import('../dist/weapons-data.js');
let pass = 0, fail = 0; const check = (name, ok, info = '') => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + name + (info !== '' ? ' · ' + info : '')); };

// 1. P is gone (no binding, no handler); the spectator's and the tests' third-person view (thirdPerson.toggle) stays.
{ const I = await import('../dist/input.js'), lab = readFileSync(new URL('../dist/lab.js', import.meta.url), 'utf8');
  check('P toggles nothing: no First / third person action, nothing bound to P by default', !I.ACTIONS.some(a => a.id === 'a-third' || a.legacy === 'p' || a.def.includes('KeyP')));
  check('…and lab.js has no P handler (thirdPerson kept for the spectator and tests)', !/k===['"]p['"]\)\{thirdPerson\.toggle/.test(lab) && /createThirdPerson\(/.test(lab)); }

// 2. Which draw clip, how long (synthetic clip names: no files needed).
{ const names = ['ak/draw', 'm4/draw', 'pistol/draw', 'usps/draw', 'cz75/draw', 'knife/draw', 'nade/draw', 'ak/hold'], clips = names.map(n => new THREE.AnimationClip(n, 1, []));
  CA.useAgents({}, clips, null);
  const D = CA.drawClipOf;
  check('a gun with its own draw plays it (m4 → m4/draw, cz75 → cz75/draw)', D('m4', 'm4', 'rifle') === 'm4/draw' && D('cz75', 'cz75', 'pistol') === 'cz75/draw');
  check('…else its family\'s (a rifle without one → ak/draw, a pistol → pistol/draw)', D('famas', 'famas', 'rifle') === 'ak/draw' && D('deagle', 'deagle', 'pistol') === 'pistol/draw');
  check('every knife → knife/draw (star knives too), every grenade → nade/draw, the bomb none', D('butterfly', 'butterfly', 'knife') === 'knife/draw' && D('knife', 'knife-ct', 'knife') === 'knife/draw' && D('molotov', 'molotov', 'knife') === 'nade/draw' && D('he', 'nade', 'knife') === 'nade/draw' && D('c4', 'c4', 'knife') === null);
  const cz = weaponById('cz75')?.deployMs, sn = weaponById('sniper')?.deployMs;
  check('the draw lasts the first-person deploy (CS2 vdata: cz75 1.833 s, AWP 1.267 s, knives 1 s)', Math.abs(CA.deploySOf('cz75') - cz / 1000) < 1e-9 && Math.abs(CA.deploySOf('sniper') - sn / 1000) < 1e-9 && CA.deploySOf('butterfly') === 1 && CA.deploySOf('knife-t') === 1, `${CA.deploySOf('cz75')} · ${CA.deploySOf('sniper')}`); }

// 3. On CS2's own agents and clips.
const roots = [process.env.GD_ASSETS_DIR, 'user-assets'].filter(Boolean), root = roots.find(r => ['agents/cs2_t.glb', 'agents/cs2_anims.glb', 'holds/holds.json'].every(f => existsSync(path.join(r, f))));
if (!root) { console.log(`SKIP (agents): no CS2 agents on this computer · ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); }
const { gltfLoader } = await import('../dist/gltf-loader.js');
const parse = f => { const b = readFileSync(path.join(root, f)); return new Promise((res, rej) => gltfLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '', res, rej)); };
const [t, ct, anims] = await Promise.all(['agents/cs2_t.glb', 'agents/cs2_ct.glb', 'agents/cs2_anims.glb'].map(parse));
const holds = JSON.parse(readFileSync(path.join(root, 'holds/holds.json'))), hc = existsSync(path.join(root, 'holds/holds-clips.json')) ? JSON.parse(readFileSync(path.join(root, 'holds/holds-clips.json'))) : null;
CA.useAgents({ t: t.scene, ct: ct.scene }, anims.animations, { holds, clips: hc });
const K = 100 / 16.5, E = new THREE.Vector3(), G = new THREE.Vector3(), H = new THREE.Vector3();
// the item's height over the eyes (cm) and whether it is drawn, each frame
const probe = a => { a.g.updateMatrixWorld(true); const turn = a.g.getObjectByName('wpn-turn'), gun = turn?.children[0]; a.g.getObjectByName('head_0').getWorldPosition(E); gun.getWorldPosition(G); a.g.getObjectByName('hand_R').getWorldPosition(H);
  let vis = true; for (let o = gun; o; o = o.parent) if (!o.visible) vis = false; return { up: (G.y - E.y) / K * 100, vis, hand: G.distanceTo(H) / K * 100 }; };
const run = (a, n, s = {}, each = null) => { for (let i = 0; i < n; i++) { a.update(1 / 60, { speed: 0, aim: 'rifle', ...s }); each?.(probe(a), i); } };
// (1.9.4) The Zeus x27 in another player's hands: the Glock's hold (CS2 holds it as a pistol, pistol_taser), not the AK's
// two-handed rifle stance it stood in — both hands where they are on the Glock (within 3 cm), the left 8 cm+ from the AK's.
for (const team of ['t', 'ct']) { const hands = id => { const a = CA.makeAgent({ name: 'D' }, team); a.setWeapon(id); run(a, Math.round(CA.deploySOf(id) * 60) + 40); a.g.updateMatrixWorld(true);
    const inv = a.g.matrixWorld.clone().invert(), at = n => a.g.getObjectByName(n).getWorldPosition(new THREE.Vector3()).applyMatrix4(inv).divideScalar(K).multiplyScalar(100), r = { R: at('hand_R'), L: at('hand_L') }; a.dispose(); return r; };
  const z = hands('zeus'), g = hands('pistol'), k = hands('ak'), d = (a, b) => +a.distanceTo(b).toFixed(1);
  check(`${team}: the Zeus x27 held as the Glock is (hands ${d(z.R, g.R)} / ${d(z.L, g.L)} cm from the Glock's), not in the AK's stance (left hand ${d(z.L, k.L)} cm from the AK's)`, d(z.R, g.R) < 3 && d(z.L, g.L) < 3 && d(z.L, k.L) > 8); }
for (const team of ['t', 'ct']) {
  // a knife drawn in the middle of the AK's reload (the act still 'reload' — multiplayer.js keeps it for the clip's length)
  { const a = CA.makeAgent({ name: 'D' }, team); a.setWeapon('ak'); run(a, 30); const hold = probe(a).up; run(a, 40, { act: 'reload' }); a.setWeapon('knife'); let worst = -99;
    run(a, 90, { act: 'reload' }, p => { if (p.vis) worst = Math.max(worst, p.up); });
    check(`${team}: a knife drawn mid-reload stays below the eyes (it rode the AK's reload over the head: +25–30 cm)`, worst < -15, `highest ${worst.toFixed(1)} cm (the AK held at ${hold.toFixed(1)})`); a.dispose(); }
  // a rifle drawn as a grenade is thrown: hidden while the arm throws, drawn once the throw is over, never over the head
  { const a = CA.makeAgent({ name: 'D' }, team); a.setWeapon('he'); run(a, 30); run(a, 4, { act: 'throw' }); a.setWeapon('ak'); let hidden = 0, shown = 0, worst = -99;
    run(a, 23, { act: 'throw' }, p => { if (p.vis) { shown++; worst = Math.max(worst, p.up); } else hidden++; }); const during = { hidden, shown };
    run(a, 80, {}, p => { if (p.vis) worst = Math.max(worst, p.up); else hidden++; });
    check(`${team}: a rifle switched to during a throw is not drawn while the arm throws (it flew over the head: +40 cm)`, during.shown === 0 && during.hidden === 23, JSON.stringify(during));
    check(`${team}: …then drawn (seen again) and never over the eyes`, probe(a).vis && worst < -5, `highest ${worst.toFixed(1)} cm`); a.dispose(); }
  // every class: the draw comes from below (a gun off the back or out of the holster: 40–60 cm under its hold; a knife or
  // grenade from the belt: a few cm), settles into the hold by the deploy's end, never over the eyes
  for (const id of ['ak', 'deagle', 'sniper', 'knife', 'flash', 'butterfly']) { const a = CA.makeAgent({ name: 'D' }, team); a.setWeapon(id === 'ak' ? 'glock' : 'ak'); run(a, 30); a.setWeapon(id); const n = Math.round(CA.deploySOf(id) * 60), tr = [];
    run(a, n + 30, {}, p => tr.push(p)); const hold = tr[tr.length - 1].up, worst = Math.max(...tr.map(p => p.up)), low = Math.min(...tr.slice(0, Math.round(n * .6)).map(p => p.up)), settled = tr.slice(n + 12).every(p => Math.abs(p.up - hold) < 1.5);
    check(`${team} ${id}: drawn from below the hold (${low.toFixed(0)} cm vs ${hold.toFixed(0)}), never over the eyes, in the hold by the deploy's end (${CA.deploySOf(id).toFixed(2)} s)`, low < hold - (['ak', 'deagle', 'sniper'].includes(id) ? 8 : 4) && worst < 2 && settled, `highest ${worst.toFixed(1)} cm · settled ${settled}`); a.dispose(); }
  // joining / respawning holding a gun: no draw (the first dress)
  { const a = CA.makeAgent({ name: 'D' }, team); a.setWeapon('ak'); const tr = []; run(a, 20, {}, p => tr.push(p.up)); check(`${team}: first dressed holding a rifle: held at once, no draw`, Math.max(...tr) - Math.min(...tr) < .5, `${Math.min(...tr).toFixed(1)}…${Math.max(...tr).toFixed(1)} cm`); a.dispose(); }
}
// (b12 review) a throw seen with no throw clip to play (an agents import without nade/throw): the held-back draw does not
// wait for a clip that never plays — the rifle is drawn, never left hidden while the act stays 'throw'
{ const noThrow = anims.animations.filter(c => !c.name.startsWith('nade/throw')); CA.useAgents({ t: t.scene, ct: ct.scene }, noThrow, { holds, clips: hc });
  const a = CA.makeAgent({ name: 'D' }, 'ct'); a.setWeapon('he'); run(a, 30); a.setWeapon('ak'); run(a, 2); let hidden = 0; run(a, 60, { act: 'throw' }, p => { if (!p.vis) hidden++; });
  check('no throw clip: a rifle switched to around a throw is still drawn (hidden ≤ 1 frame, not for the whole act)', hidden <= 1 && probe(a).vis, `${anims.animations.length - noThrow.length} clip(s) left out · hidden ${hidden} frames`); a.dispose();
  CA.useAgents({ t: t.scene, ct: ct.scene }, anims.animations, { holds, clips: hc }); }
console.log(`${fail ? 'FAIL' : 'PASS'}: agents' draws and switches · ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
