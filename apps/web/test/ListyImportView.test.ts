import { flushPromises, type VueWrapper } from '@vue/test-utils';
import type { ImportApplyResponse, ImportWorkMatch } from '@metrack/domain';
import { describe, expect, it, vi } from 'vitest';
import { ApiRequestError } from '../src/api/ApiRequestError';
import ImportPanel from '../src/components/import/ImportPanel.vue';
import ListyImportView from '../src/views/ListyImportView.vue';
import { fakeListyApi } from './listyFixtures';
import { mountWithApi } from './mountWithApi';

const listy = (type: string, items: unknown[]): string =>
  JSON.stringify({ engine_version: 25, appLocale: 'es-ES', lists: [{ type, items }] });

const MOVIES = listy('Movies', [
  {
    title: 'Paper Lantern',
    marked: true,
    dateDone: '3/4/26 21:00:00',
    url: 'https://www.themoviedb.org/movie/900',
  },
]);
const SERIES = listy('TV Shows', [
  {
    title: 'Harbour Lights',
    marked: true,
    dateDone: '9/1/26 21:00:00',
    url: 'https://www.themoviedb.org/tv/700-harbour-lights',
    attributes: [],
  },
]);

async function choose(wrapper: VueWrapper, ...contents: string[]): Promise<void> {
  const input = wrapper.get<HTMLInputElement>('[data-test="listy-file"]');
  const files = contents.map((content, i) => new File([content], `list${i}.listy`));
  Object.defineProperty(input.element, 'files', { value: files, configurable: true });
  await input.trigger('change');
  await vi.waitFor(async () => {
    await flushPromises();
    const settled = '[data-test="import-summary"], [data-test="listy-problem"]';
    expect(wrapper.find(settled).exists()).toBe(true);
  });
}

async function setUp() {
  const apply = vi.fn();
  const imports = { ...fakeListyApi(), apply };
  const { wrapper } = await mountWithApi(ListyImportView, { imports });
  return { wrapper: wrapper as VueWrapper, apply };
}

describe('ListyImportView', () => {
  it('reads several files at once and says which episodes are deduced', async () => {
    const { wrapper, apply } = await setUp();
    await choose(wrapper, MOVIES, SERIES);
    expect(wrapper.get('[data-test="import-summary"]').text()).toBe(
      '2 titles to import, with 5 viewings.',
    );
    expect(wrapper.get('[data-test="import-deduced"]').text()).toContain('2026-01-09');
    expect(apply).not.toHaveBeenCalled();
  });

  it('says which file cannot be read', async () => {
    const { wrapper } = await setUp();
    await choose(wrapper, MOVIES, '{}');
    expect(wrapper.get('[data-test="listy-problem"]').text()).toContain('list1.listy');
  });

  it('is linked from the imports panel', async () => {
    const { wrapper } = await mountWithApi(ImportPanel, {}, { available: true });
    expect(wrapper.find('[data-test="listy-import-link"]').exists()).toBe(true);
  });

  it('does not report covers that could not be copied as a failed import', async () => {
    const imports = {
      ...fakeListyApi(),
      matchWork: vi.fn(async (): Promise<ImportWorkMatch> => ({
        result: 'found',
        pick: {
          certainty: 'sure',
          candidate: {
            externalId: '1',
            entryId: null,
            titles: ['Glass Garden'],
            year: 2019,
            authors: [],
            library: null,
          },
        },
      })),
      apply: vi.fn(async (): Promise<ImportApplyResponse> => ({
        outcomes: [
          { key: 'game-1', result: 'imported', added: 0, changed: true, rejected: 0, entryId: 3 },
        ],
      })),
      artwork: vi.fn(async () => {
        throw new ApiRequestError('No covers', 500, 'internal');
      }),
    };
    const { wrapper } = await mountWithApi(ListyImportView, { imports });
    const games = listy('Videogames', [
      {
        title: 'Glass Garden',
        marked: true,
        url: '',
        attributes: [{ key: 'DATE', value: '2019' }],
      },
    ]);
    await choose(wrapper as VueWrapper, games);
    await wrapper.get('[data-test="import-apply"]').trigger('click');
    await flushPromises();
    expect(imports.artwork).toHaveBeenCalled();
    expect(wrapper.get('[data-test="import-result"]').text()).toContain('Done: 1 title imported.');
    expect(wrapper.find('[data-test="import-artwork-pending"]').exists()).toBe(true);
    expect(wrapper.text()).not.toContain('No covers');
    expect(wrapper.find('[role="alert"]').exists()).toBe(false);
  });
});
