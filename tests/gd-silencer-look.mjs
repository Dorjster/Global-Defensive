// Global Defensive 1.9.2 · stage 2 gap fix (ITEM 10): what everyone else sees of a USP-S / M4A1-S with its silencer off.
//  · weapon-models.js SILENCER_SPLIT / splitSilencer: CS2's silencer (the triangles CS2 weights to the world model's
//    'silencer' bone, found again by tools/cs2-fp/silencer_split.mjs' box + UV-cell rule) becomes its own mesh; a model
//    the rule does not fit stays whole; with GD_ASSETS_DIR, the owner's imported usps.bin / m4s.bin split to CS2's counts
//    and the bare barrel ends where CS2's does;
//  · gunMode: the silencer hidden / shown on any model weaponModel made (the imported split, the stand-in's cylinder);
//  · the third person (avatar.js / gd-soldiers.js setWeaponMode; cs2-agents.js the same, checked by its wiring) and the
//    gun on the floor (arena-ui.js: the ground item's wm) follow the host's word (multiplayer.js poseModeOf);
//  · the HUD slot, the kill feed and the death panel: CS2's usp_silencer_off / m4a1_silencer_off icons (the kill-feed
//    import's 'usps_off' / 'm4s_off'), the host stamping wm 0 on a kill made with the silencer off (feed and down record).
//   node tests/gd-silencer-look.mjs
import assert from 'node:assert/strict'; import { readFileSync, existsSync } from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..') + '/';
let n = 0; const ok = (name, c, d = '') => { n++; assert(c, name + (d !== '' ? ' · ' + String(d).slice(0, 400) : '')); console.log('PASS ' + name + (d !== '' ? ' · ' + String(d).slice(0, 200) : '')); };
globalThis.self ??= globalThis; globalThis.createImageBitmap ??= async () => ({ width: 1, height: 1, close() {} });
const THREE = await import('../dist/three.module.js'), WM = await import('../dist/weapon-models.js'), M = await import('../dist/gd-weapon-modes.js');
const { weaponById } = await import('../dist/weapons-data.js');

// ── 1. the split rule ──
const S = WM.SILENCER_SPLIT;
ok('SILENCER_SPLIT: the USP-S and M4A1-S (CS2\'s counts 2648 / 2116 silencer triangles), a box each and the 128 x 128 UV cells the body uses there', S.usps?.n === 2648 && S.m4s?.n === 2116 && S.usps.keep.length === 84 && S.m4s.keep.length === 259 && [S.usps, S.m4s].every(s => s.box[0].every((v, i) => v < s.box[1][i]) && s.keep.every(c => c >= 0 && c < 128 * 128)));
// a synthetic part: triangles in the box with a UV in a free cell (silencer) / in a kept cell (body) / out of the box (body)
const tri = (c, u) => { const p = [], t = []; for (const [dx, dy, du] of [[0, 0, 0], [.01, 0, .0001], [0, .01, .0002]]) { p.push(c[0] + dx, c[1] + dy, c[2]); t.push(u[0] + du, u[1]); } return { p, t }; };
function part(spec) { const P = [], N = [], U = []; for (const [c, u] of spec) { const r = tri(c, u); P.push(...r.p); N.push(0, 0, 1, 0, 0, 1, 0, 0, 1); U.push(...r.t); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(N), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(U), 2)); return g; }
{ const kc = S.usps.keep[0], ku = [((kc % 128) + .5) / 128, (Math.floor(kc / 128) + .5) / 128], free = (() => { for (let c = 0; c < 128 * 128; c++) if (!S.usps.keep.includes(c)) return [((c % 128) + .5) / 128, (Math.floor(c / 128) + .5) / 128]; })();
  const inBox = [0, 10, -40], body = [0, 10, -10], spec = [];
  for (let i = 0; i < 2648; i++) spec.push([inBox, free]); for (let i = 0; i < 300; i++) spec.push([inBox, ku]); for (let i = 0; i < 500; i++) spec.push([body, free]);
  const sp = WM.splitSilencer(part(spec), S.usps);
  ok('splitSilencer: in the box and on a free UV cell → the silencer; a kept cell or out of the box → the body', sp && sp.n === 2648 && sp.sil.attributes.position.count === 2648 * 3 && sp.body.attributes.position.count === 800 * 3, sp && sp.n);
  ok('…the body keeps its normals and UVs; the bare barrel\'s end is the body\'s front (−z)', sp.body.attributes.normal.count === 2400 && sp.body.attributes.uv.count === 2400 && Math.abs(sp.front[2] - -40) < .02);
  ok('a model the rule does not fit (silencer count off by more than 3 %) is left whole', WM.splitSilencer(part(spec.slice(200)), S.usps) === null && WM.splitSilencer(part([[body, free]]), S.usps) === null); }

// ── 2. gunMode on models weaponModel makes ──
{ const g = new THREE.Group(), mat = new THREE.MeshStandardMaterial(), a = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 4), mat), b = new THREE.Mesh(new THREE.CylinderGeometry(.2, .2, 2), mat); b.name = 'gd_silencer'; g.add(a, b);
  WM.registerModel('usps', g); const m = WM.weaponModel('usps', 1), parts = WM.silencerParts(m);
  ok('weaponModel(usps): its copy knows its silencer mesh (one lookup, no traversal per frame)', parts?.length === 1 && parts[0] !== b && parts[0].name === 'gd_silencer');
  ok('gunMode(…, 0): the silencer hidden, the gun shown; gunMode(…, 1): back', WM.gunMode(m, 'usps', 0) && !parts[0].visible && m.children.length && WM.gunMode(m, 'usps', 1) && parts[0].visible);
  const m2 = WM.weaponModel('usps', 1); WM.gunMode(m, 'usps', 0); ok('each copy its own: another player\'s USP-S keeps its silencer', WM.silencerParts(m2)[0].visible && !WM.silencerParts(m)[0].visible);
  ok('a gun without a silencer mode: nothing to hide (false)', WM.gunMode(WM.weaponModel('ak', 1), 'ak', 0) === false && WM.gunMode(null, 'usps', 0) === false);
  const src = readFileSync(ROOT + 'dist/weapon-models.js', 'utf8');
  ok('the stand-ins\' silencer cylinders (variant and CC0 pack) are named gd_silencer too', (src.match(/c\.name = 'gd_silencer'; g\.add\(c\);/g) || []).length === 2);
  ok('loadReal splits a one-part USP-S / M4A1-S file at load (shared material, a mesh of its own)', src.includes("if (SILENCER_SPLIT[id] && head.parts.length === 1) { const sp = splitSilencer(geo, SILENCER_SPLIT[id]); if (sp) { m.geometry = sp.body; const sm = new THREE.Mesh(sp.sil, mat); sm.name = 'gd_silencer';")); }

// ── 3. the third person: avatar.js (gd-soldiers.js's body) follows setWeaponMode ──
{ const ctx = new Proxy({}, { get: (t, k) => k === 'measureText' ? () => ({ width: 10 }) : /^(get|create)ImageData$/.test(k) ? () => ({ data: new Uint8ClampedArray(4) }) : /Gradient$/.test(k) ? () => ({ addColorStop() {} }) : typeof k === 'string' ? (t[k] ?? (() => {})) : undefined, set: (t, k, x) => { t[k] = x; return true; } });
  const had = 'document' in globalThis; if (!had) globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, style: {} }) };
  const { createAvatar } = await import('../dist/avatar.js'); const av = createAvatar({ name: 'Ann' });
  av.setWeapon('usps'); const gun = av.gunModel; const sil = () => WM.silencerParts(av.gunModel)?.[0];
  ok('avatar: their USP-S drawn with its silencer (default on)', !!sil() && sil().visible);
  av.setWeaponMode(0); ok('…the host has it off: drawn without it', !sil().visible);
  av.setWeapon('ak'); av.setWeapon('usps'); ok('…drawn again after a switch: still off (the mode kept, applied to the new model)', av.gunModel !== gun && !sil().visible);
  av.setWeaponMode(1); ok('…back on', sil().visible);
  if (!had) delete globalThis.document; }
{ const gs = readFileSync(ROOT + 'dist/gd-soldiers.js', 'utf8'), ag = readFileSync(ROOT + 'dist/cs2-agents.js', 'utf8'), mp = readFileSync(ROOT + 'dist/multiplayer.js', 'utf8'), au = readFileSync(ROOT + 'dist/arena-ui.js', 'utf8');
  ok('gd-soldiers.js passes setWeaponMode to its avatar; cs2-agents.js applies it to the gun it holds and to each new one', gs.includes('setWeaponMode(wm) { a.setWeaponMode?.(wm); }') && ag.includes('if (skinNow) skinObject(gun, skinNow); gunMode(gun, id, wmNow);') && ag.includes('function setWeaponMode(wm) { wm = wm === 0 ? 0 : 1; if (wm === wmNow) return; wmNow = wm; if (gun) gunMode(gun, gunId, wm); }') && /return \{ g, team, update, setWeapon, setWeaponMode,/.test(ag));
  ok('multiplayer.js: every remote player\'s body takes the host\'s mode of the gun in hand (pose shot.wm → poseModeOf), CS2 agents and GD soldiers', mp.includes('m.cs.setWeapon(wpn?.id||null,w.knife||null);m.cs.setWeaponMode?.(poseModeOf(p.pose));') && mp.includes("model.setWeapon?.(p.pose.weapon||'cannon');model.setWeaponMode?.(poseModeOf(p.pose));"));
  ok('arena-ui.js: a USP-S / M4A1-S on the floor without its silencer when it was dropped with it off (ground item wm 0)', au.includes('gunMode(m, it.item, it.wm === 0 ? 0 : 1);'));
  const pm = M.poseModeOf; ok('poseModeOf: the host\'s word, the default with none (a bot: on)', pm({ weapon: 'usps', shot: { wm: 0 } }) === 0 && pm({ weapon: 'm4s' }) === 1 && pm({ weapon: 'ak', shot: { wm: 0 } }) === 0); }

// ── 4. icons: the kill feed, the death panel and the HUD slot ──
{ const kf = readFileSync(ROOT + 'tools/import-cs2-killfeed.mjs', 'utf8'), au = readFileSync(ROOT + 'dist/arena-ui.js', 'utf8'), dp = readFileSync(ROOT + 'dist/gd-death-panel.js', 'utf8'), hud = readFileSync(ROOT + 'dist/gd-hud.js', 'utf8');
  ok('the kill-feed import brings CS2\'s usp_silencer_off and m4a1_silencer_off (panorama/images/icons/equipment) as usps_off / m4s_off', kf.includes("usps_off: 'usp_silencer_off', m4s_off: 'm4a1_silencer_off'"));
  ok('the feed and the death panel ask for <id>_off when the kill was made with the silencer off; an import without it falls back to the gun\'s own icon', au.includes("${kfGun(f.wm === 0 ? f.wid + '_off' : f.wid, kn, side)}") && au.includes('const u = equipIcon(id, { knife: kn, side }) || equipIcon(fxBase(id), { knife: kn, side }); return u ?') && au.includes(': wpic(fxBase(id)); };') && dp.includes("art.gun(dn.wm === 0 ? dn.wid + '_off' : dn.wid, kn, "));   // (1.9.2 ITEM 17: through gd-equip-icons.js, whose NEAR table falls back to the gun's own icon — tests/gd-equip-icons.mjs)
  ok('the HUD slot: the host\'s mode picks the icon (slotIcon), compared so a switch redraws it; the same fallback', hud.includes("const slotIcon = (G, me, id) => id && isSilencerGun(id) && weaponMode(G, me, id) === 0 ? id + '_off' : id;") && hud.includes('WL.iP === iP && WL.iS === iS') && hud.includes('put(1, prim, iP)') && hud.includes('put(2, pist, iS)') && hud.includes('equipIcon(fxBase(id), { knife, side })'));
  const K = process.env.GD_ASSETS_DIR && path.join(process.env.GD_ASSETS_DIR, 'icons/killfeed/killfeed.json');
  if (K && existsSync(K)) { const m = JSON.parse(readFileSync(K, 'utf8')), dir = path.dirname(K); ok('imported kill-feed icons (GD_ASSETS_DIR): usps_off / m4s_off listed and their files there', m.weapons.usps_off === 'usp_silencer_off' && m.weapons.m4s_off === 'm4a1_silencer_off' && existsSync(path.join(dir, 'usp_silencer_off.svg')) && existsSync(path.join(dir, 'm4a1_silencer_off.svg')), m.hash); }
  else console.log('SKIP: imported kill-feed icons · no killfeed.json (set GD_ASSETS_DIR)'); }

// ── 5. the host stamps the mode of the killing shot (feed + down record) ──
{ const { combatApply, poseMode, weaponMode } = await import('../dist/combat-logic.js'), { startArena, arenaApply } = await import('../dist/arena-logic.js'), { ARENA_MAPS, mapBoxes, segmentClear } = await import('../dist/arena-maps.js'), { ARENA } = await import('../dist/facility-layout.js');
  const yb = mapBoxes(ARENA_MAPS.yard, ARENA.cx, ARENA.cz);
  const spot = (() => { for (let x = -120; x < 120; x += 4) for (let z = -120; z < 120; z += 4) { const a = { x: ARENA.cx + x, z: ARENA.cz + z }, b = { x: a.x, z: a.z - 30 }; if ([a, b].every(p => !yb.some(q => p.x > q.minX - 3 && p.x < q.maxX + 3 && p.z > q.minZ - 3 && p.z < q.maxZ + 3)) && [2, 7, 10].every(h => segmentClear(yb, a.x, 9.7, a.z, b.x, h, b.z))) return a; } return { x: ARENA.cx, z: ARENA.cz }; })();
  for (const [id, off] of [['m4s', true], ['m4s', false], ['usps', true]]) {
    const t0 = 5e9, g = { levels: {} }; startArena(g, { map: 'yard', bots: 0 }, t0); const a = { x: spot.x, y: 9.7, z: spot.z, yaw: 0, weapon: id }, b = { x: spot.x, y: 9.7, z: spot.z - 30, yaw: 0 };
    const P = [{ id: 'a', name: 'Ann', pose: a }, { id: 'b', name: 'Bo', pose: b }]; arenaApply(g, id === 'usps' ? { type: 'loadout', secondary: 'usps' } : { type: 'loadout', primary: id }, 'Ann', P, t0);
    let t = t0 + 5000; if (off) { poseMode(g, 'Ann', { n: 1, wm: 0 }, id, t); t += M.switchMs(id, 0) + 50; }
    const sc = off ? 0 : 1, h = { type: 'hit', target: 'b', weapon: id, n: 2, ft: 100, eye: [a.x, a.y, a.z], look: [Math.atan2(7.9 - a.y, 30), 0], pu: [0, 0], ia: weaponById(id).acc.stand, zone: 'head', sc };
    let err = null; for (let k = 0; k < 4 && !g.combat.down?.bo; k++) { try { combatApply(g, { ...h, n: 2 + k, ft: 100 + k * 400 }, 'Ann', P, 'a', t + k * 400); } catch (e) { err = e.message; } }
    const f = g.combat.feed?.[0], d = g.combat.down?.bo;
    ok(`host: a ${id === 'usps' ? 'USP-S' : 'M4A1-S'} kill with the silencer ${off ? 'off — the feed row and the down record carry wm 0 (CS2\'s ' + (id === 'usps' ? 'usp_silencer_off' : 'm4a1_silencer_off') + ')' : 'on — no wm (the gun\'s own icon)'}`, !!f && !!d && f.wid === id && weaponMode(g, 'Ann', id) === (off ? 0 : 1) && (off ? f.wm === 0 && d.wm === 0 : !('wm' in f) && !('wm' in d)), err || JSON.stringify({ wm: f?.wm, dwm: d?.wm })); } }

// ── 6. the owner's imported models (GD_ASSETS_DIR): CS2's own mesh, split to CS2's counts ──
{ const A = process.env.GD_ASSETS_DIR; const rd = f => { const b = readFileSync(f), hl = b.readUInt32LE(0), head = JSON.parse(b.slice(4, 4 + hl).toString()); let o = 4 + hl; const f32 = k => { const a = new Float32Array(b.buffer.slice(b.byteOffset + o, b.byteOffset + o + k * 4)); o += k * 4; return a; };
    const pt = head.parts[0], g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(f32(pt.count * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(f32(pt.count * 3), 3)); g.setAttribute('uv', new THREE.BufferAttribute(f32(pt.count * 2), 2)); return { head, g }; };
  if (A && existsSync(path.join(A, 'weapons/usps.bin')) && existsSync(path.join(A, 'weapons/m4s.bin'))) {
    for (const [id, want, bare] of [['usps', 2648, [-28, -25]], ['m4s', 2118, [-71, -63]]]) { const { head, g } = rd(path.join(A, 'weapons', id + '.bin')), sp = WM.splitSilencer(g, S[id]);
      let zs = Infinity; if (sp) { const p = sp.sil.attributes.position.array; for (let i = 2; i < p.length; i += 3) zs = Math.min(zs, p[i]); }
      ok(`imported ${id}.bin (${head.parts.length} part, ${g.attributes.position.count / 3} triangles): ${want} silencer triangles split off; the silencer reaches the old muzzle (${head.box[0][2]} cm), the bare barrel ends at ${sp?.front[2].toFixed(2)} cm`, sp && sp.n === want && Math.abs(zs - head.box[0][2]) < .5 && sp.front[2] > bare[0] && sp.front[2] < bare[1], sp?.n); } }
  else console.log('SKIP: imported USP-S / M4A1-S models · set GD_ASSETS_DIR'); }

console.log(`gd-silencer-look: ${n} checks passed`);
