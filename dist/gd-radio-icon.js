// Global Defensive · CS2's radio icon: while a player (or a bot) speaks on the radio, a green radio glyph floats over his
// head for the players who hear the call (CS2's particles/overhead_icon_fx/radio_voice + radio_voice_flash — life 0.75 s,
// fade-in 0.1 s, green ≈ rgb(132,228,20)…rgb(163,203,40); Source sends TE_RadioIcon with each radio call to its
// recipients). Cheap on every preset: one glyph drawn once to a 64×64 canvas, one sprite per speaker from a fixed pool of
// MAX made once (no particles, no per-frame allocation); hidden sprites cost nothing to draw.
// show(key, now): the call was heard here (the room only sends calls to their recipients) · update(models, now, meKey):
// each frame, places the shown ones over their bodies (lan.models — the interpolated feet) and fades them.
export const ICON_MS = 900, ICON_FADE_IN = 100, ICON_FADE_OUT = 250, MAX = 10;
const HU = 2.54 / 16.5, UP = 84 * HU, SIZE = 14 * HU;   // (over the head: CS2's agents ~72 HU tall; the particle's radius 8 HU)
export function drawGlyph(c) {   // (a handheld radio: body, antenna, speaker grille — CS2's green)
  c.clearRect(0, 0, 64, 64); c.fillStyle = 'rgb(132,228,20)'; c.strokeStyle = 'rgba(0,0,0,.55)'; c.lineWidth = 3;
  c.beginPath(); c.roundRect ? c.roundRect(18, 20, 28, 38, 5) : c.rect(18, 20, 28, 38); c.fill(); c.stroke();
  c.fillRect(36, 4, 5, 18); c.strokeRect(36, 4, 5, 18);
  c.fillStyle = 'rgba(0,0,0,.45)'; for (let y = 27; y < 44; y += 5) c.fillRect(23, y, 18, 2); c.fillRect(24, 48, 16, 6); }
export function createRadioIcons({ THREE, group, doc = globalThis.document } = {}) {
  const stats = { shown: 0, visible: 0, last: null }, live = new Map(), pool = [];
  let tex = null;
  function sprite() { if (!THREE || !group) return null;
    if (!tex) { const cv = doc?.createElement?.('canvas'); if (cv) { cv.width = cv.height = 64; const c = cv.getContext?.('2d'); if (c) drawGlyph(c); } tex = cv ? new THREE.CanvasTexture(cv) : null; if (tex && 'colorSpace' in tex) tex.colorSpace = THREE.SRGBColorSpace; }
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0 })); s.scale.set(SIZE, SIZE, 1); s.visible = false; s.renderOrder = 5; s.frustumCulled = false; s.userData.radioIcon = true; group.add(s); return s; }
  return { stats,
    show(k, now) { if (!k) return; let r = live.get(k); if (!r) { if (live.size >= MAX) { let old = null; for (const [kk, v] of live) if (!old || v.at < old[1].at) old = [kk, v]; live.delete(old[0]); r = old[1]; } else r = { at: 0, s: null }; live.set(k, r); }
      r.at = now; stats.shown++; stats.last = k; },
    update(models, now, meKey = '') { let vis = 0;
      for (const [k, r] of live) { const t = now - r.at; if (t > ICON_MS || t < 0) { if (r.s) { r.s.visible = false; pool.push(r.s); r.s = null; } live.delete(k); continue; }
        let m = null; if (k !== meKey && models) for (const x of models.values()) if (x?.g && x.pname && kOf(x.pname) === k && x.activeVis !== false) { m = x; break; }
        if (!m) { if (r.s) r.s.visible = false; continue; }
        if (!r.s) { r.s = pool.pop() || sprite(); if (!r.s) continue; }
        const q = m.g.position, a = Math.min(1, t / ICON_FADE_IN, (ICON_MS - t) / ICON_FADE_OUT); r.s.position.set(q.x, q.y + UP * (m.crouch ? .78 : 1), q.z); r.s.material.opacity = .94 * Math.max(0, a); r.s.visible = true; vis++; }
      stats.visible = vis; },
    get active() { return live.size; },
    clear() { for (const r of live.values()) if (r.s) { r.s.visible = false; pool.push(r.s); } live.clear(); stats.visible = 0; } };
}
const key = n => String(n || '').trim().toLowerCase().slice(0, 40), KEYS = new Map(), kOf = n => { let k = KEYS.get(n); if (k === undefined) { if (KEYS.size > 64) KEYS.clear(); k = key(n); KEYS.set(n, k); } return k; };
