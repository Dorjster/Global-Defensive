// Global Defensive 1.9.8 — the mouse, read sample by sample (owner: "Windows: slow mouse — make it 1:1 with CS2").
// Pure (no DOM of its own): lab.js feeds it the page's events; tests/gd-mouse.mjs runs it in node.
//  · One count of the mouse = sensitivity × 0.022° (gd-display.js lookStep: CS2's m_yaw / m_pitch). Nothing else is in the
//    product: no devicePixelRatio, no Windows display scaling (100 / 125 / 150 %), no frame time, no smoothing — lookTurn.
//  · Every count counts. Chromium merges a 1000–8000 Hz mouse's samples into one event a frame, and that event's movementX / Y
//    is their sum (lab.js reads it: lookSamples(e, null, …)). Before 1.9.8 a frame's sum was cut at ±1200 counts: at 30 fps on
//    a slow PC a fast flick of a 1600 DPI mouse (more than 36 000 counts a second) lost counts — the mouse felt slow exactly
//    where the game was slow. Now only a glitch is cut: the limit grows with the time since the last event (spikeLimit).
//    lookSamples also takes a pointer event's getCoalescedEvents() list (each sample checked on its own) for a caller that has one.
//  · The view turns in the event itself, never on the 128 Hz movement tick or a queued frame: Chromium delivers the
//    frame's pointer events just before requestAnimationFrame, so the turn is in the very frame drawn next.
//  · createMouseMeter: the perf overlay's m_rawinput-style line — counts a frame, events and samples a second, raw or not.
export const SPIKE = 1200;        // counts in ONE sample beyond this are a pointer-lock glitch (Chromium's jump on focus), not a hand
export const SPIKE_MS = 8;        // without samples: that many counts allowed per this many ms since the last event
const clampTo = (v, m) => v > m ? m : v < -m ? -m : v;
// The limit for an event that carries no samples (ms: since the last look event; unknown / tiny → one sample's limit).
export function spikeLimit(ms) { return SPIKE * Math.max(1, (ms > 0 && ms < 1000 ? ms : 0) / SPIKE_MS); }
// The counts an event carries: { dx, dy, n } (n: samples read). out is reused — no allocation per event.
//   coalesced (a list of events with movementX / Y, or null): every sample, each clamped to ±SPIKE on its own;
//   a list whose samples are all zero while the event itself moved (seen in a browser bug) → the event's own sum.
export function lookSamples(e, coalesced = null, sinceMs = 0, out = { dx: 0, dy: 0, n: 0 }) {
  const ex = +e.movementX || 0, ey = +e.movementY || 0; let dx = 0, dy = 0, n = 0, any = false;
  if (coalesced && coalesced.length) for (let i = 0; i < coalesced.length; i++) { const c = coalesced[i], x = +c.movementX || 0, y = +c.movementY || 0; if (x || y) any = true; dx += clampTo(x, SPIKE); dy += clampTo(y, SPIKE); n++; }
  if (!any) { const lim = spikeLimit(sinceMs); dx = clampTo(ex, lim); dy = clampTo(ey, lim); n = ex || ey ? 1 : 0; }
  out.dx = dx; out.dy = dy; out.n = n; return out;
}
// The turn (radians) of a count: sideways (yaw) and up / down (pitch). step: gd-display.js lookStep(sens) — sens × 0.022°.
// zoom: the scope's sensitivity factor (1 unscoped). The ONLY arithmetic between the mouse and the view.
export function lookTurn(counts, step, zoom = 1) { return counts * step * zoom; }
// Does this page get the samples? (PointerEvent.getCoalescedEvents — secure contexts only.)
export function hasCoalesced(g = globalThis) { try { return typeof g.PointerEvent === 'function' && typeof g.PointerEvent.prototype.getCoalescedEvents === 'function'; } catch { return false; } }
// The meter. note(dx, dy, n): an event that turned the view; frame(now): once a drawn frame; raw: 'raw' (pointer lock with
// unadjustedMovement granted) / 'accel' (the plain lock: Windows pointer speed and acceleration apply) / '' (not locked).
export function createMouseMeter() {
  let fx = 0, fy = 0, lastX = 0, lastY = 0, peak = 0, ev = 0, sm = 0, eps = 0, sps = 0, t0 = -1, raw = '', src = '', total = 0;
  return {
    note(dx, dy, n = 1) { fx += dx; fy += dy; ev++; sm += n; total += Math.abs(dx) + Math.abs(dy); },
    frame(now) { lastX = fx; lastY = fy; const a = Math.abs(fx) + Math.abs(fy); if (a > peak) peak = a; fx = fy = 0;
      if (t0 < 0) t0 = now; else if (now - t0 >= 500) { const k = 1000 / (now - t0); eps = ev * k; sps = sm * k; ev = sm = 0; t0 = now; peak = a; } },
    set(k, v) { if (k === 'raw') raw = v; else if (k === 'src') src = v; },
    get raw() { return raw; }, get src() { return src; }, get total() { return total; },
    get counts() { return [lastX, lastY]; }, get eps() { return eps; }, get sps() { return sps; },
    // e.g. "mouse raw · pointermove+samples · 14,-3 counts/frame (peak 61) · 60 events/s · 1000 samples/s · 0.022° × sens 1.25"
    line(sens) { return 'mouse ' + (raw === 'raw' ? 'raw (m_rawinput 1)' : raw === 'accel' ? 'NOT raw: Windows pointer speed applies (m_rawinput 0)' : 'free') + (src ? ' · ' + src : '') + ' · ' + Math.round(lastX) + ',' + Math.round(lastY) + ' counts/frame (peak ' + Math.round(peak) + ') · ' + Math.round(eps) + ' events/s · ' + Math.round(sps) + ' samples/s · 0.022° × sens ' + (+sens || 0); },
  };
}
export const mouseMeter = createMouseMeter();
// 1.9.8 — the held trigger and mouse moves (owner: "on Windows having trouble with mouse click spraying shots").
// lab.js lets an automatic gun's trigger go on a mouse move whose `buttons` says the left button is up (b17: a release that
// never arrived as an event must not leave the gun firing). On Windows, under pointer lock with raw input
// (unadjustedMovement), Chromium builds each move's buttons from its own record of raw button transitions
// (ui/views/win/hwnd_message_handler.cc, raw_input_button_state_), which starts empty when raw input starts: a press made
// before that, or one the raw stream did not carry, reads "up" on every move — and a spray was cut by the first pull down.
// So on Windows a move may end the hold only once a move of the same hold has shown the left button down (the moves are
// then known to carry it); elsewhere as before. Releases from mouseup, the wheel, another button, blur and a lost lock are
// untouched (lab.js). Pure: tests/gd-mouse.mjs.
export function createTriggerGuard(windows = false) {
  let seen = false;
  return {
    press() { seen = false; },                                    // the left button went down (a new hold)
    // a mouse move during the hold: true → let the trigger go
    move(buttons) { const down = !!(buttons & 1); if (down) { seen = true; return false; } return !windows || seen; },
    get seen() { return seen; },
  };
}
