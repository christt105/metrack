import { decodeBase64Url } from './decodeBase64Url.js';
import type { EncryptOptions } from './EncryptOptions.js';

/** The largest plaintext one 4096-byte record holds: the record, minus the 16-byte tag and the delimiter. */
export const MAX_PLAINTEXT_BYTES = 4096 - 17;

const RECORD_SIZE = 4096;
const encoder = new TextEncoder();

function concat(...parts: Uint8Array<ArrayBuffer>[]): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

async function derive(
  secret: Uint8Array<ArrayBuffer>,
  salt: Uint8Array<ArrayBuffer>,
  info: Uint8Array<ArrayBuffer>,
  bytes: number,
): Promise<Uint8Array<ArrayBuffer>> {
  const key = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(
    await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, bytes * 8),
  );
}

/**
 * Encrypts a message for a browser subscription as one `aes128gcm` record (RFC 8291 over RFC 8188): the body of a
 * push request. `p256dh` and `auth` are the subscription's base64url keys.
 */
export async function encryptPayload(
  payload: Uint8Array<ArrayBuffer>,
  p256dh: string,
  auth: string,
  options: EncryptOptions = {},
): Promise<Uint8Array<ArrayBuffer>> {
  if (payload.length > MAX_PLAINTEXT_BYTES) throw new Error('The notification is too large');
  const receiverPublic = decodeBase64Url(p256dh);
  const authSecret = decodeBase64Url(auth);
  const receiverKey = await crypto.subtle.importKey(
    'raw',
    receiverPublic,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    [],
  );
  const ephemeral =
    options.ephemeral ??
    (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']));
  const senderPublic = new Uint8Array(await crypto.subtle.exportKey('raw', ephemeral.publicKey));
  const shared = new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: 'ECDH', public: receiverKey },
      ephemeral.privateKey,
      256,
    ),
  );
  const salt = options.salt ?? crypto.getRandomValues(new Uint8Array(16));
  const keyMaterial = await derive(
    shared,
    authSecret,
    concat(encoder.encode('WebPush: info\0'), receiverPublic, senderPublic),
    32,
  );
  const contentKey = await derive(
    keyMaterial,
    salt,
    encoder.encode('Content-Encoding: aes128gcm\0'),
    16,
  );
  const nonce = await derive(keyMaterial, salt, encoder.encode('Content-Encoding: nonce\0'), 12);
  const aes = await crypto.subtle.importKey('raw', contentKey, 'AES-GCM', false, ['encrypt']);
  const sealed = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: nonce },
      aes,
      concat(payload, new Uint8Array([2])),
    ),
  );
  const header = new Uint8Array(21 + senderPublic.length);
  header.set(salt, 0);
  new DataView(header.buffer).setUint32(16, RECORD_SIZE);
  header[20] = senderPublic.length;
  header.set(senderPublic, 21);
  return concat(header, sealed);
}
