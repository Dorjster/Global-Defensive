// CS2's trigger_bomb_reset volumes (b13 BOMB): a C4 that comes to rest in one is put back where a Terrorist last held it
// on the ground (CS:GO's CC4::ResetToLastValidPlayerHeldPosition; GD: gd-bomb-pickup.js). Only de_cache has any among
// GD's eight maps (de_dust2, de_mirage, de_inferno, de_nuke, de_anubis, de_ancient and de_overpass have none). Measured
// from the user's own CS2 export (entities' origin and angles, the brush model's local bounds turned by its yaw); each
// is a world box in Hammer units: [minX, minY, minZ, maxX, maxY, maxZ]. Both lie on high ledges (Hammer z ≈ 1864–1876, no
// navigation area: no player stands there) where a tossed bomb can land.
export default {
  cache: [
    [276.16, 1949.07, 1874.03, 484.16, 2051.94, 1895.66],   // yaw 270
    [278.53, 1855.0, 1854.03, 387.0, 1946.87, 1883.78],    // yaw 180
  ],
};
