import { encodeBase64Url } from './encodeBase64Url.js';
import type { VapidConfig } from './VapidConfig.js';

/** How long a signed token stays valid; the push services refuse more than 24 hours. */
export const VAPID_TOKEN_SECONDS = 12 * 3600;

const encoder = new TextEncoder();

/** The `Authorization` header of RFC 8292 for a push service endpoint: a short-lived ES256 token and the public key. */
export async function vapidAuthorization(
  vapid: VapidConfig,
  signingKey: CryptoKey,
  endpoint: string,
  now: Date,
): Promise<string> {
  const header = encodeBase64Url(encoder.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claims = encodeBase64Url(
    encoder.encode(
      JSON.stringify({
        aud: new URL(endpoint).origin,
        exp: Math.floor(now.getTime() / 1000) + VAPID_TOKEN_SECONDS,
        sub: vapid.subject,
      }),
    ),
  );
  const signed = `${header}.${claims}`;
  const signature = new Uint8Array(
    await crypto.subtle.sign(
      { name: 'ECDSA', hash: 'SHA-256' },
      signingKey,
      encoder.encode(signed),
    ),
  );
  return `vapid t=${signed}.${encodeBase64Url(signature)}, k=${vapid.publicKey}`;
}
