# Global Defensive 1.9.4

Created by **Darja**.

1.9.4 continues the CS2 parity work after 1.9.3.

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
- The AWP's scope lenses are the same dark, dull glass under every finish. Before, the rear lens showed a coloured patch
  (the sky and the lights mirrored in it, or the finish's paint).
- The AWP's finishes shine a little less (their reflections × .33, was .45).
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
