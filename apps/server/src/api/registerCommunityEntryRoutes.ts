import {
  COLLECTION_OF_MEDIA_TYPE,
  MEDIA_TYPES,
  REACTION_EMOJIS,
  type MediaType,
  type ReactionEmoji,
} from '@metrack/domain';
import type { CommunityEntryService } from '../community/CommunityEntryService.js';
import type { EntryAddress } from '../storage/repositories/EntryAddress.js';
import { ApiError } from './ApiError.js';
import type { ApiRoutes } from './ApiRoutes.js';
import { etagResponse } from './etagResponse.js';
import { jsonResponse } from './jsonResponse.js';
import { noContent } from './noContent.js';
import { requireUser } from './requireUser.js';
import { idParams } from './schemas/mediaSchemas.js';

interface EntryParams {
  handle: string;
  collection: string;
  id: string;
}

const ENTRY = '/api/community/users/:handle/:collection/:id';
const COMMENT = '/api/community/comments/:id';

const commentBody = {
  type: 'object',
  properties: { body: { type: 'string' } },
  required: ['body'],
  additionalProperties: false,
};

const reactionBody = {
  type: 'object',
  properties: { emoji: { type: 'string', enum: [...REACTION_EMOJIS] } },
  required: ['emoji'],
  additionalProperties: false,
};

function addressOf(
  { handle, collection, id }: EntryParams,
  nameOf: (type: MediaType) => string,
): EntryAddress {
  const type = MEDIA_TYPES.find((candidate) => nameOf(candidate) === collection);
  const itemId = /^[1-9]\d*$/.test(id) ? Number(id) : 0;
  if (!type || !Number.isSafeInteger(itemId) || itemId === 0) throw ApiError.notFound();
  return { handle, collection: type, itemId };
}

const entryAddress = (params: EntryParams): EntryAddress =>
  addressOf(params, (type) => COLLECTION_OF_MEDIA_TYPE[type]);

/** One entry of someone's library with its comments and reactions, for signed-in users and for its public page. */
export function registerCommunityEntryRoutes(
  routes: ApiRoutes,
  service: CommunityEntryService,
): void {
  routes.get<{ Params: EntryParams }>(ENTRY, async (request) =>
    etagResponse(
      await service.entry(requireUser(request.user).id, entryAddress(request.params)),
      request.headers,
    ),
  );
  routes.post<{ Params: EntryParams; Body: { body: string } }>(
    `${ENTRY}/comments`,
    { schema: { body: commentBody } },
    async (request) =>
      jsonResponse(
        await service.comment(
          requireUser(request.user).id,
          entryAddress(request.params),
          request.body.body,
        ),
        201,
      ),
  );
  routes.put<{ Params: EntryParams; Body: { emoji: ReactionEmoji } }>(
    `${ENTRY}/reaction`,
    { schema: { body: reactionBody } },
    async (request) => {
      const author = requireUser(request.user).id;
      await service.react(author, entryAddress(request.params), request.body.emoji);
      return noContent();
    },
  );
  routes.delete<{ Params: EntryParams }>(`${ENTRY}/reaction`, async (request) => {
    await service.unreact(requireUser(request.user).id, entryAddress(request.params));
    return noContent();
  });
  routes.patch<{ Params: { id: number }; Body: { body: string } }>(
    COMMENT,
    { schema: { params: idParams, body: commentBody } },
    (request) =>
      service.editComment(requireUser(request.user).id, request.params.id, request.body.body),
  );
  routes.delete<{ Params: { id: number } }>(
    COMMENT,
    { schema: { params: idParams } },
    async (request) => {
      await service.deleteComment(requireUser(request.user).id, request.params.id);
      return noContent();
    },
  );
  routes.get<{ Params: EntryParams }>(
    '/api/public/comments/:handle/:collection/:id',
    { config: { public: true } },
    async (request) =>
      etagResponse(
        await service.publicComments(addressOf(request.params, (type) => type)),
        request.headers,
        { 'Cache-Control': 'no-cache', 'X-Robots-Tag': 'noindex' },
      ),
  );
}
