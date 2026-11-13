// Global Defensive · the C4's blast hurting players over LAN, end to end, in two MUTED browsers (b9): the host (T) and a
// guest (CT) in a real Defuse round run by lan/room.mjs. The host plants on site B and stays on the bomb; the guest stands
// at a CT spawn ~1850 HU away, looking at the site, and the 40 s fuse runs out. Checked on the screens, not in Node:
//   · the guest's HUD HP number drops when the wave front reaches him (host clock: arriveAt(boom.at, d) — the front
//     225 + 2100 t HU), by CS2's blast damage for that distance (gd-c4-blast.js c4Damage), the same on both pages;
//   · CS2's damage arc lights toward the bomb (he faces it: the top segment, as the recording at 7.70–7.85 s);
//   · the kill feed's row for the host: the C4 icon and the victim only (no attacker name), on both pages;
//   · the host (on the bomb) dies: "You were killed by the C4 explosion" death panel and the red screen;
//   · no page errors.
// Screenshots: guest-arrival.png (HP dropped, arc), guest-after.png, host-death-0.3s.png, host-red-1.5s.png,
// host-panel-3s.png; compare-rec.png beside the recording's death-7.9s.png / death-panel-9.6s.png when given.
//   node tests/browser/gd-c4-damage-e2e.mjs <repo-root> <out-dir> [map=dust2] [recording frames dir]
import { chromium } from 'playwright-core'; import { spawn, spawnSync } from 'node:child_process'; import { mkdtempSync, mkdirSync, writeFileSync, existsSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root = '.', out = path.join(os.tmpdir(), 'gd-c4-damage'), MAP = 'dust2', REC = ''] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const server = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'C4DMG1', HOST_KEY: 'k', CAMPAIGN_SAVE: path.join(mkdtempSync(path.join(os.tmpdir(), 'c4d-')), 's.json') }, stdio: ['ignore', 'pipe', 'pipe'] });
process.on('exit', () => { try { server.kill(); } catch {} });
let serr = ''; server.stderr.on('data', d => { serr += d; });
const base = await new Promise((r, j) => { const t = setTimeout(() => j(Error('no server: ' + serr.slice(-300))), 120000); server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) { clearTimeout(t); r('http://127.0.0.1:' + m[1]); } }); });
const browsers = [], launch = () => chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--mute-audio', '--use-angle=metal'] });
let ok = 0, n = 0; const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 400) : '')); }; const errs = [], report = {};
async function open(who) { const bw = await launch(); browsers.push(bw); const p = await (await bw.newContext({ viewport: { width: 1340, height: 754 } })).newPage(); p.on('pageerror', e => errs.push(who + ': ' + e.message)); p.on('dialog', d => d.accept());
  await p.addInitScript(n => { localStorage.setItem('infra-face', 'smile'); localStorage.setItem('infra-name', n); localStorage.setItem('infra-face-name', n); }, who);
  await p.goto(base + '/', { timeout: 180000, waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 180000 }); await p.waitForTimeout(1200); return p; }
// A watcher in the page: from now on, every frame, the first host-clock moment the HUD's HP number changed, the damage
// arc's lit segments, the kill feed's rows, the death panel and the red layer.
const watch = p => p.evaluate(async () => { const { hostNow } = await import('/host-clock.js'); const W = globalThis.__w = { hp0: null, hpAt: null, hp: null, arcs: [], arcAt: null, red: 0, redAt: null, dpAt: null, dpText: '' };
  const tick = () => { const now = hostNow(), t = document.querySelector('#gd-hp .hp .num')?.textContent, v = t != null ? +t : null; if (W.hp0 === null) W.hp0 = v; else if (v !== null && v !== W.hp0 && W.hpAt === null) { W.hpAt = now; W.hp = v; }
    const lit = [...document.querySelectorAll('.gd-da i')].map((e, k) => /\b[ab]\b/.test(e.className.replace(/^s\d\s*/, '')) ? k : -1).filter(k => k >= 0); if (lit.length && W.arcAt === null && W.hpAt !== null) { W.arcAt = now; W.arcs = lit; }
    const rl = document.getElementById('gd-c4-red'), r = rl && rl.style.opacity !== '0' ? +(rl.dataset.a ?? rl.style.opacity ?? 0) : 0;   /* (the layer's red alpha — redAlpha — on data-a; its colour is the blend) */ if (r > W.red) W.red = r; if (r > 0 && W.redAt === null) W.redAt = now; if (W.redAt !== null && (!W.tl || now - W.tl.at > 250)) { const el = document.getElementById('gd-c4-red'); (W.trace ??= []).push([Math.round(now - W.redAt), r, el ? el.style.background : 'none', +(document.getElementById('gd-dc-tint')?.style.opacity || 0)]); W.tl = { at: now }; }
    const dp = document.getElementById('gd-dp'); if (dp && !dp.hidden && getComputedStyle(dp).display !== 'none' && +getComputedStyle(dp).opacity > 0 && dp.textContent.trim() && W.dpAt === null) { W.dpAt = now; W.dpText = dp.textContent.replace(/\s+/g, ' ').trim(); }
    requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
const W = p => p.evaluate(() => globalThis.__w);
const state = p => p.evaluate(() => { const C = __infra.lab.world.operations.game.combat, r = C?.d?.round; return { hp: C?.hp || {}, down: C?.down || {}, feed: C?.feed || [], phase: r?.phase, reason: r?.reason, winner: r?.winner, planted: r?.planted || null, boom: r?.boom ? { x: r.boom.x, y: r.boom.y, z: r.boom.z, at: r.boom.at, D: r.boom.D } : null, armor: C?.armor || {}, hx: C?.hx || {}, hxr: C?.hxr || {} }; });
const feedRows = p => p.evaluate(() => [...document.querySelectorAll('#ar-feed p')].map(e => ({ a: e.querySelector('.a')?.textContent ?? null, text: e.textContent.replace(/\s+/g, ' ').trim(), icon: !!e.querySelector('svg,img,i,canvas') })));
try {
  const host = await open('Host'), guest = await open('Guest');
  await host.evaluate(() => document.querySelector('[data-start=arena]').click()); await host.waitForTimeout(400); await host.selectOption('#ss-ar-kind', 'defuse'); await host.selectOption('#ss-ar-map', MAP); await host.selectOption('#ss-ar-bots', '0');
  await host.evaluate(() => document.getElementById('ss-ar-host').click());
  await host.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.world.operations.game.combat?.d?.teams?.host, null, { timeout: 180000 });
  const code = await host.evaluate(() => __infra.lab.lan.roomCode);
  await guest.waitForSelector('[data-start=join]', { timeout: 120000 }); await guest.evaluate(() => document.querySelector('[data-start=join]').click()); await guest.waitForSelector('#ss-code', { timeout: 120000 }).catch(async e => { await guest.screenshot({ path: path.join(out, 'guest-join-fail.png') }); throw e; }); await guest.fill('#ss-jname', 'Guest'); await guest.fill('#ss-code', code); await guest.evaluate(() => document.getElementById('ss-join').click());
  await guest.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.world.operations.game.combat?.d?.teams?.guest && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), null, { timeout: 240000 });
  // (CS2's team pick: everyone joins as a spectator and picks a side)
  for (const [pg, side, nm] of [[host, 't', 'host'], [guest, 'ct', 'guest']]) { for (let k = 0; k < 5; k++) { await pg.evaluate(s => __infra.lab.lan.act({ type: 'arena', action: { type: 'team', team: s } }), side).catch(() => {}); await pg.waitForTimeout(800); if (await pg.evaluate(k => __infra.lab.world.operations.game.combat.d.teams[k], nm) === side) break; } await pg.evaluate(() => __infra.lab.arenaUI?.teamMenu?.(false)).catch(() => {}); }
  for (let k = 0; k < 20; k++) { const r = await host.evaluate(async () => { try { return String(await __infra.lab.lan.act({ type: 'arena', action: { type: 'start-match' } })); } catch (e) { return 'ERR ' + e.message; } }); if (await host.evaluate(() => !!__infra.lab.world.operations.game.arena.lobby?.started)) break; console.log('start-match:', r, JSON.stringify(await host.evaluate(() => __infra.lab.world.operations.game.combat?.d?.teams))); await host.waitForTimeout(3000); } await host.waitForFunction(() => __infra.lab.world.operations.game.arena.lobby?.started, null, { timeout: 30000 }).catch(async e => { console.log('lobby', JSON.stringify(await host.evaluate(() => ({ lobby: __infra.lab.world.operations.game.arena.lobby, phase: __infra.lab.world.operations.game.combat?.d?.round?.phase })))); throw e; });
  const teams = await host.evaluate(() => __infra.lab.world.operations.game.combat.d.teams); check('Host is T (carries the bomb), the guest CT', teams.host === 't' && teams.guest === 'ct', JSON.stringify(teams));
  await host.waitForFunction(() => __infra.lab.world.operations.game.combat.d.round.phase === 'live', null, { timeout: 120000 });
  // The host plants on B (key 5 + held click), then stays on the bomb.
  const P = await host.evaluate(async MAP => { const { ARENA } = await import('./facility-layout.js'), { ARENA_MAPS } = await import('./arena-maps.js'), M = ARENA_MAPS[MAP], [bx, bz] = M.sites.B, [sx, sz] = M.sites.A;
    const site = { x: ARENA.cx + bx, z: ARENA.cz + bz }, { HU } = await import('./gd-c4-blast.js'); let best = null;
    for (const sp of M.ct) { const d = Math.hypot(sp[0] - bx, sp[1] - bz) / HU; if (d > 1600 && d < 2100 && (!best || Math.abs(d - 1850) < Math.abs(best.d - 1850))) best = { x: ARENA.cx + sp[0], z: ARENA.cz + sp[1], d }; }
    return { site, spot: best }; }, MAP);
  check('a CT spawn 1600–2100 HU from site B for the guest', !!P.spot, JSON.stringify(P));
  for (let k = 0; k < 4; k++) { const ph = (await state(host)).phase; if (ph === 'planted') break;
    await host.evaluate(s => { __infra.lab.enter(); __infra.camera.position.x = s.x; __infra.camera.position.z = s.z; }, P.site); await host.waitForTimeout(700);
    await host.keyboard.press('Digit5'); await host.waitForTimeout(800); await host.mouse.move(670, 377); await host.mouse.down(); await host.waitForTimeout(3800); await host.mouse.up(); await host.waitForTimeout(700); }
  let H = await state(host); check('the host planted the bomb on B', H.phase === 'planted' && !!H.planted, JSON.stringify({ phase: H.phase, planted: H.planted }));
  // The guest at that CT spawn, looking at the bomb (level), as the recording.
  const bomb = H.planted; await guest.evaluate(([s, b]) => { __infra.lab.look(s.x, s.z, b.x, (b.y || 0) + 9.7, b.z); }, [P.spot, bomb]); await guest.waitForTimeout(1500);
  await guest.evaluate(b => { const c = __infra.camera; __infra.lab.look(c.position.x, c.position.z, b.x, c.position.y, b.z, c.position.y); }, bomb);
  await watch(guest); await watch(host);
  const ex = bomb.explodeAt; report.explodeAt = ex;
  const left = await host.evaluate(async at => { const { hostNow } = await import('/host-clock.js'); return at - hostNow(); }, ex); check('the 40 s fuse is running', left > 5000 && left <= 40500, left);
  await host.waitForTimeout(Math.max(0, left - 1500)); await guest.evaluate(b => { const c = __infra.camera; __infra.lab.look(c.position.x, c.position.z, b.x, c.position.y, b.z, c.position.y); }, bomb);
  const gEye = await guest.evaluate(() => { const c = __infra.camera.position; return { x: c.x, y: c.y, z: c.z }; }); report.guestEye = gEye;
  // The blast: shots as it happens.
  await guest.waitForFunction(() => globalThis.__w?.hpAt !== null, null, { timeout: 8000, polling: 16 }).catch(() => {});
  await guest.screenshot({ path: path.join(out, 'guest-arrival.png') });
  const hostT0 = Date.now(); await host.screenshot({ path: path.join(out, 'host-death-0.3s.png') });
  await guest.waitForTimeout(500); await guest.screenshot({ path: path.join(out, 'guest-after.png') });
  await host.waitForTimeout(Math.max(0, 1500 - (Date.now() - hostT0))); await host.screenshot({ path: path.join(out, 'host-red-1.5s.png') });
  await host.waitForTimeout(1500); await host.screenshot({ path: path.join(out, 'host-panel-3s.png') });
  const gw = await W(guest), hw = await W(host), G = await state(guest); H = await state(host); report.guest = gw; report.host = hw; report.boom = H.boom;
  check('the bomb went off: Terrorists win (reason bomb), r.boom on both pages', H.phase === 'over' && H.reason === 'bomb' && !!H.boom && !!G.boom && G.boom.at === H.boom.at, JSON.stringify({ h: [H.phase, H.reason, H.boom?.at], g: G.boom?.at }));
  const { c4Damage, bodyDistHU, arriveAt, RED } = await import(path.resolve(root, 'dist/gd-c4-blast.js')), { hitDamage } = await import(path.resolve(root, 'dist/weapons-data.js'));
  const d = bodyDistHU(H.boom, gEye.x, gEye.y - 9.7, gEye.z), want = c4Damage(d, H.armor?.guest || null, H.boom.D, hitDamage).hp, arrive = arriveAt(H.boom.at, d); report.expect = { d, want, arrive };
  check(`the guest (${d.toFixed(0)} HU) is hurt, not killed: CS2's ${want} damage`, want > 0 && want < 100 && !G.down?.guest, JSON.stringify({ d, want }));
  check('the guest\'s HUD HP number dropped to the host\'s number', gw.hp !== null && gw.hp === H.hp.guest && gw.hp === G.hp.guest, JSON.stringify({ hud: gw.hp, hostPage: H.hp.guest, guestPage: G.hp.guest }));
  check('…by the blast\'s damage for his distance (±2: his body as the room saw it)', Math.abs((100 - gw.hp) - want) <= 2, `${100 - gw.hp} vs ${want}`);
  check('…when the wave front reached him (host clock, within one host tick + the state\'s trip)', gw.hpAt !== null && gw.hpAt - arrive >= -30 && gw.hpAt - arrive <= 400, `hud at ${gw.hpAt - H.boom.at} ms after the blast, front at ${(arrive - H.boom.at).toFixed(0)} ms`);
  check('CS2\'s damage arc lit toward the bomb (he faces it: the top segment)', gw.arcs.includes(0) && !gw.arcs.includes(2), JSON.stringify({ arcs: gw.arcs, hxr: G.hxr?.guest }));
  const hRow = H.feed.find(f => f.target === 'Host' && f.wid === 'c4'); check('the host (on the bomb) died to it: no killer, no kill credited', !!H.down?.host && H.down.host.wid === 'c4' && !!hRow && hRow.world === 1 && !(H.feed.some(f => f.wid === 'c4' && f.by !== '#C4')), JSON.stringify({ down: H.down?.host, row: hRow }));
  for (const [who, pg] of [['host', host], ['guest', guest]]) { const rows = await feedRows(pg), r = rows.find(x => /Host/.test(x.text) && x.a === ''); report['feed_' + who] = rows; check(`kill feed on the ${who}'s screen: the C4 icon and the victim only`, !!r && r.icon && !/C4/.test(r.a || ''), JSON.stringify(rows)); }
  check('the host\'s death panel: "killed by the C4 explosion"', /C4 explosion/i.test(hw.dpText), hw.dpText || '(no panel)');
  check('the host\'s red screen came up (CS2\'s explosion_screen_c4_red)', hw.redAt !== null && hw.red >= RED.a * RED.scale * .9, JSON.stringify({ red: hw.red, full: RED.a * RED.scale, at: hw.redAt && hw.redAt - H.boom.at }));
  const late = (hw.trace || []).filter(x => x[0] > 3000 && x[0] < 6000); check('…and stays red after the death cam\'s own tint is gone (3–6 s: the recording is red to 9 s)', late.length > 3 && late.every(x => x[1] >= RED.a * RED.scale * .9), JSON.stringify(late.slice(0, 4)));
  check('the guest (alive) got no red screen', !(gw.red > 0), gw.red);
  check('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  // Side by side with the recording (its frames dir given): our host's death / red / panel beside CS2's.
  if (REC && existsSync(path.join(REC, 'death-7.9s.png'))) { const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', path.join(out, 'guest-arrival.png'), '-i', path.join(REC, 'death-7.9s.png'), '-i', path.join(out, 'host-panel-3s.png'), '-i', path.join(REC, 'death-panel-9.6s.png'),
    '-filter_complex', '[0]scale=670:-2[a];[1]scale=670:-2[b];[2]scale=670:-2[c];[3]scale=670:-2[d];[a][b]hstack[t];[c][d]hstack[u];[t][u]vstack', path.join(out, 'compare-rec.png')]); report.compare = r.status === 0; }
} catch (e) { check('ran', false, e.stack || e.message); }
writeFileSync(path.join(out, 'c4-damage-report.json'), JSON.stringify({ ...report, errs }, null, 1));
console.log(`${ok === n ? 'PASS' : 'FAIL'}: gd-c4-damage-e2e · ${ok}/${n} → ${out}`);
for (const bw of browsers) await bw.close(); server.kill(); process.exit(ok === n ? 0 : 1);
