// Global Defensive · what kind of kill a kill was, for CS2's kill tally (gd-kill-emblem.js: the bottom-centre cards) and
// the host's round record (arena-defuse.js roundTally: r.kc). Pure, no DOM: the host imports it without the HUD.
// Kinds — CS2's .HUD--KillN--<kind> pips: default (skull) · headshot · slash (knife) · blast (HE) · burn (fire) · shock (taser).
export const KIND = { body: 0, head: 1, slash: 2, blast: 3, burn: 4, shock: 5 };
export const KIND_N = 6;
export const PIP_NAMES = ['default', 'headshot', 'slash', 'blast', 'burn', 'shock'];
export const pipKind = (wid, head) => head ? 1 : wid === 'knife' || wid === 'karambit' || String(wid || '').startsWith('knife') ? 2 : wid === 'he' ? 3 : wid === 'molotov' || wid === 'incendiary' ? 4 : wid === 'taser' || wid === 'zeus' ? 5 : 0;
// Marks (bits): wallbang 1 · no-scope 2 · through smoke 4 · blind 8 (the kill feed's f.how — combat-logic.js).
export const MARK_KEYS = ['wallbang', 'noscope', 'smoke', 'blind'];
export const markBits = how => !how ? 0 : (how.wallbang ? 1 : 0) | (how.noscope ? 2 : 0) | (how.smoke ? 4 : 0) | (how.blind ? 8 : 0);
// The round's kill kinds as a short string on the round object (r.kc[killer]: sent with the round, so a page that joins or
// reconnects mid-round, or a spectator, draws the same cards): two characters per kill — the kind's digit, then the marks
// as one hex digit ("1" + "1" = a wallbang head shot). CS2's cards 1–5 keep their own kills and the extra card shows the
// newest, so the string keeps the first KC_KEEP − 1 kills and, past that, its last pair is the newest kill's (≤ 32 chars).
export const KC_KEEP = 16;
const HEX = '0123456789abcdef', PAIR = []; for (let k = 0; k < KIND_N; k++) for (let m = 0; m < 16; m++) PAIR.push(String(k) + HEX[m]);   // (every pair made once)
export const killPair = (kind, marks) => PAIR[((kind | 0) % KIND_N) * 16 + ((marks | 0) & 15)];
export function addKill(kc, kind, marks) { const s = typeof kc === 'string' ? kc : '', p = killPair(kind, marks); return s.length < 2 * KC_KEEP ? s + p : s.slice(0, -2) + p; }
// kill i's kind / marks (i: 0-based; past the string: the newest pair) — charCodeAt only, nothing allocated (per frame).
const hexv = c => c >= 48 && c <= 57 ? c - 48 : c >= 97 && c <= 102 ? c - 87 : 0;
export function kindAt(kc, i) { if (typeof kc !== 'string' || kc.length < 2) return 0; const o = Math.min(i * 2, kc.length - 2); const k = kc.charCodeAt(o) - 48; return k >= 0 && k < KIND_N ? k : 0; }
export function marksAt(kc, i) { if (typeof kc !== 'string' || kc.length < 2) return 0; return hexv(kc.charCodeAt(Math.min(i * 2, kc.length - 2) + 1)); }
// Our own skull (a 10 × 10 box, holes by the even-odd rule): the tally's default pip and the team counter's kill skulls.
export const SKULL_D = 'M5 .5C2.3.5.7 2.3.7 4.6c0 1.5.7 2.6 1.6 3.2V9c0 .3.2.5.5.5h4.4c.3 0 .5-.2.5-.5V7.8c.9-.6 1.6-1.7 1.6-3.2C9.3 2.3 7.7.5 5 .5zM2.3 4.9a1.15 1.15 0 1 0 2.3 0 1.15 1.15 0 1 0-2.3 0zM5.4 4.9a1.15 1.15 0 1 0 2.3 0 1.15 1.15 0 1 0-2.3 0zM5 6.2l-.55 1h1.1zM3.9 8.3h.4v1.2h-.4zM5.7 8.3h.4v1.2h-.4z';
// …as a CSS mask image (white on clear), for url() in a stylesheet.
export const SKULL_URL = `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 10 10'><path fill='#fff' fill-rule='evenodd' d='${SKULL_D}'/></svg>`)}")`;
