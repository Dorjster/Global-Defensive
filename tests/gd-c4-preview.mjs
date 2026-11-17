// b11 c4hud — CS2's planted-bomb damage preview on the health bar (dist/gd-c4-preview.js, CS2's ExpectedBombHealthBar):
// the numbers are the host's own (gd-c4-blast.js c4Damage + weapons-data hitDamage), green when out of reach, lethal when
// it would kill, armour counted, the pulse speed, CS2's colours / timings from hudhealthammocenter.vcss, the view writes
// only on change, the HUD wires it (live and spectating) and it ends when the round leaves 'planted'.
//   node tests/gd-c4-preview.mjs
import { readFileSync } from 'node:fs';
import { c4Preview, previewFor, pulseOf, PREVIEW, PREVIEW_CSS, createBombBar } from '../dist/gd-c4-preview.js';
import { c4Damage, c4Blast, bodyDistHU, HU, BODY_MID_HU } from '../dist/gd-c4-blast.js';
import { hitDamage } from '../dist/weapons-data.js';
import { hpOf, armorOf } from '../dist/combat-logic.js';
let pass = 0, fail = 0; const ok = (name, c, info = '') => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + name + (info !== '' ? ' · ' + info : '')); };
const bomb = { x: 10, y: 2, z: -5 }, at = dHU => ({ x: bomb.x + dHU * HU, fy: bomb.y - BODY_MID_HU * HU, z: bomb.z });   // (feet so that the body's centre is level with the bomb: d is exactly dHU)
// ── the numbers: exactly the host's ──
for (const map of ['dust2', 'mirage', 'inferno', 'anubis', 'yard']) { const { D, R } = c4Blast(map);
  for (const dHU of [0, 300, 700, 1200, 1800, R - 1, R + 50]) for (const arm of [null, { kevlar: 100, helmet: true }, { kevlar: 12, helmet: false }]) {
    const p = at(dHU), v = c4Preview(bomb, map, p.x, p.fy, p.z, 100, arm), d = bodyDistHU(bomb, p.x, p.fy, p.z), host = c4Damage(d, arm, D, hitDamage);
    if (Math.min(100, host.hp) !== v.dmg) { ok(`${map} ${dHU} HU ${JSON.stringify(arm)}: preview = host damage`, false, `${v.dmg} vs ${host.hp}`); } } }
ok('preview damage = the host\'s c4Damage (with hitDamage) on 5 maps × 7 distances × 3 armours', fail === 0);
{ const p = at(0), v = c4Preview(bomb, 'dust2', p.x, p.fy, p.z, 100, null); ok('on the bomb, no armour (dust2 700): lethal, nothing green', v.lethal && v.lower === 0 && v.upper === 100 && v.dmg === 100, JSON.stringify(v)); }
{ const R = c4Blast('dust2').R, p = at(R + 10), v = c4Preview(bomb, 'dust2', p.x, p.fy, p.z, 73, null); ok('past the range: safe — all of your HP green (lower = upper = hp)', v.safe && !v.lethal && v.dmg === 0 && v.lower === 73 && v.upper === 73, JSON.stringify(v)); }
{ const p = at(2000), a = c4Preview(bomb, 'dust2', p.x, p.fy, p.z, 100, null), b = c4Preview(bomb, 'dust2', p.x, p.fy, p.z, 100, { kevlar: 100, helmet: false });
  ok('kevlar halves it (CS2 ratio .5): the red part shrinks with armour', a.dmg > 0 && b.dmg > 0 && b.dmg < a.dmg && Math.abs(b.dmg - a.dmg / 2) <= 1, `${a.dmg} → ${b.dmg}`); }
{ const p = at(1900), hi = c4Preview(bomb, 'dust2', p.x, p.fy, p.z, 100, null), lo = c4Preview(bomb, 'dust2', p.x, p.fy, p.z, hi.dmg, null);
  ok('the same blast is lethal at a lower HP (damage ≥ hp → lower 0)', !hi.lethal && lo.lethal && lo.lower === 0 && lo.dmg === lo.upper, JSON.stringify({ hi, lo })); }
{ let prev = 101, mono = true; for (let dHU = 0; dHU <= 2600; dHU += 100) { const p = at(dHU), v = c4Preview(bomb, 'dust2', p.x, p.fy, p.z, 100, null); if (v.dmg > prev) mono = false; prev = v.dmg; } ok('walking away: the red part only shrinks (to all green)', mono && prev === 0); }
{ const p = at(1600), up = { ...p, fy: p.fy + 300 * HU }, a = c4Preview(bomb, 'nuke', p.x, p.fy, p.z, 100, null), b = c4Preview(bomb, 'nuke', up.x, up.fy, up.z, 100, null); ok('3D distance (a floor above takes less: Nuke)', b.dmg < a.dmg, `${a.dmg} vs ${b.dmg}`); }
// ── when it shows ──
{ const g = (phase, planted = { ...bomb, explodeAt: 40000, at: 0 }, more = {}) => ({ arena: { map: 'dust2' }, combat: { hp: { me: 100, dead: 0 }, armor: {}, down: {}, d: { round: { phase, planted, ...more } } } });
  const p = at(600); ok('planted: shown', !!previewFor(g('planted'), 'me', p, 1000, hpOf, armorOf));
  ok('round over by a defuse: gone', previewFor(g('over', undefined, { reason: 'defuse' }), 'me', p, 1000, hpOf, armorOf) === null);
  ok('round over, the bomb gone off (r.boom): gone', previewFor(g('over', undefined, { reason: 'bomb', boom: { at: 40000 } }), 'me', p, 41000, hpOf, armorOf) === null);
  ok('b15 bombtick: round over by a T elimination win with the bomb still ticking: still shown', !!previewFor(g('over', undefined, { reason: 'elim' }), 'me', p, 1000, hpOf, armorOf));
  ok('round over by time (nothing planted): gone', previewFor(g('over', null, { reason: 'time' }), 'me', p, 1000, hpOf, armorOf) === null);
  ok('live without a planted bomb: gone', previewFor(g('live', null), 'me', p, 1000, hpOf, armorOf) === null);
  ok('dead (hp 0): gone', previewFor(g('planted'), 'dead', p, 1000, hpOf, armorOf) === null);
  ok('no position: gone', previewFor(g('planted'), 'me', null, 1000, hpOf, armorOf) === null);
  ok('pulse: Slow > 20 s left, Medium to 10 s, Fast the last 10 s', pulseOf(35000) === 'Slow' && pulseOf(15000) === 'Medium' && pulseOf(9000) === 'Fast' && previewFor(g('planted'), 'me', p, 32000, hpOf, armorOf).pulse === 'Fast'); }
// ── CS2's look (hudhealthammocenter.vcss) ──
{ const css = PREVIEW_CSS('#x');
  ok('green rgba(0,255,0,.603); pulse #ff8000a0 → #ff0000ff → #ff8000a0 ease-out infinite', css.includes('rgba(0, 255, 0, 0.603)') && /0%\{background-color:#ff8000a0\}50%\{background-color:#ff0000ff\}100%\{background-color:#ff8000a0\}/.test(css) && /ease-out infinite/.test(css));
  ok('pulse speeds .8 / .5 / .3 s; hidden 4× tall and faded, 0.3 s; segments 1 s', /gd-bbp 0\.8s/.test(css) && /\.Medium \.m\{animation-duration:0\.5s/.test(css) && /\.Fast \.m\{animation-duration:0\.3s/.test(css) && css.includes('scale3d(1,4,1)') && css.includes('opacity 0.3s') && css.includes('transform 1s')); }
// ── the view: writes only on change ──
{ let writes = 0; const mk = () => { const st = {}; return { style: new Proxy(st, { set(o, k, v) { writes++; o[k] = v; return true; } }), dataset: {}, className: '' }; };
  const L = mk(), M = mk(), el = { className: '', dataset: {}, set innerHTML(v) {}, firstChild: L, lastChild: M }; const doc = { createElement: () => el }, host = { appendChild() {} };
  const B = createBombBar(host, doc), v = { lower: 40, upper: 90, pulse: 'Slow' }; B.update(v); const w1 = writes; B.update({ ...v }); B.update({ ...v });
  ok('the bar: two transforms on a change, nothing on the same value', w1 === 2 && writes === 2 && el.className === 'gd-bb on Slow' && L.style.transform === 'scaleX(0.4)' && M.style.transform === 'translateX(40%) scaleX(0.5)', JSON.stringify({ w1, writes, L: L.style.transform, M: M.style.transform }));
  B.update(null); ok('gone: the class drops (CS2: fades out 0.3 s)', el.className === 'gd-bb');
  ok('a page stub without DOM: a no-op view', typeof createBombBar({}, {}).update === 'function'); }
// ── wired in the HUD ──
{ const hud = readFileSync(new URL('../dist/gd-hud.js', import.meta.url), 'utf8'), lab = readFileSync(new URL('../dist/lab.js', import.meta.url), 'utf8'), sp = readFileSync(new URL('../dist/arena-spectate.js', import.meta.url), 'utf8');
  ok('gd-hud.js: over the health bar, every live frame, and the watched player\'s while spectating', hud.includes("createBombBar($('#gd-hpbar'))") && hud.includes('bombBar.update(v)') && hud.includes('spBomb(v)') && hud.includes('watchedAt()'));
  ok('gd-hud.js: your own bar is switched off when you are dead / out (not left on under the spectator view)', hud.includes('if (!act) bombBar.update(null);'));
  ok('lab.js passes where / feet (am.y, not the eased eye) / watchedAt; arena-spectate.js keeps the watched feet', /where:\(\)=>camera\.position,feet:\(\)=>am\?am\.y:null,watchedAt:\(\)=>spectator\?\.watched/.test(lab) && hud.includes('const f = feet(); BB_AT.fy = Number.isFinite(f) ? f') && sp.includes('watched.fy = t.pos.y')); }
console.log(`${fail ? 'FAIL' : 'PASS'}: gd-c4-preview · ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
