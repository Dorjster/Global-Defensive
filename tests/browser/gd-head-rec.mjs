// (1.9.4 AGENTS final) For the LAN e2e tests: every frame a page draws, another player's CS2 head capsule hung on his DRAWN
// head bone against the head capsule the page's own hit test poses for him — built as lab.js shootTargets builds its
// target (the moment, facing, item and crouch his limbs were last animated with: multiplayer.js anD / wAnim / crD; the
// hit flinch as drawn: flT / flI) — and against the same without the flinch (the round 9 way). No playwright import here:
// the test hands its page in.
export const headRecStart = (P, re) => P.evaluate(async re => {
  const THREE = await import('/three.module.js'), H = await import('/gd-hitboxes.js'), FP = await import('/gd-flinch-pose.js'), UA = await import('/user-assets.js');
  globalThis.__hbRaw ??= await UA.userAssets().then(ua => fetch(UA.userAssetURL(ua, ua.models.hitboxes.file)).then(r => r.json())).then(j => j.raw);
  const L = __infra.lab.lan, raw = globalThis.__hbRaw, R = globalThis.__headRec = [], rd = __infra.renderer, r0 = rd.__hr0 ??= rd.render, FB = FP.flinchPoseBuf(), E = new Float64Array(6), A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), PC = new THREE.Vector3(), HU = 2.54 / 16.5, rx = new RegExp(re, 'i');
  rd.render = function (...x) { const out = r0.apply(this, x); if (globalThis.__headRec !== R || x[0] !== __infra.scene || x[1] !== __infra.camera) return out;
    try { const ent = [...L.models.entries()].find(([, m]) => rx.test(m.name || m.pname || '')), m = ent?.[1], a = m?.cs, pl = L.players?.find(p => p.id === ent?.[0]); if (!a?.g || !pl || !m.g.visible || (m.csDd ?? false)) return out;
      const g = __infra.lab.world.operations.game, AN = m.anD || m.an, tg = { an: AN ? { ...AN } : null }, key = String(pl.name || '').trim().toLowerCase().slice(0, 40), rr = g.combat?.d?.round;
      H.bodyFor(g, pl.name, m.wAnim !== undefined ? m.wAnim : pl.pose?.weapon, Number.isFinite(m.pitchD) ? m.pitchD : Number.isFinite(m.ipitch) ? m.ipitch : +pl.pose?.shot?.pitch, tg);
      const on = !!tg.an && Number.isFinite(m.flT) && FP.flinchAt(g.combat?.bl, key, m.flT, m.flI, m.flX, m.flZ, FB) && !(AN?.pl >= 0) && !(AN?.df >= 0), turn = m.g.rotation.y, dk = Number.isFinite(AN?.dk) ? AN.dk : !!(m.crD ?? m.crouch);
      const P = H.hitboxAnimPose(tg.held, dk, tg.side, tg.an, turn), cs = Math.cos(turn), sn = Math.sin(turn), box = raw[tg.side].boxes[0], bone = a.g.getObjectByName(box.bone); if (!P || !bone) return out;
      a.g.updateMatrixWorld(true); A.set(box.a[0] * .0254, box.a[1] * .0254, box.a[2] * .0254).applyMatrix4(bone.matrixWorld); B.set(box.b[0] * .0254, box.b[1] * .0254, box.b[2] * .0254).applyMatrix4(bone.matrixWorld); C.copy(A).add(B).multiplyScalar(.5);
      const cen = fl => { H.capsuleAtFl(P, 0, tg.pitch, fl, Number.isFinite(AN?.yw) ? AN.yw : turn, E); return PC.set(cs * (E[0] + E[3]) / 2 + sn * (E[2] + E[5]) / 2, (E[1] + E[4]) / 2, -sn * (E[0] + E[3]) / 2 + cs * (E[2] + E[5]) / 2).add(m.g.position).distanceTo(C) / HU; };
      R.push({ t: performance.now(), fl: on, err: +cen(on ? FB : null).toFixed(2), noFl: +cen(null).toFixed(2), y: +((C.y - m.g.position.y) / HU).toFixed(2), clip: a.clip || '', rl: AN?.rl >= 0 ? +AN.rl.toFixed(3) : -1, dk: Number.isFinite(AN?.dk) ? +AN.dk.toFixed(3) : -1, pl: AN?.pl >= 0 ? 1 : 0, df: AN?.df >= 0 ? 1 : 0, pc: AN?.pc >= 0 ? +AN.pc.toFixed(3) : -1, dc: AN?.dc >= 0 ? +AN.dc.toFixed(3) : -1, rpc: rr?.pc?.by === key ? 1 : 0, rdc: rr?.dc?.by === key ? 1 : 0 });
    } catch (e) { globalThis.__headRecErr = String(e?.stack || e); } return out; }; }, re);
export const headRecStop = P => P.evaluate(() => { const R = globalThis.__headRec || []; globalThis.__headRec = null; const rd = __infra.renderer; if (rd.__hr0) { rd.render = rd.__hr0; delete rd.__hr0; } return { rows: R, err: globalThis.__headRecErr || null }; });
