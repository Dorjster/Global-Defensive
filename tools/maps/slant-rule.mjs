// 1.9.4 doors — the players' thin-wall rule for slabs on the slant, shared by the importer (import-cs2-map.mjs grid():
// every map file it writes from now on) and tools/maps/slant-fix.mjs (the load-time table for files made before it).
// The solid test (dist/mesh-solids.js thinCols) makes a slanted steep face with nothing solid `thinBack` units behind it
// solid on all four lines of each 16-unit column it crosses — for one-face shells (Mirage's Side Alley buildings), which
// the columns' two-lines-of-four rule left open. With 10 units a slab 6 to 10 thick got the same, though its own lines
// already hold it: Dust II's long-door leaves (a 9.4-unit player clip round each, ≈ 31° and 38°) stood 8–28 units proud
// of their faces, and the way between them — 43 units for CS2's hull — was 4 to 12. THIN_BACK (6) is the rule now.
// slantDiff: per line, the stretches the old rule (10) adds that THIN_BACK doesn't, less what a column keeps beside its
// lone solid line (below). The players' lines are the old rule's less these.
export const THIN_BACK = 6, OLD_THIN_BACK = 10;
// old − new on one line: the stretches only the old rule made (≥ 1 unit), on half units.
const minus = (A, B) => { const out = []; for (const [a, b] of A) { let segs = [[a, b]]; for (const [c, d] of B) segs = segs.flatMap(([p, q]) => d <= p || c >= q ? [[p, q]] : [...(c > p ? [[p, c]] : []), ...(d < q ? [[d, q]] : [])]); for (const s of segs) if (s[1] - s[0] >= 1) out.push(s); } return out; };
// OLD, NEW: meshSolids(…, thinCols true, OLD_THIN_BACK / THIN_BACK); G: the lines (x0, y0, cols, rows — x0 + c·8);
// lo, hi: the soup's bounds (lines further than 8 units out are skipped); Z0, Z1: the heights looked at.
// Returns [[x, y, bottom, top, …], …] (Hammer units) — the format of dist/cs-maps/cs2-slant-fix.js.
export function slantDiff(OLD, NEW, G, lo, hi, Z0, Z1) {
  const fix = [];
  for (let r = 0; r < G.rows; r++) for (let c = 0; c < G.cols; c++) { const x = G.x0 + c * 8, y = G.y0 + r * 8; if (x < lo[0] - 8 || x > hi[0] + 8 || y < lo[1] - 8 || y > hi[1] + 8) continue;
    const A = OLD.solidSpans(x, y, Z0, Z1); if (!A.length) continue; const d = minus(A, NEW.solidSpans(x, y, Z0, Z1)); if (!d.length) continue;
    fix.push([x, y, ...d.flatMap(([a, b]) => [Math.floor(a * 2) / 2, Math.ceil(b * 2) / 2])]); }
  // (a column the new rule leaves one solid line of at some height — a slab's end, or a post a few units across: the
  // builder's columns are solid where two of their four lines are, so it would go. There the old rule's stretch stays on
  // one more line of the column, beside the lone one and toward the rest of the slab (the one with more solid lines round
  // it): the column keeps a half box, never the whole column, and nothing CS2 stops a body at can be walked through.)
  const colOf = v => Math.floor(v / 16), byCol = new Map(), at = new Map(); for (const f of fix) { at.set(f[0] + ',' + f[1], f); const k = colOf(f[0]) + ',' + colOf(f[1]); (byCol.get(k) || byCol.set(k, []).get(k)).push(f); }
  const solidAt = (x, y, z) => NEW.solidSpans(x, y, z - .5, z + .5).length > 0;
  let kept = 0;
  for (const [k, L] of byCol) { const [cx, cy] = k.split(',').map(Number), xs = [cx * 16 + 4, cx * 16 + 12], ys = [cy * 16 + 4, cy * 16 + 12], keepAt = new Map();
    const zs = new Set(); for (const f of L) for (let q = 2; q + 1 < f.length; q += 2) for (let z = Math.ceil(f[q]) + 1; z < f[q + 1]; z += 4) zs.add(z);
    for (const z of zs) { const on = []; for (const x of xs) for (const y of ys) if (solidAt(x, y, z)) on.push([x, y]); if (on.length !== 1) continue;
      const [lx, ly] = on[0], ps = [[lx === xs[0] ? xs[1] : xs[0], ly], [lx, ly === ys[0] ? ys[1] : ys[0]]];
      const score = ([px, py]) => { let c = 0; for (let dx = -8; dx <= 8; dx += 8) for (let dy = -8; dy <= 8; dy += 8) if ((dx || dy) && !(px + dx === lx && py + dy === ly) && solidAt(px + dx, py + dy, z)) c++; return c; };
      const p = score(ps[1]) > score(ps[0]) ? ps[1] : ps[0], key = p[0] + ',' + p[1]; (keepAt.get(key) || keepAt.set(key, []).get(key)).push(z); }
    for (const [key, Z] of keepAt) { const f = at.get(key); if (!f) continue; const keep = [f[0], f[1]];
      for (let q = 2; q + 1 < f.length; q += 2) { if (Z.some(z => z > f[q] && z < f[q + 1])) { kept++; continue; } keep.push(f[q], f[q + 1]); } f.length = 0; f.push(...keep); } }
  for (let i = fix.length - 1; i >= 0; i--) if (fix[i].length <= 2) fix.splice(i, 1);
  fix.kept = kept; return fix;
}
// The old rule's solid test less the diff: a solid test (solidSpans only) whose lines listed in `fix` lose those
// stretches — each span keeps its third value (its surface group). Lines not listed are OLD's as they were.
export function lessSlant(OLD, fix) {
  const by = slantByLine(fix);
  return { ...OLD, solidSpans(x, y, z0, z1) { const sp = OLD.solidSpans(x, y, z0, z1), f = by.get(x + ',' + y); return f ? cutLine(sp, f) : sp; } };
}
// The diff by line ("x,y" → its entry), and one line's stretches [[bottom, top, …], …] less an entry's — what
// cs2-map.js slantFix does to a stored line on load (the importer does it to each players' line as it writes it, after
// everything else it does to the line, so a file it writes holds exactly the lines an older file holds with the table).
export const slantByLine = fix => { const by = new Map(); for (const f of fix) by.set(f[0] + ',' + f[1], f); return by; };
export function cutLine(sp, f) {
  let out = sp; for (let q = 2; q + 1 < f.length; q += 2) { const c = f[q], d = f[q + 1], nx = [];
    for (const s of out) { const [p, r] = s; if (d <= p || c >= r) { nx.push(s); continue; } if (c > p) nx.push([p, c, ...s.slice(2)]); if (d < r) nx.push([d, r, ...s.slice(2)]); }
    out = nx; }
  return out;
}
