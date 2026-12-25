// Global Defensive 1.9.2 · ITEM 10: CS2's missing weapon modes (dist/gd-weapon-modes.js, weapons.js, combat-logic.js,
// arena-logic.js drops, lan/room.mjs, gd-sounds / gd-tracers / gd-gunfx / gd-radar-spot):
//  · data: both modes' CS2 stats (weapons.vdata [0] / [1]) for the Glock-18, FAMAS, USP-S and M4A1-S; the burst cadence;
//    the silencer clips' WPN_SILENCER_ATTACH / _DETACH moments; the effects' ids ('<id>_off'), tracer frequencies and
//    quiet shots; the spray size per mode;
//  · the shooter (the real weapons.js on a fake clock): right click toggles the burst — a click fires 3 rounds 50 / 75 ms
//    apart, the next burst after 500 / 550 ms, one burst per click (the FAMAS not automatic in it), the burst's stats in
//    the shot's record; right click switches the silencer — no shot (and no reload) until CS2's moment, its sounds on
//    the clip's frames, the mode in the pose; a weapon drawn mid-switch cancels it; the host's mode taken back (a pickup);
//  · the host: a pose's mode is taken and stamped (combat.wm, pose shot.wm the host's); a hit is traced in the host's
//    mode, refused while the silencer goes on or off, a hit fired just before the switch counts in the old mode, a hit
//    claiming a mode never asked for is that switch (and refused for a silencer); a switch undone mid-way is a cancel; the
//    burst's rounds pass the fire-rate gate only in burst mode; the spray bound per mode;
//  · the mode goes with the gun: dropped (ground item wm), picked up, a buy brings the default, a death resets it;
//  · a scripted replay: client shots → poses and hits → the host, silencer off then on, every hit judged in the right mode;
//  · the LAN room (lan/room.mjs, in-process over HTTP): tests/gd-weapon-modes-lan.mjs.
//   node tests/gd-weapon-modes.mjs
import assert from 'node:assert/strict';
let T = 1000; globalThis.performance = { now: () => T, mark() {}, measure() {}, getEntriesByName: () => [] };
const ET = new EventTarget(); globalThis.addEventListener = ET.addEventListener.bind(ET); globalThis.removeEventListener = ET.removeEventListener.bind(ET); globalThis.dispatchEvent = ET.dispatchEvent.bind(ET);
if (typeof globalThis.CustomEvent !== 'function') globalThis.CustomEvent = class extends Event { constructor(t, o) { super(t); this.detail = o?.detail; } };
const THREE = await import('../dist/three.module.js');
const { createWeapons, shotFx } = await import('../dist/weapons.js');
const W = await import('../dist/weapons-data.js'); const { weaponById, accOf, HU, viewKick } = W;
const M = await import('../dist/gd-weapon-modes.js');
const { combatApply, poseMode, shotMode, weaponMode, setWeaponMode, takeMode, lastSwitch } = await import('../dist/combat-logic.js');
const { startArena, arenaApply, arenaTick, NET_PROTOCOL } = await import('../dist/arena-logic.js');
const { ARENA_MAPS, mapBoxes, segmentClear } = await import('../dist/arena-maps.js'); const { ARENA } = await import('../dist/facility-layout.js');
const { TRACER_FREQ, tracerShot } = await import('../dist/gd-tracers.js');
const { EVENTS } = await import('../dist/gd-sounds.js');
const { fxOf, FX_ALIAS } = await import('../dist/gd-gunfx.js');
const { quietPose, createSpotter } = await import('../dist/gd-radar-spot.js');
let n = 0; const ok = (name, c, d = '') => { n++; assert(c, name + (d !== '' ? ' · ' + String(d).slice(0, 300) : '')); console.log('PASS ' + name); };
const close = (a, b, e = 1e-9) => Math.abs(a - b) <= e;

// ── Data ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
{ const g = weaponById('pistol'), f = weaponById('famas'), u = weaponById('usps'), m = weaponById('m4s');
  ok('Glock-18: mode 0 its semi stats, accZ its burst (weapons.vdata [1]: spread .015, crouch .003, move .01295, ladder .11925, fire .045, recoil 30 ± 5)', g.acc.spread === .002 && g.accZ.spread === .015 && g.accZ.crouch === .003 && g.accZ.move === .01295 && g.accZ.ladder === .11925 && g.accZ.fire === .045 && g.recoilZ.mag === 30 && g.recoilZ.magVar === 5 && g.recoil.mag === 18);
  ok('FAMAS: accZ its burst (stand .00369, crouch .00325, fire .00335, angle variance 50)', f.accZ.stand === .00369 && f.accZ.crouch === .00325 && f.accZ.fire === .00335 && f.recoilZ.angleVar === 50 && f.acc.stand === .00985 && f.acc.crouch === .00739 && f.acc.fire === .00605);   // (1.9.13: full-auto stand / crouch are CS:GO's 9.85 / 7.39)
  ok('USP-S: acc the silencer off (spread .0025, fire .071, ladder .13832, land .000191, recoil 29), accZ on (.0015, .052, 23)', u.acc.spread === .0025 && u.acc.fire === .071 && u.acc.ladder === .13832 && u.acc.land === .000191 && u.recoil.mag === 29 && u.accZ.spread === .0015 && u.accZ.fire === .052 && u.recoilZ.mag === 23);
  ok('M4A1-S: acc off (spread .0006, move .09288, fire .012, recoil 25 ± 3), accZ on (.0005, .122, .007, 21)', m.acc.spread === .0006 && m.acc.move === .09288 && m.acc.fire === .012 && m.recoil.mag === 25 && m.recoil.magVar === 3 && m.accZ.spread === .0005 && m.accZ.move === .122 && m.accZ.fire === .007 && m.recoilZ.mag === 21);
  ok('damage, armour, range and cycle are one value in CS2 (no per-mode damage): unchanged', m.dmg === 38 && m.rateMs === 100 && u.dmg === 35 && u.rateMs === 170 && g.rateMs === 150 && f.rateMs === 90);
  ok('flags: the USP-S and M4A1-S detachable (silencer), the Glock and FAMAS burst', u.silencer && m.silencer && g.burst && f.burst && !weaponById('smg').silencer && weaponById('smg').suppressed);
  ok('the silencer clips: WPN_SILENCER_ATTACH / _DETACH — rifle 3.433 / 3.267 s, pistol 3.367 s; the clip 4.833 s (30 fps)', M.SILENCER.m4s.onMs === 3433 && M.SILENCER.m4s.offMs === 3267 && M.SILENCER.usps.onMs === 3367 && M.SILENCER.usps.offMs === 3367 && M.SILENCER.m4s.clipMs === 4833 && M.switchMs('m4s', 1) === 3433 && M.switchMs('pistol', 1) === 0);
  ok('the burst: Glock 3 × 50 ms, 500 ms a burst; FAMAS 3 × 75 ms, 550 ms (3: CS2\'s own "3 Round Burst Option", csgo_english Attrib_HasBurstMode)', M.BURST.pistol.n === 3 && M.BURST.pistol.gapMs === 50 && M.BURST.pistol.cycleMs === 500 && M.BURST.famas.gapMs === 75 && M.BURST.famas.cycleMs === 550);
  ok('burstSpanMs: the shortest time k rounds after one (Glock 50, 100, 500, 550, 600, 1000)', [1, 2, 3, 4, 5, 6].map(k => M.burstSpanMs('pistol', k)).join() === '50,100,500,550,600,1000', [1, 2, 3, 4, 5, 6].map(k => M.burstSpanMs('pistol', k)).join());
  ok('minSpanMs: k cycles out of burst mode', M.minSpanMs(g, 2, 0) === 300 && M.minSpanMs(g, 2, 1) === 100 && M.minSpanMs(m, 3, 1) === 300);
  ok('defaults: the silencer on, no burst', M.modeDefault('usps') === 1 && M.modeDefault('m4s') === 1 && M.modeDefault('pistol') === 0 && M.modeDefault('famas') === 0 && M.modeDefault('ak') === 0 && M.cleanMode('ak', 1) === undefined && M.cleanMode('m4s', 7) === 1);
  ok('fxId / quietShot: the silencer off is loud and "<id>_off"; the MP5-SD always quiet', M.fxId(m, 0) === 'm4s_off' && M.fxId(m, 1) === 'm4s' && M.fxId(m) === 'm4s' && M.fxId(g, 1) === 'pistol' && M.quietShot(m, 1) && !M.quietShot(m, 0) && M.quietShot(weaponById('smg')) && !M.quietShot(g, 1) && M.fxBase('usps_off') === 'usps' && M.fxBase('ak') === 'ak');
  const fOn = shotFx(m, 1), fOff = shotFx(m, 0), fDef = shotFx(m);
  ok('shotFx: the silencer off — its own id, full volume, a full flash; on (and by default) quiet', fOff.id === 'm4s_off' && fOn.id === 'm4s' && fDef.id === 'm4s' && fOff.volume > fOn.volume * 2 && fOff.flashSize > fOn.flashSize);
  ok('tracers: CS2 m_nTracerFrequency [3, 0] / [1, 0] — the silencer off 3 / 1, on none', TRACER_FREQ.m4s === 0 && TRACER_FREQ.m4s_off === 3 && TRACER_FREQ.usps === 0 && TRACER_FREQ.usps_off === 1 && !tracerShot('m4s', 1) && tracerShot('m4s_off', 1) && !tracerShot('m4s_off', 2) && tracerShot('m4s_off', 4));
  ok('sounds: Weapon_USP.Single (no distant), Weapon_M4A1.Single + SingleDistant, the switch clips\' events, the burst toggle', EVENTS['gun.usps_off.fire']?.cs === 'Weapon_USP.Single' && EVENTS['gun.usps_off.fire'].far === null && EVENTS['gun.m4s_off.fire']?.cs === 'Weapon_M4A1.Single' && EVENTS['gun.m4s_off.far']?.cs === 'Weapon_M4A1.SingleDistant' && EVENTS['sil.Weapon_M4A1.SilencerScrew1']?.cat === 'own' && EVENTS['gun.mode.switch']?.cs === 'Weapon.AutoSemiAutoSwitch' && EVENTS['gun.usps.fire'].cs === 'Weapon_USP.SilencedShot');
  ok('muzzle flash: the silencer off flashes as a rifle / pistol (not the silenced effect)', fxOf('m4s').family === 'silenced' && fxOf('m4s_off').family === 'rifle' && FX_ALIAS.usps_off === 'pistol' && fxOf('usps_off').family === 'pistol');
  { const { recoilTable, punchBound, createAim, recoilShot, recoilAdvance } = W, h = P => Math.max(...P.map(q => q[0]));   // (stage 2 merge with ITEM 11: each mode sprays with CS2's own recoil table)
    const inMode = (w, alt, mag) => { const r = alt ? w.recoilZ : w.recoil, T = recoilTable(w, alt); if (r.mag !== mag) return false; for (let k = 10; k < 64; k++) if (Math.abs(T[2 * k + 1] - r.mag) > r.magVar + .05) return false; return true; };
    ok('spray per mode = CS2\'s recoil table of the mode (magnitude ± variance): M4A1-S off 25 / on 21, USP-S off 29 / on 23, Glock semi 18 / burst 30', inMode(m, false, 25) && inMode(m, true, 21) && inMode(weaponById('usps'), false, 29) && inMode(weaponById('usps'), true, 23) && inMode(g, false, 18) && inMode(g, true, 30) && recoilTable(f, true) !== recoilTable(f, false));
    ok('the M4A1-S without its silencer sprays higher than with it (pattern vs patternZ)', h(m.pattern) > h(m.patternZ) * 1.2, h(m.pattern) + ' / ' + h(m.patternZ));
    for (const [w, gap, cyc] of [[g, 50, 500], [f, 75, 550]]) { const st = createAim(); st.rt = 0; let mp = 0, my = 0; const at = i => (Math.floor(i / 3) * cyc + (i % 3) * gap) * .8;
      for (let i = 0; i < 66; i++) { recoilAdvance(st, at(i)); recoilShot(st, w, true); for (let t = at(i); t < at(i + 1); t += 1000 / 128) { recoilAdvance(st, t); mp = Math.max(mp, st.aimP); my = Math.max(my, Math.abs(st.aimY)); } }
      const b = punchBound(w); ok(w.name + ': bursts at 0.8 of their cadence stay inside the host\'s spray bound', mp <= b.p && my <= b.y, mp.toFixed(2) + '/' + b.p.toFixed(2) + ' ' + my.toFixed(2) + '/' + b.y.toFixed(2)); } }
  const K0 = { pitch: 0, yaw: 0 }, K1 = { pitch: 0, yaw: 0 }; viewKick(m, 5, false, K0); viewKick(m, 5, true, K1);
  ok('view punch per mode (CS2 m_flRecoilMagnitude: off 25 ± 3 kicks more than on 21)', Math.hypot(K0.pitch, K0.yaw) > Math.hypot(K1.pitch, K1.yaw));
  ok('radar: the USP-S / M4A1-S quiet only with the silencer on (pose shot.wm; none = on); the MP5-SD always; an AK never', quietPose({ weapon: 'm4s', shot: {} }) && quietPose({ weapon: 'm4s', shot: { wm: 1 } }) && !quietPose({ weapon: 'm4s', shot: { wm: 0 } }) && quietPose({ weapon: 'smg', shot: { wm: 0 } }) && !quietPose({ weapon: 'ak', shot: {} }));
  { const sp = createSpotter(() => false), game = { mode: 'arena', combat: { d: { teams: { ann: 'ct', bo: 't' }, round: { id: 'r1' } } } }; let t = 1e9;
    const run = (wm, nn) => { t += 100; return sp.tick(game, [{ name: 'Ann', pose: { x: 0, y: 9.7, z: 0, yaw: 0, weapon: 'm4s', shot: { n: nn, wm } } }, { name: 'Bo', pose: { x: 40, y: 9.7, z: 0, yaw: 0, weapon: 'knife', shot: { n: 1 } } }], t).get('ann'); };
    run(1, 10); const quiet = run(1, 11); run(0, 11); const loud = run(0, 12);
    ok('radar (the host\'s spotter): an enemy near hears a silenced M4A1-S never, the silencer off — heard (sp 2)', quiet === 0 && loud === 2, [quiet, loud].join()); }
  ok('NET_PROTOCOL gd1-5 (1.9.4: breakable doors\' health in the map state and the pose\'s dn bumped it; 1.9.2 stage 2: the pose\'s wm and combat.wm ride on it — gd1-3; stage 4: fire on water and ITEM 14\'s `ga` bumped it)', NET_PROTOCOL === 'gd1-5'); }

// ── The shooter: the real weapons.js on a fake clock ─────────────────────────────────────────────────────────────────
function rig(own, { at = [0, 9.7, 0] } = {}) {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(74, 1.6, .1, 1000); camera.position.set(...at); scene.add(camera);
  const reports = [], shots = [], hostState = { wm: undefined };
  const P = createWeapons({ scene, camera, effects: { shoot() {}, shootAt(m, e, o) { shots.push({ t: T, id: o.id, volume: o.volume }); } }, arsenal: () => own, report: a => reports.push({ ...a, t: T }), canFire: () => true, onShot() {},
    targets: () => [{ id: 'b', feet: new THREE.Vector3(at[0], 0, at[2] - 3), crouched: false, seen: 1 }], aim: () => ({ pitch: 0, yaw: 0 }), move: () => ({ speed: 0, max: 220 * HU, onGround: true, landedAgo: 9, ducked: false }), host: () => hostState });
  P.equip(own[0]); T += (weaponById(own[0]).deployMs || 1000) + 50; P.update(.016); return { P, reports, shots, hostState };
}
const step = (P, ms, dt = 8) => { for (let left = ms; left > 0; left -= dt) { T += Math.min(dt, left); P.update(Math.min(dt, left) / 1000); } };
const hints = []; addEventListener('gd-weapon-hint', e => hints.push(e.detail));
{ T = 1e6; const { P, reports } = rig(['pistol']);
  ok('Glock-18 drawn: semi-automatic (mode 0)', P.weaponMode === 0);
  P.button(2, true, T); P.button(2, false, T);
  ok('right click: burst mode, CS2\'s hint "Switched to burst-fire mode", the pose asks for it (wm 1)', P.weaponMode === 1 && hints.at(-1) === 'Switched to burst-fire mode' && P.poseShot(0, 0).wm === 1, hints.join('|'));
  const t0 = T; P.button(0, true, T); step(P, 400); P.button(0, false, T);
  const dts = reports.map(r => r.ft - Math.round(t0));
  ok('a click (held 400 ms) fires one burst: 3 rounds 50 ms apart — not a second burst', reports.length === 3 && dts.join() === '0,50,100', dts.join());
  ok('…each in the burst\'s mode (sc 1: accZ — the host traces it so) and with the burst\'s inaccuracy', reports.every(r => r.sc === 1) && reports[0].ia >= weaponById('pistol').accZ.stand - 1e-9);
  step(P, 20); P.button(0, true, T); step(P, 200); P.button(0, false, T);
  const late = reports.slice(3).map(r => r.ft - Math.round(t0));
  ok('the next burst no sooner than 500 ms after the first round (a click held from 420 ms waits for it)', late.length === 3 && late[0] === 500 && late[2] === 600, late.join());
  T += 400; P.update(.016); P.button(2, true, T); P.button(2, false, T);
  ok('right click again: semi-automatic, "Switched to semi-automatic"', P.weaponMode === 0 && hints.at(-1) === 'Switched to semi-automatic');
  const r0 = reports.length; P.button(0, true, T); step(P, 400); P.button(0, false, T);
  ok('semi-automatic: one round a click (sc 0)', reports.length === r0 + 1 && reports.at(-1).sc === 0); }
{ T = 2e6; const { P, reports } = rig(['famas']); P.button(2, true, T); P.button(2, false, T); const t0 = T; P.button(0, true, T); step(P, 1300); P.button(0, false, T);
  const dts = reports.map(r => r.ft - Math.round(t0));
  ok('FAMAS in burst mode is not automatic: held 1.3 s it fires one burst of 3, 75 ms apart', dts.join() === '0,75,150', dts.join());
  P.button(2, true, T); P.button(2, false, T); const r0 = reports.length, t1 = T; P.button(0, true, T); step(P, 300); P.button(0, false, T);
  ok('back to automatic: held 300 ms → 4 rounds at its 90 ms cycle', reports.length - r0 === 4 && reports.slice(r0).every(r => r.sc === 0), reports.slice(r0).map(r => r.ft - Math.round(t1)).join()); }
{ T = 3e6; const { P, reports, shots } = rig(['m4s', 'knife']);
  ok('M4A1-S drawn with its silencer on (mode 1, wm 1)', P.weaponMode === 1 && P.poseShot(0, 0).wm === 1);
  P.button(0, true, T); P.button(0, false, T); step(P, 150);
  ok('a shot with it on: sc 1, the quiet sound / flash id "m4s"', reports.at(-1).sc === 1 && shots.at(-1).id === 'm4s');
  const ts = T; P.button(2, true, T); P.button(2, false, T);
  ok('right click: the detach starts (3.267 s to WPN_SILENCER_DETACH), the pose asks for the silencer off at once', P.switching?.to === 0 && close(P.switching.done, ts + 3267, 1) && P.poseShot(0, 0).wm === 0);
  const r0 = reports.length; P.button(0, true, T); step(P, 1000); P.button(0, false, T);
  ok('no shot during the switch', reports.length === r0);
  ok('no reload during the switch', P.reload() === false);
  step(P, 3267 - 1000 - 50);
  P.button(0, true, T); P.button(0, false, T); ok('…still none 50 ms before the moment', reports.length === r0);
  step(P, 60); P.button(0, true, T); P.button(0, false, T); step(P, 20);
  ok('after WPN_SILENCER_DETACH: a shot in mode 0 (sc 0), loud — "m4s_off"', reports.length === r0 + 1 && reports.at(-1).sc === 0 && shots.at(-1).id === 'm4s_off' && P.weaponMode === 0, JSON.stringify(shots.at(-1)));
  step(P, 2000); ok('the switch is over at the clip\'s end', P.switching === null);
  P.button(2, true, T); P.button(2, false, T); step(P, 500); P.equip('knife'); step(P, 100); P.equip('m4s'); step(P, 1200);
  ok('a weapon drawn mid-switch cancels it: the silencer stays off', P.weaponMode === 0 && P.switching === null && P.poseShot(0, 0).wm === 0);
  P.button(2, true, T); P.button(2, false, T); step(P, 3500); P.button(0, true, T); P.button(0, false, T); step(P, 20);
  ok('attached again (3.433 s): sc 1, quiet', P.weaponMode === 1 && reports.at(-1).sc === 1 && shots.at(-1).id === 'm4s'); }
{ T = 3.5e6; const { P } = rig(['m4s', 'knife']);   // (stage 2 merge: ITEM 8 keeps each gun's cycle over a switch — a cancelled silencer switch must not be kept as one)
  P.button(2, true, T); P.button(2, false, T); step(P, 500); P.equip('knife'); step(P, 100); P.equip('m4s'); const drawn = T;
  ok('a cancelled silencer switch leaves no wait on the gun: back in hand, ready at the draw (' + weaponById('m4s').deployMs + ' ms), not at the switch\'s moment', P.weaponMode === 1 && Math.abs(P.readyAt - (drawn + weaponById('m4s').deployMs)) < 1, String(P.readyAt - drawn)); }
{ T = 4e6; const { P, hostState } = rig(['usps']);
  hostState.wm = { usps: 0 }; step(P, 100); P.sync();
  ok('the host\'s mode is taken (a USP-S picked up with its silencer off)', P.weaponMode === 0);
  P.button(2, true, T); P.button(2, false, T); step(P, 100); P.sync();
  ok('…but never within 2 s of your own toggle (the host not there yet)', P.modeOf('usps') === 1); }

// ── The host ─────────────────────────────────────────────────────────────────────────────────────────────────────────
const map = ARENA_MAPS.yard, yb = mapBoxes(map, ARENA.cx, ARENA.cz);
const spot = (() => { for (let x = -120; x < 120; x += 4) for (let z = -120; z < 120; z += 4) { const a = { x: ARENA.cx + x, z: ARENA.cz + z }, b = { x: a.x, z: a.z - 30 }; if ([a, b].every(p => !yb.some(q => p.x > q.minX - 3 && p.x < q.maxX + 3 && p.z > q.minZ - 3 && p.z < q.maxZ + 3)) && [2, 7, 10].every(h => segmentClear(yb, a.x, 9.7, a.z, b.x, h, b.z))) return a; } return { x: ARENA.cx, z: ARENA.cz }; })();
const fresh = (prim, t0 = 5e9) => { const g = { levels: {} }; startArena(g, { map: 'yard', bots: 0 }, t0); const a = { x: spot.x, y: 9.7, z: spot.z, yaw: 0, weapon: prim }, b = { x: spot.x, y: 9.7, z: spot.z - 30, yaw: 0 };
  const P = [{ id: 'a', name: 'Ann', pose: a }, { id: 'b', name: 'Bo', pose: b }]; arenaApply(g, { type: 'loadout', primary: prim }, 'Ann', P, t0); return { g, P, a, b }; };
const hit = (w, a, nn, ft, sc, extra = {}) => ({ type: 'hit', target: 'b', weapon: w, n: nn, ft, eye: [a.x, a.y, a.z], look: [Math.atan2(7.9 - a.y, 30), 0], pu: [0, 0], ia: weaponById(w).acc.stand, zone: 'chest', sc, ...extra });
const tryHit = (g, P, h, t) => { if (g.combat?.hp) g.combat.hp.bo = 100; if (g.combat?.down) delete g.combat.down.bo; try { return { r: combatApply(g, h, 'Ann', P, 'a', t), h }; } catch (e) { return { err: e.message, h }; } };
{ const t0 = 5e9, { g, P, a } = fresh('m4s', t0); let t = t0 + 5000;
  ok('host: the M4A1-S\'s mode is its default (on) with no record', weaponMode(g, 'Ann', 'm4s') === 1 && !g.combat.wm);
  const h1 = tryHit(g, P, hit('m4s', a, 1001, 100, 1), t); ok('a hit in the default mode (sc 1) counts, traced on', !h1.err && h1.h.sc === 1, h1.err);
  const sh = { n: 1001, wm: 0 }; t += 500; const ch = poseMode(g, 'Ann', sh, 'm4s', t);
  ok('a pose asking for the silencer off: taken and stamped; combat.wm.ann.m4s 0; the pose carries the host\'s mode', ch && weaponMode(g, 'Ann', 'm4s') === 0 && g.combat.wm.ann.m4s === 0 && sh.wm === 0 && lastSwitch(g, 'Ann').at === t, JSON.stringify(g.combat.wm));
  const tsw = t;
  const h2 = tryHit(g, P, hit('m4s', a, 1002, 700, 0), tsw + 1000); ok('a hit in the new mode 1 s into the 3.267 s detach: refused (Still detaching the silencer)', h2.err === 'Still detaching the silencer', h2.err);
  const h3 = tryHit(g, P, hit('m4s', a, 1003, 400, 1), tsw + 300); ok('a hit fired in the old mode just before the switch (arriving 300 ms after it): counts, traced on', !h3.err && h3.h.sc === 1, h3.err);
  const h4 = tryHit(g, P, hit('m4s', a, 1004, 3800, 0), tsw + 3267 - 600 + 10); ok('a hit in the new mode after the detach (less 600 ms slack): counts, traced off (sc 0)', !h4.err && h4.h.sc === 0, h4.err);
  const h5 = tryHit(g, P, hit('m4s', a, 1005, 4000, 1), tsw + 3400); ok('a hit claiming the silencer on again without a pose (held up past 1 s): judged in the host\'s mode (off), never a switch', !h5.err && h5.h.sc === 0 && weaponMode(g, 'Ann', 'm4s') === 0, JSON.stringify([h5.err, weaponMode(g, 'Ann', 'm4s'), lastSwitch(g, 'Ann')]));
  const on = { wm: 1 }; poseMode(g, 'Ann', on, 'm4s', tsw + 3500); const back = { wm: 0 }; poseMode(g, 'Ann', back, 'm4s', tsw + 3600);
  ok('the switch undone mid-way (pose wm 1, then 0 again): a cancel — the old mode at once, no wait', weaponMode(g, 'Ann', 'm4s') === 0 && !tryHit(g, P, hit('m4s', a, 1006, 4300, 0), tsw + 3700).err);
  ok('poseMode strips wm for a gun without modes / not owned', (() => { const s = { wm: 1 }; poseMode(g, 'Ann', s, 'ak', t); const s2 = { wm: 0 }; poseMode(g, 'Ann', s2, 'usps', t); return s.wm === undefined && (s2.wm === undefined || weaponMode(g, 'Ann', 'usps') === s2.wm); })());
  ok('shotMode for a gun without modes: the claim as sent (the R8 / scope sc unchanged)', shotMode(g, 'Ann', 'aug', 1, t).alt === 1 && shotMode(g, 'Ann', 'aug', 0, t).alt === 0);
  const big = tryHit(g, P, hit('m4s', a, 1007, 5000, 0, { pu: [4.5 * 1.3 * 25 / 21 - .2, 0] }), tsw + 5000); ok('the spray bound covers the bigger spray of the silencer off (×25/21)', big.err !== 'Recoil out of bounds', big.err); }
{ const t0 = 6e9, { g, P, a } = fresh('famas', t0); let t = t0 + 5000; try { arenaApply(g, { type: 'loadout', secondary: 'pistol' }, 'Ann', P, t0 + 10); } catch {}
  const s0 = tryHit(g, P, hit('pistol', a, 2001, 100, 0), t), s1 = tryHit(g, P, hit('pistol', a, 2002, 150, 0), t + 50);
  ok('host: the Glock-18 semi-automatic — rounds 50 ms apart are too fast (its 150 ms cycle)', !s0.err && /Too fast/.test(s1.err || ''), [s0.err, s1.err].join('|'));
  poseMode(g, 'Ann', { wm: 1 }, 'pistol', t + 200); ok('a pose asks for its burst: taken at once (CS2\'s burst toggle has no wait)', weaponMode(g, 'Ann', 'pistol') === 1);
  const b = [0, 50, 100].map((d, i) => tryHit(g, P, hit('pistol', a, 2003 + i, 1000 + d, 1), t + 1000 + d));
  ok('in burst mode: 3 rounds 50 ms apart pass the gate, each traced in the burst\'s mode (sc 1)', b.every(x => !x.err && x.h.sc === 1), b.map(x => x.err).join());
  const b4 = tryHit(g, P, hit('pistol', a, 2006, 1150, 1), t + 1150); ok('a 4th round 50 ms after the burst\'s last: too fast (the next burst 500 ms after the first round)', /Too fast/.test(b4.err || ''), b4.err);
  const b5 = tryHit(g, P, hit('pistol', a, 2007, 1500, 1), t + 1500); ok('the next burst 500 ms after the first round: counts', !b5.err, b5.err);
  const f0 = tryHit(g, P, hit('famas', a, 2008, 3000, 0), t + 3000), f1 = tryHit(g, P, hit('famas', a, 2009, 3030, 0), t + 3030);
  ok('the FAMAS automatic: 30 ms apart too fast (90 ms cycle)', !f0.err && /Too fast/.test(f1.err || ''), [f0.err, f1.err].join('|'));
  poseMode(g, 'Ann', { wm: 1 }, 'famas', t + 3100); const fb = [0, 75, 150, 225].map((d, i) => tryHit(g, P, hit('famas', a, 2010 + i, 4000 + d, 1), t + 4000 + d));
  ok('the FAMAS burst: 3 rounds 75 ms apart pass, a 4th 75 ms later does not', fb.slice(0, 3).every(x => !x.err && x.h.sc === 1) && /Too fast/.test(fb[3].err || ''), fb.map(x => x.err).join('|')); }
// ── The mode goes with the gun ───────────────────────────────────────────────────────────────────────────────────────
{ const t0 = 7e9, { g, P, a, b } = fresh('m4s', t0); let t = t0 + 5000; poseMode(g, 'Ann', { wm: 0 }, 'm4s', t);
  arenaApply(g, { type: 'drop', slot: 'primary' }, 'Ann', P, t + 4000); const it = (g.combat.ground || []).find(x => x.item === 'm4s');
  ok('dropped: the detached silencer lies with it (ground item wm 0); the dropper\'s record is gone', it && it.wm === 0 && !g.combat.wm?.ann?.m4s, JSON.stringify(it && { wm: it.wm }));
  b.x = it.x; b.z = it.z; let got = ''; try { got = arenaApply(g, { type: 'pickup', id: it.id }, 'Bo', P, t + 9000); } catch (e) { got = e.message; }
  ok('picked up: the new holder\'s M4A1-S has its silencer off', weaponMode(g, 'Bo', 'm4s') === 0, got);
  setWeaponMode(g, 'Ann', 'famas', 1); arenaApply(g, { type: 'loadout', primary: 'famas' }, 'Ann', P, t + 9500);
  ok('a gun bought comes in its default mode (no burst; a new M4A1-S with its silencer on)', weaponMode(g, 'Ann', 'famas') === 0);
  { const g3 = fresh('m4s', t0).g, P3 = [{ id: 'a', name: 'Ann', pose: { x: spot.x, y: 9.7, z: spot.z, yaw: 0, weapon: 'm4s' } }]; poseMode(g3, 'Ann', { wm: 0 }, 'm4s', t); arenaApply(g3, { type: 'drop', slot: 'primary' }, 'Ann', P3, t + 1000); const it3 = (g3.combat.ground || []).find(x => x.item === 'm4s');
    ok('(review) dropped 1 s into the detach: the switch never happened — it lies with its silencer on', it3 && it3.wm === undefined, JSON.stringify(it3 && { wm: it3.wm })); }
  const g2 = fresh('m4s', t0).g; setWeaponMode(g2, 'Ann', 'm4s', 1); ok('the default is never written (combat.wm stays small)', !g2.combat.wm?.ann); }
// ── (review) Another weapon drawn mid-switch: the host breaks the switch off too ──────────────────────────────────────
{ const t0 = 7.5e9, { g, P, a } = fresh('m4s', t0); let t = t0 + 5000;
  poseMode(g, 'Ann', { wm: 0 }, 'm4s', t); poseMode(g, 'Ann', {}, 'knife', t + 500);
  ok('host: the knife drawn 0.5 s into the detach — the switch broken off, the silencer stays on', weaponMode(g, 'Ann', 'm4s') === 1 && lastSwitch(g, 'Ann').cancelled === true);
  const s = { wm: 1 }; poseMode(g, 'Ann', s, 'm4s', t + 6000); const h = tryHit(g, P, hit('m4s', a, 3001, 7000, 1), t + 7200);
  ok('…drawn again 6 s later (pose wm 1): no new switch, a hit at once counts with the silencer on', s.wm === 1 && !h.err && h.h.sc === 1, h.err);
  t += 1e5; poseMode(g, 'Ann', { wm: 0 }, 'm4s', t); poseMode(g, 'Ann', {}, 'knife', t + 3267 - 200);
  ok('host: put away 200 ms before WPN_SILENCER_DETACH — broken off', weaponMode(g, 'Ann', 'm4s') === 1);
  const s2 = { wm: 0 }; poseMode(g, 'Ann', s2, 'm4s', t + 5000); const h2 = tryHit(g, P, hit('m4s', a, 3002, 9000, 0), t + 5100);
  ok('…but the shooter saw the clip end (its clock a pose ahead: pose wm 0): the silencer off with no second wait', s2.wm === 0 && weaponMode(g, 'Ann', 'm4s') === 0 && !h2.err && h2.h.sc === 0, h2.err);
  t += 1e5; poseMode(g, 'Ann', { wm: 1 }, 'm4s', t); poseMode(g, 'Ann', {}, 'knife', t + 3433 + 200);
  ok('host: put away 200 ms after WPN_SILENCER_ATTACH — the switch stands', weaponMode(g, 'Ann', 'm4s') === 1 && !lastSwitch(g, 'Ann').cancelled);
  const s3 = { wm: 0 }; poseMode(g, 'Ann', s3, 'm4s', t + 6000); const h3 = tryHit(g, P, hit('m4s', a, 3003, 12000, 0), t + 6100);
  ok('…the shooter\'s clock behind (it broke the switch off: pose wm 0): taken back with no wait', weaponMode(g, 'Ann', 'm4s') === 0 && !h3.err && h3.h.sc === 0, h3.err);
  t += 1e5; poseMode(g, 'Ann', { wm: 1 }, 'm4s', t); const h4 = tryHit(g, P, hit('m4s', a, 3004, 15000, 1), t + 3433 - 500); poseMode(g, 'Ann', {}, 'knife', t + 3433 - 400);
  ok('a hit taken in the new mode (inside the slack), then the knife before the host\'s moment: the switch stands (the shooter\'s was over)', !h4.err && h4.h.sc === 1 && weaponMode(g, 'Ann', 'm4s') === 1 && !lastSwitch(g, 'Ann').cancelled, h4.err); }
{ T = 9e6; const t0 = 9e9, { g, P: HP, a } = fresh('m4s', t0); const { P, reports, hostState } = rig(['m4s', 'knife'], { at: [a.x, a.y, a.z] }); let hostT = t0 + 5000, seenR = 0, inHand = 'm4s'; const verdicts = [];
  const flush = () => { const sh = P.poseShot(0, 0); poseMode(g, 'Ann', sh, inHand, hostT); hostState.wm = g.combat.wm?.ann; P.sync(); for (; seenR < reports.length; seenR++) { const res = tryHit(g, HP, { ...reports[seenR] }, hostT); verdicts.push({ sc: res.h.sc, err: res.err || null }); } };
  const go = ms => { for (let k = 0; k < ms; k += 16) { step(P, 16); hostT += 16; if (k % 32 === 0) flush(); } flush(); };
  go(200); P.button(2, true, T); P.button(2, false, T); go(500); P.equip('knife'); inHand = 'knife'; go(4000); P.equip('m4s'); inHand = 'm4s'; go(1500);
  ok('replay (host synced): detach, the knife 0.5 s in, 4 s later the M4A1-S again — the silencer still on, shooter and host', P.weaponMode === 1 && weaponMode(g, 'Ann', 'm4s') === 1, [P.weaponMode, weaponMode(g, 'Ann', 'm4s')].join());
  P.button(0, true, T); P.button(0, false, T); go(200);
  ok('…a shot then: quiet, judged with the silencer on, not refused', verdicts.length === 1 && verdicts[0].sc === 1 && !verdicts[0].err, JSON.stringify(verdicts)); }
// ── A scripted replay: the shooter's shots, poses and hits, through the host ──────────────────────────────────────────
{ T = 8e6; const t0 = 8e9, { g, P: HP, a } = fresh('m4s', t0); const { P, reports } = rig(['m4s'], { at: [a.x, a.y, a.z] }); let hostT = t0 + 5000, seenR = 0; const verdicts = [];
  const flush = () => { const sh = P.poseShot(0, 0); poseMode(g, 'Ann', sh, 'm4s', hostT); for (; seenR < reports.length; seenR++) { const r = reports[seenR]; const res = tryHit(g, HP, { ...r }, hostT); verdicts.push({ sc: res.h.sc, err: res.err || null }); } return sh; };
  const go = ms => { for (let k = 0; k < ms; k += 16) { step(P, 16); hostT += 16; if (k % 32 === 0) flush(); } flush(); };
  P.button(0, true, T); P.button(0, false, T); go(200);
  P.button(2, true, T); P.button(2, false, T); go(100); P.button(0, true, T); P.button(0, false, T); go(3400);
  P.button(0, true, T); P.button(0, false, T); go(300); g.combat.hp.bo = 100; g.combat.down = {};
  P.button(2, true, T); P.button(2, false, T); go(3600); P.button(0, true, T); P.button(0, false, T); go(200);
  const sc = verdicts.map(v => v.sc + (v.err ? '!' + v.err : '')).join(',');
  ok('replay: on (sc 1) → detach → a shot after WPN_SILENCER_DETACH judged off (sc 0) → attach → judged on; the click during the switch never fired; no hit refused', verdicts.length === 3 && verdicts[0].sc === 1 && verdicts[1].sc === 0 && verdicts[2].sc === 1 && verdicts.every(v => !v.err), sc);
  ok('…and the host\'s mode equals the shooter\'s at the end', weaponMode(g, 'Ann', 'm4s') === P.weaponMode); }

// b17: the shots a pose's counter stands for (multiplayer.js draws and plays them) — only a step forward.
{ const S = M.shotsSince;
  ok('shotsSince: the next number is one shot, three on are three, the same number none', S(1000000, 1000001) === 1 && S(1000000, 1000003) === 3 && S(1000000, 1000000) === 0);
  ok('shotsSince: a counter that starts again is no shot (a bot built anew on a map change: 57 → 0; a page that joined again: another random start, lower or far higher)', S(57, 0) === 0 && S(300000123, 1000007) === 0 && S(1000007, 300000123) === 0, [S(57, 0), S(300000123, 1000007), S(1000007, 300000123)]);
  ok('shotsSince: one number back and forward again (an older pose drawn late) draws one shot, not three and one', S(1000005, 1000004) === 0 && S(1000004, 1000005) === 1);
  ok('shotsSince: the numbers wrap at 1e9 (lan/room.mjs), the first one seen draws nothing', S(999999999, 1) === 2 && S(undefined, 1000000) === 0 && S(1000000, undefined) === 0);
  const src = (await import('node:fs')).readFileSync(new URL('../dist/multiplayer.js', import.meta.url), 'utf8');
  ok('multiplayer.js draws another player\'s shots by shotsSince only (no "any other number is a shot")', src.includes('shotsSince(model.shotN,sh.n)') && !src.includes('sh.n!==model.shotN')); }

console.log(`gd-weapon-modes: ${n} checks passed`);
