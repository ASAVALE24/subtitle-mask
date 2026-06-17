const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  platform: process.platform,
  listApps: () => ipcRenderer.invoke('list-apps'),
  bindApp: (bundleId) => ipcRenderer.send('bind-app', bundleId),
  getConfig: () => ipcRenderer.invoke('get-config'),
  saveConfig: (partial) => ipcRenderer.send('config-changed', partial),
  getBounds: () => ipcRenderer.invoke('get-bounds'),
  setBounds: (bounds) => ipcRenderer.send('set-bounds', bounds),
  quit: () => ipcRenderer.send('quit-app'),
  onTestSkipPicker: (cb) => ipcRenderer.on('test-skip-picker', () => cb())
});
