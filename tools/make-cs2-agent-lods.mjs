#!/usr/bin/env node
// Levels of detail for the imported CS2 agents (1.9.2 ITEM 14: "agent textures: CS2 PBR materials and LODs (3 levels)").
// CS2 ships its agents with ONE level (the vmdl's model_lod_count = 0, m_lodGroupSwitchDistances empty: ctm_sas has only
// its LOD0, thirdperson_body 13 504 triangles), so GD makes two more itself [GD]: LOD1 at LOD_RATIOS[0] of each part's
// triangles, LOD2 at LOD_RATIOS[1], by quadric half-edge collapse (cs2-agent-lods/simplify.mjs: borders, UV seams and
// material borders never move; no triangle turns over; joints that different bones drive keep their shape). A level is
// only a new index list over the same vertices (written into the agent's glb as extra accessors, mesh.extras.gdLods), so
// it shares every vertex buffer and costs no texture or skin memory; cs2-agents.js swaps the index by distance
// (gd-anim-lod.js agentLodOf). The agents' PBR pictures (base colour, normal, ORM: tools/upgrade-cs2-agent-textures.mjs)
// are untouched. Written as agents/<name>-<sha8>.glb (named by content: pages cache user-assets by name) and
// models.agents[side].file pointed at it; the old file stays (the back-up), the manifest is copied first.
//   node tools/make-cs2-agent-lods.mjs [--assets user-assets] [--no-install]
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync, copyFileSync, renameSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readGLB, writeGLB } from './import-cs2-agent-clips.mjs';
import { simplify } from './cs2-agent-lods/simplify.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const LOD_RATIOS = Object.freeze([.5, .2]);
const CT = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array, 5121: Uint8Array }, NC = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
function read(G, i) { const a = G.J.accessors[i], v = G.J.bufferViews[a.bufferView], T = CT[a.componentType], c = NC[a.type], es = T.BYTES_PER_ELEMENT * c, st = v.byteStride || es, off = (v.byteOffset || 0) + (a.byteOffset || 0), out = new T(a.count * c);
  for (let k = 0; k < a.count; k++) { const b = G.bin.subarray(off + k * st, off + k * st + es); out.set(new T(b.buffer.slice(b.byteOffset, b.byteOffset + es)), k * c); }
  if (a.normalized) { const f = new Float32Array(out.length), m = { 5121: 255, 5123: 65535 }[a.componentType]; for (let k = 0; k < out.length; k++) f[k] = out[k] / m; return f; } return out; }
// The glb with LOD index lists added to every primitive of every mesh. → { glb, report: [{ mesh, prim, tris: [lod0, lod1, lod2], error }] }
export function addLods(buf, ratios = LOD_RATIOS) {
  const G = readGLB(buf), { J } = G, parts = [G.bin]; let len = G.bin.length; const report = [];
  const put = (idx, nv) => { while (len % 4) { parts.push(Buffer.alloc(1)); len++; } const T = nv < 65536 ? Uint16Array : Uint32Array, arr = T.from(idx), b = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength);
    const view = J.bufferViews.push({ buffer: 0, byteOffset: len, byteLength: b.length, target: 34963 }) - 1; parts.push(b); len += b.length;
    return J.accessors.push({ bufferView: view, componentType: T === Uint16Array ? 5123 : 5125, count: arr.length, type: 'SCALAR' }) - 1; };
  J.meshes.forEach((m, mi) => { const lods = [];
    m.primitives.forEach((p, pi) => { if (p.indices === undefined || p.attributes.POSITION === undefined) { lods.push(null); return; }
      const pos = read(G, p.attributes.POSITION), idx = read(G, p.indices), nv = pos.length / 3, joints = p.attributes.JOINTS_0 !== undefined ? read(G, p.attributes.JOINTS_0) : null, weights = p.attributes.WEIGHTS_0 !== undefined ? read(G, p.attributes.WEIGHTS_0) : null;
      let lo = Infinity, hi = -Infinity; for (let k = 1; k < pos.length; k += 3) { lo = Math.min(lo, pos[k]); hi = Math.max(hi, pos[k]); } const size = Math.max(1e-6, hi - lo);
      const tris0 = idx.length / 3, accs = [], tris = [tris0]; let err = 0, src = { pos, idx, joints, weights, skinCost: (size * .01) ** 2 * 4 };
      for (const r of ratios) { const s = simplify(src, Math.max(12, Math.round(tris0 * r))); accs.push(put(s.idx, nv)); tris.push(s.tris); err = Math.max(err, s.error); src = { ...src, idx: s.idx }; }
      lods.push(accs); report.push({ mesh: m.name, prim: pi, tris, error: err }); });
    m.extras = { ...(m.extras || {}), gdLods: { ratios: [...ratios], prims: lods } }; });
  const bin = Buffer.concat(parts); J.buffers = [{ byteLength: bin.length }];
  return { glb: writeGLB(J, bin), report };
}
async function main() {
  const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; }, has = k => argv.includes(k);
  const ASSETS = path.resolve(opt('--assets', path.join(ROOT, 'user-assets'))), MAN = path.join(ASSETS, 'manifest.json');
  if (!existsSync(MAN)) { console.error('No user-assets manifest at ' + MAN); process.exit(1); }
  const man = JSON.parse(readFileSync(MAN, 'utf8')), put = {};
  for (const side of ['ct', 't']) { const e = man.models?.agents?.[side]; if (!e?.file) continue; const src = path.join(ASSETS, e.file), buf = readFileSync(src);
    if (readGLB(buf).J.meshes.every(m => m.extras?.gdLods)) { console.log(`  ${side}: ${e.file} already has its levels`); continue; }
    const t0 = Date.now(), { glb, report } = addLods(buf);
    for (const r of report) console.log(`  ${side} ${r.mesh.split('.').pop()} #${r.prim}: ${r.tris.join(' → ')} triangles (largest error ${Math.sqrt(r.error).toFixed(4)} m)`);
    const f = `agents/${path.basename(e.file, '.glb').replace(/-[0-9a-f]{8}$/, '')}-${createHash('sha1').update(glb).digest('hex').slice(0, 8)}.glb`;
    console.log(`  ${side}: ${(buf.length / 1048576).toFixed(1)} → ${(glb.length / 1048576).toFixed(1)} MB in ${Date.now() - t0} ms → ${f}`);
    if (!has('--no-install')) { if (!existsSync(path.join(ASSETS, f))) writeFileSync(path.join(ASSETS, f), glb); put[side] = f; } }
  if (!Object.keys(put).length) return;
  const stamp = new Date().toISOString().replace(/\D/g, '').slice(0, 12); copyFileSync(MAN, path.join(ASSETS, `manifest.bak-lods-${stamp}.json`));
  const cur = JSON.parse(readFileSync(MAN, 'utf8')); for (const [side, f] of Object.entries(put)) cur.models.agents[side] = { ...cur.models.agents[side], file: f, lods: [...LOD_RATIOS] };
  writeFileSync(MAN + '.lods-tmp', JSON.stringify(cur, null, 1)); renameSync(MAN + '.lods-tmp', MAN); console.log('installed → models.agents (' + Object.keys(put).join(', ') + ')');
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(e => { console.error(e?.stack || e); process.exit(1); });
