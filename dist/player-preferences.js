// fpsCap: the frame rate limit (Settings → Video, the console's fps_max; app.js frameCap, frame-gate.js). 120 by default —
// a 60 Hz laptop draws 60 under it anyway (requestAnimationFrame is bound to the refresh: desktop/main.mjs sets no
// frame-rate switches), a 120 / 144 Hz one 120 rather than heating up at 144+. 0 = unlimited (CS2's fps_max 0: every
// refresh). fpsCapV 2: saves from before it stored 0 for "Auto · 60" — that is not "unlimited", so a save without the mark
// has its 0 read as 120 (a 30 / 60 / 120 chosen then is kept); the whole object is saved, so the mark goes with it.
// musicKit: your CS2 music kit (Settings → Audio; gd-sounds.js kitFor) — a kit id of this computer's import, or 'random'
// (one per launch). CS2's default kit by default; a kit not imported plays the default one. Yours only: never sent.
export const FPS_DEFAULT=120,FPS_CHOICES=[30,60,90,120,144,165,240,0];
export const defaultPreferences={look:1,speed:1,fov:78,headBob:false,toggleSprint:false,toggleCrouch:false,uiScale:1,assistance:'Guided',graphics:'Medium',resolutionScale:1,fpsCap:FPS_DEFAULT,fpsCapV:2,musicKit:'valve_cs2_01',showFPS:false,clickToWalk:false,autoRescope:true,viewBob:true};
// a cap as stored: 0 (unlimited) or 30–1000 whole fps; anything else (missing, NaN, negative) is the default
export function fpsCapOf(v){v=+v;return v===0?0:v>0&&Number.isFinite(v)?Math.max(30,Math.min(1000,Math.round(v))):FPS_DEFAULT;}
export function loadPreferences(){try{const s=JSON.parse(globalThis.localStorage?.getItem('infra-player-preferences')||'{}')||{};if(s.fpsCapV!==2){if(!(+s.fpsCap>0))s.fpsCap=FPS_DEFAULT;s.fpsCapV=2;}/* (the migration: an old 0 / none → 120) */s.fpsCap=fpsCapOf(s.fpsCap);return {...defaultPreferences,...s};}catch{return {...defaultPreferences};}}
export function savePreferences(p){try{localStorage.setItem('infra-player-preferences',JSON.stringify(p));}catch{}if(globalThis.document?.documentElement)document.documentElement.style.setProperty('--game-ui-scale',p.uiScale);globalThis.dispatchEvent?.(new CustomEvent('infra-preferences',{detail:p}));}
// the console's fps_max: saved and live at once (app.js keeps lab's Settings object in step, so the panel's next save keeps it)
export function setFpsCap(v){const p=loadPreferences();p.fpsCap=fpsCapOf(v);savePreferences(p);return p.fpsCap;}
