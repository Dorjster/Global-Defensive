// Global Defensive · Settings → Video → Graphics quality "Auto": the FPS target picks the graphics (b11 settings step).
// The owner: "if we choose FPS then graphics option will calculate the graphics and auto turn to set FPS can reach."
// CS2 has no such mode (its presets are fixed: settings_video.vxml "Current Video Values Preset" Low / Medium / High / Very
// High / Custom — FILES); this controller is OURS. It measures the frames the game really draws in a GD match and moves the
// GD preset (gd-preset.js: Very Low · Low · Medium · High · Ultra) to the highest one that holds the target:
//   · a WINDOW is 4 s of measured frames: its frames per second and its late frames (over 1.5 × the target's interval);
//   · a MISS: under 90 % of the target, or more than 10 % of the frames late; SEVERE: under 75 % of the target;
//   · DOWN quickly: two missed windows in a row (8 s), or one severe one → one preset lower, applied at the next quiet moment
//     (freeze time, the round's end, warmup, practice, a loading card — app.js gdSafe; a preset change there costs nothing
//     in a fight) or after 20 s if no quiet moment comes (Deathmatch);
//   · UP slowly: 60 s of clean windows (≥ 97 % of the target, ≤ 2 % late) with the dynamic resolution at its ceiling (and,
//     where the GPU timer works, the GPU under 60 % of the frame) → one preset higher as a TRIAL; a miss within the trial's
//     first 30 s steps straight back and blocks that preset for 5 min × 2^(failures − 1) (1 h at most), remembered; the
//     count is forgiven only after 10 min held at that preset without a miss (never thrash on a marginal machine);
//   · after any change the first 6 s are not judged (programs linking, buffers resizing);
//   · REMEMBERED per computer and GPU (localStorage 'infra-gd-autoq', keyed by the WebGL renderer string and the target):
//     the next match starts at the preset found last time; another GPU starts again from the detected preset.
// Nothing here runs per frame except frame(ms) (two adds and a compare). A preset the player picked by hand is never
// touched (gd-preset.js resolveGdPreset reads the override only under Auto).
export const AUTO_ORDER = Object.freeze(['Lowest', 'Very Low', 'Low', 'Medium', 'High', 'Ultra']);
export const AUTOQ = Object.freeze({ win: 4000, downWins: 2, miss: .9, severe: .75, lateK: 1.5, lateFrac: .1, clean: .97, cleanFrac: .02, upClean: 60000, trial: 30000, settle: 6000, backoff: 300000, backoffMax: 3600000, forgive: 600000, applyWait: 20000, gpuShare: .6 });
export const FPS_TARGETS = Object.freeze([60, 75, 90, 120, 144, 165, 240]);
export const FPS_TARGET_DEFAULT = 60;
export const AUTOQ_KEY = 'infra-gd-autoq';
// The controller in use (app.js) for Settings to show: { q: the controller, target: the effective target, on: Auto in use }.
export const AUTOQ_LIVE = { q: null, target: FPS_TARGET_DEFAULT, on: false };
export const targetOf = p => { const t = Math.round(+p?.gdFpsTarget); return Number.isFinite(t) && t >= 30 && t <= 1000 ? t : FPS_TARGET_DEFAULT; };
// The target the controller holds: the player's, never above the frame rate limit (0 = every refresh) nor the display.
export function effectiveTarget(target, cap, hz) {
  let t = +target || FPS_TARGET_DEFAULT; if (+cap > 0) t = Math.min(t, +cap); if (+hz > 0) t = Math.min(t, Math.round(+hz)); return Math.max(30, t);
}
const memLoad = st => { try { const d = JSON.parse(st?.getItem(AUTOQ_KEY) || 'null'); return d && typeof d === 'object' ? d : null; } catch { return null; } };
const memSave = (st, d) => { try { st?.setItem(AUTOQ_KEY, JSON.stringify(d)); } catch {} };

// opts: { gpu (renderer string), storage (localStorage-like), clock (wall ms; the backoff), times (AUTOQ overrides: tests) }
export function createAutoQuality({ gpu = '', storage = globalThis.localStorage, clock = () => Date.now(), times = null } = {}) {
  const K = { ...AUTOQ, ...(times || {}) };
  let mem = memLoad(storage); if (!mem || mem.gpu !== String(gpu)) mem = { gpu: String(gpu), t: {} };
  let target = 0, rec = null, lo = 0, hi = AUTO_ORDER.length - 1;
  let n = 0, sum = 0, late = 0, lateMs = 25, missRun = 0, cleanMs = 0, heldMs = 0, trial = null, settle = K.settle, pending = null, pendingAt = 0;
  const st = { preset: null, target: 0, fps: 0, lateFrac: 0, state: 'measuring', pending: null, why: '', windows: 0, changes: [] };
  const recOf = t => (mem.t[t] ||= { preset: null, fails: {} });
  const resetWin = () => { n = 0; sum = 0; late = 0; };
  const blocked = (name, now) => { const f = rec.fails[name]; if (!f) return false; const wait = Math.min(K.backoffMax, K.backoff * 2 ** Math.max(0, f[0] - 1)); return now - f[1] < wait; };
  const ask = (to, why, now = false) => { if (!to || to === st.preset || pending?.to === to) return; pending = { to, why, now }; pendingAt = clock(); st.pending = to; st.why = why; };
  const api = {
    // The preset Auto draws with: the one found for this target, else the detected one (null: none yet — gd-preset's own).
    get preset() { return rec?.preset || null; },
    status: st, K,
    // Called with the live inputs before tick(): the effective target, the detected preset (where Auto starts), the
    // lowest / highest preset Auto may use (a software renderer: Very Low only).
    configure({ target: t, detected = 'Medium', min = 'Very Low', max = 'Ultra' } = {}) {
      t = Math.round(+t) || FPS_TARGET_DEFAULT; lo = Math.max(0, AUTO_ORDER.indexOf(min)); hi = Math.max(lo, AUTO_ORDER.indexOf(max) < 0 ? AUTO_ORDER.length - 1 : AUTO_ORDER.indexOf(max));
      if (t !== target) { target = t; rec = recOf(t); missRun = 0; cleanMs = 0; trial = null; pending = null; st.pending = null; settle = K.settle; resetWin(); lateMs = K.lateK * 1000 / t; }
      if (!rec.preset || !AUTO_ORDER.includes(rec.preset)) st.preset = AUTO_ORDER.includes(detected) ? detected : 'Medium'; else st.preset = rec.preset;
      const i = AUTO_ORDER.indexOf(st.preset); if (i < lo || i > hi) st.preset = AUTO_ORDER[Math.min(hi, Math.max(lo, i))];
      st.target = t; return st.preset;
    },
    // Every drawn frame of a measured match (ms between drawn frames).
    frame(ms) { if (!(ms > 0) || ms > 1000) return; n++; sum += ms; if (ms > lateMs) late++; },
    // Twice a second: measuring = a GD match is drawn at a frame cap at or above the target (no loading card, window in front);
    // safe = a quiet moment to switch; atCeiling = the dynamic resolution has not stepped down; gpuMs = the GPU's ms a frame
    // (null: no timer). Returns the preset to switch to now, or null.
    tick({ measuring = true, safe = false, atCeiling = true, gpuMs = null } = {}) {
      if (!rec) return null;
      if (!measuring) { resetWin(); settle = K.settle; st.state = 'paused'; }
      else if (sum >= K.win - 1) {
        const fps = n * 1000 / sum, lf = late / n, dur = sum; resetWin(); st.windows++;
        if (settle > 0) { settle -= dur; st.state = 'settling'; }
        else {
          st.fps = +fps.toFixed(1); st.lateFrac = +lf.toFixed(3);
          const cur = AUTO_ORDER.indexOf(st.preset), miss = fps < target * K.miss || lf > K.lateFrac, severe = fps < target * K.severe;
          const clean = fps >= target * K.clean && lf <= K.cleanFrac;
          if (miss) {
            missRun++; cleanMs = 0; heldMs = 0; st.state = 'missing';
            if (pending && AUTO_ORDER.indexOf(pending.to) > cur) { pending = null; st.pending = null; }   // (a step up asked for, then a miss: not taken)
            if ((trial || missRun >= K.downWins || severe) && cur > lo && !pending) {
              const f = rec.fails[st.preset] || [0, 0]; rec.fails[st.preset] = [f[0] + 1, clock()];
              ask(AUTO_ORDER[cur - 1], trial ? 'trial missed' : severe ? 'far under target' : 'under target', !!trial); trial = null;   // (b12 heat: a missed trial goes back at once, not at the next quiet moment — the preset it returns to was drawn a moment ago, its programs are built: no hitch; waiting up to 20 s was 20 s at 40–50 fps every trial on a laptop that has heated since it last held it — tests/gd-autoq-heat.mjs)
            }
          } else if (clean) {
            missRun = 0; cleanMs += dur; st.state = 'holding';
            if (trial && (trial.ms += dur) >= K.trial) { trial = null; memSave(storage, mem); }
            // (review: a passed trial keeps the preset's failure count — clearing it there let a machine that holds a preset
            // in calm play but misses in fights cycle up / down every ~6 min forever; the count is forgiven only after
            // 10 min held at that preset without a miss, so repeated failures keep doubling the block up to 1 h)
            else if (!trial && rec.fails[st.preset] && (heldMs += dur) >= K.forgive) { delete rec.fails[st.preset]; heldMs = 0; memSave(storage, mem); }
            const gpuOk = !(gpuMs > 0) || gpuMs < K.gpuShare * 1000 / target;
            if (!trial && !pending && cleanMs >= K.upClean && atCeiling && gpuOk && cur < hi && !blocked(AUTO_ORDER[cur + 1], clock())) ask(AUTO_ORDER[cur + 1], 'headroom');
          } else { missRun = 0; st.state = 'near target'; }
        }
      }
      if (pending && (safe || pending.now || clock() - pendingAt >= K.applyWait)) {
        const from = st.preset, to = pending.to, up = AUTO_ORDER.indexOf(to) > AUTO_ORDER.indexOf(from);
        rec.preset = to; st.preset = to; st.changes.push({ from, to, why: pending.why, at: clock() }); if (st.changes.length > 20) st.changes.shift();
        pending = null; st.pending = null; trial = up ? { ms: 0 } : null; missRun = 0; cleanMs = 0; heldMs = 0; settle = K.settle; resetWin(); memSave(storage, mem);
        return to;
      }
      return null;
    },
    // Forget what was found (Settings: "Measure again").
    reset() { mem = { gpu: String(gpu), t: {} }; memSave(storage, mem); const t = target; target = 0; if (t) api.configure({ target: t }); },
  };
  return api;
}
