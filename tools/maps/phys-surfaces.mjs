#!/usr/bin/env node
// phys-surfaces.mjs — what every collision triangle of a CS2 map is really made of (wallbangs, impacts, glass).
//
// THE PROBLEM. CS2's world collision is a few huge triangle meshes (Inferno: one of 1.44 M triangles) whose triangles each
// carry their own surface property (RnMesh_t m_Materials: a per-triangle index into the model's m_surfacePropertyHashes).
// Source2Viewer's glTF export of world_physics drops that per-triangle index and names the whole mesh after the mesh's
// one shape-level surface (m_nSurfacePropertyIndex), so the importer (tools/maps/import-cs2-map.mjs) read:
//   Inferno: 1.44 M triangles "wood" (its plaster and stone walls wallbanged as wood: mod 3 wood-to-wood, 0.9 else)
//   Mirage:  87 k "plaster"  ·  Nuke: 139 k "metal"  ·  Overpass: 700 k "metal" + 622 k "rock"
//   Cache:   1.13 M "metal" and 334 k "glass" — a map-wide mesh named glass: the importer leaves every glass group out of
//            the bullets' layer (a pane breaks at the first shot), so real Cache walls in it stopped no bullet.
// THE FIX. The model's PHYS block decompiled as KV3 text (Source2Viewer-CLI -b PHYS) has every mesh's vertices, triangles
// and per-triangle materials. Each triangle of the exported glb is matched to its KV3 triangle by its three corners (the
// export writes the same float32 corners) and takes its own surface: a glb mesh splits into one mesh per real surface,
// named as the exporter names groups (its collision tags kept: physics_npcclip_playerclip_<surface>…). Hull shapes carry
// one surface each and were named right: they are left as they are. The importer's hook applies these labels to its
// BULLETS' layer only (so to the wallbang material of every bullet stretch): players, grenades and the breakable panes
// keep the export's groups, as tested. That also puts back in the bullets' layer the meshes the export named glass though
// CS2 makes them of metal or concrete — Cache's 334 k-triangle mesh, which CS2's collision attribute keeps players and
// thrown grenades out of (InteractExclude player, csgo_thrown_grenade: a bullets-only mesh — readPhys attrs, attrTag) and
// which the importer used to drop from the bullets' layer as glass.
//
// Usage (CS2_EXTRACT / S2V / CS2_GAME as export_ents.py; nothing is written into the repo):
//   node tools/maps/phys-surfaces.mjs <id> [--kv3 <file>]          → export/<id>/world_physics_surfaces.json
//       the sidecar: per glb mesh (in file order) its triangles' real surface names (run-length coded). The importer
//       reads it when present (hook: relabelFromSidecar) — a full import then files every bullet stretch correctly.
//   node tools/maps/phys-surfaces.mjs <id> --map <in.bsp> --out <out.bsp>
//       an existing converted map file brought up to the real surfaces without a re-import: each bullet stretch's surface
//       byte re-voted from the triangles round it (header.pens extended with any exact CS2 name), every grid, the
//       grenade mesh and the rest kept byte for byte (tests/gd-wallbangs.mjs checks the result).
//   --stats  print what changes (triangles per old → new surface) and write nothing.
//   node tools/maps/phys-surfaces.mjs <id> --attrs   → export/<id>/world_physics_attrs.json: whom each triangle is not solid to
//       (CS2's collision attributes — below, ATTR_SIDECAR); the importer leaves those out of the players' / grenades' layers.
import { spawn } from 'node:child_process';
import { createReadStream, existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createInterface } from 'node:readline';
import os from 'node:os'; import path from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url)), REPO = path.resolve(HERE, '..', '..');

// ── KV3 (Source2Viewer's text dump of the PHYS block) → the mesh shapes ─────────────────────────────────────────────
// Streamed line by line (Inferno's dump is ~480 MB): only what the meshes need is kept — per mesh its collision attribute,
// shape surface, per-triangle materials (empty: all the shape's), float32 corners and int32 triangles; and the model's
// surface hashes. Spheres, capsules and hulls are skipped (one surface each: the export names them right).
export async function readPhys(lines) {
  const meshes = [], hulls = [], hashes = [], attrs = []; let inHulls = false, hull = null, inMeshes = false, cur = null, field = null, hex = [], nums = null, inHashes = false, inAttrs = false, strs = null, attr = null;
  const takeHex = s => { const t = s.replace(/[#\[\]\s]/g, ''); if (t) hex.push(Buffer.from(t, 'hex')); };
  const endHex = () => { const b = Buffer.concat(hex); hex = []; if (field === 'm_VertexPositions') { if (hull) hull.verts = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); return; } if (!cur) return;
    if (field === 'm_Vertices') cur.verts = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
    else if (field === 'm_Triangles') cur.tris = new Uint32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
  for await (const raw of lines) { const s = raw.trim();
    // the model's collision attributes (after the parts): per attribute what it interacts as and what it excludes
    if (inAttrs) { if (strs) { if (s.startsWith(']')) { strs = null; continue; } const q = /^"([^"]*)"/.exec(s); if (q) strs.push(q[1]); continue; }
      let a; if ((a = /^m_CollisionGroupString = "(.*)"/.exec(s))) { attr = { group: a[1], as: [], ex: [] }; attrs.push(attr); continue; }
      if (attr && (a = /^m_(InteractAs|InteractExclude)Strings =\s*(.*)$/.exec(s))) { const L = a[1] === 'InteractAs' ? attr.as : attr.ex, v = a[2].trim(); if (v.startsWith('[') && v.endsWith(']')) { for (const q of v.slice(1, -1).split(',')) { const t = q.trim().replace(/^"|"$/g, ''); if (t) L.push(t); } } else strs = L; continue; }
      continue; }
    if (s.startsWith('m_collisionAttributes =')) { inAttrs = true; inMeshes = false; continue; }
    if (field) {   // inside a multi-line value
      if (field === 'm_Materials' || field === 'hashes') { if (s.startsWith(']')) { if (field === 'hashes') { hashes.push(...nums); inHashes = false; } else if (cur) cur.mats = Uint8Array.from(nums); field = null; nums = null; continue; } for (const v of s.split(',')) { const t = v.trim(); if (t && t !== '[') nums.push(+t); } continue; }
      if (s.startsWith(']')) { endHex(); field = null; continue; } takeHex(s); continue; }
    if (s.startsWith('m_hulls =')) { inMeshes = false; inHulls = !/=\s*\[\s*\]/.test(s); continue; }
    if (s.startsWith('m_spheres =') || s.startsWith('m_capsules =')) { inMeshes = false; inHulls = false; continue; }
    if (s.startsWith('m_meshes =')) { inHulls = false; inMeshes = !/=\s*\[\s*\]/.test(s); continue; }
    if (inHulls) { let q;   // (a hull: its attribute, surface and corners — its triangles are tagged by corners when its attribute keeps someone out)
      if ((q = /^m_nCollisionAttributeIndex = (\d+)/.exec(s))) { hull = { attr: +q[1], surf: 0, verts: null }; hulls.push(hull); continue; }
      if (hull && (q = /^m_nSurfacePropertyIndex = (\d+)/.exec(s))) { hull.surf = +q[1]; continue; }
      if (hull && (q = /^m_VertexPositions =\s*(.*)$/.exec(s))) { field = 'm_VertexPositions'; const v = q[1].trim(); if (v.startsWith('#[') && v.endsWith(']')) { takeHex(v); endHex(); field = null; } else if (v) takeHex(v); continue; }
      continue; }
    if (s.startsWith('m_surfacePropertyHashes =')) { inMeshes = false; const inl = /\[(.*)\]/.exec(s); if (inl) hashes.push(...inl[1].split(',').map(v => v.trim()).filter(Boolean).map(Number)); else { inHashes = true; field = 'hashes'; nums = []; } continue; }
    if (!inMeshes) continue;
    let m;
    if ((m = /^m_nCollisionAttributeIndex = (\d+)/.exec(s))) { cur = { attr: +m[1], surf: 0, mats: null, verts: null, tris: null }; meshes.push(cur); continue; }
    if (!cur) continue;
    if ((m = /^m_nSurfacePropertyIndex = (\d+)/.exec(s))) { cur.surf = +m[1]; continue; }
    if ((m = /^m_Materials =\s*(.*)$/.exec(s))) { const v = m[1].trim(); if (v.startsWith('[') && v.endsWith(']') && v.length > 1) { const t = v.slice(1, -1).split(',').map(x => x.trim()).filter(Boolean); cur.mats = t.length ? Uint8Array.from(t.map(Number)) : null; } else { field = 'm_Materials'; nums = []; } continue; }
    if ((m = /^(m_Vertices|m_Triangles) =\s*(.*)$/.exec(s))) { field = m[1]; const v = m[2].trim(); if (v.startsWith('#[') && v.endsWith(']')) { takeHex(v); endHex(); field = null; } else if (v) takeHex(v); continue; }
  }
  return { meshes, hulls, hashes, attrs };
}
// The KV3 text of a map's world physics: a file (--kv3) or Source2Viewer-CLI's output streamed (no temp file).
export function physLines(id, kv3 = null) {
  if (kv3) return createInterface({ input: createReadStream(kv3), crlfDelay: Infinity });
  const H = process.env.CS2_EXTRACT || path.join(os.homedir(), 'CS2-extract'), X = process.env.S2V || path.join(H, 'tools', 's2v', 'Source2Viewer-CLI'), G = process.env.CS2_GAME || path.join(H, 'game', 'game', 'csgo');
  const p = spawn(X, ['-i', path.join(G, 'maps', `de_${id}.vpk`), '-f', `maps/de_${id}/world_physics.vmdl_c`, '-b', 'PHYS'], { stdio: ['ignore', 'pipe', 'ignore'] });
  return createInterface({ input: p.stdout, crlfDelay: Infinity });
}

// ── surface names ───────────────────────────────────────────────────────────────────────────────────────────────────
// m_nameHash → surfacePropertyName from the user's install (tools/cs2-surfaceprops.mjs), with gd-surface-props.js's
// SURFACE_HASH as the fallback. The exporter's group names are the surface name lower-cased, or vrf_unknown_key_<hash>.
export async function hashNames() { const out = {};
  try { const { SURFACE_HASH } = await import(pathToFileURL(path.join(REPO, 'dist', 'gd-surface-props.js')).href); Object.assign(out, SURFACE_HASH); } catch {}
  try { const { readInstall } = await import(pathToFileURL(path.join(REPO, 'tools', 'cs2-surfaceprops.mjs')).href); const T = readInstall(); if (T) for (const [n, r] of Object.entries(T)) if (r.hash != null) out[r.hash] = n; } catch {}
  return out; }
export const groupName = (hash, names) => names[hash] ? String(names[hash]).toLowerCase() : 'vrf_unknown_key_' + hash;

// ── matching glb triangles to the KV3's ─────────────────────────────────────────────────────────────────────────────
// A triangle's key: its three corners' float32 bits, order-free, folded into 52 bits (collisions: ~1 in 10^9 pairs).
const F32 = new Float32Array(1), U32 = new Uint32Array(F32.buffer);
const bits = v => { F32[0] = v; return U32[0]; };
const vkey = (x, y, z) => { let h = Math.imul(bits(x) ^ 0x9e3779b9, 0x85ebca6b); h = Math.imul(h ^ (h >>> 13) ^ bits(y), 0xc2b2ae35); h = Math.imul(h ^ (h >>> 16) ^ bits(z), 0x27d4eb2f); return (h ^ (h >>> 15)) >>> 0; };
const tkey = (a, b, c) => { if (a > b) [a, b] = [b, a]; if (b > c) [b, c] = [c, b]; if (a > b) [a, b] = [b, a]; const h1 = (Math.imul(a, 0x01000193) ^ Math.imul(b, 0x5bd1e995) ^ Math.imul(c, 0x1b873593)) >>> 0, h2 = (Math.imul(a ^ c, 0x2545f491) + b) >>> 12; return h1 * 1048576 + h2; };
// phys → Map(triangle key → surface hash) and the shapes' own surface hashes (to tell a glb group's surface suffix).
// What a collision attribute keeps out (noplayer_ / nogrenade_): the export names a mesh only bullets meet (Cache's 334 k-
// triangle one: "exclude player, csgo_thrown_grenade") like any other. Not put in the labels (they go to the bullets' layer,
// which meets those meshes); triangleTable(phys, true) maps such hulls' corners too, for tools that want them.
export const attrTag = a => !a ? '' : (a.ex.includes('player') ? 'noplayer_' : '') + (a.ex.includes('csgo_thrown_grenade') ? 'nogrenade_' : '');
export function triangleTable(phys, withHulls = false) { const T = new Map(), own = new Set();
  for (const m of phys.meshes) { if (!m.verts || !m.tris) continue; const V = m.verts, own0 = phys.hashes[m.surf]; own.add(own0);
    for (let t = 0, n = m.tris.length / 3; t < n; t++) { const a = m.tris[t * 3] * 3, b = m.tris[t * 3 + 1] * 3, c = m.tris[t * 3 + 2] * 3;
      const k = tkey(vkey(V[a], V[a + 1], V[a + 2]), vkey(V[b], V[b + 1], V[b + 2]), vkey(V[c], V[c + 1], V[c + 2])), h = m.mats && m.mats.length > t ? phys.hashes[m.mats[t]] : own0;
      if (!T.has(k)) T.set(k, [h, m.attr]); } }
  const HV = new Map();   // hull corners (of hulls whose attribute keeps someone out) → [surface hash, attribute]
  if (withHulls) for (const h of phys.hulls || []) { if (!h.verts || !attrTag(phys.attrs?.[h.attr])) continue; const e = [phys.hashes[h.surf], h.attr]; for (let i = 0; i < h.verts.length; i += 3) HV.set(vkey(h.verts[i], h.verts[i + 1], h.verts[i + 2]), e); }
  return { T, own, HV }; }
// glb meshes ([{ name, pos, idx }], as import-cs2-map.mjs readGlb gives them) → per mesh its triangles' surface group
// names (null: not matched — a hull, or a name without a known surface suffix: kept as it is).
export function labelMeshes(meshes, phys, names) { const { T, own, HV } = triangleTable(phys), suffixes = [...own].map(h => groupName(h, names)).sort((a, b) => b.length - a.length); let matched = 0, total = 0, changed = 0;
  const out = meshes.map(m => { const nt = m.idx.length / 3, lab = new Array(nt).fill(null), suf = suffixes.find(s => m.name === 'physics_' + s || m.name.endsWith('_' + s)); total += nt; if (!suf) return { prefix: null, lab };
    const prefix = m.name.slice(0, m.name.length - suf.length), P = m.pos;
    for (let t = 0; t < nt; t++) { const a = m.idx[t * 3] * 3, b = m.idx[t * 3 + 1] * 3, c = m.idx[t * 3 + 2] * 3, ka = vkey(P[a], P[a + 1], P[a + 2]), kb = vkey(P[b], P[b + 1], P[b + 2]), kc = vkey(P[c], P[c + 1], P[c + 2]), tk = tkey(ka, kb, kc);
      let h = T.get(tk);
      if (h === undefined && HV.size) { const ea = HV.get(ka); if (ea && HV.get(kb) === ea && HV.get(kc) === ea) h = ea; }   // (a hull's face: all three corners that hull's)
      if (h === undefined) continue; matched++; const g = prefix + groupName(h[0], names); lab[t] = g; if (g !== m.name) changed++; }
    return { prefix, lab }; });
  return { labels: out.map(o => o.lab), matched, total, changed }; }
// Split glb meshes by their triangles' labels (null keeps the mesh's own name). Same corners (shared arrays), new index lists.
export function splitMeshes(meshes, labels) { const out = [];
  meshes.forEach((m, i) => { const lab = labels[i]; if (!lab || lab.every(v => v === null || v === m.name)) { out.push(m); return; } const by = new Map();
    for (let t = 0; t < lab.length; t++) { const g = lab[t] || m.name; let L = by.get(g); if (!L) by.set(g, L = []); L.push(m.idx[t * 3], m.idx[t * 3 + 1], m.idx[t * 3 + 2]); }
    for (const [g, L] of by) out.push({ name: g, pos: m.pos, idx: Uint32Array.from(L) }); });
  return out; }
// The sidecar (export/<id>/world_physics_surfaces.json): per glb mesh, its labels run-length coded [[name, count], …]
// (null: keep). Written next to world_physics_physics.glb; the importer's hook reads it.
export const SIDECAR = 'world_physics_surfaces.json';
export function encodeLabels(meshes, labels) { return { v: 1, meshes: meshes.map((m, i) => { const r = []; for (const g of labels[i]) { const last = r[r.length - 1]; if (last && last[0] === g) last[1]++; else r.push([g, 1]); } return { name: m.name, tris: m.idx.length / 3, runs: r }; }) }; }
export function decodeLabels(meshes, side) { if (!side || side.v !== 1 || side.meshes.length !== meshes.length) return null;
  return meshes.map((m, i) => { const s = side.meshes[i]; if (s.name !== m.name || s.tris !== m.idx.length / 3) return null; const lab = []; for (const [g, n] of s.runs) for (let k = 0; k < n; k++) lab.push(g); return lab; }); }
// The importer's hook: its glb meshes relabelled from the sidecar when it is there and fits (else unchanged).
export function relabelFromSidecar(meshes, dir) { const f = path.join(dir, SIDECAR); if (!existsSync(f)) return meshes; let side; try { side = JSON.parse(readFileSync(f, 'utf8')); } catch { return meshes; }
  const labels = decodeLabels(meshes, side); if (!labels) { console.log(`  ${SIDECAR}: does not fit this export (re-run phys-surfaces.mjs ${path.basename(dir)}) — surfaces as exported`); return meshes; }
  const out = splitMeshes(meshes, labels); console.log(`  real surfaces (${SIDECAR}): ${meshes.length} → ${out.length} collision groups`); return out; }

// ── who each triangle keeps out (b11 maps · entries) ────────────────────────────────────────────────────────────────
// CS2's collision attributes (m_collisionAttributes: m_InteractExcludeStrings) say whom a shape is NOT solid to: "player"
// (a bullets-only detail mesh — players move on the simpler player clips round it) and "csgo_thrown_grenade". The glb
// export drops them, so the importer made every one of them a wall for players: Cache 430 k triangles (its vents, the
// 613 "panes" of its bullets-only mesh), Ancient 270 k, Anubis 196 k, Inferno 160 k, Dust II 16 k, Nuke 11 k, Overpass 14 k.
// The sidecar export/<id>/world_physics_attrs.json: per glb mesh (file order) its triangles' bits run-length coded
// [[bits, count], …] — 1: not solid to players, 2: not solid to thrown grenades. Mesh triangles are matched by their
// corners (as the surfaces above), hull faces by all three corners being one tagged hull's.
export const ATTR_SIDECAR = 'world_physics_attrs.json', NOPLAYER = 1, NOGRENADE = 2;
export const attrBits = a => !a ? 0 : (a.ex.includes('player') ? NOPLAYER : 0) | (a.ex.includes('csgo_thrown_grenade') ? NOGRENADE : 0);
export function attrRuns(meshes, phys) { const { T, HV } = triangleTable(phys, true); let tagged = 0;
  const out = meshes.map(m => { const P = m.pos, r = [];
    for (let t = 0, n = m.idx.length / 3; t < n; t++) { const a = m.idx[t * 3] * 3, b = m.idx[t * 3 + 1] * 3, c = m.idx[t * 3 + 2] * 3, ka = vkey(P[a], P[a + 1], P[a + 2]), kb = vkey(P[b], P[b + 1], P[b + 2]), kc = vkey(P[c], P[c + 1], P[c + 2]);
      let h = T.get(tkey(ka, kb, kc)); if (h === undefined && HV.size) { const ea = HV.get(ka); if (ea && HV.get(kb) === ea && HV.get(kc) === ea) h = ea; }
      const bits = h === undefined ? 0 : attrBits(phys.attrs?.[h[1]]); if (bits) tagged++; const last = r[r.length - 1]; if (last && last[0] === bits) last[1]++; else r.push([bits, 1]); }
    return { name: m.name, tris: m.idx.length / 3, runs: r }; });
  return { v: 1, meshes: out, tagged }; }
// The importer's hook: per glb mesh a Uint8Array of those bits (all 0 without the sidecar, or when it doesn't fit).
export function attrFlags(meshes, dir) { const f = path.join(dir, ATTR_SIDECAR); let side = null; try { if (existsSync(f)) side = JSON.parse(readFileSync(f, 'utf8')); } catch {}
  const ok = side && side.v === 1 && side.meshes.length === meshes.length && side.meshes.every((s, i) => s.name === meshes[i].name && s.tris === meshes[i].idx.length / 3);
  if (side && !ok) console.log(`  ${ATTR_SIDECAR}: does not fit this export (re-run phys-surfaces.mjs ${path.basename(dir)} --attrs) — every triangle solid to all`);
  let np = 0, ng = 0; const out = meshes.map((m, i) => { const F = new Uint8Array(m.idx.length / 3); if (!ok) return F; let o = 0; for (const [b, n] of side.meshes[i].runs) { if (b) { F.fill(b, o, o + n); if (b & NOPLAYER) np += n; if (b & NOGRENADE) ng += n; } o += n; } return F; });
  if (ok) console.log(`  collision attributes (${ATTR_SIDECAR}): ${np} triangles not solid to players, ${ng} not to grenades`); return out; }

// ── glb reading (as import-cs2-map.mjs readGlb) ─────────────────────────────────────────────────────────────────────
export function readGlb(file) {
  const b = readFileSync(file), n = b.readUInt32LE(12), g = JSON.parse(b.subarray(20, 20 + n).toString()), bin = b.subarray(20 + n + 8);
  const acc = i => { const a = g.accessors[i], v = g.bufferViews[a.bufferView], k = { SCALAR: 1, VEC3: 3 }[a.type], o = (v.byteOffset || 0) + (a.byteOffset || 0), stride = v.byteStride || 0;
    const T = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array }[a.componentType], size = T.BYTES_PER_ELEMENT, out = new T(a.count * k), rd = T === Float32Array ? 'readFloatLE' : T === Uint32Array ? 'readUInt32LE' : 'readUInt16LE';
    for (let j = 0; j < a.count; j++) for (let c = 0; c < k; c++) out[j * k + c] = bin[rd](o + j * (stride || size * k) + c * size); return out; };
  return g.meshes.map(m => { const P = [], I = []; let base = 0; for (const p of m.primitives) { const pos = acc(p.attributes.POSITION), idx = p.indices != null ? acc(p.indices) : Uint32Array.from({ length: pos.length / 3 }, (_, i) => i); P.push(pos); I.push(Uint32Array.from(idx, x => x + base)); base += pos.length / 3; }
    const pos = new Float32Array(P.reduce((s, a) => s + a.length, 0)), idx = new Uint32Array(I.reduce((s, a) => s + a.length, 0)); let o = 0; for (const a of P) { pos.set(a, o); o += a.length; } o = 0; for (const a of I) { idx.set(a, o); o += a.length; }
    return { name: m.name || '', pos, idx }; });
}

// ── an existing map file's bullet surfaces, re-voted ────────────────────────────────────────────────────────────────
// The importer's bullet classes (import-cs2-map.mjs PENS / classOf / exactSurface: kept in step by hand — the test
// compares them on its sample names), so a re-voted byte means what a fresh import's would.
const passBullets = n => /playerclip|npcclip|passbullets|grenadeclip|navclip|window_glass|_glass\b|^physics_group_glass|ladder|sky/.test(n);
export async function classer(pens) { const { cs2Surface, MAT_SURFACE, SURFACE_HASH } = await surfMod(); const P = pens.slice();
  const classOf = n => (/glass/.test(n) ? 'glass' : /wood_crate|wood_basket|cardboard|paper|cloth|upholstery|carpet|rubber|plastic|canister|computer|foliage|leaves/.test(n) ? 'crate' : /wood/.test(n) ? 'wood'
    : /metal|chainlink|brass|grate|vent|dumpster|vehicle|barrel/.test(n) ? 'metal' : /plaster|tile|pottery|porcelain|clay|drywall/.test(n) ? 'plaster' : /brick/.test(n) ? 'brick' : /sand|dirt|gravel|mud|grass/.test(n) ? 'sand' : /rock|boulder|stone/.test(n) ? 'stone' : 'concrete');
  const exact = n => { const h = /vrf_unknown_key_(\d+)/.exec(n), nm = h ? SURFACE_HASH[h[1]] : n; const s = nm ? cs2Surface(nm) : 'default'; return s !== 'default' || /^default$/.test(nm || '') ? s : null; };
  const idx = surf => { const n = String(surf || '').toLowerCase(), c = classOf(n), ex = exact(n), nm = !ex || MAT_SURFACE[c] === ex || c === ex ? c : ex; let i = P.indexOf(nm); if (i < 0) { i = P.length; P.push(nm); } return Math.min(254, i); };
  return { idx, pens: P }; }
async function surfMod() { const M = await import(pathToFileURL(path.join(REPO, 'dist', 'gd-surface-props.js')).href); const LOWER = {}; for (const k of Object.keys(M.CS2_SURFACES)) LOWER[k.toLowerCase()] = k;
  return { ...M, cs2Surface: n => LOWER[String(n || '').toLowerCase()] || 'default' }; }
// The map file's parts (CS2M: magic, version, header length, header JSON, players grid, nades grid, player surfaces,
// bullets grid offs / vals / surfaces, then the grenade mesh) — the same walk as cs2-map.js / import-cs2-map.mjs.
export function bulletLayer(buf) { const hl = buf.readUInt32LE(8), H = JSON.parse(buf.subarray(12, 12 + hl).toString()), p4 = n => n + (4 - n % 4) % 4, S = H.sizes;
  if (buf.subarray(0, 4).toString() !== 'CS2M' || !S?.bullets) return null;
  let o = 12 + p4(hl); o += S.players[0] * 4 + p4(S.players[1] * 2) + S.nades[0] * 4 + p4(S.nades[1] * 2) + p4(S.surfaces || 0);
  const offs = new Uint32Array(buf.buffer.slice(buf.byteOffset + o, buf.byteOffset + o + S.bullets[0] * 4)), vo = o + S.bullets[0] * 4, vals = new Int16Array(buf.buffer.slice(buf.byteOffset + vo, buf.byteOffset + vo + S.bullets[1] * 2)), so = vo + p4(S.bullets[1] * 2);
  return { H, hl, offs, vals, surfAt: so, surf: Uint8Array.from(buf.subarray(so, so + S.bullets[2])) }; }
// Re-vote: each stretch (line (x, y), z from b to t) takes the real surface with the most triangle area inside its box
// (the line's 8-unit cell, a unit over and under) among the bullets' triangles; none there: its byte stays.
export function revote(L, meshes, labels, cls) { const G = L.H.grid, S = G.step, half = S / 2 + .5, B = 16, tris = [], lab = [];
  meshes.forEach((m, i) => { for (let t = 0, n = m.idx.length / 3; t < n; t++) { const g = labels[i]?.[t] || m.name; if (passBullets(g)) continue; tris.push(m, t); lab.push(g); } });
  // buckets of B units over x, y
  const nb = tris.length / 2, bx0 = G.x0 - S, by0 = G.y0 - S, bc = Math.ceil((G.cols * S + 2 * S) / B) + 1, br = Math.ceil((G.rows * S + 2 * S) / B) + 1, cnt = new Uint32Array(bc * br + 1), lo = new Float32Array(nb * 6);
  for (let k = 0; k < nb; k++) { const m = tris[k * 2], t = tris[k * 2 + 1], P = m.pos; let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let c = 0; c < 3; c++) { const v = m.idx[t * 3 + c] * 3; x0 = Math.min(x0, P[v]); x1 = Math.max(x1, P[v]); y0 = Math.min(y0, P[v + 1]); y1 = Math.max(y1, P[v + 1]); z0 = Math.min(z0, P[v + 2]); z1 = Math.max(z1, P[v + 2]); }
    lo.set([x0, x1, y0, y1, z0, z1], k * 6);
    const c0 = Math.max(0, Math.floor((x0 - bx0) / B)), c1 = Math.min(bc - 1, Math.floor((x1 - bx0) / B)), r0 = Math.max(0, Math.floor((y0 - by0) / B)), r1 = Math.min(br - 1, Math.floor((y1 - by0) / B));
    if (c1 < c0 || r1 < r0) continue; for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) cnt[r * bc + c + 1]++; }
  for (let i = 1; i < cnt.length; i++) cnt[i] += cnt[i - 1];
  const items = new Uint32Array(cnt[cnt.length - 1]), fill = cnt.slice(0, -1);
  for (let k = 0; k < nb; k++) { const x0 = lo[k * 6], x1 = lo[k * 6 + 1], y0 = lo[k * 6 + 2], y1 = lo[k * 6 + 3]; const c0 = Math.max(0, Math.floor((x0 - bx0) / B)), c1 = Math.min(bc - 1, Math.floor((x1 - bx0) / B)), r0 = Math.max(0, Math.floor((y0 - by0) / B)), r1 = Math.min(br - 1, Math.floor((y1 - by0) / B)); if (c1 < c0 || r1 < r0) continue; for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) items[fill[r * bc + c]++] = k; }
  const labIdx = new Map(), labCls = []; const li = lab.map(g => { let i = labIdx.get(g); if (i === undefined) { i = labCls.length; labIdx.set(g, i); labCls.push(cls.idx(g.replace(/^physics_group_/, '').replace(/^(noplayer_|nogrenade_)+/, ''))); } return i; });
  const labDef = labCls.map(c => cls.pens[c] === 'default'), W = new Float64Array(labCls.length), touched = []; const out = L.surf.slice(); let changed = 0, voted = 0; const NS = 6;
  for (let r = 0; r < G.rows; r++) for (let c = 0; c < G.cols; c++) { const cell = r * G.cols + c, a = L.offs[cell], e = L.offs[cell + 1]; if (a === e) continue; const x = G.x0 + c * S, y = G.y0 + r * S;
    const q = Math.floor((x - bx0) / B), w = Math.floor((y - by0) / B); if (q < 0 || w < 0 || q >= bc || w >= br) continue;
    for (let s = a; s < e; s += 2) { const zb = L.vals[s] / 2 - .6, zt = L.vals[s + 1] / 2 + .6, si = s / 2;
      for (let p = cnt[w * bc + q]; p < cnt[w * bc + q + 1]; p++) { const k = items[p]; if (lo[k * 6] > x + half || lo[k * 6 + 1] < x - half || lo[k * 6 + 2] > y + half || lo[k * 6 + 3] < y - half || lo[k * 6 + 4] > zt || lo[k * 6 + 5] < zb) continue;
        // the triangle's area inside the box, by sampling (NS × NS barycentric points)
        const m = tris[k * 2], t = tris[k * 2 + 1], P = m.pos, ia = m.idx[t * 3] * 3, ib = m.idx[t * 3 + 1] * 3, ic = m.idx[t * 3 + 2] * 3; let inside = 0, all = 0;
        for (let u = 0; u < NS; u++) for (let v = 0; v < NS - u; v++) { const fu = (u + .33) / NS, fv = (v + .33) / NS, fw = 1 - fu - fv; all++; const px = P[ia] * fu + P[ib] * fv + P[ic] * fw, py = P[ia + 1] * fu + P[ib + 1] * fv + P[ic + 1] * fw, pz = P[ia + 2] * fu + P[ib + 2] * fv + P[ic + 2] * fw; if (px >= x - half && px <= x + half && py >= y - half && py <= y + half && pz >= zb && pz <= zt) inside++; }
        if (!inside) { // a big face (a floor, a roof) the samples miss: crossed by the cell's own vertical line within the stretch — the importer's solid test (mesh-solids.js) reads stretches off those
          const d = (P[ib] - P[ia]) * (P[ic + 1] - P[ia + 1]) - (P[ib + 1] - P[ia + 1]) * (P[ic] - P[ia]); if (Math.abs(d) < 1e-6) continue;
          const bu = ((P[ib] - x) * (P[ic + 1] - y) - (P[ib + 1] - y) * (P[ic] - x)) / d, bv = ((P[ic] - x) * (P[ia + 1] - y) - (P[ic + 1] - y) * (P[ia] - x)) / d, bw = 1 - bu - bv; if (bu < -1e-6 || bv < -1e-6 || bw < -1e-6) continue;
          const pz = bu * P[ia + 2] + bv * P[ib + 2] + bw * P[ic + 2]; if (pz < zb || pz > zt) continue; const l = li[k]; if (W[l] === 0) touched.push(l); W[l] += S * S; continue; }
        const ux = P[ib] - P[ia], uy = P[ib + 1] - P[ia + 1], uz = P[ib + 2] - P[ia + 2], vx = P[ic] - P[ia], vy = P[ic + 1] - P[ia + 1], vz = P[ic + 2] - P[ia + 2], area = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
        const l = li[k]; if (W[l] === 0) touched.push(l); W[l] += area * inside / all + 1e-6; }
      if (touched.length) { let best = -1, bw = 0; for (const l of touched) { const w = labDef[l] ? W[l] * 1e-6 : W[l]; if (w > bw) { bw = w; best = l; } W[l] = 0; }   /* (CS2's "default" — nodraw backs and undersides — only where nothing real is) */ touched.length = 0; voted++; const nb2 = labCls[best]; if (nb2 !== out[si]) { out[si] = nb2; changed++; } } } }
  return { surf: out, pens: cls.pens, changed, voted, stretches: L.surf.length }; }
// Write the map file with the new bullet surfaces and pens (everything else byte for byte).
export function writeRevoted(buf, L, surf, pens) { const p4 = n => n + (4 - n % 4) % 4, H = { ...L.H, pens }, hb = Buffer.from(JSON.stringify(H)), body = Buffer.from(buf.subarray(12 + p4(L.hl)));
  Buffer.from(surf.buffer, surf.byteOffset, surf.length).copy(body, L.surfAt - (12 + p4(L.hl))); const u32 = v => { const b = Buffer.alloc(4); b.writeUInt32LE(v); return b; };
  return Buffer.concat([Buffer.from('CS2M'), u32(buf.readUInt32LE(4)), u32(hb.length), hb, Buffer.alloc((4 - hb.length % 4) % 4), body]); }

// ── CLI ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const argv = process.argv.slice(2), opt = k => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : null; }, id = argv[0];
  if (!id || id.startsWith('--')) { console.log('usage: node tools/maps/phys-surfaces.mjs <id> [--kv3 <file>] [--stats] [--map <in.bsp> --out <out.bsp>] [--attrs]'); process.exit(1); }
  const H = process.env.CS2_EXTRACT || path.join(os.homedir(), 'CS2-extract'), dir = path.join(H, 'export', id), glb = path.join(dir, 'world_physics_physics.glb');
  if (!existsSync(glb)) { console.log('no ' + glb + ' (tools/maps/cs2-look/export_map.sh ' + id + ' first)'); process.exit(1); }
  const t0 = Date.now(), phys = await readPhys(physLines(id, opt('--kv3'))), names = await hashNames(), meshes = readGlb(glb);
  if (argv.includes('--attrs')) { const A = attrRuns(meshes, phys), f = path.join(dir, ATTR_SIDECAR); writeFileSync(f, JSON.stringify({ v: A.v, meshes: A.meshes }));
    console.log(`${id}: ${A.tagged} triangles carry an attribute that keeps players or grenades out · attrs ${phys.attrs.map(a => a.group + (a.ex.length ? ' ex[' + a.ex + ']' : '')).join(', ')} → ${f}`); process.exit(0); }
  const { labels, matched, total, changed } = labelMeshes(meshes, phys, names);
  console.log(`${id}: ${phys.meshes.length} mesh shapes, ${phys.hashes.length} surfaces · glb ${total} triangles, ${matched} matched (${(100 * matched / Math.max(1, total)).toFixed(1)} %), ${changed} change surface · ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  const moves = new Map(); meshes.forEach((m, i) => labels[i].forEach(g => { if (g && g !== m.name) { const k = m.name + ' → ' + g; moves.set(k, (moves.get(k) || 0) + 1); } }));
  for (const [k, v] of [...moves].sort((a, b) => b[1] - a[1]).slice(0, argv.includes('--stats') ? 40 : 12)) console.log('  ' + String(v).padStart(8) + '  ' + k);
  if (argv.includes('--stats')) process.exit(0);
  const mapIn = opt('--map'), mapOut = opt('--out');
  if (mapIn) { if (!mapOut) { console.log('--map needs --out'); process.exit(1); } const buf = readFileSync(mapIn), L = bulletLayer(buf); if (!L) { console.log(mapIn + ': no bullets layer (an older map file: run the full import)'); process.exit(1); }
    if (L.H.id && L.H.id !== id) { console.log(`${mapIn} is ${L.H.id}, not ${id}`); process.exit(1); }
    const cls = await classer(L.H.pens || []), R = revote(L, meshes, labels, cls), out = writeRevoted(buf, L, R.surf, R.pens); mkdirSync(path.dirname(mapOut), { recursive: true }); writeFileSync(mapOut, out);
    const was = {}, now = {}; L.surf.forEach(v => { const k = (L.H.pens || [])[v] ?? v; was[k] = (was[k] || 0) + 1; }); R.surf.forEach(v => { const k = R.pens[v] ?? v; now[k] = (now[k] || 0) + 1; });
    console.log(`→ ${mapOut}: ${R.changed} of ${R.stretches} bullet stretches re-filed (${R.voted} voted) · pens ${R.pens.join(', ')}\n  before ${JSON.stringify(was)}\n  after  ${JSON.stringify(now)}`); }
  else { const f = path.join(dir, SIDECAR); writeFileSync(f, JSON.stringify(encodeLabels(meshes, labels))); console.log('→ ' + f); }
}
