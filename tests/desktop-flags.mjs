// The Electron desktop build's GPU and throttling flags (v53 stage 6, spec §5.3), read from desktop/main.mjs's source (no
// Electron needed): the high-performance GPU asked for; ANGLE left on its Windows default, Direct3D 11 (no --use-angle, or
// only d3d11); ignore-gpu-blocklist (the user asked for it: a blocklisted integrated GPU is not pushed to software);
// SwiftShader allowed as the last fallback; no background throttling (the window's backgroundThrottling false, the
// renderer-backgrounding / timer-throttling switches, Windows occlusion off), so a match never slows behind another window;
// every one of these set once at start-up for the whole app (not per mode: other modes unchanged); nothing that weakens
// the sandbox or turns the GPU off; and Global Defensive's shaders compiled behind its loading card by the page
// (graphics.js prewarm / compileFor / uploadTextures, app.js's freeze-time rehearsal), never mid-fight.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
let n = 0; const ok = (c, m) => { assert(c, m); n++; if (process.env.V) console.log('  ok ' + m); };
const main = readFileSync(new URL('../desktop/main.mjs', import.meta.url), 'utf8');
const switches = [...main.matchAll(/app\.commandLine\.appendSwitch\(\s*'([^']+)'(?:\s*,\s*'([^']*)')?\s*\)/g)].map(m => [m[1], m[2] ?? null]);
const has = (k, v) => switches.some(([a, b]) => a === k && (v === undefined || b === v));
ok(has('force_high_performance_gpu'), 'the high-performance GPU (force_high_performance_gpu: laptops with two GPUs use the discrete one)');
ok(has('ignore-gpu-blocklist'), 'ignore-gpu-blocklist: a blocklisted integrated GPU still runs WebGL on the GPU');
ok(has('enable-unsafe-swiftshader'), 'no usable driver: SwiftShader instead of no WebGL (the Very Low preset then)');
const angle = switches.filter(([k]) => k === 'use-angle');
ok(angle.every(([, v]) => v === 'd3d11'), 'ANGLE: Windows keeps Direct3D 11 (no other --use-angle backend forced)');
ok(!/use-gl['"]?\s*,\s*['"](swiftshader|egl|desktop)/.test(main), 'no --use-gl override');
ok(/backgroundThrottling:\s*false/.test(main), 'the window: backgroundThrottling false');
ok(has('disable-renderer-backgrounding') && has('disable-background-timer-throttling'), 'no renderer backgrounding, no background timer throttling');
ok(has('disable-features', 'CalculateNativeWinOcclusion'), 'Windows: a covered window keeps drawing (native occlusion off)');
ok(/ipcMain\.handle\('desktop:in-match'/.test(main) && /prevent-app-suspension/.test(main), 'in a match: the app may not be suspended (desktop:in-match → powerSaveBlocker)');
for (const bad of ['disable-gpu', 'disable-gpu-compositing', 'disable-software-rasterizer', 'in-process-gpu', 'no-sandbox', 'disable-web-security', 'ignore-certificate-errors', 'disable-frame-rate-limit', 'disable-gpu-vsync'])
  ok(!has(bad), `not used (unconditionally): --${bad}`);
// 1.9.2 ITEM 19: VSync off — the two switches only from the saved setting (dist/gd-vsync.js switchesFor: none with VSync on, the
// default), read from <app data>/video.json synchronously before Chromium starts, appended before the first window
{ const at = main.indexOf('for (const k of switchesFor(videoCfg, process.platform))'), first = main.indexOf('function createWindow');
  ok(at > 0 && at < first, 'VSync off: switchesFor(video.json) appended at start-up, before the first window');
  ok(/readFileSync\(path\.join\(app\.getPath\('userData'\), VSYNC_FILE\), 'utf8'\)/.test(main) && /catch \{ return parseVideo\('', process\.platform\); \}/.test(main), 'video.json read synchronously from the app data folder; unreadable → parseVideo default (the system\'s: Windows Off, the Mac On — 1.9.8)');
  ok(/ipcMain\.handle\('desktop:vsync'/.test(main) && /ipcMain\.handle\('desktop:relaunch'/.test(main) && /app\.relaunch\(\{ args: process\.argv\.slice\(1\) \}\)/.test(main), 'desktop:vsync saves, desktop:relaunch restarts with the same arguments');
  ok(/Leave the match and restart Global Defensive\?/.test(main), 'Restart in a match asks first (as Quit does)');
  ok(/vsync: vsyncLaunched, vsyncSaved, angle: angleLaunched, angleSaved \}/.test(main), 'desktop:info reports VSync as launched and as saved');
  const pre = readFileSync(new URL('../desktop/preload.cjs', import.meta.url), 'utf8');
  ok(/vsync: on => ipcRenderer\.invoke\('desktop:vsync', on === true \|\| on === false \? on : null\)/.test(pre) && /relaunch: \(\) => ipcRenderer\.invoke\('desktop:relaunch'\)/.test(pre), 'preload: vsync(on) (booleans only) and relaunch()'); }
// set once at start-up for the whole app: before the first window, never inside a handler (no per-mode behaviour)
const firstWindow = main.indexOf('function createWindow');
for (const [k] of switches) { const at = main.indexOf(`appendSwitch('${k}'`); ok(at > 0 && at < firstWindow && !/ipcMain|=>\s*\{[^}]*$/.test(main.slice(main.lastIndexOf('\n', at), at)), `--${k}: set once at start-up (every mode alike)`); }
ok(/v53 stage 6, spec §5\.3/.test(main), 'main.mjs documents the §5.3 flags');
// shaders behind the loading card (the page)
const gx = readFileSync(new URL('../dist/graphics.js', import.meta.url), 'utf8'), app = readFileSync(new URL('../dist/app.js', import.meta.url), 'utf8');
ok(/function prewarm\(/.test(gx) && /compileFor\(root\)/.test(gx) && /async uploadTextures\(/.test(gx), 'graphics.js: prewarm, compileFor and uploadTextures (programs and textures before play)');
ok(/function gdRehearse\(\)/.test(app) && /gdRehearseCheck\(\)/.test(app), 'app.js: the GD effect set compiled again at every freeze time (no compile mid-fight)');
// b6 FPS: the frame rate limit's Auto asks Electron for the screen's refresh — not a Chromium switch (none added above):
// desktop:info returns a numeric hz (displayFrequency of the window's screen), desktop:hz when the window moves to another
// screen or a screen changes; the preload's narrow bridge gives the page onHz (and nothing else new)
{ const info = main.slice(main.indexOf("ipcMain.handle('desktop:info'")), pre = readFileSync(new URL('../desktop/preload.cjs', import.meta.url), 'utf8');
  ok(/import \{[^}]*\bscreen\b[^}]*\} from 'electron'/.test(main) && /displayFrequency/.test(main) && /function displayHz\(\)[^\n]*Math\.round\(/.test(main), 'desktop:info: hz from Electron screen.displayFrequency (rounded, 0 when unknown)');
  ok(/^ipcMain\.handle\('desktop:info'[^\n]*\bhz\b[^\n]*\}; \}\);/.test(info) && /return \{[^}]*\bhz[ ,]/.test(info.split('\n')[0]), 'desktop:info returns the hz field');
  ok(/win\.on\('moved', sendHz\)/.test(main) && /webContents\.send\('desktop:hz', hz\)/.test(main) && /screen\.on\('display-metrics-changed'/.test(main), 'desktop:hz sent when the window moves screen or the refresh changes');
  ok(/onHz: cb =>[^\n]*ipcRenderer\.on\('desktop:hz'/.test(pre) && /removeListener\('desktop:hz'/.test(pre), 'preload: onHz(cb) for desktop:hz (with an unsubscribe)');
  ok(!switches.some(([k]) => /vsync|frame-rate|fps/i.test(k)), 'no literal vsync / frame-rate switch: only VSync off (switchesFor) adds them'); }
ok(/appendSwitch\('disable-backgrounding-occluded-windows'\)/.test(main), '1.9.8: a covered window is never backgrounded');
ok(/desynchronized:true/.test(app) && /globalThis\.infraDesktop&&\/Windows\/\.test\(navigator\.userAgent\)\?\{desynchronized:true\}:\{\}/.test(app), '1.9.8: the low-latency canvas in the Windows desktop app only');
console.log(`PASS: desktop-flags · ${n} checks (high-performance GPU, ANGLE D3D11 kept, ignore-gpu-blocklist, SwiftShader fallback, no background throttling, start-up only, warm-up)`);
