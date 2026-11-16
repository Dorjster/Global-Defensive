// Global Defensive comms on screen: the message feed (bottom left, CS style), the chat box (Y: everyone, U: team —
// it says who will read it before you send), CS2's radio — its radio panel (Z: resource/ui/radiopanel.txt's four groups,
// then 1–6; 0 exits; it closes itself after 5 s) and its chat wheel (hold X, move the mouse to a segment, let go) — and
// radar pings. Recipients, the voice block and the take are decided by the room (gd-radio.js, gd-vo.js); this shows, sends
// and hands each radio call to the voice player (the 'gd-radio-msg' event: gd-radio-vo.js, arena-ui.js). Text from muted
// players is hidden (separate from voice mute); radio lines never are (CS2's ignorerad is not here).
import { RADIO_PANEL, RADIO_PANEL_TIMEOUT_MS, RADIO_EXIT, radioCall, CHATWHEEL_DEFAULT, wheelCall, RADIO_AT } from './gd-radio.js';

const TKEY = 'gd-textmute', key = n => String(n || '').trim().toLowerCase().slice(0, 40);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export function createComms({ lan, world, name, notify = () => {} }) {
  const css = document.createElement('style'); css.textContent = `
#gd-feed{position:fixed;left:18px;bottom:96px;z-index:37;width:min(440px,46vw);display:flex;flex-direction:column;gap:3px;pointer-events:none;font:600 13px system-ui;text-shadow:0 1px 2px #000,0 0 3px #000}
#gd-feed div{background:#0008;padding:3px 8px;border-radius:4px;color:#e9eef0;transition:opacity .4s}#gd-feed .t b{color:#e8b25b}#gd-feed .ct b{color:#6fb1ef}#gd-feed .radio{color:#c9f3c9}#gd-feed small{color:#9fb2bb;font-weight:600}#gd-feed .dmg{color:#e9eef0}#gd-feed .dmg .g{color:#8fff6f}#gd-feed .dmg .t{color:#fd3535}
#gd-chat{position:fixed;left:18px;bottom:60px;z-index:46;display:flex;gap:6px;align-items:center;background:#0b1118ee;border:1px solid #ffffff33;border-radius:6px;padding:6px 8px;font:600 13px system-ui;color:#fff}#gd-chat[hidden]{display:none}
#gd-chat span{font:800 11px system-ui;letter-spacing:.08em;padding:2px 6px;border-radius:3px;background:#ffffff22}#gd-chat span.team{background:#2e6b8f}#gd-chat input{width:min(340px,40vw);background:transparent;border:0;outline:0;color:#fff;font:600 14px system-ui}
#gd-radio{position:fixed;left:18px;top:50%;transform:translateY(-50%);z-index:46;background:#0b1118ee;border:1px solid #ffffff33;border-radius:6px;padding:10px 14px;font:600 13px system-ui;color:#fff;min-width:210px}#gd-radio[hidden]{display:none}#gd-radio h4{margin:0 0 6px;font:800 11px system-ui;letter-spacing:.12em;color:#9fd8ff}#gd-radio div{padding:2px 0}#gd-radio kbd{display:inline-block;min-width:16px;text-align:center;background:#ffffff22;border-radius:3px;margin-right:8px}
#gd-wheel{position:fixed;left:50%;top:50%;width:420px;height:420px;margin:-210px 0 0 -210px;z-index:46;pointer-events:none;font:700 13px system-ui;color:#fff;text-shadow:0 1px 2px #000}#gd-wheel[hidden]{display:none}#gd-wheel::before{content:'';position:absolute;inset:120px;border-radius:50%;border:2px solid #ffffff30;background:radial-gradient(#0008,#0003)}#gd-wheel div{position:absolute;width:132px;margin-left:-66px;text-align:center;padding:6px 4px;border-radius:5px;background:#0b1118cc;border:1px solid #ffffff22}#gd-wheel div.on{background:#4f7d1fe0;border-color:#8ce41a}#gd-wheel i{position:absolute;left:50%;top:50%;width:10px;height:10px;margin:-5px;border-radius:50%;background:#8ce41a}`;
  (document.head || document.body).append?.(css);
  document.body.insertAdjacentHTML('beforeend', '<div id="gd-feed"></div><form id="gd-chat" hidden><span></span><input maxlength="120" autocomplete="off" aria-label="Message"></form><div id="gd-radio" hidden></div><div id="gd-wheel" hidden></div>');
  const feed = document.getElementById('gd-feed'), form = document.getElementById('gd-chat'), input = form.querySelector('input'), to = form.querySelector('span'), radioBox = document.getElementById('gd-radio'), wheelBox = document.getElementById('gd-wheel');
  let muted = (() => { try { return JSON.parse(localStorage.getItem(TKEY) || '[]'); } catch { return []; } })(), toTeam = false, radioOpen = false, onClose = () => {};
  const pings = [], lines = [];
  const game = () => world.operations.game, myTeam = () => game().combat?.d?.teams?.[key(name())] || null;
  const teamLabel = t => t === 't' ? 'TERRORISTS' : t === 'ct' ? 'COUNTER-TERRORISTS' : t === 'spec' ? 'SPECTATORS' : 'TEAM';
  function show(m) {
    if (m.kind === 'radio' && (m.cn || m.text)) globalThis.dispatchEvent?.(new CustomEvent('gd-radio-msg', { detail: m }));   // (every radio call shows its icon, voiced or not — Source's Radio() sends TE_RadioIcon always; the voice player skips a call with no concept)   // (its voice line and radio icon: arena-ui.js — a bot's chatter has no text, only this)
    if (m.kind === 'radio' && !m.text) return;
    if (muted.includes(key(m.name)) && m.kind !== 'radio') return;
    const div = document.createElement('div'); div.className = (m.team || '') + (m.kind === 'radio' ? ' radio' : '');
    div.innerHTML = m.kind === 'radio' ? `${m.prefix ? `<small>${esc(m.prefix)}</small>` : ''}<b>${esc(m.name)}</b>${m.callout ? `<small>${RADIO_AT}${esc(m.callout)}</small>` : ''}: ${esc(m.text)}`   // (CS2's Game_radio_location: [CT] name﹫place: text)
      : `${m.prefix ? `<small>${esc(m.prefix)}</small>` : ''}${m.dead ? '<small>*DEAD* </small>' : ''}${m.toTeam ? '<small>(Team) </small>' : ''}<b>${esc(m.name)}</b>${m.callout ? ` <small>@ ${esc(m.callout)}</small>` : ''}: ${esc(m.text)}`;
    feed.append(div); lines.push({ div, at: performance.now() }); while (feed.children.length > 7) { feed.firstChild.remove(); lines.shift(); }
    if (m.ping) pings.push({ x: m.ping.x, z: m.ping.z, at: performance.now(), team: m.team, name: m.name });   // (b13 radar: the caller, so the radar puts CS2's speaking mark on him)
  }
  lan.onComms?.(show);
  // A grenade thrown by a team mate (or anyone, for a spectator): CS2's radio line, built on this computer from the host's
  // grenade (gd-nade-vo.js — 'HE Grenade!', 'Flashbang!' …; prefix [CT] / [T] for a spectator, as CS2's).
  globalThis.addEventListener?.('gd-radio-line', e => { const m = e?.detail; if (m && typeof m.text === 'string') show(m); });
  // HUD parity: lines of the game's own (gd-round-panel.js — your damage this round, CS2's chat-area report), not a
  // player's: detail [{ cls, html }] (html already escaped there). Kept 22 s (CS2's stay till the round goes live: then
  // 'gd-chat-clear' removes them; a player's lines stay). Never muted.
  globalThis.addEventListener?.('gd-chat-print', e => { const L = Array.isArray(e?.detail) ? e.detail : []; for (const m of L) { const div = document.createElement('div'); div.className = 'sys ' + String(m?.cls || '').replace(/[^\w -]/g, ''); div.innerHTML = String(m?.html || '');
    feed.append(div); lines.push({ div, at: performance.now(), ttl: 22000, sys: true }); while (feed.children.length > 7) { feed.firstChild.remove(); lines.shift(); } } });
  globalThis.addEventListener?.('gd-radio-cmd', e => { if (typeof e?.detail === 'string') api.command(e.detail); });   // (a radio command typed in the console: gd-console.js)
  globalThis.addEventListener?.('gd-chat-clear', () => { for (let i = lines.length - 1; i >= 0; i--) if (lines[i].sys) { lines[i].div.remove(); lines.splice(i, 1); } });
  form.addEventListener('submit', async e => { e.preventDefault(); const text = input.value.trim(); if (!text) { api.close(); return; }
    try { await lan.comms({ kind: 'say', team: toTeam, text }); api.close(); } catch (err) { notify(err.message); } });
  input.addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); api.close(); } e.stopPropagation(); });
  // CS2's radio panel: the group list (1–4), then a group's commands (1–6); 0 / Esc / Z exits; closes itself after 5 s.
  let group = -1, openedAt = 0;
  const WKEY = 'gd-chatwheel', segs = (() => { try { const L = JSON.parse(localStorage.getItem(WKEY) || 'null'); if (Array.isArray(L) && L.length === 8 && L.every(id => wheelCall(id))) return L; } catch {} return [...CHATWHEEL_DEFAULT]; })();
  let wheelOpen = false, wx = 0, wy = 0, wsel = -1;
  const canRadio = () => { const t = myTeam(); return t === 't' || t === 'ct'; };
  async function send(o) { let callout = ''; try { callout = String(api.calloutFn?.() || ''); } catch {} try { await lan.comms({ kind: 'radio', ...o, ...(callout ? { callout } : {}) }); } catch (err) { notify(err.message); } }   // (your place, as the radar names it here: the room's line uses it — arena-ui.js sets calloutFn)
  function drawPanel() { radioBox.innerHTML = group < 0 ? '<h4>RADIO</h4>' + RADIO_PANEL.map(([t], i) => `<div><kbd>${i + 1}</kbd>${esc(t)}</div>`).join('') + `<div>${esc(RADIO_EXIT)}</div>`
    : `<h4>${esc(RADIO_PANEL[group][0].toUpperCase())}</h4>` + RADIO_PANEL[group][1].map((id, i) => `<div><kbd>${i + 1}</kbd>${esc(radioCall(id)[3])}</div>`).join('') + `<div>${esc(RADIO_EXIT)}</div>`; }
  function drawWheel() { const R = 150; wheelBox.innerHTML = '<i></i>' + segs.map((id, i) => { const a = i * Math.PI / 4, x = 210 + Math.sin(a) * R, y = 210 - Math.cos(a) * R - 14; return `<div style="left:${x.toFixed(0)}px;top:${y.toFixed(0)}px"${i === wsel ? ' class="on"' : ''}>${esc(wheelCall(id)[2])}</div>`; }).join(''); }
  const api = {
    calloutFn: null,
    get open() { return !form.hidden; }, get radioOpen() { return radioOpen; }, get radioGroup() { return group; }, get wheelOpen() { return wheelOpen; }, get wheelSegments() { return [...segs]; },
    // Chat box: everyone (Y) or your team (U); shows who reads it before you send.
    chat(team = false, closed = () => {}) { if (!lan.connected) { notify('Comms need a LAN room'); return; } toTeam = !!team && !!myTeam(); onClose = closed; to.textContent = toTeam ? 'TO ' + teamLabel(myTeam()) : 'TO EVERYONE'; to.className = toTeam ? 'team' : ''; form.hidden = false; document.exitPointerLock?.(); input.value = ''; setTimeout(() => input.focus()); },
    close() { form.hidden = true; input.blur(); onClose(); },
    // Radio panel (Z): toggles; a team's players only (CS2: no radio for spectators).
    radio(on = !radioOpen) { if (on && !canRadio()) { notify('No radio for spectators'); return; } radioOpen = !!on; group = -1; openedAt = performance.now(); radioBox.hidden = !radioOpen; if (radioOpen) drawPanel(); },
    // A digit while the panel is open: a group, then a command of it (sent: the room builds the line).
    async pick(i) { if (!radioOpen) return; if (group < 0) { if (i >= 1 && i <= RADIO_PANEL.length) { group = i - 1; openedAt = performance.now(); drawPanel(); } return; }
      const id = RADIO_PANEL[group][1][i - 1]; if (!id) return; this.radio(false); await send({ cmd: id }); },
    // A classic radio command by its console name (coverme, enemydown, go_a … — CS2's commands outside the panel too).
    async command(id) { if (!radioCall(id)) return false; if (!canRadio()) { notify('No radio for spectators'); return false; } await send({ cmd: id }); return true; },
    // The chat wheel (hold its key): open → the mouse picks a segment (the view stays still) → let go sends it.
    wheel(on, { send: go = true } = {}) { if (on && !wheelOpen) { if (!canRadio()) { notify('No radio for spectators'); return; } wheelOpen = true; wx = wy = 0; wsel = -1; wheelBox.hidden = false; drawWheel(); return; }
      if (!on && wheelOpen) { wheelOpen = false; wheelBox.hidden = true; const id = go && wsel >= 0 ? segs[wsel] : null; wsel = -1; if (id) send({ wheel: id }); } },   // (send:false — the window lost focus, the match was left: closed, nothing sent)
    wheelMove(dx, dy) { if (!wheelOpen) return; wx = Math.max(-200, Math.min(200, wx + dx)); wy = Math.max(-200, Math.min(200, wy + dy)); const r = Math.hypot(wx, wy), s = r < 40 ? -1 : (Math.round(Math.atan2(wx, -wy) / (Math.PI / 4)) + 8) % 8; if (s !== wsel) { wsel = s; drawWheel(); } },
    wheelPick(id) { return wheelCall(id) ? send({ wheel: id }) : null; },
    setWheel(ids) { if (!Array.isArray(ids) || ids.length !== 8 || !ids.every(id => wheelCall(id))) return false; segs.splice(0, 8, ...ids); try { localStorage.setItem(WKEY, JSON.stringify(segs)); } catch {} return true; },
    muteText(n, m) { const k = key(n), set = new Set(muted); if (m) set.add(k); else set.delete(k); muted = [...set]; try { localStorage.setItem(TKEY, JSON.stringify(muted)); } catch {} },
    isTextMuted: n => muted.includes(key(n)),
    // Radar pings from team mates' calls (their own position), for 3 s.
    get pings() { const now = performance.now(); while (pings.length && now - pings[0].at > 3000) pings.shift(); return pings; },
    update() { const now = performance.now(); if (radioOpen && now - openedAt > RADIO_PANEL_TIMEOUT_MS) this.radio(false); for (const l of lines) { const o = now - l.at > (l.ttl || 9000) ? '0' : '1'; if (l.div.style.opacity !== o) l.div.style.opacity = o; } },
    clear() { feed.innerHTML = ''; lines.length = 0; pings.length = 0; this.radio(false); this.wheel(false, { send: false }); if (!form.hidden) this.close(); },
  };
  return api;
}
