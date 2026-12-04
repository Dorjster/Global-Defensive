// Global Defensive: CS2's bot takeover in a real browser over the LAN room. A headless host starts Defuse on Dust II with
// 4 bots and watches (spectator); the browser joins mid-round (dead, watching a team mate bot):
//  · the prompt 'E · take control of BOT …' shows while it watches a bot that may be taken;
//  · E: the host's spawn order puts the page in the bot's body — spectating ends, first person, a gun in hand, at the
//    bot's spot facing its way; 'Controlling BOT …' on the HUD; the bot is no longer drawn;
//  · no page errors. Pictures: takeover-prompt.png, takeover-controlling.png in <out-dir>.
//   node tests/browser/gd-bot-takeover-e2e.mjs <repo-root> <out-dir>
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import { mkdtempSync, mkdirSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root, out] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const CODE = 'TKOE2E', server = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: CODE, HOST_KEY: 'k', CAMPAIGN_SAVE: path.join(mkdtempSync(path.join(os.tmpdir(), 'tko-')), 's.json') }, stdio: ['ignore', 'pipe', 'pipe'] });
let bw = null; process.on('exit', () => { try { server.kill(); } catch {} });
const base = await new Promise(r => server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) r('http://127.0.0.1:' + m[1]); }));
let ok = 0, n = 0; const errs = [], check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 300) : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
try {
  const j = await (await fetch(base + '/api/join', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Host', code: CODE, hostKey: 'k' }) })).json();
  fetch(base + '/api/events?token=' + j.token).then(async r => { const rd = r.body.getReader(); while (!(await rd.read()).done); }).catch(() => {});   // (its event stream, as a page opens one: a seat with none is let go after 10 s, lan/room.mjs)
  const H = { 'content-type': 'application/json', 'x-player-token': j.token }, act = a => fetch(base + '/api/action', { method: 'POST', headers: H, body: JSON.stringify({ revision: 0, action: a }) }).then(r => r.json());
  await act({ type: 'engineering', action: { type: 'mode', mode: 'arena', kind: 'defuse', map: 'dust2', bots: 4, difficulty: 'easy', freeze: 0 } });
  await act({ type: 'arena', action: { type: 'team', team: 'spec' } });
  await sleep(9500);   // past a round's first seconds: a page joining now watches until the next round
  bw = await chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--mute-audio', '--use-angle=metal', '--autoplay-policy=no-user-gesture-required'] });
  const p = await (await bw.newContext({ viewport: { width: 1280, height: 720 } })).newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
  await p.addInitScript(() => { localStorage.setItem('infra-face', 'smile'); localStorage.setItem('infra-name', 'Guest'); localStorage.setItem('infra-face-name', 'Guest'); });
  await p.goto(base + '/'); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 90000 }); await p.waitForTimeout(800);
  await p.evaluate(() => document.querySelector('[data-start=join]').click()); await p.waitForSelector('#ss-code'); await p.fill('#ss-jname', 'Guest'); await p.fill('#ss-code', CODE); await p.evaluate(() => document.getElementById('ss-join').click());
  const joined = await p.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.world.operations.game.combat?.d?.teams?.guest && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), null, { timeout: 90000 }).then(() => true).catch(() => false);
  check('the page joins the match mid-round', joined);
  const closeMenus = () => p.evaluate(() => { const e = document.getElementById('ar-team'); if (e && !e.hidden) __infra.lab.arenaUI?.teamMenu?.(false); });   // (the M menu opens by itself 0.4 s after entering a match: closed, as a player does — keys go to it while open)
  await p.waitForTimeout(1000); await closeMenus(); await p.evaluate(() => __infra.lab.enter());
  const watching = await p.waitForFunction(() => { const S = __infra.lab.spectator, g = __infra.lab.world.operations.game, wk = S?.watchedKey; return S?.on && wk && (g.arena.bots || []).some(b => b.name.toLowerCase() === wk); }, null, { timeout: 20000 }).then(() => true).catch(() => false);
  const wk = await p.evaluate(() => __infra.lab.spectator?.watchedKey);
  check('dead, it watches a team mate bot', watching, wk);
  const prompt = await p.waitForFunction(() => { const e = document.getElementById('ar-look'); return e && !e.hidden && /take control of BOT/.test(e.textContent); }, null, { timeout: 5000 }).then(() => true).catch(() => false);
  check("the prompt 'E · take control of BOT …'", prompt, await p.evaluate(() => document.getElementById('ar-look')?.textContent));
  await p.screenshot({ path: path.join(out, 'takeover-prompt.png') });
  const bot = await p.evaluate(wk => { const b = __infra.lab.world.operations.game.arena.bots.find(b => b.name.toLowerCase() === wk); return b && { name: b.name, x: b.x, z: b.z, yaw: b.yaw }; }, wk);
  // E in play (the mouse captured: Chrome refuses a pointer lock asked for within a second of losing one — tried again then)
  let took = false; for (let i = 0; i < 4 && !took; i++) { await closeMenus(); await p.evaluate(() => __infra.lab.enter()); const locked = await p.waitForFunction(() => document.pointerLockElement != null, null, { timeout: 2500 }).then(() => true).catch(() => false); if (!locked) { await p.waitForTimeout(1200); continue; }
    await p.keyboard.press('KeyE'); took = await p.waitForFunction(() => __infra.lab.world.operations.game.combat?.d?.ctl?.guest, null, { timeout: 3000 }).then(() => true).catch(() => false); }
  check('E: the host gives the page the bot', took, await p.evaluate(() => JSON.stringify(__infra.lab.world.operations.game.combat?.d?.ctl || null)));
  await p.waitForTimeout(1200);
  const s = await p.evaluate(() => { const c = __infra.camera.position, L = __infra.lab, sp = __infra.lab.world.operations.game.combat?.spawnTo?.guest; return { spec: !!L.spectator?.on, x: c.x, z: c.z, sx: sp?.x, sz: sp?.z, gun: L.pistol?.current?.id || null, ctl: document.getElementById('ar-ctl')?.hidden === false ? document.getElementById('ar-ctl').textContent : null, look: document.getElementById('ar-look')?.hidden ? '' : document.getElementById('ar-look')?.textContent }; });
  check('spectating ends: first person at the bot’s spot', !s.spec && Number.isFinite(s.sx) && Math.hypot(s.x - s.sx, s.z - s.sz) < 3, JSON.stringify(s));
  check('a gun in hand (the bot’s)', !!s.gun && s.gun !== 'knife', s.gun);
  check("'Controlling " + (bot?.name || 'BOT') + "' on the HUD; the prompt gone", s.ctl === 'Controlling ' + bot?.name && !/take control/.test(s.look || ''), JSON.stringify({ ctl: s.ctl, look: s.look }));
  const drawn = await p.evaluate(name => [...__infra.lab.lan.models.values()].some(m => m.name === name && m.g.visible), bot?.name);
  check('the bot itself is no longer drawn', !drawn);
  await p.screenshot({ path: path.join(out, 'takeover-controlling.png') });
  check('no page errors', !errs.length, errs.slice(0, 3).join(' | '));
} catch (e) { check('no crash', false, e.stack?.split('\n').slice(0, 3).join(' | ')); }
console.log(ok + '/' + n); try { await bw?.close(); } catch {} server.kill(); process.exit(ok === n ? 0 : 1);
