// Night Defuse (GD 1.9.6, the owner: "night versions of all maps, lights on the weapons, night vision to buy — its own
// mode"). The rules here are pure (no three.js): the host (arena-logic.js, arena-defuse.js) and every page use them.
//  · The mode: Defuse's rules unchanged, game.arena.night = true (arena-logic.js startArena; the start screen's
//    "Night Defuse" — gd-menu.js; gd-world.js setMode kind 'night'). Every page draws night from that flag, so a LAN
//    match is night on every computer from the host's one choice. isNight(game) is the one test.
//  · The flashlight: on every gun (knife and pistol too), free, on at the start of each life; its state rides in the
//    pose (fl: 1 — multiplayer.js / lan/room.mjs; bots always on: arena-logic.js botRoster).
//  · Night vision goggles: bought in Night Defuse only (Gear column), NV_PRICE — $3,500 (the owner, 1.9.8: CS2 never sold
//    them and CS 1.6's $1250 made them a buy every round; at $3,500 they cost a rifle). One per life: kept from round to round while you live, like armour; lost
//    on death (CS 1.6: goggles are never dropped) — game.combat.d.nv[key].
//  · The lamps: CS2's own light entities (light_omni2 / light_barn / light_rect, the map's entity lump — tools/maps/
//    night-lamps.mjs → gd-night-lamps.js, Hammer units) laid into a top-down mask (lampMask): each texel the lamps'
//    colour × strength there and the height of the strongest one. The map's shader keeps that share of CS2's baked
//    light (gd-night-shade.js) and the agents' / your gun's light reads it on the CPU (lampAt) — one texture read a
//    pixel, nothing per lamp per frame.
//  · Bots in the dark (arena-logic.js): they see a foe only within NIGHT_SIGHT.darkHU unless the foe is lit — its
//    flashlight on, in a lamp's pool, or fired within NIGHT_SIGHT.shotMs — or in the bot's own beam (botSeesAtNight).

export const NV_PRICE = 3500;
// The Tactical Flashlight (owner, 1.9.6: "add a strong flashlight to the buy menu"; OURS — CS never sold one): bought in
// Night Defuse only (Gear column), kept while you live, lost on death, as the goggles — game.combat.d.sfl[key]. Every
// page reads that table, so the others see your stronger beam too. STRONG: × the flashlight's power and range.
export const SFL_PRICE = 500;
export const STRONG = Object.freeze({ power: 6, range: 2.2, cosOuter: Math.cos(35 * Math.PI / 180), cosInner: Math.cos(19 * Math.PI / 180) });   // (and "make the beam wider": 35° / 19° against the default 27° / 11° — 46° / 30° was "too wide")   // (owner: "not strong enough" at 2.6 × 1.6)
export const nameKey = n => String(n || "").trim().toLowerCase().slice(0, 40);
export const hasStrong = (game, name) => !!game?.combat?.d?.sfl?.[nameKey(name)];
export const isNight = game => !!(game && game.mode === 'arena' && game.arena && game.arena.night === true && game.arena.kind === 'defuse');
const HU = 2.54 / 16.5;   // (game units per Hammer unit: cs-mapbuild.js U)
// The flashlight (OURS, CS-like scale: CS:GO's player flashlight reached ~1000 HU in a ~30° cone): range and cone in
// game units / cosines, its strength in the baked shader's units (irradiance × r² at the cone's middle).
export const FLASH = Object.freeze({ range: 1000 * HU, cosOuter: Math.cos(27 * Math.PI / 180), cosInner: Math.cos(11 * Math.PI / 180), power: 520, near: 16, slots: 4, color: Object.freeze([1, .93, .82]) });
// Bots at night (OURS): darkHU — how far a bot makes out an unlit foe; beamHU — how far its own flashlight shows one in
// its cone (cosBeam); shotMs — a muzzle flash gives the shooter away this long.
export const NIGHT_SIGHT = Object.freeze({ darkHU: 420, beamHU: 1000, cosBeam: Math.cos(30 * Math.PI / 180), shotMs: 1200 });
// Does a bot see a foe at night? d: distance (game units); lit: the foe's flashlight on / in a lamp pool / just fired;
// beamCos: cos of the angle between the bot's look and the foe (null: unknown).
export function botSeesAtNight(d, lit, beamCos = null) {
  if (!(d >= 0)) return false; if (lit) return true; if (d <= NIGHT_SIGHT.darkHU * HU) return true;
  return beamCos !== null && beamCos >= NIGHT_SIGHT.cosBeam && d <= NIGHT_SIGHT.beamHU * HU;
}

// A colour temperature (K) → linear RGB, brightest channel 1 (Tanner Helland's fit, then sRGB → linear).
export function kelvinRGB(K) {
  const t = Math.max(1000, Math.min(40000, +K || 6500)) / 100; let r, g, b;
  r = t <= 66 ? 255 : 329.698727446 * Math.pow(t - 60, -.1332047592);
  g = t <= 66 ? 99.4708025861 * Math.log(t) - 161.1195681661 : 288.1221695283 * Math.pow(t - 60, -.0755148492);
  b = t >= 66 ? 255 : t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
  const lin = v => { const s = Math.max(0, Math.min(255, v)) / 255; return s <= .04045 ? s / 12.92 : Math.pow((s + .055) / 1.055, 2.4); };
  const c = [lin(r), lin(g), lin(b)], m = Math.max(...c) || 1; return c.map(v => v / m);
}
// The map's lamps (gd-night-lamps.js: [hx, hy, hz, r, g, b, rangeHU, k] per lamp, Hammer units) in the map's own game
// units (x, y up, z — as cs2-render.js placeRender lays the look and bsp-map.js the columns, before the arena's centre
// is added): stride 8 — x, y, z, r, g, b, range, k.
// A pool's widest reach (Hammer units): CS2's attenuation ranges run to 1500 HU — at night that floods whole streets with
// light; a street lamp's pool reads as one at a few hundred units.
export const LAMP_POOL_MAX = 280;   // (420 lit whole house fronts: a lamp's pool, not a street)
export function lampsFor(flat, H) {
  if (!flat?.length || !H) return new Float32Array(0); const U = H.U || HU, n = Math.floor(flat.length / 8), out = new Float32Array(n * 8);
  for (let i = 0; i < n; i++) { const s = i * 8;
    out[s] = U * (flat[s] - H.x0) - H.W / 2; out[s + 1] = U * (flat[s + 2] - H.zLow); out[s + 2] = U * (H.y1 - flat[s + 1]) - H.D / 2;
    out[s + 3] = flat[s + 3]; out[s + 4] = flat[s + 4]; out[s + 5] = flat[s + 5]; out[s + 6] = Math.max(1, Math.min(LAMP_POOL_MAX * (U / HU), flat[s + 6] * U)); out[s + 7] = flat[s + 7]; }
  return out;
}
// The lamp mask: N × N texels over the map's square (local game units: x0, z0 its corner, w, d its size), RGBA bytes —
// RGB the lamps' colour × strength there ÷ LAMP_RGB_MAX (so up to 2), A the strongest lamp's height over y0 in ys.
// Each lamp: k · (1 − (r / range)²)² over its range, flat (its direction left out: barn and rect lights mostly point down).
export const LAMP_RGB_MAX = 2;
const sat = x => x / (1 + .5 * x);   // (overlapping pools: a soft shoulder toward LAMP_RGB_MAX, never a flat flood)
export function lampMask(lamps, { x0, z0, w, d }, N = 256) {
  const n = Math.floor((lamps?.length || 0) / 8), data = new Uint8Array(N * N * 4), sum = new Float32Array(N * N * 3), best = new Float32Array(N * N), hy = new Float32Array(N * N);
  let y0 = Infinity, y1 = -Infinity; for (let i = 0; i < n; i++) { y0 = Math.min(y0, lamps[i * 8 + 1]); y1 = Math.max(y1, lamps[i * 8 + 1]); }
  if (!n) { y0 = 0; y1 = 1; } const ys = Math.max(1, y1 - y0), sx = N / w, sz = N / d;
  for (let i = 0; i < n; i++) { const L = i * 8, lx = lamps[L], lz = lamps[L + 2], R = lamps[L + 6], k = lamps[L + 7];
    const c0 = Math.max(0, Math.floor((lx - R - x0) * sx)), c1 = Math.min(N - 1, Math.ceil((lx + R - x0) * sx)), r0 = Math.max(0, Math.floor((lz - R - z0) * sz)), r1 = Math.min(N - 1, Math.ceil((lz + R - z0) * sz));
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) { const px = x0 + (c + .5) / sx, pz = z0 + (r + .5) / sz, q = ((px - lx) ** 2 + (pz - lz) ** 2) / (R * R); if (q >= 1) continue;
      const f = k * (1 - q) * (1 - q), j = r * N + c; sum[j * 3] += lamps[L + 3] * f; sum[j * 3 + 1] += lamps[L + 4] * f; sum[j * 3 + 2] += lamps[L + 5] * f; if (f > best[j]) { best[j] = f; hy[j] = lamps[L + 1]; } } }
  for (let j = 0; j < N * N; j++) { const o = j * 4; data[o] = Math.min(255, Math.round(sat(sum[j * 3]) / LAMP_RGB_MAX * 255)); data[o + 1] = Math.min(255, Math.round(sat(sum[j * 3 + 1]) / LAMP_RGB_MAX * 255)); data[o + 2] = Math.min(255, Math.round(sat(sum[j * 3 + 2]) / LAMP_RGB_MAX * 255)); data[o + 3] = best[j] > 0 ? Math.round((hy[j] - y0) / ys * 255) : 0; }
  return { data, N, x0, z0, w, d, y0, ys };
}
// The vertical reach of a lamp's pool (game units): from LAMP_DOWN below the lamp (its floor) to LAMP_UP above it — a
// lamp's light never shows on the floor above or two storeys down. (The shader uses the same numbers: gd-night-shade.js.)
export const LAMP_DOWN = 260 * HU, LAMP_UP = 60 * HU;   // (owner, 1.9.6: the pools lit whole walls above a flat line and left the ground under the lamp dark — now down to the ground under a high lamp, fading out above it)
export function lampWindow(dy) { const s = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }; return s(-LAMP_DOWN * 1.25, -LAMP_DOWN, dy) * (1 - s(0, LAMP_UP, dy)); }
// The lamps' light at a spot (local game units, y: the feet or the surface): the mask's luminance there (0 … 2), 0
// outside it or out of the strongest lamp's vertical reach. CPU side: agents, your gun, impacts — and the host's bots.
export function lampAt(M, x, y, z) {
  if (!M || !(NIGHT_LOOK.lampK > 0)) return 0; const c = Math.floor((x - M.x0) / M.w * M.N), r = Math.floor((z - M.z0) / M.d * M.N); if (c < 0 || r < 0 || c >= M.N || r >= M.N) return 0;
  const o = (r * M.N + c) * 4, D = M.data, l = (.2126 * D[o] + .7152 * D[o + 1] + .0722 * D[o + 2]) / 255 * LAMP_RGB_MAX; if (l <= 0) return 0;
  return l * lampWindow(y - (M.y0 + D[o + 3] / 255 * M.ys));
}
// The square a map's mask covers (local game units), from its hammer meta: the whole map (W × D).
export const maskBox = H => ({ x0: -H.W / 2, z0: -H.D / 2, w: H.W, d: H.D });
// What the map's light (bsp-map.js lightAt: 1 ≈ a sunlit floor) is at night (NIGHT_LOOK below): the moonlit share and
// the lamps' pool over it.
export const NIGHT_LOOK = Object.freeze({ amb: .0045, lampK: 0, moon: .0008, spotK: .6 })   // (lampK 0, owner 1.9.6: the lamps' pools lit walls with no light in sight — off; the moon only out of doors: gd-night-shade.js)   // (1.9.6 owner: "make it dark" — the moonlit share ~⅛ of the first cut; then "not fully black but still dark": halved again);
export const nightLightOf = (l, lamp) => ((Number.isFinite(l) ? l : 1) * (NIGHT_LOOK.amb + NIGHT_LOOK.lampK * lamp) + NIGHT_LOOK.moon * .5) * NIGHT_RT.moonK;
// The host's Moonlight (M → HOST, Night Defuse: game.arena.moon, 0 … 100 %, MOON_DEF by default): × the moonlit share.
export const MOON_DEF = 25, MOON_MAX = 100;
export const moonOf = game => { const m = +game?.arena?.moon; return Number.isFinite(m) ? Math.max(0, Math.min(MOON_MAX, m)) : MOON_DEF; };
export const moonScale = m => Math.pow(Math.max(0, m) / MOON_DEF, 1.5);   // (0 %: black but the flashlights · 25 %: as tuned · 100 %: 8×)
// The page's night state (render side only; the host's rules read game.arena.night): on, the lamp mask of the map drawn.
// bsp-map.js lightAt, cs2-agents.js and skin-render.js read it — set by gd-night-view.js.
// spotAt(wx, wy, wz): the flashlights' light at a world spot (gd-night-view.js; the arena's centre cx / cz turns the map's
// local spot into the world's); fpAdd: your own beam's spill on your gun.
export const NIGHT_RT = { on: false, moonK: 1, mask: null, fpAdd: 0, spotAt: null, skyAt: null, cx: 0, cz: 0 };   // (skyAt(wx, wy, wz) → 1 where the sky is open above a world spot, else 0: lab.js, a ray up through the map — the moon on an agent)
export const nightLightAt = (l, x, zz, feet) => nightLightOf(l, lampAt(NIGHT_RT.mask, x, feet, zz)) + (NIGHT_RT.spotAt ? NIGHT_RT.spotAt(x + NIGHT_RT.cx, feet + 6, zz + NIGHT_RT.cz) * NIGHT_LOOK.spotK : 0);
// The flashlights drawn this frame (fixed FLASH.slots; constant shader cost): own first, then the others by how much
// they matter on screen — near and in front of the camera, a beam pointed at you counted up. cands: [{ x, y, z, dx, dy,
// dz }] (world), cam / fwd: the camera's spot and look. Returns the chosen indices (into cands), at most n.
export function pickSpots(cands, cam, fwd, n = FLASH.slots) {
  const sc = []; for (let i = 0; i < cands.length; i++) { const c = cands[i], vx = c.x - cam.x, vy = c.y - cam.y, vz = c.z - cam.z, d = Math.hypot(vx, vy, vz) || 1e-3;
    if (d > FLASH.range * 2.2 * (c.rg || 1)) continue; const front = (vx * fwd.x + vy * fwd.y + vz * fwd.z) / d, at = -(vx * c.dx + vy * c.dy + vz * c.dz) / d;
    sc.push([i, (1 + Math.max(0, front) + Math.max(0, at)) / (1 + d / 30)]); }
  sc.sort((a, b) => b[1] - a[1]); return sc.slice(0, n).map(s => s[0]);
}
