// The day after a night (GD 1.9.8 — gd-night-view.js, cs2-render.js DAY_LIGHT, gd-exposure.js GD_LOOK_DAY; GAME-RULES 9):
// Night Defuse builds its look from the map's day profile — the values its loader set, which night never writes — and the
// day is rebuilt from it on leaving, whatever happened in between: same map, another night map, a day map with no fog.
// The browser half (tests/browser/gd-day-after-night-shots.mjs) compares real pictures and every lighting value.
import assert from 'node:assert/strict';
import * as THREE from '../dist/three.module.js';
import { BAKED, DAY_LIGHT } from '../dist/cs2-render.js';
import { GD_LOOK, GD_LOOK_DAY, setLook } from '../dist/gd-exposure.js';
import { createNightView } from '../dist/gd-night-view.js';
let n = 0; const ok = (name, c, d = '') => { n++; assert(c, name + (d ? ' · ' + d : '')); };
const hex = c => c.getHexString();
// A map's loader, as cs2-render.js prepare does it: the sun, the fog, the exposure — then the profile.
function load(id, { sun, fog, fogG, fogC, lo, hi }) {
  BAKED.uSun.value.setRGB(...sun); BAKED.uFogOn.value = fog; BAKED.uFogGc.value.setRGB(...fogG); BAKED.uFogCc.value.setRGB(...fogC);
  setLook(id, { volume: { minexposure: lo, maxexposure: hi }, bloom: { m_flBloomStrength: .3 } }, hi);
  DAY_LIGHT.set = true; DAY_LIGHT.id = id; DAY_LIGHT.sun.copy(BAKED.uSun.value); DAY_LIGHT.fogOn = BAKED.uFogOn.value; DAY_LIGHT.fogG.copy(BAKED.uFogGc.value); DAY_LIGHT.fogC.copy(BAKED.uFogCc.value);
}
const snap = () => ({ sun: hex(BAKED.uSun.value), fog: BAKED.uFogOn.value, fogG: hex(BAKED.uFogGc.value), fogC: hex(BAKED.uFogCc.value), lo: GD_LOOK.lo, hi: GD_LOOK.hi, use: GD_LOOK.use, bloom: JSON.stringify(GD_LOOK.bloom) });
const game = { mode: 'arena', arena: { kind: 'defuse', night: false, map: 'mirage' } };
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(); scene.userData.outdoor = { sun: 0xffffff, sunK: 1, hemiK: 1 };
const view = createNightView({ scene, camera, game: () => game, owned: () => true });
const MIRAGE = { sun: [1, .9, .7], fog: 1, fogG: [.6, .7, .8], fogC: [.5, .6, .7], lo: .8, hi: 1.6 };
const NUKE = { sun: [.9, .95, 1], fog: 0, fogG: [0, 0, 0], fogC: [0, 0, 0], lo: 2, hi: .9 };   // (no fog; Nuke's exposure range is reversed)

// ── Same map: day → night → day ──
load('mirage', MIRAGE); view.frame(); const day1 = snap(); const outdoor = scene.userData.outdoor;
game.arena.night = true; view.frame(); view.frame();
ok('night: the sun out, the fog off, the exposure held at the bottom', BAKED.uSun.value.r === 0 && BAKED.uFogOn.value === 0 && GD_LOOK.lo === .8 && GD_LOOK.hi === .8, JSON.stringify(snap()));
ok('night never wrote the day profile', hex(DAY_LIGHT.sun) === day1.sun && DAY_LIGHT.fogOn === 1 && GD_LOOK_DAY.lo === .8 && GD_LOOK_DAY.hi === 1.6);
game.arena.night = false; view.frame();
ok('day again: every value as the map loaded it', JSON.stringify(snap()) === JSON.stringify(day1), JSON.stringify(snap()) + ' vs ' + JSON.stringify(day1));
ok('day again: the outdoor lights object back', scene.userData.outdoor === outdoor);

// ── Night on one map, night on another with no fog, then day on that one (the old put-back turned its fog on) ──
game.arena.night = true; view.frame(); game.arena.map = 'nuke'; load('nuke', NUKE); view.frame(); view.frame();
ok('night on the second map: its own night (sun out, exposure at its range\'s bottom)', BAKED.uSun.value.r === 0 && GD_LOOK.lo === .9 && GD_LOOK.hi === .9);
game.arena.night = false; view.frame(); const nukeDay = snap();
ok('day on the second map: no fog (it has none), its own sun and exposure', nukeDay.fog === 0 && nukeDay.sun === new THREE.Color(...NUKE.sun).getHexString() && nukeDay.lo === 2 && nukeDay.hi === .9, JSON.stringify(nukeDay));

// ── The goggles' bloom (nightLook again mid-night) does not reach the day ──
game.arena.map = 'mirage'; load('mirage', MIRAGE); game.arena.night = true; view.frame(); view.frame();
const B0 = GD_LOOK.bloom; ok('the goggles switch on', view.toggleNV() === true && JSON.stringify(GD_LOOK.bloom) !== JSON.stringify(B0)); game.arena.night = false; view.frame();
ok('after goggles at night, the day\'s bloom is the map\'s own', JSON.stringify(GD_LOOK.bloom) === day1.bloom && GD_LOOK.lo === .8 && GD_LOOK.hi === 1.6, JSON.stringify(GD_LOOK.bloom) + ' night ' + JSON.stringify(B0));

// ── A day match never touches anything ──
const before = JSON.stringify(snap()); for (let i = 0; i < 5; i++) view.frame(); ok('by day, frame() changes nothing', JSON.stringify(snap()) === before);
console.log(`PASS: gd-day-after-night · ${n} checks (same map, another night map without fog, goggles' bloom, day untouched)`);
