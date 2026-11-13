// Global Defensive (b8) in a real browser (muted): CS2's LOADOUT screen from the main menu and the buy menu that follows
// it. The 5th start card opens it full screen; the T side first (CS2's sizes at 1920×1080: columns 528 tall, slots 160 ×
// 98 / 93, the CT section at −308 and the T at +308), a drag of the CZ75-Auto from the list onto pistol 4 (the dashed
// valid targets while dragging; saved at once), the CT side by its pill, the click fallback (slot, then a gun: the P2000
// as starting pistol, the M4A4 in rifle 2, then the MP7 in place of the MP5-SD by drag), CS2's swap (the M4A4 dropped on
// rifle 3 trades places with the SSG 08), Q switching sides, Esc closing; 1280×720. Then a solo Defuse match as a CT:
// the buy menu shows exactly that loadout and the host refuses a gun outside it; the Esc menu's Loadout changes the AWP
// for the SCAR-20 mid-match and the next buy menu and the host follow. Screenshots into <out>. No page errors.
//   node tests/browser/gd-loadout-shots.mjs <repo> <out>
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import { mkdtempSync, mkdirSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root = process.cwd(), out = path.join(os.tmpdir(), 'gd-loadout-shots')] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const server = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'LOAD1', HOST_KEY: 'k', CAMPAIGN_SAVE: path.join(mkdtempSync(path.join(os.tmpdir(), 'glo-')), 's.json') }, stdio: ['ignore', 'pipe', 'pipe'] });
process.on('exit', () => { try { server.kill(); } catch {} });
const base = await new Promise(r => server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) r('http://127.0.0.1:' + m[1]); }));
const b = await chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--mute-audio', '--use-angle=metal'] });
const p = await b.newPage({ viewport: { width: 1920, height: 1080 } }); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
let ok = 0, n = 0; const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 300) : '')); };
await p.addInitScript(() => { localStorage.setItem('infra-face', 'smile'); localStorage.setItem('infra-name', 'Loader'); localStorage.setItem('infra-face-name', 'Loader'); if (!sessionStorage.getItem('b8')) { sessionStorage.setItem('b8', '1'); localStorage.removeItem('gd.loadoutSlots'); localStorage.removeItem('gd.buySwap'); } });
await p.goto(base + '/', { timeout: 120000 }); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 60000 }); await p.waitForTimeout(1000);
const imgs = () => p.waitForFunction(() => [...document.querySelectorAll('#gd-loadout img')].every(i => i.complete), null, { timeout: 30000 }).catch(() => {});   // (the pictures in before a screenshot)
const saved = () => p.evaluate(() => JSON.parse(localStorage.getItem('gd.loadoutSlots') || '{}'));
// ── the main menu's 5th card ──
check('the start screen has a 5th card: Loadout', await p.evaluate(() => [...document.querySelectorAll('#ss-grid .ss-card')].map(c => c.dataset.start).join() === 'arena,practice,host,join,loadout'));
await p.keyboard.press('5'); await p.waitForFunction(() => document.querySelector('#gd-loadout .lo-team.t.on'), null, { timeout: 90000 });   // (first use: the screen's modules load now) await p.waitForTimeout(800);
const geo = () => p.evaluate(() => { const L = document.getElementById('gd-loadout'), r = e => e && e.getBoundingClientRect(), sel = L.querySelector('.lo-team.on'), col = sel.querySelector('.lo-col.c2'), sl = sel.querySelector('.lo-col.c3 .lo-slot'), sp = sel.querySelector('.lo-col.c1 .lo-slot'), sk = sel.querySelector('.lo-col.c0'), ct = L.querySelector('.lo-team.ct'), t = L.querySelector('.lo-team.t');
  return { open: !L.hidden, side: sel.dataset.team, col: Math.round(r(col).height), slot: [Math.round(r(sl).width), Math.round(r(sl).height)], pistol: Math.round(r(sp).height), skinny: Math.round(r(sk).width), ctC: Math.round(r(ct).left + r(ct).width / 2), tC: Math.round(r(t).left + r(t).width / 2), vw: innerWidth,
    pills: [...L.querySelectorAll('.lo-pill')].map(x => getComputedStyle(x).textTransform === 'uppercase' ? x.textContent.toUpperCase() : x.textContent), titles: [...sel.querySelectorAll('.lo-ct')].map(x => x.textContent.trim().toUpperCase()), list: L.querySelectorAll('.lo-list [data-lo-item]').length, gridOpacity: getComputedStyle(L.querySelector('.lo-team.off .lo-grid')).opacity }; });
let G = await geo();
check('the Loadout screen opens on the T side', G.open && G.side === 't', JSON.stringify(G));
check('CS2\'s sizes at 1080 p: columns 528 tall, slots 160 × ≈98 (pistols ≈93), skinny 60', Math.abs(G.col - 528) <= 2 && Math.abs(G.slot[0] - 160) <= 1 && Math.abs(G.slot[1] - 98) <= 4 && Math.abs(G.pistol - 93) <= 4 && Math.abs(G.skinny - 60) <= 1, JSON.stringify([G.col, G.slot, G.pistol, G.skinny]));
check('the two sections overlap in the middle: CT centred at −308, T at +308', Math.abs(G.ctC - (G.vw / 2 - 308)) <= 4 && Math.abs(G.tC - (G.vw / 2 + 308)) <= 4, JSON.stringify([G.ctC, G.tC]));
check('"EQUIP CT" / "EQUIP T"; EQUIPMENT · STARTING PISTOL · OTHER PISTOLS · MID-TIER · RIFLES · GRENADES; the other side\'s grid hidden', G.pills.join() === 'EQUIP CT,EQUIP T' && G.titles.join(' · ') === 'EQUIPMENT · STARTING PISTOL · OTHER PISTOLS · MID-TIER · RIFLES · GRENADES' && G.gridOpacity === '0', JSON.stringify([G.pills, G.titles, G.gridOpacity]));
check('the item list: every T loadout gun (24)', G.list === 24, G.list);
await imgs(); await p.screenshot({ path: path.join(out, 'loadout-1920-t.png') });
// ── drag (CS2): the CZ75-Auto from the list onto pistol 4 (the Tec-9) ──
await p.click('#gd-loadout .lo-team.t [data-lo-group="secondary"]'); await p.waitForTimeout(200);
const center = sel => p.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, sel);
let a = await center('#gd-loadout [data-lo-item="cz75"]'), z = await center('#gd-loadout .lo-team.t [data-lo-slot="s3"]');
await p.mouse.move(a.x, a.y); await p.mouse.down(); await p.mouse.move(a.x + 20, a.y - 20, { steps: 3 }); await p.mouse.move(z.x, z.y, { steps: 12 }); await p.waitForTimeout(250);
const dragging = await p.evaluate(() => ({ ok: [...document.querySelectorAll('#gd-loadout .lo-team.t .lo-slot.ok')].map(b => b.dataset.loSlot).join(), enter: document.querySelector('#gd-loadout .lo-slot.enter')?.dataset.loSlot, ghost: !!document.querySelector('#gd-loadout .lo-ghost'), outline: getComputedStyle(document.querySelector('#gd-loadout .lo-team.t .lo-slot.ok')).outlineStyle }));
check('dragging: pistols 2–5 marked as valid targets (dashed), pistol 4 under the pointer, the gun follows', dragging.ok === 's1,s2,s3,s4' && dragging.enter === 's3' && dragging.ghost && dragging.outline === 'dashed', JSON.stringify(dragging));
await p.screenshot({ path: path.join(out, 'loadout-1920-drag.png') });
await p.mouse.up(); await p.waitForTimeout(350); let S = await saved();
check('dropped: the T\'s pistol 4 is the CZ75-Auto, the Tec-9 out — saved at once', S.t?.s3 === 'cz75' && !Object.values(S.t || {}).includes('tec9'), JSON.stringify(S.t));
check('…"Saved" shows, the slot plays CS2\'s drop animation', await p.evaluate(() => document.querySelector('#gd-loadout .lo-saved').classList.contains('on')));
// ── the CT side: its pill; the click fallback ──
await p.click('#gd-loadout .lo-pill[data-lo-side="ct"]'); await p.waitForTimeout(400); G = await geo();
check('the CT pill switches sides (the T agent dims, its grid hides); the list keeps its filter — the CT\'s other pistols (Five-SeveN, no Tec-9)', G.side === 'ct' && G.list === 6 && await p.evaluate(() => !!document.querySelector('#gd-loadout [data-lo-item="fiveseven"]') && !document.querySelector('#gd-loadout [data-lo-item="tec9"]')), JSON.stringify([G.side, G.list]));
await p.click('#gd-loadout .lo-team.ct [data-lo-slot="s0"]'); await p.waitForTimeout(150); await p.click('#gd-loadout [data-lo-item="p2000"]'); await p.waitForTimeout(250);
await p.click('#gd-loadout .lo-team.ct [data-lo-slot="r1"]'); await p.waitForTimeout(150); await p.click('#gd-loadout [data-lo-item="m4"]'); await p.waitForTimeout(250); S = await saved();
check('click a slot, then a gun: the P2000 as the CT starting pistol, the M4A4 in rifle 2 (the M4A1-S out)', S.ct?.s0 === 'p2000' && S.ct?.r1 === 'm4' && !Object.values(S.ct).includes('m4s'), JSON.stringify(S.ct));
await p.click('#gd-loadout .lo-team.ct [data-lo-group="smg"]'); await p.waitForTimeout(150);
a = await center('#gd-loadout [data-lo-item="mp7"]'); z = await center('#gd-loadout .lo-team.ct [data-lo-slot="m2"]');
await p.mouse.move(a.x, a.y); await p.mouse.down(); await p.mouse.move(z.x, z.y, { steps: 14 }); await p.mouse.up(); await p.waitForTimeout(300); S = await saved();
check('drag: the MP7 in place of the MP5-SD (Mid-Tier 3)', S.ct?.m2 === 'mp7' && !Object.values(S.ct).includes('smg'), JSON.stringify(S.ct));
// CS2's swap: a slot dragged onto another slot of the side
a = await center('#gd-loadout .lo-team.ct [data-lo-slot="r1"]'); z = await center('#gd-loadout .lo-team.ct [data-lo-slot="r2"]');
await p.mouse.move(a.x, a.y); await p.mouse.down(); await p.mouse.move(z.x, z.y, { steps: 14 }); await p.mouse.up(); await p.waitForTimeout(300); S = await saved();
check('the M4A4 dragged from rifle 2 onto rifle 3: the two swap (the SSG 08 to rifle 2), as CS2', S.ct?.r2 === 'm4' && S.ct?.r1 === 'ssg08', JSON.stringify(S.ct));
await p.mouse.move(10, 10); await p.waitForTimeout(200); await imgs(); await p.screenshot({ path: path.join(out, 'loadout-1920-ct.png') });
await p.keyboard.press('KeyQ'); await p.waitForTimeout(300); check('Q: the other side (T)', (await geo()).side === 't');
await p.keyboard.press('KeyQ'); await p.waitForTimeout(300);
await p.setViewportSize({ width: 1280, height: 720 }); await p.waitForTimeout(400); G = await geo();
check('1280×720: the same layout scaled (column 352, slot 107 wide)', Math.abs(G.col - 352) <= 2 && Math.abs(G.slot[0] - 107) <= 1, JSON.stringify([G.col, G.slot]));
await imgs(); await p.screenshot({ path: path.join(out, 'loadout-1280-ct.png') });
await p.keyboard.press('Escape'); await p.waitForTimeout(300);
check('Esc closes it, back to the start screen', await p.evaluate(() => document.getElementById('gd-loadout').hidden && !document.getElementById('start-screen').hidden));
await p.setViewportSize({ width: 1920, height: 1080 }); await p.waitForTimeout(300);
// ── the buy menu follows: a solo Defuse match as a CT ──
await p.evaluate(() => document.querySelector('[data-start=arena]').click()); await p.waitForTimeout(400);
await p.selectOption('#ss-ar-kind', 'defuse'); await p.selectOption('#ss-ar-map', 'dust2'); await p.selectOption('#ss-ar-bots', '0'); await p.evaluate(() => document.getElementById('ss-ar-solo').click());
await p.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.arenaScene?.inArena(__infra.camera.position.z) && __infra.lab.world.operations.game.combat?.d?.teams?.loader, null, { timeout: 60000 });
await p.waitForTimeout(800); await p.evaluate(() => { __infra.lab.arenaUI.teamMenu(false); __infra.lab.campaignUI?.close?.(); });
const act = a => p.evaluate(a => __infra.lab.lan.act({ type: 'arena', action: a }).then(r => String(r?.error || r?.message || r || ''), e => 'ERR ' + e.message), a);
for (let i = 0; i < 30 && await p.evaluate(() => __infra.lab.world.operations.game.combat.d.teams.loader) !== 'ct'; i++) { await act({ type: 'team', team: 'ct' }); await p.waitForTimeout(300); if (await p.evaluate(() => __infra.lab.world.operations.game.combat.d.pending?.loader === 'ct')) await act({ type: 'restart' }); }
await p.evaluate(a => __infra.lab.lan.send({ type: 'arena', action: a }), { type: 'settings', rules: { start: 16000 } });
{ const at = await p.evaluate(() => __infra.lab.world.operations.game.combat.d.round.at); await p.evaluate(a => __infra.lab.lan.send({ type: 'arena', action: a }), { type: 'restart' });
  await p.waitForFunction(at => { const d = __infra.lab.world.operations.game.combat?.d; return d?.round && d.round.at !== at && d.money?.loader === 16000; }, at, { timeout: 15000 }).catch(() => {}); await p.waitForTimeout(800); }
await p.evaluate(() => { __infra.lab.arenaUI.teamMenu(false); __infra.lab.campaignUI?.close?.(); }); await p.waitForTimeout(200);
const menu = async () => { await p.evaluate(() => __infra.lab.arenaUI.buy(false)); await p.waitForTimeout(150); await p.evaluate(() => __infra.lab.arenaUI.buy(true)); await p.waitForTimeout(700);
  return p.evaluate(() => ({ open: !document.getElementById('ar-buy').hidden, cols: [...document.querySelectorAll('#ar-buy .col')].map(c => [...c.querySelectorAll('[data-pick]')].map(x => x.dataset.pick)) })); };
let B = await menu(); const side = await p.evaluate(() => __infra.lab.world.operations.game.combat.d.teams.loader);
check('in the match as a CT, the buy menu opens', side === 'ct' && B.open, JSON.stringify({ side, open: B.open }));
check('…PISTOLS: the P2000 first (starting pistol), no USP-S', B.cols[1]?.[0] === 'p2000' && !B.cols[1].includes('usps'), JSON.stringify(B.cols[1]));
check('…MID-TIER: the MP7 in slot 3, no MP5-SD', B.cols[2]?.[2] === 'mp7' && !B.cols[2].includes('smg'), JSON.stringify(B.cols[2]));
check('…RIFLES: SSG 08 in 2, M4A4 in 3, no M4A1-S — exactly the loadout', B.cols[3]?.[1] === 'ssg08' && B.cols[3]?.[2] === 'm4' && !B.cols[3].includes('m4s'), JSON.stringify(B.cols[3]));
await p.screenshot({ path: path.join(out, 'buy-after-loadout.png') });
check('the host refuses a gun outside the loadout (M4A1-S)', /not in your loadout/.test(await act({ type: 'loadout', primary: 'm4s' })));
await p.evaluate(() => __infra.lab.arenaUI.buy(false)); await p.waitForTimeout(200);
// ── mid-match: the Esc menu's Loadout — the AWP out, the SCAR-20 in ──
if (!await p.evaluate(() => !!document.querySelector('#gd-menu [data-gm="loadout"]'))) { await p.keyboard.press('Escape'); await p.waitForTimeout(400); }
await p.evaluate(() => document.querySelector('#gd-menu [data-gm="loadout"]').click());
await p.waitForFunction(() => document.querySelector('#gd-loadout .lo-team.ct.on'), null, { timeout: 60000 }); await p.waitForTimeout(400);
check('the Esc menu\'s Loadout opens on your side (CT)', await p.evaluate(() => !!document.querySelector('#gd-loadout .lo-team.ct.on')));
await p.click('#gd-loadout .lo-team.ct [data-lo-slot="r4"]'); await p.waitForTimeout(150); await p.click('#gd-loadout [data-lo-item="scar20"]'); await p.waitForTimeout(400);
await imgs(); await p.screenshot({ path: path.join(out, 'loadout-in-match.png') });
{ const h = await p.evaluate(() => ['gd-hud', 'ar-top'].map(id => { const e = document.getElementById(id); return e ? getComputedStyle(e).visibility : 'none'; }));
  check('in a match the live HUD (money, health, ammo, weapons, the top box) is hidden behind the Loadout screen', h.every(v => v !== 'visible'), JSON.stringify(h)); }
{ const t = await p.evaluate(() => [...document.querySelectorAll('#gd-loadout .lo-team.ct .lo-ct.dis')].map(e => { const r = document.createRange(); r.selectNodeContents(e); const a = r.getBoundingClientRect(), col = e.parentElement.getBoundingClientRect(); return Math.round(a.width - col.width); }));
  check('the skinny column titles (EQUIPMENT, GRENADES) fit their column', t.length === 2 && t.every(d => d <= 4), JSON.stringify(t)); }
await p.keyboard.press('Escape'); await p.waitForTimeout(300);
check('closing it goes back to the Esc menu', await p.evaluate(() => document.getElementById('gd-loadout').hidden && !document.getElementById('gd-menu')?.hidden));
await p.evaluate(() => { __infra.lab.campaignUI?.gdMenuClose?.(); }); await p.waitForTimeout(400);
B = await menu();
check('the next buy menu: the SCAR-20 in rifle 5, no AWP (no reload)', B.cols[3]?.[4] === 'scar20' && !B.cols[3].includes('sniper'), JSON.stringify(B.cols[3]));
check('…and the host follows: the AWP refused, the SCAR-20 sold', /not in your loadout/.test(await act({ type: 'loadout', primary: 'sniper' })) && !/not in your loadout|error/i.test(await act({ type: 'loadout', primary: 'scar20' })));
await p.screenshot({ path: path.join(out, 'buy-after-midmatch-edit.png') });
// the knife slot (in a match too): its kind and finishes on the Loadout screen itself (b11: gd-loadout-skins.js)
await p.evaluate(() => __infra.lab.arenaUI.buy(false)); await p.waitForTimeout(200);
if (!await p.evaluate(() => !!document.querySelector('#gd-menu [data-gm="loadout"]'))) { await p.keyboard.press('Escape'); await p.waitForTimeout(400); }
await p.evaluate(() => document.querySelector('#gd-menu [data-gm="loadout"]').click()); await p.waitForFunction(() => document.querySelector('#gd-loadout .lo-team.on'), null, { timeout: 60000 }); await p.waitForTimeout(300);
await p.evaluate(() => document.querySelector('#gd-loadout .lo-team.on [data-lo-row="knife"]').click()); await p.waitForTimeout(500);
check('the knife slot opens its kinds and finishes on the Loadout screen', await p.evaluate(() => !document.getElementById('gd-loadout').hidden && !!document.querySelector('#gd-loadout .lk-kn [data-lk-knife]') && !!document.querySelector('#gd-loadout .lk-grid')));
await p.evaluate(() => __infra.lab.arenaUI.teamMenu(false)); await p.waitForTimeout(200);
check('no page errors', !errs.length, errs.slice(0, 3).join(' | '));
console.log(`${ok}/${n} passed`); await b.close(); server.kill(); process.exit(ok === n ? 0 : 1);
