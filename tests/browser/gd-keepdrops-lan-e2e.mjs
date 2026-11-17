// keepdrops (GD 1.9.2, item 4) over LAN in real browsers, on the CS2 Dust II map file with the imported assets, muted.
// Three players: Host (T), Cee and Eve (CT); freeze 0; $16,000 to start; 120 s rounds (room for the 61 s wait, then the
// round restart by time). What CS2 competitive does with items on the ground, host-enforced, seen on every page:
//  · Cee and the host buy and drop pistols in their spawns (buying replaces the one in hand, which is tossed): the host keeps at most
//    48 items (GROUND_MAX_DEFUSE, OURS — CS2's weapon_max_before_cleanup is 0); every page has them, as meshes;
//  · Eve buys an M4A4, a flash, the Zeus and a kit, then closes her game: about 13 s later (the room's 10 s, then the
//    host's 3 s) she is dead on every page ("disconnected", no killer) and her M4A4 (its rounds), flash, Zeus and kit
//    lie where she stood — tossed as rigid bodies every page replays;
//  · nothing expires mid-round: a pistol dropped 60+ s before is still there (weapon_auto_cleanup_time 0);
//  · b15 ITEM 4 (owner rule): the next round keeps the guns, grenades and Zeus on every page (same ids, as meshes); only the
//    C4 and kits go;
//  · Low and Medium frames per second on Cee's page, looking at the pile of 48, and at the same spawn next round.
//  NOT RUN since the b15 ITEM 4 change (LAN runs deferred to after stage 5).
//   GD_MAPS_DIR=<maps> GD_ASSETS_DIR=<assets> node tests/browser/gd-keepdrops-lan-e2e.mjs <repo-root> <out-dir>
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import { mkdtempSync, mkdirSync, existsSync, writeFileSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root = '.', out = path.join(os.tmpdir(), 'gd-keepdrops-e2e')] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const MAPS = process.env.GD_MAPS_DIR || path.join(root, 'user-maps'), ASSETS = process.env.GD_ASSETS_DIR || path.join(root, 'user-assets');
if (!existsSync(path.join(MAPS, 'dust2.bsp'))) { console.log('SKIP: no Dust II map file in ' + MAPS); process.exit(0); }
const server = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'GDKEEP', HOST_KEY: 'k', GD_MAPS_DIR: MAPS, GD_ASSETS_DIR: ASSETS, CAMPAIGN_SAVE: path.join(mkdtempSync(path.join(os.tmpdir(), 'gdkeep-')), 's.json') }, stdio: ['ignore', 'pipe', 'pipe'] });
process.on('exit', () => { try { server.kill(); } catch {} });
let serr = '', slog = ''; server.stderr.on('data', d => { serr += d; }); server.stdout.on('data', d => { slog += d; });
const base = await new Promise((r, j) => { const t = setTimeout(() => j(Error('no server: ' + serr.slice(-300))), 120000); server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) { clearTimeout(t); r('http://127.0.0.1:' + m[1]); } }); });
const browsers = [], launch = () => chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--mute-audio', '--use-angle=metal'] });
let ok = 0, n = 0; const errs = [], report = { checks: [] }; const check = (name, c, d = '') => { n++; if (c) ok++; report.checks.push([c ? 'PASS' : 'FAIL', name, String(d).slice(0, 300)]); console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 300) : '')); };
async function open(who, w = 960, h = 600) { const bw = await launch(); browsers.push(bw); const p = await (await bw.newContext({ viewport: { width: w, height: h } })).newPage(); p.on('pageerror', e => errs.push(who + ': ' + e.message)); p.on('dialog', d => d.accept());
  await p.addInitScript(n => { localStorage.setItem('infra-face', 'smile'); localStorage.setItem('infra-name', n); localStorage.setItem('infra-face-name', n); localStorage.setItem('infra-player-preferences', JSON.stringify({ graphics: 'Low', gdPreset: 'Low' })); }, who);
  await p.goto(base + '/', { timeout: 120000 }); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 120000 }); await p.waitForTimeout(800); return p; }
const act = (p, a) => p.evaluate(a => __infra.lab.lan.send({ type: 'arena', action: a }), a);
const G = p => p.evaluate(() => { const g = __infra.lab.world.operations.game, d = g.combat?.d; return d && { teams: d.teams, rid: d.round?.id, phase: d.round?.phase, down: Object.fromEntries(Object.entries(g.combat.down || {}).map(([k, v]) => [k, v.weapon])), deaths: g.combat.deaths || {}, kits: { ...(d.kits || {}) }, loadout: g.arena.loadout || {}, ground: (g.combat.ground || []).map(x => ({ id: x.id, item: x.item, x: x.x, y: x.y, z: x.z, at: x.at, by: x.by, ammo: x.ammo, b: x.fly?.b, ms: x.fly?.ms })) }; });
const meshes = p => p.evaluate(() => { let n = 0; __infra.lab.arenaScene.group.traverse(o => { if (o.userData.ground && o.userData.gid) n++; }); return n; });
const hostNow = () => host.evaluate(() => Date.now());
async function fps(p, preset, ms = 4000) { await p.evaluate(g => dispatchEvent(new CustomEvent('infra-preferences', { detail: { ...JSON.parse(localStorage.getItem('infra-player-preferences') || '{}'), graphics: g, gdPreset: g } })), preset); await p.waitForTimeout(2500);
  const row = await p.evaluate(() => { const r = __infra.scene.userData.gdPreset; return r ? (r.name || r.id || Object.keys(r).slice(0, 4).join(',')) : null; });
  return { row, ...await p.evaluate(ms => new Promise(res => { const R = __infra.renderer || __infra.lab?.renderer; let f = 0, worst = 0, last = performance.now(), calls = 0; const t0 = last; const step = t => { f++; worst = Math.max(worst, t - last); last = t; if (R?.info?.render) calls = Math.max(calls, R.info.render.calls); if (t - t0 < ms) requestAnimationFrame(step); else res({ fps: +(f * 1000 / (t - t0)).toFixed(1), worstMs: +worst.toFixed(1), calls }); }; requestAnimationFrame(step); }), ms) }; }

const host = await open('Host'), cee = await open('Cee', 1920, 1080), eve = await open('Eve');
try {
  await host.evaluate(() => document.querySelector('[data-start=arena]').click()); await host.waitForTimeout(400); await host.selectOption('#ss-ar-kind', 'defuse'); await host.selectOption('#ss-ar-map', 'dust2'); await host.selectOption('#ss-ar-bots', '0');
  await host.evaluate(() => document.getElementById('ss-ar-host').click());
  await host.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.world.operations.game.combat?.d?.teams?.host, null, { timeout: 300000 });
  const code = await host.evaluate(() => __infra.lab.lan.roomCode);
  for (const [p, nm] of [[cee, 'Cee'], [eve, 'Eve']]) { await p.evaluate(() => document.querySelector('[data-start=join]').click()); await p.waitForSelector('#ss-code'); await p.fill('#ss-jname', nm); await p.fill('#ss-code', code); await p.evaluate(() => document.getElementById('ss-join').click());
    await p.waitForFunction(k => document.getElementById('ar-load')?.hidden !== false && __infra.lab.world.operations.game.combat?.d?.teams?.[k] && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), nm.toLowerCase(), { timeout: 300000 }); }
  const mi = await cee.evaluate(async () => { const { ARENA_MAPS } = await import('/arena-maps.js'), W = await import('/weapon-models.js'); return { fromFile: !!ARENA_MAPS.dust2.fromFile, m4: !!W.hasReal?.('m4'), kit: !!W.hasReal?.('kit') }; });
  check('the CS2 Dust II map file and CS2 weapon models (imported) are in use', mi.fromFile && mi.m4 && /Map from file: dust2 /.test(slog), JSON.stringify(mi) + ' · server log: ' + (/Map from file: dust2 /.test(slog) ? 'Map from file: dust2' : 'NO map file line'));
  await act(host, { type: 'team', team: 't' }); await act(cee, { type: 'team', team: 'ct' }); await act(eve, { type: 'team', team: 'ct' }); await host.waitForTimeout(800);
  await act(host, { type: 'settings', freeze: 0, rules: { start: 16000, roundS: 120 } });
  await act(host, { type: 'start-match' }); await host.waitForFunction(() => __infra.lab.world.operations.game.arena.lobby?.started && __infra.lab.world.operations.game.combat.d.round.phase === 'live', null, { timeout: 20000 });
  await Promise.all([host, cee, eve].map(p => p.evaluate(() => { if (!document.getElementById('ar-team').hidden) __infra.lab.arenaUI.teamMenu(false); })));
  let s = await G(host); const rid1 = s.rid;
  check('Host T, Cee and Eve CT; live (freeze 0)', s.teams.host === 't' && s.teams.cee === 'ct' && s.teams.eve === 'ct' && s.phase === 'live', JSON.stringify(s.teams) + ' ' + s.phase);
  // Cee and the host face a free stretch of their spawns and buy and drop pistols
  await cee.evaluate(() => { const s = __infra.lab.world.operations.game.combat.spawnTo.cee; __infra.lab.look(s.x, s.z, s.x, (s.y ?? 0) + 2, s.z - 30, (s.y ?? 0) + 9.7); }); await cee.waitForTimeout(700);
  // (in the page, back to back: the 20 s buy time with freeze 0 — Eve buys at the same time)
  await host.evaluate(() => { const s = __infra.lab.world.operations.game.combat.spawnTo.host; __infra.lab.look(s.x, s.z, s.x, (s.y ?? 0) + 2, s.z - 30, (s.y ?? 0) + 9.7); });
  const sprees = [[cee, 'usps'], [host, 'glock']].map(([p, other]) => p.evaluate(async other => { const said = {}, t0 = performance.now(); let bought = 0; for (let i = 0; i < 64; i++) { const r = await __infra.lab.lan.send({ type: 'arena', action: { type: 'loadout', secondary: i % 2 ? other : 'p250' } }); if (!r?.error) bought++; const w = String(r?.error || r?.message || JSON.stringify(r)).replace(/\d+/g, '#').slice(0, 50); said[w] = (said[w] || 0) + 1; } return { bought, said, ms: Math.round(performance.now() - t0) }; }, other));
  const eveBuys = (async () => { await eve.evaluate(() => { const s = __infra.lab.world.operations.game.combat.spawnTo.eve; __infra.lab.look(s.x, s.z, s.x + 30, (s.y ?? 0) + 9, s.z, (s.y ?? 0) + 9.7); }); const eb = [JSON.stringify(await act(eve, { type: 'loadout', primary: 'm4' })).slice(0, 60)]; if (/not in your loadout/.test(eb[0])) eb.push(JSON.stringify(await act(eve, { type: 'loadout', primary: 'm4s' })).slice(0, 60)); for (const a of [{ type: 'buy-nade', kind: 'flash' }, { type: 'buy-zeus' }, { type: 'buy-kit' }]) eb.push(JSON.stringify(await act(eve, a)).slice(0, 60)); return eb; })();
  const sp = await Promise.all(sprees), bought = sp[0].bought + sp[1].bought, said = [sp[0].said, sp[1].said], spreeMs = sp.map(x => x.ms).join(' / '); const eb = await eveBuys; console.log('  (the spree took ' + spreeMs + ' ms)');
  await host.waitForTimeout(1500); s = await G(host);
  check('Cee and the host buy ' + bought + ' pistols in a row (each buy tosses the one in hand): the host keeps 48 on the ground', bought > 48 && s.ground.length === 48, s.ground.length + ' items · ' + JSON.stringify(said) + ' · by ' + JSON.stringify(s.ground.reduce((o, x) => (o[x.by + ':' + x.item] = (o[x.by + ':' + x.item] || 0) + 1, o), {})));
  const seen = []; for (const [nm, p] of [['host', host], ['cee', cee], ['eve', eve]]) { const ok1 = await p.waitForFunction(() => (__infra.lab.world.operations.game.combat.ground || []).length === 48, null, { timeout: 6000 }).then(() => true, () => false); await p.waitForTimeout(800); seen.push(nm + ':' + ok1 + '/' + await meshes(p)); }
  check('…every page has the same 48, drawn', seen.every(x => /:true\/48$/.test(x)), seen.join(' '));
  await cee.screenshot({ path: path.join(out, '1-pile-48.jpg'), type: 'jpeg', quality: 80 });
  // Eve buys a rifle, a flash, the Zeus and a kit; then closes her game
  await host.waitForTimeout(800); s = await G(host);
  const rifle = s.loadout.eve?.primary; check('Eve buys an M4, a flash, the Zeus and a kit', /^m4s?$/.test(s.loadout.eve?.primary || '') && s.loadout.eve?.nades?.includes('flash') && !!s.loadout.eve?.zeus && s.kits.eve === true, eb.join(' | '));
  const evePos = await host.evaluate(() => { const q = (__infra.lab.lan.players || []).find(p => p.name === 'Eve'); return q?.pose ? { x: q.pose.x, z: q.pose.z } : null; }) || await eve.evaluate(() => ({ x: __infra.camera.position.x, z: __infra.camera.position.z }));
  const tLeave = Date.now(); await browsers[2].close();
  const died = await host.waitForFunction(() => __infra.lab.world.operations.game.combat.down?.eve?.weapon === 'disconnected', null, { timeout: 40000, polling: 200 }).then(() => true, () => false);
  const tDead = Date.now() - tLeave; s = await G(host);
  const mine = s.ground.filter(x => x.by === 'Eve'), m4 = mine.find(x => x.item === rifle);
  check('Eve closes her game: ' + (tDead / 1000).toFixed(1) + ' s later she is dead, "disconnected", with no killer (mp_disconnect_kills_players)', died && s.down.eve === 'disconnected' && (s.deaths.eve || 0) === 1 && !(await host.evaluate(() => Object.values(__infra.lab.world.operations.game.combat.kills || {}).some(v => v > 0))), 'deaths ' + s.deaths.eve);
  check('…her M4 (with its rounds), flash, Zeus and kit lie where she stood', !!m4 && Array.isArray(m4.ammo) && ['flash', 'zeus', 'kit'].every(i => mine.some(x => x.item === i)) && mine.every(x => !evePos || Math.hypot(x.x - evePos.x, x.z - evePos.z) < 25), JSON.stringify(mine.map(x => [x.item, evePos ? +Math.hypot(x.x - evePos.x, x.z - evePos.z).toFixed(1) : '?'])));
  check('…tossed as rigid bodies (the host\'s flight every page replays)', mine.filter(x => x.item !== 'kit').every(x => x.b !== undefined && x.ms > 0), JSON.stringify(mine.map(x => [x.item, x.b, x.ms])));
  check('…still 48 on the ground (the oldest pistols made way)', s.ground.length === 48, String(s.ground.length));
  { const v = []; for (const [nm, p] of [['host', host], ['cee', cee]]) { const a = await p.waitForFunction(ids => { const g = __infra.lab.world.operations.game, L = g.combat.ground || []; return g.combat.down?.eve?.weapon === 'disconnected' && ids.every(id => L.some(x => x.id === id)); }, mine.map(x => x.id), { timeout: 6000 }).then(() => true, () => false); await p.waitForTimeout(600); const m = await p.evaluate(ids => { const f = new Set(); __infra.lab.arenaScene.group.traverse(o => { if (ids.includes(o.userData.gid)) f.add(o.userData.gid); }); return f.size; }, mine.map(x => x.id)); v.push(nm + ':' + a + '/' + m); }
    check('…every page sees her dead and her items, drawn', v.every(x => x.endsWith(':true/' + mine.length)), v.join(' ')); }
  await cee.screenshot({ path: path.join(out, '2-eve-left.jpg'), type: 'jpeg', quality: 80 });
  // frames per second on Cee's page looking at the pile (the host's page shrunk: one machine runs both)
  await host.setViewportSize({ width: 320, height: 200 }); await cee.evaluate(() => { const s = __infra.lab.world.operations.game.combat.spawnTo.cee; __infra.lab.look(s.x, s.z, s.x, (s.y ?? 0) + 2, s.z - 30, (s.y ?? 0) + 9.7); }); await cee.waitForTimeout(700);
  report.pile = { items: (await G(cee)).ground.length, meshes: await meshes(cee), low: await fps(cee, 'Low'), medium: await fps(cee, 'Medium') };
  console.log('  Cee 1920×1080, looking at the pile (' + report.pile.items + ' items): Low ' + JSON.stringify(report.pile.low) + ' · Medium ' + JSON.stringify(report.pile.medium));
  // nothing expires mid-round: wait until the oldest pistol still lying is 61 s old
  s = await G(host); const oldest = Math.min(...s.ground.filter(x => x.by === 'Cee').map(x => x.at)); const wait = oldest + 61000 - await hostNow();
  if (wait > 0) await host.waitForTimeout(wait); s = await G(host);
  check('61 s after it was dropped, a pistol still lies there mid-round (no lifetime in Defuse: weapon_auto_cleanup_time 0)', Number.isFinite(oldest) && s.rid === rid1 && s.ground.some(x => x.at === oldest) && (await hostNow()) - oldest > 60000, s.phase + ' · ' + s.ground.length + ' items');
  // b15 ITEM 4: the next round keeps the guns, grenades and Zeus on every page; only the C4 and kits go
  const keptIds = (await G(host)).ground.filter(x => x.item !== 'c4' && x.item !== 'kit').map(x => x.id);
  await host.waitForFunction(rid => __infra.lab.world.operations.game.combat.d.round.id !== rid, rid1, { timeout: 150000, polling: 250 });
  const cl = []; for (const [nm, p] of [['host', host], ['cee', cee]]) { const a = await p.waitForFunction(rid => { const g = __infra.lab.world.operations.game; return g.combat.d.round.id !== rid && !(g.combat.ground || []).some(x => x.item === 'c4' || x.item === 'kit'); }, rid1, { timeout: 8000 }).then(() => true, () => false); await p.waitForTimeout(700);
    const gr = (await G(p)).ground, ids = gr.map(x => x.id); cl.push({ nm, a, n: gr.length, m: await meshes(p), sub: ids.every(id => keptIds.includes(id)), most: ids.length >= keptIds.length - 3 }); }
  check('the next round: the guns, grenades and Zeus still lie there on every page (same ids, as meshes); the C4 and kits are gone (owner rule, item 4)', cl.every(x => x.a && x.sub && x.most && x.m === x.n), JSON.stringify(cl) + ' kept ' + keptIds.length);
  await cee.evaluate(() => { const s = __infra.lab.world.operations.game.combat.spawnTo.cee; __infra.lab.look(s.x, s.z, s.x, (s.y ?? 0) + 2, s.z - 30, (s.y ?? 0) + 9.7); }); await cee.waitForTimeout(700);
  report.empty = { items: (await G(cee)).ground.length, low: await fps(cee, 'Low'), medium: await fps(cee, 'Medium') };
  console.log('  Cee 1920×1080, same view, next round (kept drops): Low ' + JSON.stringify(report.empty.low) + ' · Medium ' + JSON.stringify(report.empty.medium));
  check('Low and Medium hold 60 fps on Cee\'s page with the pile of 48 (≥ 57 measured, each preset in force)', report.pile.low.fps >= 57 && report.pile.medium.fps >= 57 && /low/i.test(report.pile.low.row) && /medium/i.test(report.pile.medium.row), JSON.stringify(report.pile));
  await cee.screenshot({ path: path.join(out, '3-next-round.jpg'), type: 'jpeg', quality: 80 });
} catch (e) { check('the run finished', false, e.stack || e.message); }
check('no page errors', !errs.length, errs.slice(0, 4).join(' | '));
console.log('  server: ' + (slog.split('\n').filter(l => /dust2|tris|"file"/i.test(l)).slice(0, 3).join(' | ').slice(0, 400) || '(no map line)'));
writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 1));
for (const b of browsers) await b.close().catch(() => {}); server.kill();
console.log((ok === n ? 'PASS' : 'FAIL') + ': gd-keepdrops LAN · ' + ok + '/' + n);
process.exit(ok === n ? 0 : 1);
