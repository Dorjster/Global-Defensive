// Global Defensive's start screen (gd-menu.js): the brand and cards, Settings opened from the menu with Global Defensive's
// rows (radar, HUD and crosshair editors included) and no Infra Simulator ones, Esc / × back to the start screen, the
// Play / Practice / Host / Join / Credits entries, the desktop Join form refusing a room that is not Global Defensive's
// (a stand-in Infra Simulator 53 room: 403 to other pages, no CORS) and "Can't reach" for an empty port, its redirect to a
// Global Defensive room with ?join=, the ?join= link filling the join form, and the desktop Quit card. No page errors.
// (tests/gd-join-check.mjs checks the same refusal and the room's cross-origin answer without a browser.)
//   node tests/browser/gd-start-menu-e2e.mjs <repo-root> <out-dir>
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import { mkdtempSync, mkdirSync, readFileSync } from 'node:fs'; import http from 'node:http'; import os from 'node:os'; import path from 'node:path';
const [root, out] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const server = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'MENU01', HOST_KEY: 'k', GD_DATA_DIR: mkdtempSync(path.join(os.tmpdir(), 'gdm-')) }, stdio: ['ignore', 'pipe', 'pipe'] });
process.on('exit', () => { try { server.kill(); } catch {} });
const port = await new Promise(r => server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) r(+m[1]); }));
const base = 'http://127.0.0.1:' + port;
// A stand-in for an Infra Simulator room: its /api/room (infra-lan-v1, no CORS) and a 403 to other pages, as Infra's room does.
const infra = http.createServer((req, res) => { if (req.headers.origin) { res.writeHead(403, { 'Content-Type': 'application/json' }); res.end('{"error":"Use this server address directly"}'); return; } res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ protocol: 'infra-lan-v1', app: 'infra-simulator' })); });
const infraPort = await new Promise(r => infra.listen(0, '127.0.0.1', () => r(infra.address().port)));
const b = await chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--use-angle=metal', '--mute-audio'] });
let ok = 0, n = 0; const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 400) : '')); };
const errsOf = p => { const e = []; p.on('pageerror', x => e.push(x.message)); return e; };
const open = async (url, desktop) => { const p = await b.newPage({ viewport: { width: 1440, height: 900 } }); const errs = errsOf(p); if (desktop) await p.addInitScript(d => { globalThis.infraDesktop = d === 'quit' ? { quit: async () => { globalThis.__quit = (globalThis.__quit || 0) + 1; return true; } } : {}; }, desktop); await p.goto(url); await p.waitForFunction(() => globalThis.__infra?.lab?.campaignUI, null, { timeout: 60000 }); await p.waitForTimeout(800); return { p, errs }; };

const { p, errs } = await open(base + '/');
const start = await p.evaluate(() => ({ brand: document.querySelector('.ss-brand')?.textContent.trim(), ver: document.getElementById('ss-version')?.textContent, cards: [...document.querySelectorAll('#start-screen [data-start]')].map(b => b.dataset.start), text: document.getElementById('start-screen').innerText, diag: __infraDiagnostics?.().version }));
{ const V = 'v' + JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8')).version; check('brand GLOBAL DEFENSIVE v<package.json version>', start.brand.includes('GLOBAL DEFENSIVE') && start.brand.includes(V) && start.ver === V, start.brand); }
check('b12 menu: Play (Practice · Host LAN · Join LAN under it), Loadout, Settings · Credits (no Quit in a browser)', JSON.stringify(start.cards) === JSON.stringify(['arena', 'practice', 'host', 'join', 'loadout', 'settings', 'credits']), start.cards.join(','));
check('…four big choices at most: Play, Loadout, Settings (Quit in the desktop app)', await p.evaluate(() => [...document.querySelectorAll('#start-screen .ss-card')].map(b => b.dataset.start).join() === 'arena,loadout,settings'));
check('no Infra Simulator modes or text on the start screen', !/Campaign|Payday|Free Build|Challenges|Inspect the facility|INFRA SIMULATOR/i.test(start.text), start.text.slice(0, 200));
check('the menu draws at the start-screen rate (onStartScreen)', await p.evaluate(() => __infra.lab.campaignUI.onStartScreen === true && __infra.lab.campaignUI.startOpen === true));
await p.screenshot({ path: path.join(out, 'start.png') });
{ const inf = await p.evaluate(() => document.getAnimations().filter(a => a.playState === 'running' && a.effect?.getComputedTiming?.().iterations === Infinity && document.getElementById('start-screen').contains(a.effect?.target) && !document.querySelector('#start-screen:not(.ss-art) .ss-bg-grad')?.contains(a.effect?.target)).map(a => a.animationName || '?')); check('b12 review: nothing on the start screen loops forever at rest (over the map art)', inf.length === 0, inf.join(',')); }
// Settings from the menu: Global Defensive's rows.
await p.click('[data-start=settings]'); await p.waitForTimeout(500);
/* (b11 settings: CS2's pages — every page visited, its rows gathered) */ const st = await p.evaluate(() => { const b = document.getElementById('cp-body'), tabs = [...document.querySelectorAll('#cp-nav [data-stab]')].map(x => x.textContent), acc = { body: '', sets: [], pack: false, ctltabs: false, infraBtn: false }; for (const id of ['video', 'audio', 'game', 'kbm', 'crosshair']) { document.querySelector(`#cp-nav [data-stab=${id}]`)?.click(); acc.body += '\n' + b.innerText; acc.sets.push(...[...b.querySelectorAll('[data-set]')].map(x => x.dataset.set)); acc.pack ||= !!b.querySelector('[data-pack]'); acc.ctltabs ||= !!b.querySelector('[data-ctlctx]'); acc.infraBtn ||= !!b.querySelector('[data-go=import-infra]'); } document.querySelector('#cp-nav [data-stab=video]')?.click(); return { open: !document.getElementById('campaign-panel').hidden, start: !document.getElementById('start-screen').hidden, title: document.getElementById('cp-title').textContent, context: document.getElementById('cp-context').textContent, tabs: tabs.join('|'), ...acc }; });
check('Settings opens from the menu: SETTINGS · Global Defensive, CS2\'s pages along the top', st.open && !st.start && st.title === 'SETTINGS' && st.context === 'Global Defensive' && st.tabs === 'Video|Audio|Game|Keyboard / Mouse|Crosshair / Scopes', JSON.stringify({ ...st, body: undefined, sets: undefined }));
const want = ['gdPreset', 'autoRescope', 'viewBob', 'jumpRelease', 'gunHand', 'gdPerf', 'blood', 'tracers', 'hitMarker', 'gdSens', 'fov', 'shadows', 'sunLight', 'fpsCap'], miss = want.filter(k => !st.sets.includes(k));
check('…the Global Defensive rows: Graphics preset, the GD block (jump + release, tracers, hit marker), Video / Mouse', !miss.length, 'missing ' + miss.join(','));
check('…the radar, HUD and crosshair editors (from the menu too), Models and maps, Audio, Controls', /\bRadar( \(Global Defensive\))?\b/i.test(st.body) /* (the radar group's heading is now just "Radar") */ && /HUD \(Global Defensive\)/i.test(st.body) && /Crosshair \(Global Defensive\)/i.test(st.body) && st.pack && /Audio/i.test(st.body) && /Buy menu/.test(st.body), st.body.slice(0, 200));
check('…no Infra Simulator rows (look slider, walk speed, guidance, control tabs, orbit view, aisle)', !st.sets.some(k => ['look', 'speed', 'assistance', 'graphics', 'toggleSprint'].includes(k)) && !st.ctltabs && !/Orbit inspect|clear aisle|Service laptop|Console cable/.test(st.body));
check('…no desktop copy-from-Infra button in a browser', !st.infraBtn);
await p.screenshot({ path: path.join(out, 'settings.png'), fullPage: false });
await p.keyboard.press('Escape'); await p.waitForTimeout(400);
check('Esc closes Settings opened from the menu: back at the start screen', await p.evaluate(() => document.getElementById('campaign-panel').hidden && !document.getElementById('start-screen').hidden && __infra.lab.campaignUI.startOpen));
await p.click('[data-start=settings]'); await p.waitForTimeout(300); await p.click('#cp-close'); await p.waitForTimeout(300);
check('× closes it the same way', await p.evaluate(() => document.getElementById('campaign-panel').hidden && !document.getElementById('start-screen').hidden));
// Play / Practice / Host / Join entries.
await p.click('[data-start=arena]'); await p.waitForSelector('#ss-ar-solo');
const play = await p.evaluate(() => ({ h: document.querySelector('#ss-sub h2')?.textContent, kind: document.getElementById('ss-ar-kind').value, maps: document.getElementById('ss-ar-map').options.length, go: [...document.querySelectorAll('.gd-go button')].map(b => b.firstChild.textContent.trim()), note: document.getElementById('ss-sub').innerText }));
check('Play: the match form (Deathmatch, maps listed, Play solo · Host · Join)', play.h === 'Play' && play.kind === 'dm' && play.maps > 0 && JSON.stringify(play.go) === JSON.stringify(['Play solo', 'Host LAN game', 'Join LAN game']) && !/Campaign|Payday/.test(play.note), JSON.stringify({ ...play, note: undefined }));
await p.click('[data-start=practice]'); await p.waitForFunction(() => document.querySelector('#ss-sub h2')?.textContent === 'Practice');
const pr = await p.evaluate(() => ({ kind: document.getElementById('ss-ar-kind').value, box: !document.getElementById('ss-ar-practice').hidden, maps: document.getElementById('ss-ar-map').options.length }));
check('Practice: the same form, Practice preselected with its options', pr.kind === 'practice' && pr.box && pr.maps > 0, JSON.stringify(pr));
await p.click('[data-start=host]'); await p.waitForFunction(() => document.querySelector('#ss-sub h2')?.textContent === 'Host a LAN game');
check('Host: the same form, the Host button focused', await p.evaluate(() => document.activeElement?.id === 'ss-ar-host'));
await p.click('[data-start=join]'); await p.waitForSelector('#ss-code');
const jn = await p.evaluate(() => ({ h: document.querySelector('#ss-sub h2')?.textContent, title: !!document.getElementById('ss-jtitle'), addr: !!document.getElementById('ss-addr'), name: document.getElementById('ss-jname')?.value }));
check('Join: the game-only form (no engineer title; on the room\'s own page no address field)', jn.h === 'Join a LAN game' && !jn.title && !jn.addr && jn.name === 'Player', JSON.stringify(jn));
await p.click('[data-start=credits]'); await p.waitForTimeout(200);
check('Credits: Global Defensive / created by Darja', await p.evaluate(() => /Global Defensive\s*created by\s*Darja/i.test(document.querySelector('.ss-credits')?.innerText || '')));
// v1.1 redesign: the bundled UI font, the keyboard (↑ ↓, 1–4, Esc back), nothing clipped at laptop sizes, reduced motion.
check('the bundled UI font is loaded (GD UI, offline-safe)', await p.evaluate(async () => { await document.fonts.ready; return document.fonts.check('700 20px "GD UI"') && [...document.fonts].some(f => f.family.replace(/"/g, '') === 'GD UI' && f.status === 'loaded'); }));
await p.keyboard.press('Escape'); await p.waitForTimeout(150);
check('Esc closes the open panel back to the menu (the start screen stays)', await p.evaluate(() => document.getElementById('ss-sub').hidden && !document.getElementById('start-screen').hidden && !document.getElementById('start-screen').classList.contains('ss-has-sub') && __infra.lab.campaignUI.startOpen));
await p.evaluate(() => document.querySelector('#start-screen [data-start=arena]').focus()); await p.keyboard.press('ArrowDown');
check('ArrowDown: Play → Practice', await p.evaluate(() => document.activeElement?.dataset.start === 'practice'));
await p.keyboard.press('ArrowUp'); await p.keyboard.press('ArrowUp');
check('ArrowUp wraps from Play to the last item', await p.evaluate(() => { const it = [...document.querySelectorAll('#start-screen .ss-rail [data-start]')]; return document.activeElement === it[it.length - 1]; }));
await p.keyboard.press('1'); await p.waitForFunction(() => document.querySelector('#ss-sub h2')?.textContent === 'Play', null, { timeout: 5000 }).catch(() => {});
check('key 1 opens Play', await p.evaluate(() => document.querySelector('#ss-sub h2')?.textContent === 'Play' && !document.getElementById('ss-sub').hidden));
await p.evaluate(() => document.getElementById('ss-ar-name').focus()); await p.keyboard.press('2');
check('typing in a field is left alone (2 typed, the panel kept)', await p.evaluate(() => document.getElementById('ss-ar-name').value.endsWith('2') && document.querySelector('#ss-sub h2')?.textContent === 'Play'));
await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); await p.waitForTimeout(150);
check('Esc in a field: leaves the field, the next Esc the panel', await p.evaluate(() => document.getElementById('ss-sub').hidden));
for (const [w, h] of [[1200, 740], [1280, 720], [1366, 768]]) { await p.setViewportSize({ width: w, height: h }); await p.click('[data-start=arena]'); await p.waitForSelector('#ss-ar-solo'); await p.waitForTimeout(450);
  const clip = await p.evaluate(() => [...document.querySelectorAll('#start-screen [data-start], .gd-go button')].map(b => { const r = b.getBoundingClientRect(); return { id: b.dataset.start || b.id, out: r.left < 0 || r.top < 0 || r.right > innerWidth + .5 || r.bottom > innerHeight + .5 || !r.width }; }).filter(x => x.out).map(x => x.id));
  check(`${w}×${h}: no menu item or Play button clipped`, !clip.length, clip.join(',')); }
await p.setViewportSize({ width: 1440, height: 900 });
await p.emulateMedia({ reducedMotion: 'reduce' }); await p.keyboard.press('Escape'); await p.waitForTimeout(100);
check('reduced motion: no animation on the menu', await p.evaluate(() => getComputedStyle(document.querySelector('#start-screen .ss-card')).animationName === 'none' && getComputedStyle(document.querySelector('#start-screen .ss-bg-grad')).animationName === 'none'));
await p.emulateMedia({ reducedMotion: 'no-preference' });
check('no page errors (room page)', errs.length === 0, errs.slice(0, 3).join(' | '));

// The desktop's Join form (address field): an Infra Simulator room is refused, a Global Defensive room is joined.
const d = await open(base + '/', 'desktop');
await d.p.click('[data-start=join]'); await d.p.waitForSelector('#ss-addr');
check('desktop Join: the address field, placeholder on port 8090', await d.p.evaluate(() => /:8090$/.test(document.getElementById('ss-addr').placeholder)));
await d.p.fill('#ss-jname', 'Guest'); await d.p.fill('#ss-code', 'MENU01'); await d.p.fill('#ss-addr', '127.0.0.1:' + infraPort); await d.p.click('#ss-join');
await d.p.waitForFunction(() => /not a Global Defensive game/.test(document.getElementById('ss-join-status')?.textContent || ''), null, { timeout: 10000 }).catch(() => {});
const ref = await d.p.evaluate(() => ({ s: document.getElementById('ss-join-status')?.textContent, at: location.href }));
check('an Infra Simulator room is refused (not joined, still on this page; it will not say what it is to another page, so: may be Infra Simulator)', /not a Global Defensive game/.test(ref.s) && /It may be an Infra Simulator game, or another program on that port/.test(ref.s) && /port 8090/.test(ref.s) && ref.at.startsWith('http://127.0.0.1:' + port), JSON.stringify(ref));
await d.p.fill('#ss-addr', '127.0.0.1:1'); await d.p.click('#ss-join');
await d.p.waitForFunction(() => /Can't reach/.test(document.getElementById('ss-join-status')?.textContent || ''), null, { timeout: 10000 }).catch(() => {});
check('nothing on that port: Can\'t reach (firewall text says Global Defensive)', await d.p.evaluate(() => { const s = document.getElementById('ss-join-status')?.textContent || ''; return /Can't reach/.test(s) && /Global Defensive through the firewall/.test(s) && !/Infra/.test(s); }));
await d.p.fill('#ss-addr', 'localhost:' + port);   // (another origin than this page's 127.0.0.1: the cross-origin probe)
await Promise.all([d.p.waitForURL(u => String(u).startsWith('http://localhost:' + port + '/?join='), { timeout: 15000 }).catch(() => {}), d.p.click('#ss-join')]);
const url = d.p.url();
check('a Global Defensive room: the page goes there with ?join=passcode&name=', url === 'http://localhost:' + port + '/?join=MENU01&name=Guest', url);
await d.p.waitForFunction(() => globalThis.__infra?.lab?.campaignUI, null, { timeout: 60000 }); await d.p.waitForTimeout(800);
const boot = await d.p.evaluate(() => ({ h: document.querySelector('#ss-sub h2')?.textContent, code: document.getElementById('ss-code')?.value, name: document.getElementById('ss-jname')?.value, title: !!document.getElementById('ss-jtitle') }));
check('the ?join= link opens Global Defensive\'s join form, passcode and name filled', boot.h === 'Join a LAN game' && boot.code === 'MENU01' && boot.name === 'Guest' && !boot.title, JSON.stringify(boot));
const q = await open(base + '/', 'quit');
const qc = await q.p.evaluate(() => [...document.querySelectorAll('#start-screen [data-start]')].map(b => b.dataset.start));
await q.p.waitForFunction(() => __infra?.lab?.campaignUI?.startOpen, null, { timeout: 60000 }).catch(() => {}); await q.p.waitForTimeout(300);
await q.p.keyboard.press('4'); await q.p.waitForTimeout(200);
check('desktop app: number key 4 does not quit (Quit has no number key; one stray key never closes the app)', await q.p.evaluate(() => !globalThis.__quit && !document.querySelector('#start-screen [data-start=quit] kbd') && document.querySelector('.ss-keys')?.textContent.includes('1–3')));
await q.p.click('[data-start=quit]'); await q.p.waitForTimeout(200);
check('desktop app: a Quit card that calls infraDesktop.quit()', qc.includes('quit') && await q.p.evaluate(() => globalThis.__quit === 1), qc.join(','));
check('no page errors (desktop pages, before the join)', q.errs.length === 0, q.errs.slice(0, 3).join(' | '));
console.log(ok + '/' + n); await b.close(); infra.close(); server.kill(); process.exit(ok === n ? 0 : 1);
