// Global Defensive benchmark (ITEM 20, b15): one command that prints the average fps and the 1 % lows per map and saves a JSON.
//
//   node tools/gd-benchmark.mjs                      (npm run bench) — Dust II, Mirage, Inferno at Medium, 1920×1080
//   node tools/gd-benchmark.mjs preset=Low maps=dust2 secs=40 view=1920x1080@1 throttle=4 out=bench.json
//
// What it does, per map: starts the game's own LAN server (lan/server.mjs, your imported CS2 maps and assets from the desktop
// app's folder), opens Chrome / Edge MUTED, starts Practice on the map with 10 bots that fight (you in god mode, infinite
// grenades), then flies a FIXED camera path: four stations (T spawn, bomb site A, bomb site B, CT spawn), at each one a full
// slow turn (secs / 4 seconds) while two smokes and a molotov are thrown around the station from the station itself. The first
// `warm` seconds at the first station are not measured (shaders, buffers). Measured: every frame the game drew (the display
// clock between drawn frames) → average fps (frames / time), 1 % low (the frame rate of the slowest 1 % of frames, averaged:
// 1000 / mean of the slowest 1 % frame times), 0.1 % low, p50 / p99 frame time, frames over 33 ms, draw calls, triangles, the
// render scale the dynamic resolution chose, and the main thread's own ms per frame (update / render / rest).
// Target (GD-CS2-PARITY-PROMPT ITEM 20): Medium ≥ 60 fps average and ≥ 45 fps 1 % low on an M1 8 GB and an Intel UHD 620 laptop.
// A 60 Hz display caps the average at 60 (the game paces itself to the refresh): "≥ 60" is read as ≥ 59.5.
//
// Options (key=value):
//   maps=dust2,mirage,inferno  preset=Medium (Very Low | Low | Medium | High | Ultra)  view=1920x1080@1 (CSS width x height @ scale)
//   secs=48 (measured seconds per map)  warm=8  bots=10  throttle=1 (Chrome CPU slow-down ×N: weak-CPU emulation)
//   dynres=<auto|on|off> (the Dynamic resolution setting; default: the game's default for the preset)
//   unlimited=1 (no vsync, no fps cap: how far past 60 the computer can go)   headless=0
//   chrome=<path to chrome/edge/chromium>   (or the CHROME env)   assets=<dir> mapsdir=<dir> (default: the desktop app's folder)
//   out=<file.json> (default gd-benchmark-<date>.json in the current folder)   profile=1 (a JS CPU profile: top functions by self time)
//   game=<dir> (another checkout of the game to measure — e.g. the version before a change)
//   shots=<dir> (a screenshot per station: check the path looks right)   census=1 (one frame's objects, render calls, matrix walk)
//   gpuload=<n> (weak-GPU emulation: after every frame a full-screen pass of n loop iterations a pixel that adds nothing to
//     the picture — its cost grows with the pixels drawn, so the dynamic resolution can answer it as on a weak GPU; 0 = off)
//   mult=<n> (every frame drawn n times: the whole frame's cost × n, CPU and GPU — where a strong computer sits at the display's
//     refresh on every map (an M3 holds Low at 120 fps on all eight), this is what shows which map is dearer to draw; with unlimited=1)
//   path=tour (instead of turning at four stations: the camera FLIES the map at eye height, station to station and back to the
//     first, looking where it goes, a slow glance left and right on the way — everything a walk through the map brings into
//     view for the first time is in the measure: the hitches of a round, not of a turn on the spot)
//   init=<file.js> (a script run in the page before the game starts: A/B switches)
//   eval=<file.js> (an expression evaluated in the page after the warm-up, printed: your own probe)
//   trace=1 (1.9.5 perf: WHERE a long frame's time went when the main thread was idle — a Chrome trace of the measured part
//     (the page's main thread, its compositor, the GPU process, V8's garbage collector); for every frame over 33 ms the slices
//     of 8 ms and more that overlap it, by process and thread, are printed and saved (hitchCauses); and every change of the render
//     scale, of the count of shader programs (a new one = a compile) and of textures on the GPU is listed with its time (changes))
//   app=<path to the desktop app's binary> (measure IN THE DESKTOP APP, not Chrome: the app is started muted on a temporary user
//     folder that links your imported maps and assets, with GD_INFRA_IMPORT=skip; the game it runs is the one its Resources/app
//     points at — a dev copy of the installed app whose Resources/app links to this checkout's desktop/ measures this checkout)
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, existsSync, mkdirSync, readFileSync, symlinkSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath } from 'node:url';

const SELF = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const O = Object.fromEntries(process.argv.slice(2).map(a => { const i = a.indexOf('='); return i > 0 ? [a.slice(0, i), a.slice(i + 1)] : [a, '1']; }));
const ROOT = O.game ? path.resolve(O.game) : SELF;   // (game=<another checkout>: measure that version's game with this tool — before / after)
const MAPS = (O.maps || 'dust2,mirage,inferno').split(',').filter(Boolean), PRESET = O.preset || 'Medium', SECS = Math.max(8, +(O.secs || 48)), WARM = Math.max(2, +(O.warm || 8));
const MULT = Math.max(1, Math.min(16, Math.round(+(O.mult || 1)))), TOUR = O.path === 'tour';
const TRACE = O.trace === '1', APP = O.app ? path.resolve(O.app) : '';
const BOTS = Math.max(0, Math.min(11, +(O.bots ?? 10))), THROTTLE = Math.max(1, +(O.throttle || 1)), UNLIMITED = O.unlimited === '1', PROFILE = O.profile === '1';
const [, VW, VH, VS] = (/^(\d+)x(\d+)(?:@([\d.]+))?$/.exec(O.view || '1920x1080@1') || [0, 1920, 1080, 1]).map(Number);
const OUT = path.resolve(O.out || `gd-benchmark-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.json`);

// ── pure helpers (tests/gd-benchmark.mjs) ──
// Frame-time statistics from the drawn frames' intervals (ms): average fps over the whole time, the 1 % and 0.1 % lows.
export function benchStats(ms) {
  const n = ms.length; if (!n) return { frames: 0, avgFps: 0, low1: 0, low01: 0, p50: 0, p99: 0, max: 0, over33: 0 };
  const s = Float64Array.from(ms).sort(), total = s.reduce((a, b) => a + b, 0);
  const lowOf = f => { const k = Math.max(1, Math.round(n * f)); let t = 0; for (let i = n - k; i < n; i++) t += s[i]; return +(1000 / (t / k)).toFixed(1); };
  const at = q => +s[Math.min(n - 1, Math.floor(n * q))].toFixed(2);
  return { frames: n, avgFps: +(1000 * n / total).toFixed(1), low1: lowOf(.01), low01: lowOf(.001), p50: at(.5), p99: at(.99), max: +s[n - 1].toFixed(1), over33: ms.filter(x => x > 33.4).length };
}
// The verdict for ITEM 20's target (a 60 Hz display's 59.9x counts as 60).
export const TARGET = Object.freeze({ avg: 59.5, low1: 45 });
export const passes = st => st.avgFps >= TARGET.avg && st.low1 >= TARGET.low1;
// The camera path: stations (x, z in game units) → for time t (s) since the path started, the station index and the yaw.
// Each station is held secsPer seconds and turned through a full circle (starting facing the map's middle), then the next.
export function pathAt(t, stations, secsPer) { const n = stations.length, i = Math.floor(t / secsPer) % n, f = (t % secsPer) / secsPer; return { i, yaw: stations[i].yaw0 + f * Math.PI * 2 }; }
// The desktop app's data folder (Electron userData for "Global Defensive") on this OS.
export function appDataDir(platform = process.platform, env = process.env, home = os.homedir()) {
  if (platform === 'darwin') return path.join(home, 'Library', 'Application Support', 'Global Defensive');
  if (platform === 'win32') return path.join(env.APPDATA || path.join(home, 'AppData', 'Roaming'), 'Global Defensive');
  return path.join(env.XDG_CONFIG_HOME || path.join(home, '.config'), 'Global Defensive');
}
export function browserCandidates(platform = process.platform, env = process.env) {
  if (platform === 'darwin') return ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge', '/Applications/Chromium.app/Contents/MacOS/Chromium'];
  if (platform === 'win32') { const pf = [env.PROGRAMFILES, env['PROGRAMFILES(X86)'], env.LOCALAPPDATA].filter(Boolean); return pf.flatMap(d => [path.join(d, 'Google', 'Chrome', 'Application', 'chrome.exe'), path.join(d, 'Microsoft', 'Edge', 'Application', 'msedge.exe')]); }
  return ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/microsoft-edge'];
}

async function main() {
  const exe = O.chrome || process.env.CHROME || browserCandidates().find(p => existsSync(p));
  if (!exe) { console.error('No Chrome / Edge found: pass chrome=<path to the browser>'); process.exit(2); }
  const data = appDataDir(), assets = O.assets || process.env.GD_ASSETS_DIR || path.join(data, 'assets'), mapsDir = O.mapsdir || process.env.GD_MAPS_DIR || path.join(data, 'maps');
  const sh = (c, a) => { try { return execFileSync(c, a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return ''; } };
  const machine = { os: `${os.type()} ${os.release()} ${os.arch()}`, cpu: os.cpus()[0]?.model || '', cores: os.cpus().length, memGB: +(os.totalmem() / 2 ** 30).toFixed(1), power: process.platform === 'darwin' ? sh('pmset', ['-g', 'batt']).split('\n')[1]?.trim() || '' : '', browser: exe, node: process.version, when: new Date().toISOString() };
  const settings = { game: ROOT, maps: MAPS, preset: PRESET, view: `${VW}x${VH}@${VS}`, secs: SECS, warm: WARM, bots: BOTS, throttle: THROTTLE, mult: MULT, path: TOUR ? 'tour' : 'stations', gpuload: +O.gpuload || 0, unlimited: UNLIMITED, dynres: O.dynres || 'default', where: APP ? 'desktop app' : 'browser', ...(APP ? { app: APP } : {}), trace: TRACE, assets: existsSync(assets) ? assets : null, mapsDir: existsSync(mapsDir) ? mapsDir : null };
  console.log('machine', JSON.stringify(machine)); console.log('settings', JSON.stringify(settings));
  if (!existsSync(mapsDir)) console.log('WARNING: no imported maps folder (' + mapsDir + '): the built-in maps are measured, not the CS2 ones');

  let b, base, kill = () => {}, appPage = null;
  if (APP) {   // (app=<binary>: the desktop app itself — its own server, its own window; a temporary user folder linking the imported maps and assets)
    const udir = path.join(mkdtempSync(path.join(os.tmpdir(), 'gdb-app-')), 'Global Defensive'); mkdirSync(udir);
    if (existsSync(mapsDir)) symlinkSync(mapsDir, path.join(udir, 'maps')); if (existsSync(assets)) symlinkSync(assets, path.join(udir, 'assets'));
    writeFileSync(path.join(udir, 'video.json'), JSON.stringify({ vsync: !UNLIMITED }));   // (unlimited=1: the app's own VSync off — desktop/main.mjs reads it at start)
    const port = 9400 + Math.floor(Math.random() * 400), aenv = { ...Object.fromEntries(Object.entries(process.env).filter(([k]) => k !== 'ELECTRON_RUN_AS_NODE')), GD_INFRA_IMPORT: 'skip' };
    const app = spawn(APP, ['--mute-audio', '--remote-debugging-port=' + port, '--user-data-dir=' + udir], { stdio: 'ignore', env: aenv });
    kill = () => { try { app.kill('SIGKILL'); } catch {} }; process.on('exit', kill);
    const { chromium } = await import('playwright-core');
    for (let i = 0; i < 120 && !b; i++) { try { b = await chromium.connectOverCDP('http://127.0.0.1:' + port); } catch { await new Promise(r => setTimeout(r, 500)); } }
    if (!b) { kill(); throw new Error('the desktop app did not start: ' + APP); }
    for (let i = 0; !appPage && i < 120; i++) { appPage = b.contexts()[0]?.pages().find(q => /^https?:/.test(q.url())) || null; if (!appPage) await new Promise(r => setTimeout(r, 500)); }
    if (!appPage) { kill(); throw new Error('the desktop app opened no game window'); }
    await appPage.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 120000 }); base = new URL(appPage.url()).origin;
    const ai = await appPage.evaluate(() => globalThis.infraDesktop?.info?.()).catch(() => null); console.log('desktop app', JSON.stringify({ version: ai?.version, dataDir: ai?.dataDir, base }));
  } else {
  const env = { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'BENCH1', HOST_KEY: 'k', CAMPAIGN_SAVE: path.join(mkdtempSync(path.join(os.tmpdir(), 'gdb-')), 's.json'), ...(existsSync(assets) ? { GD_ASSETS_DIR: assets } : {}), ...(existsSync(mapsDir) ? { GD_MAPS_DIR: mapsDir } : {}) };
  const server = spawn(process.execPath, ['lan/server.mjs'], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] }); let slog = '';
  server.stdout.on('data', d => { slog = (slog + d).slice(-20000); }); server.stderr.on('data', d => { slog = (slog + d).slice(-20000); });
  kill = () => { try { server.kill(); } catch {} }; process.on('exit', kill);
  base = await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('server did not start:\n' + slog)), 60000); server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) { clearTimeout(t); res('http://127.0.0.1:' + m[1]); } }); });
  const angle = process.platform === 'darwin' ? ['--use-angle=metal'] : [];
  const { chromium } = await import('playwright-core');   // (loaded when a run starts: tests import this module where no packages are installed)
  b = await chromium.launch({ executablePath: exe, headless: O.headless === '1', args: ['--mute-audio', ...angle, '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows', ...(UNLIMITED ? ['--disable-gpu-vsync', '--disable-frame-rate-limit'] : [])] });
  }
  const results = [];
  try { for (const map of MAPS) results.push(await runMap(b, base, map, appPage)); }
  finally { await b.close().catch(() => {}); kill(); }
  const report = { tool: 'gd-benchmark', target: TARGET, machine, settings, results, pass: results.length > 0 && results.every(r => r.ok && passes(r.stats)) };
  writeFileSync(OUT, JSON.stringify(report, null, 1));
  console.log('\n map       avg fps   1% low   0.1% low   p99 ms   >33ms   draws   scale   verdict');
  for (const r of results) { const s = r.stats; console.log(' ' + r.map.padEnd(9) + String(s.avgFps).padStart(8) + String(s.low1).padStart(9) + String(s.low01).padStart(11) + String(s.p99).padStart(9) + String(s.over33).padStart(8) + String(r.draws?.avg ?? '').padStart(8) + String(r.ratio?.min ?? '').padStart(8) + '   ' + (!r.ok ? 'ERROR ' + r.error : passes(s) ? 'PASS' : 'FAIL') + (r.cs2 ? '' : ' (not a CS2 map file)')); }
  console.log(`\n${report.pass ? 'PASS' : 'FAIL'}: target ≥ ${TARGET.avg} fps average and ≥ ${TARGET.low1} fps 1 % low on every map · saved ${OUT}`);
  process.exitCode = report.pass ? 0 : 1;
}

let appInit = false;
async function runMap(b, base, map, appPage = null) {
  const p = appPage || await b.newPage({ viewport: { width: VW, height: VH }, deviceScaleFactor: VS }); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
  try {
    if (!appPage || !appInit) await p.addInitScript(([preset, dynres, unl]) => { try { localStorage.setItem('infra-name', 'Bench'); localStorage.setItem('infra-face-name', 'Bench'); localStorage.setItem('infra-face', 'smile'); localStorage.setItem('infra-player-preferences', JSON.stringify({ graphics: preset === 'Very Low' ? 'Low' : preset, gdPreset: preset, ...(dynres ? { dynRes: dynres } : {}), ...(unl ? { fpsCap: 0 } : {}) })); } catch {} }, [PRESET, O.dynres || null, UNLIMITED]);
    if (O.init && (!appPage || !appInit)) await p.addInitScript({ content: readFileSync(path.resolve(O.init), 'utf8') });   // (init=<file.js>: run in the page before the game — A/B switches)
    appInit = true; await p.goto(base + '/'); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 120000 }); await p.waitForTimeout(1000);
    await p.evaluate(() => document.querySelector('[data-start=arena]').click()); await p.waitForTimeout(400);
    await p.selectOption('#ss-ar-kind', 'practice'); await p.waitForTimeout(300);
    const options = await p.evaluate(() => [...document.querySelectorAll('#ss-ar-map option')].map(o => o.value));
    if (!options.includes(map)) throw new Error('map not available: ' + map + ' (have ' + options.join(', ') + ')');
    await p.selectOption('#ss-ar-map', map);
    await p.evaluate(n => { const s = document.getElementById('ss-ar-bots'); if (![...s.options].some(o => o.value === String(n))) { const o = document.createElement('option'); o.textContent = String(n); s.append(o); } s.value = String(n); const f = document.getElementById('ss-pr-bots'); if (f) f.value = 'fight'; }, BOTS);
    const t0 = Date.now(); await p.evaluate(() => document.getElementById('ss-ar-solo').click());
    await p.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.arenaScene?.inArena(__infra.camera.position.z) && __infra.lab.world.operations.game.arena?.practice, null, { timeout: 600000 });
    const loadMs = Date.now() - t0;
    const act = a => p.evaluate(a => Promise.resolve(__infra.lab.lan.act({ type: 'arena', action: a })).then(r => r?.error ? 'ERR ' + r.error : 'ok').catch(e => 'ERR ' + e), a);
    await act({ type: 'practice', settings: { bots: 'fight', nades: true } }); await act({ type: 'practice-god', on: true });
    for (const k of ['smoke', 'molotov']) await act({ type: 'buy-nade', kind: k });
    await p.evaluate(() => { __infra.lab.campaignUI?.close?.(); __infra.lab.arenaUI?.buy?.(false); __infra.lab.enter(); });
    // the stations, from the map itself: T spawn, site A, site B, CT spawn (each turned through a full circle)
    const info = await p.evaluate(async () => {
      const M = await import('/arena-maps.js'), F = await import('/facility-layout.js'), I = __infra, L = I.lab, g = L.world.operations.game, def = M.ARENA_MAPS[g.arena.map], A = F.ARENA;
      const mid = pts => { const v = pts.filter(q => q && Number.isFinite(+q[0]) && Number.isFinite(+q[1])); return v.length ? [v.reduce((a, q) => a + +q[0], 0) / v.length, v.reduce((a, q) => a + +q[1], 0) / v.length] : null; };
      const siteC = s => !s ? null : Array.isArray(s) ? (typeof s[0] === 'number' && typeof s[1] === 'number' ? [s[0], s[1]] : mid(s.map(q => Array.isArray(q) ? q : null))) : Number.isFinite(s.x) ? [s.x, s.z] : null;   // (a site is [x, z, radius] — arena-maps.js);
      const sites = def?.sites || {}, keys = Object.keys(sites).sort();
      const raw = [['T spawn', mid(def?.t || [])], ...keys.slice(0, 2).map(k => ['site ' + k, siteC(sites[k])]), ['CT spawn', mid(def?.ct || [])]].filter(x => x[1]);
      const all = raw.map(x => x[1]), c = mid(all) || [0, 0];
      const st = raw.map(([name, [x, z]]) => ({ name, x: A.cx + x, z: A.cz + z, yaw0: Math.atan2(c[0] - x, c[1] - z) }));
      const gl = I.renderer.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info');
      return { view: [innerWidth, innerHeight, devicePixelRatio, I.renderer.domElement.width, I.renderer.domElement.height], stations: st, siteKeys: keys, siteSample: JSON.stringify(sites[keys[0]] ?? null).slice(0, 120), cs2: !!L.arenaScene?.boxes?.nadeMesh, gpu: e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER), ratio: I.renderer.getPixelRatio(), preset: I.gdPreset?.label || null };
    });
    if (info.stations.length < 2) throw new Error('no camera path for ' + map + ' (spawns/sites missing): ' + JSON.stringify(info).slice(0, 300));
    console.log(`\n${map}: loaded in ${(loadMs / 1000).toFixed(1)} s · CS2 map file ${info.cs2} · GPU ${info.gpu} · window ${info.view[0]}×${info.view[1]} @${info.view[2]} drawn ${info.view[3]}×${info.view[4]} · stations ${info.stations.map(s => s.name).join(' → ')} · site sample ${info.siteSample}`);
    if (+O.gpuload > 0) await p.evaluate(async n => { const T = await import('/three.module.js'), I = __infra, r = I.renderer, g = I.gfx;   // (gpuload=<n>: the weak-GPU pass — tests/browser/gd-soak-e2e.mjs)
      const mat = new T.ShaderMaterial({ uniforms: { uN: { value: n }, uZ: { value: 0 } }, vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'uniform float uN;uniform float uZ;void main(){vec2 p=gl_FragCoord.xy*.001;float a=0.;for(int i=0;i<4096;i++){if(float(i)>=uN)break;a+=sin(p.x*float(i)+a)*cos(p.y+a*1.3);}gl_FragColor=vec4(vec3(a*uZ),0.);}', blending: T.AdditiveBlending, depthTest: false, depthWrite: false, transparent: true });
      const q = new T.Mesh(new T.PlaneGeometry(2, 2), mat); q.frustumCulled = false; const sc = new T.Scene(); sc.add(q); const cam = new T.OrthographicCamera(); const f = g.render;
      g.render = function () { const o = f.apply(this, arguments); const ac = r.autoClear, rt = r.getRenderTarget(); r.autoClear = false; r.setRenderTarget(null); r.render(sc, cam); r.autoClear = ac; r.setRenderTarget(rt); return o; }; }, +O.gpuload);
    const cdp = await p.context().newCDPSession(p); if (THROTTLE > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: THROTTLE });
    const per = SECS / info.stations.length;
    // the meter + the camera path, in the page: the path is applied after the game's update, right before its render
    await p.evaluate(([stations, per, mult, tour]) => {
      const I = __infra, L = I.lab, r = I.renderer, cam = I.camera, B = globalThis.__B = { on: false, path: false, t0: 0, ms: [], upd: [], rend: [], calls: [], tris: [], ratio: [], prog: [], tex: [], why: [], station: -1, events: [], stations };
      const pathAt = (t) => { const n = stations.length, i = Math.floor(t / per) % n, f = (t % per) / per; return { i, yaw: stations[i].yaw0 + f * Math.PI * 2 }; };
      for (const s of stations) { L.look(s.x, s.z, s.x, 0, s.z + 50); s.y = cam.position.y; }   // (each station's eye: on its floor — lab.look)
      const before = L.beforeRender;
      L.beforeRender = function () { if (B.path && tour) { const n = stations.length, u = ((performance.now() - B.p0) / 1000 / per) % n, i = Math.floor(u), f = u - i, a = stations[i], b = stations[(i + 1) % n];   // (path=tour: flown from station to station, looking ahead with a slow glance to each side)
          if (i !== B.station) { B.station = i; B.events.push([Math.round(performance.now() - B.p0), i]); L.look(a.x, a.z, b.x, 0, b.z); }
          const x = a.x + (b.x - a.x) * f, y = a.y + (b.y - a.y) * f, z = a.z + (b.z - a.z) * f, yaw = Math.atan2(b.x - a.x, b.z - a.z) + .8 * Math.sin(u * per * 1.1); cam.position.set(x, y, z); cam.lookAt(x + Math.sin(yaw) * 50, y - 3, z + Math.cos(yaw) * 50); }
        else if (B.path) { const t = (performance.now() - B.p0) / 1000, { i, yaw } = pathAt(t), s = stations[i]; if (i !== B.station) { B.station = i; B.events.push([Math.round(performance.now() - B.p0), i]); L.look(s.x, s.z, s.x, 0, s.z + 50); } cam.position.set(s.x, s.y, s.z); cam.lookAt(s.x + Math.sin(yaw) * 50, s.y - 4, s.z + Math.cos(yaw) * 50); }   /* (you are moved to the station once — lab.look — then only the camera turns: lab.look every frame would ask for the pointer lock every frame) */ return before?.apply(this, arguments); };
      const upd = L.update; let tu = 0; L.update = function () { const t = performance.now(); try { return upd.apply(this, arguments); } finally { tu = performance.now() - t; } };
      const g = I.gfx, f = g.render; let last = 0;
      g.render = function () { const t = performance.now(); f.apply(this, arguments); for (let k = 1; k < mult; k++) f.apply(this, arguments);   /* (mult=<n>: the frame drawn n times — its cost × n) */ const te = performance.now(); if (!B.on) { last = 0; return; } const now = document.timeline.currentTime ?? t; if (last) { B.ms.push(now - last); B.upd.push(tu); B.rend.push(te - t); B.calls.push(r.info.render.calls); B.tris.push(r.info.render.triangles); B.ratio.push(r.getPixelRatio()); B.prog.push(r.info.programs.length); B.tex.push(r.info.memory.textures); { const n = B.ratio.length; if (n > 1 && B.ratio[n - 1] !== B.ratio[n - 2]) { const X = I.gdPerf?.scaleIn || {}, f = v => typeof v === 'number' ? +v.toFixed(2) : v; B.why.push({ t: Math.round(performance.now() - B.t0), from: f(B.ratio[n - 2]), to: f(B.ratio[n - 1]), median: f(X.median), mean: f(X.mean), late: X.late, lateOver: f(X.th?.late), slowOver: f(X.th?.slow), meanOver: f(X.th?.mean), interval: f(X.interval), gpu: f(X.gpu), budget: f(X.budget), cap: X.cap, cpu: f(X.cpu), cpuRaw: f(X.cpuRaw), hold: X.hold }); } } if (now - last > 33.4) performance.mark('gdH:' + (B.ms.length - 1)); } last = now; };
      B.start = () => { B.ms = []; B.upd = []; B.rend = []; B.calls = []; B.tris = []; B.ratio = []; B.prog = []; B.tex = []; B.why = []; B.on = true; B.t0 = performance.now(); };
    }, [info.stations, per, MULT, TOUR]);
    const throwAt = i => p.evaluate(async ([s, i]) => { const L = __infra.lab, cam = __infra.camera, out = [];
      const act = a => Promise.resolve(L.lan.act({ type: 'arena', action: a })).then(r => r?.error || 'ok').catch(e => String(e));
      for (const [kind, off, str] of [['smoke', .5, 'long'], ['smoke', 2.6, 'short'], ['molotov', 4.4, 'short']]) { const a = s.yaw0 + off; out.push(kind + ':' + await act({ type: 'throw', kind, x: s.x, y: cam.position.y, z: s.z, dx: Math.sin(a) * .9, dy: .25, dz: Math.cos(a) * .9, strength: str })); }
      return out.join(' '); }, [info.stations[i], i]);
    // warm-up at the first station (not measured), then the measured path
    await p.evaluate(() => { const B = __B; B.p0 = performance.now(); B.path = true; });
    console.log('  throws ' + await throwAt(0)); await p.waitForTimeout(WARM * 1000);
    if (O.eval) console.log('  eval ' + JSON.stringify(await p.evaluate(readFileSync(path.resolve(O.eval), 'utf8')).catch(e => 'ERR ' + e.message)));   // (eval=<file.js>: an expression evaluated in the page after the warm-up — a probe of your own)
    if (O.census === '1') console.log('  census ' + JSON.stringify(await census(p), null, 0));
    if (PROFILE || TRACE) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 }); await cdp.send('Profiler.start'); }
    const tr = TRACE ? await traceStart(b).catch(e => { console.log('  trace: not started (' + e.message.split('\n')[0] + ')'); return null; }) : null;
    await p.evaluate(() => { const B = __B; B.p0 = performance.now(); B.station = 0; B.events = [[0, 0]]; B.start();   /* (already at the first station since the warm-up: not moved there again — a lab.look in the first measured frame) */ });
    const shots = O.shots ? path.resolve(O.shots) : null; if (shots) mkdirSync(shots, { recursive: true });
    for (let i = 0; i < info.stations.length; i++) { const tStart = Date.now(); if (i) console.log('  throws ' + await throwAt(i)); if (shots) { await p.waitForTimeout(per * 250); await p.screenshot({ path: path.join(shots, `${map}-${i}.jpg`), type: 'jpeg', quality: 60 }); } await p.waitForTimeout(Math.max(0, per * 1000 - (Date.now() - tStart))); }
    let profile = null, rawProfile = null; if (PROFILE || TRACE) { const { profile: pr } = await cdp.send('Profiler.stop'); rawProfile = pr; if (PROFILE) profile = topFunctions(pr); }
    const B = await p.evaluate(() => { const B = __B; B.on = false; B.path = false; return { ms: B.ms, upd: B.upd, rend: B.rend, calls: B.calls, tris: B.tris, ratio: B.ratio, prog: B.prog, tex: B.tex, why: B.why, events: B.events, heapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 2 ** 20).toFixed(1) : null, extra: globalThis.__gdBenchExtra || null, nades: (__infra.lab.world.operations.game.combat?.nades || []).length }; });
    if (THROTTLE > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    const avg = a => a.length ? +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(2) : null, med = a => a.length ? +Float64Array.from(a).sort()[a.length >> 1].toFixed(2) : null;
    const stats = benchStats(B.ms); const traceEv = tr ? await traceStop(tr).catch(e => { console.log('  trace: not read (' + e.message.split('\n')[0] + ')'); return null; }) : null, causes = traceEv ? hitchCauses(traceEv, B.ms, { upd: B.upd, rend: B.rend, profile: rawProfile }) : null, changes = changeList(B);
    const r = { map, ok: true, cs2: info.cs2, gpu: info.gpu, loadMs, stations: info.stations.map(s => s.name), stats, pass: passes(stats), draws: { avg: Math.round(avg(B.calls) || 0), max: Math.max(0, ...B.calls) }, tris: { avg: Math.round(avg(B.tris) || 0) }, ratio: { start: info.ratio, min: B.ratio.length ? +Math.min(...B.ratio).toFixed(2) : null, avg: avg(B.ratio) }, mainMs: { update: med(B.upd), render: med(B.rend), updateAvg: avg(B.upd), renderAvg: avg(B.rend) }, hitches: hitchList(B), changes, scaleWhy: B.why, ...(causes ? { hitchCauses: causes } : {}), view: info.view, heapMB: B.heapMB, nadesLive: B.nades, errors: errs.slice(0, 5), ...(profile ? { profile } : {}) };
    console.log(`  ${map}: ${stats.avgFps} fps avg · 1% low ${stats.low1} · 0.1% low ${stats.low01} · p50 ${stats.p50} / p99 ${stats.p99} ms · >33 ms ${stats.over33} · draws ${r.draws.avg} · tris ${r.tris.avg} · scale ${r.ratio.min}–${info.ratio} · main thread update ${r.mainMs.update} / render ${r.mainMs.render} ms`);
    if (r.hitches.length) console.log(`    frames over 33 ms [t ms, frame ms, update, render, scale, station]: ${JSON.stringify(r.hitches.slice(0, 12))}`);
    if (B.extra) console.log('    extra ' + JSON.stringify(B.extra).slice(0, 6000));   // (globalThis.__gdBenchExtra: whatever a probe of yours left there)
    for (const w of B.why || []) console.log('    scale step ' + JSON.stringify(w));
    if (changes.length) console.log(`    changes [t ms, what, from, to]: ${JSON.stringify(changes.slice(0, 30))}`);
    if (causes) for (const c of causes.slice(0, 40)) console.log(`    long frame ${c.ms} ms at ${c.t} ms (update ${c.update} / render ${c.render}): ${c.slices.length ? c.slices.map(x => `${x.where} ${x.name} ${x.ms} ms`).join(' · ') : 'no slice of 8 ms or more in any traced thread'}${c.js?.length ? ' · JS: ' + c.js.map(x => `${x.fn} ${x.ms}`).join(', ') : ''}${c.chain ? ' · called from: ' + c.chain : ''}`);
    if (profile) for (const f of profile.slice(0, 25)) console.log(`    ${String(f.pct).padStart(5)} %  ${f.ms.toFixed(0).padStart(6)} ms  ${f.fn}  ${f.src}`);
    return r;
  } catch (e) { console.log(`  ${map}: ERROR ${e.message.split('\n')[0]}`); return { map, ok: false, error: e.message.split('\n')[0], stats: benchStats([]), errors: errs.slice(0, 5) }; }
  finally { if (!appPage) await p.close().catch(() => {}); }
}
// census=1: one frame's objects — per top-level group (all / visible / meshes / skinned / matrixAutoUpdate), the render calls
// of a frame (scene, camera, ms) and the updateMatrixWorld calls by group (where three.js's per-frame walk goes).
async function census(p) {
  return p.evaluate(() => new Promise(done => {
    const I = __infra, scene = I.scene, r = I.renderer, THREE_O = Object.getPrototypeOf(Object.getPrototypeOf(scene)), top = o => { let q = o, path = []; while (q && q.parent && q.parent !== scene) { path.unshift(q.name || q.type); q = q.parent; } return (q?.name || q?.type || '?') + (path.length > 1 ? '/' + path[0] : ''); };
    const groups = {}; scene.traverse(o => { const k = top(o), g = groups[k] ??= { all: 0, vis: 0, mesh: 0, skinned: 0, bones: 0, auto: 0, inst: 0 }; g.all++; if (o.isMesh) g.mesh++; if (o.isSkinnedMesh) g.skinned++; if (o.isBone) g.bones++; if (o.matrixAutoUpdate) g.auto++; if (o.isInstancedMesh) g.inst++; });
    scene.traverseVisible(o => { groups[top(o)].vis++; });
    const umw = {}, renders = []; let on = false; const P = THREE_O.updateMatrixWorld, R = r.render;
    THREE_O.updateMatrixWorld = function (f) { if (on) { const k = top(this); umw[k] = (umw[k] || 0) + 1; } return P.call(this, f); };
    r.render = function (sc, cam) { if (!on) return R.apply(this, arguments); const t = performance.now(); R.apply(this, arguments); let n = 0; sc.traverseVisible(() => n++); renders.push({ scene: sc.name || sc.type, kids: sc.children.length, visible: n, cam: cam?.type, ms: +(performance.now() - t).toFixed(2), calls: r.info.render.calls }); };
    requestAnimationFrame(() => { on = true; requestAnimationFrame(() => { on = false; THREE_O.updateMatrixWorld = P; r.render = R;
      const sorted = Object.entries(groups).sort((a, b) => b[1].all - a[1].all).slice(0, 25);
      done({ objects: Object.values(groups).reduce((a, g) => a + g.all, 0), groups: Object.fromEntries(sorted), umw: Object.fromEntries(Object.entries(umw).sort((a, b) => b[1] - a[1]).slice(0, 20)), renders }); }); });
  }));
}
// The frames over 33 ms: [ms since the measured path started, frame ms, update ms, render ms, render scale, station] — where a
// low 1 % comes from (a station change, a throw, a render-scale step or the scene itself). (b15 ITEM 20 review)
export function hitchList(B, over = 33.4) { const out = []; let t = 0, ev = 0, st = -1; const E = B.events || [];
  for (let i = 0; i < B.ms.length; i++) { t += B.ms[i]; while (ev < E.length && E[ev][0] <= t) st = E[ev++][1]; if (B.ms[i] > over) out.push([Math.round(t), +B.ms[i].toFixed(1), +(B.upd?.[i] ?? 0).toFixed(1), +(B.rend?.[i] ?? 0).toFixed(1), +(B.ratio?.[i] ?? 0).toFixed(2), st]); }
  return out.slice(0, 200); }
// Every change of the render scale, of the number of shader programs (a new one is a compile) and of the textures on the GPU
// during the measured part: [ms since the path started, 'scale' | 'programs' | 'textures', from, to].
export function changeList(B) { const out = []; let t = 0; const K = [['scale', B.ratio], ['programs', B.prog], ['textures', B.tex]];
  for (let i = 0; i < B.ms.length; i++) { t += B.ms[i]; if (i) for (const [k, a] of K) if (a && a[i] !== a[i - 1] && a[i] !== undefined && a[i - 1] !== undefined) out.push([Math.round(t), k, +(+a[i - 1]).toFixed(2), +(+a[i]).toFixed(2)]); }
  return out.slice(0, 400); }
// trace=1: a Chrome trace of the measured part, read back whole (every process: the page, the GPU process, the browser).
const TRACE_CATS = ['toplevel', 'v8', 'devtools.timeline', 'gpu', 'viz', 'blink.user_timing', 'disabled-by-default-v8.gc'];
async function traceStart(b) { const s = await b.newBrowserCDPSession(); await s.send('Tracing.start', { transferMode: 'ReturnAsStream', traceConfig: { recordMode: 'recordUntilFull', includedCategories: TRACE_CATS } }); return s; }
async function traceStop(s) { const done = new Promise(res => s.once('Tracing.tracingComplete', res)); await s.send('Tracing.end'); const { stream } = await done, chunks = [];
  for (;;) { const r = await s.send('IO.read', { handle: stream, size: 1 << 20 }); chunks.push(r.base64Encoded ? Buffer.from(r.data, 'base64') : Buffer.from(r.data)); if (r.eof) break; }
  await s.send('IO.close', { handle: stream }).catch(() => {}); const j = JSON.parse(Buffer.concat(chunks).toString('utf8')); return Array.isArray(j) ? j : j.traceEvents || []; }
// Where each long frame's time went (pure; tests/gd-benchmark.mjs): `events` a Chrome trace's events, `ms` the measured frames'
// intervals. The page marks every frame over 33 ms as it ends (performance.mark 'gdH:<frame index>'); the slices of `minMs` and
// more that overlap the frame's interval, in any process and thread, are its causes: { i, t (ms since the start), ms, slices:
// [{ where: 'process/thread', name, ms }] } — the longest first, one per thread and name, six at most. A frame with none had its
// time outside every traced thread (the display's own wait, another program).
export function hitchCauses(events, ms, { minMs = 8, upd = null, rend = null, profile = null } = {}) {
  const pn = new Map(), tn = new Map(), marks = [], slices = [];
  for (const e of events) { if (e.ph === 'M') { if (e.name === 'process_name') pn.set(e.pid, e.args?.name || ''); else if (e.name === 'thread_name') tn.set(e.pid + ':' + e.tid, e.args?.name || ''); }
    else if (typeof e.name === 'string' && e.name.startsWith('gdH:')) marks.push([+e.name.slice(4), e.ts]); else if (e.ph === 'X' && e.dur >= minMs * 1000) slices.push(e); }
  const tAt = []; let t = 0; for (let i = 0; i < ms.length; i++) { t += ms[i]; tAt.push(t); }
  // (profile: the page's CPU profile over the same time — its samples inside the frame's interval, by function: what the main thread ran)
  const P = profile && profile.samples ? (() => { const byId = new Map(profile.nodes.map(n => [n.id, n])), up = new Map(), at = new Float64Array(profile.samples.length); for (const n of profile.nodes) for (const c of n.children || []) up.set(c, n.id); let q = profile.startTime; for (let k = 0; k < at.length; k++) { q += profile.timeDeltas[k] || 0; at[k] = q; } return { byId, at, up }; })() : null;
  const nm = n => (n.callFrame.functionName || '(anon)') + ' ' + String(n.callFrame.url || '').replace(/^.*\//, '').replace(/\?.*$/, '') + ':' + (n.callFrame.lineNumber + 1);
  const chainOf = (a, b) => { if (!P) return ''; const m = new Map(); for (let k = 0; k < P.at.length; k++) { const q = P.at[k]; if (q < a || q > b) continue; const id = profile.samples[k]; m.set(id, (m.get(id) || 0) + (profile.timeDeltas[k] || 0)); } let best = 0, bv = 0; for (const [id, v] of m) { const n = P.byId.get(id); if (n && !/^\((idle|program|garbage collector)\)$/.test(n.callFrame.functionName) && v > bv) { bv = v; best = id; } } if (bv < 5000) return ''; const out = []; for (let id = best, d = 0; id && d < 14; id = P.up.get(id), d++) { const n = P.byId.get(id); if (!n || n.callFrame.functionName === '(root)') break; out.push(nm(n)); } return out.join(' < '); };
  const jsOf = (a, b) => { if (!P) return []; const m = new Map(); for (let k = 0; k < P.at.length; k++) { const q = P.at[k]; if (q < a || q > b) continue; const n = P.byId.get(profile.samples[k]); if (!n) continue; const c = n.callFrame, key = (c.functionName || '(anon)') + ' ' + String(c.url || '').replace(/^.*\//, '').replace(/\?.*$/, '') + ':' + (c.lineNumber + 1); m.set(key, (m.get(key) || 0) + (profile.timeDeltas[k] || 0) / 1000); }
    return [...m].sort((x, y) => y[1] - x[1]).slice(0, 8).map(([fn, v]) => ({ fn, ms: +v.toFixed(1) })).filter(x => x.ms >= 1); };
  const out = [], seenI = new Set();
  for (const [i, ts] of marks.sort((a, b) => a[0] - b[0])) { if (seenI.has(i) || !(ms[i] > 0)) continue; seenI.add(i); const a = ts - ms[i] * 1000 - 2000, seen = new Set(), list = [];
    for (const s of slices) { if (s.ts > ts || s.ts + s.dur < a) continue; const over = Math.min(ts, s.ts + s.dur) - Math.max(a, s.ts); if (over < minMs * 500) continue; const where = (pn.get(s.pid) || 'pid ' + s.pid) + '/' + (tn.get(s.pid + ':' + s.tid) || 'tid ' + s.tid), k = where + '|' + s.name; if (seen.has(k)) continue; seen.add(k); list.push({ where, name: s.name, ms: +(s.dur / 1000).toFixed(1) }); }
    list.sort((x, y) => y.ms - x.ms); out.push({ i, t: Math.round(tAt[i]), ms: +ms[i].toFixed(1), update: +(upd?.[i] ?? 0).toFixed(1), render: +(rend?.[i] ?? 0).toFixed(1), slices: list.slice(0, 6), js: jsOf(ts - ms[i] * 1000, ts), chain: chainOf(ts - ms[i] * 1000, ts) }); }
  return out; }
// A CPU profile's functions by self time (ms, % of the profile).
export function topFunctions(pr) {
  const self = new Map(), byId = new Map(pr.nodes.map(n => [n.id, n])), dt = pr.timeDeltas || [], total = dt.reduce((a, b) => a + b, 0) / 1000;
  for (let i = 0; i < pr.samples.length; i++) { const n = byId.get(pr.samples[i]); if (!n) continue; const c = n.callFrame, k = (c.functionName || '(anon)') + '|' + String(c.url || '').replace(/^.*\//, '').replace(/\?.*$/, '') + ':' + c.lineNumber + ':' + c.columnNumber; self.set(k, (self.get(k) || 0) + (dt[i] || 0) / 1000); }
  return [...self].sort((a, b) => b[1] - a[1]).slice(0, 60).map(([k, ms]) => { const [fn, src] = k.split('|'); return { fn, src, ms: +ms.toFixed(1), pct: +(100 * ms / Math.max(1, total)).toFixed(1) }; });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(e => { console.error(e); process.exit(2); });
