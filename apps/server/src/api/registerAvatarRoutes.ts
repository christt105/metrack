import {
  AVATAR_TITLE_TYPES,
  type AvatarCandidateList,
  type AvatarTitleType,
} from '@metrack/domain';
import type { AvatarService } from '../avatars/AvatarService.js';
import type { ApiRoutes } from './ApiRoutes.js';

const query = {
  type: 'object',
  properties: {
    type: { enum: [...AVATAR_TITLE_TYPES] },
    id: { type: 'integer', minimum: 1 },
  },
  required: ['type', 'id'],
  additionalProperties: false,
} as const;

/** The avatar pictures of a title, by its TMDB id (movies and series) or IGDB id (games). */
export function registerAvatarRoutes(routes: ApiRoutes, avatars: AvatarService): void {
  routes.get<{ Querystring: { type: AvatarTitleType; id: number } }>(
    '/api/avatar-candidates',
    { config: { sessionOnly: true }, schema: { querystring: query } },
    async (request): Promise<AvatarCandidateList> =>
      avatars.candidates({ type: request.query.type, externalId: request.query.id }),
  );
}
