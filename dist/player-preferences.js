// fpsCap: the frame rate limit (Settings → Video, the console's fps_max; app.js frameCap, frame-gate.js). 60 minimum
// (the user: "FPS minimum is 60"): 60 / 90 / 120 / 144 / 165 / 180 / 200 / 240, or 0 = Unlimited (CS2's fps_max 0) —
// in GD that is one frame per display refresh: frames come from requestAnimationFrame and desktop/main.mjs sets no
// vsync-off switch, so it never goes above the screen. Auto (fpsCapAuto, the default): the display's refresh clamped to
// 120–240 and rounded up to the next choice (fpsDefaultFor: 60 / 75 / 100 Hz → 120, 144 → 144, 175 → 180, 360 → 240) —
// at or above the refresh never makes a 1-1-2 judder; the refresh comes from the desktop app (desktop:info / desktop:hz)
// or the browser's frame-gate estimate (live-settings.js feeds noteDisplayHz). Choosing a value (Settings, fps_max N)
// turns Auto off; Settings' first option or fps_max auto turns it on. fpsCapV 3 (migration in loadPreferences): a save
// from before with 120 (the old default — can't be told from a pick) → Auto; 0 < cap < 60 (the old 30 "battery") → 60;
// anything else kept as chosen. (v2 and older: 0 / none was the old "Auto · 60" → read as 120 first, so → Auto.)
// fpsHz: the last display refresh seen (Auto's value at the next launch before the refresh is measured again).
// musicKit: your CS2 music kit (Settings → Audio; gd-sounds.js kitFor) — a kit id of this computer's import, or 'random'
// (one per launch). CS2's default kit by default; a kit not imported plays the default one. Yours only: never sent.
// freezeKit (b12): the freeze's music on its own (Settings → Audio → Freeze time music; gd-sounds.js freezeKitFor) — 'same'
// (your music kit's), 'off', or a kit id of this computer's import. Yours only: never sent.
import { snapHz } from './frame-gate.js';
export const FPS_DEFAULT=120,FPS_MIN=60,FPS_MAX=1000,FPS_CHOICES=[60,90,120,144,165,180,200,240,0],FPS_AUTO_STEPS=[120,144,165,180,200,240];
export const defaultPreferences={look:1,speed:1,fov:78,headBob:false,toggleSprint:false,toggleCrouch:false,uiScale:1,assistance:'Guided',graphics:'Medium',resolutionScale:1,fpsCap:FPS_DEFAULT,fpsCapV:3,fpsCapAuto:true,musicKit:'valve_cs2_01',freezeKit:'same',showFPS:false,clickToWalk:false,autoRescope:true,viewBob:true};
// the display refresh (Hz, snapped to a real one) as last reported this session: 0 = not yet known
const HZ={v:0};const KEY='infra-player-preferences';
export function displayHz(){return HZ.v;}
// Auto's cap for a display of `hz`: clamped to 120–240, then the smallest choice at or above it (1 Hz slack: 143.9 → 144)
export function fpsDefaultFor(hz){hz=+hz;if(!(hz>0)||!Number.isFinite(hz))return FPS_DEFAULT;const c=Math.max(120,Math.min(240,hz));for(let i=0;i<FPS_AUTO_STEPS.length;i++)if(FPS_AUTO_STEPS[i]>=c-1)return FPS_AUTO_STEPS[i];return 240;}
export function fpsDefault(){return fpsDefaultFor(HZ.v);}
// a cap as stored: 0 (unlimited) or 60–1000 whole fps; anything else (missing, NaN, negative) is Auto's value
export function fpsCapOf(v){v=+v;return v===0?0:v>0&&Number.isFinite(v)?Math.max(FPS_MIN,Math.min(FPS_MAX,Math.round(v))):fpsDefault();}
function migrate(s){if(s.fpsCapV===3){s.fpsCapAuto=s.fpsCapAuto===true;return;}if(s.fpsCapV!==2&&!(+s.fpsCap>0))s.fpsCap=FPS_DEFAULT;/* (v1: an old 0 / none → the old default 120) */const c=+s.fpsCap;if(!Number.isFinite(c)||c<0||c===FPS_DEFAULT)s.fpsCapAuto=true;else{s.fpsCapAuto=false;if(c>0&&c<FPS_MIN)s.fpsCap=FPS_MIN;}s.fpsCapV=3;}
export function loadPreferences(){try{const s=JSON.parse(globalThis.localStorage?.getItem(KEY)||'{}')||{};migrate(s);s.fpsCap=s.fpsCapAuto?fpsDefaultFor(HZ.v||s.fpsHz):fpsCapOf(s.fpsCap);return {...defaultPreferences,...s};}catch{return {...defaultPreferences,fpsCap:fpsDefault()};}}
export function savePreferences(p){if(p&&p.fpsCapAuto===true)p.fpsCap=fpsDefaultFor(HZ.v||p.fpsHz);/* (Auto: the cap always the display's) */try{localStorage.setItem('infra-player-preferences',JSON.stringify(p));}catch{}if(globalThis.document?.documentElement)document.documentElement.style.setProperty('--game-ui-scale',p.uiScale);globalThis.dispatchEvent?.(new CustomEvent('infra-preferences',{detail:p}));}
// the console's fps_max / Settings: saved and live at once (app.js keeps lab's Settings object's fpsCap in step, gd-menu.js
// its fpsCapAuto, so the panel's next save keeps both). A value turns Auto off; setFpsAuto turns it back on.
export function setFpsCap(v){const p=loadPreferences();p.fpsCap=fpsCapOf(v);p.fpsCapAuto=false;savePreferences(p);return p.fpsCap;}
export function setFpsAuto(){const p=loadPreferences();p.fpsCapAuto=true;savePreferences(p);return p.fpsCap;}
// The display's refresh, reported (desktop:info / desktop:hz, or frame-gate.js probeRefresh in a browser): Auto follows it
// live — saved (an infra-preferences event: app.js applies the new cap) only when Auto's cap or the stored refresh changes.
export function noteDisplayHz(hz){hz=snapHz(hz);if(!hz||hz===HZ.v)return false;HZ.v=hz;let raw={};try{raw=JSON.parse(globalThis.localStorage?.getItem(KEY)||'{}')||{};}catch{}const p=loadPreferences();if(!p.fpsCapAuto||(raw.fpsCapV===3&&raw.fpsCap===p.fpsCap&&raw.fpsHz===hz))return false;p.fpsHz=hz;savePreferences(p);return true;}
// fps_max (gd-console.js): CS2's print with no value; 0 unlimited; 60–1000 (below 60: 60, and it says so); auto.
export function fpsMaxCommand(args=[]){const p=loadPreferences();if(!args.length)return {lines:[`"fps_max" = "${p.fpsCap}" ( def. "${fpsDefault()}" ) min. ${FPS_MIN}${p.fpsCapAuto?' (auto)':''}`]};const a=String(args[0]).trim().toLowerCase();if(a==='auto')return {lines:[`fps_max auto (${setFpsAuto()})`]};const v=+a;if(a===''||!Number.isFinite(v)||v<0)return {lines:[`fps_max: 0 (unlimited) or ${FPS_MIN}–${FPS_MAX}`],error:true};const set=setFpsCap(v);return {lines:v>0&&v<FPS_MIN?[`fps_max clamped to ${FPS_MIN} (minimum)`,`fps_max ${set}`]:[`fps_max ${set}`]};}
// cl_showfps [n] (gd-console.js; 1.9.2 ITEM 19): CS2's fps meter cvar (default 0 [WEB DumpSource2 convars.txt]) turns GD's performance
// overlay (gdPerf: fps, frame time, CPU vs GPU, draw calls, triangles, texture memory, VSync / fps_max — gd-perf-overlay.js, F9) on
// for any n ≥ 1, off for 0; saved like Settings' checkbox. No value: CS2's print.
export function showFpsCommand(args=[]){const p=loadPreferences();const cur=p.gdPerf?1:0;if(!args.length)return {lines:[`"cl_showfps" = "${cur}" ( def. "0" )`]};const v=+String(args[0]).trim();if(!Number.isFinite(v)||v<0)return {lines:['cl_showfps: 0 (off) or 1 (the performance overlay)'],error:true};p.gdPerf=v>=1;savePreferences(p);return {lines:[`cl_showfps ${p.gdPerf?1:0}`]};}
