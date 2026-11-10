# Global Defensive 1.1.0

Created by **Darja**.

1.1.0 is a large update that brings Global Defensive much closer to how CS2 plays and feels. It keeps the game light enough for
ordinary laptops and fully playable over LAN. Everyone in a LAN room should update to 1.1.0 together.

## Fixes

- **Dropping and swapping guns works again.** In 1.0.0, G always said "You can't drop the knife", and E or walking over
  a gun never picked it up.
- **Planting and defusing.** A plant or defuse no longer cancels itself a moment after it starts. The progress bar is
  smooth, and it turns red when a defuse can't finish in time.
- **Bomb beeps.** Beeps, the warning and the final beeps no longer cut each other off.
- **Esc closes the team menu (M).**
- **Molotov fire wears Kevlar down.** The incendiary wears it faster, as in CS2.

## Gameplay, as in CS2

- **Damage** rounds down the way CS2 does, so breakpoints match. For example, an AK-47 headshot through a helmet deals 111.
- **Flashbangs** are weaker and shorter, especially when you look away from them.
- **Round flow.**
  - There are 7 seconds after a round ends.
  - Halftime is a 15-second pause before sides swap.
  - The host can set freeze time from 0 to 15 seconds (default 15).
- **Zeus x27.**
  - It recharges 30 seconds after a shot instead of being used up.
  - It fires two crackling blue wires that other players see.
  - It has a blue muzzle glow and a charge meter on the gun.
- **Bullet crack.** An enemy bullet that passes close to your head makes a crack or whiz from the direction it went past.
- **Bot takeover.** While dead and watching a teammate bot, press **E** to control it for the rest of the round.
- **Choosing a team.** The team menu opens at the start of every Defuse match. Pick Terrorists, Counter-Terrorists,
  Auto-select or Spectate. Nobody is put on a team automatically.
- **Bots on each team.** The host can set Bot teams to Manual, choose how many bots go on each side, and move single
  bots. In Manual, bots stay where the host puts them.

## Look and sound

- **Kill emblem.** It animates the way CS2's does: a flash, a rising beam, and a card that cools from white to orange. A
  multi-kill adds extra effects.
- **Top bar.**
  - Each player's portrait shows a skull for every kill they made this round.
  - From the end of a round until the next freeze time ends, it shows your damage dealt and taken ("100 in 1").
- **Teammates.**
  - Each living teammate has a name and an HP bar above their head.
  - When your crosshair is on one, you see "Name · HP".
- **Freeze-time team panel.** During freeze time you can see each teammate's money, weapons, armor, grenades, kit and who
  has the bomb.
- **Win panel, MVP card and bomb alert** follow CS2's layout, wording and timing.
- **Music kits.**
  - Choose your kit in Settings → Audio, or pick Random.
  - The kit plays from the end of a round until the next freeze time ends, and at the other CS2 moments.
- **Molotov and incendiary** have better flames, a fireball on impact and scorch marks.
- **Maps.**
  - Freeze time has a blue tint that fades to the normal colours when the round goes live.
  - The bluish haze is gone.
  - Maps show more detail on Medium and above, and use a lighter version on Low.
  - CS2 surface detail (bumps and shine) shows on Medium and above.
- **First-person weapons.**
  - Guns, gloves and knives have proper metal and roughness, and the lighting comes from the map you stand in.
  - They use much less graphics memory.
- **Inspect and draw.**
  - Every knife, gun and grenade can play all of CS2's inspect and draw animations, picked at random.
  - Press F again to restart with a new one, or hold F to keep inspecting.
- **Headshot reaction.** Players flinch when hit, and a headshot kill snaps the head back.
- **Start screen and team menu (M)** have a new design.
- **Frame rate** is capped at 120 FPS by default. Settings has 60, 90, 144, 165, 240 and Unlimited, and the console has
  `fps_max`.

## Your own CS2 files: run these once after updating

Valve's maps, sounds, music and animations are never included in the game. They come from your own CS2 install through
the import tools in `tools/`. To use everything new in 1.1.0, run these in Terminal, in this folder. Each command
backs up your current files first.

```bash
A="$HOME/Library/Application Support/Global Defensive/assets"
# Music kits (all of them) and the new Zeus and bullet-crack sounds
node tools/import-cs2-sounds.mjs --only music --kits all --assets "$A"
node tools/import-cs2-sounds.mjs --assets "$A" --only gun.zeus.charging,gun.zeus.hit,gun.zeus.ready,gun.zeus.ready.zap,gun.zeus.notready,gun.zeus.notready.empty,player.death.taser,bullet.nearmiss,bullet.nearmiss.tail
# Map fog, then rebuild the maps (slow; needs Blender)
node tools/import-cs2-look.mjs --assets "$A"
node tools/import-cs2-maplook.mjs dust2 mirage inferno nuke anubis ancient overpass cache
# Every inspect and draw animation, and the Zeus charge meter
IDS="knife knife-t butterfly stiletto m9 karambit bayonet skeleton talon flip nomad pistol usps p250 fiveseven cz75 tec9 deagle p2000 elite revolver zeus mac10 mp9 mp7 smg bizon ump45 p90 shotgun xm1014 mag7 sawedoff galil famas ak m4 m4s sg553 aug ssg08 sniper scar20 g3sg1 lmg negev he flash smoke molotov decoy incendiary c4"
echo $IDS | xargs python3 -I tools/cs2-fp/export_missing.py --assets "$A" --install --replace
echo $IDS | xargs python3 -I tools/cs2-fp/fp_sounds_add.py --assets "$A"
```

Without them the game still works. It uses your current imported files and its own stand-in sounds.

### Other computers: a 1.1.0 update pack

Once the commands above are done, make a pack holding only the files they changed, rather than the whole asset pack
again. Set `--since` to a time just before you started the imports:

```bash
node tools/make-update-pack.mjs --since 2026-11-10T23:00
```

This writes `~/Desktop/Global Defensive 1.1.0 Update.zip`. On a computer that already has your earlier asset pack, go to
**Settings → Models and maps → Import asset pack** and choose it. The pack adds and replaces files; everything else stays as it is.
Players who only join your LAN room don't need it, because your room sends them the files.
