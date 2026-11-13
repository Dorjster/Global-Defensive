// Global Defensive · CS2's radio in a real, MUTED browser (Defuse on Dust II, one T bot and one CT bot): the radio panel
// (Z → 2 "Command Radio Message" → 1 "GO") sends CS2's "Go go go!", the feed shows CS2's line (name﹫place: text, no
// "[Radio]"), your own call's voice line plays once (2D; counted, not heard), a second call inside 1.5 s is refused, the
// T bot answers the command with its chatter ("Affirmative", voice only, its radio icon shown), the chat wheel (hold X,
// mouse up, let go) sends its top segment ("Need Backup"), and a CT player (a second client of the room) never receives a
// T radio call. Nothing is heard: Chrome runs with --mute-audio; the checks read the game's own counters (arena-ui
// radioVoStats / radioIconStats, gd-sounds voiceStats).
//   node tests/browser/gd-radio-e2e.mjs <repo> <out> [assets dir with the vo.radio / vo.bot import — default: the app folder]
// The room gets a temporary assets folder holding only the vo.radio / vo.bot entries (copied from that one; never written to).
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, copyFileSync, existsSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root, out, src0] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const src = src0 || path.join(os.homedir(), 'Library/Application Support/Global Defensive/assets'), assets = mkdtempSync(path.join(os.tmpdir(), 'gd-radio-assets-'));
let imported = false;
try { const man = JSON.parse(readFileSync(path.join(src, 'manifest.json'), 'utf8')), G = man.models?.gdSounds || {}, S = man.models?.sounds || {}, gd = {}, snd = {};
  for (const [id, e] of Object.entries(G)) if (/^vo\.(radio|bot)\.(sas|phoenix)$/.test(id) && e?.files?.length) { gd[id] = e; for (const f of e.files) if (S[f] && existsSync(path.join(src, S[f].file))) { snd[f] = S[f]; mkdirSync(path.dirname(path.join(assets, S[f].file)), { recursive: true }); copyFileSync(path.join(src, S[f].file), path.join(assets, S[f].file)); } }
  imported = Object.keys(gd).length > 0; writeFileSync(path.join(assets, 'manifest.json'), JSON.stringify({ hash: 'rv' + Date.now().toString(36), models: { sounds: snd, gdSounds: gd } })); }
catch { writeFileSync(path.join(assets, 'manifest.json'), JSON.stringify({ hash: 'rv0', models: {} })); }
const server = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'RAD001', HOST_KEY: 'k', GD_ASSETS_DIR: assets, CAMPAIGN_SAVE: path.join(mkdtempSync(path.join(os.tmpdir(), 'rad-')), 's.json') }, stdio: ['ignore', 'pipe', 'pipe'] });
process.on('exit', () => { try { server.kill(); } catch {} });
const base = await new Promise(r => server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) r('http://127.0.0.1:' + m[1]); }));
const b = await chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--mute-audio', '--use-angle=metal', '--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } }); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
let ok = 0, n = 0; const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 300) : '')); };
await p.addInitScript(() => { localStorage.setItem('infra-name', 'Vox'); localStorage.setItem('infra-face-name', 'Vox'); localStorage.setItem('infra-face', 'smile'); });
await p.goto(base + '/'); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 60000 }); await p.waitForTimeout(1200);
await p.evaluate(() => document.querySelector('[data-start=arena]').click()); await p.waitForTimeout(400);
await p.selectOption('#ss-ar-kind', 'defuse'); await p.selectOption('#ss-ar-map', 'dust2'); await p.selectOption('#ss-ar-bots', '2').catch(() => p.selectOption('#ss-ar-bots', '1')); await p.evaluate(() => document.getElementById('ss-ar-solo').click());
await p.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.arenaScene?.inArena(__infra.camera.position.z) && __infra.lab.world.operations.game.combat?.d?.teams?.vox, null, { timeout: 40000 });
await p.evaluate(() => { const e = document.getElementById('ar-team'); if (e && !e.hidden) __infra.lab.arenaUI?.teamMenu?.(false); });
if (await p.evaluate(() => __infra.lab.world.operations.game.combat.d.teams.vox) === 'spec') await p.evaluate(() => __infra.lab.lan.act({ type: 'arena', action: { type: 'team', team: 't' } }));
// A second client of the room: Cy, on the Counter-Terrorists (the enemy) — listens on the room's event stream.
const post = (route, body, token) => fetch(base + '/api/' + route, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { 'X-Player-Token': token } : {}) }, body: JSON.stringify(body) }).then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
const cy = (await post('join', { code: 'RAD001', name: 'Cy' })).body, cyGot = [], ctl = new AbortController();
fetch(base + '/api/events?token=' + cy.token, { signal: ctl.signal }).then(async r => { const rd = r.body.getReader(), dec = new TextDecoder(); let buf = ''; for (;;) { const { value, done } = await rd.read(); if (done) break; buf += dec.decode(value); let i; while ((i = buf.indexOf('\n\n')) >= 0) { const ev = buf.slice(0, i); buf = buf.slice(i + 2); if (/^event: comms/m.test(ev)) cyGot.push(JSON.parse(ev.split('\ndata: ')[1])); } } }).catch(() => {});
await post('arena-ready', { map: 'dust2' }, cy.token); await post('action', { action: { type: 'arena', action: { type: 'team', team: 'ct' } } }, cy.token);
await p.waitForFunction(() => { const C = __infra.lab.world.operations.game.combat, r = C.d.round; return C.d.teams.vox === 't' && (r.phase === 'freeze' || r.phase === 'live'); }, null, { timeout: 60000 }).catch(() => {});
const T0 = await p.evaluate(() => ({ ...__infra.lab.world.operations.game.combat.d.teams }));
check('in a Defuse match on T, with a T bot and a CT bot', T0.vox === 't' && Object.entries(T0).some(([k, s]) => /^bot /.test(k) && s === 't'), JSON.stringify(T0));
await p.waitForFunction(() => __infra.lab.world.operations.game.combat.d.round.phase === 'live', null, { timeout: 25000 }).catch(() => {});
await p.evaluate(() => __infra.lab.enter()); await p.waitForTimeout(600);
await p.evaluate(() => { globalThis.__radioMsgs = []; addEventListener('gd-radio-msg', e => __radioMsgs.push(e.detail)); });
const stats = () => p.evaluate(async () => { const G = await import('/gd-sounds.js'), U = __infra.lab.arenaUI; return { vo: { ...U.radioVoStats }, icon: { ...U.radioIconStats }, kept: U.radioVoKept, feed: [...document.querySelectorAll('#gd-feed div')].map(d => d.textContent), started: G.voiceStats.started, radio: G.radioVoEvent('t'), bot: G.radioVoEvent('t', true), msgs: __radioMsgs.map(m => [m.name, m.team, m.cn, m.vo, m.text, !!m.bot, m.callout]), panel: !document.getElementById('gd-radio').hidden, panelText: document.getElementById('gd-radio').textContent }; });
const S0 = await stats(); check('the radio and bot chatter imports are in the room (or the check runs silent)', !imported || (S0.radio === 'vo.radio.phoenix' && S0.bot === 'vo.bot.phoenix'), JSON.stringify([S0.radio, S0.bot, imported]));
// Z → 2 → 1: CS2's radio panel, "Command Radio Message", GO.
await p.evaluate(() => { if (__infra.lab.arenaUI?.teamOpen) __infra.lab.arenaUI.teamMenu(false); document.activeElement?.blur?.(); });   // (the team pick, opened when Cy joined, takes Z / X / digits while it is open)
for (let i = 0; i < 3 && !(await p.evaluate(() => __comms.radioOpen)); i++) { await p.keyboard.press('KeyZ'); await p.waitForTimeout(300); }   // (the game takes keys once the match view is live)
let S = await stats(); check('Z opens CS2\'s radio panel (its four groups, 0. Exit)', S.panel && /Radio Message/.test(S.panelText) && /Command Radio Message/.test(S.panelText) && /0\. Exit/.test(S.panelText), S.panelText);
await p.keyboard.press('Digit2'); await p.waitForTimeout(150); S = await stats(); check('2: the Command group (GO, Fall Back, Stick Together Team, …)', /GO/.test(S.panelText) && /Fall Back/.test(S.panelText) && /Stick Together Team/.test(S.panelText), S.panelText);
const place = await p.evaluate(() => String(__comms.calloutFn?.() || ''));   // (your place as this computer's radar names it — '' where the radar has no name)
await p.keyboard.press('Digit1'); await p.waitForTimeout(700); S = await stats();
const mine = S.msgs.find(m => m[0] === 'Vox');
check('the room built CS2\'s line: "Go go go!", Radio.GoGoGo, a voice take', mine && mine[4] === 'Go go go!' && mine[2] === 'Radio.GoGoGo' && mine[3] === 0, JSON.stringify(S.msgs));
{ const P = await p.evaluate(async () => { const R = await import('/gd-radar-art.js'), AM = await import('/arena-maps.js'), FL = await import('/facility-layout.js'), c = __infra.camera.position, A = FL.ARENA, M = AM.ARENA_MAPS[__infra.lab.world.operations.game.arena.map];
    const here = R.locationOf(M, c.x - A.cx, c.z - A.cz, c.y - 9.7), k = R.calloutsOf(M).find(q => q.y !== undefined), o = c.clone(); c.set(k.x + A.cx, k.y + 9.7, k.z + A.cz); const at = String(__comms.calloutFn?.() || ''); c.copy(o); return { here, want: k.name, at }; });   // (your eye moved onto a radar place for one call, then back)
  check('your place: the radar\'s name for where your eye is (\'\' only where the radar names nothing, as at this spawn), and a named spot gives its name', place === P.here && P.at === P.want && P.at !== '', JSON.stringify([place, P])); }
check('the feed: CS2\'s line, name﹫place: text — no [Radio] tag', S.feed.includes('Vox' + (place ? '\uFE6B' + place : '') + ': Go go go!') && mine?.[6] === place && !S.feed.some(t => /\[Radio\]/.test(t)), JSON.stringify([S.feed, place]));
if (imported) check('your own call\'s voice line played once (muted: counted)', S.vo.voiced === 1 && S.vo.lastConcept === 'Radio.GoGoGo' && S.started > S0.started, JSON.stringify(S.vo));
else check('no import: nothing voiced', S.vo.voiced === 0, JSON.stringify(S.vo));
check('the panel closed after the pick', !S.panel);
// A second call inside 1.5 s: refused by the room.
await p.keyboard.press('KeyZ'); await p.keyboard.press('Digit4'); await p.keyboard.press('Digit1'); await p.waitForTimeout(400); S = await stats();
check('a second call within 1.5 s is refused', S.msgs.filter(m => m[0] === 'Vox').length === 1, JSON.stringify(S.msgs));
// The T bot answers "GO" with its chatter: Affirmative, voice only, its radio icon.
await p.waitForFunction(() => __radioMsgs.some(m => m.bot && m.cn === 'Affirmative'), null, { timeout: 4000 }).catch(() => {}); await p.waitForTimeout(200); S = await stats();
const rep = S.msgs.find(m => m[5] && m[2] === 'Affirmative');
check('a T bot answers with CS2\'s bot chatter ("Affirmative", no chat line)', rep && rep[1] === 't' && rep[4] === '' && !S.feed.some(t => t.startsWith(rep[0])), JSON.stringify(S.msgs));
check('…its radio icon over its head', S.icon.shown >= 1 && /^bot /.test(S.icon.last || ''), JSON.stringify(S.icon));
if (imported && rep) check('…in the T voice, played once', S.vo.voiced === 2 && S.vo.lastConcept === 'Affirmative', JSON.stringify(S.vo));
// The chat wheel: hold X, the mouse up, let go → the top segment.
await p.waitForTimeout(1600); await p.keyboard.down('KeyX'); await p.waitForTimeout(100);
const wheelOpen = await p.evaluate(() => !document.getElementById('gd-wheel').hidden && document.getElementById('gd-wheel').textContent);
await p.evaluate(() => document.dispatchEvent(new MouseEvent('mousemove', { movementX: 0, movementY: -120, bubbles: true }))); await p.waitForTimeout(80);
const hi = await p.evaluate(() => document.querySelector('#gd-wheel div.on')?.textContent || null);
await p.keyboard.up('KeyX'); await p.waitForTimeout(700); S = await stats();
check('X held opens the chat wheel (8 segments)', wheelOpen && /Need Backup/.test(wheelOpen) && /Thanks!/.test(wheelOpen), wheelOpen);
check('the mouse up picks the top segment', hi === 'Need Backup', hi);
check('letting go sends it: "Need Backup", CW.NeedBackup', S.msgs.some(m => m[0] === 'Vox' && m[4] === 'Need Backup' && m[2] === 'CW.NeedBackup') && S.feed.some(t => /Vox.*: Need Backup$/.test(t)), JSON.stringify(S.msgs));
// The enemy (Cy, CT) never received a T call; and no CT bot chatter reached this T player.
const cyTeam = await p.evaluate(() => __infra.lab.world.operations.game.combat.d.teams.cy || null);
check('the enemy got none of the T radio (Cy is ' + cyTeam + ')', !cyGot.some(m => m.kind === 'radio' && m.team === 't'), JSON.stringify(cyGot.map(m => [m.name, m.team, m.text])));
check('no CT chatter reached a T player', !S.msgs.some(m => m[1] === 'ct'), JSON.stringify(S.msgs));
await p.screenshot({ path: path.join(out, 'radio-feed.png'), clip: { x: 0, y: 450, width: 640, height: 350 } });
check('no page errors', errs.length === 0, errs.join(' | '));
console.log(`${ok === n ? 'PASS' : 'FAIL'}: gd-radio-e2e · ${ok}/${n} (import ${imported ? 'on' : 'off'})`);
ctl.abort(); await b.close(); server.kill(); process.exit(ok === n ? 0 : 1);
