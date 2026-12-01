// 1.9.2 ITEM 14 — agents in 3D over LAN (two muted browsers on a CS2 map with the imported agents; Practice, no bots,
// freeze time 0): Darja hosts, Bob joins and stands in front of her. On Darja's screen Bob is drawn with the animation state
// his own page sends (walk / run: the phase going round at his speed), his legs stay planted when he turns on the spot, he
// is in the air in a jump, a shot at his drawn ankle while he strafes is a leg hit on the host, his shots leave his drawn
// gun's muzzle, and his agent's level of detail follows the distance. Screenshots: legs-yaw.jpg, lod-*.jpg.
// UNRUN when written (the owner runs every LAN browser e2e once after stage 5).
//   GD_ASSETS_DIR=<assets> GD_MAPS_DIR=<maps> node tests/browser/gd-agents3d-lan-e2e.mjs <repo-root> <out-dir> [map=mirage]
import { chromium } from 'playwright-core'; import { spawn, execFileSync } from 'node:child_process'; import { mkdtempSync, mkdirSync, existsSync, writeFileSync, readFileSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root = '.', out = path.join(os.tmpdir(), 'gd-agents3d-lan-e2e'), ...rest] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const opt = Object.fromEntries(rest.map(a => a.split('='))), MAP = opt.map || 'mirage', TAG = opt.tag || 'after', KIND = opt.kind || 'practice';
const ASSETS = process.env.GD_ASSETS_DIR || path.join(root, 'user-assets'), MAPS = process.env.GD_MAPS_DIR || path.join(root, 'user-maps');
if (!existsSync(path.join(ASSETS, 'manifest.json')) || !existsSync(path.join(MAPS, MAP + '.bsp'))) { console.log('SKIP: no CS2 agents / map imported on this computer'); process.exit(0); }
const server = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'GDA3D1', HOST_KEY: 'k', GD_ASSETS_DIR: ASSETS, GD_MAPS_DIR: MAPS, CAMPAIGN_SAVE: path.join(mkdtempSync(path.join(os.tmpdir(), 'gad-')), 's.json') }, stdio: ['ignore', 'pipe', 'pipe'] });
process.on('exit', () => { try { server.kill(); } catch {} });
let serr = ''; server.stderr.on('data', d => { serr += d; });
const base = await new Promise((r, j) => { const t = setTimeout(() => j(Error('no server: ' + serr.slice(-300))), 120000); server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) { clearTimeout(t); r('http://127.0.0.1:' + m[1]); } }); });
const browsers = [], launch = () => chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--mute-audio', '--use-angle=metal', '--autoplay-policy=no-user-gesture-required'] });
let ok = 0, n = 0; const report = { tag: TAG, map: MAP, checks: [], draws: {} }, check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 300) : '')); report.checks.push({ name, ok: !!c, d: String(d) }); }; const errs = [];
async function open(who) { const bw = await launch(); browsers.push(bw); const ctx = await bw.newContext({ viewport: { width: 1280, height: 800 } }), p = await ctx.newPage(); p.on('pageerror', e => errs.push(who + ': ' + e.message)); p.on('console', m => { if (/^menu /.test(m.text())) console.log(who + ': ' + m.text()); }); p.on('dialog', d => d.accept());
  if (opt.beforeAgents) await p.route(/\/cs2-agents\.js(\?|$)/, r => r.fulfill({ contentType: 'text/javascript', body: readFileSync(opt.beforeAgents, 'utf8') }));   // (the build before b12)
  if (opt.beforeAssets) await p.route(/\/user-assets\/agents\/cs2_(ct|t)\.glb/, r => { const f = /cs2_(ct|t)\.glb/.exec(r.request().url())[0]; r.fulfill({ contentType: 'model/gltf-binary', body: readFileSync(path.join(opt.beforeAssets, f)) }); });
  await p.addInitScript(n => { localStorage.setItem('infra-face', 'smile'); localStorage.setItem('infra-name', n); localStorage.setItem('infra-face-name', n); localStorage.setItem('infra-player-preferences', JSON.stringify({ graphics: 'Medium', gdPreset: 'Medium' })); }, who);   // (Medium: the LOD distances below are Medium's)
  await p.goto(base + '/', { waitUntil: 'domcontentloaded', timeout: 120000 }); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 120000 }); await p.waitForTimeout(1200); return p; }
const inMatch = p => p.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), null, { timeout: 300000 });
const settle = async p => { if (await p.evaluate(() => { const e = document.getElementById('start-screen'); return !!e && !e.hidden; })) await p.keyboard.press('Escape'); await p.evaluate(() => { document.querySelector('#ar-buy [data-act="close"]')?.click(); __infra.lab.campaignUI?.close?.(); __infra.lab.arenaUI?.buy?.(false); document.activeElement?.blur?.(); document.getElementById('world')?.focus(); __infra.lab.enter(); });   /* (keys to the game, not the join form's name field that kept the focus) */ };


// Darja's copy of Bob's agent: its animation state, level of detail, the drawn left ankle and gun muzzle (world)
const probe = p => p.evaluate(async () => { const THREE = await import('/three.module.js'), m = [...__infra.lab.lan.models.values()].find(m => /bob/i.test(m.name || m.pname || '')), a = m?.cs; if (!a?.g) return { missing: true };
  a.g.updateMatrixWorld(true); const ank = a.g.getObjectByName('ankle_L')?.getWorldPosition(new THREE.Vector3()), mz = new THREE.Vector3(), hasMz = !!a.muzzleAt?.(mz), cam = __infra.camera.position;
  return { an: m.an ? { ...m.an } : null, lod: a.lod, levels: a.lodLevels, ankle: ank?.toArray(), muzzle: hasMz ? mz.toArray() : null, far: Math.hypot(m.g.position.x - cam.x, m.g.position.z - cam.z), clip: a.clip }; });
try {
  const D = await open('Darja'), B = await open('Bob');
  await D.evaluate(() => document.querySelector('[data-start=arena]').click()); await D.waitForTimeout(400);
  await D.waitForFunction(([m, k]) => [...document.querySelectorAll('#ss-ar-kind option')].length && (document.getElementById('ss-ar-kind').value = k, document.getElementById('ss-ar-kind').dispatchEvent(new Event('change', { bubbles: true })), [...document.querySelectorAll('#ss-ar-map option')].some(o => o.value === m)), [MAP, KIND], { timeout: 60000, polling: 500 });
  await D.evaluate(([map, kind]) => { for (const [id, v] of [['ss-ar-kind', kind], ['ss-ar-map', map], ['ss-ar-bots', '0']]) { const e = document.getElementById(id); e.value = [...e.options].find(o => o.value === v)?.value ?? [...e.options].find(o => o.value.includes(v))?.value ?? v; e.dispatchEvent(new Event('change', { bubbles: true })); } }, [MAP, KIND]);
  await D.evaluate(() => { const f = document.getElementById('ss-ar-freeze'); if (f) { if (f.tagName === 'SELECT') { const o = [...f.options].find(o => +o.value === 0); if (o) f.value = o.value; } else f.value = '0'; f.dispatchEvent(new Event('change', { bubbles: true })); } });   // (freeze time 0)
  await D.evaluate(() => document.getElementById('ss-ar-host').click()); await inMatch(D);
  const code = await D.evaluate(() => __infra.lab.lan.roomCode);
  await B.evaluate(() => document.querySelector('[data-start=join]').click()); await B.waitForSelector('#ss-code'); await B.fill('#ss-jname', 'Bob'); await B.fill('#ss-code', code); await B.evaluate(() => document.getElementById('ss-join').click());
  await inMatch(B); await B.waitForTimeout(3000); for (const P of [D, B]) await settle(P); await D.waitForTimeout(1500);
  const info = await D.evaluate(() => { let tris = 0, file = false; __infra.scene.traverse(o => { if (o.userData?.cs2Render) file = true; if (o.isMesh && o.geometry?.index) tris += o.geometry.index.count / 3; }); return { file, tris: Math.round(tris) }; });
  check(`${MAP}: the CS2 map file and its look are in use`, info.file && info.tris > 1e6, JSON.stringify(info));
  await B.evaluate(a => __infra.lab.lan.act({ type: 'arena', action: a }).catch(e => ({ error: e.message })), { type: 'loadout', primary: 'ak', secondary: 'deagle' }); await B.waitForTimeout(1500);
  // Bob 14 units in front of Darja, side on (his left toward her), Darja looking at his knees
  const e0 = await D.evaluate(() => { const c = __infra.camera.position; return [c.x, c.y, c.z]; }), bx = e0[0] + 14, bz = e0[2];
  // (1.9.4 AGENTS final) …along a bearing from which Darja SEES him: the spawn differs from run to run, and at some (Mirage's
  // T spawn by the wall) the spot 14 units along +x is in or behind a wall — Bob drawn and animated there, but stuck (walk /
  // run: 0 HU/s, 1 run in 5) or out of every bullet's reach (the ankle shot: 'null' six times, 1 run in 3). Bob goes on the
  // first of 8 bearings round Darja from which the map's own sight triangles (nadeMesh.first: what bullets and sight lines
  // use) leave the line from her eye to his drawn ankle open; no open bearing fails the ankle check below.
  const S7 = Math.SQRT1_2, BEARINGS = [[1, 0], [-1, 0], [0, 1], [0, -1], [S7, S7], [-S7, S7], [S7, -S7], [-S7, -S7]]; let dirB = BEARINGS[0], spot = null; const seenAt = [];
  const placeBob = async (dx = 14) => { const x = e0[0] + dirB[0] * dx, z = e0[2] + dirB[1] * dx; await B.evaluate(([x, y, z, tx, tz]) => __infra.lab.look(x, z, tx, y, tz, y), [x, e0[1], z, x + dirB[1] * 9, z - dirB[0] * 9]); await D.evaluate(([x, y, z, ex]) => __infra.lab.look(ex[0], ex[2], x, y - 5, z, ex[1]), [x, e0[1], z, e0]); };
  const sightOf = () => D.evaluate(async () => { const THREE = await import('/three.module.js'), L = __infra.lab.lan, m = [...L.models.values()].find(m => /bob/i.test(m.name || m.pname || '')), a = m?.cs; if (!a?.g) return null; a.g.updateMatrixWorld(true); const k = a.g.getObjectByName('ankle_L')?.getWorldPosition(new THREE.Vector3()), c = __infra.camera.position, N = __infra.lab.arenaScene?.boxes?.nadeMesh; if (!k) return null;
    const w = N?.first ? N.first(c.x, c.y, c.z, k.x, k.y, k.z, true) : Infinity; return { open: !(w <= 1), far: +Math.hypot(k.x - c.x, k.z - c.z).toFixed(1) }; });
  await placeBob(); await D.waitForTimeout(2000); for (let i = 0; i < 60 && (await probe(D)).missing; i++) await D.waitForTimeout(2000);
  for (const d of BEARINGS) { dirB = d; await placeBob(); await D.waitForTimeout(1300); const v = await sightOf(); seenAt.push([d.map(n => +n.toFixed(2)), v]); if (v?.open && v.far > 7 && v.far < 22) { spot = d; break; } } if (!spot) { dirB = BEARINGS[0]; await placeBob(); await D.waitForTimeout(1300); }
  // 1. Walking (Shift + W) then running (W): Darja draws Bob with the state Bob's page sends — the phase moving, the velocity his
  const walk = async (shift, ms) => { if (shift) await B.keyboard.down('Shift'); await B.keyboard.down('KeyW'); const t0 = Date.now(), rows = []; while (Date.now() - t0 < ms) { rows.push(await probe(D)); await D.waitForTimeout(60); } await B.keyboard.up('KeyW'); if (shift) await B.keyboard.up('Shift'); return rows; };
  // (1.9.4 AGENTS round 9: up to 3 tries, each from Bob's spot again — the verifier saw a run where Bob's own page never
  // moved him (0 HU/s on his page too: the test's setup, not the drawing); the tries it took are in the detail)
  for (const [name, shift, hu] of [['walk', true, 130], ['run', false, 250]]) { let rows = [], sp = [0], ph = new Set(), tries = 0, good = false;
    for (; tries < 3 && !good; tries++) { await placeBob(); await D.waitForTimeout(800); rows = (await walk(shift, 1600)).filter(r => r.an?.on); sp = rows.length ? rows.map(r => Math.hypot(r.an.vx, r.an.vz) / (2.54 / 16.5)) : [0]; ph = new Set(rows.map(r => Math.round(r.an.gp * 20))); good = rows.length > 10 && ph.size > 6 && Math.max(...sp) > hu * .8 && Math.max(...sp) < hu * 1.15; }
    check(`${name}: Darja draws Bob with his own animation state (on, the phase going round, his speed ≈ ${hu} HU/s)`, good, `${rows.length} frames, ${ph.size} phases, top ${Math.max(...sp).toFixed(0)} HU/s (try ${tries} of 3)`); }
  // 2. Turning on the spot: the legs stay (ly ≈ −the turn, up to 45°)
  await placeBob(); await D.waitForTimeout(1200);   let turned = null; for (let t = 0; t < 3 && !(turned?.an?.on && Math.abs(Math.abs(turned.an.ly) - .4) < .1); t++) { if (t) { await placeBob(); await D.waitForTimeout(1200); }   /* (up to three turns: a page that stalled through one shows nothing of it) */
    // (final: read on EVERY frame Darja's page draws for 1.5 s after the turn — a poll a page round trip apart (0.3–0.6 s each on a loaded machine) fell between the frames the legs hold on: 'ly 0', 2 runs in 5 with the test suite running beside it)
    await D.evaluate(() => { const st = globalThis.__lyRec = { best: null, n: 0, on: true }, f = () => { if (!st.on) return; const m = [...__infra.lab.lan.models.values()].find(m => /bob/i.test(m.name || m.pname || '')), an = m?.an; if (an) { st.n++; if (an.on && (!st.best || Math.abs(Math.abs(an.ly) - .4) < Math.abs(Math.abs(st.best.ly) - .4))) st.best = { ...an }; } requestAnimationFrame(f); }; requestAnimationFrame(f); });
    await B.evaluate(() => { const r = __infra.lab.rotation; r.y += .4; __infra.camera.quaternion.setFromEuler(r); }); await D.waitForTimeout(1500);
    { const rec = await D.evaluate(() => { const st = globalThis.__lyRec; st.on = false; return { best: st.best, n: st.n }; }); turned = { an: rec.best, frames: rec.n }; } }   // (read while the legs still hold: they catch up later with a turn-in-place step)
  check('turning 0.4 rad on the spot: Bob\'s legs stay planted on Darja\'s screen (the legs\' yaw ≈ −0.4, CS2\'s aim yaw layer)', turned.an?.on && Math.abs(Math.abs(turned.an.ly) - .4) < .1 /* (the legs' offset from the aim: 0.4 rad either way round — its sign is the yaw convention of the pose, not the rule) */, JSON.stringify(turned.an) + ` (the nearest of ${turned.frames} drawn frames) · Bob ` + JSON.stringify(await B.evaluate(() => { const M = __infra.lab.move, a = M.am; return { am: !!a, v: a ? [+(a.vx || 0).toFixed(2), +(a.vz || 0).toFixed(2)] : null, mv: M.mv, rot: +__infra.lab.rotation.y.toFixed(3), tp: M.tp, keys: document.activeElement?.tagName }; })));
  await D.screenshot({ path: path.join(out, 'legs-yaw.jpg'), type: 'jpeg', quality: 85 });
  // 3. A jump: in the air on Darja's screen (the mover bits), back on the ground after
  await B.keyboard.down('Space'); await D.waitForTimeout(120); await B.keyboard.up('Space'); await D.waitForTimeout(130); const air = await probe(D); await D.waitForTimeout(1200); const land = await probe(D);
  check('a jump: Darja sees Bob in the air (in-air pose), then on the ground', air.an?.air === true && land.an?.air === false, `${air.an?.air} ${land.an?.air}`);
  // 4. Hit boxes on the drawn legs: Darja aims at Bob's drawn left ankle while he runs across; the host's verdict is a leg hit
  await D.evaluate(a => __infra.lab.lan.act({ type: 'arena', action: a }).catch(e => ({ error: e.message })), { type: 'loadout', primary: 'ak', secondary: 'deagle' }); await D.evaluate(() => __infra.lab.pistol.equip('ak')); await D.waitForTimeout(1500);
  // (1.9.4 AGENTS round 9) Each try from Bob's spot again, a short strafe (0.35 s: about 13 units) — before, one strafe held
  // through all six tries carried him up to ~200 units off, behind the map's walls: the client's ray met his ankle at 26.6
  // units but the bullet stopped at a wall at 10.7 (verifier: 'null' — no hit reported). The shot is the game's own.
  // (1.9.4 AGENTS final) The line from her eye to his ankle is read again at the shot: a try with it shut is no try at the
  // hit boxes; no shot down an open line fails the check.
  // (final 2) The first shot fired down an open line decides: a leg hit, or the check fails — before, up to six tries were
  // made and one leg hit among them passed, so an open-line shot that missed the legs could hide behind a later one. Only a
  // try with the line shut (or the gun not ready) is made again. Each try's outcome is printed.
  let hit = null, tries = 0, nOpen = 0, nShut = 0; const shoot = () => D.evaluate(async () => { const THREE = await import('/three.module.js'), P = __infra.lab.pistol, L = __infra.lab.lan, c0 = L.combat;
    const m = [...L.models.values()].find(m => /bob/i.test(m.name || m.pname || '')), a = m?.cs; if (!a?.g) return { missing: true }; a.g.updateMatrixWorld(true); const k = a.g.getObjectByName('ankle_L')?.getWorldPosition(new THREE.Vector3()); if (!k) return { noAnkle: true }; const c = __infra.camera.position; __infra.lab.look(c.x, c.z, k.x, k.y, k.z, c.y);
    const N = __infra.lab.arenaScene?.boxes?.nadeMesh, w = N?.first ? N.first(c.x, c.y, c.z, k.x, k.y, k.z, true) : Infinity, clear = !(w <= 1);
    const r = await new Promise(res => { L.combat = x => c0.call(L, x).then(y => { res({ a: x, x: y, clear }); return y; }); if (!P.fire?.()) res({ nofire: P.current?.id, clear }); setTimeout(() => res({ none: true, clear }), 600); }); L.combat = c0; return r; });
  const outs = [];
  for (; spot && tries < 6 && nOpen === 0; tries++) { await placeBob(); await D.waitForTimeout(900); await B.keyboard.down('KeyD'); await D.waitForTimeout(350); const r = await shoot(); await B.keyboard.up('KeyD'); const open = !!r?.clear && !r.nofire && !r.missing && !r.noAnkle; if (open) { nOpen++; hit = r; } else nShut++;
    outs.push(open ? (r.x ? String(r.x.zone ?? r.x.error ?? 'no zone') : 'no hit') : r?.nofire ? 'gun not ready' : r?.missing || r?.noAnkle ? 'no agent' : 'line shut'); await D.waitForTimeout(300); }
  check('the first shot down an open line at Bob\'s drawn ankle while he strafes is a leg hit on the host (the capsules follow the animated legs; the host\'s own zone)', !!spot && nOpen === 1 && /leg/.test(String(hit?.x?.zone)), `try ${tries} of 6 [${outs.join(', ')}] (${nOpen} down an open line, ${nShut} not) · bearing ${JSON.stringify(seenAt).slice(0, 200)} · ` + JSON.stringify(hit)?.slice(0, 200));
  await placeBob(); await D.waitForTimeout(900);
  // 5. The muzzle: Bob fires; Darja's shot origin for it is his drawn gun's muzzle
  await B.evaluate(() => { const P = __infra.lab.pistol; if (P.current?.id !== 'deagle') P.equip('deagle'); }); await placeBob(); await D.waitForTimeout(1500); const before = await probe(D);   /* (a gun out and drawn: no shot while it deploys; the Deagle draws a tracer every shot — an AK only every third, gd-tracers TRACER_FREQ) */ const o = D.evaluate(() => new Promise(res => { const T = __infra.lab.tracers, was = T?.shot, sp = T?.spawn; if (!T) return res(null); const undo = () => { T.shot = was; T.spawn = sp; }; T.shot = function (origin, ...r) { undo(); res([origin.x, origin.y, origin.z]); return was.call(this, origin, ...r); }; T.spawn = function (ox, oy, oz, ...r) { undo(); res([ox, oy, oz]); return sp.call(this, ox, oy, oz, ...r); }; setTimeout(() => { undo(); res(null); }, 3000); }));
  await B.evaluate(() => __infra.lab.pistol.fire?.()); const at = await o; check('Bob\'s shot leaves his drawn gun\'s muzzle on Darja\'s screen (within 0.5 units)', !!at && !!before.muzzle && Math.hypot(at[0] - before.muzzle[0], at[1] - before.muzzle[1], at[2] - before.muzzle[2]) < .5, JSON.stringify({ at, mz: before.muzzle }));
  // 6. Levels of detail: Bob at 8, 40 and 120 units (1.3 m, 6.6 m, 20 m …): 0, then 1 beyond 12 m, 2 beyond 30 m (Medium)
  const lods = []; for (const d of [8, 90, 220]) { await placeBob(d); await D.waitForTimeout(1500); const q = await probe(D); lods.push([Math.round(q.far), q.lod, q.levels]); await D.screenshot({ path: path.join(out, `lod-${d}.jpg`), type: 'jpeg', quality: 85 }); }
  check('levels of detail by distance on Darja\'s screen: the full mesh near, LOD1 past 12 m, LOD2 past 30 m', lods[0][1] === 0 && lods[1][1] === 1 && lods[2][1] === 2 && lods[0][2] === 3, JSON.stringify(lods));
  check('no page errors', !errs.length, errs.slice(0, 3).join(' | '));
} catch (e) { check('ran to the end', false, e.stack); }
finally { writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 1)); for (const b of browsers) await b.close().catch(() => {}); server.kill(); }
console.log(`${ok === n ? 'PASS' : 'FAIL'}: agents in 3D over LAN · ${ok}/${n}`); process.exit(ok === n ? 0 : 1);
