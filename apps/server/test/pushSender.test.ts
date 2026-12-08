import { describe, expect, it } from 'vitest';
import { encodeBase64Url } from '../src/push/encodeBase64Url.js';
import { WebPushSender } from '../src/push/WebPushSender.js';
import { generateVapidKeys } from '../src/push/generateVapidKeys.js';
import { buildPushMessage } from '../src/push/buildPushMessage.js';
import { describeUserAgent } from '../src/push/describeUserAgent.js';
import { PushSubscriber } from './support/PushSubscriber.js';

const NOW = new Date('2026-12-02T10:00:00Z');

async function setup(status: number | 'throw' = 201) {
  const vapid = { ...(await generateVapidKeys()), subject: 'mailto:ops@example.com' };
  const errors: string[] = [];
  const requests: { url: string; init: RequestInit }[] = [];
  const fetchFn = (async (url: string | URL | Request, init?: RequestInit) => {
    requests.push({ url: String(url), init: init! });
    if (status === 'throw') throw new Error('network down');
    return new Response(null, { status });
  }) as typeof fetch;
  const sender = new WebPushSender(
    vapid,
    { info: () => {}, error: (m) => void errors.push(m) },
    fetchFn,
    () => NOW,
  );
  const device = new PushSubscriber();
  const target = { endpoint: 'https://updates.push.services.mozilla.com/wpush/v2/abc', ...device };
  return {
    vapid,
    sender,
    requests,
    errors,
    device,
    target: { endpoint: target.endpoint, p256dh: device.p256dh, auth: device.auth },
  };
}

describe('WebPushSender', () => {
  it('posts the encrypted message with the headers of RFC 8030, 8188 and 8292', async () => {
    const { sender, requests, device, target, vapid } = await setup();
    expect(await sender.send(target, '{"title":"T","body":"B"}')).toBe('accepted');
    expect(requests).toHaveLength(1);
    const { url, init } = requests[0]!;
    expect(url).toBe(target.endpoint);
    expect(init.method).toBe('POST');
    const headers = new Headers(init.headers);
    expect(headers.get('content-encoding')).toBe('aes128gcm');
    expect(headers.get('content-type')).toBe('application/octet-stream');
    expect(headers.get('ttl')).toBe('86400');
    expect(headers.get('urgency')).toBe('normal');
    expect(headers.get('authorization')).toMatch(
      new RegExp(`^vapid t=[\\w-]+\\.[\\w-]+\\.[\\w-]+, k=${vapid.publicKey}$`),
    );
    expect(device.decrypt(init.body as Uint8Array)).toBe('{"title":"T","body":"B"}');
  });

  it('reports a gone subscription for 404 and 410, and a failure for anything else', async () => {
    for (const [status, outcome] of [
      [404, 'gone'],
      [410, 'gone'],
      [201, 'accepted'],
      [200, 'accepted'],
      [400, 'failed'],
      [413, 'failed'],
      [429, 'failed'],
      [500, 'failed'],
    ] as const) {
      const { sender, target } = await setup(status);
      expect(await sender.send(target, 'x'), String(status)).toBe(outcome);
    }
  });

  it('logs and reports a failure when the network or the subscription keys are bad', async () => {
    const down = await setup('throw');
    expect(await down.sender.send(down.target, 'x')).toBe('failed');
    expect(down.errors).toEqual(['push delivery failed: network down']);

    const broken = await setup();
    expect(await broken.sender.send({ ...broken.target, p256dh: 'AAAA' }, 'x')).toBe('failed');
    expect(broken.requests).toEqual([]);
    expect(broken.errors).toHaveLength(1);
  });

  it('sends a message too large for one record as a failure', async () => {
    const { sender, target, errors } = await setup();
    expect(await sender.send(target, 'x'.repeat(5000))).toBe('failed');
    expect(errors[0]).toContain('too large');
  });
});

describe('buildPushMessage', () => {
  it('keeps what the service worker shows and cuts long texts so it always fits', () => {
    const message = JSON.parse(
      buildPushMessage('T'.repeat(500), 'B'.repeat(5000), {
        imageUrl: 'https://image.tmdb.org/p.jpg',
        url: '/seasons/4',
        tag: 'season-4-releases_today',
        priority: 'high',
      }),
    );
    expect(message.title).toHaveLength(120);
    expect(message.body).toHaveLength(600);
    expect(message).toMatchObject({
      image: 'https://image.tmdb.org/p.jpg',
      url: '/seasons/4',
      tag: 'season-4-releases_today',
    });
    expect(Object.keys(message).sort()).toEqual(['body', 'image', 'tag', 'title', 'url']);
    expect(Object.keys(JSON.parse(buildPushMessage('T', 'B')))).toEqual(['title', 'body']);
  });

  it('keeps at most two buttons that write to an API path and cuts their labels', () => {
    const action = (path: string) => ({ action: 'publish' as const, title: 'P'.repeat(100), path });
    const message = JSON.parse(
      buildPushMessage('T', 'B', {
        actions: [
          action('https://evil.example/api/movies/1'),
          action('/movies/1'),
          action('/api/movies/1'),
          action('/api/seasons/2'),
          action('/api/books/3'),
        ],
      }),
    );
    expect(message.actions).toEqual([
      { action: 'publish', title: `${'P'.repeat(39)}…`, path: '/api/movies/1' },
      { action: 'publish', title: `${'P'.repeat(39)}…`, path: '/api/seasons/2' },
    ]);
    expect(Object.keys(JSON.parse(buildPushMessage('T', 'B', { actions: [] })))).toEqual([
      'title',
      'body',
    ]);
  });

  it('even the worst case stays under the record size', () => {
    const text = buildPushMessage('é'.repeat(500), 'é'.repeat(5000), {
      imageUrl: `https://x/${'a'.repeat(480)}`,
      url: `/${'é'.repeat(480)}`,
      tag: 'é'.repeat(500),
      actions: [1, 2].map((n) => ({
        action: 'publish' as const,
        title: 'é'.repeat(100),
        path: `/api/${'a'.repeat(190)}${n}`,
      })),
    });
    expect(JSON.parse(text).actions).toHaveLength(2);
    expect(new TextEncoder().encode(text).length).toBeLessThanOrEqual(4096 - 17);
    expect(encodeBase64Url(new TextEncoder().encode(text)).length).toBeGreaterThan(0);
  });
});

describe('describeUserAgent', () => {
  it('names the browser and the system', () => {
    expect(
      describeUserAgent(
        'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/130.0.0.0 Mobile Safari/537.36',
      ),
    ).toBe('Chrome on Android');
    expect(
      describeUserAgent('Mozilla/5.0 (X11; Linux x86_64; rv:132.0) Gecko/20100101 Firefox/132.0'),
    ).toBe('Firefox on Linux');
    expect(
      describeUserAgent(
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130 Safari/537.36 Edg/130',
      ),
    ).toBe('Edge on Windows');
    expect(describeUserAgent(null)).toBe('Unknown device');
    expect(describeUserAgent('curl/8')).toBe('Unknown device');
  });
});
