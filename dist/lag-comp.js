// Lag compensation (as Counter-Strike's): a shot is judged where the shooter saw the target, not where the host has it
// by the time the hit arrives. The host keeps every player's poses for a second, stamped on the clock each one is
// played back on (a player's own capture clock, bots the host's: multiplayer.js plays them back the same way); a hit
// names the moment of the target it saw (`seen`, on that clock) and the shooter's own moment (`ct`), and range, walls
// and knife reach are checked between those two poses (combat-logic.js) — never further back than MAX_UNLAG behind the
// newest pose, so an old or forged moment buys nothing.
import { animBetween, reloadStep, sinceStamp, duckOf, oneStep, airStep, airAt, DRAWN_MS } from './gd-agent-anim.js';
export const MAX_UNLAG = 400, KEEP_MS = 1000, VEL_MS = 150, AS_MS = DRAWN_MS;   // (AS_MS: the oldest drawn limbs a page shows — gd-agent-anim DRAWN_MS, the same number multiplayer.js forces an animation at)
// (1.9.4 AGENTS) With the animation state: how far ducked (dk, from the eye's height then) and how far into a reload
// (rl, seconds: the newer pose's reload stamp) — the hit capsules pose both as the body is drawn (gd-hitboxes.js).
// (round 2) and how far into a draw (dr) and a shot clip (sh): the newer pose's stamps, as multiplayer.js place draws them.
const onGround = q => q.m === undefined || (q.m & 8) !== 0;   // (gd-step-state.js MV.ground; no mover bits — an older page: as on the ground)
const feetOf = q => Number.isFinite(q.ey) ? q.y - q.ey : q.y;   // (the feet's height: the eye less its height over them — a duck on the ground moves the eye, not the feet)
const acts = (an, ey, b, t, q = b) => { an.dk = duckOf(ey); an.rl = sinceStamp(b.rl, t); an.dr = sinceStamp(b.dw, t); an.sh = sinceStamp(b.sh, t); an.pl = NaN; an.df = NaN; an.th = NaN; an.pc = NaN; an.pt = NaN; an.dc = NaN; an.dt = NaN; an.yw = NaN; an.fl = null; return airAt(an, q, t); };   // (final: every key a state has — the let-go fades, the drawn facing (yw: rewound sets it from `as`), the flinch (traceShot))   // (round 8: q — the pose whose mover bits are drawn, the nearer: its take-off / landing stamps, gd-agent-anim airAt)
export function createPoseHistory() {
  const by = new Map();
  return {
    record(id, s, pose) {
      if (!Number.isFinite(s) || !pose) return; let h = by.get(id); if (!h) by.set(id, h = []);
      const last = h[h.length - 1]; if (last && s <= last.s) { if (s < last.s - 5000) h.length = 0; else return; }   // a restarted clock (reload): start over
      const dn = pose.dn === 1; if (!dn && h.dn) { h.rk = {}; h.ok = {}; } h.dn = dn;   // (1.9.4 AGENTS round 6: the first pose of a new life — after poses the host marked down, dn — starts nothing of the last life: no reload, draw or shot clip, as every page draws it, multiplayer.js)
      const rl = reloadStep(h.rk ??= {}, s, pose.shot, pose.weapon), ok = h.ok ??= {}; oneStep(ok, s, pose.shot, pose.weapon); const as = airStep(h.as ??= {}, s, pose.mv);   // (round 8: the jump's take-off and landing, as every page draws them)   // (1.9.4 AGENTS: the reload under way then — its start, on this clock; round 2: the draw's and the shot clip's)
      h.push({ s, rl, dw: ok.dw, sh: ok.sh, ja: as.ja, ld: as.ld, dn: dn || undefined, x: pose.x, y: pose.y, z: pose.z, yaw: pose.yaw, crouched: !!pose.crouched, ey: Number.isFinite(pose.ey) ? pose.ey : undefined,   // (ey: the eye over the feet — a crouch then is a crouch at that moment, not now)
        p: Number.isFinite(pose.shot?.pitch) ? pose.shot.pitch : undefined, w: typeof pose.weapon === 'string' ? pose.weapon : undefined,
        ga: Array.isArray(pose.ga) ? pose.ga : undefined, m: Number.isInteger(pose.mv) ? pose.mv : undefined });   // (1.9.2 ITEM 14: the animation state and mover bits then — the hit capsules posed as the body was drawn, gd-hitboxes.js)   // (v53 AGENTS, Global Defensive: the look's pitch and the item in hand then — the body's hit capsules bend and hold as drawn at that moment, gd-hitboxes.js)
      while (h.length > 2 && s - h[0].s > KEEP_MS) h.shift();
    },
    // The pose at moment s (between the two poses around it), clamped to [newest − maxBack, newest]; null: none kept.
    at(id, s, maxBack = MAX_UNLAG) {
      const h = by.get(id); if (!h?.length) return null; const last = h[h.length - 1];
      const t = Number.isFinite(s) ? Math.max(last.s - maxBack, Math.min(last.s, s)) : last.s;
      // (lead: how far s is past the newest pose, ms — a hit sent at its trigger usually beats that moment's pose to the host;
      // ya/yb: the facing of the poses either side — a flick between two poses can face anywhere along the turn)
      const lead = Number.isFinite(s) ? Math.max(0, s - last.s) : 0;
      let i = h.length - 1; while (i > 0 && h[i - 1].s > t) i--; const b = h[i], a = h[i - 1];
      if (!a || b.s <= t) return { ...b, lead, ya: b.yaw, yb: b.yaw, an: acts(animBetween(b.ga, b.ga, 1, b.m, b.m, {}), b.ey, b, t) }; if (a.s >= t) return { ...a, lead, ya: a.yaw, yb: a.yaw, an: acts(animBetween(a.ga, a.ga, 0, a.m, a.m, {}), a.ey, a, t) };
      const k = (t - a.s) / (b.s - a.s), dy = Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw));
      return { s: t, x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k, yaw: a.yaw + dy * k, crouched: k < .5 ? a.crouched : b.crouched, ey: Number.isFinite(a.ey) && Number.isFinite(b.ey) ? a.ey + (b.ey - a.ey) * k : (k < .5 ? a : b).ey, lead, ya: a.yaw, yb: b.yaw,
        p: Number.isFinite(a.p) && Number.isFinite(b.p) ? a.p + (b.p - a.p) * k : (k < .5 ? a : b).p, w: a.w, dn: a.dn, an: acts(animBetween(a.ga, b.ga, k, a.m, b.m, {}), Number.isFinite(a.ey) && Number.isFinite(b.ey) ? a.ey + (b.ey - a.ey) * k : (k < .5 ? a : b).ey, b, t, k < .5 ? a : b) };   // (1.9.4 round 2: the item of the pose drawn past — a switch is drawn at its own pose, its draw from there, as multiplayer.js place)   // (1.9.2 ITEM 14: the phase the short way round, velocity and legs' yaw between the two, the nearer pose's mover bits — as multiplayer.js place)   // (v53 AGENTS: the pitch between the two, as multiplayer.js draws it; the item of the nearer)
    },
    // How fast the body moved through moment s (units/s): { h: across, v: up (−: down) }, the slower of the VEL_MS before
    // and the VEL_MS after it (a counter-strafe decelerates in the window before the shot and stands still after it: only
    // running on both sides is running at the shot); null if unknown — no pose after s yet (a hit is sent at the trigger
    // and usually arrives before the pose of its moment: the window before alone would be the run-up).
    vel(id, s, win = VEL_MS) {
      const h = by.get(id); if (!h?.length || !Number.isFinite(s)) return null; const last = h[h.length - 1], t = Math.max(last.s - MAX_UNLAG, Math.min(last.s, s));
      const sp = (a, b) => { const q0 = this.at(id, a, MAX_UNLAG + win), q1 = this.at(id, b, MAX_UNLAG + win); if (!q0 || !q1 || !(q1.s - q0.s > 20)) return null; const dt = (q1.s - q0.s) / 1000; return { h: Math.hypot(q1.x - q0.x, q1.z - q0.z) / dt, v: (q1.y - q0.y) / dt }; };
      const pre = sp(t - win, t), post = pre && sp(t, Math.min(last.s, t + win)); if (!pre || !post) return null;
      return { h: Math.min(pre.h, post.h), v: Math.abs(pre.v) < Math.abs(post.v) ? pre.v : post.v }; },
    // (1.9.4 AGENTS round 8) How far the shooter's view may be off its pose's eye at moment s (game units): the view
    // (lab.js amStepOff) eases over a step, a duck's tuck in the air or a teleport — each a jump in the feet's height
    // from one pose to the next beyond what their climb or fall carried on — and lets go of it at e^(−16 t) (62 ms).
    // Each pose's jump (how much farther its feet moved than the two poses before them were moving — a climb or a fall
    // carried on counts nothing, a riser taken in one pose all of it, once), faded by its age at s; at most STEP_EASE. A
    // body that has not stepped (standing, crouched behind cover, walking on the flat) gets 0 — the host's eye check
    // as tight as before 1.9.4 (verifier round 8: a flat 3 units took 45 HU off every shot's height check).
    ease(id, s, cap = 3) {
      const h = by.get(id); if (!h || h.length < 2 || !Number.isFinite(s)) return 0; let e = 0;
      for (let i = h.length - 1; i >= 1; i--) { const b = h[i]; if (b.s > s + 50) continue; const age = s - b.s; if (age > 400) break;
        const a = h[i - 1], fa = feetOf(a), fb = feetOf(b), dt = b.s - a.s; if (!(dt > 0)) continue; let lead = 0;
        if (!(onGround(a) && onGround(b)) && !(Math.abs(b.ey - a.ey) > 1e-3)) continue;   // (final: only what the view eases — a step taken on the ground (both poses standing on it: stairs, a kerb, a teleport) or a duck's tuck in the air (the eye's height changed); a jump's take-off, a landing or a fall is not eased by the view and buys nothing: before, a take-off's first 33 ms counted ~1.5 units)
        if (i >= 2) { const z = h[i - 2], dz = a.s - z.s; if (dz > 0 && dz < 200) lead = (fa - feetOf(z)) / dz * Math.min(dt, 200); }
        e += Math.max(0, Math.abs(fb - fa) - Math.abs(lead)) * Math.exp(-16 * Math.max(0, age) / 1000); }
      return e < cap ? e : cap; },
    forget(id) { by.delete(id); },
  };
}
// The roster as the shooter saw it: the target at the moment it saw (action.seen), the shooter at its own — the shot's
// trigger moment (action.ft, the same clock) else when it was sent (action.ct) — with how fast the shooter was moving
// then (pose.vel: the host's lower bound for the shot's inaccuracy, combat-logic.js).
export function rewound(history, roster, action, actor) {
  if (!history || !action || action.type !== 'hit') return roster;
  const back = (p, s, me) => { const q = history.at(p.id, s); if (!q) return p; const pose = { ...p.pose, x: q.x, y: q.y, z: q.z, yaw: q.yaw, crouched: q.crouched }; if (Number.isFinite(q.ey)) pose.ey = q.ey;
    if (!me) { if (q.dn) pose.hbDown = 1; if (Number.isFinite(q.p)) pose.hbPitch = q.p; if (q.w) pose.hbWeapon = q.w; if (q.an) pose.hbAnim = q.an; }   // (v53 AGENTS, Global Defensive: the target's look and item at the moment seen — combat-logic traceShot's hit capsules; pose.weapon itself stays the live one)
    if (me) { pose.vel = history.vel(p.id, s); pose.lead = q.lead; pose.ya = q.ya; pose.yb = q.yb; pose.ease = history.ease ? history.ease(p.id, s) : 0; } return { ...p, pose }; };   // (round 8: ease — the view's ease over the shooter's recent step, combat-logic traceShot)
  const own = Number.isFinite(action.ft) ? +action.ft : Number.isFinite(action.ct) ? +action.ct : NaN;
  // (1.9.4 AGENTS round 9) action.as: the moment the target's limbs were drawn at (multiplayer.js aSeen) — a body animated
  // every other frame (far, out of view: gd-anim-lod.js) keeps its limbs a frame back while its place moves on, so its
  // clips, duck, look and hold come from then and its place and facing from `seen`. At most AS_MS before `seen` (and
  // never after it): an old or forged moment poses nothing older than two slow frames.
  const target = p => { const r = back(p, +action.seen, false), as = +action.as; if (r === p || !Number.isFinite(as) || !(as < +action.seen) || +action.seen - as > AS_MS) return r;
    const q = history.at(p.id, as); if (!q) return r; const pose = r.pose; if (Number.isFinite(q.p)) pose.hbPitch = q.p; if (q.w) pose.hbWeapon = q.w; if (q.an) { pose.hbAnim = q.an; q.an.yw = q.yaw; }   /* (final: the gait of the facing then — the limbs were drawn for it) */ pose.crouched = q.crouched; return r; };   // (final: the crouch bit then too — the capsules' duck without an eye height (older clients), as the body is drawn; pose.ey stays the eye at `seen`: with y it gives the feet, which are placed at `seen`)
  return roster.map(p => p.id === action.target && Number.isFinite(action.seen) ? target(p) : p.id === actor && Number.isFinite(own) ? back(p, own, true) : p);
}
