// Two Global Defensive desktop apps on one computer (host + guest, separate user folders): the host opens Play → Host LAN
// game (a Deathmatch lobby on Dust II), the guest joins from the Join form with the host's IP (no port: 8090 is assumed).
// With a third argument (an unreachable address) the guest must stay on its start screen with a clear message, not a black
// window. DISCOVER=1: the host sets a passcode and the guest picks the game from "Games on your network" (UDP beacon on
// 47791, app 'global-defensive'): a wrong passcode is refused, the right one joins, and the passcode never shows in the list.
//   node tests/browser/desktop-join.mjs <repo-root> <out-dir> [bad-address]
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import os from 'node:os'; import { mkdtempSync, mkdirSync } from 'node:fs'; import path from 'node:path';
const [root, out, badAddr] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const electron = path.join(root, 'desktop/node_modules/.bin/electron'), env = { ...Object.fromEntries(Object.entries(process.env).filter(([k]) => k !== 'ELECTRON_RUN_AS_NODE')), GD_INFRA_IMPORT: 'skip' };
const apps = []; process.on('exit', () => { for (const a of apps) try { a.kill(); } catch {} });
async function launch(port) { const dir = path.join(mkdtempSync(path.join(os.tmpdir(), 'dj-')), 'Global Defensive'); mkdirSync(dir); const p = spawn(electron, [path.join(root, 'desktop'), '--mute-audio', '--remote-debugging-port=' + port, '--user-data-dir=' + dir], { env, stdio: ['ignore', 'pipe', 'pipe'] }); let log = ''; p.stdout.on('data', d => log += d); p.stderr.on('data', d => log += d); apps.push(p);
  let b; for (let i = 0; i < 60 && !b; i++) { try { b = await chromium.connectOverCDP('http://127.0.0.1:' + port); } catch { await new Promise(r => setTimeout(r, 500)); } }
  let pg; for (let i = 0; i < 40 && !pg; i++) { pg = b.contexts()[0]?.pages()[0]; if (!pg) await new Promise(r => setTimeout(r, 500)); }
  await pg.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 60000 }); return { b, pg, log: () => log }; }
const state = pg => pg.evaluate(() => ({ lab: !!globalThis.__infra?.lab, connected: !!globalThis.__infra?.lab?.lan?.connected, players: globalThis.__infra?.lab?.lan?.players?.filter(p => !p.bot && p.role !== 'bot').length, mode: globalThis.__infra?.lab?.world?.operations?.game?.mode, map: globalThis.__infra?.lab?.world?.operations?.game?.arena?.map, host: location.host, body: document.body?.innerText.slice(0, 200) })).catch(e => ({ err: e.message }));
try {
  const H = await launch(9341); const host = H.pg; await host.waitForTimeout(1500);
  await host.screenshot({ path: path.join(out, 'host-start.png') }); console.log('host url', host.url());
  // Play → Host LAN game: a Deathmatch lobby on Dust II, no bots (the ss-ar host path: desktop.hostLan, then the arena mode).
  await host.evaluate(() => document.querySelector('[data-start=arena]').click()); await host.waitForSelector('#ss-ar-host');
  await host.selectOption('#ss-ar-kind', 'dm'); await host.selectOption('#ss-ar-map', 'dust2'); await host.selectOption('#ss-ar-bots', '0');
  if (process.env.DISCOVER) { await host.evaluate(() => { const d = document.querySelector('.gd-more'); if (d) d.open = true; }); await host.fill('#ss-ar-pass', 'darja1'); }
  await host.evaluate(() => document.getElementById('ss-ar-host').click());
  await host.waitForFunction(() => __infra.lab.world.operations.game.mode === 'arena', null, { timeout: 30000 }).catch(() => {});
  const info = await host.evaluate(async () => window.infraDesktop.hostLan()); const ip = Object.values(os.networkInterfaces()).flat().find(i => i?.family === 'IPv4' && !i.internal).address;
  console.log('host', JSON.stringify(info), 'ip', ip, 'state', JSON.stringify(await state(host))); await host.screenshot({ path: path.join(out, 'host.png') });
  const G = await launch(9342); let guest = G.pg;
  // Play → Join LAN game (startJoin({gd:true})).
  await guest.evaluate(() => document.querySelector('[data-start=arena]').click()); await guest.waitForSelector('#ss-ar-join'); await guest.evaluate(() => document.getElementById('ss-ar-join').click()); await guest.waitForSelector('#ss-join');
  if (process.env.DISCOVER) {   // one-click join from "Games on your network"
    const mine = `.ss-found-game[data-addr$=":${info.port}"]`;
    await guest.waitForSelector(mine, { timeout: 12000 }).catch(() => {});
    const listed = await guest.evaluate(() => document.getElementById('ss-found')?.innerText || ''); console.log('found', JSON.stringify(listed));
    await guest.fill('#ss-jname', 'Sam'); await guest.waitForSelector(mine, { timeout: 8000 }); await guest.click(mine); await guest.waitForTimeout(400);
    console.log('selected', JSON.stringify({ addr: await guest.inputValue('#ss-addr'), code: await guest.inputValue('#ss-code'), focus: await guest.evaluate(() => document.activeElement?.id) }));
    console.log('passcode in beacon list', /DARJA1/i.test(listed) ? 'LEAKED' : 'hidden');
    await guest.fill('#ss-code', 'WRONG1'); await guest.click('#ss-join', { noWaitAfter: true }); await new Promise(r => setTimeout(r, 4000)); guest = G.b.contexts()[0].pages()[0];
    console.log('wrong passcode', JSON.stringify(await guest.evaluate(() => ({ connected: !!globalThis.__infra?.lab?.lan?.connected, status: document.getElementById('ss-join-status')?.innerText || document.body.innerText.match(/Incorrect[^\n]*/)?.[0] || '' })).catch(e => ({ err: e.message }))));
    if (!(await guest.$('#ss-join'))) { await guest.evaluate(() => document.querySelector('[data-start=arena]')?.click()).catch(() => {}); await guest.evaluate(() => document.getElementById('ss-ar-join')?.click()).catch(() => {}); }
    await guest.waitForSelector(mine, { timeout: 8000 }).catch(() => {}); await guest.click(mine).catch(() => {}); await guest.fill('#ss-code', 'darja1'); await guest.press('#ss-code', 'Enter', { noWaitAfter: true }); await new Promise(r => setTimeout(r, 6000));
    guest = G.b.contexts()[0].pages()[0]; console.log('guest url', guest.url());
    const st = await state(guest); console.log('guest state', JSON.stringify(st));
    const ok = st.connected && st.players === 2 && !/DARJA1/i.test(listed); console.log(ok ? 'PASS discover + passcode join' : 'FAIL discover + passcode join'); process.exit(ok ? 0 : 1);
  }
  await guest.fill('#ss-jname', 'Sam'); await guest.fill('#ss-code', info.roomCode); await guest.fill('#ss-addr', badAddr || ip);
  await guest.click('#ss-join', { noWaitAfter: true }); await new Promise(r => setTimeout(r, +(process.env.WAIT || 6000)));
  guest = G.b.contexts()[0].pages()[0]; console.log('guest url', guest.url());
  await guest.screenshot({ path: path.join(out, 'guest.png') });
  const st = await state(guest); console.log('guest state', JSON.stringify(st));
  console.log('status', await guest.evaluate(() => document.getElementById('ss-join-status')?.innerText).catch(() => '(left page)'));
  console.log('invite bar', await host.evaluate(() => { const b = document.getElementById('lan-invite'); return b && !b.hidden ? b.innerText.replace(/\s+/g, ' ') : 'hidden'; }));
  const ok = badAddr ? !st.connected && st.lab : st.connected && st.players === 2 && st.mode === 'arena' && st.host.endsWith(':' + info.port);
  console.log(ok ? (badAddr ? 'PASS unreachable host: the guest stays on its start screen' : 'PASS guest joined the host\'s Global Defensive game on :' + info.port) : 'FAIL ' + JSON.stringify(st));
  process.exit(ok ? 0 : 1);
} catch (e) { console.log('ERR', e.message); process.exit(1); }
