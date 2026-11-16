// b13 radar — the radar moves smoothly and draws CS2's own marks, in the real game: muted Chrome, the owner's imported
// CS2 maps and assets (lan/server.mjs with GD_MAPS_DIR / GD_ASSETS_DIR = the desktop app's folders; skipped without the
// Dust II map file), a LAN Defuse hosted by the page ("Rada", T) with plain-HTTP players (Mate T, Enemy and Enemytwo CT),
// round freeze time 0, the Low preset:
//  · smoothness: Mate runs a straight line at CS2's 250 HU/s while his client sends a pose only every 60 ms (~16 Hz);
//    every display frame the radar's Mate icon must move (no frame standing still, no jump of several frames' worth),
//    measured per frame against his raw network pose (which steps) — and the map's turn follows your view every frame;
//  · CS2's own radar pictures loaded from the import (icon-on-map, icon-enemy-on-map, the view cone, the letters …);
//  · your noise ring: running (1100 HU), a shot (the gun's reach, at the edge, flaring) — screenshots;
//  · the radar's own cost per frame on Low and the frame pacing.
//   GD_MAPS_DIR=<maps> GD_ASSETS_DIR=<assets> node tests/browser/gd-radar-smooth-e2e.mjs <repo-root> <out-dir>
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import { mkdtempSync, mkdirSync, existsSync, writeFileSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root = '.', out = path.join(os.tmpdir(), 'gd-radar-smooth-e2e')] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const MAPS = process.env.GD_MAPS_DIR || path.join(root, 'user-maps');
if (!existsSync(path.join(MAPS, 'dust2.bsp')) && !existsSync(path.join(MAPS, 'dust2.glb'))) { console.log('SKIP: no Dust II map file in ' + MAPS); process.exit(0); }
const CODE = 'RADS13';
const server = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: CODE, HOST_KEY: 'k', CAMPAIGN_SAVE: path.join(mkdtempSync(path.join(os.tmpdir(), 'rc-')), 's.json') }, stdio: ['ignore', 'pipe', 'pipe'] });
process.on('exit', () => { try { server.kill(); } catch {} });
const base = await new Promise(r => server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) r('http://127.0.0.1:' + m[1]); }));
let ok = 0, n = 0; const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 300) : '')); };
const sleep = ms => new Promise(r => setTimeout(r, ms)); const errs = []; const notes = {};
// ---- plain-HTTP players ------------------------------------------------------------------------------------------
async function fake(name, code) {
  const j = await (await fetch(base + '/api/join', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, code }) })).json();
  if (!j.token) throw Error('join ' + name + ': ' + j.error);
  const P = { name: j.name, token: j.token, revision: j.revision, pings: [], players: [], ac: new AbortController(), alive: true, at: null, yaw: 0, tp: 0, shot: 0, weapon: null };
  const H = { 'content-type': 'application/json', 'x-player-token': P.token };
  fetch(base + '/api/events?token=' + P.token, { signal: P.ac.signal }).then(async res => { const rd = res.body.getReader(), dec = new TextDecoder(); let buf = '';
    for (;;) { const { value, done } = await rd.read(); if (done) break; buf += dec.decode(value, { stream: true }); let i;
      while ((i = buf.indexOf('\n\n')) >= 0) { const chunk = buf.slice(0, i); buf = buf.slice(i + 2); const ev = /event: (\w+)/.exec(chunk)?.[1], data = /data: (.*)/s.exec(chunk)?.[1]; if (!ev || !data) continue;
        try { const x = JSON.parse(data); if (ev === 'world') P.revision = x.revision; else if (ev === 'players') P.players = x; else if (ev === 'gdping') P.pings.push(x); } catch {} } } }).catch(() => {});
  (async () => { while (P.alive) { if (P.at) await fetch(base + '/api/pose', { method: 'POST', headers: H, body: JSON.stringify({ pose: { ...P.at, yaw: P.yaw, tp: P.tp, ct: Date.now(), active: true, weapon: P.weapon, shot: { n: P.shot } } }) }).catch(() => {}); await sleep(60); } })();
  P.go = (x, y, z, yaw = P.yaw) => { P.at = { x, y, z, fy: y - 9.7 }; P.yaw = yaw; P.tp++; };
  P.act = async a => { for (let k = 0; k < 4; k++) { const r = await (await fetch(base + '/api/action', { method: 'POST', headers: H, body: JSON.stringify({ revision: P.revision, action: a }) })).json().catch(e => ({ error: e.message })); if (r.revision !== undefined) P.revision = r.revision; if (!/World changed/.test(r.error || '')) return r; } };
  P.ping = async at => { const r = await fetch(base + '/api/gdping', { method: 'POST', headers: H, body: JSON.stringify(at) }); return r.status; };
  P.leave = () => { P.alive = false; P.ac.abort(); };
  return P; }
// ---- the page ----------------------------------------------------------------------------------------------------
const b = await chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--mute-audio', '--use-angle=metal', '--autoplay-policy=no-user-gesture-required'] });
const p = await (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
await p.addInitScript(() => { localStorage.setItem('infra-face', 'smile'); localStorage.setItem('infra-name', 'Rada'); localStorage.setItem('infra-face-name', 'Rada'); localStorage.removeItem('gd-radar'); });
await p.goto(base + '/', { timeout: 300000 }); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 120000 }); await p.waitForTimeout(800);
await p.evaluate(() => document.querySelector('[data-start=arena]').click()); await p.waitForTimeout(400); await p.selectOption('#ss-ar-kind', 'defuse'); await p.selectOption('#ss-ar-map', 'dust2'); await p.selectOption('#ss-ar-bots', '0');
await p.evaluate(() => document.getElementById('ss-ar-host').click());
await p.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.world.operations.game.combat?.d?.teams?.rada, null, { timeout: 300000 });
const code = await p.evaluate(() => __infra.lab.lan.roomCode) || CODE;
const act = a => p.evaluate(a => Promise.resolve(__infra.lab.lan.send({ type: 'arena', action: a })).catch(e => ({ error: e.message })), a);
const mate = await fake('Mate', code), enemy = await fake('Enemy', code), enemy2 = await fake('Enemytwo', code);
await act({ type: 'team', team: 't' }); await enemy.act({ type: 'arena', action: { type: 'team', team: 'ct' } }); await mate.act({ type: 'arena', action: { type: 'team', team: 't' } }); await enemy2.act({ type: 'arena', action: { type: 'team', team: 'ct' } });
await p.waitForTimeout(600); await act({ type: 'settings', freeze: 0 }); await act({ type: 'start-match' });
await p.waitForFunction(() => __infra.lab.world.operations.game.arena.lobby?.started && __infra.lab.world.operations.game.combat.d.round.phase === 'live', null, { timeout: 30000 });
const closeMenus = () => p.evaluate(() => { const U = __infra.lab.arenaUI; if (U?.teamOpen) U.teamMenu(false); U?.buy?.(false); __infra.lab.campaignUI?.close?.(); __infra.lab.enter?.(); });
await closeMenus(); await p.waitForTimeout(1200); await closeMenus();
const info = await p.evaluate(async () => { const { ARENA_MAPS } = await import('/arena-maps.js'), { ARENA } = await import('/facility-layout.js'), G = __infra.lab.world.operations.game, M = ARENA_MAPS[G.arena.map], c = __infra.camera.position, f = (x, z) => M.nav?.floorAt?.(x, z) ?? 0;
  return { map: G.arena.map, fromFile: !!M.fromFile, teams: G.combat.d.teams, carrier: G.combat.d.bomb?.carrier, me: { x: c.x, y: c.y, z: c.z }, cx: ARENA.cx, cz: ARENA.cz, A: M.sites.A, Ay: M.siteGoals?.A?.[2] ?? f(...M.sites.A), ct: M.ct[0], cty: f(...M.ct[0]), art: __infra.lab.radar.art }; });
check('a live LAN round on the CS2 Dust II map file (freeze 0): Rada and Mate T, Enemy and Enemytwo CT', info.fromFile && info.teams.rada === 't' && info.teams.mate === 't' && info.teams.enemy === 'ct' && info.teams.enemytwo === 'ct', JSON.stringify({ map: info.map, fromFile: info.fromFile, teams: info.teams, art: info.art }));
const shot = async (name, clip = 'radar') => { await closeMenus(); await p.waitForTimeout(120); const r = await p.evaluate(() => { const e = document.getElementById('gd-radar').getBoundingClientRect(); return [e.left, e.top, e.width, e.height]; }); await p.screenshot({ path: path.join(out, name + '.png'), ...(clip === 'radar' ? { clip: { x: Math.max(0, r[0] - 8), y: Math.max(0, r[1] - 8), width: r[2] + 16, height: r[3] + 30 } } : {}) }); };
const RD = () => p.evaluate(() => { const R = __infra.lab.radar; return { drawn: R.drawn, host: R.hostSpot, why: R.why, sp: Object.fromEntries((__infra.lab.lan.players || []).map(q => [q.name, q.sp])), shape: R.shape, angle: R.angle, layer: R.layer, label: R.label, bomb: { ...R.bomb, glow: undefined }, pings: R.pingsDrawn, view: R.view, poses: Object.fromEntries((__infra.lab.lan.players || []).map(q => [q.name, q.pose && [+q.pose.x.toFixed(1), +q.pose.y.toFixed(1), +q.pose.z.toFixed(1)]])), me: [__infra.camera.position.x, __infra.camera.position.y, __infra.camera.position.z].map(v => +v.toFixed(1)) }; });

await p.evaluate(async () => { (await import('/gd-preset.js')).setGdPresetNow('Low'); });
const me = info.me; enemy.go(info.cx + info.ct[0], info.cty + 9.7, info.cz + info.ct[1]); enemy2.go(info.cx + info.ct[0] + 3, info.cty + 9.7, info.cz + info.ct[1]);
mate.go(me.x + 3, me.y, me.z + 3); await sleep(1500);
const icons = await p.evaluate(() => __infra.lab.radar.cs2Icons);
check('CS2\'s own radar pictures loaded from the import (team mate, enemy, ghost, death, arrow, view cone, letters, floors, defuser, speaking)', ['radar_onmap', 'radar_enemy', 'radar_enemy_ghost', 'radar_death', 'radar_dir', 'radar_view', 'radar_zone_a', 'radar_zone_b', 'radar_above', 'radar_below', 'radar_defuser', 'radar_speaking'].every(n => icons.includes(n)), icons.join(','));
// ---- smoothness --------------------------------------------------------------------------------------------------
// Mate runs along x at 250 HU/s (38.5 game units/s) from beside Rada, poses every 60 ms (the fake client's loop), no teleport flag.
const SPEED = 250 * 2.54 / 16.5; let running = true; const x0 = me.x + 3, z0 = me.z + 3, t0 = Date.now();
// (his poses on a steady 60 ms clock, never waiting on the last request: the fake client's own loop waits for each reply, so
// a slow reply under load would be a network stall, not what is measured here)
mate.at = null; const MH = { 'content-type': 'application/json', 'x-player-token': mate.token };
const poster = setInterval(() => { if (!running) return; const t = (Date.now() - t0) / 1000, d = (t % 6) < 3 ? (t % 3) * SPEED : (3 - (t % 3)) * SPEED;
  fetch(base + '/api/pose', { method: 'POST', headers: MH, body: JSON.stringify({ pose: { x: x0 + d, y: me.y, z: z0, fy: me.y - 9.7, yaw: 0, tp: mate.tp, ct: Date.now(), active: true, weapon: null, shot: { n: 0 } } }) }).catch(() => {}); }, 60);
await sleep(1200);
const S = await p.evaluate(async () => { const R = __infra.lab.radar, L = __infra.lab.lan, out = { dt: [], rad: [], raw: [], ang: [], ran: [] }; let last = performance.now(), U = 0, U0 = 0; const f0 = R.update; R.update = function () { U++; return f0.call(R); };
  const mid = (L.players || []).find(q => q.name === 'Mate')?.id;
  await new Promise(done => { const end = performance.now() + 2400; const f = () => { const now = performance.now(); out.dt.push(now - last); last = now; const m = R.people.find(o => o.k === 'mate'), raw = (L.players || []).find(q => q.id === mid)?.pose; if (m) { out.rad.push(R.project(m.x, m.z)); out.ran.push(U !== U0); U0 = U; } if (raw) out.raw.push([raw.x, raw.z]); out.ang.push(R.angle); const mm = L.models?.get?.(mid); out.dly = mm?.dly; if (now < end) requestAnimationFrame(f); else done(); }; requestAnimationFrame(f); });
  R.update = f0; return out; });
running = false; clearInterval(poster); mate.go(x0, me.y, z0);
const stats = pts => { const st = []; for (let i = 1; i < pts.length; i++) st.push(Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); const mov = st.filter(v => v > 0), srt = [...st].sort((a, b) => a - b), med = srt[srt.length >> 1] || 0; return { frames: st.length, still: st.filter(v => v < 1e-6).length, median: +med.toFixed(4), max: +Math.max(...st).toFixed(4), jumps: st.filter(v => med > 0 && v > 2.5 * med).length }; };
// (the walk turns round every 3 s: the frames around a turn are excluded by the 2.4 s window starting 1.2 s in — at most one turn)
const radRan = S.rad.filter((v, i) => i === 0 || S.ran[i]), skipped = S.ran.filter(v => !v).length; const rs = { ...stats(radRan), gameSkipped: skipped }, ws = stats(S.raw), dts = S.dt.slice(5), mdt = dts.reduce((a, b) => a + b, 0) / dts.length, sd = Math.sqrt(dts.reduce((a, b) => a + (b - mdt) ** 2, 0) / dts.length);
notes.smooth = { radar: rs, rawPose: ws, interpDelayMs: S.dly, frameMs: +mdt.toFixed(2), frameSd: +sd.toFixed(2) };
check('the network pose steps (baseline: most frames it stands still, then jumps)', ws.still > ws.frames * .4, JSON.stringify(ws));
check('the radar\'s Mate icon moves EVERY frame (≤ 2 % of frames still, interpolated) and never jumps (≤ 2 % over 2.5× the median step)', rs.still <= Math.max(2, rs.frames * .02) && rs.jumps <= Math.max(2, rs.frames * .02), JSON.stringify(rs));
{ const a0 = await p.evaluate(() => __infra.lab.radar.angle); const seq = await p.evaluate(async () => { const out = []; for (let i = 0; i < 20; i++) { __infra.lab.rotation.y += .01; await new Promise(r => requestAnimationFrame(r)); out.push(__infra.lab.radar.angle); } return out; });
  const moved = seq.slice(1).filter((v, i) => Math.abs(v - seq[i]) > 1e-4).length; check('turning: the radar\'s map turns with the view every frame on Low (no 15 Hz steps)', moved >= 17, moved + '/19 · ' + a0); }
// ---- spotted enemy, mate, you: screenshot -----------------------------------------------------------------------
{ const yaw = await p.evaluate(() => __infra.lab.rotation?.y ?? 0); const fx = -Math.sin(yaw), fz = -Math.cos(yaw); mate.go(me.x - fz * 20, me.y, me.z + fx * 20); // (a spot 20–40 units off with a clear line of sight from you on the map's own collision — the host's spotting asks the same nav.sight)
  const spot = await p.evaluate(async ([yaw]) => { const { ARENA_MAPS } = await import('/arena-maps.js'), { ARENA } = await import('/facility-layout.js'), M = ARENA_MAPS[__infra.lab.world.operations.game.arena.map], c = __infra.camera.position;
    for (const d of [30, 25, 20, 35, 40]) for (let i = 0; i < 16; i++) { const h = yaw + i / 16 * Math.PI * 2, x = c.x - Math.sin(h) * d, z = c.z - Math.cos(h) * d, f = M.nav?.floorAt?.(x - ARENA.cx, z - ARENA.cz); if (!Number.isFinite(f) || Math.abs(f + 9.7 - c.y) > 3) continue;
      if (!M.nav?.sight || M.nav.sight(c.x - ARENA.cx, c.y, c.z - ARENA.cz, x - ARENA.cx, f + 9.7, z - ARENA.cz)) return [x, f + 9.7, z, h]; } return [c.x - Math.sin(yaw) * 30, c.y, c.z - Math.cos(yaw) * 30, yaw]; }, [yaw]);
  enemy.go(spot[0], spot[1], spot[2], spot[3] + Math.PI);
  let r = null; for (let i = 0; i < 40; i++) { await sleep(150); r = await RD(); if (r.drawn.some(o => o.k === 'enemy' && o.live)) break; }
  check('a spotted enemy on the radar (CS2\'s red diamond)', r.drawn.some(o => o.k === 'enemy' && o.live), JSON.stringify({ drawn: r.drawn, sp: r.sp, why: r.why, host: r.host, poses: r.poses, me: r.me })); await sleep(300); await shot('radar-cs2-icons');
  await p.evaluate(async () => { const P = await import('/gd-radar-prefs.js'); P.saveRadarPrefs({ ...P.RADAR_DEFAULT }); __infra.lab.radar.expand(true); }); await sleep(500); await shot('radar-tab-cs2-icons', 'page'); await p.evaluate(() => __infra.lab.radar.expand(false));
  enemy.go(info.cx + info.ct[0], info.cty + 9.7, info.cz + info.ct[1]); await sleep(400); await shot('radar-ghost'); }
// ---- noise ring ---------------------------------------------------------------------------------------------------
{ await closeMenus(); await p.keyboard.down('KeyW'); let s = null; for (let i = 0; i < 20; i++) { await sleep(60); s = await p.evaluate(() => __infra.lab.radar.sound); if (s.src === 'step' && s.a > 0) break; } await shot('radar-sound-running'); await p.keyboard.up('KeyW');
  check('running: your noise ring at your steps\' 1100 HU (CS2: CT_Concrete.StepLeft\'s reach)', s.src === 'step' && Math.abs(s.r - 1100 * 2.54 / 16.5) < 1e-3, JSON.stringify(s));
  await sleep(1200); s = await p.evaluate(() => __infra.lab.radar.sound); check('…standing: gone', s.a === 0, JSON.stringify(s));
  await p.mouse.move(640, 360); await p.mouse.down(); await sleep(90); await p.mouse.up(); let sh = null; for (let i = 0; i < 20; i++) { await sleep(40); sh = await p.evaluate(() => __infra.lab.radar.sound); if (sh.src === 'shot') break; } await shot('radar-sound-shot');
  notes.shot = sh; check('a shot: the ring at your gun\'s reach (past the radar: at its edge, flaring — .player-sound-max)', sh.src === 'shot' && sh.edge && sh.a > 0, JSON.stringify(sh)); }
// ---- cost on Low ---------------------------------------------------------------------------------------------------
{ const c = await p.evaluate(async () => { const R = __infra.lab.radar, f = R.update; let t = 0, k = 0, mx = 0; const dts = []; let last = performance.now(); let on = true; const raf = () => { const n = performance.now(); dts.push(n - last); last = n; if (on) requestAnimationFrame(raf); }; requestAnimationFrame(raf);
    R.update = function () { const a = performance.now(); f.call(R); const d = performance.now() - a; t += d; k++; if (d > mx) mx = d; }; await new Promise(r => setTimeout(r, 4000)); R.update = f; on = false; const fps = 1000 / (dts.reduce((a, b) => a + b, 0) / dts.length);
    return { ms: +(t / Math.max(1, k)).toFixed(3), max: +mx.toFixed(2), frames: k, fps: +fps.toFixed(1), preset: (await import('/gd-preset.js')).gdPresetNow().name }; });
  notes.cost = c; check('the radar\'s own work per frame on Low, every frame (update + draw): well under 1 ms', c.ms < 1 && c.preset === 'Low', JSON.stringify(c)); }
// ---- (b13 review) a LAN guest's page, as a spectator: its own interpolation, the same smoothness -----------------------
// A second muted Chrome joins the room by code (a guest: no host logic, everything from the host's stream) and stays a
// spectator: its radar draws every player in CS2's side colours, and Mate's icon must move every frame there too.
if (process.env.RADAR_GUEST !== '0') { const gb = await chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--mute-audio', '--use-angle=metal', '--autoplay-policy=no-user-gesture-required'] });
  const g = await (await gb.newContext({ viewport: { width: 1100, height: 700 } })).newPage(); g.on('pageerror', e => errs.push('guest: ' + e.message)); g.on('dialog', d => d.accept());
  await g.addInitScript(() => { localStorage.setItem('infra-face', 'smile'); localStorage.setItem('infra-name', 'Guest'); localStorage.setItem('infra-face-name', 'Guest'); localStorage.removeItem('gd-radar'); });
  await g.goto(base + '/', { timeout: 300000 }); await g.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 120000 }); await g.waitForTimeout(800);
  await g.evaluate(() => document.querySelector('[data-start=join]').click()); await g.waitForSelector('#ss-code'); await g.fill('#ss-jname', 'Guest'); await g.fill('#ss-code', code); await g.evaluate(() => document.getElementById('ss-join').click());
  const inG = await g.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.world.operations.game.combat?.d?.teams?.guest && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), null, { timeout: 300000 }).then(() => true).catch(() => false);
  await g.evaluate(async () => { __infra.lab.arenaUI?.teamMenu?.(false); (await import('/gd-preset.js')).setGdPresetNow('Low'); __infra.lab.enter?.(); }).catch(() => {}); await g.waitForTimeout(1500);
  const gi = await g.evaluate(() => ({ team: __infra.lab.world.operations.game.combat?.d?.teams?.guest, tris: __infra.renderer?.info?.render?.triangles || 0, host: !!__infra.lab.lan.canManageWorld }));
  check('a LAN guest page joins the round as a spectator on the CS2 map', inG && gi.team === 'spec', JSON.stringify(gi));
  { const art = await g.waitForFunction(() => __infra.lab.radar.art === 'cs2', null, { timeout: 20000 }).then(() => 'cs2').catch(() => g.evaluate(() => __infra.lab.radar.art)); check('…and its radar shows CS2\'s own map picture mid-round (a spectator need not wait for the round to end)', art === 'cs2', art); }
  mate.at = null; let run2 = true; const t1 = Date.now(); const poster2 = setInterval(() => { if (!run2) return; const t = (Date.now() - t1) / 1000, d = (t % 6) < 3 ? (t % 3) * SPEED : (3 - (t % 3)) * SPEED;
    fetch(base + '/api/pose', { method: 'POST', headers: MH, body: JSON.stringify({ pose: { x: x0 + d, y: me.y, z: z0, fy: me.y - 9.7, yaw: 0, tp: mate.tp, ct: Date.now(), active: true, weapon: null, shot: { n: 0 } } }) }).catch(() => {}); }, 60);
  await sleep(1200);
  const GS = await g.evaluate(async () => { const R = __infra.lab.radar, L = __infra.lab.lan, out = { rad: [], raw: [], spec: [] }; const mid = (L.players || []).find(q => q.name === 'Mate')?.id;
    await new Promise(done => { const end = performance.now() + 2400; const f = () => { const now = performance.now(); const m = R.people.find(o => o.k === 'mate'), raw = (L.players || []).find(q => q.id === mid)?.pose; if (m) out.rad.push(R.project(m.x, m.z)); if (raw) out.raw.push([raw.x, raw.z]); out.spec.push(R.specDrawn ?? -1); if (now < end) requestAnimationFrame(f); else done(); }; requestAnimationFrame(f); });
    out.sound = R.sound.a; return out; });
  run2 = false; clearInterval(poster2); mate.go(x0, me.y, z0);
  const grs = stats(GS.rad), gws = stats(GS.raw); notes.guest = { radar: grs, rawPose: gws, spec: Math.max(...GS.spec) };
  check('guest (spectator): the network pose steps there too (baseline)', gws.still > gws.frames * .3, JSON.stringify(gws));
  check('guest (spectator): Mate\'s radar icon moves every frame and never jumps', grs.frames > 60 && grs.still <= Math.max(2, grs.frames * .02) && grs.jumps <= Math.max(2, grs.frames * .02), JSON.stringify(grs));
  check('guest (spectator): no noise ring of its own', GS.sound === 0, GS.sound);
  check('guest (spectator): its radar draws all four players in their side colours', notes.guest.spec >= 4, notes.guest.spec);
  { const r = await g.evaluate(() => { const e = document.getElementById('gd-radar').getBoundingClientRect(); return [e.left, e.top, e.width, e.height]; }); if (r[2] > 0) await g.screenshot({ path: path.join(out, 'radar-guest-spectator.png'), clip: { x: Math.max(0, r[0] - 8), y: Math.max(0, r[1] - 8), width: r[2] + 16, height: r[3] + 30 } }); }
  await gb.close(); }
for (const P of [mate, enemy, enemy2]) P.leave();
writeFileSync(path.join(out, 'notes.json'), JSON.stringify(notes, null, 1));
check('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
await b.close(); server.kill();
console.log(`${ok}/${n}`); console.log(ok === n ? 'PASS: gd-radar-smooth-e2e' : 'FAIL: gd-radar-smooth-e2e'); process.exit(ok === n ? 0 : 1);
