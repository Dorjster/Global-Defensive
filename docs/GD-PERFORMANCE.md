# Global Defensive — performance, smoothness and the performance overlay (v51)

"No lag": any stutter is a bug. This page says what the game does to stay smooth on Windows and macOS laptops, how to
see what a computer is doing (the overlay), and how to measure (the stress / soak test).

## The performance overlay (F9)

Off by default. In a match press **F9**, or turn on **Settings → Global Defensive → Performance overlay**. Left side,
under the radar (clear of HP / armor, money, ammo, kill feed and the crosshair):

| Line | What it shows |
| --- | --- |
| 1 | FPS (mean over the last 240 drawn frames), frame time p50 / p95 / p99 / max, CPU time of a frame p50 / p95 |
| 2 | long frames in that window (> 33 ms, > 50 ms) and since the match started |
| 3 | draw calls and triangles of the whole frame (sun shadows, scene, smoke, glow), shader programs, render resolution, pixel ratio vs the screen's DPR, preset, GPU time when the browser reports it |
| 4 | GPU / backend string (`ANGLE … Direct3D11` on Windows, `ANGLE Metal` on a Mac), WebGL 2, **hardware** or **SOFTWARE** (desktop app: Chromium's own feature status, like chrome://gpu) |
| 5 | JS heap, RTT, jitter, snapshot age, interpolation delay (multiplayer.js `gdNetStats()`) |
| 6 | corrections (count, largest in 5 s), the host's worst tick, requests in flight, last state frame size |
| 7 | a map / asset download in progress |

It costs two numbers per frame (ring buffers, no garbage) and rewrites its text at most 4 times a second.
**Settings → Show FPS** now shows in a match too (top-right; it was a span under the full-screen canvas — never visible).

## What changed for smoothness (v51, GD only — other modes keep their behaviour)

- **High-refresh displays.** The 60 fps cap only drew on whole multiples of the refresh ≥ 14.7 ms: 48 fps on 144 Hz,
  37.5 on 75 Hz, 50 on 100 Hz, 55 on 165 Hz. Frames now follow a fixed schedule (dist/frame-gate.js): 60.0 on all of
  them. With "Auto · 60" a 75 Hz display is not limited (75 fps: a 60 schedule there would double every 5th frame);
  a cap you choose (60 / 120 FPS) is kept on any display (75 Hz under "60 FPS" draws 60, 144 Hz under "120 FPS" 120).
  The refresh is measured from the rAF ticks but never "rises" to a whole multiple of itself: a game that can't keep up
  only gets every 2nd / 3rd tick, and the old estimate then became the slow frame interval (30 fps read as a 30 Hz
  display), which hid exactly the overload the dynamic resolution must see (review fix, tests/frame-gate.mjs).
- **Dynamic resolution never changes mid-fight.** A change remakes every buffer: a 50–60 ms frame (measured). It now waits
  for freeze time, the round's end, being dead, a loading card or practice — unless the frame rate is already bad
  (most frames a refresh late). The late / slow tests follow the frame schedule, so 144 Hz under the cap is not "overload";
  frames drawn per second 10 % under the cap is (48 fps on 144 Hz: every gap 20.8 ms, none "late").
- **Shaders.** At every freeze time the effect pools, one of each grenade effect and each grenade's in-flight model are
  compiled again under that moment's lights (the incendiary in flight was compiled mid-fight). See "Windows" below.
- **Infra world work off in a match** (while GD was a mode of Infra Simulator; Global Defensive 1.0.0 has no hall at all). The hall's devices, 90 cables (objects and colour keys every frame), particles,
  fans, the laptop kit, rack PSUs, office and casino scenes and the Infra aim ray ran every GD frame though never drawn:
  the hall's loops are skipped, the kit / engineering / office / casino updates run twice a second.
- **HUD writes only on change**: score / clock / alive tiles / money / banners (5 Hz) and the hidden Payday HP bar
  (every frame) wrote the same DOM again and again.

## b6: Auto picks Low on integrated graphics (measured)

The reference M3 MacBook Air (1470×956 @ 2, CS2 Dust II / Mirage, 10 players, smokes + molotov + flash + HE + rifle bursts
every round, `tests/browser/gd-perf-stress.mjs … freeze=8`):

| Preset | fps | frame p50 / p95 / p99 / max (ms) | frames > 33 ms a minute | draw calls / triangles |
| --- | --- | --- | --- | --- |
| Low (Dust II) | 60 | 16.7 / 17.4 / 17.6 / 17.8 | 0 | 418 / 1.6 M |
| Low (Mirage) | 60 | 16.7 / 17.4 / 17.6 / 17.7 | 0 | 473 / 1.0 M |
| Medium (Dust II, ratio 1.5 → 0.9) | 30–59 (run to run) | 16.7 / 33.3 / 33.7–50 / 34–150 | 23–590 | 750 / 3.2 M |

(p95 17.4 at 60 fps: the display clock's jitter around a 60 Hz refresh — no frame missed a refresh.) Medium could not hold
60 on this M3 even with its resolution stepped down to 0.9, so **Auto now starts every integrated chip at Low, except
Apple's M Pro / Max / Ultra** (gd-preset.js `RE_IGPU_STRONG`, `AUTO_RULE` 2: a computer detected Medium by its chip's name
before b6 reads as Low; a preset chosen in Settings is kept). Medium keeps the 2.8 Mpx pixel budget too now (its composer
draws every CS2 map): 1.41 instead of 1.5 on a Retina laptop. With Medium chosen, the dynamic resolution steps down at
freeze time (a real match's 15 s freeze; it needs 3 quiet seconds — `freeze=8` in the harness, its default 2 s never
gives it one).

Measuring tools: `tests/browser/gd-perf-stress.mjs … dbg=1` (the dynamic resolution's inputs every 3 s), `freeze=<s>`;
`tests/browser/gd-perf-split.mjs <repo> <out.json> preset=Medium [rows=passes] [ratio=1.41]` (forced-sync cost with parts
hidden / each post pass off); `tests/browser/gd-perf-heap.mjs <repo> map=dust2 preset=Low` (where the JS memory goes).

## Windows: what must be checked on a real Windows laptop (not verifiable on the Mac)

Chrome / Edge / the desktop app on Windows draw WebGL through ANGLE → **Direct3D 11**. Each new shader program is
translated to HLSL and compiled by the driver on first use — typically 3–10× slower than Metal on a Mac (100–300 ms is
common on Intel / AMD integrated GPUs). So:

1. Open the overlay (F9) during a match: line 4 must say `Direct3D11` and **hardware**. `SOFTWARE`, `SwiftShader` or
   `Microsoft Basic Render` = no GPU acceleration: update the graphics driver; in Windows Settings → System → Display →
   Graphics give the game / browser "High performance".
2. Line 3's program count should not grow once a round is live. Throw a molotov / incendiary in round 1: the count must
   stay the same (on the Mac the flame's program is now built at freeze time: 0 links mid-fight in the stress run).
3. Typical Windows laptops run at 125 / 150 % display scaling (devicePixelRatio 1.25 / 1.5). Line 3 shows the render
   size; with High at 1920×1080 it should read about 1920×1080 (ratio ≤ DPR, pixel budget 2.8 M px with post-processing).
   With an integrated GPU, if FPS stays under 60 in fights, choose **Medium** (or Resolution scale 85 %): the dynamic
   resolution steps down only between rounds.
4. 144 Hz laptop screens: FPS should read 60 with "Auto · 60" (was 48), 120 with "120 FPS".
5. Alt-Tab during LAN: the desktop app keeps the page running in the background (renderer backgrounding, timer
   throttling and Windows native occlusion are off in desktop/main.mjs); an unfocused window draws 20 fps but the match,
   movement and network keep going. In a browser tab that is fully hidden (minimised), the browser itself stops drawing.

## Electron / Chromium switches (desktop/main.mjs)

| Switch | Why |
| --- | --- |
| `force_high_performance_gpu` | laptops with two GPUs: use the discrete one |
| `disable-features=CalculateNativeWinOcclusion` | a covered window on Windows was treated as hidden and stopped drawing (player froze for everyone) |
| `disable-renderer-backgrounding`, `disable-background-timer-throttling` (+ `backgroundThrottling: false`) | the match keeps its timers and network in the background |
| `ignore-gpu-blocklist` | older Windows drivers on Chromium's blocklist fell back to software WebGL |
| `enable-unsafe-swiftshader` | no usable GPU at all: still runs (slowly) instead of failing |

Not used on purpose: vsync / frame-rate-limit switches (the game paces itself), forcing an ANGLE backend, anything that
weakens the sandbox, web security or certificate checks. `desktop:info` returns `app.getGPUFeatureStatus()` for the overlay.

## First-person textures and VRAM (3b)

Your own gun, knife and gloves are the closest things on screen, so they get CS2's 2048 pictures with their ORM map —
but only for what you carry. Before 3b all 53 first-person sets sat on the GPU at 2048 on Medium and up (~1.8 GB:
more than a 2 GB laptop's whole card) and drew one constant gloss (no ORM).

| Preset | fpCap (carried) | fpStandby (the rest) | armsCap (CS2 arms, gloves) | first-person VRAM, pessimistic |
| --- | --- | --- | --- | --- |
| Ultra / High | 2048 | 512 | 2048 | ~1.1 GB |
| Medium | 2048 | 256 | 1024 | ~650 MB |
| Low | 1024 | 256 | 512 | ~200 MB |
| Very Low | 512 | 256 | 512 | ~100 MB |

(53 sets × colour + normal + ORM, 8 carried, 15 arm pictures and one glove finish, RGBA8 + mips: tests/gd-vm-textures.mjs.)
- `fp-view.js` registers each set's OWN pictures as it loads (`residency`): at fpStandby unless carried. `weapons.js`
  calls `promoteFP(what you carry + what you hold)` on every view change and twice a second; a promotion decodes the
  pictures again off the main thread (the set's glb fetched again, the picture cut from its binary chunk; a world ORM
  or a knife base from its file), then uploads one texture a frame, only while the skin gate is open (freeze, buy time,
  warmup, a loading card) or you are not playing (dead, a menu). Never in a live round while you play: a gun picked
  up mid-round shows its standby pictures until the round ends. Dropped sets go back to standby the same way.
- Sets without an ORM borrow their world model's (`gunOrm`: only when the set's colour picture is byte-identical to the
  world model's base — the same UV0). `tools/cs2-fp/retexture_sets.py` makes it part of the set.
- Anisotropic filtering on view-model textures: 8× on Low, 16× on Medium and up (`fpAnisotropy`), never below Settings.
- View-model light probes (`gd-vm-probes.js`): SH9 probes baked behind the loading card (an 8×8 cube per point, a
  1.2 s budget on Low, 2.5 s otherwise; nothing in play), nine uniforms at run time. Off (the old hemisphere light)
  until lab.js calls `bakeVmProbes` for the map (the one-line hook in the 3b report).

## b15: the benchmark, Dynamic resolution, and the Medium fixes (ITEM 20)

**One command, for any computer** (Chrome or Edge installed; the desktop app's imported CS2 maps and assets are used
automatically):

```
npm run bench                       # = node tools/gd-benchmark.mjs: Dust II, Mirage, Inferno · Medium · 1920×1080
node tools/gd-benchmark.mjs preset=Low maps=dust2 secs=60 throttle=4 unlimited=1 out=my-laptop.json
```

Per map: Practice with 10 bots that fight (you in god mode, infinite grenades), a fixed camera path — four stations (T spawn,
bomb site A, bomb site B, CT spawn), a slow full turn at each while two smokes and a molotov are thrown there — 8 s warm-up,
then 48 s measured. It prints the average fps, the **1 % low** (1000 / the mean of the slowest 1 % of frame times), the
0.1 % low, p50 / p99 frame time, frames over 33 ms, draw calls, triangles and the render scale, and saves everything as JSON
(machine, GPU string, settings). Target (ITEM 20): Medium ≥ 60 fps average (≥ 59.5 on a 60 Hz clock) and ≥ 45 fps 1 % low.
Options: `throttle=N` (Chrome's CPU slow-down: weak-CPU emulation), `dynres=auto|on|off`, `unlimited=1` (no vsync / no cap:
the headroom), `profile=1` (JS CPU profile, top functions), `census=1` (objects, render calls, matrix walk), `shots=<dir>`,
`init=` / `eval=` (your own scripts in the page), `game=<other checkout>` (measure another version with this tool).

**Settings → Video → Dynamic resolution**: Auto (on for Very Low, Low, Medium; off for High, Ultra) / On / Off. On, the
render scale steps down at quiet moments to hold the target (frame-gate.js createScaler, unchanged); Off keeps the preset's
own scale. A quality pick sets it back to Auto. (gd-preset.js `dynResOn`, app.js `scaleResolution`.)

**What the profile showed** (M3 MacBook Air, Medium, 1920×1080, CPU ×4, the benchmark path): three.js's per-object / per-draw
work was ~50 % of the main thread (projectObject, renderBufferDirect, uniform refresh / upload, VAO binds, sort) and
updateMatrixWorld + multiplyMatrices 7–15 %; GC 0–0.2 %, sounds 0.3 %, network + fetch ~4 %. ~520 of a frame's ~600 scene
draws were the map's tiles (9 per material), and Inferno's 430 physics-prop / door pivots were walked every frame while at rest.

| Fix | What | Measured |
| --- | --- | --- |
| tile spans (cs2-render.js `tileSpan`) | a merged map mesh's tiles are one object: culled whole, then drawn as the span from the first to the last tile in the camera's frustum — one draw instead of up to 9, the same picture | draws per frame Dust II 453 → 331, Mirage 380 → 329, Inferno 480 → 338; render() CPU at ×4 (median of 3 A/B pairs, min of 12 renders per view, 16 views) 9.18 → 8.19, 7.77 → 7.48, 9.84 → 9.08 ms |
| movers at rest (render-optimizer.js `walkWhenMoved`) | a door / pane / physics-prop pivot's subtree is walked only when it moved (position, rotation, scale, visibility, parent, flagged, children) | the whole scene's matrix walk at ×4: Inferno 1.80 → 1.00 ms (430 pivots), Dust II 0.66 → 0.67, Mirage 0.79 → 0.58 (79 / 85 pivots) |

Not changed, with the reason (measured not to be a top cost, or not possible here): audio node pooling (0.3 %), GC (≤ 0.2 %),
Workers for network / decode (~4 % in total, most of it the browser's own fetch: a Worker would add a postMessage per frame),
post-processing (Medium: one half-res bloom chain, a 32 × 32 exposure reduction and the FXAA output — already lean), occlusion
culling (the imported maps carry no visibility data; WebGL occlusion queries are asynchronous and unreliable on ANGLE/Metal).
Result on this M3 (the benchmark as shipped, Medium, Dynamic resolution Auto): CPU ×1 — 59.5–60 fps average on all three maps,
1 % low 53 on Mirage and Inferno, 31 on Dust II (6 frames over 33 ms; the dynamic resolution settled at 0.75 — the M3's GPU
does not hold Medium at 1920×1080 at the smoked sites at full scale); CPU ×4 — 41–44 fps, 1 % low 15–22; CPU ×6 — 32–36 fps.
At ×4 / ×6 the frame is main-thread bound (render 12–16 ms + update 4–6 ms), which the dynamic resolution cannot help:
**Medium does not reach the 60 / 45 target on an emulated weak CPU yet** — the fixes above cut the render CPU 4–11 % and
Inferno's walk 45 %, not the ~25 % still needed. Low holds 60 (1 % low 53) on all three maps at ×1.
What this Mac cannot prove: the GPU side of an Intel UHD 620 or an M1 (the M3's GPU is faster; CPU throttling slows only the
main thread). The owner's runs of `npm run bench` on those machines are the real verdict.

Review (b15, independent re-run, same M3, imported CS2 maps, muted). Other workers' load moved the box between load average 2
and 70 during the review; only runs started at load ≤ 5 are quoted.
- Medium as shipped, CPU 1×, load 2.4: Dust II 60 / 57.2 (avg / 1 % low), Mirage 60 / 56.4, Inferno 60 / 56.9, render scale
  stayed 1, no frame over 33 ms — passes on this Mac (the builder's Dust II 31.4 low was a busy-box run).
- CPU 2.5× (closer to an i5-8250U / M1 main thread than 4–6×), load ~5: Dust II 59.7 / 41.3, Mirage 59.7 / 37.1, Inferno
  56.9 / 21.2 — the averages nearly hold, the 1 % lows do not. The slow frames cluster at station changes (a teleport, three
  throws) and Inferno's first seconds: frames of 18–20 ms main thread (render 12–14 + update 4–6) that miss one refresh.
- GPU-bound emulation (`gpuload=28`, the soak's full-screen weak-GPU pass), Dust II, load 16–28 (noisy): Dynamic resolution
  Auto 59.7 / 39.9 (scale settled at 0.75) vs Off 56.5 / 28.8 — the setting does what it is for on a GPU limit.
- `npm run bench` now prints each frame over 33 ms with its time, update / render ms, scale and station (`hitches` in the
  JSON), no longer re-teleports at the first measured frame, and takes `gpuload=<n>` for weak-GPU emulation.
- tests/browser/gd-dynres-e2e.mjs loads the GPU (not the CPU: the scaler rightly never steps down for a main thread that is
  over the slot) and passes: Auto stepped 1 → 0.85 and back, Off stayed at 1.

## Measuring

```
node tests/browser/gd-perf-stress.mjs <repo> <out> label=x [server=<other checkout>] [modes=stress,transitions,soak]
        [views=1920x1080@1,1470x956@2] [secs=75] [soakMin=10] [rematches=5] [throttle=4] [ui=1] [profile=1] [trace=14-30]
node tests/browser/frame-pacing.mjs <repo> <out> gd 4 20     # GD, CPU 4× slower (a Windows laptop's CPU)
node tests/frame-gate.mjs ; node tests/gd-perf-overlay.mjs  # pure: limiter on 60–240 Hz, overlay ring buffer
```

Gates (the reference M3 MacBook Air on AC power, 1920×1080 at 1×, High): p95 ≤ 16.7 ms, p99 ≤ 25 ms, no frame over
50 ms after the first 3 s, no program linked mid-fight, hall updates ≤ 3 / s, no heap / geometry / texture growth across
5 rematches. Numbers before / after: see docs/history/ (the v51 notes).
