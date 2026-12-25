// 1.9.2 ITEM 19 — the 60 fps cap found and fixed: VSync (Settings → Video), fps_max, the perf overlay's VSync / display / GPU tail.
// Root cause (measured, gd-plans/b15/fpscap/report.md): rAF ticks once per display refresh in Chrome and the Electron app alike, so
// "Unlimited" was one frame per refresh — exactly 60 on a 60 Hz Mac. Only Chromium's --disable-gpu-vsync / --disable-frame-rate-limit
// lift that, so the desktop app's VSync Off saves video.json and adds them at the next start (desktop/main.mjs); frame-gate.js caps
// free-running frames with fps_max (tests/frame-gate.mjs "VSync off"). Here: gd-vsync.js (the setting, the switches), Settings'
// VSync select (desktop app: On / Off + Restart to apply; a browser: disabled), the wiring in app.js / main.mjs, and the defaults:
// VSync On, fps_max Auto (120 on a 60 Hz laptop = CS2's fps_max 120 [WEB DumpSource2 convars.txt]).
//   node tests/gd-vsync.mjs
import { readFileSync } from 'node:fs';
import { parseVideo, videoText, switchesFor, vsyncState, VSYNC_OFF_SWITCHES, VSYNC_FILE, VSYNC_LIVE, autoAngle, softwareRenderer, AUTO_ANGLE_ORDER, INTEL_VENDOR } from '../dist/gd-vsync.js';
let n = 0, bad = 0; const check = (name, ok, d = '') => { n++; if (!ok) bad++; if (!ok || process.env.V) console.log((ok ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + d : '')); };
const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

// the saved setting
check('video.json: missing / unreadable / garbage / {} → VSync On (the safe default)', ['', 'nope', '{}', 'null', '{"vsync":"false"}', '{"vsync":0}'].every(t => parseVideo(t).vsync === true));
check('1.9.9: every app starts with VSync On (no video.json, or none saved) — Windows too again', parseVideo('', 'win32').vsync === true && parseVideo('{}', 'win32').vsync === true && parseVideo('nope', 'win32').vsync === true && parseVideo('', 'darwin').vsync === true && parseVideo('', 'linux').vsync === true);
check('a VSync the player saved is kept on Windows (Off stays Off)', parseVideo('{"vsync":false}', 'win32').vsync === false && parseVideo(videoText({ vsync: false, angle: 'gl' }), 'win32').vsync === false);
check('1.9.9: no VSync switches by default on Windows or the Mac', JSON.stringify(switchesFor(parseVideo('', 'win32'), 'win32')) === '[]' && JSON.stringify(switchesFor(parseVideo('', 'darwin'), 'darwin')) === '[]');
check('main.mjs reads video.json with the platform', /parseVideo\(readFileSync\([^;]*process\.platform\)/.test(readFileSync(new URL('../desktop/main.mjs', import.meta.url), 'utf8')));
check('video.json {"vsync":false} → Off; {"vsync":true} → On', parseVideo('{"vsync":false}').vsync === false && parseVideo('{"vsync":true}').vsync === true);
check('videoText round-trips (On / Off), one JSON line', parseVideo(videoText({ vsync: false })).vsync === false && parseVideo(videoText({ vsync: true })).vsync === true && videoText({ vsync: false }) === '{"vsync":false,"angle":"d3d11"}\n');
// 1.9.8: the graphics backend (Windows): d3d11 the default and no switch; gl / vulkan → --use-angle=…, only on Windows; VSync's write keeps it
check('backend: default Direct3D 11 adds no switch; gl / vulkan add use-angle on Windows only; junk reads as the default', JSON.stringify(switchesFor(parseVideo('{"angle":"d3d11"}'))) === '[]' && JSON.stringify(switchesFor(parseVideo('{"angle":"gl"}'))) === '["use-angle=gl"]' && JSON.stringify(switchesFor(parseVideo('{"vsync":false,"angle":"vulkan"}'))) === '["disable-gpu-vsync","disable-frame-rate-limit","use-angle=vulkan"]' && JSON.stringify(switchesFor(parseVideo('{"angle":"gl"}'), 'darwin')) === '[]' && parseVideo('{"angle":"metal"}').angle === 'd3d11' && parseVideo('').angle === 'd3d11');
check('backend and VSync saved together (one never loses the other)', parseVideo(videoText({ vsync: false, angle: 'gl' })).angle === 'gl' && parseVideo(videoText({ vsync: false, angle: 'gl' })).vsync === false);
check('VSync Off → --disable-gpu-vsync and --disable-frame-rate-limit; On → no switch', JSON.stringify(switchesFor({ vsync: false })) === JSON.stringify(['disable-gpu-vsync', 'disable-frame-rate-limit']) && switchesFor({ vsync: true }).length === 0 && switchesFor(null).length === 0 && Object.isFrozen(VSYNC_OFF_SWITCHES));
check('the file is video.json in the app data folder', VSYNC_FILE === 'video.json');
// what Settings shows
{ const b = vsyncState(null), bf = vsyncState(null, true), d = vsyncState({ vsync: true }), dOff = vsyncState({ vsync: true, vsyncSaved: false }), dRun = vsyncState({ vsync: false, vsyncSaved: false });
  check('browser: cannot change it, On (Off only when Chrome was started with the switches: free run seen)', !b.can && b.on && !b.restart && !bf.can && !bf.on);
  check('desktop app: can change it; a saved Off while running On asks for a restart; launched Off is Off', d.can && d.on && !d.restart && dOff.restart && !dOff.saved && dRun.on === false && !dRun.restart); }
// Settings → Video: the VSync select beside Maximum FPS in game
{ const store = {}; globalThis.localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); } };
  const ev = new EventTarget(); globalThis.addEventListener = ev.addEventListener.bind(ev); globalThis.dispatchEvent = ev.dispatchEvent.bind(ev);
  const { vsyncHTML, fpsOptionsHTML } = await import('../dist/gd-menu.js'), { loadPreferences } = await import('../dist/player-preferences.js');
  const sel = h => [...h.matchAll(/<option value="(on|off)"( selected)?>/g)].map(m => m[1] + (m[2] ? '*' : '')).join();
  VSYNC_LIVE.info = null; VSYNC_LIVE.gate = null; let h = vsyncHTML();
  check('browser: VSync select disabled, On selected, "Off (desktop app)", no restart button', /data-set="vsync" disabled/.test(h) && sel(h) === 'on*,off' && /Off \(desktop app\)/.test(h) && !/data-vsync-restart/.test(h), h.slice(0, 200));
  check('browser: Unlimited is "Unlimited (display refresh)" with VSync on', /Unlimited \(display refresh\)/.test(fpsOptionsHTML(loadPreferences())));
  VSYNC_LIVE.gate = { free: true }; h = vsyncHTML();
  check('Chrome started with the switches (free run seen): Off shown (still disabled); Unlimited is plain "Unlimited"', sel(h) === 'on,off*' && /disabled/.test(h) && />Unlimited</.test(fpsOptionsHTML(loadPreferences())));
  VSYNC_LIVE.gate = null; VSYNC_LIVE.info = { vsync: true, vsyncSaved: true }; h = vsyncHTML();
  check('desktop app, On: enabled, On selected, no restart', !/disabled/.test(h) && sel(h) === 'on*,off' && !/data-vsync-restart/.test(h));
  VSYNC_LIVE.info = { vsync: true, vsyncSaved: false }; h = vsyncHTML();
  check('desktop app, Off saved: Off selected and "Restart to apply VSync Off"', sel(h) === 'on,off*' && /data-vsync-restart>Restart to apply VSync Off</.test(h));
  VSYNC_LIVE.info = null; }
// the wiring
{ const app = src('dist/app.js'), menu = src('dist/gd-menu.js'), main = src('desktop/main.mjs');
  check('app.js: the desktop app launched with VSync off → frame gate free run; the display refresh from Electron / displayHz', /if\(i&&i\.vsync===false\)frameGate\.setFree\(true\);frameGate\.display\(\+i\?\.hz\|\|displayHz\(\)\|\|0\)/.test(app) && /gdGate\?\.display\(displayHz\(\)\|\|\+p\.fpsHz\|\|0\)/.test(app) && /^var gdGate=null;/m.test(app) && app.indexOf('gdGate=frameGate') > app.indexOf('const frameGate=createFrameGate()'));
  check('app.js: Auto quality\'s target not held under the display with VSync off (Auto for hot laptops keeps working)', /effectiveTarget\(autoTargetOf\(preferences\),\+preferences\.fpsCap,gdGate\?\.free\?0:displayHz\(\)/.test(app));
  check('app.js: GPU tail probe — only with the overlay on in a GD match, no fresh timer result, one frame in 60; its waits not counted as CPU',
    /function gpuTailDue\(\)\{if\(!gdFrame\|\|!perfOverlay\?\.on\|\|\(gpuN>=20&&performance\.now\(\)-gpuFresh<2000\)\|\|frame-gpuTailFrame<60\)return false;/.test(app) && /const c=performance\.now\(\)-frameStart-tailPre-tailMs;/.test(app));
  check('app.js: a tick the cap skips in free run sleeps until the frame is due and the timer draws it; a drawn frame sleeps straight away for the next (review fix: frame-gate.js ahead) (a no-damage rAF tick waits for the display: 44–50 fps at fps_max 120 measured before)', /function rafSleep\(id,ms\)\{if\(!frameGate\.free\|\|!\(ms>\.5\)\)return;cancelAnimationFrame\(id\);setTimeout\(rafWake,ms\);\}/.test(app) && /function rafWake\(\)\{animate\(performance\.now\(\)\);\}/.test(app) && /if\(!frameGate\.due\(now,cap\)\)return rafSleep\(rafId,frameGate\.wait\(now,cap\)\);rafSleep\(rafId,frameGate\.ahead\(now,cap,cpuSmoothed\)\);\/\*[^*]*\*\/\}else if\(cap&&now-lastDrawn<1000\/cap-2\)return rafSleep\(rafId,/.test(app));
  check('app.js: the overlay gets the GPU tail and VSync / display', /gpuTail:\(\)=>globalThis\.__infra\.gpuTailMs,vsync:\(\)=>\(\{free:frameGate\.looksFree,hz:displayHz\(\)/.test(app));
  check('gd-menu.js: the VSync select beside Maximum FPS in game; a change saves through desktop:vsync; Restart relaunches', /Maximum FPS in game<select data-set="fpsCap">\$\{fpsOptionsHTML\(p\)\}<\/select><\/label>\s*\$\{vsyncHTML\(\)\}/.test(menu) && /if \(k === 'vsync'\) \{ const D = globalThis\.infraDesktop; if \(D\?\.vsync\) D\.vsync\(e\.target\.value === 'on'\)/.test(menu) && /\[data-vsync-restart\]'\)\) globalThis\.infraDesktop\?\.relaunch\?\.\(\)/.test(menu));
  check('main.mjs: VSync from video.json, the switches before the first window (tests/desktop-flags.mjs checks the order too)', main.indexOf('switchesFor(videoCfg, process.platform)') > 0 && main.indexOf('switchesFor(videoCfg, process.platform)') < main.indexOf('function createWindow') && /videoText\(\{ vsync: vsyncSaved, angle: angleSaved, \.\.\.autoCfg \}\)/.test(main) && /ipcMain\.handle\('desktop:angle'/.test(main)); }
// the defaults stay safe for laptops
{ const P = await import('../dist/player-preferences.js');
  check('fps_max default: Auto → 120 on a 60 Hz (or unknown) display = CS2\'s fps_max 120 [WEB convars.txt]; VSync default On', P.FPS_DEFAULT === 120 && P.fpsDefaultFor(60) === 120 && P.fpsDefaultFor(0) === 120 && P.defaultPreferences.fpsCapAuto === true && parseVideo('').vsync === true); }
// cl_showfps (CS2's fps meter, default 0) → GD's performance overlay
{ const P = await import('../dist/player-preferences.js'), { runCommand, COMMANDS } = await import('../dist/gd-console.js').catch(() => ({}));
  const a = P.showFpsCommand([]), on = P.showFpsCommand(['1']), saved1 = P.loadPreferences().gdPerf, two = P.showFpsCommand(['2']), off = P.showFpsCommand(['0']), e = P.showFpsCommand(['x']);
  check('cl_showfps: prints CS2\'s way (def. 0); 1 / 2 → overlay on (saved), 0 → off; junk → an error', a.lines[0] === '"cl_showfps" = "0" ( def. "0" )' && on.lines[0] === 'cl_showfps 1' && saved1 === true && two.lines[0] === 'cl_showfps 1' && off.lines[0] === 'cl_showfps 0' && P.loadPreferences().gdPerf === false && e.error, [a.lines[0], on.lines[0], off.lines[0]].join(' | '));
  check('cl_showfps is a console command anywhere (not practice-only)', Array.isArray(COMMANDS) && COMMANDS.includes('cl_showfps') && /case 'cl_showfps': return showFpsCommand\(args\);/.test(src('dist/gd-console.js'))); }
// stage 3 gap: the overlay / Settings see VSync off in Chrome started by hand with the switches at fps_max 0 (frames 5–9 ms, no gap under 2 ms)
{ const FG = await import('../dist/frame-gate.js');
  const feed = (g, gap, k) => { let t = 1000; for (let i = 0; i < k; i++) { t += gap; g.due(t, 0); } return g; };
  const g1 = FG.createFrameGate(); g1.display(60); feed(g1, 8.4, 40);
  check('free-running 119 fps on a known 60 Hz display → looksFree (shown "VSync off"); the schedule\'s free is untouched', g1.looksFree === true && g1.free === false);
  const g2 = FG.createFrameGate(); g2.display(60); feed(g2, 16.7, 40); const g3 = FG.createFrameGate(); g3.display(120); feed(g3, 8.33, 40);
  check('vsync-locked ticks (60 Hz at 60, 120 Hz at 120) → not looksFree', !g2.looksFree && !g3.looksFree);
  const g4 = FG.createFrameGate(); g4.display(0); feed(g4, 8.33, 40);
  check('display refresh unknown (a 120 Hz screen not yet probed) → not looksFree from the tick rate', !g4.looksFree);
  const g5 = FG.createFrameGate(); g5.display(60); feed(g5, 8.4, 20); feed(g5, 16.7, 32);
  check('a short fast burst does not stick: 32 vsync ticks after → not looksFree', !g5.looksFree);
  const ticks = []; FG.probeRefresh(() => {}, 64, f => ticks.push(f)); let t = 0; while (ticks.length) { t += .3; ticks.shift()(t); }
  const g6 = FG.createFrameGate(); check('the start-up probe saw free run (bare rAF 0.3 ms) → every gate looksFree, VSYNC_LIVE.free', FG.PROBE.free === true && g6.looksFree === true && (VSYNC_LIVE.gate = g6, VSYNC_LIVE.free === true));
  FG.PROBE.free = false; VSYNC_LIVE.gate = null;
  check('app.js: the overlay\'s VSync line reads frameGate.looksFree', /vsync:\(\)=>\(\{free:frameGate\.looksFree,/.test(src('dist/app.js'))); }
// 1.9.13 — Auto backend on Windows: Vulkan, then OpenGL on Intel graphics (Direct3D 11 missed refreshes on the owner's Latitude);
// a backend the player chose is never changed; other GPUs and macOS untouched; failures move to the next one.
{ const intel = { vendorId: INTEL_VENDOR }, nv = { vendorId: 0x10de }, fresh = parseVideo('', 'win32');
  check('Auto: a fresh Windows install on Intel graphics → OpenGL; then Vulkan once OpenGL failed; Direct3D 11 once both did', autoAngle(fresh, intel) === 'gl' && autoAngle({ ...fresh, autoTried: ['gl'] }, intel) === 'vulkan' && autoAngle({ ...fresh, autoTried: ['gl', 'vulkan'] }, intel) === 'd3d11' && AUTO_ANGLE_ORDER.join() === 'gl,vulkan');
  check('Auto: other graphics (NVIDIA, unknown) keep Direct3D 11; macOS never picks one', autoAngle(fresh, nv) === 'd3d11' && autoAngle(fresh, null) === 'd3d11' && autoAngle(fresh, intel, 'darwin') === null);
  check('the player\'s choice stands: chosen in Settings, or a non-default backend saved before 1.9.13 (1.9.8–1.9.12 had no Auto)', autoAngle(parseVideo('{"vsync":true,"angle":"d3d11","angleChosen":true}', 'win32'), intel) === null && autoAngle(parseVideo('{"vsync":true,"angle":"gl"}', 'win32'), intel) === null && parseVideo('{"angle":"vulkan"}', 'win32').angleChosen === true);
  check('a pre-1.9.13 file with the default backend (VSync saved only) is still Auto', parseVideo('{"vsync":false,"angle":"d3d11"}', 'win32').angleChosen === false && autoAngle(parseVideo('{"vsync":false,"angle":"d3d11"}', 'win32'), intel) === 'gl');
  { const t = videoText({ vsync: true, angle: 'gl', angleChosen: false, autoTried: ['vulkan', 'junk'], autoPending: 'gl' }), c = parseVideo(t, 'win32');
    check('Auto\'s state round-trips through video.json (not chosen, tried, pending); junk dropped', c.angle === 'gl' && c.angleChosen === false && c.autoTried.join() === 'vulkan' && c.autoPending === 'gl' && switchesFor(c, 'win32').join() === 'use-angle=gl', t); }
  check('software or no renderer is a failed backend; the GPU\'s own is not', softwareRenderer('') && softwareRenderer('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)') && softwareRenderer('ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11)') && !softwareRenderer('ANGLE (Intel, Vulkan 1.4.356 (Intel(R) Graphics (0x00007D45)), Intel Corporation)') && !softwareRenderer('ANGLE (Intel, Intel(R) Graphics, OpenGL 4.5.0)'));
  const main = src('desktop/main.mjs'), pre = src('desktop/preload.cjs'), app = src('dist/app.js');
  check('main.mjs: Auto runs before the room and the window, restarts at most once (AUTO_ARG), never over a choice', main.indexOf('await autoBackend();') > 0 && main.indexOf('await autoBackend();') < main.indexOf('await openRoom(); listen();') && /if \(!want \|\| want === angleLaunched \|\| again\) return;/.test(main) && /if \(process\.platform !== 'win32' \|\| autoCfg\.angleChosen\) return;/.test(main));
  check('main.mjs: Settings\' backend is the player\'s choice from then on; VSync\'s save keeps Auto\'s state', /angleSaved = parseVideo\(JSON\.stringify\(\{ angle: b \}\)\)\.angle; autoCfg\.angleChosen = true;/.test(main) && /vsyncSaved = on; await saveVideo\(\);/.test(main) && /videoText\(\{ vsync: vsyncSaved, angle: angleSaved, \.\.\.autoCfg \}\)/.test(main));
  check('the page reports its WebGL renderer (none when WebGL failed); main moves on from a software one', /renderer: r => ipcRenderer\.invoke\('desktop:renderer'/.test(pre) && /infraDesktop\?\.renderer\?\.\(gpuName==='unknown'\?'':gpuName\)/.test(app) && /\}catch\(e\)\{globalThis\.infraDesktop\?\.renderer\?\.\(''\);/.test(app) && /ipcMain\.handle\('desktop:renderer'/.test(main) && /if \(!softwareRenderer\(r\)\) \{ autoCfg\.autoPending = null;/.test(main)); }
// CS2's convar defaults, from the build's dump when it is at hand (scratch, not in the repo)
{ const dump = process.env.GD_CS2_CONVARS; if (dump) { const t = readFileSync(dump, 'utf8'); check('CS2 dump: fps_max 120, fps_max_ui 0, cl_showfps 0', /^fps_max 120 /m.test(t) && /^fps_max_ui 0 /m.test(t) && /^cl_showfps 0 /m.test(t)); } }
console.log(`${bad ? 'FAIL' : 'PASS'}: gd-vsync · ${n - bad}/${n} (VSync setting + switches, Settings select, app / main wiring, safe defaults)`); process.exit(bad ? 1 : 0);
