// CS2's splashes on water (b13 water): what a step, a landing, a bullet, a dropped gun or a grenade does to the surface of
// CS2's water (gd-water.js) — rings that spread on the surface and droplets thrown up — and their CS2 sounds
// (gd-sounds.js: step.water / land.water / water.enter / impact.water / water.splash / nade.he.water).
// CS2 draws these with its water_fx / water_impact particle systems (particles/water_impact/water_splash_01*.vpcf:
// a column, droplets, ripples; particles/water_fx/water_wake_*: the rings round a wading body; FILES: pak01 listing) —
// here as two pooled draws: one instanced ring mesh and one point cloud, every particle moved by the GPU from its start
// (no work a frame on the CPU but one time uniform; nothing allocated after the first splash). Low and Very Low: the
// rings only (no droplets) and half as many; nothing full-screen anywhere.
// Sizes and lives: OURS, fitted by eye to CS2's (a step's ring ~ 30 HU across over 0.6 s; a landing's 70 HU, droplets to
// ~40 HU high; a bullet's a narrow column ~ 60 HU high).
import * as THREE from './three.module.js';
import { waterCross, waterDepth, surfaceOver, HU, waterLevel, swimDue, splashGain, eyeUnder, UNDERWATER } from './gd-water.js';
import { underwater } from './spatial-audio.js';   // (b15 water: the underwater muffle)
import { gdPlay } from './gd-sounds.js';
import { gdPresetNow } from './gd-preset.js';
const RINGS = 64, DROPS = 256, G = 800 * HU;   // (droplets fall at sv_gravity)
let scene = null, water = () => null, rings = null, drops = null, ri = 0, di = 0, t0 = performance.now() / 1000;
const now = () => performance.now() / 1000 - t0;
const low = () => { const b = gdPresetNow?.()?.base; return b === 'Low' || b === 'Very Low'; };
// Where the splashes are drawn and which water there is: lab.js, once (the arena's scene; () => arenaScene.water).
export function setWaterFx(sc, waterFn) { scene = sc; water = typeof waterFn === 'function' ? waterFn : () => null; }
export const waterNow = () => water();
const U = { uTime: { value: 0 }, uScale: { value: 600 } };
function build() {
  if (rings || !scene) return; [rings, drops] = makeFx(); scene.add(rings, drops); }
// (b13 integrate: the rings and droplets made apart from the scene, so the load-time warm-up compiles their two shaders —
// built lazily on the first splash, they linked two programs mid-fight on Anubis: a first-use compile hitch on Windows' ANGLE)
function makeFx() { let rings, drops;
  // Rings: a flat annulus, each instance its centre, start, size and life.
  const rg = new THREE.RingGeometry(.8, 1, 28, 1); rg.rotateX(-Math.PI / 2); const ig = new THREE.InstancedBufferGeometry(); ig.index = rg.index; ig.attributes.position = rg.attributes.position; ig.attributes.uv = rg.attributes.uv;
  const aP = new THREE.InstancedBufferAttribute(new Float32Array(RINGS * 4).fill(-1e5), 4), aS = new THREE.InstancedBufferAttribute(new Float32Array(RINGS * 2).fill(1), 2); aP.setUsage(THREE.DynamicDrawUsage); aS.setUsage(THREE.DynamicDrawUsage);
  ig.setAttribute('aP', aP); ig.setAttribute('aS', aS); ig.instanceCount = RINGS;
  const rm = new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, fog: false,
    vertexShader: 'attribute vec4 aP; attribute vec2 aS; uniform float uTime; varying float vA; varying float vR;\n' +
      'void main(){ float a = (uTime - aP.w) / aS.y; if (a < 0. || a > 1.) { gl_Position = vec4(2., 2., 2., 1.); vA = 0.; return; }\n' +
      ' float r = aS.x * (.2 + .8 * sqrt(a)); vec3 p = aP.xyz + vec3(position.x * r, .02, position.z * r); vR = length(position.xz);\n' +
      ' vA = (1. - a) * (1. - a) * .5; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }',
    fragmentShader: 'varying float vA; varying float vR; void main(){ float e = 1. - abs(vR - .9) * 10.; gl_FragColor = vec4(.86, .88, .84, vA * clamp(e, 0., 1.)); }' });
  rings = new THREE.Mesh(ig, rm); rings.frustumCulled = false; rings.renderOrder = 3; rings.userData.gd = true; rings.userData.fx = true; rings.userData.noPool = true;
  rings.onBeforeRender = () => { U.uTime.value = now(); };
  // Droplets: points thrown from the surface, each its start, start time, velocity and life (falls under gravity, gone
  // back under the surface).
  const dg = new THREE.BufferGeometry(), d0 = new THREE.BufferAttribute(new Float32Array(DROPS * 4).fill(-1e5), 4), dv = new THREE.BufferAttribute(new Float32Array(DROPS * 4), 4);
  d0.setUsage(THREE.DynamicDrawUsage); dv.setUsage(THREE.DynamicDrawUsage); dg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(DROPS * 3), 3)); dg.setAttribute('aP', d0); dg.setAttribute('aV', dv);
  const dm = new THREE.ShaderMaterial({ uniforms: { ...U, uG: { value: G } }, transparent: true, depthWrite: false, fog: false,
    vertexShader: 'attribute vec4 aP; attribute vec4 aV; uniform float uTime; uniform float uG; uniform float uScale; varying float vA;\n' +
      'void main(){ float t = uTime - aP.w; vec3 p = aP.xyz + aV.xyz * t - vec3(0., .5 * uG * t * t, 0.); if (t < 0. || t > aV.w || p.y < aP.y - .05) { gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 0.; vA = 0.; return; }\n' +
      ' vec4 mv = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mv; gl_PointSize = clamp(.32 * uScale / max(.5, -mv.z), 1., 9.); vA = .75 * (1. - t / aV.w); }',
    fragmentShader: 'varying float vA; void main(){ vec2 c = gl_PointCoord - .5; float d = dot(c, c); if (d > .25) discard; gl_FragColor = vec4(.84, .9, .92, vA * (1. - d * 3.)); }' });
  drops = new THREE.Points(dg, dm); drops.frustumCulled = false; drops.renderOrder = 3; drops.userData.gd = true; drops.userData.fx = true; drops.userData.noPool = true;
  drops.onBeforeRender = (r) => { U.uTime.value = now(); U.uScale.value = r.domElement?.height || 600; };
  return [rings, drops]; }
// One ring and one droplet cloud for the warm-up (lab.js compileFor; never added to the scene: shared shaders, cached programs).
export function waterWarmObjects() { const o = makeFx(); for (const m of o) { m.frustumCulled = false; m.onBeforeRender = () => {}; } return o; }
// One ring at (x, y, z) (y: the surface), size in game units across / 2, life s, starting `delay` s from now.
function ring(x, y, z, size, life, delay = 0) { build(); if (!rings) return; const k = ri, n = low() ? RINGS / 2 : RINGS; ri = (ri + 1) % n;
  const P = rings.geometry.attributes.aP, S = rings.geometry.attributes.aS; P.setXYZW(k, x, y, z, now() + delay); S.setXY(k, size, life); P.needsUpdate = S.needsUpdate = true;
  P.addUpdateRange?.(k * 4, 4); S.addUpdateRange?.(k * 2, 2); }
// `n` droplets from (x, y, z) up to about `h` game units, spread `w`.
function burst(x, y, z, n, h, w, delay = 0) { build(); if (!drops || low()) return; const P = drops.geometry.attributes.aP, V = drops.geometry.attributes.aV, t = now() + delay;
  for (let i = 0; i < n; i++) { const k = di; di = (di + 1) % DROPS; const a = Math.random() * Math.PI * 2, s = w * (.3 + .7 * Math.random()), up = Math.sqrt(2 * G * h * (.35 + .65 * Math.random()));
    P.setXYZW(k, x, y + .03, z, t); V.setXYZW(k, Math.cos(a) * s, up, Math.sin(a) * s, 2 * up / G + .05); }
  P.needsUpdate = V.needsUpdate = true; }
const AT = { x: 0, y: 0, z: 0 }, PO = { at: AT, src: null, delay: 0 }, XO = [0, 0, 0];
const say = (id, x, y, z, src = null, delay = 0) => { AT.x = x; AT.y = y; AT.z = z; PO.src = src; PO.delay = delay; return gdPlay(id, PO); };
// A step in water (anyone's: the step sound itself goes through the footstep's surface — arena-scene surfaceAt 'water').
export function waterStep(x, feet, z) { const W = water(); const s = surfaceOver(W, x, feet + .02, z); if (!(s >= feet)) return false; ring(x, s, z, 15 * HU, .7); if (s - feet > 6 * HU) burst(x, s, z, 3, 6 * HU, 25 * HU); return true; }
// A landing in water: a wide ring, a second one after it, droplets.
export function waterLand(x, feet, z, speed = 300) { const W = water(); const s = surfaceOver(W, x, feet + .02, z); if (!(s >= feet)) return false; const k = Math.min(1.6, Math.max(.6, speed / 400));
  ring(x, s, z, 40 * HU * k, .9); ring(x, s, z, 24 * HU * k, .7, .12); burst(x, s, z, Math.round(12 * k), 30 * HU * k, 60 * HU * k); return true; }
// Going in / out of the water (Water.PlayerEnter / Exit — CS:GO's CGameMovement::PlayerWaterSounds on the level's change).
export function waterEnter(x, feet, z, out = false, src = null) { let s = surfaceOver(water(), x, feet + .02, z); if (!(s >= feet)) s = feet + 2 * HU; ring(x, s, z, 34 * HU, .8); if (!out) burst(x, s, z, 6, 12 * HU, 40 * HU); say(out ? 'water.exit' : 'water.enter', x, s, z, src); }
// A bullet from (ax…) to its stop (bx…): where it meets a surface on the way, a narrow column and a small ring, and CS2's
// Water.BulletImpact there, `delay` s from now (when the bullet gets there). The bullet goes on under (CS2: its trace is
// not stopped by water — the wall or floor under it still takes its impact). Returns true when it met water.
export function waterShot(ax, ay, az, bx, by, bz, delay = 0) { const W = water(); if (!W) return false; const t = waterCross(W, ax, ay, az, bx, by, bz, XO); if (t < 0) return false;
  const [x, y, z] = XO, d = delay * Math.max(0, Math.min(1, t)); ring(x, y, z, 14 * HU, .55, d); burst(x, y, z, 7, 55 * HU, 10 * HU, d); say('impact.water', x, y, z, null, d); return true; }
// Something dropped into water (a gun, the bomb, a kit, a grenade): a splash where it went in and CS2's
// Physics.WaterSplash (its impact-speed curve: quieter for a slow one — volume × speed / 300 HU/s, at least 0.3, OURS).
const SO = { at: AT, src: null, gain: 1 };
export function waterDrop(x, s, z, speed = 200, src = null) { ring(x, s, z, 22 * HU, .7); burst(x, s, z, 8, 18 * HU * Math.min(1.5, speed / 250 + .4), 30 * HU);
  AT.x = x; AT.y = s; AT.z = z; SO.src = src; SO.gain = Math.max(.3, Math.min(1, speed / 300)); return gdPlay('water.splash', SO); }
// A grenade crossing into water (SDK CBaseEntity::PhysicsCheckWaterTransition: BaseEntity.EnterWater; arena-nades.js
// halves its vertical speed there): a small splash where it went in.
export function nadeWater(x, y, z, speed = 300) { const W = water(); let s = surfaceOver(W, x, y, z); if (!(s >= y)) s = y; ring(x, s, z, 16 * HU, .6); burst(x, s, z, 6, 14 * HU * Math.min(1.5, speed / 400 + .4), 25 * HU); return say('nade.water', x, s, z); }
// An HE going off in water: a big column and rings, CS2's Water.HEGrenade.Splash (particles/explosions_fx/
// explosion_child_water_splash*.vpcf, explosion_hegrenade_water_small_splashes).
export function waterBlast(x, y, z) { const W = water(), s = surfaceOver(W, x, y - 2 * HU, z); if (!(s >= y - 2 * HU) || s - y > 60 * HU) return false;
  ring(x, s, z, 110 * HU, 1.4); ring(x, s, z, 70 * HU, 1.1, .15); burst(x, s, z, 60, 140 * HU, 70 * HU); say('nade.he.water', x, s, z); return true; }
// ── b15 water (ITEM 13) ──
// Swimming (anyone's, each frame while in the arena): waist deep or more and moving, CS2's Player.Swim every second
// (gd-water.js swimDue — quiet while walking) with a wide ring round the body. st: the swimmer's own state object
// (your move state, a remote player's record); height: the body's (standing 72 HU, crouched 54); speed: horizontal,
// game units / s. A cell lookup a frame when dry (waterLevel); nothing made.
export function waterSwim(st, dt, x, feet, z, height, speed, quiet, src = null) { const W = water(); if (!W) { st.swimOn = false; return false; }
  if (!swimDue(st, dt, waterLevel(W, x, feet, z, height), speed, quiet)) return false;
  const s = surfaceOver(W, x, feet + .02, z); ring(x, s, z, 26 * HU, .9); ring(x, s, z, 16 * HU, .7, .15); say('water.swim', x, s, z, src); return true; }
// Your eye under a surface (the camera each frame): the world muffled (spatial-audio.js underwater, gd-water.js UNDERWATER).
export const eyeWater = (x, y, z) => underwater(eyeUnder(water(), x, y, z), UNDERWATER.hz, UNDERWATER.db, UNDERWATER.attack);
// A landing's sound level in water by its speed (HU/s): lab.js / multiplayer.js pass it as the landing's gain.
export const landSplashGain = splashGain;
// Is (x, feet, z) in water — a quick test for the callers (gd-water.js waterDepth).
export const feetWet = (x, feet, z) => waterDepth(water(), x, feet, z) > 0;
// (tests) the pools' cursors and whether they are built
export const _waterFxState = () => ({ built: !!rings, ri, di });
// The water's fill (b13 water review): the user's CS2 export leaves parts of some pools undrawn — Ancient's pool has no
// drawn bed under ~40% of its func_water volume and no drawn surface over ~35% of it (Source 2 Viewer drops them), so
// the sky dome showed through the pool as a pale sheet. CS2 draws water there and its water fog hides what is deep under
// it. Here, once per look (arena-scene.js build()): one opaque floor just under each volume's bottom in the water's own
// colour (its fog: a real bed above it is drawn over it), and the water's own shader over the 16-HU cells of each volume
// that no drawn surface covers (the look's water triangles rasterised onto the cells — no ray casts). The map's own
// geometry and textures are untouched. Cost: two or three draws, a few hundred triangles; nothing a frame.
const FILL_C = 16 * HU;
export function waterFill(look, W) {
  if (!look || !W || look.userData.waterFill) return look?.userData.waterFill || null;
  const WM = []; look.updateMatrixWorld(true); look.traverse(o => { if (o.isMesh && o.userData?.water && !o.userData.waterFill && o.material?.uniforms?.uDecay) WM.push(o); });
  if (!WM.length) return null;
  const cols = Math.max(1, Math.ceil((W.x1 - W.x0) / FILL_C)), rows = Math.max(1, Math.ceil((W.z1 - W.z0) / FILL_C)), cov = new Int16Array(cols * rows).fill(-1);
  const v = new THREE.Vector3(), A = [0, 0], B = [0, 0], C = [0, 0];
  const inTri = (px, pz) => { const d1 = (px - B[0]) * (A[1] - B[1]) - (A[0] - B[0]) * (pz - B[1]), d2 = (px - C[0]) * (B[1] - C[1]) - (B[0] - C[0]) * (pz - C[1]), d3 = (px - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (pz - A[1]); return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0)); };
  WM.forEach((m, mi) => { const P = m.geometry.attributes.position, I = m.geometry.index, n = I ? I.count : P.count, at = k => I ? I.getX(k) : k;
    for (let k = 0; k + 2 < n; k += 3) { const T = [A, B, C]; for (let j = 0; j < 3; j++) { v.fromBufferAttribute(P, at(k + j)).applyMatrix4(m.matrixWorld); T[j][0] = v.x; T[j][1] = v.z; }
      const c0 = Math.max(0, Math.floor((Math.min(A[0], B[0], C[0]) - W.x0) / FILL_C)), c1 = Math.min(cols - 1, Math.floor((Math.max(A[0], B[0], C[0]) - W.x0) / FILL_C)), r0 = Math.max(0, Math.floor((Math.min(A[1], B[1], C[1]) - W.z0) / FILL_C)), r1 = Math.min(rows - 1, Math.floor((Math.max(A[1], B[1], C[1]) - W.z0) / FILL_C));
      for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (cov[r * cols + c] < 0 && inTri(W.x0 + (c + .5) * FILL_C, W.z0 + (r + .5) * FILL_C)) cov[r * cols + c] = mi; } });
  // the nearest drawn water's material for an uncovered cell (Anubis: canal or coast), found from the covered cells around it
  const near = (c, r) => { for (let d = 1; d < 40; d++) for (let q = -d; q <= d; q++) for (const [cc, rr] of [[c + q, r - d], [c + q, r + d], [c - d, r + q], [c + d, r + q]]) { if (cc < 0 || rr < 0 || cc >= cols || rr >= rows) continue; const m = cov[rr * cols + cc]; if (m >= 0) return m; } return 0; };
  const floor = [], tops = WM.map(() => []), b = W.b, quad = (L, x0, z0, x1, z1, y) => L.push(x0, y, z0, x0, y, z1, x1, y, z1, x0, y, z0, x1, y, z1, x1, y, z0);
  for (let i = 0; i < W.n; i++) { const o = i * 6; if (b[o + 5] - b[o + 4] < 2 * HU) continue;   // (sheets: a surface only — Ancient's upper pool)
    quad(floor, b[o], b[o + 2], b[o + 1], b[o + 3], b[o + 4] - HU);
    for (let z = b[o + 2]; z < b[o + 3] - 1e-4; z += FILL_C) for (let x = b[o]; x < b[o + 1] - 1e-4; x += FILL_C) { const c = Math.floor((x + FILL_C / 2 - W.x0) / FILL_C), r = Math.floor((z + FILL_C / 2 - W.z0) / FILL_C);
      if (c < 0 || r < 0 || c >= cols || r >= rows || cov[r * cols + c] >= 0) continue; quad(tops[near(c, r)], x, z, Math.min(x + FILL_C, b[o + 1]), Math.min(z + FILL_C, b[o + 3]), b[o + 5]); } }
  const inv = look.matrixWorld.clone().invert(), G = new THREE.Group(); G.name = 'waterFill'; G.matrixAutoUpdate = false; G.matrix.copy(inv);
  const mk = (L, mat, ro) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(L, 3)); g.computeBoundingSphere(); const m = new THREE.Mesh(g, mat); m.matrixAutoUpdate = false; m.renderOrder = ro; m.userData.noShadow = true; m.userData.cs2 = true; m.userData.waterFill = true; G.add(m); return m; };
  // the floor's colour: the water seen straight down (cs2-render.js cs2WaterMaterial's body: its decay tint, a little of its fog, lit by the sun's height)
  const U = WM[0].material.uniforms, k = .55 + .45 * Math.max(0, Math.min(1, U.uSunDir?.value?.y ?? 1)), col = U.uDecay.value.clone().lerp(U.uFog.value, .3).multiplyScalar(k);
  const out = { floorTris: floor.length / 9, topTris: 0, meshes: [] };
  if (floor.length) out.meshes.push(mk(floor, new THREE.MeshBasicMaterial({ color: col, fog: false, side: THREE.DoubleSide, name: 'water_fill_floor' }), 0));
  tops.forEach((L, mi) => { if (!L.length) return; const m = mk(L, WM[mi].material, WM[mi].renderOrder); m.userData.water = true; m.onBeforeRender = WM[mi].onBeforeRender; out.topTris += L.length / 9; out.meshes.push(m); });
  look.add(G); G.updateMatrixWorld(true); look.userData.waterFill = out; return out; }
