// Global Defensive · CS2's planted-bomb damage preview on the health bar (b11 c4hud: gd-c4-preview.js, CS2's
// ExpectedBombHealthBar), end to end over LAN in two MUTED browsers with the user's imported CS2 assets and maps: the host
// (T) plants on site B and stays on it; the guest (CT) is moved to several distances from the bomb. On the guest's screen:
//   · no bar before the plant; at the plant it fades in over the health bar;
//   · at each spot the red part = what the host's numbers would take there (gd-c4-blast.js c4Damage + hitDamage, from the
//     guest's own position), the rest green; on the bomb all of it pulses (lethal); out of range all green (safe);
//   · it follows him as he moves (spot to spot, without anything else changing);
//   · at the blast the real damage arrives on the HP number (b9 gd-c4-blast-host.js) — the amount the bar showed — and the
//     bar goes (the round is over);
//   · no page errors. Screenshots: hp-<spot>.png (the health bar's corner) and full-<spot>.png for each spot.
//   node tests/browser/gd-c4-preview-e2e.mjs <repo-root> <out-dir> [map=dust2] [assets dir | -]
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root = '.', out = path.join(os.tmpdir(), 'gd-c4-preview'), MAP = 'dust2', ASSETS = path.join(os.homedir(), 'Library/Application Support/Global Defensive/assets')] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const server = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'C4PRV1', HOST_KEY: 'k', ...(ASSETS !== '-' ? { GD_ASSETS_DIR: ASSETS, GD_MAPS_DIR: path.join(ASSETS, '..', 'maps') } : {}), CAMPAIGN_SAVE: path.join(mkdtempSync(path.join(os.tmpdir(), 'c4p-')), 's.json') }, stdio: ['ignore', 'pipe', 'pipe'] });
process.on('exit', () => { try { server.kill(); } catch {} });
let serr = ''; server.stderr.on('data', d => { serr += d; });
const base = await new Promise((r, j) => { const t = setTimeout(() => j(Error('no server: ' + serr.slice(-300))), 120000); server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) { clearTimeout(t); r('http://127.0.0.1:' + m[1]); } }); });
const browsers = [], launch = () => chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--mute-audio', '--use-angle=metal'] });
let ok = 0, n = 0; const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 500) : '')); }; const errs = [], report = { spots: [] };
async function open(who) { const bw = await launch(); browsers.push(bw); const p = await (await bw.newContext({ viewport: { width: 1340, height: 754 } })).newPage(); p.on('pageerror', e => errs.push(who + ': ' + e.message)); p.on('dialog', d => d.accept());
  await p.addInitScript(n => { localStorage.setItem('infra-face', 'smile'); localStorage.setItem('infra-name', n); localStorage.setItem('infra-face-name', n); }, who);
  await p.goto(base + '/', { timeout: 180000, waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 180000 }); await p.waitForTimeout(1200); return p; }
const state = p => p.evaluate(() => { const C = __infra.lab.world.operations.game.combat, r = C?.d?.round; return { hp: C?.hp || {}, down: C?.down || {}, phase: r?.phase, reason: r?.reason, planted: r?.planted || null, boom: r?.boom ? { x: r.boom.x, y: r.boom.y, z: r.boom.z, at: r.boom.at, D: r.boom.D } : null, armor: C?.armor || {} }; });
// The bar as the guest's page shows it: its class, the values it was given and the drawn widths (CSS px) of each part.
const bar = p => p.evaluate(() => { const el = document.querySelector('#gd-hpbar .gd-bb'), hb = document.getElementById('gd-hpbar'); if (!el) return null; const cs = getComputedStyle(el), r = hb.getBoundingClientRect(), L = el.querySelector('.l').getBoundingClientRect(), M = el.querySelector('.m').getBoundingClientRect();
  return { cls: el.className, lower: +el.dataset.lower, upper: +el.dataset.upper, opacity: +cs.opacity, w: r.width, lw: L.width, mx: M.left - r.left, mw: M.width, lcol: getComputedStyle(el.querySelector('.l')).backgroundColor, mcol: getComputedStyle(el.querySelector('.m')).backgroundColor, hud: document.querySelector('#gd-hp .hp .num')?.textContent, rect: { x: r.left, y: r.top, w: r.width, h: r.height } }; });
const where = p => p.evaluate(() => { const c = __infra.camera.position; return { x: c.x, y: c.y, z: c.z }; });
const shoot = async (p, tag) => { const b = await bar(p); await p.screenshot({ path: path.join(out, 'full-' + tag + '.png') }); if (b?.rect) { const x = Math.max(0, b.rect.x - 50), y = Math.max(0, b.rect.y - 50); await p.screenshot({ path: path.join(out, 'hp-' + tag + '.png'), clip: { x, y, width: Math.min(1340 - x, b.rect.w + 100), height: Math.min(754 - y, b.rect.h + 60) } }); } return b; };
try {
  const host = await open('Host'), guest = await open('Guest');
  await host.evaluate(() => document.querySelector('[data-start=arena]').click()); await host.waitForTimeout(400); await host.selectOption('#ss-ar-kind', 'defuse'); await host.selectOption('#ss-ar-map', MAP); await host.selectOption('#ss-ar-bots', '0');
  await host.evaluate(() => document.getElementById('ss-ar-host').click());
  await host.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.world.operations.game.combat?.d?.teams?.host, null, { timeout: 240000 });
  const code = await host.evaluate(() => __infra.lab.lan.roomCode);
  await guest.waitForSelector('[data-start=join]', { timeout: 120000 }); await guest.evaluate(() => document.querySelector('[data-start=join]').click()); await guest.waitForSelector('#ss-code', { timeout: 120000 }); await guest.fill('#ss-jname', 'Guest'); await guest.fill('#ss-code', code); await guest.evaluate(() => document.getElementById('ss-join').click());
  await guest.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.world.operations.game.combat?.d?.teams?.guest && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), null, { timeout: 300000 });
  for (const [pg, side, nm] of [[host, 't', 'host'], [guest, 'ct', 'guest']]) { for (let k = 0; k < 5; k++) { await pg.evaluate(s => __infra.lab.lan.act({ type: 'arena', action: { type: 'team', team: s } }), side).catch(() => {}); await pg.waitForTimeout(800); if (await pg.evaluate(k => __infra.lab.world.operations.game.combat.d.teams[k], nm) === side) break; } await pg.evaluate(() => __infra.lab.arenaUI?.teamMenu?.(false)).catch(() => {}); }
  for (let k = 0; k < 20; k++) { await host.evaluate(async () => { try { return String(await __infra.lab.lan.act({ type: 'arena', action: { type: 'start-match' } })); } catch (e) { return 'ERR ' + e.message; } }); if (await host.evaluate(() => !!__infra.lab.world.operations.game.arena.lobby?.started)) break; await host.waitForTimeout(3000); }
  await host.waitForFunction(() => __infra.lab.world.operations.game.arena.lobby?.started, null, { timeout: 30000 });
  await host.waitForFunction(() => __infra.lab.world.operations.game.combat.d.round.phase === 'live', null, { timeout: 120000 });
  // The CS2 map really loaded (imported assets): triangles in the millions on the guest's screen.
  await guest.waitForTimeout(1500); const tris = await guest.evaluate(() => __infra.renderer?.info?.render?.triangles || 0); report.tris = tris;
  check(`the imported CS2 map is drawn (${(tris / 1e6).toFixed(2)} M triangles)`, ASSETS === '-' || tris > 500000, tris);
  const pre = await bar(guest); check('before the plant: no bomb bar (hidden)', !!pre && !/\bon\b/.test(pre.cls) && pre.opacity < .05, JSON.stringify(pre));
  // Spots: on the bomb, near, mid, the CT spawn ~1850 HU, and the T spawn farthest from B (past the range).
  const P = await host.evaluate(async MAP => { const { ARENA } = await import('./facility-layout.js'), { ARENA_MAPS } = await import('./arena-maps.js'), M = ARENA_MAPS[MAP], [bx, bz] = M.sites.B, { HU } = await import('./gd-c4-blast.js');
    const site = { x: ARENA.cx + bx, z: ARENA.cz + bz }; let ct = null, far = null;
    for (const sp of M.ct) { const d = Math.hypot(sp[0] - bx, sp[1] - bz) / HU; if (d > 1500 && d < 2200 && (!ct || Math.abs(d - 1850) < Math.abs(ct.d - 1850))) ct = { x: ARENA.cx + sp[0], z: ARENA.cz + sp[1], d }; }
    for (const sp of [...M.t, ...M.ct]) { const d = Math.hypot(sp[0] - bx, sp[1] - bz) / HU; if (!far || d > far.d) far = { x: ARENA.cx + sp[0], z: ARENA.cz + sp[1], d }; }
    return { site, ct, far, HU }; }, MAP);
  for (let k = 0; k < 4; k++) { if ((await state(host)).phase === 'planted') break;
    await host.evaluate(s => { __infra.lab.enter(); __infra.camera.position.x = s.x; __infra.camera.position.z = s.z; }, P.site); await host.waitForTimeout(700);
    await host.keyboard.press('Digit5'); await host.waitForTimeout(800); await host.mouse.move(670, 377); await host.mouse.down(); await host.waitForTimeout(3800); await host.mouse.up(); await host.waitForTimeout(700); }
  let H = await state(host); check('the host planted the bomb on B', H.phase === 'planted' && !!H.planted, JSON.stringify({ phase: H.phase }));
  const bomb = H.planted, { c4Damage, c4Blast, bodyDistHU } = await import(path.resolve(root, 'dist/gd-c4-blast.js')), { hitDamage } = await import(path.resolve(root, 'dist/weapons-data.js')), { EYE } = await import(path.resolve(root, 'dist/weapons-data.js'));
  const D = c4Blast(MAP).D, R = 3.5 * D; report.D = D;
  const lerp = (a, t) => ({ x: bomb.x + (a.x - bomb.x) * t, z: bomb.z + (a.z - bomb.z) * t });
  const spots = [['bomb', { x: bomb.x + .6, z: bomb.z }], ['near', lerp(P.ct, .88)], ['mid', lerp(P.ct, .95)], ['ct-spawn', P.ct], ['out-of-range', P.far]];
  let prevLower = -1, moved = 0, mid = null;
  for (const [tag, s] of spots) { await guest.evaluate(([s, b]) => { __infra.lab.look(s.x, s.z, b.x, (b.y || 0) + 9.7, b.z); }, [s, bomb]); await guest.waitForTimeout(1600);   /* (CS2's 1 s slide of the parts, then read) */
    const e = await where(guest), G = await state(guest), hp = G.hp.guest ?? 100, d = bodyDistHU(bomb, e.x, e.y - EYE, e.z), want = Math.min(hp, c4Damage(d, G.armor?.guest || null, D, hitDamage).hp), b = await shoot(guest, tag);
    report.spots.push({ tag, d: +d.toFixed(0), hp, want, bar: b }); if (tag === 'mid') mid = { d, want };
    const exp = { lower: hp - want, upper: hp }, drawnL = b.lw / (b.w - 2) * 100, drawnM = b.mw / (b.w - 2) * 100;   /* (inside the 1 px black border) */
    check(`${tag} (${d.toFixed(0)} HU): bar on, red part = the host's damage there (${want} of ${hp}), the rest green`, /\bon\b/.test(b.cls) && b.opacity > .95 && b.lower === exp.lower && b.upper === exp.upper && Math.abs(drawnL - exp.lower) < 2.5 && Math.abs(drawnM - want) < 2.5, JSON.stringify({ exp, b: { cls: b.cls, lower: b.lower, upper: b.upper, drawnL: +drawnL.toFixed(1), drawnM: +drawnM.toFixed(1), lcol: b.lcol, mcol: b.mcol } }));
    if (tag === 'bomb') check('on the bomb: lethal — no green, all of the HP pulses red', b.lower === 0 && want >= hp && b.lw < 1.5, JSON.stringify(b));
    if (tag === 'out-of-range') check(`past the range (${R} HU): safe — all green, no red`, d > R && want === 0 && b.lower === hp && b.mw < 1.5 && /0, 255, 0/.test(b.lcol), JSON.stringify({ d, b }));
    if (prevLower >= 0 && b.lower !== prevLower) moved++; prevLower = b.lower; }
  check('the bar followed the guest from spot to spot (it changed as he moved)', moved >= 3, moved);
  // Live while walking: a few steps away from the bomb from the mid spot, read every frame.
  { const sm = spots[2][1]; await guest.evaluate(([s, b]) => { __infra.lab.look(s.x, s.z, b.x, (b.y || 0) + 9.7, b.z); }, [sm, bomb]); await guest.waitForTimeout(600);
    const seen = await guest.evaluate(async b => { const vals = new Set(), c = __infra.camera, dx = c.position.x - b.x, dz = c.position.z - b.z, L = Math.hypot(dx, dz) || 1; for (let i = 0; i < 30; i++) { c.position.x += dx / L * .25; c.position.z += dz / L * .25; await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); vals.add(document.querySelector('#gd-hpbar .gd-bb')?.dataset.lower); } return [...vals]; }, bomb);
    check('moving: the green part grows step by step (live, every frame)', seen.length >= 3, JSON.stringify(seen)); }
  // Frame time with the bar on (guest, both browsers on this machine).
  { const ft = await guest.evaluate(() => new Promise(r => { const t = []; let l = performance.now(); const f = n => { const now = performance.now(); t.push(now - l); l = now; if (t.length < 180) requestAnimationFrame(f); else r(t.sort((a, b) => a - b)[90]); }; requestAnimationFrame(f); })); report.frameMs = ft; console.log('guest median frame ms with the bar on:', ft.toFixed(2)); }
  // Back to the CT spawn for the blast (hurt, not killed): the real damage must be what the bar showed.
  await guest.evaluate(([s, b]) => { __infra.lab.look(s.x, s.z, b.x, (b.y || 0) + 9.7, b.z); }, [spots[3][1], bomb]); await guest.waitForTimeout(1500);
  const bm = await bar(guest); const showed = bm.upper - bm.lower; report.showed = showed; await shoot(guest, 'before-blast');
  const left = await host.evaluate(async at => { const { hostNow } = await import('/host-clock.js'); return at - hostNow(); }, bomb.explodeAt);
  check('the pulse is Fast in the last 10 s', left > 10000 ? true : /\bFast\b/.test(bm.cls), JSON.stringify({ left, cls: bm.cls }));
  if (left > 11000) { await guest.waitForTimeout(left - 8000); const b2 = await bar(guest); check('…and Fast with under 10 s left', /\bFast\b/.test(b2.cls), b2.cls); await shoot(guest, 'last-10s'); }
  await guest.waitForFunction(() => __infra.lab.world.operations.game.combat.d.round.phase === 'over', null, { timeout: 30000, polling: 50 });
  await guest.waitForTimeout(1800); await shoot(guest, 'after-blast');
  const G = await state(guest); H = await state(host); report.after = { hp: G.hp.guest, boom: H.boom };
  check('the bomb went off (Terrorists win, reason bomb)', H.reason === 'bomb' && !!H.boom, JSON.stringify({ reason: H.reason }));
  check(`the blast took what the bar showed (${showed}) from the guest's HP (b9 damage still works; ±2: his body as the host saw it)`, G.hp.guest != null && Math.abs((100 - G.hp.guest) - showed) <= 2 && !G.down?.guest, JSON.stringify({ hp: G.hp.guest, showed }));
  const ba = await bar(guest); check('the round is over: the bar is gone', !/\bon\b/.test(ba.cls) && ba.opacity < .05, JSON.stringify(ba));
  check('…and the HUD number shows the new HP', +ba.hud === G.hp.guest, ba.hud);
  check('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
} catch (e) { check('ran', false, e.stack || e.message); }
writeFileSync(path.join(out, 'c4-preview-report.json'), JSON.stringify({ ...report, errs }, null, 1));
console.log(`${ok === n ? 'PASS' : 'FAIL'}: gd-c4-preview-e2e · ${ok}/${n} → ${out}`);
for (const bw of browsers) await bw.close(); server.kill(); process.exit(ok === n ? 0 : 1);
