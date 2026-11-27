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
- Every knife family, in first person, while inspecting and in other players' hands. The anodized gun finishes (Glock |
  Gamma Doppler, AWP | Man-o'-war and the others) get the same.

### Every finish paints the gun

A new check holds every imported finish (guns and knives) in first person and makes sure it is drawn from its CS2 picture
and changes the gun. 1.9.3's reverted try had about 14 finishes that showed the bare gun. Measured: all 737 imported finishes (502 gun, 235
knife) paint the weapon.

A second check holds the guns WITHOUT a finish in the sun and compares them with 1.9.3: they look the same (the first
try at the daylight drew a default AK-47 silver-white; now only a finish's paint takes it).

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
