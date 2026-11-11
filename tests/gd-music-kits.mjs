// Global Defensive · a music kit's tracks as CS2 plays them (dist/gd-sounds.js musicStart / gdStopMusic), against a
// recording stand-in for Web Audio (nothing is heard; stand-in "imported" files are shipped names the bank can fetch):
//  · StartRound loops between its file's startpoint and endpoint (the second file its own points), its initial fade
//    (1 → .5 from 4 to 12 s) scheduled, no stop of its own — it sounds until stopped;
//  · StartAction starts at its startpoint and fades out from stop_at_time 10 over its 3 s fade-out, then stops;
//  · a new track fades the last over that one's own fade-out (CS2's stop_music; MIX.music 2: they overlap, no 0.1 s
//    steal), gdStopMusic fades over the track's own fade-out, musicNow names the role sounding;
//  · the match's start decodes only YOUR kit's round-end and freeze tracks (never every imported kit: ~60 MB each).
//   node tests/gd-music-kits.mjs
import assert from 'node:assert/strict';
let n = 0; const ok = (c, m) => { assert(c, m); n++; if (process.env.V) console.log('  ok ' + m); };
class Param { constructor(v) { this.value = v; this.ev = []; } setValueAtTime(v, t) { this.ev.push(['set', v, t]); this.value = v; return this; } linearRampToValueAtTime(v, t) { this.ev.push(['ramp', v, t]); return this; } exponentialRampToValueAtTime() { return this; } cancelScheduledValues(t) { this.ev.push(['cancel', t]); return this; } setTargetAtTime() { return this; } }
class Node { constructor(c, kind) { this.ctx = c; this.kind = kind; this.out = []; this.channelCount = 2; this.channelCountMode = 'max'; } connect(d) { this.out.push(d); return d; } disconnect() {} }
const fakeBuffer = (ch, len, sr) => { const data = Array.from({ length: ch }, () => new Float32Array(len)); return { numberOfChannels: ch, length: len, sampleRate: sr, duration: len / sr, getChannelData: i => data[i], copyToChannel: (s, i) => data[i].set(s) }; };
class FakeCtx {
  constructor() { this.currentTime = 0; this.sampleRate = 48000; this.state = 'running'; this.started = []; this.destination = new Node(this, 'dest');
    const P = v => new Param(v); this.listener = { positionX: P(0), positionY: P(0), positionZ: P(0), forwardX: P(0), forwardY: P(0), forwardZ: P(-1), upX: P(0), upY: P(1), upZ: P(0) }; }
  resume() {}
  createBufferSource() { const s = new Node(this, 'src'); s.playbackRate = new Param(1); s.buffer = null; s.loop = false; s.loopStart = 0; s.loopEnd = 0; s.start = (t, off = 0) => { s.t0 = t; s.off = off; this.started.push(s); }; s.stop = t => { s.stopAt = t; }; return s; }
  createGain() { const g = new Node(this, 'gain'); g.gain = new Param(1); return g; }
  createBiquadFilter() { const f = new Node(this, 'biquad'); f.type = 'lowpass'; f.frequency = new Param(350); f.Q = new Param(1); f.gain = new Param(0); return f; }
  createPanner() { const p = new Node(this, 'panner'); Object.assign(p, { positionX: new Param(0), positionY: new Param(0), positionZ: new Param(0) }); return p; }
  createDynamicsCompressor() { const d = new Node(this, 'comp'); for (const k of ['threshold', 'knee', 'ratio', 'attack', 'release']) d[k] = new Param(0); return d; }
  createWaveShaper() { return new Node(this, 'shaper'); }
  createConvolver() { return new Node(this, 'conv'); }
  createDelay() { const d = new Node(this, 'delay'); d.delayTime = new Param(0); return d; }
  createBuffer(ch, len, sr) { return fakeBuffer(ch, len, sr); }
  decodeAudioData() { return Promise.resolve(fakeBuffer(1, 48000 * 36, 48000)); }   // (every file 36 s: longer than StartRound's loop end)
}
globalThis.AudioContext = FakeCtx; globalThis.localStorage ??= { getItem: () => null, setItem() {} };
const fetched = []; globalThis.fetch = async url => { fetched.push(String(url)); return { ok: true, arrayBuffer: async () => new ArrayBuffer(8), json: async () => ({}) }; };
const SA = await import('../dist/spatial-audio.js'), G = await import('../dist/gd-sounds.js'), { ready, want, SHIPPED } = await import('../dist/sound-bank.js');
const { gdPlay, gdEvent, setGdOverrides, setMusicKits, setMusicKitPref, gdStopMusic, musicNow, MIX, gdPrewarm, resetVoices } = G;
const c = SA.audioCtx(); SA.setListener({ position: { x: 0, y: 0, z: 0 }, quaternion: { x: 0, y: 0, z: 0, w: 1 }, parent: null });
const F = [...SHIPPED].filter(x => /^shot-/.test(x)), file = i => F[i];
const OV = { 'music.start@kitA_01': { files: [file(0), file(1)], vol: .9, pts: [[.517, 33.62], [3.903, 19.514]], loop: true, fadeIn: [4, 12, 1, .5], fadeOut: 1.5 },
  'music.action@kitA_01': { files: [file(2)], vol: .9, pts: [[.01, 0]], loop: true, stopAt: 10, fadeIn: [4, 12, 1, .2], fadeOut: 3 },
  'music.won@kitA_01': { files: [file(3)], vol: 1, loop: true, fadeOut: 1.6 }, 'music.lost@kitA_01': { files: [file(4)], vol: 1 }, 'music.mvp@kitA_01': { files: [file(5)], vol: .9 },
  'music.bomb@kitA_01': { files: [file(6)], vol: .8 }, 'music.won@kitB_01': { files: [file(7)], vol: 1 }, 'music.start@kitB_01': { files: [file(8)], vol: .9 } };
setGdOverrides(OV); setMusicKits(['kitA_01', 'kitB_01']); setMusicKitPref('kitA_01');
await want(Object.values(OV).flatMap(o => o.files)); ok(Object.values(OV).every(o => o.files.every(ready)), 'stand-in files decoded');
ok(MIX.music === 2, 'the music mix holds 2 voices: a fading track under the new one');
const last = () => c.started[c.started.length - 1], gainOf = s => s.out[0].gain;
// StartRound: a loop between its file's own points, the initial fade, no stop.
c.currentTime = 10; resetVoices(); gdPlay('music.start@kitA_01', { name: file(1) }); let s = last();
ok(s.loop && s.loopStart === 3.903 && s.loopEnd === 19.514 && s.off === 3.903 && s.stopAt === undefined, 'StartRound: the 2nd file loops between its own points, from its start point, until stopped');
{ const ev = gainOf(s).ev, g = .9 * G.CAT_LEVEL.music; ok(ev.some(e => e[0] === 'set' && Math.abs(e[2] - 14) < 1e-9) && ev.some(e => e[0] === 'ramp' && Math.abs(e[1] - g * .5) < 1e-6 && Math.abs(e[2] - 22) < 1e-9), 'its initial fade: full to 4 s, ½ by 12 s: ' + JSON.stringify(ev)); }
ok(musicNow() === 'start', 'musicNow: start');
// StartAction: the new track fades StartRound over StartRound's own 1.5 s; StartAction ends itself (10 s, then 3 s fade).
c.currentTime = 30; gdPlay('music.action@kitA_01'); const a = last();
{ const ev = gainOf(s).ev; ok(ev.some(e => e[0] === 'ramp' && e[1] === 0 && Math.abs(e[2] - 31.5) < 1e-9) && Math.abs(s.stopAt - 31.52) < 1e-9, 'a new track fades the last over its own fade-out (StartRound 1.5 s)'); }
ok(!a.loop && Math.abs(a.off - .01) < 1e-9 && Math.abs(a.stopAt - 43.02) < 1e-9 && gainOf(a).ev.some(e => e[0] === 'ramp' && e[1] === 0 && Math.abs(e[2] - 43) < 1e-9), 'StartAction: no loop (no end point), fades out from 10 s over 3 s and stops');
ok(musicNow() === 'action' && !s.stopped, 'the role sounding: action');
c.currentTime = 44; ok(musicNow() === null, 'after its stop: nothing sounding');
// The round's end: won (1.6 s fade-out) stopped by gdStopMusic over its own fade.
gdPlay('music.won@kitA_01'); const w = last(); ok(!w.loop && w.off === 0, 'WonRound: plays once (loop_track with no end point)');
c.currentTime = 46; ok(gdStopMusic() === true && Math.abs(w.stopAt - (46 + 1.6 + .02)) < 1e-9 && musicNow() === null, 'gdStopMusic: faded over the track\'s own 1.6 s');
ok(gdStopMusic() === false, 'nothing left to stop');
// b5: a countdown cue reached late starts that far in (o.off: every LAN computer on the same bar); StartAction's stop time
// and fade stay on its own clock (a cue 4 s late stops at 6 s from now, not 10).
c.currentTime = 50; gdPlay('music.bomb@kitA_01', { off: 2.5 }); const k = last(); ok(Math.abs(k.off - 2.5) < 1e-9 && Math.abs(k.t0 - 50) < 1e-9, 'a late cue: started 2.5 s into the track · off ' + k.off);
c.currentTime = 60; gdPlay('music.action@kitA_01', { off: 4 }); const a2 = last(); ok(Math.abs(a2.off - 4.01) < 1e-9 && Math.abs(a2.stopAt - 69.02) < 1e-9, 'StartAction 4 s late: from 4 s in, its stop_at_time still at its own 10 s (fade to 69 s) · ' + a2.stopAt);
c.currentTime = 80; gdPlay('music.start@kitA_01', { name: file(1), off: 3 }); ok(last().off === 3.903, 'a looping track ignores the offset (its loop start)'); gdStopMusic();
// The match's start: only your kit's round-end and freeze tracks are decoded (files not decoded yet: F[20…]).
setGdOverrides({ ...OV, 'music.lost@kitA_01': { files: [file(20)] }, 'music.won@kitC_01': { files: [file(21)] }, 'music.start@kitC_01': { files: [file(22)] }, 'music.bomb@kitA_01': { files: [file(23)] } }); setMusicKits(['kitA_01', 'kitB_01', 'kitC_01']);
ok(['won', 'lost', 'mvp', 'start', 'action'].map(ro => G.kitEvent(ro)).join() === 'music.won@kitA_01,music.lost@kitA_01,music.mvp@kitA_01,music.start@kitA_01,music.action@kitA_01', 'your kit\'s ids');
fetched.length = 0; gdPrewarm(); for (let i = 0; i < 50 && !fetched.some(u => u.includes(file(20))); i++) await new Promise(r => setTimeout(r, 5));
ok(fetched.some(u => u.includes(file(20))), 'prewarm: your kit\'s LostRound asked for');
ok(!fetched.some(u => u.includes(file(21)) || u.includes(file(22))), 'prewarm: no other kit\'s files');
ok(!fetched.some(u => u.includes(file(23))), 'prewarm: the live round\'s tracks (BombPlanted …) not yet — the freeze asks for them');
fetched.length = 0; await G.wantKit(['bomb']); ok(fetched.some(u => u.includes(file(23))), '…and the freeze\'s wantKit does');
setGdOverrides({}); setMusicKits([]);
console.log(`PASS: gd-music-kits · ${n} checks (StartRound loop points and fade, StartAction stop_at_time, a track fades the last over its own fade-out, gdStopMusic, musicNow, prewarm only your kit)`);
