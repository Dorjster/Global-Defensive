// Global Defensive · the C4's explosion as every computer sees and hears it (b9) — CS2's new explosion wave, from the
// host's r.boom (or r.planted) and the host's clock (host-clock.js hostNow): a late page draws the wave where it is now,
// nothing extra is sent. arena-ui.js calls start() once when the round ends by the bomb.
//   · the fireball, sparks and smoke: arena-nades-view.js explosion() as before;
//   · the wave: on a composer, the refraction disc + the arrival smear and exposure (gd-c4-wave-pass.js, WAVE_POST); on
//     Low / Very Low (or no composer) an additive ring sprite of the same radius r(t) = 225 + 2100 t HU instead;
//   · sound: CS2's c4.shockwave.boom (+ c4.explode.close) and c4.shockwave.hit (+ debris) at detonation when imported
//     (the hit's own 0.5 s build-up lands it with the wave: spec §1), and the Shockwave mix layer: everything else in the
//     world down to 0 until 2.55 s, back by 5.07 s (soundmixers.txt; spatial-audio duckLayer). Not imported: the old
//     c4.explode / synth (explosion()), and the flashbang's dull duck at the wave's arrival (our stand-in);
//   · the red death screen (explosion_screen_c4_red: in .1 s, 6.6 s, out .5 s) when the blast killed you (your down
//     record's wid 'c4'), over the death cam's own tint;
//   · the HP drop, the damage indicator toward the bomb and the kill feed row come from the host's hurt (combat.hp / hx /
//     hxr / feed) as for any hit — nothing here.
import * as THREE from './three.module.js';
import { WAVE, waveRadius, spriteAlpha, redAlpha, RED, HU, arriveAt } from './gd-c4-blast.js';
import { WAVE_POST } from './gd-c4-wave-pass.js';
import { gdPlay } from './gd-sounds.js';
import { duckLayer, duck, listenerAt } from './spatial-audio.js';
import { gdPresetNow } from './gd-preset.js';

// The Shockwave layer's gain on the world (1 − max of the boom's and the hit's layer amounts: boom 1 to .387 s, 0 at
// 3.01 s; hit 0 → 1 at .512 s, held to 2.55 s, 0 at 5.07 s — game_sounds_weapons.vsndevts).
export const SHOCK_DUCK = [[.02, 0], [2.55, 0], [5.07, 1]];
export const isLow = () => { const n = gdPresetNow?.()?.name; return n === 'Low' || n === 'Very Low' || n === 'Lowest'; };
let ringTex = null, lastBg = '';
function ringTexture() { if (ringTex) return ringTex; const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);   // (a thick bright band at the front over a faint warm fill: visible on Low at the recording's radius)
  g.addColorStop(0, 'rgba(255,255,255,.06)'); g.addColorStop(.55, 'rgba(255,255,255,.14)'); g.addColorStop(.74, 'rgba(255,255,255,.6)'); g.addColorStop(.9, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); ringTex = new THREE.CanvasTexture(c); return ringTex; }
export function createC4WaveView({ group, hostNow, me, game, explosion, camera = null, doc = typeof document !== 'undefined' ? document : null, low = isLow }) {   // (low: the preset test — Low / Very Low draw the ring sprite)
  let boom = null, raf = 0, ring = null, red = null, redAt = -1, arrived = false;
  // CS2's warp picture, once (tools/import-cs2-c4fx.mjs → user-assets models.c4fx.warp); else the pass's own ring.
  if (doc && typeof fetch === 'function') import('./user-assets.js').then(({ userAssets, userAssetURL }) => userAssets().then(ua => { const F = ua?.models?.c4fx; if (!F?.warp) return;
    new THREE.TextureLoader().load(userAssetURL(ua, F.warp), t => { t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; WAVE_POST.warp = t; }); })).catch(() => {});
  WAVE_POST.clock = hostNow;
  function redLayer() { if (red || !doc?.body) return red; red = doc.createElement('div'); red.id = 'gd-c4-red'; red.style.cssText = `position:fixed;inset:0;z-index:30;pointer-events:none;background:rgb(${RED.rgb.join(',')});mix-blend-mode:multiply;opacity:0`; doc.body.appendChild(red); return red; }
  let flash = null; function flashLayer() { if (flash || !doc?.body) return flash; flash = doc.createElement('div'); flash.id = 'gd-c4-flash'; flash.style.cssText = 'position:fixed;inset:0;z-index:29;pointer-events:none;background:#fff;mix-blend-mode:screen;opacity:0'; doc.body.appendChild(flash); return flash; }
  function frame() { raf = 0; if (!boom) return; const now = hostNow(), t = (now - boom.at) / 1000;
    // the ring sprite (Low, or no composer): radius r(t), the disc's alpha
    if (ring) { const a = spriteAlpha(t); if (a > 0) { const r = waveRadius(t) * HU; ring.scale.set(2 * r, 2 * r, 1); ring.material.opacity = Math.min(1, a * .9); ring.visible = true; } else { ring.visible = false; ring.removeFromParent(); ring.material.dispose(); ring = null; } }
    // the front at your ear: no CS2 files → the old dull duck as it passes (our stand-in for the Shockwave layer)
    const ear = boom.ear || (boom.cs2 ? null : listenerAt()); if (!arrived && !boom.cs2 && ear) { const d = Math.hypot(ear.x - boom.x, ear.y - (boom.y || 0), ear.z - boom.z) / HU; if (now >= arriveAt(boom.at, d)) { arrived = true; if (d < 2000) duck(Math.min(1, 1.3 - d / 2000), 1.6); } }
    // no composer: the arrival's +12 % exposure as a screen-blended white layer (the pass does it otherwise)
    if (boom.noPass) { const e = boom.ear2 ??= listenerAt(); if (e) { const tA = (arriveAt(boom.at, Math.hypot(e.x - boom.x, e.y - boom.y, e.z - boom.z) / HU) - boom.at) / 1000, u = t - tA, a = u >= 0 && u < WAVE.expoLife ? WAVE.expo * (1 - u / WAVE.expoLife) : 0, F = flashLayer(); if (F) F.style.opacity = a.toFixed(3); } }
    // the red screen: you died to the blast
    const dn = game()?.combat?.down?.[me()]; if (dn?.wid === 'c4' && Number.isFinite(dn.at) && dn.at >= boom.at - 50) { if (redAt !== dn.at) redAt = dn.at; const L = redLayer(); if (L) { const a = redAlpha((now - redAt) / 1000), tint = doc.getElementById('gd-dc-tint'), dc = tint && !tint.hidden ? Math.max(0, Math.min(1, +tint.style.opacity || 0)) : 0, s = a / (RED.a * RED.scale);
      // one multiply layer at full opacity, its colour each channel's factor: over the death cam's tint (dc) the fitted .25 of
      // CS2's red; alone (the cam's tint fading out, ~3 s) RED.solo — blended by the tint's own opacity, so nothing jumps
      let bg = ''; for (let k = 0; k < 3; k++) { const fd = 1 - a + a * RED.rgb[k] / 255, fs = 1 - s + s * RED.solo[k] / 255; bg += (k ? ',' : '') + Math.round(255 * (dc * fd + (1 - dc) * fs)); } bg = 'rgb(' + bg + ')';
      if (bg !== lastBg) { lastBg = bg; L.style.background = bg; } L.style.opacity = a > 0 ? '1' : '0'; L.dataset.a = a.toFixed(3); } }   // (the multiply layer's opacity: RED.a × RED.scale at most)
    else if (red) red.style.opacity = '0';
    if (t < 8) raf = requestAnimationFrame(frame); else stop(); }
  function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; if (red) red.style.opacity = '0'; if (flash) flash.style.opacity = '0'; if (ring) { ring.removeFromParent(); ring.material.dispose(); ring = null; } WAVE_POST.boom = null; boom = null; }
  return {
    get boom() { return boom; },
    // The bomb went off: b = { x, y, z, at (host ms) } (r.boom; an older host: r.planted with at = explodeAt).
    start(b, ear = null) { if (!b || !Number.isFinite(b.x + b.z)) return false; const at = Number.isFinite(+b.at) ? +b.at : hostNow(); if (boom && boom.at === at) return false; stop();
      const late = hostNow() - at; boom = { x: +b.x, y: +b.y || 0, z: +b.z, at, cs2: false, ear }; arrived = false; redAt = -1;
      if (late < 2500) { const pos = { x: boom.x, y: boom.y + 2, z: boom.z };
        const cs2 = late < 400 && gdPlay('c4.shockwave.boom', { at: pos, ring: true, key: 'c4sw:' + at }); boom.cs2 = !!cs2;
        if (cs2) { gdPlay('c4.shockwave.hit', { at: pos, ring: true, key: 'c4sh:' + at }); duckLayer(SHOCK_DUCK); }
        if (late < 1200) explosion?.(group, boom, 4, !!cs2, true); }
      WAVE_POST.boom = boom; WAVE_POST.low = !!low(); const noPass = !(performance.now() - WAVE_POST.alive < 1000); boom.noPass = noPass;   // (no composer — a preset or map without post-processing: the sprite, and a CSS flash at the arrival)
      if ((WAVE_POST.low || noPass) && group && late < WAVE.spriteLife * 1000) { ring = new THREE.Sprite(new THREE.SpriteMaterial({ map: ringTexture(), color: new THREE.Color(WAVE.tint[0] / 255, WAVE.tint[1] / 255, WAVE.tint[2] / 255), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 })); ring.position.set(boom.x, boom.y + 1, boom.z); ring.visible = false; group.add(ring); }
      if (typeof requestAnimationFrame === 'function') raf = requestAnimationFrame(frame); return true; },
    stop,
  };
}
