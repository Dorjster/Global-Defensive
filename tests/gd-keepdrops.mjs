// keepdrops (GD 1.9.2, item 4) — what lies on the ground in Defuse, and for how long, as CS2 competitive has it:
//  · a dropped item lies until the round restart: weapon_auto_cleanup_time 0 (no 60 s lifetime) and
//    weapon_max_before_cleanup 0 (no count cap) [WEB-depot convars.txt + gamemode_competitive.cfg]; GD keeps a 48-item
//    ceiling of its own for low-end pages (GROUND_MAX_DEFUSE), never reached by a round's deaths;
//  · b15 ITEM 4 (the owner's parity document): dropped guns, grenades and the Zeus lie on into the next rounds (same id,
//    pose and rounds); a round start removes only the C4 and defuse kits; the ground is wiped where everyone's gear
//    resets (warmup, restart, first round of the match and of each half, each overtime block and half) [GD];
//  · someone who leaves mid-round dies where they stood and drops what a death drops (mp_disconnect_kills_players 1,
//    "kill them first (triggering item drops, stats, etc.)"): best gun with its rounds, a grenade, the Zeus, the kit;
//    a 3 s blip that comes back changes nothing; not in the warmup or a paused match; back in the same round: dead.
//  · Deathmatch and Practice are unchanged: 60 s lifetime, 24 items, nothing drops on leaving.
// A scripted two-round replay on the built-in Dust II (runs everywhere; the LAN/browser run is tests/browser/gd-keepdrops-lan-e2e.mjs).
//   node tests/gd-keepdrops.mjs
import { startArena, arenaApply, arenaTick, GROUND_MS, GROUND_MAX, GROUND_MAX_DEFUSE, LEAVE_MS } from '../dist/arena-logic.js';
import { DEFUSE, newRound, keptGround } from '../dist/arena-defuse.js';
import { isDown, applyHit } from '../dist/combat-logic.js';
import { ARENA_MAPS } from '../dist/arena-maps.js';
import { ARENA } from '../dist/facility-layout.js';
import { weaponById, EYE } from '../dist/weapons-data.js';
let seed = 97; Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
let pass = 0, fail = 0; const ok = (name, c, info = '') => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + name + (info !== '' ? ' · ' + info : '')); };
const tryA = (...a) => { try { return arenaApply(...a); } catch (e) { return 'ERR ' + e.message; } };
const M = ARENA_MAPS.dust2, at = ([x, z], yaw = 0) => ({ x: ARENA.cx + x, y: EYE + (M.nav ? M.nav.floorAt(x, z) || 0 : 0), z: ARENA.cz + z, yaw });
const items = (g, id) => (g.combat.ground || []).filter(x => !id || x.item === id);

ok('constants: Defuse ceiling 48 (OURS), Deathmatch 24 / 60 s, a leaver dies after 3 s gone', GROUND_MAX_DEFUSE === 48 && GROUND_MAX === 24 && GROUND_MS === 60000 && LEAVE_MS === 3000);

// ── Defuse: a two-round replay ──
{ let t = 8e9; const g = { levels: {} }; startArena(g, { map: 'dust2', kind: 'defuse', bots: 0, freezeS: 0 }, t); const C = g.combat, d = C.d;
  const P = [{ name: 'Ann', pose: at(M.t[0]) }, { name: 'Dee', pose: at(M.t[1]) }, { name: 'Cy', pose: at(M.ct[0], 1.1) }, { name: 'Bo', pose: at(M.ct[1]) }];
  const tick = ms => { for (let i = 0; i < ms / 50; i++) { t += 50; arenaTick(g, P, .05, t); } };
  tick(100); d.teams.ann = d.teams.dee = 't'; d.teams.cy = d.teams.bo = 'ct'; for (const k of ['ann', 'dee', 'cy', 'bo']) d.money[k] = 16000;
  d.round.phase = 'live'; d.round.buyUntil = t + 1e6; d.round.endsAt = t + 1e7; tick(100);
  // Cy buys a rifle, a flash, the Zeus and a kit; Ann a Deagle and a smoke
  const buys = [tryA(g, { type: 'loadout', primary: 'm4' }, 'Cy', P, t), tryA(g, { type: 'buy-nade', kind: 'flash' }, 'Cy', P, t), tryA(g, { type: 'buy-zeus' }, 'Cy', P, t), tryA(g, { type: 'buy-kit' }, 'Cy', P, t), tryA(g, { type: 'loadout', secondary: 'deagle' }, 'Ann', P, t), tryA(g, { type: 'buy-nade', kind: 'smoke' }, 'Ann', P, t)];
  const lc = g.arena.loadout.cy; ok('buys: Cy M4A4 + flash + Zeus + kit, Ann Desert Eagle + smoke', lc.primary === 'm4' && lc.nades.includes('flash') && !!lc.zeus && d.kits.cy === true && g.arena.loadout.ann.secondary === 'deagle', buys.join(' | '));
  g.combat.ammo.cy.m4 = [17, 60];   // (a part-used magazine: it drops with these rounds)
  const money0 = { ...d.money }, kills0 = JSON.stringify(C.kills || {});

  // 1 · lifetime: Ann's G-dropped Deagle lies past Deathmatch's 60 s (CS2 competitive: weapon_auto_cleanup_time 0)
  tryA(g, { type: 'drop', slot: 'secondary', yaw: 0, dx: 0, dy: 0, dz: -1 }, 'Ann', P, t); const de = items(g, 'deagle')[0];
  ok('Ann drops her Desert Eagle (a rigid-body toss every page replays)', !!de && de.fly?.b !== undefined, de && JSON.stringify(de.fly).slice(0, 80));
  tick(GROUND_MS + 2000); ok('…still on the ground ' + (GROUND_MS / 1000 + 2) + ' s later, mid-round (no lifetime in Defuse)', items(g, 'deagle').some(x => x.id === de.id) && d.round.phase === 'live', d.round.phase);

  // 2 · a blip: Bo's page is gone 2 s and back — nothing happens
  { const bo = P.splice(3, 1)[0]; tick(2000); P.push(bo); tick(LEAVE_MS + 500); ok('Bo gone 2 s and back (a Wi-Fi blip): alive, nothing dropped', !isDown(g, 'Bo', t) && !(C.deaths?.bo)); }

  // 3 · Cy leaves mid-round
  const body = { ...P[2].pose }; const n0 = items(g).length; const cy = P.splice(2, 1)[0];
  tick(LEAVE_MS - 500); ok('Cy leaves: for ' + (LEAVE_MS - 500) / 1000 + ' s nothing happens (he may be back)', !isDown(g, 'Cy', t) && items(g).length === n0 && d.kits.cy === true);
  tick(800); const dn = C.down?.cy;
  ok('…gone 3 s: he dies where he stood — no killer (mp_disconnect_kills_players)', isDown(g, 'Cy', t) && dn?.weapon === 'disconnected' && dn.by === '' && C.hp.cy === 0, JSON.stringify(dn));
  ok('…one death on the scoreboard, no kill and no money for anyone', C.deaths.cy === 1 && JSON.stringify(C.kills || {}) === kills0 && JSON.stringify(d.money) === JSON.stringify(money0));
  const ak = items(g, 'm4')[0], fl = items(g, 'flash')[0], ze = items(g, 'zeus')[0], kit = items(g, 'kit')[0];
  ok('…his M4A4 drops with its 17 + 60 rounds', !!ak && ak.ammo?.[0] === 17 && ak.ammo?.[1] === 60 && ak.by === 'Cy', ak && JSON.stringify(ak.ammo));
  ok('…and his flash, his Zeus and his kit (what a death drops)', !!fl && !!ze && !!kit && !d.kits.cy);
  const far = Math.max(...[ak, fl, ze, kit].map(x => Math.hypot(x.x - body.x, x.z - body.z)));
  ok('…all where he last stood (within 3 m)', far < 20, far.toFixed(2) + ' units');
  ok('…each a rigid-body toss (fly: the same flight on every page)', [ak, fl, ze].every(x => x.fly && x.fly.b !== undefined && x.fly.ms > 0) && !!kit.fly);
  ok('…his loadout is the side\'s pistol again (nothing kept for a return)', g.arena.loadout.cy.primary === null && !g.arena.loadout.cy.zeus && !g.arena.loadout.cy.nades.length, JSON.stringify(g.arena.loadout.cy));
  tick(2000); ok('…the drops are not repeated', items(g, 'm4').length === 1 && C.deaths.cy === 1);
  P.push(cy); tick(500); ok('Cy back in the same round: still dead (CS2)', isDown(g, 'Cy', t));
  ok('Bo, the last CT, picks up the M4A4 walking over it once it has landed', (() => { P.find(p => p.name === 'Bo').pose = { x: ak.x, y: (ak.y || 0) + EYE, z: ak.z, yaw: 0 }; tick(300); return g.arena.loadout.bo?.primary === 'm4' && !items(g, 'm4').length; })(), g.arena.loadout.bo?.primary);
  P.find(p => p.name === 'Bo').pose = at(M.ct[1]);

  // 4 · next round: the guns, grenades and Zeus lie on; the C4 and kits go; survivors keep their gear
  const rid = d.round.id; for (let i = 0; i < 10 && !isDown(g, 'Bo', t); i++) applyHit(g, 'Ann', 'Bo', weaponById('ak'), 'head', 20, 1, t);
  tick(200); ok('Bo dies (CTs eliminated): the round ends', d.round.phase !== 'live' && d.round.winner === 't', d.round.phase + ' ' + d.round.winner);
  const before = items(g).map(x => x.item).sort().join(','), m4End = JSON.parse(JSON.stringify(items(g, 'm4')[0] || null));
  ok('…on the ground at the end: Cy\'s flash, Zeus and kit, Ann\'s Deagle and Glock, Bo\'s M4A4', /deagle/.test(before) && /flash/.test(before) && /zeus/.test(before) && /kit/.test(before) && /m4/.test(before), before);
  for (const p of P) p.pose = at(p.name === 'Ann' ? M.t[2] : p.name === 'Dee' ? M.t[3] : p.name === 'Cy' ? M.ct[2] : M.ct[3]);   // (each to a spawn spot with nothing on it: standing on a kept gun would pick it up, as in CS2)
  tick(DEFUSE.nextMs ? DEFUSE.nextMs + 500 : 7500); for (let i = 0; i < 40 && d.round.id === rid; i++) tick(500);
  ok('the next round starts', d.round.id !== rid);
  const after = items(g).map(x => x.item).sort().join(',');
  ok('…the guns, grenades and the Zeus still lie there (owner: weapons stay between Defuse rounds)', /deagle/.test(after) && /flash/.test(after) && /zeus/.test(after) && /m4/.test(after), after);
  ok('…the C4 and kits are gone', !items(g, 'c4').length && !items(g, 'kit').length, after);
  ok('…the same items, untouched: Bo\'s M4A4 keeps its id, place, pose and 17 + 60 rounds', (() => { const m = items(g, 'm4')[0]; return !!m4End && !!m && m.id === m4End.id && m.x === m4End.x && m.z === m4End.z && m.y === m4End.y && JSON.stringify(m.q) === JSON.stringify(m4End.q) && m.ammo[0] === 17 && m.ammo[1] === 60; })(), JSON.stringify(items(g, 'm4').map(x => [x.id, x.by, x.ammo])));
  ok('…Ann (alive) keeps her smoke; Cy and Bo (dead) restart with the CT pistol', g.arena.loadout.ann.nades.includes('smoke') && g.arena.loadout.cy.primary === null && g.arena.loadout.bo.primary === null, JSON.stringify({ ann: g.arena.loadout.ann, cy: g.arena.loadout.cy }));
  ok('…Cy (back) is alive this round', !isDown(g, 'Cy', t));

  // 5 · the ceiling: a buy-and-drop spree stops at 48 items, the C4 kept
  d.round.phase = 'live'; d.round.buyUntil = t + 1e6; d.round.endsAt = t + 1e7; for (const p of P) p.pose = at(p.name === 'Ann' || p.name === 'Dee' ? M.t[P.indexOf(p) % 2] : M.ct[P.indexOf(p) % 2]);
  tryA(g, { type: 'drop', slot: 'bomb', yaw: 0, dx: 0, dy: 0, dz: -1 }, d.bomb.carrier === 'ann' ? 'Ann' : 'Dee', P, t); const hadC4 = items(g, 'c4').length === 1;
  for (let i = 0; i < 60; i++) { d.money.cy = 16000; tryA(g, { type: 'loadout', secondary: i % 2 ? 'deagle' : 'p250' }, 'Cy', P, t); tryA(g, { type: 'drop', slot: 'secondary', yaw: 0, dx: 0, dy: 0, dz: -1 }, 'Cy', P, t); t += 10; }
  ok('a buy-and-drop spree: at most 48 items lie (OURS), the dropped C4 never removed', hadC4 && items(g).length === GROUND_MAX_DEFUSE && items(g, 'c4').length === 1, items(g).length + ' items, c4 ' + items(g, 'c4').length);

  // 6 · no leaver death in a paused match or in the warmup
  d.paused = { at: t }; const dee = P.splice(1, 1)[0]; tick(LEAVE_MS + 1000); ok('paused: Dee leaves for 4 s — not killed (a pause waits for a reconnect)', !isDown(g, 'Dee', t)); P.splice(1, 0, dee); tick(100); d.paused = null;
  d.round.phase = 'warmup'; P.splice(1, 1); tick(LEAVE_MS + 1000); ok('warmup: Dee leaves — not killed (everyone respawns there)', !isDown(g, 'Dee', t)); P.splice(1, 0, dee);
}

// ── Review edge cases: the C4 carrier leaving in the freeze, a spectator leaving, a leaver in the round-end gap, two at once ──
{ const at2 = ([x, z]) => at([x, z]);
  function setup(freezeS) { let t = 9e9; const g = { levels: {} }; startArena(g, { map: 'dust2', kind: 'defuse', bots: 0, freezeS }, t);
    const P = ['A1', 'A2', 'A3', 'A4', 'Sp'].map(name => ({ name, pose: at2(M.t[0]) }));
    const S = { g, P, get t() { return t; }, tick(ms) { for (let i = 0; i < ms / 50; i++) { t += 50; arenaTick(g, P, .05, t); } } };
    S.tick(100); const d = g.combat.d, ph = d.round.phase; d.round.phase = 'warmup'; tryA(g, { type: 'team', team: 'spec' }, 'Sp', P, t); d.round.phase = ph;   // (a side change in a running round waits for the next one)
    const T = P.filter(p => d.teams[p.name.toLowerCase()] === 't'), CT = P.filter(p => d.teams[p.name.toLowerCase()] === 'ct');
    T.forEach((p, i) => p.pose = at2(M.t[i])); CT.forEach((p, i) => p.pose = at2(M.ct[i])); P[4].pose = at2(M.ct[3]);
    for (const p of [...T, ...CT]) { const k = p.name.toLowerCase(); if (g.combat.down?.[k]) { delete g.combat.down[k]; g.combat.hp[k] = 100; } d.money[k] = 16000; }
    g.combat.ground = []; d.bomb.carrier = null; S.T = T; S.CT = CT; return S; }
  { const S = setup(15), { g, P } = S, d = g.combat.d; d.round.phase = 'freeze'; d.round.freezeUntil = S.t + 60000; d.round.buyUntil = S.t + 60000; d.round.endsAt = S.t + 1e6; S.tick(100);
    const [t1, t2] = S.T; d.bomb.carrier = t1.name.toLowerCase(); P.splice(P.indexOf(t1), 1); S.tick(LEAVE_MS + 500);
    ok('freeze: the C4 carrier leaves → dead ("disconnected"), the bomb to the other T, no C4 on the ground', isDown(g, t1.name, S.t) && g.combat.down[t1.name.toLowerCase()].weapon === 'disconnected' && d.bomb.carrier === t2.name.toLowerCase() && !items(g, 'c4').length, d.bomb.carrier + ' · ' + items(g, 'c4').length);
    P.splice(P.findIndex(p => p.name === 'Sp'), 1); S.tick(LEAVE_MS + 500);
    ok('a spectator leaves: not killed, no death counted', g.combat.down?.sp?.weapon === 'spectating' && !g.combat.deaths?.sp, JSON.stringify(g.combat.down?.sp)); }
  { const S = setup(0), { g, P } = S, d = g.combat.d; d.round.phase = 'live'; d.round.endsAt = S.t + 1e7; d.round.buyUntil = S.t + 1e6; S.tick(100);
    const c1 = S.CT[0]; tryA(g, { type: 'loadout', primary: 'm4' }, c1.name, P, S.t); const rid = d.round.id; d.round.endsAt = S.t + 100; S.tick(400);
    P.splice(P.indexOf(c1), 1); S.tick(LEAVE_MS + 500); ok('a CT leaves in the round-end gap: he dies and his M4A4 drops', d.round.phase === 'over' && isDown(g, c1.name, S.t) && items(g, 'm4').length === 1, d.round.phase + ' · ' + items(g).map(x => x.item).join());
    for (let i = 0; i < 60 && d.round.id === rid; i++) S.tick(500); S.tick(500);
    ok('…the next round: his M4A4 still lies there, nothing else (a spectator drops nothing)', d.round.id !== rid && items(g).length === 1 && items(g, 'm4').length === 1, JSON.stringify(items(g).map(x => [x.item, x.by])));
    P.push(c1); S.tick(300); ok('…and he is alive when he comes back', !isDown(g, c1.name, S.t)); }
  { const S = setup(0), { g, P } = S, d = g.combat.d; d.round.phase = 'live'; d.round.endsAt = S.t + 1e7; d.round.buyUntil = S.t + 1e6; S.tick(100);
    const [t1] = S.T, [c1] = S.CT; tryA(g, { type: 'loadout', primary: 'ak' }, t1.name, P, S.t); tryA(g, { type: 'loadout', primary: 'm4' }, c1.name, P, S.t); d.bomb.carrier = t1.name.toLowerCase();
    P.splice(P.indexOf(t1), 1); P.splice(P.indexOf(c1), 1); S.tick(LEAVE_MS + 500);
    ok('two leave in the same tick (one with the C4): both dead, one C4 and both rifles on the ground, the round goes on', isDown(g, t1.name, S.t) && isDown(g, c1.name, S.t) && items(g, 'c4').length === 1 && items(g, 'ak').length === 1 && items(g, 'm4').length === 1 && !d.bomb.carrier && d.round.phase === 'live', items(g).map(x => x.item).join() + ' · ' + d.round.phase); }
}

// ── Deathmatch: unchanged (60 s lifetime, 24 items, a leaver drops nothing) ──
{ let t = 3e9; const g = { levels: {} }; startArena(g, { map: 'yard', bots: 0 }, t); const cx = ARENA.cx, cz = ARENA.cz;
  const P = [{ name: 'Ann', pose: { x: cx, y: EYE, z: cz + 100, yaw: 0 } }, { name: 'Bo', pose: { x: cx + 30, y: EYE, z: cz + 100, yaw: 0 } }];
  const tick = ms => { for (let i = 0; i < ms / 50; i++) { t += 50; arenaTick(g, P, .05, t); } };
  tick(100); for (let i = 0; i < 30; i++) { tryA(g, { type: 'loadout', primary: 'ak' }, 'Ann', P, t); tryA(g, { type: 'drop', slot: 'primary' }, 'Ann', P, t); t += 10; }
  ok('Deathmatch: still at most 24 items', items(g).length === GROUND_MAX, String(items(g).length));
  tick(GROUND_MS + 1000); ok('Deathmatch: dropped guns still go after 60 s', items(g).length === 0, String(items(g).length));
  tryA(g, { type: 'loadout', primary: 'ak' }, 'Bo', P, t); P.pop(); tick(LEAVE_MS + 1000); ok('Deathmatch: a leaver drops nothing', items(g).length === 0 && !isDown(g, 'Bo', t));
}

// ── b15 ITEM 4: keptGround (pure) and where newRound wipes the ground ──
{ const G0 = [{ id: 'g1', item: 'ak', ammo: [3, 10], x: 1 }, { id: 'g2', item: 'c4', x: 2 }, { id: 'g3', item: 'kit', x: 3 }, { id: 'g4', item: 'flash', ammo: null, x: 4 }, { id: 'g5', item: 'zeus', ammo: null, x: 5 }];
  const k = keptGround(G0); ok('keptGround: the C4 and kit go, the rifle, flash and Zeus stay as they are (same objects)', k.map(x => x.id).join() === 'g1,g4,g5' && k[0] === G0[0] && k[0].ammo[0] === 3);
  const kb = keptGround(G0, 'bullets'), km = keptGround(G0, 'magazines'); ok('keptGround: a new reserve model refills the guns in it, not grenades', kb[0].ammo.join() !== '3,10' && km[0].ammo.join() !== '3,10' && kb[1] === G0[3], JSON.stringify([kb[0].ammo, km[0].ammo]));
  ok('keptGround: nothing → []', keptGround(undefined).length === 0 && keptGround([]).length === 0);
  const P = [{ name: 'Ann' }, { name: 'Bo' }].map((p, i) => ({ ...p, pose: at(i ? M.ct[0] : M.t[0]) }));
  const round = (n, extra = {}) => { const g = { levels: {} }; let t = 7e9; startArena(g, { map: 'dust2', kind: 'defuse', bots: 0, freezeS: 0 }, t); arenaTick(g, P, .05, t += 50);
    const d = g.combat.d; d.teams.ann = 't'; d.teams.bo = 'ct'; Object.assign(g.arena, extra); d.n = n; g.combat.ground = G0.map(x => ({ ...x }));
    newRound(g, P, t += 50); return g; };
  const half = DEFUSE.win - 1, reg = 2 * half, ids = g => items(g).map(x => x.id).join();
  ok('newRound mid-half (round 5 → 6): rifle, flash, Zeus kept; C4 and kit gone', ids(round(5)) === 'g1,g4,g5', ids(round(5)));
  ok('newRound into the last round of the first half: kept', ids(round(half - 1)) === 'g1,g4,g5');
  ok('newRound at halftime (sides swap, gear resets): the ground is wiped', ids(round(half)) === '', ids(round(half)));
  ok('newRound into the second half\'s 2nd round: kept', ids(round(half + 1)) === 'g1,g4,g5');
  ok('newRound into the first overtime round (an overtime block, $10,000 and fresh gear): wiped', ids(round(reg)) === '', ids(round(reg)));
  ok('newRound inside an overtime half: kept', ids(round(reg + 1)) === 'g1,g4,g5' && ids(round(reg + 4)) === 'g1,g4,g5');
  ok('newRound at the overtime halftime and the next block: wiped', ids(round(reg + 3)) === '' && ids(round(reg + 6)) === '');
  ok('newRound after a restart: wiped', ids(round(5, { restarting: true })) === '');
  ok('newRound in the warmup: wiped', ids(round(0, { lobby: { started: false } })) === '');
  // the 48 cap counts what lies on from earlier rounds: kept items + new drops never exceed it, the C4 never removed
  { const g = round(5); const d = g.combat.d; d.round.phase = 'live'; d.round.buyUntil = 8e9; d.round.endsAt = 8e9; let t = 7e9 + 200;
    g.combat.ground = Array.from({ length: 47 }, (_, i) => ({ id: 'k' + i, item: 'p250', ammo: [13, 26], x: ARENA.cx, z: ARENA.cz, y: 0, at: t })); d.bomb.carrier = 'ann';
    tryA(g, { type: 'drop', slot: 'bomb', yaw: 0, dx: 0, dy: 0, dz: -1 }, 'Ann', P, t); for (let i = 0; i < 5; i++) { d.money.bo = 16000; tryA(g, { type: 'loadout', secondary: 'deagle' }, 'Bo', P, t); tryA(g, { type: 'drop', slot: 'secondary', yaw: 0, dx: 0, dy: 0, dz: -1 }, 'Bo', P, t += 10); }
    ok('47 items kept from earlier rounds + a C4 + 5 drops: still 48, the C4 kept, the oldest gone first', items(g).length === GROUND_MAX_DEFUSE && items(g, 'c4').length === 1 && !items(g).some(x => x.id === 'k0'), items(g).length + ' · c4 ' + items(g, 'c4').length); }
}

console.log((fail ? 'FAIL' : 'PASS') + ': gd-keepdrops · ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
