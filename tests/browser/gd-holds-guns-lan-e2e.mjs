// 1.9.4: how other players hold every gun (two browsers, the app's imported CS2 assets: GD_ASSETS_DIR, GD_MAPS_DIR). Darja
// hosts Deathmatch on Freight Yard (no bots), Bob joins; Darja buys and holds each gun, and on Bob's screen her agent's
// hands are measured against the gun's own surface (its triangles, in her agent's frame): the right palm's centre (half
// way from the wrist to the middle knuckle) within 5 cm of the gun (CS2's own: 2-4 cm on every gun), the left palm too
// on a two-handed gun, the right palm where CS2's is along the gun (its share of the gun's length from the butt, from
// holds.json where CS2's own hands were measured on it, i.e. the guns with their own idle in cs2_anims.glb), the muzzle ahead of the hand.
// eb3cbbd: the MAG-7, G3SG1 and Sawed-Off by CS2's hand point; 1.9.4: the guns 1.9.2 added held as CS2
// hangs them (holds.json), the Zeus in the Glock's hold (it was the AK's). A side view of each (bob-sees-<gun>.jpg).
// Bob stands off her side where the map lets him: nothing between him and her gun (the map's visible meshes ray-tested
// on his page, both ways), a standing eye over the ground players walk on (the game's own collision floors), and after
// each picture his eye is still a standing eye over that floor. The old spot (2 m off her right side, the eye 1.6
// under hers) put his body under the floor on Dust II's T spawn: a spot of this check's own test hook (lab.look), never
// a player's view. kind= map= team= preset= run it on another map or side (defuse: $16000, a restart).
//   GD_ASSETS_DIR=… GD_MAPS_DIR=… node tests/browser/gd-holds-guns-lan-e2e.mjs <repo-root> <out-dir> [guns=ak,m4,…]
//     [kind=dm|defuse] [map=yard|dust2|…] [team=t|ct: Darja's side, Bob on the other] [preset=Medium]
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import { mkdtempSync, mkdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root = '.', out = path.join(os.tmpdir(), 'gd-holds-guns'), ...rest] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const opt = Object.fromEntries(rest.map(a => a.split('=')));
const APP = path.join(os.homedir(), 'Library/Application Support/Global Defensive'), ASSETS = process.env.GD_ASSETS_DIR || path.join(APP, 'assets'), MAPS = process.env.GD_MAPS_DIR || path.join(APP, 'maps');
if (!existsSync(path.join(ASSETS, 'agents', 'cs2_anims.glb'))) { console.log('SKIP: no CS2 agents imported in ' + ASSETS); process.exit(0); }
const H = (() => { try { return JSON.parse(readFileSync(path.join(ASSETS, 'holds', 'holds.json'), 'utf8')).items; } catch { return {}; } })();
const ALL = ['ak', 'm4', 'galil', 'shotgun', 'xm1014', 'mag7', 'sawedoff', 'g3sg1', 'scar20', 'sniper', 'pistol', 'deagle', 'p2000', 'revolver', 'elite', 'zeus'];
const GUNS = opt.guns ? opt.guns.split(',') : ALL;
const server = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'GDHG94', HOST_KEY: 'k', GD_DATA_DIR: mkdtempSync(path.join(os.tmpdir(), 'gd-hg-')), GD_ASSETS_DIR: ASSETS, GD_MAPS_DIR: MAPS }, stdio: ['ignore', 'pipe', 'pipe'] });
process.on('exit', () => { try { server.kill(); } catch {} });
const base = await new Promise(r => server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) r('http://127.0.0.1:' + m[1]); }));
const browsers = [], launch = () => chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--mute-audio', '--use-angle=metal'] });
let ok = 0, n = 0; const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 400) : '')); }; const errs = [];
async function open(who) { const bw = await launch(); browsers.push(bw); const p = await (await bw.newContext({ viewport: { width: 900, height: 600 } })).newPage(); p.on('pageerror', e => errs.push(who + ': ' + e.message)); p.on('dialog', d => d.accept());
  await p.addInitScript(([n, g]) => { localStorage.setItem('infra-face', 'smile'); localStorage.setItem('infra-name', n); localStorage.setItem('infra-face-name', n); localStorage.setItem('infra-player-preferences', JSON.stringify({ graphics: g })); }, [who, opt.preset || 'Medium']);
  await p.goto(base + '/', { waitUntil: 'domcontentloaded', timeout: 120000 }); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 60000 }); await p.waitForTimeout(1200); return p; }
const act = (p, a) => p.evaluate(a => __infra.lab.lan.act({ type: 'arena', action: a }).then(r => JSON.stringify(r) ?? '', e => 'ERR ' + e.message), a);
const closeMenus = p => p.evaluate(() => { const U = __infra.lab.arenaUI; U.buy?.(false); U.teamMenu?.(false); });
// On Bob's page: Darja's agent and the gun in its hands, in her agent's own frame (metres: the agent's g is in game units, ×.165).
const measure = (p, want) => p.evaluate(async want => { const THREE = await import('/three.module.js'), L = __infra.lab, m = [...L.lan.models.values()].find(x => /darja/i.test(x.name || x.pname || ''));
  const g = m?.cs?.g; if (!g) return { missing: true }; g.updateMatrixWorld(true); const turn = g.getObjectByName('wpn-turn'), gun = turn?.children[0]; if (!gun) return { noGun: true };
  const inv = g.matrixWorld.clone().invert(), GU = .165, bone = n => { let r = null; g.traverse(o => { if (!r && o.isBone && o.name.toLowerCase() === n) r = o; }); return r; };
  const loc = o => o.getWorldPosition(new THREE.Vector3()).applyMatrix4(inv).multiplyScalar(GU), palm = s => loc(bone('hand_' + s)).add(loc(bone('finger_middle_0_' + s))).multiplyScalar(.5);
  const pR = palm('r'), pL = palm('l'), tri = new THREE.Triangle(), q = new THREE.Vector3(), mm = new THREE.Matrix4(); let dR = Infinity, dL = Infinity, verts = 0;
  // the gun's own frame (file: muzzle −z): its extent along the barrel and where the right palm falls on it
  const ginv = gun.matrixWorld.clone().invert(), box = new THREE.Box3(), gm = new THREE.Matrix4(), v = new THREE.Vector3();
  gun.traverse(o => { if (!o.isMesh || !o.visible) return; const P = o.geometry.attributes.position, ix = o.geometry.index, N = ix ? ix.count : P.count; verts += P.count; mm.multiplyMatrices(inv, o.matrixWorld); gm.multiplyMatrices(ginv, o.matrixWorld);
    for (let i = 0; i < P.count; i++) box.expandByPoint(v.fromBufferAttribute(P, i).applyMatrix4(gm));
    for (let t = 0; t + 2 < N; t += 3) { tri.a.fromBufferAttribute(P, ix ? ix.getX(t) : t).applyMatrix4(mm).multiplyScalar(GU); tri.b.fromBufferAttribute(P, ix ? ix.getX(t + 1) : t + 1).applyMatrix4(mm).multiplyScalar(GU); tri.c.fromBufferAttribute(P, ix ? ix.getX(t + 2) : t + 2).applyMatrix4(mm).multiplyScalar(GU);
      const a1 = tri.closestPointToPoint(pR, q).distanceTo(pR); if (a1 < dR) dR = a1; const a2 = tri.closestPointToPoint(pL, q).distanceTo(pL); if (a2 < dL) dL = a2;   /* (a degenerate triangle's NaN skipped) */ } });
  const pg = bone('hand_r').getWorldPosition(new THREE.Vector3()).add(bone('finger_middle_0_r').getWorldPosition(new THREE.Vector3())).multiplyScalar(.5).applyMatrix4(ginv);   // the right palm in the gun's own frame
  const frac = (box.max.z - pg.z) / (box.max.z - box.min.z);   // (0 the butt, 1 the muzzle)
  const fwd = new THREE.Vector3(0, 0, -1).transformDirection(gun.matrixWorld).transformDirection(inv), mz = new THREE.Vector3(0, 0, box.min.z).applyMatrix4(gun.matrixWorld).applyMatrix4(inv).multiplyScalar(GU);
  // (which gun: its size in its own frame against the wanted model's — a far gun is drawn at a lower level of detail, fewer vertices, the same size)
  const sizeOf = o => { o.updateMatrixWorld(true); const i = o.matrixWorld.clone().invert(), b = new THREE.Box3(), t = new THREE.Matrix4(); o.traverse(c => { if (!c.isMesh || !c.visible) return; t.multiplyMatrices(i, c.matrixWorld); const P = c.geometry.attributes.position; for (let k = 0; k < P.count; k++) b.expandByPoint(v.fromBufferAttribute(P, k).applyMatrix4(t)); }); return b.getSize(new THREE.Vector3()); };
  const gv = box.getSize(new THREE.Vector3()), wv = sizeOf((await import('/weapon-models.js')).weaponModel(want, 1)), same = ['x', 'y', 'z'].every(k => Math.abs(gv[k] - wv[k]) <= .04 * Math.max(gv[k], wv[k]) + 1e-3);
  const held = (L.lan.players || []).find(x => /darja/i.test(x.name || ''))?.pose?.weapon ?? null;
  return { id: same ? want : 'other (size ' + gv.toArray().map(x => x.toFixed(2)) + ', want ' + wv.toArray().map(x => x.toFixed(2)) + ')', held, dR: +(dR * 100).toFixed(1), dL: +(dL * 100).toFixed(1), frac: +frac.toFixed(3), pitch: +(Math.asin(fwd.y) * 57.3).toFixed(1), ahead: +(mz.clone().sub(pR).dot(fwd) * 100).toFixed(1), pR: pR.toArray().map(x => +(x * 100).toFixed(1)), verts, visible: gun.visible }; }, want);
const rows = [];
try {
  const D = await open('Darja');
  await D.evaluate(() => document.querySelector('[data-start=arena]').click()); await D.waitForTimeout(400); await D.selectOption('#ss-ar-kind', opt.kind || 'dm'); await D.waitForTimeout(200); await D.selectOption('#ss-ar-map', opt.map || 'yard'); await D.selectOption('#ss-ar-bots', '0');
  await D.evaluate(() => document.getElementById('ss-ar-host').click());
  await D.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), null, { timeout: 300000 });
  const code = await D.evaluate(() => __infra.lab.lan.roomCode), B = await open('Bob');
  await B.evaluate(() => document.querySelector('[data-start=join]').click()); await B.waitForSelector('#ss-code'); await B.fill('#ss-jname', 'Bob'); await B.fill('#ss-code', code); await B.evaluate(() => document.getElementById('ss-join').click());
  await B.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), null, { timeout: 300000 }); await B.waitForTimeout(2500);
  for (const P of [D, B]) { if (await P.evaluate(() => { const e = document.getElementById('start-screen'); return !!e && !e.hidden; })) await P.keyboard.press('Escape'); await closeMenus(P); }
  if (opt.team) { await act(D, { type: 'team', team: opt.team }); await act(B, { type: 'team', team: opt.team === 't' ? 'ct' : 't' });
    if (opt.kind === 'defuse') { await act(D, { type: 'settings', rules: { start: 16000 } }); await act(D, { type: 'restart' }); await D.waitForTimeout(3000); }
    await D.waitForTimeout(1500); await closeMenus(D); await closeMenus(B); }
  const spots = [];
  for (const id of GUNS) {
    const kind = await D.evaluate(async id => (await import('/weapons-data.js')).weaponById(id)?.kind || null, id), slot = kind === 'pistol' ? 'secondary' : 'primary';
    const r = id === 'zeus' ? [await act(D, { type: 'buy-zeus' })] : [await act(D, { type: 'loadout', [slot]: id }), await act(D, { type: 'buy', [slot]: id })]; await closeMenus(D);
    for (let i = 0; i < 30; i++) { if (await D.evaluate(id => { const P = __infra.lab.pistol; if (P.current?.id !== id) P.equip(id); return P.current?.id === id; }, id)) break; await D.waitForTimeout(300); }
    const dHeld = await D.evaluate(() => __infra.lab.pistol.current?.id || null); await D.waitForTimeout(2200);   // (the draw over, the pose at Bob's page)
    const dp = await D.evaluate(() => { const c = __infra.camera.position, d = __infra.camera.getWorldDirection(c.clone()); return { x: c.x, y: c.y, z: c.z, dx: d.x, dz: d.z }; });
    // (her right side, ~2 m off, level with the gun; else her left side, then nearer or further round to her front: the first spot with a clear line to the gun. He stands there as a player does: a standing eye, 9.7, over the game's own collision floor, the ground within half a metre of hers. An eye 1.6 under hers, as this check had it, is lower than a standing eye: over Freight Yard's floor at 0 nothing shows, over Dust II's T spawn (floor 46.8) the body the game rebuilds under a teleported eye was looked for under that floor and landed on the level below, y 0: the pictures were taken from under the map)
    const spot = await B.evaluate(async b => { const THREE = await import('/three.module.js'), { floorTop } = await import('/arena-maps.js'), S = __infra.scene, boxes = __infra.lab.arenaScene.boxes, L = Math.hypot(b.dx, b.dz) || 1, fx = b.dx / L, fz = b.dz / L;
      const m = [...__infra.lab.lan.models.values()].find(x => /darja/i.test(x.name || x.pname || '')), own = new Set(); (m?.cs?.g || m?.g)?.traverse(o => own.add(o));
      const meshes = []; S.traverseVisible(o => { if (o.isMesh && !o.isSkinnedMesh && !o.isInstancedMesh && !own.has(o) && o.geometry?.attributes?.position) meshes.push(o); });
      const rc = new THREE.Raycaster(), d = new THREE.Vector3(), T = new THREE.Vector3(b.x + fx * 2, b.y - 2.2, b.z + fz * 2), cam = new THREE.Vector3(); rc.firstHitOnly = true;
      const EYE = 9.7, fD = floorTop(boxes, b.x, b.z, b.y), flAt = () => floorTop(boxes, cam.x, cam.z, b.y + 3), go = (f, r, s) => { cam.set(b.x + fx * f + s * fz * r, 0, b.z + fz * f - s * fx * r); cam.y = flAt() + EYE; return cam; }, look = () => __infra.lab.look(cam.x, cam.z, T.x, T.y, T.z, cam.y);
      for (const [f, r] of [[3, 13], [3, 9], [8, 10], [11, 6], [3, 17]]) for (const s of [1, -1]) { go(f, r, s); if (Math.abs(cam.y - EYE - fD) > 3) continue;   /* (the ground there within half a metre of hers) */ d.subVectors(cam, T); const far = d.length(); d.normalize();
        rc.set(T, d); rc.near = 2.2; rc.far = far; if (rc.intersectObjects(meshes, false)[0]) continue;   // (a wall between, seen from her side…
        rc.set(cam, d.negate()); rc.near = 0; rc.far = far - 2.2; if (rc.intersectObjects(meshes, false)[0]) continue;   // …or from the camera's: a one-sided face only stops a ray from its front)
        look(); return { f, r, s, floor: +(cam.y - EYE).toFixed(1), hers: +fD.toFixed(1) }; }
      go(3, 13, 1); look(); return { f: 3, r: 13, s: 1, blocked: true }; }, dp);
    await B.waitForTimeout(900); let M = await measure(B, id); for (let i = 0; i < 12 && M.id !== id; i++) { await B.waitForTimeout(500); await D.evaluate(id => { const P = __infra.lab.pistol; if (P.current?.id !== id) P.equip(id); }, id); M = await measure(B, id); }   // (the new gun reaches Bob's page with her next poses)
    const c = H[id]?.hands ? (H[id].hands.palmR[0] - H[id].box[0][0]) / (H[id].box[1][0] - H[id].box[0][0]) : null;   // CS2's own: the right palm's share of the gun from the butt (weapon frame: +x the muzzle)
    rows.push({ gun: id, dHeld, ...M, cs2frac: c === null ? null : +c.toFixed(3), r });
    // (CS2 holds every gun two-handed in third person, pistols and the Zeus too: the left palm 3-5 cm off the gun on every one —
    // tools/export-cs2-holds.mjs truth; the Dual Berettas' left hand holds the left gun. Before 1.9.4 the Zeus stood in the AK's
    // rifle stance, its left hand 18 cm off it.)
    check(`${id}: on Bob's screen Darja holds it in her right palm (palm centre ≤ 5 cm from the gun; CS2's 2-4 cm) and her left palm on it (≤ 6 cm)`, M.id === id && M.visible && M.dR <= 5 && M.dL <= 6, JSON.stringify(M));
    // (the Dual Berettas' and the R8's files have no weapon bone on the bore — export-cs2-holds leaves them out: their palm grip stays)
    if (!['elite', 'revolver'].includes(id)) check(`${id}: CS2's hold data for it is installed (holds.json: its world model in CS2's weapon bone frame)`, !!H[id]?.box && !!H[id]?.muzzle);
    if (c !== null) check(`${id}: her right palm where CS2's is along the gun (its share from the butt ${c.toFixed(2)} ± .03)`, Math.abs(M.frac - c) <= .03, `${M.frac}`);
    check(`${id}: the muzzle ahead of her hand`, M.ahead > 5, `ahead ${M.ahead} cm · pitch ${M.pitch}°`);
    const view = await B.evaluate(async b => { const { floorTop } = await import('/arena-maps.js'), c = __infra.camera.position, bx = __infra.lab.arenaScene.boxes, m = [...__infra.lab.lan.models.values()].find(x => /darja/i.test(x.name || x.pname || '')), g = (m?.cs?.g || m?.g)?.position, G = __infra.lab.world.operations.game;
      return { cam: [c.x, c.y, c.z].map(v => +v.toFixed(1)), floorUnder: +floorTop(bx, c.x, c.z, c.y).toFixed(1), top: +floorTop(bx, c.x, c.z, 999).toFixed(1), darjaCam: [b.x, b.y, b.z].map(v => +v.toFixed(1)), darjaFloor: +floorTop(bx, b.x, b.z, b.y).toFixed(1), darjaModel: g ? [g.x, g.y, g.z].map(v => +v.toFixed(1)) : null, phase: G.arena?.phase ?? G.combat?.d?.phase ?? null }; }, dp);
    rows[rows.length - 1].spot = spot; rows[rows.length - 1].view = view; spots.push({ gun: id, ...spot, eyeOver: +(view.cam[1] - view.floorUnder).toFixed(1), under: view.top - view.cam[1] > 1 && view.floorUnder < view.darjaFloor - 3 });
    await B.screenshot({ path: path.join(out, `bob-sees-${id}.jpg`), type: 'jpeg', quality: 85 }); }
  check('Bob stood with a clear line to every gun, and after each picture his eye was a standing eye over the floor he was put on (never under the map)', spots.every(x => !x.blocked && !x.under && Math.abs(x.eyeOver - 9.7) < 1.5), JSON.stringify(spots));
  check('no page errors', !errs.length, errs.slice(0, 4).join(' | '));
} catch (e) { check('ran to the end', false, e.stack || e.message); }
finally { writeFileSync(path.join(out, 'holds.json'), JSON.stringify(rows, null, 1)); console.table(rows.map(({ r, pR, ...x }) => x)); console.log((ok === n ? 'PASS' : 'FAIL') + ': holds of every gun over LAN · ' + ok + '/' + n); for (const b of browsers) await b.close(); server.kill(); process.exitCode = ok === n ? 0 : 1; }
