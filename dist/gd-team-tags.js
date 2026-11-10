// CS2's team mate name tags (arena-ui.js, Defuse): over each LIVING team mate's head his name in his team colour (the
// radar's: gd-radar.js TEAM_COLORS by the host's join order) and a small health bar, green to red — drawn through walls
// as CS2 draws them, smaller and fainter with distance; and with your crosshair on a team mate, "Name · 87 HP" under it.
// Never an enemy, never the dead, nothing while you are dead or spectating (the caller passes only your living team
// mates, and none then). A fixed pool of MAX elements made once; every frame each one is placed by a transform alone (no
// layout: the container's size comes from a ResizeObserver, never read per frame) and written only when its rounded
// position, size, fade, name or health changed. Positions are the bodies' own (the interpolated feet multiplayer.js
// draws them at), projected with the camera's matrices into a reused buffer: nothing is allocated per frame.
export const MAX = 4;   // (5 a side: four team mates)

// vp = projection × view (column-major, 16) into out; the camera's own matrices as three.js keeps them.
export function viewProj(cam, out) {
  const p = cam.projectionMatrix.elements, v = cam.matrixWorldInverse.elements;
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) out[c * 4 + r] = p[r] * v[c * 4] + p[4 + r] * v[c * 4 + 1] + p[8 + r] * v[c * 4 + 2] + p[12 + r] * v[c * 4 + 3];
  return out;
}
// A world point on the screen (CSS px in a W × H box) into o { x, y, w }; false behind the camera.
export function project(vp, x, y, z, W, H, o) {
  const w = vp[3] * x + vp[7] * y + vp[11] * z + vp[15]; o.w = w; if (!(w > 1e-3)) return false;
  o.x = ((vp[0] * x + vp[4] * y + vp[8] * z + vp[12]) / w * .5 + .5) * W; o.y = (.5 - (vp[1] * x + vp[5] * y + vp[9] * z + vp[13]) / w * .5) * H; return true;
}
// Distance → how far faded (0 up close … 1 far): size 100 → 70 %, opacity 100 → 45 % (CS2's tags fade the same way).
export const fadeAt = d => Math.min(1, Math.max(0, (d - 40) / 360));
export const sizeAt = f => 1 - .3 * f, alphaAt = f => 1 - .55 * f;
// Health → its bar colour, 100 green → 0 red (a 101-entry table made once: a frame only picks one).
const HP_COL = Array.from({ length: 101 }, (_, i) => `hsl(${Math.round(i * 1.2)},78%,${46 + Math.round((100 - i) * .06)}%)`);
export const hpColor = hp => HP_COL[Math.max(0, Math.min(100, hp | 0))];

export const TEAM_TAGS_CSS = `
#gd-tags{position:fixed;inset:0;z-index:30;pointer-events:none;overflow:hidden;contain:strict}
#gd-tags .tg{position:absolute;left:0;top:0;will-change:transform,opacity}#gd-tags .tg[hidden],#gd-xid[hidden]{display:none}
#gd-tags .tg>div{display:flex;flex-direction:column;align-items:center;gap:2px;transform:translate(-50%,-100%);font:700 13px/1 'GD UI','GD HUD','Barlow Semi Condensed','Arial Narrow',system-ui,sans-serif;white-space:nowrap;text-shadow:0 1px 2px #000,0 0 3px #000c}
#gd-tags .tg i{display:block;width:34px;height:4px;background:#000a;box-shadow:0 0 0 1px #0008}#gd-tags .tg s{display:block;height:100%;transform-origin:0 50%;text-decoration:none}
#gd-xid{position:absolute;left:50%;top:calc(50% + 24px);transform:translateX(-50%);padding:2px 10px;background:#000a;font:700 14px/1.3 'GD UI','GD HUD','Barlow Semi Condensed','Arial Narrow',system-ui,sans-serif;color:#e9eef1;white-space:nowrap;text-shadow:0 1px 2px #000}#gd-xid b{font-weight:700}`;

// A team mate this frame (the caller's reused records): name, colour, hp, feet x y z, crouched.
export function createTeamTags({ doc = globalThis.document } = {}) {
  if (!doc?.body) return { update() {}, hide() {}, get shown() { return 0; }, get aimed() { return null; } };
  const root = doc.createElement('div'); root.id = 'gd-tags'; root.setAttribute('aria-hidden', 'true'); doc.body.append(root);
  const tags = []; for (let i = 0; i < MAX; i++) { const el = doc.createElement('div'); el.className = 'tg'; el.hidden = true; el.innerHTML = '<div><b></b><i><s></s></i></div>'; root.append(el);
    tags.push({ el, b: el.querySelector('b'), s: el.querySelector('s'), on: false, x: NaN, y: NaN, k: NaN, a: NaN, name: '', color: '', hp: -1 }); }
  const xid = doc.createElement('div'), xb = doc.createElement('b'), xs = doc.createElement('span'); xid.id = 'gd-xid'; xid.hidden = true; xid.append(xb, xs); root.append(xid); let xidKey = '', aimed = null;
  let W = 0, H = 0; const size = () => { W = root.clientWidth; H = root.clientHeight; }; size();
  if (typeof ResizeObserver === 'function') new ResizeObserver(size).observe(root); else globalThis.addEventListener?.('resize', size);
  const VP = new Float64Array(16), P = { x: 0, y: 0, w: 0 }, HEAD = 12, DUCK_HEAD = 8.6;   // (above the head: CS2's 72-unit hull at our 9.7 eye, a little clear of the hair)
  let shown = 0;
  const off = t => { if (t.on) { t.on = false; t.el.hidden = true; } };
  return {
    // cam: the camera drawn this frame; list[0..n): your living team mates (never more than MAX are drawn).
    update(cam, list, n) {
      if (!cam || !W) { this.hide(); return; }
      cam.updateMatrixWorld?.(); if (cam.matrixWorldInverse && cam.matrixWorld) cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
      viewProj(cam, VP); const cx = cam.matrixWorld.elements[12], cy = cam.matrixWorld.elements[13], cz = cam.matrixWorld.elements[14], mx = W / 2, my = H / 2;
      let best = null, bestD = Infinity; shown = 0;
      for (let i = 0; i < MAX; i++) { const t = tags[i], m = i < n ? list[i] : null; if (!m) { off(t); continue; }
        const hy = m.y + (m.crouch ? DUCK_HEAD : HEAD); if (!project(VP, m.x, hy, m.z, W, H, P) || P.x < -60 || P.x > W + 60 || P.y < -40 || P.y > H + 40) { off(t); continue; }
        const d = Math.hypot(m.x - cx, hy - cy, m.z - cz), f = fadeAt(d), k = sizeAt(f), a = alphaAt(f), x = Math.round(P.x * 2) / 2, y = Math.round(P.y * 2) / 2, kk = Math.round(k * 50) / 50, aa = Math.round(a * 50) / 50;
        if (!t.on) { t.on = true; t.el.hidden = false; }
        if (x !== t.x || y !== t.y || kk !== t.k) { t.x = x; t.y = y; t.k = kk; t.el.style.transform = `translate3d(${x}px,${y}px,0) scale(${kk})`; }
        if (aa !== t.a) { t.a = aa; t.el.style.opacity = String(aa); }
        if (m.name !== t.name) { t.name = m.name; t.b.textContent = m.name; }
        if (m.color !== t.color) { t.color = m.color; t.b.style.color = m.color; }
        const hp = Math.max(0, Math.min(100, m.hp | 0)); if (hp !== t.hp) { t.hp = hp; t.s.style.transform = `scaleX(${hp / 100})`; t.s.style.background = hpColor(hp); }
        shown++;
        // Your crosshair on him: his body's column on the screen (about 2.4 units wide, head to feet), the nearest one wins.
        const px = P.x, top = P.y, ppu = Math.abs(VP[5] / P.w) * H / 2, half = Math.max(7, 1.4 * Math.abs(VP[0] / P.w) * W / 2);
        if (Math.abs(px - mx) < half && my > top && my < top + (hy - m.y) * ppu && d < bestD) { bestD = d; best = m; } }
      const xk = best ? best.name + '\u0000' + (best.hp | 0) + best.color : ''; aimed = best ? best.name : null;
      if (xk !== xidKey) { xidKey = xk; if (best) { xb.textContent = best.name; xb.style.color = best.color; xs.textContent = ' · ' + Math.max(0, best.hp | 0) + ' HP'; } xid.hidden = !best; }   // (written on a change of who or of his health only)
    },
    hide() { for (const t of tags) off(t); shown = 0; if (xidKey) { xidKey = ''; xid.hidden = true; } aimed = null; },
    get shown() { return shown; }, get aimed() { return aimed; }, el: root,
  };
}
