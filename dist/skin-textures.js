// CS2 finishes' pictures (Global Defensive), imported on the host's computer (tools/import-cs2-skins.mjs →
// user-assets/skins/, never shipped) and served by the room to everyone (a Windows guest without CS2 draws the Mac
// host's finishes). Per (model, finish, tier) two pictures: the paint (sRGB) and the mrw data (R metal, G rough,
// B wear rank, A coverage). One texture pair per (model, finish, tier), shared by every player and dropped gun that
// shows it (refcounted). Off the play path: fetched and decoded off the main thread (createImageBitmap, at the tier's
// size), sent to the GPU one texture a frame, everything at once while the gate is open (lab.js: not during a live
// round — freeze, buy time, warmup, a menu, dead in deathmatch, a loading card). In the fight: your own hand's (tier 'fp')
// at once; another player's gun or a dropped one that is on screen now (a material waits for it: e.waiters) trickles in
// — one pair fetched at a time, TRICKLE_FETCH apart, one texture to the GPU per TRICKLE_UP — so a guest on a deathmatch
// map, alive and out of menus, sees the host's finish in a few seconds, not never (1.9.2); what is only prefetched waits
// for a quiet moment. Until its pictures are in, a CS2 finish draws the gun's own look (skin-render.js). Least
// recently used pictures nobody shows are freed once over the budget, outside live rounds only.
import { gdTexSize, gdFpTexSize } from './gd-preset.js';   // (v53 stage 6: Low / Very Low texture cap)
import * as THREE from './three.module.js';
import { textureSize, anisotropy } from './texture-quality.js';

export const SKIN_BUDGET = 128 * 1024 * 1024;   // bytes of skin textures (RGBA8 + mips) kept on the GPU at most (PLAN §5.4)
const TIERS = { fp: 1024, tp: 512, pv: 128 };   // your own first-person gun at 1024, everyone else's (and drops) at 512, 'pv' a preview (below)
// (1.9.4) 'pv': every CS2 finish any player has picked, for guns nobody holds yet, at 128 (≈ 0.17 MB a pair on the GPU) — so
// a gun bought mid-round shows its finish from its first frame (skin-render.js draws a ready pair of another tier until its
// own is in), not the plain gun for 0.3–1.9 s as a guest saw the host's AK, Galil, Tec-9 in a live Dust II round. The room
// serves the files immutable: the 512 later is read from the browser's cache, not fetched again.
const tierSize = t => Math.min(TIERS[t] || 512, gdTexSize(textureSize()));   /* (v53 stage 6: the GD preset's texture cap) */
// (3b) Your own view's finish at 2048 where the import made one (tools/import-cs2-skins.mjs --fp2k: paint2k / mrw2k, the
// star knives) and the preset's first-person cap reaches it (gdFpTexSize: Medium and up, Settings' texture quality
// Medium or higher) — the skin's paint was 1024 on a knife a hand's length from the eye.
const fp2k = e => e.tier === 'fp' && !!e.files?.paint2k && !!e.files?.mrw2k && gdFpTexSize(textureSize() * 2) >= 2048;
const reliefOf = e => e.tier === 'fp' && typeof e.files?.nrm === 'string' && !fp2k(e);   // (your own gun alone: one more picture only where the finish has relief)
let manifest = null, manifestP = null, base = '/user-assets/skins/', gate = () => true, fetchGate = null, renderer = null, readyFn = null, manifestFns = new Set();
const entries = new Map(), fetchQ = [], uploadQ = []; let inflight = 0, pumping = false, bytes = 0, trickling = 0, nextFetchT = 0, nextUpT = 0;
export const TRICKLE_FETCH = 1500, TRICKLE_UP = 250;   // (ms: in the fight, between two shown pairs' fetches — ≤ ~1 MB/s on a guest's link — and two uploads)
const stats = { uploads: 0, fetches: 0, failed: 0, evicted: 0 };
// Hooks (lab.js / tests): gate() true while textures may go to the GPU; fetchGate (default: gate) while files may be
// fetched (a guest on Wi-Fi fetches nothing mid-round: the room's stream keeps the link); the renderer.
export function setSkinGate(fn, fetchFn = null) { gate = fn || (() => true); fetchGate = fetchFn; kick(); }
export const setSkinRenderer = r => { renderer = r; };
// The same gates for the CS2 gloves' pictures (glove-assets.js): one rule for every picture of a skin.
export const skinGateOpen = () => gate(), skinFetchOpen = () => (fetchGate || gate)(), skinRenderer = () => renderer || globalThis.__infra?.renderer || null;
export const onSkinReady = fn => { readyFn = fn; };   // (skin-render.js: binds a pair to the materials waiting for it)
export const onSkinManifest = fn => { manifestFns.add(fn); return () => manifestFns.delete(fn); };
// Tests: a loader without a browser (fetchImage(url, { size, data }) → image-like { width, height }).
let fetchImage = (url, { size, data }) => fetch(url).then(r => { if (!r.ok) throw Error(r.status + ' ' + url); return r.blob(); })
  .then(b => createImageBitmap(b, { resizeWidth: size, resizeHeight: size, resizeQuality: 'high', premultiplyAlpha: 'none', colorSpaceConversion: data ? 'none' : 'default' }));   // (mrw is data: no colour management, no premultiplied alpha)
export const setSkinLoader = (f, b) => { if (f) fetchImage = f; if (b) base = b; };
const web = () => typeof fetch === 'function' && typeof location !== 'undefined' && /^https?:$/.test(location.protocol);
// The host's manifest (skins.json), fetched again when the room's catalogue changes (A.skinCat: the data track calls
// loadSkinManifest(true)). null: none (CI, a host without the import).
export function loadSkinManifest(force = false, given) {
  if (given !== undefined) { setManifest(given); return Promise.resolve(manifest); }
  if (manifestP && !force) return manifestP;
  if (!web()) return manifestP = Promise.resolve(null);
  return manifestP = fetch(base + 'skins.json?t=' + Date.now(), { cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null).then(m => { setManifest(m); return manifest; });
}
function setManifest(m) { const was = manifest?.made; manifest = m && typeof m === 'object' && m.version === 1 ? m : null;
  if (was !== manifest?.made) { for (const e of entries.values()) if (!e.refs) drop(e); for (const fn of manifestFns) fn(manifest); } }
export const skinManifest = () => manifest;
// Files for a finish on a model: guns 'cs2:<kit>' (manifest.weapons[model].finishes[kit]); knives 'cs2k:<family>'
// (manifest.knives[family].models[model]); null when this model has no bake of it (it draws the built-in stand-in).
export function finishFiles(model, finish) {
  if (!manifest || !model || typeof finish !== 'string') return null;
  if (finish.startsWith('cs2:')) { const f = manifest.weapons?.[model]?.finishes?.[finish.slice(4)]; return f?.paint && f.mrw ? f : null; }
  if (finish.startsWith('cs2k:')) { const f = manifest.knives?.[finish.slice(5)]?.models?.[model]; return f?.paint && f.mrw ? f : null; }
  return null;
}
// A file of the import by its manifest path (fp-view.js: the star knives' CS2 base pictures), versioned by the bake.
export const skinFileURL = rel => base + rel + '?m=' + encodeURIComponent(manifest?.made || '');
// The picker's thumbnail of a CS2 finish (PLAN §5.7: CS2's own econ icon from this install, an <img>, no GPU): guns
// manifest.weapons[w].finishes[kit].icon, knives manifest.knives[family].icon[knife]; null when there is none.
export function skinIconURL(model, finish) {
  if (!manifest || typeof finish !== 'string') return null; let rel = null;
  if (finish.startsWith('cs2:')) rel = manifest.weapons?.[model]?.finishes?.[finish.slice(4)]?.icon; else if (finish.startsWith('cs2k:')) { const ic = manifest.knives?.[finish.slice(5)]?.icon; rel = ic?.[model]; }   // (never another knife's icon: a knife without this bake draws the built-in stand-in, the menu its swatch)
  return rel ? skinFileURL(rel) : null;
}
// The manifest's built-in stand-in for a CS2 finish (fbId), when the skin record carries none.
export function fbOf(finish) { if (!manifest || typeof finish !== 'string') return null; return (finish.startsWith('cs2:') ? Object.values(manifest.weapons || {}).find(w => w.finishes?.[finish.slice(4)])?.finishes[finish.slice(4)] : manifest.knives?.[finish.slice(5)])?.fbId || null; }
// 1.9.4: what a CS2 finish is made of, for how it is drawn (skin-render.js): anodized — the manifest's paint style 4, 5 or 6
// (items_game: anodized, anodized multi — Doppler, Gamma Doppler, Marble Fade —, anodized airbrush — Fade): coloured
// chrome; pearl — its g_flPearlescentScale (the hue that turns with the view: Black Pearl 1, Doppler .1 – .2, Gamma
// Doppler −.5 – .4). Read once, when the finish's pair is made.
export function finishStyle(model, finish) {
  const f = !manifest || typeof finish !== 'string' ? null : finish.startsWith('cs2:') ? manifest.weapons?.[model]?.finishes?.[finish.slice(4)] : finish.startsWith('cs2k:') ? manifest.knives?.[finish.slice(5)] : null;
  const st = +f?.style || 0, pearl = Number.isFinite(+f?.pearl) ? Math.max(-1, Math.min(1, +f.pearl)) : 0; return { anodized: st >= 4 && st <= 6, pearl };
}
// The pair for (model, finish, tier), made on first ask (not loaded yet: want() queues it). null: nothing to draw.
export function texEntry(model, finish, tier = 'tp') {
  const files = finishFiles(model, finish); if (!files) return null; const key = model + '|' + finish + '|' + tier; let e = entries.get(key);
  if (!e) { e = { key, model, finish, tier, files, look: finishStyle(model, finish), state: 'idle', refs: 0, used: 0, bytes: 0, size: 0, paint: null, mrw: null, nrm: null, img: null, waiters: new Set() }; entries.set(key, e); }
  return e;
}
export function acquire(e) { if (e) { e.refs++; e.used = performance.now(); } }
export function release(e) { if (e && e.refs > 0) { e.refs--; e.used = performance.now(); } }
// Someone shows it: queue its load (nothing is fetched or uploaded here — the pumps do, when allowed).
// A pair of another tier of the same finish on the same model that is ready now (skin-render.js: drawn while `tier`'s own
// loads — your own view's 1024 or another player's 512 meanwhile from the 512 / 1024 / 128 already in), or null. Not per
// frame (a material's skin set or its pictures in).
const ALT = { fp: ['tp', 'pv'], tp: ['fp', 'pv'], pv: [] };
export function readyAlt(model, finish, tier) { for (const t of ALT[tier] || ALT.tp) { const e = entries.get(model + '|' + finish + '|' + t); if (e?.state === 'ready') return e; } return null; }
// Its siblings (other tiers) whose materials wait: told this one is in (they draw it until their own is).
function tellSiblings(e) { if (!readyFn) return; for (const t in TIERS) { if (t === e.tier) continue; const s = entries.get(e.model + '|' + e.finish + '|' + t); if (s && s.state !== 'ready' && s.waiters.size) readyFn(s); } }
export function want(e, who, later = false) { if (!e) return; if (who) e.waiters.add(who); if (e.state === 'idle' || e.state === 'failed' && e.retry < performance.now()) { e.state = 'queued'; fetchQ.push(e); if (!later) kick(); } }
export const unwant = (e, who) => e?.waiters.delete(who);
// Load these ahead (freeze start: every player's guns at 'tp', your own at 'fp'): [{ model, finish, tier }].
export function prefetchSkins(list) { for (const w of list || []) want(texEntry(w.model, w.finish, w.tier), null, true); kick(); }   // (all queued, then one look: the picker sees the whole list — the latest picked preview first)
const raf = cb => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame : f => setTimeout(f, 16))(cb);
function kick() { fetchLoop(); if (uploadQ.length && !pumping) { pumping = true; raf(pump); } }
function fetchLoop() {
  while (inflight < 2 && fetchQ.length) {
    const open = (fetchGate || gate)(), i = nextOwn(fetchQ, !trickling && performance.now() >= nextFetchT, open); if (i < 0) break;
    const e = fetchQ.splice(i, 1)[0]; if (e.state !== 'queued') continue; const tr = !open && e.tier !== 'fp'; if (tr) { trickling++; nextFetchT = performance.now() + TRICKLE_FETCH; }
    e.state = 'fetch'; inflight++; stats.fetches++; const big = fp2k(e), size = big ? 2048 : tierSize(e.tier), v = '?m=' + encodeURIComponent(manifest?.made || '');
    // (1.9.4: your own hand's finish with a CS2 relief map — files.nrm, the gun's normal map with the finish's engraving
    //  in it — brings that third picture; every other pair is two, as before)
    Promise.all([fetchImage(base + (big ? e.files.paint2k : e.files.paint) + v, { size, data: false }), fetchImage(base + (big ? e.files.mrw2k : e.files.mrw) + v, { size, data: true }), reliefOf(e) ? fetchImage(base + e.files.nrm + v, { size: Math.min(size, TIERS.fp), data: true }).catch(() => null) : null])
      .then(([p, m, nr]) => { if (e.state !== 'fetch') { p.close?.(); m.close?.(); nr?.close?.(); return; } e.img = nr ? [p, m, nr] : [p, m]; e.state = 'decoded'; uploadQ.push(e); })
      .catch(err => { e.state = 'failed'; e.retry = performance.now() + 30000; stats.failed++; console.warn('skin texture', e.key, err?.message); if (readyFn) readyFn(e); })   // (its materials told: a finish whose pictures cannot load draws its built-in stand-in)
      .finally(() => { inflight--; if (tr) trickling--; kick(); });
  }
  if (fetchQ.length && !(fetchGate || gate)() && !retryT) retryT = setTimeout(() => { retryT = 0; fetchLoop(); }, 500);   // (one retry timer, however often kick() runs while the gate is shut)
}
let retryT = 0;
// In the fight, what may go next (an index into the queue, −1: nothing yet): your own hand (tier 'fp': the gun or knife
// you hold, or the one you watch in first person) first — two pictures, fetched and decoded off the main thread, then
// one texture a frame (on Low at the preset's cap) — else, when `more` (the trickle's turn), the first pair on screen
// now (a material waits for it). Before 1.9.2's fix both waited for a quiet moment — on a deathmatch map, alive, that
// was forever: the finish you equipped, and the host's finish on a guest's screen, showed a built-in stand-in.
// Prefetched pairs nobody shows yet still wait. A scan of the queue (≤ ~40), no allocation.
// (1.9.4) Then, on the trickle's turn, a preview ('pv': a finish picked for a gun nobody holds yet) — the latest picked first,
// it is the likeliest bought next. At a quiet moment (open) the same order, then anything: previews after the rest.
const nextOwn = (q, more, open = false) => { let k = -1, v = -1, r = -1; for (let i = 0; i < q.length; i++) { const t = q[i].tier; if (t === 'fp') return i; if (k < 0 && (more || open) && q[i].waiters.size) k = i; else if (t === 'pv') v = i; else if (r < 0) r = i; }
  return k >= 0 ? k : open ? (r >= 0 ? r : v) : more ? v : -1; };
const texOf = (img, data, tier) => { const t = new THREE.Texture(img); t.flipY = false; t.colorSpace = data ? THREE.NoColorSpace : THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;   // (a few MAC-10 / SSG 08 UVs lie outside 0..1)
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = tier === 'fp' ? anisotropy() : Math.min(4, anisotropy()); t.userData.shared = true; t.needsUpdate = true; return t; };
const sizeOf = img => Math.round((img.width || 0) * (img.height || 0) * 4 * 4 / 3);
// One texture to the GPU per frame while the gate is open; in the fight your own hand's one a frame, a shown pair's one
// per TRICKLE_UP (nextOwn), the rest wait.
// Nothing can go yet: a timer to the trickle's next turn while it is ahead (a shown pair waits for it), else 250 ms idle
// (only prefetched pairs, nobody shows them: before, a past nextUpT woke the pump every 16 ms, two closures each time);
// pumpLater made once — nothing allocated per wait. kick() from want() is no second chain (still 'pumping').
const pumpLater = () => raf(pump);
function pump() {
  pumping = false; if (!uploadQ.length) return; const open = gate(), now = performance.now(), at = nextOwn(uploadQ, now >= nextUpT, open); if (at < 0) { pumping = true; setTimeout(pumpLater, now < nextUpT ? Math.max(16, Math.min(250, nextUpT - now)) : 250); return; }   // (still 'pumping' while it waits: kick() starts no second chain)
  if (at > 0) uploadQ.unshift(uploadQ.splice(at, 1)[0]);   // (that pair first, past the others still waiting for a quiet moment)
  if (!open && uploadQ[0].tier !== 'fp') nextUpT = now + TRICKLE_UP;
  const e = uploadQ[0], r = renderer || globalThis.__infra?.renderer;
  if (e.state === 'decoded') { const which = !e.paint ? 0 : !e.mrw ? 1 : 2, t = texOf(e.img[which], which > 0, e.tier); if (which === 2) e.nrm = t; else if (which) e.mrw = t; else e.paint = t;
    try { r?.initTexture(t); } catch (err) { console.warn('skin upload', e.key, err?.message); } stats.uploads++; const b = sizeOf(e.img[which]); e.bytes += b; bytes += b;
    if (e.paint && e.mrw && (e.img.length < 3 || e.nrm)) { uploadQ.shift(); e.state = 'ready'; e.img = null; e.size = e.paint.image.width; if (readyFn) readyFn(e); else e.waiters.clear(); tellSiblings(e); evict(); } }   // (the images stay on the textures: three.js keeps them for a context loss)
  else uploadQ.shift();
  if (uploadQ.length) { pumping = true; raf(pump); }
}
function drop(e) { for (const t of [e.paint, e.mrw, e.nrm]) if (t) { t.dispose(); t.image?.close?.(); } for (const i of e.img || []) i?.close?.(); bytes -= e.bytes; e.bytes = 0; e.paint = e.mrw = e.nrm = e.img = null; e.state = 'idle'; e.waiters.clear(); entries.delete(e.key); }
// Over the budget: the least recently used pictures nobody shows go (only while the gate is open — never mid-round).
export function evict(budget = SKIN_BUDGET) {
  if (bytes <= budget || !gate()) return 0; let n = 0; const free = [...entries.values()].filter(e => !e.refs && e.state === 'ready').sort((a, b) => a.used - b.used);
  for (const e of free) { if (bytes <= budget) break; drop(e); n++; stats.evicted++; } return n;
}
export const skinTexStats = () => ({ ...stats, entries: entries.size, ready: [...entries.values()].filter(e => e.state === 'ready').length, referenced: [...entries.values()].filter(e => e.refs > 0).length, bytes, budget: SKIN_BUDGET, queued: fetchQ.length + uploadQ.length + inflight });
// Tests: run the upload pump once by hand (as one frame).
export const pumpSkinTextures = () => { if (uploadQ.length) pump(); };
export function resetSkinTextures() { for (const e of [...entries.values()]) drop(e); fetchQ.length = uploadQ.length = 0; inflight = trickling = nextFetchT = nextUpT = 0; pumping = false; bytes = 0; for (const k in stats) stats[k] = 0; manifest = null; manifestP = null; }
