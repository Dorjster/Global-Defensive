// Guns WITHOUT a finish in first person look as before (1.9.4 skins): the first-person daylight (skin-render.js FP_DAY,
// the map's sun, FP_VIVID) is for a CS2 finish's paint only. Its first try lit every view-model pixel, and a default AK's
// black steel drew silver-white. Here the same guns, held at the same spot on Mirage's A site in the open sun, are drawn by
// this repo and by an older one (before=, e.g. a worktree of release/1.9.2): the GUN'S OWN PIXELS (this frame against
// the same frame with the gun's meshes hidden) must keep their brightness and colour (|ΔV| ≤ .015, |ΔS| ≤ .015), and their
// brightest pixels may not turn into a silver sheet. Your arms and gloves are not a skin and keep 1.9.3's light (final fix
// round 2: the daylight on them, FP_ARMS, drew the gloves lighter grey): the gun's corner of the screen without the gun
// (arms, gloves, the map behind) is checked too (|ΔV| ≤ .015, |ΔS| ≤ .015).
//   GD_ASSETS_DIR=… GD_MAPS_DIR=… node tests/browser/gd-fp-bare-guns.mjs <repo-root> <out-dir> before=<older repo> [guns=pistol,ak,m4s] [preset=Medium]
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import { mkdtempSync, mkdirSync, existsSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import zlib from 'node:zlib';
const [root = '.', out = path.join(os.tmpdir(), 'gd-fp-bare-guns'), ...rest] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const opt = Object.fromEntries(rest.map(a => a.split('='))), GUNS = (opt.guns || 'pistol,ak,m4s').split(','), PRESET = opt.preset || 'Medium';
const APP = path.join(os.homedir(), 'Library/Application Support/Global Defensive'), ASSETS = process.env.GD_ASSETS_DIR || path.join(APP, 'assets'), MAPS = process.env.GD_MAPS_DIR || path.join(APP, 'maps');
if (!opt.before || !existsSync(path.join(ASSETS, 'manifest.json')) || !existsSync(MAPS)) { console.log('SKIP: gd-fp-bare-guns · needs before=<older repo> and the CS2 import (GD_ASSETS_DIR, GD_MAPS_DIR)'); process.exit(0); }
// a PNG screenshot's pixels (8-bit RGB / RGBA, not interlaced: what Chrome writes)
function png(b) { let o = 8, W, H, ct; const idat = [];
  while (o < b.length) { const len = b.readUInt32BE(o), t = b.toString('ascii', o + 4, o + 8), d = b.subarray(o + 8, o + 8 + len); if (t === 'IHDR') { W = d.readUInt32BE(0); H = d.readUInt32BE(4); ct = d[9]; } if (t === 'IDAT') idat.push(d); o += 12 + len; }
  const raw = zlib.inflateSync(Buffer.concat(idat)), bpp = ct === 6 ? 4 : 3, st = W * bpp, px = Buffer.alloc(W * H * bpp);
  for (let y = 0; y < H; y++) { const f = raw[y * (st + 1)], r = y * (st + 1) + 1; for (let x = 0; x < st; x++) { const a = x >= bpp ? px[y * st + x - bpp] : 0, u = y ? px[(y - 1) * st + x] : 0, c = y && x >= bpp ? px[(y - 1) * st + x - bpp] : 0; let v = raw[r + x];
    if (f === 1) v += a; else if (f === 2) v += u; else if (f === 3) v += (a + u) >> 1; else if (f === 4) { const p = a + u - c, pa = Math.abs(p - a), pb = Math.abs(p - u), pc = Math.abs(p - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? u : c; } px[y * st + x] = v & 255; } }
  return { W, H, bpp, px }; }
// mean V and S and the share of near-white pixels: of the gun's own pixels (buf against hid, the same frame with the gun's
// meshes hidden; one pixel in from its edge), or with no hid of the gun's corner (lower right, 700–1280 × 420–720)
// (also: only where = a mask the pixel must be on too — the guns are compared on the pixels that are the gun in BOTH runs:
// the arms took the daylight in fix rounds 1–5 (FP_ARMS), so where the gun shades them the frame with the gun hidden differs more, and
// the shaded arm counted as the gun's in one run only — the AK's 'own' pixels were 49 673 now, 38 777 before, same pose)
function gunMask(buf, hid) { const I = png(buf), Z = png(hid), on = new Uint8Array(I.W * I.H), o = new Uint8Array(I.W * I.H);
  for (let j = 0; j < on.length; j++) { const i = j * I.bpp, k = j * Z.bpp; if (Math.abs(I.px[i] - Z.px[k]) + Math.abs(I.px[i + 1] - Z.px[k + 1]) + Math.abs(I.px[i + 2] - Z.px[k + 2]) > 24) on[j] = 1; }
  for (let j = I.W; j < on.length - I.W; j++) o[j] = on[j] && on[j - 1] && on[j + 1] && on[j - I.W] && on[j + I.W]; return o; }
function region(buf, hid = null, only = null) { const I = png(buf), on = hid && gunMask(buf, hid); let v = 0, s = 0, w = 0, n = 0;
  for (let y = on ? 1 : 420; y < (on ? I.H - 1 : 720); y++) for (let x = on ? 1 : 700; x < (on ? I.W - 1 : 1280); x++) { const j = y * I.W + x; if (on && !on[j] || only && !only[j]) continue;
    const i = j * I.bpp, r = I.px[i] / 255, g = I.px[i + 1] / 255, b = I.px[i + 2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b); v += mx; s += mx ? (mx - mn) / mx : 0; if (mn > .7) w++; n++; }
  return { V: v / Math.max(1, n), S: s / Math.max(1, n), white: w / Math.max(1, n), n }; }
async function shoot(repo, tag) {
  const server = spawn(process.execPath, ['lan/server.mjs'], { cwd: repo, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'GDBARE', HOST_KEY: 'k', GD_DATA_DIR: mkdtempSync(path.join(os.tmpdir(), 'gd-bare-')), GD_ASSETS_DIR: ASSETS, GD_MAPS_DIR: MAPS }, stdio: ['ignore', 'pipe', 'pipe'] });
  const base = await new Promise(r => server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) r('http://127.0.0.1:' + m[1]); }));
  const b = await chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--use-angle=metal', '--mute-audio'] }), res = {};
  try { const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
    await p.addInitScript(g => { localStorage.setItem('infra-name', 'Viewer'); localStorage.setItem('infra-face-name', 'Viewer'); localStorage.setItem('infra-face', 'smile'); localStorage.setItem('infra-player-preferences', JSON.stringify({ graphics: g, gdPreset: g })); }, PRESET);
    await p.goto(base + '/', { timeout: 180000 }); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 60000 }); await p.waitForTimeout(800);
    await p.evaluate(() => document.querySelector('[data-start=arena]').click()); await p.waitForTimeout(400); await p.selectOption('#ss-ar-kind', 'practice'); await p.selectOption('#ss-ar-map', 'mirage'); await p.selectOption('#ss-ar-bots', '0').catch(() => {}); await p.evaluate(() => document.getElementById('ss-ar-solo').click());
    await p.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), null, { timeout: 300000 }); await p.waitForTimeout(2000);
    if (await p.evaluate(() => { const e = document.getElementById('start-screen'); return !!e && !e.hidden; })) await p.keyboard.press('Escape');
    await p.evaluate(async () => { const F = await import('/fp-view.js'); await F.fpSetsReady?.(); __infra.lab.arenaUI?.buy?.(false); __infra.lab.enter?.(); }); await p.waitForTimeout(800);
    await p.keyboard.press('Backquote'); await p.waitForTimeout(250); await p.keyboard.type('setpos -840 -1560 -103.9;setang 0 90 0'); await p.keyboard.press('Enter'); await p.waitForTimeout(300); await p.keyboard.press('Backquote'); await p.waitForTimeout(1500);
    for (const g of GUNS) { const kind = g === 'pistol' || g === 'usps' ? 'secondary' : 'primary'; await p.evaluate(a => __infra.lab.lan.act({ type: 'arena', action: a }), { type: 'loadout', [kind]: g });
      await p.evaluate(async id => { const P = __infra.lab.pistol; P.equip(null); await new Promise(r => setTimeout(r, 100)); for (let i = 0; i < 50 && !(P.current?.id === id && P.viewInfo.authored); i++) { P.equip(id); await new Promise(r => setTimeout(r, 200)); } }, g);
      await p.evaluate(async () => { const F = await import('/fp-view.js'), P = __infra.lab.pistol; F.fpFor(P.current.id, P.viewInfo.set)?.hold?.(P.current.id, { draw: false }); });   // (held still in its idle pose: the two frames compare)
      await p.waitForTimeout(3000); const a = await p.screenshot({ path: path.join(out, `${tag}-${g}.png`) });
      await p.evaluate(() => { const mats = __infra.lab.pistol.viewInfo.skinMats; globalThis.__hid = []; __infra.scene.traverse(o => { if (o.isMesh && o.visible && [].concat(o.material).some(m => mats.includes(m))) { o.visible = false; __hid.push(o); } }); });
      await p.waitForTimeout(150); const z = await p.screenshot(); await p.evaluate(() => { for (const o of __hid) o.visible = true; });
      res[g] = { a, z, corner: region(z) }; }
  } finally { await b.close(); server.kill(); }
  return res; }
let ok = 0, n = 0; const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + d : '')); };
const now = await shoot(root, 'now'), before = await shoot(opt.before, 'before'), f = x => x.toFixed(3);
for (const g of GUNS) { const both = (() => { const x = gunMask(now[g].a, now[g].z), y = gunMask(before[g].a, before[g].z); for (let j = 0; j < x.length; j++) x[j] &= y[j]; return x; })();
  const a = region(now[g].a, now[g].z, both), z = region(before[g].a, before[g].z, both), ac = now[g].corner, zc = before[g].corner;
  check(`${g} without a finish looks as before in the sun — its own pixels in both runs (|ΔV| ≤ .015, |ΔS| ≤ .015, near-white share + ≤ .01)`, a.n > 2000 && z.n > 2000 && Math.abs(a.V - z.V) <= .015 && Math.abs(a.S - z.S) <= .015 && a.white - z.white <= .01, `V ${f(a.V)} (before ${f(z.V)}) · S ${f(a.S)} (${f(z.S)}) · near-white ${f(a.white)} (${f(z.white)}) · ${a.n} / ${z.n} px`);
  check(`${g}'s corner without the gun — your arms, gloves and the map behind — as before (|ΔV| ≤ .015, |ΔS| ≤ .015)`, Math.abs(ac.V - zc.V) <= .015 && Math.abs(ac.S - zc.S) <= .015, `V ${f(ac.V)} (before ${f(zc.V)}) · S ${f(ac.S)} (${f(zc.S)})`); }
console.log(`${ok === n ? 'PASS' : 'FAIL'}: guns without a finish in first person (${PRESET}) · ${ok}/${n}`); process.exit(ok === n ? 0 : 1);
