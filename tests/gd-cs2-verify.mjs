// Global Defensive · 1.9.2 ITEM 23 "verify listed values": each value the owner listed, checked against CS2 and pinned
// here so a later change has to touch this test (and GAME-RULES.md) on purpose. Two values differed and were fixed:
//  · Deathmatch armor: CS2's gamemode_deathmatch.cfg sets mp_free_armor 2 — every spawn (first life and each respawn)
//    gets a full vest and a helmet (combat-logic.js spawnArmor). GD used to carry bought armor over and give none.
//  · Tagging delay: CS2 slows you sv_predictable_damage_tag_ticks (2) ticks after the damage (Valve's 8/14/2024 notes):
//    31.25 ms on the host's clock (combat-logic.js TAG_DELAY_MS / tagWait; arena-move.js tag(s, to, wait)).
// The rest is confirmed or kept (labelled) — the table is in UPDATE-1.9.2.md (ITEM 23).
//   node tests/gd-cs2-verify.mjs
import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let n = 0; const ok = (c, m) => { assert(c, m); n++; if (process.env.V) console.log('  ok ' + m); };
const near = (a, b, t = 1e-9) => Math.abs(a - b) <= t;
let seed = 4242; Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const W = await import('../dist/weapons-data.js'), M = await import('../dist/arena-move.js'), CL = await import('../dist/combat-logic.js');
const AL = await import('../dist/arena-logic.js'), DF = await import('../dist/arena-defuse.js'), HB = await import('../dist/gd-hitboxes.js');

// ── 1. eye heights: 64.0626 HU standing (CS2 getpos), 46.045 crouched (kept: CS:GO VEC_DUCK_VIEW) ──
ok(near(M.EYE_GD.stand, 64.0626 * W.HU, 1e-12) && near(M.EYE_GD.duck, 46.045 * W.HU, 1e-12), 'eye: 64.0626 HU standing, 46.045 HU crouched');
// ── 2. fall damage: 580 / 1024 HU/s (CS:GO SDK), sv_falldamage_scale 1 (CS2 convars) ──
ok(M.FALL.safe === 580 && M.FALL.fatal === 1024 && M.fallDamage(580) === 0 && M.fallDamage(1024) === 100 && M.fallDamage(802) === 50, 'fall: safe 580, fatal 1024, (v − 580) × 100 / 444');
// ── 3. tagging: weapons.vdata Large / Small per weapon (the file's values, prefabs resolved) ──
const VDATA = { pistol: [.5, .65], usps: [.5, .65], p2000: [.5, .65], p250: [.5, .65], fiveseven: [.5, .65], cz75: [.5, .65], tec9: [.5, .65], elite: [.5, .65], deagle: [.4, .55], revolver: [.4, .4],
  mac10: [0, 0], mp9: [0, 0], mp7: [0, 0], smg: [0, 0], bizon: [0, 0], ump45: [0, 0], p90: [0, 0], shotgun: [.4, .45], xm1014: [.4, .45], mag7: [.4, .45], sawedoff: [.4, .45],
  galil: [.4, .55], famas: [.4, .55], ak: [.4, .55], m4: [.4, .55], m4s: [.4, .4], sg553: [.4, .55], aug: [.4, .55], ssg08: [.35, .4], sniper: [.35, .4], scar20: [.35, .4], g3sg1: [.5, .65],
  lmg: [.4, .55], negev: [.4, .55], zeus: [.5, .65] };
for (const [id, v] of Object.entries(VDATA)) ok(W.weaponById(id).flinch.join() === v.join(), `tagging ${id}: ${v.join(' / ')} (weapons.vdata)`);
ok(CL.TAG_FALLBACK === .5 && near(CL.flinchTag(1, [0, 0]), .5), 'SMGs: the vdata\'s 0 / 0 stays read as "no value" → .5 [GD]');
// the 2-tick delay (CS2 sv_predictable_damage_tag_ticks 2 at 64 ticks): unit
ok(CL.TAG_DELAY_TICKS === 2 && near(CL.TAG_DELAY_MS, 31.25), 'tag delay: 2 CS2 ticks = 31.25 ms');
ok(near(CL.tagWait({ at: 1000 }, 1000), .03125) && near(CL.tagWait({ at: 1000 }, 1020), .01125, 1e-9) && CL.tagWait({ at: 1000 }, 1040) === 0 && CL.tagWait({}, 5) === 0 && CL.tagWait({ at: 1000 }, 900) <= .03125, 'tagWait: the rest of the 31.25 ms after the host\'s hit, never more, 0 when late');
// scripted movement: run at full speed, take an AK hit's tag with the wait, the slow lands after 31.25 ms (4 ticks of 128)
{ const s = M.createMoveState(0), inp = { wish: [0, -1], weapon: 'ak' }; for (let i = 0; i < 256; i++) M.moveStep(s, inp, null, M.TICK);
  const v0 = Math.hypot(s.vx, s.vz); M.tag(s, .4, CL.TAG_DELAY_MS / 1000); ok(s.velMod === 1 && near(s.tagTo, .4) && s.tagWait > 0, 'tag with a wait: held, not yet slow');
  let t = 0; while (s.velMod === 1 && t < 1) { M.moveStep(s, inp, null, M.TICK); t += M.TICK; }
  ok(near(t, 4 / 128, 1e-9) && s.tagWait === 0 && s.tagTo === 1, `the slow lands ${(t * 1000).toFixed(2)} ms later (4 ticks of 128 = 31.25 ms)`);
  for (let i = 0; i < 16; i++) M.moveStep(s, inp, null, M.TICK);
  ok(Math.hypot(s.vx, s.vz) < v0 * .7, `then you are slowed (${(Math.hypot(s.vx, s.vz) / W.HU).toFixed(0)} of ${(v0 / W.HU).toFixed(0)} HU/s)`);
  const s2 = M.createMoveState(0); M.tag(s2, .5); ok(s2.velMod === .5, 'no wait (fall damage, fire, older callers): at once, as before'); }
// hitTag stamps the hit's host time (seen.at) for tagWait
{ const now = 5e9, g = { mode: 'arena', combat: { hp: { ann: 100, cy: 100 }, down: {}, kills: {}, deaths: {}, feed: [], armor: {} } };
  const r = CL.applyHit(g, 'Cy', 'Ann', W.weaponById('ak'), 'chest', 100, 1, now); CL.bleed(g, 'Ann', r, 0, 10, 0, 0, 0, -1, now); const seen = {};
  ok(near(CL.hitTag(g, 'Ann', 1, seen, now + 10), .4) && seen.at === now && near(CL.tagWait(seen, now + 10), .02125, 1e-9), 'hitTag: seen.at = the hit\'s host time; 21.25 ms left 10 ms later');
  ok(CL.hitTag(g, 'Ann', 1, seen, now + 20) === null && Number.isNaN(seen.at), 'nothing new: null, no stale stamp'); }
// lab.js passes the wait
{ const lab = readFileSync(path.join(root, 'dist/lab.js'), 'utf8'); ok(/HT\.w=m\.tagWait/.test(lab) && /tag\(am,ht\?\?undefined,ht==null\?0:\(HT\.w\?\.\(seen,/.test(lab), 'lab.js onHurt: a weapon\'s / HE\'s tag waits tagWait; others at once'); }
// ── 4. aim punch from hits: GD's approximation kept (CS2's mp_flinch_punch_scale 3 has no formula in the files) ──
ok(W.FLINCH.deg === .06 && W.FLINCH.armored === .15 && W.FLINCH.max === 4, 'aim punch from hits: 0.06°/HP, × 0.15 armored, 4° cap [GD]');
// ── 5. arms and neck: armored, × 1 ──
ok(HB.GROUP_ZONE[4] === 'chest' && HB.GROUP_ZONE[5] === 'chest' && HB.GROUP_ZONE[8] === 'chest', 'arms and neck score as chest (× 1, kevlar)');
// ── 6. armor rounding: HP floor, armor lost rounded up ──
{ const r = W.hitDamage(W.weaponById('ak'), 'chest', 0, 1, { kevlar: 100, helmet: true }); ok(r.hp === 27 && r.armor === 5, 'AK chest on kevlar: 27 HP (27.9 floored), 5 armor (4.05 up)'); }
// ── 7. Zeus: 30 s (CS2 mp_taser_recharge_time 30) ──
ok(W.ZEUS.rechargeMs === 30000, 'Zeus recharge 30 s (mp_taser_recharge_time 30)');
// ── 8. C4: $300 plant / defuse (cash_player_bomb_planted / _defused 300); beeps kept ──
ok(DF.PLANT_AWARD === 300 && DF.DEFUSE_AWARD === 300, 'plant +$300, defuse +$300');
ok(near(DF.beepGapMs(40000), 1000) && near(DF.beepGapMs(0), 150) && near(DF.beepGapMs(20000), 550), 'beeps: max(0.15, 0.1 + 0.9 × left / 40) s (kept, CS:GO)');
// ── 9. planted-C4 radar: on every CT's radar at once (spotted rule stays off) ──
{ const rad = readFileSync(path.join(root, 'dist/gd-radar.js'), 'utf8'); ok(/CT_BOMB_SPOTTED = false/.test(rad), 'planted C4 radar: CT_BOMB_SPOTTED stays off'); }

// ── 10. deathmatch armor on respawn: CS2 mp_free_armor 2 (unit + a scripted deathmatch) ──
ok(CL.DM_FREE_ARMOR === 2, 'deathmatch: mp_free_armor 2 (vest + helmet)');
{ const g = { levels: {} }; let now = 3e9; AL.startArena(g, { map: 'yard', bots: 1 }, now); const players = [{ id: 'p1', name: 'Sam', pose: { x: g.arena.bots[0].x + 30, y: 9.7, z: g.arena.bots[0].z, yaw: 0 } }], bot = g.arena.bots[0];
  ok(CL.freeArmorMode(g) && g.arena.kind === 'dm', 'a deathmatch arena gives free armor');
  AL.arenaTick(g, players, .05, now += 50);
  ok(CL.armorOf(g, 'Sam').kevlar === 100 && CL.armorOf(g, 'Sam').helmet === true, 'first life: Sam spawns with a vest and a helmet');
  ok(CL.armorOf(g, bot.name).kevlar === 100 && CL.armorOf(g, bot.name).helmet === true, 'first life: the bot too');
  // shot during spawn protection: no damage and (fixed) no armor lost either
  { const p = CL.applyHit(g, bot.name, 'Sam', W.weaponById('ak'), 'chest', 100, 1, now); ok(p.safe && CL.armorOf(g, 'Sam').kevlar === 100, 'spawn protection: the shot wears no armor'); }
  now = Math.max(now, g.combat.safe.sam) + 1;
  // shot: the vest wears down; the next tick does not top it up (one gift per life)
  const r = CL.applyHit(g, bot.name, 'Sam', W.weaponById('ak'), 'chest', 100, 1, now);
  const left = 100 - W.hitDamage(W.weaponById('ak'), 'chest', 100, 1, { kevlar: 100, helmet: true }).armor; ok(r.dmg > 0 && left < 100 && CL.armorOf(g, 'Sam').kevlar === left, `an AK chest hit wears the vest to ${left}`);
  AL.arenaTick(g, players, .05, now += 50); ok(CL.armorOf(g, 'Sam').kevlar === left, 'mid-life: never topped up');
  // a buy in deathmatch still works (free) and the life's gift is not given again
  AL.arenaApply(g, { type: 'buy-armor', kind: 'kevlar' }, 'Sam', players, now, { isHost: false }); ok(CL.armorOf(g, 'Sam').kevlar === 100, 'B menu: the vest refilled (free in deathmatch, as before)');
  // killed with the armor shot away: the respawn brings a full set again
  g.combat.armor.sam = { kevlar: 0, helmet: false }; g.combat.hp.sam = 1;
  CL.applyHit(g, bot.name, 'Sam', W.weaponById('ak'), 'chest', 100, 1, now); ok(CL.isDown(g, 'Sam', now), 'Sam is down');
  let t = now; while (CL.isDown(g, 'Sam', t) && t < now + 10000) { t += 50; CL.combatTick(g, t); }
  ok(!CL.isDown(g, 'Sam', t) && CL.armorOf(g, 'Sam').kevlar === 100 && CL.armorOf(g, 'Sam').helmet === true, `the respawn (${((t - now) / 1000).toFixed(2)} s): a vest and a helmet again, at once`);
  AL.arenaTick(g, players, .05, t + 50); ok(CL.armorOf(g, 'Sam').kevlar === 100, 'and not given twice'); }
// (review) a bot's respawn, the next match (rematch: freshMatch clears the per-life marks) and a late joiner each get a full set
{ const g = { levels: {} }; let now = 3.5e9; AL.startArena(g, { map: 'yard', bots: 2 }, now); const bot = g.arena.bots[0], b2 = g.arena.bots[1];
  const players = [{ id: 'p1', name: 'Sam', pose: { x: bot.x + 30, y: 9.7, z: bot.z, yaw: 0 } }]; AL.arenaTick(g, players, .05, now += 50);
  now = Math.max(now, ...Object.values(g.combat.safe || {})) + 1; const bk = bot.name.trim().toLowerCase(); g.combat.armor[bk] = { kevlar: 0, helmet: false }; g.combat.hp[bk] = 1;
  ok(CL.applyHit(g, 'Sam', bot.name, W.weaponById('ak'), 'chest', 100, 1, now).down, 'the bot is down with its armor shot away');
  let t = now; while (CL.isDown(g, bot.name, t) && t < now + 10000) { t += 50; CL.combatTick(g, t); AL.arenaTick(g, players, .05, t); }
  ok(CL.armorOf(g, bot.name).kevlar === 100 && CL.armorOf(g, bot.name).helmet === true, 'the bot respawns with a vest and a helmet');
  const m0 = g.arena.match; g.combat.armor.sam = { kevlar: 0, helmet: false }; g.combat.armor[b2.name.trim().toLowerCase()] = { kevlar: 10, helmet: false }; g.arena.endsAt = t;
  for (let i = 0; i < 400 && g.arena.match === m0; i++) { t += 50; CL.combatTick(g, t); AL.arenaTick(g, players, .05, t); }
  ok(g.arena.match !== m0, 'the match ended and the next one began');
  AL.arenaTick(g, players, .05, t += 50); ok(CL.armorOf(g, 'Sam').kevlar === 100 && CL.armorOf(g, 'Sam').helmet && CL.armorOf(g, b2.name).kevlar === 100, 'next match: everyone starts with a full set again');
  players.push({ id: 'p2', name: 'Lee', pose: null }); AL.arenaTick(g, players, .05, t += 50); ok(CL.armorOf(g, 'Lee').kevlar === 100 && CL.armorOf(g, 'Lee').helmet, 'a late joiner: a full set'); }
// not Defuse (mp_free_armor 0) and not Practice
{ const g = { levels: {} }; AL.startArena(g, { map: 'dust2', kind: 'defuse', bots: 0 }, 4e9); ok(!CL.freeArmorMode(g) || g.arena.kind !== 'dm', 'Defuse: no free armor');
  const players = [{ id: 'p1', name: 'Sam', pose: null }]; ok(CL.spawnArmor(g, 'Sam') === false, 'Defuse: spawnArmor gives nothing'); }
{ const g = { mode: 'arena', arena: { kind: 'dm', practice: { god: {} } }, combat: { down: {}, respawns: {} } }; ok(!CL.freeArmorMode(g) && CL.spawnArmor(g, 'Sam') === false, 'Practice: no free armor (free from the B menu)'); }
console.log(`PASS: gd-cs2-verify · ${n} checks (ITEM 23: eye 64.0626 / 46.045 HU, fall 580 / 1024, tagging per weapons.vdata + CS2's 2-tick delay, aim punch [GD], arms / neck armored, armor rounding, Zeus 30 s, C4 $300 / beeps, C4 radar, deathmatch free vest + helmet each spawn)`);
