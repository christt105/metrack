import type { StartingStatus } from '@metrack/domain';

/** The tracking a title is added with. */
export interface TitleStart {
  status: StartingStatus;
  startedAt?: string;
  finishedAt?: string | null;
}
