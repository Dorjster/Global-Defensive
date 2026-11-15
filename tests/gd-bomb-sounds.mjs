// Global Defensive · the bomb's plant and defuse sounds at CS2's level and reach (b12 bombsound): dist/gd-sounds.js against
// a recording stand-in for Web Audio (nothing is heard). CS2's numbers are the repo's reference table (gd-sounds-ref.js,
// generated from game_sounds_weapons.vsndevts: c4.initiate .8 / 104→1102 HU, c4.keypressquiet .3 / 69→1102,
// c4.disarmstart .7 / 200, 657 (.463), 2000, c4.plantquiet .4 / 85→299) × CS2's mix groups (soundmixers.txt Default_Mix:
// Weapons .6, Foley 1). Checks: every event's final gain (setGdTap) at 0 / 500 / 1000 / 1500 / 2000 HU equals CS2's
// volume × mix group × distance curve; the plant clip's sounds play CS2's own events (c4_initiate as c4.initiate at
// .48, the key presses as c4.keypressquiet at .3 — not the clip's raw .8 on the keypad's curve); a remote listener's
// plant level is CS2's initiate alone. Prints the before / after / CS2 table.
//   node tests/gd-bomb-sounds.mjs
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
const { gdPlay, gdClip, gdEvent, REF, HU, curveGain, MIXGROUP_VOL, mixGroupOf, EVENTS, resetVoices, setGdOverrides, setGdOcclusion, setGdTap } = G;
const c = SA.audioCtx(); SA.setListener({ position: { x: 0, y: 0, z: 0 }, quaternion: { x: 0, y: 0, z: 0, w: 1 }, parent: null });
setGdOcclusion(null);
// CS2's events (ref) as an import's overrides, on stand-in files the bank can fetch (shipped names).
const { ready, SHIPPED } = await import('../dist/sound-bank.js'), NAMES = [...SHIPPED].filter(x => /^shot-/.test(x));
const CS = { 'c4.initiate': 'c4.initiate', 'c4.key': 'c4.keypressquiet', 'c4.disarm.start': 'c4.disarmstart', 'c4.disarm.finish': 'c4.disarmfinish', 'c4.plantquiet': 'c4.plantquiet', 'c4.beep': 'C4.PlantSound' };
const OV = {}; Object.entries(CS).forEach(([id, cs], i) => { const R = REF[cs]; ok(!!R, `CS2's ${cs} is in the reference table`); OV[id] = { cs2: cs, vol: R[0], curve: R[1], limit: R[2], occl: R[3], files: [NAMES[i]] }; });
OV['c4.initiate'].files = [NAMES[0], 'shot-x-initiate']; OV['c4.key'].files = [NAMES[1]];   // (the clip's names below)
setGdOverrides(OV); decodeLen = 4800;
for (const id in OV) gdPlay(id, { at: { x: 1, y: 0, z: 0 } });
for (let i = 0; i < 200 && !Object.keys(OV).every(id => ready(OV[id].files[0])); i++) { await new Promise(r => setTimeout(r, 5)); for (const id in OV) gdPlay(id, { at: { x: 1, y: 0, z: 0 } }); }
ok(Object.keys(OV).every(id => gdEvent(id).cs2 && ready(OV[id].files[0])), 'CS2 overrides in place, files decoded');
// ── 1. Mix groups as CS2's files: the keypad is Foley (c4.keypressquiet), the rest Weapons ──
ok(mixGroupOf(EVENTS['c4.key']) === 'Foley' && ['c4.initiate', 'c4.disarm.start', 'c4.disarm.finish', 'c4.plantquiet', 'c4.beep'].every(id => mixGroupOf(EVENTS[id]) === 'Weapons'), 'mix groups: c4.key Foley, the others Weapons (vsndevts mixgroup)');
// ── 2. Final gain at distance = CS2's volume × group × curve ──
let log = []; setGdTap((id, gain, hu, occ, o) => log.push({ id, gain, hu, occ, name: o?.name || null }));
const D = [0, 500, 1000, 1500, 2000], cs2At = (id, hu) => OV[id].vol * MIXGROUP_VOL[mixGroupOf(EVENTS[id])] * curveGain(OV[id].curve, hu);
const gainAt = (id, hu, o = {}) => { log = []; c.currentTime += 3; resetVoices(); gdPlay(id, { at: { x: hu * HU, y: 0, z: 0 }, src: 'p' + Math.random(), ...o }); const e = log.find(e => e.id === id); return e ? e.gain : 0; };
const rows = {};
for (const id of ['c4.initiate', 'c4.key', 'c4.disarm.start', 'c4.plantquiet', 'c4.beep']) { rows[id] = D.map(hu => [gainAt(id, hu), cs2At(id, hu)]);
  ok(rows[id].every(([g, w], i) => (w < G.CULL ? g < G.CULL : Math.abs(g - w) < 1e-6)), `${id}: GD's gain = CS2's at ${D.join('/')} HU (${rows[id].map(([g]) => g.toFixed(3)).join(' ')})`); }
ok(Math.abs(rows['c4.disarm.start'][0][0] - .7 * .6) < 1e-6 && Math.abs(rows['c4.initiate'][0][0] - .8 * .6) < 1e-6, 'close by: the defuse .42, the plant .48 (CS2: .7 × .6, .8 × .6)');
ok(rows['c4.disarm.start'][3][0] > .05 && rows['c4.disarm.start'][4][0] < G.CULL, 'the defuse is still heard at 1500 HU (CS2: to 2000)');
ok(rows['c4.initiate'][2][0] > .03 && rows['c4.initiate'][3][0] < G.CULL, 'the plant start heard to ~1100 HU (CS2: 1102)');
// ── 2b. Walls: CS2's OcclusionFilter (a 0 dB lowpass crossfaded by occlusion_intensity — csgo_voice_main.vmix) cuts no
// level: behind a full wall the bomb's sounds keep their curve's gain, with a high shelf of 20·log10(1 − intensity);
// any other event still takes this game's level cut. ──
const chainOf = s => { const out = []; let n = s; while (n && n.out && n.out.length) { n = n.out[0]; out.push(n); } return out; };
setGdOcclusion(() => 1);
for (const [id, inten] of [['c4.disarm.start', OV['c4.disarm.start'].occl], ['c4.initiate', OV['c4.initiate'].occl]]) {
  log = []; c.currentTime += 3; resetVoices(); c.started.length = 0; gdPlay(id, { at: { x: 645 * HU, y: 0, z: 0 }, src: 'w' + id });
  const e = log.find(e => e.id === id), sh = chainOf(c.started[0]).find(x => x.kind === 'biquad' && x.type === 'highshelf');
  ok(e && e.occ === 1 && Math.abs(e.gain - cs2At(id, 645)) < 1e-6, `${id} behind a full wall at 645 HU: gain ${e && e.gain.toFixed(3)} = CS2's ${cs2At(id, 645).toFixed(3)} (1.7.0: ${(cs2At(id, 645) * Math.pow(10, -24 * Math.sqrt(inten) / 20)).toFixed(3)})`);
  ok(sh && Math.abs(sh.gain.value - 20 * Math.log10(1 - inten)) < 1e-6, `${id}: the wall is a high shelf of ${sh && sh.gain.value.toFixed(1)} dB (1 − intensity ${inten})`); }
{ const R = REF['Weapon_AK47.Single'] ? 'gun.ak.single' : null; const id = Object.keys(EVENTS).find(k => !EVENTS[k].oeq && EVENTS[k].cat === 'world' && EVENTS[k].mix === 'step');
  log = []; c.currentTime += 3; resetVoices(); gdPlay(id, { at: { x: 100 * HU, y: 0, z: 0 }, src: 'st' }); const e = log.find(e => e.id === id);
  ok(!e || e.gain < (gdEvent(id).vol * curveGain(gdEvent(id).curve, 100)) - 1e-6, `other events (${id}) still take this game's wall level cut (unchanged)`); }
setGdOcclusion(null);
// ── 3. The plant clip (yours, 2D; someone's, placed) plays CS2's events at CS2's levels ──
log = []; c.currentTime += 3; resetVoices(); gdClip('c4', 'shot-x-initiate', .8, 1, null, 'me', 'plant', .1);
let e = log[0]; ok(e && e.id === 'c4.initiate' && e.hu === 0 && Math.abs(e.gain - .48) < 1e-6, `your plant clip's c4_initiate: c4.initiate, 2D, .48 (was the clip's raw .8): ${JSON.stringify(e)}`);
log = []; c.currentTime += 3; resetVoices(); gdClip('c4', NAMES[1], .3, 1, null, 'me', 'plant', .67);
e = log[0]; ok(e && e.id === 'c4.key' && Math.abs(e.gain - .3) < 1e-6, `your plant clip's key press: c4.keypressquiet, .3: ${JSON.stringify(e)}`);
log = []; c.currentTime += 3; resetVoices(); gdClip('c4', NAMES[1], .5, 1, null, 'me', 'draw', 0);
ok(log[0] && log[0].id === 'c4.key' && Math.abs(log[0].gain - .5) < 1e-6, 'the draw clip keeps its own clip volume (unchanged)');
// ── 4. Before / after / CS2 for a REMOTE listener (the planter's or the bomb's distance). Before (1.7.0): the world
// c4.initiate (.48 × its curve) + the plant clip placed at the planter — its c4_initiate at the clip's raw .8 on c4.key's
// curve, and 7 key presses (.3, c4.key's curve) CS2 never sends to others ("localplayeronly"). After = CS2. ──
const kc = REF['c4.keypressquiet'][1], before = hu => ({ initiate: .48 * curveGain(OV['c4.initiate'].curve, hu), clipInit: .8 * curveGain(kc, hu), key: .3 * curveGain(kc, hu) });
const db = g => g > 1e-4 ? (20 * Math.log10(g)).toFixed(1) + ' dB' : 'silent';
console.log('  HU    | plant start: before (world + clip) | after | CS2   | keys others hear: before / after / CS2 | defuse start: after = CS2');
for (let i = 0; i < D.length; i++) { const hu = D[i], b = before(hu); console.log(`  ${String(hu).padEnd(5)} | ${b.initiate.toFixed(3)} + ${b.clipInit.toFixed(3)}`.padEnd(46) + ` | ${rows['c4.initiate'][i][0].toFixed(3)} | ${rows['c4.initiate'][i][1].toFixed(3)} | ${b.key.toFixed(3)} / 0 / 0`.padEnd(30) + ` | ${rows['c4.disarm.start'][i][0].toFixed(3)} (${db(rows['c4.disarm.start'][i][0])})`); }
console.log('  behind a full wall (occ 1)  | plant start c4.initiate: 1.7.0 / now = CS2 | defuse start c4.disarmstart: 1.7.0 / now = CS2');
for (const hu of D) { const w = id => cs2At(id, hu) * Math.pow(10, -24 * Math.sqrt(OV[id].occl) / 20); console.log(`  ${String(hu).padEnd(27)} | ${w('c4.initiate').toFixed(3)} / ${cs2At('c4.initiate', hu).toFixed(3)}`.padEnd(75) + ` | ${w('c4.disarm.start').toFixed(3)} / ${cs2At('c4.disarm.start', hu).toFixed(3)}`); }
// (review) The routing in arena-ui.js bombActs (a closure in the match UI — read from its source): CS2's weapon_c4.cpp —
// others hear c4.initiate placed at the planter (never the keypad), the planter / his in-eye spectator his clip 2D, the
// defuse start at the bomb for everyone with CS2's 0.5 s block, and a start already 1.5 s old when first seen (a page
// joining or waking mid-plant) stays silent, without falling back to the synth clicks.
{ const { readFileSync } = await import('node:fs'), src = readFileSync(new URL('../dist/arena-ui.js', import.meta.url), 'utf8'), ba = src.slice(src.indexOf('function bombActs('), src.indexOf('function progBar('));
  ok(ba.length > 500, 'bombActs found in arena-ui.js');
  ok(/if \(!own\) \{ if \(now - p\.start > 1500\) \{\} else if \(!gdPlay\('c4\.initiate', \{ at, src: p\.by/.test(ba), "others: c4.initiate at the planter, once at the start (stale starts silent)");
  ok(/playClipAt\('c4', 'plant', 0, null, still, 'me'\)/.test(ba), 'the planter / in-eye spectator: the plant clip 2D');
  ok(/gdPlay\('c4\.key', \{ src: 'me' \}\)/.test(ba) && /else if \(own && now >= plantBeepAt/.test(ba) && !/gdPlay\('c4\.key', \{ at/.test(ba), 'the keypad: the planter only (c4.keypressquiet localplayeronly)');
  ok(/df\.start - defuseSndAt >= 500 && now - df\.start < 1500/.test(ba) && /else defuseClickAt = gdEvent\('c4\.disarm\.start'\)\?\.cs2 \? Infinity : now;/.test(ba), 'defuse start: CS2 block_duration .5, stale starts silent, no synth clicks then');
  ok(/gdPlay\('c4\.disarm\.start', \{ at, src: df\.by/.test(ba) && /gdPlay\('c4\.plantquiet', \{ at/.test(ba), 'defuse start and plant landing placed in the world for everyone');
  ok(/SND_UP = 20 \* 2\.54 \/ 16\.5/.test(src), "sounds at CS2's position_offset +20 HU"); }
setGdTap(null); setGdOverrides({});
console.log(`PASS: gd-bomb-sounds · ${n} checks (plant / defuse / plant-landing / beep gain = CS2's volume × mix group × curve at 0–2000 HU, the plant clip as CS2's events)`);
