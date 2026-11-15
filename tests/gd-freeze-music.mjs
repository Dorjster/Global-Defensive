// Global Defensive (b12 freezemusic) · the freeze-time music on its own choice — the user: "freeze time song should be
// selectable separate". Settings → Audio → Music → Freeze time music (player-preferences freezeKit):
//  · 'same' (the default) plays your music kit's StartRound / StartAction; a kit plays THAT kit's pair; 'off' none; a kit
//    not imported on this computer falls back to your music kit's;
//  · everything else of the round (won / lost / MVP / the 10 s and bomb counts) stays your music kit's;
//  · the real round memory (createRoundSounds with its own kit choice and the bank's events) picks those files in the freeze;
//  · the setting follows a save at once (infra-preferences) and the settings row lists Same / Off / every imported kit.
//   node tests/gd-freeze-music.mjs
import assert from 'node:assert/strict';
let n = 0; const ok = (c, m) => { assert(c, m); n++; if (process.env.V) console.log('  ok ' + m); };
// A page's window events and storage (savePreferences → infra-preferences → gd-sounds.js) before the modules load.
if (!globalThis.addEventListener) { const T = new EventTarget(); globalThis.addEventListener = T.addEventListener.bind(T); globalThis.removeEventListener = T.removeEventListener.bind(T); globalThis.dispatchEvent = T.dispatchEvent.bind(T); }
if (!globalThis.CustomEvent) globalThis.CustomEvent = class extends Event { constructor(t, o) { super(t); this.detail = o?.detail; } };
const store = {}; globalThis.localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
const S = await import('../dist/gd-sounds.js');
const { defaultPreferences, loadPreferences, savePreferences } = await import('../dist/player-preferences.js');
const { freezeKitHTML } = await import('../dist/gd-settings-pages.js');

// ── The choice ──
const K = ['valve_cs2_01', 'halo_01', 'amontobin_01'];
ok(S.freezeKitFor('same', 'halo_01', K) === 'halo_01' && S.freezeKitFor(undefined, 'halo_01', K) === 'halo_01', "'same' (and nothing saved): your music kit");
ok(S.freezeKitFor('amontobin_01', 'halo_01', K) === 'amontobin_01', 'a kit: that kit');
ok(S.freezeKitFor('off', 'halo_01', K) === false, "'off': none (false — not 'no kit imported')");
ok(S.freezeKitFor('gone_01', 'halo_01', K) === 'halo_01' && S.freezeKitFor('amontobin_01', null, []) === null, 'a kit not imported here: your music kit (none imported: none)');
ok(defaultPreferences.freezeKit === 'same' && loadPreferences().freezeKit === 'same', "the default: 'same' (saved per player, this computer)");

// ── The round, with the bank's own events and the default kit choice (createRoundSounds' kit) ──
const f = (k, r) => [`${k}/${r}`];
const OV = {}; for (const k of ['kitA_01', 'kitB_01']) for (const r of ['won', 'lost', 'mvp', 'start', 'action', 'ten', 'bomb10']) OV[`music.${r}@${k}`] = { files: f(k, r), vol: 1 };
S.setGdOverrides(OV); S.setMusicKits(['kitA_01', 'kitB_01']);
S.setMusicKitPref('kitA_01');
function round(pref) {
  S.setFreezeKitPref(pref); const played = [], st = { cur: null };
  const rs = S.createRoundSounds({ play: (id, o) => { played.push(id); if (id.startsWith('music.')) st.cur = id.slice(6).replace(/@.*$/, ''); return true; }, stop: () => { const w = !!st.cur; st.cur = null; return w; },
    playing: () => st.cur, prefetch: () => {}, event: () => null, voice: () => 'none' });
  const R = (phase, extra = {}) => ({ round: { id: 'm1.1', phase, at: 1000, freezeUntil: 16000, endsAt: 131000, overAt: 140000, winner: 'ct', mvp: null, planted: null, ...extra } });
  rs.update(R('freeze'), 'ct', 1000); const freeze = played.slice();
  rs.update(R('live'), 'ct', 16100); const live = played.slice(freeze.length);
  rs.update(R('live'), 'ct', 121100); const ten = played.slice(freeze.length + live.length);
  rs.update(R('over'), 'ct', 140100); const end = played.at(-1);
  return { freeze, live, ten, end };
}
let r = round('same');
ok(r.freeze.join() === 'music.start@kitA_01' && r.live[0] === 'music.action@kitA_01', "'same': the freeze plays your music kit's StartRound, its end StartAction");
ok(r.ten.join() === 'music.ten@kitA_01' && r.end === 'music.won@kitA_01', '…and the rest of the round is your music kit');
r = round('kitB_01');
ok(r.freeze.join() === 'music.start@kitB_01' && r.live[0] === 'music.action@kitB_01', 'another kit picked: the freeze plays THAT kit\'s StartRound and StartAction', JSON.stringify(r));
ok(r.ten.join() === 'music.ten@kitA_01' && r.end === 'music.won@kitA_01', '…while the 10 s count and the round\'s end stay your music kit\'s (kitA)');
r = round('off');
ok(r.freeze.length === 0 && !r.live.some(id => /^music\.(start|action)/.test(id)), "'off': no freeze music, no StartAction");
ok(r.ten.join() === 'music.ten@kitA_01' && r.end === 'music.won@kitA_01', '…the rest of the music still plays');
r = round('gone_01'); ok(r.freeze.join() === 'music.start@kitA_01', 'a kit no longer imported: your music kit\'s freeze');
// A kit with no StartRound of its own: the default kit's plain id (as every role does).
S.setGdOverrides({ ...OV, 'music.start': { files: ['default/start'], vol: 1 }, 'music.start@kitB_01': { files: [] } }); r = round('kitB_01');
ok(r.freeze.join() === 'music.start', 'a picked kit missing its StartRound: the default kit\'s track (never silence by accident)');
S.setGdOverrides(OV);
// The roles' kits, the decoding (off: nothing of the freeze decoded).
S.setFreezeKitPref('kitB_01'); ok(S.roleKit('start') === 'kitB_01' && S.roleKit('action') === 'kitB_01' && S.roleKit('won') === 'kitA_01' && S.roleKit('mvp') === 'kitA_01' && S.myFreezeKit() === 'kitB_01', 'roleKit: the freeze pair from its choice, the rest from the music kit');
S.setFreezeKitPref('off'); ok(await S.wantKit(['start', 'action']) === 0, "'off': the freeze's tracks are not decoded (no memory spent on them)");

// ── The setting, saved and followed at once ──
S.setFreezeKitPref(null);
savePreferences({ ...loadPreferences(), musicKit: 'kitA_01', freezeKit: 'kitB_01' });
ok(loadPreferences().freezeKit === 'kitB_01' && S.myFreezeKit() === 'kitB_01' && S.myKit() === 'kitA_01', 'saved: the sounds follow at once (infra-preferences), the music kit unchanged');
savePreferences({ ...loadPreferences(), freezeKit: 'off' }); ok(S.myFreezeKit() === false, '…off at once');
savePreferences({ ...loadPreferences(), freezeKit: 'same' }); ok(S.myFreezeKit() === 'kitA_01', "…'same' back to the music kit");
// (review) a Random music kit: 'same' follows the kit Random picked this session; a picked freeze kit stays that kit.
savePreferences({ ...loadPreferences(), musicKit: 'random', freezeKit: 'same' }); ok(S.myKit() && S.myFreezeKit() === S.myKit(), "Random music kit: 'same' plays the session's random kit's freeze");
savePreferences({ ...loadPreferences(), freezeKit: 'kitB_01' }); ok(S.myFreezeKit() === 'kitB_01', 'Random music kit: a picked freeze kit stays that kit');
savePreferences({ ...loadPreferences(), musicKit: 'kitA_01', freezeKit: 'same' });

// ── The settings row ──
const name = k => ({ valve_cs2_01: 'Valve, Counter-Strike 2', halo_01: 'Halo' }[k] || k);
const opts = h => [...h.matchAll(/<option value="([^"]+)" ?(selected)?/g)].map(m => m[1] + (m[2] ? '*' : '')).join();
let h = freezeKitHTML({ freezeKit: 'halo_01' }, ['valve_cs2_01', 'halo_01'], name);
ok(/data-set="freezeKit"/.test(h) && /Freeze time music/.test(h) && opts(h) === 'same,off,valve_cs2_01,halo_01*' && />Same as music kit</.test(h) && />Halo</.test(h), 'the row: Same as music kit, Off, every imported kit (by name), the saved one selected');
ok(opts(freezeKitHTML({}, K, name)).startsWith('same*') && opts(freezeKitHTML({ freezeKit: 'off' }, K, name)).includes('off*') && opts(freezeKitHTML({ freezeKit: 'gone_01' }, K, name)).startsWith('same*'), 'nothing saved / a kit gone: Same selected; Off kept');
ok(/disabled/.test(freezeKitHTML({}, [], name)), 'no kit imported: disabled');
const all = Array.from({ length: 102 }, (_, i) => 'kit' + i + '_01'); ok(opts(freezeKitHTML({}, all, name)).split(',').length === 104, 'every installed kit selectable (102 kits: 104 options)');
S.setGdOverrides({}); S.setMusicKits([]);
console.log('PASS: freeze-time music · ' + n + ' checks');
