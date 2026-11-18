// Global Defensive (b15 bombtick) over LAN in real browsers (muted), on the CS2 Dust II map file with the imported assets:
// the planted C4 keeps ticking after the round ends, as in CS2. Host (T) and Guest (CT), freeze time 0. The host buys a
// P250, plants on A and stays by the bomb; with ~4 s left on the fuse he kills the guest (the last CT): the round is won at
// once (T elimination, $3,250) — and the bomb ticks on through the round-end phase:
//   · both pages: round over (T, elim) while the bomb's HUD timer (CS2's bomb icon) stays up and the host hears its beeps;
//   · it goes off at its own 0 (r.boom at explodeAt on both pages, the shockwave sound on both pages' sound tap — nothing
//     is heard: --mute-audio), the host (on the bomb) dies to it — no credit, no money; result and score unchanged;
//   · his P250 drops where he fell (every page sees it on the ground);
//   · the next round starts (round 2) with the host on the T pistol (his P250 gone: dead going into the round);
//   · frame times on both pages through the post-round phase (the guest on Medium, the host on Low); no page errors.
//   GD_MAPS_DIR=<maps> GD_ASSETS_DIR=<assets> node tests/browser/gd-bomb-tick-lan-e2e.mjs <repo-root> <out-dir>
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import { mkdtempSync, mkdirSync, existsSync, writeFileSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root = '.', out = path.join(os.tmpdir(), 'gd-bomb-tick-e2e')] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const MAPS = process.env.GD_MAPS_DIR || path.join(root, 'user-maps'), ASSETS = process.env.GD_ASSETS_DIR || path.join(root, 'user-assets');
if (!existsSync(path.join(MAPS, 'dust2.bsp')) && !existsSync(path.join(MAPS, 'dust2.glb'))) { console.log('SKIP: no Dust II map file in ' + MAPS); process.exit(0); }
const server = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'GDTICK', HOST_KEY: 'k', GD_MAPS_DIR: MAPS, GD_ASSETS_DIR: ASSETS, CAMPAIGN_SAVE: path.join(mkdtempSync(path.join(os.tmpdir(), 'gdbt-')), 's.json') }, stdio: ['ignore', 'pipe', 'pipe'] });
process.on('exit', () => { try { server.kill(); } catch {} });
let serr = '', slog = ''; server.stderr.on('data', d => { serr += d; }); server.stdout.on('data', d => { slog += d; });
const base = await new Promise((r, j) => { const t = setTimeout(() => j(Error('no server: ' + serr.slice(-300))), 120000); server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) { clearTimeout(t); r('http://127.0.0.1:' + m[1]); } }); });
const browsers = [], launch = () => chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--mute-audio', '--use-angle=metal', '--autoplay-policy=no-user-gesture-required'] });
let ok = 0, n = 0; const errs = [], report = {}; const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 400) : '')); };
async function open(who) { const bw = await launch(); browsers.push(bw); const p = await (await bw.newContext({ viewport: { width: 1280, height: 720 } })).newPage(); p.on('pageerror', e => errs.push(who + ': ' + e.message)); p.on('dialog', d => d.accept());
  await p.addInitScript(n => { localStorage.setItem('infra-face', 'smile'); localStorage.setItem('infra-name', n); localStorage.setItem('infra-face-name', n); }, who);
  await p.goto(base + '/', { waitUntil: 'domcontentloaded', timeout: 120000 }); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 120000 }); await p.waitForTimeout(800);
  // every bomb sound event this page plays (with its final level: nothing is heard), on the host's clock
  await p.evaluate(async () => { const m = await import('/gd-sounds.js'), { hostNow } = await import('/host-clock.js'); globalThis.__bs = []; m.setGdTap((id, gain, hu) => { if (/^c4\./.test(id)) __bs.push({ id, gain: +gain.toFixed(4), hu: Math.round(hu), at: Math.round(hostNow()) }); }); });
  return p; }
const act = (p, a) => p.evaluate(a => __infra.lab.lan.send({ type: 'arena', action: a }), a);
const R = p => p.evaluate(() => { const g = __infra.lab.world.operations.game, C = g.combat, d = C?.d, r = d?.round; return d && { n: d.n, teams: d.teams, phase: r?.phase, winner: r?.winner, reason: r?.reason, planted: r?.planted || null, boom: r?.boom ? { at: r.boom.at, D: r.boom.D } : null, overAt: r?.overAt, nextAt: r?.nextAt, score: d.score, money: d.money, kills: C.kills, down: C.down || {}, ground: (C.ground || []).map(it => ({ item: it.item, x: it.x, z: it.z })), carrier: d.bomb?.carrier, loadout: g.arena?.loadout || {}, feed: (C.feed || []).slice(0, 3) }; });
const hostNowOf = p => p.evaluate(async () => (await import('/host-clock.js')).hostNow());
const timerCls = p => p.evaluate(() => document.querySelector('#gd-hud .timer')?.className || null);
// frame times (ms) from now for `ms`, on this page's own rAF
const frames = (p, ms) => p.evaluate(ms => new Promise(res => { const dt = []; let last = performance.now(); const t0 = last; const f = t => { dt.push(t - last); last = t; if (t - t0 < ms) requestAnimationFrame(f); else { dt.sort((a, b) => a - b); res({ n: dt.length, fps: +(1000 * dt.length / (t - t0)).toFixed(1), p50: +dt[dt.length >> 1].toFixed(1), p95: +dt[Math.floor(dt.length * .95)].toFixed(1) }); } }; requestAnimationFrame(f); }), ms);
try {
  const host = await open('Host'), guest = await open('Guest');
  await host.evaluate(() => document.querySelector('[data-start=arena]').click()); await host.waitForTimeout(400); await host.selectOption('#ss-ar-kind', 'defuse'); await host.selectOption('#ss-ar-map', 'dust2'); await host.selectOption('#ss-ar-bots', '0');
  await host.evaluate(() => document.getElementById('ss-ar-host').click());
  await host.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.world.operations.game.combat?.d?.teams?.host, null, { timeout: 300000 });
  const code = await host.evaluate(() => __infra.lab.lan.roomCode);
  await guest.evaluate(() => document.querySelector('[data-start=join]').click()); await guest.waitForSelector('#ss-code'); await guest.fill('#ss-jname', 'Guest'); await guest.fill('#ss-code', code); await guest.evaluate(() => document.getElementById('ss-join').click());
  await guest.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.world.operations.game.combat?.d?.teams?.guest && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), null, { timeout: 300000 });
  const mi = await guest.evaluate(async () => { const { ARENA_MAPS } = await import('/arena-maps.js'), S = await import('/gd-sounds.js'); await S.loadGdOverrides(); return { fromFile: !!ARENA_MAPS.dust2.fromFile, cs2: ['c4.beep', 'c4.shockwave.boom'].map(id => id + ':' + !!S.gdEvent(id)?.cs2).join(' ') }; });
  report.map = { mi, serverLog: (slog.match(/[^\n]*dust2[^\n]*/g) || []).slice(0, 4) };
  check('the CS2 Dust II map file and the imported CS2 bomb sounds are in use', mi.fromFile && /c4\.beep:true/.test(mi.cs2), JSON.stringify(mi));
  await act(host, { type: 'team', team: 't' }); await act(guest, { type: 'team', team: 'ct' }); await host.waitForTimeout(800);
  await act(host, { type: 'settings', freeze: 0 });
  await act(host, { type: 'start-match' });
  await host.waitForFunction(() => __infra.lab.world.operations.game.arena.lobby?.started && __infra.lab.world.operations.game.combat.d.round.phase === 'live', null, { timeout: 20000 });
  await guest.waitForFunction(() => __infra.lab.world.operations.game.combat.d.round.phase === 'live', null, { timeout: 20000 });
  for (const p of [host, guest]) await p.evaluate(() => { if (!document.getElementById('ar-team').hidden) __infra.lab.arenaUI.teamMenu(false); });
  await guest.evaluate(async () => { (await import('/gd-preset.js')).setGdPresetNow('Medium'); }); await host.evaluate(async () => { (await import('/gd-preset.js')).setGdPresetNow('Low'); });
  for (const p of [host, guest]) await p.evaluate(() => new Promise(r => { let n = 0; const f = () => (++n >= 6 ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); })); await host.waitForTimeout(300);
  let s = await R(host); check('Host is T with the bomb, the guest CT; freeze time 0 (live at once)', s.teams.host === 't' && s.teams.guest === 'ct' && s.carrier === 'host' && s.phase === 'live', JSON.stringify({ teams: s.teams, carrier: s.carrier, phase: s.phase }));
  // The host buys a P250 at his spawn (it must drop when the bomb kills him).
  const buy = await host.evaluate(async () => { try { return String(await __infra.lab.lan.act({ type: 'arena', action: { type: 'buy', secondary: 'p250' } })); } catch (e) { return 'ERR ' + e.message; } }); await host.waitForTimeout(500);
  s = await R(host); check('the host bought a P250', s.loadout?.host?.secondary === 'p250', buy + ' ' + JSON.stringify(s.loadout?.host));
  // The host plants on A.
  const siteA = await host.evaluate(async () => { const { ARENA } = await import('/facility-layout.js'), { ARENA_MAPS } = await import('/arena-maps.js'); const M = ARENA_MAPS.dust2, [x, z] = M.siteGoals?.A || M.sites.A; return { x: ARENA.cx + x, z: ARENA.cz + z, y: (M.nav ? M.nav.floorAt(x, z) || 0 : 0) + 9.7 }; });
  await host.evaluate(s => { __infra.lab.look(s.x, s.z, s.x + 10, s.y - 4, s.z, s.y); __infra.lab.enter(); }, siteA); await host.waitForTimeout(1200);
  await guest.evaluate(s => { __infra.lab.look(s.x - 3, s.z, s.x, s.y, s.z, s.y); __infra.lab.enter(); }, siteA); await guest.waitForTimeout(800);
  for (let k = 0; k < 3 && (await R(host)).phase !== 'planted'; k++) { await host.keyboard.press('Digit5'); await host.waitForTimeout(800); if (await host.evaluate(() => __infra.lab.pistol.current?.id !== 'c4')) { await host.evaluate(() => __infra.lab.pistol.equip('c4')); await host.waitForTimeout(900); }
    await host.mouse.move(640, 360); await host.mouse.down(); await host.waitForTimeout(3800); await host.mouse.up(); await host.waitForTimeout(900); }
  s = await R(host); const bomb = s.planted; check('the host planted on A (40 s fuse)', s.phase === 'planted' && !!bomb && bomb.explodeAt - bomb.at === 40000, JSON.stringify({ phase: s.phase, planted: bomb }));
  await host.keyboard.press('Digit2'); await host.waitForTimeout(600);
  // ~4 s before the bomb's 0: the host kills the guest (the last CT) — the round is won at once.
  const left = bomb.explodeAt - await hostNowOf(host); await host.waitForTimeout(Math.max(0, left - 4200));
  const gid = await host.evaluate(() => (__infra.lab.lan.players || []).find(p => p.name === 'Guest')?.id);
  const money0 = (await R(host)).money;
  for (let k = 0; k < 6 && !(await R(host)).down?.guest; k++) { await host.evaluate(id => __infra.lab.lan.combat({ type: 'hit', target: id, weapon: 'p250', zone: 'head', n: 1 }), gid).catch(() => {}); await host.waitForTimeout(250); }
  await host.waitForFunction(() => __infra.lab.world.operations.game.combat.d.round.phase === 'over', null, { timeout: 5000, polling: 50 }).catch(() => {});
  await guest.waitForFunction(() => __infra.lab.world.operations.game.combat.d.round.phase === 'over', null, { timeout: 5000, polling: 50 }).catch(() => {});
  const H1 = await R(host), G1 = await R(guest), endNow = await hostNowOf(host); report.end = { leftAtEnd: bomb.explodeAt - endNow, overAt: H1.overAt, nextAt: H1.nextAt };
  check('the last CT dead: the round is over at once — T elimination win, on both pages', H1.phase === 'over' && H1.winner === 't' && H1.reason === 'elim' && G1.reason === 'elim' && H1.score.t === 1, JSON.stringify({ h: [H1.phase, H1.winner, H1.reason], g: G1.reason, left: bomb.explodeAt - endNow }));
  check('…the host paid the elimination win ($3,250 + $300 for the P250 kill)', H1.money.host - money0.host === 3550, H1.money.host - money0.host);
  check('…and the bomb has NOT gone off: it still ticks, its 0 before the next round', !H1.boom && !G1.boom && bomb.explodeAt < H1.nextAt, JSON.stringify({ explodeIn: bomb.explodeAt - endNow, nextIn: H1.nextAt - endNow }));
  await host.waitForTimeout(400);
  const tc = { host: await timerCls(host), guest: await timerCls(guest) }; report.timerAfterEnd = tc;
  check('the HUD keeps the bomb timer (CS2\'s bomb icon) through the round-end phase, on both pages', /planted/.test(tc.host || '') && /planted/.test(tc.guest || ''), JSON.stringify(tc));
  await host.evaluate(() => { __bs.length = 0; }); await guest.evaluate(() => { __bs.length = 0; });
  const fr = await Promise.all([frames(host, 1500), frames(guest, 1500)]); report.framesTicking = { hostLow: fr[0], guestMedium: fr[1] };
  const hb = await host.evaluate(() => __bs.slice()); const beeps = hb.filter(e => /^c4\.beep/.test(e.id) && e.at > endNow);
  check('the host hears the bomb beep after the round\'s end (its own schedule)', beeps.length >= 3, JSON.stringify(hb.slice(0, 8)));
  // its 0
  await host.waitForFunction(() => !!__infra.lab.world.operations.game.combat.d.round.boom, null, { timeout: 8000, polling: 50 }).catch(() => {});
  await host.waitForTimeout(1500);
  const H2 = await R(host), G2 = await R(guest); report.boom = { host: H2.boom, guest: G2.boom, explodeAt: bomb.explodeAt };
  check('it goes off at its own 0 after the round\'s end: r.boom at explodeAt on both pages, the round still over', !!H2.boom && H2.boom.at === bomb.explodeAt && G2.boom?.at === H2.boom.at && H2.reason === 'elim' && H2.n === 1, JSON.stringify({ h: H2.boom, g: G2.boom, reason: H2.reason, n: H2.n }));
  check('…the host (on the bomb) dies to it: killed by the C4, the world', H2.down?.host?.wid === 'c4' && G2.down?.host?.wid === 'c4' && H2.feed.some(f => f.wid === 'c4' && f.world === 1 && f.target === 'Host'), JSON.stringify({ down: H2.down?.host, feed: H2.feed }));
  check('…no kill credited, no money moved; the score unchanged', JSON.stringify(H2.kills) === JSON.stringify(H1.kills) && H2.money.host === H1.money.host && H2.money.guest === H1.money.guest && H2.score.t === 1 && H2.score.ct === 0, JSON.stringify({ k: [H1.kills, H2.kills], m: [H1.money, H2.money], sc: H2.score }));
  // (the death drop is made on the room's next tick and then thrown by the wave; a loaded room's tick can lag by ~1 s, so wait for it)
  for (const p of [host, guest]) await p.waitForFunction(() => (__infra.lab.world.operations.game.combat.ground || []).some(it => it.item === 'p250'), null, { timeout: 5000, polling: 100 }).catch(() => {});
  const gr = [(await R(host)).ground, (await R(guest)).ground];
  check('…his P250 dropped where he fell — on both pages', gr.every(g => g.some(it => it.item === 'p250')), JSON.stringify(gr));
  const hs = await host.evaluate(() => __bs.slice()), gs = await guest.evaluate(() => __bs.slice()); report.boomSounds = { host: hs.filter(e => /shock|expl/.test(e.id)), guest: gs.filter(e => /shock|expl/.test(e.id)) };
  check('both pages played the blast (CS2\'s c4.shockwave sounds on the tap)', report.boomSounds.host.length > 0 && report.boomSounds.guest.length > 0, JSON.stringify(report.boomSounds));
  const tc2 = { host: await timerCls(host), guest: await timerCls(guest) }; report.timerAfterBoom = tc2;
  check('after the blast the HUD shows the next round\'s countdown', !/planted/.test(tc2.host || 'planted') && /next/.test(tc2.guest || ''), JSON.stringify(tc2));
  report.framesAfter = { host: await frames(host, 1000) };
  // the next round
  await host.waitForFunction(() => __infra.lab.world.operations.game.combat.d.n === 2, null, { timeout: 12000, polling: 100 }).catch(() => {}); await host.waitForTimeout(800);
  const H3 = await R(host), G3 = await R(guest);
  check('round 2 starts (7 s after the round\'s end): the bomb cleared, everyone up', H3.n === 2 && !H3.planted && !H3.boom && !H3.down?.host && !H3.down?.guest && G3.n === 2, JSON.stringify({ n: H3.n, phase: H3.phase, planted: !!H3.planted, down: Object.keys(H3.down) }));
  check('the host, killed by the blast, starts on the T pistol: his P250 is gone', H3.loadout?.host?.secondary === 'pistol' && !H3.loadout?.host?.primary, JSON.stringify(H3.loadout?.host));
  check('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
} catch (e) { check('ran', false, e.stack || e.message); }
writeFileSync(path.join(out, 'bomb-tick-report.json'), JSON.stringify({ ...report, errs }, null, 1)); console.log('report: ' + path.join(out, 'bomb-tick-report.json'));
console.log(`${ok === n ? 'PASS' : 'FAIL'}: gd-bomb-tick-lan-e2e · ${ok}/${n}`); for (const bw of browsers) await bw.close().catch(() => {}); server.kill(); process.exit(ok === n ? 0 : 1);
