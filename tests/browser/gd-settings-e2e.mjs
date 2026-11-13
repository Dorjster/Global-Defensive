// Settings in CS2's pages and Graphics quality Auto (b11 settings step), in the real game with the imported CS2 maps:
//   1. the start screen's Settings: CS2's tabs (Video · Audio · Game · Keyboard / Mouse · Crosshair / Scopes), each page's
//      rows, the Video page simple (display rows, brightness, FPS limit, FPS target, graphics quality; the per-effect options
//      folded under "Advanced video"); values picked are saved and still there after a reload; every saved key kept;
//   2. a solo Defuse match (9 bots, the CS2 Dust II when installed; FREEZE TIME 0, the owner's rule), Graphics quality Auto,
//      FPS target 60, on an emulated slow GPU: each preset's frame costs a fixed extra time (busy wait after the render —
//      Ultra 30 / High 22 / Medium 16 / Low 3 / Very Low 0 ms; Auto remembered at High from an earlier run, as a faster
//      machine or an emptier map would leave it). Auto must step down to the highest preset that holds 60,
//      show it in the Esc menu's Settings, never thrash (a trial step up that misses goes straight back and is blocked),
//      and remember it (localStorage 'infra-gd-autoq'); then a preset picked by hand is respected (Auto stops).
// Set GD_ASSETS_DIR / GD_MAPS_DIR to the app folder's assets and maps (without them: the built-in map, which proves little).
//   node tests/browser/gd-settings-e2e.mjs <repo-root> <out-dir> [view=1470x956@2] [cost=<json preset→ms>]
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root, out, ...rest] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const O = Object.fromEntries(rest.map(a => a.split('=')).map(([k, ...v]) => [k, v.join('=')]));
const COST = O.cost ? JSON.parse(O.cost) : { Ultra: 30, High: 22, Medium: 16, Low: 3, 'Very Low': 0 };
const [, W, H, DSF] = /^(\d+)x(\d+)@([\d.]+)$/.exec(O.view || '1470x956@2').map(Number);
const server = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'SETT01', HOST_KEY: 'k', GD_DATA_DIR: mkdtempSync(path.join(os.tmpdir(), 'gds-')), CAMPAIGN_SAVE: path.join(mkdtempSync(path.join(os.tmpdir(), 'gds-')), 's.json') }, stdio: ['ignore', 'pipe', 'pipe'] });
process.on('exit', () => { try { server.kill(); } catch {} });
const base = await new Promise(r => server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) r('http://127.0.0.1:' + m[1]); }));
const b = await chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--mute-audio', '--use-angle=metal', '--ignore-gpu-blocklist', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows'] });
let ok = 0, n = 0; const log = []; const check = (name, c, d = '') => { n++; if (c) ok++; const l = (c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 500) : ''); log.push(l); console.log(l); };
const ctx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: DSF });
const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
await p.addInitScript(() => { if (sessionStorage.getItem('gds-init')) return; sessionStorage.setItem('gds-init', '1'); localStorage.setItem('infra-name', 'Sett'); localStorage.setItem('infra-face-name', 'Sett'); localStorage.setItem('infra-face', 'smile');
  localStorage.setItem('infra-player-preferences', JSON.stringify({ fov: 74, uiScale: 1.15, gdSens: 2.2, autoRescope: false, tracers: 'off', sunLight: 1.2, shadows: 'low' })); });   // (saved values from before: all must survive)
const boot = async () => { await p.waitForFunction(() => globalThis.__infra?.lab?.campaignUI, null, { timeout: 60000 }); await p.waitForTimeout(800); };
await p.goto(base + '/'); await boot();
const prefs = () => p.evaluate(() => JSON.parse(localStorage.getItem('infra-player-preferences') || '{}'));

// ── 1. pages ──
await p.evaluate(() => document.querySelector('[data-start=settings]').click());   /* (the start screen's backdrop animates: a DOM click) */ await p.waitForTimeout(400);
const tabs = await p.evaluate(() => [...document.querySelectorAll('#cp-nav [data-stab]')].map(x => x.textContent).join('|'));
check('CS2\'s tabs along the top (settings.vxml order, csgo_english names)', tabs === 'Video|Audio|Game|Keyboard / Mouse|Crosshair / Scopes', tabs);
const page = () => p.evaluate(() => { const b = document.getElementById('cp-body'), vis = x => { for (let e = x; e && e !== b; e = e.parentElement) if (e.tagName === 'DETAILS' && !e.open && e !== x.closest('summary')?.parentElement) return false; return true; };
  return { cur: document.querySelector('#cp-nav [aria-pressed=true]')?.textContent, heads: [...b.querySelectorAll('h3')].map(h => h.textContent), shown: [...b.querySelectorAll('[data-set],[data-vol]')].filter(vis).map(x => x.dataset.set || 'vol-' + x.dataset.vol), all: [...b.querySelectorAll('[data-set],[data-vol]')].map(x => x.dataset.set || 'vol-' + x.dataset.vol), adv: !!b.querySelector('details[data-key=vid-adv]'), advOpen: !!b.querySelector('details[data-key=vid-adv]')?.open, xh: !!b.querySelector('.xh-preview'), keys: b.querySelectorAll('[data-rebind]').length, text: b.innerText.slice(0, 300) }; });
const v = await page();
check('Video opens first, simple: display rows, brightness, FPS limit, FPS target, graphics quality shown', v.cur === 'Video' && JSON.stringify(v.shown) === JSON.stringify(['gdDisplay', 'gdAspect', 'gdRes', 'gdScale', 'brightness', 'fpsCap', 'gdFpsTarget', 'gdPreset']), JSON.stringify(v.shown));
check('…the per-effect options folded under "Advanced video" (closed)', v.adv && !v.advOpen && ['shadows', 'glow', 'antialias', 'textures', 'filtering', 'detail', 'tonemap', 'resolutionScale', 'fov', 'sunLight'].every(k => v.all.includes(k)), JSON.stringify(v.all));
await p.screenshot({ path: path.join(out, 'settings-video.png') });
const pages = {};
for (const [id, name] of [['audio', 'Audio'], ['game', 'Game'], ['kbm', 'Keyboard / Mouse'], ['crosshair', 'Crosshair / Scopes']]) { await p.click(`#cp-nav [data-stab=${id}]`); await p.waitForTimeout(250); pages[id] = await page(); await p.screenshot({ path: path.join(out, 'settings-' + id + '.png') }); check('tab ' + name + ' shows its page', pages[id].cur === name, JSON.stringify(pages[id].heads)); }
check('Audio: the volumes and music', ['vol-master', 'vol-effects', 'vol-voice', 'vol-music', 'vol-ui'].every(k => pages.audio.all.includes(k)) && pages.audio.heads.includes('Music'), JSON.stringify(pages.audio.all));
check('Game: game options, HUD, radar, models', ['autoRescope', 'viewBob', 'gunHand', 'uiScale'].every(k => pages.game.all.includes(k)), JSON.stringify(pages.game.all));
check('Keyboard / Mouse: sensitivity, reverse mouse, the keys', pages.kbm.all.includes('gdSens') && pages.kbm.all.includes('invertY') && pages.kbm.keys > 10, pages.kbm.keys + ' keys · ' + JSON.stringify(pages.kbm.all));
check('Crosshair / Scopes: the crosshair editor', pages.crosshair.xh, pages.crosshair.text.slice(0, 80));
// change values on two pages
await p.click('#cp-nav [data-stab=video]'); await p.waitForTimeout(250);
await p.selectOption('#cp-body [data-set=gdFpsTarget]', '75'); await p.waitForTimeout(200);
await p.selectOption('#cp-body [data-set=gdPreset]', 'Low'); await p.waitForTimeout(200);
await p.click('#cp-nav [data-stab=kbm]'); await p.waitForTimeout(200); await p.check('#cp-body [data-set=invertY]'); await p.waitForTimeout(200);
await p.click('#cp-nav [data-stab=audio]'); await p.waitForTimeout(200);
const s1 = await prefs();
check('picked values saved (FPS target 75, Low, reverse mouse)', s1.gdFpsTarget === 75 && s1.gdPreset === 'Low' && s1.invertY === true, JSON.stringify({ t: s1.gdFpsTarget, q: s1.gdPreset, i: s1.invertY }));
check('…the advanced options set back to the quality\'s (as a CS2 preset), the other saved values kept', s1.shadows === 'auto' && s1.fov === 74 && s1.uiScale === 1.15 && +s1.gdSens === 2.2 && s1.autoRescope === false && s1.tracers === 'off' && s1.sunLight === 1.2, JSON.stringify(s1));
// Auto found High for 60 FPS on this GPU last time (infra-gd-autoq): the match starts there and must step down from it
await p.evaluate(() => localStorage.setItem('infra-gd-autoq', JSON.stringify({ gpu: globalThis.__infraDiagnostics().gpu, t: { 60: { preset: 'High', fails: {} } } })));
await p.reload(); await boot();
await p.evaluate(() => document.querySelector('[data-start=settings]').click());   /* (the start screen's backdrop animates: a DOM click) */ await p.waitForTimeout(400);
const rv = await p.evaluate(() => ({ cur: document.querySelector('#cp-nav [aria-pressed=true]')?.textContent, t: document.querySelector('#cp-body [data-set=gdFpsTarget]')?.value, q: document.querySelector('#cp-body [data-set=gdPreset]')?.value, st: document.querySelector('#cp-body [data-autoq]')?.textContent }));
check('after a reload: still FPS target 75 and Low (shown as picked)', rv.t === '75' && rv.q === 'Low' && /Low as you picked it/.test(rv.st), JSON.stringify(rv));
await p.click('#cp-nav [data-stab=kbm]'); await p.waitForTimeout(200);
check('…reverse mouse still on, sensitivity 2.2', await p.evaluate(() => document.querySelector('#cp-body [data-set=invertY]')?.checked && +document.querySelector('#cp-body [data-set=gdSens]')?.value === 2.2));
// back to Auto, target 60 for the match
await p.click('#cp-nav [data-stab=video]'); await p.waitForTimeout(200);
await p.selectOption('#cp-body [data-set=gdPreset]', 'auto'); await p.selectOption('#cp-body [data-set=gdFpsTarget]', '60'); await p.waitForTimeout(200);
check('Graphics quality Auto and FPS target 60 saved', await prefs().then(s => s.gdPreset === 'auto' && s.gdFpsTarget === 60));
await p.click('#cp-close'); await p.waitForTimeout(300);

// ── 2. Auto in a match on an emulated slow GPU ──
await p.evaluate(() => document.querySelector('[data-start=arena]').click()); await p.waitForTimeout(500);
await p.selectOption('#ss-ar-kind', 'defuse'); await p.waitForTimeout(300);
const options = await p.evaluate(() => [...document.querySelectorAll('#ss-ar-map option')].map(o => o.value));
const map = ['dust2', 'mirage', 'inferno'].find(m => options.includes(m)) || options[0];
await p.selectOption('#ss-ar-map', map); await p.selectOption('#ss-ar-bots', '9');
await p.evaluate(() => document.getElementById('ss-ar-solo').click());
await p.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.arenaScene?.inArena(__infra.camera.position.z) && __infra.lab.world.operations.game.combat?.d?.teams?.sett, null, { timeout: 300000 });
const act = a => p.evaluate(a => Promise.resolve(__infra.lab.lan.act({ type: 'arena', action: a })).then(r => r?.error ? 'ERR ' + r.error : (r?.message || r?.result || 'ok')).catch(e => 'ERR ' + e), a);
console.log('rules', await act({ type: 'settings', freeze: 0 }), 'restart', await act({ type: 'restart' }));   // (the owner's rule: freeze time 0)
await p.waitForTimeout(2500);
const info = await p.evaluate(() => ({ map: __infra.lab.world.operations.game.arena?.map, file: !!__infra.lab.arenaScene?.boxes?.nadeMesh, tris: __infra.renderer.info.render.triangles, freeze: __infra.lab.world.operations.game.combat?.d?.rules?.freeze ?? __infra.lab.world.operations.game.combat?.d?.freeze, auto: { ...__infra.gdAuto.status, changes: undefined }, gpu: __infra.renderer.getContext().getParameter(0x1F01) }));
console.log('match', JSON.stringify(info));
check('Auto starts where it was found last time on this GPU (High)', info.auto.preset === 'High', info.auto.preset);
check('the CS2 map file is drawn (imported assets)', info.file && info.tris > 1e6, JSON.stringify({ map: info.map, file: info.file, tris: info.tris }));
// the slow GPU: every frame of a preset costs its extra time (after the render, on the frame's clock); faster judging (60 s → 15 s up, 30 s trial)
await p.evaluate(cost => { const g = __infra.gfx, f = g.render, q = __infra.gdAuto; globalThis.__cost = cost; g.render = function () { const r = f.apply(this, arguments); const ms = globalThis.__cost[__infra.scene.userData.gdPreset?.name] || 0, t = performance.now(); while (performance.now() - t < ms); return r; }; q.K.upClean = 15000; q.K.trial = 12000; }, COST);
const t0 = Date.now(), trace = []; let lastN = 0;
const keepPlaying = () => p.evaluate(() => { const m = document.getElementById('gd-menu'); if (m && !m.hidden) [...m.querySelectorAll('button')].find(b => /resume/i.test(b.textContent))?.click(); __infra.lab.campaignUI?.close?.(); __infra.lab.arenaUI?.buy?.(false); __infra.lab.enter?.(); }).catch(() => {});
const stat = () => p.evaluate(() => { const s = __infra.gdAuto.status; return { preset: s.preset, fps: s.fps, late: s.lateFrac, state: s.state, pending: s.pending, changes: s.changes.map(c => c.from + '→' + c.to + ' (' + c.why + ')'), drawn: __infra.scene.userData.gdPreset?.name || null }; });
for (let i = 0; i < 70; i++) { await keepPlaying(); await p.waitForTimeout(2000); const s = await stat(); trace.push({ t: Math.round((Date.now() - t0) / 1000), ...s, changes: s.changes.length }); if (s.changes.length !== lastN) { lastN = s.changes.length; console.log('  t=' + trace.at(-1).t + 's', JSON.stringify(s)); } }
const fin = await stat(); console.log('final', JSON.stringify(fin));
check('Auto converged on Low (the highest preset holding 60 on this emulated GPU: Medium\'s 16 ms extra misses)', fin.preset === 'Low', JSON.stringify(fin));
check('…stepped down quickly (first change within 45 s of play: one far-under window after the 6 s settle, applied at a quiet moment or after 20 s)', trace.find(x => x.changes > 0)?.t <= 45, JSON.stringify(trace.slice(0, 12).map(x => x.t + ':' + x.preset)));
const ups = fin.changes.filter(c => /headroom/.test(c)).length;
check('…never thrashed: at most one trial step up in 140 s, gone back at once and blocked (backoff)', ups <= 1 && fin.changes.length <= 4, JSON.stringify(fin.changes));
check('…holds 60 at Low (last window)', fin.fps >= 54, fin.fps + ' fps');
const mem = await p.evaluate(() => JSON.parse(localStorage.getItem('infra-gd-autoq') || 'null'));
check('…remembered for this computer\'s GPU (infra-gd-autoq: target 60 → Low)', mem?.t?.['60']?.preset === 'Low' && mem.gpu, JSON.stringify(mem));
// the Esc menu's Settings shows what Auto chose
await p.evaluate(() => __infra.lab.campaignUI.key?.('escape')); await p.waitForTimeout(400);
await p.evaluate(() => document.querySelector('#gd-menu [data-gm=settings]')?.click()); await p.waitForTimeout(600);
const esc = await p.evaluate(() => ({ tabs: [...document.querySelectorAll('#cp-nav [data-stab]')].map(x => x.textContent).join('|'), st: document.querySelector('#cp-body [data-autoq]')?.textContent, opt: document.querySelector('#cp-body [data-set=gdPreset] option[value=auto]')?.textContent }));
await p.screenshot({ path: path.join(out, 'esc-settings-auto.png') });
check('in-match Esc → Settings: the same pages, "Auto: Low for 60 FPS" shown', esc.tabs === 'Video|Audio|Game|Keyboard / Mouse|Crosshair / Scopes' && /Auto: Low for 60 FPS/.test(esc.st) && /Auto · Low/.test(esc.opt), JSON.stringify(esc));
// a preset picked by hand: respected, Auto no longer moves it
await p.selectOption('#cp-body [data-set=gdPreset]', 'High'); await p.waitForTimeout(300); await p.evaluate(() => __infra.lab.campaignUI?.close?.()); await keepPlaying();
await p.waitForTimeout(12000);
const hand = await p.evaluate(() => ({ drawn: __infra.scene.userData.gdPreset?.name || null, label: __infraDiagnostics?.().preset, on: null, n: __infra.gdAuto.status.changes.length, autoPreset: __infra.gdAuto.status.preset, state: __infra.gdAuto.status.state }));
check('a preset picked by hand (High) is respected: drawn at High, Auto paused (no change)', hand.drawn === 'High' && hand.n === fin.changes.length && hand.state === 'paused', JSON.stringify(hand));
const drawnRow = await p.evaluate(() => document.getElementById('gd-perf')?.textContent || '');
console.log('perf line', drawnRow.slice(0, 200));
check('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
writeFileSync(path.join(out, 'settings-e2e.json'), JSON.stringify({ info, trace, fin, mem, esc, hand, log }, null, 1));
console.log(ok + '/' + n + ' gd-settings-e2e'); await b.close(); process.exit(ok === n ? 0 : 1);
