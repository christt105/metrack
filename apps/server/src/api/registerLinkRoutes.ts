import type { LinkResolver } from '../titles/LinkResolver.js';
import type { ApiRoutes } from './ApiRoutes.js';

const resolveQuery = {
  type: 'object',
  properties: { url: { type: 'string', minLength: 1, maxLength: 4000 } },
  required: ['url'],
  additionalProperties: false,
} as const;

/** What a link shared with metrack points to; a `read` token may not use it, as it spends provider requests. */
export function registerLinkRoutes(routes: ApiRoutes, links: LinkResolver): void {
  routes.get<{ Querystring: { url: string } }>(
    '/api/resolve-link',
    { config: { writeToken: true }, schema: { querystring: resolveQuery } },
    async (request) => links.resolve(request.query.url),
  );
}
