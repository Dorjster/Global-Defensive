// b15 ITEM 20: Settings → Video → Dynamic resolution, in the real game (muted, a CS2 map file when imported).
// Practice on a map with 10 bots, Medium, 1920×1080, the GPU loaded (after every frame a full-screen pass costing `gpuload`
// loop iterations a pixel — tests/browser/gd-soak-e2e.mjs's weak-GPU emulation) so the frame rate cannot hold 60 at full scale.
// (Review: the first version slowed the CPU (CDP ×6) instead — the scaler rightly never steps down for a main thread that is
// itself over the frame slot (frame-gate.js createScaler hardCpu: a smaller picture would only blur it), so Auto stayed at 1
// and the test failed by design. A GPU limit is what the dynamic resolution answers.)
//   · Dynamic resolution Auto (Medium: on) — the render scale steps down below the preset's ceiling within ~25 s (practice is a
//     quiet moment: frame-gate.js createScaler may step at once);
//   · Off — the render scale stays at the ceiling the whole time;
//   (the Settings row and its reset: tests/gd-medium60.mjs)
// Run (with the browser lock, imported assets):
//   GD_ASSETS_DIR=… GD_MAPS_DIR=… node tests/browser/gd-dynres-e2e.mjs <repo> [map=dust2] [secs=25] [gpuload=48]
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import { mkdtempSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root = '.', ...rest] = process.argv.slice(2); const O = Object.fromEntries(rest.map(a => a.split('=')));
const MAP = O.map || 'dust2', SECS = +(O.secs || 25), GPULOAD = +(O.gpuload || 48);
let fail = 0; const ok = (m, c, d = '') => { console.log((c ? 'PASS ' : 'FAIL ') + m + (d !== '' ? ' · ' + d : '')); if (!c) fail++; };
const server = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'DYNR01', HOST_KEY: 'k', CAMPAIGN_SAVE: path.join(mkdtempSync(path.join(os.tmpdir(), 'dr-')), 's.json') }, stdio: ['ignore', 'pipe', 'pipe'] });
process.on('exit', () => { try { server.kill(); } catch {} });
const base = await new Promise(r => server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) r('http://127.0.0.1:' + m[1]); }));
const b = await chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: false, args: ['--mute-audio', '--use-angle=metal', '--ignore-gpu-blocklist', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows'] });
async function run(dynRes) {
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  await p.addInitScript(v => { localStorage.setItem('infra-name', 'DynRes'); localStorage.setItem('infra-player-preferences', JSON.stringify({ graphics: 'Medium', gdPreset: 'Medium', ...(v ? { dynRes: v } : {}) })); }, dynRes);
  await p.goto(base + '/'); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 60000 }); await p.waitForTimeout(1000);
  await p.evaluate(() => document.querySelector('[data-start=arena]').click()); await p.waitForTimeout(400);
  await p.selectOption('#ss-ar-kind', 'practice'); await p.waitForTimeout(300); await p.selectOption('#ss-ar-map', MAP);
  await p.evaluate(() => { const s = document.getElementById('ss-ar-bots'); const o = document.createElement('option'); o.textContent = '10'; s.append(o); s.value = '10'; const f = document.getElementById('ss-pr-bots'); if (f) f.value = 'fight'; });
  await p.evaluate(() => document.getElementById('ss-ar-solo').click());
  await p.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), null, { timeout: 300000 });
  await p.evaluate(() => { __infra.lab.campaignUI?.close?.(); __infra.lab.arenaUI?.buy?.(false); __infra.lab.enter(); });
  const r0 = await p.evaluate(() => ({ ratio: __infra.renderer.getPixelRatio(), cs2: !!__infra.lab.arenaScene?.boxes?.nadeMesh }));
  await p.evaluate(async n => { const T = await import('/three.module.js'), I = __infra, r = I.renderer, g = I.gfx;
    const mat = new T.ShaderMaterial({ uniforms: { uN: { value: n }, uZ: { value: 0 } }, vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'uniform float uN;uniform float uZ;void main(){vec2 p=gl_FragCoord.xy*.001;float a=0.;for(int i=0;i<4096;i++){if(float(i)>=uN)break;a+=sin(p.x*float(i)+a)*cos(p.y+a*1.3);}gl_FragColor=vec4(vec3(a*uZ),0.);}', blending: T.AdditiveBlending, depthTest: false, depthWrite: false, transparent: true });
    const q = new T.Mesh(new T.PlaneGeometry(2, 2), mat); q.frustumCulled = false; const sc = new T.Scene(); sc.add(q); const cam = new T.OrthographicCamera(); const f = g.render;
    g.render = function () { const o = f.apply(this, arguments); const ac = r.autoClear, rt = r.getRenderTarget(); r.autoClear = false; r.setRenderTarget(null); r.render(sc, cam); r.autoClear = ac; r.setRenderTarget(rt); return o; }; }, GPULOAD);
  const seen = []; for (let i = 0; i < SECS; i++) { await p.waitForTimeout(1000); seen.push(await p.evaluate(() => +__infra.renderer.getPixelRatio().toFixed(2))); }
  await p.close(); return { start: r0.ratio, cs2: r0.cs2, min: Math.min(...seen), seen };
}
try {
  const auto = await run(null), off = await run('off');
  ok(`map ${MAP} is the imported CS2 map file`, auto.cs2 && off.cs2);
  ok('Auto on Medium: the render scale steps down below the ceiling when the GPU cannot hold 60', auto.min < auto.start - .01, JSON.stringify(auto));
  ok('Off: the render scale stays at the ceiling', off.min >= off.start - .01, JSON.stringify(off));
} finally { await b.close(); server.kill(); }
console.log(fail ? `FAIL: gd-dynres-e2e · ${fail} failed` : 'PASS: gd-dynres-e2e'); process.exitCode = fail ? 1 : 0;
