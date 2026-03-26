

const DB_NAME   = 'beast_v2_keys';
const DB_VERSION = 1;
const STORE_NAME = 'keypair';
const KEY_RECORD = 'my_keypair';



function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      e.target.result.createObjectStore(STORE_NAME);
    };
    req.onsuccess = (e) => resolve(e.target.result);
    req.onerror   = (e) => reject(e.target.error);
  });
}

async function idbSet(key, value) {
  const db   = await openDB();
  const tx   = db.transaction(STORE_NAME, 'readwrite');
  const store = tx.objectStore(STORE_NAME);
  store.put(value, key);
  return new Promise((res, rej) => {
    tx.oncomplete = () => res();
    tx.onerror    = (e) => rej(e.target.error);
  });
}

async function idbGet(key) {
  const db    = await openDB();
  const tx    = db.transaction(STORE_NAME, 'readonly');
  const store = tx.objectStore(STORE_NAME);
  const req   = store.get(key);
  return new Promise((res, rej) => {
    req.onsuccess = (e) => res(e.target.result ?? null);
    req.onerror   = (e) => rej(e.target.error);
  });
}


export async function generateAndStoreKeypair() {
  const keypair = await crypto.subtle.generateKey(
    {
      name:           'RSA-OAEP',
      modulusLength:  2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash:           'SHA-256',
    },
    true,  // extractable (for JWK export)
    ['encrypt', 'decrypt']
  );

  const [publicKeyJwk, privateKeyJwk] = await Promise.all([
    crypto.subtle.exportKey('jwk', keypair.publicKey),
    crypto.subtle.exportKey('jwk', keypair.privateKey),
  ]);

  // Store both CryptoKey objects in IndexedDB (non-extractable copy optional)
  await idbSet(KEY_RECORD, { publicKey: keypair.publicKey, privateKey: keypair.privateKey });

  return { publicKeyJwk: JSON.stringify(publicKeyJwk) };
}


export async function loadKeyPairFromIDB() {
  const stored = await idbGet(KEY_RECORD);
  return stored ?? null;
}


export async function importPublicKey(jwkString) {
  const jwk = typeof jwkString === 'string' ? JSON.parse(jwkString) : jwkString;
  return crypto.subtle.importKey(
    'jwk',
    jwk,
    { name: 'RSA-OAEP', hash: 'SHA-256' },
    false,
    ['encrypt']
  );
}

//  Encrypt / Decrypt


export async function encryptMessage(plaintext, publicCryptoKey) {
  const encoded  = new TextEncoder().encode(plaintext);
  const cipherBuf = await crypto.subtle.encrypt(
    { name: 'RSA-OAEP' },
    publicCryptoKey,
    encoded
  );
  return btoa(String.fromCharCode(...new Uint8Array(cipherBuf)));
}


export async function decryptMessage(ciphertextB64, privateCryptoKey) {
  const bytes = Uint8Array.from(atob(ciphertextB64), (c) => c.charCodeAt(0));
  const plainBuf = await crypto.subtle.decrypt(
    { name: 'RSA-OAEP' },
    privateCryptoKey,
    bytes
  );
  return new TextDecoder().decode(plainBuf);
}


export async function encryptForRecipient(plaintext, recipientPublicKeyJwk, myPublicCryptoKey) {
  const recipientKey = await importPublicKey(recipientPublicKeyJwk);
  const [content, senderContent] = await Promise.all([
    encryptMessage(plaintext, recipientKey),
    encryptMessage(plaintext, myPublicCryptoKey),
  ]);
  return { content, senderContent };
}


export async function decryptDM(message, myUserId, myPrivateKey) {
  if (!message.isEncrypted) return message.content;
  try {
    const ciphertext = message.sender._id === myUserId || message.sender === myUserId
      ? message.senderContent
      : message.content;
    if (!ciphertext) return '[Encrypted message]';
    return await decryptMessage(ciphertext, myPrivateKey);
  } catch {
    return '[Unable to decrypt]';
  }
}
