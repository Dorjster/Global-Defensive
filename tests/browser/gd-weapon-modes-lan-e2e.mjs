// 1.9.2 ITEM 10 over LAN (two muted browsers, the user's CS2 assets and maps when GD_ASSETS_DIR / GD_MAPS_DIR are set):
// Darja hosts a Deathmatch on Dust II (no bots), Bob joins. Darja takes an M4A1-S and a Glock-18:
//  · right click on the M4A1-S: the detach plays (no shot until CS2's WPN_SILENCER_DETACH, 3.267 s), the host's mode reaches
//    Bob's page (combat.wm, Darja's pose shot.wm 0); her next shot is heard on Bob's page as CS2's Weapon_M4A1.Single
//    (gd-sounds 'gun.m4s_off.fire', gdTap), its far layer when far; attached again: the silenced shot ('gun.m4s.fire');
//  · right click on the Glock-18: burst mode — one click fires 3 rounds (Darja's shot count +3), Bob hears 3 shots;
//  · no page errors. Sounds are checked as numbers (gdTap: event ids and gains), never on the speakers (--mute-audio).
//   node tests/browser/gd-weapon-modes-lan-e2e.mjs <repo-root> <out-dir>
// (written for b15 ITEM 10; DEFERRED: run once after stage 5 with the other LAN e2e runs — see the item's report.)
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import { mkdtempSync, mkdirSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root, out_dir] = process.argv.slice(2); mkdirSync(out_dir, { recursive: true });
const server = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'GDWM01', HOST_KEY: 'k', CAMPAIGN_SAVE: path.join(mkdtempSync(path.join(os.tmpdir(), 'gwm-')), 's.json') }, stdio: ['ignore', 'pipe', 'pipe'] });
process.on('exit', () => { try { server.kill(); } catch {} });
let log = ''; server.stdout.on('data', d => { log += String(d); }); server.stderr.on('data', d => { log += String(d); });
const base = await new Promise(r => server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) r('http://127.0.0.1:' + m[1]); }));
const browsers = [], launch = () => chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--mute-audio', '--use-angle=metal', '--autoplay-policy=no-user-gesture-required'] });
let ok = 0, n = 0; const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 260) : '')); }; const errs = [];
async function open(who) { const bw = await launch(); browsers.push(bw); const p = await (await bw.newContext({ viewport: { width: 1100, height: 700 } })).newPage(); p.on('pageerror', e => errs.push(who + ': ' + e.message)); p.on('dialog', d => d.accept());
  await p.addInitScript(n => { localStorage.setItem('infra-face', 'smile'); localStorage.setItem('infra-name', n); localStorage.setItem('infra-face-name', n); }, who);
  await p.goto(base + '/', { waitUntil: 'domcontentloaded', timeout: 120000 }); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 60000 }); await p.waitForTimeout(1200); return p; }
try {
  const D = await open('Darja'), B = await open('Bob');
  await D.evaluate(() => document.querySelector('[data-start=arena]').click()); await D.waitForTimeout(400); await D.selectOption('#ss-ar-kind', 'practice'); await D.selectOption('#ss-ar-map', 'dust2');   /* (Practice: Deathmatch has only GD's own maps — arena-maps MAP_LIST — and Practice takes any, CS2's Dust II too) */ await D.selectOption('#ss-ar-bots', '0');
  await D.evaluate(() => document.getElementById('ss-ar-host').click()); await D.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.world.operations.game.arena, null, { timeout: 180000 });
  check('the room loaded the CS2 map (file / millions of triangles in the server log) — else this run proves nothing about maps', /Map from file: dust2|"file":true|tris/.test(log) || !process.env.GD_MAPS_DIR, log.slice(-200));
  const code = await D.evaluate(() => __infra.lab.lan.roomCode);
  await B.evaluate(() => document.querySelector('[data-start=join]').click()); await B.waitForSelector('#ss-code'); await B.fill('#ss-jname', 'Bob'); await B.fill('#ss-code', code); await B.evaluate(() => document.getElementById('ss-join').click());
  await B.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.world.operations.game.arena, null, { timeout: 180000 }); await B.waitForTimeout(3000);
  const act = (p, a) => p.evaluate(a => __infra.lab.lan.act({ type: 'arena', action: a }).catch(e => ({ error: e.message })), a);
  // Bob's ears: every GD sound event his page decides to play (id, gain), from Darja's shots.
  await B.evaluate(async () => { const m = await import('/gd-sounds.js'); globalThis.__heard = []; m.setGdTap((id, gain) => { if (/^gun\./.test(id)) __heard.push([id, +gain.toFixed(3), performance.now()]); }); });
  const heard = (re, since) => B.evaluate(([s, t]) => __heard.filter(h => new RegExp(s).test(h[0]) && h[2] >= t).length, [re.source, since]);
  const bnow = () => B.evaluate(() => performance.now());
  await act(D, { type: 'loadout', primary: 'm4s', secondary: 'pistol' }); await D.waitForTimeout(800);
  // Darja stands 12 u in front of Bob, looking past him (no hit needed: the sound is what is checked).
  const bp = await B.evaluate(() => { const c = __infra.camera.position; return { x: c.x, y: c.y, z: c.z }; });
  await D.evaluate(b => { __infra.lab.look(b.x + 12, b.z, b.x + 40, b.y, b.z + 20, b.y); const P = __infra.lab.pistol; P.equip('m4s'); }, bp); await D.waitForTimeout(1500);
  check('Darja\'s M4A1-S starts with its silencer on', await D.evaluate(() => __infra.lab.pistol.weaponMode === 1));
  let t0 = await bnow(); await D.evaluate(() => { const P = __infra.lab.pistol; P.button(0, true); P.button(0, false); }); await D.waitForTimeout(800);
  check('Bob hears her silenced shot (gun.m4s.fire)', await heard(/^gun\.m4s\.fire$/, t0) >= 1, JSON.stringify(await B.evaluate(() => __heard.slice(-3))));
  await D.evaluate(() => { const P = __infra.lab.pistol; P.button(2, true); P.button(2, false); }); await D.waitForTimeout(1000);
  const s0 = await D.evaluate(() => __infra.lab.pistol.shots); await D.evaluate(() => { const P = __infra.lab.pistol; P.button(0, true); P.button(0, false); }); await D.waitForTimeout(300);
  check('no shot during the detach', await D.evaluate(s => __infra.lab.pistol.shots === s, s0));
  await D.waitForTimeout(2600);
  check('the host\'s mode reaches Bob: combat.wm.darja.m4s 0 and Darja\'s pose shot.wm 0', await B.evaluate(() => { const g = __infra.lab.world.operations.game, d = (__infra.lab.lan.players || []).find(p => /darja/i.test(p.name)); return g.combat?.wm?.darja?.m4s === 0 && d?.pose?.shot?.wm === 0; }));
  { const silSeen = () => B.evaluate(() => { const m = [...(__infra.lab.lan.models?.values?.() || [])].find(x => /darja/i.test(x.name || '')), g = m?.cs?.gunModel; if (!g) return 'no third-person gun'; let s = null; g.traverse(o => { if (o.name === 'gd_silencer') s = o; }); return s ? (s.visible ? 'on' : 'off') + ' wm ' + m.cs.weaponMode : 'no silencer mesh'; }); /* (stage 2 gap fix: weapon-models.js SILENCER_SPLIT, cs2-agents setWeaponMode) */ const v = await silSeen(); check('Bob sees Darja\'s M4A1-S without its silencer (third person: CS2\'s silencer triangles hidden)', v === 'off wm 0', v); }
  t0 = await bnow(); await D.evaluate(() => { const P = __infra.lab.pistol; P.button(0, true); P.button(0, false); }); await D.waitForTimeout(800);
  check('her shot with the silencer off: Bob hears CS2\'s Weapon_M4A1.Single (gun.m4s_off.fire), not the silenced one', await heard(/^gun\.m4s_off\.fire$/, t0) >= 1 && await heard(/^gun\.m4s\.fire$/, t0) === 0, JSON.stringify(await B.evaluate(() => __heard.slice(-3))));
  await D.screenshot({ path: path.join(out_dir, 'darja-m4s-off.png') });
  await D.evaluate(() => { const P = __infra.lab.pistol; P.button(2, true); P.button(2, false); }); await D.waitForTimeout(3700);
  t0 = await bnow(); await D.evaluate(() => { const P = __infra.lab.pistol; P.button(0, true); P.button(0, false); }); await D.waitForTimeout(800);
  check('attached again: the silenced shot', await heard(/^gun\.m4s\.fire$/, t0) >= 1 && await D.evaluate(() => __infra.lab.pistol.weaponMode === 1));
  { const silSeen = () => B.evaluate(() => { const m = [...(__infra.lab.lan.models?.values?.() || [])].find(x => /darja/i.test(x.name || '')), g = m?.cs?.gunModel; if (!g) return 'no third-person gun'; let s = null; g.traverse(o => { if (o.name === 'gd_silencer') s = o; }); return s ? (s.visible ? 'on' : 'off') + ' wm ' + m.cs.weaponMode : 'no silencer mesh'; }); /* (stage 2 gap fix: weapon-models.js SILENCER_SPLIT, cs2-agents setWeaponMode) */ const v = await silSeen(); check('…and with it again once attached', v === 'on wm 1', v); }
  // (review) The detach broken off by drawing the Glock 0.5 s in: 4 s later the M4A1-S still has its silencer on, on Darja's page and the host's.
  await D.evaluate(() => { const P = __infra.lab.pistol; P.button(2, true); P.button(2, false); }); await D.waitForTimeout(500);
  await D.evaluate(() => __infra.lab.pistol.equip('pistol')); await D.waitForTimeout(4000); await D.evaluate(() => __infra.lab.pistol.equip('m4s')); await D.waitForTimeout(1500);
  check('a detach broken off by drawing another weapon: the silencer stays on (Darja and the host, as Bob sees it)', await D.evaluate(() => __infra.lab.pistol.weaponMode === 1) && await B.evaluate(() => (__infra.lab.world.operations.game.combat?.wm?.darja?.m4s ?? 1) === 1));
  await D.evaluate(() => __infra.lab.pistol.equip('pistol')); await D.waitForTimeout(1300);
  await D.evaluate(() => { const P = __infra.lab.pistol; P.button(2, true); P.button(2, false); }); await D.waitForTimeout(400);
  const g0 = await D.evaluate(() => __infra.lab.pistol.shots); t0 = await bnow(); await D.evaluate(() => { const P = __infra.lab.pistol; P.button(0, true); setTimeout(() => P.button(0, false), 300); }); await D.waitForTimeout(1200);
  const g1 = await D.evaluate(() => __infra.lab.pistol.shots);
  check('Glock-18 in burst mode: one click fires 3 rounds', g1 - g0 === 3, g1 - g0);
  check('…and Bob hears 3 Glock shots', await heard(/^gun\.pistol\.fire$/, t0) === 3, await heard(/^gun\.pistol\.fire$/, t0));
  check('no page errors', errs.length === 0, errs.slice(0, 4).join(' | '));
} finally { console.log((ok === n ? 'PASS' : 'FAIL') + ': weapon modes over LAN · ' + ok + '/' + n); for (const b of browsers) await b.close(); server.kill(); process.exitCode = ok === n ? 0 : 1; }
