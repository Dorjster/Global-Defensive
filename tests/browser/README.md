# Browser and desktop playtests (not part of `npm test`)

These drive the real client in Chrome through Playwright. They need `playwright-core` (install it outside the game, e.g. `npm i --no-save playwright-core`) and a Chrome/Chromium: set `CHROME=/path/to/chrome`, or install one with `npx playwright install chromium`. Each script takes the repository root and an output folder for screenshots. Run them muted (`--mute-audio`, or a `CHROME` wrapper that adds it) and one at a time; never against a game someone is playing.

| Script | What it plays |
| --- | --- |
| `arena-e2e.mjs <root> <out>` | Global Defensive deathmatch solo: buy menu, slots 1/2/3, shoot a bot down, kill feed, scoreboard, leave cleanly |
| `arena-lan-e2e.mjs <root> <out>` | Deathmatch over LAN in two separate browsers: join through the start screen, see each other, drop / pick up, shots hurt and are heard in 3D, spectating, no hitches in play |
| `arena-defuse-e2e.mjs <root> <out>` | Defuse solo: teams, $800, freeze, buy with money, plant on A, explosion → T win, a bot joins CT, win money |
| `arena-defuse-lan-e2e.mjs <root> <out>` | Defuse over LAN: host T plants, guest CT defuses with E → CT win on both screens, no hitches |
| `gd-pack-import-e2e.mjs <root> <out> <zip>` | Settings → Models and maps → Import asset pack with a big zip (the Global Defensive assets folder zipped by Finder, or an asset pack): the reply, the maps the room then serves, and the peak memory of Chrome's processes and of the room (53.0.1: nothing holds the pack in memory) |
| `frame-pacing.mjs <root> <out> gd [cpuThrottle=4] [seconds=20] [dsf=1] [deathpass]` | The perf gate: solo Defuse on Dust II with 9 bots on the High preset, CPU throttled; fps ≥ 55 and no frame over 100 ms after the first 3 s (run it at the real window size: dsf 2 on a Retina Mac) |
| `desktop-smoke.mjs <app-binary> <report.json>` | CI smoke test for the packaged Windows/macOS app: start screen → Play → a solo Defuse on Dust II with bots → frames drawn → the GPU in use → clean quit |
| `desktop-join.mjs`, `lan-scan-join.mjs` | The packaged app hosting a Global Defensive room and a guest joining it through Join (typed address and the LAN list, port 8090) |

The v53 browser checks with their pictures are listed in [../README.md](../README.md#browser-checks-optional-not-in-npm-test).
