// Global Defensive · CS2's planted-bomb damage preview on the health bar (b11 hud/c4hud): while the bomb is planted, the
// health bar shows the part of your HP the blast would take where you stand now (with your armour) — the rest green, the
// part it would take pulsing red / orange; all green when you are out of its reach. Live as you move, every frame.
//
// WHERE IT COMES FROM (FILES = the user's CS2 install, pak01_dir.vpk; OURS = a choice made here):
//   the panel        FILES panorama/layout/hud/hudhealthammocenter.vxml_c: beside the health ProgressBar a
//                    ProgressBarWithMiddle id="ExpectedBombHealthBar" (its strings; the compiled tree itself does not
//                    decompile — s2v "Unknown KVType 26"); class hud-HA-bar like the health bar → the same box, on top
//   its look         FILES panorama/styles/hud/hudhealthammocenter.vcss_c:
//                      #ExpectedBombHealthBar { transition-property: opacity, transform; transition-duration: 0.3s;
//                        transform: scale3d(1, 4, 1); opacity: 0 }                      (hidden: 4× tall, faded out)
//                      … .ProgressBarLeft / Middle / Right { background-color: white; transition-duration: 1s }
//                      .expected-bomb-damage-active { background-color: rgba(0,0,0,0); opacity: 1; transform: none }
//                      .expected-bomb-damage-active .ProgressBarLeft { background-color: rgba(0, 255, 0, 0.603) }  (green)
//                      .expected-bomb-damage-active .ProgressBarMiddle { animation-name: ExpectedBombDamage;
//                        animation-timing-function: ease-out; animation-iteration-count: infinite }
//                      .expected-bomb-damage-active .ProgressBarRight { background-color: rgba(0,0,0,0) }
//                      @keyframes ExpectedBombDamage { 0% #ff8000a0, 50% #ff0000ff, 100% #ff8000a0 }
//                      .BombPlantedPulse__Slow / __Medium / __Fast .ProgressBarMiddle { animation-duration .8 / .5 / .3 s }
//   the values       a ProgressBarWithMiddle: Left 0 → lowervalue, Middle lowervalue → uppervalue, Right the rest. Here
//                    upper = your HP, lower = your HP after the blast (0 when it would kill you: all of it pulses) — the
//                    numbers come from game code, not the files: OURS, as the panel's own parts say
//   the 1 s          the segments' transition-duration 1s (FILES) is applied to their size (OURS: which property it
//                    animates is game code) — the bar slides toward the new value as you walk
//   which pulse      game code, not in the files. OURS: Slow while more than 20 s are left, Medium to 10 s, Fast in the
//                    last 10 s (CS2's own change of beep at 10 s: c4.beep.10, arena-defuse.js beepEvent)
//   the damage       the host's own numbers (gd-c4-blast.js c4Damage with weapons-data hitDamage: the map's bombradius,
//                    3.5 × range, exp(−d² / 2σ²), kevlar .5 / .5, no wall test) at your body's centre (feet + 36 HU,
//                    bodyDistHU) — what the host will take when the wave reaches you, if you stay
//   when             the bomb ticks (liveBomb: planted, or still ticking after the round's end — b15 bombtick), you alive
//                    (or the player you watch); gone (the 0.3 s fade) at the defuse, the blast or the next round
// COST: one distance, one exp and the armour rule per frame; the DOM is written only when the whole-HP values, the pulse
// or the on state change (two transforms and a class).
import { c4Blast, c4Damage, bodyDistHU } from './gd-c4-blast.js';
import { liveBomb } from './gd-bomb-rules.js';   // (b15 bombtick: the bomb still ticking after the round's end too)
import { hitDamage } from './weapons-data.js';

export const PREVIEW = Object.freeze({ green: 'rgba(0, 255, 0, 0.603)', pulse: ['#ff8000a0', '#ff0000ff', '#ff8000a0'], pulseS: { Slow: .8, Medium: .5, Fast: .3 }, fadeS: .3, segS: 1, hiddenScaleY: 4, slowAbove: 20000, fastBelow: 10000 });

// Which pulse at leftMs before the blast (OURS: see above).
export const pulseOf = leftMs => !(leftMs > PREVIEW.fastBelow) ? 'Fast' : leftMs > PREVIEW.slowAbove ? 'Slow' : 'Medium';

// The preview for a body: planted ({ x, y, z } of the bomb), mapId, the body's feet (x, fy, z), hp, armor ({ kevlar,
// helmet } | null). → { d (HU), dmg (HP it would take, ≤ hp), lower (HP after it), upper (= hp), lethal, safe }.
export function c4Preview(planted, mapId, x, fy, z, hp, armor, D = null) {
  const h = Math.max(0, Math.min(100, hp | 0)), d = bodyDistHU(planted, x, fy, z), dm = c4Damage(d, armor && armor.kevlar > 0 ? armor : null, D ?? c4Blast(mapId).D, hitDamage);
  const dmg = Math.min(h, dm.hp | 0); return { d, dmg, lower: h - dmg, upper: h, lethal: h > 0 && dm.hp >= h, safe: dmg <= 0 }; }

// The game's state → the preview to show, or null (no planted bomb, the round over, nobody alive to show it for).
// g: world.operations.game; who: the key whose HP / armour; at: { x, fy, z } their feet; now: host ms.
export function previewFor(g, who, at, now, hpOf, armorOf) {
  const r = g?.combat?.d?.round, P = liveBomb(r); if (!P || !at || !who || !Number.isFinite(at.x + at.fy + at.z)) return null;
  const hp = hpOf(g, who); if (!(hp > 0)) return null;
  const v = c4Preview(P, g.arena?.map, at.x, at.fy, at.z, hp, armorOf(g, who)); v.pulse = pulseOf((+P.explodeAt || 0) - now); return v; }

// The panel's CSS (scoped by the parent's selector): the bar sits over the health bar's own box, its border included.
export const PREVIEW_CSS = (sel) => `${sel} .gd-bb{position:absolute;inset:-1px;border:1px solid #000;box-sizing:border-box;background:transparent;opacity:0;transform:scale3d(1,${PREVIEW.hiddenScaleY},1);transition:opacity ${PREVIEW.fadeS}s,transform ${PREVIEW.fadeS}s;pointer-events:none;overflow:hidden}
${sel} .gd-bb.on{opacity:1;transform:none}
${sel} .gd-bb span{position:absolute;left:0;top:0;height:100%;width:100%;transform-origin:0 50%;background:#fff;transform:scaleX(0);transition:transform ${PREVIEW.segS}s,background-color ${PREVIEW.segS}s}
${sel} .gd-bb.on .l{background:${PREVIEW.green}}
${sel} .gd-bb.on .m{animation:gd-bbp ${PREVIEW.pulseS.Slow}s ease-out infinite}${sel} .gd-bb.on.Medium .m{animation-duration:${PREVIEW.pulseS.Medium}s}${sel} .gd-bb.on.Fast .m{animation-duration:${PREVIEW.pulseS.Fast}s}
@keyframes gd-bbp{0%{background-color:${PREVIEW.pulse[0]}}50%{background-color:${PREVIEW.pulse[1]}}100%{background-color:${PREVIEW.pulse[2]}}}`;

// The view: an element inside `host` (the health bar's box). update(v | null) each frame; writes only on change.
export function createBombBar(host, doc = typeof document !== 'undefined' ? document : null) {
  if (!host || typeof host.appendChild !== 'function' || typeof doc?.createElement !== 'function') return { update() {}, get state() { return null; }, el: null };
  const el = doc.createElement('span'); el.className = 'gd-bb'; el.innerHTML = '<span class="l"></span><span class="m"></span>'; host.appendChild(el);
  const L = el.firstChild, M = el.lastChild; let sig = -1, cls = '', st = null;
  return { el,
    get state() { return st; },
    update(v) {
      const c = v ? 'gd-bb on ' + v.pulse : 'gd-bb'; if (c !== cls) { cls = c; el.className = c; }
      if (!v) { st = null; return; } st = v;
      const s = v.lower * 128 + v.upper; if (s === sig) return; sig = s;   // (whole HP: written only when either changes)
      L.style.transform = `scaleX(${v.lower / 100})`; M.style.transform = `translateX(${v.lower}%) scaleX(${(v.upper - v.lower) / 100})`;
      el.dataset.lower = v.lower; el.dataset.upper = v.upper; } }; }
