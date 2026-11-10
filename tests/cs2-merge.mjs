// cs2-render.js mergeGeometry: a CS2 look's meshes merged into one draw — each one's place baked into its points, its
// normals turned as the baked shader turns them, a mirrored one's triangles wound the other way (still facing out), its
// colour per vertex, the other attributes copied (interleaved ones too), and each mesh's span of vertices.
import * as THREE from '../dist/three.module.js';
import { mergeGeometry, tileIndex, tileMesh, TILE_M, TILE_MIN_TRIS } from '../dist/cs2-render.js';
let pass = 0, fail = 0; const check = (name, ok, info = '') => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + name + (info !== '' ? ' · ' + info : '')); };
const near = (a, b, e = 1e-5) => Math.abs(a - b) < e;
// One triangle facing +z (counter-clockwise seen from +z), with light-map UVs and a vertex colour.
const tri = () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1]), 2)); g.setAttribute('uv1', new THREE.BufferAttribute(new Float32Array([.1, .2, .3, .4, .5, .6]), 2));
  g.setAttribute('color', new THREE.BufferAttribute(new Uint16Array([65535, 0, 0, 65535, 0, 65535, 0, 65535, 0, 0, 65535, 32768]), 4, true)); g.setIndex([0, 1, 2]); return g; };
const mesh = (g, color, m) => { const o = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color })); o.matrixAutoUpdate = false; o.matrix.copy(m); return o; };
const g = tri(), A = mesh(g, 0xff0000, new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(10, 0, 0)), B = mesh(g, 0x0000ff, new THREE.Matrix4().makeScale(-1, 1, 1).setPosition(0, 5, 0));
const { geometry: M, spans } = mergeGeometry([A, B], true), P = M.attributes.position, N = M.attributes.normal, I = M.index.array, v = new THREE.Vector3();
check('spans: each mesh\'s vertices', JSON.stringify(spans) === '[[0,3],[3,3]]', JSON.stringify(spans));
let placed = true; for (const [o, at] of [[A, 0], [B, 3]]) for (let j = 0; j < 3; j++) { v.fromBufferAttribute(g.attributes.position, j).applyMatrix4(o.matrix); if (!near(P.getX(at + j), v.x) || !near(P.getY(at + j), v.y) || !near(P.getZ(at + j), v.z)) placed = false; }
check('points: each mesh\'s place baked in', placed);
check('normals turned by the matrix (a quarter turn round y: +z → +x)', near(N.getX(0), 1) && near(N.getY(0), 0) && near(N.getZ(0), 0), [N.getX(0), N.getY(0), N.getZ(0)].map(x => x.toFixed(3)).join(','));
// Facing: the merged triangle's winding (p1 − p0) × (p2 − p0) points along its normal, mirrored or not.
const face = t => { const a = new THREE.Vector3().fromBufferAttribute(P, I[t]), b = new THREE.Vector3().fromBufferAttribute(P, I[t + 1]), c = new THREE.Vector3().fromBufferAttribute(P, I[t + 2]); return b.sub(a).cross(c.sub(a)).normalize().dot(new THREE.Vector3().fromBufferAttribute(N, I[t])); };
check('the plain one still faces out', face(0) > .99, face(0).toFixed(3));
check('the mirrored one: wound the other way, still faces out', face(3) > .99 && I[4] === 5 && I[5] === 4, face(3).toFixed(3) + ' ' + Array.from(I.slice(3, 6)));
const T = M.attributes.tint; check('tint: each mesh\'s colour per vertex', T && T.normalized && T.getX(0) === 1 && T.getZ(0) === 0 && T.getX(3) === 0 && T.getZ(3) === 1, T ? [T.getX(0), T.getZ(0), T.getX(3), T.getZ(3)].join(',') : 'none');
check('light-map UVs, UVs and vertex colours copied as they were', near(M.attributes.uv1.getX(4), .3) && near(M.attributes.uv.getY(5), 1) && M.attributes.color.array instanceof Uint16Array && M.attributes.color.normalized && M.attributes.color.array[11 + 12] === 32768);
check('no tint when asked for none', !mergeGeometry([A, B], false).geometry.attributes.tint);
// An interleaved attribute (a glTF buffer view with a stride) is read through its accessor.
{ const h = tri(), ib = new THREE.InterleavedBuffer(new Float32Array([0, 0, 9, 1, 0, 9, 0, 1, 9]), 3); h.setAttribute('uv', new THREE.InterleavedBufferAttribute(ib, 2, 0)); const C = mesh(h, 0xffffff, new THREE.Matrix4()), D = mesh(tri(), 0xffffff, new THREE.Matrix4());
  D.geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1]), 2)); const q = mergeGeometry([C, D], false).geometry.attributes.uv;
  check('an interleaved attribute copied through its accessor', q.itemSize === 2 && near(q.getX(1), 1) && near(q.getY(2), 1) && near(q.getX(4), 1), Array.from(q.array).join(',')); }
// Big merges index with 32 bits.
{ const big = new THREE.BufferGeometry(), n = 40000; big.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); big.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); const E = mesh(big, 0xffffff, new THREE.Matrix4());
  const r = mergeGeometry([E, E], false).geometry; check('over 65535 vertices: 32-bit indices', r.index.array instanceof Uint32Array && r.index.count === 2 * n - 2, r.index.count); }

// GD 1.1 tiles (tileIndex / tileMesh): a map-wide merged mesh cut into squares by each triangle's middle, so the frustum
// skips what is behind the camera. A 200 m plane (the look's metres) of 100 × 100 quads, moved by a matrix.
{ const N = 100, S = 200, pos = new Float32Array((N + 1) * (N + 1) * 3), idx = new Uint32Array(N * N * 6);
  for (let j = 0, o = 0; j <= N; j++) for (let i = 0; i <= N; i++, o += 3) { pos[o] = i * S / N - S / 2; pos[o + 1] = 0; pos[o + 2] = j * S / N - S / 2; }
  for (let j = 0, o = 0; j < N; j++) for (let i = 0; i < N; i++, o += 6) { const a = j * (N + 1) + i, b = a + 1, c = a + N + 1, d = c + 1; idx.set([a, c, b, b, c, d], o); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(pos.length), 3)); g.setAttribute('uv1', new THREE.BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setIndex(new THREE.BufferAttribute(idx, 1));
  const M = new THREE.Matrix4().makeTranslation(30, 2, -10), src = mesh(g, 0xffffff, M); g.computeBoundingBox(); const wb = g.boundingBox.clone().applyMatrix4(M);
  const { index, tiles } = tileIndex(g, M.elements, wb.min.x, wb.min.z, S / 3, S / 3, 3, 3);
  const seen = new Map(); for (let t = 0; t < idx.length; t += 3) seen.set([idx[t], idx[t + 1], idx[t + 2]].join(), 0);
  let disjoint = true, end = 0; for (const T of [...tiles].sort((a, b) => a.start - b.start)) { if (T.start !== end) disjoint = false; end = T.start + T.count; }
  for (let t = 0; t < index.length; t += 3) { const k = [index[t], index[t + 1], index[t + 2]].join(); seen.set(k, (seen.get(k) ?? -99) + 1); }
  check('tiles: 3 × 3, disjoint index ranges end to end, every triangle exactly once (winding kept)', tiles.length === 9 && disjoint && end === idx.length && [...seen.values()].every(c => c === 1), tiles.length + ' tiles, ' + end + ' / ' + idx.length);
  const v = new THREE.Vector3(); let inside = true, tight = true; for (const T of tiles) { const wbT = T.box.clone().applyMatrix4(M); if (!wb.containsBox(wbT)) inside = false; if (wbT.max.x - wbT.min.x > S / 3 + S / N * 1.01 || wbT.max.z - wbT.min.z > S / 3 + S / N * 1.01) tight = false;
    for (let j = T.start; j < T.start + T.count; j++) if (!T.box.containsPoint(v.fromBufferAttribute(g.attributes.position, index[j]))) inside = false; }
  check('tiles: each box holds its own triangles, lies inside the source\'s, about a square wide', inside && tight);
  const T = tileMesh(src, 9);
  check('tileMesh: ≤ 9 meshes on the same attributes (one shared sorted index), each its draw range and bounds, culled by the frustum', T && T.length === 9 && T.every(m => m.geometry.attributes.position === g.attributes.position && m.geometry.attributes.uv1 === g.attributes.uv1 && m.geometry.index === T[0].geometry.index && m.frustumCulled && m.geometry.boundingSphere && m.material === src.material && m.matrix.equals(M)) && T.reduce((n, m) => n + m.geometry.drawRange.count, 0) === idx.length);
  const cam = new THREE.PerspectiveCamera(70, 1.6, .1, 1000); cam.position.set(30 - 90, 3, -10 - 90); cam.lookAt(30 - 200, 3, -10 - 200); cam.updateMatrixWorld(); const F = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
  const seenT = T.filter(m => F.intersectsSphere(m.geometry.boundingSphere.clone().applyMatrix4(m.matrix))).length;
  check('tileMesh: a camera in a corner looking out sees few of the 9 tiles (the whole mesh was always drawn)', seenT <= 3, seenT + ' of 9');
  // GD 1.1 maps Phase 2: a CS2_NM material's maps (cs2Nm: its normal map, scale, roughness) ride on the material the tiles share.
  { src.material.cs2Nm = { n: new THREE.Texture(), ns: new THREE.Vector2(1, -1), rough: 1 }; const T2 = tileMesh(src, 9); check('tileMesh: the tiles draw with the source\'s material — its CS2_NM normal map with it', T2 && T2.every(m => m.material.cs2Nm === src.material.cs2Nm)); delete src.material.cs2Nm; }
  check('tileMesh: 4 tiles at most when asked for 4 (2 × 2), none when asked for 0 or 1', tileMesh(src, 4)?.length === 4 && tileMesh(src, 0) === null && tileMesh(src, 1) === null);
  // A tile of a tile (its draw range): the sub-range only.
  { const t0 = T[4].geometry, sub = tileIndex(t0, M.elements, wb.min.x, wb.min.z, S, S, 1, 1); check('tileIndex reads only its draw range', sub.tiles.length === 1 && sub.tiles[0].count === t0.drawRange.count); }
  // Not worth it: small (< 2 squares wide) or few triangles.
  const small = new THREE.BufferGeometry(); small.setAttribute('position', new THREE.BufferAttribute(pos.map((x, i) => i % 3 === 1 ? x : x * (TILE_M * 1.5) / S), 3)); small.setIndex(new THREE.BufferAttribute(idx, 1));
  const few = tri(); few.attributes.position.array[3] = 500;
  check('no tiles for a mesh within 2 squares, or under ' + TILE_MIN_TRIS + ' triangles', tileMesh(mesh(small, 0xffffff, new THREE.Matrix4()), 9) === null && tileMesh(mesh(few, 0xffffff, new THREE.Matrix4()), 9) === null); }
console.log((fail ? 'FAIL' : 'PASS') + ': CS2 look merge · ' + pass + '/' + (pass + fail)); if (fail) process.exitCode = 1;
