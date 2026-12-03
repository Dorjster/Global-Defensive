// Global Defensive · Defuse over LAN (two browsers): the host starts Defuse (Host on LAN), a guest joins through the
// start screen; they land on opposite teams; the host (T) plants on site A with key 5 + held click; the guest (CT)
// holds E on the bomb and defuses it → Counter-Terrorists win on both screens; no hitch in play.
// The hitch check (b17): a frame is the gap between two requestAnimationFrame ticks of the page, in play only (in the
// arena, no loading card, no start screen). Over 55 ms = four refreshes or more at 60 Hz (three are 50.0 ms: "> 50" took
// them or not by the timer's last digit). Each long gap is kept with the step of the test it fell in and with the page's
// own work in it (Chrome's long-animation-frame entries: what the main thread ran, by script). A gap with over 50 ms of
// the page's own work, or any gap over 100 ms, is the game's and always fails. A gap with none is a refresh the page was
// not given (two browsers and the room on one computer share its CPU and its one GPU): it fails only on a calm computer
// (load under half its cores, before and after) — on a busy one it is printed and not judged.
//   node tests/browser/arena-defuse-lan-e2e.mjs <repo-root> <out-dir>
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import { mkdtempSync, mkdirSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root, out] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const server = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'DLAN01', HOST_KEY: 'k', CAMPAIGN_SAVE: path.join(mkdtempSync(path.join(os.tmpdir(), 'dl-')), 's.json') }, stdio: ['ignore', 'pipe', 'pipe'] });
process.on('exit', () => { try { server.kill(); } catch {} });   // (a test that throws never leaves its room running)
const base = await new Promise(r => server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) r('http://127.0.0.1:' + m[1]); }));
const browsers = [], launch = () => chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--mute-audio', '--use-angle=metal', '--autoplay-policy=no-user-gesture-required'] });
let ok = 0, n = 0; const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 220) : '')); }; const errs = [];
async function open(who) { const bw = await launch(); browsers.push(bw); const p = await (await bw.newContext({ viewport: { width: 1200, height: 750 } })).newPage(); p.on('pageerror', e => errs.push(who + ': ' + e.message)); p.on('dialog', d => d.accept());
  await p.addInitScript(n => { localStorage.setItem('infra-face', 'smile'); localStorage.setItem('infra-name', n); localStorage.setItem('infra-face-name', n);
    globalThis.__lf = []; globalThis.__loaf = []; globalThis.__ph = 'join'; try { new PerformanceObserver(l => { for (const e of l.getEntries()) if (e.duration > 50) { __loaf.push({ at: Math.round(e.startTime), d: Math.round(e.duration), s: (e.scripts || []).map(x => (x.sourceFunctionName || x.invoker || '') + '@' + (x.sourceURL || '').split('/').pop() + ':' + Math.round(x.duration)).slice(0, 3) }); if (__loaf.length > 400) __loaf.shift(); } }).observe({ type: 'long-animation-frame' }); } catch {}
    let last = 0; const tick = t => { const hid = id => { const e = document.getElementById(id); return !e || e.hidden; }; if (last && hid('ar-load') && hid('start-screen') && globalThis.__infra?.lab?.arenaScene?.inArena?.(__infra.camera.position.z) && t - last > 55) __lf.push({ ph: __ph, at: Math.round(last), ms: Math.round(t - last) });   /* in the arena only: a guest still waiting in the office while the host's page builds the map on the same machine is not play */ last = t; requestAnimationFrame(tick); }; requestAnimationFrame(tick); }, who);
  await p.goto(base + '/', { waitUntil: 'domcontentloaded', timeout: 120000 }); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 60000 }); await p.waitForTimeout(1200); return p; }
const host = await open('Host'), guest = await open('Guest'); const loads = [os.loadavg()[0]];
const ph = name => Promise.all([host, guest].map(p => p.evaluate(n => { globalThis.__ph = n; }, name)));   // (the step of the test a long frame fell in)
const D = p => p.evaluate(() => { const d = __infra.lab.world.operations.game.combat?.d; return d && { teams: d.teams, phase: d.round?.phase, winner: d.round?.winner, reason: d.round?.reason, carrier: d.bomb?.carrier, score: d.score }; });
await host.evaluate(() => document.querySelector('[data-start=arena]').click()); await host.waitForTimeout(400); await host.selectOption('#ss-ar-kind', 'defuse'); await host.selectOption('#ss-ar-map', 'dust2'); await host.selectOption('#ss-ar-bots', '0');
await host.evaluate(() => document.getElementById('ss-ar-host').click());
await host.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.world.operations.game.combat?.d?.teams?.host, null, { timeout: 120000 });
const code = await host.evaluate(() => __infra.lab.lan.roomCode);
await guest.evaluate(() => document.querySelector('[data-start=join]').click()); await guest.waitForSelector('#ss-code'); await guest.fill('#ss-jname', 'Guest'); await guest.fill('#ss-code', code); await guest.evaluate(() => document.getElementById('ss-join').click());
await guest.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.world.operations.game.combat?.d?.teams?.guest && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), null, { timeout: 150000 });   // (two browsers building a CS2 map at once on one computer can take a while; on two computers a join takes seconds)
// The host's frames count from here: until the guest's page has its map on the GPU, the two browsers share this one
// computer's graphics chip (traced: the host's GPU thread waiting on Metal for 140 ms while the guest's page uploaded
// and compiled its CS2 map), which players on their own computers never do.
await host.waitForTimeout(1500); await host.evaluate(() => { __lf.length = 0; __loaf.length = 0; }); await ph('lobby');
// Hosting opens a 2-minute lobby; the host starts the match once the guest is in.
/* (nobody is put on a side automatically: each picks one, as in the team menu) */ for (const [p, t] of [[host, 't'], [guest, 'ct']]) await p.evaluate(t => __infra.lab.lan.act({ type: 'arena', action: { type: 'team', team: t } }), t); await host.waitForTimeout(600); for (const p of [host, guest]) await p.evaluate(() => __infra.lab.arenaUI.teamMenu?.(false));   /* (the team menu that opened by itself closes, as after a click) */
await ph('start'); await host.evaluate(() => __infra.lab.lan.act({ type: 'arena', action: { type: 'start-match' } })); await host.waitForFunction(() => __infra.lab.world.operations.game.arena.lobby?.started && ['freeze', 'live'].includes(__infra.lab.world.operations.game.combat.d.round.phase), null, { timeout: 10000 });   // (the room's freeze time may be 0: straight to live)
let s = await D(host); check('Host is T, the guest CT', s.teams.host === 't' && s.teams.guest === 'ct', JSON.stringify(s.teams));
check('The host carries the bomb', s.carrier === 'host');
const sg = await D(guest); check('The guest sees the same teams', sg.teams.host === 't' && sg.teams.guest === 'ct');
await host.waitForFunction(() => __infra.lab.world.operations.game.combat.d.round.phase === 'live', null, { timeout: 20000 });
const siteA = await host.evaluate(async () => { const { ARENA } = await import('./facility-layout.js'), { ARENA_MAPS } = await import('./arena-maps.js'); const [x, z] = ARENA_MAPS.dust2.sites.A; return { x: ARENA.cx + x, z: ARENA.cz + z }; });
await ph('to-site'); await host.evaluate(s => { __infra.lab.enter(); __infra.camera.position.x = s.x; __infra.camera.position.z = s.z; }, siteA); await host.waitForTimeout(700);
await ph('plant'); await host.keyboard.press('Digit5'); await host.waitForTimeout(800); await host.mouse.move(600, 375); await host.mouse.down(); await host.waitForTimeout(3700); await host.mouse.up(); await host.waitForTimeout(600);
await ph('planted'); s = await D(host); check('Host planted the bomb on A', s.phase === 'planted', JSON.stringify(s));
await guest.waitForFunction(() => /bomb has been planted/i.test(document.getElementById('ar-banner').textContent), null, { timeout: 5000 }).catch(() => {});
check('The guest sees "Bomb has been planted"', await guest.evaluate(() => /bomb has been planted/i.test(document.getElementById('ar-banner').textContent)));
check('The guest sees the bomb', await guest.evaluate(() => { let n = 0; __infra.lab.arenaScene.group.traverse(o => { if (o.userData.ground) n++; }); return n >= 1; }));
// The guest walks to the bomb (teleport) and holds E for 10 s (no kit).
const bomb = await guest.evaluate(() => __infra.lab.world.operations.game.combat.d.round.planted);
await host.evaluate(() => { __infra.camera.position.x -= 40; });   // the Terrorist steps away
await guest.evaluate(b => { __infra.lab.enter(); __infra.lab.look(b.x + 2.2, b.z, b.x, b.y, b.z, b.y + 64.0626 * 2.54 / 16.5); }, bomb);   // (CS2: E defuses the bomb you look at, within reach — b13 plantdefuse) await guest.waitForTimeout(700);
await guest.evaluate(() => { document.activeElement?.blur?.(); document.getElementById('world')?.focus(); });   /* (keys to the game, not the join form that kept the focus) */
await ph('defuse'); await guest.keyboard.down('KeyE'); await guest.waitForTimeout(1500);
for (let t = 0; t < 2 && !(await host.evaluate(() => !!__infra.lab.world.operations.game.combat.d.round.defuse)); t++) { await guest.keyboard.up('KeyE'); await guest.evaluate(b => { __infra.lab.enter(); __infra.lab.look(b.x + 2.2, b.z, b.x, b.y, b.z, b.y + 64.0626 * 2.54 / 16.5); document.getElementById('world')?.focus(); }, bomb); await guest.waitForTimeout(600); await guest.keyboard.down('KeyE'); await guest.waitForTimeout(1500); }   /* (a press that a stalled page missed: E again, as a player would) */
check('Defusing progress on the guest', await guest.evaluate(() => /Defusing/i.test(document.getElementById('ar-prog').textContent) && !document.getElementById('ar-prog').hidden), JSON.stringify(await guest.evaluate(() => ({ prog: document.getElementById('ar-prog')?.textContent, hid: document.getElementById('ar-prog')?.hidden, def: __infra.lab.world.operations.game.combat.d.round.defuse || null, cam: __infra.camera.position.toArray().map(v => +v.toFixed(1)), gun: __infra.lab.pistol.current?.id }))) + ' · bomb ' + JSON.stringify(bomb));
await guest.waitForTimeout(9200); await ph('over'); await guest.keyboard.up('KeyE'); await guest.waitForTimeout(600);
s = await D(host); check('Bomb defused: Counter-Terrorists win (host side)', s.winner === 'ct' && s.reason === 'defuse' && s.score.ct === 1, JSON.stringify(s));
/* (CS2's win panel says who won: #ar-rp, gd-round-panel.js; the old banner line is gone) */ const winText = () => (document.getElementById('ar-rp')?.textContent || '') + ' ' + (document.getElementById('ar-banner')?.textContent || ''); for (const p of [host, guest]) await p.waitForFunction(new Function('return /COUNTER-TERRORISTS WIN/i.test((document.getElementById("ar-rp")?.textContent || "") + (document.getElementById("ar-banner")?.textContent || ""))'), null, { timeout: 4000 }).catch(() => {});
check('"COUNTER-TERRORISTS WIN" on both screens', /COUNTER-TERRORISTS WIN/i.test(await host.evaluate(winText)) && /COUNTER-TERRORISTS WIN/i.test(await guest.evaluate(winText)), await host.evaluate(winText));
// (read before the screenshots: a capture holds the page's frames itself)
const lf = [], own = [], starved = []; for (const [who, p] of [['host', host], ['guest', guest]]) { const r = await p.evaluate(() => ({ lf: __lf.slice(), loaf: __loaf.slice() })); lf.push(r.lf.map(h => h.ms));
  for (const h of r.lf) { const work = r.loaf.filter(a => a.at < h.at + h.ms && a.at + a.d > h.at).map(a => a.d + ' ms' + (a.s.length ? ' ' + a.s.join(' ') : '')); (work.length || h.ms > 100 ? own : starved).push(who + ' ' + h.ph + ' ' + h.ms + (work.length ? ' [' + work.join('; ') + ']' : '')); } }
loads.push(os.loadavg()[0]); const calm = Math.max(...loads) < os.cpus().length / 2, loadNote = 'load ' + loads.map(v => v.toFixed(1)).join(' → ') + ' on ' + os.cpus().length + ' cores';
console.log('long frames in play (> 55 ms) · host ' + JSON.stringify(lf[0]) + ' guest ' + JSON.stringify(lf[1]) + ' · ' + loadNote);
check('No hitch of the game\'s own in play on either screen (no long frame with over 50 ms of the page\'s work in it, none over 100 ms)', own.length === 0, own.join(' | '));
if (calm) check('No long frame at all in play on either screen (a calm computer)', starved.length === 0, starved.join(' | '));
else console.log('NOTE frames the pages were not given are not judged on a busy computer (' + loadNote + '): ' + (starved.join(' | ') || 'none'));
await host.screenshot({ path: path.join(out, 'host-ct-win.png') }); await guest.screenshot({ path: path.join(out, 'guest-ct-win.png') });
check('No page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
console.log(ok + '/' + n); for (const bw of browsers) await bw.close(); server.kill(); process.exit(ok === n ? 0 : 1);
