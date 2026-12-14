// The night vision goggles' rules (GD 1.9.8 — GAME-RULES 2.5 / 2.10; gd-night.js, arena-defuse.js 'buy-nv', arena-logic.js):
// $3,500, Night matches only (the host refuses by day), either side, one pair, the usual buy checks (buy time, the buy
// zone, alive, all or nothing), refundable in the same buy time, in the Re-Buy list and never in Full buy; kept by the
// living from round to round; gone on death, at halftime, at each overtime block and on a side change — as armour;
// never on the ground (death, G); bots never buy them; the look and the switch's sounds are the wearer's page only.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startArena, arenaApply, arenaTick } from '../dist/arena-logic.js';
import { DEFUSE, PRICE, DEFAULT_RULES, newRound } from '../dist/arena-defuse.js';
import { applyHit, isDown } from '../dist/combat-logic.js';
import { weaponById } from '../dist/weapons-data.js';
import { ARENA_MAPS } from '../dist/arena-maps.js';
import { ARENA } from '../dist/facility-layout.js';
import { NV_PRICE, isNight } from '../dist/gd-night.js';
import { EVENTS, SYNTH_KINDS, synthSamples } from '../dist/gd-sounds.js';
let n = 0; const ok = (name, c, d = '') => { n++; assert(c, name + (d ? ' · ' + d : '')); };
const src = f => readFileSync(new URL('../dist/' + f, import.meta.url), 'utf8');
let seed = 11; Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const M = ARENA_MAPS.dust2, at = ([x, z]) => ({ x: ARENA.cx + x, y: 9.7 + (M.nav ? M.nav.floorAt(x, z) || 0 : 0), z: ARENA.cz + z, yaw: 0 });
const match = (o = {}) => { let t = 7e9; const g = { levels: {} }; startArena(g, { map: 'dust2', kind: 'defuse', night: true, bots: 0, ...o }, t); const d = g.combat.d;
  const P = [{ name: 'Ann', pose: at(M.t[0]) }, { name: 'Cy', pose: at(M.ct[0]) }], S = { g, d, P, get t() { return t; }, tick(ms) { for (let i = 0; i < ms / 50; i++) { t += 50; arenaTick(g, P, .05, t); } }, buy: who => arenaApply(g, { type: 'buy-nv' }, who, P, t) };
  S.tick(50); P[0].pose = at(M.t[0]); P[1].pose = at(M.ct[0]); return S; };

// ── The price and who may buy ──
ok('the price: $3,500', NV_PRICE === 3500 && PRICE.nvg === 3500);
{ const S = match(), { g, d, P } = S; ok('a Night match', isNight(g)); ok('Ann a Terrorist, Cy a Counter-Terrorist', d.teams.ann === 't' && d.teams.cy === 'ct');
  d.money.ann = d.money.cy = 3499; assert.throws(() => S.buy('Ann'), /money/i); n++; ok('not enough money: nothing charged, nothing given (all or nothing)', d.money.ann === 3499 && !d.nv?.ann);
  d.money.ann = d.money.cy = 9000; ok('a Terrorist buys them', /night vision/i.test(S.buy('Ann')) && d.nv.ann === true && d.money.ann === 5500); ok('a Counter-Terrorist too', /night vision/i.test(S.buy('Cy')) && d.nv.cy === true && d.money.cy === 5500);
  assert.throws(() => S.buy('Ann'), /have night vision/); n++; ok('one pair: the second is refused and not charged', d.money.ann === 5500);
  // Re-Buy: the purchase is in the round's bought list (arena-ui.js trackBuys reads it), as gear
  ok('in the round\'s bought list (Re-Buy reads it)', d.bought.ann.some(b => b.kind === 'nv' && b.item === 'nvg' && b.price === 3500));
  // refund in the same buy time: the full price back; then nothing left to refund
  ok('refunded in the same buy time for the full price', /Refunded Night vision goggles · \+\$3500/.test(arenaApply(g, { type: 'refund', item: 'nvg' }, 'Ann', P, S.t)) && !d.nv.ann && d.money.ann === 9000 && !d.bought.ann.some(b => b.item === 'nvg'));
  assert.throws(() => arenaApply(g, { type: 'refund', item: 'nvg' }, 'Ann', P, S.t)); n++;
  // the buy zone
  const home = P[0].pose; P[0].pose = at(M.ct[0]); assert.throws(() => S.buy('Ann'), /spawn/i); n++; ok('outside your buy zone: refused, not charged', d.money.ann === 9000 && !d.nv.ann); P[0].pose = home;
  // G: nothing to drop
  S.buy('Ann'); assert.throws(() => arenaApply(g, { type: 'drop', slot: 'nvg' }, 'Ann', P, S.t), /can.t drop/); n++; ok('G never drops them', d.nv.ann === true && !(g.combat.ground || []).some(x => /nv/.test(JSON.stringify(x))));
  // buy time over
  S.tick(DEFUSE.freezeMs + DEFUSE.buyMs + 500); d.money.cy = 9000; arenaApply(g, { type: 'refund' }, 'Cy', P, 0 + d.round.buyUntil - 1) && 0;   // (Cy's pair back inside buy time, to try a late buy)
  ok('Cy refunded his own pair before the buy time ran out', !d.nv.cy);
  assert.throws(() => S.buy('Cy'), /Buy time is over/); n++; assert.throws(() => arenaApply(g, { type: 'refund', item: 'nvg' }, 'Ann', P, S.t), /./); n++; ok('after the buy time: no purchase and no refund', !d.nv.cy && d.nv.ann === true);
  // death: lost, nothing on the ground; the dead cannot buy
  for (let i = 0; i < 14 && !isDown(g, 'Ann', S.t); i++) { applyHit(g, 'Cy', 'Ann', weaponById('deagle'), 'head', 20, 1, S.t); S.tick(350); }
  ok('death takes them', isDown(g, 'Ann', S.t) && !d.nv.ann); ok('they are never dropped on death', !(g.combat.ground || []).some(x => /nvg|"nv"/.test(JSON.stringify(x))), JSON.stringify(g.combat.ground || []).slice(0, 200));
  assert.throws(() => S.buy('Ann'), /dead|Buy time/); n++; }

// ── Kept by the living; halftime, an overtime block and a side change take them — as armour ──
{ const S = match(), { g, d, P } = S, RU = d.rules || DEFAULT_RULES, half = RU.win - 1; d.money.ann = d.money.cy = 9000; S.buy('Ann'); S.buy('Cy');
  newRound(g, P, S.t + 100); ok('survivors keep them into the next round', d.nv.ann === true && d.nv.cy === true, JSON.stringify(d.nv));
  (d.pending ??= {}).ann = 'ct'; newRound(g, P, S.t + 200); ok('a side change takes the swapper\'s pair, not the other player\'s', d.teams.ann === 'ct' && !d.nv.ann && d.nv.cy === true, JSON.stringify(d.nv));
  d.nv.ann = true; g.combat.armor = { ann: { kevlar: 100, helmet: true } }; d.n = half; newRound(g, P, S.t + 300); ok('halftime takes them, with the armour', !d.nv.ann && !d.nv.cy && !g.combat.armor.ann, JSON.stringify(d.nv));
  if (RU.ot === 'mr3') { d.nv = { ann: true, cy: true }; g.combat.armor = { ann: { kevlar: 100, helmet: true } }; d.n = 2 * half; d.score = { t: half, ct: half }; newRound(g, P, S.t + 400); ok('an overtime block takes them, with the armour', !d.nv.ann && !d.nv.cy && !g.combat.armor.ann, JSON.stringify(d.nv));
    d.nv = { ann: true }; d.n = 2 * half + 3; newRound(g, P, S.t + 500); ok('the overtime side swap takes them', !d.nv.ann); } }

// ── By day: the host refuses; the menu hides them ──
{ const S = match({ night: false }), { g, d } = S; d.money.ann = 9000; ok('a day match', !isNight(g)); assert.throws(() => S.buy('Ann'), /Night Defuse only/); n++; ok('by day: refused, not charged', d.money.ann === 9000 && !d.nv?.ann); }
{ const ui = src('arena-ui.js');
  ok('buy menu: in the Gear (equipment) column only in a Night match', /const nightGear = \(cols, d\) => d && isNight\(g\(\)\) \? cols\.map\(\(\[t, ids\]\) => \[t, t === 'Gear' \? \[\.\.\.ids, 'nvg', 'sfl'\] : ids\]\) : cols;/.test(ui) && !/COLS = \[\['Gear', \[[^\]]*nvg/.test(ui));
  const full = /fullBuy = \(\) => \{[\s\S]*?return t === 'ct' \? (\[[^\]]*\]) : (\[[^\]]*\]); \};/.exec(ui);
  ok('Full / Auto buy never lists them', !!full && !/nvg|sfl/.test(full[1] + full[2]), full?.[1]);
  ok('Re-Buy sends the host\'s own buy-nv (the host checks it again)', /id === 'nvg' \? \{ type: 'buy-nv' \}/.test(ui) && /buyLog\.items = b\.map\(x => x\.item\)/.test(ui)); }

// ── Bots never buy them ──
{ let t = 8e9; const g = { levels: {} }; startArena(g, { map: 'dust2', kind: 'defuse', night: true, bots: 6 }, t); const d = g.combat.d; for (const k of Object.keys(d.teams)) d.money[k] = 16000;
  for (let r = 0; r < 3; r++) { newRound(g, [], t += 1000); for (let i = 0; i < 40; i++) arenaTick(g, [], .05, t += 50); }
  ok('bots with $16,000 each, three rounds: none owns goggles', g.arena.bots.length === 6 && Object.keys(d.nv || {}).length === 0, JSON.stringify(d.nv)); ok('no bot purchase of them in the bought lists', !JSON.stringify(d.bought || {}).includes('nvg'));
  ok('the bots\' buying code never names them', !/nvg|buy-nv|\.nv\b/.test(/\nfunction botBuy[\s\S]*?\n}/.exec(src('arena-defuse.js'))?.[0] || 'nvg')); }

// ── The look and the sounds: this page only ──
{ const pass = src('gd-nv-pass.js'), view = src('gd-night-view.js'), gfx = src('graphics.js');
  ok('one pass: one texture read; luminance gain, green tint, grain, vignette', (pass.match(/texture2D\(/g) || []).length === 1 && /\* uGain/.test(pass) && /vec3\( 0\.16, 1\.0, 0\.22 \)/.test(pass) && /nvHash\(/.test(pass) && /float vig = /.test(pass));
  ok('the pass is skipped unless the goggles are on (no cost otherwise, on any preset)', /this\.enabled = false/.test(pass) && /sync\(gd = true\) \{ this\.enabled = !!gd && NV_U\.on; \}/.test(pass) && /gdNvPass\?\.sync\(!!gdLast\)/.test(gfx));
  ok('flashes and muzzle flashes bloom harder through them (the bloom × 2.2), nothing about the flash\'s time', /strength: Math\.max\(B\.strength, \.22\) \* \(nv \? 2\.2 : 1\)/.test(view) && !/flash(Ms|Dur|Time|Until)/i.test(view));
  ok('the switch plays the wearer\'s on / off sound', /nv = !nv; NV_U\.on = nv; nightLook\(\); sound\?\.\(nv \? 'nvg\.on' : 'nvg\.off'\);/.test(view) && /notify,sound:id=>gdPlay\(id\)\}\)/.test(src('lab.js')));
  ok('the sounds are the listener\'s own (never placed in the world), ours, synthesized', EVENTS['nvg.on']?.cat === 'own' && EVENTS['nvg.off']?.cat === 'own' && EVENTS['nvg.on'].cs === null && SYNTH_KINDS.includes('nvg.on') && SYNTH_KINDS.includes('nvg.off') && synthSamples('nvg.on') instanceof Float32Array && synthSamples('nvg.off').length < synthSamples('nvg.on').length);
  ok('nothing about the switch\'s sound goes to the room', !/nvg\.o(n|ff)/.test(src('multiplayer.js')) && !/nvg\.o(n|ff)/.test(readFileSync(new URL('../lan/room.mjs', import.meta.url), 'utf8')));
  ok('the "no goggles" hint names the price', /\(\$' \+ NV_PRICE \+ '\)'/.test(view)); }

// ── The rules document ──
{ const R = readFileSync(new URL('../GAME-RULES.md', import.meta.url), 'utf8');
  ok('GAME-RULES 2.5 lists them at $3,500', /\| Night Vision Goggles \| \$3,500 \|/.test(R)); ok('GAME-RULES has the equipment rule', /### 2\.10 Night vision goggles/.test(R)); }
console.log(`PASS: gd-nvg-rules · ${n} checks (price, sides, one pair, buy checks, refund, Re-Buy / Full buy, kept and lost, never dropped, day, bots, look, sounds, rules)`);
