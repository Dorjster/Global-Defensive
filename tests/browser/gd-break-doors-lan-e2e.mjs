// 1.9.4 breakable doors over LAN in real browsers (muted), on Nuke's CS2 map file with the imported assets (the owner:
// "Doors can be destroyed with much amount of shooting exactly as CS2, with that hole we can shoot through … Nuke doors
// are breakable with guns"). Host (T) and guest (CT), freeze time 0, no bots: the host stands west of the Hut door
// (prop_door_rotating at Hammer 257 −1310 −416, its leaf along y to −1250) with an AK (bought at the spawn, $16000 start
// money) and taps one shot at a time at the door's lower middle — where CS2's damage4 is shot through and damage3 is not — while the guest looks
// at the door from the east. Measured: shots until each stage (the host's map state: the door's health), the pictures of
// each stage from both computers, that the stage the guest draws is the host's; at damage4: a shot through the hole
// lands past the door, a walk into the door is still stopped (no body fits the hole), more bullets do nothing; then the
// knife finishes it: broken for both, walked through. A new round: the door is whole again for both.
//   GD_MAPS_DIR=<maps> GD_ASSETS_DIR=<assets> node tests/browser/gd-break-doors-lan-e2e.mjs <repo-root> <out-dir>
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import { mkdtempSync, mkdirSync, existsSync, writeFileSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root = '.', out = path.join(os.tmpdir(), 'gd-break-doors-e2e')] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const MAPS = process.env.GD_MAPS_DIR || path.join(root, 'user-maps'), ASSETS = process.env.GD_ASSETS_DIR || path.join(root, 'user-assets'), MAP = 'nuke';
if (!existsSync(path.join(MAPS, MAP + '.bsp'))) { console.log('SKIP: no ' + MAP + ' map file in ' + MAPS); process.exit(0); }
const server = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'GDBRDR', HOST_KEY: 'k', GD_MAPS_DIR: MAPS, GD_ASSETS_DIR: ASSETS, CAMPAIGN_SAVE: path.join(mkdtempSync(path.join(os.tmpdir(), 'gdbd-')), 's.json') }, stdio: ['ignore', 'pipe', 'pipe'] });
process.on('exit', () => { try { server.kill(); } catch {} });
let serr = ''; server.stderr.on('data', d => { serr += d; });
const base = await new Promise((r, j) => { const t = setTimeout(() => j(Error('no server: ' + serr.slice(-300))), 120000); server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) { clearTimeout(t); r('http://127.0.0.1:' + m[1]); } }); });
const browsers = [], launch = () => chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--mute-audio', '--use-angle=metal'] });
let ok = 0, n = 0; const errs = [], report = { checks: [] }; const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 400) : '')); report.checks.push({ name, ok: !!c, d: String(d) }); };
async function open(who) { const bw = await launch(); browsers.push(bw); const p = await (await bw.newContext({ viewport: { width: 960, height: 600 } })).newPage(); p.on('pageerror', e => errs.push(who + ': ' + e.message)); p.on('dialog', d => d.accept());
  await p.addInitScript(n => { localStorage.setItem('infra-face', 'smile'); localStorage.setItem('infra-name', n); localStorage.setItem('infra-face-name', n); }, who);
  await p.goto(base + '/', { waitUntil: 'domcontentloaded', timeout: 120000 }); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 120000 }); await p.waitForTimeout(800); return p; }
const act = (p, a) => p.evaluate(a => __infra.lab.lan.send({ type: 'arena', action: a }), a);
const shot = (p, f) => p.screenshot({ path: path.join(out, f), type: 'jpeg', quality: 85 }).then(() => f);
let host, guest;
try {
  host = await open('Host'); guest = await open('Guest');
  await host.evaluate(() => document.querySelector('[data-start=arena]').click()); await host.waitForTimeout(400); await host.selectOption('#ss-ar-kind', 'defuse');
  await host.selectOption('#ss-ar-map', MAP); await host.selectOption('#ss-ar-bots', '0'); await host.evaluate(() => document.getElementById('ss-ar-host').click());
  await host.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.world.operations.game.combat?.d?.teams?.host, null, { timeout: 300000 });
  const code = await host.evaluate(() => __infra.lab.lan.roomCode);
  await guest.evaluate(() => document.querySelector('[data-start=join]').click()); await guest.waitForSelector('#ss-code'); await guest.fill('#ss-jname', 'Guest'); await guest.fill('#ss-code', code); await guest.evaluate(() => document.getElementById('ss-join').click());
  await guest.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.world.operations.game.combat?.d?.teams?.guest && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), null, { timeout: 300000 });
  await act(host, { type: 'team', team: 't' }); await act(guest, { type: 'team', team: 'ct' }); await host.waitForTimeout(800);
  await act(host, { type: 'settings', rules: { start: 16000 } }); await act(host, { type: 'settings', freeze: 0 }); await act(host, { type: 'start-match' });   // (money for the AK: the round's $800 buys none; rules go in an action of their own — one with rules returns before the freeze)
  await host.waitForFunction(() => __infra.lab.world.operations.game.arena.lobby?.started && __infra.lab.world.operations.game.combat.d.round.phase === 'live', null, { timeout: 20000 });
  await guest.waitForFunction(() => __infra.lab.world.operations.game.combat.d.round.phase === 'live', null, { timeout: 20000 });
  for (const p of [host, guest]) await p.evaluate(() => { if (!document.getElementById('ar-team').hidden) __infra.lab.arenaUI.teamMenu(false); document.querySelector('#ar-buy [data-act="close"]')?.click(); __infra.lab.arenaUI?.buy?.(false); __infra.lab.enter(); });
  const info = await guest.evaluate(async id => { const { ARENA_MAPS } = await import('/arena-maps.js'), M = ARENA_MAPS[id], d = M.movers.findIndex(m => m.kind === 'rotdoor' && Math.abs(m.hinge[1] - (-416 - M.hammer.zLow) * M.hammer.U) < 1 && m.breaks); let look = false; __infra.scene.traverse(o => { if (o.userData?.cs2Render) look = true; });
    const ua = await (await fetch('/api/user-assets')).json(); return { fromFile: !!M.fromFile, look, door: d, model: M.movers[d]?.model, stages: ua?.models?.doors?.[M.movers[d]?.model]?.stages?.length || 0 }; }, MAP);
  check('Nuke\'s CS2 map file, its look, the Hut door (breakable) and its imported damage models are in use', info.fromFile && info.look && info.door >= 0 && info.stages === 5, JSON.stringify(info));
  const DOOR = info.door;
  // Hammer → world (game units) on a page; eye height 64 over the feet.
  const W = (p, h) => p.evaluate(async h => { const { ARENA_MAPS } = await import('/arena-maps.js'), { ARENA } = await import('/facility-layout.js'), Hm = ARENA_MAPS.nuke.hammer; return [ARENA.cx + (h[0] - Hm.x0) * Hm.U - Hm.W / 2, (h[2] - Hm.zLow) * Hm.U, ARENA.cz + (Hm.y1 - h[1]) * Hm.U - Hm.D / 2]; }, h);
  const place = async (p, feet, at) => { const e = await W(p, [feet[0], feet[1], feet[2] + 64]), t = await W(p, at); await p.evaluate(({ e, t }) => __infra.lab.look(e[0], e[2], t[0], t[1], t[2], e[1]), { e, t }); };
  const AIM = [257, -1282, -386];   // (the leaf's lower middle: u 28 from the hinge, 30 up — damage4's hole, damage3's solid)
  const state = p => p.evaluate(id => { const S = __infra.lab.world.operations.game.combat.mapState; return { hp: S?.hp?.[id] ?? null, broken: !!S?.broken?.[id], v: S?.v }; }, DOOR);
  const stageOf = p => p.evaluate(async id => { const { ARENA_MAPS } = await import('/arena-maps.js'), m = ARENA_MAPS.nuke.movers[id]; let G = null; __infra.scene.traverse(o => { if (o.name === 'mover_e' + m.e) G = o; }); return { stage: G?.userData.doorStage?.() ?? null, meshes: (G?.userData.stageMeshes || []).map(L => L.length), visible: G ? (() => { let v = []; G.traverse(o => { if (o.isMesh && o.visible) v.push(o.userData.doorStage ?? 0); }); return v; })() : null }; }, DOOR);
  // The AK bought at the spawn (in its buy zone, before the walk to the door), then in hand.
  await act(host, { type: 'buy', primary: 'ak' }); await host.waitForFunction(() => __infra.lab.world.operations.game.arena.loadout?.host?.primary === 'ak', null, { timeout: 5000 }).catch(() => {});
  await host.evaluate(() => __infra.lab.pistol.equip('ak')); await host.waitForTimeout(1500);
  await place(host, [213, -1282, -416], AIM); await place(guest, [330, -1282, -416], AIM); await host.waitForTimeout(600);
  const held = await host.evaluate(() => ({ id: __infra.lab.pistol.current?.id, own: __infra.lab.world.operations.game.arena.loadout?.host?.primary }));
  check('the host holds the AK-47 it bought', held.id === 'ak' && held.own === 'ak', JSON.stringify(held));
  const s0 = await state(host); check('the round starts with the door whole (no health spent)', s0.hp === null && !s0.broken, JSON.stringify(s0));
  await shot(host, 'stage0-host.jpg'); await shot(guest, 'stage0-guest.jpg');
  // One shot a tap (aim re-set each time, the punch let settle), reloading when empty; the door's health after each:
  // the damage a shot does and the shot each stage comes at.
  const at = {}, per = []; let prev = 1000, taps = 0;
  for (; taps < 60; taps++) { const s = await state(host), hp = s.hp ?? 1000, st = s.hp === null ? 0 : s.hp > 800 ? 0 : s.hp > 600 ? 1 : s.hp > 400 ? 2 : s.hp > 200 ? 3 : 4;
    if (!(st in at)) { at[st] = taps; await host.waitForTimeout(400); await shot(host, 'stage' + st + '-host.jpg'); await shot(guest, 'stage' + st + '-guest.jpg'); report['stage' + st] = { host: await stageOf(host), guest: await stageOf(guest), hp: s.hp }; }
    if (st === 4) break;
    if (await host.evaluate(() => __infra.lab.pistol.ammo) < 1) { await host.evaluate(() => __infra.lab.pistol.reload()); await host.waitForTimeout(2800); }
    await place(host, [213, -1282, -416], AIM); await host.waitForTimeout(80); await host.evaluate(() => __infra.lab.pistol.button(0, true)); await host.waitForTimeout(40); await host.evaluate(() => __infra.lab.pistol.button(0, false));
    await host.waitForFunction(([id, h]) => (__infra.lab.world.operations.game.combat.mapState?.hp?.[id] ?? 1000) < h, [DOOR, hp], { timeout: 1500 }).catch(() => {}); await host.waitForTimeout(320);
    const h2 = (await state(host)).hp ?? 1000; per.push(+(hp - h2).toFixed(2)); prev = h2;
    (report.taps ??= []).push(await host.evaluate(() => { const c = __infra.lab.world.operations.game.combat, me = __infra.lab.lan?.id; return { score: c.d?.score, phase: c.d?.round?.phase, gun: __infra.lab.pistol.current?.id, feed: (c.d?.feed || c.feed || []).slice(-2) }; })); }
  // (one round throughout: a round that ends mid-way — the score moves, the host respawns at its spawn — resets the
  // door and spoils the counts; it is reported as itself, not as a wrong damage)
  const T = report.taps || []; check('the shots all fall in the first round (it stays live, no score)', T.length > 0 && T.every(q => q.phase === 'live' && !q.score?.t && !q.score?.ct && q.gun === 'ak'), JSON.stringify(T.filter(q => q.phase !== 'live' || q.score?.t || q.score?.ct || q.gun !== 'ak').slice(0, 2)));
  const s4 = await state(host), d1 = per[0], want = [1, 2, 3, 4].map(k => Math.ceil(200 * k / d1 - 1e-9));
  check('the AK\'s damage a shot at the door from 44 HU: CS2\'s 36 × 0.98^(44/500) = 35.9, every shot the same', Math.abs(d1 - 36 * Math.pow(.98, 44 / 500)) < .1 && per.every(d => Math.abs(d - d1) < .02), JSON.stringify(per));
  check('shot until damage4: each stage at the shot CS2\'s 1000 health gives (at 35.9 a shot: 6, 12, 17, 23)', s4.hp !== null && s4.hp <= 200 && !s4.broken && [1, 2, 3, 4].every((k, i) => at[k] === want[i]) && want.join() === '6,12,17,23', JSON.stringify({ at, want, hp: s4.hp }));
  const gs = await state(guest); check('the guest\'s map state is the host\'s (the same health, the same stage)', gs.hp === s4.hp && !gs.broken, JSON.stringify({ host: s4, guest: gs }));
  const sg = [await stageOf(host), await stageOf(guest)]; check('both computers draw CS2\'s damage4 model (its stage meshes shown, the whole door hidden)', sg.every(q => q.stage === 4 && q.visible?.length && q.visible.every(v => v === 4)), JSON.stringify(sg));
  // A late joiner: the guest's page is loaded again and joins the running round — it draws damage4 from the frame's map state.
  await guest.reload({ waitUntil: 'domcontentloaded', timeout: 120000 }); await guest.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 120000 }); await guest.waitForTimeout(800);
  await guest.evaluate(() => document.querySelector('[data-start=join]').click()); await guest.waitForSelector('#ss-code'); await guest.fill('#ss-jname', 'Guest'); await guest.fill('#ss-code', code); await guest.evaluate(() => document.getElementById('ss-join').click());
  await guest.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.world.operations.game.combat?.mapState && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), null, { timeout: 200000 });
  await guest.waitForFunction(id => { let ok = false; __infra.scene.traverse(o => { if (o.userData?.stageMeshes && o.userData.doorStage?.() === 4) ok = true; }); return ok; }, DOOR, { timeout: 30000 }).catch(() => {});
  for (const p of [guest]) await p.evaluate(() => { if (!document.getElementById('ar-team').hidden) __infra.lab.arenaUI.teamMenu(false); document.querySelector('#ar-buy [data-act="close"]')?.click(); __infra.lab.arenaUI?.buy?.(false); __infra.lab.enter(); });
  await place(guest, [330, -1282, -416], AIM); await guest.waitForTimeout(800); await shot(guest, 'late-joiner-guest.jpg');
  const lj = [await state(guest), await stageOf(guest)]; check('a late joiner (the guest\'s page loaded again mid-round) gets the same health and draws damage4', lj[0].hp === s4.hp && !lj[0].broken && lj[1].stage === 4 && lj[1].visible?.every(v => v === 4), JSON.stringify(lj));
  // Through the hole: the next shot's impact lands past the door (east of x 257), and the door's health stays (bullets do nothing at damage4).
  await place(host, [213, -1282, -416], AIM); await host.waitForTimeout(200); await host.evaluate(() => { __infra.lab.pistol.button(0, true); }); await host.waitForTimeout(60); await host.evaluate(() => __infra.lab.pistol.button(0, false)); await host.waitForTimeout(600);
  const past = await host.evaluate(async () => { const { ARENA_MAPS } = await import('/arena-maps.js'), { ARENA } = await import('/facility-layout.js'), Hm = ARENA_MAPS.nuke.hammer, L = __infra.lab.pistol.lastShot, e = L?.ends?.[L.ends.length - 1]?.point; return e ? (e.x - ARENA.cx + Hm.W / 2) / Hm.U + Hm.x0 : null; });
  const s5 = await state(host); check('at damage4 a shot through the hole lands past the door (Hammer x > 262) and the door takes nothing more', past > 262 && s5.hp === s4.hp, 'impact at x ' + (past && past.toFixed(1)) + ', hp ' + s5.hp);
  await shot(host, 'through-hole-host.jpg');
  // Walk into it (W held, 2 s): stopped at the door — no body fits the hole.
  await place(host, [213, -1282, -416], [301, -1282, -360]); await host.waitForTimeout(300); await host.keyboard.down('KeyW'); await host.waitForTimeout(2000); await host.keyboard.up('KeyW'); await host.waitForTimeout(500);
  const xW = await host.evaluate(async () => { const { ARENA_MAPS } = await import('/arena-maps.js'), { ARENA } = await import('/facility-layout.js'), Hm = ARENA_MAPS.nuke.hammer, c = __infra.camera.position; return (c.x - ARENA.cx + Hm.W / 2) / Hm.U + Hm.x0; });
  check('at damage4 a walk into the door stops at it (no body fits its hole)', xW < 257, 'stopped at x ' + xW.toFixed(1));
  // The knife finishes it (CS2: damage4 takes no bullets; a knife's DMG_SLASH still counts).
  await host.evaluate(() => __infra.lab.pistol.equip('knife')); await host.waitForTimeout(1200); let swings = 0;
  for (; swings < 40; swings++) { if ((await state(host)).broken) break; await place(host, [241, -1282, -416], [257, -1282, -380]); await host.waitForTimeout(60); await host.evaluate(() => __infra.lab.pistol.button(2, true)); await host.waitForTimeout(80); await host.evaluate(() => __infra.lab.pistol.button(2, false)); await host.waitForTimeout(1150); }
  const s6 = await state(host), g6 = await guest.waitForFunction(id => !!__infra.lab.world.operations.game.combat.mapState?.broken?.[id], DOOR, { timeout: 5000 }).then(() => true).catch(() => false);
  check('knifed: the door breaks, for the guest too', s6.broken && g6, JSON.stringify({ swings, host: s6, guest: g6 }));
  await host.waitForTimeout(500); await shot(host, 'broken-host.jpg'); await shot(guest, 'broken-guest.jpg');
  await place(host, [213, -1282, -416], [301, -1282, -360]); await host.waitForTimeout(300); await host.keyboard.down('KeyW'); await host.waitForTimeout(2200); await host.keyboard.up('KeyW'); await host.waitForTimeout(500);
  const xB = await host.evaluate(async () => { const { ARENA_MAPS } = await import('/arena-maps.js'), { ARENA } = await import('/facility-layout.js'), Hm = ARENA_MAPS.nuke.hammer, c = __infra.camera.position; return (c.x - ARENA.cx + Hm.W / 2) / Hm.U + Hm.x0; });
  check('broken: the host walks through the doorway', xB > 270, 'reached x ' + xB.toFixed(1));
  // A new round: whole again on both computers.
  await act(host, { type: 'restart-round' }); await host.waitForTimeout(2500);
  const r = [await state(host), await state(guest), await stageOf(host), await stageOf(guest)];
  check('a new round: the door is whole again on both computers (no health spent, not broken, the whole door drawn)', r[0].hp === null && !r[0].broken && r[1].hp === null && !r[1].broken && r[2].stage === 0 && r[3].stage === 0, JSON.stringify(r));
  await place(guest, [330, -1282, -416], AIM); await guest.waitForTimeout(800); await shot(guest, 'new-round-guest.jpg');
  // …and it is whole again: the same shot at the old hole now meets the door and hurts it.
  await host.evaluate(() => __infra.lab.pistol.equip('ak')); await host.waitForTimeout(1200); await place(host, [213, -1282, -416], AIM); await host.waitForTimeout(200);
  await host.evaluate(() => { __infra.lab.pistol.button(0, true); }); await host.waitForTimeout(60); await host.evaluate(() => __infra.lab.pistol.button(0, false)); await host.waitForTimeout(600);
  const back = await host.evaluate(async () => { const { ARENA_MAPS } = await import('/arena-maps.js'), { ARENA } = await import('/facility-layout.js'), Hm = ARENA_MAPS.nuke.hammer, L = __infra.lab.pistol.lastShot, hx = p => (p.x - ARENA.cx + Hm.W / 2) / Hm.U + Hm.x0;
    return (L?.ends || []).filter(e => !e.exit && !e.sky).map(e => +hx(e.point).toFixed(1)); });
  // (the AK goes through a 2-unit metal door — its penetration 2, a wallbang as in CS2 — so its impact may land past
  // it: what counts is the entry hole in the door's face and the damage the door took)
  const s7 = await state(host); check('a new round: a shot at the old hole meets the door again (its entry hole on the door\'s face) and hurts it by a whole AK bullet', back.some(x => x > 250 && x < 262) && s7.hp !== null && Math.abs(1000 - s7.hp - 35.92) < .05, 'entry holes at x ' + JSON.stringify(back) + ', hp ' + s7.hp);
} catch (e) { check('the run itself', false, e.stack); }
check('no page errors', !errs.length, errs.slice(0, 3).join(' | '));
writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 1));
for (const bw of browsers) await bw.close().catch(() => {}); server.kill();
console.log((ok === n ? 'PASS' : 'FAIL') + ': breakable doors over LAN · ' + ok + '/' + n); process.exit(ok === n ? 0 : 1);
