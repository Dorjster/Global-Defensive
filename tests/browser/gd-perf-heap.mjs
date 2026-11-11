// Where Global Defensive's JS heap goes on a CS2 map (b6 PERF): solo Defuse with 9 bots, a given preset, then — after a forced
// GC — the heap, the scene's geometry arrays (CPU copies three.js keeps after upload), and V8's own heap spaces. Read-only.
//   GD_MAPS_DIR=... GD_ASSETS_DIR=... node tests/browser/gd-perf-heap.mjs <repo> [map=dust2] [preset=Low]
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import { mkdtempSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root, ...rest] = process.argv.slice(2);
const O = Object.fromEntries(rest.map(a => { const i = a.indexOf('='); return i > 0 ? [a.slice(0, i), a.slice(i + 1)] : [a, '1']; }));
const MAP = O.map || 'dust2', PRESET = O.preset || 'Low';
const server = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'PERF04', HOST_KEY: 'k', CAMPAIGN_SAVE: path.join(mkdtempSync(path.join(os.tmpdir(), 'pf-')), 's.json') }, stdio: ['ignore', 'pipe', 'pipe'] });
process.on('exit', () => { try { server.kill(); } catch {} });
const base = await new Promise(r => server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) r('http://127.0.0.1:' + m[1]); }));
const b = await chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: false, args: ['--mute-audio', '--use-angle=metal', '--ignore-gpu-blocklist', '--enable-precise-memory-info', '--js-flags=--expose-gc'] });
const p = await b.newPage({ viewport: { width: 1470, height: 956 }, deviceScaleFactor: 2 });
await p.addInitScript(pr => { localStorage.setItem('infra-name', 'Perf'); localStorage.setItem('infra-player-preferences', JSON.stringify({ graphics: pr === 'Very Low' ? 'Low' : pr, gdPreset: pr })); }, PRESET);
await p.goto(base + '/'); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 60000 }); await p.waitForTimeout(1200);
await p.evaluate(() => document.querySelector('[data-start=arena]').click()); await p.waitForTimeout(500);
await p.selectOption('#ss-ar-kind', 'defuse'); await p.waitForTimeout(300); await p.selectOption('#ss-ar-map', MAP); await p.selectOption('#ss-ar-bots', '9');
await p.evaluate(() => document.getElementById('ss-ar-solo').click());
await p.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), null, { timeout: 300000 });
await p.waitForTimeout(8000);
const cdp = await p.context().newCDPSession(p); await cdp.send('HeapProfiler.enable'); await cdp.send('HeapProfiler.collectGarbage');
const use = await cdp.send('Runtime.getHeapUsage');
const r = await p.evaluate(() => { const I = __infra, seen = new Set(), by = {}; let geo = 0;
  const add = (k, n) => { by[k] = (by[k] || 0) + n; };
  I.scene.traverse(o => { const g = o.geometry; if (!g || seen.has(g)) return; seen.add(g); let n = 0; for (const a of Object.values(g.attributes || {})) { const arr = a.array || a.data?.array; if (arr && !seen.has(arr.buffer)) { seen.add(arr.buffer); n += arr.buffer.byteLength; } } if (g.index?.array && !seen.has(g.index.array.buffer)) { seen.add(g.index.array.buffer); n += g.index.array.buffer.byteLength; } geo += n; let q = o; while (q.parent && q.parent !== I.scene) q = q.parent; add((q.name || q.type).slice(0, 20), n); });
  // textures whose pixels live in a JS typed array (DataTexture, compressed mips) — kept on the CPU after upload
  const tseen = new Set(); let tex = 0; const texBy = []; const addT = t => { if (!t?.isTexture || tseen.has(t)) return; tseen.add(t); let n = 0; const im = t.image; const arrs = []; if (im?.data?.buffer) arrs.push(im.data); for (const m of t.mipmaps || []) if (m?.data?.buffer) arrs.push(m.data); if (Array.isArray(im)) for (const f of im) if (f?.data?.buffer) arrs.push(f.data); for (const a of arrs) if (!seen.has(a.buffer)) { seen.add(a.buffer); n += a.buffer.byteLength; } if (n) { tex += n; texBy.push([(t.name || t.constructor.name) + ' ' + (im?.width || '') + 'x' + (im?.height || '') + ' ' + (t.isCompressedTexture ? 'compressed' : t.isDataTexture ? 'data' : ''), +(n / 1048576).toFixed(1)]); } };
  I.scene.traverse(o => { for (const m of [].concat(o.material || [])) { if (!m) continue; for (const k in m) addT(m[k]); if (m.uniforms) for (const k in m.uniforms) { const v = m.uniforms[k]?.value; if (Array.isArray(v)) v.forEach(addT); else addT(v); } } });
  texBy.sort((a, b) => b[1] - a[1]);
  return { textureArraysMB: +(tex / 1048576).toFixed(0), biggestTextures: texBy.slice(0, 12), heapMB: +(performance.memory.usedJSHeapSize / 1048576).toFixed(0), totalMB: +(performance.memory.totalJSHeapSize / 1048576).toFixed(0), geometryMB: +(geo / 1048576).toFixed(0), byTop: Object.fromEntries(Object.entries(by).map(([k, v]) => [k, +(v / 1048576).toFixed(1)]).sort((a, b) => b[1] - a[1]).slice(0, 8)), textures: I.renderer.info.memory.textures, geometries: I.renderer.info.memory.geometries }; });
const snd = await p.evaluate(async () => { const src = [...document.scripts].map(s => s.src).find(u => /app\.js/.test(u)) || location.href; const SB = await import(new URL('sound-bank.js', src).href); const names = new Set([...SB.SHIPPED, ...Object.keys(await SB.roomSoundNames())]); const seen = new Set(); let bytes = 0, n = 0, secs = 0; for (const k of names) { const b = SB.bufferOf(k); if (!b || seen.has(b)) continue; seen.add(b); n++; secs += b.duration; bytes += b.length * b.numberOfChannels * 4; } return { decoded: SB.decodedCount(), unique: n, seconds: Math.round(secs), MB: +(bytes / 1048576).toFixed(0) }; }).catch(e => String(e));
console.log('sounds (sound-bank: decoded PCM, float32)', JSON.stringify(snd));
console.log(JSON.stringify({ map: MAP, preset: PRESET, v8: { usedMB: +(use.usedSize / 1048576).toFixed(0), totalMB: +(use.totalSize / 1048576).toFixed(0), embedderMB: use.embedderHeapUsedSize ? +(use.embedderHeapUsedSize / 1048576).toFixed(0) : null, backingMB: use.backingStorageSize ? +(use.backingStorageSize / 1048576).toFixed(0) : null }, ...r }));
await b.close(); server.kill(); process.exit(0);
