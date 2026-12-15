// The M menu's side portraits (arena-ui.js team cards): one picture per side, rendered once at run time from the model
// the match itself draws — the user's own imported CS2 agents when this page has them (cs2-agents.js, from their install
// into user-assets: never shipped), else the soldiers that ship with the game (gd-soldiers.js, our own designs). Rendered
// with the page's own WebGLRenderer into a small render target the first time the menu opens (never at boot, never per
// frame), read back once, kept as an object URL for the session. Any failure — no renderer (a test page), a lost
// context, the Very Low preset (software rendering: a 1 s stall for a menu picture is not worth it) — resolves null and
// the card shows SILHOUETTE instead: an outline of our own drawing, filled with the side's colour.
import * as THREE from './three.module.js';
import { loadAgents, hasAgent, makeAgent } from './cs2-agents.js';
import { makeSoldier } from './gd-soldiers.js';
import { gdPresetNow } from './gd-preset.js';

// The HUD's side colours (gd-hud-prefs.js TEAM_COLOR) — the rim light behind each portrait.
export const SIDE_TINT = Object.freeze({ t: 0xeabe54, ct: 0x96c8fa });
// Our own figure, 120 × 180: a helmeted (CT) or hooded (T) operator, three-quarter, rifle across the chest. currentColor fills.
const BODY = 'M44 64c-10 3-18 9-22 20l-8 40c-1 6 3 9 8 8l8-2-2 50h20l4-36 4 36h20l-1-50 9 2c5 1 8-3 7-8l-7-40c-4-11-12-17-22-20l-9 6z';
const GUN = 'M8 104l78-30 4 6-14 6 2 6-8 3-2-6-56 22z';
const HEAD = { ct: 'M38 30c0-14 9-22 21-22s21 8 21 22v6H38zM40 36h38l-2 14c-2 9-9 14-17 14s-15-5-17-14z', t: 'M38 34c0-16 9-26 21-26s21 10 21 26c0 16-9 30-21 30S38 50 38 34zM44 30h30v7H44z' };
export const SILHOUETTE = side => `<svg class="ag-sil" viewBox="0 0 120 180" aria-hidden="true"><path fill="currentColor" d="${HEAD[side] || HEAD.ct}"/><path fill="currentColor" d="${BODY}"/><path fill="currentColor" fill-opacity=".55" d="${GUN}"/>${side === 't' ? '<path d="M45 30h28v6H45z" fill="#000" fill-opacity=".5"/>' : '<path d="M43 37h32v7H43z" fill="#000" fill-opacity=".55"/>'}</svg>`;

const W = 360, H = 540, SS = 2;   // (the picture's size; drawn at 2× and scaled down: edges smoothed without an MSAA target to resolve)
const cache = new Map();   // side:source → Promise<url | null>
// linear → sRGB for the read-back (a render target gets the renderer's linear output: no output transform, no tone mapping)
const LUT = new Uint8ClampedArray(256); for (let i = 0; i < 256; i++) { const c = i / 255; LUT[i] = Math.round(255 * (c <= .0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - .055)); }

export const portraitSource = side => hasAgent(side) ? 'agent' : 'soldier';
// The side's portrait: resolves an object URL (cached per side and model source), or null — the caller keeps SILHOUETTE.
export function sidePortrait(side, { renderer = globalThis.__infra?.renderer } = {}) {
  if (side !== 't' && side !== 'ct') return Promise.resolve(null);
  if (!renderer?.readRenderTargetPixelsAsync || typeof document === 'undefined' || /^(Very Low|Lowest)$/.test(gdPresetNow()?.name || '')) return Promise.resolve(null);
  return loadAgents().catch(() => null).then(() => { const k = side + ':' + portraitSource(side); let p = cache.get(k); if (!p) { p = (queue = queue.then(() => nextFrame()).then(() => render(renderer, side))).catch(e => { console.warn('team portrait', side, e?.message); return null; }); cache.set(k, p); } return p; });
}
// (in its own animation frame: the menu is drawn first, the picture lands a frame later — never inside the game's render)
let queue = Promise.resolve();   // (1.9.8: the two portraits one after the other — together they landed in the same frame)
const nextFrame = () => new Promise(r => typeof requestAnimationFrame === 'function' ? requestAnimationFrame(() => r()) : setTimeout(r, 0));

async function render(renderer, side) {
  const p = { name: 'menu-' + side, pose: {} }, a = hasAgent(side) ? makeAgent(p, side, { lightAt: () => 1 }) : makeSoldier(p, side); if (!a?.g) return null;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(24, W / H, .5, 500), rt = new THREE.WebGLRenderTarget(W * SS, H * SS, { depthBuffer: true });
  try {
    a.setWeapon?.(side === 't' ? 'ak' : 'm4'); a.update?.(1 / 60, { aim: 'rifle', speed: 0, crouch: false, dead: false });
    scene.add(new THREE.HemisphereLight(0xbfd4e6, 0x1a1410, 1.1)); const key = new THREE.DirectionalLight(0xfff1dc, 2.2); key.position.set(-6, 9, -10); scene.add(key);
    const rim = new THREE.DirectionalLight(SIDE_TINT[side], 3.2); rim.position.set(5, 6, 12); scene.add(rim);   // (the side's colour from behind: the outline that reads on the dark card)
    a.g.rotation.y = side === 't' ? .45 : -.45; scene.add(a.g); a.g.updateMatrixWorld(true);
    // Framed on the drawn body only (meshes shown — never a name sprite or a hidden helper above it): head to the boots,
    // the lower third under the card's caption.
    const box = new THREE.Box3(), shown = o => { for (let q = o; q; q = q.parent) if (!q.visible) return false; return true; };
    a.g.traverse(o => { if ((o.isMesh || o.isSkinnedMesh) && !o.isSprite && shown(o)) box.expandByObject(o, true); }); if (box.isEmpty()) box.setFromObject(a.g);
    const h = Math.max(1, box.max.y - box.min.y), cx = (box.min.x + box.max.x) / 2, cz = (box.min.z + box.max.z) / 2, top = box.max.y + h * .06, span = h * 1.02, cy = top - span / 2;
    const dist = span / 2 / Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)); cam.position.set(cx, cy + h * .05, cz - dist); cam.lookAt(cx, cy, cz); cam.updateMatrixWorld(true);   // (the models face −z: the camera in front of them)
    // (1.9.8: nothing in this picture blocks a frame — the gate measured 110 ms in one frame when the team menu first opened, more on a
    // weak laptop: the agent's shaders for these lights compile in the background (compileAsync: KHR_parallel_shader_compile where the
    // driver has it), the draw has its own frame, and the read-back waits on a fence instead of stalling (readRenderTargetPixelsAsync))
    try { await renderer.compileAsync(scene, cam); } catch {}
    // its textures go to the GPU one a frame (initTexture) before the draw: uploaded inside the draw they cost it 35–50 ms
    if (renderer.initTexture) { const seen = new Set(); a.g.traverse(o => { for (const m of [].concat(o.material || [])) for (const k in m) { const v = m[k]; if (v?.isTexture && !seen.has(v)) seen.add(v); } }); for (const tx of seen) { await nextFrame(); try { renderer.initTexture(tx); } catch {} } }
    await nextFrame();
    const was = renderer.getRenderTarget(), cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha(), ac = renderer.autoClear;
    try { renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.autoClear = true; renderer.clear(true, true, true); renderer.render(scene, cam); }
    finally { renderer.setRenderTarget(was); renderer.setClearColor(cc, ca); renderer.autoClear = ac; }
    const buf = new Uint8Array(W * SS * H * SS * 4); await renderer.readRenderTargetPixelsAsync(rt, 0, 0, W * SS, H * SS, buf); await nextFrame();   /* (the pixels' conversion in a frame of its own) */
    const big = document.createElement('canvas'); big.width = W * SS; big.height = H * SS; const bx = big.getContext('2d'), img = bx.createImageData(W * SS, H * SS), row = W * SS * 4;
    let any = false; for (let y = 0; y < H * SS; y++) { const src = (H * SS - 1 - y) * row, dst = y * row; for (let i = 0; i < row; i += 4) { const al = buf[src + i + 3]; if (al) any = true; img.data[dst + i] = LUT[buf[src + i]]; img.data[dst + i + 1] = LUT[buf[src + i + 1]]; img.data[dst + i + 2] = LUT[buf[src + i + 2]]; img.data[dst + i + 3] = al; } }   // (flipped: GL's rows run bottom-up)
    if (!any) return null;   // (nothing drawn — a context lost, a model without its textures yet: the silhouette)
    bx.putImageData(img, 0, 0); const out = document.createElement('canvas'); out.width = W; out.height = H; const ox = out.getContext('2d'); ox.imageSmoothingQuality = 'high'; ox.drawImage(big, 0, 0, W, H);
    return new Promise(r => out.toBlob(b => r(b ? URL.createObjectURL(b) : null), 'image/png'));
  } finally { rt.dispose(); scene.remove(a.g); try { a.dispose?.(); } catch {} }   // (dispose: the dress's own — agents keep their shared template geometry, cs2-agents.js cloneSkinned)
}
