// Global Defensive (Defuse): CS2's team mate name + health tags (dist/gd-team-tags.js): the projection matches three.js's
// own (Vector3.project) for points around the camera, nothing behind it; the fixed pool (MAX elements, made once) placed
// by transforms written only when the rounded place changed; fainter and smaller with distance; the health bar's colour
// green → red; "Name · HP" under the crosshair only for the team mate under it; hide() clears everything. Also: arena-ui.js
// feeds it only living team mates (the filter read from its source: the side, the dead, you dead or spectating).
//   node tests/gd-team-tags.mjs
import { readFileSync } from 'node:fs';
const THREE = await import('../dist/three.module.js');
const { viewProj, project, fadeAt, sizeAt, alphaAt, hpColor, createTeamTags, MAX } = await import('../dist/gd-team-tags.js');
let fails = 0, n = 0; const ok = (c, m) => { n++; if (!c) { fails++; console.error('FAIL:', m); } };

const W = 1280, H = 720, cam = new THREE.PerspectiveCamera(74, W / H, .1, 4000); cam.position.set(10, 9.7, 20); cam.rotation.set(-.1, .6, 0, 'YXZ'); cam.updateMatrixWorld(true); cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
const VP = viewProj(cam, new Float64Array(16)), o = { x: 0, y: 0, w: 0 }; let worst = 0, inFront = 0;
for (let i = 0; i < 200; i++) { const p = new THREE.Vector3(Math.sin(i) * 80, 5 + (i % 7), Math.cos(i * 1.3) * 80), q = p.clone().project(cam), vis = project(VP, p.x, p.y, p.z, W, H, o), behind = p.clone().applyMatrix4(cam.matrixWorldInverse).z >= 0;
  if (behind) { ok(!vis, 'a point behind the camera is not drawn'); continue; } inFront++; const sx = (q.x * .5 + .5) * W, sy = (.5 - q.y * .5) * H; worst = Math.max(worst, Math.hypot(sx - o.x, sy - o.y)); }
ok(inFront > 40 && worst < 1e-6, `projection = three.js Vector3.project (${inFront} points, worst ${worst.toExponential(2)} px)`);
ok(fadeAt(10) === 0 && fadeAt(1000) === 1 && sizeAt(1) === .7 && Math.abs(alphaAt(1) - .45) < 1e-9 && fadeAt(200) > 0 && fadeAt(200) < 1, 'fade: none up close, 70 % size / 45 % opacity far');
ok(/^hsl\(120,/.test(hpColor(100)) && /^hsl\(0,/.test(hpColor(0)) && hpColor(-5) === hpColor(0) && hpColor(500) === hpColor(100), 'health colour: 100 green → 0 red, clamped');

// ── the pool on a small fake DOM ────────────────────────────────────────────────────────────────────────────────────
let transforms = 0, made = 0;
const mk = tag => { made++; const el = { tag, hidden: false, children: [], _style: {}, textContent: '', innerHTML: '', clientWidth: W, clientHeight: H, attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, append(...c) { for (const x of c) if (typeof x === 'object') this.children.push(x); else this.textContent += x; },
  querySelector(s) { return (this._q ??= {})[s] ??= mk(s); } }; el.style = new Proxy(el._style, { set(t, k, v) { if (k === 'transform' && tag === 'div') transforms++; t[k] = v; return true; } }); return el; };
const doc = { body: mk('body'), createElement: mk }; const tags = createTeamTags({ doc }), root = doc.body.children[0], pool = root.children.filter(c => c.className === 'tg'), xid = root.children.find(c => c.id === 'gd-xid');
ok(pool.length === MAX && MAX <= 4, `a fixed pool of ${pool.length} tags`);
const madeBefore = made;
// A team mate straight ahead 60 units, another behind, one far off to the right.
const C2 = new THREE.PerspectiveCamera(74, W / H, .1, 4000); C2.position.set(0, 9.7, 0); C2.lookAt(0, 9.7 - 4.8, -60); C2.updateMatrixWorld(true);   // (looking at the first one's chest)
const mates = [{ name: 'Ann', color: '#f8f62d', hp: 87, x: 0, y: 0, z: -60, crouch: false }, { name: 'Bo', color: '#c03699', hp: 40, x: 0, y: 0, z: 60, crouch: false }, { name: 'Cy', color: '#1da284', hp: 100, x: 30, y: 0, z: -300, crouch: true }];
tags.update(C2, mates, 3);
ok(!pool[0].hidden && pool[1].hidden && !pool[2].hidden && pool[3].hidden, 'ahead: drawn · behind: hidden · unused: hidden · ' + pool.map(t => t.hidden));
ok(tags.shown === 2, 'two shown');
const a = +pool[0]._style.opacity, c = +pool[2]._style.opacity; ok(a > c && c >= .45, `nearer is brighter (${a} > ${c})`);
{ const sc = t => +/scale\(([\d.]+)\)/.exec(t._style.transform)[1]; ok(sc(pool[0]) > sc(pool[2]) && sc(pool[0]) >= .95 && sc(pool[2]) >= .7, `farther is smaller (${sc(pool[0])} > ${sc(pool[2])})`); }
ok(tags.aimed === 'Ann' && !xid.hidden && /87 HP/.test(xid.children[1].textContent) && xid.children[0].textContent === 'Ann', 'crosshair on Ann: "Ann · 87 HP" · ' + tags.aimed + ' ' + xid.textContent);
const t1 = transforms; tags.update(C2, mates, 3); ok(transforms === t1, 'nothing moved: no transform written');
mates[0].x += .01; tags.update(C2, mates, 3); ok(transforms === t1, 'a sub-half-pixel move: no transform written');
mates[0].x += 3; tags.update(C2, mates, 3); ok(transforms > t1, 'a real move: written');
mates[0].x = 25; tags.update(C2, mates, 3); ok(tags.aimed === null && xid.hidden, 'crosshair off him: the id hides');
tags.update(C2, mates, 1); ok(pool[2].hidden && !pool[0].hidden, 'a mate gone from the list (dead): his tag hides');
tags.hide(); ok(pool.every(t => t.hidden) && xid.hidden && tags.shown === 0, 'hide(): all hidden');
for (let i = 0; i < 50; i++) tags.update(C2, mates, 3); ok(made === madeBefore, 'no element made after creation');

// ── arena-ui.js feeds it only living team mates ─────────────────────────────────────────────────────────────────────
const src = readFileSync(new URL('../dist/arena-ui.js', import.meta.url), 'utf8'), fn = src.slice(src.indexOf('function teamTags()'), src.indexOf('tags.update(cam, tagRec, n);'));
ok(/mine !== 't' && mine !== 'ct'/.test(fn) && /tags\?\.hide\(\)/.test(fn), 'arena-ui: no tags off a side (spectator, Deathmatch)');
ok(/down\?\.\[meK\]/.test(fn) && /watchedNow\(\)/.test(fn), 'arena-ui: none while you are dead or watching someone');
ok(/d\.teams\[k\] !== mine/.test(fn) && /down\?\.\[k\]/.test(fn) && /k === meK/.test(fn), 'arena-ui: only your side, only the living, never you');

if (fails) { console.error(`FAIL: gd-team-tags · ${fails} of ${n}`); process.exit(1); }
console.log(`PASS gd-team-tags · ${n} checks`);
