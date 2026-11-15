// b12 radar — CS2's radar interactions in the real game, muted Chrome, with the owner's imported CS2 maps and assets
// (lan/server.mjs with GD_MAPS_DIR / GD_ASSETS_DIR = the desktop app's folders; skipped without the Dust II map file).
// A LAN Defuse hosted by the page ("Rada", T) with three plain-HTTP players in the same room (Mate T; Enemy and Enemy2
// CT) whose positions the test sets (their pose stream, teleports announced as a client's own), round freeze time 0:
//  · spotted: Enemy walks into Rada's view → the host marks him (sp 1 in the roster) and the radar draws him live; he
//    leaves → CS2's ghost "?" at his last known spot, gone after 2 s;
//  · rotate on / off, force square, the Tab whole map — screenshots;
//  · CS2's player ping (the real middle mouse button, then the page's own ping): the mark in the world and on the radar,
//    UI.PlayerPing played (the CS2 file, its level by the gd-sounds tap — nothing heard), Mate gets it, the enemy never;
//  · the bomb: carried (beside its carrier), dropped (CS2's ring), planted at A (flashing) — through the real actions;
//  · Nuke: the radar's floor follows your height (CS2's split at −495 HU), "LOWER" under it, both floors shown;
//  · the radar's own cost per frame (its update, measured in the page).
//   GD_MAPS_DIR=<maps> GD_ASSETS_DIR=<assets> node tests/browser/gd-radar-cs2-e2e.mjs <repo-root> <out-dir>
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import { mkdtempSync, mkdirSync, existsSync, writeFileSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root = '.', out = path.join(os.tmpdir(), 'gd-radar-cs2-e2e')] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const MAPS = process.env.GD_MAPS_DIR || path.join(root, 'user-maps');
if (!existsSync(path.join(MAPS, 'dust2.bsp')) && !existsSync(path.join(MAPS, 'dust2.glb'))) { console.log('SKIP: no Dust II map file in ' + MAPS); process.exit(0); }
const CODE = 'RADR12';
const server = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: CODE, HOST_KEY: 'k', CAMPAIGN_SAVE: path.join(mkdtempSync(path.join(os.tmpdir(), 'rc-')), 's.json') }, stdio: ['ignore', 'pipe', 'pipe'] });
process.on('exit', () => { try { server.kill(); } catch {} });
const base = await new Promise(r => server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) r('http://127.0.0.1:' + m[1]); }));
let ok = 0, n = 0; const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 300) : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms)); const errs = []; const notes = {};
// ---- plain-HTTP players ------------------------------------------------------------------------------------------
async function fake(name, code) {
  const j = await (await fetch(base + '/api/join', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, code }) })).json();
  if (!j.token) throw Error('join ' + name + ': ' + j.error);
  const P = { name: j.name, token: j.token, revision: j.revision, pings: [], players: [], ac: new AbortController(), alive: true, at: null, yaw: 0, tp: 0, shot: 0, weapon: null };
  const H = { 'content-type': 'application/json', 'x-player-token': P.token };
  fetch(base + '/api/events?token=' + P.token, { signal: P.ac.signal }).then(async res => { const rd = res.body.getReader(), dec = new TextDecoder(); let buf = '';
    for (;;) { const { value, done } = await rd.read(); if (done) break; buf += dec.decode(value, { stream: true }); let i;
      while ((i = buf.indexOf('\n\n')) >= 0) { const chunk = buf.slice(0, i); buf = buf.slice(i + 2); const ev = /event: (\w+)/.exec(chunk)?.[1], data = /data: (.*)/s.exec(chunk)?.[1]; if (!ev || !data) continue;
        try { const x = JSON.parse(data); if (ev === 'world') P.revision = x.revision; else if (ev === 'players') P.players = x; else if (ev === 'gdping') P.pings.push(x); } catch {} } } }).catch(() => {});
  (async () => { while (P.alive) { if (P.at) await fetch(base + '/api/pose', { method: 'POST', headers: H, body: JSON.stringify({ pose: { ...P.at, yaw: P.yaw, tp: P.tp, ct: Date.now(), active: true, weapon: P.weapon, shot: { n: P.shot } } }) }).catch(() => {}); await sleep(60); } })();
  P.go = (x, y, z, yaw = P.yaw) => { P.at = { x, y, z, fy: y - 9.7 }; P.yaw = yaw; P.tp++; };
  P.act = async a => { for (let k = 0; k < 4; k++) { const r = await (await fetch(base + '/api/action', { method: 'POST', headers: H, body: JSON.stringify({ revision: P.revision, action: a }) })).json().catch(e => ({ error: e.message })); if (r.revision !== undefined) P.revision = r.revision; if (!/World changed/.test(r.error || '')) return r; } };
  P.ping = async at => { const r = await fetch(base + '/api/gdping', { method: 'POST', headers: H, body: JSON.stringify(at) }); return r.status; };
  P.leave = () => { P.alive = false; P.ac.abort(); };
  return P; }
// ---- the page ----------------------------------------------------------------------------------------------------
const b = await chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--mute-audio', '--use-angle=metal', '--autoplay-policy=no-user-gesture-required'] });
const p = await (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
await p.addInitScript(() => { localStorage.setItem('infra-face', 'smile'); localStorage.setItem('infra-name', 'Rada'); localStorage.setItem('infra-face-name', 'Rada'); localStorage.removeItem('gd-radar'); });
await p.goto(base + '/', { timeout: 120000 }); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 120000 }); await p.waitForTimeout(800);
await p.evaluate(async () => { const m = await import('/gd-sounds.js'); globalThis.__tap = []; m.setGdTap((id, gain, hu) => { if (id === 'ui.ping') __tap.push({ id, gain: +gain.toFixed(4), hu: Math.round(hu) }); }); });
await p.evaluate(() => document.querySelector('[data-start=arena]').click()); await p.waitForTimeout(400); await p.selectOption('#ss-ar-kind', 'defuse'); await p.selectOption('#ss-ar-map', 'dust2'); await p.selectOption('#ss-ar-bots', '0');
await p.evaluate(() => document.getElementById('ss-ar-host').click());
await p.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.world.operations.game.combat?.d?.teams?.rada, null, { timeout: 300000 });
const code = await p.evaluate(() => __infra.lab.lan.roomCode) || CODE;
const act = a => p.evaluate(a => Promise.resolve(__infra.lab.lan.send({ type: 'arena', action: a })).catch(e => ({ error: e.message })), a);
const mate = await fake('Mate', code), enemy = await fake('Enemy', code), enemy2 = await fake('Enemytwo', code);
await act({ type: 'team', team: 't' }); await enemy.act({ type: 'arena', action: { type: 'team', team: 'ct' } }); await mate.act({ type: 'arena', action: { type: 'team', team: 't' } }); await enemy2.act({ type: 'arena', action: { type: 'team', team: 'ct' } });
await p.waitForTimeout(600); await act({ type: 'settings', freeze: 0 }); await act({ type: 'start-match' });
await p.waitForFunction(() => __infra.lab.world.operations.game.arena.lobby?.started && __infra.lab.world.operations.game.combat.d.round.phase === 'live', null, { timeout: 30000 });
const closeMenus = () => p.evaluate(() => { const U = __infra.lab.arenaUI; if (U?.teamOpen) U.teamMenu(false); U?.buy?.(false); __infra.lab.campaignUI?.close?.(); __infra.lab.enter?.(); });
await closeMenus(); await p.waitForTimeout(1200); await closeMenus();
const info = await p.evaluate(async () => { const { ARENA_MAPS } = await import('/arena-maps.js'), { ARENA } = await import('/facility-layout.js'), G = __infra.lab.world.operations.game, M = ARENA_MAPS[G.arena.map], c = __infra.camera.position, f = (x, z) => M.nav?.floorAt?.(x, z) ?? 0;
  return { map: G.arena.map, fromFile: !!M.fromFile, teams: G.combat.d.teams, carrier: G.combat.d.bomb?.carrier, me: { x: c.x, y: c.y, z: c.z }, cx: ARENA.cx, cz: ARENA.cz, A: M.sites.A, Ay: M.siteGoals?.A?.[2] ?? f(...M.sites.A), ct: M.ct[0], cty: f(...M.ct[0]), art: __infra.lab.radar.art }; });
check('a live LAN round on the CS2 Dust II map file (freeze 0): Rada and Mate T, Enemy and Enemytwo CT', info.fromFile && info.teams.rada === 't' && info.teams.mate === 't' && info.teams.enemy === 'ct' && info.teams.enemytwo === 'ct', JSON.stringify({ map: info.map, fromFile: info.fromFile, teams: info.teams, art: info.art }));
const shot = async (name, clip = 'radar') => { await closeMenus(); await p.waitForTimeout(120); const r = await p.evaluate(() => { const e = document.getElementById('gd-radar').getBoundingClientRect(); return [e.left, e.top, e.width, e.height]; }); await p.screenshot({ path: path.join(out, name + '.png'), ...(clip === 'radar' ? { clip: { x: Math.max(0, r[0] - 8), y: Math.max(0, r[1] - 8), width: r[2] + 16, height: r[3] + 30 } } : {}) }); };
const RD = () => p.evaluate(() => { const R = __infra.lab.radar; return { drawn: R.drawn, host: R.hostSpot, why: R.why, sp: Object.fromEntries((__infra.lab.lan.players || []).map(q => [q.name, q.sp])), shape: R.shape, angle: R.angle, layer: R.layer, label: R.label, bomb: { ...R.bomb, glow: undefined }, pings: R.pingsDrawn, view: R.view }; });
// park the other three out of the way: Mate at the T spawn with Rada, both CTs at the CT spawn
const me = info.me; mate.go(me.x + 3, me.y, me.z + 3); enemy.go(info.cx + info.ct[0], info.cty + 9.7, info.cz + info.ct[1]); enemy2.go(info.cx + info.ct[0] + 3, info.cty + 9.7, info.cz + info.ct[1]); await p.waitForTimeout(1500);
// ---- spotted / last known --------------------------------------------------------------------------------------------
{ const yaw = await p.evaluate(() => __infra.lab.rotation?.y ?? 0); const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
  enemy.go(me.x + fx * 30, me.y, me.z + fz * 30, yaw + Math.PI); let r = null; for (let i = 0; i < 40; i++) { await sleep(150); r = await RD(); if (r.drawn.some(o => o.k === 'enemy' && o.live)) break; }
  check('Enemy walks into view: the host marks him spotted (sp 1) and the radar draws him live (host\'s word)', r.host && r.sp.Enemy === 1 && r.drawn.some(o => o.k === 'enemy' && o.live) && r.sp.Enemytwo === 0 && !r.drawn.some(o => o.k === 'enemytwo'), JSON.stringify({ sp: r.sp, drawn: r.drawn, why: r.why }));
  await shot('radar-spotted');
  enemy.go(info.cx + info.ct[0] - 3, info.cty + 9.7, info.cz + info.ct[1]); for (let i = 0; i < 30; i++) { await sleep(100); r = await RD(); if (r.drawn.some(o => o.k === 'enemy' && o.ghost)) break; }
  check('…he leaves (to the CT spawn): CS2\'s ghost "?" at his last known spot, not where he is', r.sp.Enemy === 0 && r.drawn.some(o => o.k === 'enemy' && o.ghost && Math.hypot(o.x - (me.x + fx * 30), o.z - (me.z + fz * 30)) < 3), JSON.stringify({ sp: r.sp, drawn: r.drawn }));
  await shot('radar-last-known'); await sleep(2300); r = await RD(); check('…gone after 2 s', !r.drawn.some(o => o.k === 'enemy'), JSON.stringify(r.drawn)); }
// ---- rotate / square / Tab ----------------------------------------------------------------------------------------
{ await p.evaluate(() => { __infra.lab.rotation.y += .9; }); await p.waitForTimeout(300); let r = await RD(); await shot('radar-rotate-on'); const rot = r.angle;
  await p.evaluate(async () => { const P = await import('/gd-radar-prefs.js'); P.saveRadarPrefs({ ...P.RADAR_DEFAULT, rotate: false }); }); await p.waitForTimeout(300); r = await RD(); await shot('radar-rotate-off');
  check('"Radar Is Rotating" Yes: the map turns with the view; No: north up', Math.abs(rot) > .1 && r.angle === 0, rot + ' → ' + r.angle);
  await p.evaluate(async () => { const P = await import('/gd-radar-prefs.js'); P.saveRadarPrefs({ ...P.RADAR_DEFAULT, square: true }); }); await p.waitForTimeout(400); r = await RD(); await shot('radar-force-square');
  const sq = await p.evaluate(() => { const e = document.getElementById('gd-radar'), c = e.querySelector('.clipc'); return { w: e.clientWidth, br: getComputedStyle(c).borderRadius }; });
  check('"Force Square Shape": a square showing the whole map, north up (CS2: 290 px against the round 250)', r.shape === 'square' && r.angle === 0 && /^0/.test(sq.br), JSON.stringify(sq) + ' view ' + r.view);
  await p.evaluate(async () => { const P = await import('/gd-radar-prefs.js'); P.saveRadarPrefs({ ...P.RADAR_DEFAULT }); __infra.lab.radar.expand(true); }); await p.waitForTimeout(400); await shot('radar-tab-whole-map', 'page'); await p.evaluate(() => __infra.lab.radar.expand(false)); }
// ---- ping ---------------------------------------------------------------------------------------------------------
{ await p.evaluate(() => { __infra.lab.rotation.x = -.25; }); await p.waitForTimeout(200);
  const before = await p.evaluate(() => __infra.lab.gdPings.list.length); await p.mouse.click(640, 360, { button: 'middle' }); await p.waitForTimeout(900);
  const viaMouse = await p.evaluate(() => __infra.lab.gdPings.list.length) > before; notes.middleMouse = viaMouse;
  if (!viaMouse) await p.evaluate(() => __infra.lab.gdPings.press()); await p.waitForTimeout(900);
  const pg = await p.evaluate(() => { const L = __infra.lab.gdPings.list, el = [...document.querySelectorAll('#gd-pings .pg')].map(e => { const r = e.getBoundingClientRect(); return { x: Math.round(r.left), y: Math.round(r.top), shown: e.style.display !== 'none' }; }); return { L: L.map(o => ({ name: o.name, x: +o.x.toFixed(1), z: +o.z.toFixed(1) })), el, radar: __infra.lab.radar.pingsDrawn, tap: __tap.slice() }; });
  check('the middle mouse button (CS2\'s mouse3 → player_ping) pings', viaMouse, JSON.stringify(pg.L));
  check('the ping: a mark in the world (on screen) and CS2\'s ring on the radar', pg.L.length >= 1 && pg.el.some(e => e.shown) && pg.radar.length >= 1, JSON.stringify(pg));
  check('…UI.PlayerPing played from the imported CS2 file (gd-sounds tap)', pg.tap.length >= 1 && pg.tap[0].gain > 0, JSON.stringify(pg.tap));
  check('…the team mate gets it, the enemy never', mate.pings.length >= 1 && mate.pings[0].name === 'Rada' && enemy.pings.length === 0 && enemy2.pings.length === 0, mate.pings.length + ' / ' + enemy.pings.length);
  // (review) Mate pings too: both first pings carry n = 1 — each keeps its own pin, in the world and on the radar
  { const at = pg.L[0] || { x: me.x, z: me.z - 20 }; const st = await mate.ping({ x: at.x + 6, y: me.y - 9.7, z: at.z + 4 }); let two = null; for (let i = 0; i < 20; i++) { await sleep(150); two = await p.evaluate(() => ({ L: __infra.lab.gdPings.list.map(o => o.k + o.n), pins: [...document.querySelectorAll('#gd-pings .pg')].length, radar: __infra.lab.radar.pingsDrawn.length })); if (two.L.length >= 2 && two.pins >= 2) break; }
    check('review: a team mate\'s ping beside yours (both n = 1): two pins in the world, two rings on the radar', st === 200 && two.L.length === 2 && two.pins === 2 && two.radar === 2, JSON.stringify({ st, two })); }
  await shot('ping-world-and-radar', 'page'); await p.evaluate(() => { __infra.lab.rotation.x = 0; }); }
// ---- the bomb -----------------------------------------------------------------------------------------------------
{ let r = await RD(); const carrier = (await p.evaluate(() => __infra.lab.world.operations.game.combat.d.bomb?.carrier)); notes.carrier = carrier;
  check('the bomb carried: CS2\'s C4 beside its carrier (Terrorists see it)', !!carrier && r.bomb.carrier === carrier, JSON.stringify({ carrier, bomb: r.bomb })); await shot('bomb-carried');
  const C = carrier === 'rada' ? null : carrier === 'mate' ? mate : null;
  const actBy = a => C ? C.act({ type: 'arena', action: a }) : act(a);
  const dr = await actBy({ type: 'drop', slot: 'bomb' }); for (let i = 0; i < 30; i++) { await sleep(100); r = await RD(); if (r.bomb.dropped) break; }
  check('the bomb dropped: CS2\'s dropped-bomb ring at its spot', r.bomb.dropped, JSON.stringify({ dr, bomb: r.bomb })); await sleep(400); await shot('bomb-dropped');
  // Mate picks it up where it lies, walks (teleports) to A and plants
  const it = await p.evaluate(() => (__infra.lab.world.operations.game.combat.ground || []).find(g => g.item === 'c4'));
  if (it) { mate.go(it.x, (it.y ?? 0) + 9.7, it.z); await sleep(800); const pu = await mate.act({ type: 'arena', action: { type: 'pickup', id: it.id, walk: true } }); notes.pickup = pu?.error || 'ok'; }
  await sleep(600); const ax = info.cx + info.A[0], az = info.cz + info.A[1]; mate.go(ax, info.Ay + 9.7, az); await sleep(900);
  const pl = await mate.act({ type: 'arena', action: { type: 'plant', hold: true } }); notes.plant = pl?.error || pl?.message || 'ok';
  for (let i = 0; i < 60; i++) { await sleep(150); r = await RD(); if (r.bomb.planted) break; }
  check('the bomb planted at A (Mate, through the real actions): CS2\'s planted icon blinking in its red ring', r.bomb.planted && r.bomb.lit > 0, JSON.stringify({ notes, bomb: r.bomb }));
  await sleep(300); await shot('bomb-planted'); }
// ---- cost ---------------------------------------------------------------------------------------------------------
{ const c = await p.evaluate(async () => { const R = __infra.lab.radar, f = R.update; let t = 0, k = 0, mx = 0; R.update = function () { const a = performance.now(); f.call(R); const d = performance.now() - a; t += d; k++; if (d > mx) mx = d; }; await new Promise(r => setTimeout(r, 4000)); R.update = f; return { ms: t / Math.max(1, k), max: mx, frames: k, preset: (await import('/gd-preset.js')).gdPresetNow().name }; });
  check('the radar\'s own work per frame (update + draw, measured in the page): well under 1 ms', c.ms < 1, JSON.stringify(c)); notes.cost = c; }
// ---- Nuke: floors -------------------------------------------------------------------------------------------------
{ await act({ type: 'change-map', map: 'nuke' }); const t0 = Date.now();
  await p.waitForFunction(() => { const G = __infra.lab.world.operations.game; return G.arena?.map === 'nuke' && document.getElementById('ar-load')?.hidden !== false && __infra.lab.arenaScene?.map === 'nuke' && G.combat?.d?.round?.phase === 'live'; }, null, { timeout: 300000 }).catch(() => {});
  await closeMenus(); await p.waitForFunction(() => __infra.lab.radar.art === 'cs2', null, { timeout: 12000 }).catch(() => {}); await p.waitForTimeout(1500);   /* (CS2's picture swaps in only while the radar is hidden or between rounds — with freeze 0 the round is live at once: the built-in floor pictures may stay until the next round) */
  const nk = await p.evaluate(async () => { const { ARENA_MAPS } = await import('/arena-maps.js'), { ARENA } = await import('/facility-layout.js'), M = ARENA_MAPS.nuke, g = L => { const [x, z, gy] = M.siteGoals[L]; return [x, z, gy ?? M.nav.floorAt(x, z)]; }; return { fromFile: !!M.fromFile, B: g('B'), A: g('A'), cx: ARENA.cx, cz: ARENA.cz, art: __infra.lab.radar.art, pictures: __infra.lab.radar.pictures }; });
  notes.nukeLoad = (Date.now() - t0) + ' ms';
  const goTo = ([x, z, f]) => p.evaluate(async ([x, z, f, cx, cz]) => { __infra.lab.look(cx + x, cz + z, cx + x + 10, f + 9.7, cz + z, f + 9.7); await new Promise(r => setTimeout(r, 900)); const c = __infra.camera.position; return { x: +c.x.toFixed(1), y: +c.y.toFixed(1), z: +c.z.toFixed(1) }; }, [x, z, f, nk.cx, nk.cz]);   // (the page's own test hook, as gd-radar-e2e uses: the body placed there, the host told)
  await goTo(nk.A); mate.go(nk.cx + nk.A[0] + 2, nk.A[2] + 9.7, nk.cz + nk.A[1] + 2); await p.waitForTimeout(600); let r = await RD(); await shot('nuke-upper');
  const up = r; const cam = await goTo(nk.B); await p.waitForTimeout(600); r = await RD(); await shot('nuke-lower');
  check('Nuke (CS2 map file, CS2\'s two overview pictures): at A the upper floor; down at B the lower one, "LOWER" under the radar', nk.fromFile && nk.pictures === 2 && up.layer === null && r.layer === 'lower' && /^LOWER/.test(r.label), JSON.stringify({ nk, up: { layer: up.layer, label: up.label }, down: { layer: r.layer, label: r.label, cam } })); }
// ---- (review) a spectator sees everyone ----------------------------------------------------------------------------
{ const sw = await act({ type: 'move-spec', name: 'Rada' });   /* (the host's own move — at once; a player's own pick waits for the next round) */ let s = null; for (let i = 0; i < 30; i++) { await sleep(150); s = await p.evaluate(() => ({ team: __infra.lab.world.operations.game.combat.d.teams.rada, spec: __infra.lab.radar.specDrawn, shown: !document.getElementById('gd-radar').hidden })); if (s.team === 'spec' && s.spec >= 3) break; }
  notes.spectator = { sw: sw?.error || 'ok', ...s }; if (s.team === 'spec') await shot('radar-spectator');
  check('review: a spectator\'s radar draws all three players in CS2\'s side colours (spotted or not)', s.team === 'spec' && s.spec >= 3, JSON.stringify(notes.spectator)); }
for (const P of [mate, enemy, enemy2]) P.leave();
writeFileSync(path.join(out, 'notes.json'), JSON.stringify(notes, null, 1));
check('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
await b.close(); server.kill();
console.log(`${ok}/${n}`); console.log(ok === n ? 'PASS: gd-radar-cs2-e2e' : 'FAIL: gd-radar-cs2-e2e'); process.exit(ok === n ? 0 : 1);
