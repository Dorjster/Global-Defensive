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
