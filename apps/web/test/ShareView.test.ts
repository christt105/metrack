import { flushPromises } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import { ApiRequestError } from '../src/api/ApiRequestError';
import { en } from '../src/i18n/messages/en';
import { readSharedContent } from '../src/logic/readSharedContent';
import ShareView from '../src/views/ShareView.vue';
import { createAppRouter } from '../src/router/createAppRouter';
import { mountWithApi } from './mountWithApi';
import { createMemoryHistory } from 'vue-router';

const MOVIE = 'https://www.themoviedb.org/movie/603';

const preview = {
  title: 'Matrix',
  originalTitle: null,
  year: 1999,
  overview: null,
  posterUrl: null,
};

async function open(query: Record<string, string>, library: Record<string, unknown>) {
  const router = createAppRouter(createMemoryHistory());
  await router.push({ path: '/share', query });
  const mounted = await mountWithApi(ShareView, { library }, {}, {}, router);
  await flushPromises();
  return mounted;
}

describe('readSharedContent', () => {
  it('finds the link in url or among the words of text', () => {
    expect(readSharedContent({ url: MOVIE, title: 'Matrix' })).toEqual({
      link: MOVIE,
      words: 'Matrix',
    });
    expect(readSharedContent({ url: '', text: `Mira ${MOVIE}` })).toEqual({
      link: MOVIE,
      words: '',
    });
    expect(readSharedContent({ text: 'Matrix' })).toEqual({ link: null, words: 'Matrix' });
    expect(readSharedContent({})).toEqual({ link: null, words: '' });
  });
});

describe('ShareView', () => {
  it('shows the resolved title and adds it only on a tap', async () => {
    const resolveLink = vi
      .fn()
      .mockResolvedValue({ type: 'movie', externalId: '603', inLibrary: null, preview });
    const addTitle = vi.fn().mockResolvedValue({ type: 'movie', id: 7 });
    const { wrapper } = await open({ text: `Mira ${MOVIE}` }, { resolveLink, addTitle });
    expect(resolveLink).toHaveBeenCalledWith(MOVIE);
    expect(wrapper.text()).toContain('Matrix');
    expect(addTitle).not.toHaveBeenCalled();
    await wrapper.get('[data-test="add-planned"]').trigger('click');
    await flushPromises();
    expect(addTitle).toHaveBeenCalledWith({ type: 'movie', externalId: '603', status: 'planned' });
    expect(wrapper.get('[data-test="added"]').attributes('href')).toBe('/movies/7');
  });

  it('opens the entry the library already holds', async () => {
    const resolveLink = vi.fn().mockResolvedValue({
      type: 'series',
      externalId: '1396',
      inLibrary: { collection: 'series', id: 4 },
      preview: null,
    });
    const { router } = await open({ url: MOVIE }, { resolveLink });
    expect(router.currentRoute.value.path).toBe('/series/4');
  });

  it('opens the search with the words a link without a title gives', async () => {
    const resolveLink = vi
      .fn()
      .mockResolvedValue({ search: { type: 'movie', q: 'the matrix', year: 1999 } });
    const search = vi.fn().mockResolvedValue({ results: [] });
    const { wrapper } = await open(
      { url: 'https://letterboxd.com/film/the-matrix-1999/' },
      { resolveLink, search },
    );
    expect(search).toHaveBeenCalledWith('movie', 'the matrix', 1999, expect.any(AbortSignal));
    expect(wrapper.get('[data-test="search-notice"]').text()).toBe(en.share.byName);
  });

  it.each([
    [422, 'unrecognized_link', en.share.unrecognized],
    [404, 'provider_not_found', en.share.notFound],
    [501, 'provider_not_configured', en.share.notConfigured],
    [502, 'provider_error', en.share.failed],
  ])('leaves a search with the shared title after a %i', async (status, code, notice) => {
    const resolveLink = vi.fn().mockRejectedValue(new ApiRequestError('no', status, code));
    const search = vi.fn().mockResolvedValue({ results: [] });
    const { wrapper } = await open({ url: MOVIE, title: 'Matrix' }, { resolveLink, search });
    expect(wrapper.get('[data-test="search-notice"]').text()).toBe(notice);
    expect(wrapper.get<HTMLInputElement>('input[type="search"]').element.value).toBe('Matrix');
    expect(search).toHaveBeenCalledWith('movie', 'Matrix', undefined, expect.any(AbortSignal));
  });

  it('is a plain search when nothing was shared', async () => {
    const { wrapper } = await open({}, {});
    expect(wrapper.find('[data-test="search-notice"]').exists()).toBe(false);
    expect(wrapper.find('form[role="search"]').exists()).toBe(true);
  });
});
