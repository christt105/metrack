import { beforeEach, describe, expect, it } from 'vitest';
import type { User } from '@metrack/domain';
import { siteAssetVersion } from '@metrack/site';
import type { Authenticator } from '../src/auth/Authenticator.js';
import {
  emptyMovie,
  emptySeason,
  emptySeries,
  emptyVideogame,
} from '../src/media/emptyEntities.js';
import { SqliteSteamLibraryRepository } from '../src/storage/sqlite/SqliteSteamLibraryRepository.js';
import { SqliteUserRepository } from '../src/storage/sqlite/SqliteUserRepository.js';
import { AsyncUserScope } from '../src/users/AsyncUserScope.js';
import { EMPTY_PAGE } from './support/EMPTY_PAGE.js';
import { createTestApi, type TestApi } from './support/createTestApi.js';
import { pathFetch } from './support/pathFetch.js';
import { solidImage } from './support/sampleImages.js';

const OWNER: User = { id: 1, name: 'Owner', email: null, role: 'owner' };
const FRIEND: User = { id: 2, name: 'Friend', email: null, role: 'trusted' };
const TMDB_COVER = 'https://image.tmdb.org/t/p/original/dune.jpg';

const byHeader: Authenticator = {
  userFor: async (headers) =>
    [OWNER, FRIEND].find((u) => u.id === Number(headers.get('x-test-user'))),
};

let api: TestApi;
let scope: AsyncUserScope;

beforeEach(async () => {
  scope = new AsyncUserScope();
  api = await createTestApi(pathFetch({}).fetch, { scope, authenticator: byHeader });
  await new SqliteUserRepository(api.db).create({ name: FRIEND.name, email: null });
  api.db.prepare("UPDATE user SET role = 'trusted' WHERE id = 2").run();
});

const as = (user: User) => ({
  get: (url: string) =>
    api.app.inject({ method: 'GET', url, headers: { 'x-test-user': String(user.id) } }),
  patch: (url: string, payload: object) =>
    api.app.inject({
      method: 'PATCH',
      url,
      payload,
      headers: { 'x-test-user': String(user.id) },
    }),
});
const owner = as(OWNER);
const friend = as(FRIEND);
const visitor = (url: string) => api.app.inject({ method: 'GET', url });

async function publish(user: User, handle: string): Promise<void> {
  const response = await as(user).patch('/api/settings/public-page', { handle, enabled: true });
  expect(response.statusCode).toBe(200);
}

async function addMovie(user: User, fields: Record<string, unknown>): Promise<number> {
  const movie = await scope.run(user.id, () =>
    api.movies.create({ ...emptyMovie(), ...fields } as ReturnType<typeof emptyMovie>),
  );
  return movie.id;
}

describe('the public page settings', () => {
  it('start off, without a handle', async () => {
    expect((await owner.get('/api/settings')).json().publicPage).toEqual(EMPTY_PAGE);
  });

  it('turn on with a handle, stored in lowercase', async () => {
    const response = await owner.patch('/api/settings/public-page', {
      handle: 'Christian',
      enabled: true,
    });
    expect(response.json()).toEqual({ ...EMPTY_PAGE, handle: 'christian', enabled: true });
    expect((await owner.get('/api/settings')).json().publicPage).toEqual({
      ...EMPTY_PAGE,
      handle: 'christian',
      enabled: true,
    });
  });

  it('refuse to turn on without a handle', async () => {
    const response = await owner.patch('/api/settings/public-page', { enabled: true });
    expect(response.statusCode).toBe(400);
    expect(response.json().code).toBe('handle_required');
  });

  it('refuse to clear the handle while on', async () => {
    await publish(OWNER, 'christian');
    const response = await owner.patch('/api/settings/public-page', { handle: null });
    expect(response.json().code).toBe('handle_required');
    const off = await owner.patch('/api/settings/public-page', { handle: null, enabled: false });
    expect(off.json()).toEqual(EMPTY_PAGE);
  });

  it.each(['ab', 'Bad_Name', 'with space', 'admin', 'a'.repeat(31)])(
    'refuse the handle %s',
    async (handle) => {
      const response = await owner.patch('/api/settings/public-page', { handle });
      expect(response.statusCode).toBe(400);
      expect(response.json().code).toBe('invalid_handle');
    },
  );

  it('refuse a handle another user has, whatever the case', async () => {
    await publish(OWNER, 'christian');
    const response = await friend.patch('/api/settings/public-page', { handle: 'CHRISTIAN' });
    expect(response.statusCode).toBe(409);
    expect(response.json().code).toBe('handle_taken');
    expect((await friend.get('/api/settings')).json().publicPage.handle).toBeNull();
  });

  it('let the owner of a handle change it and keep their other settings', async () => {
    await publish(OWNER, 'christian');
    await publish(OWNER, 'christian');
    const renamed = await owner.patch('/api/settings/public-page', { handle: 'chris' });
    expect(renamed.json()).toEqual({ ...EMPTY_PAGE, handle: 'chris', enabled: true });
    expect((await visitor('/u/christian/')).statusCode).toBe(404);
    expect((await visitor('/u/chris/')).statusCode).toBe(200);
  });

  it('survive saving the other settings', async () => {
    await publish(OWNER, 'christian');
    await api.app.inject({
      method: 'PATCH',
      url: '/api/users/1/settings',
      payload: { mirrorLinkPrefix: 'topic' },
      headers: { 'x-test-user': '1' },
    });
    expect((await owner.get('/api/settings')).json().publicPage.enabled).toBe(true);
  });

  it('are not reachable with an API token or without signing in', async () => {
    const response = await visitor('/api/settings/public-page');
    expect(response.statusCode).toBe(404);
    const patched = await api.app.inject({
      method: 'PATCH',
      url: '/api/settings/public-page',
      payload: { handle: 'abc' },
    });
    expect(patched.statusCode).toBe(401);
  });
});

describe('the public routes', () => {
  it('answer the same 404 for a missing user, a page that is off and no handle', async () => {
    await owner.patch('/api/settings/public-page', { handle: 'christian' });
    const off = await visitor('/u/christian/');
    const missing = await visitor('/u/nobody/');
    expect(off.statusCode).toBe(404);
    expect(missing.statusCode).toBe(404);
    expect(off.body).toBe(missing.body);
    expect(off.headers['x-robots-tag']).toBe('noindex');
    for (const path of ['feed.xml', 'movie/1', 'images/' + 'a'.repeat(64)]) {
      const a = await visitor(`/u/christian/${path}`);
      const b = await visitor(`/u/nobody/${path}`);
      expect([a.statusCode, b.statusCode]).toEqual([404, 404]);
      expect(a.body).toBe(b.body);
    }
  });

  it('serve the home without signing in, with noindex in header and page', async () => {
    await publish(OWNER, 'christian');
    await addMovie(OWNER, { title: 'Dune', status: 'completed', finishedAt: '2026-03-05' });
    const response = await visitor('/u/christian/');
    expect(response.statusCode).toBe(200);
    expect(response.headers['content-type']).toContain('text/html');
    expect(response.headers['x-robots-tag']).toBe('noindex');
    expect(response.body).toContain('<meta name="robots" content="noindex">');
    expect(response.body).toContain('Dune');
    expect((await visitor('/u/Christian')).statusCode).toBe(200);
  });

  it('serve the site files with noindex and nothing else under assets', async () => {
    const css = await visitor('/u/assets/site.css');
    expect(css.statusCode).toBe(200);
    expect(css.headers['content-type']).toContain('text/css');
    expect(css.headers['x-robots-tag']).toBe('noindex');
    const font = await visitor('/u/assets/fonts/host-grotesk-latin.woff2');
    expect(font.statusCode).toBe(200);
    expect(font.rawPayload.byteLength).toBeGreaterThan(10000);
    expect((await visitor('/u/assets/missing.js')).statusCode).toBe(404);
  });

  it('keep a shared file for a year only when its version is the current one', async () => {
    const version = siteAssetVersion('site.css');
    const current = await visitor(`/u/assets/site.css?v=${version}`);
    expect(current.statusCode).toBe(200);
    expect(current.headers['cache-control']).toBe('public, max-age=31536000, immutable');
    for (const path of ['/u/assets/site.css', '/u/assets/site.css?v=0000000000']) {
      const other = await visitor(path);
      expect(other.statusCode).toBe(200);
      expect(other.headers['cache-control']).toBe('public, max-age=3600');
    }
    expect((await visitor(`/u/assets/missing.js?v=${version}`)).statusCode).toBe(404);
  });

  it('link every shared file of the home page and the stylesheet with its version', async () => {
    await publish(OWNER, 'christian');
    const home = (await visitor('/u/christian/')).body;
    const css = (await visitor(`/u/assets/site.css?v=${siteAssetVersion('site.css')}`)).body;
    const linked = [...home.matchAll(/\/u\/assets\/[^"'\s)]+/g)].map((match) => match[0]);
    const fonts = [...css.matchAll(/url\('(fonts\/[^']+)'\)/g)].map((match) => match[1] ?? '');
    expect(linked.length).toBeGreaterThan(0);
    expect(fonts).toHaveLength(2);
    for (const reference of [...linked, ...fonts]) {
      const [name, query] = reference.replace('/u/assets/', '').split('?');
      expect(query).toBe(`v=${siteAssetVersion(name ?? '')}`);
      expect((await visitor(`/u/assets/${name}?${query}`)).headers['cache-control']).toContain(
        'immutable',
      );
    }
  });

  it('keep every /api route closed', async () => {
    await publish(OWNER, 'christian');
    expect((await visitor('/api/media')).statusCode).toBe(401);
    expect((await visitor('/api/settings')).statusCode).toBe(401);
  });

  it('send noindex with unknown paths below /u', async () => {
    const response = await visitor('/u/christian/a/b/c/d');
    expect(response.statusCode).toBe(404);
    expect(response.headers['x-robots-tag']).toBe('noindex');
  });

  it('show detail pages by id, and 404 for anything else', async () => {
    await publish(OWNER, 'christian');
    const id = await addMovie(OWNER, {
      title: 'Dune',
      status: 'completed',
      finishedAt: '2026-03-05',
      rating: 6,
      cover: TMDB_COVER,
      review: 'Muy **buena**',
    });
    const page = await visitor(`/u/christian/movie/${id}`);
    expect(page.statusCode).toBe(200);
    expect(page.body).toContain('<strong>buena</strong>');
    expect(page.body).toContain('Increíble');
    expect(page.body).not.toContain('giscus');
    expect((await visitor(`/u/christian/movie/${id + 1}`)).statusCode).toBe(404);
    expect((await visitor(`/u/christian/film/${id}`)).statusCode).toBe(404);
    expect((await visitor('/u/christian/movie/abc')).statusCode).toBe(404);
  });

  it('show a series with its seasons', async () => {
    await publish(OWNER, 'christian');
    const { seriesId, seasonId } = await scope.run(OWNER.id, async () => {
      const show = await api.series.create({ ...emptySeries(), title: 'Lupin' });
      const part = await api.seasons.create({
        ...emptySeason(),
        seriesId: show.id,
        number: 1,
        status: 'completed',
        finishedAt: '2026-01-10',
      });
      return { seriesId: show.id, seasonId: part.id };
    });
    const page = await visitor(`/u/christian/series/${seriesId}`);
    expect(page.body).toContain(`/u/christian/season/${seasonId}`);
    expect((await visitor(`/u/christian/season/${seasonId}`)).body).toContain(
      `/u/christian/series/${seriesId}`,
    );
  });

  it('never show an item pending review, on the home, the feed or its own page', async () => {
    await publish(OWNER, 'christian');
    await addMovie(OWNER, { title: 'Visible', status: 'completed', finishedAt: '2026-03-05' });
    const hidden = await addMovie(OWNER, {
      title: 'Secret viewing',
      status: 'completed',
      finishedAt: '2026-04-01',
      pendingReview: true,
    });
    const home = await visitor('/u/christian/');
    const feed = await visitor('/u/christian/feed.xml');
    expect(home.body).toContain('Visible');
    expect(home.body).not.toContain('Secret viewing');
    expect(feed.body).not.toContain('Secret viewing');
    expect((await visitor(`/u/christian/movie/${hidden}`)).statusCode).toBe(404);
  });

  it('never show another user’s items', async () => {
    await publish(OWNER, 'christian');
    await publish(FRIEND, 'friend');
    const mine = await addMovie(OWNER, { title: 'Mine', status: 'in_progress' });
    const theirs = await addMovie(FRIEND, {
      title: 'Theirs',
      status: 'completed',
      finishedAt: '2026-02-02',
    });
    expect(mine).not.toBe(theirs);
    const home = await visitor('/u/christian/');
    expect(home.body).toContain('Mine');
    const index = await visitor('/u/christian/index.json');
    expect(index.body).toContain('Mine');
    expect(index.body).not.toContain('Theirs');
    expect(home.body).not.toContain('Theirs');
    const feed = await visitor('/u/christian/feed.xml');
    expect(feed.body).not.toContain('Theirs');
    expect((await visitor('/u/friend/')).body).not.toContain('Mine');
    const crossed = await visitor(`/u/friend/movie/${mine}`);
    expect(crossed.statusCode).toBe(404);
    expect((await visitor(`/u/friend/movie/${theirs}`)).body).toContain('Theirs');
  });

  it('serve a feed of finished items, newest first, with stable guids and confirmed reviews', async () => {
    await publish(OWNER, 'christian');
    const old = await addMovie(OWNER, {
      title: 'Old',
      status: 'completed',
      finishedAt: '2026-01-01',
    });
    const recent = await addMovie(OWNER, {
      title: 'Recent',
      status: 'completed',
      finishedAt: '2026-05-01',
      review: 'Reseña confirmada',
      cover: TMDB_COVER,
    });
    await addMovie(OWNER, { title: 'Pending', status: 'in_progress' });
    const response = await api.app.inject({
      method: 'GET',
      url: '/u/christian/feed.xml',
      headers: { host: 'metrack.example', 'x-forwarded-proto': 'https' },
    });
    expect(response.statusCode).toBe(200);
    expect(response.headers['content-type']).toContain('application/rss+xml');
    expect(response.headers['x-robots-tag']).toBe('noindex');
    const titles = [...response.body.matchAll(/<item>\s*<title>(.*?)<\/title>/g)].map((m) => m[1]);
    expect(titles).toEqual(['Recent', 'Old']);
    expect(response.body).toContain(
      `<guid isPermaLink="false">metrack:christian:movie:${recent}:2026-05-01</guid>`,
    );
    expect(response.body).toContain(
      `<guid isPermaLink="false">metrack:christian:movie:${old}:2026-01-01</guid>`,
    );
    expect(response.body).toContain(
      `<link>https://metrack.example/u/christian/movie/${recent}</link>`,
    );
    expect(response.body).toContain('Reseña confirmada');
    expect(response.body).toContain('/t/p/w342/dune.jpg');
  });

  it('links the feed to PUBLIC_URL when configured, whatever the visitor used', async () => {
    await api.app.close();
    api = await createTestApi(pathFetch({}).fetch, {
      scope,
      authenticator: byHeader,
      publicUrl: 'https://public.example/',
    });
    await publish(OWNER, 'christian');
    const id = await addMovie(OWNER, {
      title: 'Recent',
      status: 'completed',
      finishedAt: '2026-05-01',
    });
    const response = await api.app.inject({
      method: 'GET',
      url: '/u/christian/feed.xml',
      headers: { host: 'metrack.example', 'x-forwarded-proto': 'https' },
    });
    expect(response.body).toContain(`<link>https://public.example/u/christian/movie/${id}</link>`);
    expect(response.body).not.toContain('metrack.example');
  });
});

describe('the address the public pages link to', () => {
  const feed = (headers: Record<string, string>) =>
    api.app.inject({ method: 'GET', url: '/u/christian/feed.xml', headers });

  it.each([
    [true, 'https://evil.example'],
    [false, 'http://evil.example'],
  ])(
    'with trustForwardedHeaders=%s links the feed to the right origin',
    async (trust, forwardedHost) => {
      await api.app.close();
      api = await createTestApi(pathFetch({}).fetch, {
        scope,
        authenticator: byHeader,
        trustForwardedHeaders: trust,
      });
      await publish(OWNER, 'christian');
      const id = await addMovie(OWNER, {
        title: 'Recent',
        status: 'completed',
        finishedAt: '2026-05-01',
      });
      const plain = await feed({ host: 'metrack.example' });
      const forged = await feed({
        host: 'metrack.example',
        'x-forwarded-host': new URL(forwardedHost).host,
        'x-forwarded-proto': 'https',
      });
      const link = (body: string) =>
        /<item>\s*<title>.*?<\/title>\s*<link>(.*?)<\/link>/.exec(body)![1];
      if (trust) {
        expect(link(forged.body)).toBe(
          `https://${new URL(forwardedHost).host}/u/christian/movie/${id}`,
        );
      } else {
        expect(link(forged.body)).toBe(link(plain.body));
        expect(forged.body).not.toContain(new URL(forwardedHost).host);
      }
    },
  );
});

describe('the language of the public pages', () => {
  const setLanguage = async (language: 'en' | 'es' | null) =>
    expect((await owner.patch('/api/settings', { language })).statusCode).toBe(200);

  beforeEach(async () => {
    await publish(OWNER, 'christian');
    await addMovie(OWNER, {
      title: 'Dune',
      status: 'completed',
      finishedAt: '2026-03-05',
      rating: 7,
    });
  });

  it('is Spanish while the owner has not chosen one', async () => {
    for (const path of ['/u/christian/', '/u/christian/stats', '/u/christian/movie/1']) {
      const body = (await visitor(path)).body;
      expect(body).toContain('<html lang="es">');
      expect(body).not.toContain('Library');
    }
  });

  it('is the owner language on every page, whatever the visitor asks for', async () => {
    await setLanguage('en');
    const asked = { 'accept-language': 'es-ES' };
    for (const path of ['/u/christian/', '/u/christian/stats', '/u/christian/collage']) {
      const response = await api.app.inject({ method: 'GET', url: path, headers: asked });
      expect(response.body, path).toContain('<html lang="en">');
    }
    const home = await visitor('/u/christian/');
    expect(home.body).toContain('Mar 5, 2026');
    expect(home.body).toContain('Masterpiece');
    const detail = await visitor('/u/christian/movie/1');
    expect(detail.body).toContain('<html lang="en">');
    expect(detail.body).toContain('Mar 5, 2026');
    expect((await visitor('/u/christian/feed.xml')).body).toContain('<language>en</language>');
    expect((await visitor('/u/christian/feed.xml')).body).toContain('Rating: 7 (Masterpiece)');
  });

  it('follows the owner when they change it back and forth', async () => {
    await setLanguage('en');
    expect((await visitor('/u/christian/')).body).toContain('<html lang="en"');
    await setLanguage('es');
    expect((await visitor('/u/christian/')).body).toContain('5 mar 2026');
    await setLanguage('en');
    await setLanguage(null);
    expect((await visitor('/u/christian/')).body).toContain('<html lang="es"');
  });
});

describe('the public images', () => {
  const uploadAs = async (userId: number, shade: number) =>
    api.store.upload(
      new Uint8Array(await solidImage(30, 45, 'png', { r: shade, g: 40, b: 90 })),
      userId,
    );
  async function upload(user: User): Promise<string> {
    return (await uploadAs(user.id, 7)).ref.slice('/api/images/'.length);
  }

  it('show an owner’s cover and a review image to anyone, only on their enabled page', async () => {
    await publish(OWNER, 'christian');
    const cover = await upload(OWNER);
    const embedded = await uploadAs(OWNER.id, 8);
    const embeddedHash = embedded.ref.slice('/api/images/'.length);
    await addMovie(OWNER, {
      title: 'Dune',
      status: 'completed',
      finishedAt: '2026-03-05',
      cover: `/api/images/${cover}`,
      review: `Mira\n\n![foto](${embedded.ref})`,
    });
    const home = await visitor('/u/christian/');
    expect(home.body).toContain(`/u/christian/images/${cover}`);
    const image = await visitor(`/u/christian/images/${cover}`);
    expect(image.statusCode).toBe(200);
    expect(image.headers['content-type']).toBe('image/webp');
    expect(image.headers['x-robots-tag']).toBe('noindex');
    expect(image.headers['cache-control']).toBe('public, max-age=31536000, immutable');
    expect(home.headers['etag']).toBeUndefined();
    expect((await visitor(`/u/christian/images/${embeddedHash}`)).statusCode).toBe(200);
    expect((await visitor(`/api/images/${cover}`)).statusCode).toBe(401);
  });

  it('serve the variant of a width and refuse an unknown width', async () => {
    await publish(OWNER, 'christian');
    const image = await uploadAs(OWNER.id, 11);
    await addMovie(OWNER, { title: 'Dune', cover: image.ref });
    const path = `/u/christian/images/${image.hash}`;
    const original = await visitor(`${path}?w=342`);
    expect(original.headers['content-type']).toBe('image/webp');
    expect(original.rawPayload.equals(Buffer.from(await api.store.read(image)))).toBe(true);
    expect(original.headers['cache-control']).toBe('public, max-age=3600');
    await api.store.writeVariant(image, 342, Buffer.from('variant'));
    const variant = await visitor(`${path}?w=342`);
    expect(variant.body).toBe('variant');
    expect(variant.headers['cache-control']).toBe('public, max-age=31536000, immutable');
    expect((await visitor(`${path}?w=100`)).statusCode).toBe(404);
  });

  it('keep other images private: unpublished, pending or another user’s', async () => {
    await publish(OWNER, 'christian');
    await publish(FRIEND, 'friend');
    const unused = await upload(OWNER);
    const pendingCover = (await uploadAs(OWNER.id, 9)).ref;
    await addMovie(OWNER, { title: 'Hidden', pendingReview: true, cover: pendingCover });
    const friendsCover = (await uploadAs(FRIEND.id, 10)).ref;
    await addMovie(FRIEND, { title: 'Theirs', cover: friendsCover });
    expect((await visitor(`/u/christian/images/${unused}`)).statusCode).toBe(404);
    expect(
      (await visitor(`/u/christian/images/${pendingCover.slice('/api/images/'.length)}`))
        .statusCode,
    ).toBe(404);
    const theirHash = friendsCover.slice('/api/images/'.length);
    expect((await visitor(`/u/christian/images/${theirHash}`)).statusCode).toBe(404);
    expect((await visitor(`/u/friend/images/${theirHash}`)).statusCode).toBe(200);
  });

  it('leave out an image another user owns that a review or the about text embeds', async () => {
    await publish(OWNER, 'christian');
    const friendsPrivate = await uploadAs(FRIEND.id, 12);
    const friendsHash = friendsPrivate.ref.slice('/api/images/'.length);
    const ownEmbedded = await uploadAs(OWNER.id, 13);
    const ownHash = ownEmbedded.ref.slice('/api/images/'.length);
    await addMovie(OWNER, {
      title: 'Dune',
      status: 'completed',
      finishedAt: '2026-03-05',
      review: `![a](${friendsPrivate.ref}) ![b](${ownEmbedded.ref})`,
    });
    expect(
      (await owner.patch('/api/settings/public-page', { about: `![c](${friendsPrivate.ref})` }))
        .statusCode,
    ).toBe(200);
    expect((await visitor(`/u/christian/images/${ownHash}`)).statusCode).toBe(200);
    expect((await visitor(`/u/christian/images/${friendsHash}`)).statusCode).toBe(404);
  });

  it('stop being served when the page is switched off', async () => {
    await publish(OWNER, 'christian');
    const cover = await upload(OWNER);
    await addMovie(OWNER, { title: 'Dune', cover: `/api/images/${cover}` });
    expect((await visitor(`/u/christian/images/${cover}`)).statusCode).toBe(200);
    await owner.patch('/api/settings/public-page', { enabled: false });
    expect((await visitor(`/u/christian/images/${cover}`)).statusCode).toBe(404);
  });
});

describe('the public page profile', () => {
  const GISCUS = {
    repo: 'ana/site',
    repoId: 'R_1',
    category: 'Announcements',
    categoryId: 'DIC_1',
  };

  it('stores the texts, trims them and clears them with null or an empty string', async () => {
    await publish(OWNER, 'christian');
    const saved = await owner.patch('/api/settings/public-page', {
      intro: '  Mi sitio ',
      description: 'Lo que veo',
      about: '## Sobre mí',
    });
    expect(saved.json()).toMatchObject({
      intro: 'Mi sitio',
      description: 'Lo que veo',
      about: '## Sobre mí',
      handle: 'christian',
      enabled: true,
    });
    const cleared = await owner.patch('/api/settings/public-page', { intro: '', about: null });
    expect(cleared.json()).toMatchObject({ intro: null, description: 'Lo que veo', about: null });
  });

  it('refuse texts that are too long', async () => {
    const response = await owner.patch('/api/settings/public-page', { intro: 'x'.repeat(101) });
    expect(response.statusCode).toBe(400);
    expect(response.json().code).toBe('invalid_public_page');
  });

  it('show the intro, the description and the default avatar on the home', async () => {
    await publish(OWNER, 'christian');
    await owner.patch('/api/settings/public-page', {
      intro: 'Mi sitio',
      description: 'Lo que veo',
    });
    const home = (await visitor('/u/christian/')).body;
    expect(home).toContain('<h1 class="profile-name">Mi sitio</h1>');
    expect(home).toContain('<p class="profile-bio">Lo que veo</p>');
    expect(home).toMatch(/src="\/u\/assets\/default-avatar\.svg\?v=[0-9a-f]{10}"/);
    expect((await visitor('/u/assets/default-avatar.svg')).statusCode).toBe(200);
    const poster = await visitor('/u/assets/default-poster.svg');
    expect(poster.statusCode).toBe(200);
    expect(poster.headers['content-type']).toBe('image/svg+xml');
    expect((await visitor('/u/assets/default-poster.webp')).statusCode).toBe(404);
  });

  it('keeps the about page and its menu entry out until there is a text', async () => {
    await publish(OWNER, 'christian');
    expect((await visitor('/u/christian/about/')).statusCode).toBe(404);
    expect((await visitor('/u/christian/')).body).not.toContain('Acerca de');
    await owner.patch('/api/settings/public-page', { about: 'Un **texto**' });
    const about = await visitor('/u/christian/about/');
    expect(about.statusCode).toBe(200);
    expect(about.body).toContain('<strong>texto</strong>');
    expect((await visitor('/u/christian/')).body).toContain('href="/u/christian/about/"');
    expect((await visitor('/u/nobody/about/')).statusCode).toBe(404);
  });

  it('serve the stats, the collage and the index only on an enabled page', async () => {
    await publish(OWNER, 'christian');
    await addMovie(OWNER, { title: 'Dune', status: 'completed', finishedAt: '2026-03-05' });
    expect((await visitor('/u/christian/stats/')).body).toContain('Estadísticas');
    expect((await visitor('/u/christian/collage')).body).toContain('collage-grid');
    const index = await visitor('/u/christian/index.json');
    expect(index.headers['content-type']).toContain('application/json');
    expect(JSON.parse(index.body)).toHaveLength(1);
    await owner.patch('/api/settings/public-page', { enabled: false });
    for (const path of ['stats/', 'collage/', 'index.json']) {
      expect((await visitor(`/u/christian/${path}`)).statusCode).toBe(404);
    }
  });

  it('place the Steam hours of a game in progress in the years its snapshots rose in', async () => {
    await publish(OWNER, 'christian');
    await addMovie(OWNER, { title: 'Dune', status: 'completed', finishedAt: '2026-03-05' });
    const game = await scope.run(OWNER.id, () =>
      api.videogames.create({ ...emptyVideogame(), title: 'Long Game', status: 'in_progress' }),
    );
    const library = new SqliteSteamLibraryRepository(api.db);
    const update = {
      videogameId: game.id,
      lastPlayedAt: null,
      entry: true,
      snapshot: true,
      day: false,
    };
    await library.apply(OWNER.id, [{ ...update, minutes: 300 }], '2025-12-20T03:00:00.000Z');
    await library.apply(OWNER.id, [{ ...update, minutes: 900 }], '2026-05-20T03:00:00.000Z');
    const html = (await visitor('/u/christian/stats/')).body;
    expect(html.slice(0, html.indexOf('data-stats-year="2026"'))).toContain('15,0 h');
    expect(html.slice(html.indexOf('data-stats-year="2026"'))).toContain('10,0 h');
  });

  it('leaves pending items out of the index', async () => {
    await publish(OWNER, 'christian');
    await addMovie(OWNER, { title: 'Visible', status: 'completed', finishedAt: '2026-03-05' });
    await addMovie(OWNER, {
      title: 'Secret viewing',
      status: 'completed',
      finishedAt: '2026-04-01',
      pendingReview: true,
    });
    const index = (await visitor('/u/christian/index.json')).body;
    expect(index).toContain('Visible');
    expect(index).not.toContain('Secret viewing');
    expect((await visitor('/u/christian/stats/')).body).not.toContain('Secret viewing');
  });

  it('keep comments off until all four giscus values are set, then use them on item pages', async () => {
    await publish(OWNER, 'christian');
    const id = await addMovie(OWNER, {
      title: 'Dune',
      status: 'completed',
      finishedAt: '2026-03-05',
    });
    expect((await visitor(`/u/christian/movie/${id}`)).body).not.toContain('giscus');
    const partial = await owner.patch('/api/settings/public-page', {
      giscus: { ...GISCUS, categoryId: '' },
    });
    expect(partial.statusCode).toBe(400);
    expect(partial.json().code).toBe('invalid_giscus');
    const badRepo = await owner.patch('/api/settings/public-page', {
      giscus: { ...GISCUS, repo: 'not a repo' },
    });
    expect(badRepo.json().code).toBe('invalid_giscus');
    expect(
      (await owner.patch('/api/settings/public-page', { giscus: GISCUS })).json().giscus,
    ).toEqual(GISCUS);
    const page = (await visitor(`/u/christian/movie/${id}`)).body;
    expect(page).toContain('data-repo="ana/site"');
    expect((await visitor('/u/christian/')).body).not.toContain('giscus');
    await owner.patch('/api/settings/public-page', { giscus: null });
    expect((await visitor(`/u/christian/movie/${id}`)).body).not.toContain('giscus');
  });

  describe('avatar', () => {
    const upload = async (userId: number, shade: number) =>
      api.store.upload(
        new Uint8Array(await solidImage(30, 30, 'png', { r: shade, g: 40, b: 90 })),
        userId,
      );

    it('is served to anyone while it is the avatar, and only then', async () => {
      await publish(OWNER, 'christian');
      const image = await upload(OWNER.id, 20);
      const hash = image.ref.slice('/api/images/'.length);
      expect((await visitor(`/u/christian/images/${hash}`)).statusCode).toBe(404);
      const saved = await owner.patch('/api/settings/public-page', { avatar: image.ref });
      expect(saved.json().avatar).toBe(image.ref);
      expect((await visitor('/u/christian/')).body).toContain(
        `src="/u/christian/images/${hash}?w=342"`,
      );
      expect((await visitor(`/u/christian/images/${hash}`)).statusCode).toBe(200);
      expect((await visitor(`/u/friend/images/${hash}`)).statusCode).toBe(404);
      await owner.patch('/api/settings/public-page', { avatar: null });
      expect((await visitor(`/u/christian/images/${hash}`)).statusCode).toBe(404);
    });

    it('must be an image the user can read', async () => {
      const theirs = await upload(OWNER.id, 21);
      for (const avatar of ['https://example.org/a.png', `/api/images/${'a'.repeat(64)}`]) {
        const response = await friend.patch('/api/settings/public-page', { avatar });
        expect(response.statusCode).toBe(400);
        expect(response.json().code).toBe('invalid_avatar');
      }
      const stolen = await friend.patch('/api/settings/public-page', { avatar: theirs.ref });
      expect(stolen.json().code).toBe('invalid_avatar');
    });

    it('does not block saving the text when the stored avatar is no longer readable', async () => {
      const image = await upload(OWNER.id, 23);
      await owner.patch('/api/settings/public-page', { avatar: image.ref });
      await api.store.delete(image.hash);
      const kept = await owner.patch('/api/settings/public-page', {
        avatar: image.ref,
        intro: 'hello',
      });
      expect(kept.statusCode).toBe(200);
      expect(kept.json().intro).toBe('hello');
    });

    it('is not shown on a page that is off', async () => {
      await publish(OWNER, 'christian');
      const image = await upload(OWNER.id, 22);
      await owner.patch('/api/settings/public-page', { avatar: image.ref, enabled: false });
      const hash = image.ref.slice('/api/images/'.length);
      expect((await visitor(`/u/christian/images/${hash}`)).statusCode).toBe(404);
    });
  });
});
