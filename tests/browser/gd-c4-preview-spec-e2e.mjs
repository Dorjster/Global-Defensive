// Global Defensive · the planted-bomb damage preview for a SPECTATOR (b11 c4hud review: gd-c4-preview.js, CS2's
// ExpectedBombHealthBar — the in-eye spectator sees the watched player's). Over LAN in two MUTED browsers with the user's
// imported CS2 assets and maps (the room's logic runs in lan/room.mjs, so everything is done by playing): the host is the
// only Terrorist, a CT bot is the guest's team mate. At the round's start the host shoots the guest at the T spawn, then
// plants on SITE (A by default; on dust2 the bot holds B and rotates to the bomb). The dead guest watches the bot in-eye:
//   · the guest's own bomb bar is off (dead), the spectator bar #gd-sp-bb is on;
//   · every sample while the bot walks to the bomb and defuses, its red part = the host's numbers (gd-c4-blast.js c4Damage
//     + hitDamage) at the watched body with the bot's HP / armour as replicated, the rest green — it changes as he walks;
//   · the bar goes when the round ends (defuse or blast); no page errors.
// Screenshots: spec-s<i>.png (the spectator bar's corner) and spec-full-s<i>.png, spec-*-round-over.png.
//   node tests/browser/gd-c4-preview-spec-e2e.mjs <repo-root> <out-dir> [map=dust2] [assets dir | -]     (SITE=A|B)
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root = '.', out = path.join(os.tmpdir(), 'gd-c4-preview-spec'), MAP = 'dust2', ASSETS = path.join(os.homedir(), 'Library/Application Support/Global Defensive/assets')] = process.argv.slice(2); mkdirSync(out, { recursive: true }); const SITE = process.env.SITE || 'A';
const server = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'C4SPC1', HOST_KEY: 'k', ...(ASSETS !== '-' ? { GD_ASSETS_DIR: ASSETS, GD_MAPS_DIR: path.join(ASSETS, '..', 'maps') } : {}), CAMPAIGN_SAVE: path.join(mkdtempSync(path.join(os.tmpdir(), 'c4s-')), 's.json') }, stdio: ['ignore', 'pipe', 'pipe'] });
process.on('exit', () => { try { server.kill(); } catch {} });
let serr = ''; server.stderr.on('data', d => { serr += d; });
const base = await new Promise((r, j) => { const t = setTimeout(() => j(Error('no server: ' + serr.slice(-300))), 120000); server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) { clearTimeout(t); r('http://127.0.0.1:' + m[1]); } }); });
const browsers = [], launch = () => chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--mute-audio', '--use-angle=metal'] });
let ok = 0, n = 0; const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 500) : '')); }; const errs = [], report = { spots: [] };
async function open(who) { const bw = await launch(); browsers.push(bw); const p = await (await bw.newContext({ viewport: { width: 1340, height: 754 } })).newPage(); p.on('pageerror', e => errs.push(who + ': ' + e.message)); p.on('dialog', d => d.accept());
  await p.addInitScript(n => { localStorage.setItem('infra-face', 'smile'); localStorage.setItem('infra-name', n); localStorage.setItem('infra-face-name', n); }, who);
  await p.goto(base + '/', { timeout: 180000, waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 180000 }); await p.waitForTimeout(1200); return p; }
const act = (p, a) => p.evaluate(a => __infra.lab.lan.act({ type: 'arena', action: a }).then(String).catch(e => 'ERR ' + e.message), a);
const state = p => p.evaluate(() => { const C = __infra.lab.world.operations.game.combat, r = C?.d?.round; return { hp: C?.hp || {}, armor: C?.armor || {}, teams: C?.d?.teams || {}, phase: r?.phase, reason: r?.reason, planted: r?.planted || null }; });
// The spectator bar as the guest's page shows it, the guest's own bar, and who / where the guest watches.
const spec = p => p.evaluate(() => { const box = document.getElementById('gd-sp-bb'), el = box?.querySelector('.gd-bb'), own = document.querySelector('#gd-hpbar .gd-bb'), S = __infra.lab.spectator, w = S?.watched;
  const r = box?.getBoundingClientRect(), L = el?.querySelector('.l')?.getBoundingClientRect(), M = el?.querySelector('.m')?.getBoundingClientRect();
  return { box: box ? { cls: box.className, opacity: +getComputedStyle(box).opacity, rect: { x: r.left, y: r.top, w: r.width, h: r.height } } : null, cls: el?.className || null, lower: el ? +el.dataset.lower : null, upper: el ? +el.dataset.upper : null, lw: L?.width, mw: M?.width,
    own: own ? { cls: own.className, visible: !!own.offsetParent && +getComputedStyle(own).opacity > .05 } : null, on: !!S?.on, key: S?.watchedKey || null, w: w ? { name: w.name, x: w.x, fy: w.fy, z: w.z } : null }; });
const shoot = async (p, tag) => { const s = await spec(p); await p.screenshot({ path: path.join(out, 'spec-full-' + tag + '.png') }); if (s.box?.rect?.w) { const x = Math.max(0, s.box.rect.x - 20), y = Math.max(0, s.box.rect.y - 80); await p.screenshot({ path: path.join(out, 'spec-' + tag + '.png'), clip: { x, y, width: Math.min(1340 - x, s.box.rect.w + 200), height: Math.min(754 - y, 110) } }); } return s; };
try {
  const host = await open('Host'), guest = await open('Guest');
  await host.evaluate(() => document.querySelector('[data-start=arena]').click()); await host.waitForTimeout(400); await host.selectOption('#ss-ar-kind', 'defuse'); await host.selectOption('#ss-ar-map', MAP); await host.selectOption('#ss-ar-bots', '0');
  await host.evaluate(() => document.getElementById('ss-ar-host').click());
  await host.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.world.operations.game.combat?.d?.teams?.host, null, { timeout: 240000 });
  const code = await host.evaluate(() => __infra.lab.lan.roomCode);
  await guest.waitForSelector('[data-start=join]', { timeout: 120000 }); await guest.evaluate(() => document.querySelector('[data-start=join]').click()); await guest.waitForSelector('#ss-code', { timeout: 120000 });
  await guest.fill('#ss-jname', 'Guest'); await guest.fill('#ss-code', code); await guest.evaluate(() => document.getElementById('ss-join').click());
  await guest.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.world.operations.game.combat?.d?.teams?.guest && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), null, { timeout: 300000 });
  const setTeam = async (pg, side, nm) => { for (let k = 0; k < 5; k++) { await act(pg, { type: 'team', team: side }); await pg.waitForTimeout(800); if (await pg.evaluate(k => __infra.lab.world.operations.game.combat.d.teams[k], nm) === side) break; } await pg.evaluate(() => __infra.lab.arenaUI?.teamMenu?.(false)).catch(() => {}); };
  // Both humans on T first, so the bot joins CT (arena-defuse.js assignTeam: the smaller side); then the guest back to CT. The host is the only T: he carries the bomb.
  await setTeam(host, 't', 'host'); await setTeam(guest, 't', 'guest'); await act(host, { type: 'add-bot', count: 1 }); await host.waitForTimeout(800); await setTeam(guest, 'ct', 'guest');
  const teams0 = (await state(host)).teams, botName = await host.evaluate(() => (__infra.lab.world.operations.game.arena.bots || [])[0]?.name || null); report.teams = teams0;
  check('a CT bot is the guest\'s team mate; the host the only Terrorist', !!botName && teams0[botName.toLowerCase()] === 'ct' && teams0.guest === 'ct' && teams0.host === 't', JSON.stringify({ botName, teams0 }));
  for (let k = 0; k < 20; k++) { await act(host, { type: 'start-match' }); if (await host.evaluate(() => !!__infra.lab.world.operations.game.arena.lobby?.started)) break; await host.waitForTimeout(3000); }
  await host.waitForFunction(() => __infra.lab.world.operations.game.combat.d.round.phase === 'live', null, { timeout: 120000 });
  await guest.waitForTimeout(1500); const tris = await guest.evaluate(() => __infra.renderer?.info?.render?.triangles || 0); report.tris = tris;
  check(`the imported CS2 map is drawn (${(tris / 1e6).toFixed(2)} M triangles)`, ASSETS === '-' || tris > 500000, tris);
  const P = await host.evaluate(async MS => { const [MAP, SITE] = MS.split('|'), { ARENA } = await import('./facility-layout.js'), { ARENA_MAPS } = await import('./arena-maps.js'), M = ARENA_MAPS[MAP], [bx, bz] = M.sites[SITE] || M.sites.B, { HU } = await import('./gd-c4-blast.js');
    let far = null; for (const sp of [...M.t, ...M.ct]) { const d = Math.hypot(sp[0] - bx, sp[1] - bz) / HU; if (!far || d > far.d) far = { x: ARENA.cx + sp[0], z: ARENA.cz + sp[1], d }; }
    return { site: { x: ARENA.cx + bx, z: ARENA.cz + bz }, t: { x: ARENA.cx + M.t[0][0], z: ARENA.cz + M.t[0][1] }, far }; }, [MAP, SITE].join('|'));
  // First (the round just started) the guest goes to the T spawn, where the host is, and the host shoots him there (as tests/browser/gd-spectate-fp-e2e.mjs).
  await guest.evaluate(s => { __infra.lab.enter(); __infra.lab.look(s.x, s.z, s.x, 0, s.z - 10); }, P.t); await guest.waitForTimeout(1200);
  const gs = await guest.evaluate(() => { const c = __infra.camera.position; return { x: c.x, y: c.y, z: c.z }; });
  const gDown = () => guest.evaluate(async () => { const { hostNow } = await import('./host-clock.js'); const d = __infra.lab.world.operations.game.combat?.down?.guest; return !!d && d.until > hostNow(); });
  await host.evaluate(() => __infra.lab.enter()); await host.keyboard.press('Digit2'); await host.waitForTimeout(900);
  for (let tries = 0; tries < 30 && !(await gDown()); tries++) { await guest.evaluate(s => __infra.lab.look(s.x, s.z, s.x, s.y, s.z - 10, s.y), gs);
    await host.evaluate(s => __infra.lab.look(s.x, s.z + 6, s.x, s.y - 2, s.z, s.y), gs); await host.waitForTimeout(250);
    await host.evaluate(() => { const L = __infra.lab, m = [...L.lan.models.values()].find(m => /Guest/.test(m.name)); if (!m) return; const t = m.g.position, c = __infra.camera; L.look(c.position.x, c.position.z, t.x, t.y + 6.5, t.z, c.position.y); });
    await host.mouse.move(670, 377); await host.mouse.down(); await host.waitForTimeout(600); await host.mouse.up(); await host.waitForTimeout(350);
    if (tries % 4 === 3) { await host.keyboard.press('KeyR'); await host.waitForTimeout(2400); } }
  check('the guest is down (shot by the host)', await gDown()); await host.waitForTimeout(1500); console.log('after the kill:', JSON.stringify(await state(host)).slice(0, 600));

  // Then the plant on SITE (A by default: the CT bot holds B on dust2 and rotates over — the watched player walks toward the bomb).
  for (let k = 0; k < 4; k++) { if ((await state(host)).phase === 'planted') break;
    await host.evaluate(s => { __infra.lab.look(s.x, s.z, s.x + 5, 0, s.z); }, P.site); await host.waitForTimeout(700);
    await host.keyboard.press('Digit5'); await host.waitForTimeout(800); await host.mouse.move(670, 377); await host.mouse.down(); await host.waitForTimeout(1500); console.log('planting:', JSON.stringify(await host.evaluate(() => { const G = __infra.lab.world.operations.game, r = G.combat.d.round; return { n: G.combat.d.n, phase: r.phase, plant: r.plant, hp: G.combat.hp, lock: !!document.pointerLockElement, cur: __infra.lab.pistol?.current?.id }; }))); await host.waitForTimeout(2300); await host.mouse.up(); await host.waitForTimeout(700); }
  let H = await state(host); check('the host planted the bomb on ' + SITE, H.phase === 'planted' && !!H.planted, JSON.stringify({ phase: H.phase, dbg: await host.evaluate(() => { const G = __infra.lab.world.operations.game, d = G.combat.d; return { hp: G.combat.hp.host, down: G.combat.down?.host, bomb: d.bomb, cur: __infra.lab.pistol?.current?.id ?? null, cam: [__infra.camera.position.x, __infra.camera.position.y, __infra.camera.position.z] }; }) }));
  const bomb = H.planted;
  await guest.waitForFunction(() => __infra.lab.spectator?.on && __infra.lab.spectator?.watchedKey, null, { timeout: 15000 }).catch(() => {}); await guest.waitForTimeout(800);
  const s0 = await spec(guest); report.s0 = s0;
  check('the guest is dead and watches the CT bot in-eye', s0.on && s0.w && s0.w.name === botName, JSON.stringify({ on: s0.on, key: s0.key, w: s0.w?.name, botName, dbg: await guest.evaluate(async () => { const D = await import('/gd-deathcam.js'), G = __infra.lab.world.operations.game; return { dc: D.DEATHCAM?.phase, down: G.combat.down, hp: G.combat.hp }; }) }));
  check('dead: the guest\'s own bomb bar is off', !s0.own || !/\bon\b/.test(s0.own.cls), JSON.stringify(s0.own));
  // While the bot moves: every sample, the spectator bar = the preview at the watched body (host numbers: c4Damage + hitDamage, the bot's HP / armour as replicated).
  const { c4Damage, c4Blast, bodyDistHU } = await import(path.resolve(root, 'dist/gd-c4-blast.js')), { hitDamage } = await import(path.resolve(root, 'dist/weapons-data.js')); const D = c4Blast(MAP).D, k = botName.toLowerCase();
  let samples = 0, match = 0, seen = new Set(), dists = [], shots = 0, lastBad = null;
  for (let i = 0; i < 40; i++) { const G = await state(guest); if (G.phase !== 'planted') break; const sv = await spec(guest); if (!sv.w || sv.w.name !== botName) { await guest.waitForTimeout(500); continue; }
    const hp = G.hp[k] ?? 100, d = bodyDistHU(bomb, sv.w.x, sv.w.fy, sv.w.z), want = Math.min(hp, c4Damage(d, G.armor?.[k] || null, D, hitDamage).hp); samples++;
    const good = /\bon\b/.test(sv.box?.cls || '') && /\bon\b/.test(sv.cls || '') && sv.upper === hp && Math.abs((sv.upper - sv.lower) - want) <= 2; if (good) match++; else lastBad = { d, hp, want, sv: { cls: sv.cls, box: sv.box?.cls, lower: sv.lower, upper: sv.upper } };
    seen.add(sv.lower); dists.push(Math.round(d)); report.spots.push({ i, d: Math.round(d), hp, want, lower: sv.lower, upper: sv.upper, armor: G.armor?.[k] || null });
    if (i % 6 === 0 && shots < 5) { await shoot(guest, 's' + i); shots++; } await guest.waitForTimeout(600); }
  check(`spectating: the bar matched the watched bot's preview in ${match}/${samples} samples (its distance ${Math.min(...dists)}–${Math.max(...dists)} HU)`, samples >= 5 && match >= samples - 1, JSON.stringify(lastBad));
  check('the spectator bar changed as the watched bot moved', seen.size >= 3, JSON.stringify([...seen]));
  await guest.waitForFunction(() => __infra.lab.world.operations.game.combat.d.round.phase === 'over', null, { timeout: 60000, polling: 50 }).catch(() => {});
  await guest.waitForTimeout(1500); await shoot(guest, 'round-over');
  H = await state(host); report.reason = H.reason; console.log('round ended by:', H.reason);
  const sa = await spec(guest); check(`the round is over (${H.reason}): the spectator bar is gone`, H.phase === 'over' && !/\bon\b/.test(sa.box?.cls || '') && !/\bon\b/.test(sa.cls || ''), JSON.stringify({ phase: H.phase, box: sa.box }));
  check('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
} catch (e) { check('ran', false, e.stack || e.message); }
writeFileSync(path.join(out, 'c4-preview-spec-report.json'), JSON.stringify({ ...report, errs }, null, 1));
console.log(`${ok === n ? 'PASS' : 'FAIL'}: gd-c4-preview-spec-e2e · ${ok}/${n} → ${out}`);
for (const bw of browsers) await bw.close(); server.kill(); process.exit(ok === n ? 0 : 1);
