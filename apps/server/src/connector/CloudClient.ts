import { PREVIEW_STYLE_VERSION } from '../site/hashPreviewRecipe.js';
import type { PreviewRenderJob } from '../site/PreviewRenderJob.js';
import { bytesBody } from '../api/bytesBody.js';
import type {
  ConnectorSyncRequest,
  ConnectorSyncResponse,
  ConnectorSyncState,
  ConnectorUser,
  EntityRef,
  MovieDateState,
  RefreshResult,
} from '@metrack/domain';
import type { AlertUser } from '../alerts/AlertUser.js';
import type { DeliverAlertRequest } from '../alerts/DeliverAlertRequest.js';
import type { DeliverAlertResponse } from '../alerts/DeliverAlertResponse.js';
import type { ObserveMovieDatesRequest } from '../alerts/ObserveMovieDatesRequest.js';
import type { RecordDateAlertsRequest } from '../alerts/RecordDateAlertsRequest.js';
import type { ReconcileSeasonsRequest } from '../alerts/ReconcileSeasonsRequest.js';
import type { ReconcileSeasonsResponse } from '../alerts/ReconcileSeasonsResponse.js';
import type { RecordAlertsRequest } from '../alerts/RecordAlertsRequest.js';
import type { RecordAlertsResponse } from '../alerts/RecordAlertsResponse.js';
import type { ReleaseState } from '../alerts/ReleaseState.js';
import type { CommunityBackfillBatch } from '../community/CommunityBackfillBatch.js';
import type { CommunityBackfillRequest } from '../community/CommunityBackfillRequest.js';
import type { CommunityPushHandover } from '../community/CommunityPushHandover.js';
import type { CommunityPushRequest } from '../community/CommunityPushRequest.js';
import type { CatchUpBatch } from '../sync/CatchUpBatch.js';
import type { FetchFn } from '../http/FetchFn.js';
import type { OperatorDevice } from '../push/OperatorDevice.js';
import { CloudError } from './CloudError.js';

const REQUEST_TIMEOUT_MS = 60_000;

/** Calls the `/api/connector` routes of the metrack the connector syncs into. */
export class CloudClient {
  constructor(
    private readonly baseUrl: string,
    private readonly token: string,
    private readonly fetchFn: FetchFn = fetch,
  ) {}

  users(): Promise<ConnectorUser[]> {
    return this.request('GET', '/users');
  }

  syncState(userId: number): Promise<ConnectorSyncState> {
    return this.request('GET', `/users/${userId}/sync-state`);
  }

  sync(userId: number, body: ConnectorSyncRequest): Promise<ConnectorSyncResponse> {
    return this.request('POST', `/users/${userId}/sync`, body);
  }

  /** With `pinStored: false` the provider's values win over the stored ones even for a never fetched title. */
  refresh(userId: number, ref: EntityRef, pinStored = true): Promise<RefreshResult> {
    const query = pinStored ? '' : '?pinStored=false';
    return this.request('POST', `/users/${userId}/refresh/${ref.type}/${ref.id}${query}`);
  }

  alertUsers(): Promise<AlertUser[]> {
    return this.request('GET', '/alert-users');
  }

  operatorDevices(): Promise<OperatorDevice[]> {
    return this.request('GET', '/operator-devices');
  }

  releaseState(userId: number): Promise<ReleaseState> {
    return this.request('GET', `/users/${userId}/release-state`);
  }

  reconcileSeasons(
    userId: number,
    body: ReconcileSeasonsRequest,
  ): Promise<ReconcileSeasonsResponse> {
    return this.request('POST', `/users/${userId}/seasons`, body);
  }

  deliverAlert(userId: number, body: DeliverAlertRequest): Promise<DeliverAlertResponse> {
    return this.request('POST', `/users/${userId}/push`, body);
  }

  recordAlerts(userId: number, body: RecordAlertsRequest): Promise<RecordAlertsResponse> {
    return this.request('POST', `/users/${userId}/release-alerts`, body);
  }

  observeMovieDates(userId: number, body: ObserveMovieDatesRequest): Promise<MovieDateState> {
    return this.request('POST', `/users/${userId}/movie-dates`, body);
  }

  recordDateAlerts(userId: number, body: RecordDateAlertsRequest): Promise<RecordAlertsResponse> {
    return this.request('POST', `/users/${userId}/release-date-alerts`, body);
  }

  catchUpSeasonCatalogs(): Promise<CatchUpBatch> {
    return this.request('POST', '/maintenance/season-catalogs');
  }

  catchUpCatalogRefresh(): Promise<CatchUpBatch> {
    return this.request('POST', '/maintenance/season-catalog-refresh');
  }

  catchUpSteamLibrary(): Promise<CatchUpBatch> {
    return this.request('POST', '/maintenance/steam-library');
  }

  catchUpSteamAchievements(): Promise<CatchUpBatch> {
    return this.request('POST', '/maintenance/steam-achievements');
  }

  backfillCommunityActivity(body: CommunityBackfillRequest): Promise<CommunityBackfillBatch> {
    return this.request('POST', '/maintenance/community-activity', body);
  }

  /** Reports the community notification sent before and takes the next one, which nobody else will send. */
  communityPush(body: CommunityPushRequest): Promise<CommunityPushHandover> {
    return this.request('POST', '/maintenance/community-push', body);
  }

  publicPreviewHandles(): Promise<string[]> {
    return this.request('GET', '/public-previews');
  }

  publicPreview(handle: string): Promise<PreviewRenderJob | null> {
    return this.request(
      'GET',
      `/public-previews/${encodeURIComponent(handle)}?style=${PREVIEW_STYLE_VERSION}`,
    );
  }

  async publishPublicPreview(
    handle: string,
    job: PreviewRenderJob,
    png: Uint8Array,
  ): Promise<void> {
    const query = new URLSearchParams({ digest: job.digest, style: String(PREVIEW_STYLE_VERSION) });
    if (job.replaces !== null) query.set('replaces', job.replaces);
    await this.send(
      'PUT',
      `/public-previews/${encodeURIComponent(handle)}?${query}`,
      'image/png',
      bytesBody(png),
    );
  }

  private async request<T>(method: string, path: string, body?: unknown): Promise<T> {
    const response = await this.send(
      method,
      path,
      body === undefined ? undefined : 'application/json',
      body === undefined ? undefined : JSON.stringify(body),
    );
    return (await response.json()) as T;
  }

  private async send(
    method: string,
    path: string,
    contentType?: string,
    body?: BodyInit,
  ): Promise<Response> {
    const response = await this.fetchFn(`${this.baseUrl}/api/connector${path}`, {
      method,
      headers: {
        authorization: `Bearer ${this.token}`,
        ...(contentType === undefined ? {} : { 'content-type': contentType }),
      },
      body,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!response.ok) {
      const error = (await response.json().catch(() => ({}))) as { error?: string; code?: string };
      throw new CloudError(
        response.status,
        error.code ?? 'error',
        `${method} ${path} answered ${response.status}${error.error ? `: ${error.error}` : ''}`,
      );
    }
    return response;
  }
}
