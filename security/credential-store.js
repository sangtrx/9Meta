'use strict';
// Protect AI and proxy credentials without weakening Linux's basic_text fallback.
// Existing plaintext workspace files are migrated on first read.
const PREFIX = '9meta:encrypted:v1:';
const clone = obj => JSON.parse(JSON.stringify(obj));

function createCredentialStore(storage, platform = process.platform) {
  const memory = new Map();
  const locked = new Map();
  const available = () => {
    try {
      return !!storage && storage.isEncryptionAvailable() &&
        (platform !== 'linux' || (typeof storage.getSelectedStorageBackend === 'function' &&
          storage.getSelectedStorageBackend() !== 'basic_text'));
    } catch { return false; }
  };
  const key = (workspace, field) => workspace + ':' + field;
  const fields = data => {
    const entries = [{ ref: data.aiSettings || (data.aiSettings = {}), prop: 'apiKey', key: 'ai.apiKey' }];
    for (const profile of data.profiles || []) {
      if (!profile || typeof profile !== 'object') continue;
      entries.push({ ref: profile, prop: 'proxy', key: 'proxy.' + String(profile.id || '') });
    }
    return entries;
  };
  function restore(workspace, raw) {
    const data = clone(raw);
    let migration = false;
    for (const entry of fields(data)) {
      const id = key(workspace, entry.key);
      const persisted = typeof entry.ref[entry.prop] === 'string' ? entry.ref[entry.prop] : '';
      if (persisted.startsWith(PREFIX)) {
        if (!available()) {
          locked.set(id, persisted);
          entry.ref[entry.prop] = '';
          continue;
        }
        try {
          const plain = storage.decryptString(Buffer.from(persisted.slice(PREFIX.length), 'base64'));
          memory.set(id, plain);
          locked.delete(id);
          entry.ref[entry.prop] = plain;
        } catch {
          locked.set(id, persisted);
          entry.ref[entry.prop] = '';
        }
      } else if (persisted) {
        migration = true;
        memory.set(id, persisted);
        entry.ref[entry.prop] = persisted;
      } else {
        entry.ref[entry.prop] = memory.get(id) || '';
      }
    }
    return { data, migration };
  }
  function protect(workspace, raw) {
    const data = clone(raw);
    for (const entry of fields(data)) {
      const id = key(workspace, entry.key);
      const plain = typeof entry.ref[entry.prop] === 'string' ? entry.ref[entry.prop] : '';
      if (plain.startsWith(PREFIX)) {
        entry.ref[entry.prop] = plain;
      } else if (plain) {
        memory.set(id, plain);
        locked.delete(id);
        entry.ref[entry.prop] = available()
          ? PREFIX + storage.encryptString(plain).toString('base64') : '';
      } else if (locked.has(id)) {
        // Do not accidentally destroy a sealed key when the system keyring is locked.
        entry.ref[entry.prop] = locked.get(id);
      } else {
        memory.delete(id);
        entry.ref[entry.prop] = '';
      }
    }
    return data;
  }
  function forgetWorkspace(workspace) {
    for (const map of [memory, locked]) {
      for (const name of map.keys()) if (name.startsWith(workspace + ':')) map.delete(name);
    }
  }
  return { restore, protect, available, forgetWorkspace };
}
module.exports = { createCredentialStore, PREFIX };
