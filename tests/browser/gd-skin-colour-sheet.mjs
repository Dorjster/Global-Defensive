// CS2 finishes' colour in game against their CS2 econ icons (1.9.3 "pale skins": AWP | Gungnir, AK | Gold Arabesque and the
// other special-material finishes looked washed out). Practice on a map (no bots), one graphics preset per run. Per finish:
// the gun held in first person with the CS2 bake (mode 3; the skin gate forced open — that gate is another check's
// business), its idle pose and its inspect; the gun's own pixels (the frame against one with the gun's meshes hidden) are
// measured — mean HSV saturation and value, the mean CIELAB colour — next to the same numbers on the icon's opaque pixels
// (the picker shows that icon: CS2's ground truth for colour). A side-by-side sheet (icon · idle · inspect) and a JSON of
// the numbers into <out>. Checks: every finish drawn from its bake, no shader / page errors. Skipped without the imported
// CS2 finishes. Muted.
//   GD_ASSETS_DIR=… GD_MAPS_DIR=… node tests/browser/gd-skin-colour-sheet.mjs <repo-root> <out-dir> [preset=Medium] [map=mirage] [tag=now] [finishes=sniper:gs_awp_gungnir,…] [pos="setpos x y z;setang p y 0"]
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root = '.', out = path.join(os.tmpdir(), 'gd-skin-colour-sheet'), ...rest] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const opt = Object.fromEntries(rest.map(a => a.split('='))), PRESET = opt.preset || 'Medium', TAG = opt.tag || 'now';
const APP = path.join(os.homedir(), 'Library/Application Support/Global Defensive'), ASSETS = process.env.GD_ASSETS_DIR || path.join(APP, 'assets'), MAPS = process.env.GD_MAPS_DIR || path.join(APP, 'maps');
const man = (() => { try { return JSON.parse(readFileSync(path.join(ASSETS, 'skins', 'skins.json'), 'utf8')); } catch { return null; } })();
if (!man?.weapons) { console.log('SKIP: no CS2 finishes imported in ' + ASSETS); process.exit(0); }
// [model, kit, what it is] — special materials (gunsmith golds and chromes with a metal mask, anodized, Doppler, Fade, patina,
// pearlescent) and three plain paints as controls
const DEFAULT = [['sniper', 'gs_awp_gungnir', 'gunsmith'], ['ak', 'gs_ak47_gold_arabesque', 'gunsmith gold'], ['m4s', 'gs_m4a1s_snakebite_gold', 'gunsmith gold'], ['pistol', 'glock_chomper', 'gunsmith gold'],
  ['ump45', 'gs_ump_gold_bismuth', 'gunsmith gold'], ['sniper', 'awp_tempered', 'gunsmith chrome'], ['m4', 'gs_m4a4_ra', 'gunsmith gold'], ['elite', 'gs_dual_berettas_golden_venice', 'gunsmith gold'],
  ['sniper', 'awp_printstream', 'gunsmith pearl'], ['deagle', 'am_scales_bravo', 'anodized multi gold'], ['scar20', 'an_emerald_bravo', 'anodized'], ['pistol', 'am_gamma_doppler_phase2_glock', 'Doppler'],
  ['sniper', 'aa_awp_fade', 'fade'], ['ak', 'aq_oiled', 'patina'], ['deagle', 'cu_deag_printstream', 'custom pearl'],
  ['pistol', 'so_red', 'control: solid'], ['ak', 'cu_ak47_asiimov', 'control: custom'], ['m4s', 'cu_m4a1_hyper_beast', 'control: custom']];
const LIST = (opt.finishes ? opt.finishes.split(',').map(s => s.split(':')).map(([m, k]) => [m, k, '']) : DEFAULT).filter(([m, k]) => man.weapons[m]?.finishes?.[k]);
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
  const st = document.createElement('style'); st.textContent = '#ar-buy,#gd-hud,#ar-top,#ar-alive,#ar-money,#ar-feed,#gd-wp,#gd-radar,#crosshair,.crosshair,[id^="gd-"]:not(canvas){visibility:hidden!important}'; document.head.appendChild(st); __infra.lab.campaignUI?.close?.(); __infra.lab.arenaUI?.buy?.(false); });
await p.waitForTimeout(1000);
// one fixed spot and aim for every run (the map's light where you stand tints your gun): pos="setpos …;setang …", else <out>/pos-<map>.txt, else this spawn's (saved there)
const posFile = path.join(out, `pos-${opt.map || 'mirage'}.txt`), conLine = async l => { await p.keyboard.press('Backquote'); await p.waitForTimeout(200); await p.keyboard.type(l); await p.keyboard.press('Enter'); await p.waitForTimeout(300); const t = await p.evaluate(() => [...document.querySelectorAll('#gd-console .gc-out div')].map(d => d.textContent).filter(t => t.startsWith('setpos')).pop()); await p.keyboard.press('Backquote'); await p.waitForTimeout(200); return t; };
const POS = opt.pos || (() => { try { return readFileSync(posFile, 'utf8').trim(); } catch { return null; } })();
if (POS) await conLine(POS); const here = await conLine('getpos'); if (!POS && here) writeFileSync(posFile, here); console.log('spot', here);
await p.evaluate(() => __infra.lab.enter?.()); await p.waitForTimeout(800);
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
// the numbers, in the page (both sides measured by the same code)
const stats = (url, maskB64) => p.evaluate(async ({ url, maskB64 }) => {
  const im = await new Promise((r, j) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => r(i); i.onerror = j; i.src = url; }), c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; const g = c.getContext('2d'); g.drawImage(im, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height).data, mb = maskB64 ? Uint8Array.from(atob(maskB64), ch => ch.charCodeAt(0)) : null;
  const lin = v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4, f = t => t > .008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
  let n = 0, S = 0, V = 0, L = 0, A = 0, B = 0, C = 0;
  for (let i = 0, j = 0; i < d.length; i += 4, j++) { if (mb ? !(mb[j >> 3] >> (j & 7) & 1) : d[i + 3] < 230) continue;
    const r = d[i] / 255, gg = d[i + 1] / 255, bb = d[i + 2] / 255, mx = Math.max(r, gg, bb), mn = Math.min(r, gg, bb); S += mx > 1e-3 ? (mx - mn) / mx : 0; V += mx;
    const R = lin(r), G = lin(gg), Bl = lin(bb), X = (.4124 * R + .3576 * G + .1805 * Bl) / .95047, Y = .2126 * R + .7152 * G + .0722 * Bl, Z = (.0193 * R + .1192 * G + .9505 * Bl) / 1.08883;
    const l = 116 * f(Y) - 16, a = 500 * (f(X) - f(Y)), b2 = 200 * (f(Y) - f(Z)); L += l; A += a; B += b2; C += Math.hypot(a, b2); n++; }
  return n ? { n, S: S / n, V: V / n, L: L / n, a: A / n, b: B / n, C: C / n } : { n: 0 }; }, { url, maskB64 });
const r2 = v => Math.round(v * 1000) / 1000, rows = [], table = [];
for (const [model, kit, what] of LIST) {
  const f = man.weapons[model].finishes[kit], kind = ['usps', 'deagle', 'pistol', 'p2000', 'p250', 'fiveseven', 'cz75', 'tec9', 'elite', 'revolver'].includes(model) ? 'secondary' : 'primary';
  await act({ type: 'loadout', [kind]: model });
  const held = await p.evaluate(async id => { const P = __infra.lab.pistol; P.equip(null); await new Promise(r => setTimeout(r, 100)); for (let i = 0; i < 50 && !(P.current?.id === id && P.viewInfo.authored); i++) { P.equip(id); await new Promise(r => setTimeout(r, 200)); } return P.current?.id === id; }, model);
  const skin = { finish: 'cs2:' + kit, fb: f.fbId, wear: Math.max(f.wear?.[0] ?? 0, .02), seed: 1, stickers: [] };
  const mode = await p.evaluate(async skin => { const P = __infra.lab.pistol, S = await import('/skin-render.js'), mats = P.viewInfo.skinMats; clearInterval(globalThis.__skInt); globalThis.__skInt = setInterval(() => S.applySkin(mats, skin, false), 100); S.applySkin(mats, skin, false);
    for (let i = 0; i < 80; i++) { if (mats[0]?.userData?.skinU?.uSkMode.value === 3) break; await new Promise(r => setTimeout(r, 150)); } return mats[0]?.userData?.skinU?.uSkMode.value; }, skin);
  await p.evaluate(async () => { const F = await import('/fp-view.js'), P = __infra.lab.pistol; F.fpFor(P.current.id, P.viewInfo.set)?.hold?.(P.current.id, { draw: false }); }); await p.waitForTimeout(1500);
  const idle = await gunShot();
  await p.evaluate(async () => { const F = await import('/fp-view.js'), P = __infra.lab.pistol; await new Promise(r => setTimeout(r, 250)); F.fpFor(P.current.id, P.viewInfo.set)?.inspect?.(); }); await p.waitForTimeout(1600);
  const insp = await gunShot();
  for (const [nm, u] of [['idle', idle.url], ['insp', insp.url]]) writeFileSync(path.join(out, `${TAG}-${PRESET}-${model}-${kit}-${nm}.png`), Buffer.from(u.split(',')[1], 'base64'));   // (full-size frames, for a look by eye)
  const iconUrl = base + '/user-assets/skins/' + f.icon, si = await stats(iconUrl, null), sIdle = await stats(idle.url, idle.mask), sInsp = await stats(insp.url, insp.mask);
  const dE = (x, y) => x.n && y.n ? Math.hypot(x.L - y.L, x.a - y.a, x.b - y.b) : null;
  const rec = { model, kit, name: f.name, what, held, mode, icon: si, idle: sIdle, inspect: sInsp, dE_idle: dE(si, sIdle), dE_inspect: dE(si, sInsp) };
  table.push(rec); check(`${model} · ${f.name}: held, drawn from its CS2 bake (mode 3)`, held && mode === 3, `mode ${mode}`);
  console.log(`  ${f.name.padEnd(24)} icon S ${r2(si.S)} V ${r2(si.V)} C ${si.C?.toFixed(1)} | idle S ${r2(sIdle.S)} V ${r2(sIdle.V)} C ${sIdle.C?.toFixed(1)} dE ${rec.dE_idle?.toFixed(1)} | inspect S ${r2(sInsp.S)} V ${r2(sInsp.V)} C ${sInsp.C?.toFixed(1)} dE ${rec.dE_inspect?.toFixed(1)}`);
  rows.push({ label: `${model} · ${f.name} · ${what}`, cells: [{ src: iconUrl, fit: 'contain', cap: `icon S ${r2(si.S)} V ${r2(si.V)} C ${si.C?.toFixed(1)}` }, { src: idle.url, cap: `idle S ${r2(sIdle.S)} V ${r2(sIdle.V)} C ${sIdle.C?.toFixed(1)} ΔE ${rec.dE_idle?.toFixed(1)}` }, { src: insp.url, cap: `inspect S ${r2(sInsp.S)} V ${r2(sInsp.V)} C ${sInsp.C?.toFixed(1)} ΔE ${rec.dE_inspect?.toFixed(1)}` }] });
}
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
  return cv.toDataURL('image/jpeg', .88).split(',')[1]; }, { title: `CS2 finish colour: icon vs in game · ${PRESET} · ${opt.map || 'mirage'} · ${TAG} (S/V: HSV of the gun's pixels, C: CIELAB chroma, ΔE: mean colour vs icon)`, rows, cols: ['CS2 icon (picker)', 'first person, idle', 'first person, inspect'] });
const sheet = path.join(out, `skin-colour-${TAG}-${PRESET}.jpg`); writeFileSync(sheet, Buffer.from(data, 'base64')); writeFileSync(path.join(out, `skin-colour-${TAG}-${PRESET}.json`), JSON.stringify(table, null, 1)); console.log('sheet', sheet);
console.log(`${ok === n ? 'PASS' : 'FAIL'}: skin colour sheet (${PRESET}) · ${ok}/${n}`); await b.close(); process.exit(ok === n ? 0 : 1);
