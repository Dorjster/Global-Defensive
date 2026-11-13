// Global Defensive · CS2's grenade-throw voice line in a real, MUTED browser (Defuse on Dust II, solo): a grenade thrown
// in the live round carries the host's cue (g.vo), the feed shows CS2's radio line ('HE Grenade!' / 'Flashbang!'), the
// voice line is played once on this computer (yours: 2D) when the room has the import, a second throw within 1 s is not
// voiced (CS2's Talk<voice>:1:1), and no page errors. Nothing is heard: Chrome runs with --mute-audio and the check reads
// the game's own counters (arena-ui nadeVoStats, gd-sounds voiceStats).
//   node tests/browser/gd-nade-vo-e2e.mjs <repo> <out> [assets dir with the vo.nade import — default: the app folder]
// The room gets a temporary assets folder holding only the vo.nade entries (copied from that one; never written to).
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, copyFileSync, existsSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [root, out, src0] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const src = src0 || path.join(os.homedir(), 'Library/Application Support/Global Defensive/assets'), assets = mkdtempSync(path.join(os.tmpdir(), 'gd-vo-assets-'));
let imported = false;
try { const man = JSON.parse(readFileSync(path.join(src, 'manifest.json'), 'utf8')), G = man.models?.gdSounds || {}, S = man.models?.sounds || {}, gd = {}, snd = {};
  for (const [id, e] of Object.entries(G)) if (/^vo\.nade\./.test(id) && e?.files?.length) { gd[id] = e; for (const f of e.files) if (S[f] && existsSync(path.join(src, S[f].file))) { snd[f] = S[f]; mkdirSync(path.dirname(path.join(assets, S[f].file)), { recursive: true }); copyFileSync(path.join(src, S[f].file), path.join(assets, S[f].file)); } }
  imported = Object.keys(gd).length > 0; writeFileSync(path.join(assets, 'manifest.json'), JSON.stringify({ hash: 'vo' + Date.now().toString(36), models: { sounds: snd, gdSounds: gd } })); }
catch { writeFileSync(path.join(assets, 'manifest.json'), JSON.stringify({ hash: 'vo0', models: {} })); }
const server = spawn(process.execPath, ['lan/server.mjs'], { cwd: root, env: { ...process.env, PORT: '0', BIND: '127.0.0.1', ROOM_CODE: 'NVO001', HOST_KEY: 'k', GD_ASSETS_DIR: assets, CAMPAIGN_SAVE: path.join(mkdtempSync(path.join(os.tmpdir(), 'nvo-')), 's.json') }, stdio: ['ignore', 'pipe', 'pipe'] });
process.on('exit', () => { try { server.kill(); } catch {} });
const base = await new Promise(r => server.stdout.on('data', d => { const m = /localhost:(\d+)/.exec(String(d)); if (m) r('http://127.0.0.1:' + m[1]); }));
const b = await chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', args: ['--mute-audio', '--use-angle=metal', '--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } }); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
let ok = 0, n = 0; const check = (name, c, d = '') => { n++; if (c) ok++; console.log((c ? 'PASS ' : 'FAIL ') + name + (d !== '' ? ' · ' + String(d).slice(0, 300) : '')); };
await p.addInitScript(() => { localStorage.setItem('infra-name', 'Vox'); localStorage.setItem('infra-face-name', 'Vox'); localStorage.setItem('infra-face', 'smile'); });
await p.goto(base + '/'); await p.waitForFunction(() => globalThis.__infra?.lab, null, { timeout: 60000 }); await p.waitForTimeout(1200);
await p.evaluate(() => document.querySelector('[data-start=arena]').click()); await p.waitForTimeout(400);
await p.selectOption('#ss-ar-kind', 'defuse'); await p.selectOption('#ss-ar-map', 'dust2'); await p.selectOption('#ss-ar-bots', '0'); await p.evaluate(() => document.getElementById('ss-ar-solo').click());
await p.waitForFunction(() => document.getElementById('ar-load')?.hidden !== false && __infra.lab.arenaScene?.inArena(__infra.camera.position.z) && __infra.lab.world.operations.game.combat?.d?.teams?.vox, null, { timeout: 40000 });
await p.evaluate(() => { const e = document.getElementById('ar-team'); if (e && !e.hidden) __infra.lab.arenaUI?.teamMenu?.(false); });
if (await p.evaluate(() => __infra.lab.world.operations.game.combat.d.teams.vox) === 'spec') await p.evaluate(() => __infra.lab.lan.act({ type: 'arena', action: { type: 'team', team: 't' } }));   // (a solo room starts you watching: join the Terrorists)
await p.waitForFunction(() => { const C = __infra.lab.world.operations.game.combat, r = C.d.round; return C.d.teams.vox === 't' && r.phase === 'freeze' && !((C.down?.vox?.until || 0) > Date.now() + 5e3); }, null, { timeout: 60000 }).catch(() => {});
const team = await p.evaluate(() => __infra.lab.world.operations.game.combat.d.teams.vox); check('in a Defuse match on a side', team === 't' || team === 'ct', team);
for (const k of ['he', 'flash']) { const r = await p.evaluate(k => __infra.lab.lan.act({ type: 'arena', action: { type: 'buy-nade', kind: k } }), k); check('bought ' + k + ' in the freeze', !r?.error, JSON.stringify(r)); }
await p.waitForFunction(() => __infra.lab.world.operations.game.combat.d.round.phase === 'live', null, { timeout: 25000 });
await p.evaluate(() => __infra.lab.enter()); await p.waitForTimeout(400);
if (imported) await p.waitForTimeout(1500);   // (the prewarm decodes the sides' lines at the match's start)
const S0 = await p.evaluate(async () => { const G = await import('/gd-sounds.js'); return { started: G.voiceStats.started, ev: G.nadeVoEvent(__infra.lab.world.operations.game.combat.d.teams.vox) }; });
const throwIt = k => p.evaluate(k => { const c = __infra.camera.position; return __infra.lab.lan.act({ type: 'arena', action: { type: 'throw', kind: k, x: c.x, y: c.y, z: c.z, dx: 0, dy: .3, dz: -1, strength: 'long' } }); }, k);
let r = await throwIt('he'); check('threw the HE', !r?.error, JSON.stringify(r)); await p.waitForTimeout(300);
r = await throwIt('flash'); check('threw the flashbang at once after', !r?.error, JSON.stringify(r)); await p.waitForTimeout(900);
const st = await p.evaluate(async () => { const N = __infra.lab.world.operations.game.combat.nades || [], G = await import('/gd-sounds.js'); return { nades: N.map(g => [g.kind, g.vo ?? null]), feed: document.getElementById('gd-feed')?.textContent || '', vo: { ...__infra.lab.arenaUI.nadeVoStats }, started: G.voiceStats.started }; });
check('the host\'s cue: the HE voiced (take 0), the flashbang inside 1 s not', JSON.stringify(st.nades.filter(x => x[0] === 'he' || x[0] === 'flash')) === '[["he",0],["flash",null]]', JSON.stringify(st.nades));
check('CS2\'s radio lines in the feed: HE Grenade!, Flashbang!', /HE Grenade!/.test(st.feed) && /Flashbang!/.test(st.feed) && st.vo.chat === 2, st.feed + ' · ' + JSON.stringify(st.vo));
if (imported && S0.ev) check('the voice line played once (muted browser: counted, not heard)', st.vo.voiced === 1 && st.started > S0.started, JSON.stringify(st.vo) + ' · voices ' + S0.started + '→' + st.started);
else check('no import: nothing voiced (no stand-in)', st.vo.voiced === 0, JSON.stringify(st.vo));
await p.screenshot({ path: path.join(out, 'nade-vo-feed.png'), clip: { x: 0, y: 450, width: 640, height: 350 } });
check('no page errors', errs.length === 0, errs.join(' | '));
console.log(`${ok === n ? 'PASS' : 'FAIL'}: gd-nade-vo-e2e · ${ok}/${n} (import ${imported ? 'on' : 'off'})`);
await b.close(); server.kill(); process.exit(ok === n ? 0 : 1);
