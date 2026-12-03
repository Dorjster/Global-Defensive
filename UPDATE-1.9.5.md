# Global Defensive 1.9.5

Created by **Darja**.

1.9.5 is about how the maps are lit, and about walking and guns as CS2 has them.

What is in it:

- **The sun stays out of rooms.** On every CS2 map the sun now lights only what it can see. Before, rooms under a roof
  were lit by the sun as if they had no roof: Nuke's B site under the vents, its A site hall and lobby, tunnels and
  rooms on the other maps looked like out of doors. The game now works out once, while the map loads, where each
  map's own roofs and walls keep the sun out. It costs nothing while you play. Loading a map takes up to one second
  longer on Low and up to two on Medium (measured on an Apple M3).
- **Nuke's sun** is taken from CS2's own map data instead of a fit (the fit was the poorest of the eight maps).
- **Pools in rooms** (Nuke's B site) no longer mirror the open sky and the sun.
- **"Rich (Ancient's look on every map)" is gone.** Every map is drawn with its own CS2 fog, colours, exposure and
  bloom — there is no Map atmosphere setting any more. If you had Rich saved, nothing breaks: you get the map's own look.
  Dust II, Mirage, Inferno, Nuke, Overpass, Anubis and Cache lose Ancient's haze and look clearer and more like CS2.
- **Guns in daylight:** every gun's finish takes the daylight look approved on the AWP (finishes other than the AWP's
  looked faded outside). Knives keep theirs.
- **One assets zip:** the asset pack import takes packs up to 16 GB (it refused anything over 3.5 GB; the full pack with CS2's finishes and gloves is 4.7 GB).
- **Walking:** Inferno's balcony room and shut doorways are open, as in CS2, and invisible sheets no longer stand in
  front of walls on any map.
- **No more freeze when a player dies.** A falling body made the game stop for a moment on the big maps (up to a third
  of a second on Inferno and Cache on Medium): the body looked through far too much of the map for what it might touch.
  It now finds the same things about ten times faster — the bodies fall exactly as before.
- **Medium and Low keep their sharpness in the desktop app.** The app misread the screen as faster than it is, thought
  every frame was late, and made the picture blurrier three times in the first 20 seconds of every match (each time a
  short stutter), on every map. It now reads the screen right: the picture only gets smaller when frames really are late.
- **Low draws less of the map.** Low sent the whole map to the graphics card every frame. It now leaves out the parts
  behind you, as Medium does (Inferno: 2.5 → 1.6 million triangles a frame). Nothing looks different.

Fixes after the first test:

- **No way out of the map.** Spots where you could fall through the ground or walk off the map (Overpass's banks, Mirage's
  palace ladder) are closed.
- **Fences and railings** keep their wires when you look at them from far away (they no longer break up into dots).
- **No phantom shots.** Another player's gun no longer seems to fire when they did not shoot, and a held trigger is let
  go when the game loses the mouse or the keyboard (no gun that keeps firing on its own).
- **Medium is sharper and steadier.** Its picture size changes only between rounds, never under the window's size.
- **Rails you jump over.** Inferno's balcony rail, Nuke's rafters and a few spots on Dust II and Overpass had an
  invisible slab from the rail up to the roof: you can jump over them again, as in CS2.
- **Doorways.** Doorways a player fits through in CS2 no longer stop you at their edges (vents keep CS2's exact fit).
- **The sun's direction** on Anubis, Cache, Dust II, Inferno, Mirage, Overpass and Ancient is now read from CS2's own
  map data, as Nuke's already was.
- **Inferno on Low**: the tools that make the light version of a map got their own settings, so Inferno's Low can be
  made lighter (the map itself is made again with the next import).
- Tests for the bomb and defuse over LAN made steadier.

What is not as CS2 yet (said plainly):

- The sun's direction is read from CS2 on every map now; Ancient's reads the same as Dust II's, which may be a
  default rather than Ancient's own. To be safe, the game only takes the sun away where no direction within 32° of it can see the place:
  deep inside a room it is right; near a door or a window the patch of sun on the floor can be bigger than in CS2.
- Players, guns on the ground and props that move are still lit by a simple sun of their own, not the map's.
- Nuke's B site floor gratings look more like panes than like CS2's dark metal grating.
- Speed, said plainly (measured on an Apple M3 laptop only — no low-end PC was at hand): on Medium the picture is now
  as sharp as the setting says, and a hot laptop cannot always draw Cache that sharp at 60 fps when smokes are out; the
  game then makes the picture smaller, and each such change is still a short stutter (about a tenth of a second).
  Inferno still costs about a fifth more to draw than Dust II (more separate pieces, and its Low geometry is heavier).

For the people who build it: `dist/sun-reach.js` (the sun's reach), `tests/gd-sun-reach.mjs`, `tests/gd-map-atmo.mjs`;
`tools/gd-benchmark.mjs` has new options: `mult=<n>`, `path=tour`, `app=<the desktop app>` (measure in the app itself)
and `trace=1` (says what each long frame was doing); `tests/gd-benchmark.mjs`, `tests/nade-mesh.mjs`, `tests/frame-gate.mjs`.
