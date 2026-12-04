# Global Defensive 1.9.6

Created by **Darja**.

1.9.6 brings a new mode: **Night Defuse**, Defuse at night on every map. It plays alone with bots or over LAN.

What is in it:

- **Night Defuse.** Play → Mode "Night Defuse". The rules, maps, money and rounds are Defuse's. Only the light is
  different. The host picks the mode, and every player in a LAN match sees the same night.
- **A dark night.** There is no sun and no fog, and the sky is almost black. Inside buildings there is no light at all.
  Outside, a little moonlight shows the walls and the ground, and it stops at roofs and doorways.
- **Moonlight for the host.** M → HOST → Moonlight, from 0 % (only the flashlights light anything) to 100 %. The
  default is 25 %. The change reaches every player.
- **A flashlight on every gun.** It is on at the start of each life, on every gun, the knife and the pistols too. **L**
  switches it off and on. Other players see your beam and the glow at your gun, so a lit flashlight gives you away.
- **Night vision goggles.** $1250 in the buy menu (B → Gear). **V** switches them on and off. You keep them from round
  to round while you live, and lose them when you die.
- **Tactical Flashlight.** $500 in the buy menu (B → Gear): a beam six times brighter, reaching about twice as far and
  a little wider. Kept while you live, lost when you die, like the goggles. Other players see the stronger beam too.
- **Bots at night.** Bots carry their flashlights on. In the dark they see an unlit player only close by. They see you
  from far away when your flashlight is on, when you have just fired, or when you stand in their beam.
- Both items can be refunded in buy time, like everything else in the buy menu.

What is not as CS2 yet (said plainly):

- CS2 has no night mode, so the night's look, the flashlight's strength and the goggles' price are ours (the goggles'
  price is CS 1.6's).
- The maps' own street and room lamps give no light at night. Their light, copied from the daytime lighting, lit whole
  walls where no lamp could be seen, so it is off for now.
- Guns and props lying on the ground are not lit by the flashlights.
- A flashbang is no stronger through the goggles.
- Speed, said plainly: measured on one Apple M3 MacBook Air only, Medium, 1920×1080, with four flashlight beams lit at
  once. Dust II, Mirage and Inferno hold 60 fps (1 % low 54 to 57). Without the 60 fps cap the night costs about a
  fifth of the frame rate (Dust II 110 → 88, Inferno 91 → 68), so a slower computer feels it more than by day.

For the people who build it: `dist/gd-night.js` (the rules), `dist/gd-night-view.js` (the look, the beams),
`dist/gd-night-shade.js` (the map's shader at night), `dist/gd-nv-pass.js` (the goggles), `tests/gd-night.mjs`.
