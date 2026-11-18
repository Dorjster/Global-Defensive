// Global Defensive (b12 freezemusic) over LAN in real browsers (muted), with this computer's imported CS2 music kits: the
// freeze-time music is each player's own choice, apart from the music kit (Settings → Audio → Music → Freeze time music).
//  · the guest picks another kit's freeze music in the real Settings page (the row lists Same / Off / every imported
//    kit); the choice is saved (survives a reload) and his music kit stays CS2's default;
//  · a match (Dust II map file, freeze time 0): at the round start the HOST (Same as music kit) plays his music kit's
//    StartAction, the GUEST the picked kit's — each computer its own, nothing sent over the LAN;
//  · the freeze phase itself (the page's real round memory, createRoundSounds, with the bank's imported events): StartRound
//    from the picked kit's own file on the guest, the music kit's on the host; Off: no freeze music; the round's end
//    still from the music kit. Every page's gd-sounds.js tap records the music it starts — nothing is heard (--mute-audio).
//   GD_MAPS_DIR=<maps> GD_ASSETS_DIR=<assets> node tests/browser/gd-freeze-music-lan-e2e.mjs <repo-root> <out-dir>
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import { mkdtempSync, mkdirSync, existsSync, writeFileSync, readFileSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root = '.', out = path.join(os.tmpdir(), 'gd-freeze-music-e2e')] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const MAPS = process.env.GD_MAPS_DIR || path.join(root, 'user-maps'), ASSETS = process.env.GD_ASSETS_DIR || path.join(root, 'user-assets');
const man = path.join(ASSETS, 'manifest.json'); if (!existsSync(man)) { console.log('SKIP: no imported assets in ' + ASSETS); process.exit(0); }
const M = JSON.parse(readFileSync(man, 'utf8')).models || {}, GS = M.gdSounds || {}, KITS = M.musicKits || [];
const PICK = process.env.KIT || KITS.find(k => k !== 'valve_cs2_01' && GS['music.start@' + k]?.files?.length && GS['music.action@' + k]?.files?.length);
if (!PICK || !existsSync(path.join(MAPS, 'dust2.glb')) && !existsSync(path.join(MAPS, 'dust2.bsp'))) { console.log('SKIP: no second music kit with a freeze pair, or no Dust II map file'); process.exit(0); }
const server = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'GDFZM1', HOST_KEY: 'k', GD_MAPS_DIR: MAPS, GD_ASSETS_DIR: ASSETS, CAMPAIGN_SAVE: path.join(mkdtempSync(path.join(os.tmpdir(), 'gdfz-')), 's.json') }, stdio: ['ignore', 'pipe', 'pipe'] });
process.on('exit', () => { try { server.kill(); } catch {} });
let serr = ''; server.stderr.on('data', d => { serr += d; });
const base = await new Promise((r, j) => { const t = setTimeout(() => j(Error('no server: ' + serr.slice(-300))), 120000); server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) { clearTimeout(t); r('http://127.0.0.1:' + m[1]); } }); });
const browsers = [], launch = () => chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--mute-audio', '--use-angle=metal', '--autoplay-policy=no-user-gesture-required'] });
let ok = 0, n = 0; const errs = []; const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 400) : '')); };
const tap = p => p.evaluate(async () => { const m = await import('/gd-sounds.js'); globalThis.__mu = []; m.setGdTap((id, gain) => { if (/^music\./.test(id)) __mu.push({ id, gain: +gain.toFixed(3), t: Math.round(performance.now()) }); }); });
async function open(who) { const bw = await launch(); browsers.push(bw); const p = await (await bw.newContext({ viewport: { width: 1200, height: 760 } })).newPage(); p.on('pageerror', e => errs.push(who + ': ' + e.message)); p.on('dialog', d => d.accept());
  await p.addInitScript(n => { localStorage.setItem('infra-face', 'smile'); localStorage.setItem('infra-name', n); localStorage.setItem('infra-face-name', n); }, who);
  await p.goto(base + '/', { waitUntil: 'domcontentloaded', timeout: 120000 }); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 120000 }); await p.waitForTimeout(800); return p; }
const host = await open('Host'), guest = await open('Guest');

// 1) The guest's Settings → Audio: the row, every imported kit, the pick saved.
await guest.evaluate(async () => { const S = await import('/gd-sounds.js'); await S.loadGdOverrides(); });
await guest.click('#start-screen [data-start="settings"]'); await guest.waitForTimeout(400);
await guest.evaluate(() => document.querySelector('[data-stab="audio"]')?.click()); await guest.waitForTimeout(400);
let row = await guest.evaluate(() => { const e = document.querySelector('select[data-set="freezeKit"]'), m = document.querySelector('select[data-set="musicKit"]'); return e && { v: e.value, n: e.options.length, first: [...e.options].slice(0, 3).map(o => o.value + '=' + o.textContent), dis: e.disabled, sameGrid: !!m && e.closest('.set-grid') === m.closest('.set-grid'), mus: m?.value }; });
check('Settings → Audio: a "Freeze time music" row next to the Music kit row — Same as music kit (selected), Off, then every imported kit (' + KITS.length + ')', row && row.v === 'same' && !row.dis && row.n === KITS.length + 2 && row.sameGrid && /^same=Same as music kit,off=Off/.test(row.first.join()), JSON.stringify(row));
await guest.selectOption('select[data-set="freezeKit"]', PICK); await guest.waitForTimeout(300);
await guest.reload(); await guest.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 120000 }); await guest.waitForTimeout(800);
const gp = await guest.evaluate(async () => { const S = await import('/gd-sounds.js'); await S.loadGdOverrides(); const p = JSON.parse(localStorage.getItem('infra-player-preferences') || '{}'); return { freezeKit: p.freezeKit, musicKit: p.musicKit, fk: S.myFreezeKit(), mk: S.myKit() }; });
check('the pick (' + PICK + ') saved on the guest\'s computer (after a reload), his music kit unchanged (CS2\'s default)', gp.freezeKit === PICK && gp.fk === PICK && gp.mk === 'valve_cs2_01', JSON.stringify(gp));
const hp = await host.evaluate(async () => { const S = await import('/gd-sounds.js'); await S.loadGdOverrides(); return { fk: S.myFreezeKit(), mk: S.myKit() }; });
check('the host left it on Same as music kit: his freeze is his music kit\'s', hp.fk === 'valve_cs2_01' && hp.mk === 'valve_cs2_01', JSON.stringify(hp));
// The freeze pair decoded ahead (as the match's load does — gdPrewarm → wantKit), so the round start is not racing the decode.
for (const p of [host, guest]) await p.evaluate(async () => { const S = await import('/gd-sounds.js'); await S.wantKit(['start', 'action']); });
await tap(host); await tap(guest);

// 2) A LAN match, freeze time 0: the round start's StartAction — each computer its own choice.
await host.evaluate(() => document.querySelector('[data-start=arena]').click()); await host.waitForTimeout(400); await host.selectOption('#ss-ar-kind', 'defuse'); await host.selectOption('#ss-ar-map', 'dust2'); await host.selectOption('#ss-ar-bots', '0');
await host.evaluate(() => document.getElementById('ss-ar-host').click());
await host.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.world.operations.game.combat?.d?.teams?.host, null, { timeout: 300000 });
const code = await host.evaluate(() => __infra.lab.lan.roomCode);
await guest.evaluate(() => document.querySelector('[data-start=join]').click()); await guest.waitForSelector('#ss-code'); await guest.fill('#ss-jname', 'Guest'); await guest.fill('#ss-code', code); await guest.evaluate(() => document.getElementById('ss-join').click());
await guest.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.world.operations.game.combat?.d?.teams?.guest && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), null, { timeout: 300000 });
const mi = await guest.evaluate(async () => { const { ARENA_MAPS } = await import('/arena-maps.js'); return { fromFile: !!ARENA_MAPS.dust2.fromFile }; });
check('the CS2 Dust II map file is in use (imported assets)', mi.fromFile, JSON.stringify(mi));
const act = (p, a) => p.evaluate(a => __infra.lab.lan.send({ type: 'arena', action: a }), a);
await act(host, { type: 'team', team: 't' }); await act(guest, { type: 'team', team: 'ct' }); await host.waitForTimeout(800);
await act(host, { type: 'settings', freeze: 0 });
for (const p of [host, guest]) await p.evaluate(() => __mu.splice(0));
await act(host, { type: 'start-match' });
await host.waitForFunction(() => __infra.lab.world.operations.game.combat.d.round.phase === 'live', null, { timeout: 20000 });
await guest.waitForFunction(() => __infra.lab.world.operations.game.combat.d.round.phase === 'live', null, { timeout: 20000 });
await host.waitForTimeout(3000);
const hMu = await host.evaluate(() => __mu.splice(0)), gMu = await guest.evaluate(() => __mu.splice(0));
const isAct = (e, k) => e.id === 'music.action@' + k || (k === 'valve_cs2_01' && e.id === 'music.action');
check('round start (freeze time 0): the HOST plays his music kit\'s StartAction', hMu.some(e => isAct(e, 'valve_cs2_01') && e.gain > 0) && !hMu.some(e => e.id.endsWith('@' + PICK)), JSON.stringify(hMu));
check('…the GUEST plays the picked kit\'s StartAction (' + PICK + '), at the Music volume (gain > 0)', gMu.some(e => isAct(e, PICK) && e.gain > 0) && !gMu.some(e => isAct(e, 'valve_cs2_01')), JSON.stringify(gMu));

// 3) The freeze phase itself: the page's real round memory with the bank's imported events and its default kit choice.
const freeze = (p, team) => p.evaluate(async team => { const S = await import('/gd-sounds.js'); S.gdStopMusic(.05); const rs = S.createRoundSounds({ prefetch: () => {} }), now = performance.now(), R = (ph, x = {}) => ({ round: { id: 'fz' + Math.round(now) + '.1', phase: ph, at: now, freezeUntil: now + 20000, endsAt: now + 135000, overAt: now + 30000, winner: team, mvp: null, planted: null, ...x } });
  const id = rs.update(R('freeze'), team, now); await new Promise(r => setTimeout(r, 300)); const now2 = S.musicNow(), file = id ? S.gdEvent(id)?.files?.[0] : null;
  const end = rs.update(R('over', { overAt: now + 500 }), team, now + 600); S.gdStopMusic(.05); return { id, file, now: now2, end }; }, team);
const hF = await freeze(host, 't'), gF = await freeze(guest, 'ct');
check('the freeze on the HOST: StartRound from his music kit\'s own imported file, sounding', /^music\.start(@valve_cs2_01)?$/.test(hF.id || '') && /valve_cs2_01\/startround/.test(hF.file || '') && hF.now === 'start', JSON.stringify(hF));
check('the freeze on the GUEST: StartRound from ' + PICK + '\'s own imported file, sounding', gF.id === 'music.start@' + PICK && new RegExp(PICK + '/startround').test(gF.file || '') && gF.now === 'start', JSON.stringify(gF));
check('…and the round\'s end on the guest is still his music kit\'s (won, CS2\'s default kit)', /^music\.won(@valve_cs2_01)?$/.test(gF.end || ''), JSON.stringify(gF));
// Off, set as the Settings row saves it (savePreferences → infra-preferences).
await guest.evaluate(async () => { const P = await import('/player-preferences.js'); P.savePreferences({ ...P.loadPreferences(), freezeKit: 'off' }); });
const gOff = await freeze(guest, 'ct'), hAfter = await freeze(host, 't');
check('Off on the guest: no freeze music; the round\'s end still plays', gOff.id === null && gOff.now !== 'start' && /^music\.won/.test(gOff.end || ''), JSON.stringify(gOff));
check('…the host unaffected (each player\'s own, client-side)', /^music\.start(@valve_cs2_01)?$/.test(hAfter.id || ''), JSON.stringify(hAfter));
writeFileSync(path.join(out, 'freeze-music.json'), JSON.stringify({ PICK, row, gp, hp, hMu, gMu, hF, gF, gOff, hAfter }, null, 1)); console.log('log: ' + path.join(out, 'freeze-music.json'));
check('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
console.log(ok + '/' + n); for (const bw of browsers) await bw.close().catch(() => {}); server.kill(); process.exit(ok === n ? 0 : 1);
