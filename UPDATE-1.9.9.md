# Global Defensive 1.9.9

Created by **Darja**.

1.9.9 is for Windows laptops without a graphics card. On an office laptop with Intel graphics (tested by the owner on a
Dell Latitude 5550), 1.9.8 had mouse lag and stutter in matches, and the graphics chip ran at 100 % even in the menu.
The Mac is unchanged.

What is in it:

- **VSync is On again by default on Windows.** 1.9.8 started the Windows app with VSync off. On the laptop that made
  stutter worse: the game drew frames on its own timer while Windows showed them on the screen's timer, and the two
  drifted apart. A VSync you saved yourself is kept, so if you turned it off in 1.9.8, set Settings → Global
  Defensive → VSync to On and restart the game.
- **The menu no longer keeps the graphics chip busy.** The start screen covers the whole window, but the 3D view under
  it was still drawn every frame, which held the laptop's graphics at 100 % in the menu. It is not drawn while the
  start screen is up.
- **Auto picks Very Low for built-in graphics on Windows.** With Graphics preset on Auto, a Windows PC with ordinary
  built-in graphics (Intel office-laptop chips) now starts on Very Low instead of Low. A Windows PC with a graphics
  card, and the Mac, keep what they had. A preset you chose yourself in Settings is kept.
- **New Lowest preset (Windows only).** Below Very Low: the picture at half size (the automatic resolution can go down
  to 40 % in heavy moments), no image post-processing at all (no sharpening or smoothing pass), the smallest
  textures, at most 16 bullet marks and 2 falling bodies. On Auto, Windows can step down to it by itself when Very
  Low cannot hold 60 fps. The picture is softer; that is the price of the speed.

Graphics settings change only what your own screen shows. Hits, damage, movement, smoke (who is hidden), flashes,
radar and props are worked out the same way on every preset, so players on different presets play the same match on
LAN.

If the game still stutters on Windows, press F9 in a match: line 1 shows the frame rate and what limits it (GPU or
CPU), line 3 the preset and picture size. Plug the laptop in and set the laptop maker's thermal mode to performance
(Dell: Dell Optimizer → Thermal Management → Ultra Performance).

Known limits:

- Released on the unit tests only, by the owner's choice: the browser tests, the speed runs and the LAN gate were not
  run for 1.9.9, and nothing was measured on a real Windows laptop before release (the owner's laptop is the test).
  1.9.9 changes only graphics settings, the menu's drawing and VSync's default, not the game's rules.
- Lowest's picture has not been compared with CS2's lowest settings; it is GD's own.
