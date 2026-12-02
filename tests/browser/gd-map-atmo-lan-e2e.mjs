// 1.9.5 · Map atmosphere over LAN in real browsers (muted), on a CS2 map file with the imported assets: there is no
// "Rich (Ancient's look on every map)" any more — every computer draws the map's own CS2 fog and grade. A host with
// nothing saved and a guest whose 1.9.4 preferences say mapAtmo: 'rich' play the same match:
//  · both draw exactly the map's own fog from look.json (on Mirage: no gradient haze, its own cube-map fog) and its own
//    tone curve and colour table (never Ancient's curve or the Rich table) — the same numbers on both;
//  · saving mapAtmo 'cs2' or 'rich' on the guest changes nothing (the setting is not read); the Settings page does not
//    offer it; the guest as a spectator still draws the same fog; no page errors; every fog uniform a finite number.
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
  await p.addInitScript(([n, pr]) => { localStorage.setItem('infra-face', 'smile'); localStorage.setItem('infra-name', n); localStorage.setItem('infra-face-name', n); const o = { ...(pr ? { graphics: pr === 'Very Low' ? 'Low' : pr, gdPreset: pr } : {}), ...(n === 'Guest' ? { mapAtmo: 'rich' } : {}) }; if (Object.keys(o).length) localStorage.setItem('infra-player-preferences', JSON.stringify(o)); }, [who, process.env.PRESET || '']);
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
  const own = await host.evaluate(async map => { const r = await (await import('/user-assets.js')).userAssets(), f = r?.models?.look?.file; const lj = f ? await fetch('/user-assets/' + f).then(r => r.json()).catch(() => null) : null; const P = r?.models?.maps?.[map]?.light?.post, F = lj?.maps?.[map]?.fog || null; return { curve: P?.curve || null, g: F?.gradient ? +F.gradient.maxopacity : 0, c: F?.cubemap ? +F.cubemap.maxopacity : 0, cf: F?.cubemap ? +F.cubemap.falloff : null }; }, MAP);
  const isOwn = x => x.fin && x.lut !== 'cs2-rich-lut' && (!own.curve || Math.abs(x.A[0] - own.curve[0]) < 1e-4 && Math.abs(x.B[2] - own.curve[6]) < 1e-4) && Math.abs(x.G[3] - Math.min(1, own.g)) < 1e-6 && (own.c > 0 ? x.C[3] === Math.min(1, own.c) && Math.abs(x.C[2] - own.cf) < 1e-6 : true);
  check('host (nothing saved) draws ' + MAP + '\'s own CS2 fog and grade', isOwn(h0), JSON.stringify({ own, G: h0.G, C: h0.C, A: h0.A, B: h0.B, lut: h0.lut }));
  check('guest (1.9.4 preferences: mapAtmo "rich") draws exactly the same — the map\'s own', isOwn(g0) && JSON.stringify([g0.G, g0.GH, g0.C, g0.CH, g0.Cc, g0.A, g0.B]) === JSON.stringify([h0.G, h0.GH, h0.C, h0.CH, h0.Cc, h0.A, h0.B]), JSON.stringify({ G: g0.G, C: g0.C, A: g0.A, lut: g0.lut }));
  if (MAP !== 'ancient') check('neither draws Ancient\'s haze profile (gradient opacity 0.4 from 0.7 × its distances) unless it is the map\'s own', own.g > 0 || (h0.G[3] === 0 && g0.G[3] === 0), JSON.stringify(g0.G));
  for (const v of ['cs2', 'rich']) { await setAtmo(guest, v); await guest.waitForTimeout(300); const g1 = await fog(guest); check('saving mapAtmo "' + v + '" on the guest changes nothing', JSON.stringify(g1) === JSON.stringify(g0), JSON.stringify(g1.G)); }
  const menu = await guest.evaluate(async () => { const s = await fetch('/gd-menu.js').then(r => r.text()); return /mapAtmo|Map atmosphere/.test(s); });
  check('the Settings page has no Map atmosphere choice', menu === false);
  await act(guest, { type: 'team', team: 'spec' }); await guest.waitForTimeout(1500); const g3 = await fog(guest);
  check('as a spectator the guest still draws the map\'s own fog', JSON.stringify(g3.G) === JSON.stringify(g0.G) && JSON.stringify(g3.C) === JSON.stringify(g0.C) && g3.on === g0.on);
  check('no page errors', !errs.length, errs.slice(0, 3).join(' | '));
} catch (e) { check('ran to the end', false, e.stack || e.message); }
finally { for (const b of browsers) await b.close().catch(() => {}); server.kill(); }
console.log(`${ok}/${n} map atmosphere LAN checks`); process.exit(ok === n ? 0 : 1);
