const CACHE = 'metrack-shell-v1';
const SHELL = '/index.html';
const PASS_THROUGH = ['/api', '/u', '/privacy'];

self.addEventListener('install', (event) => {
  event.waitUntil(precache().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (
    PASS_THROUGH.some((prefix) => url.pathname === prefix || url.pathname.startsWith(prefix + '/'))
  )
    return;
  if (request.mode === 'navigate') {
    event.respondWith(navigate(request));
  } else if (url.pathname.startsWith('/assets/')) {
    event.respondWith(assetFirst(request));
  }
});

function assetsOf(html) {
  return [...new Set(html.match(/\/assets\/[^"'\s)]+/g) ?? [])];
}

async function pruneAssets(cache, html) {
  const current = new Set(assetsOf(html));
  const keys = await cache.keys();
  await Promise.all(
    keys
      .filter((key) => {
        const path = new URL(key.url).pathname;
        return path.startsWith('/assets/') && !path.endsWith('.woff2') && !current.has(path);
      })
      .map((key) => cache.delete(key)),
  );
}

async function precache() {
  const cache = await caches.open(CACHE);
  const response = await fetch(SHELL, { cache: 'reload' });
  if (!response.ok) throw new Error('shell unavailable');
  const html = await response.clone().text();
  await cache.put(SHELL, response);
  const assets = assetsOf(html);
  await Promise.all(
    assets.map(async (path) => {
      const asset = await fetch(path);
      if (asset.ok) await cache.put(path, asset);
    }),
  );
}

async function navigate(request) {
  try {
    const response = await fetch(request);
    if (response.ok && (response.headers.get('content-type') ?? '').includes('text/html')) {
      const cache = await caches.open(CACHE);
      const html = await response.clone().text();
      await cache.put(SHELL, response.clone());
      await pruneAssets(cache, html);
    }
    return response;
  } catch (error) {
    const cached = await caches.match(SHELL);
    if (cached) return cached;
    throw error;
  }
}

async function assetFirst(request) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok && !(response.headers.get('content-type') ?? '').includes('text/html')) {
    await cache.put(request, response.clone());
  }
  return response;
}

function readMessage(event) {
  try {
    const message = event.data ? event.data.json() : {};
    return message && typeof message === 'object' ? message : {};
  } catch {
    return {};
  }
}

function readActions(actions) {
  if (!Array.isArray(actions)) return [];
  return actions.filter(
    (entry) =>
      entry &&
      typeof entry.action === 'string' &&
      typeof entry.title === 'string' &&
      typeof entry.path === 'string' &&
      entry.path.startsWith('/api/'),
  );
}

self.addEventListener('push', (event) => {
  const message = readMessage(event);
  const options = {
    body: typeof message.body === 'string' ? message.body : '',
    icon: '/icon-192.png',
    badge: '/badge.png',
    data: { url: typeof message.url === 'string' ? message.url : '/' },
  };
  if (typeof message.image === 'string') options.image = message.image;
  if (typeof message.tag === 'string') options.tag = message.tag;
  const actions = readActions(message.actions);
  if (actions.length > 0) {
    options.actions = actions.map(({ action, title }) => ({ action, title }));
    options.data.actions = Object.fromEntries(actions.map(({ action, path }) => [action, path]));
  }
  const title = typeof message.title === 'string' && message.title ? message.title : 'metrack';
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url ?? '/', self.location.origin);
  if (target.origin !== self.location.origin) return;
  const path = event.action ? event.notification.data?.actions?.[event.action] : undefined;
  if (event.action === 'publish' && typeof path === 'string') {
    event.waitUntil(publishWithoutReview(path, target.href));
  } else {
    event.waitUntil(openApp(target.href));
  }
});

async function publishWithoutReview(path, href) {
  const address = new URL(path, self.location.origin);
  if (address.origin !== self.location.origin || !address.pathname.startsWith('/api/')) {
    return openApp(href);
  }
  try {
    const response = await fetch(address.href, {
      method: 'PATCH',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ pendingReview: false }),
    });
    if (!response.ok) return openApp(href);
  } catch {
    return openApp(href);
  }
}

async function openApp(href) {
  const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  const own = windows.find((client) => new URL(client.url).origin === self.location.origin);
  if (own) {
    const focused = await own.focus();
    const client = focused ?? own;
    if (typeof client.navigate === 'function') {
      try {
        await client.navigate(href);
        return;
      } catch {
        return self.clients.openWindow(href);
      }
    }
    return;
  }
  return self.clients.openWindow(href);
}
