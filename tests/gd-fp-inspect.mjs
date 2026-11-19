// v53 INSPECT (item 2c): CS2's draw and inspect variants for every knife, gun, grenade and the C4.
//  1. the importer (tools/cs2-fp/export_missing.py, its pure parts on synthetic KV3 — no Valve data): a view-model
//     graph's Parameterized Clip Selectors read (weights, m_bIgnoreInvalidOptions, no weights = even), the variants named
//     by weight (draw, draw2…; inspect, inspect2, inspect3; inspectdraw<N> beside inspect<N>) in place of the old picks,
//     the clip windows from a clip's DATA block (WPN_BLOCK_INSPECT, WPN_INSPECT_LOOP → OUTRO, USE_DRAW_VERSION, seconds),
//     the manifest entry numbers only; every set the game offers has its graphs and can be rebuilt; and, when this
//     computer has the user's CS2 install, the real graphs (--plan, nothing built): the Butterfly 2 : 1 : 1 and its draws
//     even, the AK 5 : 1 with two draw versions, the Talon even;
//  2. the runtime (fp-view.js buildAuthored on a synthetic set): weighted picks re-rolled per press and per deploy, a
//     press inside a block window ignored, a re-press restarting with a blend (the twin action when it rolls the same
//     clip), F held looping at the outro mark, the draw version inside its window, a set without variants on its old rule;
//  3. weapons.js on a fake clock with that set: a refused re-press leaves the inspect playing (no 2.4 s procedural cut),
//     a re-press restarts it, a held F keeps it going round the loop and its end moves with it, R with a full magazine
//     or on a knife leaves the inspect alone, a real reload ends it; lab.js holds and lets go of F;
//  4. fp-sounds' channel as weapons.js drives it for the loop: back-dated, its earlier events stepped through silently.
//   node tests/gd-fp-inspect.mjs
import assert from 'node:assert/strict'; import { readFileSync, writeFileSync, existsSync, mkdtempSync } from 'node:fs'; import { execFileSync } from 'node:child_process'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..') + '/';
let n = 0, skipped = 0; const ok = (name, c, d = '') => { n++; assert(c, name + (d !== '' ? ' · ' + String(d).slice(0, 400) : '')); console.log('PASS ' + name + (d !== '' ? ' · ' + String(d).slice(0, 200) : '')); };
const J = x => JSON.stringify(x);
// ── 1. the importer ──
const EM = ROOT + 'tools/cs2-fp/export_missing.py', tmp = mkdtempSync(path.join(os.tmpdir(), 'gd-fp-inspect-'));
const sel = (id, w, clips) => `{ _class = "CNmGraphDocFlowGraph" m_ID = "f${id}" m_nodes = [ { _class = "CNmGraphDocParameterizedClipSelectorNode" m_ID = "sel${id}" m_name = "Parameterized Clip Selector" m_floatingComment = "a \\"quoted\\" note"
  m_inputPins = [ { m_ID = "pp${id}" m_name = "Parameter" m_type = "Float" }, ${clips.map((c, i) => `{ m_ID = "p${id}_${i}" m_name = "Opt${i}" m_type = "Pose" },`).join(' ')} ] m_outputPins = [ ]
  m_pDefaultVariationData = { _class = "CNmGraphDocParameterizedClipSelectorNode::CData" m_optionWeights = [ ${w.join(', ')} ] } m_bIgnoreInvalidOptions = true },
  ${clips.map((c, i) => `{ _class = "CNmGraphDocClipNode" m_ID = "c${id}_${i}" m_name = "Opt${i}" m_position = [ 1.5e2, -20.0 ] m_pDefaultVariationData = { _class = "CNmGraphDocClipNode::CData" m_clip = "${c || ''}" m_flSpeedMultiplier = 1.0 } m_fx = resource_name:"particles/x.vpcf" },`).join('\n')} ]
  m_connections = [ ${clips.map((c, i) => `{ m_ID = "k${id}_${i}" m_fromNodeID = "c${id}_${i}" m_outputPinID = "o" m_toNodeID = "sel${id}" m_inputPinID = "p${id}_${i}" },`).join(' ')} ] }`;
const state = (id, name, child) => `{ _class = "CNmGraphDocStateNode" m_ID = "s${id}" m_name = "${name}" m_type = "BlendTreeState" m_pChildGraph = ${child} }`;
const sm = (id, name, states) => `{ _class = "CNmGraphDocStateMachineNode" m_ID = "m${id}" m_name = "${name}" m_pChildGraph = { _class = "CNmGraphDocStateMachineGraph" m_ID = "g${id}" m_nodes = [ ${states.join(',\n')} ] } }`;
const doc = nodes => `<!-- kv3 encoding:text:version{e21c7f3c-8a33-41c5-9977-a76d3a32aa0d} format:generic:version{7412167c-06e9-4698-aff2-e63eb59037e7} -->\n{ _class = "CNmGraphDocument" m_nVersion = 0 m_pRootGraph = { _class = "CNmGraphDocFlowGraph" m_ID = "root" m_nodes = [ ${nodes.join(',\n')} ] } }`;
const A = 'animation/anims/viewmodel/x/', clip = c => A + c + '.vnmclip';
// a knife-like graph: deploy [1, 8, 1] over draw_k, draw2_k and none; inspects [5, 1, 0] over lookat01, lookat03 and a zero; the Draw state's versions
const G1 = doc([sm(1, 'actions', [sm(2, 'Deploying', [state(3, 'DeployOptions0', sel(3, [1, 8, 1], [clip('draw_k'), clip('draw2_k'), null]))])]),
  sm(4, 'Inspect', [state(5, 'inspect0', `{ _class = "CNmGraphDocStateMachineGraph" m_nodes = [ ${sm(6, 'SM', [state(7, 'Default', sel(7, [5, 1, 3], [clip('lookat01_k'), clip('lookat03_k'), null])), state(8, 'Draw', sel(8, [5, 1, 3], [clip('lookat01_draw_k'), clip('lookat03_k'), null]))])} ] }`)])]);
const G2 = doc([sm(9, 'Inspect', [state(10, 'inspect0', sel(10, [], [clip('lookat01_t'), clip('lookat02_t')]))])]);   // (no weights: even — the Talon's own graph)
const DATA = (dur, ev) => `{\n\tm_flDuration = ${dur}\n\tm_events = \n\t[\n${ev.map(([cls, id, s, d]) => `\t\t{\n\t\t\t_class = "${cls}"\n\t\t\tm_flStartTime = \n\t\t\t{\n\t\t\t\tm_flValue = ${s}\n\t\t\t}\n\t\t\tm_flDuration = \n\t\t\t{\n\t\t\t\tm_flValue = ${d}\n\t\t\t}\n\t\t\t${cls === 'CNmIDEvent' ? 'm_ID' : 'm_name'} = "${id}"\n\t\t},`).join('\n')}\n\t]\n}`;
const D1 = DATA(3, [['CNmIDEvent', 'WPN_INSPECT_INTRO', 0, .2], ['CNmIDEvent', 'WPN_BLOCK_INSPECT', .1, .1], ['CNmSoundEvent', 'Weapon_X.Move', .15, 0], ['CNmIDEvent', 'WPN_INSPECT_LOOP', .2, .35], ['CNmIDEvent', 'WPN_INSPECT_OUTRO', .5, .5], ['CNmIDEvent', 'WPN_BLOCK_INSPECT', .7, .05]]);
const D2 = DATA(1.2, [['CNmIDEvent', 'WPN_INSPECT_USE_DRAW_VERSION', 0, .125], ['CNmIDEvent', 'WPN_INSPECT_USE_DRAW_VERSION', 0, .25]]);
writeFileSync(tmp + '/g1.txt', G1); writeFileSync(tmp + '/g2.txt', G2); writeFileSync(tmp + '/d1.txt', D1); writeFileSync(tmp + '/d2.txt', D2);
const PY = `import sys, json
p, t = sys.argv[1], sys.argv[2]; src = open(p).read(); ns = {'__file__': p}; sys.argv = [p, '--work', t]; exec(src[:src.index('def run(')], ns)
r = lambda f: open(t + '/' + f).read(); out = {}
V1 = ns['variants_from']([ns['kv3'](r('g1.txt'))]); V2 = ns['variants_from']([None, ns['kv3'](r('g2.txt'))]); out['V1'] = V1; out['V2'] = V2
old = [('idle', 'i.glb'), ('draw', 'd.glb'), ('drawrare', 'dr.glb'), ('light', 'l.glb'), ('inspect', 'a.glb'), ('inspect2', 'b.glb')]
out['with'] = ns['with_variants'](old, 'knife', V1, has=lambda q: True); out['usp'] = ns['with_variants'](old, 'uspset', V1, has=lambda q: True); out['missing'] = ns['with_variants'](old, 'knife', V1, has=lambda q: False)
out['glb'] = ns['clip_glb']('${A}lookat01_k.vnmclip')
out['ev'] = ns['clip_events'](r('d1.txt')); out['win1'] = ns['windows'](out['ev'][1]); out['win2'] = ns['windows'](ns['clip_events'](r('d2.txt'))[1])
out['meta'] = ns['variants_meta']('zz', [('inspect', 'd1.txt'), ('draw', 'd2.txt'), ('idle', 'd2none')], data=lambda q: r(q) if q != 'd2none' else '')
G = ns['GRAPHS']; out['graphs'] = sorted(G); out['items'] = sorted(ns['ITEMS']); out['kinds'] = {k: v[3] for k, v in ns['ITEMS'].items()}; out['rebuilt'] = list(ns['REBUILT'])
out['ba'] = {g: ns['rebuild_src'](g)[0] for g in ns['BA']}
print(json.dumps(out))`;
const R = JSON.parse(execFileSync('python3', ['-I', '-c', PY, EM, tmp], { encoding: 'utf8' }));
ok('a graph\'s draws by weight, highest first: CS2\'s draw2_<k> (8) is the set\'s draw, draw_<k> (1) its draw2; the empty option dropped (m_bIgnoreInvalidOptions)', J(R.V1.draw) === J([['draw', 8, clip('draw2_k')], ['draw2', 1, clip('draw_k')]]), J(R.V1.draw));
ok('its inspects by weight (lookat01 5, lookat03 1; the clipless option dropped with its weight), the Draw state\'s version beside the one it replaces — none where it plays the same clip', J(R.V1.inspect) === J([['inspect', 5, clip('lookat01_k'), 'inspectdraw', clip('lookat01_draw_k')], ['inspect2', 1, clip('lookat03_k'), null, null]]), J(R.V1.inspect));
ok('no weights in the graph (the Talon\'s own): even, CS2\'s order kept; a graph without a deploy choice: no draws', J(R.V2.inspect.map(x => [x[0], x[1]])) === J([['inspect', 1], ['inspect2', 1]]) && R.V2.draw.length === 0);
ok('the set\'s clip list: the variants in place of draw / drawrare / inspect / inspect2, the other clips as they were', J(R.with.map(x => x[0])) === J(['idle', 'draw', 'draw2', 'light', 'inspect', 'inspect2', 'inspectdraw']) && R.with[1][1].endsWith('/export/clips/' + A + 'draw2_k.glb'), J(R.with.map(x => x[0])));
ok('the USP-S keeps its silenced draw (the silencer chooses it, not the pick); a variant not exported leaves the old picks', R.usp[1][0] === 'draw' && R.usp[1][1] === 'd.glb' && R.usp.some(x => x[0] === 'inspectdraw') && J(R.missing.map(x => x[0])) === J(['idle', 'draw', 'drawrare', 'light', 'inspect', 'inspect2']));
ok('a CS2 clip path → its export (CS2-extract/export/clips/…glb)', R.glb.endsWith('/export/clips/' + A + 'lookat01_k.glb'));
ok('a clip\'s ID events from its DATA block in seconds (fractions × m_flDuration), sound events left out', J(R.ev[1].WPN_BLOCK_INSPECT) === J([[0.3, 0.6], [2.1, 2.25]]) && !J(R.ev[1]).includes('Move') && R.ev[0] === 3, J(R.ev));
ok('its windows: block = every WPN_BLOCK_INSPECT, loop = WPN_INSPECT_LOOP\'s start → WPN_INSPECT_OUTRO\'s start, useDraw = the WPN_INSPECT_USE_DRAW_VERSION events\' span', J(R.win1) === J({ block: [[0.3, 0.6], [2.1, 2.25]], loop: [0.6, 1.5] }) && J(R.win2) === J({ useDraw: [0, 0.3] }), J(R.win1) + J(R.win2));
const numbersOnly = (o, k = '') => Array.isArray(o) ? o.every(x => numbersOnly(x)) : o && typeof o === 'object' ? Object.entries(o).every(([kk, v]) => /^[a-z0-9]+$/i.test(kk) && numbersOnly(v, kk)) : typeof o === 'number' && Number.isFinite(o);
ok('the manifest entry: numbers only (our clip names as keys), only clips with a window', numbersOnly(R.meta) && J(R.meta) === J({ t: { inspect: R.win1, draw: R.win2 } }), J(R.meta));
{ const D = await import('../dist/weapons-data.js'), K = await import('../dist/gd-knives.js');
  const want = [...new Set([...D.WEAPON_IDS, ...D.GRENADES.map(g => g.id), ...D.KNIVES.map(k => k.id), 'knife-t', 'c4', ...K.KNIFE_SKIN_IDS])], noG = want.filter(id => !R.graphs.includes(id)), noI = want.filter(id => !R.items.includes(id));
  ok(`every set the game offers (${want.length}) has CS2's graphs to read its variants from, and the importer can build or rebuild it`, !noG.length && !noI.length, 'no graphs: ' + noG.join(',') + ' · no item: ' + noI.join(','));
  ok('the sets build_all.py made are rebuilt the same way: the knives as knifeset (every CS2 knife clip), the other guns as inspectset, the grenades nadeset, the C4 c4set — the molotov\'s set too (its world model: --world)', ['knife', 'knife-t', 'butterfly', 'stiletto', 'm9', 'karambit'].every(k => R.kinds[k] === 'knifeset') && ['ak', 'm4', 'sniper', 'smg', 'tec9'].every(k => R.kinds[k] === 'inspectset') && ['he', 'flash', 'smoke', 'molotov'].every(k => R.kinds[k] === 'nadeset') && R.kinds.c4 === 'c4set' && R.ba.ak === 'weapon_rif_ak47' && R.ba.butterfly === 'weapon_knife_butterfly' && R.rebuilt.includes('knifeset'), J(R.kinds)); }
const PAK = path.join(os.homedir(), 'CS2-extract/game/game/csgo/pak01_dir.vpk');
if (existsSync(PAK) && existsSync(path.join(os.homedir(), 'CS2-extract/tools/s2v/Source2Viewer-CLI'))) {
  const out = execFileSync('python3', ['-I', EM, '--plan', 'butterfly', 'ak', 'talon', 'skeleton', 'm9', 'c4'], { encoding: 'utf8', timeout: 300000 }), L = Object.fromEntries(out.trim().split('\n').map(l => { const p = l.split(' '); return [p[0], { clips: p.slice(2, -1).map(c => c.split(':')[0]), v: JSON.parse(p[p.length - 1]) }]; }));
  ok('the user\'s install (graphs decompiled here): the Butterfly\'s three inspects 2 : 1 : 1 and its two draws even, lookat01\'s flourish a block window', J(L.butterfly.v.inspect) === '[2,1,1]' && J(L.butterfly.v.draw) === '[1,1]' && ['inspect', 'inspect2', 'inspect3', 'draw', 'draw2'].every(c => L.butterfly.clips.includes(c)) && L.butterfly.v.t.inspect.block?.length > 0 && L.butterfly.v.t.inspect.loop, J(L.butterfly.v).slice(0, 300));
  ok('…the AK lookat01 : lookat03 5 : 1, each with its draw version, the draw\'s USE_DRAW_VERSION window; the Talon even (its own graph); the Skeleton\'s draw2 8 : 1; the M9\'s draw version 0.367 s; the C4 2 : 1 : 1', J(L.ak.v.inspect) === '[5,1]' && ['inspectdraw', 'inspectdraw2'].every(c => L.ak.clips.includes(c)) && L.ak.v.t.draw.useDraw && J(L.talon.v.inspect) === '[1,1]' && J(L.skeleton.v.draw) === '[8,1]' && Math.abs(L.m9.v.t.draw.useDraw[1] - .367) < .002 && L.m9.clips.includes('inspectdraw') && J(L.c4.v.inspect) === '[2,1,1]', J(L.ak.v.inspect) + J(L.talon.v.inspect) + J(L.skeleton.v.draw));
} else { skipped++; console.log('SKIP: the user\'s CS2 install (~/CS2-extract) — the real graphs'); }

// ── 2. the runtime: a synthetic set through fp-view.js buildAuthored ──
let T = 1000; globalThis.performance = { now: () => T, mark() {}, measure() {}, getEntriesByName: () => [] };
globalThis.self ??= globalThis; globalThis.createImageBitmap ??= async () => ({ width: 1, height: 1, close() {} });
globalThis.document ??= { createElementNS: () => ({ addEventListener() {}, removeEventListener() {}, style: {} }), createElement: () => ({ getContext: () => new Proxy({}, { get: () => () => {} }) }), getElementById: () => null };
{ const w = console.warn; console.warn = (...a) => { if (!/PropertyBinding|fetch failed/.test(String(a[0]) + String(a[2] ?? ''))) w(...a); }; const l = console.log; console.log = (...a) => { if (!/^model .* fetch failed/.test(String(a.join(' ')))) l(...a); }; }   // (no assets here: the built-in models' fetches fail, as in the other weapons.js tests)
const THREE = await import('../dist/three.module.js'), F = await import('../dist/fp-view.js');
const CLIPS = { idle: 1, draw: 1, draw2: 1.5, drawrare: 2, fire: .3, reload: 2.4, inspect: 4, inspect2: 3, inspect3: 3.5, inspectdraw: 4, light: .5 };
const gltf = names => { const sc = new THREE.Group(), b = new THREE.Bone(); b.name = 'hand_R'; sc.add(b); return { scene: sc, animations: names.map(n => new THREE.AnimationClip(n, CLIPS[n], [new THREE.VectorKeyframeTrack('hand_R.position', [0, CLIPS[n]], [0, 0, 0, 0, 0, 1])])) }; };
const META = { variants: { draw: [8, 1], inspect: [2, 1, 1], t: { inspect: { block: [[.3, .6]], loop: [1, 2] }, inspect2: { loop: [.5, 1.5] }, draw: { useDraw: [0, .3], block: [[.4, .5]] }, fire: { block: [[0, .2]] }, nope: { loop: [0, 1] }, light: { block: 'x', loop: [2, 1] } } } };
const mk = (names, meta = META, id = 'zz') => F.buildAuthored(gltf(names), null, id, null, null, meta);
const stub = (rs, f) => { const rnd = Math.random, q = [...rs]; Math.random = () => q.length ? q.shift() : .5; try { return f(); } finally { Math.random = rnd; } };
const step = (s, sec, fps = 60) => { for (let left = sec; left > 1e-9; left -= 1 / fps) { const dt = Math.min(left, 1 / fps); T += dt * 1000; s.update(dt); } };
ok('pickW: a weighted pick on the cumulative weights', F.pickW([2, 1, 1], .1) === 0 && F.pickW([2, 1, 1], .6) === 1 && F.pickW([2, 1, 1], .9) === 2 && F.pickW([1, 8], .05) === 0 && F.pickW([1, 8], .5) === 1 && F.pickW([0, 1], 0) === 1);
{ const V = F.inspectVariants(META.variants, nm => nm in CLIPS && nm !== 'inspect3'), L = F.inspectVariants(null, nm => ['draw', 'drawrare', 'inspect', 'inspect2'].includes(nm), 'm9');
  ok('the manifest\'s numbers checked: a clip the set lacks dropped (inspect3, \'nope\'), a malformed window dropped; a set without variants: the old rule (rare draw 1 : 8, lookat02 2 : 1, INSPECT_DRAW_S)', J(V.inspect) === J([['inspect', 2], ['inspect2', 1]]) && !V.t.nope && !V.t.light && V.cs2 && !L.cs2 && J(L.draw) === J([['drawrare', 1], ['draw', 8]]) && J(L.inspW) === '[2,1]' && L.legacyDrawS === .367, J(V) + ' · ' + J(L)); }
{ const s = mk(['idle', 'draw', 'draw2', 'inspect', 'inspect2', 'inspect3', 'inspectdraw', 'fire']);
  ok('every deploy re-rolls CS2\'s draw by its weights (8 : 1): draw, draw, draw2', stub([.05, .5, .95], () => [s.drawPick(), s.drawPick(), s.drawPick()]).join() === 'draw,draw,draw2');
  s.hold('zz', { draw: false }); s.update(0); const picks = []; for (const r of [.1, .6, .9]) { stub([r], () => s.inspect()); picks.push(s.inspectClip); s.hold('zz', { draw: false }); s.update(0); }
  ok('every press re-rolls the inspect by its weights (2 : 1 : 1): inspect, inspect2, inspect3', picks.join() === 'inspect,inspect2,inspect3', picks.join());
  stub([.1], () => s.inspect()); step(s, .4); const t0 = s.clipTime, r1 = stub([.6], () => s.inspect());
  ok('a press inside the playing clip\'s WPN_BLOCK_INSPECT window (0.3–0.6 s) is ignored: the inspect plays on', r1 === 0 && s.clipNow === 'inspect' && Math.abs(s.clipTime - t0) < 1e-6, s.clipNow + ' ' + s.clipTime);
  step(s, .3); const rs0 = s.inspectRestarts, r2 = stub([.6], () => s.inspect()); step(s, 0.05);
  ok('(1.9.3) pressed again outside it: CS2\'s ForceRestart — a new roll (inspect2 now), from its start, no latch', F.INSPECT_REPRESS === 'restart' && r2 > 0 && !s.inspectLatched && s.clipNow === 'inspect2' && s.clipTime < .1 && s.inspectRestarts === rs0 + 1, s.clipNow + ' ' + s.clipTime);
  const r3 = stub([.6], () => s.inspect()); step(s, .05); const r4 = stub([.6], () => s.inspect()); step(s, .05);
  ok('…the same clip rolled again restarts too (a pooled twin takes the blend: three.js cannot fade an action into itself)', r3 > 0 && r4 > 0 && s.clipNow === 'inspect2' && s.clipTime < .1 && s.liveActions.size >= 2, s.clipTime);
  F.setInspectRepressForTest('loop'); s.hold('zz', { draw: false }); s.update(0); stub([.1], () => s.inspect()); step(s, .8); const rl = stub([.6], () => s.inspect()); F.setInspectRepressForTest('restart');
  ok('b6\'s loop latch still there for tests (setInspectRepressForTest(\'loop\')): -1, no restart', rl === -1 && s.inspectLatched && s.clipNow === 'inspect');
  s.hold('zz', { draw: false }); s.update(0); s.inspectHold(true); stub([.1], () => s.inspect()); step(s, 2.5);
  ok('F held: at the outro mark (2.0 s) back to the loop mark (1.0 s), no blend — the clip still playing past its end, a loop counted', s.clipNow === 'inspect' && s.clipTime > 1 && s.clipTime < 2 && s.inspectLoops >= 1 && Math.abs(s.inspectLoopS - 1) < 1e-9 && s.inspectLoopAt === 1, s.clipTime + ' loops ' + s.inspectLoops);
  step(s, 3); const loops = s.inspectLoops; s.inspectHold(false); step(s, 4.2);
  ok('…round and round while held; let go, the outro plays out and the set idles', loops >= 3 && s.clipNow === 'idle' && s.inspectLoops === loops, loops + ' ' + s.clipNow);
  s.hold('zz', { draw: false }); s.update(0); stub([.1], () => s.inspect()); step(s, 4.2);
  ok('not held: once, then idle', s.clipNow === 'idle' && s.inspectLoops === 0);
  s.hold('zz', { draw: true, drawClip: 'draw' }); s.update(0); step(s, .1); const dv = s.canInspectDraw(); stub([.1], () => s.inspect());
  ok('inside the draw\'s USE_DRAW_VERSION window (0–0.3 s): the draw version', dv && s.inspectClip === 'inspectdraw' && s.clipNow === 'inspectdraw');
  s.hold('zz', { draw: true, drawClip: 'draw' }); s.update(0); step(s, .45); const b = s.inspect(), pend = s.inspectPending; stub([.6], () => step(s, .1));
  ok('(b6) during the draw: a press inside its block window (0.4–0.5 s) is held (pending) and fires as it ends — the plain inspect (CS2 lets F cut a deploy outside its blocks)', b === 0 && pend && !s.inspectPending && !s.canInspectDraw() && s.clipNow === 'inspect2' && s.inspectWhileDrawing() && s.cs2Windows, s.clipNow);
  s.hold('zz', { draw: false }); s.update(0); s.fire(); step(s, .1); const fb = s.inspect(), fp2 = s.inspectPending; stub([.1], () => step(s, .15));
  ok('a shot\'s WPN_BLOCK_INSPECT (its first 0.2 s) holds a press off (pending); after it the inspect cuts into the shot', fb === 0 && fp2 && s.clipNow === 'inspect'); }
{ const s = mk(['idle', 'draw', 'drawrare', 'inspect', 'inspect2'], null, 'm9');
  ok('a set from before (no variants): the rare draw 1 in 9 and lookat02 1 in 3 as before', stub([.05, .5, .95], () => [s.drawPick(), s.drawPick(), s.drawPick()]).join() === 'drawrare,draw,draw' && (s.hold('m9', { draw: false }), s.update(0), stub([.9], () => s.inspect()), s.inspectClip === 'inspect2') && !s.cs2Windows);
  s.hold('m9', { draw: false }); s.update(0); s.inspectHold(true); stub([.1], () => s.inspect()); step(s, .5); const re = stub([.1], () => s.inspect()); step(s, 4.3);
  ok('…no windows: F re-pressed restarts at any time, a held F plays it once', re > 0 && s.clipNow === 'idle' && s.inspectLoops === 0); }

// ── 3. weapons.js on the fake clock ──
const { createWeapons } = await import('../dist/weapons.js'), W = await import('../dist/weapons-data.js');
function rig(id, set) { F.setAuthoredForTest(id, set); const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(74, 1.6, .1, 1000); scene.add(camera);
  const P = createWeapons({ scene, camera, effects: { shoot() {}, shootAt() {} }, arsenal: () => [id, 'knife'], report: () => {}, canFire: () => true, targets: () => [], move: () => ({ speed: 0, max: 215 * W.HU, onGround: true, landedAgo: 9 }) });
  P.equip(id); const dm = Math.max((W.weaponById(id).deployMs || 1000) + 50, 2000);   /* (past the longest draw, draw2's 1.5 s) */ T += dm; P.update(dm / 1000); return P; }   // (b6: the draw ends on the animation clock)
const frames = (P, sec) => { for (let left = sec * 1000; left > 1e-6; left -= 1000 / 60) { const dt = Math.min(left, 1000 / 60); T += dt; P.update(dt / 1000); } };
{ const s = mk(['idle', 'draw', 'draw2', 'fire', 'reload', 'inspect', 'inspect2', 'inspect3', 'inspectdraw'], META, 'ak'), P = rig('ak', s);
  ok('weapons.js holds the CS2 set (authored)', P.viewInfo.authored && s.clipNow === 'idle', s.clipNow);
  stub([.1], () => P.inspect()); frames(P, .4); const refused = stub([.6], () => P.inspect()); frames(P, 2.6);
  ok('a re-press CS2 ignores (block window) returns false and leaves the inspect playing — 3 s in, past the 2.4 s procedural one that used to replace it, to its own 4 s (no procedural tilt laid over it, its sounds not cut)', refused === false && P.inspecting && s.clipNow === 'inspect', P.inspecting + ' ' + s.clipNow);
  frames(P, 1.1); ok('…and it ends with its clip', !P.inspecting && s.clipNow === 'idle');
  stub([.1], () => P.inspect()); frames(P, 1); const again = stub([.6], () => P.inspect()); frames(P, .1); const c2 = s.clipNow, t2 = s.clipTime; frames(P, 2.5);
  ok('(1.9.3) pressed again: a restart with a new roll — inspect2 from its start; the inspect lasts that clip (3 s), not the rest of the first', again === true && c2 === 'inspect2' && t2 < .2 && P.inspecting && s.clipNow === 'inspect2', c2 + ' ' + t2); frames(P, .6); ok('…then its end', !P.inspecting && s.clipNow === 'idle', s.clipNow);
  P.inspectHeld(true); stub([.1], () => P.inspect()); frames(P, 6);
  ok('F held (inspectHeld): it goes round the loop and the inspect lasts as long (6 s into a 4 s clip)', P.inspecting && s.clipNow === 'inspect' && s.inspectLoops >= 4, s.inspectLoops);
  P.inspectHeld(false); frames(P, 3.1); ok('let go: the outro, then done', !P.inspecting && s.clipNow === 'idle');
  stub([.1], () => P.inspect()); frames(P, .8); const rs1 = s.inspectRestarts, full = P.reload(), held = P.reload({ repeat: true }), rs2 = s.inspectRestarts, rk = P.reload({ repeat: false });
  ok('(b6) R with a full magazine: game code\'s reload() and a held R do nothing; a fresh R key-down does as F — (1.9.3) a restart, no reload', full === false && held === false && rs2 === rs1 && rk === true && s.inspectRestarts === rs1 + 1 && P.inspecting && s.clipNow.startsWith('inspect'));
  P.fire(); frames(P, .5); P.inspect(); frames(P, .7); const rl = P.reload(); frames(P, .05);
  ok('a reload that starts ends the inspect', rl === true && !P.inspecting && s.clipNow === 'reload', s.clipNow);
  F.setAuthoredForTest('ak', null); }
{ const s = mk(['idle', 'draw', 'inspect', 'inspect2', 'light'], META, 'knife'), P = rig('knife', s); stub([.1], () => P.inspect()); frames(P, .8);
  const kr = s.inspectRestarts; ok('R on a knife does nothing (a fresh key-down too): the inspect plays on, no restart', P.reload() === false && P.reload({ repeat: false }) === false && s.inspectRestarts === kr && P.inspecting && s.clipNow === 'inspect'); F.setAuthoredForTest('knife', null); }
{ const src = readFileSync(ROOT + 'dist/weapons.js', 'utf8'), lab = readFileSync(ROOT + 'dist/lab.js', 'utf8');
  ok('weapons.js: every inspect clip\'s sounds (inspect2, inspect3, inspectdraw) end with the inspect, not only \'inspect\'', src.includes("chanKind.startsWith('inspect') && !inspecting") && !src.includes("chanKind === 'inspect'"));
  ok('lab.js: F down holds the inspect (inspectHeld(true) before inspect()), F up, a lost window or mouse let it go', lab.includes("pistol.inspectHeld?.(true);pistol.inspect?.('F')") && lab.includes("if(k==='inspect'||hk==='inspect')pistol.inspectHeld?.(false)") && lab.includes("addEventListener('blur',()=>{releaseHeld();pistol.inspectHeld?.(false)") && lab.includes('releaseHeld(true);pistol.inspectHeld?.(false);')); }

// ── 4. the loop's sounds: fp-sounds' channel back-dated, its earlier events silent ──
{ const S = await import('../dist/fp-sounds.js'); S.setClipSounds({ zz: { inspect: { dur: 4, ev: [[.2, ['a'], 1, 1, 0], [1.1, ['b'], 1, 1, 0], [1.6, ['c'], 1, 1, 0], [2.5, ['d'], 1, 1, 0]] } } }); S.setClipReady(() => true);
  const heard = []; let mute = false; const ch = S.createClipChannel(e => { if (!mute) heard.push(e[1][0]); });
  const t = 5000, clipT = 1.02, mark = 1; const t0 = t - clipT * 1000; mute = true; ch.start('zz', 'inspect', 0, t0); ch.step(t0 + mark * 1000 - .5); mute = false;
  ch.step(t); ch.step(t + 100); const a = heard.join(); ch.step(t + 600); ch.step(t + 2000);
  ok('back at the loop mark (1.0 s): the loop\'s sounds again (1.1, 1.6 s), the outro\'s after, nothing from before the mark', a === 'b' && heard.join() === 'b,c,d', heard.join()); }
// (b6) the CS2-exact draw / inspect checks (N1–N20) — run from here until package.json's test list names them itself
{ const pkg = JSON.parse(readFileSync(ROOT + 'package.json', 'utf8')); if (!String(pkg.scripts?.test || '').includes('gd-fp-inspect-cs2')) { execFileSync(process.execPath, [ROOT + 'tests/gd-fp-inspect-cs2.mjs'], { stdio: 'inherit', timeout: 600000 }); } }
console.log(`PASS: gd-fp-inspect · ${n} checks${skipped ? ` (${skipped} part skipped)` : ''} (CS2's variants read from its graphs and clips, weighted picks per press and deploy, block windows, restart, F held loops, R leaves it, weapons.js / lab.js wiring, the loop's sounds)`);
