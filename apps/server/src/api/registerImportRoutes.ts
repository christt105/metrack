import {
  IMPORT_APPLY_BATCH_SIZE,
  IMPORT_ARTWORK_BOOKS,
  IMPORT_MATCH_BATCH_SIZE,
  IMPORT_MAX_EPISODES,
  IMPORT_SEASONS_PER_READ,
  parseImportRefKey,
  shiftDay,
  type ImportApplyRequest,
  type ImportArtworkRequest,
  type ImportedWorkItem,
  type ImportItem,
  type ImportRef,
  type ImportedTracking,
  type ImportWorkKind,
} from '@metrack/domain';
import type { ImportServices } from '../import/ImportServices.js';
import { isIsoDate } from '../media/isIsoDate.js';
import { ApiError } from './ApiError.js';
import type { ApiRoutes } from './ApiRoutes.js';
import { requireUser } from './requireUser.js';
import { importApplyBody } from './schemas/importApplyBody.js';

const refsQuery = {
  type: 'object',
  properties: { refs: { type: 'string', minLength: 1, maxLength: 200 } },
  required: ['refs'],
  additionalProperties: false,
} as const;

const regular = { type: 'boolean', default: false } as const;

const regularQuery = {
  type: 'object',
  properties: { regular },
  additionalProperties: false,
} as const;

const searchQuery = {
  type: 'object',
  properties: {
    kind: { enum: ['movie', 'series'] },
    title: { type: 'string', minLength: 1, maxLength: 300 },
  },
  required: ['kind', 'title'],
  additionalProperties: false,
} as const;

const worksQuery = {
  type: 'object',
  properties: {
    kind: { enum: ['game', 'book'] },
    title: { type: 'string', minLength: 1, maxLength: 300 },
    year: { type: 'integer', minimum: 1, maximum: 9999 },
    author: { type: 'string', minLength: 1, maxLength: 300 },
  },
  required: ['kind', 'title'],
  additionalProperties: false,
} as const;

const artworkBody = {
  type: 'object',
  properties: {
    books: {
      type: 'array',
      maxItems: IMPORT_ARTWORK_BOOKS,
      items: { type: 'integer', minimum: 1, maximum: 2_147_483_647 },
    },
  },
  required: ['books'],
  additionalProperties: false,
} as const;

const seasonsQuery = {
  type: 'object',
  properties: {
    seasons: { type: 'string', pattern: '^[0-9]{1,5}(,[0-9]{1,5})*$', maxLength: 60 },
    regular,
  },
  required: ['seasons'],
  additionalProperties: false,
} as const;

const seasonParams = {
  type: 'object',
  properties: {
    tmdbId: { type: 'integer', minimum: 1, maximum: 2_147_483_647 },
    season: { type: 'integer', minimum: 1, maximum: 99_999 },
  },
  required: ['tmdbId', 'season'],
} as const;

const fromQuery = {
  type: 'object',
  properties: { from: { type: 'integer', minimum: 1, maximum: 99_999, default: 1 } },
  additionalProperties: false,
} as const;

const idParams = (name: string) => ({
  type: 'object',
  properties: { [name]: { type: 'integer', minimum: 1, maximum: 2_147_483_647 } },
  required: [name],
});

function parseRefs(text: string): ImportRef[] {
  const refs = [...new Set(text.split(','))].map(parseImportRefKey);
  if (refs.length > IMPORT_MATCH_BATCH_SIZE || refs.some((ref) => ref === null)) {
    throw ApiError.badRequest(
      'invalid_refs',
      `Send up to ${IMPORT_MATCH_BATCH_SIZE} references like movie:imdb:tt0000001 or series:tvmaze:1`,
    );
  }
  return refs.filter((ref) => ref !== null);
}

function checkItems(items: readonly ImportItem[], latest: string): void {
  if (items.length === 0 || items.length > IMPORT_APPLY_BATCH_SIZE) {
    throw ApiError.badRequest(
      'invalid_batch',
      `Send between 1 and ${IMPORT_APPLY_BATCH_SIZE} titles per request`,
    );
  }
  if (new Set(items.map((item) => item.key)).size !== items.length) {
    throw ApiError.badRequest('invalid_batch', 'Every title needs a key of its own');
  }
  const works = items.filter(
    (item): item is ImportedWorkItem => item.kind === 'game' || item.kind === 'book',
  );
  for (const { kind, externalId, entryId } of works) {
    const valid =
      externalId === null ? entryId !== null : (kind === 'book') === externalId.startsWith('OL');
    if (!valid) throw ApiError.badRequest('invalid_batch', 'A game or book needs a valid id');
  }
  const viewings = items.flatMap((item) => {
    if (item.kind === 'movie') return [item];
    if (item.kind !== 'series') return [];
    return item.seasons.flatMap((season) => season.episodes);
  });
  if (viewings.length > IMPORT_MAX_EPISODES) {
    throw ApiError.badRequest(
      'invalid_batch',
      `Send at most ${IMPORT_MAX_EPISODES} episodes per request`,
    );
  }
  const spans = items
    .flatMap((item): { tracking?: ImportedTracking }[] => {
      if (item.kind === 'movie') return [item];
      return item.kind === 'series' ? item.seasons : [];
    })
    .flatMap(({ tracking }) => tracking ?? []);
  const days = [
    ...viewings.map(({ watchedOn }) => watchedOn),
    ...spans.flatMap(({ startedOn, finishedOn }) => [startedOn, finishedOn]),
    ...works.map(({ completedOn }) => completedOn),
  ];
  for (const day of days) {
    if (day === null) continue;
    if (!isIsoDate(day)) throw ApiError.badRequest('invalid_date', `Not a valid date: ${day}`);
    if (day > latest) {
      throw ApiError.badRequest('future_date', 'A viewing cannot have a date in the future');
    }
  }
  for (const { startedOn, finishedOn } of spans) {
    if (startedOn !== null && finishedOn !== null && startedOn > finishedOn) {
      throw ApiError.badRequest('invalid_dates', 'A title cannot start after it finishes');
    }
  }
}

/**
 * Importing a history from another service into the signed-in user's library. The `GET` routes are the dry run and
 * write nothing: they match titles with TMDB and list the episodes of both sides, and the web app places the watched
 * ones. `POST /api/import/apply` writes the titles sent, already matched, a few per request so that each stays under
 * the Workers subrequest limit, and only what the library does not have; episodes that are not in their season on
 * TMDB are refused one by one. Without TMDB every route answers 501.
 */
export function registerImportRoutes(
  routes: ApiRoutes,
  services: ImportServices | undefined,
  now: () => Date = () => new Date(),
): void {
  const ready = (): ImportServices => {
    if (!services) {
      throw ApiError.notImplemented('provider_not_configured', 'Importing needs TMDB_API_KEY');
    }
    return services;
  };

  routes.get<{ Querystring: { refs: string } }>(
    '/api/import/titles',
    { schema: { querystring: refsQuery } },
    async (request) => ({ titles: await ready().matcher.match(parseRefs(request.query.refs)) }),
  );

  routes.get<{ Querystring: { kind: ImportRef['kind']; title: string } }>(
    '/api/import/search',
    { schema: { querystring: searchQuery } },
    async ({ query }) => ({
      titles: [await ready().matcher.searchAnimation(query.kind, query.title)],
    }),
  );

  routes.get<{
    Querystring: { kind: ImportWorkKind; title: string; year?: number; author?: string };
  }>('/api/import/works', { schema: { querystring: worksQuery } }, async ({ query }) => {
    const { kind, title, year = null, author = null } = query;
    const { works } = ready();
    if (kind === 'game' && !works.matchesGames) {
      throw ApiError.notImplemented('provider_not_configured', 'Importing games needs IGDB');
    }
    return works.match({ kind, title, year, author });
  });

  routes.get<{ Params: { tmdbId: number }; Querystring: { regular: boolean } }>(
    '/api/import/series/:tmdbId',
    { schema: { params: idParams('tmdbId'), querystring: regularQuery } },
    async ({ params, query }) => ready().catalog.describe(params.tmdbId, query.regular),
  );

  routes.get<{
    Params: { tmdbId: number };
    Querystring: { seasons: string; regular: boolean };
  }>(
    '/api/import/series/:tmdbId/episodes',
    { schema: { params: idParams('tmdbId'), querystring: seasonsQuery } },
    async (request) => {
      const numbers = [...new Set(request.query.seasons.split(',').map(Number))];
      if (numbers.length > IMPORT_SEASONS_PER_READ) {
        throw ApiError.badRequest(
          'invalid_batch',
          `Ask for at most ${IMPORT_SEASONS_PER_READ} seasons per request`,
        );
      }
      return ready().catalog.episodes(request.params.tmdbId, numbers, request.query.regular);
    },
  );

  routes.get<{ Params: { tmdbId: number; season: number }; Querystring: { from: number } }>(
    '/api/import/series/:tmdbId/seasons/:season/episodes',
    { schema: { params: seasonParams, querystring: fromQuery } },
    async ({ params, query }) =>
      ready().catalog.seasonPart(params.tmdbId, params.season, query.from),
  );

  routes.get<{ Params: { showId: number } }>(
    '/api/import/tvmaze/:showId/episodes',
    { schema: { params: idParams('showId') } },
    async (request) => ready().catalog.tvmazeEpisodes(request.params.showId),
  );

  routes.post<{ Body: ImportApplyRequest }>(
    '/api/import/apply',
    { schema: { body: importApplyBody } },
    async (request) => {
      checkItems(request.body.items, shiftDay(now().toISOString().slice(0, 10), 1));
      return { outcomes: await ready().importer.apply(request.body.items) };
    },
  );

  routes.post<{ Body: ImportArtworkRequest }>(
    '/api/import/artwork',
    { schema: { body: artworkBody } },
    async (request) => ready().artwork.prepare(requireUser(request.user).id, request.body.books),
  );
}
