// Action-based controls: per-context bindings, rebinding with conflicts/swap, reserved keys, import validation.
import assert from 'node:assert/strict';
const store = {}; globalThis.localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
globalThis.dispatchEvent = () => {}; globalThis.Event = class { constructor(t) { this.type = t; } };
const I = await import('../dist/input.js');
// One context: Global Defensive's ('arena', the saved controls' name). Infra Simulator's infra / payday contexts are gone.
assert.deepEqual(Object.keys(I.CONTEXTS), ['arena'], 'only the arena context'); assert(I.ACTIONS.every(a => a.ctx.length === 1 && a.ctx[0] === 'arena'), 'every action is Global Defensive\'s');
assert.equal(I.actionsIn('infra').length, 0); assert.equal(I.legacyKey('infra', 'KeyE'), null, 'no infra keys'); assert.equal(I.legacyKey('payday', 'KeyR'), null, 'no Payday keys');
// Defaults: guns, reload, use.
assert.equal(I.legacyKey('arena', 'Digit4'), 'slot4'); assert.equal(I.legacyKey('arena', 'KeyR'), 'reload', 'R reloads in the arena'); assert.equal(I.legacyKey('arena', 'KeyE'), 'ause');
assert.equal(I.legacyKey('arena', 'ShiftLeft'), 'walk'); assert.equal(I.legacyKey('arena', 'KeyJ'), null);
// F inspects (CS2's +lookatweapon): its key-down starts and holds the inspect, its key-up lets go (lab.js inspectHeld — v53 INSPECT: a held F loops it), whatever key it is bound to.
assert.equal(I.legacyKey('arena', 'KeyF'), 'inspect', 'F inspects');
{ const lab = (await import('node:fs')).readFileSync(new URL('../dist/lab.js', import.meta.url), 'utf8'); assert(lab.includes("if(k==='inspect'||hk==='inspect')pistol.inspectHeld?.(false)"), 'the inspect key\'s key-up (by its action or its physical key) lets go of the held inspect'); }
// Rebind: B → J for the buy menu; B now does nothing, J opens it.
assert.deepEqual(I.rebind('arena', 'a-buy', 'KeyJ'), { ok: true }); assert.equal(I.legacyKey('arena', 'KeyJ'), 'buy'); assert.equal(I.legacyKey('arena', 'KeyB'), null); assert.equal(I.labelOf('arena', 'a-buy'), 'J');
// Conflict: E is "pick up"; binding the buy menu to E asks first, swap gives "pick up" the old key.
const c = I.rebind('arena', 'a-buy', 'KeyE'); assert.equal(c.conflict?.id, 'a-use');
I.rebind('arena', 'a-buy', 'KeyE', { swap: true }); assert.equal(I.legacyKey('arena', 'KeyE'), 'buy'); assert.equal(I.legacyKey('arena', 'KeyJ'), 'ause', 'swap moved pick-up to J');
// Rebinding a key to the action that already has it.
assert.deepEqual(I.rebind('arena', 'a-reload', 'KeyR'), { ok: true });
// Reserved and invalid keys.
assert.match(I.rebind('arena', 'a-team', 'Escape').error, /reserved/); assert.match(I.rebind('arena', 'a-team', 'NotAKey').error, /can’t/);
// Mouse buttons can be bound.
assert.deepEqual(I.rebind('arena', 'a-inspect', 'Mouse3'), { ok: true }); assert.equal(I.labelOf('arena', 'a-inspect'), 'Mouse 4'); assert.equal(I.legacyKey('arena', 'Mouse3'), 'inspect');
// Persist, export / import, malformed import keeps the current profile.
const saved = JSON.parse(store['infra-bindings-v1']); assert.deepEqual(saved.arena['a-buy'], ['KeyE']); assert.equal(saved.infra, undefined);
const ex = I.exportBindings(); assert.equal(JSON.parse(ex).app, 'global-defensive', 'exported as Global Defensive\'s'); I.resetAll(); assert.equal(I.legacyKey('arena', 'KeyB'), 'buy', 'reset all');
I.importBindings(ex); assert.equal(I.legacyKey('arena', 'KeyE'), 'buy', 'import restores');
assert.throws(() => I.importBindings('{"kind":"nope"}'), /controls file/); assert.equal(I.legacyKey('arena', 'KeyE'), 'buy', 'bad file keeps current controls');
assert.throws(() => I.importBindings(JSON.stringify({ app: 'some-other-game', kind: 'bindings', version: 2, bindings: { arena: { 'a-buy': ['KeyH'] } } })), /controls file/, 'another program\'s file is refused'); assert.equal(I.legacyKey('arena', 'KeyE'), 'buy');
I.importBindings(JSON.stringify({ kind: 'bindings', bindings: { arena: { 'a-buy': ['KeyJ', '<script>', 42], bogus: ['KeyA'] }, hacker: { x: ['KeyB'] } } }));
assert.deepEqual(I.bindingOf('arena', 'a-buy'), ['KeyJ'], 'junk codes dropped'); assert.equal(I.legacyKey('hacker', 'KeyB'), null);
I.resetContext('arena'); assert.equal(I.labelOf('arena', 'a-buy'), 'B');
// A controls file exported from Infra Simulator (app 'infra-simulator'): its Global Defensive keys import, its infra / payday ones are dropped.
I.importBindings(JSON.stringify({ app: 'infra-simulator', kind: 'bindings', version: 2, bindings: { infra: { objective: ['KeyK'] }, payday: { map: ['KeyN'] }, arena: { 'a-radar': ['KeyH'] } } }));
assert.equal(I.legacyKey('arena', 'KeyH'), 'radar', 'Infra Simulator\'s file: the arena keys'); assert.equal(I.legacyKey('infra', 'KeyK'), null); assert.equal(JSON.parse(store['infra-bindings-v1']).infra, undefined, 'and nothing else saved'); I.resetAll();
// Unbind: the key does nothing.
I.unbind('arena', 'a-team'); assert.equal(I.legacyKey('arena', 'KeyM'), null); assert.equal(I.labelOf('arena', 'a-team'), 'unbound'); I.resetAll();
// Grenade slots (CS2): 6 HE · 7 flashbang · 8 smoke · 9 decoy · 0 molotov / incendiary (slot 10); 4 still cycles.
for (const [code, slot] of [['Digit6', 'slot6'], ['Digit7', 'slot7'], ['Digit8', 'slot8'], ['Digit9', 'slot9'], ['Digit0', 'slot10'], ['Digit4', 'slot4']]) assert.equal(I.legacyKey('arena', code), slot, code + ' → ' + slot);
assert.deepEqual(['a-he', 'a-flash', 'a-smoke', 'a-decoy', 'a-molotov'].map(id => I.labelOf('arena', id)), ['6', '7', '8', '9', '0']);
assert.deepEqual(I.actionsIn('arena').filter(a => /^slot(6|7|8|9|10)$/.test(a.legacy)).map(a => a.id), ['a-he', 'a-flash', 'a-smoke', 'a-decoy', 'a-molotov'], 'the controls screen lists them, in slot order');
{ const used = new Map(); for (const a of I.actionsIn('arena')) for (const c of a.def) { assert(!used.has(c), c + ' is the default of both ' + used.get(c) + ' and ' + a.id); used.set(c, a.id); } }   // no default key clash in the arena
// Mouse wheel: Global Defensive's jump (CS2 jump on the wheel) and the previous / next weapon (b15 ITEM 8: CS2's invprev /
// invnext — wheel up is the previous weapon by default); kept across a reload; never for another action.
assert.equal(I.legacyKey('arena', 'WheelDown'), 'jump'); assert.equal(I.legacyKey('arena', 'WheelUp'), 'invprev', 'wheel up: the previous weapon (CS2 invprev)');
assert.equal(I.rebind('arena', 'a-jump', 'WheelUp').conflict?.id, 'a-invprev', 'jump on wheel up asks first: it is the previous weapon'); I.unbind('arena', 'a-invprev'); assert.deepEqual(I.rebind('arena', 'a-jump', 'WheelUp'), { ok: true }); assert.equal(I.labelOf('arena', 'a-jump'), 'Wheel up');
assert.match(I.rebind('arena', 'a-he', 'WheelDown').error, /Jump or the previous \/ next weapon/);
I.resetAll(); assert.deepEqual(I.rebind('arena', 'a-invnext', 'WheelDown', { swap: true }), { ok: true }); assert.equal(I.legacyKey('arena', 'WheelDown'), 'invnext', 'the next weapon may take wheel down'); assert.deepEqual(I.bindingOf('arena', 'a-jump'), ['Space'], 'and jump keeps Space');
I.resetAll(); assert.deepEqual(I.rebind('arena', 'a-lastinv', 'Mouse3'), { ok: true }); assert.equal(I.legacyKey('arena', 'Mouse3'), 'lastinv', 'Q\'s action on a side button'); assert.equal(I.legacyKey('arena', 'KeyQ'), null);
I.resetAll(); assert.equal(I.legacyKey('arena', 'KeyQ'), 'lastinv', 'Q: the last weapon used (CS2 lastinv)'); assert.equal(I.labelOf('arena', 'a-lastinv'), 'Q'); assert.deepEqual(I.bindingOf('arena', 'a-invnext'), [], 'next weapon: unbound (wheel down is Jump)'); assert.deepEqual(I.bindingOf('arena', 'a-zeus'), [], 'Zeus (slot 11): unbound as in CS2');
assert.match(I.rebind('arena', 'a-lastinv', 'WheelUp').error, /Jump or the previous/, 'Q\'s action never on the wheel');
I.resetAll(); assert.deepEqual(I.rebind('arena', 'a-crouch', 'Space', { swap: true }), { ok: true }); assert.deepEqual(I.bindingOf('arena', 'a-jump'), ['WheelDown', 'ControlLeft'], 'swap: jump keeps the wheel');
{ const W = await import('../dist/input.js?reload-wheel'); assert.deepEqual(W.bindingOf('arena', 'a-jump'), ['WheelDown', 'ControlLeft'], 'the wheel survives a reload'); assert.equal(W.legacyKey('arena', 'WheelDown'), 'jump'); }
I.resetAll(); I.rebind('arena', 'a-jump', 'Digit6', { swap: true }); assert.deepEqual(I.bindingOf('arena', 'a-he'), ['Space'], 'a swap never hands the wheel to the HE key'); I.resetAll();
// Saved controls from before the grenade keys (no version = v1): a key the player gave to another arena action keeps
// that meaning (the new grenade action starts unbound); the other new actions get their defaults; nothing else changes.
store['infra-bindings-v1'] = JSON.stringify({ arena: { 'a-radio': ['Digit6'], 'a-voice': ['Digit0'], 'a-reload': ['KeyR'], 'a-buy': ['KeyK'] } });
{ const M = await import('../dist/input.js?v1-save');
  assert.deepEqual(M.bindingOf('arena', 'a-he'), [], 'HE starts unbound: 6 was the player\'s radio'); assert.equal(M.legacyKey('arena', 'Digit6'), 'radio'); assert.equal(M.labelOf('arena', 'a-he'), 'unbound');
  assert.deepEqual(M.bindingOf('arena', 'a-molotov'), []); assert.equal(M.legacyKey('arena', 'Digit0'), 'voice', '0 stays push-to-talk');
  assert.equal(M.legacyKey('arena', 'Digit7'), 'slot7'); assert.equal(M.legacyKey('arena', 'Digit8'), 'slot8'); assert.equal(M.legacyKey('arena', 'Digit9'), 'slot9', 'free keys: the new defaults');
  assert.equal(M.legacyKey('arena', 'KeyK'), 'buy', 'other controls kept'); assert.equal(M.legacyKey('arena', 'KeyB'), null); assert.equal(M.legacyKey('arena', 'KeyZ'), null, 'the radio moved to 6 stays moved');
  assert.equal(JSON.parse(store['infra-bindings-v1']).v, 4, 'migrated once (saved as v4)'); assert.equal(M.legacyKey('arena', 'KeyQ'), 'lastinv', 'v4: Q the last weapon (free)'); assert.equal(M.legacyKey('arena', 'WheelUp'), 'invprev', 'v4: wheel up the previous weapon (free)'); assert.equal(M.legacyKey('arena', 'KeyX'), 'chatwheel', 'v3: the chat wheel on X (free)');
  M.rebind('arena', 'a-he', 'KeyH'); assert.equal(M.legacyKey('arena', 'KeyH'), 'slot6', 'and it can be bound afterwards'); }
{ const M2 = await import('../dist/input.js?v2-save'); assert.equal(M2.legacyKey('arena', 'KeyH'), 'slot6'); assert.equal(M2.legacyKey('arena', 'Digit6'), 'radio'); assert.deepEqual(M2.bindingOf('arena', 'a-molotov'), [], 'a v2 save is read as it is'); }
// A v2 save with X given to another action: the chat wheel starts unbound there (v3), the player's key kept.
store['infra-bindings-v1'] = JSON.stringify({ v: 2, arena: { 'a-buy': ['KeyX'] } });
{ const M3 = await import('../dist/input.js?v2-x'); assert.equal(M3.legacyKey('arena', 'KeyX'), 'buy'); assert.deepEqual(M3.bindingOf('arena', 'a-chatwheel'), [], 'chat wheel unbound: X was the buy menu'); }
// A v3 save with Q and wheel up given to other actions: the new v4 actions start unbound there, the player's keys kept.
store['infra-bindings-v1'] = JSON.stringify({ v: 3, arena: { 'a-radio': ['KeyQ'], 'a-jump': ['WheelUp', 'Space'] } });
{ const M4 = await import('../dist/input.js?v3-q'); assert.equal(M4.legacyKey('arena', 'KeyQ'), 'radio', 'Q stays the radio'); assert.deepEqual(M4.bindingOf('arena', 'a-lastinv'), [], 'last weapon unbound: Q was taken');
  assert.equal(M4.legacyKey('arena', 'WheelUp'), 'jump', 'wheel up stays Jump'); assert.deepEqual(M4.bindingOf('arena', 'a-invprev'), [], 'previous weapon unbound: wheel up was Jump'); }
// Untouched players: the new defaults.
delete store['infra-bindings-v1']; { const F = await import('../dist/input.js?fresh'); assert.equal(F.legacyKey('arena', 'Digit6'), 'slot6'); assert.equal(F.legacyKey('arena', 'Digit0'), 'slot10'); assert.equal(store['infra-bindings-v1'], undefined, 'nothing written for a player with no saved controls'); }
// An old exported controls file (version 1) imports the same way; a v2 file as it is.
I.importBindings(JSON.stringify({ app: 'infra-simulator', kind: 'bindings', version: 1, bindings: { arena: { 'a-reload': ['Digit9'] } } }));
assert.deepEqual(I.bindingOf('arena', 'a-decoy'), [], 'decoy unbound: 9 reloads'); assert.equal(I.legacyKey('arena', 'Digit9'), 'reload', 'and R reloads no longer'); assert.equal(I.legacyKey('arena', 'Digit6'), 'slot6');
I.rebind('arena', 'a-decoy', 'KeyJ'); const ex2 = I.exportBindings(); assert.equal(JSON.parse(ex2).version, 4); I.resetAll(); I.importBindings(ex2); assert.equal(I.legacyKey('arena', 'KeyJ'), 'slot9'); assert.equal(I.legacyKey('arena', 'Digit9'), 'reload'); I.resetAll();
console.log('PASS: controls · Global Defensive\'s context only, rebind + conflict swap, reserved Esc, mouse buttons, export (app global-defensive) / import with validation (Infra Simulator\'s file too: its arena keys), reset, unbind, grenade slots 6–0 (+ 4 cycles), wheel jump kept, v1 → v2 → v3 migration keeps custom keys, the chat wheel on X, v4: Q last weapon, wheel up previous weapon, next weapon / Zeus slot bindable (b15 ITEM 8)');
