// GD 1.1 b5 maps: the CS2 look's surfaces up close — the decals and overlays lying on walls and floors (site paint,
// signs, carpets, posters: do they sit flush?), places where the world showed gaps, and the flat-looking surfaces — on a
// given assets folder, so the same views can be drawn from the installed look (before) and a rebuilt one (after).
//   node tests/browser/gd-map-surfaces-shots.mjs <repo> <out> <assets dir> <maps dir> [maps=dust2,mirage] [presets=High,Low] [tag=now]
// Each view's camera is set straight into the renderer's camera (the game's own camera code then has no say), at a
// decal found by its material's name (its first triangle: a view down its normal and one grazing it — floating shows as
// a parallax gap grazing), or at a fixed spot (VIEWS below, game units). Writes <out>/<tag>-<preset>-<map>-<view>.jpg and
// <out>/<tag>-report.json: per view what was hit at the screen's centre, and per map the look's stats (triangles, draws,
// texture bytes as uploaded). Gates: the map's look is drawn (baked), no page error.
import { chromium } from 'playwright-core'; import { writeFileSync, mkdirSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root = '.', out = path.join(os.tmpdir(), 'gd-surf'), assetsDir, mapsDir, mapsArg = 'dust2,mirage', presetsArg = 'High,Low', tag = 'now'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const maps = mapsArg.split(','), presets = presetsArg.split(',');
// Decals by material name (the look keeps CS2's names): each one's first island, viewed head-on and grazing.
const DECALS = {
  dust2: [['a-paint', /^bombsite_x_spray/], ['sign', /^hr_dust_overlay_sign_01/], ['wear', /^hr_dust_decal_mudbrick_wear/], ['road', /^hr_dust_decal_road_striping/]],
  mirage: [['a-paint', /^bombsite_line_spray|bombsite/], ['carpet', /carpet|rug/], ['poster', /poster|graffiti|sign/], ['overlay', /decal|overlay/]],
  inferno: [['a-paint', /bombsite/], ['poster', /poster|sign/], ['overlay', /decal|overlay/]],
  nuke: [['a-paint', /nuke_wall_x|bombsite/], ['stripe', /parkingstripe|stripe_interior/], ['panel', /^hr_metal_panel_002/]],
};
// Fixed views (game units: eye, target) — places to check by eye; filled from the auto see-through probe's finds.
const VIEWS = { dust2: [], mirage: [] };
// (env VIEWS_JSON: more fixed views, {map: [{id, eye, to, iso?}]} — the same spots drawn from two assets folders, before / after)
if (process.env.VIEWS_JSON) for (const [m, vs] of Object.entries(JSON.parse(process.env.VIEWS_JSON))) VIEWS[m] = [...(VIEWS[m] || []), ...vs];
const { startRoom } = await import(path.resolve(root) + '/lan/room.mjs');
const room = await startRoom({ port: 0, bind: '127.0.0.1', savePath: path.join(os.tmpdir(), 'gd-surf-' + Date.now() + '.json'), roomCode: 'GDSURF', hostKey: 'k', assetsDir, mapsDir, log: () => {}, error: () => {} });
const base = 'http://127.0.0.1:' + room.port;
const b = await chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: process.env.HEADED !== '1', args: ['--ignore-gpu-blocklist', '--mute-audio', '--use-angle=metal', '--enable-unsafe-swiftshader'] });
let failed = 0; const check = (name, c, d = '') => { if (!c) failed++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 300) : '')); };
const report = {};
try {
  for (const preset of presets) for (const map of maps) {
    const p = await b.newPage({ viewport: { width: 1280, height: 720 } }), errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
    await p.addInitScript(preset => { localStorage.setItem('infra-face', 'smile'); localStorage.setItem('infra-name', 'Surf'); localStorage.setItem('infra-face-name', 'Surf'); localStorage.setItem('infra-player-preferences', JSON.stringify({ graphics: 'High', gdPreset: preset })); for (const k of (globalThis.__NOCUT || [])) globalThis[k] = true; }, preset);
    if (process.env.NOCUT) await p.addInitScript(ks => { for (const k of ks) globalThis[k] = true; }, process.env.NOCUT.split(','));   // (debugging: __noDedupe, __noPropCut, __noModeCut)
    const r = report[preset + '-' + map] = { preset, map, views: {} };
    try {
      await p.goto(base + '/', { timeout: 300000 });   // (GD 1.5 mapfix3: a busy machine — a map build running beside it — loads the page slowly)
      await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 120000 }); await p.waitForTimeout(800);
      await p.evaluate(() => document.querySelector('[data-start=arena]').click()); await p.waitForTimeout(400);
      await p.selectOption('#ss-ar-kind', 'practice'); await p.selectOption('#ss-ar-map', map); await p.selectOption('#ss-ar-bots', '0'); await p.evaluate(() => document.getElementById('ss-ar-solo').click());
      await p.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), null, { timeout: 400000 });
      await p.keyboard.press('Escape').catch(() => {}); await p.evaluate(() => { __infra.lab.campaignUI?.close?.(); __infra.lab.arenaUI?.buy?.(false); __infra.lab.enter?.(); });
      await p.waitForTimeout(1500);
      // The renderer's camera, posed by this test before each draw of it (every pass of the frame uses the same camera).
      r.stats = await p.evaluate(async () => { const I = __infra, R = I.renderer, f = R.render.bind(R);
        R.render = (s, c) => { const o = globalThis.__camPose; if (!(o && c === I.camera)) return f(s, c); c.position.set(...o.eye); c.up.set(0, 1, 0); c.lookAt(...o.to); c.updateMatrixWorld(true);
          if (!o.iso || !globalThis.__mapRoot) return f(s, c);   // (iso: the look alone over magenta — a gap shows as magenta)
          const root = globalThis.__mapRoot, hidden = []; for (let q = root; q && q !== s; q = q.parent) for (const x of q.parent?.children || []) if (x !== q && x.visible) { x.visible = false; hidden.push(x); }
          const bg = s.background; s.background = MAG; try { return f(s, c); } finally { s.background = bg; for (const x of hidden) x.visible = true; } };
        const MAG = new (await import('/three.module.js')).Color(1, 0, 1);
        // (the HUD and menus hidden: the pictures are the world's)
        const st = document.createElement('style'); st.textContent = 'body *:not(canvas):not(:has(canvas)) { visibility: hidden !important; }'; document.head.appendChild(st);
        let root = null; I.scene.traverse(o => { if (!root && o.userData?.baked && o.isGroup) root = o; }); const mr = (await import('/cs2-render.js')).mapRender(__infra.lab.world.operations.game.arena.map); root = mr || root; globalThis.__mapRoot = root;
        let tris = 0, meshes = 0, tex = new Set(); root?.traverse(o => { if (o.isMesh && o.visible) { meshes++; const g = o.geometry, n = g.index ? Math.min(g.index.count, g.drawRange.count) : g.attributes.position.count; tris += n / 3; for (const k of ['map', 'lightMap', 'normalMap']) if (o.material[k]) tex.add(o.material[k]); } });
        let bytes = 0; for (const t of tex) { const im = t.image; if (im?.width) bytes += im.width * im.height * 4 * 1.33; }
        return { baked: !!I.scene.userData.baked, tris: Math.round(tris), meshes, textures: tex.size, texMB: Math.round(bytes / 2 ** 20), nm: root?.userData?.nm || null }; });
      check(`${tag} ${preset} ${map}: CS2 look drawn`, r.stats.baked, JSON.stringify(r.stats));
      // Each decal's first island: its centre and normal (world space), from the look's own meshes.
      const targets = await p.evaluate(async list => { const THREE = await import('/three.module.js'), I = __infra, out = []; const mr = (await import('/cs2-render.js')).mapRender(__infra.lab.world.operations.game.arena.map);
        for (const [name, src, flags] of list) { const re = new RegExp(src, flags); let hit = null;
          mr?.traverse(o => { if (hit || !o.isMesh || !re.test(o.material?.name || '')) return; const g = o.geometry, P = g.attributes.position, I2 = g.index; if (!P || !I2) return;
            o.updateWorldMatrix(true, false); const a = new THREE.Vector3(), b2 = new THREE.Vector3(), c = new THREE.Vector3(), r0 = g.drawRange.start || 0;
            // the island around triangle 0: the triangles sharing a corner position (within 1 cm) — up to 64
            a.fromBufferAttribute(P, I2.getX(r0)).applyMatrix4(o.matrixWorld); b2.fromBufferAttribute(P, I2.getX(r0 + 1)).applyMatrix4(o.matrixWorld); c.fromBufferAttribute(P, I2.getX(r0 + 2)).applyMatrix4(o.matrixWorld);
            const n = new THREE.Vector3().subVectors(b2, a).cross(new THREE.Vector3().subVectors(c, a)).normalize(), ctr = new THREE.Vector3().add(a).add(b2).add(c).multiplyScalar(1 / 3);
            hit = { name, mat: o.material.name, ctr: ctr.toArray(), n: n.toArray(), side: o.material.side }; });
          if (hit) out.push(hit); }
        return out; }, (DECALS[map] || []).map(([n, re]) => [n, re.source, re.flags]));
      r.targets = targets;
      const views = [];
      for (const t of targets) { const [cx, cy, cz] = t.ctr, [nx, ny, nz] = t.n, up = Math.abs(ny) > .7;
        // head-on: 14 units out along the normal (a floor decal: from above at a slant); grazing: along the surface, 25° off it
        const head = up ? [cx + 6, cy + 13 * Math.sign(ny || 1), cz + 6] : [cx + nx * 14, cy + 2, cz + nz * 14];
        const side = up ? [cx + 22, cy + 7 * Math.sign(ny || 1), cz + 4] : [cx + nx * 6 - nz * 13, cy + 1.5, cz + nz * 6 + nx * 13];
        views.push({ id: t.name + '-head', eye: head, to: t.ctr, mat: t.mat }, { id: t.name + '-graze', eye: side, to: t.ctr, mat: t.mat }); }
      for (const v of VIEWS[map] || []) views.push(v);
      if (process.env.PICK_VIEW) { const q = process.env.PICK_VIEW.split(',').map(Number), ndc = (process.env.PICK_NDC || '0,0').split(',').map(Number);   // (debugging: what lies at NDC points of a view, every side)
        r.pickView = await p.evaluate(async ({ q, ndc }) => { const THREE = await import('/three.module.js'), I = __infra, cam = I.camera.clone(); cam.position.set(q[0], q[1], q[2]); cam.lookAt(q[3], q[4], q[5]); cam.updateMatrixWorld(true);
          const root = globalThis.__mapRoot, sides = []; root.traverse(o => { if (o.isMesh) { sides.push([o.material, o.material.side]); o.material.side = THREE.DoubleSide; } });
          const rc = new THREE.Raycaster(), out = []; for (let i = 0; i < ndc.length; i += 2) { rc.setFromCamera(new THREE.Vector2(ndc[i], ndc[i + 1]), cam); out.push(rc.intersectObject(root, true).slice(0, 4).map(h => (h.object.material?.name || '?') + ' d' + h.distance.toFixed(1) + ' n' + (h.face ? h.face.normal.clone().transformDirection(h.object.matrixWorld).toArray().map(x => x.toFixed(2)).join('/') : ''))); }
          for (const [m, sd] of sides) m.side = sd; return out; }, { q, ndc }); console.log('PICKVIEW', JSON.stringify(r.pickView)); }
      // The see-through probe: from points over the map's floor (nav), eye high, four ways looking 35° down, the look alone
      // drawn over magenta (no sky, players or effects) at 192 × 108: magenta in the lower 60% is the void through a gap.
      if (process.env.PROBE !== '0') { r.probe = await p.evaluate(async ({ N, seed }) => { const THREE = await import('/three.module.js'), I = __infra, { ARENA_MAPS } = await import('/arena-maps.js'), { ARENA } = await import('/facility-layout.js');
          const id = I.lab.world.operations.game.arena.map, M = ARENA_MAPS[id], Hm = M.hammer, root = (await import('/cs2-render.js')).mapRender(id); if (!root || !Hm) return null;
          const hidden = []; for (let q = root; q && q !== I.scene; q = q.parent) for (const s of q.parent?.children || []) if (s !== q && s.visible) { s.visible = false; hidden.push(s); }
          const bg = I.scene.background, fog = I.scene.fog; I.scene.background = new THREE.Color(1, 0, 1); I.scene.fog = null;
          const W = 192, H = 108, rt = new THREE.WebGLRenderTarget(W, H), px = new Uint8Array(W * H * 4), cam = new THREE.PerspectiveCamera(I.camera.fov, W / H, .5, 4000), out = [];
          let s = seed; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647; let tried = 0;
          for (let k = 0; k < N * 8 && out.length < N; k++) { const x = (rnd() - .5) * Hm.W, z = (rnd() - .5) * Hm.D, f = M.nav.floorAt(x, z); tried++; if (!Number.isFinite(f)) continue;
            const eye = [ARENA.cx + x, f + 9.7, ARENA.cz + z]; let worst = 0, wd = 0;
            for (let d = 0; d < 4; d++) { const a = d * Math.PI / 2 + .4, to = [eye[0] + Math.cos(a) * 10, eye[1] - 7, eye[2] + Math.sin(a) * 10]; cam.position.set(...eye); cam.lookAt(...to); cam.updateMatrixWorld(true);
              I.renderer.setRenderTarget(rt); I.renderer.render(I.scene, cam); I.renderer.readRenderTargetPixels(rt, 0, 0, W, H, px); let m = 0;
              for (let y = 0; y < Math.floor(H * .6); y++) for (let xx = 0; xx < W; xx++) { const i = (y * W + xx) * 4; if (px[i] > 250 && px[i + 1] < 5 && px[i + 2] > 250) m++; }
              if (m > worst) { worst = m; wd = d; } }
            out.push({ eye, dir: wd, magenta: worst }); }
          I.renderer.setRenderTarget(null); rt.dispose(); I.scene.background = bg; I.scene.fog = fog; for (const s2 of hidden) s2.visible = true;
          return out; }, { N: +(process.env.PROBE_N || 160), seed: 12345 });
        const P = r.probe || [], bad = P.filter(q => q.magenta > 20); r.probeSum = { points: P.length, withGap: bad.length, pixels: P.reduce((a, q) => a + q.magenta, 0) };
        console.log(`${tag} ${preset} ${map}: see-through probe ${JSON.stringify(r.probeSum)}`);
        for (const q of bad.sort((a, b2) => b2.magenta - a.magenta).slice(0, +(process.env.PROBE_SHOTS || 4))) { const a = q.dir * Math.PI / 2 + .4; views.push({ id: `gap-${Math.round(q.eye[0])}_${Math.round(q.eye[2])}`, eye: q.eye, to: [q.eye[0] + Math.cos(a) * 10, q.eye[1] - 7, q.eye[2] + Math.sin(a) * 10], iso: true }, { id: `gap-${Math.round(q.eye[0])}_${Math.round(q.eye[2])}-lit`, eye: q.eye, to: [q.eye[0] + Math.cos(a) * 10, q.eye[1] - 7, q.eye[2] + Math.sin(a) * 10] }); } }
      for (const v of views) {
        await p.evaluate(v => { globalThis.__camPose = { eye: v.eye, to: v.to, iso: !!v.iso }; }, v); await p.waitForTimeout(450);
        const pick = await p.evaluate(async () => { const THREE = await import('/three.module.js'), I = __infra, rc = new THREE.Raycaster(); rc.setFromCamera(new THREE.Vector2(0, 0), I.camera);
          return rc.intersectObjects(I.scene.children, true).filter(h => h.object.visible).slice(0, 4).map(h => ({ d: +h.distance.toFixed(2), mat: [].concat(h.object.material)[0]?.name || '' })); });
        if (v.iso) pick.push({ magentaHits: await p.evaluate(async () => { const THREE = await import('/three.module.js'), I = __infra, R = I.renderer, W = 96, H = 54, rt = new THREE.WebGLRenderTarget(W, H), px = new Uint8Array(W * H * 4), root = globalThis.__mapRoot;
          const hidden = []; for (let q = root; q && q !== I.scene; q = q.parent) for (const x of q.parent?.children || []) if (x !== q && x.visible) { x.visible = false; hidden.push(x); }
          const bg = I.scene.background; I.scene.background = new THREE.Color(1, 0, 1); R.setRenderTarget(rt); R.render(I.scene, I.camera); R.readRenderTargetPixels(rt, 0, 0, W, H, px); R.setRenderTarget(null); I.scene.background = bg; for (const x of hidden) x.visible = true; rt.dispose();
          const rc = new THREE.Raycaster(), out = new Map(); rc.layers.enableAll();
          for (let y = 0; y < H; y += 3) for (let x = 0; x < W; x += 3) { const i = (y * W + x) * 4; if (!(px[i] > 250 && px[i + 1] < 5 && px[i + 2] > 250)) continue; rc.setFromCamera(new THREE.Vector2((x + .5) / W * 2 - 1, (y + .5) / H * 2 - 1), I.camera);
            const h = rc.intersectObject(root, true)[0]; const k = h ? (h.object.material?.name || '?') + (h.object.visible ? '' : '(hidden)') + ' d' + Math.round(h.distance) : 'nothing'; out.set(k, (out.get(k) || 0) + 1); }
          return [...out.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5); }) });
        const f = path.join(out, `${tag}-${preset.replace(/\s+/g, '')}-${map}-${v.id}.jpg`); await p.screenshot({ path: f, type: 'jpeg', quality: 88 }); r.views[v.id] = { eye: v.eye, to: v.to, mat: v.mat, pick };
      }
      await p.evaluate(() => { globalThis.__camPose = null; });
      check(`${tag} ${preset} ${map}: no page error`, !errs.length, errs[0]);
    } catch (e) { check(`${tag} ${preset} ${map}: ran`, false, e.message); }
    await p.close();
  }
} finally { writeFileSync(path.join(out, tag + '-report.json'), JSON.stringify(report, null, 1)); await b.close(); await room.close?.(); }
console.log(failed ? `FAIL: gd-map-surfaces-shots · ${failed}` : 'PASS: gd-map-surfaces-shots'); process.exit(failed ? 1 : 0);
