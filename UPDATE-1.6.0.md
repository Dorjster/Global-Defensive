# Global Defensive 1.6.0

Created by **Darja**.

1.6.0 rebuilds every map without see-through gaps, and adds CS2's radio and voice lines, the CS2 buy menu and loadout,
CS2's flashbang afterimage and the new C4 explosion wave. Everyone in a LAN room should update to 1.6.0 together.

## Maps

- All 8 maps are rebuilt with a new simplifier that never moves or joins a corner. The see-through slivers along arches,
  curbs, stairs and door frames are gone. So are the torn strips at wall bases and the blotchy, banded light on Low,
  for example on Inferno's B site.
- Low now keeps every box, crate, pallet, shell rack, fence and wire as on High. Mirage's boxes and B-site racks and
  Dust II's crates and window bars are whole again.
- CS2's second texture layer now uses CS2's own placement and scale: Ancient's moss, Inferno's plaster and Cache's
  paving. Plain floors no longer show stray gravel, dirt or moss.
- Nuke, Anubis, Ancient, Overpass, Cache and Inferno look as clean as Dust II and Mirage, on every preset. Dust II's and
  Mirage's full looks are unchanged.

## Radio and voices

- CS2's own radio: the radio menu (Z) and the chat wheel (hold X), spoken in each side's agent voice.
- Radio lines show where the speaker is, as in CS2: `name﹫place: text`. Only your team and spectators hear your radio.
- Throwing a grenade calls it out as in CS2: "Fire in the hole!", "Flashbang out!", "Smoke out!", "Molotov!" and so on.
- Bots talk like CS2 bots: enemy down, enemies left, enemy spotted, planting, defusing, help and more.
- The radio icon shows over whoever is talking.

## Buy menu and loadout

- **Loadout** (main menu, key 5, and the Esc menu in a match): CS2's loadout screen. For each side, drag a gun onto a
  slot, or click a slot and then a gun: CZ75-Auto or Tec-9 / Five-SeveN, M4A4 or M4A1-S, MP7 or MP5-SD, Desert Eagle or
  R8, USP-S or P2000. Changes save at once. The buy menu shows exactly that loadout, and the host sells only those guns.
- The buy menu matches CS2 more closely: CS2's icons and item descriptions, names and prices in your HUD colour (team
  colour by default), the refund arrow inside the tile, the armour number on the vest, a fixed-size hover box and the
  bottom buttons centred. Your money and weapon list stay visible over it.

## Flashbang

- A flashbang burns the moment of the pop into your screen. As the white fades, a ghost of what you were looking at
  stays over your view, as in CS2.
- It works the same on every preset, Low included, at almost no cost, and your HUD stays visible.
- Kills made while flashed show the blind mark in the kill feed again.

## C4 explosion

- CS2's new C4 explosion wave: a refraction ring bends the view as it sweeps out from the bomb, about 0.5 s to reach a
  player 1300 units away.
- The blast hurts everyone in range when the wave reaches them, with each map's own CS2 bomb radius. Armour absorbs part
  of it, walls don't block it, and your HP bar and the damage arrow show the hit. A death by the bomb shows the red
  screen and "You were killed by the C4 explosion".

## Dropped items

- Shooting a dropped gun or grenade knocks it, and a grenade or C4 blast throws it. The push is the same for everyone
  over LAN.
- Shooting a grenade lying on the ground sets it off. CS2 doesn't do this; it's our own addition.

## Your CS2 files

Valve's maps, sounds and pictures are never part of the download.

- **Easiest:** on a computer that already has the 1.5.0 assets, go to **Settings → Models and maps → Import asset pack**
  and choose `Global Defensive 1.6.0 Update.zip` (made with the command at the end). For a new computer, compress the
  `Global Defensive Assets 1.6.0` folder on the Desktop and import that zip instead. Only the LAN host needs it.
- **From your own CS2 install:** run these in Terminal, in this folder. Each one backs up the current files first. The
  map rebuild takes a few hours and needs Blender.

```bash
APP="$HOME/Library/Application Support/Global Defensive"
# Map visuals with the new gap-free simplifier
node tools/import-cs2-maplook.mjs dust2 mirage inferno nuke anubis ancient overpass cache
# Radio, grenade-throw and bot voice lines
node tools/import-cs2-sounds.mjs --only vo --assets "$APP/assets"
# CS2's buy-menu and loadout icons, the refund arrow and CS2's item descriptions
node tools/import-cs2-buymenu.mjs
# The C4 explosion wave
node tools/import-cs2-c4fx.mjs
# An update pack for your other computers: only the files changed since 1.5.0
node tools/make-update-pack.mjs --since 2026-11-12T00:00 --label 1.6.0
```

CS2's own font (Stratum2) is a separate file that is not in the game's VPK. To get it, run this once (it asks for your
Steam login), then run `node tools/import-cs2-buymenu.mjs` again. Until then the menus use the game's own font.

```bash
echo 'game/csgo/panorama/fonts/stratum2.uifont' > ~/CS2-extract/files_fonts.txt
cd ~/CS2-extract && ./tools/depotdownloader/DepotDownloader -app 730 -os windows -depot 2347770 -filelist files_fonts.txt -dir game -username <your Steam login> -remember-password
```

Without them, the game still works with your current files.

## Known limits

- Inferno's and Ancient's Low maps keep more detail than Low's usual budget (Inferno about 2.6 million triangles), because
  cutting further would open gaps again. If Inferno feels slow on Low, use Very Low.
- Cache's roads use CS2's paving at its real size, but CS2's extra gravel layer and asphalt tint aren't drawn yet.
