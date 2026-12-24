import { describe, expect, it } from 'vitest';
import { CommunityNewsClaimer } from '../src/community/CommunityNewsClaimer.js';
import { CommunityPushJob } from '../src/community/CommunityPushJob.js';
import { isCommunityQuietTime } from '../src/community/isCommunityQuietTime.js';
import type { CommunityPushRepository } from '../src/storage/repositories/CommunityPushRepository.js';

const DAYS = [
  ['the day before summer time', '2026-03-28', 8, 22],
  ['the day summer time starts', '2026-03-29', 7, 21],
  ['the day before winter time', '2026-10-24', 7, 21],
  ['the day winter time starts', '2026-10-25', 8, 22],
] as const;

const time = (day: string, hour: number, offset = 0): Date =>
  new Date(Date.parse(`${day}T${String(hour).padStart(2, '0')}:00:00.000Z`) + offset);

describe('isCommunityQuietTime', () => {
  it.each(DAYS)(
    'is over at 9:00 and starts at 23:00 in Madrid on %s',
    (_name, day, nine, eleven) => {
      expect(isCommunityQuietTime(time(day, nine, -1))).toBe(true);
      expect(isCommunityQuietTime(time(day, nine))).toBe(false);
      expect(isCommunityQuietTime(time(day, eleven, -1))).toBe(false);
      expect(isCommunityQuietTime(time(day, eleven))).toBe(true);
    },
  );

  it('keeps the job from reading the database at night', async () => {
    let reads = 0;
    const repository = {
      nextFeedback: async () => void (reads += 1),
      nextActivity: async () => undefined,
    } as unknown as CommunityPushRepository;
    const job = new CommunityPushJob(new CommunityNewsClaimer(repository), () => ({
      deliver: async () => ({ devices: 0, delivered: 0 }),
    }));
    for (const [, day, nine] of DAYS) {
      reads = 0;
      expect(await job.run(time(day, nine, -1), 1)).toEqual({ processed: 0, more: false });
      expect(reads).toBe(0);
      await job.run(time(day, nine), 1);
      expect(reads).toBe(1);
    }
  });
});
