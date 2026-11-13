# Global Defensive 1.7.0

Created by **Darja**.

1.7.0 makes Medium faster, splits the settings into CS2's pages with a new Auto quality that holds your FPS target, shows
the bomb's damage on your health bar, brings back the Loadout screen with skins, adds CS2's sub-tick input, opens Cache's
vent and Nuke's windows, and drops the defuse kit like CS2. Everyone in a LAN room should update to 1.7.0 together.

## Performance

- Medium runs faster: the game sends about 40% fewer drawing commands to the graphics card each frame, with the same
  picture.
- On MacBook Retina screens, Medium now draws at 1080p's pixel count (still sharper than 1080p), so it stays at 60 fps
  once the laptop is warm.
- On a MacBook Air, all 8 maps hold 60 fps on Medium and on Low in 10-player fights. Inferno on Medium at 1920×1080 now
  holds 60 fps too (it was about 52 in fights).
- **Medium felt slow for you?** Check **Settings → Video → Advanced video**. MSAA 2× or 4× (Anti-aliasing) and a custom
  or stretched resolution cost a lot of frames: MSAA 2× alone took one MacBook Air from 60 down to about 41 fps. Pick
  your Graphics quality again to set every advanced option back to Auto, and set the resolution back to your screen's
  own.

## Settings

- Settings are split into pages like CS2's: Video, Audio, Game, Keyboard / Mouse and Crosshair / Scopes. All your
  settings are kept.
- The Video page is simpler: display, brightness, frame rate and one Graphics quality choice. The fine-tuning is under
  **Advanced video**.
- New **FPS target**: with Graphics quality on **Auto**, the game measures your matches, picks the best quality that holds
  your target and shows which one it chose ("Auto: Medium for 60 FPS").
- Auto changes quality only at quiet moments (freeze time, round end), remembers what it found for your computer and
  doesn't keep flipping back and forth. A quality you pick by hand stays as you picked it.

## HUD and buy menu

- While the bomb is planted, your health bar shows how much the explosion would take where you stand, as in CS2. That
  part pulses red and the rest stays green. All green means the blast can't reach you; all red means it would kill you.
  It counts your armour, updates as you move and pulses faster as the timer runs down.
- When you are dead, you see the same bar for the player you watch.
- Buy menu: what you can't afford is greyed out and updates live as your money changes. Clicking a greyed-out item tells
  you how much money you are missing, as in CS2.
- Buy menu: click a gun in the **Dropped Weapons** strip to pick it up from anywhere in your spawn during buy time. This
  works over LAN too.

## Loadout and skins

- The Loadout screen works from the main menu again, knife and gloves slots included.
- Pick a skin for every gun, your knife and your gloves right on the Loadout screen: a CS2-style grid with rarity colours,
  a big preview and wear choices. Right-click a gun in the list, or use the brush badge on a slot, to see its skins.
- Your skins are saved on your computer and used in your next match, in first and third person and on dropped guns.
  Everyone on your LAN sees them.

## Feel and first person

- Movement keys and clicks now count from the instant you press them, as CS2's sub-tick does. Counter-strafes, crouch
  peeks, shift-walks and taps feel the same at 30 fps as at 144.
- Inspects keep playing while you walk, jump or crouch, and blend in quickly after firing, as in CS2.
- Pulling a grenade's pin during an inspect stops it at once. Planting the C4 ends an inspect cleanly, and you can't
  inspect while planting.

## Maps

- Cache's vent works like CS2's: shoot or knife the vent covers, crawl from mid into the vent room and drop out over B.
- Nuke's Observation windows over B, and the other breakable windows, can be crouch-jumped through once broken.
- Collision that CS2 meant only for bullets no longer blocks players. Doorways and vents on Cache, Ancient, Anubis,
  Inferno and Dust II are now exactly CS2-wide, and Cache's fake breakable glass is gone.
- Nuke's rafters over A can be walked again, past the post.
- Every door, vent cover, window and ladder on the 8 maps was checked against CS2's own player size. The map looks are
  unchanged.

## Defuse kit

- A CT who dies with a defuse kit drops it at the body, as in CS2. It lies there until the round ends, drawn with CS2's
  own kit model.
- Any CT without a kit picks it up by walking over it (or with E) and then defuses in 5 seconds. Terrorists can't take
  it, and you can't drop your kit with G.
- Bot CTs now sometimes buy a kit, drop it when they die and pick dropped kits up.

## Dropped items

- Dropped items land like CS2's: a short hop and a skid that stops quickly, with no rubbery bounce. Running and
  jump-throws still throw them much farther.
- When a player dies, their gun, the grenade in their hand, their Zeus and the bomb are thrown from their hands the way
  G throws them, instead of falling in a random direction.
- A gun replaced by a buy is thrown like a G drop. A gun dropped into a wall lies beside it, and items no longer get stuck
  hopping in corners. Shots and grenades push a lying kit like a dropped gun.

## Your CS2 files

Valve's maps, sounds and pictures are never part of the download. In 1.7.0 only the 8 map files (collision) changed;
the models, sounds and map looks are the same as in 1.6.0.

- **Easiest:** on a computer that already has the 1.6.0 assets, go to **Settings → Game → Models and maps → Import asset
  pack** and choose `Global Defensive 1.7.0 Update.zip` (made with the last command below). On a new computer, import
  the 1.6.0 assets first (the `Global Defensive Assets 1.6.0` folder, compressed), then this update. Only the LAN host
  needs it.
- **From your own CS2 install:** run these in Terminal, in this folder. They need the map exports in
  `~/CS2-extract/export/<map>` and Source2Viewer-CLI in `~/CS2-extract/tools/s2v` (without it, the vent covers and
  windows stay solid). The first line backs up your current map files.

```bash
APP="$HOME/Library/Application Support/Global Defensive"
mkdir -p ~/CS2-extract/backup/maps-before-1.7.0 && cp -c "$APP"/maps/*.bsp ~/CS2-extract/backup/maps-before-1.7.0/
# Map collision: CS2's player-only and bullet-only collision, breakable vent covers and windows
for id in dust2 mirage inferno nuke overpass ancient anubis cache; do
  node tools/maps/phys-surfaces.mjs $id && node tools/maps/phys-surfaces.mjs $id --attrs &&
  node tools/maps/import-cs2-map.mjs $id ~/CS2-extract/export/$id "$APP/maps"
done
# An update pack for your other computers: only the files changed since 1.6.0
node tools/make-update-pack.mjs --since 2026-11-13T10:00 --label 1.7.0
```

Without them, the game still works with your current files, but Cache's vent and the breakable windows stay closed.

## Known limits

- The 60 fps numbers come from one MacBook Air with nothing else running. A busy computer still drops frames (Overpass on
  Medium fell to 53 fps while another program was loading the machine).
- Spray patterns are still GD's own tables. CS2 makes its patterns in game code that isn't in its files.
- The M249 and Negev have no settle animation after an inspect yet.
- Every map surface uses concrete's bounce for dropped items. Bots don't walk over to a dropped kit; they take it only
  when they pass it.
- The packaged 1.7.0 desktop app was not smoke-tested before release; the same code was tested inside the 1.6.0 app.
