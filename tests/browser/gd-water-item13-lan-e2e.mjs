// b15 ITEM 13 — water over LAN in the real game (UNRUN in stage 4: the owner runs every LAN browser e2e once after stage 5).
// Practice hosted on LAN with a guest (both muted, the imported CS2 assets and maps: GD_ASSETS_DIR / GD_MAPS_DIR), on a
// map with CS2 water (Anubis by default), freeze time 0. Checks:
//  W1 the CS2 map file is in use; W2 a Molotov thrown into the water fizzles on the host (phase 'out', ext, wf — never a
//     fire) and the guest sees it out with its splash (taps: nade.fire.out = Molotov.Extinguish, nade.water); W3 an
//     Incendiary at the water's edge on dry ground burns, and none of its flames (the host's cells, the guest's the same)
//     lies on the water; W4 the underwater muffle opens and closes with the eye under a surface (spatial-audio underwater,
//     the world chain's low-pass at 700 Hz); W5 your swimming (crouched in Anubis' deepest water) plays CS2's Player.Swim
//     — skipped loudly where no waist-deep spot is found; W6 no page errors; a frame of the fizzle and of the refraction
//     (High) for the record.
//   GD_MAPS_DIR=<maps> GD_ASSETS_DIR=<assets> node tests/browser/gd-water-item13-lan-e2e.mjs <repo-root> <out-dir>
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import { mkdtempSync, mkdirSync, existsSync, writeFileSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root = '.', out = path.join(os.tmpdir(), 'gd-water13-e2e')] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const MAPS = process.env.GD_MAPS_DIR || path.join(root, 'user-maps'), ASSETS = process.env.GD_ASSETS_DIR || path.join(root, 'user-assets'), MAP = process.env.MAP || 'anubis', PRESET = process.env.PRESET || 'Medium';
if (!existsSync(path.join(MAPS, MAP + '.bsp')) && !existsSync(path.join(MAPS, MAP + '.glb'))) { console.log('SKIP: no ' + MAP + ' map file in ' + MAPS); process.exit(0); }
const HU = 2.54 / 16.5, TAG = PRESET.replace(/\s/g, '');
const server = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'GDWT13', HOST_KEY: 'k', GD_MAPS_DIR: MAPS, GD_ASSETS_DIR: ASSETS, CAMPAIGN_SAVE: path.join(mkdtempSync(path.join(os.tmpdir(), 'gdw13-')), 's.json') }, stdio: ['ignore', 'pipe', 'pipe'] });
process.on('exit', () => { try { server.kill(); } catch {} });
let serr = ''; server.stderr.on('data', d => { serr += d; });
const base = await new Promise((r, j) => { const t = setTimeout(() => j(Error('no server: ' + serr.slice(-300))), 120000); server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) { clearTimeout(t); r('http://127.0.0.1:' + m[1]); } }); });
const browsers = [], launch = headless => chromium.launch({ headless, executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--mute-audio', '--use-angle=metal', '--autoplay-policy=no-user-gesture-required'] });
let ok = 0, n = 0; const errs = [], report = { map: MAP, preset: PRESET }; const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 400) : '')); };
async function open(who, w, h, dsf, headless) { const bw = await launch(headless); browsers.push(bw); const p = await (await bw.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dsf })).newPage(); p.on('pageerror', e => errs.push(who + ': ' + e.message)); p.on('dialog', d => d.accept());
  p.on('console', m => { if (m.type() === 'error' && /shader|program|webgl|SyntaxError|does not provide/i.test(m.text())) errs.push(who + ': ' + m.text().slice(0, 300)); });
  await p.addInitScript(([n, pr]) => { localStorage.setItem('infra-face', 'smile'); localStorage.setItem('infra-name', n); localStorage.setItem('infra-face-name', n); localStorage.setItem('infra-player-preferences', JSON.stringify({ graphics: pr === 'Very Low' ? 'Low' : pr, gdPreset: pr })); }, [who, PRESET]);
  if (process.env.PROBE) await p.addInitScript(() => { globalThis.__lt = []; try { new PerformanceObserver(l => { for (const e of l.getEntries()) __lt.push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ type: 'longtask', buffered: true }); } catch {} });
  await p.goto(base + '/', { waitUntil: 'domcontentloaded', timeout: 120000 }); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 120000 }); await p.waitForTimeout(800); return p; }
const perfOnly = false;
const host = await open('Host', perfOnly ? 1470 : 1280, perfOnly ? 956 : 800, perfOnly ? 2 : 1, false), guest = perfOnly ? null : await open('Guest', 960, 600, 1, true);
const pages = guest ? [host, guest] : [host];
try {
  await host.evaluate(() => document.querySelector('[data-start=arena]').click()); await host.waitForTimeout(400); await host.selectOption('#ss-ar-kind', 'practice');
  await host.selectOption('#ss-ar-map', MAP); await host.selectOption('#ss-ar-bots', '0').catch(() => {}); await host.evaluate(() => (document.getElementById('ss-ar-host') || document.getElementById('ss-ar-solo')).click());
  await host.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), null, { timeout: 300000 });
  if (guest) { const code = await host.evaluate(() => __infra.lab.lan.roomCode); check('the host\'s practice room is on LAN', !!code, code);
    await guest.evaluate(() => document.querySelector('[data-start=join]').click()); await guest.waitForSelector('#ss-code'); await guest.fill('#ss-jname', 'Guest'); await guest.fill('#ss-code', code); await guest.evaluate(() => document.getElementById('ss-join').click());
    await guest.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), null, { timeout: 300000 }); }
  await host.evaluate(() => __infra.lab.lan.act({ type: 'arena', action: { type: 'practice', settings: { freezetime: 0 } } })).catch(() => {});
  for (const p of pages) await p.evaluate(() => { document.querySelector('#ar-buy [data-act="close"]')?.click(); __infra.lab.campaignUI?.close?.(); __infra.lab.arenaUI?.buy?.(false); if (!document.getElementById('ar-team')?.hidden) __infra.lab.arenaUI?.teamMenu?.(false); __infra.lab.enter?.(); });
  await host.waitForTimeout(2500);
  for (const p of pages) await p.addStyleTag({ content: '#gd-recoil{display:none!important}' });
  const mi = await host.evaluate(async map => { const { ARENA_MAPS } = await import('/arena-maps.js'); let tris = 0; __infra.lab.arenaScene?.group?.traverse?.(o => { if (o.isMesh && o.geometry?.index) tris += o.geometry.index.count / 3; }); return { fromFile: !!ARENA_MAPS[map].fromFile, tris: Math.round(tris), preset: String(__infra.lab.graphics?.mode?.() || '') }; }, MAP);
  check('the CS2 ' + MAP + ' map file is in use (tris in the millions)', mi.fromFile && mi.tris > 5e5, JSON.stringify(mi)); report.map = mi;
  const W = await host.evaluate(async () => { const { waterOf } = await import('/gd-water.js'), { ARENA_MAPS } = await import('/arena-maps.js'), { ARENA } = await import('/facility-layout.js'), G = __infra.lab.world.operations.game, M = ARENA_MAPS[G.arena.map], Wt = waterOf(M, ARENA.cx, ARENA.cz);
    if (!Wt) return null; const B = __infra.lab.arenaScene.boxes; let best = null;
    for (let i = 0; i < Wt.n; i++) { const o = i * 6, x = (Wt.b[o] + Wt.b[o + 1]) / 2, z = (Wt.b[o + 2] + Wt.b[o + 3]) / 2, f = M.nav.floorAt(x - ARENA.cx, z - ARENA.cz); if (!Number.isFinite(f) || Wt.b[o + 1] - Wt.b[o] < 3 || Wt.b[o + 3] - Wt.b[o + 2] < 3) continue; const d = Wt.b[o + 5] - f; if (d <= 0) continue;
      if (!best || d > best.d) best = { x, z, f, top: Wt.b[o + 5], d }; }
    // the edge: a dry floor within 8 units of the chosen water, the same height
    let edge = null; if (best) for (let a = 0; a < 16 && !edge; a++) for (let r = 4; r <= 16 && !edge; r += 2) { const x = best.x + Math.cos(a / 16 * Math.PI * 2) * r, z = best.z + Math.sin(a / 16 * Math.PI * 2) * r, f = M.nav.floorAt(x - ARENA.cx, z - ARENA.cz); const oW = (await import('/gd-water.js')).onWater; if (Number.isFinite(f) && !(Wt.b && (oW(Wt, x, f, z) || oW(Wt, x, f - 2, z)))) edge = { x, z, f };   /* (outside the water's footprint, not only above its surface: a thin lip the walking floor has may be missing from the grenades' mesh, and a grenade thrown there lands in the pool) */ }
    return best ? { ...best, edge, n: Wt.n } : null; });
  check('W0 water on ' + MAP + ' (CS2 func_water) and a spot in it', !!W, JSON.stringify(W)); if (!W) throw Error('no water');
  const tapOn = p => p.evaluate(async () => { const S = await import('/gd-sounds.js'); globalThis.__wt = []; S.setGdTap?.((id, o) => __wt.push([id, +(o?.gain ?? 1)])); return !!S.setGdTap; });
  const taps = p => p.evaluate(() => { const t = globalThis.__wt || []; globalThis.__wt = []; return t.map(e => e[0]); });
  for (const p of pages) await tapOn(p);
  const throwTo = (kind, x, y, z) => host.evaluate(([kind, x, y, z]) => __infra.lab.lan.act({ type: 'arena', action: { type: 'throw', kind, x, y: y + 3, z, dx: 0, dy: -1, dz: 0.001, strength: 'short', vx: 0, vy: 0, vz: 0, rethrow: true } }), [kind, x, y, z]);
  const nadeOf = (p, kind) => p.evaluate(k => { const g = (__infra.lab.world.operations.game.combat?.nades || []).filter(n => n.kind === k && n.phase !== 'air').pop(); return g ? { id: g.id, phase: g.phase, ext: g.ext, wf: g.wf, x: g.x, y: g.y, z: g.z } : null; }, kind);
  // W2: a molotov into the water
  const r2 = await throwTo('molotov', W.x, W.top, W.z); let lit = false, seen = null;
  for (let i = 0; i < 40; i++) { await host.waitForTimeout(100); const g = await nadeOf(host, 'molotov'); if (g?.phase === 'fire') lit = true; if (g && !seen) seen = g; }
  const gseen = guest ? await nadeOf(guest, 'molotov') : null, th = await taps(host), tg = guest ? await taps(guest) : [];
  await host.screenshot({ path: path.join(out, 'water13-' + MAP + '-fizzle.png') });
  check('W2 a Molotov into the water fizzles on the host (never a fire; out, ext, wf) and the guest has the same', !r2?.error && !lit && seen?.phase === 'out' && seen.wf === 1 && (!guest || gseen === null || gseen.phase === 'out'), JSON.stringify({ r2, seen, gseen }));
  check('W2b its sounds: Molotov.Extinguish and a splash for the host and the guest', th.includes('nade.fire.out') && th.includes('nade.water') && (!guest || (tg.includes('nade.fire.out') && tg.includes('nade.water'))), JSON.stringify({ th, tg }));
  // W3: an incendiary on dry ground at the edge, flames never on the water
  if (!W.edge) console.log('INFO W3 skipped: no dry floor beside the water found'); else {
    await host.waitForTimeout(1200); const r3 = await throwTo('incendiary', W.edge.x, W.edge.f, W.edge.z); const trail = []; for (let i = 0; i < 25; i++) { await host.waitForTimeout(100); const g = await host.evaluate(() => { const g = (__infra.lab.world.operations.game.combat?.nades || []).filter(n => n.kind === 'incendiary').pop(); return g ? [g.phase, +g.x.toFixed(1), +g.y.toFixed(2), +g.z.toFixed(1), g.wf || 0] : null; }); if (JSON.stringify(g) !== JSON.stringify(trail.at(-1))) trail.push(g); }
    const cells = async p => p.evaluate(async () => { const N = await import('/arena-nades.js'), { onWater } = await import('/gd-water.js'), B = __infra.lab.arenaScene.boxes, g = (__infra.lab.world.operations.game.combat?.nades || []).filter(n => n.kind === 'incendiary' && n.phase === 'fire').pop(); if (!g) return null;
      const F = N.infernoFlames(B, g.x, g.z, g.y, g); return { n: F.length, wet: F.filter(c => onWater(B.water, c[0], c[2], c[1])).length, key: F.map(c => c.slice(0, 3).join(',')).join('|') }; });
    const ch = await cells(host), cg = guest ? await cells(guest) : null;
    check('W3 an Incendiary at the water\'s edge burns on dry ground, no flame on the water, the guest\'s flames the host\'s', !r3?.error && ch && ch.n > 0 && ch.wet === 0 && (!guest || (cg && cg.key === ch.key)), JSON.stringify({ r3, trail, edge: W.edge, top: W.top, host: ch && { n: ch.n, wet: ch.wet }, guest: cg && { n: cg.n, wet: cg.wet }, same: cg?.key === ch?.key })); }
  // W4: the underwater muffle (the eye put under the surface for one call, then back)
  const uw = await host.evaluate(async ([x, t, z]) => { const fx = await import('/gd-water-fx.js'), sa = await import('/spatial-audio.js'); const a = fx.eyeWater(x, t - .5, z), on = sa.underwaterOn(); await new Promise(r => setTimeout(r, 200)); const b = fx.eyeWater(x, t + 30, z); return { a, on, off: sa.underwaterOn(), b }; }, [W.x, W.top, W.z]);
  check('W4 the underwater muffle: on with the eye under the surface, off above it', uw.on === true && uw.off === false, JSON.stringify(uw));
  // W5: swimming — crouched where it is waist deep for a crouched body (deeper than 27 HU)
  if (!(W.d > 27 * HU)) console.log('INFO W5 skipped: no water deeper than a crouched body\'s middle on ' + MAP + ' (' + (W.d / HU).toFixed(1) + ' HU)'); else {
    await host.evaluate(async ([x, f, z]) => { const { mapFrame } = await import('/gd-lineups.js'), { ARENA_MAPS } = await import('/arena-maps.js'), { ARENA } = await import('/facility-layout.js'), h = mapFrame(ARENA_MAPS[__infra.lab.world.operations.game.arena.map], ARENA.cx, ARENA.cz).toHammer(x, f, z); __infra.lab.practice.console.run(`setpos ${h[0].toFixed(2)} ${h[1].toFixed(2)} ${(h[2] + 64.06).toFixed(2)};setang 0 45 0`); }, [W.x, W.f, W.z]); await host.waitForTimeout(600); await taps(host);   // (review: lab.look only turns the view (pitch, yaw); the practice console's setpos puts you in the water — the eye 64.06 HU over the bed)
    await host.evaluate(async () => { const kd = (key, code) => window.dispatchEvent(new KeyboardEvent('keydown', { key, code, bubbles: true })), ku = (key, code) => window.dispatchEvent(new KeyboardEvent('keyup', { key, code, bubbles: true }));
      kd('Control', 'ControlLeft'); kd('w', 'KeyW'); await new Promise(r => setTimeout(r, 2200)); ku('w', 'KeyW'); ku('Control', 'ControlLeft'); });
    const ts = await taps(host); check('W5 swimming crouched in the deepest water: CS2\'s Player.Swim (water.swim)', ts.includes('water.swim'), JSON.stringify(ts)); }
  await host.evaluate(async ([x, f, z]) => { (await import('/gd-preset.js')).setGdPresetNow('High', true); const { mapFrame } = await import('/gd-lineups.js'), { ARENA_MAPS } = await import('/arena-maps.js'), { ARENA } = await import('/facility-layout.js'), h = mapFrame(ARENA_MAPS[__infra.lab.world.operations.game.arena.map], ARENA.cx, ARENA.cz).toHammer(x, f, z); __infra.lab.practice.console.run(`setpos ${h[0].toFixed(2)} ${h[1].toFixed(2)} ${(h[2] + 64.06).toFixed(2)};setang 30 45 0`); }, [W.x, W.f, W.z]); await host.waitForTimeout(1500);
  const rf = await host.evaluate(async () => { const R = await import('/cs2-render.js'); return { refr: R.waterRefractionOn(), glErr: __infra.renderer.getContext().getError() }; });
  check('W6a High in the water: refraction on, no GL error', rf.refr === true && rf.glErr === 0, JSON.stringify(rf));
  await host.screenshot({ path: path.join(out, 'water13-' + MAP + '-refraction-high.png') });
  check('W6 no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
} catch (e) { check('the run finished', false, (e.stack || e.message) + ' · page errors: ' + errs.slice(0, 3).join(' | ')); }
finally { writeFileSync(path.join(out, 'water13-' + MAP + '.json'), JSON.stringify(report, null, 1)); for (const b of browsers) await b.close().catch(() => {}); server.kill(); }
console.log(`${ok}/${n} water (ITEM 13) LAN checks passed (${MAP}, ${PRESET})`); process.exit(ok === n ? 0 : 1);
