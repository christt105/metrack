import { decodeBase64Url } from './decodeBase64Url.js';
import type { VapidConfig } from './VapidConfig.js';

const NAMES = ['VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'VAPID_SUBJECT'] as const;

function bytesOf(env: Record<string, string | undefined>, name: string, length: number): void {
  let bytes: Uint8Array;
  try {
    bytes = decodeBase64Url(env[name]!);
  } catch {
    throw new Error(`${name} is not base64url`);
  }
  if (bytes.length !== length) throw new Error(`${name} must be ${length} bytes`);
  if (name === 'VAPID_PUBLIC_KEY' && bytes[0] !== 4) {
    throw new Error('VAPID_PUBLIC_KEY must be an uncompressed P-256 point');
  }
}

/** Reads the VAPID settings; push is off (`undefined`) when none is set, and a partial set is an error. */
export function loadVapidConfig(env: Record<string, string | undefined>): VapidConfig | undefined {
  const missing = NAMES.filter((name) => !env[name]);
  if (missing.length === NAMES.length) return undefined;
  if (missing.length > 0) {
    throw new Error(`Web Push is partly configured, missing: ${missing.join(', ')}`);
  }
  bytesOf(env, 'VAPID_PUBLIC_KEY', 65);
  bytesOf(env, 'VAPID_PRIVATE_KEY', 32);
  const subject = env.VAPID_SUBJECT!;
  if (!/^(mailto:[^\s@]+@[^\s@]+|https:\/\/[^\s]+)$/.test(subject)) {
    throw new Error('VAPID_SUBJECT must be a mailto: address or an https: URL');
  }
  return { publicKey: env.VAPID_PUBLIC_KEY!, privateKey: env.VAPID_PRIVATE_KEY!, subject };
}
