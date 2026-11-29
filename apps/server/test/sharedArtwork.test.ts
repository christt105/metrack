import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { User } from '@metrack/domain';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { ArtworkService } from '../src/artwork/ArtworkService.js';
import { MetrackImageProvider } from '../src/artwork/MetrackImageProvider.js';
import { DiskImageBlobStore } from '../src/images/DiskImageBlobStore.js';
import { imageRef } from '../src/images/imageRef.js';
import { ImageStore } from '../src/images/ImageStore.js';
import { SharpImageEncoder } from '../src/images/SharpImageEncoder.js';
import type { StoredImage } from '../src/images/StoredImage.js';
import { emptyBook, emptyMovie, emptySeason, emptySeries } from '../src/media/emptyEntities.js';
import type { MediaEditor } from '../src/media/MediaEditor.js';
import type { Repositories } from '../src/storage/repositories/Repositories.js';
import type { SeriesRepository } from '../src/storage/repositories/SeriesRepository.js';
import { FixedUserScope } from '../src/users/FixedUserScope.js';
import { AccountExporter } from '../src/account/AccountExporter.js';
import { createBackends } from './support/backends.js';
import { OWNER_SCOPE } from './support/ownerScope.js';
import type { StorageHarness } from './support/StorageHarness.js';
import { readZip } from './support/readZip.js';
import { solidImage } from './support/sampleImages.js';
import { testUrlGuard } from './support/testUrlGuard.js';

const backends = createBackends();

afterAll(async () => {
  for (const backend of backends) await backend.dispose();
});

const SHARED = 'aa'.repeat(32);
const OTHER = 'bb'.repeat(32);
const TMDB = 'https://image.tmdb.org/t/p/original/poster.jpg';

const image = (hash: string): StoredImage => ({
  hash,
  ref: imageRef(hash),
  extension: 'webp',
  mimeType: 'image/webp',
  width: 600,
  height: 900,
  byteSize: 1000,
  sourceUrl: null,
  createdAt: '2026-01-01T00:00:00.000Z',
});

const asUser = (id: number, role: User['role'] = 'normal'): User => ({
  id,
  name: `User ${id}`,
  email: null,
  role,
});

describe.each(backends)('$name: artwork shared between users', (backend) => {
  let harness: StorageHarness;
  let owner: Repositories;
  let uploader: Repositories;
  let viewer: Repositories;
  let uploaderId: number;
  let viewerId: number;
  let movieId: number;
  let store: ImageStore;

  beforeEach(async () => {
    harness = await backend.open();
    owner = harness.repositories(OWNER_SCOPE);
    uploaderId = (await owner.users.create({ name: 'Uploader', email: null })).id;
    viewerId = (await owner.users.create({ name: 'Viewer', email: null })).id;
    uploader = harness.repositories(new FixedUserScope(uploaderId));
    viewer = harness.repositories(new FixedUserScope(viewerId));
    movieId = (await uploader.movies.create({ ...emptyMovie(), tmdbId: 1, title: 'M' })).id;
    await viewer.movies.create({ ...emptyMovie(), tmdbId: 1, title: 'M' });
    await owner.images.insert(image(SHARED));
    await owner.images.addOwner(SHARED, uploaderId, '2026-01-01');
    await uploader.movies.override(movieId, { cover: imageRef(SHARED) });
    store = new ImageStore(
      owner.images,
      new DiskImageBlobStore(join(mkdtempSync(join(tmpdir(), 'metrack-shared-')), 'images')),
      fetch,
      () => new Date('2026-11-29T12:00:00Z'),
      { encoder: new SharpImageEncoder(), urlGuard: testUrlGuard },
    );
  });

  const hashes = async (kind: string, id: number, userId: number, table = 'movie') =>
    (await owner.images.usedByOthers(table, kind, id, userId)).map((i) => i.hash);

  it('offers an image another user keeps as the cover of the same title', async () => {
    expect(await hashes('cover', movieId, viewerId)).toEqual([SHARED]);
    expect(await hashes('cover', movieId, 1)).toEqual([SHARED]);
  });

  it('does not offer the image to the user who owns it or for another title or kind', async () => {
    const second = await uploader.movies.create({ ...emptyMovie(), tmdbId: 2, title: 'N' });
    expect(await hashes('cover', movieId, uploaderId)).toEqual([]);
    expect(await hashes('banner', movieId, viewerId)).toEqual([]);
    expect(await hashes('cover', second.id, viewerId)).toEqual([]);
    expect(await hashes('cover', movieId, viewerId, 'series')).toEqual([]);
  });

  it('offers each image once however many users keep it', async () => {
    await owner.movies.create({ ...emptyMovie(), tmdbId: 1, title: 'M' });
    await owner.movies.override(movieId, { cover: imageRef(SHARED) });
    expect(await hashes('cover', movieId, viewerId)).toEqual([SHARED]);
    expect(await hashes('cover', movieId, 1)).toEqual([SHARED]);
  });

  it('never offers provider URLs and counts only the other users choices', async () => {
    await owner.movies.create({ ...emptyMovie(), tmdbId: 1, title: 'M' });
    await owner.movies.override(movieId, { cover: TMDB });
    await viewer.movies.override(movieId, { banner: imageRef(OTHER) });
    expect(await hashes('cover', movieId, 1)).toEqual([SHARED]);
    expect(await hashes('cover', movieId, viewerId)).toEqual([SHARED]);
    await uploader.movies.override(movieId, { cover: TMDB });
    expect(await hashes('cover', movieId, viewerId)).toEqual([]);
  });

  it('covers every media type and kind with image columns', async () => {
    const series = await uploader.series.create({ ...emptySeries(), tmdbId: 5, title: 'S' });
    const season = await uploader.seasons.create({ ...emptySeason(), seriesId: series.id });
    const book = await uploader.books.create({ ...emptyBook(), title: 'B' });
    await uploader.series.override(series.id, { banner: imageRef(SHARED) });
    await uploader.seasons.override(season.id, { cover: imageRef(SHARED) });
    await uploader.books.override(book.id, { cover: imageRef(SHARED) });
    expect(await hashes('banner', series.id, viewerId, 'series')).toEqual([SHARED]);
    expect(await hashes('cover', season.id, viewerId, 'season')).toEqual([SHARED]);
    expect(await hashes('cover', book.id, viewerId, 'book')).toEqual([SHARED]);
  });

  it('lets a user view an image another user keeps for a title they also track', async () => {
    expect(await store.canRead(SHARED, asUser(viewerId))).toBe(false);
    expect(await store.canView(SHARED, asUser(viewerId))).toBe(true);
    await owner.images.insert(image(OTHER));
    await owner.images.addOwner(OTHER, uploaderId, '2026-01-01');
    expect(await store.canView(OTHER, asUser(viewerId))).toBe(false);
    const stranger = await owner.users.create({ name: 'Stranger', email: null });
    expect(await store.canView(SHARED, asUser(stranger.id))).toBe(false);
  });

  it('keeps showing a chosen image to its chooser after the uploader switches away', async () => {
    await viewer.movies.override(movieId, { cover: imageRef(SHARED) });
    await uploader.movies.override(movieId, { cover: TMDB });
    expect(await store.canView(SHARED, asUser(viewerId))).toBe(true);
    expect(await store.canView(SHARED, asUser(1, 'normal'))).toBe(false);
    expect(await hashes('cover', movieId, viewerId)).toEqual([]);
  });

  it('does not offer images nobody owns, such as provider copies', async () => {
    await owner.images.insert(image(OTHER));
    await owner.movies.create({ ...emptyMovie(), tmdbId: 1, title: 'M' });
    await owner.movies.override(movieId, { cover: imageRef(OTHER) });
    expect(await hashes('cover', movieId, viewerId)).toEqual([SHARED]);
  });

  it('keeps offering nothing once the uploader is erased but the image survives', async () => {
    await viewer.movies.override(movieId, { cover: imageRef(SHARED) });
    await owner.accounts.erase(uploaderId);
    expect(await hashes('cover', movieId, 1)).toEqual([]);
    expect(await store.canView(SHARED, asUser(viewerId))).toBe(true);
  });

  it('packs into the export of a user the shared images their titles use and no others', async () => {
    const used = await store.upload(
      await solidImage(40, 30, 'webp', { r: 1, g: 2, b: 3 }),
      uploaderId,
    );
    const unused = await store.upload(
      await solidImage(40, 30, 'webp', { r: 9, g: 8, b: 7 }),
      uploaderId,
    );
    await viewer.movies.override(movieId, { cover: used.ref });
    const exporter = new AccountExporter({ ...viewer, images: store });

    const archive = await exporter.build(viewerId);
    const data = JSON.parse(readZip(archive.bytes).get('data.json')!.toString('utf8'));
    expect(data.images.map((entry: { hash: string }) => entry.hash)).toEqual([used.hash]);
    expect(data.images[0]).toMatchObject({ owned: false, file: `images/${used.hash}.webp` });
    const files = [...readZip(archive.bytes).keys()].filter((name) => name.startsWith('images/'));
    expect(files).toEqual([`images/${used.hash}.webp`]);
    expect(files.some((name) => name.includes(unused.hash))).toBe(false);

    const own = JSON.parse(
      readZip((await new AccountExporter({ ...uploader, images: store }).build(uploaderId)).bytes)
        .get('data.json')!
        .toString('utf8'),
    );
    expect(own.images.map((entry: { owned: boolean }) => entry.owned)).toEqual([true, true, true]);
  });

  describe('through the artwork service', () => {
    const chosen: { kind: string; ref: string }[] = [];

    function service(): ArtworkService {
      chosen.length = 0;
      const editor = {
        require: () => Promise.resolve({ id: movieId, ...emptyMovie() }),
        kind: () => ({ type: 'movie', imageKinds: ['cover', 'banner'] }),
        setImage: (_c: string, _i: number, kind: string, ref: string) => {
          chosen.push({ kind, ref });
          return Promise.resolve({});
        },
      } as unknown as MediaEditor;
      return new ArtworkService(
        editor,
        {} as SeriesRepository,
        [new MetrackImageProvider(store)],
        store,
      );
    }

    it('lists the candidates with the stored size, anonymously', async () => {
      const result = await service().candidates('movies', movieId, 'cover', asUser(viewerId));
      expect(result.candidates).toEqual([
        {
          provider: 'metrack',
          url: imageRef(SHARED),
          thumbUrl: imageRef(SHARED),
          width: 600,
          height: 900,
          score: null,
          language: null,
        },
      ]);
      expect(
        (await service().candidates('movies', movieId, 'cover', asUser(uploaderId))).candidates,
      ).toEqual([]);
    });

    it('lets a normal user choose it without becoming an owner or paying quota', async () => {
      const before = await store.usage(viewerId);
      await service().choose('movies', movieId, 'cover', imageRef(SHARED), asUser(viewerId));
      expect(chosen).toEqual([{ kind: 'cover', ref: imageRef(SHARED) }]);
      expect(await owner.images.ownerIds(SHARED)).toEqual([uploaderId]);
      expect(await store.usage(viewerId)).toEqual(before);
    });

    it('still refuses an image nobody else uses for that title and kind', async () => {
      await owner.images.insert(image(OTHER));
      await owner.images.addOwner(OTHER, uploaderId, '2026-01-01');
      await expect(
        service().choose('movies', movieId, 'cover', imageRef(OTHER), asUser(viewerId)),
      ).rejects.toMatchObject({ code: 'trusted_only' });
      await expect(
        service().choose('movies', movieId, 'banner', imageRef(SHARED), asUser(viewerId)),
      ).rejects.toMatchObject({ code: 'trusted_only' });
      await expect(
        service().choose('movies', movieId, 'cover', imageRef(OTHER), asUser(viewerId, 'trusted')),
      ).rejects.toMatchObject({ code: 'image_not_found' });
      expect(chosen).toEqual([]);
    });
  });

  it('keeps an image another user still uses after its uploader is erased', async () => {
    await viewer.movies.override(movieId, { cover: imageRef(SHARED) });
    const owned = await owner.accounts.erase(uploaderId);
    expect(owned).toEqual([SHARED]);
    expect(await store.removeUnused(owned)).toEqual([]);
    expect(await owner.images.get(SHARED)).toBeDefined();
    expect((await viewer.movies.get(movieId))?.cover).toBe(imageRef(SHARED));
    expect(await owner.images.ownerIds(SHARED)).toEqual([]);

    await viewer.movies.override(movieId, { cover: null });
    expect(await store.removeUnused(owned)).toEqual([SHARED]);
  });
});
