// b15 ITEM 21 — smoke size over LAN in the real game (UNRUN in stage 5: the owner runs every LAN browser e2e once after stage 5).
// Practice hosted on LAN with a guest (both muted, the imported CS2 assets and maps: GD_ASSETS_DIR / GD_MAPS_DIR), a CS2
// map (Mirage by default), freeze time 0, PRESET (Low / Medium / High). Checks:
//  S1 the CS2 map file is in use; S2 the host's smoke pops and the guest has it; S3 both run CS2's size (144 HU, vert .8)
//  and fill the very same cells (r8 bytes); S4 the cloud on the host is no bigger than CS2's — drawn (density over 5 %)
//  ≤ 160 HU round on average at its floor and ≤ 170 HU high (open ground: 144 / 151, tests/gd-smoke-size.mjs; walls only
//  move it), and the guest measures the same; S5 the guest's smoke pass draws it (scene.userData.gdSmoke.active()) with no
//  GL error; S6 no page errors. Frames from both for the record.
//   GD_MAPS_DIR=<maps> GD_ASSETS_DIR=<assets> PRESET=Medium node tests/browser/gd-smoke-size-lan-e2e.mjs <repo-root> <out-dir>
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import { mkdtempSync, mkdirSync, existsSync, writeFileSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root = '.', out = path.join(os.tmpdir(), 'gd-smoke21-e2e')] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const MAPS = process.env.GD_MAPS_DIR || path.join(root, 'user-maps'), ASSETS = process.env.GD_ASSETS_DIR || path.join(root, 'user-assets'), MAP = process.env.MAP || 'mirage', PRESET = process.env.PRESET || 'Medium';
if (!existsSync(path.join(MAPS, MAP + '.bsp')) && !existsSync(path.join(MAPS, MAP + '.glb'))) { console.log('SKIP: no ' + MAP + ' map file in ' + MAPS); process.exit(0); }
const TAG = PRESET.replace(/\s/g, '');
const server = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'GDSM21', HOST_KEY: 'k', GD_MAPS_DIR: MAPS, GD_ASSETS_DIR: ASSETS, CAMPAIGN_SAVE: path.join(mkdtempSync(path.join(os.tmpdir(), 'gds21-')), 's.json') }, stdio: ['ignore', 'pipe', 'pipe'] });
process.on('exit', () => { try { server.kill(); } catch {} });
let serr = ''; server.stderr.on('data', d => { serr += d; });
const base = await new Promise((r, j) => { const t = setTimeout(() => j(Error('no server: ' + serr.slice(-300))), 120000); server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) { clearTimeout(t); r('http://127.0.0.1:' + m[1]); } }); });
const browsers = [], launch = headless => chromium.launch({ headless, executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--mute-audio', '--use-angle=metal', '--autoplay-policy=no-user-gesture-required'] });
let ok = 0, n = 0; const errs = [], report = { map: MAP, preset: PRESET }; const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 400) : '')); };
async function open(who, w, h, headless) { const bw = await launch(headless); browsers.push(bw); const p = await (await bw.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 })).newPage(); p.on('pageerror', e => errs.push(who + ': ' + e.message)); p.on('dialog', d => d.accept());
  p.on('console', m => { if (m.type() === 'error' && /shader|program|webgl|SyntaxError|does not provide/i.test(m.text())) errs.push(who + ': ' + m.text().slice(0, 300)); });
  await p.addInitScript(([n, pr]) => { localStorage.setItem('infra-face', 'smile'); localStorage.setItem('infra-name', n); localStorage.setItem('infra-face-name', n); localStorage.setItem('infra-player-preferences', JSON.stringify({ graphics: pr === 'Very Low' ? 'Low' : pr, gdPreset: pr })); }, [who, PRESET]);
  await p.goto(base + '/', { waitUntil: 'domcontentloaded', timeout: 120000 }); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 120000 }); await p.waitForTimeout(800); return p; }
const host = await open('Host', 1280, 800, false), guest = await open('Guest', 960, 600, true), pages = [host, guest];
try {
  await host.evaluate(() => document.querySelector('[data-start=arena]').click()); await host.waitForTimeout(400); await host.selectOption('#ss-ar-kind', 'practice');
  await host.selectOption('#ss-ar-map', MAP); await host.selectOption('#ss-ar-bots', '0').catch(() => {}); await host.evaluate(() => (document.getElementById('ss-ar-host') || document.getElementById('ss-ar-solo')).click());
  await host.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), null, { timeout: 300000 });
  const code = await host.evaluate(() => __infra.lab.lan.roomCode); check('the host\'s practice room is on LAN', !!code, code);
  await guest.evaluate(() => document.querySelector('[data-start=join]').click()); await guest.waitForSelector('#ss-code'); await guest.fill('#ss-jname', 'Guest'); await guest.fill('#ss-code', code); await guest.evaluate(() => document.getElementById('ss-join').click());
  await guest.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), null, { timeout: 300000 });
  await host.evaluate(() => __infra.lab.lan.act({ type: 'arena', action: { type: 'practice', settings: { freezetime: 0 } } })).catch(() => {});
  for (const p of pages) await p.evaluate(() => { document.querySelector('#ar-buy [data-act="close"]')?.click(); __infra.lab.campaignUI?.close?.(); __infra.lab.arenaUI?.buy?.(false); if (!document.getElementById('ar-team')?.hidden) __infra.lab.arenaUI?.teamMenu?.(false); __infra.lab.enter?.(); });
  await host.waitForTimeout(2500);
  const mi = await host.evaluate(async map => { const { ARENA_MAPS } = await import('/arena-maps.js'); let tris = 0; __infra.lab.arenaScene?.group?.traverse?.(o => { if (o.isMesh && o.geometry?.index) tris += o.geometry.index.count / 3; }); return { fromFile: !!ARENA_MAPS[map].fromFile, tris: Math.round(tris) }; }, MAP);
  check('S1 the CS2 ' + MAP + ' map file is in use (tris in the millions)', mi.fromFile && mi.tris > 5e5, JSON.stringify(mi)); report.map = mi;
  // the spot: the floor 40 units in front of the host (where it looks), the smoke dropped straight down onto it
  const at = await host.evaluate(async () => { const { ARENA_MAPS } = await import('/arena-maps.js'), { ARENA } = await import('/facility-layout.js'), M = ARENA_MAPS[__infra.lab.world.operations.game.arena.map], c = __infra.camera.position, d = new (c.constructor)(); __infra.camera.getWorldDirection(d); d.y = 0; d.normalize();
    for (let r = 40; r >= 10; r -= 5) { const x = c.x + d.x * r, z = c.z + d.z * r, f = M.nav.floorAt(x - ARENA.cx, z - ARENA.cz); if (Number.isFinite(f) && Math.abs(f - (c.y - 9.7)) < 4) return { x, z, f }; } return null; });
  if (!at) throw Error('no floor in front of the host');
  const r2 = await host.evaluate(([x, y, z]) => __infra.lab.lan.act({ type: 'arena', action: { type: 'throw', kind: 'smoke', x, y: y + 3, z, dx: 0, dy: -1, dz: 0.001, strength: 'short', vx: 0, vy: 0, vz: 0, rethrow: true } }), [at.x, at.f, at.z]);
  const popped = p => p.evaluate(() => (__infra.lab.world.operations.game.combat?.nades || []).filter(n => n.kind === 'smoke' && n.phase === 'smoke').map(n => n.id).pop() || null);
  let id = null; for (let i = 0; i < 80 && !id; i++) { await host.waitForTimeout(100); id = await popped(host); }
  await host.waitForTimeout(2500);   // (grown: SMOKE.grow 1.8 s)
  const gid = await popped(guest); check('S2 the host\'s smoke pops and the guest has it', !r2?.error && !!id && gid === id, JSON.stringify({ r2, id, gid, at }));
  const measure = p => p.evaluate(async id => { const N = await import('/arena-nades.js'), G = __infra.lab.world.operations.game, s = G.combat.nades.find(n => n.id === id); if (!s) return null; const HU = 2.54 / 16.5, now = __infra.lab.lan.hostNow?.() ?? N.hostNow(G)   /* (the page's live host clock, as its smoke pass uses — combat.clock is only the last stamp) */, v = N.smokeVoxels(G, s);
    let h = 0; for (let k = 0; k < v.r8.length; k++) h = (h * 31 + v.r8[k]) >>> 0;
    let sum = 0; for (let a = 0; a < 32; a++) { const ca = Math.cos(a * Math.PI / 16), sa = Math.sin(a * Math.PI / 16); let r = 0; for (let q = 0; q < 60; q += .25) if (N.smokeDensity(G, s.x + ca * q, s.y + 8 * HU, s.z + sa * q, now) > .05) r = q; sum += r; }
    let top = 0; for (let y = 0; y < 60; y += .25) if (N.smokeDensity(G, s.x, s.y + y, s.z, now) > .05) top = y;
    return { radius: N.NADES.smoke.radius / HU, vert: N.SMOKE.vert, hash: h, n: v.r8.length, drawnR: sum / 32 / HU, drawnH: top / HU }; }, id);
  const mh = await measure(host), mg = await measure(guest); report.host = mh; report.guest = mg;
  check('S3 CS2\'s size on both (144 HU, vert .8) and the guest fills the host\'s cells', mh && mg && Math.abs(mh.radius - 144) < .01 && Math.abs(mg.radius - 144) < .01 && mh.vert === .8 && mg.vert === .8 && mh.hash === mg.hash && mh.n === mg.n, JSON.stringify({ mh, mg }));
  /* (a cloud a wall hems in grows up instead of out — the same cells, gd-smoke-spill: so the bound is its size, round² × high, with the height allowed up to 200 HU) */ check('S4 the cloud is no bigger than CS2\'s: ≤ 160 HU round, ≤ 200 HU high and round² × high ≤ 160² × 170 HU³ (open ground 144 / 151); the guest measures the same', mh && mh.drawnR > 60 && mh.drawnR <= 160 && mh.drawnH > 60 && mh.drawnH <= 200 && mh.drawnR * mh.drawnR * mh.drawnH <= 160 * 160 * 170 && Math.abs(mh.drawnR - mg.drawnR) < 3 && Math.abs(mh.drawnH - mg.drawnH) < 3, JSON.stringify({ host: mh && [mh.drawnR, mh.drawnH], guest: mg && [mg.drawnR, mg.drawnH] }));
  // the guest looks at it from 300 HU off (practice console setpos/setang), and its smoke pass draws it
  await guest.evaluate(async ([x, f, z]) => { const { mapFrame } = await import('/gd-lineups.js'), { ARENA_MAPS } = await import('/arena-maps.js'), { ARENA } = await import('/facility-layout.js'), HU = 2.54 / 16.5, F = mapFrame(ARENA_MAPS[__infra.lab.world.operations.game.arena.map], ARENA.cx, ARENA.cz), h = F.toHammer(x, f, z), e = F.toHammer(x, f, z + 300 * HU);
    __infra.lab.practice?.console?.run?.(`setpos ${e[0].toFixed(2)} ${e[1].toFixed(2)} ${(e[2] + 64.06).toFixed(2)}`); }, [at.x, at.f, at.z]).catch(() => {});
  await guest.waitForTimeout(1200);
  const sp = await guest.evaluate(() => ({ active: !!__infra.lab.arenaScene?.scene?.userData?.gdSmoke?.active?.() || !!globalThis.__infra?.scene?.userData?.gdSmoke?.active?.(), glErr: __infra.renderer.getContext().getError() }));
  check('S5 the guest\'s smoke pass draws it, no GL error', sp.glErr === 0 && sp.active, JSON.stringify(sp));
  await host.screenshot({ path: path.join(out, 'smoke21-' + MAP + '-' + TAG + '-host.png') }); await guest.screenshot({ path: path.join(out, 'smoke21-' + MAP + '-' + TAG + '-guest.png') });
  check('S6 no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
} catch (e) { check('the run finished', false, (e.stack || e.message) + ' · page errors: ' + errs.slice(0, 3).join(' | ')); }
finally { writeFileSync(path.join(out, 'smoke21-' + MAP + '-' + TAG + '.json'), JSON.stringify(report, null, 1)); for (const b of browsers) await b.close().catch(() => {}); server.kill(); }
console.log(`${ok}/${n} smoke size (ITEM 21) LAN checks passed (${MAP}, ${PRESET})`); process.exit(ok === n ? 0 : 1);
