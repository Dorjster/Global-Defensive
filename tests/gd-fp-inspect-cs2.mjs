// b6 INSPECT: every draw and inspect exactly as CS2 (gd-plans/b5/inspect/fix-spec.md §5.1, N1–N20) — the user's report:
// "the Deagle spinning inspect: pressing R and F repeatedly should not finish the spinning, as in CS2; draws are
// multiple (Butterfly); make all draw and inspect exact as CS2".
//  fp-view.js buildAuthored on synthetic sets that mirror CS2's (the Deagle: lookat01 5.667 s loop 2.933–4.267, lookat02
//  — the spin — 8.5 s loop 2.767–3.667, 2 : 1; its draw's block .067–.5 and USE_DRAW 0–.667), on a fake clock, at 60 Hz
//  and at 11 Hz with lab.js's 0.05 s clamp; weapons.js with them (R, F, held R, reloads, knives / grenades / C4); the
//  importer's pure parts (export_missing.py: useFix, the Transition Fix versions, a Deploying state's block, the CZ75's
//  pinned draw); and the user's installed sets when this computer has them (skipped otherwise).
// (1.9.3 INSPECT) Re-press as CS2's viewmodel_inspects graph: every F key-down during an inspect is its ForceRestart — back
// to the start with a fresh weighted roll, the item's restart crossfade (0.30 s InOutQuad; Butterfly / Talon 0.20 s, not
// forcible inside it) — F held is the loop gate; F in the last 0.15 s of a reload is buffered (INSPECT_BUFFER). b6's
// latch reading ('loop': a tap bought one more loop) is gone from play; the checks below were turned round with it.
//   node tests/gd-fp-inspect-cs2.mjs
import assert from 'node:assert/strict'; import { readFileSync, writeFileSync, existsSync, mkdtempSync } from 'node:fs'; import { execFileSync } from 'node:child_process'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..') + '/';
let n = 0, skipped = 0; const ok = (name, c, d = '') => { n++; assert(c, name + (d !== '' ? ' · ' + String(d).slice(0, 400) : '')); console.log('PASS ' + name + (d !== '' ? ' · ' + String(d).slice(0, 160) : '')); };
const J = x => JSON.stringify(x);
let T = 1000; globalThis.performance = { now: () => T, mark() {}, measure() {}, getEntriesByName: () => [] };
globalThis.self ??= globalThis; globalThis.createImageBitmap ??= async () => ({ width: 1, height: 1, close() {} });
globalThis.document ??= { createElementNS: () => ({ addEventListener() {}, removeEventListener() {}, style: {} }), createElement: () => ({ getContext: () => new Proxy({}, { get: () => () => {} }) }), getElementById: () => null };
{ const w = console.warn; console.warn = (...a) => { if (!/PropertyBinding|fetch failed/.test(String(a[0]) + String(a[2] ?? ''))) w(...a); }; const l = console.log; console.log = (...a) => { if (!/^model .* fetch failed/.test(String(a.join(' ')))) l(...a); }; }
const THREE = await import('../dist/three.module.js'), F = await import('../dist/fp-view.js');
// Math.random: counted (a re-roll shows as a call) and pinnable (the next values queued).
const RND = Math.random, Q = []; let rolls = 0; Math.random = () => { rolls++; return Q.length ? Q.shift() : RND(); };
const pin = (...r) => { Q.length = 0; Q.push(...r); };
// (N14) an action reset() while it is still mixed in with weight — the old pops
let badResets = 0; { const R0 = THREE.AnimationAction.prototype.reset; THREE.AnimationAction.prototype.reset = function () { if (this.isScheduled() && this.getEffectiveWeight() > .01) badResets++; return R0.call(this); }; }
const D = { idle: 1, draw: 1, draw2: 1.2, fire: .5, reload: 2.2, inspect: 5.667, inspect2: 8.5, inspect3: 4.2, inspectdraw: 5.667, inspectfix: 5.667, light: .6 };
const gltf = (names, dur = D) => { const sc = new THREE.Group(), b = new THREE.Bone(); b.name = 'hand_R'; sc.add(b); return { scene: sc, animations: names.map(nm => new THREE.AnimationClip(nm, dur[nm], [new THREE.VectorKeyframeTrack('hand_R.position', [0, dur[nm]], [0, 0, 0, 0, 0, 1])])) }; };
const DEAGLE = { variants: { inspect: [2, 1], t: { inspect: { loop: [2.933, 4.267] }, inspect2: { loop: [2.767, 3.667] }, draw: { block: [[.067, .5]], useDraw: [0, .667] }, fire: { block: [[0, .333]] } } } };
const BUTTERFLY = { variants: { draw: [1, 1], inspect: [2, 1, 1], t: { inspect: { block: [[.3, .667]], loop: [1.033, 2.7] }, inspect2: { block: [[0, .567], [.333, .7], [.667, 1]], loop: [1.433, 3.1] }, inspect3: { block: [[0, .4], [.5, .833], [.9, 1.167]], loop: [1.767, 3.433] } } } };
const mk = (id, names, meta, dur = D) => F.buildAuthored(gltf(names, dur), null, id, null, null, meta);
const step = (s, sec, fps = 60, clamp = Infinity, each = null) => { for (let left = sec; left > 1e-9; left -= 1 / fps) { const w = Math.min(left, 1 / fps); T += w * 1000; s.update(Math.min(w, clamp)); each?.(s); } };
const wOf = (s, name) => { let w = 0; for (const a of s.liveActions) if (a.getClip().name === name) w = Math.max(w, a.getEffectiveWeight()); return w; };   // (the newest of a clip's pooled actions is the one fading in)
const tOf = (s, name) => { let t = -1; for (const a of s.liveActions) if (a.getClip().name === name) t = Math.max(t, a.time); return t; };   // (a clip's time — on screen or fading out)
const sumW = s => { let w = 0; for (const a of s.liveActions) w += a.getEffectiveWeight(); return w; };
const SPIN = ['idle', 'draw', 'fire', 'reload', 'inspect', 'inspect2'];

// ── fp-view.js ──
// N1 (1.9.3): the Deagle, F tapped at 4 Hz from 1 s to 11 s, the rolls pinned to alternate (lookat02, lookat01, …): every
// tap a ForceRestart — one roll per tap, the clip back near its start, the variant changing with the roll; the weights
// of what is mixed in sum to 1 every frame (an eased crossfade from the pose on screen, never a snap); taps stop: the last
// rolled clip plays out to WPN_ACTION_COMPLETE, then idle.
{ const s = mk('deagle', SPIN, DEAGLE); s.hold('deagle', { draw: false }); s.update(0); step(s, 1);
  pin(.9); const ms = s.inspect('F'); const r0 = rolls, rs0 = s.inspectRestarts; let worst = 0, maxT = 0, deep = 0; const seen = new Set();
  for (let k = 1; k <= 40; k++) { step(s, .25, 60, Infinity, q => { worst = Math.max(worst, Math.abs(sumW(q) - 1)); if (q.clipTime > .3) deep++; }); pin(k % 2 ? .1 : .9); const r = s.inspect('F'); if (r > 0) seen.add(s.inspectClip); }
  ok('N1 Deagle, F taps at 4 Hz for 10 s: 40 restarts, a roll on every tap, never deeper than 0.3 s into a clip, lookat01 and lookat02 both played, weights sum to 1', ms > 0 && s.inspectRestarts === rs0 + 40 && rolls >= r0 + 40 && deep === 0 && seen.size === 2 && worst < 1e-6, `restarts ${s.inspectRestarts - rs0} rolls ${rolls - r0} deep ${deep} ${[...seen]} err ${worst}`);
  const last = s.inspectClip, end = last === 'inspect2' ? 8.4 : 5.567; let idleAt = -1; for (let i = 0; i < 60 * 12 && idleAt < 0; i++) { step(s, 1 / 60); maxT = Math.max(maxT, tOf(s, last)); if (!s.clipNow.startsWith('inspect')) idleAt = i; }
  ok('N1 …taps stop: the last roll plays to its WPN_ACTION_COMPLETE, then idle', maxT >= end - .01 && s.clipNow === 'idle', `${last} ${maxT}`); }
// N6 (1.9.3): a tap during the outro (5.0 s) restarts from the start (the ForceRestart), not a jump back to the loop mark
{ const s = mk('deagle', SPIN, DEAGLE); s.hold('deagle', { draw: false }); s.update(0); pin(.9); s.inspect('F'); step(s, 5.0); const t0 = s.clipTime; pin(.9); const r = s.inspect('F'); step(s, 1 / 60);
  ok('N6 a tap during the spin\'s outro (5.0 s): a restart from 0 s with the 0.3 s blend, no loop counted', t0 > 3.667 && r > 0 && s.clipNow === 'inspect2' && s.clipTime < .05 && s.inspectLoops === 0 && s.blending, s.clipTime); }
// N7: F held: round and round; let go: the outro, then idle
{ const s = mk('deagle', SPIN, DEAGLE); s.hold('deagle', { draw: false }); s.update(0); s.inspectHold(true); pin(.9); s.inspect('F'); step(s, 3.667 + 6);
  const L = s.inspectLoops; s.inspectHold(false); let maxT = 0; step(s, 6, 60, Infinity, q => { maxT = Math.max(maxT, tOf(q, 'inspect2')); });
  ok('N7 F held on lookat02: ≥ 5 loops in 6 s; let go: the outro to 8.4 s, then idle', L >= 5 && maxT >= 8.39 && s.clipNow === 'idle' && s.inspectLoops === L, `${L} ${maxT}`); }
// the audit's in-game trace (b15 inspect audit: 8 taps 0.4 s apart ran clip time 0 → 3.15 s with no restart): now each
// tap goes back to the start — clip time never past 0.45 s, 8 restarts, the loop never reached
{ const s = mk('deagle', SPIN, DEAGLE); s.hold('deagle', { draw: false }); s.update(0); pin(.1); s.inspect('F'); let maxT = 0; const rs0 = s.inspectRestarts;
  for (let k = 0; k < 8; k++) { step(s, .4, 60, Infinity, q => { maxT = Math.max(maxT, q.clipTime); }); pin(.1); s.inspect('F'); }
  ok('8 F taps 0.4 s apart (the audit\'s trace): 8 restarts, clip time never past 0.45 s, no loop', s.inspectRestarts === rs0 + 8 && maxT < .45 && s.inspectLoops === 0, `${s.inspectRestarts - rs0} ${maxT}`); }
// N8: INSPECT_REPRESS 'restart' (CS2's ForceRestart, 1.9.3's default): a new roll from 0 with the 0.3 s InOutQuad; the
// Butterfly's restart cannot be forced (a second press inside its 0.2 s blend is dropped)
{ const s = mk('deagle', SPIN, DEAGLE); s.hold('deagle', { draw: false }); s.update(0); pin(.9); s.inspect('F'); step(s, 1.2);
  const r0 = rolls; pin(.1); const r = s.inspect('F'); step(s, .15); const w = wOf(s, 'inspect');
  ok('N8 \'restart\': a re-press re-rolls (lookat01 now) from 0 s with the gun\'s ForceRestart blend (0.3 s InOutQuad: half way at 0.15 s)', r > 0 && rolls === r0 + 1 && s.clipNow === 'inspect' && s.clipTime < .2 && Math.abs(w - .5) < .03, w);
  const b = mk('butterfly', ['idle', 'draw', 'draw2', 'inspect', 'inspect2', 'inspect3'], BUTTERFLY, { ...D, inspect: 4.4, inspect2: 4.4, inspect3: 4.2 }); b.hold('butterfly', { draw: false }); b.update(0); pin(.1); b.inspect('F'); step(b, 1.2);
  pin(.1); const b1 = b.inspect('F'); step(b, .1); const b2 = b.inspect('F'); step(b, .15); pin(.1); const b3 = b.inspect('F');
  ok('N8 …the Butterfly\'s restart is not forcible: a press during its 0.2 s blend is dropped, after it accepted', b1 > 0 && b2 === 0 && b3 > 0, `${b1} ${b2} ${b3}`);
  // N14: no pops — 8 Hz restarts: the weights always sum to 1, and no action is reset while it is still mixed in
  badResets = 0; let worst = 0; const s2 = mk('deagle', SPIN, DEAGLE); s2.hold('deagle', { draw: false }); s2.update(0); s2.inspect('F'); step(s2, 1);
  for (let k = 0; k < 48; k++) { s2.inspect('F'); worst = Math.max(worst, Math.abs(sumW(s2) - 1)); step(s2, .125, 60, Infinity, q => { worst = Math.max(worst, Math.abs(sumW(q) - 1)); }); }
  ok('N14 \'restart\' at 8 Hz: the weights of the actions mixed in sum to 1 ± 1e-6 every frame; no action reset() while its weight > 0.01 (the old 16° pops)', worst < 1e-6 && badResets === 0 && s2.liveActions.size <= 17, `sum err ${worst} resets ${badResets} live ${s2.liveActions.size}`);
  // the Talon's restart: not forcible either; the Karambit's restart lands in its own WPN_BLOCK_INSPECT (0–0.567 s), so a
  // second press 0.1 s after it is ignored there — and accepted once the window is over
  const tl = mk('talon', ['idle', 'draw', 'inspect', 'inspect2'], { variants: { inspect: [1, 1], t: { inspect: { loop: [1.767, 3.4] } } } }, { ...D, inspect: 4.87, inspect2: 2.7 }); tl.hold('talon', { draw: false }); tl.update(0); pin(.1); tl.inspect('F'); step(tl, 1);
  pin(.1); const t1 = tl.inspect('F'); step(tl, .1); const t2 = tl.inspect('F'); step(tl, .15); pin(.1); const t3 = tl.inspect('F');
  const kb = mk('karambit', ['idle', 'draw', 'inspect'], { variants: { inspect: [1], t: { inspect: { block: [[0, .567]], loop: [1.767, 3.433] } } } }, { ...D, inspect: 4.87 }); kb.hold('karambit', { draw: false }); kb.update(0); kb.inspect('F'); step(kb, 1);
  const k1 = kb.inspect('F'); step(kb, .1); const k2 = kb.inspect('F'); step(kb, .5); const k3 = kb.inspect('F');
  ok('N8 …the Talon\'s restart not forcible (0.2 s); the Karambit\'s (forced, 0.2 s) restart starts inside its block window: a press there ignored, after 0.567 s a restart', t1 > 0 && t2 === 0 && t3 > 0 && k1 > 0 && k2 === 0 && k3 > 0 && F.INSPECT_PROFILES.karambit.reForce && F.INSPECT_PROFILES.karambit.re[0] === .2, `${t1} ${t2} ${t3} · ${k1} ${k2} ${k3}`); }
// N9: block windows (a Butterfly-like set): inside → ignored, nothing pending; outside → a restart with a new roll
{ const b = mk('butterfly', ['idle', 'draw', 'draw2', 'inspect', 'inspect2', 'inspect3'], BUTTERFLY, { ...D, inspect: 4.4, inspect2: 4.4, inspect3: 4.2 }); b.hold('butterfly', { draw: false }); b.update(0);
  pin(.6); b.inspect('F'); step(b, .5); const r1 = b.inspect('F'), c1 = b.clipTime; step(b, .7); pin(.9); const r2 = b.inspect('F');
  ok('N9 Butterfly lookat02: a press at 0.5 s (a WPN_BLOCK_INSPECT) → 0, nothing pending, the clip plays on; at 1.2 s → a restart, re-rolled (lookat03)', r1 === 0 && c1 > .45 && !b.inspectPending && r2 > 0 && b.clipNow === 'inspect3' && b.clipTime < .05, `${r1} ${r2} ${b.clipNow}`);
  // S1 (1.9.3): F at 2.5 Hz on the Butterfly's lookat01 (block 0.3–0.667 s): a tap 0.4 s after a restart lands in the
  // block and is ignored, the next (0.8 s) restarts — the flourish is never cut in its block, never runs past ~0.85 s
  b.hold('butterfly', { draw: false }); b.update(0); pin(.1); b.inspect('F'); let maxT = 0, acc = 0, ign = 0;
  for (let k = 0; k < 20; k++) { step(b, .4, 60, Infinity, q => { maxT = Math.max(maxT, q.clipTime); }); pin(.1); const r = b.inspect('F'); if (r > 0) acc++; else ign++; }
  ok('S1 Butterfly F every 0.4 s for 8 s: every other tap in lookat01\'s block window ignored, the others restart it; never past 0.85 s', acc === 10 && ign === 10 && maxT < .85 && b.inspectLoops === 0, `${acc} ${ign} ${maxT}`); }
// N10: pending — a press inside the draw's block (0.067–0.5) waits and fires at 0.5 (USE_DRAW: the 0.2 s Linear blend);
// a shot meanwhile cancels it
{ const s = mk('deagle', SPIN, DEAGLE); s.hold('deagle', { draw: true, drawClip: 'draw' }); s.update(0); step(s, .2); const r = s.inspect('F'), p = s.inspectPending; let at = -1;
  pin(.1); step(s, .4, 60, Infinity, q => { if (at < 0 && q.clipNow === 'inspect') at = q.clock; }); const w = wOf(s, 'inspect');
  ok('N10 F at draw 0.2 s: held (pending), fired at 0.5 s inside USE_DRAW (the 0.2 s Linear: weight ≈ 0.5 at 0.6 s)', r === 0 && p && at > .49 && at < .52 && Math.abs(w - (s.clock - at + 1 / 60) / .2) < .1, `${at} ${w}`);
  s.hold('deagle', { draw: true, drawClip: 'draw' }); s.update(0); step(s, .2); s.inspect('F'); s.fire(); step(s, .5);
  ok('N10 …a shot before 0.5 s cancels the pending press', !s.inspectPending && !s.clipNow.startsWith('inspect'), s.clipNow); }
// N11: draw routing and blends, by the draw's own clip time
{ const s = mk('deagle', SPIN, DEAGLE); s.hold('deagle', { draw: true, drawClip: 'draw' }); s.update(0); step(s, .8); pin(.1); s.inspect('F'); step(s, .325); const w = wOf(s, 'inspect');
  ok('N11 Deagle draw at 0.8 s (past USE_DRAW): the plain inspect with the guns\' 0.65 s Linear out of the draw (half at 0.325 s)', s.clipNow === 'inspect' && Math.abs(w - .5) < .04, w);
  const tl = mk('talon', ['idle', 'draw', 'inspect', 'inspect2'], { variants: { inspect: [1, 1], t: { draw: { block: [[.2, .5]], useDraw: [0, .533] }, inspect: { loop: [1.767, 3.4] } } } }, { ...D, inspect: 4, inspect2: 3 });
  tl.hold('talon', { draw: true, drawClip: 'draw' }); tl.update(0); step(tl, .1); pin(.1); tl.inspect('F');
  ok('N11 Talon draw at 0.1 s (USE_DRAW): its inspect from 0.1 s in (drawInT), the 0.1 s blend', tl.clipNow === 'inspect' && Math.abs(tl.inspectFrom - .1) < 1e-9 && (step(tl, .05), Math.abs(wOf(tl, 'inspect') - .5) < .1), tl.inspectFrom);
  const kb = mk('karambit', ['idle', 'draw', 'inspect'], { variants: { inspect: [1], t: { draw: { useDraw: [0, .267] }, inspect: { block: [[0, .567]], loop: [1.767, 3.433] } } } }, { ...D, inspect: 4.5 });
  kb.hold('karambit', { draw: true, drawClip: 'draw' }); kb.update(0); step(kb, .1); kb.inspect('F');
  ok('N11 Karambit draw at 0.1 s: time-matched — its inspect from the draw\'s time + 0.18 s', kb.clipNow === 'inspect' && Math.abs(kb.inspectFrom - (.1 + .18)) < .02, kb.inspectFrom);
  const AKM = { variants: { inspect: [5, 1], t: { draw: { useDraw: [0, .167], useFix: [.167, .667] }, inspect: { loop: [.933, 2.167] }, inspect2: { loop: [1.133, 4.933] }, inspectfix: { loop: [.933, 2.167] }, inspectfix2: { loop: [1.133, 4.933] } } } };
  const akN = ['idle', 'draw', 'fire', 'inspect', 'inspect2', 'inspectdraw', 'inspectdraw2', 'inspectfix', 'inspectfix2'], akD = { ...D, inspect: 4, inspect2: 6, inspectdraw: 4, inspectdraw2: 6, inspectfix: 4, inspectfix2: 6 };
  const ak = mk('ak', akN, AKM, akD), at = [];
  for (const [t, r] of [[.05, .1], [.3, .1], [.3, .95], [.8, .1]]) { ak.hold('ak', { draw: true, drawClip: 'draw' }); ak.update(0); step(ak, t); pin(r); ak.inspect('F'); at.push(ak.inspectClip); }
  ok('N11 AK: draw 0.05 s → inspectdraw; 0.3 s (USE_FIXUP) → inspectfix / inspectfix2 by the same roll; 0.8 s → the plain inspect', J(at) === J(['inspectdraw', 'inspectfix', 'inspectfix2', 'inspect']), J(at)); }
// N12: the Butterfly's deploy block (its Deploying state's TimeElapsed ≤ 0.24 s) on a set whose manifest lacks it
{ const b = mk('butterfly', ['idle', 'draw', 'draw2', 'inspect', 'inspect2', 'inspect3'], BUTTERFLY, { ...D, inspect: 4.4, inspect2: 4.4, inspect3: 4.2 });
  b.hold('butterfly', { draw: true, drawClip: 'draw2' }); b.update(0); step(b, .1); const r = b.inspect('F'), p = b.inspectPending; let at = -1; pin(.1); step(b, .2, 60, Infinity, q => { if (at < 0 && q.clipNow.startsWith('inspect')) at = q.clock; });
  ok('N12 Butterfly deploy (draw2), F at 0.06–0.1 s: pending (STATE_BLOCK 0–0.24 s), then the inspect at 0.24 s', r === 0 && p && at > .23 && at < .27 && F.STATE_BLOCK.butterfly.draw[0][1] === .24, at); }
// N13: no wall-clock cut — 11 fps with lab.js's 0.05 s clamp: lookat02 to 8.4 s, the draw to its end
for (const [lbl, clamp] of [['clamped 0.05 s (no 4.3c)', .05], ['real dt (lab.js 4.3c: up to 0.25 s)', .25]]) {
  const s = mk('deagle', SPIN, DEAGLE); s.hold('deagle', { draw: true, drawClip: 'draw' }); s.update(0); let dmax = 0; step(s, 2.5, 11, clamp, q => { dmax = Math.max(dmax, tOf(q, 'draw')); });
  pin(.9); s.inspect('F'); let imax = 0; const T0 = T; let wall = 0; step(s, 30, 11, clamp, q => { if (q.clipNow === 'inspect2') wall = T - T0; imax = Math.max(imax, tOf(q, 'inspect2')); });
  ok(`N13 11 fps, ${lbl}: the draw plays to ≥ 0.99 s and lookat02 to ≥ 8.39 s of clip time before idle — never cut by the wall clock`, dmax >= .99 && imax >= 8.39 && s.clipNow === 'idle', `draw ${dmax.toFixed(3)} inspect2 ${imax.toFixed(3)} wall ${(wall / 1000).toFixed(2)} s`);
  if (clamp > .05) ok('N13 …with the view model\'s own dt, lookat02 takes its real 8.5 s (± 0.5 s) at 11 fps', Math.abs(wall / 1000 - 8.4) < .5, wall); }
// N15 / N16: the eases — the gun's enter (0.3 s InOutQuad), the exits (gun 0.3 s InOutQuad, grenade 0.2 s Linear) from
// WPN_ACTION_COMPLETE (0.1 s before the end)
{ const s = mk('deagle', SPIN, DEAGLE); s.hold('deagle', { draw: false }); s.update(0); pin(.1); s.inspect('F'); step(s, .075); const w1 = wOf(s, 'inspect'); step(s, .075); const w2 = wOf(s, 'inspect');
  ok('N15 gun enter, InOutQuad 0.3 s: 0.125 at 0.075 s, 0.5 at 0.15 s', Math.abs(w1 - .125) < .02 && Math.abs(w2 - .5) < .02, `${w1} ${w2}`);
  let tEnd = -1; step(s, 6, 60, Infinity, q => { if (tEnd < 0 && q.clipNow === 'idle') tEnd = [...q.liveActions].find(a => a.getClip().name === 'inspect')?.time ?? -1; });
  s.hold('deagle', { draw: false }); s.update(0); pin(.1); s.inspect('F'); let wi = -1, k = 0; step(s, 6, 60, Infinity, q => { if (q.clipNow === 'idle' && k++ === 9) wi = wOf(q, 'idle'); });
  const g = mk('he', ['idle', 'draw', 'inspect', 'inspect2'], { variants: { inspect: [2, 1], t: { inspect: { loop: [2.9, 4.7] } } } }, { ...D, inspect: 5 }); g.hold('he', { draw: false }); g.update(0); pin(.1); g.inspect('F'); let wg = -1, kg = 0; step(g, 6, 60, Infinity, q => { if (q.clipNow === 'idle' && kg++ === 6) wg = wOf(q, 'idle'); });
  ok('N16 the idle blend starts at clip time dur − 0.1 s; gun 0.3 s InOutQuad (≈ 0.5 at 0.15 s), grenade 0.2 s Linear (≈ 0.5 at 0.1 s)', Math.abs(tEnd - (5.667 - .1)) < .04 && Math.abs(wi - .5) < .08 && Math.abs(wg - .5) < .1, `${tEnd} ${wi} ${wg}`); }
// N17: the draws by weight over many deploys
{ pin(...Array.from({ length: 4000 }, (_, i) => (i * .6180339887498949 + .5) % 1));   // (an even spread, the same each run: 900 free rolls missed ± 5 % about 1 run in 300 — GitHub, 1.9.6)
  const b = mk('butterfly', ['idle', 'draw', 'draw2', 'inspect'], BUTTERFLY), sk = mk('skeleton', ['idle', 'draw', 'draw2', 'inspect'], { variants: { draw: [8, 1], inspect: [1] } });
  let bd = 0, sd = 0; for (let i = 0; i < 900; i++) { if (b.drawPick() === 'draw') bd++; if (sk.drawPick() === 'draw') sd++; }
  ok('N17 900 deploys: the Butterfly\'s draw / draw2 even (50 ± 5 %), a [8, 1] set 88.9 ± 3 %', Math.abs(bd / 900 - .5) < .05 && Math.abs(sd / 900 - 8 / 9) < .03, `${(bd / 9).toFixed(1)} % ${(sd / 9).toFixed(1)} %`); Q.length = 0; }
// N18: the profiles table
{ const want = { deagle: 'gun', ak: 'gun', zeus: 'gun', revolver: 'r8', cz75: 'cz', elite: 'cz', knife: 'knife', 'knife-t': 'knife', bayonet: 'knife', flip: 'knife', m9: 'knife', skeleton: 'knife', nomad: 'knife', stiletto: 'knife', butterfly: 'butterfly', talon: 'talon', karambit: 'karambit', he: 'nade', flash: 'nade', smoke: 'nade', molotov: 'nade', incendiary: 'nade', decoy: 'nade', c4: 'c4' };
  const bad = Object.entries(want).filter(([id, p]) => F.inspectProfile(id) !== p || F.inspectProfile('cs2_' + id) !== p);
  const P = F.INSPECT_PROFILES; ok('N18 every item\'s blend profile (cs2_ ids too) and its CS2 numbers', !bad.length && P.gun.drawOut[0] === .65 && P.talon.drawInT === .1 && P.karambit.drawInMatch === .18 && !P.butterfly.reForce && !P.talon.reForce && P.gun.enter[1] === 'ioq' && J(P.gun.re) === J([.3, 'ioq']) && J(P.butterfly.re) === J([.2, 'ioq']) && J(P.talon.re) === J([.2, 'ioq']) && F.INSPECT_REPRESS === 'restart' && F.INSPECT_PENDING === true && F.INSPECT_BUFFER === .15, J(bad)); }
// C4 (B12's logic): 2 : 1 : 1; (1.9.3) every tap a new roll — the taps cycle its three inspects
{ const c = mk('c4', ['idle', 'draw', 'inspect', 'inspect2', 'inspect3'], { variants: { inspect: [2, 1, 1], t: { inspect: { loop: [.5, 3.2] }, inspect2: { loop: [2.2, 3.033] }, inspect3: { loop: [1.5, 1.9] } } } }, { ...D, inspect: 4, inspect2: 4, inspect3: 3 });
  const seen = []; for (const r of [.1, .6, .9]) { c.hold('c4', { draw: false }); c.update(0); pin(r); c.inspect('F'); seen.push(c.inspectClip); }
  c.hold('c4', { draw: false }); c.update(0); pin(.9); c.inspect('F'); const tap = []; for (let k = 0; k < 6; k++) { step(c, .25); pin([.1, .6, .9][k % 3]); c.inspect('F'); tap.push(c.clipNow); }
  ok('C4: lookat01 : 02 : 03 by 2 : 1 : 1; taps re-roll — lookat01, 02, 03 in turn, each from its start', J(seen) === J(['inspect', 'inspect2', 'inspect3']) && J(tap) === J(['inspect', 'inspect2', 'inspect3', 'inspect', 'inspect2', 'inspect3']) && c.clipTime < .05 && c.inspectLoops === 0, J(tap)); }
// the R8's additive prepare layer stays out of the pool (never faded out by an inspect)
{ const s = mk('revolver', ['idle', 'draw', 'fire', 'prepare', 'inspect'], { variants: { inspect: [1], t: { inspect: { loop: [1.667, 5] } } } }, { ...D, prepare: .3, inspect: 6 }); s.hold('revolver', { draw: false }); s.update(0); s.inspect('F'); step(s, .5);
  ok('R8: no prepare clip mixed in (the pool holds only played clips); its inspect plays', s.clipNow === 'inspect' && [...s.liveActions].every(a => a.getClip().name !== 'prepare')); }

// ── weapons.js on the fake clock ──
const { createWeapons } = await import('../dist/weapons.js'), W = await import('../dist/weapons-data.js');
function rig(id, set, own = [id, 'knife', 'he', 'c4']) { F.setAuthoredForTest(id, set); const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(74, 1.6, .1, 1000); scene.add(camera);
  const P = createWeapons({ scene, camera, effects: { shoot() {}, shootAt() {} }, arsenal: () => own, report: () => {}, canFire: () => true, targets: () => [], move: () => ({ speed: 0, max: 215 * W.HU, onGround: true, landedAgo: 9 }) });
  P.equip(id); const dm = (W.weaponById(id).deployMs || 1000) + 50; T += dm; P.update(dm / 1000); return P; }
const frames = (P, sec, each = null) => { for (let left = sec * 1000; left > 1e-6; left -= 1000 / 60) { const dt = Math.min(left, 1000 / 60); T += dt; P.update(dt / 1000); each?.(); } };
const fKey = P => { P.inspectHeld(true); const r = P.inspect('F'); P.inspectHeld(false); return r; };   // (lab.js: keydown holds, keyup lets go)
{ const s = mk('deagle', SPIN, DEAGLE), P = rig('deagle', s);
  // N2: R and F alternating at 4 Hz each, full magazine
  pin(.9); fKey(P); const r0 = rolls, rs0 = s.inspectRestarts; let off = 0, reloadsSeen = 0, okR = true;
  for (let k = 0; k < 88; k++) { frames(P, .125, () => { if (!s.clipNow.startsWith('inspect')) off++; if (s.clipNow === 'reload') reloadsSeen++; }); if (k % 2) fKey(P); else okR = P.reload({ repeat: false, key: 'r' }) === true && okR; }
  ok('N2 Deagle, R and F alternating at 4 Hz, full magazine: R is an inspect press (true — no reload); (1.9.3) every press a restart with its own roll, the inspect never leaves the screen', off === 0 && reloadsSeen === 0 && okR && s.inspectRestarts === rs0 + 88 && rolls >= r0 + 88 && P.inspecting, `off ${off} restarts ${s.inspectRestarts - rs0} rolls ${rolls - r0}`);
  frames(P, 9); ok('N2 …the presses stop: the outro, the end', !P.inspecting && s.clipNow === 'idle');
  // N3: a held R (autorepeat) never latches
  pin(.9); fKey(P); frames(P, .5); const hr = s.inspectRestarts, h = P.reload({ repeat: true });
  ok('N3 a held R (autorepeat) with a full magazine: nothing, no restart', h === false && s.inspectRestarts === hr && !s.inspectLatched && P.inspecting);
  // N4: magazine not full: the reload cuts the inspect (0.2 s Linear); F refused during it; after it a fresh roll
  P.fire(); frames(P, .6); pin(.9); fKey(P); frames(P, .3); const rl = P.reload({ repeat: false }); frames(P, .1); const fr = fKey(P), mid = s.clipNow;
  frames(P, (W.weaponById('deagle').reloadMs || 2200) / 1000 + .3); const r1 = rolls; pin(.1); const after = fKey(P);
  ok('N4 magazine 6/7: R reloads (the inspect cut), F during the reload refused, after it F starts a new roll', rl === true && mid === 'reload' && fr === false && after === true && rolls === r1 + 1 && s.clipNow === 'inspect', `${rl} ${mid} ${fr} ${after}`);
  // N4b (1.9.3, INSPECT_BUFFER [WEB]): F in the last 0.15 s of a reload is kept and the inspect starts the moment the
  // reload's clip ends (the enter blend), its sounds with it; 0.5 s before the end it is refused
  frames(P, 6); P.fire(); frames(P, .6); const RL = (W.weaponById('deagle').reloadClipMs || 2200) / 1000; P.reload({ repeat: false }); frames(P, RL - .5); const early = fKey(P); frames(P, .4); const late = fKey(P), buf = s.inspectBuffered, insp0 = P.inspecting;
  pin(.1); let startAt = -1; const c0 = s.clock; frames(P, .3, () => { if (startAt < 0 && s.clipNow.startsWith('inspect')) startAt = s.clock - c0; });
  ok('N4b F 0.5 s before a reload\'s end refused; 0.1 s before: buffered (true), the inspect starts as the reload clip ends (≈ 0.1 s later)', early === false && late === true && buf && !insp0 && startAt > .05 && startAt < .15 && P.inspecting && s.clipNow === 'inspect', `${early} ${late} ${buf} ${startAt}`);
  P.fire(); frames(P, .6); P.reload({ repeat: false }); frames(P, RL - .1); fKey(P); const b2 = s.inspectBuffered; P.equip('knife'); frames(P, .3);
  ok('N4b …a switch before the reload ends drops the buffered press', b2 && !s.inspectBuffered && !s.inspectPending, `${b2}`); P.equip('deagle'); frames(P, 1.2);
  // F during the inspect's last 0.1 s (after WPN_ACTION_COMPLETE) is a new inspect, not a latch
  frames(P, 5.667 - .05); const r2 = rolls; pin(.9); const nw = fKey(P); ok('F8 a press after WPN_ACTION_COMPLETE is a new inspect (a roll), not a latch', nw === true && rolls === r2 + 1 && s.inspectClip === 'inspect2');
  frames(P, 9);
  // scoping is not on a Deagle; a shot cuts the inspect at once (0 s)
  pin(.9); fKey(P); frames(P, 1); P.fire(); ok('a shot cuts the inspect at once (CS2: forced 0 s): fire on screen, no blend', s.clipNow === 'fire' && !s.blending && !P.inspecting);
  F.setAuthoredForTest('deagle', null); }
// N5: R on a knife, a grenade, the C4 during their inspect: nothing
for (const id of ['knife', 'he', 'c4']) { const s = mk(id, ['idle', 'draw', 'inspect', 'inspect2'], { variants: { inspect: [2, 1], t: { inspect: { loop: [1, 2] }, inspect2: { loop: [1, 2] } } } }, { ...D, inspect: 4, inspect2: 4 }), P = rig(id, s);
  pin(.1); fKey(P); frames(P, .5); const rr = s.inspectRestarts, r = P.reload({ repeat: false });
  ok(`N5 R on the ${id} during its inspect: nothing — no reload, no restart, the inspect plays on`, r === false && s.inspectRestarts === rr && P.inspecting && s.clipNow === 'inspect'); F.setAuthoredForTest(id, null); }
// pending through weapons.js: its sounds' start waits for the press to fire
{ const s = mk('deagle', SPIN, DEAGLE); F.setAuthoredForTest('deagle', s); const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(74, 1.6, .1, 1000); scene.add(camera);
  const P = createWeapons({ scene, camera, effects: { shoot() {}, shootAt() {} }, arsenal: () => ['deagle', 'knife'], report: () => {}, canFire: () => true, targets: () => [], move: () => ({ speed: 0, max: 215 * W.HU, onGround: true, landedAgo: 9 }) });
  P.equip('deagle'); frames(P, .2); const r = fKey(P), was = P.inspecting; pin(.1); frames(P, .4);
  ok('pending via weapons.js: F at draw 0.2 s → true (held), the inspect and its bookkeeping start at 0.5 s', r === true && !was && P.inspecting && s.clipNow.startsWith('inspect'), s.clipNow); F.setAuthoredForTest('deagle', null); }
// N20: knifeSeen — a knife chosen while the pistol is held, then the knife drawn: its draw plays, not the idle
{ const src = readFileSync(ROOT + 'dist/weapons.js', 'utf8');
  ok('N20 weapons.js: setView(\'knife\') records the knife it shows (no second setView without its draw on the next frame); a knife changed while held is deployed (its draw)', src.includes("if (id === 'knife') knifeSeen = knifeSkin();") && src.includes("knifeSeen = k; setView('knife', true);"));
  const s = mk('knife', ['idle', 'draw', 'inspect'], { variants: { inspect: [1] } }), P = rig('deagle', mk('deagle', SPIN, DEAGLE), ['deagle', 'knife']); F.setAuthoredForTest('knife', s);
  P.equip('knife'); const seen = []; frames(P, .1, () => seen.push(s.clipNow));
  ok('N20 …the first frames of a knife deploy show its draw', seen.length > 3 && seen.every(c => c === 'draw'), J(seen.slice(0, 4))); F.setAuthoredForTest('knife', null); F.setAuthoredForTest('deagle', null); }
// lab.js wiring (4.3)
{ const lab = readFileSync(ROOT + 'dist/lab.js', 'utf8');
  ok('lab.js: F → inspect(\'F\'); R passes its event (a held R never inspects); the view model gets its own dt (≤ 0.25 s)', lab.includes("pistol.inspectHeld?.(true);pistol.inspect?.('F')") && lab.includes("pistol.reload(e)") && lab.includes('pistol.viewDt?.(Math.min(dtMove,.25));pistol.update(dt)')); }
// no per-frame allocation in fp-view's update (Low preset): the blend object and arrays are reused
{ const src = readFileSync(ROOT + 'dist/fp-view.js', 'utf8'), u = src.slice(src.indexOf('    update(dt, speed = 0) {'), src.indexOf('// Restrained layers on top'));
  ok('fp-view update: no array / object / closure made per frame (the blend step and the loop jump reuse BL)', u.length > 100 && !/\[\s*\]|\{\s*\}|=>|new /.test(u.replace(/\/\/[^\n]*/g, '').replace(/\/\*.*?\*\//g, ''))); }

// ── the importer (export_missing.py, pure parts; synthetic KV3 — no Valve data) ──
{ const EM = ROOT + 'tools/cs2-fp/export_missing.py', tmp = mkdtempSync(path.join(os.tmpdir(), 'gd-fp-inspect-cs2-'));
  const sel = (id, w, clips) => `{ _class = "CNmGraphDocParameterizedClipSelectorNode" m_ID = "sel${id}" m_name = "Parameterized Clip Selector" m_inputPins = [ { m_ID = "pp${id}" m_name = "Parameter" m_type = "Float" }, ${clips.map((c, i) => `{ m_ID = "p${id}_${i}" m_name = "Opt${i}" m_type = "Pose" },`).join(' ')} ] m_pDefaultVariationData = { _class = "X" m_optionWeights = [ ${w.join(', ')} ] } },
    ${clips.map((c, i) => `{ _class = "CNmGraphDocClipNode" m_ID = "c${id}_${i}" m_name = "Opt${i}" m_pDefaultVariationData = { _class = "Y" m_clip = "${c}" } },`).join('\n')}`;
  const fg = (id, inner, clips) => `{ _class = "CNmGraphDocFlowGraph" m_ID = "f${id}" m_nodes = [ ${inner} ] m_connections = [ ${clips.map((c, i) => `{ m_ID = "k${id}_${i}" m_fromNodeID = "c${id}_${i}" m_toNodeID = "sel${id}" m_inputPinID = "p${id}_${i}" },`).join(' ')} ] }`;
  const st = (id, name, w, clips, extra = '') => `{ _class = "CNmGraphDocStateNode" m_ID = "s${id}" m_name = "${name}" ${extra} m_pChildGraph = ${fg(id, sel(id, w, clips), clips)} }`;
  const sm = (id, name, states, extra = '') => `{ _class = "CNmGraphDocStateMachineNode" m_ID = "m${id}" m_name = "${name}" ${extra} m_pChildGraph = { _class = "CNmGraphDocStateMachineGraph" m_ID = "g${id}" m_nodes = [ ${states.join(',\n')} ] } }`;
  const A = 'animation/anims/viewmodel/x/', c = s => A + s + '.vnmclip';
  const TE = 'm_timedStateEvents = [ { m_ID = "WPN_ACTION_COMPLETE" m_type = "TimeRemaining" m_comparisonOperator = "LessThanEqual" m_flTimeValueSeconds = 0.2 }, { m_ID = "WPN_BLOCK_INSPECT" m_type = "TimeElapsed" m_comparisonOperator = "LessThanEqual" m_flTimeValueSeconds = 0.24 } ]';
  const doc = `{ _class = "CNmGraphDocument" m_pRootGraph = { _class = "CNmGraphDocFlowGraph" m_ID = "root" m_nodes = [ ${sm(1, 'actions', [sm(2, 'Deploying', [st(3, 'DeployOptions0', [], [c('draw_b'), c('draw2_b')])], TE)])},
    ${sm(4, 'Inspect', [sm(5, 'inspect0', [st(6, 'Default', [5, 1, 0], [c('lookat01_k'), c('lookat03_k'), c('lookat01_k')]), st(7, 'Draw', [5, 1, 0], [c('lookat01_draw_k'), c('lookat03_draw_k'), c('lookat01_k')]), st(8, 'Transition Fix', [5, 1, 0], [c('lookat01_transfix_k'), c('lookat03_transfix_k'), c('lookat01_k')])])])} ] } }`;
  const DATA = (dur, ev) => `{\n\tm_flDuration = ${dur}\n\tm_events = \n\t[\n${ev.map(([id, s, d]) => `\t\t{\n\t\t\t_class = "CNmIDEvent"\n\t\t\tm_flStartTime = \n\t\t\t{\n\t\t\t\tm_flValue = ${s}\n\t\t\t}\n\t\t\tm_flDuration = \n\t\t\t{\n\t\t\t\tm_flValue = ${d}\n\t\t\t}\n\t\t\tm_ID = "${id}"\n\t\t},`).join('\n')}\n\t]\n}`;
  writeFileSync(tmp + '/g.txt', doc); writeFileSync(tmp + '/d.txt', DATA(1.2, [['WPN_INSPECT_USE_DRAW_VERSION', 0, .125], ['WPN_INSPECT_USE_FIXUP_VERSION', .125, .25], ['WPN_INSPECT_USE_FIXUP_VERSION', .375, .2], ['WPN_BLOCK_INSPECT', .1, .1]]));
  const PY = `import sys, json
p, t = sys.argv[1], sys.argv[2]; src = open(p).read(); ns = {'__file__': p}; sys.argv = [p, '--work', t]; exec(src[:src.index('def run(')], ns)
r = lambda f: open(t + '/' + f).read(); out = {}
V = ns['variants_from']([ns['kv3'](r('g.txt'))]); out['V'] = V
out['with'] = [n for n, q in ns['with_variants']([('idle', 'i'), ('draw', 'd'), ('inspect', 'a'), ('inspect2', 'b'), ('inspectdraw', 'c')], 'inspectset', V, has=lambda q: True)]
out['win'] = ns['windows'](ns['clip_events'](r('d.txt'))[1])
out['meta'] = ns['variants_meta']('zz', [('draw', 'd.txt'), ('draw2', 'none'), ('inspect', 'none')], data=lambda q: r(q) if q != 'none' else '', V=V)
out['merge'] = ns['merge_spans']([[0.3, 0.5], [0.0, 0.24], [0.2, 0.25]])
out['pin'] = ns['PIN'].get(('cz75', 'draw'))
print(json.dumps(out))`;
  const R = JSON.parse(execFileSync('python3', ['-I', '-c', PY, EM, tmp], { encoding: 'utf8' }));
  ok('N19 variants_from: the \'Transition Fix\' state\'s versions as inspectfix<N> beside inspect<N> (by the same weights order); the Deploying state\'s TimeElapsed WPN_BLOCK_INSPECT (0.24 s)', J(R.V.fix) === J([['inspectfix', c('lookat01_transfix_k')], ['inspectfix2', c('lookat03_transfix_k')]]) && R.V.drawBlock === .24 && R.V.inspect.length === 2 && R.V.inspect[0].length === 5, J(R.V.fix) + ' ' + R.V.drawBlock);
  ok('N19 with_variants: the set\'s clips gain inspectfix / inspectfix2', J(R.with) === J(['idle', 'draw', 'draw2', 'inspect', 'inspect2', 'inspectdraw', 'inspectdraw2', 'inspectfix', 'inspectfix2']), J(R.with));
  ok('N19 windows: useFix = the WPN_INSPECT_USE_FIXUP_VERSION events\' span (seconds)', J(R.win.useFix) === J([.15, .69]) && J(R.win.useDraw) === J([0, .15]), J(R.win));
  ok('N19 variants_meta: [0, 0.24] merged into every draw clip\'s block (draw: with its own .12–.24 joined; draw2: alone), nothing on the inspects', J(R.meta.t.draw.block) === J([[0, .24]]) && J(R.meta.t.draw2.block) === J([[0, .24]]) && !R.meta.t.inspect && J(R.merge) === J([[0, .25], [.3, .5]]), J(R.meta));
  ok('N19 the CZ75\'s draw pinned to draw_cz75a (front magazine in: its 0–0.7 s block), never the sorted folder\'s draw2', J(R.pin) === J(['draw', 'draw_cz75a', []])); }

// ── the user's sets, when this computer has them (read only) ──
{ const APP = path.join(os.homedir(), 'Library/Application Support/Global Defensive/assets'), SCR = process.env.GD_FP_OVERLAY || '';   // (a re-export not yet installed: its assets folder — GD_FP_OVERLAY=<folder>)
  const man = d => { try { return JSON.parse(readFileSync(path.join(d, 'manifest.json'), 'utf8')); } catch { return null; } };
  const M = man(APP);
  if (M) { const vm = M.models?.viewmodels || {}, bf = vm.cs2_butterfly?.variants, V = bf ? F.inspectVariants(bf, nm => (vm.cs2_butterfly.clips || []).includes(nm), 'butterfly') : null;
    ok('installed: the Butterfly\'s draws carry the 0–0.24 s deploy block (its manifest after the re-export, else STATE_BLOCK)', !V || (V.t.draw?.block?.some(b => b[0] === 0 && b[1] >= .24) && V.t.draw2?.block?.some(b => b[0] === 0 && b[1] >= .24)), J(V?.t.draw));
    const fx = ['cs2_ak', 'cs2_bizon'].map(k => vm[k]?.variants?.t?.draw?.useFix && vm[k]?.clips?.includes('inspectfix'));
    if (fx.every(Boolean)) ok('installed: the AK and Bizon have useFix and their inspectfix clips', true); else { skipped++; console.log('SKIP: the installed AK / Bizon are from before the re-export (export_missing.py ak bizon butterfly cz75 --install --replace)'); }
    const glb = path.join(APP, 'fp/cs2_deagle.glb');
    if (existsSync(glb)) { const b = readFileSync(glb), jl = b.readUInt32LE(12), G = JSON.parse(b.subarray(20, 20 + jl).toString()), bin = 20 + jl + 8;
      const acc = i => { const a = G.accessors[i], v = G.bufferViews[a.bufferView], k = { SCALAR: 1, VEC4: 4 }[a.type], off = bin + (v.byteOffset || 0) + (a.byteOffset || 0), sd = v.byteStride || k * 4, out = []; for (let j = 0; j < a.count; j++) { const r = []; for (let c = 0; c < k; c++) r.push(b.readFloatLE(off + j * sd + c * 4)); out.push(r); } return out; };
      const an = G.animations.find(a => a.name === 'inspect2'), ch = an?.channels.find(c => c.target.path === 'rotation' && G.nodes[c.target.node].name === 'weapon_offset');
      if (ch) { const s = an.samplers[ch.sampler], t = acc(s.input).map(x => x[0]), q = acc(s.output), bins = {}; for (let i = 1; i < q.length; i++) { const d = Math.abs(q[i].reduce((m, x, j) => m + x * q[i - 1][j], 0)), a = 2 * Math.acos(Math.min(1, d)) * 180 / Math.PI, k = Math.floor(t[i] * 4) / 4; bins[k] = (bins[k] || 0) + a; }
        const inLoop = [2.75, 3, 3.25, 3.5].map(k => bins[k] || 0); ok('installed cs2_deagle: inspect2 (lookat02) is the spin — weapon_offset turns > 150° per 0.25 s through its loop (2.767–3.667 s)', inLoop.every(x => x > 150), inLoop.map(Math.round).join()); }
      else { skipped++; console.log('SKIP: cs2_deagle has no inspect2 weapon_offset track'); } }
    const S = SCR && man(SCR); if (S) { const v = S.models.viewmodels; ok('the re-export in GD_FP_OVERLAY: AK / Bizon useFix + inspectfix, Butterfly draw blocks, the CZ75 draw\'s 0–0.7 s block', !!v.cs2_ak.variants.t.draw.useFix && v.cs2_ak.clips.includes('inspectfix2') && !!v.cs2_bizon.variants.t.draw.useFix && J(v.cs2_butterfly.variants.t.draw2.block) === '[[0,0.24]]' && J(v.cs2_cz75.variants.t.draw.block) === '[[0,0.7]]'); }
  } else { skipped++; console.log('SKIP: no installed Global Defensive assets on this computer'); } }
Math.random = RND;
console.log(`PASS: gd-fp-inspect-cs2 · ${n} checks${skipped ? ` (${skipped} skipped)` : ''} (re-press = CS2's ForceRestart with a new roll, the 0.15 s reload buffer, R = F on a full magazine, held R ignored, knives / grenades / C4 ignore R, animation-clock ends at 11 fps, eased crossfades without pops, block windows, pending presses, draw routing, profiles, draw ratios, the importer)`);
