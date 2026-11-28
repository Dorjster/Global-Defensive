# Global Defensive 1.9.4

Created by **Darja**.

1.9.4 continues the CS2 parity work after 1.9.3.

## Guns in other players' hands

1.9.3 moved the MAG-7, G3SG1 and Sawed-Off so other players no longer held them floating or by the stock. 1.9.4 checked
every gun in another player's hands on a LAN guest's screen and measured where the hands sit on each gun.

- **Before:** the Zeus x27 was held in the AK's two-handed rifle stance. The left hand was 17.8 cm from the Zeus, so it
  looked like the player held an invisible rifle with a small gun in one hand. The P2000, MAG-7, Sawed-Off, SCAR-20 and
  G3SG1 hung by a grip point guessed from each model file. On the G3SG1 the left hand was 6.6 cm off the gun, and on the
  P2000 the right hand was 5.7 cm off it.
- **After:** the Zeus x27 is held like a pistol, with the Glock's hold (CS2 holds it as a pistol too). Both hands are on it
  (2.1 and 3.8 cm from it). Its hit boxes now follow the same pistol pose.
- The P2000, MAG-7, Sawed-Off, SCAR-20, G3SG1 and Zeus x27 now hang in the hand where CS2 hangs them, using CS2's own data
  for each gun, the same way the AK and M4 already did. On another player's screen every one of the 16 guns checked has
  the right palm 1.7–3.7 cm from the gun and the left palm 2.3–5.5 cm from it.
- These guns still use the AK's (or the Glock's) body pose, not their own CS2 poses. The hit boxes are built from the body
  poses when your CS2 files are imported. Giving these guns new poses without rebuilding the hit boxes would leave the
  arms 15–23 cm away from where the shots register, so that waits for a later update.
- The Dual Berettas and the R8 keep their old grip, which already sits right (palm 1.7 and 1.9 cm from the gun). CS2's
  files for them can't be measured the same way.
- The AK, M4, Galil, Nova, XM1014, AWP, Glock and Desert Eagle are unchanged.

### Your CS2 files

The new hand positions come from your CS2 install, like the other guns'. On the computer with CS2's files they are already
installed in the game's assets folder (`holds/holds.json`; the old folder is kept next to it as `holds.bak-20261128-194checks`).
The file only adds the six guns; the guns it already had are unchanged, so 1.9.3 also hangs those six guns by CS2's bone with it. On another
computer, run once: `node tools/export-cs2-holds.mjs --out "<assets>/holds"`. Until then those guns are held as in 1.9.3,
and the Zeus x27 is held like a pistol either way.

## Skins on other players: checked in the fight

1.9.3 showed your CS2 gun finishes and gloves to the other players. Its LAN check opened the skin loader's gate itself, so it
only ever saw what a quiet moment (freeze time, a menu) loads, never a fight.

- **Before:** the check forced the gate open. It could not tell whether a guest in the middle of a fight ever sees the host's
  finish.
- **After:** the check forces nothing. A guest, alive and out of every menu, watches the host buy, hold and drop each gun.
- Measured with a LAN guest in Deathmatch on Freight Yard, on Medium and on Low, for all 35 guns (the AUG, Zeus x27 and
  Tec-9 among them): the host's CS2 finish shows on the gun in her hands within 0.9 s on Medium and within 1.9 s on Low,
  and never the built-in stand-in in between. Dropped, the gun on the ground wears it within 0.05 s on Medium and 1.1 s
  on Low. The host's CS2 gloves show on her agent within 2.5 s. A player's own AUG and Zeus are drawn from their CS2
  bakes with StatTrak and name tag; a Zeus picked up from someone else reads ERROR!, as in CS2.
- With nothing new to load, the skin and glove loaders don't wake at all (0 timers, 0 frame callbacks over 5 s).

## Inferno's fountain: checked as a player sees it

1.9.3 drew Inferno's fountain as moving CS2 water. Its checks never ran from a player's view.

- **Before (1.9.2):** the fountain was a still sheet. Seen from its rim, 0% of its pixels changed over half a second.
- **After:** on Low, Medium and High, from the rim looking down (4 m), from across B site (15 m) and from a roof 18 m away,
  the fountain moves like water. 17–54% of its pixels change over half a second.
- No jitter: from one frame to the next it changes only 3–5% as much as it does over half a second. A shimmer or flicker
  would change as much in one frame as in thirty.
- No tiling: no shifted copy of the water matches itself (best match 0.28–0.62; a repeating tile would be above 0.9).
- The extra water floor 1.9.3 draws under pools can't be seen under the fountain. At most 2 pixels show it, in a seam of
  the basin.
- No lag: in the same view, drawing the moving fountain instead of a plain sheet changes the frame's time by −1.3 to +1 ms,
  inside the plain sheet's own spread from one measurement to the next (up to 4.7 ms). In the desktop app at the rim, frames take 16.6 ms on Low and
  16.7 ms on Medium (60 fps, vsync), the same as at T spawn.
- From farther away on the ground (23–35 m), the basin's rim hides the water, as in CS2.
- The water on Ancient, Nuke and Anubis is unchanged. With the water's clock held still, the same view on both versions
  shows the same water: on Anubis the pictures are identical, on Ancient 0.02% of the water's pixels differ by more than a
  trace. On Nuke the two runs drew at different render scales, so the pixels can't be compared one to one; the same 41% of
  the view is water and the pictures match by eye.

