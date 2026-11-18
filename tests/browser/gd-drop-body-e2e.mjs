// Global Defensive (b13 GUN DROP) in real browsers over LAN, on the CS2 Dust II map file with the imported assets: a G
// drop flies as one rigid body (dist/gd-drop-body.js) — it tumbles, bounces off walls, slides, tips and settles on
// whatever face its motion leaves it on, down stairs too, never with an end through the map. The host (Darja) drops; a
// client (Bob) watches and replays the host's flight from the sent toss. Each drop's motion is recorded frame by frame on
// Bob's page and laid out as a frame sheet (the recorded poses re-posed one by one and photographed). Bob's drawn pose
// must be the host's (it.x / it.oy / it.z / it.q) and the host page's own drawing; E still picks a dropped gun up.
//   GD_MAPS_DIR=<maps> GD_ASSETS_DIR=<assets> node tests/browser/gd-drop-body-e2e.mjs <repo-root> <out-dir>
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import { mkdtempSync, mkdirSync, existsSync, writeFileSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root = '.', out = path.join(os.tmpdir(), 'gd-drop-body-e2e')] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const MAPS = process.env.GD_MAPS_DIR || path.join(root, 'user-maps'), ASSETS = process.env.GD_ASSETS_DIR || path.join(root, 'user-assets');
if (!existsSync(path.join(MAPS, 'dust2.bsp'))) { console.log('SKIP: no Dust II map file in ' + MAPS); process.exit(0); }
const server = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'GDBDY1', HOST_KEY: 'k', GD_MAPS_DIR: MAPS, GD_ASSETS_DIR: ASSETS, CAMPAIGN_SAVE: path.join(mkdtempSync(path.join(os.tmpdir(), 'gdbdy-')), 's.json') }, stdio: ['ignore', 'pipe', 'pipe'] });
process.on('exit', () => { try { server.kill(); } catch {} });
let serr = ''; server.stderr.on('data', d => { serr += d; });
const base = await new Promise((r, j) => { const t = setTimeout(() => j(Error('no server: ' + serr.slice(-300))), 120000); server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) { clearTimeout(t); r('http://127.0.0.1:' + m[1]); } }); });
let ok = 0, n = 0; const errs = []; const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 400) : '')); };
const bw = await chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--mute-audio', '--use-angle=metal'] });
async function open(who) { const p = await (await bw.newContext({ viewport: { width: 1100, height: 700 } })).newPage(); p.on('pageerror', e => errs.push(who + ': ' + e.message)); p.on('dialog', d => d.accept());
  await p.addInitScript(n => { localStorage.setItem('infra-face', 'smile'); localStorage.setItem('infra-name', n); localStorage.setItem('infra-face-name', n); }, who);
  await p.goto(base + '/', { waitUntil: 'domcontentloaded', timeout: 120000 }); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 120000 }); await p.waitForTimeout(800); return p; }
const inArena = () => document.getElementById('ar-load')?.hidden !== false && __infra.lab.arenaScene?.inArena(__infra.camera.position.z);
const HU = 2.54 / 16.5;
const qAng = (a, b) => 2 * Math.acos(Math.min(1, Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]) / (Math.hypot(a[0], a[1], a[2], a[3]) * Math.hypot(b[0], b[1], b[2], b[3]))));
const deg = r => (r * 180 / Math.PI).toFixed(1) + '°';
try {
  const D = await open('Darja'), B = await open('Bob');
  await D.evaluate(() => document.querySelector('[data-start=arena]').click()); await D.waitForTimeout(400); await D.selectOption('#ss-ar-kind', 'practice'); await D.waitForTimeout(300); await D.selectOption('#ss-ar-map', 'dust2'); await D.evaluate(() => { const b = document.getElementById('ss-ar-bots'); if (b) { b.value = '0'; b.dispatchEvent(new Event('change', { bubbles: true })); } });
  await D.evaluate(() => document.getElementById('ss-ar-host').click()); await D.waitForFunction(inArena, null, { timeout: 300000 });
  const code = await D.evaluate(() => __infra.lab.lan.roomCode);
  await B.evaluate(() => document.querySelector('[data-start=join]').click()); await B.waitForSelector('#ss-code'); await B.fill('#ss-jname', 'Bob'); await B.fill('#ss-code', code); await B.evaluate(() => document.getElementById('ss-join').click());
  await B.waitForFunction(inArena, null, { timeout: 300000 }); await B.waitForTimeout(2500);
  for (const P of [D, B]) { if (await P.evaluate(() => { const e = document.getElementById('start-screen'); return !!e && !e.hidden; })) await P.keyboard.press('Escape'); await P.evaluate(() => { try { __infra.lab.arenaUI.buy(false); } catch {} try { if (!document.getElementById('ar-team').hidden) __infra.lab.arenaUI.teamMenu(false); } catch {} }); }
  check('the CS2 Dust II map file is in use (imported map, not the built-in stand-in)', await D.evaluate(async () => { const M = (await import('/arena-maps.js')).ARENA_MAPS.dust2; return !!M.fromFile && !!__infra.lab.arenaScene.boxes.nadeMesh; }));
  check('the CS2 weapon models are the imported ones', await B.evaluate(async () => (await import('/weapon-models.js')).modelFromFile('ak')));
  const act = (p, a) => p.evaluate(a => __infra.lab.lan.act({ type: 'arena', action: a }).then(r => r ?? null, e => ({ error: e.message })), a);
  // Spots: an open flat run, stairs in a landing zone, and a wall 2.5–4 units ahead (a drop into it).
  const spots = await D.evaluate(async () => { const { ARENA } = await import('/facility-layout.js'), { ARENA_MAPS, segmentClear } = await import('/arena-maps.js'), M = ARENA_MAPS.dust2, Bx = __infra.lab.arenaScene.boxes;
    const fl = (x, z) => M.nav ? M.nav.floorAt(x - ARENA.cx, z - ARENA.cz) : 0; let flat = null, wall = null; const stairs = [];
    const starts = [...M.ct, ...M.t]; for (let gx = -12; gx <= 12; gx++) for (let gz = -12; gz <= 12; gz++) starts.push([gx * 22, gz * 22]);
    for (const s of starts) for (let a = 0; a < 8; a++) { const x0 = ARENA.cx + s[0], z0 = ARENA.cz + s[1], f0 = fl(x0, z0); if (!Number.isFinite(f0)) continue;
      const yaw = a * Math.PI / 4, dx = -Math.sin(yaw), dz = -Math.cos(yaw), px = -dz, pz = dx;
      const bx = x0 + px * 9 + dx * 6, bz = z0 + pz * 9 + dz * 6, bf = fl(bx, bz);
      if (!wall && Number.isFinite(bf) && segmentClear(Bx, x0, f0 + 6, z0, x0 + dx * 1.8, f0 + 6, z0 + dz * 1.8) && [1, 6, 12, 18].every(hh => !segmentClear(Bx, x0, f0 + hh, z0, x0 + dx * 4, f0 + hh, z0 + dz * 4)) && segmentClear(Bx, bx, bf + 9.7, bz, x0 + dx * 1.5, f0 + 1, z0 + dz * 1.5)) wall = { x: x0, z: z0, f: f0, yaw, bx, bz, bf, near: 3 };
      let clear = true; for (const h of [2, 6, 12]) for (const o of [-1.5, 1.5]) if (clear && !segmentClear(Bx, x0 + px * o, f0 + h, z0 + pz * o, x0 + px * o + dx * 30, f0 + h, z0 + pz * o + dz * 30)) clear = false;
      if (!clear) continue; const prof = []; for (let d = 0; d <= 30; d += 1) prof.push(fl(x0 + dx * d, z0 + dz * d)); if (prof.some(v => !Number.isFinite(v))) continue;
      const cx2 = x0 + dx * 21 + px * 11, cz2 = z0 + dz * 21 + pz * 11, cf = fl(cx2, cz2); if (!Number.isFinite(cf) || !segmentClear(Bx, cx2, cf + 9.7, cz2, x0 + dx * 21, f0 + 1, z0 + dz * 21)) continue;
      const zone = prof.slice(14, 29), steps = zone.slice(1).filter((v, i) => Math.abs(v - zone[i]) > .25).length, rise = Math.max(...zone) - Math.min(...zone);
      if (!flat && prof.every(v => Math.abs(v - f0) < .2)) flat = { x: x0, z: z0, f: f0, yaw, bx: cx2, bz: cz2, bf: cf, near: 21 };
      if (prof.slice(0, 12).every(v => Math.abs(v - f0) < .3) && steps >= 2 && rise > .8 && rise < 5 && stairs.length < 4) stairs.push({ x: x0, z: z0, f: f0, yaw, bx: cx2, bz: cz2, bf: cf, near: 21, rise: +rise.toFixed(2), steps }); }
    return { flat, stairs, wall }; });
  check('spots found on Dust II: an open flat run, stairs in a landing zone, a wall ahead', !!spots.flat && spots.stairs.length > 0 && !!spots.wall, JSON.stringify({ flat: !!spots.flat, stairs: spots.stairs.length, wall: !!spots.wall }));
  await act(B, { type: 'loadout', primary: 'famas', secondary: 'p250' });   // (Bob carries guns of his own: a drop that comes his way is not his by walking over it — CS2's walk-over fills an empty slot)
  const ITEM = { ak: 'primary', sniper: 'primary', deagle: 'secondary', m4: 'primary', negev: 'primary' };
  async function dropOnce(spot, id, extra = {}) {
    await act(D, { type: 'loadout', ...(ITEM[id] === 'secondary' ? { secondary: id } : { primary: id }) }); await D.waitForTimeout(250);
    await D.evaluate(s => { const y = s.f + 9.7; __infra.lab.look(s.x, s.z, s.x - Math.sin(s.yaw) * 30, y, s.z - Math.cos(s.yaw) * 30, y); }, spot);
    await B.evaluate(s => { const y = s.bf + 9.7, tx = s.x - Math.sin(s.yaw) * s.near, tz = s.z - Math.cos(s.yaw) * s.near; __infra.lab.look(s.bx, s.bz, tx, s.f + .5, tz, y); }, spot);
    await D.waitForTimeout(700);
    await B.evaluate(() => { const W = window; W.__rec = {}; const known = new Set(); for (const o of __infra.lab.arenaScene.group.children) if (o.userData.gid) known.add(o.userData.gid); W.__known = known; W.__recOn = true;
      const loop = () => { if (!W.__recOn) return; const t = performance.now(); for (const o of __infra.lab.arenaScene.group.children) { const g = o.userData.gid; if (!g || W.__known.has(g)) continue; (W.__rec[g] ??= []).push([t, o.quaternion.x, o.quaternion.y, o.quaternion.z, o.quaternion.w, o.position.x, o.position.y, o.position.z]); } requestAnimationFrame(loop); }; requestAnimationFrame(loop); });
    const before = await D.evaluate(() => (__infra.lab.world.operations.game.combat.ground || []).map(x => x.id));
    const r = await act(D, { type: 'drop', slot: ITEM[id], dx: -Math.sin(spot.yaw), dy: 0, dz: -Math.cos(spot.yaw), vx: extra.run ? -Math.sin(spot.yaw) * extra.run : 0, vy: extra.vy || 0, vz: extra.run ? -Math.cos(spot.yaw) * extra.run : 0 });
    if (extra.away) await D.evaluate(s => { __infra.lab.look(s.x, s.z, s.x + 10, s.f + 9.7, s.z, s.f + 9.7); }, extra.away);   // (she steps aside: a gun bouncing back to her feet is hers again by walking over it — CS2's walk-over)
    const it = await D.waitForFunction(b => (__infra.lab.world.operations.game.combat.ground || []).find(x => !b.includes(x.id)) || null, before, { timeout: 5000 }).then(h => h.jsonValue()).catch(() => null);
    if (!it) return { it: null, r };
    await B.waitForTimeout((it.fly?.ms || 900) + 1200); await B.evaluate(() => { window.__recOn = false; });
    const meshOf = p => p.evaluate(id => { for (const o of __infra.lab.arenaScene.group.children) if (o.userData.gid === id) return [o.quaternion.x, o.quaternion.y, o.quaternion.z, o.quaternion.w, o.position.x, o.position.y, o.position.z]; return null; }, it.id);
    const mb = await meshOf(B), md = await meshOf(D), seenB = await B.evaluate(id => (__infra.lab.world.operations.game.combat.ground || []).find(x => x.id === id) || null, it.id), rec = await B.evaluate(id => window.__rec[id] || [], it.id);
    // how deep any part of the body is in the map at its rest (the page's own copy of the map: gd-drop-body's samples)
    const depth = await D.evaluate(async it => { const Bd = await import('/gd-drop-body.js'), P = await import('/gd-drop-phys.js'), W = await import('/weapons-data.js'), def = Bd.bodyDef(it.item, W.weaponById(it.item)?.kind), w = Bd.mapWorld(__infra.lab.arenaScene.boxes, __infra.lab.arenaScene.bounds), C = new Float64Array(4), Pv = new Float64Array(4); let m = 0;
      for (let s = 0; s < def.N; s++) { const v = P.qRot(it.q, [def.SP[s * 3] + def.c[0], def.SP[s * 3 + 1] + def.c[1], def.SP[s * 3 + 2] + def.c[2]]); Pv[0] = it.x + v[0]; Pv[1] = it.oy + v[1]; Pv[2] = it.z + v[2]; Pv[3] = def.SR[s] * .9; if (w.contactV(Pv, C)) m = Math.max(m, C[3] - def.SR[s] * .1); } return m; }, it);
    // the drawn body's lowest point (the imported model's own box) against the floor it rests on, through the recording
    const sink = await B.evaluate(async ([id, item, fy]) => { const P = await import('/gd-drop-phys.js'), Wd = await import('/weapons-data.js'), S = P.restShape(item, Wd.weaponById(item)?.kind);
      let m = Infinity; for (const f of (window.__rec[id] || [])) m = Math.min(m, f[6] - P.liftOf(S, [f[1], f[2], f[3], f[4]]) - fy); return m; }, [it.id, it.item, extra.floor ?? (it.y || 0)]);
    // every frame Bob drew lies on the host's flight (the page's replay of the toss — gd-drop-body), not snapped or jumped:
    // its distance to the nearest point of that flight (position, and turn) — the last quarter second eases onto it.y/q
    const dev = await B.evaluate(async ([id, it]) => { const Bd = await import('/gd-drop-body.js'), W = await import('/weapons-data.js'), R = Bd.bodyReplay(__infra.lab.arenaScene.boxes, __infra.lab.arenaScene.bounds, it.item, W.weaponById(it.item)?.kind, it.fly, __infra.lab.world.operations.game.combat.ground, k => W.weaponById(k)?.kind);
      const rec = window.__rec[id] || [], F = R.F, ang = (a, b) => 2 * Math.acos(Math.min(1, Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]))); let worstD = 0, worstA = 0, lastK = 0, skip = 0;
      for (const f of rec) { let best = Infinity, bk = 0, bd = 0; for (let k = 0; k < Math.max(1, R.n); k++) { const o = k * 7, p = Math.min(R.n, k + 1) * 7, ex = F[p] - F[o], ey = F[p + 1] - F[o + 1], ez = F[p + 2] - F[o + 2], L2 = ex * ex + ey * ey + ez * ez, a = L2 > 1e-12 ? Math.max(0, Math.min(1, ((f[5] - F[o]) * ex + (f[6] - F[o + 1]) * ey + (f[7] - F[o + 2]) * ez) / L2)) : 0;   /* (the nearest point of each step's segment) */
          const d = Math.hypot(f[5] - F[o] - ex * a, f[6] - F[o + 1] - ey * a, f[7] - F[o + 2] - ez * a), sq = F[o + 3] * F[p + 3] + F[o + 4] * F[p + 4] + F[o + 5] * F[p + 5] + F[o + 6] * F[p + 6] < 0 ? -1 : 1, qq = [0, 1, 2, 3].map(i => F[o + 3 + i] * (1 - a) + sq * F[p + 3 + i] * a), ql = Math.hypot(...qq), sc = d + 2 * ang([f[1], f[2], f[3], f[4]], qq.map(v => v / ql));   /* (matched on place and turn together: a body tipping over in place keeps its origin) */
          if (sc < best - 1e-9) { best = sc; bk = k + a; bd = d; } }
        const k0 = Math.min(R.n, Math.floor(bk)), k1 = Math.min(R.n, k0 + 1), a = bk - k0, sg = F[k0 * 7 + 3] * F[k1 * 7 + 3] + F[k0 * 7 + 4] * F[k1 * 7 + 4] + F[k0 * 7 + 5] * F[k1 * 7 + 5] + F[k0 * 7 + 6] * F[k1 * 7 + 6] < 0 ? -1 : 1, q = [0, 1, 2, 3].map(i => F[k0 * 7 + 3 + i] * (1 - a) + sg * F[k1 * 7 + 3 + i] * a), ql = Math.hypot(...q), an = ang([f[1], f[2], f[3], f[4]], q.map(v => v / ql));   /* (its turn there: the steps' nlerp, as poseAt draws it) */
        worstD = Math.max(worstD, bd); worstA = Math.max(worstA, an); if (bk - lastK > 12) skip++; lastK = Math.max(lastK, bk); }
      return { d: worstD, a: worstA, skip, steps: R.n }; }, [it.id, it]);
    const gone = { d: await D.evaluate(id => (__infra.lab.world.operations.game.combat.ground || []).some(x => x.id === id), it.id), b: !!seenB };
    return { it, mb, md, seenB, rec, spot, depth, sink, dev, gone };
  }
  async function sheet(name, d) { const R = d.rec; if (R.length < 4) return 0; const fin = R[R.length - 1];
    await B.evaluate(([s, f, fromDropper]) => { if (fromDropper) { __infra.lab.look(s.x + Math.sin(s.yaw) * 1.5, s.z + Math.cos(s.yaw) * 1.5, f[5], f[6], f[7], s.f + 13); return; } const a = Math.atan2(s.bx - f[5], s.bz - f[7]); __infra.lab.look(f[5] + Math.sin(a) * 7, f[7] + Math.cos(a) * 7, f[5], f[6], f[7], s.bf + 9.7); }, [d.spot, fin, !!d.fromDropper]); await B.waitForTimeout(800);   // (a wall drop: seen from over the dropper's shoulder)
    const t0 = R[0][0], t1 = R[R.length - 1][0], tl = d.it.fly.t1 ? t0 + d.it.fly.t1 * 1000 - 150 : t0, pick = []; for (let k = 0; k < 10; k++) { const tt = tl + (Math.min(t1, t0 + d.it.fly.ms + 100) - tl) * k / 9; let best = 0; for (let i = 0; i < R.length; i++) if (Math.abs(R[i][0] - tt) < Math.abs(R[best][0] - tt)) best = i; pick.push(best); }
    await B.evaluate(id => { for (const o of __infra.lab.arenaScene.group.children) if (o.userData.gid && o.userData.gid !== id && o.visible) { o.visible = false; o.userData.sheetHid = true; } }, d.it.id);
    const shots = []; for (const i of pick) { await B.evaluate(([id, f]) => { for (const o of __infra.lab.arenaScene.group.children) if (o.userData.gid === id) { o.quaternion.set(f[1], f[2], f[3], f[4]); o.position.set(f[5], f[6], f[7]); } }, [d.it.id, R[i]]);
      await B.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))); shots.push({ t: Math.round(R[i][0] - t0), png: (await B.screenshot({ type: 'png', clip: { x: 300, y: 175, width: 500, height: 350 } })).toString('base64') }); }
    await B.evaluate(([id, f]) => { for (const o of __infra.lab.arenaScene.group.children) if (o.userData.gid === id) { o.quaternion.set(f[1], f[2], f[3], f[4]); o.position.set(f[5], f[6], f[7]); } }, [d.it.id, fin]);
    await B.evaluate(() => { for (const o of __infra.lab.arenaScene.group.children) if (o.userData.sheetHid) { o.visible = true; delete o.userData.sheetHid; } });
    const S = await (await bw.newContext({ viewport: { width: 1250, height: 760 } })).newPage();
    await S.setContent(`<body style="margin:0;background:#111;color:#eee;font:13px sans-serif"><div style="padding:6px 8px">${name} — ${d.it.item} · rigid body (b13) · first touch ${d.it.fly.t1}s · at rest ${d.it.fly.ms} ms · ${R.length} frames recorded on the LAN client (ms after the drop)</div><div style="display:grid;grid-template-columns:repeat(5,246px);gap:4px;padding:4px">${shots.map(s => `<div><img style="width:246px;height:172px;display:block" src="data:image/png;base64,${s.png}"><div>${s.t} ms</div></div>`).join('')}</div></body>`);
    await S.waitForFunction(() => [...document.images].every(i => i.complete && i.naturalWidth > 0), null, { timeout: 15000 }).catch(() => {}); await S.waitForTimeout(300);
    await S.screenshot({ path: path.join(out, name + '.png') }); await S.close(); return shots.length; }
  const results = [];
  for (const [k, id] of ['ak', 'sniper', 'deagle', 'negev', 'm4'].entries()) { const d = await dropOnce(spots.flat, id, k === 4 ? { run: 240 * HU, floor: spots.flat.f } : { floor: spots.flat.f }); if (d.it) results.push([k === 4 ? 'flat-running' : 'flat', d]); else check('dropped ' + id, false, JSON.stringify(d.r)); }
  const jt = await dropOnce(spots.flat, 'ak', { vy: 301.993 * HU, floor: spots.flat.f }); if (jt.it) results.push(['jump-throw', jt]);
  let st = null; for (const s of spots.stairs) { const d = await dropOnce(s, 'ak'); if (!d.it) continue; results.push(['stairs', d]); st ??= d; if (Math.abs(d.it.y - s.f) > .3) { st = d; break; } }
  const wl = spots.wall ? await dropOnce(spots.wall, 'sniper', { run: 200 * HU, away: spots.flat }) : null; if (wl?.it) results.push(['into-a-wall', wl]);
  for (const [nm, d] of results) { const it = d.it, q = it.q;
    check(`${nm} (${it.item}): a rigid-body toss (fly.b); the client drew exactly the host's rest pose — origin and turn (LAN, no jitter)`, it.fly?.b === 1 && d.mb && d.md && qAng(q, d.mb) < .01 && qAng(d.mb, d.md) < .01 && Math.hypot(d.mb[4] - it.x, d.mb[5] - it.oy, d.mb[6] - it.z) < .01 && Math.hypot(d.mb[4] - d.md[4], d.mb[5] - d.md[5], d.mb[6] - d.md[6]) < .01,
      (d.mb && d.md ? '' : 'on the ground: host ' + !!d.gone?.d + ' client ' + !!d.gone?.b + ' · ') + 'client vs host ' + (d.mb && d.md ? deg(qAng(d.mb, d.md)) + ' / ' + Math.hypot(d.mb[4] - d.md[4], d.mb[5] - d.md[5], d.mb[6] - d.md[6]).toFixed(4) : 'missing') + ' · ' + d.rec.length + ' frames · ' + it.fly.ms + ' ms');
    check(`${nm}: the client's own copy of the item carries the same pose`, d.seenB && JSON.stringify(d.seenB.q) === JSON.stringify(q) && d.seenB.oy === it.oy);
    check(`${nm}: at rest no part of it is in the map (its box's samples against CS2's triangles)`, d.depth < .03, 'deepest ' + d.depth.toFixed(3));
    check(`${nm}: every frame the client drew lies on the host's flight (≤ 0.05 u, ≤ 3° from it; no step of it skipped) — replayed, never snapped`, d.dev.d < .05 && d.dev.a < .053 && d.dev.skip === 0, `worst ${d.dev.d.toFixed(3)} u · ${deg(d.dev.a)} · skips ${d.dev.skip} · ${d.dev.steps} steps`);
    if (nm.startsWith('flat') || nm === 'jump-throw') check(`${nm}: no end of it sinks into the floor on the way (the drawn body's lowest point against the map's floor there — it may come to rest on the guns lying there; its hull's edges are rounded by ≤ 0.2 u)`, d.sink > -.2, 'lowest point ' + d.sink.toFixed(3) + ' u from the floor at worst'); }
  const faces = results.filter(([nm]) => nm.startsWith('flat')).map(([, d]) => { const up = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map(e => { const q = d.it.q, x = q[0], y = q[1], z = q[2], w = q[3]; const v = e; const tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]); return v[1] + w * ty + z * tx - x * tz; }); return up.map(v => v.toFixed(2)).join(','); });
  check('flat drops of the thin guns (AK, AWP, Deagle, M4) rest on a side (the model\'s x axis up or down); the Negev, as wide as it is tall, on any face', faces.every((f, i) => results.filter(([nm]) => nm.startsWith('flat'))[i][1].it.item === 'negev' || Math.abs(+f.split(',')[0]) > .9), faces.join(' | '));
  if (results.find(r => r[0] === 'flat')) await sheet('drop-body-flat', results.find(r => r[0] === 'flat')[1]);
  if (results.find(r => r[0] === 'flat-running')) await sheet('drop-body-running', results.find(r => r[0] === 'flat-running')[1]);
  if (jt.it) await sheet('drop-body-jump-throw', jt);
  if (st) { const tilt = Math.abs(st.it.y - st.spot.f); check('stairs: it comes to rest on the steps (its own contacts — no end in a step)', st.depth < .03, 'floor ' + st.it.y.toFixed(2) + ' vs the top ' + st.spot.f.toFixed(2) + ' · Δ ' + tilt.toFixed(2)); await sheet('drop-body-stairs', st); }
  else check('a drop on stairs', false, spots.stairs.length + ' stair spots');
  if (wl?.it) { const W0 = spots.wall, fwd = (wl.it.x - W0.x) * -Math.sin(W0.yaw) + (wl.it.z - W0.z) * -Math.cos(W0.yaw), side = await D.evaluate(async ([w, it]) => (await import('/arena-maps.js')).segmentClear(__infra.lab.arenaScene.boxes, w.x, w.f + 1.5, w.z, it.x, it.y + .5, it.z), [W0, wl.it]);
    check('into a wall 3–4 u ahead (running at it): the AWP bounces off and lies on this side of it (in sight from where it was dropped), clear of it', wl.depth < .03 && side && fwd < 4, 'rests ' + fwd.toFixed(2) + ' u ahead of the dropper (the wall at 1.8–4)'); wl.fromDropper = true; await sheet('drop-body-wall', wl); }
  else check('a drop into a wall', false);
  // E still finds a dropped gun however it lies
  { const d = results[0][1], it = d.it, p0 = { x: it.x + 4, z: it.z + 1 };
    await D.evaluate(([s, it]) => { __infra.lab.look(s.x, s.z, it.x, (it.y || 0) + .3, it.z); }, [p0, it]); await D.waitForTimeout(700);
    const look = await D.evaluate(() => { const v = new (__infra.camera.position.constructor)(0, 0, -1).applyQuaternion(__infra.camera.quaternion); return { dx: v.x, dy: v.y, dz: v.z }; });
    await act(D, { type: 'pickup', id: it.id, use: 1, swap: true, ...look }); await D.waitForTimeout(600);
    check('E picks up a dropped gun lying in its rigid-body pose', !(await D.evaluate(id => (__infra.lab.world.operations.game.combat.ground || []).some(x => x.id === id), it.id)), it.id + ' (' + it.item + ')'); }
  // the client's frame cost while 6 guns fly at once (each replayed a few steps a frame)
  { await B.evaluate(s => { const y = s.bf + 9.7; __infra.lab.look(s.bx, s.bz, s.x, s.f + .5, s.z, y); }, spots.flat);
    await B.evaluate(() => { const W = window; W.__ft = []; let last = performance.now(); W.__ftOn = true; const f = () => { if (!W.__ftOn) return; const t = performance.now(); W.__ft.push(t - last); last = t; requestAnimationFrame(f); }; requestAnimationFrame(f); });
    await B.waitForTimeout(1500); const base0 = await B.evaluate(() => { const a = window.__ft.slice(10); window.__ft = []; return a; });
    for (const id of ['ak', 'sniper', 'negev', 'm4', 'ak', 'sniper']) { await act(D, { type: 'loadout', primary: id }); await act(D, { type: 'drop', slot: 'primary', dx: -Math.sin(spots.flat.yaw), dy: 0, dz: -Math.cos(spots.flat.yaw), vx: 0, vy: 0, vz: 0 }); }
    await B.waitForTimeout(2500); const during = await B.evaluate(() => { window.__ftOn = false; return window.__ft; });
    const p = (a, q) => { const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * q))] || 0; };
    check('client frame cost while 6 dropped guns fly at once (the replay steps them a few a frame): p95 within 4 ms of the same view without', p(during, .95) < p(base0, .95) + 4, `p50 ${p(base0, .5).toFixed(1)} → ${p(during, .5).toFixed(1)} ms · p95 ${p(base0, .95).toFixed(1)} → ${p(during, .95).toFixed(1)} ms · worst ${Math.max(...during).toFixed(1)} ms`); }
  check('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  writeFileSync(path.join(out, 'drops.json'), JSON.stringify(results.map(([nm, d]) => ({ nm, item: d.it.item, id: d.it.id, x: d.it.x, oy: d.it.oy, z: d.it.z, y: d.it.y, q: d.it.q, fly: d.it.fly, frames: d.rec.length, client: d.mb, host: d.md, depth: d.depth, sink: d.sink, dev: d.dev, rec: d.rec })), null, 1));
} catch (e) { check('ran', false, e.stack || e.message); }
console.log(ok + '/' + n); await bw.close().catch(() => {}); server.kill(); process.exit(ok === n ? 0 : 1);
