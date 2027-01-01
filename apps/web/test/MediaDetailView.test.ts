import type { ApiOverrides } from './ApiOverrides';
import { flushPromises } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import type { PublicPage } from '@metrack/domain';
import MediaDetailView from '../src/views/MediaDetailView.vue';
import { Session } from '../src/auth/Session';
import { sessionKey } from '../src/auth/sessionKey';
import { fakeApi } from './fakeApi';
import { mountWithApi } from './mountWithApi';

const noEntries = { entries: [], totalMinutes: null, unplacedMinutes: null, undatedMinutes: null };

const movie = {
  id: 4,
  tmdbId: 10,
  title: 'Heat',
  genres: [],
  cast: [],
  follow: false,
  status: 'completed',
  rating: 5,
  review: null,
  rewatches: [],
  pendingReview: false,
  tags: [],
  originalLanguage: null,
  animeOverride: null,
  cover: null,
  banner: null,
  editedFields: [],
  fetchedAt: null,
};

describe('MediaDetailView', () => {
  it('links to the edit route and holds no form', async () => {
    const { wrapper } = await mountWithApi(
      MediaDetailView,
      { library: { getDetail: vi.fn().mockResolvedValue(movie) } },
      { collection: 'movies', id: 4 },
    );
    await flushPromises();
    expect(wrapper.find('a[href="/movies/4/edit"]').exists()).toBe(true);
    expect(wrapper.find('form.entity-form').exists()).toBe(false);
    expect(wrapper.find('#edit').exists()).toBe(false);
  });

  it('opens the metadata source in a new tab when the movie has a provider id', async () => {
    const linked = await mountDetail('movies', movie);
    await flushPromises();
    const link = linked.wrapper.get('a.source-link');
    expect(link.text()).toBe('View on TMDB');
    expect(link.attributes()).toMatchObject({
      href: 'https://www.themoviedb.org/movie/10',
      target: '_blank',
      rel: 'noopener noreferrer',
    });

    const unlinked = await mountDetail('movies', { ...movie, tmdbId: null });
    await flushPromises();
    expect(unlinked.wrapper.find('a.source-link').exists()).toBe(false);
  });

  const series = {
    ...movie,
    id: 7,
    tmdbId: 20,
    title: 'Dark',
    seasons: [{ id: 70, number: 1, tmdbSeasonNumber: 1, status: 'planned', rating: null }],
  };
  it('waits for the current detail before showing a source link after navigation', async () => {
    let resolve!: (value: typeof series) => void;
    const next = new Promise<typeof series>((done) => {
      resolve = done;
    });
    const getDetail = vi.fn().mockResolvedValueOnce(movie).mockReturnValueOnce(next);
    const { wrapper } = await mountDetail('movies', movie, { library: { getDetail } });
    await flushPromises();
    expect(wrapper.get('a.source-link').attributes('href')).toBe(
      'https://www.themoviedb.org/movie/10',
    );

    await wrapper.setProps({ collection: 'series', id: series.id });
    expect(wrapper.find('a.source-link').exists()).toBe(false);

    resolve(series);
    await flushPromises();
    expect(wrapper.get('a.source-link').attributes('href')).toBe(
      'https://www.themoviedb.org/tv/20',
    );
  });

  const season = { ...movie, id: 70, seriesId: 7, number: 1, title: null };
  const groups = (wrapper: { findAll: (s: string) => { text: () => string }[] }) =>
    wrapper.findAll('.manage h3').map((h) => h.text());

  async function mountDetail(collection: string, detail: object, extra: ApiOverrides = {}) {
    return mountWithApi(
      MediaDetailView,
      {
        timeEntries: { list: vi.fn().mockResolvedValue(noEntries) },
        ...extra,
        library: { getDetail: vi.fn().mockResolvedValue(detail), ...extra.library },
      },
      { collection, id: (detail as { id: number }).id },
    );
  }

  it('lists the manage groups of a movie in order', async () => {
    const { wrapper } = await mountDetail('movies', movie);
    await flushPromises();
    expect(wrapper.find('details.advanced').exists()).toBe(false);
    expect(groups(wrapper)).toEqual(['Rewatches', 'Images', 'Metadata', 'Danger zone']);
  });

  it('lists the manage groups of a series in order', async () => {
    const { wrapper } = await mountDetail('series', series);
    await flushPromises();
    expect(groups(wrapper)).toEqual(['Images', 'Season order', 'Metadata', 'Danger zone']);
  });

  it('offers to skip the filler only on animated series', async () => {
    const plain = await mountDetail('series', series);
    await flushPromises();
    expect(plain.wrapper.find('[data-test="filler-open"]').exists()).toBe(false);
    const anime = await mountDetail('series', { ...series, genres: ['Drama', 'Animación'] });
    await flushPromises();
    expect(anime.wrapper.find('[data-test="filler-open"]').exists()).toBe(true);
    const animation = { ...series, genres: ['Animation'] };
    for (const [detail, offered] of [
      [{ ...animation, originalLanguage: 'ja' }, true],
      [{ ...animation, originalLanguage: 'en' }, false],
      [{ ...animation, originalLanguage: 'zh', tags: ['anime'] }, true],
      [{ ...animation, originalLanguage: 'ja', animeOverride: false }, false],
      [{ ...series, animeOverride: true }, true],
    ] as const) {
      const shown = await mountDetail('series', detail);
      await flushPromises();
      expect(shown.wrapper.find('[data-test="filler-open"]').exists()).toBe(offered);
    }
    const film = await mountDetail('movies', { ...movie, genres: ['Animation'] });
    await flushPromises();
    expect(film.wrapper.find('[data-test="filler-open"]').exists()).toBe(false);
  });

  it('lists the manage groups of a season, a game and a book', async () => {
    const seasonView = await mountDetail('seasons', season);
    await flushPromises();
    expect(groups(seasonView.wrapper)).toEqual(['Images', 'Danger zone']);
    const game = await mountDetail('games', {
      ...movie,
      id: 8,
      parentId: null,
      parent: null,
      dlcs: [],
    });
    await flushPromises();
    expect(groups(game.wrapper)).toEqual(['Playthroughs', 'Images', 'Base game', 'Danger zone']);
    const book = await mountDetail('books', { ...movie, id: 9 });
    await flushPromises();
    expect(groups(book.wrapper)).toEqual(['Readings', 'Images', 'Danger zone']);
  });

  it('shows the time section on games and books only, and follows the entries', async () => {
    const game = {
      ...movie,
      id: 8,
      parentId: null,
      parent: null,
      dlcs: [],
      timeSpentMinutes: null,
    };
    const entries = {
      entries: [{ id: 1, kind: 'videogame', itemId: 8, date: '2024-05-01', minutes: 90 }],
      totalMinutes: 90,
      unplacedMinutes: null,
      undatedMinutes: 0,
    };
    const withEntries = await mountDetail('games', game, {
      timeEntries: { list: vi.fn().mockResolvedValue(entries) },
    });
    await flushPromises();
    expect(withEntries.wrapper.find('[data-test="time-spent"]').exists()).toBe(true);
    expect(withEntries.wrapper.text()).toContain('1 h 30 min');
    expect(withEntries.wrapper.find('[data-test="quick-time"]').text()).toBe('1 h 30 min');
    const without = await mountDetail('games', game);
    await flushPromises();
    expect(without.wrapper.find('[data-test="quick-time"]').text()).toBe('Add time');
    const book = await mountDetail('books', { ...movie, id: 9 });
    await flushPromises();
    expect(book.wrapper.find('[data-test="time-spent"]').exists()).toBe(true);
    const film = await mountDetail('movies', movie);
    await flushPromises();
    expect(film.wrapper.find('[data-test="time-spent"]').exists()).toBe(false);
  });

  it('brings the quick time button to the section with the add form open', async () => {
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    const game = {
      ...movie,
      id: 8,
      parentId: null,
      parent: null,
      dlcs: [],
      timeSpentMinutes: null,
    };
    const { wrapper } = await mountDetail('games', game);
    await flushPromises();
    expect(wrapper.find('[data-test="time-entry-form"]').exists()).toBe(false);
    await wrapper.get('[data-test="quick-time"]').trigger('click');
    await flushPromises();
    expect(scroll).toHaveBeenCalled();
    expect(wrapper.find('[data-test="time-entry-form"]').exists()).toBe(true);
  });

  it('scrolls to the time section when the address names it, without opening the form', async () => {
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    const game = {
      ...movie,
      id: 8,
      parentId: null,
      parent: null,
      dlcs: [],
      timeSpentMinutes: null,
    };
    const { wrapper, router } = await mountDetail('games', game);
    await router.push('/games/8#time-spent');
    await flushPromises();
    expect(scroll).toHaveBeenCalled();
    expect(wrapper.find('[data-test="time-entry-form"]').exists()).toBe(false);
  });

  it('offers no way to add a season by hand', async () => {
    const { wrapper } = await mountDetail('series', series);
    await flushPromises();
    expect(wrapper.text()).not.toContain('Add season');
  });

  it('needs two steps to delete and redirects to the library', async () => {
    const remove = vi.fn().mockResolvedValue(undefined);
    const { wrapper, router } = await mountDetail('movies', movie, { library: { remove } });
    await flushPromises();
    const zone = () => wrapper.find('.danger-zone');
    await zone().find('button.danger').trigger('click');
    expect(remove).not.toHaveBeenCalled();
    expect(zone().text()).toContain('permanently deletes the entry');
    const buttons = zone().findAll('button');
    await buttons[1]?.trigger('click');
    expect(zone().text()).not.toContain('permanently deletes');
    expect(remove).not.toHaveBeenCalled();
    await zone().find('button.danger').trigger('click');
    await zone().find('button.danger').trigger('click');
    await flushPromises();
    expect(remove).toHaveBeenCalledWith('movies', 4);
    expect(router.currentRoute.value.fullPath).toBe('/');
  });

  it('sends a deleted season back to its series', async () => {
    const remove = vi.fn().mockResolvedValue(undefined);
    const { wrapper, router } = await mountDetail('seasons', season, { library: { remove } });
    await flushPromises();
    await wrapper.find('.danger-zone button.danger').trigger('click');
    await wrapper.find('.danger-zone button.danger').trigger('click');
    await flushPromises();
    expect(router.currentRoute.value.fullPath).toBe('/series/7');
  });

  describe('unmatched episodes', () => {
    const lost = [
      { code: 'episode_unmatched', season: 1, number: 2, name: 'Pilot' },
      { code: 'episode_unmatched', season: 2, number: 1, name: null },
    ];

    it('warns on the series page about every season', async () => {
      const { wrapper } = await mountDetail('series', { ...series, unmatched: lost });
      await flushPromises();
      const banner = wrapper.find('.unmatched');
      expect(banner.text()).toContain('2 watched episodes could not be recorded');
      expect(banner.findAll('a').map((a) => a.attributes('href'))).toEqual([
        'https://www.themoviedb.org/tv/20/season/1',
        'https://www.themoviedb.org/tv/20',
      ]);
    });

    it('warns on the season page only about its own season', async () => {
      const getDetail = vi
        .fn()
        .mockImplementation(async (collection: string) =>
          collection === 'series' ? series : season,
        );
      const seasonEpisodes = vi.fn().mockResolvedValue({
        seasonId: 70,
        source: 'tmdb',
        fetchedAt: null,
        complete: true,
        datesDerived: false,
        episodeCount: 0,
        watchedCount: 0,
        skippedCount: 0,
        wantsRewatch: false,
        episodes: [],
        unmatched: lost,
      });
      const { wrapper } = await mountDetail('seasons', season, {
        library: { getDetail },
        seasons: { seasonEpisodes },
      });
      await flushPromises();
      const banner = wrapper.find('.unmatched');
      expect(banner.text()).toContain('1 watched episode could not be recorded');
      expect(banner.find('a').attributes('href')).toBe('https://www.themoviedb.org/tv/20/season/1');
    });
  });
  describe('public page', () => {
    const page = (enabled: boolean): PublicPage => ({
      handle: 'ana',
      enabled,
      avatar: null,
      intro: null,
      description: null,
      about: null,
    });

    async function mountShared(
      collection: string,
      detail: object,
      publicPage: PublicPage | null,
      extra: ApiOverrides = {},
    ) {
      const session = new Session(fakeApi({}));
      session.setPublicPage(publicPage);
      const getDetail = extra.library?.getDetail ?? vi.fn().mockResolvedValue(detail);
      const mounted = await mountWithApi(
        MediaDetailView,
        { timeEntries: { list: vi.fn().mockResolvedValue(noEntries) }, library: { getDetail } },
        { collection, id: (detail as { id: number }).id },
        { [sessionKey as symbol]: session },
      );
      await flushPromises();
      return mounted.wrapper;
    }

    it('shares the item and opens its public page in a new tab while the page is on', async () => {
      const wrapper = await mountShared('movies', movie, page(true));
      expect(wrapper.find('[data-test="public-share"]').text()).toBe('Share');
      expect(wrapper.get('[data-test="public-open"]').attributes()).toMatchObject({
        href: `${window.location.origin}/u/ana/movie/4`,
        target: '_blank',
      });
    });

    it('offers nothing while the page is off or has no handle', async () => {
      for (const publicPage of [page(false), { ...page(true), handle: null }, null]) {
        const wrapper = await mountShared('movies', movie, publicPage);
        expect(wrapper.find('[data-test="public-share"]').exists()).toBe(false);
        expect(wrapper.find('[data-test="public-open"]').exists()).toBe(false);
      }
    });

    it('offers nothing for an item the public page leaves out', async () => {
      const pending = await mountShared('movies', { ...movie, pendingReview: true }, page(true));
      expect(pending.find('[data-test="public-share"]').exists()).toBe(false);
      const hidden = await mountShared(
        'series',
        { ...series, seasons: [{ ...series.seasons[0], pendingReview: true }] },
        page(true),
      );
      expect(hidden.find('[data-test="public-share"]').exists()).toBe(false);
    });

    it('links a season once its series confirms it is in the ordering the user follows', async () => {
      const shownSeries = { ...series, seasons: [{ ...series.seasons[0], pendingReview: false }] };
      const getDetail = vi
        .fn()
        .mockImplementation(async (collection: string) =>
          collection === 'series' ? shownSeries : season,
        );
      const wrapper = await mountShared('seasons', season, page(true), { library: { getDetail } });
      expect(wrapper.get('[data-test="public-open"]').attributes('href')).toBe(
        `${window.location.origin}/u/ana/season/70`,
      );
    });

    it('copies the link and says so when the browser cannot share', async () => {
      const writeText = vi.fn().mockResolvedValue(undefined);
      Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
      Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
      const wrapper = await mountShared('movies', movie, page(true));
      await wrapper.get('[data-test="public-share"]').trigger('click');
      await flushPromises();
      expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/u/ana/movie/4`);
      expect(wrapper.get('.public-share [role="status"]').text()).toBe('Link copied.');
    });
  });
});
