// Global Defensive ITEM 11 — CS2's spray patterns. The recoil table is made from weapons.vdata's recoil fields
// (m_nRecoilSeed, m_flRecoilAngle ± variance, m_flRecoilMagnitude ± variance) with the Source engine's random stream
// and CS's table rules; each shot pushes the aim punch's velocity; the punch always decays (exp 8 /s + lin 18 °/s,
// velocity 4.5 /s, 128 steps a second); bullets at 2 × the punch, the camera at 45 % of it. Checks: the stream, the
// tables (deterministic, blend, suppression, modes), the sprays' size against CS2 measurements (csstats.gg, CS2,
// 22 Aug 2023: AK-47 11.06° × 7.14°, M4A4 9.06° × 6.29°, M4A1-S 5.93° × 4.62°, Galil AR 7.31° × 7.06°,
// FAMAS 6.96° × 4.89°), their direction (AK up → right → left, M4A4 up → a little left → right → left: the Source sign, yaw right = +sin), the decay, and a scripted
// replay: the real weapons.js sprays whole magazines at 60 fps and the host (combat-logic) accepts every bullet's
// aim punch — a perfect pull-down puts the AK's whole magazine into the body on the host's own trace.
//   node tests/gd-spray.mjs
import assert from 'node:assert/strict';
let T = 1000; globalThis.performance = { now: () => T, mark() {}, measure() {}, getEntriesByName: () => [] };
const THREE = await import('../dist/three.module.js');
const { createWeapons } = await import('../dist/weapons.js');
const W = await import('../dist/weapons-data.js');
const { weaponById, WEAPONS, uniformStream, recoilTable, recoilShot, recoilAdvance, createAim, sprayPattern, punchBound, RECOIL, RECOIL_DECAY, HU, D2R, damageFor } = W;
const { startArena, arenaApply } = await import('../dist/arena-logic.js');
const { combatApply, hpOf } = await import('../dist/combat-logic.js');
const { ARENA } = await import('../dist/facility-layout.js');
const { ARENA_MAPS, mapBoxes, segmentClear } = await import('../dist/arena-maps.js');
let n = 0; const ok = (name, c, d = '') => { n++; assert(c, name + (d !== '' ? ' · ' + String(d).slice(0, 400) : '')); };
const close = (a, b, e = 1e-9) => Math.abs(a - b) <= e;
const size = P => { const p = P.map(q => q[0]), y = P.map(q => q[1]); return { h: Math.max(...p) - Math.min(...p), w: Math.max(...y) - Math.min(...y) }; };

// ── The Source random stream (CUniformRandomStream: Park–Miller with a Bays–Durham shuffle — Numerical Recipes ran1) ──
{ const r = uniformStream(1); ok('seed 1: the first draw is ran1\'s 0.41599 (Numerical Recipes, idum = −1)', close(r.float(0, 1), .415999, 1e-6));
  const a = uniformStream(223), b = uniformStream(223), c = uniformStream(224); let same = true, diff = false; for (let i = 0; i < 200; i++) { const x = a.float(-70, 70); same &&= x === b.float(-70, 70); diff ||= x !== c.float(-70, 70); }
  ok('one seed, one sequence; another seed, another', same && diff);
  const s = uniformStream(38965); let lo = 1, hi = 0; for (let i = 0; i < 5000; i++) { const x = s.float(0, 1); lo = Math.min(lo, x); hi = Math.max(hi, x); } ok('draws stay in [low, high)', lo >= 0 && hi < 1 && hi > .99 && lo < .01); }

// ── Tables ──
{ const ak = weaponById('ak'), T1 = recoilTable(ak), T2 = recoilTable(ak);
  ok('one table per gun and mode, made once (RECOIL.table entries)', T1 === T2 && T1.length === 2 * RECOIL.table && RECOIL.table === 64);
  // rebuilt by hand from CS2's fields: AK-47 seed 223, angle 0 ± 70, magnitude 30 ± 0, automatic
  const r = uniformStream(223), f = Math.fround; let a = 0, m = 0, exact = true;
  for (let j = 0; j < 64; j++) { const an = f(0 + r.float(-70, 70)), mn = f(30 + r.float(-0, 0)); if (j) { a = f(a + (an - a) * .55); m = f(m + (mn - m) * .55); } else { a = an; m = mn; } if (j < 4) m = f(m * (.75 + .25 * j / 4)); exact &&= T1[2 * j] === a && T1[2 * j + 1] === m; }
  ok('the AK-47 table is CS\'s: seed 223, ±70°, 30, blended 55 %, the first 4 magnitudes × 0.75 → 1', exact, Array.from(T1.slice(0, 8)).map(x => x.toFixed(2)).join(' '));
  ok('automatic suppression: entry 0 at 0.75 × 30, then blended back up to 30', close(T1[1], 22.5, 1e-5) && T1[9] < 30 && close(T1[2 * 30 + 1], 30, 1e-3), T1[9]);
  const de = weaponById('deagle'), D = recoilTable(de), rd = uniformStream(1454); let raw = true; for (let j = 0; j < 64; j++) { const an = Math.fround(rd.float(-60, 60)), mn = Math.fround(48.200001 + rd.float(-18, 18)); raw &&= D[2 * j] === an && Math.abs(D[2 * j + 1] - mn) < 1e-4; }
  ok('a semi-automatic (Desert Eagle) is not blended or suppressed: each entry its own draw', raw);
  const aug = weaponById('aug'); ok('scoped guns have their own table (AUG 24 → 16 scoped)', recoilTable(aug, true) !== recoilTable(aug) && close(recoilTable(aug, true)[61], 16, 1e-3) && close(recoilTable(aug)[61], 24, 1e-3));
  ok('scoped, the AUG sprays smaller', size(aug.patternZ).h < size(aug.pattern).h * .8, size(aug.patternZ).h.toFixed(2) + ' < ' + size(aug.pattern).h.toFixed(2));
  ok('the R8\'s fan (its second mode, 400 ms) has its own spray', Array.isArray(weaponById('revolver').patternZ) && JSON.stringify(weaponById('revolver').patternZ) !== JSON.stringify(weaponById('revolver').pattern));
  ok('every gun\'s seed is CS2\'s m_nRecoilSeed (AK 223, M4A4 / M4A1-S 38965, AWP 4100, Negev 57966)', ak.recoilSeed === 223 && weaponById('m4').recoilSeed === 38965 && weaponById('m4s').recoilSeed === 38965 && weaponById('sniper').recoilSeed === 4100 && weaponById('negev').recoilSeed === 57966);
  ok('the M4A1-S silencer on (its default mode, recoilZ = the arrays\' [1]) uses CS2\'s silenced values: 21 ± 0, ±65°; off ([0]) 25', weaponById('m4s').recoilZ.mag === 21 && weaponById('m4s').recoilZ.magVar === 0 && weaponById('m4s').recoilZ.angleVar === 65 && weaponById('m4s').recoil.mag === 25); }

// ── Spray size against CS2 (csstats.gg, CS2 measurements) and direction ──
{ const ref = { ak: [11.06, 7.14], m4: [9.06, 6.29], m4s: [5.93, 4.62], galil: [7.31, 7.06], famas: [6.96, 4.89] }, rows = [];
  for (const [id, [h, w]] of Object.entries(ref)) { const s = size(id === 'm4s' ? weaponById(id).patternZ : weaponById(id).pattern);   /* (the M4A1-S as csstats.gg measured it: silencer on, its default mode — patternZ since ITEM 10) */ rows.push(id + ' ' + s.h.toFixed(2) + '×' + s.w.toFixed(2) + ' (CS2 ' + h + '×' + w + ')');
    ok(weaponById(id).name + ': spray height and width within 5 % of CS2\'s', Math.abs(s.h / h - 1) < .05 && Math.abs(s.w / w - 1) < .05, rows.at(-1)); }
  console.log('  sizes: ' + rows.join(' · '));
  const P = weaponById('ak').pattern; ok('AK-47: the first 8 bullets climb almost straight (|yaw| < 2°, 8° up)', P.slice(0, 9).every(q => Math.abs(q[1]) < 2) && P[8][0] > 8, JSON.stringify(P.slice(0, 9)));
  ok('AK-47: a little left (bullets 6–9), then it swings right (10–16), then left (19–26), then right at the end', Math.min(...P.slice(5, 9).map(q => q[1])) < -1 && Math.max(...P.slice(9, 16).map(q => q[1])) > 3 && Math.min(...P.slice(18, 27).map(q => q[1])) < -2 && P[29][1] > 2, JSON.stringify(P.map(q => q[1])));
  const M = weaponById('m4').pattern; ok('M4A4: up, a little left (bullets 8–11), then right (12–20), then left', Math.min(...M.slice(7, 11).map(q => q[1])) < -1.5 && Math.max(...M.slice(12, 21).map(q => q[1])) > 3 && M[29][1] < 0, JSON.stringify(M.map(q => q[1])));
  // The yaw sign: CS Recoil() adds −sin(angle)·magnitude to the punch's yaw (Source yaw + = left), so a positive table
  // angle kicks right; recoilShot and the visual viewKick must turn the same way.
  { const st = W.createAim(), g = { recoilSeed: 1, recoil: { mag: 10, magVar: 0, angle: 30, angleVar: 0 }, mag: 1 }; W.recoilShot(st, g); const k = W.viewKick(g, 1, false, {});
    ok('yaw sign: a +30° table angle kicks right (+yaw), as viewKick does', st.vY > 0 && k.yaw > 0 && Math.abs(st.vY / st.vP - Math.tan(30 * Math.PI / 180)) < 1e-6, st.vY + ' ' + k.yaw); }
  const ng = weaponById('negev').pattern; ok('Negev: angle variance 0 — a straight climb that levels into a beam', ng.every(q => q[1] === 0) && Math.abs(ng[149][0] - ng[60][0]) < 1, ng[60][0] + ' ' + ng[149][0]);
  for (const w of [...WEAPONS, W.ZEUS]) ok(w.name + ': the first bullet is exactly on the crosshair; one entry per round', w.pattern[0][0] === 0 && w.pattern[0][1] === 0 && w.pattern.length === w.mag); }

// ── Decay and tracking ──
{ ok('CS constants: weapon_recoil_scale 2, view_recoil_tracking 0.45, decay 8 /s + 18 °/s, velocity 4.5 /s, view_punch_decay 18, 128 steps', RECOIL.scale === 2 && RECOIL.view === .45 && RECOIL_DECAY.exp === 8 && RECOIL_DECAY.lin === 18 && RECOIL.velDecay === 4.5 && RECOIL.kickBack === 18 && RECOIL.hz === 128);
  // one AK shot from rest: the punch peaks after ~0.1 s and is back on the crosshair within ~0.5 s
  const s = createAim(); s.rt = 0; recoilShot(s, weaponById('ak')); let peak = 0, at = 0, back = 0; for (let t = 1; t <= 1000; t++) { recoilAdvance(s, t); if (s.aimP > peak) { peak = s.aimP; at = t; } if (!back && t > at && s.aimP < .01) back = t; }
  ok('one AK shot: the punch peaks within 0.15 s and is gone within 0.6 s', at > 20 && at < 150 && back > 0 && back < 600, peak.toFixed(3) + '° at ' + at + ' ms, back at ' + back + ' ms');
  // the linear decay is 18 °/s of the unscaled punch: 36 °/s of the bullets' (velocity 0, no exponential share at the end)
  const s2 = createAim(); s2.rt = 0; s2.aimP = .2; recoilAdvance(s2, 1000 / 128); const k = .2 * Math.exp(-8 / 128) - 36 / 128; ok('one step: × e^(−8/128), then 36/128 ° shorter (18 °/s × scale 2)', close(s2.aimP, Math.max(0, k), 1e-12), s2.aimP); }

// ── Scripted replay: the real weapons.js sprays; the host accepts every bullet's punch ──
function rig(id) {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(74, 1.6, .1, 1000); camera.position.set(0, 9.7, 0); scene.add(camera);
  const reports = [];
  const P = createWeapons({ scene, camera, effects: { shoot() {}, shootAt() {} }, arsenal: () => [id], report: a => reports.push(a), canFire: () => true, onShot() {},
    targets: () => [{ id: 'b', feet: new THREE.Vector3(0, 0, -3), crouched: false, seen: 1 }], aim: () => ({ pitch: 0, yaw: 0 }), move: () => ({ speed: 0, max: 215 * HU, onGround: true, landedAgo: 9, ducked: false }) });
  P.equip(id); T += (weaponById(id).deployMs || 1000) + 50; P.update(.016); return { P, reports };
}
function frames(P, fps, ms, seed = 1) { let s = seed, left = ms; while (left > 0) { s = (s * 16807) % 2147483647; const dt = Math.min(left, 1000 / fps * (.9 + .2 * s / 2147483647)); T += dt; left -= dt; P.update(dt / 1000); } }
const map = ARENA_MAPS.yard, boxes = mapBoxes(map, ARENA.cx, ARENA.cz);
const spot = (() => { for (let x = -120; x < 120; x += 4) for (let z = -120; z < 120; z += 4) { const a = { x: ARENA.cx + x, z: ARENA.cz + z }, b = { x: a.x + 30, z: a.z }; if ([a, b].every(p => !boxes.some(q => p.x > q.minX - 3 && p.x < q.maxX + 3 && p.z > q.minZ - 3 && p.z < q.maxZ + 3)) && segmentClear(boxes, a.x, 9.7, a.z, b.x, 7, b.z) && segmentClear(boxes, a.x, 9.7, a.z, b.x, 10, b.z) && segmentClear(boxes, a.x, 9.7, a.z, b.x, 2, b.z)) return a; } })(), yawTo = (f, x, z) => Math.atan2(-(x - f.x), -(z - f.z)), pitchTo = (f, x, y, z) => Math.atan2(y - f.y, Math.hypot(x - f.x, z - f.z));
for (const [id, fps] of [['ak', 60], ['m4', 144], ['negev', 30], ['mp9', 60], ['deagle', 60]]) {
  const w = weaponById(id); T = 2e6 + n * 1e4; const { P, reports } = rig(id); if (w.auto) { P.button(0, true); frames(P, fps, w.rateMs * (w.mag - .5) + 20, 3); P.button(0, false); } else for (let k = 0; k < w.mag; k++) { P.button(0, true); frames(P, fps, 20, k); P.button(0, false); frames(P, fps, w.rateMs - 15, k + 1); }   // (a semi-automatic: a click per round, as fast as it fires)
  frames(P, fps, 200, 5);
  ok(w.name + ' at ' + fps + ' fps: the whole magazine fired and hit', reports.length === w.mag, reports.length);
  const pat = w.pattern, sim = createAim(); let worst = 0, worstT = 0; reports.forEach((r, i) => { worst = Math.max(worst, Math.hypot(r.pu[0] - pat[i][0], r.pu[1] - pat[i][1])); recoilAdvance(sim, r.ft); worstT = Math.max(worstT, Math.hypot(r.pu[0] - sim.aimP, r.pu[1] - sim.aimY)); recoilShot(sim, w); });
  ok(w.name + ': each bullet\'s punch is CS2\'s recoil replayed at the shots\' own moments (< 0.1°)', worstT < .1, worstT.toFixed(4));
  if (!w.auto) worst = 0;   // (semi-automatic clicks land on frames, not on the exact cadence: the line above judges them)
  ok(w.name + ': each bullet\'s punch is the gun\'s CS2 spray (within one 1/128 s step of phase: < 0.35°)', worst < .35, worst.toFixed(3));
  // the host: every record with its punch, looked at with a perfect pull-down (look = target − punch) — never out of bounds
  const g = { levels: {} }, t0 = 3e9; startArena(g, { map: 'yard', bots: 0 }, t0); const a = { x: spot.x, y: 9.7, z: spot.z }, b = { x: spot.x + 30, y: 9.7, z: spot.z, yaw: 0 }; a.yaw = yawTo(a, b.x, b.z);
  const PL = [{ id: 'a', name: 'Ann', pose: a }, { id: 'b', name: 'Bo', pose: b }]; arenaApply(g, w.kind === 'pistol' ? { type: 'loadout', primary: 'ak', secondary: id } : { type: 'loadout', primary: id }, 'Ann', PL, t0);
  let bounds = 0, hits = 0, other = []; const pm = punchBound(w);
  reports.forEach((r, i) => { g.combat.hp.bo = 100; delete g.combat.down?.bo;
    const look = [pitchTo(a, b.x, 7.9, b.z) - r.pu[0] * D2R, yawTo(a, b.x, b.z) + r.pu[1] * D2R];
    try { const res = combatApply(g, { type: 'hit', target: 'b', weapon: id, n: 1000 + i, ft: Math.round(r.ft), eye: [a.x, a.y, a.z], look, pu: r.pu, ia: r.ia, zone: 'chest' }, 'Ann', PL, 'a', t0 + 5000 + i * w.rateMs); if (res?.dmg > 0) hits++; }
    catch (e) { if (/Recoil out of bounds/.test(e.message)) bounds++; else other.push(e.message); } });
  ok(w.name + ': the host accepts every bullet\'s aim punch (none "Recoil out of bounds")', bounds === 0, bounds);
  ok(w.name + ': under a perfect pull-down the host\'s own trace lands the spray (≥ 90 % of the magazine)', hits >= Math.ceil(w.mag * .9), hits + '/' + w.mag + ' ' + [...new Set(other)].join(','));
  ok(w.name + ': the host bound holds the whole spray with room (punchBound ≥ the pattern)', pat.every(q => q[0] <= pm.p && Math.abs(q[1]) <= pm.y), JSON.stringify(pm));
}
// a forged punch: well past the AK's bound is refused
{ const w = weaponById('ak'), pm = punchBound(w), g = { levels: {} }, t0 = 3e9; startArena(g, { map: 'yard', bots: 0 }, t0); const a = { x: spot.x, y: 9.7, z: spot.z }, b = { x: spot.x + 30, y: 9.7, z: spot.z, yaw: 0 }; a.yaw = yawTo(a, b.x, b.z);
  const PL = [{ id: 'a', name: 'Ann', pose: a }, { id: 'b', name: 'Bo', pose: b }]; arenaApply(g, { type: 'loadout', primary: 'ak' }, 'Ann', PL, t0);
  const pu = [pm.p + 12, 0]; assert.throws(() => combatApply(g, { type: 'hit', target: 'b', weapon: 'ak', n: 5001, ft: 0, eye: [a.x, a.y, a.z], look: [pitchTo(a, b.x, 7.9, b.z) - pu[0] * D2R, yawTo(a, b.x, b.z)], pu, ia: w.acc.stand, zone: 'chest' }, 'Ann', PL, 'a', t0 + 5000), /Recoil out of bounds/); n++;
  ok('the AK\'s bound is tight enough to mean something (< 25° up, < 20° sideways)', pm.p < 25 && pm.y < 20, JSON.stringify(pm)); }
// a reset (a switch, a respawn: resetAim) drops the punch and its velocity: the next first bullet is on the crosshair
{ T = 7e6; const { P, reports } = rig('ak'); P.button(0, true); frames(P, 60, 450, 9); P.button(0, false); P.reset(); T += 50; P.update(.016); P.equip('ak'); T += 1100; P.update(.016); P.button(0, true); frames(P, 60, 30, 2); P.button(0, false);
  ok('after a reset the next first bullet is exactly on the crosshair', reports.length >= 6 && reports.at(-1).pu[0] === 0 && reports.at(-1).pu[1] === 0, JSON.stringify(reports.at(-1)?.pu)); }

console.log(`PASS: gd-spray · ${n} checks (Source random stream, CS2 recoil tables from weapons.vdata: blend, suppression, scoped / fan modes; spray sizes within 5 % of CS2's measured AK-47 / M4A4 / M4A1-S / Galil / FAMAS; directions; always-on decay 8 /s + 18 °/s, velocity 4.5 /s; scale 2 and 45 % tracking; weapons.js sprays = the patterns at 30/60/144 fps; the host accepts every bullet's punch and refuses a forged one)`);
