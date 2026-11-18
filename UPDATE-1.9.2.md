# Global Defensive 1.9.2

Created by **Darja**.

1.9.2 brings Global Defensive closer to CS2, item by item from the CS2 parity list: rounds, money, movement, sounds,
weapons, models, skins and smoke now follow CS2's own files, and the frame rate holds 60 fps on Low and Medium on every map.
Everyone in a LAN room must update to 1.9.2 together: the network version changed (`gd1-4`), so a 1.9.1 computer can't
join a 1.9.2 room. The host checks all the new rules.

## Round and bomb

### The bomb after the round

- The bomb no longer goes quiet when the last CT dies: it keeps ticking, beeping and showing on the HUD and radar after the round is won.
- If it reaches zero before the next round starts, it explodes with its full blast. Anyone caught in it starts the next round dead and loses their gear.
- A blast after the round ends gives no kill reward and does not change the round's result or anyone's money.
- Pausing the match also pauses a bomb that is still ticking after the round.

### Round and match timing

- After the deciding round, the next match now starts after 25 s, as in CS2 (was 12 s). The round clock and the MATCH OVER banner count down to it.
- The round end (7 s) and halftime (15 s more before a side swap) keep CS2's timing, and the clock now shows NEW MATCH, HALFTIME or NEXT over the countdown.
- Pausing the match now also stops the countdown to the next match on every computer.

### Dropped items and leavers

- A player who leaves or crashes mid-round now dies where they stood and drops their gun, grenade, Zeus and defuse kit, as in CS2.
- Dropped weapons in Defuse no longer vanish after 60 seconds; they stay until the round ends, as in CS2.
- Up to 48 items can lie on the ground in Defuse (was 24), so busy rounds no longer delete fresh death drops.
- As in CS2, everything on the ground is still cleared at the start of each round.

## Economy

### Money and match rules

- The team that loses the pistol round now gets $1,900, as in CS2; the same goes for the first loss of the second half and of each overtime half.
- A win after a long losing streak now steps the loss bonus back, so the next loss pays $2,900 instead of $3,400.
- When their bomb is defused, every Terrorist now gets CS2's +$600 bonus (it was $800).
- Matches started from the start screen now go to MR3 overtime at 12–12 with $10,000 for everyone, instead of sudden death.
- Spectators no longer collect loss-bonus money every round.
- After you defuse, your gun fires 150 ms later, as in live CS2. You can still scope and keep your weapon raised while defusing.

## Movement and sound

### Movement feel

- Guns now speed you up as slowly as in CS2: the gun in your hand scales your acceleration. An AK used to reach full speed in 0.29 s; now it takes 0.445 s, the same as CS2. A scoped AWP takes 0.73 s instead of 0.09 s.
- Other players on LAN are drawn at their real speed. A running player used to look up to 14 % faster than he was in short bursts.
- Checked and already like CS2: field of view, mouse, eye height, walk, crouch, jump and stopping distances.


| Weapon (max HU/s) | 0 → 95 % of max: 1.9.1 → 1.9.2 (CS2) | Stop from max, time / distance: 1.9.1 → 1.9.2 (CS2) | Counter-strafe to 34 %: 1.9.1 → 1.9.2 (CS2) |
|---|---|---|---|
| Knife (250) | 0.438 → 0.438 s (0.440) | 0.398 s / 36.9 HU → same (0.407 s / 36.7 HU) | 0.070 → 0.070 s (0.079) |
| USP-S (240) | **0.383** → 0.438 s (0.442) | 0.391 s / 35.1 HU → same (0.399 / 35.0) | 0.070 → 0.070 s (0.079) |
| AK-47 (215) | **0.289** → 0.445 s (0.444) | 0.375 s / 30.7 HU → same (0.380 / 30.6) | **0.063** → 0.070 s (0.079) |
| M4A4 (225) | **0.320** → 0.445 s (0.444) | 0.383 s / 32.4 HU → same (0.388 / 32.3) | **0.063** → 0.070 s (0.079) |
| AWP (200) | **0.250** → 0.445 s (0.454) | 0.359 s / 28.0 HU → same (0.366 / 28.0) | **0.063** → 0.070 s (0.079) |
| AWP scoped (100) | **0.094** → 0.734 s (0.724) | 0.227 s / 10.3 HU → same (0.239 / 10.4) | **0.031** → 0.063 s (0.075) |
| M249 (195) | **0.234** → 0.453 s (0.454) | 0.352 s / 27.1 HU → same (0.362 / 27.1) | **0.055** → 0.070 s (0.079) |

| Other measurement | 1.9.1 | 1.9.2 | CS2 |
|---|---|---|---|
| Remote player drawn speed, peak over 100 ms (LAN, USP-S running at 240 HU/s) | **272.8 HU/s (114 %)** | 246.4 HU/s (103 %) | 240 (his own speed) |
| The host's poses of him over 150 ms (sender clock) | n/a | 240.1 HU/s | 240 |
| Walk, knife / AK | 130.0 / 111.8 | same | 130.0 / 111.8 |
| Crouch, knife / AK | 85.0 / 73.1 | same | 85.0 / 73.1 |
| Jump apex / air time | 57.00 HU / 0.758 s | same | 57.00 HU / 0.755 s |
| Ladder climb | 200 HU/s | same | 200 (sv_ladder_scale_speed 0.78 unresolved) |
| Eye height standing | 64.0626 HU | same | 64.0626 |
| FOV 16:9 / 16:10 (Retina DPR 2) / 4:3 across | 106.26° / 100.39° / 90.00° | same | 106.26 / 100.39 / 90 |
| Mouse | 1.25 × 0.022° per count, raw input | same | 1.25 × 0.022° |
| Running knife jump: slowest after landing / back to 99 % | 137 HU/s / 0.57 s | same | not published (Jan 2026 jump) |

All times on the game's clock agree with CS2's 64 Hz rule within one CS2 tick (15.6 ms). Stop distances agree within 2 %.
GD's times come out about 8 ms earlier. That is sampling, not physics: GD samples every 7.8 ms and CS2 every 15.6 ms.

### Silent walking

- Walking with Shift is now completely silent for everyone: no stray footsteps on stairs, ramps or in water.
- Walking down stairs or ramps no longer makes landing sounds for other players.
- Pressing Shift while running goes quiet right away.
- Climbing ladders and wading into water while walking are quiet.
- Footstep, landing and ladder sounds now follow what each player is really doing, checked by the host.

## Nuke

### Vents

- You no longer get stuck in Nuke's vents: a small invisible ledge inside the vent is gone.
- Running into the A-site vent drop no longer lands you on an invisible ledge.
- In vents, doorways and narrow ways your body now has CS2's full width, so you stop where CS2 stops you.
- Everywhere else your body keeps its old width against walls. CS2's full width everywhere was tested on all eight maps: it costs almost nothing, but it blocked a Nuke ladder, a jump into a Nuke vent and Inferno's wooden door, so it stays in the tight spots.
- You can't get trapped crouching under a vent's sloping roof any more.
- Nuke's vents and grates now sound like metal vents and grates, as in CS2.

## Bots

- Bots no longer step off a ledge into a spot they can't climb out of (one could get stuck in a pit on Inferno for the whole round).

## Weapons and input

### Q quick switch

- New: Q switches to your last weapon used, as in CS2. You can rebind it in Settings > Keyboard & Mouse.
- New: mouse wheel up selects the previous weapon. You can also bind "Select next weapon" and a Zeus x27 key (CS2's slot 11). Wheel down stays Jump.
- After throwing your last grenade, Q takes you to your primary, pistol or knife instead of doing nothing.
- Quick-switching the AWP or SSG 08 no longer cuts the bolt short: the next shot waits for the full cycle, and you can't scope while a weapon is still being drawn.
- Pressing Q, a number key or scrolling while dead or spectating no longer switches your hidden weapon.

| Quick switch | 1.9.1 | 1.9.2 |
|---|---|---|
| AWP: shot, Q out and back within 60 ms, next shot after | 1327 ms | 1455 ms (its full cycle) |
| SSG 08: same | 1060 ms | 1250 ms |
| Switched back long after the shot: the wait | the draw time | the draw time (AWP 1267 ms, SSG 08 1000 ms) |

Draw (deploy) times were already CS2's m_flDeployDuration and are unchanged: AWP 1.27 s, CZ75-Auto 1.83 s, MP9 1.2 s,
AUG and R8 1.17 s, M4A4 / M4A1-S 1.13 s, C4 1.23 s, Galil AR / M249 / Negev / PP-Bizon 1.1 s, the rest 1.0 s.

### Burst fire and the detachable silencer

- The Glock-18 and FAMAS now have CS2's burst fire: right click to switch, three rounds per click.
- The USP-S and M4A1-S silencers can be detached and attached again with right click, using CS2's timings. Drawing another weapon before the switch ends cancels it, and the gun is ready again after its normal draw time.
- Without its silencer a gun has CS2's unsilenced accuracy, recoil, sound, muzzle flash and tracers, and enemies can hear it on the radar.
- The host checks your gun's mode on every shot, and a dropped gun keeps its silencer or burst setting when someone picks it up.

| Mode (CS2 weapons.vdata) | Normal | Second mode |
|---|---|---|
| Glock-18: rounds per click / round gap / next burst | 1 / 150 ms cycle | 3 / 50 ms / 500 ms |
| Glock-18: spread / fire inaccuracy / recoil magnitude | 0.002 / 0.056 / 18 | 0.015 / 0.045 / 30 ± 5 |
| FAMAS: rounds per click / round gap / next burst | full auto, 90 ms | 3 / 75 ms / 550 ms |
| FAMAS: standing inaccuracy / fire inaccuracy | 0.00759 / 0.00605 | 0.00369 / 0.00335 |
| USP-S: silencer off / on: recoil magnitude, tracers | 29, every shot | 23, none |
| M4A1-S: silencer off / on: recoil magnitude, tracers | 25 ± 3, every 3rd | 21, none |
| M4A1-S spray height (full magazine) | 8.51° off | 6.15° on |
| Silencer switch, time to the mode change | M4A1-S detach 3.27 s, attach 3.43 s | USP-S 3.37 s both ways |

In 1.9.1 the Glock-18 and FAMAS had no burst mode and the USP-S and M4A1-S were always silenced.

- Other players now see your USP-S or M4A1-S without its silencer when you take it off, and a gun dropped with the silencer off lies on the floor without it.
- The weapon slot on your HUD, the kill feed and the death panel show CS2's own unsilenced USP-S and M4A1-S icons when the silencer is off.

| Silencer off, as others see it | 1.9.1 / stage 2 before the fix | 1.9.2 |
|---|---|---|
| Third-person and dropped USP-S | silencer always shown | CS2's silencer part (2648 of 18918 triangles) hidden |
| Third-person and dropped M4A1-S | silencer always shown | CS2's silencer part (2118 of 45376 triangles) hidden |
| HUD slot, kill feed, death panel icon | usp_silencer / m4a1_silencer | usp_silencer_off / m4a1_silencer_off |

### Spray patterns

- Spray patterns now come from CS2's own weapon data. The AK-47 climbs, then pulls right, then left. The M4A4 drifts left, then right, then left, as in CS2.
- Recoil now recovers all the time, even while you fire, so taps and short bursts stay tighter, as in CS2.
- The scoped AUG and SG 553, the R8's fan, the Glock-18 and FAMAS bursts and the silencer on or off each have their own CS2 recoil.
- The MP7 and MP5-SD now share one spray pattern, as in CS2.

Spray height × width of a full magazine, against CS2's measured sprays (csstats.gg):

| Gun | 1.9.1 (error vs CS2) | 1.9.2 (error vs CS2) | CS2 |
|---|---|---|---|
| AK-47 | 9.75° × 9.88° (−12 % / +38 %) | 11.40° × 7.20° (+3 % / +1 %) | 11.06° × 7.14° |
| M4A4 | 7.93° × 7.98° (−12 % / +27 %) | 9.29° × 6.38° (+3 % / +1 %) | 9.06° × 6.29° |
| M4A1-S (silencer on) | 5.85° × 3.99° (−1 % / −14 %) | 6.15° × 4.72° (+4 % / +2 %) | 5.93° × 4.62° |
| Galil AR | 7.41° × 7.22° (+1 % / +2 %) | 7.57° × 7.19° (+4 % / +2 %) | 7.31° × 7.06° |
| FAMAS | 6.37° × 5.13° (−8 % / +5 %) | 7.23° × 4.97° (+4 % / +2 %) | 6.96° × 4.89° |

Worst error: 38 % in 1.9.1 (the AK-47's width), 3.9 % in 1.9.2.

### Weapon inspect

- Your StatTrak™ weapons now carry CS2's kill-counter module, and name-tagged weapons carry their name plate, at CS2's own positions on every gun and knife. Both stay visible during an inspect.
- The counter updates as soon as you get a kill. A StatTrak™ weapon picked up from a teammate shows ERROR!.
- Pressing E (use) or G (drop) now ends an inspect at once, like firing, scoping, reloading and switching (number keys, Q or the mouse wheel). Moving, crouching and jumping never interrupt it.
- Right click to switch the burst or the silencer also ends an inspect, and you can't start an inspect while a silencer is going on or off.
- You can inspect during freeze time. Inspect stays blocked while planting or defusing.

| Inspect | 1.9.1 | 1.9.2 |
|---|---|---|
| StatTrak™ counter / name tag on the weapon | not shown | CS2's attachment points on all 46 guns and knives (within 1.23 in of the surface) |
| E (use) / G (drop) during an inspect | inspect played on | ends it at once |
| Silencer switch during an inspect | (no silencer switch) | ends it (before the stage 2 fix the inspect played on under it) |

## Performance

### The 60 fps cap on Macs (VSync)

- Found why Macs stopped at exactly 60 fps: the game waited for the screen's refresh (VSync). New Settings → Video → VSync option.
- Desktop app: VSync Off (after a restart) lifts the cap, and Maximum FPS in game then sets the limit (Unlimited = no limit).
- With VSync off, a frame limit such as 120 now gets close to its target instead of stalling around 90.
- VSync stays On by default, so laptops stay cool and the picture never tears.
- The performance overlay (F9, or console `cl_showfps 1`) now shows fps_max, VSync, the screen's refresh rate and what holds the frame rate back (screen, CPU or GPU). On Macs it also estimates GPU time.

Uncapped frame rate, M3 MacBook Air (60 Hz screen), solo Defuse on the CS2 Dust II, 4 bots, 1920×1080, 15 s
(Chrome with the two switches the desktop app's VSync Off adds; measured on the merged 1.9.2 tree):

| | 1.9.1 | 1.9.2, VSync On (default) | 1.9.2, VSync Off |
|---|---|---|---|
| Low, Unlimited | 60.0 | 60.0 | **210** (p50 3.8 ms) |
| Low, Maximum FPS 120 | 60.0 | 60.0 | **118** (p95 12.4 ms); before the timer-frame fix 92–96 |
| Medium, Unlimited | 60.0 | 60.0 | **119** (GPU-bound; the resolution scaler steps down) |

What each fix saved: the VSync Off switch removes the 60-per-second wait (Low: 16.7 → 3.8 ms per frame). Drawing the next frame from a timer
right after the last one removes an empty animation tick that cost about one screen refresh per frame at a set limit (Low, 120: 92 → 118 fps).

### Frame rate in a match

gd-perf-stress, 1470×956 at DPR 2, 40 s fight with 10 players, 3 smokes and 2 fires a round, freeze 0, imported CS2 maps, VSync On
(as players run it). Cells: average fps / 1 % low (1000 ÷ p99 frame time) / frames over 33 ms. The 60 Hz screen holds the average at 60.

| | Dust II | Mirage | Inferno | Nuke | Overpass | Ancient | Anubis | Cache |
|---|---|---|---|---|---|---|---|---|
| Low, 1.9.1 | 60 / 53.5 / 0 | 60 / 53.5 / 0 | 60 / 54.1 / 0 | 60 / 54.1 / 0 | 60 / 53.8 / 0 | 60 / 53.5 / 0 | 60 / 53.8 / 0 | 60 / 56.8 / 1 |
| Low, 1.9.2 | 60 / 56.5 / 0 | 60 / 56.5 / 0 | 60 / 56.8 / 0 | 60 / 56.5 / 0 | 60 / 56.5 / 0 | 60 / 56.8 / 0 | 60 / 56.5 / 0 | 60 / 56.5 / 0 |
| Medium, 1.9.1 | 60 / 56.5 / 0 | 60 / 56.5 / 0 | 60 / 53.5 / 0 | 60 / 53.5 / 0 | 60 / 53.5 / 0 | 60 / 53.5 / 0 | 60 / 53.8 / 0 | 60 / 53.5 / 0 |
| Medium, 1.9.2 | 60 / 54.3 / 0 ¹ | 60 / 56.5 / 0 | 60 / 56.5 / 0 ¹ | 60 / 56.5 / 0 ² | 60 / 54.3 / 0 ² | 60 / 53.5 / 0 ² | 60 / 56.5 / 0 ² | 60 / 56.8 / 0 ² |

The 1.9.2 rows are the final release/1.9.2 tree (all five stages merged), measured in one pass; no shader was built mid-fight on any map.
Draw calls stay within 1.9.1's (Low Dust II 408, Medium Overpass 604) and the triangles drawn fell about 15 % (Medium Dust II 3.31 M → 2.88 M).

¹ Re-run after a 4-minute cool-down. These two came right after the 8 Low maps: Dust II had 2 frames over 33 ms (max 50 ms), Inferno 59.7 fps.
² After a 5–6 minute cool-down. Run straight after 30 minutes of back-to-back runs, the fanless laptop heat-soaked: the GPU slowed, the
resolution scaler stepped down (1.21 → 0.85 / 0.75) and these maps fell to 55.3–58.1 fps. The game's own main-thread time per frame was
the same as in 1.9.1 in those runs, so this is the laptop's heat, as in 1.9.1's heat-soaked runs, not a 1.9.2 change.

Desktop app, VSync Off (Settings → Video), the 1.9.2 tree in Electron 33, CS2 Dust II, 4 bots, 1920×1080, Maximum FPS Unlimited:
Low 59.5 → **227 fps**, Medium 59.5 → **98 fps** (VSync On → Off). The cap is lifted.

### Medium on weak hardware

- New: Settings → Video → Dynamic resolution (Auto / On / Off). Auto keeps it on for Very Low, Low and Medium and off for High and Ultra.
- New: a built-in benchmark. Run `npm run bench` to get your average fps and 1 % lows on Dust II, Mirage and Inferno (10 bots, smokes and fires).
- Faster map drawing on Medium and up: about a quarter fewer draw calls on the CS2 maps, the same picture.
- Props that can move (Inferno's pots, doors) cost nothing per frame while they stand still.
- The performance overlay and Settings now show VSync as off in a Chrome started with the desktop app's VSync Off switches.

Known limit: the target (Medium at 1080p holding 60 fps with a 1 % low of 45 or more on an M1 8 GB or an Intel UHD 620 laptop) is
**not shown**. `npm run bench`, Medium 1920×1080, 10 fighting bots, imported CS2 maps (average / 1 % low):

| Main thread | Dust II | Mirage | Inferno |
|---|---|---|---|
| M3 at full speed (CPU ×1, quiet machine) | 60 / 57.2 | 60 / 56.4 | 60 / 56.9 |
| CPU slowed ×2.5 (close to an i5-8250U / M1) | 59.7 / 41.3 | 59.7 / 37.1 | 56.9 / 21.2 |
| CPU slowed ×4 | 42.9 / 15.4 | 41.4 / 19.9 | 44.1 / 21.9 |
| Final 1.9.2 tree, CPU ×1 | 60 / 56.5 | 60 / 56.5 | 60 / 56.4 |
| Final 1.9.2 tree, CPU ×2.5 | 59.9 / 52.0 | 60 / 56.6 | 59.7 / 39.9 |
| Low, CPU ×1 | 60 / 53.5 | 60 / 53.5 | 60 / 53.7 |

At ×2.5 the slow frames are 18–20 ms (render 12–14 + update 4–6 ms) at teleports, throws and Inferno's first 1.5 s; about 25 % more
main-thread time has to go. With an emulated weak GPU (gpuload 28) Dynamic resolution lifts Dust II from 56.5 / 28.8 to 59.7 / 39.9.
The real M1 and UHD 620 machines have not been measured: run `npm run bench` there.

## Graphics, models and skins

Map graphics (the maps' own materials, lightmaps, reflections and texture formats) was skipped by choice,
to keep the frame rate cheap. The maps look exactly as in 1.9.1. Everything below has a Low path that costs almost nothing,
and nothing here makes Medium slower.

### Water

- Waist-deep water now slows you to CS2's 90 % (was 80 %).
- Molotovs and Incendiaries fizzle when they burst in water, and fire no longer spreads onto water, as in CS2.
- Swimming in deeper water plays CS2's swim sounds, and the world sounds muffled when your view goes under water.
- Jumping or falling into water splashes louder the harder you land.
- On High and Ultra, water now refracts what lies beneath it. Low and Medium keep the plain water they had.

### Player models (agents)

- Other players' legs now match how fast they really move: no more sliding feet when walking or running.
- When other players turn on the spot, their feet stay planted while their upper body follows their aim.
- Other players now jump, land and climb ladders with CS2's own animations.
- Hitboxes follow the animated body: a shot at a running player's legs hits where you see the legs.
- Shots, muzzle flashes and tracers from other players come out of their gun's muzzle.
- Player models use lighter versions at a distance, so crowded fights cost less to draw.

### Weapons

- Every gun now uses CS2's own metal, roughness and normal maps, in your hands and in other players' hands.
- The Glock-18 and P250 no longer look flat, and a Glock on the ground or in another player's hands is CS2's own model.
- The R8 Revolver no longer shows a scrambled texture.
- Spent shell casings are CS2's casing models instead of small boxes.
- Guns far away are drawn with less detail (sooner on Low), so big fights cost less to draw.
- New console command: `viewmodel_fov 54–68` sets the field of view of your own gun.

### Icons

- Every weapon icon (buy menu, Dropped Weapons, Loadout, kill feed, death panel, HUD) now uses CS2's own icons from your imported CS2 files.
- The Terrorists' default knife shows CS2's T knife icon in the kill feed and the HUD.
- The scoreboard has CS2's status column: an icon for dead players, the bomb carrier and defuse kits, in place of emoji.
- The Loadout screen shows default weapons with CS2's icons.

### Bodies (ragdolls)

- Bodies fall with CS2's own push: every gun knocks a body as hard as in CS2. An AWP or a close shotgun blast throws it furthest, and a headshot snaps the head back.
- HE grenades and the C4 push bodies already lying on the ground, and two grenades going off together both push them. The C4 moves them when its blast wave reaches them.
- Bodies slide and settle with CS2's friction and come to rest without jitter, never inside walls or floors.
- Up to 20 bodies stay on screen, as in CS2; the oldest disappears first.
- Low and Very Low use a cheaper ragdoll solver.

### Skins for every gun

- Every gun now takes CS2 finishes, the AUG included (12 finishes from your CS2 install).
- The Zeus x27 takes skins too: Olympus, Dragon Snore, Charged Up, Tosai, Electric Blue and Swamp DDPAT, with StatTrak and a name tag.
- A dropped or picked-up Zeus keeps its owner's finish, like a gun.
- Wear shows CS2's short exterior labels (FN, MW, FT, WW, BS) in the loadout and skins menus.

### Smoke at CS2's size

- Smoke grenades are now CS2's size: a cloud 144 units in radius (288 across) and about 150 high. Since 1.5 they were 164 in radius and 30 % taller.
- One-way gaps and lines past the edge of a smoke now work as in CS2.
- A smoke on a fire puts out flames within about 50 units of it, a little less than before, because the cloud is smaller.
- The smaller cloud has fewer cells, so it costs a little less to draw on every preset.

## CS2 value fixes

Each value on the parity list, checked against CS2. "Install" is the local CS2 (weapons.vdata, items, models);
"depot" is Valve's own shipped cfg / convar dump as mirrored by SteamDatabase GameTracking-CS2 (exact Valve files,
tagged [WEB-depot] in GAME-RULES.md). The CS2 install has no game binaries, so rules that live only in Valve's code
cannot be read from it; those keep GD's value with its tag.

| Value | GD before | CS2 | Source | Result |
|---|---|---|---|---|
| Crouched eye height | 46.045 HU | not in any file | install has no vdata / cvar for it; CS2's measured standing eye 64.0626 = CS:GO's VEC_VIEW | **kept** [CS:GO] |
| Fall damage | 580 / 1024 HU/s, (v − 580) × 100 / 444 | `sv_falldamage_scale 1`; thresholds not in any file | depot convars.txt | **kept** [CS:GO]; scale confirmed 1 |
| Tagging, per weapon | weapons.vdata Large / Small | same 35 values | install weapons.vdata (prefabs resolved) | **confirmed** [CS2] |
| Tagging, SMGs | 0.5 fallback | each SMG prefab sets 0.0 / 0.0 (the shared smg prefab: 0.53 / 0.3) | install weapons.vdata | **kept** [GD] (how CS2 reads a 0 is in code) |
| Tagging scale | none | `mp_tagging_scale 1` | depot convars.txt | **confirmed** (no change) |
| Tagging delay | at once | 2 ticks after the damage (`sv_predictable_damage_tag_ticks 2`) | depot convars.txt; Valve release notes 8/14/2024 | **fixed**: 31.25 ms after the hit |
| Aim punch from hits | 0.06°/HP, × 0.15 armored, 4° cap | `mp_flinch_punch_scale 3`; formula not in any file | depot convars.txt | **kept** [GD] |
| Arm / neck armor | armored, × 1 | arms armored (public CS2 damage tools); neck not documented | [WEB] | **kept** |
| Armor rounding | HP floored, armor lost rounded up | not in any file | — | **kept** [GD] |
| Zeus recharge | 30 s ("75 % sure") | `mp_taser_recharge_time 30` | depot convars.txt | **confirmed** 30 s |
| C4 beeps | max(0.15, 0.1 + 0.9 × left / 40) s | not in any file | — | **kept** [CS:GO] |
| Plant / defuse award | $300 / $300 | `cash_player_bomb_planted 300`, `cash_player_bomb_defused 300` | depot gamemode_competitive.cfg | **confirmed** |
| Planted C4 on CT radar | always shown | engine code; no cvar or file | — | **kept** (spotted rule off) |
| Deathmatch armor on respawn | none given; bought armor carried over | full vest + helmet every spawn (`mp_free_armor 2`) | depot gamemode_deathmatch.cfg | **fixed** |

- Deathmatch: every spawn now comes with a full vest and a helmet, as in CS2. A vest shot away is refilled at your next respawn (or free from the B menu).
- Being shot slows you a moment later (about 1/32 s), as in CS2, instead of at the same instant.
- Shots at a player under spawn protection no longer wear down their armor.
- The Zeus recharge (30 s) and the $300 plant and defuse awards are now confirmed from CS2's own settings.

## Settings → Video → Colour

- New Settings → Video → Colour: set Gamma, Contrast, Saturation and Colour temperature to your taste, with a live preview.
- One-click looks: CS2 default, Vivid, Warm, Cool and Night-friendly, plus Reset.
- Only the game world changes. HUD, radar and menus keep their colours, and your choice is saved on your computer and never sent to the room.
- Free on every preset: the colour is part of the existing final pass, and the default picture is exactly as before.

## Your CS2 files

1.9.2 uses more of your CS2 files: the swim and new footstep sounds (Nuke's vents and grates), the
unsilenced USP-S and M4A1-S shots and the silencer's screw sounds, CS2's shell casings, the guns' metal and roughness
maps, the agents' ladder and jump animations with lighter far-away versions, the hit boxes that follow the moving body,
the T knife and scoreboard icons, the ragdolls' friction, and AUG and Zeus skins. Without them the game keeps what it had
in 1.9.1 for each of these.

- **Easiest:** on a computer that already has the 1.9.1 assets, go to **Settings → Game → Models and maps → Import asset
  pack** and choose `Global Defensive 1.9.2 Update.zip` (made with the last command below).
- **From your own CS2 install:** run these in Terminal, in this folder. Each importer backs up what it replaces first.

```bash
APP="$HOME/Library/Application Support/Global Defensive"
# Sounds: swimming, Nuke's vent and grate steps, grenades in water, the silencer off / on and the burst toggle
SIL=$(node -e "import('./dist/gd-weapon-modes.js').then(m=>console.log(m.SILENCER_EVENTS.map(e=>'sil.'+e).join(',')))")
node tools/import-cs2-sounds.mjs --assets "$APP/assets" --only water.swim,nade.water,nade.he.water,step.metalvent,land.metalvent,step.metalgrate,land.metalgrate,gun.usps_off.fire,gun.m4s_off.fire,gun.m4s_off.far,gun.mode.switch,$SIL
# Guns: CS2's metal, roughness and normal maps, then the shell casings
node tools/cs2-fp/weapon_pbr.mjs --install --assets "$APP/assets"
node tools/import-cs2-casings.mjs --assets "$APP/assets"
# Agents: the ladder / jump clips, the moving hit boxes, then the far-away versions (run the LODs last)
node tools/import-cs2-agent-clips.mjs --assets "$APP/assets"
node tools/import-cs2-sleeves.mjs --hitboxes-only --assets "$APP/assets"
node tools/make-cs2-agent-lods.mjs --assets "$APP/assets"
# Icons: the T knife, the silencer-off guns and the scoreboard status icons
node tools/import-cs2-killfeed.mjs --out "$APP/assets/icons/killfeed"
# Ragdolls: CS2's body friction
node tools/import-cs2-ragdoll.mjs --out "$APP/assets/ragdoll"
# Skins: every gun, now with the AUG and the Zeus x27 (needs ~/CS2-extract/export/weapons/weapon_rif_aug.glb)
node tools/import-cs2-skins.mjs --install --assets "$APP/assets"
# An update pack for your other computers: only the files changed since the 1.9.1 pack
node tools/make-update-pack.mjs --since 2026-11-16T20:22 --label 1.9.2
```

## Known limits

- Some values can't be read from the CS2 install, because it has no game code: crouched eye height, fall damage, aim punch
  from hits, armor rounding, tagging, C4 beep timing, the spray table's decay rules, the burst toggle's cooldown and the
  ragdoll push scale. These keep CS:GO's or GD's value and are marked as such in [GAME-RULES.md](GAME-RULES.md) (section 11).
- Jumping and landing still use the pre-2026 stamina rules, and the ladder climb stays at 200 HU/s: neither could be
  measured in CS2 on this computer.
- Medium at 1080p holds 60 fps on the M3, but on a slower CPU (×2.5) its 1 % lows drop to 40–52 fps (Inferno 39.9), below
  the 45 target. Real M1 and Intel UHD 620 laptops have not been measured: run `npm run bench` there.
- A CS2 skin finish looks the same whatever its pattern seed: GD bakes each CS2 finish once. The seed only moves GD's own
  finishes.
- As in CS2, everything on the ground is cleared at the start of each round. Defuse keeps at most 48 items on the ground.
- Your body has CS2's full width only in vents, doorways and narrow ways; elsewhere it keeps GD's narrower width.
- The win panel stays for the whole round end (7 s), not CS2's 3 s.
- Other players' agents get GD's own lighter far-away versions (CS2 ships only one), and far-away guns use GD's own LODs.
- The R8 Revolver's normal map is still flat; Overpass and Cache wet and mud footsteps need a map re-import.
- A host restart (a new match) opens the team menu again for players who already have a side; their sides are kept.
- Not in 1.9.2, by choice: the maps' own CS2 graphics (materials, lightmaps, reflections), water putting out fire beyond
  the molotov fizzle, third-person spectating, and bigger bot changes (bots still don't buy armor or grenades, throw, crouch or
  climb ladders).
- Everything listed under Known limits in [UPDATE-1.9.1.md](UPDATE-1.9.1.md) and [UPDATE-1.9.0.md](UPDATE-1.9.0.md) still
  applies, except where 1.9.2 changed it (the 150 ms fire delay after a defuse now follows live CS2).
