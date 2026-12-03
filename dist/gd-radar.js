// Global Defensive radar (top left): the map, you (arrow), your team, bomb sites, the planted bomb, the dropped bomb
// (Terrorists), and enemies only while revealed — seen by you or a living team mate (walls, shut doors and smoke block
// that, glass doesn't), or heard firing an unsuppressed gun nearby. A revealed enemy is drawn
// where he is while someone sees him, then, for 2 s, faded at the spot he was last seen or heard (never followed behind
// cover). Dead, you watch someone: the radar centres and turns with them, and your own camera spots nobody. The map image
// is drawn once per map (every floor of it, before the round) and only moved and turned after that (a compositor layer);
// the dots are redrawn every frame at the screen's own pixel density, who is revealed is worked out 15× a second.
// v52 (package Q) — CS2's look and options: on a CS2 map file with the local export (tools/export-cs2-radar.mjs), CS2's
// own overview picture placed by its own overview data (gd-radar-art.js overviewFit; Nuke's lower picture by CS2's
// altitude split); team mates in CS2's five colours (yellow, purple, green, blue, orange: the host's join order per
// side) with their number on the big map and a facing tick, your own arrow in your colour with a view cone, enemies red
// (a flash ring when first spotted, a faded ghost at the last known spot, a red ✕ where one died), the bomb as a C4
// (carried, dropped, planted: flashing), A / B over the sites, ▲ / ▼ for another floor. CS2's five radar options
// (gd-radar-prefs.js: centred, rotating, HUD size, map zoom, whole map with the scoreboard), applied live.
// b12 radar — CS2's radar behaviour, from its own hudradar.vcss (pak01 panorama/styles/hud/hudradar.vcss_c, FILES) and
// settings_game.vxml_c (every cl_radar_* row): spotted enemies are the HOST's word (gd-radar-spot.js — CS2's
// radarvisdistance 1000 HU all round, radarvismaxdot .996 beyond; 'sp' on each roster entry), the local test only when a
// host sends none (tests); a lost enemy leaves CS2's ghost (icon-enemy-ghost: a 9 × 15 px "?" at 0.8) at his last known
// spot; other floors get CS2's PI_Above / PI_Below marks (13 × 7 px, #CCCCCC at 0.65, ±8 px); a dropped defuse kit its
// blue ring (#DefuserIconDropped 110 px, DroppedDefuser--Animate 0.75 s) for the Counter-Terrorists; player pings
// (gd-ping.js) CS2's #PlayerPing ring (80 px white, DroppedBomb--Animate, screen blend; at the edge when off the radar:
// #PlayerPingOffMap 50 px); your own noise CS2's .PlayerSound ring (1 px #ffffff40, additive) at the distance your steps
// are heard (CS2's footstep curve ends at 1100 HU: CT_Concrete.StepLeft / Land_*.StepLeft, gd-sounds-ref.js), flaring
// (.player-sound-max: 3 px white, 0.5 s) on a landing; Nuke's floors cross-fade (Map__Level--Animate-FadeIn 0.25 s /
// FadeOut 0.5 s); and the rest of CS2's options: force square (cl_radar_square_always: 290 px square, the whole map),
// alternate zoom and its toggle key (cl_radar_scale_alternate), dynamic zoom (cl_radar_scale_dynamic), icon size
// (cl_radar_icon_scale_min), background opacity / blur / additive map (cl_hud_radar_*).
import { ARENA_MAPS, mapBoxes } from './arena-maps.js';
import { ARENA } from './facility-layout.js';
import { clearView, smokeHides } from './arena-nades.js';   // (spotted through smoke unless it hides all of him — head, chest, knees: the rule the screen draws and the models' hiding use)
import * as NADE_RULES from './arena-nades.js';   // (decoyBlip, read when there: see the decoy dots below)
import { weaponById, EYE } from './weapons-data.js';
import { isQuiet } from './sound-bank.js';
import { REF } from './gd-sounds-ref.js';   // (b13 radar: CS2's sound events' distance curves — how far each of your sounds is heard)
import { radarImage, locationOf, cs2Picture, cs2RadarIndex } from './gd-radar-art.js';
import { loadRadarPrefs, saveRadarPrefs, cleanRadarPrefs } from './gd-radar-prefs.js';
import { hostNow } from './host-clock.js'; import { liveBomb } from './gd-bomb-rules.js';   // (b15 bombtick: the planted bomb stays on the radar while it ticks after the round's end)   // (who is dead, when a decoy fires: the host's clock)
import { loadHudPrefs, PLAYER_LETTERS } from './gd-hud-prefs.js';   // (v53 stage 4: CS2's colour-blind letters over the player colours)
import { gdPresetNow } from './gd-preset.js';   // (v53 stage 6: the radar redrawn 15× a second on Low / Very Low — radarHz)
import { shotsSince } from './gd-weapon-modes.js'; import { stepAudible } from './gd-step-state.js';   // (1.9.2 silent walk: your step ring from your movement's own state)

const key = n => String(n || 'Engineer').trim().toLowerCase().slice(0, 40) || 'engineer';
// v53 stage 6 — the radar's text (A / B over the sites, team mates' numbers or letters) drawn from small pictures made once
// per string on canvases of their own, never in the document: a canvas font set on the radar's own (on-page) canvas made
// Chrome bring the page's style up to date mid-frame (batch B's profile: ~1.2 ms a frame at 4× CPU). GLYPH_S: the pictures'
// pixels per font pixel (the radar draws a font pixel at ≤ 3 device pixels — sharp at every size).
const GLYPH_S = 6, GLYPHS = new Map();
function glyph(text, px, weight, fill, stroke = null, lw = 0) {
  const k = text + (stroke ? '#s' : '#f') + px; let c = GLYPHS.get(k); if (c) return c;
  const font = weight + ' ' + px + 'px system-ui, sans-serif', w = Math.ceil(px * .9 * Math.max(1, text.length) + lw * 2 + 4), h = Math.ceil(px * 1.5 + lw * 2);
  c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w * GLYPH_S, h * GLYPH_S) : globalThis.document?.createElement('canvas'); if (!c) return null;
  if (!(globalThis.OffscreenCanvas && c instanceof OffscreenCanvas)) { c.width = w * GLYPH_S; c.height = h * GLYPH_S; }
  const g = c.getContext('2d'); if (!g) return null; g.scale(GLYPH_S, GLYPH_S); g.translate(w / 2, h / 2); g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
  if (stroke) { g.lineWidth = lw; g.strokeStyle = stroke; g.lineJoin = 'round'; g.strokeText(text, 0, 0); } g.fillStyle = fill; g.fillText(text, 0, 0);
  c.w = w; c.h = h; GLYPHS.set(k, c); return c;
}
const DUCK_EYE = 46 * 2.54 / 16.5;   // CS2's crouched eye, 46 HU (the feet of a crouched pose without fy)
const FLOOR = 15;   // FLOOR: eye heights this far apart (game units, ~100 Hammer units) are different floors
// CS2's player colours in slot order (cl_color 0–4: yellow, purple, green, blue, orange), per side, by the host's join
// order (the order of d.teams, the same on every client). ENEMY: the red of a spotted enemy — b13 radar: CS2's own
// hudradar.vcss .PI_Color_Enemy #ff1919 (FILES; v51's #ff4040 before — the decoy-dot tests count fills of this colour).
// v53 stage 4: CS2's own values (csgostyles.vcss @define color-player-yellow rgb(248,246,45), -purple rgb(192,54,153),
// -green rgb(29,162,132), -blue rgb(136,206,245), -orange rgb(255,155,37)) — v52's were close guesses.
export const TEAM_COLORS = Object.freeze(['#f8f62d', '#c03699', '#1da284', '#88cef5', '#ff9b25']); const ENEMY = '#ff1919', NUMS = ['1', '2', '3', '4', '5'];
const MATE_GL = [[], []];   // (v53 stage 6: a team mate's glyph picture per slot — [0] numbers, [1] colour-blind letters — looked up by index each frame, no string built)
let LETTERS = !!loadHudPrefs().letters; globalThis.addEventListener?.('gd-hud-prefs', e => { LETTERS = !!e.detail?.letters; });   // (Settings → HUD → letters: CS2's cl_teammate_colors_show 2)
// How much of the map the radar shows: ZOOM_K / zoom of the overview picture's width (CS2's cl_radar_scale zooms its
// overview: 0.7, the default, shows half of it; 0.25 all of it and a margin; 1 about a third). A built-in map's
// "overview" is its size plus 10 %.
export const ZOOM_K = .35;
// The radar panel's size: about a quarter of the game view's height at "Radar HUD size" 1 (CS2's cl_hud_radar_scale 1),
// 150–270 CSS px, times that size. The game view is the area package A's black bars leave (--gd-view-h, when set), else
// the window. Published on the page as --gd-radar-h so what sits under the radar (the lobby) can follow it.
// v53 stage 4: CS2's round radar, 250 px at 1080 p (hudradar.vcss Radar_VisSize_Round) × the HUD scale (--gd-u, gd-hud.js)
// × "Radar HUD size" — the user's CS2 picture: a 0.229-of-the-height circle centred at (0.078, 0.135) of the screen.
export const radarSizeCSS = size => `calc(250 * var(--gd-u, calc(var(--gd-view-h, 100vh) / 1080)) * ${+size || 1})`;
// Your view cone: half of CS2's horizontal field of view at 16:9 (fov 90 at 4:3 → 106°).
const CONE = 53 * Math.PI / 180;
// SPOT_CONE (off): spotting only inside an eye's view — within VIEW_COS of where it looks (65°: the 16:9 screen's
// half-width at CS2's fov 90 is 53°, plus a margin). Off, eyes see all round as before: CS2's spotting cone is not in its
// data files, so it would be a guess (inView stays for when it is confirmed). LINGER: how long a lost enemy stays at his
// last known spot (ms).
const SPEC_CT = '#1ed2ff', SPEC_T = '#ffdd23';   // (b12 review: CS2's hudradar.vcss .PI_Color_CT / .PI_Color_T — a spectator's radar, FILES)
const SPOT_CONE = false, VIEW_COS = Math.cos(65 * Math.PI / 180), LINGER = 2000, HEARD_SHOW = 600;   // (HEARD_SHOW: an enemy heard firing flashes as a full dot this long — the host's HEARD_MS, gd-radar-spot.js)
// CT_BOMB_SPOTTED (off): the planted bomb on a CT's radar only once a CT has had sight of it (CS:GO's C4 "spotted" flag,
// NOT checked against CS2). Off = v51: every CT sees the planted bomb at once (the plant banner names no site, so hiding
// it changes round information). createRadar's ctBombSpotted turns it on (tests), until the CS2 rule is confirmed.
const CT_BOMB_SPOTTED = false;
// A shut door / whole breakable (not glass) crossing a→b? Live boxes (arena-maps.js movers: off while open or broken).
function moverStops(movers, ax, ay, az, bx, by, bz) {
  if (!movers) return false; const dx = bx - ax, dy = by - ay, dz = bz - az;
  for (let i = 0; i < movers.length; i++) { const b = movers[i]; if (b.off || b.mat === 'glass') continue; let t0 = 0, t1 = 1, ok = true;
    for (let a = 0; a < 3 && ok; a++) { const p = a === 0 ? ax : a === 1 ? ay : az, d = a === 0 ? dx : a === 1 ? dy : dz, lo = a === 0 ? b.minX : a === 1 ? b.y0 : b.minZ, hi = a === 0 ? b.maxX : a === 1 ? b.y1 : b.maxZ;
      if (Math.abs(d) < 1e-12) { if (p <= lo || p >= hi) ok = false; continue; } let u = (lo - p) / d, v = (hi - p) / d; if (u > v) { const s = u; u = v; v = s; } if (u > t0) t0 = u; if (v < t1) t1 = v; if (t0 >= t1) ok = false; }
    if (ok) return true; }
  return false; }
// One line of sight a→b through the map (no smoke): CS2 map files by CS2's triangles that stop sight (boxes.nadeMesh,
// sightOnly — glass, fences and grenade clips let it through, as the flash's light: arena-nades.js lightTo); built maps
// with a nav and no mesh by its sight columns; either way the live doors and breakables on top (moverStops).
function lineSees(m, boxes, ax, ay, az, bx, by, bz, cx, cz) {
  const N = boxes?.nadeMesh; if (N) { if (N.blocked(ax, ay, az, bx, by, bz, true)) return false; } else if (!m.nav.sight(ax - cx, ay, az - cz, bx - cx, by, bz - cz)) return false;
  return !moverStops(boxes?.movers, ax, ay, az, bx, by, bz); }
// Can an eye at e see the enemy whose eye is at o (feet ofy, crouched ocr)? (the radar's spotting rule, GDUI-04) Map files
// and nav maps: a 3D line to his eye, else to his chest; classic maps: the boxes at eye height (clearView). Smoke that
// hides all of him (head, chest, knees — smokeHides, the rule the screen draws) blocks either way.
export function radarSight(m, boxes, game, ex, ey, ez, ox, oy, oz, ofy, ocr, now, cx = ARENA.cx, cz = ARENA.cz) {
  if (!m.nav && !boxes?.nadeMesh) return clearView(game, boxes, ex, ez, ox, oz, 8, now);
  if (!lineSees(m, boxes, ex, ey, ez, ox, oy, oz, cx, cz) && !lineSees(m, boxes, ex, ey, ez, ox, ofy + (oy - ofy) * .55, oz, cx, cz)) return false;
  return !smokeHides(game, ex, ey, ez, ox, ofy, oz, ocr, now); }
// Is (x, z) inside the view of an eye at (ex, ez) looking along yaw (camera forward = (−sin yaw, −cos yaw))? No yaw: yes.
export const inView = (ex, ez, yaw, x, z) => { if (!SPOT_CONE || !Number.isFinite(yaw)) return true; const dx = x - ex, dz = z - ez, d = Math.hypot(dx, dz); return d < 1 || (-Math.sin(yaw) * dx - Math.cos(yaw) * dz) / d >= VIEW_COS; };
export function createRadar({ world, lan, name, yaw, where, active, speed = () => 0, pings = () => [], radio = () => [], noise = () => null, colorOfName = null, boxes: liveBoxes = null, ctBombSpotted = CT_BOMB_SPOTTED }) {
  // CS2's HUD radar: a square panel top left (inside the game view: package A's --gd-view-left / --gd-view-top when its
  // black bars are on), the map over a dark see-through backing, a thin light rim; the place name at its foot. Its size
  // is "Radar HUD size" (--gd-radar-h, set from the options); Tab's big map sits beside the scoreboard.
  // (b13: CS2's rim — .Radar__Round--BorderClass 1 px solid white at full opacity; the square one has none: #Radar__Square--Border collapsed, FILES)
  const css = document.createElement('style'); css.textContent = `#gd-radar{position:fixed;left:calc(var(--gd-view-left, 0px) + 25 * var(--gd-u, calc(var(--gd-view-h, 100vh) / 1080)));top:calc(var(--gd-view-top, 0px) + 21 * var(--gd-u, calc(var(--gd-view-h, 100vh) / 1080)));z-index:36;width:var(--rs);height:var(--rs);pointer-events:none;--rs:var(--gd-radar-h, min(210px,26vh))}#gd-radar[hidden]{display:none}#gd-radar>.clipc{position:absolute;inset:0;border-radius:50%;overflow:hidden;background:rgba(0,0,0,calc(.627 * var(--gd-rbg, 1)));box-shadow:inset 0 0 0 1px #fff}#gd-radar.blur>.clipc{-webkit-backdrop-filter:blur(5px);backdrop-filter:blur(5px)}#gd-radar.sq{--rs:calc(var(--gd-radar-h, min(210px,26vh)) * 1.16)}#gd-radar.sq>.clipc{border-radius:0;box-shadow:none}#gd-radar.add .map{mix-blend-mode:plus-lighter}#gd-radar .map>*{transition:opacity .25s linear}#gd-radar .map>.out{transition:opacity .5s linear}#gd-radar.big{--rs:min(60vh,36vw,620px);z-index:47}#gd-radar.big>.clipc{border-radius:3px;background:rgba(6,9,11,.86);box-shadow:inset 0 0 0 1px #ffffff5c}body.gd-mapopen #ar-board{padding-left:calc(min(60vh,36vw,620px) + 30px);box-sizing:border-box}body.gd-mapopen #ar-board>div{width:min(1040px,calc(100vw - min(60vh,36vw,620px) - 54px))}#gd-radar .map{position:absolute;left:0;top:0;transform-origin:0 0;will-change:transform}#gd-radar .map canvas,#gd-radar .map img{display:block;max-width:none}#gd-radar .map.cs2{opacity:.95}#gd-radar .clipc>canvas{position:absolute;inset:0;width:100%;height:100%;display:block}#gd-radar small{position:absolute;left:0;right:0;top:calc(100% + 3px);text-align:center;font:800 11px system-ui;color:#eef3f4;letter-spacing:.08em;text-shadow:0 1px 2px #000,0 0 4px #000}`;
  (document.head || document.body).append?.(css);
  document.body.insertAdjacentHTML('beforeend', '<div id="gd-radar" hidden><div class="clipc"><div class="map"></div><canvas width="420" height="420"></canvas></div><small></small></div>');
  const el = document.getElementById('gd-radar'), mapEl = el.querySelector('.map'), cv = el.querySelector('canvas'), x = cv.getContext('2d'), label = el.querySelector('small');
  cs2RadarIndex();   /* (the CS2 export's index asked for at once: in by the time a map loads) */
  let prefs = loadRadarPrefs();   // CS2's radar options (gd-radar-prefs.js), replaced whenever Settings saves them
  // imgKind: 'cs2' (CS2's overview picture) or 'own' (gd-radar-art.js); mox / moz: the picture px of the map's corner
  // (0 for the built-in picture); ovUnits: the overview's width in game units (the zoom's yardstick); lowerFeet: the feet
  // height under which the lower picture shows (null: one floor); sites: the bomb sites' letters to draw (CS2's picture
  // has none, the built-in one draws its own).
  const BOUNDS = new WeakMap(); let fb = { x0: 0, z0: 0, x1: 0, z1: 0 };   // (fb: the current map's walkable bounds, floorBounds)
  let img = null, imgLow = null, imgMap = null, imgObj = null, imgLayer = null, imgKind = null, mox = 0, moz = 0, ovUnits = 1, lowerFeet = null, sites = [], waitMap = null, waitAt = 0, boxMap = null, boxes = [], scale = 1, at = 0, big = false; const seen = new Map(), lastShots = new Map(), why = new Map();
  const slot = new Map(), sideN = { t: 0, ct: 0 };   // (key → colour slot 0–4 on his side, from d.teams' order: reused, 15× a second)
  // Last known places (GDUI-05): key → { x, y, z, at, live } — where he was when last seen or heard (at: when), live: seen
  // at the latest 15 Hz look (then drawn where he is now). Reused records; cleared on a new round, side, map or match.
  const known = new Map(), spPrev = new Map(); let hostSpot = false; const HOST_EYE = { x: NaN, z: NaN };   // (hostSpot: the host sends 'sp' — its word decides who is spotted; spPrev: each enemy's last 'sp')
  let eRound = null, eTeam = null, eMap = null, eMatch = null, eStart = null, bombSpot = null;
  const drawn = []; let nd = 0, drawAt = -1e9;   // (drawAt: the last redraw, radarHz)   // (enemy dots drawn this frame, for tests: reused records { k, x, z, live })
  const eyes = []; let ne = 0;   // (the eyes that spot, rebuilt 15× a second into reused records { x, y, z, yaw })
  // The map picture (CS-overview style, gd-radar-art.js), drawn once per map, sits under the dots as its own layer:
  // each frame only its transform changes (moved and turned by the compositor, never repainted), so the rotating
  // radar turns as smoothly as the view. layer: null, or 'lower' (Nuke's lower level, while you are down there). Both
  // floors are drawn together when the map comes in (behind the loading card: GDUI-12) and stacked; a floor change only
  // shows the other one.
  // v52: CS2's own picture (decoded, gd-radar-art.js cs2Picture) is placed by CS2's overview data: the same map → picture
  // transform as the built-in one plus the corner offset (mox, moz), so every dot below lines up with it unchanged.
  function drawMap(id, kind = 'own', pic = null) { const m = ARENA_MAPS[id];
    if (kind === 'cs2') { img = pic.img; imgLow = pic.imgLow || null; scale = pic.fit.scale; mox = pic.fit.ox; moz = pic.fit.oz; ovUnits = (img.naturalWidth || img.width || pic.fit.res) / scale; lowerFeet = imgLow ? pic.fit.lowerFeet : null;
      sites = Object.entries(m.sites || {}).map(([L, s]) => { const gy = m.siteGoals?.[L]?.[2] ?? m.nav?.floorAt?.(s[0], s[1]); return { L, x: s[0], z: s[1], low: lowerFeet === null || !Number.isFinite(gy) ? null : gy < lowerFeet }; }); }   /* (Nuke: each letter on its own floor's picture — B's under A) */
    else { const r = radarImage(m, id, 2, null), lo = m.grid?.lower ? radarImage(m, id, 2, 'lower') : null; img = r.canvas; imgLow = lo?.canvas || null; scale = r.scale; mox = moz = 0; ovUnits = Math.max(m.size[0], m.size[1]) * 1.1; lowerFeet = imgLow ? m.grid.lowerY : null; sites = []; }
    imgMap = id; imgObj = m; imgKind = kind; mapEl.classList?.toggle('cs2', kind === 'cs2'); fb = floorBounds(m);
    for (const c of [img, imgLow]) if (c) { c.style.width = (c.naturalWidth || c.width) + 'px'; c.style.height = (c.naturalHeight || c.height) + 'px'; c.style.position = 'absolute'; c.style.left = c.style.top = '0'; c.style.visibility = ''; }
    if (imgLow) mapEl.replaceChildren(img, imgLow); else mapEl.replaceChildren(img); imgLayer = undefined; showLayer(null); }
  // The walkable part of the map (map coordinates from its centre: x0, z0, x1, z1), worked out once per map from its floor
  // cells: a CS2 map file's grid reaches far past what anyone walks (sky, roofs), so the big map frames this, and best
  // fit holds this against the radar's edges. Maps without cells: their whole size.
  function floorBounds(m) { let b = BOUNDS.get(m); if (b) return b; const [w, d] = m.size, G = m.grid; b = { x0: -w / 2, z0: -d / 2, x1: w / 2, z1: d / 2 };
    if (G?.cells && G.cols && G.cell) { let c0 = Infinity, c1 = -1, r0 = Infinity, r1 = -1; for (let r = 0; r < G.rows; r++) for (let c = 0; c < G.cols; c++) if (G.cells[r * G.cols + c] === 1) { if (c < c0) c0 = c; if (c > c1) c1 = c; if (r < r0) r0 = r; if (r > r1) r1 = r; }
      if (c1 >= 0) b = { x0: -w / 2 + c0 * G.cell, z0: -d / 2 + r0 * G.cell, x1: -w / 2 + (c1 + 1) * G.cell, z1: -d / 2 + (r1 + 1) * G.cell }; }
    BOUNDS.set(m, b); return b; }
  function showLayer(layer) { if (imgLayer === layer) return; const first = imgLayer === undefined; imgLayer = layer; if (imgLow) { const low = layer === 'lower', on = low ? imgLow : img, off = low ? img : imgLow, tok = ++fadeTok;   /* (CS2: the new floor fades in over 0.25 s, the old one out over 0.5 s — Map__Level--Animate-FadeIn / -FadeOut) */
    on.classList?.remove('out'); on.style.visibility = ''; on.style.opacity = '1'; off.classList?.add('out'); off.style.opacity = '0'; if (first) off.style.visibility = 'hidden'; else setTimeout(() => { if (tok === fadeTok) off.style.visibility = 'hidden'; }, 520); } }
  let fadeTok = 0;
  // Which picture the map gets: CS2's once decoded; while it decodes with the radar hidden (a map loading), nothing new
  // for up to 4 s; otherwise (no export, not a CS2 map file, the radar shown before it is ready) the built-in one —
  // swapped for CS2's the next time the radar is hidden or between rounds (warmup, freeze, round over), never mid-round.
  function picture(A, m, on, calm) { const pic = cs2Picture(m, A.map), same = imgMap === A.map && imgObj === m;
    if (pic?.state === 'ready') { if (!same || (imgKind !== 'cs2' && (!on || calm))) drawMap(A.map, 'cs2', pic); return; }
    if (same) return; if (pic && !on) { const t = performance.now(); if (waitMap !== m) { waitMap = m; waitAt = t; } if (t - waitAt < 4000) return; }
    drawMap(A.map, 'own'); }
  let cssW = 0; const sized = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => { cssW = el.clientWidth; }) : null; sized?.observe(el);   // (the radar's size on screen: read on resize, not every frame)
  // Options applied live: the size published for the panel (and what sits under it), the next frame re-reads its size.
  const applyPrefs = () => { document.documentElement?.style?.setProperty?.('--gd-radar-h', radarSizeCSS(prefs.size)); el.style?.setProperty?.('--gd-rbg', String(prefs.bgAlpha)); el.classList?.toggle('sq', !!prefs.square); el.classList?.toggle('add', !!prefs.additive); blurNow = null; cssW = 0; at = 0; if (big && !prefs.squareTab) expand(false); };
  let blurNow = null, altZoom = false, dynView = 0;   // (blurNow: the backing blur as applied — CS2's world blur, on High and Ultra only: a see-through blur costs every frame on a small GPU; altZoom: the "Toggle Radar Zoom" key's state, this session; dynView: dynamic zoom's eased view)
  globalThis.addEventListener?.('gd-radar-prefs', e => { prefs = cleanRadarPrefs(e.detail || loadRadarPrefs()); applyPrefs(); });
  // Hold Tab (with the scoreboard): the whole map, north up, at a large size — when "Toggle radar shape with scoreboard" is on.
  function expand(on) { on = !!on && prefs.squareTab; if (on === big) return; big = on; el.classList.toggle('big', on); document.body.classList.toggle('gd-mapopen', on); at = 0; cssW = 0; }   // Tab: the map sits beside the scoreboard, never over it. cssW = 0: the next frame reads the new size itself (the ResizeObserver reports only after that frame's rAF — one frame drawn at the old scale: GDUI-15)
  // The dots' canvas at the screen's own pixels (its CSS size × devicePixelRatio, remade only when either changes): sharp
  // icons at display scaling 1–2. Icon sizes below are in "radar units" — 0.5 CSS px each, the old 420-px canvas over a
  // 210-px radar — times ICON (a little larger than before: legible on a laptop's 187-px radar at 720p).
  const ICON = 1.3; let W = cv.width, R = W / 2, q = 1, cvCss = 0, cvDpr = 0, bombShownNow = false;
  const isFoe = (G, me, other) => { const t = G.combat?.d?.teams; return !t || !t[me] || t[other] !== t[me]; };
  const byKeys = new Map(), byKey = n => { let k = byKeys.get(n); if (k === undefined) { if (byKeys.size > 64) byKeys.clear(); k = key(n); byKeys.set(n, k); } return k; };   // (a grenade's thrower → key, remembered: nothing made per frame)
  // Everyone we know of, refreshed every frame into reused records: { k, x, y, z, yaw, dead, shot, weapon }.
  const people = []; let np = 0, selfShot, selfWeapon = null;   // (selfShot / selfWeapon: your own pose's shot count and gun — your noise ring)
  // Per-frame drawing state (the map's place on the canvas) and helpers that read it: nothing allocated per frame.
  // (lmx, lmz: the picture point at the panel's centre this frame; T0, T1, T4, T5: the map layer's matrix as last written)
  let k = 1, ang = 0, mw = 0, md = 0, mcx = 0, mcz = 0, py = EYE, lmx = 0, lmz = 0, view = 1, T0 = NaN, T1 = NaN, T4 = NaN, T5 = NaN;
  const mapX = wx => (wx - mcx + mw / 2) * scale + mox, mapZ = wz => (wz - mcz + md / 2) * scale + moz;
  const fit = (v, lo, hi, h) => hi - lo <= 2 * h ? (lo + hi) / 2 : Math.min(hi - h, Math.max(lo + h, v));   // (best fit: the view kept inside the map's bounds)
  const colorOf = kk => TEAM_COLORS[slot.get(kk) ?? 0];
  // rel: +1 a floor above you, −1 below (a small ▲ / ▼ beside the dot, the dot a little faded), 0 your floor. alpha: a
  // last known place (faded, dashed ring).
  const dot = (wx, wz, color, r = 5, ring = null, rel = 0, alpha = 1) => { x.save(); x.translate(mapX(wx), mapZ(wz)); x.scale(q / k, q / k); x.globalAlpha = rel ? .7 * alpha : alpha; x.beginPath(); x.arc(0, 0, r, 0, Math.PI * 2); x.fillStyle = color; x.fill(); if (ring) { x.lineWidth = 2; x.strokeStyle = ring; if (alpha < 1) x.setLineDash(LKP_DASH); x.stroke(); if (alpha < 1) x.setLineDash(NO_DASH); }
    if (rel) { x.rotate(-ang); relMark(r, rel); } x.restore(); };
  // CS2's PI_Above / PI_Below (hudradar.vcss: 13 × 7 px, wash #CCCCCC, opacity 0.65, 8 px off the dot): a chevron over a
  // player on a floor above you, under one below. Drawn upright in the dot's frame (already scaled to radar units).
  const relMark = (r, rel) => { x.globalAlpha = .65; const rs = sprite(rel > 0 ? 'radar_above' : 'radar_below', '#cccccc'); if (rs) { blit(rs, 0, (rel > 0 ? 8 : -8) * PXU); return; } const s = rel > 0 ? -1 : 1, y0 = s * (r + 2.5), y1 = s * (r + 8); x.beginPath(); x.moveTo(-6, y0); x.lineTo(0, y1); x.lineTo(6, y0); x.closePath(); x.fillStyle = '#cccccc'; x.fill(); x.lineWidth = 1; x.strokeStyle = '#000'; x.stroke(); };
  const LKP_DASH = [3, 2], NO_DASH = [];
  // (b13 radar) A spotted enemy: CS2's red diamond (icon-enemy-on-map, .PI_EnemyOnMap 13 px at 0.95), upright; ours the same shape.
  const enemy = (wx, wz, rel = 0, alpha = 1) => { nEnemy++; const s = sprite('radar_enemy', ENEMY); x.save(); x.translate(mapX(wx), mapZ(wz)); x.scale(q / k, q / k); x.rotate(-ang); x.globalAlpha = (rel ? .7 : 1) * alpha;
    if (s) { x.globalAlpha *= .95; blit(s); } else { x.beginPath(); x.moveTo(0, -8); x.lineTo(8, 0); x.lineTo(0, 8); x.lineTo(-8, 0); x.closePath(); x.fillStyle = ENEMY; x.fill(); x.lineWidth = 1.5; x.strokeStyle = '#810000'; x.stroke(); }
    if (rel) relMark(6.5, rel); x.restore(); };
  const relOf = o => { const dy = (o.y ?? EYE) - py; return dy > FLOOR ? 1 : dy < -FLOOR ? -1 : 0; };
  // You (or who you watch): CS2's arrow in your colour, white-rimmed, with a faint view cone ahead.
  const arrow = (wx, wz, yw, color) => { const ds = sprite('radar_onmap', color), dr = sprite('radar_dir', '#ffffff');
    if (ds && dr) { const vs = sprite('radar_view', '#ffffff'); x.save(); x.translate(mapX(wx), mapZ(wz)); x.rotate(-yw); x.scale(q / k, q / k); if (vs) { x.globalAlpha = .08; blit(vs, 0, -30 * PXU); x.globalAlpha = 1; } blit(dr, 0, -9 * PXU); blit(ds); x.restore(); return; }   /* (b13: CS2's own — the view cone, the facing arrow, the dot in your colour) */
    x.save(); x.translate(mapX(wx), mapZ(wz)); x.rotate(-yw); x.scale(q / k, q / k); x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, 34, -Math.PI / 2 - CONE, -Math.PI / 2 + CONE); x.closePath(); x.fillStyle = 'rgba(255,255,255,.11)'; x.fill();
    x.beginPath(); x.moveTo(0, -11); x.lineTo(7.5, 7.5); x.lineTo(0, 3.5); x.lineTo(-7.5, 7.5); x.closePath(); x.fillStyle = color; x.fill(); x.lineWidth = 1.6; x.strokeStyle = '#fff'; x.stroke(); x.restore(); };
  // A team mate: his colour, a black rim, a tick the way he faces, his number on the big map, a C4 beside the carrier.
  const mate = (o, color, n, carrier, rel) => { const ms = sprite('radar_onmap', color), md = ms && sprite('radar_dir', '#ffffff');
    if (md) { x.save(); x.translate(mapX(o.x), mapZ(o.z)); x.scale(q / k, q / k); x.globalAlpha = rel ? .7 : 1; x.save(); x.rotate(-(o.yaw || 0)); blit(md, 0, -9 * PXU); x.restore(); x.rotate(-ang); blit(ms); if (rel) { relMark(6.5, rel); x.globalAlpha = .7; } }   /* (b13: CS2's dot washed in his colour, its facing arrow) */
    else { dot(o.x, o.z, color, 5.5, '#000', rel); x.save(); x.translate(mapX(o.x), mapZ(o.z)); x.scale(q / k, q / k); const fx = -Math.sin(o.yaw || 0), fz = -Math.cos(o.yaw || 0);
    x.beginPath(); x.moveTo(fx * 6.5, fz * 6.5); x.lineTo(fx * 11, fz * 11); x.lineWidth = 2.2; x.strokeStyle = color; x.stroke(); x.rotate(-ang); }
    if (LETTERS || (big && n)) { const si = NUMS.indexOf(n), row = LETTERS ? MATE_GL[1] : MATE_GL[0]; let gl = si >= 0 ? row[si] : null; if (gl === undefined || gl === null) { gl = glyph(LETTERS ? PLAYER_LETTERS[si] || '' : n, ms ? 10 : 7, 800, '#000'); if (si >= 0) row[si] = gl; } if (gl) x.drawImage(gl, -gl.w / 2, .5 - gl.h / 2, gl.w, gl.h); }   /* (colour-blind letters: Y P G B O; else the number on the big map — cached pictures, see glyph; MATE_GL: per slot, so the draw path builds no key) */
    if (carrier) { if (c4Img?.complete && c4Img.naturalWidth) x.drawImage(c4Img, 9 - 8 * PXU / 2, -7 - 6 * PXU / 2, 8 * PXU, 6 * PXU); else c4At(9, -7, '#ff4a2a'); } x.restore(); };
  const c4At = (ox, oy, fill) => { x.fillStyle = fill; x.fillRect(ox - 5.5, oy - 3.5, 11, 7); x.lineWidth = 1.4; x.strokeStyle = '#000'; x.strokeRect(ox - 5.5, oy - 3.5, 11, 7); x.fillStyle = '#000'; x.fillRect(ox - 3, oy - 1.4, 6, 1.6); };
  const c4 = (wx, wz, fill) => { x.save(); x.translate(mapX(wx), mapZ(wz)); x.scale(q / k, q / k); x.rotate(-ang); c4At(0, 0, fill); x.restore(); };   // (the bomb, upright: dropped, planted)
  // v53 stage 4 (Addendum 8) — CS2's radar bomb marks (hudradar.vcss, the user's install): a DROPPED bomb gets the C4 icon
  // (#CreateBombPack 16 × 12 px) inside a ring that grows and fades every 0.75 s (#DroppedBomb: 110 px, 2 px #880000,
  // DroppedBomb--Animate: scale 0.01 → 0.1 (20 %) → 0.25 (50 %) → 0.4 (75 %) → 0.6, opacity 1, 1, 1, 0.5, 0); the
  // PLANTED bomb its icon (#BombPlantedIcon 24 px) blinking (RadarBombPlantPulse 0.65 s: opacity 0.1 → 0.6 → 0.8 → 0.6)
  // inside the same ring at 70 px in #D10000 (#PlantedBomb), with CS2's red glow pulsing on it (.PlantedBombAnimateRed,
  // 0.65 s: img-shadow 1 px blur, strength 1 → 2 → 3 → 2 → 1, #71060666 → #af0707AA → #d50808EE); the icon fits its 24 × 24
  // box keeping its shape (panorama's default image scaling: the 55 × 39 c4_sml is drawn 24 × 17). The carrier's C4
  // rides beside his dot (and your own arrow).
  // Who sees what: Terrorists always see the carrier, a dropped bomb and the planted bomb; Counter-Terrorists see a
  // dropped bomb only while one of them has a line of sight to it (CS2's spotted rule), the planted one by ctBombSpotted.
  // CS2's icons (c4_sml, bomb_c4) when the host imported them (tools/import-cs2-hud.mjs → user-assets/icons/hud/hud.json),
  // else our C4. Px → radar units: one unit is 0.65 CSS px on CS2's 250 px radar (q above), so 1 CS2 px = 1.54 units.
  const PXU = 1 / .65, BOMB = { carrier: null, dropped: false, dx: 0, dz: 0, ring: 0, planted: false, lit: 0, ctSees: false, glow: null };
  let c4Img = null, c4PlantImg = null;
  // (b13 radar) CS2's radar pictures by name, and their size in CS2 px [w, h, img-shadow colour, its strength] (hudradar.vcss).
  const ICO = {}, SPR = new Map(), SPR_S = 4, SPR_SZ = { radar_onmap: [11, 11, '#000000aa', 1], radar_enemy: [13, 13, '#810000', 1], radar_enemy_ghost: [9, 15], radar_death: [19, 19], radar_dir: [10, 14],
    radar_above: [13, 7], radar_below: [13, 7], radar_view: [128, 64], radar_defuser: [24, 24], radar_speaking: [18, 18], radar_zone_a: [24, 38, '#111111', 2], radar_zone_b: [23, 38, '#111111', 2] };
  let rS = 0, rO = 0; const ringAt = ph => { if (ph < .2) { rS = .01 + ph / .2 * .09; rO = 1; } else if (ph < .5) { rS = .1 + (ph - .2) / .3 * .15; rO = 1; } else if (ph < .75) { rS = .25 + (ph - .5) / .25 * .15; rO = 1 - (ph - .5) / .25 * .5; } else { rS = .4 + (ph - .75) / .25 * .2; rO = .5 - (ph - .75) / .25 * .5; } };   // (DroppedBomb--Animate, linear; into rS / rO: nothing made per frame)
  const pulseAt = ph => ph < .25 ? .1 + ph / .25 * .5 : ph < .5 ? .6 + (ph - .25) / .25 * .2 : ph < .75 ? .8 - (ph - .5) / .25 * .2 : .6 - (ph - .75) / .25 * .5;   // (RadarBombPlantPulse--Animate, back to 0.1)
  // The red glow's colour per step of its pulse (PlantedBombAnimateRed keyframes, linear between them): a table of 17
  // strings made once — a frame only picks one (nothing made per frame).
  const GLOW = []; { const K = [[0x71, 0x06, 0x06, 0x66, 1], [0xaf, 0x07, 0x07, 0xaa, 2], [0xd5, 0x08, 0x08, 0xee, 3], [0xaf, 0x07, 0x07, 0xaa, 2], [0x71, 0x06, 0x06, 0x66, 1]];
    for (let i = 0; i <= 16; i++) { const t = i / 16 * 4, a = Math.min(3, Math.floor(t)), f = t - a, A = K[a], B = K[a + 1], m = j => A[j] + (B[j] - A[j]) * f; GLOW.push({ c: `rgba(${m(0) | 0},${m(1) | 0},${m(2) | 0},${(m(3) / 255).toFixed(3)})`, s: m(4) }); } }
  const glowAt = ph => GLOW[Math.round(((ph % 1) + 1) % 1 * 16)];
  // fit: keep the picture's shape inside the w × h box (CS2's planted icon); else stretched to w × h (the 16 × 12 pack).
  const bombIcon = (wx, wz, img, w, h, fill, alpha, ox = 0, oy = 0, fit = false, glow = null) => { x.save(); x.translate(mapX(wx), mapZ(wz)); x.scale(q / k, q / k); x.rotate(-ang); x.globalAlpha = alpha;
    if (glow) { x.shadowColor = glow.c; x.shadowBlur = (1 + glow.s) * PXU * q / k; }   // (img-shadow: 1 px blur widened by its strength)
    if (img?.complete && img.naturalWidth) { let dw = w, dh = h; if (fit) { const r = img.naturalWidth / img.naturalHeight; if (r >= w / h) dh = w / r; else dw = h * r; } x.drawImage(img, ox - dw * PXU / 2, oy - dh * PXU / 2, dw * PXU, dh * PXU); if (glow) x.drawImage(img, ox - dw * PXU / 2, oy - dh * PXU / 2, dw * PXU, dh * PXU); } else c4At(ox, oy, fill); x.restore(); };
  const bombRing = (wx, wz, size, color, ph) => { ringAt(ph); const sc = rS, op = rO; if (op <= 0) return; x.save(); x.translate(mapX(wx), mapZ(wz)); x.scale(q / k, q / k); x.globalAlpha = op; x.lineWidth = 2 * sc * PXU; x.strokeStyle = color; x.beginPath(); x.arc(0, 0, size / 2 * sc * PXU, 0, Math.PI * 2); x.stroke(); x.restore(); };
  if (typeof fetch === 'function' && typeof location !== 'undefined' && /^https?:$/.test(location.protocol) && typeof Image !== 'undefined') fetch('/user-assets/icons/hud/hud.json').then(r => r.ok ? r.json() : null).then(m => { const u = f => `/user-assets/icons/hud/${encodeURIComponent(f)}?h=${encodeURIComponent(m.hash || '')}`;
    if (m?.icons?.radar_c4) { c4Img = new Image(); c4Img.src = u(m.icons.radar_c4); } if (m?.icons?.radar_c4_planted || m?.icons?.radar_c4) { c4PlantImg = new Image(); c4PlantImg.src = u(m.icons.radar_c4_planted || m.icons.radar_c4); }
    for (const n in SPR_SZ) if (m?.icons?.[n]) { const im = new Image(); im.decoding = 'async'; im.src = u(m.icons[n]); ICO[n] = im; } }).catch(() => {});
  // b13 radar — CS2's own radar pictures (tools/import-cs2-hud.mjs radar_*: hudradar.vxml's images, FILES) with their
  // hudradar.vcss sizes, washes and shadows: team mates icon-on-map (.PI_OnMap 11 px, img-shadow 0 0 1px 1 #000000AA,
  // washed in the player's colour) with CS2's facing arrow (icon_direction_indicator, #DirectionArrow 10 × 14 px);
  // enemies icon-enemy-on-map (.PI_EnemyOnMap 13 px, opacity 0.95, img-shadow #810000, .PI_Color_Enemy #ff1919); the
  // lost-enemy ghost icon-enemy-ghost (.PI_Ghost 9 × 15 px, 0.8); a death map_death (.PI_Death 19 px); other floors
  // map_bomb_above / _below (.PI_Above / .PI_Below 13 × 7 px, #CCCCCC, 0.65, ±8 px); your view cone map_view_angle
  // (#ViewFrustrum 128 × 64 px, opacity 0.08, its point on you); the bomb sites icon-bomb-zone-a / -b (.BombZone: 6 % of
  // the map's height, opacity .7, wash #ffcc00, img-shadow 0 0 1px 2 #111111); the defuser icons-defuser (#Defuser 24
  // px); a speaking team mate map_speaking_onmap (#SpeakingOnMap 18 px, wash #78ff00). Each is washed and shadowed ONCE
  // into a small picture of its own (sprite) — a frame only copies pictures (no shadow blur, nothing made per frame).
  // Without the import: our own drawings of the same shapes (the code below each).
  const sprite = (n, wash) => { let byW = SPR.get(n); if (!byW) SPR.set(n, byW = new Map()); let c = byW.get(wash); if (c !== undefined) return c;
    const im = ICO[n]; if (!im || !im.complete || !im.naturalWidth) return null; const [w, h, sh, ss] = SPR_SZ[n], pad = sh ? 3 : 0, S = SPR_S;
    const mk = (a, b) => { const o = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(a, b) : document.createElement('canvas'); o.width = a; o.height = b; return o; };
    const t = mk(Math.ceil(w * S), Math.ceil(h * S)), g = t.getContext('2d'); if (!g) { byW.set(wash, null); return null; } g.drawImage(im, 0, 0, t.width, t.height);
    if (wash && wash !== '#ffffff') { g.globalCompositeOperation = 'multiply'; g.fillStyle = wash; g.fillRect(0, 0, t.width, t.height); g.globalCompositeOperation = 'destination-in'; g.drawImage(im, 0, 0, t.width, t.height); }   /* (panorama's wash-color: the picture times the colour, its own alpha kept) */
    c = mk(Math.ceil((w + pad * 2) * S), Math.ceil((h + pad * 2) * S)); const f = c.getContext('2d'); if (sh) { f.shadowColor = sh; f.shadowBlur = 1.5 * S; for (let i = 0; i < (ss || 1); i++) f.drawImage(t, pad * S, pad * S); f.shadowColor = 'transparent'; f.shadowBlur = 0; } f.drawImage(t, pad * S, pad * S);   /* (img-shadow 0 0 1px <strength>: the blur drawn <strength> times) */
    c.w = w + pad * 2; c.h = h + pad * 2; byW.set(wash, c); return c; };
  // A sprite centred at (ox, oy) in the current radar-unit frame (CS2 px × PXU), scaled by f.
  const blit = (c, ox = 0, oy = 0, f = 1) => { const w = c.w * PXU * f, h = c.h * PXU * f; x.drawImage(c, ox - w / 2, oy - h / 2, w, h); };
  const cross = (wx, wz, color, alpha) => { x.save(); x.translate(mapX(wx), mapZ(wz)); x.scale(q / k, q / k); x.rotate(-ang); x.globalAlpha = alpha; const xs = sprite('radar_death', color); if (xs) { blit(xs); x.restore(); return; } x.lineCap = 'round'; x.strokeStyle = '#000'; x.lineWidth = 4.2; for (let j = 0; j < 2; j++) { x.beginPath(); x.moveTo(-4.5, -4.5); x.lineTo(4.5, 4.5); x.moveTo(4.5, -4.5); x.lineTo(-4.5, 4.5); x.stroke(); x.strokeStyle = color; x.lineWidth = 2.2; } x.restore(); };   // (a death: CS2's ✕)
  // CS2's lost-enemy ghost (icon-enemy-ghost, .PI_Ghost: 9 × 15 px at opacity 0.8): a red "?" at his last known spot.
  const ghost = (wx, wz, alpha, rel) => { const gl = GHOST_GL ??= glyph('?', 13, 900, '#ff1919', 'rgba(0,0,0,.9)', 3); x.save(); x.translate(mapX(wx), mapZ(wz)); x.scale(q / k, q / k); x.globalAlpha = alpha; if (rel) { x.save(); x.rotate(-ang); relMark(5, rel); x.restore(); x.globalAlpha = alpha; } x.rotate(-ang); const gs = sprite('radar_enemy_ghost', '#ffffff'); if (gs) blit(gs); else if (gl) x.drawImage(gl, -gl.w / 2, -gl.h / 2, gl.w, gl.h); x.restore(); };
  let GHOST_GL = null;
  // DroppedDefuser--Animate (0.75 s, linear): scale 0.1, 0.25, 0.5, 0.75, 1 at 0 / 25 / 50 / 75 / 100 %, opacity 1 then 0 over the last quarter.
  const kitRing = (wx, wz, ph) => { const sc = .1 + ph * .9, op = ph < .75 ? 1 : 1 - (ph - .75) / .25; x.save(); x.translate(mapX(wx), mapZ(wz)); x.scale(q / k, q / k); x.globalAlpha = op; x.globalCompositeOperation = 'screen'; x.lineWidth = 2 * sc * PXU; x.strokeStyle = '#0000ff'; x.beginPath(); x.arc(0, 0, 55 * sc * PXU, 0, Math.PI * 2); x.stroke(); x.restore(); };
  const kitIcon = (wx, wz) => { x.save(); x.translate(mapX(wx), mapZ(wz)); x.scale(q / k, q / k); x.rotate(-ang); const ks = sprite('radar_defuser', '#ffffff'); if (ks) { blit(ks, 0, 0, .75); x.restore(); return; } x.fillStyle = '#7fb0ff'; x.strokeStyle = '#000'; x.lineWidth = 1.4; x.fillRect(-6, -4, 12, 8); x.strokeRect(-6, -4, 12, 8); x.beginPath(); x.moveTo(-3.5, -4); x.lineTo(-3.5, -7); x.lineTo(3.5, -7); x.lineTo(3.5, -4); x.stroke(); x.restore(); };
  // CS2's #PlayerPing (80 px white ring, DroppedBomb--Animate 0.75 s, screen blend) at the mark; off the radar, at its edge
  // (#PlayerPingOffMap 50 px with #PlayerPingOffMapArrow 20 px pointing to it). The pinger's colour in its centre (OURS).
  const PINGS = []; let npg = 0;
  const pingAt = (pg, now, full) => { const u = mapX(pg.x) - lmx, v = mapZ(pg.z) - lmz, c = Math.cos(ang), sn = Math.sin(ang); let dx = k * (c * u - sn * v), dy = k * (sn * u + c * v); const lim = R * .9, d = full || prefs.square ? Math.max(Math.abs(dx), Math.abs(dy)) : Math.hypot(dx, dy), off = d > lim;
    if (off) { dx *= lim / d; dy *= lim / d; } ringAt(((now - pg.at) % 750) / 750); const col = pg.name || pg.k ? (colorOfName?.(pg.name) || colorOf(pg.k || byKey(pg.name))) : '#ffffff', rec = PINGS[npg] ??= {}; npg++; rec.k = pg.k || pg.name || ''; rec.off = off; rec.x = dx; rec.y = dy;
    x.save(); x.setTransform(1, 0, 0, 1, R + dx, R + dy); x.scale(q, q); x.save(); x.globalCompositeOperation = 'screen'; x.globalAlpha = rO; x.lineWidth = 2 * rS * PXU; x.strokeStyle = '#ffffff'; x.beginPath(); x.arc(0, 0, (off ? 25 : 40) * rS * PXU, 0, Math.PI * 2); x.stroke(); x.restore();
    x.beginPath(); x.arc(0, 0, 3, 0, Math.PI * 2); x.fillStyle = col; x.fill(); x.lineWidth = 1.2; x.strokeStyle = '#000'; x.stroke();
    if (off) { x.rotate(Math.atan2(dy, dx)); x.beginPath(); x.moveTo(13, 0); x.lineTo(6, -5); x.lineTo(6, 5); x.closePath(); x.fillStyle = '#ffffff'; x.fill(); x.strokeStyle = '#000'; x.stroke(); } x.restore(); };
  // CS2's .PlayerSound: your noise's reach as a ring round you (RI_PlayerSoundContainer: 1 px #ffffff40, additive,
  // FILES) — b13: drawn from the sounds you make, each at the distance CS2's own sound event is heard to (the end of its
  // distance curve, gd-sounds-ref.js, FILES): your steps (running over 135 HU/s on the ground: CS2's step rule) and a
  // landing 1100 HU (CT_Concrete.StepLeft / Land_Concrete.StepLeft), a jump's push-off 494 HU (Default.WalkJump), a shot
  // your gun's own (Weapon_AK47.Single 2500 HU …, SingleDistant when it reaches further; the USP-S / M4A1-S 1400 HU).
  // Silent (walking, crouching, standing): no ring (WEB: it disappears when you move silently). A sound heard past the
  // radar's edge rings AT the edge, and a sudden one (landing, jump, shot) flares there with CS2's .player-sound-max
  // (PlayerSoundMaxxedOut 0.5 s: 3 px white, brightness 5 → back to 1 px #ffffff40). A sudden sound holds its ring 0.35 s;
  // a ring fades over 0.3 s once you are silent (OURS: the vcss gives no timing). Your own only, never a team mate's (CS2).
  const HUG = 2.54 / 16.5, STEP_GU = 1100 * HUG, STEP_MIN = 135 * HUG, JUMP_GU = 493.7 * HUG, SOUND = { r: 0, a: 0, max: 0, land: 0, at: -1e9, hold: -1e9, src: '', edge: false }; let sndAt = 0, sndAir = false, sndShot, sndW = null, sndWR = 0;
  let GUN = null; import('./gd-sounds.js').then(m => { GUN = m.CS2_GUN || null; }).catch(() => {});
  const reachOf = (end, ...ks) => { let r = 0; for (const kk of ks) { const c = REF[kk]?.[1]; if (c?.length) r = Math.max(r, c[c.length - 1][0]); } return r || end; };
  const shotReach = w => { if (w === sndW) return sndWR; sndW = w; const n = GUN?.[w]; sndWR = !n ? 0 : isQuiet(w) ? reachOf(1400, 'Weapon_' + n + '.SilencedShot', 'Weapon_' + n + '.Silenced') : reachOf(2500, 'Weapon_' + n + '.Single', 'Weapon_' + n + '.SingleDistant'); return sndWR; };
  const soundEv = (gu, now, src, sudden) => { if (SOUND.a <= 0 || now > SOUND.hold || gu >= SOUND.r) { SOUND.r = gu; SOUND.src = src; } SOUND.at = now; SOUND.a = 1; if (sudden) { SOUND.max = now; SOUND.hold = now + 350; } };
  const soundRing = (p, now, shotN, weapon) => { const nz = noise(), dt = Math.min(.1, Math.max(0, (now - sndAt) / 1000)); sndAt = now; if (!nz) { SOUND.a = 0; SOUND.max = 0; sndShot = shotN; return; }
    const ground = nz.onGround !== false; if (Number.isInteger(nz.mv) ? stepAudible(nz.mv) : ground && (speed() || 0) > STEP_MIN) soundEv(STEP_GU, now, 'step', false);   // (1.9.2: the movement's own state when it says — a Shift-walk's slow-down from a run makes no ring: gd-step-state.js)
    if (nz.landAt && nz.landAt !== SOUND.land) { if (SOUND.land) soundEv(STEP_GU, now, 'land', true); SOUND.land = nz.landAt; }
    if (!ground && !nz.ladder && !sndAir && (nz.vy || 0) > 0) soundEv(JUMP_GU, now, 'jump', true); sndAir = !ground && !nz.ladder;
    if (shotN !== undefined && sndShot !== undefined && shotsSince(sndShot, shotN) > 0 /* (b17: only a step forward is a shot) */) { const gr = shotReach(weapon); if (gr) soundEv(gr * HUG, now, 'shot', true); } sndShot = shotN;
    if (now - SOUND.at > 20 && now > SOUND.hold) SOUND.a = Math.max(0, SOUND.a - dt / .3); if (SOUND.a <= 0) { SOUND.edge = false; return; }
    const px = W / (cssW || W), lim = (R - 2 * px) / k, rr = SOUND.r * scale; SOUND.edge = rr >= lim; const maxed = now - SOUND.max < 500 && SOUND.edge;
    x.save(); x.globalCompositeOperation = 'lighter'; x.beginPath(); x.arc(mapX(p.x), mapZ(p.z), Math.min(rr, lim), 0, Math.PI * 2);
    if (maxed) { const f = 1 - (now - SOUND.max) / 500; x.globalAlpha = SOUND.a * (.25 + .75 * f); x.lineWidth = (1 + 2 * f) * px / k; x.strokeStyle = '#ffffff'; } else { x.globalAlpha = SOUND.a; x.lineWidth = px / k; x.strokeStyle = 'rgba(255,255,255,.25)'; } x.stroke(); x.restore(); };
  // (b13) A Counter-Terrorist defusing: CS2's #Defuser (icons-defuser, 24 px) on his icon, blinking at the planted bomb's
  // 0.65 s (RadarBombPlantPulse) — for his side and spectators (where on the icon: OURS).
  const defIcon = (wx, wz) => { const ds = sprite('radar_defuser', '#ffffff'); x.save(); x.translate(mapX(wx), mapZ(wz)); x.scale(q / k, q / k); x.rotate(-ang); x.globalAlpha = .4 + .6 * pulseAt((performance.now() % 650) / 650);
    if (ds) blit(ds, 0, -12 * PXU, .75); else { x.fillStyle = '#7fb0ff'; x.fillRect(-5, -24, 10, 7); } x.restore(); };
  const KITS = []; let nkit = 0, nspec = 0, nEnemy = 0;   // (nEnemy: enemy marks drawn this frame, decoys included — tests)   // (nspec: players a spectator's radar drew this frame — tests)
  applyPrefs();
  return {
    // CS2's "Toggle Radar Zoom" key: cl_radar_scale ⇄ cl_radar_scale_alternate (this session).
    toggleZoom() { altZoom = !altZoom; at = 0; return altZoom ? prefs.zoomAlt : prefs.zoom; }, get zoomNow() { return altZoom ? prefs.zoomAlt : prefs.zoom; },
    get shape() { return big || prefs.square ? 'square' : 'round'; }, get pingsDrawn() { return PINGS.slice(0, npg).map(o => ({ ...o })); }, get kitsDrawn() { return KITS.slice(0, nkit).map(o => ({ ...o })); }, get sound() { return { ...SOUND }; }, get hostSpot() { return hostSpot; }, get specDrawn() { return nspec; },
    expand,
    // N (and the option "Radar is rotating"): rotating with your view ⇄ north up. Saved like every radar option.
    toggle() { prefs = saveRadarPrefs({ ...prefs, rotate: !prefs.rotate }); applyPrefs(); return prefs.rotate ? 'rotate' : 'fixed'; },
    get mode() { return prefs.rotate ? 'rotate' : 'fixed'; }, get prefs() { return { ...prefs }; },
    get layer() { return imgLayer; }, get label() { return label.textContent; },
    // Tests: which picture ('cs2' | 'own'), game units across the panel, a world point as drawn this frame (CSS px from
    // the panel's top-left), the same on the map picture (picture px), a player's colour.
    get art() { return imgKind; }, get view() { return view; },
    project(wx, wz) { const u = mapX(wx) - lmx, v = mapZ(wz) - lmz, c = Math.cos(ang), s = Math.sin(ang), f = (cssW || W) / W; return [(R + k * (c * u - s * v)) * f, (R + k * (s * u + c * v)) * f]; },
    picturePoint(wx, wz) { return [mapX(wx), mapZ(wz)]; },
    colorOf(n) { return colorOf(key(n)); },
    // Enemies shown right now (tests): their keys.
    get why() { return Object.fromEntries(why); },
    get revealed() { const now = performance.now(), G = world.operations.game, me = key(name()); return [...seen].filter(([k, t]) => now - t < LINGER && isFoe(G, me, k)).map(([k]) => k); },
    // Tests: enemy dots drawn in the last frame ({ k, x, z, live }: live = where he is, else his last known place), the
    // radar's turn (radians; 0 when north up), the dots' canvas size (device px), how many floor pictures the map layer holds.
    get drawn() { return drawn.slice(0, nd).map(o => ({ ...o })); }, get angle() { return ang; }, get canvasPx() { return W; }, get iconCss() { return q * (cssW || W) / W; }, get pictures() { return imgLow ? 2 : img ? 1 : 0; },
    get bombShown() { return bombShownNow; },
    // Tests (b13): everyone as placed this frame ({ k, x, z } — the interpolated body when there is one); CS2's radar pictures loaded.
    get people() { return people.slice(0, np).map(o => ({ k: o.k, x: o.x, z: o.z })); }, get enemyMarks() { return nEnemy; }, get cs2Icons() { return Object.keys(ICO).filter(n => ICO[n].complete && ICO[n].naturalWidth); },
    // Tests (v53 Addendum 8): the bomb marks drawn in the last frame (a reused record).
    get bomb() { return BOMB; },
    update() {
      const G = world.operations.game, on = G.mode === 'arena' && !!G.arena && active(); if (el.hidden === on) el.hidden = !on;
      const A = G.arena, m = A && ARENA_MAPS[A.map]; if (!m || m.stub || G.mode !== 'arena') return;   /* (a file-only map's stand-in: its file is still on the way) */
      { const ph = G.combat?.d?.round?.phase, mk = byKey(name()), spec = G.combat?.d?.teams?.[mk] === 'spec' || (G.combat?.down?.[mk]?.until || 0) > hostNow(); picture(A, m, on, spec || (ph !== 'live' && ph !== 'planted')); }   /* (b13 review: a spectator or a dead player — someone who joined mid-round — gets CS2's picture as soon as it is decoded, not the built-in one until the round ends: nobody of theirs is fighting) */ if (!on) return;   /* the picture made while the radar is still hidden (the loading card, the lobby): never mid-round; a map file loaded under the same name gets its own */
      const now = performance.now(), p = where(), feet = (p?.y ?? EYE) - EYE, layer = lowerFeet !== null && feet < lowerFeet ? 'lower' : null; showLayer(layer);   /* (Nuke: CS2's own split for its pictures — the feet under −495 Hammer units — else the built-in map's) */
      const me = key(name()), d = G.combat?.d, [w, dd] = m.size, cx = ARENA.cx, cz = ARENA.cz; { const lb = liveBoxes?.(); if (lb && lb.length !== undefined) boxes = lb; else if (boxMap !== m) boxes = mapBoxes(m, cx, cz); boxMap = m; }   /* the scene's own boxes (doors as they are now); else the map's, once per map */
      // A new round, side, map or match: nobody is known any more (their spots were last round's).
      { const myT = d?.teams?.[me] || null, rid = d?.round?.id ?? d?.n ?? null; if (rid !== eRound || myT !== eTeam || A.map !== eMap || A.match !== eMatch || A.startedAt !== eStart) { eRound = rid; eTeam = myT; eMap = A.map; eMatch = A.match; eStart = A.startedAt; seen.clear(); known.clear(); lastShots.clear(); spPrev.clear(); why.clear(); bombSpot = null; at = 0; } }
      np = 0; selfShot = undefined; selfWeapon = null; const MODELS = lan.models; for (const pl of lan.players || []) { if (!pl.pose) continue; if (byKey(pl.name) === me) { selfShot = pl.pose.shot?.n; selfWeapon = pl.pose.weapon; continue; } const o = people[np] ??= {}; np++; o.k = byKey(pl.name); o.x = pl.pose.x; o.y = pl.pose.y; o.z = pl.pose.z; o.yaw = pl.pose.yaw; o.cr = !!pl.pose.crouched; o.fy = Number.isFinite(pl.pose.fy) ? pl.pose.fy : (o.y ?? EYE) - (o.cr ? DUCK_EYE : EYE); o.dead = (G.combat?.down?.[o.k]?.until || 0) > hostNow(); o.shot = pl.pose.shot?.n; o.weapon = pl.pose.weapon; o.sp = pl.sp; if (pl.sp !== undefined) hostSpot = true;
        const mm = MODELS?.get?.(pl.id), mg = mm?.g?.position; if (mg && mm.buf?.length && !o.dead && Number.isFinite(mg.x + mg.z)) { o.x = mg.x; o.z = mg.z; if (Number.isFinite(mm.iyaw)) o.yaw = mm.iyaw; } }   /* (b13 radar: where his body is drawn this frame — multiplayer.js place(): the host's snapshots interpolated on the room clock, never stepping at the stream's rate) */
      // 15× a second: which enemies are revealed — seen by a living team mate or you (alive: dead, the camera you watch
      // with is nobody's eyes — GDUI-05), or heard firing (unsuppressed) within 90 units of where you
      // are — and where you are (the callout under the radar).
      if (now - at >= 66) { at = now; const tNow = hostNow();   /* (smoke at the host's running clock — growth, fade, HE holes, tunnels — as the screen and the models' hiding judge it; G.combat.clock is only the last combat frame's stamp on a client and can stand still for seconds) */
        const meDead = (G.combat?.down?.[me]?.until || 0) > tNow, reach = m.nav || boxes.nadeMesh ? 500 : 220; ne = 0;
        if (d?.teams) { sideN.t = sideN.ct = 0; for (const tk in d.teams) { const s = d.teams[tk]; if (s === 't' || s === 'ct') slot.set(tk, sideN[s]++ % 5); } }   /* (CS2's colours: the n-th player of a side, in the host's join order) */
        if (!meDead && p) { const e = eyes[ne] ??= {}; ne++; e.x = p.x; e.y = p.y ?? EYE; e.z = p.z; e.yaw = yaw(); }
        if (d) for (let i = 0; i < np; i++) { const o = people[i]; if (o.dead || isFoe(G, me, o.k)) continue; const e = eyes[ne] ??= {}; ne++; e.x = o.x; e.y = o.y ?? EYE; e.z = o.z; e.yaw = o.yaw; }
        for (let i = 0; i < np; i++) { const o = people[i]; if (!isFoe(G, me, o.k)) { seen.delete(o.k); known.delete(o.k); continue; } const kn = known.get(o.k), was = !!kn?.live && now - kn.at < 200; if (kn) kn.live = false; if (o.dead) continue;
          let eye = null; if (hostSpot) { if (o.sp === 1) eye = HOST_EYE; } else for (let j = 0; j < ne && !eye; j++) { const e = eyes[j]; if (Math.hypot(e.x - o.x, e.z - o.z) < reach && inView(e.x, e.z, e.yaw, o.x, o.z) && radarSight(m, boxes, G, e.x, e.y, e.z, o.x, o.y ?? EYE, o.z, o.fy, o.cr, tNow, cx, cz)) eye = e; }
          if (eye) { seen.set(o.k, now); why.set(o.k, eye === HOST_EYE ? 'spotted (host)' : 'seen from ' + Math.round(eye.x) + ',' + Math.round(eye.z)); const r = known.get(o.k) || known.set(o.k, { flash: -1e9 }).get(o.k); if (!was) r.flash = now; r.x = o.x; r.y = o.y; r.z = o.z; r.at = now; r.live = true; }   /* (flash: CS2's ring when an enemy is first spotted) */
          const ls = lastShots.get(o.k); if (hostSpot ? o.sp === 2 && (o.shot !== ls || spPrev.get(o.k) !== 2) : p && ls !== undefined && o.shot !== ls && !isQuiet(o.weapon) && Math.hypot(p.x - o.x, p.z - o.z) < 90) { seen.set(o.k, now); why.set(o.k, 'heard'); if (!eye) { const r = known.get(o.k) || known.set(o.k, { flash: -1e9 }).get(o.k); r.x = o.x; r.y = o.y; r.z = o.z; r.at = now; r.live = false; r.heard = now; r.flash = now; } } lastShots.set(o.k, o.shot); spPrev.set(o.k, o.sp); }   /* (heard firing: CS2 flashes him on the radar where he fired — a full dot with the spotted ring for HEARD_SHOW, then the ghost) */
        // The planted bomb, for the Counter-Terrorists: shown once one of them has seen it (CS:GO's radar: the C4's spotted
        // flag — taken as CS2's too, not checked against its source); the Terrorists always know where it is.
        const rr = d?.round; if (ctBombSpotted && d && rr?.phase === 'planted' && rr.planted && d.teams?.[me] === 'ct' && bombSpot !== rr.planted.at) { const b = rr.planted, by = (b.y ?? 0) + .6;
          for (let j = 0; j < ne; j++) { const e = eyes[j]; if (Math.hypot(e.x - b.x, e.z - b.z) < reach && inView(e.x, e.z, e.yaw, b.x, b.z) && radarSight(m, boxes, G, e.x, e.y, e.z, b.x, by, b.z, b.y ?? 0, true, tNow, cx, cz)) { bombSpot = b.at; break; } } }
        // A dropped bomb for the Counter-Terrorists: shown while one of them has a line of sight to it (Addendum 8, CS2).
        BOMB.ctSees = false; if (d && d.teams?.[me] === 'ct') { const gl = G.combat?.ground; if (gl) for (let i = 0; i < gl.length; i++) { const b = gl[i]; if (b.item !== 'c4') continue; const by = (b.y ?? 0) + .3;
          for (let j = 0; j < ne; j++) { const e = eyes[j]; if (Math.hypot(e.x - b.x, e.z - b.z) < reach && inView(e.x, e.z, e.yaw, b.x, b.z) && radarSight(m, boxes, G, e.x, e.y, e.z, b.x, by, b.z, b.y ?? 0, true, tNow, cx, cz)) { BOMB.ctSees = true; break; } } break; } }
        const lt = (layer ? 'LOWER · ' : '') + (p ? locationOf(m, p.x - cx, p.z - cz, feet) || '' : '').toUpperCase(); if (label.textContent !== lt) label.textContent = lt; }   /* where you are, by callout (CS) */
      // Every frame: the map layer's place and turn, then the dots — on Low / Very Low 15 times a second (gd-preset.js radarHz;
      // the canvas keeps the last picture in between).
      { const hz = gdPresetNow().radarHz; if (hz > 0) { if (now - drawAt < 1000 / hz - 4) return; drawAt = now; } }
      // CS2's options: the big map (Tab) the whole map, north up; else "Radar map zoom" of the overview, turned with your
      // view when "Radar is rotating", you in the middle when "Radar centers the player" (else best fit: the view held
      // inside the map's bounds, you off centre near its edge). No running zoom (v51's): CS2's radar doesn't do that.
      const full = big || prefs.square, whole = Math.max(fb.x1 - fb.x0, fb.z1 - fb.z0) * 1.04; let v0 = ovUnits * ZOOM_K / (altZoom ? prefs.zoomAlt : prefs.zoom);
      if (!full && prefs.dynamic) { let ext = 0; for (let i = 0; i < np; i++) { const o = people[i]; if (!o.dead && !isFoe(G, me, o.k)) ext = Math.max(ext, Math.hypot(o.x - p.x, o.z - p.z)); } for (let i = 0; i < nd; i++) ext = Math.max(ext, Math.hypot(drawn[i].x - p.x, drawn[i].z - p.z)); if (BOMB.planted && d?.round?.planted) ext = Math.max(ext, Math.hypot(d.round.planted.x - p.x, d.round.planted.z - p.z)); if (BOMB.dropped) ext = Math.max(ext, Math.hypot(BOMB.dx - p.x, BOMB.dz - p.z));
        const want = Math.min(whole, Math.max(v0, ext * 2 * 1.15)); dynView = dynView ? dynView + (want - dynView) * .08 : want; v0 = dynView; }   /* cl_radar_scale_dynamic: "scales dynamically to encompass all detected elements" — team mates, spotted enemies, the bomb (eased; never closer than Map Zoom, never past the whole map) */
      { const bl = !!prefs.blur && /^(High|Ultra)$/.test(gdPresetNow().name || ''); if (bl !== blurNow) { blurNow = bl; el.classList?.toggle('blur', bl); } }
      view = full ? whole : v0; k = W / view / scale; ang = full || !prefs.rotate ? 0 : (yaw() || 0); mw = w; md = dd; mcx = cx; mcz = cz; py = p.y ?? EYE;
      let mx = full ? mapX(cx + (fb.x0 + fb.x1) / 2) : mapX(p.x), mz = full ? mapZ(cz + (fb.z0 + fb.z1) / 2) : mapZ(p.z); if (!full && !prefs.centered) { const h = view * scale / 2; mx = fit(mx, mapX(cx + fb.x0), mapX(cx + fb.x1), h); mz = fit(mz, mapZ(cz + fb.z0), mapZ(cz + fb.z1), h); } lmx = mx; lmz = mz;
      if (!cssW) cssW = el.clientWidth; const dpr = Math.min(3, globalThis.devicePixelRatio || 1);
      if (cssW !== cvCss || dpr !== cvDpr) { cvCss = cssW; cvDpr = dpr; const want = Math.max(64, Math.min(1600, Math.round(cssW * dpr))); if (want !== cv.width) { cv.width = cv.height = want; } W = cv.width; R = W / 2; k = W / view / scale; }   /* (on a resize only: remaking the canvas clears it) */
      q = (W / (cssW || W)) * Math.max(.5 * ICON * (full ? 1.25 : 1), (cssW || 420) / 420) * (prefs.iconScale / .6);   /* × cl_radar_icon_scale_min / its 0.6 default */   /* device pixels per radar unit: ≥ 0.65 CSS px (1.3× v51's small radar) at any scaling, and never below v51's big map (one unit = 1/420 of the radar's width: 1.48 CSS px on a 620 px Tab map) */
      // The map layer's matrix, written only when it changes (standing still: no style write, no string made).
      const f = cssW / W, c = Math.cos(ang), sn = Math.sin(ang), fk = f * k, t0 = fk * c, t1 = fk * sn, t4 = f * (R - k * (c * mx - sn * mz)), t5 = f * (R - k * (sn * mx + c * mz));
      if (t0 !== T0 || t1 !== T1 || t4 !== T4 || t5 !== T5) { T0 = t0; T1 = t1; T4 = t4; T5 = t5; mapEl.style.transform = `matrix(${t0},${t1},${-t1},${t0},${t4},${t5})`; }
      x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, W, W);
      x.save(); x.translate(R, R); x.rotate(ang); x.scale(k, k); x.translate(-mx, -mz);
      const myTeam = d?.teams?.[me] || null;
      // Bomb sites on CS2's picture (it has none of its own): CS2's A / B, upright.
      if (sites.length) { for (let i = 0; i < sites.length; i++) { const s = sites[i]; if (s.low !== null && s.low !== (imgLayer === 'lower')) continue; const zs = sprite(s.L === 'B' ? 'radar_zone_b' : 'radar_zone_a', '#ffcc00'); if (zs && (s.L === 'A' || s.L === 'B')) { const f = .06 * (img?.naturalHeight || img?.height || 1024) / 38; x.save(); x.translate(mapX(cx + s.x), mapZ(cz + s.z)); x.rotate(-ang); x.globalAlpha = .7; x.drawImage(zs, -zs.w * f / 2, -zs.h * f / 2, zs.w * f, zs.h * f); x.restore(); continue; }   /* (b13: CS2's .BombZone letters — 6 % of the map's height, so they zoom with it) */
        x.save(); x.translate(mapX(cx + s.x), mapZ(cz + s.z)); x.scale(q / k, q / k); x.rotate(-ang); const gl = s.gl === undefined ? (s.gl = glyph(s.L, 15, 900, '#f4f4f4', 'rgba(0,0,0,.85)', 3.5)) : s.gl; if (gl) x.drawImage(gl, -gl.w / 2, -gl.h / 2, gl.w, gl.h); x.restore(); } }
      // The bomb: planted (a flashing C4), on the ground (Terrorists see it), carried by a team mate (beside his dot).
      const r = d?.round; bombShownNow = !!(liveBomb(r) && (!ctBombSpotted || myTeam !== 'ct' || bombSpot === r.planted.at));
      BOMB.planted = bombShownNow; BOMB.lit = 0; BOMB.dropped = false; BOMB.carrier = d?.bomb?.carrier && myTeam === 't' ? d.bomb.carrier : null;
      if (bombShownNow) { const ph = (now % 750) / 750; BOMB.lit = pulseAt((now % 650) / 650); bombRing(r.planted.x, r.planted.z, 70, '#d10000', ph); BOMB.glow = glowAt((now % 650) / 650); bombIcon(r.planted.x, r.planted.z, c4PlantImg, 24, 24, '#ff3030', BOMB.lit, 0, 0, true, BOMB.glow); }
      if (d && (myTeam === 't' || myTeam === 'spec' || BOMB.ctSees)) { const gl = G.combat?.ground; if (gl) for (let i = 0; i < gl.length; i++) if (gl[i].item === 'c4') { const b = gl[i], ph = (now % 750) / 750; BOMB.dropped = true; BOMB.dx = b.x; BOMB.dz = b.z; BOMB.ring = ph; bombRing(b.x, b.z, 110, '#880000', ph); bombIcon(b.x, b.z, c4Img, 16, 12, '#f0a030', 1); break; } }
      // Dropped defuse kits, for the Counter-Terrorists (CS2's #DefuserIconDropped: a blue ring growing every 0.75 s, the kit icon).
      nkit = 0; if (d && (myTeam === 'ct' || myTeam === 'spec')) { const gl = G.combat?.ground; if (gl) for (let i = 0; i < gl.length && nkit < 6; i++) if (gl[i].item === 'kit') { const b = gl[i]; kitRing(b.x, b.z, (now % 750) / 750); kitIcon(b.x, b.z); const kr = KITS[nkit] ??= {}; nkit++; kr.x = b.x; kr.z = b.z; } }
      const defBy = r?.phase === 'planted' ? r.defuse?.by || null : null; nd = 0; nspec = 0; nEnemy = 0; for (let i = 0; i < np; i++) { const o = people[i], foe = isFoe(G, me, o.k); if (defBy === o.k && !o.dead && (!foe || myTeam === 'spec')) defIcon(o.x, o.z);
        if (myTeam === 'spec') { const st = d?.teams?.[o.k]; if (st === 't' || st === 'ct') { nspec++; const c = st === 'ct' ? SPEC_CT : SPEC_T; if (o.dead) cross(o.x, o.z, c, .85); else mate(o, c, null, d?.bomb?.carrier === o.k, relOf(o)); } continue; }   /* (b12 review: a spectator sees everyone, in CS2's side colours — hudradar.vcss .PI_Color_CT / .PI_Color_T) */
        if (!foe) { const s = slot.get(o.k) ?? 0; if (o.dead) cross(o.x, o.z, TEAM_COLORS[s], .85); else mate(o, TEAM_COLORS[s], NUMS[s], d?.bomb?.carrier === o.k, relOf(o)); continue; }
        if (o.dead) { if (d?.teams?.[o.k]) cross(o.x, o.z, ENEMY, .8); continue; }   /* (an enemy killed: CS2's red ✕ where he fell) */
        const kn = known.get(o.k); if (!kn || now - kn.at >= LINGER) continue;   /* seen now: where he is; lost: faded at his last known place (GDUI-05) */
        const lx = kn.live ? o.x : kn.x, lz = kn.live ? o.z : kn.z, fl = (now - kn.flash) / 500, heard = !kn.live && now - (kn.heard || -1e9) < HEARD_SHOW; if (kn.live || heard) enemy(lx, lz, relOf(kn.live ? o : kn), 1); else ghost(lx, lz, .8 * Math.min(1, (LINGER - (now - kn.at)) / 500), relOf(kn));
        if (fl >= 0 && fl < 1) { x.save(); x.translate(mapX(lx), mapZ(lz)); x.scale(q / k, q / k); x.globalAlpha = 1 - fl; x.lineWidth = 2; x.strokeStyle = ENEMY; x.beginPath(); x.arc(0, 0, 7 + fl * 12, 0, Math.PI * 2); x.stroke(); x.restore(); }
        const dr = drawn[nd] ??= {}; nd++; dr.k = o.k; dr.x = lx; dr.z = lz; dr.live = kn.live; dr.flash = fl >= 0 && fl < 1; dr.ghost = !kn.live && !heard; dr.heard = heard; }
      // Decoys (CS2): an enemy's decoy, while it fires, shows here as an enemy at its spot — the host's rule, worked out
      // the same on every client from the grenade's state (arena-nades.js decoyBlip(nade, host time): within a moment
      // of one of its shots); without that rule a live decoy (phase 'decoy') shows while it runs. Never your own or your
      // side's (the thrower's side at the throw: nade.team). Timed on the running host clock (host-clock.js, the one the
      // decoy's shots are heard on: arena-nades-view), never G.combat.clock: that is the stamp of the last combat frame,
      // and the host sends one only when something changes (a firing decoy alone changes nothing), so in a quiet game it
      // stands still for seconds and the dot froze off (or stuck on) while the shots were heard.
      { const cn = G.combat?.nades; if (cn?.length) { const blip = NADE_RULES.decoyBlip, hn = hostNow(), tm = d?.teams?.[me];
        for (let i = 0; i < cn.length; i++) { const n = cn[i]; if (n.kind !== 'decoy') continue; const by = byKey(n.by); if (by === me || (tm && (n.team || d.teams[by]) === tm)) continue;
          if (!(typeof blip === 'function' ? blip(n, hn) : n.phase === 'decoy')) continue; const dy = (n.y ?? 0) + EYE - py;
          enemy(n.x, n.z, dy > FLOOR ? 1 : dy < -FLOOR ? -1 : 0); } } }
      // Radio calls from team mates (their own position), pulsing for 3 s (v51 — gd-comms.js pings; restored in the b12 review: the player pings below had replaced them).
      { const rl = radio(), sp = sprite('radar_speaking', '#78ff00'); for (let i = 0; i < rl.length; i++) { const pg = rl[i], t = (now - pg.at) / 3000; if (t < 0 || t >= 1) continue;
        if (sp) { let sx = pg.x, sz = pg.z; if (pg.name) { const kk = byKey(pg.name); for (let j = 0; j < np; j++) if (people[j].k === kk) { sx = people[j].x; sz = people[j].z; break; } } x.save(); x.translate(mapX(sx), mapZ(sz)); x.scale(q / k, q / k); x.rotate(-ang); x.globalAlpha = Math.min(1, (1 - t) * 4); blit(sp, 0, -14 * PXU); x.restore(); continue; }   /* (b13: CS2's #SpeakingOnMap over the caller, following him) */
        x.save(); x.translate(mapX(pg.x), mapZ(pg.z)); x.scale(q / k, q / k); x.strokeStyle = '#ffd65a'; x.globalAlpha = 1 - t; x.lineWidth = 2.5; for (let j = 0; j < 2; j++) { x.beginPath(); x.arc(0, 0, 6 + ((t * 26) + 13 * j) % 26, 0, Math.PI * 2); x.stroke(); } x.restore(); } }
      // CS2's player pings (gd-ping.js).
      npg = 0; { const pl = pings(); for (let i = 0; i < pl.length; i++) pingAt(pl[i], now, full); }
      // Your noise ring (CS2's .PlayerSound) — yours only, never while watching someone.
      if (!full && !p.name) soundRing(p, now, selfShot, selfWeapon); else SOUND.a = 0;
      // You (dead: who you watch) last, on top: centred and pointing up when centred and rotating, else where you are.
      arrow(p.x, p.z, yaw() || 0, colorOf(p.name ? byKey(p.name) : me));
      if (BOMB.carrier && BOMB.carrier === (p.name ? byKey(p.name) : me)) bombIcon(p.x, p.z, c4Img, 8, 6, '#ff4a2a', 1, 13, -11);   /* (you carry it: the C4 on your own arrow, CS2) */
      x.restore();
    },
  };
}
