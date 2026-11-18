# Global Defensive tests

`npm test` runs the whole chain (node only, no browser): about 120 test files, each printing `PASS` lines and exiting non-zero on the first failure. Run one on its own with `node tests/<name>.mjs`.

Tests that need CS2's files converted on your own computer (`user-maps/`, `user-assets/`) skip what is missing, so a fresh clone and CI pass without them. Tests that start a room use a random free port (`PORT=0`), never the game's 8090.

## Global Defensive tests (from v53)

All of these run in `npm test` (node, no browser). Most need nothing from CS2. The lineup tests use the CS2 maps converted on this computer (`user-maps/`) and skip the maps that are missing. No test needs a Valve file in the repository (`tests/no-valve-data.mjs`).

| Test | Coverage |
| --- | --- |
| `tests/syntax.mjs` | Every browser, room and desktop module parses (`node --check`) |
| `tests/no-valve-data.mjs` | Nothing derived from Valve's files is committed: no imported assets or maps (also as local symlinks), no Source 2 files, no game text or paint-kit tables |
| `tests/gd-standalone.mjs` | Global Defensive stands alone: the import walk from the pages and the room stays inside the repo and reaches no Infra Simulator module, no orphan modules, only GD start cards, only the arena controls, no personal paths or e-mail, no leftover Infra Simulator text, no TLS key or exception log tracked |
| `tests/gd-world.mjs` | The host's Global Defensive world (`dist/gd-world.js`): no match, a match started and left, the snapshot and restore |
| `tests/gd-combat.mjs` | Arena combat on the host: HP, headshots, range, fire rate, respawn and CS2's damage model |
| `tests/gd-room-rebind.mjs` | A match keeps running when the room moves from this computer to the LAN (`room.rebind`) |
| `tests/gd-asset-pack.mjs`, `tests/gd-asset-pack-stream.mjs` | Importing an asset pack or a Finder zip of the assets folder; packs over 2 GB streamed to disk (from Infra Simulator 53.0.1) |
| `tests/gd-nade-determinism.mjs` | The same throw lands in the same place at the same moment on the host, the preview and a guest (fixed 1/64 s ticks) |
| `tests/gd-jumpthrow.mjs` | Jump-throws and the release: eye height, take-off velocity, the 0.104 s throw delay |
| `tests/gd-practice-console.mjs` | The practice console: `getpos` / `setpos` / `setang` round trip and the host's practice actions |
| `tests/gd-lineup-library.mjs` | The lineup library: saving, loading and the room's copy |
| `tests/gd-lan-lineup.mjs` | A guest's lineup over LAN lands where the host's own throw from the same spot does |
| `tests/gd-lineups.mjs` | The 366 public CS2 smoke and flash lineups thrown with the game's physics on the converted maps (floors per map and kind) |
| `tests/gd-nade-bounce.mjs` | What a grenade does after its first touch: one reflection a tick, the roll, breakable window panes, glass, body hits (Source's rules) |
| `tests/gd-kill-emblem.mjs` | The round's kill tally: count, clear at freeze time, headshot variant, card sizes, no allocation per kill |
| `tests/gd-headshot-audio.mjs` | Headshot and hit sounds: CS2's event mapping, helmet / no helmet, voice limits |
| `tests/gd-dink.mjs` | The helmet "dink" sparks from CS2's files, only on a helmeted head |
| `tests/gd-hud-layout.mjs` | The CS2 HUD's boxes at 3 resolutions and HUD scales, against the user's CS2 picture |
| `tests/gd-hud-alerts.mjs` | CS2's centre-top round messages and their text |
| `tests/gd-radar-bomb.mjs` | The bomb on the radar: carried, dropped and planted marks |
| `tests/gd-surface-props.mjs` | The penetration table and wallbangs by surface |
| `tests/gd-impacts.mjs` | Bullet impacts by surface, with CS2's counts, lifetimes, sizes and radius curves read back from the vpcf files |
| `tests/gd-fire.mjs` | The molotov and incendiary inferno: spread determinism, damage, smoke and fire, the view's pools |
| `tests/gd-fire-look.mjs` | The fire's look: 23 CS2 particle systems read back from `particles/inferno_fx`, one draw, a fixed light count, no allocation |
| `tests/gd-deathcam.mjs` | CS2's death cam before first-person spectating |
| `tests/gd-ragdoll.mjs` | Physical death ragdolls on CS2 agents and the built-in soldiers |
| `tests/gd-reload.mjs`, `tests/gd-reload-audio.mjs` | CS2's reload timings and its silent reload |
| `tests/gd-knives.mjs` | The Bayonet, Skeleton, Talon, Flip and Nomad knives with their skins |
| `tests/gd-low-preset.mjs` | The GD graphics presets: Auto by renderer string, the v52 keep rule, pixel-ratio caps, texture caps, the draw-call budget (a recorded staged fight) |
| `tests/gd-perf-overlay.mjs` | The F9 performance overlay: percentiles, texture memory, the preset line |
| `tests/desktop-flags.mjs` | The desktop app's GPU and throttling flags (read from `desktop/main.mjs`) |
| `tests/gd-c4-back.mjs` | The C4 on the carrier's back: attach / detach on host and guest, CS2's blink and colour, the attachment, no allocation |
| `tests/gd-gun-feel.mjs` | The view-model FOV, empty-magazine clips, CS2 muzzle flash and shells in capped pools, ±89° pitch, CS2 sensitivity |
| `tests/gd-tagging.mjs` | Tagging slowdown by the attacker's weapon |
| `tests/gd-mix-peak.mjs` | The master mix never clips |
| `tests/gd-money-rules.mjs` | Defuse money rules: no income on time-out, the defuse award |
| `tests/gd-look.mjs` | The map look from CS2's data: auto exposure, bloom, the baked map's light slots, SSAO and FXAA passes |
| `tests/gd-own-wound.mjs` | Your own wound (batch D, FEEDBACK): no blood on your screen, CS2's 4-segment damage indicator read back from `huddamageindicator.vcss_c` / `.vxml_c`, several hits in one update, an HE's side (`hxr`), a new host's lower clock, the death-cam HUD |
| `tests/gd-tracers.mjs` | Bullet tracers: CS2 mode equals each gun's `m_nTracerFrequency`, Every bullet, the counts drawn inside a GD match; the Zeus's taser streak |
| `tests/gd-reserve-modes.mjs` | The host's reserve-ammo choice (batch D, RESERVE): Magazines and Bullets per gun type, shotgun shell by shell, M249 / Negev, host and guest after a change, the Deathmatch queue, ground guns, bots, the HUD's icon types |
| `tests/gd-new-guns.mjs` | The 8 added CS2 guns (batch D, GUNS8): their `weapons.vdata` rows, CS2's flexible loadout, the host and guest arsenal from `arenaView`, the R8's hammer, fan and speed by mode, the Zeus |
| `tests/gd-hitboxes.mjs` | CS2's hitbox capsules (batch D, AGENTS; run with `--expose-gc`): the file, pitch against the drawn agent, per-item holds, host = guest on both sides and in Deathmatch, the lag-compensation rewind, no allocation per ray |
| `tests/gd-agent-sleeves.mjs` | The agents' first-person sleeves: the file, the material rule, no second download of the arms' own sleeve |
| `tests/gd-props.mjs` | Host-authoritative physics props (batch D, PROPS): mass and health from CS2's files, walls, bullets, knives, HE, grenades, bodies, LAN replay rules, the guests' copy |
| `tests/gd-details.mjs` | The small CS2 details (batch D, DETAILS; run with `--expose-gc`): the bomb's lights and beeps through a whole bomb with pauses and late joins, the spectator's sounds, the on-ground hull, impact wall traces, the remote shot's eye, the death cam's contrast pass |
| `tests/gd-equip-icons.mjs` | CS2's equipment icons everywhere (1.9.2 ITEM 17): the one GD id → CS2 name table against both importers and (when present) the CS2 install's icon list, the T knife (knife_t), the lookup over either import and its fallbacks, the scoreboard's status column, and that the buy menu, strip, Loadout screen, kill feed, death panel and HUD all use it. Browser: `tests/browser/gd-equip-icons-shots.mjs` (one muted client, with GD_ASSETS_DIR) |
| `tests/gd-perf4x.mjs` | The CPU ×4 fixes (batch D, PERF4X): the crosshair's gap variable, the flat light slots, the kill tally's blur pass at native, bars and stretched, the cards and their art masks |

## Browser checks (optional, not in `npm test`)

Each runs a real game in Chrome (`node tests/browser/<test> <repo> <out-dir> [args]`). Run them muted (`--mute-audio`) and one at a time. Most write a labelled picture.

| Test | What it checks or shows |
| --- | --- |
| `gd-presets.mjs` | fps, frame times and draw calls per graphics preset at the real window size, plus a staged 10-player fight (`SOFT=1`: SwiftShader, no graphics card) |
| `gd-pacing-nades.mjs` | A 5 v 5 Defuse fight on Dust II with grenades: fps, p95 / p99 / max, shaders built during play |
| `gd-perf-stress.mjs` | The older GD stress run (now waits for the preset detection) |
| `gd-c4-back-shots.mjs` | The C4 on the carrier's back, light on and off (`~/Desktop/GD-v53-c4-back.jpg`) |
| `gd-gun-feel-shots.mjs` | The view model against CS2's picture, muzzle flash and shell close-ups (`--desktop`) |
| `gd-lineups-bounce-sheet.mjs` | A picture of lineups landing against CS2's points |
| `gd-look-shots.mjs`, `gd-look-sheet.mjs` | Exposure, bloom and SSAO per map and preset, and the pictures |
| `gd-emblem-hud-shots.mjs` | Kill-card sizes measured from pixels, the money colour, the fire light slot |
| `gd-mix-peak.mjs` | The mix's peak in Chrome's own Web Audio |
| `gd-impacts-shots.mjs` | Impacts, blood, the dink and your own wounds at 0, 8, 60 and 200 ms |
| `gd-fire-shots.mjs` | The molotov, incendiary and smoke at 0.1, 2 and 6.5 s, CS2 art and fallback |
| `gd-hud-shots.mjs`, `gd-reload-hud.mjs`, `gd-kill-emblem-shots.mjs`, `gd-kill-emblem-video.mjs` | The CS2 HUD, the radar bomb, the reload HUD and the kill tally (pictures and a video) |
| `gd-practice-lineups.mjs`, `gd-nade-chord.mjs` | A lineup thrown in practice with the preview; grenade key chords |
| `gd-death-shots.mjs`, `gd-new-knives-sheet.mjs`, `gd-maps-before-after.mjs`, `gd-impacts-look.mjs` | The death cam and ragdolls, the new knives, the map look before and after |
| `gd-own-wound-shots.mjs` | Your own wound: front, side, rear and the killing hit in the death cam (`~/Desktop/GD-v53-own-wound.jpg`) |
| `gd-reserve-modes.mjs` | The reserve HUD in Bullets and Magazines mode at 3, 4 and 8 icons (`~/Desktop/GD-v53-reserve-modes.jpg`) |
| `gd-new-guns-sheet.mjs` | The 8 added guns in first person, kill-feed icons, the buy menu, CT and T loadouts, the shotgun reload loop (`desktop=1`: `~/Desktop/GD-v53-new-guns.jpg`) |
| `gd-sleeves-hitboxes-shots.mjs` | The agents' sleeves per side and the hitbox capsules level and bent (`~/Desktop/GD-v53-sleeves-hitboxes.jpg`) |
| `gd-props-shots.mjs` | Props shot on Mirage and Overpass: moved or broken, nothing left at home, no shader compiled (`DESKTOP=1`: `~/Desktop/GD-v53-props.jpg`) |
| `gd-details-shots.mjs` | The planted and dropped bomb's lights, the death cam's contrast pass, Nuke's and Anubis's window panes (`~/Desktop/GD-v53-details.jpg`) |
