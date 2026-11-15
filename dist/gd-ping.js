// Global Defensive — CS2's player ping (b12 radar). CS2's "Player Ping" (SFUI_PlayerPing; the player_ping command, bound
// to mouse3 — the middle mouse button — by default) puts a mark where your crosshair meets the map: your side (and the
// spectators) see it in the world and on the radar (hudradar.vcss #PlayerPing: an 80 px white ring growing and fading
// every 0.75 s — DroppedBomb--Animate — screen-blended), and hear UI.PlayerPing (game_sounds_ui.vsndevts: volume 1,
// sounds/player/playerping.vsnd, a flat distance curve to 300 HU, mixgroup UI). The host keeps CS2's token rule (5 pings,
// each back 20 s after use — player_ping_token_cooldown 20, WEB) and sends each ping to the sender's side only
// (lan/room.mjs /api/gdping): the enemy never learns of it. One mark per player: a new ping replaces his last one.
// PING_MS (OURS — CS2's lifetime is not in its data files): how long a mark stays.
export const PING_MS = 6000, PING_RANGE = 1500;
const key = n => String(n || '').trim().toLowerCase().slice(0, 40);
// Where a ping lands: the first map surface on the view ray (the map's own triangles — boxes.nadeMesh.first, as the
// bullets use), else the floor plane under you (built-in maps), else PING_RANGE / 20 ahead.
export function pingPoint(eye, dir, nadeMesh, feetY = null) {
  const R = PING_RANGE, bx = eye.x + dir.x * R, by = eye.y + dir.y * R, bz = eye.z + dir.z * R;
  if (nadeMesh?.first) { const t = nadeMesh.first(eye.x, eye.y, eye.z, bx, by, bz, true); if (Number.isFinite(t) && t >= 0 && t <= 1) return { x: eye.x + dir.x * R * t, y: eye.y + dir.y * R * t, z: eye.z + dir.z * R * t }; }
  if (Number.isFinite(feetY) && dir.y < -1e-3) { const t = (feetY - eye.y) / dir.y; if (t > 0 && t < R) return { x: eye.x + dir.x * t, y: feetY, z: eye.z + dir.z * t }; }
  const t = R / 20; return { x: eye.x + dir.x * t, y: eye.y + dir.y * t, z: eye.z + dir.z * t };
}
export function createPings({ lan, camera, boxes = () => null, feetY = () => null, colorOf = () => '#ffffff', play = () => {}, notify = () => {} }) {
  const list = [];   // { k, name, x, y, z, at, n } — one per player, newest last
  const css = document.createElement('style'); css.textContent = `#gd-pings{position:fixed;inset:0;pointer-events:none;z-index:34;overflow:hidden}#gd-pings .pg{position:absolute;left:0;top:0;width:0;height:0;will-change:transform}#gd-pings .pg svg{position:absolute;left:-11px;top:-30px;width:22px;height:30px;filter:drop-shadow(0 1px 2px #000)}#gd-pings .pg i{position:absolute;left:-20px;top:-20px;width:40px;height:40px;border-radius:50%;border:2px solid #fff;box-sizing:border-box;mix-blend-mode:screen;animation:gdPingRing .75s linear infinite}#gd-pings .pg b{position:absolute;left:-40px;top:4px;width:80px;text-align:center;font:700 11px system-ui;color:#fff;text-shadow:0 1px 2px #000}@keyframes gdPingRing{0%{opacity:1;transform:scale(.01)}20%{opacity:1;transform:scale(.1)}50%{opacity:1;transform:scale(.25)}75%{opacity:.5;transform:scale(.4)}100%{opacity:0;transform:scale(.6)}}`;
  (document.head || document.body).append?.(css); document.body.insertAdjacentHTML('beforeend', '<div id="gd-pings"></div>');
  const layer = document.getElementById('gd-pings'), els = new Map();
  lan?.onGdPing?.(m => { if (!m || !Number.isFinite(m.x)) return; const k = m.k || key(m.name); for (let i = list.length - 1; i >= 0; i--) if (list[i].k === k) list.splice(i, 1);
    list.push({ k, name: m.name, x: m.x, y: m.y, z: m.z, at: performance.now(), n: m.n }); if (list.length > 10) list.shift(); play(m); });
  const dir = { x: 0, y: 0, z: -1 }, eye = { x: 0, y: 0, z: 0 };
  let busy = false;
  return {
    get list() { return list; },
    // The ping key: aim, send. The host answers with the mark on every page of your side (yours too).
    async press() { if (busy || !lan?.gdPing || !camera) return null; const e = camera.matrixWorld.elements; eye.x = e[12]; eye.y = e[13]; eye.z = e[14]; const l = Math.hypot(e[8], e[9], e[10]) || 1; dir.x = -e[8] / l; dir.y = -e[9] / l; dir.z = -e[10] / l;
      const at = pingPoint(eye, dir, boxes()?.nadeMesh, feetY()); busy = true;
      try { await lan.gdPing({ x: at.x, y: at.y, z: at.z }); return at; } catch (err) { if (err?.status === 429) notify('Ping · no tokens left (one comes back every 20 s)'); return null; } finally { busy = false; } },
    // Each frame: drop old marks, place the live ones on the screen (projected through the camera; hidden behind you).
    update(w = innerWidth, h = innerHeight) {
      const now = performance.now(); for (let i = list.length - 1; i >= 0; i--) if (now - list[i].at > PING_MS) list.splice(i, 1);
      for (const [id, el] of els) if (!list.some(p => p.k + '#' + p.n === id)) { el.remove(); els.delete(id); }   /* (b12 review: keyed by player and number — each player's count starts at 1, so two players' first pings share n) */
      if (!list.length || !camera) return; camera.updateMatrixWorld?.(); const V = camera.matrixWorldInverse?.elements, P = camera.projectionMatrix?.elements; if (!V || !P) return;
      for (const p of list) { const id = p.k + '#' + p.n; let el = els.get(id); if (!el) { el = document.createElement('div'); el.className = 'pg'; el.k = p.k; const c = colorOf(p.name);
          el.innerHTML = `<i></i><svg viewBox="0 0 22 30"><path d="M11 29C11 29 2 17 2 11a9 9 0 0 1 18 0c0 6-9 18-9 18z" fill="${c}" stroke="#000" stroke-width="1.5"/><circle cx="11" cy="11" r="3.4" fill="#000" opacity=".55"/></svg><b></b>`; layer.append(el); els.set(id, el); }
        const x = p.x, y = p.y, z = p.z, vx = V[0] * x + V[4] * y + V[8] * z + V[12], vy = V[1] * x + V[5] * y + V[9] * z + V[13], vz = V[2] * x + V[6] * y + V[10] * z + V[14];
        if (vz > -.1) { if (el.style.display !== 'none') el.style.display = 'none'; continue; }
        const cx = P[0] * vx + P[4] * vy + P[8] * vz + P[12], cy = P[1] * vx + P[5] * vy + P[9] * vz + P[13], cw = P[3] * vx + P[7] * vy + P[11] * vz + P[15], sx = (cx / cw * .5 + .5) * w, sy = (1 - (cy / cw * .5 + .5)) * h;
        el.style.display = ''; el.style.transform = `translate(${sx.toFixed(1)}px,${sy.toFixed(1)}px)`; const left = PING_MS - (now - p.at); el.style.opacity = left < 500 ? (left / 500).toFixed(2) : '1';
        const b = el.lastElementChild; if (b.textContent !== p.name) b.textContent = p.name; } },
  };
}
