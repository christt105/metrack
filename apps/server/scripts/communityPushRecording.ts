import type { D1Database } from '../src/storage/d1/D1Database.js';
import type { VapidConfig } from '../src/push/VapidConfig.js';
import { createWorkerApp } from '../src/worker/createWorkerApp.js';
import { createWorkerServices } from '../src/worker/createWorkerServices.js';
import type { WorkerEnv } from '../src/worker/WorkerEnv.js';

export const CONNECTOR_SECRET = 'mt_measure-community-push';
export const MEASURED_AT = '2026-12-21T12:00:00.000Z';

/** One call to the route with what D1 answered to each of its statements, in order. */
export interface CommunityPushRecording {
  name: string;
  answers: string[];
}

/** Everything a new process needs to replay the calls. */
export interface CommunityPushRecordings {
  vapid: VapidConfig;
  calls: CommunityPushRecording[];
}

/** The Worker app at a fixed time, with `/maintenance/community-push` as the only request it is sent. */
export function communityPushIsolate(db: D1Database, vapid: VapidConfig): () => Promise<void> {
  const env = {
    DB: db,
    IMAGES: {},
    VAPID_PUBLIC_KEY: vapid.publicKey,
    VAPID_PRIVATE_KEY: vapid.privateKey,
    VAPID_SUBJECT: vapid.subject,
  } as unknown as WorkerEnv;
  const now = () => new Date(MEASURED_AT);
  let app: ReturnType<typeof createWorkerApp> | undefined;
  return async () => {
    app ??= createWorkerApp(env, now, createWorkerServices(env, now));
    const response = await app.request(
      'http://localhost/api/connector/maintenance/community-push',
      {
        method: 'POST',
        headers: {
          authorization: `Bearer ${CONNECTOR_SECRET}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({ claim: true, vapidPublicKey: vapid.publicKey }),
      },
    );
    const body = await response.text();
    if (response.status !== 200) throw new Error(`answered ${response.status}: ${body}`);
  };
}
