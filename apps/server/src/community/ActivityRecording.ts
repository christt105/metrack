import type { ActivityChange } from '@metrack/domain';

export interface ActivityRecording {
  changes: readonly ActivityChange[];
  updatedAt: string;
}
