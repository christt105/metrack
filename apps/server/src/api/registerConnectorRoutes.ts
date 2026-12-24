import type { ConnectorSyncRequest, MediaType } from '@metrack/domain';
import type { DeliverAlertRequest } from '../alerts/DeliverAlertRequest.js';
import type { ReconcileSeasonsRequest } from '../alerts/ReconcileSeasonsRequest.js';
import type { ObserveMovieDatesRequest } from '../alerts/ObserveMovieDatesRequest.js';
import type { RecordDateAlertsRequest } from '../alerts/RecordDateAlertsRequest.js';
import type { RecordAlertsRequest } from '../alerts/RecordAlertsRequest.js';
import type { CommunityBackfillRequest } from '../community/CommunityBackfillRequest.js';
import type { CommunityPushRequest } from '../community/CommunityPushRequest.js';
import type { ConnectorService } from '../sync/ConnectorService.js';
import { ApiError } from './ApiError.js';
import type { ApiRoutes } from './ApiRoutes.js';
import { jsonResponse } from './jsonResponse.js';
import type { RouteRequest } from './RouteRequest.js';
import { communityBackfillBody } from './schemas/communityBackfillBody.js';
import { communityPushBody } from './schemas/communityPushBody.js';
import { deliverAlertBody } from './schemas/deliverAlertBody.js';
import { reconcileSeasonsBody } from './schemas/reconcileSeasonsBody.js';
import { observeMovieDatesBody } from './schemas/observeMovieDatesBody.js';
import { recordDateAlertsBody } from './schemas/recordDateAlertsBody.js';
import { recordAlertsBody } from './schemas/recordAlertsBody.js';
import { connectorSyncBody } from './schemas/connectorSyncBody.js';

const config = { connector: true } as const;

const userParams = {
  type: 'object',
  properties: { id: { type: 'integer', minimum: 1 } },
  required: ['id'],
} as const;

const refreshParams = {
  type: 'object',
  properties: {
    id: { type: 'integer', minimum: 1 },
    type: { enum: ['movie', 'series'] },
    titleId: { type: 'integer', minimum: 1 },
  },
  required: ['id', 'type', 'titleId'],
} as const;

const refreshQuery = {
  type: 'object',
  properties: { pinStored: { type: 'boolean' } },
} as const;

const SYNC_BODY_LIMIT = 8_388_608;

/**
 * The API of the home connector, which reads Jellyfin where the server cannot and writes the result here. Only API
 * tokens reach it. A `connector` token (the owner's) acts on every user with a Jellyfin account in their settings; a
 * personal `write` token only on its own user. `GET /api/connector/users` lists who the token may act on, `GET
 * /api/connector/users/{id}/sync-state` reads what the sync compares against with the content version it was read
 * at, `POST /api/connector/users/{id}/sync` applies a plan computed from that state and answers 409 when the version
 * has moved, and `POST /api/connector/users/{id}/refresh/{type}/{titleId}` fetches the metadata of one created title.
 * Release alerts have their own routes: `GET /api/connector/alert-users` lists the users with a device that receives push notifications, `GET
 * /api/connector/users/{id}/release-state` reads what the alerts need in one response, `POST
 * /api/connector/users/{id}/seasons` links and creates the seasons a series announces and writes the next-episode fields of
 * the shared series (only a `connector` token may call it, since it changes data every follower sees), and `POST
 * /api/connector/users/{id}/push` sends one notification to every device of the user and answers whether any push
 * service accepted it, and `POST /api/connector/users/{id}/release-alerts` records delivered alerts, ignoring keys
 * already recorded. `POST /api/connector/users/{id}/movie-dates` applies one look at a movie's premiere dates to the shared
 * catalog entry (a `connector` token only, like `seasons`) and answers the confirmed state, and `POST
 * /api/connector/users/{id}/release-date-alerts` records delivered date alerts. `GET /api/connector/operator-devices` gives a `connector` token the owner's push subscriptions, so the
 * connector can send the operator's alerts to them directly. `POST /api/connector/maintenance/season-catalogs`,
 * `/season-catalog-refresh` and `/steam-achievements` run one capped batch of the matching background job and
 * answer `{ processed, more }`; only a `connector` token may call them, and they answer 501 without the TMDB or
 * the Steam key. `/community-activity` creates one capped page of the recent community activity that was never
 * recorded, or only counts it, and also answers the cursor of the next page. `/community-push` marks the
 * community notification of one user as told and hands it over with their push subscriptions, for the connector to
 * send, and takes what the push services said about the previous one. It answers 501 without the VAPID keys and 409
 * when the connector has other ones.
 */
export function registerConnectorRoutes(routes: ApiRoutes, service: ConnectorService): void {
  const mayAct = (request: RouteRequest, userId: number): void => {
    if (request.tokenScope !== 'connector' && request.user?.id !== userId) {
      throw ApiError.forbidden('connector_other_user', 'This token only acts on its own user');
    }
  };
  const connectorOnly = (request: RouteRequest): void => {
    if (request.tokenScope !== 'connector') {
      throw ApiError.forbidden('connector_scope_required', 'Only a connector token runs these');
    }
  };

  const allowedForAlerts = async (request: RouteRequest, userId: number): Promise<void> => {
    mayAct(request, userId);
    if (!(await service.alertUsers()).some((user) => user.id === userId)) {
      throw ApiError.notFound('That user has no device that receives notifications');
    }
  };
  const allowed = async (request: RouteRequest, userId: number): Promise<void> => {
    mayAct(request, userId);
    if (!(await service.user(userId))) {
      throw ApiError.notFound('That user has no Jellyfin account set');
    }
  };

  routes.get('/api/connector/users', { config }, async (request) => {
    const users = await service.users();
    return request.tokenScope === 'connector'
      ? users
      : users.filter((user) => user.id === request.user?.id);
  });

  routes.get<{ Params: { id: number } }>(
    '/api/connector/users/:id/sync-state',
    { config, schema: { params: userParams } },
    async (request) => {
      await allowed(request, request.params.id);
      return service.state(request.params.id);
    },
  );

  routes.post<{ Params: { id: number }; Body: ConnectorSyncRequest }>(
    '/api/connector/users/:id/sync',
    { config, schema: { params: userParams, body: connectorSyncBody }, bodyLimit: SYNC_BODY_LIMIT },
    async (request) => {
      await allowed(request, request.params.id);
      return service.apply(request.params.id, request.body);
    },
  );

  routes.post<{
    Params: { id: number; type: MediaType; titleId: number };
    Querystring: { pinStored?: boolean };
  }>(
    '/api/connector/users/:id/refresh/:type/:titleId',
    { config, schema: { params: refreshParams, querystring: refreshQuery } },
    async (request) => {
      await allowed(request, request.params.id);
      const { id, type, titleId } = request.params;
      return jsonResponse(
        await service.refresh(id, type, titleId, request.query.pinStored ?? true),
      );
    },
  );

  routes.get('/api/connector/alert-users', { config }, async (request) => {
    const users = await service.alertUsers();
    return request.tokenScope === 'connector'
      ? users
      : users.filter((user) => user.id === request.user?.id);
  });

  routes.get('/api/connector/operator-devices', { config }, async (request) => {
    if (request.tokenScope !== 'connector') {
      throw ApiError.forbidden('connector_scope_required', 'Only a connector token reads these');
    }
    return service.operatorDevices();
  });

  routes.get<{ Params: { id: number } }>(
    '/api/connector/users/:id/release-state',
    { config, schema: { params: userParams } },
    async (request) => {
      await allowedForAlerts(request, request.params.id);
      return service.releaseState(request.params.id);
    },
  );

  routes.post<{ Params: { id: number }; Body: ReconcileSeasonsRequest }>(
    '/api/connector/users/:id/seasons',
    { config, schema: { params: userParams, body: reconcileSeasonsBody } },
    async (request) => {
      connectorOnly(request);
      await allowedForAlerts(request, request.params.id);
      return service.reconcile(request.params.id, request.body);
    },
  );

  routes.post<{ Params: { id: number }; Body: DeliverAlertRequest }>(
    '/api/connector/users/:id/push',
    { config, schema: { params: userParams, body: deliverAlertBody } },
    async (request) => {
      mayAct(request, request.params.id);
      return service.deliverAlert(request.params.id, request.body);
    },
  );

  routes.post<{ Params: { id: number }; Body: RecordAlertsRequest }>(
    '/api/connector/users/:id/release-alerts',
    { config, schema: { params: userParams, body: recordAlertsBody } },
    async (request) => {
      await allowedForAlerts(request, request.params.id);
      return service.recordAlerts(request.params.id, request.body);
    },
  );

  routes.post<{ Params: { id: number }; Body: ObserveMovieDatesRequest }>(
    '/api/connector/users/:id/movie-dates',
    { config, schema: { params: userParams, body: observeMovieDatesBody } },
    async (request) => {
      connectorOnly(request);
      await allowedForAlerts(request, request.params.id);
      return service.observeMovieDates(request.params.id, request.body);
    },
  );

  routes.post<{ Params: { id: number }; Body: RecordDateAlertsRequest }>(
    '/api/connector/users/:id/release-date-alerts',
    { config, schema: { params: userParams, body: recordDateAlertsBody } },
    async (request) => {
      await allowedForAlerts(request, request.params.id);
      return service.recordDateAlerts(request.params.id, request.body);
    },
  );

  routes.post('/api/connector/maintenance/season-catalogs', { config }, async (request) => {
    connectorOnly(request);
    return service.catchUpSeasonCatalogs();
  });

  routes.post('/api/connector/maintenance/season-catalog-refresh', { config }, async (request) => {
    connectorOnly(request);
    return service.catchUpCatalogRefresh();
  });

  routes.post('/api/connector/maintenance/steam-library', { config }, async (request) => {
    connectorOnly(request);
    return service.catchUpSteamLibrary();
  });

  routes.post('/api/connector/maintenance/steam-achievements', { config }, async (request) => {
    connectorOnly(request);
    return service.catchUpSteamAchievements();
  });

  routes.post<{ Body: CommunityPushRequest }>(
    '/api/connector/maintenance/community-push',
    { config, schema: { body: communityPushBody } },
    async (request) => {
      connectorOnly(request);
      return service.communityPush(request.body);
    },
  );

  routes.post<{ Body: CommunityBackfillRequest }>(
    '/api/connector/maintenance/community-activity',
    { config, schema: { body: communityBackfillBody } },
    async (request) => {
      connectorOnly(request);
      return service.backfillCommunityActivity(request.body);
    },
  );
}
