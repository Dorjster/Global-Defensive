// b12 heat — Settings → Video → Graphics quality "Auto" on a laptop that slows as it heats (the owner's fanless M3 Air:
// "after 2 matches my laptop going hot and max fps is 30"; "every computer should get 60fps no matter what the spec and
// hotness"). gd-auto-quality.js played through 40 minutes of freeze-0 rounds (60 s of fight, 7 s round end = the quiet
// moment) on machines whose frames per second at each preset fall as they warm up (× 1 → × 1/1.6 over 10 minutes, then
// held: a throttled chip stays throttled), drawn on a 60 Hz display (a frame that misses its refresh shows 33.3 ms).
// Checked: Auto comes down to a preset that holds 60 once hot; it does not climb back into a preset that overheats more
// than a few times (no thrash: every failed trial doubles that preset's block, 5 min → 1 h); the last 15 minutes hold
// ≥ 57 fps; a cool machine with headroom is left alone; and a laptop cooling down again (heat gone at minute 25) earns the
// better preset back within the 40 minutes. OURS (CS2 has no automatic quality: its presets are fixed).
//   node tests/gd-autoq-heat.mjs
import { createAutoQuality, AUTO_ORDER } from '../dist/gd-auto-quality.js';
let n = 0, bad = 0; const check = (name, ok, detail = '') => { n++; if (!ok) bad++; if (!ok || process.env.V) console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? ' · ' + detail : '')); };
const mem = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };
// cap: the frames per second each preset reaches cool (uncapped); heat(t): the slowdown factor at t ms
function play({ cap, heat = () => 1, minutes = 40, start = 'Medium', seed = 7 }) {
  let t = 0, rnd = seed; const r = () => (rnd = rnd * 16807 % 2147483647) / 2147483647;
  const q = createAutoQuality({ gpu: 'test GPU', storage: mem(), clock: () => t }); q.configure({ target: 60, detected: start });
  const perMin = [], changes = []; let preset = q.status.preset, fr = 0, frT = 0;
  for (let round = 0; t < minutes * 60000; round++) for (const [phase, secs] of [['live', 60], ['over', 7]]) for (let s = 0; s < secs * 2; s++) {
    const fpsNow = Math.min(60, cap[preset] / heat(t) * (phase === 'live' ? 1 : 1.25) * (1 + (r() - .5) * .06));   // (quiet moments lighter)
    // 0.5 s of frames on a 60 Hz display: a share p at 33.3 ms (missed a refresh), the rest 16.7, averaging fpsNow
    const p = Math.max(0, Math.min(1, (1000 / Math.max(30, fpsNow) - 16.67) / 16.67));
    let ms = 0; while (ms < 500) { const d = r() < p ? 33.33 : 16.67; q.frame(d); ms += d; fr++; frT += d; }
    t += 500; const to = q.tick({ measuring: true, safe: phase === 'over', atCeiling: true, gpuMs: null });
    if (to) { changes.push([+(t / 60000).toFixed(1), preset, to]); preset = to; }
    if (t % 60000 === 0) { perMin.push(+(1000 * fr / frT).toFixed(1)); fr = frT = 0; }
  }
  return { perMin, changes, preset, show: changes.map(c => c[0] + 'm ' + c[1] + '→' + c[2]).join(', ') };
}
const warm = (k, mins = 10) => t => 1 + Math.min(1, t / (mins * 60000)) * (k - 1);
const CAPS = {
  m3: { 'Very Low': 190, Low: 150, Medium: 100, High: 75, Ultra: 50 },     // a fanless M3 at 1470×956 Retina (soak-like): High holds 60 cool, not hot (47)
  iris: { 'Very Low': 120, Low: 92, Medium: 64, High: 40, Ultra: 28 },     // a weak integrated GPU (Iris Xe-like)
  dgpu: { 'Very Low': 400, Low: 330, Medium: 250, High: 180, Ultra: 130 }  // a desktop card: headroom everywhere
};
{ const a = play({ cap: CAPS.m3, heat: warm(1.6) }), last = a.perMin.slice(-15);
  check('fanless M3, 60 % slower when hot: Auto settles on a preset that holds 60 — the last 15 min ≥ 57 fps', last.every(f => f >= 57), 'fps/min ' + a.perMin.join(' ') + ' · ' + a.show);
  const ups = a.changes.filter(c => AUTO_ORDER.indexOf(c[2]) > AUTO_ORDER.indexOf(c[1])).map(c => c[0]), gaps = ups.slice(1).map((u, i) => u - ups[i]);
  check('fanless M3: no thrash — at most 5 tries of a better preset in 40 min, each wait at least as long as the last (the block doubles)', ups.length <= 5 && gaps.every((g, i) => !i || g >= gaps[i - 1] * .9), a.show + ' · gaps ' + gaps.map(g => g.toFixed(1)).join(' '));
  check('fanless M3: hot from minute 10 on, ≥ 59 fps median over those minutes', [...a.perMin.slice(10)].sort((x, y) => x - y)[Math.floor(a.perMin.slice(10).length / 2)] >= 59); }
{ const a = play({ cap: CAPS.iris, heat: warm(1.3), start: 'Medium' }), last = a.perMin.slice(-15);
  check('weak integrated GPU that also heats (× 1/1.3): last 15 min ≥ 57 fps, ≤ 8 changes in 40 min', last.every(f => f >= 57) && a.changes.length <= 8, 'fps/min ' + a.perMin.join(' ') + ' · ' + a.show + ' · ends ' + a.preset); }
{ const a = play({ cap: CAPS.dgpu, start: 'High' });
  check('a desktop card with headroom, no heat: climbs to Ultra and stays (≥ 57 fps every minute after the climb)', a.preset === 'Ultra' && a.perMin.slice(5).every(f => f >= 57), a.show); }
{ const cool = t => t < 25 * 60000 ? warm(1.6)(t) : 1;   // (heat gone at minute 25: the laptop plugged into a cooler room / a fan)
  const a = play({ cap: CAPS.m3, heat: cool, minutes: 45 });
  const hotP = a.changes.filter(c => c[0] <= 25).at(-1)?.[2], endI = AUTO_ORDER.indexOf(a.preset);
  check('cooled down at minute 25: the better preset earned back by minute 45 (≥ one step above the hot one)', hotP && endI > AUTO_ORDER.indexOf(hotP), a.show + ' · ends ' + a.preset); }
console.log((bad ? 'FAIL' : 'PASS') + ': gd-autoq-heat · ' + (n - bad) + '/' + n + ' checks (Auto graphics on heating laptops: settles, holds 60, no thrash)');
process.exit(bad ? 1 : 0);
