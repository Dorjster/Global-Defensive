// Global Defensive (b13 hudlook) · the HUD's text look from CS2's own panorama styles (dist/gd-hud-type.js, dist/gd-hud.js):
//  · every shadow is CS2's own for that text (hud-outline-shadow, the weapon selection's, the death notice's, the
//    alerts'), converted from Panorama's x y blur STRENGTH colour; the numbers' lift is a 1-unit soft edge, no halo;
//  · no -webkit-text-stroke and no multi-layer halo anywhere in the HUD's sheets;
//  · CS2's #HudBottomGradient (hud.vcss: 600 units, rgba(0,0,0,0.8) at the bottom to 0 half-way) under the HUD;
//  · the font: Barlow Semi Condensed (OFL) Medium / SemiBold / Bold faces, real TrueType files, the licence beside them;
//    no faux bold (font-synthesis: none), tabular figures, grey-scale antialiasing;
//  · in-game texts that used system-ui / a monospace (kill feed, chat, banners, spectator panels, death panel) take it;
//  · plain CSS added once (idempotent), no per-frame work: the sheet is static text, rules prefixed `html body`.
//   node tests/gd-hud-type.mjs
import { readFileSync, existsSync } from 'node:fs';
const T = await import('../dist/gd-hud-type.js');
let n = 0, bad = 0; const ok = (c, name, d = '') => { n++; if (!c) bad++; if (!c || process.argv.includes('-v')) console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 300) : '')); };
const src = f => readFileSync(new URL('../dist/' + f, import.meta.url), 'utf8');
const hud = src('gd-hud.js'), css = T.HUD_TYPE_CSS;
// Panorama text-shadow: x y blur strength colour — the strength multiplies the colour's alpha (clamped to 1).
const pano = (x, y, blur, k, hex) => { const a = Math.min(1, (parseInt(hex.slice(7, 9) || 'ff', 16) / 255) * k); return { x, y, blur, a: Math.round(a * 255) }; };
const cssSh = s => { const m = /^(-?\d+)(?:px)? (-?\d+)(?:px)? (?:(\d+)(?:px)? )?#([0-9a-f]{3,8})$/i.exec(s); if (!m) return null; let h = m[4]; if (h.length <= 4) h = [...h].map(c => c + c).join(''); return { x: +m[1], y: +m[2], blur: +(m[3] || 0), a: h.length === 8 ? parseInt(h.slice(6), 16) : 255 }; };
const same = (a, b) => a && b && a.x === b.x && a.y === b.y && a.blur === b.blur && Math.abs(a.a - b.a) <= 2;
ok(same(cssSh(T.TS.outline), pano(0, 0, 3, 2, '#00000080')), 'hud-outline-shadow = csgostyles.vcss 0px 0px 3px 2 #00000080 (alpha × 2)', T.TS.outline);
ok(same(cssSh(T.TS.label), pano(1, 1, 0, 1, '#00000088')), 'weapon selection labels = hudweaponselection.vcss 1px 1px #00000088', T.TS.label);
ok(same(cssSh(T.TS.notice), pano(1, 1, 1, 1, '#000000ff')), 'kill feed / chat = huddeathnotice.vcss 1px 1px 1px #000000', T.TS.notice);
ok(same(cssSh(T.TS.alert), pano(1, 1, 1, 2, '#000000d2')), 'alerts / banners = hudalerts.vcss 1px 1px 1px 2 #000000d2 (alpha × 2)', T.TS.alert);
{ const s = cssSh(T.TS.num.replace(/^0 1px 2px /, '0 1 2 ')); ok(!!s && s.x === 0 && s.y === 1 && s.blur === 2 && s.a < 128 && !T.TS.num.includes(','), 'the numbers: one soft 1-unit edge under half opacity, no halo (CS2 has none; its gradient does the work)', T.TS.num); }
// no stroke, no halo stacks left in the HUD's own sheets
const sheets = { 'gd-hud.js': hud, 'gd-hud-type.js': css, 'gd-hud-alerts.js': src('gd-hud-alerts.js') };
for (const [f, s] of Object.entries(sheets)) ok(!/-webkit-text-stroke|paint-order\s*:\s*stroke/.test(s), `${f}: no text stroke`);
ok(!/text-shadow:0 0 3px #000d/.test(hud) && /color:#fff;text-shadow:\$\{TS\.num\}/.test(hud), 'gd-hud.js: the old dark halo (0 0 3px #000d + 1px 1px 1px #0008) is gone; the root takes TS.num');
ok(/#gd-hud \.vb:before\{content:'';position:absolute;left:0;right:0;bottom:0;height:\$\{U\(600\)\};background:linear-gradient\(0deg,#000c,#0000 50%\);pointer-events:none\}/.test(hud), 'gd-hud.js: CS2\'s #HudBottomGradient — 600 units, #000c (0.8) at the bottom to 0 at half its height, static, no pointer events');
ok(/white-space:nowrap;font:500 \$\{U\(16\)\}\/\$\{U\(18\)\} 'GD HUD'[^;]*;color:#fff;text-shadow:\$\{TS\.label\};display:none\}/.test(hud) && /text-align:center;color:#fff;text-shadow:\$\{TS\.label\}\}/.test(hud), 'gd-hud.js: weapon names (Medium, 16 units) and slot numbers take the weapon selection\'s shadow');
ok((hud.match(/text-shadow:\$\{TS\.outline\}/g) || []).length >= 3, 'gd-hud.js: the team counter\'s alive text, kill count and damage tags take hud-outline-shadow');
// the font files
for (const w of [500, 600, 700]) { const f = new URL(`../dist/fonts/barlow-semi-condensed-${w}.ttf.bin`, import.meta.url), b = existsSync(f) ? readFileSync(f) : null;
  ok(!!b && b.readUInt32BE(0) === 0x00010000 && b.length > 50000 && /Barlow Semi Condensed/.test(b.toString('latin1')), `fonts/barlow-semi-condensed-${w}.ttf.bin: a real TrueType Barlow Semi Condensed face`);
  ok(hud.includes(`barlow-semi-condensed-${w}.ttf.bin`), `gd-hud.js declares the ${w} face`); }
ok(/font-weight:400 500;font-display:swap/.test(hud), 'the Medium face answers 400 and 500 (CS2\'s lighter / medium labels; never the 600 face standing in)');
ok(existsSync(new URL('../dist/fonts/OFL-BarlowSemiCondensed.txt', import.meta.url)) && /Medium 500/.test(src('fonts/README.txt')), 'the SIL OFL licence sits beside the faces; the README lists the Medium face');
ok(/font-synthesis:none/.test(css) && /-webkit-font-smoothing:antialiased/.test(css), 'no faux bold, grey-scale antialiasing on every HUD text');
// the in-game texts that used system-ui or a monospace
for (const [sel, why] of [['#ar-feed p', 'kill feed'], ['#gd-chat', 'chat entry'], ['#ar-banner', 'round banners'], ['#sp-hud', 'spectator numbers'], ['#gd-dp', 'death panel'], ['#ar-prog', 'old progress panel']]) { const rule = css.split('}').find(r => r.includes(sel) && /font(-family)?:/.test(r)) || ''; ok(rule.includes(T.HUD_FONT), `${why} (${sel}) takes the HUD font`, rule.slice(0, 160)); }
ok(/#ar-feed p\{font:500 calc\(16 \* var\(--gd-u, 1px\)\)/.test(css) && /background:#000000a0/.test(css) && /#ar-feed p\.mine\{border-color:#e10000;background:#000000e7/.test(css), 'kill feed: 16-unit names on #000000a0; your own kill a #e10000 border on #000000e7 (huddeathnotice.vcss)');
{ const rules = css.split('\n').filter(l => /\{/.test(l) && !/^\s*(:root|\/\*|$)/.test(l)); ok(rules.length > 8 && rules.every(l => l.split('}').filter(r => r.includes('{')).every(r => /^\s*html body /.test(r) || /^\s*,?\s*html body /.test(r))), 'every rule is prefixed `html body` (it wins over the modules\' own sheets in any order)', rules.find(l => !/^\s*html body /.test(l)) || ''); }
ok(/\(document\.head \|\| document\.body\)\.append\?\.\(css\); addHudType\(document\);/.test(hud) && /import \{ addHudType, TS \} from '\.\/gd-hud-type\.js';/.test(hud), 'gd-hud.js adds the sheet once, with its own');
{ const added = []; const doc = { createElement: () => ({}), head: { append: e => added.push(e) } }; const a = T.addHudType(doc), b = T.addHudType(doc); ok(a === true && b === false && added.length === 1 && added[0].id === 'gd-hud-type' && added[0].textContent === css, 'addHudType: one <style id="gd-hud-type">, a second call adds nothing'); }
ok(/html body #gd-dp-skip\{text-shadow:0 0 3px #000\}/.test(css), 'death panel skip hint: hud-outline-shadow (huddeathpanel.vcss .DeathPanel__Navigation), not a hard 2-px drop');
ok(/html body #gd-radar small\{font-family:'GD HUD'[^}]*text-shadow:0 0 3px #000\}/.test(css), 'radar place name: the HUD font, hud-outline-shadow (no two-layer halo)');
// (review) the bottom gradient sits under the other bottom-of-screen HUD pieces, as CS2's does (first child of its HUD)
{ const zOf = (s, sel) => { const i = s.indexOf(sel + '{'); const m = i < 0 ? null : /z-index:(\d+)/.exec(s.slice(i, s.indexOf('}', i))); return m ? +m[1] : null; };
  const hudZ = zOf(hud, '#gd-hud'), lift = /html body \.gd-ke,html body #sp-hud\{z-index:(\d+)\}/.exec(css);
  ok(hudZ != null && !!lift && +lift[1] > hudZ, 'the kill tally badge and the spectator HUD sit above #gd-hud (its bottom gradient no longer dims them)', `#gd-hud ${hudZ}, lift ${lift?.[1]}`); }
ok(/html body \.gd-ke :is\(\.ke-cn,text\)\{font-family:'GD HUD'/.test(css) && src('gd-kill-emblem.js').includes('.ke-cn{') && /html body #gd-pings \.pg b\{font-family:'GD HUD'[^}]*text-shadow:0 0 3px #000\}/.test(css) && /html body #gd-tags \.tg>div\{text-shadow:0 0 3px #000\}/.test(css), 'round badge number, ping labels: the HUD font; ping labels and world name tags: hud-outline-shadow');
ok(!/requestAnimationFrame|setInterval|getBoundingClientRect|offsetWidth/.test(src('gd-hud-type.js')), 'gd-hud-type.js: static CSS only (no frame loop, no layout reads)');
console.log(bad ? `FAIL: gd-hud-type · ${bad} of ${n}` : `PASS: gd-hud-type · ${n} checks (CS2's HUD shadows per text, no stroke or halo, CS2's bottom gradient, Barlow Semi Condensed 500 / 600 / 700 under the OFL, the in-game texts on the HUD font, static CSS added once)`);
process.exit(bad ? 1 : 0);
