// Global Defensive (b13 nadesound) over LAN in real browsers (muted), on the CS2 Dust II map file with the imported
// assets: a grenade throw sounds like a grenade, not a gun. The host (T) buys an HE, a flashbang and a smoke, draws each,
// pulls the pin (held) and lets go — through the real input (weapons.js) — while the guest (CT) stands LISTEN_HU behind.
// Every page's gd-sounds.js tap (setGdTap) records each event with its final level; nothing is heard (--mute-audio).
// Checks: the thrower hears CS2's throw clip as its own events — Grenade.PreThrow.Gear, then <Nade>.Throw (HEGrenade.Throw
// with its child Grenade.Throw.Gear) — and NO gun sound in the 0.4 s after the release (1.8.0: the pistol's draw came
// 0.15 s after it, from arena-ui's re-equip: "the throw sounds like a gun"); the next weapon comes up after the follow-
// through; the guest hears the throw placed at the thrower (display_broadcast) but never the pin; the bounces are each
// grenade's own CS2 event (the smoke's with its can layer). The round's freeze time is 0.
//   GD_MAPS_DIR=<maps> GD_ASSETS_DIR=<assets> node tests/browser/gd-nade-throw-sounds-lan-e2e.mjs <repo-root> <out-dir>
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import { mkdtempSync, mkdirSync, existsSync, writeFileSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root = '.', out = path.join(os.tmpdir(), 'gd-nade-throw-sounds-e2e')] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const MAPS = process.env.GD_MAPS_DIR || path.join(root, 'user-maps'), ASSETS = process.env.GD_ASSETS_DIR || path.join(root, 'user-assets');
if (!existsSync(path.join(MAPS, 'dust2.bsp')) && !existsSync(path.join(MAPS, 'dust2.glb'))) { console.log('SKIP: no Dust II map file in ' + MAPS); process.exit(0); }
const HU = 2.54 / 16.5, LISTEN_HU = +(process.env.LISTEN_HU || 300);
const server = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'GDNTS1', HOST_KEY: 'k', GD_MAPS_DIR: MAPS, GD_ASSETS_DIR: ASSETS, CAMPAIGN_SAVE: path.join(mkdtempSync(path.join(os.tmpdir(), 'gdnts-')), 's.json') }, stdio: ['ignore', 'pipe', 'pipe'] });
process.on('exit', () => { try { server.kill(); } catch {} });
let serr = ''; server.stderr.on('data', d => { serr += d; });
const base = await new Promise((r, j) => { const t = setTimeout(() => j(Error('no server: ' + serr.slice(-300))), 120000); server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) { clearTimeout(t); r('http://127.0.0.1:' + m[1]); } }); });
const browsers = [], launch = () => chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--mute-audio', '--use-angle=metal', '--autoplay-policy=no-user-gesture-required'] });
let ok = 0, n = 0; const errs = []; const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 500) : '')); };
async function open(who) { const bw = await launch(); browsers.push(bw); const p = await (await bw.newContext({ viewport: { width: 1000, height: 640 } })).newPage(); p.on('pageerror', e => errs.push(who + ': ' + e.message)); p.on('dialog', d => d.accept());
  await p.addInitScript(n => { localStorage.setItem('infra-face', 'smile'); localStorage.setItem('infra-name', n); localStorage.setItem('infra-face-name', n); }, who);
  await p.goto(base + '/', { waitUntil: 'domcontentloaded', timeout: 120000 }); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 120000 }); await p.waitForTimeout(800);
  await p.evaluate(async () => { const m = await import('/gd-sounds.js'); globalThis.__bs = []; m.setGdTap((id, gain, hu, occ, o) => { if (/^(step\.|land\.|player\.jump)/.test(id)) return; __bs.push({ id, gain: +gain.toFixed(4), hu: Math.round(hu), src: o?.src ?? null, t: Math.round(performance.now()), name: o?.name || null }); }); });
  return p; }
const act = (p, a) => p.evaluate(a => __infra.lab.lan.send({ type: 'arena', action: a }), a);
const take = p => p.evaluate(() => __bs.splice(0));
const host = await open('Host'), guest = await open('Guest');
await host.evaluate(() => document.querySelector('[data-start=arena]').click()); await host.waitForTimeout(400); await host.selectOption('#ss-ar-kind', 'defuse'); await host.selectOption('#ss-ar-map', 'dust2'); await host.selectOption('#ss-ar-bots', '0');
await host.evaluate(() => document.getElementById('ss-ar-host').click());
await host.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.world.operations.game.combat?.d?.teams?.host, null, { timeout: 300000 });
const code = await host.evaluate(() => __infra.lab.lan.roomCode);
await guest.evaluate(() => document.querySelector('[data-start=join]').click()); await guest.waitForSelector('#ss-code'); await guest.fill('#ss-jname', 'Guest'); await guest.fill('#ss-code', code); await guest.evaluate(() => document.getElementById('ss-join').click());
await guest.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.world.operations.game.combat?.d?.teams?.guest && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), null, { timeout: 300000 });
const mi = await guest.evaluate(async () => { const { ARENA_MAPS } = await import('/arena-maps.js'), S = await import('/gd-sounds.js'); await S.loadGdOverrides(); return { fromFile: !!ARENA_MAPS.dust2.fromFile, cs2: ['nade.he.throw', 'nade.gear.prethrow', 'nade.gear.throw', 'nade.smoke.bounce.can', 'nade.decoy.bounce'].map(id => id + ':' + (S.gdEvent(id)?.cs2 ? S.gdEvent(id).e.cs : false)).join(' ') }; });
check('the CS2 Dust II map file and the imported CS2 grenade sounds (with b13\'s new events) are in use', mi.fromFile && !/:false/.test(mi.cs2), JSON.stringify(mi));
await act(host, { type: 'team', team: 't' }); await act(guest, { type: 'team', team: 'ct' }); await host.waitForTimeout(800);
await act(host, { type: 'settings', freeze: 0 }); await act(host, { type: 'start-match' });
await host.waitForFunction(() => __infra.lab.world.operations.game.arena.lobby?.started && __infra.lab.world.operations.game.combat.d.round.phase === 'live', null, { timeout: 20000 });
await guest.waitForFunction(() => __infra.lab.world.operations.game.combat.d.round.phase === 'live', null, { timeout: 20000 });
for (const p of [host, guest]) await p.evaluate(() => { if (!document.getElementById('ar-team').hidden) __infra.lab.arenaUI.teamMenu(false); });
for (const p of [host, guest]) await p.evaluate(() => new Promise(r => { let n = 0; const f = () => (++n >= 6 ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); })); await host.waitForTimeout(300);
const KINDS = ['he', 'flash', 'smoke'];
for (const k of KINDS) { const r = await act(host, { type: 'buy-nade', kind: k }); check('bought ' + k + ' (freeze 0, buy time)', !r?.error, JSON.stringify(r)); }
const spot = await host.evaluate(() => { const c = __infra.camera.position; return { x: c.x, y: c.y, z: c.z }; });
await guest.evaluate(([s, d]) => { __infra.lab.look(s.x - d, s.z, s.x, s.y, s.z, s.y); __infra.lab.enter(); }, [spot, LISTEN_HU * HU]); await guest.waitForTimeout(1500);
const res = {};
for (const k of KINDS) {
  // (looking ahead and down: the grenade lands a few metres off and bounces)
  await host.evaluate(s => { __infra.lab.look(s.x, s.z, s.x + 10, s.y - 6, s.z, s.y); __infra.lab.enter(); }, spot); await host.waitForTimeout(500);
  await take(host); await take(guest);
  await host.evaluate(k => __infra.lab.pistol.equip(k), k); await host.waitForTimeout(1300);
  await host.mouse.move(500, 320); await host.mouse.down(); await host.waitForTimeout(900);
  const tRel = await host.evaluate(() => Math.round(performance.now())); await host.mouse.up(); await host.waitForTimeout(3500);
  const h = (await take(host)).map(e => ({ ...e, t: e.t - tRel })), g = await take(guest); res[k] = { host: h, guest: g };
  const after = h.filter(e => e.t >= -50), early = after.filter(e => e.t < 400), ids = early.map(e => e.id);
  const thr = after.find(e => e.id === `nade.${k}.throw`), pre = after.find(e => e.id === 'nade.gear.prethrow');
  check(`${k}: the thrower hears Grenade.PreThrow.Gear then ${k}'s own .Throw (CS2's clip moments)`, pre && thr && pre.t <= thr.t && thr.t < 300 && thr.hu === 0, JSON.stringify(early));
  if (k !== 'flash') check(`${k}: with its child Grenade.Throw.Gear at .2`, after.some(e => e.id === 'nade.gear.throw' && Math.abs(e.gain - .2) < 1e-3), JSON.stringify(early));
  check(`${k}: NO gun / item sound in the 0.4 s after the release (1.8.0: the pistol's draw at +0.15 s)`, !ids.some(id => /^gun\.|^item\./.test(id)), JSON.stringify(early));
  const draw = after.find(e => /^gun\./.test(e.id));
  check(`${k}: the next weapon comes up after the follow-through (≥ 0.4 s)`, !draw || draw.t >= 400, JSON.stringify(draw));
  const gt = g.find(e => e.id === `nade.${k}.throw`);
  check(`${k}: the guest (${LISTEN_HU} HU away) hears the throw placed at the thrower, at CS2's level`, gt && gt.gain > .02 && Math.abs(gt.hu - LISTEN_HU) < 120, JSON.stringify(g.filter(e => /^nade\.(gear|\w+\.throw)/.test(e.id))));
  check(`${k}: the guest never hears the pin or the draw (not broadcast)`, !g.some(e => /\.pin$|\.draw$|gear\.draw/.test(e.id)), JSON.stringify(g.map(e => e.id)));
  const bnc = [...h, ...g].filter(e => e.id.startsWith(`nade.${k}.bounce`));
  check(`${k}: its bounces are its own CS2 event${k === 'smoke' ? ' with the can layer' : ''}`, bnc.some(e => e.id === `nade.${k}.bounce`) && (k !== 'smoke' || bnc.some(e => e.id === 'nade.smoke.bounce.can')), JSON.stringify(bnc.slice(0, 6)));
  await host.waitForTimeout(600);
}
writeFileSync(path.join(out, 'nade-throw-sounds.json'), JSON.stringify({ LISTEN_HU, mi, res }, null, 1)); console.log('log: ' + path.join(out, 'nade-throw-sounds.json'));
check('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
console.log(ok + '/' + n); for (const bw of browsers) await bw.close().catch(() => {}); server.kill(); process.exit(ok === n ? 0 : 1);
