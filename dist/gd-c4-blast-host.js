// Global Defensive · the planted C4's blast on the host (b9): who it hurts, when and how much — CS2's numbers
// (gd-c4-blast.js), applied as the wave reaches each body, after the round is already won (the recording).
//
// arena-defuse.js puts r.boom = { x, y, z, at, D } on the round the moment the bomb goes off (and ends the round: T win,
// reason bomb); arena-logic.js calls c4BlastTick every host tick while it is there. Each body (players and bots, alive)
// is hurt once, at arriveAt (the front 225 + 2100 t HU), by D · exp(−d² / 2σ²) through kevlar's .5 / .5 — no wall test
// (CS2's bomb ignores the world). The attacker is the world: the kill feed's C4 icon and the victim, no killer, no kill
// or money credited (combat-logic.js worldHurt); the victim's damage indicator lights toward the bomb (combat.hx / hxr,
// as an HE). Items on the ground are pushed as the front reaches them (gd-drop-knock.js, the C4's 30000 kg·in/s, through
// walls as the damage); the map's physics props once, 0.3 s in (gd-props.js sim.blast). Grenade items are set off only
// with NADE_CHAIN (gd-nade-shot.js; off: CS2 doesn't). r.boom goes with the round (a new round: gone).
// Every computer draws the wave from r.boom / r.planted and the host's clock (gd-c4-wave-view.js): nothing else is sent.
import { c4Boom, c4Damage, arriveAt, bodyDistHU, HU, C4_RANGE_K, BODY_MID_HU } from './gd-c4-blast.js';
import { hitDamage } from './weapons-data.js';
import { worldHurt } from './combat-logic.js';
import { queueBlast, flushKnocks, blastJ, itemShape } from './gd-drop-knock.js';
import { propsHost } from './gd-props.js';
import { NADE_CHAIN, chainItem } from './gd-nade-shot.js';

export const C4_PROPS_DELAY_MS = 300;
const key = n => String(n || 'Engineer').trim().toLowerCase().slice(0, 40) || 'engineer';
// The bomb going off (arena-defuse.js): the round's boom record.
export { c4Boom };
const SH = [0, 0, 0];
// One host tick. bodies(): the living [{ name, x, z, fy }]. True when anything changed.
export function c4BlastTick(game, players, now, { bodies }) {
  const C = game?.combat, r = C?.d?.round, b = r?.boom; if (!b || C.d.paused) return false; let changed = false;
  const R = C4_RANGE_K * b.D, done = b.done ??= [];
  for (const t of bodies() || []) { const k = key(t.name); if (done.includes(k)) continue; const d = bodyDistHU(b, t.x, t.fy ?? 0, t.z); if (d > R) { if (now > arriveAt(b.at, R)) done.push(k); continue; } if (now < arriveAt(b.at, d)) continue;   /* (out of range: until the front has passed the range — someone walking in before it is still caught) */
    done.push(k); changed = true; const arm = C.armor?.[k] || null, dm = c4Damage(d, arm, b.D, hitDamage); if (!(dm.hp > 0)) continue;
    if (arm && dm.armorLoss) { arm.kevlar = Math.max(0, arm.kevlar - dm.armorLoss); if (!arm.kevlar) arm.helmet = false; }
    worldHurt(game, t.name, { id: 'c4', name: 'C4', hxr: [t.x - b.x, t.z - b.z] }, dm.hp, now, !!arm?.kevlar || dm.armorLoss > 0); }
  // Items on the ground: pushed (or, NADE_CHAIN, set off) as the front reaches them.
  const ki = b.ki ??= {}; let queued = 0;
  for (const it of C.ground || []) { if (ki[it.id]) continue; itemShape(it.item, SH); const cy = (+it.y || 0) + SH[2], d = Math.hypot(it.x - b.x, cy - b.y, it.z - b.z) / HU; if (d > R) { if (now > arriveAt(b.at, R)) ki[it.id] = 1; continue; } if (now < arriveAt(b.at, d)) continue; ki[it.id] = 1;
    if (NADE_CHAIN && chainItem(game, it, r.planted?.by || 'C4', now)) { changed = true; continue; }
    queueBlast(game, it, b.x, b.y, b.z, blastJ(b.D), 'c4' + b.at); queued++; }
  if (queued) { const ids = flushKnocks(game, now); for (const nid of ids.values()) ki[nid] = 1; if (ids.size) changed = true; }
  if (!b.pp && now >= b.at + C4_PROPS_DELAY_MS) { b.pp = 1; const sim = propsHost(game); if (sim) sim.blast(b.x, b.y + BODY_MID_HU * HU * .5, b.z, R * HU, b.D); }
  return changed; }
