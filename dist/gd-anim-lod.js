// Global Defensive: how often a remote player's CS2 agent is animated (multiplayer.js, every frame per body). A weak
// Windows laptop is CPU-bound in a 10-player fight (package W: an i5-11th-gen's main thread ≈ 2.5× an M3's), and each
// agent's mixer blends ~80 clips over ~90 bones. In view and within 160 units (≈ 1 000 HU, most fights): every frame —
// their legs at 30 fps read as stutter at mid range (v49). Farther, or out of view (behind you, off the screen's sides —
// they still cast their live sun shadows and are heard, so not frozen): every other frame with twice the step, as the
// far ones already were. Allocation-free: one view test per page, refreshed once per frame.
// v53 stage 6: on the Low / Very Low presets (gd-preset.js lodM 15 m) the full-rate range is 15 m (91 units: 1 unit = 16.5 cm)
// instead of 160 units — CS2's agents farther than that move every other frame with twice the step, as the far ones above.
import * as THREE from './three.module.js';
import { gdPresetNow } from './gd-preset.js';

export const NEAR_FULL = 160;
// dt to animate with this frame, 0 = not this frame. far: distance to the camera; seen: in the view frustum; skip: the
// body's own frame counter (odd / even).
export const UNITS_PER_M = 100 / 16.5;
export const nearFull = () => { const m = gdPresetNow().lodM; return m > 0 ? Math.min(NEAR_FULL, m * UNITS_PER_M) : NEAR_FULL; };
// changed: his death state differs from the one last drawn (he just died or came back) — that frame is always drawn
// (1.9.4 AGENTS round 4: a far or unseen body skipped on it lay in its ragdoll for a frame at his spawn while his hit boxes stood).
export function agentAnimDt(far, seen, skip, dt, changed = false) { return far < nearFull() && seen ? dt : skip % 2 === 0 ? dt * 2 : changed ? dt : 0; }
// The camera's view as a frustum, refreshed by frame(); seen(x, y, z) for a standing body's feet at (x, y, z): a sphere
// round its middle (72 HU tall ≈ 11 units: centre 5.5 up, radius 7 — a gun held out included).
export function createViewTest(camera) {
  const fr = new THREE.Frustum(), pm = new THREE.Matrix4(), sp = new THREE.Sphere(new THREE.Vector3(), 7);
  return {
    frame() { pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); fr.setFromProjectionMatrix(pm); },   // (the view of the last frame drawn: a frame old at most)
    seen(x, y, z) { sp.center.set(x, y + 5.5, z); return fr.intersectsSphere(sp); },
  };
}
// (1.9.2 ITEM 14) Which of an agent's three levels of detail to draw (tools/make-cs2-agent-lods.mjs: LOD0 CS2's own mesh,
// LOD1 half its triangles, LOD2 a fifth to a third (UV seams never move) — the same vertices, textures and skin) by its distance to the camera
// (game units) [GD]: the full mesh within 12 m, LOD1 to 30 m, LOD2 beyond — at 30 m one pixel of a 1080p view (74° up
// and down) is ~4 cm, LOD2's largest deviation ~10 cm. On the Low / Very Low presets (lodM: 15 m) each step comes at half
// the distance (6 m / 15 m). Agents without levels (the fallback models) ignore it.
export const AGENT_LOD_M = Object.freeze([12, 30]);
export function agentLodOf(far) { const low = gdPresetNow().lodM > 0, m = far / UNITS_PER_M * (low ? 2 : 1); return m < AGENT_LOD_M[0] ? 0 : m < AGENT_LOD_M[1] ? 1 : 2; }
