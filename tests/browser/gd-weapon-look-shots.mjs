// 1.9.2 ITEM 15 review · weapon looks in the real game, one muted browser, the owner's imported CS2 assets (GD_ASSETS_DIR /
// GD_MAPS_DIR), solo Defuse on dust2, one bot (with none the round ends at once and you wait for the next), freeze time 0, the HUD hidden. Visual only (nothing goes through the host):
//  · first person: the R8 Revolver and the Glock-18 with CS2's colour, ORM and normal bound (fp-view.js fpPbr) → fp-r8.png, fp-glock.png
//  · world models: three AK-47s at a near / LOD1 / LOD2 screen size, plus the world Glock (CS2's mesh) and R8 near → world.png;
//    each clone's probe level and drawn triangles read back; the Low preset reaches LOD1 sooner
//  · the ejected case of a Glock shot is CS2's glock_casing model, not the brass box → casing.png
//  · viewmodel_fov 54 vs 68 → fp-vmfov54.png
//   GD_ASSETS_DIR=<assets> GD_MAPS_DIR=<maps> node tests/browser/gd-weapon-look-shots.mjs <repo-root> <out-dir>
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import { mkdtempSync, mkdirSync, existsSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root = '.', out = path.join(os.tmpdir(), 'gd-weapon-look-shots')] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const ASSETS = process.env.GD_ASSETS_DIR || path.join(root, 'user-assets'), MAPS = process.env.GD_MAPS_DIR || path.join(root, 'user-maps');
if (!existsSync(path.join(ASSETS, 'weapons', 'revolver.bin'))) { console.log('SKIP: no CS2 weapons imported (GD_ASSETS_DIR)'); process.exit(0); }
let failed = 0; const check = (name, c, d = '') => { if (!c) failed++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 500) : '')); };
let log = ''; const s = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'GDWLS1', HOST_KEY: 'k', GD_ASSETS_DIR: ASSETS, GD_MAPS_DIR: MAPS, CAMPAIGN_SAVE: path.join(mkdtempSync(path.join(os.tmpdir(), 'gdwl-')), 's.json') }, stdio: ['ignore', 'pipe', 'pipe'] });
process.on('exit', () => { try { s.kill(); } catch {} }); s.stderr.on('data', d => { log += d; });
const base = await new Promise((r, j) => { const t = setTimeout(() => j(Error('no server')), 120000); s.stdout.on('data', d => { log += d; const m = /localhost:(\d+)/.exec(String(d)); if (m) { clearTimeout(t); r('http://127.0.0.1:' + m[1]); } }); });
const b = await chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--use-angle=metal', '--mute-audio'] });
let p = null, errs = [], cons = [];
try {
  p = await b.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 }); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') cons.push(m.text().slice(0, 200)); }); p.on('dialog', d => d.accept());
  await p.addInitScript(() => { localStorage.setItem('infra-name', 'Viewer'); localStorage.setItem('infra-face-name', 'Viewer'); localStorage.setItem('infra-face', 'smile'); });
  await p.goto(base + '/', { timeout: 120000 }); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 120000 }); await p.waitForTimeout(1000);
  await p.evaluate(() => document.querySelector('[data-start=arena]').click()); await p.waitForTimeout(400); await p.selectOption('#ss-ar-kind', 'defuse'); await p.selectOption('#ss-ar-map', 'dust2'); await p.selectOption('#ss-ar-bots', '1');
  await p.evaluate(() => { const d = document.querySelector('#ss-ar-freeze')?.closest('details'); if (d) d.open = true; }); await p.fill('#ss-ar-freeze', '0').catch(e => console.log('freeze field:', e.message.slice(0, 80)));   // (freeze time 0)
  await p.evaluate(() => document.getElementById('ss-ar-solo').click());
  await p.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), null, { timeout: 120000 }); await p.waitForTimeout(1500);   // (no Escape: it would close the side picker and leave you spectating)
  await p.evaluate(async () => (await import('/gd-preset.js')).setGdPresetNow('Medium', true));   // (the Medium preset)
  console.log('join', await p.evaluate(async () => { const r = []; for (const team of ['ct', 't']) { try { r.push(team + ' ' + String(await __infra.lab.lan.act({ type: 'arena', action: { type: 'team', team } }))); } catch (e) { r.push(team + ' ERR ' + e.message); } if (__infra.lab.world.operations.game.combat?.d?.teams?.viewer && __infra.lab.world.operations.game.combat.d.teams.viewer !== 'spec') break; } return r.join(' | '); })); await p.waitForTimeout(4000);   // (a solo Defuse with a bot can start you spectating: join a side)
  await p.waitForFunction(() => { const d = __infra.lab.world.operations.game.combat?.d; return d?.teams?.viewer && d.teams.viewer !== 'spec' && d.round?.phase === 'live'; }, null, { timeout: 240000, polling: 1000 }); await p.waitForTimeout(3000); await p.keyboard.press('Escape'); await p.waitForTimeout(500);   // (the side picker closed once a side is joined)   // (a side joined mid-round plays from the next: the bot's round runs out first)
  await p.screenshot({ path: path.join(out, 'start.png') });
  check('the CS2 map is loaded (server log: a file map)', /"file":true|dust2\.bsp|tris/i.test(log), (log.match(/.{0,80}(file|tris).{0,80}/i) || [''])[0]);
  await p.evaluate(async () => { const F = await import('/fp-view.js'); await F.fpSetsReady?.(); document.querySelectorAll('#gd-hud,#ar-top,#ar-alive,#ar-money,#ar-feed,#gd-wp,#gd-radar,#gd-x,#game-notifications').forEach(e => e && (e.style.visibility = 'hidden')); });
  const hold = id => p.evaluate(async id => { const P = __infra.lab.pistol, w = (await import('/weapons-data.js')).weaponById(id), { arenaArsenalOf } = await import('/combat-logic.js'), game = () => __infra.lab.world.operations.game;
    { const LS = await import('/gd-loadout-store.js'), WD = await import('/weapons-data.js'), team = __infra.lab.world.operations.game.combat?.d?.teams?.viewer || 't';   // (the R8 shares the Deagle's slot, CS2's way: put it in your loadout first)
      if (!LS.slotOf?.(team, id)) { const k = WD.LOADOUT_KEYS.find(k => WD.slotChoices(k, team).includes(id)); if (k) LS.setSlot(team, k, id); await new Promise(r => setTimeout(r, 600)); } }
    let said = ''; try { said = JSON.stringify(await __infra.lab.lan.act({ type: 'arena', action: w.kind === 'pistol' ? { type: 'loadout', secondary: id } : { type: 'loadout', primary: id } })); } catch (e) { said = 'ERR ' + e.message; }
    for (let i = 0; i < 40 && !arenaArsenalOf(game(), 'viewer').includes(id); i++) await new Promise(r => setTimeout(r, 100));
    P.equip(null); await new Promise(r => setTimeout(r, 60)); P.equip(id); for (let i = 0; i < 60 && P.current?.id !== id; i++) await new Promise(r => setTimeout(r, 100));
    __infra.lab.rotation?.set?.(0, 0, 0); let m = null; for (let i = 0; i < 40; i++) { await new Promise(r => setTimeout(r, 250)); m = null; __infra.camera.traverse(o => { for (const x of [].concat(o.material || [])) if (x.name === 'cs2_weapon' && o.visible) m = x; }); if (i > 10 && (m?.map?.image?.width || 0) >= 1024) break; }   // (a carried set's pictures grow from standby to full: fp-view.js residency)
    const sz = t => t?.image ? `${t.image.width}x${t.image.height}` : null; return { said, cur: P.current?.id, map: sz(m?.map), orm: sz(m?.roughnessMap), ao: !!m?.aoMap && m.aoMap === m.roughnessMap, normal: sz(m?.normalMap) }; }, id);
  await p.screenshot({ path: path.join(out, 'ready.png') });
  console.log('alive', await p.evaluate(() => { const G = __infra.lab.world.operations.game, d = G.combat?.d; return JSON.stringify({ teams: d?.teams, round: d?.round, phase: d?.phase }).slice(0, 300); }));
  const r8 = await hold('revolver'); await p.screenshot({ path: path.join(out, 'fp-r8.png') });
  check('first person R8: CS2\'s colour, ORM (rough / metal / AO) and normal bound', r8.cur === 'revolver' && r8.map && r8.orm && r8.ao && r8.normal, JSON.stringify(r8));
  const gl = await hold('pistol'); await p.screenshot({ path: path.join(out, 'fp-glock.png') });
  check('first person Glock-18: CS2\'s colour (not 16 px), ORM and normal bound', gl.cur === 'pistol' && gl.map && !/^16x/.test(gl.map) && gl.orm && gl.normal, JSON.stringify(gl));
  await p.evaluate(async () => { (await import('/gd-console.js')).runCommand('viewmodel_fov 54', { practice: false }); }); await p.waitForTimeout(500); await p.screenshot({ path: path.join(out, 'fp-vmfov54.png') });
  const vf = await p.evaluate(async () => { const W = await import('/weapons-data.js'), v = W.vmVfov(); (await import('/gd-console.js')).runCommand('viewmodel_fov 68', { practice: false }); return [v, W.vmVfov()]; });
  check('viewmodel_fov 54 then 68 in a match: the view model\'s angle follows', vf[0] < vf[1] && Math.abs(vf[1] - 53.66) < .1, vf.map(x => x.toFixed(2)).join(' → '));
  // world models in front of the camera, at chosen screen sizes (userData.gd: a match draws only the top-level objects lab.js gdKeep keeps)
  const world = await p.evaluate(async () => { const THREE = await import('/three.module.js'), WM = await import('/weapon-models.js'), L = await import('/gd-weapon-lod.js');
    for (let i = 0; i < 300 && L.lodsPending(); i++) await new Promise(r => setTimeout(r, 100));
    const R = __infra.renderer, seen = new Map(), orig = R.render; R.render = function (sc, c) { if (c === __infra.camera) seen.set(sc, (seen.get(sc) || 0) + 1); return orig.apply(this, arguments); };
    for (let i = 0; i < 5; i++) await new Promise(r => requestAnimationFrame(r)); R.render = orig;
    const drawn = [...seen.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];   // (the scene the game draws with its camera: in a match the arena's own)
    const cam = __infra.camera, scene = drawn || __infra.scene; globalThis.__reviewScene = { same: scene === __infra.scene, n: seen.size, kids: scene.children.length, camIn: (() => { let o = cam; while (o.parent) o = o.parent; return o === scene; })(), camPos: cam.position.toArray().map(v => +v.toFixed(1)), camWorld: new THREE.Vector3().setFromMatrixPosition(cam.matrixWorld).toArray().map(v => +v.toFixed(1)), autoUpd: scene.matrixWorldAutoUpdate }; cam.updateMatrixWorld(true); const fw = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.getWorldQuaternion(new THREE.Quaternion())), rt = new THREE.Vector3(1, 0, 0).applyQuaternion(cam.getWorldQuaternion(new THREE.Quaternion())), up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.getWorldQuaternion(new THREE.Quaternion()));
    const t = Math.tan(cam.fov * Math.PI / 360) / (cam.zoom || 1), made = [];
    const put = (id, f, x, y) => { const g = WM.weaponModel(id, 1), pr = g.children.find(c => c.name === 'gd_lod'), r = pr ? pr.r : 3, d = r / (f * t); g.position.copy(cam.position).addScaledVector(fw, d).addScaledVector(rt, x * d * t).addScaledVector(up, y * d * t); g.rotation.set(0, Math.atan2(-fw.x, -fw.z) + Math.PI / 2, 0); g.userData.review = true; g.userData.gd = true; scene.add(g); g.updateMatrixWorld(true); made.push({ id, f, g, pr, d }); };
    put('ak', .3, -.55, -.1); put('ak', .07, .1, -.2); put('ak', .025, .45, -.2); put('pistol', .25, -.2, .45); put('revolver', .25, .25, .45);
    const f0 = __infra.renderer.info.render.frame; for (let i = 0; i < 20; i++) await new Promise(r => requestAnimationFrame(r)); const frames = __infra.renderer.info.render.frame - f0;
    const tri = g => { let n = 0; g.traverse(o => { if (o.isMesh && o.visible) n += o.geometry.index ? o.geometry.index.count / 3 : o.geometry.attributes.position.count / 3; }); return n; };
    const rows = made.map(m => ({ id: m.id, f: m.f, probe: !!m.pr, level: m.pr?.level ?? -1, tris: tri(m.g), d: +m.d.toFixed(1), scr: (() => { const v = new THREE.Vector3().setFromMatrixPosition(m.g.matrixWorld).project(cam); return [+v.x.toFixed(2), +v.y.toFixed(2), +v.z.toFixed(3)]; })(), vis: m.g.visible, layers: m.g.layers.mask }));
    globalThis.__review = made; return { rows, pending: L.lodsPending(), bias: L.presetBias(), frames, team: __infra.lab.world?.operations?.game?.combat?.d?.teams?.Viewer ?? null, camLayers: cam.layers.mask, paused: document.hidden, scene: globalThis.__reviewScene }; });
  await p.screenshot({ path: path.join(out, 'world.png') });
  const [a0, a1, a2, gw, rw] = world.rows;
  check('world AK-47s: full detail near, LOD1 and LOD2 farther, fewer triangles each', a0.probe && a0.level === 0 && a1.level === 1 && a2.level === 2 && a0.tris > a1.tris && a1.tris > a2.tris, JSON.stringify(world));
  check('world Glock-18 near: CS2\'s mesh (15 263 triangles)', gw.tris === 15263, gw.tris);
  check('world R8 near: full detail', rw.level === 0 && rw.tris > 20000, rw.tris);
  const low = await p.evaluate(async () => { const P = await import('/gd-preset.js'), L = await import('/gd-weapon-lod.js'), THREE = await import('/three.module.js'), cam = __infra.camera, m = __review[0]; const t = Math.tan(cam.fov * Math.PI / 360);
    // the near AK moved to a screen size of 0.15: Medium keeps full detail, Low (× 1.6) draws LOD1
    const dir = m.g.position.clone().sub(cam.position).normalize(); m.g.position.copy(cam.position).addScaledVector(dir, m.pr.r / (.15 * t)); const lv = [];
    for (const name of ['Medium', 'Low', 'Medium']) { P.setGdPresetNow(name, true); for (let i = 0; i < 6; i++) await new Promise(r => requestAnimationFrame(r)); lv.push(name + ' ' + m.pr.level); }
    return lv; });
  check('Low reaches LOD1 sooner than Medium (the same AK at a screen size of 0.15)', low[0] === 'Medium 0' && low[1] === 'Low 1' && low[2] === 'Medium 0', low.join(' · '));
  await p.evaluate(() => { for (const m of __review) m.g.removeFromParent(); });
  // a Glock shot looking up: the case is CS2's glock_casing
  await p.evaluate(() => __infra.lab.rotation?.set?.(.9, 0, 0)); await p.waitForTimeout(600);
  const cas = await p.evaluate(async () => { const X = globalThis.__gdGunFx, P = __infra.lab.pistol; const loaded = (X?.casings || []).map(c => c.userData.casing.split('/').pop());
    P.fire?.(); P.trigger?.(true); for (let i = 0; i < 4; i++) await new Promise(r => requestAnimationFrame(r)); P.trigger?.(false);
    for (let i = 0; i < 6; i++) await new Promise(r => requestAnimationFrame(r));
    return { loaded, vis: (X?.casings || []).filter(c => c.visible).map(c => c.userData.casing.split('/').pop()), box: !!X?.shells.visible, shells: X?.counts.shells }; });
  await p.screenshot({ path: path.join(out, 'casing.png') });
  check('a Glock shot ejects CS2\'s glock_casing model, no brass box', cas.loaded.length === 3 && cas.vis.includes('glock_casing.vmdl') && !cas.box, JSON.stringify(cas));
  check('no page errors', !errs.length, errs.slice(0, 3).join(' | '));
} catch (e) { check('ran to the end', false, e.stack || e.message); try { await p?.screenshot({ path: path.join(out, 'failed.png') }); console.log('state', await p?.evaluate(() => ({ load: document.getElementById('ar-load')?.hidden, z: __infra.camera.position.z, inArena: __infra.lab.arenaScene?.inArena?.(__infra.camera.position.z), screen: document.querySelector('.screen:not([hidden])')?.id || null }))); } catch {} console.log('page errors', errs.slice(0, 5), 'console', cons.slice(-12)); console.log('server log tail', log.slice(-800)); }
finally { await b.close(); s.kill(); console.log(failed ? `FAIL: ${failed}` : 'PASS: weapon look shots'); process.exitCode = failed ? 1 : 0; }
