// Global Defensive's team HUD and team pick (arena-ui.js, v1.1): in a Defuse match with bots —
//  · CS2's team select: on entering, the M menu opens by itself and you are on no side (watching) until you pick; 1 in
//    the freeze puts you on T at once;
//  · the freeze-time TEAM EQUIPMENT panel (gd-team-loadout.js): shown in the freeze, your side's rows only (never an
//    enemy's name), faded out once the round is live;
//  · the M menu: CHOOSE TEAM with two side cards (counts = the room's d.teams), Auto-select and Spectate, a portrait or
//    the silhouette, ← → between the cards, 2 moves you to CT (next round: pending), the game's number keys swallowed
//    while it is open (the gun in hand unchanged), Esc closes it, the panel fits 1280×720, 1920×1080 and 4:3 bars at
//    1366×768;
//  · team mate tags (gd-team-tags.js) in the live round: only living team mates, never an enemy's name.
// No page errors.
//   node tests/browser/gd-team-menu-e2e.mjs <repo-root> <out-dir>
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import { mkdtempSync, mkdirSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root, out] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const server = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'TEAM01', HOST_KEY: 'k', GD_DATA_DIR: mkdtempSync(path.join(os.tmpdir(), 'gdt-')) }, stdio: ['ignore', 'pipe', 'inherit'] });
process.on('exit', () => { try { server.kill(); } catch {} });
const base = await new Promise(r => server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) r('http://127.0.0.1:' + m[1]); }));
let ok = 0, n = 0; const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 300) : '')); }; const errs = [];
const bw = await chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--use-angle=metal', '--mute-audio'] });
const p = await bw.newPage({ viewport: { width: 1280, height: 720 } }); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
await p.addInitScript(() => { localStorage.setItem('infra-name', 'Ann'); });
await p.goto(base + '/'); await p.waitForFunction(() => globalThis.__infra?.lab?.campaignUI, null, { timeout: 60000 }); await p.waitForTimeout(600);
await p.click('[data-start=arena]'); await p.waitForSelector('#ss-ar-solo');
await p.selectOption('#ss-ar-kind', 'defuse'); await p.waitForTimeout(100); await p.selectOption('#ss-ar-bots', '3');
await p.evaluate(() => { document.querySelector('details.gd-more').open = true; document.getElementById('ss-ar-freeze').value = '15'; });
await p.click('#ss-ar-solo');
await p.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.arenaUI?.defuse && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), null, { timeout: 90000 });
const S = () => p.evaluate(() => { const A = __infra.lab.arenaUI, d = A.defuse, me = 'ann', mine = d?.teams?.[me]; return { phase: d?.round?.phase, mine, teams: { ...(d?.teams || {}) }, pending: d?.pending?.[me] || null }; });
// ── CS2's team select: entering the match, the pick opens by itself and you are on no side until you choose ─────────
await p.waitForFunction(() => __infra.lab.arenaUI.teamOpen, null, { timeout: 5000 }).catch(() => {});
const e0 = await p.evaluate(() => ({ open: __infra.lab.arenaUI.teamOpen, mine: __infra.lab.arenaUI.defuse?.teams?.ann ?? null, phase: __infra.lab.arenaUI.defuse?.round?.phase }));
check('entering the match: the team pick opens by itself, you on no side (watching)', e0.open && e0.mine === 'spec', JSON.stringify(e0));
await p.keyboard.press('Digit1'); await p.waitForFunction(() => __infra.lab.arenaUI.defuse?.teams?.ann === 't', null, { timeout: 5000 }).catch(() => {});
check('1 in the freeze: you join the Terrorists at once', await p.evaluate(() => __infra.lab.arenaUI.defuse?.teams?.ann) === 't');
await p.keyboard.press('Escape'); await p.waitForTimeout(300);
// ── the freeze: the team equipment panel ─────────────────────────────────────────────────────────────────────────────
await p.waitForFunction(() => __infra.lab.arenaUI.defuse?.round?.phase === 'freeze' && document.getElementById('gd-tl')?.classList.contains('on'), null, { timeout: 20000 }).catch(() => {});
const s0 = await S(), tl = await p.evaluate(() => { const el = document.getElementById('gd-tl'); return { on: !!el?.classList.contains('on'), text: el?.innerText || '', rows: el ? el.querySelectorAll('.r').length : 0 }; });
const mates = Object.entries(s0.teams).filter(([, t]) => t === s0.mine).map(([k]) => k), foes = Object.entries(s0.teams).filter(([, t]) => t !== s0.mine && (t === 't' || t === 'ct')).map(([k]) => k);
check('freeze: the team equipment panel shows your side', tl.on && tl.rows === mates.length && /TEAM EQUIPMENT/i.test(tl.text), JSON.stringify({ ...tl, text: tl.text.slice(0, 120), mates, phase: s0.phase }));
check('…never an enemy\'s name in it', foes.length > 0 && !foes.some(k => tl.text.toLowerCase().includes(k)), foes.join(','));
// ── the M menu ────────────────────────────────────────────────────────────────────────────────────────────────────
const gunBefore = await p.evaluate(() => __infra.lab.pistol?.current?.id ?? __infra.lab.pistol?.equipped ?? null);
await p.evaluate(() => __infra.lab.arenaUI.teamMenu(true)); await p.waitForTimeout(400);
const tm = await p.evaluate(() => { const R = document.getElementById('ar-team'), cnt = s => +R.querySelector(`.side.${s} .cnt`)?.firstChild?.textContent; return { open: !R.hidden, h: R.querySelector('h2')?.textContent, sides: [...R.querySelectorAll('[data-team]')].map(b => b.dataset.team), auto: !!R.querySelector('[data-auto]'), spec: !!R.querySelector('[data-team=spec]'), t: cnt('t'), ct: cnt('ct'), focus: document.activeElement?.dataset?.team || null, sil: R.querySelectorAll('.ag-sil').length }; });
const count = s => Object.values(s0.teams).filter(t => t === s).length;
check('M: CHOOSE TEAM with two side cards, Auto-select and Spectate', tm.open && tm.h === 'CHOOSE TEAM' && tm.sides.includes('t') && tm.sides.includes('ct') && tm.auto && tm.spec, JSON.stringify(tm));
check('…the counts are the room\'s', tm.t === count('t') && tm.ct === count('ct'), JSON.stringify({ shown: [tm.t, tm.ct], room: [count('t'), count('ct')] }));
check('…focus on your side\'s card', tm.focus === s0.mine, tm.focus);
await p.waitForFunction(() => [...document.querySelectorAll('#ar-team img.ag')].some(i => !i.hidden && i.naturalWidth > 0), null, { timeout: 8000 }).catch(() => {});
const art = await p.evaluate(() => [...document.querySelectorAll('#ar-team .side .art')].map(a => ({ img: !!a.querySelector('img.ag:not([hidden])')?.naturalWidth, sil: !!a.querySelector('.ag-sil') && getComputedStyle(a.querySelector('.ag-sil')).display !== 'none' })));
check('…each card a portrait (rendered from the match\'s models) or the silhouette', art.length === 2 && art.every(a => a.img || a.sil), JSON.stringify(art));
check('…a portrait rendered (this machine has WebGL)', art.some(a => a.img), JSON.stringify(art));
await p.keyboard.press('ArrowRight'); const f1 = await p.evaluate(() => document.activeElement?.dataset?.team); await p.keyboard.press('ArrowLeft'); const f2 = await p.evaluate(() => document.activeElement?.dataset?.team);
check('← →: between the side cards', f1 && f2 && f1 !== f2, f1 + ' / ' + f2);
for (const k of ['Digit3', 'Digit4', 'Digit7', 'Digit8', 'KeyG', 'KeyQ']) await p.keyboard.press(k);
await p.waitForTimeout(200);
check('the game\'s keys never reach the game behind it (gun unchanged)', await p.evaluate(() => __infra.lab.pistol?.current?.id ?? __infra.lab.pistol?.equipped ?? null) === gunBefore && await p.evaluate(() => __infra.lab.arenaUI.teamOpen), gunBefore);
const other = s0.mine === 't' ? 'ct' : 't'; await p.keyboard.press(other === 't' ? 'Digit1' : 'Digit2'); await p.waitForTimeout(600);
const s1 = await S(), pend = await p.evaluate(o => !!document.querySelector(`#ar-team .side.${o}.pend, #ar-team .side.${o}.on`), other);
check(`${other === 't' ? '1' : '2'}: you move to the other side (in the freeze: next round)`, (s1.pending === other || s1.mine === other), JSON.stringify({ pending: s1.pending, mine: s1.mine }));
check('…and the menu closes itself on the pick (b6: CS2-simple)', await p.evaluate(() => !__infra.lab.arenaUI.teamOpen && document.getElementById('ar-team').hidden));
await p.evaluate(() => { __infra.lab.campaignUI?.close?.(); __infra.lab.arenaUI.teamMenu(true); }); await p.waitForTimeout(300); check('…M opens it again, the move marked', await p.evaluate(o => !!document.querySelector(`#ar-team .side.${o}.pend, #ar-team .side.${o}.on`), other));
for (const [w, h, bars] of [[1280, 720, false], [1920, 1080, false], [1366, 768, true]]) {
  await p.setViewportSize({ width: w, height: h }); if (bars) await p.evaluate(async () => { const m = await import('./player-preferences.js'), s = m.loadPreferences(); Object.assign(s, { gdAspect: '4:3', gdScale: 'bars' }); delete s.gdRes; m.savePreferences(s); await new Promise(r => setTimeout(r, 400)); });   // (as gd-aspect-e2e's setVideo)
  await p.waitForTimeout(400); const fit = await p.evaluate(() => { const r = document.querySelector('#ar-team>div').getBoundingClientRect(); const b = document.body.classList.contains('gd-bars') ? document.body.getBoundingClientRect() : { left: 0, top: 0, right: innerWidth, bottom: innerHeight }; return { r: [r.left, r.top, r.right, r.bottom].map(Math.round), bars: document.body.classList.contains('gd-bars'), inside: r.left >= b.left - .5 && r.top >= b.top - .5 && r.right <= b.right + .5 && r.bottom <= b.bottom + .5 && r.right <= innerWidth && r.bottom <= innerHeight }; });
  check(`${w}×${h}${bars ? ' (4:3 black bars)' : ''}: the team pick fits the ${bars ? 'picture' : 'window'}`, fit.inside && (!bars || fit.bars), JSON.stringify(fit)); }
await p.evaluate(async () => { const m = await import('./player-preferences.js'), s = m.loadPreferences(); delete s.gdAspect; delete s.gdScale; m.savePreferences(s); await new Promise(r => setTimeout(r, 300)); });
await p.setViewportSize({ width: 1280, height: 720 }); await p.screenshot({ path: path.join(out, 'team-menu.jpg'), quality: 70 });
for (let i = 0; i < 3 && await p.evaluate(() => !!__infra.lab.campaignUI?.gdMenuOpen); i++) { await p.keyboard.press('Escape'); await p.waitForTimeout(300); }   // (b6: the pick closed the menu, and headless Chrome has no pointer lock to go back to, so the game's Esc menu opened: shut first)
await p.evaluate(() => __infra.lab.arenaUI.teamMenu(true)); await p.waitForTimeout(300);
await p.keyboard.press('Escape'); await p.waitForTimeout(300);
check('Esc closes the team pick', await p.evaluate(() => !__infra.lab.arenaUI.teamOpen && document.getElementById('ar-team').hidden));
// ── live: the panel fades out, the tags show team mates only ────────────────────────────────────────────────────────
await p.waitForFunction(() => __infra.lab.arenaUI.defuse?.round?.phase === 'live', null, { timeout: 30000 }).catch(() => {});
await p.waitForTimeout(700);
const live = await p.evaluate(() => { const d = __infra.lab.arenaUI.defuse, mine = d.teams.ann, tg = [...document.querySelectorAll('#gd-tags .tg')].filter(t => !t.hidden).map(t => t.querySelector('b').textContent.toLowerCase()); return { phase: d.round.phase, panel: document.getElementById('gd-tl')?.classList.contains('on'), tags: tg, mine, teams: d.teams, down: Object.keys(__infra.world?.operations?.game?.combat?.down || {}) }; });
check('live: the equipment panel faded out', live.phase === 'live' && !live.panel, JSON.stringify({ phase: live.phase, panel: live.panel }));
check('live: tags name only team mates (never an enemy, never you)', live.tags.every(k => live.teams[k] === live.mine && k !== 'ann'), JSON.stringify(live.tags));
// A living team mate whose head is in front of the camera (well inside the picture) must have a tag; none in view is
// reported, not passed silently as a tag check.
const view = await p.evaluate(() => { const d = __infra.lab.arenaUI.defuse, mine = d.teams.ann, C = __infra.world?.operations?.game?.combat, now = Date.now(), cam = __infra.camera; cam.updateMatrixWorld(); const inView = [], seen = [];
  for (const m of __infra.lab.lan.models.values()) { if (!m?.g || !m.pname) continue; const k = m.pname.trim().toLowerCase(); if (k === 'ann' || d.teams[k] !== mine || (C?.down?.[k]?.until || 0) > now || m.activeVis === false) continue;
    const v = m.g.position.clone(); v.y += 1.5; v.project(cam); seen.push([k, +v.x.toFixed(2), +v.y.toFixed(2), +v.z.toFixed(3)]); if (v.z < 1 && Math.abs(v.x) < .8 && Math.abs(v.y) < .8) inView.push(k); }
  return { inView, seen, tags: [...document.querySelectorAll('#gd-tags .tg')].filter(t => !t.hidden).map(t => t.querySelector('b').textContent.toLowerCase()) }; });
check(view.inView.length ? 'live: every team mate in view has a tag' : 'live: no team mate in view (tag presence not testable this run)', view.inView.every(k => view.tags.includes(k)), JSON.stringify(view));
check('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
console.log(`${ok}/${n}`); await bw.close(); server.kill(); process.exit(ok === n ? 0 : 1);
