// b12 maps/atmo review · Map atmosphere over LAN in real browsers (muted), on a CS2 map file with the imported assets.
// A host and a guest on the same match: each computer draws its own Map atmosphere (a per-computer look, nothing synced):
//  · the guest, on the default (Rich), draws Ancient's haze profile on this map (gradient opacity 0.4, cube-map 200 → 6000);
//  · the guest switches to CS2 in its settings: its fog is the map's own again at once, the host's stays Rich;
//  · the guest as a spectator still draws the same fog; no page errors; every fog uniform a finite number;
//  · (b12 maps/atmo2) Rich is also Ancient's grade: its tone curve and the Rich colour table on both computers; the guest's
//    CS2 puts its own curve and table back at once while the host keeps Rich.
// The round's freeze time is 0.
//   GD_MAPS_DIR=<maps> GD_ASSETS_DIR=<assets> [MAP=mirage] [PRESET=Low] node tests/browser/gd-map-atmo-lan-e2e.mjs <repo-root>
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import { mkdtempSync, existsSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root = '.'] = process.argv.slice(2);
const MAPS = process.env.GD_MAPS_DIR || path.join(root, 'user-maps'), ASSETS = process.env.GD_ASSETS_DIR || path.join(root, 'user-assets'), MAP = process.env.MAP || 'mirage';
if (!existsSync(path.join(MAPS, MAP + '.bsp')) && !existsSync(path.join(MAPS, MAP + '.glb'))) { console.log('SKIP: no ' + MAP + ' map file in ' + MAPS); process.exit(0); }
const server = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'GDATMO', HOST_KEY: 'k', GD_MAPS_DIR: MAPS, GD_ASSETS_DIR: ASSETS, CAMPAIGN_SAVE: path.join(mkdtempSync(path.join(os.tmpdir(), 'gdatmo-')), 's.json') }, stdio: ['ignore', 'pipe', 'pipe'] });
process.on('exit', () => { try { server.kill(); } catch {} });
let serr = ''; server.stderr.on('data', d => { serr += d; });
const base = await new Promise((r, j) => { const t = setTimeout(() => j(Error('no server: ' + serr.slice(-300))), 120000); server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) { clearTimeout(t); r('http://127.0.0.1:' + m[1]); } }); });
const browsers = [], launch = () => chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--mute-audio', '--use-angle=metal'] });
let ok = 0, n = 0; const errs = []; const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 400) : '')); };
async function open(who) { const bw = await launch(); browsers.push(bw); const p = await (await bw.newContext({ viewport: { width: 960, height: 600 } })).newPage(); p.on('pageerror', e => errs.push(who + ': ' + e.message)); p.on('dialog', d => d.accept());
  await p.addInitScript(([n, pr]) => { localStorage.setItem('infra-face', 'smile'); localStorage.setItem('infra-name', n); localStorage.setItem('infra-face-name', n); if (pr) localStorage.setItem('infra-player-preferences', JSON.stringify({ graphics: pr === 'Very Low' ? 'Low' : pr, gdPreset: pr })); }, [who, process.env.PRESET || '']);
  await p.goto(base + '/', { waitUntil: 'domcontentloaded', timeout: 120000 }); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 120000 }); await p.waitForTimeout(800); return p; }
const act = (p, a) => p.evaluate(a => __infra.lab.lan.send({ type: 'arena', action: a }), a);
const fog = p => p.evaluate(async () => { const C = await import('/cs2-render.js'), B = C.BAKED, a = k => B[k].value.toArray(); const s = { on: B.uFogOn.value, G: a('uFogG'), GH: a('uFogGH'), Gc: a('uFogGc'), C: a('uFogC'), CH: a('uFogCH'), Cc: a('uFogCc'), A: a('uCurveA'), B: a('uCurveB') }; s.lut = B.uLut.value?.name || (B.uLut.value ? 'own' : 'none');
  let fin = true; for (const [k, v] of Object.entries(s)) if (k !== 'lut') for (const x of [].concat(v)) if (!Number.isFinite(x)) fin = false; return { ...s, fin }; });
const setAtmo = (p, v) => p.evaluate(async v => { const P = await import('/player-preferences.js'); P.savePreferences({ ...P.loadPreferences(), mapAtmo: v }); }, v);
try {
  const host = await open('Host'), guest = await open('Guest');
  await host.evaluate(() => document.querySelector('[data-start=arena]').click()); await host.waitForTimeout(400); await host.selectOption('#ss-ar-kind', 'defuse');
  await host.selectOption('#ss-ar-map', MAP); await host.selectOption('#ss-ar-bots', '0'); await host.fill('#ss-ar-freeze', '0').catch(() => {}); await host.evaluate(() => document.getElementById('ss-ar-host').click());
  await host.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.world.operations.game.combat?.d?.teams?.host, null, { timeout: 300000 });
  const code = await host.evaluate(() => __infra.lab.lan.roomCode);
  await guest.evaluate(() => document.querySelector('[data-start=join]').click()); await guest.waitForSelector('#ss-code'); await guest.fill('#ss-jname', 'Guest'); await guest.fill('#ss-code', code); await guest.evaluate(() => document.getElementById('ss-join').click());
  await guest.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.world.operations.game.combat?.d?.teams?.guest && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), null, { timeout: 300000 });
  const mi = await guest.evaluate(async map => { const { ARENA_MAPS } = await import('/arena-maps.js'); let tris = 0; __infra.lab.arenaScene?.group?.traverse?.(o => { if (o.isMesh && o.geometry?.index) tris += o.geometry.index.count / 3; }); return { fromFile: !!ARENA_MAPS[map].fromFile, tris: Math.round(tris) }; }, MAP);
  check('the guest plays the CS2 ' + MAP + ' map file', mi.fromFile && mi.tris > 500000, JSON.stringify(mi));
  await act(host, { type: 'team', team: 't' }); await act(guest, { type: 'team', team: 'ct' }); await host.waitForTimeout(800);
  await act(host, { type: 'settings', freeze: 0 }); await act(host, { type: 'start-match' }); await host.waitForTimeout(2500);
  const h0 = await fog(host), g0 = await fog(guest);
  check('host (default Rich) draws Ancient\'s haze profile on ' + MAP, h0.on === 1 && Math.abs(h0.G[3] - .4) < 1e-6 && h0.C[3] === 1 && h0.fin, JSON.stringify(h0.G));   // (atmo2: at RICH.near of Ancient's distances)
  check('guest (default Rich) draws the same profile, from the same map data', g0.on === 1 && JSON.stringify(g0.G) === JSON.stringify(h0.G) && JSON.stringify(g0.Cc) === JSON.stringify(h0.Cc) && g0.fin, JSON.stringify(g0.G));
  const rg = x => Math.abs(x.A[0] - .1499) < 1e-4 && x.B[2] === 4 && x.lut === 'cs2-rich-lut';
  if (MAP !== 'ancient') check('host and guest (Rich) draw through Ancient\'s tone curve and the Rich colour table', rg(h0) && rg(g0), JSON.stringify({ A: g0.A, B: g0.B, lut: g0.lut }));
  await setAtmo(guest, 'cs2'); await guest.waitForTimeout(300); const g1 = await fog(guest), h1 = await fog(host);
  if (MAP !== 'ancient') check('guest on CS2: its map\'s own curve and table at once; the host keeps Rich\'s', !rg(g1) && g1.lut === 'own' && rg(h1), JSON.stringify({ A: g1.A, B: g1.B, lut: g1.lut }));
  check('guest switches to CS2: its own fog only, at once (no reload)', g1.G[3] !== g0.G[3] && g1.fin, JSON.stringify(g1.G) + ' ' + JSON.stringify(g1.C));
  check('the host is untouched (a per-computer look: nothing synced)', JSON.stringify(h1.G) === JSON.stringify(h0.G));
  await setAtmo(guest, 'rich'); await guest.waitForTimeout(300); const g2 = await fog(guest);
  check('guest back to Rich: the same haze and grade again', JSON.stringify(g2.G) === JSON.stringify(g0.G) && JSON.stringify(g2.Cc) === JSON.stringify(g0.Cc) && JSON.stringify(g2.A) === JSON.stringify(g0.A) && g2.lut === g0.lut);
  await act(guest, { type: 'team', team: 'spec' }); await guest.waitForTimeout(1500); const g3 = await fog(guest);
  check('as a spectator the guest still draws the map\'s Rich fog', JSON.stringify(g3.G) === JSON.stringify(g0.G) && g3.on === 1);
  check('no page errors', !errs.length, errs.slice(0, 3).join(' | '));
} catch (e) { check('ran to the end', false, e.stack || e.message); }
finally { for (const b of browsers) await b.close().catch(() => {}); server.kill(); }
console.log(`${ok}/${n} map atmosphere LAN checks`); process.exit(ok === n ? 0 : 1);
