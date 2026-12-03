// tools/gd-benchmark.mjs — its pure parts (no browser): the frame statistics, the list of long frames, and (1.9.5 perf) what
// tells WHERE a long frame's time went: changeList (render scale / shader programs / textures changing during the run) and
// hitchCauses (a Chrome trace's slices and the page's CPU profile laid over each frame the page marked as long).
import { benchStats, hitchList, changeList, hitchCauses, passes, pathAt } from '../tools/gd-benchmark.mjs';
let ok = 0, n = 0; const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + d : '')); };
{ const ms = Array.from({ length: 200 }, (_, i) => i === 50 ? 100 : i === 120 ? 40 : 16.7), s = benchStats(ms);
  check('benchStats: frames, frames over 33 ms, the worst frame, the average', s.frames === 200 && s.over33 === 2 && s.max === 100 && Math.abs(s.avgFps - 1000 * 200 / ms.reduce((a, b) => a + b, 0)) < .06, JSON.stringify(s));
  check('benchStats: the 1 % low is the slowest two of 200 frames (70 ms → 14.3 fps)', Math.abs(s.low1 - 1000 / 70) < .06, s.low1);
  check('a steady 60 with one 100 ms frame in 200 fails the 1 % low target; a steady 60 passes', !passes(s) && passes(benchStats(ms.map(() => 16.7))));
  const h = hitchList({ ms, upd: ms.map(() => 2), rend: ms.map(() => 3), ratio: ms.map(() => 1), events: [[0, 0], [1000, 1]] });
  check('hitchList: each long frame with its time, its update / render ms, the scale and the station', h.length === 2 && h[0][1] === 100 && h[0][2] === 2 && h[0][3] === 3 && h[0][5] === 0 && h[1][1] === 40 && h[1][5] === 1, JSON.stringify(h)); }
{ const ms = [16, 16, 16, 16, 16, 16], B = { ms, ratio: [1.27, 1.27, 1.1, 1.1, 1.1, 1.1], prog: [200, 200, 200, 201, 201, 201], tex: [800, 800, 800, 800, 798, 800] }, c = changeList(B);
  check('changeList: a render-scale step, a new shader program and textures going and coming, each with its time', JSON.stringify(c) === JSON.stringify([[48, 'scale', 1.27, 1.1], [64, 'programs', 200, 201], [80, 'textures', 800, 798], [96, 'textures', 798, 800]]), JSON.stringify(c));
  check('changeList: nothing changed → nothing listed', changeList({ ms, ratio: ms.map(() => 1), prog: ms.map(() => 9), tex: ms.map(() => 9) }).length === 0); }
{ // a made-up trace: frame 3 (100 ms, ended at ts 1 000 000 µs) with a 90 ms script slice on the page's main thread and a 12 ms slice in the GPU process; frame 5 (40 ms) with nothing long anywhere
  const ms = [16.7, 16.7, 16.7, 100, 16.7, 40], ev = [
    { ph: 'M', name: 'process_name', pid: 1, args: { name: 'Renderer' } }, { ph: 'M', name: 'thread_name', pid: 1, tid: 1, args: { name: 'CrRendererMain' } },
    { ph: 'M', name: 'process_name', pid: 2, args: { name: 'GPU Process' } }, { ph: 'M', name: 'thread_name', pid: 2, tid: 7, args: { name: 'CrGpuMain' } },
    { ph: 'X', name: 'FireAnimationFrame', pid: 1, tid: 1, ts: 905000, dur: 90000 }, { ph: 'X', name: 'SwapBuffers', pid: 2, tid: 7, ts: 950000, dur: 12000 },
    { ph: 'X', name: 'Tiny', pid: 1, tid: 1, ts: 990000, dur: 3000 }, { ph: 'X', name: 'Before', pid: 1, tid: 1, ts: 100000, dur: 50000 },
    { ph: 'R', name: 'gdH:3', pid: 1, tid: 1, ts: 1000000 }, { ph: 'R', name: 'gdH:5', pid: 1, tid: 1, ts: 1056700 }];
  const profile = { startTime: 890000, nodes: [{ id: 1, callFrame: { functionName: '(root)', url: '', lineNumber: -1 }, children: [2] }, { id: 2, callFrame: { functionName: 'animate', url: 'http://x/app.js', lineNumber: 174 }, children: [3] }, { id: 3, callFrame: { functionName: 'ragdollFrame', url: 'http://x/gd-ragdoll.js', lineNumber: 559 }, children: [4] }, { id: 4, callFrame: { functionName: 'closest', url: 'http://x/nade-mesh.js?v=1', lineNumber: 48 }, children: [] }],
    samples: [2, 4, 4, 4, 2], timeDeltas: [20000, 20000, 30000, 30000, 15000] };
  const c = hitchCauses(ev, ms, { upd: ms.map(() => 2), rend: ms.map(() => 3), profile });
  check('hitchCauses: one entry a marked frame, in order, with its length and when it ended', c.length === 2 && c[0].i === 3 && c[0].ms === 100 && c[0].t === 150 && c[1].i === 5 && c[1].ms === 40, JSON.stringify(c.map(x => [x.i, x.ms, x.t])));
  check('… the slices of 8 ms and more that overlap it, the longest first, by process / thread', c[0].slices.length === 2 && c[0].slices[0].where === 'Renderer/CrRendererMain' && c[0].slices[0].name === 'FireAnimationFrame' && c[0].slices[0].ms === 90 && c[0].slices[1].where === 'GPU Process/CrGpuMain' && c[0].slices[1].ms === 12, JSON.stringify(c[0].slices));
  check('… the functions the main thread ran inside it (the CPU profile\'s samples in the frame\'s interval), and who called the heaviest', c[0].js[0].fn === 'closest nade-mesh.js:49' && c[0].js[0].ms === 80 && c[0].chain === 'closest nade-mesh.js:49 < ragdollFrame gd-ragdoll.js:560 < animate app.js:175', JSON.stringify(c[0].js) + ' · ' + c[0].chain);
  check('… a long frame with nothing long in any traced thread says so (no slices: the time was outside them)', c[1].slices.length === 0 && c[1].chain === '', JSON.stringify(c[1]));
  check('hitchCauses without a profile, and with an empty trace', hitchCauses(ev, ms)[0].js.length === 0 && hitchCauses([], ms).length === 0); }
{ const st = [{ yaw0: 0 }, { yaw0: 1 }], a = pathAt(0, st, 8), b = pathAt(12, st, 8); check('pathAt: 8 s a station, a full turn each', a.i === 0 && a.yaw === 0 && b.i === 1 && Math.abs(b.yaw - (1 + Math.PI)) < 1e-9); }
console.log((ok === n ? 'PASS' : 'FAIL') + ': gd-benchmark · ' + ok + '/' + n); process.exit(ok === n ? 0 : 1);
