// 1.9.2 ITEM 17 over LAN in real browsers (muted), on the CS2 Dust II map file with the imported assets: a host (CT) and a
// guest (T), no bots, freeze time 0. What each page draws comes from the host's state; the icons are CS2's on both:
//   · the HUD's knife: the guest's (T) is CS2's knife_t, the host's (CT) knife;
//   · the host buys a defuse kit (the host's buy rules): both pages' scoreboards show CS2's defuser in the host's status cell;
//   · the guest carries the bomb: his own scoreboard shows CS2's bomb_c4 in his cell, the host's (the other team) shows nothing;
//   · the guest opens the buy menu: every tile is a CS2 icon; no ☠ / 💣 / 🔧 in any row; every CS2 <img> loaded; no page errors.
//   GD_MAPS_DIR=<maps> GD_ASSETS_DIR=<assets> node tests/browser/gd-equip-icons-lan-e2e.mjs <repo-root> <out-dir>
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import { mkdtempSync, mkdirSync, existsSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root = '.', out = path.join(os.tmpdir(), 'gd-equip-icons-lan-e2e')] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const MAPS = process.env.GD_MAPS_DIR || path.join(root, 'user-maps'), ASSETS = process.env.GD_ASSETS_DIR || path.join(root, 'user-assets');
if (!existsSync(path.join(MAPS, 'dust2.bsp')) && !existsSync(path.join(MAPS, 'dust2.glb'))) { console.log('SKIP: no Dust II map file in ' + MAPS); process.exit(0); }
if (!existsSync(path.join(ASSETS, 'icons/killfeed/killfeed.json'))) { console.log('SKIP: no CS2 icon import in ' + ASSETS); process.exit(0); }
const server = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'GDIC17', HOST_KEY: 'k', GD_MAPS_DIR: MAPS, GD_ASSETS_DIR: ASSETS, CAMPAIGN_SAVE: path.join(mkdtempSync(path.join(os.tmpdir(), 'gdic-')), 's.json') }, stdio: ['ignore', 'pipe', 'pipe'] });
process.on('exit', () => { try { server.kill(); } catch {} });
let serr = ''; server.stderr.on('data', d => { serr += d; });
const base = await new Promise((r, j) => { const t = setTimeout(() => j(Error('no server: ' + serr.slice(-300))), 120000); server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) { clearTimeout(t); r('http://127.0.0.1:' + m[1]); } }); });
const browsers = [], launch = () => chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--mute-audio', '--use-angle=metal'] });
let ok = 0, n = 0; const errs = []; const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 400) : '')); };
async function open(who) { const bw = await launch(); browsers.push(bw); const p = await (await bw.newContext({ viewport: { width: 1280, height: 720 } })).newPage(); p.on('pageerror', e => errs.push(who + ': ' + e.message)); p.on('dialog', d => d.accept());
  await p.addInitScript(n => { localStorage.setItem('infra-face', 'smile'); localStorage.setItem('infra-name', n); localStorage.setItem('infra-face-name', n); }, who);
  await p.goto(base + '/', { waitUntil: 'domcontentloaded', timeout: 120000 }); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 120000 }); await p.waitForTimeout(800); return p; }
const act = (p, a) => p.evaluate(a => __infra.lab.lan.send({ type: 'arena', action: a }), a);
const join = async (p, code, name) => { await p.evaluate(() => document.querySelector('[data-start=join]').click()); await p.waitForSelector('#ss-code'); await p.fill('#ss-jname', name); await p.fill('#ss-code', code); await p.evaluate(() => document.getElementById('ss-join').click());
  await p.waitForFunction(k => document.getElementById('ar-load')?.hidden !== false && __infra.lab.world.operations.game.combat?.d?.teams?.[k] && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), name.toLowerCase(), { timeout: 300000 }); };
const closeMenus = p => p.evaluate(() => { const U = __infra.lab.arenaUI; if (U.teamOpen) U.teamMenu(false); U.buy(false); });
const knifeIcon = p => p.waitForFunction(() => [...document.querySelectorAll('#gd-wp .ic')].map(e => e.style.getPropertyValue('--m')).find(v => /knife/.test(v)) || null, null, { timeout: 60000, polling: 300 }).then(h => h.jsonValue(), () => null);
const board = p => p.evaluate(async () => { __infra.lab.arenaUI.scoreboard(true); for (let i = 0; i < 30 && ![...document.querySelectorAll('#ar-board td.gb-st img')].every(i => i.complete && i.naturalWidth > 0); i++) await new Promise(r => setTimeout(r, 100));   /* (the status icons load once the board shows) */ const rows = [...document.querySelectorAll('#ar-board tr')].filter(r => r.querySelector('td.gb-st'));
  const out = { rows: {}, emoji: rows.some(r => [...r.querySelectorAll('td')].some(td => /💣|🔧|☠/.test(td.innerText))), loaded: [...document.querySelectorAll('#ar-board td.gb-st img')].every(i => i.complete && i.naturalWidth > 0) };
  for (const r of rows) { const nm = (r.children[2]?.innerText || '').trim().split(/\s/)[0].toLowerCase().replace(/[^a-z0-9]/g, ''); /* (the name cell also carries the voice mark) */ out.rows[nm] = r.querySelector('td.gb-st img')?.getAttribute('src') || ''; }
  __infra.lab.arenaUI.scoreboard(false); return out; });
try {
  const host = await open('Host'), guest = await open('Guest');
  await host.evaluate(() => document.querySelector('[data-start=arena]').click()); await host.waitForTimeout(400); await host.selectOption('#ss-ar-kind', 'defuse'); await host.selectOption('#ss-ar-map', 'dust2'); await host.selectOption('#ss-ar-bots', '0');
  await host.evaluate(() => document.getElementById('ss-ar-host').click());
  await host.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.world.operations.game.combat?.d?.teams?.host, null, { timeout: 300000 });
  const code = await host.evaluate(() => __infra.lab.lan.roomCode); await join(guest, code, 'Guest');
  const mi = await guest.evaluate(async () => { const { ARENA_MAPS } = await import('/arena-maps.js'); return { fromFile: !!ARENA_MAPS.dust2.fromFile }; });
  check('the CS2 Dust II map file is in use', mi.fromFile);
  await act(host, { type: 'team', team: 'ct' }); await act(guest, { type: 'team', team: 't' }); await host.waitForTimeout(800);
  await act(host, { type: 'settings', freeze: 0 }); await act(host, { type: 'start-match' });
  await host.waitForFunction(() => __infra.lab.world.operations.game.combat?.d?.round?.phase === 'live', null, { timeout: 120000 });
  await closeMenus(host); await closeMenus(guest); await host.waitForTimeout(1500);
  const kg = await knifeIcon(guest), kh = await knifeIcon(host);
  check('guest (T): the HUD knife is CS2\'s knife_t', /\/knife_t\.svg/.test(kg || ''), kg);
  check('host (CT): the HUD knife is CS2\'s knife', /\/knife\.svg/.test(kh || ''), kh);
  // the host buys a kit (host-checked); the guest carries the bomb
  const r = await act(host, { type: 'buy-kit' }); await host.waitForTimeout(1200);
  const carrier = await host.evaluate(() => __infra.lab.world.operations.game.combat?.d?.bomb?.carrier || null);
  check('the host sold the kit and the guest carries the bomb (host state)', carrier === 'guest' && await host.evaluate(() => !!__infra.lab.world.operations.game.combat?.d?.kits?.host), JSON.stringify({ r, carrier }));
  const bh = await board(host), bg = await board(guest);
  check('both scoreboards: the host\'s status cell is CS2\'s defuser', /\/defuser\.svg/.test(bh.rows.host || '') && /\/defuser\.svg/.test(bg.rows.host || ''), JSON.stringify({ bh: bh.rows, bg: bg.rows }));
  check('guest\'s scoreboard: his own cell is CS2\'s bomb_c4; host\'s scoreboard: nothing for the other team\'s carrier', /\/bomb_c4\.svg/.test(bg.rows.guest || '') && !bh.rows.guest, JSON.stringify({ bh: bh.rows, bg: bg.rows }));
  check('no emoji marks in any row; every status icon loaded', !bh.emoji && !bg.emoji && bh.loaded && bg.loaded, JSON.stringify({ he: bh.emoji, ge: bg.emoji, hl: bh.loaded, gl: bg.loaded }));
  await guest.evaluate(() => __infra.lab.arenaUI.buy(true)); await guest.waitForTimeout(1200);
  const B = await guest.evaluate(() => { const m = [...document.querySelectorAll('#ar-buy .tile .ic')].map(e => e.style.getPropertyValue('--m')); return { n: m.length, cs2: m.filter(v => /\/user-assets\/icons\//.test(v)).length }; });
  check('guest\'s buy menu: every tile is a CS2 icon', B.n > 20 && B.cs2 === B.n, JSON.stringify(B));
  await guest.screenshot({ path: path.join(out, 'guest-buymenu.jpg'), type: 'jpeg', quality: 85 }); await closeMenus(guest);
  check('no page errors', !errs.length, errs.join(' | '));
} catch (e) { n++; console.log('FAIL run · ' + (e.stack || e).toString().slice(0, 600)); }
finally { for (const b of browsers) await b.close().catch(() => {}); server.kill(); }
console.log(`${ok === n ? 'PASS' : 'FAIL'}: gd-equip-icons-lan-e2e · ${ok} of ${n}`); process.exit(ok === n ? 0 : 1);
