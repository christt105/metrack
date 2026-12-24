import type { NotifyOptions } from '../notify/NotifyOptions.js';

/** A notification of the community, ready to send. */
export interface CommunityPush {
  title: string;
  body: string;
  options: Pick<NotifyOptions, 'url' | 'tag' | 'imageUrl'>;
}
