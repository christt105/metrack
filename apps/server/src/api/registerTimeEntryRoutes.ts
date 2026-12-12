import type {
  AddTimeEntryRequest,
  SetUndatedTimeRequest,
  TimeEntriesResponse,
  TimeEntryKind,
  TimeEntryPatch,
} from '@metrack/domain';
import type { TimeEntryService } from '../time-entries/TimeEntryService.js';
import type { ApiRoutes } from './ApiRoutes.js';
import { jsonResponse } from './jsonResponse.js';
import { requireUser } from './requireUser.js';
import { idParams } from './schemas/mediaSchemas.js';
import {
  addTimeEntryBody,
  timeEntryParams,
  timeEntryPatchBody,
  undatedTimeBody,
} from './schemas/timeEntrySchemas.js';

const COLLECTIONS: readonly { collection: string; kind: TimeEntryKind }[] = [
  { collection: 'games', kind: 'videogame' },
  { collection: 'books', kind: 'book' },
];

/**
 * The signed-in user's time entries on a game or book, under `/api/games/{id}/time-entries` and
 * `/api/books/{id}/time-entries`: list them, add minutes to a day, change or delete one entry, set the undated time (`PUT .../time-entries/undated`). Every answer is the
 * item's entries with its total (see `TimeEntriesResponse`).
 */
export function registerTimeEntryRoutes(routes: ApiRoutes, service: TimeEntryService): void {
  for (const { collection, kind } of COLLECTIONS) {
    const base = `/api/${collection}/:id/time-entries`;

    routes.get<{ Params: { id: number } }>(
      base,
      { schema: { params: idParams } },
      async (request): Promise<TimeEntriesResponse> =>
        service.list(requireUser(request.user).id, kind, request.params.id),
    );

    routes.post<{ Params: { id: number }; Body: AddTimeEntryRequest }>(
      base,
      { schema: { params: idParams, body: addTimeEntryBody } },
      async (request) =>
        jsonResponse(
          await service.add(requireUser(request.user).id, kind, request.params.id, request.body),
          201,
        ),
    );

    routes.put<{ Params: { id: number }; Body: SetUndatedTimeRequest }>(
      `${base}/undated`,
      { schema: { params: idParams, body: undatedTimeBody } },
      async (request): Promise<TimeEntriesResponse> =>
        service.setUndated(requireUser(request.user).id, kind, request.params.id, request.body),
    );

    routes.patch<{ Params: { id: number; entryId: number }; Body: TimeEntryPatch }>(
      `${base}/:entryId`,
      { schema: { params: timeEntryParams, body: timeEntryPatchBody } },
      async (request): Promise<TimeEntriesResponse> =>
        service.update(
          requireUser(request.user).id,
          kind,
          request.params.id,
          request.params.entryId,
          request.body,
        ),
    );

    routes.delete<{ Params: { id: number; entryId: number } }>(
      `${base}/:entryId`,
      { schema: { params: timeEntryParams } },
      async (request): Promise<TimeEntriesResponse> =>
        service.remove(
          requireUser(request.user).id,
          kind,
          request.params.id,
          request.params.entryId,
        ),
    );
  }
}
