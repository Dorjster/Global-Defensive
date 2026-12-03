// b11 graphics PERF — dist/gd-render-sort.js: a GD match's opaque draws ordered by program (then material, then distance),
// and the map's live point-light arrays (gd-exposure.js BAKED_LIGHTS_U) sent once per program per frame instead of on every
// material change; both only while a match is drawn (graphics.js wires them), three.js's own behaviour otherwise.
//   node tests/gd-render-sort.mjs
import { readFileSync } from 'node:fs';
import { opaqueOrder, createGdDrawOrder } from '../dist/gd-render-sort.js';
let pass = 0, fail = 0; const ok = (name, c, info = '') => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + name + (info !== '' ? ' · ' + info : '')); };

// ── the order (pure) ──
const mat = (id, prog) => ({ id, prog }), pid = m => m.prog;
const it = (id, m, z, o = {}) => ({ id, material: m, z, groupOrder: 0, renderOrder: 0, ...o });
const A1 = mat(1, 7), B2 = mat(2, 3), A3 = mat(3, 7), B4 = mat(4, 3), C5 = mat(5, 9);
const list = [it(1, A1, 5), it(2, B2, 9), it(3, A3, 1), it(4, B4, 2), it(5, C5, 0), it(6, A1, 2), it(7, B2, 3, { renderOrder: -1 }), it(8, C5, 4, { groupOrder: 1 })];
const sorted = [...list].sort(opaqueOrder(pid)).map(x => x.id);
ok('group order first, then render order (three.js keeps them first too)', sorted[0] === 7 && sorted[sorted.length - 1] === 8, sorted.join(','));
ok('then by program: every draw of a program together', JSON.stringify(sorted) === JSON.stringify([7, 2, 4, 6, 1, 3, 5, 8]), sorted.join(','));
ok('within a material, near to far (three.js\'s own step after the material)', sorted.indexOf(6) < sorted.indexOf(1));
{ let sw = 0, last = null; for (const id of sorted) { const p = list.find(x => x.id === id).material.prog; if (p !== last) sw++; last = p; }
  let sw0 = 0; last = null; const three = [...list].sort((a, b) => a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || a.material.id - b.material.id || a.z - b.z || a.id - b.id); for (const x of three) { if (x.material.prog !== last) sw0++; last = x.material.prog; }
  ok('fewer program switches than three.js\'s material-id order', sw < sw0, sw + ' vs ' + sw0); }
{ const solid = mat(10, 9), fence = Object.assign(mat(11, 1), { alphaTest: .5 }); const L2 = [it(1, fence, 1), it(2, solid, 50)].sort(opaqueOrder(pid)).map(x => x.id);
  ok('cut-outs (alpha tested) after the solid ones, whatever their program or distance', L2.join() === '2,1', L2.join()); }
ok('stable for equal keys (id last)', [it(2, A1, 1), it(1, A1, 1)].sort(opaqueOrder(pid))[0].id === 1);

// ── the object: a fake renderer (properties, context, setOpaqueSort) ──
function fakeRenderer() {
  const props = new WeakMap(), used = []; let sortFn = 'unset';
  const gl = { useProgram(p) { used.push(p); } };
  return { used, get sortFn() { return sortFn; }, properties: { get(m) { if (!props.has(m)) props.set(m, {}); return props.get(m); } }, getContext: () => gl, setOpaqueSort(f) { sortFn = f; } };
}
const r = fakeRenderer(), P = { needsUpdate: undefined, value: new Float32Array(24) }, C = { value: new Float32Array(18) };
const order = createGdDrawOrder(r, [P, C]);
ok('off by default: three.js\'s own order untouched until a match', r.sortFn === 'unset' && !order.on);
order.set(true); ok('on: the program order given to three.js', typeof r.sortFn === 'function' && order.on);
// programs per material, read once a frame
const m1 = { id: 1 }, m2 = { id: 2 }; r.properties.get(m1).currentProgram = { id: 40 }; r.properties.get(m2).currentProgram = { id: 12 };
ok('the material\'s program id read from three.js', order.pid(m1) === 40 && order.pid(m2) === 12);
r.properties.get(m1).currentProgram = { id: 5 }; ok('cached for the frame (one lookup a material a frame)', order.pid(m1) === 40);
order.frame(); ok('read afresh the next frame', order.pid(m1) === 5);
ok('a material with no program yet sorts first (0)', order.pid({ id: 9 }) === 0);
// the arrays: once per program per frame
const gl = r.getContext(), p1 = {}, p2 = {}, up = () => [P.needsUpdate, C.needsUpdate];
gl.useProgram(p1); const a = up(), b = up();
ok('first material of a program this frame: sent', a[0] === true && a[1] === true);
ok('the next materials of that program: not sent again (the program keeps the values)', b[0] === false && b[1] === false);
gl.useProgram(p2); ok('another program: sent once', JSON.stringify(up()) === '[true,true]' && JSON.stringify(up()) === '[false,false]');
gl.useProgram(p1); ok('back to the first program the same frame: still has them', JSON.stringify(up()) === '[false,false]');
order.frame(); ok('a new frame (the values may have moved): sent again, once', JSON.stringify(up()) === '[true,true]' && JSON.stringify(up()) === '[false,false]');
ok('the context\'s useProgram still reaches GL', r.used.includes(p1) && r.used.includes(p2));
order.set(false); ok('off: three.js\'s own order back', r.sortFn === null);
ok('off: the arrays sent on every material change, as three.js does', JSON.stringify(up()) === '[true,true]' && JSON.stringify(up()) === '[true,true]');
P.needsUpdate = false; ok('off: a needsUpdate set false by code is honoured', P.needsUpdate === false); P.needsUpdate = true;
order.set(true); gl.useProgram(p2); order.frame(); ok('on again: once per program per frame', JSON.stringify(up()) === '[true,true]' && JSON.stringify(up()) === '[false,false]');

// ── wiring (graphics.js) ──
const G = readFileSync(new URL('../dist/graphics.js', import.meta.url), 'utf8');
ok('graphics.js builds it with the map lights\' two arrays', /createGdDrawOrder\(renderer, \[BAKED_LIGHTS_U\.uBPLp, BAKED_LIGHTS_U\.uBPLc\]\)/.test(G));
ok('graphics.js turns it on only while a GD match is drawn (gdLast)', /gdLast = scene\.userData\.gdPreset \?\? null; gdOrder\.set\(!!gdLast\);/.test(G));
ok('graphics.js moves its frame on before the map lights are written', /if \(gdLast\) gdOrder\.frame\(\); updatePool\(performance\.now\(\)\); if \(gdLast && scene\.userData\.baked\) gdLights\(\);/.test(G));
const S = readFileSync(new URL('../dist/gd-render-sort.js', import.meta.url), 'utf8');
ok('transparent draws keep three.js\'s back-to-front order (only setOpaqueSort is used)', !/setTransparentSort/.test(S));
// ── Medium's pixel budget (b11 PERF; 1.9.5 sizing: 1.6 M through gd-preset.js mediumSizing — tests/gd-medium-sizing.mjs); High keeps 2.8 M ──
{ const { MEDIUM_PIXEL_BUDGET, mediumSizing } = await import('../dist/gd-preset.js'); const A = readFileSync(new URL('../dist/app.js', import.meta.url), 'utf8');
  ok('gd-preset.js: Medium\'s budget is 1.6 M pixels', MEDIUM_PIXEL_BUDGET === 1.6e6);
  ok('app.js: GD Medium\'s ceiling is mediumSizing\'s; Ultra 4 M, everything else (High, other modes) 2.8 M as before', /if\(gdRowNow&&gdG==='Medium'\)return mediumNow\(p\)\.ceil;/.test(A) && /budget=gdG==='Ultra'\?4e6:gdRowNow&&gdG==='Medium'\?MEDIUM_PIXEL_BUDGET\/\*[^*]*\*\/:2\.8e6;/.test(A));
  const M = mediumSizing({ cssW: 1470, cssH: 956, dpr: 2 });
  ok('the reference MacBook Air (1470×956 @ 2): ratio 1.067 (1568×1020), never under 1470×956', Math.abs(M.ceil - 1.067) < .001 && M.ceilW === 1568 && M.floorW === 1470);
  ok('a 1920×1080 screen at 1×: unchanged (ratio 1)', mediumSizing({ cssW: 1920, cssH: 1080, dpr: 1 }).ceil === 1); }
// ── review (b11 graphics perf): what the once-per-program skip relies on ──
{ const R = readFileSync(new URL('../dist/cs2-render.js', import.meta.url), 'utf8'), Ap = readFileSync(new URL('../dist/app.js', import.meta.url), 'utf8');
  // the skip is keyed on the shared uniform objects: a map material holding a copy would get no skip (fine) — but a copy
  // made with UniformsUtils.clone would also copy the arrays and never see the live lights, so every map shader must
  // point at gd-exposure.js's own two objects
  ok('review: the map shaders use gd-exposure.js\'s shared light arrays (no copies)', /uBPLp: BAKED_LIGHTS_U\.uBPLp, uBPLc: BAKED_LIGHTS_U\.uBPLc/.test(R) && !/uBPL[pc]: \{/.test(R));
  // the program in use is read from the one game context's useProgram: a second WebGL renderer drawing map materials
  // would read the other context's program
  ok('review: one WebGL renderer in the game (the program in use is the game context\'s)', (Ap.match(/new THREE\.WebGLRenderer\(/g) || []).length === 1);
  // a program made mid-frame (a new variant, a context restored) is another object: it gets the values once
  const r2 = fakeRenderer(), P2 = { value: new Float32Array(24) }, o2 = createGdDrawOrder(r2, [P2]); o2.set(true); o2.frame();
  const g2 = r2.getContext(), q1 = {}; g2.useProgram(q1); P2.needsUpdate; const q2 = {}; g2.useProgram(q2);
  ok('review: a program linked mid-frame gets the arrays once', P2.needsUpdate === true && P2.needsUpdate === false);
  // three.js reads needsUpdate before any useProgram (cur null): sent (never skipped blind)
  const r3 = fakeRenderer(), P3 = { value: new Float32Array(24) }, o3 = createGdDrawOrder(r3, [P3]); o3.set(true);
  ok('review: no program known yet: sent', P3.needsUpdate === true && P3.needsUpdate === true); }
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
