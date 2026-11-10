// Global Defensive · the bomb's sounds (bomb fix): dist/gd-sounds.js against a recording stand-in for Web Audio (nothing
// is heard). Checks:
//  · without CS2's import every bomb event plays: our own stand-ins (synthSamples c4.beep / c4.beep10 / c4.key /
//    c4.trip / c4.warn2, made once, peak .9) — the syn 'beep' / 'key' named before were never made, so only a plain sine
//    beeped and the 10 s call, the trip and the warning were silent;
//  · the bomb mix holds 6 voices (it was 3: a beep is two layers, the last 10 s's start .05 / .07 s late, so beeps
//    0.15 s apart overlap, and the 10 s call, the trip and the warning land on a beep);
//  · with CS2's files (an import's overrides): the last 2 s of beeps (A + B layers every 0.15 s) with the trip and the
//    warning at 1 s left, a defuse's disarm running throughout — the one-shots (pr 4) are never stolen by a beep,
//    nothing is dropped, and the B layers sound.
//   node tests/gd-c4-sounds.mjs
import assert from 'node:assert/strict';
let n = 0; const ok = (c, m) => { assert(c, m); n++; if (process.env.V) console.log('  ok ' + m); };
class Param { constructor(v) { this.value = v; } setValueAtTime(v) { this.value = v; return this; } linearRampToValueAtTime() { return this; } exponentialRampToValueAtTime() { return this; } cancelScheduledValues() { return this; } setTargetAtTime() { return this; } }
class Node { constructor(c, kind) { this.ctx = c; this.kind = kind; this.out = []; this.channelCount = 2; this.channelCountMode = 'max'; } connect(d) { this.out.push(d); return d; } disconnect() {} }
const fakeBuffer = (ch, len, sr) => { const data = Array.from({ length: ch }, () => new Float32Array(len)); return { numberOfChannels: ch, length: len, sampleRate: sr, duration: len / sr, getChannelData: i => data[i], copyToChannel: (s, i) => data[i].set(s) }; };
let decodeLen = 4800;   // (a decoded CS2 file's length in samples at 48 kHz: set per case)
class FakeCtx {
  constructor() { this.currentTime = 0; this.sampleRate = 48000; this.state = 'running'; this.started = []; this.made = 0; this.destination = new Node(this, 'dest');
    const P = v => new Param(v); this.listener = { positionX: P(0), positionY: P(0), positionZ: P(0), forwardX: P(0), forwardY: P(0), forwardZ: P(-1), upX: P(0), upY: P(1), upZ: P(0) }; }
  resume() {}
  createBufferSource() { const s = new Node(this, 'src'); s.playbackRate = new Param(1); s.buffer = null; s.loop = false; s.start = t => { s.t0 = t; this.started.push(s); }; s.stop = () => { s.stopped = true; }; return s; }
  createGain() { const g = new Node(this, 'gain'); g.gain = new Param(1); return g; }
  createBiquadFilter() { const f = new Node(this, 'biquad'); f.type = 'lowpass'; f.frequency = new Param(350); f.Q = new Param(1); f.gain = new Param(0); return f; }
  createPanner() { const p = new Node(this, 'panner'); Object.assign(p, { panningModel: 'equalpower', distanceModel: 'inverse', refDistance: 1, rolloffFactor: 1, maxDistance: 10000, positionX: new Param(0), positionY: new Param(0), positionZ: new Param(0) }); return p; }
  createDynamicsCompressor() { const d = new Node(this, 'comp'); for (const k of ['threshold', 'knee', 'ratio', 'attack', 'release']) d[k] = new Param(0); return d; }
  createWaveShaper() { const w = new Node(this, 'shaper'); w.curve = null; w.oversample = 'none'; return w; }
  createConvolver() { const v = new Node(this, 'conv'); v.buffer = null; return v; }
  createDelay() { const d = new Node(this, 'delay'); d.delayTime = new Param(0); return d; }
  createBuffer(ch, len, sr) { this.made++; return fakeBuffer(ch, len, sr); }
  decodeAudioData() { return Promise.resolve(fakeBuffer(1, decodeLen, 48000)); }
}
globalThis.AudioContext = FakeCtx; globalThis.localStorage ??= { getItem: () => null, setItem() {} };
globalThis.fetch = async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8), json: async () => ({}) });
const SA = await import('../dist/spatial-audio.js');
const G = await import('../dist/gd-sounds.js');
const { gdPlay, gdEvent, EVENTS, MIX, SYNTH_KINDS, synthSamples, resetVoices, voiceStats, setGdOverrides, setGdOcclusion } = G;
const c = SA.audioCtx(); SA.setListener({ position: { x: 0, y: 0, z: 0 }, quaternion: { x: 0, y: 0, z: 0, w: 1 }, parent: null });
setGdOcclusion?.(null);
const AT = { x: 3, y: 1, z: 0 };   // (the bomb a few units off: inside every curve's full level)
const BOMB = ['c4.beep', 'c4.beep.10', 'c4.key', 'c4.initiate', 'c4.trip', 'c4.explodewarn', 'c4.warn'];
const ONE_SHOT = ['c4.trip', 'c4.explodewarn', 'c4.warn', 'c4.disarm.start', 'c4.disarm.finish'];

// ── 1. The rules ──
ok(MIX.bomb === 6, 'the bomb mix holds 6 voices (was 3)');
ok(ONE_SHOT.every(id => EVENTS[id].pr === 4) && ['c4.beep', 'c4.beep.b', 'c4.beep.10', 'c4.beep.b10', 'c4.key', 'c4.flash'].every(id => EVENTS[id].pr < 4), "the one-shots (10 s call, trip, warning, disarm) outrank the beeps, keys and flash");
for (const k of ['c4.beep', 'c4.beep10', 'c4.key', 'c4.trip', 'c4.warn2']) { const d = synthSamples(k); let p = 0; for (const x of d) p = Math.max(p, Math.abs(x)); ok(SYNTH_KINDS.includes(k) && d instanceof Float32Array && p > .85 && p <= .9001 && Math.abs(d[d.length - 1]) < 1e-3, `our stand-in ${k}: made, peaks at .9, fades out`); }
{ const a = synthSamples('c4.beep'), b = synthSamples('c4.beep'); ok(a.every((x, i) => x === b[i]), 'stand-ins are deterministic'); }
ok(BOMB.every(id => !!gdEvent(id)?.syn) && gdEvent('c4.beep.10').syn === 'c4.beep10' && gdEvent('c4.trip').syn === 'c4.trip' && gdEvent('c4.explodewarn').syn === 'c4.warn2', 'each bomb event names a stand-in synthSamples makes');

// ── 2. Without CS2's import: every bomb event sounds (a voice starts) ──
setGdOverrides({}); resetVoices();
for (const id of BOMB) { const s0 = voiceStats.started, r = gdPlay(id, { at: AT, src: 'c4' }); ok(r === true && voiceStats.started === s0 + 1, `no import: ${id} plays our stand-in`); c.currentTime += 1; }

// ── 3. With CS2's files: the last 2 s on 6 voices ──
// (stand-in "imported" files: shipped names the bank can fetch — the recording context decodes each to decodeLen samples;
// 4 s for all, longer than CS2's own, so every voice overlaps: the worst case for the mix)
const { ready, SHIPPED } = await import('../dist/sound-bank.js'), NAMES = [...SHIPPED].filter(x => /^shot-/.test(x)), FILE = {};
const OV = {}; ['c4.beep', 'c4.beep.b', 'c4.beep.10', 'c4.beep.b10', 'c4.trip', 'c4.explodewarn', 'c4.warn', 'c4.disarm.start'].forEach((id, i) => { FILE[id] = NAMES[i]; OV[id] = { files: [NAMES[i]], vol: id.includes('.b') ? .5 : .9 }; });
decodeLen = 48000 * 4;
setGdOverrides(OV);
for (const id of Object.keys(OV)) gdPlay(id, { at: AT, src: 'c4' });   // (asks for the files)
for (let i = 0; i < 200 && !Object.keys(OV).every(id => ready(FILE[id])); i++) { await new Promise(r => setTimeout(r, 5)); for (const id of Object.keys(OV)) if (!ready(FILE[id])) gdPlay(id, { at: AT, src: 'c4' }); }
ok(Object.keys(OV).every(id => gdEvent(id).cs2 && ready(FILE[id])), 'CS2 overrides in place, their files decoded');
const tag = new Map(), mark = id => { const s = c.started[c.started.length - 1]; if (s && !tag.has(s)) tag.set(s, id); };
c.currentTime += 10; resetVoices(); c.started.length = 0;
const play = id => { const before = c.started.length; gdPlay(id, { at: AT, src: 'c4' }); for (let i = before; i < c.started.length; i++) tag.set(c.started[i], i === before ? id : id + '+layer'); };
play('c4.disarm.start');
const t0 = c.currentTime; let tripped = false;
for (let k = 0; k <= 13; k++) { c.currentTime = t0 + k * .15; play('c4.beep.10');
  if (!tripped && c.currentTime - t0 >= 1) { tripped = true; play('c4.trip'); play('c4.explodewarn'); } }
const one = [...tag].filter(([, id]) => ONE_SHOT.includes(id)), beeps = [...tag].filter(([, id]) => /^c4\.beep/.test(id));
ok(one.length === 3, `the disarm, trip and warning each started (${one.map(x => x[1]).join(', ')})`);
ok(one.every(([s]) => !s.stopped), 'no beep took a one-shot\'s voice (trip, warning, disarm all play out)');
ok(beeps.some(([, id]) => /\+layer$/.test(id)), 'the beeps\' B layers sound too');
ok(voiceStats.dropped === 0, `nothing dropped (dropped ${voiceStats.dropped}, stolen ${voiceStats.stolen} — all beeps)`);
ok([...tag].filter(([s]) => s.stopped).every(([, id]) => /^c4\.beep/.test(id)), 'only beep voices were ever stolen');
setGdOverrides({});
console.log(`PASS: gd-c4-sounds · ${n} checks (bomb mix 6, one-shots outrank beeps, our c4 stand-ins without the import, CS2 layers + trip / warning / disarm never stolen in the last 2 s)`);
