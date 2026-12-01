// Wallbangs, doors and glass as CS2 has them (v1.1 world pass). Part one, always (no Valve data): the real-surface tool
// (tools/maps/phys-surfaces.mjs — CS2's per-triangle surfaces read from the PHYS block, matched to the exported
// collision, split into groups, the sidecar, and the bullet-stretch re-vote) on made-up data; the door rules
// (dist/gd-doors.js — CS2's swing pace, double doors). Part two, with converted maps (tests/lib/maps-dir.mjs; skipped
// loudly without them): every door's pace and pairing, Cache's door a 2-unit slab, wooden and metal doors wallbanged with
// CS2's numbers, no gap beside or over a shut door where CS2's own triangles stop sight, CS2's breakable glass props
// (Inferno's shop fronts and apartment windows, Overpass's door glass) are glass; and — on a map file carrying the real
// surfaces — a set of famous CS2 wallbangs per map with the damage that gets through (a file with the old single-surface
// labels is reported, not failed: the user re-imports, UPDATE notes / gd-plans b5 world.md).
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
const REPO = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');
let n = 0; const ok = (name, c, d = '') => { n++; assert(c, name + (d ? ' · ' + d : '')); };
const PS = await import(REPO + '/tools/maps/phys-surfaces.mjs'), GD = await import(REPO + '/dist/gd-doors.js');

// ── the real-surface tool on a made-up PHYS dump ──
{ const f32 = a => Buffer.from(new Float32Array(a).buffer).toString('hex').replace(/(..)/g, '$1 ').trim(), i32 = a => Buffer.from(new Uint32Array(a).buffer).toString('hex').replace(/(..)/g, '$1 ').trim();
  const V = [0, 0, 0, 10, 0, 0, 0, 10, 0, 10, 10, 0, 0, 0, 5], T = [0, 1, 2, 1, 3, 2, 0, 1, 4];
  const kv3 = ['{', '\tm_parts = ', '\t[', '\t\t{', '\t\t\tm_rnShape = ', '\t\t\t{', '\t\t\t\tm_spheres = [  ]', '\t\t\t\tm_hulls = ', '\t\t\t\t[', '\t\t\t\t\t{', '\t\t\t\t\t\tm_nCollisionAttributeIndex = 0', '\t\t\t\t\t\tm_nSurfacePropertyIndex = 2',
    '\t\t\t\t\t\tm_Vertices = #[ 14 12 10 16 ]', '\t\t\t\t\t},', '\t\t\t\t]', '\t\t\t\tm_meshes = ', '\t\t\t\t[', '\t\t\t\t\t{', '\t\t\t\t\t\tm_nCollisionAttributeIndex = 0', '\t\t\t\t\t\tm_nSurfacePropertyIndex = 0', '\t\t\t\t\t\tm_Mesh = ', '\t\t\t\t\t\t{',
    '\t\t\t\t\t\t\tm_Materials = ', '\t\t\t\t\t\t\t[', '\t\t\t\t\t\t\t\t1, 0,', '\t\t\t\t\t\t\t\t2,', '\t\t\t\t\t\t\t]', '\t\t\t\t\t\t\tm_Nodes = #[ 00 01 ]', '\t\t\t\t\t\t\tm_Vertices = ', '\t\t\t\t\t\t\t#[', '\t\t\t\t\t\t\t\t' + f32(V), '\t\t\t\t\t\t\t]', '\t\t\t\t\t\t\tm_Triangles = ', '\t\t\t\t\t\t\t#[', '\t\t\t\t\t\t\t\t' + i32(T), '\t\t\t\t\t\t\t]', '\t\t\t\t\t\t}', '\t\t\t\t\t},', '\t\t\t\t]', '\t\t\t}', '\t\t},', '\t]',
    '\tm_surfacePropertyHashes = ', '\t[', '\t\t111, 222,', '\t\t333,', '\t]', '\tm_collisionAttributes = ', '\t[', '\t\t{', '\t\t\tm_CollisionGroupString = "Default"', '\t\t\tm_InteractAsStrings = [  ]', '\t\t\tm_InteractExcludeStrings = ', '\t\t\t[', '\t\t\t\t"csgo_thrown_grenade",', '\t\t\t\t"player",', '\t\t\t]', '\t\t},', '\t\t{', '\t\t\tm_CollisionGroupString = "Default"', '\t\t\tm_InteractAsStrings = [  ]', '\t\t\tm_InteractExcludeStrings = [  ]', '\t\t},', '\t]', '}'];
  const phys = await PS.readPhys(kv3);
  ok('readPhys: one mesh shape (the hull skipped), its corners, triangles and per-triangle materials', phys.meshes.length === 1 && phys.meshes[0].verts.length === 15 && phys.meshes[0].tris.length === 9 && [...phys.meshes[0].mats].join() === '1,0,2', JSON.stringify(phys.meshes.map(m => [m.verts?.length, m.tris?.length, m.mats && [...m.mats]])));
  ok('readPhys: the model\'s surface hashes', phys.hashes.join() === '111,222,333', phys.hashes.join());
  ok('readPhys: the collision attributes (what each keeps out)', phys.attrs.length === 2 && phys.attrs[0].ex.join() === 'csgo_thrown_grenade,player' && !phys.attrs[1].ex.length && PS.attrTag(phys.attrs[0]) === 'noplayer_nogrenade_' && PS.attrTag(phys.attrs[1]) === '', JSON.stringify(phys.attrs));
  ok('readPhys: the hull kept by its corners (tagged only when its attribute keeps someone out)', phys.hulls.length === 1 && phys.hulls[0].surf === 2);
  const names = { 111: 'concrete', 222: 'Wood_Plank', 333: 'glass' };
  // The export: the mesh named after its shape's surface (concrete), its triangles in another order and wound otherwise, plus a hull mesh.
  const glb = [{ name: 'physics_group_concrete', pos: Float32Array.from(V), idx: Uint32Array.from([2, 1, 0, 1, 2, 3, 4, 0, 1]) }, { name: 'physics_group_concrete', pos: Float32Array.from([50, 50, 50, 60, 50, 50, 50, 60, 50]), idx: Uint32Array.from([0, 1, 2]) }, { name: 'physics_npcclip_playerclip', pos: Float32Array.from(V), idx: Uint32Array.from([0, 1, 2]) }];
  const L = PS.labelMeshes(glb, phys, names);
  ok('labelMeshes: each exported triangle takes its own CS2 surface (matched by corners, any order)', L.labels[0].join() === 'physics_group_wood_plank,physics_group_concrete,physics_group_glass', L.labels[0].join());
  ok('labelMeshes: a hull\'s triangles (no mesh triangle there) keep their group', L.labels[1].every(v => v === null));
  ok('labelMeshes: a clip group without a surface suffix is left alone', L.labels[2].every(v => v === null));
  const sp = PS.splitMeshes(glb, L.labels), nm = sp.map(m => m.name + ':' + m.idx.length / 3).join();
  ok('splitMeshes: one group per real surface, the rest as they were', nm === 'physics_group_wood_plank:1,physics_group_concrete:1,physics_group_glass:1,physics_group_concrete:1,physics_npcclip_playerclip:1', nm);
  const side = PS.encodeLabels(glb, L.labels), back = PS.decodeLabels(glb, JSON.parse(JSON.stringify(side)));
  ok('sidecar: labels round-trip (run-length)', back && back.every((l, i) => l.join() === L.labels[i].map(v => v === null ? null : v).join()));
  ok('sidecar: one that does not fit the export is refused', PS.decodeLabels(glb.slice(0, 2), side) === null && PS.decodeLabels([{ ...glb[0], name: 'x' }, glb[1], glb[2]], side)[0] === null);   // (a renamed mesh: its own labels refused, kept as exported)
  ok('groupName: an unknown hash as Source2Viewer names it', PS.groupName(999, names) === 'vrf_unknown_key_999' && PS.groupName(222, names) === 'wood_plank');
  // The re-vote: a one-line layer (an 8-unit cell at x = y = 0 with one stretch z 0…5) against the split groups.
  const cls = await PS.classer(['concrete', 'wood', 'crate', 'metal', 'plaster', 'brick', 'sand', 'stone', 'glass']);
  const Lr = { H: { grid: { x0: 4, y0: 4, step: 8, cols: 1, rows: 1 }, pens: cls.pens }, offs: Uint32Array.from([0, 2]), vals: Int16Array.from([0, 10]), surf: Uint8Array.from([4]) };
  const wall = [{ name: 'physics_group_plaster', pos: Float32Array.from([4, 0, -1, 4, 9, -1, 4, 0, 6, 4, 9, 6]), idx: Uint32Array.from([0, 1, 2, 1, 3, 2]) }];
  const R = PS.revote(Lr, wall, [['physics_group_noplayer_wood_plank', 'physics_group_noplayer_wood_plank']], cls);
  ok('revote: a stretch takes the real surface of the faces round it (plaster → Wood_Plank)', R.pens[R.surf[0]] === 'Wood_Plank' && R.changed === 1, R.pens[R.surf[0]]);
  const R2 = PS.revote(Lr, [{ ...wall[0], name: 'physics_group_glass' }], [null], cls);
  ok('revote: faces bullets pass (glass) cast no vote — the byte stays', R2.surf[0] === 4 && R2.voted === 0);
}

// ── doors (gd-doors.js) ──
{ ok('doorSwing: CS2\'s 200°/s over 89° (Nuke)', Math.abs(GD.doorSwing({ speed: '200', cs2: 'x/metal_door_001_br.vmdl' }, 89) - 2.2472) < 1e-3);
  ok('doorSwing: Inferno\'s wooden door, no speed in the file — its model\'s 160°/s', Math.abs(GD.doorSwing({ cs2: 'models/breakable_props/break_wooden_door_01/break_wooden_door_01.vmdl' }, 89) - 1.7978) < 1e-3);
  ok('doorSwing: a CS2 door without either — CS2\'s 200', Math.abs(GD.doorSwing({ cs2: 'models/x/door.vmdl' }, 90) - 2.2222) < 1e-3);
  ok('doorSwing: a classic map\'s door without a speed — none (the kind\'s default stands)', GD.doorSwing({}, 90) === 0);
  ok('1.9.4: CS2\'s doors break (Nuke\'s, Overpass\'s, Inferno\'s: their models\' damage models); Cache\'s never', GD.DOOR_BREAKS === true && !!GD.doorBreakOf('metal_door_001_br') && !GD.doorBreakOf('ch2_door_001'));
  // Nuke's lower double doors (game units): two leaves in the plane x = 130.35, hinges at the outer ends, meeting at z = −5.5.
  const rot = (box, h, s, a) => { const c = Math.cos(s * a), sn = Math.sin(s * a), xs = [], zs = []; for (const x of [box[0], box[1]]) for (const z of [box[2], box[3]]) { const dx = x - h[0], dz = z - h[2]; xs.push(h[0] + dx * c + dz * sn); zs.push(h[2] - dx * sn + dz * c); } return [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs), box[4], box[5]]; };
  const leaf = (box, h) => ({ kind: 'rotdoor', box, hinge: h, open: { '+': rot(box, h, 1, 1.55), '-': rot(box, h, -1, 1.55) } });
  const mv = [leaf([130.2, 130.5, -14.8, -5.5, 1.2, 18.2], [130.35, 1.2, -14.78]), leaf([130.2, 130.5, -5.5, 3.7, 1.2, 18.2], [130.35, 1.2, 3.7]), leaf([16, 16.4, 42.1, 51.5, 1.2, 18.4], [16.2, 1.2, 51.5]), { kind: 'break', box: [0, 1, 0, 1, 0, 1] }];
  ok('pairDoors: Nuke\'s double doors pair, a lone door and a pane don\'t', GD.pairDoors(mv) === 1 && mv[0].pair === 1 && mv[1].pair === 0 && mv[2].pair == null && mv[3].pair == null);
  const sideOf = (m, s) => Math.sign((m.open[s][0] + m.open[s][1]) / 2 - (m.box[0] + m.box[1]) / 2);
  ok('pairDoors: pairFlip turns one leaf\'s side into the other\'s — both swing to the same side', sideOf(mv[0], '+') === sideOf(mv[1], mv[0].pairFlip > 0 ? '+' : '-') && sideOf(mv[0], '-') === sideOf(mv[1], mv[0].pairFlip > 0 ? '-' : '+'), 'flip ' + mv[0].pairFlip);
  { const st = { doors: {}, broken: {} }; GD.setDoor(st, mv[0], 0, { open: 1, side: 1, at: 5 }); ok('setDoor: either leaf used swings both, to the same side', st.doors[1]?.open === 1 && st.doors[1].side === mv[0].pairFlip && st.doors[1].at === 5, JSON.stringify(st.doors));
    GD.setDoor(st, mv[1], 1, { open: 0, side: st.doors[1].side, at: 9 }); ok('setDoor: …and shuts both', st.doors[0].open === 0 && st.doors[1].open === 0);
    const st2 = { doors: {}, broken: { 1: 1 } }; GD.setDoor(st2, mv[0], 0, { open: 1, side: -1, at: 1 }); ok('setDoor: a broken leaf stays as it is; a lone door alone', !st2.doors[1] && (GD.setDoor(st2, mv[2], 2, { open: 1, side: 1, at: 1 }), Object.keys(st2.doors).join() === '0,2')); }
  const far = [leaf([130.2, 130.5, -14.8, -5.5, 1.2, 18.2], [130.35, 1.2, -14.78]), leaf([140.2, 140.5, -5.5, 3.7, 1.2, 18.2], [140.35, 1.2, 3.7]), leaf([130.2, 130.5, -5.5, 3.7, 1.2, 18.2], [130.35, 1.2, -5.5])];
  ok('pairDoors: leaves in different planes, or hinged at the seam, are no pair', GD.pairDoors(far) === 0);
}

// ── the converted maps ──
const { mapFile, skipLoud } = await import(REPO + '/tests/lib/maps-dir.mjs');
if (!mapFile('nuke') && !mapFile('inferno')) { skipLoud('gd-wallbangs: map files (doors, glass, wallbang spots)'); console.log(`PASS: gd-wallbangs · ${n} checks (map files absent: their part skipped)`); process.exit(0); }
const AM = await import(REPO + '/dist/arena-maps.js');
const GUNS = { AK: [36, 2], M4A4: [33, 2], AWP: [115, 2.5], Deagle: [53, 2], USP: [35, 1], Glock: [30, 1] };
const load = id => { const f = mapFile(id); if (!f) return null; AM.useMapFile(id, f.buf); const M = AM.ARENA_MAPS[id], Hm = M.hammer, [W, D] = M.size, boxes = AM.mapBoxes(M, 0, 0);
  const G = (hx, hy) => [(hx - Hm.x0) * Hm.U - W / 2, (Hm.y1 - hy) * Hm.U - D / 2], gy = hz => (hz - Hm.zLow) * Hm.U, toH = (x, z, y) => [(x + W / 2) / Hm.U + Hm.x0, Hm.y1 - (z + D / 2) / Hm.U, y / Hm.U + Hm.zLow];
  const hl = f.buf.readUInt32LE(8), header = JSON.parse(f.buf.subarray(12, 12 + hl).toString());
  return { M, Hm, U: Hm.U, boxes, G, gy, toH, header }; };
const BP = new AM.BulletPath();
// What a gun's bullet keeps going from Hammer point a to b (the whole line): its damage after every solid it crosses (0: stopped).
const through = (L, [dmg, pen], a, b) => { const [ax, az] = L.G(a[0], a[1]), [bx, bz] = L.G(b[0], b[1]), ay = L.gy(a[2]), by = L.gy(b[2]), d = Math.hypot(bx - ax, by - ay, bz - az);
  AM.bulletPath(L.boxes, ax, ay, az, (bx - ax) / d, (by - ay) / d, (bz - az) / d, d, pen, BP, false, dmg); return { left: BP.stop >= d ? dmg * BP.factor(d - 1e-3) : 0, crossed: BP.crossed.map(c => `${c.mat} ${((c.t1 - c.t0) / L.U).toFixed(1)}`).join(' + '), stop: BP.stop < d ? (BP.stopBox?.surf || BP.stopBox?.mat) : null }; };
const report = [];

// Doors: pace, pairs, slabs, wallbangs, gaps.
for (const id of ['inferno', 'nuke', 'overpass', 'cache']) { const L = load(id); if (!L) continue; const { M, U, boxes } = L; AM.applyMapState(boxes, { doors: {}, broken: {} });
  const doors = M.movers.map((m, i) => ({ m, i })).filter(d => d.m.kind === 'rotdoor');
  ok(id + ': its CS2 doors are here', doors.length === { inferno: 1, nuke: 4, overpass: 1, cache: 1 }[id], doors.length + ' doors');
  for (const { m, i } of doors) { const [x0, x1, z0, z1, y0, y1] = m.box, thinX = x1 - x0 < z1 - z0, thick = (thinX ? x1 - x0 : z1 - z0) / U, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    ok(`${id} door ${i}: swings at CS2's pace (${id === 'inferno' ? '160' : '200'}°/s)`, Math.abs(m.swing - (id === 'inferno' ? 160 : 200) / (m.angle * 180 / Math.PI)) < .01, String(m.swing));
    ok(`${id} door ${i}: a 2-unit leaf (CS2's slab, not its handles' depth)`, thick > 1.5 && thick < 2.6, thick.toFixed(2) + ' HU');
    // through its middle, both ways, chest high
    const y = y0 + 50 * U, Lg = 40 * U; const got = {};
    for (const [g, gun] of Object.entries(GUNS)) { let left = Infinity; for (const sg of [1, -1]) { const ox = thinX ? cx - sg * Lg / 2 : cx, oz = thinX ? cz : cz - sg * Lg / 2;
        AM.bulletPath(boxes, ox, y, oz, thinX ? sg : 0, 0, thinX ? 0 : sg, Lg, gun[1], BP, false, gun[0]); left = Math.min(left, BP.stop >= Lg ? gun[0] * BP.factor(Lg - 1e-3) : 0); } got[g] = left; }
    const wood = /wood/i.test(m.surf || '');
    ok(`${id} door ${i} (${m.surf}): wallbanged as CS2's formula says (AK ${got.AK.toFixed(1)}, AWP ${got.AWP.toFixed(1)}, USP ${got.USP.toFixed(1)})`, wood ? got.AK > 25 && got.USP > 20 : got.AK > 12 && got.AK < 20 && got.AWP > 80 && got.USP === 0, JSON.stringify(got));
    report.push(`${id} door ${i} ${m.surf} ${thick.toFixed(1)} HU: ` + Object.entries(got).map(([g, v]) => g + ' ' + v.toFixed(1)).join(', '));
    // gaps: lines through the doorway beside / over the shut leaf, 0.5–6 HU out, where CS2's own triangles stop sight — none clear
    const NM = boxes.nadeMesh, a0 = thinX ? z0 : x0, a1 = thinX ? z1 : x1, gaps = [];
    for (let u = a0 - 6 * U; u <= a1 + 6 * U; u += U) for (let yy = y0 + U; yy <= y1 + 6 * U; yy += U) { const out = Math.max(a0 - u, u - a1, yy - y1, 0); if (out < .5 * U) continue;
      const ox = thinX ? cx - 12 * U : u, oz = thinX ? u : cz - 12 * U, ex = thinX ? cx + 12 * U : u, ez = thinX ? u : cz + 12 * U;
      AM.bulletPath(boxes, ox, yy, oz, thinX ? 1 : 0, 0, thinX ? 0 : 1, 24 * U, 0, BP, false, 30); if (BP.stop < 24 * U) continue; AM.bulletPath(boxes, ex, yy, ez, thinX ? -1 : 0, 0, thinX ? 0 : -1, 24 * U, 0, BP, false, 30);   // (both ways: a line starting inside the wall on one side passes it — a shooter is never in a wall)
      if (BP.stop >= 24 * U && NM && NM.blocked(ox, yy, oz, ex, yy, ez, true)) gaps.push(L.toH(thinX ? cx : u, thinX ? u : cz, yy).map(Math.round).join(',')); }
    ok(`${id} door ${i}: no gap beside or over the shut leaf where CS2's frame stops sight`, !gaps.length, gaps.length + ' lines, e.g. ' + gaps.slice(0, 3).join(' | ')); }
  if (id === 'nuke') { const p = doors.filter(d => d.m.pair != null); ok('nuke: the lower double doors are one pair (either leaf swings both)', p.length === 2 && p[0].m.pair === p[1].i && p[1].m.pair === p[0].i && p[0].m.pairFlip === -1, p.map(d => d.i + '→' + d.m.pair).join()); }
}
// CS2's breakable glass props: glass (a grenade breaks them and flies on; one shot breaks them; they shatter as glass).
{ const L = load('inferno'); if (L) { const g = L.M.movers.filter(m => m.kind === 'break' && m.surf === 'glass'); ok('inferno: the shop fronts and apartment windows (32 breakable glass props) are glass', g.length === 32 && g.every(m => m.glass), g.filter(m => m.glass).length + '/' + g.length); } }
{ const L = load('overpass'); if (L) { const g = L.M.movers.filter(m => m.kind === 'break' && m.surf === 'glass'); ok('overpass: the two door-glass panes are glass', g.length === 2 && g.every(m => m.glass), g.filter(m => m.glass).length + '/' + g.length); } }

// Famous CS2 wallbangs (Hammer points: shooter's eye → target chest). Checked when the map file carries CS2's real surfaces
// (tools/maps/phys-surfaces.mjs — a file whose bullet stretches are over 70 % one material still has the export's
// single-surface labels: reported, not failed).
const SPOTS = (await import(REPO + '/tests/data/gd-wallbang-spots.mjs')).default;
let stale = [];
for (const [id, list] of Object.entries(SPOTS)) { const L = load(id); if (!L) continue; const bl = L.boxes.bullets || [], cnt = {}; for (const b of bl) cnt[b.mat] = (cnt[b.mat] || 0) + 1; const top = Math.max(...Object.values(cnt)) / bl.length, old = top > .7 && (L.header.pens || []).length <= 9;   // (old labels: one material over 70 % and only the importer's 9 classes — a real-surface import names CS2's own surfaces too; Ancient is 97 % concrete for real)
  AM.applyMapState(L.boxes, { doors: {}, broken: {} });
  for (const s of list) { const res = {}; for (const g of s.guns || ['AK', 'AWP', 'USP']) res[g] = through(L, GUNS[g], s.from, s.to);
    const line = `${id} · ${s.name}: ` + Object.entries(res).map(([g, r]) => `${g} ${r.left.toFixed(1)}`).join(', ') + ` [${res[Object.keys(res)[0]].crossed}${res[Object.keys(res)[0]].stop ? ' · stops on ' + res[Object.keys(res)[0]].stop : ''}]`;
    report.push(line);
    if (old) continue;
    for (const [g, want] of Object.entries(s.want)) { const v = res[g]?.left ?? through(L, GUNS[g], s.from, s.to).left; ok(`${id} · ${s.name}: ${g} ${want[0]}–${want[1]}`, v >= want[0] && v <= want[1], line); } }
  if (old) stale.push(`${id} (${(top * 100).toFixed(0)} % ${Object.entries(cnt).sort((a, b) => b[1] - a[1])[0][0]})`); }
for (const r of report) console.log('  ' + r);
if (stale.length) console.log(`\n  NOTE: ${stale.join(', ')} still carry the export's single-surface labels — re-import (tools/maps/phys-surfaces.mjs, then the import) for CS2's wallbangs there; their spot checks were reported, not run.\n`);
console.log(`PASS: gd-wallbangs · ${n} checks`);
