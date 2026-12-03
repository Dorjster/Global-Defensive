// 1.9.5 sizing — GD Medium's picture sizes (gd-preset.js mediumSizing, pure) and when they change (frame-gate.js
// createRoundScaler: only at a round's boundary), and their wiring in app.js / graphics.js.
//   node tests/gd-medium-sizing.mjs [--table]     (--table: the sizes on the owner's two screens)
import { readFileSync } from 'node:fs';
const { mediumSizing, MEDIUM_PIXEL_BUDGET, MEDIUM_STEPS, MEDIUM_RATIO } = await import('../dist/gd-preset.js'), { createRoundScaler, ROUND, frameThresholds } = await import('../dist/frame-gate.js');
let pass = 0, fail = 0; const ok = (m, c) => { if (c) pass++; else { fail++; console.log('FAIL ' + m); } }, near = (a, b, e = 1e-3) => Math.abs(a - b) <= e;
ok('the budget is 1.6 M pixels, the steps the ceiling, 90 % and 80 % of it', MEDIUM_PIXEL_BUDGET === 1.6e6 && MEDIUM_STEPS.join() === '1,0.9,0.8');
// ── the reference MacBook Air, 1470×956 CSS px at 2×, Auto resolution ──
{ const S = mediumSizing({ cssW: 1470, cssH: 956, dpr: 2 });
  ok('MacBook Air, Auto: the ceiling is the budget (ratio 1.067: 1568×1020, 1.60 M)', near(S.ceil, Math.sqrt(1.6e6 / (1470 * 956)), 2e-4) && S.ceilW === 1568 && S.ceilH === 1020 && S.mpx <= 1.6 && S.mpx > 1.59);
  ok('…the floor is one buffer pixel per CSS pixel (1470×956)', S.floor === 1 && S.floorW === 1470 && S.floorH === 956);
  ok('…two sizes are left (90 % and 80 % of the ceiling are under the floor: both are the floor, once)', S.ratios.length === 2 && S.ratios[0] === S.ceil && S.ratios[1] === 1);
  ok('…the top step IS the ceiling (not rounded to 0.05)', S.pixelRatio === S.ceil && S.scale === 1);
  const L = mediumSizing({ cssW: 1470, cssH: 956, dpr: 2, step: 1 }); ok('…step 1: 1470×956, never under 1 buffer pixel per CSS pixel', L.bufW === 1470 && L.bufH === 956 && L.perCssX >= 1 && L.perCssY >= 1);
  ok('…a step past the last is the last', mediumSizing({ cssW: 1470, cssH: 956, dpr: 2, step: 9 }).bufW === 1470); }
// ── a 1920×1080 monitor at 1× ──
{ const S = mediumSizing({ cssW: 1920, cssH: 1080, dpr: 1 });
  ok('1920×1080 @ 1: the budget (0.88) is under the floor — the floor wins: 1920×1080, one size', S.underFloor && S.ceil === 1 && S.ratios.length === 1 && S.bufW === 1920 && S.bufH === 1080); }
// ── a chosen resolution: the same budget ──
{ const S = mediumSizing({ cssW: 1470, cssH: 956, dpr: 2, resW: 2048, resH: 1536 });
  ok('2048×1536 chosen, stretched over 1470×956: the budget alone would be ratio 0.713 (1460×1095)', near(Math.sqrt(1.6e6 / (2048 * 1536)), .7133, 1e-3));
  ok('…the floor (1470 across: one buffer pixel per CSS pixel on the axis that needs most) is over it and wins: 1470×1102, one size', S.underFloor && S.ratios.length === 1 && S.bufW === 1470 && S.bufH === 1102 && S.perCssX >= 1 && S.perCssY >= 1);
  const B = mediumSizing({ cssW: 1275, cssH: 956, dpr: 2, resW: 2048, resH: 1536 });   // (black bars: the 4:3 box inside the screen)
  ok('2048×1536 with black bars (box 1275×956): ceiling 1460×1095, 90 % of it, then the floor 1275×956', B.ceilW === 1460 && B.ceilH === 1095 && B.floorW === 1275 && B.ratios.length === 3 && near(B.ratios[1], B.ceil * .9) && B.ratios[2] === B.floor /* (80 % of the ceiling is under the floor) */);
  const T = mediumSizing({ cssW: 1920, cssH: 1080, dpr: 1, resW: 1280, resH: 960 });
  ok('a chosen resolution under the budget and under the box (1280×960 on 1920×1080): its own pixels, one size', T.ceil === 1 && T.floor === 1 && T.ratios.length === 1 && T.bufW === 1280 && T.bufH === 960);
  const Q = mediumSizing({ cssW: 2560, cssH: 1440, dpr: 1, resW: 1920, resH: 1440 });
  ok('1920×1440 chosen on a 2560×1440 screen (2.76 M): the floor is its own 1 : 1 at most', Q.floor === 1 && Q.bufW === 1920 && Q.bufH === 1440 && Q.underFloor); }
// ── never blocky, never over the ceiling: a sweep ──
{ let bad = ''; for (const [w, h] of [[1280, 720], [1366, 768], [1470, 956], [1512, 982], [1728, 1117], [1920, 1080], [2560, 1440], [3440, 1440], [3840, 2160], [800, 600]]) for (const dpr of [1, 1.25, 1.5, 2, 3]) for (const res of [null, [2048, 1536], [1440, 1080], [1920, 1080], [2560, 1440], [1280, 960]]) for (let st = 0; st < 3; st++) {
    const S = mediumSizing({ cssW: w, cssH: h, dpr, resW: res?.[0], resH: res?.[1], step: st }), cap = res ? Math.min(1, Math.max(w / res[0], h / res[1])) : Math.min(1, dpr);
    if (S.pixelRatio < S.floor - 1e-9 || S.pixelRatio > S.ceil + 1e-9 || S.ratios[0] !== S.ceil || S.floor < cap - 1e-9 || (!res && (S.perCssX < Math.min(1, dpr) - 1e-3 || S.perCssY < Math.min(1, dpr) - 1e-3)) || (!S.underFloor && S.ceilW * S.ceilH > 1.6e6 * 1.001) || S.ratios.some((r, i) => i && r >= S.ratios[i - 1])) bad += ` ${w}x${h}@${dpr} ${res || 'auto'} step ${st}`; }
  ok('every screen × ratio × resolution × step: floor ≤ size ≤ ceiling, sizes falling, the ceiling within the budget unless the floor is over it:' + bad, !bad);
  const o = {}; ok('the same record is filled each call (nothing made per frame)', mediumSizing({ cssW: 1470, cssH: 956, dpr: 2 }, o) === o && mediumSizing({ cssW: 1920, cssH: 1080 }, o) === o && o.ratios.length === 1);
  const k = mediumSizing({ cssW: 1470, cssH: 956, dpr: 2, resScale: .8 }); ok('the Resolution scale setting under 1 takes ceiling and floor down with it (the player asked for fewer pixels)', near(k.floor, .8) && k.ceil < .86 && k.ceil >= k.floor);
  ok('MEDIUM_RATIO still caps a small window on a dense screen', mediumSizing({ cssW: 640, cssH: 480, dpr: 3 }).ceil === MEDIUM_RATIO); }
// ── when the size changes: only at a boundary ──
{ const th = frameThresholds(1000 / 60, true, {}, 60), steps = [1.2, 1.08, 1], fine = { median: 16.7, mean: 16.8, late: 0, th, interval: 16.67, gpu: null, budget: 14, cpu: 5 }, slow = { ...fine, median: 25, mean: 26, late: 12 }, cpuSlow = { ...slow, cpu: 16.6 };
  { const R = createRoundScaler(); for (let i = 0; i < 200; i++) R.note(slow); ok('200 slow checks in a fight change nothing by themselves (note() returns no size)', R.debug.changes === 0 && R.debug.over);
    ok('…the boundary after takes one step down', near(R.edge(1e5, 1.2, steps), 1.08)); }
  { const R = createRoundScaler(); for (let i = 0; i < 40; i++) R.note(i % 9 < 3 ? slow : fine); ok('bursts under 2 s (3 slow checks in a row) are no overload: the size stays', R.edge(1, 1.2, steps) === 1.2); }
  { const R = createRoundScaler(); for (let i = 0; i < 60; i++) R.note(cpuSlow); ok('slow frames that are the processor\'s never step down', R.edge(1, 1.2, steps) === 1.2); }
  { const R = createRoundScaler(); for (let i = 0; i < 60; i++) R.note({ ...slow, gpu: 30, mean: 34, median: 33 }); ok('an overload over 1.6× takes two steps at once', R.edge(1, 1.2, steps) === 1); }
  { const R = createRoundScaler(); let r = 1; for (let k = 0; k < ROUND.up - 1; k++) { for (let i = 0; i < 40; i++) R.note(fine); r = R.edge(k, r, steps); } ok('one clean round is not enough to step up', r === 1); for (let i = 0; i < 40; i++) R.note(fine); r = R.edge(9, r, steps); ok(`…${ROUND.up} clean rounds in a row are: one step up`, near(r, 1.08));
    for (let i = 0; i < 40; i++) R.note(slow); r = R.edge(10, r, steps); ok('a step up the next round takes back…', r === 1); let n = 0; while (r === 1 && n < 40) { for (let i = 0; i < 40; i++) R.note(fine); r = R.edge(11 + n, r, steps); n++; } ok(`…costs twice the clean rounds next time (${n})`, n === ROUND.up * 2); }
  { const R = createRoundScaler(); for (let i = 0; i < 5; i++) R.note(fine); ok('a stretch too short to judge (a 2 s round) changes nothing and is carried over', R.edge(1, 1.08, steps) === 1.08 && R.debug.n === 5); }
  { const R = createRoundScaler(); ok('a ratio between two sizes (the ceiling moved) lands on the size at or under it', near(R.edge(1, 1.1, steps), 1.08)); }
  { const R = createRoundScaler(); for (let i = 0; i < 60; i++) R.note(slow); R.reset(5); ok('a new match remembers nothing', !R.debug.over && R.debug.n === 0 && R.edgeAt === 5); } }
// ── wiring ──
{ const A = readFileSync(new URL('../dist/app.js', import.meta.url), 'utf8'), G = readFileSync(new URL('../dist/graphics.js', import.meta.url), 'utf8');
  ok('app.js graphicsCeiling: GD Medium\'s ceiling comes from mediumSizing (a chosen resolution too)', /if\(gdRowNow&&gdG==='Medium'\)return mediumNow\(p\)\.ceil;/.test(A) && A.indexOf("if(gdRowNow&&gdG==='Medium')return mediumNow(p).ceil;") < A.indexOf('if(dispL.on&&dispL.bw)return Math.max(.35,res);'));
  ok('app.js scaleResolution: Medium\'s size changes at the phase\'s edge into freeze time / warmup…', /if\(ph==='freeze'\|\|ph==='warmup'\)\{loadingAt=now;edge=true;\}/.test(A) && /if\(edge\)\{const cur=renderer\.getPixelRatio\(\),next=roundScaler\.edge\(now,cur,mediumNow\(\)\.ratios\);/.test(A));
  ok('…with no rounds (Practice, no phase) or a phase that never restarts: a quiet moment, ROUND.idle after the last', /\(!scalePh\|\|!!lab\.world\?\.operations\?\.game\?\.arena\?\.practice\|\|now-roundScaler\.edgeAt>ROUND\.idle\*ROUND\.long\/\*.*?\*\/\)&&now-roundScaler\.edgeAt>ROUND\.idle&&now-loadingAt>=3000&&gdSafe\(\)/.test(A));
  ok('…and in play it only remembers: the stepping scaler is never asked on Medium', /if\(med\)\{X\.slow=roundScaler\.note\(X\);return;\}/.test(A) && A.indexOf('if(med){X.slow=roundScaler.note(X);return;}') < A.indexOf('const next=scaler.decide(X);'));
  ok('app.js applyGraphics: the ratio is set only when the ceiling, the preset or the Dynamic resolution setting changed', /if\(Math\.abs\(c-ceilWas\)>\.005\|\|key!==ceilKey\)\{ceilWas=c;ceilKey=key;if\(Math\.abs\(renderer\.getPixelRatio\(\)-c\)>\.005\)renderer\.setPixelRatio\(c\);\}/.test(A) && !/gdPresetSync\(false\);[^{]{0,80}renderer\.setPixelRatio\(graphicsCeiling\(p\)\);/.test(A));
  ok('app.js: the other presets\' top step is the ceiling exactly', /k===1\?ceiling/.test(A));
  ok('app.js: the mean of the last 40 frames leaves out its two longest', /mean=n>=20\?\(sum-sorted\[n-1\]-sorted\[n-2\]\)\/\(n-2\)/.test(A));
  ok('graphics.js: a new ratio remakes the composer\'s buffers once (size first, then the ratio)', /composer\._width = z\.x; composer\._height = z\.y; composer\.setPixelRatio\(pr\);/.test(G) && !/composer\.setPixelRatio\(pr\); const z = renderer\.getSize\(new THREE\.Vector2\(\)\); composer\.setSize/.test(G)); }
if (process.argv.includes('--table')) { const row = (name, o) => { const S = mediumSizing(o), out = []; for (let st = 0; st < S.ratios.length; st++) { const T = mediumSizing({ ...o, step: st }); out.push(`${T.bufW}×${T.bufH} (${T.mpx.toFixed(2)} M, ratio ${T.pixelRatio.toFixed(4)}, ${T.perCssX.toFixed(2)}×${T.perCssY.toFixed(2)} buffer px per CSS px)`); }
    console.log(`${name}\n   ceiling ${S.ceilW}×${S.ceilH} · floor ${S.floorW}×${S.floorH}${S.underFloor ? ' · the budget is under the floor: the floor wins' : ''}\n   sizes: ${out.join('  |  ')}`); };
  row('MacBook Air 1470×956 @2, Auto resolution (native or 4:3 stretched)', { cssW: 1470, cssH: 956, dpr: 2 }); row('MacBook Air @2, 4:3 2048×1536 stretched (his setting)', { cssW: 1470, cssH: 956, dpr: 2, resW: 2048, resH: 1536 }); row('MacBook Air @2, 4:3 2048×1536 black bars (box 1275×956)', { cssW: 1275, cssH: 956, dpr: 2, resW: 2048, resH: 1536 });
  row('External 1920×1080 @1, Auto resolution (2048×1536 is not offered there: 4:3 stretched draws the box)', { cssW: 1920, cssH: 1080, dpr: 1 }); row('External 1920×1080 @1, 4:3 1440×1080 stretched', { cssW: 1920, cssH: 1080, dpr: 1, resW: 1440, resH: 1080 }); row('External 1920×1080 @1, 4:3 bars, Auto (box 1440×1080)', { cssW: 1440, cssH: 1080, dpr: 1 }); }
console.log(`${fail ? 'FAIL' : 'PASS'}: gd-medium-sizing · ${pass}/${pass + fail} checks`); process.exit(fail ? 1 : 0);
