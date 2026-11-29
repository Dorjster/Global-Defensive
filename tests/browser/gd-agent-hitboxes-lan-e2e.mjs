// 1.9.4 AGENTS — the head is shootable to its edge while the other player reloads, ducks and stands up, over LAN (two muted
// browsers on a CS2 map with the imported agents and hit boxes; Practice, no bots, freeze time 0). Darja hosts, Bob joins and
// stands side on in front of her. On Darja's screen, frame by frame while Bob idles, reloads (standing, then crouched) and
// ducks / stands up: the CS2 head capsule hung on Bob's DRAWN head bone (cs2-agents' skeleton as rendered) against the head
// capsule Darja's own hit test poses for him (gd-hitboxes.js, with the state lab.js shootTargets hands weapons.js) — the
// distance between their centres, and of 12 rays from Darja's eye through the drawn head's rim (0.8 of its radius out from
// the centre, all round) how many hit Bob (all) and how many of the upper five hit his head (at the sides and below,
// CS2's neck capsule overlaps the head's and is met first: a neck hit, as in CS2). Then the host's verdict: Darja fires at the drawn head's rim while Bob
// reloads — a head shot on the host. Screenshots: reload-*.jpg, duck-*.jpg. No page errors.
//   GD_ASSETS_DIR=<assets> GD_MAPS_DIR=<maps> node tests/browser/gd-agent-hitboxes-lan-e2e.mjs <repo-root> <out-dir> [map=mirage]
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import { mkdtempSync, mkdirSync, existsSync, writeFileSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root = '.', out = path.join(os.tmpdir(), 'gd-agent-hitboxes-lan-e2e'), ...rest] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const opt = Object.fromEntries(rest.map(a => a.split('='))), MAP = opt.map || 'mirage', KIND = opt.kind || 'practice';
const ASSETS = process.env.GD_ASSETS_DIR || path.join(root, 'user-assets'), MAPS = process.env.GD_MAPS_DIR || path.join(root, 'user-maps');
if (!existsSync(path.join(ASSETS, 'manifest.json')) || !existsSync(path.join(MAPS, MAP + '.bsp'))) { console.log('SKIP: no CS2 agents / map imported on this computer'); process.exit(0); }
const server = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'GDAHB1', HOST_KEY: 'k', GD_ASSETS_DIR: ASSETS, GD_MAPS_DIR: MAPS, CAMPAIGN_SAVE: path.join(mkdtempSync(path.join(os.tmpdir(), 'gahb-')), 's.json') }, stdio: ['ignore', 'pipe', 'pipe'] });
process.on('exit', () => { try { server.kill(); } catch {} });
let serr = ''; server.stderr.on('data', d => { serr += d; });
const base = await new Promise((r, j) => { const t = setTimeout(() => j(Error('no server: ' + serr.slice(-300))), 120000); server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) { clearTimeout(t); r('http://127.0.0.1:' + m[1]); } }); });
const browsers = [], launch = () => chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--mute-audio', '--use-angle=metal', '--autoplay-policy=no-user-gesture-required'] });
let ok = 0, n = 0; const report = { map: MAP, checks: [], series: {} }, check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 400) : '')); report.checks.push({ name, ok: !!c, d: String(d) }); }; const errs = [];
async function open(who) { const bw = await launch(); browsers.push(bw); const ctx = await bw.newContext({ viewport: { width: 1280, height: 800 } }), p = await ctx.newPage(); p.on('pageerror', e => errs.push(who + ': ' + e.message)); p.on('dialog', d => d.accept());
  await p.addInitScript(n => { localStorage.setItem('infra-face', 'smile'); localStorage.setItem('infra-name', n); localStorage.setItem('infra-face-name', n); localStorage.setItem('infra-player-preferences', JSON.stringify({ graphics: 'Medium', gdPreset: 'Medium' })); }, who);
  await p.goto(base + '/', { waitUntil: 'domcontentloaded', timeout: 120000 }); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 120000 }); await p.waitForTimeout(1200); return p; }
const inMatch = p => p.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.arenaScene?.inArena(__infra.camera.position.z), null, { timeout: 300000 });
const settle = async p => { if (await p.evaluate(() => { const e = document.getElementById('start-screen'); return !!e && !e.hidden; })) await p.keyboard.press('Escape'); await p.evaluate(() => { document.querySelector('#ar-buy [data-act="close"]')?.click(); __infra.lab.campaignUI?.close?.(); __infra.lab.arenaUI?.buy?.(false); document.activeElement?.blur?.(); document.getElementById('world')?.focus?.(); __infra.lab.enter?.(); }); };
// On Darja's page: Bob's drawn head capsule (CS2's, hung on his rendered head bone) vs the one her hit test poses for him,
// and 12 rim rays from her eye. The target built as lab.js shootTargets builds it (the same fields, the same bodyFor).
const sample = p => p.evaluate(async () => { const THREE = await import('/three.module.js'), H = await import('/gd-hitboxes.js'), UA = await import('/user-assets.js');
  globalThis.__hbRaw ??= await UA.userAssets().then(ua => fetch(UA.userAssetURL(ua, ua.models.hitboxes.file)).then(r => r.json())).then(j => j.raw);
  const L = __infra.lab.lan, g = __infra.lab.world.operations.game, m = [...L.models.values()].find(m => /bob/i.test(m.name || m.pname || '')), a = m?.cs; if (!a?.g) return { missing: true };
  const id = [...L.models.entries()].find(([, v]) => v === m)[0], pl = L.players?.find(x => x.id === id); if (!pl) return { missing: 'player' };
  const tg = { feet: m.g.position.clone(), crouched: !!(m.crouch ?? pl.pose?.crouched), turn: m.g.rotation.y, an: m.an ? { ...m.an } : null, duck: Number.isFinite(m.an?.dk) ? m.an.dk : undefined };
  H.bodyFor(g, pl.name, pl.pose?.weapon, Number.isFinite(m.ipitch) ? m.ipitch : +pl.pose?.shot?.pitch, tg);
  a.g.updateMatrixWorld(true); const box = __hbRaw[tg.side].boxes[0], bone = a.g.getObjectByName(box.bone) || a.g.getObjectByName(box.bone.replace(/_l$/, '_L').replace(/_r$/, '_R')); if (!bone) return { missing: 'bone' };
  const A = new THREE.Vector3(...box.a.map(v => v * .0254)).applyMatrix4(bone.matrixWorld), B = new THREE.Vector3(...box.b.map(v => v * .0254)).applyMatrix4(bone.matrixWorld), C = A.clone().add(B).multiplyScalar(.5), HU = 2.54 / 16.5, r = box.r * HU;
  // the capsule Darja's hit test has: the pose's head capsule in the body's frame → world (feet, turn)
  const P = H.hitboxAnimPose(tg.held, tg.duck ?? tg.crouched, tg.side, tg.an, tg.turn), cs = Math.cos(tg.turn), sn = Math.sin(tg.turn), w = (x, y, z) => new THREE.Vector3(cs * x + sn * z, y, -sn * x + cs * z).add(tg.feet);
  // (the pitch: the pose's head turned as rayHit turns it — read back through capsuleAt)
  const E = new Float64Array(6); H.capsuleAt(P, 0, tg.pitch, E); const PC = w((E[0] + E[3]) / 2, (E[1] + E[4]) / 2, (E[2] + E[5]) / 2);
  const eye = __infra.camera.position.clone(), d0 = C.clone().sub(eye).normalize(), u = new THREE.Vector3(0, 1, 0).addScaledVector(d0, -d0.y).normalize(), v = new THREE.Vector3().crossVectors(d0, u), O = { zone: null, group: 0, box: -1 }; let head = 0, any = 0;
  for (let k = 0; k < 12; k++) { const t = k / 12 * Math.PI * 2, q = C.clone().addScaledVector(u, Math.cos(t) * r * .8).addScaledVector(v, Math.sin(t) * r * .8), d = q.sub(eye).normalize(); const f = tg.feet;
    const hit = H.rayHit(eye.x, eye.y, eye.z, d.x, d.y, d.z, f.x, f.y, f.z, tg.turn, tg.duck ?? !!tg.crouched, 0, O, tg.held, tg.side, tg.pitch, tg.an); if (hit > 0) { any++; if (O.group === 1 && Math.cos(t) > .1) head++; } }   // (head: the rim's upper part, 5 of the 12 — at the sides and below, CS2's neck capsule overlaps the head's and is met first: a neck hit, as in CS2)
  const bk = m.buf?.at(-1); return { seen: m.seen, bufRs: (m.buf || []).slice(-6).map(e => [e.t, Number.isFinite(e.r) ? e.r : null, e.rw ?? null]), n: pl.pose?.shot?.n, rs: pl.pose?.shot?.rs, wLive: m.wLive, err: PC.distanceTo(C) / HU, head, any, clip: a.clip, dk: m.an?.dk, rl: m.an?.rl, held: tg.held, side: tg.side, rim: [...C.toArray(), r], bufR: bk?.r ?? null, hbOn: H.hitboxesOn(), acts: H.hitboxInfo()?.acts };
});
const missing = {}; const series = async (P, ms, every = 60) => { const rows = [], t0 = Date.now(); while (Date.now() - t0 < ms) { const r = await sample(P); if (r.missing) missing[r.missing] = (missing[r.missing] || 0) + 1; rows.push(r); await P.waitForTimeout(every); } return rows.filter(r => !r.missing); };
const stat = rows => { const w = rows.reduce((b, r) => !b || r.err > b.err ? r : b, null), e = rows.map(r => r.err).sort((x, y) => x - y), p95 = +(e[Math.min(e.length - 1, Math.floor(e.length * .95))] ?? NaN).toFixed(2), h = rows.reduce((s, r) => s + r.head, 0) / Math.max(1, rows.length * 5), y = rows.reduce((s, r) => s + r.any, 0) / Math.max(1, rows.length * 12); return { n: rows.length, median: +(e[e.length >> 1] ?? NaN).toFixed(2), p95, worst: +(e.at(-1) ?? NaN).toFixed(2), rimHead: +(h * 100).toFixed(1), rimAny: +(y * 100).toFixed(1), clips: [...new Set(rows.map(r => r.clip))].join(','), at: w && { dk: w.dk, rl: w.rl, clip: w.clip, seen: w.seen, bufRs: w.bufRs, n: w.n, rs: w.rs, wLive: w.wLive } }; };
// (1.9.4 AGENTS round 5) Respawns as another page draws them: every rendered frame the watched
// player's agent as drawn (renderer.render wrapped) — dead or not, drawn or not, the one-shot clip it plays, and whether its gun is shown. A body back from
// the dead must not play the last life's shot clip with its gun hidden (both arms straight out, empty hands: the verifier
// saw 7 of 16 respawns on Ancient so), on the host's page (Bob) nor on the guest's (Darja).
const recStart = (P, re) => P.evaluate(re => { const L = __infra.lab.lan, R = globalThis.__rec = [], rd = __infra.renderer, r0 = rd.__r0 ??= rd.render;   // (wrapped: the state as drawn — a requestAnimationFrame callback can run before the frame's update and read the frame before)
  rd.render = function (...x) { if (globalThis.__rec === R) { const m = [...L.models.values()].find(m => new RegExp(re, 'i').test(m.name || m.pname || '')), a = m?.cs;
    if (a) { let gun = !!a.gunModel; for (let o = a.gunModel; o && gun; o = o.parent) if (!o.visible) gun = false; R.push({ t: performance.now(), dead: !!(m.csDdDrawn ?? (m.csDeadFn ? m.csDeadFn() : m.csDead)) /* (as the agent was last updated: the death clock read live can turn between the update and the draw) */, vis: !!m.g.visible, clip: a.clip, gun }); } }
    return r0.apply(this, x); }; }, re);
const recStop = P => P.evaluate(() => { const R = globalThis.__rec || []; globalThis.__rec = null; const rd = __infra.renderer; if (rd.__r0) rd.render = rd.__r0; return R; });
// each return to life: the first 0.6 s of drawn frames — how many show an old shot clip ('…/shoot', a swing) or no gun
const backs = R => { const out = []; for (let i = 1; i < R.length; i++) if (R[i - 1].dead && !R[i].dead) { const t0 = R[i].t, w = R.slice(i).filter(r => r.t - t0 < 600 && !r.dead && r.vis);
  out.push({ frames: w.length, oldShot: w.filter(r => /shoot|swing/.test(r.clip || '')).length, noGun: w.filter(r => !r.gun).length, first: w[0] ? { clip: w[0].clip, gun: w[0].gun } : null }); } return out; };
try {
  const D = await open('Darja'), B = await open('Bob');
  await D.evaluate(() => document.querySelector('[data-start=arena]').click()); await D.waitForTimeout(400);
  await D.waitForFunction(([m, k]) => [...document.querySelectorAll('#ss-ar-kind option')].length && (document.getElementById('ss-ar-kind').value = k, document.getElementById('ss-ar-kind').dispatchEvent(new Event('change', { bubbles: true })), [...document.querySelectorAll('#ss-ar-map option')].some(o => o.value === m)), [MAP, KIND], { timeout: 60000, polling: 500 });
  await D.evaluate(([map, kind]) => { for (const [id, v] of [['ss-ar-kind', kind], ['ss-ar-map', map], ['ss-ar-bots', '0']]) { const e = document.getElementById(id); e.value = [...e.options].find(o => o.value === v)?.value ?? [...e.options].find(o => o.value.includes(v))?.value ?? v; e.dispatchEvent(new Event('change', { bubbles: true })); } }, [MAP, KIND]);
  await D.evaluate(() => { const f = document.getElementById('ss-ar-freeze'); if (f) { if (f.tagName === 'SELECT') { const o = [...f.options].find(o => +o.value === 0); if (o) f.value = o.value; } else f.value = '0'; f.dispatchEvent(new Event('change', { bubbles: true })); } });
  await D.evaluate(() => document.getElementById('ss-ar-host').click()); await inMatch(D);
  const code = await D.evaluate(() => __infra.lab.lan.roomCode);
  await B.evaluate(() => document.querySelector('[data-start=join]').click()); await B.waitForSelector('#ss-code'); await B.fill('#ss-jname', 'Bob'); await B.fill('#ss-code', code); await B.evaluate(() => document.getElementById('ss-join').click());
  await inMatch(B); await B.waitForTimeout(3000); for (const P of [D, B]) await settle(P); await D.waitForTimeout(1500);
  for (const P of [B, D]) { await P.evaluate(a => __infra.lab.lan.act({ type: 'arena', action: a }).catch(e => ({ error: e.message })), { type: 'loadout', primary: 'ak', secondary: 'deagle' }); await P.evaluate(() => __infra.lab.pistol.equip('ak')); }
  await D.waitForTimeout(1500);
  const e0 = await D.evaluate(() => { const c = __infra.camera.position; return [c.x, c.y, c.z]; }), bz = e0[2];
  // Bob 12 units from Darja where nothing of the map stands between her eye and his head (the map's own boxes, as a bullet sees them: arena-maps.js bulletPath)
  const spot = await D.evaluate(async ([x0, y0, z0]) => { const { bulletPath, BulletPath } = await import('/arena-maps.js'), bx = __infra.lab.arenaScene?.boxes || [], P = new BulletPath();
    for (const [dx, dz] of [[12, 0], [-12, 0], [0, 12], [0, -12], [8.5, 8.5], [-8.5, 8.5], [8.5, -8.5], [-8.5, -8.5]]) { let clear = true; for (const h of [-1.5, 0, 1]) { const tx = dx, ty = h, tz = dz, L = Math.hypot(tx, ty, tz); if (bulletPath(bx, x0, y0, z0, tx / L, ty / L, tz / L, L + 2, 0, P, false, 36).stop < L + 1) clear = false; } if (clear) return [dx, dz]; }
    return [12, 0]; }, [e0[0], e0[1], e0[2]]);
  report.spot = spot;
  const placeBob = async () => { const x = e0[0] + spot[0], z = bz + spot[1]; const L = Math.hypot(spot[0], spot[1]), fx = spot[1] / L * 9, fz = -spot[0] / L * 9; await B.evaluate(([x, y, z, fx, fz]) => __infra.lab.look(x, z, x + fx, y, z + fz, y), [x, e0[1], z, fx, fz]); await D.evaluate(([x, y, z, ex]) => __infra.lab.look(ex[0], ex[2], x, y, z, ex[1]), [x, e0[1], z, e0]); };   // (Bob looks across Darja's line: side on to her)
  await placeBob(); await D.waitForTimeout(2000); for (let i = 0; i < 60 && (await sample(D)).missing; i++) await D.waitForTimeout(2000);
  const s0 = await sample(D); check('Darja\'s page has CS2\'s hit boxes with the reload / plant clips (acts) and draws Bob as a CS2 agent', s0.hbOn && !!s0.acts?.reload && !s0.missing, JSON.stringify(s0).slice(0, 300));
  // 1. Standing still
  const idle = stat(await series(D, 1500)); report.series.idle = idle;
  check('standing: the head capsule Darja\'s hit test has for Bob sits on his drawn head (centres within 1 HU) and the drawn head\'s rim (0.8 r) is a hit all round, a head shot over its upper part', idle.worst < 1 && idle.rimHead >= 99 && idle.rimAny >= 99, JSON.stringify(idle));
  // 2. Reloading standing (Bob fires a few, then R): sampled through the clip
  const reloadOnce = async (crouch) => { await placeBob(); if (crouch) await B.keyboard.down('ControlLeft'); await D.waitForTimeout(700); for (let i = 0; i < 3; i++) { await B.evaluate(() => __infra.lab.pistol.fire?.()); await B.waitForTimeout(150); }
    await B.waitForTimeout(400); await B.keyboard.press('KeyR'); const rows = await series(D, 2600, 50); if (crouch) await B.keyboard.up('ControlLeft'); return rows; };
  const inClip = r => r.clip && /reload/.test(r.clip) && Number.isFinite(r.rl) && r.rl < 2.3;   // (frames inside the AK's reload clip, 2.43 s: a frame read after it, while a busy page has not re-posed the agent yet, is a frame behind — reported apart)
  const rl = await reloadOnce(false), rlIn = rl.filter(inClip), rlS = stat(rlIn); report.series.reloadAll = stat(rl.filter(r => r.clip && /reload/.test(r.clip))); report.series.reload = rlS;
  await D.screenshot({ path: path.join(out, 'reload-standing.jpg'), type: 'jpeg', quality: 85 });
  check('Bob reloading (standing) on Darja\'s screen: the reload clip is drawn from his pose stream (the reload stamp) and the head capsule follows his drawn head through it (95 % of the frames within 1.5 HU, all within 3 HU: a frame read between two of the page\'s frames can be one frame off at the reload\'s first moments), the rim a head shot', rlIn.length >= 6 && rlS.p95 < 1.5 && rlS.worst < 3 && rlS.rimHead >= 97 && rlS.rimAny >= 97, JSON.stringify(rlS) + ' of ' + rl.length + ' frames · ' + JSON.stringify(rl.find(r => Number.isFinite(r.rl)) || rl[0]).slice(0, 200));
  const crl = await reloadOnce(true), crIn = crl.filter(inClip), crS = stat(crIn); report.series.reloadCrouchedAll = stat(crl.filter(r => r.clip && /reload/.test(r.clip))); report.series.reloadCrouched = crS;
  await D.screenshot({ path: path.join(out, 'reload-crouched.jpg'), type: 'jpeg', quality: 85 });
  check('Bob reloading crouched: the same (CS2\'s crouched reload clip)', crIn.length >= 6 && crS.p95 < 1.5 && crS.worst < 3 && crS.rimHead >= 97 && crS.rimAny >= 97, JSON.stringify(crS));
  // 3. Ducking and standing up: frames while the eye moves
  // (the crouched reload over first: this is the duck alone)
  await placeBob(); await D.waitForTimeout(2500); const duckRows = []; for (let k = 0; k < 4; k++) { await B.keyboard.down('ControlLeft'); duckRows.push(...await series(D, 450, 25)); await B.keyboard.up('ControlLeft'); duckRows.push(...await series(D, 450, 25)); }
  const mid = duckRows.filter(r => r.dk > .05 && r.dk < .95), dS = stat(duckRows), mS = stat(mid); report.series.duck = dS; report.series.duckMid = mS;
  await D.screenshot({ path: path.join(out, 'duck.jpg'), type: 'jpeg', quality: 85 });
  check('Bob ducking and standing up (4 times): the capsules go down and up with his drawn body — 95 % of the frames (the in-between ones too) within 1.5 HU, the rest within 3.5 HU (the duck moves 18 HU in 1/8 s: a frame the agent is not re-posed on, under load, is 2–3 HU behind), the rim a head shot', dS.p95 < 1.5 && dS.worst < 3.5 && dS.rimHead >= 97 && dS.rimAny >= 97 && mid.length >= 3, `all ${JSON.stringify(dS)} · part way down ${JSON.stringify(mS)}`);
  // 4. The host's verdict: Darja fires at the drawn head's rim while Bob reloads.
  const bobUp = () => D.waitForFunction(() => { const L = __infra.lab.lan, m = [...L.models.values()].find(m => /bob/i.test(m.name || m.pname || '')); return !!m?.cs && !(m.csDeadFn ? m.csDeadFn() : m.csDead) && m.g.visible; }, null, { timeout: 20000 }).catch(() => null);
  await recStart(D, 'bob');
  const hostHead = [], retried = []; for (let k = 0, tries = 0; k < 3; k++) { await bobUp(); await B.waitForTimeout(1500); await placeBob(); await D.waitForTimeout(800); for (let i = 0; i < 3; i++) { await B.evaluate(() => __infra.lab.pistol.fire?.()); await B.waitForTimeout(150); } await B.waitForTimeout(300); await B.keyboard.press('KeyR'); await D.waitForTimeout(500 + 250 * k);
    const r = await D.evaluate(async ([k, side]) => { const L = __infra.lab.lan, P = __infra.lab.pistol, c0 = L.combat, s = await (async () => { const m = [...L.models.values()].find(m => /bob/i.test(m.name || m.pname || '')); return m; })(); if (!s?.cs) return { missing: true };
      const THREE = await import('/three.module.js'), raw = globalThis.__hbRaw, a = s.cs; a.g.updateMatrixWorld(true); const box = raw[side].boxes[0], bone = a.g.getObjectByName(box.bone);
      const A = new THREE.Vector3(...box.a.map(v => v * .0254)).applyMatrix4(bone.matrixWorld), B = new THREE.Vector3(...box.b.map(v => v * .0254)).applyMatrix4(bone.matrixWorld), C = A.add(B).multiplyScalar(.5), r = box.r * 2.54 / 16.5, eye = __infra.camera.position, t = [0, .9, -.9][k];   // (the rim's upper part: straight up, then up and to either side — 2.1 rad steps put two of the three below the centre, where CS2's neck capsule is met first)
      const d0 = C.clone().sub(eye).normalize(), u = new THREE.Vector3(0, 1, 0).addScaledVector(d0, -d0.y).normalize(), v = new THREE.Vector3().crossVectors(d0, u), q = C.clone().addScaledVector(u, Math.cos(t) * r * .7).addScaledVector(v, Math.sin(t) * r * .7);
      __infra.lab.look(eye.x, eye.z, q.x, q.y, q.z, eye.y); const clip = a.clip, H = await import('/gd-hitboxes.js'), g = __infra.lab.world.operations.game, id = [...L.models.entries()].find(([, v]) => v === s)[0], pl = L.players?.find(x => x.id === id);
      const tg = { feet: s.g.position.clone(), crouched: !!(s.crouch ?? pl?.pose?.crouched), turn: s.g.rotation.y, an: s.an ? { ...s.an } : null, duck: Number.isFinite(s.an?.dk) ? s.an.dk : undefined }; H.bodyFor(g, pl?.name, pl?.pose?.weapon, Number.isFinite(s.ipitch) ? s.ipitch : +pl?.pose?.shot?.pitch, tg);
      const fw = new THREE.Vector3(0, 0, -1).applyQuaternion(__infra.camera.quaternion), Z = { zone: null, group: 0 }, f = tg.feet, pt = H.rayHit(eye.x, eye.y, eye.z, fw.x, fw.y, fw.z, f.x, f.y, f.z, tg.turn, tg.duck ?? !!tg.crouched, 0, Z, tg.held, tg.side, tg.pitch, tg.an), pred = pt > 0 ? Z.zone : null, predG = pt > 0 ? H.GROUP_NAME[Z.group] : null, gun = P.current?.id;
      let sent = null; return await new Promise(res => { L.combat = x => { sent = x; L.combat = c0; return c0.call(L, x).then(y => { res({ clip, pred, predG, a: x, x: y }); return y; }, e => { res({ clip, pred, predG, a: x, x: { refused: String(e?.message || e) } }); throw e; }); }; if (!P.fire?.()) res({ nofire: gun, clip, pred }); setTimeout(() => res({ timeout: true, sent: !!sent, clip, pred, gun }), 5000); }).finally(() => { L.combat = c0; }); }, [k, s0.side]);   // (the host's reply may take a while on a busy machine: 5 s)
    // (1.9.4 round 8) a shot her page never sent (no hit on its own trace within 5 s: Bob not where she aimed — the placement
    // lost, a stalled page) is set up again, up to twice, and noted; a sent shot always counts as it was judged
    if (r?.timeout && !r.sent && tries < 2) { tries++; retried.push({ k, why: r, at: await D.evaluate(() => { const L = __infra.lab.lan, m = [...L.models.values()].find(m => /bob/i.test(m.name || m.pname || '')), e = __infra.camera.position; return m ? { vis: m.g.visible, d: +m.g.position.distanceTo(e).toFixed(2), dead: !!(m.csDeadFn ? m.csDeadFn() : m.csDead) } : null; }) }); await D.screenshot({ path: path.join(out, `host-shot-${k}-retry${tries}.jpg`), type: 'jpeg', quality: 85 }); k--; await B.waitForTimeout(2500); continue; }
    hostHead.push(r); await D.screenshot({ path: path.join(out, `host-shot-${k}.jpg`), type: 'jpeg', quality: 85 }); await D.waitForTimeout(2500); }
  report.hostRetried = retried; if (retried.length) console.log('host shots set up again:', JSON.stringify(retried).slice(0, 600));
  const zoneOf = r => r?.x?.zone ?? null, sentL = hostHead.filter(r => r?.a), heads = hostHead.filter(r => zoneOf(r) === 'head').length, agree = sentL.filter(r => zoneOf(r) === r?.pred).length, during = hostHead.filter(r => /reload/.test(r?.clip || '')).length;
  check('the host\'s verdict: Darja\'s shots at the drawn head\'s upper rim (0.7 r) while Bob reloads: every hit her page sent is judged by the host in the zone her page predicted, and every one is a head shot', sentL.length >= 2 && agree === sentL.length && heads === sentL.length && during >= 2, `${heads}/${hostHead.length} head, host = shooter ${agree}/${sentL.length} sent, ${during} fired during the drawn reload · ` + JSON.stringify(hostHead.map(r => ({ clip: r?.clip, pred: r?.pred, group: r?.predG, x: JSON.stringify(r?.x ?? r)?.slice(0, 120) }))));
  { await bobUp(); await D.waitForTimeout(1500); const R = await recStop(D), bk = backs(R); report.respawnHost = bk;
    check('Bob back after Darja\'s kills, as her page (the host) draws him: no frame of his first 0.6 s back plays his last life\'s shot clip or hides his gun', bk.length >= 1 && bk.every(b => b.frames > 0 && b.oldShot === 0 && b.noGun === 0), `${bk.length} respawns · ` + JSON.stringify(bk)); }
  // 5. (round 5) The guest's view of a respawn: Darja fires (her shot clip playing) and Bob kills her; on Bob's page, her first frames back.
  { await recStart(B, 'darja'); let kills = 0;
    for (let k = 0; k < 2; k++) { const up = () => B.waitForFunction(() => { const L = __infra.lab.lan, m = [...L.models.values()].find(m => /darja/i.test(m.name || m.pname || '')); return !!m?.cs && !(m.csDeadFn ? m.csDeadFn() : m.csDead) && m.g.visible; }, null, { timeout: 20000 }).catch(() => null);
      await up(); await D.waitForTimeout(1500); await placeBob(); await D.evaluate(() => { const e = __infra.camera.position; __infra.lab.look(e.x, e.z, e.x + .5, e.y + 30, e.z, e.y); }); await D.waitForTimeout(800);   // (Darja fires into the sky)
      for (let i = 0; i < 25; i++) { await D.evaluate(() => __infra.lab.pistol.fire?.());
        const dead = await B.evaluate(async () => { const L = __infra.lab.lan, m = [...L.models.values()].find(m => /darja/i.test(m.name || m.pname || '')), a = m?.cs; if (!a) return false; if (m.csDeadFn ? m.csDeadFn() : m.csDead) return true;
          a.g.updateMatrixWorld(true); const h = a.g.getObjectByName('head_0'); if (!h) return false; const THREE = await import('/three.module.js'), v = new THREE.Vector3(); h.getWorldPosition(v); const e = __infra.camera.position;
          __infra.lab.look(e.x, e.z, v.x, v.y, v.z, e.y); __infra.lab.pistol.fire?.(); return false; });
        if (dead) { kills++; break; } await B.waitForTimeout(120); }
      await B.waitForTimeout(500); }
    await (async () => { for (let i = 0; i < 40; i++) { const R = await B.evaluate(() => globalThis.__rec?.slice(-1)[0] || null); if (R && !R.dead && R.vis) return; await B.waitForTimeout(500); } })(); await B.waitForTimeout(1500);
    const R = await recStop(B), bk = backs(R); report.respawnGuest = { kills, bk };
    check('Darja back after Bob\'s kills while she fired, as his page (a guest) draws her: no frame of her first 0.6 s back plays her last life\'s shot clip or hides her gun', kills >= 1 && bk.length >= 1 && bk.every(b => b.frames > 0 && b.oldShot === 0 && b.noGun === 0), `${kills} kills, ${bk.length} respawns · ` + JSON.stringify(bk)); }
  report.missing = missing; console.log('frames without Bob drawn:', JSON.stringify(missing));
  check('no page errors', !errs.length, errs.slice(0, 3).join(' | '));
} catch (e) { check('ran to the end', false, e.stack); }
finally { writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 1)); for (const b of browsers) await b.close().catch(() => {}); server.kill(); }
console.log(`${ok === n ? 'PASS' : 'FAIL'}: hit boxes as drawn over LAN · ${ok}/${n}`); process.exit(ok === n ? 0 : 1);
