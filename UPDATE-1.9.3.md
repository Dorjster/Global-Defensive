# Global Defensive 1.9.3

Created by **Darja**.

1.9.3 continues the CS2 parity work after 1.9.2.

## Inspect

1.9.2 changed the inspect rules but not what you see when you tap F. Every weapon already played CS2's own inspect clips, at
CS2's length and with CS2's variants. But a second F press during an inspect only bought one more pass round the clip's
loop, so tapping F looked like nothing happened. 1.9.3 makes F behave like CS2's inspect graph. Inspect is still first
person only and has no gameplay effect: nothing about it is sent over the network.

### Tapping F

- **Every F press starts the inspect again from the beginning**, even in the middle of one, with a new random pick of the
  weapon's variants. Tapping F on the Desert Eagle now switches between its normal inspect and the rare spin (1 time in 3).
  It works the same way for the AK's rare inspect (1 in 6), the Butterfly's three, the grenades' two and the C4's three.
- **The restart blends from the pose on screen**, so the weapon never snaps back to the start. Guns, the default knives,
  grenades and the C4 blend over 0.30 s. The Butterfly, Talon and Karambit blend over 0.20 s, as in CS2's knife graphs.
- **CS2's lockouts are kept.** The Butterfly and Talon ignore a second press during their 0.20 s restart blend. A press
  during a flourish's lockout (the Butterfly's flips, the Karambit's first 0.57 s, the Talon's, the Stiletto's) does
  nothing. A press during a draw's lockout waits until the lockout ends.
- **Holding F keeps the inspect looping**, as before: release it and the outro plays.
- **F at the very end of a reload** (its last 0.15 s) or of a knife swing is remembered: the inspect starts the moment the
  reload ends. Earlier in a reload, F still does nothing.
- **R with a full magazine** still counts as an F press, so it also restarts the inspect.
- Firing, scoping, reloading, switching, dropping, using and the burst / silencer switch still end an inspect at once.
  Moving, crouching and jumping still don't. You can still inspect in freeze time, and still can't while planting or defusing.
- The look lag (sway), the walking bob and breathing keep moving the weapon during an inspect.

### Inspect sounds

- When an inspect is cut (by F again, a reload or a switch), its longer foley sounds now stop with a short 0.05 s fade instead
  of playing on under the next one. This follows the stop rule in each CS2 sound event; short one-shot clicks still play out.
- Only you hear your inspect, plus anyone spectating you in first person.

### What was checked against CS2

The owner's description of CS2's inspect was checked against the CS2 install's animation graphs, clips and sound events.
Where the description and the install disagree, the game follows the install:

- The restart is a **0.30 s eased crossfade** (0.20 s for three knives). It is not a 0.15 s "inertial" blend: the install
  has no inertialization.
- The rare variants use **CS2's weights**, not an 85 / 15 split: 2 : 1 for the Deagle, knives and grenades, 5 : 1 for the AK,
  2 : 1 : 1 for the Butterfly and the C4, and 1 : 1 for the Talon.
- **Every** inspect clip has an intro, a loop and an outro, not only the Butterfly, Talon, Revolver and Molotov.
- The install doesn't say whether F during the end of a reload is remembered. The 0.15 s rule comes from the owner's
  description.

All 53 first-person sets were checked against CS2's clip table: 69 inspect clips with their lengths, loop marks and weights.
Two clips end one frame (0.03 s) early: the MAG-7's and the Skeleton's second inspect.

| Inspect | 1.9.2 | 1.9.3 |
|---|---|---|
| F again during an inspect | one more pass round the loop: no restart, no new pick. Deagle, 8 taps 0.4 s apart: one inspect ran on from 0 to 3.15 s | restarts from the start with a new pick, blended over 0.30 s (Butterfly / Talon / Karambit 0.20 s). Deagle, 8 taps: back to the start on each tap (never more than 0.5 s in), the normal inspect and the spin both shown |
| Getting the rare inspect | only by starting a new inspect from idle | any tap can pick it |
| F in the last 0.15 s of a reload | ignored | the inspect starts as the reload ends |
| Inspect sounds when it is cut | kept playing to their end | stop with a 0.05 s fade (CS2's stop rule; 262 of 404 inspect sound events have one) |
| Holding F | loops until released | the same |
| Clips, lengths, variants | CS2's own | the same, now checked set by set (53 sets, 69 clips) |

### Your CS2 files

The new sound stop rule needs one extra field in your imported inspect sounds. Run this in Terminal, in this folder. It backs
up `manifest.json` first, rewrites only the inspect clips' sound entries and adds no sound files:

```bash
APP="$HOME/Library/Application Support/Global Defensive"
python3 -I tools/cs2-fp/fp_sounds_add.py $(python3 -I tools/cs2-fp/export_missing.py --plan | awk '{print $1}') --only inspect --assets "$APP/assets"
```

If you skip it, the inspect sounds behave as in 1.9.2: everything else in this section still works.

### Not done

- Weapon charms (keychains) and inspect links (paint seed, wear and stickers from a link): Global Defensive has neither.
- CS2 knives that Global Defensive doesn't have (Falchion with its "balance" inspect, Bowie, Gut, Huntsman, Classic,
  Paracord, Survival, Ursus, Navaja, Shadow Daggers, Kukri).

## Skins in hand and on other players

In 1.9.2 a CS2 finish's pictures only loaded at a quiet moment: freeze time, buy time, warmup or while dead. On a
Deathmatch map (Freight Yard, Old Town) you are alive almost all the time, so a CS2 finish you equipped there could stay
the built-in stand-in in your hands for good, and other players never saw it.

- **Your own gun, knife and gloves** now load their CS2 pictures at once, even mid-fight.
- **Another player's gun, a dropped gun and another player's CS2 gloves on your screen** now load slowly in the fight: one
  set of pictures every 1.5 s and one picture to the graphics card every 0.25 s, so it costs nothing you can feel. A guest on
  Freight Yard, alive and out of menus, sees the host's finish and gloves within a few seconds.
- Until the pictures are in, the gun shows its own plain look (not the built-in stand-in, which is a different-looking
  finish) and the agent wears its own gloves.
- Pictures nobody shows yet still wait for a quiet moment.
- Opening the buy menu or the LOADOUT & SKINS menu now counts as a quiet moment.
- The Tec-9 now uses CS2's own model, so its CS2 finishes show in other players' hands and on the ground.
- When nothing can load yet, the loader now checks four times a second instead of every other frame.

### Colours of CS2 finishes in your hands

AWP | Gungnir, AK-47 | Gold Arabesque and other gold, blue and metal finishes looked pale, then too dark, next to CS2.

- **Your own gun in daylight is now lit like in CS2.** Where the sun reaches you, it lights your gun and arms. Under the
  open sky your gun gets more light, and its metal reflects the bright sky more. Indoors and in shade nothing changes.
  The map itself looks the same.
- **The light on your gun is less yellow.** Maps like Mirage are lit warm, which made gold look orange and blue look
  grey. Gungnir is now sky blue with white knots, and Gold Arabesque's metal is bright lemon gold.
- **Some finishes now leave parts of the gun bare, as CS2 does.** M4A1-S | Golden Coil no longer paints the gun grey-violet
  between its gold parts. AWP | Man-o'-war and other anodized finishes keep the AWP's own dark barrel and scope, and the
  Glock's Gamma Doppler keeps its frame.
- Re-import your CS2 finishes (`node tools/import-cs2-skins.mjs --install`) to get the new bakes.
- Not yet: other gold and metal finishes (Golden Coil, Royal Paladin, The Emperor, Desert Hydra, Imperial Dragon,
  Man-o'-war, Gamma Doppler, Highwayman) are now brighter than their small menu pictures in daylight. CS2's own Gold
  Arabesque is too, but they were not checked against CS2 screenshots.

## Smoke

The owner's report: waterfall smokes have gaps with walls. The first two fixes closed the gap on ordinary walls, but a
census of 45 smoke lineups on all 8 maps still found a see-through strip of 12–36 HU between the cloud and the wall at
thin walls and panes, at the end of a wall, at a wall over a drop, at slanted walls (built from 16 HU columns) and where a
lip or a shelf made the cell in front of a wall solid. The cause was the smoke's grid: one value per 19.5 HU cell can't
be thick on one side of a thin wall and empty on the other, so those cells were left empty.

- The cloud now fills right up to these walls. A second value per cell, a mask worked out on cells of about 5 HU from
  the map's own boxes, cuts the smoke off exactly at the far side: behind a thin wall or a pane, round a wall's end and
  down a drop behind a wall there is still no smoke. What blocks sight is what you see: the rules read the same mask.
- The cell one further on is filled too where a box only clips the first (a lip, a shelf board, a column of a slanted
  wall).
- Boards and panes thinner than 6.5 HU no longer let smoke through when they lie across a cell edge. On Cache's Long A
  a smoke used to leak through one into the space beyond.
- Nothing changes on open ground: the cloud is still 144 HU round and about 150 HU high. Floors are left as they were.
  Beside a crate the cloud now reaches the crate's side, so a line of sight passing 10 HU from it is now blocked.
- The host and every LAN client still compute the same cloud: nothing new is sent over the network.

| 45 lineups, all 8 maps | 1.9.2 | 1.9.3 |
|---|---|---|
| Cells beside a wall with a gap of more than 1 unit (6.5 HU) to its face | 1,190 of 7,929 | 152 of 7,887 |
| Gaps over 20 HU | 118 | 5 |
| The same in the game, 8 s after the pop, Medium | 941 of 8,006 | 144 of 7,822 |
| The same in the game, 8 s after the pop, Low | 902 of 7,949 | 148 of 7,752 |
| Gaps at thin walls, panes, wall ends and walls over a drop | 816 | 0 |
| Smoke in the air behind a wall (test points, every 0.5 unit) | 32,868 | 1 |
| Time to fill one smoke, once when it pops (median per lineup, M3 Air) | 0.5–1.6 ms | 1.9–7.8 ms |
| The same, the first smoke after loading the map (worst lineup) | 22 ms | 33 ms |

The smoke shader reads the mask from a channel it already fetched. HE holes moved to their own texture, which is read only
while a hole is open, so a frame costs the same as before.

The cloud's cells are the same on Medium and Low at all 45 lineups.

### Not done

- What remains is mostly the cloud's own soft edge meeting a wall (93 of the 152 cells are in its thin outer rim),
  slopes and stairs (floors are left alone on purpose) and a few cells where a box sits two cells in front of the face. The worst is one 30 HU cell at Inferno's half-wall.
- Within one 5 HU mask cell of a wall's end the cloud can wrap the corner slightly, as it does in the open.
- On Low, a few single pixels can show through the cloud's edge where it crosses a far, busy background (palm leaves).
  That comes from Low's lower-resolution drawing and was there before. This fix doesn't change it.

## Water

Inferno's fountain at B site was drawn as a still white sheet. CS2 makes it water, but its material's name doesn't say
"water", so the game didn't treat it as water.

- The fountain is now moving water on every preset, with CS2's own colours from its material: clear teal water with the
  tiled floor seen through it, and the sky reflected on its surface.
- Its ripples are finer than the canals' on Anubis and Ancient, as in CS2, and they move with real time, the same at any
  frame rate.
- On Low, looking straight down into the basin from its rim, the water still moves: the ripples are lit and shadowed by
  the sun, so it never looks frozen or like ice.
- No falling or spouting water: CS2's Inferno has none either.
- Water on the other maps looks exactly as before. On High and Ultra the fountain also refracts what lies beneath it,
  like the other maps' water already did.
