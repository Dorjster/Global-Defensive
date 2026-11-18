#!/usr/bin/env node
// CS2's third-person clips the agents' animation file (user-assets/agents/cs2_anims.glb, made by
// <cs2 extract>/build/tp_clips.py + agent_anims.py) lacks, added to it from the CS2 install on this computer (1.9.2 ITEM 14):
// each class's ladder climb (animation/anims/world/<class>/_default_<class>/ladder_facing_fast_<class>: rifle, pistol,
// knife → <class>/ladder). Valve's data: local only, never committed (tests/no-valve-data.mjs).
//
// Each clip is exported by Source2Viewer-CLI (glb, with its animation) and appended to cs2_anims.glb exactly as
// agent_anims.py writes its clips: the world-model skeleton's own bone names; root_motion's track left out (the game
// moves the player) and its children's tracks turned by root_motion's Z-up → Y-up turn (the agents' files carry that
// turn one bone down); scale tracks left out; tracks that never change kept as one key; at most 30 keys a second.
// A clip already in the file is replaced. Written as agents/cs2_anims-<sha8>.glb (named by its content: pages cache
// user-assets by name) and models.agentAnims pointed at it; the old file stays (the back-up), the manifest is copied first.
//   node tools/import-cs2-agent-clips.mjs [--cs2 ~/CS2-extract] [--assets user-assets] [--no-install]
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync, copyFileSync, renameSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const EXTRA_CLIPS = Object.freeze(Object.fromEntries(['rifle', 'pistol', 'knife'].map(c => [`${c}/ladder`, `animation/anims/world/${c}/_default_${c}/ladder_facing_fast_${c}.vnmclip_c`])));

// ── GLB in and out ──
export function readGLB(buf) {
  const n = buf.readUInt32LE(12), J = JSON.parse(buf.toString('utf8', 20, 20 + n)), o = 20 + n, L = buf.readUInt32LE(o);
  return { J, bin: buf.subarray(o + 8, o + 8 + L) };
}
export function writeGLB(J, bin) {
  let js = Buffer.from(JSON.stringify(J)); if (js.length % 4) js = Buffer.concat([js, Buffer.alloc(4 - js.length % 4, 0x20)]);
  if (bin.length % 4) bin = Buffer.concat([bin, Buffer.alloc(4 - bin.length % 4)]);
  const h = Buffer.alloc(12); h.writeUInt32LE(0x46546C67, 0); h.writeUInt32LE(2, 4); h.writeUInt32LE(12 + 8 + js.length + 8 + bin.length, 8);
  const c0 = Buffer.alloc(8); c0.writeUInt32LE(js.length, 0); c0.writeUInt32LE(0x4E4F534A, 4); const c1 = Buffer.alloc(8); c1.writeUInt32LE(bin.length, 0); c1.writeUInt32LE(0x004E4942, 4);
  return Buffer.concat([h, c0, js, c1, bin]);
}
const NC = { SCALAR: 1, VEC3: 3, VEC4: 4 };
function floats({ J, bin }, i) {   // an accessor's floats, de-strided → array of tuples
  const a = J.accessors[i], v = J.bufferViews[a.bufferView], k = NC[a.type], st = v.byteStride || k * 4, off = (v.byteOffset || 0) + (a.byteOffset || 0), out = [];
  for (let j = 0; j < a.count; j++) { const t = []; for (let c = 0; c < k; c++) t.push(bin.readFloatLE(off + j * st + c * 4)); out.push(t); } return out;
}
const qmul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const qrot = (q, v) => qmul(qmul(q, [v[0], v[1], v[2], 0]), [-q[0], -q[1], -q[2], q[3]]).slice(0, 3);
const same = (a, b) => a.every((x, i) => Math.abs(x - b[i]) < 1e-4);
// One exported clip glb → { name, channels: [{ node name, path, times, values }] } as agent_anims.py keeps them.
export function clipOf(glb, name) {
  const G = readGLB(glb), { J } = G, an = (J.animations || [])[0]; if (!an) throw Error(name + ': no animation in the export');
  const rm = J.nodes.findIndex(n => n.name === 'root_motion'); if (rm < 0) throw Error(name + ': no root_motion bone');
  const R = J.nodes[rm].rotation || [0, 0, 0, 1], under = new Set(J.nodes[rm].children || []), out = [];
  for (const ch of an.channels) {
    const node = J.nodes[ch.target.node], nn = node?.name, p = ch.target.path; if (!nn || nn === 'root_motion' || p === 'scale') continue;
    const s = an.samplers[ch.sampler]; let t = floats(G, s.input).map(x => x[0]), v = floats(G, s.output); if (v.length !== t.length) continue;
    if (under.has(ch.target.node)) v = v.map(x => p === 'rotation' ? qmul(R, x) : qrot(R, x));
    if (v.every(x => same(x, v[0]))) { t = [0]; v = [v[0]]; }
    else if (t.length > 2) { const dt = (t[t.length - 1] - t[0]) / (t.length - 1), step = Math.max(1, Math.round((1 / 30) / dt)); if (step > 1) { const keep = []; for (let i = 0; i < t.length; i += step) keep.push(i); if ((t.length - 1) % step) keep.push(t.length - 1); t = keep.map(i => t[i]); v = keep.map(i => v[i]); } }
    out.push({ node: nn, path: p, times: t, values: v, interp: s.interpolation || 'LINEAR' });
  }
  return { name, channels: out };
}
// Append (or replace) clips in an animation glb whose nodes carry the same bone names. → the new glb.
export function addClips(glb, clips) {
  const { J, bin } = readGLB(glb), idx = new Map(J.nodes.map((n, i) => [n.name, i])), parts = [bin]; let len = bin.length;
  const put = (vals, k, minmax) => { while (len % 4) { parts.push(Buffer.alloc(1)); len++; } const b = Buffer.alloc(vals.length * k * 4); vals.forEach((x, j) => { for (let c = 0; c < k; c++) b.writeFloatLE(k > 1 ? x[c] : x, (j * k + c) * 4); });
    const view = J.bufferViews.push({ buffer: 0, byteOffset: len, byteLength: b.length }) - 1; parts.push(b); len += b.length;
    const a = { bufferView: view, componentType: 5126, count: vals.length, type: k === 1 ? 'SCALAR' : k === 3 ? 'VEC3' : 'VEC4' }; if (minmax) { a.min = [Math.min(...vals)]; a.max = [Math.max(...vals)]; }
    return J.accessors.push(a) - 1; };
  for (const c of clips) {
    const channels = [], samplers = [];
    for (const ch of c.channels) { const ni = idx.get(ch.node); if (ni === undefined) continue;
      samplers.push({ input: put(ch.times, 1, true), output: put(ch.values, ch.path === 'rotation' ? 4 : 3), interpolation: ch.interp }); channels.push({ sampler: samplers.length - 1, target: { node: ni, path: ch.path } }); }
    if (!channels.length) throw Error(c.name + ': none of its bones are in the animation file');
    const old = J.animations.findIndex(a => a.name === c.name), an = { name: c.name, channels, samplers }; if (old >= 0) J.animations[old] = an; else J.animations.push(an);
  }
  const all = Buffer.concat(parts); J.buffers = [{ byteLength: all.length }]; return writeGLB(J, all);
}

async function main() {
  const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; }, has = k => argv.includes(k);
  const CS2 = path.resolve(opt('--cs2', path.join(os.homedir(), 'CS2-extract'))), ASSETS = path.resolve(opt('--assets', path.join(ROOT, 'user-assets')));
  const VPK = path.join(CS2, 'game', 'game', 'csgo', 'pak01_dir.vpk'), S2V = path.join(CS2, 'tools', 's2v', 'Source2Viewer-CLI'), MAN = path.join(ASSETS, 'manifest.json');
  for (const [what, p] of [['CS2 install (pak01_dir.vpk)', VPK], ['Source2Viewer-CLI', S2V], ['user-assets manifest', MAN]]) if (!existsSync(p)) { console.error(`No ${what} at ${p}`); process.exit(1); }
  const file = JSON.parse(readFileSync(MAN, 'utf8')).models?.agentAnims?.file; if (!file) { console.error('No CS2 agent animations installed (models.agentAnims)'); process.exit(1); }
  const target = path.join(ASSETS, file), work = mkdtempSync(path.join(os.tmpdir(), 'gd-agent-clips-')), clips = [];
  try {
    for (const [name, src] of Object.entries(EXTRA_CLIPS)) { const out = path.join(work, name.replace('/', '__') + '.glb');
      try { execFileSync(S2V, ['-i', VPK, '-f', src, '-o', out, '-d', '--gltf_export_format', 'glb', '--gltf_export_animations'], { stdio: 'ignore' }); } catch (e) { /* (checked below) */ }
      if (!existsSync(out)) { console.warn('  not exported:', src); continue; }
      const c = clipOf(readFileSync(out), name); clips.push(c); console.log(`  ${name}: ${c.channels.length} tracks (${src})`); }
    if (!clips.length) { console.error('No clip exported'); process.exit(1); }
    const glb = addClips(readFileSync(target), clips);
    if (has('--no-install')) { const o = path.join(work, path.basename(target)); writeFileSync(o, glb); console.log('built', o, '(--no-install)'); return; }
    // installed under a new, content-named file (pages cache user-assets by name) and the manifest pointed at it; the old
    // file is left where it was (the back-up) and the manifest copied to manifest.bak-clips-<stamp>.json first
    const stamp = new Date().toISOString().replace(/\D/g, '').slice(0, 12), f = `agents/cs2_anims-${createHash('sha1').update(glb).digest('hex').slice(0, 8)}.glb`;
    copyFileSync(MAN, path.join(ASSETS, `manifest.bak-clips-${stamp}.json`)); if (!existsSync(path.join(ASSETS, f))) writeFileSync(path.join(ASSETS, f), glb);
    const cur = JSON.parse(readFileSync(MAN, 'utf8')); cur.models.agentAnims = { ...cur.models.agentAnims, file: f, extra: Object.keys(EXTRA_CLIPS) };
    writeFileSync(MAN + '.clips-tmp', JSON.stringify(cur, null, 1)); renameSync(MAN + '.clips-tmp', MAN);
    console.log(`installed ${clips.length} clips → ${f} (models.agentAnims; the old ${file} kept)`);
  } finally { rmSync(work, { recursive: true, force: true }); }
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(e => { console.error(e?.stack || e); process.exit(1); });
