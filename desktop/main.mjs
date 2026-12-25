// Global Defensive desktop shell (Electron). The game is the same browser client and the same room
// server as the web package: the room runs in this main process, bound to 127.0.0.1 for Solo and
// rebound to the LAN only while the player hosts. The player's models, maps, skins and the LAN key live in
// the per-user app-data folder ("Global Defensive": ~/Library/Application Support/Global Defensive, %APPDATA%\Global Defensive).
import { app, BrowserWindow, Menu, dialog, ipcMain, shell, powerSaveBlocker, screen } from 'electron';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readFile, writeFile, rename, copyFile, stat, lstat, readdir, mkdir, rm } from 'node:fs/promises';
import { constants as fsConst, readFileSync } from 'node:fs';
import path from 'node:path';
import { spawn, execFile } from 'node:child_process';
import net from 'node:net';
import dgram from 'node:dgram';
import http from 'node:http';
import os from 'node:os';

// Windows Squirrel installer events: Setup.exe runs the app with --squirrel-install (and --squirrel-updated /
// --squirrel-uninstall) and waits for it to exit. Create or remove the Start menu and desktop shortcuts and
// quit straight away; the game itself must not start during install or uninstall.
const squirrel = process.platform === 'win32' && /^--squirrel-(install|updated|uninstall|obsolete)$/.exec(process.argv[1] || '');
if (squirrel) {
  const update = path.resolve(path.dirname(process.execPath), '..', 'Update.exe'), exe = path.basename(process.execPath);
  const done = () => app.exit(0);
  if (squirrel[1] === 'obsolete') done();
  else { const p = spawn(update, [squirrel[1] === 'uninstall' ? '--removeShortcut' : '--createShortcut', exe], { detached: true }); p.on('close', done); p.on('error', done); setTimeout(done, 5000); }
  await new Promise(() => {}); // nothing below runs: no window, no room
}
const here = path.dirname(fileURLToPath(import.meta.url));
const gameRoot = await stat(path.join(here, 'game', 'lan', 'room.mjs')).then(() => path.join(here, 'game')).catch(() => path.resolve(here, '..'));
const { startRoom } = await import(pathToFileURL(path.join(gameRoot, 'lan', 'room.mjs')).href);
// The game's network protocol (the room imports the same module): beacons carry it, so a Join list can tell an older build.
const { NET_PROTOCOL = '' } = await import(pathToFileURL(path.join(gameRoot, 'dist', 'arena-logic.js')).href).catch(() => ({}));

// Laptops with two GPUs: ask for the discrete one (Chromium/ANGLE picks the low-power GPU otherwise).
app.commandLine.appendSwitch('force_high_performance_gpu');
// A match keeps running behind other windows (CS2 does): Windows marks a fully covered window as hidden (native window
// occlusion) and Chromium stopped drawing it — the player froze for everyone, then jumped, while Discord or a browser was
// over the game. Timers and the page stay at full speed in the background too.
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');
app.commandLine.appendSwitch('disable-renderer-backgrounding'); app.commandLine.appendSwitch('disable-background-timer-throttling'); app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');   // (1.9.8: and a covered window is never treated as hidden)
// A GPU on Chromium's blocklist (older Windows laptop drivers, often) is used anyway: blocklisted, WebGL ran on the CPU
// (software) — single-digit frame rates, "laggy on every Windows PC".
app.commandLine.appendSwitch('ignore-gpu-blocklist');
// No usable GPU driver: keep WebGL on Chromium's software renderer instead of failing (newer Chromium drops the automatic fallback).
app.commandLine.appendSwitch('enable-unsafe-swiftshader');
// 1.9.2 ITEM 19 — VSync off (Settings → Video → VSync, saved in <app data>/video.json; dist/gd-vsync.js): rAF ticks once per
// display refresh, so without these two switches nothing goes above the screen's refresh (Low stopped at exactly 60 fps on a
// 60 Hz Mac). They can only be set before Chromium starts, so the setting applies at the next start (desktop:vsync,
// desktop:relaunch). VSync On (the default) adds nothing. The frame rate limit (fps_max) then caps the frames (frame-gate.js).
const { parseVideo, switchesFor, videoText, VSYNC_FILE, autoAngle, softwareRenderer, ANGLE_DEFAULT } = await import(pathToFileURL(path.join(gameRoot, 'dist', 'gd-vsync.js')).href);
const videoCfg = (() => { try { return parseVideo(readFileSync(path.join(app.getPath('userData'), VSYNC_FILE), 'utf8'), process.platform); } catch { return parseVideo('', process.platform); } })();   // (1.9.9: VSync On by default everywhere — gd-vsync.js vsyncDefaultFor)
const vsyncLaunched = videoCfg.vsync; let vsyncSaved = videoCfg.vsync; const angleLaunched = videoCfg.angle; let angleSaved = videoCfg.angle;
// 1.9.13 Auto backend (Windows, dist/gd-vsync.js autoAngle): whether the player chose one, the ones Auto saw fail, the one it waits to hear from.
const autoCfg = { angleChosen: videoCfg.angleChosen, autoTried: [...videoCfg.autoTried], autoPending: videoCfg.autoPending }, AUTO_ARG = '--gd-angle-auto';
const saveVideo = () => writeFile(path.join(dataDir(), VSYNC_FILE), videoText({ vsync: vsyncSaved, angle: angleSaved, ...autoCfg }));
for (const k of switchesFor(videoCfg, process.platform)) { const [n, v] = k.split('='); if (v === undefined) app.commandLine.appendSwitch(n); else app.commandLine.appendSwitch(n, v); }   // (VSync off: disable-gpu-vsync, disable-frame-rate-limit; 1.9.8, Windows: use-angle=gl / vulkan when chosen in Settings)
// (Reviewed for v51: each switch above answers a measured Windows/macOS problem. Deliberately not used otherwise: vsync / frame-rate
// limit switches — with VSync on the game paces its own frames on the display's refresh (frame-gate.js); --use-angle — Windows keeps
// ANGLE's default Direct3D 11 except on Intel graphics, where 1.9.13's Auto picks OpenGL / Vulkan (autoBackend, with a fallback), macOS Metal; nothing that weakens the sandbox, web security or certificate checks. Whether
// WebGL ended up on the GPU is reported by desktop:info → gpu and shown in the Global Defensive performance overlay, F9.)
// (v53 stage 6, spec §5.3 — checked by tests/desktop-flags.mjs: the high-performance GPU (force_high_performance_gpu above), ANGLE left on
// its Windows default Direct3D 11 (no --use-angle: a forced backend has no fallback on an old driver), ignore-gpu-blocklist (the
// user asked for it: blocklisted integrated GPUs are not forced to software), no background throttling — backgroundThrottling:
// false on the window and the two switches above, so a match never slows behind other windows; the same in every mode, as in v51,
// so nothing changes for the others — and Global Defensive's shaders built behind its loading card by the page itself
// (graphics.js prewarm / compileFor, app.js gdRehearse), never mid-fight.)
if (!app.requestSingleInstanceLock()) app.quit(); // one window, one room: no duplicate servers after relaunch
let win = null, room = null, hosting = false, inMatch = false, quitting = false;
// The room's own files (gd-skins.json, the room code, lan-tls.json — the HTTPS twin's self-signed key, made here on first use).
const dataDir = () => app.getPath('userData');
// Map files and model packs the player imported (CS2 map files, the asset pack, Counter-Strike 1.6 .bsp): kept on this computer, never shipped.
const mapsDir = () => path.join(dataDir(), 'maps'), assetsDir = () => path.join(dataDir(), 'assets');
const origin = () => 'http://127.0.0.1:' + room.port;
// Private LAN hosts a player may join (http or its https twin; RFC 1918 + link-local + loopback).
// The LAN room's HTTPS twin uses a self-signed certificate (lan/selfsigned.mjs): trusted only on private LAN
// addresses and only with our certificate name — anything else is refused as usual.
app.on('certificate-error', (event, _wc, url, _error, cert, cb) => { let ok = false; try { const h = new URL(url).hostname; ok = lanHost(h) && /Global Defensive LAN/.test(cert.subjectName || ''); } catch {} if (ok) { event.preventDefault(); cb(true); } else cb(false); });
const lanHost = h => /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|localhost$)/.test(h);

// The room always tries port 8090, so the address friends type is predictable (192.168.x.x:8090) and the
// page keeps one origin between launches (Infra Simulator keeps 8080: both games run side by side on one computer).
// If 8090 is taken (on this computer or for the LAN), a free port.
const LAN_PORT = 8090;
const portFree = port => new Promise(res => { const s = net.createServer().once('error', () => res(false)).once('listening', () => s.close(() => res(true))); s.listen(port, '0.0.0.0'); });
const roomOptions = port => ({ port, bind: '127.0.0.1', dataDir: dataDir(), mapsDir: mapsDir(), assetsDir: assetsDir(), log: m => console.log('[room]', m), error: m => console.error('[room]', m) });
async function openRoom() {
  room = await startRoom(roomOptions(await portFree(LAN_PORT) ? LAN_PORT : 0));
  hosting = false;
}
// The room restarts on the same port (after copying models in): no longer hosting, and the page reloads out of any match,
// so the computer may sleep again.
async function restartRoom(port = room?.port) { if (room) { await room.close().catch(() => {}); room = null; } stopBeacon(); hosting = false; inMatch = false; keepAwake(); room = await startRoom(roomOptions(port ?? (await portFree(LAN_PORT) ? LAN_PORT : 0))); }

function createWindow(firstUrl) {
  win = new BrowserWindow({
    width: 1600, height: 900, minWidth: 1024, minHeight: 640, backgroundColor: '#07121b', title: 'Global Defensive', show: false,
    icon: path.join(here, 'assets', process.platform === 'win32' ? 'icon.ico' : 'icon.png'),
    webPreferences: { preload: path.join(here, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false, backgroundThrottling: false }
  });
  win.once('ready-to-show', () => win.show());
  // The frame rate limit's Auto follows the refresh of the screen the window is on (displayHz below): told again when the
  // window moves to another screen (desktop:hz; the page's player-preferences.js noteDisplayHz). Not a Chromium switch.
  win.on('moved', sendHz);
  // 1.9.12 (Windows only; the Mac is unchanged): fullscreen hides the menu bar. Electron kept it there, so the page stood 26 px short of the screen
  // (owner's Latitude 5550: window 1920×1054 in Fullscreen). A picture that does not cover the screen cannot go to it directly:
  // Windows blended it with the menu bar every frame. Windowed keeps the menu bar (File → Copy models and maps).
  if (process.platform === 'win32') { const bar = () => { if (!win.isDestroyed()) win.setMenuBarVisibility(!win.isFullScreen()); }; for (const ev of ['enter-full-screen', 'leave-full-screen', 'enter-html-full-screen', 'leave-html-full-screen']) win.on(ev, bar); }
  // The page reloaded or went to another address (a reload, joining a host, the renderer restarted): whatever match it was in is
  // over — it says so again if it enters one (desktop:in-match) — so the sleep blocker follows (keepAwake).
  win.webContents.on('did-start-navigation', (d, _url, inPlace, isMain) => { if ((d?.isMainFrame ?? isMain) && !(d?.isSameDocument ?? inPlace) && inMatch) { inMatch = false; keepAwake(); } });   // (Electron 33: the details on the event; the positional ones deprecated)
  win.webContents.on('render-process-gone', () => { if (inMatch) { inMatch = false; keepAwake(); } });
  // In a Global Defensive match, closing the window (Alt+F4, the title bar ×) asks first.
  win.on('close', e => { if (!inMatch || quitting) return; const r = dialog.showMessageBoxSync(win, { type: 'question', buttons: ['Keep playing', 'Quit'], defaultId: 0, cancelId: 0, message: 'Leave the match and quit Global Defensive?' }); if (r === 0) e.preventDefault(); else quitting = true; });
  // A host that can't be reached (wrong address or port, firewall, different network) must not leave a
  // black window: come back to this computer's start screen and say what happened.
  win.webContents.on('did-fail-load', (_e, code, desc, url, isMain) => {
    if (!isMain || code === -3 || !room || url.startsWith(origin())) return;
    win.loadURL(origin() + '/');
    dialog.showMessageBox(win, { type: 'warning', message: 'Could not reach the host', detail: `${new URL(url).host} did not answer (${desc}).\n\nCheck that:\n• both computers are on the same network (Wi-Fi / office LAN)\n• you typed the address and port shown in the host's invite bar\n• the host has started hosting and is still in the game\n• the host's firewall allows Global Defensive on private networks` });
  });
  // Navigation stays on the local room or a LAN host; anything else opens in the system browser.
  win.webContents.on('will-navigate', (e, url) => { const u = new URL(url); if ((u.protocol === 'http:' || u.protocol === 'https:') && lanHost(u.hostname)) return; e.preventDefault(); if (u.protocol === 'https:') shell.openExternal(url); });
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  // Permissions, narrowly: pointer lock, fullscreen, clipboard writes — and the microphone (team voice) only: audio,
  // never the camera, and only for the game's own pages (this computer or a LAN host).
  const gamePage = u => { try { const x = new URL(u); return (x.protocol === 'http:' || x.protocol === 'https:') && lanHost(x.hostname); } catch { return false; } };
  win.webContents.session.setPermissionRequestHandler((_wc, permission, cb, details = {}) => { if (permission === 'media') { const t = details.mediaTypes || []; return cb(t.length > 0 && t.every(m => m === 'audio') && gamePage(details.requestingUrl || '')); } cb(['pointerLock', 'fullscreen', 'clipboard-sanitized-write'].includes(permission)); });
  win.webContents.session.setPermissionCheckHandler((_wc, permission, origin, details = {}) => permission === 'media' ? details.mediaType !== 'video' && gamePage(origin || details.requestingUrl || '') : ['pointerLock', 'fullscreen', 'clipboard-sanitized-write'].includes(permission));
  // Browser downloads (Settings → export controls, diagnostics) go through a save dialog.
  // Right-click in text fields and selected text: the standard editing menu.
  win.webContents.on('context-menu', (_e, p) => {
    const items = p.isEditable ? [{ role: 'undo', enabled: p.editFlags.canUndo }, { role: 'redo', enabled: p.editFlags.canRedo }, { type: 'separator' }, { role: 'cut', enabled: p.editFlags.canCut }, { role: 'copy', enabled: p.editFlags.canCopy }, { role: 'paste', enabled: p.editFlags.canPaste }, { type: 'separator' }, { role: 'selectAll' }] : p.selectionText?.trim() ? [{ role: 'copy' }, { role: 'selectAll' }] : [];
    if (items.length) Menu.buildFromTemplate(items).popup({ window: win });
  });
  win.webContents.session.on('will-download', (_e, item) => { item.setSaveDialogOptions({ title: 'Save file', defaultPath: path.join(app.getPath('documents'), item.getFilename()) }); });
  win.loadURL(firstUrl || origin() + '/');
}

// Models and maps from Infra Simulator (Global Defensive 1.0.0 was a mode of Infra Simulator up to 53): its app-data folder
// ("Infra Simulator", next to ours) may hold the CS2 asset pack (assets/), imported map files (maps/) and the skins (gd-skins.json).
// Offered on the first start when Infra Simulator has assets/ or maps/ (and any time from File → Copy models and maps from Infra
// Simulator… or the Settings button): COPIED, never moved — Infra Simulator's folder is only read, never changed — file by file,
// and never over a file Global Defensive already has (a file here is left alone; the rest of the folder is still copied, so a
// lineup saved here first never blocks the asset pack). An asset pack Global Defensive installed itself (its own
// assets/manifest.json) is never mixed with Infra's. On the Mac each file is an APFS clone (/bin/cp -c, clonefile: instant, no
// extra disk space; Node's COPYFILE_FICLONE makes a full copy on macOS), a plain copy where cloning is impossible (another
// volume); elsewhere fs.copyFile (a reflink where the file system has them). lan-tls.json (Infra's LAN key) is never copied:
// Global Defensive makes its own. Old skins/gloves back-ups and half-installed packs (assets/skins.bak-…, .gd-pack-staging-…)
// stay behind. Each file is written as <file>.gd-importing and renamed when complete, and the pack's manifest.json comes last,
// so a copy cut short never looks like a finished pack — copying again carries on where it stopped.
// GD_INFRA_IMPORT=copy|skip answers the first-start question without a dialog (automated runs); skip never reads Infra's folder.
const IMPORT_ITEMS = ['assets', 'maps', 'gd-skins.json'], IMPORT_SKIP_TOP = /^(skins|gloves)\.bak-|^\.gd-pack-staging-/, IMPORT_SKIP = /^\.DS_Store$|\.gd-importing$|\.importing$/, PART = '.gd-importing';
const infraDir = () => path.join(path.dirname(dataDir()), 'Infra Simulator'), importNote = () => path.join(dataDir(), 'infra-import.json');
const exists = p => lstat(p).then(() => true, () => false);
const hasContent = async p => { const s = await lstat(p).catch(() => null); if (!s) return false; if (!s.isDirectory()) return true; return (await readdir(p).catch(() => [])).some(n => n !== '.DS_Store'); };
const readNote = () => readFile(importNote(), 'utf8').then(JSON.parse).catch(() => ({}));
async function infraImportOffered() {
  const answer = process.env.GD_INFRA_IMPORT;
  if (answer === 'skip') return false;
  if (answer !== 'copy') { const note = await readNote(); if (note.declined || note.copied) return false; }
  return await hasContent(path.join(infraDir(), 'assets')) || await hasContent(path.join(infraDir(), 'maps'));
}
const splashUrl = line => 'data:text/html;charset=utf-8,' + encodeURIComponent(`<!doctype html><meta charset="utf-8"><title>Global Defensive</title><style>html,body{margin:0;height:100%;background:#07121b;color:#dfe8ee;font:15px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}body{display:grid;place-content:center;text-align:center}h1{margin:0 0 18px;font-size:44px;letter-spacing:.18em;font-weight:800}#p{color:#8fa3b1;min-height:1.5em}</style><h1>GLOBAL DEFENSIVE</h1><div id="p"></div><script>document.getElementById('p').textContent=${JSON.stringify(line)}</script>`);
const splashLine = line => { if (win && !win.isDestroyed() && win.webContents.getURL().startsWith('data:')) win.webContents.executeJavaScript(`document.getElementById('p').textContent=${JSON.stringify(line)}`).catch(() => {}); };
const sizeText = b => b >= 1e9 ? (b / 1e9).toFixed(1) + ' GB' : Math.max(1, Math.round(b / 1e6)) + ' MB';
// The files of `from` that `to` lacks (regular files only: symbolic links are never followed out of Infra's folder).
async function missingFiles(from, to, out, top) {
  const s = await lstat(from).catch(() => null); if (!s) return;
  if (s.isDirectory()) { for (const n of await readdir(from).catch(() => [])) if (!IMPORT_SKIP.test(n) && !(top && IMPORT_SKIP_TOP.test(n))) await missingFiles(path.join(from, n), path.join(to, n), out, false); }
  else if (s.isFile() && !await exists(to)) out.push({ from, to, size: s.size });
}
// What would be copied: the files Infra Simulator has and Global Defensive does not.
async function importPlan() {
  const src = infraDir(), items = [], kept = [], files = [], packManifest = path.join(assetsDir(), 'manifest.json');
  for (const name of IMPORT_ITEMS) {
    const from = path.join(src, name); if (!await hasContent(from)) continue;
    if (name === 'assets' && await exists(packManifest)) { kept.push(name); continue; }   // (its own pack: never mixed with Infra's)
    const before = files.length; await missingFiles(from, path.join(dataDir(), name), files, true);
    (files.length > before ? items : kept).push(name);
  }
  const last = files.findIndex(f => f.to === packManifest); if (last >= 0) files.push(...files.splice(last, 1));   // (the pack is complete only once its manifest is there)
  return { src, items, kept, files, t: { bytes: files.reduce((a, f) => a + f.size, 0), files: files.length } };
}
const cloneFile = (from, to) => process.platform === 'darwin'
  ? new Promise(res => execFile('/bin/cp', ['-c', from, to], e => res(!e))).then(ok => ok || copyFile(from, to))
  : copyFile(from, to, fsConst.COPYFILE_FICLONE);
async function copyItems(plan) {
  const { t } = plan, parts = new Set();
  let done = 0, n = 0, shown = 0; const show = force => { const now = Date.now(); if (!force && now - shown < 150) return; shown = now; const f = t.bytes ? done / t.bytes : 1; win?.setProgressBar?.(Math.min(1, f)); splashLine(`Copying models and maps from Infra Simulator… ${Math.round(f * 100)}% · ${n} of ${t.files} files · ${sizeText(done)} of ${sizeText(t.bytes)}`); };
  const one = async f => {
    const part = f.to + PART; parts.add(part);
    await mkdir(path.dirname(f.to), { recursive: true }); await rm(part, { force: true }); await cloneFile(f.from, part);
    if (await exists(f.to)) await rm(part, { force: true }); else await rename(part, f.to);   // (never over something already here)
    parts.delete(part); done += f.size; n++; show();   // (counted once its bytes are written)
  };
  show(true);
  try {
    const manifest = plan.files.at(-1)?.to === path.join(assetsDir(), 'manifest.json') ? plan.files.at(-1) : null, rest = manifest ? plan.files.slice(0, -1) : plan.files;
    let next = 0; await Promise.all(Array.from({ length: Math.min(8, rest.length) }, async () => { while (next < rest.length) await one(rest[next++]); }));
    if (manifest) await one(manifest);
  } catch (e) { await Promise.all([...parts].map(p => rm(p, { force: true }).catch(() => {}))); throw e; }
  show(true); win?.setProgressBar?.(-1);
  return t;
}
let importing = false;
async function importFromInfra({ first = false, menu = false } = {}) {
  if (importing) return { ok: false, reason: 'busy' };
  const plan = await importPlan(), parent = win && !win.isDestroyed() ? win : undefined, box = o => parent ? dialog.showMessageBox(parent, o) : dialog.showMessageBox(o);
  if (!plan.items.length) { if (menu) await box({ type: 'info', message: 'Nothing to copy', detail: plan.kept.length ? `Global Defensive already has every file of the ${plan.kept.join(', ')} from Infra Simulator${plan.kept.includes('assets') ? ' (or an asset pack of its own)' : ''} — nothing is copied over it.\n\nYour game folder: ${dataDir()}` : `No Infra Simulator models or maps were found in\n${plan.src}` }); return { ok: false, reason: plan.kept.length ? 'present' : 'none' }; }
  if (menu && (inMatch || hosting)) { await box({ type: 'info', message: 'Leave the match first', detail: 'Copying restarts the game room: leave the match (and stop hosting), then choose Copy models and maps again.' }); return { ok: false, reason: 'in-match' }; }
  const { t } = plan;
  if (!(first && process.env.GD_INFRA_IMPORT === 'copy')) {
    const r = await box({ type: 'question', buttons: ['Copy', first ? 'Not now' : 'Cancel'], defaultId: 0, cancelId: 1, message: 'Copy models and maps from Infra Simulator?', detail: `Infra Simulator has ${plan.items.join(', ')} (${sizeText(t.bytes)}, ${t.files} files) from when Global Defensive was part of it. Global Defensive keeps its own copy in its own folder; Infra Simulator's folder is left exactly as it is.${process.platform === 'darwin' ? ' On this Mac the files are cloned, so the copy normally takes no extra disk space.' : ''}${first ? '\n\nYou can do this later: File → Copy models and maps from Infra Simulator…' : ''}`, ...(first ? { checkboxLabel: "Don't ask again" } : {}) });
    if (r.response !== 0) { if (first && r.checkboxChecked) await writeFile(importNote(), JSON.stringify({ declined: new Date().toISOString() })).catch(() => {}); return { ok: false, reason: 'declined' }; }
  }
  importing = true; const port = room?.port;
  try {
    if (!first) { if (room) { await room.close().catch(() => {}); room = null; } stopBeacon(); hosting = false; inMatch = false; keepAwake(); if (win && !win.isDestroyed()) await win.loadURL(splashUrl('')).catch(() => {}); }
    const done = await copyItems(plan);
    splashLine(`Copied ${plan.items.join(', ')} · ${sizeText(done.bytes)}`);
    await writeFile(importNote(), JSON.stringify({ ...await readNote(), copied: new Date().toISOString() })).catch(() => {});   // (the first-start question is not asked again)
    return { ok: true, items: plan.items, bytes: done.bytes, files: done.files };
  } catch (e) { win?.setProgressBar?.(-1); dialog.showErrorBox('Copy failed', `${e.message}\n\nNothing in Infra Simulator's folder was changed. Copying again from File → Copy models and maps from Infra Simulator… carries on with the files still missing.`); return { ok: false, reason: 'error', error: e.message }; }
  finally { importing = false; if (!first) { await restartRoom(port).catch(e => dialog.showErrorBox('The game room did not start', e.message)); if (win && !win.isDestroyed() && room) win.loadURL(origin() + '/'); } }
}

// LAN discovery: while hosting, the app announces its game once a second (UDP broadcast on port 47791: app,
// protocol, version, host name, port, mode); every running app listens, so the Join screen can list
// "Games on your network" for one-click joining. LAN only (broadcasts never leave the local network).
// Global Defensive's own port and ids (Infra Simulator announces on 47790 as 'infra-simulator'): neither game lists the other's rooms.
const DISCOVERY_PORT = 47791, GD_APP = 'global-defensive', GD_PROTO = 'gd-lan-v1', found = new Map(); let beacon = null, beaconName = '', listener = null;
function broadcastAddresses() { const out = new Set(['255.255.255.255']); for (const list of Object.values(os.networkInterfaces())) for (const i of list || []) if (i.family === 'IPv4' && !i.internal && i.netmask) { const ip = i.address.split('.').map(Number), m = i.netmask.split('.').map(Number); out.add(ip.map((b, k) => (b & m[k]) | (~m[k] & 255)).join('.')); } return [...out]; }
function listen() {
  if (listener) return; listener = dgram.createSocket({ type: 'udp4', reuseAddr: true });
  listener.on('message', (buf, rinfo) => { try { const m = JSON.parse(String(buf)); if (m.app !== GD_APP || m.proto !== GD_PROTO || !Number.isInteger(m.port)) return; if (room && m.port === room.port && room.addresses().some(a => a.startsWith(rinfo.address + ':'))) return; found.set(rinfo.address + ':' + m.port, { address: rinfo.address + ':' + m.port, name: String(m.name || 'LAN game').slice(0, 40), code: String(m.code || '').slice(0, 12), version: String(m.version || ''), net: String(m.net || '').slice(0, 20), players: m.players | 0, mode: String(m.mode || '').slice(0, 40), seen: Date.now() }); } catch {} });
  listener.on('error', () => { try { listener.close(); } catch {} listener = null; });
  listener.bind(DISCOVERY_PORT, () => { try { listener.setBroadcast(true); } catch {} });
}
function startBeacon() {
  if (beacon) return; const sock = dgram.createSocket('udp4'); sock.bind(() => { try { sock.setBroadcast(true); } catch {} });
  const send = () => { if (!room || !hosting) return; const msg = Buffer.from(JSON.stringify({ app: GD_APP, proto: GD_PROTO, net: NET_PROTOCOL, version: app.getVersion(), name: beaconName || os.hostname(), port: room.port, securePort: room.securePort, locked: true, players: room.players, mode: matchMode(room.world?.operations?.game) })); for (const a of broadcastAddresses()) sock.send(msg, DISCOVERY_PORT, a, () => {}); };
  beacon = { sock, timer: setInterval(send, 1000) }; send();
}
// What the Join list shows for a hosted game: the match kind, or nothing between matches.
const MODE_NAMES = { dm: 'Deathmatch', defuse: 'Defuse', practice: 'Practice' };
function matchMode(g) { return g?.mode === 'arena' ? (g.arena?.night && g.arena.kind === 'defuse' ? 'Night Defuse' : MODE_NAMES[g.arena?.kind] || 'Global Defensive') : ''; }
function stopBeacon() { if (!beacon) return; clearInterval(beacon.timer); try { beacon.sock.close(); } catch {} beacon = null; }
// Fallback when broadcasts are blocked (Windows firewall on UDP, Wi-Fi that drops broadcasts): ask every
// address on this computer's /24 networks for a game on port 8090 (the same TCP port joining uses anyway);
// only a Global Defensive room counts (protocol gd-lan-v1: an Infra Simulator room on 8080 never answers here anyway).
// ~254 tiny requests with a short timeout, at most every 5 s while the Join screen is open.
let scanAt = 0, scanning = false;
async function scanSubnets() {
  if (scanning || Date.now() - scanAt < 5000) return; scanning = true; scanAt = Date.now();
  const own = new Set(), targets = [];
  for (const list of Object.values(os.networkInterfaces())) for (const i of list || []) if (i.family === 'IPv4' && !i.internal && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(i.address)) { own.add(i.address); const base = i.address.split('.').slice(0, 3).join('.'); for (let n = 1; n < 255; n++) targets.push(base + '.' + n); }
  const probe = ip => new Promise(res => { const req = http.get({ host: ip, port: LAN_PORT, path: '/api/room', timeout: 600 }, r => { let d = ''; r.on('data', c => d += c); r.on('end', () => { try { const m = JSON.parse(d); if (m.protocol === GD_PROTO && m.hosting !== false && !(own.has(ip) && hosting)) found.set(ip + ':' + LAN_PORT, { address: ip + ':' + LAN_PORT, name: String(m.name || 'LAN game').slice(0, 40), version: '', net: String(m.gd || '').slice(0, 20), players: m.players | 0, mode: m.mode === 'arena' ? 'Global Defensive' : '', seen: Date.now() }); } catch {} res(); }); }); req.on('timeout', () => { req.destroy(); res(); }); req.on('error', () => res()); });
  for (let k = 0; k < targets.length; k += 64) await Promise.all(targets.slice(k, k + 64).map(probe));
  scanning = false;
}
ipcMain.handle('desktop:discover', () => { listen(); scanSubnets(); const now = Date.now(); for (const [k, v] of found) if (now - v.seen > 9000) found.delete(k); return [...found.values()]; });

// Renderer bridge (see preload.cjs): host on the LAN, stop hosting, quit, app info.
ipcMain.handle('desktop:host', async (_e, opts = {}) => {
  beaconName = String(opts?.name || '').slice(0, 40);
  if (opts?.code) await room.setCode(opts.code);
  // Opening to the LAN restarts the listener: connected pages reconnect (`rebound` tells the page to wait for that).
  let rebound = false; if (!hosting) { const port = room.port; try { await room.rebind('0.0.0.0', port); } catch { await room.rebind('0.0.0.0', 0); } hosting = true; rebound = true; }
  startBeacon(); keepAwake();
  return { port: room.port, securePort: room.securePort, roomCode: room.roomCode, addresses: room.addresses(), hosting, rebound };
});
ipcMain.handle('desktop:stop-hosting', async () => { stopBeacon(); if (hosting) { await room.rebind('127.0.0.1', room.port); hosting = false; } keepAwake(); return { hosting }; });
ipcMain.handle('desktop:in-match', (_e, on) => { inMatch = !!on; keepAwake(); return inMatch; });
// VSync (Settings → Video; dist/gd-vsync.js): true / false saves it for the next start; anything else only asks. launched: as
// running now (the switches were set at start-up), saved: as the next start will be.
ipcMain.handle('desktop:angle', async (_e, b) => { if (typeof b === 'string') { angleSaved = parseVideo(JSON.stringify({ angle: b })).angle; autoCfg.angleChosen = true; autoCfg.autoPending = null; await saveVideo(); } return { launched: angleLaunched, saved: angleSaved, restart: angleSaved !== angleLaunched }; });   // (1.9.8: Settings → Video → Graphics backend, Windows)
ipcMain.handle('desktop:vsync', async (_e, on) => { if (on === true || on === false) { vsyncSaved = on; await saveVideo(); } return { launched: vsyncLaunched, saved: vsyncSaved, restart: vsyncSaved !== vsyncLaunched }; });
// 1.9.13 Auto backend, Windows. At start-up (before the room and the window): on Intel graphics the backend Auto wants — OpenGL,
// then Vulkan (1.9.12's test on the owner's Latitude: Direct3D 11 missed a refresh several times a second, both others a steady
// 60) — and, when it is not the one this start has, video.json says so and the app restarts once (AUTO_ARG: never a loop). A
// backend the player chose in Settings is never touched. An Auto backend stays pending until the page reports a WebGL renderer on
// the GPU; software (or no WebGL), or a start that never reported back, puts it in autoTried and the next one is used.
const activeGpu = async () => { try { const i = await app.getGPUInfo('basic'); const d = i?.gpuDevice || []; return d.find(x => x.active) || d[0] || null; } catch { return null; } };
async function autoBackend() {
  if (process.platform !== 'win32' || autoCfg.angleChosen) return;
  const again = process.argv.includes(AUTO_ARG);
  if (autoCfg.autoPending && autoCfg.autoPending === angleLaunched && !again) { autoCfg.autoTried.push(angleLaunched); autoCfg.autoPending = null; await saveVideo().catch(() => {}); }   // (the last start with it never reported a GPU renderer)
  const want = autoAngle({ angleChosen: false, autoTried: autoCfg.autoTried }, await activeGpu(), process.platform);
  if (!want || want === angleLaunched || again) return;
  angleSaved = want; autoCfg.autoPending = want === ANGLE_DEFAULT ? null : want;
  try { await saveVideo(); } catch { return; }   // (not saved: no restart — it would start the same)
  app.relaunch({ args: [...process.argv.slice(1), AUTO_ARG] }); app.exit(0);
}
ipcMain.handle('desktop:renderer', async (_e, r) => {
  if (process.platform !== 'win32' || autoCfg.angleChosen || !autoCfg.autoPending || autoCfg.autoPending !== angleLaunched) return null;
  if (!softwareRenderer(r)) { autoCfg.autoPending = null; await saveVideo().catch(() => {}); return 'ok'; }
  autoCfg.autoTried.push(angleLaunched); autoCfg.autoPending = null;
  const next = autoAngle({ angleChosen: false, autoTried: autoCfg.autoTried }, await activeGpu(), process.platform) || ANGLE_DEFAULT;
  angleSaved = next; autoCfg.autoPending = next === ANGLE_DEFAULT ? null : next;
  try { await saveVideo(); } catch { return 'unsaved'; }
  quitting = true; app.relaunch({ args: process.argv.includes(AUTO_ARG) ? process.argv.slice(1) : [...process.argv.slice(1), AUTO_ARG] }); setImmediate(() => app.quit()); return 'restart';
});
// Restart now (Settings, after a VSync change): the same as Quit (in a match it asks first), then the app starts again with its arguments.
ipcMain.handle('desktop:relaunch', async () => {
  if (inMatch && !quitting && win && !win.isDestroyed()) { const r = await dialog.showMessageBox(win, { type: 'question', buttons: ['Keep playing', 'Restart'], defaultId: 0, cancelId: 0, message: 'Leave the match and restart Global Defensive?' }); if (r.response === 0) return false; }
  quitting = true; app.relaunch({ args: process.argv.slice(1) }); setImmediate(() => app.quit()); return true;
});
// Quit from the game's own menu: in a match it asks first, exactly as closing the window does (Keep playing / Quit).
ipcMain.handle('desktop:quit', async () => {
  if (inMatch && !quitting && win && !win.isDestroyed()) { const r = await dialog.showMessageBox(win, { type: 'question', buttons: ['Keep playing', 'Quit'], defaultId: 0, cancelId: 0, message: 'Leave the match and quit Global Defensive?' }); if (r.response === 0) return false; }
  quitting = true; setImmediate(() => app.quit()); return true;
});
// Copy models and maps from Infra Simulator (Settings button; the File menu has the same item). Only this computer's own game
// page may ask (a LAN host's page, where a guest plays, never restarts the guest's room).
ipcMain.handle('desktop:import-infra', e => { let local = false; try { local = !!room && new URL(e.senderFrame?.url || '').origin === origin(); } catch {} return local ? importFromInfra({ menu: true }) : { ok: false, reason: 'not-local' }; });
// Global Defensive's Display Mode (Settings → Global Defensive → Video, dist/gd-display.js), CS2's three as far as Electron goes:
// fullscreen (macOS: its own Space), fullscreen windowed (macOS: simple fullscreen — a borderless window over the screen, no Space
// switch; Windows / Linux: Electron's fullscreen, already a borderless window — no exclusive mode exists), windowed.
ipcMain.handle('desktop:display-mode', (_e, mode) => {
  if (!win || win.isDestroyed()) return null; const mac = process.platform === 'darwin', simple = () => mac && win.isSimpleFullScreen();
  if (mode === 'windowed') { if (simple()) win.setSimpleFullScreen(false); if (win.isFullScreen()) win.setFullScreen(false); }
  else if (mode === 'fullscreen') { if (simple()) win.setSimpleFullScreen(false); if (!win.isFullScreen()) win.setFullScreen(true); }
  else if (mode === 'borderless') { if (!mac) { if (!win.isFullScreen()) win.setFullScreen(true); } else if (!simple()) { if (win.isFullScreen()) { win.once('leave-full-screen', () => { if (!win.isDestroyed()) win.setSimpleFullScreen(true); }); win.setFullScreen(false); } else win.setSimpleFullScreen(true); } }
  return { fullscreen: win.isFullScreen(), simple: simple() };
});
// While this computer hosts friends or plays a match, the system may not suspend the app (macOS App Nap slows a background
// app's timers — the room's 50 ms tick ran late for every player — and idle sleep would stop the room). A shut laptop lid
// still sleeps: the room then resumes the match where it stood (lan/room.mjs: the host stood still).
let awake = null;
function keepAwake() { const want = hosting || inMatch; if (want && awake === null) awake = powerSaveBlocker.start('prevent-app-suspension'); else if (!want && awake !== null) { powerSaveBlocker.stop(awake); awake = null; } }
// Counter-Strike 1.6 player models from the player's own Steam install (never shipped with the game): the standard
// Steam library and any extra library folders, on Windows, macOS and Linux. Returns the player .mdl files by side.
const CS_T = ['terror', 'leet', 'arctic', 'guerilla', 'militia'], CS_CT = ['urban', 'gsg9', 'sas', 'gign', 'spetsnaz'];
async function steamLibraries() {
  const home = os.homedir(), roots = process.platform === 'win32' ? [process.env['ProgramFiles(x86)'] && path.join(process.env['ProgramFiles(x86)'], 'Steam'), process.env.ProgramFiles && path.join(process.env.ProgramFiles, 'Steam'), 'C:\\Steam', 'D:\\Steam', 'D:\\SteamLibrary', 'E:\\SteamLibrary']
    : process.platform === 'darwin' ? [path.join(home, 'Library/Application Support/Steam')] : [path.join(home, '.steam/steam'), path.join(home, '.local/share/Steam'), path.join(home, '.var/app/com.valvesoftware.Steam/.local/share/Steam')];
  const libs = new Set(roots.filter(Boolean));
  for (const r of [...libs]) { try { const vdf = await readFile(path.join(r, 'steamapps', 'libraryfolders.vdf'), 'utf8'); for (const m of vdf.matchAll(/"path"\s+"([^"]+)"/g)) libs.add(m[1].replace(/\\\\/g, '\\')); } catch {} }
  return [...libs];
}
ipcMain.handle('desktop:find-cs-models', async () => {
  for (const lib of await steamLibraries()) {
    const dir = path.join(lib, 'steamapps', 'common', 'Half-Life', 'cstrike', 'models', 'player'); let names; try { names = await readdir(dir); } catch { continue; }
    const out = [];
    for (const n of names) { const side = CS_T.includes(n.toLowerCase()) ? 't' : CS_CT.includes(n.toLowerCase()) ? 'ct' : null; if (!side) continue;
      try { const f = path.join(dir, n, n + '.mdl'); const data = await readFile(f); out.push({ team: side, name: n + '.mdl', data: data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) }); } catch {} }
    if (out.length) return { dir, models: out };
  }
  return { dir: null, models: [] };
});
// gpu: Chromium's "Graphics Feature Status" (what chrome://gpu shows: webgl / webgl2 / gpu_compositing / rasterization …
// 'enabled', 'enabled_on', 'unavailable_software', 'disabled_software' …) — the Global Defensive performance overlay (F9)
// shows whether WebGL really runs on the graphics card (gd-perf-overlay.js).
// hz: the refresh rate of the window's screen (Electron's displayFrequency; 0 when it can't say — the page then measures it):
// the frame rate limit's Auto (player-preferences.js fpsDefaultFor: 120–240).
function displayHz() { try { const d = win && !win.isDestroyed() ? screen.getDisplayMatching(win.getBounds()) : screen.getDisplayNearestPoint(screen.getCursorScreenPoint()); return Math.round(d?.displayFrequency || screen.getPrimaryDisplay().displayFrequency || 0); } catch { return 0; } }
let hzSent = 0;
function sendHz() { const hz = displayHz(); if (!hz || hz === hzSent || !win || win.isDestroyed()) return; hzSent = hz; win.webContents.send('desktop:hz', hz); }
ipcMain.handle('desktop:info', () => { let gpu = null; try { gpu = app.getGPUFeatureStatus(); } catch {} const hz = displayHz(); if (hz) hzSent = hz; return { version: app.getVersion(), platform: process.platform, hosting, port: room?.port, dataDir: dataDir(), gpu, hz, angleAuto: !autoCfg.angleChosen, vsync: vsyncLaunched, vsyncSaved, angle: angleLaunched, angleSaved }; });

app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.whenReady().then(async () => {
  app.setAboutPanelOptions({ applicationName: 'Global Defensive', applicationVersion: app.getVersion(), credits: 'Created by Darja', copyright: '© Darja' });
  // Windows / Linux: menu shortcuts are Ctrl+letter (Ctrl+W close, Ctrl+R reload, Ctrl+A select all, Ctrl+± zoom…).
  // In Global Defensive Ctrl is crouch, so crouch-walking (Ctrl+W) closed the game and crouch-reloading (Ctrl+R)
  // reloaded it. There the menu keeps its items but does not register their shortcuts: the keys go to the game
  // (text fields still copy / paste natively). F11 (full screen) stays. macOS uses Cmd, which never collides.
  const mac = process.platform === 'darwin', key = item => mac ? item : { ...item, registerAccelerator: false };
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(mac ? [{ role: 'appMenu' }] : []),
    { label: 'File', submenu: [{ label: 'Copy models and maps from Infra Simulator…', click: () => importFromInfra({ menu: true }) }, { label: 'Show game folder', click: () => shell.openPath(dataDir()) }, { type: 'separator' }, mac ? { role: 'close' } : key({ role: 'quit' })] },
    // Edit roles give text fields the platform clipboard shortcuts (Cmd+C/V/X/A on macOS need them).
    mac ? { role: 'editMenu' } : { label: 'Edit', submenu: ['undo', 'redo', null, 'cut', 'copy', 'paste', 'selectAll'].map(r => r ? key({ role: r }) : { type: 'separator' }) },
    { label: 'View', submenu: [{ role: 'togglefullscreen' }, key({ role: 'resetZoom' }), key({ role: 'zoomIn' }), key({ role: 'zoomOut' }), { type: 'separator' }, key({ role: 'reload' }), key({ role: 'toggleDevTools' })] },
    mac ? { role: 'windowMenu' } : { label: 'Window', submenu: [key({ role: 'minimize' }), key({ role: 'close' })] }
  ]));
  // First start: models and maps the player already imported into Infra Simulator are offered BEFORE the room starts
  // (the room reads them at start-up), on a splash with a progress line.
  await autoBackend();   // (1.9.13: Windows on Intel graphics — may restart once with OpenGL / Vulkan, before anything opens)
  if (await infraImportOffered()) { createWindow(splashUrl('Starting…')); await new Promise(r => win.once('ready-to-show', r)); await importFromInfra({ first: true }); }
  await openRoom(); listen();
  screen.on('display-metrics-changed', () => sendHz()); screen.on('display-removed', () => sendHz());   // (a refresh rate changed in the system settings, a screen unplugged: Auto follows)
  if (win && !win.isDestroyed()) win.loadURL(origin() + '/'); else createWindow();
});
app.on('window-all-closed', () => app.quit());
let closing = false;
app.on('before-quit', async e => { if (closing || !room) return; e.preventDefault(); closing = true; try { await room.close(); } finally { app.quit(); } });
