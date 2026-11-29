// 1.9.4 doors' looks in the real game (the owner: "cache blue door looks white, fix that also"): on each CS2 map with
// doors that move (Cache, Nuke, Inferno, Overpass — practice, no bots, the CS2 map file and its imported look), the camera
// is put in front of each door, a picture taken, and the door's material read back as drawn: its picture (or none), its
// colour, and the mean of colour × picture (sRGB) — against CS2's (the material's albedo × the entity's rendercolor:
// EXPECT below, from tools/maps door albedos — measured once from the install: gd-plans b16 breakdoors albedo-mean.mjs).
//   GD_E2E_MAPS=cache (optional) GD_MAPS_DIR=<maps> GD_ASSETS_DIR=<assets> node tests/browser/gd-door-looks-shots.mjs <repo-root> <out-dir>
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import { inflateSync } from 'node:zlib'; import { mkdtempSync, mkdirSync, existsSync, writeFileSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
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
// a PNG screenshot's pixels (8-bit RGB / RGBA, not interlaced: what Chrome writes)
function readPng(b) { let o = 8, w = 0, h = 0, type = 0; const idat = [];
  while (o < b.length) { const len = b.readUInt32BE(o), t = b.toString('latin1', o + 4, o + 8), d = b.subarray(o + 8, o + 8 + len); if (t === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); type = d[9]; } else if (t === 'IDAT') idat.push(d); else if (t === 'IEND') break; o += 12 + len; }
  const ch = type === 6 ? 4 : 3, raw = inflateSync(Buffer.concat(idat)), st = w * ch, px = Buffer.alloc(st * h);
  for (let y = 0; y < h; y++) { const f = raw[y * (st + 1)], s = raw.subarray(y * (st + 1) + 1, (y + 1) * (st + 1)), r = px.subarray(y * st, (y + 1) * st), up = y ? px.subarray((y - 1) * st, y * st) : null;
    for (let i = 0; i < st; i++) { const a = i >= ch ? r[i - ch] : 0, u = up ? up[i] : 0, c = up && i >= ch ? up[i - ch] : 0;
      const q = f === 0 ? 0 : f === 1 ? a : f === 2 ? u : f === 3 ? (a + u) >> 1 : (() => { const z = a + u - c, pa = Math.abs(z - a), pb = Math.abs(z - u), pc = Math.abs(z - c); return pa <= pb && pa <= pc ? a : pb <= pc ? u : c; })(); r[i] = (s[i] + q) & 255; } }
  return { w, h, ch, px }; }
// mean sRGB colour and luma of the door's patch and of the wall's either side (rect: the door on the screen)
function screenPatches(img, rect) { if (!rect) return null; const [x0, y0, x1, y1] = rect, W = img.w, H = img.h, cx = W / 2, cy = H / 2;
  const mean = (ax, ay, bx, by, skip) => { const s = [0, 0, 0]; let n = 0; for (let y = Math.max(0, Math.round(ay)); y < Math.min(H, Math.round(by)); y += 2) for (let x = Math.max(0, Math.round(ax)); x < Math.min(W, Math.round(bx)); x += 2) { if (skip && Math.abs(x - cx) < 30 && Math.abs(y - cy) < 30) continue; if (x < 220 && y < 240) continue; const i = (y * W + x) * img.ch; s[0] += img.px[i]; s[1] += img.px[i + 1]; s[2] += img.px[i + 2]; n++; } return n ? s.map(v => Math.round(v / n)) : null; };
  const luma = c => c ? .2126 * c[0] + .7152 * c[1] + .0722 * c[2] : NaN, dw = x1 - x0, dh = y1 - y0, ya = y0 + dh * .15, yb = y0 + dh * .5;
  const door = mean(x0 + dw * .15, ya, x1 - dw * .15, yb, true), L = mean(x0 - 120, ya, x0 - 40, yb, false), R = mean(x1 + 40, ya, x1 + 120, yb, false), walls = [L, R].filter(Boolean);
  const wall = walls.length ? [0, 1, 2].map(k => Math.round(walls.reduce((a, c) => a + c[k], 0) / walls.length)) : null;
  return { rect, door, wall, ratio: wall ? +(luma(door) / Math.max(1, luma(wall))).toFixed(2) : NaN }; }
async function play(MAP) {
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } }); await p.bringToFront(); p.on('pageerror', e => errs.push(MAP + ': ' + e.message));
  await p.addInitScript(() => { localStorage.setItem('infra-name', 'Tester'); localStorage.setItem('infra-face-name', 'Tester'); localStorage.setItem('infra-face', 'smile'); });
  await p.goto(base + '/', { timeout: 120000 }); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 120000 }); await p.waitForTimeout(1000);
  await p.evaluate(() => document.querySelector('[data-start=arena]').click()); await p.waitForTimeout(400);
  await p.selectOption('#ss-ar-kind', 'practice'); await p.selectOption('#ss-ar-map', MAP); await p.selectOption('#ss-ar-bots', '0'); await p.evaluate(() => document.getElementById('ss-ar-solo').click());
  await p.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), null, { timeout: 300000 });
  await p.waitForTimeout(800); await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  await p.evaluate(() => { document.querySelector('#ar-buy [data-act="close"]')?.click(); __infra.lab.campaignUI?.close?.(); __infra.lab.arenaUI?.buy?.(false); __infra.lab.enter(); }); await p.waitForTimeout(2500);
  const doors = await p.evaluate(async id => { const { ARENA_MAPS } = await import('/arena-maps.js'); return ARENA_MAPS[id].movers.map((m, i) => ({ i, e: m.e, kind: m.kind, model: m.model, tint: m.tint, box: m.box, hinge: m.hinge, breaks: !!m.breaks })).filter(m => m.kind === 'rotdoor'); }, MAP);
  check(MAP + ': doors found', doors.length > 0, JSON.stringify(doors.map(d => [d.model, d.tint])));
  for (const d of doors) {
    // (the camera 80 units in front of the door's middle, on the side away from the map's centre less often blocked: both sides tried, the clearer kept)
    const info = await p.evaluate(async ({ d, id }) => { const THREE = await import('/three.module.js'); const { ARENA } = await import('/facility-layout.js'), { ARENA_MAPS, bulletPath, BulletPath } = await import('/arena-maps.js'), U = 2.54 / 16.5, b = d.box, thinX = b[1] - b[0] < b[3] - b[2], mx = (b[0] + b[1]) / 2, mz = (b[2] + b[3]) / 2, my = b[4] + (b[5] - b[4]) * .55;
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
        mats.push({ name: M.name, relit: !!o.userData.relit, picture: !!img, light: vl, color: [c.r, c.g, c.b].map(v => srgb(v / k)), drawn: mean ? mean.map((v, i) => srgb(v * [c.r, c.g, c.b][i] / k)) : [c.r, c.g, c.b].map(v => srgb(v / k)) }); });
      // (the door's rectangle on the screen: its meshes' corners through the camera — the patches below are read there)
      __infra.camera.updateMatrixWorld(); const Bx = new THREE.Box3(); G?.traverse(o => { if (o.isMesh && o.visible) Bx.expandByObject(o); }); let rect = null;
      if (!Bx.isEmpty()) { const xs = [], ys = [], v = new THREE.Vector3(); for (let k = 0; k < 8; k++) { v.set(k & 1 ? Bx.max.x : Bx.min.x, k & 2 ? Bx.max.y : Bx.min.y, k & 4 ? Bx.max.z : Bx.min.z).project(__infra.camera); xs.push((v.x + 1) / 2 * innerWidth); ys.push((1 - v.y) / 2 * innerHeight); }
        rect = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)].map(Math.round); }
      return { mats, cam: [best.ex, best.ez], rect }; }, { d, id: MAP });
    await p.waitForTimeout(900); const shot = path.join(out, MAP + '-door-e' + d.e + '.png'), png = await p.screenshot({ path: shot, type: 'png' });
    // On the screen: the door's brightness against the wall either side of it at the same height (its upper half — the
    // gun is low on the right — less the crosshair). CS2 lights a door as the place it stands in: neither the white glow
    // of no light (Cache's door before: about 8 × its wall) nor black (about 0.1 ×: the first try at the fix).
    const scr = screenPatches(readPng(png), info.rect);
    const want = EXPECT[MAP]?.[d.model], got = info.mats[0]?.drawn, diff = want && got ? Math.max(...want.map((v, i) => Math.abs(v - got[i]))) : Infinity;
    report.push({ map: MAP, e: d.e, model: d.model, tint: d.tint, mats: info.mats, want, shot });
    // (a door's colour as CS2 draws its material: within 28 of 255 a channel — GD's look keeps a smaller copy of the picture)
    check(MAP + ' door e' + d.e + ' (' + d.model + '): its picture and CS2\'s colour (want ≈ ' + (want || []).join(' ') + ')', info.mats.length && info.mats.every(m => m.picture) && diff <= 28, JSON.stringify(info.mats));
    // (its light: baked — never the flat 1.0 an export with no light gives, which drew Cache's door at full light in a dim hall)
    // (a door GD lit from the light round it — Cache's: as bright as its wall; every door: neither glowing white nor black.
    // A door with CS2's own baked light keeps it, however its wall is lit — Nuke's and Inferno's stand darker than theirs.)
    const luma = c => .2126 * c[0] + .7152 * c[1] + .0722 * c[2], relit = info.mats.some(m => m.relit);
    if (MAP === 'cache') check(MAP + ' door e' + d.e + ': the door the export baked no light for is lit from the light round it', relit);
    if (relit) check(MAP + ' door e' + d.e + ' (lit by GD from the light round it): on the screen as bright as the wall round it (door ÷ wall 0.35 … 2.5)', scr && scr.ratio >= .35 && scr.ratio <= 2.5, JSON.stringify(scr));
    check(MAP + ' door e' + d.e + ': on the screen neither white nor black (luma 8 … 160)', scr?.door && luma(scr.door) > 8 && luma(scr.door) < 160, JSON.stringify(scr));
    report[report.length - 1].screen = scr;
    check(MAP + ' door e' + d.e + ': lit by the map\'s baked light where it stands (not the flat 1.0 of no light)', info.mats.every(m => m.light && !m.light.every(v => v >= .999)), JSON.stringify(info.mats.map(m => m.light)));
    // A breakable door hurt (its health in the map state, as a shot leaves it — every page draws the stage from it): CS2's
    // damage models take the whole door's light on the face the camera sees. Overpass's door is sunlit outside and dark
    // inside; its damage models' sunny face once took the dark face's light (gd-door-look.js lightFrom: nearest corner by
    // position only) and went near-black at damage1 (screen 56 → 32). The light of the faces toward the camera, and the
    // door on the screen, at damage1 and damage4 against the whole door's.
    if (d.breaks) { const faceLight = () => p.evaluate(async ({ d }) => { const THREE = await import('/three.module.js'); let G = null; __infra.scene.traverse(o => { if (o.name === 'mover_e' + d.e) G = o; }); const cam = __infra.camera.getWorldPosition(new THREE.Vector3()), v = new THREE.Vector3(), nv = new THREE.Vector3(), NM = new THREE.Matrix3(), s = [0, 0, 0]; let n = 0, stage = G?.userData.doorStage?.() ?? null;
        // (the light over the faces toward the camera, by area: each triangle's mean light × its area — corners alone
        // would weigh a big triangle's few corners as much as a damage model's many small ones)
        const a3 = new THREE.Vector3(), b3 = new THREE.Vector3(), c3 = new THREE.Vector3(); let area = 0;
        G?.traverse(o => { if (!o.isMesh || !o.visible || o.userData.glass) return; const P = o.geometry.attributes.position, N = o.geometry.attributes.normal, C = o.geometry.attributes.color, I = o.geometry.index; if (!P || !N || !C) return; o.updateMatrixWorld(); NM.getNormalMatrix(o.matrixWorld);
          const nT = (I ? I.count : P.count) / 3; for (let t = 0; t < nT; t++) { const ia = I ? I.getX(t * 3) : t * 3, ib = I ? I.getX(t * 3 + 1) : t * 3 + 1, ic = I ? I.getX(t * 3 + 2) : t * 3 + 2;
            a3.fromBufferAttribute(P, ia).applyMatrix4(o.matrixWorld); b3.fromBufferAttribute(P, ib).applyMatrix4(o.matrixWorld); c3.fromBufferAttribute(P, ic).applyMatrix4(o.matrixWorld);
            nv.fromBufferAttribute(N, ia).add(v.fromBufferAttribute(N, ib)).add(v.fromBufferAttribute(N, ic)).applyMatrix3(NM).normalize(); v.copy(a3).add(b3).add(c3).multiplyScalar(1 / 3);
            if (nv.dot(v.sub(cam).negate().normalize()) < .5) continue; const ar = b3.clone().sub(a3).cross(c3.clone().sub(a3)).length() / 2; if (!(ar > 0)) continue;
            for (let c = 0; c < 3; c++) s[c] += ar * (C.getComponent(ia, c) + C.getComponent(ib, c) + C.getComponent(ic, c)) / 3; area += ar; n++; } });
        return { stage, n, light: area ? s.map(x => +(x / area).toFixed(4)) : null }; }, { d });
      const setHp = hp => p.evaluate(({ i, hp }) => { const S = __infra.lab.world.operations.game.combat.mapState ??= { v: 0, broken: {}, doors: {} }; S.hp ??= {}; if (hp == null) delete S.hp[i]; else S.hp[i] = hp; S.v = (S.v || 0) + 1; }, { i: d.i, hp });
      // (from both sides: the camera 80 units in front of each face, if the door is in sight from there)
      const side = sg => p.evaluate(async ({ d, sg }) => { const THREE = await import('/three.module.js'), { ARENA } = await import('/facility-layout.js'), { bulletPath, BulletPath } = await import('/arena-maps.js'), U = 2.54 / 16.5, b = d.box, thinX = b[1] - b[0] < b[3] - b[2], mx = (b[0] + b[1]) / 2, mz = (b[2] + b[3]) / 2, my = b[4] + (b[5] - b[4]) * .55;
        const ex = ARENA.cx + mx + (thinX ? sg * 80 * U : 0), ez = ARENA.cz + mz + (thinX ? 0 : sg * 80 * U), P = bulletPath(__infra.lab.arenaScene.boxes, ex, my, ez, (ARENA.cx + mx - ex) / (80 * U), 0, (ARENA.cz + mz - ez) / (80 * U), 80 * U, 0, new BulletPath());
        if (!(P.stopBox?.mover === d.i || P.crossed.some(c => c.b?.mover === d.i))) return null; __infra.lab.look(ex, ez, ARENA.cx + mx, my, ARENA.cz + mz, my);
        let G = null; __infra.scene.traverse(o => { if (o.name === 'mover_e' + d.e) G = o; }); __infra.camera.updateMatrixWorld(); const Bx = new THREE.Box3(); G?.traverse(o => { if (o.isMesh && o.visible) Bx.expandByObject(o); }); const xs = [], ys = [], v = new THREE.Vector3();
        for (let k = 0; k < 8; k++) { v.set(k & 1 ? Bx.max.x : Bx.min.x, k & 2 ? Bx.max.y : Bx.min.y, k & 4 ? Bx.max.z : Bx.min.z).project(__infra.camera); xs.push((v.x + 1) / 2 * innerWidth); ys.push((1 - v.y) / 2 * innerHeight); }
        return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)].map(Math.round); }, { d, sg });
      const lum = q => q?.light ? .2126 * q.light[0] + .7152 * q.light[1] + .0722 * q.light[2] : NaN, scrLum = c => c ? .2126 * c[0] + .7152 * c[1] + .0722 * c[2] : NaN;
      for (const sg of [1, -1]) { await setHp(null); await p.waitForTimeout(300); const rect = await side(sg); if (!rect) { console.log('  (e' + d.e + ' side ' + sg + ': not in sight from 80 units)'); continue; }
        await p.waitForTimeout(900); const L0 = await faceLight(), png0 = await p.screenshot({ path: path.join(out, MAP + '-door-e' + d.e + '-side' + sg + '-whole.png'), type: 'png' }), s0 = screenPatches(readPng(png0), rect);
        for (const [hp, k] of [[790, 1], [150, 4]]) { await setHp(hp); await p.waitForFunction(({ e, k }) => { let ok = false; __infra.scene.traverse(o => { if (o.name === 'mover_e' + e && o.userData.doorStage?.() === k && o.userData.stageMeshes?.[k]?.length) ok = true; }); return ok; }, { e: d.e, k }, { timeout: 15000 }).catch(() => {}); await p.waitForTimeout(700);
          const Lk = await faceLight(), png2 = await p.screenshot({ path: path.join(out, MAP + '-door-e' + d.e + '-side' + sg + '-damage' + k + '.png'), type: 'png' }), sk = screenPatches(readPng(png2), rect), r = lum(Lk) / lum(L0), rs = scrLum(sk?.door) / scrLum(s0?.door);
          check(MAP + ' door e' + d.e + ' side ' + sg + ' at damage' + k + ': its damage model takes the whole door\'s light on the face seen (light ÷ whole 0.75 … 1.33)', Lk.stage === k && Lk.n > 0 && r >= .75 && r <= 1.33, JSON.stringify({ whole: L0, ['damage' + k]: Lk, ratio: +r.toFixed(2) }));
          if (k === 1) check(MAP + ' door e' + d.e + ' side ' + sg + ' at damage1: on the screen as bright as the whole door (÷ 0.75 … 1.33)', rs >= .75 && rs <= 1.33, JSON.stringify({ whole: s0?.door, damage1: sk?.door, ratio: +rs.toFixed(2) })); } }
      await setHp(null); await p.waitForTimeout(300); } }
  await p.close(); }
try { for (const MAP of ['cache', 'nuke', 'inferno', 'overpass']) { if (ONLY.length && !ONLY.includes(MAP)) continue; if (!existsSync(path.join(MAPS, MAP + '.bsp'))) { console.log('SKIP ' + MAP); continue; } await play(MAP); } }
catch (e) { check('the run itself', false, e.stack); }
check('no page errors', !errs.length, errs.slice(0, 3).join(' | '));
writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 1));
await b.close(); server.kill();
console.log((ok === n ? 'PASS' : 'FAIL') + ': doors\' looks · ' + ok + '/' + n); process.exit(ok === n ? 0 : 1);
