// CS2's water in Global Defensive (b13 water): where each map's func_water volumes are (cs-maps/cs2-water.js, Hammer units)
// in the game's units, and what a body, a bullet or a dropped item has to do with them. Pure (no three.js): the room host
// (lan/room.mjs: fall damage), the clients (footsteps, splashes, the movement) and the tests share it.
//   waterOf(M, cx, cz) — the map's water (ARENA_MAPS entry with its Hammer frame, the arena's middle), cached; null: none
//   waterTop(W, x, y, z) — the surface's height over a point in the water (game units), NaN when the point is dry
//   waterLevel(W, x, feet, z, height, eye) — Source's water levels (SDK gamemovement.cpp CGameMovement::CheckWater):
//     0 not in water, 1 feet (the feet + 1 HU under the surface), 2 waist (the body's middle), 3 eyes
//   waterCross(W, ax, ay, az, bx, by, bz, out) — the first point where a segment going down meets a surface (a bullet, a
//     falling item): its fraction along the segment, out = [x, y, z]; -1 when none
import WATER from './cs-maps/cs2-water.js';
import { ARENA } from './facility-layout.js';
export const HU = 2.54 / 16.5;
export const WL = { none: 0, feet: 1, waist: 2, eyes: 3 };
const CACHE = new WeakMap(), CELL = 8;   // (the lookup grid: 8 game units ≈ 52 HU a cell)
export function waterOf(M, cx = ARENA.cx, cz = ARENA.cz) {
  const H = M?.hammer, L = H && WATER[M.id]; if (!L || !L.length) return null;
  let W = CACHE.get(M); if (W && W.cx === cx && W.cz === cz && W.H === H) return W;
  const n = L.length, b = new Float32Array(n * 6); let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (let i = 0; i < n; i++) { const [hx0, hy0, hb, hx1, hy1, ht] = L[i], o = i * 6;
    b[o] = cx + (hx0 - H.x0) * H.U - H.W / 2; b[o + 1] = cx + (hx1 - H.x0) * H.U - H.W / 2;   // minX, maxX
    b[o + 2] = cz + (H.y1 - hy1) * H.U - H.D / 2; b[o + 3] = cz + (H.y1 - hy0) * H.U - H.D / 2;   // minZ, maxZ (Hammer y runs the other way)
    b[o + 4] = (hb - H.zLow) * H.U; b[o + 5] = (ht - H.zLow) * H.U;   // bottom, surface
    x0 = Math.min(x0, b[o]); x1 = Math.max(x1, b[o + 1]); z0 = Math.min(z0, b[o + 2]); z1 = Math.max(z1, b[o + 3]); }
  const cols = Math.max(1, Math.ceil((x1 - x0) / CELL)), rows = Math.max(1, Math.ceil((z1 - z0) / CELL)), lists = new Array(cols * rows);
  for (let i = 0; i < n; i++) { const o = i * 6, c0 = Math.max(0, Math.floor((b[o] - x0) / CELL)), c1 = Math.min(cols - 1, Math.floor((b[o + 1] - x0) / CELL)), r0 = Math.max(0, Math.floor((b[o + 2] - z0) / CELL)), r1 = Math.min(rows - 1, Math.floor((b[o + 3] - z0) / CELL));
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) (lists[r * cols + c] ??= []).push(o); }
  let top = -Infinity; for (let i = 0; i < n; i++) top = Math.max(top, b[i * 6 + 5]);
  W = { id: M.id, cx, cz, H, b, n, x0, z0, x1, z1, cols, rows, lists: lists.map(l => l ? Int32Array.from(l) : null), top };
  CACHE.set(M, W); return W; }
const cellOf = (W, x, z) => { if (x < W.x0 || z < W.z0 || x >= W.x1 || z >= W.z1) return null; return W.lists[Math.floor((z - W.z0) / CELL) * W.cols + Math.floor((x - W.x0) / CELL)]; };
// The surface over (x, y, z), NaN when that point is in no water.
export function waterTop(W, x, y, z) {
  if (!W || y > W.top) return NaN; const L = cellOf(W, x, z); if (!L) return NaN; const b = W.b;
  for (let k = 0; k < L.length; k++) { const o = L[k]; if (x >= b[o] && x <= b[o + 1] && z >= b[o + 2] && z <= b[o + 3] && y >= b[o + 4] && y <= b[o + 5]) return b[o + 5]; }
  return NaN; }
// The water's surface anywhere over (x, z) at or above `y` (the nearest one up), NaN: none — a footstep's ripple, a drop's
// resting spot under water. (A body's feet up to BED_SLACK under a volume's bottom count as under it: CS2's volumes stop at
// or a little over the bed — Ancient's sloped edges — and what is under a volume is its bed; OURS: 16 HU.)
const BED_SLACK = 16 * HU;
export function surfaceOver(W, x, y, z) {
  if (!W) return NaN; const L = cellOf(W, x, z); if (!L) return NaN; const b = W.b; let best = NaN;
  for (let k = 0; k < L.length; k++) { const o = L[k]; if (x >= b[o] && x <= b[o + 1] && z >= b[o + 2] && z <= b[o + 3] && y >= b[o + 4] - BED_SLACK && y <= b[o + 5] && !(best <= b[o + 5])) best = b[o + 5]; }
  return best; }
// Source's levels: the feet (+1 HU), the body's middle, the eyes (SDK CheckWater: mins.z + 1, (mins.z + maxs.z) / 2, the
// view offset). height: the body's (standing 72 HU, crouched 54); eye: the eye over the feet (default: height − 8 HU).
export function waterLevel(W, x, feet, z, height = 72 * HU, eye = height - 8 * HU) {
  if (!W) return 0; const t = surfaceOver(W, x, feet + HU, z); if (!(t >= feet + HU)) return 0;
  return t >= feet + eye ? 3 : t >= feet + height / 2 ? 2 : 1; }
// How deep the water is over the feet (game units, 0: dry).
export function waterDepth(W, x, feet, z) { const t = surfaceOver(W, x, feet + .02, z); return t >= feet ? t - feet : 0; }
// A segment's first downward crossing of a water surface: fraction t (0…1) and the point, or -1.
export function waterCross(W, ax, ay, az, bx, by, bz, out = null) {
  if (!W || by >= ay || Math.min(ay, by) > W.top) return -1; const b = W.b; let best = -1;
  // (candidate surfaces: the boxes whose cells the segment's ends fall in — a bullet's crossing is found from its span's
  // cells; long shots walk the cells along the way)
  const steps = Math.max(1, Math.min(256, Math.ceil(Math.hypot(bx - ax, bz - az) / CELL))), seen = SEEN; seen.clear();
  for (let s = 0; s <= steps; s++) { const f = s / steps, L = cellOf(W, ax + (bx - ax) * f, az + (bz - az) * f); if (!L) continue;
    for (let k = 0; k < L.length; k++) { const o = L[k]; if (seen.has(o)) continue; seen.add(o); const top = b[o + 5]; if (!(ay >= top && by <= top)) continue;
      const t = (ay - top) / (ay - by), x = ax + (bx - ax) * t, z = az + (bz - az) * t;
      if (x < b[o] || x > b[o + 1] || z < b[o + 2] || z > b[o + 3] || top - b[o + 4] < .01) continue;
      if (best < 0 || t < best) { best = t; if (out) { out[0] = x; out[1] = top; out[2] = z; } } } }
  return best; }
const SEEN = new Set();
// The water's bed where CS2's export has none (b13 water): Ancient's pools have no collision under them in the user's export
// (Source 2 Viewer leaves their bed out — the players' grid stands on the map's lowest line there, the grenades' and the
// dropped items' triangles have nothing: a grenade fell out of the world). A volume's bottom (CS2: at the drawn bed,
// within a unit) is a floor for grenades and dropped items, only where nothing stops them first (a real bed above it
// is met first: Anubis' canal). Sheets thinner than 2 HU (Ancient's upper pool: a surface only) are no bed.
// bedAt: the highest volume bottom over (x, z) at most `r` over y and no more than `below` under it — NaN: none.
export function bedAt(W, x, y, z, r = 0, below = 2) {
  if (!W) return NaN; const L = cellOf(W, x, z); if (!L) return NaN; const b = W.b; let best = NaN;
  for (let k = 0; k < L.length; k++) { const o = L[k]; if (b[o + 5] - b[o + 4] < 2 * HU || x < b[o] || x > b[o + 1] || z < b[o + 2] || z > b[o + 3]) continue; const bo = b[o + 4];
    if (bo <= y + r && bo >= y - below && y <= b[o + 5] && !(best >= bo)) best = bo; }
  return best; }
// Sinking (OURS, from Source's vphysics fluid drag as players see it — a gun dropped in CS2's water drifts down and lies
// on the bed): under the surface an item's speed decays at WATER_DRAG a second and it sinks no faster than SINK.
export const WATER_DRAG = 4, SINK = 60 * HU;
// Swimming (SDK CGameMovement::WaterMove, waist deep or more): the wished speed × sv_water_slow_amount 0.9 (b15 water:
// CS2's own cvar — replicated, release — in the convars dump [WEB-depot]; CS:GO's WaterMove had a hard 0.8),
// sv_wateraccelerate 10, sv_waterfriction 1 [WEB-depot, CS2]; with no keys the body sinks at 60 HU/s; jump held swims up.
export const SWIM = { speed: .9, accelerate: 10, friction: 1, sink: 60 * HU, up: 100 * HU };
// ── b15 water (ITEM 13) ──
// Fire on water [CS2: a flame never lights on water, a fire grenade that bursts in water fizzles — the inferno checks the
// point's contents]: is a floor point at (x, y, z) under a water surface (the feet-wet test: waterDepth > 0)?
export const onWater = (W, x, y, z) => !!W && surfaceOver(W, x, y + .02, z) >= y;
// Is an eye at (x, y, z) inside a water volume (between its bottom and its surface)? — the underwater muffle.
export const eyeUnder = (W, x, y, z) => !!W && Number.isFinite(waterTop(W, x, y, z));
// The underwater muffle (spatial-audio.js underwater): the world through a low-pass at `hz` and `db` quieter while the
// listener's eye is under a surface. CS2's own dsp for it is not in its sound events (Player.AmbientUnderWater is at
// volume 0 in game_sounds_player.vsndevts [CS2]); the cut-off and level are OURS [GD].
export const UNDERWATER = { hz: 700, db: -6, attack: .05 };
// Swimming sounds (CS2's Player.Swim — water_wade_01…06, volume 0.55 [CS2 game_sounds_player.vsndevts]): one every
// SWIM_SND.every s while waist deep or more (level ≥ 2) and moving faster than minSpeed, not walking (Shift: CS2's quiet
// walk in water). Ducked swimming is heard: in CS2's maps a body only gets waist deep ducking in the deepest reachable water
// (Anubis' canal: ~31 HU over its bed, a crouched body's middle 27), and the water moving round it is not a footstep.
// The 1 s cadence (CS2's is not in its files), the speed floor and the ducked choice are OURS [GD].
export const SWIM_SND = { every: 1, minSpeed: 40 * HU };
// st: the caller's state ({ swimOn, swimT }); dt in s; level: waterLevel; speed: horizontal (game units / s); quiet: walking. Returns true when a swim sound is due now.
// The clock runs on while not swimming (capped at one period), so a stroke is never sooner than SWIM_SND.every after the
// last one: a frame with no movement (a remote body's stalled snapshot) or a level flicker at the waist line does not
// start the stroke again (b15 water review: 30 strokes in 5 s with a stalled frame in 10 before).
export function swimDue(st, dt, level, speed, quiet) { const E = SWIM_SND.every, t0 = Number.isFinite(st.swimT) ? st.swimT : E, t = t0 >= E ? E : t0 + (dt > 0 ? dt : 0);
  if (level < 2 || quiet || !(speed > SWIM_SND.minSpeed)) { st.swimOn = false; st.swimT = Math.min(E, t); return false; }
  st.swimOn = true; if (t < E) { st.swimT = t; return false; } st.swimT = Math.min(E, t - E); return true; }   // (the first stroke at once: a fresh clock is full)
// A landing's splash by its speed (HU/s, as arena-move.js landSpeed): CS2's Land_WaterVol / Water.PlayerEnter are one
// level, scaled here by how hard the body hit the water — 0.4 at a step-off, full from 500 HU/s (OURS [GD]).
export const splashGain = (speedHU) => Math.max(.4, Math.min(1, (+speedHU || 0) / 500));
