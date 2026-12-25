'use strict';
// Validate parsed origins, not substring appearances in query strings or hostnames.
const INTERNAL_DOMAINS = Object.freeze([
  'chat.zalo.me', 'id.zalo.me', 'messenger.com', 'facebook.com',
  'web.whatsapp.com', 'whatsapp.com', 'teams.microsoft.com', 'microsoft.com',
  'live.com', 'office.com', 'google.com', 'gmail.com',
  'web.telegram.org', 'telegram.org', 't.me',
]);
const ASSET_DOMAINS = Object.freeze(['fbcdn.net', 'gstatic.com', 'googleusercontent.com']);

function matchesDomain(rawUrl, domains) {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase().replace(/\.$/, '');
    return domains.some(domain => host === domain || host.endsWith('.' + domain));
  } catch {
    return false;
  }
}
function isInternalUrl(url) { return matchesDomain(url, INTERNAL_DOMAINS); }
function isTrustedAssetUrl(url) { return matchesDomain(url, ASSET_DOMAINS); }
function safeExternalUrl(value) {
  if (typeof value !== 'string' || !value.trim()) return null;
  const text = value.trim();
  try {
    const hasScheme = /^[a-z][a-z0-9+.-]*:/i.test(text);
    const url = new URL(hasScheme ? text : 'https://' + text);
    if (!['http:', 'https:', 'mailto:'].includes(url.protocol)) return null;
    if ((url.protocol === 'http:' || url.protocol === 'https:') && !url.hostname) return null;
    return url.href;
  } catch { return null; }
}
function safeAiEndpoint(value) {
  try {
    const url = new URL(value);
    if (url.username || url.password || url.hash) return false;
    if (url.protocol === 'https:') return true;
    return url.protocol === 'http:' &&
      ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname.toLowerCase());
  } catch { return false; }
}
module.exports = { isInternalUrl, isTrustedAssetUrl, safeExternalUrl, safeAiEndpoint };
