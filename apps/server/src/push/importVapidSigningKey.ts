import { decodeBase64Url } from './decodeBase64Url.js';
import { encodeBase64Url } from './encodeBase64Url.js';
import type { VapidConfig } from './VapidConfig.js';

/** The ES256 signing key of a VAPID identity. */
export function importVapidSigningKey(vapid: VapidConfig): Promise<CryptoKey> {
  const point = decodeBase64Url(vapid.publicKey);
  return crypto.subtle.importKey(
    'jwk',
    {
      kty: 'EC',
      crv: 'P-256',
      d: vapid.privateKey,
      x: encodeBase64Url(point.slice(1, 33)),
      y: encodeBase64Url(point.slice(33, 65)),
    },
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign'],
  );
}
