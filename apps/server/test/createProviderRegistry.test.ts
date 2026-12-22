import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, onTestFinished } from 'vitest';
import { IgdbImageProvider } from '../src/artwork/IgdbImageProvider.js';
import { SteamGridDbImageProvider } from '../src/artwork/SteamGridDbImageProvider.js';
import { createImageStore } from '../src/images/createImageStore.js';
import { createProviderRegistry } from '../src/providers/createProviderRegistry.js';
import { IgdbClient } from '../src/providers/igdb/IgdbClient.js';
import { SteamGridDbClient } from '../src/providers/steamgriddb/SteamGridDbClient.js';
import { createSqliteRepositories } from '../src/storage/sqlite/createSqliteRepositories.js';
import { IgdbGameProvider } from '../src/titles/IgdbGameProvider.js';
import { fakeFetch } from './support/fakeFetch.js';
import { openTestDatabase } from './support/openTestDatabase.js';
import { OWNER_SCOPE } from './support/ownerScope.js';

describe('createProviderRegistry', () => {
  it.each([
    {
      label: 'with TMDB credentials',
      apiKey: 'test-key',
      tmdbProvider: 'tmdb',
      imageNames: ['tmdb', 'steam', 'steamgriddb', 'igdb', 'openlibrary', 'metrack'],
    },
    {
      label: 'without TMDB credentials',
      apiKey: undefined,
      tmdbProvider: undefined,
      imageNames: ['steam', 'steamgriddb', 'igdb', 'openlibrary', 'metrack'],
    },
  ])('registers providers $label', ({ apiKey, tmdbProvider, imageNames }) => {
    const db = openTestDatabase();
    const dir = mkdtempSync(join(tmpdir(), 'metrack-provider-registry-'));
    onTestFinished(() => {
      db.close();
      rmSync(dir, { recursive: true, force: true });
    });
    const repositories = createSqliteRepositories(db, OWNER_SCOPE);
    const { fetch } = fakeFetch({});
    const imageStore = createImageStore(db, dir, fetch);
    const steamGridDb = new SteamGridDbClient(fetch, 'test-token');
    const igdb = new IgdbClient(fetch, { clientId: 'test-id', clientSecret: 'test-secret' });

    const { metadataCache, titleProviders, imageProviders } = createProviderRegistry(
      { tmdbApiKey: apiKey, tmdbLanguage: 'es-ES', openLibraryLanguage: 'es' },
      fetch,
      repositories,
      imageStore,
      {
        title: new IgdbGameProvider(
          igdb,
          repositories.videogames,
          imageStore,
          steamGridDb,
          repositories.gameArtwork,
        ),
        images: [new SteamGridDbImageProvider(steamGridDb), new IgdbImageProvider(igdb)],
      },
    );

    expect(titleProviders.get('movie')?.provider).toBe(tmdbProvider);
    expect(titleProviders.get('series')?.provider).toBe(tmdbProvider);
    expect(titleProviders.get('videogame')?.provider).toBe('igdb');
    expect(titleProviders.get('book')?.provider).toBe('openlibrary');
    expect(imageProviders.map((provider) => provider.name)).toEqual(imageNames);
    expect(metadataCache.supports('movie')).toBe(Boolean(apiKey));
    expect(metadataCache.supports('series')).toBe(Boolean(apiKey));
  });

  it.each([
    {
      label: 'with a TheTVDB key',
      tvdb: { apiKey: 'k' },
      names: ['tmdb', 'tvdb', 'steam', 'openlibrary', 'metrack'],
    },
    {
      label: 'without a TheTVDB key',
      tvdb: undefined,
      names: ['tmdb', 'steam', 'openlibrary', 'metrack'],
    },
  ])('registers the TheTVDB images only $label', ({ tvdb, names }) => {
    const db = openTestDatabase();
    const dir = mkdtempSync(join(tmpdir(), 'metrack-provider-registry-'));
    onTestFinished(() => {
      db.close();
      rmSync(dir, { recursive: true, force: true });
    });
    const repositories = createSqliteRepositories(db, OWNER_SCOPE);
    const { fetch } = fakeFetch({});
    const { imageProviders, avatarProviders } = createProviderRegistry(
      { tmdbApiKey: 'k', tmdbLanguage: 'es-ES', openLibraryLanguage: 'es', tvdb },
      fetch,
      repositories,
      createImageStore(db, dir, fetch),
      {},
    );
    expect(imageProviders.map((provider) => provider.name)).toEqual(names);
    expect(avatarProviders.map((provider) => provider.name)).toEqual(tvdb ? ['tvdb'] : []);
  });

  it.each([
    {
      label: 'with a Hardcover key',
      hardcover: { apiKey: 'k' },
      names: ['tmdb', 'steam', 'openlibrary', 'hardcover', 'metrack'],
    },
    {
      label: 'without a Hardcover key',
      hardcover: undefined,
      names: ['tmdb', 'steam', 'openlibrary', 'metrack'],
    },
  ])('registers the Hardcover covers only $label', ({ hardcover, names }) => {
    const db = openTestDatabase();
    const dir = mkdtempSync(join(tmpdir(), 'metrack-provider-registry-'));
    onTestFinished(() => {
      db.close();
      rmSync(dir, { recursive: true, force: true });
    });
    const repositories = createSqliteRepositories(db, OWNER_SCOPE);
    const { fetch } = fakeFetch({});
    const { imageProviders } = createProviderRegistry(
      { tmdbApiKey: 'k', tmdbLanguage: 'es-ES', openLibraryLanguage: 'es', hardcover },
      fetch,
      repositories,
      createImageStore(db, dir, fetch),
      {},
    );
    expect(imageProviders.map((provider) => provider.name)).toEqual(names);
  });
});
