// Night Defuse (GD 1.9.6 — gd-night.js): the mode flag in the match state (started from the menu's kind 'night', kept by a
// rematch, never on Deathmatch or plain Defuse), the controls' keys.
import assert from 'node:assert/strict';
import { createGdWorld } from '../dist/gd-world.js';
import { startArena, rematch } from '../dist/arena-logic.js';
import { isNight } from '../dist/gd-night.js';
import { legacyKey } from '../dist/input.js';
let n = 0; const ok = (name, c, d = '') => { n++; assert(c, name + (d ? ' · ' + d : '')); };

// ── The mode: the menu's 'night' → Defuse's rules with arena.night; every other kind without it ──
{ const W = createGdWorld(); const msg = W.apply({ type: 'engineering', action: { type: 'mode', mode: 'arena', kind: 'night', map: 'dust2', bots: 2 } }, 'h', [], { isHost: true });
  const g = W.operations.game; ok('night: a Defuse match', g.arena.kind === 'defuse' && !!g.combat.d, g.arena.kind); ok('night: flagged', g.arena.night === true && isNight(g)); ok('night: the reply says so', /night defuse/.test(msg), msg);
  ok('night: in the snapshot every page takes', W.snapshot().operations.arena.night === true);
  W.apply({ type: 'engineering', action: { type: 'mode', mode: 'arena', kind: 'defuse', map: 'dust2' } }, 'h', [], { isHost: true }); ok('plain Defuse: no night', !W.operations.game.arena.night && !isNight(W.operations.game));
  W.apply({ type: 'engineering', action: { type: 'mode', mode: 'arena', kind: 'dm', map: 'yard' } }, 'h', [], { isHost: true }); ok('Deathmatch: no night', !W.operations.game.arena.night);
  assert.throws(() => W.apply({ type: 'engineering', action: { type: 'mode', mode: 'arena', kind: 'night', map: 'yard' } }, 'h', [], { isHost: true }), /not a Defuse map/); n++; }
{ const g = {}; startArena(g, { map: 'yard', kind: 'dm', night: true }); ok('a Deathmatch map never takes night', !g.arena.night);
  const d = {}; startArena(d, { map: 'mirage', kind: 'defuse', night: true, bots: 1 }); rematch(d, [], Date.now() + 1000); ok('a rematch keeps night', d.arena.night === true && isNight(d)); }
// ── Keys: L the flashlight, V the goggles (both free by default) ──
ok('L: flashlight', legacyKey('arena', 'KeyL') === 'flashlight'); ok('V: night vision', legacyKey('arena', 'KeyV') === 'nightvision');
console.log(`PASS: gd-night · ${n} checks (mode flag in the match state, rematch, keys)`);
