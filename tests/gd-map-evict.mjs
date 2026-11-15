// b12 heat — one map file in the page at a time (the owner: "after 2 matches my laptop going hot and max fps is 30").
// A map file used once stayed built in ARENA_MAPS for the rest of the session: its columns, grenade mesh, spans and the
// parsed file (heap snapshot after Dust II → Mirage → Dust II: ARENA_MAPS.mirage still held 130 MB; the soak's heap after
// GC 1.31 → 1.84 GB in three matches). Now the page drops every other map file before it loads the next one
// (user-maps.js ensureMapFile → arena-maps.js dropMapFile): ARENA_MAPS[id] goes back to what it was before the file (the
// built-in map's lazy getter, or the file-only stand-in), its box cache entries go, and its next ensureMapFile downloads
// it again. The room's own copies (lan/room.mjs useMapFile) are never dropped.
//   node tests/gd-map-evict.mjs
import { ARENA_MAPS, useMapFile, dropMapFile, unbuildMapFile, mapFileOf, fileMapIds, mapBoxes } from '../dist/arena-maps.js';
let n = 0, bad = 0; const check = (name, ok, detail = '') => { n++; if (!ok) bad++; if (!ok || process.env.V) console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? ' · ' + detail : '')); };
// A minimal CS2 map file (cs2-map.js parseCs2Map): "CS2M", version, header length, header JSON, two 1×1 grids (no stretches).
function tinyCs2(id) {
  const H = JSON.stringify({ id, source: id, grid: { cols: 1, rows: 1, x0: 0, y0: 0, step: 8 }, entities: [], models: [{ mins: [0, 0, 0], maxs: [8, 8, 8] }], sizes: {} });
  const hb = Buffer.from(H), pad = (4 - hb.length % 4) % 4, grid = Buffer.alloc(8), buf = Buffer.alloc(12 + hb.length + pad + 16);
  buf.write('CS2M', 0, 'latin1'); buf.writeUInt32LE(1, 4); buf.writeUInt32LE(hb.length, 8); hb.copy(buf, 12); grid.copy(buf, 12 + hb.length + pad); grid.copy(buf, 12 + hb.length + pad + 8);
  return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
}
const desc = id => Object.getOwnPropertyDescriptor(ARENA_MAPS, id);
const same = (a, b) => !!a && !!b && a.get === b.get && a.value === b.value && a.enumerable === b.enumerable;
// 1. arena-maps.js: useMapFile then dropMapFile puts the map back as it was
{ const before = { dust2: desc('dust2'), overpass: desc('overpass') };
  useMapFile('dust2', tinyCs2('dust2')); useMapFile('overpass', tinyCs2('overpass'));
  check('two map files in: mapFileOf both, ARENA_MAPS replaced', !!mapFileOf('dust2')?.cs2 && !!mapFileOf('overpass')?.cs2 && !same(desc('dust2'), before.dust2) && !same(desc('overpass'), before.overpass), fileMapIds().join(','));
  check('the file map waits to be built (a lazy getter of its own: the tiny test file is never built)', typeof desc('overpass').get === 'function');
  const fake = { id: 'overpass', solids: [[0, 0, 1, 1, 1, 'c']], movers: [] }, bx = mapBoxes(fake, 0, 0);
  check('dropMapFile(overpass): true, its file gone, ARENA_MAPS.overpass back to the file-only stand-in', dropMapFile('overpass') === true && !mapFileOf('overpass') && same(desc('overpass'), before.overpass) && ARENA_MAPS.overpass.stub === true);
  check('its box cache entries gone (a later mapBoxes is built afresh)', mapBoxes(fake, 0, 0) !== bx);
  check('dropMapFile of a map without a file: false, nothing changed', dropMapFile('overpass') === false && same(desc('overpass'), before.overpass));
  check('the other file (dust2) untouched by that drop', !!mapFileOf('dust2'));
  dropMapFile('dust2'); check('dust2 dropped: back to the built-in map (its lazy getter or value as before)', same(desc('dust2'), before.dust2) && !ARENA_MAPS.dust2.stub && !mapFileOf('dust2')); }
// 2. user-maps.js: ensureMapFile drops every other map file before loading the next, and loads a dropped one again
{ const served = []; const files = { dust2: tinyCs2('dust2'), mirage: tinyCs2('mirage') };
  globalThis.fetch = async url => { url = String(url); if (url.startsWith('/api/user-maps')) return { ok: true, json: async () => ({ maps: [{ id: 'dust2', hash: 'h1', name: 'Dust II' }, { id: 'mirage', hash: 'h2', name: 'Mirage' }] }) };
    const m = /^\/user-maps\/(\w+)\.bsp/.exec(url); if (m) { served.push(m[1]); const b = files[m[1]]; return { ok: true, headers: { get: () => String(b.byteLength) }, arrayBuffer: async () => b.slice(0) }; } return { ok: false, status: 404 }; };
  const { ensureMapFile, refreshUserMaps } = await import('../dist/user-maps.js'); await refreshUserMaps();
  await ensureMapFile('dust2'); check('Dust II loaded from the room', mapFileOf('dust2')?.hash === 'h1' && served.join() === 'dust2', served.join());
  const d2 = desc('dust2'); check('a second ensureMapFile(dust2): nothing to do (null), no download', ensureMapFile('dust2') === null && served.length === 1);
  await ensureMapFile('mirage'); check('Mirage loaded: Dust II\'s file dropped first (one map file in the page)', mapFileOf('mirage')?.hash === 'h2' && !mapFileOf('dust2') && fileMapIds().join() === 'mirage', fileMapIds().join());
  check('ARENA_MAPS.dust2 no longer the file\'s map (its columns and parsed file can be collected)', !same(desc('dust2'), d2) && !ARENA_MAPS.dust2.hammer);
  await ensureMapFile('dust2'); check('Dust II played again: downloaded again, Mirage dropped', served.join() === 'dust2,mirage,dust2' && mapFileOf('dust2')?.hash === 'h1' && !mapFileOf('mirage'), served.join());
  check('the fresh Dust II is a new file map (its own lazy getter, not the dropped one)', typeof desc('dust2').get === 'function' && !same(desc('dust2'), d2)); }
// 3. the room keeps every file: lan/room.mjs loads all of them with useMapFile and never calls dropMapFile
{ const { readFileSync } = await import('node:fs'); const room = readFileSync(new URL('../lan/room.mjs', import.meta.url), 'utf8');
  check('lan/room.mjs never drops a map file (the host serves and plays every map)', !/dropMapFile/.test(room) && /useMapFile\(/.test(room)); }
// 4. (review) the room keeps every file parsed but only the map in play BUILT: unbuildMapFile puts a built file map back to
// its lazy build (room heap with the owner's files: Dust II 160 MB, + Mirage 302, + Inferno 345 → with it 160 / 149 / 204 / 160)
{ useMapFile('nuke', tinyCs2('nuke')); const lazy = desc('nuke');
  check('unbuildMapFile of a file map not yet built: false, nothing changed', unbuildMapFile('nuke') === false && same(desc('nuke'), lazy));
  Object.defineProperty(ARENA_MAPS, 'nuke', { value: { id: 'nuke', built: true }, enumerable: true, configurable: true, writable: true });   // (as its getter leaves it once built: a value — the tiny file itself cannot be built)
  const fake = { id: 'nuke', solids: [[0, 0, 1, 1, 1, 'c']], movers: [] }, bx = mapBoxes(fake, 0, 0);
  check('unbuildMapFile of a built file map: true, the same lazy build back, the file kept', unbuildMapFile('nuke') === true && same(desc('nuke'), lazy) && !!mapFileOf('nuke'));
  check('its box cache entries gone', mapBoxes(fake, 0, 0) !== bx);
  check('unbuildMapFile of a map without a file (built-in): false', unbuildMapFile('dust2_not_a_map') === false && (dropMapFile('nuke'), unbuildMapFile('nuke') === false));
  const { readFileSync } = await import('node:fs'); const room = readFileSync(new URL('../lan/room.mjs', import.meta.url), 'utf8');
  check('lan/room.mjs lets the other maps\' builds go when the match changes map', /unbuildMapFile\}=await import/.test(room) && /if\(g\.arena\?\.map!==builtMap\)\{builtMap=g\.arena\?\.map;for\(const id of Object\.keys\(MAPS\)\)if\(id!==builtMap\)unbuildMapFile/.test(room));
  // with the owner's imported maps (GD_MAPS_DIR): real builds, heap after GC flat across a map rotation
  const dir = process.env.GD_MAPS_DIR; if (dir && globalThis.gc) { const path = await import('node:path'), { existsSync } = await import('node:fs'), ids = ['dust2', 'mirage', 'dust2'].filter(id => existsSync(path.join(dir, id + '.bsp')));
    if (ids.length === 3) { for (const id of new Set(ids)) { const b = readFileSync(path.join(dir, id + '.bsp')); useMapFile(id, b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); }
      const heap = () => { globalThis.gc(); globalThis.gc(); return process.memoryUsage().heapUsed / 1e6; }, hs = []; for (const id of ids) { void ARENA_MAPS[id].name; for (const o of Object.keys(ARENA_MAPS)) if (o !== id) unbuildMapFile(o); hs.push(Math.round(heap())); }
      check('real maps (GD_MAPS_DIR): heap after Dust II → Mirage → Dust II back where it started (±10 %)', Math.abs(hs[2] - hs[0]) <= hs[0] * .1, hs.join(' → ') + ' MB'); for (const id of new Set(ids)) dropMapFile(id); } } }
console.log((bad ? 'FAIL' : 'PASS') + ': gd-map-evict · ' + (n - bad) + '/' + n + ' checks (one map file in the page at a time; the room keeps all files, builds only the map in play)');
process.exit(bad ? 1 : 0);
