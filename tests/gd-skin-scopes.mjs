// Scopes under CS2 finishes (v52.0.5): CS2 composites a legacy finish on the old body_legacy mesh, whose scope lenses are
// a material CS2 never paints (shared_scope*), and the SSG 08's scope is a second material CS2 leaves black under artwork
// styles (anodized multicolour, custom, gunsmith: every such SSG 08 econ icon shows a plain black scope; hydrographic and
// patina finishes paint it). The bake (tools/cs2-skins/bake.py through legacy_lookup.py's 'plain' bits, lookup v4) leaves
// those texels at coverage 0 (the mrw alpha), so the game draws the gun's own base there: dark glass, a black scope.
// Reads this computer's installed bakes (user-assets/skins, or GD_SKINS_DIR); skipped with a message where there are none
// (CI: the finishes are Valve's and stay local). The sample points are texel positions in CS2's HD UV0 layout (1024²),
// picked well inside each region of the v4 lookup — numbers only, no Valve data.
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs'; import { inflateSync } from 'node:zlib';
import path from 'node:path'; import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
// 1.9.4, the AWP's scope and stock: CS2's pattern styles (hydrographic, spray, anodized, anodized multicolour, fade) paint
// the AWP's stock alone — its scope, rings, barrel, bolt, bipod, cheek rest and butt pad keep the gun's own dark metal and
// rubber — CS2's substrate, written into the bake there (every such AWP econ icon; the paint mask is the alpha of the model's composite AO texture, on its first
// material). The bake follows it for the guns models.mjs PAINT_MASK names — the AWP alone: the other guns' looks were
// approved as baked. These two run everywhere (no CS2 files needed); the baked textures are checked below.
{ const { PAINT_MASK } = await import('../tools/cs2-skins/models.mjs'); const bake = readFileSync(path.join(root, 'tools', 'cs2-skins', 'bake.py'), 'utf8');
  ok(PAINT_MASK.has('sniper') && PAINT_MASK.size === 1, 'the paint mask is on for the AWP and for no other gun: ' + [...PAINT_MASK]);
  ok(/MASK_STYLES = \(1, 2, 3, 4, 5\)/.test(bake) && /if pm is not None: cover = cover \* pm/.test(bake) && /sub \* aof\[\.\.\., None\] \* \(1 - w\)/.test(bake) && /if KNIFE or not job\.get\('paint_mask'\) or L\.mask is None: return None/.test(bake), 'bake.py keeps the pattern styles\' paint off the texels CS2\'s paint mask leaves plain, only for a job that asks (paint_mask)'); }
const DIR = process.env.GD_SKINS_DIR ? path.resolve(process.env.GD_SKINS_DIR) : path.join(root, 'user-assets', 'skins');
if (!existsSync(path.join(DIR, 'skins.json'))) { console.log('SKIP: gd-skin-scopes · no installed CS2 finishes at ' + DIR); process.exit(0); }
const man = JSON.parse(readFileSync(path.join(DIR, 'skins.json'), 'utf8'));
// a PNG's pixels (8-bit grey / RGB / RGBA, non-interlaced: what imglib.save writes)
function readPng(file) {
  const b = readFileSync(file); assert.equal(b.readUInt32BE(0), 0x89504e47, file + ': not a PNG');
  let o = 8, w = 0, h = 0, depth = 0, type = 0; const idat = [];
  while (o < b.length) { const len = b.readUInt32BE(o), t = b.toString('latin1', o + 4, o + 8), d = b.subarray(o + 8, o + 8 + len);
    if (t === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); depth = d[8]; type = d[9]; assert.equal(d[12], 0, 'interlaced PNG'); }
    else if (t === 'IDAT') idat.push(d); else if (t === 'IEND') break; o += 12 + len; }
  assert.equal(depth, 8, file + ': 8-bit PNG expected'); const ch = { 0: 1, 2: 3, 4: 2, 6: 4 }[type]; const raw = inflateSync(Buffer.concat(idat)), st = w * ch, px = Buffer.alloc(st * h);
  for (let y = 0; y < h; y++) { const f = raw[y * (st + 1)], s = raw.subarray(y * (st + 1) + 1, (y + 1) * (st + 1)), r = px.subarray(y * st, (y + 1) * st), up = y ? px.subarray((y - 1) * st, y * st) : null;
    for (let i = 0; i < st; i++) { const a = i >= ch ? r[i - ch] : 0, u = up ? up[i] : 0, c = up && i >= ch ? up[i - ch] : 0;
      const p = f === 0 ? 0 : f === 1 ? a : f === 2 ? u : f === 3 ? (a + u) >> 1 : (() => { const q = a + u - c, pa = Math.abs(q - a), pb = Math.abs(q - u), pc = Math.abs(q - c); return pa <= pb && pa <= pc ? a : pb <= pc ? u : c; })();
      r[i] = (s[i] + p) & 255; } }
  return { w, h, ch, px };
}
const cover = (img, [x, y]) => { const X = Math.floor((x + 0.5) * img.w / 1024), Y = Math.floor((y + 0.5) * img.h / 1024); return img.ch === 4 ? img.px[(Y * img.w + X) * 4 + 3] / 255 : 1; };

const MASKED = new Set([2, 3, 4, 5, 6]);   // items_game paint styles CS2's paint mask applies to: hydrographic, spray, anodized, anodized multicolour, anodized airbrush (fade)
const mr = (img, [x, y]) => { const X = Math.floor((x + 0.5) * img.w / 1024), Y = Math.floor((y + 0.5) * img.h / 1024), i = (Y * img.w + X) * img.ch; return [img.px[i], img.px[i + 1]]; }, sub = {};
const ART = new Set([5, 7, 9]);   // items_game paint styles: anodized multicolour, custom, gunsmith
const P = {
  sniper: { plain: [[212, 77]], lens: [[244, 193], [265, 198], [268, 210], [241, 214], [262, 195], [262, 203], [246, 27], [246, 38], [246, 52], [233, 40], [259, 44]],   // the lens rim; the scope lenses (1.9.4: dark dull glass in every finish)
            body: [[232, 459], [411, 539], [192, 545], [579, 951], [312, 539], [674, 948]],                             // the stock (1.9.4: was points all over the gun — the barrel and scope are not the body of a pattern-style AWP)
            scope: [[668, 650], [622, 666], [636, 675], [582, 747], [575, 666], [786, 745]],                           // the scope's tube
            barrel: [[188, 821], [407, 827], [324, 831], [48, 871], [354, 827], [172, 870]] },
  ssg08:  { plain: [[518, 471], [388, 395], [527, 412], [947, 899], [58, 649], [61, 727]],                            // the scope (and its rings)
            body: [[772, 899], [454, 843], [479, 789], [200, 1010], [410, 891], [564, 617]] },
  sg553:  { plain: [[529, 185], [712, 354], [719, 359], [535, 185], [526, 189], [710, 367]],                          // the sight's lenses
            body: [[132, 735], [535, 679], [293, 513], [579, 962], [646, 912], [449, 819]] },
};
const rule = (gid, f) => !f.legacy ? null : gid === 'ssg08' ? ART.has(f.style) : true;   // true: CS2 shows the base there; false: CS2 paints it; null: not checked
// (a patina, style 8, covers only its material mask: CS2 keeps the gun's own base elsewhere — AWP | Medusa's barrel and
// scope stay black, as in its econ icon; tools/cs2-skins/bake.py cover = mr for F 7 — so its body points are not checked)

let checked = 0;
for (const [gid, pts] of Object.entries(P)) {
  const w = man.weapons?.[gid]; if (!w) { console.log(`  (${gid}: no finishes installed)`); continue; }
  for (const [kit, f] of Object.entries(w.finishes)) {
    const file = path.join(DIR, f.mrw); if (!existsSync(file)) continue;
    const img = readPng(file), plain = rule(gid, f);
    if (f.style !== 8) for (const p of pts.body) ok(cover(img, p) > 0.9, `${gid} ${kit}: the body is painted at ${p} (coverage ${cover(img, p)})`);
    if (plain === true) for (const p of pts.plain) ok(cover(img, p) === 0, `${gid} ${kit} (${f.legacy ? 'legacy' : 'HD'}, style ${f.style}): CS2 leaves the scope plain, but the paint covers ${p} (coverage ${cover(img, p).toFixed(2)})`);
    if (plain === false) for (const p of pts.plain) ok(cover(img, p) > 0.9, `${gid} ${kit} (style ${f.style}): CS2 paints the scope, coverage ${cover(img, p).toFixed(2)} at ${p}`);
    // 1.9.4, the owner: "rear glass of the scope has some color in all of the skins" — the AWP's lenses are the same dark,
    // dull, non-metal glass under every finish (bake.py LENS_GLASS, coverage 1): never the finish's paint, never the
    // game's mirror-smooth base (it drew the sky and the studio sweep as a coloured patch)
    for (const p of pts.lens || []) { const v = mr(img, p);
      ok(cover(img, p) > 0.9 && v[0] <= 3 && Math.abs(v[1] - 153) <= 4, `${gid} ${kit}: the scope lens at ${p} is the bake's dark dull glass (coverage 1, metal 0, rough .6) — coverage ${cover(img, p).toFixed(2)}, metal / rough ${v}`); }
    // the AWP's scope tube and barrel: under the pattern styles CS2's substrate (the same dark gunmetal under every such
    // finish — never the finish's paint, never the default finish's green: written into the bake, coverage 1); under
    // custom / gunsmith the artwork's own
    for (const part of ['scope', 'barrel']) for (const p of pts[part] || []) {
      if (MASKED.has(f.style)) { ok(cover(img, p) > 0.9, `${gid} ${kit} (style ${f.style}): the ${part} carries CS2's substrate (coverage 1), not the game's default-finish base — coverage ${cover(img, p).toFixed(2)} at ${p}`);
        const v = mr(img, p), key = gid + part + p; sub[key] ??= { kit, v };
        ok(Math.abs(v[0] - sub[key].v[0]) <= 2 && Math.abs(v[1] - sub[key].v[1]) <= 2 && v[0] <= 26, `${gid} ${kit} (style ${f.style}): the ${part} at ${p} is CS2's substrate — the same non-metal surface under every pattern-style finish — but its metal / rough are ${v} (${sub[key].kit}: ${sub[key].v}): the finish's paint covers it`); }
      else if (ART.has(f.style) && f.style !== 5) ok(cover(img, p) > 0.9, `${gid} ${kit} (style ${f.style}): the artwork paints the ${part}, coverage ${cover(img, p).toFixed(2)} at ${p}`); }
    checked++;
  }
}
ok(checked > 0, 'no scoped-gun finishes installed to check');
console.log(`gd-skin-scopes: ${n} checks on ${checked} finishes passed (${DIR})`);
