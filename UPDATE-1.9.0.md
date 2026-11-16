# Global Defensive 1.9.0

Created by **Darja**.

1.9.0 makes long smoke lineups land like CS2's, lets smoke pour off ledges like a CS2 waterfall smoke, and brings CS2's
molotov fire, water, wall sliding, dropped-gun physics, bomb pickup, plant crouch and defuse rules. The HUD and radar get
CS2's clean look, and knife marks become real cuts. Everyone in a LAN room should update to 1.9.0 together.

## Smokes and grenades

- Long smoke lineups land like in CS2. Grenades now bounce off the floor the way CS2's do: a fast, steep bounce comes up
  lower. Mirage window from T spawn, Dust II xbox from T spawn, most B doors smokes and almost all Anubis window smokes
  now land where they do in CS2.
- Grenades fly through railings and the other things CS2 lets them pass, so more lineups on Inferno, Nuke, Overpass,
  Ancient and Anubis land right.
- A thrown grenade leaves your hand at CS2's moment, 109 ms after you let go, also when you let go just before a jump.
- Smoke pours like CS2's: a smoke on a ledge, crate, window, roof or stairs top spills over the edge and flows down to the
  floor, where it pools thick, even down tall drops like Nuke's heaven. It blocks sight on the floor below, not only up
  at the ledge. A smoke in a doorway pushes through, and walls still stop it.
- Throwing a grenade no longer sounds like switching guns. Each grenade plays CS2's own throw and bounce sounds, and you
  hear other players' throws from where they stand.

## Molotov and incendiary

- Fires look like your CS2 recording: a flat, bright carpet of flame along the floor, with a magenta edge (cyan for the
  incendiary) where the fire stops.
- A burnt-out fire leaves a dark scorch mark. A molotov thrown into smoke still goes out, as in CS2.

## Bomb

- Planting makes you crouch, as in CS2. Other players see your agent crouch to plant.
- While defusing you can't shoot, switch weapons or throw grenades, as in CS2. When you stop defusing, your weapon is ready
  after 150 ms.
- A dropped bomb can always be picked up: walk near it, even by a wall or in a doorway. If it falls where nobody can
  reach it, it goes back to where a Terrorist last carried it.
- If the bomb carrier leaves, or the host kicks a bot that has it, the bomb is dropped instead of disappearing. T bots go
  and pick up a dropped bomb.

## Movement and dropped guns

- Running into a wall at an angle slides you along it, as in CS2, on slanted walls too. You still stop when you run
  straight into a wall or into a corner.
- Dropped guns, grenades, the bomb and the defuse kit fly and land as real objects, sized like CS2's models. They bounce
  off walls, tumble down stairs and rest however they land. Every LAN player sees the same flight and resting spot.

## Water

- Water looks and sounds like CS2's, and costs almost nothing. Anubis's canals are clear blue with ripples and sun glints,
  Ancient's pool is murky green and no longer shows the sky through holes, and Inferno's fountain has water too.
- You hear CS2's water steps, wading and splashes, and see small splash rings (on Low, rings only). Dropped guns and
  grenades splash and sink slowly. Shots into water splash.
- Deep water slows you down and lets you swim, and landing in water costs no fall damage.

## HUD and radar

- HUD text has CS2's clean look: no thick outlines, CS2's soft shadows, the HUD font everywhere and CS2's dark gradient
  along the bottom.
- The radar is smooth: icons move every frame, also on Low, and follow the players' bodies instead of jumping.
- The radar uses CS2's own icons (once imported): team mates with their colours and facing arrows, red enemy diamonds, a red
  "?" where an enemy was last seen, the bomb carrier, death marks, the defuser and bomb-site letters. Its noise ring works
  like CS2's.

## Knife

- Knife slash marks are CS2's knife cut, with depth and the map's light and shadow, instead of a flat grey sticker. They
  stop at wall edges, and grates and fences get none.

## LAN and teams

- A side you pick mid-round as a spectator now carries over if the host restarts the match or changes the map. A side
  change waiting for a player who left is cancelled after 10 seconds.
- Fixed the two out-of-date LAN tests: they now join through the team menu, like a player does.

## Performance

- Low and Medium hold 60 fps on all eight CS2 maps on a MacBook Air, with three smokes and two fires burning in a
  10-player fight.
- Water splashes are prepared while the map loads, so they never cause a hitch in a fight.

## Your CS2 files

Valve's maps, sounds and pictures are never part of the download. 1.9.0 re-imports six maps' grenade collision (Inferno,
Nuke, Overpass, Ancient, Anubis and Cache: grenades now pass railings like in CS2) and adds CS2's water and grenade
sounds, the radar icons and the knife cut's depth maps. Dust II and Mirage are the same as in 1.8.0.

- **Easiest:** on a computer that already has the 1.8.0 assets, go to **Settings → Game → Models and maps → Import asset
  pack** and choose `Global Defensive 1.9.0 Update.zip` (made with the last command below). Only the LAN host needs the
  maps and sounds, but each player needs the radar icons and knife cuts to see them.
- **From your own CS2 install:** run these in Terminal, in this folder. Each one backs up what it replaces first. They need
  CS2 in `~/CS2-extract`, the map exports in `~/CS2-extract/export/<map>` and, for the grenade collision, Blender.

```bash
APP="$HOME/Library/Application Support/Global Defensive"
# Grenade collision without CS2's railings and other grenade-passable things (six maps)
for m in inferno nuke overpass ancient anubis cache; do
  blender -b --factory-startup -P ~/CS2-extract/build/nade_mesh.py -- \
    ~/CS2-extract/export/$m/world_physics_physics.glb ~/CS2-extract/export/$m/nade_mesh.bin
  NADE_MESH_ONLY=1 node tools/maps/import-cs2-map.mjs $m ~/CS2-extract/export/$m "$APP/maps"
done
# Grenade throw and bounce sounds
node tools/import-cs2-sounds.mjs --assets "$APP/assets" \
  --only nade.gear.prethrow,nade.gear.throwunder,nade.gear.throw,nade.gear.draw,nade.gear.pullpin,nade.smoke.bounce.can,nade.incendiary.bounce.m
# Water steps, wading, splashes and entering or leaving water
node tools/import-cs2-sounds.mjs --assets "$APP/assets" \
  --only step.water,step.wade,land.water,land.wade,water.enter,water.exit,impact.water,water.splash,nade.he.water,nade.water
# CS2's radar icons (and the rest of the HUD pictures)
node tools/import-cs2-hud.mjs --out "$APP/assets/icons/hud"
# Knife cuts: CS2's depth (normal) maps for the slash marks
node tools/import-cs2-knifefx.mjs --force
# An update pack for your other computers: only the files changed since 1.8.0
node tools/make-update-pack.mjs --since 2026-11-15T09:10 --label 1.9.0
```

Without them, the game still works with your current files: grenades meet railings as in 1.8.0, water is silent, the
radar draws its own shapes of CS2's icons, and knife cuts get a relief made from the mark itself.

## Known limits

- Six long smoke lineups still miss by more than 16 HU: the Dust II B doors smokes from top mid (23.5 HU), from upper
  tunnels standing (24.7), from outside tunnels (47.1) and the B doors "waterfall" (46.3), the Inferno top-mid jump smoke
  (68.2) and Anubis window "fast 6" (69.6). Over all 297 public smokes we test, 46 miss by more than 32 HU.
- A smoke poured into Overpass's canal from B heaven falls as a thin column instead of a pool.
- On Inferno, a bomb thrown up at one spot can come to rest just inside the floor where no one can reach it. The game then
  puts it back where the Terrorist last stood, so play goes on, but it looks odd for a moment.
- On a busy LAN (several players on one computer, after two map changes), a player who rejoins can come back as "name 2",
  and positions can stop reaching the host for a few seconds.
- Wall sliding is still a little off on walls turned 10 to 15° from the map's grid.
- Molotovs have no heat shimmer, and water has no reflections, refraction or caustics. A dropped gun on a pool bed still
  plays its normal landing sound.
- Planting bots keep a standing hit box on the host while their agent crouches.
- The HUD uses Barlow instead of CS2's Stratum2 (Stratum2 is encrypted in CS2's files). The radar ring's timing is our
  own estimate.
- The 60 fps numbers come from one MacBook Air with nothing else running; on a heat-soaked laptop Medium can dip to 56 fps
  for a while as the resolution steps down.
- The packaged 1.9.0 desktop app was not smoke-tested before release; the same code was tested inside the 1.8.0 app.
