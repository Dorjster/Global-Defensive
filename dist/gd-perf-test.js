// Global Defensive 1.9.10 · the performance test (Esc in a match → "Performance test (25 s)"). Built for a Windows office
// laptop (the owner's Dell Latitude 5550, Intel graphics) that held its GPU at 100 % and 30–44 fps even on Lowest at
// 960×540 with under 200 draws, on full power: something that does not shrink with the picture fills the chip, and it can
// only be found on that laptop. The test turns parts of the frame off one at a time, 5 s each (the first second not
// counted), and measures each step's frame rate, frame times and — where the browser has timer queries (Windows ANGLE:
// yes; Apple's Metal: no) — the GPU time of the game's own WebGL drawing. A table at the end, selected for copying.
//   Reading it: GPU ms small but frames slow → the cost is outside the game's drawing (the page's compositor, the HUD's
//   layers, presenting the window); "no HUD" much faster → the HUD; "half size" much faster → pixels; "empty scene" still
//   slow → a fixed cost per frame (presenting, the compositor), not the map or the players.
// Nothing is saved or sent anywhere: the table stays on screen until closed.
const STEPS = [
  { id: 'as-is', label: 'as is' },
  { id: 'no-hud', label: 'no HUD', hud: false },
  { id: 'half', label: 'no HUD, half size', hud: false, half: true },
  { id: 'empty', label: 'no HUD, empty scene', hud: false, empty: true },
  { id: 'empty-half', label: 'no HUD, empty, half size', hud: false, empty: true, half: true },
];
export const STEP_MS = 5000, SKIP_MS = 1000;
const CSS = 'body.gd-pt-nohud>:not(#world):not(#gd-pt){visibility:hidden!important}'
  + '#gd-pt{position:fixed;left:50%;top:12px;transform:translateX(-50%);z-index:9999;font:600 12px/1.45 ui-monospace,Consolas,Menlo,monospace;color:#e8f0f2;background:#05080cf0;padding:8px 12px;border-radius:6px;pointer-events:none}'
  + '#gd-pt.done{top:50%;transform:translate(-50%,-50%);pointer-events:auto;max-width:min(760px,94vw)}'
  + '#gd-pt textarea{display:block;width:min(720px,90vw);height:260px;margin:8px 0;background:#0b1118;color:#e8f0f2;border:1px solid #2a3a48;font:inherit;white-space:pre;resize:none}'
  + '#gd-pt button{font:inherit;margin-right:8px;padding:4px 12px;cursor:pointer}';

// Pure: one step's numbers from its frames ([ms]), CPU times ([ms]) and GPU times ([ms]).
export function stepStats(frames, cpu = [], gpu = []) {
  const q = (a, k) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * k))]; };
  const mean = frames.length ? frames.reduce((a, b) => a + b, 0) / frames.length : 0;
  return { n: frames.length, fps: mean ? Math.round(1000 / mean) : 0, p50: q(frames, .5), p95: q(frames, .95), cpu: q(cpu, .5), gpu: q(gpu, .5) };
}
const f1 = v => v === null || v === undefined ? '  -  ' : (Math.round(v * 10) / 10).toFixed(1).padStart(5);
// Pure: the table's text.
export function reportText(info, rows) {
  const head = ['Global Defensive ' + (info.version || '?') + ' · performance test', 'GPU: ' + (info.gpu || '?'), 'preset: ' + (info.preset || '?') + ' · picture ' + (info.size || '?') + ' · window ' + (info.window || '?') + (info.screen ? ' · screen ' + info.screen : '') + ' · DPR ' + (info.dpr || '?') + ' · VSync ' + (info.vsync === false ? 'off' : 'on') + (info.hz ? ' · ' + info.hz + ' Hz' : '') + ' · ' + (info.platform || '') + (info.desync ? ' · low-latency canvas' : '') + (info.backend ? ' · backend ' + info.backend : '')];
  const t = ['step                       fps   p50   p95   CPU   GPU (ms)'];
  for (const r of rows) t.push(r.label.padEnd(26) + String(r.fps).padStart(4) + ' ' + f1(r.p50) + ' ' + f1(r.p95) + ' ' + f1(r.cpu) + ' ' + f1(r.gpu));
  return head.concat(t).join('\n');
}

export function createPerfTest() {
  let run = null, el = null;
  const ensure = () => { if (!document.getElementById('gd-pt-css')) { const s = document.createElement('style'); s.id = 'gd-pt-css'; s.textContent = CSS; document.head.append(s); }
    if (!el) { el = document.createElement('div'); el.id = 'gd-pt'; document.body.append(el); } el.className = ''; el.hidden = false; };
  function apply(step) { const I = globalThis.__infra, P = I?.ptest; document.body.classList.toggle('gd-pt-nohud', step?.hud === false);
    if (P) { P.ratio(step?.half ? run.ratio0 * .5 : run.ratio0); const sc = I.scene; if (step?.empty) { if (!run.emptied) { run.only0 = sc.userData.renderOnly; run.emptied = true; } sc.userData.renderOnly = () => false; } else if (run.emptied) { sc.userData.renderOnly = run.only0; run.emptied = false; } } }
  function finish(aborted) { const r = run; apply(null); run = null; globalThis.__gdPerfTest = null; if (aborted) { el.hidden = true; return; }
    const I = globalThis.__infra, info = I?.ptest?.info?.() || {}, text = reportText(info, r.rows);
    el.className = 'done'; el.innerHTML = '<b>Performance test</b> — copy this and send it (Ctrl+C, it is selected):<textarea readonly></textarea><button data-pt="copy">Copy</button><button data-pt="close">Close</button>';
    const ta = el.querySelector('textarea'); ta.value = text; ta.focus(); ta.select(); try { globalThis.console?.log(text); } catch {}
    el.querySelector('[data-pt=copy]').onclick = () => { ta.select(); try { navigator.clipboard?.writeText(text).catch(() => document.execCommand('copy')); } catch { try { document.execCommand('copy'); } catch {} } };
    el.querySelector('[data-pt=close]').onclick = () => { el.hidden = true; }; }
  const api = {
    get running() { return !!run; },
    // hold: the dynamic resolution and Auto graphics keep still while it runs (app.js)
    get hold() { return !!run; },
    start() { const I = globalThis.__infra; if (run || !I?.ptest) return false; ensure();
      run = { i: 0, at: performance.now(), ratio0: I.renderer.getPixelRatio(), rows: [], frames: [], cpu: [], gpu: [], emptied: false, only0: null };
      globalThis.__gdPerfTest = api; apply(STEPS[0]); el.textContent = 'Performance test · 1/' + STEPS.length + ' · ' + STEPS[0].label + ' · stand still, don\'t touch the mouse'; return true; },
    stop() { if (run) finish(true); },
    // every drawn frame (app.js animate): its interval, CPU ms
    frame(ms, cpuMs) { if (!run) return; const now = performance.now(), t = now - run.at;
      if (t >= SKIP_MS) { run.frames.push(ms); run.cpu.push(cpuMs); }
      if (t < STEP_MS) return; const s = STEPS[run.i]; run.rows.push({ label: s.label, ...stepStats(run.frames, run.cpu, run.gpu) });
      run.frames = []; run.cpu = []; run.gpu = []; run.i++; run.at = now;
      if (run.i >= STEPS.length) return finish(false); apply(STEPS[run.i]); el.textContent = 'Performance test · ' + (run.i + 1) + '/' + STEPS.length + ' · ' + STEPS[run.i].label + ' · stand still, don\'t touch the mouse'; },
    // a GPU timer result (ms) as it comes in (app.js gpuEnd)
    gpu(ms) { if (run && performance.now() - run.at >= SKIP_MS) run.gpu.push(ms); },
  };
  return api;
}
export const gdPerfTest = typeof document !== 'undefined' ? createPerfTest() : null;
