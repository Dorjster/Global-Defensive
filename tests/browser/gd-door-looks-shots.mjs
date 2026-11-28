// 1.9.4 doors' looks in the real game (the owner: "cache blue door looks white, fix that also"): on each CS2 map with
// doors that move (Cache, Nuke, Inferno, Overpass — practice, no bots, the CS2 map file and its imported look), the camera
// is put in front of each door, a picture taken, and the door's material read back as drawn: its picture (or none), its
// colour, and the mean of colour × picture (sRGB) — against CS2's (the material's albedo × the entity's rendercolor:
// EXPECT below, from tools/maps door albedos — measured once from the install: gd-plans b16 breakdoors albedo-mean.mjs).
//   GD_E2E_MAPS=cache (optional) GD_MAPS_DIR=<maps> GD_ASSETS_DIR=<assets> node tests/browser/gd-door-looks-shots.mjs <repo-root> <out-dir>
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import { mkdtempSync, mkdirSync, existsSync, writeFileSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root = '.', out = path.join(os.tmpdir(), 'gd-door-looks')] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const MAPS = process.env.GD_MAPS_DIR || path.join(root, 'user-maps'), ONLY = (process.env.GD_E2E_MAPS || '').split(',').filter(Boolean);
// CS2's door colours (sRGB, the albedo's mean × the tint, linear): [map, model, expected, tolerance per channel]
const EXPECT = { cache: { ch2_door_001: [78, 127, 151] }, nuke: { metal_door_001_br: [204, 136, 28] }, inferno: { break_wooden_door_01: [108, 47, 47] }, overpass: { metal_door_112: [100, 115, 79] } };
if (!existsSync(path.join(MAPS, 'nuke.bsp'))) { console.log('SKIP: no map files in ' + MAPS); process.exit(0); }
const server = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'GDDL01', HOST_KEY: 'k', GD_MAPS_DIR: MAPS, CAMPAIGN_SAVE: path.join(mkdtempSync(path.join(os.tmpdir(), 'gddl-')), 's.json') }, stdio: ['ignore', 'pipe', 'pipe'] });
process.on('exit', () => { try { server.kill(); } catch {} });
let serr = ''; server.stderr.on('data', d => { serr += d; });
const base = await new Promise((r, j) => { const t = setTimeout(() => j(Error('no server: ' + serr.slice(-300))), 120000); server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) { clearTimeout(t); r('http://127.0.0.1:' + m[1]); } }); });
const b = await chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--mute-audio', '--use-angle=metal'] });
const errs = [], report = []; let ok = 0, n = 0;
const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 400) : '')); };
async function play(MAP) {
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } }); await p.bringToFront(); p.on('pageerror', e => errs.push(MAP + ': ' + e.message));
  await p.addInitScript(() => { localStorage.setItem('infra-name', 'Tester'); localStorage.setItem('infra-face-name', 'Tester'); localStorage.setItem('infra-face', 'smile'); });
  await p.goto(base + '/', { timeout: 120000 }); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 120000 }); await p.waitForTimeout(1000);
  await p.evaluate(() => document.querySelector('[data-start=arena]').click()); await p.waitForTimeout(400);
  await p.selectOption('#ss-ar-kind', 'practice'); await p.selectOption('#ss-ar-map', MAP); await p.selectOption('#ss-ar-bots', '0'); await p.evaluate(() => document.getElementById('ss-ar-solo').click());
  await p.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), null, { timeout: 300000 });
  await p.waitForTimeout(800); await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  await p.evaluate(() => { document.querySelector('#ar-buy [data-act="close"]')?.click(); __infra.lab.campaignUI?.close?.(); __infra.lab.arenaUI?.buy?.(false); __infra.lab.enter(); }); await p.waitForTimeout(2500);
  const doors = await p.evaluate(async id => { const { ARENA_MAPS } = await import('/arena-maps.js'); return ARENA_MAPS[id].movers.map((m, i) => ({ i, e: m.e, kind: m.kind, model: m.model, tint: m.tint, box: m.box, hinge: m.hinge })).filter(m => m.kind === 'rotdoor'); }, MAP);
  check(MAP + ': doors found', doors.length > 0, JSON.stringify(doors.map(d => [d.model, d.tint])));
  for (const d of doors) {
    // (the camera 80 units in front of the door's middle, on the side away from the map's centre less often blocked: both sides tried, the clearer kept)
    const info = await p.evaluate(async ({ d, id }) => { const { ARENA } = await import('/facility-layout.js'), { ARENA_MAPS, bulletPath, BulletPath } = await import('/arena-maps.js'), U = 2.54 / 16.5, b = d.box, thinX = b[1] - b[0] < b[3] - b[2], mx = (b[0] + b[1]) / 2, mz = (b[2] + b[3]) / 2, my = b[4] + (b[5] - b[4]) * .55;
      const B = __infra.lab.arenaScene.boxes; let best = null; for (const s of [1, -1]) { const ex = ARENA.cx + mx + (thinX ? s * 80 * U : 0), ez = ARENA.cz + mz + (thinX ? 0 : s * 80 * U), P = bulletPath(B, ex, my, ez, (ARENA.cx + mx - ex) / (80 * U), 0, (ARENA.cz + mz - ez) / (80 * U), 80 * U, 0, new BulletPath()); const clear = P.stopBox?.mover === d.i || P.crossed.some(c => c.b?.mover === d.i) ? P.stop : 0; if (!best || clear > best.clear) best = { ex, ez, clear }; }
      __infra.lab.look(best.ex, best.ez, ARENA.cx + mx, my, ARENA.cz + mz, my - 64 * U + 64 * U);
      // the door's meshes as drawn (cs2-render.js: mover_e<entity>): picture, colour, mean of colour × picture (sRGB)
      let G = null; __infra.scene.traverse(o => { if (o.name === 'mover_e' + d.e) G = o; }); const mats = [];
      G?.traverse(o => { if (!o.isMesh || !o.visible || o.userData.glass) return; const M = o.material, c = M.color, img = M.map?.image; let mean = null;
        // (the picture's own colours as the material samples them — through WebGL, not a 2D canvas: a canvas keeps colours
        // premultiplied by alpha, and Nuke's door picture carries a mask in its alpha (0 over 79 % of it) that the opaque
        // material never uses — a canvas read it as less than half its brightness)
        if (img) { const gl = document.createElement('canvas').getContext('webgl2'), t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
          const w = img.width, h = img.height, px = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); gl.getExtension('WEBGL_lose_context')?.loseContext();
          const lin = v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }, s = [0, 0, 0]; let nn = 0; for (let i = 0; i < px.length; i += 16) { for (let k = 0; k < 3; k++) s[k] += lin(px[i + k]); nn++; } mean = s.map(v => v / nn); }
        const srgb = v => Math.round(255 * (v <= .0031308 ? v * 12.92 : 1.055 * Math.max(0, v) ** (1 / 2.4) - .055)), k = M.userData.litK || 1;
        const ca = o.geometry.attributes.color, vl = ca?.itemSize === 4 ? (() => { const s = [0, 0, 0]; for (let i = 0; i < ca.count; i++) for (let c = 0; c < 3; c++) s[c] += ca.getComponent(i, c); return s.map(v => +(v / ca.count).toFixed(3)); })() : null;
        mats.push({ name: M.name, picture: !!img, light: vl, color: [c.r, c.g, c.b].map(v => srgb(v / k)), drawn: mean ? mean.map((v, i) => srgb(v * [c.r, c.g, c.b][i] / k)) : [c.r, c.g, c.b].map(v => srgb(v / k)) }); });
      return { mats, cam: [best.ex, best.ez] }; }, { d, id: MAP });
    await p.waitForTimeout(900); const shot = path.join(out, MAP + '-door-e' + d.e + '.jpg'); await p.screenshot({ path: shot, type: 'jpeg', quality: 85 });
    const want = EXPECT[MAP]?.[d.model], got = info.mats[0]?.drawn, diff = want && got ? Math.max(...want.map((v, i) => Math.abs(v - got[i]))) : Infinity;
    report.push({ map: MAP, e: d.e, model: d.model, tint: d.tint, mats: info.mats, want, shot });
    // (a door's colour as CS2 draws its material: within 28 of 255 a channel — GD's look keeps a smaller copy of the picture)
    check(MAP + ' door e' + d.e + ' (' + d.model + '): its picture and CS2\'s colour (want ≈ ' + (want || []).join(' ') + ')', info.mats.length && info.mats.every(m => m.picture) && diff <= 28, JSON.stringify(info.mats));
    // (its light: baked — never the flat 1.0 an export with no light gives, which drew Cache's door at full light in a dim hall)
    check(MAP + ' door e' + d.e + ': lit by the map\'s baked light where it stands (not the flat 1.0 of no light)', info.mats.every(m => m.light && !m.light.every(v => v >= .999)), JSON.stringify(info.mats.map(m => m.light))); }
  await p.close(); }
try { for (const MAP of ['cache', 'nuke', 'inferno', 'overpass']) { if (ONLY.length && !ONLY.includes(MAP)) continue; if (!existsSync(path.join(MAPS, MAP + '.bsp'))) { console.log('SKIP ' + MAP); continue; } await play(MAP); } }
catch (e) { check('the run itself', false, e.stack); }
check('no page errors', !errs.length, errs.slice(0, 3).join(' | '));
writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 1));
await b.close(); server.kill();
console.log((ok === n ? 'PASS' : 'FAIL') + ': doors\' looks · ' + ok + '/' + n); process.exit(ok === n ? 0 : 1);
