# Global Defensive 1.9.13

Created by **Darja**.

1.9.13 fixes the frame drops on Windows laptops with Intel graphics and makes the shooting work like CS:GO. On the owner's Dell Latitude 5550, 1.9.12's
performance test compared the three graphics backends:

| Backend | In the match | Empty scene | Late frames |
|---|---|---|---|
| Direct3D 11 (Windows' default) | 55–56 fps | 55 fps | several a second (p95 33 ms) |
| OpenGL | 60 fps | 60 fps | none |
| Vulkan | 60 fps | 60 fps | none |

Direct3D 11 missed a screen refresh several times a second even with nothing drawn. That caused the stutter and
the hitches in mouse movement.

What is in it:

- **Graphics backend Auto (Windows).** Until you pick a backend yourself, the Windows app checks the graphics chip when
  it starts. On Intel graphics it uses OpenGL, then Vulkan if OpenGL does not work, then Direct3D 11. The first start
  after installing may restart the app once, quickly, before any window opens. Other graphics chips (NVIDIA, AMD) keep
  Direct3D 11. Settings → Video → Graphics backend shows the one in use with "(Auto)". Picking one there turns Auto off
  for good. A backend you already picked in 1.9.8–1.9.12 is kept.
- **Safety net.** If the backend Auto picked gives no 3D on the graphics chip (software drawing, no WebGL, or a start
  that never got going), the next start uses the next backend.
- **Medium holds 60 on Windows.** Medium on Windows keeps the full map, live shadows and bloom, and drops what costs most
  for the least on screen: the blurred glass behind the HUD becomes a flat dark fill (as on Low), the map's baked light
  pictures cap at 4096 px, and the picture may shrink further (down to 0.6 of the pixels, from 0.75) when a heavy moment
  would drop below 60. The Mac's Medium is unchanged.
- **Shooting as CS:GO.** Compared against CS:GO's last weapon file (CS:GO 1568, May 2023), only the shooting changed:
  - Every gun's accuracy, recoil and spray seed now equal CS:GO's. CS2 had kept them for 30 of the 35 guns. The MP9
    (crouched 5.5, jumping 18.43, recoil 19), MP7 and MP5-SD (crouched 5.92), FAMAS (standing 9.85, crouched 7.39) and the
    Zeus now take CS:GO's numbers.
  - **The spray resets at CS:GO's speed.** After you let go of the trigger, the spray falls back to its start as fast as
    the gun's accuracy recovers: to a tenth in the gun's own CS:GO recovery time (AK-47: 0.37 s, 0.51 s after a long
    spray). Before, a full AK spray took about 2.5 s to reset, so the first bullets of the next burst flew high. Valve
    never published this rule; it uses each gun's own CS:GO numbers and matches the ~0.5 s players measure.
  - **The view kicks at once.** The camera shows 45 % of the recoil the moment it happens, as CS:GO draws it. Before, it
    eased in and trailed the bullets by about 26 ms.
  - Checked and already as CS:GO: the first shot standing still (AK-47: a 0.4° cone), counter-strafing (no movement
    spread at or under 34 % of the gun's speed), the 2× recoil on the bullets with 45 % on the view, and the spray patterns.
  - Damage, prices, movement and everything else are unchanged.
- **Quit never hangs.** Quitting waited for every open connection of the game's built-in room to finish before closing
  them, so one request still in flight could keep the app open (seen once on the Windows build machine). The room now
  closes them at once.

The Mac's graphics are unchanged; the shooting changes apply everywhere.

Known limits:

- Released on the unit tests only (the browser tests, speed runs and LAN gate were not run).
- Auto was measured on one Intel laptop. If a different Intel PC looks wrong or stutters with OpenGL, pick Vulkan or
  Direct3D 11 in Settings → Video → Graphics backend.
