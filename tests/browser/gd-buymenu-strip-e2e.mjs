// Global Defensive (b11 buy) in a real browser, on the CS2 map file with the imported look: the buy menu greys out what you
// can't afford LIVE (money going down on a buy, back up on a refund — the same tile nodes, CS2's cant-buy look), and the
// Dropped Weapons strip EQUIPS what you click: solo (buy an AK, drop it, open the menu, click it in the strip → in your
// hands) and over LAN (two browsers on one T side: the host buys and drops a Desert Eagle, the guest takes it from his
// strip; the room — the authority — gives it to him, both pages agree).
//   GD_MAPS_DIR=<maps> GD_ASSETS_DIR=<assets> node tests/browser/gd-buymenu-strip-e2e.mjs <repo-root> <out-dir>
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import { mkdtempSync, mkdirSync, existsSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root = '.', out = path.join(os.tmpdir(), 'gd-buymenu-strip-e2e')] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const MAPS = process.env.GD_MAPS_DIR || path.join(root, 'user-maps'), ASSETS = process.env.GD_ASSETS_DIR || path.join(root, 'user-assets');
if (!existsSync(path.join(MAPS, 'dust2.bsp'))) { console.log('SKIP: no Dust II map file in ' + MAPS); process.exit(0); }
const servers = []; process.on('exit', () => { for (const s of servers) try { s.kill(); } catch {} });
// One room per part (the solo match leaves its room in the arena: a fresh room for the LAN host's start screen).
async function startServer(code) { const server = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: code, HOST_KEY: 'k', GD_MAPS_DIR: MAPS, GD_ASSETS_DIR: ASSETS, CAMPAIGN_SAVE: path.join(mkdtempSync(path.join(os.tmpdir(), 'gdbs-')), 's.json') }, stdio: ['ignore', 'pipe', 'pipe'] }); servers.push(server);
  let serr = ''; server.stderr.on('data', d => { serr += d; });
  return new Promise((r, j) => { const t = setTimeout(() => j(Error('no server: ' + serr.slice(-300))), 120000); server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) { clearTimeout(t); r('http://127.0.0.1:' + m[1]); } }); }); }
let base = await startServer('GDBS01');
const browsers = [], launch = () => chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--mute-audio', '--use-angle=metal'] });
let ok = 0, n = 0; const errs = []; const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 300) : '')); };
async function open(who) { const bw = await launch(); browsers.push(bw); const p = await (await bw.newContext({ viewport: { width: 1280, height: 800 } })).newPage(); p.on('pageerror', e => errs.push(who + ': ' + e.message)); p.on('dialog', d => d.accept());
  await p.addInitScript(n => { localStorage.setItem('infra-face', 'smile'); localStorage.setItem('infra-name', n); localStorage.setItem('infra-face-name', n); }, who);
  await p.goto(base + '/', { timeout: 120000 }); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 120000 }); await p.waitForTimeout(1000); return p; }
const act = (p, a) => p.evaluate(a => __infra.lab.lan.send({ type: 'arena', action: a }), a);
const mapInfo = p => p.evaluate(async () => { const { ARENA_MAPS } = await import('/arena-maps.js'); const M = ARENA_MAPS.dust2; let tris = 0, file = false; __infra.scene.traverse(o => { if (o.userData?.cs2Render) file = true; if (o.isMesh && o.geometry?.index) tris += o.geometry.index.count / 3; }); return { fromFile: !!M.fromFile, look: file, tris: Math.round(tris) }; });
const me = p => p.evaluate(() => { const g = __infra.lab.world.operations.game, k = __infra.lab.lan.name?.toLowerCase?.() || Object.keys(g.combat.d.teams)[0]; return k; });
const state = (p, k) => p.evaluate(k => { const g = __infra.lab.world.operations.game, d = g.combat.d, l = g.arena.loadout?.[k] || {}; return { phase: d.round.phase, team: d.teams[k], money: d.money[k], primary: l.primary || null, secondary: l.secondary || null, hand: __infra.lab.pistol.current?.id ?? __infra.lab.pistol.current, ground: (g.combat.ground || []).map(x => ({ id: x.id, item: x.item })) }; }, k);
// A tile's look as drawn (computed style), and whether its price node is the same node as before (window.__pr[id]).
const tileLook = (p, id) => p.evaluate(id => { const c = document.querySelector(`#ar-buy .card[data-card="${id}"]`); if (!c) return null; const t = c.querySelector('.tile'), pr = c.querySelector('.pr'), nm = c.querySelector('.nm'), ic = c.querySelector('.ic,.pic');
  return { cls: c.className, bg: getComputedStyle(t).backgroundColor, bgImg: getComputedStyle(t).backgroundImage !== 'none', pr: getComputedStyle(pr).color, nm: getComputedStyle(nm).color, ic: ic ? (ic.classList.contains('ic') ? getComputedStyle(ic).backgroundColor : getComputedStyle(ic).filter) : '', same: (globalThis.__pr ??= {})[id] ? __pr[id] === pr : (__pr[id] = pr, 'first') }; }, id);

// ── Solo: live grey-out, then buy → drop → equip from the strip ──
const PART = process.env.GD_BS_PART || 'all';   // ('solo' / 'lan': one part only)
if (PART !== 'lan') { const p = await open('Darja'); const K = 'darja';
  await p.evaluate(() => document.querySelector('[data-start=arena]').click()); await p.waitForTimeout(400);
  await p.selectOption('#ss-ar-kind', 'defuse'); await p.selectOption('#ss-ar-map', 'dust2'); await p.selectOption('#ss-ar-bots', '0'); await p.evaluate(() => document.getElementById('ss-ar-solo').click());
  await p.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.arenaScene?.inArena(__infra.camera.position.z) && __infra.lab.world.operations.game.combat?.d?.teams?.darja, null, { timeout: 300000 });
  const mi = await mapInfo(p); check('solo: the CS2 Dust II map file and its imported look are in use', mi.fromFile && mi.look && mi.tris > 1e6, JSON.stringify(mi));
  await act(p, { type: 'settings', rules: { start: 3000 } }); const at0 = await p.evaluate(() => __infra.lab.world.operations.game.combat.d.round.at); await act(p, { type: 'restart' });
  await p.waitForFunction(at => { const d = __infra.lab.world.operations.game.combat?.d; return d?.round && d.round.at !== at && d.money?.darja === 3000 && d.round.phase === 'freeze'; }, at0, { timeout: 20000 }); await p.waitForTimeout(800);
  if ((await state(p, K)).team !== 't') { await act(p, { type: 'team', team: 't' }); await p.waitForFunction(() => __infra.lab.world.operations.game.combat.d.teams.darja === 't', null, { timeout: 8000 }).catch(() => {}); }   // (a solo match opens on the side picker)
  await p.evaluate(() => { __infra.lab.arenaUI.teamMenu(false); __infra.lab.enter?.(); }); await p.waitForTimeout(1200);
  const T = (await state(p, K)).team, RIFLE = T === 'ct' ? 'm4s' : 'ak';
  await p.evaluate(() => __infra.lab.arenaUI.buy(true)); await p.waitForTimeout(400);
  let L = await tileLook(p, RIFLE); check(`$3000: the ${RIFLE} tile ($2700+) is affordable — normal look`, L && !/poor|no/.test(L.cls) && L.bgImg && L.pr !== 'rgb(128, 128, 128)', JSON.stringify(L));
  const awp = await tileLook(p, 'sniper'); check('$3000: the AWP ($4750) is greyed out (CS2 cant-buy look: dark tile, grey icon, grey name and price)', awp && /poor/.test(awp.cls) && /rgba\(43, 43, 43, 0\.89/.test(awp.bg) && awp.pr === 'rgb(128, 128, 128)' && awp.nm === 'rgb(128, 128, 128)' && (awp.ic === 'rgb(64, 64, 64)' || /brightness\(0\)/.test(awp.ic)), JSON.stringify(awp));
  await p.screenshot({ path: path.join(out, 'solo-3000.jpg'), type: 'jpeg', quality: 85 });
  // Buy Kevlar + Helmet ($1000): $2000 left — the rifle greys out at once, the same nodes (no redraw of the tile).
  await p.click('#ar-buy [data-pick="helmet"]'); await p.waitForFunction(() => __infra.lab.world.operations.game.combat.d.money.darja === 2000, null, { timeout: 5000 }).catch(() => {}); await p.waitForTimeout(500);
  L = await tileLook(p, RIFLE); check(`after buying Kevlar + Helmet ($2000 left), with the menu open: the ${RIFLE} greys out live`, L && /poor/.test(L.cls) && /rgba\(43, 43, 43, 0\.89/.test(L.bg) && L.pr === 'rgb(128, 128, 128)', JSON.stringify(L));
  check('…the same tile nodes (updated in place: CS2\'s price transition can play)', L?.same === true, String(L?.same));
  await p.screenshot({ path: path.join(out, 'solo-2000-greyed.jpg'), type: 'jpeg', quality: 85 });
  // Refund it: $3000 again — the rifle comes back.
  await p.click('#ar-buy [data-sell="helmet"]'); await p.waitForFunction(() => __infra.lab.world.operations.game.combat.d.money.darja === 3000, null, { timeout: 5000 }).catch(() => {}); await p.waitForTimeout(600);
  L = await tileLook(p, RIFLE); check(`after the refund ($3000): the ${RIFLE} is buyable again, live`, L && !/poor/.test(L.cls) && L.bgImg && L.pr !== 'rgb(128, 128, 128)' && L.same === true, JSON.stringify(L));
  // Click on a greyed tile: CS2's banner "Need $X more", nothing bought.
  await p.click('#ar-buy [data-pick="sniper"]'); await p.waitForTimeout(300);
  check('clicking the greyed AWP: the banner says "Need $1750 more", nothing bought', await p.evaluate(() => /Need \$1750 more/.test(document.querySelector('#ar-buy .bm-fail').textContent) && __infra.lab.world.operations.game.combat.d.money.darja === 3000));
  // Buy the rifle, close, drop it (G), reopen: it is in the strip — click it: back in your hands.
  await p.click(`#ar-buy [data-pick="${RIFLE}"]`); await p.waitForFunction(r => __infra.lab.world.operations.game.arena.loadout?.darja?.primary === r, RIFLE, { timeout: 5000 }).catch(() => {});
  let s = await state(p, K); check(`bought the ${RIFLE}`, s.primary === RIFLE && s.money === 300, JSON.stringify(s));
  await p.evaluate(() => __infra.lab.arenaUI.buy(false)); await p.waitForTimeout(300);
  await p.evaluate(r => __infra.lab.arenaUI.equip ? __infra.lab.arenaUI.equip(r) : null, RIFLE); await p.waitForTimeout(300);
  await p.evaluate(() => __infra.lab.arenaUI.drop()); await p.waitForTimeout(2600);
  s = await state(p, K); const lying = s.ground.find(x => x.item === RIFLE);
  check(`dropped (G): the ${RIFLE} lies on the ground, out of your hands`, !!lying && s.primary === null, JSON.stringify(s));
  const dist = await p.evaluate(id => { const it = __infra.lab.world.operations.game.combat.ground.find(x => x.id === id), c = __infra.camera.position; return it ? Math.hypot(it.x - c.x, it.z - c.z) : -1; }, lying?.id);
  await p.evaluate(() => __infra.lab.arenaUI.buy(true)); await p.waitForTimeout(700);
  const pill = await p.evaluate(() => [...document.querySelectorAll('#ar-buy .gw:not(.gone)')].map(b => ({ k: b.dataset.gw, t: b.textContent, tip: b.title })));
  check('the menu\'s Dropped Weapons strip lists it', pill.some(x => x.k.startsWith(RIFLE + '|')), JSON.stringify(pill) + ' · ' + dist.toFixed(1) + ' units away');
  check('…its hint says "Click to pick up"', pill.some(x => x.k.startsWith(RIFLE + '|') && /Click to pick up/.test(x.tip)), JSON.stringify(pill));
  await p.screenshot({ path: path.join(out, 'solo-strip.jpg'), type: 'jpeg', quality: 85 });
  await p.click(`#ar-buy .gw[data-gw^="${RIFLE}|"]`); await p.waitForFunction(r => __infra.lab.world.operations.game.arena.loadout?.darja?.primary === r, RIFLE, { timeout: 5000 }).catch(() => {}); await p.waitForTimeout(400);
  s = await state(p, K); check(`clicked in the strip: the ${RIFLE} is yours again and in your hands, free, off the ground`, s.primary === RIFLE && s.hand === RIFLE && s.money === 300 && !s.ground.some(x => x.id === lying?.id), JSON.stringify(s));
  check('…and the menu stays open (CS2: the strip is part of the menu)', await p.evaluate(() => !document.getElementById('ar-buy').hidden));
  await p.waitForTimeout(500); check('…the pill turns into a ghost / leaves the strip', await p.evaluate(r => ![...document.querySelectorAll('#ar-buy .gw:not(.gone)')].some(b => b.dataset.gw.startsWith(r + '|')), RIFLE));
  await p.screenshot({ path: path.join(out, 'solo-strip-taken.jpg'), type: 'jpeg', quality: 85 });
  await p.context().browser().close(); browsers.length = 0;
}

// ── LAN: host and guest on the T side; the host buys and drops a Desert Eagle, the guest takes it from his strip ──
if (PART !== 'solo') { base = await startServer('GDBS02'); const host = await open('Host'), guest = await open('Guest');
  await host.evaluate(() => document.querySelector('[data-start=arena]').click()); await host.waitForTimeout(400); await host.selectOption('#ss-ar-kind', 'defuse'); await host.selectOption('#ss-ar-map', 'dust2'); await host.selectOption('#ss-ar-bots', '0');
  await host.evaluate(() => document.getElementById('ss-ar-host').click());
  await host.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.world.operations.game.combat?.d?.teams?.host, null, { timeout: 300000 });
  const code = await host.evaluate(() => __infra.lab.lan.roomCode);
  await guest.evaluate(() => document.querySelector('[data-start=join]').click()); await guest.waitForSelector('#ss-code'); await guest.fill('#ss-jname', 'Guest'); await guest.fill('#ss-code', code); await guest.evaluate(() => document.getElementById('ss-join').click());
  await guest.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.world.operations.game.combat?.d?.teams?.guest && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), null, { timeout: 300000 });
  const gi = await mapInfo(guest); check('LAN guest: the CS2 Dust II map file and its imported look are in use', gi.fromFile && gi.look && gi.tris > 1e6, JSON.stringify(gi));
  const ht = 't'; await act(host, { type: 'team', team: ht });   // (a new LAN match opens on the side picker: both pick Terrorists)
  const ab = [await act(host, { type: 'add-bot' }), await act(host, { type: 'add-bot' })]; await host.waitForTimeout(800);   // (bots on both sides: a match needs someone on the other side, and a bot gives way to the guest on ours)
  const tr = await act(guest, { type: 'team', team: ht }); await guest.waitForFunction(t => __infra.lab.world.operations.game.combat.d.teams.guest === t, ht, { timeout: 8000 }).catch(() => {});
  const sm = await act(host, { type: 'start-match' }); console.log('lan:', JSON.stringify(tr), JSON.stringify(ab), JSON.stringify(sm)); await host.waitForFunction(() => __infra.lab.world.operations.game.arena.lobby?.started && __infra.lab.world.operations.game.combat.d.round.phase === 'freeze', null, { timeout: 15000 });
  await guest.waitForFunction(() => __infra.lab.world.operations.game.combat.d.round.phase === 'freeze' && __infra.lab.world.operations.game.arena.lobby?.started, null, { timeout: 15000 }); await host.waitForTimeout(1200);
  let hs = await state(host, 'host'), gs = await state(guest, 'guest'); check('LAN: host and guest on the same side, freeze time', hs.team === gs.team && (hs.team === 't' || hs.team === 'ct') && hs.phase === 'freeze', JSON.stringify([hs.team, gs.team, hs.phase, tr]));
  for (const q of [host, guest]) await q.evaluate(() => { __infra.lab.arenaUI.teamMenu(false); __infra.lab.enter?.(); });
  await host.evaluate(() => __infra.lab.arenaUI.buy(true)); await host.waitForTimeout(400); await host.click('#ar-buy [data-pick="deagle"]');
  await host.waitForFunction(() => __infra.lab.world.operations.game.arena.loadout?.host?.secondary === 'deagle', null, { timeout: 6000 }).catch(() => {}); await host.waitForTimeout(300);
  await host.evaluate(() => __infra.lab.arenaUI.buy(false)); await host.waitForTimeout(300); hs = await state(host, 'host');
  check('LAN host bought a Desert Eagle (in hand)', hs.secondary === 'deagle' && hs.hand === 'deagle', JSON.stringify(hs));
  await host.evaluate(() => __infra.lab.arenaUI.drop()); await host.waitForTimeout(2600);
  hs = await state(host, 'host'); const dg = hs.ground.find(x => x.item === 'deagle'); check('LAN host dropped it (G)', !!dg && hs.secondary !== 'deagle', JSON.stringify(hs));
  await guest.waitForFunction(id => (__infra.lab.world.operations.game.combat.ground || []).some(x => x.id === id), dg?.id, { timeout: 5000 }).catch(() => {});
  const gMoney = (await state(guest, 'guest')).money;
  await guest.evaluate(() => __infra.lab.arenaUI.buy(true)); await guest.waitForTimeout(900);
  // (review) The guest's menu greys out live too, from the room's money: Kevlar ($650) bought → a tile he could just afford greys in place; the refund brings it back.
  { const gm0 = (await state(guest, 'guest')).money, cand = await guest.evaluate(m => [...document.querySelectorAll('#ar-buy .card[data-card]')].map(c => [c.dataset.card, +(c.querySelector('.pr')?.textContent || '').replace(/[^0-9]/g, ''), c.className]).find(([id, v, cls]) => v > m - 650 && v <= m && !/poor|no|own/.test(cls) && id !== 'kevlar' && id !== 'helmet'), gm0);
    if (cand) { await guest.evaluate(() => { globalThis.__pr = {}; }); let gl = await tileLook(guest, cand[0]); const before = gl && !/poor/.test(gl.cls);
      await guest.click('#ar-buy [data-pick="kevlar"]'); await guest.waitForFunction(m => __infra.lab.world.operations.game.combat.d.money.guest < m, gm0, { timeout: 6000 }).catch(() => {}); await guest.waitForTimeout(700);
      gl = await tileLook(guest, cand[0]); check(`LAN guest: after buying Kevlar ($${gm0} → less), his ${cand[0]} ($${cand[1]}) greys out live, same nodes`, before && gl && /poor/.test(gl.cls) && gl.pr === 'rgb(128, 128, 128)' && gl.same === true, JSON.stringify(gl));
      await guest.click('#ar-buy [data-sell="kevlar"]'); await guest.waitForFunction(m => __infra.lab.world.operations.game.combat.d.money.guest === m, gm0, { timeout: 6000 }).catch(() => {}); await guest.waitForTimeout(700);
      gl = await tileLook(guest, cand[0]); check('…and the refund brings it back live', gl && !/poor/.test(gl.cls) && gl.same === true, JSON.stringify(gl)); }
    else check('LAN guest: a tile within $650 of his money to test the live grey-out', false, '$' + gm0); }
  const pills = await guest.evaluate(() => [...document.querySelectorAll('#ar-buy .gw:not(.gone)')].map(b => b.dataset.gw));
  check('LAN guest: his strip lists the Desert Eagle', pills.some(k => k.startsWith('deagle|')), JSON.stringify(pills));
  await guest.screenshot({ path: path.join(out, 'lan-guest-strip.jpg'), type: 'jpeg', quality: 85 });
  await guest.click('#ar-buy .gw[data-gw^="deagle|"]'); await guest.waitForFunction(() => __infra.lab.world.operations.game.arena.loadout?.guest?.secondary === 'deagle', null, { timeout: 6000 }).catch(() => {}); await guest.waitForTimeout(600);
  gs = await state(guest, 'guest'); check('LAN guest clicked it: the room gave it to him — in his hands, free', gs.secondary === 'deagle' && gs.hand === 'deagle' && gs.money === gMoney && !gs.ground.some(x => x.id === dg?.id), JSON.stringify(gs));
  await host.waitForFunction(() => __infra.lab.world.operations.game.arena.loadout?.guest?.secondary === 'deagle', null, { timeout: 5000 }).catch(() => {});
  hs = await state(host, 'host'); check('…the host\'s page agrees (the guest\'s pistol is the Desert Eagle, gone from the ground)', !hs.ground.some(x => x.id === dg?.id) && await host.evaluate(() => __infra.lab.world.operations.game.arena.loadout?.guest?.secondary === 'deagle'));
  await guest.screenshot({ path: path.join(out, 'lan-guest-taken.jpg'), type: 'jpeg', quality: 85 });
}
check('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
console.log(ok + '/' + n); for (const bw of browsers) await bw.close().catch(() => {}); for (const s of servers) s.kill(); process.exit(ok === n ? 0 : 1);
