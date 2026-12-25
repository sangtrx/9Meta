'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const main = fs.readFileSync(path.join(root, 'main.js'), 'utf8');
const renderer = fs.readFileSync(path.join(root, 'renderer.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

const getCampaignCode = () => {
  const start = renderer.indexOf('function runCampaign(campaignId) {');
  const end = renderer.indexOf('function pauseCampaign(campaignId) {', start);
  assert.ok(start > 0 && end > start);
  return renderer.slice(start, end);
};

test('legacy Zalo automation IPC handlers fail closed and perform no web UI writes', () => {
  const start = main.indexOf("ipcMain.handle('active-chat-send-text'");
  const end = main.indexOf("ipcMain.on('renderer-ready'", start);
  assert.ok(start >= 0 && end > start);
  const handlers = main.slice(start, end);
  assert.match(handlers, /MANUAL_ONLY/g);
  assert.match(handlers, /trustedShell\(event\)/g);
  assert.doesNotMatch(handlers, /executeJavaScript|sendInputEvent|insertText|click\(/);
  assert.equal(handlers.match(/ipcMain\.handle\(/g).length, 2);
});

test('manual campaign preparation is idempotent and does not claim delivery', () => {
  const alerts = [];
  const events = [];
  const campaign = {
    id: 'draft', platform: 'zalo', mode: 'assist', status: 'draft',
    targets: [{ id: 'a', name: 'Alice' }, { id: 'b', name: 'Bob' }],
    logs: [],
  };
  const context = {
    workspaceData: { campaigns: [campaign] },
    alert: (message) => alerts.push(message),
    trackEvent: (name) => events.push(name),
    updateCampaign: (id, patch) => {
      assert.equal(id, 'draft');
      Object.assign(campaign, patch);
    },
    Date,
  };
  vm.createContext(context);
  vm.runInContext(getCampaignCode(), context);
  context.runCampaign('draft');
  assert.equal(campaign.status, 'ready_for_manual');
  assert.deepEqual(Array.from(campaign.logs, log => log.status), ['pending_manual', 'pending_manual']);
  assert.ok(campaign.logs.every(log => /Chưa gửi/.test(log.detail)));
  assert.deepEqual(events, ['campaign_manual_checklist_prepared']);
  context.runCampaign('draft');
  assert.equal(campaign.logs.length, 2, 're-running must not duplicate records');
  assert.equal(alerts.length, 0);
});

test('old automatic campaigns cannot resume or dispatch', () => {
  const alerts = [];
  const legacy = {
    id: 'old', platform: 'zalo', mode: 'zalo_accounts', status: 'running',
    targets: [], logs: [],
  };
  const context = {
    workspaceData: { campaigns: [legacy] },
    alert: message => alerts.push(message),
    trackEvent: () => assert.fail('old campaign must not start'),
    updateCampaign: (id, patch) => {
      assert.equal(id, 'old'); Object.assign(legacy, patch);
    },
  };
  vm.createContext(context);
  vm.runInContext(getCampaignCode(), context);
  context.runCampaign('old');
  assert.equal(legacy.status, 'paused');
  assert.match(alerts[0], /đã bị tắt/);
  assert.doesNotMatch(getCampaignCode(), /ipcRenderer\.invoke|sendInputEvent|webContents/);
});

test('new campaign UI is manual-only and historical send receipts are unverified', () => {
  assert.match(html, /option value="assist"/);
  assert.doesNotMatch(html, /option value="auto"|option value="zalo_accounts"/);
  assert.match(html, /Chưa gửi tin nhắn nào/);
  assert.match(renderer, /legacy sent \(unverified\)/);
  assert.match(renderer, /pending manual/);
  assert.match(renderer, /Chưa gửi/);
  assert.match(renderer, /data-action="copy"/);
  assert.match(renderer, /Đã sao chép tin nhắn; chưa gửi/);
  assert.doesNotMatch(renderer, /runZaloAccountsCampaign|zalo-switch-and-send|active-chat-send-text/);
});
