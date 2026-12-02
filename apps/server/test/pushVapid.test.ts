import { describe, expect, it } from 'vitest';
import { decodeBase64Url } from '../src/push/decodeBase64Url.js';
import { encodeBase64Url } from '../src/push/encodeBase64Url.js';
import { generateVapidKeys } from '../src/push/generateVapidKeys.js';
import { importVapidSigningKey } from '../src/push/importVapidSigningKey.js';
import { loadVapidConfig } from '../src/push/loadVapidConfig.js';
import { runPushCommand } from '../src/push/runPushCommand.js';
import { VAPID_TOKEN_SECONDS, vapidAuthorization } from '../src/push/vapidAuthorization.js';

const NOW = new Date('2026-12-02T10:00:00Z');

async function config() {
  return { ...(await generateVapidKeys()), subject: 'mailto:ops@example.com' };
}

describe('vapidAuthorization', () => {
  it('signs a token that verifies against the public key, for the origin of the endpoint', async () => {
    const vapid = await config();
    const header = await vapidAuthorization(
      vapid,
      await importVapidSigningKey(vapid),
      'https://fcm.googleapis.com/fcm/send/abc?x=1',
      NOW,
    );
    const match = /^vapid t=([\w-]+)\.([\w-]+)\.([\w-]+), k=([\w-]+)$/.exec(header);
    expect(match).not.toBeNull();
    const [, head, claims, signature, key] = match!;
    expect(key).toBe(vapid.publicKey);

    const publicKey = await crypto.subtle.importKey(
      'raw',
      decodeBase64Url(vapid.publicKey),
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['verify'],
    );
    expect(decodeBase64Url(signature!)).toHaveLength(64);
    expect(
      await crypto.subtle.verify(
        { name: 'ECDSA', hash: 'SHA-256' },
        publicKey,
        decodeBase64Url(signature!),
        new TextEncoder().encode(`${head}.${claims}`),
      ),
    ).toBe(true);

    const decode = (part: string) => JSON.parse(new TextDecoder().decode(decodeBase64Url(part)));
    expect(decode(head!)).toEqual({ typ: 'JWT', alg: 'ES256' });
    const payload = decode(claims!);
    expect(payload).toEqual({
      aud: 'https://fcm.googleapis.com',
      exp: NOW.getTime() / 1000 + VAPID_TOKEN_SECONDS,
      sub: 'mailto:ops@example.com',
    });
    expect(VAPID_TOKEN_SECONDS).toBeLessThanOrEqual(12 * 3600);
  });

  it('does not verify against another key', async () => {
    const vapid = await config();
    const other = await config();
    const header = await vapidAuthorization(
      vapid,
      await importVapidSigningKey(vapid),
      'https://push.example/x',
      NOW,
    );
    const [head, claims, signature] = /t=([\w-]+)\.([\w-]+)\.([\w-]+),/.exec(header)!.slice(1);
    const publicKey = await crypto.subtle.importKey(
      'raw',
      decodeBase64Url(other.publicKey),
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['verify'],
    );
    expect(
      await crypto.subtle.verify(
        { name: 'ECDSA', hash: 'SHA-256' },
        publicKey,
        decodeBase64Url(signature!),
        new TextEncoder().encode(`${head}.${claims}`),
      ),
    ).toBe(false);
  });
});

describe('generateVapidKeys', () => {
  it('makes an uncompressed public key and a 32-byte private scalar that belong together', async () => {
    const keys = await generateVapidKeys();
    const point = decodeBase64Url(keys.publicKey);
    expect(point).toHaveLength(65);
    expect(point[0]).toBe(4);
    expect(decodeBase64Url(keys.privateKey)).toHaveLength(32);
    expect(keys.publicKey).not.toMatch(/[=+/]/);
    const jwk = await crypto.subtle.exportKey('jwk', await importExtractable(keys));
    expect(jwk.x).toBe(encodeBase64Url(point.slice(1, 33)));
  });

  it('is what metrack push keys prints', async () => {
    const lines = (await runPushCommand()).split('\n');
    expect(lines.map((line) => line.split('=')[0])).toEqual([
      'VAPID_PUBLIC_KEY',
      'VAPID_PRIVATE_KEY',
      'VAPID_SUBJECT',
    ]);
    const env = Object.fromEntries(lines.map((line) => line.split('=') as [string, string]));
    env.VAPID_SUBJECT = 'mailto:me@example.com';
    expect(loadVapidConfig(env)).toEqual({
      publicKey: env.VAPID_PUBLIC_KEY,
      privateKey: env.VAPID_PRIVATE_KEY,
      subject: 'mailto:me@example.com',
    });
  });
});

async function importExtractable(vapid: { publicKey: string; privateKey: string }) {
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
    true,
    ['sign'],
  );
}

describe('loadVapidConfig', () => {
  it('is off without any variable and refuses a partial or malformed set', async () => {
    const keys = await generateVapidKeys();
    const env = {
      VAPID_PUBLIC_KEY: keys.publicKey,
      VAPID_PRIVATE_KEY: keys.privateKey,
      VAPID_SUBJECT: 'https://metrack.example/contact',
    };
    expect(loadVapidConfig({})).toBeUndefined();
    expect(loadVapidConfig(env)).toEqual({
      publicKey: keys.publicKey,
      privateKey: keys.privateKey,
      subject: 'https://metrack.example/contact',
    });
    expect(() => loadVapidConfig({ ...env, VAPID_SUBJECT: '' })).toThrow('missing: VAPID_SUBJECT');
    expect(() => loadVapidConfig({ ...env, VAPID_PUBLIC_KEY: 'AAAA' })).toThrow('65 bytes');
    expect(() => loadVapidConfig({ ...env, VAPID_PRIVATE_KEY: '!!' })).toThrow('not base64url');
    expect(() => loadVapidConfig({ ...env, VAPID_SUBJECT: 'http://insecure.example' })).toThrow(
      'mailto: address or an https: URL',
    );
  });
});
