import type { SeriesProgress, TitleFriend } from '@metrack/domain';
import { flushPromises } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { communityEs } from '../src/i18n/messages/communityEs';
import { communityEn } from '../src/i18n/messages/communityEn';
import { progressText } from '../src/logic/community/progressText';
import CommunityProfileView from '../src/views/CommunityProfileView.vue';
import MediaDetailView from '../src/views/MediaDetailView.vue';
import { mountWithApi } from './mountWithApi';

const progress = (patch: Partial<SeriesProgress> = {}): SeriesProgress => ({
  state: 'watching',
  season: 2,
  episode: 5,
  rewatch: false,
  ...patch,
});

const friend = (id: number, name: string, patch: Partial<TitleFriend>): TitleFriend => ({
  person: { id, name, handle: name.toLowerCase(), avatar: null },
  progress: null,
  status: null,
  rating: null,
  ...patch,
});

const movie = {
  id: 4,
  tmdbId: 10,
  title: 'Heat',
  genres: [],
  cast: [],
  follow: false,
  status: 'completed',
  rating: null,
  review: null,
  rewatches: [],
  pendingReview: false,
  tags: [],
  cover: null,
  banner: null,
  editedFields: [],
  fetchedAt: null,
  seasons: [],
};

async function open(collection: string, titleFriends: () => Promise<TitleFriend[]>) {
  const mounted = await mountWithApi(
    MediaDetailView,
    { library: { getDetail: vi.fn().mockResolvedValue(movie) }, community: { titleFriends } },
    { collection, id: 4 },
  );
  await flushPromises();
  return mounted;
}

afterEach(() => {
  document.body.innerHTML = '';
});

describe('progressText', () => {
  it.each<[Partial<SeriesProgress>, string, string]>([
    [{}, 'va por el 2x05', 'is on 2x05'],
    [{ episode: null }, 'ha empezado la temporada 2', 'has started season 2'],
    [{ rewatch: true }, 'la está viendo otra vez, va por el 2x05', 'is watching it again, on 2x05'],
    [
      { rewatch: true, episode: null },
      'ha vuelto a empezar la temporada 2',
      'has started season 2 again',
    ],
    [{ state: 'caughtUp' }, 'está al día', 'is up to date'],
    [{ state: 'finished' }, 'la ha visto entera', 'has watched it all'],
    [{ state: 'paused' }, 'la tiene en pausa en el 2x05', 'has it on hold at 2x05'],
    [{ state: 'paused', episode: null }, 'la tiene en pausa', 'has it on hold'],
    [{ state: 'dropped' }, 'la dejó en el 2x05', 'dropped it at 2x05'],
  ])('words %o', (patch, es, en) => {
    expect(progressText(progress(patch), communityEs.progress)).toBe(es);
    expect(progressText(progress(patch), communityEn.progress)).toBe(en);
  });
});

describe('the friends of a title', () => {
  it('says how far each one is and links to their entry in the app', async () => {
    const titleFriends = vi
      .fn()
      .mockResolvedValue([
        friend(2, 'Ana', { progress: progress() }),
        friend(3, 'Luis', { progress: progress({ state: 'caughtUp' }) }),
      ]);
    const { wrapper } = await open('series', titleFriends);
    expect(titleFriends).toHaveBeenCalledExactlyOnceWith('series', 4);
    const links = wrapper.findAll('.friends a');
    expect(links.map((link) => link.text())).toEqual(['Ana is on 2x05', 'Luis is up to date']);
    expect(links[0]?.attributes('href')).toBe('/people/ana/series/4');
  });

  it('gives the status and the rating of a movie', async () => {
    const { wrapper } = await open('movies', () =>
      Promise.resolve([
        friend(2, 'Ana', { status: 'completed', rating: 6 }),
        friend(3, 'Luis', { status: 'planned' }),
      ]),
    );
    const [ana, luis] = wrapper.findAll('.friends a');
    expect(ana?.text()).toContain('Ana watched it');
    expect(ana?.find('.rating-badge').exists()).toBe(true);
    expect(luis?.text()).toBe('Luis has it on their list');
    expect(luis?.find('.rating-badge').exists()).toBe(false);
  });

  it.each([
    ['nobody has it', () => Promise.resolve([])],
    ['the request fails', () => Promise.reject(new Error('offline'))],
  ])('hides itself when %s', async (_reason, titleFriends) => {
    const { wrapper } = await open('movies', titleFriends);
    expect(wrapper.find('.friends').exists()).toBe(false);
    expect(wrapper.find('a[href="/movies/4/edit"]').exists()).toBe(true);
    expect(wrapper.find('.error').exists()).toBe(false);
  });
});

it('lists what a person is watching in their profile, and nothing when there is none', async () => {
  const profile = {
    person: {
      id: 2,
      name: 'Ana',
      handle: 'ana',
      avatar: null,
      following: true,
      followsYou: false,
      notify: false,
    },
    watching: [{ id: 9, title: 'Severance', cover: null, progress: progress() }],
    feed: { entries: [], next: null },
  };
  const load = vi.fn().mockResolvedValue(profile);
  const mount = async () => {
    const { wrapper } = await mountWithApi(
      CommunityProfileView,
      { community: { profile: load } },
      { handle: 'ana' },
    );
    await flushPromises();
    return wrapper;
  };
  const link = (await mount()).get('.watching a');
  expect(link.text()).toBe('Severanceis on 2x05');
  expect(link.attributes('href')).toBe('/people/ana/series/9');
  load.mockResolvedValue({ ...profile, watching: [] });
  expect((await mount()).find('.watching').exists()).toBe(false);
});
