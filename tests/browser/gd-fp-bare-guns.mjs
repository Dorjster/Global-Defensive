// Guns WITHOUT a finish in first person look as before (1.9.4 skins): the first-person daylight (skin-render.js FP_DAY,
// the map's sun, FP_VIVID) is for a CS2 finish's paint only. Its first try lit every view-model pixel, and a default AK's
// black steel drew silver-white. Here the same guns, held at the same spot on Mirage's A site in the open sun, are drawn by
// this repo and by an older one (before=, e.g. a worktree of release/1.9.2): the gun's corner of the screen must keep its
// brightness and colour (|ΔV| ≤ .04, |ΔS| ≤ .04), and its brightest pixels may not turn into a silver sheet.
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
// the gun's corner (lower right, where the view model is at 1280×720): mean V and S, and the share of near-white pixels
function region(buf) { const I = png(buf); let v = 0, s = 0, w = 0, n = 0;
  for (let y = 420; y < 720; y++) for (let x = 700; x < 1280; x++) { const i = (y * I.W + x) * I.bpp, r = I.px[i] / 255, g = I.px[i + 1] / 255, b = I.px[i + 2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b); v += mx; s += mx ? (mx - mn) / mx : 0; if (mn > .7) w++; n++; }
  return { V: v / n, S: s / n, white: w / n }; }
async function shoot(repo, tag) {
  const server = spawn(process.execPath, ['lan/server.mjs'], { cwd: repo, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'GDBARE', HOST_KEY: 'k', GD_DATA_DIR: mkdtempSync(path.join(os.tmpdir(), 'gd-bare-')), GD_ASSETS_DIR: ASSETS, GD_MAPS_DIR: MAPS }, stdio: ['ignore', 'pipe', 'pipe'] });
  const base = await new Promise(r => server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) r('http://127.0.0.1:' + m[1]); }));
  const b = await chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--use-angle=metal', '--mute-audio'] }), res = {};
  try { const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
    await p.addInitScript(g => { localStorage.setItem('infra-name', 'Viewer'); localStorage.setItem('infra-face-name', 'Viewer'); localStorage.setItem('infra-face', 'smile'); localStorage.setItem('infra-player-preferences', JSON.stringify({ graphics: g, gdPreset: g })); }, PRESET);
    await p.goto(base + '/'); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 60000 }); await p.waitForTimeout(800);
    await p.evaluate(() => document.querySelector('[data-start=arena]').click()); await p.waitForTimeout(400); await p.selectOption('#ss-ar-kind', 'practice'); await p.selectOption('#ss-ar-map', 'mirage'); await p.selectOption('#ss-ar-bots', '0').catch(() => {}); await p.evaluate(() => document.getElementById('ss-ar-solo').click());
    await p.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), null, { timeout: 300000 }); await p.waitForTimeout(2000);
    if (await p.evaluate(() => { const e = document.getElementById('start-screen'); return !!e && !e.hidden; })) await p.keyboard.press('Escape');
    await p.evaluate(async () => { const F = await import('/fp-view.js'); await F.fpSetsReady?.(); __infra.lab.arenaUI?.buy?.(false); __infra.lab.enter?.(); }); await p.waitForTimeout(800);
    await p.keyboard.press('Backquote'); await p.waitForTimeout(250); await p.keyboard.type('setpos -840 -1560 -103.9;setang 0 90 0'); await p.keyboard.press('Enter'); await p.waitForTimeout(300); await p.keyboard.press('Backquote'); await p.waitForTimeout(1500);
    for (const g of GUNS) { const kind = g === 'pistol' || g === 'usps' ? 'secondary' : 'primary'; await p.evaluate(a => __infra.lab.lan.act({ type: 'arena', action: a }), { type: 'loadout', [kind]: g });
      await p.evaluate(async id => { const P = __infra.lab.pistol; P.equip(null); await new Promise(r => setTimeout(r, 100)); for (let i = 0; i < 50 && !(P.current?.id === id && P.viewInfo.authored); i++) { P.equip(id); await new Promise(r => setTimeout(r, 200)); } }, g);
      await p.waitForTimeout(3000); res[g] = region(await p.screenshot({ path: path.join(out, `${tag}-${g}.png`) })); }
  } finally { await b.close(); server.kill(); }
  return res; }
let ok = 0, n = 0; const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + d : '')); };
const now = await shoot(root, 'now'), before = await shoot(opt.before, 'before'), f = x => x.toFixed(3);
for (const g of GUNS) { const a = now[g], z = before[g];
  check(`${g} without a finish looks as before in the sun (|ΔV| ≤ .04, |ΔS| ≤ .04, near-white share + ≤ .02)`, Math.abs(a.V - z.V) <= .04 && Math.abs(a.S - z.S) <= .04 && a.white - z.white <= .02, `V ${f(a.V)} (before ${f(z.V)}) · S ${f(a.S)} (${f(z.S)}) · near-white ${f(a.white)} (${f(z.white)})`); }
console.log(`${ok === n ? 'PASS' : 'FAIL'}: guns without a finish in first person (${PRESET}) · ${ok}/${n}`); process.exit(ok === n ? 0 : 1);
