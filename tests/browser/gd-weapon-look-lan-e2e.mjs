// 1.9.2 ITEM 15 over LAN (two muted browsers, Deathmatch, no bots): Darja hosts, Bob joins; both with the owner's imported CS2
// assets (GD_ASSETS_DIR / GD_MAPS_DIR). Checks what each sees:
//  · Bob's own Glock-18 (first person): CS2's colour (not the 16 px placeholder), an ORM and a normal map bound (fp-view.js fpPbr);
//  · Darja sees Bob's gun with an LOD probe: full detail from 2 m, LOD1 / LOD2 as she backs off to 10 m and 30 m (gd-weapon-lod.js);
//  · the Glock in Bob's hands on Darja's screen is CS2's own mesh (≤ 15 263 triangles at full detail);
//  · gd-gunfx has CS2's three casing models loaded, and a shot of Bob's draws a casing model on Darja's screen, not the brass box.
// Visual only: nothing here goes through the host. UNRUN in 1.9.2 stage 4 (the owner runs every LAN e2e after stage 5).
//   GD_ASSETS_DIR=<assets> GD_MAPS_DIR=<maps> node tests/browser/gd-weapon-look-lan-e2e.mjs <repo-root> <out-dir>
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import { mkdtempSync, mkdirSync, existsSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root = '.', out_dir = path.join(os.tmpdir(), 'gd-weapon-look')] = process.argv.slice(2); mkdirSync(out_dir, { recursive: true });
const ASSETS = process.env.GD_ASSETS_DIR || path.join(root, 'user-assets'), MAPS = process.env.GD_MAPS_DIR || path.join(root, 'user-maps');
if (!existsSync(path.join(ASSETS, 'weapons', 'pistol.bin'))) { console.log('SKIP: no CS2 weapons imported (GD_ASSETS_DIR)'); process.exit(0); }
const server = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'GDWLK1', HOST_KEY: 'k', GD_ASSETS_DIR: ASSETS, GD_MAPS_DIR: MAPS, CAMPAIGN_SAVE: path.join(mkdtempSync(path.join(os.tmpdir(), 'gw-')), 's.json') }, stdio: ['ignore', 'pipe', 'inherit'] });
process.on('exit', () => { try { server.kill(); } catch {} });
const base = await new Promise(r => server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) r('http://127.0.0.1:' + m[1]); }));
const browsers = [], launch = () => chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--mute-audio', '--use-angle=metal'] });
let ok = 0, n = 0; const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 300) : '')); }; const errs = [];
async function open(who) { const bw = await launch(); browsers.push(bw); const p = await (await bw.newContext({ viewport: { width: 1280, height: 720 } })).newPage(); p.on('pageerror', e => errs.push(who + ': ' + e.message));
  await p.addInitScript(n => { localStorage.setItem('infra-name', n); localStorage.setItem('infra-player-preferences', JSON.stringify({ graphics: 'Medium', gdPreset: 'Medium' })); }, who); /* (Medium: a fresh browser may pick Low, whose LOD bias is 1.6) */ await p.goto(base + '/', { waitUntil: 'domcontentloaded', timeout: 120000 }); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 60000 }); return p; }
try {
  const D = await open('Darja'), B = await open('Bob');
  await D.evaluate(() => document.querySelector('[data-start=arena]').click()); await D.waitForTimeout(400); await D.selectOption('#ss-ar-kind', 'dm'); await D.selectOption('#ss-ar-bots', '0');
  await D.evaluate(() => document.getElementById('ss-ar-host').click()); await D.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), null, { timeout: 300000 });
  const code = await D.evaluate(() => __infra.lab.lan.roomCode);
  await B.evaluate(() => document.querySelector('[data-start=join]').click()); await B.waitForSelector('#ss-code'); await B.fill('#ss-jname', 'Bob'); await B.fill('#ss-code', code); await B.evaluate(() => document.getElementById('ss-join').click());
  await B.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), null, { timeout: 300000 }); await B.waitForTimeout(4000);
  const act = (p, a) => p.evaluate(a => __infra.lab.lan.act({ type: 'arena', action: a }).catch(e => ({ error: e.message })), a);
  await act(B, { type: 'loadout', secondary: 'pistol' }); for (let i = 0; i < 20; i++) { if (await B.evaluate(() => { const P = __infra.lab.pistol; if (P.current?.id !== 'pistol') P.equip('pistol'); return P.current?.id === 'pistol'; })) break; await B.waitForTimeout(400); }
  await B.waitForTimeout(4000);
  const fp = await B.evaluate(() => { let m = null; __infra.camera.traverse(o => { for (const x of [].concat(o.material || [])) if (x.name === 'cs2_weapon' && o.visible) m = x; }); return m && { w: m.map?.image?.width || 0, orm: !!m.roughnessMap, nor: !!m.normalMap }; });
  check('Bob\'s own Glock-18: CS2\'s colour (≥ 256 px, not the 16 px placeholder), its ORM and normal map', fp && fp.w >= 256 && fp.orm && fp.nor, JSON.stringify(fp));
  const bp = await B.evaluate(() => { const c = __infra.camera.position; return { x: c.x, y: c.y, z: c.z }; });
  const seen = async d => { await D.evaluate(([b, d]) => __infra.lab.look(b.x + d, b.z, b.x, b.y - 2, b.z, b.y), [bp, d]); await D.waitForTimeout(1500);
    return D.evaluate(() => { const m = [...__infra.lab.lan.models.values()].find(x => /bob/i.test(x.name || x.pname || '')), g = m?.cs?.g || m?.g; let probe = null, tris = 0; g?.traverse(o => { if (o.name === 'gd_lod') probe = o; });
      probe?.parent?.traverse(o => { if (o.isMesh) tris += o.geometry.index ? o.geometry.index.count / 3 : o.geometry.attributes.position.count / 3; }); const cp = __infra.camera.position, pp = probe ? probe.getWorldPosition(cp.clone()) : null; return { probe: !!probe, level: probe?.level ?? -1, tris, r: probe && +probe.r.toFixed(3), sc: probe && +probe.matrixWorld.getMaxScaleOnAxis().toFixed(3), d: pp && +pp.distanceTo(cp).toFixed(1), swaps: probe?.swaps }; }); };
  const near = await seen(2), mid = await seen(60), far = await seen(180); /* (near: a pistol is ~0.7 units round — at 10 units it is already LOD1 by its screen size, gd-weapon-lod.js LOD_SWITCH) */ await D.screenshot({ path: path.join(out_dir, 'darja-far.png') });
  check('Darja sees Bob\'s gun with its LOD probe: full detail near, lower levels farther', near.probe && near.level === 0 && mid.level >= 1 && far.level === 2 && far.tris < near.tris, JSON.stringify({ near, mid, far }));
  check('the Glock in Bob\'s hands is CS2\'s own mesh (≤ 15 263 triangles at full detail)', near.tris > 0 && near.tris <= 15263, near.tris);
  await seen(15); const cas = await D.evaluate(() => (globalThis.__gdGunFx?.casings || []).map(c => c.userData.casing));
  check('CS2\'s three casing models loaded on Darja\'s side', cas.length === 3, cas.join(', '));
  await B.evaluate(() => __infra.lab.pistol.fire?.() ?? __infra.lab.pistol.trigger?.(true)); await D.waitForTimeout(200);
  const vis = await D.evaluate(() => ({ cas: (globalThis.__gdGunFx?.casings || []).some(c => c.visible), box: !!globalThis.__gdGunFx?.shells.visible }));
  check('Bob\'s shot: a CS2 casing model flies on Darja\'s screen, no brass box', vis.cas && !vis.box, JSON.stringify(vis));
  check('no page errors', errs.length === 0, errs.slice(0, 4).join(' | '));
} catch (e) { check('ran to the end', false, e.stack || e.message); }
finally { console.log((ok === n ? 'PASS' : 'FAIL') + ': weapon looks over LAN · ' + ok + '/' + n); for (const b of browsers) await b.close(); server.kill(); process.exitCode = ok === n ? 0 : 1; }
