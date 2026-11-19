// CS2 finishes in hand on a deathmatch map, with the app's imported assets (GD_ASSETS_DIR, GD_MAPS_DIR) — 1.9.2's "no skins
// added": Darja hosts Deathmatch on Freight Yard (no bots), alive, every menu closed — the case where the skin gate never
// opened, so a CS2 finish she equipped was never fetched and her gun showed its built-in stand-in until she died. This
// check never forces the gate (setSkinGate) open.
// Per gun (AK Nouveau Rouge and Cobra/Redline, AWP, M4A1-S, Glock, Deagle, USP-S, the Karambit Fade): the finish equipped and
// the gun held with the menus closed; its first-person material draws the CS2 bake (mode 3, its pictures on the GPU)
// within 6 s, and its _paint.jpg was requested. A frame sheet of every gun in hand (sheet-<preset>.jpg).
// Then (guest=1, the default) Bob joins: alive in deathmatch, menus closed, no quiet moment, he sees Darja's AK in its CS2
// finish on her world model within seconds (the pictures of a gun on screen trickle in; never the built-in stand-in
// meanwhile), then the AK she drops, then her Tec-9 and the dropped Tec-9 (CS2's own mesh: tools/cs2-fp/weapon_pbr.mjs), then her CS2
// gloves on her agent (1.9.3: an agent on screen trickles its gloves as a shown gun its finish). No page errors, no shader errors.
//   GD_ASSETS_DIR=… GD_MAPS_DIR=… node tests/browser/gd-skins-in-hand.mjs <repo-root> <out-dir> [preset=Medium] [guns=all|ak] [guest=1]
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root = '.', out = path.join(os.tmpdir(), 'gd-skins-in-hand'), ...rest] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const opt = Object.fromEntries(rest.map(a => a.split('='))), PRESET = opt.preset || 'Medium', GUEST = opt.guest !== '0';
const APP = path.join(os.homedir(), 'Library/Application Support/Global Defensive'), ASSETS = process.env.GD_ASSETS_DIR || path.join(APP, 'assets'), MAPS = process.env.GD_MAPS_DIR || path.join(APP, 'maps');
const man = (() => { try { return JSON.parse(readFileSync(path.join(ASSETS, 'skins', 'skins.json'), 'utf8')); } catch { return null; } })();
if (!man?.weapons?.ak) { console.log('SKIP: no CS2 finishes imported in ' + ASSETS); process.exit(0); }
const pick = (w, ...want) => { const f = man.weapons[w]?.finishes || {}; return want.find(k => f[k]) || Object.keys(f)[0] || null; };
let GUNS = [['ak', pick('ak', 'hye_ak47_nouveau')], ['ak', pick('ak', 'cu_ak47_cobra')], ['sniper', pick('sniper', 'cu_awp_cobra', 'cu_awp_asimov')], ['m4s', pick('m4s', 'cu_m4a1s_printstream')],
  ['pistol', pick('pistol', 'glock_ghost_protocol_red')], ['deagle', pick('deagle', 'cu_deag_printstream')], ['usps', pick('usps', 'cu_usp_kill_confirmed')]].filter(g => g[1]).map(([w, k]) => [w, 'cs2:' + k]);
const KF = man.knives?.aa_fade?.models?.karambit ? 'aa_fade' : Object.keys(man.knives || {}).find(f => man.knives[f].models?.karambit);
if (KF) GUNS.push(['karambit', 'cs2k:' + KF]);
if (opt.guns && opt.guns !== 'all') GUNS = GUNS.filter(g => opt.guns.split(',').includes(g[0]));
const server = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'GDSKH1', HOST_KEY: 'k', GD_DATA_DIR: mkdtempSync(path.join(os.tmpdir(), 'gd-skh-')), GD_ASSETS_DIR: ASSETS, GD_MAPS_DIR: MAPS }, stdio: ['ignore', 'pipe', 'pipe'] });
process.on('exit', () => { try { server.kill(); } catch {} });
const base = await new Promise(r => server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) r('http://127.0.0.1:' + m[1]); }));
const browsers = [], launch = () => chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--mute-audio', '--use-angle=metal'] });
let ok = 0, n = 0; const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 400) : '')); }; const errs = [], shaderErr = [];
async function open(who) { const bw = await launch(); browsers.push(bw); const p = await (await bw.newContext({ viewport: { width: 1100, height: 650 } })).newPage(); p.on('pageerror', e => errs.push(who + ': ' + e.message)); p.on('dialog', d => d.accept());
  p.on('console', m => { const t = m.text(); if (/Shader Error|ERROR: 0:|VALIDATE_STATUS/i.test(t)) shaderErr.push(who + ': ' + t.slice(0, 300)); });
  await p.addInitScript(([n, pr]) => { globalThis.__skinUrls = []; try { new PerformanceObserver(l => { for (const e of l.getEntries()) if (/_paint(2k)?\.jpg/.test(e.name)) __skinUrls.push(e.name); }).observe({ type: 'resource', buffered: true }); } catch {} /* (our own record of the paint requests: multiplayer.js clears the resource timings past 200 entries) */ localStorage.setItem('infra-face', 'smile'); localStorage.setItem('infra-name', n); localStorage.setItem('infra-face-name', n); localStorage.setItem('infra-player-preferences', JSON.stringify({ graphics: pr })); }, [who, PRESET]);
  await p.goto(base + '/', { waitUntil: 'domcontentloaded', timeout: 120000 }); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 60000 }); await p.waitForTimeout(1200); return p; }
const act = (p, a) => p.evaluate(a => __infra.lab.lan.act({ type: 'arena', action: a }).then(r => JSON.stringify(r) ?? '', e => 'ERR ' + e.message), a);
const closeMenus = p => p.evaluate(() => { const U = __infra.lab.arenaUI; U.buy?.(false); U.teamMenu?.(false); return !!U.open; });
const sheet = [];
try {
  const D = await open('Darja');
  await D.evaluate(() => document.querySelector('[data-start=arena]').click()); await D.waitForTimeout(400); await D.selectOption('#ss-ar-kind', 'dm'); await D.waitForTimeout(200); await D.selectOption('#ss-ar-map', 'yard'); await D.selectOption('#ss-ar-bots', '0');
  await D.evaluate(() => document.getElementById('ss-ar-host').click());
  await D.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), null, { timeout: 300000 }); await D.waitForTimeout(2500);
  if (await D.evaluate(() => { const e = document.getElementById('start-screen'); return !!e && !e.hidden; })) await D.keyboard.press('Escape');
  check('Deathmatch on Freight Yard (a map without bomb sites: no rounds, the old gate shut while alive)', await D.evaluate(() => __infra.lab.world.operations.game.arena?.map === 'yard' && !__infra.lab.world.operations.game.combat?.d?.round));
  for (const [id, finish] of GUNS) {
    const W = id === 'karambit' ? null : await D.evaluate(async id => (await import('/weapons-data.js')).weaponById(id)?.kind, id);
    const slot = W === 'pistol' ? 'secondary' : 'primary';
    // (the gun bought first and the buy menu closed, THEN the finish equipped: no quiet moment loads it — your own hand must)
    const r = id === 'karambit' ? [await act(D, { type: 'knife', knife: 'karambit' })] : [await act(D, { type: 'loadout', [slot]: id }), await act(D, { type: 'buy', [slot]: id })];
    await D.waitForTimeout(300); await closeMenus(D); await D.waitForTimeout(200);
    r.push(await act(D, { type: 'skin', weapon: id === 'karambit' ? 'knife' : id, skin: { finish, wear: .01, seed: 1 } })); const menuOpen = await closeMenus(D);
    const res = await D.evaluate(async id => {
      const P = __infra.lab.pistol, R = await import('/skin-render.js'), F = await import('/fp-view.js'); P.equip(null); await new Promise(r => setTimeout(r, 80)); P.equip(id);
      for (let i = 0; i < 80 && !(P.current?.id === id && P.viewInfo?.authored); i++) await new Promise(r => setTimeout(r, 100));
      const t0 = performance.now(); let I = null;
      for (let i = 0; i < 60; i++) { const f = F.fpFor?.(id, P.viewInfo?.set), m = f?.weaponMats?.[0]; I = m && R.skinInfo(m); if (I?.U.uSkMode.value === 3) break; await new Promise(r => setTimeout(r, 100)); }
      const paint = I?.U.uSkPaint.value, gl = paint && __infra.renderer.properties.get(paint).__webglTexture;
      const urls = globalThis.__skinUrls.map(u => u.split('/skins/')[1].replace(/\?.*/, ''));
      return { cur: P.current?.id, mode: I?.U.uSkMode.value, tex: I?.tex?.key + ':' + I?.tex?.state, size: paint?.image?.width || 0, gpu: !!gl, ms: Math.round(performance.now() - t0), urls, open: !!__infra.lab.arenaUI.open, fight: (await import('/skin-textures.js')).skinGateOpen() === false };
    }, id);
    await D.waitForTimeout(700);
    const kit = finish.split(':')[1], files = id === 'karambit' ? man.knives[kit].models.karambit : man.weapons[id].finishes[kit], file = files.paint;   // (or its 2048 paint2k where the import made one and the preset reaches it: skin-textures fp2k)
    check(`${id} ${finish}: drawn from its CS2 bake in first person (mode 3, on the GPU) within 6 s, menus closed, alive, the gate shut`, res.cur === id && res.mode === 3 && res.gpu && !res.open && res.fight && !menuOpen, JSON.stringify({ ...res, urls: undefined, r }));
    check(`${id} ${finish}: its paint was requested (${file})`, res.urls.includes(file) || (!!files.paint2k && res.urls.includes(files.paint2k)), res.urls.slice(-3).join(' '));
    const shot = path.join(out, `hand-${PRESET}-${id}-${kit}.jpg`); await D.screenshot({ path: shot, type: 'jpeg', quality: 82 }); sheet.push([`${id} · ${finish} · mode ${res.mode} · ${res.size}px · ${res.ms} ms`, shot]);
  }
  // Your own CS2 gloves in first person, equipped with the menus closed, alive (1.9.2 verify: glove-assets.js waited for the
  // gates — default gloves for good on a deathmatch map): worn within 6 s, the gate shut.
  const GLM = (() => { try { return JSON.parse(readFileSync(path.join(ASSETS, 'gloves', 'gloves.json'), 'utf8')); } catch { return null; } })();
  for (const ty of GLM ? ['sporty', 'specialist', 'slick'].filter(t => GLM.types?.[t]?.finishes?.length) : []) {
    const kit = GLM.types[ty].finishes[0], gun = 'pistol';
    await act(D, { type: 'loadout', secondary: gun }); await closeMenus(D); const r = await act(D, { type: 'skin', weapon: 'gloves', skin: { finish: 'cs2g:' + kit, wear: .1 } }); const menuOpen = await closeMenus(D);
    const res = await D.evaluate(async ({ gun, kit }) => { const P = __infra.lab.pistol, F = await import('/fp-view.js'), ST = await import('/skin-textures.js'); P.equip(null); await new Promise(r => setTimeout(r, 80)); P.equip(gun);
      for (let i = 0; i < 80 && !(P.current?.id === gun && P.viewInfo?.authored); i++) await new Promise(r => setTimeout(r, 100));
      const t0 = performance.now(); let w = null, k = null; for (let i = 0; i < 60; i++) { w = F.fpFor(gun, P.viewInfo.set)?.worn; k = [...(w?.types?.values() || [])].find(g => g.visible)?.children.find(o => o.userData.glovePart === 'glove')?.material?.userData?.kit; if (w?.shows === 'glove' && k === kit) break; await new Promise(r => setTimeout(r, 100)); }
      return { shows: w?.shows || null, kit: k || null, ms: Math.round(performance.now() - t0), fight: ST.skinGateOpen() === false, open: !!__infra.lab.arenaUI.open }; }, { gun, kit });
    check(`your own ${ty} gloves (${kit}) in first person: worn within 6 s, menus closed, alive, the gate shut`, res.shows === 'glove' && res.kit === kit && res.fight && !res.open && !menuOpen, JSON.stringify({ ...res, r }));
    const shot = path.join(out, `gloves-${PRESET}-${ty}.jpg`); await D.screenshot({ path: shot, type: 'jpeg', quality: 82 }); sheet.push([`gloves · ${ty} · ${kit} · ${res.shows} · ${res.ms} ms`, shot]); }
  if (GUEST) {
    const code = await D.evaluate(() => __infra.lab.lan.roomCode), B = await open('Bob');
    await B.evaluate(() => document.querySelector('[data-start=join]').click()); await B.waitForSelector('#ss-code'); await B.fill('#ss-jname', 'Bob'); await B.fill('#ss-code', code); await B.evaluate(() => document.getElementById('ss-join').click());
    await B.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), null, { timeout: 300000 }); await B.waitForTimeout(3000);
    if (await B.evaluate(() => { const e = document.getElementById('start-screen'); return !!e && !e.hidden; })) await B.keyboard.press('Escape');
    const AK = 'cs2:' + pick('ak', 'hye_ak47_nouveau');
    await act(D, { type: 'loadout', primary: 'ak' }); await act(D, { type: 'buy', primary: 'ak' }); await act(D, { type: 'skin', weapon: 'ak', skin: { finish: AK, wear: .01, seed: 1 } }); await closeMenus(D); await D.evaluate(() => __infra.lab.pistol.equip('ak')); await closeMenus(B);
    check('Bob\'s page has Darja\'s AK finish from the host', await B.waitForFunction(f => __infra.lab.world.operations.game.arena?.skins?.darja?.ak?.finish === f, AK, { timeout: 20000 }).then(() => true, () => false));
    const lookAt = async () => { const dp = await D.evaluate(() => { const c = __infra.camera.position, d = __infra.camera.getWorldDirection(c.clone()); return { x: c.x, y: c.y, z: c.z, dx: d.x, dz: d.z }; });   // (in front of her, a little to her right: the gun in her hands faces Bob)
      await B.evaluate(b => { const L = Math.hypot(b.dx, b.dz) || 1, fx = b.dx / L, fz = b.dz / L; __infra.lab.look(b.x + fx * 3 - fz * 1.6, b.z + fz * 3 + fx * 1.6, b.x + fx * .4 - fz * .2, b.y - .75, b.z + fz * .4 + fx * .2, b.y - .3); }, dp); };
    const seen = () => B.evaluate(() => { const m = [...__infra.lab.lan.models.values()].find(x => /darja/i.test(x.name || x.pname || '')); if (!m?.cs) return null; const modes = []; m.cs.g.traverse(o => { if (o.isMesh) for (const x of [].concat(o.material)) { const U = x?.userData?.skinU; if (U?.uSkinOn.value) modes.push(U.uSkMode.value); } }); return modes; });
    const groundModes = gid => B.evaluate(gid => { const modes = []; __infra.scene.traverse(o => { if (o.userData?.ground && o.userData.gid === gid) o.traverse(c => { if (c.isMesh) for (const x of [].concat(c.material)) { const U = x?.userData?.skinU; if (U?.uSkinOn.value) modes.push(U.uSkMode.value); } }); }); return modes; }, gid);
    const bobFight = () => B.evaluate(async () => (await import('/skin-textures.js')).skinGateOpen() === false && !__infra.lab.arenaUI.open);
    // (1.9.2 verify: before, Bob saw the built-in stand-in — a different-looking finish — until a quiet moment, which on a
    // deathmatch map, alive and out of menus, never came. Now: the gun's own look for a moment, then the finish trickles in.)
    const watch = async (get, ms = 9000) => { const all = new Set(); let last = null; const t0 = Date.now(); while (Date.now() - t0 < ms) { last = await get(); for (const m of last || []) all.add(m); if (last?.includes(3)) break; await B.waitForTimeout(150); } return { last, all: [...all], ms: Date.now() - t0 }; };
    const guestSees = async (gun, label) => {
      await lookAt(); const w = await watch(seen), fight = await bobFight();
      check(`alive in deathmatch, menus closed, no quiet moment: Bob sees Darja's ${label} in its CS2 finish (mode 3) within 9 s, never the stand-in (mode 2) meanwhile`, !!w.last?.includes(3) && !w.all.includes(2) && fight, JSON.stringify({ ...w, fight }));
      const s1 = path.join(out, `guest-${PRESET}-sees-host-${gun}.jpg`); await B.screenshot({ path: s1, type: 'jpeg', quality: 82 }); sheet.push([`Bob sees Darja's ${label} (world model, no quiet moment) · ${w.ms} ms`, s1]); };
    const guestGround = async (gun, slot, label) => {
      const dr = await act(D, { type: 'drop', slot }); await B.waitForTimeout(800);
      const gp = await B.evaluate(gun => { const it = __infra.lab.world.operations.game.combat?.ground?.find(x => x.item === gun && x.own === 'darja'); return it ? { x: it.x, y: it.y || 0, z: it.z, id: it.id } : null; }, gun);
      check(`Darja drops the ${label}: Bob's page has it on the ground, hers`, !!gp, dr); if (!gp) return;
      await B.evaluate(g => __infra.lab.look(g.x + 1.1, g.z + 1.1, g.x, g.y + .1, g.z, g.y + 1.5), gp); const w = await watch(() => groundModes(gp.id)), fight = await bobFight();
      check(`the dropped ${label} on Bob's screen wears Darja's CS2 finish (mode 3) with no quiet moment`, !!w.last?.includes(3) && !w.all.includes(2) && fight, JSON.stringify({ ...w, fight }));
      const s2 = path.join(out, `guest-${PRESET}-ground-${gun}.jpg`); await B.screenshot({ path: s2, type: 'jpeg', quality: 82 }); sheet.push([`Bob sees the dropped ${label} · ${w.ms} ms`, s2]); };
    await guestSees('ak', 'AK'); await guestGround('ak', 'primary', 'AK');
    // The Tec-9: its world model was the zip's (its own UVs: no CS2 finish could go on it — the stand-in for good) until
    // tools/cs2-fp/weapon_pbr.mjs MODELS swapped in CS2's own mesh.
    const T9 = pick('tec9', 'gs_tec9_decimator');
    if (T9) { await act(D, { type: 'loadout', secondary: 'tec9' }); await act(D, { type: 'buy', secondary: 'tec9' }); await act(D, { type: 'skin', weapon: 'tec9', skin: { finish: 'cs2:' + T9, wear: .01, seed: 1 } }); await closeMenus(D); await D.evaluate(() => __infra.lab.pistol.equip('tec9')); await D.waitForTimeout(600);
      check('the Tec-9\'s world model is CS2\'s own mesh (its UVs take the CS2 bakes)', await B.evaluate(async () => (await import('/weapon-models.js')).worldUv('tec9') === 'cs2flip'));
      await guestSees('tec9', 'Tec-9 (' + T9 + ')'); await guestGround('tec9', 'secondary', 'Tec-9'); }
    // (1.9.3) Darja's CS2 gloves on her agent, on Bob's screen: f492f4d trickled guns but not gloves — Bob saw her in the
    // agent's own black gloves at 2 / 8 / 20 s though his page had her record. Now an agent on screen trickles its gloves too.
    const GL = GLM && (GLM.finishes?.sporty_poison_frog_blue_white ? 'sporty_poison_frog_blue_white' : GLM.types?.sporty?.finishes?.[0]);
    if (GL) { await act(D, { type: 'skin', weapon: 'gloves', skin: { finish: 'cs2g:' + GL, wear: .1 } }); await closeMenus(D); await closeMenus(B);
      check('Bob\'s page has Darja\'s gloves from the host', await B.waitForFunction(f => __infra.lab.world.operations.game.arena?.skins?.darja?.gloves?.finish === f, 'cs2g:' + GL, { timeout: 20000 }).then(() => true, () => false));
      const t0 = Date.now(), gseen = () => B.evaluate(kit => { const m = [...__infra.lab.lan.models.values()].find(x => /darja/i.test(x.name || x.pname || '')); if (!m?.cs?.gloveMeshes) return null; let vis = null; for (const l of m.cs.gloveMeshes.values()) if (l.some(o => o.visible)) vis = l;
        const mat = vis?.[0]?.material; return { shows: vis ? 'mesh' : 'agent', kit: /cs2g_tp_(.*)/.exec(mat?.name || '')?.[1] || null, w: mat?.map?.image?.width || 0 }; }, GL);
      let last = null, at = null; const marks = []; await lookAt();
      while (Date.now() - t0 < 20500) { last = await gseen(); if (at === null && last?.shows === 'mesh' && last.kit === GL && last.w > 1) at = Date.now() - t0; for (const s of [2000, 8000, 20000]) if (Date.now() - t0 >= s && marks.length < [2000, 8000, 20000].indexOf(s) + 1) marks.push(s / 1000 + 's:' + JSON.stringify(last)); if (at !== null && Date.now() - t0 > 8000) break; await B.waitForTimeout(200); }
      check(`alive in deathmatch, menus closed, no quiet moment: Bob sees Darja's CS2 gloves (${GL}) on her agent, their own pictures, within 12 s`, at !== null && at <= 12000 && await bobFight(), JSON.stringify({ at, marks, last }));
      const s3 = path.join(out, `guest-${PRESET}-sees-host-gloves.jpg`); await B.screenshot({ path: s3, type: 'jpeg', quality: 82 }); sheet.push([`Bob sees Darja's gloves ${GL} · ${at} ms`, s3]); }
  }
  check('no page errors, no shader errors', !errs.length && !shaderErr.length, [...errs, ...shaderErr].slice(0, 4).join(' | '));
  // The frame sheet: every shot with its caption, one picture.
  const html = '<body style="margin:0;background:#111;color:#ddd;font:13px sans-serif;display:grid;grid-template-columns:repeat(3,1fr);gap:4px;width:1650px">' + sheet.map(([t, f]) => `<figure style="margin:0"><img style="width:100%" src="data:image/jpeg;base64,${readFileSync(f).toString('base64')}"><figcaption>${t}</figcaption></figure>`).join('') + '</body>';
  const sp = await (await browsers[0].newContext({ viewport: { width: 1650, height: 400 } })).newPage(); await sp.setContent(html); await sp.waitForTimeout(300); await sp.screenshot({ path: path.join(out, `sheet-${PRESET}.jpg`), type: 'jpeg', quality: 80, fullPage: true });
  writeFileSync(path.join(out, `sheet-${PRESET}.txt`), sheet.map(s => s[0]).join('\n') + '\n');
} finally { console.log((ok === n ? 'PASS' : 'FAIL') + ': CS2 finishes in hand (' + PRESET + ') · ' + ok + '/' + n); for (const b of browsers) await b.close(); server.kill(); process.exitCode = ok === n ? 0 : 1; }
