// Where Global Defensive's matches are played. Host (lan/room.mjs, arena-logic, combat-logic, arena-defuse, arena-nades,
// gd-props) and page (arena-scene, arena-ui, arena-practice, gd-radar, lab.js) place every map by these numbers, so they
// stay exactly as Infra Simulator 53 had them: maps are built around (cx, cz), and "z < maxZ" means "in a match" (the
// join pose, z 11 in lan/room.mjs, is outside it until the first spawn).
// Shooting arena: a separate area far south of the hall; only the active arena map is built and walkable there.
export const ARENA={minX:-600,maxX:600,minZ:-1400,maxZ:-240,cx:0,cz:-820};   // Global Defensive: true-scale classic maps up to ~1150 units across (Nuke) fit south of the hall (only maxZ marks 'in the arena')
