import type { NotifyOptions } from '../notify/NotifyOptions.js';
import type { PushMessage } from './PushMessage.js';

const LIMITS = { title: 120, body: 600, address: 500, tag: 100 } as const;

function cut(text: string, limit: number): string {
  return text.length <= limit ? text : `${text.slice(0, limit - 1)}…`;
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
  return JSON.stringify(push);
}
