// Global Defensive · the HUD's text look (b13 hudlook) on bright and dark spots of the user's imported CS2 maps, muted.
// For each map: a Defuse match with no bots (freeze time 0; you are the only Terrorist, so nobody kills you while the camera visits the CT side), the camera moved over a set of candidate spots; the
// brightest and the darkest view under the HUD's bottom row (the floor just above it, measured on the picture) are pictured
// with the full HUD: health / armour / ammo / money / timer / scores / avatars, a kill feed and chat lines (put on the
// page with the game's own markup), the weapon list (a slot pressed) and CS2's alert bar. Writes <out>/<map>-<bright|dark>.png
// and a crop of each corner (…-bl.png bottom left, -br.png bottom right, -top.png top centre, -tr.png kill feed).
// Also checks: the HUD font face loaded and is used by every HUD text, no -webkit-text-stroke anywhere on the HUD, and
// the HUD colour setting still colours the numbers.
//   [GD_HUD_JS=<an older gd-hud.js, for a before picture>] GD_ASSETS_DIR=… GD_MAPS_DIR=… node tests/browser/gd-hud-look-shots.mjs <repo-root> <out-dir> [maps=dust2,cache,overpass] [dsf=1]
import { chromium } from 'playwright-core'; import { spawn, execFileSync } from 'node:child_process'; import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root = '.', out = path.join(os.tmpdir(), 'gd-hud-look'), MAPS = 'dust2,cache,overpass', DSF = '1'] = process.argv.slice(2); mkdirSync(out, { recursive: true });
let failed = 0; const check = (name, c, d = '') => { if (!c) failed++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 400) : '')); };
async function server(code) { const s = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: code, HOST_KEY: 'k', CAMPAIGN_SAVE: path.join(mkdtempSync(path.join(os.tmpdir(), 'gdhudlook-')), 's.json') }, stdio: ['ignore', 'pipe', 'pipe'] });
  process.on('exit', () => { try { s.kill(); } catch {} }); let err = ''; s.stderr.on('data', d => { err += d; });
  const base = await new Promise((r, j) => { const t = setTimeout(() => j(Error('no server: ' + err.slice(-300))), 120000); s.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) { clearTimeout(t); r('http://127.0.0.1:' + m[1]); } }); }); return { s, base }; }
const b = await chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--use-angle=metal', '--mute-audio'] });
const report = {};
// the mean luminance (0 … 255) of a PNG: macOS sips writes it as a 24/32-bit BMP, read here
const lumOf = buf => { const dir = mkdtempSync(path.join(os.tmpdir(), 'gdlum-')), a = path.join(dir, 'a.png'), bm = path.join(dir, 'a.bmp'); writeFileSync(a, buf); execFileSync('sips', ['-s', 'format', 'bmp', a, '--out', bm], { stdio: 'ignore' });
  const d = readFileSync(bm), off = d.readUInt32LE(10), w = d.readInt32LE(18), h = Math.abs(d.readInt32LE(22)), bpp = d.readUInt16LE(28) / 8, row = Math.ceil(w * bpp / 4) * 4; let s = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = off + y * row + x * bpp; s += .0722 * d[i] + .7152 * d[i + 1] + .2126 * d[i + 2]; } rmSync(dir, { recursive: true, force: true }); return s / (w * h); };
try {
  for (const MAP of MAPS.split(',')) {
    const { s, base } = await server('HUDLK' + MAP.slice(0, 1).toUpperCase());
    const p = await b.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: +DSF }); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
    if (process.env.GD_HUD_JS) { const js = readFileSync(process.env.GD_HUD_JS); await p.route(/\/gd-hud\.js(\?|$)/, r => r.fulfill({ status: 200, body: js, contentType: 'text/javascript' })); }   // (a 'before' picture: another gd-hud.js served in place of the repo's)
    await p.addInitScript(() => { localStorage.setItem('infra-name', 'Tester'); localStorage.setItem('infra-face-name', 'Tester'); localStorage.setItem('infra-face', 'smile'); localStorage.setItem('infra-player-preferences', JSON.stringify({ graphics: 'Medium', showControls: false })); });
    await p.goto(base + '/', { timeout: 120000 }); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 120000 }); await p.waitForTimeout(800);
    await p.evaluate(() => document.querySelector('[data-start=arena]').click()); await p.waitForTimeout(400);
    await p.selectOption('#ss-ar-kind', 'defuse'); await p.selectOption('#ss-ar-map', MAP); await p.selectOption('#ss-ar-bots', '0');   // (no bots: nobody kills you while the camera visits the CT side — the team counter shows you alone)
    await p.evaluate(() => { for (const [id, v] of [['ss-ar-warm', '0'], ['ss-ar-freeze', '0'], ['ss-ar-diff', 'easy']]) { const e = document.getElementById(id); if (e) { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); } } document.getElementById('ss-ar-solo').click(); });
    await p.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.arenaScene?.inArena(__infra.camera.position.z) && __infra.lab.world.operations.game.combat?.d?.teams?.tester, null, { timeout: 240000 });
    await p.evaluate(() => { document.querySelector('#ar-buy [data-act="close"]')?.click(); __infra.lab.arenaUI?.buy?.(false); __infra.lab.enter(); });
    await p.waitForTimeout(1500);
    // play the round as a Terrorist, alive (a freeze time of 0 starts the round before you are in it: the side picked, the round restarted)
    for (let k = 0; k < 4; k++) { const st = await p.evaluate(() => { const C = __infra.lab.world.operations.game.combat; return { team: C.d.teams.tester, hp: (C.hp?.tester ?? +(document.querySelector('#gd-hud .health .num')?.textContent || 0)) | 0, down: !!C.down?.tester }; }); if (st.team === 't' && st.hp > 0 && !st.down) break;
      await p.evaluate(async () => { const R = document.getElementById('ar-team'); const btn = R?.querySelector('[data-team="t"]'); if (btn) btn.click(); else await __infra.lab.lan.act({ type: 'arena', action: { type: 'team', team: 't' } }); await new Promise(r => setTimeout(r, 400)); await __infra.lab.lan.act({ type: 'arena', action: { type: 'restart-round' } }); }).catch(() => {}); await p.waitForTimeout(3000); }   // (the side picked on the team menu, as a player does; the round restarted so you are in it)
    await p.evaluate(() => { document.querySelector('#ar-buy [data-act="close"]')?.click(); __infra.lab.arenaUI?.buy?.(false); __infra.lab.enter(); const h = document.getElementById('controls-hint'); if (h) h.style.display = 'none'; const R = document.getElementById('ar-team'); if (R && !R.hidden) { R.querySelector('[data-act="close"]')?.click(); if (!R.hidden) R.hidden = true; } }); await p.waitForTimeout(800);
    { const st = await p.evaluate(() => { const C = __infra.lab.world.operations.game.combat; return { team: C.d.teams.tester, hp: (C.hp?.tester ?? +(document.querySelector('#gd-hud .health .num')?.textContent || 0)) | 0, hpKeys: Object.keys(C.hp || {}).join(','), hud: document.querySelector('#gd-hud .health .num')?.textContent, menu: !document.getElementById('ar-team')?.hidden }; }); check(`${MAP}: playing as a Terrorist, alive, no menu over the view`, st.team === 't' && st.hp > 0 && !st.menu, JSON.stringify(st)); }
    const tris = await p.evaluate(() => __infra.renderer?.info?.render?.triangles || 0); check(`${MAP}: the imported CS2 map is drawn (${(tris / 1e6).toFixed(2)} M triangles)`, tris > 300000, tris);
    // candidate spots: spawns and sites, four directions each
    const C = await p.evaluate(async MAP => { const { ARENA } = await import('./facility-layout.js'); let M = (await import('./arena-maps.js')).ARENA_MAPS[MAP]; if (!M?.t?.length) { try { M = (await import('./arena-maps-more.js')).ARENA_MAPS_MORE?.[MAP] || M; } catch {} }
      const pts = [...(M?.t || []).slice(0, 2), ...(M?.ct || []).slice(0, 2), ...Object.values(M?.sites || {})].map(q => ({ x: ARENA.cx + q[0], z: ARENA.cz + q[1] })); return pts; }, MAP);
    const lum = async () => { const buf = await p.screenshot({ clip: { x: 0, y: 760, width: 1920, height: 160 } }); if (!views.length) writeFileSync(path.join(out, MAP + '-lum0.png'), buf); return lumOf(buf); };   // (the floor just above the HUD's bottom row)
    const views = [];
    for (const q of C) for (const a of [0, 1.57, 3.14, 4.71]) { await p.evaluate(([q, a]) => { __infra.lab.look(q.x, q.z, q.x + Math.cos(a) * 30, 0, q.z + Math.sin(a) * 30); const y = __infra.camera.position.y; __infra.lab.look(q.x, q.z, q.x + Math.cos(a) * 30, y - 6, q.z + Math.sin(a) * 30); }, [q, a]); await p.waitForTimeout(500); views.push({ q, a, L: await lum() }); }
    views.sort((u, v) => u.L - v.L); const pick = { dark: views[0], bright: views[views.length - 1] }; report[MAP] = { dark: pick.dark.L, bright: pick.bright.L, n: views.length };
    console.log(MAP, 'bottom-row luminance: dark', pick.dark.L.toFixed(1), 'bright', pick.bright.L.toFixed(1), 'of', views.length, 'views');
    // the HUD filled: a slot pressed (weapon list), kill feed lines and chat lines in the game's markup, CS2's alert bar
    await p.keyboard.press('Digit2'); await p.waitForTimeout(300);
    await p.evaluate(() => { const f = document.getElementById('ar-feed'); if (f) f.innerHTML = '<p class=""><span class="a" style="color:#eabe54">Tester</span><img class="wi" src="" alt=""><span class="v" style="color:#6f9ce6">Bot Wolf</span></p><p class="mine"><span class="a" style="color:#eabe54">Tester</span><small class="as">+ Bot Ace</small><span class="v" style="color:#6f9ce6">Bot Crasher</span></p>';
      const g = document.getElementById('gd-feed'); if (g) { g.insertAdjacentHTML('beforeend', '<div class="t"><small>(Team) </small><b>Bot Ace</b> <small>@ Long Doors</small>: rush B, no stop</div><div class="ct radio"><b>Bot Wolf</b><small>﹫CT Spawn</small>: Enemy spotted.</div><div class="dmg">Damage Given to "Bot Crasher" - <span class="g">100</span> in 3 hits</div>'); } });
    await p.waitForTimeout(200);
    const facts = await p.evaluate(() => { const hud = document.getElementById('gd-hud'), sel = ['#gd-hp .health .num', '#gd-hp .armor b', '#gd-wp .ammo .num', '#gd-wp .reserve b', '#gd-hud .money b', '#gd-hud .timer b', '#gd-hud .scoreCT', '#gd-hud .scoreT', '#gd-wp .row.sel .nm', '#gd-feed div', '#ar-feed p'];
      const fam = {}, stroke = []; for (const s of sel) { const e = document.querySelector(s); if (!e) continue; const cs = getComputedStyle(e); fam[s] = cs.fontFamily.split(',')[0] + ' ' + cs.fontWeight + ' / ' + cs.textShadow.slice(0, 60); }
      for (const e of [hud, ...hud.querySelectorAll('*'), ...document.querySelectorAll('#ar-feed *, #gd-feed *')]) { const w = getComputedStyle(e).webkitTextStrokeWidth; if (w && w !== '0px') stroke.push(e.className || e.tagName); }
      const loaded = [...document.fonts].filter(f => /GD HUD/.test(f.family) && f.status === 'loaded').map(f => f.weight); return { fam, stroke, loaded, hc: getComputedStyle(hud).getPropertyValue('--hc').trim(), numColor: getComputedStyle(document.querySelector('#gd-hp .health .num')).color }; });
    check(`${MAP}: the HUD font is loaded (weights ${facts.loaded.join(', ')}) and used by every HUD text`, facts.loaded.length >= 2 && Object.values(facts.fam).every(f => /GD HUD/.test(f)), JSON.stringify(facts.fam));
    check(`${MAP}: no text stroke on any HUD text`, facts.stroke.length === 0, facts.stroke.join(' '));
    report[MAP].fam = facts.fam;
    // (review) CS2's bottom gradient (inside #gd-hud) must not paint over the other bottom-of-screen HUD pieces (the kill tally's round badge, the spectator HUD)
    const under = await p.evaluate(() => { const hud = document.getElementById('gd-hud'), hz = +getComputedStyle(hud).zIndex || 0, out = [];
      for (const e of document.querySelectorAll('.gd-ke, #sp-hud')) { const z = +getComputedStyle(e).zIndex || 0, after = !!(hud.compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING); out.push({ el: e.id || e.className.split(' ')[0], z, hz, over: z > hz || (z === hz && after) }); } return out; });
    check(`${MAP}: the round badge and spectator HUD are drawn over the HUD's bottom gradient`, under.length > 0 && under.every(u => u.over), JSON.stringify(under));
    const crops = { bl: { x: 0, y: 900, width: 700, height: 180 }, br: { x: 1300, y: 640, width: 620, height: 440 }, top: { x: 560, y: 0, width: 800, height: 140 }, tr: { x: 1260, y: 60, width: 660, height: 160 }, chat: { x: 0, y: 700, width: 760, height: 260 } };
    for (const k of ['bright', 'dark']) { const v = pick[k]; await p.evaluate(([q, a]) => { __infra.lab.look(q.x, q.z, q.x + Math.cos(a) * 30, 0, q.z + Math.sin(a) * 30); const y = __infra.camera.position.y; __infra.lab.look(q.x, q.z, q.x + Math.cos(a) * 30, y - 6, q.z + Math.sin(a) * 30); }, [v.q, v.a]); await p.keyboard.press('Digit2'); await p.waitForTimeout(700);
      await p.screenshot({ path: path.join(out, `${MAP}-${k}.png`) }); for (const [c, r] of Object.entries(crops)) await p.screenshot({ path: path.join(out, `${MAP}-${k}-${c}.png`), clip: r }); }
    // the HUD colour setting still colours the numbers
    const hc = await p.evaluate(async () => { const P = await import('/gd-hud-prefs.js'), was = P.loadHudPrefs?.() || {}; const keys = Object.keys(was); P.saveHudPrefs({ ...was, color: 9 }); await new Promise(r => setTimeout(r, 400)); const c1 = getComputedStyle(document.querySelector('#gd-hp .health .num')).color; P.saveHudPrefs({ ...was, color: was.color ?? 0 }); await new Promise(r => setTimeout(r, 400)); return { keys, c1, c0: getComputedStyle(document.querySelector('#gd-hp .health .num')).color }; }).catch(e => ({ err: e.message }));
    check(`${MAP}: the HUD colour setting still colours the numbers`, hc.c1 && hc.c1 !== hc.c0, JSON.stringify(hc));
    check(`${MAP}: no page errors`, errs.length === 0, errs.slice(0, 4).join(' | '));
    await p.close(); s.kill();
  }
} finally { await b.close(); writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 1)); }
console.log(failed ? `FAIL: gd-hud-look-shots · ${failed} failed` : 'PASS: gd-hud-look-shots'); process.exit(failed ? 1 : 0);
