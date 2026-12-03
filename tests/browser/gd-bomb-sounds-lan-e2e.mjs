// Global Defensive (b12 bombsound) over LAN in real browsers (muted), on the CS2 Dust II map file with the imported
// assets: the bomb's plant and defuse sounds reach the OTHER players as in CS2 (cstrike15 weapon_c4.cpp: c4.initiate to
// everyone but the planter and his in-eye spectators at the plant's start — a one-shot, so a plant let go is still heard:
// the fake; c4.plantquiet when it lands; c4.disarmstart to everyone each time a defuse starts — cancelled or not;
// c4.disarmfinish at the end). Host (T) and Guest (CT): the host starts a plant and lets go (the fake), then plants; the
// guest starts a defuse and lets go (the fake), then defuses. Every page's gd-sounds.js tap (setGdTap) records each bomb
// event with its final level (CS2's volume × mix group × distance curve × walls) — nothing is heard (--mute-audio).
// The round's freeze time is 0.
//   GD_MAPS_DIR=<maps> GD_ASSETS_DIR=<assets> node tests/browser/gd-bomb-sounds-lan-e2e.mjs <repo-root> <out-dir>
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import { mkdtempSync, mkdirSync, existsSync, writeFileSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root = '.', out = path.join(os.tmpdir(), 'gd-bomb-sounds-e2e')] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const MAPS = process.env.GD_MAPS_DIR || path.join(root, 'user-maps'), ASSETS = process.env.GD_ASSETS_DIR || path.join(root, 'user-assets');
if (!existsSync(path.join(MAPS, 'dust2.bsp')) && !existsSync(path.join(MAPS, 'dust2.glb'))) { console.log('SKIP: no Dust II map file in ' + MAPS); process.exit(0); }
const HU = 2.54 / 16.5, LISTEN_HU = +(process.env.LISTEN_HU || 600);   // (how far the guest stands from the planter while the plant runs)
const server = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'GDBSND', HOST_KEY: 'k', GD_MAPS_DIR: MAPS, GD_ASSETS_DIR: ASSETS, CAMPAIGN_SAVE: path.join(mkdtempSync(path.join(os.tmpdir(), 'gdbs-')), 's.json') }, stdio: ['ignore', 'pipe', 'pipe'] });
process.on('exit', () => { try { server.kill(); } catch {} });
let serr = ''; server.stderr.on('data', d => { serr += d; });
const base = await new Promise((r, j) => { const t = setTimeout(() => j(Error('no server: ' + serr.slice(-300))), 120000); server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) { clearTimeout(t); r('http://127.0.0.1:' + m[1]); } }); });
const browsers = [], launch = () => chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--mute-audio', '--use-angle=metal', '--autoplay-policy=no-user-gesture-required'] });
let ok = 0, n = 0; const errs = []; const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 400) : '')); };
async function open(who) { const bw = await launch(); browsers.push(bw); const p = await (await bw.newContext({ viewport: { width: 1000, height: 640 } })).newPage(); p.on('pageerror', e => errs.push(who + ': ' + e.message)); p.on('dialog', d => d.accept());
  await p.addInitScript(n => { localStorage.setItem('infra-face', 'smile'); localStorage.setItem('infra-name', n); localStorage.setItem('infra-face-name', n); }, who);
  await p.goto(base + '/', { waitUntil: 'domcontentloaded' /* (not 'load': gd.css's Google Fonts import can hang on a slow or offline network; the game waits for __infra below) */, timeout: 120000 }); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 120000 }); await p.waitForTimeout(800);
  await p.evaluate(async () => { const m = await import('/gd-sounds.js'); globalThis.__bs = []; m.setGdTap((id, gain, hu, occ, o) => { if (/^c4\./.test(id) && !/^c4\.(beep|flash|drop)/.test(id)) __bs.push({ id, gain: +gain.toFixed(4), hu: Math.round(hu), occ: +(+occ || 0).toFixed(2), src: o?.src ?? null, t: Math.round(performance.now()), name: o?.name || null }); }); });
  return p; }
const act = (p, a) => p.evaluate(a => __infra.lab.lan.send({ type: 'arena', action: a }), a);
const R = p => p.evaluate(() => { const d = __infra.lab.world.operations.game.combat?.d; return d && { teams: d.teams, phase: d.round?.phase, plant: d.round?.plant || null, defuse: d.round?.defuse || null, planted: d.round?.planted || null, winner: d.round?.winner, reason: d.round?.reason, carrier: d.bomb?.carrier }; });
const take = p => p.evaluate(() => __bs.splice(0));
const sum = (log, re) => log.filter(e => re.test(e.id));

const host = await open('Host'), guest = await open('Guest');
await host.evaluate(() => document.querySelector('[data-start=arena]').click()); await host.waitForTimeout(400); await host.selectOption('#ss-ar-kind', 'defuse'); await host.selectOption('#ss-ar-map', 'dust2'); await host.selectOption('#ss-ar-bots', '0');
await host.evaluate(() => document.getElementById('ss-ar-host').click());
await host.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.world.operations.game.combat?.d?.teams?.host, null, { timeout: 300000 });
const code = await host.evaluate(() => __infra.lab.lan.roomCode);
await guest.evaluate(() => document.querySelector('[data-start=join]').click()); await guest.waitForSelector('#ss-code'); await guest.fill('#ss-jname', 'Guest'); await guest.fill('#ss-code', code); await guest.evaluate(() => document.getElementById('ss-join').click());
await guest.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.world.operations.game.combat?.d?.teams?.guest && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), null, { timeout: 300000 });
const mi = await guest.evaluate(async () => { const { ARENA_MAPS } = await import('/arena-maps.js'), S = await import('/gd-sounds.js'); await S.loadGdOverrides(); return { fromFile: !!ARENA_MAPS.dust2.fromFile, cs2: ['c4.initiate', 'c4.plantquiet', 'c4.disarm.start', 'c4.disarm.finish'].map(id => id + ':' + !!S.gdEvent(id)?.cs2).join(' ') }; });
check('the CS2 Dust II map file and the imported CS2 bomb sounds are in use', mi.fromFile && /c4\.initiate:true/.test(mi.cs2) && /c4\.disarm\.start:true/.test(mi.cs2), JSON.stringify(mi));
await act(host, { type: 'team', team: 't' }); await act(guest, { type: 'team', team: 'ct' }); await host.waitForTimeout(800);
await act(host, { type: 'settings', freeze: 0 });
await act(host, { type: 'start-match' });
await host.waitForFunction(() => __infra.lab.world.operations.game.arena.lobby?.started && __infra.lab.world.operations.game.combat.d.round.phase === 'live', null, { timeout: 20000 });
await guest.waitForFunction(() => __infra.lab.world.operations.game.combat.d.round.phase === 'live', null, { timeout: 20000 });
for (const p of [host, guest]) await p.evaluate(() => { if (!document.getElementById('ar-team').hidden) __infra.lab.arenaUI.teamMenu(false); });
// (b12 integrate: the round's state can arrive before the page's next frame puts everyone on his spawn — a teleport made in
// between was undone by that spawn about one run in two. Let a few frames draw first, so the spawn has landed.)
for (const p of [host, guest]) await p.evaluate(() => new Promise(r => { let n = 0; const f = () => (++n >= 6 ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); })); await host.waitForTimeout(300);
let s = await R(host); check('Host is T with the bomb, the guest CT; freeze time 0 (live at once)', s.teams.host === 't' && s.teams.guest === 'ct' && s.carrier === 'host' && s.phase === 'live', JSON.stringify(s));
// The host on site A; the guest LISTEN_HU away (in the open, toward the site's middle).
const siteA = await host.evaluate(async () => { const { ARENA } = await import('/facility-layout.js'), { ARENA_MAPS } = await import('/arena-maps.js'); const M = ARENA_MAPS.dust2, [x, z] = M.siteGoals?.A || M.sites.A; return { x: ARENA.cx + x, z: ARENA.cz + z, y: (M.nav ? M.nav.floorAt(x, z) || 0 : 0) + 9.7 }; });
await host.evaluate(s => { __infra.lab.look(s.x, s.z, s.x + 10, s.y - 4, s.z, s.y); __infra.lab.enter(); }, siteA); await host.waitForTimeout(1200);
await guest.evaluate(([s, d]) => { __infra.lab.look(s.x - d, s.z, s.x, s.y, s.z, s.y); __infra.lab.enter(); }, [siteA, LISTEN_HU * HU]); await guest.waitForTimeout(1200);
await host.keyboard.press('Digit5'); await host.waitForTimeout(800); if (await host.evaluate(() => __infra.lab.pistol.current?.id !== 'c4')) { await host.evaluate(() => __infra.lab.pistol.equip('c4')); await host.waitForTimeout(900); }
// (b17: the plant can really start before the button goes down — the host stands on the site, the C4 out, no menu or
// loading card over the view. A round's spawn (beginMatch's new startedAt: arena-ui.js enterNow → goSpawn, and its
// team-menu timer) can land after the teleport above on a loaded computer: the plant then never starts and every later
// check fails with nothing heard — b12 integrate bt3.log, b16 merge3. Asked of the page itself, the teleport made
// again when the spawn undid it; what was wrong is printed.)
let can = null; for (let i = 0; i < 40; i++) { can = await host.evaluate(() => { const L = __infra.lab; return { site: !!L.arenaUI.canPlantHere?.(), c4: L.pistol.current?.id === 'c4', menu: !!L.arenaUI.open, card: document.getElementById('ar-load')?.hidden === false }; });
  if (can.site && can.c4 && !can.menu && !can.card) break; if (i % 4 === 3) console.log('  (NOTE the host cannot plant yet: ' + JSON.stringify(can) + ')');
  if (can.menu) await host.evaluate(() => __infra.lab.arenaUI.teamMenu?.(false)); if (!can.card && !can.site) await host.evaluate(s => { __infra.lab.look(s.x, s.z, s.x + 10, s.y - 4, s.z, s.y); __infra.lab.enter(); }, siteA); if (!can.card && !can.c4) await host.evaluate(() => __infra.lab.pistol.equip('c4')); await host.waitForTimeout(500); }
check('the host can plant: on site A, the C4 in hand, no menu or loading card', !!can && can.site && can.c4 && !can.menu && !can.card, JSON.stringify(can));
await take(host); await take(guest);
// 1) The fake plant: held 1.2 s at least (until the guest has seen it, 2.4 s at most: a plant takes 3.2 s), let go.
await host.mouse.move(500, 320); await host.mouse.down(); const tDown = Date.now(); await guest.waitForFunction(() => !!__infra.lab.world.operations.game.combat.d.round.plant, null, { timeout: 2400, polling: 50 }).catch(() => {}); const midPlant = await R(guest); await host.waitForTimeout(Math.max(0, 1200 - (Date.now() - tDown))); await host.mouse.up(); await host.waitForTimeout(2200);
s = await R(host); const gFake = await take(guest), hFake = await take(host);
check('a plant started and let go: the round shows the plant, then none (still live)', !!midPlant.plant && !s.plant && s.phase === 'live', JSON.stringify({ mid: midPlant.plant, now: s.plant, phase: s.phase }));
check('REMOTE (guest, CT, ' + LISTEN_HU + ' HU away) hears the plant START: CS2\'s c4.initiate placed at the planter, at its level', sum(gFake, /^c4\.initiate$/).some(e => e.gain > .02), JSON.stringify(gFake));
check('…and the let-go plant stays heard (one-shot, never cut: the fake), no keypad of the planter\'s view model for him', !sum(gFake, /^c4\.key$/).length, JSON.stringify(gFake.map(e => e.id)));
check('the planter (host) hears his own view model: c4.initiate + c4.keypressquiet, not a second copy placed in the world', hFake.filter(e => e.id === 'c4.initiate').length === 1 && sum(hFake, /^c4\.key$/).length >= 1 && hFake.filter(e => e.id === 'c4.initiate')[0].hu === 0, JSON.stringify(hFake));
// 2) The real plant.
await host.waitForTimeout(600); await host.mouse.down(); await host.waitForFunction(() => __infra.lab.world.operations.game.combat.d.round.phase !== 'live', null, { timeout: 9000, polling: 50 }).catch(() => {}); /* (held until the host says planted — 3.2 s plus the way there and back, not a fixed 3.8 s) */ await host.mouse.up(); await host.waitForTimeout(900);
s = await R(host); const gPlant = await take(guest), hPlant = await take(host);
check('the host planted on A', s.phase === 'planted', s.phase);
check('REMOTE hears the plant start again (c4.initiate)', sum(gPlant, /^c4\.initiate$/).length >= 1, JSON.stringify(gPlant));
check('everyone hears the bomb land: c4.plantquiet (host; the guest at ' + LISTEN_HU + ' HU is past its 299 HU reach: culled, as CS2)', sum(hPlant, /^c4\.plantquiet$/).length === 1 && sum(gPlant, /^c4\.plantquiet$/).length <= 1, JSON.stringify({ host: sum(hPlant, /plantquiet/), guest: sum(gPlant, /plantquiet/) }));
// 3) The defuse: the host steps LISTEN_HU away; the guest at the bomb starts a defuse and lets go (the fake), then defuses.
const bomb = s.planted;
if (!bomb) { check('the bomb lies planted (the defuse steps need it)', false, JSON.stringify(s)); console.log(ok + '/' + n); for (const bw of browsers) await bw.close().catch(() => {}); server.kill(); process.exit(1); }   // (b17: was a TypeError on b.y — the run ended without its count)
await host.evaluate(([b, d]) => { const y = (Number.isFinite(b.y) ? b.y : __infra.camera.position.y - 9.7) + 9.7; __infra.lab.look(b.x - d, b.z, b.x, y, b.z, y); }, [bomb, LISTEN_HU * HU]); await host.waitForTimeout(500);
await guest.evaluate(b => { const y = (Number.isFinite(b.y) ? b.y : __infra.camera.position.y - 9.7) + 9.7; __infra.lab.look(b.x + 2, b.z, b.x, y - 9, b.z, y); __infra.lab.enter(); }, bomb); await guest.waitForTimeout(1000);
await take(host); await take(guest);
await guest.keyboard.down('KeyE'); await guest.waitForTimeout(1200); const midDef = await R(host); await guest.keyboard.up('KeyE'); await guest.waitForTimeout(1500);
s = await R(host); const hDf = await take(host), gDf = await take(guest);
check('a defuse started and let go: the round shows it, then none (still planted)', !!midDef.defuse && !s.defuse && s.phase === 'planted', JSON.stringify({ mid: midDef.defuse, now: s.defuse, phase: s.phase }));
check('REMOTE (host, T, ' + LISTEN_HU + ' HU away) hears the defuse START: CS2\'s c4.disarmstart at the bomb', sum(hDf, /^c4\.disarm\.start$/).some(e => e.gain > .02), JSON.stringify(hDf));
check('the defuser (guest) hears it too, close: c4.disarmstart', sum(gDf, /^c4\.disarm\.start$/).some(e => e.gain > .2), JSON.stringify(gDf));
await guest.waitForTimeout(400); await guest.keyboard.down('KeyE'); await guest.waitForTimeout(1200); const hDs2 = await take(host);
check('a second defuse start (after the let-go) is heard by the remote again', sum(hDs2, /^c4\.disarm\.start$/).length >= 1, JSON.stringify(hDs2));
await host.waitForFunction(() => __infra.lab.world.operations.game.combat.d.round.phase === 'over', null, { timeout: 12000, polling: 100 }).catch(() => {}); await guest.keyboard.up('KeyE'); await host.waitForTimeout(700);
s = await R(host); const hEnd = await take(host);
check('the bomb defused (CT win) and the remote hears c4.disarmfinish', s.winner === 'ct' && s.reason === 'defuse' && sum(hEnd, /^c4\.disarm\.finish$/).length >= 1, JSON.stringify({ w: s.winner, r: s.reason, hEnd }));
const report = { LISTEN_HU, mi, gFake, hFake, gPlant, hPlant, hDf, gDf, hDs2, hEnd };
writeFileSync(path.join(out, 'bomb-sounds.json'), JSON.stringify(report, null, 1)); console.log('log: ' + path.join(out, 'bomb-sounds.json'));
check('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
console.log(ok + '/' + n); for (const bw of browsers) await bw.close().catch(() => {}); server.kill(); process.exit(ok === n ? 0 : 1);
