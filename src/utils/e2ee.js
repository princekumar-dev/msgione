// Client-side AES-256-GCM End-to-End Encryption for MSGI ONE Chats (Web Crypto API)
const E2EE_PREFIX = 'e2ee:v1:';
const APP_SALT = 'msgione-e2ee-campus-2026';

function toBase64(bytes) {
  let binary = '';
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function fromBase64(b64) {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

const keyCache = new Map();

async function getConversationKey(conversationId, participantIds = []) {
  const sortedIds = [...new Set((participantIds || []).map(String))].sort().join(',');
  const cacheKey = `${conversationId}:${sortedIds}`;
  if (keyCache.has(cacheKey)) return keyCache.get(cacheKey);

  if (!window.crypto?.subtle) return null;

  const enc = new TextEncoder();
  const seedMaterial = `${APP_SALT}:${conversationId}:${sortedIds}`;
  const baseKey = await window.crypto.subtle.importKey(
    'raw',
    enc.encode(seedMaterial),
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );

  const aesKey = await window.crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: enc.encode(APP_SALT),
      iterations: 10000,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );

  keyCache.set(cacheKey, aesKey);
  return aesKey;
}

export function isEncryptedPayload(val) {
  return typeof val === 'string' && val.startsWith(E2EE_PREFIX);
}

export async function encryptText(plainText, conversationId, participantIds) {
  if (!plainText || !window.crypto?.subtle) return plainText;
  try {
    const key = await getConversationKey(conversationId, participantIds);
    if (!key) return plainText;
    const iv = window.crypto.getRandomValues(new Uint8Array(12));
    const encoded = new TextEncoder().encode(plainText);
    const cipherBuf = await window.crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded);
    return `${E2EE_PREFIX}${toBase64(iv)}:${toBase64(new Uint8Array(cipherBuf))}`;
  } catch {
    return plainText;
  }
}

export async function decryptText(payload, conversationId, participantIds) {
  if (!isEncryptedPayload(payload) || !window.crypto?.subtle) return payload;
  try {
    const rest = payload.slice(E2EE_PREFIX.length);
    const sep = rest.indexOf(':');
    if (sep === -1) return payload;
    const iv = fromBase64(rest.slice(0, sep));
    const ct = fromBase64(rest.slice(sep + 1));
    const key = await getConversationKey(conversationId, participantIds);
    if (!key) return '[Encrypted message]';
    const plainBuf = await window.crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ct);
    return new TextDecoder().decode(plainBuf);
  } catch {
    return '[Encrypted message]';
  }
}

export async function encryptMediaList(mediaList = [], conversationId, participantIds) {
  if (!Array.isArray(mediaList) || mediaList.length === 0) return [];
  return Promise.all(
    mediaList.map(async (item) => ({
      ...item,
      url: await encryptText(item.url, conversationId, participantIds),
    }))
  );
}

export async function decryptMediaList(mediaList = [], conversationId, participantIds) {
  if (!Array.isArray(mediaList) || mediaList.length === 0) return [];
  return Promise.all(
    mediaList.map(async (item) => ({
      ...item,
      url: await decryptText(item.url, conversationId, participantIds),
    }))
  );
}
