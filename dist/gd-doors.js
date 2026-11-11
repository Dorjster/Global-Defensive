// Global Defensive doors, as CS2's prop_door_rotating (v1.1 world pass). Pure rules on the map's movers (bsp-map.js makes
// them; arena-maps.js / arena-scene.js / arena-logic.js use them) — nothing here runs per frame.
//
// From CS2's own entities (export_ents.py → entities.json, the user's install; all eight maps):
//  · speed: degrees a second — 200 on Nuke, Overpass and Cache, 160 on Inferno's wooden door; `distance` 89–90°. A swing
//    takes distance / speed: 0.445 s (metal), 0.556 s (Inferno). Files imported before the importer passed `speed` fall
//    back to the model's (DOOR_SPEED), then to CS2's 200.
//  · spawnflags 8192 (Use Closes), never 256 (Touch Opens): a door opens and shuts with +use only — walking into it does
//    not open it (bots press use: arena-logic.js openDoorOnPath).
//  · opendir 0: it opens away from whoever uses it (arena-logic.js awaySide).
//  · health 0 and no Start Breakable flag (524288): a CS2 door never breaks — not by bullets, not by an HE (DOOR_BREAKS).
//  · slavename (Nuke's lower double doors: door_02 → door_01): Source's CBasePropDoor::Use hands a slave's use to its
//    master and the master moves its slaves — using either leaf swings both (pairDoors).
export const DOOR_SPEED = { break_wooden_door_01: 160 };   // (deg/s by model, for files without the entity's speed)
export const DOOR_SPEED_DEFAULT = 200;                     // (CS2's metal doors on all eight maps)
export const DOOR_BREAKS = false;                          // (no CS2 competitive map's door is breakable)
const modelBase = p => String(p || '').split('/').pop().replace(/\.vmdl(_c)?$/, '');
// A door's swings per second (a whole open or shut): its entity's speed over its distance.
export function doorSwing(e, deg) { const sp = +e?.speed > 0 ? +e.speed : DOOR_SPEED[modelBase(e?.cs2)] || (e?.cs2 ? DOOR_SPEED_DEFAULT : 0); return sp > 0 && deg > 0 ? +(sp / deg).toFixed(4) : 0; }
// Double doors: two rotating leaves in one doorway — the same plane, their free edges meeting (within `tol` game units),
// hinges at the outer ends. Each gets `pair` (the other's index) and `pairFlip` (the sign that turns the first leaf's
// opening side into the second's, so both swing to the same side of the doorway). Movers as bsp-map.js makes them
// (box [minX, maxX, minZ, maxZ, y0, y1], hinge [x, y, z], open { '+': box, '-': box }). Returns how many pairs.
export function pairDoors(movers, tol = .5) { let n = 0; const doors = movers.map((m, i) => ({ m, i })).filter(d => d.m.kind === 'rotdoor' && d.m.hinge && d.m.open);
  for (const a of doors) { if (a.m.pair != null) continue; const A = a.m.box, thinA = A[1] - A[0] < A[3] - A[2];
    for (const b of doors) { if (b === a || b.m.pair != null) continue; const B = b.m.box, thinB = B[1] - B[0] < B[3] - B[2]; if (thinA !== thinB) continue;
      if (Math.abs(A[4] - B[4]) > 4 * tol || Math.abs(A[5] - B[5]) > 4 * tol) continue;   // (the same height)
      const plane = thinA ? Math.abs((A[0] + A[1]) / 2 - (B[0] + B[1]) / 2) : Math.abs((A[2] + A[3]) / 2 - (B[2] + B[3]) / 2); if (plane > tol + .5) continue;   // (one doorway's plane: their middles across it within a few HU)
      const [a0, a1, b0, b1] = thinA ? [A[2], A[3], B[2], B[3]] : [A[0], A[1], B[0], B[1]], touch = Math.abs(a1 - b0) <= tol ? a1 : Math.abs(b1 - a0) <= tol ? a0 : null; if (touch === null) continue;
      const ha = thinA ? a.m.hinge[2] : a.m.hinge[0], hb = thinA ? b.m.hinge[2] : b.m.hinge[0]; if (Math.abs(ha - touch) < Math.abs(ha - (touch === a1 ? a0 : a1)) * .5 || Math.abs(hb - touch) < Math.abs(hb - (touch === a1 ? b1 : b0)) * .5) continue;   // (hinges at the outer ends, not at the seam)
      // the side each opens to: the middle of its '+' box across the doorway's plane
      const mid = (m, s) => { const o = m.open[s]; return thinA ? (o[0] + o[1]) / 2 - (m.box[0] + m.box[1]) / 2 : (o[2] + o[3]) / 2 - (m.box[2] + m.box[3]) / 2; };
      a.m.pair = b.i; b.m.pair = a.i; a.m.pairFlip = b.m.pairFlip = Math.sign(mid(a.m, '+')) === Math.sign(mid(b.m, '+')) ? 1 : -1; n++; break; } }
  return n; }
// The host sets a door's state (arena-logic.js: +use, a bot's way through) — its double-door leaf moves with it, to the
// same side of the doorway (unless that leaf is broken). st: the round's map state (doors, broken); m: the mover.
export function setDoor(st, m, id, d) { st.doors[id] = d; if (m?.pair != null && !st.broken?.[m.pair]) st.doors[m.pair] = { open: d.open, side: (d.side ?? 1) * (m.pairFlip || 1), at: d.at }; return d; }
