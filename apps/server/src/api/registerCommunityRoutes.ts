import { COLLECTION_OF_MEDIA_TYPE } from '@metrack/domain';
import type { CommunityService } from '../community/CommunityService.js';
import { isIsoDate } from '../media/isIsoDate.js';
import { ApiError } from './ApiError.js';
import type { ApiRoutes } from './ApiRoutes.js';
import { etagResponse } from './etagResponse.js';
import { requireUser } from './requireUser.js';
import { idParams } from './schemas/mediaSchemas.js';
import { titleOf } from './titleOf.js';

const fromQuery = {
  type: 'object',
  properties: { from: { type: 'string' } },
  additionalProperties: false,
};

const followBody = {
  type: 'object',
  properties: { notify: { type: 'boolean' } },
  additionalProperties: false,
};

function checkedDay(from: string | undefined): string | undefined {
  if (from !== undefined && !isIsoDate(from))
    throw ApiError.badRequest('invalid_date', 'Invalid from date');
  return from;
}

export function registerCommunityRoutes(routes: ApiRoutes, service: CommunityService): void {
  routes.get('/api/community/users', (request) => service.people(requireUser(request.user).id));
  routes.put<{ Params: { id: number }; Body: { notify?: boolean } | undefined }>(
    '/api/community/follows/:id',
    { schema: { params: idParams, body: followBody }, bodyOptional: true },
    async (request) => {
      const { id } = requireUser(request.user);
      await service.follow(id, request.params.id, true, request.body?.notify);
      return new Response(null, { status: 204 });
    },
  );
  routes.delete<{ Params: { id: number } }>(
    '/api/community/follows/:id',
    { schema: { params: idParams } },
    async (request) => {
      await service.follow(requireUser(request.user).id, request.params.id, false);
      return new Response(null, { status: 204 });
    },
  );
  routes.get<{ Querystring: { from?: string } }>(
    '/api/community/feed',
    { schema: { querystring: fromQuery } },
    async (request) =>
      etagResponse(
        await service.feed(requireUser(request.user).id, checkedDay(request.query.from)),
        request.headers,
      ),
  );
  routes.get<{ Params: { collection: string; id: string } }>(
    '/api/community/titles/:collection/:id/friends',
    async (request) => {
      const { collection, itemId } = titleOf(
        request.params,
        (type) => COLLECTION_OF_MEDIA_TYPE[type],
      );
      return etagResponse(
        await service.friends(requireUser(request.user).id, collection, itemId),
        request.headers,
      );
    },
  );
  routes.get<{ Params: { handle: string }; Querystring: { from?: string } }>(
    '/api/community/users/:handle',
    { schema: { querystring: fromQuery } },
    async (request) =>
      etagResponse(
        await service.profile(
          requireUser(request.user).id,
          request.params.handle,
          checkedDay(request.query.from),
        ),
        request.headers,
      ),
  );
}
