// 1.9.5 · Where the sun reaches on a CS2 map, worked out from the map's own surfaces once as its look is prepared.
// CS2's baked sun mask (direct_light_shadows, the light_environment's channel) holds the fine shadows out of doors, but
// indoors it is mostly "lit": CS2 itself draws its live cascaded sun shadows over it, so a roof shadows the room under
// it there. GD multiplied the sun by that mask alone (and by its live shadows only near the camera, Medium and up), so
// rooms the sun cannot see — Nuke's B site under the vents, tunnels, halls — were lit by it as if they had no roof.
// Here the map's fixed solid surfaces are drawn once from the sun (a depth map of the whole map), and each texel of the
// mask (and each vertex of the vertex-lit props) is asked whether the sun can see it. Conservative on purpose: GD's sun
// direction is a fit to CS2's mask, not CS2's own number, so the map is drawn from the sun and from six directions in a
// cone round it (CONE degrees), and a point is taken out of the sun only where none of them, nor a ring of taps round
// each, reaches it. The edges of CS2's own baked shadows stay CS2's; only what lies well inside a roof's shadow goes
// dark. No cost per frame: the result replaces the mask texture the baked shader already reads (same size, one channel).
import * as THREE from './three.module.js';

const PACK = 'vec3 e = fract( gl_FragCoord.z * vec3( 1.0, 255.0, 65025.0 ) ); e -= e.yzz * vec3( 1.0 / 255.0, 1.0 / 255.0, 0.0 ); gl_FragColor = vec4( e, 1.0 );';
const INST = '#ifdef USE_INSTANCING\n m = m * instanceMatrix;\n#endif\n';
export const SUN_REACH = { cone: 32, rad: .45, bias: .12, nOff: .08 };   // degrees round the sun; metres of the look: the ring's reach, the depth slack, the step off the surface
export const TAPS = [[0, 0], [.7071, .7071], [-.7071, .7071], [.7071, -.7071], [-.7071, -.7071]];   // the point and a ring round it (sun-map offsets, unit radius)
export const reachOf = lit => Math.min(1, lit / 2);   // a direction's share of the sun from its taps that see it: none → 0, two or more → all
// The directions the map is drawn from: the sun and six round it, CONE degrees off (never below 8° over the horizon).
// (Not the zenith: the export is open overhead in places CS2 never shows — Nuke's B site lit up through them.)
export function sunDirs(dir, cone = SUN_REACH.cone) {
  const d = dir.clone().normalize(), a = new THREE.Vector3(0, 1, 0).cross(d); if (a.lengthSq() < 1e-6) a.set(1, 0, 0); a.normalize(); const b = d.clone().cross(a).normalize(), out = [d], t = Math.tan(cone * Math.PI / 180);
  for (let i = 0; i < 6; i++) { const w = i * Math.PI / 3, v = d.clone().addScaledVector(a, Math.cos(w) * t).addScaledVector(b, Math.sin(w) * t).normalize(); if (v.y < .14) { v.y = .14; v.normalize(); } out.push(v); }
  return out;
}
const COLS = 4, ROWS = 2;   // the seven sun maps' tiles in one target

// The map's fixed surfaces under `root`: what takes the baked sun (light-mapped, vertex-lit) and what blocks it (solid
// ones: no glass, water, decals or cut-out foliage — CS2's own mask keeps those shadows). Doors and props move: neither.
export function sunReachParts(root) {
  const lm = [], vl = [], cast = [], all = [], water = [];
  const walk = o => { if (/^(mover_e|prop_p)\d+/.test(o.name || '') || o === root.userData.casters) return; if (o.isMesh) { all.push(o); const m = o.material; if (m?.uniforms?.uOpen && o.geometry?.attributes?.position) water.push(o);
      if (m && o.userData.cs2 && !o.userData.water && !o.userData.glass && o.geometry?.attributes?.position) { const solid = !m.transparent && !(m.alphaTest > 0);
        if (m.lightMap && o.geometry.attributes.uv1) { lm.push(o); if (solid) cast.push(o); } else if (m.vertexColors && o.geometry.attributes.color?.itemSize === 4) { vl.push(o); if (solid) cast.push(o); } } }
    for (const c of o.children) walk(c); };
  walk(root); return { lm, vl, cast, all, water };
}
// The sun's camera over the receivers' box (world space of `root` as it stands), looking down the sun's rays.
export function sunCamera(box, dir) {
  const c = box.getCenter(new THREE.Vector3()), r = box.getSize(new THREE.Vector3()).length() / 2, cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 2);
  cam.up.set(0, 1, 0); if (Math.abs(dir.y) > .99) cam.up.set(1, 0, 0); cam.position.copy(c).addScaledVector(dir, r * 3); cam.lookAt(c); cam.updateMatrixWorld(true);
  const inv = cam.matrixWorldInverse.copy(cam.matrixWorld).invert(), lo = new THREE.Vector3(Infinity, Infinity, Infinity), hi = new THREE.Vector3(-Infinity, -Infinity, -Infinity), p = new THREE.Vector3();
  for (let i = 0; i < 8; i++) { p.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).applyMatrix4(inv); lo.min(p); hi.max(p); }
  cam.left = lo.x; cam.right = hi.x; cam.bottom = lo.y; cam.top = hi.y; cam.near = Math.max(.01, -hi.z - r * 2); cam.far = -lo.z + 1; cam.updateProjectionMatrix(); cam.layers.enableAll(); return cam;
}
// One direction's share of the sun at a point from its read-back sun map (CPU: the vertex-lit props' vertices; the
// shader below does the same per texel). d: Uint8 RGBA, S square; u v z: the point in that map (0–1).
export function reachAt(d, S, u, v, z, bias, radU, radV) {
  let lit = 0; for (const [a, b] of TAPS) { const x = u + a * radU, y = v + b * radV; if (x < 0 || x >= 1 || y < 0 || y >= 1) { lit++; continue; }
    const i = ((y * S | 0) * S + (x * S | 0)) * 4, dz = d[i] / 255 + d[i + 1] / 65025 + d[i + 2] / 16581375; if (dz >= z - bias) lit++; }
  return reachOf(lit);
}

let depthMat = null, atlasMat = null, copyMat = null, quad = null;
function materials(n) {
  if (depthMat) return;
  depthMat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: 'void main() { mat4 m = modelMatrix;\n' + INST + ' gl_Position = projectionMatrix * viewMatrix * m * vec4( position, 1.0 ); }', fragmentShader: 'void main() { ' + PACK + ' }' });
  atlasMat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, depthTest: false, depthWrite: false,
    uniforms: { tMask: { value: null }, tDepth: { value: null }, uvT: { value: new THREE.Matrix3() }, sunVP: { value: [] }, tile: { value: [] }, bias: { value: [] }, rad: { value: [] }, dir: { value: new THREE.Vector3() }, jit: { value: new THREE.Vector2() }, size: { value: new THREE.Vector2(1, 1) }, nOff: { value: 0 } },
    vertexShader: 'attribute vec2 uv1; uniform mat3 uvT; uniform vec2 jit; varying vec3 vW; varying vec3 vN;\nvoid main() { mat4 m = modelMatrix;\n' + INST + ' vW = ( m * vec4( position, 1.0 ) ).xyz; vN = mat3( m ) * normal; vec2 a = ( uvT * vec3( uv1, 1.0 ) ).xy; gl_Position = vec4( a * 2.0 - 1.0 + jit, 0.0, 1.0 ); }',
    fragmentShader: '#define DIRS ' + n + '\nuniform sampler2D tMask; uniform sampler2D tDepth; uniform mat4 sunVP[ DIRS ]; uniform vec4 tile[ DIRS ]; uniform float bias[ DIRS ]; uniform vec2 rad[ DIRS ]; uniform vec3 dir; uniform vec2 size; uniform float nOff; varying vec3 vW; varying vec3 vN;\n'
      + 'float litAt( vec3 p, vec2 q, vec4 t, float b ) { if ( q.x < 0.0 || q.x >= 1.0 || q.y < 0.0 || q.y >= 1.0 ) return 1.0; vec3 e = texture2D( tDepth, t.xy + q * t.zw ).rgb; return step( p.z - b, dot( e, vec3( 1.0, 1.0 / 255.0, 1.0 / 65025.0 ) ) ); }\n'
      + 'void main() { vec3 n = normalize( vN ); if ( dot( n, dir ) < 0.0 ) n = - n; vec4 w = vec4( vW + n * nOff, 1.0 ); float reach = 0.0;\n'
      + ' for ( int i = 0; i < DIRS; i ++ ) { vec4 c = sunVP[ i ] * w; vec3 p = c.xyz / c.w * 0.5 + 0.5; float lit = 0.0;\n' + TAPS.map(t => '  lit += litAt( p, p.xy + vec2( ' + t[0].toFixed(4) + ', ' + t[1].toFixed(4) + ' ) * rad[ i ], tile[ i ], bias[ i ] );\n').join('') + '  reach = max( reach, min( 1.0, lit / 2.0 ) ); }\n'
      + ' gl_FragColor = vec4( texture2D( tMask, gl_FragCoord.xy / size ).r * reach ); }' });
  copyMat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { tMask: { value: null } }, vertexShader: 'varying vec2 vU; void main() { vU = position.xy * 0.5 + 0.5; gl_Position = vec4( position.xy, 0.0, 1.0 ); }', fragmentShader: 'uniform sampler2D tMask; varying vec2 vU; void main() { gl_FragColor = vec4( texture2D( tMask, vU ).r ); }' });
  quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), copyMat); quad.frustumCulled = false;
}
const JITTER = [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]];   // half-texel shifts first (a chart's edge texels the centred pass misses), the true one last

// Bake. root: the prepared look (its world matrices as they stand); dir: towards the sun in that same space; mask:
// CS2's baked sun mask (a texture: .r, sampled by the light map's uv); o.unit: that space's units per metre of the look;
// o.size: a sun map's side in texels. → { texture, rt, vertices, texelsCut, ms } (texture: the new mask, same size and
// filtering) or null when it cannot be done (no renderer, no mask, nothing to draw).
export function bakeSunReach(renderer, root, dir, mask, o = {}) {
  if (!renderer || !root || !mask?.image?.width) return null; const t0 = performance.now(), P = sunReachParts(root); if (!P.lm.length && !P.vl.length || !P.cast.length) return null;
  const dirs = sunDirs(dir, o.cone ?? SUN_REACH.cone), n = dirs.length; materials(n); root.updateMatrixWorld(true);
  const unit = o.unit || 1, gl = renderer.getContext(), maxS = gl.getParameter(gl.MAX_TEXTURE_SIZE) | 0, size = Math.min(o.size || 2048, Math.floor((maxS || 8192) / COLS));
  const box = new THREE.Box3(), b = new THREE.Box3(); for (const m of [...P.lm, ...P.vl]) { if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); box.union(b.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld)); }
  const nOff = (o.nOff ?? SUN_REACH.nOff) * unit, V = dirs.map((d, i) => { const cam = sunCamera(box, d), VP = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse), rad = (o.rad ?? SUN_REACH.rad) * unit;
    return { cam, VP, bias: (o.bias ?? SUN_REACH.bias) * unit / (cam.far - cam.near), radU: rad / (cam.right - cam.left), radV: rad / (cam.top - cam.bottom), x: i % COLS, y: i / COLS | 0 }; });
  const keep = { rt: renderer.getRenderTarget(), auto: renderer.autoClear, col: renderer.getClearColor(new THREE.Color()), a: renderer.getClearAlpha(), sh: renderer.shadowMap?.autoUpdate };
  const was = P.all.map(m => [m, m.material, m.visible, m.onBeforeRender, m.frustumCulled]), show = (set, mat) => { for (const m of P.all) { m.visible = set.has(m); if (m.visible) m.material = mat; m.onBeforeRender = THREE.Object3D.prototype.onBeforeRender; m.frustumCulled = false; } };
  const sun = new THREE.WebGLRenderTarget(size * COLS, size * ROWS, { depthBuffer: true, stencilBuffer: false, samples: 0, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
  let rt = null, out = null;
  try {
    if (renderer.shadowMap) renderer.shadowMap.autoUpdate = false; renderer.autoClear = false;
    show(new Set(P.cast), depthMat); sun.scissorTest = false; sun.viewport.set(0, 0, size * COLS, size * ROWS); renderer.setRenderTarget(sun); renderer.setClearColor(0xffffff, 1); renderer.clear();
    for (const v of V) { sun.viewport.set(v.x * size, v.y * size, size, size); renderer.setRenderTarget(sun); renderer.render(root, v.cam); }
    const U = atlasMat.uniforms, w = mask.image.width, h = mask.image.height; U.tMask.value = mask; U.tDepth.value = sun.texture; if (mask.matrixAutoUpdate) mask.updateMatrix(); U.uvT.value.copy(mask.matrix); U.dir.value.copy(dirs[0]); U.nOff.value = nOff; U.size.value.set(w, h);
    U.sunVP.value = V.map(v => v.VP); U.tile.value = V.map(v => new THREE.Vector4(v.x / COLS, v.y / ROWS, 1 / COLS, 1 / ROWS)); U.bias.value = V.map(v => v.bias); U.rad.value = V.map(v => new THREE.Vector2(v.radU, v.radV));
    rt = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, stencilBuffer: false, samples: 0, format: THREE.RedFormat, type: THREE.UnsignedByteType, minFilter: mask.minFilter, magFilter: mask.magFilter, generateMipmaps: !!mask.generateMipmaps, wrapS: mask.wrapS, wrapT: mask.wrapT, anisotropy: mask.anisotropy, colorSpace: THREE.NoColorSpace });
    rt.texture.name = 'cs2-sun-reach'; const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear(); copyMat.uniforms.tMask.value = mask; renderer.render(quad, flat);
    show(new Set(P.lm), atlasMat); for (const j of JITTER) { U.jit.value.set(j[0] / w, j[1] / h); atlasMat.uniformsNeedUpdate = true; renderer.render(root, flat); }
    // the vertex-lit props: each vertex's baked sun (its colour's alpha) times what the sun maps say of it
    let verts = 0; const todo = [], done = new Set(); if (o.vertices !== false) for (const m of P.vl) { const g = m.geometry, C = g.attributes.color, Q = g.attributes.position; if (m.isInstancedMesh || done.has(C) || C.count !== Q.count) continue; done.add(C); todo.push({ m, C, Q, N: g.attributes.normal, reach: new Float32Array(Q.count) }); }
    // CS2's water: how much of each sheet lies under the open sky (its uOpen: the sky and the sun's glint it mirrors)
    const wet = P.water.map(m => { const Q = m.geometry.attributes.position, step = Math.max(1, Q.count / 400 | 0), pts = []; for (let i = 0; i < Q.count; i += step) pts.push(new THREE.Vector3().fromBufferAttribute(Q, i).applyMatrix4(m.matrixWorld).addScaledVector(new THREE.Vector3(0, 1, 0), nOff * 4)); return { m, pts, reach: new Float32Array(pts.length) }; });
    if (todo.length || wet.length) { const px = new Uint8Array(size * size * 4), p = new THREE.Vector3(), q = new THREE.Vector3(), nn = new THREE.Vector3(), nm = new THREE.Matrix3();
      for (const v of V) { renderer.setRenderTarget(sun); renderer.readRenderTargetPixels(sun, v.x * size, v.y * size, size, size, px);
        for (const t of todo) { const M = t.m.matrixWorld; nm.setFromMatrix4(M); for (let i = 0; i < t.Q.count; i++) { if (t.reach[i] >= 1) continue; p.fromBufferAttribute(t.Q, i).applyMatrix4(M); if (t.N) { nn.fromBufferAttribute(t.N, i).applyMatrix3(nm).normalize(); if (nn.dot(dirs[0]) < 0) nn.negate(); p.addScaledVector(nn, nOff); }
            q.copy(p).applyMatrix4(v.VP); const k = reachAt(px, size, q.x * .5 + .5, q.y * .5 + .5, q.z * .5 + .5, v.bias, v.radU, v.radV); if (k > t.reach[i]) t.reach[i] = k; } }
        for (const t of wet) for (let i = 0; i < t.pts.length; i++) { if (t.reach[i] >= 1) continue; q.copy(t.pts[i]).applyMatrix4(v.VP); const k = reachAt(px, size, q.x * .5 + .5, q.y * .5 + .5, q.z * .5 + .5, v.bias, v.radU, v.radV); if (k > t.reach[i]) t.reach[i] = k; } }
      for (const t of wet) { let sum = 0; for (const k of t.reach) sum += k; const f = t.pts.length ? sum / t.pts.length : 1, e = Math.min(1, Math.max(0, (f - .05) / .25)); t.m.material.uniforms.uOpen.value = e * e * (3 - 2 * e); }   // (a sheet partly under a bridge is an outdoor sheet: only one all but wholly roofed goes dark)
      for (const t of todo) { for (let i = 0; i < t.Q.count; i++) { const k = t.reach[i]; if (k < 1) { const a = t.C.getW(i); if (a > 0) { t.C.setW(i, a * k); verts++; } } } t.C.needsUpdate = true; } }
    out = { texture: rt.texture, rt, vertices: verts, size, dirs: n, ms: 0 };
    if (o.count) {   // (tests, fits: how much of CS2's baked sun is kept — both masks side by side at 1024 px, read back)
      const N = 1024, c = new THREE.WebGLRenderTarget(N, N, { depthBuffer: false, generateMipmaps: false }), cm = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { a: { value: mask }, b: { value: rt.texture } }, vertexShader: copyMat.vertexShader, fragmentShader: 'uniform sampler2D a; uniform sampler2D b; varying vec2 vU; void main() { gl_FragColor = vec4( texture2D( a, vU ).r, texture2D( b, vU ).r, 0.0, 1.0 ); }' });
      quad.material = cm; renderer.setRenderTarget(c); renderer.render(quad, flat); quad.material = copyMat; const px = new Uint8Array(N * N * 4); renderer.readRenderTargetPixels(c, 0, 0, N, N, px); c.dispose(); cm.dispose();
      let was = 0, now = 0, cut = 0, lit = 0; for (let i = 0; i < px.length; i += 4) { was += px[i]; now += px[i + 1]; if (px[i] > 127) { lit++; if (px[i + 1] < 64) cut++; } } out.kept = now / Math.max(1, was); out.cut = cut / Math.max(1, lit); }
  } catch (e) { console.warn('sun reach', e?.message || e); rt?.dispose(); out = null; }
  for (const [m, mat, vis, obr, fc] of was) { m.material = mat; m.visible = vis; m.onBeforeRender = obr; m.frustumCulled = fc; }
  renderer.setRenderTarget(keep.rt); renderer.autoClear = keep.auto; renderer.setClearColor(keep.col, keep.a); if (renderer.shadowMap) renderer.shadowMap.autoUpdate = keep.sh; sun.dispose();
  if (out) out.ms = performance.now() - t0; return out;
}
