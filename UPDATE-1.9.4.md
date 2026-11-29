# Global Defensive 1.9.4

Created by **Darja**.

1.9.4 continues the CS2 parity work after 1.9.3.

## Skins

### Gold and gunsmith finishes in daylight

Before: in first person in the sun, CS2's special finishes looked darker and greyer than in CS2. AWP | Gungnir was a dark
navy (CS2: a bright sky blue with white knotwork), AK-47 | Gold Arabesque's gold was brass and its wood a dark brown (CS2:
lemon gold, peach wood). The same for Golden Coil, Royal Paladin, Imperial Dragon, Desert Hydra and The Emperor.

After: your own gun is lit by the map's daylight, as in CS2:

- Under the open sky the light on your gun's paint is much stronger (×18 on its diffuse light), and its metal reflects the brightness of the map
  around you. Where the sun reaches you, the map's own sun lights the gun, from its own direction and in its own colour.
- Indoors and in shade nothing changes, and a gun with no finish looks as before (only a finish's paint takes this light).
- Your arms and gloves get a gentler share of that light, so black gloves stay dark.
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
daylight. Measured on Mirage's A site with a rifle or a knife in hand, settled: the map draws 0.7–2.0 % darker than
1.9.3 (several runs, Medium and Low; with the daylight switched off it draws exactly as 1.9.3). The rest comes from the
edges of your gun, where a pixel mixes the daylit gun with the map behind it.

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

### Gloves

The CS2 gloves come from the fixed glove baker: Driver Gloves | Brocade Crane has a red hand (it was near black) and
Specialist Gloves | Cloud Chaser (the TORTUE gloves) is royal blue velvet (it was black). The glove import was run again
and found the app's gloves already made by the fixed baker. Checked in game on Mirage (CT and T, rifle and knife inspect): Brocade Crane
red, Cloud Chaser royal blue with its TORTUE strap.
