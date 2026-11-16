// Global Defensive (b13 hudlook): one text look for every in-game HUD text, from CS2's own panorama styles.
//
// CS2's HUD (panorama/styles/hud/*.vcss, csgostyles.vcss — read from the user's install, pak01_dir.vpk) draws its text in
// Stratum2 with NO stroke and mostly no shadow at all: the health / ammo numbers (.hud-HA-text Label: 42 px, Stratum2 bold,
// no text-shadow) stay readable on a bright map because the HUD lays a dark gradient over the bottom of the screen
// (hud.vcss #HudBottomGradient: 600 px tall, rgba(0,0,0,0.8) at the bottom fading to 0 half-way up — drawn by gd-hud.js).
// The few shadows CS2 does use, each where it uses it (Panorama's text-shadow is x y blur STRENGTH colour; the strength
// multiplies the shadow's alpha — a CSS shadow with the alpha multiplied, clamped to 1, is the same picture):
//   hud-outline-shadow 0 0 3px ×2 #00000080 → 0 0 3px #000    (team counter: alive count / text, skulls, join text)
//   weapon selection    1px 1px #00000088                       (hudweaponselection.vcss Label)
//   death notice        1px 1px 1px #000000                     (huddeathnotice.vcss .DeathNoticeContent Label)
//   alerts              1px 1px 1px ×2 #000000d2 → … #000       (hudalerts.vcss #AlertText)
//   money               0 0 3px ×0 #000000DD → none             (hudmoney.vcss .money-text-label, its last text-shadow)
// Stratum2 ships encrypted in CS2 (UPDATE-1.6.0), so the HUD font is Barlow Semi Condensed (SIL OFL 1.1, dist/fonts —
// a DIN-like semi-condensed grotesk with flat-sided bowls, the nearest free match): Medium 500 for CS2's "medium" /
// lighter labels, SemiBold 600 for running text, Bold 700 for CS2's bold numbers. No faux bold (font-synthesis: none),
// tabular figures for every number that changes, grey-scale antialiasing so light text on the dark gradient stays thin.
//
// Everything here is plain CSS, added once: no per-frame work, no layout reads; the texts keep updating only on change
// (their own modules). Only in-game elements are touched (menus keep the UI font). Specificity: every rule is
// prefixed with `html body` so it wins over the modules' own sheets whatever order they were added in.
export const HUD_FONT = "'GD HUD','Barlow Semi Condensed','Arial Narrow',system-ui,sans-serif";
export const TS = Object.freeze({
  outline: '0 0 3px #000',              // hud-outline-shadow (FILES: csgostyles.vcss @define hud-outline-shadow: 0px 0px 3px 2 #00000080)
  label: '1px 1px 0 #00000088',         // FILES: hudweaponselection.vcss CSGOHudWeaponSelection Label
  notice: '1px 1px 1px #000',           // FILES: huddeathnotice.vcss .DeathNoticeContent Label
  alert: '1px 1px 1px #000',            // FILES: hudalerts.vcss #AlertText (1px 1px 1px 2 #000000d2)
  // OURS: the large numbers' lift — CS2 has none (its bottom gradient does the work, drawn too); a 1-px soft dark edge
  // only, so a 42-unit number over a sunlit wall that rises above the gradient keeps its edge. No stroke, no halo.
  num: '0 1px 2px #00000073',
});
const U = n => `calc(${n} * var(--gd-u, 1px))`, H = 'html body ';
export const HUD_TYPE_CSS = `
:root{--gd-hud-font:${HUD_FONT};--gd-ts-outline:${TS.outline};--gd-ts-label:${TS.label};--gd-ts-notice:${TS.notice};--gd-ts-alert:${TS.alert};--gd-ts-num:${TS.num}}
${H}:is(#gd-hud,#ar-feed,#gd-feed,#gd-chat,#gd-radio,#gd-wheel,#ar-banner,#ar-prog,#ar-look,#ar-conn,#ar-over,#ar-top,#sp-bar,#sp-hud,#gd-dp,#gd-dp-skip,.gd-dp,#gd-alert,#ar-rp,#gd-radar){font-synthesis:none;-webkit-font-smoothing:antialiased;-moz-osx-font-smoothing:grayscale;text-rendering:optimizeLegibility;font-kerning:normal}
/* the kill feed (CS2 huddeathnotice.vcss): 16-unit names on hud-blur-bg-color #000000a0, 3-unit corners, padding 6 10 3;
   your own kill: a 2-unit #e10000 border on #000000e7, the names 15 units, black weight, 0.5-unit spacing */
${H}#ar-feed p{font:500 ${U(16)}/1.15 ${HUD_FONT};letter-spacing:0;text-shadow:${TS.notice};background:#000000a0;border:${U(2)} solid transparent;border-radius:${U(3)};padding:${U(5)} ${U(10)} ${U(3)};box-shadow:none}
${H}#ar-feed p.mine{border-color:#e10000;background:#000000e7;box-shadow:none;font-weight:700;font-size:${U(15)};letter-spacing:${U(.5)}}
${H}#ar-feed .as{font:500 ${U(13)} ${HUD_FONT};color:#b9c7cf}${H}#ar-feed .far{font:600 ${U(13)} ${HUD_FONT};font-variant-numeric:tabular-nums;color:#cfd8de}
/* chat and radio lines (CS2 hudchat.vcss #ChatHistoryText: 18 units, letter-spacing 0); the death notice's 1-unit shadow */
${H}#gd-feed{text-shadow:${TS.notice};letter-spacing:0}${H}#gd-feed small{font-weight:500}
${H}#gd-chat,${H}#gd-chat input,${H}#gd-chat span,${H}#gd-radio,${H}#gd-radio h4,${H}#gd-wheel{font-family:${HUD_FONT}}${H}#gd-chat input{font-weight:500;font-size:16px}
/* the round / match banners and the older centre panels: the HUD font, CS2's alert shadow */
${H}#ar-banner{font-family:${HUD_FONT};font-weight:700;letter-spacing:.04em;text-shadow:${TS.alert}}${H}#ar-banner small{font-family:${HUD_FONT};font-weight:500;letter-spacing:.02em}
${H}#ar-banner.bomb{font-weight:600;text-shadow:${TS.alert}}${H}#gd-alert b{text-shadow:${TS.alert}}
${H}:is(#ar-prog,#ar-look,#ar-conn,#ar-over,#ar-top),${H}:is(#ar-conn,#ar-over,#ar-top) small{font-family:${HUD_FONT};text-shadow:${TS.alert}}${H}#ar-top{font-variant-numeric:tabular-nums}
/* the spectator panels: the HUD font, tabular figures (they were a monospace) */
${H}#sp-bar,${H}#sp-bar :is(small,b),${H}#sp-hud,${H}#sp-hud :is(small,b,.ico,.name,.ammo){font-family:${HUD_FONT}}${H}#sp-hud{text-shadow:${TS.num};font-variant-numeric:tabular-nums}${H}#sp-hud :is(#sp-hp b,#sp-wp .ammo){font-weight:700;letter-spacing:0}${H}#sp-bar{text-shadow:${TS.notice}}
/* the death panel and the killer card (CS2 huddeathpanel.vcss: bold names, Stratum2 damage lines) */
${H}:is(#gd-dp,.gd-dp),${H}:is(#gd-dp,.gd-dp) :is(small,b,.hp,.who small,.item .hp),${H}#gd-dp-skip{font-family:${HUD_FONT}}${H}.gd-dp .hp{font-variant-numeric:tabular-nums}
/* the death panel's skip hint (huddeathpanel.vcss .DeathPanel__Navigation: text-shadow hud-outline-shadow) — it had a hard 2-px drop */
${H}#gd-dp-skip{text-shadow:${TS.outline}}
/* the place name under the radar: the HUD font, hud-outline-shadow (was system-ui with a two-layer halo) */
${H}#gd-radar small{font-family:${HUD_FONT};font-weight:600;letter-spacing:.06em;text-shadow:${TS.outline}}
/* (b13 hudlook review) CS2 draws #HudBottomGradient UNDER every HUD panel (hud.xml: it is the HUD's first child). Ours lives in
   #gd-hud (z-index 36), so a HUD piece at the same z-index added before #gd-hud was dimmed by it — the kill tally's round badge
   (gd-kill-emblem.js, bottom centre) read as a dark olive disc on a bright floor. Those bottom-of-screen pieces sit one above. */
${H}.gd-ke,${H}#sp-hud{z-index:37}
/* the round badge's number, the end-of-round panel, the ping labels: the HUD font (they were system-ui); world name tags and
   ping labels: hud-outline-shadow instead of a two-layer halo */
${H}.gd-ke :is(.ke-cn,text){font-family:${HUD_FONT}}${H}#ar-rp{font-family:${HUD_FONT}}
${H}#gd-pings .pg b{font-family:${HUD_FONT};text-shadow:${TS.outline}}${H}#gd-tags .tg>div{text-shadow:${TS.outline}}
`;
let added = false;
export function addHudType(doc = globalThis.document) { if (added || !doc?.createElement) return false; added = true; const s = doc.createElement('style'); s.id = 'gd-hud-type'; s.textContent = HUD_TYPE_CSS; (doc.head || doc.body)?.append?.(s); return true; }
