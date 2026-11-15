// Global Defensive (b11 hud/loadout) in real browsers (muted): skins on the main menu's LOADOUT screen, as CS2's
// Inventory → Loadout. From the start screen (key 2: b12 menu Play · Loadout · Settings): the AK-47's finishes badge opens the grid of its CS2 finishes (this
// computer's import: pictures, rarity colours), one equipped with a wear condition — the slot shows it; right-click a gun
// in the list (the Desert Eagle) opens its finishes; the knife row: a ★ Karambit and one of its finishes; the gloves row:
// a glove type and finish. Saved at once. Then a LAN match hosted by this page: the host has them all (the room's table:
// first person, third person, dropped guns); a second browser joins and sees the same skins and knife on the host (over
// LAN); mid-match the Esc menu's Loadout changes the knife finish and the guest sees that too; the knife in first person.
// Screenshots into <out>. No page errors. Needs the imported CS2 skins/gloves (GD_ASSETS_DIR) or it reports a skip.
//   GD_ASSETS_DIR=… GD_MAPS_DIR=… node tests/browser/gd-loadout-skins-e2e.mjs <repo> <out>
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import { mkdtempSync, mkdirSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root = process.cwd(), out = path.join(os.tmpdir(), 'gd-loadout-skins')] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const server = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'SKLO1', HOST_KEY: 'k', CAMPAIGN_SAVE: path.join(mkdtempSync(path.join(os.tmpdir(), 'gls-')), 's.json') }, stdio: ['ignore', 'pipe', 'pipe'] });
const slog = []; server.stderr.on('data', d => slog.push(String(d))); server.stdout.on('data', d => slog.push(String(d)));
process.on('exit', () => { try { server.kill(); } catch {} });
const base = await new Promise(r => server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) r('http://127.0.0.1:' + m[1]); }));
const launch = () => chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--mute-audio', '--use-angle=metal'] });
let ok = 0, n = 0; const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 300) : '')); }; const errs = [];
async function open(who, w = 1920, h = 1080) {
  const bw = await launch(), p = await (await bw.newContext({ viewport: { width: w, height: h } })).newPage(); p.on('pageerror', e => errs.push(who + ': ' + e.message)); p.on('dialog', d => d.accept());
  await p.addInitScript(n => { localStorage.setItem('infra-face', 'smile'); localStorage.setItem('infra-name', n); localStorage.setItem('infra-face-name', n); if (!sessionStorage.getItem('b11')) { sessionStorage.setItem('b11', '1'); for (const k of ['gd.skins.v1', 'gd.skins.pending', 'gd.knife.v1', 'gd.loadoutSlots']) localStorage.removeItem(k); localStorage.setItem('gd-lo-side', 't'); } }, who);
  await p.goto(base + '/', { timeout: 120000 }); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 60000 }); await p.waitForTimeout(1200); return { bw, p };
}
const cat = await fetch(base + '/user-assets/skins/skins.json').then(r => r.ok ? r.json() : null).catch(() => null), gcat = await fetch(base + '/user-assets/gloves/gloves.json').then(r => r.ok ? r.json() : null).catch(() => null);
if (!cat?.weapons?.ak) { console.log('SKIP: no imported CS2 skins (set GD_ASSETS_DIR to the app\'s assets folder)'); process.exit(0); }
console.log('catalogue: ' + Object.keys(cat.weapons).length + ' guns, ' + Object.keys(cat.knives || {}).length + ' knife finishes, gloves: ' + Object.keys(gcat?.finishes || {}).length);
const H = await open('Skinner'), p = H.p;
const imgsIn = sel => p.waitForFunction(s => [...document.querySelectorAll(s + ' img')].every(i => i.complete), sel, { timeout: 30000 }).catch(() => {});
const mine = () => p.evaluate(() => JSON.parse(localStorage.getItem('gd.skins.v1') || '{}'));
// ── the main menu's Loadout ──
await p.keyboard.press('2'); await p.waitForFunction(() => document.querySelector('#gd-loadout .lo-team.t.on'), null, { timeout: 60000 }); await p.waitForTimeout(600);
check('Loadout opens from the main menu (5), T side; every gun slot has its finishes badge', await p.evaluate(() => document.querySelectorAll('#gd-loadout [data-lo-skin]').length === 30));
await p.hover('#gd-loadout .lo-team.t [data-lo-slot="r1"]'); await p.click('#gd-loadout .lo-team.t [data-lo-skin="ak"]'); await p.waitForSelector('#gd-loadout .lk-grid'); await imgsIn('#gd-loadout .lk-grid');
const akN = Object.keys(cat.weapons.ak.finishes).length;
const grid = await p.evaluate(() => ({ t: document.querySelector('#gd-loadout .lk-t')?.textContent, tiles: document.querySelectorAll('#gd-loadout .lk-tile').length, imgs: [...document.querySelectorAll('#gd-loadout .lk-grid img')].filter(i => /\/user-assets\/skins\/icons\//.test(i.src)).map(i => i.naturalWidth), bars: [...new Set([...document.querySelectorAll('#gd-loadout .lk-tile .rb')].map(b => getComputedStyle(b).backgroundColor))] }));
check('the AK-47\'s finishes: Default + every imported CS2 finish, with their CS2 pictures', grid.t === 'AK-47' && grid.tiles === akN + 1 && grid.imgs.length >= akN - 1 && grid.imgs.every(w => w > 0), JSON.stringify({ ...grid, akN }));
check('…rarity colours on the tiles (CS2\'s: more than one rarity)', grid.bars.length >= 3, JSON.stringify(grid.bars));
await p.screenshot({ path: path.join(out, 'skins-ak-grid.png') });
const akPick = await p.evaluate(() => document.querySelectorAll('#gd-loadout .lk-tile')[1].dataset.lkFinish);
await p.click('#gd-loadout .lk-tile >> nth=1'); await p.waitForTimeout(300);
let S = await mine(); check('a finish clicked: equipped at once (saved), ticked, previewed', S.ak?.finish === akPick && await p.evaluate(f => document.querySelector(`#gd-loadout .lk-tile.on`)?.dataset.lkFinish === f && /\|/.test(document.querySelector('#gd-loadout .lk-nm')?.textContent || ''), akPick), JSON.stringify(S.ak));
const wears = await p.evaluate(() => [...document.querySelectorAll('#gd-loadout [data-lk-wear]')].map(b => b.textContent));
await p.click('#gd-loadout [data-lk-wear] >> nth=-1'); await p.waitForTimeout(200); S = await mine();
check('CS2\'s wear conditions for it; the last picked changes the wear', wears.length >= 1 && S.ak.wear > 0 && await p.evaluate(() => document.querySelector('#gd-loadout .lk-w.on') === [...document.querySelectorAll('#gd-loadout .lk-w')].at(-1)), JSON.stringify({ wears, wear: S.ak.wear }));
await imgsIn('#gd-loadout .lk-prev'); await p.screenshot({ path: path.join(out, 'skins-ak-equipped.png') });
await p.click('#gd-loadout [data-lk-act="back"]'); await p.waitForTimeout(300);
check('back to the items: the AK slot shows its finish (CS2 picture, rarity bar)', await p.evaluate(() => /\/user-assets\/skins\/icons\/ak_/.test(document.querySelector('#gd-loadout .lo-team.t [data-lo-slot="r1"] img').src) && !!document.querySelector('#gd-loadout .lo-team.t [data-lo-slot="r1"] .rb.sk')));
await p.click('#gd-loadout [data-lo-item="deagle"]', { button: 'right' }); await p.waitForSelector('#gd-loadout .lk-grid'); await p.waitForTimeout(200);
check('right-click a gun in the list: its finishes (Desert Eagle)', await p.evaluate(() => document.querySelector('#gd-loadout .lk-t')?.textContent === 'Desert Eagle'));
const dePick = await p.evaluate(() => document.querySelectorAll('#gd-loadout .lk-tile')[1]?.dataset.lkFinish); await p.click('#gd-loadout .lk-tile >> nth=1'); await p.waitForTimeout(200);
await p.keyboard.press('Escape'); await p.waitForTimeout(200);
check('Esc closes the finishes first (the Loadout stays)', await p.evaluate(() => !document.querySelector('#gd-loadout .lk') && !document.getElementById('gd-loadout').hidden));
// the knife
await p.click('#gd-loadout .lo-team.t [data-lo-row="knife"]'); await p.waitForSelector('#gd-loadout .lk-kn');
await p.click('#gd-loadout [data-lk-knife="karambit"]'); await p.waitForTimeout(300); await imgsIn('#gd-loadout .lk-grid');
const kn = await p.evaluate(() => ({ t: document.querySelector('#gd-loadout .lk-t')?.textContent, tiles: [...document.querySelectorAll('#gd-loadout .lk-tile')].map(b => b.dataset.lkFinish), knife: localStorage.getItem('gd.knife.v1') }));
const karN = Object.values(cat.knives || {}).filter(f => f.models?.karambit).length;
check('the knife row: every knife kind; ★ Karambit picked (saved) and its CS2 finishes listed', kn.t === '★ Karambit' && kn.knife === '"karambit"' && kn.tiles.length === karN + 1 && kn.tiles.slice(1).every(f => /^cs2k:/.test(f)), JSON.stringify({ ...kn, karN }));
const knPick = kn.tiles.find(f => /fade/.test(f)) || kn.tiles[1]; await p.click(`#gd-loadout [data-lk-finish="${knPick}"]`); await p.waitForTimeout(300); await imgsIn('#gd-loadout .lk-prev');
await p.screenshot({ path: path.join(out, 'skins-knife.png') });
// the gloves
await p.keyboard.press('Escape'); await p.waitForTimeout(150); await p.click('#gd-loadout .lo-team.t [data-lo-row="gloves"]'); await p.waitForSelector('#gd-loadout .lk'); await p.waitForTimeout(400);
let glPick = null;
if (gcat?.finishes && Object.keys(gcat.finishes).length) { const gt = await p.evaluate(() => [...document.querySelectorAll('#gd-loadout [data-lk-gtype]')].map(b => b.dataset.lkGtype)); await p.click(`#gd-loadout [data-lk-gtype="${gt.at(-1)}"]`); await p.waitForTimeout(200); await imgsIn('#gd-loadout .lk-grid');
  glPick = await p.evaluate(() => document.querySelectorAll('#gd-loadout .lk-tile')[1]?.dataset.lkFinish); await p.click('#gd-loadout .lk-tile >> nth=1'); await p.waitForTimeout(300); await imgsIn('#gd-loadout .lk-prev');
  S = await mine(); check('the gloves row: glove types, a finish equipped (saved)', gt.length >= 2 && /^cs2g:/.test(glPick) && S.gloves?.finish === glPick, JSON.stringify({ gt, glPick, s: S.gloves }));
  await p.screenshot({ path: path.join(out, 'skins-gloves.png') }); }
await p.keyboard.press('Escape'); await p.waitForTimeout(150); await imgsIn('#gd-loadout .lo-slots'); await p.screenshot({ path: path.join(out, 'loadout-skinned.png') });
await p.keyboard.press('Escape'); await p.waitForTimeout(300);
check('Esc closes the Loadout, back to the start screen', await p.evaluate(() => document.getElementById('gd-loadout').hidden && !document.getElementById('start-screen').hidden));
S = await mine(); const pend = await p.evaluate(() => JSON.parse(localStorage.getItem('gd.skins.pending') || 'null'));
check('no room yet: all of it pending for the next one', pend?.knife === 'karambit' && pend.set.ak && pend.set.deagle && pend.set.knife, JSON.stringify(pend));
// ── a LAN match hosted by this page: the host takes them ──
await p.evaluate(() => document.querySelector('[data-start=arena]').click()); await p.waitForTimeout(400); await p.selectOption('#ss-ar-bots', '0');
await p.evaluate(() => (document.getElementById('ss-ar-host') || document.getElementById('ss-ar-solo')).click());
await p.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), null, { timeout: 120000 });
const tbl = pg => pg.evaluate(() => { const A = __infra.lab.world.operations.game.arena; return { s: A?.skins?.skinner || null, knife: A?.knives?.skinner || null }; });
await p.waitForFunction(() => __infra.lab.world.operations.game.arena?.skins?.skinner?.knife, null, { timeout: 20000 }).catch(() => {});
let T = await tbl(p);
check('in the match the room has your Loadout skins: AK, Deagle, knife (★ Karambit), gloves', T.s?.ak?.finish === akPick && T.s?.deagle?.finish === dePick && T.s?.knife?.finish === knPick && T.knife === 'karambit' && (!glPick || T.s?.gloves?.finish === glPick), JSON.stringify(T));
check('…and nothing is left pending', await p.evaluate(() => localStorage.getItem('gd.skins.pending') === null));
// ── a second computer joins: it sees them on the host ──
const code = await p.evaluate(() => __infra.lab.lan.roomCode);
const G2 = await open('Viewer', 1280, 720), q = G2.p;
await q.evaluate(() => document.querySelector('[data-start=join]').click()); await q.waitForSelector('#ss-code'); await q.fill('#ss-jname', 'Viewer'); await q.fill('#ss-code', code); await q.evaluate(() => document.getElementById('ss-join').click());
await q.waitForFunction(() => __infra.lab.world.operations.game.arena?.skins?.skinner?.knife, null, { timeout: 60000 }).catch(() => {});
let V = await tbl(q);
check('over LAN the guest sees the host\'s skins and knife (third person, dropped guns)', V.s?.ak?.finish === akPick && V.s?.knife?.finish === knPick && V.knife === 'karambit' && (!glPick || V.s?.gloves?.finish === glPick), JSON.stringify(V));
// ── mid-match: the Esc menu's Loadout changes the knife finish ──
await p.evaluate(() => { __infra.lab.arenaUI?.teamMenu?.(false); __infra.lab.arenaUI?.buy?.(false); });
if (!await p.evaluate(() => !!document.querySelector('#gd-menu [data-gm="loadout"]') && !document.getElementById('gd-menu')?.hidden)) { await p.keyboard.press('Escape'); await p.waitForTimeout(400); }
await p.evaluate(() => document.querySelector('#gd-menu [data-gm="loadout"]').click()); await p.waitForSelector('#gd-loadout .lo-team.on'); await p.waitForTimeout(400);
await p.click('#gd-loadout .lo-team.on [data-lo-row="knife"]'); await p.waitForSelector('#gd-loadout .lk-grid');
const kn2 = await p.evaluate(k => [...document.querySelectorAll('#gd-loadout .lk-tile')].map(b => b.dataset.lkFinish).find(f => f && f !== k), knPick);
await p.click(`#gd-loadout [data-lk-finish="${kn2}"]`); await p.waitForTimeout(300);
await q.waitForFunction(f => __infra.lab.world.operations.game.arena?.skins?.skinner?.knife?.finish === f, kn2, { timeout: 30000 }).catch(() => {});
T = await tbl(p); V = await tbl(q);
check('in a match the change goes to the host at once and the guest sees it', T.s?.knife?.finish === kn2 && V.s?.knife?.finish === kn2, JSON.stringify({ host: T.s?.knife?.finish, guest: V.s?.knife?.finish, kn2 }));
await p.screenshot({ path: path.join(out, 'loadout-in-match-knife.png') });
await p.keyboard.press('Escape'); await p.waitForTimeout(150); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
if (await p.evaluate(() => !document.getElementById('gd-loadout').hidden)) { await p.keyboard.press('Escape'); await p.waitForTimeout(300); }
// ── first person: the knife ──
await p.evaluate(() => { document.getElementById('gd-menu') && (document.getElementById('gd-menu').hidden = true); __infra.lab.arenaUI?.teamMenu?.(false); });
await p.mouse.click(960, 540).catch(() => {}); await p.waitForTimeout(500); await p.keyboard.press('3'); await p.waitForTimeout(3500);
await p.screenshot({ path: path.join(out, 'fp-knife.png') });
const fp = await p.evaluate(() => { const st = globalThis.__infra?.skinTexStats?.() || null; return { held: __infra.lab.world.operations.game.combat?.hp !== undefined, st }; });
console.log('fp', JSON.stringify(fp));
await q.screenshot({ path: path.join(out, 'guest-view.png') });
// ── (review) a rematch on the same connection: leave, change a skin at the main menu, play again (the room sends no new
// table then: lan/room.mjs sendSkins — multiplayer.js skinsFlush on entering the match) ──
await G2.bw.close().catch(() => {}); G2.closed = true;
if (await p.evaluate(() => document.getElementById('gd-menu')?.hidden !== false)) { await p.keyboard.press('Escape'); await p.waitForTimeout(400); }
await p.evaluate(() => document.querySelector('#gd-menu [data-gm="leave"]').click());
await p.waitForFunction(() => !document.getElementById('start-screen').hidden && __infra.lab.world.operations.game.mode !== 'arena', null, { timeout: 30000 }).catch(() => {});
await p.keyboard.press('2'); await p.waitForFunction(() => document.querySelector('#gd-loadout .lo-team.on'), null, { timeout: 30000 }); await p.waitForTimeout(300);
await p.click('#gd-loadout .lo-team.on [data-lo-skin="ak"]', { force: true }); await p.waitForSelector('#gd-loadout .lk-grid');
const ak2 = await p.evaluate(k => [...document.querySelectorAll('#gd-loadout .lk-tile')].map(b => b.dataset.lkFinish).find(f => f && f !== k), akPick);
await p.click(`#gd-loadout [data-lk-finish="${ak2}"]`); await p.waitForTimeout(300); await p.keyboard.press('Escape'); await p.waitForTimeout(150); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
const pend2 = await p.evaluate(() => ({ pd: JSON.parse(localStorage.getItem('gd.skins.pending') || 'null'), conn: !!__infra.lab.lan?.connected }));
check('(rematch) back at the menu, still connected: the new AK finish is pending', pend2.pd?.set?.ak?.finish === ak2, JSON.stringify(pend2));
await p.evaluate(() => document.querySelector('[data-start=arena]').click()); await p.waitForTimeout(400); await p.selectOption('#ss-ar-bots', '0');
await p.evaluate(() => (document.getElementById('ss-ar-host') || document.getElementById('ss-ar-solo')).click());
await p.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), null, { timeout: 120000 });
await p.waitForFunction(f => __infra.lab.world.operations.game.arena?.skins?.skinner?.ak?.finish === f, ak2, { timeout: 20000 }).catch(() => {});
await p.waitForTimeout(2600);   // (past the 2 s mirror into gd.skins.v1)
T = await tbl(p); const mirror = await mine();
check('(rematch) the next match on the same connection takes it; the saved copy keeps it', T.s?.ak?.finish === ak2 && mirror.ak?.finish === ak2 && await p.evaluate(() => localStorage.getItem('gd.skins.pending') === null), JSON.stringify({ room: T.s?.ak?.finish, saved: mirror.ak?.finish, ak2 }));
check('no page errors', !errs.length, errs.slice(0, 5).join(' | '));
console.log(`${ok}/${n} passed`); await H.bw.close(); if (!G2.closed) await G2.bw.close(); server.kill(); process.exit(ok === n ? 0 : 1);
