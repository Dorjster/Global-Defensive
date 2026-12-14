// The mouse, 1:1 with CS2 (GD 1.9.8 — gd-mouse.js, lab.js, gd-display.js lookStep; GAME-RULES 3.15):
// one count turns sensitivity × 0.022° (CS2 m_yaw / m_pitch), whatever the display scaling (100 / 125 / 150 %), the
// frame time or the frame rate; every count of an event counts (no per-frame cut); only a pointer-lock spike is cut.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { lookSamples, lookTurn, spikeLimit, SPIKE, createMouseMeter, createTriggerGuard } from '../dist/gd-mouse.js';
import { lookStep } from '../dist/gd-display.js';
let n = 0; const ok = (name, c, d = '') => { n++; assert(c, name + (d ? ' · ' + d : '')); };
const src = f => readFileSync(new URL('../dist/' + f, import.meta.url), 'utf8');
const DEG = Math.PI / 180, close = (a, b, e = 1e-12) => Math.abs(a - b) <= e * Math.max(1, Math.abs(b));

// ── One count = sens × 0.022° ──
for (const sens of [0.5, 1, 1.25, 2.5]) ok(`sens ${sens}: one count turns ${(sens * .022).toFixed(4)}°`, close(lookTurn(1, lookStep(sens)) / DEG, sens * .022));
// Display scaling: the page's devicePixelRatio is 1, 1.25 or 1.5 on a Windows PC at 100 / 125 / 150 %. The turn reads
// only counts and the step: the same 1000 counts turn the same angle at every scaling.
{ const turns = [1, 1.25, 1.5].map(dpr => { globalThis.devicePixelRatio = dpr; const s = lookSamples({ movementX: 1000, movementY: 0 }, null, 16); return lookTurn(s.dx, lookStep(1)); });
  ok('100 / 125 / 150 % scaling: 1000 counts turn 22° each time', turns.every(t => close(t / DEG, 22)), turns.map(t => (t / DEG).toFixed(6)).join(' / ')); }
ok('the look code never reads devicePixelRatio or the frame time', !/devicePixelRatio|dt|delta/i.test(src('gd-mouse.js').split('\n').filter(l => !l.trim().startsWith('//')).join('\n').replace(/\/\/.*$/gm, '')));
{ const L = src('lab.js'), i = L.indexOf("document.addEventListener('mousemove'"), h = L.slice(i, L.indexOf('});', i));
  ok('lab.js turns the view by counts × gdSens only (no DPR, no dt, no smoothing)', /rotation\.y-=mx\*sy\*zs/.test(h) && !/devicePixelRatio|dt\b|lerp|damp|smooth/i.test(h.replace(/\/\*[\s\S]*?\*\//g, '')));
  ok('lab.js reads the counts through lookSamples (no ±1200 cut a frame)', /lookSamples\(e,null,lookNow-lookLastAt,lookOut\)/.test(h) && !/clamp\(e\.movementX,-1200,1200\)/.test(L));
  ok('the turn is applied in the event, not queued for a later tick', /camera\.quaternion\.setFromEuler\(rotation\);\}\);/.test(L.slice(i, i + h.length + 3))); }
// cm / 360 the same as CS2: at 800 DPI, sens 1: 360 / 0.022 = 16364 counts = 51.95 cm
{ const counts = 360 / (.022 * 1), cm = counts / 800 * 2.54; ok('cm/360 at 800 DPI, sens 1: 51.95 cm, as CS2', Math.abs(cm - 51.95) < .01 && close(lookTurn(counts, lookStep(1)), 2 * Math.PI, 1e-9), cm.toFixed(2)); }

// ── Every count counts ──
// A slow frame (33 ms) carrying a 1600 DPI flick: 2400 counts in one event. Before 1.9.8 the frame was cut to 1200.
{ const s = lookSamples({ movementX: 2400, movementY: -300 }, null, 33); ok('a 33 ms frame with 2400 counts keeps all 2400', s.dx === 2400 && s.dy === -300, JSON.stringify(s)); }
{ const s = lookSamples({ movementX: 9000, movementY: 0 }, null, 100); ok('a 100 ms hitch with 9000 counts keeps them (limit ' + spikeLimit(100) + ')', s.dx === 9000); }
// The coalesced samples (8000 Hz mouse: many a frame): their sum, each sample checked on its own
{ const co = Array.from({ length: 133 }, (_, i) => ({ movementX: 3 + (i % 2), movementY: -1 })), sum = co.reduce((a, c) => a + c.movementX, 0);
  const s = lookSamples({ movementX: sum, movementY: -133 }, co, 16); ok('133 coalesced samples: every count, n = 133', s.dx === sum && s.dy === -133 && s.n === 133, JSON.stringify(s)); }
{ const s = lookSamples({ movementX: 50, movementY: 0 }, [{ movementX: 0, movementY: 0 }], 16); ok('samples all zero while the event moved: the event\'s own counts', s.dx === 50); }
// A spike (Chromium's jump when the lock is taken): one absurd sample is cut
{ const s = lookSamples({ movementX: 40000, movementY: 0 }, null, 1); ok('a 40000-count jump in 1 ms is cut to the spike limit', s.dx === SPIKE); }
ok('the spike limit grows with the time since the last event', spikeLimit(8) === SPIKE && spikeLimit(32) === 4 * SPIKE && spikeLimit(0) === SPIKE && spikeLimit(5000) === SPIKE);
// No allocation per event: the out object is reused
{ const out = { dx: 0, dy: 0, n: 0 }; ok('lookSamples fills the object it is given', lookSamples({ movementX: 1, movementY: 2 }, null, 16, out) === out && out.dx === 1 && out.dy === 2); }

// ── The overlay's m_rawinput line ──
{ const m = createMouseMeter(); m.set('raw', 'raw'); let t = 0; for (let f = 0; f < 61; f++) { m.note(10, -2, 8); m.frame(t); t += 1000 / 60; }
  const line = m.line(1.25); ok('the meter: counts a frame, events and samples a second, raw or not, the step', /raw \(m_rawinput 1\)/.test(line) && /10,-2 counts\/frame/.test(line) && /6\d events\/s/.test(line) && /4\d\d samples\/s/.test(line) && /0\.022° × sens 1\.25/.test(line), line);
  m.set('raw', 'accel'); ok('the plain lock is named as not raw', /NOT raw/.test(m.line(1))); }
ok('the perf overlay shows the mouse line', /put\(7, mouseMeter\.line\(gdSens\.v\)\)/.test(src('gd-perf-overlay.js')) && /mouseMeter\.frame\(now\)/.test(src('gd-perf-overlay.js')));
ok('lab.js tells the meter which lock it got', /mouseMeter\.set\('raw','raw'\)/.test(src('lab.js')) && /mouseMeter\.set\('raw','accel'\)/.test(src('lab.js')));
// ── The held trigger and mouse moves (1.9.8: Windows spray cut by a move whose raw-input buttons read "up") ──
{ const w = createTriggerGuard(true); w.press(); const cut = [0, 0, 0, 0].map(b => w.move(b));
  ok('Windows: a spray whose moves never carry the button is never cut by a move', cut.every(c => !c));
  w.press(); ok('Windows: moves that carried the button, then one without it, end the hold (the release the b17 guard is for)', !w.move(1) && !w.move(1) && w.move(0));
  w.press(); ok('Windows: each hold starts unproven', !w.seen && !w.move(0));
  const m = createTriggerGuard(false); m.press(); ok('Mac / Linux: a move without the button ends the hold, as before', m.move(0));
  m.press(); ok('Mac / Linux: a move with it keeps it', !m.move(1)); }
{ const L = src('lab.js');
  ok('lab.js: a move lets the trigger go only through the guard', /triggerGuard\.move\(e\.buttons\)\)pistol\.release/.test(L) && !/if\(!\(e\.buttons&1\)&&inArena\(\)\)pistol\.release\?\.\(\);if\(spectator/.test(L));
  ok('lab.js: a trigger press starts a new hold for the guard', /if\(e\.button===0\)\{triggerGuard\.press\(\);gdLatency\.click\(e\.timeStamp\);\}[^]{0,400}?if\(pistol\.equipped\)pistol\.button\(e\.button,true/.test(L));
  ok('lab.js: the wheel (jump during a spray) goes through the guard too', /t==='wheel'\?triggerGuard\.move\(e\.buttons\)/.test(L));
  ok('lab.js: the guard knows Windows from the user agent', /createTriggerGuard\(\/Windows\/\.test/.test(L)); }
console.log(`PASS: gd-mouse · ${n} checks (1:1 at 100 / 125 / 150 %, cm/360 as CS2, every count, spikes, the overlay line, the held trigger)`);
