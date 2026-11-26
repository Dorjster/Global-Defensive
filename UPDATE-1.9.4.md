# Global Defensive 1.9.4

Created by **Darja**.

1.9.4 continues the CS2 parity work after 1.9.3.

## Skins

### Gold and gunsmith finishes in daylight

Before: in first person in the sun, CS2's special finishes looked darker and greyer than in CS2. AWP | Gungnir was a dark
navy (CS2: a bright sky blue with white knotwork), AK-47 | Gold Arabesque's gold was brass and its wood a dark brown (CS2:
lemon gold, peach wood). The same for Golden Coil, Royal Paladin, Imperial Dragon, Desert Hydra and The Emperor.

After: your own gun is lit by the map's daylight, as in CS2:

- Under the open sky your gun's light is about five times stronger, and its metal reflects the brightness of the map
  around you. Where the sun reaches you, the map's own sun lights the gun, from its own direction and in its own colour.
- Indoors and in shade nothing changes, and a gun with no finish looks as before (only a finish's paint takes this light).
- Your arms and gloves get a gentler share of that light, so black gloves stay dark.
- In that light the gun's colours are a little richer (×1.2), because the map's tone curve greys bright colours.
- Measured on Mirage's A site against the owner's CS2 screenshots (Medium and Low the same): Gungnir's blue H 207 S .50
  V .71 (CS2: H 207 S .59 V .69), its knotwork white (V .92); Gold Arabesque's receiver H 48 S .42 V .80 (CS2: H 54 S .35
  V .79), its wood H 35 S .40 V .67 (CS2: H 24 S .36 V .75). Before: Gungnir's blue V .37, the gold V .43, the wood V .49.

### The map stays as bright as before

1.9.3's first try at this (reverted) made the whole map about 14 % darker: the map's automatic exposure measured the
brighter gun and turned everything down. Now the exposure measures your gun and arms as they would look without the new
daylight. Measured on Mirage's A site, the map draws within 2 % of 1.9.3 with a rifle or a knife in hand (Medium 1.2 %
less, Low 2.0 % less).

### Doppler, Gamma Doppler and the other anodized finishes

Before: Doppler, Gamma Doppler, Ruby, Sapphire, Black Pearl and Emerald knives looked like flat pastel paint: Phase 2 a
smooth pink, Gamma Doppler a flat cyan, no smoke pattern.

After: they look like CS2's coloured chrome:

- Sharper reflections, highlights that burn to white and deep colour where the blade reflects something dark.
- In your hand they reflect a chrome studio (bright strip lights, a dark floor), as in CS2's pictures of them.
- The smoke strands of the Doppler pattern are glossier than the rest, so they catch the light.
- CS2's pearlescence is on: the colour shifts a little as the blade turns (most on Black Pearl).
- Against CS2's icons the knife colours match within 20° of hue on the karambit (Phase 2 pink, Ruby red,
  Sapphire blue, Black Pearl blue, Gamma Doppler cyan, Emerald green; the check allows 35°).
- Every knife family, in first person, while inspecting and in other players' hands. The anodized gun finishes (Glock |
  Gamma Doppler, AWP | Man-o'-war and the others) get the same.

### Every finish paints the gun

A new check holds every imported finish (guns and knives) in first person and makes sure it is drawn from its CS2 picture
and changes the gun. 1.9.3's reverted try had about 14 finishes that showed the bare gun. Measured: all 737 imported finishes (502 gun, 235
knife) paint the weapon.

A second check holds the guns WITHOUT a finish in the sun and compares them with 1.9.3: they look the same (the first
try at the daylight drew a default AK-47 silver-white; now only a finish's paint takes it).

### Gloves

The CS2 gloves come from the fixed glove baker: Driver Gloves | Brocade Crane has a red hand (it was near black) and
Specialist Gloves | Cloud Chaser (the TORTUE gloves) is royal blue velvet (it was black). The glove import was run again
and found the app's gloves already made by the fixed baker. Checked in game on Mirage (CT and T, rifle and knife inspect): Brocade Crane
red, Cloud Chaser royal blue with its TORTUE strap.
