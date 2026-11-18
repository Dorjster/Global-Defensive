// 1.9.2 ITEM 15: LODs for the world weapon models (dist/gd-weapon-lod.js, weapon-models.js weaponModel / loadRealWeapons).
//   node tests/gd-weapon-lod.mjs
// The simplifier (vertex clustering inside UV islands), the level pick (screen size, preset bias, hysteresis), the probe
// three.js calls while it builds the render list, clones, and — when this computer has the imported CS2 world models
// (the app's data folder) — the triangle counts on the real guns.
import { readFileSync, existsSync } from 'node:fs'; import path from 'node:path'; import os from 'node:os';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..'), src = f => readFileSync(path.join(root, 'dist', f), 'utf8');
const THREE = await import('../dist/three.module.js'), L = await import('../dist/gd-weapon-lod.js'), P = await import('../dist/gd-preset.js');
let n = 0, bad = 0; const ok = (c, m, info = '') => { n++; if (!c) bad++; console.log((c ? 'PASS ' : 'FAIL ') + m + (info !== '' ? ' · ' + info : '')); };

// ── 1. simplify ──
const soup = g => g.index ? g.toNonIndexed() : g;
{ const g = soup(new THREE.SphereGeometry(10, 192, 128)), t0 = L.triCount(g), s = L.simplify(g, 40);
  ok(s && L.triCount(s) < t0 * .5, 'a 49 000-triangle sphere at 40 cells keeps under half its triangles', `${t0} → ${s && L.triCount(s)}`);
  ok(s && ['position', 'normal', 'uv'].every(k => s.attributes[k]?.itemSize === g.attributes[k].itemSize) && !!s.index, 'every attribute kept (same item sizes), indexed');
  let unit = true; const N = s.attributes.normal; for (let i = 0; i < N.count; i++) if (Math.abs(Math.hypot(N.getX(i), N.getY(i), N.getZ(i)) - 1) > 1e-4) unit = false; ok(unit, 'normals renormalised');
  g.computeBoundingBox(); const bb = g.boundingBox.clone().expandByScalar(1e-4); ok(bb.containsBox(s.boundingBox), 'the simplified mesh stays inside the original box');
  let degenerate = 0; const I = s.index.array; for (let t = 0; t < I.length; t += 3) if (I[t] === I[t + 1] || I[t + 1] === I[t + 2] || I[t] === I[t + 2]) degenerate++; ok(degenerate === 0, 'no folded triangles');
  ok(L.simplify(g, 255) === null || L.triCount(L.simplify(g, 255)) <= t0 * .75, 'a level that saves under 25 % is refused (null)'); }
{ // two UV islands on the same positions (a seam): merging never mixes their UVs
  const tri = (u0) => { const p = [], uv = []; for (let i = 0; i < 40; i++) for (let j = 0; j < 40; j++) { const q = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i, j + 1]]; for (const [a, b] of q) { p.push(a * .1, b * .1, 0); uv.push(u0 + a / 100, b / 100); } } return { p, uv }; };
  const A = tri(0), B = tri(.6), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([...A.p, ...B.p], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([...A.uv, ...B.uv], 2));
  const s = L.simplify(g, 12, { keepEdges: false }), U = s.attributes.uv; let mixed = 0; for (let i = 0; i < U.count; i++) { const u = U.getX(i); if (u > .41 && u < .59) mixed++; }
  ok(s && mixed === 0, 'two UV islands on the same spot (a seam) never merge: no averaged UV between them', `${s && L.triCount(s)} tris, ${mixed} mixed`); }

// ── 2. families ──
{ const small = soup(new THREE.BoxGeometry(1, 1, 1, 4, 4, 4)); ok(L.buildLods(small) === null, `under ${L.LOD_MIN_TRIS} triangles: no levels (knives' small parts, the kit)`);
  const g = soup(new THREE.TorusKnotGeometry(10, 3, 800, 48)), fam = L.buildLods(g);
  ok(fam && fam.length === 3 && fam[0] === g && L.triCount(fam[1]) < L.triCount(g) * .75 && L.triCount(fam[2]) <= L.triCount(fam[1]), 'a 76 800-triangle knot: full, LOD1, LOD2, each smaller', fam && fam.map(L.triCount).join(' / '));
  ok(fam && fam.every(x => L.lodFamily(x) === fam) && fam.slice(1).every(x => x.userData.shared && x.userData.lod), 'every level knows its family; the levels are shared (never freed with one clone)');
  ok(L.buildLods(g) === fam, 'built once per geometry'); }

// ── 3. the level pick ──
{ const [s1, s2] = L.LOD_SWITCH;
  ok(L.pickLevel(s1 * 1.01) === 0 && L.pickLevel(s1 * .99) === 1 && L.pickLevel(s2 * .99) === 2, 'LOD0 above LOD_SWITCH[0], LOD1 between, LOD2 under LOD_SWITCH[1]');
  ok(L.pickLevel(s2 * 1.05, 2) === 2 && L.pickLevel(s2 * 1.2, 2) === 1 && L.pickLevel(s1 * 1.1, 1) === 1 && L.pickLevel(s1 * 1.2, 1) === 0, 'coming nearer switches up only 15 % past the threshold (no flicker at the edge)');
  ok(L.pickLevel(s1 * 1.2, 0, 1.6) === 1 && L.pickLevel(s1 * 1.2, 0, 1) === 0, 'the Low bias (1.6) reaches LOD1 sooner');
  ok(L.LOD_BIAS.Low > L.LOD_BIAS.Medium && L.LOD_BIAS['Very Low'] > L.LOD_BIAS.Low && L.LOD_BIAS.Medium === 1 && L.LOD_BIAS.High === 1 && L.LOD_BIAS.Ultra < 1, 'bias per preset: Ultra < High = Medium < Low < Very Low');
  P.setGdPresetNow('Low', true); ok(L.presetBias() === 1.6, 'presetBias follows the live preset (Low 1.6)'); P.setGdPresetNow('Medium', true); ok(L.presetBias() === 1, 'Medium 1'); }

// ── 4. the probe on a model ──
{ const geo = soup(new THREE.TorusKnotGeometry(1.2, .35, 800, 48)), fam = L.buildLods(geo), mat = new THREE.MeshStandardMaterial();
  const master = new THREE.Group(), inner = new THREE.Group(), mesh = new THREE.Mesh(geo, mat), sil = new THREE.Mesh(geo, mat); sil.name = 'gd_silencer'; inner.add(mesh, sil); master.add(inner);
  const clone = L.attachLod(master.clone()), probe = clone.children[0];
  ok(probe instanceof L.LodProbe && probe.isLOD && probe.autoUpdate && clone.children.length === 2, 'attachLod: one probe, the clone\'s first child (three.js updates a LOD before its siblings)');
  ok(L.attachLod(clone).children.filter(c => c instanceof L.LodProbe).length === 1, 'never two probes');
  const cam = new THREE.PerspectiveCamera(73.74, 16 / 9, .1, 5000), scene = new THREE.Scene(); scene.add(clone, cam);
  const at = d => { cam.position.set(0, 0, d); cam.updateMatrixWorld(true); clone.updateMatrixWorld(true); probe.update(cam); return [clone.getObjectByName('gd_silencer').geometry, clone.children[1].children[0].geometry].map(g => fam.indexOf(g)); };
  const r = probe.r, want = new THREE.Box3().setFromObject(master).getBoundingSphere(new THREE.Sphere()).radius; ok(Math.abs(r - want) < 1e-6, 'the probe keeps the model\'s bounding radius (its box\'s sphere, in its own units)', r.toFixed(2));
  const near = at(5), mid = at(r / (L.LOD_SWITCH[0] * .5 * Math.tan(73.74 * Math.PI / 360))), far = at(400);
  ok(near.every(i => i === 0) && mid.every(i => i === 1) && far.every(i => i === 2), 'near: full mesh · mid: LOD1 · far: LOD2 — every mesh of the model (the silencer part too)', `${near} · ${mid} · ${far}`);
  cam.zoom = 1; cam.fov = 10; cam.updateProjectionMatrix(); ok(at(400).every(i => i < 2), 'scoped in (a narrow fov) the far gun gets its detail back', at(400) + ''); cam.fov = 73.74; cam.updateProjectionMatrix();
  clone.scale.setScalar(8); ok(at(400).every(i => i < 2), 'a model drawn 8× bigger keeps more detail at the same distance (the world scale counts)', at(400) + ''); clone.scale.setScalar(1); at(400);
  const swaps = probe.swaps; at(400); at(400); ok(probe.swaps === swaps, 'no swap while the level holds (the meshes are walked only on a change)');
  const c2 = clone.clone(), g2 = () => [c2.getObjectByName('gd_silencer').geometry, c2.children[1].children[0].geometry].map(g => fam.indexOf(g)); ok(c2.children[0] instanceof L.LodProbe && c2.children[0].r === probe.r && c2.children[0].level === probe.level && probe.level === 2 && g2().every(i => i === 2), 'a clone of a far clone keeps its probe, radius and level (its meshes hold LOD2 as copied)');
  c2.updateMatrixWorld(true); cam.position.set(0, 0, 5); cam.updateMatrixWorld(true); c2.children[0].update(cam); ok(g2().every(i => i === 0), 'that copy brought near swaps back to the full mesh (review fix: its level was reset to 0 while it held LOD2)', g2() + '');
  const plain = L.attachLod(new THREE.Group().add(new THREE.Mesh(soup(new THREE.BoxGeometry()), mat))); ok(!plain.children.some(c => c instanceof L.LodProbe), 'a model without levels gets no probe'); }

{ const g = soup(new THREE.TorusKnotGeometry(2, .5, 800, 48)), m = new THREE.Group().add(new THREE.Mesh(g, new THREE.MeshBasicMaterial()));
  ok(!(L.attachLod(m.clone()).children[0] instanceof L.LodProbe), 'before its levels are made a clone draws the full mesh (no probe)');
  const q = L.queueModelLods(m); ok(L.lodsPending() === 1, 'queued, not made in the call (one geometry pending)'); const made = await q;
  ok(made === 1 && L.lodsPending() === 0 && L.attachLod(m.clone()).children[0] instanceof L.LodProbe, 'the idle queue makes them one level per slot; later clones get their probe'); }

// ── 5. the wiring ──
{ const W = src('weapon-models.js'), T = src('three.module.js');
  ok(/attachLod\(withSil\(id, g\)\)/.test(W) && /attachLod\(withSil\(id, v\)\)/.test(W), 'weaponModel: every real model and real-model variant clone gets its probe');
  ok(/real\.set\(id, skinReady\(id, m\)\); queueModelLods\(real\.get\(id\)\)/.test(W) && /real\.set\(id, g\); queueModelLods\(g\)/.test(W), 'levels queued at load (loadRealWeapons) and for registered models (the star knives baked from their sets)');
  const i = T.indexOf('} else if ( object.isLOD ) {'); ok(i > 0 && /if \( object\.autoUpdate === true \) object\.update\( camera \);/.test(T.slice(i, i + 120)) && T.indexOf('if ( object.isGroup )') < i, 'three.js still updates a LOD object while projecting (a non-Group object: the probe is an Object3D)');
  const lod = src('gd-weapon-lod.js'); ok(!/requestAnimationFrame|onBeforeRender/.test(lod) && /requestIdleCallback/.test(lod), 'levels are made in idle slots, never in a frame'); }

// ── 6. the real CS2 models (when imported on this computer) ──
{ const A = path.join(os.homedir(), 'Library', 'Application Support', 'Global Defensive', 'assets', 'weapons'), load = id => { const buf = readFileSync(path.join(A, id + '.bin')).buffer.slice(0), dv = new DataView(buf), hl = dv.getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl))); let o = 4 + hl; const f = k => { const a = new Float32Array(buf.slice(o, o + k * 4)); o += k * 4; return a; };
    const pt = head.parts[0], g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(f(pt.count * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(f(pt.count * 3), 3)); g.setAttribute('uv', new THREE.BufferAttribute(f(pt.count * 2), 2)); return g; };
  if (!existsSync(path.join(A, 'ak.bin'))) console.log('SKIP the imported CS2 world models are not on this computer');
  else { const rows = [], times = []; let all = true;
    for (const id of ['ak', 'm4', 'sniper', 'lmg', 'negev', 'pistol', 'usps', 'deagle', 'p90', 'c4']) { if (!existsSync(path.join(A, id + '.bin'))) continue; const g = load(id), t0 = performance.now(), fam = L.buildLods(g); times.push(performance.now() - t0);
      const c = fam ? fam.map(L.triCount) : [L.triCount(g)]; rows.push(`${id} ${c.join('/')}`); if (!fam || c[1] > c[0] * .75 || c[2] > c[0] * .25) all = false; }
    ok(all, 'every imported CS2 gun: LOD1 ≤ 75 % and LOD2 ≤ 25 % of its triangles', rows.join(' · '));
    const med = times.slice().sort((a, b) => a - b)[times.length >> 1]; ok(med < 300, 'a model\'s two levels: median under 0.3 s on a busy computer (made one level per idle slot, off the frame)', times.map(t => t.toFixed(0)).join('/') + ' ms'); } }

console.log(`\n${n - bad}/${n} passed`); if (bad) process.exit(1);
