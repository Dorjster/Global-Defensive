// Global Defensive (b15 roundtiming) over LAN in two real browsers (muted), with this computer's imported CS2 assets
// (Dust II map file): CS2's round-end timing and post-round flow, on the room's host clock.
//  · a match first to 2, 60 s rounds, freeze 0, draws allowed (so 2 rounds: halftime after round 1, the match's end after 2);
//  · in round 1 the guest (CT) shoots the host (T) once; the round runs out (CT win);
//  · the round's end is halftime: both computers get r.half and the next round 7 + 15 s on (r.nextAt − r.overAt = 22 s);
//    the guest's round clock says HALFTIME and counts down from 0:22; the win panel shows; the round-end music starts on
//    each computer (won / lost / the MVP's anthem, or CS2's round cue without the kit); the damage report under the host's
//    portrait ("X in 1"); the guest can still walk (W moves him) and shoot (his shot after the round's end hurts the host,
//    host-authoritative); still the round's end 8 s on; the next round starts ≈ 22 s after the end, sides swapped;
//  · round 2 runs out (1–1, a draw): d.matchOver.nextAt = end + 25 s on both; the guest's clock counts down from 0:25 and
//    the banner says "new match in N s"; still over at 13 s (GD's old 12 s); then the host pauses 4 s: the guest's clock and
//    banner stand still, nextAt moves on by the pause on both; a new match ≈ 25 s + the pause after the end;
//  · the guest's frames during the round's end (rAF intervals) and no page errors.
//   GD_MAPS_DIR=<maps> GD_ASSETS_DIR=<assets> node tests/browser/gd-round-timing-lan-e2e.mjs <repo-root> <out-dir>
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import { mkdtempSync, mkdirSync, existsSync, writeFileSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root = '.', out = path.join(os.tmpdir(), 'gd-round-timing-e2e')] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const MAPS = process.env.GD_MAPS_DIR || path.join(root, 'user-maps'), ASSETS = process.env.GD_ASSETS_DIR || path.join(root, 'user-assets');
if (!existsSync(path.join(ASSETS, 'manifest.json')) || !existsSync(path.join(MAPS, 'dust2.glb')) && !existsSync(path.join(MAPS, 'dust2.bsp'))) { console.log('SKIP: no imported assets or no Dust II map file'); process.exit(0); }
const server = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'GDRTM1', HOST_KEY: 'k', GD_MAPS_DIR: MAPS, GD_ASSETS_DIR: ASSETS, CAMPAIGN_SAVE: path.join(mkdtempSync(path.join(os.tmpdir(), 'gdrt-')), 's.json') }, stdio: ['ignore', 'pipe', 'pipe'] });
process.on('exit', () => { try { server.kill(); } catch {} });
let serr = '', slog = []; server.stderr.on('data', d => { serr += d; }); server.stdout.on('data', d => { if (slog.length < 400) slog.push(String(d)); });
const base = await new Promise((r, j) => { const t = setTimeout(() => j(Error('no server: ' + serr.slice(-300))), 120000); server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) { clearTimeout(t); r('http://127.0.0.1:' + m[1]); } }); });
const browsers = [], launch = () => chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--mute-audio', '--use-angle=metal', '--autoplay-policy=no-user-gesture-required'] });
let ok = 0, n = 0; const errs = [], log = {}; const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 400) : '')); };
const tap = p => p.evaluate(async () => { const m = await import('/gd-sounds.js'); globalThis.__mu = []; m.setGdTap((id, gain) => { if (/^(music\.|ui\.round)/.test(id)) __mu.push({ id, gain: +gain.toFixed(3), t: Date.now() }); }); });
async function open(who) { const bw = await launch(); browsers.push(bw); const p = await (await bw.newContext({ viewport: { width: 1280, height: 720 } })).newPage(); p.on('pageerror', e => errs.push(who + ': ' + e.message)); p.on('dialog', d => d.accept());
  await p.addInitScript(n => { localStorage.setItem('infra-face', 'smile'); localStorage.setItem('infra-name', n); localStorage.setItem('infra-face-name', n); }, who);
  await p.goto(base + '/', { waitUntil: 'domcontentloaded', timeout: 120000 }); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 120000 }); await p.waitForTimeout(800); return p; }
const D = p => p.evaluate(() => { const d = __infra.lab.world.operations.game.combat?.d, r = d?.round; return d && { n: d.n, phase: r?.phase, half: !!r?.half, overAt: r?.overAt, nextAt: r?.nextAt, at: r?.at, winner: r?.winner, mvp: r?.mvp?.k || null, score: d.score, teams: d.teams, mo: d.matchOver || null, match: __infra.lab.world.operations.game.arena?.match, hp: __infra.lab.world.operations.game.combat?.hp || {} }; });
const hud = p => p.evaluate(() => { const b = document.querySelector('#gd-hud .timer b'), tm = document.querySelector('#gd-hud .timer'), rp = document.getElementById('ar-rp'), dg = [...document.querySelectorAll('#gd-hud .av .dg.on')].map(e => e.textContent.trim()), bn = document.getElementById('ar-banner');
  return { clock: b?.textContent || null, cls: tm?.className || null, panel: !!rp && !rp.hidden && rp.innerHTML.length > 0, panelText: (rp?.textContent || '').replace(/\s+/g, ' ').slice(0, 120), dg, banner: bn && !bn.hidden ? bn.textContent.replace(/\s+/g, ' ') : '' }; });
const host = await open('Host'), guest = await open('Guest');
try {
  for (const p of [host, guest]) await p.evaluate(async () => { const S = await import('/gd-sounds.js'); await S.loadGdOverrides(); });
  await host.evaluate(() => document.querySelector('[data-start=arena]').click()); await host.waitForTimeout(400); await host.selectOption('#ss-ar-kind', 'defuse'); await host.selectOption('#ss-ar-map', 'dust2'); await host.selectOption('#ss-ar-bots', '0');
  await host.evaluate(() => document.getElementById('ss-ar-host').click());
  await host.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.world.operations.game.combat?.d?.teams?.host, null, { timeout: 300000 });
  const code = await host.evaluate(() => __infra.lab.lan.roomCode);
  await guest.evaluate(() => document.querySelector('[data-start=join]').click()); await guest.waitForSelector('#ss-code'); await guest.fill('#ss-jname', 'Guest'); await guest.fill('#ss-code', code); await guest.evaluate(() => document.getElementById('ss-join').click());
  await guest.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.world.operations.game.combat?.d?.teams?.guest && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), null, { timeout: 300000 });
  const mi = await guest.evaluate(async () => { const { ARENA_MAPS } = await import('/arena-maps.js'); let tris = 0; __infra.lab.arenaScene?.group?.traverse?.(o => { const g = o.geometry; if (g) tris += (g.index ? g.index.count : g.attributes?.position?.count || 0) / 3; }); return { fromFile: !!ARENA_MAPS.dust2.fromFile, tris: Math.round(tris) }; });
  check('the CS2 Dust II map file is in use (imported assets)', mi.fromFile || /"file":\s*true/.test(slog.join('')), JSON.stringify(mi));
  const act = (p, a) => p.evaluate(a => __infra.lab.lan.send({ type: 'arena', action: a }), a);
  await act(host, { type: 'team', team: 't' }); await act(guest, { type: 'team', team: 'ct' }); await host.waitForTimeout(800);
  await act(host, { type: 'settings', freeze: 0 }); await act(host, { type: 'settings', rules: { win: 2, roundS: 60, ot: 'draw' } }); await host.waitForTimeout(500);
  await act(host, { type: 'start-match' });
  for (const p of [host, guest]) await p.waitForFunction(() => __infra.lab.world.operations.game.combat.d.round.phase === 'live' && __infra.lab.world.operations.game.combat.d.n === 1, null, { timeout: 30000 });
  await tap(host); await tap(guest);
  let s = await D(guest); check('round 1 live: host T, guest CT, first to 2 in 60 s rounds', s.teams.host === 't' && s.teams.guest === 'ct', JSON.stringify({ teams: s.teams }));

  // Round 1: the host stands 10 u from the guest (the game's own placement, lab.look — as gd-lan-wifi-e2e); the guest shoots
  // him with real clicks (the page's own input, pointer lock faked as headless pages have none) until a hit lands.
  for (const p of [host, guest]) await p.evaluate(() => { const cv = __infra.renderer.domElement; Object.defineProperty(document, 'pointerLockElement', { configurable: true, get: () => cv }); __infra.lab.enter(); const U = __infra.lab.arenaUI; U?.teamMenu?.(false); U?.buy?.(false); });   // (the team menu the join opened: keys and clicks behind it do nothing)
  const gs0 = await guest.evaluate(() => { const c = __infra.camera.position; return { x: c.x, y: c.y, z: c.z }; });
  const putHost = o => host.evaluate(([s, o]) => __infra.lab.look(s.x + o[0], s.z + o[1], s.x, s.y, s.z, s.y), [gs0, o]);
  let off = null; for (let a = 0; a < 8 && !off; a++) { const o = [Math.sin(a * Math.PI / 4) * 10, Math.cos(a * Math.PI / 4) * 10]; await putHost(o); await host.waitForTimeout(900); const hy = await host.evaluate(() => __infra.camera.position.y); if (Math.abs(hy - gs0.y) < .5) off = o; }
  check('a level spot 10 u from the guest for the host', !!off, JSON.stringify(off));
  const hpHost = () => host.evaluate(() => __infra.lab.world.operations.game.combat.hp?.host ?? 100);
  const shootHost = async (tries = 20) => { const h0 = await hpHost(); for (let i = 0; i < tries; i++) { await putHost(off || [0, -10]); await guest.evaluate(s => { const c = __infra.camera.position; c.x = s.x; c.z = s.z; }, gs0); await guest.waitForTimeout(250);
      await guest.evaluate(() => { const L = __infra.lab, m = [...L.lan.models.values()].find(m => /Host/.test(m.name || m.pname || '')); if (!m) return; const t = m.g.position, c = __infra.camera; L.look(c.position.x, c.position.z, t.x, t.y + 7.5, t.z, c.position.y); });
      await guest.mouse.move(640, 360); await guest.mouse.down(); await guest.waitForTimeout(100); await guest.mouse.up(); await guest.waitForTimeout(450); const h = await hpHost(); if (h < h0) return { before: h0, after: h, tries: i + 1 }; } return { before: h0, after: await hpHost(), tries }; };
  const s1 = await shootHost(); s = await D(host);
  check('round 1: the guest hits the host (host-authoritative HP)', s1.after < s1.before, JSON.stringify(s1));
  const hp1 = s1.after;

  // Round 1 runs out → CT win, and it is halftime.
  await guest.waitForFunction(() => __infra.lab.world.operations.game.combat.d.round.phase === 'over', null, { timeout: 90000 });
  await host.waitForFunction(() => __infra.lab.world.operations.game.combat.d.round.phase === 'over', null, { timeout: 5000 });
  await guest.waitForTimeout(1200);
  const [hs, gs] = [await D(host), await D(guest)]; log.r1 = { hs, gs };
  check('round 1 over: CT win, halftime on both computers, the next round 7 + 15 s after the end (r.nextAt − r.overAt = 22 s)', gs.winner === 'ct' && gs.half && hs.half && gs.nextAt - gs.overAt === 22000 && hs.nextAt === gs.nextAt, JSON.stringify({ g: [gs.winner, gs.half, gs.nextAt - gs.overAt], h: [hs.half, hs.nextAt - hs.overAt] }));
  let H = await hud(guest); log.h1 = H;
  check('the guest\'s round clock: HALFTIME over the countdown from 0:22', /^HALFTIME\n0:2[0-2]$/.test(H.clock || '') && /timer next half/.test(H.cls || ''), JSON.stringify([H.clock, H.cls]));
  check('the win panel (CS2\'s, with the MVP) shows on the guest', H.panel && /COUNTER-TERRORISTS|CT/i.test(H.panelText), H.panelText);
  check('the damage report under the host\'s portrait on the guest ("X in 1")', H.dg.some(t => /\d+ in 1/.test(t)), JSON.stringify(H.dg));
  const hMu = await host.evaluate(() => __mu.slice()), gMu = await guest.evaluate(() => __mu.slice()); log.mu = { hMu, gMu };
  check('the round-end music starts on each computer (won / lost / MVP anthem, or CS2\'s round cue)', gMu.some(e => /^(music\.(won|mvp)|ui\.round\.won)/.test(e.id)) && hMu.some(e => /^(music\.(lost|mvp)|ui\.round\.lost)/.test(e.id)), JSON.stringify({ hMu, gMu }));
  // Post-round play: walk and shoot.
  const p0 = await guest.evaluate(() => ({ x: __infra.camera.position.x, z: __infra.camera.position.z }));
  await guest.evaluate(s => { const c = __infra.camera.position; c.x = s.x; c.z = s.z; __infra.lab.look(s.x, s.z, s.x + (s.ox || 0), s.y, s.z + (s.oz || 0), s.y); }, { ...gs0, ox: -(off?.[0] ?? 0), oz: -(off?.[1] ?? -10) }); await guest.waitForTimeout(150);   // (facing away from the host)
  const pW = await guest.evaluate(() => ({ x: __infra.camera.position.x, z: __infra.camera.position.z })); p0.x = pW.x; p0.z = pW.z;
  await guest.keyboard.down('KeyW'); await guest.waitForTimeout(700); await guest.keyboard.up('KeyW'); await guest.waitForTimeout(200);
  const p1 = await guest.evaluate(() => ({ x: __infra.camera.position.x, z: __infra.camera.position.z })), moved = Math.hypot(p1.x - p0.x, p1.z - p0.z);
  check('after the round\'s end the guest still walks (W: moved ' + moved.toFixed(1) + ' u)', moved > 8, JSON.stringify({ p0, p1 }));
  const s2 = await shootHost(6); s = await D(host);
  check('…and still shoots: his shot after the round\'s end hurts the host (host-authoritative)', s2.after < s2.before && s.phase === 'over', JSON.stringify({ ...s2, phase: s.phase }));
  // Frames during the round's end (the guest's rAF intervals over 3 s).
  const fr = await guest.evaluate(() => new Promise(res => { const a = []; let l = performance.now(); const f = t => { a.push(t - l); l = t; if (a.length < 180) requestAnimationFrame(f); else { a.sort((x, y) => x - y); res({ med: +a[a.length >> 1].toFixed(2), p95: +a[Math.floor(a.length * .95)].toFixed(2), n: a.length }); } }; requestAnimationFrame(f); })); log.frames = fr;
  console.log('INFO guest frames in the round\'s end: median ' + fr.med + ' ms, p95 ' + fr.p95 + ' ms (' + fr.n + ')');
  await guest.waitForFunction(o => Date.now() >= o + 8000, gs.overAt, { timeout: 20000 }); s = await D(guest);
  check('8 s after the end: still the round\'s end (halftime), round 1', s.phase === 'over' && s.n === 1, JSON.stringify([s.phase, s.n]));
  await host.waitForFunction(() => __infra.lab.world.operations.game.combat.d.round.phase !== 'over', null, { timeout: 30000 });
  s = await D(host); const gap1 = s.at - gs.overAt;
  check('round 2 starts ' + (gap1 / 1000).toFixed(2) + ' s after round 1 ended (CS2: 7 + 15 = 22 s), sides swapped', Math.abs(gap1 - 22000) <= 300 && s.n === 2 && s.teams.host === 'ct' && s.teams.guest === 't', JSON.stringify({ gap1, n: s.n, teams: s.teams }));

  // Round 2 runs out → the host (now CT) wins: 1–1, a draw → the match's end.
  await guest.waitForFunction(() => !!__infra.lab.world.operations.game.combat.d.matchOver, null, { timeout: 90000 }); await guest.waitForTimeout(1200);
  const g2 = await D(guest), h2 = await D(host); log.r2 = { g2, h2 };
  check('round 2 over: the match ends (a 1–1 draw) and the next match is due 25 s on (d.matchOver.nextAt) on both', !!g2.mo && g2.mo.nextAt - g2.mo.at === 25000 && h2.mo?.nextAt === g2.mo.nextAt, JSON.stringify({ mo: g2.mo, score: g2.score }));
  H = await hud(guest); log.h2 = H;
  check('the guest\'s clock counts down to the next match from 0:25 (no HALFTIME), the banner says when', /^0:2[2-5]$/.test(H.clock || '') && H.cls === 'timer next' && (!H.banner || /new match in \d+ s/.test(H.banner)), JSON.stringify([H.clock, H.cls, H.banner]));
  const ban = await guest.evaluate(() => { const b = document.getElementById('ar-banner'); return b.textContent.replace(/\s+/g, ' '); });
  check('the MATCH OVER banner counts down too ("new match in N s")', /new match in \d+ s/.test(ban), ban);
  await guest.waitForFunction(o => Date.now() >= o + 13000, g2.mo.at, { timeout: 30000 }); s = await D(guest);
  check('13 s after the end: still the match\'s end (GD\'s old 12 s would have restarted)', !!s.mo && s.match === g2.match, JSON.stringify([!!s.mo, s.match, g2.match]));
  // (review) the host pauses at the match's end: the guest's clock and banner stand still, no new match; on resume the
  // countdown goes on from where it stood (d.matchOver.nextAt moved on by the pause) — the new match comes that much later.
  await act(host, { type: 'pause', on: true }); await guest.waitForFunction(() => !!__infra.lab.world.operations.game.combat.d.paused, null, { timeout: 5000 }); await guest.waitForTimeout(700);
  const P1 = await hud(guest), B1 = await guest.evaluate(() => document.getElementById('ar-banner').textContent.replace(/\s+/g, ' ')); await guest.waitForTimeout(4000);
  const P2 = await hud(guest), B2 = await guest.evaluate(() => document.getElementById('ar-banner').textContent.replace(/\s+/g, ' ')); s = await D(guest); log.pause = { P1: P1.clock, P2: P2.clock, B1, B2 };
  check('paused at the match\'s end: the guest\'s clock and banner stand still over 4 s, no new match', P1.clock === P2.clock && /^0:\d\d$/.test(P1.clock || '') && /new match in \d+ s/.test(B2) && B1.match(/in (\d+) s/)?.[1] === B2.match(/in (\d+) s/)?.[1] && s.match === g2.match && !!s.mo, JSON.stringify(log.pause));
  await act(host, { type: 'pause', on: false }); await guest.waitForFunction(() => !__infra.lab.world.operations.game.combat.d.paused, null, { timeout: 5000 }); await guest.waitForTimeout(300);
  const g3 = await D(guest), held = g3.mo.nextAt - g2.mo.nextAt; log.held = held;
  check('resumed: the next match moved on by the pause (' + (held / 1000).toFixed(2) + ' s) on both computers', held >= 4500 && held < 9000 && (await D(host)).mo?.nextAt === g3.mo.nextAt, JSON.stringify({ held }));
  await guest.waitForFunction(m => __infra.lab.world.operations.game.arena?.match !== m, g2.match, { timeout: 40000 });
  const gap2 = await guest.evaluate(() => Date.now()) - g2.mo.at; s = await D(guest);
  check('a new match ' + (gap2 / 1000).toFixed(2) + ' s after the end (CS2: 25 s + the ' + (held / 1000).toFixed(1) + ' s pause), round 1', Math.abs(gap2 - 25000 - held) <= 800 && s.n === 1 && !s.mo, JSON.stringify({ gap2, held, n: s.n }));
  check('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
} catch (e) { check('run', false, (e.stack || e).toString().slice(0, 600)); }
writeFileSync(path.join(out, 'round-timing.json'), JSON.stringify(log, null, 1)); console.log('log: ' + path.join(out, 'round-timing.json'));
console.log(ok + '/' + n); for (const bw of browsers) await bw.close().catch(() => {}); server.kill(); process.exit(ok === n ? 0 : 1);
