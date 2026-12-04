// Client-side End-to-End Encryption for MSGI ONE Chats (Web Crypto API)
// Supports ECDH P-256 + AES-256-GCM (v2) with PBKDF2 AES-256-GCM fallback (v1)
const E2EE_V1_PREFIX = 'e2ee:v1:';
const E2EE_V2_PREFIX = 'e2ee:v2:';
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

const v1KeyCache = new Map();
const ecdhKeyCache = new Map();

function privStorageKey(userId) {
  return `msgione_e2ee_priv_${userId}`;
}

function pubStorageKey(userId) {
  return `msgione_e2ee_pub_${userId}`;
}

export async function ensureUserE2eeKeyPair(userId) {
  if (!userId || !window.crypto?.subtle) return null;
  try {
    const existingPriv = localStorage.getItem(privStorageKey(userId));
    const existingPub = localStorage.getItem(pubStorageKey(userId));
    if (existingPriv && existingPub) {
      return { publicKey: existingPub, isNew: false };
    }

    const keyPair = await window.crypto.subtle.generateKey(
      { name: 'ECDH', namedCurve: 'P-256' },
      true,
      ['deriveKey']
    );
    const [privJwk, pubJwk] = await Promise.all([
      window.crypto.subtle.exportKey('jwk', keyPair.privateKey),
      window.crypto.subtle.exportKey('jwk', keyPair.publicKey),
    ]);

    const privStr = JSON.stringify(privJwk);
    const pubStr = JSON.stringify(pubJwk);
    localStorage.setItem(privStorageKey(userId), privStr);
    localStorage.setItem(pubStorageKey(userId), pubStr);
    return { publicKey: pubStr, isNew: true };
  } catch {
    return null;
  }
}

async function getEcdhSharedKey(localUserId, peerPublicKeyStr) {
  if (!localUserId || !peerPublicKeyStr || !window.crypto?.subtle) return null;
  const cacheKey = `${localUserId}:${peerPublicKeyStr}`;
  if (ecdhKeyCache.has(cacheKey)) return ecdhKeyCache.get(cacheKey);

  try {
    const privStr = localStorage.getItem(privStorageKey(localUserId));
    if (!privStr) return null;

    const privJwk = JSON.parse(privStr);
    const pubJwk = typeof peerPublicKeyStr === 'string' ? JSON.parse(peerPublicKeyStr) : peerPublicKeyStr;

    const [localPrivateKey, peerPublicKey] = await Promise.all([
      window.crypto.subtle.importKey(
        'jwk',
        privJwk,
        { name: 'ECDH', namedCurve: 'P-256' },
        false,
        ['deriveKey']
      ),
      window.crypto.subtle.importKey(
        'jwk',
        pubJwk,
        { name: 'ECDH', namedCurve: 'P-256' },
        false,
        []
      ),
    ]);

    const sharedAesKey = await window.crypto.subtle.deriveKey(
      { name: 'ECDH', public: peerPublicKey },
      localPrivateKey,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );

    ecdhKeyCache.set(cacheKey, sharedAesKey);
    return sharedAesKey;
  } catch {
    return null;
  }
}

async function getLegacyConversationKey(conversationId, participantIds = []) {
  const sortedIds = [...new Set((participantIds || []).map(String))].sort().join(',');
  const cacheKey = `${conversationId}:${sortedIds}`;
  if (v1KeyCache.has(cacheKey)) return v1KeyCache.get(cacheKey);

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

  v1KeyCache.set(cacheKey, aesKey);
  return aesKey;
}

export function isEncryptedPayload(val) {
  return (
    typeof val === 'string' &&
    (val.startsWith(E2EE_V2_PREFIX) || val.startsWith(E2EE_V1_PREFIX))
  );
}

export async function encryptText(
  plainText,
  conversationId,
  participantIds,
  { localUserId, peerPublicKey } = {}
) {
  if (!plainText || !window.crypto?.subtle) return plainText;
  try {
    let key = null;
    let prefix = E2EE_V1_PREFIX;

    if (localUserId && peerPublicKey) {
      key = await getEcdhSharedKey(localUserId, peerPublicKey);
      if (key) prefix = E2EE_V2_PREFIX;
    }
    if (!key) {
      key = await getLegacyConversationKey(conversationId, participantIds);
      prefix = E2EE_V1_PREFIX;
    }
    if (!key) return plainText;

    const iv = window.crypto.getRandomValues(new Uint8Array(12));
    const encoded = new TextEncoder().encode(plainText);
    const cipherBuf = await window.crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded);
    return `${prefix}${toBase64(iv)}:${toBase64(new Uint8Array(cipherBuf))}`;
  } catch {
    return plainText;
  }
}

export async function decryptText(
  payload,
  conversationId,
  participantIds,
  { localUserId, peerPublicKey } = {}
) {
  if (!isEncryptedPayload(payload) || !window.crypto?.subtle) return payload;
  try {
    const isV2 = payload.startsWith(E2EE_V2_PREFIX);
    const rest = payload.slice(isV2 ? E2EE_V2_PREFIX.length : E2EE_V1_PREFIX.length);
    const sep = rest.indexOf(':');
    if (sep === -1) return payload;
    const iv = fromBase64(rest.slice(0, sep));
    const ct = fromBase64(rest.slice(sep + 1));

    const key = isV2
      ? await getEcdhSharedKey(localUserId, peerPublicKey)
      : await getLegacyConversationKey(conversationId, participantIds);

    if (!key) return '[Encrypted message — unlock with your device key]';
    const plainBuf = await window.crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ct);
    return new TextDecoder().decode(plainBuf);
  } catch {
    return '[Encrypted message]';
  }
}

export async function encryptMediaList(mediaList = [], conversationId, participantIds, _e2eeOpts = {}) {
  if (!Array.isArray(mediaList) || mediaList.length === 0) return [];
  return Promise.all(
    mediaList.map(async (item) => ({
      ...item,
      // Use conversation-scoped AES-256-GCM (v1) for media so attachments remain visible across devices/sessions
      url: await encryptText(item.url, conversationId, participantIds, {}),
    }))
  );
}

export async function decryptMediaList(mediaList = [], conversationId, participantIds, e2eeOpts = {}) {
  if (!Array.isArray(mediaList) || mediaList.length === 0) return [];
  return Promise.all(
    mediaList.map(async (item) => ({
      ...item,
      url: await decryptText(item.url, conversationId, participantIds, e2eeOpts),
    }))
  );
}
