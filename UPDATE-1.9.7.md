# Global Defensive 1.9.7

Created by **Darja**.

1.9.7 makes Night Defuse a real night: what no light reaches, you do not see.

What is in it:

- **Nothing glows in the dark.** Players, the guns they hold, guns on the ground and the bomb are now lit only by the
  flashlights that reach them. Out of every beam they are black. Before, they stayed grey in a black room.
- **Moonlight on players.** A player standing under the open sky takes a little moonlight, as the ground does, and the
  host's Moonlight (M → HOST) changes it. Under a roof there is none. Guns and the bomb on the ground take no
  moonlight: outside they are dark shapes until a beam finds them.
- **Your own hands and gun.** They were sky blue at night. Now they are dark, with a little light from your own
  flashlight while it is on, and a little moonlight under the open sky.
- **The radar at night.** An enemy shows red only when someone on your team has a clear line to him and either has
  him in a flashlight's beam or has night vision goggles switched on. With the flashlight off and no goggles, your
  team's radar shows no enemy you could not see. An enemy who fires an unsilenced gun close to you still shows for a
  moment, as by day.
- **A flashlight that looks like one.** The beam has a bright middle, a dimmer ring round it and a soft edge. It
  trails your turn very slightly, as a light on a gun does. The beams of other players are much fainter in the air.

What is not as CS2 yet (said plainly):

- CS2 has no night mode, so all of this is ours.
- The bomb's small blinking light still shows in the dark.
- A flashlight's beam does not stop at a wall for players and guns: someone standing just behind a corner, inside the
  cone, is lit.
- Speed, said plainly: measured on one Apple M3 MacBook Air only, Medium, 1920×1080. All eight maps hold 60 fps by
  day (1 % low 54) and at night with four flashlight beams lit at once (1 % low 54 to 57). The numbers fall when the
  computer is busy with something else or hot. No other computer was measured. With that Mac's processor slowed to
  half speed in the browser, Dust II and Inferno still hold 60 fps at night. Slowed to a quarter, they do not: 52 and
  49 fps by day, 52 and 42 at night. A computer that slow needs Low, as it did in 1.9.6.
- LAN, said plainly: two browsers on one computer, a clean network and a simulated Wi-Fi, pass. With four browsers on
  that one computer the fourth took about 100 seconds to load Dust II and Inferno (40 on the other six maps).

For the people who build it: `dist/gd-night-shade.js` (`gdSpotsAt`, `gdCone`, `NIGHT_FP`), `dist/skin-render.js`
(`NIGHT_TP`), `dist/cs2-agents.js` (`readableShader`), `dist/gd-radar-spot.js` (`nightShows`), `tests/gd-night.mjs`.
