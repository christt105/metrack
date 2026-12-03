import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

type Listener = (event: unknown) => void;

interface FakeClient {
  url: string;
  focus: ReturnType<typeof vi.fn>;
  navigate?: ReturnType<typeof vi.fn>;
}

function loadWorker(windows: FakeClient[] = []) {
  const listeners = new Map<string, Listener>();
  const shown: { title: string; options: Record<string, unknown> }[] = [];
  const opened: string[] = [];
  const scope = {
    location: { origin: 'https://metrack.example' },
    addEventListener: (type: string, listener: Listener) => void listeners.set(type, listener),
    registration: {
      showNotification: async (title: string, options: Record<string, unknown>) => {
        shown.push({ title, options });
      },
    },
    clients: {
      matchAll: async () => windows,
      openWindow: async (href: string) => void opened.push(href),
      claim: async () => undefined,
    },
    skipWaiting: async () => undefined,
  };
  const source = readFileSync(join(process.cwd(), 'public/sw.js'), 'utf8');
  new Function('self', 'caches', 'fetch', source)(scope, {}, vi.fn());
  const run = async (type: string, event: Record<string, unknown>) => {
    const waits: Promise<unknown>[] = [];
    listeners.get(type)!({ ...event, waitUntil: (work: Promise<unknown>) => waits.push(work) });
    await Promise.all(waits);
  };
  return { run, shown, opened };
}

const pushOf = (message: unknown) => ({ data: { json: () => message } });
const click = (url?: string) => ({
  notification: { close: vi.fn(), data: url === undefined ? undefined : { url } },
});

describe('service worker push', () => {
  it('shows the title, body, image, tag and app icon, and keeps the address for the click', async () => {
    const { run, shown } = loadWorker();
    await run(
      'push',
      pushOf({
        title: 'Lupin, season 2',
        body: 'Premieres tomorrow',
        image: 'https://image.tmdb.org/p.jpg',
        tag: 'season-4-releases_tomorrow',
        url: '/seasons/4',
      }),
    );
    expect(shown).toEqual([
      {
        title: 'Lupin, season 2',
        options: {
          body: 'Premieres tomorrow',
          icon: '/icon-192.png',
          badge: '/icon-192.png',
          image: 'https://image.tmdb.org/p.jpg',
          tag: 'season-4-releases_tomorrow',
          data: { url: '/seasons/4' },
        },
      },
    ]);
  });

  it('still shows something for an empty or unreadable push', async () => {
    const { run, shown } = loadWorker();
    await run('push', {});
    await run('push', {
      data: {
        json: () => {
          throw new Error('not json');
        },
      },
    });
    expect(shown.map((n) => n.title)).toEqual(['metrack', 'metrack']);
    expect(shown[0]!.options).toEqual({
      body: '',
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      data: { url: '/' },
    });
  });
});

describe('service worker notification click', () => {
  it('focuses an open app window and navigates it to the title', async () => {
    const navigate = vi.fn().mockResolvedValue(undefined);
    const focus = vi.fn();
    const client: FakeClient = { url: 'https://metrack.example/settings', focus, navigate };
    focus.mockResolvedValue(client);
    const { run, opened } = loadWorker([
      { url: 'https://other.example/', focus: vi.fn(), navigate: vi.fn() },
      client,
    ]);
    const event = click('/seasons/4');
    await run('notificationclick', event);
    expect(event.notification.close).toHaveBeenCalled();
    expect(focus).toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith('https://metrack.example/seasons/4');
    expect(opened).toEqual([]);
  });

  it('opens a new window when the app is not open', async () => {
    const { run, opened } = loadWorker([
      { url: 'https://other.example/', focus: vi.fn(), navigate: vi.fn() },
    ]);
    await run('notificationclick', click('/movies/9'));
    expect(opened).toEqual(['https://metrack.example/movies/9']);
  });

  it('opens a new window when the open one cannot be navigated', async () => {
    const client: FakeClient = {
      url: 'https://metrack.example/',
      focus: vi.fn().mockResolvedValue(undefined),
      navigate: vi.fn().mockRejectedValue(new Error('uncontrolled')),
    };
    const { run, opened } = loadWorker([client]);
    await run('notificationclick', click('/movies/9'));
    expect(opened).toEqual(['https://metrack.example/movies/9']);
  });

  it('goes to the start page without an address and never leaves the app origin', async () => {
    const { run, opened } = loadWorker();
    await run('notificationclick', click());
    await run('notificationclick', click('https://evil.example/phish'));
    expect(opened).toEqual(['https://metrack.example/']);
  });
});
