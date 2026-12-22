import type { FetchFn } from '../http/FetchFn.js';
import type { CommunityBackfillBatch } from '../community/CommunityBackfillBatch.js';
import { CloudClient } from './CloudClient.js';
import type { ConnectorConfig } from './ConnectorConfig.js';
import { findConnectorUser } from './findConnectorUser.js';

/**
 * Asks the cloud for one backfill batch after another until every user is done, or the one `user` names (an id, or
 * the name or Jellyfin account of a user with one). Without `apply` it only counts. Returns the text to print.
 */
export async function runCommunityBackfillCommand(
  config: Pick<ConnectorConfig, 'cloudUrl' | 'token'>,
  options: { user?: string; apply: boolean },
  fetchFn: FetchFn = fetch,
  pauseMs = 250,
): Promise<string> {
  const cloud = new CloudClient(config.cloudUrl, config.token, fetchFn);
  const userId = options.user === undefined ? undefined : await resolveUser(cloud, options.user);
  const totals = new Map<number, { name: string; activities: number }>();
  let requests = 0;
  let next: CommunityBackfillBatch['next'] | undefined;
  while (next !== null) {
    if (requests > 0) await new Promise((resolve) => setTimeout(resolve, pauseMs));
    const batch: CommunityBackfillBatch = await cloud.backfillCommunityActivity({
      dryRun: !options.apply,
      ...(userId === undefined ? {} : { userId }),
      ...(next ? { cursor: next } : {}),
    });
    requests += 1;
    if (batch.user) {
      const { id, name } = batch.user;
      const activities = (totals.get(id)?.activities ?? 0) + batch.activities;
      totals.set(id, { name, activities });
    }
    next = batch.next;
  }
  const total = [...totals.values()].reduce((sum, { activities }) => sum + activities, 0);
  return [
    ...[...totals].map(([id, { name, activities }]) => `${id} ${name}: ${activities}`),
    options.apply
      ? `Created ${total} activities in ${requests} requests`
      : `${total} activities are missing, counted in ${requests} requests (nothing was written, use --apply to create them)`,
  ].join('\n');
}

async function resolveUser(cloud: CloudClient, wanted: string): Promise<number> {
  if (/^[1-9]\d*$/.test(wanted)) return Number(wanted);
  const user = findConnectorUser(await cloud.users(), wanted);
  if (!user) {
    throw new Error(`No user with a Jellyfin account matches "${wanted}", use the user's id`);
  }
  return user.id;
}
