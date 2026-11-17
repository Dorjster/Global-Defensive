// Global Defensive · CS2's team counter, HUD parity (dist/gd-hud.js teamCounter / timer), on a small page stub:
//  · under each portrait a skull per kill this round, from the host's round record r.rk (4 kills = .ks.n4; past 5 the
//    count beside the five), both sides; a dead (greyed) portrait keeps its skulls (the CSS's dead filter skips .ks / .dg);
//  · your damage this round under the enemies' portraits — "X in N" dealt (green .g) and taken (red .t) — from the
//    round's end (sumN === d.n) through the next freeze (sumN === d.n − 1), gone once the round is live;
//  · nothing written on a tick where nothing changed (the avatars' bit field and the report's version);
//  · the round clock between rounds: the countdown to r.nextAt, HALFTIME before a side swap.
//   node tests/gd-hud-teamcounter.mjs
import { readFileSync } from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let fails = 0, n = 0; const ok = (c, m, d = '') => { n++; if (!c) { fails++; console.error('FAIL:', m, d); } else if (process.env.V) console.log('  ok', m); };

// ── the page stub: every selector one persistent element; an avatar's children per selector; className writes counted ──
let writes = 0;
function mkEl() { const kids = new Map(), cl = new Set(); let cn = '';
  const e = { hidden: false, textContent: '', innerHTML: '', title: '', dataset: {}, children: [], firstElementChild: null,
    style: { setProperty(k, v) { this[k] = v; }, removeProperty(k) { delete this[k]; } },
    get className() { return cn; }, set className(v) { cn = String(v); writes++; cl.clear(); for (const c of cn.split(' ')) if (c) cl.add(c); },
    classList: { add: c => { cl.add(c); cn = [...cl].join(' '); }, remove: c => { cl.delete(c); cn = [...cl].join(' '); }, toggle: (c, on) => { if (on ?? !cl.has(c)) cl.add(c); else cl.delete(c); cn = [...cl].join(' '); }, contains: c => cl.has(c) },
    querySelector(s) { if (!kids.has(s)) kids.set(s, mkEl()); return kids.get(s); }, querySelectorAll: () => [], append() {}, appendChild(k) { return k; }, insertAdjacentHTML() {}, addEventListener() {}, setAttribute() {}, remove() {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0 }) };
  return e; }
const Q = new Map(), AVS = { '#gd-hud .avatarsCT .av': Array.from({ length: 5 }, mkEl), '#gd-hud .avatarsT .av': Array.from({ length: 5 }, mkEl) };
globalThis.document = { createElement: () => mkEl(), getElementById: () => null, head: mkEl(), body: mkEl(), documentElement: mkEl(), querySelector: s => Q.get(s) || (Q.set(s, mkEl()), Q.get(s)), querySelectorAll: s => AVS[s] || [] };
globalThis.innerHeight ??= 1080; globalThis.innerWidth ??= 1920;
if (!globalThis.addEventListener) { const et = new EventTarget(); globalThis.addEventListener = et.addEventListener.bind(et); globalThis.dispatchEvent = et.dispatchEvent.bind(et); }
const { createGdHud } = await import('../dist/gd-hud.js'), { hostNow } = await import('../dist/host-clock.js');

const T = AVS['#gd-hud .avatarsT .av'], CT = AVS['#gd-hud .avatarsCT .av'];   // (slots in d.teams order: T tester, bo; CT cy, di)
const d = { match: 'm', n: 3, teams: { tester: 't', bo: 't', cy: 'ct', di: 'ct' }, score: { t: 1, ct: 1 }, money: {}, round: { id: 'm.3', phase: 'live', endsAt: hostNow() + 60000, rk: { tester: 4, cy: 1 } } };
const G = { mode: 'arena', arena: { kind: 'defuse', map: 'dust2' }, combat: { hp: { tester: 100 }, down: {}, names: {}, d } };
const hud = createGdHud({ world: { operations: { game: G } }, name: () => 'Tester', weapons: { current: null }, recoil: () => ({ pitch: 0, yaw: 0 }), fov: () => 70, move: () => ({ speed: 0, max: 250, onGround: true, landedAgo: 9, ducked: false }), active: () => true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const tick = async () => { await sleep(215); hud.update(); };   // (the team counter is re-read 5× a second)
const ks = a => a.querySelector('.ks'), dg = a => a.querySelector('.dg');

await tick();
ok(ks(T[0]).className === 'ks n4', '4 kills this round: 4 skulls under your portrait (ks n4)', ks(T[0]).className);
ok(ks(CT[0]).className === 'ks n1' && ks(T[1]).className === 'ks' && ks(CT[1]).className === 'ks', "an enemy's 1 kill: 1 skull (both sides); none: none");
// dead: greyed, the skulls stay
G.combat.down.tester = { until: hostNow() + 60000, at: hostNow(), by: 'Cy' }; await tick();
ok(T[0].classList.contains('dead') && ks(T[0]).className === 'ks n4', 'dead: the portrait greyed (dead), its 4 skulls kept');
const src = readFileSync(path.join(root, 'dist/gd-hud.js'), 'utf8');
ok(src.includes('#gd-hud .av.dead>:not(.ks):not(.dg){opacity:.2;filter:grayscale(1)}') && !src.includes('#gd-hud .av.dead{opacity:.2;filter:grayscale(1)}'), "the dead filter greys the portrait's parts, never the skulls or the damage tags");
ok(/\.ks\.n4 i:nth-child\(-n\+4\)/.test(src) && src.includes("--sk"), 'CSS: the n-th skulls shown per count class (made once), drawn as a mask (--sk: CS2\'s kill_pip_default when imported)');
delete G.combat.down.tester;
// past five: the five and the count
d.round.rk.tester = 6; await tick(); ok(ks(T[0]).className === 'ks n5 x' && ks(T[0]).querySelector('b').textContent === '×6', 'past five: the five skulls and the count (×6)');
// the round ends: your damage under the enemies' portraits
d.round = { id: 'm.3', phase: 'over', winner: 't', rk: { tester: 6, cy: 1 }, overAt: hostNow(), nextAt: hostNow() + 7400 };
G.combat.ms = { rev: 1, sumN: 3, sum: { tester: { g: [['cy', 100, 1], ['di', 27, 2]], f: [['cy', 36, 1]], d: 127, t: 36, th: 1 } } };
await tick();
ok(dg(CT[0]).className === 'dg on' && dg(CT[0]).querySelector('.g').textContent === '100 in 1' && dg(CT[0]).querySelector('.t').textContent === '36 in 1', "the round's end: under Cy '100 in 1' (dealt, green) and '36 in 1' (taken, red)", dg(CT[0]).querySelector('.g').textContent + ' / ' + dg(CT[0]).querySelector('.t').textContent);
ok(dg(CT[1]).className === 'dg on' && dg(CT[1]).querySelector('.g').textContent === '27 in 2' && dg(CT[1]).querySelector('.t').textContent === '', "Di: '27 in 2' dealt, nothing taken (that line empty)");
ok(dg(T[0]).className === 'dg' && dg(T[1]).className === 'dg', 'no tag under your own or a team mate\'s portrait');
ok(/#gd-hud \.av \.dg \.g\{color:#8fff6f\}#gd-hud \.av \.dg \.t\{color:#fd3535\}/.test(src), 'colours: dealt #8fff6f, taken #fd3535 (CS2\'s hudmoney gain / loss)');
// the timer between rounds: the next round's countdown
{ const b = Q.get('#gd-hud .timer b'), tm = Q.get('#gd-hud .timer'); ok(/^0:0[78]$/.test(b.textContent) && tm.className === 'timer next', 'the round clock counts down to the next round (r.nextAt): ' + b.textContent);
  d.round.half = true; d.round.nextAt = hostNow() + 21400; await tick(); ok(b.textContent.startsWith('HALFTIME\n0:2') && tm.className === 'timer next half', 'before a side swap: HALFTIME over the countdown', JSON.stringify(b.textContent)); delete d.round.half;
  // (b15 roundtiming) the match's end: the countdown to the next match (d.matchOver.nextAt — CS2's mp_match_restart_delay 25 s), no HALFTIME
  d.round.half = true; d.matchOver = { at: hostNow(), winner: 'ct', nextAt: hostNow() + 24400 }; await tick(); ok(b.textContent === '0:25' && tm.className === 'timer next', 'the match\'s end: the clock counts down to the next match (0:25), never HALFTIME', JSON.stringify([b.textContent, tm.className]));
  // (b15 roundtiming review) paused: the clock stands at the pause moment (the host moves nextAt on at resume) — it never runs down to 0:00 during a pause
  d.paused = { at: hostNow() - 10000 }; await tick(); ok(b.textContent === '0:35' && tm.className === 'timer next', 'paused (10 s ago): the match-end countdown stands at the pause moment (0:35), not running down', JSON.stringify(b.textContent));
  d.round.phase = 'live'; d.round.endsAt = d.paused.at + 50000; await tick(); ok(b.textContent === '0:50', 'paused in a live round: the round clock stands too', b.textContent); d.round.phase = 'over'; delete d.round.endsAt; d.paused = null;
  delete d.matchOver.nextAt; await tick(); ok(b.textContent === '0:00' && tm.className === 'timer', 'an older host (no matchOver.nextAt): 0:00 as before', JSON.stringify([b.textContent, tm.className])); delete d.matchOver; delete d.round.half; }   // (the next tick: back to 'timer next' — a real change)
// nothing written on a tick where nothing changed
{ await tick(); const w0 = writes; await tick(); await tick(); ok(writes === w0, 'unchanged ticks: no class written (avatars, skulls, tags, timer)', writes - w0); }
// b15 bombtick: a T elimination win with the bomb still ticking — the bomb icon (pulsing by the time left) instead of the
// countdown, until it goes off (r.boom); then the countdown again
{ const b = Q.get('#gd-hud .timer b'), tm = Q.get('#gd-hud .timer'); d.round.reason = 'elim'; d.round.planted = { explodeAt: hostNow() + 5000, at: hostNow() - 35000 }; await tick();
  ok(tm.className === 'timer planted f', 'round over, bomb still ticking (5 s left): the planted bomb icon, fast pulse', tm.className);
  d.round.planted.explodeAt = hostNow() + 25000; await tick(); ok(tm.className === 'timer planted', '…25 s left: slow pulse', tm.className);
  d.round.boom = { at: hostNow(), D: 700 }; await tick(); ok(tm.className === 'timer next' && /^0:[0-5][0-9]$/.test(b.textContent), 'gone off (r.boom): the next round\'s countdown again', tm.className + ' ' + b.textContent);
  d.round.reason = 'defuse'; delete d.round.boom; await tick(); ok(tm.className === 'timer next', 'defused (same planted record): the countdown, no bomb icon', tm.className); delete d.round.planted; delete d.round.reason; }
// the next freeze: the report of the round just played is still shown; live: gone
d.n = 4; d.round = { id: 'm.4', phase: 'freeze', freezeUntil: hostNow() + 15000 }; await tick();
ok(dg(CT[0]).className === 'dg on' && dg(CT[0]).querySelector('.g').textContent === '100 in 1' && ks(T[0]).className === 'ks', 'the next freeze: the damage still shown (sumN === d.n − 1); the new round\'s skulls start at none');
d.round = { id: 'm.4', phase: 'live', endsAt: hostNow() + 100000 }; await tick();
ok(dg(CT[0]).className === 'dg' && dg(CT[1]).className === 'dg', 'the round is live: the damage tags gone');
// a new report (rev) while over: rewritten
d.round = { id: 'm.4', phase: 'over', winner: 'ct', overAt: hostNow() }; G.combat.ms = { rev: 2, sumN: 4, sum: { tester: { g: [], f: [['di', 80, 3]], d: 0, t: 80, th: 3 } } }; await tick();
ok(dg(CT[1]).className === 'dg on' && dg(CT[1]).querySelector('.t').textContent === '80 in 3' && dg(CT[0]).className === 'dg', "the next round's report: Di '80 in 3' taken; Cy, untouched, no tag");
// bot takeover: you (dead) control Bo with the bomb — the host keeps it on your key; the C4 icon is on Bo's living portrait, not on yours
document.querySelector('#gd-wp .bombKit').firstElementChild = mkEl();   // (your bomb in the weapon list: its icon element)
d.ctl = { tester: { b: 'bo', n: 'Bo', at: hostNow() } }; d.bomb = { carrier: 'tester' }; G.combat.down.tester = { until: hostNow() + 60000, at: hostNow(), by: 'Cy' }; G.combat.hp.tester = 57; await tick();
ok(T[1].classList.contains('c4') && !T[1].classList.contains('dead') && T[1].__hb.style.transform === 'scaleX(0.57)' && T[0].classList.contains('dead') && !T[0].classList.contains('c4'), "bot takeover: the C4 on the controlled bot's portrait (alive, your HP), not on your dead one", T[0].className + ' / ' + T[1].className);
delete d.ctl; d.bomb = { carrier: 'tester' }; delete G.combat.down.tester; await tick(); ok(T[0].classList.contains('c4') && !T[1].classList.contains('c4'), 'no takeover: the C4 on its carrier', T[0].className);
delete d.bomb; G.combat.hp.tester = 100;
// b5: the plant / defuse progress bar (CS2's): label, seconds left (one decimal), the bar, red when the defuse is too late
{ const now = hostNow(), bar = Q.get('#gd-hud .act .bar i'), box = Q.get('#gd-hud .act');
  d.round = { id: 'm.5', phase: 'live', endsAt: now + 60000, plant: { by: 'tester', start: now - 1600, ms: 3200 } }; hud.update(); let p = hud.progress;
  ok(p.on && p.label === 'Planting the bomb' && Math.abs(p.secs - 1.6) < .11 && Math.abs(p.frac - .5) < .02 && !box.hidden && /^scaleX\(0\.[45]/.test(bar.style.transform), 'planting: "Planting the bomb", 1.6 s left, the bar half full', JSON.stringify(p));
  d.round.plant.by = 'bo'; hud.update(); ok(!hud.progress.on && box.hidden, 'someone else planting: no bar of yours');
  d.round = { id: 'm.5', phase: 'planted', planted: { explodeAt: now + 30000, at: now - 10000 }, defuse: { by: 'tester', start: now - 1000, ms: 5000, kit: true } }; hud.update(); p = hud.progress;
  ok(p.on && p.label === 'Defusing the bomb (kit)' && Math.abs(p.secs - 4) < .11 && !p.late && !box.classList.contains('late'), 'defusing with a kit: 4.0 s left, not late', JSON.stringify(p));
  d.round.defuse = { by: 'tester', start: now - 1000, ms: 10000 }; d.round.planted.explodeAt = now + 6000; hud.update(); p = hud.progress;
  ok(p.on && p.label === 'Defusing the bomb' && Math.abs(p.secs - 9) < .11 && p.late && box.classList.contains('late'), 'no kit, 6 s on the bomb, 9 s to go: red (cannot finish)', JSON.stringify(p));
  { const w0 = writes; hud.update(); hud.update(); ok(writes === w0, 'the same tenth of a second: nothing rewritten', writes - w0); }
  d.round = { id: 'm.5', phase: 'over', winner: 'ct', overAt: now }; hud.update(); ok(!hud.progress.on && box.hidden, 'the round ends: the bar goes');
  { const h2 = createGdHud({ world: { operations: { game: G } }, name: () => 'Tester', weapons: { current: null }, recoil: () => ({ pitch: 0, yaw: 0 }), fov: () => 70, move: () => ({ speed: 0, max: 250, onGround: true, landedAgo: 9, ducked: false }), active: () => false, spectating: () => true, watched: () => 'bo' });
    d.round = { id: 'm.6', phase: 'planted', planted: { explodeAt: now + 30000, at: now - 10000 }, defuse: { by: 'bo', start: now - 1000, ms: 5000, kit: true } }; h2.update();
    ok(h2.progress.on && h2.progress.label === 'Defusing the bomb (kit)', 'dead, watching a mate who defuses: the bar is theirs', JSON.stringify(h2.progress));
    ok(/#gd-hud\.sp \.vb>:not\(\.tc\):not\(\.act\)/.test(src) && !/#gd-hud\.sp \.vb>:not\(\.tc\),/.test(src), 'spectating: the CSS that hides the HUD keeps the progress bar (.act) visible'); d.round = { id: 'm.6', phase: 'over', winner: 'ct', overAt: now }; h2.update(); }
  ok(src.includes("'ar-top', 'ar-alive', 'ar-money', 'ar-prog'"), "arena-ui.js's old bar gives way to this one in a Defuse match"); }

if (fails) { console.error(`FAIL: gd-hud-teamcounter · ${fails} of ${n}`); process.exit(1); }
console.log(`PASS: gd-hud-teamcounter · ${n} checks (kill skulls per portrait from r.rk, dead keeps them, past five the count, your damage dealt / taken under the enemies from the round's end through the next freeze, gone when live, no writes on unchanged ticks, next-round countdown and HALFTIME, b5 plant / defuse progress bar with seconds left and the late red)`);
