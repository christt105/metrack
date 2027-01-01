import type { ApiOverrides } from './ApiOverrides';
import { flushPromises } from '@vue/test-utils';
import { RouterView } from 'vue-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AnyDetail } from '../src/api/AnyDetail';
import { Session } from '../src/auth/Session';
import { sessionKey } from '../src/auth/sessionKey';
import { ReviewDrafts } from '../src/logic/review/ReviewDrafts';
import { reviewDraftsKey } from '../src/logic/review/reviewDraftsKey';
import { fakeApi } from './fakeApi';
import { mountWithApi } from './mountWithApi';
import { pickDate } from './pickDate';

const movie = {
  id: 4,
  tmdbId: 10,
  jellyfinId: null,
  title: 'Heat',
  originalTitle: null,
  releaseDate: null,
  overview: null,
  genres: [],
  cast: [],
  director: null,
  follow: false,
  status: 'completed',
  startedAt: '2026-01-01',
  finishedAt: '2026-01-02',
  rating: 5,
  review: null,
  rewatches: [],
  pendingReview: false,
  note: null,
  slug: null,
  tags: [],
  cover: null,
  banner: null,
  editedFields: ['title'],
  fetchedAt: null,
} as unknown as AnyDetail;

const series = {
  id: 9,
  tmdbId: 1,
  tvdbId: null,
  jellyfinId: null,
  title: 'The Wire',
  originalTitle: null,
  firstAirDate: null,
  genres: [],
  cast: [],
  overview: null,
  review: null,
  note: null,
  slug: null,
  tags: [],
  seasons: [],
  editedFields: [],
} as unknown as AnyDetail;

const EMPTY_EPISODES = {
  seasonId: 30,
  source: 'tmdb',
  fetchedAt: null,
  complete: true,
  episodeCount: 0,
  watchedCount: 0,
  episodes: [],
};

const mounted: { unmount: () => void }[] = [];

async function open(
  api: ApiOverrides,
  path = '/movies/4/edit',
  from = '/movies/4',
  provide: Record<symbol, unknown> = {},
) {
  const result = await mountWithApi(RouterView, api, {}, provide);
  mounted.push(result.wrapper);
  await result.router.push(from);
  await result.router.push(path);
  await flushPromises();
  return result;
}

const footerButtons = (wrapper: Awaited<ReturnType<typeof open>>['wrapper']) => ({
  save: wrapper.find('.bar button.primary'),
  count: wrapper.find('.bar__count'),
});

afterEach(() => {
  vi.unstubAllGlobals();
  for (const wrapper of mounted.splice(0)) wrapper.unmount();
});

describe('MediaEditView', () => {
  it('renders the sections in order', async () => {
    const { wrapper } = await open({ library: { getDetail: vi.fn().mockResolvedValue(movie) } });
    const legends = wrapper.findAll('fieldset legend').map((l) => l.text());
    expect(legends).toEqual(['Your tracking', 'Your notes', 'Title details', 'Identifiers']);
    expect(wrapper.find('h1').text()).toBe('Edit Heat');
    expect(wrapper.find('details').exists()).toBe(false);
  });

  it('has no tracking section for a series and keeps its review under notes', async () => {
    const { wrapper } = await open(
      { library: { getDetail: vi.fn().mockResolvedValue(series) } },
      '/series/9/edit',
      '/series/9',
    );
    const legends = wrapper.findAll('fieldset legend').map((l) => l.text());
    expect(legends).toEqual(['Your notes', 'Title details', 'Identifiers']);
    expect(wrapper.find('fieldset[data-section="notes"] #field-review').exists()).toBe(true);
    expect(wrapper.find('#field-pendingReview').exists()).toBe(false);
  });

  it.each([
    [null, 'yes', true],
    [null, 'no', false],
    [true, '', null],
    [false, 'yes', true],
  ])('edits the anime answer from %s to "%s"', async (stored, picked, sent) => {
    const detail = { ...series, animeOverride: stored };
    const patch = vi.fn().mockResolvedValue(detail);
    const { wrapper } = await open(
      { library: { getDetail: vi.fn().mockResolvedValue(detail), patch } },
      '/series/9/edit',
      '/series/9',
    );
    const select = wrapper.find<HTMLSelectElement>('#field-animeOverride');
    expect(select.findAll('option').map((o) => o.text())).toEqual([
      'Automatic',
      'Anime',
      'Not anime',
    ]);
    expect(select.element.value).toBe(stored === null ? '' : stored ? 'yes' : 'no');
    await select.setValue(picked);
    await wrapper.find('form').trigger('submit');
    await flushPromises();
    expect(patch).toHaveBeenCalledWith('series', 9, { animeOverride: sent }, {});
  });

  it('offers only valid status transitions', async () => {
    const { wrapper } = await open({ library: { getDetail: vi.fn().mockResolvedValue(movie) } });
    const options = wrapper.findAll('#field-status option').map((o) => o.attributes('value'));
    expect(options).toEqual(['in_progress', 'completed']);
  });

  it('disables Save until something changes and counts the changes', async () => {
    const { wrapper } = await open({ library: { getDetail: vi.fn().mockResolvedValue(movie) } });
    const { save, count } = footerButtons(wrapper);
    expect(save.attributes('disabled')).toBeDefined();
    expect(count.text()).toBe('No changes');
    await wrapper.find('#field-rating [data-rating="7"]').trigger('click');
    expect(count.text()).toBe('1 change');
    await wrapper.find('#field-slug').setValue('heat');
    expect(count.text()).toBe('2 changes');
    expect(save.attributes('disabled')).toBeUndefined();
  });

  it('sends only the changed fields and goes back to the detail page', async () => {
    const patch = vi.fn().mockResolvedValue(movie);
    const { wrapper, router } = await open({
      library: { getDetail: vi.fn().mockResolvedValue(movie), patch },
    });
    Object.defineProperty(router.options.history, 'state', { value: { back: '/movies/4' } });
    const back = vi.spyOn(router, 'back').mockImplementation(() => undefined);
    await wrapper.find('#field-rating [data-rating="7"]').trigger('click');
    await wrapper.find('form').trigger('submit');
    await flushPromises();
    expect(patch).toHaveBeenCalledWith('movies', 4, { rating: 7 }, {});
    expect(back).toHaveBeenCalled();
  });

  it('writes the review in the review editor, recovers its draft and forgets it once saved', async () => {
    const items = new Map<string, string>();
    const drafts = new ReviewDrafts({
      getItem: (key) => items.get(key) ?? null,
      setItem: (key, value) => void items.set(key, value),
      removeItem: (key) => void items.delete(key),
    });
    drafts.write('metrack.reviewDraft.1.movies.4', 'Unsaved thoughts');
    const session = new Session(fakeApi({}));
    session.signedIn({ id: 1, name: 'Owner', email: null, role: 'owner' });
    const patch = vi.fn().mockResolvedValue(movie);
    const { wrapper } = await open(
      { library: { getDetail: vi.fn().mockResolvedValue(movie), patch } },
      '/movies/4/edit',
      '/movies/4',
      { [sessionKey as symbol]: session, [reviewDraftsKey as symbol]: drafts },
    );
    expect(wrapper.find('[data-test="attach"]').exists()).toBe(true);
    expect((wrapper.get('#field-review').element as HTMLTextAreaElement).value).toBe(
      'Unsaved thoughts',
    );
    const { save, count } = footerButtons(wrapper);
    expect(count.text()).toBe('1 change');
    expect(save.attributes('disabled')).toBeUndefined();
    await wrapper.find('form').trigger('submit');
    await flushPromises();
    expect(patch).toHaveBeenCalledWith('movies', 4, { review: 'Unsaved thoughts' }, {});
    expect(drafts.read('metrack.reviewDraft.1.movies.4')).toBeNull();
  });

  it('replaces the edit entry when it was opened directly', async () => {
    const { wrapper, router } = await open(
      {
        library: {
          getDetail: vi.fn().mockResolvedValue(movie),
          patch: vi.fn().mockResolvedValue(movie),
        },
      },
      '/movies/4/edit',
      '/',
    );
    await wrapper.find('#field-slug').setValue('heat');
    await wrapper.find('form').trigger('submit');
    await flushPromises();
    expect(router.currentRoute.value.path).toBe('/movies/4');
  });

  it('sends the pending review checkbox as pendingReview', async () => {
    const pending = { ...movie, pendingReview: true } as AnyDetail;
    const patch = vi.fn().mockResolvedValue(movie);
    const { wrapper } = await open({
      library: { getDetail: vi.fn().mockResolvedValue(pending), patch },
    });
    const box = wrapper.find('#field-pendingReview');
    expect((box.element as HTMLInputElement).checked).toBe(true);
    await box.setValue(false);
    expect(footerButtons(wrapper).count.text()).toBe('1 change');
    await wrapper.find('form').trigger('submit');
    await flushPromises();
    expect(patch).toHaveBeenCalledWith('movies', 4, { pendingReview: false }, {});
  });

  it('releases an edited field only when saving, and can undo it', async () => {
    const unmarkEdited = vi.fn().mockResolvedValue(undefined);
    const patch = vi.fn();
    const { wrapper } = await open({
      library: { getDetail: vi.fn().mockResolvedValue(movie), unmarkEdited, patch },
    });
    const toggle = wrapper.find('.field .below button');
    await toggle.trigger('click');
    expect(unmarkEdited).not.toHaveBeenCalled();
    expect(footerButtons(wrapper).count.text()).toBe('1 change');
    await toggle.trigger('click');
    expect(footerButtons(wrapper).count.text()).toBe('No changes');
    await toggle.trigger('click');
    await wrapper.find('form').trigger('submit');
    await flushPromises();
    expect(patch).not.toHaveBeenCalled();
    expect(unmarkEdited).toHaveBeenCalledWith('movies', 4, 'title');
  });

  it('shows a field problem and does not save', async () => {
    const patch = vi.fn();
    const { wrapper } = await open({
      library: { getDetail: vi.fn().mockResolvedValue(movie), patch },
    });
    await wrapper.find('#field-title').setValue('');
    await wrapper.find('form').trigger('submit');
    await flushPromises();
    expect(patch).not.toHaveBeenCalled();
    expect(wrapper.find('.problem').exists()).toBe(true);
  });

  it('asks before leaving with unsaved changes', async () => {
    const confirm = vi.fn().mockReturnValue(false);
    vi.stubGlobal('confirm', confirm);
    const { wrapper, router } = await open({
      library: { getDetail: vi.fn().mockResolvedValue(movie) },
    });
    await wrapper.find('#field-slug').setValue('heat');
    await router.push('/watchlist');
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining('unsaved changes'));
    expect(router.currentRoute.value.path).toBe('/movies/4/edit');
    confirm.mockReturnValue(true);
    await router.push('/watchlist');
    expect(router.currentRoute.value.path).toBe('/watchlist');
  });

  it('does not ask when nothing changed, nor after saving', async () => {
    const confirm = vi.fn().mockReturnValue(true);
    vi.stubGlobal('confirm', confirm);
    const { wrapper, router } = await open({
      library: {
        getDetail: vi.fn().mockResolvedValue(movie),
        patch: vi.fn().mockResolvedValue(movie),
      },
    });
    await wrapper.find('#field-slug').setValue('heat');
    await wrapper.find('form').trigger('submit');
    await flushPromises();
    expect(confirm).not.toHaveBeenCalled();
    expect(router.currentRoute.value.path).toBe('/movies/4');
  });

  it('warns on page unload only while dirty', async () => {
    const { wrapper } = await open({ library: { getDetail: vi.fn().mockResolvedValue(movie) } });
    const clean = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(clean);
    expect(clean.defaultPrevented).toBe(false);
    await wrapper.find('#field-slug').setValue('heat');
    const dirty = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(dirty);
    expect(dirty.defaultPrevented).toBe(true);
    wrapper.unmount();
    const gone = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(gone);
    expect(gone.defaultPrevented).toBe(false);
  });

  describe('completing without a finish date', () => {
    const unfinished = {
      ...movie,
      status: 'in_progress',
      finishedAt: null,
    } as unknown as AnyDetail;

    async function completeInForm(date?: string) {
      const patch = vi.fn().mockResolvedValue(unfinished);
      const { wrapper } = await open({
        library: { getDetail: vi.fn().mockResolvedValue(unfinished), patch },
      });
      await wrapper.find('#field-status').setValue('completed');
      if (date) await pickDate(wrapper.find('#field-finishedAt'), date);
      await wrapper.find('#edit-form').trigger('submit');
      await flushPromises();
      return patch;
    }

    const press = async (selector: string) => {
      document.querySelector<HTMLButtonElement>(`.finish-dialog ${selector}`)!.click();
      await flushPromises();
    };

    it('asks for the date on save and sends the chosen answer', async () => {
      const patch = await completeInForm();
      expect(patch).not.toHaveBeenCalled();
      await press('[data-test="finish-undated"]');
      expect(patch).toHaveBeenCalledWith(
        'movies',
        4,
        { status: 'completed', finishedAt: null },
        {},
      );
    });

    it('keeps the form unsaved when the question is cancelled', async () => {
      const patch = await completeInForm();
      await press('[data-test="finish-cancel"]');
      expect(patch).not.toHaveBeenCalled();
      expect(document.querySelector('.finish-dialog')).toBeNull();
    });

    it('does not ask when the form already has a date', async () => {
      const patch = await completeInForm('2026-02-03');
      expect(document.querySelector('.finish-dialog')).toBeNull();
      expect(patch).toHaveBeenCalledWith(
        'movies',
        4,
        { status: 'completed', finishedAt: '2026-02-03' },
        {},
      );
    });
  });

  describe('season dates', () => {
    const season = {
      id: 30,
      seriesId: 9,
      number: 1,
      status: 'completed',
      startedAt: '2026-01-01',
      finishedAt: '2026-01-09',
      rewatches: [],
      editedFields: [],
    } as unknown as AnyDetail;

    it('shows the dates read-only with a hint when they come from the episodes', async () => {
      const { wrapper } = await open(
        {
          library: { getDetail: vi.fn().mockResolvedValue(season) },
          seasons: {
            seasonEpisodes: vi.fn().mockResolvedValue({ ...EMPTY_EPISODES, datesDerived: true }),
          },
        },
        '/seasons/30/edit',
        '/seasons/30',
      );
      const started = wrapper.find('#field-startedAt');
      expect((started.element as HTMLInputElement).disabled).toBe(true);
      expect((wrapper.find('#field-finishedAt').element as HTMLInputElement).disabled).toBe(true);
      expect(wrapper.text()).toContain('calculated from the episodes');
    });

    it('saves a picked date when the dates are not derived from episodes', async () => {
      const patch = vi.fn().mockResolvedValue(season);
      const { wrapper } = await open(
        {
          library: { getDetail: vi.fn().mockResolvedValue(season), patch },
          seasons: {
            seasonEpisodes: vi.fn().mockResolvedValue({ ...EMPTY_EPISODES, datesDerived: false }),
          },
        },
        '/seasons/30/edit',
        '/seasons/30',
      );
      expect((wrapper.find('#field-startedAt').element as HTMLInputElement).disabled).toBe(false);
      expect(wrapper.text()).not.toContain('calculated from the episodes');
      await pickDate(wrapper.get('#field-finishedAt'), '2026-01-12');
      await wrapper.get('form').trigger('submit');
      await flushPromises();
      expect(patch).toHaveBeenCalledWith('seasons', 30, { finishedAt: '2026-01-12' }, {});
    });
  });

  describe('focus from a notification', () => {
    afterEach(() => {
      Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
    });

    it('scrolls to the review and focuses it when the address asks for it', async () => {
      const scrolled = vi.fn();
      Element.prototype.scrollIntoView = scrolled;
      const { wrapper } = await open(
        { library: { getDetail: vi.fn().mockResolvedValue({ ...movie, pendingReview: true }) } },
        '/movies/4/edit?focus=review',
      );
      await flushPromises();
      const review = wrapper.get('#field-review').element;
      expect(document.activeElement).toBe(review);
      expect(scrolled).toHaveBeenCalledTimes(1);
      expect(scrolled.mock.contexts[0]).toBe(review);
    });

    it('focuses nothing without the parameter or with another field', async () => {
      Element.prototype.scrollIntoView = vi.fn();
      for (const path of ['/movies/4/edit', '/movies/4/edit?focus=title']) {
        const { wrapper } = await open(
          { library: { getDetail: vi.fn().mockResolvedValue(movie) } },
          path,
        );
        await flushPromises();
        expect(document.activeElement).not.toBe(wrapper.get('#field-review').element);
        wrapper.unmount();
        mounted.pop();
      }
      expect(Element.prototype.scrollIntoView).not.toHaveBeenCalled();
    });
  });

  describe('time spent', () => {
    const game = { ...movie, id: 8, parentId: null, parent: null, dlcs: [], timeSpentMinutes: 90 };

    it('links to the time section of the title instead of offering a field', async () => {
      const { wrapper } = await open(
        { library: { getDetail: vi.fn().mockResolvedValue(game) } },
        '/games/8/edit',
        '/games/8',
      );
      expect(wrapper.find('#field-timeSpentMinutes').exists()).toBe(false);
      const link = wrapper.get('[data-test="time-link"]');
      expect(link.attributes('href')).toBe('/games/8#time-spent');
      expect(wrapper.text()).toContain('Time is recorded on the page of this title');
    });

    it('offers no time link for a movie', async () => {
      const { wrapper } = await open(
        { library: { getDetail: vi.fn().mockResolvedValue(movie) } },
        '/movies/1/edit',
        '/movies/1',
      );
      expect(wrapper.find('[data-test="time-link"]').exists()).toBe(false);
    });
  });
});
