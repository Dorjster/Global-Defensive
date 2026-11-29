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
  finish. And when the host bought a gun, a guest first saw it plain, with no finish, and only then in its CS2 finish:
  0.3 to 1.9 s later in a live Dust II round on Medium (AK, Galil, Tec-9), 0.4 to 0.9 s in Deathmatch on Low.
- **After:** every finish a player has picked is loaded ahead on every other player's computer as a small 128-pixel picture,
  also in the middle of a fight (slowly, one finish every 1.5 s, the most recently picked first). A gun someone buys wears
  its finish from the first frame it is drawn, from that small picture, and switches to the sharp one when it arrives. The
  small pictures cost about 0.17 MB of graphics memory per finish; the sharp one comes from the browser's cache, so nothing
  is downloaded twice.
- The check forces nothing. A guest, alive and out of every menu, watches the host buy, hold and drop each gun, and his
  page looks at the gun on every frame from before the buy. It now fails if any frame shows the gun plain or in the
  built-in stand-in. The old check only failed on the stand-in, so it missed the plain gun.
- The check now also runs in competitive (defuse on Dust II). As in a real match, the skins are picked first, in the warmup
  (a pick in a live round only counts from the next round), and each gun is then bought in a live round's buy time, from
  the side that can buy it.
- A player's own AUG and Zeus are drawn from their CS2 bakes with StatTrak and name tag; a Zeus picked up from someone
  else reads ERROR!, as in CS2. Dropped guns wear the finish at once. The host's CS2 gloves show on her agent.
- With nothing new to load, the skin and glove loaders don't wake at all (0 timers, 0 frame callbacks over 5 s).
- Measured with a LAN guest alive and out of every menu, his page looking at the host's gun on every frame:
  - Deathmatch on Freight Yard, all 35 guns, on Low and on Medium: every gun wore its CS2 finish from the first frame the
    guest saw it. 0 plain frames, 0 stand-in frames. Dropped, the gun on the ground wore it at once (within 4 ms). Run on
    the code before this fix, the same check failed all 8 guns it tried: each showed plain for 9 or 10 frames first.
  - A live Dust II round (competitive), 8 guns on Medium (AK, Galil, Tec-9, Sawed-Off, G3SG1, MAG-7, AUG, Zeus) and 8 on Low
    (the SCAR-20 instead of the Galil): the same, 0 plain frames.
  - The host's CS2 gloves showed on her agent, and the guest's own AUG and Zeus were drawn from their CS2 bakes.
  - The same live Dust II round with the guest playing in the desktop app (a copy running this version) on Low: AK,
    Sawed-Off, MAG-7 and AUG wore their finish from the first frame, the gloves showed, the loaders stayed idle.
- No lag measured from this change: on Inferno with no fps cap, the version before it and this one each ran twice on Low and
  on Medium, in turns. Low: 53.6 and 84.5 fps before, 77.6 and 87.3 after. Medium: 64.7 and 68.2 before, 70.9 and 54.1
  after. The runs swing by up to 30 fps on their own (other programs were running on the test computer), and neither
  version is ahead. The change adds no work per frame.
- The guest's camera in these checks now stands about 2 m from the host's gun, at a spot with no wall in between, so the
  pictures show the gun's finish and the gloves (the old ones were taken from half a metre off the gas mask).
- One limit: a finish picked in the middle of a fight reaches the other players as a small picture after about 1.5 s
  (18 picks at once took 25–29 s, the newest first). A gun bought before its small picture arrives still shows plain until
  it does. Skins picked before the round (in the warmup, the freeze time or a menu) load at once.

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

