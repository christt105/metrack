import { flushPromises } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import type { MediaSummary, SearchResult } from '@metrack/domain';
import AvatarPicker from '../src/components/AvatarPicker.vue';
import type { ApiOverrides } from './ApiOverrides';
import { mountWithApi } from './mountWithApi';

const series = {
  type: 'series',
  id: 4,
  title: 'Frieren',
  releaseDate: '2023-09-29',
  cover: null,
} as MediaSummary;

const result = (over: Partial<SearchResult>): SearchResult => ({
  type: 'movie',
  provider: 'tmdb',
  externalId: '603',
  title: 'The Matrix',
  originalTitle: null,
  year: 1999,
  overview: null,
  posterUrl: null,
  existingId: null,
  ...over,
});

const character = {
  provider: 'tvdb',
  name: 'Fern',
  url: 'https://artworks.thetvdb.com/fern.jpg',
  thumbUrl: 'https://artworks.thetvdb.com/fern.jpg',
};

function library(overrides: Record<string, unknown> = {}) {
  return {
    listMedia: vi.fn().mockResolvedValue({
      items: [series, { ...series, type: 'season', id: 9, title: 'Frieren S1' }],
      total: 2,
    }),
    search: vi.fn(async (type: string) => ({
      results:
        type === 'videogame'
          ? []
          : [result({}), result({ type: 'series', externalId: '1', existingId: 4 })],
    })),
    getDetail: vi.fn().mockResolvedValue({ tmdbId: 209867 }),
    ...overrides,
  };
}

async function searched(api: ApiOverrides) {
  const { wrapper } = await mountWithApi(AvatarPicker, api);
  await wrapper.find('input[name="avatar-search"]').setValue('frieren');
  await wrapper.find('input[name="avatar-search"]').trigger('keydown.enter');
  await flushPromises();
  return wrapper;
}

describe('AvatarPicker', () => {
  it('lists the library titles first, then the catalog ones it does not already have', async () => {
    const wrapper = await searched({ library: library() });
    const titles = wrapper.findAll('[data-test="picker-title"] .name').map((t) => t.text());
    expect(titles).toEqual(['Frieren', 'The Matrix']);
    expect(wrapper.find('[data-test="picker-library"]').text()).toContain('In your library');
  });

  it('shows the characters of a library title and picks one', async () => {
    const api = library();
    const candidates = vi.fn().mockResolvedValue({ candidates: [character], failures: [] });
    const wrapper = await searched({ library: api, avatars: { candidates } });
    await wrapper.find('[data-test="picker-title"]').trigger('click');
    await flushPromises();
    expect(api.getDetail).toHaveBeenCalledWith('series', 4);
    expect(candidates).toHaveBeenCalledWith('series', 209867);
    const button = wrapper.find('[data-test="avatar-candidate"]');
    expect(button.text()).toBe('Fern');
    await button.trigger('click');
    expect(wrapper.emitted('pick')).toEqual([[character.url]]);
  });

  it('asks for a catalog title by its provider id and says when it has no images', async () => {
    const api = library();
    const candidates = vi.fn().mockResolvedValue({
      candidates: [],
      failures: [{ provider: 'tvdb', error: 'down' }],
    });
    const wrapper = await searched({ library: api, avatars: { candidates } });
    await wrapper.findAll('[data-test="picker-title"]')[1]!.trigger('click');
    await flushPromises();
    expect(candidates).toHaveBeenCalledWith('movie', 603);
    expect(api.getDetail).not.toHaveBeenCalled();
    expect(wrapper.find('[data-test="picker-empty"]').exists()).toBe(true);
    expect(wrapper.text()).toContain('TheTVDB: down');
    await wrapper.find('[data-test="picker-back"]').trigger('click');
    expect(wrapper.findAll('[data-test="picker-title"]')).toHaveLength(2);
  });

  it('shows a title with no provider id as having no images', async () => {
    const candidates = vi.fn();
    const wrapper = await searched({
      library: library({ getDetail: vi.fn().mockResolvedValue({ tmdbId: null }) }),
      avatars: { candidates },
    });
    await wrapper.find('[data-test="picker-title"]').trigger('click');
    await flushPromises();
    expect(candidates).not.toHaveBeenCalled();
    expect(wrapper.find('[data-test="picker-empty"]').exists()).toBe(true);
  });

  it('shows loading and then the error of a failed request', async () => {
    let fail: (cause: Error) => void = () => {};
    const candidates = vi.fn(() => new Promise<never>((_, reject) => (fail = reject)));
    const wrapper = await searched({ library: library(), avatars: { candidates } });
    await wrapper.find('[data-test="picker-title"]').trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain('Looking for images...');
    fail(new Error('boom'));
    await flushPromises();
    expect(wrapper.find('[role="alert"]').exists()).toBe(true);
    expect(wrapper.text()).not.toContain('Looking for images...');
  });

  it('says when no title matches', async () => {
    const wrapper = await searched({
      library: library({
        listMedia: vi.fn().mockResolvedValue({ items: [], total: 0 }),
        search: vi.fn().mockResolvedValue({ results: [] }),
      }),
    });
    expect(wrapper.find('[data-test="picker-no-titles"]').exists()).toBe(true);
  });

  it('closes', async () => {
    const { wrapper } = await mountWithApi(AvatarPicker, {});
    await wrapper.find('[data-test="picker-close"]').trigger('click');
    expect(wrapper.emitted('close')).toHaveLength(1);
  });
});
