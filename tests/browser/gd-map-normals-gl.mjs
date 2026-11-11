// GD 1.1 maps Phase 2 in a real WebGL2 context (dist/cs2-render.js CS2_NM): the '-n' programs compile and link (light
// map and vertex light, tinted), and draw what they should — three floor quads under a low sun from +x, one with a flat
// normal map, one with its normals leaning toward the sun, one away: brighter, the same, darker. Then the sun off and the
// directional light map on (its light from +x in the tangent space): the flat quad keeps its light exactly, the one
// leaning to the light gains, the other loses; with the directional map off all three are the same. No user assets.
//   node tests/browser/gd-map-normals-gl.mjs <repo-root> [out-dir]
import { chromium } from 'playwright-core'; import http from 'node:http'; import { readFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs'; import path from 'node:path';
const root = path.resolve(process.argv[2] || '.'), out = process.argv[3]; if (out) mkdirSync(out, { recursive: true });
const page = `<!doctype html><meta charset=utf-8><body><script type=module>
import * as THREE from '/dist/three.module.js'; import * as C from '/dist/cs2-render.js';
const errs = []; const R = new THREE.WebGLRenderer({ antialias: false }); R.debug.onShaderError = (gl, prog, vs, fs) => errs.push(gl.getProgramInfoLog(prog) + ' ' + gl.getShaderInfoLog(fs) + ' ' + gl.getShaderInfoLog(vs));
const tex = (px, w = 4, ch = 1) => { const t = new THREE.DataTexture(new Uint8Array(Array.from({ length: w * w }, () => px).flat()), w, w); t.colorSpace = THREE.NoColorSpace; t.channel = ch; t.needsUpdate = true; return t; };
const quad = (x, color = false) => { const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2); g.translate(x, 0, 0); g.setAttribute('uv1', g.attributes.uv.clone()); if (color) { g.deleteAttribute('uv1'); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(16).fill(.25), 4)); } return g; };
const albedo = tex([255, 255, 255, 255]); albedo.colorSpace = THREE.SRGBColorSpace;
const n = (x, z) => [Math.round((x * .5 + .5) * 255), 128, Math.round((z * .5 + .5) * 255), 230];
const mat = (name, nm) => { const m = new THREE.MeshStandardMaterial({ name, map: albedo, normalMap: nm }); m.normalScale.set(1, -1); return m; };
const G = new THREE.Group(); const add = (x, nm, name = 'floor', color = false) => G.add(new THREE.Mesh(quad(x, color), mat(name, nm)));
add(-1.5, tex(n(0, 1))); add(0, tex(n(.6, .8))); add(1.5, tex(n(-.6, .8)));   // flat · toward +x · away
add(-1.5, tex(n(.6, .8)), 'crate__nolm', true); add(1.5, tex(n(.6, .8)), 'crate__nolm', true); G.children.slice(3).forEach(o => { o.position.z = 3; o.updateMatrix(); });   // (vertex light: compile only)
{ const t = tex(n(0, 1)); for (const [x, c] of [[-1, 0xff0000], [1, 0x00ff00]]) { const m = mat('wall', t); m.color.set(c); const o = new THREE.Mesh(quad(x), m); o.position.z = -3; o.updateMatrix(); G.add(o); } }   // (one material twice, two tints: merged, CS2_TINT — compile only)
const lm = tex([140, 140, 140, 255], 4, 1), dir = tex([Math.round(.95 * 255), 128, 255], 4, 1);
dir.image.data = new Uint8Array(Array.from({ length: 16 }, () => [Math.round(.85 * 255), 128, 255, 255]).flat());
const look = C.__prepareLook('nm-gl', { scene: G }, { tex: lm, mask: null, sun: [.8, .35, 0], color: [1, 1, 1], brightness: 2, scale: 4, dirTex: dir });
const sc = new THREE.Scene(); sc.add(look); const cam = new THREE.OrthographicCamera(-2.5, 2.5, 1, -1, .1, 50); cam.position.set(0, 10, 0); cam.up.set(0, 0, -1); cam.lookAt(0, 0, 0);
const rt = new THREE.WebGLRenderTarget(250, 100); const buf = new Uint8Array(250 * 100 * 4);
const shot = () => { R.setRenderTarget(rt); R.render(sc, cam); R.readRenderTargetPixels(rt, 0, 0, 250, 100, buf); R.setRenderTarget(null); const at = x => { const px = Math.round((x + 2.5) / 5 * 250), py = 50, i = (py * 250 + px) * 4; return buf[i]; }; return [at(-1.5), at(0), at(1.5)]; };
R.compile(sc, cam); C.lookTweak({ dir: 0 }); const sun = shot();
const s0 = C.BAKED.uSun.value.clone(); C.BAKED.uSun.value.setRGB(0, 0, 0); const off = shot(); C.lookTweak({ dir: 1 }); const on = shot(); C.BAKED.uSun.value.copy(s0);
const keys = []; look.traverse(o => { if (o.isMesh) keys.push(o.material.customProgramCacheKey()); });
window.__r = { errs, sun, off, on, keys, programs: R.info.programs.length, nm: look.userData.nm };
</script>`;
const srv = http.createServer((q, s) => { const u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') { s.writeHead(200, { 'content-type': 'text/html' }); return s.end(page); } const f = path.join(root, u); if (!f.startsWith(root) || !existsSync(f)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': f.endsWith('.js') || f.endsWith('.mjs') ? 'text/javascript' : 'application/octet-stream' }); s.end(readFileSync(f)); });
await new Promise(r => srv.listen(0, '127.0.0.1', r)); const port = srv.address().port;
const b = await chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--mute-audio', '--use-angle=metal', '--ignore-gpu-blocklist'] });
let n = 0, bad = 0; const ok = (c, name, d = '') => { n++; if (!c) bad++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + d : '')); };
try {
  const p = await b.newPage(); const logs = []; p.on('console', m => { if (m.type() === 'error') logs.push(m.text()); }); p.on('pageerror', e => logs.push(String(e)));
  await p.goto(`http://127.0.0.1:${port}/`); await p.waitForFunction(() => window.__r || null, null, { timeout: 30000 }).catch(() => {});
  const r = await p.evaluate(() => window.__r || null); if (out) writeFileSync(path.join(out, 'gd-map-normals-gl.json'), JSON.stringify({ r, logs }, null, 1));
  ok(r && !r.errs.length && !logs.some(l => /Shader Error|WebGLProgram/.test(l)), 'the CS2_NM programs compile and link (WebGL2)', r ? (r.errs[0] || logs[0] || '').slice(0, 300) : (logs[0] || 'no result'));
  if (r) {
    ok(r.nm.on && r.keys.includes('cs2-baked-lm-n') && r.keys.includes('cs2-baked-vl-n') && r.keys.includes('cs2-baked-lm-n-t') && r.programs >= 3, 'light-map, tinted and vertex-light materials on the -n programs', [...new Set(r.keys)].join(' ') + ' · ' + r.programs + ' programs');
    const [fl, to, aw] = r.sun; ok(to > fl + 4 && aw < fl - 4, 'the sun on the normal map: leaning toward it brighter, away darker', r.sun.join(' '));
    ok(Math.abs(r.off[0] - r.off[1]) <= 1 && Math.abs(r.off[1] - r.off[2]) <= 1, 'the directional map off: the bounce light the same on all three', r.off.join(' '));
    ok(Math.abs(r.on[0] - r.off[0]) <= 1 && r.on[1] > r.off[1] + 2 && r.on[2] < r.off[2] - 2, 'on: the flat texel keeps its light exactly, the bump toward the light gains, away loses', r.on.join(' '));
  }
} finally { await b.close(); srv.close(); }
console.log(bad ? `FAIL: gd-map-normals-gl · ${bad} of ${n}` : `PASS: gd-map-normals-gl · ${n} checks`); if (bad) process.exit(1);
