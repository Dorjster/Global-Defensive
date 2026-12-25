// 1.9.13 — shooting as CS:GO (the owner: "make it exact as csgo"; only the shooting, nothing else). Reference: CS:GO's last
// items_game.txt (SteamDB GameTracking-CSGO @64b7772, CS:GO 1568, May 2023), read once; the numbers below are its values.
//  · every gun's accuracy, recoil and spray seed equal CS:GO's (CS2 kept them for 30 of 35 guns; MP9, MP7, MP5-SD, FAMAS and
//    the Zeus now take CS:GO's);
//  · first shot standing still: only the standing floor + the gun's spread (AK: 6.41 + 0.6 thousandths ≈ 0.4°);
//  · counter-strafe: no movement inaccuracy at or under 34 % of the gun's speed, all of it at 95 % (CS:GO's curve);
//  · the spray index recovers with the gun's own CS:GO recovery time (×0.1 per recovery time), not a fixed rate per kind;
//  · the camera shows 45 % of the punch at once (no easing).
//   node tests/gd-csgo-shooting.mjs
import { readFileSync } from 'node:fs';
import { weaponById, accOf, createAim, recoilRest, recoveryTime, movePenalty, inaccuracyOf, accuracyDecay, RI_ZERO } from '../dist/weapons-data.js';
let n = 0, bad = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('FAIL ' + m); } else if (process.env.V) console.log('PASS ' + m); };
const near = (a, b, e = 1e-6) => Math.abs(a - b) <= e;
// CS:GO items_game.txt, thousandths for accuracy: [spread, stand, crouch, move, jump, land, fire, recStand, recCrouch, recStandFinal, recCrouchFinal], recoil [mag, magVar, angle, angleVar], seed
const CSGO = {
  ak: [[.6, 6.41, 4.81, 175.059998, 140.759995, .242, 7.8, .368, .305257, .506, .419728], [30, 0, 0, 70], 223],
  m4: [[.6, 4.9, 4.1, 137.880005, 97.269997, .192, 7, .338941, .2421, .466044, .332888], [23, 0, 0, 70], 38965],
  sniper: [[.2, 80.800003, 60.599998, 176.479996, 133.830002, .307, 53.849998, .34539, .24671, .34539, .24671], [78, 15, 0, 20], 4100],
  deagle: [[2, 4.2, 2.18, 48.099998, 40.549999, .043, 72.230003, .8112, .449927, .8112, .449927], [48.200001, 18, 0, 60], 1454],
  mp9: [[.6, 9, 5.5, 29.04, 18.43, .056, 3.7], [19, 1, 0, 70], 50729],
  mp7: [[.6, 10, 5.92, 19.86, 59.6, .115, 2.18], [16, 1, 0, 70], 61649],
  smg: [[.6, 10, 5.92, 30, 59.6, .115, 2.18], [16, 1, 0, 70], 61649],
  famas: [[.6, 9.85, 7.39, 99.34, 110.39, .205, 6.05], [20, 1, 0, 60], 39623],
};
const K = ['spread', 'stand', 'crouch', 'move', 'jump', 'land', 'fire', 'recStand', 'recCrouch', 'recStandFinal', 'recCrouchFinal'];
for (const [id, [acc, [mag, magVar, angle, angleVar], seed]] of Object.entries(CSGO)) {
  const w = weaponById(id), a = w.acc, bad0 = [];
  acc.forEach((v, i) => { const k = K[i], g = i < 7 ? a[k] * 1000 : a[k]; if (!near(g, v, 1e-3)) bad0.push(`${k} ${g}≠${v}`); });
  if (w.recoil.mag !== mag || w.recoil.magVar !== magVar || w.recoil.angle !== angle || w.recoil.angleVar !== angleVar) bad0.push('recoil ' + JSON.stringify(w.recoil));
  if (w.recoilSeed !== seed) bad0.push('seed ' + w.recoilSeed);
  ok(!bad0.length, `${w.name}: CS:GO's accuracy, recoil and spray seed (${bad0.join(', ') || 'all equal'})`);
}
{ const z = weaponById('zeus').acc; ok(near(z.spread, .002) && near(z.stand, .001) && near(z.jump, .09296) && near(z.fire, .02212) && near(z.recStand, .345388), 'Zeus x27: CS:GO\'s accuracy'); }
// first shot standing still: the floor (stand) + nothing from movement
{ const w = weaponById('ak'), a = accOf(w), st = createAim(); accuracyDecay(st, a, 1, false, false);
  const inacc = inaccuracyOf(a, st, { speed: 0, max: w.speed, onGround: true, vy: 0 });
  ok(near(inacc, .00641) && near(a.spread, .0006), `AK-47 first shot standing: inaccuracy 6.41 + spread 0.6 thousandths (${(inacc * 1000).toFixed(2)})`);
  const deg = Math.atan(inacc + a.spread) * 180 / Math.PI; ok(deg > .38 && deg < .41, `AK-47 first-shot cone ≈ 0.4° (${deg.toFixed(3)}°)`); }
// counter-strafe: CS:GO's movement curve (34 % → 95 % of the gun's speed)
{ const w = weaponById('ak'), a = accOf(w), max = w.speed, mp = s => movePenalty(a, { speed: s, max, onGround: true, vy: 0 });
  ok(mp(max * .34) === 0 && mp(max * .2) === 0, 'counter-strafed (≤ 34 % of the gun\'s speed): no movement inaccuracy');
  ok(near(mp(max * .95), a.move) && near(mp(max), a.move) && near(mp(max * .645), a.move * .5, 1e-9), 'at 95 % and over: the full move inaccuracy; halfway (64.5 %): half'); }
// the spray index's reset: the gun's own CS:GO recovery time
{ const w = weaponById('ak'), a = accOf(w);
  const st = { ri: 29 }; recoilRest(st, w, recoveryTime(a, false, false, 29), a, false, false);
  ok(near(st.ri, 2.9, 1e-9), `AK-47 after a full spray: ×0.1 in its final recovery time 0.506 s (index ${st.ri.toFixed(3)}; the old rule left 22.9)`);
  const s2 = { ri: 29 }; for (let i = 0; i < 100; i++) recoilRest(s2, w, .01, a, false, false);
  ok(s2.ri < 1, `AK-47 one second after a full spray: back at the start of the pattern (index ${s2.ri.toFixed(3)}; the old rule left 17)`);
  const s3 = { ri: 3 }; for (let i = 0; i < 40; i++) recoilRest(s3, w, .01, a, false, false); const at4 = s3.ri; for (let i = 0; i < 40; i++) recoilRest(s3, w, .01, a, false, false);
  ok(at4 < .35 && s3.ri === 0 && RI_ZERO === .05, `a 3-bullet burst: about a tenth left after 0.4 s (${at4.toFixed(3)}), exactly 0 by 0.8 s`);
  const c = { ri: 10 }, s = { ri: 10 }; recoilRest(c, w, .2, a, true, false); recoilRest(s, w, .2, a, false, false);
  ok(c.ri < s.ri, 'crouched recovers faster than standing (CS:GO\'s crouch recovery times)');
  const awp = weaponById('sniper'), b = { ri: 1 }; recoilRest(b, awp, .1, accOf(awp), false, false); ok(b.ri < 1, 'bolt-action: steps down as before'); }
// the camera: 45 % of the punch, at once
{ const lab = readFileSync(new URL('../dist/lab.js', import.meta.url), 'utf8'), wj = readFileSync(new URL('../dist/weapons.js', import.meta.url), 'utf8');
  ok(/viewPunch\.pitch=pu\.pitch\*tv;viewPunch\.yaw=pu\.yaw\*tv;/.test(lab) && !/viewPunch\.pitch\+=\(pu\.pitch\*tv-viewPunch\.pitch\)\*k/.test(lab), 'the view shows 45 % of the punch at once (no easing behind the bullets)');
  ok(/recoilRest\(A, w, Math\.min\(dt, rest\), a, MV\.ducked, MV\.ladder\)/.test(wj), 'the client\'s rest passes the accuracy in force and crouch / ladder'); }
console.log((bad ? 'FAIL' : 'PASS') + ': gd-csgo-shooting · ' + (n - bad) + '/' + n + ' checks (CS:GO accuracy / recoil / seeds, first shot, counter-strafe, spray reset, view punch)'); process.exit(bad ? 1 : 0);
