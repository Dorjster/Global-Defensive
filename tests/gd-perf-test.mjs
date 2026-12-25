// GD 1.9.10 · the performance test (Esc → Performance test): its numbers, its table and its wiring.
import { readFileSync } from 'node:fs';
import { stepStats, reportText, STEP_MS, SKIP_MS } from '../dist/gd-perf-test.js';
let n = 0, bad = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('FAIL ' + m); } else console.log('PASS ' + m); };
const src = f => readFileSync(new URL('../dist/' + f, import.meta.url), 'utf8');
const s = stepStats([16.7, 16.7, 33.3, 16.7], [5, 6, 7, 8], [10, 12, 14]);
ok(s.n === 4 && s.fps === 48 && s.p50 === 16.7 && s.p95 === 33.3 && s.cpu === 7 && s.gpu === 12, 'stepStats: fps from the mean frame, p50 / p95, median CPU and GPU');
ok(stepStats([]).fps === 0 && stepStats([16.7]).gpu === null, 'stepStats: no frames → 0 fps; no timer results → GPU null (shown as -)');
const t = reportText({ version: '1.9.10', gpu: 'Intel(R) Graphics', preset: 'preset Lowest · set', size: '960×540', window: '1536×864', dpr: '1.25', screen: '1920×1080 (covered)', vsync: true, hz: 60, platform: 'Windows' }, [{ label: 'as is', ...s }, { label: 'no HUD', ...stepStats([16.7], [], []) }]);
ok(/Global Defensive 1\.9\.10/.test(t) && /Intel\(R\) Graphics/.test(t) && /960×540/.test(t) && / · screen 1920×1080 \(covered\)/.test(t) && /VSync on · 60 Hz · Windows/.test(t), 'the table names the version, GPU, preset, picture size, VSync and platform');
ok(/^as is\s+48\s+16\.7\s+33\.3\s+7\.0\s+12\.0$/m.test(t) && /^no HUD\s+60\s+16\.7\s+16\.7\s+-\s+-\s*$/m.test(t), 'one row a step: fps, p50, p95, CPU, GPU');
ok(STEP_MS === 5000 && SKIP_MS === 1000 && /STEPS = \[[\s\S]*'as-is'[\s\S]*'no-hud'[\s\S]*'half'[\s\S]*'empty'[\s\S]*'empty-half'/.test(src('gd-perf-test.js')), 'five steps of 5 s (the first second not counted): as is, no HUD, half size, empty scene, empty + half — 25 s');
const app = src('app.js'), menu = src('gd-menu.js');
ok(/function scaleResolution\(\)\{if\(gdPerfTest\?\.hold\)return;/.test(app) && /const meas=auto&&gdFrame&&!gdPerfTest\?\.hold&&/.test(app), 'the dynamic resolution and Auto graphics hold still during the test');
ok(/gdPerfTest\?\.gpu\(ms\)/.test(app) && /gdPerfTest\?\.frame\(frameMs,performance\.now\(\)-frameStart\)/.test(app) && /if\(!gdFrame&&gdPerfTest\?\.running\)gdPerfTest\.stop\(\);/.test(app), 'app.js feeds it every drawn GD frame and GPU timer result; leaving the match stops it');
ok(/let tailPre=0,tailMs=0;\/\*[^*]*\*\/if\(!menuCovers\(\)\)\{/.test(app) && !/(const|let) tailPre=tailOn/.test(app) && !/\*\/let tailMs=0;if\(tailOn\)/.test(app) && /-tailPre-tailMs;/.test(app), '1.9.11: tailPre / tailMs declared before the menu block — the CPU line after it reads them (inside it, every match frame threw and skipped the overlay and this test)');
ok(/ptest:\{ratio\(r\)\{renderer\.setPixelRatio\(r\);gfx\?\.setSize\(innerWidth,innerHeight\);\}/.test(app), 'half size goes through the renderer and the composer together');
ok(/data-gm="ptest"/.test(menu) && /act === 'ptest'\) \{ enter\(\); gdPerfTest\?\.start\(\); \}/.test(menu), 'Esc menu: Performance test → back into the match, then the test');
console.log((bad ? 'FAIL' : 'PASS') + ': gd-perf-test · ' + (n - bad) + '/' + n + ' checks (the performance test: numbers, table, wiring)'); if (bad) process.exit(1);
