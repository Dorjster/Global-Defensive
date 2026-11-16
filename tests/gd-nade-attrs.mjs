// b13 PHYSICS (lineups) — CS2's collision attributes for thrown grenades.
// CS2's scripts/collision_properties.txt (FILES, pak01): "csgo_railing" / "csgo_railing_no_players" ("Solid but exclude
// bullets & grenades"), "default_grenade_throw_exclude" ("Default collision but passes thrown grenades") and
// "default_player_movement_and_thrown_grenade_exclude" carry interact_exclude "csgo_thrown_grenade": a thrown grenade
// flies through them. The importer (~/CS2-extract/build/nade_mesh.py, tools/maps/import-cs2-map.mjs) now leaves them out
// of the grenade mesh; an opaque one is kept as sight byte 2 — it still stops a flash's light (sightOnly traces) but is
// no surface to a grenade (contact, plain first / blocked: dist/nade-mesh.js). Before b13 the grenades bounced off
// Inferno's 714 k grenade-exclude detail triangles and every railing of Inferno, Nuke, Overpass, Ancient and Anubis.
//   node tests/gd-nade-attrs.mjs
import { readFileSync, existsSync } from 'node:fs';
import { buildNadeMesh } from '../tools/maps/nade-mesh.mjs';
import { createNadeMesh } from '../dist/nade-mesh.js';
import { parseCs2Map } from '../dist/cs2-map.js';
import { mapsDir } from './lib/maps-dir.mjs';
let pass = 0, fail = 0; const ok = (name, c, info = '') => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + name + (info ? ' · ' + info : '')); };
// A mesh as the map file stores it (buildNadeMesh → the bytes cs2-map.js reads).
function meshOf(soup, sight) { const { info, buf } = buildNadeMesh(Float32Array.from(soup), Uint8Array.from(sight)), ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), p4 = n => n + (4 - n % 4) % 4; let o = 0;
  const tri = new Uint16Array(ab, o, info.tris * 9); o += p4(info.tris * 18); const box = new Uint16Array(ab, o, info.nodes * 6); o += p4(info.nodes * 12); const links = new Uint32Array(ab, o, info.nodes * 2); o += info.nodes * 8; const sg = new Uint8Array(ab, o, info.tris);
  return createNadeMesh({ o: info.o, s: info.s, tri, box, links, sight: sg }); }
// Two walls across x: at x = 0 an opaque grenade-exclude one (sight 2), at x = 100 an ordinary one (sight 1); a floor (sight 1).
const wall = x => [x, -50, -50, x, 50, -50, x, 50, 50, x, -50, -50, x, 50, 50, x, -50, 50];
const floor = [-200, -200, -60, 200, -200, -60, 200, 200, -60, -200, -200, -60, 200, 200, -60, -200, 200, -60];
const M = meshOf([...wall(0), ...wall(100), ...floor], [2, 2, 1, 1, 1, 1]), out = new Float64Array(4);
ok('a grenade-exclude wall is no surface to a grenade (contact)', !M.contact(1, 0, 0, 2.27, out));
ok('…and its box hull meets none either', !M.contact(1, 0, 0, -2, out));
ok('an ordinary wall still is', M.contact(101, 0, 0, 2.27, out) && out[0] > .99, `way out ${[...out].map(v => v.toFixed(2))}`);
ok('a grenade\'s sweep passes the grenade-exclude wall and stops at the ordinary one (first)', Math.abs(M.first(-50, 0, 0, 150, 0, 0) * 200 - 150) < .5, `${(M.first(-50, 0, 0, 150, 0, 0) * 200).toFixed(2)} of 200`);
ok('a flash\'s light still stops at the grenade-exclude wall (sightOnly)', Math.abs(M.first(-50, 0, 0, 150, 0, 0, true) * 200 - 50) < .5 && M.blocked(-50, 0, 0, 50, 0, 0, true) && !M.blocked(-50, 0, 0, 50, 0, 0), `${(M.first(-50, 0, 0, 150, 0, 0, true) * 200).toFixed(2)} of 200`);
ok('the floor under both is solid', M.contact(50, 0, -58.5, 2.27, out) && out[2] > .99);
// The imported CS2 maps (the desktop app's maps folder): re-imported with the attributes — a map with grenade-exclude
// opaque surfaces carries them as sight 2; the grenade mesh has no triangle of a railing any more.
const MAPS = mapsDir(); let maps = 0;
if (MAPS) for (const [map, want] of [['inferno', 1], ['ancient', 1], ['anubis', 1], ['mirage', 0], ['dust2', 0]]) { const f = MAPS + '/' + map + '.bsp'; if (!existsSync(f)) continue; const b = readFileSync(f); if (b.subarray(0, 4).toString() !== 'CS2M') continue;
  const N = parseCs2Map(b).nadeMesh; if (!N?.sight) continue; maps++; let two = 0; for (let t = 0; t < N.sight.length; t++) if (N.sight[t] === 2) two++;
  ok(`${map}: CS2's grenade-exclude opaque surfaces kept for sight only (sight 2)`, want ? two > 1000 : two === 0, `${two} of ${N.sight.length} triangles`); }
if (!maps) console.log('skip the imported maps: no converted CS2 maps on this computer');
console.log(`${fail ? 'FAIL' : 'PASS'}: grenade collision attributes · ${pass}/${pass + fail}`);
if (fail) process.exit(1);
