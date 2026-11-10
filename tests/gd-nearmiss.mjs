// v53 batch 4b: the bullet crack (dist/gd-nearmiss.js) — an enemy's bullet past your head:
//  · the geometry: the bullet segment (eye → its stop) against the listener's upright 24 HU segment under the eye,
//    the crack at the bullet's nearest point (placed: the side it went by), within 72 HU only
//  · once per shot (a shotgun's pellets: one crack), at most one per 0.1 s, never a bullet that hit you, never one that
//    stopped before it reached you, nothing allocated per shot
//  · the wiring: lab.js calls it from traceRemote for enemies only (not you, not a team mate, not while dead or
//    spectating); fun-pistol hands the shot's number; gd-sounds names CS2's BulletBy.Supersonic.Crack + TailM, with our stand-in
import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
let n = 0; const ok = (name, c, d = '') => { n++; assert(c, name + (d !== '' ? ' · ' + String(d).slice(0, 300) : '')); };
const J = x => JSON.stringify(x);
const { NEARMISS, closestToListener, createNearMiss } = await import('../dist/gd-nearmiss.js');
const { HU } = await import('../dist/weapons-data.js');

ok('CS2 / Source numbers: 72 HU reach, a 24 HU listener under the eye, 0.1 s between cracks', Math.abs(NEARMISS.radius - 72 * HU) < 1e-9 && Math.abs(NEARMISS.listenerDrop - 24 * HU) < 1e-9 && NEARMISS.gapMs === 100 && NEARMISS.event === 'bullet.nearmiss');
const O = new Float64Array(3), U = 1 / HU;   // (U: game units per HU⁻¹ — distances below in HU)
// a bullet along +x at height 10, z = 3 HU off: the listener at the origin
{ const d = closestToListener(-500 * HU, 10, 3 * HU, 1, 0, 0, 1000 * HU, 0, 10, 0, 24 * HU, O); ok('a bullet level with the eye, 3 HU to the side: 3 HU away, nearest point beside you', Math.abs(d * U - 3) < 1e-6 && Math.abs(O[0]) < 1e-6 && Math.abs(O[2] * U - 3) < 1e-6, J([d * U, ...O])); }
{ const d = closestToListener(-500 * HU, 10 - 20 * HU, 30 * HU, 1, 0, 0, 1000 * HU, 0, 10, 0, 24 * HU, O); ok('20 HU under the eye (chest height) and 30 HU aside: measured from the listener segment — 30 HU', Math.abs(d * U - 30) < 1e-6, d * U); }
{ const d = closestToListener(-500 * HU, 10 - 40 * HU, 0, 1, 0, 0, 1000 * HU, 0, 10, 0, 24 * HU, O); ok('…40 HU under the eye: 16 HU below the listener\'s foot', Math.abs(d * U - 16) < 1e-6, d * U); }
{ const d = closestToListener(-500 * HU, 10, 10 * HU, 1, 0, 0, 450 * HU, 0, 10, 0, 24 * HU, O); ok('a bullet that stopped 50 HU short of you: measured to its stop', Math.abs(d * U - Math.hypot(50, 10)) < 1e-6 && Math.abs(O[0] * U + 50) < 1e-6, d * U); }
{ const s = Math.SQRT1_2, d = closestToListener(0, 10 + 100 * HU, 0, 0, -1, 0, 200 * HU, 5 * HU, 10, 0, 24 * HU, O); ok('a bullet straight down beside you (parallel to the listener): 5 HU', Math.abs(d * U - 5) < 1e-6, d * U); }

// the gate
const T = { t: 0 }, played = [], mine = { v: false }; const NM = createNearMiss({ play: (x, y, z, dl) => played.push([x, y, z, dl]), hitsMe: () => mine.v, now: () => T.t });
const by = (src, num, off, dl = 0) => NM.shot(src, num, -500 * HU, 10, off * HU, 1, 0, 0, 1000 * HU, 0, 10, 0, dl);
ok('within 72 HU: it cracks, at the nearest point, with the replayed shot\'s delay', by('e1', 1, 40, .05) && played.length === 1 && Math.abs(played[0][2] * U - 40) < 1e-6 && played[0][3] === .05, J(played));
T.t += 500; ok('80 HU off: no crack', !by('e1', 2, 80) && played.length === 1);
T.t += 500; ok('a shotgun\'s pellets (one shot number): one crack', by('e2', 7, 10) && !by('e2', 7, 12) && !by('e2', 7, 5) && played.length === 2 && NM.stats.dup === 2);
T.t += 50; ok('another shooter 50 ms later: held back (0.1 s between cracks, Source\'s TRACER_SOUND_TIME)', !by('e3', 1, 10) && NM.stats.gated === 1);
T.t += 60; ok('…and heard once that has passed', by('e3', 2, 10) && played.length === 3);
T.t += 500; mine.v = true; ok('a bullet that hit you: no crack (the hit sounds play)', !by('e4', 1, 2) && NM.stats.hitMe === 1); mine.v = false;
ok('…nor again for its other pellets', !by('e4', 1, 30) && played.length === 3);
T.t += 500; ok('non-finite input: nothing', !NM.shot('e5', 1, NaN, 0, 0, 1, 0, 0, 10, 0, 0, 0) && !NM.shot('e5', 2, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0));
ok('a shot with no number still cracks (once, by the gap)', NM.shot('e6', undefined, -500 * HU, 10, 0, 1, 0, 0, 1000 * HU, 0, 10, 0) && played.length === 4);
if (globalThis.gc) { const N2 = createNearMiss({ play: () => {}, now: () => T.t }); for (let i = 0; i < 2000; i++) { T.t += 200; N2.shot('a', i, -500 * HU, 10, 20 * HU, 1, 0, 0, 1000 * HU, 0, 10, 0); } gc(); const h0 = process.memoryUsage().heapUsed;
  for (let i = 2000; i < 52000; i++) { T.t += 200; N2.shot('a', i, -500 * HU, 10, (i % 90) * HU, 1, 0, 0, 1000 * HU, 0, 10, 0); } gc(); const h1 = process.memoryUsage().heapUsed; ok('nothing allocated per shot (50 000 shots, heap flat)', h1 - h0 < 64 * 1024, h1 - h0); }
else console.log('  (run with --expose-gc for the allocation check)');

// the wiring (static: lab.js runs in a page)
{ const lab = readFileSync(new URL('../dist/lab.js', import.meta.url), 'utf8'), fp = readFileSync(new URL('../dist/fun-pistol.js', import.meta.url), 'utf8');
  ok('lab.js: traceRemote hands every remote bullet (eye, direction, full length to its stop) to the crack, with the shot\'s number', /function traceRemote\(o,d,src,n\)/.test(lab) && /gdNear\(src,n,ex,ey,ez,d,t\)/.test(lab) && /W\?\.kind!==.taser.\)gdNear/.test(lab) && /trace:\(o,d,src,n\)=>traceRemote\(o,d,src,n\)/.test(lab));
  const g = lab.slice(lab.indexOf('function gdNear('), lab.indexOf('function gdNear(') + 700);
  ok('…enemies only: not your own, not a team mate\'s, not while dead or spectating; your own body tested (rayHit)', /src===lan\.selfID/.test(g) && /spectator\?\.on/.test(g) && /isDown\(g,myName\(\)/.test(g) && /a===b\)return/.test(g) && /hitsMe:[^]*rayHit\(/.test(lab));
  ok('fun-pistol passes the shot\'s number to the trace', /trace\(origin, d, src, n\)/.test(fp)); }
{ const S = await import('../dist/gd-sounds.js'), E = S.EVENTS['bullet.nearmiss'];
  ok('gd-sounds: CS2\'s BulletBy.Supersonic.Crack (its child TailM), placed, our synthesized crack without the import', E && E.cs === 'BulletBy.Supersonic.Crack' && E.with === 'bullet.nearmiss.tail' && S.EVENTS['bullet.nearmiss.tail'].cs === 'BulletBy.Supersonic.TailM' && E.cat === 'world' && E.syn === 'nearmiss' && S.SYNTH_KINDS.includes('nearmiss'));
  ok('…its CS2 mix group (PlayerDamage)', S.mixGroupOf(E) === 'PlayerDamage'); }
console.log(`PASS: gd-nearmiss · ${n} checks (the listener segment and the nearest point, 72 HU, once per shot, 0.1 s gap, not a hit on you, allocation-free; lab.js's enemy-only wiring; CS2's crack event)`);
