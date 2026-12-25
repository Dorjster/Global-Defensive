// Narrow bridge for the game page: no Node APIs are exposed, only these calls.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('infraDesktop', {
  isDesktop: true,
  hostLan: opts => ipcRenderer.invoke('desktop:host', opts || {}),
  discover: () => ipcRenderer.invoke('desktop:discover'),
  stopHosting: () => ipcRenderer.invoke('desktop:stop-hosting'),
  inMatch: on => ipcRenderer.invoke('desktop:in-match', !!on),
  setDisplayMode: mode => ipcRenderer.invoke('desktop:display-mode', ['fullscreen', 'borderless', 'windowed'].includes(mode) ? mode : ''),   // (Global Defensive's Display Mode)
  platform: process.platform,
  info: () => ipcRenderer.invoke('desktop:info'),
  onHz: cb => { if (typeof cb !== 'function') return () => {}; const f = (_e, hz) => cb(+hz || 0); ipcRenderer.on('desktop:hz', f); return () => ipcRenderer.removeListener('desktop:hz', f); },   // (the window's screen changed refresh rate: the frame rate limit's Auto)
  quit: () => ipcRenderer.invoke('desktop:quit'),   // (the main menu's Quit: in a match it asks first, like closing the window)
  vsync: on => ipcRenderer.invoke('desktop:vsync', on === true || on === false ? on : null),
  angle: b => ipcRenderer.invoke('desktop:angle', typeof b === 'string' ? b : null),   // (1.9.8: Settings → Video → Graphics backend, Windows; null only asks)   // (Settings → Video → VSync: saved for the next start; null only asks)
  renderer: r => ipcRenderer.invoke('desktop:renderer', typeof r === 'string' ? r.slice(0, 300) : ''),   // (1.9.13: the WebGL renderer the page got — Windows' Auto backend checks it is the GPU)
  relaunch: () => ipcRenderer.invoke('desktop:relaunch'),   // (Restart now, after a VSync change: in a match it asks first)
  importInfra: () => ipcRenderer.invoke('desktop:import-infra'),   // (Settings: copy models and maps from Infra Simulator, as File menu does)
  findCsModels: () => ipcRenderer.invoke('desktop:find-cs-models')
});
