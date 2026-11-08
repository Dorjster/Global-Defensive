// Global Defensive's world (dist/gd-world.js), host and page: the game getter, the match from the menu (the arena branch of
// v53's operations.js 'mode' action, kept as it was), 'free' = no match, arena / combat actions routed by the roster's
// names, the host-only rule, skins and knives kept across matches and seeded from the room's save, the gd-1 snapshot and
// restore, and no Infra Simulator state anywhere.
import assert from 'node:assert/strict';
import { createGdWorld, WORLD_FORMAT } from '../dist/gd-world.js';
import { ARENA_MAPS } from '../dist/arena-maps.js';
import { MAX_HP } from '../dist/weapons-data.js';
let n = 0; const ok = (name, c, d = '') => { n++; assert(c, name + (d ? ' · ' + d : '')); };
const mode = (w, a, actor = 'p1', roster = [{ id: 'p1', name: 'Ann' }], isHost = true) => w.apply({ type: 'engineering', action: { type: 'mode', ...a } }, actor, roster, { isHost });

// ── A fresh world: no match, nothing of the facility ──
{ const w = createGdWorld(), g = w.operations.game;
  ok('a fresh world is the menu: { version: 1, mode: "free" } and nothing else', JSON.stringify(g) === '{"version":1,"mode":"free"}', JSON.stringify(g));
  ok('office and campaign are gone (null); localName unset', w.office === null && w.campaign === null && w.localName === null);
  const s = w.snapshot(); ok('the snapshot is { format: "gd-1", operations: the game }', WORLD_FORMAT === 'gd-1' && s.format === 'gd-1' && JSON.stringify(s.operations) === JSON.stringify(g) && Object.keys(s).join() === 'format,operations');
  ok('snapshotFor is the same snapshot', JSON.stringify(w.snapshotFor()) === JSON.stringify(s));
  ok('the combat clock off a match does nothing', w.operations.tick() === false); }

// ── The match from the menu (the arena branch of operations.js 'mode', as v53 ran it) ──
{ const w = createGdWorld(), before = w.operations.game;
  const msg = mode(w, { mode: 'arena', kind: 'defuse', map: 'dust2', bots: 3, freeze: 5, difficulty: 'hard' });
  const g = w.operations.game, A = g.arena;
  ok('a Defuse match starts: mode arena, the map and kind asked for', g.mode === 'arena' && A.kind === 'defuse' && A.map === 'dust2', JSON.stringify({ mode: g.mode, kind: A?.kind, map: A?.map }));
  ok('…and its reply names it ("Arena · <map> · defuse")', msg === 'Arena · ' + ARENA_MAPS.dust2.name + ' · defuse', msg);
  ok('the getter gives the new game object (the old one is replaced, as before)', g !== before && before.mode === 'free');
  ok('…with only the match in it: version, mode, payday false (startArena), arena, combat', JSON.stringify(Object.keys(g).sort()) === JSON.stringify(['arena', 'combat', 'mode', 'payday', 'version']) && g.version === 1 && g.payday === false, JSON.stringify(Object.keys(g)));
  ok('bots, freeze time and difficulty as asked', A.bots.length === 3 && A.freezeMs === 5000 && A.difficulty === 'hard' && !A.lobby, JSON.stringify({ bots: A.bots.length, f: A.freezeMs, d: A.difficulty }));
  ok('a defuse match has its round state', !!g.combat?.d?.round, JSON.stringify(Object.keys(g.combat || {})));
  mode(w, { mode: 'arena', kind: 'dm', map: 'yard', bots: 50, freeze: 'x', difficulty: 'godlike', lobby: true, warmup: 9999 });
  const B = w.operations.game.arena;
  ok('limits as before: at most 11 bots, an unknown difficulty → normal, the warm-up at most 600 s, a bad freeze → 15 s', B.bots.length === 11 && B.difficulty === 'normal' && B.lobby && B.lobby.until - B.startedAt === 600000 && B.freezeMs === 15000, JSON.stringify({ bots: B.bots.length, d: B.difficulty, lobby: B.lobby && B.lobby.until - B.startedAt, f: B.freezeMs }));
  mode(w, { mode: 'arena', kind: 'dm', lobby: true });
  ok('no map: Deathmatch on yard; the lobby\'s default warm-up 120 s', w.operations.game.arena.map === 'yard' && w.operations.game.arena.lobby.until - w.operations.game.arena.startedAt === 120000);
  mode(w, { mode: 'arena', kind: 'defuse' }); ok('no map: Defuse on dust2', w.operations.game.arena.map === 'dust2' && w.operations.game.arena.kind === 'defuse');
  mode(w, { mode: 'arena', kind: 'practice', map: 'dust2', practice: { bots: 'move' } });
  ok('practice: any map, its own rules (kind dm, practice set)', w.operations.game.arena.map === 'dust2' && w.operations.game.arena.kind === 'dm' && w.operations.game.arena.practice?.bots === 'move');
  const kept = w.operations.game, keptMatch = kept.arena.match;
  assert.throws(() => mode(w, { mode: 'arena', kind: 'dm', map: 'dust2' }), /is not a Deathmatch map/); n++;
  assert.throws(() => mode(w, { mode: 'arena', kind: 'defuse', map: 'yard' }), /is not a Defuse map/); n++;
  assert.throws(() => mode(w, { mode: 'campaign' }), /Unknown mode/); n++;
  assert.throws(() => mode(w, { mode: 'challenge', index: 0 }), /Unknown mode/); n++;
  assert.throws(() => mode(w, { mode: 'arena', kind: 'dm', map: 'nosuchmap' }), /not a Deathmatch map/); n++;
  assert.throws(() => mode(w, { mode: 'arena', kind: 'practice', map: 'nosuchmap' }), /Unknown arena map/); n++;
  ok('a refused start leaves the game as it was (the match running on; never a half-made arena the room\'s tick can\'t run)', w.operations.game === kept && kept.arena.match === keptMatch && !!kept.combat, JSON.stringify(Object.keys(w.operations.game)));
  mode(w, { mode: 'arena', kind: 'dm', map: 'yard' }); const left = mode(w, { mode: 'free' });
  ok('"free" leaves the match: no match at all', JSON.stringify(w.operations.game) === '{"version":1,"mode":"free"}' && typeof left === 'string', JSON.stringify(w.operations.game)); }

// ── Who may: the host starts and ends matches; guests play ──
{ const w = createGdWorld(), R = [{ id: 'h', name: 'Ann' }, { id: 'g', name: 'Bo' }];
  assert.throws(() => mode(w, { mode: 'arena', kind: 'dm', map: 'yard' }, 'g', R, false), /Host only/); n++;
  ok('…and the refused guest changed nothing', w.operations.game.mode === 'free');
  mode(w, { mode: 'arena', kind: 'dm', map: 'yard' }, 'h', R, true);
  const r = w.apply({ type: 'arena', action: { type: 'knife', knife: 'butterfly' } }, 'g', R, { isHost: false });
  ok('a guest\'s arena action goes through, under the roster\'s name', w.operations.game.arena.knives.bo === 'butterfly', JSON.stringify(w.operations.game.arena.knives) + ' ' + JSON.stringify(r));
  assert.throws(() => mode(w, { mode: 'free' }, 'g', R, false), /Host only/); n++;
  ok('…a guest can\'t end the match either', w.operations.game.mode === 'arena');
  assert.throws(() => w.apply({ type: 'office', action: {} }, 'h', R), /Unknown world action/); n++;
  assert.throws(() => w.apply({ type: 'engineering', action: { type: 'order', sku: 'rack' } }, 'h', R), /Unknown world action/); n++;
  assert.throws(() => w.apply({ type: 'casino', action: {} }, 'h', R), /Unknown world action/); n++;
  assert.throws(() => w.apply(null, 'h', R), /Invalid action/); n++; }

// ── Names: the roster's on the host, localName on a page playing alone ──
{ const w = createGdWorld(); mode(w, { mode: 'arena', kind: 'dm', map: 'yard' });
  w.localName = 'Zed'; w.apply({ type: 'arena', action: { type: 'knife', knife: 'karambit' } }, 'nobody', []);
  ok('an actor not in the roster plays under localName', w.operations.game.arena.knives.zed === 'karambit', JSON.stringify(w.operations.game.arena.knives));
  w.localName = null; w.apply({ type: 'arena', action: { type: 'knife', knife: 'bayonet' } }, 'nobody', []);
  ok('…and without one under "Engineer" (cleanName\'s blank name, as before)', w.operations.game.arena.knives.engineer === 'bayonet', JSON.stringify(w.operations.game.arena.knives)); }

// ── Combat through apply: the host-checked hit (combat-logic combatApply), the roster's poses ──
{ const w = createGdWorld(), R = [{ id: 'p1', name: 'Sam', pose: { x: 0, y: 9.7, z: 50 } }, { id: 'p2', name: 'Darja', pose: { x: 0, y: 9.7, z: 80 } }];
  assert.throws(() => w.apply({ type: 'combat', action: { type: 'hit', target: 'p2', weapon: 'ak' } }, 'p1', R), /only in Global Defensive/); n++;
  mode(w, { mode: 'arena', kind: 'dm', map: 'yard' }, 'p1', R); w.apply({ type: 'arena', action: { type: 'loadout', primary: 'ak' } }, 'p1', R);
  const r = w.apply({ type: 'combat', action: { type: 'hit', target: 'p2', weapon: 'ak' } }, 'p1', R);
  ok('a hit in a match: the target loses HP', r.hp < MAX_HP && w.operations.game.combat.hp.darja === r.hp, JSON.stringify(r));
  ok('the combat clock runs off the match (operations.tick → combatTick)', typeof w.operations.tick(Date.now() + 1e5) === 'boolean'); }

// ── Skins and knives are the players', not the match's: across matches, a detour to the menu, and from the save ──
{ const w = createGdWorld(), R = [{ id: 'p1', name: 'Ann' }];
  mode(w, { mode: 'arena', kind: 'defuse', map: 'dust2' }); w.apply({ type: 'arena', action: { type: 'skin', weapon: 'ak', skin: { finish: 'tiger' } } }, 'p1', R); w.apply({ type: 'arena', action: { type: 'knife', knife: 'butterfly' } }, 'p1', R);
  const A = () => w.operations.game.arena; ok('the skin is set', A().skins.ann?.ak?.finish === 'tiger', JSON.stringify(A().skins));
  const srev = A().srev; mode(w, { mode: 'arena', kind: 'dm', map: 'yard' });
  ok('a new match from the menu keeps them (v51 lost them), srev rising', A().skins.ann?.ak?.finish === 'tiger' && A().knives.ann === 'butterfly' && A().srev > srev);
  mode(w, { mode: 'free' }); mode(w, { mode: 'arena', kind: 'dm', map: 'yard' });
  ok('…and across "free" (the menu) and back', A().skins.ann?.ak?.finish === 'tiger' && A().knives.ann === 'butterfly');
  w.operations.seedArena({ skins: { ann: { ak: { finish: 'web' } }, bo: { m4: { finish: 'gold' } } }, knives: { ann: 'karambit', bo: 'bayonet' } });
  ok('the save seeds who has nothing; a live choice wins over the file\'s', A().skins.ann.ak.finish === 'tiger' && A().knives.ann === 'butterfly' && A().skins.bo.m4.finish === 'gold' && A().knives.bo === 'bayonet');
  const w2 = createGdWorld(); w2.operations.seedArena({ skins: { cy: { ak: { finish: 'web' } } }, knives: { cy: 'karambit' } }); w2.operations.seedArena(null);
  ok('seeded before any match (a host start: gd-skins.json) → there in the first match', (mode(w2, { mode: 'arena', kind: 'dm', map: 'yard' }), w2.operations.game.arena.skins.cy?.ak?.finish === 'web' && w2.operations.game.arena.knives.cy === 'karambit')); }

// ── Snapshot and restore: what the room sends, what a page takes ──
{ const host = createGdWorld(); mode(host, { mode: 'arena', kind: 'defuse', map: 'dust2', bots: 9 });
  const s = host.snapshot(), bytes = JSON.stringify(s).length;
  ok('the snapshot is a copy (changing it changes nothing on the host)', (s.operations.arena.map = 'x', host.operations.game.arena.map === 'dust2'));
  ok('a full Defuse match with 9 bots is small (the 111 KB facility snapshot is gone): < 40 KB', bytes < 40960, bytes + ' B');
  const page = createGdWorld(), sent = JSON.parse(JSON.stringify(host.snapshotFor())); page.restore(sent);
  ok('a page restores the host\'s world: the same game', JSON.stringify(page.operations.game) === JSON.stringify(host.operations.game));
  ok('…as its own copy', page.operations.game !== sent.operations && (sent.operations.mode = 'free', page.operations.game.mode === 'arena'));
  const g = page.operations.game; page.restore(null); page.restore({}); page.restore({ format: 32, nets: [], cables: [] }); page.restore({ operations: 'x' });
  ok('anything else (nothing, an Infra save, junk) is ignored', page.operations.game === g);
  page.restore({ format: 'gd-1', operations: { version: 1, mode: 'free' } }); ok('the host leaving the match reaches the page', page.operations.game.mode === 'free' && !page.operations.game.arena); }

console.log('PASS: gd-world · ' + n + ' checks (game getter, the menu\'s match: kinds, maps, limits, practice, free = no match; host-only mode; roster / localName names; combat; skins kept and seeded; gd-1 snapshot + restore; no Infra state)');
