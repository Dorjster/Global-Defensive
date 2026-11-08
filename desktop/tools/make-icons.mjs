// Draws the Global Defensive app icon (a shield with a crosshair on a graphite tile) at every size, without dependencies:
// PNGs for Linux/window icons, icon.ico (PNG-in-ICO) for Windows and icon.icns via macOS iconutil.
import { writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const out = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'assets');
const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = b => { let c = 0xffffffff; for (const x of b) c = crcTable[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function chunk(type, data) { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); }
// The Global Defensive emblem (original art, nothing from any other game): a shield with an amber rim on a dark graphite
// tile, a white crosshair on it. Shapes are tested in a 1024-unit square, 4×4 samples per pixel (smooth edges at 16 px too).
const inRound = (x, y, x0, y0, x1, y1, r) => { if (x < x0 || x > x1 || y < y0 || y > y1) return false; const cx = Math.min(Math.max(x, x0 + r), x1 - r), cy = Math.min(Math.max(y, y0 + r), y1 - r); return (x - cx) ** 2 + (y - cy) ** 2 <= r * r; };
// shield: straight sides from the top down to `mid`, then curving in to a point at `bottom`; the top corners rounded off
const inShield = (x, y, half, top, mid, bottom, corner) => { if (y < top || y > bottom) return false; const dx = Math.abs(x - 512);
  if (y < top + corner && dx > half - corner) return (dx - (half - corner)) ** 2 + (y - top - corner) ** 2 <= corner * corner;
  if (y <= mid) return dx <= half; const t = (y - mid) / (bottom - mid); return dx <= half * Math.pow(Math.cos(t * Math.PI / 2), .75); };
const CX = 512, CY = 470;
function sample(x, y) {
  if (!inRound(x, y, 64, 64, 960, 960, 190)) return null;
  const t = y / 1024; let c = [30 - 14 * t, 34 - 15 * t, 40 - 16 * t];                                        // graphite tile
  if (inShield(x, y, 318, 168, 520, 884, 60)) c = [242, 163, 58];                                              // amber rim
  if (inShield(x, y, 272, 212, 520, 818, 34)) { const u = (y - 212) / 606; c = [33 - 12 * u, 47 - 16 * u, 62 - 20 * u]; }   // slate face
  if (inShield(x, y, 272, 212, 520, 818, 34)) {
    const r = Math.hypot(x - CX, y - CY), dx = Math.abs(x - CX), dy = Math.abs(y - CY);
    if (Math.abs(r - 150) <= 15) c = [234, 238, 242];                                                          // ring
    if ((dx <= 14 && dy >= 62 && dy <= 238) || (dy <= 14 && dx >= 62 && dx <= 238)) c = [234, 238, 242];        // four ticks, open centre
    if (r <= 20) c = [242, 163, 58];                                                                           // centre dot
  }
  return c;
}
function png(n) {
  const px = Buffer.alloc(n * n * 4), s = n / 1024, S = 4;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (let v = 0; v < S; v++) for (let u = 0; u < S; u++) { const c = sample((i + (u + .5) / S) / s, (j + (v + .5) / S) / s); if (c) { r += c[0]; g += c[1]; b += c[2]; a++; } }
    const o = (j * n + i) * 4; if (a) { px[o] = Math.round(r / a); px[o + 1] = Math.round(g / a); px[o + 2] = Math.round(b / a); px[o + 3] = Math.round(255 * a / (S * S)); }
  }
  const raw = Buffer.alloc(n * (n * 4 + 1)); for (let j = 0; j < n; j++) { raw[j * (n * 4 + 1)] = 0; px.copy(raw, j * (n * 4 + 1) + 1, j * n * 4, (j + 1) * n * 4); }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(n, 0); ihdr.writeUInt32BE(n, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
mkdirSync(out, { recursive: true });
writeFileSync(path.join(out, 'icon.png'), png(1024));
// ICO with embedded PNGs (Windows Vista+).
const sizes = [16, 32, 48, 64, 128, 256], imgs = sizes.map(png), head = Buffer.alloc(6 + 16 * sizes.length); head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(sizes.length, 4);
let offset = head.length; sizes.forEach((sz, k) => { const e = 6 + 16 * k; head[e] = sz === 256 ? 0 : sz; head[e + 1] = sz === 256 ? 0 : sz; head.writeUInt16LE(1, e + 4); head.writeUInt16LE(32, e + 6); head.writeUInt32LE(imgs[k].length, e + 8); head.writeUInt32LE(offset, e + 12); offset += imgs[k].length; });
writeFileSync(path.join(out, 'icon.ico'), Buffer.concat([head, ...imgs]));
if (process.platform === 'darwin') {
  const set = path.join(out, 'icon.iconset'); rmSync(set, { recursive: true, force: true }); mkdirSync(set);
  for (const sz of [16, 32, 128, 256, 512]) { writeFileSync(path.join(set, `icon_${sz}x${sz}.png`), png(sz)); writeFileSync(path.join(set, `icon_${sz}x${sz}@2x.png`), png(sz * 2)); }
  execFileSync('iconutil', ['-c', 'icns', set, '-o', path.join(out, 'icon.icns')]); rmSync(set, { recursive: true, force: true });
}
console.log('Icons written to', out);
