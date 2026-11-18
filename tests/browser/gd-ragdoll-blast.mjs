// Global Defensive · 1.9.2 ITEM 18: CS2's ragdoll numbers in the real game, muted, with the imported CS2 assets.
// The room runs in this process (lan/room.mjs startRoom, the owner's app-folder maps and assets), so the test reaches the
// host's own game state; one browser client joins it. Freeze time 0 (the bots play; you are kept alive by the test so the
// camera stays yours). Through the host's own rules (combat-logic.js hurt() + bleed(): the records a real shot leaves) it
//   · kills a bot with an AWP body shot: the client's body is a ragdoll pushed the way the bullet went (CS2's impulse,
//     2800 × phys_playerscale 10), it lies on the floor and sleeps;
//   · sets off an HE (a real grenade record, phase 'boom') 3 u beside that sleeping body: the client wakes it and throws it
//     away from the blast, and it sleeps again;
//   · kills a second bot, then sets off the C4 (the round's boom record) 1500 HU away: the body does not move before the
//     wave reaches it, then is pushed away from the bomb;
//   · pictures each moment (before / after) for the eye.
//   node tests/browser/gd-ragdoll-blast.mjs <repo-root> <out-dir> [map]
//   env: GD_ASSETS_DIR / GD_MAPS_DIR (default: the desktop app's folders); CHROME (default: Google Chrome)
// UNRUN AS A LAN E2E in 1.9.2 stage 4 (the owner runs every LAN e2e once after stage 5); single-client visual check only.
import { chromium } from 'playwright-core'; import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root = '.', out = path.join(os.tmpdir(), 'gd-ragdoll-blast'), MAP = 'dust2'] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const APP = path.join(os.homedir(), 'Library', 'Application Support', 'Global Defensive');
const assetsDir = process.env.GD_ASSETS_DIR || path.join(APP, 'assets'), mapsDir = process.env.GD_MAPS_DIR || path.join(APP, 'maps');
const { startRoom } = await import(path.resolve(root, 'lan/room.mjs'));
const CL = await import(path.resolve(root, 'dist/combat-logic.js')), { weaponById } = await import(path.resolve(root, 'dist/weapons-data.js'));
const LOG = []; const room = await startRoom({ port: 0, bind: '127.0.0.1', mapsDir, assetsDir, savePath: path.join(mkdtempSync(path.join(os.tmpdir(), 'gdrb-')), 's.json'), roomCode: 'GDRB01', hostKey: 'k', log: m => LOG.push(String(m)), error: m => LOG.push('ERR ' + m) });
const base = 'http://127.0.0.1:' + room.port, g = () => room.world.operations.game, key = n => String(n).trim().toLowerCase();
const b = await chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--use-angle=metal', '--mute-audio', '--autoplay-policy=no-user-gesture-required'] });
const errs = []; let failed = 0; const check = (name, c, d = '') => { if (!c) failed++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d === '' ? '' : ' · ' + String(d).slice(0, 400))); };
const report = { log: LOG }; let keepAlive = null;
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
  await p.addInitScript(() => { localStorage.setItem('infra-name', 'Tester'); localStorage.setItem('infra-face-name', 'Tester'); localStorage.setItem('infra-face', 'smile'); });
  await p.goto(base + '/', { waitUntil: 'domcontentloaded', timeout: 120000 }); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 120000 }); await p.waitForTimeout(1000);
  await p.evaluate(() => document.querySelector('[data-start=arena]').click()); await p.waitForTimeout(400);
  await p.selectOption('#ss-ar-kind', 'defuse'); await p.selectOption('#ss-ar-map', MAP); await p.selectOption('#ss-ar-bots', '3');
  await p.evaluate(() => { for (const [id, v] of [['ss-ar-warm', '0'], ['ss-ar-freeze', '0'], ['ss-ar-diff', 'easy']]) { const e = document.getElementById(id); if (e) { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); } } }); await p.evaluate(() => document.getElementById('ss-ar-solo').click());
  await p.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), null, { timeout: 300000 });
  await p.evaluate(() => { document.querySelector('#ar-buy [data-act="close"]')?.click(); __infra.lab.campaignUI?.close?.(); __infra.lab.arenaUI?.buy?.(false); __infra.lab.enter(); });
  const me = 'tester'; keepAlive = setInterval(() => { const C = g()?.combat; if (C?.hp) C.hp[me] = 1e6; }, 20);   // (you stay alive: the camera is yours, not a death cam's)
  // (1.9.2) a fresh player watches until it picks a side: auto-select, then the host restarts the round so you play it
  await p.waitForTimeout(800); await p.keyboard.press('5'); await p.waitForTimeout(600);
  { const r0 = g().combat?.d?.round?.id; await p.evaluate(() => __infra.lab.lan.act({ type: 'arena', action: { type: 'restart-round' } })); const t1 = Date.now(); while (Date.now() - t1 < 20000 && (g().combat.d.round.id === r0 || g().combat.d.round.phase !== 'live')) await p.waitForTimeout(200); }
  await p.keyboard.press('Escape'); await p.waitForTimeout(300); await p.evaluate(() => { for (const el of document.querySelectorAll('button')) if (/^close/i.test(el.textContent.trim()) && el.offsetParent) el.click(); });
  check('you play the round (a side picked, the round live)', !!g().combat.d.teams[me] && g().combat.d.round.phase === 'live', JSON.stringify([g().combat.d.teams[me], g().combat.d.round.phase]));
  await p.waitForTimeout(1500);
  report.cs2Map = LOG.filter(l => new RegExp('Map from file: ' + MAP + ' ').test(l)).slice(0, 3); check('the room serves the CS2 map file from the app folder (imported assets)', report.cs2Map.length > 0, LOG.slice(0, 8).join(' | '));
  const sides = await p.evaluate(async () => { const R = await import('/gd-ragdoll.js'); return R.cs2RagdollSides(); }); report.sides = sides;
  check('the client uses CS2\'s own ragdolls (the import: user-assets/ragdoll/cs2-ragdoll.json)', sides.length === 2, sides.join());
  const G = g(), C = G.combat, team = C.d.teams[me], bots = G.arena.bots;
  const shot = async tag => { const f = path.join(out, tag + '.jpg'); await p.screenshot({ path: f, type: 'jpeg', quality: 85 }); return f; };
  const body = name => p.evaluate(async name => { const m = [...__infra.lab.lan.models.values()].find(x => x.name === name); const r = m?.cs?.ragdoll; if (!r) return null; const s = r.sim, k = s.root * 3;
    let low = Infinity; m.g.updateMatrixWorld(true); m.g.traverse(o => { if (o.isBone && /^(pelvis|head_0|ankle_[lr]|hand_[lr])$/i.test(o.name)) { const v = o.getWorldPosition(new o.position.constructor()); low = Math.min(low, v.y); } });
    return { active: r.active, asleep: s.asleep, forced: s.forced, hidden: r.hidden, steps: s.steps, mass: s.mass, mu: s.mu, root: [s.X[k], s.X[k + 1], s.X[k + 2]], low }; }, name);
  const look = (x, y, z) => p.evaluate(([x, y, z]) => __infra.lab.look(x + 18, z + 18, x, y + 2, z, y + 12), [x, y, z]);
  const alive = x => !g().combat.down?.[key(x.name)], victims = bots.filter(x => C.d.teams[key(x.name)] !== team).concat(bots.filter(x => C.d.teams[key(x.name)] === team)).filter(alive);   // (freeze 0: the bots fight — only the living)
  // ── an AWP body kill: CS2's push; the body sleeps ──
  const v1 = victims[0]; const awp = weaponById('sniper'); let fy = Number.isFinite(v1.y) ? v1.y : 0; await look(v1.x, fy, v1.z); await p.waitForTimeout(600);
  { const now = Date.now(), r = CL.hurt(G, 'Tester', v1.name, awp, 400, 'chest', now); CL.bleed(G, v1.name, r, v1.x - 1.4, fy + 7.9, v1.z, 1, 0, 0, now); }
  await p.waitForFunction(n => [...__infra.lab.lan.models.values()].find(x => x.name === n)?.cs?.ragdoll?.active, v1.name, { timeout: 3000, polling: 'raf' }).catch(() => {}); const s0 = await body(v1.name); await p.waitForTimeout(120); await shot('awp-0.15s'); await p.waitForTimeout(5000); const s1 = await body(v1.name); report.awp = { s0, s1 }; await shot('awp-asleep');   // (s0: the first frame it is a ragdoll — where the push starts)
  check('an AWP body kill: the client\'s body is CS2\'s ragdoll (272 kg, friction 0.48), thrown along the bullet (+x), lying on its floor (pelvis ≤ 2.5 u over its lowest part) and asleep', !!s0 && !!s1 && s1.mass === 272 && Math.abs(s1.mu - .48) < 1e-9 && s1.root[0] - s0.root[0] > .5 && s1.asleep && !s1.forced && s1.root[1] - s1.low < 2.5 && s1.root[1] < s0.root[1], JSON.stringify({ s0: s0?.root, s1 }));
  // ── an HE beside the sleeping body ──
  if (s1) { const [x, y, z] = s1.root, now = Date.now(); C.nades ??= []; C.nades.push({ id: 'rbhe' + now, kind: 'he', by: 'Tester', phase: 'boom', x: x - 3, y, z, at: now, firedAt: now });   // (beside it at its pelvis' height — in the air, clear of any kerb or slope between)
    // (woken as the record reaches this computer: its next snapshot)
    await p.waitForFunction(n => { const r = [...__infra.lab.lan.models.values()].find(x => x.name === n)?.cs?.ragdoll; return r && !r.sim.asleep; }, v1.name, { timeout: 2000, polling: 'raf' }).catch(() => {}); const w = await body(v1.name); await shot('he-woken'); await p.waitForTimeout(5500); const s2 = await body(v1.name); report.he = { woke: w, after: s2 }; await shot('he-asleep');
    check('an HE going off 3 u beside the sleeping body: the client wakes it, throws it away from the blast (+x), and it sleeps again on the floor', !!w && !w.asleep && !!s2 && s2.root[0] - x > .3 && s2.asleep && s2.root[1] - s2.low < 2.5, JSON.stringify({ x, w: w?.asleep, after: s2?.root })); }
  // ── the C4's wave on a second body ──
  const v2 = victims.slice(1).find(alive); if (v2) { const fy2 = Number.isFinite(v2.y) ? v2.y : 0; await look(v2.x, fy2, v2.z); await p.waitForTimeout(600);
    { const now = Date.now(), r = CL.hurt(G, 'Tester', v2.name, weaponById('ak'), 400, 'chest', now); CL.bleed(G, v2.name, r, v2.x, fy2 + 7.9, v2.z - 1.4, 0, 0, 1, now); }
    await p.waitForTimeout(5000); const a = await body(v2.name); const HU = 2.54 / 16.5, d = 1500 * HU, at = Date.now() + 200;
    C.d.round.boom = { x: a.root[0] - d, y: fy2, z: a.root[2], at, D: 700, done: [] }; const arrive = at + (1500 - 225) / 2100 * 1000;
    await p.waitForTimeout(Math.max(0, arrive - Date.now() - 250)); const early = await body(v2.name); await p.waitForTimeout(400); await shot('c4-wave'); await p.waitForTimeout(5000); const after = await body(v2.name); report.c4 = { before: a, early, after };
    check('the C4 1500 HU from a lying body (dust2\'s D 700: 129 damage there): not moved before its wave arrives, then thrown away from the bomb (+x)', !!early && Math.abs(early.root[0] - a.root[0]) < 1e-6 && after.root[0] - a.root[0] > .2, JSON.stringify({ before: a.root, early: early?.root, after: after?.root })); }
  check('no page errors', !errs.length, errs.join(' | '));
} catch (e) { failed++; console.log('FAIL ' + (e?.stack || e)); }
finally { if (keepAlive) clearInterval(keepAlive); writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 1)); await b.close().catch(() => {}); await room.close?.().catch?.(() => {}); }
console.log(failed ? `FAIL: gd-ragdoll-blast · ${failed} failed` : 'PASS: gd-ragdoll-blast'); process.exit(failed ? 1 : 0);
