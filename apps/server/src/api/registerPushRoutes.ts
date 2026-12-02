import type {
  PushDevice,
  PushStatus,
  PushSubscribeRequest,
  PushTestRequest,
  PushTestResult,
  PushUnsubscribeRequest,
} from '@metrack/domain';
import { decodeBase64Url } from '../push/decodeBase64Url.js';
import { describeUserAgent } from '../push/describeUserAgent.js';
import { MAX_PUSH_DEVICES } from '../push/MAX_PUSH_DEVICES.js';
import type { StoredPushSubscription } from '../storage/repositories/StoredPushSubscription.js';
import { ApiError } from './ApiError.js';
import type { ApiRoutes } from './ApiRoutes.js';
import { jsonResponse } from './jsonResponse.js';
import { noContent } from './noContent.js';
import type { PushRouteDeps } from './PushRouteDeps.js';

const params = {
  type: 'object',
  properties: { id: { type: 'integer', minimum: 1 } },
  required: ['id'],
} as const;

const subscribeBody = {
  type: 'object',
  properties: {
    endpoint: { type: 'string', maxLength: 2000 },
    keys: {
      type: 'object',
      properties: {
        p256dh: { type: 'string', maxLength: 200 },
        auth: { type: 'string', maxLength: 100 },
      },
      required: ['p256dh', 'auth'],
      additionalProperties: false,
    },
  },
  required: ['endpoint', 'keys'],
  additionalProperties: false,
} as const;

const unsubscribeBody = {
  type: 'object',
  properties: { endpoint: { type: 'string', maxLength: 2000 } },
  required: ['endpoint'],
  additionalProperties: false,
} as const;

const testBody = {
  type: 'object',
  properties: {
    title: { type: 'string', minLength: 1, maxLength: 100 },
    message: { type: 'string', minLength: 1, maxLength: 300 },
  },
  additionalProperties: false,
} as const;

const USER_AGENT_LIMIT = 300;

function toDevice(subscription: StoredPushSubscription): PushDevice {
  return {
    id: subscription.id,
    label: describeUserAgent(subscription.userAgent),
    createdAt: subscription.createdAt,
    lastSuccessAt: subscription.lastSuccessAt,
  };
}

function validEndpoint(endpoint: string): boolean {
  try {
    const url = new URL(endpoint);
    return url.protocol === 'https:' && url.username === '' && url.password === '';
  } catch {
    return false;
  }
}

function validKeys(keys: PushSubscribeRequest['keys']): boolean {
  try {
    const point = decodeBase64Url(keys.p256dh);
    return point.length === 65 && point[0] === 4 && decodeBase64Url(keys.auth).length === 16;
  } catch {
    return false;
  }
}

/**
 * The signed-in user's Web Push devices, all for the browser session. `GET /api/push` says whether push is on and
 * gives the public key a browser subscribes with, `POST /api/push/subscriptions` registers a browser subscription
 * (the same endpoint again updates it, whoever held it), `POST /api/push/unsubscribe` removes the one with an
 * endpoint, `GET /api/push/devices` lists the user's devices without their keys, `DELETE /api/push/devices/{id}`
 * removes one, and `POST /api/push/test` sends a test notification to every device (the body, which may be empty, sets its title and message).
 */
export function registerPushRoutes(routes: ApiRoutes, deps: PushRouteDeps): void {
  const { subscriptions, vapid } = deps;
  const now = deps.now ?? (() => new Date());
  const requireVapid = (): void => {
    if (!vapid) {
      throw ApiError.notImplemented(
        'push_not_configured',
        'Web Push is not configured on this server',
      );
    }
  };

  routes.get('/api/push', { config: { sessionOnly: true } }, async (): Promise<PushStatus> => ({
    configured: vapid !== undefined,
    publicKey: vapid?.publicKey ?? null,
  }));

  routes.get(
    '/api/push/devices',
    { config: { sessionOnly: true } },
    async (): Promise<PushDevice[]> => (await subscriptions.list()).map(toDevice),
  );

  routes.post<{ Body: PushSubscribeRequest }>(
    '/api/push/subscriptions',
    { config: { sessionOnly: true }, schema: { body: subscribeBody } },
    async (request) => {
      requireVapid();
      const { endpoint, keys } = request.body;
      if (!validEndpoint(endpoint) || !validKeys(keys)) {
        throw ApiError.badRequest('invalid_subscription', 'That is not a valid push subscription');
      }
      const mine = await subscriptions.list();
      if (mine.length >= MAX_PUSH_DEVICES && !mine.some((device) => device.endpoint === endpoint)) {
        throw ApiError.conflict(
          'too_many_devices',
          `At most ${MAX_PUSH_DEVICES} devices can receive notifications, remove one first`,
        );
      }
      await subscriptions.save({
        endpoint,
        p256dh: keys.p256dh,
        auth: keys.auth,
        userAgent: request.headers.get('user-agent')?.slice(0, USER_AGENT_LIMIT) || null,
        createdAt: now().toISOString(),
      });
      const saved = (await subscriptions.list()).find((device) => device.endpoint === endpoint);
      return jsonResponse(toDevice(saved!), 201);
    },
  );

  routes.post<{ Body: PushUnsubscribeRequest }>(
    '/api/push/unsubscribe',
    { config: { sessionOnly: true }, schema: { body: unsubscribeBody } },
    async (request) => {
      await subscriptions.deleteByEndpoint(request.body.endpoint);
      return noContent();
    },
  );

  routes.delete<{ Params: { id: number } }>(
    '/api/push/devices/:id',
    { config: { sessionOnly: true }, schema: { params } },
    async (request) => {
      if (!(await subscriptions.delete(request.params.id))) {
        throw ApiError.notFound('You have no device with that id');
      }
      return noContent();
    },
  );

  routes.post<{ Body: PushTestRequest }>(
    '/api/push/test',
    { config: { sessionOnly: true }, schema: { body: testBody } },
    async (request): Promise<PushTestResult> => {
      requireVapid();
      const { title, message } = request.body;
      return deps
        .notifierFor(request.user?.id ?? 0)
        .deliver(title ?? 'metrack', message ?? 'Notifications are working on this device.', {
          tag: 'metrack-test',
        });
    },
  );
}
