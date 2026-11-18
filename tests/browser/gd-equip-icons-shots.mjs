// 1.9.2 ITEM 17 in a real browser (muted, one client): CS2's equipment icons on every page that draws a weapon, with the
// host's CS2 imports (run it with GD_ASSETS_DIR / GD_MAPS_DIR pointing at the app's folders). The Loadout screen (T side:
// stock guns, the T knife — knife_t — and the Zeus as CS2's SVGs), then a solo Defuse match vs bots (freeze 0): the buy
// menu's tiles, the HUD's weapon list (the knife per side), the kill feed after a few kills and the scoreboard's status
// column (CS2's elimination / bomb_c4 / defuser in the first cell, no emoji marks). Every <img> of a CS2 icon must load.
// Screenshots into <out>. No page errors.
//   GD_ASSETS_DIR=… GD_MAPS_DIR=… node tests/browser/gd-equip-icons-shots.mjs <repo> <out> [map]
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import { mkdtempSync, mkdirSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root = process.cwd(), out = path.join(os.tmpdir(), 'gd-equip-icons-shots'), MAP = 'dust2'] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const server = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'ICON17', HOST_KEY: 'k', CAMPAIGN_SAVE: path.join(mkdtempSync(path.join(os.tmpdir(), 'gdic-')), 's.json') }, stdio: ['ignore', 'pipe', 'pipe'] });
process.on('exit', () => { try { server.kill(); } catch {} });
let slog = ''; server.stdout.on('data', d => { slog += d; }); server.stderr.on('data', d => { slog += d; });
const base = await new Promise((r, j) => { const t = setTimeout(() => j(Error('no server: ' + slog.slice(-300))), 120000); server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) { clearTimeout(t); r('http://127.0.0.1:' + m[1]); } }); });
const b = await chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--mute-audio', '--use-angle=metal'] });
const errs = []; let failed = 0; const check = (name, c, d = '') => { if (!c) failed++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 400) : '')); };
const ICON = /\/user-assets\/icons\/(killfeed|buymenu\/equipment)\//;
try {
  const p = await b.newPage({ viewport: { width: 1600, height: 900 } }); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
  await p.addInitScript(() => { localStorage.setItem('infra-name', 'Tester'); localStorage.setItem('infra-face-name', 'Tester'); localStorage.setItem('infra-face', 'smile'); });
  await p.goto(base + '/', { timeout: 120000 }); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 120000 }); await p.waitForTimeout(1500);
  const imported = await p.evaluate(async () => (await fetch('/user-assets/icons/killfeed/killfeed.json')).ok);
  check('the CS2 kill-feed icons are imported (GD_ASSETS_DIR)', imported);
  const loaded = sel => p.waitForFunction(s => [...document.querySelectorAll(s)].every(i => i.complete), sel, { timeout: 30000 }).catch(() => {});
  // ── the Loadout screen, T side ──
  await p.evaluate(() => document.querySelector('[data-start=loadout]')?.click()); await p.waitForFunction(() => document.querySelector('#gd-loadout .lo-team.on'), null, { timeout: 90000 });
  await p.evaluate(() => { const t = document.querySelector('#gd-loadout .lo-pill[data-team=t], #gd-loadout [data-lo-side=t]'); if (t && !document.querySelector('#gd-loadout .lo-team.t.on')) t.click(); });
  await p.waitForFunction(() => document.querySelectorAll('#gd-loadout img.cs2').length > 0, null, { timeout: 20000 }).catch(() => {}); await loaded('#gd-loadout img'); await p.waitForTimeout(500);
  const L = await p.evaluate(() => { const on = document.querySelector('#gd-loadout .lo-team.on'), imgs = [...on.querySelectorAll('img')];
    return { side: on.dataset.team, cs2: on.querySelectorAll('img.cs2').length, all: imgs.length, srcs: imgs.map(i => i.getAttribute('src')), bad: [...document.querySelectorAll('#gd-loadout img.cs2')].filter(i => !(i.complete && i.naturalWidth > 0)).map(i => i.src) }; });
  check('Loadout: stock items drawn with CS2\'s SVG icons', L.cs2 >= 10, `${L.cs2} of ${L.all}`);
  check('Loadout: every CS2 icon loaded', !L.bad.length, L.bad.join());
  check(`Loadout (${L.side} side): the stock knife is CS2's ${L.side === 't' ? 'knife_t' : 'knife'}`, L.srcs.some(s => new RegExp(`/${L.side === 't' ? 'knife_t' : 'knife'}\\.svg`).test(s)), L.srcs.filter(s => /knife/.test(s)).join());
  check('Loadout: the Zeus is CS2\'s taser', L.srcs.some(s => /\/taser\.svg/.test(s)));
  await p.screenshot({ path: path.join(out, 'loadout.jpg'), type: 'jpeg', quality: 88 });
  await p.keyboard.press('Escape'); await p.waitForTimeout(600);
  // ── a solo Defuse match vs bots, freeze 0 ──
  await p.evaluate(() => document.querySelector('[data-start=arena]').click()); await p.waitForTimeout(400);
  await p.selectOption('#ss-ar-kind', 'defuse'); await p.selectOption('#ss-ar-map', MAP); await p.selectOption('#ss-ar-bots', '5');
  await p.evaluate(() => { for (const [id, v] of [['ss-ar-warm', '0'], ['ss-ar-freeze', '0']]) { const e = document.getElementById(id); if (e) { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); } } }); await p.evaluate(() => document.getElementById('ss-ar-solo').click());
  await p.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), null, { timeout: 300000 });
  const mi = await p.evaluate(async m => { const { ARENA_MAPS } = await import('/arena-maps.js'); return { fromFile: !!ARENA_MAPS[m]?.fromFile }; }, MAP);
  check(`the CS2 map file is in use (${MAP})`, mi.fromFile, (slog.match(new RegExp(`[^\n]*${MAP}[^\n]*`, 'g')) || []).slice(0, 2).join(' | '));
  // join the Terrorists (the stock knife is knife_t) and wait to be alive with them
  await p.evaluate(() => __infra.lab.lan.send({ type: 'arena', action: { type: 'team', team: 't' } })); await p.waitForTimeout(800); await p.evaluate(() => { if (__infra.lab.arenaUI.teamOpen) __infra.lab.arenaUI.teamMenu(false); });
  const joined = await p.waitForFunction(() => __infra.lab.arenaUI.team === 't' && [...document.querySelectorAll('#gd-wp .ic')].some(e => /knife/.test(e.style.getPropertyValue('--m'))), null, { timeout: 300000, polling: 500 }).then(() => true, () => false);
  await p.evaluate(() => { if (__infra.lab.arenaUI.teamOpen) __infra.lab.arenaUI.teamMenu(false); });
  const team = await p.evaluate(() => __infra.lab.arenaUI.team); console.log('my team:', team, 'alive with a knife:', joined);
  check('joined the Terrorists and spawned', joined && team === 't');
  // the buy menu
  await p.evaluate(() => { if (__infra.lab.arenaUI.teamOpen) __infra.lab.arenaUI.teamMenu(false); __infra.lab.arenaUI.buy(true); }); await p.waitForTimeout(1200);
  const B = await p.evaluate(() => { const m = [...document.querySelectorAll('#ar-buy .tile .ic')].map(e => e.style.getPropertyValue('--m')); return { n: m.length, cs2: m.filter(v => /\/user-assets\/icons\//.test(v)).length, own: m.filter(v => /icons\/w-|data:/.test(v)).length }; });
  check('buy menu: every tile icon is CS2\'s', B.n > 20 && B.cs2 === B.n, JSON.stringify(B));
  await p.screenshot({ path: path.join(out, 'buymenu.jpg'), type: 'jpeg', quality: 88 });
  await p.evaluate(() => __infra.lab.arenaUI.buy(false)); await p.waitForTimeout(500);
  // the HUD's weapon list: the knife for this side
  await p.waitForTimeout(800);
  const H = await p.evaluate(() => [...document.querySelectorAll('#gd-wp .ic')].map(e => e.style.getPropertyValue('--m')).filter(Boolean));
  check(`HUD: the weapon list draws CS2's icons, the knife is ${team === 't' ? 'knife_t' : 'knife'}`, H.length >= 2 && H.every(v => ICON.test(v)) && H.some(v => new RegExp(`/${team === 't' ? 'knife_t' : 'knife'}\\.svg`).test(v)), H.join(' '));
  { const r = await p.evaluate(() => document.getElementById('gd-wp')?.getBoundingClientRect().toJSON()); if (r && r.width) await p.screenshot({ path: path.join(out, 'hud-weapons.jpg'), type: 'jpeg', quality: 90, clip: { x: Math.max(0, r.left - 10), y: Math.max(0, r.top - 10), width: Math.min(1600 - Math.max(0, r.left - 10), r.width + 20), height: Math.min(900 - Math.max(0, r.top - 10), r.height + 20) } }); }
  // the kill feed after a few kills
  const got = await p.waitForFunction(() => document.querySelectorAll('#ar-feed p').length >= 2, null, { timeout: 240000, polling: 250 }).then(() => true, () => false);
  check('kills are in the feed', got);
  await p.waitForTimeout(500);
  const F = await p.evaluate(() => { const i = [...document.querySelectorAll('#ar-feed img.kw')]; return { n: i.length, srcs: i.map(x => x.getAttribute('src')), ok: i.every(x => x.complete && x.naturalWidth > 0), rows: [...document.querySelectorAll('#ar-feed p')].map(r => r.innerText.replace(/\s+/g, ' ')), box: document.getElementById('ar-feed').getBoundingClientRect().toJSON() }; });
  check('kill feed: every weapon is CS2\'s icon and loaded', F.n >= 1 && F.ok && F.srcs.every(s => ICON.test(s)), JSON.stringify(F.srcs));
  if (F.box.width) await p.screenshot({ path: path.join(out, 'feed.jpg'), type: 'jpeg', quality: 90, clip: { x: Math.max(0, F.box.left - 40), y: Math.max(0, F.box.top - 10), width: Math.min(1600 - Math.max(0, F.box.left - 40), F.box.width + 60), height: F.box.height + 20 } });
  // the scoreboard: the status column
  await p.evaluate(() => __infra.lab.arenaUI.scoreboard(true)); await p.waitForTimeout(700);
  const S = await p.evaluate(() => { const rows = [...document.querySelectorAll('#ar-board tr')].filter(r => r.querySelector('td')), first = rows.map(r => r.firstElementChild?.className), imgs = [...document.querySelectorAll('#ar-board td.gb-st img')];
    return { rows: rows.length, first: [...new Set(first)], imgs: imgs.map(i => i.getAttribute('src')), ok: imgs.every(i => i.complete && i.naturalWidth > 0), dead: document.querySelectorAll('#ar-board tr.dead').length, emoji: [...document.querySelectorAll('#ar-board td')].some(td => /💣|🔧|☠/.test(td.innerText)) }; });   // (the rows only: the round-history strip's own marks are not this item)
  check('scoreboard: the status cell is every row\'s first cell', S.rows >= 5 && S.first.length === 1 && S.first[0] === 'gb-st', JSON.stringify(S.first));
  check('scoreboard: dead players show CS2\'s elimination icon; a bomb carrier (own team) bomb_c4; all loaded', S.ok && (S.dead === 0 || S.imgs.filter(s => /elimination\.svg/.test(s)).length === S.dead) && (team !== 't' || S.dead > 0 || S.imgs.some(s => /bomb_c4\.svg/.test(s))), JSON.stringify({ dead: S.dead, imgs: S.imgs }));
  check('scoreboard: no emoji marks for the bomb, the kit or the dead', !S.emoji);
  await p.screenshot({ path: path.join(out, 'scoreboard.jpg'), type: 'jpeg', quality: 88 });
  await p.evaluate(() => __infra.lab.arenaUI.scoreboard(false));
  check('no page errors', !errs.length, errs.join(' | '));
} catch (e) { failed++; console.log('FAIL run · ' + (e.stack || e).toString().slice(0, 600)); }
finally { await b.close(); server.kill(); }
console.log(failed ? `FAIL: gd-equip-icons-shots · ${failed}` : 'PASS: gd-equip-icons-shots'); process.exit(failed ? 1 : 0);
