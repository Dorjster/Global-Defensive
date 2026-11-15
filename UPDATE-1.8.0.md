# Global Defensive 1.8.0

Created by **Darja**.

1.8.0 keeps the frame rate at 60 fps match after match, even on a hot laptop, and makes grenades, dropped items, bomb
sounds, knife hits and the radar work like CS2's. It also brings a simpler main menu, a separate freeze-time music kit,
CS2's third-person weapon draw for agents and Ancient's atmosphere on every map. Everyone in a LAN room should update to
1.8.0 together.

## Frame rate and heat

- Fixed the game getting slower and the laptop hotter after a couple of matches. Maps you are no longer playing are now
  freed, in the game and in the hosting room, so memory stays flat from match to match.
- On laptops that heat up, like a fanless MacBook Air, the game lowers its render resolution as soon as a fight starts
  dropping frames, instead of running at 30-50 fps until the round ends. It raises the resolution again slowly.
- Auto graphics switches back right away when a better preset it tried can't hold 60 fps. On weak PCs it settles on Low.
- Low holds 60 fps on every map, also on a graphics chip half as fast, and Medium holds 60 fps on every map on a MacBook
  Air.

## Grenades and lineups

- Grenades fly as in CS2: the same starting point, the same speeds for left, right and both-button throws, the same
  gravity, bounces and the moment they stop.
- Flashbangs and HE grenades go off at CS2's moment.
- Jump-throws work like CS2's without a bind: jump and let go of the grenade at about the same time.
- 27 famous CS2 smoke lineups on Mirage, Dust II, Inferno, Nuke, Anubis, Ancient and Overpass (Mirage jungle and stairs,
  Dust II xbox and CT, Inferno CT, coffins and banana, and more) land where they land in CS2, at the same time.

## Dropped items

- Dropped guns, grenades, the bomb and the defuse kit spin in 3D and land in the pose they come down in.
- A gun landing on its end stands for a moment, then tips over flat with a small rock. On stairs and slopes, items lie
  along the surface.
- Every player on the LAN sees the same landing and the same resting pose, and E still picks the item up however it lies.

## Bomb sounds

- Bomb plants and defuses can be heard through walls at CS2's level. They were up to 17 dB too quiet behind cover, so
  fakes now work as in CS2.
- Starting a plant or a defuse and letting go is still heard by everyone.
- Your own plant sounds come from your hands (the case opening and the keypad). Enemies hear the case, not your keypad.
- New: the soft sound of the bomb being set down at the end of a plant.

## Knife

- Knife hits on walls, floors and objects sound and look like CS2's: the metal tink, the surface's own impact sound,
  sparks or dust, and a slash mark.
- Knife hits and stabs on players are heard by everyone nearby, and other players see and hear your knife hits over LAN.
- Hitting a wall plays CS2's hit animation instead of the miss swing. A swing can knock a dropped gun in front of you.

## Radar

- The radar works like CS2's. The host decides who is spotted, so a whole team sees the same enemies.
- A lost enemy leaves a red "?" where he was last seen. Enemies who fire flash on the radar, and team mates on another
  floor get up and down marks. Nuke's floors fade between each other.
- New: CS2's player ping on the middle mouse button, in the world and on the radar, with CS2's sound. You have 5 pings,
  and one comes back every 20 s.
- The radar shows how far your footsteps carry, as CS2's faint ring. Dropped defuse kits show on the CTs' radar.
- All of CS2's radar settings are in **Settings → Game → Radar**: force square, alternate zoom (with a key you can bind),
  dynamic zoom, icon size, background opacity, blur and blend.

## Music

- New: **Settings → Audio → Freeze time music**. Pick a separate music kit for the start of each round, keep "Same as
  music kit", or turn it Off.
- Your main music kit still plays the round end, the MVP anthem and the 10-second countdowns. Each player picks their
  own, offline and over LAN.

## Menus

- A new, simpler main menu: Play, Loadout, Settings and Quit. Practice and LAN Host / Join sit right under Play.
- The main menu shows a CS2 picture of the last map you played (once CS2's files are imported).
- Settings are tidier: one list per page, switches for on and off, and rarely used options folded away.
- The menus no longer use costly blur effects, so they stay light on weak laptops.

## Agents

- Other players and bots no longer hold their weapon up by their eyes while switching. Guns, pistols, knives and grenades
  come out with CS2's third-person draw, timed with the first-person draw.
- Switching mid-reload or right after a throw no longer drags the new weapon through the old animation.
- Agents use CS2's full material maps: sharper detail, real roughness, metal and shading. Low loads smaller versions.
- The P key no longer switches between first and third person, as in CS2. Spectating still uses the third-person view.

## Map atmosphere

- Every map takes on Ancient's mood: filmic colours, soft highlights, cool shadows and a blue-grey depth haze, while
  keeping its own colours. Bright maps like Anubis and Mirage glare less; dark corners of Overpass and Cache are easier
  to see into.
- **Settings → Video → Map atmosphere**: "Rich" (the default) or "CS2" to see each map exactly as imported. It costs
  nothing on any preset.

## Your CS2 files

Valve's maps, sounds and pictures are never part of the download. 1.8.0 adds agent material maps, the main-menu map
pictures, the knife slash marks, the ping sound and the bomb set-down sound. The maps are the same as in 1.7.0.

- **Easiest:** on a computer that already has the 1.7.0 assets, go to **Settings → Game → Models and maps → Import asset
  pack** and choose `Global Defensive 1.8.0 Update.zip` (made with the last command below). Only the LAN host needs the
  maps and sounds, but each player needs the menu pictures and agent textures to see them.
- **From your own CS2 install:** run these in Terminal, in this folder. Each one backs up what it replaces first. They need
  CS2 in `~/CS2-extract` and, for the agents, the agent exports in `~/CS2-extract/export/agents`.

```bash
APP="$HOME/Library/Application Support/Global Defensive"
# Agents: CS2's full material maps (2048 normals, ambient occlusion, roughness, metal)
node tools/upgrade-cs2-agent-textures.mjs --assets "$APP/assets"
# Main menu: CS2's play-menu map pictures
node tools/import-cs2-menu-art.mjs
# Knife slash marks on walls
node tools/import-cs2-knifefx.mjs
# The radar ping sound and the bomb set-down sound
node tools/import-cs2-sounds.mjs --only ui.ping --assets "$APP/assets"
node tools/import-cs2-sounds.mjs --only c4.plantquiet --assets "$APP/assets"
# An update pack for your other computers: only the files changed since 1.7.0
node tools/make-update-pack.mjs --since 2026-11-14T19:15 --label 1.8.0
```

Without them, the game still works with your current files: the menu keeps its old background and knife hits show no
slash mark.

## Known limits

- A few smoke lineups still miss: Mirage window from T spawn, Dust II xbox from T spawn, the B doors smokes and the
  Anubis window smokes. Mirage window hits a block in the imported map that can't be checked against the real game.
- Medium can stutter once on Ancient while the resolution steps down from its top setting. On a graphics chip half as
  fast, Medium misses 60 fps on the heavy maps; Auto graphics moves those computers to Low, which holds 60.
- The 60 fps numbers come from one MacBook Air with nothing else running.
- Knife slash marks are flat marks. CS2's typed pings (enemy, weapon, bomb) aren't in yet; the ping is the plain one.
- A spectator who picks a side during a round joins next round; if the host restarts the match before then, the pick is
  lost and he has to pick again.
- The packaged 1.8.0 desktop app was not smoke-tested before release; the same code was tested inside the 1.7.0 app.
