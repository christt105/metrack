import { readFileSync } from 'node:fs';
import type { Miniflare } from 'miniflare';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { hashSecret } from '../src/auth/hashSecret.js';
import { CloudClient } from '../src/connector/CloudClient.js';
import { PublicPreviewRefresh } from '../src/connector/PublicPreviewRefresh.js';
import { fetchPreviewArtwork } from '../src/site/fetchPreviewArtwork.js';
import { PREVIEW_STYLE_VERSION } from '../src/site/hashPreviewRecipe.js';
import { PreviewRenderer } from '../src/site/PreviewRenderer.js';
import type { PreviewRenderJob } from '../src/site/PreviewRenderJob.js';
import { createWorkerHandler } from '../src/worker/createWorkerHandler.js';
import type { WorkerEnv } from '../src/worker/WorkerEnv.js';
import { applyD1Migrations } from './support/d1Migrations.js';
import { localMiniflare } from './support/localMiniflare.js';
import { solidImage } from './support/sampleImages.js';

const ROOT = 'https://worker.example';
const CANONICAL = 'https://public.example';
const PAGE = '/u/test/';
const CARD = '/u/test/preview.png';
const CONNECTOR = '/api/connector/public-previews';
const TOKEN = 'mt_preview-connector-for-tests';
const WRITE_TOKEN = 'mt_preview-personal-for-tests';
const AUTH = { authorization: `Bearer ${TOKEN}` };
const CRAWLERS = [
  'WhatsApp/2.24.20.79 A',
  'TelegramBot (like TwitterBot)',
  'Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)',
  'Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)',
  'Twitterbot/1.0',
  'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
];

let miniflare: Miniflare;
let db: Awaited<ReturnType<Miniflare['getD1Database']>>;
let env: WorkerEnv;
const edge = vi.fn();
const worker = createWorkerHandler(edge);
const request = (path: string, init?: RequestInit): Promise<Response> =>
  Promise.resolve(worker.fetch(new Request(ROOT + path, init), env, {} as never));

beforeAll(async () => {
  miniflare = localMiniflare({ d1: 'metrack-previews', r2: true });
  db = await miniflare.getD1Database('DB');
  await applyD1Migrations(db);
  await db.batch([
    db.prepare(readFileSync(new URL('../d1/seed/test-data.sql', import.meta.url), 'utf8')),
    db
      .prepare('UPDATE user_setting SET public_intro = ?, public_about = ? WHERE user_id = 1')
      .bind('Ana & Cris', '# Hola\n\n**Películas** y [series](https://example.test/)'),
    db.prepare(
      "INSERT INTO user (id,name,created_at,role,handle) VALUES (2,'Hidden','2026-01-01','normal','hidden')",
    ),
    ...(
      [
        [TOKEN, 'connector'],
        [WRITE_TOKEN, 'write'],
      ] as const
    ).map(([secret, scope]) =>
      db
        .prepare(
          'INSERT INTO api_token (user_id,name,secret_hash,scope,created_at) VALUES (1,?,?,?,?)',
        )
        .bind(scope, hashSecret(secret), scope, '2026-01-01'),
    ),
  ]);
  env = {
    DB: db,
    IMAGES: await miniflare.getR2Bucket('IMAGES'),
    PUBLIC_URL: CANONICAL,
  } as unknown as WorkerEnv;
});

afterAll(async () => {
  await miniflare?.dispose();
});

describe('account sharing on the Worker', () => {
  it('serves canonical metadata with the configured origin across profile pages and crawlers', async () => {
    for (const [index, agent] of CRAWLERS.entries()) {
      const suffix = ['', 'stats', 'collage', 'about', '', 'stats/'][index];
      const canonical = `${CANONICAL}${PAGE}${suffix?.replace(/\/$/, '') ?? ''}${suffix ? '/' : ''}`;
      const response = await request(PAGE + suffix, {
        headers: { 'User-Agent': agent, 'X-Forwarded-Host': 'other.example' },
      });
      const html = await response.text();
      expect(response.status).toBe(200);
      expect(html).toContain('<meta property="og:title" content="Ana &amp; Cris · Media Tracker">');
      expect(html).toContain('<meta property="og:description" content="Hola Películas y series">');
      expect(html).toContain(`<meta property="og:url" content="${canonical}">`);
      expect(html).toContain(`<link rel="canonical" href="${canonical}">`);
      expect(html).toContain(
        `<meta property="og:image" content="${CANONICAL}${CARD}?v=generic-2">`,
      );
      expect(html).toContain('<meta property="og:image:width" content="1200">');
      expect(html).toContain('<meta property="og:image:height" content="630">');
      expect(html).toContain(
        '<meta property="og:image:alt" content="Tarjeta de Media Tracker de Ana &amp; Cris">',
      );
      expect(html).toContain('<meta name="twitter:card" content="summary_large_image">');
      expect(html).not.toContain('other.example');

      const missing = await request(CARD, { headers: { 'User-Agent': agent } });
      expect(missing.status).toBe(200);
      expect(missing.headers.get('cache-control')).toBe('no-store');
      expect(await sharp(Buffer.from(await missing.arrayBuffer())).metadata()).toMatchObject({
        format: 'png',
        width: 1200,
        height: 630,
      });
    }
  });

  it('renders only via the connector, serves the R2 bytes, and never gives out a stale or private card', async () => {
    expect((await request(CONNECTOR)).status).toBe(403);
    expect(
      (
        await request(CONNECTOR, {
          headers: { authorization: `Bearer ${WRITE_TOKEN}` },
        })
      ).status,
    ).toBe(403);
    expect(await (await request(CONNECTOR, { headers: AUTH })).json()).toEqual(['test']);
    expect((await request(`${CONNECTOR}/hidden`, { headers: AUTH })).status).toBe(404);

    expect(await (await request(`${CONNECTOR}/test`, { headers: AUTH })).json()).toBeNull();
    const job = (await (
      await request(`${CONNECTOR}/test?style=${PREVIEW_STYLE_VERSION}`, { headers: AUTH })
    ).json()) as PreviewRenderJob;
    expect(job.preview).toMatchObject({
      name: 'Ana & Cris',
      handle: 'test',
      banner: null,
      avatar: null,
    });
    expect(job.replaces).toBeNull();

    const pendingPage = await request(PAGE);
    expect(await pendingPage.text()).toContain(`${CARD}?v=generic-2`);
    const pendingPageTag = pendingPage.headers.get('etag')!;

    const font = new PreviewRenderer();
    const render = vi.fn(font.render.bind(font));
    const cloud = new CloudClient(ROOT, TOKEN, (input, init) =>
      request(new URL(String(input)).pathname + new URL(String(input)).search, init),
    );
    const logger = { info: vi.fn(), error: vi.fn() };
    const refresh = new PublicPreviewRefresh(cloud, { render }, ROOT, logger);
    await refresh.run();
    expect(logger.error).not.toHaveBeenCalled();
    expect(render).toHaveBeenCalledOnce();
    await refresh.run();
    expect(render).toHaveBeenCalledOnce();

    const publishedPage = await request(PAGE, { headers: { 'if-none-match': pendingPageTag } });
    expect(publishedPage.status).toBe(200);
    const firstVersion = (await publishedPage.text()).match(/preview\.png\?v=([a-f0-9]+)"/)?.[1];
    expect(firstVersion).toMatch(/^[a-f0-9]+$/);
    expect(
      (await request(PAGE, { headers: { 'if-none-match': publishedPage.headers.get('etag')! } }))
        .status,
    ).toBe(304);
    const output = (await render.mock.results[0]!.value) as Buffer;
    await Promise.all(
      CRAWLERS.map(async (agent) => {
        const returned = await request(`${CARD}?v=${firstVersion}`, {
          headers: { 'User-Agent': agent },
        });
        expect(returned.status).toBe(200);
        expect(returned.headers.get('content-type')).toBe('image/png');
        expect(Buffer.from(await returned.arrayBuffer())).toEqual(output);
      }),
    );
    const card = await request(CARD);
    const etag = card.headers.get('etag')!;
    expect(etag).toMatch(/^"[^"]+"$/);
    expect(card.headers.get('cache-control')).toBe('public, max-age=0, must-revalidate');
    expect((await request(CARD, { headers: { 'if-none-match': etag } })).status).toBe(304);
    expect((await request(CARD, { method: 'HEAD' })).headers.get('content-length')).toBe(
      String(output.length),
    );
    expect(edge).not.toHaveBeenCalled();

    const publish = (query: string, body: Uint8Array<ArrayBuffer>) =>
      request(`${CONNECTOR}/test?style=${PREVIEW_STYLE_VERSION}&${query}`, {
        method: 'PUT',
        headers: { ...AUTH, 'Content-Type': 'image/png' },
        body,
      });
    expect((await publish(`digest=${job.digest}`, new Uint8Array(output))).status).toBe(409);
    expect(
      (await publish(`digest=${job.digest}`, new Uint8Array(await solidImage(30, 30)))).status,
    ).toBe(400);

    await db.batch([
      db.prepare(
        "UPDATE user_setting SET public_intro = NULL, public_about = NULL, public_description = NULL, language = 'en' WHERE user_id = 1",
      ),
      db.prepare('UPDATE user SET content_version = content_version + 1 WHERE id = 1'),
    ]);
    const home = await (await request(PAGE)).text();
    expect(home).toContain('<meta property="og:title" content="@test · Media Tracker">');
    expect(home).toContain("@test's movies, series and games on Media Tracker.");
    expect(home).toContain(`${CARD}?v=generic-2`);
    expect(
      (await request(CARD, { headers: { 'if-none-match': etag } })).headers.get('cache-control'),
    ).toBe('no-store');

    await refresh.run();
    expect(logger.error).not.toHaveBeenCalled();
    expect(render).toHaveBeenCalledTimes(2);
    const updatedPage = await (await request(PAGE)).text();
    const latestVersion = updatedPage.match(/preview\.png\?v=([a-f0-9]+)"/)?.[1];
    expect(latestVersion).toMatch(/^[a-f0-9]+$/);
    expect(latestVersion).not.toBe(firstVersion);
    const latest = await request(`${CARD}?v=${latestVersion}`);
    const older = await request(`${CARD}?v=${firstVersion}`);
    expect(latest.headers.get('etag')).not.toBe(etag);
    expect(older.headers.get('etag')).toBe(latest.headers.get('etag'));
    expect(Buffer.from(await older.arrayBuffer())).toEqual(Buffer.from(await latest.arrayBuffer()));
    expect((await publish(`digest=${job.digest}`, new Uint8Array(output))).status).toBe(409);

    await db.prepare('UPDATE user_setting SET public_page = 0 WHERE user_id = 1').run();
    const hidden = await request(CARD, { headers: { 'if-none-match': etag } });
    expect(hidden.status).toBe(404);
    expect(hidden.headers.get('cache-control')).toBe('no-store');
    expect((await request(PAGE)).status).toBe(404);
    expect((await request('/u/unknown/preview.png')).status).toBe(404);
    expect(await (await request(CONNECTOR, { headers: AUTH })).json()).toEqual([]);
  }, 15_000);
});

describe('preview artwork on the connector', () => {
  it('does not fetch untrusted links and refuses redirects on allowed artwork', async () => {
    const bytes = new Uint8Array(await solidImage(20, 20));
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockImplementation(
        async () => new Response(bytes, { headers: { 'content-type': 'image/png' } }),
      );
    for (const url of [
      'http://127.0.0.1/image',
      '//image.tmdb.org/image',
      'https://image.tmdb.org@127.0.0.1/image',
      '/api/images/private',
    ]) {
      expect(await fetchPreviewArtwork(url, ROOT, fetch)).toBeNull();
    }
    expect(fetch).not.toHaveBeenCalled();
    expect(
      await fetchPreviewArtwork('https://image.tmdb.org/t/p/w342/poster.jpg', ROOT, fetch),
    ).toEqual(bytes);
    expect(fetch).toHaveBeenCalledWith(
      new URL('https://image.tmdb.org/t/p/w342/poster.jpg'),
      expect.objectContaining({ redirect: 'error' }),
    );
  });
});
