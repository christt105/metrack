import type { DateAlertKey } from '@metrack/domain';

export type NewReleaseDateAlert = DateAlertKey & { title: string; message: string; sentAt: string };
