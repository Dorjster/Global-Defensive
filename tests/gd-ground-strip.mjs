// Global Defensive (b6 UI): the buy menu's "Dropped Weapons" strip (dist/gd-ground-strip.js) — CS2's
// buymenu__ground-weapons: what lies in your spawn, in the shop's five lanes, merged "2x", nearest first, the C4 for the
// Terrorists only, nothing in flight; the ghost of a group that went (CS2 .gone, 1.5 s); its cost (24 items × 1000 runs);
// and the page's half of CS2's E pickup (dist/gd-pickup-aim.js): the item under the crosshair (not the nearest), the
// prompt's verb (pick up / swap / name only) and the walk-over filling empty slots only.
//   node tests/gd-ground-strip.mjs
const S = await import('../dist/gd-ground-strip.js');
const A = await import('../dist/gd-pickup-aim.js');
const { nadeRefusal, EYE } = await import('../dist/weapons-data.js');
const { USE_R } = await import('../dist/gd-use.js');
const { ARENA_MAPS, inBuyZone } = await import('../dist/arena-maps.js');
const { DEFUSE } = await import('../dist/arena-defuse.js');
const { PICK_R } = await import('../dist/arena-logic.js');
let fails = 0, n = 0; const ok = (c, m, x = '') => { n++; if (!c) { fails++; console.error('FAIL:', m, x); } else console.log('ok  ', m); };

// A spawn: the T buy zone is "within 45 of (0, 0)" here (a stand-in for arena-maps' test, which the real page passes).
const zone = (x, z) => Math.hypot(x, z) <= 45, now = 1e6;
const it = (id, item, x, z, extra = {}) => ({ id, item, x, y: 0, z, at: now - 5000, by: 'ann', team: 't', ammo: [30, 90], ...extra });
const ctx = (side = 't', me = { x: 0, z: 0 }, extra = {}) => ({ me, side, hostNow: now, reach: PICK_R + 3, inZone: zone, skinOf: x => x.skin || null, lookKey: s => s.finish, nameOf: (i, s) => i + (s ? ' | ' + s.finish : ''), titleOf: i => i, ...extra });
const lanesOf = r => r.lanes.map(L => L.map(g => g.item + (g.count > 1 ? '×' + g.count : '')).join(','));

let r = S.groundLanes([it('a', 'ak', 30, 0), it('b', 'p250', 5, 5), it('c', 'smoke', 2, 0), it('d', 'zeus', 1, 1), it('e', 'mac10', 10, 0)], ctx());
ok(lanesOf(r).join(' / ') === 'zeus / p250 / mac10 / ak / smoke', 'an AK 30 u away in the zone → rifles; P250 → pistols; MAC-10 → mid-tier; smoke → grenades; Zeus → gear', lanesOf(r).join(' / '));
ok(S.laneOf('kevlar') === 0 && S.laneOf('zeus') === 0 && S.laneOf('knife') === -1 && S.laneOf('nope') === -1, 'kevlar / Zeus in gear; knives and unknown ids never listed');
r = S.groundLanes([it('b1', 'c4', 3, 0)], ctx('t')); ok(r.lanes[0][0]?.item === 'c4', 'the C4: gear lane for a Terrorist');
r = S.groundLanes([it('b1', 'c4', 3, 0)], ctx('ct')); ok(r.count === 0, '…absent for a CT');
const fly = it('f', 'ak', 3, 0, { at: now - 200, fly: { ms: 700 } });
ok(S.groundLanes([fly], ctx()).count === 0, 'an item in flight is left out');
ok(S.groundLanes([fly], { ...ctx(), hostNow: now + 500 }).count === 1, '…and listed once it lands (at + fly.ms)');
ok(S.groundLanes([it('o', 'ak', 100, 0)], ctx('t', { x: 100 + PICK_R + 2, z: 0 })).count === 1, 'outside the zone but within PICK_R + 3 of you: listed');
ok(S.groundLanes([it('o', 'ak', 100, 0)], ctx('t', { x: 100 + PICK_R + 4, z: 0 })).count === 0, 'outside both: not listed');
r = S.groundLanes([it('g1', 'pistol', 5, 0), it('g2', 'pistol', 8, 0)], ctx()); ok(r.lanes[1].length === 1 && r.lanes[1][0].count === 2 && r.lanes[1][0].ids.join() === 'g1,g2', 'two Glocks merge: "2x"');
r = S.groundLanes([it('s1', 'ak', 5, 0, { skin: { finish: 'redline' } }), it('s2', 'ak', 6, 0, { skin: { finish: 'asiimov' } })], ctx()); ok(r.lanes[3].length === 2, 'the same gun with two owners\' skins: two entries');
r = S.groundLanes([it('n1', 'ak', 20, 0), it('n2', 'sniper', 4, 0), it('n3', 'm4', 9, 0, { team: 'ct' })], ctx()); ok(r.lanes[3].map(g => g.item).join() === 'sniper,m4,ak', 'nearest first', r.lanes[3].map(g => g.item).join());
r = S.groundLanes([it('d1', 'pistol', 5, 0, { by: 'ann' }), it('d2', 'pistol', 6, 0, { by: 'bo', team: 'ct' })], ctx()); ok(r.lanes[1][0].droppers.map(x => x.by + x.team).join() === 'annt,boct', 'droppers kept with their side');
const G = [it('x1', 'ak', 5, 0), it('x2', 'pistol', 5, 3)], s1 = S.stripSignature(S.groundLanes(G, ctx())), s2 = S.stripSignature(S.groundLanes(G, ctx()));
ok(s1 === s2, 'signature stable for the same data'); ok(S.stripSignature(S.groundLanes([G[0]], ctx())) !== s1, '…changes when an item goes');
ok(S.shortTitle('AK-47 | Redline (Field-Tested)') === 'AK-47 | Redline' && S.shortTitle('“Mine” (Field-Tested)') === '“Mine”', 'pill name: the wear dropped, the finish or name tag kept');
{ const { skinTitle } = await import('../dist/skins.js'); const t = S.shortTitle(skinTitle('AK-47', { finish: 'redline', wear: .2, st: true, stickers: [{ id: 'gg' }] })); ok(t === 'AK-47 | Redline', 'a dropped gun\'s pill never says StatTrak™ (removed in 1.9.4), even for an old record asking for it', t); }
// ghosts
{ const prev = new Map(), gone = new Map(); S.trackGone(S.groundLanes(G, ctx()), prev, gone, 0); const ch = S.trackGone(S.groundLanes([G[1]], ctx()), prev, gone, 100);
  ok(ch && gone.size === 1 && [...gone.values()][0].lane === 3, 'a group that went stays as a ghost in its lane');
  S.trackGone(S.groundLanes([G[1]], ctx()), prev, gone, 100 + S.GONE_MS); ok(gone.size === 0, '…for 1.5 s'); }
// the real buy-zone test the page passes (arena-maps, the host's)
{ const mp = ARENA_MAPS.dust2; if (mp?.spawns || mp) { const z = (x, zz) => inBuyZone(mp, 't', x, zz, DEFUSE.buyRadius); ok(typeof z(0, 0) === 'boolean', 'arena-maps inBuyZone usable as the strip\'s zone test'); } }
// cost: 24 items × 1000 runs
{ const L = Array.from({ length: 24 }, (_, i) => it('p' + i, ['ak', 'm4', 'pistol', 'smoke', 'flash', 'mac10', 'sniper', 'deagle'][i % 8], (i * 7) % 40, (i * 11) % 30));
  const c = ctx(); for (let k = 0; k < 200; k++) S.stripSignature(S.groundLanes(L, c)); const t0 = performance.now(); for (let k = 0; k < 1000; k++) S.stripSignature(S.groundLanes(L, c)); const ms = performance.now() - t0;
  ok(ms < 50, `24 items × 1000 calls in ${ms.toFixed(1)} ms (< 50)`); }

// ── E: the item under the crosshair (the host's aim test, gd-use.js) ──
const eye = { x: 0, y: EYE, z: 0 }, norm = (x, y, z) => { const L = Math.hypot(x, y, z); return { x: x / L, y: y / L, z: z / L }; };
const near = it('near', 'pistol', 0, 3), aimedAt = it('far', 'ak', 6, -3);   // (one at your feet to the side, one you look at)
const look = norm(aimedAt.x - eye.x, aimedAt.y + .3 - eye.y, aimedAt.z - eye.z);
ok(A.aimedItem([near, aimedAt], eye, look, { now })?.id === 'far', 'E takes the item under the crosshair, not the nearest');
ok(A.aimedItem([near, aimedAt], eye, norm(0, 1, 0), { now }) === null, 'looking at the sky: nothing');
ok(A.aimedItem([it('t', 'ak', 0, -(USE_R + 6))], eye, norm(0, -.4, -1), { now }) === null, 'beyond CS2\'s use range (80 u from the eye): nothing');
ok(A.aimedItem([it('m', 'ak', 6, -3, { by: 'me', at: now - 300 })], eye, look, { now, mine: 'me' }) === null, 'your own drop in its first second is not offered (the host refuses it too)');
ok(A.aimedItem([aimedAt], eye, look, { now, ok: () => false }) === null, 'an item the page may not offer (the bomb for a CT) is skipped');
// the verb
const V = (item, l, sideT = 't') => A.pickupVerb({ item }, item === 'c4' ? 'bomb' : item === 'zeus' ? 'zeus' : ['smoke', 'flash', 'he'].includes(item) ? 'nades' : item === 'pistol' || item === 'p250' ? 'secondary' : 'primary', l, sideT, nadeRefusal);
ok(V('ak', {}) === 'pickup' && V('ak', { primary: 'm4' }) === 'swap', 'empty primary: "Pick up"; full: "Swap for"');
ok(V('p250', { secondary: null }) === 'pickup' && V('p250', {}) === 'swap', 'pistol slot: null is empty, the starting pistol (undefined) swaps');
ok(V('zeus', { zeus: true }) === 'lookat' && V('zeus', {}) === 'pickup', 'a second Zeus: name only');
ok(V('flash', { nades: ['flash', 'flash'] }) === 'lookat' && V('smoke', { nades: ['flash'] }) === 'pickup', 'grenades over the limit: name only');
ok(V('c4', {}, 'ct') === 'lookat' && V('c4', {}, 't') === 'pickup', 'the bomb: Terrorists pick it up');
ok(A.walkSlotFree('primary', {}) && !A.walkSlotFree('primary', { primary: 'ak' }) && !A.walkSlotFree('secondary', {}) && A.walkSlotFree('secondary', { secondary: null }), 'walk-over: only into an empty slot (never a swap)');

console.log(fails ? `FAIL: gd-ground-strip · ${fails} of ${n}` : `PASS: gd-ground-strip · ${n} checks`); process.exit(fails ? 1 : 0);
