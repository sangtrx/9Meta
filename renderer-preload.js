'use strict';
// This bridge is exclusively for the trusted local index.html renderer.
// Remote social-network pages use the separate preload.js and cannot access it.
const { contextBridge, ipcRenderer, clipboard } = require('electron');

const sends = new Set([
  'check-for-updates', 'delete-profile', 'download-update', 'get-downloads',
  'get-update-state', 'install-update', 'lock-app', 'open-download',
  'reload-page', 'remove-download', 'remove-lock-password', 'renderer-ready',
  'set-browserview-visibility', 'set-lock-password', 'set-theme',
  'show-download-in-folder', 'switch-profile', 'toggle-always-on-top',
  'toggle-fullscreen', 'toggle-zadark-shield', 'unlock-app',
  'update-profile-settings', 'zoom-in', 'zoom-out',
]);
const syncs = new Set([
  'get-settings', 'workspace-create', 'workspace-get-state',
  'workspace-save-data', 'workspace-switch',
]);
const invokes = new Set([
  'active-chat-send-text', 'ai-rewrite', 'mcp', 'zalo-switch-and-send',
]);
const events = new Set([
  'current-chat-info', 'download-updated', 'downloads-list', 'lock-state',
  'mcp-changed', 'mcp-reset', 'recent-chats', 'unlock-result',
  'update-profile-badge', 'update-profile-info', 'update-state',
]);
const requireChannel = (allowed, name) => {
  if (typeof name !== 'string' || !allowed.has(name)) {
    throw new Error('IPC channel not exposed to the renderer');
  }
};
contextBridge.exposeInMainWorld('nineMeta', {
  ipcRenderer: {
    send: (name, ...args) => {
      requireChannel(sends, name);
      ipcRenderer.send(name, ...args);
    },
    sendSync: (name, ...args) => {
      requireChannel(syncs, name);
      return ipcRenderer.sendSync(name, ...args);
    },
    invoke: (name, ...args) => {
      requireChannel(invokes, name);
      return ipcRenderer.invoke(name, ...args);
    },
    on: (name, listener) => {
      requireChannel(events, name);
      if (typeof listener !== 'function') throw new TypeError('listener must be a function');
      ipcRenderer.on(name, (_event, ...args) => listener({}, ...args));
    },
  },
  clipboard: {
    writeText: text => clipboard.writeText(String(text).slice(0, 100000)),
  },
});
