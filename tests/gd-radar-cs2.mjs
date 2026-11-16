// b12 radar — CS2's radar behaviour in dist/gd-radar.js (node, a tiny recording DOM, a synthetic map with a wall at x = 0):
//  · the HOST decides who is spotted: with 'sp' in the roster an enemy behind the wall shows when the host says 1, one in
//    plain sight stays off at 0 (the page never adds what it could work out itself), 2 (heard firing) flashes him;
//  · a lost enemy leaves CS2's ghost "?" (icon-enemy-ghost) at his last known spot for 2 s; a player on another floor gets
//    CS2's PI_Above / PI_Below chevron (#cccccc at 0.65);
//  · pings: CS2's #PlayerPing ring on the radar (white, screen blend), clamped to the edge with an arrow when off it;
//  · a dropped defuse kit: CS2's blue #DefuserIconDropped ring, Counter-Terrorists only;
//  · your noise ring (.PlayerSound): 1100 HU while you run on the ground, fading 0.3 s after you stop, flaring on landing;
//  · CS2's options: force square (the whole map, north up), alternate zoom toggle, dynamic zoom, icon size, background,
//    blur only on High / Ultra;
//  · per frame: no growth of the heap for 3000 frames with all of it on.
//   node --expose-gc tests/gd-radar-cs2.mjs
let ok = 0, n = 0; const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 300) : '')); };
// ---- a tiny recording DOM ----------------------------------------------------------------------------------------
const LOG = []; let rec = false;
const ctx = new Proxy({ globalCompositeOperation: 'source-over', globalAlpha: 1 }, { get: (t, k) => k in t ? t[k] : (...a) => { if (rec && (k === 'stroke' || k === 'fill' || k === 'drawImage' || k === 'arc' || k === 'setTransform')) LOG.push({ k, a, stroke: t.strokeStyle, fill: t.fillStyle, op: t.globalCompositeOperation, alpha: t.globalAlpha, lw: t.lineWidth }); }, set: (t, k, v) => { t[k] = v; return true; } });
const classList = () => { const s = new Set(); return { toggle: (c, on) => { if (on ?? !s.has(c)) s.add(c); else s.delete(c); }, contains: c => s.has(c), add: c => s.add(c), remove: c => s.delete(c) }; };
const el = (tag = 'div') => ({ tagName: tag.toUpperCase(), style: { setProperty(k, v) { this[k] = v; } }, classList: classList(), hidden: false, children: [], textContent: '', width: 300, height: 150, clientWidth: 210, getContext: () => ctx, replaceChildren(...c) { this.children = c; }, append() {}, querySelector() { return null; } });
const radarEl = el(), mapEl = el(), canvas = el('canvas'), small = el('small'); canvas.width = canvas.height = 420; radarEl.hidden = true;
radarEl.querySelector = s => s === '.map' ? mapEl : s === 'canvas' ? canvas : s === 'small' ? small : null;
const rootStyle = { setProperty(k, v) { this[k] = v; } }; globalThis.document = { head: el(), body: { ...el(), insertAdjacentHTML() {} }, documentElement: { style: rootStyle }, createElement: el, getElementById: id => id === 'gd-radar' ? radarEl : null };
const store = new Map(); globalThis.localStorage = { getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
{ const et = new EventTarget(); globalThis.addEventListener = et.addEventListener.bind(et); globalThis.dispatchEvent = et.dispatchEvent.bind(et); }
let T = 1000; performance.now = () => T;
const { createRadar } = await import('../dist/gd-radar.js'), PREFS = await import('../dist/gd-radar-prefs.js'), { setGdPresetNow } = await import('../dist/gd-preset.js');
const { ARENA_MAPS } = await import('../dist/arena-maps.js'), { ARENA } = await import('../dist/facility-layout.js');
const cx = ARENA.cx, cz = ARENA.cz;
const crossesWall = (ax, az, bx, bz) => { if ((ax < -1 && bx < -1) || (ax > 1 && bx > 1)) return false; const t = Math.abs(bx - ax) < 1e-9 ? 0 : (0 - ax) / (bx - ax), z = az + (bz - az) * t; return Math.abs(z) < 60; };
ARENA_MAPS.__rc = { id: '__rc', name: '__rc', kind: 'defuse', size: [400, 400], solids: [], t: [[-80, 0]], ct: [[80, 0]], sites: {}, nav: { sight: (ax, ay, az, bx, by, bz) => !crossesWall(ax, az, bx, bz), floorAt: () => 0 } };
const G = { mode: 'arena', arena: { map: '__rc', match: 1, startedAt: 1 }, combat: { d: { teams: { me: 'ct', mate: 'ct', foe: 't', foe2: 't' }, round: { id: 'r1', phase: 'live' } }, down: {}, nades: [], ground: [] } };
const world = { operations: { game: G } };
const pose = (x, z, yaw = 0, y = 9.7) => ({ x: cx + x, y, z: cz + z, yaw, crouched: false, fy: y - 9.7, shot: { n: 0 }, weapon: 'ak' });
const players = [{ name: 'Mate', pose: pose(-60, 30, Math.PI) }, { name: 'Foe', pose: pose(20, 0), sp: 0 }, { name: 'Foe2', pose: pose(-30, 0), sp: 0 }];
const lan = { players }; let me = { x: cx - 50, y: 9.7, z: cz }, myYaw = -Math.PI / 2, spd = 0; const noiseRec = { onGround: true, landAt: 0 }; let pingList = [], radioList = [];
const radar = createRadar({ world, lan, name: () => 'Me', yaw: () => myYaw, where: () => me, active: () => true, speed: () => spd, pings: () => pingList, radio: () => radioList, noise: () => noiseRec, boxes: () => { const b = []; b.movers = []; return b; } });
const tick = (ms = 70) => { T += ms; radar.update(); };
const drawn = k => radar.drawn.find(o => o.k === k);
const frame = () => { LOG.length = 0; rec = true; tick(70); rec = false; return LOG.slice(); };
PREFS.saveRadarPrefs({ ...PREFS.RADAR_DEFAULT });
// ---- host spotting --------------------------------------------------------------------------------------------------
tick(); tick();
check('the host sends sp: the radar follows the host (hostSpot)', radar.hostSpot === true);
check('Foe2 in plain sight 20 units away, host sp 0: not drawn (the page adds nothing of its own)', !drawn('foe2'), JSON.stringify(radar.drawn));
players[1].sp = 1; tick(); tick();
check('Foe behind the wall, host sp 1: drawn where he is, live', drawn('foe')?.live === true && Math.abs(drawn('foe').x - (cx + 20)) < 1e-6, JSON.stringify(radar.drawn) + ' ' + JSON.stringify(radar.why));
players[1].pose = pose(25, 5); players[1].sp = 0; tick(); tick();
check('host sp back to 0: CS2\'s ghost at his last known spot (not where he is now)', drawn('foe')?.ghost === true && Math.abs(drawn('foe').x - (cx + 20)) < 1e-6, JSON.stringify(drawn('foe')));
{ const L = frame(); check('…drawn as the "?" picture (drawImage), no red dot', L.some(c => c.k === 'drawImage') && !L.some(c => c.k === 'fill' && c.fill === '#ff1919'), L.filter(c => c.k !== 'arc').map(c => c.k + ':' + (c.fill || '')).join(' ')); }
T += 2100; tick(); check('…gone after 2 s', !drawn('foe'));
players[1].sp = 2; players[1].pose = { ...players[1].pose, shot: { n: 1 } }; tick();
check('host sp 2 (heard firing): flashes as a full dot with CS2\'s spotted ring (not a ghost)', drawn('foe')?.heard === true && drawn('foe')?.flash === true, JSON.stringify(drawn('foe')));
players[1].sp = 0; T += 700; tick(); check('…then the ghost', drawn('foe')?.ghost === true, JSON.stringify(drawn('foe')));
// ---- floors ---------------------------------------------------------------------------------------------------------
players[0].pose = pose(-60, 30, Math.PI, 9.7 + 30); { const L = frame(); check('a team mate a floor above: CS2\'s PI_Above chevron (#cccccc at 0.65)', L.some(c => c.k === 'fill' && c.fill === '#cccccc' && Math.abs(c.alpha - .65) < 1e-9)); }
players[0].pose = pose(-60, 30, Math.PI); { const L = frame(); check('…on your floor: none', !L.some(c => c.k === 'fill' && c.fill === '#cccccc')); }
// ---- pings ----------------------------------------------------------------------------------------------------------
pingList = [{ k: 'mate', name: 'Mate', x: cx - 40, y: 9.7, z: cz + 10, at: T }];
{ const L = frame(), pd = radar.pingsDrawn; check('a ping on the radar: CS2\'s #PlayerPing ring (white, screen blend)', pd.length === 1 && !pd[0].off && L.some(c => c.k === 'stroke' && c.stroke === '#ffffff' && c.op === 'screen'), JSON.stringify(pd)); }
pingList = [{ k: 'mate', name: 'Mate', x: cx + 180, y: 9.7, z: cz + 150, at: T }];
{ frame(); const pd = radar.pingsDrawn, R = radar.canvasPx / 2; check('a ping off the radar: at its edge (#PlayerPingOffMap) with an arrow', pd.length === 1 && pd[0].off && Math.abs(Math.hypot(pd[0].x, pd[0].y) - R * .9) < 1, JSON.stringify(pd) + ' R ' + R); }
pingList = [];
// ---- defuse kit -----------------------------------------------------------------------------------------------------
G.combat.ground = [{ id: 'k1', item: 'kit', x: cx - 45, y: 0, z: cz + 4 }];
{ const L = frame(); check('a dropped defuse kit, for a CT: CS2\'s blue ring (screen blend) and the kit', radar.kitsDrawn.length === 1 && L.some(c => c.k === 'stroke' && c.stroke === '#0000ff' && c.op === 'screen')); }
G.combat.d.teams = { me: 't', mate: 't', foe: 'ct', foe2: 'ct' }; tick(); check('…not for a Terrorist', radar.kitsDrawn.length === 0); G.combat.d.teams = { me: 'ct', mate: 'ct', foe: 't', foe2: 't' }; G.combat.ground = []; tick();
// ---- noise ring -----------------------------------------------------------------------------------------------------
spd = 135 * 2.54 / 16.5 + 1; tick(); { const s = radar.sound; check('running on the ground: your noise ring at 1100 HU (169.3 units)', s.a === 1 && Math.abs(s.r - 1100 * 2.54 / 16.5) < 1e-6, JSON.stringify(s)); }
spd = 125 * 2.54 / 16.5; tick(100); const a1 = radar.sound.a; tick(100); tick(150); check('a walk (under 135 HU/s, silent in CS2): the ring fades out within 0.3 s', a1 < 1 && a1 > 0 && radar.sound.a === 0, a1 + ' → ' + radar.sound.a);
noiseRec.landAt = 5; tick(); noiseRec.landAt = 6; tick(); { const s = radar.sound; check('a landing: the ring flares (.player-sound-max, 0.5 s)', s.a === 1 && T - s.max < 100, JSON.stringify(s)); }
{ const L = frame(); check('…drawn additive (lighter) in white', L.some(c => c.k === 'stroke' && c.op === 'lighter' && c.stroke === '#ffffff')); } T += 600; tick(); spd = 0;
// ---- options --------------------------------------------------------------------------------------------------------
const v0 = radar.view; const z1 = radar.toggleZoom(); tick(); check('"Toggle Radar Zoom": Map Zoom 0.70 ⇄ Alternate Zoom 1.00 (closer)', z1 === 1 && Math.abs(radar.view / v0 - .7) < 1e-6, radar.view + ' / ' + v0); radar.toggleZoom(); tick();
PREFS.saveRadarPrefs({ ...PREFS.RADAR_DEFAULT, square: true }); tick(); check('"Force Square Shape": square, the whole map, north up', radar.shape === 'square' && radar.angle === 0 && radar.view > v0 && radarEl.classList.contains('sq'), radar.shape + ' ' + radar.view);
PREFS.saveRadarPrefs({ ...PREFS.RADAR_DEFAULT, dynamic: true }); players[0].pose = pose(150, 150); tick(); for (let i = 0; i < 80; i++) tick(16); const vd = radar.view; check('"Radar Is Zooming Dynamically": zooms out to take in the far team mate (eased)', vd > v0 * 1.5, vd + ' vs ' + v0);
players[0].pose = pose(-60, 30); for (let i = 0; i < 120; i++) tick(16); check('…and back in to Map Zoom when everyone is near (never closer)', Math.abs(radar.view - v0) / v0 < .02, radar.view + ' vs ' + v0);
PREFS.saveRadarPrefs({ ...PREFS.RADAR_DEFAULT }); tick(); const ic0 = radar.iconCss; PREFS.saveRadarPrefs({ ...PREFS.RADAR_DEFAULT, iconScale: 1 }); tick(); check('cl_radar_icon_scale_min 1: icons 1/0.6 the default size', Math.abs(radar.iconCss / ic0 - 1 / .6) < 1e-6, ic0 + ' → ' + radar.iconCss);
PREFS.saveRadarPrefs({ ...PREFS.RADAR_DEFAULT, bgAlpha: .3 }); tick(); check('"Radar Hud Background Opacity" 0.3: the backing\'s alpha follows', radarEl.style['--gd-rbg'] === '0.3', radarEl.style['--gd-rbg']);
setGdPresetNow('Medium'); PREFS.saveRadarPrefs({ ...PREFS.RADAR_DEFAULT }); tick(); const bMed = radarEl.classList.contains('blur'); setGdPresetNow('High'); PREFS.saveRadarPrefs({ ...PREFS.RADAR_DEFAULT }); tick(); const bHigh = radarEl.classList.contains('blur');
check('"Blur Background": on High, never on Medium / Low (a see-through blur costs every frame)', !bMed && bHigh, bMed + ' ' + bHigh); setGdPresetNow('Medium'); PREFS.saveRadarPrefs({ ...PREFS.RADAR_DEFAULT }); tick();
// ---- b12 review: radio calls, spectators -----------------------------------------------------------------------------
radioList = [{ x: cx - 40, z: cz + 10, at: T }]; { const L = frame(); check('review: a team mate\'s radio call still pulses at his spot (yellow, as before the player pings)', L.some(c => c.k === 'stroke' && c.stroke === '#ffd65a')); }
T += 3100; { const L = frame(); check('review: …for 3 s', !L.some(c => c.k === 'stroke' && c.stroke === '#ffd65a')); } radioList = [];
G.combat.d.teams = { me: 'spec', mate: 'ct', foe: 't', foe2: 't' }; players[1].sp = 0; players[2].sp = 0;
{ const L = frame(), f = c => L.filter(o => o.k === 'fill' && o.fill === c).length; check('review: a spectator sees everyone in CS2\'s side colours (.PI_Color_CT #1ed2ff, .PI_Color_T #ffdd23), spotted or not', f('#1ed2ff') >= 1 && f('#ffdd23') >= 2, f('#1ed2ff') + ' CT / ' + f('#ffdd23') + ' T'); }
G.combat.d.teams = { me: 'ct', mate: 'ct', foe: 't', foe2: 't' }; tick();
{ const L = frame(); check('review: …a CT again: the Terrorists the host does not spot stay hidden', !L.some(o => o.k === 'fill' && o.fill === '#ffdd23') && !drawn('foe') && !drawn('foe2')); }
// ---- cost -----------------------------------------------------------------------------------------------------------
{ players[1].sp = 1; pingList = [{ k: 'mate', name: 'Mate', x: cx - 40, y: 9.7, z: cz + 10, at: T }]; G.combat.ground = [{ id: 'k1', item: 'kit', x: cx - 45, y: 0, z: cz + 4 }]; spd = 30; PREFS.saveRadarPrefs({ ...PREFS.RADAR_DEFAULT, dynamic: true });
  for (let i = 0; i < 300; i++) tick(16); globalThis.gc?.(); const h0 = process.memoryUsage().heapUsed, t0 = process.hrtime.bigint(); for (let i = 0; i < 3000; i++) tick(16); const ms = Number(process.hrtime.bigint() - t0) / 1e6 / 3000; globalThis.gc?.(); const dh = (process.memoryUsage().heapUsed - h0) / 1048576;
  check('3000 frames with pings, a kit, the noise ring, dynamic zoom and a spotted enemy: heap growth under 1.5 MB', !globalThis.gc || dh < 1.5, dh.toFixed(2) + ' MB, ' + ms.toFixed(3) + ' ms a frame (stub canvas)'); }
console.log(`${ok}/${n}`); if (ok !== n) { console.log('FAIL: gd-radar-cs2'); process.exit(1); } console.log('PASS: gd-radar-cs2 · ' + n + ' checks (host spotting, ghost, floors, pings, kit, noise ring, CS2 options)');
