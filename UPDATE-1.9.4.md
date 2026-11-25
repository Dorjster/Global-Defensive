# Global Defensive 1.9.4

Created by **Darja**.

1.9.4 continues the CS2 parity work after 1.9.3.

## Doors and passages

### Dust II's long doors and mid doors

**Before:** on Dust II you could not walk through long doors, and mid doors stopped you too. In CS2 both are double doors
that stand open at an angle, and you walk between the two leaves. In GD the body stopped at the leaves, and bots on the
Terrorists' A route got stuck there.

**Why:** in CS2 each leaf is a wooden slab inside an invisible player clip about 9 units thick, standing at roughly 30–40°.
When CS2 maps are imported, any slanted wall thinner than 10 units was filled out to whole 16-unit columns. That rule is
meant for one-sided walls, such as the building shells around Mirage's Side Alley, which would otherwise be walk-through.
The door leaves were caught by it too: each leaf stood 8–28 units wider than it really is. At long doors, CS2's player has
a gap about 43 units wide between the leaves; GD left 4 to 12.

**After:** slanted slabs between 6 and 10 units thick now keep only their real collision. One-sided walls and anything
thinner than 6 units are still filled out, so nothing new becomes walk-through. You walk between the leaves of long doors
and mid doors both ways, as in CS2, and the bots' A route through long doors works. The leaves still stop you if you walk
into them. B doors were already passable and still are.

Your map files don't need to be imported again. The correction is a small table, made from CS2's own collision on this
computer (`tools/maps/slant-fix.mjs`), and it is applied when a map loads. It is used only for the exact map file it was
made from.

### Every other map

The same fix applies to every slanted slab of that thickness on all eight CS2 maps: Dust II, Mirage, Inferno, Nuke,
Overpass, Ancient, Anubis and Cache. Places that were narrower than in CS2 now have the right width. Examples: a spot on
Overpass's walkway, small corners on Nuke's outside roofs and in Ramp, Cache's Sun Room, and Anubis' palace interior.
How this was checked against CS2's own collision:

- Every spot that became standable is outside CS2's collision (Dust II, Nuke and Overpass checked spot by spot).
- Walking straight across each slab that got thinner never gets through where CS2's own triangles block it. On all eight
  maps, 0 of the walks got through.
- No new area became reachable: at most 3 new floor cells per map, all next to floors you could already reach.

Doors that open and shut with E (Nuke's, Cache's, Overpass's, Inferno's), Cache's vent and its Long A doorway, Mirage's
vents, Nuke's vent and windows, ladders and glass floors are unchanged, and their tests still pass. Bullets, wallbangs,
grenades, smoke and sound already used their own collision layers, which never had this problem, so they are unchanged.
GD's own built-in maps don't come from CS2 imports, so they are not affected.

| Map | Passage | CS2 | GD before | GD after |
| --- | --- | --- | --- | --- |
| Dust II | Long doors (between the leaves) | walk through | blocked (stopped at 624, 288) | walk through, both ways |
| Dust II | Mid doors (between the leaves) | walk through | blocked (stopped at −413, 1552) | walk through, both ways |
| Dust II | B doors | walk through | walk through | walk through |
| Dust II | Bots' T route to A via long doors | walk through | stuck at the leaves | walk through |
| Nuke | B double doors, Decon, Hut, A vent, Observation windows, rafters | as tested | pass | pass |
| Cache | Door, vent (both covers), Long A doorways | as tested | pass | pass |
| Mirage | Both vent covers | crawl through | pass | pass |
| Overpass, Inferno | Their doors | walk through | pass | pass |
