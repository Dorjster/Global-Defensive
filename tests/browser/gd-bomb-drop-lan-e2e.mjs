// Global Defensive (b13 BOMB) over LAN in real browsers, on the CS2 map files with the imported assets, muted: a dropped
// C4 can always be picked up by another Terrorist, as in CS2 (gd-bomb-pickup.js: the trigger box, 1 s after a drop).
// Three players: Host and Dee (T), Cee (CT); freeze time 0. On Dust II, Mirage and Inferno the carrier drops the bomb
// with G (key 5, then G — the page's own toss) at spots where it used to come to rest out of every body's 3.2-unit reach
// (at a wall's foot, in a door frame, on a step: found by the b13 sweep on the converted maps), facing that way, level,
// down or up; every page sees the same bomb lying at the same place; the other T then walks at it from where the
// dropper stood (W held) and the host gives it to him by touch — every page agrees. The CT standing on it never takes it;
// the dropper takes it straight back only after 1 s; one pick-up is by E.
//   GD_MAPS_DIR=<maps> GD_ASSETS_DIR=<assets> node tests/browser/gd-bomb-drop-lan-e2e.mjs <repo-root> <out-dir>
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import { mkdtempSync, mkdirSync, existsSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root = '.', out = path.join(os.tmpdir(), 'gd-bomb-drop-e2e')] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const MAPS = process.env.GD_MAPS_DIR || path.join(root, 'user-maps'), ASSETS = process.env.GD_ASSETS_DIR || path.join(root, 'user-assets');
const ORDER = (process.env.GD_BOMB_MAPS ? process.env.GD_BOMB_MAPS.split(',') : ['dust2', 'mirage', 'inferno']).filter(id => existsSync(path.join(MAPS, id + '.bsp')));
if (!ORDER.length) { console.log('SKIP: no CS2 map files in ' + MAPS); process.exit(0); }
// [x, z, feet y, yaw, pitch] in the map's own frame (ARENA.cx / cz added): the b13 sweep's spots (gd-plans b13/bomb/spots.txt)
// where the old reach failed, plus two plain ones (looking down at the feet; ahead along a corridor).
const SPOTS = {
  dust2: [[152.55, 13.26, 28.633, 3.6438, -.6], [-168.65, -199.27, 28.941, 4.2919, .7], [152.88, 15, 28.633, 3.6514, 0]],
  mirage: [[-192.61, -40.96, 30.788, 1.9038, 0], [-290.2, -73.6, 30.79, 1.2, 0]],
  inferno: [[319.06, 69.74, 36.638, 3.5506, -.6], [320.93, 72.3, 36.022, 3.7924, .7]],
};
const server = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'GDBOMB', HOST_KEY: 'k', GD_MAPS_DIR: MAPS, GD_ASSETS_DIR: ASSETS, CAMPAIGN_SAVE: path.join(mkdtempSync(path.join(os.tmpdir(), 'gdbomb-')), 's.json') }, stdio: ['ignore', 'pipe', 'pipe'] });
process.on('exit', () => { try { server.kill(); } catch {} });
let serr = '', slog = ''; server.stderr.on('data', d => { serr += d; }); server.stdout.on('data', d => { slog += d; });
const base = await new Promise((r, j) => { const t = setTimeout(() => j(Error('no server: ' + serr.slice(-300))), 120000); server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) { clearTimeout(t); r('http://127.0.0.1:' + m[1]); } }); });
const browsers = [], launch = () => chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--mute-audio', '--use-angle=metal'] });
let ok = 0, n = 0; const errs = []; const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 300) : '')); };
async function open(who) { const bw = await launch(); browsers.push(bw); const p = await (await bw.newContext({ viewport: { width: 960, height: 600 } })).newPage(); p.on('pageerror', e => errs.push(who + ': ' + e.message)); p.on('dialog', d => d.accept());
  await p.addInitScript(() => { globalThis.__gaps = []; let last = 0; const f = t => { const now = Date.now(); if (last && now - last > 150) { __gaps.push([now, now - last]); if (__gaps.length > 200) __gaps.shift(); } last = now; requestAnimationFrame(f); }; requestAnimationFrame(f); });   // (b13 debug: frames a page did not draw — a stall)
  await p.addInitScript(() => { const ael = EventSource.prototype.addEventListener; EventSource.prototype.addEventListener = function (t, f, o) { return ael.call(this, t, t === 'players' ? e => { try { globalThis.__roster = JSON.parse(e.data); } catch {} return f(e); } : t === 'combat' ? e => { globalThis.__cmb = (globalThis.__cmb || 0) + 1; globalThis.__cmbAt = Date.now(); return f(e); } : f, o); }; });   // (b13 debug: the host's own word on where everyone is)
  await p.addInitScript(n => { localStorage.setItem('infra-face', 'smile'); localStorage.setItem('infra-name', n); localStorage.setItem('infra-face-name', n); }, who);
  await p.goto(base + '/', { waitUntil: 'domcontentloaded', timeout: 120000 }); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 120000 }); await p.waitForTimeout(800);
  await p.evaluate(() => { const L = __infra.lab.lan, act = L.act.bind(L); globalThis.__acts = []; L.act = m => { const r = act(m); if (m?.action?.type === 'drop' || m?.action?.type === 'pickup') Promise.resolve(r).then(v => __acts.push([m.action.type, v?.error || v]), e => __acts.push([m.action.type, 'throw ' + e?.message])); return r; }; });   // (b13 review: what the host answered to a drop / pick-up)
  return p; }
const act = (p, a) => p.evaluate(a => __infra.lab.lan.send({ type: 'arena', action: a }), a);
const G = p => p.evaluate(() => { const g = __infra.lab.world.operations.game, d = g.combat?.d; return d && { map: g.arena.map, teams: d.teams, phase: d.round?.phase, carrier: d.bomb?.carrier, c4: (g.combat.ground || []).filter(x => x.item === 'c4').map(x => ({ id: x.id, x: x.x, y: x.y, z: x.z, at: x.at, ms: x.fly?.ms || 0 })) }; });
const look = (p, fx, fz, tx, ty, tz, ey) => p.evaluate(a => __infra.lab.look(...a), [fx, fz, tx, ty, tz, ey]);
const EYE = 64.0626 * 2.54 / 16.5;
// Out of the way: back on one's own spawn spot (the host's spawnTo), facing anywhere.
const park = p => p.evaluate(() => { const L = __infra.lab, k = L.lan.selfName?.toLowerCase?.() || Object.keys(L.world.operations.game.combat.spawnTo || {}).find(n => n === (localStorage.getItem('infra-name') || '').toLowerCase()), s = L.world.operations.game.combat.spawnTo?.[k]; if (s) L.look(s.x, s.z, s.x + 5, (s.y ?? 0) + 9.7, s.z, (s.y ?? 0) + 9.86); });

// The host's own word on where a page's body is (its roster pose) matches that page's camera: its pose posts get through.
// A machine running four game pages and the room stalls for seconds at times (swap, a page loading the dropped C4's
// sounds over Chrome's six connections a host); the host then still has an old spot and rightly acts on it (drops the
// bomb there, hands it back to a dropper it still sees on it) — waited out, and logged when it took long.
async function synced(k, P, ms = 15000) { const t0 = Date.now(); for (;;) { const c = await P.evaluate(() => __infra.camera.position.toArray()), q = await host.evaluate(k => { const q = (globalThis.__roster || []).find?.(q => q.name?.toLowerCase() === k); return q?.pose ? [q.pose.x, q.pose.z] : null; }, k);
  if (q && Math.hypot(q[0] - c[0], q[1] - c[2]) < 1) { if (Date.now() - t0 > 2000) console.log('  (NOTE the host saw ' + k + '\'s spot only after ' + (Date.now() - t0) + ' ms)'); return true; }
  if (Date.now() - t0 > ms) { console.log('  (NOTE the host never saw ' + k + '\'s spot in ' + ms + ' ms: ' + JSON.stringify([q, c]) + ')'); return false; } await P.waitForTimeout(150); } }
const host = await open('Host'), dee = await open('Dee'), cee = await open('Cee'), eve = await open('Eve'), pages = { host, dee, cee, eve };   // (Eve: a second CT — two T need two CT, the side rule)
await host.evaluate(() => document.querySelector('[data-start=arena]').click()); await host.waitForTimeout(400); await host.selectOption('#ss-ar-kind', 'defuse'); await host.selectOption('#ss-ar-map', ORDER[0]); await host.selectOption('#ss-ar-bots', '0');
await host.evaluate(() => document.getElementById('ss-ar-host').click());
await host.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.world.operations.game.combat?.d?.teams?.host, null, { timeout: 300000 });
const code = await host.evaluate(() => __infra.lab.lan.roomCode);
for (const [p, nm] of [[dee, 'Dee'], [cee, 'Cee'], [eve, 'Eve']]) { await p.evaluate(() => document.querySelector('[data-start=join]').click()); await p.waitForSelector('#ss-code'); await p.fill('#ss-jname', nm); await p.fill('#ss-code', code); await p.evaluate(() => document.getElementById('ss-join').click());
  await p.waitForFunction(k => document.getElementById('ar-load')?.hidden !== false && __infra.lab.world.operations.game.combat?.d?.teams?.[k] !== undefined && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), nm.toLowerCase(), { timeout: 300000 }).catch(() => {}); }
// sides in the lobby (applied at once there; with freeze 0 a pick after the start waits for the next round)
for (const [p, k, side] of [[host, 'host', 't'], [cee, 'cee', 'ct'], [eve, 'eve', 'ct'], [dee, 'dee', 't']]) for (let i = 0; i < 20 && (await G(host))?.teams?.[k] !== side; i++) { const r = await act(p, { type: 'team', team: side }); if (i === 19) console.log('  (team ' + k + ': ' + JSON.stringify(r) + ')'); await host.waitForTimeout(700); }
await act(host, { type: 'settings', freeze: 0 });
const closeMenus = () => Promise.all(Object.values(pages).map(p => p.evaluate(() => { if (!document.getElementById('ar-team').hidden) __infra.lab.arenaUI.teamMenu(false); })));
// the dropper's own bomb: not back before 1 s, back after (standing on it). Run first on each map: it is also the map's
// first drop, which loads the dropped C4's model and sound on every page (a page that stalls then keeps posting its old
// spot, and the host rightly gives the bomb back to a dropper still standing on it) — the long frame is reported.
async function ownDrop(id) { let s = await G(host); if (s.phase === 'live' && ['host', 'dee'].includes(s.carrier)) { const dk = s.carrier, D = pages[dk], c = await D.evaluate(() => __infra.camera.position.toArray());
    await look(D, c[0], c[2], c[0] + .2, c[1] - 30, c[2] - .2, c[1]); await D.waitForTimeout(300); if (await D.evaluate(() => __infra.lab.pistol.current?.id !== 'c4')) { await D.evaluate(() => __infra.lab.pistol.equip('c4')); await D.waitForTimeout(700); } const mkWait = () => host.evaluate(dk => new Promise(res => { let at = null; const t0 = Date.now(), iv = setInterval(() => { const g = __infra.lab.world.operations.game, c = (g.combat.ground || []).find(x => x.item === 'c4'); if (c) at = c.at; if (at !== null && g.combat.d.bomb.carrier === dk) { clearInterval(iv); res({ ms: Date.now() - at, seen: true }); } else if (Date.now() - t0 > 6000) { clearInterval(iv); res({ ms: -1, seen: at !== null }); } }, 5); }), dk), wait = mkWait();   // (the host's clock: from the drop's own time to the pick-up — a page's polling lag can't shorten it)
    await synced(dk, D); await closeMenus(); await D.evaluate(() => { globalThis.__lt = 0; try { new PerformanceObserver(l => { for (const e of l.getEntries()) __lt = Math.max(__lt, e.duration); }).observe({ type: 'longtask' }); } catch {} }); await D.keyboard.press('KeyG'); let r1 = await wait; if (!r1.seen && (await G(host)).carrier === dk) { console.log('  (NOTE ' + id + ': own drop never reached the host in 6 s — G once more · page longest task ' + Math.round(await D.evaluate(() => globalThis.__lt || 0)) + ' ms)'); const w2 = mkWait(); await D.keyboard.press('KeyG'); r1 = await w2; r1.retried = true; }   /* (b13 review: under machine load a page's first G can sit behind its asset fetches — the same retry the drop steps have) */ const back = r1.ms, s1 = { carrier: r1.seen ? null : dk }; let why = ''; if (back < 0) { const b = (await G(host)).c4[0]; why = ' · not back: ' + JSON.stringify({ srv: await host.evaluate(k => { const q = (globalThis.__roster || []).find?.(q => q.name?.toLowerCase() === k); return q && [q.pose?.x, q.pose?.y, q.pose?.fy, q.pose?.z, Date.now() - (q.pose?.t || 0), q.loading ? 'LOADING' : '', q.readyMap ?? '?']; }, dk), b, me: await D.evaluate(() => __infra.camera.position.toArray().map(v => +v.toFixed(2))), walk: b ? await act(D, { type: 'pickup', id: b.id, walk: true }).then(r => r?.error || r, e => 'throw ' + e?.message) : null, carrier: (await G(host)).carrier }); }
    check(`${id}: dropped at the feet, it is the dropper's again only after about a second (CS2's 1 s)`, s1.carrier === null && back >= 995 && (back < 2000 || r1.retried), back + ' ms after the drop (host clock)' + (r1.retried ? ' (G retried: the first press sat in a stalled page and the drop keeps its press time, so only "not before 1 s" is judged)' : '') + ' · the dropper page\'s longest task ' + Math.round(await D.evaluate(() => globalThis.__lt || 0)) + ' ms' + why); } }

let shot = 0;
for (const [mi, id] of ORDER.entries()) {
  if (mi === 0) { await act(host, { type: 'start-match' }); await host.waitForFunction(() => __infra.lab.world.operations.game.arena.lobby?.started, null, { timeout: 15000 }); }
  else { await act(host, { type: 'change-map', map: id }); for (const p of Object.values(pages)) await p.waitForFunction(id => __infra.lab.arenaScene?.map === id && __infra.lab.world.operations.game.arena.map === id && document.getElementById('ar-load')?.hidden !== false, id, { timeout: 300000 }); }
  for (const p of Object.values(pages)) { let up = await p.waitForFunction(() => ['live', 'freeze'].includes(__infra.lab.world.operations.game.combat.d.round.phase), null, { timeout: 45000 }).then(() => true, () => false);
    if (!up) { const ph = await Promise.all(Object.values(pages).map(q => q.evaluate(() => { const g = __infra.lab.world.operations.game; return g.arena.map + ':' + g.combat?.d?.round?.phase + ':' + !!g.arena.lobby?.started; }))); console.log('  (rounds after the map change: ' + ph.join(' ') + ')');   // (b13: a slow page / the warmup after a change — start the match again)
      if (await host.evaluate(() => __infra.lab.world.operations.game.combat.d.round.phase === 'warmup')) await act(host, { type: 'start-match' });
      await p.waitForFunction(() => ['live', 'freeze'].includes(__infra.lab.world.operations.game.combat.d.round.phase), null, { timeout: 60000 }); } }
  await closeMenus();
  for (const [p, k, side] of [[host, 'host', 't'], [cee, 'cee', 'ct'], [eve, 'eve', 'ct'], [dee, 'dee', 't']]) for (let i = 0; i < 5 && (await G(host)).teams[k] !== side; i++) { const r = await act(p, { type: 'team', team: side }); if (i === 4) console.log('  (team ' + k + ': ' + JSON.stringify(r) + ')'); await host.waitForTimeout(800); await closeMenus(); }
  await host.waitForFunction(() => __infra.lab.world.operations.game.combat.d.round.phase === 'live' && __infra.lab.world.operations.game.combat.d.bomb.carrier, null, { timeout: 30000 }).catch(() => {});
  const names = await Promise.all(Object.entries(pages).map(async ([k, p]) => [k, await p.evaluate(() => (document.getElementById('lan-name')?.value || '').trim().toLowerCase())]));
  const extra = Object.keys((await G(host))?.teams || {}).filter(k => !(k in pages)); if (extra.length) names.push(['host teams', extra.join(',')]);
  if (extra.length || names.some(([k, v]) => v && v !== k)) { check(`${id}: every page is in the match under its own name (else this map is skipped: a LAN rejoin while the map loaded, not a bomb matter)`, false, JSON.stringify(names)); continue; }
  const info = await dee.evaluate(async id => { const { ARENA_MAPS } = await import('/arena-maps.js'), { ARENA } = await import('/facility-layout.js'); const M = ARENA_MAPS[id]; return { fromFile: !!M.fromFile, cx: ARENA.cx, cz: ARENA.cz }; }, id);
  let s = await G(host); check(`${id}: the CS2 map file is in use; Host and Dee T, Cee and Eve CT; live (freeze 0)`, info.fromFile && s.teams.host === 't' && s.teams.dee === 't' && s.teams.cee === 'ct' && s.teams.eve === 'ct' && s.phase === 'live', JSON.stringify({ ...info, teams: s.teams, phase: s.phase }));
  // (after a map change a T page still loading the new map for over 3 s loses the bomb at the T spawn — the host rule for a missing carrier, arena-logic BOMB_GONE; the host walks over to take it)
  if (!['host', 'dee'].includes(s.carrier) && s.c4?.length) { const c = s.c4[0]; for (let i = 0; i < 20 && !['host', 'dee'].includes(s.carrier); i++) { await look(host, c.x + .5, c.z, c.x, c.y, c.z - 9, c.y + EYE); await host.waitForTimeout(300); s = await G(host); } }
  if (!['host', 'dee'].includes(s.carrier)) { check(`${id}: a Terrorist has the bomb`, false, String(s.carrier)); continue; }
  await ownDrop(id); await host.waitForTimeout(500);
  for (const [si, [x0, z0, fy, yaw, pitch]] of SPOTS[id].entries()) {
    s = await G(host); if (s.phase !== 'live') break; for (let i = 0; i < 20 && !['host', 'dee'].includes(s.carrier); i++) { await host.waitForTimeout(250); s = await G(host); }   // (b13 integrate: the bomb may still lie on the floor from the last step)
    if (!['host', 'dee'].includes(s.carrier)) { check(`${id} #${si + 1}: a Terrorist page carries the bomb for this step`, false, JSON.stringify({ carrier: s.carrier, c4: s.c4 })); break; }
    const dk = s.carrier, pk = dk === 'host' ? 'dee' : 'host', D = pages[dk], Pk = pages[pk];
    const x = info.cx + x0, z = info.cz + z0, ey = fy + EYE, fx = -Math.sin(yaw), fz = -Math.cos(yaw), c = Math.cos(pitch);
    await park(Pk); await park(cee); await park(eve);   // (the others out of the way)
    let b = null; for (let att = 0; att < 2; att++) {   // (one retry when the machine hitched: every page and the host stood still > 1 s — the host then rightly hands the bomb back to a dropper it still saw on it; logged)
    await look(D, x, z, x + fx * c * 30, ey + Math.sin(pitch) * 30, z + fz * c * 30, ey); await D.waitForTimeout(700);
    if (await D.evaluate(() => __infra.lab.pistol.current?.id !== 'c4')) { await D.keyboard.press('Digit5'); await D.waitForTimeout(700); } if (await D.evaluate(() => __infra.lab.pistol.current?.id !== 'c4')) { await D.evaluate(() => __infra.lab.pistol.equip('c4')); await D.waitForTimeout(700); }
    await look(D, x, z, x + fx * c * 30, ey + Math.sin(pitch) * 30, z + fz * c * 30, ey); await D.waitForTimeout(300); await synced(dk, D);
    await closeMenus(); await D.evaluate(() => { __acts.length = 0; }); await host.evaluate(dk => { clearInterval(globalThis.__rec?.iv); const R = globalThis.__rec = { log: [], last: '', t0: Date.now() }; R.iv = setInterval(() => { const g = __infra.lab.world.operations.game, c = (g.combat.ground || []).find(x => x.item === 'c4'), q = (globalThis.__roster || []).find?.(q => q.name?.toLowerCase() === dk), v = g.combat.d.bomb.carrier + '|' + (c ? c.id + '@' + c.x.toFixed(1) + ',' + c.z.toFixed(1) : '-') + '|' + (q?.pose ? q.pose.x.toFixed(0) + ',' + q.pose.z.toFixed(0) : '?'); if (v !== R.last) { R.last = v; R.log.push((Date.now() - R.t0) + 'ms ' + v); } if (R.log.length > 40) clearInterval(R.iv); }, 5); setTimeout(() => clearInterval(R.iv), 8000); }, dk);   // (b13: the host's own record of the carrier and the bomb on the ground, every 5 ms — what a failed drop really did)
    const tG = await D.evaluate(() => Date.now()); await D.keyboard.press('KeyG'); await D.waitForTimeout(150); await park(D);   // (out of its touch box: else the bomb is his again after 1 s, as in CS2)
    const dropped = await host.waitForFunction(() => (__infra.lab.world.operations.game.combat.ground || []).some(x => x.item === 'c4'), null, { timeout: 5000 }).then(() => true, () => false);
    s = await G(host); b = s.c4[0];
    const okDrop = dropped && !!b && s.carrier === null, why = JSON.stringify({ carrier: s.carrier, b, reply: await D.evaluate(() => __acts.slice()), gaps: await Promise.all(Object.entries(pages).map(async ([nm, p]) => nm + ':' + JSON.stringify(await p.evaluate(t0 => (globalThis.__gaps || []).filter(g => g[0] > t0).map(g => [g[0] - t0, g[1]]), tG)))), hostRec: await host.evaluate(() => globalThis.__rec?.log), srvPose: await host.evaluate(k => { const q = (globalThis.__roster || []).find?.(q => q.name?.toLowerCase() === k); return q?.pose && [+q.pose.x.toFixed(1), +q.pose.z.toFixed(1), +(q.pose.y || 0).toFixed(1), +(q.pose.fy ?? -1).toFixed(2), Date.now() - (globalThis.__cmbAt || 0), Date.now() - (q.pose.t || 0), q.loading ? 'LOADING' : '', q.readyMap ?? '?']; }, dk), me: [+x.toFixed(1), +z.toFixed(1)], held: await D.evaluate(() => __infra.lab.pistol.current?.id) });
    if (okDrop || att) { check(`${id} #${si + 1}: ${dk} drops the bomb with G (${pitch < 0 ? 'down' : pitch > 0 ? 'up' : 'level'})`, okDrop, (att ? 'retried · ' : '') + why); break; }
    console.log('  (NOTE ' + id + ' #' + (si + 1) + ': drop not seen on the ground — once more · ' + why.slice(0, 900) + ')'); await D.waitForTimeout(1500); if ((await G(host)).carrier !== dk) { check(`${id} #${si + 1}: ${dk} drops the bomb with G`, false, 'the bomb is not back with the dropper for a second try · ' + why); break; } }
    if (!b) continue;
    await D.waitForTimeout(400); const agree = [], seen = []; for (const [nm, p] of Object.entries(pages)) { const same = await p.waitForFunction(b => { const x = (__infra.lab.world.operations.game.combat.ground || []).find(q => q.item === 'c4'); return !!x && ((x.id === b.id && Math.hypot(x.x - b.x, x.z - b.z) < .01) || !!x.rs); }, b, { timeout: 6000, polling: 50 }).then(() => true, () => false); if (same) seen.push([nm, await p.evaluate(() => { const x = (__infra.lab.world.operations.game.combat.ground || []).find(q => q.item === 'c4'); return x ? [x.x, x.z, x.rs || 0] : null; })]); agree.push(nm + ':' + same + (same ? '' : ' ' + JSON.stringify(await p.evaluate(() => { const g = __infra.lab.world.operations.game; return [g.combat.d.bomb.carrier, (g.combat.ground || []).filter(q => q.item === 'c4').map(q => [q.id, +q.x.toFixed(2), +q.z.toFixed(2), q.rs || 0])]; }).catch(e => e.message)))); }   // (a page under load may get the snapshot a moment later)
    const rs = seen.some(q => q[1]?.[2]), one = seen.every(q => q[1] && seen[0][1] && Math.hypot(q[1][0] - seen[0][1][0], q[1][1] - seen[0][1][1]) < .01);   // (b13 integrate: a bomb that fell out of reach is put back where a T last carried it (rs, gd-bomb-pickup) — every page must then agree on that spot)
    check(`${id} #${si + 1}: every page sees the same bomb at the same place${rs ? ' (out of reach: reset to where a T last carried it)' : ''}`, agree.every(a => a.endsWith('true')) && one, agree.join(' ') + (rs ? ' · reset to ' + seen[0][1].slice(0, 2).map(v => v.toFixed(2)).join(',') : '') + ' · lies ' + [b.x - info.cx, b.z - info.cz, b.y].map(v => v.toFixed(1)).join(','));
    if (si === 0) { await look(cee, b.x + .5, b.z, b.x, b.y + 9, b.z - 20, b.y + EYE); await synced('cee', cee); await host.waitForTimeout(Math.max(1400, b.ms + 1200)); s = await G(host);
      check(`${id}: the CT standing on it never takes it`, s.carrier === null && s.c4.length === 1, String(s.carrier)); await park(cee); }
    // the dropper leaves; the other T walks at it from where the dropper stood
    await park(D); await synced(dk, D); await D.waitForTimeout(Math.max(300, b.ms + 200 - 700));
    await look(Pk, x, z, b.x, b.y + .3, b.z, ey); await Pk.waitForTimeout(250); await synced(pk, Pk);
    let got;
    if (si === 1) {   // by E, from where the dropper stood (in use range) — else walking
      const dd = Math.hypot(b.x - x, b.z - z); if (dd > 8) { await Pk.keyboard.down('KeyW'); await Pk.waitForFunction(b => { const c = __infra.camera.position; return Math.hypot(c.x - b.x, c.z - b.z) < 9 || __infra.lab.world.operations.game.combat.d.bomb.carrier; }, b, { timeout: 5000 }).catch(() => {}); await Pk.keyboard.up('KeyW'); }
      const c = await Pk.evaluate(() => __infra.camera.position.toArray()); await look(Pk, c[0], c[2], b.x, b.y + .3, b.z, c[1]); await Pk.waitForTimeout(300); await Pk.keyboard.press('KeyE');
    } else await Pk.keyboard.down('KeyW');
    got = await host.waitForFunction(k => __infra.lab.world.operations.game.combat.d.bomb.carrier === k, pk, { timeout: 8000, polling: 50 }).then(() => true, () => false); await Pk.keyboard.up('KeyW');
    await Pk.waitForTimeout(300); const all = []; for (const [nm, p] of Object.entries(pages)) { const same = await p.waitForFunction(k => { const g = __infra.lab.world.operations.game; return g.combat.d.bomb.carrier === k && !(g.combat.ground || []).some(q => q.item === 'c4'); }, pk, { timeout: 8000, polling: 50 }).then(() => true, () => false); all.push(nm + ':' + same); }
    check(`${id} #${si + 1}: ${pk} ${si === 1 ? 'presses E on it' : 'walks at it'} and has the bomb — every page agrees`, got && all.every(a => a.endsWith('true')), all.join(' ') + ' · ' + JSON.stringify(await Pk.evaluate(() => __infra.camera.position.toArray().map(v => +v.toFixed(1)))));
    if (shot++ < 3 || !got) await Pk.screenshot({ path: path.join(out, `${id}-${si + 1}-${got ? 'picked' : 'MISSED'}.jpg`), type: 'jpeg', quality: 80 });
  }
}
check('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
check('the host logged the CS2 maps (file, millions of triangles)', /file|tris|CS2/i.test(slog), slog.split('\n').filter(l => /map|tris/i.test(l)).slice(0, 3).join(' | '));
console.log(ok + '/' + n); for (const bw of browsers) await bw.close().catch(() => {}); server.kill(); process.exit(ok === n ? 0 : 1);
