# Global Defensive 1.9.8

Created by **Darja**.

1.9.8 fixes spraying on Windows, measures input latency, fixes a day match after a night match, finishes the night
vision goggles, and makes the mouse turn exactly as in CS2 at any frame rate.

What is in it:

- **Spraying on Windows.** Holding the left button to spray could stop after the first bullets as soon as you pulled
  the mouse down. This happened most after a menu, the buy screen or Escape, when the click that takes the mouse also
  fires. On Windows, a mouse move under the game's raw mouse input reports the left button as held only if that input
  saw the press, and that click came before it started. GD took such a move for a released button and stopped firing.
  Now, on Windows, a move stops a spray only if earlier moves of the same spray showed the button held. Letting go of
  the button, losing the mouse or switching windows still stops it at once. Mac is unchanged.
- **Input latency, measured.** The performance overlay (F9) has a new line: how long from your mouse movement or click
  to the frame that shows it being handed to the graphics card. The time the graphics card, Windows and the screen
  add comes on top, and the line cannot see it. For the whole click-to-screen time, type `gd_latency_test 1` in the
  console: a bar on the right edge of the picture turns from black to white on the first frame after each left click.
  Film the mouse and the screen with a phone in slow motion (240 fps) and count the frames from the click to white.
  Film CS2's muzzle flash the same way to compare.
- **The day after a night.** Playing a Night Defuse match could leave its mark on the next day match: a night on one
  map and then a day match on another could switch fog on for a map that has none. Now each map keeps its own day
  light (sun, fog, exposure, bloom) as it loaded. Night is built from it and never writes it, and leaving night
  rebuilds the day from it. Checked on all eight maps, day → night → day: every lighting value after the night is
  the same as before it, and the pictures differ no more than two day matches in a row do.
- **Night vision goggles.** $3,500 (CS 1.6 sold them for $1,250; CS2 has none), in the buy menu's Gear column in Night
  Defuse only, for either side, one pair each. They can be refunded during the same buy time and Re-Buy buys them
  again; Full/Auto buy and bots never buy them. A survivor keeps them into the next round, as with armor. Death,
  halftime, overtime and a side change take them away, and they are never dropped. V switches them on and off, and
  only the wearer hears the switch.
- **The mouse, 1:1 with CS2.** One mouse count turns the view 0.022° × your sensitivity, as in CS2, at any frame
  rate and at 100, 125 or 150 % Windows display scaling. Before, one frame could turn at most 1,200 counts, so a fast
  flick on a slow computer came up short. The performance overlay (F9) now shows the mouse: raw input or not, counts
  per frame, and events per second.
- **Windows: VSync off by default.** On a Windows office laptop the game ran low and uneven with VSync on: a frame
  that took a little longer than the screen's refresh waited for the next one, so the picture jumped between 60 and
  30 frames a second. The Windows app now starts with VSync off, so each frame shows when it is ready. Windows still
  shows a window once per refresh, so the picture does not tear in a window. If you chose VSync yourself in
  Settings → Video, your choice is kept; to get the new default, set it to Off. The Mac keeps VSync on.
- **Windows: graphics backend.** Settings → Video in the Windows app: Direct3D 11 (the default), OpenGL or Vulkan,
  for a PC whose Direct3D 11 driver stutters. It applies after a restart. The Windows app also draws on a
  low-latency canvas, and a window that another window covers keeps running at full speed.

What is not as CS2 yet (said plainly):

- CS2 has no night mode and no night vision goggles, so those are ours.
- Windows was not measured on a real Windows computer for 1.9.8. The VSync change and the spray fix follow from how
  Windows and Chrome work and from tests on a Mac; the latency tools above are there to measure it on your PC.
- An office laptop, imitated on the Mac (Low, the processor slowed to a quarter, extra graphics load, 1920×1080 at
  125 %): about 54–56 fps on average on all eight maps, with stutters (1 % low around 26 fps) — the processor's work
  per frame (about 14 ms) is close to a 60 Hz frame (16.7 ms). 1.9.7 measured the same way: the same.
- The spray fix was tested by imitating Windows' mouse input in Chrome on a Mac (a Practice match: a full 13-shot AK
  spray in 1.2 s while the mouse pulls down), not on a Windows PC.
- The goggles' green picture is on your own screen only; how long a flashbang blinds you through them does not change.
- Speed, said plainly: measured on one Apple M3 MacBook Air only, Medium, 1920×1080, the Mac cooled down. All eight
  maps hold 60 fps by day and at night with four flashlight beams (1 % low 53–57), as 1.9.7, except one night run on
  Cache that had stutters (1 % low 38; 1.9.7's run did not). The Mac slows when it is hot, both versions alike.
- LAN, said plainly: two browsers on one computer. 42 of 48 browser tests passed. The other six failed on 1.9.7 as
  well: three were tests out of date and are fixed; one (smoke size) was set aside; and two are older game issues:
  a bomb dropped at your feet comes back to you after 2–3 seconds instead of CS2's 1 second, and in the test of every
  gun's finish, one dropped gun (a different one each run, 1 of 50) was not confirmed in its finish on the ground.

For the people who build it: `dist/gd-mouse.js` (`createTriggerGuard`), `dist/gd-latency.js`,
`tests/browser/gd-windows-spray-e2e.mjs`, `tests/gd-latency.mjs`, `dist/cs2-render.js` (`DAY_LIGHT`), `dist/gd-exposure.js` (`GD_LOOK_DAY`),
`dist/gd-night-view.js`, `dist/gd-night.js` (`NV_PRICE`), `dist/gd-vsync.js` (`ANGLE_BACKENDS`),
`tests/gd-day-after-night.mjs`, `tests/browser/gd-day-after-night-shots.mjs`, `tests/gd-nvg-rules.mjs`,
`tests/gd-mouse.mjs`.
