// Global Defensive (b13 BOMB · plantdefuse) over LAN in real browsers, on the CS2 map file with the imported assets,
// muted, freeze time 0: CS2's planter and defuser.
//  · Host (T) plants on Dust II's A site with key 5 + a held click: his view drops to the crouched eye (CS2 forces the
//    planter's duck), W held changes nothing (held in place), the host's roster has him crouched, and Cee (CT, watching
//    from a few metres) sees CS2's planting_crouch clip on his agent — a frame sheet of what Cee saw.
//  · Cee (CT, no kit: 10 s) defuses (b14 — the owner's list "What you can do while defusing", host-authoritative):
//    a decoy's pin pulled before E throws mid-defuse (from 54 HU, aim raised to the horizon: holding an angle); Mouse1 alone pulls no pin, Mouse2 → Mouse1 → let go of Mouse2 →
//    let go of Mouse1 throws a full smoke mid-defuse (the host's record: strength long), the defuse runs on; switching to
//    the AWP mid-defuse, it scopes in, a held trigger fires nothing until E is let go and then fires 150 ms later (b15: live CS2); R reloads,
//    C crouches (0.4× slower; the host's roster and Host's view show the crouched defuser), G drops the pistol, looking
//    straight down with the bomb behind keeps it (360°), turning away cuts it with CS2's spark heard on both pages (the
//    gains), looking back with E still held starts again; a trigger held while the defuse completes fires 150 ms after it (b15).
//    Host sees CS2's defuse clips; both pages agree on the outcome. Frame sheet: scoped defuse, a throw mid-defuse, the
//    look-away + spark.
//   GD_MAPS_DIR=<maps> GD_ASSETS_DIR=<assets> node tests/browser/gd-plant-defuse-lan-e2e.mjs <repo-root> <out-dir>
import { chromium } from 'playwright-core'; import { headRecStart, headRecStop } from './gd-head-rec.mjs'; import { spawn } from 'node:child_process'; import { mkdtempSync, mkdirSync, existsSync, writeFileSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root = '.', out = path.join(os.tmpdir(), 'gd-plant-defuse-e2e')] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const MAPS = process.env.GD_MAPS_DIR || path.join(root, 'user-maps'), ASSETS = process.env.GD_ASSETS_DIR || path.join(root, 'user-assets'), MAP = process.env.GD_MAP || 'dust2';
if (!existsSync(path.join(MAPS, MAP + '.bsp'))) { console.log('SKIP: no CS2 map file ' + MAP + ' in ' + MAPS); process.exit(0); }
const server = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'GDPLDF', HOST_KEY: 'k', GD_MAPS_DIR: MAPS, GD_ASSETS_DIR: ASSETS, CAMPAIGN_SAVE: path.join(mkdtempSync(path.join(os.tmpdir(), 'gdpd-')), 's.json') }, stdio: ['ignore', 'pipe', 'pipe'] });
process.on('exit', () => { try { server.kill(); } catch {} });
let serr = '', slog = ''; server.stderr.on('data', d => { serr += d; }); server.stdout.on('data', d => { slog += d; });
const base = await new Promise((r, j) => { const t = setTimeout(() => j(Error('no server: ' + serr.slice(-300))), 120000); server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) { clearTimeout(t); r('http://127.0.0.1:' + m[1]); } }); });
const browsers = [], launch = () => chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--mute-audio', '--use-angle=metal'] });
let ok = 0, n = 0; const errs = []; const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 400) : '')); };
async function open(who) { const bw = await launch(); browsers.push(bw); const p = await (await bw.newContext({ viewport: { width: 960, height: 600 } })).newPage(); p.on('pageerror', e => errs.push(who + ': ' + e.message)); p.on('dialog', d => d.accept());
  await p.addInitScript(() => { const ael = EventSource.prototype.addEventListener; EventSource.prototype.addEventListener = function (t, f, o) { return ael.call(this, t, t === 'players' ? e => { try { globalThis.__roster = JSON.parse(e.data); } catch {} return f(e); } : f, o); }; });
  await p.addInitScript(n => { localStorage.setItem('infra-face', 'smile'); localStorage.setItem('infra-name', n); localStorage.setItem('infra-face-name', n); }, who);
  await p.goto(base + '/', { waitUntil: 'domcontentloaded', timeout: 120000 }); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 120000 }); await p.waitForTimeout(800); return p; }
const act = (p, a) => p.evaluate(a => __infra.lab.lan.act({ type: 'arena', action: a }), a);
const R = p => p.evaluate(() => { const g = __infra.lab.world.operations.game, d = g.combat?.d, r = d?.round; return d && { teams: d.teams, phase: r?.phase, carrier: d.bomb?.carrier, plant: r?.plant ? { by: r.plant.by, y: r.plant.y } : null, defuse: r?.defuse ? { by: r.defuse.by, start: r.defuse.start, ms: r.defuse.ms } : null, planted: r?.planted ? { x: r.planted.x, y: r.planted.y, z: r.planted.z } : null, winner: r?.winner, reason: r?.reason }; });
const look = (p, fx, fz, tx, ty, tz, ey) => p.evaluate(a => __infra.lab.look(...a), [fx, fz, tx, ty, tz, ey]);
const HU = 2.54 / 16.5, EYE = 64.0626 * HU, DUCK = 46.045 * HU;
const rosterPose = (p, k) => p.evaluate(k => (globalThis.__roster || []).find?.(q => q.name?.toLowerCase() === k)?.pose || null, k);
// What the watcher's page shows of someone: crouch, and the one-shot clip on his CS2 agent (cs2-agents.js clip).
const seen = (p, k) => p.evaluate(k => { for (const m of (__infra.lab.lan.models || new Map()).values()) if (String(m.name || '').toLowerCase() === k) return { crouch: !!m.crouch, clip: m.cs?.clip ?? null, cs: !!m.cs, vis: !!m.g?.visible }; return null; }, k);
const shots = { plant: [], plantFP: [], throwMid: [], scoped: [], spark: [], crouch: [] };   // FP: the actor's own first-person view
let frameN = 0; const snap = async (p, list, label) => { const b = await p.screenshot({ type: 'jpeg', quality: 72 }); list.push([label, b.toString('base64')]); writeFileSync(path.join(out, 'frame-' + String(++frameN).padStart(2, '0') + '.jpg'), b); };   // each frame too (before/after photos)

const host = await open('Host'), cee = await open('Cee');
await host.evaluate(() => document.querySelector('[data-start=arena]').click()); await host.waitForTimeout(400); await host.selectOption('#ss-ar-kind', 'defuse'); await host.selectOption('#ss-ar-map', MAP); await host.selectOption('#ss-ar-bots', '0');
await host.evaluate(() => document.getElementById('ss-ar-host').click());
await host.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.world.operations.game.combat?.d?.teams?.host, null, { timeout: 300000 });
const code = await host.evaluate(() => __infra.lab.lan.roomCode);
await cee.evaluate(() => document.querySelector('[data-start=join]').click()); await cee.waitForSelector('#ss-code'); await cee.fill('#ss-jname', 'Cee'); await cee.fill('#ss-code', code); await cee.evaluate(() => document.getElementById('ss-join').click());
await cee.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.world.operations.game.combat?.d?.teams?.cee !== undefined && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), null, { timeout: 300000 });
for (const [p, k, side] of [[host, 'host', 't'], [cee, 'cee', 'ct']]) for (let i = 0; i < 20 && (await R(host))?.teams?.[k] !== side; i++) { await act(p, { type: 'team', team: side }); await host.waitForTimeout(700); }
await act(host, { type: 'settings', freeze: 0 }); await act(host, { type: 'settings', rules: { start: 16000 } });   // (b14: money for the AWP and two grenades in round 1)
await act(host, { type: 'start-match' }); await host.waitForFunction(() => __infra.lab.world.operations.game.arena.lobby?.started && __infra.lab.world.operations.game.combat.d.round.phase === 'live' && __infra.lab.world.operations.game.combat.d.bomb.carrier, null, { timeout: 60000 });
for (const p of [host, cee]) await p.evaluate(() => { if (!document.getElementById('ar-team').hidden) __infra.lab.arenaUI.teamMenu(false); });
await cee.waitForFunction(() => { const s = __infra.lab.world.operations.game.combat.spawnTo?.cee; return !!s; }, null, { timeout: 10000 }).catch(() => {});
await cee.waitForTimeout(1500);
const kit = await act(cee, { type: 'loadout', primary: 'sniper' }), fl = await act(cee, { type: 'buy-nade', kind: 'decoy' }), sm = await act(cee, { type: 'buy-nade', kind: 'smoke' });   // (kit: the AWP — b14; no defuse kit: 10 s)
const info = await cee.evaluate(async id => { const { ARENA_MAPS } = await import('/arena-maps.js'), { ARENA } = await import('/facility-layout.js'); const M = ARENA_MAPS[id]; const s = M.siteGoals?.A || M.sites.A; return { fromFile: !!M.fromFile, cx: ARENA.cx, cz: ARENA.cz, sx: s[0], sz: s[1], fy: M.nav ? M.nav.floorAt(s[0], s[1]) : 0 }; }, MAP);
let s = await R(host); check(`the CS2 ${MAP} map file is in use; Host T with the bomb, Cee CT; live (freeze 0); Cee bought an AWP, a decoy and a smoke`, info.fromFile && s.teams.host === 't' && s.teams.cee === 'ct' && s.phase === 'live' && s.carrier === 'host' && !kit?.error && !fl?.error && !sm?.error, JSON.stringify({ info, s, kit, fl, sm }));
console.log('  (server log mentions the map file: ' + new RegExp('"file":true|Map from file: ' + MAP + ' ').test(slog) + ')');

// ---- 1. Planting: forced crouch, held in place, seen by Cee as CS2's planting_crouch.
const X = info.cx + info.sx, Z = info.cz + info.sz, F = info.fy;
await look(host, X, Z, X + 30, F + EYE - 4, Z, F + EYE); await host.waitForTimeout(600);
await look(cee, X - 10, Z + 6, X, F + 2.2, Z, F + EYE); await cee.waitForTimeout(600);   // Cee: ~9 units off, looking at the planter
if (await host.evaluate(() => __infra.lab.pistol.current?.id !== 'c4')) { await host.keyboard.press('Digit5'); await host.waitForTimeout(800); }
const canPlant = await host.evaluate(() => __infra.lab.arenaUI.canPlantHere());
const eye0 = await host.evaluate(() => __infra.camera.position.y), pos0 = await host.evaluate(() => __infra.camera.position.toArray());
await host.mouse.move(480, 300); await host.mouse.down();
await host.waitForFunction(() => __infra.lab.world.operations.game.combat.d.round.plant?.by === 'host', null, { timeout: 5000 }).catch(() => {});
await host.keyboard.down('KeyW');   // held in place: W changes nothing while the plant runs
const plantT0 = Date.now(); let minEye = eye0, rCrouch = false, cSeen = [];
while (Date.now() - plantT0 < 2900) { minEye = Math.min(minEye, await host.evaluate(() => __infra.camera.position.y)); const rp = await rosterPose(cee, 'host'); if (rp?.crouched) rCrouch = true; const v = await seen(cee, 'host'); if (v) cSeen.push(v.clip + (v.crouch ? '/c' : '')); if (shots.plant.length < 4 && Date.now() - plantT0 > 400 + shots.plant.length * 700) await snap(cee, shots.plant, `Cee sees Host planting · ${((Date.now() - plantT0) / 1000).toFixed(1)} s`); if (!shots.plantFP.length && Date.now() - plantT0 > 1400) await snap(host, shots.plantFP, `Host's own view while planting · eye ${(await host.evaluate(() => __infra.camera.position.y)).toFixed(2)}`); await host.waitForTimeout(120); }
const pos1 = await host.evaluate(() => __infra.camera.position.toArray());
await host.keyboard.up('KeyW');
s = await R(host);
check('Host on site A can plant; the plant runs on the host', canPlant && (s.plant?.by === 'host' || s.phase === 'planted'), JSON.stringify(s.plant || s.phase));
check('the planter\'s view drops to CS2\'s crouched eye (46 HU, forced duck)', eye0 - minEye > (EYE - DUCK) * .8, `eye ${eye0.toFixed(2)} → ${minEye.toFixed(2)} (crouch drop ${(EYE - DUCK).toFixed(2)})`);
check('W held while planting moves nothing (held in place)', Math.hypot(pos1[0] - pos0[0], pos1[2] - pos0[2]) < .3, 'moved ' + Math.hypot(pos1[0] - pos0[0], pos1[2] - pos0[2]).toFixed(3));
check('the host\'s roster has the planter crouched (others\' hit boxes and bodies)', rCrouch);
check('Cee sees CS2\'s planting_crouch clip on Host\'s agent, crouched', cSeen.some(v => v.startsWith('c4/plant_crouch')) && cSeen.some(v => v.endsWith('/c')), [...new Set(cSeen)].join(' '));
await host.waitForFunction(() => __infra.lab.world.operations.game.combat.d.round.phase === 'planted', null, { timeout: 6000 }).catch(() => {}); await host.mouse.up();
s = await R(host); check('planted; the bomb lies on the floor under the crouched planter', s.phase === 'planted' && Math.abs(s.planted.y - F) < 1, JSON.stringify(s.planted) + ' floor ' + F.toFixed(2));
await host.waitForTimeout(800); const eyeAfter = await host.evaluate(() => __infra.camera.position.y);
check('after the plant the planter stands again', eyeAfter - minEye > (EYE - DUCK) * .8, eyeAfter.toFixed(2));

// ---- 2. Defusing (b14): look around, throw, scope + held trigger, reload, crouch, switch, drop; the spark.
const B = s.planted; await look(host, B.x + 10, B.z - 6, B.x - 2.2, B.y + 2.2, B.z, B.y + EYE);
// the host's page records which clip Cee's agent plays, Cee's head height, and every grenade the host streams (with the defuse at that moment)
await host.evaluate(() => { globalThis.__clips = []; const f = () => { for (const m of (__infra.lab.lan.models || new Map()).values()) if (String(m.name || '').toLowerCase() === 'cee') { const c = m.cs?.clip ?? null; if (__clips.at(-1) !== c) __clips.push(c); } if (__clips.length < 400) requestAnimationFrame(f); }; requestAnimationFrame(f);
  globalThis.__nades = {}; const g = () => { const C = __infra.lab.world.operations.game.combat; for (const n of C.nades || []) if (!__nades[n.id]) __nades[n.id] = { kind: n.kind, by: n.by, strength: n.strength, defusing: C.d?.round?.defuse?.by || null }; requestAnimationFrame(g); }; requestAnimationFrame(g);
  globalThis.__head = []; const t0 = performance.now(), v = new (__infra.camera.position.constructor)(); const h = () => { for (const m of (__infra.lab.lan.models || new Map()).values()) if (String(m.name || '').toLowerCase() === 'cee') { const b = m.g?.getObjectByName?.('head_0'); if (b) { b.getWorldPosition(v); __head.push([Math.round(performance.now() - t0), m.cs?.clip ?? null, +v.y.toFixed(2), !!m.crouch]); } } if (performance.now() - t0 < 60000) requestAnimationFrame(h); }; requestAnimationFrame(h); });
for (const p of [host, cee]) await p.evaluate(async () => { const m = await import('/gd-sounds.js'); globalThis.__taps = []; m.setGdTap((id, gain, hu, occ) => { if (/^c4\.(spark|disarm)/.test(id)) __taps.push([id, +gain.toFixed(4), +hu.toFixed(1), Math.round(performance.now())]); }); });
await host.waitForTimeout(400);
// where Cee defuses from: a heading from the bomb on its own floor with a clear line (the page's map) — far (8.3 units,
// 54 HU: throws and the AWP held level, over the bomb) and near (2.2 units, 14 HU: on top of it)
const HDG = await cee.evaluate(async ({ B, cx, cz, EYE }) => { const { ARENA_MAPS } = await import('/arena-maps.js'), { segmentClear } = await import('/arena-maps.js'); const M = ARENA_MAPS[__infra.lab.world.operations.game.arena.map], bx = __infra.lab.arenaScene?.boxes;
  for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, ux = Math.cos(a), uz = Math.sin(a); const fl = r => M.nav.floorAt(B.x - cx + ux * r, B.z - cz + uz * r); if (![2.2, 5, 8.3, 11].every(r => Math.abs(fl(r) - B.y) < .05)) continue;
    const ex = B.x + ux * 8.3, ez = B.z + uz * 8.3; if (bx && !segmentClear(bx, ex, B.y + EYE, ez, B.x, B.y + .46, B.z)) continue; if (bx && !segmentClear(bx, ex, B.y + EYE, ez, B.x - ux * 25, B.y + EYE, B.z - uz * 25)) continue; return [ux, uz]; } return [-1, 0]; }, { B, cx: info.cx, cz: info.cz, EYE });
const DEY = B.y + EYE, AX = B.x + HDG[0] * 8.3, AZ = B.z + HDG[1] * 8.3, DX = B.x + HDG[0] * 2.2, DZ = B.z + HDG[1] * 2.2;
const lookBomb = (far = false) => far ? look(cee, AX, AZ, B.x, B.y, B.z, DEY) : look(cee, DX, DZ, B.x, B.y, B.z, DEY);
const lookLevel = () => look(cee, AX, AZ, B.x - HDG[0] * 30, DEY, B.z - HDG[1] * 30, DEY);   // (aim raised to the horizon, the bomb 48° below: inside the 60° keep cone)
console.log('  (Cee defuses from heading ' + HDG.map(v => v.toFixed(2)).join(',') + ')');
await look(host, B.x - HDG[1] * 11 + HDG[0] * 4, B.z + HDG[0] * 11 + HDG[1] * 4, B.x + HDG[0] * 4, B.y + 2.2, B.z + HDG[1] * 4, B.y + EYE);
await lookBomb(true); await cee.waitForTimeout(500);
const W = () => cee.evaluate(() => __infra.lab.pistol.current?.id), defBy = async () => (await R(host)).defuse?.by || null;
const toSlot = async (key, re, tries = 4) => { for (let i = 0; i < tries && !re.test(await W() || ''); i++) { await cee.keyboard.press(key); await cee.waitForTimeout(500); } await cee.waitForTimeout(700); return W(); };
const P_ = () => cee.evaluate(() => { const P = __infra.lab.pistol; return { w: P.current?.id, scope: P.scope, shots: P.shots, nade: P.nade, reloading: !!P.reloading }; });
// 2a. a decoy's pin pulled before E: thrown on its release mid-defuse
let w = await toSlot('Digit4', /decoy/); await cee.mouse.move(480, 300); await cee.mouse.down(); await cee.waitForTimeout(600);
const pinBefore = (await P_()).nade?.state; await cee.keyboard.down('KeyE');
const dOn = await host.waitForFunction(() => __infra.lab.world.operations.game.combat.d.round.defuse?.by === 'cee', null, { timeout: 5000 }).then(() => true, () => false);
check('Cee (pin pulled) holds E on the bomb from 54 HU: defusing — the pin stays out', dOn && w === 'decoy' && pinBefore === 'held' && (await P_()).nade?.state === 'held', JSON.stringify({ w, pinBefore, now: (await P_()).nade }));
await lookLevel(); await cee.waitForTimeout(300); const heldLvl = await defBy(); await cee.mouse.up(); await cee.waitForTimeout(250); await snap(host, shots.throwMid, 'Host sees Cee throw the decoy mid-defuse'); await cee.waitForTimeout(400);
{ const ns = Object.values(await host.evaluate(() => __nades)); const f = ns.find(n => n.kind === 'decoy' && /cee/i.test(n.by)); check('aim raised to the horizon from 54 HU (the bomb 48° below): still defusing (holding an angle); the release throws the decoy mid-defuse — the host streams it while Cee\'s defuse runs, and the defuse runs on (SDK: a throw never ends it)', heldLvl === 'cee' && !!f && f.defusing === 'cee' && await defBy() === 'cee', JSON.stringify({ heldLvl, f, def: await defBy() })); }
// 2b. switch to the smoke mid-defuse; Mouse1 alone pulls nothing; Mouse2 → Mouse1 → let go of Mouse2 → let go of Mouse1: a full throw
w = await toSlot('Digit4', /smoke/); check('a weapon switch mid-defuse (key 4 → the smoke) works and the defuse runs on', w === 'smoke' && await defBy() === 'cee', JSON.stringify({ w, def: await defBy() }));
await cee.mouse.down(); await cee.waitForTimeout(450); const m1only = (await P_()).nade?.state; await cee.mouse.up(); await cee.waitForTimeout(150);
check('defusing: Mouse1 alone pulls no pin (SDK: the primary attack waits)', m1only === 'idle', m1only);
await lookLevel(); await cee.waitForTimeout(200); await cee.mouse.down({ button: 'right' }); await cee.waitForTimeout(450); const r1 = (await P_()).nade; await cee.mouse.down(); await cee.waitForTimeout(450); const r2 = (await P_()).nade;
await cee.mouse.up({ button: 'right' }); await cee.waitForTimeout(500); const r3 = (await P_()).nade; await snap(cee, shots.throwMid, `Cee's view: Mouse2 → Mouse1 → let go of Mouse2, strength ${(+r3?.s).toFixed(2)}`);
await cee.mouse.up(); await cee.waitForTimeout(250); await snap(host, shots.throwMid, 'Host sees Cee throw the smoke (full) mid-defuse'); await cee.waitForTimeout(400);
{ const ns = Object.values(await host.evaluate(() => __nades)); const sm2 = ns.find(n => n.kind === 'smoke' && /cee/i.test(n.by));
  check('Mouse2 pulls the pin mid-defuse (strength 0); Mouse1 added: towards medium; Mouse2 let go: no throw yet, full', r1?.state !== 'idle' && r1?.s === 0 && r2?.s > .2 && r2?.s <= .5 && r3?.state === 'held' && r3?.s >= .99, JSON.stringify({ r1, r2, r3 }));
  check('…let go of Mouse1: the host streams Cee\'s smoke at full strength, thrown while defusing; the defuse runs on', !!sm2 && sm2.strength === 'long' && sm2.defusing === 'cee' && await defBy() === 'cee', JSON.stringify({ sm2, def: await defBy() })); }
const cs2Body = !!(await seen(host, 'cee'))?.cs; if (cs2Body) await headRecStart(host, 'cee');   // (final: Cee's body on the host's page, every drawn frame through the let-go)
await cee.keyboard.up('KeyE'); await cee.waitForTimeout(500); check('let go of E: the defuse stopped (progress lost, as CS2)', !(await R(host)).defuse);
if (cs2Body) { const hr = await headRecStop(host), rows = hr.rows, i0 = rows.findIndex(r => r.rdc), fade = rows.filter(r => r.dc >= 0), after = i0 >= 0 ? rows.slice(Math.max(0, i0 - 2)) : []; let step = 0; for (let i = 1; i < after.length; i++) step = Math.max(step, Math.abs(after[i].y - after[i - 1].y));
  const worst = after.reduce((b, r) => Math.max(b, r.err), 0), dcRec = await host.evaluate(() => __infra.lab.world.operations.game.combat?.d?.round?.dc || null);
  check('…the defuse let go of fades out on the host\'s page (CS2 agents): the round keeps who, when and how far in (round.dc), the clip is drawn fading for 0.15 s, the drawn head never moves more than 4 HU in a frame and the head capsule stays within 3 HU of it (rounds 8–9: the clip went in one frame)', !hr.err && dcRec?.by === 'cee' && dcRec.t > 0 && fade.length >= 2 && step < 4 && worst < 3,
    `round.dc ${JSON.stringify(dcRec)} · ${fade.length} fading frames, largest head step ${step.toFixed(2)} HU a frame, head capsule worst ${worst} HU over ${after.length} frames${hr.err ? ' · ' + hr.err : ''}`); }
// 2c. the AWP: scope in while defusing; a held trigger fires 150 ms after E is let go (b15: live CS2's fire delay)
w = await toSlot('Digit1', /sniper/); await cee.waitForTimeout(500); await lookBomb(true); await cee.waitForTimeout(300);
await cee.keyboard.down('KeyE'); await host.waitForFunction(() => __infra.lab.world.operations.game.combat.d.round.defuse?.by === 'cee', null, { timeout: 5000 }).catch(() => {});
await cee.waitForTimeout(300); await lookLevel(); await cee.waitForTimeout(200); await cee.mouse.down({ button: 'right' }); await cee.waitForTimeout(80); await cee.mouse.up({ button: 'right' }); await cee.waitForTimeout(400);
const sc1 = await P_(); await snap(cee, shots.scoped, 'Cee scoped in with the AWP while defusing, holding the angle past the bomb'); await snap(host, shots.scoped, 'Host sees Cee defusing with the AWP scoped');
const hostShot0 = (await rosterPose(host, 'cee'))?.shot?.n ?? null; await cee.mouse.down(); await cee.waitForTimeout(500); const sc2 = await P_(); const hostShot1 = (await rosterPose(host, 'cee'))?.shot?.n ?? null;
check('the AWP mid-defuse: scoped in (the owner\'s list), the defuse runs on, the weapon is drawn', w === 'sniper' && sc1.scope >= 1 && await defBy() === 'cee' && await cee.evaluate(() => __infra.lab.pistol.viewShown !== undefined), JSON.stringify({ w, sc1 }));
check('…Mouse1 held mid-defuse: no shot (the client\'s count and the host\'s record unchanged)', sc2.shots === sc1.shots && hostShot1 === hostShot0, JSON.stringify({ sc1: sc1.shots, sc2: sc2.shots, hostShot0, hostShot1 }));
await cee.evaluate(() => { globalThis.__rel = null; const P = __infra.lab.pistol, s0 = P.shots; addEventListener('keyup', e => { if (e.code !== 'KeyE') return; const t0 = performance.now(); const f = () => { if (P.shots !== s0) { __rel = { ms: performance.now() - t0, shots: P.shots - s0 }; return; } if (performance.now() - t0 < 3000) requestAnimationFrame(f); }; requestAnimationFrame(f); }, { once: true }); });
await cee.keyboard.up('KeyE'); await cee.waitForTimeout(600); const rel = await cee.evaluate(() => __rel); await cee.mouse.up(); await cee.waitForTimeout(400); const hostShot2 = (await rosterPose(host, 'cee'))?.shot?.n ?? null;
check('…let go of E with Mouse1 still held: the AWP fires once, 150 ms after the defuse ends (live CS2; + a LAN round trip and a frame), the host records it', rel?.shots === 1 && rel.ms >= 150 && rel.ms < 300 && hostShot2 !== hostShot1, JSON.stringify({ rel, hostShot1, hostShot2 }));
// 2d. reload, crouch, drop, look around — all while defusing
await lookBomb(); await cee.waitForTimeout(400); await cee.keyboard.down('KeyE'); await host.waitForFunction(() => __infra.lab.world.operations.game.combat.d.round.defuse?.by === 'cee', null, { timeout: 5000 }).catch(() => {}); const dStart = (await R(host)).defuse?.start;
const eyeS = await cee.evaluate(() => __infra.camera.position.y); await cee.keyboard.down('KeyC');
const duckT = await cee.evaluate(async y0 => { const t0 = performance.now(); while (performance.now() - t0 < 2000) { if (y0 - __infra.camera.position.y > 2.70) return performance.now() - t0; await new Promise(r => requestAnimationFrame(r)); } return null; }, eyeS);
await cee.waitForTimeout(1000); const rpC = await rosterPose(host, 'cee'), hvC = await seen(host, 'cee'); await snap(host, shots.crouch, 'Host sees Cee crouched while defusing');
check('C mid-defuse: Cee crouches at 0.4× (fully down ≈ 0.31 s, a fresh crouch is 0.125 s — SDK), the defuse runs on', duckT !== null && duckT > 220 && duckT < 600 && await defBy() === 'cee', JSON.stringify({ duckT, eyeS }));
check('…the host\'s roster has him crouched with his eye (head hit box) at the crouched height; Host\'s page draws him crouched, in CS2\'s crouched defuse loop', rpC?.crouched === true && Math.abs(rpC.y - (B.y + DUCK)) < .6 && hvC?.crouch === true && hvC?.clip === 'defuse/loop_crouch', JSON.stringify({ rp: rpC && { y: rpC.y, crouched: rpC.crouched }, want: B.y + DUCK, hvC }));
await cee.keyboard.up('KeyC'); await cee.waitForTimeout(600);
await cee.keyboard.press('KeyR'); await cee.waitForTimeout(250); const rl = await P_(); check('R mid-defuse reloads the AWP (SDK, thespike.gg); the defuse runs on', rl.reloading && await defBy() === 'cee', JSON.stringify(rl));
w = await toSlot('Digit2', /usps|p2000|pistol|deagle/); const g0 = await host.evaluate(() => (__infra.lab.world.operations.game.combat.ground || []).length); await cee.keyboard.press('KeyG'); await cee.waitForTimeout(700);
const g1 = await host.evaluate(() => (__infra.lab.world.operations.game.combat.ground || []).filter(it => /^(usps|p2000|pistol|deagle|glock)$/.test(it.item)).length), wAfter = await W();
check('G mid-defuse drops the pistol (SDK HandleDropWeapon: no defuse check); the defuse runs on', /usps|p2000|pistol/.test(w || '') && g1 >= 1 && wAfter !== w && await defBy() === 'cee', JSON.stringify({ w, g0, g1, wAfter, def: await defBy() }));
// on top of the bomb: aim straight down with the bomb behind you — still defusing (a 360° turn)
await look(cee, DX, DZ, DX + HDG[0] * .25, B.y - 20, DZ + HDG[1] * .25, DEY); await cee.waitForTimeout(600); const yawBehind = await cee.evaluate(() => [__infra.lab.pistol.current?.id]);
check('aiming straight down with the bomb behind (yaw turned 180°): still defusing — up to 360° on top of it', await defBy() === 'cee' && (await R(host)).defuse?.start === dStart, JSON.stringify({ def: (await R(host)).defuse, dStart }));
const spark0 = await host.evaluate(() => __infra.lab.world.operations.game.combat.d.round.spark?.n || 0), tap0 = await host.evaluate(() => __taps.length), ctap0 = await cee.evaluate(() => __taps.length);
// turning away (level, the bomb behind): the defuse breaks at once and sparks for everyone
await look(cee, DX, DZ, DX + HDG[0] * 10, DEY, DZ + HDG[1] * 10, DEY); const tCut = Date.now(); await cee.waitForTimeout(90); await snap(cee, shots.spark, "Cee turned away: the defuse cut, CS2's spark"); await cee.waitForTimeout(500); await snap(host, shots.spark, 'Host: Cee turned away from the bomb — spark at the bomb');
{ const r = await R(host), sp = await host.evaluate(() => __infra.lab.world.operations.game.combat.d.round.spark), ht = (await host.evaluate(() => __taps)).slice(tap0).filter(t => t[0] === 'c4.spark'), ct = (await cee.evaluate(() => __taps)).slice(ctap0).filter(t => t[0] === 'c4.spark');
  const hs = await host.evaluate(() => __infra.lab.arenaUI.sparks.slice(-1)[0] || null), cs = await cee.evaluate(() => __infra.lab.arenaUI.sparks.slice(-1)[0] || null), cDef = await cee.evaluate(() => __infra.lab.world.operations.game.combat.d.round.defuse?.by || null);
  check('turning away (the bomb out of CS2\'s 120° cone): the host ends the defuse and records the spark (by Cee)', !r.defuse && sp?.n === spark0 + 1 && sp.by === 'cee' && !cDef, JSON.stringify({ def: r.defuse, sp, spark0 }));
  check('…both pages hear CS2\'s spark at the bomb (c4.spark → DoSpark; gain = vol .5 ±.1 × Weapons .6 × the 6→1000 HU curve; muted run: read from the mixer tap)', ht.length === 1 && ct.length === 1 && !!hs?.played && !!cs?.played && ht[0][1] > 0 && ct[0][1] > ht[0][1] * .5, JSON.stringify({ host: ht, cee: ct, hs, cs }));
  console.log('  (spark taps [id, gain, HU from the ear]: host ' + JSON.stringify(ht) + ' · cee ' + JSON.stringify(ct) + ')'); }
// E still held: looking back starts it again, from 0 (CS2's continuous use)
await lookBomb(); const back = await host.waitForFunction(st => { const d = __infra.lab.world.operations.game.combat.d.round.defuse; return d?.by === 'cee' && d.start > st; }, dStart, { timeout: 4000 }).then(() => true, () => false);
check('E still held, looking back at the bomb: the defuse starts again (from 0)', back, JSON.stringify((await R(host)).defuse));
// (b14 review) the host enforces the cone on its own: Cee's page is made to swallow its own 'cone' let-go (a stale or
// tampered client), Cee flicks away fast (one frame) — the host's tick ends the defuse from Cee's pose and both pages spark
{ await cee.waitForTimeout(400); const st0 = (await R(host)).defuse?.start, sp1 = await host.evaluate(() => __infra.lab.world.operations.game.combat.d.round.spark?.n || 0), ht1 = await host.evaluate(() => __taps.length), ct1 = await cee.evaluate(() => __taps.length);
  // (1.9.4 AGENTS final 2) The page's second let-go is swallowed with it: arena-ui.js holdSync sends a plain let-go (no
  // 'cone') on the next frame while the host still has the defuse and the page does not hold it (setHeld, every frame) —
  // with only the first swallowed, that plain let-go raced Cee's flicked pose to the host: whichever came first decided
  // (the let-go: the defuse ends with no spark — this check red in 3 of 3 runs on one machine, green on another, and the
  // same on 1.9.3's code). The page now sends no let-go at all, so only the host's own tick can end the defuse.
  await cee.evaluate(() => { const u = __infra.lab.arenaUI, f = u.defuseHold, sh = u.setHeld; globalThis.__dhSent = []; globalThis.__dhOrig = f; globalThis.__shOrig = sh; globalThis.__dhSw = false;
    u.defuseHold = (h, l, w) => { __dhSent.push([h, w || null]); if (!h && w === 'cone') { __dhSw = true; return Promise.resolve({ ok: 'swallowed' }); } return f.call(u, h, l, w); };
    u.setHeld = (p, d) => sh.call(u, p, d || __dhSw); });
  await look(cee, DX, DZ, DX + HDG[0] * 10, DEY, DZ + HDG[1] * 10, DEY); await cee.waitForTimeout(700);
  const r = await R(host), sp = await host.evaluate(() => __infra.lab.world.operations.game.combat.d.round.spark), sent = await cee.evaluate(() => __dhSent), ht = (await host.evaluate(() => __taps)).slice(ht1).filter(t => t[0] === 'c4.spark'), ct = (await cee.evaluate(() => __taps)).slice(ct1).filter(t => t[0] === 'c4.spark');
  await cee.evaluate(() => { __infra.lab.arenaUI.defuseHold = __dhOrig; __infra.lab.arenaUI.setHeld = __shOrig; });
  check('host-enforced: Cee\'s own let-go swallowed (and its re-send), a fast flick away — the host\'s tick ends the defuse from Cee\'s pose, records the spark, both pages hear it once', !!st0 && !r.defuse && sp?.n === sp1 + 1 && sp.by === 'cee' && sent.some(x => x[0] === false && x[1] === 'cone') && ht.length === 1 && ct.length === 1, JSON.stringify({ st0, def: r.defuse, sp, sp1, sent, ht, ct }));
  await lookBomb(); const back2 = await host.waitForFunction(st => { const d = __infra.lab.world.operations.game.combat.d.round.defuse; return d?.by === 'cee' && d.start > st; }, st0 || 0, { timeout: 4000 }).then(() => true, () => false);
  check('…E still held, looking back: the defuse starts again', back2, JSON.stringify((await R(host)).defuse)); }
await cee.keyboard.up('KeyE'); await cee.waitForTimeout(500);
// 2e. the held trigger fires 150 ms after the defuse completes (b15)
w = await toSlot('Digit1', /sniper/); await cee.waitForTimeout(300); await cee.waitForFunction(() => !__infra.lab.pistol.reloading, null, { timeout: 6000 }).catch(() => {});
await lookBomb(); await cee.waitForTimeout(400); await cee.keyboard.down('KeyE'); await host.waitForFunction(() => __infra.lab.world.operations.game.combat.d.round.defuse?.by === 'cee', null, { timeout: 5000 }).catch(() => {});
await cee.mouse.down({ button: 'right' }); await cee.waitForTimeout(80); await cee.mouse.up({ button: 'right' }); await cee.waitForTimeout(300); await cee.mouse.down();
await cee.evaluate(() => { globalThis.__done = null; const P = __infra.lab.pistol, s0 = P.shots; let tOver = null; const f = () => { const ph = __infra.lab.world.operations.game.combat.d.round.phase; if (ph === 'over' && tOver === null) tOver = performance.now(); if (P.shots !== s0) { __done = { shots: P.shots - s0, ms: tOver === null ? null : performance.now() - tOver, before: tOver === null }; return; } requestAnimationFrame(f); }; requestAnimationFrame(f); });
const done = await host.waitForFunction(() => __infra.lab.world.operations.game.combat.d.round.phase === 'over', null, { timeout: 14000 }).then(() => true, () => false); await cee.waitForTimeout(500);
const dn = await cee.evaluate(() => __done); await cee.mouse.up(); await cee.keyboard.up('KeyE');
check('Mouse1 held (AWP scoped) through to the end: no shot before, one shot 150 ms after the defuse completes (live CS2)', dn?.shots === 1 && dn.before === false && dn.ms !== null && dn.ms >= 140 && dn.ms < 230, JSON.stringify(dn));
const clipsSeen = await host.evaluate(() => __clips.slice()); check('Host sees CS2\'s defuse clips on Cee\'s agent (enter, the loop; crouched: the crouched loop)', clipsSeen.some(c => /^defuse\/enter/.test(c || '')) && clipsSeen.some(c => /^defuse\/loop/.test(c || '')) && clipsSeen.some(c => /crouch/.test(c || '')), JSON.stringify(clipsSeen));
const sh = await R(host), sc = await R(cee);
check('the defuse completes — both pages: CTs win by defuse', done && sh.winner === 'ct' && sh.reason === 'defuse' && sc.winner === 'ct' && sc.reason === 'defuse', JSON.stringify([sh.winner, sh.reason, sc.winner, sc.reason]));
check('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));

// The frame sheets: what each watched, in one picture.
{ const p = await (await browsers[0].newContext({ viewport: { width: 1440, height: 920 } })).newPage(); const html = `<body style="margin:0;background:#111;color:#eee;font:14px sans-serif">${[['Planting · seen by Cee (CT)', shots.plant], ['A throw mid-defuse (pin before E; Mouse2 → Mouse1 → let go of Mouse2: full)', shots.throwMid], ['Scoped defuse (AWP)', shots.scoped], ['Look away: the defuse cut, CS2 spark', shots.spark], ['Crouched defuse · seen by Host', shots.crouch], ['First person: the planter', shots.plantFP]].map(([h, l]) => `<h3 style="margin:6px">${h}</h3><div style="display:flex;flex-wrap:wrap">${l.map(([t, b]) => `<figure style="margin:4px;width:350px"><img style="width:350px" src="data:image/jpeg;base64,${b}"><figcaption>${t}</figcaption></figure>`).join('')}</div>`).join('')}</body>`;
  await p.setContent(html); await p.waitForTimeout(500); await p.screenshot({ path: path.join(out, 'plant-defuse-sheet.jpg'), type: 'jpeg', quality: 80, fullPage: true }); }
writeFileSync(path.join(out, 'result.json'), JSON.stringify({ ok, n }, null, 1)); writeFileSync(path.join(out, 'server.log'), slog + '\n--- stderr ---\n' + serr);   // (b14: the room's log — which map file it served)
console.log((ok === n ? 'PASS' : 'FAIL') + `: gd-plant-defuse-lan-e2e · ${ok}/${n} · sheet ${path.join(out, 'plant-defuse-sheet.jpg')}`);
for (const b of browsers) await b.close().catch(() => {}); server.kill(); process.exit(ok === n ? 0 : 1);
