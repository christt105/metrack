import { enableAutoUnmount, DOMWrapper, flushPromises } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import type { AnyDetail } from '../src/api/AnyDetail';
import QuickActions from '../src/components/QuickActions.vue';
import { mountWithApi } from './mountWithApi';
import { pickDate } from './pickDate';

const tracking = {
  id: 4,
  title: 'Heat',
  status: 'in_progress',
  startedAt: null,
  finishedAt: null,
  rating: null,
  review: null,
  rewatches: [],
  pendingReview: false,
};

const game = {
  ...tracking,
  timeSpentMinutes: null,
  achievementUnlocks: ['2021-03-02', '2022-07-09', '2020-01-01'],
  achievementsLastUnlockedAt: '2022-07-09',
};

enableAutoUnmount(afterEach);
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 10, 16, 12));
});
afterEach(() => vi.useRealTimers());

async function complete(collection: string, detail: object) {
  const patch: Mock = vi.fn().mockResolvedValue({ ...detail, status: 'completed' });
  const { wrapper } = await mountWithApi(
    QuickActions,
    { library: { patch: patch as never } },
    { collection, detail: detail as AnyDetail },
  );
  await wrapper.find('select').setValue('completed');
  await flushPromises();
  return { wrapper, patch };
}

const dialog = () => document.body.querySelector<HTMLDialogElement>('.finish-dialog');
const field = () => new DOMWrapper(dialog()!.querySelector('input')!);
const shown = () => (field().element as HTMLInputElement).value;

async function press(selector: string): Promise<void> {
  dialog()!.querySelector<HTMLButtonElement>(selector)!.click();
  await flushPromises();
}

async function confirm(): Promise<void> {
  await new DOMWrapper(dialog()!.querySelector('form')!).trigger('submit');
  await flushPromises();
}

describe('completing a title without a finish date', () => {
  it('asks before saving anything and leaves the status as it was', async () => {
    const { wrapper, patch } = await complete('movies', tracking);
    expect(dialog()).not.toBeNull();
    expect(patch).not.toHaveBeenCalled();
    expect(wrapper.find('select').element.value).toBe('in_progress');
  });

  it.each(['movies', 'seasons', 'books'])('proposes today for %s', async (collection) => {
    const { patch } = await complete(collection, tracking);
    expect(shown()).toContain('16');
    await confirm();
    expect(patch).toHaveBeenCalledWith(
      collection,
      4,
      { status: 'completed', finishedAt: '2026-11-16' },
      {},
    );
  });

  it('saves the date the user picks instead of today', async () => {
    const { patch } = await complete('movies', tracking);
    await pickDate(field(), '2024-02-29');
    await confirm();
    expect(patch).toHaveBeenCalledWith(
      'movies',
      4,
      { status: 'completed', finishedAt: '2024-02-29' },
      {},
    );
  });

  it('can leave the title without a date', async () => {
    const { patch } = await complete('movies', tracking);
    await press('[data-test="finish-undated"]');
    expect(patch).toHaveBeenCalledWith('movies', 4, { status: 'completed', finishedAt: null }, {});
    expect(dialog()).toBeNull();
  });

  it('saves nothing when cancelled', async () => {
    const { patch } = await complete('movies', tracking);
    await press('[data-test="finish-cancel"]');
    expect(patch).not.toHaveBeenCalled();
    expect(dialog()).toBeNull();
  });

  it('proposes the last achievement unlock of a game', async () => {
    const { patch } = await complete('games', game);
    expect(dialog()!.textContent).toContain('last unlocked achievement');
    await confirm();
    expect(patch).toHaveBeenCalledWith(
      'games',
      4,
      { status: 'completed', finishedAt: '2022-07-09' },
      {},
    );
  });

  it('proposes today for a game without achievements', async () => {
    const { patch } = await complete('games', {
      ...game,
      achievementUnlocks: null,
      achievementsLastUnlockedAt: null,
    });
    expect(dialog()!.textContent).not.toContain('achievement');
    await confirm();
    expect(patch).toHaveBeenCalledWith(
      'games',
      4,
      { status: 'completed', finishedAt: '2026-11-16' },
      {},
    );
  });

  it('refuses a date before the start', async () => {
    const { patch } = await complete('games', { ...game, startedAt: '2023-01-01' });
    expect(dialog()!.querySelector('[role="alert"]')?.textContent).toContain('start date');
    await confirm();
    expect(patch).not.toHaveBeenCalled();
    await press('[data-test="finish-undated"]');
    expect(patch).toHaveBeenCalledWith('games', 4, { status: 'completed', finishedAt: null }, {});
  });

  it('does not ask when the title already has a finish date', async () => {
    const { patch } = await complete('movies', { ...tracking, finishedAt: '2025-01-01' });
    expect(dialog()).toBeNull();
    expect(patch).toHaveBeenCalledWith('movies', 4, { status: 'completed' }, {});
  });
});
