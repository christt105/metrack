import type { ExecutionContext, Hono } from 'hono';
import type { ApiEnv } from '../api/ApiEnv.js';
import type { ScheduledReleaseChecks } from '../alerts/ScheduledReleaseChecks.js';
import { createWorkerApp } from './createWorkerApp.js';
import { createWorkerReleaseChecks } from './createWorkerReleaseChecks.js';
import { createWorkerServices } from './createWorkerServices.js';
import type { EdgeCache } from './EdgeCache.js';
import { isAppPath } from './isAppPath.js';
import { isPublicImagePath } from './isPublicImagePath.js';
import { serveThroughEdgeCache } from './serveThroughEdgeCache.js';
import { serveApp } from './serveApp.js';
import { serveAsset } from './serveAsset.js';
import type { ScheduledController } from './ScheduledController.js';
import type { WorkerEnv } from './WorkerEnv.js';
import type { WorkerServices } from './WorkerServices.js';

/**
 * The Worker's `fetch` and `scheduled` handlers. They build their services once per isolate and reuse them
 * while the bindings stay the same; the Hono app is only built when a request needs it, so a cron tick does
 * not pay for the routes.
 */
export function createWorkerHandler(edgeCache: () => EdgeCache | undefined = defaultEdgeCache): {
  fetch(request: Request, env: WorkerEnv, context: ExecutionContext): Response | Promise<Response>;
  scheduled(
    controller: ScheduledController,
    env: WorkerEnv,
    context: ExecutionContext,
  ): Promise<void>;
} {
  let services: WorkerServices | undefined;
  let app: Hono<ApiEnv> | undefined;
  let builtFor: WorkerEnv | undefined;
  let releases: ScheduledReleaseChecks | undefined;
  let releaseBuiltFor: WorkerEnv | undefined;
  let runs = 0;

  function servicesFor(env: WorkerEnv): WorkerServices {
    if (!services || builtFor !== env) {
      services = createWorkerServices(env);
      app = undefined;
      builtFor = env;
    }
    return services;
  }

  return {
    fetch(request, env, context) {
      const { hostname, pathname: path } = new URL(request.url);
      if (
        (env.DEV_LOGIN === 'true' || env.METRACK_FAKE_PROVIDERS === 'true') &&
        hostname !== 'localhost' &&
        hostname !== '127.0.0.1'
      ) {
        console.error(`Worker test mode is restricted to loopback (received host ${hostname})`);
        return new Response('Internal Server Error', { status: 500 });
      }
      if (path.startsWith('/assets/')) return serveAsset(request, env);
      if (env.ASSETS && isAppPath(path)) return serveApp(request, env);
      const current = servicesFor(env);
      app ??= createWorkerApp(env, undefined, current);
      const answer = (): Response | Promise<Response> => app!.fetch(request, env, context);
      return isPublicImagePath(path)
        ? serveThroughEdgeCache(request, edgeCache(), (work) => context.waitUntil(work), answer)
        : answer();
    },
    async scheduled(controller, env) {
      try {
        if (controller.cron === env.RELEASE_CHECK_CRON) {
          if (releaseBuiltFor !== env) {
            releases = createWorkerReleaseChecks(env);
            releaseBuiltFor = env;
          }
          if (releases) {
            const summary = await releases.run(new Date(controller.scheduledTime));
            console.log(
              `release checks ${new Date(controller.scheduledTime).toISOString()}: checked=${summary.checked} seasons=${summary.seasonsCreated} alerts=${summary.alertsSent} failures=${summary.failures} run=${(runs += 1)}`,
            );
            return;
          }
        }
        await servicesFor(env).scheduled.run(controller.scheduledTime);
      } catch (error) {
        console.error(
          `scheduled tick failed: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    },
  };
}

function defaultEdgeCache(): EdgeCache | undefined {
  return (globalThis as { caches?: { default?: EdgeCache } }).caches?.default;
}
