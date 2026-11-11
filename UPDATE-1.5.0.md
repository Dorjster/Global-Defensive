# Global Defensive 1.5.0

Created by **Darja**.

1.5.0 brings the maps, drops, buying, inspecting and the bomb round much closer to CS2, and makes the game run smoother on
ordinary laptops. Everyone in a LAN room should update to 1.5.0 together.

**If the game felt laggy:** go to **Settings → Graphics preset** and pick **Auto** or **Low**. Auto now chooses Low on
laptop graphics, which holds a steady 60 FPS in fights. A preset you chose yourself is never changed for you.

## Maps

- Paint, posters, rugs, signs and the A/B site arrows sit flat on walls and floors. Before, they floated about 40 cm out.
- CS2's second texture layer is back, for example plaster over brick, sand over cobbles and blended ground.
- Far fewer see-through gaps in floors, walls and door frames, especially on Low.
- Wallbangs use each wall's real CS2 material, so CS2's wallbang spots work. Before, most of Inferno counted as wood, and
  bullets went through some of Cache's walls.
- Doors swing at CS2's speed, double doors open together, door frames are sealed and doors never break. CS2's breakable
  windows break like glass.

## Bomb, round and music

- No song when the bomb is planted. At 10 seconds before the explosion, everyone hears their own kit's 10-second track,
  alive, dead or spectating, and in sync over LAN. The round's own 10-second countdown works the same way.
- Planting and defusing show a bar with the time left, also when you spectate a teammate.
- First-person planting plays CS2's keypad animation at its real speed, with the keypresses matching the beeps.
  Third-person players crouch to plant and kneel to defuse.
- You can't shoot or reload while defusing.
- Bot takeover: kills, damage and MVP made while you control a bot count for the bot, not for you.

## Dropping and picking up

- G drops guns, the bomb, the Zeus and grenades; only the knife can't be dropped.
- Dropped items are tossed like in CS2: an arc from the hand, a tumble, a short bounce and a skid. They fly farther when
  you run or jump-throw, and they never float, sink or pass through walls.
- Dropped guns look exactly like the gun in your hands, skin included. 13 guns and grenades (Galil, SG 553, SSG 08, MAC-10,
  UMP-45, P90, MP5-SD, XM1014, Nova, M249, HE, flash and smoke) now use their real CS2 model on the floor and in other
  players' hands.
- Look at a weapon to see **[E] Pick up …**, then press E to pick up that exact weapon. If the slot is taken, it swaps
  with your gun.

## Buy menu and team menu

- B opens a CS2-style buy menu: CS2's five columns, rolling money, buy time left, CS2's error messages, Re-Buy, Auto Buy
  and Refund All.
- A **Dropped Weapons** strip under the buy menu shows the weapons lying in your spawn. Click one to pick it up when you
  are close enough. A dropped bomb shows for Terrorists only.
- The team menu closes by itself once you pick a side. M opens it again.

## Inspect and draw

- F inspect works like CS2. Tapping F keeps an inspect going, so the Deagle keeps spinning. Holding F loops it.
- R with a full magazine inspects; otherwise R reloads and ends the inspect cleanly. Knives, grenades and the C4 ignore
  R.
- Every knife, gun and grenade picks from CS2's draw and inspect animations on every deploy, for example the Butterfly's
  two draws.
- No more sudden jumps between animations. On slow laptops, the inspect plays at its real speed instead of being cut
  short.

## Frame rate and graphics

- Frame limit: 60, 90, 120, 144, 165, 180, 200, 240 or Unlimited. Auto follows your screen's refresh rate. Nothing goes
  below 60, including `fps_max` in the console.
- Auto graphics picks Low on laptop graphics. Only Apple M Pro, Max and Ultra start on Medium.
- Medium draws about 11% fewer pixels on Retina screens.

## Your CS2 files

Valve's maps, models and sounds are never part of the download.

- **Easiest:** import a ready assets folder. On the computer that made it, find `Global Defensive Assets 1.5.0` on the Desktop and right-click → Compress. On the other
  computer, go to **Settings → Models and maps → Import asset pack** and choose that zip. Only the LAN host needs it.
- **From your own CS2 install:** run these in Terminal, in this folder. Each one backs up the current files first. The
  map rebuild is slow and needs Blender.

```bash
APP="$HOME/Library/Application Support/Global Defensive"
# Map collision: real wall materials for wallbangs, doors and glass
for id in dust2 mirage inferno nuke overpass ancient anubis cache; do
  node tools/maps/phys-surfaces.mjs $id && node tools/maps/import-cs2-map.mjs $id ~/CS2-extract/export/$id "$APP/maps"
done
# Map visuals, then fog and colour
node tools/import-cs2-maplook.mjs dust2 mirage inferno nuke anubis ancient overpass cache
node tools/import-cs2-look.mjs --cs2 ~/CS2-extract --assets "$APP/assets"
# First-person draw and inspect animations, and their sounds
IDS="knife knife-t butterfly stiletto m9 karambit bayonet skeleton talon flip nomad pistol usps p250 fiveseven cz75 tec9 deagle p2000 elite revolver zeus mac10 mp9 mp7 smg bizon ump45 p90 shotgun xm1014 mag7 sawedoff galil famas ak m4 m4s sg553 aug ssg08 sniper scar20 g3sg1 lmg negev he flash smoke molotov decoy incendiary c4"
echo $IDS | xargs python3 -I tools/cs2-fp/export_missing.py --assets "$APP/assets" --install --replace
echo $IDS | xargs python3 -I tools/cs2-fp/fp_sounds_add.py --assets "$APP/assets"
# Real CS2 models for 13 dropped guns and grenades
python3 -I tools/cs2-fp/world_missing.py --assets "$APP/assets" --install
```

Without them, the game still works with your current files.
