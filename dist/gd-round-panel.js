// Global Defensive (Defuse): CS2's round-end win panel and the CS2-style Tab scoreboard, as HTML strings from the host's
// state — pure functions (no DOM) so node tests check them. Data: the round (d.round: winner, reason, mvp with this round's
// kills / damage / head shots — arena-defuse.js end) and the match stats (arena-defuse.js matchStats, frame.ms on LAN
// clients: per player [kills, assists, deaths, MVPs, head-shot kills, damage], each round's [winner, reason], and the last
// round's damage report). Pages talking to an older host (no ms) fall back to the combat counts.
// How a round ended, in CS2's words (the user's csgo_english.txt winpanel_end_*: bomb_defused, target_bombed, cts_win /
// terrorists__kill — who was eliminated —, target_saved): the round history's tooltips. CS2's win banner itself says only
// who won (hudwinpanel.vcss .WinPanel__Result: the title, the arrows, nothing under it), so the panel shows no reason.
export const WIN_REASON = { defuse: 'Bomb defused', bomb: 'Bomb detonated', elim: 'Terrorists eliminated', time: 'Bombing failed' };
export const winReason = (why, winner) => why === 'elim' && winner === 't' ? 'CTs eliminated' : WIN_REASON[why] || why || '';
// The MVP card's reason, CS2's (hudwinpanel.vts _SetMVP → Panorama_winpanel_mvp_award_*): the bomb's planter / defuser,
// else by kills — an ace (5), 4k, 3k, else plain "MVP". (CS2's clutch, fire and explosive variants need stats this game
// does not keep: not used.)
export function mvpReason(m) { if (m?.why === 'plant') return 'MVP for planting the bomb'; if (m?.why === 'defuse') return 'MVP for defusing the bomb';
  const k = m?.kills | 0; return k >= 5 ? 'MVP for an Ace Round' : k === 4 ? 'MVP for most kills (4k)' : k === 3 ? 'MVP for most kills (3k)' : 'MVP'; }
const TEAM = { t: 'TERRORISTS', ct: 'COUNTER-TERRORISTS' }, ICON = { elim: '☠', bomb: '💥', defuse: '✂', time: '⏱' };
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const key = n => String(n || 'Engineer').trim().toLowerCase().slice(0, 40) || 'engineer';
const nameOf = (C, k) => C?.names?.[k] || k;

// One player's match line: K, A, D, MVP stars, head-shot kills, HS% (head-shot kills / kills, CS2) and total damage.
export function statsOf(C, ms, k) {
  const p = ms?.p?.[k], st = C?.stats?.[k];
  const s = p ? { k: p[0], a: p[1], d: p[2], mvp: p[3], hsk: p[4], dmg: p[5] } : { k: C?.kills?.[k] || 0, a: C?.assists?.[k] || 0, d: C?.deaths?.[k] || 0, mvp: 0, hsk: st?.hsKills || 0, dmg: st?.dmg || 0 };
  s.hsp = s.k ? Math.round(100 * Math.min(s.hsk, s.k) / s.k) : 0; return s; }

// The win panel's HTML for the round that just ended ('' while no round is over): the banner (who won, why), the MVP card
// (none: the banner only) and your own round (damage dealt and to whom, damage taken).
export function roundPanelHTML(d, C, ms, me) {
  const r = d?.round; if (!r || r.phase !== 'over' || !TEAM[r.winner]) return '';
  const mt = d.teams?.[me], lost = (mt === 't' || mt === 'ct') && mt !== r.winner;   // (v53 HUD: CS2's .WinPanelRoot--Lost — your side lost: the red banner)
  let h = `<div class="rp-ban ${r.winner}${lost ? ' lost' : ''}"><i class="rp-ar l">»</i><b>${TEAM[r.winner]} WIN</b><i class="rp-ar r">»</i></div>`;
  // CS2's MVP section (.MVP_section): the winner's colour, the avatar, the reason tag over the name — no stats grid.
  const m = r.mvp; if (m?.k) { const nm = nameOf(C, m.k), kills = m.kills ?? r.rk?.[m.k] ?? 0;
    h += `<div class="rp-mvp ${r.winner}"><i class="rp-wh"></i><span class="rp-av">${esc(String(nm).replace(/^BOT /, '').slice(0, 1).toUpperCase())}</span><div class="rp-md"><span class="rp-rs">${mvpReason({ ...m, kills })}</span><b>${esc(nm)}</b></div></div>`; }
  const mine = ms && ms.sumN === d.n ? ms.sum?.[me] : null;
  if (mine && (mine.d || mine.t)) h += `<div class="rp-me">Your round: <b>${mine.d}</b> damage${mine.g.length ? ' to ' + mine.g.slice(0, 3).map(([v, n, x]) => `${esc(nameOf(C, v))} ${n} (${x} hit${x === 1 ? '' : 's'})`).join(', ') : ''} · took <b>${mine.t}</b>${mine.th ? ` in ${mine.th} hit${mine.th === 1 ? '' : 's'}` : ''}</div>`;
  else if (ms && d.teams?.[me] && d.teams[me] !== 'spec') h += '<div class="rp-me">Your round: no damage dealt or taken</div>';
  return h; }

// v53 HUD (spec 3, the damage report's console part): at the round's end CS2 also prints your damage report to the
// developer console, one line per player — 'Damage Given to "<name>" - <n> in <h> hit(s)' and 'Damage Taken from
// "<name>" - …', under a "Player: <you> - Damage Given / Taken" heading and a dashed rule. (That wording is the game
// binary's, not in the install's text files: csgo_english.txt has only the death panel's "Damage given / taken"; it is
// written here as CS2 prints it.) From the round's own report (arena-defuse.js roundReport): "taken from" is your own f
// list (every enemy who hurt you); a report from an older host has no f — then the others' g lines naming you (each
// attacker's top 3 there, so a 4th victim's line was missing: the critic's confirmed bug). Pure: the tests call it.
export function damageReportLines(sum, me, C) {
  if (!sum || !me) return []; const L = [], mine = sum[me], hit = h => h + (h === 1 ? ' hit' : ' hits'), rule = '-------------------------', nm = nameOf(C, me);
  L.push(`Player: ${nm} - Damage Given`, rule); for (const [v, n, h] of mine?.g || []) L.push(`Damage Given to "${nameOf(C, v)}" - ${n} in ${hit(h)}`);
  L.push(`Player: ${nm} - Damage Taken`, rule);
  if (Array.isArray(mine?.f)) for (const [k, n, h] of mine.f) L.push(`Damage Taken from "${nameOf(C, k)}" - ${n} in ${hit(h)}`);
  else for (const [k, e] of Object.entries(sum)) { if (k === me) continue; for (const [v, n, h] of e?.g || []) if (v === me) L.push(`Damage Taken from "${nameOf(C, k)}" - ${n} in ${hit(h)}`); }
  return L; }

// HUD parity — your own damage, as CS2 shows it from the round's end until the next round goes live: under each enemy's
// portrait "X in N" (dealt, green) and what they did to you (taken, red), and lines in the chat area. The round's report
// is the one just ended: during its 'over' phase sumN === d.n; the next freeze has already counted the new round (d.n++
// in newRound), so there sumN === d.n − 1. Anything else (live, a stale or missing report): null. → { [enemy key]:
// { g: [damage, hits] dealt, t: [damage, hits] taken } } — only enemies with damage either way. Pure; gd-hud.js caches it.
export function roundDamageFor(d, ms, me) {
  const r = d?.round, sum = ms?.sum; if (!r || !sum || !me || !Number.isFinite(ms.sumN)) return null;
  if (!((r.phase === 'over' && ms.sumN === d.n) || (r.phase === 'freeze' && ms.sumN === d.n - 1))) return null;
  const mine = sum[me], out = {}; let any = false;
  for (const [v, n, h] of mine?.g || []) { (out[v] ??= { g: [0, 0], t: [0, 0] }).g = [n, h]; any = true; }
  if (Array.isArray(mine?.f)) for (const [k, n, h] of mine.f) { (out[k] ??= { g: [0, 0], t: [0, 0] }).t = [n, h]; any = true; }
  else for (const [k, e] of Object.entries(sum)) { if (k === me) continue; for (const [v, n, h] of e?.g || []) if (v === me) { (out[k] ??= { g: [0, 0], t: [0, 0] }).t = [n, h]; any = true; } }   // (an older host: no f)
  return any ? out : {}; }
// The chat area's lines for it (gd-comms.js 'gd-chat-print'): one per enemy, most damage dealt first, then taken.
// → [{ cls, html }] (names escaped).
export function damageChatLines(rd, C) {
  if (!rd) return []; const hit = h => h + (h === 1 ? ' hit' : ' hits');
  return Object.entries(rd).sort((a, b) => b[1].g[0] - a[1].g[0] || b[1].t[0] - a[1].t[0]).map(([k, e]) => ({ cls: 'dmg',
    html: `<b>${esc(nameOf(C, k))}</b>: <small>given</small> <span class="g">${e.g[0]} in ${hit(e.g[1])}</span> · <small>taken</small> <span class="t">${e.t[0]} in ${hit(e.t[1])}</span>` })); }

// The panel on the page: written only when what it shows changes (a new round end, its report arriving, a new match);
// every other frame compares four values and returns — nothing allocated.
// HUD parity: with the console's report the same round's damage goes to the chat area too (gd-comms.js 'gd-chat-print',
// lines kept until the next round goes live — then 'gd-chat-clear', once).
export function createRoundPanel(el) {
  let on = false, n = -1, sumN = -1, match = '', hasMvp = false, printed = '', chatOn = false;
  return { update(d, C, ms, me) {
    const r = d?.round, show = !!r && r.phase === 'over', sn = ms ? ms.sumN : -1, mid = d ? d.match : '', mv = !!r?.mvp;
    if (chatOn && r && r.phase !== 'over' && r.phase !== 'freeze') { chatOn = false; try { globalThis.dispatchEvent?.(new CustomEvent('gd-chat-clear')); } catch {} }   // (the round is live: CS2's damage lines go)
    if (show === on && (!show || (d.n === n && sn === sumN && mid === match && mv === hasMvp))) return false;
    on = show; n = d ? d.n : -1; sumN = sn; match = mid; hasMvp = mv;
    if (!show) { el.hidden = true; return true; }
    if (ms && sn === d.n && printed !== mid + ':' + sn) { printed = mid + ':' + sn; try { globalThis.dispatchEvent?.(new CustomEvent('gd-console-print', { detail: damageReportLines(ms.sum, me, C) }));   // (v53 HUD: the console's damage report, once per round report — gd-console.js prints it)
      const lines = damageChatLines(roundDamageFor(d, ms, me), C); if (lines.length) { chatOn = true; globalThis.dispatchEvent?.(new CustomEvent('gd-chat-print', { detail: lines })); } } catch {} }
    el.innerHTML = roundPanelHTML(d, C, ms, me); el.hidden = false; return true; } }; }

// The rows of one side, sorted by kills then damage: what the scoreboard shows of each player. Money only for the viewer's
// own side (and spectators see none of it).
export function boardRows(d, C, ms, list, team, viewerTeam, me, isDown) {
  return list.filter(n => d.teams?.[key(n)] === team).map(n => { const k = key(n), s = statsOf(C, ms, k);
    return { n, key: k, bot: /^BOT /.test(n), me: k === me, dead: !!isDown?.(n), money: viewerTeam === team ? (d.money?.[k] ?? 800) : null, ...s }; })
    .sort((a, b) => b.k - a.k || b.dmg - a.dmg || a.d - b.d); }

// Round history strip: each round's winner (colour) and how it ended (icon), numbered; the half's empty slots dimmed.
export function historyHTML(ms, d) {
  const R = ms?.r || (d?.history || []).map(h => [h.winner, h.reason]);
  if (!R.length) return '';
  return `<div class="gb-hist">${R.map(([w, why], i) => `<i class="${w}" title="Round ${i + 1}: ${w === 'ct' ? 'Counter-Terrorists' : 'Terrorists'} · ${esc(winReason(why, w))}"><small>${i + 1}</small>${ICON[why] || '•'}</i>`).join('')}</div>`; }

// The Defuse Tab board: CT on top (blue), T below (yellow), each with its score; per player name (BOT tag), money (your
// side only), K, A, D, ★ MVPs, HS%, DMG. nameExtra(n) adds the page's marks (speaking, muted, bomb, kit) inside the name.
// v53 HUD (spec 3, the scoreboard's ping): CS2's first cell is the PING (scoreboard.vcss .sb-row__cell--ping: 37 px wide,
// #888, 18 px; a bot shows the small "BOT" label there instead, .sb-row__cell--ping__label--bot 12 px — so the BOT tag
// moves from the name to that cell). ping(n): the player's round trip in ms (their pose's own measure, lan/room.mjs roster).
// 1.9.2 ITEM 17: CS2's status column first (scoreboard.vxml: STATUS · PING · … · NAME; .sb-row__cell--status, 24 px): status(n) → the
// cell's picture (CS2's elimination / bomb_c4 / defuser icon, gd-equip-icons.js) or '' — the page decides who may see what.
export function boardHTML({ d, C, ms, list, viewerTeam, me, isDown, top = '', nameExtra = () => '', ping = () => null, status = () => '' }) {
  const pingCell = p => { if (p.bot) return '<td class="gb-ping"><span class="gb-bot">BOT</span></td>'; const v = ping(p.n); return `<td class="gb-ping">${Number.isFinite(v) ? Math.round(v) : ''}</td>`; };
  const head = `<tr><th class="gb-st"></th><th class="gb-ping">PING</th><th>PLAYER</th><th class="n">$</th><th class="n">K</th><th class="n">A</th><th class="n">D</th><th class="n">★</th><th class="n">HS%</th><th class="n">DMG</th></tr>`;
  const block = (team, label) => { const rows = boardRows(d, C, ms, list, team, viewerTeam, me, isDown);
    return `<div class="col gb ${team}"><div class="th"><span>${label}</span><b>${d.score?.[team] ?? 0}</b></div><table>${head}${rows.map(p => `<tr class="${p.dead ? 'dead' : ''}${p.me ? ' me' : ''}"><td class="gb-st">${status(p.n) || ''}</td>${pingCell(p)}<td>${esc(p.bot ? p.n.slice(4) : p.n)}${nameExtra(p.n)}</td><td class="n">${p.money === null ? '' : '$' + p.money.toLocaleString('en-US')}</td><td class="n">${p.k}</td><td class="n">${p.a}</td><td class="n">${p.d}</td><td class="n gb-mvp">${p.mvp ? '★' + p.mvp : ''}</td><td class="n">${p.hsp}%</td><td class="n">${p.dmg}</td></tr>`).join('') || '<tr><td colspan="10"><small>nobody</small></td></tr>'}</table></div>`; };
  return top + historyHTML(ms, d) + `<div class="cols gbc">${block('ct', 'COUNTER-TERRORISTS')}${block('t', 'TERRORISTS')}</div>`; }

export const ROUND_PANEL_CSS = `
#ar-rp{position:fixed;top:calc(var(--gd-view-top,0px) + 190 * var(--gd-u,1px));left:50%;transform:translateX(-50%);z-index:41;pointer-events:none;display:flex;flex-direction:column;align-items:center;gap:.5em;font:600 calc(6px + .9vmin) system-ui;color:#e8eef2;text-shadow:0 1px 3px #000;width:max-content;max-width:94vw}
#ar-rp[hidden]{display:none}
/* v53 HUD — CS2's win banner (hudwinpanel.vcss .WinPanel__Result, the user's install): 400 × 80 px at 1080 p (the HUD unit
   --gd-u, gd-hud.js), 4 px side borders and a fill in the winner's colour (t-color #eabe54 on rgba(66, 46, 8, .85), ct-color
   rgb(150, 200, 250) on rgba(9, 40, 61, .85); your side lost: negativeColor #DB4437 on rgba(32, 2, 2, .877)), the world
   blurred behind; the swoosh: scale3d(0, 1, 1) → 1 over 0.25 s ease-in; the team-colour flash: the double arrows and the
   glow come in at brightness 10 → 1 after 0.5 s (0.25 s; ours: a glow layer in the team colour) sliding 25 px in; the
   title 64 px bold, 8 px letter spacing, uppercase, shrunk to fit its 340 px, from 1.5× down to its size over 5 s ease-in
   (pre-transform-scale2d 1.5 → 1, transition 5 s). Nothing under the title: CS2's banner has no reason line. */
#ar-rp .rp-ban{--rc:#eabe54;--rb:rgba(66,46,8,.85);position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;width:calc(400 * var(--gd-u,1px));min-height:calc(80 * var(--gd-u,1px));box-sizing:border-box;padding:0 calc(46 * var(--gd-u,1px));border-left:calc(4 * var(--gd-u,1px)) solid var(--rc);border-right:calc(4 * var(--gd-u,1px)) solid var(--rc);border-radius:3px;background:var(--rb);-webkit-backdrop-filter:blur(2px);backdrop-filter:blur(2px);color:#fff;animation:rp-swoosh .25s ease-in both;overflow:hidden}
#ar-rp .rp-ban.ct{--rc:#96c8fa;--rb:rgba(9,40,61,.85)}#ar-rp .rp-ban.lost{--rc:#db4437;--rb:rgba(32,2,2,.877)}
#ar-rp .rp-ban:after{content:'';position:absolute;inset:0;background:radial-gradient(closest-side,var(--rc),#0000);opacity:0;animation:rp-flash .45s .5s ease-out both;pointer-events:none}
#ar-rp .rp-ban b{font:700 calc(48 * var(--gd-u,1px))/1.15 'GD HUD','Barlow Semi Condensed',system-ui;letter-spacing:calc(6 * var(--gd-u,1px));text-transform:uppercase;white-space:nowrap;color:#fff;animation:rp-grow 5s ease-in both}#ar-rp .rp-ban.ct b{font-size:calc(34 * var(--gd-u,1px));letter-spacing:calc(4 * var(--gd-u,1px))}
#ar-rp .rp-ban .rp-ar{position:absolute;top:50%;margin-top:calc(-16 * var(--gd-u,1px));font:700 calc(30 * var(--gd-u,1px))/1 system-ui;font-style:normal;color:var(--rc);animation:rp-arl .25s .5s ease-out both}#ar-rp .rp-ban .rp-ar.l{left:calc(12 * var(--gd-u,1px));transform:scaleX(-1)}#ar-rp .rp-ban .rp-ar.r{right:calc(12 * var(--gd-u,1px));animation-name:rp-arr}
@keyframes rp-swoosh{0%{opacity:0;transform:scaleX(0)}100%{opacity:1;transform:scaleX(1)}}@keyframes rp-flash{0%{opacity:.9}100%{opacity:0}}@keyframes rp-grow{0%{transform:scale(1.5)}100%{transform:scale(1)}}
@keyframes rp-arl{0%{opacity:0;transform:translateX(calc(-25 * var(--gd-u,1px))) scaleX(-1)}100%{opacity:1;transform:scaleX(-1)}}@keyframes rp-arr{0%{opacity:0;transform:translateX(calc(25 * var(--gd-u,1px)))}100%{opacity:1;transform:none}}
#ar-rp .ct{color:#8fc4ff}#ar-rp .t{color:#ffc36b}
/* CS2's MVP section (hudwinpanel.vcss .MVP_section): 90 px tall, 640 px wide (non-Premier; 920 in Premier), the winner's
   fill (the banner's .85 colours), faded out at both ends (its opacity mask: ours a gradient mask), opening like the banner —
   scale3d(0, 1, 1) → 1 over 0.25 s — 0.25 s after it, its white cover gone 0.25 s later (.MVP__white); the avatar 72 px
   (#6d6d6d → #464646 when there is no picture: ours the name's first letter), 8 px gap; the reason a tag in the winner's
   colour, black 18 px on 21 px (.MVP__Reason), over the name, 28 px black weight in the winner's colour, 250 px with an
   ellipsis (.MVP__WinnerName); 16 px under the banner (.WinPanelTopSection margin-bottom). */
#ar-rp .rp-mvp{--rc:#eabe54;--rb:rgba(66,46,8,.85);position:relative;display:flex;align-items:center;justify-content:center;gap:calc(8 * var(--gd-u,1px));width:calc(640 * var(--gd-u,1px));height:calc(90 * var(--gd-u,1px));margin-top:calc(16 * var(--gd-u,1px) - .5em);border-radius:3px;background:var(--rb);-webkit-mask-image:linear-gradient(90deg,#0000,#000 22%,#000 78%,#0000);mask-image:linear-gradient(90deg,#0000,#000 22%,#000 78%,#0000);overflow:hidden;animation:rp-swoosh .25s .25s ease-in-out both;font-family:'GD HUD','Barlow Semi Condensed',system-ui;text-shadow:none}
#ar-rp .rp-mvp.ct{--rc:#96c8fa;--rb:rgba(9,40,61,.85)}
#ar-rp .rp-mvp .rp-wh{position:absolute;inset:0;background:#fff;animation:rp-white .2s .5s ease-in both}@keyframes rp-white{0%{opacity:1}100%{opacity:0}}
@media (prefers-reduced-motion:reduce){#ar-rp .rp-wh,#ar-rp .rp-ban:after{display:none}}
#ar-rp .rp-av{display:flex;align-items:center;justify-content:center;flex:none;width:calc(72 * var(--gd-u,1px));height:calc(72 * var(--gd-u,1px));background:linear-gradient(#6d6d6d,#464646);font:700 calc(36 * var(--gd-u,1px))/1 'GD HUD',system-ui;color:#d8d8d8}
#ar-rp .rp-md{display:flex;flex-direction:column;align-items:flex-start;justify-content:center}
#ar-rp .rp-rs{height:calc(21 * var(--gd-u,1px));padding:0 calc(6 * var(--gd-u,1px));background:var(--rc);color:#000;font:600 calc(18 * var(--gd-u,1px))/calc(21 * var(--gd-u,1px)) 'GD HUD',system-ui;white-space:nowrap}
#ar-rp .rp-md b{max-width:calc(250 * var(--gd-u,1px));height:calc(38 * var(--gd-u,1px));font:900 calc(28 * var(--gd-u,1px))/calc(38 * var(--gd-u,1px)) 'GD HUD',system-ui;color:var(--rc);filter:brightness(1.5);text-shadow:0 2px 4px #141414dc;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#ar-rp .rp-me{font-size:.9em;padding:.25em .9em;background:#0009;border-radius:.3em;color:#d5dee4}
#ar-rp .rp-me b{color:#fff}
#ar-board .gb-hist{display:flex;gap:3px;flex-wrap:wrap;margin:0 0 8px}
#ar-board .gb-hist i{font-style:normal;display:flex;flex-direction:column;align-items:center;min-width:22px;padding:1px 2px;border-radius:3px;font-size:12px;line-height:1.1}
#ar-board .gb-hist i small{font-size:9px;opacity:.75}
#ar-board .gb-hist i.ct{background:#123050;color:#8fc4ff}#ar-board .gb-hist i.t{background:#4a3410;color:#ffc36b}
#ar-board .gb .th{border-radius:6px 6px 0 0}
#ar-board .gb.ct td{border-top-color:#8fc4ff22}#ar-board .gb.t td{border-top-color:#ffc36b22}
#ar-board .gb.ct tr td:first-child{box-shadow:inset 3px 0 #4f8fd8}#ar-board .gb.t tr td:first-child{box-shadow:inset 3px 0 #d9a03f}
#ar-board .gb-mvp{color:#ffd36b}
#ar-board .gb-st{width:24px;padding:2px;text-align:center;line-height:0;background:#ffffff05}#ar-board .gb-st img{display:block;width:20px;height:20px;object-fit:contain;margin:0 auto}#ar-board .gb-st small{line-height:1;font-size:14px}
#ar-board .gb-ping{width:37px;text-align:center;color:#888;font-size:18px;font-variant-numeric:tabular-nums}#ar-board th.gb-ping{font-size:11px}#ar-board .gb-ping .gb-bot{font-size:12px}
#ar-board .gb-bot{font:800 10px system-ui;padding:0 4px;border-radius:3px;background:#3d5566;color:#c9d6de;vertical-align:1px}
#ar-board .cols.gbc{gap:10px;grid-template-columns:1fr}
`;
