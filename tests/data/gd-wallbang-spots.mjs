// Wallbang spots of the converted CS2 maps (tools/maps/wallbang-spots.mjs: thin panels in the bullets' layer — Hammer points
// only, no Valve data). want: [min, max] damage through — thin wood (≤ 12 HU) keeps most of a rifle's damage, thicker wood, sheet metal and drywall some;
// a USP through sheet metal is stopped (CS2: 1 pen, metal mod .4). Regenerate after a re-import.
export default {
  dust2: [
    { name: "Long Doors — wood (wood 9.2)", from: [616,824,46], to: [616,728,46], want: {"AK":[20,36],"AWP":[85,115]} },
    { name: "B Doors — wood (wood 8.9)", from: [-1352,2144,48], to: [-1256,2144,48], want: {"AK":[20,36],"AWP":[85,115]} },
    { name: "Catwalk — wood (wood 8.9)", from: [-368,1688,-86], to: [-368,1592,-86], want: {"AK":[20,36],"AWP":[85,115]} },
    { name: "Lower Tunnel — wood (wood 8.9)", from: [-496,1672,-82], to: [-496,1576,-82], want: {"AK":[20,36],"AWP":[85,115]} },
    { name: "Outside Long — wood (wood 9.1)", from: [608,376,46], to: [608,280,46], want: {"AK":[20,36],"AWP":[85,115]} },
    { name: "Mid Doors — wood (wood 8.9)", from: [-384,1704,-86], to: [-384,1608,-86], want: {"AK":[20,36],"AWP":[85,115]} },
    { name: "Outside Tunnel — wood (Wood_Panel 37.8)", from: [-1880,568,78], to: [-1784,568,78], want: {"AK":[3,36],"AWP":[60,115]} },
    { name: "CT Spawn — wood (Wood_Plank 12.6)", from: [104,2344,-82], to: [104,2248,-82], want: {"AK":[3,36],"AWP":[60,115]} },
  ],
  mirage: [
    { name: "Shop — drywall (plaster 16.0)", from: [-2280,-216,-130], to: [-2280,-312,-130], want: {"AK":[3,36],"AWP":[60,115]} },
    { name: "Apartments — drywall (plaster 16.0)", from: [-1240,808,-34], to: [-1144,808,-34], want: {"AK":[3,36],"AWP":[60,115]} },
    { name: "A Site — wood (Wood_Plank 1.7)", from: [-696,-2040,-116], to: [-696,-2136,-116], want: {"AK":[20,36],"AWP":[85,115]} },
  ],
  inferno: [
    { name: "Lower Mid — wood (wood 26.0)", from: [-952,-248,48], to: [-856,-248,48], want: {"AK":[3,36],"AWP":[60,115]} },
    { name: "Apartments — drywall (plaster 6.4)", from: [920,-88,296], to: [1016,-88,296], want: {"AK":[3,36],"AWP":[60,115]} },
    { name: "CT Spawn — drywall (plaster 16.1)", from: [1672,2248,222], to: [1768,2248,222], want: {"AK":[3,36],"AWP":[60,115]} },
    { name: "Banana — wood (Wood_Plank 0.9)", from: [464,2088,182], to: [464,1992,182], want: {"AK":[20,36],"AWP":[85,115]} },
  ],
  nuke: [
    { name: "Lobby — sheet (metal 6.0)", from: [88,-1032,-374], to: [184,-1032,-374], want: {"AK":[3,30],"AWP":[60,115]} },
    { name: "Garage — sheet (metal 8.0)", from: [1696,-1560,-350], to: [1696,-1656,-350], want: {"AK":[3,30],"AWP":[60,115]} },
    { name: "Tunnels — sheet (metal 7.9)", from: [1272,-1768,-374], to: [1368,-1768,-374], want: {"AK":[3,30],"AWP":[60,115]} },
    { name: "Trophy — sheet (metal 3.3)", from: [24,-232,-374], to: [120,-232,-374], want: {"AK":[3,30],"AWP":[60,115]} },
  ],
  overpass: [
    { name: "Connector — sheet (metalpanel 4.0)", from: [-1720,-904,146], to: [-1624,-904,146], want: {"AK":[3,30],"AWP":[60,115]} },
    { name: "Back of A — sheet (metal 7.0)", from: [-2168,1016,530], to: [-2072,1016,530], want: {"AK":[3,30],"AWP":[60,115]} },
    { name: "Side Alley — wood (crate 1.0)", from: [-264,-1880,194], to: [-168,-1880,194], want: {"AK":[20,36],"AWP":[85,115]} },
    { name: "Upper Park — sheet (metal 3.7)", from: [-3736,-1144,552], to: [-3736,-1240,552], want: {"AK":[3,30],"AWP":[60,115]} },
    { name: "A Site — sheet (metal 6.2)", from: [-2552,776,528], to: [-2456,776,528], want: {"AK":[3,30],"AWP":[60,115]} },
    { name: "Playground — wood (wood 4.2)", from: [-3640,-2200,524], to: [-3640,-2296,524], want: {"AK":[20,36],"AWP":[85,115]} },
    { name: "Connector — wood (Wood_Plank 4.0)", from: [-1720,-920,146], to: [-1624,-920,146], want: {"AK":[20,36],"AWP":[85,115]} },
  ],
  ancient: [
    { name: "Water — wood (wood 10.5)", from: [600,-2120,-114], to: [696,-2120,-114], want: {"AK":[20,36],"AWP":[85,115]} },
    { name: "A Site — wood (Wood_Plank 35.9)", from: [-1728,968,98], to: [-1728,872,98], want: {"AK":[3,36],"AWP":[60,115]} },
  ],
  anubis: [
    { name: "Mid Doors — wood (wood 9.0)", from: [256,696,12], to: [256,600,12], want: {"AK":[20,36],"AWP":[85,115]} },
    { name: "Tunnel — wood (wood 21.4)", from: [448,2680,66], to: [448,2584,66], want: {"AK":[3,36],"AWP":[60,115]} },
    { name: "Walkway — wood (Wood_Panel 11.6)", from: [936,1560,-32], to: [936,1464,-32], want: {"AK":[20,36],"AWP":[85,115]} },
  ],
  cache: [
    { name: "Garage — sheet (metal 2.0)", from: [1696,424,1682], to: [1792,424,1682], want: {"AK":[3,30],"AWP":[60,115]} },
    { name: "Middle — wood (wood 24.0)", from: [-376,80,1710], to: [-280,80,1710], want: {"AK":[3,36],"AWP":[60,115]} },
    { name: "Dumpster — sheet (metal 4.0)", from: [760,-112,1658], to: [856,-112,1658], want: {"AK":[3,30],"AWP":[60,115]} },
  ],
};
