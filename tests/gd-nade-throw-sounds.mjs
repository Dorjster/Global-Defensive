// Global Defensive · a grenade's own sounds, not a gun's (b13 nadesound): dist/gd-sounds.js against a recording stand-in
// for Web Audio (nothing is heard). The owner: "util throwing audio effect's sounds like throwing gun". Checks:
//  · each first-person clip sound of a grenade set goes through ITS CS2 event (nadeClipEvent): the throw clip's arm foley
//    Grenade.PreThrow.Gear (0.5) / Grenade.ThrowUnder.Gear (0.3), the grenade's <Nade>.Throw (HEGrenade.Throw: delay 0.1,
//    its child Grenade.Throw.Gear at 0.2), the pin <Nade>.PullPin, the draw Draw.Gear / <Nade>.Draw — CS2's
//    game_sounds_weapons.vsndevts numbers (gd-sounds-ref.js) — never the pin event's routing or a gun's;
//  · someone else's throw is heard placed on CS2's curve (display_broadcast), their pin / draw is not;
//  · the bounces: the decoy's is Flashbang.Bounce (Foley, not the dropped-weapon Grenade.ImpactHard), the smoke's carries
//    SmokeGrenade.Bounce_Can, the incendiary's IncGrenade.Bounce_M;
//  · fp-sounds.js playClipAt(skip): a throw seen late keeps the moments still to come;
//  · the hand: arena-ui.js no longer equips your next weapon 0.15 s after the release (the gun's draw sound on top of the
//    throw) while weapons.js's follow-through owns it; arena-nades-view.js plays someone's throw and hears bounces.
//   node tests/gd-nade-throw-sounds.mjs
import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
let n = 0; const ok = (c, m) => { assert(c, m); n++; if (process.env.V) console.log('  ok ' + m); };
class Param { constructor(v) { this.value = v; } setValueAtTime(v) { this.value = v; return this; } linearRampToValueAtTime() { return this; } exponentialRampToValueAtTime() { return this; } cancelScheduledValues() { return this; } setTargetAtTime() { return this; } }
class Node { constructor(c, kind) { this.ctx = c; this.kind = kind; this.out = []; this.channelCount = 2; this.channelCountMode = 'max'; } connect(d) { this.out.push(d); return d; } disconnect() {} }
const fakeBuffer = (ch, len, sr) => { const data = Array.from({ length: ch }, () => new Float32Array(len)); return { numberOfChannels: ch, length: len, sampleRate: sr, duration: len / sr, getChannelData: i => data[i], copyToChannel: (s, i) => data[i].set(s) }; };
class FakeCtx {
  constructor() { this.currentTime = 0; this.sampleRate = 48000; this.state = 'running'; this.started = []; this.destination = new Node(this, 'dest');
    const P = v => new Param(v); this.listener = { positionX: P(0), positionY: P(0), positionZ: P(0), forwardX: P(0), forwardY: P(0), forwardZ: P(-1), upX: P(0), upY: P(1), upZ: P(0) }; }
  resume() {}
  createBufferSource() { const s = new Node(this, 'src'); s.playbackRate = new Param(1); s.buffer = null; s.loop = false; s.start = t => { s.t0 = t; this.started.push(s); }; s.stop = () => {}; return s; }
  createGain() { const g = new Node(this, 'gain'); g.gain = new Param(1); return g; }
  createBiquadFilter() { const f = new Node(this, 'biquad'); f.type = 'lowpass'; f.frequency = new Param(350); f.Q = new Param(1); f.gain = new Param(0); return f; }
  createPanner() { const p = new Node(this, 'panner'); Object.assign(p, { panningModel: 'equalpower', distanceModel: 'inverse', refDistance: 1, rolloffFactor: 1, maxDistance: 10000, positionX: new Param(0), positionY: new Param(0), positionZ: new Param(0) }); return p; }
  createDynamicsCompressor() { const d = new Node(this, 'comp'); for (const k of ['threshold', 'knee', 'ratio', 'attack', 'release']) d[k] = new Param(0); return d; }
  createWaveShaper() { const w = new Node(this, 'shaper'); w.curve = null; w.oversample = 'none'; return w; }
  createConvolver() { const v = new Node(this, 'conv'); v.buffer = null; return v; }
  createDelay() { const d = new Node(this, 'delay'); d.delayTime = new Param(0); return d; }
  createBuffer(ch, len, sr) { return fakeBuffer(ch, len, sr); }
  decodeAudioData() { return Promise.resolve(fakeBuffer(1, 4800, 48000)); }
}
globalThis.AudioContext = FakeCtx; globalThis.localStorage ??= { getItem: () => null, setItem() {} };
globalThis.fetch = async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8), json: async () => ({}) });
const SA = await import('../dist/spatial-audio.js');
const G = await import('../dist/gd-sounds.js');
const { gdPlay, gdClip, gdEvent, REF, HU, curveGain, MIXGROUP_VOL, mixGroupOf, EVENTS, resetVoices, setGdOverrides, setGdOcclusion, setGdTap, nadeClipEvent } = G;
const c = SA.audioCtx(); SA.setListener({ position: { x: 0, y: 0, z: 0 }, quaternion: { x: 0, y: 0, z: 0, w: 1 }, parent: null }); setGdOcclusion(null);
const { ready, SHIPPED } = await import('../dist/sound-bank.js'), NAMES = [...SHIPPED].filter(x => /^shot-/.test(x));
// ── 0. The mapping (FILES: the grenade clips' CNmSoundEvents) ──
for (const k of ['he', 'flash', 'smoke', 'molotov', 'incendiary', 'decoy']) {
  ok(nadeClipEvent(k, 'fp-gear_throw_02', 'throw') === 'nade.gear.prethrow' && nadeClipEvent(k, 'fp-gear_small_28', 'throwlow') === 'nade.gear.throwunder', `${k}: the arm's foley → Grenade.PreThrow.Gear / Grenade.ThrowUnder.Gear`);
  ok(nadeClipEvent(k, 'fp-x_throw', 'throw') === `nade.${k}.throw` && nadeClipEvent(k, 'fp-x_throw', 'throwlow') === `nade.${k}.throw`, `${k}: the grenade's throw → its own .Throw (both throws)`);
  ok(nadeClipEvent(k, 'fp-x_pin', 'prime') === `nade.${k}.pin` && nadeClipEvent(k, 'fp-gear_draw_08', 'draw') === 'nade.gear.draw' && nadeClipEvent(k, 'fp-x_draw', 'draw') === `nade.${k}.draw`, `${k}: pin → .PullPin, draw → Draw.Gear / .Draw`); }
ok(nadeClipEvent('ak', 'fp-gear_throw_02', 'throw') === null && nadeClipEvent('he', 'x', 'inspect') === null, 'a gun set or an inspect: no grenade event (unchanged routing)');
// ── 1. CS2's events as an import (REF: game_sounds_weapons.vsndevts) on stand-in files ──
const CS = { 'nade.he.throw': 'HEGrenade.Throw', 'nade.smoke.throw': 'SmokeGrenade.Throw', 'nade.flash.throw': 'Flashbang.Throw', 'nade.incendiary.throw': 'IncGrenade.Throw', 'nade.he.pin': 'HEGrenade.PullPin', 'nade.he.draw': 'HEGrenade.Draw',
  'nade.gear.prethrow': 'Grenade.PreThrow.Gear', 'nade.gear.throwunder': 'Grenade.ThrowUnder.Gear', 'nade.gear.throw': 'Grenade.Throw.Gear', 'nade.gear.draw': 'Draw.Gear',
  'nade.he.bounce': 'HEGrenade.Bounce', 'nade.decoy.bounce': 'Flashbang.Bounce', 'nade.flash.bounce': 'Flashbang.Bounce', 'nade.smoke.bounce': 'SmokeGrenade.Bounce', 'nade.smoke.bounce.can': 'SmokeGrenade.Bounce_Can', 'nade.incendiary.bounce': 'IncGrenade.Bounce', 'nade.incendiary.bounce.m': 'IncGrenade.Bounce_M', 'nade.gear.pullpin': 'Grenade.PullPin.Gear' };
const OV = {}; Object.entries(CS).forEach(([id, cs], i) => { const R = REF[cs]; ok(!!R, `CS2's ${cs} is in the reference table`); ok(EVENTS[id]?.cs === cs, `${id} is CS2's ${cs}`); OV[id] = { cs2: cs, vol: R[0], curve: R[1], limit: R[2], occl: R[3], pitch: [R[4], R[5]], delay: R[6], files: [NAMES[i % NAMES.length]] }; });
ok(REF['HEGrenade.Throw'][6] === .1 && REF['Grenade.PreThrow.Gear'][0] === .5 && REF['Grenade.Throw.Gear'][0] === .2 && REF['Grenade.ThrowUnder.Gear'][0] === .3 && REF['SmokeGrenade.Bounce_Can'][0] === 1, "CS2's numbers: HEGrenade.Throw delay 0.1, PreThrow.Gear 0.5, Throw.Gear 0.2, ThrowUnder.Gear 0.3, Bounce_Can 1.0");
setGdOverrides(OV); const CLIPN = NAMES[0];
for (let i = 0; i < 200 && !Object.values(OV).every(o => ready(o.files[0])); i++) { for (const id in OV) gdPlay(id, { at: { x: 1, y: 0, z: 0 } }); await new Promise(r => setTimeout(r, 5)); }
ok(Object.values(OV).every(o => ready(o.files[0])), 'stand-in files decoded');
let log = []; setGdTap((id, gain, hu, occ, o) => log.push({ id, gain, hu, name: o?.name || null }));
const clip = (set, name, vol, at, clipName, src = null) => { log = []; c.currentTime += 3; resetVoices(); c.started.length = 0; const r = gdClip(set, name, vol, 1, at, src, clipName, 0); return { r, log: log.slice(), started: c.started.slice() }; };
// ── 2. Your own HE throw clip: the foley, then HEGrenade.Throw with its delay and child ──
let x = clip('he', OV['nade.gear.prethrow'].files[0], .5, null, 'throw');
ok(x.log.length === 1 && x.log[0].id === 'nade.gear.prethrow' && Math.abs(x.log[0].gain - .5) < 1e-6 && x.log[0].hu === 0, `the arm's foley: Grenade.PreThrow.Gear .5, yours (2D): ${JSON.stringify(x.log)}`);
x = clip('he', CLIPN, 1, null, 'throw');
const th = x.log.find(e => e.id === 'nade.he.throw'), gear = x.log.find(e => e.id === 'nade.gear.throw');
ok(th && Math.abs(th.gain - 1) < 1e-6 && th.name === CLIPN, `HEGrenade.Throw at 1.0 with the clip's own file: ${JSON.stringify(x.log)}`);
ok(gear && Math.abs(gear.gain - .2) < 1e-6, `its child Grenade.Throw.Gear at its own .2 (enable_child_events): ${JSON.stringify(gear)}`);
ok(!x.log.some(e => /^gun\.|^item\.|\.pin$/.test(e.id)), 'no gun, item-drop or pin event on the throw');
const t0 = c.currentTime, st = x.started.map(s => +(s.t0 - t0).toFixed(3)).sort();
ok(st.includes(.1) && st.includes(0), `HEGrenade.Throw starts 0.1 s late (CS2 delay), its gear child at once: ${st}`);
x = clip('flash', CLIPN, 1.4, null, 'throw'); ok(x.log.length === 1 && x.log[0].id === 'nade.flash.throw' && Math.abs(x.log[0].gain - 1.4) < 1e-6, `Flashbang.Throw 1.4, no child (enable_child_events false): ${JSON.stringify(x.log)}`);
x = clip('incendiary', CLIPN, .5, null, 'throw'); ok(x.log.find(e => e.id === 'nade.incendiary.throw')?.gain === .5 && Math.abs(x.log.find(e => e.id === 'nade.gear.throw')?.gain - .2) < 1e-6, `IncGrenade.Throw .5 + Throw.Gear .2 (not .2 × .5): ${JSON.stringify(x.log)}`);
x = clip('he', OV['nade.gear.throwunder'].files[0], .3, null, 'throwlow'); ok(x.log[0]?.id === 'nade.gear.throwunder' && Math.abs(x.log[0].gain - .3) < 1e-6, 'underhand: Grenade.ThrowUnder.Gear .3');
x = clip('he', CLIPN, .2, null, 'prime'); ok(x.log[0]?.id === 'nade.he.pin' && Math.abs(x.log[0].gain - .2) < 1e-6, 'your pin: HEGrenade.PullPin .2');
// (review) every PullPin's child Grenade.PullPin.Gear (FILES: enable_child_events, soundevent_01; 0.05, not broadcast); the default (decoy) clip's own gear event routes to it; the molotov's PreThrow has no child
ok(REF['Grenade.PullPin.Gear']?.[0] === .05 && x.log.some(e => e.id === 'nade.gear.pullpin' && Math.abs(e.gain - .05) < 1e-6), `the pin's child Grenade.PullPin.Gear at its own .05: ${JSON.stringify(x.log)}`);
for (const k of ['he', 'flash', 'smoke', 'incendiary', 'decoy']) ok(EVENTS[`nade.${k}.pin`]?.with === 'nade.gear.pullpin', `${k}: .PullPin carries Grenade.PullPin.Gear`); ok(!EVENTS['nade.molotov.pin']?.with, 'Molotov.PreThrow: no child');
ok(nadeClipEvent('decoy', 'fp-gear_throw_05', 'prime') === 'nade.gear.pullpin' && nadeClipEvent('molotov', 'fp-gear_throw_05', 'prime') === 'nade.molotov.pin', "the decoy pullpin clip's Grenade.PullPin.Gear → its own event");
x = clip('decoy', OV['nade.gear.pullpin'].files[0], .05, null, 'prime'); ok(x.log.length === 1 && x.log[0].id === 'nade.gear.pullpin' && Math.abs(x.log[0].gain - .05) < 1e-6, `the decoy clip's gear: .05 alone: ${JSON.stringify(x.log)}`);
x = clip('he', CLIPN, .2, { x: 100 * HU, y: 0, z: 0 }, 'prime', 'p1'); ok(x.log.length === 0, "someone's pin and its gear: silent");
x = clip('he', OV['nade.gear.draw'].files[0], .03, null, 'draw'); ok(x.log[0]?.id === 'nade.gear.draw' && Math.abs(x.log[0].gain - .03) < 1e-6, 'your draw foley: Draw.Gear .03');
// ── 3. Someone else's throw (placed, CS2's curve) — their pin and draw are not broadcast ──
for (const hu of [100, 300, 800, 1200]) { x = clip('he', CLIPN, 1, { x: hu * HU, y: 0, z: 0 }, 'throw', 'p1'); const e = x.log.find(e => e.id === 'nade.he.throw'), want = 1 * MIXGROUP_VOL.Foley * curveGain(OV['nade.he.throw'].curve, hu);
  ok(want < G.CULL ? !e || e.gain < G.CULL : e && Math.abs(e.gain - want) < 1e-3, `someone's HEGrenade.Throw at ${hu} HU: ${e ? e.gain.toFixed(3) : 'culled'} (CS2 ${want.toFixed(3)})`); }
x = clip('he', CLIPN, .2, { x: 100 * HU, y: 0, z: 0 }, 'prime', 'p1'); ok(x.r === true && x.log.length === 0, "someone's pin: silent (HEGrenade.PullPin display_broadcast false), no fallback");
x = clip('he', CLIPN, .05, { x: 100 * HU, y: 0, z: 0 }, 'draw', 'p1'); ok(x.r === true && x.log.length === 0, "someone's grenade draw: silent");
// ── 4. Bounces ──
ok(mixGroupOf(EVENTS['nade.decoy.bounce']) === 'Foley' && mixGroupOf(EVENTS['nade.smoke.bounce.can']) === 'Foley' && mixGroupOf(EVENTS['nade.incendiary.bounce.m']) === 'Foley', 'bounces and their child layers: Foley (vsndevts mixgroup)');
const bounce = id => { log = []; c.currentTime += 3; resetVoices(); gdPlay(id, { at: { x: 50 * HU, y: 0, z: 0 } }); return log.slice(); };
let b = bounce('nade.decoy.bounce'); ok(b[0]?.id === 'nade.decoy.bounce' && gdEvent('nade.decoy.bounce').e.cs === 'Flashbang.Bounce' && b.length === 1, `the decoy's bounce: Flashbang.Bounce (was Grenade.ImpactHard, the dropped-weapon clatter): ${JSON.stringify(b)}`);
b = bounce('nade.smoke.bounce'); ok(b.some(e => e.id === 'nade.smoke.bounce') && b.some(e => e.id === 'nade.smoke.bounce.can'), `the smoke's bounce with its can layer (SmokeGrenade.Bounce_Can): ${b.map(e => e.id)}`);
b = bounce('nade.incendiary.bounce'); ok(b.some(e => e.id === 'nade.incendiary.bounce.m'), 'the incendiary bounce with IncGrenade.Bounce_M');
b = bounce('nade.he.bounce'); ok(b.length === 1, 'the HE bounce alone (no child in CS2): ' + JSON.stringify(b));
setGdTap(null); setGdOverrides({});
// ── 5. playClipAt(skip) ──
{ const F = await import('../dist/fp-sounds.js'); F.setClipSounds({ he: { throw: { dur: .7667, ev: [[0, ['a'], .5, 1, 0], [.0667, ['b'], 1, 1, 0], [.5, ['c'], 1, 1, 0]] } } }); F.setClipReady(() => true);
  const T = [], st0 = globalThis.setTimeout; globalThis.setTimeout = (f, ms) => { T.push(Math.round(ms)); return 0; };
  try { ok(F.playClipAt('he', 'throw', 0, { x: 0, y: 0, z: 0 }, () => true, 'p', 150) === true, 'playClipAt with skip'); } finally { globalThis.setTimeout = st0; }
  ok(JSON.stringify(T) === '[0,0,350]', `skip 150 ms: past moments at once, the rest keep theirs (${T})`); F.setClipSounds(null); F.setClipReady(null); }
// ── 6. The hand and the others (source) ──
{ const ui = readFileSync(new URL('../dist/arena-ui.js', import.meta.url), 'utf8'), lab = readFileSync(new URL('../dist/lab.js', import.meta.url), 'utf8'), nv = readFileSync(new URL('../dist/arena-nades-view.js', import.meta.url), 'utf8');
  ok(/if \(rel \|\| handBusy\(\) \|\| current\(\) !== id\) return; const own = arenaArsenalOf\(g\(\), name\(\)\); equip\(/.test(ui), "arena-ui throwNade: no equip while the hand's follow-through owns the next weapon");
  ok(/handBusy:\(\)=>pistol\.nade\?\.state==='thrown'/.test(lab) && /throwerAt:k=>/.test(lab), 'lab.js hands arena-ui the follow-through state and the view the thrower');
  ok(/if \(!c && g\.phase === 'air'\) heardThrow\(g\);/.test(nv) && /playClipAt\(g\.kind, \(g\.strength === 'short' \|\| typeof g\.strength === 'number' && g\.strength < \.5\) \? 'throwlow' : 'throw'/.test(nv), "arena-nades-view: someone's new grenade plays their throw clip where they stand");
  ok(/flyV = v; flyKind = g\.kind; flightFrame\(/.test(nv) && /!Number\.isFinite\(g\.vx\) && m > \.05/.test(nv), 'bounces heard from the flown copy (the old turn test only without velocities)'); }
// ── 7. (review) Bounces heard per host step: a slow frame or a re-flown host word is no bounce, a touch is heard once ──
{ const V = await import('../dist/arena-nades-view.js'), N = await import('../dist/arena-nades.js'); const floor = [{ min: { x: -500, y: -10, z: -500 }, max: { x: 500, y: 0, z: 500 } }];
  const mk = () => ({ kind: 'he', x: 0, y: 20, z: 0, vx: 30, vy: 0, vz: 0, n: 0, acc: 0, still: 0, view: true, p: new Float64Array(6) }), fly = (Q, d) => N.flyNade(Q, floor, null, d, null, Q.p);
  const run = (dts, S = mk(), o = {}, t0 = 0) => { let t = t0; const heard = []; for (const d of dts) { t += d * 1000; V.flyListening(S, d, fly, (Q, vx, vy, vz, k) => { if (V.nadeTouch(Q, o, vx, vy, vz, k, t)) heard.push(Q.n); }); } return { heard, S, o, t }; };
  const smooth = run(Array(240).fill(1 / 60)), slow = run(Array(60).fill(.2)), thirty = run(Array(120).fill(1 / 30));
  ok(smooth.heard.length >= 2 && smooth.S.rest, `a dropped grenade's touches at 60 fps: ${smooth.heard} (then at rest)`);
  ok(JSON.stringify(slow.heard) === JSON.stringify(smooth.heard) && JSON.stringify(thirty.heard) === JSON.stringify(smooth.heard), `5 fps / 30 fps: the same touches at the same host steps, none while it rolls or lies (was a "bounce" every slow frame): ${slow.heard} / ${thirty.heard}`);
  // a host word from before a touch already heard, re-flown through it (flightFrame's late catch-up): not heard twice
  const S = mk(), o = {}; run(Array(50).fill(1 / 64), S, o); const snap = { ...S, p: new Float64Array(S.p) }; const a = run(Array(20).fill(1 / 64), S, o, 1000);
  Object.assign(S, snap, { p: new Float64Array(snap.p) }); const b = run([20 / 64], S, o, 1000 + 20 / 64 * 1000 + 150);
  ok(a.heard.length === 1 && b.heard.length === 0, `a touch re-flown from an older host word 150 ms later: heard once (${a.heard} then ${JSON.stringify(b.heard)})`);
  const nv = readFileSync(new URL('../dist/arena-nades-view.js', import.meta.url), 'utf8');
  ok(/exact: true, bounced: c\.bounced, bn: c\.bn \}/.test(nv), 'your own throw adopted from the host keeps its last heard touch'); }
console.log(`PASS: gd-nade-throw-sounds · ${n} checks (grenade clip sounds through their own CS2 events, the throw's delay and child, others hear the throw not the pin, bounce layers, no gun draw on the throw)`);
