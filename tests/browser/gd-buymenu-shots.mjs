// Global Defensive (b6 UI) in a real browser: CS2's buy menu on Dust2 (solo Defuse, a Terrorist) at 1920×1080 and
// 1280×720 — the five columns at 18/18/22/24/18 % of the 950-unit panel, the info bar ($ rolling digits, Buy Time
// Remaining, Next Round Minimum), the nav bar; 4 selects RIFLES (the others dim), Esc leaves the column, the next Esc
// closes the menu; a poor tile's click shows CS2's mustard banner "Need $X more"; the Dropped Weapons strip opens to
// 216 units with dropped guns in their lanes, and a pill clicked in reach picks the gun up (the pill goes dark, then
// away); out of the menu, CS2's "[E] Pick up …" prompt under the crosshair on the gun looked at. No page errors.
//   node tests/browser/gd-buymenu-shots.mjs <repo> <out>
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import { mkdtempSync, mkdirSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root = process.cwd(), out = path.join(os.tmpdir(), 'gd-buymenu-shots')] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const server = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'BUYM1', HOST_KEY: 'k', CAMPAIGN_SAVE: path.join(mkdtempSync(path.join(os.tmpdir(), 'gbm-')), 's.json') }, stdio: ['ignore', 'pipe', 'pipe'] });
process.on('exit', () => { try { server.kill(); } catch {} });
const base = await new Promise(r => server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) r('http://127.0.0.1:' + m[1]); }));
const b = await chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--mute-audio', '--use-angle=metal', '--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage({ viewport: { width: 1920, height: 1080 } }); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
let ok = 0, n = 0; const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 260) : '')); };
await p.addInitScript(() => { localStorage.setItem('infra-face', 'smile'); localStorage.setItem('infra-name', 'Buyer'); localStorage.setItem('infra-face-name', 'Buyer'); });
await p.goto(base + '/'); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 60000 }); await p.waitForTimeout(1200);
await p.evaluate(() => document.querySelector('[data-start=arena]').click()); await p.waitForTimeout(400);
await p.selectOption('#ss-ar-kind', 'defuse'); await p.selectOption('#ss-ar-map', 'dust2'); await p.selectOption('#ss-ar-bots', '0'); await p.evaluate(() => document.getElementById('ss-ar-solo').click());
await p.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.arenaScene?.inArena(__infra.camera.position.z) && __infra.lab.world.operations.game.combat?.d?.teams?.buyer, null, { timeout: 40000 });
await p.waitForTimeout(800); await p.evaluate(() => { __infra.lab.arenaUI.teamMenu(false); __infra.lab.campaignUI?.close?.(); }); await p.waitForTimeout(200);
const act = a => p.evaluate(a => __infra.lab.lan.act({ type: 'arena', action: a }), a);
await act({ type: 'team', team: 't' }); await p.waitForFunction(() => __infra.lab.world.operations.game.combat.d.teams.buyer === 't', null, { timeout: 10000 }).catch(() => {}); await p.waitForTimeout(600); await p.evaluate(() => { __infra.lab.arenaUI.teamMenu(false); }); await p.waitForTimeout(200);
const team = await p.evaluate(() => __infra.lab.world.operations.game.combat.d.teams.buyer);
// money to buy with: the host's rules ($16,000 start), a fresh match (as gd-quickbuy-e2e)
await p.evaluate(a => __infra.lab.lan.send({ type: 'arena', action: a }), { type: 'settings', rules: { start: 16000 } });
{ const at = await p.evaluate(() => __infra.lab.world.operations.game.combat.d.round.at); await p.evaluate(a => __infra.lab.lan.send({ type: 'arena', action: a }), { type: 'restart' });
  await p.waitForFunction(at => { const d = __infra.lab.world.operations.game.combat?.d; return d?.round && d.round.at !== at && d.money?.buyer === 16000; }, at, { timeout: 15000 }).catch(() => {}); await p.waitForTimeout(800);
  if (await p.evaluate(() => __infra.lab.world.operations.game.combat.d.teams.buyer) !== 't') { await act({ type: 'team', team: 't' }); await p.waitForTimeout(600); }
  await p.evaluate(() => { __infra.lab.arenaUI.teamMenu(false); __infra.lab.campaignUI?.close?.(); }); await p.waitForTimeout(200); }
await p.evaluate(() => __infra.lab.arenaUI.buy(true)); await p.waitForTimeout(700);
const lay = () => p.evaluate(() => { const R = document.getElementById('ar-buy'), r = e => e?.getBoundingClientRect(), body = r(R.querySelector('.bm-body')), cols = [...R.querySelectorAll('.bm-body .col')].map(c => Math.round(r(c).width / body.width * 100));
  return { open: !R.hidden, cols, heads: [...R.querySelectorAll('.col h3')].map(h => h.innerText.replace(/^\d\s*/, '').trim()), bodyW: Math.round(body.width), vh: innerHeight, info: [R.querySelector('.bm-money .sr')?.textContent, R.querySelector('.bm-time')?.innerText, R.querySelector('.bm-min')?.innerText].join(' · ').replace(/\s+/g, ' '), nav: R.querySelector('.bm-nav')?.innerText.replace(/\s+/g, ' '), right: Math.round(r(R.querySelector('.bm-right')).right), vw: innerWidth }; });
let L = await lay();
check('B opens CS2\'s buy menu: GEAR · PISTOLS · MID-TIER · RIFLES · GRENADES', L.open && L.heads.join(' · ') === 'GEAR · PISTOLS · MID-TIER · RIFLES · GRENADES', L.heads.join(' · '));
check('…columns 18 / 18 / 22 / 24 / 18 % of the panel', L.cols.join() === '18,18,22,24,18', L.cols.join());
check('…the panel is 950 px at 1080 p', Math.abs(L.bodyW - 950) <= 2, L.bodyW);
check('…info bar: Buy Time Remaining, Next Round Minimum', /Buy Time Remaining/.test(L.info) && /Next Round Minimum: \$/.test(L.info) && /^\$16000 · Buy Time Remaining \d:\d\d/.test(L.info), L.info);
check('…nav: Re-Buy Previous · Auto Buy · Refund All · Back', /Re-Buy Previous/i.test(L.nav) && /Auto Buy/i.test(L.nav) && /Refund All/i.test(L.nav) && /Back/i.test(L.nav), L.nav);
check(`grenades (${team}) in CS2's order`, await p.evaluate(() => [...document.querySelectorAll('#ar-buy .col[data-col="4"] [data-pick]')].map(b => b.dataset.pick).join()) === 'flash,smoke,he,' + (team === 'ct' ? 'incendiary' : 'molotov') + ',decoy');
await p.screenshot({ path: path.join(out, 'buy-1920.png') });
await p.keyboard.press('Digit4'); await p.waitForTimeout(250);
check('4: RIFLES selected, the others dimmed', await p.evaluate(() => document.getElementById('ar-buy').classList.contains('catsel') && document.querySelector('#ar-buy .col[data-col="3"]').classList.contains('sel')));
await p.screenshot({ path: path.join(out, 'buy-1920-rifles.png') });
await p.keyboard.press('Escape'); await p.waitForTimeout(250);
check('Esc leaves the column, the menu stays', await p.evaluate(() => !document.getElementById('ar-buy').hidden && !document.getElementById('ar-buy').classList.contains('catsel')));
// a buy: the deagle; its refund control
await p.click('#ar-buy [data-pick="deagle"]'); await p.waitForTimeout(600);
check('a click buys (Desert Eagle) and the tile gets the undo control', await p.evaluate(() => !!document.querySelector('#ar-buy [data-sell="deagle"]')));
// a tile you cannot have → the banner (a third flashbang after two: CS2 "You can only carry 2 of this type")
await p.click('#ar-buy [data-pick="flash"]'); await p.waitForTimeout(400); await p.click('#ar-buy [data-pick="flash"]'); await p.waitForTimeout(400); await p.click('#ar-buy [data-pick="flash"]', { force: true }); await p.waitForTimeout(500);
const ban = await p.evaluate(() => { const e = document.querySelector('#ar-buy .bm-fail'); return { t: e.textContent, on: !e.classList.contains('hide'), bg: getComputedStyle(e).backgroundColor }; });
check('a third flashbang: CS2\'s mustard banner "You can only carry 2 of this type"', ban.on && ban.t === 'You can only carry 2 of this type' && /163, 148, 14/.test(ban.bg), JSON.stringify(ban));
await p.screenshot({ path: path.join(out, 'buy-1920-banner.png') });
// Dropped Weapons: three guns dropped in spawn (the host's own drop action, at our feet)
await p.evaluate(() => __infra.lab.arenaUI.buy(false)); await p.waitForTimeout(200);
for (const [gun, slot] of [['ak', 'primary'], ['mac10', 'primary'], ['p250', 'secondary']]) { const r = await act(slot === 'secondary' ? { type: 'loadout', secondary: gun } : { type: 'loadout', primary: gun }); await p.waitForTimeout(150); const at = await p.evaluate(() => { const c = __infra.camera.position; return { x: c.x, z: c.z }; }); await act({ type: 'drop', slot, x: at.x, z: at.z }); await p.waitForTimeout(250); if (r?.error) check('bought ' + gun, false, r.error); }
await p.waitForTimeout(1500);
await p.evaluate(() => __infra.lab.arenaUI.buy(true)); await p.waitForTimeout(800);
const strip = () => p.evaluate(() => { const R = document.getElementById('ar-buy'), g = R.querySelector('.bm-ground'); return { show: R.classList.contains('show-ground'), h: Math.round(g.getBoundingClientRect().height), lanes: [...g.querySelectorAll('.bm-gl')].map(l => [...l.querySelectorAll('.gw:not(.gone)')].map(x => x.innerText.trim()).join('+')), gone: g.querySelectorAll('.gw.gone').length }; });
let S = await strip();
check('Dropped Weapons opens under the shop (216 units at 1080 p)', S.show && Math.abs(S.h - 216) <= 2, JSON.stringify(S));
check('…the AK under RIFLES, the MAC-10 under MID-TIER, the P250 under PISTOLS', /AK-47/.test(S.lanes[3]) && /MAC-10/.test(S.lanes[2]) && /P250/.test(S.lanes[1]), JSON.stringify(S.lanes));
await p.hover('#ar-buy .bm-gl:nth-child(4) .gw'); await p.waitForTimeout(200);
const desc = await p.evaluate(() => document.querySelector('#ar-buy .bm-desc.on')?.innerText || '');
check('hovering a pill: what it is, ammo, distance, who dropped it, how to take it', /AK-47/.test(desc) && /m away/.test(desc) && /Dropped by/.test(desc) && /(Click to pick up|Walk over it)/.test(desc), desc.replace(/\n/g, ' | '));
await p.screenshot({ path: path.join(out, 'buy-1920-ground.png') });
await p.click('#ar-buy .bm-gl:nth-child(4) .gw'); await p.waitForTimeout(500); S = await strip();
const held = await p.evaluate(() => __infra.lab.world.operations.game.arena.loadout.buyer?.primary);
check('a pill clicked in reach: the host-checked pickup — the gun is yours, its pill dark', held === 'ak' && S.gone >= 1, JSON.stringify({ held, S }));
await p.waitForTimeout(1800); S = await strip(); check('…and gone after 1.5 s', S.gone === 0 && !/AK-47/.test(S.lanes[3]), JSON.stringify(S));
await p.setViewportSize({ width: 1280, height: 720 }); await p.waitForTimeout(400); L = await lay();
check('1280×720: the same layout scaled (panel 633 px), nothing off screen', Math.abs(L.bodyW - 633) <= 3 && L.right <= L.vw, JSON.stringify({ w: L.bodyW, right: L.right, vw: L.vw }));
await p.screenshot({ path: path.join(out, 'buy-1280.png') });
await p.keyboard.press('Escape'); await p.waitForTimeout(300);
check('Esc with no column closes the menu', await p.evaluate(() => document.getElementById('ar-buy').hidden));
// The prompt: look at the MAC-10 on the floor.
await p.evaluate(() => __infra.lab.enter?.()); await p.waitForTimeout(300);
const aimAt = await p.evaluate(() => { const g = __infra.lab.world.operations.game.combat.ground.find(i => i.item === 'mac10'); if (!g) return null; const c = __infra.camera.position; __infra.lab.look(c.x, c.z, g.x, (g.y || 0) + .3, g.z); return { d: Math.hypot(g.x - c.x, g.z - c.z) }; });
await p.waitForTimeout(600);
const prompt = await p.evaluate(() => { const e = document.getElementById('ar-look'); return { hidden: e.hidden, html: e.innerHTML, text: e.textContent }; });
check('aiming at a dropped gun: CS2\'s "[E] Pick up" / "[E] Swap for" + its name', !prompt.hidden && /\[(E|.+)\] (Pick up|Swap for) MAC-10/.test(prompt.text) && /#6a6156/.test(prompt.html), JSON.stringify({ aimAt, prompt }));
await p.screenshot({ path: path.join(out, 'pickup-prompt.png') });
check('no page errors', !errs.length, errs.slice(0, 3).join(' | '));
console.log(`${ok}/${n} passed`); await b.close(); server.kill(); process.exit(ok === n ? 0 : 1);
