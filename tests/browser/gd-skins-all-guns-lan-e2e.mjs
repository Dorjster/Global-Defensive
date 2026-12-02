// Skins for every gun over LAN, in the fight (1.9.2 ITEM 16; 1.9.4: the gate never forced), with the app's imported CS2
// assets, finishes and maps (GD_ASSETS_DIR, GD_MAPS_DIR). Darja hosts Deathmatch on Freight Yard by default (alive and out of
// menus there is never a quiet moment: skin-sync skinFight; Deathmatch is only on GD's own maps), kind=defuse: the imported CS2
// Dust II, freeze 0, no bots; Bob joins. As players do, the skins are picked first (in defuse in the warmup: a pick in a live
// round applies next round), then each gun is bought in a live round (defuse: a restart for each gun, its 20 s buy time;
// Darja on the gun's side — the T guns first, then the CT guns after one side swap, Bob stepping to Spectator so the two
// can trade sides — and a gun outside her CS2 loadout, the MAG-7, Sawed-Off or G3SG1, put in it first from her page's
// loadout store, as a player does in the loadout screen) — the gate shut, no menu open on the viewer's page. The viewer's
// camera stands ~2 m from her gun where no wall is in between (ray-tested), so the screenshots show the gun and gloves.
// (1.9.4) The viewer's page samples the gun every frame from before the buy: its very first frame must already wear the
// CS2 finish (mode 3) and no later frame the plain gun (mode 0, or not yet skinned) or the stand-in (mode 2) — a guest saw
// the host's AK, Galil, Tec-9 plain for 0.3–1.9 s first. Picked finishes' 128 previews (skin-textures 'pv') reach Bob's
// page in the fight (deathmatch) within ~1.6 s a finish, before the buys.
// Until 1.9.4 this check opened both pages' skin gate itself (skin-textures.js, a gate always open) — what it saw was a quiet moment, never
// the fight; now nothing is forced: what loads, loads as in real play.
//  own:    Bob puts a CS2 finish (a name tag, a seed; StatTrak™ asked for as an old client would — dropped, removed in
//          1.9.4) on the AUG and on the Zeus x27, buys both: his first-person AUG and Zeus are drawn from the CS2 bakes
//          (mode 3), each with its name plate and no StatTrak™ module. On Darja's
//          screen Bob's Zeus in his hands wears his finish (mode 3) from its first frame, never plain or the stand-in; Bob
//          drops it: the Zeus on the ground wears it too; Darja picks it up: his finish in her hands, no counter (no
//          ERROR!).
//  guns:   for every gun with a CS2 finish imported (all 35 when the import made them: the AUG, Zeus and Tec-9 among them),
//          Darja equips one, buys the gun and holds it: on Bob's screen her gun wears it (mode 3) from its first frame, never
//          plain or the stand-in; she drops it: the gun on the ground wears it within 9 s, never the stand-in. guns=ak,aug,… for a part of them
//          (each run under the shared browser lock is kept under 5 minutes).
//  gloves: Darja's CS2 gloves on her agent, on Bob's screen, within 12 s.
//  idle:   after that, Bob's page's skin and glove loaders wake ≤ 10 times a second (their 250 ms idle pump), no frame callbacks.
// A grenade takes no skin (refused). No page errors, no shader errors. Every step's time in <out>/times-<preset>.json.
//   GD_ASSETS_DIR=… GD_MAPS_DIR=… node tests/browser/gd-skins-all-guns-lan-e2e.mjs <repo-root> <out-dir> [preset=Medium]
//     [kind=dm|defuse] [parts=own,guns,gloves,idle] [guns=all|ak,aug,…] [app=<desktop app binary>: Bob in the desktop app]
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
process.on('exit', () => { try { server.kill(); } catch {} try { for (const a of apps) a.kill('SIGKILL'); } catch {} });
let log = ''; server.stdout.on('data', d => { log += d; }); server.stderr.on('data', d => { log += d; });
const base = await new Promise(r => server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) r('http://127.0.0.1:' + m[1]); }));
const browsers = [], launch = () => chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--mute-audio', '--use-angle=metal', '--autoplay-policy=no-user-gesture-required'] });
let ok = 0, n = 0; const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 300) : '')); }; const errs = [], shaderErr = [], times = [];
// app=<the desktop app's binary> (a dev copy whose Resources/app is this worktree's desktop/): Bob plays in the desktop app
// instead of Chrome — its own temporary data folder (maps / assets linked to the app's), muted, the LAN room's page opened in it.
const APPX = opt.app || null, apps = [];
async function openApp() { const { symlinkSync } = await import('node:fs');
  const userDir = path.join(mkdtempSync(path.join(os.tmpdir(), 'gd-sk-app-')), 'Global Defensive'); mkdirSync(userDir); symlinkSync(MAPS, path.join(userDir, 'maps')); symlinkSync(ASSETS, path.join(userDir, 'assets'));
  const port = 9400 + Math.floor(Math.random() * 400), env = { ...Object.fromEntries(Object.entries(process.env).filter(([k]) => k !== 'ELECTRON_RUN_AS_NODE')), GD_INFRA_IMPORT: 'skip' };
  const app = spawn(APPX, ['--mute-audio', '--remote-debugging-port=' + port, '--user-data-dir=' + userDir], { stdio: 'ignore', env }); apps.push(app);
  let bw = null; for (let i = 0; i < 80 && !bw; i++) { try { bw = await chromium.connectOverCDP('http://127.0.0.1:' + port); } catch { await new Promise(r => setTimeout(r, 500)); } } if (!bw) throw Error('the desktop app did not open');
  browsers.push(bw); const ctx = bw.contexts()[0]; let p = ctx.pages()[0]; for (let i = 0; !p && i < 40; i++) { await new Promise(r => setTimeout(r, 500)); p = ctx.pages()[0]; } return p; }
async function open(who) { const app = APPX && who === 'Bob'; let p; if (app) p = await openApp(); else { const bw = await launch(); browsers.push(bw); p = await (await bw.newContext({ viewport: { width: 1100, height: 700 } })).newPage(); } p.on('pageerror', e => errs.push(who + ': ' + e.message)); p.on('dialog', d => d.accept());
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
// (1.9.4) Every frame on page p from now: the gun `gun` in `who`'s hands — its first frame and every frame after it, a
// frame wearing the finish when its painted materials are all on in mode 3 (plain: none on yet, or one in mode 0 / 2).
const sampleGun = (p, who, gun) => p.evaluate(([who, gun]) => { const S = globalThis.__samp = { t0: performance.now(), appear: null, finish: null, first: null, plain: 0, frames: 0, seen: [], done: false };
  const step = () => { if (S.done) return; const m = [...__infra.lab.lan.models.values()].find(x => new RegExp(who, 'i').test(x.name || x.pname || '')), g = m?.cs?.gunId === gun ? m.cs.gunModel : null, t = performance.now() - S.t0;
    if (g) { let on3 = 0, bad = 0; g.traverse(o => { if (o.isMesh) for (const x of [].concat(o.material)) { const U = x?.userData?.skinU; if (!U?.uSkinOn.value) continue; if (U.uSkMode.value === 3) on3++; else { bad++; if (!S.seen.includes(U.uSkMode.value)) S.seen.push(U.uSkMode.value); } } });
      const fin = on3 > 0 && !bad; if (S.appear === null) { S.appear = Math.round(t); S.first = fin ? 'finish' : 'plain'; } S.frames++; if (fin) S.finish ??= Math.round(t); else S.plain++; if (S.finish !== null && t - S.finish > 1500) S.done = true; }
    if (t > 12000) S.done = true; if (!S.done) requestAnimationFrame(step); };
  requestAnimationFrame(step); }, [who, gun]);
const sampled = async p => { for (let i = 0; i < 140; i++) { const S = await p.evaluate(() => globalThis.__samp); if (S.done) return S; await p.waitForTimeout(100); } return p.evaluate(() => ({ ...globalThis.__samp, done: 'timeout' })); };
const okSample = S => S.appear !== null && S.first === 'finish' && S.plain === 0 && S.finish !== null;
// (1.9.4) the 128 previews of these finishes ready on page p (skin-textures 'pv')
const previews = (p, list) => p.evaluate(async L => { const T = await import('/skin-textures.js'); return L.filter(([g, f]) => T.texEntry(g, f, 'pv')?.state !== 'ready').map(([g]) => g); }, list);
const waitPreviews = async (p, list, ms) => { const t0 = Date.now(); let left = list.map(x => x[0]); while (Date.now() - t0 < ms) { left = await previews(p, list); if (!left.length) break; await p.waitForTimeout(250); } return { left, ms: Date.now() - t0 }; };
// One page's camera in front of another player, a little to their right (the gun in their hands faces it)
// One page's camera ~2 m from another player's gun, from her front-right (else front-left, her side…) where nothing stands in
// between — the map's visible meshes ray-tested from the gun to the camera on the viewer's own page (1.9.3's 3 units put the
// camera half a metre from her gas mask; a fixed spot off her side could land inside a wall: the picture then showed no gun).
// Game units ~0.17 m. Her drawn gun (else her chest) on `from`'s screen is the target; she faces root → gun.
const lookAt = async (from, at) => { const name = await at.evaluate(() => String(__infra.lab.world.localName || '').trim().toLowerCase());
  return from.evaluate(async name => { const THREE = await import('/three.module.js'), S = __infra.scene;
    const m = [...__infra.lab.lan.models.values()].find(x => String(x.pname || x.name || '').trim().toLowerCase() === name), root = m?.cs?.g || m?.g; if (!root) return { err: 'no model of ' + name };
    const r = new THREE.Vector3(), g = new THREE.Vector3(); root.updateWorldMatrix(true, true); root.getWorldPosition(r); const gun = m.cs?.gunModel;
    if (gun?.visible) gun.getWorldPosition(g); else { g.copy(r); g.y += 7.5; }
    let fx = g.x - r.x, fz = g.z - r.z, L = Math.hypot(fx, fz); if (L < .3) { const q = new THREE.Vector3(0, 0, 1).applyQuaternion(root.getWorldQuaternion(new THREE.Quaternion())); fx = q.x; fz = q.z; L = Math.hypot(fx, fz) || 1; } fx /= L; fz /= L;
    const own = new Set(); root.traverse(o => own.add(o)); const meshes = []; S.traverseVisible(o => { if (o.isMesh && !o.isSkinnedMesh && !o.isInstancedMesh && !own.has(o) && o.geometry?.attributes?.position) meshes.push(o); });
    const rc = new THREE.Raycaster(); rc.firstHitOnly = true; const d = new THREE.Vector3();
    for (const dist of [11, 15, 8]) for (const deg of [60, -60, 40, -40, 80, -80, 20, -20, 110, -110]) { const a = deg * Math.PI / 180, cx = fx * Math.cos(a) - fz * Math.sin(a), cz = fz * Math.cos(a) + fx * Math.sin(a);
      const cam = new THREE.Vector3(g.x + cx * dist, g.y + 1.2, g.z + cz * dist); d.subVectors(cam, g); const far = d.length(); d.normalize(); rc.set(g, d); rc.near = 2.2; rc.far = far;
      const hit = rc.intersectObjects(meshes, false)[0]; if (hit) continue; __infra.lab.look(cam.x, cam.z, g.x, g.y, g.z, cam.y); return { deg, dist }; }
    __infra.lab.look(g.x + fx * 11, g.z + fz * 11, g.x, g.y, g.z, g.y + 1.2); return { deg: 0, dist: 11, blocked: true }; }, name); };
const lookGround = async (p, it) => p.evaluate(g => __infra.lab.look(g.x + 6, g.z + 6, g.x, g.y + .1, g.z, g.y + 7), it);   // (~1.5 m off, from above)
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
  let dTeam = 't';
  if (KIND === 'defuse') {   // (nobody is put on a side automatically: each picks one — Bob CT for the AUG; $16,000 from each restart; the warmup until then: picks apply at once)
    await act(D, { type: 'team', team: 't' }); await act(B, { type: 'team', team: 'ct' }); await B.waitForFunction(() => __infra.lab.world.operations.game.combat?.d?.teams?.bob === 'ct', null, { timeout: 10000 }).catch(() => {});
    await act(D, { type: 'settings', rules: { start: 16000 } }); }
  // defuse: a new match — a live round at once (freeze 0) with a fresh 20 s buy time; Darja first on `team` (a CT gun from the CT side)
  // (two people: a side may be at most one ahead, so Darja can't join Bob's side while he is on it — as two friends do, Bob
  // steps to Spectator, Darja picks the gun's side, Bob takes the other; mid-match each waits for the next round: the restart)
  const liveRound = async team => { if (KIND !== 'defuse') return null; if (team && team !== dTeam) { const o = team === 't' ? 'ct' : 't';
      const sw = [await act(B, { type: 'team', team: 'spec' }), await act(D, { type: 'team', team }), await act(B, { type: 'team', team: o })]; if (sw.some(x => x?.error)) console.log('INFO side swap: ' + say(sw)); dTeam = team; await D.waitForTimeout(400); }
    const r = await act(D, { type: 'restart' }); await D.waitForFunction(() => __infra.lab.world.operations.game.combat?.d?.round?.phase === 'live', null, { timeout: 15000 }).catch(() => {}); await B.waitForFunction(() => __infra.lab.world.operations.game.combat?.d?.round?.phase === 'live', null, { timeout: 15000 }).catch(() => {}); await D.waitForTimeout(900); for (const p of [D, B]) await closeMenus(p); return r; };
  for (const p of [D, B]) await closeMenus(p);
  // the picks first (as a player sets up a loadout; in defuse in the warmup, before the live rounds)
  const KITS = Object.fromEntries(GUNS.map(g => { const fin = man.weapons[g].finishes; return [g, Object.keys(fin).find(k => fin[k].rarity === 'Covert') || Object.keys(fin)[0]]; }));
  const GL = GLM ? (GLM.finishes?.sporty_poison_frog_blue_white ? 'sporty_poison_frog_blue_white' : GLM.types?.sporty?.finishes?.[0]) : null;
  let rA = null, rZ = null; const picks = {};
  if (PARTS.has('own')) { rA = await act(B, { type: 'skin', weapon: 'aug', skin: { finish: 'cs2:' + AUG, wear: .1, seed: 321, st: true, name: 'Bobs AUG' } }); rZ = await act(B, { type: 'skin', weapon: 'zeus', skin: { finish: 'cs2:' + ZEUS, wear: .2, seed: 17, st: true, name: 'Bobs Zeus' } }); }
  // (one pick every 40 ms at most: the room takes at most 35 requests a second from a player (lan/room.mjs RATE, since 1.0.0)
  //  and answers more with 429 "Too many updates" — 35 guns and the gloves sent back to back on an idle machine were 36 in
  //  under a second, so the gloves were refused. A player in the menu picks one at a time; nothing here is retried.)
  const paced = async a => { const t0 = Date.now(), r = await act(D, a); const w = 40 - (Date.now() - t0); if (w > 0) await D.waitForTimeout(w); return r; };
  if (PARTS.has('guns')) for (const g of GUNS) picks[g] = await paced({ type: 'skin', weapon: g, skin: { finish: 'cs2:' + KITS[g], wear: .05, seed: 7 } });
  if (PARTS.has('gloves') && GL) picks.gloves = await paced({ type: 'skin', weapon: 'gloves', skin: { finish: 'cs2g:' + GL, wear: .1 } });
  for (const p of [D, B]) await closeMenus(p);
  if (PARTS.has('guns')) { const bad = Object.entries(picks).filter(([, r]) => /error|next round/i.test(say(r))); check('the host takes Darja\'s picks at once (not "applies next round")', !bad.length, say(bad.slice(0, 3)));
    const onB = await B.waitForFunction(K => Object.entries(K).every(([g, k]) => __infra.lab.world.operations.game.arena?.skins?.darja?.[g]?.finish === 'cs2:' + k), KITS, { timeout: 20000 }).then(() => true, () => false);
    const list = GUNS.map(g => [g, 'cs2:' + KITS[g]]), fB = await fight(B), wp = await waitPreviews(B, list, 15000 + GUNS.length * 1700); times.push({ step: 'Bob has the previews of Darja\'s picks', ms: wp.ms, n: GUNS.length, fight: fB });
    check(`Bob's page has Darja's ${GUNS.length} picks and their previews (128) ${fB ? 'in the fight' : 'in the warmup'} within ${(15 + GUNS.length * 1.7).toFixed(0)} s`, onB && !wp.left.length, say({ onB, ...wp, fB })); }
  const hands = p => p.evaluate(() => { const P = __infra.lab.pistol, v = P.viewInfo, U = v.skinMats[0]?.userData?.skinU, m = P.vmModules; return { id: P.current?.id, set: v.set, mode: U?.uSkMode.value, on: U?.uSkinOn.value, st: !!m?.st, txt: m?.stFace?.userData.text, name: m?.ntFace?.userData.text }; });
  const hold = async (p, id, mode3 = true) => { for (let i = 0; i < 40; i++) { if (await p.evaluate(id => { const P = __infra.lab.pistol; if (P.current?.id !== id) P.equip(id); return P.current?.id === id && P.viewInfo.authored; }, id)) break; await p.waitForTimeout(300); }
    for (let i = 0; i < 40 && mode3; i++) { if ((await hands(p)).mode === 3) break; await p.waitForTimeout(150); } };
  check('a grenade takes no skin (host refuses)', /error|no skin|cannot|unknown/i.test(say(await act(B, { type: 'skin', weapon: 'he', skin: { finish: 'fade' } }))));
  if (PARTS.has('own')) {
    check('the host accepts CS2 finishes on the AUG and the Zeus, at once', !/error|next round/i.test(say(rA)) && !/error|next round/i.test(say(rZ)), say([rA, rZ]));
    check('Bob\'s AUG and Zeus finishes reach the host\'s table', await B.waitForFunction(([a, z]) => { const S = __infra.lab.world.operations.game.arena?.skins?.bob; return S?.aug?.finish === a && S?.zeus?.finish === z; }, ['cs2:' + AUG, 'cs2:' + ZEUS], { timeout: 30000 }).then(() => true, () => false));
    await waitPreviews(D, [['aug', 'cs2:' + AUG], ['zeus', 'cs2:' + ZEUS]], 12000); await liveRound(); await lookAt(D, B); await sampleGun(D, 'bob', 'zeus');
    const buys = [await act(B, { type: 'loadout', primary: 'aug' }), await act(B, { type: 'buy', primary: 'aug' }), await act(B, { type: 'buy-zeus' })]; await closeMenus(B); await B.waitForTimeout(800);
    await hold(B, 'aug'); const hA = await hands(B), fA = await fight(B); check('Bob\'s first-person AUG is drawn from its CS2 bake (mode 3) with its name plate and no StatTrak™ module, in the fight (the gate shut, menus closed)', hA.id === 'aug' && hA.mode === 3 && !hA.st && hA.txt === undefined && hA.name === 'Bobs AUG' && fA, say([hA, fA, buys])); await B.screenshot({ path: path.join(out_dir, `bob-aug-${PRESET}.jpg`), type: 'jpeg', quality: 82 });
    await hold(B, 'zeus'); const hZ = await hands(B); check('Bob\'s first-person Zeus is drawn from its CS2 bake (mode 3), name plate, no StatTrak™ counter', hZ.id === 'zeus' && hZ.mode === 3 && !hZ.st && hZ.txt === undefined && hZ.name === 'Bobs Zeus', say(hZ));
    await lookAt(D, B); const S = await sampled(D), fD = await fight(D); times.push({ step: 'Darja sees Bob\'s Zeus', appear: S.appear, finish: S.finish, plainFrames: S.plain });
    check(`Darja, in the fight, sees Bob's Zeus in his hands wearing his finish (mode 3) from its first frame, never plain or the stand-in`, okSample(S) && fD, say({ ...S, fD })); await D.screenshot({ path: path.join(out_dir, `darja-sees-bob-zeus-${PRESET}.jpg`), type: 'jpeg', quality: 82 });
    const rd = await act(B, { type: 'drop', slot: 'zeus' }); await D.waitForTimeout(800); const gz = await groundOf(D, 'zeus', 'bob');
    check('Bob drops the Zeus: the host marks it Bob\'s, Darja\'s page has it', !!gz, say([rd, gz]));
    if (gz) { await lookGround(D, gz); const wg = await watch(D, () => groundModes(D, gz.id)); times.push({ step: 'Darja sees the dropped Zeus', ms: wg.ms });
      check('the Zeus on the ground on Darja\'s screen wears Bob\'s finish (mode 3) within 9 s, never the stand-in', !!wg.last?.includes(3) && !wg.all.includes(2), say(wg)); await D.screenshot({ path: path.join(out_dir, `darja-sees-ground-zeus-${PRESET}.jpg`), type: 'jpeg', quality: 82 });
      const rp = await act(D, { type: 'pickup', id: gz.id }); await D.waitForTimeout(1200); await hold(D, 'zeus'); const hD = await hands(D);
      check('Darja picks it up: Bob\'s finish in her hands (mode 3), no StatTrak™ display (no ERROR!)', hD.id === 'zeus' && hD.mode === 3 && !hD.st && hD.txt === undefined, say([rp, hD])); await D.screenshot({ path: path.join(out_dir, `darja-holds-bobs-zeus-${PRESET}.jpg`), type: 'jpeg', quality: 82 });
      await act(D, { type: 'drop', slot: 'zeus' }); } }
  if (PARTS.has('guns')) {
    const slots = await D.evaluate(async G => { const W = await import('/weapons-data.js'); return Object.fromEntries(G.map(g => [g, g === 'zeus' ? 'zeus' : W.weaponById(g)?.kind === 'pistol' ? 'secondary' : 'primary'])); }, GUNS);
    const teamOf = await D.evaluate(async G => { const W = await import('/weapons-data.js'); return Object.fromEntries(G.map(g => [g, W.weaponById(g)?.team || null])); }, GUNS);
    // (defuse: the T guns first, then those both sides buy, then the CT guns — one side swap)
    const rank = t => t === 't' ? 0 : t === 'ct' ? 2 : 1, ORDER = KIND === 'defuse' ? [...GUNS].sort((a, b) => rank(teamOf[a]) - rank(teamOf[b])) : GUNS;
    // (defuse: a gun outside Darja's CS2 loadout for her side — the MAG-7, Sawed-Off, G3SG1 by default — is put in it first, as a
    // player does in the loadout screen: the page's loadout store saves it and sends it to the host; deathmatch has no loadouts)
    const inLoadout = (gun, team) => D.evaluate(async ([gun, team]) => { const S = await import('/gd-loadout-store.js'), W = await import('/weapons-data.js'), cur = S.loadSlots();
      if (!W.weaponById(gun)?.kind || !W.slotRefusal(gun, team, cur)) return 'in'; const k = W.LOADOUT_KEYS.find(k => k !== 's0' && W.slotChoices(k, team).includes(gun)); return k ? (S.setSlot(team, k, gun, cur).changed ? 'put in ' + k : 'unchanged') : 'no slot'; }, [gun, team]);
    const res = [];
    for (const gun of ORDER) {
      const kit = KITS[gun], slot = slots[gun], r = [picks[gun]];
      await liveRound(teamOf[gun]); if (KIND === 'defuse' && slot !== 'zeus') { const L = await inLoadout(gun, dTeam); if (L !== 'in') { r.push(L); await D.waitForTimeout(300); } }
      await lookAt(B, D); await sampleGun(B, 'darja', gun);
      r.push(...(slot === 'zeus' ? [await act(D, { type: 'buy-zeus' })] : [await act(D, { type: 'loadout', [slot]: gun }), await act(D, { type: 'buy', [slot]: gun })])); await closeMenus(D); await closeMenus(B);
      await hold(D, gun, false); { const lv = await lookAt(B, D); if (lv?.err || lv?.blocked) console.log('INFO view of ' + gun + ': ' + say(lv)); }
      const w = await sampled(B), fB = await fight(B); times.push({ step: `Bob sees Darja's ${gun}`, kit, appear: w.appear, finish: w.finish, plainFrames: w.plain });
      const okH = okSample(w) && fB; await B.screenshot({ path: path.join(out_dir, `guns-${PRESET}-${gun}-held.jpg`), type: 'jpeg', quality: 70 });
      const rd = await act(D, { type: 'drop', slot }); await B.waitForTimeout(700); const gp = await groundOf(B, gun, 'darja'); let wg = null;
      if (gp) { await lookGround(B, gp); wg = await watch(B, () => groundModes(B, gp.id)); times.push({ step: `Bob sees the dropped ${gun}`, kit, ms: wg.ms }); await B.screenshot({ path: path.join(out_dir, `guns-${PRESET}-${gun}-ground.jpg`), type: 'jpeg', quality: 70 }); }
      const okG = !!wg?.last?.includes(3) && !wg.all.includes(2);
      res.push({ gun, kit, held: okH, heldMs: w.finish, appear: w.appear, plainFrames: w.plain, ground: okG, groundMs: wg?.ms ?? null });
      check(`${gun} (${kit}): Bob, in the fight, sees Darja's gun in its CS2 finish (mode 3) from its first frame, never plain or the stand-in; dropped, on the ground too`, okH && okG, say({ held: w, ground: wg, fB, r: r.map(x => x?.error || (typeof x === 'string' ? x : 'ok')), rd: rd?.error || 'ok' })); }
    writeFileSync(path.join(out_dir, `guns-${PRESET}-${GUNS.join('_').slice(0, 60)}.json`), JSON.stringify(res, null, 1));
    const hm = res.map(x => x.heldMs).sort((a, b) => a - b), gm = res.filter(x => x.groundMs != null).map(x => x.groundMs).sort((a, b) => a - b);
    console.log(`INFO ${res.length} guns · held: ${res.filter(x => x.held).length} in mode 3 from the first frame, plain frames ${res.reduce((a, x) => a + (x.plainFrames || 0), 0)}, finish median ${hm[hm.length >> 1]} ms, max ${hm.at(-1)} ms · ground: ${res.filter(x => x.ground).length}, median ${gm[gm.length >> 1]} ms, max ${gm.at(-1)} ms`); }
  if (PARTS.has('gloves') && GLM) {
    if (GL) { if (KIND === 'defuse' && !PARTS.has('guns')) await liveRound(); await closeMenus(D); await closeMenus(B);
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
finally { writeFileSync(path.join(out_dir, `times-${PRESET}.json`), JSON.stringify(times, null, 1)); console.log((ok === n ? 'PASS' : 'FAIL') + ': skins for every gun over LAN (' + PRESET + ', ' + KIND + ') · ' + ok + '/' + n); for (const b of browsers) await b.close().catch(() => {}); for (const a of apps) { try { a.kill(); } catch {} await new Promise(r => setTimeout(r, 2500)); try { if (a.exitCode === null && a.signalCode === null) a.kill('SIGKILL'); } catch {} } server.kill(); process.exitCode = ok === n ? 0 : 1; }
