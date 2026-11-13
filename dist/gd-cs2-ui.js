// CS2's own buy-menu and loadout-screen pictures, fonts and words, when this computer imported them from its own CS2
// install (tools/import-cs2-buymenu.mjs → user-assets/icons/buymenu/, or the desktop app's assets folder — Valve's files,
// never shipped). One fetch of buymenu.json per page (only over http(s), as the kill-feed icons), cached; then:
//   · the Stratum2 family as @font-face rules under CS2's own family names ("Stratum2", "Stratum2 Bold Monodigit" …), so
//     the menus' font stacks (gd-buymenu-view.js, gd-loadout-view.js) pick them up with no mapping — loaded by the
//     browser only when a rule uses one (font-display:swap);
//   · --gd-cs2-dots on <html>: CS2's bluedots background;
//   · cs2Icon(id) (equipment icons by GD id: kevlar → kevlar.svg, helmet → assaultsuit.svg, zeus → taser.svg …),
//     cs2UiIcon(name) (undo, filter, filter_line, cancel, sort, loadout …), cs2Name(id) / cs2Desc(id) (CS2's item
//     names and buy-menu descriptions).
// Nothing imported: every getter returns null and the pages keep GD's own Barlow ('GD UI'), pictures and words.
const BASE = '/user-assets/icons/buymenu/';
let state = null, promise = null; const subs = new Set();
const clean = (o, ok = v => typeof v === 'string' && v.length < 400) => Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {}).filter(([k, v]) => /^[\w:-]{1,40}$/.test(k) && ok(v)));
const SAFE_FILE = /^[\w.-]+(\/[\w.-]+)*$/;
// buymenu.json → the page's state (pure: the URLs and the @font-face text). m: { hash, icons, ui, dots, fonts, strings }.
export function cs2UiFrom(m, base = BASE) {
  if (!m || typeof m !== 'object' || (!m.icons && !m.fonts && !m.strings)) return null;
  const q = m.hash ? '?h=' + encodeURIComponent(String(m.hash)) : '', url = f => typeof f === 'string' && SAFE_FILE.test(f) && !f.includes('..') ? base + f.split('/').map(encodeURIComponent).join('/') + q : null;
  const urls = o => Object.fromEntries(Object.entries(clean(o)).map(([k, f]) => [k, url(f)]).filter(([, u]) => u));
  const fonts = (Array.isArray(m.fonts) ? m.fonts : []).filter(f => f && typeof f.family === 'string' && /^[\w .-]{1,60}$/.test(f.family) && url(f.file)).slice(0, 40)
    .map(f => ({ family: f.family, weight: Math.max(100, Math.min(900, Math.round((+f.weight || 400) / 100) * 100)), style: f.style === 'italic' ? 'italic' : 'normal', url: url(f.file) }));
  const S = m.strings && typeof m.strings === 'object' ? m.strings : {};
  return { icons: urls(m.icons), ui: urls(m.ui), dots: url(m.dots), fonts, names: clean(S.names), desc: clean(S.desc, v => typeof v === 'string' && v.length < 600) };
}
export const fontFaceCSS = fonts => (fonts || []).map(f => `@font-face{font-family:'${f.family}';src:url('${f.url}') format('truetype');font-weight:${f.weight};font-style:${f.style};font-display:swap}`).join('\n');
// Apply a state to the page (fonts once, the dots variable) and tell the listeners.
export function applyCs2Ui(st, doc = globalThis.document) {
  state = st || null; if (!state) return null;
  if (doc?.head && state.fonts.length && !doc.getElementById?.('gd-cs2-fonts')) { const s = doc.createElement('style'); s.id = 'gd-cs2-fonts'; s.textContent = fontFaceCSS(state.fonts); doc.head.append(s); }
  if (state.dots) doc?.documentElement?.style?.setProperty?.('--gd-cs2-dots', `url('${state.dots}')`);
  doc?.documentElement?.classList?.toggle?.('gd-cs2-font', state.fonts.length > 0);
  for (const cb of subs) { try { cb(state); } catch {} }
  return state;
}
export function loadCs2Ui() {
  if (promise) return promise;
  const web = typeof fetch === 'function' && typeof location !== 'undefined' && /^https?:$/.test(location.protocol);
  promise = !web ? Promise.resolve(null) : fetch(BASE + 'buymenu.json').then(r => r.ok ? r.json() : null).then(m => applyCs2Ui(cs2UiFrom(m))).catch(() => null);
  return promise;
}
export const cs2UiState = () => state;
export const cs2Icon = id => state?.icons[id] || null;
export const cs2UiIcon = n => state?.ui[n] || null;
export const cs2Name = id => state?.names[id] || null;
export const cs2Desc = id => state?.desc[id] || null;
export const cs2Dots = () => state?.dots || null;
// cb(state) now (when loaded) and whenever it loads; returns the unsubscribe.
export function onCs2Ui(cb) { subs.add(cb); if (state) { try { cb(state); } catch {} } return () => subs.delete(cb); }
