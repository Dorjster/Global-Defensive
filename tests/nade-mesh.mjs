// Grenades on CS2's own triangles (tools/maps/nade-mesh.mjs → dist/nade-mesh.js → arena-nades.js stepNade): the
// mesh's contact and sight tests, and Source's grenade physics on it — a wall reflects the grenade at the same angle
// with 45 % of its speed, a floor stops it below 30 u/s, a wall 1 unit thin stops it (the 8-unit grid let such walls
// through), a slope throws it off along its own direction, sight passes what stops only grenades (a fence), and the
// arc under gravity is the exact parabola whatever the step.
import { buildNadeMesh } from '../tools/maps/nade-mesh.mjs';
import { createNadeMesh } from '../dist/nade-mesh.js';
import { stepNade, GRAVITY, BOUNCE, NADE_H } from '../dist/arena-nades.js';
let pass = 0, fail = 0; const check = (name, ok, info = '') => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + name + (info !== '' ? ' · ' + info : '')); };
const near = (a, b, e) => Math.abs(a - b) <= e;
// Quads (two triangles each) → a mesh as the game reads it from a map file (the same arrays, the same views).
function meshOf(quads, opt = {}) {
  const T = [], see = []; for (const { p: [a, b, c, d], sight = 1 } of quads) { T.push(...a, ...b, ...c, ...a, ...c, ...d); see.push(sight, sight); }
  const { info, buf } = buildNadeMesh(new Float32Array(T), Uint8Array.from(see)), ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), p4 = n => n + (4 - n % 4) % 4;
  let o = 0; const tri = new Uint16Array(ab, o, info.tris * 9); o += p4(info.tris * 18); const box = new Uint16Array(ab, o, info.nodes * 6); o += p4(info.nodes * 12); const links = new Uint32Array(ab, o, info.nodes * 2); o += info.nodes * 8;
  return createNadeMesh({ o: info.o, s: info.s, tri, box, links, sight: new Uint8Array(ab, o, info.tris), ...opt });
}
// Here the mesh's units are the game's (x, y up, z): the floor y = 0 over x, z in −500…500; a wall at x = 100 (1 unit
// thin: two faces 1 apart); a 45° slope; a fence (stops grenades, not sight) at z = −100.
const F = 500, M = meshOf([
  { p: [[-F, 0, -F], [F, 0, -F], [F, 0, F], [-F, 0, F]] },
  { p: [[100, 0, -F], [100, 0, F], [100, 300, F], [100, 300, -F]] }, { p: [[101, 0, -F], [101, 300, -F], [101, 300, F], [101, 0, F]] },
  { p: [[-300, 0, 200], [-300, 0, 300], [-200, 100, 300], [-200, 100, 200]] },
  { p: [[-F, 0, -100], [-150, 0, -100], [-150, 200, -100], [-F, 200, -100]], sight: 0 },
]);
const out = new Float64Array(4);
check('contact: a ball over the floor touches it, the way out straight up', M.contact(0, 3, 0, 4, out) && near(out[1], 1, 1e-3) && near(out[3], 1, .05), Array.from(out).map(v => v.toFixed(3)).join(','));
check('…and one well clear of everything touches nothing', !M.contact(0, 50, 0, 4, out));
check('contact at the wall\'s edge is round (an edge, not a face)', M.contact(105, 303, 0, 6, out) && out[0] > .3 && out[1] > .3, Array.from(out).map(v => v.toFixed(2)).join(','));
check('blocked: a line through the wall is', M.blocked(50, 50, 0, 150, 50, 0));
check('…a line beside it is not', !M.blocked(50, 50, 0, 90, 50, 0));
check('sight passes the fence, grenades do not', M.blocked(-300, 50, -50, -300, 50, -150) && !M.blocked(-300, 50, -50, -300, 50, -150, true));
// first (bullets' fine phase, arena-maps.js bulletPath): the nearest crossing's fraction and its face's outward normal —
// toward the line where it enters a solid, along it where it leaves one; Infinity where nothing is crossed.
{ const n = new Float64Array(3), e = 3e-4, w = M.first(50, 50, 0, 150, 50, 0, false, n);   // (e: the mesh's 16-bit corners, ~.015 units here)
  check('first: the nearest of the wall\'s two faces, its normal facing the shooter', near(w, .5, e) && near(n[0], -1, 1e-6) && near(n[1], 0, 1e-6), w.toFixed(5) + ' ' + Array.from(n).join(','));
  const b = M.first(150, 50, 0, 50, 50, 0, false, n); check('…from the other side, the other face', near(b, .49, e) && near(n[0], 1, 1e-6), b.toFixed(5));
  const i = M.first(100.5, 50, 0, 150, 50, 0, false, n); check('…from inside the wall, the face it leaves by (normal along the line)', near(i, .5 / 49.5, e) && n[0] > .99, i.toFixed(5));
  check('…nothing crossed: Infinity', M.first(50, 50, 0, 90, 50, 0) === Infinity);
  check('…sight only: the fence is not crossed', M.first(-300, 50, -50, -300, 50, -150, true) === Infinity && near(M.first(-300, 50, -50, -300, 50, -150), .5, e)); }
// anyIn (bullets: a box with no sight triangle round it holds a surface the mesh lost): any triangle's bounds in a box.
check('anyIn: a box round the wall has triangles; one in open air has none; by the fence, only grenades\' (sight: none)', M.anyIn(95, 40, -10, 105, 60, 10) && !M.anyIn(95, 40, -10, 99.5, 60, 10) && !M.anyIn(30, 40, -10, 60, 60, 10) && M.anyIn(-260, 40, -102, -240, 60, -98) && !M.anyIn(-260, 40, -102, -240, 60, -98, true));
// Two faces at one point, one facing the line and one away — a wall of two brushes face to face, one's exit face the
// other's entry: first() says so (out[3] 1: nothing crossed on balance), whichever the tree meets first; a lone face no.
{ const T = meshOf([{ p: [[210, 0, -50], [210, 0, 50], [210, 100, 50], [210, 100, -50]] }, { p: [[210, 0, -50], [210, 100, -50], [210, 100, 50], [210, 0, 50]] }, { p: [[230, 0, -50], [230, 100, -50], [230, 100, 50], [230, 0, 50]] }]), o = new Float64Array(4);
  const w = T.first(200, 40, 0, 240, 40, 0, false, o); check('first: an entry and an exit at one point are a tie (out[3] 1)', near(w, .25, 1e-3) && o[3] === 1, w.toFixed(5) + ' ' + Array.from(o).join(','));
  const r = T.first(220, 40, 0, 200, 40, 0, false, o); check('…from the other side too', near(r, .5, 1e-3) && o[3] === 1, r.toFixed(5));
  const v = T.first(215, 40, 0, 240, 40, 0, false, o); check('…a lone face is no tie, its own normal', near(v, .6, 1e-3) && o[3] === 0 && near(o[0], 1, 1e-6), v.toFixed(5) + ' ' + Array.from(o).join(',')); }
// v53 LINEUPS (phase C) — the grenade's box (contact with r < 0, contactBox): Source's ±2-unit hull. Against one random
// triangle at a time, 4000 times: the separating-axis answer agrees with a brute-force look (any of 2000 points spread
// over the triangle inside the box ⇒ it must touch; well apart by the triangle's bounds ⇒ it must not), and its way
// out frees the box from that triangle (moved along out by the depth and a hair, no touch; by a little less, still
// touching — the answer is no deeper than needed along it); on a face its answer is the face's own normal.
{ let seed = 12345; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, o = new Float64Array(4);
  let wrong = 0, notFree = 0, tooDeep = 0, touched = 0, ex = '';
  for (let k = 0; k < 4000; k++) { const P = () => [rnd() * 8 - 4, rnd() * 8 - 4, rnd() * 8 - 4], a = P(), b = P(), c = P(), h = .5 + rnd() * 1.5, Tm = meshOf([{ p: [a, b, c, c] }]);
    const px = rnd() * 4 - 2, py = rnd() * 4 - 2, pz = rnd() * 4 - 2, hit = Tm.contactBox(px, py, pz, h, o);
    let inside = false; for (let i = 0; i < 2000 && !inside; i++) { let u = rnd(), v = rnd(); if (u + v > 1) { u = 1 - u; v = 1 - v; } const q = [0, 1, 2].map(j => a[j] + (b[j] - a[j]) * u + (c[j] - a[j]) * v); inside = Math.abs(q[0] - px) < h - .02 && Math.abs(q[1] - py) < h - .02 && Math.abs(q[2] - pz) < h - .02; }
    const apart = [0, 1, 2].some(j => Math.min(a[j], b[j], c[j]) > [px, py, pz][j] + h + .02 || Math.max(a[j], b[j], c[j]) < [px, py, pz][j] - h - .02);
    if (inside && !hit || apart && hit) { wrong++; if (!ex) ex = JSON.stringify({ a, b, c, p: [px, py, pz], h, hit, inside }); }
    if (hit) { touched++; const d = o[3], n = [o[0], o[1], o[2]];
      if (Tm.contactBox(px + n[0] * (d + .03), py + n[1] * (d + .03), pz + n[2] * (d + .03), h, o)) notFree++;
      if (d > .06 && !Tm.contactBox(px + n[0] * (d - .03), py + n[1] * (d - .03), pz + n[2] * (d - .03), h, o)) tooDeep++; } }
  check('the box: the separating-axis test agrees with a brute-force look (4000 random box / triangle pairs)', !wrong && touched > 400, `${wrong} wrong · ${touched} touching${ex ? ' · ' + ex : ''}`);
  check('…its way out frees it, no further than needed along it', !notFree && !tooDeep, `${notFree} still touching after it, ${tooDeep} already free before it`);
  const q = new Float64Array(4), b2 = M.contactBox(0, .2, 0, .3079, q), s2 = M.contact(0, .2, 0, -.3079, q.slice());
  check('…over a floor: the face\'s own normal, its depth; contactBox(h) is contact(−h)', b2 && near(q[1], 1, 1e-9) && near(q[3], .1079, .02) && s2, Array.from(q).map(v => v.toFixed(4)).join(','));
  const e = new Float64Array(4); M.contactBox(101.2, 300.25, 0, .3079, e);
  check('…half over the wall\'s top edge: up (the box\'s flat bottom on the top), not a rounded direction', near(e[1], 1, 1e-6) && near(e[0], 0, 1e-6), Array.from(e).map(v => v.toFixed(3)).join(',')); }
// Grenades on it: the world's surfaces by the mesh, no doors, a big bound.
const boxes = { nadeMesh: M, movers: [] }, bounds = { minX: -F, maxX: F, minZ: -F, maxZ: F }, R = NADE_H;   // (the shipped hull's reach — arena-nades.js NADE_HULL: the ball, .35; it rests that far over a floor)
const fly = (g, s, dt = 1 / 64) => { for (let i = 0; i < s && !g.rest; i++) stepNade(g, boxes, bounds, dt); return g; };
// A wall hit at 45° (no gravity: the reflection alone): out at 45° the other way, 45 % of the speed.
{ const g = fly({ x: 60, y: 150, z: 0, vx: 40, vy: 0, vz: 40, grav: 1e-9, still: 0 }, 128), sp = Math.hypot(40, 40);
  check('a wall reflects it at the same angle', g.vx < 0 && near(-g.vx, g.vz, .02 * Math.abs(g.vz)), [g.vx.toFixed(2), g.vz.toFixed(2)].join(','));
  check('…keeping 45 % of its speed (Source: elasticity 0.45)', near(Math.hypot(g.vx, g.vz), sp * BOUNCE, .02 * sp), Math.hypot(g.vx, g.vz).toFixed(2) + ' of ' + (sp * BOUNCE).toFixed(2)); }
// A fast throw at the 1-unit wall: it never comes out on the far side.
{ let through = 0; for (let k = 0; k < 40; k++) { const g = fly({ x: 40, y: 20 + k * 5, z: -200 + k * 10, vx: 160 + k * 4, vy: 10, vz: 0, still: 0 }, 400); if (g.x > 101) through++; }
  check('a wall 1 unit thin stops every throw (fast ones too)', through === 0, through + ' of 40 through'); }
// Dropped on the floor: bounces lower each time and rests, R over the floor.
{ const g = fly({ x: 0, y: 30, z: 0, vx: 5, vy: 0, vz: 0, still: 0 }, 2000); check('on a floor it comes to rest, lying on it', g.rest && near(g.y, R, .02), g.y.toFixed(3) + ' rest ' + !!g.rest); }
// The slope (normal (−1, 1, 0)/√2): a grenade falling on it leaves along −x (downhill), not straight up.
{ const g = fly({ x: -250, y: 120, z: 250, vx: 0, vy: -30, vz: 0, grav: 1e-9, still: 0 }, 256); check('a slope throws it off its own way (downhill: a straight drop on 45° leaves level)', g.vx < -1 && g.vy > -1e-6, [g.vx.toFixed(2), g.vy.toFixed(2)].join(',')); }
// Players: a grenade thrown into someone bounces back off them at 0.45 × 0.3 of its speed; its thrower it passes.
{ const HU = 2.54 / 16.5, body = [{ name: 'Ann', x: 0, y: 0, z: 0 }, { name: 'Bo', x: 200, y: 0, z: 0 }];
  const g = { x: -100, y: 40 * HU, z: 0, vx: 60, vy: 0, vz: 0, grav: 1e-9, still: 0, by: 'Bo' }; for (let i = 0; i < 128; i++) stepNade(g, boxes, bounds, 1 / 64, body);
  check('a grenade bounces off a player at 30 % of its bounce', g.vx < 0 && near(-g.vx, 60 * BOUNCE * .3, .5), g.vx.toFixed(2));
  const h = { x: 150, y: 40 * HU, z: 0, vx: 60, vy: 0, vz: 0, grav: 1e-9, still: 0, by: 'Bo' }; for (let i = 0; i < 64; i++) stepNade(h, boxes, bounds, 1 / 64, body);
  check('…but never off its own thrower', h.vx === 60 && h.x > 200, h.x.toFixed(1)); }
// The arc: the same throw stepped at 1/64 s and at 1/20 s lands at the same height after 1 s (exact gravity).
{ const a = fly({ x: -400, y: 200, z: 0, vx: 30, vy: 20, vz: 0, still: 0 }, 64, 1 / 64), b = fly({ x: -400, y: 200, z: 0, vx: 30, vy: 20, vz: 0, still: 0 }, 20, 1 / 20), want = 200 + 20 - GRAVITY / 2;
  check('the arc is the exact parabola, whatever the step', near(a.y, want, 1e-6) && near(b.y, want, 1e-6), [a.y.toFixed(4), b.y.toFixed(4), want.toFixed(4)].join(' / ')); }
// 1.9.5 perf — a wide ball (a ragdoll's first step: its samples' radius + what a kill's spin can move in a step, 60–80 Hammer
// units) is asked at r/8, r/4, r/2, r with a shrinking box (dist/nade-mesh.js contactAt). The SAME answer, bit for bit, as the
// one walk at the full radius (wide: false — the code before 1.9.5), for far fewer triangles.
{ let seed = 12345; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, Q = [];
  // a cluttered room: a floor, and 600 small quads at every angle within 400 units (a market's stalls, pots and crates)
  Q.push({ p: [[-F, 0, -F], [F, 0, -F], [F, 0, F], [-F, 0, F]] });
  for (let i = 0; i < 600; i++) { const c = [rnd() * 800 - 400, rnd() * 160, rnd() * 800 - 400], u = [rnd() * 30 - 15, rnd() * 30 - 15, rnd() * 30 - 15], v = [rnd() * 30 - 15, rnd() * 30 - 15, rnd() * 30 - 15];
    Q.push({ p: [[c[0], c[1], c[2]], [c[0] + u[0], c[1] + u[1], c[2] + u[2]], [c[0] + u[0] + v[0], c[1] + u[1] + v[1], c[2] + u[2] + v[2]], [c[0] + v[0], c[1] + v[1], c[2] + v[2]]], sight: i % 7 ? 1 : 2 }); }
  const A = meshOf(Q), B = meshOf(Q, { wide: false }), oa = new Float64Array(4), ob = new Float64Array(4), fa = [0, 0, 0], fb = [0, 0, 0]; let same = 0, hits = 0, n = 0, bad = '';
  for (let i = 0; i < 6000; i++) { const x = rnd() * 760 - 380, y = rnd() * 200 + .01, z = rnd() * 760 - 380, r = i % 5 === 0 ? 2 + rnd() * 14 : 17 + rnd() * 70;   // (a fifth of them small balls: the path that did not change)
    oa.fill(0); ob.fill(0); const ha = A.contact(x, y, z, r, oa), hb = B.contact(x, y, z, r, ob); n++; if (ha) hits++;
    const fA = ha && A.faceOf(fa), fB = hb && B.faceOf(fb);
    if (ha === hb && oa[0] === ob[0] && oa[1] === ob[1] && oa[2] === ob[2] && oa[3] === ob[3] && fA === fB && fa[0] === fb[0] && fa[1] === fb[1] && fa[2] === fb[2]) same++; else if (!bad) bad = JSON.stringify([x, y, z, r, ha, hb, [...oa], [...ob]]); }
  check('wide balls: the answer is the one walk\'s, bit for bit — normal, depth and the face touched (6000 balls of 2–87 units in a cluttered room)', same === n && hits > n * .5, same + ' / ' + n + ' the same, ' + hits + ' touch' + (bad ? ' · first difference ' + bad : ''));
  // the vector form the ragdolls use, and a ball that touches nothing
  { const P = Float64Array.of(10, 500, 10, 80); oa.fill(0); ob.fill(0); const ha = A.contactV(P, oa), hb = B.contactV(P, ob); check('wide balls: one that reaches nothing says so (all four radii asked)', ha === false && hb === false); }
  { const P = Float64Array.of(123.4, 60, -77.7, 80); const ha = A.contactV(P, oa), hb = B.contactV(P, ob); check('wide balls: contactV (the ragdolls\' call) the same', ha === hb && [0, 1, 2, 3].every(k => oa[k] === ob[k]), [...oa].map(v => v.toFixed(4)).join(' ')); }
  // the work: a body's 39 samples a hand's breadth over the floor, their radius 80 units (a headshot's spin) — how many triangles go through closest()
  const before = A.wideTested; for (let i = 0; i < 39; i++) A.contact(rnd() * 600 - 300, 1 + rnd() * 3, rnd() * 600 - 300, 80, oa); const per = (A.wideTested - before) / 39;
  check('wide balls near a surface: a few triangles each, not every triangle within 80 units (hundreds)', per < 40, per.toFixed(1) + ' triangles a ball'); }
// … and on the imported CS2 maps (GD_MAPS_DIR; skipped without them): the same answers on the real triangles, and the time.
{ const dir = process.env.GD_MAPS_DIR, fs = await import('node:fs'), path = await import('node:path'), ids = dir ? ['inferno', 'cache', 'dust2'].filter(id => fs.existsSync(path.join(dir, id + '.bsp'))) : [];
  if (!ids.length) console.log('SKIP wide balls on the imported CS2 maps (no GD_MAPS_DIR)');
  else { const { parseCs2Map } = await import('../dist/cs2-map.js');
    for (const id of ids) { const buf = fs.readFileSync(path.join(dir, id + '.bsp')), M2 = parseCs2Map(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length)), NM = M2.nadeMesh; if (!NM) { console.log('SKIP ' + id + ': no grenade triangles in this file'); continue; }
      const A = createNadeMesh(NM), B = createNadeMesh({ ...NM, wide: false }), oa = new Float64Array(4), ob = new Float64Array(4), T = NM.tri, nt = T.length / 9; let seed = 99; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, P = [];
      // balls where bodies fall: 0–70 units off a random triangle, radius 60–90 (the first step after a kill)
      for (let i = 0; i < 4000; i++) { const t = Math.floor(rnd() * nt) * 9; if (!T[t] && !T[t + 1] && !T[t + 2]) { i--; continue; } P.push(NM.o[0] + T[t] * NM.s[0] + rnd() * 40 - 20, NM.o[1] + T[t + 1] * NM.s[1] + rnd() * 40 - 20, NM.o[2] + T[t + 2] * NM.s[2] + rnd() * 70, 60 + rnd() * 30); }
      let same = 0; const n = P.length / 4; for (let i = 0; i < n; i++) { oa.fill(0); ob.fill(0); const ha = A.contact(P[i * 4], P[i * 4 + 1], P[i * 4 + 2], P[i * 4 + 3], oa), hb = B.contact(P[i * 4], P[i * 4 + 1], P[i * 4 + 2], P[i * 4 + 3], ob); if (ha === hb && oa[0] === ob[0] && oa[1] === ob[1] && oa[2] === ob[2] && oa[3] === ob[3]) same++; }
      const time = M3 => { const t0 = performance.now(); for (let k = 0; k < 2; k++) for (let i = 0; i < n; i++) M3.contact(P[i * 4], P[i * 4 + 1], P[i * 4 + 2], P[i * 4 + 3], oa); return (performance.now() - t0) / (2 * n) * 1000; };
      time(A); time(B); const ta = time(A), tb = time(B);
      check(id + ' (' + nt + ' triangles): ' + n + ' wide balls, every answer the same bit for bit', same === n, same + ' / ' + n);
      check(id + ': a wide ball costs under half of what it did', ta < tb * .5, ta.toFixed(1) + ' µs against ' + tb.toFixed(1) + ' µs (a body\'s first step asks ~78: ' + (ta * 78 / 1000).toFixed(2) + ' ms against ' + (tb * 78 / 1000).toFixed(2) + ' ms)'); } } }
console.log((fail ? 'FAIL' : 'PASS') + ': grenades on CS2\'s triangles · ' + pass + '/' + (pass + fail)); if (fail) process.exitCode = 1;
