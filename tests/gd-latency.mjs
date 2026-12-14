// Input latency tools (GD 1.9.8 — gd-latency.js, app.js, lab.js, gd-perf-overlay.js, gd-console.js gd_latency_test).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createLatency, eventTime, drawLatencyBar } from '../dist/gd-latency.js';
import { runCommand } from '../dist/gd-console.js';
let n = 0; const ok = (name, c, d = '') => { n++; assert(c, name + (d ? ' · ' + d : '')); };
const src = f => readFileSync(new URL('../dist/' + f, import.meta.url), 'utf8');

ok('an event time from the future or 0 reads as now', eventTime(0, 50) === 50 && eventTime(80, 50) === 50 && eventTime(40, 50) === 40);
{ const L = createLatency();
  ok('before any input the line says so', /move the mouse or click/.test(L.line()));
  L.move(100, 100); L.move(104, 104); L.frame(112);   // the oldest movement of the frame counts: 12 ms
  L.move(120, 120); L.frame(126);                       // 6 ms
  ok('move → frame: the oldest movement a frame shows', L.rings.move.q(0) === 6 && L.rings.move.q(1) === 12, L.rings.move.q(0) + ' ' + L.rings.move.q(1));
  L.frame(140); ok('a frame with no input adds nothing', L.rings.move.count === 2);
  L.click(200, 200); L.frame(209); ok('click → frame', L.rings.click.q(.5) === 9 && /click p50 9\.0 · last 9\.0 ms/.test(L.line()), L.line());
  ok('the line names what it leaves out', /\+ GPU, compositor, screen: gd_latency_test/.test(L.line()));
  L.reset(); ok('reset clears it', L.rings.move.count === 0 && L.rings.click.count === 0); }
{ const L = createLatency();
  ok('test off: no bar', L.bar(0) === null);
  L.test = true; ok('test on: black until a click', L.bar(10) === 0);
  L.click(15, 15); ok('the first frame after the click is white', L.bar(20) === 1);
  ok('white for 120 ms', L.bar(130) === 1 && L.bar(141) === 0);
  L.click(200, 200); L.click(205, 205); ok('a second click before the next frame flashes once, from the next frame', L.bar(210) === 1 && L.bar(329) === 1 && L.bar(331) === 0);
  const [x, y, w, h] = L.rect(1920, 1080, 1.5); ok('the bar is on the right edge, half way up, sized in CSS px', x + w === 1920 && w === 84 && h === 240 && y === 420, [x, y, w, h].join()); }
{ // the bar is drawn with raw GL into the default framebuffer and three.js's cache is reset
  const calls = []; const gl = new Proxy({ drawingBufferWidth: 800, drawingBufferHeight: 600, SCISSOR_TEST: 1, COLOR_BUFFER_BIT: 2 }, { get: (t, k) => k in t ? t[k] : (...a) => calls.push([k, ...a]) });
  const R = { rt: 'RT', getContext: () => gl, getPixelRatio: () => 1, getRenderTarget() { return this.rt; }, setRenderTarget(t) { calls.push(['setRenderTarget', t]); }, resetState() { calls.push(['resetState']); } };
  const L = createLatency(); L.test = true; L.click(1, 1); drawLatencyBar(R, 5, L);
  const names = calls.map(c => c[0]);
  ok('the bar: default framebuffer, scissored white clear, state reset, target put back', names.join() === 'setRenderTarget,enable,scissor,clearColor,clear,disable,resetState,setRenderTarget' && calls[0][1] === null && calls.at(-1)[1] === 'RT' && calls[3].slice(1).join() === '1,1,1,1', names.join());
  calls.length = 0; L.test = false; drawLatencyBar(R, 5, L); ok('test off: nothing drawn', calls.length === 0); }
{ const c = runCommand('gd_latency_test 1', { practice: false }); ok('gd_latency_test 1 works outside practice', !c.error && /gd_latency_test 1 · the bar/.test(c.lines[0]));
  ok('gd_latency_test prints the state', runCommand('gd_latency_test', {}).lines[0].startsWith('gd_latency_test 1'));
  ok('gd_latency_test 0 turns it off', runCommand('gd_latency_test 0', {}).lines[0] === 'gd_latency_test 0');
  ok('gd_latency_test x is refused', runCommand('gd_latency_test x', {}).error === true); }
const A = src('app.js'), Lb = src('lab.js'), O = src('gd-perf-overlay.js');
ok('app.js: the bar after the frame, the meter after it', /gfx\.render\(\);if\(gdLatency\.test\)drawLatencyBar\(renderer,performance\.now\(\)\);gpuEnd\(\);gdLatency\.frame\(performance\.now\(\)\)/.test(A));
ok('lab.js: a turn and a trigger press feed the meter', /if\(mx\|\|my\)gdLatency\.move\(e\.timeStamp\)/.test(Lb) && /if\(e\.button===0\)\{triggerGuard\.press\(\);gdLatency\.click\(e\.timeStamp\);\}/.test(Lb));
ok('the overlay shows the latency line', /put\(8, gdLatency\.line\(\)\)/.test(O) && /i < 9/.test(O));
console.log(`PASS: gd-latency · ${n} checks (input → frame, the test bar, gd_latency_test)`);
