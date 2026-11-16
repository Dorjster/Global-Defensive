// b13 radar — the radar moves smoothly and draws CS2's own marks (dist/gd-radar.js; node, the tiny recording DOM of
// gd-radar-cs2.mjs, a synthetic map):
//  · positions: every player is drawn where his body is drawn this frame (lan.models — multiplayer.js place(), the
//    host's snapshots interpolated), not at the last network pose; a body moving smoothly between pose updates moves
//    smoothly on the radar (equal steps per frame), and on Low the radar draws every frame (gd-preset radarHz 0);
//  · your noise ring (.PlayerSound) from each sound you make at CS2's own reach (gd-sounds-ref.js): running 1100 HU, a
//    jump 493.7 HU, an AK shot its Single/SingleDistant curve's end, a USP-S 1400 HU; walking / standing: none;
//  · a spotted enemy is CS2's red diamond (#ff1919, .PI_Color_Enemy), not a round dot; a defusing CT gets the defuser mark.
//   node tests/gd-radar-b13.mjs
let ok = 0, n = 0; const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 300) : '')); };
// ---- a tiny recording DOM ----------------------------------------------------------------------------------------
const LOG = []; let rec = false;
const ctx = new Proxy({ globalCompositeOperation: 'source-over', globalAlpha: 1 }, { get: (t, k) => k in t ? t[k] : (...a) => { if (rec && (k === 'stroke' || k === 'fill' || k === 'drawImage' || k === 'arc' || k === 'setTransform' || k === 'clearRect' || k === 'fillRect')) LOG.push({ k, a, stroke: t.strokeStyle, fill: t.fillStyle, op: t.globalCompositeOperation, alpha: t.globalAlpha, lw: t.lineWidth }); }, set: (t, k, v) => { t[k] = v; return true; } });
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
const players = [{ id: 1, name: 'Mate', pose: pose(-60, 30, Math.PI) }, { id: 2, name: 'Foe', pose: pose(20, 0), sp: 0 }, { id: 3, name: 'Foe2', pose: pose(-30, 0), sp: 0 }, { id: 9, name: 'Me', pose: pose(-50, 0) }];
const models = new Map(), lan = { players, models }; let me = { x: cx - 50, y: 9.7, z: cz }, myYaw = -Math.PI / 2, spd = 0; const noiseRec = { onGround: true, landAt: 0, vy: 0, ladder: false }; let pingList = [], radioList = [];
const radar = createRadar({ world, lan, name: () => 'Me', yaw: () => myYaw, where: () => me, active: () => true, speed: () => spd, pings: () => pingList, radio: () => radioList, noise: () => noiseRec, boxes: () => { const b = []; b.movers = []; return b; } });
const tick = (ms = 70) => { T += ms; radar.update(); };
const drawn = k => radar.drawn.find(o => o.k === k);
const frame = () => { LOG.length = 0; rec = true; tick(70); rec = false; return LOG.slice(); };
PREFS.saveRadarPrefs({ ...PREFS.RADAR_DEFAULT });
await new Promise(r => setTimeout(r, 300));   // (gd-sounds.js's gun names, imported by the radar on its own)
const { REF } = await import('../dist/gd-sounds-ref.js'), { GD_PRESETS } = await import('../dist/gd-preset.js'); const HUG = 2.54 / 16.5;
const end = k => { const c = REF[k][1]; return c[c.length - 1][0]; };
tick(); tick();
// ---- interpolated positions ------------------------------------------------------------------------------------------
players[1].sp = 1; const body = { g: { position: { x: cx + 35, y: 0, z: cz + 3 } }, buf: [{}, {}], iyaw: 1 }; models.set(2, body); tick(); tick();
check('a spotted enemy is drawn where his body is drawn (lan.models), not at his last network pose', Math.abs(drawn('foe')?.x - (cx + 35)) < 1e-9 && Math.abs(drawn('foe')?.z - (cz + 3)) < 1e-9, JSON.stringify(drawn('foe')));
{ const xs = []; for (let f = 0; f < 24; f++) { body.g.position.x = cx + 35 + f * .4; if (f % 4 === 0) players[1].pose = pose(35 + f * .4, 3); T += 16; radar.update(); xs.push(drawn('foe').x); }
  const st = xs.slice(1).map((v, i) => v - xs[i]), mn = Math.min(...st), mx = Math.max(...st);
  check('…moving 0.4 units a frame while his pose comes every 4th frame: the radar moves 0.4 every frame (no stepping)', Math.abs(mn - .4) < 1e-9 && Math.abs(mx - .4) < 1e-9, 'steps ' + mn.toFixed(4) + '…' + mx.toFixed(4)); }
models.delete(2); players[1].pose = pose(20, 0); tick(); check('no body (tests, a page without models): the network pose', Math.abs(drawn('foe')?.x - (cx + 20)) < 1e-9);
// ---- every frame on Low ----------------------------------------------------------------------------------------------
check('gd-preset: radarHz 0 on every preset (b13)', Object.values(GD_PRESETS).every(r => r.radarHz === 0));
setGdPresetNow('Low'); { let clears = 0; for (let f = 0; f < 30; f++) { LOG.length = 0; rec = true; T += 16.7; radar.update(); rec = false; if (LOG.some(c => c.k === 'clearRect')) clears++; } check('on Low the radar draws every frame at 60 fps (30 of 30)', clears === 30, clears); } setGdPresetNow('Medium');
// ---- the enemy diamond -----------------------------------------------------------------------------------------------
{ const L = frame(); check('a spotted enemy: CS2\'s red (#ff1919) diamond', L.some(c => c.k === 'fill' && c.fill === '#ff1919')); }
players[1].sp = 0; T += 2500; tick();
// ---- noise ring ------------------------------------------------------------------------------------------------------
T += 2000; tick(); check('standing still: no ring', radar.sound.a === 0);
spd = 135 * HUG + 1; tick(); check('running: your steps\' ring, 1100 HU', radar.sound.src === 'step' && Math.abs(radar.sound.r - 1100 * HUG) < 1e-6, JSON.stringify(radar.sound));
spd = 0; T += 1000; tick();
noiseRec.onGround = false; noiseRec.vy = 5; tick(); { const s = radar.sound; check('a jump: Default.WalkJump\'s 493.7 HU, flaring', s.src === 'jump' && Math.abs(s.r - 493.7 * HUG) < 1e-6 && T - s.max < 50, JSON.stringify(s)); }
noiseRec.vy = -2; tick(); tick(); check('…once per jump (not every frame in the air)', radar.sound.max < T - 60);
noiseRec.onGround = true; noiseRec.vy = 0; T += 1500; tick(); tick();
players[3].pose = { ...players[3].pose, shot: { n: 1 }, weapon: 'ak' }; tick(); { const s = radar.sound, want = Math.max(end('Weapon_AK47.Single'), end('Weapon_AK47.SingleDistant')); check('an AK shot: its own reach (' + want + ' HU)', s.src === 'shot' && Math.abs(s.r - want * HUG) < 1e-6, JSON.stringify(s)); }
T += 1500; tick(); tick();
players[3].pose = { ...players[3].pose, shot: { n: 2 }, weapon: 'usps' }; tick(); check('a USP-S shot: the silenced 1400 HU', radar.sound.src === 'shot' && Math.abs(radar.sound.r - 1400 * HUG) < 1e-6, JSON.stringify(radar.sound));
T += 1500; for (let f = 0; f < 8; f++) tick(70); check('…gone once you are silent again', radar.sound.a === 0);
spd = 125 * HUG; for (let f = 0; f < 10; f++) tick(30); check('walking (125 HU/s, shift): silent, no ring', radar.sound.a === 0); spd = 0;
// ---- defusing ----------------------------------------------------------------------------------------------------------
G.combat.d.round = { id: 'r1', phase: 'planted', planted: { x: cx + 10, y: 0, z: cz, at: T }, defuse: { by: 'mate' } };
{ const L = frame(); check('a team mate defusing: the defuser mark on him (blinking)', L.some(c => c.k === 'fillRect' && c.fill === '#7fb0ff')); }
G.combat.d.round = { id: 'r1', phase: 'live' };
console.log(`${ok}/${n}`); if (ok !== n) { console.log('FAIL: gd-radar-b13'); process.exit(1); }
console.log(`PASS: gd-radar-b13 · ${n} checks (interpolated positions, every frame on Low, CS2 enemy diamond, noise ring per sound at CS2's reach, defuser mark)`);
