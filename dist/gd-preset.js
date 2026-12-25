// Global Defensive graphics presets for computers without a graphics card (v53 stage 6, spec §5). GD only: other modes
// keep their own "Graphics mode" (preferences.graphics) exactly as before.
//
// DETECTION (first start of Global Defensive, once per computer, stored under localStorage 'infra-gd-device'):
//   1. the WebGL renderer string (WEBGL_debug_renderer_info → UNMASKED_RENDERER_WEBGL, e.g. "ANGLE (Intel, Intel(R) UHD
//      Graphics 620 Direct3D11 vs_5_0 ps_5_0, D3D11)") → a tier: 'software' (SwiftShader, llvmpipe, Microsoft Basic
//      Render Driver), 'integrated' (Intel HD / UHD / Iris / Arc iGPU, AMD Radeon Graphics / Vega APUs, Apple M-series,
//      phone GPUs) or 'dedicated' (NVIDIA, AMD Radeon RX / Pro, Intel Arc A-series) — classifyRenderer();
//   2. a 2-second render probe (runProbe: a small offscreen canvas of its own — the game's renderer and its state are
//      never touched — drawing a fixed fill-rate shader, timed with a 1-pixel readPixels after each batch) → ms per
//      1920×1080-sized pass;
//   3. tier + probe → the preset (presetFor): dedicated → High, integrated → Medium (Apple M Pro / Max / Ultra) or Low (every
//      other integrated chip since b6 PERF — see RE_IGPU_STRONG — or a slow probe), software → Very Low. A probe slower than its tier expects moves one step down (never up:
//      a masked renderer string, "unknown", is placed by the probe alone).
// The probe's thresholds are ESTIMATES: measured here only on an Apple M3 (Metal) and on SwiftShader (this Mac's CPU),
// the integrated classes placed between them by their published FP32 throughput (M3 10-core ≈ 3.6 TFLOPS, Iris Xe 96 EU
// ≈ 2.1, Radeon Vega 8 ≈ 1.1, UHD 620 ≈ 0.4). Not calibrated on real Windows hardware (none here) — see UPDATE-v53.0.md.
//
// SETTINGS (Settings → Graphics in a GD match): "Graphics preset" Auto (the detected one, shown) or a fixed one —
// preferences.gdPreset ('auto' | 'Ultra' | 'High' | 'Medium' | 'Low' | 'Very Low'). A computer that already had High or
// Ultra saved before v53 (the user's Mac) keeps it as its GD preset until changed (resolveGdPreset, keptGraphics).
//
// THE PRESETS (GD_PRESETS; spec §5.2 for Low / Very Low). `base` is the Graphics mode every existing GD module already
// reads (shadows, glow, smoke march, particle detail, fire, ragdoll cap, sun shadows): Very Low runs as Low there, plus:
//   scale      render scale of the screen's pixels (× the 1080p pixel cap below), the dynamic resolution's start; floor its
//              lowest step (Low 0.8 → 0.6, Very Low 0.6 → 0.5); High and up keep v52's own sizing (scale null)
//   fps        the dynamic resolution's target (what it scales the picture to hold): 60, 30 on a software renderer
//              (Very Low) — not a frame rate cap: the cap is the player's (player-preferences.js fpsCap, 60 minimum)
//   sharpen    the sharpen pass (gd-sharpen.js) on the upscaled picture — Low / Very Low on a GPU; on software: no post at all
//   hudBlur    the HUD's backdrop blur (CS2's hudWorldBlur gaussian(2,2,2) behind the kill tally, alerts, round banner):
//              Medium and up; Low / Very Low a flat rgba(0,0,0,.627) fill (= brightness .373) — batch B measured the
//              always-on blur at ~4 fps at 4× CPU
//   texCap     the largest model texture (CS2 guns, agents, gloves — and the CS2 look's own pictures, imported at up to 2048
//              since GD 1.1: cs2-render.js mapTexCap), mip-mapped
//   lodM       metres past which remote agents animate at half rate (gd-anim-lod.js); 0 = v52's rule (160 units). Only
//              the animation rate: no simpler material or mesh exists yet past it (UPDATE-v53.0.md, partial)
//   decals     bullet-hole decals kept (gd-impacts.js pool DECAL_N = 128; a cap below it reuses the ring sooner)
//   ragdolls   active ragdolls (gd-ragdoll.js CAP / CAP_LOW: base 'Low' → 4)
//   voices     sound voices at once (gd-sounds.js VOICES 40; Low / Very Low 24)
//   radarHz    radar redraws a second (0 = every frame). b13 radar: 0 on every preset — at 15 a second the radar
//              stepped (the map's turn and every icon), which the owner saw as lag; a frame of it costs ~0.1–0.3 ms
//   draws      the draw-call budget of a full 10-player fight (tests/gd-low-preset.mjs; < 400 on Low)
//   bloom      (v53 LOOK) the map's own CS2 bloom (its .vpost CBloomLayer, gd-exposure.js / graphics.js): Medium and up
//   ssao       (v53 LOOK) screen-space ambient occlusion at half resolution (gd-ssao.js): High and Ultra only (spec §4.1)
//   lightCap   (GD 1.1 maps) the CS2 look's baked light map and sun mask, px (cs2-render.js capMapTextures; 0 = as imported,
//              8192 — CS2's own): Low 4096 (a quarter of the memory: Dust II's 341 MB light map → ~85 MB, the sun mask 64 → 16
//              MB — integrated GPUs share that bandwidth with everything else), Very Low 2048; Medium 8192 (= as imported)
//   mapLow     (GD 1.1 maps) the look's light geometry (models.maps.<id>.low: ~500k triangles, 512 px, no normal maps —
//              tools/maps/cs2-look/look_all.sh) when the import has it: Low and Very Low; Medium and up draw the full one
//   fpCap      (3b) your own first-person sets' pictures (gun, knife, its CS2 ORM) for what you carry, px: Ultra / High /
//              Medium 2048 (CS2's own), Low 1024, Very Low 512 — fp-view.js promoteFP, one texture a frame under the skin
//              gate; the CS2 arms and gloves the same (they are always in view)
//   fpStandby  (3b) every other set's pictures until you carry it (all 53 sets at 2048 were ~1.8 GB of VRAM — over a 2 GB
//              laptop's whole card): Ultra / High 512, Medium and below 256; promoted when bought or picked up, demoted
//              when dropped (outside live rounds)
//   armsCap    (3b) the CS2 arms', sleeves' and gloves' pictures (always in view, but 15+ of them — both sides' gloves,
//              sleeves and bare arms, one shader for both): Ultra / High 2048, Medium 1024, Low / Very Low 512 — as
//              before 3b on Medium and below (15 at 2048 are ~340 MB with mips on their own: more than every carried gun
//              together on Medium; Low stays where it was)
//   tiles      (GD 1.1 maps) the look's map-wide merged world meshes cut into at most this many ~40 m squares
//              (cs2-render.js tileMesh) so the frustum skips what is behind the camera: 9 on every preset. (Low / Very Low
//              were 0 — kept whole for Low's draw-call budget, < 400 — until 1.9.5: since b15 a mesh's tiles are ONE draw
//              whose range is the tiles in view (tileSpan), so tiles cost no draw, and Low's light geometry is not small
//              on every map: Inferno's is 2.65 M triangles, all of them sent every frame whichever way you looked.)
// (CS2's auto exposure, gd-exposure.js, runs on every preset with a composer — all GPU presets; not on a software renderer.)
//
// RUNTIME: app.js calls setGdPresetNow(name) whenever the preset or the match changes; modules read gdPresetNow() (a
// frozen table row: nothing made per frame). body.gd-lo is set on Low / Very Low (the HUD's blur rule below).

export const IS_WINDOWS = /Windows/.test(globalThis.navigator?.userAgent || '');   // (1.9.9: Windows-only preset rules — Lowest, windowsAuto)
export const PRESET_NAMES = Object.freeze(['Ultra', 'High', 'Medium', 'Low', 'Very Low', 'Lowest']);
// 1.9.9 'Lowest' (offered on Windows only — presetsFor): under Very Low for office laptops whose Intel graphics sat at 100 %
// on Low (the owner's Latitude 5550): half the picture's size (down to 40 %), no sharpen pass (no composer at all: one
// full-screen half-float pass less), the smallest textures, fewest decals and ragdolls. Runs as Low everywhere `base` is read.
export const presetsFor = (win = IS_WINDOWS) => win ? PRESET_NAMES : PRESET_NAMES.filter(n => n !== 'Lowest');
const row = o => Object.freeze(o);
// 1.9.13 — Medium on Windows (the owner: "medium should achieve 60fps … no matter what"; their Latitude 5550, Intel graphics):
// the same Medium (full map, live sun shadows, bloom) with the costs that buy least on screen taken off. The HUD's backdrop
// blur becomes Low's flat fill (batch B: ~4 fps), the map's baked light pictures cap at 4096 (8192 on Dust II: a quarter of
// the light map's memory and bandwidth), and the
// dynamic resolution may step down to 0.6 of the pixels to hold 60 (macOS Medium: its own floor). The Mac keeps Medium as it was.
// 1.9.14 — the floor alone never acted: Medium sized itself on its own path (app.js mediumOn: 100 / 90 / 80 % of its pixels,
// only between rounds), so 1.9.13's Windows Medium still drew nearly full size (the owner, Latitude: 40 fps, worse than
// 1.9.12). Windows Medium now sizes like Low, which holds 60 there: 0.8 of the screen's pixels (capped at 1080p's count),
// sharpened, the dynamic resolution stepping down to 0.6 at quiet moments. And the map's Windows Medium look (mapMid:
// cs2-render.js lookFile): the owner's Dust II log — 37 fps on open ground, CPU 7.1 ms, half size 41, the empty scene 60 —
// is the full look's 3M triangles on the Intel chip; Mirage's full look (1.23M) holds 60 there ("make all maps like mirage").
// The mid look is each map cut to Mirage's count with the full look's pictures and normal maps. Shadows, bloom stay.
export const windowsMedium = (r, win = IS_WINDOWS) => win ? row({ ...r, hudBlur: false, scale: .8, floor: .6, sharpen: true, lightCap: 4096, mapMid: true }) : r;
export const GD_PRESETS = Object.freeze({
  Ultra: row({ name: 'Ultra', base: 'Ultra', scale: null, floor: null, fps: 60, dynRes: false, sharpen: false, hudBlur: true, texCap: 0, lodM: 0, decals: 128, ragdolls: 10, voices: 40, radarHz: 0, draws: 0, bloom: true, ssao: true, lightCap: 0, mapLow: false, tiles: 9, fpCap: 2048, fpStandby: 512, armsCap: 2048 }),
  High: row({ name: 'High', base: 'High', scale: null, floor: null, fps: 60, dynRes: false, sharpen: false, hudBlur: true, texCap: 0, lodM: 0, decals: 128, ragdolls: 10, voices: 40, radarHz: 0, draws: 0, bloom: true, ssao: true, lightCap: 0, mapLow: false, tiles: 9, fpCap: 2048, fpStandby: 512, armsCap: 2048 }),
  Medium: windowsMedium(row({ name: 'Medium', base: 'Medium', scale: null, floor: null, fps: 60, dynRes: true, sharpen: false, hudBlur: true, texCap: 0, lodM: 0, decals: 128, ragdolls: 10, voices: 40, radarHz: 0, draws: 0, bloom: true, ssao: false, lightCap: 8192, mapLow: false, tiles: 9, fpCap: 2048, fpStandby: 256, armsCap: 1024 })),
  Low: row({ name: 'Low', base: 'Low', scale: .8, floor: .6, fps: 60, dynRes: true, sharpen: true, hudBlur: false, texCap: 1024, lodM: 15, decals: 64, ragdolls: 4, voices: 24, radarHz: 0, draws: 400, bloom: false, ssao: false, lightCap: 4096, mapLow: true, tiles: 9, fpCap: 1024, fpStandby: 256, armsCap: 512 }),
  Lowest: row({ name: 'Lowest', base: 'Low', scale: .5, floor: .4, fps: 60, dynRes: true, sharpen: false, post: false, hudBlur: false, texCap: 256, lodM: 15, decals: 16, ragdolls: 2, voices: 24, radarHz: 0, draws: 400, bloom: false, ssao: false, lightCap: 2048, mapLow: true, tiles: 9, fpCap: 512, fpStandby: 256, armsCap: 512 }),
  'Very Low': row({ name: 'Very Low', base: 'Low', scale: .6, floor: .5, fps: 60, dynRes: true, sharpen: true, hudBlur: false, texCap: 512, lodM: 15, decals: 32, ragdolls: 4, voices: 24, radarHz: 0, draws: 400, bloom: false, ssao: false, lightCap: 2048, mapLow: true, tiles: 9, fpCap: 512, fpStandby: 256, armsCap: 512 }),
});
// The render scale is of the screen's own pixels, but never more than a 1080p screen's (a Retina laptop on Low would
// otherwise draw 2.6 Mpx × 0.8): Low on a 1920×1080 display at 150 % Windows scaling draws 1536 × 864. And never more
// than Medium's own pixel-ratio ceiling (app.js graphicsCeiling: 1.5) — in a small window on a 2× screen the 1080p cap
// alone let Low (2 × .8 = 1.6) draw more pixels than Medium (1.5) (review).
export const LOW_PIXEL_CAP = 1920 * 1080, MEDIUM_RATIO = 1.5;
// (b11 PERF; 1.9.5 sizing: 1.6 M now — see MEDIUM_STEPS below) Medium's pixel budget through its composer (app.js graphicsCeiling): was a 1080p screen's pixels (v52's 2.8 M,
// High's). Measured (gd-plans/b11/graphics/perf.md, the reference M3 MacBook Air at 1470×956 @ 2, a 10-player fight on
// the CS2 maps): at 2.8 M px (ratio 1.41) the GPU had no headroom once the laptop was warm — the dynamic resolution fell to
// ratio 1.0 – 0.75 in fights with frames over 33 ms; at 1080p's pixels (ratio 1.21 there: 1786×1161, still more than a
// 1080p screen's height) it holds 60. A 1920×1080 screen at 1× is unchanged (ratio 1); High and Ultra keep theirs.
export const MEDIUM_PIXEL_BUDGET = 1.6e6;
// (1.9.5 sizing — the owner: "good details on medium with 60 fps"; soft as CS2 is fine, blocky is not) The budget is 1.6 M
// pixels (was a 1080p screen's 2.07 M), the dynamic resolution has three sizes — the ceiling, 90 % and 80 % of it
// (MEDIUM_STEPS, of the pixel ratio) — and none is ever under ONE buffer pixel per CSS pixel of the picture's box on either
// axis (the floor): below that the browser's upscale shows blocks. Where the budget is under the floor, the floor wins
// (a 1920×1080 screen at 1×: 2.07 M, one size, no dynamic resolution). The sizes change only at a round's boundary
// (frame-gate.js createRoundScaler, app.js scaleResolution).
export const MEDIUM_STEPS = Object.freeze([1, .9, .8]);
const up4 = v => Math.ceil(v * 1e4 - 1e-6) / 1e4, down4 = v => Math.floor(v * 1e4 + 1e-6) / 1e4;   // (a ratio to 4 places: the floor up, the ceiling down — three.js sizes the buffer floor(size × ratio), and 2048 × (1470 / 2048) is 1469.99…)
// GD Medium's picture sizes, pure (tests/gd-medium-sizing.mjs). In: cssW × cssH — the picture's box in CSS pixels (the
// window; with black bars the box inside them: gd-display.js layout w × h); dpr — the display's device pixel ratio;
// resW × resH — the chosen Resolution (Settings → Video; 0 / null: Auto, the box itself); budget (pixels); steps (of the
// ceiling, largest first); step (index into the sizes that are left); resScale (the Resolution scale setting: under 1 the
// player asked for fewer pixels — ceiling and floor both go with it; over 1 the ceiling alone).
//  · Auto resolution: three.js draws box × ratio. Ceiling ratio = min(dpr, MEDIUM_RATIO, √(budget / box pixels)); floor
//    ratio = min(1, dpr) — 1 CSS px.
//  · A chosen resolution: three.js draws resolution × ratio and the page scales it over the box (app.js resize: the canvas
//    is 100 % of the box, stretched or not). Ceiling ratio = min(1, √(budget / resolution pixels)) — the same budget; floor
//    ratio = min(1, max(cssW / resW, cssH / resH)): the box's CSS pixels on the axis that needs most (stretched 4:3 on a
//    wider screen: across), but never more than the chosen resolution's own pixels (a resolution under the box is the
//    player's choice: its 1 : 1 is the floor and the ceiling).
// Out (the same object each call when `out` is given; nothing made per call then): chosen, baseW / baseH (what the ratio
// multiplies), ceil / floor (ratios), ratios (the sizes left after the floor, largest first, no doubles: ratios[0] is the
// ceiling exactly), step, pixelRatio (ratios[step] — renderer.setPixelRatio), scale (pixelRatio / ceil), ceilW / ceilH,
// floorW / floorH, bufW / bufH (drawing buffer pixels at the step), mpx (bufW × bufH / 1e6), perCssX / perCssY (buffer
// pixels per CSS pixel of the box on each axis: ≥ 1 unless a chosen resolution is under the box), underFloor (the budget's
// ceiling was under the floor: the floor is the only size).
export function mediumSizing({ cssW, cssH, dpr = 1, resW = 0, resH = 0, budget = MEDIUM_PIXEL_BUDGET, steps = MEDIUM_STEPS, step = 0, resScale = 1 } = {}, out = {}) {
  cssW = Math.max(1, +cssW || 1); cssH = Math.max(1, +cssH || 1); dpr = +dpr > 0 ? +dpr : 1; const k = +resScale > 0 ? +resScale : 1;
  const chosen = resW > 0 && resH > 0, bw = chosen ? resW : cssW, bh = chosen ? resH : cssH, fit = Math.sqrt(budget / (bw * bh));
  const ceil0 = down4((chosen ? Math.min(1, fit) : Math.min(dpr, MEDIUM_RATIO, fit)) * k), floor = up4((chosen ? Math.min(1, Math.max(cssW / bw, cssH / bh)) : Math.min(1, dpr)) * Math.min(1, k)), ceil = Math.max(floor, ceil0);
  const R = out.ratios || (out.ratios = []); R.length = 0; for (let i = 0; i < steps.length; i++) { const r = i === 0 || steps[i] >= 1 ? ceil : Math.max(floor, ceil * steps[i]); if (!R.length || r < R[R.length - 1] - 1e-6) R.push(r); }
  if (!R.length) R.push(ceil); const st = Math.max(0, Math.min(R.length - 1, step | 0)), pr = R[st], px = v => Math.floor(v + 1e-6);
  out.chosen = chosen; out.baseW = bw; out.baseH = bh; out.ceil = ceil; out.floor = floor; out.step = st; out.pixelRatio = pr; out.scale = pr / ceil;
  out.ceilW = px(bw * ceil); out.ceilH = px(bh * ceil); out.floorW = px(bw * floor); out.floorH = px(bh * floor); out.bufW = px(bw * pr); out.bufH = px(bh * pr);
  out.mpx = out.bufW * out.bufH / 1e6; out.perCssX = out.bufW / cssW; out.perCssY = out.bufH / cssH; out.underFloor = ceil0 < floor - 1e-6; return out;
}
// What the software tier changes on top of its preset: the dynamic resolution's 30 fps target (not a frame rate cap — the
// frame rate limit stays the player's, 60 minimum), no post-processing at all (no sharpen).
export const SOFTWARE = Object.freeze({ fps: 30, sharpen: false });

// ── 1. The renderer string → a tier ──
const RE_SOFTWARE = /swiftshader|llvmpipe|softpipe|lavapipe|basic render|microsoft basic|\bsoftware\b|mesa offscreen|gdi generic/i;
// AMD's APUs first (their names carry "RX" / "Vega" like the cards: "AMD Radeon(TM) RX Vega 10 Graphics", "Radeon(TM) Vega 8
// Graphics", "AMD Radeon(TM) Graphics", "AMD Radeon 780M Graphics"): "… Graphics" after the model is the integrated part.
const RE_APU = /radeon\(tm\)\s*graphics|radeon graphics|vega\s*\d+\s*graphics|radeon(\(tm\))?\s*\d{3}m\b|radeon\(tm\)\s*r[2-7]\b/i;
const RE_DEDICATED = /nvidia|geforce|quadro|\brtx\b|\bgtx\b|tesla|radeon\s*(\(tm\)\s*)?(rx|pro|r9|hd\s*[5-8]\d{3}|vii)|firepro|arc\(tm\)\s*a\d{3}|\barc\s*a\d{3}/i;
const RE_INTEGRATED = /intel|iris|uhd|hd graphics|apple|mali|adreno|powervr|videocore|tegra/i;
// Integrated chips this game expects to hold Medium at 60 fps in a 10-player fight on a CS2 map: only Apple's Pro / Max /
// Ultra chips (2–6× a base M-series GPU). b6 PERF, measured (tests/browser/gd-perf-stress.mjs, the reference M3 MacBook Air,
// 1470×956 @ 2, Dust II, AC power): Medium 30–55 fps in combat (ratio 1.5 → 0.9, frames over 33 ms every second), Low a
// steady 60 (no frame over 18 ms) — and an Iris Xe (~0.6× an M3) or a Radeon 680M / 780M (≈ an M3) cannot do better than
// the M3. So every other integrated chip starts at Low (the dynamic resolution then holds 60); Medium stays one click away.
// (Before b6: Iris Xe / Plus / Pro, Arc iGPU, Radeon 6x0M–8x0M and every Apple chip → Medium.) Confidence: measured on the
// M3 only; the others placed by their published GPU throughput.
const RE_IGPU_STRONG = /apple\s*m\d+\s*(pro|max|ultra)\b/i;
// The auto rule's version, stored with a detection (device.rule): a record from an older rule that says Medium for an
// integrated chip this rule starts at Low reads as Low (no new probe; nothing else changed) — a v53–b5 M3 Mac gets Low.
export const AUTO_RULE = 2;
export function classifyRenderer(s) {
  const r = String(s || '');
  if (!r.trim() || /^(webkit webgl|unknown|angle)$/i.test(r.trim())) return { tier: 'unknown', strong: false };
  if (RE_SOFTWARE.test(r)) return { tier: 'software', strong: false };
  if (RE_APU.test(r)) return { tier: 'integrated', strong: RE_IGPU_STRONG.test(r) };
  if (RE_DEDICATED.test(r)) return { tier: 'dedicated', strong: true };
  if (RE_INTEGRATED.test(r)) return { tier: 'integrated', strong: RE_IGPU_STRONG.test(r) };
  return { tier: 'unknown', strong: false };
}

// ── 2. The probe's thresholds (ms per 1920×1080-sized pass of the probe shader; estimates — see the top) ──
// Measured here (tests/browser/gd-presets.mjs, 2026-11-04, the device record it prints): Apple M3 (10-core GPU) through ANGLE →
// Metal 0.25–0.43 ms in six runs; SwiftShader (--use-angle=swiftshader on the M3's CPU) 680 ms.
export const PROBE_REF = Object.freeze({ m3: 0.3, swiftshader: 680 });
// A pass slower than these (estimates from the M3's 0.3 ms × the throughput ratios above, × 2 for margin): High is too much
// past 0.6 ms (a GPU at half an M3), Medium past 1.1 ms (Iris Xe ≈ 0.3 × 3.6 / 2.1 ≈ 0.5 ms), Low past 5.5 ms (UHD 620 ≈ 0.3 ×
// 3.6 / 0.4 ≈ 2.7 ms) — past that only a software-class renderer is left: Very Low.
export const PROBE_MS = Object.freeze({ high: .6, medium: 1.1, low: 5.5 });
// tier (+ strong: an Iris Xe-class name) and the probe's ms (null: none) → a preset name
export function presetFor(tier, probeMs = null, strong = false) {
  const p = Number.isFinite(probeMs) && probeMs > 0 ? probeMs : null;
  if (tier === 'software') return 'Very Low';
  const byProbe = p === null ? null : p <= PROBE_MS.high ? 'High' : p <= PROBE_MS.medium ? 'Medium' : p <= PROBE_MS.low ? 'Low' : 'Very Low';
  const named = tier === 'dedicated' ? 'High' : tier === 'integrated' ? (strong ? 'Medium' : 'Low') : null;
  if (named === null) return byProbe || 'Medium';                       // unknown name: the probe alone (no probe: Medium, v52's default)
  if (byProbe === null) return named;
  return PRESET_NAMES.indexOf(byProbe) > PRESET_NAMES.indexOf(named) ? byProbe : named;   // (the probe only moves down)
}

// ── 3. Stored detection, the setting, and the preset in use ──
const DEVICE_KEY = 'infra-gd-device';
export function loadDevice() { try { const d = JSON.parse(globalThis.localStorage?.getItem(DEVICE_KEY) || 'null'); return d && typeof d === 'object' ? d : null; } catch { return null; } }
export function saveDevice(d) { try { globalThis.localStorage?.setItem(DEVICE_KEY, JSON.stringify(d)); } catch {} return d; }
// Before v53 a computer with a Graphics mode saved keeps it as its GD preset — but only 'High' or 'Ultra', the modes
// only a player picks (the user's Mac keeps High). 'Medium' and 'Low' are not kept: savePreferences writes the whole
// preferences object, defaults included (player-preferences.js: graphics 'Medium'), so any v52 computer that changed one
// setting has 'Medium' saved without choosing it, and v52's own first-match / hall bench and a software GPU's start-up
// wrote 'Low' / 'Medium' by themselves (app.js). Those computers get Auto: the detected preset. noteFirstRun notes the
// kept mode the first time it runs (KEEP_V52 also filters records noted before this rule, keptGraphics).
const KEEP_V52 = Object.freeze(['High', 'Ultra']);
export const keptGraphics = device => KEEP_V52.includes(device?.hadGraphics) ? device.hadGraphics : null;
export function noteFirstRun(rawPrefsJSON) {
  const d = loadDevice(); if (d && 'hadGraphics' in d) return d;
  let had = null; try { const p = JSON.parse(rawPrefsJSON || '{}'); had = KEEP_V52.includes(p.graphics) ? p.graphics : null; } catch {}
  return saveDevice({ ...(d || {}), hadGraphics: had });
}
// The preset GD draws with: the setting, else a High / Ultra saved before v53, else the detected one (else from the
// renderer string alone, until the probe has run).
export function resolveGdPreset(prefs = {}, device = null, rendererString = '') {
  const set = prefs?.gdPreset;
  if (PRESET_NAMES.includes(set)) return set;
  const kept = set !== 'auto' ? keptGraphics(device) : null; if (kept) return kept;
  if (AUTO_OVR.name) return AUTO_OVR.name;   // (b11 settings: Auto follows the FPS target — gd-auto-quality.js, set by app.js)
  return autoPreset(device, rendererString);
}
// (b11 settings) The preset Auto's FPS-target controller chose (gd-auto-quality.js; app.js sets it), or null: the detected one.
// Read only under Auto — a preset picked by hand, or a High / Ultra kept from before v53, is never overridden.
export const AUTO_OVR = { name: null };
export function setAutoOverride(name) { AUTO_OVR.name = PRESET_NAMES.includes(name) ? name : null; return AUTO_OVR.name; }
export const isAutoPreset = (prefs = {}, device = null) => !PRESET_NAMES.includes(prefs?.gdPreset) && !(prefs?.gdPreset !== 'auto' && keptGraphics(device));
// 1.9.9, Windows only: Auto starts an ordinary integrated chip (Intel's office-laptop graphics) on Very Low, not Low.
// The owner's Dell Latitude 5550 (Core Ultra U, "Intel(R) Graphics") held its GPU at 100 % on Low and stuttered in play;
// the Mac is fine on its own preset and keeps it. Only Auto's pick: a preset chosen in Settings stays as chosen.
export function windowsAuto(preset, renderer, win = IS_WINDOWS) {
  if (!win || preset !== 'Low') return preset; const c = classifyRenderer(renderer); return c.tier === 'integrated' && !c.strong ? 'Very Low' : preset; }
export function autoPreset(device, rendererString = '', win = IS_WINDOWS) {
  if (device?.preset && PRESET_NAMES.includes(device.preset) && (!rendererString || device.renderer === rendererString)) {   // (another GPU since: detect again)
    if (device.rule === AUTO_RULE || device.preset !== 'Medium') return windowsAuto(device.preset, device.renderer, win);
    const d = classifyRenderer(device.renderer); return windowsAuto(d.tier === 'integrated' && !d.strong ? 'Low' : device.preset, device.renderer, win);   // (an older rule's record: the one thing rule 2 changed — an integrated chip Medium by its name alone is Low now)
  }
  const c = classifyRenderer(rendererString); return windowsAuto(presetFor(c.tier, null, c.strong), rendererString, win);
}
export const needsDetection = (device, rendererString) => !device?.preset || device.renderer !== rendererString;
// The row in use, with the software renderer's changes folded in (no sharpen, 30 fps resolution target).
const SOFT_ROWS = new Map();
export function presetRow(name, software = false) {
  const r = GD_PRESETS[name] || GD_PRESETS.Medium; if (!software) return r;
  let s = SOFT_ROWS.get(r.name); if (!s) SOFT_ROWS.set(r.name, s = Object.freeze({ ...r, ...SOFTWARE, software: true })); return s;
}
// The pixel ratio a preset with its own render scale draws at (null: the preset keeps v52's sizing): `scale` of the
// screen's pixels, the screen first capped at 1080p's pixel count; `resScale` the player's Resolution scale on top.
export function presetRatio(row, dpr, cssW, cssH, resScale = 1, which = 'scale') {
  const k = row?.[which]; if (!k) return null;
  const base = Math.min(dpr, MEDIUM_RATIO, Math.sqrt(LOW_PIXEL_CAP / Math.max(1, cssW * cssH)));
  return Math.max(.25, base * k * (+resScale || 1));
}

// b15 ITEM 20: the Dynamic resolution setting (Settings → Video, saved as `dynRes`: 'auto' | 'on' | 'off'). Auto follows the preset
// (its `dynRes`): ON for Very Low, Low and Medium — the render scale steps down between rounds to hold the fps target on a
// weak GPU — and OFF for High and Ultra, which draw at their own fixed resolution (CS2 has no dynamic resolution on PC: OURS).
// Off: the game draws at the preset's full render scale (graphicsCeiling) and never changes it on its own. [GD]
export const DYNRES_CHOICES = Object.freeze(['auto', 'on', 'off']);
export function dynResOn(prefs, row) { const v = prefs?.dynRes; if (v === 'on' || v === true) return true; if (v === 'off' || v === false) return false; return row ? row.dynRes !== false : true; }

// ── 4. The runtime state (app.js sets it; GD modules read it) ──
let now = GD_PRESETS.Medium, active = false;
const listeners = new Set();
export const gdPresetNow = () => now;
export const gdPresetActive = () => active;
// A GD model texture's size under the preset's cap (texCap: Low 1024, Very Low 512; 0 = none) — CS2 agents, first-person arms,
// gloves and skins (cs2-agents.js, fp-view.js, glove-assets.js, skin-textures.js: GD-only content).
export const gdTexSize = size => { const c = now.texCap; return c > 0 ? Math.min(size, c) : size; };
// (3b) A first-person set's picture size: `size` asked (fp-view.js: one step over Settings' texture quality) under the
// preset's fpCap, or its fpStandby for a set you do not carry. Outside a GD match the Medium row's (2048 / 256).
export const gdArmsTexSize = size => Math.max(1, Math.min(size, now.armsCap || 1024));   // (3b: the CS2 arms and gloves)
export const gdFpTexSize = (size, standby = false) => Math.max(1, Math.min(size, standby ? now.fpStandby || 256 : now.fpCap || 2048));
export function onGdPreset(f) { listeners.add(f); return () => listeners.delete(f); }
// name: the preset; on: a GD match is being drawn (body.gd-lo only then); software: the software renderer's row.
export function setGdPresetNow(name, on = active, software = false) {
  const r = presetRow(name, software); if (r === now && !!on === active) return now; now = r; active = !!on;
  const b = globalThis.document?.body; if (b) { if (active) ensureStyle(); b.classList.toggle('gd-lo', active && !r.hudBlur); }   // (the style only once a GD match is drawn: other modes' documents never get it)
  for (const f of listeners) { try { f(r, active); } catch {} }
  return now;
}
// Low / Very Low: no backdrop blur anywhere in the GD HUD (a blur re-reads the picture under it every frame), CS2's
// hud-blur-bg colour as a flat fill instead (the kill tally's cards and badge: #000000a0 over the world dimmed to .373 —
// one flat rgba(0,0,0,.627), as gd-death-panel.js's .lo).
let styled = false;
function ensureStyle() {
  if (styled || !globalThis.document?.head) return; styled = true;
  const s = document.createElement('style'); s.id = 'gd-preset-css';
  s.textContent = 'body.gd-mode.gd-lo *{-webkit-backdrop-filter:none!important;backdrop-filter:none!important}'
    + 'body.gd-mode.gd-lo .ke-bg,body.gd-mode.gd-lo .ke-bd{background:rgba(0,0,0,.627)!important}';   // (.ke-bg.ke-mk: CS2's kill_mask shapes the fill as it shaped the blur)
  document.head.append(s);
}

// ── 5. The 2-second probe ──
// A canvas of its own (W × H), one fill-rate shader (ALU + 4 texture reads per pixel, like a lit, textured surface),
// drawn in batches: each batch is `n` passes and a 1-pixel readPixels (the wait for the GPU to finish them); n doubles
// until a batch takes ≥ 4 ms (the readPixels round trip is then noise), batches spread over animation frames so the page
// stays responsive, for `ms` (2000). Result: the median batch's ms per pass, scaled to 1920 × 1080 pixels.
const PROBE_VS = 'attribute vec2 p; varying vec2 v; void main() { v = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }';
const PROBE_FS = `precision highp float; varying vec2 v; uniform sampler2D t; uniform float k;
void main() { vec3 c = vec3(0.); vec2 u = v;
  for (int i = 0; i < 4; i++) { vec4 s = texture2D(t, u * (1.7 + float(i)) + k); c += s.rgb * (.5 + .5 * sin(dot(s.rgb, vec3(12.9898, 78.233, 37.719)) + k));
    u = fract(u * 1.31 + vec2(c.r, c.g) * .07); c = c * .93 + vec3(fract(sin(dot(u, vec2(91.7, 13.3))) * 43758.5)) * .02; }
  gl_FragColor = vec4(c * .25, 1.); }`;
export async function runProbe({ ms = 2000, W = 640, H = 360, doc = globalThis.document, raf = globalThis.requestAnimationFrame?.bind(globalThis), clock = () => performance.now() } = {}) {
  if (!doc?.createElement) return null;
  const cv = doc.createElement('canvas'); cv.width = W; cv.height = H;
  const gl = cv.getContext('webgl', { antialias: false, depth: false, stencil: false, alpha: false, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  const done = () => { try { gl.getExtension('WEBGL_lose_context')?.loseContext(); } catch {} };
  try {
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, PROBE_VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, PROBE_FS)); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { done(); return null; }
    gl.useProgram(pr); const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const N = 256, px = new Uint8Array(N * N * 4); for (let i = 0; i < px.length; i++) px[i] = (i * 2654435761 >>> 24) & 255;
    const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, N, N, 0, gl.RGBA, gl.UNSIGNED_BYTE, px);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    const uk = gl.getUniformLocation(pr, 'k'), one = new Uint8Array(4); gl.viewport(0, 0, W, H);
    const batch = n => { const t0 = clock(); for (let i = 0; i < n; i++) { gl.uniform1f(uk, i * .013); gl.drawArrays(gl.TRIANGLES, 0, 3); } gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, one); return clock() - t0; };
    batch(1);   // (the first draw links and uploads: not timed)
    const per = [], start = clock(); let n = 1;
    while (clock() - start < ms && per.length < 400) {
      const t = batch(n); if (t < 4 && n < 256) { n *= 2; continue; }
      per.push(t / n); if (gl.isContextLost()) break;
      if (raf) await new Promise(r => raf(r)); else await new Promise(r => setTimeout(r, 0));
    }
    done(); if (!per.length) return null;
    per.sort((a, b) => a - b); const med = per[per.length >> 1];
    return +(med * (1920 * 1080) / (W * H)).toFixed(3);
  } catch { done(); return null; }
}
// The whole detection: renderer string → tier, the probe, the preset; stored. Returns the stored record.
export async function detectDevice(rendererString, opts = {}) {
  const c = classifyRenderer(rendererString), probeMs = c.tier === 'software' && opts.probeSoftware === false ? null : await runProbe(opts);
  const preset = presetFor(c.tier, probeMs, c.strong);
  return saveDevice({ ...(loadDevice() || {}), renderer: String(rendererString || ''), tier: c.tier, strong: c.strong, probeMs, preset, rule: AUTO_RULE, at: new Date().toISOString() });
}
