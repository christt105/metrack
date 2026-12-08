import type { NotifyOptions } from '../notify/NotifyOptions.js';
import type { PushAction } from './PushAction.js';
import type { PushMessage } from './PushMessage.js';

const LIMITS = { title: 120, body: 600, address: 500, tag: 100, action: 40, path: 200 } as const;
const MAX_ACTIONS = 2;
const API_PATH = /^\/api\/[A-Za-z0-9/_-]+$/;

function cut(text: string, limit: number): string {
  return text.length <= limit ? text : `${text.slice(0, limit - 1)}…`;
}

function actionsOf(options: NotifyOptions | undefined): PushAction[] {
  return (options?.actions ?? [])
    .filter(({ path }) => path.length <= LIMITS.path && API_PATH.test(path))
    .slice(0, MAX_ACTIONS)
    .map(({ action, title, path }) => ({ action, title: cut(title, LIMITS.action), path }));
}

/** The JSON the service worker shows, with every text cut to a size that always fits one push record. */
export function buildPushMessage(title: string, message: string, options?: NotifyOptions): string {
  const push: PushMessage = {
    title: cut(title, LIMITS.title),
    body: cut(message, LIMITS.body),
    ...(options?.imageUrl && options.imageUrl.length <= LIMITS.address
      ? { image: options.imageUrl }
      : {}),
    ...(options?.tag ? { tag: cut(options.tag, LIMITS.tag) } : {}),
    ...(options?.url && options.url.length <= LIMITS.address ? { url: options.url } : {}),
  };
  const actions = actionsOf(options);
  if (actions.length > 0) push.actions = actions;
  return JSON.stringify(push);
}
