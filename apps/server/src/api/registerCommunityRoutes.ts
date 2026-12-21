import type { CommunityService } from '../community/CommunityService.js';
import { isIsoDate } from '../media/isIsoDate.js';
import { matchesEtag } from '../site/matchesEtag.js';
import { ApiError } from './ApiError.js';
import type { ApiRoutes } from './ApiRoutes.js';
import { requireUser } from './requireUser.js';
import { idParams } from './schemas/mediaSchemas.js';

const fromQuery = {
  type: 'object',
  properties: { from: { type: 'string' } },
  additionalProperties: false,
};

function checkedDay(from: string | undefined): string | undefined {
  if (from !== undefined && !isIsoDate(from))
    throw ApiError.badRequest('invalid_date', 'Invalid from date');
  return from;
}

async function feedResponse(data: unknown, requestHeaders: Headers): Promise<Response> {
  const body = JSON.stringify(data);
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(body));
  const tag = `"${Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')}"`;
  const headers = {
    ETag: `W/${tag}`,
    'Cache-Control': 'private, no-cache',
    'Content-Type': 'application/json',
  };
  return matchesEtag(requestHeaders.get('if-none-match'), tag)
    ? new Response(null, { status: 304, headers })
    : new Response(body, { headers });
}

export function registerCommunityRoutes(routes: ApiRoutes, service: CommunityService): void {
  routes.get('/api/community/users', (request) => service.people(requireUser(request.user).id));
  for (const following of [true, false]) {
    const register = following ? routes.put.bind(routes) : routes.delete.bind(routes);
    register<{ Params: { id: number } }>(
      '/api/community/follows/:id',
      { schema: { params: idParams } },
      async (request) => {
        await service.follow(requireUser(request.user).id, request.params.id, following);
        return new Response(null, { status: 204 });
      },
    );
  }
  routes.get<{ Querystring: { from?: string } }>(
    '/api/community/feed',
    { schema: { querystring: fromQuery } },
    async (request) =>
      feedResponse(
        await service.feed(requireUser(request.user).id, checkedDay(request.query.from)),
        request.headers,
      ),
  );
  routes.get<{ Params: { handle: string }; Querystring: { from?: string } }>(
    '/api/community/users/:handle',
    { schema: { querystring: fromQuery } },
    async (request) =>
      feedResponse(
        await service.profile(
          requireUser(request.user).id,
          request.params.handle,
          checkedDay(request.query.from),
        ),
        request.headers,
      ),
  );
}
