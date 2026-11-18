// Global Defensive 1.9.2 (b15 economy, ITEM 3) over LAN, three browsers, all muted: a host (T), a guest (CT) and a
// spectator, with the app's imported CS2 maps and assets (GD_MAPS_DIR / GD_ASSETS_DIR).
//  · The start screen's Defuse match plays MR3 overtime at 12–12 (not sudden death), on every page.
//  · The match starts on one loss a side (mp_starting_losses 1): the buy menu's minimum is $1,900 over the wallet.
//  · CS2's 150 ms fire delay after a defuse: the guest holds Mouse1 through a defuse and lets go of E — the shot comes
//    ~150 ms after the defuse ends on the guest's screen, never on the first frame. A hit the guest sends right after the
//    host ended a defuse is refused by the host ("You can't shoot right after defusing").
//  · Round 1 ends in a defuse: T (planter) $800 + $300 + $1,900 (the first loss) + $600 (planted but defused) = $3,600;
//    CT (defuser) $800 + $300 + $3,500 = $4,600; the spectator keeps $800 — on all three screens.
//   node tests/browser/gd-economy-lan-e2e.mjs <repo-root> <out-dir> [<assets dir>|-]
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root, out, ASSETS = process.env.GD_ASSETS_DIR || '-'] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const MAPS = process.env.GD_MAPS_DIR || (ASSETS !== '-' ? path.join(ASSETS, '..', 'maps') : '');
const server = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'ECON01', HOST_KEY: 'k', ...(ASSETS !== '-' ? { GD_ASSETS_DIR: ASSETS, GD_MAPS_DIR: MAPS } : {}), CAMPAIGN_SAVE: path.join(mkdtempSync(path.join(os.tmpdir(), 'ec-')), 's.json') }, stdio: ['ignore', 'pipe', 'pipe'] });
let log = ''; server.stdout.on('data', d => { log += d; }); server.stderr.on('data', d => { log += d; });
process.on('exit', () => { try { server.kill(); } catch {} });
const base = await new Promise(r => { const f = () => { const m = /localhost:(\d+)/.exec(log); if (m) r('http://127.0.0.1:' + m[1]); else setTimeout(f, 100); }; f(); });
const browsers = [], launch = () => chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--mute-audio', '--use-angle=metal', '--autoplay-policy=no-user-gesture-required'] });
let ok = 0, n = 0; const report = {}; const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 260) : '')); report[name] = { ok: !!c, d: String(d).slice(0, 400) }; }; const errs = [];
async function open(who, w = 1200, h = 750) { const bw = await launch(); browsers.push(bw); const p = await (await bw.newContext({ viewport: { width: w, height: h } })).newPage(); p.on('pageerror', e => errs.push(who + ': ' + e.message)); p.on('dialog', d => d.accept());
  await p.addInitScript(n => { localStorage.setItem('infra-face', 'smile'); localStorage.setItem('infra-name', n); localStorage.setItem('infra-face-name', n); }, who);
  await p.goto(base + '/', { waitUntil: 'domcontentloaded', timeout: 120000 }); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 60000 }); await p.waitForTimeout(1200); return p; }
const host = await open('Host'), guest = await open('Guest'), spec = await open('Spec', 640, 400);
const D = p => p.evaluate(() => { const d = __infra.lab.world.operations.game.combat?.d; return d && { teams: d.teams, phase: d.round?.phase, winner: d.round?.winner, reason: d.round?.reason, carrier: d.bomb?.carrier, score: d.score, money: d.money, loss: d.loss, rules: d.rules }; });
const join = async (p, name) => { await p.evaluate(() => document.querySelector('[data-start=join]').click()); await p.waitForSelector('#ss-code'); await p.fill('#ss-jname', name); await p.fill('#ss-code', code); await p.evaluate(() => document.getElementById('ss-join').click());
  await p.waitForFunction(n => document.getElementById('ar-load')?.hidden !== false && __infra.lab.world.operations.game.combat?.d?.teams?.[n], name.toLowerCase(), { timeout: 150000 }); };
// The start screen: Defuse on dust2, no bots, Host on LAN — no rules passed (the start screen's defaults).
await host.evaluate(() => document.querySelector('[data-start=arena]').click()); await host.waitForTimeout(400); await host.selectOption('#ss-ar-kind', 'defuse'); await host.selectOption('#ss-ar-map', 'dust2'); await host.selectOption('#ss-ar-bots', '0');
await host.evaluate(() => document.getElementById('ss-ar-host').click());
await host.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.world.operations.game.combat?.d?.teams?.host && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), null, { timeout: 150000 });
const code = await host.evaluate(() => __infra.lab.lan.roomCode);
const mapLog = (log.match(/[^\n]*dust2[^\n]*/g) || []).filter(l => /file|tris/i.test(l)).slice(0, 2).join(' | ');
await join(guest, 'Guest'); await join(spec, 'Spec');
const tris = await guest.evaluate(() => __infra.renderer?.info?.render?.triangles || 0);
check(`the imported CS2 dust2 is drawn on the guest (${(tris / 1e6).toFixed(2)} M triangles)`, ASSETS === '-' || tris > 500000, mapLog || tris);
const act = (p, a) => p.evaluate(a => Promise.resolve(__infra.lab.lan.act({ type: 'arena', action: a })).then(r => r?.error ? 'ERR ' + r.error : (r?.message || r?.result || 'ok')).catch(e => 'ERR ' + (e?.message || e)), a);
console.log('teams →', await act(host, { type: 'team', team: 't' }), '·', await act(guest, { type: 'team', team: 'ct' }), '·', await act(spec, { type: 'team', team: 'spec' }));   // (CS2's team select: the start screen's matches)
console.log('freeze 0 →', await act(host, { type: 'settings', freeze: 0 }));
for (const p of [host, guest, spec]) { const s = await D(p); check(`${p === host ? 'host' : p === guest ? 'guest' : 'spectator'}: the start screen's match plays MR3 overtime at 12–12`, s.rules?.ot === 'mr3' && s.rules?.win === 13, JSON.stringify(s.rules)); }
// The host starts the match (the lobby) — freeze 0.
console.log('start →', await act(host, { type: 'start-match' }));
await host.waitForFunction(() => __infra.lab.world.operations.game.arena.lobby?.started && __infra.lab.world.operations.game.combat.d.round.phase === 'live', null, { timeout: 60000 }).catch(async e => { console.log('not live:', await host.evaluate(() => { const G = __infra.lab.world.operations.game; return JSON.stringify({ lobby: G.arena.lobby, freezeMs: G.arena.freezeMs, r: G.combat.d.round && { phase: G.combat.d.round.phase, fu: G.combat.d.round.freezeUntil, now: Date.now() } }); })); throw e; });
for (const pg of [host, guest, spec]) { await pg.keyboard.press('Escape'); await pg.waitForTimeout(150); }
let s = await D(host); check('Host T (the bomb), the guest CT, Spec a spectator', s.teams.host === 't' && s.teams.guest === 'ct' && s.teams.spec === 'spec' && s.carrier === 'host', JSON.stringify([s.teams, s.carrier]));
check('both sides start on one loss (mp_starting_losses 1)', s.loss.t === 1 && s.loss.ct === 1, JSON.stringify(s.loss));
const min = await guest.evaluate(async () => { const { nextRoundMin } = await import('./gd-buymenu-view.js'); return nextRoundMin(__infra.lab.world.operations.game.combat.d, 'guest', 'ct'); });
check('the guest\'s buy menu minimum next round: $800 + $1,900', min === 2700, min);
const money0 = s.money;
// Plant on A (key 5 + held click), as the defuse LAN test does.
const siteA = await host.evaluate(async () => { const { ARENA } = await import('./facility-layout.js'), { ARENA_MAPS } = await import('./arena-maps.js'); const [x, z] = ARENA_MAPS.dust2.sites.A; return { x: ARENA.cx + x, z: ARENA.cz + z }; });
await host.evaluate(s => { __infra.lab.enter(); __infra.camera.position.x = s.x; __infra.camera.position.z = s.z; }, siteA); await host.waitForTimeout(700);
await host.keyboard.press('Digit5'); await host.waitForTimeout(800); await host.mouse.move(600, 375); await host.mouse.down(); await host.waitForTimeout(3700); await host.mouse.up(); await host.waitForTimeout(600);
s = await D(host); check('the host planted on A', s.phase === 'planted', s.phase);
const bomb = await guest.evaluate(() => __infra.lab.world.operations.game.combat.d.round.planted);
await host.evaluate(() => { __infra.camera.position.x -= 40; });
const EYE = 64.0626 * 2.54 / 16.5; await guest.evaluate(b => { __infra.lab.enter(); }, bomb); await guest.waitForTimeout(300);
const lookBomb = () => guest.evaluate(([b, E]) => __infra.lab.look(b.x + 2, b.z, b.x, b.y, b.z, b.y + E), [bomb, EYE]);   // (b14: CS2's look test — stand 13 HU off, the bomb in the crosshair)
await lookBomb(); await guest.waitForTimeout(700);
await guest.keyboard.press('Digit2'); await guest.waitForTimeout(1300);   // the pistol, drawn
// A frame log on the guest: the host's defuse (as the guest sees it), E held, and the pistol's shot count.
await guest.evaluate(() => { const L = globalThis.__ec = []; const f = () => { const r = __infra.lab.world.operations.game.combat?.d?.round; L.push([performance.now(), r?.defuse?.by === 'guest' ? 1 : 0, __infra.lab.pistol.shots | 0]); if (L.length < 4000) requestAnimationFrame(f); }; requestAnimationFrame(f); });
// 1. a defuse held 1.5 s with Mouse1 held from 0.6 s, then E let go: the shot waits 150 ms after the end
await guest.keyboard.down('KeyE'); await guest.waitForTimeout(600); await guest.mouse.move(600, 375); await guest.mouse.down(); await guest.waitForTimeout(900);
const midShots = await guest.evaluate(() => __ec.filter(x => x[1]).map(x => x[2]));
await guest.keyboard.up('KeyE'); await guest.waitForTimeout(700); await guest.mouse.up(); await guest.waitForTimeout(200);
const L = await guest.evaluate(() => __ec);
{ const on = L.filter(x => x[1]); const lastOn = on.at(-1), s0 = on[0]?.[2]; const firstShot = L.find(x => x[0] > (lastOn?.[0] ?? 1e18) && x[2] > (lastOn?.[2] ?? 1e9));
  check('the defuse ran on the guest\'s screen', on.length > 30, on.length + ' frames');
  check('no shot while defusing with Mouse1 held', on.every(x => x[2] === s0) && midShots.every(v => v === s0), JSON.stringify([s0, lastOn?.[2]]));
  const gap = firstShot && lastOn ? firstShot[0] - lastOn[0] : null; report.fireGapMs = gap;
  check(`the held trigger fires ${gap?.toFixed(0)} ms after the last defusing frame: ≥ 150 ms (live CS2), not on the first frame`, gap !== null && gap >= 150 && gap < 260, gap); }
// 2. the host refuses a hit sent right after it ended a defuse
await guest.waitForTimeout(400); await lookBomb(); await guest.waitForTimeout(200); await guest.keyboard.down('KeyE'); await guest.waitForFunction(() => __infra.lab.world.operations.game.combat.d.round.defuse?.by === 'guest', null, { timeout: 4000 }).catch(() => {}); await guest.waitForTimeout(700);
const hostId = await guest.evaluate(() => [...__infra.lab.lan.models.entries()].find(([, m]) => /Host/.test(m.name))?.[0]);
const defusing2 = await guest.evaluate(() => __infra.lab.world.operations.game.combat.d.round.defuse?.by === 'guest');
// The release reaches the host (it ends the defuse there), then a hit posted at once — a client that skips the delay
const refused = await guest.evaluate(async id => { const L = __infra.lab.lan; const a = await L.act({ type: 'arena', action: { type: 'defuse', hold: false } }); const t0 = performance.now();
  const r = await L.combat({ type: 'hit', target: id, weapon: 'knife', zone: 'chest' }); return JSON.stringify({ release: a?.message || a?.result || a?.error || a, hit: r, ms: +(performance.now() - t0).toFixed(1) }); }, hostId);
await guest.keyboard.up('KeyE');
check('a hit posted the moment the host ended the defuse: refused by the host ("right after defusing")', defusing2 && /right after defusing/i.test(refused), refused);
await guest.waitForTimeout(300);
const later = await guest.evaluate(async id => JSON.stringify(await __infra.lab.lan.combat({ type: 'hit', target: id, weapon: 'knife', zone: 'chest' })), hostId);
check('…the same hit 300 ms later is not refused for the defuse (here: the host is out of knife reach)', !/defusing/i.test(later), later);
// 3. the full defuse (no kit, 10 s): CT win
await guest.waitForTimeout(400); await lookBomb(); await guest.waitForTimeout(200); await guest.keyboard.down('KeyE'); await guest.waitForTimeout(10600); await guest.keyboard.up('KeyE'); await guest.waitForTimeout(800);
s = await D(host); check('bomb defused: Counter-Terrorists win', s.winner === 'ct' && s.reason === 'defuse', JSON.stringify([s.winner, s.reason]));
await guest.waitForTimeout(600);
const want = { host: money0.host + 300 + 1900 + 600, guest: money0.guest + 300 + 3500, spec: money0.spec };
for (const [who, p] of [['host', host], ['guest', guest], ['spectator', spec]]) { const m = (await D(p)).money;
  check(`${who}'s screen: T $${want.host} (plant $300 + first loss $1,900 + plant bonus $600), CT $${want.guest} (defuse $300 + win $3,500), spectator $${want.spec} (nothing)`, m.host === want.host && m.guest === want.guest && m.spec === want.spec, JSON.stringify(m)); }
s = await D(host); check('streaks after the round: T 1 → 2, CT 1 → 0', s.loss.t === 2 && s.loss.ct === 0, JSON.stringify(s.loss));
await host.screenshot({ path: path.join(out, 'host-after-defuse.png') }); await guest.screenshot({ path: path.join(out, 'guest-after-defuse.png') });
check('No page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
writeFileSync(path.join(out, 'report.json'), JSON.stringify({ ok, n, report, mapLog, tris }, null, 1));
console.log(ok + '/' + n); for (const bw of browsers) await bw.close(); server.kill(); process.exit(ok === n ? 0 : 1);
