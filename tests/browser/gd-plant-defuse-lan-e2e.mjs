// Global Defensive (b13 BOMB · plantdefuse) over LAN in real browsers, on the CS2 map file with the imported assets,
// muted, freeze time 0: CS2's planter and defuser.
//  · Host (T) plants on Dust II's A site with key 5 + a held click: his view drops to the crouched eye (CS2 forces the
//    planter's duck), W held changes nothing (held in place), the host's roster has him crouched, and Cee (CT, watching
//    from a few metres) sees CS2's planting_crouch clip on his agent — a frame sheet of what Cee saw.
//  · Cee (CT, kit) holds E on the bomb: meanwhile a click fires nothing, a right click never scopes, R never reloads,
//    keys 1 / 2 / 4 never switch, a forged throw is refused by the host and the flashbang stays in the pocket; the defuse
//    runs on; he lets go and the weapon is back up 150 ms later (CS2 1.41.1.3), not after a full deploy; E again and the
//    defuse completes — Host sees CS2's defuse clip on Cee's agent (frame sheet). Both pages agree on the outcome.
//   GD_MAPS_DIR=<maps> GD_ASSETS_DIR=<assets> node tests/browser/gd-plant-defuse-lan-e2e.mjs <repo-root> <out-dir>
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import { mkdtempSync, mkdirSync, existsSync, writeFileSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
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
  await p.goto(base + '/', { timeout: 120000 }); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 120000 }); await p.waitForTimeout(800); return p; }
const act = (p, a) => p.evaluate(a => __infra.lab.lan.act({ type: 'arena', action: a }), a);
const R = p => p.evaluate(() => { const g = __infra.lab.world.operations.game, d = g.combat?.d, r = d?.round; return d && { teams: d.teams, phase: r?.phase, carrier: d.bomb?.carrier, plant: r?.plant ? { by: r.plant.by, y: r.plant.y } : null, defuse: r?.defuse ? { by: r.defuse.by, start: r.defuse.start, ms: r.defuse.ms } : null, planted: r?.planted ? { x: r.planted.x, y: r.planted.y, z: r.planted.z } : null, winner: r?.winner, reason: r?.reason }; });
const look = (p, fx, fz, tx, ty, tz, ey) => p.evaluate(a => __infra.lab.look(...a), [fx, fz, tx, ty, tz, ey]);
const HU = 2.54 / 16.5, EYE = 64.0626 * HU, DUCK = 46.045 * HU;
const rosterPose = (p, k) => p.evaluate(k => (globalThis.__roster || []).find?.(q => q.name?.toLowerCase() === k)?.pose || null, k);
// What the watcher's page shows of someone: crouch, and the one-shot clip on his CS2 agent (cs2-agents.js clip).
const seen = (p, k) => p.evaluate(k => { for (const m of (__infra.lab.lan.models || new Map()).values()) if (String(m.name || '').toLowerCase() === k) return { crouch: !!m.crouch, clip: m.cs?.clip ?? null, cs: !!m.cs, vis: !!m.g?.visible }; return null; }, k);
const shots = { plant: [], defuse: [], plantFP: [], defuseFP: [] };   // FP: the actor's own first-person view
let frameN = 0; const snap = async (p, list, label) => { const b = await p.screenshot({ type: 'jpeg', quality: 72 }); list.push([label, b.toString('base64')]); writeFileSync(path.join(out, 'frame-' + String(++frameN).padStart(2, '0') + '.jpg'), b); };   // each frame too (before/after photos)

const host = await open('Host'), cee = await open('Cee');
await host.evaluate(() => document.querySelector('[data-start=arena]').click()); await host.waitForTimeout(400); await host.selectOption('#ss-ar-kind', 'defuse'); await host.selectOption('#ss-ar-map', MAP); await host.selectOption('#ss-ar-bots', '0');
await host.evaluate(() => document.getElementById('ss-ar-host').click());
await host.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.world.operations.game.combat?.d?.teams?.host, null, { timeout: 300000 });
const code = await host.evaluate(() => __infra.lab.lan.roomCode);
await cee.evaluate(() => document.querySelector('[data-start=join]').click()); await cee.waitForSelector('#ss-code'); await cee.fill('#ss-jname', 'Cee'); await cee.fill('#ss-code', code); await cee.evaluate(() => document.getElementById('ss-join').click());
await cee.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.world.operations.game.combat?.d?.teams?.cee !== undefined && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), null, { timeout: 300000 });
for (const [p, k, side] of [[host, 'host', 't'], [cee, 'cee', 'ct']]) for (let i = 0; i < 20 && (await R(host))?.teams?.[k] !== side; i++) { await act(p, { type: 'team', team: side }); await host.waitForTimeout(700); }
await act(host, { type: 'settings', freeze: 0 });
await act(host, { type: 'start-match' }); await host.waitForFunction(() => __infra.lab.world.operations.game.arena.lobby?.started && __infra.lab.world.operations.game.combat.d.round.phase === 'live' && __infra.lab.world.operations.game.combat.d.bomb.carrier, null, { timeout: 60000 });
for (const p of [host, cee]) await p.evaluate(() => { if (!document.getElementById('ar-team').hidden) __infra.lab.arenaUI.teamMenu(false); });
await cee.waitForFunction(() => { const s = __infra.lab.world.operations.game.combat.spawnTo?.cee; return !!s; }, null, { timeout: 10000 }).catch(() => {});
await cee.waitForTimeout(1500);
const kit = await act(cee, { type: 'buy-kit' }), fl = await act(cee, { type: 'buy-nade', kind: 'flash' });
const info = await cee.evaluate(async id => { const { ARENA_MAPS } = await import('/arena-maps.js'), { ARENA } = await import('/facility-layout.js'); const M = ARENA_MAPS[id]; const s = M.siteGoals?.A || M.sites.A; return { fromFile: !!M.fromFile, cx: ARENA.cx, cz: ARENA.cz, sx: s[0], sz: s[1], fy: M.nav ? M.nav.floorAt(s[0], s[1]) : 0 }; }, MAP);
let s = await R(host); check(`the CS2 ${MAP} map file is in use; Host T with the bomb, Cee CT; live (freeze 0); Cee bought a kit and a flashbang`, info.fromFile && s.teams.host === 't' && s.teams.cee === 'ct' && s.phase === 'live' && s.carrier === 'host' && !kit?.error && !fl?.error, JSON.stringify({ info, s, kit, fl }));
console.log('  (server log mentions the map file: ' + /"file":true|tris/.test(slog) + ')');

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

// ---- 2. Defusing: hands tied; the host refuses a forged throw; 150 ms after letting go; seen by Host.
const B = s.planted; await look(host, B.x + 10, B.z - 6, B.x - 2.2, B.y + 2.2, B.z, B.y + EYE);
// the host's page records which clip Cee's agent plays, every frame, from before the press
await host.evaluate(() => { globalThis.__clips = []; const f = () => { for (const m of (__infra.lab.lan.models || new Map()).values()) if (String(m.name || '').toLowerCase() === 'cee') { const c = m.cs?.clip ?? null; if (__clips.at(-1) !== c) __clips.push(c); } if (__clips.length < 400) requestAnimationFrame(f); }; requestAnimationFrame(f);
  globalThis.__head = []; const t0 = performance.now(), v = new (__infra.camera.position.constructor)(); const h = () => { for (const m of (__infra.lab.lan.models || new Map()).values()) if (String(m.name || '').toLowerCase() === 'cee') { const b = m.g?.getObjectByName?.('head_0'); if (b) { b.getWorldPosition(v); __head.push([Math.round(performance.now() - t0), m.cs?.clip ?? null, +v.y.toFixed(2)]); } } if (performance.now() - t0 < 30000) requestAnimationFrame(h); }; requestAnimationFrame(h); }); await host.waitForTimeout(500);
await look(cee, B.x - 2.2, B.z, B.x, B.y, B.z, B.y + EYE); await cee.waitForTimeout(700);
let cw = await cee.evaluate(() => __infra.lab.pistol.current?.id); if (!cw || cw === 'c4' || /flash/.test(cw)) { await cee.keyboard.press('Digit2'); await cee.waitForTimeout(900); cw = await cee.evaluate(() => __infra.lab.pistol.current?.id); }
const ammo0 = await cee.evaluate(() => JSON.stringify(__infra.lab.world.operations.game.combat.ammo?.cee || {}));
await cee.keyboard.down('KeyE');
const dOn = await host.waitForFunction(() => __infra.lab.world.operations.game.combat.d.round.defuse?.by === 'cee', null, { timeout: 5000 }).then(() => true, () => false);
check('Cee holds E on the bomb: defusing (kit)', dOn, JSON.stringify((await R(host)).defuse));
await cee.waitForTimeout(500);
const shot0 = await cee.evaluate(() => __infra.lab.pistol.poseShot?.(0, 0)?.n ?? null);
await cee.mouse.move(480, 300); await cee.mouse.down(); await cee.waitForTimeout(250); await cee.mouse.up();
await cee.mouse.down({ button: 'right' }); await cee.waitForTimeout(150); await cee.mouse.up({ button: 'right' });
await cee.keyboard.press('KeyR'); await cee.waitForTimeout(150);
await cee.mouse.down(); await cee.waitForTimeout(120); await snap(cee, shots.defuseFP, "Cee's own view, clicking fire while defusing"); await cee.mouse.up();
for (const k of ['Digit4', 'Digit1', 'Digit3']) { await cee.keyboard.press(k); await cee.waitForTimeout(200); }
const forged = await act(cee, { type: 'throw', kind: 'flash', x: B.x - 2.2, y: B.y + EYE, z: B.z, dx: 1, dy: 0, dz: 0 });
for (let i = 0; i < 3; i++) { await snap(host, shots.defuse, `Host sees Cee defusing · ${(1.2 + i * .7).toFixed(1)} s`); await host.waitForTimeout(550); }
const clipsSeen = await host.evaluate(() => __clips.slice());
const st = await cee.evaluate(() => ({ w: __infra.lab.pistol.current?.id, scope: __infra.lab.pistol.scope, shotN: __infra.lab.pistol.poseShot?.(0, 0)?.n ?? null, reloading: !!__infra.lab.pistol.reloading, ammo: JSON.stringify(__infra.lab.world.operations.game.combat.ammo?.cee || {}), nades: __infra.lab.world.operations.game.arena.loadout?.cee?.nades || [], view: __infra.lab.pistol.viewShown }));
const hv = await seen(host, 'cee'); s = await R(host);
check('while defusing a click fires nothing (shot count and ammo unchanged)', st.shotN === shot0 && st.ammo === ammo0, JSON.stringify({ shot0, st: st.shotN, ammo0, ammo: st.ammo }));
check('no scope, no reload, no weapon switch (keys 4 / 1 / 3), weapon lowered out of view', st.scope === 0 && !st.reloading && st.w === cw && st.view === false, JSON.stringify({ ...st, cw }));
check('a forged throw is refused by the host; the flashbang stays in the pocket', /defusing/.test(forged?.error || '') && st.nades.includes('flash'), JSON.stringify({ forged, nades: st.nades }));
check('the defuse ran on through all that', s.defuse?.by === 'cee', JSON.stringify(s.defuse));
check('Host sees CS2\'s defuse clips on Cee\'s agent (enter, then the loop for as long as he defuses)', clipsSeen.some(c => /^defuse\/enter/.test(c || '')) && /^defuse\/loop/.test(hv?.clip || ''), JSON.stringify({ clipsSeen, now: hv }));
{ const hs = await host.evaluate(() => __head.slice()); const pick = []; let last = -1e9; for (const r of hs) if (r[0] - last >= 100) { pick.push(r); last = r[0]; } console.log('  (Cee\'s head height on the host page, every 100 ms: ' + pick.map(r => r[0] + ':' + (r[1] || '-').replace('defuse/', '') + ':' + r[2]).join(' ') + ')'); }
await cee.keyboard.up('KeyE');
const t150 = await cee.evaluate(async () => { const P = __infra.lab.pistol, t0 = performance.now(); while (__infra.lab.world.operations.game.combat.d.round.defuse?.by === 'cee' && performance.now() - t0 < 3000) await new Promise(r => requestAnimationFrame(r)); const t1 = performance.now(); let up = null; while (performance.now() - t1 < 2000) { if (!P.drawing && P.viewShown) { up = performance.now() - t1; break; } await new Promise(r => requestAnimationFrame(r)); } return { up, w: P.current?.id }; });
check('let go: the weapon is back up and ready about 150 ms later (CS2 1.41.1.3), not after a full deploy', t150.up !== null && t150.up < 450 && t150.w === cw, JSON.stringify(t150));
await cee.waitForTimeout(400); s = await R(host); check('let go: the defuse stopped (progress lost, as CS2)', !s.defuse && s.phase === 'planted', JSON.stringify(s.defuse));
await cee.keyboard.down('KeyE');
const done = await host.waitForFunction(() => __infra.lab.world.operations.game.combat.d.round.phase === 'over', null, { timeout: 9000 }).then(() => true, () => false); await cee.keyboard.up('KeyE');
const sh = await R(host), sc = await R(cee);
check('E held again: the defuse completes — both pages: CTs win by defuse', done && sh.winner === 'ct' && sh.reason === 'defuse' && sc.winner === 'ct' && sc.reason === 'defuse', JSON.stringify([sh.winner, sh.reason, sc.winner, sc.reason]));
check('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));

// The frame sheets: what each watched, in one picture.
{ const p = await (await browsers[0].newContext({ viewport: { width: 1440, height: 920 } })).newPage(); const html = `<body style="margin:0;background:#111;color:#eee;font:14px sans-serif">${[['Planting · seen by Cee (CT)', shots.plant], ['Defusing (Cee tries to shoot, scope, reload, switch, throw) · seen by Host (T)', shots.defuse], ['First person: the planter and the defuser', [...shots.plantFP, ...shots.defuseFP]]].map(([h, l]) => `<h3 style="margin:6px">${h}</h3><div style="display:flex;flex-wrap:wrap">${l.map(([t, b]) => `<figure style="margin:4px;width:350px"><img style="width:350px" src="data:image/jpeg;base64,${b}"><figcaption>${t}</figcaption></figure>`).join('')}</div>`).join('')}</body>`;
  await p.setContent(html); await p.waitForTimeout(500); await p.screenshot({ path: path.join(out, 'plant-defuse-sheet.jpg'), type: 'jpeg', quality: 80, fullPage: true }); }
writeFileSync(path.join(out, 'result.json'), JSON.stringify({ ok, n }, null, 1));
console.log((ok === n ? 'PASS' : 'FAIL') + `: gd-plant-defuse-lan-e2e · ${ok}/${n} · sheet ${path.join(out, 'plant-defuse-sheet.jpg')}`);
for (const b of browsers) await b.close().catch(() => {}); server.kill(); process.exit(ok === n ? 0 : 1);
