// b12 knife over LAN in real browsers (muted), on a CS2 map file with the imported assets: a knife's hit on the world is
// CS2's — Weapon_Knife.HitWall, the surface's impact sound and particles, the ManhackCut slash mark (knife_scuff) — and on
// a player Weapon_Knife.Stab + the blood; a miss only the whoosh. The swinger (host, T) and an onlooker (guest, CT): for
// each surface family found on the map (concrete, metal, wood, glass, and any other) the host slashes it from in reach
// while the guest stands a few metres behind looking at the spot; then a stab on the guest, then a swing at the air.
// Every page's gd-sounds.js tap (setGdTap) logs the knife / impact events with their final level and distance — nothing
// is heard (--mute-audio). Frames of every hit from both computers go into a sheet (ffmpeg). The round's freeze time is 0.
//   GD_MAPS_DIR=<maps> GD_ASSETS_DIR=<assets> [MAP=dust2] node tests/browser/gd-knife-fx-lan-e2e.mjs <repo-root> <out-dir>
import { chromium } from 'playwright-core'; import { spawn, spawnSync } from 'node:child_process'; import { mkdtempSync, mkdirSync, existsSync, writeFileSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root = '.', out = path.join(os.tmpdir(), 'gd-knife-fx-e2e')] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const MAPS = process.env.GD_MAPS_DIR || path.join(root, 'user-maps'), ASSETS = process.env.GD_ASSETS_DIR || path.join(root, 'user-assets'), MAP = process.env.MAP || 'dust2';
if (!existsSync(path.join(MAPS, MAP + '.bsp')) && !existsSync(path.join(MAPS, MAP + '.glb'))) { console.log('SKIP: no ' + MAP + ' map file in ' + MAPS); process.exit(0); }
const HU = 2.54 / 16.5;
const server = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'GDKNFX', HOST_KEY: 'k', GD_MAPS_DIR: MAPS, GD_ASSETS_DIR: ASSETS, CAMPAIGN_SAVE: path.join(mkdtempSync(path.join(os.tmpdir(), 'gdkf-')), 's.json') }, stdio: ['ignore', 'pipe', 'pipe'] });
process.on('exit', () => { try { server.kill(); } catch {} });
let serr = ''; server.stderr.on('data', d => { serr += d; });
const base = await new Promise((r, j) => { const t = setTimeout(() => j(Error('no server: ' + serr.slice(-300))), 120000); server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) { clearTimeout(t); r('http://127.0.0.1:' + m[1]); } }); });
const browsers = [], launch = () => chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--mute-audio', '--use-angle=metal', '--autoplay-policy=no-user-gesture-required'] });
let ok = 0, n = 0; const errs = []; const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 400) : '')); };
async function open(who) { const bw = await launch(); browsers.push(bw); const p = await (await bw.newContext({ viewport: { width: 960, height: 600 } })).newPage(); p.on('pageerror', e => errs.push(who + ': ' + e.message)); p.on('dialog', d => d.accept());
  await p.addInitScript(([n, pr]) => { localStorage.setItem('infra-face', 'smile'); localStorage.setItem('infra-name', n); localStorage.setItem('infra-face-name', n); if (pr) localStorage.setItem('infra-player-preferences', JSON.stringify({ graphics: pr === 'Very Low' ? 'Low' : pr, gdPreset: pr })); }, [who, process.env.PRESET || '']);   // (review: PRESET=Low / Medium / Very Low — the graphics preset, as gd-perf-stress.mjs sets it)
  await p.goto(base + '/', { waitUntil: 'domcontentloaded', timeout: 120000 }); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 120000 }); await p.waitForTimeout(800);
  await p.evaluate(async () => { const m = await import('/gd-sounds.js'); globalThis.__ks = []; m.setGdTap((id, gain, hu, occ, o) => { if (/^(knife|impact)\./.test(id)) __ks.push({ id, gain: +gain.toFixed(4), hu: Math.round(hu), src: o?.src ?? null, at: o?.at ? [+o.at.x.toFixed(1), +o.at.y.toFixed(1), +o.at.z.toFixed(1)] : null, t: Math.round(performance.now()) }); }); });
  return p; }
const act = (p, a) => p.evaluate(a => __infra.lab.lan.send({ type: 'arena', action: a }), a);
const take = p => p.evaluate(() => __ks.splice(0));
const shot = (p, f) => p.screenshot({ path: path.join(out, f) }).then(() => f);

const host = await open('Host'), guest = await open('Guest');
await host.evaluate(() => document.querySelector('[data-start=arena]').click()); await host.waitForTimeout(400); await host.selectOption('#ss-ar-kind', 'defuse');
await host.selectOption('#ss-ar-map', MAP); await host.selectOption('#ss-ar-bots', '0'); await host.evaluate(() => document.getElementById('ss-ar-host').click());
await host.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.world.operations.game.combat?.d?.teams?.host, null, { timeout: 300000 });
const code = await host.evaluate(() => __infra.lab.lan.roomCode);
await guest.evaluate(() => document.querySelector('[data-start=join]').click()); await guest.waitForSelector('#ss-code'); await guest.fill('#ss-jname', 'Guest'); await guest.fill('#ss-code', code); await guest.evaluate(() => document.getElementById('ss-join').click());
await guest.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.world.operations.game.combat?.d?.teams?.guest && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), null, { timeout: 300000 });
const mi = await guest.evaluate(async map => { const { ARENA_MAPS } = await import('/arena-maps.js'), S = await import('/gd-sounds.js'); await S.loadGdOverrides?.(); let tris = 0; __infra.lab.arenaScene?.group?.traverse?.(o => { if (o.isMesh && o.geometry?.index) tris += o.geometry.index.count / 3; });
  return { fromFile: !!ARENA_MAPS[map].fromFile, tris: Math.round(tris), cs2: ['knife.hitwall', 'knife.stab', 'knife.hit', 'impact.metal'].map(id => id + ':' + !!S.gdEvent?.(id)?.cs2).join(' ') }; }, MAP);
check('the CS2 ' + MAP + ' map file and the imported CS2 knife sounds are in use', mi.fromFile && /knife\.hitwall:true/.test(mi.cs2) && /knife\.stab:true/.test(mi.cs2), JSON.stringify(mi));
await act(host, { type: 'team', team: 't' }); await act(guest, { type: 'team', team: 'ct' }); await host.waitForTimeout(800);
await act(host, { type: 'settings', freeze: 0 }); await act(host, { type: 'start-match' });
await host.waitForFunction(() => __infra.lab.world.operations.game.arena.lobby?.started && __infra.lab.world.operations.game.combat.d.round.phase === 'live', null, { timeout: 20000 });
await guest.waitForFunction(() => __infra.lab.world.operations.game.combat.d.round.phase === 'live', null, { timeout: 20000 });
for (const p of [host, guest]) await p.evaluate(() => { if (!document.getElementById('ar-team').hidden) __infra.lab.arenaUI.teamMenu(false); });
const cs2Tex = await Promise.all([host, guest].map(p => p.waitForFunction(() => __gdKnifeFx?.stats?.cs2, null, { timeout: 8000 }).then(() => true).catch(() => false)));
check('both computers draw CS2\'s own knife_scuff marks (tools/import-cs2-knifefx.mjs)', cs2Tex.every(Boolean), JSON.stringify(cs2Tex));

// The surfaces: random standing spots on the map's walking floor, 16 directions level and a little down, a slash's reach.
const spots = await host.evaluate(async () => { const { ARENA } = await import('/facility-layout.js'), { ARENA_MAPS, bulletPath, BulletPath, floorTop } = await import('/arena-maps.js'), { impactOf } = await import('/gd-impacts.js'), { KNIFE } = await import('/weapons-data.js');
  const G = __infra.lab.world.operations.game, M = ARENA_MAPS[G.arena.map], B = __infra.lab.arenaScene.boxes, P = new BulletPath(), R = KNIFE.light.range * .8, found = {}; let lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
  for (const b of B) { if (!Number.isFinite(b.minX + b.maxX + b.minZ + b.maxZ)) continue; lo[0] = Math.min(lo[0], b.minX); lo[1] = Math.min(lo[1], b.minZ); hi[0] = Math.max(hi[0], b.maxX); hi[1] = Math.max(hi[1], b.maxZ); }
  let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, want = ['concrete', 'metal', 'wood', 'glass', 'plaster', 'tile', 'dirt'];
  for (let k = 0; k < 6000 && want.some(w => !found[w]); k++) { const x = lo[0] + (hi[0] - lo[0]) * rnd(), z = lo[1] + (hi[1] - lo[1]) * rnd(), nf = M.nav?.floorAt?.(x - ARENA.cx, z - ARENA.cz); if (!Number.isFinite(nf)) continue;
    const fl = floorTop(B, x, z, nf + 3); if (!Number.isFinite(fl) || Math.abs(fl - nf) > 2) continue; const ey = fl + 9.7;
    for (let a = 0; a < 16; a++) for (const pt of [0, -.3]) { const yaw = a / 16 * Math.PI * 2, dx = -Math.sin(yaw) * Math.cos(pt), dy = Math.sin(pt), dz = -Math.cos(yaw) * Math.cos(pt); const r = bulletPath(B, x, ey, z, dx, dy, dz, R, 0, P);
      if (!(r.stop > 2.5 && r.stop < R)) continue; const b = r.stopBox, mat = b?.surf || b?.mat || null, kind = impactOf(mat); if (found[kind] || (kind === 'glass' && b?.mover == null)) continue;
      const back = bulletPath(B, x, ey, z, -dx, 0, -dz, 2, 0, new BulletPath()); if (back.stop < 1.5) continue;
      found[kind] = { kind, mat, mover: b?.mover != null, x, y: ey, z, tx: x + dx * r.stop, ty: ey + dy * r.stop, tz: z + dz * r.stop, dx, dz, t: r.stop }; } }
  return found; });
check('surfaces found on ' + MAP + ': ' + Object.keys(spots).join(', '), ['concrete', 'metal', 'wood'].every(k => spots[k]), JSON.stringify(Object.values(spots).map(s => [s.kind, s.mat])));
await host.evaluate(() => { __infra.lab.pistol.equip('knife'); }); await host.waitForTimeout(1300);
const sheet = [], rows = {};
for (const sp of Object.values(spots)) {
  await host.evaluate(s => { __infra.lab.look(s.x, s.z, s.tx, s.ty, s.tz, s.y); }, sp);
  await guest.evaluate(s => { const bx = s.x - s.dx * 30, bz = s.z - s.dz * 30; __infra.lab.look(bx + s.dz * 4, bz - s.dx * 4, s.tx, s.ty, s.tz, s.y); }, sp);   // (the onlooker: 30 units behind, a little aside, looking at the spot)
  await host.waitForTimeout(700); if (await host.evaluate(() => __infra.lab.pistol.current?.kind !== 'knife')) { await host.evaluate(() => __infra.lab.pistol.equip('knife')); await host.waitForTimeout(1300); }
  await take(host); await take(guest); const g0 = await guest.evaluate(() => __gdKnifeFx.stats.remote), m0 = await host.evaluate(() => __gdKnifeFx.stats.local), hc0 = await host.evaluate(() => { const s = __gdKnifeFx.stats; return { c: s.cuts, k: s.skipped }; }), gc0 = await guest.evaluate(() => { const s = __gdKnifeFx.stats; return { c: s.cuts, k: s.skipped }; });   // (b13 review: this hit's own mark / fit-skip on each computer)
  await host.mouse.move(480, 300); await host.mouse.down(); await host.mouse.up();
  await host.waitForTimeout(130); const f1 = await shot(host, `host-${sp.kind}-130ms.png`);
  await guest.waitForFunction(r0 => __gdKnifeFx.stats.remote > r0, g0, { timeout: 3000 }).catch(() => {}); await guest.waitForTimeout(140); const f2 = await shot(guest, `guest-${sp.kind}.png`);
  await host.waitForTimeout(250); const f3 = await shot(host, `host-${sp.kind}-mark.png`); await host.waitForTimeout(500);
  const hs = await take(host), gs = await take(guest), hst = await host.evaluate(() => __gdKnifeFx.stats), gst = await guest.evaluate(() => __gdKnifeFx.stats);
  const fam = await host.evaluate(async m => (await import('/gd-sounds.js')).impactFamily(m), sp.mat);
  rows[sp.kind] = { sp, hs, gs, host: hst, guest: gst, fam }; sheet.push(f1, f2, f3);
  check(`[${sp.kind} · ${sp.mat}] the swinger: HitWall (yours) and ${'impact.' + fam} at the hit, the mark${sp.mover ? ' (a mover: none)' : ''}`, hst.local === m0 + 1 && hs.some(e => e.id === 'knife.hitwall' && e.src === 'me') && hs.some(e => e.id === 'impact.' + fam) && (sp.mover || hst.cuts - hc0.c + hst.skipped - hc0.k === 1), JSON.stringify({ hs, last: hst.last, marks: hst.marks, cut: hst.cuts - hc0.c, skipped: hst.skipped - hc0.k, fit: hst.lastCut }));
  if (!sp.mover) check(`[${sp.kind}] the onlooker fits the host's mark the same way (b13 knifedecal: a mark on both or, on a see-through face, on neither)`, gst.cuts - gc0.c === hst.cuts - hc0.c && gst.skipped - gc0.k === hst.skipped - hc0.k && (gst.cuts - gc0.c === 0 || JSON.stringify(gst.lastCut?.crop) === JSON.stringify(hst.lastCut?.crop)), JSON.stringify({ host: [hst.cuts - hc0.c, hst.skipped - hc0.k, hst.lastCut?.crop], guest: [gst.cuts - gc0.c, gst.skipped - gc0.k, gst.lastCut?.crop] }));
  check(`[${sp.kind}] the onlooker (≈30 units away) gets the host's record: HitWall at the swinger, the impact at the hit`, gst.remote === g0 + 1 && gs.some(e => e.id === 'knife.hitwall' && e.src === 'host' && e.gain > 0) && gs.some(e => e.id === 'impact.' + fam), JSON.stringify(gs));
}
// A stab on the guest (front), then a swing at the air.
const meet = await host.evaluate(() => { const c = __infra.camera.position; return { x: c.x, y: c.y, z: c.z }; });
await guest.evaluate(m => { __infra.lab.look(m.x + 4, m.z, m.x, m.y, m.z, m.y); }, meet); await host.evaluate(m => { __infra.lab.look(m.x, m.z, m.x + 4, m.y - .8, m.z, m.y); }, meet);
await host.waitForTimeout(1200); await take(host); await take(guest);
const hp0 = await guest.evaluate(() => __infra.lab.world.operations.game.combat.hp?.guest ?? 100);
await host.mouse.down({ button: 'right' }); await host.mouse.up({ button: 'right' }); await host.waitForTimeout(160); sheet.push(await shot(host, 'host-player-stab.png'));
await guest.waitForTimeout(300); const gStab = await take(guest), hp1 = await guest.evaluate(() => __infra.lab.world.operations.game.combat.hp?.guest ?? 100), bl = await guest.evaluate(() => __infra.lab.world.operations.game.combat.bl?.at(-1) || null);
check('a stab on the guest: the host\'s blood record (knife, stab) and the guest\'s HP drop', bl?.kn === 1 && bl?.ka === 1 && hp1 < hp0, JSON.stringify({ hp0, hp1, bl }));
check('…the guest hears Weapon_Knife.Stab at the swinger', gStab.some(e => e.id === 'knife.stab' && e.src === 'host' && e.gain > 0), JSON.stringify(gStab));
await host.waitForTimeout(1200); await host.evaluate(m => { __infra.lab.look(m.x, m.z, m.x + 1, m.y + 40, m.z, m.y); }, meet); await host.waitForTimeout(300); await take(guest);
await host.mouse.down(); await host.mouse.up(); await guest.waitForTimeout(700); const gMiss = await take(guest);
check('a swing at the air: the guest hears only the whoosh (Weapon_Knife.Slash at the swinger), no hit sound', gMiss.some(e => e.id === 'knife.slash' && e.at) && !gMiss.some(e => /knife\.(hit|stab|hitwall)/.test(e.id)), JSON.stringify(gMiss));
// frame cost of a burst of hits (rAF deltas, 2 s idle vs 2 s of slashes on the first wall)
const sp0 = spots.concrete || Object.values(spots)[0]; await host.evaluate(s => __infra.lab.look(s.x, s.z, s.tx, s.ty, s.tz, s.y), sp0); await host.waitForTimeout(800);
const frames = ms => host.evaluate(ms => new Promise(r => { const d = []; let l = performance.now(); const t0 = l; const f = t => { d.push(t - l); l = t; if (t - t0 < ms) requestAnimationFrame(f); else { d.sort((a, b) => a - b); r({ n: d.length, p50: +d[d.length >> 1].toFixed(2), p95: +d[Math.floor(d.length * .95)].toFixed(2), max: +d[d.length - 1].toFixed(2) }); } }; requestAnimationFrame(f); }), ms);
const idle = await frames(2000); const burst = frames(2400); for (let k = 0; k < 5; k++) { await host.mouse.down(); await host.mouse.up(); await host.waitForTimeout(440); } const hit = await burst;
check('a burst of knife hits adds no frame spikes (p95 within 2 ms of idle)', hit.p95 <= idle.p95 + 2, JSON.stringify({ preset: await host.evaluate(() => __infra.scene?.userData?.gdPreset?.name ?? null), cap: await host.evaluate(() => globalThis.__gdKnifeFx?.stats?.marks ?? null), idle, hit }));
// the sheet
const list = sheet.map(f => path.join(out, f)); const cols = 3, rowsN = Math.ceil(list.length / cols);
const ff = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', ...list.flatMap(f => ['-i', f]), '-filter_complex', list.map((_, i) => `[${i}:v]scale=480:300[v${i}]`).join(';') + ';' + list.map((_, i) => `[v${i}]`).join('') + `xstack=inputs=${list.length}:layout=` + list.map((_, i) => `${(i % cols) * 480}_${Math.floor(i / cols) * 300}`).join('|') + (list.length < cols * rowsN ? ':fill=black' : ''), path.join(out, 'knife-fx-sheet.png')]);
check('frame sheet written', ff.status === 0 && existsSync(path.join(out, 'knife-fx-sheet.png')), String(ff.stderr || '').slice(0, 300));
writeFileSync(path.join(out, 'knife-fx.json'), JSON.stringify({ MAP, mi, spots, rows, gStab, gMiss, idle, hit }, null, 1)); console.log('log: ' + path.join(out, 'knife-fx.json') + ' · sheet: ' + path.join(out, 'knife-fx-sheet.png'));
check('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
console.log(ok + '/' + n); for (const bw of browsers) await bw.close().catch(() => {}); server.kill(); process.exit(ok === n ? 0 : 1);
