// Global Defensive 1.9.2 · ITEM 10 over the real LAN room (lan/room.mjs, in-process, players made of plain HTTP — no
// browser): the burst / silencer mode a client asks for in its pose (shot.wm) is sanitised, taken by the host on its
// clock (combat.wm) and relayed to everyone as the host's mode; a hit claiming the new mode before CS2's
// WPN_SILENCER_DETACH moment is refused by the host; one after it counts; a gun without modes carries no wm.
// (The muted browser e2e of the same over two pages, with the user's CS2 assets, is deferred to after stage 5.)
//   node tests/gd-weapon-modes-lan.mjs
import assert from 'node:assert/strict'; import os from 'node:os'; import path from 'node:path'; import { mkdtempSync } from 'node:fs';
import { startRoom } from '../lan/room.mjs';
import { startArena, arenaApply } from '../dist/arena-logic.js';
import { weaponMode, lastSwitch } from '../dist/combat-logic.js';
import { SILENCER, MODE_SWITCH_SLACK_MS } from '../dist/gd-weapon-modes.js';
let n = 0; const ok = (name, c, d = '') => { n++; assert(c, name + (d ? ' · ' + d : '')); console.log('PASS ' + name); };
const room = await startRoom({ port: 0, bind: '127.0.0.1', savePath: path.join(mkdtempSync(path.join(os.tmpdir(), 'wm-')), 's.json'), roomCode: 'MODE01', hostKey: 'k', log: () => {}, error: () => {} });
const base = 'http://127.0.0.1:' + room.port, post = (route, body, token) => fetch(base + '/api/' + route, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { 'X-Player-Token': token } : {}) }, body: JSON.stringify(body) }).then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
const join = async (name, hostKey) => (await post('join', { code: 'MODE01', name, ...(hostKey ? { hostKey } : {}) })).body;
const wait = ms => new Promise(r => setTimeout(r, ms));
try {
  const ann = await join('Ann', 'k'), bo = await join('Bo'); ok('two players joined the room', !!ann.token && !!bo.token);
  let roster = []; const ctl = new AbortController();
  fetch(base + '/api/events?token=' + bo.token, { signal: ctl.signal }).then(async r => { const rd = r.body.getReader(), dec = new TextDecoder(); let buf = '';
    for (;;) { const { value, done } = await rd.read(); if (done) break; buf += dec.decode(value); let i;
      while ((i = buf.indexOf('\n\n')) >= 0) { const msg = buf.slice(0, i); buf = buf.slice(i + 2); const type = /^event: (.*)$/m.exec(msg)?.[1], data = /^data: (.*)$/m.exec(msg)?.[1]; if (type !== 'players' || !data) continue; try { roster = JSON.parse(data); } catch {} } } }).catch(() => {});
  await wait(300); const g = room.world.operations.game; startArena(g, { map: 'yard', bots: 0 }, Date.now()); await wait(300);
  const { ARENA_MAPS, mapBoxes, segmentClear } = await import('../dist/arena-maps.js'), { ARENA } = await import('../dist/facility-layout.js'), yb = mapBoxes(ARENA_MAPS.yard, ARENA.cx, ARENA.cz);
  const spot = (() => { for (let x = -120; x < 120; x += 4) for (let z = -120; z < 120; z += 4) { const a = { x: ARENA.cx + x, z: ARENA.cz + z }, b = { x: a.x, z: a.z - 30 }; if ([a, b].every(p => !yb.some(q => p.x > q.minX - 3 && p.x < q.maxX + 3 && p.z > q.minZ - 3 && p.z < q.maxZ + 3)) && [2, 7, 10].every(h => segmentClear(yb, a.x, 9.7, a.z, b.x, h, b.z))) return a; } })();
  const players = [{ id: ann.id, name: 'Ann', pose: { x: spot.x, y: 9.7, z: spot.z } }, { id: bo.id, name: 'Bo', pose: { x: spot.x, y: 9.7, z: spot.z - 30 } }];
  arenaApply(g, { type: 'loadout', primary: 'm4s' }, 'Ann', players, Date.now()); g.combat.safe = {};
  let ct = 1000; const shotN = 1e6 + 77; let sn = shotN;
  const pose = (p, o, shot = {}) => post('pose', { pose: { x: o.x, y: 9.7, z: o.z, yaw: 0, active: true, ct: ct += 33, gun: true, weapon: o.weapon, shot: { n: sn, r: 1000, pitch: 0, ...shot } } }, p.token);
  const mine = async (id, pred = () => true) => { for (let k = 0; k < 30; k++) { await wait(50); const q = roster.find(x => x.id === id)?.pose; if (q && pred(q)) return q; } return roster.find(x => x.id === id)?.pose; };
  await pose(bo, { x: spot.x, z: spot.z - 30, weapon: 'knife' }); await pose(ann, { x: spot.x, z: spot.z, weapon: 'm4s' }, { wm: 1, w: 'm4s' });
  let q = await mine(ann.id, q => q.shot?.w === 'm4s'); ok('the default: the host relays shot.wm 1 (silencer on) for Ann\'s M4A1-S; no combat.wm written', q?.shot?.wm === 1 && !g.combat.wm?.ann, JSON.stringify(q?.shot));
  const t0 = Date.now(); let r = await pose(ann, { x: spot.x, z: spot.z, weapon: 'm4s' }, { wm: 0, w: 'm4s' }); q = await mine(ann.id, q => q.shot?.wm === 0);
  ok('a pose asking for the silencer off: taken on the host\'s clock (combat.wm.ann.m4s 0), relayed to Bo as shot.wm 0', r.status === 200 && weaponMode(g, 'Ann', 'm4s') === 0 && g.combat.wm?.ann?.m4s === 0 && q?.shot?.wm === 0 && Math.abs(lastSwitch(g, 'Ann').at - t0) < 1000, JSON.stringify({ wm: g.combat.wm, s: q?.shot?.wm }));
  const look = [Math.atan2(7.9 - 9.7, 30), 0], hit = (nn, sc) => ({ type: 'hit', target: bo.id, weapon: 'm4s', n: nn, ft: Date.now() % 1e7, eye: [spot.x, 9.7, spot.z], look, pu: [0, 0], ia: .0049, zone: 'chest', sc, match: g.arena.match });
  r = await post('combat', { action: hit(++sn, 0) }, ann.token);
  ok('a hit in the new mode right away: refused by the host (Still detaching the silencer)', r.status === 400 && r.body.error === 'Still detaching the silencer', JSON.stringify(r.body));
  r = await pose(ann, { x: spot.x, z: spot.z, weapon: 'm4s' }, { wm: 'x', w: 'm4s' }); await wait(200); q = await mine(ann.id);
  ok('a malformed wm is dropped by the room (no switch, no error): the host\'s mode stays', r.status === 200 && weaponMode(g, 'Ann', 'm4s') === 0 && q?.shot?.wm === 0);
  await wait(Math.max(0, SILENCER.m4s.offMs - MODE_SWITCH_SLACK_MS - (Date.now() - t0) + 60)); g.combat.hp.bo = 100; if (g.combat.down) delete g.combat.down.bo;
  r = await post('combat', { action: hit(++sn, 0) }, ann.token);
  ok('after CS2\'s WPN_SILENCER_DETACH (3.267 s, less the slack): the hit counts — traced with the silencer off', r.status === 200 && r.body.result && typeof r.body.result === 'object', JSON.stringify(r.body).slice(0, 200));
  r = await pose(ann, { x: spot.x, z: spot.z, weapon: 'knife' }, { wm: 1, w: 'm4s' }); q = await mine(ann.id, q => q.weapon === 'knife');
  ok('the knife in hand (no modes) carries no wm in the relayed pose, and asks the M4A1-S nothing', q?.shot?.wm === undefined && weaponMode(g, 'Ann', 'm4s') === 0, JSON.stringify(q?.shot));
  ctl.abort();
} finally { await room.close?.(); }
console.log(`gd-weapon-modes-lan: ${n} checks passed`); process.exit(0);
