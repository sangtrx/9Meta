'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { isInternalUrl, isTrustedAssetUrl, safeExternalUrl, safeAiEndpoint } = require('../security/urls');

test('internal origins require parsed HTTPS host matches', () => {
  assert.equal(isInternalUrl('https://web.telegram.org/a/'), true);
  assert.equal(isInternalUrl('https://sub.facebook.com/path'), true);
  assert.equal(isInternalUrl('https://facebook.com.evil.example/'), false);
  assert.equal(isInternalUrl('https://evil.example/?next=facebook.com'), false);
  assert.equal(isInternalUrl('http://facebook.com/'), false);
  assert.equal(isInternalUrl('javascript:facebook.com'), false);
  assert.equal(isInternalUrl('not-a-url'), false);
  assert.equal(isTrustedAssetUrl('https://foo.fbcdn.net/image'), true);
  assert.equal(isTrustedAssetUrl('https://fbcdn.net.evil.example/'), false);
});
test('external opener refuses dangerous schemes', () => {
  assert.equal(safeExternalUrl('https://example.com/a'), 'https://example.com/a');
  assert.equal(safeExternalUrl('mailto:test@example.com'), 'mailto:test@example.com');
  assert.equal(safeExternalUrl('example.com'), 'https://example.com/');
  for (const value of ['javascript:alert(1)', 'file:///etc/passwd', 'data:text/html,hi', 'about:blank']) {
    assert.equal(safeExternalUrl(value), null);
  }
});
test('trusted UI cannot access an unrestricted Electron IPC API', async () => {
  const sent = [];
  let exposed = null;
  let listener = null;
  const electron = {
    contextBridge: { exposeInMainWorld: (key, bridge) => {
      assert.equal(key, 'nineMeta'); exposed = bridge;
    } },
    ipcRenderer: {
      send: (name, ...args) => sent.push([name, ...args]),
      sendSync: name => ({ name }),
      invoke: async name => ({ name }),
      on: (name, fn) => { listener = fn; },
    },
    clipboard: { writeText: text => sent.push(['clipboard', text]) },
  };
  const source = fs.readFileSync(path.join(__dirname, '..', 'renderer-preload.js'), 'utf8');
  vm.runInNewContext(source, { require: name => {
    assert.equal(name, 'electron'); return electron;
  } });
  assert.ok(exposed);
  exposed.ipcRenderer.send('lock-app');
  assert.deepEqual(sent[0], ['lock-app']);
  assert.throws(() => exposed.ipcRenderer.send('arbitrary-dangerous-channel'));
  assert.throws(() => exposed.ipcRenderer.sendSync('workspace-delete-everything'));
  assert.throws(() => exposed.ipcRenderer.on('unauthorized-event', () => {}));
  assert.deepEqual(await exposed.ipcRenderer.invoke('mcp'), { name: 'mcp' });
  let result = null;
  exposed.ipcRenderer.on('downloads-list', (event, payload) => { result = payload; assert.ok(event); });
  listener({ sender: { secret: true } }, ['file']);
  assert.deepEqual(result, ['file']);
});
test('local application renderer has no Node integration and updater endpoints', () => {
  const main = fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8');
  const renderer = fs.readFileSync(path.join(__dirname, '..', 'renderer.js'), 'utf8');
  const preload = fs.readFileSync(path.join(__dirname, '..', 'preload.js'), 'utf8');
  const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
  assert.match(main, /nodeIntegration: false, contextIsolation: true, sandbox: true/);
  assert.doesNotMatch(renderer, /require\(['"]electron['"]\)/);
  assert.doesNotMatch(main, /autoUpdater|31536000|tiodev\.io\.vn/);
  assert.doesNotMatch(preload, /zalo_dom\.html/);
  assert.equal(pkg.build.publish, undefined);
  assert.ok(pkg.build.files.includes('renderer-preload.js'));
  assert.ok(pkg.build.files.includes('security/**/*'));
});

test('embedded network preload cannot expose account controls or sending', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', 'preload.js'), 'utf8');
  assert.doesNotMatch(source, /sendTextToActiveChat|toggleDarkMode:|toggleAlwaysOnTop:|reloadPage:|zoomIn:|zoomOut:|toggleFullscreen:/);
  const main = fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8');
  for (const handler of ["ai-rewrite", "active-chat-send-text", "zalo-switch-and-send"]) {
    const escaped = handler.replace(/[-]/g, '\\-');
    assert.match(main, new RegExp("ipcMain\\.handle\\('" + escaped + "'[\\s\\S]{0,160}trustedShell\\(event\\)\\s*\\|\\|"));
  }
});

test('embedded chat bridge preserves recent chat name array but rejects control operations', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', 'preload.js'), 'utf8');
  const scoped = source.slice(0, source.indexOf('const settings ='));
  let exposed; const events = [];
  const electron = {
    contextBridge: { exposeInMainWorld: (_name, api) => { exposed = api; } },
    ipcRenderer: { send: (name, payload) => events.push({ name, payload }) },
    webFrame: {},
  };
  vm.runInNewContext(scoped, { require: name => { assert.equal(name, 'electron'); return electron; } });
  assert.deepEqual(Object.keys(exposed).sort(),
    ['sendCurrentChatInfo', 'sendProfileInfo', 'sendRecentChats']);
  exposed.sendRecentChats(['Alice', 'Bob']);
  assert.deepEqual(Array.from(events[0].payload), ['Alice', 'Bob']);
  assert.equal(events[0].name, 'recent-chats-extracted');
});

test('fork CI cannot auto-deploy or publish to upstream VPS', () => {
  const release = path.join(__dirname, '..', '.github', 'workflows', 'release.yml');
  assert.equal(fs.existsSync(release), false);
  const ci = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'ci.yml'), 'utf8');
  assert.match(ci, /contents: read/);
  assert.doesNotMatch(ci, /scp-action|action-gh-release|VPS_HOST|contents: write/);
});

test('AI keys cannot be sent to insecure non-local HTTP endpoints', () => {
  for (const good of [
    'https://api.openai.com/v1/chat/completions',
    'https://example.com/v1/chat/completions',
    'http://127.0.0.1:1234/v1/chat/completions',
    'http://localhost:11434/v1/chat/completions',
  ]) assert.equal(safeAiEndpoint(good), true);
  for (const bad of [
    'http://example.com/v1/chat/completions',
    'http://10.0.0.2:8765/v1/chat/completions',
    'file:///tmp/key',
    'https://user:password@example.com/endpoint',
    'https://example.com/v1/chat#fragment',
    'garbage',
  ]) assert.equal(safeAiEndpoint(bad), false);
});

test('macOS icon resource must be valid PNG, not a JPEG with a PNG suffix', () => {
  const image = fs.readFileSync(path.join(__dirname, '..', 'icon.png'));
  assert.deepEqual(Array.from(image.subarray(0, 8)),
    [137, 80, 78, 71, 13, 10, 26, 10]);
  assert.equal(image.toString('ascii', 12, 16), 'IHDR');
  assert.equal(image.readUInt32BE(16), 1024);
  assert.equal(image.readUInt32BE(20), 1024);
});
