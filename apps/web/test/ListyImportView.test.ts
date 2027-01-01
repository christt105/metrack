import { flushPromises, type VueWrapper } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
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
});
