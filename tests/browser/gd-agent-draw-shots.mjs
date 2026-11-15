// Another player's draws as you see them, over LAN on a CS2 map with the imported agents (b12 AGENTS; two browsers,
// Practice on a CS2 map — kind=defuse also works once a round has started with both in — no bots, freeze time 0): Darja hosts, Bob joins and stands in front of her. Bob draws a rifle (from his
// knife), a pistol (from his rifle) and his knife in the middle of a reload; on Darja's screen Bob's agent is filmed
// every ~70 ms through each draw (a contact sheet per draw, ffmpeg tile), and at every frame the drawn item's height
// over Bob's eyes is read from Darja's copy of his agent: never above the eyes (before b12 the knife rode the rifle's
// reload over the head, a rifle drawn after a throw flew up with the throwing arm). Also: a close-up of each side's agent
// for the texture comparison, P pressed on Bob changes nothing (no first / third person toggle), no page errors.
//   GD_ASSETS_DIR=<assets> GD_MAPS_DIR=<maps> node tests/browser/gd-agent-draw-shots.mjs <repo-root> <out-dir> [map=mirage]
//     [beforeAgents=<old cs2-agents.js>] [beforeAssets=<folder with the old cs2_ct.glb / cs2_t.glb>] [tag=after]
import { chromium } from 'playwright-core'; import { spawn, execFileSync } from 'node:child_process'; import { mkdtempSync, mkdirSync, existsSync, writeFileSync, readFileSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root = '.', out = path.join(os.tmpdir(), 'gd-agent-draw-shots'), ...rest] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const opt = Object.fromEntries(rest.map(a => a.split('='))), MAP = opt.map || 'mirage', TAG = opt.tag || 'after', KIND = opt.kind || 'practice';
const ASSETS = process.env.GD_ASSETS_DIR || path.join(root, 'user-assets'), MAPS = process.env.GD_MAPS_DIR || path.join(root, 'user-maps');
if (!existsSync(path.join(ASSETS, 'agents', 'cs2_anims.glb')) || !existsSync(path.join(MAPS, MAP + '.bsp'))) { console.log('SKIP: no CS2 agents / map imported on this computer'); process.exit(0); }
const server = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'GDADR1', HOST_KEY: 'k', GD_ASSETS_DIR: ASSETS, GD_MAPS_DIR: MAPS, CAMPAIGN_SAVE: path.join(mkdtempSync(path.join(os.tmpdir(), 'gad-')), 's.json') }, stdio: ['ignore', 'pipe', 'pipe'] });
process.on('exit', () => { try { server.kill(); } catch {} });
let serr = ''; server.stderr.on('data', d => { serr += d; });
const base = await new Promise((r, j) => { const t = setTimeout(() => j(Error('no server: ' + serr.slice(-300))), 120000); server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) { clearTimeout(t); r('http://127.0.0.1:' + m[1]); } }); });
const browsers = [], launch = () => chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--mute-audio', '--use-angle=metal', '--autoplay-policy=no-user-gesture-required'] });
let ok = 0, n = 0; const report = { tag: TAG, map: MAP, checks: [], draws: {} }, check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 300) : '')); report.checks.push({ name, ok: !!c, d: String(d) }); }; const errs = [];
async function open(who) { const bw = await launch(); browsers.push(bw); const ctx = await bw.newContext({ viewport: { width: 1280, height: 800 } }), p = await ctx.newPage(); p.on('pageerror', e => errs.push(who + ': ' + e.message)); p.on('console', m => { if (/^menu /.test(m.text())) console.log(who + ': ' + m.text()); }); p.on('dialog', d => d.accept());
  if (opt.beforeAgents) await p.route(/\/cs2-agents\.js(\?|$)/, r => r.fulfill({ contentType: 'text/javascript', body: readFileSync(opt.beforeAgents, 'utf8') }));   // (the build before b12)
  if (opt.beforeAssets) await p.route(/\/user-assets\/agents\/cs2_(ct|t)\.glb/, r => { const f = /cs2_(ct|t)\.glb/.exec(r.request().url())[0]; r.fulfill({ contentType: 'model/gltf-binary', body: readFileSync(path.join(opt.beforeAssets, f)) }); });
  await p.addInitScript(n => { localStorage.setItem('infra-face', 'smile'); localStorage.setItem('infra-name', n); localStorage.setItem('infra-face-name', n); }, who);
  await p.goto(base + '/', { timeout: 120000 }); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 120000 }); await p.waitForTimeout(1200); return p; }
const inMatch = p => p.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), null, { timeout: 300000 });
const settle = async p => { if (await p.evaluate(() => { const e = document.getElementById('start-screen'); return !!e && !e.hidden; })) await p.keyboard.press('Escape'); await p.evaluate(() => { document.querySelector('#ar-buy [data-act="close"]')?.click(); __infra.lab.campaignUI?.close?.(); __infra.lab.arenaUI?.buy?.(false); __infra.lab.enter(); }); };
// Darja's copy of Bob's agent: the item's height over his eyes (cm), shown or not, the agent's name / place
const probe = p => p.evaluate(async () => { const THREE = await import('/three.module.js'), m = [...__infra.lab.lan.models.values()].find(m => /bob/i.test(m.name || m.pname || '')), a = m?.cs; if (!a?.g) return { missing: true };
  a.g.updateMatrixWorld(true); const turn = a.g.getObjectByName('wpn-turn'), gun = turn?.children[0], head = a.g.getObjectByName('head_0'); if (!gun || !head) return { noGun: !gun, agent: !!head };
  const E = head.getWorldPosition(new THREE.Vector3()), G = gun.getWorldPosition(new THREE.Vector3()); let vis = true; for (let o = gun; o; o = o.parent) if (!o.visible) vis = false;
  return { up: (G.y - E.y) * 16.5, vis, id: m.pose?.weapon || null }; });
try {
  const D = await open('Darja'), B = await open('Bob');
  await D.evaluate(() => document.querySelector('[data-start=arena]').click()); await D.waitForTimeout(400);
  await D.waitForFunction(([m, k]) => [...document.querySelectorAll('#ss-ar-kind option')].length && (document.getElementById('ss-ar-kind').value = k, document.getElementById('ss-ar-kind').dispatchEvent(new Event('change', { bubbles: true })), [...document.querySelectorAll('#ss-ar-map option')].some(o => o.value === m)), [MAP, KIND], { timeout: 60000, polling: 500 });   // (the room's CS2 map files listed: refreshUserMaps)
  await D.evaluate(([map, kind]) => { for (const [id, v] of [['ss-ar-kind', kind], ['ss-ar-map', map], ['ss-ar-bots', '0']]) { const e = document.getElementById(id); e.value = [...e.options].find(o => o.value === v)?.value ?? [...e.options].find(o => o.value.includes(v))?.value ?? v; if (e.value !== v) console.log('menu', id, 'options', [...e.options].map(o => o.value).join()); e.dispatchEvent(new Event('change', { bubbles: true })); } }, [MAP, KIND]);   // (set in the page: the b12 menu may keep the fields folded)
  await D.evaluate(() => { const f = document.getElementById('ss-ar-freeze'); if (f) { if (f.tagName === 'SELECT') { const o = [...f.options].find(o => +o.value === 0); if (o) f.value = o.value; } else f.value = '0'; f.dispatchEvent(new Event('change', { bubbles: true })); } });   // (freeze time 0)
  await D.evaluate(() => document.getElementById('ss-ar-host').click()); await inMatch(D);
  const code = await D.evaluate(() => __infra.lab.lan.roomCode);
  await B.evaluate(() => document.querySelector('[data-start=join]').click()); await B.waitForSelector('#ss-code'); await B.fill('#ss-jname', 'Bob'); await B.fill('#ss-code', code); await B.evaluate(() => document.getElementById('ss-join').click());
  await inMatch(B); await B.waitForTimeout(3000); for (const P of [D, B]) await settle(P); await D.waitForTimeout(1500);
  const info = await D.evaluate(() => { let tris = 0, file = false; __infra.scene.traverse(o => { if (o.userData?.cs2Render) file = true; if (o.isMesh && o.geometry?.index) tris += o.geometry.index.count / 3; }); return { file, tris: Math.round(tris) }; });
  check(`${MAP}: the CS2 map file and its look are in use`, info.file && info.tris > 1e6, JSON.stringify(info));
  const act = (p, a) => p.evaluate(a => __infra.lab.lan.act({ type: 'arena', action: a }).catch(e => ({ error: e.message })), a);
  await act(B, { type: 'loadout', primary: 'ak', secondary: 'deagle' }); await B.waitForTimeout(1500);
  // Stand them 2.3 m apart, Bob facing Darja's right (his right side, the gun side, toward her camera), Darja looking at his chest.
  let placeDir = null; const place = async () => { const e = await D.evaluate(() => { const c = __infra.camera.position; return [c.x, c.y, c.z]; });
    if (!placeDir) placeDir = await D.evaluate(async () => { const THREE = await import('/three.module.js'), c = __infra.camera.position, rc = new THREE.Raycaster(); rc.far = 18; const objs = []; __infra.scene.traverse(o => { if (o.isMesh && o.visible && !o.isSkinnedMesh) objs.push(o); });   // (b12 review: Bob where Darja really sees him — the first side with 18 units clear at eye and at waist height, not into a wall by the spawn)
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [.7, .7], [-.7, .7], [.7, -.7], [-.7, -.7]]) { let ok = true; for (const dy of [0, -2.5]) { rc.set(new THREE.Vector3(c.x, c.y + dy, c.z), new THREE.Vector3(dx, 0, dz)); if (rc.intersectObjects(objs, false).length) ok = false; } if (ok) return [dx, dz]; } return [1, 0]; });
    const bx = e[0] + 14 * placeDir[0], bz = e[2] + 14 * placeDir[1], by = e[1];
    await B.evaluate(([bx, by, bz, e]) => { __infra.lab.look(bx, bz, e[0] + 9 * e[4], by, e[2] - 9 * e[3], by); }, [bx, by, bz, [...e, placeDir[0], placeDir[1]]]);
    await D.evaluate(([bx, by, bz, e]) => { __infra.lab.look(e[0], e[2], bx, by - 2.5, bz, e[1]); }, [bx, by, bz, e]); };
  await place(); await D.waitForTimeout(1500); await place(); await D.waitForTimeout(1500);
  for (let i = 0; i < 90 && !(await probe(D)).id; i++) await D.waitForTimeout(2000);   // (a late joiner in a round plays from the next one)
  const seen = await probe(D); check('Darja sees Bob as his side\'s CS2 agent holding an item', !seen.missing && seen.up !== undefined, JSON.stringify(seen));
  const equip = (id) => B.evaluate(id => { const P = __infra.lab.pistol; if (P.current?.id !== id) P.equip(id); return P.current?.id; }, id);
  const film = async (name, from, to, pre = null) => {
    for (let i = 0; i < 10 && (await equip(from)) !== from; i++) await B.waitForTimeout(300); await B.waitForTimeout(2200); await place(); await D.waitForTimeout(600);
    if (pre) { await pre(); }
    await equip(to); const frames = [], dir = path.join(out, `${TAG}-${name}`); mkdirSync(dir, { recursive: true }); const t0 = Date.now();
    for (let k = 0; k < 20; k++) { const pr = await probe(D); frames.push({ t: Date.now() - t0, ...pr }); await D.screenshot({ path: path.join(dir, `f${String(k).padStart(2, '0')}.jpg`), type: 'jpeg', quality: 80, clip: { x: 390, y: 120, width: 500, height: 560 } }); await D.waitForTimeout(40); }
    try { execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', path.join(dir, 'f%02d.jpg'), '-vf', 'scale=250:280,tile=10x2', '-frames:v', '1', path.join(out, `${TAG}-${name}-sheet.jpg`)]); } catch (e) { console.log('ffmpeg', e.message); }
    const shown = frames.filter(f => f.vis && Number.isFinite(f.up)), worst = Math.max(...shown.map(f => f.up)); report.draws[name] = frames;
    check(`${TAG}: ${name}: on Darja's screen the drawn item never goes over Bob's eyes`, shown.length > 5 && worst < 0, `highest ${worst.toFixed(1)} cm over the eyes · ${shown.length}/${frames.length} frames shown · ${frames.at(-1).id}`); };
  await film('rifle-draw', 'knife', 'ak');
  await film('pistol-draw', 'ak', 'deagle');
  await film('knife-mid-reload', 'ak', 'knife', async () => { await B.evaluate(() => { const P = __infra.lab.pistol; P.current && (P.current.ammo = Math.max(1, (P.current.mag ?? 30) - 10)); P.reload?.(); }); await B.waitForTimeout(500); });
  // P on Bob: nothing changes (no first / third person toggle any more)
  const tp0 = await B.evaluate(() => !!__infra.lab.thirdPerson?.on); await B.keyboard.press('KeyP'); await B.waitForTimeout(400); const tp1 = await B.evaluate(() => ({ on: !!__infra.lab.thirdPerson?.on, view: __infra.lab.pistol?.viewShown }));
  check(`${TAG}: P does not switch Bob to third person (his own view stays first person)`, TAG === 'before' || (!tp0 && !tp1.on), JSON.stringify({ tp0, tp1 }));
  // close-ups for the texture comparison: Bob (T or CT) turned to face Darja, 1.2 m, then a CT / T of the other side
  await equip('ak'); await B.waitForTimeout(1500); { const e = await D.evaluate(() => { const c = __infra.camera.position; return [c.x, c.y, c.z]; });
    const [ux, uz] = placeDir || [1, 0]; await B.evaluate(([x, y, z, ux, uz]) => { __infra.lab.look(x + 7 * ux, z + 7 * uz, x, y, z, y); }, [...e, ux, uz]); await D.evaluate(([x, y, z, ux, uz]) => { __infra.lab.look(x, z, x + 7 * ux, y - 2, z + 7 * uz, y); }, [...e, ux, uz]); await D.waitForTimeout(2500);
    await D.screenshot({ path: path.join(out, `${TAG}-texture-closeup.jpg`), type: 'jpeg', quality: 92, clip: { x: 340, y: 40, width: 600, height: 720 } });
    const team = await D.evaluate(() => [...__infra.lab.lan.models.values()].find(m => /bob/i.test(m.name || m.pname || ''))?.cs?.team); report.closeupTeam = team;
    const mats = await D.evaluate(() => { const a = [...__infra.lab.lan.models.values()].find(m => /bob/i.test(m.name || m.pname || ''))?.cs; const r = []; a?.g.traverse(o => { if (o.isSkinnedMesh) for (const m of [].concat(o.material)) r.push({ n: m.name, map: m.map?.image?.width || 0, nrm: m.normalMap?.image?.width || 0, orm: m.roughnessMap?.image?.width || 0, ao: !!m.aoMap }); }); return r; });
    report.materials = mats; check(`${TAG}: Bob's agent materials (colour / normal / ORM sizes at this preset)`, mats.length > 0, JSON.stringify(mats.slice(0, 6))); }
  check('no page errors', !errs.length, errs.slice(0, 3).join(' | '));
} catch (e) { check('ran to the end', false, e.stack); }
finally { writeFileSync(path.join(out, `${TAG}-report.json`), JSON.stringify(report, null, 1)); for (const b of browsers) await b.close().catch(() => {}); server.kill(); }
console.log(`${ok === n ? 'PASS' : 'FAIL'}: another player's draws (${TAG}) · ${ok}/${n}`); process.exit(ok === n ? 0 : 1);
