// Frame limiter for a capped frame rate on any display (60 / 75 / 100 / 120 / 144 / 165 / 240 Hz), used by Global Defensive
// (app.js animate). requestAnimationFrame only ticks on the display's refresh, so a cap can only be met on average: the old
// test "at least 1000/cap − 2 ms since the last drawn frame" drew on whole multiples of the refresh ≥ 14.7 ms — every 3rd
// tick on 144 Hz (48 fps), every 2nd on 75 Hz (37.5), 100 Hz 50, 165 Hz 55. Here each frame has a due time on a fixed
// schedule (1000/cap apart) and a tick draws when it is within half a refresh of it, so 144 Hz draws 2-3-2-3 ticks apart
// (60.0 fps), and a display not much faster than the cap (≤ 1.3×: 60 / 75 Hz under a 60 cap) is not limited at all —
// 75 Hz draws 75 fps, not 37.5. After a stall the schedule restarts from now (never a burst of catch-up frames).
// The refresh interval is the shortest tick gap among the last 32 (rAF timestamps are refresh-aligned: a missed refresh
// shows as a double gap, never a shorter one) — but a game that can't keep up gets a rAF tick only every 2nd / 3rd refresh
// (Chrome sends no BeginFrame while the last frame is still busy), so that window's shortest gap is then the slow frame
// itself (33.3 ms at 30 fps on 60 Hz, 20.8 at 48 fps on 144 Hz), and the dynamic resolution's thresholds built on it would
// stop seeing exactly the overload they exist for. So the estimate only rises to a window minimum that is NOT a whole
// multiple (×2, ×3 … ±0.12) of the current one — a window of missed refreshes is; a move to another display (144 → 60 Hz:
// ×2.4) is not — and always falls to a shorter one. (Known limit: a move from 120 to exactly 60 Hz keeps 8.3 ms — the
// schedule then still draws every 60 Hz tick, the thresholds sit ~4 ms lower than they should.) Allocation-free: one per
// page, called on every rAF tick.
// `auto`: a cap that is only a default, not one the player chose — a display not much faster than it (≤ 1.3×) is then not
// limited (75 Hz draws 75: a 60 schedule there would double every 5th frame — judder). A chosen cap is kept. (Since the
// 120 default there is no such setting — app.js passes false — kept for the tests' reference and the API.) The 120 cap on
// a 144 Hz display draws 120 on average in a 1-1-1-1-2 refresh pattern (165 Hz: 1-1-2-1-1-2…): the same trade-off as
// CS2's fps_max on a screen that is not a multiple of it; a 60 Hz screen under it draws every refresh (60).
// 1.9.2 ITEM 19 — VSync off (the desktop app's Settings → Video → VSync Off: Chromium's --disable-gpu-vsync and
// --disable-frame-rate-limit, desktop/main.mjs; or Chrome started with them): requestAnimationFrame is then not tied to the
// display any more — it fires as soon as the last frame is done (every 0.2–2 ms when the gate skips a tick). That is FREE
// RUN: the ticks say nothing about the refresh, so the estimate above is frozen at the display's period (display(hz): the
// desktop app's or the last measured refresh; 60 Hz unknown) and a cap is met on time alone: a frame is due once the
// fixed schedule (1000/cap apart) reaches it, within 0.5 ms, the schedule restarting from now after a stall (no burst).
// Free run is known (setFree(true): the desktop app says it launched with VSync off) or seen: 4 tick gaps under 2 ms in the
// last 32 — no display refreshes that fast (360 Hz = 2.78 ms), so a vsync-locked rAF never shows one. Seen once, it stays
// for the page (VSync is a launch switch: it cannot come back without a restart). interval(cap) in free run is the cap's slot
// but never shorter than the display's refresh: the dynamic resolution never blurs the picture to draw frames the screen
// cannot show (a 60 Hz laptop under fps_max 120 is judged as at 60) [GD].
// A skipped tick must not just return in free run: a tick with nothing drawn has no damage and Chromium's next begin frame then
// waits for the display's tick (fps_max 120 drew 44–50 fps). wait(now, cap) says how long until the next frame; app.js sleeps that
// long (setTimeout) and draws from the timer (rafSleep / rafWake): measured 120.3 fps on a bare page, 84–92 in a Low match (GPU-bound).
export const FREE_GAP = 2, FREE_SEEN = 4;
// Stage 3 gap (ITEM 19 overlay): Chrome started by hand with the two switches at fps_max 0 draws 5–9 ms frames — never a gap under
// 2 ms, so `free` above is never seen and the overlay said "VSync on". looksFree (for what is SHOWN only — the overlay, Settings;
// the schedule still follows `free`) is also true when (a) probeRefresh's bare rAF loop at start-up saw free run (PROBE.free), or
// (b) the display's refresh is known (display(hz) with hz > 0) and FAST_SEEN of the last 32 tick gaps are under 3/4 of its period:
// a vsync-locked rAF never ticks faster than its display. [GD]
export const FAST_SEEN = 28, PROBE = { free: false };
export function createFrameGate(size = 32) {
  const gaps = new Float32Array(size), short = new Uint8Array(size); let n = 0, at = 0, last = 0, next = 0, vsync = 1000 / 60, seeded = false, sAt = 0, shortN = 0, free = false, forced = false, disp = 1000 / 60, busyMode = false, dispKnown = false, fastN = 0;
  const fast = new Uint8Array(size);
  function tick(now) {
    if (last) { const d = now - last, sh = d >= 0 && d < FREE_GAP ? 1 : 0; shortN += sh - short[sAt]; short[sAt] = sh; const fs = dispKnown && d >= 0 && d < disp * .75 ? 1 : 0; fastN += fs - fast[sAt]; fast[sAt] = fs; sAt = (sAt + 1) % size; if (shortN >= FREE_SEEN) free = true;
      if (!free && d > 2 && d < 100) { gaps[at] = d; at = (at + 1) % size; if (n < size) n++; } }   // (a hidden tab's or a stall's gap is no refresh)
    last = now; if (free) { vsync = disp; return; } if (!n) return; let v = Infinity; for (let i = 0; i < n; i++) if (gaps[i] < v) v = gaps[i];
    // (1.9.5 perf) rAF timestamps are NOT exactly a refresh apart: on a 60 Hz MacBook Air the desktop app's gaps run 14.6–18.7 ms
    // (measured: the shortest of 32 is 14.6–14.7), and that shortest gap was taken for the refresh — a "68 Hz display" no standard
    // rate stands in for (frameThresholds' nominal: 16.67 is more than 12 % above 14.7), so a full 60 fps (16.67 ms a frame) read as
    // 2 % under its slot × 1.1 and the dynamic resolution stepped down every ~6.6 s to its floor on every map and stayed there
    // (Medium 1.27 → 0.75 of the screen's pixels, Low 0.8 → 0.6) with not one frame late. A vsync-locked rAF never ticks faster than
    // its display: when the display's refresh is known (display(hz): the desktop app asks the system, the browser measures the mean
    // gap), a shortest gap between ¾ of its period and the period is jitter, and the period stands. (Under ¾: VSync off — `fast` above.)
    if (dispKnown && v < disp && v > disp * .75) v = disp;
    if (!seeded || v <= vsync) { vsync = v; seeded = true; return; }
    const r = v / vsync, k = Math.round(r); if (k < 2 || Math.abs(r - k) > .12) vsync = v;   // (×1.0–1.5: drift / jitter, taken; ≈×2, ×3: missed refreshes, kept)
  }
  const slack = (cap, auto) => auto && vsync * 1.3 >= 1000 / cap;
  return {
    get vsync() { return vsync; },
    // free run (VSync off): rAF not tied to the display — known (setFree) or seen
    get free() { return free; },
    get looksFree() { return free || PROBE.free || fastN >= FAST_SEEN; },
    setFree(v) { forced = !!v; if (forced) { free = true; vsync = disp; } },
    // the display's refresh (Hz) for free run, where the ticks can't tell it (0 / unknown: 60)
    display(hz) { hz = +hz; dispKnown = hz > 0 && Number.isFinite(hz); disp = dispKnown ? 1000 / hz : 1000 / 60; if (free) vsync = disp; },
    // the frame interval aimed at under `cap` fps (0: none): the cap's, or the refresh when that is slower (or, auto, not much faster)
    interval(cap, auto = false) { if (free) return cap > 0 ? Math.max(1000 / cap, disp) : disp; return cap > 0 && vsync < 1000 / cap && !slack(cap, auto) ? 1000 / cap : vsync; },
    // this rAF tick (its timestamp): draw a frame now?
    due(now, cap, auto = false) {
      tick(now); if (!(cap > 0)) return true;
      const I = 1000 / cap;
      if (free) { if (now < next - .5) return false; next = now - next > I ? now + I : next + I; return true; }   // (VSync off: on time alone)
      if (vsync >= I || slack(cap, auto)) { next = now; return true; }
      const h = vsync / 2; if (now < next - h) return false;
      next = Math.max(next + I, now + I - h); return true;   // (drawn over half a refresh late — a stall, a slow frame: the schedule restarts from this frame)
    },
    // VSync off: ms until the next frame under `cap` is due (app.js sleeps that long instead of spinning rAF); 0 otherwise
    wait(now, cap) { return free && cap > 0 && Number.isFinite(cap) ? Math.max(0, next - .5 - now) : 0; },
    // VSync off, right after a frame is drawn under `cap`: ms to sleep before drawing the next one from a timer (app.js rafSleep), or 0 =
    // keep the rAF already asked for. Review fix (1.9.2 ITEM 19): a rAF tick that draws nothing tells Chromium the frame had no damage,
    // and its next begin frame then waits for the display — so even one skipped tick a frame (draw, rAF 4 ms later, too early, sleep,
    // draw) cost ~13 ms every other frame: fps_max 120 drew 92–100 fps on Low where fps_max 0 drew 200+ (p95 22 ms). Sleeping straight
    // after the drawn frame, with no rAF tick in between, drew 114 (p95 13 ms). busy: the main thread's ms a frame (app.js cpuSmoothed;
    // WebGL calls waiting on a busy GPU count too). Over 0.8 of a slot (back under 0.6) the frames cannot keep the cap anyway: 0, so the
    // rAF's own back-pressure paces them as with fps_max 0 — a timer draw on a busy GPU only stalls the main thread. (Not judged on the
    // drawn spacing: the empty ticks themselves make that slow.)
    ahead(now, cap, busy = 0) { if (!free || !(cap > 0) || !Number.isFinite(cap)) return 0; const I = 1000 / cap; if (busy > I * .8) busyMode = true; else if (busy < I * .6) busyMode = false; return busyMode ? 0 : Math.max(0, next - .5 - now); },
    reset() { busyMode = false; n = at = last = next = sAt = shortN = fastN = 0; short.fill(0); fast.fill(0); vsync = 1000 / 60; seeded = false; free = forced; if (free) vsync = disp; }
  };
}
// Thresholds for the dynamic resolution's frame-time test (app.js scaleResolution, Global Defensive) from the frame interval
// aimed at (I) and the refresh (v): a frame is late when it took more than about one extra refresh beyond its slot, the
// median is slow when it sits above the slot by over half a refresh (+1.85 ms, the old 18.5 − 16.67 margin). On a 60 Hz
// display under the 60 cap they sort frames exactly as the old fixed 24 / 18.5 ms did (gaps there are 16.7 or 33.3);
// on 144 Hz under the 60 cap the 13.9 / 20.8 ms gaps the schedule draws are neither late nor slow. `mean`: the drawn
// interval's average over the window above 1.1× the slot is slow too — the schedule's 2-3-2-3 gaps on 144 Hz average the
// slot (16.7), a game managing only every 3rd refresh there (20.8 ms each: 48 fps) averages 1.25× while its median and
// every gap pass the two tests above. Measured against the cap's slot when the display is at or near it (`cap`): the
// refresh estimate is a minimum of jittery gaps (15.8 ms on a 60 Hz Mac in real Chrome), and 1.1× that would sit within
// 4 % of a full 60 fps — a display slower than the cap is overloaded only below the cap, not below its own refresh.
// When the slot IS the refresh (a cap above the display: 60 Hz under the 120 default, or unlimited), there is no cap's slot
// to measure against and the jittery minimum would put "slow" at 1.1 × 15.8: the display's nominal period (the standard
// refresh at or just above the estimate: 15.8 → 16.67) stands in — 60 Hz under 120 is judged exactly as under 60.
const REFRESH = [240, 165, 144, 120, 100, 90, 75, 60, 50, 30].map(hz => 1000 / hz);
const nominal = v => { for (let i = 0; i < REFRESH.length; i++) if (REFRESH[i] >= v - .05 && REFRESH[i] <= v * 1.12) return REFRESH[i]; return v; };
// A capped schedule may skip refreshes by design: its longest gap is the last whole refresh under I + v (due() draws a
// frame early by up to half a refresh, the next is due I after it) — under the 120 cap on 144 Hz the 1-1-1-1-2 pattern's
// 13.9 ms gap sat right on I + .8 v (13.89) and jitter counted ~8 in 40 frames late: "overloaded", a healthy 144 Hz laptop
// stepped its resolution down. So when the slot is well over a refresh (> 1.1 v) late is past that gap by .3 v too.
const schedGap = (I, v) => I > v * 1.1 ? (Math.ceil((I + v) / v - 1e-6) - 1 + .3) * v : 0;
export function frameThresholds(I, v, out = { late: 24, slow: 18.5, mean: 18.3 }, cap = 0) { out.late = Math.max(I + v * .8, schedGap(I, v)); out.slow = I + v / 2 + 1.85; out.mean = Math.max(I, cap > 0 ? 1000 / cap : 0, I === v ? nominal(v) : 0) * 1.1; return out; }
// The dynamic resolution's decisions (app.js scaleResolution, every 0.5 s while playing at full rate), here so whole
// matches can be played through them (tests/frame-gate.mjs). decide(x) → the pixel ratio to draw at (x.current: no
// change); applied(now) once a change is made; quiet() while loading. x: now, gd (a Global Defensive match), median /
// mean / late of the last 40 drawn frames, th (frameThresholds), interval (the slot aimed at), gpu (median GPU ms of a
// frame, or null: no timer queries — Apple's Metal never sends them, some Windows drivers neither), budget (the GPU's
// share of the slot), cap, current / ceiling / steps (the ratios allowed, largest first), hold (GD: mid-fight, no quiet
// moment for a 50–130 ms buffer remake), cpu (median main-thread ms of a drawn frame: script + three.js submit).
// Everything as before, and in a GD match (package W — weak Windows laptops):
//  · CPU-bound is no reason for a hitch mid-fight: with no GPU times, frames that are slow while the main thread's own
//    time fills > 85 % of the slot (an i5 laptop's CPU in a 10-player fight) take no "severe" step mid-fight — a smaller
//    picture can't bring them back, and each step is a 50–130 ms hitch (measured, CPU ×4: two steps down in the first 6 s
//    of the fight, still 34 fps). That main-thread time can include waits on the GPU (Chrome's GL calls block when the
//    GPU is behind), so it is only a hint: the step is taken at the next quiet moment instead, and if it didn't help
//    it is undone back to where it was and no step down is tried for 15 min. "Did it help" compares like with like: a
//    step a fight asked for is judged on the next whole fight against that fight (at the quiet moment after it), not on
//    freeze time 6 s on — freeze is light on the processor, so a CPU-bound laptop looked "helped" there and walked down
//    to the last step in 2–3 rounds; no step either way while the verdict is pending. Only a fight asks for such a step:
//    quiet frames that are slow while CPU-bound (freeze time on a laptop whose processor is the limit in every phase)
//    take no step of their own, as in v51 — judged on quiet frames whose cost swings with the machine's load from one
//    check to the next, a step read "helped" by chance and stayed for the match (review W-windows: 20–32 % of simulated
//    CPU-bound matches ended at .72–.5 with no fps gained; tests/frame-gate.mjs "load swings").
//  · the overload seen in the fight is measured (GPU ms over its budget, else the drawn interval over the slot) and the
//    quiet moment takes the step that fits it in one go — up to 3 steps with GPU times, 2 from frame times (coarse: a
//    60 Hz display quantises them), not one step per round (a weak GPU took several rounds of blur-and-stutter to settle).
//  · no oscillation: a step up (tried at a quiet moment, light) that the next fight takes back within a minute goes back
//    exactly one step and is not tried again for 15 minutes (the "did it help" undo of a down step stays as it was).
// (b12 heat — the owner: "after 2 matches my laptop going hot and max fps is 30"; soak gd-plans/b12/graphics/heat.md) A fanless
// laptop slows its GPU as it heats, over minutes, and stays slow. Measured before (Chrome, M3 Air, Medium, freeze 0): the ratio
// stepped down at a quiet moment, back up at the next one (its frames were fine at the lower ratio), and the next fight ran at
// 30–48 fps until the round ended — every other round. Now (W, GD): (1) 2 s of a fight missing ≥ 25 % of refreshes steps down
// mid-fight unless the main thread itself is over the slot; (2) a ratio that overloaded is tried again only after `wait`
// (90 s), doubled each time the try overloads again (thermal slowdown does not pass in a minute), up to `max` (10 min);
// forgiven after `forgive` (10 min) without a step down. OURS (no CS2 equivalent: CS2 has no dynamic resolution on PC).
// idle: a fight's 2 s of missed refreshes with the main thread under 75 % of the slot steps down even inside the 15-min lock a
// "did it help" verdict set (heat comes after the verdict: the laptop that was processor-bound in minute 2 is GPU-bound in 10).
export const HEAT = Object.freeze({ mean: 1.2, late: 6, run: 4, cpu: .97, idle: .75, wait: 90000, max: 600000, forgive: 600000 });
export function createScaler(opt = {}) {
  const W = opt.w !== false;   // (w: false — the v51-I2 decisions without the two GD changes above: the tests' reference)
  let slowChecks = 0, fastChecks = 0, lastUp = 0, upWait = 40, downAt = 0, lateBefore = 0, lateSum = 0, lateN = 0, noDownUntil = 0, wantDown = false, lastScale = 0, loadSum = 0, loadN = 0, badUp = 9, badUntil = 0, downFrom = 1, fLate = 0, fN = 0, byFight = false, qSlow = 0, badRun = 0, heatCap = 9, heatWait = HEAT.wait, lastDown = 0, upAt = 0, qL = 0, qN = 0, qC = 0, fC = 0;   // qSlow: slow checks in a row that were not CPU-bound (GD: only these step down on their own — see below). fLate / fN: late frames per check in fights (hold) since the last change; byFight: the pending verdict compares fight with fight. upWait: checks (0.5 s) of clean frames before trying a step up without GPU times
  return {
    get wantDown() { return wantDown; },
    get debug() { return { slowChecks, qSlow, fastChecks, wantDown, noDownUntil, badUntil, badUp, downAt, byFight, fN, upWait, lastScale, lastUp, badRun, heatCap, heatWait, lastDown }; },   // (b12 heat: the soak's diagnostics — tests/browser/gd-soak-e2e.mjs)
    quiet() { slowChecks = qSlow = fastChecks = 0; },
    applied(now) { lastScale = now; slowChecks = qSlow = fastChecks = 0; lateSum = lateN = fLate = fN = qL = qN = qC = fC = 0; },
    decide(x) {
      const { now, gd, median, mean, late, th, interval, gpu, budget, cap, current, ceiling, steps, hold } = x;
      let i = steps.length - 1; for (let k = 0; k < steps.length; k++) if (steps[k] <= current + .01) { i = k; break; }
      const meanSlow = gd && mean > th.mean, cpuBound = W && gd && gpu === null && x.cpu > interval * .85;
      // (b12 heat) mid-fight frames that miss a quarter of their refreshes (or run 25 % long on average) for 2 s while the main
      // thread still fits in the slot: the GPU (a fanless laptop throttling as it heats, a weak GPU in a big fight) is the
      // limit, and on a 60 Hz display that is 30–48 fps for the rest of the fight. hardCpu: the main thread itself over the slot
      // — only then is a smaller picture no help (the GL calls Chrome blocks on while the GPU is behind fill 85–97 % of it).
      const hardCpu = cpuBound && x.cpu > interval * HEAT.cpu, bad = W && gd && hold && !hardCpu && (mean > interval * HEAT.mean || late >= HEAT.late); badRun = bad ? badRun + 1 : 0;
      // Without GPU times the frames say it: a few late ones in every 40 for a second (a fanless laptop slowing down as it
      // heats: one frame in ten missed its refresh, the median still 16.7) is a step down; 20 s with none, a step up to try
      // — and if that brings late frames back soon, twice as long before the next try.
      // (the "fast" frame test without GPU times follows the slot aimed at, not the cap: a 60 Hz display under the 120 cap
      // draws 16.7 ms frames — "median under 15.5" never passed there and the resolution never stepped back up)
      const slow = (gpu === null ? (median > th.slow || late >= 4 || meanSlow) : (median > th.slow || meanSlow) && gpu > budget * 1.15), fast = !meanSlow && (gpu !== null ? gpu < budget * .6 && median < 20 : (interval < 14 ? median < 15.5 : late === 0));
      slowChecks = slow ? slowChecks + 1 : 0; qSlow = slow && !cpuBound ? qSlow + 1 : 0; fastChecks = fast ? fastChecks + 1 : 0; let next = current;
      lateSum += late; lateN++; if (hold) { fLate += late; fN++; fC += x.cpu || 0; } else { qL += late; qN++; qC += x.cpu || 0; }
      if (gd) { if (slow) { loadSum += gpu !== null ? gpu / budget : mean / interval; loadN++; } else if (fastChecks > 20) loadSum = loadN = 0; }
      // GD: a change waits for a quiet moment (freeze time, the round's end, loading, practice) unless the frame rate is
      // already bad (most frames a refresh late — and not CPU-bound): the fight's overload is remembered (wantDown).
      const severe = !(W && gd ? hardCpu : cpuBound) && Math.max(median, gd ? mean : 0) > interval * 1.45; if (hold && slowChecks >= 4) wantDown = true;   // (2 s of overload in a fight, not 1: a one-second burst — three smokes going up at once — remembered cost a step down at freeze and back up a round later: soak)
      // (and a step down that didn't help — the frames late as often 6 s on: the processor is what can't keep up, not the
      // pixels — goes back up, and no step down for 30 s: a smaller picture would only blur it)
      // (GD, a step down asked for by a fight: judged on the NEXT fight's frames against the fight that asked — whole fight
      // against whole fight, at the quiet moment after it. Freeze time is light on the processor (no gunfire, smokes, moving
      // bots): a CPU-bound laptop's frames there are on time at any resolution, so a verdict from them read "it helped" and
      // the next fight asked again — 1 → .72 → .5 in 2–3 rounds, no fps gained (review W-windows: v51 never stepped there).
      // No fight within 150 s (the match ended): no evidence, the step stays.)
      // (b12 heat — soak, Medium, freeze 0: a step taken at a quiet moment was judged 6 s on, by then mid-fight — heavier frames
      // than the quiet ones it was compared with — read "didn't help", undone, and every step down was locked out for 15 min,
      // while the fights ran at 30–50 fps on a GPU, not a processor, limit. Now, in GD: a quiet step is judged on the next
      // 6 s of QUIET frames against the quiet frames that asked (freeze 0: the next round's end); and it is undone and locked
      // only when the judged frames' main thread filled the slot (> 85 %: the processor really is the limit). Late frames at
      // the smaller picture with the processor idle mean the GPU still can't keep up: the step stays (and more may follow).)
      const fv = W && gd && byFight, qv = W && gd && !byFight;
      if (gpu === null && downAt && !hold && (fv ? fN >= 12 || now - downAt > 150000 : qv ? qN >= 12 || now - downAt > 150000 : now - downAt > 6000)) { const cpuAvg = fv ? (fN ? fC / fN : 0) : (qN ? qC / qN : 0); if ((fv ? (fN ? fLate / fN : 0) : qv ? (qN ? qL / qN : 0) : lateSum / lateN) >= lateBefore * .6 && current < ceiling - .01 && (!(W && gd) || cpuAvg > interval * .85)) { next = W && gd ? downFrom : steps[Math.max(0, i - 1)]; noDownUntil = now + (W && gd ? 900000 : 30000); } downAt = 0; byFight = false; }   // (GD: back to where it was, and no step down for 15 min — the processor is the limit: proven, not guessed)
      else if (now - lastScale > 4000) {
        if (((((W && gd ? qSlow : slowChecks) >= 2 || wantDown && !hold) && (!hold || severe)) || badRun >= HEAT.run) && i < steps.length - 1 && (now >= noDownUntil || badRun >= HEAT.run && x.cpu < interval * HEAT.idle) && !(W && gd && gpu === null && downAt)) {   // (GD: no second step before the first's "did it help" verdict)
          const undo = W && gd && lastUp > 0 && now - lastUp < 60000;   // (a step up the next fight takes back: back to where it was, and that ratio not tried again for 15 min — freeze time is light, fights are not: up at every freeze / down in every fight was a pair of 50–130 ms hitches a round)
          let j = i + 1; if (W && gd && loadN && !undo) { const load = loadSum / loadN; j = Math.max(j, stepFor(steps, i, load, gpu !== null ? 3 : load > 1.6 ? 2 : 1)); }
          if (undo) { badUp = current; badUntil = now + 900000; }
          if (W && gd) { if (upAt && now - upAt < heatWait * 2 && current >= heatCap - .01) heatWait = Math.min(HEAT.max, heatWait * 2); else if (now - lastDown > HEAT.forgive) heatWait = HEAT.wait; heatCap = current; lastDown = now; upAt = 0; badRun = 0; }   // (b12 heat: the ratio that overloaded, and how long before trying it again)
          downFrom = current; next = steps[j]; wantDown = false; loadSum = loadN = 0; if (gpu === null) { if (now - lastUp < 8000) upWait = Math.min(upWait * 2, 160); downAt = now; byFight = W && gd && fN >= 4; lateBefore = Math.max(1, byFight ? fLate / fN : W && gd && qN ? qL / qN : lateSum / lateN); } }
        else if (!hold && fastChecks >= (gpu === null ? upWait : 10) && current < ceiling - .01 && !(W && gd && gpu === null && downAt) && !(W && gd && now < badUntil && steps[Math.max(0, i - 1)] >= badUp - .01) && !(W && gd && steps[Math.max(0, i - 1)] >= heatCap - .01 && now - lastDown < heatWait)) { next = steps[Math.max(0, i - 1)]; lastUp = now; if (W && gd && next >= heatCap - .01) upAt = now; }
      }
      return next;
    }
  };
}
// (1.9.5 sizing — the owner: Medium "steps mid-fight") GD Medium's dynamic resolution: the picture's size changes ONLY at a
// round's boundary (app.js scaleResolution: the phase's edge into freeze time or warmup — everyone respawns, the map
// resets: a buffer remake's 50–130 ms is not seen there; with no rounds — Practice, the benchmark — at most once every
// ROUND.idle at a quiet moment). No "severe" step in a fight, no heat step in a fight: a fight's overload is only
// remembered. note(x) on every 0.5 s check while playing (x as createScaler's: median / mean / late of the last 40 frames,
// th, interval, gpu / budget, cpu); edge(now, current, steps) at a boundary → the ratio to draw the next stretch at.
//  · DOWN: the stretch had `slowRun` slow checks in a row (2 s — a one-second burst is no reason) that were not the
//    processor's (main thread over 97 % of the slot: a smaller picture cannot help) → one step; two when the overload
//    was over 1.6× (stepFor).
//  · UP: `up` stretches in a row of at least `min` checks (10 s) each with no slow check → one step. A step up that the next
//    stretch takes back doubles the stretches asked for (up to `upMax`); one that holds halves it again.
//  · a stretch shorter than `min` checks with no overload is no evidence: its counts carry into the next one.
export const ROUND = Object.freeze({ slowRun: 4, min: 20, up: 2, upMax: 16, idle: 30000, long: 4 });
export function createRoundScaler() {
  let n = 0, slowN = 0, run = 0, over = false, loadSum = 0, loadN = 0, clean = 0, need = ROUND.up, upFrom = 0, edgeAt = 0, changes = 0;
  const reset = () => { n = slowN = run = loadSum = loadN = 0; over = false; };
  return {
    get edgeAt() { return edgeAt; },
    get debug() { return { n, slowN, run, over, clean, need, upFrom, edgeAt, changes }; },
    reset(now = 0) { reset(); clean = 0; edgeAt = now; },   // (a new match: nothing remembered from the last map's frames)
    note(x) {
      const { median, mean, late, th, interval, gpu, budget } = x, meanSlow = mean > th.mean, hardCpu = gpu === null && x.cpu > interval * HEAT.cpu;
      const slow = !hardCpu && (gpu === null || gpu === undefined ? median > th.slow || late >= 4 || meanSlow : (median > th.slow || meanSlow) && gpu > budget * 1.15);
      n++; if (slow) { slowN++; run++; loadSum += gpu !== null && gpu !== undefined ? gpu / budget : mean / interval; loadN++; if (run >= ROUND.slowRun) over = true; } else run = 0;
      return slow;
    },
    edge(now, current, steps) {
      edgeAt = now; let i = steps.length - 1; for (let k = 0; k < steps.length; k++) if (steps[k] <= current + .005) { i = k; break; }
      let next = steps[i];   // (a ratio between two sizes — the ceiling moved: a resize, a setting — lands on the size at or under it)
      if (over) { if (i < steps.length - 1) { const load = loadN ? loadSum / loadN : 1; next = steps[Math.max(i + 1, stepFor(steps, i, load, load > 1.6 ? 2 : 1))]; } if (upFrom && current > upFrom + .005) need = Math.min(ROUND.upMax, need * 2); upFrom = 0; clean = 0; reset(); }
      else if (n >= ROUND.min) { if (slowN === 0) { clean++; if (upFrom) { upFrom = 0; need = Math.max(ROUND.up, need >> 1); } if (i > 0 && clean >= need) { next = steps[i - 1]; upFrom = steps[i]; clean = 0; } } else clean = 0; reset(); }
      if (Math.abs(next - current) > .005) changes++; return next;
    }
  };
}
// The GPU's share of a frame (app.js scaleResolution's `budget`: GPU ms over it ×1.15 is overload, under ×.6 room to step up):
// 85 % of the interval actually aimed at (`interval`: frameGate.interval(cap) — the cap's slot, or the refresh when that is
// slower), at most 14 ms (a 60 fps frame's share). Not of the cap's slot: under the 120 cap on a 60 Hz display that was
// 7.1 ms, a GPU easily holding 60 read as overloaded and the picture went down for nothing. gdTgt: GD's software-renderer
// target (30 fps) — its own slot.
export function gpuBudget(cap, interval, gdTgt = 0) { return gdTgt ? 1000 / gdTgt * .85 : Math.min(14, interval * .85); }
// The step (index into steps, largest ratio first) for a frame `load`× its budget: the pixels go with the ratio², so the
// ratio / √(load · 1.1) (10 % margin), at most `max` steps below step i.
export function stepFor(steps, i, load, max = 1) { const want = steps[i] / Math.sqrt(Math.max(1, load) * 1.1); let j = i; while (j < steps.length - 1 && j < i + max && steps[j] > want + 1e-3) j++; return j; }
// Global Defensive's first-run preset from the GPU bench (app.js gdBench: the median of 40 quiet frames, ms): with timer
// queries the GPU's own frame time, over 18 ms → Low — an approximation between the package-W emulations at freeze time
// (≈ 80 % of the fight): Iris Xe (M3 at 2× the pixels, Medium 1080p@150 %: 15.4–17.3 ms in the fight → ≈ 12–14 at freeze:
// Medium, as docs/GD-LAN-TONIGHT.md §9 says) and Intel UHD (≈ half of Iris Xe: ≈ 24–28 at freeze: Low); not calibrated on
// real timer queries (none on this Mac) — the dynamic resolution trims from either choice. Without them a readPixels wait,
// which on a GPU that keeps up is the wait for the display's refresh (≤ one refresh: 9.8–13.4 ms measured on the M3 at
// 1×–4× the pixels), so only a wait past a refresh and a third (22 ms) → Low. Else Medium. (Sources: app.js above gdBench.)
export const GD_BENCH = { timer: 18, wait: 22 };
export function gdPresetFromBench(ms, timer) { return ms > (timer ? GD_BENCH.timer : GD_BENCH.wait) ? 'Low' : 'Medium'; }
// The display's refresh for the frame rate limit's Auto (player-preferences.js fpsDefaultFor; live-settings.js feeds it in a
// browser — the desktop app asks Electron, desktop:info / desktop:hz). snapHz: the nearest real refresh rate (0: unknown).
// probeRefresh: a short rAF loop of its own (64 ticks, allocation-free, once — not the game's frames: rAF calls every
// callback each refresh, whatever app.js's cap skips) → cb(Hz). The interval is the mean of the gaps within ±12 % of the
// lower quartile (rAF jitter: the bare minimum read 15.8 ms on a 60 Hz Mac — 5 % short would read a 165 Hz screen as
// 170+; a missed refresh is a double gap, above the band), and the frame gate's own estimate when too few are in the band.
export const HZ_STEPS = [60, 75, 90, 100, 120, 144, 165, 170, 180, 200, 240, 280, 360];
export function snapHz(hz) { hz = +hz; if (!(hz > 0) || !Number.isFinite(hz)) return 0; let b = HZ_STEPS[0]; for (let i = 1; i < HZ_STEPS.length; i++) if (Math.abs(HZ_STEPS[i] - hz) < Math.abs(b - hz)) b = HZ_STEPS[i]; return b; }
export function refreshFromGaps(gaps, n = gaps.length, fallback = 0) {
  if (n < 8) return fallback; const a = Array.prototype.slice.call(gaps, 0, n).sort((x, y) => x - y), q = a[n >> 2]; let s = 0, k = 0;
  for (let i = 0; i < n; i++) if (a[i] >= q * .88 && a[i] <= q * 1.12) { s += a[i]; k++; }
  return k >= n / 4 ? s / k : fallback;
}
export function probeRefresh(cb, ticks = 64, raf = globalThis.requestAnimationFrame) {
  if (typeof raf !== 'function') return false; const g = createFrameGate(), gaps = new Float32Array(ticks); let k = 0, n = 0, last = 0;
  const f = now => { g.due(now, 0); if (last) { const d = now - last; if (d > 2 && d < 100 && n < ticks) gaps[n++] = d; } last = now; if (++k <= ticks) raf(f); else { if (g.free) PROBE.free = true; const ms = g.free ? 0 : refreshFromGaps(gaps, n, g.vsync); cb(ms > 0 ? snapHz(1000 / ms) : 0); } };   // (VSync off — free run: the ticks are no refresh, 0 = unknown)
  raf(f); return true;
}
