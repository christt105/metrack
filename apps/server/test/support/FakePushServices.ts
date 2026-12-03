import type { Logger } from '../../src/notify/Logger.js';
import { PushNotifier } from '../../src/push/PushNotifier.js';
import { WebPushSender } from '../../src/push/WebPushSender.js';
import { generateVapidKeys } from '../../src/push/generateVapidKeys.js';
import type { VapidConfig } from '../../src/push/VapidConfig.js';
import type { Repositories } from '../../src/storage/repositories/Repositories.js';
import type { UserScope } from '../../src/users/UserScope.js';
import type { PushedMessage } from './PushedMessage.js';
import { PushSubscriber } from './PushSubscriber.js';

/** Push services that accept or refuse what they are sent and hand it to the device it was encrypted for. */
export class FakePushServices {
  readonly delivered: PushedMessage[] = [];
  readonly requests: { endpoint: string; headers: Headers }[] = [];
  /** The status every endpoint answers, 201 unless a test sets it, or one status per endpoint. */
  status = 201;
  readonly statusByEndpoint = new Map<string, number>();
  private readonly devices = new Map<string, PushSubscriber>();

  constructor(
    readonly vapid: VapidConfig,
    private readonly repositories: Repositories,
    private readonly scope: UserScope,
    private readonly logger: Logger,
  ) {}

  static async create(
    repositories: Repositories,
    scope: UserScope,
    logger: Logger = { info: () => {}, error: () => {} },
  ): Promise<FakePushServices> {
    const vapid = { ...(await generateVapidKeys()), subject: 'mailto:ops@example.com' };
    return new FakePushServices(vapid, repositories, scope, logger);
  }

  readonly fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const endpoint = String(input);
    const headers = new Headers(init?.headers);
    this.requests.push({ endpoint, headers });
    const status = this.statusByEndpoint.get(endpoint) ?? this.status;
    if (status >= 200 && status < 300) {
      const device = this.devices.get(endpoint)!;
      this.delivered.push({
        endpoint,
        message: JSON.parse(device.decrypt(init?.body as Uint8Array)),
      });
    }
    return new Response(null, { status });
  }) as typeof fetch;

  readonly sender = (now?: () => Date): WebPushSender =>
    new WebPushSender(this.vapid, this.logger, this.fetch, now);

  notifierFor = (userId: number): PushNotifier =>
    new PushNotifier(
      userId,
      this.repositories.pushSubscriptions,
      this.scope,
      this.sender(),
      this.logger,
    );

  /** Subscribes a new device of the user and returns its endpoint. */
  async addDevice(userId: number, name = `device-${this.devices.size + 1}`): Promise<string> {
    const endpoint = `https://push.test/${userId}/${name}`;
    const device = new PushSubscriber();
    this.devices.set(endpoint, device);
    await this.scope.run(userId, () =>
      this.repositories.pushSubscriptions.save({
        endpoint,
        p256dh: device.p256dh,
        auth: device.auth,
        userAgent: 'Mozilla/5.0 (Linux; Android 14) Chrome/130.0 Mobile Safari/537.36',
        createdAt: '2026-11-01T00:00:00.000Z',
      }),
    );
    return endpoint;
  }
}
