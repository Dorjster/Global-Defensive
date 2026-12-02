# Global Defensive 1.9.4

Created by **Darja**.

1.9.4 continues the CS2 parity work after 1.9.3.

What is in it:

- **Doors and passages:** you walk through Dust II's long doors and mid doors between their leaves, as in CS2.
- **Door colours:** every door has its CS2 colour (Cache's blue door drew white).
- **Breakable doors:** Nuke's, Overpass's and Inferno's doors take damage and break, as in CS2. Bullet holes go with
  their door when it opens or breaks, instead of floating in the air.
- **Inspect:** both hands stay on the gun through every blend.
- **Guns in other players' hands:** the Zeus x27 is held as a pistol; six guns hang where CS2 hangs them.
- **Agents' hit boxes:** other players' hit boxes follow the body you see through reloads, ducks, plants, defuses,
  draws, shots, jumps and flinches; agents no longer come back from the dead in pieces.
- **Bots stand where the host has them:** a bot is drawn, and hit on your screen, where the host judges it (it was
  drawn 1 HU higher, so a chest hit on your screen could be a head shot on the host).
- **Checks in real play:** skins on other players in the middle of a fight, and Inferno's fountain from a player's view.
- **Skins:** gold and gunsmith finishes, Dopplers and the other anodized finishes look as in CS2 in daylight; knives
  shine a little less. The AWP's scope and stock are drawn as CS2 draws them: its scope lenses are dark glass under every
  finish, its finishes shine less, and 14 AWP finishes have their CS2 relief (Chrome Cannon, Gungnir and 12 more).
- **Gloves:** Brocade Crane and Cloud Chaser have their CS2 colours.
- **Stickers and StatTrak removed:** no weapon takes stickers or a StatTrak counter any more. Finishes, name tags,
  knives and gloves are kept (the removal does not touch them).

What is not in it is listed under Known limits at the end.

## Doors and passages

### Dust II's long doors and mid doors

**Before:** on Dust II you could not walk through long doors, and mid doors stopped you too. In CS2 both are double doors
that stand open at an angle, and you walk between the two leaves. In GD the body stopped at the leaves, and bots on the
Terrorists' A route got stuck there.

**Why:** in CS2 each leaf is a wooden slab inside an invisible player clip about 9 units thick, standing at roughly 30–40°.
When CS2 maps are imported, any slanted wall thinner than 10 units was filled out to whole 16-unit columns. That rule is
meant for one-sided walls, such as the building shells around Mirage's Side Alley, which would otherwise be walk-through.
The door leaves were caught by it too: each leaf stood 8–28 units wider than it really is. At long doors, CS2's player has
a gap about 43 units wide between the leaves; GD left 4 to 12.

**After:** the importer now fills out a slanted wall only when there is nothing solid 6 units behind it (before: 10). So
slanted slabs between 6 and 10 units thick keep only their real collision. One-sided walls and anything thinner than
6 units are still filled out, so nothing new becomes walk-through. You walk between the leaves of long doors
and mid doors both ways, as in CS2, and the bots' A route through long doors works. The leaves still stop you if you walk
into them. B doors were already passable and still are.

Map files imported from 1.9.4 on (`tools/maps/import-cs2-map.mjs`) are built with the new rule and are marked that way.
This also covers maps imported again after a CS2 update, and the maps in a rebuilt assets zip.

Map files you imported before 1.9.4 don't need to be imported again. When one of them loads, GD fixes it with a small
table made from CS2's own collision (`tools/maps/slant-fix.mjs`). The table only fits the exact files it was made from. An
older file that doesn't match it loads as before, and the console says to import it again.

How the two were checked against each other: all eight CS2 maps were imported again with the new importer, and every
player line and bullet line of the new file was compared with the old file plus the table. All eight maps match line for
line: 0 differences. (The first version of the importer did not match everywhere. It worked out the change from its own
copy of CS2's collision, with the window glass already taken out, so on Anubis it opened 14 lines and on Overpass 226
lines that the table keeps solid. One of these was at floor height inside an Anubis player clip. Now the importer and
the table work it out from the same collision, in one place: `tools/maps/slant-rule.mjs`.)

### Windows next to the fix

**Before (the first version of this fix):** on Anubis, once a palace window's glass was broken, you could walk 7 units
further into its frame than in 1.9.3. In CS2 an invisible player clip in front of the window keeps you out of the frame
completely.

**Why:** when a map is imported, the solid collision inside a breakable's box (a window pane, a vent grille) is cleared, so
that the opening becomes passable once the breakable is broken. On Anubis this also clears CS2's player clip in front of
the window. In 1.9.3 the filled-out column one line further out still held the body back. The fix took that column out
too.

**After:** next to a breakable, the fix leaves the lines as they were in 1.9.3. This applies within 32 units of the
breakable's box, and both the importer and the load-time table do it the same way. Anubis' broken palace windows hold you
back as before. This affects 25 lines on Nuke, 25 on Anubis, 18 on Inferno and 2 on Overpass, plus 1 stretch on Mirage and 2
on Dust II (not at its long doors or mid doors). The passage walks are the same as with the first version on all eight maps.

### Every other map

The same fix applies to every slanted slab of that thickness on all eight CS2 maps: Dust II, Mirage, Inferno, Nuke,
Overpass, Ancient, Anubis and Cache. Places that were narrower than in CS2 now have the right width. Examples: a spot on
Overpass's walkway, small corners on Nuke's outside roofs and in Ramp, Cache's Sun Room, and Anubis' palace interior.
How this was checked against CS2's own collision:

- Every spot where a body can newly stand was checked against CS2's own triangles on all eight maps: 13,881 spots, with a
  body 20 units wide, from step height (18) up to 71. 27 of them touch a triangle: Ancient 19, Inferno 5, Dust II 2 and
  Nuke 1 (Mirage, Overpass, Anubis and Cache: none). At those 27, the body's centre is still at least 4 units from CS2's
  nearest triangle (at 25 of them, 5.8 units or more). GD's body against the map is 17 units wide, so at the closest two
  (a slanted face on Ancient) it overlaps that face by up to 4.5 units. None of these spots is inside a wall, and none
  leads through one.
- Walking straight across each slab that got thinner never gets through where CS2's own triangles block it. On all eight
  maps, 0 of the walks got through.
- No new area became reachable: at most 3 new floor cells per map, all next to floors you could already reach.

Doors that open and shut with E (Nuke's, Cache's, Overpass's, Inferno's), Cache's vent and its Long A doorway, Mirage's
vents, Nuke's vent and windows, ladders and glass floors are unchanged, and their tests still pass. Bullets, wallbangs,
grenades, smoke and sound already used their own collision layers, which never had this problem, so they are unchanged.
GD's own built-in maps don't come from CS2 imports, so they are not affected.

Every passage was checked two ways. **Play:** a real game in Chrome (practice, the CS2 map file and its imported look,
W held, the mouse turning, E for doors that open with E), with pictures before, on the way and after. **Walks:** GD's
own movement code walked between every pair of linked CS:GO navigation areas in a door, gate, vent, window, arch,
tunnel, hall, connector or ramp, or from one named place to the next, plus every door and vent on the map, both ways.
"Before" is 1.9.3 (the release/1.9.2 branch at eb3cbbd). Walks are written as passed / walked.

| Map | Passage | CS2 | GD before | GD after |
| --- | --- | --- | --- | --- |
| Dust II | Long doors, between the leaves, both ways | walk through | blocked: play stopped at 624, 288 both ways | walk through both ways (play: 650, 432 and 617, 157) |
| Dust II | Mid doors, between the leaves, both ways | walk through | blocked: play stopped at −411, 1552 and −412, 1601 | walk through both ways (play: −443, 1714 and −397, 1523) |
| Dust II | B doors, both ways | walk through | walk through | walk through |
| Dust II | All passage walks | – | 737 / 741 | 764 / 767 (long doors 86 → 95, mid doors 87/88 → 95/95, long doors ↔ outside long 0 → 2) |
| Dust II | Bots' T route to A via long doors | walk through | stuck at the leaves | walk through |
| Mirage | Connector → mid, apartments → balcony | walk through | walk through | walk through (play) |
| Mirage | All passage walks | – | 108 / 110 | 108 / 110 (the same 2 misses: corners at Sniper's Nest and Catwalk) |
| Mirage | Vent covers | crawl through once broken | as tested (CS2 passages test) | unchanged |
| Inferno | Wooden door (opens with E) | open with E, walk through | open with E, walk through (play) | open with E, walk through (play), both ways in walks |
| Inferno | All passage walks | – | 60 / 61 | 60 / 61 (the same miss: Second Mid ↔ Underpass corner) |
| Nuke | Hut door, B double doors to Secret (open with E) | open with E, walk through | open with E, walk through (play) | open with E, walk through (play) |
| Nuke | All four doors, two vents (walks, both ways) | walk / crawl through | pass | pass |
| Nuke | All passage walks | – | 178 / 178 | 178 / 178 |
| Overpass | Bathrooms door (opens with E) | open with E, walk through | open with E, walk through (play) | open with E, walk through (play), both ways in walks |
| Overpass | Passage walks | – | no navigation file for Overpass | – |
| Ancient | Back hall | walk through | walk through | walk through (play) |
| Ancient | All passage walks | – | 191 / 191 | 191 / 191 |
| Anubis | Mid doors, both ways | walk through | walk through | walk through (play, both ways) |
| Anubis | All passage walks | – | 327 / 332 | 328 / 333 (one more mid-door link could be walked; the same 5 misses) |
| Cache | Door (opens with E) | open with E, walk through | open with E, walk through (play) | open with E, walk through (play), both ways in walks |
| Cache | Vent | crawl through once broken | pass | pass |
| Cache | All passage walks | – | 113 / 114 | 113 / 114 (the same miss: a Long Hall corner) |

The misses that stay are corners the walk cuts too tightly, the same before and after.

**In the desktop app.** The same walks were played in the desktop app itself: practice on Dust II, no bots, the app's own
imported map and assets, W held and the mouse turning. Two apps were used: the released 1.9.3 app, and a copy of it
running this fix (its map files are the ones imported before 1.9.4, so the load-time table is what fixes them).

| Walk | Released 1.9.3 app | App with the fix |
| --- | --- | --- |
| Long doors, outside long to long | stopped at 624, 288 | through, ended at 680, 444 |
| Long doors, long to outside long | stopped at 624, 288 | through, ended at 600, 162 |
| Mid doors, CT mid to mid | stopped at −410, 1552 | through, ended at −431, 1722 (and −413, 1681 on a straighter line) |
| Mid doors, mid to CT mid | stopped at −413, 1602 | through, ended at −464, 1516 |

One more walk, straight ahead from outside long (628, 150) toward long, ran into the right-hand leaf's edge at about
641, 240 in both apps. That is also where CS2 stops you. A CS2-sized body (32 × 32) moved along the same straight lines
through CS2's own collision first touches that leaf at y 238–245 for every line from x 625 to 660. GD's body stops at
y 240 on the same lines. Lines further left (x 600–620) miss that leaf and touch the other, slanted leaf further in (in
CS2 at about y 300); in GD the body slides along it and gets through. So that walk only shows the leaf is still solid,
as in CS2. In one of the two runs with the fix, the mouse turned the body a little to the left and it got
through.

The pictures are in the b16 doors scratch folder (`gd-plans/b16/doors/r2/e3/`), one folder per map: `head` is 1.9.4,
`parent` is 1.9.3, and `headnew` is 1.9.4 on map files imported again with the new importer. The desktop app's pictures
are in `gd-plans/b16/doors/r3/play-released/` (1.9.3) and `gd-plans/b16/doors/r3/play-dev2/` (with the fix).

## Door colours

**Before:** Cache's door drew white. In CS2 it is blue painted metal. Inferno's wooden door, Overpass's bathroom door and
Nuke's doors were also drawn without their own colour.

**Why:** CS2 colours a door by tinting its model with the entity's colour (Cache's door 101 161 191, Nuke's 223 149 32
and 255 153 0, Inferno's 161 74 74, Overpass's 117 134 93). The pictures themselves are almost white. The map's fixed
props carry their tint into GD's look, but the doors are exported apart and lost it. Nuke's doors only looked orange
because they borrowed the colour of a fixed copy of the same door nearby, which was not always their own. Cache's door
also lost its picture: the export wrote the door's pictures beside it, and the look's build never found them, so it
drew a flat 0.5 grey. Lit, that looked white.

Cache's door had one more problem: its light. The export gave the door no baked light at all (every corner of it
stored as full light, 1.0), so GD drew it as brightly as a sunlit wall even though it stands in the dim Squeaky hall.
That alone made it glow almost white, and with only the tint fixed it glowed bright sky blue instead. A first try at
the fix copied the light of the wall and frame round it from their corners, but those are lit by the map's light map,
and their corner values are all 0 (they are not light at all). The door then drew black.

**After:** every door gets CS2's own tint. New map imports take it from the map (the importer now passes the
entity's colour). Older map files take it from a small table of the seven doors' values. Cache's door gets the
picture of the same CS2 material from the rest of the look, and the light of the frame and wall around it: each
corner takes the baked light of the nearest fixed surface facing the same way, read from the map's light map where that
surface is light-mapped. So it is as dim as the hall it stands in, but not black.
Doors that already had their own baked light (Nuke's, Inferno's, Overpass's) keep it. Every other door, gate and shutter material on all
eight maps was checked and already has its picture and tint (they are fixed props).

## Breakable doors

**Before:** no door ever broke, from bullets or from an HE.

**Why:** Nuke's four doors, Overpass's bathroom door and Inferno's wooden door are CS2 breakable doors. Each model
names four damage models (damage1 … damage4), each one with more of the leaf shot away. The door's health is its
model's: Door.Standard, 1000. Cache's door has no damage models, and the map makes it unbreakable when it starts.

**After:**
- Every shot that hits one of these doors hurts it, and so does every pellet and every bot's bullet. A bullet does
  what it has left where it meets the door: the gun's damage, less range loss and less what it lost going through
  walls first. An HE does × 1.5 and the knife does × 1.
- The door changes to CS2's damage models at 800, 600, 400 and 200 health. From damage2 on there is a hole. At damage4
  (Nuke) it is about 36 × 63 units. You can shoot, see and throw grenades through it, but you can't walk through it,
  because no body fits. The hole turns with the door when you open it.
- At damage4, bullets stop hurting the door: CS2's damage4 model says bullets do 0. An HE or the knife finishes it.
  Then the door is gone and the doorway is open.
- The knife works even when you swing at the hole. Before this fix a swing through damage4's hole hit nothing (40 swings
  in a test, the door untouched), so a door shot to damage4 could only be finished with an HE. CS's knife sweeps a box
  about 32 units wide when its line hits nothing, and the hole is only about 36 units wide, so the blade catches the
  rim. GD now does the same.
- Grenades bounce off a shut door again from the moment the map loads. While the doors were being made breakable, a
  door's parts only stood once the round's first door state arrived, so anything that looked before that (the lineup
  tools, the practice previews) saw no door. Nuke's "Squeaky smoke from Heaven" landed 96 units from CS2's spot; now 1.
- Shards fly at each new stage and when it breaks. This is GD's own effect: CS2 throws the old model's pieces.
- The host keeps each door's health. LAN guests and late joiners draw the same stage. Every new round the doors are
  whole again. The network version is now gd1-5, so a 1.9.3 page is told to reload instead of drawing whole doors.
- CS2's damage models are imported from your CS2 files: `node tools/import-cs2-doors.mjs` (it is already done on this
  computer). Without that import the whole door stays drawn at every stage, but its holes still let shots through.
- Bullet holes no longer float in the air after a door opens or breaks. **Before:** the holes shot into a door stayed
  where the door had been when it swung open or shut, lost a piece or broke (and when a glass pane broke). **After:**
  when a door (or a pane) changes, the holes in it go away with it. The wall beside the door and the floor under it keep
  their holes.

- A shotgun blast counts pellet by pellet, as in CS2. **Before:** a whole blast came to the host as one number (MAG-7
  240, Sawed-Off 256), so a door at damage3 with up to about 256 health left was blown away by guns alone. **After:**
  the pellet that takes the door to damage4 is the last one that counts; the rest of the blast does nothing. Bots'
  shotguns the same.
- The host checks every door hit a player sends. **Before:** it took whatever damage the page said (up to 500 a hit),
  even from a dead player; a made-up hit of 99999 took 500 off and two made-up bullets broke a door. **After:** a hit
  from a dead player is refused; a bullet hit is at most what the gun in your hands does (its damage per pellet, its
  number of pellets); a knife hit at most 65; and hits can't come faster than the gun fires.
- Damaged doors keep their light. **Before:** Overpass's bathroom door is sunny on the outside and dark on the inside;
  as soon as it took its first hits, its sunny side turned near-black dark green (on screen 80 down to about 40). Each
  corner of a damage model took the light of the nearest corner of the whole door, and the door is so thin that this
  was often a corner on the dark side; and even on the right side, one corner's light is not the soft spread of
  sunlight across the door, so a dark wedge was left. **After:** each corner takes the whole door's light at the
  nearest spot of the side facing the same way, blended across it as the whole door is drawn, so the damaged door is
  lit like the whole one on both sides.
- Joining mid-round no longer says "killed by" with no name. **Before:** a player who joined (or came back) during a
  round waits for the next one, and the bar at the bottom read "killed by · back next round" with an empty name. It
  showed in the late-joiner test above. **After:** it reads only "back next round". This was there before 1.9.4.
- No more "not found" errors for sounds when a page loads. **Before:** a few of GD's own sounds (the shell casings,
  bounces, wall hits, fire, flash and bomb) are .ogg files, but the game asked for a .wav first, so the browser
  console showed a "404 not found" for each one before the .ogg loaded. They still played. **After:** they are
  asked for as .ogg straight away. This was there before 1.9.4.

**How many shots:** with an AK (36 a bullet, 35.9 from 44 units away), a door reaches damage1 after 6 shots, damage2
after 12, damage3 after 17 and damage4 after 23 (measured over LAN on Nuke's Hut door, one tap at a time).

**Not CS2-exact:** CS2's files don't say at what health a door changes model. GD changes it at every fifth of its
health. That bullets stop at damage4 is GD's reading of that model's own settings.

## Inspect

### The hands stay on the gun

**Before:** on many weapons the hands came off the gun for a moment during an inspect. It happened whenever the view blended
from one animation into another: pressing F again mid-inspect, the inspect's start and end, E or G ending it, a reload
cutting in, or F pressed while the weapon was still being drawn. For those 0.2–0.65 s the arms moved on their own while
the gun moved on its own, so the left hand floated beside the handguard, or the gun slid out of the right hand. It was
worst on the Sawed-Off, MP5-SD, MP7, P90, MAC-10 and AUG, and looked like the hands and the gun were out of time.

**After:** both hands stay on the gun through every blend, as in CS2. CS2 does this with hand IK: after the animation, it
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
- A skin and its name tag stay visible through the whole inspect, on every gun and on all nine star knives (Fade with a
  name tag, which the 1.9.3 check had not covered).
- The C4 was filmed in a Defuse round, where Terrorists carry it (in Practice there is no bomb to hold).

### For a new import

Run the CS2 import again only if you want the Deagle's left-hand windows read from your own install; without it Global
Defensive uses the same numbers built in.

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
- A player's own AUG and Zeus are drawn from their CS2 bakes with their name tags. Dropped guns wear the finish at once. The host's CS2 gloves show on her agent.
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

## Agents: hit boxes that match the body you see

Other players are drawn as CS2's own agents, and the game hits them with CS2's own 19 hit capsules (head, neck, chest,
stomach, arms, hands, legs, feet — the shapes and sizes in the CS2 install). In 1.9.3 those capsules followed the legs as a
body walked, but not most of what the upper body does: a **reload**, a **duck**, a **plant**, a **defuse**, a **draw**, a
**shot's kick**, a **jump**, a **flinch** when hit. In those moments the drawn head moved and its capsule stayed behind, so
only the middle of the head counted. And an agent that came back from the dead could stand in pieces of its rest pose
("hands backwards"). That is the "hit boxes are lame, I have to shoot the centre of the head" report.

In 1.9.4 the capsules follow the drawn body in every one of those states, the same way on the shooter's screen and on the
host, and the broken poses are gone.

### What you see

**Poses**

- **Agents that came back in pieces ("hands backwards").** A dead body is a ragdoll. When its player came back, the ragdoll
  handed the bones back in the model's rest pose, and a bone whose animation value had not changed kept it: the right
  forearm and hand bent back up to 28 HU, the gun hung 42 HU from the hand, the whole body stood about 7 HU off its feet,
  until a reload, a shot or a switch moved those bones. Now the body gets back the pose it had, and every bone of a
  respawned agent is where a never-killed agent's is (0.00 HU in 144 test deaths: crouched, running, reloading, shooting,
  in the air; 1.9.3: up to 42 HU).
- **Bots that came back without a gun, or as a corpse for a frame, or still doing their last life's reload or shot.** You see
  other players about 0.1 s in the past, but "he is alive again" used to arrive at once. For that 0.1 s a bot stood with
  empty hands (every respawn), or played his last life's clip, or lay as a corpse at his spawn. Now your screen keeps the
  body down until it draws the first pose of his new life; then he stands at once, with that life's gun and nothing of the
  last life.
- **Half a crouch.** Part way down, the chest, head and gun snapped about 7 HU in one frame. They now move smoothly all the
  way. Walking up stairs, another player was drawn half crouched (his head 6.5 HU low); he now stands upright.
- **The look up and down** bends the drawn chest in the same frame as the hit boxes (it trailed them by up to 3 HU).
- **A bot planting** holds the bomb while he plants (he kept his pistol out).
- **A planter or defuser who had turned on the spot.** Standing still, the feet stay planted while the body turns with
  the look, up to 45°. If a player then planted or defused, his drawn body knelt still twisted over those feet while his
  hit boxes knelt straight: the head was 9 to 12 HU from its hit box for the whole plant, 3.5 HU for the whole defuse. The
  plant and defuse clips now take the legs with them, and the two match (0.0 HU).
- **Letting go of a plant or defuse.** The kneeling body used to stand in one frame (in earlier 1.9.4 builds; 1.9.3 let the
  clip run on). It now fades out over 0.15 s from where it stopped, and the hit boxes fade with it.

**Hit boxes**

- **Reloads.** CS2's reload clips move the head up to 6.7 HU (sniper, M4); the head capsule's radius is 4.3 HU. The head,
  neck, chest, arms and hands are now hit where the clip draws them at that moment — standing, crouched, or walking.
- **Ducking and standing up.** The capsules go down and up with the player's eye (1/8 s), as the drawn body does. They used
  to jump all at once at the crouch key (up to 16 HU off for 0.2–0.3 s in every crouch-peek).
- **The planter and the defuser** are hit where they kneel (the plant moves the head 19–32 HU from a normal crouch),
  through the clip's fade-in, its end as the planter stands up, and a plant begun on the run.
- **Draws, shots' kicks, knife swings, throws** (4.6–5.7 HU at the head) and **jumps** (2.5 HU at the take-off, 4.2 HU on
  landing) are followed, at the same moment as the drawn body.
- **The hit flinch.** A player who is hit flinches: a head shot snaps his head back, a body shot jolts his chest. The hit
  boxes did not move with it (in 1.9.3 too). After a head shot that did not kill (a helmet, a pistol, an SMG), the drawn
  head stood 3 to 7 HU from its hit box for about 0.15 s — exactly when the second bullet is on its way. The capsules now
  take the same turns as the drawn bones, on your screen and on the host.
- **Far and unseen players.** To save CPU, a body far away or out of view is animated every other frame (on Low: beyond
  15 m). Its place and facing still move every frame. The hit boxes now pose the limbs as they were last drawn — that
  moment's clips, look, gun, crouch and facing — placed where the body is now. Before, a far bot running or turning had
  his head hit box up to 4 HU from his drawn head on every other frame; through a scope that is half a head.
- **The host agrees with your screen.** A hit names the moment you saw the target's place, the moment its limbs were last
  drawn, and the moment its flinch was drawn. The host poses the same body from its own records and judges the shot
  there. It trusts none of the shooter's numbers: it only picks moments out of its own history.
- **Bots stand where the host has them.** Every bot was drawn, and hit on your screen, 1 HU above the place the host
  judged it at, so a bullet at the edge of a hit box could be a chest hit on your screen and a head shot on the host
  (8 of 137 hits on bots in a test match). Bots are now drawn with their feet on the host's floor, and the moment you
  saw a target is sent to the host exactly, not rounded to a millisecond: 0 of 324 hits differed afterwards.
- **The host's check on where a shot starts** allows only what the view really eases over: a stair just climbed or a
  duck in the air. An earlier 1.9.4 build let every shot start up to 19.5 HU higher or lower than the shooter's eye;
  that is gone, and so is the 9.5 HU a jump's take-off still got.

### What it does not change

- The capsules are CS2's (same shapes, sizes, hit groups). The CT agent (SAS) wears a helmet and mask that stand outside
  CS2's head capsule, so the very top and back of his helmet are not a head shot, as in CS2.
- At the sides and bottom of the head CS2's neck capsule overlaps the head's and is reached first: a neck hit, as in CS2.
- A fast-moving hand can be up to 7 HU off for a moment (the first 0.1 s of a draw, the swing of a throw): the clips are
  sampled 20 times a second.
- The first 0.08 s of a plant (the clip fading in): the head capsule can be up to 1.4 HU from the drawn head (2.0 HU
  if the planter had just turned on the spot), for 2 to 5 frames. It was up to 2.4 HU (2.7 after a turn) before the
  last fix: the capsules now swing each part round the part it hangs on, as the drawn bones do, and bring the chest and
  head in as late as the drawn body does. A defuse's fade-in: within 0.8 HU. The 0.15 s of a plant or defuse let go of:
  within 2.2 HU.
- A shot fired with your eye inside another player's hit capsule (standing in the same spot) does not hit that capsule.
  This is as in 1.9.3 and is not changed here.
- The Dual Berettas are still drawn as one pistol on other players; the hit boxes use that hold.
- Smoke, wall and map behaviour are untouched.

### Before and after

**The whole silhouette.** A grid of rays (0.5 HU apart, 4 views) through the drawn agent in 177 poses, both agents: how many
of the drawn head's pixels are a head shot.

| Pose | 1.9.3 | 1.9.4 |
|---|---|---|
| Standing, walking, running, aiming up / down, ladder | 91.7 % | 91.7 % (unchanged) |
| Reloading (standing) | 62.6 % (worst 38 %) | 91.5 % |
| Reloading (crouched) | 82.1 % | 91.6 % |
| Planting | 20.8 % (0 % once kneeling) | 98.9 % |
| Ducking | 55.1 % (0 % in the frames right after) | 91.5 % |
| Standing up | 56.6 % (0 % in the first frames) | 91.4 % |
| After a respawn ("hands backwards") | 38.0 % (worst view 0 %) | 92.5 % |
| All poses | 80.7 % | 91.2 % |

(The missing 8 % is the SAS helmet outside CS2's head capsule and the neck capsule's overlap, both as in CS2. Drawn body
pixels the capsules miss: 9.6 % → 7.0 %; capsule hits outside the drawn body: 11.6 % → 9.5 %.)

**The head capsule against the drawn head** (Node, the CS2 agent as the game draws it, HU; the head capsule's radius is
4.3 HU, so over about 3 HU the far edge of the drawn head is lost):

| State | 1.9.3 | 1.9.4 |
|---|---|---|
| Every gun's reload, standing and crouched | median 9, worst 40 (any capsule) | head 0.1, any capsule 1.8 |
| Planting | 32 | 0.2 |
| Ducking | a 16 HU jump | 1.3 |
| The planter standing up (last 0.15 s) | 13.6 | 2.6 |
| A jump: take-off / landing | 2.5 / 4.2 | 0.08 |
| Flinching after a hit (160 bodies, 1–2 hits) | median 1.5, worst 5.1, 33 of 160 over 3 | median 0.04, worst 0.28 |
| A far body turned 0.5–1.1 rad since it was animated | worst 3.2 | worst 0.04 |
| Planting / defusing after turning on the spot | 9–12 / 3.5, the whole clip | 0.0 (2.0 / 0.8 in the 0.08 s fade-in) |
| A plant begun on the run, first 0.25 s (900 frames) | worst 3.3 | worst 1.3 |
| A plant begun standing, bomb or gun in hand (6 holds, every frame of the fade-in at 60 and 240 fps) | the crouched hold's capsules: 19–32 | worst 1.4 (2.4 in earlier 1.9.4 builds) |
| A plant / defuse let go of (6 cases) | the body stood in one frame | worst 2.2 through a 0.15 s fade; the head moves at most 2.1 a frame |

**In the desktop app** (dev build, CS2 assets, 9 bots, 150 s a map, every frame the main camera drew; the head capsule the
shot uses against the drawn head):

| | 1.9.3's code (the commit before this work) | 1.9.4 |
|---|---|---|
| Nuke, Low: frames with the head hit box more than 3 HU from the drawn head | 312 of 66,651 (worst 36.1 HU) | 0 of 50,118 (worst 1.2 HU) |
| Mirage, Medium: the same | 480 of 56,271 (worst 36.2 HU) | 0 of 45,654 (worst 0.93 HU) |
| A bot planting (460 and 276 frames in 1.9.4) | 32.1 HU off on every frame | median 0.01 HU, 99 % within 0.56 HU, worst 1.2 HU (one frame of a plant's fade-in; 2.25 HU before the last fix) |
| Bots more than 2,000 HU away, frames over 3 HU | counted in the rows above | 0 of 42,177 and 0 of 39,755 |
| Frames a far body was not animated on (every other frame), worst | — | 0.56 and 0.13 HU |
| Frames where a shot 0.8 of the radius off the centre of the drawn head misses the whole body | 689 of 68,628 (Nuke) | 1 of 50,238 and 2 of 46,095 (see below) |
| Bots flinching from a hit, worst (344 and 345 frames) | the capsules did not flinch | 0.09 and 0.27 HU |
| First frame after a respawn | Mirage: 5 of 21 drawn lying, the head up to 302 HU off | 0 of 12 and 0 of 13 lying, head 0.01 HU, no hidden gun |

The three frames in the last row: one is a planter 0.055 s into the plant's fade-in (head capsule 1.2 HU off; the
1.9.4 build before the last fix had 2 and 8 such frames in a run of each map). The other two are a bot that came back
at the spot the camera stood on (63 HU from its feet): the eye was inside its head capsule, and a ray that starts inside
a capsule does not hit it. Its capsule was 0.01 HU from the drawn head; this is not a pose error and is the same in 1.9.3.

The same frames posed the way the last 1.9.4 build before the final round did (limbs at the drawn moment, but no flinch,
the newest facing and item): 11 frames over 3 HU on Nuke (worst 3.56 HU) and 6 on Mirage (worst 5.04 HU). Those were the
"far bots" frames left open in round 8; they were not a distance problem but the flinch and a turn between two animated
frames, and they are 0 now at every distance.

Close-up head grid in the same runs (29×29 rays over the drawn head, 22 and 20 samples): 96.0 % and 96.7 % of the drawn
head's pixels are a head shot, the rest a neck hit, 0.0 % miss; drawn body pixels missed 0.0 %. (On 1.9.3's code the grid
read 95.5 % and 96.4 % in these runs, when no planter came into the sample, and 84.8 % with 0.8 % missed in an earlier
run that caught planters.)

**Over LAN** (two muted browsers, Mirage, Darja hosting and watching Bob from 12 units):

| Bob is | 1.9.3 | 1.9.4 (two runs) |
|---|---|---|
| Standing | 0 HU | 0 HU |
| Reloading (AK), every drawn frame of the clip | median 4.0 HU, worst 6.0 HU | median 0 HU, worst 0.08 HU (123–128 frames) |
| Reloading crouched | median 2.3 HU, worst 3.8 HU | median 0 HU, worst 0.05 HU (149 frames) |
| Ducking and standing up | 95 % within 14.9 HU, worst 18.3 HU | 95 % within 0.7 HU, worst 0.7 HU |
| Flinching from a hit, every drawn frame (36–37 frames) | 1.7 HU (the same frames with capsules that do not flinch) | 0.04 HU |
| Letting go of a defuse (Dust 2) | the body stood in one frame (earlier 1.9.4 builds) | fades over 9 frames; the drawn head moves at most 0.17 HU a frame, its capsule stays within 0.3 HU |

Darja's shots at the upper edge of Bob's drawn head while he reloaded: 3 of 3 head shots, and the host's verdict was the
zone her own screen predicted every time, in both runs. After 5 kills a run, no frame of the first 0.6 s back showed the
last life's shot clip or a hidden gun.

The LAN suites at this commit: gd-agent-hitboxes-lan-e2e 10 of 10 checks (3 runs), gd-plant-defuse-lan-e2e 33 of 33
(6 runs), gd-agents3d-lan-e2e 9 of 9 (7 runs). Three things about these tests:

- gd-agents3d-lan-e2e used to fail about one run in three for a reason of its own: at one Mirage spawn it put Bob inside
  or behind a wall, where no bullet reaches him. It now puts him where the map's sight lines say Darja sees him, and reads
  his turn on every frame her page draws.
- Its shot at Bob's ankle is now decided by the first shot fired down an open line: a leg hit, or the check fails. Before,
  it made up to six tries and one leg hit among them passed. In the 7 runs the first shot was a leg hit every time.
- gd-plant-defuse-lan-e2e has a check where a tampered page does not tell the host it looked away from the bomb, and the
  host must end the defuse by itself. The test swallowed only the page's first let-go; the page's hold re-sync then sent a
  plain let-go one frame later, and that raced the page's new look to the host. When the let-go won, the defuse ended with
  no spark and the check failed (3 of 3 runs on one machine, and the same on 1.9.3's code). The test now swallows both, so
  only the host's own check can end the defuse. The game's code is unchanged here.

**The host's eye check** (how far above or below the shooter's pose a shot may start, beyond the fixed 26 HU tolerance):

| The shooter is | Earlier 1.9.4 build (round 2) | Round 8–9 | Now |
|---|---|---|---|
| Standing, ducking on the ground, running on the flat | 19.5 HU on every shot | 0 | 0 |
| Jumping (the take-off) | 19.5 HU | 9.5 HU | 0 |
| Walking off a ledge | 19.5 HU | 2.1 HU | 0 |
| Just up an 18 HU stair / ducking in the air | 19.5 HU | 18.8 / 18.9 HU | 18.8 / 17.6 HU, gone 0.3 s later |

**Cost.** The hit test allocates nothing per ray in any state (0.02 bytes a ray measured over 11 states, flinch
included; a 16-byte number a ray added on purpose is read as 16.00 and fails both allocation tests). One ray at a body
costs about 0.5 µs of CPU (all 19 capsules, bent by the look). Frame rate, like for like against the last commit before this work (gd-perf-stress,
1470×956 at 2×, 30 s, no fps cap, alternating runs):

| | 1.9.4 | 1.9.3's code |
|---|---|---|
| Mirage, Low: fps, 3 pairs | 110.1 / 110.5 / 101.4 | 110.0 / 104.9 / 105.1 |
| Mirage, Low: 95 % of frames within | 19.1–23.0 ms | 21.8–22.7 ms |
| Dust 2, Medium: fps, 6 pairs | 62.1 / 56.0 / 54.7 / 110.0 / 56.1 / 54.4 | 59.8 / 57.6 / 58.9 / 44.2 / 55.7 / 55.6 |
| Dust 2, Medium: 95 % of frames within | 26.2–29.2 ms (12.1 in pair 4) | 25.5–29.0 ms (33.4 in pair 4) |
| Other players' update on the main thread, a frame (Low / Medium) | 0.28–0.46 / 0.83–0.90 ms | 0.24–0.33 / 0.68–0.86 ms |

Other work was running on the machine (load average 2.3 to 15.9), and pair 4 shows how far that moves a run: 110 fps
against 44 in the same pair. On Low the two are level (107.3 against 106.7 fps on average). On Medium, leaving pair 4 out,
56.7 against 57.5 fps: 1.4 % apart, inside the spread between runs of the same code (54 to 62). So no drop can be read
from these runs, and a difference under about 2 % cannot be told on this machine. The other players' update costs about
0.1 ms a frame more on Medium (under 1 % of a 17 ms frame). A body out of view is animated every other frame, as in 1.9.3;
only a plant, a defuse, one of them let go of, or a throw in view is animated every frame.

Where that 0.1 ms goes (CPU time of one body's animation update in Node with CS2's agents, least of 9 passes, 1.9.3's
code → 1.9.4): standing 12.5 → 12.5 µs, running 16.7 → 16.7, reloading 22 → 22, crouched 24 → 14, firing 22.7 → 30.
A firing body costs about 7 µs more a frame. Each shot's kick is now drawn from that shot's own moment, so the hit boxes
can follow it; that blends the kick over the hold on more frames and keeps the left hand's reach for the gun running.
Nine bodies firing at once is about 0.07 ms a frame, and a browser profile of a 20 s fight shows the same (the agents'
animator 0.25 ms a frame against 0.18). Low shows less because it animates bodies past 15 m every other frame. Two small
costs were taken out in the last round: the host's clock was read twice per body each frame, and each body's record key
was built again every frame.

Three more Medium pairs were run in the last round with the order swapped (1.9.3's code first). The machine was busier
(load average 1.4 to 13.8; the same code ran from 53 to 103 fps), so they say nothing about frame rate: 93.8 / 52.9 / 56.1
fps against 102.6 / 68.9 / 54.3, the other players' update 0.51 / 1.00 / 0.95 ms against 0.36 / 0.66 / 0.88.

### For the host

The LAN version is gd1-5, one value for all of 1.9.4 (the breakable doors' health rides on it too; a 1.9.3 page is told
to update before it joins). On the wire since 1.9.3: the host marks the poses
of a player who is down (`dn`); a bot's pose carries its eye height (`ey`); a hit can name the moment the target's limbs
were drawn (`as`) and the moment and newest hit record its flinch was drawn with (`fa`, `fi`); the round keeps a plant or
defuse that stopped short (`pc`, `dc`: who, when, how far in). All are optional additions.
The hit box file carries the reload, plant, defuse, draw, shot, throw and jump clips (`acts`, sampled from CS2's own
clips). 1.9.3 reads the same file and ignores the additions. The final round changes nothing in the file: the flinch
and the fades are computed from what it already holds. To rebuild it: `node tools/import-cs2-sleeves.mjs --hitboxes-only --rebake`.

### Tests

`npm test` covers this with tests/gd-hitboxes.mjs, gd-hitboxes-acts.mjs, gd-flinch-pose.mjs, gd-lag-comp.mjs,
gd-agent-anim.mjs, gd-agent-life.mjs, gd-ragdoll-respawn.mjs (each compares the capsules with the agent the game itself
draws when CS2's files are on the computer, and runs its file-free part on CI). Over LAN: tests/browser/
gd-agent-hitboxes-lan-e2e.mjs, gd-agents3d-lan-e2e.mjs, gd-plant-defuse-lan-e2e.mjs.

## Stickers and StatTrak removed

The owner decided to take stickers and StatTrak out of the game.

- **Before:** in the skins menu you could put up to five stickers on a gun and turn StatTrak on. A StatTrak gun counted
  your kills on a small orange display in first person and in the inspect, and showed ERROR! in someone else's hands.
- **After:** the sticker controls and the StatTrak box are gone from the skins menu. No gun shows a sticker or a
  StatTrak display: not your own, not other players', not a dropped gun, not in the inspect and not when you watch
  someone. The host counts no StatTrak kills and never sends stickers or StatTrak to anyone.
- Finishes, wear, the pattern seed, name tags, knives and gloves are kept as they are: the removal does not touch them.
- Your saved skins still load. If an old save (yours, or the host's gd-skins.json) has stickers or StatTrak on a gun, the
  gun keeps its finish, wear, seed and name tag, and the stickers and StatTrak are simply left off. The same goes for a
  pick sent by an older page: it is accepted without them, never refused.
- Nothing changes in what the network sends, so pages and hosts of this version play together as before.

## Skins

### Gold and gunsmith finishes in daylight

Before: in first person in the sun, CS2's special finishes looked darker and greyer than in CS2. AWP | Gungnir was a dark
navy (CS2: a bright sky blue with white knotwork), AK-47 | Gold Arabesque's gold was brass and its wood a dark brown (CS2:
lemon gold, peach wood). The same for Golden Coil, Royal Paladin, Imperial Dragon, Desert Hydra and The Emperor.

After: your own gun is lit by the map's daylight, as in CS2:

- Under the open sky the light on your gun's paint is much stronger (×16 on its diffuse light), and its metal reflects the brightness of the map
  around you (×3.2). Where the sun reaches you, the map's own sun lights the gun, from its own direction and in its own colour.
- Indoors and in shade nothing changes, and a gun with no finish looks as before (only a finish's paint takes this light).
- Your arms and gloves keep 1.9.3's light (final fix round 2: they had a gentler share of it, and the gloves drew lighter grey).
- In that light the gun's colours are a little richer (×1.2), because the map's tone curve greys bright colours.
- Measured on Mirage's A site against the owner's CS2 screenshots: Gungnir's blue H 207 S .49 V .75 (Medium), S .51
  V .76 (Low) (CS2: H 207 S .59 V .69), its knotwork white (V .92); Gold Arabesque's receiver H 48 S .43 V .81 (Medium),
  S .40 V .83 (Low) (CS2: H 54 S .35 V .79).

### Gold Arabesque's wood (fix round 1)

Before: AK-47 | Gold Arabesque's wood was still dark brown in your hand (H 25 S .42 V .45 on Mirage) where CS2 shows a light
peach (H 26 S .35 V .76). The check that should have caught it measured "wood-coloured" pixels and picked up the gold.

After: the daylight on a finish's paint is stronger for its non-metal parts (wood, plain paint), so the wood is peach:
H 26 S .37 V .74 (Medium), H 25 S .35 V .76 (Low). Plain paints are as much brighter than their icons as CS2 draws them in
the sun (Asiimov ×2.3, Hyper Beast ×2.7 of the icon's brightness; CS2 ×2.2). The check now finds the wood exactly: a second
frame of the same pose with the wood painted magenta.

### The map stays as bright as before

1.9.3's first try at this (reverted) made the whole map about 14 % darker: the map's automatic exposure measured the
brighter gun and turned everything down. Now the exposure measures your gun and arms as they would look without the new
daylight. Measured on Mirage's A site with a rifle or a knife in hand, settled: see "Final fix round 2" below (the
earlier rounds measured up to 2.5 % darker on Low; the cause was the view-model probes, not the daylight).

### Doppler, Gamma Doppler and the other anodized finishes

Before: Doppler, Gamma Doppler, Ruby, Sapphire, Black Pearl and Emerald knives looked like flat pastel paint: Phase 2 a
smooth pink, Gamma Doppler a flat cyan, no smoke pattern.

After: they look like CS2's coloured chrome:

- Sharper reflections, highlights that burn to white and deep colour where the blade reflects something dark.
- In your hand they reflect a chrome studio (bright strip lights, a dark floor), as in CS2's pictures of them.
- The smoke strands of the Doppler pattern are glossier than the rest, so they catch the light.
- CS2's pearlescence is on: the colour shifts a little as the blade turns (most on Black Pearl).
- Fix round 1: the colour is the blade's own colour at the light's brightness, never tinted by the light (Mirage's warm
  sun had pushed some toward violet or yellow-green), at 80 % of its full strength (Gamma Doppler was too deep).
- Fix round 1, the check: a karambit Emerald "turned yellow-green while inspecting" (H 62–91 measured for CS2's 154)
  only in the old measurement — it averaged the warm grey handle in with the green blade. Measured on the blade alone,
  the karambit's twelve Dopplers and Gamma Dopplers match their icons' hue within 25° idle and inspecting (most within 15°).
- Fix round 2: the white of a highlight. In the sun the karambit's Gamma Doppler (Emerald) was half white (51 % of its
  blade nearly white, its CS2 icon 16 %), a flat green-white, while a dark blue like Sapphire never got a white streak.
  Now a highlight turns white only where its brightest colour channel goes past what the screen can show, as on a real
  screen: Emerald's blade stays green in your hand with white streaks where the sun catches it, Sapphire is deep blue
  with its streaks, Ruby red.
- Fix round 2, the check: while inspecting, the knife turned between the pictures the check took, so it measured empty
  space or the handle (the skeleton knife measured nothing, the stiletto its dark grip). The inspect is now held still
  for the moment it is measured. The icon side is measured on the blade's own colour (the butterfly's icon has teal
  handle inlays that made its Sapphire look cyan).
- Measured after fix round 2 (Mirage's A site): the karambit's twelve Dopplers and Gamma Dopplers pass every check in
  Medium and in Low (74/74 each); the butterfly, M9, bayonet and flip 74/74; the talon, stiletto, nomad and skeleton
  73/74 (the nomad's Ruby blade in its idle pose at .60 of its icon's brightness, the floor is .63). Still open: the
  anodized GUN finishes Glock | Gamma Doppler Phase 2 and SCAR-20 | Emerald draw 25–30° bluer than their icons (within 5–8°
  of CS2's own paint for them, which is itself 10–20° bluer than the icons), and knife handles (black by GD's rule) draw
  light grey in full sun.
- Every knife family, in first person, while inspecting and in other players' hands. The anodized gun finishes (Glock |
  Gamma Doppler, AWP | Man-o'-war and the others) get the same.

### Fix round 3 (what changed, and what is still open)

- Knives in the dark. Before: in a dark place (Overpass, under the bridge, on Low) the map's automatic exposure brightens
  the picture, and an anodized blade, which reflects a fixed bright studio, glowed white: Black Pearl's karambit was 68 %
  white, the bayonet's Doppler Phase 1 54 %. After: the blade's reflection follows the map's exposure, so it is as dark as
  the place you stand in. Same spot, Low: Black Pearl 10 % white idle / 30 % inspecting, Bayonet Phase 1 4 % / 22 %. In
  Mirage's sun nothing changes. The Overpass knife check passes 22/22.
- SCAR-20 | Emerald and Glock | Gamma Doppler. Before: 25–30° bluer than their CS2 icons. After: the candy colour on an
  anodized GUN is deepened toward its strongest colour (paint ^ 1.6), as a candy coat seen through twice: Emerald H 126–135
  for its icon's 130, Glock Gamma Doppler Phase 2 H 159–166 for 150 (measured in the dev app on Mirage's A site). Knives keep
  their look (deepening them made every Doppler too saturated).
- The view-model light probes are baked in an even order over the map, so a slow machine (fewer probes in the time
  budget) still has probes all over the map. (Fix round 5: they are calibrated on all baked probes again, as in 1.9.3 —
  calibrating on the first 24 drew the gun, and the map's exposure that reads it, differently from 1.9.3 at the same spot.)
- The checks: the owner's CS2 screenshots are now measured with the same pixel classes as the game (blue: hue 190–245 and
  S > .35; gold; wood), so the targets are Gungnir H 214 S .77 V .53, Gold Arabesque's receiver H 54 S .39 V .75 and its
  wood H 27 S .42 V .78. The test measures the gun in its idle pose after drawing it (as you see it), at the app's window
  size, with the probes the game baked (not a re-bake). The knife parts are split so that each one holds the shared
  browser under 5 minutes. The every-finish check's floor is .2 of the model's median (the stiletto | Stained, a real
  light patina, measured .26 against .35). The colour sheet now also runs on the code before this change (mapref).
- The map's brightness (still open). The same check run on 1.9.3's code and on this one (Mirage's A site, Low, settled,
  one run each, the app's window size): the map now draws brighter than 1.9.3 with a gun in hand — AK +4.4 %, knife
  +2.3 % (the check allows 2 %); before this round it drew 1.4–2.5 % darker. A try that measured the exposure on the
  pixel as shown made it +6.2 % / +3.9 % and was not kept. Not solved in this round.
- Still open, measured honestly: AWP | Gungnir's blue is H 207–208 S .52–.53 V .72–.81 in the test (CS2 S .77 V .53):
  hue right, still lighter and less saturated than the owner's CS2 screenshot. Every shader lever tried (stronger
  saturation on metal, a sky tint on reflections, a light floor) either did not reach S .77 or turned the gold finishes
  green (Eye of Horus H 102 for its icon's 52), so none was kept. Gold Arabesque's stock in the app's idle pose stays
  darker than the screenshot (it faces away from the light in GD's idle pose; the screenshot is an inspect pose).
  Doppler Phase 1 and Black Pearl are still lighter than their icons (V .60–.75 for .46–.53). AWP | Man-o'-war and Dual
  Berettas | Royal Consorts fail the colour check in some runs.

### Fix round 5 (the last open items)

- AWP | Gungnir. Before: a pale sky blue (H 208 S .53 V .69 on Dust II's mid, Low), where CS2 shows a deep royal blue
  (the owner's CS2 screenshot: H 214 S .77 V .53). After: under the open sky a COOL painted metal (blue over red) is drawn
  deeper and more saturated; golds and chromes are not touched. Measured with the same pixel class as the screenshot:
  Dust II Low H 208 S .78 V .55, Mirage A site Low H 208 S .78 V .63, Medium H 208 S .75 V .62 — all within the owner's
  limits (±12°, ±.12, ±.12). The knotwork stays white (V .79–.80), brighter than the blue. In the desktop app (Mirage A
  site, Medium) it is royal blue with white knots: idle H 212 S .68 V .41, inspect H 210 S .75 V .47 (CS2 H 214 S .77
  V .52). Note for anyone measuring the app: its screenshots carry the display's colour profile; read raw they show
  about .15 less saturation (that is how the app earlier read S .46–.47) — convert them to sRGB first.
- AK-47 | Gold Arabesque's wood. Before: lavender-pink under Dust II's blue sky (S .28, CS2 .42). After: the extra
  daylight on the paint has the sun's warm colour instead of the sky probe's: Dust II H 29 S .41 V .76, Mirage Low
  H 30 S .39 V .86, Medium H 29 S .43 V .71 (CS2 H 27 S .42 V .78). The gold receiver: H 47 S .42–.45 V .66–.78 (CS2 H 54
  S .39 V .75).
- Not too bright on Mirage. The daylight on the paint is a little weaker (diffuse ×16 instead of ×18, metal reflection
  ×3.2 instead of ×3.5), and a very bright painted pixel is rolled off gently (above a luminance of .4 in linear light it
  rises at half the rate; hue and saturation kept). Before: AWP | Desert Hydra's tan burned toward white on Mirage Low
  (V .93–.95), the M4A1-S | Hyper Beast was off by ΔE 15.8. After: both pass.
- Doppler knives. Each anodized finish now has its own small settings: how bright its colour is under the white streaks,
  how saturated, and where the white streaks begin. Doppler Phase 1 and Black Pearl are darker candy (×.85 and ×.88):
  before, the karambit's Phase 1 was a pale lavender blade (V .83, its icon .51); darker settings were tried, but at ×.6
  the skeleton knife's Phase 1 and the nomad's Black Pearl fell under their brightness floor. Ruby is ×1.15 (the nomad's
  was under its floor), Sapphire ×.85, Phase 4 ×.9 with less saturation, Phase 3 less saturated (×.75). Phase 1 shows
  white streaks sooner (the skeleton's had none), Gamma Doppler Phase 1 later (the bayonet burned a third of its blade
  white in inspect).
- A bug found on the way: the knives were meant to use a plain candy colour (^ 1) but in fact used the guns' ^ 1.6 since
  fix round 3, because the code checked the built-in stand-in's name instead of the CS2 finish id. Every knife number
  since was measured with ^ 1.6, so ^ 1.6 is kept and now chosen on purpose.
- Anodized guns: Golden Koi ×1.35 brighter (on Dust II it was under its floor, Y ×.55 of its icon), SCAR-20 | Emerald
  and Glock | Gamma Doppler Phase 2 deeper toward their main colour (ΔH 26 and 20 before).
- The view-model probes are calibrated on all baked probes again, as in 1.9.3.
- The map's brightness: the same check on 1.9.3's code and on this one (Mirage's A site, settled, every probe baked):
  Low AK -1.3 %, knife -1.5 %; Medium AK -1.6 %, knife -1.5 % (limit 2 %; fix round 3 had +4.4 % / +2.3 %). Agents are lit
  by the same map light and drawn through the same auto exposure, so they move by the same amount; they were not
  measured on their own.
- Gloves. A fresh bake of all 94 CS2 glove finishes with the fixed baker (eb3cbbd) is byte-for-byte the same as the files
  in the app's gloves folder (478 files; only the date in gloves.json differs), while the baker from before the fix gives
  different Brocade Crane and Tortue pictures. So the app's gloves were already made by the fixed baker on Nov 20 (the
  fix was committed later, on Nov 25). Nothing was re-installed. In the desktop app Driver Gloves | Brocade Crane are red
  and Specialist | Tortue royal blue.
- The colour sheet: the owner-screenshot finishes (Gungnir, Gold Arabesque) are checked against the screenshot both ways
  and have no ceiling from their icon (CS2 draws Gungnir's blue far above its icon); an anodized gun's inspect brightness
  is printed, not checked, like a knife's (a coloured mirror turned away from the sun is dark). The contact sheet is drawn
  in a separate blank page (the game's page crashed drawing it on Medium after every check had run).

### Every finish paints the gun

A new check holds every imported finish (guns and knives) in first person and makes sure it is drawn from its CS2 picture
and changes the gun. 1.9.3's reverted try had about 14 finishes that showed the bare gun. Measured: all 737 imported finishes (502 gun, 235
knife) paint the weapon.

A second check holds the guns WITHOUT a finish in the sun and compares them with 1.9.3: they look the same (the first
try at the daylight drew a default AK-47 silver-white; now only a finish's paint takes it). Fix round 2: that check compared the AK on
different pixels in the two versions (where the gun shades your now brighter glove, the glove counted as the gun in one
of them) and reported the AK 6 % darker; compared on the pixels that are the gun in both, it is the same (V .130 and .130).

### Nova finishes (fix round 1)

Before: five Nova finishes (Wild Six, Smart Gun, Sobek's Bite, Ocular, Rising Sun) painted only about a quarter of the
gun; the rest showed the bare Nova. The tool that maps CS2's finishes onto the gun took the Nova's main body for a small
extra part (like a scope lens) and left it unpainted.

After: a part is only treated as a small extra when it really is small. The Nova's finishes were baked again into the
app's folder (the old ones kept as a backup) and cover the whole gun like every other Nova finish (paint coverage .26 → .89).

### The AWP's scope and stock (owner, Dec 1: "colors are okay now — scope and stock")

What was wrong, and what CS2's own files say:

- **A scope painted where CS2 leaves it plain.** CS2's pattern finishes (hydrographic, anodized, fade: BOOM, Electric
  Hive, Graphite, Lightning Strike, Man-o'-war, Silk Tiger, Fade) paint only the AWP's stock. The scope, its rings, the
  barrel, the bolt, the bipod, the cheek rest and the butt pad stay plain dark gunmetal and rubber — every such AWP
  picture in CS2 shows it, and the gun's files carry the mask (the alpha of its paint AO picture, on its first material).
  Our bake painted the whole gun: Fade's scope was pink and its butt pad silver, Man-o'-war's scope and barrel gold,
  Lightning Strike's purple. The bake now follows the mask.
- **Default green under the paint.** Where a finish leaves a part unpainted the game showed the AWP's default finish
  there — olive green. CS2 shows the gun's bare material (a neutral dark grey; the green is itself a paint). The bake now
  writes that bare material into those parts, so an unpainted scope is dark grey-black, as in CS2.
- **Fade ran the wrong way.** Its colours were spread over the whole gun, purple at the muzzle and silver at the butt.
  It now spans the stock: gold by the barrel, pink at the grip, purple-blue at the butt, as CS2's picture of it.
- **Dark paint and warm paint in the sun.** A paint under about a sixth of full brightness (charcoal, black carbon)
  now keeps its depth in daylight (× .35 at its darkest), and a bright warm paint that passes full brightness is
  scaled back as a whole instead of losing its red first (Dragon Lore's tan had turned lemon-yellow). Both are small
  changes and both are for the AWP only (`GUN_LOOK.sniper.dark` / `.hue` in `dist/skin-render.js`).
- **Relief.** 14 of the 35 AWP finishes bring their own relief map in CS2 (Chrome Cannon's raised scrollwork, Gungnir's
  and The Prince's engraving, Desert Hydra, Duality, Neo-Noir, Containment Breach, Wildfire, Printstream, Ice Coaled,
  LongDog, Queen's Gambit, Sovereign Flame, CMYK). The bake now makes one more picture for those (`<kit>_nrm.jpg`),
  and your own gun draws it in place of its normal map while that finish is on. It uses the picture slot the gun's
  normal map already had: nothing new is compiled, and a finish without relief costs nothing.
- **Dark glass in the scope.** The AWP's scope lenses are the same dark, dull glass under every finish. Before, the rear
  lens showed a coloured patch (the sky and the lights mirrored in it, or the finish's paint).
- **Less shine.** The AWP's finishes shine a little less (their reflections × .33, was .45).

25 AWP finishes were baked again into the app's folder (the 7 pattern finishes, Medusa, and the old-layout ones whose
data picture changed by at most 2/255); 14 relief pictures were added. The folder as it was is kept beside it as
`skins.bak-20261201-awp`. No other gun and no knife was baked or changed: an AK, an M4 and a karambit pictured with the
code before and after are the same picture (mean difference ≤ 0.001), and the map is as bright as before.

Checked on Mirage, Low, in the sun (all 35, idle and inspect, beside CS2's own picture of each), in shade (9), and on
Medium and High (7).

Known limits:

- Electric Hive's muzzle clamp and bipod feet are purple in CS2; ours are plain. Why CS2 paints them on this one
  finish and not on BOOM or Lightning Strike is not found.
- Mortis and Duality draw lighter than CS2's pictures of them (olive-tan and pale pink for dark brown and dark red).
  The bake treats their whole stock as metal, which the sun lights up; there is no CS2 screenshot of them in daylight to
  settle it, so they are left as they were.
- Silk Tiger is darker than CS2's picture (steel blue for pale cyan and peach).
- Where paint is scratched off by wear, the gun under it is still the default finish (green on the AWP), not CS2's bare
  material.
- Relief is drawn on your own gun only, not on other players' guns, and only AWP finishes have it so far. 497 finishes
  on the other guns bring a relief map in CS2 (AK-47 | The Oligarch among them); the tool can bake them once the look is
  approved.
- The pictures the colour test takes are brighter when the computer is busy with other work (a gun's Hydra V .71
  busy, .64 idle, same code). Pictures taken while a bake was running were thrown away and taken again.

### Gloves

The CS2 gloves come from the fixed glove baker: Driver Gloves | Brocade Crane has a red hand (it was near black) and
Specialist Gloves | Cloud Chaser (the TORTUE gloves) is royal blue velvet (it was black). The glove import was run again
and found the app's gloves already made by the fixed baker. Checked in game on Mirage (CT and T, rifle and knife inspect): Brocade Crane
red, Cloud Chaser royal blue with its TORTUE strap.

## Known limits

- **Smoke is unchanged from 1.9.3.** No smoke change is part of this release.
- **Agents' hit boxes** still differ from the drawn body in a few small places, listed under "What it does not change" in
  Agents: hit boxes that match the body you see (the SAS helmet outside CS2's head capsule, as in CS2; a fast hand up to
  7 HU off for a moment; up to 1.4 HU in a plant's first 0.08 s; no hit on a capsule your eye is inside). The Dual
  Berettas are still drawn as one pistol on other players.
- **Other players' gun poses:** the P2000, MAG-7, Sawed-Off, SCAR-20, G3SG1 and Zeus x27 hang in the hand where CS2 hangs
  them, but the body still stands in the AK's (or the Glock's) pose, not each gun's own CS2 pose. That needs the hit boxes
  rebuilt with it, so it waits for a later update.
- **Breakable doors:** CS2's files don't say at what health a door changes to its next damage model; GD changes it at
  every fifth of its health. The shards are GD's own effect, not the old model's pieces as in CS2. Without the door import
  (`node tools/import-cs2-doors.mjs`) the whole door stays drawn at every stage, though shots pass its holes.
- **Skins picked in the middle of a fight** reach the other players after about 1.5 s each (the newest first). A gun bought
  before that still shows plain until its small picture arrives. Skins picked before the round show from the first frame.
- **Inspect:** the arm is one straight piece in CS2's models, so in a blend the far end of the arm can sit differently
  from CS2's, while the hands are where CS2 puts them.
- **Old map files:** a map file imported before 1.9.4 that is not one of the exact files the load-time table was made
  from loads as in 1.9.3 (long doors and mid doors shut to the body), and the console says to import it again.
- **Overpass** has no navigation file, so the automatic passage walks were not run there; its door was walked in play.
- **Skins:** relief is drawn on your own gun only, and only the AWP's 14 relief finishes are baked. 497 finishes on the
  other guns have a relief map in CS2 and are not baked yet. The AWP's other known limits are listed under The AWP's
  scope and stock.
