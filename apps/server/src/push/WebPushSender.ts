import type { FetchFn } from '../http/FetchFn.js';
import type { Logger } from '../notify/Logger.js';
import { encryptPayload } from './encryptPayload.js';
import { importVapidSigningKey } from './importVapidSigningKey.js';
import type { PushOutcome } from './PushOutcome.js';
import type { PushTarget } from './PushTarget.js';
import type { VapidConfig } from './VapidConfig.js';
import { vapidAuthorization } from './vapidAuthorization.js';

const TTL_SECONDS = 86_400;
const encoder = new TextEncoder();

/**
 * Posts an encrypted message to a browser's push service (RFC 8030, 8291 and 8292) with one request. Uses only
 * WebCrypto and `fetch`, so it runs in the Worker and in Node. Never throws: a failure is logged and reported.
 */
export class WebPushSender {
  private signingKey: Promise<CryptoKey> | undefined;

  constructor(
    private readonly vapid: VapidConfig,
    private readonly logger: Logger,
    private readonly fetchFn: FetchFn = fetch,
    private readonly now: () => Date = () => new Date(),
  ) {}

  get publicKey(): string {
    return this.vapid.publicKey;
  }

  /** Whether the VAPID keys are a pair that can sign. */
  async canSign(): Promise<boolean> {
    try {
      this.signingKey ??= importVapidSigningKey(this.vapid);
      await this.signingKey;
      return true;
    } catch {
      return false;
    }
  }

  async send(target: PushTarget, message: string): Promise<PushOutcome> {
    try {
      this.signingKey ??= importVapidSigningKey(this.vapid);
      const body = await encryptPayload(encoder.encode(message), target.p256dh, target.auth);
      const response = await this.fetchFn(target.endpoint, {
        method: 'POST',
        headers: {
          Authorization: await vapidAuthorization(
            this.vapid,
            await this.signingKey,
            target.endpoint,
            this.now(),
          ),
          'Content-Encoding': 'aes128gcm',
          'Content-Type': 'application/octet-stream',
          TTL: String(TTL_SECONDS),
          Urgency: 'normal',
        },
        body,
        signal: AbortSignal.timeout(10_000),
      });
      await response.body?.cancel();
      if (response.ok) return 'accepted';
      if (response.status === 404 || response.status === 410) return 'gone';
      this.logger.error(`push service responded with status ${response.status}`);
      return 'failed';
    } catch (error) {
      this.logger.error(
        `push delivery failed: ${error instanceof Error ? error.message : String(error)}`,
      );
      return 'failed';
    }
  }
}
