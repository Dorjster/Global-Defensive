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
//  · health 0 on the entity: the door's health is its model's prop_data — base "Door.Standard" (scripts/propdata.vdata:
//    health 1000, dmg.bullets 1.0, dmg.club 1.25, dmg.explosive 1.5). 1.9.4: CS2's doors break (DOOR_BREAK below); only
//    Cache's door never does — its map sends it SetUnbreakable on spawn (@OnMapSpawn SetUnbreakable …A Door), and its
//    model has no damage models.
//  · slavename (Nuke's lower double doors: door_02 → door_01): Source's CBasePropDoor::Use hands a slave's use to its
//    master and the master moves its slaves — using either leaf swings both (pairDoors).
export const DOOR_SPEED = { break_wooden_door_01: 160 };   // (deg/s by model, for files without the entity's speed)
export const DOOR_SPEED_DEFAULT = 200;                     // (CS2's metal doors on all eight maps)
export const modelBase = p => String(p || '').split('/').pop().replace(/\.vmdl(_c)?$/, '');
// ── 1.9.4 breakable doors ──
// CS2's breakable doors (the owner: "Doors can be destroyed with much amount of shooting exactly as CS2, with that hole we
// can shoot through … Nuke doors are breakable with guns"). From the install (tools/maps/door-holes.mjs reads it):
//  · which: a prop_door_rotating whose model's door_options has damage1 … damage4 — Nuke's metal_door_001_br (all four
//    doors), Overpass's metal_door_112 (bathrooms), Inferno's break_wooden_door_01. Cache's ch2_door_001 has none and is
//    sent SetUnbreakable: it never breaks. [CS2: the models' m_keyValueText, the maps' entity lumps]
//  · health 1000 and the multipliers of Door.Standard (CS2 scripts/propdata.vdata): a bullet × 1.0 (Source's
//    GetBreakableDamage: DMG_BULLET × dmg.bullets), a blast × 1.5 (DMG_BLAST), a club × 1.25; a knife is DMG_SLASH, which
//    no multiplier touches (× 1). [CS2 propdata; Source SDK props.cpp GetBreakableDamage]
//  · the damage models: CS2 swaps the door's model for damage1 … damage4 as it is hurt; each is the leaf with more of it
//    shot away (Nuke's: a 15 × 12 unit hole at damage2, ≈ 35 × 24 at 3, ≈ 36 × 63 at 4 — bullets, sight and grenades go
//    through it; a player does not fit). [CS2: the stage models' collision, cs-maps/cs2-door-holes.js]
//  · damage4's own prop_data has dmg.bullets 0 (all three doors' last stage, and no other stage): bullets stop hurting it
//    there; an HE or a knife finishes it — the door breaks (its pieces fall, the doorway is open). [CS2: the stage models'
//    prop_data] Read so: the door takes its current model's multiplier. [GD reading]
//  · when CS2 swaps the models is not in the files: here at 80 %, 60 %, 40 % and 20 % of its health (four models
//    between whole and broken, evenly). [GD]
// Every round all doors are whole again (arena-defuse.js newRound: hp cleared). The host keeps each door's health left
// (game.combat.mapState.hp[id]); every page draws the stage from it.
import HOLES from './cs-maps/cs2-door-holes.js';
export const DOOR_HEALTH = 1000;                                  // (Door.Standard's health [CS2])
export const DOOR_DMG = Object.freeze({ bullet: 1, club: 1.25, blast: 1.5, slash: 1 });   // (Door.Standard's multipliers [CS2]; a knife's DMG_SLASH none [Source])
export const DOOR_STAGE_AT = Object.freeze([.8, .6, .4, .2]);    // (health left at which damage1 … damage4 come on [GD])
export const DOOR_BREAKS = true;
// A door mover's breakable data (CS2's model: cs2-door-holes.js), or null — a door that never breaks (Cache's, a classic
// map's). m: a mover (bsp-map.js: m.model, its CS2 model's name) or the model's name / path.
export const doorBreakOf = m => { const k = typeof m === 'string' ? modelBase(m) : m?.kind === 'rotdoor' ? m.model : null; return (k && HOLES[k]) || null; };
// The damage model a door shows with `hp` health left (undefined: whole): 0 whole … 4 its last; broken at 0 or less.
export function doorStage(hp) { if (!(hp < DOOR_HEALTH)) return 0; const f = hp / DOOR_HEALTH; let s = 0; for (const a of DOOR_STAGE_AT) if (f <= a) s++; return s; }
// What `dmg` of a kind ('bullet', 'blast', 'club', 'slash') takes off a door with `hp` health left: the multiplier of
// the model it shows (damage4's dmg.bullets 0: nothing from bullets), else Door.Standard's.
export function doorDamage(def, hp, dmg, kind = 'bullet') { if (!def || !(dmg > 0)) return 0; const s = doorStage(hp ?? DOOR_HEALTH);
  const own = kind === 'bullet' ? def.bullets?.[s] : -1, k = own >= 0 ? own : DOOR_DMG[kind] ?? 1; return dmg * k; }
// The solid parts of a door's leaf at a stage: rectangles [u0, u1, v0, v1] (Hammer units: u from the hinge along the
// leaf, v up from its foot), from its 4-unit cells — each row's runs of solid cells, runs alike in the rows above joined.
const RECTS = new Map();
export function doorRects(def, stage) { const key = def; let per = RECTS.get(key); if (!per) RECTS.set(key, per = []); if (per[stage]) return per[stage];
  const rows = def.stages[stage] || def.stages[0], C = def.cell, out = [], open = new Map();   // (open: runs still growing up, by 'c0,c1')
  for (let r = 0; r <= rows.length; r++) { const row = rows[r] || '', runs = new Set(); for (let c = 0; c < row.length;) { if (row[c] !== '#') { c++; continue; } let e = c; while (e < row.length && row[e] === '#') e++; runs.add(c + ',' + e); c = e; }
    for (const [k, q] of open) if (!runs.has(k)) { out.push([q.c0 * C, Math.min(q.c1 * C, def.w), q.r0 * C, Math.min(r * C, def.h)]); open.delete(k); }
    for (const k of runs) if (!open.has(k)) { const [c0, c1] = k.split(',').map(Number); open.set(k, { c0, c1, r0: r }); } }
  return per[stage] = out; }
// Does a door's shape change between two stages (its holes)? The shapes it has: one index per stage, alike stages alike.
export function doorShapes(def) { const seen = new Map(); return def.stages.map(rows => { const k = rows.join('|'); if (!seen.has(k)) seen.set(k, seen.size); return seen.get(k); }); }
// The boxes of a door's solid parts at a stage, for one of its boxes: 'shut' (in the doorway) or '+' / '-' (swung open
// that way — rotated about the hinge as bsp-map.js turns the whole leaf). m: the mover (box, hinge, angle; game units
// relative to the map centre); U: game units a Hammer unit. Each [minX, maxX, minZ, maxZ, y0, y1].
export function doorPieces(m, def, stage, role, U) { const b = m.box, h = m.hinge, thinX = b[1] - b[0] < b[3] - b[2], a0 = thinX ? b[2] : b[0], a1 = thinX ? b[3] : b[1], hc = thinX ? h[2] : h[0];
  const sgn = Math.abs(hc - a0) <= Math.abs(hc - a1) ? 1 : -1, from = sgn > 0 ? a0 : a1, len = a1 - a0, across = thinX ? [b[0], b[1]] : [b[2], b[3]], H = b[5] - b[4], out = [];
  const t = role === '+' ? m.angle : role === '-' ? -m.angle : 0, c = Math.cos(t), sn = Math.sin(t);
  for (const [u0, u1, v0, v1] of doorRects(def, stage)) { const p0 = from + sgn * len * u0 / def.w, p1 = from + sgn * len * u1 / def.w, y0 = +(b[4] + H * v0 / def.h).toFixed(3), y1 = +(b[4] + H * v1 / def.h).toFixed(3);
    const xs = [], zs = []; for (const p of [p0, p1]) for (const q of across) { const x = thinX ? q : p, z = thinX ? p : q, dx = x - h[0], dz = z - h[2]; xs.push(h[0] + dx * c + dz * sn); zs.push(h[2] - dx * sn + dz * c); }
    out.push([Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs), y0, y1].map(v => +v.toFixed(3))); }
  return out; }
// CS2's door tints (the entity's rendercolor: the model's colour × it — Source 2 Viewer writes a placed prop's tint as its
// glTF base colour, sRGB → linear). Map files from 1.9.4 on carry it (import-cs2-map.mjs: rendercolor); older ones take
// it from here by map, model and Hammer origin (the entity's hinge). [CS2: the maps' entity lumps]
export const DOOR_TINT = Object.freeze({
  nuke: [['metal_door_001_br', [1047, -920, -768], [223, 149, 32]], ['metal_door_001_br', [1047, -1040, -768], [223, 149, 32]], ['metal_door_001_br', [305.19, -1350.38, -767.99], [255, 153, 0]], ['metal_door_001_br', [257, -1310, -416], [223, 149, 32]]],
  cache: [['ch2_door_001', [204, 2046, 1688], [101, 161, 191]]],
  inferno: [['break_wooden_door_01', [287.86, -321.25, 96], [161, 74, 74]]],
  overpass: [['metal_door_112', [-1748, -889, 100], [117, 134, 93]]] });
// A door's tint [r, g, b] (0–255): its entity's rendercolor in the file, else the table's for its map, model and origin
// (within 2 units), else null (untinted).
export function doorTint(mapId, e) { const own = String(e?.rendercolor || '').match(/-?[\d.]+/g); if (own && own.length >= 3) return own.slice(0, 3).map(Number);
  const o = String(e?.origin || '').match(/-?[\d.]+/g)?.map(Number), k = modelBase(e?.cs2); if (!o || !k) return null;
  for (const [mk, at, rgb] of DOOR_TINT[String(mapId || '').replace(/^de_/, '')] || []) if (mk === k && Math.hypot(at[0] - o[0], at[1] - o[1], at[2] - o[2]) < 2) return rgb.slice();
  return null; }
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
