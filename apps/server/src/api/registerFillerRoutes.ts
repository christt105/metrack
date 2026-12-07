import type { FillerPreviewResponse } from '@metrack/domain';
import type { FillerService } from '../filler/FillerService.js';
import type { ContentVersions } from '../site/ContentVersions.js';
import type { ApiRoutes } from './ApiRoutes.js';
import { fillerApplyBody } from './schemas/fillerApplyBody.js';
import { fillerQuery } from './schemas/fillerQuery.js';
import { idParams } from './schemas/mediaSchemas.js';

/**
 * `GET /api/series/{id}/filler` answers with the series' episodes classified by AnimeFillerList, for the preview
 * of "Skip the filler", and stores nothing. `slug` names the show on the site (a slug or its address); without it
 * the series' titles are tried. `POST /api/series/{id}/filler` with an optional `{ slug }` does the same and, when the
 * match succeeds, stores the category of every episode and the slug in the shared catalog, replacing what was
 * stored before. Only the owner and trusted users may call it, since every user sees what it stores; errors store
 * nothing. The content version is bumped only when opening the seasons changed a shared episode count.
 */
export function registerFillerRoutes(
  routes: ApiRoutes,
  filler: FillerService,
  versions?: ContentVersions,
): void {
  routes.get<{ Params: { id: number }; Querystring: { slug?: string } }>(
    '/api/series/:id/filler',
    { schema: { params: idParams, querystring: fillerQuery } },
    async (request): Promise<FillerPreviewResponse> => {
      const { response, episodeCountChanged } = await filler.preview(
        request.params.id,
        request.query.slug,
      );
      if (episodeCountChanged && versions && request.user) await versions.bump(request.user.id);
      return response;
    },
  );

  routes.post<{ Params: { id: number }; Body: { slug?: string } }>(
    '/api/series/:id/filler',
    { config: { trustedOnly: true }, schema: { params: idParams, body: fillerApplyBody } },
    async (request): Promise<FillerPreviewResponse> => {
      const { response, episodeCountChanged } = await filler.apply(
        request.params.id,
        request.body?.slug,
      );
      if (episodeCountChanged && versions && request.user) await versions.bump(request.user.id);
      return response;
    },
  );
}
