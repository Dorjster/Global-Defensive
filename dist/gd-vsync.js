// Global Defensive 1.9.2 ITEM 19 — VSync (Settings → Video → VSync, under Maximum FPS in game).
// Why Low stopped at exactly 60 fps on a Mac: frames come from requestAnimationFrame, and Chromium (Chrome and the Electron
// desktop app alike) ticks rAF once per display refresh — VSync — so "Unlimited" was one frame per refresh: 60 on a 60 Hz
// MacBook screen, whatever the GPU could do (measured: gd-plans/b15/fpscap/report.md). A page cannot turn that off; only
// two Chromium launch switches can: --disable-gpu-vsync (present without waiting for the refresh) and
// --disable-frame-rate-limit (begin frames, so rAF, as fast as they finish). So VSync is a desktop app setting:
//   · On (the default [GD]): one frame per refresh at most, as before. CS2's vsync default is not in the install
//     (video_defaults_*.txt carry no vsync; the setting is Panorama's "Wait for Vertical Sync"), and a fanless laptop drawing
//     120+ frames its 60 Hz screen can't show only gets hot — so GD keeps VSync on and the frame rate limit (fps_max, CS2's
//     default 120 [WEB DumpSource2 convars.txt: fps_max 120]) on Auto.
//   · Off: desktop/main.mjs appends the two switches at the next start (they can only be set before Chromium starts: the
//     setting is saved to <app data>/video.json and Settings offers a restart). The frame rate limit (fps_max) then caps the
//     frames (frame-gate.js free run); fps_max 0 is truly unlimited. Tearing is possible, as in CS2 with V-Sync off.
//   · In a browser the page can't change it: the option is shown disabled. (Chrome itself started with both switches runs
//     free too — frame-gate.js sees it.)
// Pure (no Electron, no DOM): desktop/main.mjs imports it like arena-logic.js; tests/gd-vsync.mjs runs it.
export const VSYNC_FILE = 'video.json';
export const VSYNC_OFF_SWITCHES = Object.freeze(['disable-gpu-vsync', 'disable-frame-rate-limit']);
export const VSYNC_DEFAULT = true;
// 1.9.8 — the Windows app starts with VSync OFF (the owner: on a Windows office laptop "low or uneven FPS" with VSync on; the Mac
// is fine and keeps it on). A laptop near 60 fps has frames just over the 16.7 ms refresh: with VSync on each such frame waits
// for the next refresh and shows as 33 ms (60 / 30 / 60 — the unevenness), with it off it shows as it is done. Windows' own
// compositor (DWM) still presents a windowed / borderless window once a refresh, so no tearing there. A choice the player saved
// (video.json, Settings → Video → VSync) is kept: this is only the default.
export const VSYNC_DEFAULT_WIN = true;   // (1.9.9: back On — the owner's Windows laptop stuttered worse with 1.9.8's Off: frames on GD's own clock beat against the compositor's refresh)
export const vsyncDefaultFor = platform => platform === 'win32' ? VSYNC_DEFAULT_WIN : VSYNC_DEFAULT;
// video.json's text → { vsync }: anything unreadable, missing or not exactly false is On (the safe default)
// 1.9.8 — the graphics backend (Windows only: Settings → Video → Graphics backend). ANGLE turns WebGL into the system's own
// API; on Windows its default is Direct3D 11 — 'd3d11', the default, adds no switch (a forced backend has no fallback on an old
// driver: tests/desktop-flags.mjs). 'gl' (the driver's OpenGL) or 'vulkan' are for a PC whose Direct3D 11 driver is slow or
// broken: --use-angle=<it> at the next start. Anything else reads as the default.
export const ANGLE_BACKENDS = Object.freeze(['d3d11', 'gl', 'vulkan']);
export const ANGLE_DEFAULT = 'd3d11';
const angleOf = o => ANGLE_BACKENDS.includes(o?.angle) ? o.angle : ANGLE_DEFAULT;
// 1.9.13 — the backend Auto picks on Windows (the owner's Latitude 5550, Intel graphics, 1.9.12's performance test: Direct3D 11
// 55–56 fps with a frame a refresh late several times a second even with an empty scene; OpenGL and Vulkan a steady 60 on every
// step). A backend the player chose in Settings (angleChosen, or any non-default backend saved before 1.9.13) is never changed.
// Otherwise, on Intel graphics, Auto tries AUTO_ANGLE_ORDER in turn: a backend that gave no WebGL on the GPU (the page reports
// software rendering, or the start never reported back) goes into autoTried and the next one is used; Direct3D 11 when none is left.
// Other GPUs keep Direct3D 11 (not measured).
export const AUTO_ANGLE_ORDER = Object.freeze(['gl', 'vulkan']);   // (OpenGL first: the owner's choice; Vulkan its fallback)
export const INTEL_VENDOR = 0x8086;
const triedOf = o => Array.isArray(o?.autoTried) ? o.autoTried.filter(b => AUTO_ANGLE_ORDER.includes(b)) : [];
export function parseVideo(text, platform) { const def = vsyncDefaultFor(platform); try { const o = JSON.parse(String(text)); const angle = angleOf(o); return { vsync: o && typeof o.vsync === 'boolean' ? o.vsync : def, angle, angleChosen: o?.angleChosen === true || (o?.angleChosen !== false && angle !== ANGLE_DEFAULT), autoTried: triedOf(o), autoPending: AUTO_ANGLE_ORDER.includes(o?.autoPending) ? o.autoPending : null }; } catch { return { vsync: def, angle: ANGLE_DEFAULT, angleChosen: false, autoTried: [], autoPending: null }; } }
// The backend Auto wants for this GPU ({ vendorId } of the active GPU, app.getGPUInfo('basic')): null — leave the saved one.
export function autoAngle(cfg, gpu, platform = 'win32') {
  if (platform !== 'win32' || !cfg || cfg.angleChosen) return null;
  if (gpu?.vendorId !== INTEL_VENDOR) return ANGLE_DEFAULT;
  return AUTO_ANGLE_ORDER.find(b => !cfg.autoTried.includes(b)) || ANGLE_DEFAULT;
}
// A WebGL renderer string that is not the GPU (Chromium's software fallback, Windows' basic display driver), or none at all.
export const softwareRenderer = r => !r || /SwiftShader|llvmpipe|Software|Basic Render/i.test(String(r));   // (platform: process.platform — 1.9.8: the default VSync is the system's, vsyncDefaultFor)
export function videoText(cfg) { const o = { vsync: !(cfg && cfg.vsync === false), angle: angleOf(cfg) }; if (cfg && typeof cfg.angleChosen === 'boolean') o.angleChosen = cfg.angleChosen; const t = triedOf(cfg); if (t.length) o.autoTried = t; if (AUTO_ANGLE_ORDER.includes(cfg?.autoPending)) o.autoPending = cfg.autoPending; return JSON.stringify(o) + '\n'; }
// the Chromium switches a saved setting asks for at start-up (none with VSync on and the default backend); the backend only
// on Windows (platform: process.platform — macOS keeps Metal)
export function switchesFor(cfg, platform = 'win32') { return [...(cfg && cfg.vsync === false ? VSYNC_OFF_SWITCHES : []), ...(platform === 'win32' && angleOf(cfg) !== ANGLE_DEFAULT ? ['use-angle=' + angleOf(cfg)] : [])]; }
// What Settings shows: { can: the page may change it (the desktop app), on: VSync as running now, saved: as it will start next,
// restart: a restart is needed for the saved value }. info: the desktop app's desktop:info (vsync, vsyncSaved), or null in a
// browser; free: frame-gate.js saw rAF run free (Chrome started with the switches).
export function vsyncState(info, free = false) {
  if (info && typeof info.vsync === 'boolean') { const saved = typeof info.vsyncSaved === 'boolean' ? info.vsyncSaved : info.vsync; return { can: true, on: info.vsync, saved, restart: saved !== info.vsync }; }
  return { can: false, on: !free, saved: !free, restart: false };
}
// Live state for Settings (app.js fills it): info — the desktop app's desktop:info (null in a browser); gate — app.js's frame gate
// (gate.free: rAF seen running free, i.e. VSync off however it was started).
export const VSYNC_LIVE = { info: null, gate: null, get free() { return !!(this.gate?.looksFree ?? this.gate?.free); } };   // (stage 3 gap: looksFree — also a free run seen by the start-up probe or a sustained tick rate above the display's refresh; shown only)
