const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('frameflowDesktop', Object.freeze({ getInfo: () => ipcRenderer.invoke('frameflow:info'), startExport: input => ipcRenderer.invoke('frameflow:export-start', input), exportStatus: () => ipcRenderer.invoke('frameflow:export-status'), cancelExport: () => ipcRenderer.invoke('frameflow:export-cancel') }));
