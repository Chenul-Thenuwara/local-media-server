// What the Cineora window may ask the desktop app to do. main.js only answers Cineora's own
// page, so a page it links to can't switch remote access on.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('cineoraDesktop', {
  remoteAccess: {
    get: () => ipcRenderer.invoke('remote-access:get'),
    set: (enabled) => ipcRenderer.invoke('remote-access:set', enabled),
  },
});
