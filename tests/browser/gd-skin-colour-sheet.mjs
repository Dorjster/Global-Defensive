// CS2 finishes' colour in game against CS2's own pictures (1.9.3 "pale skins": AWP | Gungnir, AK | Gold Arabesque and the
// other special-material finishes looked washed out, then dark). Practice on a map (no bots), one graphics preset per run,
// one fixed sunlit spot (Mirage's A site by default: a ray toward the map's sun and one straight up both clear, as in the
// owner's CS2 screenshots). Per finish: the gun held in first person with the CS2 bake (mode 3; the skin gate forced
// open — that gate is another check's business), its idle pose and its inspect; the gun's own pixels (the frame against
// one with the gun's meshes hidden) are measured — mean HSV, the CIELAB colour of their mean linear colour — next to
// the same numbers on the econ icon's opaque pixels. A side-by-side sheet (icon · idle · inspect) and a JSON into <out>.
// CHECKS (idle pose, where the framing is fixed — 1280 × 720):
//  · AWP | Gungnir: its blue painted body (the gun's pixels of hue 190–245, S > .35) within |ΔH| ≤ 12°, |ΔS| ≤ .12,
//    |ΔV| ≤ .12 of the owner's CS2 screenshot (gd-plans b15 paleskins/owner-refs/awp-gungnir-cs2.png, the painted
//    region: H 207, S .59, V .69), and its knotwork white (bluish white: S < .25, V > .45, hue 160–260) brighter than the body.
//  · AK-47 | Gold Arabesque: the receiver (gun pixels, S > .12, in 840–1040 × 470–600) within the same bounds of H 54,
//    S .35, V .79, the wooden stock (1060–1150 × 650–720, S > .05) of H 24, S .36, V .75 (owner-refs/ak-gold-arabesque-cs2.png).
//  · 8 other special finishes and 3 plain paints: ΔE ≤ 10 (CIE76) between the gun's colour and its icon's colour scaled
//    by the MAP-LIGHT RATIO — how much brighter the map's light at this spot draws a gun than CS2's icon studio does:
//    measured here, on the 3 plain paints (no metal, no special rule: only the light differs), as the mean of
//    Y(game) / Y(icon) (CIE luminance of the mean linear colour). Each icon's mean linear colour × the ratio → CIELAB.
//    The plain paints are checked against it too (then it is their hue and chroma that count).
//  · every finish drawn from its bake, no shader / page errors.
// Skipped without the imported CS2 finishes (CI). Muted.
//   GD_ASSETS_DIR=… GD_MAPS_DIR=… node tests/browser/gd-skin-colour-sheet.mjs <repo-root> <out-dir> [preset=Medium] [map=mirage] [tag=now] [finishes=sniper:gs_awp_gungnir,…] [pos="setpos x y z;setang p y 0"] [tweak=<page js file>]
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root = '.', out = path.join(os.tmpdir(), 'gd-skin-colour-sheet'), ...rest] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const opt = Object.fromEntries(rest.map(a => a.split('='))), PRESET = opt.preset || 'Medium', TAG = opt.tag || 'now';
const APP = path.join(os.homedir(), 'Library/Application Support/Global Defensive'), ASSETS = process.env.GD_ASSETS_DIR || path.join(APP, 'assets'), MAPS = process.env.GD_MAPS_DIR || path.join(APP, 'maps');
const man = (() => { try { return JSON.parse(readFileSync(path.join(ASSETS, 'skins', 'skins.json'), 'utf8')); } catch { return null; } })();
if (!man?.weapons) { console.log('SKIP: no CS2 finishes imported in ' + ASSETS); process.exit(0); }
// [model, kit, what it is, role] — role 'ref': checked against the owner's CS2 screenshot; 'special': special materials
// (gunsmith golds and patinas, anodized, Doppler, patina) against the ratio-scaled icon; 'plain': plain paints (the ratio)
const DEFAULT = [['sniper', 'gs_awp_gungnir', 'gunsmith', 'ref'], ['ak', 'gs_ak47_gold_arabesque', 'gunsmith gold', 'ref'],
  ['m4s', 'gs_m4a1s_snakebite_gold', 'gunsmith gold', 'special'], ['m4', 'gs_m4a4_royal_squire', 'gunsmith', 'special'], ['m4', 'gs_m4a4_emperor', 'gunsmith', 'special'],
  ['sniper', 'gs_awp_hydra', 'gunsmith', 'special'], ['p2000', 'gs_p2000_imperial_dragon', 'gunsmith', 'special'], ['sniper', 'am_awp_glory', 'anodized multi', 'special'],
  ['pistol', 'am_gamma_doppler_phase2_glock', 'Doppler', 'special'], ['sawedoff', 'aq_sawedoff_blackgold', 'patina', 'special'],
  ['ak', 'cu_fireserpent_ak47_bravo', 'control: custom', 'plain'], ['ak', 'hy_ak47lam', 'control: hydro', 'plain'], ['ak', 'cu_ak47_asiimov', 'control: custom', 'plain']];
// the owner's CS2 screenshots, measured (owner-refs, painted regions): HSV, H in degrees
const REF = { gs_awp_gungnir: { body: { H: 207, S: .59, V: .69 } }, gs_ak47_gold_arabesque: { recv: { H: 54, S: .35, V: .79 }, wood: { H: 24, S: .36, V: .75 } } };
const BOX = { recv: [840, 470, 1040, 600, .12], wood: [1060, 650, 1150, 720, .05] };
const MAP_SPOT = { mirage: 'setpos -840 -1560 -103.9;setang 0 90 0' };   // (Mirage's A site, in the sun and under the open sky)
const LIST = (opt.finishes ? opt.finishes.split(',').map(s => s.split(':')).map(([m, k]) => DEFAULT.find(d => d[1] === k) || [m, k, '', 'special']) : DEFAULT).filter(([m, k]) => man.weapons[m]?.finishes?.[k]);
const server = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'GDSKCL', HOST_KEY: 'k', GD_DATA_DIR: mkdtempSync(path.join(os.tmpdir(), 'gd-skc-')), GD_ASSETS_DIR: ASSETS, GD_MAPS_DIR: MAPS }, stdio: ['ignore', 'pipe', 'pipe'] });
process.on('exit', () => { try { server.kill(); } catch {} });
const base = await new Promise(r => server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) r('http://127.0.0.1:' + m[1]); }));
const b = await chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--use-angle=metal', '--mute-audio'] });
let ok = 0, n = 0; const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 500) : '')); };
const W = 1280, H = 720, p = await b.newPage({ viewport: { width: W, height: H } }), errs = [], shaderErr = [];
p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept()); p.on('console', m => { const t = m.text(); if (/Shader Error|ERROR: 0:|VALIDATE_STATUS/i.test(t)) shaderErr.push(t.slice(0, 800)); });
await p.addInitScript(g => { localStorage.setItem('infra-name', 'Viewer'); localStorage.setItem('infra-face-name', 'Viewer'); localStorage.setItem('infra-face', 'smile'); localStorage.setItem('infra-player-preferences', JSON.stringify({ graphics: g })); }, PRESET);
await p.goto(base + '/'); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 60000 }); await p.waitForTimeout(800);
await p.evaluate(() => document.querySelector('[data-start=arena]').click()); await p.waitForTimeout(400);
await p.selectOption('#ss-ar-kind', 'practice'); await p.waitForTimeout(200); await p.selectOption('#ss-ar-map', opt.map || 'mirage').catch(() => p.selectOption('#ss-ar-map', 'dust2')); await p.selectOption('#ss-ar-bots', '0').catch(() => {}); await p.evaluate(() => document.getElementById('ss-ar-solo').click());
await p.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), null, { timeout: 300000 }); await p.waitForTimeout(2000);
if (await p.evaluate(() => { const e = document.getElementById('start-screen'); return !!e && !e.hidden; })) await p.keyboard.press('Escape');
await p.evaluate(async () => { const F = await import('/fp-view.js'), T = await import('/skin-textures.js'); await F.fpSetsReady?.(); T.setSkinGate(() => true, () => true);
  const st = document.createElement('style'); st.textContent = '#ar-buy,#gd-hud,#ar-top,#ar-alive,#ar-money,#ar-feed,#gd-wp,#gd-radar,#crosshair,.crosshair,[id^="gd-"]:not(canvas):not(#gd-console){visibility:hidden!important}'; document.head.appendChild(st); __infra.lab.campaignUI?.close?.(); __infra.lab.arenaUI?.buy?.(false); });
await p.waitForTimeout(1000);
// one fixed spot and aim for every run (the map's light where you stand lights your gun): pos="setpos …;setang …", else the map's sunlit spot above
await p.evaluate(() => __infra.lab.enter?.()); await p.waitForTimeout(800);
const conLine = async l => { await p.keyboard.press('Backquote'); await p.waitForTimeout(250); await p.keyboard.type(l); await p.keyboard.press('Enter'); await p.waitForTimeout(400); await p.keyboard.type('getpos'); await p.keyboard.press('Enter'); await p.waitForTimeout(300);
  const t = await p.evaluate(() => [...document.querySelectorAll('#gd-console .gc-out div')].map(d => d.textContent).filter(t => t.startsWith('setpos')).pop()); await p.keyboard.press('Backquote'); await p.waitForTimeout(250); return t; };
const POS = opt.pos || MAP_SPOT[opt.map || 'mirage']; const here = POS ? await conLine(POS) : null; console.log('spot', here); await p.waitForTimeout(1200);
// the view-model light probes: the game bakes them behind the loading card within a time budget (Low 1.2 s, else 2.5 s —
// on a busy machine fewer points, so the probe nearest this spot differs run to run); here every point is baked, no
// budget, so each run lights the gun the same (gd-vm-probes.js: as on a fast machine)
const probes = await p.evaluate(async () => { const V = await import('/gd-vm-probes.js'), A = await import('/arena-maps.js'), L = await import('/facility-layout.js'), C = await import('/cs2-render.js'), id = __infra.lab.world?.operations?.game?.arena?.map || __infra.lab.lan?.world?.operations?.game?.arena?.map;
  const map = A.ARENA_MAPS[id]; if (!map) return { id, n: 0 }; const pts = V.vmProbePoints(map, { cx: L.ARENA.cx, cz: L.ARENA.cz, eye: 9.7 });
  const rec = await V.bakeVmProbes('colour-sheet-' + id, { renderer: __infra.renderer, scene: __infra.scene, points: pts, hide: [__infra.camera], grade: [C.GRADE_U.uGrade, C.GRADE_U.uExpOn], maxMs: 120000 }); return { id, points: pts.length, n: rec?.probes?.length || 0 }; });
console.log('probes', JSON.stringify(probes)); await p.waitForTimeout(1200);
if (opt.tweak) console.log('tweak', await p.evaluate(async code => { try { return String(await (0, eval)('(async () => {' + code + '})()')); } catch (e) { return 'ERR ' + e.message; } }, readFileSync(opt.tweak, 'utf8')));   // (tuning: page code run once here)
const light = await p.evaluate(async () => { const S = await import('/skin-render.js'); return { sun: S.fpSunReach?.(), sky: S.fpSkyOpen?.() }; }); console.log('sun reach', light.sun, 'sky', light.sky);
const act = a => p.evaluate(a => __infra.lab.lan.act({ type: 'arena', action: a }).then(r => String(r), e => 'ERR ' + e.message), a);
// the gun's pixels: this frame against the same frame with the gun's meshes hidden (the arms and the map stay)
const gunShot = async () => {
  const hide = v => p.evaluate(v => { const P = __infra.lab.pistol, mats = P.viewInfo.skinMats; globalThis.__gunHid ??= []; if (!v) { for (const m of globalThis.__gunHid) m.visible = true; globalThis.__gunHid = []; return; }
    __infra.scene.traverse(o => { if (o.isMesh && o.visible && [].concat(o.material).some(m => mats.includes(m))) { o.visible = false; globalThis.__gunHid.push(o); } }); }, v);
  const a = 'data:image/png;base64,' + (await p.screenshot({ type: 'png' })).toString('base64'); await hide(true); await p.waitForTimeout(120);
  const z = 'data:image/png;base64,' + (await p.screenshot({ type: 'png' })).toString('base64'); await hide(false);
  const mask = await p.evaluate(async ({ a, z }) => { const ld = u => new Promise(r => { const i = new Image(); i.onload = () => { const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight; const g = c.getContext('2d'); g.drawImage(i, 0, 0); r(g.getImageData(0, 0, c.width, c.height).data); }; i.src = u; });
    const A = await ld(a), Z = await ld(z), o = new Uint8Array(Math.ceil(A.length / 32)); for (let i = 0, j = 0; i < A.length; i += 4, j++) if (Math.abs(A[i] - Z[i]) + Math.abs(A[i + 1] - Z[i + 1]) + Math.abs(A[i + 2] - Z[i + 2]) > 24) o[j >> 3] |= 1 << (j & 7);
    let s = ''; for (let i = 0; i < o.length; i += 8192) s += String.fromCharCode(...o.subarray(i, i + 8192)); return btoa(s); }, { a, z });
  return { url: a, mask };
};
// the numbers, in the page (both sides measured by the same code): sel — null (all opaque / gun pixels), 'blue' / 'knot'
// (Gungnir's classes), or [x0, y0, x1, y1, minS] (a box)
const stats = (url, maskB64, sel = null) => p.evaluate(async ({ url, maskB64, sel }) => {
  const im = await new Promise((r, j) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => r(i); i.onerror = j; i.src = url; }), c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; const g = c.getContext('2d'); g.drawImage(im, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height).data, mb = maskB64 ? Uint8Array.from(atob(maskB64), ch => ch.charCodeAt(0)) : null, W = c.width;
  const lin = v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4, f = t => t > .008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
  let n = 0, S = 0, V = 0, hx = 0, hy = 0, R = 0, G = 0, B = 0;
  for (let i = 0, j = 0; i < d.length; i += 4, j++) { if (mb ? !(mb[j >> 3] >> (j & 7) & 1) : d[i + 3] < 230) continue;
    const r = d[i] / 255, gg = d[i + 1] / 255, bb = d[i + 2] / 255, mx = Math.max(r, gg, bb), mn = Math.min(r, gg, bb), s = mx > 1e-3 ? (mx - mn) / mx : 0, dd = Math.max(mx - mn, 1e-6);
    const h = (mx === r ? ((gg - bb) / dd + 6) % 6 : mx === gg ? (bb - r) / dd + 2 : (r - gg) / dd + 4) * 60;
    if (sel === 'blue' && !(h > 190 && h < 245 && s > .35 && mx > .15)) continue;
    if (sel === 'knot' && !(s < .25 && mx > .45 && ((h > 160 && h < 260) || s < .05))) continue;
    if (Array.isArray(sel)) { const x = j % W, y = (j / W) | 0; if (x < sel[0] || y < sel[1] || x >= sel[2] || y >= sel[3] || s <= sel[4]) continue; }
    S += s; V += mx; hx += Math.cos(h * Math.PI / 180); hy += Math.sin(h * Math.PI / 180); R += lin(r); G += lin(gg); B += lin(bb); n++; }
  if (!n) return { n: 0 }; R /= n; G /= n; B /= n;
  const X = (.4124 * R + .3576 * G + .1805 * B) / .95047, Y = .2126 * R + .7152 * G + .0722 * B, Z = (.0193 * R + .1192 * G + .9505 * B) / 1.08883;
  return { n, H: (Math.atan2(hy, hx) * 180 / Math.PI + 360) % 360, S: S / n, V: V / n, lin: [R, G, B], Y, L: 116 * f(Y) - 16, a: 500 * (f(X) - f(Y)), b: 200 * (f(Y) - f(Z)) }; }, { url, maskB64, sel });
const labOf = ([R, G, B]) => { const f = t => t > .008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116, X = (.4124 * R + .3576 * G + .1805 * B) / .95047, Y = .2126 * R + .7152 * G + .0722 * B, Z = (.0193 * R + .1192 * G + .9505 * B) / 1.08883; return { L: 116 * f(Y) - 16, a: 500 * (f(X) - f(Y)), b: 200 * (f(Y) - f(Z)) }; };
const dE = (x, y) => x && y ? Math.hypot(x.L - y.L, x.a - y.a, x.b - y.b) : null, dH = (a, b) => { const d = Math.abs(a - b) % 360; return Math.min(d, 360 - d); };
const r2 = v => Math.round(v * 1000) / 1000, rows = [], table = [];
for (const [model, kit, what, role] of LIST) {
  const f = man.weapons[model].finishes[kit], kind = ['usps', 'deagle', 'pistol', 'p2000', 'p250', 'fiveseven', 'cz75', 'tec9', 'elite', 'revolver'].includes(model) ? 'secondary' : 'primary';
  await act({ type: 'loadout', [kind]: model });
  const held = await p.evaluate(async id => { const P = __infra.lab.pistol; P.equip(null); await new Promise(r => setTimeout(r, 100)); for (let i = 0; i < 50 && !(P.current?.id === id && P.viewInfo.authored); i++) { P.equip(id); await new Promise(r => setTimeout(r, 200)); } return P.current?.id === id; }, model);
  const skin = { finish: 'cs2:' + kit, fb: f.fbId, wear: Math.max(f.wear?.[0] ?? 0, .02), seed: 1, stickers: [] };
  const mode = await p.evaluate(async skin => { const P = __infra.lab.pistol, S = await import('/skin-render.js'), mats = P.viewInfo.skinMats; clearInterval(globalThis.__skInt); globalThis.__skInt = setInterval(() => S.applySkin(mats, skin, false), 100); S.applySkin(mats, skin, false);
    for (let i = 0; i < 80; i++) { if (mats[0]?.userData?.skinU?.uSkMode.value === 3) break; await new Promise(r => setTimeout(r, 150)); } return mats[0]?.userData?.skinU?.uSkMode.value; }, skin);
  await p.evaluate(async () => { const F = await import('/fp-view.js'), P = __infra.lab.pistol; F.fpFor(P.current.id, P.viewInfo.set)?.hold?.(P.current.id, { draw: false }); }); await p.waitForTimeout(1500);
  const lit = await p.evaluate(async () => { const S = await import('/skin-render.js'), V = await import('/gd-vm-probes.js'); return { fpLight: +S.FP_LIGHT.value.toFixed(3), sun: S.fpSunReach?.(), sky: S.fpSkyOpen?.(), day: S.FP_SUN_U?.uFpDay.value, shOn: V.FP_SH_ON.value, sh0: Array.from(V.FP_SH.value[0]?.toArray?.() || []).map(v => +v.toFixed(2)) }; });
  const idle = await gunShot();
  await p.evaluate(async () => { const F = await import('/fp-view.js'), P = __infra.lab.pistol; await new Promise(r => setTimeout(r, 250)); F.fpFor(P.current.id, P.viewInfo.set)?.inspect?.(); }); await p.waitForTimeout(1600);
  const insp = await gunShot();
  for (const [nm, u] of [['idle', idle.url], ['insp', insp.url]]) writeFileSync(path.join(out, `${TAG}-${PRESET}-${model}-${kit}-${nm}.png`), Buffer.from(u.split(',')[1], 'base64'));   // (full-size frames, for a look by eye)
  const iconUrl = base + '/user-assets/skins/' + f.icon, si = await stats(iconUrl, null), sIdle = await stats(idle.url, idle.mask), sInsp = await stats(insp.url, insp.mask);
  const rec = { model, kit, name: f.name, what, role, held, mode, lit, icon: si, idle: sIdle, inspect: sInsp, dE_icon_idle: dE(si, sIdle), dE_icon_inspect: dE(si, sInsp) };
  if (kit === 'gs_awp_gungnir') { rec.body = await stats(idle.url, idle.mask, 'blue'); rec.knot = await stats(idle.url, idle.mask, 'knot'); }
  if (kit === 'gs_ak47_gold_arabesque') { rec.recv = await stats(idle.url, idle.mask, BOX.recv); rec.wood = await stats(idle.url, idle.mask, BOX.wood); }
  table.push(rec); check(`${model} · ${f.name}: held, drawn from its CS2 bake (mode 3)`, held && mode === 3, `mode ${mode}`);
  console.log(`  ${f.name.padEnd(24)} icon H ${si.H?.toFixed(0)} S ${r2(si.S)} V ${r2(si.V)} | idle H ${sIdle.H?.toFixed(0)} S ${r2(sIdle.S)} V ${r2(sIdle.V)} | inspect H ${sInsp.H?.toFixed(0)} S ${r2(sInsp.S)} V ${r2(sInsp.V)} | Y game/icon ${(sIdle.Y / si.Y).toFixed(2)} | light ${JSON.stringify(lit)}`);
  rows.push({ rec, label: `${model} · ${f.name} · ${what}`, cells: [{ src: iconUrl, fit: 'contain', cap: `icon H ${si.H?.toFixed(0)} S ${r2(si.S)} V ${r2(si.V)}` }, { src: idle.url, cap: `idle H ${sIdle.H?.toFixed(0)} S ${r2(sIdle.S)} V ${r2(sIdle.V)}` }, { src: insp.url, cap: `inspect H ${sInsp.H?.toFixed(0)} S ${r2(sInsp.S)} V ${r2(sInsp.V)}` }] });
}
// the checks
const near = (got, want) => got?.n > 0 && dH(got.H, want.H) <= 12 && Math.abs(got.S - want.S) <= .12 && Math.abs(got.V - want.V) <= .12, hsv = s => s?.n ? `H ${s.H.toFixed(0)} S ${s.S.toFixed(2)} V ${s.V.toFixed(2)} (${s.n} px)` : 'none';
for (const rec of table.filter(r => r.role === 'ref')) for (const [part, want] of Object.entries(REF[rec.kit] || {})) check(`${rec.name} ${part} as in CS2 (|ΔH| ≤ 12, |ΔS| ≤ .12, |ΔV| ≤ .12 of H ${want.H} S ${want.S} V ${want.V})`, near(rec[part], want), hsv(rec[part]));
const gu = table.find(r => r.kit === 'gs_awp_gungnir'); if (gu) check('Gungnir: white knotwork, brighter than the blue body', gu.knot?.n > 200 && gu.knot.V > gu.body?.V && gu.knot.S < .25, `knot ${hsv(gu.knot)} · body ${hsv(gu.body)}`);
const plain = table.filter(r => r.role === 'plain' && r.icon.n && r.idle.n), ratio = plain.length ? plain.reduce((s, r) => s + r.idle.Y / r.icon.Y, 0) / plain.length : null;
console.log('map-light ratio (mean Y game / Y icon over the plain paints):', ratio?.toFixed(3), plain.map(r => `${r.name} ${(r.idle.Y / r.icon.Y).toFixed(2)}`).join(', '));
for (const rec of table.filter(r => r.role === 'special' || r.role === 'plain')) { if (!ratio || !rec.icon.n || !rec.idle.n) { check(`${rec.name}: measured`, false); continue; }
  const want = labOf(rec.icon.lin.map(v => v * ratio)); rec.dE_scaled = dE(want, rec.idle); rec.dE_scaled_inspect = dE(want, rec.inspect);
  check(`${rec.name} (${rec.what}): ΔE ≤ 10 to its icon × the map-light ratio ${ratio.toFixed(2)}`, rec.dE_scaled <= 10, `ΔE ${rec.dE_scaled.toFixed(1)} (inspect ${rec.dE_scaled_inspect?.toFixed(1)}) · game L ${rec.idle.L.toFixed(1)} a ${rec.idle.a.toFixed(1)} b ${rec.idle.b.toFixed(1)} · icon×ratio L ${want.L.toFixed(1)} a ${want.a.toFixed(1)} b ${want.b.toFixed(1)}`); }
for (const r of rows) if (r.rec.dE_scaled != null) r.cells[1].cap += ` ΔE ${r.rec.dE_scaled.toFixed(1)}`;
await p.evaluate(() => clearInterval(globalThis.__skInt));
check('no shader errors, no page errors', !shaderErr.length && !errs.length, [...shaderErr, ...errs].slice(0, 3).join(' | '));
const data = await p.evaluate(async ({ title, rows, cols }) => {
  const cw = 330, ch = 186, pad = 6, lab = 20, left = 190, head = 74, Wd = left + cols.length * (cw + pad) + pad, Hd = head + rows.length * (ch + lab + pad) + pad, cv = document.createElement('canvas'); cv.width = Wd; cv.height = Hd; const g = cv.getContext('2d');
  g.fillStyle = '#14181c'; g.fillRect(0, 0, Wd, Hd); g.fillStyle = '#f0b232'; g.font = 'bold 24px system-ui'; g.fillText(title, pad + 4, 32); g.fillStyle = '#9fb3c3'; g.font = 'bold 16px system-ui'; cols.forEach((c, i) => g.fillText(c, left + pad + i * (cw + pad) + 4, 62));
  const img = src => new Promise(r => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => r(i); i.onerror = () => r(null); i.src = src; });
  for (let r = 0; r < rows.length; r++) { const y = head + r * (ch + lab + pad); g.fillStyle = '#e8eef2'; g.font = 'bold 14px system-ui'; rows[r].label.split(' · ').forEach((w, k) => g.fillText(w, pad + 4, y + 26 + k * 19));
    for (let c = 0; c < rows[r].cells.length; c++) { const x = left + pad + c * (cw + pad), cell = rows[r].cells[c], im = await img(cell.src); g.fillStyle = '#1e252b'; g.fillRect(x, y, cw, ch);
      if (im) { const k = cell.fit === 'contain' ? Math.min(cw / im.width, ch / im.height) : Math.max(cw / im.width, ch / im.height), w = im.width * k, h = im.height * k; g.save(); g.beginPath(); g.rect(x, y, cw, ch); g.clip(); if (cell.fit === 'contain') { g.fillStyle = '#d9dde1'; g.fillRect(x, y, cw, ch); } g.drawImage(im, x + (cw - w) / 2, y + (ch - h) / 2, w, h); g.restore(); }
      g.fillStyle = '#9fb3c3'; g.font = '13px system-ui'; g.fillText(cell.cap || '', x + 2, y + ch + 15); } }
  return cv.toDataURL('image/jpeg', .88).split(',')[1]; }, { title: `CS2 finish colour: icon vs in game · ${PRESET} · ${opt.map || 'mirage'} · ${TAG} (HSV of the gun's pixels; ΔE: vs the icon × the map-light ratio)`, rows, cols: ['CS2 icon (picker)', 'first person, idle', 'first person, inspect'] });
const sheet = path.join(out, `skin-colour-${TAG}-${PRESET}.jpg`); writeFileSync(sheet, Buffer.from(data, 'base64')); writeFileSync(path.join(out, `skin-colour-${TAG}-${PRESET}.json`), JSON.stringify({ spot: here, light, ratio, table }, null, 1)); console.log('sheet', sheet);
console.log(`${ok === n ? 'PASS' : 'FAIL'}: skin colour sheet (${PRESET}) · ${ok}/${n}`); await b.close(); process.exit(ok === n ? 0 : 1);
