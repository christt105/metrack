import type { ApiRoutes } from './ApiRoutes.js';
import { jsonResponse } from './jsonResponse.js';
import { noContent } from './noContent.js';
import {
  SEARCHABLE_TYPES,
  SEARCH_SCOPES,
  STARTING_STATUSES,
  type AddTitleRequest,
  type EntityRef,
  type ResolveUnlinkedRequest,
  type ResolveUnlinkedResponse,
  type SearchableType,
  type SearchScope,
  type SearchResult,
  type UnlinkedTitle,
} from '@metrack/domain';
import type { TitleProviders } from '../titles/TitleProviders.js';
import type { UnlinkedResolver } from '../titles/UnlinkedResolver.js';
import type { UnlinkedTitleRepository } from '../storage/repositories/UnlinkedTitleRepository.js';
import type { TitleStarter } from '../titles/TitleStarter.js';
import { ApiError } from './ApiError.js';
import { DATE_PATTERN } from './schemas/fieldTypes.js';

const searchQuery = {
  type: 'object',
  properties: {
    type: { enum: [...SEARCH_SCOPES] },
    q: { type: 'string', minLength: 1 },
    year: { type: 'integer', minimum: 1800, maximum: 2200 },
  },
  required: ['type', 'q'],
  additionalProperties: false,
} as const;

const addBody = {
  type: 'object',
  properties: {
    type: { enum: [...SEARCHABLE_TYPES] },
    externalId: { type: 'string', minLength: 1 },
    status: { enum: [...STARTING_STATUSES] },
    startedAt: { type: 'string', pattern: DATE_PATTERN },
    finishedAt: { type: 'string', pattern: DATE_PATTERN },
  },
  required: ['type', 'externalId'],
  additionalProperties: false,
} as const;

const idParams = {
  type: 'object',
  properties: { id: { type: 'integer', minimum: 1 } },
  required: ['id'],
} as const;

const resolveBody = {
  type: 'object',
  properties: {
    ids: {
      type: 'object',
      properties: {
        tmdbId: { type: 'integer', minimum: 1 },
        tvdbId: { type: 'integer', minimum: 1 },
        jellyfinId: { type: 'string', minLength: 1 },
        igdbId: { type: 'integer', minimum: 1 },
        steamAppId: { type: 'string', minLength: 1 },
        steamGridDbId: { type: 'integer', minimum: 1 },
        openLibraryId: { type: 'string', minLength: 1 },
        isbn: { type: 'string', minLength: 1 },
      },
      additionalProperties: false,
    },
  },
  required: ['ids'],
  additionalProperties: false,
} as const;

function providerFor(providers: TitleProviders, type: SearchableType) {
  const provider = providers.get(type);
  if (!provider) {
    throw ApiError.notImplemented(
      'provider_not_configured',
      `No provider is configured for ${type}`,
    );
  }
  return provider;
}

/** Provider search, adding titles, and the inbox of titles that arrived without ids. */
export function registerTitleRoutes(
  routes: ApiRoutes,
  providers: TitleProviders,
  unlinked: UnlinkedTitleRepository,
  resolver: UnlinkedResolver,
  starter: TitleStarter,
): void {
  routes.get<{ Querystring: { type: SearchScope; q: string; year?: number } }>(
    '/api/search',
    { schema: { querystring: searchQuery } },
    async (request): Promise<{ results: SearchResult[] }> => {
      const { type, q, year } = request.query;
      if (type === 'all') {
        const results = await providers.searchAll(q.trim());
        if (!results) {
          throw ApiError.notImplemented(
            'provider_not_configured',
            'No provider is configured for movies or series',
          );
        }
        return { results };
      }
      return { results: await providerFor(providers, type).search(q.trim(), year ?? null) };
    },
  );

  routes.post<{ Body: AddTitleRequest }>(
    '/api/titles',
    { schema: { body: addBody } },
    async (request) => {
      const { type, externalId, status, startedAt, finishedAt } = request.body;
      const provider = providerFor(providers, type);
      const start = status && { status, startedAt, finishedAt };
      if (start) starter.check(start);
      const created: EntityRef = await provider.add(externalId);
      if (start) await starter.start(created, start);
      return jsonResponse(created, 201);
    },
  );

  routes.get('/api/unlinked', async (): Promise<UnlinkedTitle[]> => await unlinked.list());

  routes.delete<{ Params: { id: number } }>(
    '/api/unlinked/:id',
    { schema: { params: idParams } },
    async (request) => {
      if (!(await unlinked.delete(request.params.id))) throw ApiError.notFound();
      return noContent();
    },
  );

  routes.post<{ Params: { id: number }; Body: ResolveUnlinkedRequest }>(
    '/api/unlinked/:id/resolve',
    { schema: { params: idParams, body: resolveBody } },
    async (request) => {
      const resolved: ResolveUnlinkedResponse = await resolver.resolve(
        request.params.id,
        request.body.ids,
      );
      return jsonResponse(resolved, 201);
    },
  );
}
