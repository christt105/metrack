import type { WrappedSummary, WrappedYearsResponse } from '@metrack/domain';
import type { WrappedService } from '../wrapped/WrappedService.js';
import { ApiError } from './ApiError.js';
import type { ApiRoutes } from './ApiRoutes.js';
import { requireUser } from './requireUser.js';
import { wrappedYearParams } from './schemas/wrappedYearParams.js';

/**
 * `GET /api/wrapped` answers with the years whose yearly summary the signed-in user can open, newest first, and `GET /api/wrapped/{year}` with that summary, or 404 before November 20 of that year or when it has nothing dated. `GET /api/wrapped/{year}/public` answers with the summary of that year as the public pages tell it, without what is pending review, for the image the user shares. They only read, so a read-only token can use them.
 */
export function registerWrappedRoutes(routes: ApiRoutes, wrapped: WrappedService): void {
  routes.get('/api/wrapped', async (request): Promise<WrappedYearsResponse> => ({
    years: await wrapped.years(requireUser(request.user).id),
  }));

  routes.get<{ Params: { year: number } }>(
    '/api/wrapped/:year',
    { schema: { params: wrappedYearParams } },
    async (request): Promise<WrappedSummary> => {
      const summary = await wrapped.summary(requireUser(request.user).id, request.params.year);
      if (summary === null) throw ApiError.notFound();
      return summary;
    },
  );

  routes.get<{ Params: { year: number } }>(
    '/api/wrapped/:year/public',
    { schema: { params: wrappedYearParams } },
    async (request): Promise<WrappedSummary> => {
      const summary = await wrapped.publicSummary(
        requireUser(request.user).id,
        request.params.year,
      );
      if (summary === null) throw ApiError.notFound();
      return summary;
    },
  );
}
