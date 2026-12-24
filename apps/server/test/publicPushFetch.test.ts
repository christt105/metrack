import { describe, expect, it } from 'vitest';
import { publicPushFetch } from '../src/connector/publicPushFetch.js';
import { PublicAddressGuard } from '../src/images/PublicAddressGuard.js';
import { generateVapidKeys } from '../src/push/generateVapidKeys.js';
import { WebPushSender } from '../src/push/WebPushSender.js';
import { PushSubscriber } from './support/PushSubscriber.js';

async function setup(address: string) {
  const requests: (RequestInit | undefined)[] = [];
  const errors: string[] = [];
  const fetchFn = publicPushFetch(new PublicAddressGuard(async () => [address]), (async (
    _input: string | URL | Request,
    init?: RequestInit,
  ) => {
    requests.push(init);
    return new Response(null, { status: 201 });
  }) as typeof fetch);
  const vapid = { ...(await generateVapidKeys()), subject: 'mailto:ops@example.com' };
  const sender = new WebPushSender(
    vapid,
    { info: () => {}, error: (message) => errors.push(message) },
    fetchFn,
  );
  return { sender, vapid, requests, errors };
}

const target = (endpoint: string) => {
  const { p256dh, auth } = new PushSubscriber();
  return { endpoint, p256dh, auth };
};

describe('publicPushFetch', () => {
  it('reaches a push service at a public address and follows no redirect', async () => {
    const { sender, requests } = await setup('142.250.1.1');
    expect(await sender.send(target('https://push.example/secret'), 'hi')).toBe('accepted');
    expect(requests).toMatchObject([{ method: 'POST', redirect: 'manual' }]);
  });

  it.each([
    ['https://router.example/secret', '192.168.1.1'],
    ['https://10.0.0.5/secret', '142.250.1.1'],
    ['https://[::1]/secret', '142.250.1.1'],
  ])('never reaches %s at %s, and does not log the address', async (endpoint, address) => {
    const { sender, requests, errors } = await setup(address);
    expect(await sender.send(target(endpoint), 'hi')).toBe('failed');
    expect(requests).toEqual([]);
    expect(errors).toEqual(['push delivery failed: the push service has no public address']);
  });

  it('tells keys that are not a pair before anything is sent', async () => {
    const { sender, vapid } = await setup('142.250.1.1');
    expect(await sender.canSign()).toBe(true);
    const other = { ...vapid, privateKey: (await generateVapidKeys()).privateKey };
    expect(await new WebPushSender(other, { info: () => {}, error: () => {} }).canSign()).toBe(
      false,
    );
  });
});
