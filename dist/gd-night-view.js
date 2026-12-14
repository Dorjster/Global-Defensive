// Night Defuse on this page (gd-night.js): the night look, the flashlights and the night vision goggles' switch. Made once
// by lab.js; frame() each frame before the draw. Nothing here runs outside a Night Defuse match: by day frame() only
// checks the flag (and puts the day back once, on leaving a night match).
//  · The look (per map, uniforms only — no program change, nothing compiled): CS2's sun becomes a faint cool moon
//    (BAKED.uSun), its baked light its moonlit share plus the lamps' pools (gd-night-shade.js gdNightIrr, the lamp mask
//    built once per map from gd-night-lamps.js, a 256² texture), the map's fog and water dark, the sky dome night blue,
//    the auto exposure held at the bottom of the map's range (gd-exposure.js GD_LOOK: it can't brighten night back to
//    day), the bloom's threshold lowered so lamps and beams glow, three.js's sun / sky / fill for players and props dim
//    (scene.userData.outdoor), the live sun shadows off (lab.js), the smoke's light dim.
//  · The flashlights: yours from your gun (your view's lower right) along your look while you live and it's on; the
//    others' from their gun's muzzle (their CS2 agent's, else their eye) along their look, eased. The baked map takes the
//    nearest that matter (gd-night.js pickSpots) in its FLASH.slots fixed slots; every other light shows as a glow at the
//    gun (a sprite pool), the chosen ones with a faint beam (a cone pool) — what gives a player away. Players and your gun
//    are lit by the same lights on the CPU (NIGHT_RT.spotAt: cs2-agents.js / skin-render.js read the map's light there).
//  · The goggles (bought: arena-defuse.js 'buy-nv'): V switches them while you own them (gd-nv-pass.js, the composer's
//    one extra pass); they go off when you lose them.
import * as THREE from './three.module.js';
import { BAKED } from './cs2-render.js';
import { GD_LOOK } from './gd-exposure.js';
import { coneAt, NIGHT_U, NIGHT_WATER_U, NIGHT_BLACK, setSpot, spotOff } from './gd-night-shade.js';
import { NV_U, NV_GAIN } from './gd-nv-pass.js';
import { NV_PRICE, isNight, moonOf, moonScale, NIGHT_RT, NIGHT_LOOK, FLASH, STRONG, hasStrong, lampsFor, lampMask, maskBox, pickSpots } from './gd-night.js';
import { NIGHT_LAMPS } from './gd-night-lamps.js';
import { ARENA_MAPS } from './arena-maps.js';
import { ARENA } from './facility-layout.js';
import { labelOf } from './input.js';

const MOON = new THREE.Color(.55, .66, 1), AMB = new THREE.Vector3(.75, .9, 1.35).multiplyScalar(NIGHT_LOOK.amb), FOG_K = .01, SKY = new THREE.Color(.002, .0028, .006);
const NIGHT_OUT = Object.freeze({ sun: 0x8fa3d6, sunK: 0, sky: 0x2b3a5c, ground: 0x0d0f14, hemiK: 0, zenith: 0x010102, horizon: 0x020203, fill: 0x8899bb });
const OTHERS = 12;   // (glows drawn at most: everyone else in a 6 v 6)
export function createNightView({ scene, camera, game, players = () => [], models = () => null, selfId = () => null, myName = () => '', alive = () => true, owned = () => false, notify = () => {}, sound = null }) {
  let on = false, mapId = null, mask = null, maskTex = null, flash = true, nv = false, lifeKey = '', t0 = performance.now(), lastT = t0;
  const keep = { fogOn: false, sun: new THREE.Color(), sunSet: false, fogG: new THREE.Color(), fogC: new THREE.Color(), fogSet: false, look: null, lookVer: -1, outdoor: null, myOut: null };
  const moonNow = new THREE.Color(), fogGNow = new THREE.Color(), fogCNow = new THREE.Color();
  // ── the glows and beams of the others' flashlights (pools made once; hidden by day) ──
  const group = new THREE.Group(); group.visible = false; group.userData.keep = true; group.userData.fx = true; group.userData.gd = true; scene.add(group);
  const glowTex = (() => { if (typeof document === 'undefined') return null; const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,250,235,1)'); g.addColorStop(.25, 'rgba(255,240,210,.55)'); g.addColorStop(1, 'rgba(255,230,200,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const glows = Array.from({ length: OTHERS }, () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xfff1d8, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false })); s.visible = false; s.renderOrder = 5; s.userData.noShadow = true; group.add(s); return s; });
  // A beam: an open cone 1 long, apex at the origin, along +z; faint, fading along its length and at its rim.
  const coneGeo = (() => { const g = new THREE.ConeGeometry(Math.tan(Math.acos(FLASH.cosOuter)), 1, 24, 1, true); g.translate(0, -.5, 0); g.rotateX(-Math.PI / 2); return g; })();
  const coneMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false, fog: false, uniforms: { uK: { value: .02 } },
    vertexShader: 'varying float vZ; varying vec3 vN; varying vec3 vV; void main() { vZ = position.z; vec4 w = modelViewMatrix * vec4( position, 1.0 ); vN = normalize( normalMatrix * normal ); vV = normalize( - w.xyz ); gl_Position = projectionMatrix * w; }',
    fragmentShader: 'uniform float uK; varying float vZ; varying vec3 vN; varying vec3 vV; void main() { float e = abs( dot( normalize( vN ), normalize( vV ) ) ); gl_FragColor = vec4( vec3( 1.0, 0.94, 0.82 ) * uK * ( 1.0 - vZ ) * ( 1.0 - vZ ) * ( 1.0 - vZ ) * e * sqrt( e ), 1.0 ); }' });   // (1.9.7: softer — thin at its rim, gone by its far end; was a flat wedge)
  coneMat.userData.noGlow = true;
  const cones = Array.from({ length: FLASH.slots }, () => { const m = new THREE.Mesh(coneGeo, coneMat); m.visible = false; m.frustumCulled = false; m.renderOrder = 4; m.userData.noShadow = true; group.add(m); return m; });
  // ── the HUD: CS2 has no night mode; a small label under the round timer says the mode, the flashlight and the goggles
  // (their keys; lit while on). Rewritten only when one of them changes.
  let hud = null, hudSig = '';
  function hudSync() { if (typeof document === 'undefined') return; const sig = on ? (flash ? 1 : 0) + '|' + (owned() ? 1 : 0) + '|' + (nv ? 1 : 0) + '|' + labelOf('arena', 'a-flashlight') + labelOf('arena', 'a-nightvision') : '';
    if (sig === hudSig) return; hudSig = sig;
    if (!hud) { hud = document.createElement('div'); hud.id = 'gd-night-hud'; hud.style.cssText = 'position:fixed;left:50%;top:calc(8.6vh + 6px);transform:translateX(-50%);z-index:30;pointer-events:none;display:flex;gap:10px;align-items:center;font:600 11px/1 system-ui,sans-serif;letter-spacing:.12em;color:rgba(200,214,255,.75);text-shadow:0 1px 2px #000'; document.body.append(hud); }
    hud.hidden = !on; if (!on) return; const chip = (lit, t) => `<span style="padding:2px 6px;border-radius:3px;background:${lit ? 'rgba(150,190,255,.22)' : 'rgba(0,0,0,.28)'};color:${lit ? '#e8f0ff' : 'rgba(200,214,255,.55)'}">${t}</span>`;
    hud.innerHTML = '<b style="color:#9fb4ff">NIGHT</b>' + chip(flash, 'LIGHT ' + labelOf('arena', 'a-flashlight')) + (owned() ? chip(nv, 'NV ' + labelOf('arena', 'a-nightvision')) : ''); }
  // ── the look ──
  function setMask(id) { if (mapId === id && mask) return; mapId = id; const H = ARENA_MAPS[id]?.hammer; maskTex?.dispose(); maskTex = null; mask = null; NIGHT_RT.mask = null; NIGHT_U.uNLamp.value = NIGHT_BLACK;
    if (!H || !NIGHT_LAMPS[id]) return; const box = maskBox(H); mask = lampMask(lampsFor(NIGHT_LAMPS[id], H), box, 256);
    maskTex = new THREE.DataTexture(mask.data, mask.N, mask.N, THREE.RGBAFormat); maskTex.minFilter = maskTex.magFilter = THREE.LinearFilter; maskTex.wrapS = maskTex.wrapT = THREE.ClampToEdgeWrapping; maskTex.colorSpace = THREE.NoColorSpace; maskTex.needsUpdate = true;
    NIGHT_U.uNLamp.value = maskTex; NIGHT_U.uNBox.value.set(box.x0 + ARENA.cx, box.z0 + ARENA.cz, 1 / box.w, 1 / box.d); NIGHT_U.uNY.value.set(mask.y0, mask.ys); NIGHT_RT.mask = mask; }
  // Each item stashed when it holds a day value (anything but what night put there: a new map's look overwrote it) and
  // set to night; put back on leaving only if night's value is still there.
  function look() {
    const S = BAKED.uSun.value; if (!keep.sunSet || !S.equals(moonNow)) { keep.sun.copy(S); keep.sunSet = true; const l = .2126 * S.r + .7152 * S.g + .0722 * S.b; moonNow.setRGB(0, 0, 0); S.copy(moonNow); }   // (owner, 1.9.6: no moonlight — its patches read as light from nowhere; MOON l unused)
    if (BAKED.uFogOn.value > .5) { keep.fogOn = true; BAKED.uFogOn.value = 0; }   // (owner, 1.9.6: "remove fog" — a dark night, the map's own fog off)
    const G = BAKED.uFogGc.value, C = BAKED.uFogCc.value; if (!keep.fogSet || !G.equals(fogGNow) || !C.equals(fogCNow)) { keep.fogG.copy(G); keep.fogC.copy(C); keep.fogSet = true; fogGNow.copy(G).multiplyScalar(FOG_K).lerp(SKY, .5); fogCNow.copy(SKY); G.copy(fogGNow); C.copy(fogCNow); }
    if (GD_LOOK.ver !== keep.lookVer) { keep.look = { lo: GD_LOOK.lo, hi: GD_LOOK.hi, use: GD_LOOK.use, bloom: GD_LOOK.bloom }; nightLook(); }
    const ms = moonScale(moonOf(game())), O = scene.userData.outdoor; if (O && (O !== keep.myOut || keep.ms !== ms)) { if (O !== keep.myOut) keep.outdoor = O; keep.ms = ms; keep.myOut = { ...keep.outdoor, ...NIGHT_OUT, sunK: NIGHT_OUT.sunK * ms, hemiK: NIGHT_OUT.hemiK * ms }; scene.userData.outdoor = keep.myOut; }
    NIGHT_RT.moonK = ms; NV_U.uGain.value = NV_GAIN / Math.max(.25, ms);   // (the host's Moonlight; the goggles' gain the other way, so they show the same)
    NIGHT_U.uNight.value = 1; NIGHT_U.uNAmb.value.copy(AMB).multiplyScalar(ms); NIGHT_U.uNLampK.value = NIGHT_LOOK.lampK; NIGHT_WATER_U.uNWater.value = .1; NIGHT_RT.on = true;
    scene.userData.gdNight = true; scene.userData.gdSmoke?.nightK?.(.14); }
  // The exposure held at the bottom of the map's range (min of lo / hi: Nuke's range is reversed), and the bloom: its
  // threshold lowered (lamps, beams, muzzle flashes glow), stronger through the goggles.
  function nightLook() { const L = keep.look; if (GD_LOOK.id !== null && L) { const e = Math.min(L.lo, L.hi); GD_LOOK.lo = GD_LOOK.hi = GD_LOOK.use = e;
      const B = L.bloom; GD_LOOK.bloom = B ? Object.freeze({ ...B, strength: Math.max(B.strength, .22) * (nv ? 2.2 : 1), lo: Math.min(B.lo, .5), hi: Math.min(Math.max(B.hi, .55), .85) }) : null; }
    GD_LOOK.ver++; keep.lookVer = GD_LOOK.ver; }
  function day() {
    if (keep.sunSet && BAKED.uSun.value.equals(moonNow)) BAKED.uSun.value.copy(keep.sun); keep.sunSet = false;
    if (keep.fogOn && BAKED.uFogOn.value < .5) BAKED.uFogOn.value = 1; keep.fogOn = false;
    if (keep.fogSet && BAKED.uFogGc.value.equals(fogGNow) && BAKED.uFogCc.value.equals(fogCNow)) { BAKED.uFogGc.value.copy(keep.fogG); BAKED.uFogCc.value.copy(keep.fogC); } keep.fogSet = false;
    if (keep.look && GD_LOOK.ver === keep.lookVer) { Object.assign(GD_LOOK, keep.look); GD_LOOK.ver++; } keep.look = null; keep.lookVer = -1;
    if (keep.myOut && scene.userData.outdoor === keep.myOut) scene.userData.outdoor = keep.outdoor; keep.myOut = keep.outdoor = null;
    NIGHT_U.uNight.value = 0; NIGHT_WATER_U.uNWater.value = 1; NIGHT_RT.on = false; NIGHT_RT.moonK = 1; NV_U.uGain.value = NV_GAIN; NIGHT_RT.fpAdd = 0; NIGHT_RT.spotAt = null; for (let k = 0; k < FLASH.slots; k++) spotOff(k);
    delete scene.userData.gdNight; scene.userData.gdSmoke?.nightK?.(1); group.visible = false; NV_U.on = false; nv = false; on = false; hudSync(); }
  // ── the flashlights ──
  const cam = new THREE.Vector3(), fwd = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3(), v = new THREE.Vector3(), eased = new Map(), cands = [], CAND = Array.from({ length: OTHERS + 1 }, () => ({ x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 0, gx: 0, gy: 0, gz: 0, own: false, pw: 1, rg: 1 }));
  const WIDE = Math.tan(Math.acos(STRONG.cosOuter)) / Math.tan(Math.acos(FLASH.cosOuter)), CR = FLASH.color, POW = FLASH.power, CL = .2126 * CR[0] + .7152 * CR[1] + .0722 * CR[2];
  function spotAt(x, y, z) {   // the flashlights' light at a world spot, as gdSpots gives a surface facing them (CPU; agents and your gun)
    const P = NIGHT_U.uNSpP.value, D = NIGHT_U.uNSpD.value, C = NIGHT_U.uNSpC.value; let s = 0;
    for (let k = 0; k < FLASH.slots; k++) { const i = k * 4, R = P[i + 3]; if (!(R > 0)) continue; const dx = x - P[i], dy = y - P[i + 1], dz = z - P[i + 2], r2 = dx * dx + dy * dy + dz * dz, r = Math.sqrt(r2) || 1e-3; if (r >= R) continue;
      const c = (dx * D[i] + dy * D[i + 1] + dz * D[i + 2]) / r; const co = D[i + 3], ci = C[i + 3]; if (c <= co) continue; const t = Math.min(1, (c - co) / Math.max(1e-4, ci - co)), w = 1 - (r / R) ** 4, cn = coneAt(t);
      s += (.2126 * C[i] + .7152 * C[i + 1] + .0722 * C[i + 2]) / CL * cn * w * w / (r2 + FLASH.near); }
    return s; }
  const ownAim = { x: 0, y: 0, z: -1, set: false };
  function beams(dt, G) {
    camera.getWorldPosition(cam); camera.getWorldDirection(fwd); right.set(1, 0, 0).applyQuaternion(camera.quaternion); up.set(0, 1, 0).applyQuaternion(camera.quaternion);
    let n = 0; const me = selfId(), mine = flash && alive();
    if (mine) { const c = CAND[n++]; c.own = true; c.x = cam.x + right.x * .55 - up.x * .7 + fwd.x * .6; c.y = cam.y + right.y * .55 - up.y * .7 + fwd.y * .6; c.z = cam.z + right.z * .55 - up.z * .7 + fwd.z * .6; { const k = ownAim.set ? 1 - Math.exp(-dt * 30) : 1; ownAim.x += (fwd.x - ownAim.x) * k; ownAim.y += (fwd.y - ownAim.y) * k; ownAim.z += (fwd.z - ownAim.z) * k; const l = Math.hypot(ownAim.x, ownAim.y, ownAim.z) || 1; ownAim.x /= l; ownAim.y /= l; ownAim.z /= l; ownAim.set = true; } c.dx = ownAim.x; c.dy = ownAim.y; c.dz = ownAim.z; } else ownAim.set = false;   // (1.9.7: a light on a gun trails the turn a little — ~33 ms — as a hand does)
    const M = models(), k = 1 - Math.exp(-dt * 14), mineS = mine && hasStrong(G, myName()); if (mine) { CAND[0].pw = mineS ? STRONG.power : 1; CAND[0].rg = mineS ? STRONG.range : 1; }
    for (const p of players() || []) { if (n >= CAND.length) break; if (!p?.pose || p.id === me || p.pose.fl !== 1 || !p.pose.active || p.pose.dn || p.loading) { eased.delete(p?.id); continue; }
      const m = M?.get?.(p.id); if (m && (m.activeVis === false || m.g?.visible === false)) continue; if (p.pose.z >= ARENA.maxZ) continue;
      const yaw = +p.pose.yaw || 0, pitch = +p.pose.shot?.pitch || 0, tx = -Math.sin(yaw) * Math.cos(pitch), ty = Math.sin(pitch), tz = -Math.cos(yaw) * Math.cos(pitch);
      let e = eased.get(p.id); if (!e) eased.set(p.id, e = { x: tx, y: ty, z: tz }); else { e.x += (tx - e.x) * k; e.y += (ty - e.y) * k; e.z += (tz - e.z) * k; const l = Math.hypot(e.x, e.y, e.z) || 1; e.x /= l; e.y /= l; e.z /= l; }
      const c = CAND[n++], st = hasStrong(G, p.name); c.own = false; c.pw = st ? STRONG.power : 1; c.rg = st ? STRONG.range : 1; c.dx = e.x; c.dy = e.y; c.dz = e.z;
      if (m?.cs?.muzzleAt?.(v)) { c.x = v.x; c.y = v.y; c.z = v.z; } else { const fx = m?.g ? m.g.position.x : p.pose.x, fz = m?.g ? m.g.position.z : p.pose.z, fy = m?.g ? m.g.position.y + (Number.isFinite(p.pose.ey) ? p.pose.ey : 9.4) : p.pose.y;
        c.x = fx + e.x * 1.4 + Math.cos(yaw) * .45; c.y = fy - 1.1 + e.y * 1.4; c.z = fz + e.z * 1.4 - Math.sin(yaw) * .45; } }
    cands.length = 0; for (let i = 0; i < n; i++) cands.push(CAND[i]);
    // The baked map's slots: yours first (always), then the others that matter most on screen.
    let slot = 0; if (mine) { const c = cands[0]; setSpot(slot++, c.x, c.y, c.z, c.dx, c.dy, c.dz, CR[0] * POW * c.pw, CR[1] * POW * c.pw, CR[2] * POW * c.pw, FLASH.range * c.rg, c.pw > 1 ? STRONG.cosOuter : FLASH.cosOuter, c.pw > 1 ? STRONG.cosInner : FLASH.cosInner); }
    const rest = mine ? cands.slice(1) : cands, pick = pickSpots(rest, cam, fwd, FLASH.slots - slot), picked = new Set(pick);
    for (const i of pick) { const c = rest[i]; setSpot(slot, c.x, c.y, c.z, c.dx, c.dy, c.dz, CR[0] * POW * c.pw, CR[1] * POW * c.pw, CR[2] * POW * c.pw, FLASH.range * c.rg, c.pw > 1 ? STRONG.cosOuter : FLASH.cosOuter, c.pw > 1 ? STRONG.cosInner : FLASH.cosInner); const cn = cones[slot - (mine ? 1 : 0)]; if (cn) { cn.visible = true; cn.position.set(c.x, c.y, c.z); cn.lookAt(c.x + c.dx, c.y + c.dy, c.z + c.dz); { const L = FLASH.range * .38 * c.rg, w = c.pw > 1 ? WIDE : 1; cn.scale.set(L * w, L * w, L); } } slot++; }
    for (let j = pick.length; j < cones.length; j++) cones[j].visible = false;
    for (; slot < FLASH.slots; slot++) spotOff(slot);
    // Every other light: a glow at the gun, brighter and larger when its beam points at you (a flashlight in your eyes).
    let gi = 0; for (let i = 0; i < rest.length && gi < glows.length; i++) { const c = rest[i], s = glows[gi++], dx = cam.x - c.x, dy = cam.y - c.y, dz = cam.z - c.z, d = Math.hypot(dx, dy, dz) || 1, at = Math.max(0, (dx * c.dx + dy * c.dy + dz * c.dz) / d), face = at * at * at * at;
      s.visible = true; s.position.set(c.x, c.y, c.z); s.scale.setScalar(.9 + 4.5 * face * Math.min(1, d / 25)); s.material.opacity = Math.min(1, (.35 + 1.6 * face) * (c.pw > 1 ? 1.5 : 1)) * (picked.has(i) ? 1 : .8); }
    for (; gi < glows.length; gi++) glows[gi].visible = false;
    group.visible = true; NIGHT_RT.fpAdd = mine ? .22 : 0; }
  return {
    get on() { return on; }, get flash() { return flash; }, get nv() { return nv; }, get mask() { return mask; },
    // The pose's flashlight bit (multiplayer.js: fl): 1 while it's on in a Night match.
    poseFl: () => on && flash ? 1 : undefined,
    // …and its night-vision bit (nv): 1 while the goggles are on — the host's radar spotting reads it (gd-radar-spot.js).
    poseNv: () => on && nv ? 1 : undefined,
    toggleFlash() { if (!on) return false; flash = !flash; return true; },
    toggleNV() { if (!on) return false; if (!owned()) { notify('No night vision goggles · buy them: B → Gear ($' + NV_PRICE + ')'); return false; } nv = !nv; NV_U.on = nv; nightLook(); sound?.(nv ? 'nvg.on' : 'nvg.off'); return true; },   // (1.9.8: the switch's sound, the wearer's own — never sent: the others hear nothing)
    frame() { const now = performance.now(), dt = Math.min(.1, (now - lastT) / 1000); lastT = now; const G = game(), want = isNight(G) && G.mode === 'arena';
      if (!want) { if (on) day(); return; }
      if (!on) { on = true; flash = true; }
      const life = (G.arena?.match || '') + '|' + (G.combat?.d?.round?.id ?? '') + '|' + (alive() ? 1 : 0); if (life !== lifeKey) { if (!alive()) flash = true; lifeKey = life; }   // (a new life: the flashlight on again)
      if (nv && !owned()) { nv = false; NV_U.on = false; nightLook(); }   // (goggles lost: dead, or the match moved on)
      setMask(G.arena.map); look(); hudSync(); NIGHT_RT.spotAt = spotAt; NIGHT_RT.cx = ARENA.cx; NIGHT_RT.cz = ARENA.cz; NV_U.uTime.value = (now - t0) / 1000; beams(dt, G); },
    dispose() { if (on) day(); maskTex?.dispose(); scene.remove(group); coneGeo.dispose(); coneMat.dispose(); for (const s of glows) s.material.dispose(); glowTex?.dispose(); hud?.remove(); hud = null; hudSig = ''; },
  };
}
