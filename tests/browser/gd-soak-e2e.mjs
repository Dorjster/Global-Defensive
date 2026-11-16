// Global Defensive soak (b12 graphics/heat — the owner: "after 2 matches my laptop going hot and max fps is 30"): several
// consecutive SHORT matches in ONE page session — Solo Defuse, 10 players (you + 9 bots fighting), round freeze time 0,
// first to `win` rounds — with a host rematch and a map change between them, as a player plays an evening. Logged every
// minute and at every match boundary (after a forced GC):
//   frames drawn (display clock) p50 / p95 / fps / over 33 ms, the pixel ratio, main-thread ms a frame (script + render),
//   JS heap, renderer.info (geometries, textures, programs, calls, triangles), live WebGL objects (buffers, textures,
//   framebuffers, renderbuffers, VAOs — created minus deleted), scene objects (all / visible / lights), DOM nodes, live
//   intervals and pending timeouts, live event listeners, requestAnimationFrame callbacks a drawn frame, audio nodes alive
//   (FinalizationRegistry) and buffer sources playing, Workers.
// Anything that grows match over match is a leak: the gates compare each boundary sample with the first one on the same map
// (maps differ) and the counters that must not depend on the map with the first boundary.
//   node tests/browser/gd-soak-e2e.mjs <repo> <out> [maps=dust2,dust2,mirage,dust2] [win=2] [roundS=60] [preset=Medium]
//        [view=1470x956@2] [prefs=<json>] [throttle=1] [gpux=1] [gpuload=0] [heat=1] [heatMin=0] [angle=metal] [headless=0] [gate=1] [maxMin=40] [deep=0] [cpuprof=0] [minFps=<gate>]
//   The CS2 maps / looks come from GD_MAPS_DIR / GD_ASSETS_DIR (the app's imported folders): without them it proves nothing.
//   maps: the map of each match in order; the same map twice in a row = a rematch, else the host's map change.
import { chromium } from 'playwright-core'; import { spawn, execFileSync } from 'node:child_process'; import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root, out, ...rest] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const O = Object.fromEntries(rest.map(a => { const i = a.indexOf('='); return i > 0 ? [a.slice(0, i), a.slice(i + 1)] : [a, '1']; }));
const MAPS = (O.maps || 'dust2,dust2,mirage,dust2').split(','), WIN = +(O.win || 2), ROUND_S = +(O.roundS || 60), PRESET = O.preset || 'Medium', VIEW = O.view || '1470x956@2', THROTTLE = +(O.throttle || 1), GPUX = +(O.gpux || 1), ANGLE = O.angle || 'metal', GATE = O.gate !== '0', MAX_MIN = +(O.maxMin || 40), LABEL = O.label || 'soak';
const sh = (c, a) => { try { return execFileSync(c, a, { encoding: 'utf8' }).trim(); } catch { return ''; } };
console.log('machine', JSON.stringify({ power: sh('pmset', ['-g', 'batt']).split('\n').slice(0, 2).join(' | '), therm: sh('pmset', ['-g', 'therm']).replace(/\s+/g, ' ').slice(0, 160), load: os.loadavg().map(x => +x.toFixed(2)), when: new Date().toISOString(), assets: process.env.GD_ASSETS_DIR || '(none)', maps: process.env.GD_MAPS_DIR || '(none)', MAPS, WIN, ROUND_S, PRESET, VIEW, THROTTLE, GPUX, ANGLE, GPULOAD: O.gpuload || 0, HEAT: O.heat || 1, HEATMIN: O.heatMin || 0 }));
const q = (a, k) => { if (!a.length) return null; const s = Float64Array.from(a).sort(); return +s[Math.min(s.length - 1, Math.floor(s.length * k))].toFixed(2); };
let failures = 0; const gate = (name, ok, detail) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + ' · ' + detail); if (!ok) failures++; return ok; };

const [, w, h, dsf] = /^(\d+)x(\d+)@([\d.]+)$/.exec(VIEW).map(Number);
const server = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'SOAK01', HOST_KEY: 'k', CAMPAIGN_SAVE: path.join(mkdtempSync(path.join(os.tmpdir(), 'sk-')), 's.json') }, stdio: ['ignore', 'pipe', 'pipe'] });
process.on('exit', () => { try { server.kill(); } catch {} });
const base = await new Promise(r => server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) r('http://127.0.0.1:' + m[1]); }));
const b = await chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: O.headless === '1', args: ['--mute-audio', '--use-angle=' + ANGLE, ...(ANGLE === 'swiftshader' ? ['--enable-unsafe-swiftshader'] : []), '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--enable-precise-memory-info', '--js-flags=--expose-gc', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows'] });
const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: dsf }); const errs = []; p.on('pageerror', e => errs.push(e.message + ' @ ' + String(e.stack || '').split('\n').slice(1, 3).map(l => l.trim().replace(/https?:\/\/[^/]+\//, '')).join(' < '))); p.on('dialog', d => d.accept()); let lastSt = null; p.on('crash', () => console.log('RENDERER CRASH (the page\'s process died) · last state', JSON.stringify(lastSt))); b.on('disconnected', () => console.log('BROWSER DISCONNECTED · last state', JSON.stringify(lastSt)));
await p.addInitScript(([preset, extra]) => {
  localStorage.setItem('infra-name', 'Soak'); localStorage.setItem('infra-face-name', 'Soak'); localStorage.setItem('infra-face', 'smile');
  localStorage.setItem('infra-player-preferences', JSON.stringify({ ...(preset === 'auto' ? { gdPreset: 'auto' } : { graphics: preset === 'Very Low' ? 'Low' : preset, gdPreset: preset }), ...(extra || {}) }));
  // ── counters installed before the game's own code runs ──
  const C = globalThis.__SK = { iv: new Set(), to: new Set(), lis: 0, lisBy: {}, raf: 0, gl: {}, audioMade: 0, audioDead: 0, audioBy: {}, playing: 0, workers: 0 };
  const si = setInterval, ci = clearInterval, st = setTimeout, ct = clearTimeout;
  globalThis.setInterval = function (f, ms, ...a) { const id = si.call(this, f, ms, ...a); C.iv.add(id); return id; };
  globalThis.clearInterval = function (id) { C.iv.delete(id); return ci.call(this, id); };
  globalThis.setTimeout = function (f, ms, ...a) { let id; const g = typeof f === 'function' ? function () { C.to.delete(id); return f.apply(this, arguments); } : f; id = st.call(this, g, ms, ...a); C.to.add(id); return id; };
  globalThis.clearTimeout = function (id) { C.to.delete(id); return ct.call(this, id); };
  const ra = requestAnimationFrame; globalThis.requestAnimationFrame = function (f) { C.raf++; return ra.call(this, f); };
  // listeners: net adds (same target+type+fn counted once, as the DOM does)
  const L = new WeakMap(), ael = EventTarget.prototype.addEventListener, rel = EventTarget.prototype.removeEventListener;
  const keyOf = (type, fn, o) => type + '|' + (!!(o === true || o?.capture));
  EventTarget.prototype.addEventListener = function (type, fn, o) { if (fn) { let m = L.get(this); if (!m) L.set(this, m = new Map()); let s = m.get(keyOf(type, fn, o)); if (!s) m.set(keyOf(type, fn, o), s = new Set()); if (!s.has(fn)) { s.add(fn); C.lis++; C.lisBy[type] = (C.lisBy[type] || 0) + 1; if (o?.once) { const t = this, k = keyOf(type, fn, o); ael.call(this, type, () => { const s2 = L.get(t)?.get(k); if (s2?.delete(fn)) { C.lis--; C.lisBy[type]--; } }, { once: true, capture: !!o?.capture }); } } } return ael.call(this, type, fn, o); };
  EventTarget.prototype.removeEventListener = function (type, fn, o) { const s = L.get(this)?.get(keyOf(type, fn, o)); if (s?.delete(fn)) { C.lis--; C.lisBy[type]--; } return rel.call(this, type, fn, o); };
  // WebGL objects alive (created − deleted)
  for (const G of [globalThis.WebGL2RenderingContext, globalThis.WebGLRenderingContext]) { if (!G) continue; for (const k of ['Buffer', 'Texture', 'Framebuffer', 'Renderbuffer', 'VertexArray', 'Program', 'Shader', 'Query']) { const mk = G.prototype['create' + k], del = G.prototype['delete' + k]; if (!mk || mk.__sk) continue; G.prototype['create' + k] = function () { const o = mk.apply(this, arguments); if (o) C.gl[k] = (C.gl[k] || 0) + 1; return o; }; G.prototype['create' + k].__sk = 1; G.prototype['delete' + k] = function (o) { if (o) C.gl[k] = (C.gl[k] || 0) - 1; return del.apply(this, arguments); }; } }
  // audio nodes alive (FinalizationRegistry, after a GC) and sources playing
  const fr = new FinalizationRegistry(k => { C.audioDead++; C.audioBy[k]--; });
  const AC = globalThis.AudioContext || globalThis.webkitAudioContext; if (AC) for (const k of Object.getOwnPropertyNames(BaseAudioContext.prototype).filter(k => /^create/.test(k) && !/Buffer$|PeriodicWave/.test(k))) { const f = BaseAudioContext.prototype[k]; BaseAudioContext.prototype[k] = function () { const n = f.apply(this, arguments); C.audioMade++; C.audioBy[k] = (C.audioBy[k] || 0) + 1; fr.register(n, k); if (k === 'createBufferSource' || k === 'createOscillator') { const s0 = n.start; n.start = function () { C.playing++; ael.call(n, 'ended', () => C.playing--, { once: true }); return s0.apply(n, arguments); }; } return n; }; }
  const Wk = globalThis.Worker; if (Wk) globalThis.Worker = class extends Wk { constructor(...a) { super(...a); C.workers++; } terminate() { C.workers--; return super.terminate(); } };
}, [PRESET, O.prefs ? JSON.parse(O.prefs) : null]);

await p.goto(base + '/'); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 60000 }); await p.waitForTimeout(1200);
// maps: 'menu:<map>' = leave the match from the Esc menu (back to the main menu), then a new Solo Defuse there
const mapOf = m => m.replace(/^menu:/, '');
const startSolo = async map => {
  await p.evaluate(() => document.querySelector('[data-start=arena]').click()); await p.waitForTimeout(500);
  await p.selectOption('#ss-ar-kind', 'defuse'); await p.waitForTimeout(300);
  const options = await p.evaluate(() => [...document.querySelectorAll('#ss-ar-map option')].map(o => o.value));
  for (const m of MAPS) if (!options.includes(mapOf(m))) { console.log('map not offered:', m, options); process.exit(2); }
  await p.selectOption('#ss-ar-map', map); await p.selectOption('#ss-ar-bots', '9');
  await p.evaluate(() => document.getElementById('ss-ar-solo').click());
  await p.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.arenaScene?.inArena(__infra.camera.position.z) && __infra.lab.world.operations.game.combat?.d?.teams, null, { timeout: 300000 });
  console.log('rules', await act({ type: 'settings', rules: { win: WIN, roundS: ROUND_S, start: 16000, ot: 'sudden' }, freeze: 0 }));
};
const leaveToMenu = async () => {
  await p.evaluate(() => __infra.lab.campaignUI.key('escape')); await p.waitForSelector('#gd-menu [data-gm=leave]', { state: 'visible', timeout: 10000 }).catch(() => {});
  await p.evaluate(() => document.querySelector('#gd-menu [data-gm=leave]')?.click());
  await p.waitForFunction(() => !document.getElementById('start-screen')?.hidden && __infra.lab.world.operations.game.mode !== 'arena', null, { timeout: 30000 }).catch(() => console.log('WARN leave slow'));
  await p.waitForTimeout(3000);
};
const act = a => p.evaluate(a => Promise.resolve(__infra.lab.lan.act({ type: 'arena', action: a })).then(r => r?.error ? 'ERR ' + r.error : (r?.message || r?.result || 'ok')).catch(e => 'ERR ' + e), a);
await startSolo(mapOf(MAPS[0]));
const cdp = await p.context().newCDPSession(p); if (THROTTLE > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: THROTTLE });

// ── the in-page meter ──
await p.evaluate(([k, L]) => { const I = __infra, r = I.renderer, g = I.gfx, C = __SK;
  const M = globalThis.__M = { drawn: [], cpu: [], rend: [], ratio: [], raf0: C.raf, frames: 0, last: 0 };
  if (k > 1) { const spr = r.setPixelRatio; spr.call(r, r.getPixelRatio() * Math.sqrt(k)); M.wanted = []; r.setPixelRatio = function (v) { M.wanted.push(+(+v).toFixed(2)); }; }
  // a GPU that is slower than this Mac, and one that slows as it heats (gpuload / heat / heatMin): after every frame the game
  // draws, a full-screen pass whose per-pixel cost is `gpuload` loop iterations (× 1 → × heat over heatMin minutes) and adds
  // nothing to the picture — its cost scales with the pixels drawn, so the dynamic resolution sees (and can answer) it
  // exactly as on a weak or throttling GPU (unlike gpux, which holds the resolution)
  M.load = null; if (L.n > 0) import('./three.module.js').then(T => { const mat = new T.ShaderMaterial({ uniforms: { uN: { value: L.n }, uZ: { value: 0 } }, vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'uniform float uN;uniform float uZ;void main(){vec2 p=gl_FragCoord.xy*.001;float a=0.;for(int i=0;i<4096;i++){if(float(i)>=uN)break;a+=sin(p.x*float(i)+a)*cos(p.y+a*1.3);}gl_FragColor=vec4(vec3(a*uZ),0.);}', blending: T.AdditiveBlending, depthTest: false, depthWrite: false, transparent: true });
    const q = new T.Mesh(new T.PlaneGeometry(2, 2), mat); q.frustumCulled = false; const sc = new T.Scene(); sc.add(q); const cam = new T.OrthographicCamera(); M.load = { sc, cam, mat, t0: performance.now(), k: 1 }; });
  const drawLoad = () => { const Ld = M.load; if (!Ld) return; const m = (performance.now() - Ld.t0) / 60000; Ld.k = 1 + (L.heat - 1) * Math.min(1, L.heatMin > 0 ? m / L.heatMin : 1); Ld.mat.uniforms.uN.value = Math.round(L.n * Ld.k); const ac = r.autoClear, rt = r.getRenderTarget(); r.autoClear = false; r.setRenderTarget(null); r.render(Ld.sc, Ld.cam); r.autoClear = ac; r.setRenderTarget(rt); };
  const f = g.render; g.render = function () { const t0 = performance.now(); const o = f.apply(this, arguments); M.rend.push(performance.now() - t0); drawLoad(); const now = document.timeline.currentTime ?? t0; if (M.last) M.drawn.push(now - M.last); M.last = now; M.ratio.push(r.getPixelRatio()); M.frames++; return o; };
  M.res = []; { const spr0 = r.setPixelRatio; r.setPixelRatio = function (v) { if (Math.abs(v - r.getPixelRatio()) > .001) M.res.push([+((performance.now()) / 60000).toFixed(2), +r.getPixelRatio().toFixed(2), +(+v).toFixed(2), I.lab.world.operations.game.combat?.d?.round?.phase || '']); return spr0.apply(this, arguments); }; }
  M.sc = []; setInterval(() => { const P = I.gdPerf, X = P?.scaleIn, D = P?.scaler?.debug, n = performance.now(); if (!X || !D) return; M.sc.push({ med: +(+X.median || 0).toFixed(1), mean: +(+X.mean || 0).toFixed(1), late: X.late, cpu: +(+X.cpu || 0).toFixed(1), cpuRaw: +(+X.cpuRaw || 0).toFixed(1), rend: +(+X.rend || 0).toFixed(1), rbase: +(+X.rendBase || 0).toFixed(1), hold: X.hold, gpu: X.gpu, slow: D.slowChecks, q: D.qSlow, want: D.wantDown, noDown: D.noDownUntil > n ? Math.round((D.noDownUntil - n) / 1000) : 0, bad: D.badUntil > n ? Math.round((D.badUntil - n) / 1000) : 0, downAt: D.downAt ? 1 : 0, byFight: D.byFight }); if (M.sc.length > 24) M.sc.shift(); }, 5000);
  const up = I.lab.update; I.lab.update = function () { const t0 = performance.now(); try { return up.apply(this, arguments); } finally { M.cpu.push(performance.now() - t0); } };
  M.take = () => { const res = M.res; M.res = []; const sc = M.sc.filter((x, i) => i % 3 === 0); const d = M.drawn, c = M.cpu, rd = M.rend; M.rend = []; rt = M.ratio, fr = M.frames, rf = C.raf - M.raf0; M.drawn = []; M.cpu = []; M.ratio = []; M.frames = 0; M.raf0 = C.raf; return { d, c, rd, rt, fr, rf, res, sc, appCpu: I.gdPerf?.cpuMs?.() }; };
  M.census = () => { let all = 0, vis = 0, lights = 0, skinned = 0; I.scene.traverse(o => { all++; if (o.isLight) lights++; if (o.isSkinnedMesh) skinned++; }); I.scene.traverseVisible(() => vis++); let gnd = 0; for (const o of I.lab.arenaScene?.group?.children || []) if (o.userData?.gid) o.traverse(() => gnd++);   /* (b13 integrate: the guns lying on the floor at that moment — userData.gid — counted apart: how many the bots dropped is the match's, not a leak) */ const ri = r.info, gm = I.lab.world.operations.game, d = gm.combat?.d;
    return { geo: ri.memory.geometries, tex: ri.memory.textures, programs: ri.programs?.length || 0, progKeys: (ri.programs || []).map(q => { let h = 0; const k = String(q.cacheKey || ''); for (let i = 0; i < k.length; i++) h = (h * 31 + k.charCodeAt(i)) | 0; return q.name + ':' + (h >>> 0).toString(36); }), calls: ri.render.calls, tris: ri.render.triangles, gl: { ...C.gl }, glBuf: C.gl.Buffer || 0, glTex: C.gl.Texture || 0, glFb: (C.gl.Framebuffer || 0) + (C.gl.Renderbuffer || 0), scene: all, sceneNoDrops: all - gnd, dropObjs: gnd, visible: vis, lights, skinned, sceneKids: I.scene.children.length, dom: document.getElementsByTagName('*').length, domBy: (() => { const m = {}; for (const e of document.body.getElementsByTagName('*')) { const a = e.closest('[id]'); const k = a ? a.id : '(none)'; m[k] = (m[k] || 0) + 1; } return Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 10); })(), intervals: C.iv.size, timeouts: C.to.size, listeners: C.lis, lisTop: Object.entries(C.lisBy).sort((a, b) => b[1] - a[1]).slice(0, 6), audioAlive: C.audioMade - C.audioDead, audioBy: Object.fromEntries(Object.entries(C.audioBy).filter(([, v]) => v > 3)), playing: C.playing, workers: C.workers, heap: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null, map: I.lab.arenaScene?.map, file: !!I.lab.arenaScene?.boxes?.nadeMesh, ratio: +r.getPixelRatio().toFixed(2), score: d ? d.score.t + ':' + d.score.ct : '', round: d?.n, phase: d?.round?.phase, history: d?.history?.length, nades: (gm.combat?.nades || []).length, ground: (gm.combat?.ground || gm.arena?.ground || []).length, gdPreset: I.scene.userData.gdPreset?.name, loadK: M.load ? +M.load.k.toFixed(2) : null, cap: I.gdPerf?.frameCap?.(), autoq: I.gdAuto?.status ? { preset: I.gdAuto.status.preset, state: I.gdAuto.status.state, fps: I.gdAuto.status.fps } : null };
  };
}, [GPUX, { n: +(O.gpuload || 0), heat: +(O.heat || 1), heatMin: +(O.heatMin || 0) }]);
const info = await p.evaluate(() => { const gl = __infra.renderer.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info'); return { gpu: e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : '', css: [innerWidth, innerHeight, devicePixelRatio], ratio: __infra.renderer.getPixelRatio(), version: document.title }; });
console.log('view', VIEW, JSON.stringify(info));

// the whole process tree's resident memory (MB: browser + GPU + renderer + helpers + the room server) — a page that grows outside the JS heap
const chromeMB = () => { try { const root = process.pid; /* this script's process tree: the browser, its GPU / renderer helpers, the room server */ const rows = sh('ps', ['-axo', 'pid=,ppid=,rss=']).split('\n').map(l => l.trim().split(/\s+/).map(Number)); const kids = new Set([root]); for (let k = 0; k < 5; k++) for (const [pid, pp] of rows) if (kids.has(pp)) kids.add(pid); return Math.round(rows.filter(r => kids.has(r[0])).reduce((a, r) => a + r[2], 0) / 1024); } catch { return null; } };
const t0 = Date.now(), per = [], marks = []; let lastMin = t0;
const minute = async tag => { const T = await p.evaluate(() => ({ ...__M.take(), c: __M.census() })); if (T.res.length) console.log('res', JSON.stringify(T.res)); console.log('scaler', JSON.stringify(T.sc)); const d = T.d.filter(x => x < 1000), sec = (Date.now() - lastMin) / 1000; lastMin = Date.now();
  const row = { t: +((Date.now() - t0) / 60000).toFixed(1), tag, fps: +(d.length / Math.max(1, sec)).toFixed(1), p50: q(d, .5), p95: q(d, .95), over33: d.filter(x => x > 33.4).length, cpuP50: q(T.c, .5), cpuP95: q(T.c, .95), renderP50: q(T.rd, .5), renderP95: q(T.rd, .95), appCpuMed: T.appCpu ? +T.appCpu.toFixed(1) : null, minRatio: T.rt.length ? +Math.min(...T.rt).toFixed(2) : null, rafPerFrame: T.fr ? +(T.rf / T.fr).toFixed(2) : null, therm: sh('pmset', ['-g', 'therm']).match(/CPU_Speed_Limit\s*=\s*(\d+)/)?.[1] || '', roomCpu: +(sh('ps', ['-o', '%cpu=', '-p', String(server.pid)]) || 0), roomMB: Math.round(+(sh('ps', ['-o', 'rss=', '-p', String(server.pid)]) || 0) / 1024), chromeMB: chromeMB(), ...T.c };
  per.push(row); console.log('minute', JSON.stringify(row)); if (!/^m\d+ end$/.test(tag) || true) { for (const x of d) mFrames.push(x); mRatios.push(...T.rt.filter((_, i) => i % 30 === 0)); } };
const mFrames = [], mRatios = [], matchStats = [];
// per match: the frames drawn (all of them, freeze 0 = all play), their fps, p50 / p95 / p99, the share that missed a refresh, the pixel ratios used
const matchStat = (map, preset) => { const d = mFrames.splice(0), rt = mRatios.splice(0), sum = d.reduce((a, b) => a + b, 0); const row = { map, preset, frames: d.length, fps: d.length ? +(1000 * d.length / sum).toFixed(1) : 0, p50: q(d, .5), p95: q(d, .95), p99: q(d, .99), missed: d.length ? +(100 * d.filter(x => x > 20).length / d.length).toFixed(1) : 0, ratioMin: rt.length ? +Math.min(...rt).toFixed(2) : null, ratioMed: q(rt, .5) }; matchStats.push(row); console.log('matchstat', JSON.stringify(row)); return row; };
// object census (deep=1, at match boundaries, after the GC): live objects by prototype through CDP Runtime.queryObjects —
// three.js objects / geometries / materials / textures (in the scene or not), ArrayBuffers (count and MB), DOM elements (in
// the document or detached), audio buffers — grouped by constructor: what a leak keeps alive, without a multi-GB heap snapshot
const DEEP = O.deep === '1';
const objCensus = async () => { const R = {};
  const protos = { obj3d: 'Object.getPrototypeOf(Object.getPrototypeOf(__infra.scene))', geo: '(()=>{let g;__infra.scene.traverse(o=>{if(!g&&o.geometry?.isBufferGeometry)g=o.geometry;});let q=Object.getPrototypeOf(g);while(Object.getPrototypeOf(q)&&Object.getPrototypeOf(q).constructor.name!==\'EventDispatcher\')q=Object.getPrototypeOf(q);return q;})()', mat: '(()=>{let m;__infra.scene.traverse(o=>{if(!m&&o.material&&!Array.isArray(o.material))m=o.material;});let q=Object.getPrototypeOf(m);while(Object.getPrototypeOf(q)&&Object.getPrototypeOf(q).constructor.name!==\'EventDispatcher\')q=Object.getPrototypeOf(q);return q;})()', tex: '(()=>{let t;__infra.scene.traverse(o=>{if(!t&&o.material?.map)t=o.material.map;});let q=Object.getPrototypeOf(t);while(Object.getPrototypeOf(q)&&Object.getPrototypeOf(q).constructor.name!==\'EventDispatcher\')q=Object.getPrototypeOf(q);return q;})()', ab: 'ArrayBuffer.prototype', el: 'Element.prototype', abuf: 'AudioBuffer.prototype', fn: 'Function.prototype' };
  for (const [k, expr] of Object.entries(protos)) { try {
    const pr = await cdp.send('Runtime.evaluate', { expression: expr, objectGroup: 'sk-census' }); if (!pr.result?.objectId) { R[k] = 'n/a'; continue; }
    const qo = await cdp.send('Runtime.queryObjects', { prototypeObjectId: pr.result.objectId, objectGroup: 'sk-census' });
    const fnS = k === 'ab' ? 'function(){let n=0,b=0;const big={};for(const a of this){n++;b+=a.byteLength;}return {n,mb:+(b/1048576).toFixed(1)};}'
      : k === 'el' ? 'function(){let n=0,det=0;const by={};for(const e of this){n++;try{if(!e.isConnected){det++;let r=e;while(r.parentNode)r=r.parentNode;const key=String(r.id||(typeof r.className===\'string\'?r.className:\'\')||r.nodeName||\'?\').slice(0,40);by[key]=(by[key]||0)+1;}}catch{}}return {n,det,top:Object.entries(by).sort((a,b)=>b[1]-a[1]).slice(0,6)};}'
      : k === 'abuf' ? 'function(){let n=0,s=0;for(const a of this){n++;s+=a.length*a.numberOfChannels*4;}return {n,mb:+(s/1048576).toFixed(1)};}'
      : k === 'fn' ? 'function(){return {n:this.length};}'
      : k === 'obj3d' ? 'function(){const sc=__infra.scene;let n=0,out=0;const by={};for(const o of this){n++;let r=o;while(r.parent)r=r.parent;if(r!==sc){out++;const key=o.constructor.name+\':\'+(o.name||Object.keys(o.userData||{}).slice(0,2).join(\',\')||\'-\');by[key]=(by[key]||0)+1;}}return {n,out,top:Object.entries(by).sort((a,b)=>b[1]-a[1]).slice(0,8)};}'
      : 'function(){let n=0,mb=0;const by={};for(const g of this){n++;if(g.attributes)for(const a of Object.values(g.attributes))mb+=a.array?.byteLength||0;if(g.index)mb+=g.index.array.byteLength;const key=g.constructor.name+(g.name?\':\'+g.name:\'\');by[key]=(by[key]||0)+1;}return {n,mb:+(mb/1048576).toFixed(1),top:Object.entries(by).sort((a,b)=>b[1]-a[1]).slice(0,8)};}';
    const r = await cdp.send('Runtime.callFunctionOn', { objectId: qo.objects.objectId, functionDeclaration: fnS, returnByValue: true });
    R[k] = r.result?.value ?? r.exceptionDetails?.text;
  } catch (e) { R[k] = 'ERR ' + String(e.message || e).slice(0, 80); } finally { await cdp.send('Runtime.releaseObjectGroup', { objectGroup: 'sk-census' }).catch(() => {}); } }   // (the census's own handles released: queryObjects' arrays in the default group kept every object it ever listed alive)
  return R; };
const boundary = async tag => { const c = await p.evaluate(async () => { for (let i = 0; i < 3; i++) { globalThis.gc?.(); await new Promise(r => setTimeout(r, 200)); } return __M.census(); }); const row = { t: +((Date.now() - t0) / 60000).toFixed(1), tag, ...c, chromeMB: chromeMB() }; if (DEEP) row.objs = await objCensus(); marks.push(row); console.log('boundary', JSON.stringify(row)); return row; };
const st = () => p.evaluate(() => { const d = __infra.lab.world.operations.game.combat?.d; return { over: !!d?.matchOver, n: d?.n, phase: d?.round?.phase, map: __infra.lab.arenaScene?.map, loading: document.getElementById('ar-load')?.hidden === false, score: d ? d.score.t + ':' + d.score.ct : '', heap: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null }; }).then(r => (lastSt = r));

// the first match starts with the rules: the host's rematch
console.log('restart', await act({ type: 'restart' }));
await p.waitForTimeout(4000); await p.evaluate(() => __M.take());
let timedOut = false, profiled = false;
// cpuprof=1: a 15 s CPU profile of the main thread mid-match (CDP Profiler): self time by function and by file
const cpuProfile = async () => { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 }); await cdp.send('Profiler.start'); await p.waitForTimeout(15000); const { profile } = await cdp.send('Profiler.stop');
  const byId = new Map(profile.nodes.map(n => [n.id, n])), self = new Map(); const dt = profile.timeDeltas; for (let i = 0; i < profile.samples.length; i++) self.set(profile.samples[i], (self.get(profile.samples[i]) || 0) + (dt[i] || 0));
  const fn = {}, file = {}; let tot = 0; for (const [id, us] of self) { const n = byId.get(id), cf = n.callFrame, f = (cf.url || '').split('/').pop() || '(' + cf.functionName + ')', k = (cf.functionName || '(anon)') + ' ' + f + ':' + cf.lineNumber; tot += us; fn[k] = (fn[k] || 0) + us; file[f] = (file[f] || 0) + us; }
  const top = (o, n) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => [k, +(v / 1000 / 15).toFixed(2) + ' ms/s', +(100 * v / tot).toFixed(1) + '%']);
  console.log('cpuprof files', JSON.stringify(top(file, 25))); console.log('cpuprof fns', JSON.stringify(top(fn, 40))); await cdp.send('Profiler.disable'); };
for (let m = 0; m < MAPS.length; m++) {
  const tm = Date.now(); console.log('match', m + 1, MAPS[m]);
  // play: bots fight; you stay where you spawned (spectating once dead). A minute row every 60 s.
  for (;;) { await p.waitForTimeout(5000); if (Date.now() - lastMin >= 60000) { await minute('m' + (m + 1)); if (O.cpuprof === '1' && !profiled && Date.now() - tm > 90000) { profiled = true; await cpuProfile(); } } const s = await st(); if (s.over) break; if (Date.now() - tm > 12 * 60000 || Date.now() - t0 > MAX_MIN * 60000) { console.log('WARN match did not end', JSON.stringify(s)); timedOut = true; break; } }
  await p.waitForTimeout(3000); await minute('m' + (m + 1) + ' end'); matchStat(mapOf(MAPS[m]), PRESET); await boundary('after match ' + (m + 1) + ' on ' + mapOf(MAPS[m]));
  if (timedOut || m === MAPS.length - 1) break;
  const next = mapOf(MAPS[m + 1]);
  if (MAPS[m + 1].startsWith('menu:')) { await leaveToMenu(); await boundary('at the main menu after match ' + (m + 1)); marks.pop(); console.log('menu census taken'); await startSolo(next); console.log('restart', await act({ type: 'restart' })); }
  else if (next === mapOf(MAPS[m])) console.log('rematch', await act({ type: 'restart' }));
  else { console.log('change-map', next, await act({ type: 'change-map', map: next })); await p.waitForFunction(m => __infra.lab.arenaScene?.map === m && document.getElementById('ar-load')?.hidden !== false, next, { timeout: 300000 }).catch(() => console.log('WARN map change slow')); await p.waitForTimeout(1500); const s = await st(); if (s.over || s.phase === 'warmup') console.log('restart after map change', await act({ type: 'restart' })); }
  await p.waitForTimeout(4000); await p.evaluate(() => __M.take()); lastMin = Date.now();
}
const result = { info, MAPS, WIN, ROUND_S, PRESET, VIEW, THROTTLE, GPUX, ANGLE, GPULOAD: O.gpuload || 0, HEAT: O.heat || 1, per, marks, matchStats, errs: errs.slice(0, 10) };
writeFileSync(path.join(out, `soak-${LABEL}.json`), JSON.stringify(result, null, 1));

// ── gates: nothing grows match over match ──
for (const r of marks) r.glSh = r.gl?.Shader ?? null;   // (b12 heat: shaders alive — three.js left a compiled-but-never-drawn program's two shaders behind when the program went; app.js deletes them with it)
const byMap = {}; for (const r of marks) (byMap[r.map] ||= []).push(r);
const grow = (k, slack) => Object.entries(byMap).filter(([, a]) => a.length >= 2).map(([m, a]) => [m, a[0][k], a.at(-1)[k], a.at(-1)[k] - a[0][k] <= slack(a[0][k])]);
const G = (name, k, slack) => { const g = grow(k, slack); if (g.length) gate(name, g.every(x => x[3]), JSON.stringify(g.map(x => x.slice(0, 3)))); };
// counters that don't depend on the map (DOM, listeners, timers, audio): the last boundary against the second (the first
// visit to the main menu / team select builds their parts once — not growth), or the first when there are only two
const GA = (name, k, slack) => { if (marks.length < 2) return; const a = marks[marks.length >= 3 ? 1 : 0], z = marks.at(-1); gate(name, z[k] - a[k] <= slack(a[k]), JSON.stringify([a.tag, a[k], z.tag, z[k]])); };
if (GATE) {
  gate('every match on a CS2 map file (imported assets)', marks.every(r => r.file), marks.map(r => r.map + ':' + r.file).join(' '));
  gate('all matches played to the end', !timedOut && marks.length === MAPS.length, marks.length + '/' + MAPS.length);
  G('GPU geometries: same map, the later match not above the first (+8)', 'geo', () => 8);
  G('GPU textures: same map, not above the first (+3)', 'tex', () => 3);
  G('WebGL buffers alive: not growing (+24)', 'glBuf', () => 24);
  G('WebGL textures alive: not growing (+3)', 'glTex', () => 3);
  G('WebGL framebuffers + renderbuffers alive: not growing (+2)', 'glFb', () => 2);
  G('JS heap after GC: same map within 3 % (≥ 12 MB)', 'heap', v => Math.max(12, v * .03));
  G('scene objects (the dropped guns lying on the floor left out): not growing (+40)', 'sceneNoDrops', () => 40);
  GA('DOM nodes: not growing (+60)', 'dom', () => 60);
  GA('intervals: not growing', 'intervals', () => 1);
  GA('pending timeouts: not growing (+15)', 'timeouts', () => 15);
  GA('event listeners: not growing (+10)', 'listeners', () => 10);
  GA('audio nodes alive after GC: not growing (+40)', 'audioAlive', () => 40);
  G('shader programs: not growing (+8, ≥ 4 %)', 'programs', v => Math.max(8, v * .04));   // (review: renderer.info.programs is the programs IN USE at the sample — a later visit holds 3–5 more (Low inferno 188 → 191, Medium dust2 211 → 216) and the key diff below shows which: the same programs under another material's name, plus 2–3 effect variants on screen at that moment; constant through each match and the WebGL shaders alive fall, so +2 flagged a snapshot, not growth. A program leak of a few a match still fails within 2–3 matches; the 1.7.0 shader leak, +40 a map change, is gated below.)
  for (const [m, a] of Object.entries(byMap)) if (a.length >= 2 && a[0].progKeys && a.at(-1).progKeys) { const c = n => { const o = {}; for (const k of n) o[k] = (o[k] || 0) + 1; return o; }, x = c(a[0].progKeys), y = c(a.at(-1).progKeys), add = Object.keys(y).filter(k => y[k] > (x[k] || 0)).map(k => k + '×' + (y[k] - (x[k] || 0))), gone = Object.keys(x).filter(k => x[k] > (y[k] || 0)).map(k => k + '×' + (x[k] - (y[k] || 0))); console.log('programs ' + m + ': new ' + JSON.stringify(add) + ' · gone ' + JSON.stringify(gone)); }   // (review: which programs a later visit holds that the first did not)
  G('WebGL shaders alive: not growing (+4)', 'glSh', () => 4);
  { const rm = per.filter(r => /end$/.test(r.tag) && r.roomMB); if (rm.length >= 2) { const byM = {}; rm.forEach((r, i) => (byM[MAPS[i]] ||= []).push(r.roomMB)); const g = Object.entries(byM).filter(([, a]) => a.length >= 2); if (g.length) gate('room process memory (the authoritative match — the desktop app\'s own process): same map within 25 % (≥ 150 MB)', g.every(([, a]) => a.at(-1) - a[0] <= Math.max(150, a[0] * .25)), JSON.stringify(g)); } }   // (review: every map the room played stayed built in it, +150–200 MB a map — arena-maps.js unbuildMapFile)
  gate('requestAnimationFrame: one callback a frame (no second loop)', per.every(r => r.rafPerFrame === null || r.rafPerFrame < 2.6), per.map(r => r.rafPerFrame).join(' '));
  gate('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  if (O.minFps) gate('every match holds ' + O.minFps + ' fps (frames drawn per second over the whole match)', matchStats.every(r => r.fps >= +O.minFps), matchStats.map(r => r.map + ' ' + r.fps + ' (p95 ' + r.p95 + ', missed ' + r.missed + ' %, ratio ' + r.ratioMed + ')').join(' · '));
}
await b.close(); server.kill();
console.log(failures ? failures + ' gate(s) FAILED' : 'all gates passed'); process.exit(failures ? 1 : 0);
