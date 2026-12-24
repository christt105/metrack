import { describe, expect, it } from 'vitest';
import type { CommunityPushJob } from '../src/community/CommunityPushJob.js';
import {
  CommunityPushScheduler,
  HOME_COMMUNITY_PUSHES,
} from '../src/community/CommunityPushScheduler.js';

describe('CommunityPushScheduler', () => {
  it('sends what is pending, one pass at a time, and logs a failure', async () => {
    const errors: string[] = [];
    const limits: number[] = [];
    let release = () => {};
    let failing = false;
    const job = {
      run: async (_now: Date, limit: number) => {
        limits.push(limit);
        if (failing) throw new Error('disk full');
        await new Promise<void>((resolve) => (release = resolve));
        return { processed: 3, more: false };
      },
    } as unknown as CommunityPushJob;
    const scheduler = new CommunityPushScheduler(job, {
      info: () => {},
      error: (message) => errors.push(message),
    });
    const first = scheduler.tick();
    expect(await scheduler.tick()).toBe(0);
    release();
    expect(await first).toBe(3);
    expect(limits).toEqual([HOME_COMMUNITY_PUSHES]);
    failing = true;
    expect(await scheduler.tick()).toBe(0);
    expect(errors).toEqual(['community notifications failed: disk full']);
  });
});
