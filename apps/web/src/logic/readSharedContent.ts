import { firstUrl } from '@metrack/domain';
import type { SharedContent } from './SharedContent';

function textOf(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

/** What a share sent to `/share`: Android often puts the link among the words of `text` and leaves `url` empty. */
export function readSharedContent(query: Record<string, unknown>): SharedContent {
  const title = textOf(query.title);
  const text = textOf(query.text);
  const link = firstUrl(`${textOf(query.url)} ${text} ${title}`);
  const words = (title.replace(/https?:\/\/\S+/gi, '').trim() || (link ? '' : text)).trim();
  return { link, words };
}
