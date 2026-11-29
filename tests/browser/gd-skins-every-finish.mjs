// EVERY imported CS2 finish draws its paint in your hand — none the bare gun (1.9.3's pale-skins round 3 made ~14
// gunsmith finishes leave the gun's own base everywhere, and nothing caught it: its checks looked at a dozen finishes).
// Practice on a map, as you would pick skins in play: per weapon in the imported manifest (guns and star knives) bought /
// picked with the arena's actions and held in first person; its frame without a finish against the same frame with the
// weapon's meshes hidden gives its pixels; then per finish: set with the arena's skin action (once), the buy menu open while
// its pictures load (the skin gate opens on a menu, as in play — not forced), drawn from its bake (mode 3) within 8 s, and
// the share of the weapon's pixels it changed (|Δ| summed over RGB > 30 against the bare weapon). Checks: every finish
// in mode 3, and every finish changes at least MIN_SHARE of the weapon's pixels and at least MIN_REL of the median
// finish's share on that weapon — a bare-gun bake changes ~none (round 3's ~14 gunsmith finishes). Also
// per finish, from its mrw picture: the painted share of the texture (alpha) against the most of any finish on that
// model (printed only: an HD-layout finish covers less of the texture than a legacy one on the same gun). Frames of the
// finishes that change least (< 35 %) and the bare weapon are saved to <out> to look at. A list of every finish's numbers into <out>/every-finish-<part>.json; the lowest ten printed.
// Skipped without imported CS2 finishes (CI). Muted. part=guns1|guns2|knives|all (each part holds the browser < 5 min).
//   GD_ASSETS_DIR=… GD_MAPS_DIR=… node tests/browser/gd-skins-every-finish.mjs <repo-root> <out-dir> [part=all] [preset=Medium] [models=ak,sniper]
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root = '.', out = path.join(os.tmpdir(), 'gd-skins-every-finish'), ...rest] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const opt = Object.fromEntries(rest.map(a => a.split('='))), PRESET = opt.preset || 'Medium', PART = opt.part || 'all';
const APP = path.join(os.homedir(), 'Library/Application Support/Global Defensive'), ASSETS = process.env.GD_ASSETS_DIR || path.join(APP, 'assets'), MAPS = process.env.GD_MAPS_DIR || path.join(APP, 'maps');
const man = (() => { try { return JSON.parse(readFileSync(path.join(ASSETS, 'skins', 'skins.json'), 'utf8')); } catch { return null; } })();
if (!man?.weapons) { console.log('SKIP: no CS2 finishes imported in ' + ASSETS); process.exit(0); }
const MIN_SHARE = .15, MIN_REL = .2, MIN_COVER = .25;   // (MIN_REL fix round 3: .35 failed a real paint — the stiletto | Stained, a light patina over the steel, .26 of the knife for a median .73 (its frame painted); the lowest real ones measured .26 – .44, a bare-gun bake ~0; a finish changes ≥ 15 % of the weapon's pixels — Nova | Smart Gun's purple is on the stock, out of view: .18; a bare-gun bake ~0; its paint covers ≥ 25 % of the most any finish covers on that model)
// [model, finish id (cs2: / cs2k:), name, mrw file]
const all = [];
for (const [m, w] of Object.entries(man.weapons)) for (const [k, f] of Object.entries(w.finishes || {})) all.push([m, 'cs2:' + k, f.name, f.mrw]);
for (const [k, f] of Object.entries(man.knives || {})) for (const [m, x] of Object.entries(f.models || {})) all.push([m, 'cs2k:' + k, f.name, x.mrw]);
const gunIds = Object.keys(man.weapons), half = Math.ceil(gunIds.length / 2);
const want = opt.models ? new Set(opt.models.split(',')) : PART === 'guns1' ? new Set(gunIds.slice(0, half)) : PART === 'guns2' ? new Set(gunIds.slice(half)) : PART === 'knives' ? new Set(all.filter(r => r[1].startsWith('cs2k:')).map(r => r[0])) : null;
const LIST = all.filter(r => !want || want.has(r[0]));
const server = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'GDSKEF', HOST_KEY: 'k', GD_DATA_DIR: mkdtempSync(path.join(os.tmpdir(), 'gd-skef-')), GD_ASSETS_DIR: ASSETS, GD_MAPS_DIR: MAPS }, stdio: ['ignore', 'pipe', 'pipe'] });
process.on('exit', () => { try { server.kill(); } catch {} });
const base = await new Promise(r => server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) r('http://127.0.0.1:' + m[1]); }));
const b = await chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--use-angle=metal', '--mute-audio'] });
let ok = 0, n = 0; const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 700) : '')); };
const p = await b.newPage({ viewport: { width: 960, height: 540 } }), errs = [], shaderErr = [];
p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept()); p.on('console', m => { const t = m.text(); if (/Shader Error|ERROR: 0:|VALIDATE_STATUS/i.test(t)) shaderErr.push(t.slice(0, 600)); });
await p.addInitScript(g => { localStorage.setItem('infra-name', 'Viewer'); localStorage.setItem('infra-face-name', 'Viewer'); localStorage.setItem('infra-face', 'smile'); localStorage.setItem('infra-player-preferences', JSON.stringify({ graphics: g, gdPreset: g })); }, PRESET);   // (gdPreset: the preset itself — without it Auto picks one and steps it down mid-run)
await p.goto(base + '/', { timeout: 180000 }); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 60000 }); await p.waitForTimeout(800);
await p.evaluate(() => document.querySelector('[data-start=arena]').click()); await p.waitForTimeout(400);
await p.selectOption('#ss-ar-kind', 'practice'); await p.waitForTimeout(200); await p.selectOption('#ss-ar-map', opt.map || 'mirage').catch(() => p.selectOption('#ss-ar-map', 'dust2')); await p.selectOption('#ss-ar-bots', '0').catch(() => {}); await p.evaluate(() => document.getElementById('ss-ar-solo').click());
await p.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), null, { timeout: 300000 }); await p.waitForTimeout(1500);
if (await p.evaluate(() => { const e = document.getElementById('start-screen'); return !!e && !e.hidden; })) await p.keyboard.press('Escape');
await p.evaluate(async () => { const F = await import('/fp-view.js'); await F.fpSetsReady?.();
  const st = document.createElement('style'); st.textContent = '#ar-buy,#gd-hud,#ar-top,#ar-alive,#ar-money,#ar-feed,#gd-wp,#gd-radar,#crosshair,.crosshair,[id^="gd-"]:not(canvas){visibility:hidden!important}'; document.head.appendChild(st); __infra.lab.campaignUI?.close?.(); __infra.lab.arenaUI?.buy?.(false); __infra.lab.enter?.(); });
await p.waitForTimeout(800);
const act = a => p.evaluate(a => __infra.lab.lan.act({ type: 'arena', action: a }).then(r => String(r), e => 'ERR ' + e.message), a);
// a frame's pixels in the page (no PNG decoder here): RGBA of a JPEG screenshot
const shot = async () => 'data:image/jpeg;base64,' + (await p.screenshot({ type: 'jpeg', quality: 92 })).toString('base64');
await p.evaluate(() => { globalThis.__px = u => new Promise(r => { const i = new Image(); i.onload = () => { const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight; const g = c.getContext('2d'); g.drawImage(i, 0, 0); r(g.getImageData(0, 0, c.width, c.height).data); }; i.src = u; }); });
const KN = new Set(Object.values(man.knives || {}).flatMap(f => Object.keys(f.models || {})));
const rows = [], byModel = new Map(); for (const r of LIST) { if (!byModel.has(r[0])) byModel.set(r[0], []); byModel.get(r[0]).push(r); }
for (const [model, fins] of byModel) {
  const knife = KN.has(model), kind = knife ? 'knife' : ['usps', 'deagle', 'pistol', 'p2000', 'p250', 'fiveseven', 'cz75', 'tec9', 'elite', 'revolver', 'zeus'].includes(model) ? 'secondary' : 'primary';
  await act(knife ? { type: 'knife', knife: model } : model === 'zeus' ? { type: 'buy-zeus' } : { type: 'loadout', [kind]: model });
  // (a weapon's first-person set loads on a menu, never mid-play — fp-view.js holdFPLoads: the buy menu open while it loads, as a player's would be)
  const held = await p.evaluate(async ({ id, set }) => { const P = __infra.lab.pistol, U = __infra.lab.arenaUI; P.equip(null); await new Promise(r => setTimeout(r, 100)); for (let i = 0; i < 100 && !(P.current?.id === id && P.viewInfo.authored); i++) { if (i === 5) U?.buy?.(true); P.equip(id); await new Promise(r => setTimeout(r, 200)); } U?.buy?.(false); await new Promise(r => setTimeout(r, 300));
    if (P.current?.id !== id || (set !== id && P.viewInfo.set !== set)) return false; const F = await import('/fp-view.js'); F.fpFor(P.current.id, P.viewInfo.set)?.hold?.(P.current.id, { draw: false });
    globalThis.__hold = setInterval(() => F.fpFor(P.current.id, P.viewInfo.set)?.hold?.(P.current.id, { draw: false }), 400); return true; }, { id: knife && model !== 'karambit' ? 'knife' : model, set: model });   // (a star knife other than the karambit is held as 'knife', its set the family)   // (held still in its idle pose: the frames compare)
  if (!held) { check(`${model}: held in first person`, false); continue; }
  const slot = knife ? 'knife' : model; await act({ type: 'skin', weapon: slot, clear: true });
  await p.waitForTimeout(1200);
  // the bare weapon, then the same frame with its meshes hidden: its pixels (mask) and its bare colours
  const bare = await shot(); await p.evaluate(() => { const mats = __infra.lab.pistol.viewInfo.skinMats; globalThis.__hid = []; __infra.scene.traverse(o => { if (o.isMesh && o.visible && [].concat(o.material).some(m => mats.includes(m))) { o.visible = false; __hid.push(o); } }); });
  await p.waitForTimeout(150); const hidden = await shot(); await p.evaluate(() => { for (const o of __hid) o.visible = true; });
  await p.evaluate(async ({ bare, hidden }) => { const A = await __px(bare), Z = await __px(hidden), m = new Uint8Array(A.length / 4); let k = 0; for (let i = 0, j = 0; i < A.length; i += 4, j++) if (Math.abs(A[i] - Z[i]) + Math.abs(A[i + 1] - Z[i + 1]) + Math.abs(A[i + 2] - Z[i + 2]) > 24) { m[j] = 1; k++; } globalThis.__mask = m; globalThis.__bare = A; return k; }, { bare, hidden });
  for (const [m, finish, name, mrw] of fins) {
    const said = await act({ type: 'skin', weapon: slot, skin: { finish, wear: .02, seed: 1 } });
    const mode = await p.evaluate(async () => { const P = __infra.lab.pistol, U = __infra.lab.arenaUI, mats = P.viewInfo.skinMats, m = () => mats.map(x => x.userData?.skinU?.uSkMode.value).find(v => v != null); U?.buy?.(true);
      for (let i = 0; i < 80 && m() !== 3; i++) await new Promise(r => setTimeout(r, 100)); U?.buy?.(false); return m(); });
    if (mode !== 3) console.log(`  ${model} ${finish}: mode ${mode} · ${said}`);
    await p.waitForTimeout(150);
    const u = await shot();
    const res = await p.evaluate(async ({ u, mrwUrl }) => { const A = await __px(u), B = __bare, M = __mask; let px = 0, ch = 0; for (let i = 0, j = 0; i < A.length; i += 4, j++) { if (!M[j]) continue; px++; if (Math.abs(A[i] - B[i]) + Math.abs(A[i + 1] - B[i + 1]) + Math.abs(A[i + 2] - B[i + 2]) > 30) ch++; }
      let cover = null; try { const im = await new Promise((r, j) => { const i = new Image(); i.onload = () => r(i); i.onerror = j; i.src = mrwUrl; }), c = document.createElement('canvas'); c.width = 128; c.height = 128; const g = c.getContext('2d'); g.drawImage(im, 0, 0, 128, 128); const d = g.getImageData(0, 0, 128, 128).data; let s = 0; for (let i = 3; i < d.length; i += 4) s += d[i]; cover = s / (255 * 128 * 128); } catch {}
      return { px, share: px ? ch / px : 0, cover }; }, { u, mrwUrl: base + '/user-assets/skins/' + mrw });
    rows.push({ model, finish, name, mode, ...res });
    if (res.share < .35) { writeFileSync(path.join(out, `low-${model}-${finish.split(':')[1]}.jpg`), Buffer.from(u.split(',')[1], 'base64')); writeFileSync(path.join(out, `bare-${model}.jpg`), Buffer.from(bare.split(',')[1], 'base64')); }   // (the few that change least: frames to look at)
  }
  await p.evaluate(() => clearInterval(globalThis.__hold)); await act({ type: 'skin', weapon: slot, clear: true });
  const mx = Math.max(...rows.filter(r => r.model === model).map(r => r.cover || 0)); for (const r of rows) if (r.model === model) r.coverRel = mx > 0 && r.cover != null ? r.cover / mx : null;
  console.log(`  ${model}: ${fins.length} finishes · lowest changed share ${Math.min(...rows.filter(r => r.model === model).map(r => r.share)).toFixed(2)}`);
}
writeFileSync(path.join(out, `every-finish-${PART}-${PRESET}.json`), JSON.stringify(rows, null, 1));
const med = m => { const v = rows.filter(r => r.model === m).map(r => r.share).sort((a, b) => a - b); return v.length ? v[v.length >> 1] : 0; };
const notThree = rows.filter(r => r.mode !== 3), bareish = rows.filter(r => r.share < MIN_SHARE || r.share < MIN_REL * med(r.model)), thin = rows.filter(r => r.coverRel != null && r.coverRel < MIN_COVER);
console.log('lowest changed shares:', rows.slice().sort((a, b) => a.share - b.share).slice(0, 10).map(r => `${r.model} ${r.name} (${r.finish}) ${r.share.toFixed(2)} cover ${r.coverRel?.toFixed(2)}`).join(' | '));
check(`all ${rows.length} finishes (${PART}) drawn from their CS2 bake in your hand (mode 3)`, rows.length === LIST.length && !notThree.length, notThree.slice(0, 12).map(r => `${r.model} ${r.finish} mode ${r.mode}`).join(', '));
check(`every finish paints the weapon: ≥ ${MIN_SHARE * 100} % of its pixels changed against the bare weapon, and ≥ ${MIN_REL * 100} % of the median finish's share on that weapon (no bare-gun bake)`, rows.length > 0 && !bareish.length, bareish.slice(0, 12).map(r => `${r.model} ${r.name} ${r.finish} ${r.share.toFixed(2)}`).join(', '));
console.log(`(info) painted share of the texture under ${MIN_COVER * 100} % of its model's most — an HD-layout finish next to legacy ones, or a patina on a few parts; the pixels changed in hand are the check): ` + thin.map(r => `${r.model} ${r.name} ${r.coverRel.toFixed(2)} (changed ${r.share.toFixed(2)})`).join(', '));
{ const pr = await p.evaluate(async () => (await import('/gd-preset.js')).gdPresetNow()?.name); check(`the run drew in ${PRESET} throughout (not Auto's pick)`, pr === PRESET, pr); }
check('no shader errors, no page errors', !shaderErr.length && !errs.length, [...shaderErr, ...errs].slice(0, 3).join(' | '));
console.log(`${ok === n ? 'PASS' : 'FAIL'}: every finish (${PART}, ${PRESET}) · ${ok}/${n}`); await b.close(); process.exit(ok === n ? 0 : 1);
