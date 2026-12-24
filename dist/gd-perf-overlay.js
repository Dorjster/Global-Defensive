import { mouseMeter } from './gd-mouse.js'; import { gdLatency } from './gd-latency.js'; import { gdSens } from './gd-display.js';   // (1.9.8: the mouse line — m_rawinput-style)
// Global Defensive performance overlay: off by default; F9 in a match, or Settings → Global Defensive → "Performance
// overlay". Rolling frame time p50 / p95 / p99 over the last 240 drawn frames (≈ 4 s at 60 fps), long frames (> 33 ms:
// a missed 60 Hz refresh twice over; > 50 ms: a visible hitch) in that window and since the match started, FPS, draw calls
// and triangles of the whole frame (every pass: sun shadows, scene, smoke, glow — app.js resets renderer.info once per frame
// in GD), the render resolution and pixel ratio against the page's devicePixelRatio, the GPU / backend string (ANGLE →
// Metal on a Mac, ANGLE → Direct3D 11 on Windows), whether WebGL is hardware-accelerated (a software renderer —
// SwiftShader, Microsoft Basic Render — is named; the desktop app adds Chromium's own feature status, the
// chrome://gpu "Graphics Feature Status": app.getGPUFeatureStatus), the GPU time of a frame when the browser reports it, the
// JS heap, and the network (multiplayer.js gdNetStats: RTT, jitter, snapshot age, interpolation delay, corrections, the
// host's tick time, requests in flight, the last frame's size) and a map / asset download in progress.
// Cheap: frame() only writes two numbers into ring buffers (no allocation); the text is rebuilt at most 4 times a second,
// line by line, and a line's DOM text is only touched when it changed.
// v53 stage 6: the GD preset in use (preset(): e.g. 'Low · Auto · integrated'), the textures' video memory (textureBytes: every
// texture the scene's materials hold, walked a slice a frame (a pass every 2 s) while the overlay is on — an estimate: width × height × bytes a
// texel, + ⅓ for mip-maps; render targets not included) and, when a test emulates a slower computer (globalThis.__gdEmulation,
// e.g. 'CPU ×4 (emulated)', 'SwiftShader (emulated software GPU)'), that label in capitals before the GPU line — never a
// Windows measurement.
// 1.9.2 ITEM 19: line 1 also says fps_max, VSync on / off and the display's refresh, and "limit: display N Hz (VSync)" when the screen is
// the cap; line 3 the GPU time or, without timer queries (Apple's Metal), the "GPU tail" (app.js gpuTailDue); cl_showfps 1 turns it on.
import { loadProgress } from './load-progress.js';

// Fixed-size ring of numbers with percentiles: no allocation after creation (the sort works on a preallocated copy, the
// unused tail filled with +Infinity so a typed-array sort leaves it at the end).
export function createRing(size = 240) {
  const a = new Float32Array(size), s = new Float32Array(size); let at = 0, count = 0, sorted = false;
  return {
    push(v) { a[at] = v; at = (at + 1) % size; if (count < size) count++; sorted = false; },
    get count() { return count; },
    get size() { return size; },
    clear() { at = count = 0; sorted = false; },
    // the k-quantile (0..1) of what the ring holds, as the stress test computes it (index floor(count·k), clamped)
    quantile(k) { if (!count) return 0; if (!sorted) { s.set(a); if (count < size) s.fill(Infinity, count); s.sort(); sorted = true; } return s[Math.min(count - 1, Math.floor(count * k))]; },
    over(limit) { let n = 0; for (let i = 0; i < count; i++) if (a[i] > limit) n++; return n; },
    mean() { if (!count) return 0; let t = 0; for (let i = 0; i < count; i++) t += a[i]; return t / count; },
    last() { return count ? a[(at - 1 + size) % size] : 0; },
  };
}
const SOFTWARE = /swiftshader|llvmpipe|basic render|software|microsoft basic/i;
const BPT = { 1023: 4, 1022: 3, 1028: 1, 1030: 2, 1024: 1, 1025: 2 };   // (three.js formats: RGBA, RGB, Red, RG, Alpha, Luminance → bytes a texel at 8 bits)
// Bytes of the textures the scene's materials use (each picture counted once — clones share their source). The walk is
// spread over frames (createTexCounter: `budget` scene objects a step, an explicit reused stack, a fixed list of texture
// slots — no array or closure per material), so the overlay never adds a spike to the frame times it shows; textureBytes()
// is the same walk run to its end at once (tests).
const TEX_KEYS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'lightMap', 'alphaMap', 'bumpMap', 'displacementMap',
  'envMap', 'specularMap', 'clearcoatMap', 'clearcoatNormalMap', 'clearcoatRoughnessMap', 'sheenColorMap', 'sheenRoughnessMap', 'transmissionMap',
  'thicknessMap', 'iridescenceMap', 'iridescenceThicknessMap', 'anisotropyMap', 'specularIntensityMap', 'specularColorMap', 'matcap', 'gradientMap'];
export function texBytesOf(t) {
  const im = t.image, w = im?.width || 0, h = im?.height || 0, d = t.isData3DTexture || t.isDataArrayTexture ? im?.depth || 1 : 1;
  return w * h * d * (BPT[t.format] || 4) * (t.type === 1016 ? 2 : t.type === 1015 ? 4 : 1) * (t.generateMipmaps !== false && t.minFilter !== 1006 && t.minFilter !== 1003 ? 4 / 3 : 1);
}
export function createTexCounter() {
  const seen = new Set(), mats = new Set(), stack = []; let sp = 0, acc = 0, busy = false;
  const add = t => { if (!t || !t.isTexture || t.isRenderTargetTexture) return; const src = t.source || t.image || t; if (seen.has(src)) return; seen.add(src); acc += texBytesOf(t); };
  const mat = m => { if (!m || mats.has(m)) return; mats.add(m); for (let i = 0; i < TEX_KEYS.length; i++) { const v = m[TEX_KEYS[i]]; if (v) add(v); } const u = m.uniforms; if (u) for (const k in u) { const e = u[k]; if (e) add(e.value); } };
  return {
    // walk up to `budget` objects; the bytes when a whole pass ends, else -1 (a new pass starts on the next call)
    step(scene, budget = 250) {
      if (!scene) return -1;
      if (!busy) { busy = true; acc = 0; seen.clear(); mats.clear(); sp = 0; stack[sp++] = scene; }
      for (let n = 0; n < budget && sp > 0; n++) {
        const o = stack[--sp]; stack[sp] = null; const ms = o.material;
        if (ms) { if (Array.isArray(ms)) for (let i = 0; i < ms.length; i++) mat(ms[i]); else mat(ms); }
        const ch = o.children; if (ch) for (let i = 0; i < ch.length; i++) stack[sp++] = ch[i];
      }
      if (sp > 0) return -1;
      busy = false; seen.clear(); mats.clear(); return acc;
    },
    get busy() { return busy; },
  };
}
export function textureBytes(scene) { return scene ? createTexCounter().step(scene, Infinity) : 0; }
const f1 = v => (Math.round(v * 10) / 10).toFixed(1);
// What holds the frame rate back (package W: the overlay line 1 says it, so a player on a Windows laptop knows which setting
// helps): '' when frames come at the slot aimed at (mean within 8 %; `slot`: createPerfOverlay's slot() — the cap's interval,
// or the refresh when slower: 8.3 ms on a 120 Hz screen under the 120 cap, where 60 fps is a limit, not on time); 'GPU' when the GPU's time (if the browser reports it)
// fills its share, or the main thread has time to spare (the wait is the GPU: lower Resolution scale / the preset);
// 'CPU' when the main thread's own work (script + the draw submit) fills > 85 % of the slot (a smaller picture won't help:
// plug in, Windows power mode "Best performance", close other apps, fewer bots).
// 1.9.2 ITEM 19 (o: { refresh, cap, tail }): 'display N Hz (VSync)' when frames come on time at the display's refresh with VSync on
// (mean within 6 % of the refresh) while the limit (cap ms; 0 none) asks for more — the cap is the screen, not the GPU (Low "stuck at exactly 60" on a 60 Hz Mac);
// slot 0 (VSync off and no limit: something always holds the frame rate) → whichever of CPU / GPU fills the frame; tail: the GPU
// tail probe's ms (app.js gpuTailDue, no timer queries) — GPU work left after the CPU's submit: over 1 ms or a tenth of the slot = GPU.
export function limitOf(frameMean, cpuP50, gpuMs = null, slot = 1000 / 60, o = null) {
  const g = gpuMs !== null && gpuMs !== undefined ? gpuMs : null, tail = o && o.tail !== null && o.tail !== undefined ? +o.tail : null;
  if (!(slot > 0)) { if (!(frameMean > 0)) return ''; if (g !== null) return g > frameMean * .85 ? 'GPU' : 'CPU'; if (tail !== null) return tail > Math.max(1, frameMean * .1) ? 'GPU' : 'CPU'; return cpuP50 > frameMean * .85 ? 'CPU' : 'GPU'; }
  if (!(frameMean > slot * 1.08)) { const r = o && +o.refresh; return r > 0 && Math.abs(frameMean - r) < r * .06 && !(o.cap > 0 && o.cap >= r * .97) ? 'display ' + Math.round(1000 / r) + ' Hz (VSync)' : ''; }   // (frames at the refresh, the limit above it: the jittery refresh estimate the slot comes from (15.8 ms on a 60 Hz Mac) is not compared)
  if (g !== null && g > slot * .85) return 'GPU'; if (g === null && tail !== null) return tail > Math.max(1, slot * .1) ? 'GPU' : 'CPU'; return cpuP50 > slot * .85 ? 'CPU' : 'GPU'; }
// slot(): the frame interval aimed at (ms; app.js: frameGate.interval(frameCap())); cap(): the frame rate limit (0 / Infinity: none)
// gpuTail(): the GPU tail probe's ms or null; vsync(): { free: VSync off (frame-gate.js free run), hz: the display's refresh } (1.9.2 ITEM 19)
export function createPerfOverlay({ renderer, preferences = {}, gpuMs = () => null, net = () => null, preset = null, scene = null, slot = () => 1000 / 60, cap = () => 0, gpuTail = () => null, vsync = () => null }) {
  const frames = createRing(240), cpu = createRing(240), texCount = createTexCounter(); let el = null, nodes = [], on = false, textAt = 0, long33 = 0, long50 = 0, total = 0, desktopGpu = null, texAt = -1e9, texMB = 0;
  const gpu = (() => { try { const gl = renderer.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info'); return String(e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)); } catch { return 'unknown'; } })();
  const webgl2 = typeof WebGL2RenderingContext !== 'undefined' && renderer.getContext() instanceof WebGL2RenderingContext;
  try { globalThis.infraDesktop?.info?.().then(i => { desktopGpu = i?.gpu || null; }).catch(() => {}); } catch {}
  function build() {
    el = document.createElement('div'); el.id = 'gd-perf'; el.setAttribute('aria-hidden', 'true');
    // left column under the radar (gd-radar.js: left 14, top 14, min(210px, 26vh) square): clear of the HP / armor (bottom
    // left), money (bottom 142), weapon / ammo (bottom right), kill feed (top right), score and alive (top centre) and the
    // crosshair — narrow, lines wrap rather than reach the screen's centre
    el.style.cssText = 'position:fixed;left:14px;top:calc(var(--gd-view-top, 0px) + var(--gd-radar-h, min(210px,26vh)) + 26px);z-index:80;pointer-events:none;font:600 11px/1.4 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;color:#e8f0f2;background:#05080cb8;padding:6px 9px;border-radius:4px;white-space:pre-wrap;overflow-wrap:anywhere;width:max-content;max-width:min(520px,34vw);max-height:calc(100vh - var(--gd-radar-h, min(210px,26vh)) - 210px);overflow:hidden;text-shadow:0 1px 2px #000';
    for (let i = 0; i < 9; i++) { const t = document.createTextNode(''); nodes.push(t); el.append(t); if (i < 8) el.append(document.createElement('br')); }
    document.body.append(el);
  }
  const put = (i, s) => { if (nodes[i].data !== s) nodes[i].data = s; };
  function text() {
    const r = renderer, info = r.info.render, pr = r.getPixelRatio(), n = frames.count, mean = frames.mean(), g = gpuMs(), N = net(), mem = globalThis.performance?.memory;
    const hw = desktopGpu ? (String(desktopGpu.webgl2 || desktopGpu.webgl || '').startsWith('enabled') ? 'hardware' : 'SOFTWARE ' + (desktopGpu.webgl2 || desktopGpu.webgl)) : SOFTWARE.test(gpu) ? 'SOFTWARE' : 'hardware';
    const V = vsync() || {}, C = +cap(), capped = C > 0 && C < 1e4, tl = gpuTail(), hz = +V.hz || 0;
    const lim = n ? limitOf(mean, cpu.quantile(.5), g, V.free ? (capped ? 1000 / C : 0) : slot(), { refresh: !V.free && hz > 0 ? 1000 / hz : 0, cap: capped ? 1000 / C : 0, tail: tl }) : '';
    put(0, (n ? Math.round(1000 / Math.max(1, mean)) : 0) + ' FPS · frame p50 ' + f1(frames.quantile(.5)) + ' · p95 ' + f1(frames.quantile(.95)) + ' · p99 ' + f1(frames.quantile(.99)) + ' · max ' + f1(frames.quantile(1)) + ' ms · CPU ' + f1(cpu.quantile(.5)) + '/' + f1(cpu.quantile(.95)) + ' ms' + (lim ? ' · limit: ' + lim : '') + ' · fps_max ' + (capped ? C : 'none') + ' · VSync ' + (V.free ? 'off' : 'on') + (hz ? ' (' + hz + ' Hz display)' : ''));
    put(1, 'long frames: last ' + n + ' → ' + frames.over(33.4) + ' >33 ms, ' + frames.over(50) + ' >50 ms · match ' + long33 + ' / ' + long50 + ' of ' + total);
    put(2, info.calls + ' draws · ' + (info.triangles >= 1e6 ? f1(info.triangles / 1e6) + 'M' : Math.round(info.triangles / 1e3) + 'k') + ' tris · ' + (r.info.programs?.length || 0) + ' programs · ' + (r.domElement ? r.domElement.width + '×' + r.domElement.height : Math.round(innerWidth * pr) + '×' + Math.round(innerHeight * pr)) + ' (ratio ' + pr.toFixed(2) + ', DPR ' + (+devicePixelRatio).toFixed(2) + ') · ' + (preset ? preset() : preferences.graphics || '') + (scene ? ' · tex ' + Math.round(texMB) + ' MB (' + (r.info.memory?.textures || 0) + ')' : '') + (g !== null && g !== undefined ? ' · GPU ' + f1(g) + ' ms' : tl !== null && tl !== undefined ? ' · GPU tail ' + f1(tl) + ' ms after CPU' : ''));
    put(3, (globalThis.__gdEmulation ? 'EMULATION: ' + String(globalThis.__gdEmulation).toUpperCase() + ' — not a Windows measurement · ' : '') + gpu.slice(0, 90) + ' · WebGL' + (webgl2 ? '2' : '1') + ' · ' + hw + (desktopGpu ? ' · rasterization ' + (desktopGpu.rasterization || '?') + ' · compositing ' + (desktopGpu.gpu_compositing || '?') : ''));
    put(4, (mem ? 'heap ' + Math.round(mem.usedJSHeapSize / 1048576) + ' MB · ' : '') + (N ? 'RTT ' + f1(N.rtt) + ' ms · jitter ' + f1(N.jitter) + ' · snapshot ' + N.snapshotAgeMs + ' ms · interp ' + Math.round(N.interpMs) + ' ms' : 'not connected'));
    put(5, N ? 'corrections ' + N.corrections + ' (max ' + f1(N.correctionMaxU) + ' u / 5 s) · host tick ' + f1(N.hostTickMs) + ' ms · in flight ' + N.queue + ' · last frame ' + f1(N.lastSnapshotBytes / 1024) + ' KB' : '');
    const P = loadProgress, loading = P.label && performance.now() - P.at < 4000; put(7, mouseMeter.line(gdSens.v)); put(8, gdLatency.line()); put(6, loading ? 'download: ' + P.label + ' · ' + (P.total ? Math.min(100, Math.round(P.got / P.total * 100)) + '%' : (P.got / 1048576).toFixed(0) + ' MB') : '');
  }
  return {
    // every drawn Global Defensive frame: its interval on the display clock and the CPU time it took (ms)
    frame(now, ms, cpuMs) { mouseMeter.frame(now); frames.push(ms); cpu.push(cpuMs); total++; if (ms > 33.4) long33++; if (ms > 50) long50++; if (on && scene && (texCount.busy || now - texAt > 2000)) { const b = texCount.step(scene); if (b >= 0) { texAt = now; texMB = b / 1048576; } } if (on && now - textAt >= 250) { textAt = now; try { text(); } catch (e) { put(0, 'overlay error: ' + String(e?.message || e).slice(0, 160)); } } },   /* (1.9.10: a line that fails says so — on the owner's Windows laptop the box never showed) */   /* (the texture walk: a slice a frame, a pass every 2 s) */
    set(v) { v = !!v; if (v === on) return; on = v; if (on && !el) build(); if (el) el.hidden = !on; if (on) { textAt = 0; } },
    toggle() { this.set(!on); return on; },
    resetMatch() { long33 = long50 = total = 0; frames.clear(); cpu.clear(); gdLatency.reset(); },
    get on() { return on; },
    get rings() { return { frames, cpu }; },
  };
}
