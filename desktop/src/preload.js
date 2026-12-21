'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('coop', {
  state: () => ipcRenderer.invoke('state'),
  me: () => ipcRenderer.invoke('me'),
  repos: () => ipcRenderer.invoke('repos'),
  selectRepo: (repo) => ipcRenderer.invoke('select-repo', repo),
  issues: () => ipcRenderer.invoke('issues'),
  chooseClone: () => ipcRenderer.invoke('choose-clone'),
  clone: () => ipcRenderer.invoke('clone'),
  readyUp: (issue, dryRun) => ipcRenderer.invoke('ready-up', issue, dryRun),
  stop: () => ipcRenderer.invoke('stop'),
  openUrl: (url) => ipcRenderer.invoke('open-url', url),
  onOutput: (cb) => ipcRenderer.on('run-output', (_e, text) => cb(text)),
  onDone: (cb) => ipcRenderer.on('run-done', (_e, result) => cb(result)),
});
