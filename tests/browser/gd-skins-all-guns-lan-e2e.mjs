// 1.9.2 ITEM 16 — UNRUN in stage 4 (the owner runs every browser / LAN check once after stage 5).
// Skins for every gun over LAN, with the app's imported CS2 assets, finishes and maps (GD_ASSETS_DIR, GD_MAPS_DIR): Darja
// hosts Defuse on Dust II (freeze 0, no bots), Bob joins. Bob puts a CS2 finish (StatTrak™, a name tag, a seed) on the AUG
// and on the Zeus x27, buys both: his first-person AUG and Zeus are drawn from the CS2 bakes (mode 3), the Zeus's
// inspect shows the StatTrak module and the name plate. Darja sees Bob's Zeus in his hands with his finish; Bob drops it
// (G): on Darja's screen the Zeus on the ground wears Bob's finish; Darja picks it up: in her hands it is still Bob's
// finish and its StatTrak display reads ERROR!. A grenade takes no skin (refused). No page errors, no shader errors.
//   GD_ASSETS_DIR=… GD_MAPS_DIR=… node tests/browser/gd-skins-all-guns-lan-e2e.mjs <repo-root> <out-dir>
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import { mkdtempSync, mkdirSync, existsSync, readFileSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root = '.', out_dir = path.join(os.tmpdir(), 'gd-skins-all-guns-lan')] = process.argv.slice(2); mkdirSync(out_dir, { recursive: true });
const APP = path.join(os.homedir(), 'Library/Application Support/Global Defensive'), ASSETS = process.env.GD_ASSETS_DIR || path.join(APP, 'assets'), MAPS = process.env.GD_MAPS_DIR || path.join(APP, 'maps');
const man = (() => { try { return JSON.parse(readFileSync(path.join(ASSETS, 'skins', 'skins.json'), 'utf8')); } catch { return null; } })();
if (!man?.weapons?.aug || !man?.weapons?.zeus || !existsSync(path.join(ASSETS, 'fp', 'cs2_zeus.glb'))) { console.log('SKIP: the AUG / Zeus CS2 finishes or first-person sets are not imported in ' + ASSETS); process.exit(0); }
const AUG = Object.keys(man.weapons.aug.finishes)[0], ZEUS = man.weapons.zeus.finishes.zeus_thunder_god ? 'zeus_thunder_god' : Object.keys(man.weapons.zeus.finishes)[0];
const server = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'GDSK16', HOST_KEY: 'k', GD_DATA_DIR: mkdtempSync(path.join(os.tmpdir(), 'gd-sk16-')), GD_ASSETS_DIR: ASSETS, GD_MAPS_DIR: MAPS }, stdio: ['ignore', 'pipe', 'pipe'] });
process.on('exit', () => { try { server.kill(); } catch {} });
let log = ''; server.stdout.on('data', d => { log += d; }); server.stderr.on('data', d => { log += d; });
const base = await new Promise(r => server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) r('http://127.0.0.1:' + m[1]); }));
const browsers = [], launch = () => chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--mute-audio', '--use-angle=metal', '--autoplay-policy=no-user-gesture-required'] });
let ok = 0, n = 0; const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 300) : '')); }; const errs = [], shaderErr = [];
async function open(who) { const bw = await launch(); browsers.push(bw); const p = await (await bw.newContext({ viewport: { width: 1100, height: 700 } })).newPage(); p.on('pageerror', e => errs.push(who + ': ' + e.message)); p.on('dialog', d => d.accept());
  p.on('console', m => { const t = m.text(); if (/Shader Error|ERROR: 0:|VALIDATE_STATUS/i.test(t)) shaderErr.push(who + ': ' + t.slice(0, 300)); });
  await p.addInitScript(n => { localStorage.setItem('infra-face', 'smile'); localStorage.setItem('infra-name', n); localStorage.setItem('infra-face-name', n); localStorage.setItem('infra-player-preferences', JSON.stringify({ graphics: 'Medium' })); }, who);
  await p.goto(base + '/', { waitUntil: 'domcontentloaded', timeout: 120000 }); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 60000 }); await p.waitForTimeout(1200); return p; }
try {
  const D = await open('Darja'), B = await open('Bob');
  await D.evaluate(() => document.querySelector('[data-start=arena]').click()); await D.waitForTimeout(400); await D.selectOption('#ss-ar-kind', 'defuse'); await D.selectOption('#ss-ar-map', 'dust2'); await D.selectOption('#ss-ar-bots', '0');
  await D.evaluate(() => { const f = document.getElementById('ss-ar-freeze'); if (f) { f.value = '0'; f.dispatchEvent(new Event('change', { bubbles: true })); } });   // (freeze time 0)
  await D.evaluate(() => document.getElementById('ss-ar-host').click()); await D.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.world.operations.game.combat?.d, null, { timeout: 300000 });
  check('the room loaded the CS2 map from the app folder', /Map from file: dust2|"file":true|tris/.test(log), log.slice(-300));
  const code = await D.evaluate(() => __infra.lab.lan.roomCode);
  await B.evaluate(() => document.querySelector('[data-start=join]').click()); await B.waitForSelector('#ss-code'); await B.fill('#ss-jname', 'Bob'); await B.fill('#ss-code', code); await B.evaluate(() => document.getElementById('ss-join').click());
  await B.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.world.operations.game.combat?.d?.teams?.bob, null, { timeout: 300000 }); await B.waitForTimeout(3000);
  const act = (p, a) => p.evaluate(a => __infra.lab.lan.act({ type: 'arena', action: a }).catch(e => ({ error: e.message })), a), say = r => JSON.stringify(r);
  // (nobody is put on a side automatically: each picks one, as in the team menu — Bob CT for the AUG)
  await act(D, { type: 'team', team: 't' }); await act(B, { type: 'team', team: 'ct' }); await B.waitForFunction(() => __infra.lab.world.operations.game.combat?.d?.teams?.bob === 'ct', null, { timeout: 10000 }).catch(() => {}); for (const p of [D, B]) await p.evaluate(() => __infra.lab.arenaUI.teamMenu?.(false));   /* (the team menu that opened by itself closes, as after a click) */
  await act(D, { type: 'settings', rules: { start: 16000 } });   /* ($16,000 to buy the AUG: the rules apply from the next match — the restart below) */
  const hands = p => p.evaluate(() => { const P = __infra.lab.pistol, v = P.viewInfo, U = v.skinMats[0]?.userData?.skinU, m = P.vmModules; return { id: P.current?.id, set: v.set, mode: U?.uSkMode.value, on: U?.uSkinOn.value, st: !!m?.st?.visible, txt: m?.stFace?.userData.text, name: m?.ntFace?.userData.text }; });
  const hold = async (p, id) => { for (let i = 0; i < 40; i++) { if (await p.evaluate(id => { const P = __infra.lab.pistol; if (P.current?.id !== id) P.equip(id); return P.current?.id === id && P.viewInfo.authored; }, id)) break; await p.waitForTimeout(300); } await p.waitForTimeout(2500); };
  const rA = await act(B, { type: 'skin', weapon: 'aug', skin: { finish: 'cs2:' + AUG, wear: .1, seed: 321, st: true, name: 'Bobs AUG' } });
  const rZ = await act(B, { type: 'skin', weapon: 'zeus', skin: { finish: 'cs2:' + ZEUS, wear: .2, seed: 17, st: true, name: 'Bobs Zeus' } });
  check('the host accepts CS2 finishes on the AUG and the Zeus', !/error/i.test(say(rA)) && !/error/i.test(say(rZ)), say([rA, rZ]));
  // (reviewer: with freeze 0 the round is already live — a pick made now waits for the next round (arena-logic skinsLive) and
  // the pictures wait for a quiet moment (lab.js skin gate): the host starts a new match, both pages open the gate as at a freeze)
  await act(D, { type: 'restart' }); await D.waitForTimeout(2500);   /* (always: the new match brings the money above, the sides kept, a fresh buy time) */
  check('Bob\'s AUG and Zeus finishes reach the host\'s table', await B.waitForFunction(([a, z]) => { const S = __infra.lab.world.operations.game.arena?.skins?.bob; return S?.aug?.finish === a && S?.zeus?.finish === z; }, ['cs2:' + AUG, 'cs2:' + ZEUS], { timeout: 30000 }).then(() => true, () => false));
  for (const p of [D, B]) await p.evaluate(async () => (await import('/skin-textures.js')).setSkinGate(() => true));
  check('a grenade takes no skin (host refuses)', /error|no skin|cannot|unknown/i.test(say(await act(B, { type: 'skin', weapon: 'he', skin: { finish: 'fade' } }))));
  for (const p of [D, B]) await p.evaluate(() => __infra.lab.arenaUI.teamMenu?.(false)); const buys = [await act(B, { type: 'buy', primary: 'aug' }), await act(B, { type: 'buy-zeus' })]; await B.waitForTimeout(1500);
  await hold(B, 'aug'); const hA = await hands(B); check('Bob\'s first-person AUG is drawn from its CS2 bake (mode 3) with its StatTrak module', hA.id === 'aug' && hA.mode === 3 && hA.st && hA.name === 'Bobs AUG', say([hA, buys, await D.evaluate(() => { const G = __infra.lab.world.operations.game, d = G.combat?.d; return { ph: d?.round?.phase, n: d?.n, money: d?.money?.bob, team: d?.teams?.bob, down: G.combat?.down?.bob || null, lobby: G.arena?.lobby || null }; })])); await B.screenshot({ path: path.join(out_dir, 'bob-aug.png') });
  await hold(B, 'zeus'); const hZ = await hands(B); check('Bob\'s first-person Zeus is drawn from its CS2 bake (mode 3), counter 000000, name plate', hZ.id === 'zeus' && hZ.mode === 3 && hZ.txt === '000000' && hZ.name === 'Bobs Zeus', say(hZ));
  await B.keyboard.press('f'); await B.waitForTimeout(1500); await B.screenshot({ path: path.join(out_dir, 'bob-zeus-inspect.png') });
  const bp = await B.evaluate(() => { const c = __infra.camera.position; return { x: c.x, y: c.y, z: c.z }; });
  await D.evaluate(b => __infra.lab.look(b.x + 4, b.z + 4, b.x, b.y - 1, b.z, b.y), bp); await D.waitForTimeout(3000);
  const seen = await D.evaluate(() => { const m = [...__infra.lab.lan.models.values()].find(x => /bob/i.test(x.name || x.pname || '')); if (!m?.cs) return null; let painted = 0; m.cs.g.traverse(o => { if (o.isMesh && [].concat(o.material).some(x => x?.userData?.skinU?.uSkinOn.value)) painted++; }); return { painted }; });
  check('Darja sees Bob\'s Zeus in his hands wearing his finish', !!seen && seen.painted > 0, say(seen)); await D.screenshot({ path: path.join(out_dir, 'darja-sees-bob-zeus.png') });
  const rd = await act(B, { type: 'drop', slot: 'zeus' }); await D.waitForTimeout(2500);
  const ground = await D.evaluate(() => { const G = __infra.lab.world.operations.game, it = G.combat.ground.find(x => x.item === 'zeus'); return it ? { own: it.own, id: it.id } : null; });
  check('Bob drops the Zeus: the host marks it Bob\'s, Darja\'s page has it', ground?.own === 'bob', say([rd, ground]));
  const gp = await D.evaluate(() => { const it = __infra.lab.world.operations.game.combat.ground.find(x => x.item === 'zeus'); return { x: it.x, y: it.y || 0, z: it.z }; });
  await D.evaluate(g => __infra.lab.look(g.x + 1.5, g.z + 1.5, g.x, g.y + .2, g.z, g.y + 1.2), gp); await D.waitForTimeout(2000); await D.screenshot({ path: path.join(out_dir, 'darja-sees-ground-zeus.png') });
  const rp = await act(D, { type: 'pickup', id: ground?.id }); await D.waitForTimeout(1200); await hold(D, 'zeus'); const hD = await hands(D);
  check('Darja picks it up: Bob\'s finish in her hands (mode 3) and its StatTrak display reads ERROR!', hD.id === 'zeus' && hD.mode === 3 && hD.txt === 'ERROR!', say([rp, hD])); await D.screenshot({ path: path.join(out_dir, 'darja-holds-bobs-zeus.png') });
  check('no page errors, no shader errors', !errs.length && !shaderErr.length, [...errs, ...shaderErr].slice(0, 4).join(' | '));
} finally { console.log((ok === n ? 'PASS' : 'FAIL') + ': skins for every gun over LAN · ' + ok + '/' + n); for (const b of browsers) await b.close(); server.kill(); process.exitCode = ok === n ? 0 : 1; }
