// b13 fx2 molotov: the side-by-side sheet — the owner's CS2 recording (a Cache molotov) next to Global Defensive's molotov
// at the same moments (the frames of tests/browser/gd-molotov-cs2-e2e.mjs). Rows: [label, CS2 frame | '', GD frame].
// Drawn on a 2D canvas in a headless, muted Chrome (no game is loaded).
//   node tests/browser/gd-molotov-ref-sheet.mjs <ref-dir: cs2-<t>.jpg> <gd-dir: the e2e's frames> <out.jpg> [title]
import { chromium } from 'playwright-core'; import { readFileSync, writeFileSync, existsSync } from 'node:fs'; import path from 'node:path';
const [REF, GD, OUT, TITLE = 'CS2 (the recording, Cache) vs Global Defensive (Cache, CS2 assets, muted)'] = process.argv.slice(2);
if (!REF || !GD || !OUT) { console.log('usage: <ref-dir> <gd-dir> <out.jpg> [title]'); process.exit(2); }
const ROWS = [
  ['The bottle breaks: the burst', 'cs2-4.6.jpg', 'molotov-0.15.jpg'],
  ['The edge, close: the magenta rim where the fire ends (CS2 5.9 s)', 'cs2-edge.jpg', 'molotov-3e.jpg'],
  ['Full spread: the flat carpet of flame', 'cs2-6.4.jpg', 'molotov-2n.jpg'],
  ['Late burn (CS2 6.9 s, its last fire frame: the recording cuts away before it burns out) · GD molotov 6.5 s, incendiary 6.5 s', 'cs2-late.jpg', 'molotov-6.5.jpg', 'incendiary-6.5.jpg'],
  ['Burnt out (GD): 9 s · the scorch from above at 12.5 s', '', 'molotov-9.jpg', 'molotov-12.5.jpg'],
  ['The incendiary at 2 s (GD) · the floor at 12.5 s with the fire view hidden (no scorch)', '', 'incendiary-2n.jpg', 'molotov-12.5-noscorch.jpg'],
  ['The LAN guest\'s view (GD) · a smoke puts it out (GD)', '', 'molotov-2-guest.jpg', 'smoke-out.jpg'],
];
const img = f => existsSync(f) ? 'data:image/jpeg;base64,' + readFileSync(f).toString('base64') : null;
const rows = ROWS.map(([label, c, ...g]) => ({ label, cs2: c ? img(path.join(REF, c)) : null, gd: g.map(x => img(path.join(GD, x))) }));
const b = await chromium.launch({ headless: true, executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--mute-audio'] });
try { const p = await b.newPage();
  const jpg = await p.evaluate(async ([rows, title]) => { const load = s => s ? new Promise(r => { const im = new Image(); im.onload = () => r(im); im.onerror = () => r(null); im.src = s; }) : null;
    const R = await Promise.all(rows.map(async r => ({ ...r, cs2: await load(r.cs2), gd: await Promise.all(r.gd.map(load)) })));
    const H = 420, cw = Math.round(H * 930 / 1650), gw = Math.round(H * 1.6), lab = 30, top = 60, W = cw + 2 * gw + 40, c = document.createElement('canvas'); c.width = W; c.height = top + R.length * (H + lab + 10); const x = c.getContext('2d');
    x.fillStyle = '#111'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#fff'; x.font = 'bold 24px sans-serif'; x.fillText(title, 14, 36);
    R.forEach((r, i) => { const oy = top + i * (H + lab + 10); x.fillStyle = '#ffd76a'; x.font = 'bold 19px sans-serif'; x.fillText(r.label, 14, oy + 21);
      if (r.cs2) { x.drawImage(r.cs2, 10, oy + lab, cw, H); x.fillStyle = 'rgba(0,0,0,.65)'; x.fillRect(10, oy + lab, 52, 24); x.fillStyle = '#fff'; x.font = 'bold 16px sans-serif'; x.fillText('CS2', 16, oy + lab + 18); }
      r.gd.forEach((g, k) => { if (!g) return; const ox = cw + 20 + k * (gw + 10), s = Math.min(gw / g.width, H / g.height), w = g.width * s, h = g.height * s; x.drawImage(g, ox, oy + lab, w, h); x.fillStyle = 'rgba(0,0,0,.65)'; x.fillRect(ox, oy + lab, 44, 24); x.fillStyle = '#fff'; x.font = 'bold 16px sans-serif'; x.fillText('GD', ox + 7, oy + lab + 18); }); });
    return c.toDataURL('image/jpeg', .88); }, [rows, TITLE]);
  writeFileSync(OUT, Buffer.from(jpg.split(',')[1], 'base64')); console.log('sheet', OUT); }
finally { await b.close(); }
