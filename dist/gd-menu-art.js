// The start screen's background picture (b12 menu step): CS2's own picture of a map — the one CS2's play menu shows —
// when this computer imported them from its own CS2 install (tools/import-cs2-menu-art.mjs → user-assets/icons/menu/, or
// the desktop app's assets folder; Valve's files, never shipped). One fetch of menu.json per page (only over http(s)),
// cached. Which map: the last one played on this computer (localStorage 'gd-menu-map'), else Ancient, else the first
// imported. Nothing imported: null, and the start screen keeps GD's own dark gradient.
const BASE = '/user-assets/icons/menu/', SAFE = /^[\w.-]{1,60}$/, KEY = 'gd-menu-map';
export const DEFAULT_MAP = 'ancient';
// menu.json → { map id → URL } (pure). m: { hash, maps: { id: file } }.
export function menuArtFrom(m, base = BASE) {
  if (!m || typeof m !== 'object' || !m.maps || typeof m.maps !== 'object') return null;
  const q = m.hash ? '?h=' + encodeURIComponent(String(m.hash).slice(0, 40)) : '', out = {};
  for (const [id, f] of Object.entries(m.maps)) if (/^[a-z0-9_]{1,30}$/.test(id) && typeof f === 'string' && SAFE.test(f) && !f.includes('..') && /\.(jpe?g|png|webp)$/i.test(f)) out[id] = base + encodeURIComponent(f) + q;
  return Object.keys(out).length ? out : null;
}
// The map to show: the wanted one when it has a picture, else Ancient, else the first.
export function pickArt(art, want) { if (!art) return null; const id = art[want] ? want : art[DEFAULT_MAP] ? DEFAULT_MAP : Object.keys(art)[0]; return id ? { id, url: art[id] } : null; }
export const lastMenuMap = () => { try { return localStorage.getItem(KEY) || ''; } catch { return ''; } };
export const rememberMenuMap = id => { try { if (/^[a-z0-9_]{1,30}$/.test(id)) localStorage.setItem(KEY, id); } catch {} };
let promise = null;
export function loadMenuArt() {
  if (promise) return promise;
  const web = typeof fetch === 'function' && typeof location !== 'undefined' && /^https?:$/.test(location.protocol);
  promise = !web ? Promise.resolve(null) : fetch(BASE + 'menu.json').then(r => r.ok ? r.json() : null).then(m => menuArtFrom(m)).catch(() => null);
  return promise;
}
