'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createCredentialStore, PREFIX } = require('../security/credential-store');

const input = () => ({
  aiSettings: { apiKey: 'test-only-placeholder-key', endpoint: 'https://example.test' },
  profiles: [{ id: 'p1', proxy: 'host:3128:demo:placeholder-password', name: 'Demo' }],
});
const fakeSecureStorage = {
  isEncryptionAvailable: () => true,
  getSelectedStorageBackend: () => 'gnome_libsecret',
  encryptString: x => Buffer.from(x, 'utf8'),
  decryptString: buffer => buffer.toString('utf8'),
};

test('secure keyring encrypts both API key and proxy before persistence', () => {
  const vault = createCredentialStore(fakeSecureStorage, 'linux');
  const source = input();
  const stored = vault.protect('demo', source);
  assert.equal(source.aiSettings.apiKey, 'test-only-placeholder-key');
  assert.ok(stored.aiSettings.apiKey.startsWith(PREFIX));
  assert.ok(stored.profiles[0].proxy.startsWith(PREFIX));
  assert.ok(!JSON.stringify(stored).includes('placeholder-password'));
  const reopened = createCredentialStore(fakeSecureStorage, 'linux').restore('demo', stored);
  assert.deepEqual(reopened.data, source);
  assert.equal(reopened.migration, false);
});

test('Linux basic_text backend never persists secret plaintext or trivial ciphertext', () => {
  const weak = { ...fakeSecureStorage, getSelectedStorageBackend: () => 'basic_text' };
  const vault = createCredentialStore(weak, 'linux');
  assert.equal(vault.available(), false);
  const stored = vault.protect('demo', input());
  assert.equal(stored.aiSettings.apiKey, '');
  assert.equal(stored.profiles[0].proxy, '');
  assert.deepEqual(vault.restore('demo', stored).data, input());
  const restarted = createCredentialStore(weak, 'linux');
  assert.equal(restarted.restore('demo', stored).data.aiSettings.apiKey, '');
});

test('plaintext legacy profiles are marked for on-load migration', () => {
  const vault = createCredentialStore(fakeSecureStorage, 'linux');
  const restored = vault.restore('demo', input());
  assert.equal(restored.migration, true);
  const migrated = vault.protect('demo', restored.data);
  assert.ok(migrated.aiSettings.apiKey.startsWith(PREFIX));
});

test('sealed secrets survive save attempts while the keyring is unavailable', () => {
  const sealed = createCredentialStore(fakeSecureStorage, 'linux').protect('demo', input());
  const lockedStorage = { ...fakeSecureStorage, isEncryptionAvailable: () => false };
  const vault = createCredentialStore(lockedStorage, 'linux');
  const unavailable = vault.restore('demo', sealed).data;
  assert.equal(unavailable.aiSettings.apiKey, '');
  unavailable.aiSettings.model = 'demo';
  assert.equal(vault.protect('demo', unavailable).aiSettings.apiKey, sealed.aiSettings.apiKey);
  assert.equal(vault.protect('demo', unavailable).profiles[0].proxy, sealed.profiles[0].proxy);
});
