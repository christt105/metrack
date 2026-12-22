import { beforeEach, describe, expect, it } from 'vitest';
import { AvatarService } from '../src/avatars/AvatarService.js';
import { APP_CONTENT_SECURITY_POLICY } from '../src/api/appContentSecurityPolicy.js';
import { PUBLIC_CONTENT_SECURITY_POLICY } from '../src/api/publicContentSecurityPolicy.js';
import type { User } from '@metrack/domain';
import type { Authenticator } from '../src/auth/Authenticator.js';
import { WebpValidatingEncoder } from '../src/images/WebpValidatingEncoder.js';
import { fetchPreviewArtwork } from '../src/site/fetchPreviewArtwork.js';
import { AsyncUserScope } from '../src/users/AsyncUserScope.js';
import { SqliteUserRepository } from '../src/storage/sqlite/SqliteUserRepository.js';
import { createTestApi, type TestApi } from './support/createTestApi.js';
import { pathFetch } from './support/pathFetch.js';
import { solidImage } from './support/sampleImages.js';

const TVDB_URL = 'https://artworks.thetvdb.com/banners/v4/actor/1/photo/a.jpg';
const SGDB_URL = 'https://cdn2.steamgriddb.com/icon/abc.png';
const IGDB_URL = 'https://images.igdb.com/igdb/image/upload/t_720p/k.jpg';

const OWNER: User = { id: 1, name: 'Owner', email: null, role: 'owner' };
const NORMAL: User = { id: 2, name: 'Normal', email: null, role: 'normal' };

const byHeader: Authenticator = {
  userFor: async (headers) =>
    [OWNER, NORMAL].find((u) => u.id === Number(headers.get('x-test-user'))),
};

let api: TestApi;

async function start(client = false): Promise<void> {
  const routes = {
    [TVDB_URL]: await solidImage(300, 450, 'jpeg'),
    [SGDB_URL]: await solidImage(256, 256, 'png'),
    [IGDB_URL]: await solidImage(200, 300, 'jpeg'),
  };
  api = await createTestApi(pathFetch(routes).fetch, {
    authenticator: byHeader,
    scope: new AsyncUserScope(),
    ...(client
      ? {
          images: {
            encoder: new WebpValidatingEncoder({ maxDimension: 1920, maxBytes: 5 * 1024 * 1024 }),
            encodedBy: 'client',
          },
        }
      : {}),
  });
  await new SqliteUserRepository(api.db).create({ name: NORMAL.name, email: null });
}

const setAvatar = (avatar: string | null, user = NORMAL) =>
  api.app.inject({
    method: 'PATCH',
    url: '/api/settings/public-page',
    payload: { avatar },
    headers: { 'x-test-user': String(user.id) },
  });

describe('an avatar taken from a provider', () => {
  beforeEach(() => start());

  it.each([TVDB_URL, SGDB_URL])('is copied on the home server: %s', async (url) => {
    const response = await setAvatar(url);
    expect(response.statusCode).toBe(200);
    expect(response.json().avatar).toMatch(/^\/api\/images\/[0-9a-f]{64}$/);
    expect((await api.store.usage(NORMAL.id)).usedBytes).toBe(0);
    expect(await api.store.orphans()).toEqual([]);
  });

  it('stays linked and archived when it is from IGDB', async () => {
    const response = await setAvatar(IGDB_URL);
    expect(response.json().avatar).toBe(IGDB_URL);
    expect(await api.store.findBySourceUrl(IGDB_URL)).toBeDefined();
    expect(await api.store.orphans()).toEqual([]);
  });

  it('is kept when it has not changed, without downloading it again', async () => {
    await setAvatar(IGDB_URL);
    api.db
      .prepare('UPDATE user_setting SET public_avatar = ?')
      .run('https://cdn2.steamgriddb.com/gone.png');
    const response = await setAvatar('https://cdn2.steamgriddb.com/gone.png');
    expect(response.statusCode).toBe(200);
  });

  it('answers 502 when the image cannot be downloaded', async () => {
    const response = await setAvatar('https://artworks.thetvdb.com/missing.jpg');
    expect(response.statusCode).toBe(502);
    expect(response.json().code).toBe('image_download_failed');
  });

  it.each([
    'http://artworks.thetvdb.com/a.jpg',
    'https://artworks.thetvdb.com.evil.test/a.jpg',
    'https://evilartworks.thetvdb.com/a.jpg',
    'https://thetvdb.com/a.jpg',
    'https://sub.images.igdb.com/a.jpg',
    'https://www.steamgriddb.com/a.png',
    'https://images.igdb.com@evil.test/a.jpg',
    'https://user@images.igdb.com/a.jpg',
    'https://images.igdb.com:8443/a.jpg',
    'https://image.tmdb.org/t/p/original/a.jpg',
    'https://example.com/a.jpg',
    '//images.igdb.com/a.jpg',
    '/api/images/nothing',
  ])('refuses %s', async (url) => {
    const response = await setAvatar(url);
    expect(response.statusCode).toBe(400);
    expect(response.json().code).toBe('invalid_avatar');
  });

  it("refuses another user's own image", async () => {
    const image = await api.store.upload(await solidImage(20, 20), OWNER.id);
    const response = await setAvatar(image.ref);
    expect(response.json().code).toBe('invalid_avatar');
  });

  it('still refuses an upload from a normal user', async () => {
    const response = await api.app.inject({
      method: 'POST',
      url: '/api/images',
      payload: await solidImage(20, 20),
      headers: { 'x-test-user': String(NORMAL.id), 'content-type': 'image/png' },
    });
    expect(response.statusCode).toBe(403);
  });
});

describe('an avatar on a server that cannot re-encode images', () => {
  beforeEach(() => start(true));

  it.each([TVDB_URL, SGDB_URL, IGDB_URL])('stays linked: %s', async (url) => {
    const response = await setAvatar(url);
    expect(response.statusCode).toBe(200);
    expect(response.json().avatar).toBe(url);
  });
});

describe('the avatar candidates route', () => {
  beforeEach(() => start());

  const get = (query: string, headers: Record<string, string> = { 'x-test-user': '2' }) =>
    api.app.inject({ method: 'GET', url: `/api/avatar-candidates${query}`, headers });

  it('answers any signed-in user, with nothing when no provider is configured', async () => {
    const response = await get('?type=movie&id=603');
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ candidates: [], failures: [] });
  });

  it.each(['', '?type=book&id=1', '?type=movie&id=0', '?type=movie&id=x', '?type=movie'])(
    'refuses the query "%s"',
    async (query) => {
      expect((await get(query)).statusCode).toBe(400);
    },
  );

  it('needs a session', async () => {
    expect((await get('?type=movie&id=1', {})).statusCode).toBe(401);
  });

  it('is not offered by any provider without keys', async () => {
    expect(await new AvatarService([]).candidates({ type: 'movie', externalId: 1 })).toEqual({
      candidates: [],
      failures: [],
    });
  });
});

describe('where a provider avatar is drawn', () => {
  it.each(['artworks.thetvdb.com', 'images.igdb.com', 'steamgriddb.com'])(
    'is allowed by the app and public content security policies: %s',
    (host) => {
      for (const policy of [APP_CONTENT_SECURITY_POLICY, PUBLIC_CONTENT_SECURITY_POLICY]) {
        const images = policy.split('; ').find((directive) => directive.startsWith('img-src'));
        expect(images).toContain(host);
      }
    },
  );

  it.each([TVDB_URL, SGDB_URL, IGDB_URL])('is loaded for the preview card: %s', async (url) => {
    const fetched = await fetchPreviewArtwork(
      url,
      null,
      async () =>
        new Response(new Uint8Array([1, 2, 3]), { headers: { 'content-type': 'image/png' } }),
    );
    expect(fetched).toHaveLength(3);
  });
});
