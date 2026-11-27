# Global Defensive 1.9.4

Created by **Darja**.

1.9.4 continues the CS2 parity work after 1.9.3.

## Inspect

### The hands stay on the gun

Before: on many weapons the hands came off the gun for a moment during an inspect. It happened whenever the view blended
from one animation into another: pressing F again mid-inspect, the inspect's start and end, E or G ending it, a reload
cutting in, or F pressed while the weapon was still being drawn. For those 0.2–0.65 s the arms moved on their own while
the gun moved on its own, so the left hand floated beside the handguard, or the gun slid out of the right hand. It was
worst on the Sawed-Off, MP5-SD, MP7, P90, MAC-10 and AUG, and looked like the hands and the gun were out of time.

After: both hands stay on the gun through every blend, as in CS2. CS2 does this with hand IK: after the animation, it
moves each hand onto a point that rides on the gun. Global Defensive now does the same with CS2's own points, made from
each of CS2's clips when the weapon loads. A clip played on its own looks exactly as before: it already matched CS2 (all
80 inspect clips of the 53 weapons were checked against CS2's files, hands and gun parts within 0.001 cm), and the hand IK
now keeps it there (within 0.03 cm).

- **Knives:** CS2 never puts a knife's left hand on the knife, on any knife. The left hand goes where the animation puts it,
  as before; only the right hand (the one holding the knife) is kept on it.
- **Grenades:** the Smoke, Flash and Decoy hold the left arm still while the grenade moves. An early 1.9.4 build pulled
  their left hand up to 64 cm away during the inspect; it now stays where CS2's animation has it.
- The Desert Eagle's left hand still lets go of the gun for its flips (0.30–5.00 s of the normal inspect, 0.27–5.10 s of
  the spin), as in CS2, and takes hold again over 0.2 s.
- The arm is one straight piece in CS2's models. In a blend the hands are where CS2 puts them, but the far end of the arm
  can sit differently. Once, on the Sawed-Off (F again late in its inspect, when the left arm hangs below the view), the
  sleeve's end showed at the bottom of the view for 2 frames (about 33 ms) in a test camera. Filmed in the game at 1/20
  speed (F again at 75 % on the MAC-10 and the Sawed-Off, the worst cases), no sleeve end shows and the arm moves as
  smoothly as in 1.9.3; the left hand stays on the Sawed-Off's pump the whole time.
- Other ways to move the arm were tried against CS2's own hand IK (rebuilt from CS2's clips, which carry the shoulder
  bone GD's arms lack): turning the arm about the elbow, its middle or a point behind it. None was closer to CS2 on
  every weapon, and turning about the elbow brought the sleeve's end into view on the MAC-10 (32 frames instead of 2),
  so the arm still turns about its far end.
- Nothing about inspect is sent over the network. The cost is a few µs a frame and about 10 ms more when a weapon loads
  (on the loading screen, never during a match).

How far a hand got from the gun at the worst moment, in cm, before (1.9.3) → after. Measured on every installed weapon
through the real game code: F again at 25 %, 50 % and 75 % of each inspect into each variant, E at 50 %, F 0.1 s into
the draw, and each inspect played to its end.

| Weapon | F again | E / G | F during the draw |
|---|---|---|---|
| Sawed-Off | 49.9 → 0.0 | 4.0 → 0.0 | 6.5 → 0.0 |
| MP5-SD | 40.3 → 0.0 | 15.5 → 0.0 | 17.7 → 0.0 |
| MP7 | 37.3 → 0.0 | 11.5 → 0.0 | 23.1 → 0.0 |
| P90 | 32.3 → 0.0 | 17.2 → 0.0 | 2.7 → 0.0 |
| MAC-10 | 27.8 → 0.0 | 30.4 → 0.0 | 36.0 → 0.0 |
| AUG | 27.8 → 0.0 | 28.9 → 0.0 | 4.1 → 0.0 |
| Molotov | 23.0 → 0.0 | 23.9 → 0.0 | 8.1 → 0.0 |
| R8 Revolver | 20.6 → 0.0 | 9.7 → 0.0 | 6.7 → 0.0 |
| Glock-18, P2000, P250, Five-SeveN, CZ75, Zeus | 18.8 → 0.0 | 12.4 → 0.0 | 26.3 → 0.0 |
| USP-S | 15.8 → 0.0 | 14.2 → 0.0 | 8.4 → 0.0 |
| PP-Bizon, MP9, MAG-7 | 14.3 → 0.0 | 19.2 → 0.0 | 25.7 → 0.0 |
| Karambit, Talon (right hand) | 13.2 → 0.0 | 17.1 → 0.0 | 2.8 → 0.0 |
| Desert Eagle | 11.8 → 0.0 | 9.1 → 0.0 | 4.9 → 0.0 |
| M4A4, M4A1-S, FAMAS, SG 553, AK-47 | 10.5 → 0.0 | 10.6 → 0.0 | 31.2 → 0.0 |
| Smoke, Incendiary, HE, Flash, Decoy | 9.7 → 0.0 | 7.2 → 0.0 | 7.5 → 0.0 |
| Nova, XM1014, G3SG1, Tec-9, Negev, M249 | 8.9 → 0.0 | 8.2 → 0.0 | 13.2 → 0.0 |
| Other knives (right hand) | 10.1 → 0.0 | 8.3 → 0.0 | 5.4 → 0.0 |
| AWP, SSG 08, SCAR-20, UMP-45, Galil, Dual Berettas, C4 | 5.5 → 0.0 | 4.4 → 0.0 | 10.8 → 0.0 |

Every one of the 53 weapons and all 69 inspects (variants included) measured 0.0 cm after, except the Deagle's left hand
while it lets go and takes hold again (as in CS2). The new test tests/gd-fp-hand-ik.mjs checks all of them on a computer
that has the imported CS2 files.

### Checked in the game

Every weapon's inspect was filmed in the game (Low, Mirage; a few on Medium, Inferno), each variant, F again in the
middle, E at the end, and F held: all 53 weapons, every knife, every grenade, the Zeus and the C4.

- In every frame each hand CS2 keeps on the weapon was on its grip (0.0 cm).
- F again starts the inspect over with a smooth blend, and holding F keeps it looping (Deagle, R8, AK-47, Butterfly,
  Karambit, Smoke, C4).
- The variants all play: the Deagle's spin, the AK-47's second inspect, the Butterfly's three, the C4's three.
- A skin, its StatTrak counter and its name tag stay visible through the whole inspect, on every gun and on all nine
  star knives (Fade with StatTrak and a name tag, which the 1.9.3 check had not covered).
- The C4 was filmed in a Defuse round, where Terrorists carry it (in Practice there is no bomb to hold).

### For a new import

Run the CS2 import again only if you want the Deagle's left-hand windows read from your own install; without it Global
Defensive uses the same numbers built in.
