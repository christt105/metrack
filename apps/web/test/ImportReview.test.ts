import { flushPromises } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import type { ImportItem } from '@metrack/domain';
import ImportReview from '../src/components/import/ImportReview.vue';
import type { ImportReport } from '../src/logic/import/ImportReport';
import { mountWithApi } from './mountWithApi';

const report: ImportReport = {
  rows: [1, 2].map((n) => ({
    key: `m${n}`,
    title: `Movie ${n}`,
    year: null,
    seasons: [],
    added: 1,
    known: 0,
    from: null,
    to: null,
    item: { kind: 'movie', key: `m${n}`, tmdbId: n, watchedOn: null },
  })),
  upToDate: 1,
  unwatched: 0,
  favorites: 0,
  unmatched: [],
  unplaced: [],
};

const send = (apply: unknown) =>
  mountWithApi(ImportReview, { imports: { apply: apply as never } }, { report });

describe('ImportReview', () => {
  it('imports the rows left chosen and names the ones that failed', async () => {
    const apply = vi.fn(async (items: readonly ImportItem[]) => ({
      outcomes: items.map(({ key }) => ({ key, result: 'failed', added: 0, rejected: 0 })),
    }));
    const { wrapper } = await send(apply);
    expect(wrapper.get('[data-test="import-notes"]').text()).toBe(
      '1 title is already in your library.',
    );
    expect(wrapper.text()).toContain('No date');
    await wrapper.get('[data-test="import-rows"] input').setValue(false);
    await wrapper.get('[data-test="import-apply"]').trigger('click');
    await flushPromises();
    expect(apply.mock.calls[0]?.[0].map((item) => item.key)).toEqual(['m2']);
    expect(wrapper.get('[data-test="import-result"]').text()).toContain('Movie 2');
  });

  it('lets the user try again when a request fails', async () => {
    const { wrapper } = await send(vi.fn().mockRejectedValue(new Error('offline')));
    await wrapper.get('[data-test="import-apply"]').trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain('offline');
    const button = wrapper.get<HTMLButtonElement>('[data-test="import-apply"]');
    expect(button.element.disabled).toBe(false);
  });
});
