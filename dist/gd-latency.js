// Global Defensive 1.9.8 — input latency, measured in the game (owner: "what about latency of Windows?").
// Two tools:
//  · The meter (the performance overlay's latency line, F9): for each drawn frame, how long ago the oldest mouse movement
//    and the oldest left click it shows happened — the event's own time (event.timeStamp: Chromium's time of the OS input
//    event, the page's clock) to the moment the frame's drawing was handed to the GPU (app.js, right after gfx.render).
//    What it does NOT hold: the GPU's own work, the compositor / Windows' DWM and the screen. Those need a camera: the test below.
//  · gd_latency_test (console): a bar on the right edge of the picture, black, turns white on the first frame drawn after a
//    left click and stays white 120 ms. It is drawn INTO the game's WebGL canvas after the frame (a scissored clear), so it
//    takes exactly the game picture's way to the screen (the Windows app's low-latency canvas included) — a page element
//    would take the page compositor's way and measure something else. Film the mouse and the screen in slow motion
//    (240 fps): the frames from the click to the white bar are the click-to-screen time. CS2's muzzle flash filmed the same
//    way is the number to compare with.
// Cheap: an event writes one number; a frame one comparison and at most two ring writes; no allocation after start.
const N = 240;
function ring() {
  const a = new Float32Array(N), s = new Float32Array(N); let at = 0, count = 0;
  return {
    push(v) { a[at] = v; at = (at + 1) % N; if (count < N) count++; },
    get count() { return count; },
    clear() { at = count = 0; },
    q(k) { if (!count) return 0; s.set(a); if (count < N) s.fill(Infinity, count); s.sort(); return s[Math.min(count - 1, Math.floor(count * k))]; },
  };
}
const FLASH_MS = 120, BAR_W = 56, BAR_H = 160;   // (CSS px: wide enough to see on a phone's slow-motion film)
// An event's time on the page clock: event.timeStamp when it is sane (Chromium: the OS event's time), else now.
export function eventTime(ts, now) { return ts > 0 && ts <= now + 1 ? ts : now; }
export function createLatency() {
  const move = ring(), click = ring();
  let moveAt = 0, clickAt = 0, test = false, flashFrom = -1, flashPending = 0, lastClickMs = 0;
  return {
    // a mouse movement that turned the view / a left click the game takes (ts: event.timeStamp)
    move(ts, now = performance.now()) { if (!moveAt) moveAt = eventTime(ts, now); },
    click(ts, now = performance.now()) { const t = eventTime(ts, now); if (!clickAt) clickAt = t; if (test && !flashPending) flashPending = t; },
    // the frame's drawing has been handed to the GPU (now: performance.now())
    frame(now) {
      if (moveAt) { move.push(now - moveAt); moveAt = 0; }
      if (clickAt) { lastClickMs = now - clickAt; click.push(lastClickMs); clickAt = 0; }
    },
    // gd_latency_test: on / off
    set test(v) { test = !!v; flashFrom = -1; flashPending = 0; },
    get test() { return test; },
    // the bar's colour for the frame being drawn now: 1 white, 0 black (null: the test is off)
    bar(now) {
      if (!test) return null;
      if (flashPending) { flashFrom = now; flashPending = 0; }
      return flashFrom >= 0 && now - flashFrom < FLASH_MS ? 1 : 0;
    },
    // the bar's rectangle in drawing-buffer pixels (WebGL's origin: bottom left) — the right edge, half way up
    rect(w, h, pr) { const bw = Math.round(BAR_W * pr), bh = Math.round(BAR_H * pr); return [w - bw, Math.round((h - bh) / 2), bw, bh]; },
    // the overlay's line ('' before any input)
    line() {
      if (!move.count && !click.count) return 'latency: move the mouse or click (input → frame handed to the GPU)';
      const f = v => (Math.round(v * 10) / 10).toFixed(1);
      return 'latency input → frame: move p50 ' + f(move.q(.5)) + ' · p95 ' + f(move.q(.95)) + ' ms' + (click.count ? ' · click p50 ' + f(click.q(.5)) + ' · last ' + f(lastClickMs) + ' ms' : '') + ' (+ GPU, compositor, screen: gd_latency_test)' + (test ? ' · TEST BAR ON' : '');
    },
    reset() { move.clear(); click.clear(); moveAt = clickAt = 0; },
    get rings() { return { move, click }; },
  };
}
export const gdLatency = createLatency();
// Draws the test bar into the default framebuffer, after the frame (renderer: three.js WebGLRenderer). The raw GL calls go
// round three.js's state cache, so the cache is reset afterwards and the render target put back.
export function drawLatencyBar(renderer, now, lat = gdLatency) {
  const c = lat.bar(now); if (c === null) return;
  const gl = renderer.getContext(), [x, y, bw, bh] = lat.rect(gl.drawingBufferWidth, gl.drawingBufferHeight, renderer.getPixelRatio()), rt = renderer.getRenderTarget();
  renderer.setRenderTarget(null);
  gl.enable(gl.SCISSOR_TEST); gl.scissor(x, y, bw, bh); gl.clearColor(c, c, c, 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.disable(gl.SCISSOR_TEST);
  renderer.resetState(); renderer.setRenderTarget(rt);
}
