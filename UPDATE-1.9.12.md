# Global Defensive 1.9.12

Created by **Darja**.

1.9.12 targets the last frame drops on Windows laptops. 1.9.11's performance test on the owner's Dell Latitude 5550
(Intel graphics) gave 54–58 fps on both Very Low and Medium. The rate stayed the same with the map removed and the
picture halved, so the drops do not come from the game's drawing. About 3–6 times a second, a finished frame waited one
extra screen refresh on its way to the display.

What is in it:

- **Fullscreen really covers the screen on Windows.** The app's menu bar (File · Edit · View · Window) stayed visible in
  Fullscreen, so the game's picture stood 26 px short of the screen (1920×1054 on a 1920×1080 display). A picture that
  does not cover the whole screen cannot go straight to the display: Windows blends it with the menu bar every frame.
  Fullscreen now hides the menu bar on Windows. Windowed mode keeps it, and the Mac is unchanged.
- **The performance test shows the screen size** and "(covered)" when the game fills it, so a log shows whether the
  game had the whole screen.

How to test on a Windows laptop:

1. Settings → Video → Display mode → **Fullscreen**. The menu bar should disappear.
2. In a match, press Esc → **Performance test (25 s)**, keep still, then press Copy and send the table. Its first lines
   should read "screen 1920×1080 (covered)".

Known limits:

- Released on the unit tests only (the browser tests, speed runs and LAN gate were not run). Nothing about the game's
  look or rules changed.
- Whether this removes the drops is for the Latitude's test to show. If it does not, Intel's Panel Self-Refresh (Intel
  Graphics Software → Power) is the next setting to try.
