// b15 stage 1 gap (ITEM 7): CS2's 16 HU hull everywhere, or only in the hull zones? (bsp-map.js HULL_SCOPE, hullZonesOf;
// arena-maps.js hullOf; arena-move.js blocked). The game keeps the zones (vents, doorways, narrow ways); this test
// measures what the hull would cost everywhere, so the reason in GAME-RULES 3.5 / 11 stays checkable.
//   · HULL_SCOPE.mode is '' (the zones) unless a measurement sets it.
//   · On the imported CS2 maps (skipped loudly without them): built with the zones and with the hull everywhere
//     ('wide': every floor with a crouched body's room except gaps under 56 HU), each map's zone share, sampled lines,
//     build time and moveStep cost per tick (400 random spots × 128 ticks, the hull on vs the columns only).
//     Checks: the zones cover under 10 % of the floors, 'wide' over 90 %; the hull costs under 5 µs a tick per player
//     in both (at 128 Hz: under 0.64 ms a second for each player moved — the client's own body, client-side).
//   node tests/gd-hull-scope.mjs [--all] [map ids…]          (Nuke alone by default; --all: the eight maps)
//   node tests/gd-hull-scope.mjs --run <mode> <test.mjs> [args…]   run another test with HULL_SCOPE.mode set
//     (zones | wide | every), e.g. --run wide tests/gd-map-entries.mjs — how the behaviour reasons were found.
import { fileURLToPath } from 'node:url';
const REPO = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');
const B = await import(REPO + '/dist/bsp-map.js');
const argv = process.argv.slice(2);
if (argv[0] === '--run') { const mode = argv[1] === 'zones' ? '' : argv[1], t = argv[2]; B.HULL_SCOPE.mode = mode; process.argv.splice(2, 3); await import(REPO + '/' + t.replace(/^\.\//, '')); }
else {
  const AM = await import(REPO + '/dist/arena-maps.js'), MV = await import(REPO + '/dist/arena-move.js'); const { mapFile, skipLoud } = await import(REPO + '/tests/lib/maps-dir.mjs');
  let pass = 0, fail = 0; const check = (name, ok, info = '') => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + name + (info !== '' ? ' · ' + info : '')); };
  check('the game builds its maps with the hull zones only (HULL_SCOPE.mode \'\')', B.HULL_SCOPE.mode === '');
  const all = argv.includes('--all'), named = argv.filter(a => !a.startsWith('--')), ids = named.length ? named : all ? ['nuke', 'ancient', 'anubis', 'cache', 'dust2', 'inferno', 'mirage', 'overpass'] : ['nuke'];
  const measure = (id, buf, mode) => { B.HULL_SCOPE.mode = mode; const t0 = performance.now(); AM.useMapFile(id, buf); const M = AM.ARENA_MAPS[id], boxes = AM.mapBoxes(M, 0, 0), build = performance.now() - t0; B.HULL_SCOPE.mode = '';
    const Z = M.hullZones, [W, D] = M.size, G = M.columns.G, cw = M.columns.cell, Hm = M.hammer; for (const b of boxes.movers || []) b.off = b.mat === 'door' ? true : b.role !== 'shut'; for (const q of boxes.bodyMovers || []) q.off = true;
    const world = { boxes, bounds: { minX: -W / 2, maxX: W / 2, minZ: -D / 2, maxZ: D / 2 }, ladders: [], others: [] };
    let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff; const spots = []; let inZone = 0;
    for (let i = 0; i < G.n.length; i++) for (let k = 0; k < G.n[i]; k++) { const v = i * 3 + k; if (G.ceil[v] - G.z[v] < 72) continue; const x = -W / 2 + (i % G.cols + .5) * cw, z = -D / 2 + (((i / G.cols) | 0) + .5) * cw, y = (G.z[v] - Hm.zLow) * Hm.U; spots.push([x, z, y]); if (boxes.hull && boxes.hull.ground(x, z, y + .01) > -Infinity) inZone++; }
    const pts = Array.from({ length: 400 }, () => spots[Math.floor(rnd() * spots.length)]), H = boxes.hull, us = {};
    for (const on of [false, true, false, true]) { boxes.hull = on ? H : undefined; seed = 99; let t = 0, n = 0;
      for (const [x, z, y] of pts) { const s = MV.createMoveState(y); s.x = x; s.z = z; const a = rnd() * 6.283, wish = [Math.cos(a), Math.sin(a)], t1 = performance.now(); for (let k = 0; k < 128; k++) MV.moveStep(s, { wish, weapon: 'knife', duck: k > 64 && rnd() < .3 }, world, 1 / 128); t += performance.now() - t1; n += 128; }
      us[on ? 'hull' : 'columns'] = t * 1000 / n; }
    boxes.hull = H; return { build, share: inZone / spots.length, lines: Z ? Z.lines.size : 0, kb: Z ? Z.vals.byteLength / 1024 : 0, us }; };
  let any = false;
  for (const id of ids) { const f = mapFile(id); if (!f) continue; any = true; const r = {};
    for (const mode of ['', 'wide']) r[mode || 'zones'] = measure(id, f.buf, mode);
    const fmt = x => 'share ' + (x.share * 100).toFixed(1) + '% · ' + x.lines + ' lines (' + Math.round(x.kb) + ' KB) · build ' + Math.round(x.build) + ' ms · ' + x.us.columns.toFixed(2) + ' → ' + x.us.hull.toFixed(2) + ' µs/tick (+' + (x.us.hull - x.us.columns).toFixed(2) + ')';
    console.log('  ' + id.padEnd(9) + 'zones: ' + fmt(r.zones) + '\n  ' + ''.padEnd(9) + 'wide:  ' + fmt(r.wide));
    check(id + ': the hull zones cover under 10 % of the floors, the hull everywhere over 90 %', r.zones.share < .1 && r.wide.share > .9, (r.zones.share * 100).toFixed(1) + '% / ' + (r.wide.share * 100).toFixed(1) + '%');
    check(id + ': the hull costs under 5 µs a tick per player, in the zones and everywhere', r.zones.us.hull - r.zones.us.columns < 5 && r.wide.us.hull - r.wide.us.columns < 5, '+' + (r.zones.us.hull - r.zones.us.columns).toFixed(2) + ' / +' + (r.wide.us.hull - r.wide.us.columns).toFixed(2) + ' µs');
    delete AM.ARENA_MAPS[id]; }
  if (!any) skipLoud('gd-hull-scope: the hull\'s cost on the CS2 maps');
  console.log((fail ? 'FAIL' : 'PASS') + ': hull scope · ' + pass + '/' + (pass + fail)); if (fail) process.exit(1);
}
