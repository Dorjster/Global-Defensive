// Skins for every gun over LAN, in the fight (1.9.2 ITEM 16; 1.9.4: the gate never forced), with the app's imported CS2
// assets, finishes and maps (GD_ASSETS_DIR, GD_MAPS_DIR). Darja hosts Deathmatch on Freight Yard by default (alive and out of
// menus there is never a quiet moment: skin-sync skinFight; Deathmatch is only on GD's own maps), kind=defuse: the imported CS2
// Dust II, a live round, freeze 0 (its warmup and buy time are quiet moments), no bots; Bob joins.
// Until 1.9.4 this check opened both pages' skin gate itself (skin-textures.js, a gate always open) — what it saw was a quiet moment, never
// the fight; now nothing is forced: what loads, loads as in real play.
//  own:    Bob puts a CS2 finish (StatTrak™, a name tag, a seed) on the AUG and on the Zeus x27, buys both: his first-person
//          AUG and Zeus are drawn from the CS2 bakes (mode 3), the Zeus with its StatTrak module and name plate. On Darja's
//          screen Bob's Zeus in his hands wears his finish (mode 3) within 9 s, never the built-in stand-in (mode 2); Bob
//          drops it: the Zeus on the ground wears it too; Darja picks it up: his finish in her hands, its counter ERROR!.
//  guns:   for every gun with a CS2 finish imported (all 35 when the import made them: the AUG, Zeus and Tec-9 among them),
//          Darja equips one, buys the gun and holds it: on Bob's screen her gun wears it (mode 3) within 9 s and never the
//          stand-in meanwhile; she drops it: the gun on the ground wears it within 9 s. guns=ak,aug,… for a part of them
//          (each run under the shared browser lock is kept under 5 minutes).
//  gloves: Darja's CS2 gloves on her agent, on Bob's screen, within 12 s.
//  idle:   after that, Bob's page's skin and glove loaders wake ≤ 10 times a second (their 250 ms idle pump), no frame callbacks.
// A grenade takes no skin (refused). No page errors, no shader errors. Every step's time in <out>/times-<preset>.json.
//   GD_ASSETS_DIR=… GD_MAPS_DIR=… node tests/browser/gd-skins-all-guns-lan-e2e.mjs <repo-root> <out-dir> [preset=Medium]
//     [kind=dm|defuse] [parts=own,guns,gloves,idle] [guns=all|ak,aug,…]
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import { mkdtempSync, mkdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root = '.', out_dir = path.join(os.tmpdir(), 'gd-skins-all-guns-lan'), ...rest] = process.argv.slice(2); mkdirSync(out_dir, { recursive: true });
const opt = Object.fromEntries(rest.map(a => a.split('='))), PRESET = opt.preset || 'Medium', KIND = opt.kind || 'dm', MAP = KIND === 'dm' ? 'yard' : 'dust2', PARTS = new Set((opt.parts || 'own,guns,gloves,idle').split(','));
const APP = path.join(os.homedir(), 'Library/Application Support/Global Defensive'), ASSETS = process.env.GD_ASSETS_DIR || path.join(APP, 'assets'), MAPS = process.env.GD_MAPS_DIR || path.join(APP, 'maps');
const man = (() => { try { return JSON.parse(readFileSync(path.join(ASSETS, 'skins', 'skins.json'), 'utf8')); } catch { return null; } })();
if (!man?.weapons?.aug || !man?.weapons?.zeus || !existsSync(path.join(ASSETS, 'fp', 'cs2_zeus.glb'))) { console.log('SKIP: the AUG / Zeus CS2 finishes or first-person sets are not imported in ' + ASSETS); process.exit(0); }
if (KIND !== 'dm' && !existsSync(path.join(MAPS, 'dust2.bsp'))) { console.log('SKIP: no imported Dust II in ' + MAPS); process.exit(0); }
const AUG = Object.keys(man.weapons.aug.finishes)[0], ZEUS = man.weapons.zeus.finishes.zeus_thunder_god ? 'zeus_thunder_god' : Object.keys(man.weapons.zeus.finishes)[0];
const GUNS = Object.keys(man.weapons).filter(w => !opt.guns || opt.guns === 'all' || opt.guns.split(',').includes(w));
const GLM = (() => { try { return JSON.parse(readFileSync(path.join(ASSETS, 'gloves', 'gloves.json'), 'utf8')); } catch { return null; } })();
const server = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'GDSK16', HOST_KEY: 'k', GD_DATA_DIR: mkdtempSync(path.join(os.tmpdir(), 'gd-sk16-')), GD_ASSETS_DIR: ASSETS, GD_MAPS_DIR: MAPS }, stdio: ['ignore', 'pipe', 'pipe'] });
process.on('exit', () => { try { server.kill(); } catch {} });
let log = ''; server.stdout.on('data', d => { log += d; }); server.stderr.on('data', d => { log += d; });
const base = await new Promise(r => server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) r('http://127.0.0.1:' + m[1]); }));
const browsers = [], launch = () => chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--mute-audio', '--use-angle=metal', '--autoplay-policy=no-user-gesture-required'] });
let ok = 0, n = 0; const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 300) : '')); }; const errs = [], shaderErr = [], times = [];
async function open(who) { const bw = await launch(); browsers.push(bw); const p = await (await bw.newContext({ viewport: { width: 1100, height: 700 } })).newPage(); p.on('pageerror', e => errs.push(who + ': ' + e.message)); p.on('dialog', d => d.accept());
  p.on('console', m => { const t = m.text(); if (/Shader Error|ERROR: 0:|VALIDATE_STATUS/i.test(t)) shaderErr.push(who + ': ' + t.slice(0, 300)); });
  // (the loaders' wake-ups: every setTimeout / requestAnimationFrame scheduled from skin-textures.js or glove-assets.js, counted — the stack read only while counting)
  await p.addInitScript(([n, pr]) => { localStorage.setItem('infra-face', 'smile'); localStorage.setItem('infra-name', n); localStorage.setItem('infra-face-name', n); localStorage.setItem('infra-player-preferences', JSON.stringify({ graphics: pr }));
    const W = globalThis.__wake = { on: false, n: { t: 0, raf: 0 } }, st = globalThis.setTimeout, ra = globalThis.requestAnimationFrame, mine = () => /skin-textures\.js|glove-assets\.js/.test(new Error().stack || '');
    globalThis.setTimeout = function (f, ms, ...a) { if (W.on && mine()) W.n.t++; return st.call(globalThis, f, ms, ...a); };
    globalThis.requestAnimationFrame = function (f) { if (W.on && mine()) W.n.raf++; return ra.call(globalThis, f); }; }, [who, PRESET]);
  await p.goto(base + '/', { waitUntil: 'domcontentloaded', timeout: 120000 }); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 60000 }); await p.waitForTimeout(1200); return p; }
const act = (p, a) => p.evaluate(a => __infra.lab.lan.act({ type: 'arena', action: a }).then(r => r ?? null, e => ({ error: e.message })), a), say = r => JSON.stringify(r);
const closeMenus = p => p.evaluate(() => { const U = __infra.lab.arenaUI; U.buy?.(false); U.teamMenu?.(false); return !!U.open; });
const fight = p => p.evaluate(async () => (await import('/skin-textures.js')).skinGateOpen() === false && !__infra.lab.arenaUI.open);
// The skin modes drawn on a player's agent / on a gun on the ground (each painted material's uSkMode: 3 the CS2 bake, 2 the built-in stand-in, 0 the gun's own look)
const agentModes = (p, who) => p.evaluate(who => { const m = [...__infra.lab.lan.models.values()].find(x => new RegExp(who, 'i').test(x.name || x.pname || '')); if (!m?.cs) return null; const modes = []; m.cs.g.traverse(o => { if (o.isMesh) for (const x of [].concat(o.material)) { const U = x?.userData?.skinU; if (U?.uSkinOn.value) modes.push(U.uSkMode.value); } }); return modes; }, who);
const groundModes = (p, gid) => p.evaluate(gid => { const modes = []; __infra.scene.traverse(o => { if (o.userData?.ground && o.userData.gid === gid) o.traverse(c => { if (c.isMesh) for (const x of [].concat(c.material)) { const U = x?.userData?.skinU; if (U?.uSkinOn.value) modes.push(U.uSkMode.value); } }); }); return modes; }, gid);
const watch = async (p, get, ms = 9000) => { const all = new Set(); let last = null; const t0 = Date.now(); while (Date.now() - t0 < ms) { last = await get(); for (const m of last || []) all.add(m); if (last?.includes(3)) break; await p.waitForTimeout(120); } return { last, all: [...all], ms: Date.now() - t0 }; };
// One page's camera in front of another player, a little to their right (the gun in their hands faces it)
const lookAt = async (from, at) => { const dp = await at.evaluate(() => { const c = __infra.camera.position, d = __infra.camera.getWorldDirection(c.clone()); return { x: c.x, y: c.y, z: c.z, dx: d.x, dz: d.z }; });
  await from.evaluate(b => { const L = Math.hypot(b.dx, b.dz) || 1, fx = b.dx / L, fz = b.dz / L; __infra.lab.look(b.x + fx * 3 - fz * 1.6, b.z + fz * 3 + fx * 1.6, b.x + fx * .4 - fz * .2, b.y - .75, b.z + fz * .4 + fx * .2, b.y - .3); }, dp); };
const lookGround = async (p, it) => p.evaluate(g => __infra.lab.look(g.x + 1.1, g.z + 1.1, g.x, g.y + .1, g.z, g.y + 1.5), it);
const groundOf = (p, gun, own) => p.evaluate(([gun, own]) => { const it = __infra.lab.world.operations.game.combat?.ground?.filter(x => x.item === gun && x.own === own).at(-1); return it ? { x: it.x, y: it.y || 0, z: it.z, id: it.id } : null; }, [gun, own]);
try {
  const D = await open('Darja'), B = await open('Bob');
  await D.evaluate(() => document.querySelector('[data-start=arena]').click()); await D.waitForTimeout(400); await D.selectOption('#ss-ar-kind', KIND); await D.waitForTimeout(200); await D.selectOption('#ss-ar-map', MAP); await D.selectOption('#ss-ar-bots', '0');
  await D.evaluate(() => { const f = document.getElementById('ss-ar-freeze'); if (f) { f.value = '0'; f.dispatchEvent(new Event('change', { bubbles: true })); } });   // (freeze time 0)
  await D.evaluate(() => document.getElementById('ss-ar-host').click()); await D.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), null, { timeout: 300000 });
  if (KIND !== 'dm') check('the room loaded the CS2 Dust II from the app folder', /Map from file: dust2|"file":true|tris/.test(log) && await D.evaluate(() => __infra.lab.world.operations.game.arena?.map === 'dust2'), log.slice(-300));
  const code = await D.evaluate(() => __infra.lab.lan.roomCode);
  await B.evaluate(() => document.querySelector('[data-start=join]').click()); await B.waitForSelector('#ss-code'); await B.fill('#ss-jname', 'Bob'); await B.fill('#ss-code', code); await B.evaluate(() => document.getElementById('ss-join').click());
  await B.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), null, { timeout: 300000 }); await B.waitForTimeout(3000);
  for (const p of [D, B]) if (await p.evaluate(() => { const e = document.getElementById('start-screen'); return !!e && !e.hidden; })) await p.keyboard.press('Escape');
  if (KIND === 'defuse') {   // (nobody is put on a side automatically: each picks one — Bob CT for the AUG; $16,000 from the next match, a fresh buy time; the round is live at once: freeze 0)
    await act(D, { type: 'team', team: 't' }); await act(B, { type: 'team', team: 'ct' }); await B.waitForFunction(() => __infra.lab.world.operations.game.combat?.d?.teams?.bob === 'ct', null, { timeout: 10000 }).catch(() => {});
    await act(D, { type: 'settings', rules: { start: 16000 } }); await act(D, { type: 'restart' }); await D.waitForTimeout(2500); }
  for (const p of [D, B]) await closeMenus(p);
  const hands = p => p.evaluate(() => { const P = __infra.lab.pistol, v = P.viewInfo, U = v.skinMats[0]?.userData?.skinU, m = P.vmModules; return { id: P.current?.id, set: v.set, mode: U?.uSkMode.value, on: U?.uSkinOn.value, st: !!m?.st?.visible, txt: m?.stFace?.userData.text, name: m?.ntFace?.userData.text }; });
  const hold = async (p, id, mode3 = true) => { for (let i = 0; i < 40; i++) { if (await p.evaluate(id => { const P = __infra.lab.pistol; if (P.current?.id !== id) P.equip(id); return P.current?.id === id && P.viewInfo.authored; }, id)) break; await p.waitForTimeout(300); }
    for (let i = 0; i < 40 && mode3; i++) { if ((await hands(p)).mode === 3) break; await p.waitForTimeout(150); } };
  check('a grenade takes no skin (host refuses)', /error|no skin|cannot|unknown/i.test(say(await act(B, { type: 'skin', weapon: 'he', skin: { finish: 'fade' } }))));
  if (PARTS.has('own')) {
    const rA = await act(B, { type: 'skin', weapon: 'aug', skin: { finish: 'cs2:' + AUG, wear: .1, seed: 321, st: true, name: 'Bobs AUG' } });
    const rZ = await act(B, { type: 'skin', weapon: 'zeus', skin: { finish: 'cs2:' + ZEUS, wear: .2, seed: 17, st: true, name: 'Bobs Zeus' } });
    check('the host accepts CS2 finishes on the AUG and the Zeus', !/error/i.test(say(rA)) && !/error/i.test(say(rZ)), say([rA, rZ]));
    check('Bob\'s AUG and Zeus finishes reach the host\'s table', await B.waitForFunction(([a, z]) => { const S = __infra.lab.world.operations.game.arena?.skins?.bob; return S?.aug?.finish === a && S?.zeus?.finish === z; }, ['cs2:' + AUG, 'cs2:' + ZEUS], { timeout: 30000 }).then(() => true, () => false));
    const buys = [await act(B, { type: 'loadout', primary: 'aug' }), await act(B, { type: 'buy', primary: 'aug' }), await act(B, { type: 'buy-zeus' })]; await closeMenus(B); await B.waitForTimeout(800);
    await hold(B, 'aug'); const hA = await hands(B), fA = await fight(B); check('Bob\'s first-person AUG is drawn from its CS2 bake (mode 3) with its StatTrak module, in the fight (the gate shut, menus closed)', hA.id === 'aug' && hA.mode === 3 && hA.st && hA.name === 'Bobs AUG' && fA, say([hA, fA, buys])); await B.screenshot({ path: path.join(out_dir, `bob-aug-${PRESET}.jpg`), type: 'jpeg', quality: 82 });
    await hold(B, 'zeus'); const hZ = await hands(B); check('Bob\'s first-person Zeus is drawn from its CS2 bake (mode 3), counter 000000, name plate', hZ.id === 'zeus' && hZ.mode === 3 && hZ.txt === '000000' && hZ.name === 'Bobs Zeus', say(hZ));
    await lookAt(D, B); const w = await watch(D, () => agentModes(D, 'bob')), fD = await fight(D); times.push({ step: 'Darja sees Bob\'s Zeus', ms: w.ms });
    check(`Darja, in the fight, sees Bob's Zeus in his hands wearing his finish (mode 3) within 9 s, never the stand-in`, !!w.last?.includes(3) && !w.all.includes(2) && fD, say({ ...w, fD })); await D.screenshot({ path: path.join(out_dir, `darja-sees-bob-zeus-${PRESET}.jpg`), type: 'jpeg', quality: 82 });
    const rd = await act(B, { type: 'drop', slot: 'zeus' }); await D.waitForTimeout(800); const gz = await groundOf(D, 'zeus', 'bob');
    check('Bob drops the Zeus: the host marks it Bob\'s, Darja\'s page has it', !!gz, say([rd, gz]));
    if (gz) { await lookGround(D, gz); const wg = await watch(D, () => groundModes(D, gz.id)); times.push({ step: 'Darja sees the dropped Zeus', ms: wg.ms });
      check('the Zeus on the ground on Darja\'s screen wears Bob\'s finish (mode 3) within 9 s, never the stand-in', !!wg.last?.includes(3) && !wg.all.includes(2), say(wg)); await D.screenshot({ path: path.join(out_dir, `darja-sees-ground-zeus-${PRESET}.jpg`), type: 'jpeg', quality: 82 });
      const rp = await act(D, { type: 'pickup', id: gz.id }); await D.waitForTimeout(1200); await hold(D, 'zeus'); const hD = await hands(D);
      check('Darja picks it up: Bob\'s finish in her hands (mode 3) and its StatTrak display reads ERROR!', hD.id === 'zeus' && hD.mode === 3 && hD.txt === 'ERROR!', say([rp, hD])); await D.screenshot({ path: path.join(out_dir, `darja-holds-bobs-zeus-${PRESET}.jpg`), type: 'jpeg', quality: 82 });
      await act(D, { type: 'drop', slot: 'zeus' }); } }
  if (PARTS.has('guns')) {
    const slots = await D.evaluate(async G => { const W = await import('/weapons-data.js'); return Object.fromEntries(G.map(g => [g, g === 'zeus' ? 'zeus' : W.weaponById(g)?.kind === 'pistol' ? 'secondary' : 'primary'])); }, GUNS);
    const res = [];
    for (const gun of GUNS) {
      const fin = man.weapons[gun].finishes, kit = Object.keys(fin).find(k => fin[k].rarity === 'Covert') || Object.keys(fin)[0], slot = slots[gun];
      const r = [await act(D, { type: 'skin', weapon: gun, skin: { finish: 'cs2:' + kit, wear: .05, seed: 7 } })];
      r.push(...(slot === 'zeus' ? [await act(D, { type: 'buy-zeus' })] : [await act(D, { type: 'loadout', [slot]: gun }), await act(D, { type: 'buy', [slot]: gun })])); await closeMenus(D); await closeMenus(B);
      await B.waitForFunction(([g, f]) => __infra.lab.world.operations.game.arena?.skins?.darja?.[g]?.finish === f, [gun, 'cs2:' + kit], { timeout: 15000 }).catch(() => {});
      await hold(D, gun, false); await lookAt(B, D);
      const w = await watch(B, () => agentModes(B, 'darja')), fB = await fight(B); times.push({ step: `Bob sees Darja's ${gun}`, kit, ms: w.ms });
      const okH = !!w.last?.includes(3) && !w.all.includes(2) && fB; await B.screenshot({ path: path.join(out_dir, `guns-${PRESET}-${gun}-held.jpg`), type: 'jpeg', quality: 70 });
      const rd = await act(D, { type: 'drop', slot }); await B.waitForTimeout(700); const gp = await groundOf(B, gun, 'darja'); let wg = null;
      if (gp) { await lookGround(B, gp); wg = await watch(B, () => groundModes(B, gp.id)); times.push({ step: `Bob sees the dropped ${gun}`, kit, ms: wg.ms }); await B.screenshot({ path: path.join(out_dir, `guns-${PRESET}-${gun}-ground.jpg`), type: 'jpeg', quality: 70 }); }
      const okG = !!wg?.last?.includes(3) && !wg.all.includes(2);
      res.push({ gun, kit, held: okH, heldMs: w.ms, ground: okG, groundMs: wg?.ms ?? null });
      check(`${gun} (${kit}): Bob, in the fight, sees Darja's gun in its CS2 finish (mode 3) within 9 s, never the stand-in; dropped, on the ground too`, okH && okG, say({ held: w, ground: wg, fB, r: r.map(x => x?.error || 'ok'), rd: rd?.error || 'ok' })); }
    writeFileSync(path.join(out_dir, `guns-${PRESET}-${GUNS.join('_').slice(0, 60)}.json`), JSON.stringify(res, null, 1));
    const hm = res.map(x => x.heldMs).sort((a, b) => a - b), gm = res.map(x => x.groundMs ?? 9e3).sort((a, b) => a - b);
    console.log(`INFO ${res.length} guns · held: ${res.filter(x => x.held).length} in mode 3, median ${hm[hm.length >> 1]} ms, max ${hm.at(-1)} ms · ground: ${res.filter(x => x.ground).length}, median ${gm[gm.length >> 1]} ms, max ${gm.at(-1)} ms`); }
  if (PARTS.has('gloves') && GLM) {
    const GL = GLM.finishes?.sporty_poison_frog_blue_white ? 'sporty_poison_frog_blue_white' : GLM.types?.sporty?.finishes?.[0];
    if (GL) { await act(D, { type: 'skin', weapon: 'gloves', skin: { finish: 'cs2g:' + GL, wear: .1 } }); await closeMenus(D); await closeMenus(B);
      check('Bob\'s page has Darja\'s gloves from the host', await B.waitForFunction(f => __infra.lab.world.operations.game.arena?.skins?.darja?.gloves?.finish === f, 'cs2g:' + GL, { timeout: 20000 }).then(() => true, () => false));
      await lookAt(B, D); const t0 = Date.now(); let at = null, last = null;
      while (Date.now() - t0 < 12500) { last = await B.evaluate(kit => { const m = [...__infra.lab.lan.models.values()].find(x => /darja/i.test(x.name || x.pname || '')); if (!m?.cs?.gloveMeshes) return null; let vis = null; for (const l of m.cs.gloveMeshes.values()) if (l.some(o => o.visible)) vis = l;
        const mat = vis?.[0]?.material; return { shows: vis ? 'mesh' : 'agent', kit: /cs2g_tp_(.*)/.exec(mat?.name || '')?.[1] || null, w: mat?.map?.image?.width || 0 }; }, GL);
        if (last?.shows === 'mesh' && last.kit === GL && last.w > 1) { at = Date.now() - t0; break; } await B.waitForTimeout(200); }
      times.push({ step: 'Bob sees Darja\'s gloves', ms: at }); check(`in the fight, Bob sees Darja's CS2 gloves (${GL}) on her agent, their own pictures, within 12 s`, at !== null && await fight(B), say({ at, last }));
      await B.screenshot({ path: path.join(out_dir, `bob-sees-darja-gloves-${PRESET}.jpg`), type: 'jpeg', quality: 82 }); } }
  if (PARTS.has('idle')) {   // the loaders with nothing new to load: their wake-ups over 5 s on Bob's page (the gate shut: in the fight)
    await B.waitForTimeout(3000); await B.evaluate(() => { __wake.n.t = 0; __wake.n.raf = 0; __wake.on = true; }); await B.waitForTimeout(5000);
    const wk = await B.evaluate(() => { __wake.on = false; return { ...__wake.n }; }), fB = await fight(B);
    check('Bob\'s skin and glove loaders idle: ≤ 10 timers a second, no frame callbacks (5 s, in the fight)', wk.t <= 50 && wk.raf === 0 && fB, say({ ...wk, perSecond: wk.t / 5, fB })); }
  check('no page errors, no shader errors', !errs.length && !shaderErr.length, [...errs, ...shaderErr].slice(0, 4).join(' | '));
} catch (e) { check('ran to the end', false, e.stack || e.message); }
finally { writeFileSync(path.join(out_dir, `times-${PRESET}.json`), JSON.stringify(times, null, 1)); console.log((ok === n ? 'PASS' : 'FAIL') + ': skins for every gun over LAN (' + PRESET + ', ' + KIND + ') · ' + ok + '/' + n); for (const b of browsers) await b.close(); server.kill(); process.exitCode = ok === n ? 0 : 1; }
