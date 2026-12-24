// b11 graphics SETTINGS — Settings in CS2's pages (dist/gd-settings-pages.js, dist/gd-menu.js) and Graphics quality Auto driven by
// the FPS target (dist/gd-auto-quality.js, wired in dist/app.js and dist/gd-preset.js).
//   node tests/gd-settings-pages.mjs
import { readFileSync } from 'node:fs';
const mem = new Map(); globalThis.localStorage = { getItem: k => mem.has(k) ? mem.get(k) : null, setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k) };
const AQ = await import('../dist/gd-auto-quality.js'), P = await import('../dist/gd-preset.js'), S = await import('../dist/gd-settings-pages.js');
let pass = 0, fail = 0; const ok = (name, c, info = '') => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + name + (info !== '' ? ' · ' + info : '')); };
const src = f => readFileSync(new URL('../dist/' + f, import.meta.url), 'utf8');

// ── 1. the pages: CS2's tab names and order (settings.vxml: New · Video · Audio · Game · Keyboard / Mouse · Crosshair / Scopes) ──
ok('tabs: CS2\'s Video · Audio · Game · Keyboard / Mouse · Crosshair / Scopes, in its order', S.SETTINGS_TABS.map(t => t[1]).join('|') === 'Video|Audio|Game|Keyboard / Mouse|Crosshair / Scopes');
ok('tabsHTML: one button per page, the current one pressed; an unknown page → Video', (S.tabsHTML('audio').match(/data-stab=/g) || []).length === 5 && /data-stab="audio" aria-pressed="true"/.test(S.tabsHTML('audio')) && /data-stab="video" aria-pressed="true"/.test(S.tabsHTML('nope')));
// every row the single page had (b10) is on one of the pages
{ const menu = src('gd-menu.js'), a = menu.indexOf('  function settingsView() {'), b = menu.indexOf('  function render() {'), v = menu.slice(a, b);
  const keys = ['fov', 'uiScale', 'gdPreset', 'shadows', 'shadowEdges', 'glow', 'antialias', 'reflections', 'textures', 'filtering', 'detail', 'tonemap', 'rim', 'brightness', 'sunLight', 'resolutionScale', 'fpsCap', 'invertY', 'showFPS', 'showControls', 'autoRescope', 'viewBob', 'jumpRelease', 'gunHand', 'gdPerf', 'blood', 'tracers', 'hitMarker'];
  const miss = keys.filter(k => !new RegExp(`data-set="${k}"|'${k}'`).test(v) && !(k === 'gdPreset' && v.includes('gdQualityHTML(')));
  ok('every setting of the old single page is still offered (' + keys.length + ' rows)', !miss.length, miss.join(','));
  const parts = ['gdDisplayRowsHTML(p, env)', 'gdMouseRowHTML(p)', 'musicKitHTML(p', 'voiceHTML()', 'hudEditorHTML()', 'radarEditorHTML()', 'crosshairEditorHTML(loadCrosshair())', 'data-vol=', 'data-rebind=', 'data-csimp=', 'data-pack="import"', 'data-go="diagnostics"', 'data-ctl="import"', 'gdFpsTargetHTML(', 'gdQualityHTML(', 'gdAutoStatusHTML('];
  const gone = parts.filter(x => !v.includes(x)); ok('…and every block (display, mouse, music kit, voice, HUD, radar, crosshair, volumes, keys, imports, diagnostics, FPS target, quality)', !gone.length, gone.join(','));
  const pg = id => { const i = v.indexOf('      ' + id + ': () =>'); return i < 0 ? '' : v.slice(i, v.indexOf('\n      ', i + 20) > 0 ? v.length : v.length); };
  const at = k => ['video', 'audio', 'game', 'kbm', 'crosshair'].map(id => v.indexOf('      ' + id + ': () =>')).map((s, i, A) => [s, i]).filter(([s]) => s >= 0 && v.indexOf(k) > s).pop()?.[1];
  const ids = ['video', 'audio', 'game', 'kbm', 'crosshair'];
  ok('CS2\'s grouping: display, FPS and quality on Video; volumes, music and voice on Audio; game rows, HUD and radar on Game; sensitivity, reverse mouse and keys on Keyboard / Mouse; the crosshair on its own page',
    ids[at('gdDisplayRowsHTML')] === 'video' && ids[at('data-set="fpsCap"')] === 'video' && ids[at('gdQualityHTML(')] === 'video' && ids[at('data-vol=')] === 'audio' && ids[at('voiceHTML()')] === 'audio' && ids[at('data-set="blood"')] === 'game' && ids[at('hudEditorHTML()')] === 'game' && ids[at('gdMouseRowHTML(p)')] === 'kbm' && ids[at('data-set="invertY"')] === 'kbm' && ids[at('data-rebind=')] === 'kbm' && ids[at('crosshairEditorHTML(loadCrosshair())')] === 'crosshair');
  ok('Video is simple: the per-effect options are folded under "Advanced video" (closed by default, kept open across redraws: data-key)', /<details class="gd-adv" data-key="vid-adv"><summary>Advanced video<\/summary>/.test(v) && v.indexOf("sel('shadows'") > v.indexOf('data-key="vid-adv"') && v.indexOf("sel('antialias'") > v.indexOf('data-key="vid-adv"'));
  ok('render(): the pages along the top (#cp-nav), the page kept in the body\'s key (scroll kept only on the same page)', /const nav = \$\('cp-nav'\), h = gdTabsHTML\(setTab\)/.test(menu) && /el\.dataset\.tab = tab \+ ':' \+ gdTabOf\(setTab\)/.test(menu));
  ok('a tab click shows its page; "Use the quality\'s values" resets the advanced options', /if \(b\.dataset\.stab\) \{ setTab = gdTabOf\(b\.dataset\.stab\)/.test(menu) && /if \(b\.dataset\.vadv === 'reset'\) \{ gdResetAdvanced\(settings\); savePreferences\(settings\)/.test(menu));
  ok('picking a quality sets the advanced options back to Auto (CS2\'s preset), saved; the FPS target saved as a number', /if \(k === 'gdPreset'\) \{ settings\.gdPreset = e\.target\.value; gdResetAdvanced\(settings\); savePreferences\(settings\)/.test(menu) && /settings\.gdFpsTarget = \+e\.target\.value; savePreferences\(settings\)/.test(menu));
  ok('the same panel in the main menu and the Esc menu (one #campaign-panel, panel(\'settings\'))', (menu.match(/<section id="campaign-panel"/g) || []).length === 1 && /function panel\(which = 'settings'\) \{ if \(GD_SETTINGS_TABS\.some/.test(menu)); }
ok('resetAdvanced: the saved per-effect overrides back to auto; isCustom sees them', (() => { const p = { antialias: '2', shadows: 'high', reflections: 'off', tonemap: 'filmic', gdRes: '1920x1440' }; const c0 = S.isCustom(p); S.resetAdvanced(p); return c0 && !S.isCustom(p) && p.antialias === 'auto' && p.shadows === 'auto' && p.reflections === 'auto' && p.tonemap === 'filmic' && p.gdRes === '1920x1440' && !('glow' in p); })());
ok('no saved overrides (defaults) is not Custom', !S.isCustom({ graphics: 'Medium' }) && !S.isCustom({ antialias: 'auto' }));
{ const h = S.fpsTargetHTML({}, 60), opts = [...h.matchAll(/<option value="(\d+)" ?(selected)?/g)].map(m => m[1] + (m[2] ? '*' : ''));
  ok('FPS target: 60 by default, 60–240; above a 60 Hz display greyed "above your display"', opts[0] === '60*' && opts.length === AQ.FPS_TARGETS.length && (h.match(/· above your display/g) || []).length === AQ.FPS_TARGETS.length - 1, opts.join(',')); }
{ const h = S.qualityHTML('auto', { preset: 'Low', target: 60 }); ok('Graphics quality: "Auto · Low (target 60 FPS)" selected, then every preset', /value="auto" selected>Auto · Low \(target 60 FPS\)/.test(h) && P.presetsFor().every(n => h.includes(`value="${n}"`)) && h.includes('value="Lowest"') === P.IS_WINDOWS);   // (1.9.9: Lowest on Windows only)
  ok('a quality picked by hand shows selected', /value="Medium" selected/.test(S.qualityHTML('Medium', {}))); }

// ── 2. the controller (pure, fake clock) ──
let T = 0; const clock = () => T;
const feed = (q, fps, secs, o = {}) => { let to = null; const ms = 1000 / fps, late = o.late || 0; for (let t = 0; t < secs * 1000; t += 500) { const n = Math.round(fps / 2); for (let i = 0; i < n; i++) q.frame(i < late * n ? 40 : ms); T += 500; const r = q.tick({ measuring: o.measuring ?? true, safe: o.safe ?? true, atCeiling: o.atCeiling ?? true, gpuMs: o.gpuMs ?? null }); if (r) { to = r; if (o.stop) return to; } } return to; };
mem.clear(); T = 1e6;
const settle = q => feed(q, 60, 8);   // (the 6 s after a start or a change are not judged: two 4 s windows)
{ const q = AQ.createAutoQuality({ gpu: 'GPU-A', clock }); ok('starts at the detected preset (nothing remembered)', q.configure({ target: 60, detected: 'Medium' }) === 'Medium' && q.preset === null);
  ok('the first 6 s are not judged (settle)', feed(q, 50, 8) === null);
  ok('two missed 4 s windows (50 fps for a 60 target) → one step down: Low', feed(q, 50, 8, { stop: true }) === 'Low' && q.preset === 'Low', q.status.changes.map(c => c.to).join());
  ok('…remembered for this GPU and target', JSON.parse(mem.get(AQ.AUTOQ_KEY)).t['60'].preset === 'Low');
  ok('holding the target at Low: the preset it left (Medium) is not tried for 5 minutes', feed(q, 60, 290) === null && q.status.state === 'holding');
  ok('then 60 s clean with the resolution at its ceiling → a trial one step up (Medium)', feed(q, 60, 20, { stop: true }) === 'Medium');
  ok('a miss inside the trial → straight back to Low (one missed window is enough)', (settle(q), feed(q, 50, 4.5, { stop: true })) === 'Low');
  ok('…the block doubles (10 min): no trial within 9 minutes', JSON.parse(mem.get(AQ.AUTOQ_KEY)).t['60'].fails.Medium[0] === 2 && feed(q, 60, 9 * 60) === null);
  ok('after it, a trial that holds 30 s stays (its failure count kept: review)', feed(q, 60, 120, { stop: true }) === 'Medium' && feed(q, 60, 40) === null && JSON.parse(mem.get(AQ.AUTOQ_KEY)).t['60'].fails.Medium?.[0] === 2);
  ok('…forgiven only after 10 min held at that preset without a miss', (feed(q, 60, 9 * 60, { atCeiling: false }), !!JSON.parse(mem.get(AQ.AUTOQ_KEY)).t['60'].fails.Medium) && (feed(q, 60, 70, { atCeiling: false }), !JSON.parse(mem.get(AQ.AUTOQ_KEY)).t['60'].fails.Medium)); }
// (review) a marginal machine: Medium holds 60 in calm play, 50 fps in a 15 s fight every 110 s; High never holds. Before the
// review a passed trial cleared the block and Auto cycled Low ↔ Medium every ~6–10 min forever; now the blocks keep doubling.
{ mem.clear(); const q = AQ.createAutoQuality({ gpu: 'GPU-M', clock }); q.configure({ target: 60, detected: 'Medium' }); const t0 = T;
  for (let s = 0; s < 7200; s += .5) { const i = AQ.AUTO_ORDER.indexOf(q.status.preset), fight = s % 110 >= 50 && s % 110 < 65, fps = i >= 3 ? 40 : i === 2 && fight ? 50 : 60; for (let k = 0; k < fps / 2; k++) q.frame(1000 / fps); T += 500; q.tick({ measuring: true, safe: s % 110 > 100, atCeiling: true }); }
  const ch = q.status.changes, late = ch.filter(c => c.at - t0 > 3600000);
  ok('never thrashes on a marginal machine: at most 15 changes in 2 h, at most 5 in the second hour', ch.length <= 15 && late.length <= 5, ch.length + ' / ' + late.length + ' · ' + ch.map(c => Math.round((c.at - t0) / 60000) + 'm ' + c.to).join(', ')); }
{ mem.clear(); const q = AQ.createAutoQuality({ gpu: 'GPU-A', clock }); q.configure({ target: 60, detected: 'High' }); settle(q);
  ok('severe (under 75 % of the target): one window is enough', feed(q, 30, 4.5, { stop: true }) === 'Medium');
  ok('a miss decided in a fight waits for a quiet moment…', (settle(q), feed(q, 30, 9, { safe: false })) === null && q.status.pending === 'Low');
  ok('…and switches there', feed(q, 30, 1, { safe: true, stop: true }) === 'Low');
  settle(q); ok('…or after 20 s without one (Deathmatch)', feed(q, 30, 30, { safe: false, stop: true }) === 'Very Low');
  ok('never below Very Low', feed(q, 20, 30) === null && q.preset === 'Very Low'); }
{ mem.clear(); const q = AQ.createAutoQuality({ gpu: 'GPU-A', clock }); q.configure({ target: 60, detected: 'Low' }); settle(q);
  ok('no step up while the dynamic resolution is below its ceiling', feed(q, 60, 90, { atCeiling: false }) === null);
  ok('no step up when the GPU timer says the frame is over 60 % busy', feed(q, 60, 90, { gpuMs: 12 }) === null);
  ok('up with a GPU timer under 60 %', feed(q, 60, 70, { gpuMs: 6, stop: true }) === 'Medium');
  ok('late frames (> 10 % over 1.5 × the interval) count as a miss', (settle(q), feed(q, 60, 4.5, { late: .2, stop: true })) === 'Low'); }
{ mem.clear(); const q = AQ.createAutoQuality({ gpu: 'GPU-A', clock }); q.configure({ target: 60, detected: 'Medium' }); settle(q);
  ok('not measuring (loading card, menus over the cap, window behind): no judgement', feed(q, 20, 30, { measuring: false }) === null && q.status.state === 'paused');
  settle(q); ok('near the target (between a miss and clean): nothing changes', feed(q, 56, 60) === null && q.status.state === 'near target'); }
{ mem.clear(); const q = AQ.createAutoQuality({ gpu: 'GPU-A', clock }); q.configure({ target: 60, detected: 'Medium' }); settle(q); feed(q, 40, 9);
  const q2 = AQ.createAutoQuality({ gpu: 'GPU-A', clock }); ok('a new launch on the same GPU starts where it was found', q2.configure({ target: 60, detected: 'Medium' }) === 'Low');
  ok('another target has its own record (144: from the detected one)', q2.configure({ target: 144, detected: 'Medium' }) === 'Medium');
  const q3 = AQ.createAutoQuality({ gpu: 'GPU-B', clock }); ok('another GPU starts again', q3.configure({ target: 60, detected: 'High' }) === 'High');
  ok('a software renderer: Very Low only', q3.configure({ target: 60, detected: 'Very Low', max: 'Very Low' }) === 'Very Low'); }
ok('effective target: the player\'s, never above the FPS limit or the display', AQ.effectiveTarget(144, 120, 60) === 60 && AQ.effectiveTarget(60, 240, 144) === 60 && AQ.effectiveTarget(144, 0, 165) === 144 && AQ.effectiveTarget(90, 60, 0) === 60);
ok('targetOf: 60 by default; a saved value kept', AQ.targetOf({}) === 60 && AQ.targetOf({ gdFpsTarget: 144 }) === 144 && AQ.targetOf({ gdFpsTarget: 'x' }) === 60);

// ── 3. gd-preset: the override only under Auto ──
{ const M3 = 'ANGLE (Apple, ANGLE Metal Renderer: Apple M3, Unspecified Version)', dev = { renderer: M3, preset: 'Low', rule: 2 };
  P.setAutoOverride('Medium');
  ok('Auto (unset or "auto"): the controller\'s choice', P.resolveGdPreset({}, dev, M3) === 'Medium' && P.resolveGdPreset({ gdPreset: 'auto' }, dev, M3) === 'Medium');
  ok('a preset picked by hand is respected', P.resolveGdPreset({ gdPreset: 'High' }, dev, M3) === 'High' && P.resolveGdPreset({ gdPreset: 'Low' }, dev, M3) === 'Low');
  ok('a High kept from before v53 (no choice since) is respected', P.resolveGdPreset({}, { ...dev, hadGraphics: 'High' }, M3) === 'High' && P.resolveGdPreset({ gdPreset: 'auto' }, { ...dev, hadGraphics: 'High' }, M3) === 'Medium');
  ok('isAutoPreset matches', P.isAutoPreset({}, dev) && P.isAutoPreset({ gdPreset: 'auto' }, { hadGraphics: 'High' }) && !P.isAutoPreset({ gdPreset: 'Medium' }, dev) && !P.isAutoPreset({}, { hadGraphics: 'High' }));
  P.setAutoOverride(null); ok('no override: the detected preset (as before)', P.resolveGdPreset({}, dev, M3) === 'Low');
  ok('an unknown name is no override', P.setAutoOverride('Potato') === null); }

// ── 4. app.js wiring ──
{ const app = src('app.js');
  ok('app.js: one controller for this GPU; its preset set as gd-preset\'s override (kept current under a hand-picked preset too)', /const gdAutoQ=createAutoQuality\(\{gpu:gpuName\}\)/.test(app) && /return setAutoOverride\(gdAutoQ\.configure\(\{target:gdAutoTgt/.test(app));
  ok('…the target: the player\'s, under the FPS limit and the display\'s refresh (not the refresh with VSync off: 1.9.2 ITEM 19)', /gdAutoTgt=effectiveTarget\(autoTargetOf\(preferences\),\+preferences\.fpsCap,gdGate\?\.free\?0:displayHz\(\)\|\|\+preferences\.fpsHz\|\|0\)/.test(app));
  ok('…frames fed only in a GD match; measured only under Auto, window in front, no loading card, cap ≥ target; software: Very Low only', /gdAutoQ\.frame\(frameMs\)/.test(app) && /const meas=auto&&gdFrame&&(!gdPerfTest\?\.hold&&)?!softwareGL&&!document\.hidden&&!gdLoadShown\(\)/.test(app) && /frameCap\(\)>=gdAutoTgt/.test(app) && /max:softwareGL\?'Very Low':'Ultra'/.test(app));
  ok('…switched at gdSafe(), with the dynamic resolution\'s ceiling and the GPU timer as inputs; set before the first preset sync', /safe:gdSafe\(\),atCeiling:renderer\.getPixelRatio\(\)>=graphicsCeiling\(\)-\.01/.test(app) && app.indexOf('gdAutoConf();\ngdReady=true;gdPresetSync(false);') > 0); }

console.log(pass + '/' + (pass + fail) + ' gd-settings-pages'); if (fail) process.exit(1);
