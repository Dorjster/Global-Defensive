// GD 1.1 · freeze time in a cool blue grade (the user's call — not a CS2 effect), faded back to the map's own colours as
// the round goes live:
//  · freezeTint (dist/cs2-render.js): all of it while the freeze runs, eased out (smoothstep) over FREEZE.fadeMs (0.5 – 1 s)
//    from the round's freezeUntil, by the host's clock — so a guest whose 'live' arrives late fades on the host's frames;
//    0 in warmup, in a round with no freeze, at the round's end, without a round; allocation-free;
//  · the tint is cool (blue up, red down) and keeps the picture's brightness (luminance within 3 %);
//  · one uniform in the grade already drawn (no pass): the baked map's shader and the first-person gun's grade (GRADE_U /
//    GRADE_PARS) share it, the sky dome takes it; graphics.js adds nothing for it;
//  · driven from arena-scene.js's per-frame mapState, read from the shared world (globalThis.__infra.lab.world) with
//    host-clock.js — no change to lab.js or arena-ui.js; only on a CS2 look (the box maps have no grade to tint).
//   node --expose-gc tests/gd-freeze-look.mjs
import { readFileSync } from 'node:fs';
const C = await import('../dist/cs2-render.js'), THREE = await import('../dist/three.module.js');
let n = 0, bad = 0; const ok = (c, name, d = '') => { n++; if (!c) bad++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + d : '')); };
const src = f => readFileSync(new URL('../dist/' + f, import.meta.url), 'utf8');
const { freezeTint, FREEZE } = C, at = 1e6, FZ = 15000, round = (phase, extra = {}) => ({ phase, at, freezeUntil: at + FZ, ...extra }), end = at + FZ;

// ── 1. the amount over a round ──
ok(FREEZE.fadeMs >= 500 && FREEZE.fadeMs <= 1000, `the fade back takes ${FREEZE.fadeMs} ms (0.5 – 1 s)`);
ok(freezeTint(round('freeze'), at) === 1 && freezeTint(round('freeze'), end - 1) === 1, 'freeze time: fully blue from its first to its last moment');
ok(freezeTint(round('live'), end) === 1 && Math.abs(freezeTint(round('live'), end + FREEZE.fadeMs / 2) - .5) < 1e-9 && freezeTint(round('live'), end + FREEZE.fadeMs) === 0 && freezeTint(round('live'), end + 60000) === 0, 'live: eased out from freezeUntil (half at half the fade), none after it');
{ let mono = true, last = 1; for (let t = 0; t <= FREEZE.fadeMs; t += 5) { const k = freezeTint(round('live'), end + t); if (k > last + 1e-12) mono = false; last = k; } ok(mono, 'the fade only goes down (5 ms steps)'); }
{ const k1 = freezeTint(round('freeze'), end + 100), k2 = freezeTint(round('live'), end + 100); ok(k1 === k2 && k1 < 1, 'a guest still showing "freeze" past freezeUntil fades on the same frames as the host (by the clock, not the phase flag)', k1.toFixed(3)); }
ok(freezeTint(round('planted'), end + 200) === freezeTint(round('live'), end + 200), 'a plant inside the fade does not cut it short');
ok(freezeTint(round('warmup', { freezeUntil: 4e15 }), at + 5) === 0, 'warmup: no tint');
ok(freezeTint(round('live', { freezeUntil: at }), at) === 0 && freezeTint(round('live', { freezeUntil: at }), at + 100) === 0, 'a round with no freeze (freezeUntil = its start): no blue flash at its start');
ok(freezeTint(round('over'), end + 100) === 0 && freezeTint(round('over'), at) === 0, 'the round\'s end: none');
ok(freezeTint(null, at) === 0 && freezeTint(undefined, at) === 0 && freezeTint({}, at) === 0, 'no round: none');
if (globalThis.gc) { const r = round('live'); let s = 0; for (let i = 0; i < 50000; i++) s += freezeTint(r, end + (i % 800)); gc(); const h0 = process.memoryUsage().heapUsed; for (let i = 0; i < 500000; i++) s += freezeTint(r, end + (i % 800)); gc(); const dh = process.memoryUsage().heapUsed - h0; ok(dh < 64 * 1024 && s > 0, 'no allocation per frame (500 000 calls)', (dh / 1024).toFixed(1) + ' KB'); }
else console.log('  (run with --expose-gc for the allocation check)');

// ── 2. the tint itself (gdFreeze's formula, in JS) ──
{ const [tr, tg, tb] = FREEZE.tint, lum = c => .2126 * c[0] + .7152 * c[1] + .0722 * c[2];
  const tint = (c, k) => { const l = lum(c), g = c.map(v => v + (l - v) * FREEZE.desat), t = [g[0] * tr, g[1] * tg, g[2] * tb]; return c.map((v, i) => v + (t[i] - v) * k); };
  const grey = tint([.4, .4, .4], 1), warm = tint([.6, .45, .3], 1);
  ok(grey[2] > grey[1] && grey[1] > grey[0] && warm[2] / warm[0] > .3 / .6 * 1.3, 'cool: blue raised, red lowered (a grey turns blue-grey, a warm wall cooler)', grey.map(v => v.toFixed(3)).join(' '));
  ok(Math.abs(lum(grey) / .4 - 1) < .03 && Math.abs(lum(warm) / lum([.6, .45, .3]) - 1) < .05, 'about the picture\'s own brightness (luminance within 3 % on grey)', (lum(grey) / .4).toFixed(3));
  ok(tint([.4, .5, .6], 0).join() === [.4, .5, .6].join(), 'amount 0: the colours exactly as they were'); }

// ── 3. one uniform in the existing grade, no pass ──
{ const sh = { uniforms: {}, vertexShader: THREE.ShaderLib.basic.vertexShader, fragmentShader: THREE.ShaderLib.basic.fragmentShader }; C.bakedShader(sh, false); const f = sh.fragmentShader, def = name => f.indexOf('vec3 ' + name + '('), use = name => f.indexOf(name + '( skyFog( gl_FragColor');
  ok(sh.uniforms.uFreeze === C.BAKED.uFreeze && C.GRADE_U.uFreeze === C.BAKED.uFreeze && C.FREEZE_U.uFreeze === C.BAKED.uFreeze, 'one shared uniform: the baked map, the first-person gun\'s grade (GRADE_U) and the sky dome');
  ok(def('gdFreeze') > 0 && def('gdFreeze') < use('gdFreeze') && use('gdFreeze') < f.indexOf('#include <tonemapping_fragment>') && f.split('uniform float uFreeze;').length === 2, 'the baked map: gdFreeze declared once, applied after the grade, before three.js\'s output');
  ok(/vec3 cs2Grade\( vec3 c \) \{ return gdFreeze\( cs2Grade0\( c \) \); \}/.test(C.GRADE_PARS) && /uniform float uFreeze;/.test(C.GRADE_PARS) && /vec3 gdFreeze\( vec3 c \) \{ if \( uFreeze <= 0\.0 \) return c;/.test(C.GRADE_PARS), 'the grade other shaders take (GRADE_PARS: the first-person gun, gloves) carries it: cs2Grade = freeze ∘ CS2\'s grade; 0: a skipped branch');
  const skin = src('skin-render.js'), fp = src('fp-view.js'); ok(/Object\.assign\(sh\.uniforms, U, GRADE_U\)/.test(skin) && /GRADE_U\);/.test(fp), 'the gun and arms take GRADE_U whole (the freeze uniform with it)');
  const gx = src('graphics.js'); ok(!/freeze/i.test(gx), 'graphics.js: nothing added for it (no pass, no per-frame work)'); }

// ── 4. driven per frame from the shared world, the host's clock; the sky with it ──
{ const as = src('arena-scene.js'), app = src('app.js'), lab = src('lab.js');
  ok(/import \{ hostNow \} from '\.\/host-clock\.js';/.test(as) && /mapState\(state, dt\) \{ \{ const g = scene\.userData\.baked \? globalThis\.__infra\?\.lab\?\.world\?\.operations\?\.game : null; FREEZE_U\.uFreeze\.value = g \? freezeTint\(g\.combat\?\.d\?\.round, hostNow\(\)\) : 0; \}/.test(as), 'arena-scene.js mapState (each frame in the arena): the round from the shared world, the host\'s clock; 0 off a CS2 look');
  ok(/globalThis\.__infra=\{lab,/.test(app) && /,world,/.test(lab) && /arenaScene\?\.mapState\?\.\(/.test(lab), 'the shared world is reachable as it is (app.js __infra.lab, lab.js world; mapState already called each frame) — no change to lab.js or arena-ui.js');
  ok(/hide\(\) \{ group\.visible = false; dbg\?\.hide\(\); FREEZE_U\.uFreeze\.value = 0;/.test(as), 'leaving the arena: the tint off');
  ok(/domeMat\.onBeforeCompile = sh => \{ Object\.assign\(sh\.uniforms, FREEZE_U\);[^\n]*gdFreeze\( gl_FragColor\.rgb \)/.test(as) && /domeMat\.customProgramCacheKey = \(\) => 'gd-dome-fz';/.test(as), 'the sky dome takes the same tint (one program)'); }

console.log(bad ? `FAIL: gd-freeze-look · ${bad} of ${n}` : `PASS: gd-freeze-look · ${n} checks (blue in freeze, faded out over ${FREEZE.fadeMs} ms by the host's clock, one shared uniform in the grade, no pass)`);
if (bad) process.exit(1);
