// b9 — CS2's C4 blast: the per-map damage and range (bombradius, 3.5 ×, Gaussian σ = R / 3), kevlar's .5 / .5, walls
// ignored, the wave front (225 + 2100 t HU) and each body hurt as it arrives (after the round is won), the world as
// attacker (no kill, money or stats; the feed's C4 icon and the victim only), the victim's damage indicator toward the bomb
// (combat.hx / hxr), the red screen's timing.
//   node tests/gd-c4-blast.mjs
import { c4Blast, c4Raw, c4Damage, arriveAt, waveRadius, c4Pending, redAlpha, spriteAlpha, WAVE, RED, HU, C4_MAP_DMG } from '../dist/gd-c4-blast.js';
import { hitDamage, weaponById } from '../dist/weapons-data.js';
const { startArena, arenaTick, arenaApply } = await import('../dist/arena-logic.js');
const { ARENA_MAPS } = await import('../dist/arena-maps.js');
const { ARENA } = await import('../dist/facility-layout.js');
let seed = 5; Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
let pass = 0, fail = 0; const ok = (name, c, info = '') => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + name + (info !== '' ? ' · ' + info : '')); };
// ── The numbers ──
ok('per-map bombradius (CS2 files): dust2 700, mirage / nuke / ancient / overpass 650, inferno / cache 600, anubis 450, ours 500', C4_MAP_DMG.dust2 === 700 && C4_MAP_DMG.nuke === 650 && C4_MAP_DMG.inferno === 600 && C4_MAP_DMG.anubis === 450 && c4Blast('yard').D === 500);
ok('range 3.5 × D, σ = R / 3', c4Blast('nuke').R === 2275 && Math.abs(c4Blast('nuke').sigma - 2275 / 3) < 1e-9);
ok('nuke at 1300 HU: 150 (lethal, as the recording)', c4Raw(1300, 650) === 150, c4Raw(1300, 650));
ok('…with kevlar 75, the vest losing 38', (r => r.hp === 75 && r.armorLoss === 38)(c4Damage(1300, { kevlar: 100, helmet: false }, 650, hitDamage)), JSON.stringify(c4Damage(1300, { kevlar: 100 }, 650, hitDamage)));
ok('lethal radius, no armour: dust2 ≤ 1611 HU, ours ≤ 1047', c4Raw(1605, 700) >= 100 && c4Raw(1620, 700) < 100 && c4Raw(1045, 500) >= 100 && c4Raw(1052, 500) < 100);
ok('nothing past the range', c4Raw(2451, 700) === 0 && c4Raw(2449, 700) > 0);
ok('the vest runs out: the rest goes to health (hitDamage, ap .5)', c4Damage(200, { kevlar: 10 }, 700, hitDamage).hp === c4Raw(200, 700) - 20, c4Damage(200, { kevlar: 10 }, 700, hitDamage).hp);
ok('the front: 225 HU at the blast, 1800 at 0.75 s (explosion_c4_distort01d_1k)', waveRadius(0) === 225 && Math.abs(waveRadius(.75) - 1800) < 1e-9);
ok('…reaches 1300 HU at 0.51 s (the recording: 0.43–0.53)', Math.abs(arriveAt(0, 1300) - 512) < 1, arriveAt(0, 1300).toFixed(0) + ' ms');
{ const L = c4Pending({ x: 0, y: 0, z: 0, at: 1000, D: 500 }, [{ name: 'far', x: 1500 * HU, z: 0, fy: 0 }, { name: 'near', x: 300 * HU, z: 0, fy: 0 }, { name: 'out', x: 1800 * HU, z: 0, fy: 0 }]);
  ok('arrival order: the nearest first, out of range left out', L.length === 2 && L[0].name === 'near' && L[1].name === 'far' && L[0].at < L[1].at, L.map(x => x.name + '@' + x.at.toFixed(0)).join(' ')); }
ok('the red screen: in .1 s, held, out by 6.6 s', redAlpha(.05) > 0 && redAlpha(.05) < redAlpha(.2) && Math.abs(redAlpha(3) - RED.a * RED.scale) < 1e-9 && redAlpha(6.59) < redAlpha(5) && redAlpha(6.7) === 0);
ok('the sprite fades over its .75 s life', spriteAlpha(0) === 1 && spriteAlpha(.4) < 1 && spriteAlpha(.4) > 0 && spriteAlpha(.76) === 0);
// ── On the host: a round blown up ──
const M = ARENA_MAPS.dust2, key = s => s.toLowerCase();
function blowUp({ armor = false, names = ['Ann', 'Bob', 'Cid'] } = {}) { let t = 9e9; const G = { levels: {} }; startArena(G, { map: 'dust2', kind: 'defuse', bots: 0, freezeS: 1 }, t);
  const sp = M.t[0], fy = M.nav ? M.nav.floorAt(sp[0], sp[1]) || 0 : 0, P = names.map((nm, i) => ({ id: nm, name: nm, pose: { x: ARENA.cx + sp[0] + i * .1, y: fy + 9.7, z: ARENA.cz + sp[1], yaw: 0, fy } }));
  const tick = ms => { for (let i = 0; i < ms / 50; i++) { t += 50; arenaTick(G, P, .05, t); for (const p of P) { const s = G.combat.spawnTo?.[key(p.name)]; if (s && s.at !== p.seen) { p.seen = s.at; p.pose.x = s.x; p.pose.z = s.z; p.pose.y = (s.y ?? fy) + 9.7; } } } };
  tick(3000); const C = G.combat, r = C.d.round; for (const p of P) p.pose.fy = p.pose.y - 9.7;
  // the bomb 300 HU (Ann), 1000 HU (Bob) and 2400 HU (Cid) away, level with their feet
  const b = { x: P[0].pose.x - 300 * HU, y: P[0].pose.fy + 36 * HU, z: P[0].pose.z }; P[1].pose.x = b.x + 1000 * HU; P[1].pose.z = b.z; P[1].pose.y = P[0].pose.y; P[2].pose.x = b.x + 2400 * HU; P[2].pose.z = b.z; P[2].pose.y = P[0].pose.y; for (const p of P) p.pose.fy = p.pose.y - 9.7;
  if (armor) for (const p of P) (C.armor ??= {})[key(p.name)] = { kevlar: 100, helmet: true };
  r.phase = 'planted'; r.planted = { x: b.x, y: P[0].pose.fy, z: b.z, site: 'A', at: t, explodeAt: t + 40, by: 'Ann' }; tick(50);
  return { G, C, P, t: () => t, tick, b }; }
{ const S = blowUp(), C = S.C, r = C.d.round, hp = n => C.hp[key(n)] ?? 100, k0 = JSON.stringify(C.kills);
  ok('the bomb goes off: the round is won by the Ts at once (reason bomb), r.boom on the round', r.phase === 'over' && r.reason === 'bomb' && r.winner === 't' && r.boom && r.boom.D === 700, r.phase + ' ' + r.reason);
  ok('…nobody hurt yet (the wave has not reached them)', hp('Ann') === 100 && hp('Bob') === 100);
  S.tick(100); ok('Ann (300 HU) hurt when the front reaches her (36 ms) — killed', C.down?.[key('Ann')]?.wid === 'c4', JSON.stringify(C.down?.[key('Ann')] || {}));
  ok('…Bob (1000 HU, 369 ms) not yet', hp('Bob') === 100);
  S.tick(400); ok('Bob hurt at his arrival: 700 · e^(−1000²/2σ²) through no armour, dead', !!C.down?.[key('Bob')] || hp('Bob') === 100 - c4Raw(Math.hypot(1000, 36 - 36), 700), hp('Bob') + ' / raw ' + c4Raw(1000, 700));
  S.tick(1500); ok('Cid (2400 HU, inside dust2\'s 2450) takes a little', hp('Cid') < 100 && hp('Cid') > 90, hp('Cid'));
  ok('no kill credited to anyone (the world): kills unchanged', JSON.stringify(C.kills) === k0, JSON.stringify(C.kills));
  const row = C.feed.find(f => key(f.target) === 'ann'); ok('kill feed: the C4 icon and the victim only (world 1)', row?.wid === 'c4' && row.world === 1 && !row.assist, JSON.stringify(row));
  ok('the victim\'s damage indicator toward the bomb (hx stamp, hxr blast → victim)', C.hx?.[key('Cid')] > 0 && C.hxr?.[key('Cid')]?.[0] === 1, JSON.stringify(C.hxr?.[key('Cid')]));
  ok('the planter dies to his own bomb (CS2: everyone in range)', !!C.down?.[key('Ann')]);
  ok('each body hurt once', (() => { const h = hp('Cid'); S.tick(1000); return hp('Cid') === h; })()); }
{ const S = blowUp({ armor: true }), C = S.C; S.tick(2500); const raw = c4Raw(2400, 700), want = Math.max(1, Math.floor(raw * .5));
  ok('kevlar halves it (Cid: ' + raw + ' → ' + want + ')', (C.hp[key('Cid')] ?? 100) === 100 - want, C.hp[key('Cid')]); }
// a player named "C4" (a legal name) on the victims' team: the bomb is still the world — full damage, no self-hit rule
{ const S = blowUp({ names: ['Ann', 'Bob', 'C4'] }), C = S.C; S.tick(600); const raw = c4Raw(1000, 700);
  ok('a player named "C4" changes nothing: Bob takes the bomb\'s full damage', !!C.down?.[key('Bob')] || C.hp[key('Bob')] === 100 - raw, C.hp[key('Bob')]);
  ok('…and the world attacker is "#C4" (no player name can hold "#")', C.feed.some(f => f.wid === 'c4' && f.by === '#C4' && f.world === 1), JSON.stringify(C.feed[0])); }
// paused between the blast and the wave's arrival: on unpause the wave goes on from where it was (boom.at shifted)
{ const S = blowUp(), C = S.C, at0 = C.d.round.boom.at; arenaApply(S.G, { type: 'pause', on: true }, 'Ann', S.P, S.t()); S.tick(5000); ok('paused: the wave hurts nobody (Bob, 1000 HU, still 100)', (C.hp[key('Bob')] ?? 100) === 100 && !C.down?.[key('Bob')]);
  arenaApply(S.G, { type: 'pause', on: false }, 'Ann', S.P, S.t()); ok('unpaused: boom.at moved on by the pause', C.d.round.boom.at - at0 >= 5000, C.d.round.boom.at - at0);
  S.tick(150); ok('…Ann (300 HU) hurt first, Bob (1000 HU) not yet — the wave\'s order kept', !!C.down?.[key('Ann')] && (C.hp[key('Bob')] ?? 100) === 100, JSON.stringify(C.hp)); }
console.log(`\n${fail ? 'FAIL' : 'PASS'}: gd-c4-blast · ${pass}/${pass + fail}`); process.exit(fail ? 1 : 0);
