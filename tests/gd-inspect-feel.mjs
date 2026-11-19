// 1.9.3 INSPECT: CS2's inspect, weapon by weapon, and the feel of tapping F.
//  1. CS2's clip table (read from the user's install — b15 inspect audit: animation/anims/viewmodel/**/lookat*.vnmclip_c,
//     viewmodel_inspects' Parameterized Clip Selectors): every item's inspect clips, their lengths, WPN_INSPECT_LOOP →
//     OUTRO windows and weights. Each row is run through fp-view.js buildAuthored on a synthetic set of those lengths:
//     the profile (blends), the variant choice by weight, the inspect's end at WPN_ACTION_COMPLETE, F held looping, a
//     re-press restarting from the start with a new roll (CS2's ForceRestart), and the cancels (a shot / swing / pin at
//     once, a reload 0.2 s, the plant 0.2 s). With GD_ASSETS_DIR (the app's imported CS2 sets) each installed set's
//     clips and manifest weights are checked against the table too (skipped otherwise — CI has no CS2 files).
//  2. fp-sounds' clip channel: CS2's stop rule for events with a length (fp_sounds_add.py e[5..7]) — faded when the
//     event ends or the clip is cut before its threshold; continuing events not at their end (a cut before the threshold still fades them); one-shots and old tables untouched; no
//     allocation per step.
//  3. the importer's reading of CNmSoundEvent (fp_sounds_add.py clip_events / stop_rule) on synthetic DATA text.
//  4. weapons.js: the viewmodel lag (sway) and the walking bob keep acting on top of an inspect; fp-view's update (tap
//     spam and the buffer run through it) allocates nothing per frame (source check).
//   node tests/gd-inspect-feel.mjs
import assert from 'node:assert/strict'; import { readFileSync, existsSync, readdirSync } from 'node:fs'; import { execFileSync } from 'node:child_process'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..') + '/';
let n = 0, skipped = 0; const ok = (name, c, d = '') => { n++; assert(c, name + (d !== '' ? ' · ' + String(d).slice(0, 400) : '')); console.log('PASS ' + name + (d !== '' ? ' · ' + String(d).slice(0, 200) : '')); };
const J = x => JSON.stringify(x);
let T = 1000; globalThis.performance = { now: () => T, mark() {}, measure() {}, getEntriesByName: () => [] };
globalThis.self ??= globalThis; globalThis.createImageBitmap ??= async () => ({ width: 1, height: 1, close() {} });
globalThis.document ??= { createElementNS: () => ({ addEventListener() {}, removeEventListener() {}, style: {} }), createElement: () => ({ getContext: () => new Proxy({}, { get: () => () => {} }) }), getElementById: () => null };
{ const w = console.warn; console.warn = (...a) => { if (!/PropertyBinding|fetch failed/.test(String(a[0]) + String(a[2] ?? ''))) w(...a); }; const l = console.log; console.log = (...a) => { if (!/^model .* fetch failed/.test(String(a.join(' ')))) l(...a); }; }
const THREE = await import('../dist/three.module.js'), F = await import('../dist/fp-view.js');
const RND = Math.random, Q = []; Math.random = () => Q.length ? Q.shift() : RND(); const pin = (...r) => { Q.length = 0; Q.push(...r); };

// ── 1. CS2's clip table [CS2] — set id: [[CS2 clip, seconds, [loop start, outro start]], …], weights ──
// (the loop's end is WPN_INSPECT_OUTRO's start — the graph's Loop transition fires on it; on the MP5-SD and the two default
// knives the outro starts a frame or two before WPN_INSPECT_LOOP's own event ends)
const L = (clip, len, a, b) => [clip, len, [a, b]];
const CS2_INSPECTS = {
  pistol: [[L('lookat01_glock', 6.43, 1.533, 3.033)], [1]], usps: [[L('lookat01_pistol', 6.43, 1.533, 3.033)], [1]], p2000: [[L('lookat01_hkp', 6.43, 1.533, 3.033)], [1]],
  p250: [[L('lookat01_p250', 6.43, 1.533, 3.033)], [1]], fiveseven: [[L('lookat01_fiveseven', 6.43, 1.533, 3.033)], [1]], cz75: [[L('lookat01_cz75a', 6.43, 1.533, 3.033)], [1]],
  tec9: [[L('lookat01_tec9', 4.83, 2.767, 4.1)], [1]], elite: [[L('lookat01_elite', 4.6, 1.4, 2.633)], [1]],
  deagle: [[L('lookat01_deagle', 5.67, 2.933, 4.267), L('lookat02_deagle', 8.5, 2.767, 3.667)], [2, 1]], revolver: [[L('lookat01_revolver', 5.83, 1.667, 5.0)], [1]],
  zeus: [[L('lookat01_taser', 6.43, 1.533, 3.033)], [1]],
  ak: [[L('lookat01_ak', 4.57, .933, 2.167), L('lookat03_ak', 7.6, 1.133, 4.933)], [5, 1]], m4: [[L('lookat01_m4a4', 5.3, 1.533, 3.033)], [1]], m4s: [[L('lookat01_rifle', 5.3, 1.533, 3.033)], [1]],
  aug: [[L('lookat01_aug', 4.33, 1.067, 2.6)], [1]], sg553: [[L('lookat01_sg556', 4.33, 1.067, 2.6)], [1]], famas: [[L('lookat01_famas', 4.33, .9, 2.433)], [1]], galil: [[L('lookat01_galilar', 4.57, .933, 2.167)], [1]],
  sniper: [[L('lookat01_awp', 5.0, 1.033, 2.9)], [1]], ssg08: [[L('lookat01_ssg08', 5.3, 1.467, 2.9)], [1]], scar20: [[L('lookat01_scar20', 5.3, 1.467, 2.9)], [1]], g3sg1: [[L('lookat01_g3sg1', 4.4, .867, 2.4)], [1]],
  mac10: [[L('lookat01_mac10', 5.27, 3.1, 4.433)], [1]], mp9: [[L('lookat01_mp9', 7.33, 1.533, 3.033)], [1]], mp7: [[L('lookat01_mp7', 6.67, 1.533, 3.033)], [1]], smg: [[L('lookat01_mp5sd', 7.67, 2.2, 4.667)], [1]],
  ump45: [[L('lookat01_ump45', 6.83, 1.533, 3.033)], [1]], p90: [[L('lookat01_p90', 5.33, 1.5, 2.933)], [1]], bizon: [[L('lookat01_bizon', 4.33, 1.067, 2.6)], [1]],
  shotgun: [[L('lookat01_nova', 5.6, 3.2, 4.767)], [1]], xm1014: [[L('lookat01_xm1014', 4.57, 1.0, 2.167)], [1]], mag7: [[L('lookat01_mag7', 4.23, .633, 1.767)], [1]], sawedoff: [[L('lookat01_sawedoff', 5.77, 1.333, 3.0)], [1]],
  lmg: [[L('lookat01_m249', 6.87, 1.867, 4.0)], [1]], negev: [[L('lookat01_negev', 6.87, 1.867, 4.0)], [1]],
  he: [[L('lookat01_hegrenade', 5.8, 2.9, 4.7), L('lookat02_hegrenade', 3.0, .633, 1.967)], [2, 1]], flash: [[L('lookat01_flashbang', 5.8, 2.9, 4.7), L('lookat02_flashbang', 4.43, 1.3, 3.5)], [2, 1]],
  smoke: [[L('lookat01_smoke', 7.07, 1.4, 5.167), L('lookat02_smoke', 3.07, 1.033, 2.4)], [2, 1]], decoy: [[L('lookat01_grenade', 7.03, 1.433, 4.7), L('lookat02_grenade', 4.03, 1.1, 2.467)], [2, 1]],
  molotov: [[L('lookat01_molotov', 5.37, 1.133, 3.7), L('lookat02_molotov', 4.77, 1.7, 3.1)], [2, 1]], incendiary: [[L('lookat01_incendiary', 5.27, 1.0, 4.667), L('lookat02_incendiary', 3.53, 1.533, 2.867)], [2, 1]],
  c4: [[L('lookat01_c4', 4.1, .5, 3.2), L('lookat02_c4', 4.1, 2.2, 3.033), L('lookat03_c4', 3.87, 1.5, 1.9)], [2, 1, 1]],
  knife: [[L('lookat01_knife', 6.2, 1.367, 5.033)], [1]], 'knife-t': [[L('lookat01_default_t', 6.2, 1.367, 5.0)], [1]], bayonet: [[L('lookat01_bayonet', 6.2, 1.333, 5.067)], [1]],
  flip: [[L('lookat01_flip', 6.2, 1.3, 5.0)], [1]], m9: [[L('lookat01_m9', 6.2, 1.333, 5.0)], [1]], karambit: [[L('lookat01_karambit', 4.87, 1.767, 3.433)], [1]],
  butterfly: [[L('lookat01_butterfly', 4.1, 1.033, 2.7), L('lookat02_butterfly', 4.5, 1.433, 3.1), L('lookat03_butterfly', 4.87, 1.767, 3.433)], [2, 1, 1]],
  talon: [[L('lookat01_talon', 4.87, 1.767, 3.4), L('lookat02_talon', 2.7, .767, 1.833)], [1, 1]], skeleton: [[L('lookat01_skeleton', 6.13, 1.2, 5.567), L('lookat02_skeleton', 2.27, .967, 1.4)], [2, 1]],
  nomad: [[L('lookat01_outdoor', 5.0, 1.333, 3.867), L('lookat02_outdoor', 6.2, 1.333, 5.067)], [2, 1]], stiletto: [[L('lookat01_stiletto', 4.0, 2.367, 3.433), L('lookat02_stiletto', 5.0, 1.333, 4.6)], [2, 1]],
};
const ids = Object.keys(CS2_INSPECTS), NADE = new Set(['he', 'flash', 'smoke', 'decoy', 'molotov', 'incendiary']), KNIFE = new Set(['knife', 'knife-t', 'bayonet', 'flip', 'm9', 'karambit', 'butterfly', 'talon', 'skeleton', 'nomad', 'stiletto']);
ok('the table: 53 sets — 11 pistols and the Zeus, 7 rifles, 4 snipers, 7 SMGs, 6 heavy, 6 grenades, the C4, 11 knives; every row\'s weights one per clip, every loop inside its clip', ids.length === 53 && ids.every(id => { const [c, w] = CS2_INSPECTS[id]; return c.length === w.length && c.every(([, len, [a, b]]) => a > 0 && b > a && b < len); }));
const nm = i => i ? 'inspect' + (i + 1) : 'inspect';
const mkSet = id => { const [c, w] = CS2_INSPECTS[id], dur = { idle: 1, draw: 1, fire: .4, reload: 2, light: .6, prime: .5, plant: 3.2 }, t = {};
  c.forEach(([, len, loop], i) => { dur[nm(i)] = len; t[nm(i)] = { loop }; });
  const names = Object.keys(dur), sc = new THREE.Group(), b = new THREE.Bone(); b.name = 'hand_R'; sc.add(b);
  return F.buildAuthored({ scene: sc, animations: names.map(k => new THREE.AnimationClip(k, dur[k], [new THREE.VectorKeyframeTrack('hand_R.position', [0, dur[k]], [0, 0, 0, 0, 0, 1])])) }, null, id, null, null, { variants: { inspect: w, t } }); };
const step = (s, sec, each = null) => { for (let left = sec; left > 1e-9; left -= 1 / 60) { const dt = Math.min(left, 1 / 60); T += dt * 1000; s.update(dt); each?.(s); } };
const wOf = (s, name) => { let w = 0; for (const a of s.liveActions) if (a.getClip().name === name) w = Math.max(w, a.getEffectiveWeight()); return w; };
const bad = { prof: [], pick: [], end: [], hold: [], re: [], cancel: [] };
for (const id of ids) { const [c, w] = CS2_INSPECTS[id], s = mkSet(id), P = F.INSPECT_PROFILES[F.inspectProfile(id)], W = w.reduce((a, b) => a + b, 0);
  // the profile: the right restart blend for the item [CS2]
  const wantRe = id === 'butterfly' || id === 'talon' || id === 'karambit' ? .2 : .3; if (P.re[0] !== wantRe || P.re[1] !== 'ioq' || P.reForce !== !(id === 'butterfly' || id === 'talon')) bad.prof.push(id);
  // the variant choice: a press from idle at r = (k + .5) / K picks each clip in proportion to its weight
  const K = 24, got = new Array(c.length).fill(0); for (let k = 0; k < K; k++) { s.hold(id, { draw: false }); s.update(0); pin((k + .5) / K); s.inspect('F'); got[Math.max(0, +(s.inspectClip.slice(7) || 1) - 1)]++; }
  if (got.some((g, i) => Math.abs(g / K - w[i] / W) > 1.01 / K)) bad.pick.push(id + ' ' + J(got));
  // each clip's end: the inspect blends out at WPN_ACTION_COMPLETE (its length − 0.1 s), on the animation clock
  c.forEach(([, len], i) => { s.hold(id, { draw: false }); s.update(0); let r = 0; for (let k = 0; k <= i; k++) r += w[k]; pin((r - w[i] / 2) / W); s.inspect('F'); let end = -1; const c0 = s.clock;
    step(s, len + .3, q => { if (end < 0 && !q.inspectActive) end = q.clock - c0; }); if (s.inspectClip !== nm(i) || Math.abs(end - (len - .1)) > 1.5 / 60 || s.clipNow !== 'idle') bad.end.push(`${id}:${nm(i)} ${end}`); });
  // F held: round the first clip's loop and still on screen past its length; let go: the outro, then idle
  s.hold(id, { draw: false }); s.update(0); s.inspectHold(true); pin(0); s.inspect('F'); step(s, c[0][1] + 1); const held = s.inspectActive && s.inspectLoops >= 1; s.inspectHold(false); step(s, c[0][1] + .5);
  if (!held || s.clipNow !== 'idle') bad.hold.push(id);
  // a re-press past the first second: ForceRestart — back to the start of a new roll, the restart blend
  s.hold(id, { draw: false }); s.update(0); pin(0); s.inspect('F'); step(s, 1.2); const rs = s.inspectRestarts; pin(.999); const r = s.inspect('F'); step(s, 1 / 60);
  if (!(r > 0) || s.inspectRestarts !== rs + 1 || s.clipTime > .05 || s.inspectClip !== nm(c.length - 1) || !s.blending) bad.re.push(id);
  // the cancels: a gun's shot (0 s) and reload (0.2 s Linear); a knife's swing, a grenade's pin (0 s); the C4's plant (0.2 s)
  s.hold(id, { draw: false }); s.update(0); pin(0); s.inspect('F'); step(s, 1);
  if (KNIFE.has(id)) { s.swing('light'); if (s.clipNow !== 'light' || s.blending) bad.cancel.push(id + ' swing'); }
  else if (NADE.has(id)) { s.prime(); if (s.clipNow !== 'prime' || s.blending) bad.cancel.push(id + ' pin'); }
  else if (id === 'c4') { s.plant(0); step(s, .1); if (s.clipNow !== 'plant' || Math.abs(wOf(s, 'plant') - .5) > .1) bad.cancel.push(id + ' plant'); }
  else { s.fire(); const f0 = s.clipNow === 'fire' && !s.blending; step(s, .6); s.inspect('F'); step(s, 1); s.reload(2000); step(s, .1); if (!f0 || s.clipNow !== 'reload' || Math.abs(wOf(s, 'reload') - .5) > .1) bad.cancel.push(id + ' fire/reload'); } }
ok('every set\'s blend profile: restart 0.30 s InOutQuad, the Butterfly / Talon 0.20 s not forcible, the Karambit 0.20 s forced [CS2]', !bad.prof.length, J(bad.prof));
ok('every set picks its variants by CS2\'s weights (2 : 1 Deagle spin 1 in 3, AK 5 : 1, Butterfly / C4 2 : 1 : 1, Talon 1 : 1, grenades 2 : 1)', !bad.pick.length, J(bad.pick));
ok('every clip of every set plays CS2\'s length — the inspect ends at WPN_ACTION_COMPLETE (length − 0.1 s) on the animation clock', !bad.end.length, J(bad.end));
ok('every set: F held goes round its WPN_INSPECT_LOOP past the clip\'s length; let go, its outro, then idle', !bad.hold.length, J(bad.hold));
ok('every set: F again restarts from the start with a new roll (the last variant pinned), crossfaded [CS2 ForceRestart]', !bad.re.length, J(bad.re));
ok('every set\'s cancels: a shot, a swing, a pin at once (0 s); a reload and the plant blend in over 0.2 s', !bad.cancel.length, J(bad.cancel));

// the app's installed sets (GD_ASSETS_DIR): their inspect clips at CS2's length (± 0.045 s: the MAG-7 and the Skeleton's
// lookat02 are one frame short — b15 audit) and the manifest's weights as CS2's
{ const A = process.env.GD_ASSETS_DIR, man = A && existsSync(A + '/manifest.json') ? JSON.parse(readFileSync(A + '/manifest.json', 'utf8')) : null;
  if (!man) { skipped++; console.log('SKIP: installed sets · no imported CS2 sets (set GD_ASSETS_DIR)'); }
  else { const glbDur = f => { const b = readFileSync(f), len = b.readUInt32LE(12), g = JSON.parse(b.subarray(20, 20 + len).toString()), o = {}; for (const a of g.animations || []) { let d = 0; for (const s of a.samplers) d = Math.max(d, g.accessors[s.input].max?.[0] || 0); o[a.name] = d; } return o; };
    const off = [], missing = []; let clips = 0;
    for (const id of ids) { const e = man.models?.viewmodels?.['cs2_' + id], f = e && A + '/' + e.file; if (!e || !existsSync(f)) { missing.push(id); continue; } const d = glbDur(f), [c, w] = CS2_INSPECTS[id];
      const nw = x => { const t = x.reduce((a, b) => a + b, 0); return J(x.map(v => Math.round(v / t * 1000))); };   // (a single clip's weight is whatever the selector's first option had — [2])
      if (nw(e.variants?.inspect || [1]) !== nw(w)) off.push(`${id} weights ${J(e.variants?.inspect)}`);
      c.forEach(([clip, len, loop], i) => { clips++; const g = d[nm(i)], lp = e.variants?.t?.[nm(i)]?.loop; if (!(Math.abs(g - len) <= .045)) off.push(`${id}:${nm(i)} ${g} vs ${len} (${clip})`); if (lp && (Math.abs(lp[0] - loop[0]) > .01 || Math.abs(lp[1] - loop[1]) > .01)) off.push(`${id}:${nm(i)} loop ${J(lp)}`); }); }
    ok(`installed sets (${A}): every inspect clip at CS2's length, loop and weights`, !off.length && !missing.length, `${clips} clips · off ${J(off)} · missing ${J(missing)}`);
    // their inspect sounds carry CS2's stop rule (fp_sounds_add.py --only inspect, 1.9.3)
    const fs = man.models?.fpSounds || {}; let withLen = 0, all = 0; for (const id of ids) for (const [k, cl] of Object.entries(fs[id] || {})) if (k.startsWith('inspect')) for (const e of cl.ev) { all++; if (e.length >= 8) withLen++; }
    if (withLen) ok('installed inspect sounds: events with a length carry [seconds, continue, threshold] (e[5..7])', withLen > 50 && withLen < all, `${withLen} of ${all}`); else { skipped++; console.log('SKIP: installed inspect sounds have no stop rule yet (re-run tools/cs2-fp/fp_sounds_add.py --only inspect)'); }
    if (withLen) { const { VOICES } = await import('../dist/fp-sounds.js'); let contCut = 0, most = 0, where = ''; for (const [id, set] of Object.entries(fs)) for (const [k, cl] of Object.entries(set || {})) { const ev = (cl?.ev || []).filter(e => e.length >= 8 && e[5] > 0); if (k.startsWith('inspect')) contCut += ev.filter(e => e[6] && e[7] >= 0 && e[7] < 1).length; for (const e of ev) { const n = ev.filter(f => f[0] <= e[0] && f[0] + f[5] > e[0]).length; if (n > most) { most = n; where = id + ':' + k; } } }
      ok(`installed sounds: continue and threshold are independent fields (continuing inspect events with a threshold below 1 — a cut before it fades them); at most ${VOICES} voices with a length at once in any clip`, contCut > 0 && most <= VOICES, `${contCut} continuing with threshold < 1 · most at once ${most} (${where})`); } } }

// ── 2. fp-sounds: CS2's stop rule ──
{ const S = await import('../dist/fp-sounds.js'), SB = await import('../dist/sound-bank.js');
  S.setClipSounds({ zz: { inspect: { dur: 4, ev: [[.1, ['a'], 1, 1, 0, 1, 0, .9], [.2, ['b'], 1, 1, 0, 1, 1, .9], [.3, ['c'], 1, 1, 0], [.4, ['d'], 1, 1, 0, .2, 0, .9], [.5, ['e'], 1, 1, 0, .4, 0, .5]] }, inspect2: { dur: 2, ev: [[.1, ['f'], 1, 1, 0]] }, old: { dur: 2, ev: [[.1, ['g'], 1, 1, 0]] } } }); S.setClipReady(() => true);
  const faded = [], voice = n => ({ n }); const ch = S.createClipChannel(e => SB.noteVoice(voice(e[1][0]), {}), (s, g, sec) => faded.push(s.n + '@' + sec));
  ch.start('zz', 'inspect', 0, 0); ch.step(450); const v0 = ch.voices; ch.step(650); const f1 = faded.join();
  ok('a voice whose event has a length is kept (a, b, d — c is a one-shot); d (0.2 s, may not continue) fades at its end (0.6 s) over 0.05 s', v0 === 3 && f1 === 'd@0.05', `${v0} ${f1}`);
  ch.step(750); ch.stop(); const f2 = faded.join();
  ok('the clip cut at 0.75 s: a (no continue, cut before 0.1 + 0.9 × 1 s) and b (continues past its end, but cut before 0.2 + 0.9 × 1 s: the threshold is its own field) fade; e (0.5 → 0.9 s, past its threshold 0.5 + 0.5 × 0.4 = 0.7) plays out', f2 === 'd@0.05,a@0.05,b@0.05' && ch.voices === 0, f2);
  faded.length = 0; S.setClipSounds({ zz: { inspect: { dur: 4, ev: [[.1, ['k'], 1, 1, 0, .3, 1, .5]] } } }); ch.start('zz', 'inspect', 0, 0); ch.step(500); const fk = faded.join(); ch.stop();
  ok('a continuing event (k, 0.3 s, continue) is not faded at its end — and, past its end, not by a cut either', fk === '' && faded.length === 0 && ch.voices === 0, faded.join());
  S.setClipSounds({ zz: { inspect: { dur: 4, ev: [[.1, ['a'], 1, 1, 0, 1, 0, .9], [.2, ['b'], 1, 1, 0, 1, 1, .9], [.3, ['c'], 1, 1, 0], [.4, ['d'], 1, 1, 0, .2, 0, .9], [.5, ['e'], 1, 1, 0, .4, 0, .5]] }, inspect2: { dur: 2, ev: [[.1, ['f'], 1, 1, 0]] }, old: { dur: 2, ev: [[.1, ['g'], 1, 1, 0]] } } });
  faded.length = 0; ch.start('zz', 'inspect', 0, 0); ch.step(150); ch.start('zz', 'inspect2', 0, 200);
  ok('F again (a new clip on the channel): the old clip\'s voice faded — a@0.05 — the new clip\'s sounds from its start', faded.join() === 'a@0.05' && ch.playing, faded.join());
  faded.length = 0; ch.start('zz', 'old', 0, 0); ch.step(500); ch.stop();
  ok('a table from before (five-long events): nothing kept, nothing faded', faded.length === 0 && ch.voices === 0);
  faded.length = 0; S.setClipSounds({ zz: { inspect: { dur: 9, ev: Array.from({ length: 12 }, (_, i) => [i * .1, ['v' + i], 1, 1, 0, 5, 0, .9]) } } }); ch.start('zz', 'inspect', 0, 0); ch.step(1500); const nv = ch.voices; ch.stop();
  ok(`at most ${S.VOICES} voices kept (fixed slots): each voice past it lets the oldest kept voice go by the cut rule (faded, not left playing untracked) — 12 faded in all`, nv === S.VOICES && faded.length === 12 && faded.slice(0, 4).join() === 'v0@0.05,v1@0.05,v2@0.05,v3@0.05', `${nv} ${faded.length} ${faded.slice(0, 4).join()}`);
  faded.length = 0; S.setClipSounds({ zz: { inspect: { dur: 9, ev: Array.from({ length: 10 }, (_, i) => [i * .1, ['v' + i], 1, 1, 0, i === 1 ? .05 : 5, 0, .9]) } } }); ch.start('zz', 'inspect', 0, 0); ch.step(500); ch.step(1000); const fo = faded.join(); ch.stop();
  ok(`voices ending out of order: v1 lets go at its end, v8 takes its free slot, and v9 (all ${S.VOICES} busy) lets go the oldest — v0, not the ring's next slot (v2)`, fo === 'v1@0.05,v0@0.05', fo);
  const src = readFileSync(ROOT + 'dist/fp-sounds.js', 'utf8'), st = src.slice(src.indexOf('    step(t = performance.now()) {'), src.indexOf('  };\n}', src.indexOf('    step(t = performance.now()) {'))), cut = src.slice(src.indexOf('  const cutAll'), src.indexOf('  return {', src.indexOf('  const cutAll')));
  ok('the channel\'s step / cut / ends make nothing per call (no array, object, closure or new)', st.length > 50 && !/\[\s*\]|\{\s*\}|=>|new /.test(st) && !/\[\s*\]|\{\s*\}|new /.test(cut.replace(/=> \{/g, '')), st.length);
  ok('sound-bank / gd-sounds hand fp-sounds the voice they started (noteVoice), gd-sounds never a child layer\'s', /src\.start\(t\); noteVoice\(src, g\)/.test(readFileSync(ROOT + 'dist/sound-bank.js', 'utf8')) && readFileSync(ROOT + 'dist/gd-sounds.js', 'utf8').includes('if (!o.layer) noteVoice(s, g)')); }

// ── 3. the importer's reading (fp_sounds_add.py) ──
{ const p = ROOT + 'tools/cs2-fp/fp_sounds_add.py', src = readFileSync(p, 'utf8'), a = src.indexOf('def clip_events('), b = src.indexOf('FP = {}');
  const ev = (s, d, nm, co, th) => `\t\t{\n\t\t\t_class = "CNmSoundEvent"\n\t\t\tm_flStartTime = \n\t\t\t{\n\t\t\t\tm_flValue = ${s}\n\t\t\t}\n\t\t\tm_flDuration = \n\t\t\t{\n\t\t\t\tm_flValue = ${d}\n\t\t\t}\n\t\t\tm_syncID = ""\n\t\t\tm_relevance = "ClientOnly"\n\t\t\tm_name = "${nm}"\n\t\t\tm_position = "EntityEyePos"\n\t\t\tm_bContinuePlayingSoundAtDurationEnd = ${co}\n\t\t\tm_flDurationInterruptionThreshold = ${th}\n\t\t},`;
  const DATA = `{\n\tm_flDuration = 4.0\n\tm_events = \n\t[\n${ev(.25, 0, 'X.Tap', 'false', .9)}\n${ev(.5, .125, 'X.Spin', 'false', .8)}\n${ev(.75, .25, 'X.Cloth', 'true', .9)}\n\t]\n}`;
  const PY = `import re, json, sys\nsrc = sys.stdin.read(); D = ${J(DATA)}\nns = {'re': re, 'os': __import__('os'), 'H': '/x', 'DUMP': '/x', 'dump': lambda rel, out: D}\nexec(src, ns)\ndur, ev = ns['clip_events']('/x/export/clips/a.glb')\nprint(json.dumps([dur, ev, [ns['stop_rule'](fd, co, th, dur) for _, _, fd, co, th in ev]]))`;
  const out = JSON.parse(execFileSync('python3', ['-I', '-c', PY], { input: src.slice(a, b), encoding: 'utf8' }));
  ok('fp_sounds_add.py: each CNmSoundEvent\'s start, name, length (a fraction of the clip), continue flag and threshold; e[5..7] only for events with a length', out[0] === 4 && J(out[1][0]) === J([.25, 'X.Tap', 0, false, .9]) && J(out[2]) === J([[], [.5, 0, .8], [1, 1, .9]]), J(out));
  ok('fp_sounds_add.py: --only <prefix> writes only those clips (the inspects), the rest of a set\'s entry kept', src.includes("ONLY = opt('--only', '')") && src.includes('if ONLY and not name.startswith(ONLY): continue')); }

// ── 4. weapons.js: sway and bob on top of an inspect; no per-frame allocation in fp-view ──
{ const { createWeapons } = await import('../dist/weapons.js'), W = await import('../dist/weapons-data.js');
  const s = mkSet('deagle'); F.setAuthoredForTest('deagle', s); const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(74, 1.6, .1, 1000); scene.add(camera); const aim = { pitch: 0, yaw: 0 }, mv = { speed: 0 };
  const P = createWeapons({ scene, camera, effects: { shoot() {}, shootAt() {} }, arsenal: () => ['deagle', 'knife'], report: () => {}, canFire: () => true, targets: () => [], aim: () => aim, move: () => ({ speed: mv.speed, max: 215 * W.HU, onGround: true, landedAgo: 9 }) });
  const frames = (sec, f = null) => { for (let left = sec * 1000; left > 1e-6; left -= 1000 / 60) { const dt = Math.min(left, 1000 / 60); T += dt; f?.(); P.update(dt / 1000); } };
  P.equip('deagle'); frames(1.2); pin(0); P.inspectHeld(true); P.inspect('F'); P.inspectHeld(false); frames(.5);
  const view = camera.children.find(c => c.name === 'gun-hand')?.children[0], r0 = view?.rotation.y; frames(.1, () => { aim.yaw += .01; }); const r1 = view?.rotation.y;
  ok('the viewmodel lag (sway) acts on top of an inspect: turning while inspecting swings the view', P.inspecting && view && Math.abs(r1 - r0) > 1e-3, `${r0} → ${r1}`);
  const b0 = s.root.position.clone(); mv.speed = 215 * W.HU; frames(.4); const moved = s.root.position.distanceTo(b0);
  ok('the walking bob acts on top of an inspect (the set root, after the clips): walking moves it, the inspect plays on', P.inspecting && moved > 1e-3 && s.clipNow.startsWith('inspect'), moved);
  F.setAuthoredForTest('deagle', null);
  const src = readFileSync(ROOT + 'dist/fp-view.js', 'utf8'), u = src.slice(src.indexOf('    update(dt, speed = 0) {'), src.indexOf('// Restrained layers on top'));
  ok('fp-view update (tap spam runs through it every frame): no array / object / closure made per frame — the buffered press fires through the same reused state', u.includes('pendTail') && !/\[\s*\]|\{\s*\}|=>|new /.test(u.replace(/\/\/[^\n]*/g, '').replace(/\/\*.*?\*\//g, ''))); }

console.log(`PASS: gd-inspect-feel · ${n} checks${skipped ? ` (${skipped} skipped)` : ''} (CS2's clip table per set — lengths, loops, weights, restart, hold, cancels; the inspect sounds' stop rule; the importer's reading; sway and bob over an inspect)`);
