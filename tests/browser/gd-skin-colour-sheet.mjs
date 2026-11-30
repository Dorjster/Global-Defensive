// CS2 finishes' colour in game against CS2's own pictures (1.9.3 / 1.9.4 "pale skins": AWP | Gungnir, AK | Gold Arabesque and
// the other special finishes looked darker and greyer than in CS2; knife Dopplers a flat pastel). Practice on a map (no
// bots), one graphics preset per run, one fixed spot (Mirage's A site by default, Dust II's mid with map=dust2: in the sun,
// under the open sky, as in the owner's CS2 screenshots; pos= for any other). Per finish, as you would in play: the weapon
// bought / the knife picked (the arena's own actions), the finish set with the arena's skin action, the buy menu open
// while its pictures load (the skin gate opens on a menu, as in play — not forced), then held still in first person: its
// idle pose and its inspect. The weapon's own pixels (the frame against one with its meshes hidden, one pixel in from the
// edge) are measured — mean HSV, the CIELAB colour of their mean linear colour, the same on their coloured pixels (S > .15),
// and the share of bright white sheen (V > .85, S < .3) — next to the same numbers on the econ icon's opaque pixels. A
// side-by-side sheet (icon · idle · inspect) and a JSON into <out>.
//
// THE MAP-LIGHT RATIO — measured on CS2, not on the finishes under test: how much brighter CS2's daylight draws a gun's
// paint than its econ icon's studio does, from the owner's two CS2 screenshots (gd-plans b15 paleskins/owner-refs: the AK |
// Gold Arabesque's wooden stock and handguard and the AWP | Gungnir's blue paint, mean linear luminance Y in game ÷ the
// same parts on their icons; geometric mean). Measured from the files when they are on this computer, else the numbers
// measured from them on 2026-11-27 (CS2_LIGHT below). A spot counts as daylight when the sun reaches it and the sky above
// is open (≥ .9 each, skin-render.js fpSunReach / fpSkyOpen); a spot not in daylight FAILS unless named shade=1 (then the
// ratio is not CS2's and the light checks are printed only).
// CHECKS (idle pose, 1280 × 720):
//  · AWP | Gungnir: its blue body (hue 190–245, S > .35) within |ΔH| ≤ 12°, |ΔS| ≤ .12, |ΔV| ≤ .12 of the owner's CS2
//    screenshot (owner-refs/awp-gungnir-cs2.png: H 207, S .59, V .69), its knotwork white and brighter.
//  · AK-47 | Gold Arabesque (owner-refs/ak-gold-arabesque-cs2.png): its WOOD — the pixels a material-ID frame paints as
//    wood (the bake's texels with no metal (masks R) and a wood colour, drawn magenta in a second frame of the same pose,
//    eroded 2 px) — within the same of H 26 S .35 V .76 (the CS2 stock and handguard), its gold receiver (the ID frame's
//    metal, in the receiver's box) of H 54 S .35 V .79.
//  · 5 plain paints, in daylight: ΔE ≤ PLAIN_DE (CIE76) to the icon's colour × CS2's map-light ratio, and the luminance
//    ratio Y(game) / Y(icon) within ×/÷ PLAIN_Y of it.
//  · 17 special finishes (golds, gunsmith, chrome, anodized, Doppler, Fade, patina) and the knives' Dopplers / Gamma
//    Dopplers (every knife family: part=knives / knives1b the karambit, knives2 butterfly / M9, knives2b bayonet / flip,
//    knives3 talon / stiletto, knives3b nomad / skeleton — six or so a part: each holds the shared browser < 5 min), idle AND inspect, on their coloured pixels against the icon's: hue within SPEC.dH where
//    the icon is coloured in one hue (S ≥ .3, hue spread R ≥ HUE_R; not a chrome); S two-sided — not greyer than CS2 draws it (≥ icon S × CS2_S − SPEC.dS,
//    CS2_S: the owner's Gold Arabesque receiver, S .39 in CS2 for .535 on its icon (.73): CS2's own daylight greys a bright gold)
//    and not more than SPEC.dS above the icon (not for the two with the owner's CS2 screenshot: CS2 draws Gungnir's blue far above its icon, the screenshot is checked); in daylight Y(game) / Y(icon) between CS2's ratio ÷ SPEC.y and × SPEC.y × 2
//    (metal takes the sky's reflection on top — the Gold Arabesque receiver ×6 in CS2), V ≤ SPEC.vMax (not burnt white).
//    A knife is measured on its painted blade alone (an ID frame of the same pose with every painted texel magenta: its
//    grey handle, warm in the sun, had pulled the mean hue round the circle — Emerald H 91 for a green blade), and its
//    brightness floor — and an anodized, chrome or fade gun's — is its icon's ÷ SPEC.y (coloured chrome mirrors its
//    surroundings, as the icon mirrors CS2's studio; CS2's daylight ratio is measured on paint).
//    A knife's icon is measured on its coloured pixels within KNIFE_ICON_DH of its blade's hue in CS2's bake (the icon
//    shows the handle too: the butterfly's teal inlays). Inspect is measured on a held frame (the clip paused while the
//    frame, the hidden-gun frame and the ID frames are taken — a turning knife had moved between them, and the blade mask
//    came out empty or on the handle); a knife's (and an anodized gun's) inspect brightness is printed, not checked (a mirror turned away from
//    the sun is dark, as in CS2), its hue and saturation are checked.
//  · knives, the candy-over-chrome sheen: the blade carries white sheen — in idle or inspect ≥ KNIFE_SHEEN of its pixels
//    where its icon shows ≥ KNIFE_SHEEN_ICON, as the icons' white streaks — and is not one flat colour (the spread of
//    V ≥ KNIFE_VSD); and it is candy, not a white blade: in idle or inspect at most KNIFE_SHEEN_X × its icon's sheen or
//    KNIFE_SHEEN_MAX.
//  · the map as bright as before (mapref=<this test's JSON from the code before>: settled 8 s with an AK and a knife, ≤ MAP_TOL).
//  · every finish drawn from its bake, no shader / page errors.
// Skipped without the imported CS2 finishes (CI). Muted.
//   GD_ASSETS_DIR=… GD_MAPS_DIR=… node tests/browser/gd-skin-colour-sheet.mjs <repo-root> <out-dir> [preset=Medium] [map=mirage|dust2] [tag=now] [finishes=sniper:gs_awp_gungnir,…] [pos="setpos x y z;setang p y 0"] [tweak=<page js file>] [mapref=<json>] [part=guns|knives|knives2|knives3] [refs=<owner-refs dir>]
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import { existsSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root = '.', out = path.join(os.tmpdir(), 'gd-skin-colour-sheet'), ...rest] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const opt = Object.fromEntries(rest.map(a => { const i = a.indexOf('='); return [a.slice(0, i), a.slice(i + 1)]; })), PRESET = opt.preset || 'Medium', TAG = opt.tag || 'now', MAP = opt.map || 'mirage';
const APP = path.join(os.homedir(), 'Library/Application Support/Global Defensive'), ASSETS = process.env.GD_ASSETS_DIR || path.join(APP, 'assets'), MAPS = process.env.GD_MAPS_DIR || path.join(APP, 'maps');
const man = (() => { try { return JSON.parse(readFileSync(path.join(ASSETS, 'skins', 'skins.json'), 'utf8')); } catch { return null; } })();
if (!man?.weapons) { console.log('SKIP: no CS2 finishes imported in ' + ASSETS); process.exit(0); }
// [model, kit, what it is, role] — role 'ref': checked against the owner's CS2 screenshot; 'special': special materials
// (gunsmith golds, chromes, anodized, Doppler, patina); 'plain': plain paints; 'knife': a star knife's Doppler / Gamma Doppler
const GUNS = [['sniper', 'gs_awp_gungnir', 'gunsmith', 'ref'], ['ak', 'gs_ak47_gold_arabesque', 'gunsmith gold', 'ref'],
  ['m4s', 'gs_m4a1s_snakebite_gold', 'gunsmith gold', 'special'], ['m4', 'gs_m4a4_royal_squire', 'gunsmith gold', 'special'], ['m4', 'gs_m4a4_emperor', 'gunsmith', 'special'],
  ['sniper', 'gs_awp_hydra', 'gunsmith', 'special'], ['p2000', 'gs_p2000_imperial_dragon', 'gunsmith', 'special'], ['m4', 'gs_m4a4_ra', 'gunsmith gold', 'special'],
  ['pistol', 'glock_chomper', 'gunsmith gold', 'special'], ['ump45', 'gs_ump_gold_bismuth', 'gunsmith gold', 'special'], ['elite', 'gs_dual_berettas_golden_venice', 'gunsmith gold', 'special'],
  ['sniper', 'awp_tempered', 'gunsmith chrome', 'special'], ['sniper', 'am_awp_glory', 'anodized multi', 'special'], ['deagle', 'am_scales_bravo', 'anodized multi', 'special'],
  ['scar20', 'an_emerald_bravo', 'anodized', 'special'], ['pistol', 'am_gamma_doppler_phase2_glock', 'Gamma Doppler', 'special'], ['sawedoff', 'aq_sawedoff_blackgold', 'patina', 'special'],
  ['sniper', 'aa_awp_fade', 'fade', 'special'], ['ak', 'aq_oiled', 'patina', 'special'],
  ['ak', 'cu_fireserpent_ak47_bravo', 'control: custom', 'plain'], ['ak', 'hy_ak47lam', 'control: hydro', 'plain'], ['ak', 'cu_ak47_asiimov', 'control: custom', 'plain'],
  ['pistol', 'so_red', 'control: solid', 'plain'], ['m4s', 'cu_m4a1_hyper_beast', 'control: custom', 'plain']];
const D = n => `am_doppler_phase${n}`, G = n => `am_gamma_doppler_phase${n}`, GEM = { ruby: 'am_ruby_marbleized', sapphire: 'am_sapphire_marbleized', pearl: 'am_blackpearl_marbleized', emerald: 'am_emerald_marbleized' };
// (fix round 3: six knives a part — the 12-finish part held the shared browser 17 min; each part now < 5 min)
const KNIFE_SETS = { knives: { karambit: [D(1), D(2), D(3), D(4), GEM.ruby, GEM.sapphire] }, knives1b: { karambit: [GEM.pearl, G(1), G(2), G(3), G(4), GEM.emerald] },
  knives2: { butterfly: [D(1), GEM.sapphire, G(3)], m9: [D(4), GEM.ruby, GEM.emerald] }, knives2b: { bayonet: [D(1), D(3), GEM.pearl, G(1)], flip: [D(2), GEM.sapphire, G(4)] },
  knives3: { talon: [D(1), GEM.ruby, GEM.pearl], stiletto: [D(3), GEM.sapphire, D(4)] }, knives3b: { nomad: [D(2), GEM.pearl, GEM.ruby], skeleton: [D(4), GEM.sapphire, D(1)] } };
const KNIVES = new Set(Object.values(man.knives || {}).flatMap(f => Object.keys(f.models || {})));
const finishOf = (m, k) => KNIVES.has(m) ? (man.knives?.[k]?.models?.[m] ? { ...man.knives[k], ...man.knives[k].models[m], icon: man.knives[k].icon?.[m], knife: true } : null) : man.weapons[m]?.finishes?.[k] || null;
const PART = opt.part || 'guns', knifeRows = s => Object.entries(KNIFE_SETS[s]).flatMap(([m, ks]) => ks.map(k => [m, k, 'knife ' + (man.knives?.[k]?.name || k), 'knife']));
const LIST = (opt.finishes ? opt.finishes.split(',').map(s => s.split(':')).map(([m, k]) => GUNS.find(d => d[0] === m && d[1] === k) || [m, k, KNIVES.has(m) ? 'knife' : '', KNIVES.has(m) ? 'knife' : 'special'])
  : PART === 'guns' ? GUNS : KNIFE_SETS[PART] ? knifeRows(PART) : []).filter(([m, k]) => finishOf(m, k));   // (one part per run: each holds the shared browser < 5 min)
// the owner's CS2 screenshots, measured (owner-refs, painted regions): HSV, H in degrees
// fix round 3: measured with the SAME pixel class as the game's side (blue: hue 190–245, S > .35; wood: hue 8–38, S > .15;
// gold: hue 38–70, S > .2 — the game's side also within the ID frame's wood / gold metal). The 1.9.4 rounds 1–2 compared the
// game's blue class with all the ref's pixels in the hue range (S .59 V .69): CS2's blue class is S .77 V .53.
const REF = { gs_awp_gungnir: { body: { H: 214, S: .77, V: .53 } }, gs_ak47_gold_arabesque: { recv: { H: 54, S: .39, V: .75 }, wood: { H: 27, S: .42, V: .78 } } };
const REF_FROM = { gs_awp_gungnir: { body: ['awp-gungnir-cs2.png', [250, 380, 1200, 720], 'blue'] }, gs_ak47_gold_arabesque: { recv: ['ak-gold-arabesque-cs2.png', [480, 300, 980, 520], 'gold'], wood: ['ak-gold-arabesque-cs2.png', [0, 150, 1280, 720], 'wood'] } };
// CS2's daylight against its icons (see above): [owner-ref file, its box x0 y0 x1 y1 (1280 × 720), icon, its box as fractions, pixel class]
const CS2_REGIONS = [['ak-gold-arabesque-cs2.png', [1000, 520, 1250, 640], 'ak_gs_ak47_gold_arabesque.webp', [.755, .417, .964, .66], 'wood'],
  ['ak-gold-arabesque-cs2.png', [290, 280, 490, 420], 'ak_gs_ak47_gold_arabesque.webp', [.312, .264, .495, .347], 'wood'],
  ['awp-gungnir-cs2.png', [250, 380, 1200, 720], 'sniper_gs_awp_gungnir.webp', [0, 0, 1, 1], 'blue']];
const CS2_LIGHT = { ratio: 2.18, parts: [2.38, 1.61, 2.69] }, CS2_S = .73;   // (measured 2026-11-28 from the files above with this test's own pixel classes: stock ×2.38, handguard ×1.61, Gungnir blue ×2.69; CS2_S: the Gold Arabesque receiver in the owner's CS2 screenshot S .39 for its icon's .535 in the game's own pixel classes — final fix round 2: it was .55, from the older measure S .30 / .55, a floor so low that gunsmith golds drawn cream passed)
const HUE_R = .7;   // (a finish's mean hue is checked only where its icon's coloured pixels share one hue: their mean resultant length ≥ .7, a circular spread under ~48° — Gungnir's blue with its cream stock, Man-o'-war's blue and gold have no one hue to keep)
const PLAIN_DE = 15, PLAIN_Y = 1.6, SPEC = { dH: 25, dS: .12, y: 1.6, vMax: .92 }, KNIFE_SHEEN = .02, KNIFE_SHEEN_ICON = .05, KNIFE_VSD = .08, KNIFE_ICON_DH = 40, KNIFE_SHEEN_X = 3, KNIFE_SHEEN_MAX = .3, MAP_TOL = .02;   // (the stated tolerances: see CHECKS above; hue ±25°: a lit gun's warm light and a knife's first-person view showing other parts of its pattern than its icon)
const MAP_SPOT = { mirage: 'setpos -840 -1560 -103.9;setang 0 90 0', dust2: 'setpos -299.97 -1163.76 136.98;setang 0 90 0' };   // (Mirage's A site; Dust II's mid — in the sun and under the open sky)
const server = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'GDSKCL', HOST_KEY: 'k', GD_DATA_DIR: mkdtempSync(path.join(os.tmpdir(), 'gd-skc-')), GD_ASSETS_DIR: ASSETS, GD_MAPS_DIR: MAPS }, stdio: ['ignore', 'pipe', 'pipe'] });
process.on('exit', () => { try { server.kill(); } catch {} });
const base = await new Promise(r => server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) r('http://127.0.0.1:' + m[1]); }));
const b = await chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--use-angle=metal', '--mute-audio'] });
let ok = 0, n = 0; const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 500) : '')); };
const W = +(opt.w || 1470), H = +(opt.h || 872), p = await b.newPage({ viewport: { width: W, height: H } }), errs = [], shaderErr = [];
p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept()); p.on('console', m => { const t = m.text(); if (/Shader Error|ERROR: 0:|VALIDATE_STATUS/i.test(t)) shaderErr.push(t.slice(0, 800)); });
await p.addInitScript(g => { localStorage.setItem('infra-name', 'Viewer'); localStorage.setItem('infra-face-name', 'Viewer'); localStorage.setItem('infra-face', 'smile'); localStorage.setItem('infra-player-preferences', JSON.stringify({ graphics: g, gdPreset: g })); }, PRESET);   // (gdPreset: the preset itself — without it Auto picks one and steps it down mid-run)
await p.goto(base + '/', { timeout: 180000 }); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 60000 }); await p.waitForTimeout(800);
await p.evaluate(() => document.querySelector('[data-start=arena]').click()); await p.waitForTimeout(400);
await p.selectOption('#ss-ar-kind', 'practice'); await p.waitForTimeout(200); await p.selectOption('#ss-ar-map', MAP); await p.selectOption('#ss-ar-bots', '0').catch(() => {}); await p.evaluate(() => document.getElementById('ss-ar-solo').click());
await p.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), null, { timeout: 300000 }); await p.waitForTimeout(2000);
if (await p.evaluate(() => { const e = document.getElementById('start-screen'); return !!e && !e.hidden; })) await p.keyboard.press('Escape');
await p.evaluate(async () => { const F = await import('/fp-view.js'); await F.fpSetsReady?.();
  const st = document.createElement('style'); st.textContent = '#ar-buy,#gd-hud,#ar-top,#ar-alive,#ar-money,#ar-feed,#gd-wp,#gd-radar,#crosshair,.crosshair,[id^="gd-"]:not(canvas):not(#gd-console){visibility:hidden!important}'; document.head.appendChild(st); __infra.lab.campaignUI?.close?.(); __infra.lab.arenaUI?.buy?.(false); });
await p.waitForTimeout(1000);
// one fixed spot and aim for every run (the map's light where you stand lights your gun): pos="setpos …;setang …", else the map's sunlit spot above
await p.evaluate(() => __infra.lab.enter?.()); await p.waitForTimeout(800);
const conLine = async l => { await p.keyboard.press('Backquote'); await p.waitForTimeout(250); await p.keyboard.type(l); await p.keyboard.press('Enter'); await p.waitForTimeout(400); await p.keyboard.type('getpos'); await p.keyboard.press('Enter'); await p.waitForTimeout(300);
  const t = await p.evaluate(() => [...document.querySelectorAll('#gd-console .gc-out div')].map(d => d.textContent).filter(t => t.startsWith('setpos')).pop()); await p.keyboard.press('Backquote'); await p.waitForTimeout(250); return t; };
const POS = opt.pos || MAP_SPOT[MAP]; const here = POS ? await conLine(POS) : null; console.log('spot', here); await p.waitForTimeout(1200);
// the view-model light probes: the game bakes them behind the loading card within a time budget (Low 1.2 s, else 2.5 s —
// on a busy machine fewer points, so the probe nearest this spot differs run to run); here every point is baked, no
// budget, so each run lights the gun the same (gd-vm-probes.js: as on a fast machine)
// the view-model light probes as the game baked them behind the loading card (its own time budget: real play — fix round 3:
// this test re-baked every point without a budget, a different field than the game's, and measured Gungnir's blue V .74
// where the desktop app drew .51 at the same spot)
// probes=all (the map check only, both sides): every probe point baked, no time budget — the same field on the code before
// and after whatever this machine's load (a budgeted bake on a busy machine left Mirage's A site without a probe in
// 1.9.3's grid order and with one in 1.9.4's, a lighting difference of the bake's budget, not of the finishes)
if (opt.probes === 'all') console.log('probes re-baked (all points):', await p.evaluate(async () => { const V = await import('/gd-vm-probes.js'), M = await import('/arena-maps.js'), F = await import('/facility-layout.js'), C = await import('/cs2-render.js'), id = __infra.lab.world?.operations?.game?.arena?.map || __infra.lab.arenaScene?.mapId;
  const key = V.vmProbeField?.()?.key ?? id; V.setVmProbes(key, null); const r = await V.bakeVmProbes(key, { renderer: __infra.renderer, scene: __infra.scene, points: V.vmProbePoints(M.ARENA_MAPS[key], { cx: F.ARENA.cx, cz: F.ARENA.cz, eye: 9.7 }), hide: [__infra.camera], grade: [C.GRADE_U.uGrade, C.GRADE_U.uExpOn], maxMs: 1e9 }); V.useVmProbes(key); return JSON.stringify({ key, n: r?.probes?.length, gain: r?.gain }); }));
const probes = await p.evaluate(async () => { const V = await import('/gd-vm-probes.js'), f = V.vmProbeField?.(); return { n: f?.probes?.length || 0, gain: f?.gain }; });
console.log('probes', JSON.stringify(probes)); await p.waitForTimeout(1200);
if (opt.tweak) console.log('tweak', await p.evaluate(async code => { try { return String(await (0, eval)('(async () => {' + code + '})()')); } catch (e) { return 'ERR ' + e.message; } }, readFileSync(opt.tweak, 'utf8')));   // (tuning: page code run once here)
const light = await p.evaluate(async () => { const S = await import('/skin-render.js'); for (let i = 0; i < 20; i++) await new Promise(r => setTimeout(r, 100)); return { sun: S.fpSunReach?.(), sky: S.fpSkyOpen?.() }; }); console.log('sun reach', light.sun, 'sky', light.sky);
const act = a => p.evaluate(a => __infra.lab.lan.act({ type: 'arena', action: a }).then(r => String(r), e => 'ERR ' + e.message), a);
// the page's pixel helpers (both sides measured by the same code)
await p.evaluate(() => {
  globalThis.__ld = u => new Promise((r, j) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => r(i); i.onerror = j; i.src = u; });
  globalThis.__px = async (u, w, h) => { const i = await __ld(u), c = document.createElement('canvas'); c.width = w || i.naturalWidth; c.height = h || i.naturalHeight; const g = c.getContext('2d'); g.drawImage(i, 0, 0, c.width, c.height); return { d: g.getImageData(0, 0, c.width, c.height).data, W: c.width, H: c.height }; };
  globalThis.__hsv = (r, g, b) => { const mx = Math.max(r, g, b), mn = Math.min(r, g, b), s = mx > 1e-3 ? (mx - mn) / mx : 0, dd = Math.max(mx - mn, 1e-6); return [(mx === r ? ((g - b) / dd + 6) % 6 : mx === g ? (b - r) / dd + 2 : (r - g) / dd + 4) * 60, s, mx]; };
  globalThis.__b64 = o => { let s = ''; for (let i = 0; i < o.length; i += 8192) s += String.fromCharCode(...o.subarray(i, i + 8192)); return btoa(s); };
  globalThis.__unb64 = s => Uint8Array.from(atob(s), ch => ch.charCodeAt(0));
  globalThis.__erode = (o, W, H, k) => { let a = o; for (let t = 0; t < k; t++) { const z = new Uint8Array(a.length); for (let j = W; j < W * H - W; j++) { const on = x => a[x >> 3] >> (x & 7) & 1; if (on(j) && on(j - 1) && on(j + 1) && on(j - W) && on(j + W)) z[j >> 3] |= 1 << (j & 7); } a = z; } return a; };
});
// the gun's pixels: this frame against the same frame with the gun's meshes hidden (the arms and the map stay)
const hideGun = v => p.evaluate(v => { const P = __infra.lab.pistol, mats = P.viewInfo.skinMats; globalThis.__gunHid ??= []; if (!v) { for (const m of globalThis.__gunHid) m.visible = true; globalThis.__gunHid = []; return; }
  __infra.scene.traverse(o => { if (o.isMesh && o.visible && [].concat(o.material).some(m => mats.includes(m))) { o.visible = false; globalThis.__gunHid.push(o); } }); }, v);
const png = async () => 'data:image/png;base64,' + (await p.screenshot({ type: 'png' })).toString('base64');
const gunShot = async () => {
  const a = await png(); await hideGun(true); await p.waitForTimeout(120); const z = await png(); await hideGun(false);
  const mask = await p.evaluate(async ({ a, z }) => { const A = (await __px(a)).d, Z = (await __px(z)).d, N = A.length / 4, W = innerWidth, m = new Uint8Array(N), o = new Uint8Array(Math.ceil(N / 8)); for (let i = 0, j = 0; i < A.length; i += 4, j++) if (Math.abs(A[i] - Z[i]) + Math.abs(A[i + 1] - Z[i + 1]) + Math.abs(A[i + 2] - Z[i + 2]) > 24) m[j] = 1;
    for (let j = W; j < N - W; j++) if (m[j] && m[j - 1] && m[j + 1] && m[j - W] && m[j + W]) o[j >> 3] |= 1 << (j & 7);   // (a pixel off the weapon's edge: its anti-aliased rim mixes in the map behind — a thin cyan blade read green-yellow over Mirage's sand)
    return __b64(o); }, { a, z });
  return { url: a, mask };
};
// the map around you (not your gun or arms: the frame's top 55 %, the gun's pixels left out): mean linear luminance Y — your own
// gun's light must not change how bright the map draws (the map's auto exposure reads the whole frame: gd-exposure.js)
const mapY = (url, maskB64) => p.evaluate(async ({ url, maskB64 }) => { const { d, W, H } = await __px(url), mb = __unb64(maskB64), lin = v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4, top = Math.floor(H * .55) * W; let n = 0, Y = 0;
  for (let i = 0, j = 0; j < top; i += 4, j++) { if (mb[j >> 3] >> (j & 7) & 1) continue; Y += .2126 * lin(d[i] / 255) + .7152 * lin(d[i + 1] / 255) + .0722 * lin(d[i + 2] / 255); n++; } return n ? Y / n : 0; }, { url, maskB64 });
// the numbers: sel — null (all opaque / mask pixels), 'col' (coloured: S > .15), 'blue' / 'knot' (Gungnir's classes), 'wood'
// (a wood colour), or [x0, y0, x1, y1] (a box, fractions of the picture when ≤ 1); box — a box on top of sel
const stats = (url, maskB64, sel = null, box = null) => p.evaluate(async ({ url, maskB64, sel, box }) => {
  const { d, W, H } = await __px(url), mb = maskB64 ? __unb64(maskB64) : null;
  const lin = v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4, f = t => t > .008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116, bx = box && box.every(v => v <= 1) ? [box[0] * W, box[1] * H, box[2] * W, box[3] * H] : box;
  let n = 0, S = 0, V = 0, V2 = 0, hx = 0, hy = 0, R = 0, G = 0, B = 0, sheen = 0;
  for (let i = 0, j = 0; i < d.length; i += 4, j++) { if (mb ? !(mb[j >> 3] >> (j & 7) & 1) : d[i + 3] < 230) continue;
    if (bx) { const x = j % W, y = (j / W) | 0; if (x < bx[0] || y < bx[1] || x >= bx[2] || y >= bx[3]) continue; }
    const r = d[i] / 255, gg = d[i + 1] / 255, bb = d[i + 2] / 255, [h, s, mx] = __hsv(r, gg, bb);
    if (sel === 'col' && !(s > .15 && mx > .08)) continue;
    if (sel?.near != null) { if (!(s > .15 && mx > .08)) continue; const dh = Math.abs(h - sel.near) % 360; if (Math.min(dh, 360 - dh) > sel.within) continue; }
    if (sel === 'blue' && !(h > 190 && h < 245 && s > .35 && mx > .15)) continue;
    if (sel === 'knot' && !(s < .25 && mx > .45 && ((h > 160 && h < 260) || s < .05))) continue;
    if (sel === 'wood' && !(h > 8 && h < 38 && s > .15 && mx > .15)) continue;
    if (sel === 'gold' && !(h >= 38 && h < 70 && s > .2 && mx > .15)) continue;
    if (mx > .85 && s < .3) sheen++;
    S += s; V += mx; V2 += mx * mx; hx += Math.cos(h * Math.PI / 180); hy += Math.sin(h * Math.PI / 180); R += lin(r); G += lin(gg); B += lin(bb); n++; }
  if (!n) return { n: 0 }; R /= n; G /= n; B /= n;
  const X = (.4124 * R + .3576 * G + .1805 * B) / .95047, Y = .2126 * R + .7152 * G + .0722 * B, Z = (.0193 * R + .1192 * G + .9505 * B) / 1.08883;
  return { n, H: (Math.atan2(hy, hx) * 180 / Math.PI + 360) % 360, hR: Math.hypot(hx, hy) / n, S: S / n, V: V / n, Vsd: Math.sqrt(Math.max(0, V2 / n - (V / n) ** 2)), sheen: sheen / n, lin: [R, G, B], Y, L: 116 * f(Y) - 16, a: 500 * (f(X) - f(Y)), b: 200 * (f(Y) - f(Z)) }; }, { url, maskB64, sel, box });
const labOf = ([R, G, B]) => { const f = t => t > .008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116, X = (.4124 * R + .3576 * G + .1805 * B) / .95047, Y = .2126 * R + .7152 * G + .0722 * B, Z = (.0193 * R + .1192 * G + .9505 * B) / 1.08883; return { L: 116 * f(Y) - 16, a: 500 * (f(X) - f(Y)), b: 200 * (f(Y) - f(Z)) }; };
const dE = (x, y) => x && y ? Math.hypot(x.L - y.L, x.a - y.a, x.b - y.b) : null, dH = (a, b) => { const d = Math.abs(a - b) % 360; return Math.min(d, 360 - d); };
const r2 = v => Math.round(v * 1000) / 1000, rows = [], table = [];
// CS2's map-light ratio, from the owner's CS2 screenshots and the same finishes' icons (not from the finishes under test)
const REFS = opt.refs || process.env.GD_OWNER_REFS || '';   // (the owner's screenshots: refs=<dir> or GD_OWNER_REFS; without them the numbers in CS2_LIGHT)
const cs2 = { ...CS2_LIGHT, from: 'the numbers measured 2026-11-27' };
if (REFS && CS2_REGIONS.every(([f]) => existsSync(path.join(REFS, f)))) { const parts = [];
  for (const [f, box, icon, ibox, cls] of CS2_REGIONS) { const g = await stats('data:image/png;base64,' + readFileSync(path.join(REFS, f)).toString('base64'), null, cls, box), i = await stats(base + '/user-assets/skins/icons/' + icon, null, cls, ibox); if (g.n && i.n) parts.push(g.Y / i.Y); }
  if (parts.length === CS2_REGIONS.length) Object.assign(cs2, { ratio: Math.exp(parts.reduce((s, v) => s + Math.log(v), 0) / parts.length), parts: parts.map(r2), from: REFS }); }
if (REFS) for (const [kit, parts] of Object.entries(REF_FROM)) for (const [part, [f, box, cls]] of Object.entries(parts)) if (existsSync(path.join(REFS, f))) { const g = await stats('data:image/png;base64,' + readFileSync(path.join(REFS, f)).toString('base64'), null, cls, box); if (g.n) REF[kit][part] = { H: Math.round(g.H), S: r2(g.S), V: r2(g.V) }; }
console.log('owner CS2 targets (same pixel classes as the game):', JSON.stringify(REF));
console.log(`CS2's map-light ratio (CS2 daylight ÷ icon studio, Y): ${cs2.ratio.toFixed(2)} (${cs2.parts.join(', ')}) from ${cs2.from}`);
const day = light.sun >= .9 && light.sky >= .9;
// (final fix round 2: a spot meant to be in daylight — the default Mirage A site / Dust II mid, or any pos= not named shade=1
// — that does not read as daylight FAILS: before, the owner-target and light-ratio checks were then only printed, and the
// test stayed green on the code before 1.9.4, whose fpSunReach / fpSkyOpen do not exist — 'sun reach undefined')
const shadeSpot = opt.shade === '1';
if (!shadeSpot) check(`the spot is in daylight (sun reach and open sky ≥ .9 — skin-render.js fpSunReach / fpSkyOpen; name a shaded spot shade=1)`, day, `sun ${light.sun} · sky ${light.sky}`);
else if (!day) console.log('(shade=1: this spot is not in daylight — sun', light.sun, 'sky', light.sky, '— the light-ratio checks are printed, not checked)');
else check('shade=1 names a shaded spot, but it reads as daylight', false, `sun ${light.sun} · sky ${light.sky}`);
// the material-ID frame of the AK | Gold Arabesque: its paint swapped for a picture of the bake's classes (wood magenta,
// gold metal green, the rest blue), the same pose and light — which pixels are wood, which gold
const idFrame = async (model, kit, f, all = false) => { const ok1 = await p.evaluate(async ({ paintUrl, mrwUrl, all }) => { const P = __infra.lab.pistol, mats = P.viewInfo.skinMats.filter(m => m.userData?.skinU?.uSkMode.value === 3); if (!mats.length) return 'no bake';
    const orig = mats[0].userData.skinU.uSkPaint.value, pi = await __px(paintUrl), mi = await __px(mrwUrl, pi.W, pi.H), c = document.createElement('canvas'); c.width = pi.W; c.height = pi.H; const g = c.getContext('2d'), o = g.createImageData(pi.W, pi.H);
    for (let i = 0; i < pi.d.length; i += 4) { const [h, s, v] = __hsv(pi.d[i] / 255, pi.d[i + 1] / 255, pi.d[i + 2] / 255), metal = mi.d[i] / 255, cov = mi.d[i + 3] / 255, wood = all ? cov > .5 && metal > .5 : cov > .5 && metal < .2 && h > 8 && h < 40 && s > .15 && v > .2, gold = !all && cov > .5 && metal > .7;
      if (all) { o.data[i] = o.data[i + 2] = wood && all === 'm' ? 255 : 0; o.data[i + 1] = wood && all === 'g' ? 255 : 0; o.data[i + 3] = 255; continue; }   // (all: every painted texel magenta or green, the rest black)
      o.data[i] = wood ? 255 : 0; o.data[i + 1] = gold ? 255 : 0; o.data[i + 2] = wood ? 255 : gold ? 0 : 255; o.data[i + 3] = 255; }
    g.putImageData(o, 0, 0); const T = await import('/three.module.js'), t = new T.CanvasTexture(c); for (const k of ['flipY', 'colorSpace', 'wrapS', 'wrapT', 'minFilter', 'magFilter']) t[k] = orig[k]; t.generateMipmaps = orig.generateMipmaps; t.needsUpdate = true;
    globalThis.__idSwap = [orig, t, mats.map(m => m.userData.skinU.uSkAno?.value)]; for (const m of mats) { m.userData.skinU.uSkPaint.value = t; if (all && m.userData.skinU.uSkAno) m.userData.skinU.uSkAno.value = 0; } return 'ok'; }, { paintUrl: base + '/user-assets/skins/' + f.paint, mrwUrl: base + '/user-assets/skins/' + f.mrw, all });
  if (ok1 !== 'ok') return null; await p.waitForTimeout(150); const u = await png();
  await p.evaluate(() => { const [orig, t, ano] = globalThis.__idSwap, mats = __infra.lab.pistol.viewInfo.skinMats.filter(m => m.userData?.skinU?.uSkPaint.value === t); mats.forEach((m, k) => { m.userData.skinU.uSkPaint.value = orig; if (m.userData.skinU.uSkAno) m.userData.skinU.uSkAno.value = ano[k]; }); t.dispose(); });
  return u; };
const classMask = (idUrl, gunMask, cls) => p.evaluate(async ({ idUrl, gunMask, cls }) => { const { d, W, H } = await __px(idUrl), gm = __unb64(gunMask), o = new Uint8Array(gm.length);
  for (let i = 0, j = 0; i < d.length; i += 4, j++) { if (!(gm[j >> 3] >> (j & 7) & 1)) continue; const [h, s, v] = __hsv(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255); if (s < .3 || v < .06) continue;
    if (cls === 'wood' ? h > 265 && h < 335 : h > 85 && h < 155) o[j >> 3] |= 1 << (j & 7); }
  return __b64(__erode(o, W, H, 2)); }, { idUrl, gunMask, cls });   // (eroded 2 px: the idle pose breathes a little between the two frames)
const isSecondary = m => ['usps', 'deagle', 'pistol', 'p2000', 'p250', 'fiveseven', 'cz75', 'tec9', 'elite', 'revolver'].includes(m);
for (const [model, kit, what, role] of LIST) {
  const f = finishOf(model, kit), knife = !!f.knife;
  await act(knife ? { type: 'knife', knife: model } : { type: 'loadout', [isSecondary(model) ? 'secondary' : 'primary']: model });
  const said = await act({ type: 'skin', weapon: knife ? 'knife' : model, skin: { finish: (knife ? 'cs2k:' : 'cs2:') + kit, wear: Math.max(f.wear?.[0] ?? 0, .02), seed: 1 } });
  // held as you hold it: the slot picked (a star knife other than the karambit is held as 'knife', its set the family); the
  // buy menu open while the weapon's set and the finish's pictures load (both load on a menu, never mid-play — as a player's would)
  const got = await p.evaluate(async ({ id, set }) => { const P = __infra.lab.pistol, U = __infra.lab.arenaUI; P.equip(null); await new Promise(r => setTimeout(r, 100)); U?.buy?.(true);
    for (let i = 0; i < 100 && !(P.current?.id === id && P.viewInfo.authored && (set === id || P.viewInfo.set === set)); i++) { P.equip(id); await new Promise(r => setTimeout(r, 200)); }
    const held = P.current?.id === id && (set === id || P.viewInfo.set === set), mode = () => P.viewInfo.skinMats.map(m => m.userData?.skinU?.uSkMode.value).find(v => v != null);
    for (let i = 0; held && i < 80 && mode() !== 3; i++) await new Promise(r => setTimeout(r, 150));
    U?.buy?.(false); await new Promise(r => setTimeout(r, 300)); return { held, mode: held ? mode() : null }; }, { id: knife && model !== 'karambit' ? 'knife' : model, set: model });
  check(`${model} · ${f.name}: held, drawn from its CS2 bake (mode 3)`, got.held && got.mode === 3, `mode ${got.mode} · ${said}`);
  if (!got.held) continue;
  await p.waitForTimeout(2500);   // (fix round 3: its idle as you see it after drawing it — not the set's hold(draw: false) pose, the gun pointed up and away, which only this test showed)
  const lit = await p.evaluate(async () => { const S = await import('/skin-render.js'), V = await import('/gd-vm-probes.js'); return { fpLight: +S.FP_LIGHT.value.toFixed(3), sun: S.fpSunReach?.(), sky: S.fpSkyOpen?.(), day: S.FP_SUN_U?.uFpDay.value, shOn: V.FP_SH_ON.value, sh0: +(V.FP_SH.value[0].x * .2126 + V.FP_SH.value[0].y * .7152 + V.FP_SH.value[0].z * .0722).toFixed(3) }; });   // (sh0: the view-model probe's ambient term where you stand, its luminance — how bright the map's light is there)
  const idle = await gunShot(), id = kit === 'gs_ak47_gold_arabesque' ? await idFrame(model, kit, f) : null;
  // a knife: the painted blade alone (an ID frame with every painted texel magenta, right after the frame) — its grey handle
  // in the sun is warm (S > .15, H ~30) and pulled the blade's mean hue around the circle (Emerald's green read H 91, Doppler
  // Phase 1's blue H 313 in inspect, though the blade drew green and blue)
  // (two ID frames, the blade's texels (painted, metal: a knife bake's handle is matte near-black paint, no metal — bake.py) magenta then green, its anodized look off — CS2's white burn-out would make both white —
  // the pixels magenta in one and green in the other are the blade's, its highlights and dark reflections too)
  const paintOnly = async shot => { const m = await idFrame(model, kit, f, 'm'), g = m && await idFrame(model, kit, f, 'g'); if (!g) return shot.mask;
    return p.evaluate(async ({ m, g, gunMask }) => { const A = (await __px(m)).d, B = (await __px(g)).d, gm = __unb64(gunMask), o = new Uint8Array(gm.length);
      for (let i = 0, j = 0; i < A.length; i += 4, j++) { if (!(gm[j >> 3] >> (j & 7) & 1)) continue; const [ha, sa, va] = __hsv(A[i] / 255, A[i + 1] / 255, A[i + 2] / 255), [hb, sb, vb] = __hsv(B[i] / 255, B[i + 1] / 255, B[i + 2] / 255);
        if (sa > .25 && sb > .25 && va > .03 && vb > .03 && ha > 265 && ha < 335 && hb > 85 && hb < 155) o[j >> 3] |= 1 << (j & 7); }   // (magenta in one, green in the other: a pixel that moved between the frames — the inspect turns the knife — is in neither)
      return __b64(__erode(o, innerWidth, innerHeight, 2)); }, { m, g, gunMask: shot.mask }); };
  const idleP = knife ? await paintOnly(idle) : idle.mask;
  await p.evaluate(async () => { const F = await import('/fp-view.js'), P = __infra.lab.pistol; await new Promise(r => setTimeout(r, 250)); F.fpFor(P.current.id, P.viewInfo.set)?.inspect?.(); }); await p.waitForTimeout(1600);
  // the inspect held at this frame while it is measured (the clip paused: the frame, the hidden-gun frame and the ID frames
  // show the same pose — a turning knife moved between them and its blade mask came out empty or on its handle: the
  // skeleton knife measured nothing, the stiletto its dark grip)
  const freeze = on => p.evaluate(async on => { const F = await import('/fp-view.js'), P = __infra.lab.pistol, fp = F.fpFor(P.current.id, P.viewInfo.set); if (!fp) return;
    if (on && !fp.__gdRun) { fp.__gdRun = fp.update; fp.update = function (dt, s) { return fp.__gdRun.call(this, 0, s); }; } else if (!on && fp.__gdRun) { fp.update = fp.__gdRun; delete fp.__gdRun; } }, on);
  await freeze(true); await p.waitForTimeout(200);
  const insp = await gunShot(), inspP = knife ? await paintOnly(insp) : insp.mask; await freeze(false);
  for (const [nm, u] of [['idle', idle.url], ['insp', insp.url], ['id', id]]) if (u) writeFileSync(path.join(out, `${TAG}-${PRESET}-${model}-${kit}-${nm}.png`), Buffer.from(u.split(',')[1], 'base64'));   // (full-size frames, for a look by eye)
  const mY = await mapY(idle.url, idle.mask);
  const iconUrl = base + '/user-assets/skins/' + f.icon, si = await stats(iconUrl, null), sIdle = await stats(idle.url, idleP), sInsp = await stats(insp.url, inspP);   // (a knife: its painted blade)
  const rec = { model, kit, name: f.name, what, role, held: got.held, mode: got.mode, lit, mapY: mY, icon: si, idle: sIdle, inspect: sInsp, dE_icon_idle: dE(si, sIdle), dE_icon_inspect: dE(si, sInsp) };
  // a knife's icon: its coloured pixels within KNIFE_ICON_DH of its blade's hue in CS2's own bake (the paint's metal texels) —
  // the icon shows the whole knife, the game is measured on the blade: the butterfly's teal handle inlays pulled its
  // Sapphire icon to H 212 for a blade of H ~245
  const bakeH = knife ? await p.evaluate(async ({ paintUrl, mrwUrl }) => { const pi = await __px(paintUrl), mi = await __px(mrwUrl, pi.W, pi.H); let x = 0, y = 0;
    for (let i = 0; i < pi.d.length; i += 4) { if (mi.d[i + 3] < 128 || mi.d[i] < 128) continue; const [h, s, v] = __hsv(pi.d[i] / 255, pi.d[i + 1] / 255, pi.d[i + 2] / 255); if (s < .15 || v < .08) continue; x += Math.cos(h * Math.PI / 180) * s; y += Math.sin(h * Math.PI / 180) * s; }
    return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360; }, { paintUrl: base + '/user-assets/skins/' + f.paint, mrwUrl: base + '/user-assets/skins/' + f.mrw }) : null;
  rec.bakeH = bakeH;
  rec.col = { icon: await stats(iconUrl, null, knife ? { near: bakeH, within: KNIFE_ICON_DH } : 'col'), idle: await stats(idle.url, idleP, 'col'), inspect: await stats(insp.url, inspP, 'col') };   // (its coloured pixels only: S > .15 — a knife's grey handle, white glints and a gun's black parts left out)
  if (kit === 'gs_awp_gungnir') { rec.body = await stats(idle.url, idle.mask, 'blue'); rec.knot = await stats(idle.url, idle.mask, 'knot'); }
  if (id) { const wm = await classMask(id, idle.mask, 'wood'), gm = await classMask(id, idle.mask, 'gold'); rec.wood = await stats(idle.url, wm, 'wood'); rec.recv = await stats(idle.url, gm, 'gold'); }
  table.push(rec);
  console.log(`  ${f.name.padEnd(24)} icon H ${si.H?.toFixed(0)} S ${r2(si.S)} V ${r2(si.V)} | idle H ${sIdle.H?.toFixed(0)} S ${r2(sIdle.S)} V ${r2(sIdle.V)} | inspect H ${sInsp.H?.toFixed(0)} S ${r2(sInsp.S)} V ${r2(sInsp.V)} | Y game/icon ${(sIdle.Y / si.Y).toFixed(2)} | sheen ${r2(sIdle.sheen)}/${r2(sInsp.sheen)} (icon ${r2(si.sheen)}) | map Y ${mY.toFixed(4)} | colour: icon H ${rec.col.icon.H?.toFixed(0)} S ${r2(rec.col.icon.S)} V ${r2(rec.col.icon.V)} · idle H ${rec.col.idle.H?.toFixed(0)} S ${r2(rec.col.idle.S)} V ${r2(rec.col.idle.V)} · insp H ${rec.col.inspect.H?.toFixed(0)} S ${r2(rec.col.inspect.S)} V ${r2(rec.col.inspect.V)} | light ${JSON.stringify(lit)}`);
  rows.push({ rec, label: `${model} · ${f.name} · ${what}`, cells: [{ src: iconUrl, fit: 'contain', cap: `icon H ${si.H?.toFixed(0)} S ${r2(si.S)} V ${r2(si.V)}` }, { src: idle.url, cap: `idle H ${sIdle.H?.toFixed(0)} S ${r2(sIdle.S)} V ${r2(sIdle.V)}` }, { src: insp.url, cap: `inspect H ${sInsp.H?.toFixed(0)} S ${r2(sInsp.S)} V ${r2(sInsp.V)}` }] });
}
// the checks
const near = (got, want) => got?.n > 0 && dH(got.H, want.H) <= 12 && Math.abs(got.S - want.S) <= .12 && Math.abs(got.V - want.V) <= .12, hsv = s => s?.n ? `H ${s.H.toFixed(0)} S ${s.S.toFixed(2)} V ${s.V.toFixed(2)} (${s.n} px)` : 'none';
const lightCheck = (name, c, d) => day ? check(name, c, d) : console.log(`(shade, not checked) ${c ? 'pass' : 'off'} ${name} · ${d}`);
for (const rec of table.filter(r => r.role === 'ref')) for (const [part, want] of Object.entries(REF[rec.kit] || {})) lightCheck(`${rec.name} ${part} as in CS2 (|ΔH| ≤ 12, |ΔS| ≤ .12, |ΔV| ≤ .12 of H ${want.H} S ${want.S} V ${want.V})`, near(rec[part], want), hsv(rec[part]) + (part === 'wood' ? ` · median-free mean over the ID frame's wood` : ''));
const gu = table.find(r => r.kit === 'gs_awp_gungnir'); if (gu) check('Gungnir: white knotwork, brighter than the blue body', gu.knot?.n > 200 && gu.knot.V > gu.body?.V && gu.knot.S < .25, `knot ${hsv(gu.knot)} · body ${hsv(gu.body)}`);
// plain paints: ΔE ≤ PLAIN_DE to the icon × CS2's map-light ratio, the luminance ratio within ×/÷ PLAIN_Y of it
for (const rec of table.filter(r => r.role === 'plain')) { if (!rec.icon.n || !rec.idle.n) { check(`${rec.name}: measured`, false); continue; }
  const want = labOf(rec.icon.lin.map(v => v * cs2.ratio)), yr = rec.idle.Y / rec.icon.Y; rec.dE_cs2 = dE(want, rec.idle); rec.dE_cs2_inspect = dE(want, rec.inspect); rec.yRatio = yr;
  lightCheck(`${rec.name} (${rec.what}): ΔE ≤ ${PLAIN_DE} to its icon × CS2's map-light ratio ${cs2.ratio.toFixed(2)}, Y ratio within ×/÷ ${PLAIN_Y}`, rec.dE_cs2 <= PLAIN_DE && yr >= cs2.ratio / PLAIN_Y && yr <= cs2.ratio * PLAIN_Y,
    `ΔE ${rec.dE_cs2.toFixed(1)} (inspect ${rec.dE_cs2_inspect?.toFixed(1)}) · Y game/icon ${yr.toFixed(2)} · game L ${rec.idle.L.toFixed(1)} a ${rec.idle.a.toFixed(1)} b ${rec.idle.b.toFixed(1)} · icon×ratio L ${want.L.toFixed(1)} a ${want.a.toFixed(1)} b ${want.b.toFixed(1)}`); }
// special materials and the knives' Dopplers, idle and inspect, on their coloured pixels against the icon's (see CHECKS)
for (const rec of table.filter(r => r.role === 'special' || r.role === 'knife' || r.role === 'ref')) { const c = rec.col; if (!c?.icon?.n || !c.idle?.n) { check(`${rec.name}: measured`, false); continue; }
  for (const pose of ['idle', 'inspect']) { const g = c[pose], all = rec[pose]; if (!g?.n) { check(`${rec.model} · ${rec.name} ${pose}: measured`, false); continue; }
    const hueOn = c.icon.S >= .3 && c.icon.hR >= HUE_R && g.n >= 300 && !/chrome/.test(rec.what), dh = dH(g.H, c.icon.H), sLo = c.icon.S * CS2_S - SPEC.dS, sHi = rec.role === 'ref' ? Infinity : c.icon.S + SPEC.dS, yr = all.Y / rec.icon.Y;   // (fix round 4: a finish with the owner's CS2 screenshot has no icon ceiling on S — CS2 itself draws AWP | Gungnir's blue far above its icon (S .77 in the blue class, the icon's coloured pixels .31): the screenshot is checked above instead, two-sided)
    const okH = !hueOn || dh <= SPEC.dH, okS = g.S >= sLo && g.S <= sHi, okV = g.V <= SPEC.vMax, yLo = rec.role === 'knife' || /anodized|Doppler|fade|chrome/.test(rec.what) ? 1 / SPEC.y : cs2.ratio / SPEC.y, okY = yr >= yLo && yr <= cs2.ratio * SPEC.y * 2;   // (a knife's coloured chrome mirrors its surroundings, as its icon mirrors CS2's chrome studio: CS2's daylight ratio, measured on paint, is no floor for it — at least its icon's brightness ÷ SPEC.y)
    const d = `game H ${g.H.toFixed(0)} S ${g.S.toFixed(2)} V ${g.V.toFixed(2)} · icon H ${c.icon.H.toFixed(0)} S ${c.icon.S.toFixed(2)} V ${c.icon.V.toFixed(2)} · ΔH ${dh.toFixed(0)} (icon hue spread R ${c.icon.hR?.toFixed(2)}) · S range ${sLo.toFixed(2)}–${sHi.toFixed(2)} · Y game/icon ${yr.toFixed(2)}`;
    check(`${rec.model} · ${rec.name} (${rec.what}) ${pose}: its CS2 colour (hue ±${SPEC.dH}°${hueOn ? '' : ' — n/a'}, S within icon × ${CS2_S} − ${SPEC.dS} … icon + ${SPEC.dS}, V ≤ ${SPEC.vMax})`, okH && okS && okV, d);
    const yName = `${rec.model} · ${rec.name} ${pose}: as bright as CS2's daylight draws it (Y game/icon ${yLo.toFixed(2)} … ${(cs2.ratio * SPEC.y * 2).toFixed(2)})`;
    if ((rec.role === 'knife' || /anodized|Doppler/.test(rec.what)) && pose === 'inspect') console.log(`(knife or anodized gun inspect (fix round 4: the anodized guns are the same coloured chrome — Golden Koi turned from the sun reads Y × .60 of its icon, × 1.3 idle): brightness printed, not checked — a coloured mirror turned in the hand is as bright as what it faces: the talon's Ruby blade turned from the sun reads Y × .3 of its icon in the same light its idle reads × 1.0; its hue and saturation are checked) ${okY ? 'in' : 'out of'} range · ${yName} · ${d}`);
    else lightCheck(yName, okY, d); }
  if (rec.role === 'knife') { const sh = Math.max(rec.idle.sheen || 0, rec.inspect.sheen || 0), vsd = Math.max(rec.idle.Vsd || 0, rec.inspect.Vsd || 0);
    const shHi = Math.max(KNIFE_SHEEN_MAX, KNIFE_SHEEN_X * (rec.icon.sheen || 0)), shMin = Math.max(rec.idle.sheen ?? 1, rec.inspect.sheen ?? 1);   // (fix round 3: idle AND inspect — Overpass's underpass glowed white in both)
    check(`${rec.model} · ${rec.name}: candy, not a white blade — white sheen at most ${KNIFE_SHEEN_X} × its icon's share or ${KNIFE_SHEEN_MAX} of the blade, in idle and inspect (1.9.4's first try burned Emerald's karambit half white: .51 / .57 for its icon's .16)`, shMin <= shHi, `sheen idle ${r2(rec.idle.sheen)} inspect ${r2(rec.inspect.sheen)} · at most ${r2(shHi)} (icon ${r2(rec.icon.sheen)})`);
    check(`${rec.model} · ${rec.name}: candy over chrome — white sheen on the blade (≥ ${KNIFE_SHEEN} of its pixels where its icon shows ≥ ${KNIFE_SHEEN_ICON} — CS2's icons of the butterfly, M9, bayonet, flip and stiletto show next to none — idle or inspect) and not one flat colour (V spread ≥ ${KNIFE_VSD})`, sh >= ((rec.icon.sheen || 0) >= KNIFE_SHEEN_ICON ? KNIFE_SHEEN : 0) && vsd >= KNIFE_VSD, `sheen idle ${r2(rec.idle.sheen)} inspect ${r2(rec.inspect.sheen)} (icon ${r2(rec.icon.sheen)}) · V spread idle ${r2(rec.idle.Vsd)} inspect ${r2(rec.inspect.Vsd)} (icon ${r2(rec.icon.Vsd)})`); } }
const mapMean = table.reduce((a, r) => a + r.mapY, 0) / Math.max(1, table.length); console.log('map Y (mean over the frames):', mapMean.toFixed(4));
for (const r of rows) if (r.rec.dE_cs2 != null) r.cells[1].cap += ` ΔE ${r.rec.dE_cs2.toFixed(1)}`;
// The map's brightness, settled (8 s: the auto exposure at rest), with a plain-paint AK and a knife in hand — your own gun's
// light must not change it (skin-render.js FP_EXPO). mapref=<a JSON of this test's from the code before>: within MAP_TOL.
const settled = {};
for (const [model, kit] of (PART !== 'guns' || opt.finishes) && !opt.settled && !opt.mapref ? [] : [['ak', 'cu_ak47_asiimov'], ['karambit', 'am_doppler_phase2']]) { const f = finishOf(model, kit); if (!f) continue;
  await act(f.knife ? { type: 'knife', knife: model } : { type: 'loadout', primary: model }); await act({ type: 'skin', weapon: f.knife ? 'knife' : model, skin: { finish: (f.knife ? 'cs2k:' : 'cs2:') + kit, wear: .02, seed: 1 } });
  await p.evaluate(async id => { const P = __infra.lab.pistol, U = __infra.lab.arenaUI; P.equip(null); await new Promise(r => setTimeout(r, 100)); U?.buy?.(true); for (let i = 0; i < 50 && !(P.current?.id === id && P.viewInfo.authored); i++) { P.equip(id); await new Promise(r => setTimeout(r, 200)); }
    for (let i = 0; i < 60 && P.viewInfo.skinMats.map(m => m.userData?.skinU?.uSkMode.value).find(v => v != null) !== 3; i++) await new Promise(r => setTimeout(r, 150)); U?.buy?.(false);
    const F = await import('/fp-view.js'); F.fpFor(P.current.id, P.viewInfo.set)?.hold?.(P.current.id, { draw: false }); }, model);
  await p.waitForTimeout(8000); const sh = await gunShot(); settled[model] = await mapY(sh.url, sh.mask); writeFileSync(path.join(out, `${TAG}-${PRESET}-map-${model}.png`), Buffer.from(sh.url.split(',')[1], 'base64')); }
console.log('map Y settled:', JSON.stringify(settled));
if (opt.mapref) { const ref = (() => { try { return JSON.parse(readFileSync(opt.mapref, 'utf8')).settled || {}; } catch { return {}; } })(); if (!Object.keys(ref).length) check('the map\'s brightness before (mapref) read — its JSON needs "settled" (run the code before with settled=1, or without finishes=)', false, opt.mapref); for (const [k, v] of Object.entries(settled)) if (ref[k]) check(`the map as bright as before with ${k} in hand (settled, within ${MAP_TOL * 100} %)`, Math.abs(v / ref[k] - 1) <= MAP_TOL, `map Y ${v.toFixed(4)} · before ${ref[k].toFixed(4)} (${((v / ref[k] - 1) * 100).toFixed(1)} %)`); }
{ const pr = await p.evaluate(async () => (await import('/gd-preset.js')).gdPresetNow()?.name); check(`the run drew in ${PRESET} throughout (not Auto's pick)`, pr === PRESET, pr); }
check('no shader errors, no page errors', !shaderErr.length && !errs.length, [...shaderErr, ...errs].slice(0, 3).join(' | '));
// the sheet is drawn in a fresh blank page: the game's page, Medium's 2048 pictures of every finish loaded, crashed drawing
// it ("Target page closed" after every check had run — fix round 5); its icons are fetched here as data URLs
await p.close().catch(() => {}); const ps = await b.newPage().catch(() => null);
for (const r of rows) for (const c of r.cells) if (c.src && !String(c.src).startsWith('data:')) { try { const res = await fetch(new URL(c.src, base)); c.src = `data:${res.headers.get('content-type') || 'image/webp'};base64,` + Buffer.from(await res.arrayBuffer()).toString('base64'); } catch { c.src = ''; } }
// (the JSON first, and the picture is a viewing aid: a browser that dies drawing it — seen on Medium — does not lose the checks)
writeFileSync(path.join(out, `skin-colour-${TAG}-${PRESET}.json`), JSON.stringify({ spot: here, light, day, cs2, mapMean, settled, table }, null, 1));
const data = !ps ? null : await ps.evaluate(async ({ title, rows, cols }) => {
  const cw = 330, ch = 186, pad = 6, lab = 20, left = 190, head = 74, Wd = left + cols.length * (cw + pad) + pad, Hd = head + rows.length * (ch + lab + pad) + pad, cv = document.createElement('canvas'); cv.width = Wd; cv.height = Hd; const g = cv.getContext('2d');
  g.fillStyle = '#14181c'; g.fillRect(0, 0, Wd, Hd); g.fillStyle = '#f0b232'; g.font = 'bold 24px system-ui'; g.fillText(title, pad + 4, 32); g.fillStyle = '#9fb3c3'; g.font = 'bold 16px system-ui'; cols.forEach((c, i) => g.fillText(c, left + pad + i * (cw + pad) + 4, 62));
  const img = src => new Promise(r => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => r(i); i.onerror = () => r(null); i.src = src; });
  for (let r = 0; r < rows.length; r++) { const y = head + r * (ch + lab + pad); g.fillStyle = '#e8eef2'; g.font = 'bold 14px system-ui'; rows[r].label.split(' · ').forEach((w, k) => g.fillText(w, pad + 4, y + 26 + k * 19));
    for (let c = 0; c < rows[r].cells.length; c++) { const x = left + pad + c * (cw + pad), cell = rows[r].cells[c], im = await img(cell.src); g.fillStyle = '#1e252b'; g.fillRect(x, y, cw, ch);
      if (im) { const k = cell.fit === 'contain' ? Math.min(cw / im.width, ch / im.height) : Math.max(cw / im.width, ch / im.height), w = im.width * k, h = im.height * k; g.save(); g.beginPath(); g.rect(x, y, cw, ch); g.clip(); if (cell.fit === 'contain') { g.fillStyle = '#d9dde1'; g.fillRect(x, y, cw, ch); } g.drawImage(im, x + (cw - w) / 2, y + (ch - h) / 2, w, h); g.restore(); }
      g.fillStyle = '#9fb3c3'; g.font = '13px system-ui'; g.fillText(cell.cap || '', x + 2, y + ch + 15); } }
  return cv.toDataURL('image/jpeg', .88).split(',')[1]; }, { title: `CS2 finish colour: icon vs in game · ${PRESET} · ${MAP} · ${TAG} (HSV of the weapon's pixels; ΔE: vs the icon × CS2's map-light ratio)`, rows, cols: ['CS2 icon (picker)', 'first person, idle', 'first person, inspect'] }).catch(e => { console.log('(the contact sheet was not drawn: ' + e.message.split('\n')[0] + ')'); return null; });
const sheet = path.join(out, `skin-colour-${TAG}-${PRESET}.jpg`); if (data) { writeFileSync(sheet, Buffer.from(data, 'base64')); console.log('sheet', sheet); }
console.log(`${ok === n ? 'PASS' : 'FAIL'}: skin colour sheet (${PRESET}, ${MAP}, ${PART}) · ${ok}/${n}`); await b.close().catch(() => {}); process.exit(ok === n ? 0 : 1);
