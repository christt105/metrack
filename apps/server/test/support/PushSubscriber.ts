import { createDecipheriv, createECDH, hkdfSync, randomBytes } from 'node:crypto';
import { encodeBase64Url } from '../../src/push/encodeBase64Url.js';

/** A browser's side of Web Push, written with `node:crypto` so it shares no code with the sender. */
export class PushSubscriber {
  private readonly ecdh = createECDH('prime256v1');
  readonly authSecret = randomBytes(16);

  constructor() {
    this.ecdh.generateKeys();
  }

  get p256dh(): string {
    return encodeBase64Url(this.ecdh.getPublicKey());
  }

  get auth(): string {
    return encodeBase64Url(this.authSecret);
  }

  /** The text of an `aes128gcm` push body (RFC 8188, 8291). */
  decrypt(body: Uint8Array): string {
    const salt = body.slice(0, 16);
    const recordSize = new DataView(body.buffer, body.byteOffset).getUint32(16);
    const keyLength = body[20]!;
    const senderPublic = Buffer.from(body.slice(21, 21 + keyLength));
    const record = Buffer.from(body.slice(21 + keyLength));
    expectSize(recordSize, record);
    const shared = this.ecdh.computeSecret(senderPublic);
    const info = Buffer.concat([
      Buffer.from('WebPush: info\0'),
      this.ecdh.getPublicKey(),
      senderPublic,
    ]);
    const ikm = Buffer.from(hkdfSync('sha256', shared, this.authSecret, info, 32));
    const key = Buffer.from(
      hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16),
    );
    const nonce = Buffer.from(
      hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: nonce\0'), 12),
    );
    const decipher = createDecipheriv('aes-128-gcm', key, nonce);
    decipher.setAuthTag(record.subarray(record.length - 16));
    const plain = Buffer.concat([
      decipher.update(record.subarray(0, record.length - 16)),
      decipher.final(),
    ]);
    const end = plain.lastIndexOf(2);
    return plain.subarray(0, end).toString('utf8');
  }
}

function expectSize(recordSize: number, record: Buffer): void {
  if (record.length > recordSize) throw new Error('The record is larger than its declared size');
}
