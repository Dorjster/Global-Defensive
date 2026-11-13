// Global Defensive (b11 KIT) over LAN in real browsers, on the CS2 Dust II map file with the imported assets: the defuse
// kit drops when its owner dies, as in CS2. Three players: Host (T), Cee and Dee (CT). Cee buys a kit (his HUD shows it),
// the host shoots him: the kit falls from his body — every page sees it lying there (CS2's defuser model when imported),
// Cee too, dead and watching. The host (a Terrorist) walks over it: it stays; his E is refused. Dee walks over it: it is
// his (HUD + team panel), gone from the ground on every page. The host plants on A; Dee defuses with the kit — 5 s.
//   GD_MAPS_DIR=<maps> GD_ASSETS_DIR=<assets> node tests/browser/gd-kit-drop-e2e.mjs <repo-root> <out-dir>
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import { mkdtempSync, mkdirSync, existsSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root = '.', out = path.join(os.tmpdir(), 'gd-kit-drop-e2e')] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const MAPS = process.env.GD_MAPS_DIR || path.join(root, 'user-maps'), ASSETS = process.env.GD_ASSETS_DIR || path.join(root, 'user-assets');
if (!existsSync(path.join(MAPS, 'dust2.bsp'))) { console.log('SKIP: no Dust II map file in ' + MAPS); process.exit(0); }
const server = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'GDKIT1', HOST_KEY: 'k', GD_MAPS_DIR: MAPS, GD_ASSETS_DIR: ASSETS, CAMPAIGN_SAVE: path.join(mkdtempSync(path.join(os.tmpdir(), 'gdkit-')), 's.json') }, stdio: ['ignore', 'pipe', 'pipe'] });
process.on('exit', () => { try { server.kill(); } catch {} });
let serr = ''; server.stderr.on('data', d => { serr += d; });
const base = await new Promise((r, j) => { const t = setTimeout(() => j(Error('no server: ' + serr.slice(-300))), 120000); server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) { clearTimeout(t); r('http://127.0.0.1:' + m[1]); } }); });
const browsers = [], launch = () => chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--mute-audio', '--use-angle=metal'] });
let ok = 0, n = 0; const errs = []; const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 300) : '')); };
async function open(who) { const bw = await launch(); browsers.push(bw); const p = await (await bw.newContext({ viewport: { width: 1100, height: 700 } })).newPage(); p.on('pageerror', e => errs.push(who + ': ' + e.message)); p.on('dialog', d => d.accept());
  await p.addInitScript(n => { localStorage.setItem('infra-face', 'smile'); localStorage.setItem('infra-name', n); localStorage.setItem('infra-face-name', n); }, who);
  await p.goto(base + '/', { timeout: 120000 }); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 120000 }); await p.waitForTimeout(800); return p; }
const act = (p, a) => p.evaluate(a => __infra.lab.lan.send({ type: 'arena', action: a }), a);
const G = p => p.evaluate(() => { const g = __infra.lab.world.operations.game, d = g.combat?.d; return d && { teams: d.teams, phase: d.round?.phase, winner: d.round?.winner, reason: d.round?.reason, kits: { ...d.kits }, carrier: d.bomb?.carrier, defuse: d.round?.defuse || null, down: Object.keys(g.combat.down || {}).filter(k => (g.combat.down[k].until || 0) > Date.now() - 1e9), ground: (g.combat.ground || []).map(x => ({ id: x.id, item: x.item, x: x.x, y: x.y, z: x.z, at: x.at, fly: x.fly || null })) }; });
const kitOn = async p => (await G(p)).ground.find(x => x.item === 'kit') || null;
const groundMeshes = p => p.evaluate(() => { let n = 0; __infra.lab.arenaScene.group.traverse(o => { if (o.userData.ground) n++; }); return n; });
const look = (p, fx, fz, tx, ty, tz, ey) => p.evaluate(a => __infra.lab.look(...a), [fx, fz, tx, ty, tz, ey]);

const host = await open('Host'), cee = await open('Cee'), dee = await open('Dee');
await host.evaluate(() => document.querySelector('[data-start=arena]').click()); await host.waitForTimeout(400); await host.selectOption('#ss-ar-kind', 'defuse'); await host.selectOption('#ss-ar-map', 'dust2'); await host.selectOption('#ss-ar-bots', '0');
await host.evaluate(() => document.getElementById('ss-ar-host').click());
await host.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.world.operations.game.combat?.d?.teams?.host, null, { timeout: 300000 });
const code = await host.evaluate(() => __infra.lab.lan.roomCode);
for (const [p, nm] of [[cee, 'Cee'], [dee, 'Dee']]) { await p.evaluate(() => document.querySelector('[data-start=join]').click()); await p.waitForSelector('#ss-code'); await p.fill('#ss-jname', nm); await p.fill('#ss-code', code); await p.evaluate(() => document.getElementById('ss-join').click());
  await p.waitForFunction(k => document.getElementById('ar-load')?.hidden !== false && __infra.lab.world.operations.game.combat?.d?.teams?.[k] && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), nm.toLowerCase(), { timeout: 300000 }); }
const mi = await dee.evaluate(async () => { const { ARENA_MAPS } = await import('/arena-maps.js'), W = await import('/weapon-models.js'); return { fromFile: !!ARENA_MAPS.dust2.fromFile, kitModel: W.modelFromFile('kit') && W.hasReal('kit') }; });
check('the CS2 Dust II map file and CS2\'s defuse kit model (imported) are in use', mi.fromFile && mi.kitModel, JSON.stringify(mi));
await act(host, { type: 'team', team: 't' }); await act(cee, { type: 'team', team: 'ct' }); await act(dee, { type: 'team', team: 'ct' }); await host.waitForTimeout(800);
await act(host, { type: 'settings', freeze: 6 });
await act(host, { type: 'start-match' }); await host.waitForFunction(() => __infra.lab.world.operations.game.arena.lobby?.started && __infra.lab.world.operations.game.combat.d.round.phase === 'freeze', null, { timeout: 15000 });
for (const p of [cee, dee]) await p.waitForFunction(() => __infra.lab.world.operations.game.combat.d.round.phase === 'freeze' && __infra.lab.world.operations.game.arena.lobby?.started, null, { timeout: 15000 });
const closeMenus = () => Promise.all([host, cee, dee].map(p => p.evaluate(() => { if (!document.getElementById('ar-team').hidden) __infra.lab.arenaUI.teamMenu(false); })));   // (the side picker a joiner sees: closed — they were put on a side)
await closeMenus();
await host.waitForTimeout(1500);
let s = await G(host); check('Host is T, Cee and Dee CT; the host carries the bomb', s.teams.host === 't' && s.teams.cee === 'ct' && s.teams.dee === 'ct' && s.carrier === 'host', JSON.stringify(s.teams));
// Cee stands on his spawn's floor and buys a kit
await cee.evaluate(() => { const s = __infra.lab.world.operations.game.combat.spawnTo.cee; __infra.lab.look(s.x, s.z, s.x, 9, s.z - 30, (s.y ?? 0) + 9.7); }); await cee.waitForTimeout(600);
const bk = await act(cee, { type: 'buy-kit' }); await cee.waitForTimeout(700);
s = await G(cee); check('Cee buys a defuse kit', s.kits.cee === true, JSON.stringify(bk));
check('…his HUD shows it (the kit icon by the weapons)', await cee.evaluate(() => !!document.querySelector('#gd-wp .bombKit.on.kit')));
check('…and Dee\'s team panel marks Cee with a kit', await dee.waitForFunction(() => !!document.querySelector('#gd-hud .av.ct.kit'), null, { timeout: 4000 }).then(() => true, () => false));
const dropG = await act(cee, { type: 'drop', slot: 'kit' }); check('G never drops it (CS2)', /drop the defuse kit/.test(dropG?.error || String(dropG)) && (await G(cee)).kits.cee === true, JSON.stringify(dropG));
await cee.screenshot({ path: path.join(out, '1-cee-bought-kit.jpg'), type: 'jpeg', quality: 85 });
await host.waitForFunction(() => __infra.lab.world.operations.game.combat.d.round.phase === 'live', null, { timeout: 30000 });
// The host goes next to Cee (a side with a clear line) and shoots him
const victim = await cee.evaluate(() => ({ x: __infra.camera.position.x, y: __infra.camera.position.y, z: __infra.camera.position.z }));
await host.evaluate(async v => { const { segmentClear } = await import('/arena-maps.js'), B = __infra.lab.arenaScene.boxes;
  const [dx, dz] = [[8, 0], [-8, 0], [0, 8], [0, -8], [5, 5], [-5, -5], [5, -5], [-5, 5]].find(([dx, dz]) => segmentClear(B, v.x + dx, v.y, v.z + dz, v.x, v.y - 1, v.z)) || [8, 0]; __infra.lab.look(v.x + dx, v.z + dz, v.x, v.y - 1, v.z, v.y); }, victim); await host.waitForTimeout(900);
await host.evaluate(() => __infra.lab.pistol.equip('pistol')); await host.waitForTimeout(800);
for (let i = 0; i < 6; i++) { if ((await G(host)).down.includes('cee')) break; await host.evaluate(() => { __infra.lab.pistol.button(0, true); __infra.lab.pistol.button(0, false); }); await host.waitForTimeout(120);
  await host.evaluate(() => __infra.lab.world.operations.game.combat.down?.cee ? null : __infra.lab.lan.combat({ type: 'hit', target: (__infra.lab.lan.players || []).find(p => p.name === 'Cee')?.id, weapon: 'pistol', zone: 'head', n: 1 })); await host.waitForTimeout(450); }
await dee.waitForFunction(() => (__infra.lab.world.operations.game.combat.ground || []).some(x => x.item === 'kit'), null, { timeout: 8000 }).catch(() => {});
s = await G(dee); const kit = s.ground.find(x => x.item === 'kit');
check('the host kills Cee: his kit leaves him', s.down.includes('cee') && !s.kits.cee, JSON.stringify({ down: s.down, kits: s.kits }));
check('…and falls from his body (tossed, every page replays the flight), lying near him', !!kit && !!kit.fly && Math.hypot(kit.x - victim.x, kit.z - victim.z) < 16, JSON.stringify(kit && { d: Math.hypot(kit.x - victim.x, kit.z - victim.z).toFixed(2), ms: kit.fly?.ms }));
for (const [p, nm] of [[host, 'host'], [cee, 'Cee (dead, watching)']]) { const k2 = await kitOn(p); check(`${nm} sees the same kit lying there`, k2?.id === kit?.id); }
await dee.waitForTimeout(1200);
// Dee looks at it from a few steps away: CS2's model on the floor, "[E] Pick up Defuse Kit"
await look(dee, kit.x + 6, kit.z + 6, kit.x, kit.y + .3, kit.z, kit.y + 9.7); await dee.waitForTimeout(1500);
const prompt = await dee.evaluate(() => document.getElementById('ar-look')?.hidden ? '' : document.getElementById('ar-look').textContent);
check('Dee aiming at it: "Pick up Defuse Kit"', /Pick up/i.test(prompt) && /Defuse Kit/i.test(prompt), prompt);
const meshes = await dee.evaluate(id => { let n = 0, kitMesh = 0; __infra.lab.arenaScene.group.traverse(o => { if (o.userData.ground) { n++; let tris = 0; o.traverse(m => { if (m.isMesh) tris += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3; }); kitMesh = Math.max(kitMesh, tris); } }); return { n, tris: kitMesh }; }, kit.id);
check('…drawn on the floor (the imported model, ~800 triangles)', meshes.n >= 1 && meshes.tris > 500, JSON.stringify(meshes));
await dee.screenshot({ path: path.join(out, '2-dee-sees-dropped-kit.jpg'), type: 'jpeg', quality: 88 });
await cee.screenshot({ path: path.join(out, '3-cee-dead-spectating.jpg'), type: 'jpeg', quality: 85 });
// The host (a Terrorist) walks over it: it stays; E refused
await look(host, kit.x, kit.z + .6, kit.x, kit.y + 9, kit.z - 20, kit.y + 9.7); await host.waitForTimeout(1800);
s = await G(host); check('the host (T) standing on it: it stays on the ground', s.ground.some(x => x.id === kit.id) && !s.kits.host);
const tE = await act(host, { type: 'pickup', id: kit.id, swap: true }); check('…and his pickup is refused: "Only CTs use a defuse kit"', /Only CTs/.test(tE?.error || String(tE)), JSON.stringify(tE));
const hp = await host.evaluate(() => document.getElementById('ar-look')?.hidden ? '' : document.getElementById('ar-look').textContent);
await host.evaluate(() => { __infra.camera.position.x += 30; }); await host.waitForTimeout(400);
// Dee walks over it: his
await look(dee, kit.x, kit.z + .6, kit.x, kit.y + 9, kit.z - 20, kit.y + 9.7);
const took = await dee.waitForFunction(() => !!__infra.lab.world.operations.game.combat.d.kits?.dee, null, { timeout: 6000 }).then(() => true, () => false); await dee.waitForTimeout(600);
s = await G(dee); check('Dee (CT, no kit) walks over it: it is his (CS2: taken by touch)', took && s.kits.dee === true && !s.ground.some(x => x.id === kit.id), JSON.stringify(s.kits));
for (const [p, nm] of [[host, 'host'], [cee, 'Cee']]) { const g2 = await G(p); check(`…${nm}'s page agrees (Dee has it, it left the ground)`, g2.kits.dee === true && !g2.ground.some(x => x.id === kit.id)); }
check('…Dee\'s HUD shows the kit', await dee.evaluate(() => !!document.querySelector('#gd-wp .bombKit.on.kit')));
await dee.screenshot({ path: path.join(out, '4-dee-picked-up-kit.jpg'), type: 'jpeg', quality: 85 });
// The host plants on A (key 5 + held click); Dee defuses with the kit he picked up: 5 s
const siteA = await host.evaluate(async () => { const { ARENA } = await import('/facility-layout.js'), { ARENA_MAPS } = await import('/arena-maps.js'); const M = ARENA_MAPS.dust2, [x, z] = M.siteGoals?.A || M.sites.A; return { x: ARENA.cx + x, z: ARENA.cz + z, y: (M.nav ? M.nav.floorAt(x, z) || 0 : 0) + 9.7 }; });
await host.evaluate(s => { __infra.lab.look(s.x, s.z, s.x + 10, s.y - 4, s.z, s.y); __infra.lab.enter(); }, siteA); await host.waitForTimeout(1200);
await host.keyboard.press('Digit5'); await host.waitForTimeout(800); if (await host.evaluate(() => __infra.lab.pistol.current?.id !== 'c4')) { await host.evaluate(() => __infra.lab.pistol.equip('c4')); await host.waitForTimeout(900); } await host.mouse.move(550, 350); await host.mouse.down(); await host.waitForTimeout(3700); await host.mouse.up(); await host.waitForTimeout(600);
s = await G(host); check('the host planted on A', s.phase === 'planted', s.phase + ' ' + JSON.stringify(siteA) + ' ' + JSON.stringify(await host.evaluate(() => ({ cam: __infra.camera.position.toArray().map(v => +v.toFixed(1)), hand: __infra.lab.pistol.current, carrier: __infra.lab.world.operations.game.combat.d.bomb.carrier }))));
if (s.phase !== 'planted') { await host.screenshot({ path: path.join(out, 'x-plant-failed.jpg'), type: 'jpeg', quality: 80 }); for (const bw of browsers) await bw.close().catch(() => {}); console.log(ok + '/' + n); process.exit(1); }
const bomb = await dee.evaluate(() => __infra.lab.world.operations.game.combat.d.round.planted);
await host.evaluate(() => { __infra.camera.position.x -= 40; }); await host.waitForTimeout(300);
await dee.evaluate(b => { const y = (Number.isFinite(b.y) ? b.y : __infra.camera.position.y - 9.7) + 9.7; __infra.lab.look(b.x + 2, b.z, b.x, y - 9, b.z, y); __infra.lab.enter(); }, bomb); await dee.waitForTimeout(1000);
await closeMenus(); const t0 = Date.now(); await dee.keyboard.down('KeyE'); await dee.waitForTimeout(1500);
const bar = await dee.evaluate(() => ({ lb: document.querySelector('#gd-hud .act')?.textContent || document.getElementById('ar-prog')?.textContent || '', rec: __infra.lab.world.operations.game.combat.d.round.defuse }));
check('Dee defuses "with kit" — the record says 5 s', bar.rec?.ms === 5000 && bar.rec?.by === 'dee', JSON.stringify(bar));
await dee.screenshot({ path: path.join(out, '5-dee-defusing-with-kit.jpg'), type: 'jpeg', quality: 85 });
const over = await dee.waitForFunction(() => __infra.lab.world.operations.game.combat.d.round.phase === 'over', null, { timeout: 9000, polling: 50 }).then(() => Date.now() - t0, () => -1); await dee.keyboard.up('KeyE'); await dee.waitForTimeout(500);
s = await G(host); check('…defused in about 5 s, not 10 (Counter-Terrorists win)', over > 4500 && over < 7000 && s.winner === 'ct' && s.reason === 'defuse', JSON.stringify({ ms: over, winner: s.winner, reason: s.reason }));
await dee.screenshot({ path: path.join(out, '6-ct-win.jpg'), type: 'jpeg', quality: 85 });
// The next round: no kit lies on the ground
await host.waitForFunction(() => __infra.lab.world.operations.game.combat.d.round.phase === 'freeze', null, { timeout: 20000 }).catch(() => {});
s = await G(dee); check('the next round: nothing lies on the ground', s.phase === 'freeze' && !s.ground.some(x => x.item === 'kit'), s.phase + ' ' + s.ground.length);
check('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
console.log(ok + '/' + n); for (const bw of browsers) await bw.close().catch(() => {}); server.kill(); process.exit(ok === n ? 0 : 1);
