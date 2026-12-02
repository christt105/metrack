import { describe, expect, it } from 'vitest';
import { decodeBase64Url } from '../src/push/decodeBase64Url.js';
import { encodeBase64Url } from '../src/push/encodeBase64Url.js';
import { encryptPayload, MAX_PLAINTEXT_BYTES } from '../src/push/encryptPayload.js';
import { ecdhKeyPair, RFC8291 } from './support/rfc8291Vector.js';

describe('encryptPayload', () => {
  it('reproduces the example of RFC 8291 section 5', async () => {
    const body = await encryptPayload(
      new TextEncoder().encode(RFC8291.plaintext),
      RFC8291.uaPublic,
      RFC8291.authSecret,
      {
        salt: decodeBase64Url(RFC8291.salt),
        ephemeral: await ecdhKeyPair(RFC8291.asPrivate, RFC8291.asPublic),
      },
    );
    expect(encodeBase64Url(body)).toBe(RFC8291.body);
  });

  it('writes the record header: salt, record size 4096 and the sender key', async () => {
    const body = await encryptPayload(
      new TextEncoder().encode('hi'),
      RFC8291.uaPublic,
      RFC8291.authSecret,
    );
    expect([...body.slice(16, 21)]).toEqual([0, 0, 16, 0, 65]);
    expect(body[21]).toBe(4);
    expect(body.length).toBe(86 + 2 + 1 + 16);
  });

  it('uses a different salt and key every time', async () => {
    const payload = new TextEncoder().encode('same');
    const first = await encryptPayload(payload, RFC8291.uaPublic, RFC8291.authSecret);
    const second = await encryptPayload(payload, RFC8291.uaPublic, RFC8291.authSecret);
    expect(encodeBase64Url(first)).not.toBe(encodeBase64Url(second));
  });

  it('refuses a message that does not fit one record', async () => {
    const fits = new Uint8Array(MAX_PLAINTEXT_BYTES);
    expect((await encryptPayload(fits, RFC8291.uaPublic, RFC8291.authSecret)).length).toBe(
      4096 + 86,
    );
    await expect(
      encryptPayload(new Uint8Array(MAX_PLAINTEXT_BYTES + 1), RFC8291.uaPublic, RFC8291.authSecret),
    ).rejects.toThrow('too large');
  });
});

describe('base64url', () => {
  it('round-trips bytes and refuses other text', () => {
    const bytes = Uint8Array.from([251, 255, 0, 1, 62, 63]);
    expect(encodeBase64Url(bytes)).toBe('-_8AAT4_');
    expect([...decodeBase64Url('-_8AAT4_')]).toEqual([...bytes]);
    expect(() => decodeBase64Url('a+b/')).toThrow();
  });
});
