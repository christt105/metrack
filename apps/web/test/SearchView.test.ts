import { fakeApi } from './fakeApi';
import { flushPromises } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiRequestError } from '../src/api/ApiRequestError';
import SearchView from '../src/views/SearchView.vue';
import { todayIso } from '../src/logic/todayIso';
import { Session } from '../src/auth/Session';
import { sessionKey } from '../src/auth/sessionKey';
import { mountWithApi } from './mountWithApi';

describe('SearchView', () => {
  it('explains a 501 and offers the manual form for games', async () => {
    const search = vi
      .fn()
      .mockRejectedValue(new ApiRequestError('not configured', 501, 'provider_not_configured'));
    const { wrapper } = await mountWithApi(SearchView, { library: { search } });
    const gameChip = wrapper.findAll('.types button').find((b) => b.text() === 'Game');
    await gameChip?.trigger('click');
    await wrapper.find('input[type="search"]').setValue('Hades');
    await wrapper.find('form[role="search"]').trigger('submit');
    await flushPromises();
    expect(search).toHaveBeenCalledWith('videogame', 'Hades', undefined, expect.any(AbortSignal));
    expect(wrapper.find('[role="alert"]').text()).toContain('not set up');
    expect(wrapper.text()).toContain('Add by hand');
  });

  it('offers add-by-hand after an empty search only to users who may', async () => {
    const search = vi.fn().mockResolvedValue({ results: [] });
    const run = async (role: 'normal' | 'trusted') => {
      const session = new Session(fakeApi({}));
      session.signedIn({ id: 2, name: 'U', email: null, role });
      const { wrapper } = await mountWithApi(
        SearchView,
        { library: { search } },
        {},
        { [sessionKey as symbol]: session },
      );
      await wrapper
        .findAll('.types button')
        .find((b) => b.text() === 'Game')
        ?.trigger('click');
      await wrapper.find('input[type="search"]').setValue('Hades');
      await wrapper.find('form[role="search"]').trigger('submit');
      await flushPromises();
      return wrapper.find('[data-test="manual-hint"]').text();
    };
    expect(await run('trusted')).toContain('add the title by hand');
    expect(await run('normal')).toContain('Ask the owner');
  });

  it('searches everything by default and ignores the year', async () => {
    const search = vi.fn().mockResolvedValue({ results: [] });
    const { wrapper } = await mountWithApi(SearchView, { library: { search } });
    expect(wrapper.find('.year').exists()).toBe(false);
    await wrapper.find('input[type="search"]').setValue('heat');
    await wrapper.find('form[role="search"]').trigger('submit');
    await flushPromises();
    expect(search).toHaveBeenCalledWith('all', 'heat', undefined, expect.any(AbortSignal));
  });

  describe('as you type', () => {
    afterEach(() => vi.useRealTimers());

    it('waits 400 ms, needs 3 letters and cancels the request before', async () => {
      vi.useFakeTimers();
      const signals: AbortSignal[] = [];
      const search = vi.fn((_type, _q, _year, signal: AbortSignal) => {
        signals.push(signal);
        return new Promise<{ results: [] }>(() => {});
      });
      const { wrapper } = await mountWithApi(SearchView, { library: { search } });
      const box = wrapper.find('input[type="search"]');
      await box.setValue('he');
      await vi.advanceTimersByTimeAsync(1000);
      expect(search).not.toHaveBeenCalled();

      await box.setValue('hea');
      await vi.advanceTimersByTimeAsync(399);
      expect(search).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1);
      expect(search).toHaveBeenCalledTimes(1);
      expect(search.mock.calls[0]?.[1]).toBe('hea');

      await box.setValue('heat');
      await vi.advanceTimersByTimeAsync(400);
      expect(search).toHaveBeenCalledTimes(2);
      expect(signals[0]?.aborted).toBe(true);
      expect(signals[1]?.aborted).toBe(false);
    });

    it('shows only the answer of the latest search', async () => {
      vi.useFakeTimers();
      const make = (title: string) => ({
        type: 'movie',
        provider: 'tmdb',
        externalId: title,
        title,
        originalTitle: null,
        year: null,
        overview: null,
        posterUrl: null,
        existingId: null,
      });
      const late: Array<(value: unknown) => void> = [];
      const search = vi
        .fn()
        .mockImplementationOnce(() => new Promise((resolve) => late.push(resolve)))
        .mockResolvedValueOnce({ results: [make('Heat')] });
      const { wrapper } = await mountWithApi(SearchView, { library: { search } });
      const box = wrapper.find('input[type="search"]');
      await box.setValue('hea');
      await vi.advanceTimersByTimeAsync(400);
      await box.setValue('heat');
      await vi.advanceTimersByTimeAsync(400);
      late[0]?.({ results: [make('Stale')] });
      await flushPromises();
      expect(wrapper.text()).toContain('Heat');
      expect(wrapper.text()).not.toContain('Stale');
    });
  });

  it('focuses the search box with the slash key', async () => {
    const { wrapper } = await mountWithApi(SearchView, {});
    window.dispatchEvent(new KeyboardEvent('keydown', { key: '/' }));
    expect(document.activeElement).toBe(wrapper.find('input[type="search"]').element);
    wrapper.unmount();
  });

  describe('adding from the results', () => {
    const result = (externalId: string, title: string, type = 'movie') => ({
      type,
      provider: 'tmdb',
      externalId,
      title,
      originalTitle: null,
      year: 1995,
      overview: null,
      posterUrl: null,
      existingId: null,
    });

    async function searchFor(api: object) {
      const mounted = await mountWithApi(SearchView, api);
      await mounted.wrapper.find('input[type="search"]').setValue('heat');
      await mounted.wrapper.find('form[role="search"]').trigger('submit');
      await flushPromises();
      return mounted;
    }

    async function answer(selector: string): Promise<void> {
      document.querySelector<HTMLButtonElement>(`.finish-dialog ${selector}`)!.click();
      await flushPromises();
    }

    async function complete(card: { find: (s: string) => { trigger: (e: string) => unknown } }) {
      await card.find('[data-test="add-completed"]').trigger('click');
      await flushPromises();
    }

    const oneMovie = () => ({
      library: {
        search: vi.fn().mockResolvedValue({ results: [result('9', 'Heat')] }),
        addTitle: vi.fn().mockResolvedValue({ type: 'movie', id: 12 }),
      },
    });

    it('asks for the date before adding a completed title, and can leave it undated', async () => {
      const api = oneMovie();
      const { wrapper } = await searchFor(api);
      await complete(wrapper);
      expect(api.library.addTitle).not.toHaveBeenCalled();
      await answer('[data-test="finish-undated"]');
      expect(api.library.addTitle).toHaveBeenCalledWith({
        type: 'movie',
        externalId: '9',
        status: 'completed',
        finishedAt: null,
      });
      wrapper.unmount();
    });

    it('adds nothing when the question is cancelled', async () => {
      const api = oneMovie();
      const { wrapper } = await searchFor(api);
      await complete(wrapper);
      await answer('[data-test="finish-cancel"]');
      expect(api.library.addTitle).not.toHaveBeenCalled();
      expect(document.querySelector('.finish-dialog')).toBeNull();
      wrapper.unmount();
    });

    it('adds a movie on the proposed day and stays on the page', async () => {
      const api = {
        library: {
          search: vi.fn().mockResolvedValue({ results: [result('9', 'Heat')] }),
          addTitle: vi.fn().mockResolvedValue({ type: 'movie', id: 12 }),
        },
      };
      const { wrapper, router } = await searchFor(api);
      await complete(wrapper);
      await answer('button[type="submit"]');
      expect(api.library.addTitle).toHaveBeenCalledTimes(1);
      expect(api.library.addTitle).toHaveBeenCalledWith({
        type: 'movie',
        externalId: '9',
        status: 'completed',
        finishedAt: todayIso(),
      });
      expect(router.currentRoute.value.path).toBe('/');
      const mark = wrapper.find('[data-test="added"]');
      expect(mark.text()).toContain('Added');
      expect(mark.attributes('href')).toBe('/movies/12');
    });

    it('sends the start day for watching and nothing for planned', async () => {
      const api = {
        library: {
          search: vi.fn().mockResolvedValue({ results: [result('1', 'One'), result('2', 'Two')] }),
          addTitle: vi.fn().mockResolvedValue({ type: 'movie', id: 5 }),
        },
      };
      const { wrapper } = await searchFor(api);
      const cards = wrapper.findAll('article');
      await cards[0]?.find('[data-test="add-in_progress"]').trigger('click');
      await cards[1]?.find('[data-test="add-planned"]').trigger('click');
      await flushPromises();
      expect(api.library.addTitle).toHaveBeenNthCalledWith(1, {
        type: 'movie',
        externalId: '1',
        status: 'in_progress',
        startedAt: todayIso(),
      });
      expect(api.library.addTitle).toHaveBeenNthCalledWith(2, {
        type: 'movie',
        externalId: '2',
        status: 'planned',
      });
    });

    it('adds three titles in a row without leaving the screen', async () => {
      let next = 20;
      const api = {
        library: {
          search: vi.fn().mockResolvedValue({
            results: [result('1', 'One'), result('2', 'Two', 'series'), result('3', 'Three')],
          }),
          addTitle: vi
            .fn()
            .mockImplementation(() => Promise.resolve({ type: 'movie', id: next++ })),
        },
      };
      const { wrapper, router } = await searchFor(api);
      for (const card of wrapper.findAll('article')) {
        await complete(card);
        await answer('button[type="submit"]');
      }
      expect(api.library.addTitle).toHaveBeenCalledTimes(3);
      expect(wrapper.findAll('[data-test="added"]')).toHaveLength(3);
      expect(wrapper.find('input[type="search"]').exists()).toBe(true);
      expect(router.currentRoute.value.path).toBe('/');
    });

    it('marks what the library already holds from the start', async () => {
      const api = {
        library: {
          search: vi
            .fn()
            .mockResolvedValue({ results: [{ ...result('9', 'Heat'), existingId: 4 }] }),
        },
      };
      const { wrapper } = await searchFor(api);
      expect(wrapper.find('[data-test="add-completed"]').exists()).toBe(false);
      expect(wrapper.find('[data-test="existing"]').text()).toContain('Already in the library');
    });

    it('links to the title when the server says it was already added', async () => {
      const api = {
        library: {
          search: vi.fn().mockResolvedValue({ results: [result('9', 'Heat')] }),
          addTitle: vi
            .fn()
            .mockRejectedValue(new ApiRequestError('dup', 409, 'already_added', { existingId: 7 })),
        },
      };
      const { wrapper } = await searchFor(api);
      await wrapper.find('[data-test="add-planned"]').trigger('click');
      await flushPromises();
      expect(wrapper.find('[data-test="existing"]').attributes('href')).toBe('/movies/7');
    });
  });
});
