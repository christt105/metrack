import type { CommunityEntry, EntryComment } from '@metrack/domain';
import { flushPromises } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiRequestError } from '../src/api/ApiRequestError';
import CommunityActivityList from '../src/components/CommunityActivityList.vue';
import CommunityEntryView from '../src/views/CommunityEntryView.vue';
import { mountWithApi } from './mountWithApi';

function comment(over: Partial<EntryComment> = {}): EntryComment {
  return {
    id: 1,
    author: { name: 'Luis', handle: null, avatar: null },
    body: 'Hola',
    createdAt: '2026-12-21T10:00:00.000Z',
    editedAt: null,
    own: false,
    removable: false,
    ...over,
  };
}

function entry(over: Partial<CommunityEntry> = {}): CommunityEntry {
  return {
    person: { id: 2, name: 'Ana', handle: 'ana', avatar: null },
    collection: 'movies',
    id: 7,
    title: 'Dune',
    cover: null,
    banner: null,
    status: 'completed',
    rating: 7,
    finishedAt: '2026-12-20',
    rewatches: [],
    review: 'Muy **buena**, como [[Alien]] y [[Otra]]',
    links: [{ name: 'Alien', collection: 'movies', id: 9 }],
    related: null,
    comments: [],
    reactions: {},
    myReaction: null,
    ...over,
  };
}

const PROPS = { handle: 'ana', collection: 'movies', id: 7 };

async function open(shown: CommunityEntry, community: Record<string, unknown> = {}) {
  const mounted = await mountWithApi(
    CommunityEntryView,
    { community: { entry: vi.fn().mockResolvedValue(shown), ...community } },
    PROPS,
  );
  await flushPromises();
  return mounted;
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
});

describe('CommunityEntryView', () => {
  it('shows the entry, and its review links open the person’s entries in the app', async () => {
    const { wrapper, router } = await open(entry());
    expect(wrapper.find('h1').text()).toBe('Dune');
    expect(wrapper.text()).toContain('Ana');
    expect(wrapper.find('.review strong').text()).toBe('buena');
    const links = wrapper.findAll('.review a');
    expect(links.map((link) => link.attributes('href'))).toEqual(['/people/ana/movies/9']);
    const push = vi.spyOn(router, 'push').mockResolvedValue(undefined);
    await links[0]!.trigger('click');
    expect(push).toHaveBeenCalledWith('/people/ana/movies/9');
  });

  it('links to the seasons of a series', async () => {
    const { wrapper } = await open(
      entry({
        related: {
          kind: 'seasons',
          entries: [
            { collection: 'seasons', id: 3, title: 'T1', cover: null, status: null, rating: null },
          ],
        },
      }),
    );
    expect(wrapper.find('a[href="/people/ana/seasons/3"]').text()).toContain('T1');
  });

  it('shows comments in Markdown and never raw HTML, whatever they contain', async () => {
    const body =
      '<img src=x onerror=alert(1)>\n**segunda** [x](javascript:alert) ![foto](https://a.test/x.png)';
    const { wrapper } = await open(entry({ comments: [comment({ body })] }));
    expect(wrapper.find('.comment .body').element.innerHTML).toBe(
      '<p>&lt;img src=x onerror=alert(1)&gt;<br><strong>segunda</strong> x foto</p>',
    );
    expect(wrapper.find('.comment .body img').exists()).toBe(false);
    expect(wrapper.find('[data-test="edit-comment"]').exists()).toBe(false);
    expect(wrapper.find('[data-test="delete-comment"]').exists()).toBe(false);
  });

  it('leaves, changes and removes the only reaction', async () => {
    const react = vi.fn().mockResolvedValue(undefined);
    const { wrapper } = await open(entry({ reactions: { heart: 2 } }), { react });
    const button = (emoji: string) => wrapper.find(`[data-reaction="${emoji}"]`);
    await button('heart').trigger('click');
    await flushPromises();
    expect(react).toHaveBeenLastCalledWith('ana', 'movies', 7, 'heart');
    expect(button('heart').text()).toContain('3');
    expect(button('heart').attributes('aria-pressed')).toBe('true');
    await button('clap').trigger('click');
    await flushPromises();
    expect(button('heart').text()).toContain('2');
    expect(button('clap').text()).toContain('1');
    await button('clap').trigger('click');
    await flushPromises();
    expect(react).toHaveBeenLastCalledWith('ana', 'movies', 7, null);
    expect(button('clap').find('.count').exists()).toBe(false);
  });

  it('writes, edits and deletes a comment', async () => {
    const own = comment({ id: 5, body: '**Nuevo**', own: true, removable: true });
    const write = vi.fn().mockResolvedValue(own);
    const editComment = vi.fn().mockResolvedValue({ ...own, body: 'Mejor', editedAt: 'x' });
    const deleteComment = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('confirm', () => true);
    const { wrapper } = await open(entry(), { comment: write, editComment, deleteComment });
    expect(wrapper.text()).toContain(
      "Your comment will show your name on Ana's public page. Supports Markdown.",
    );
    await wrapper.find('textarea').setValue('  **Nuevo** ');
    await wrapper.find('form').trigger('submit');
    await flushPromises();
    expect(write).toHaveBeenCalledWith('ana', 'movies', 7, '**Nuevo**');
    expect(wrapper.find('.comment .body').text()).toBe('Nuevo');
    expect(wrapper.find('textarea').element.value).toBe('');

    await wrapper.find('[data-test="edit-comment"]').trigger('click');
    expect(wrapper.find('.comment textarea').element).toHaveProperty('value', '**Nuevo**');
    await wrapper.find('.comment textarea').setValue('Mejor');
    await wrapper.find('.comment form').trigger('submit');
    await flushPromises();
    expect(editComment).toHaveBeenCalledWith(5, 'Mejor');
    expect(wrapper.find('.comment').text()).toContain('edited');

    await wrapper.find('[data-test="delete-comment"]').trigger('click');
    await flushPromises();
    expect(deleteComment).toHaveBeenCalledWith(5);
    expect(wrapper.find('.comment').exists()).toBe(false);
  });

  it('keeps the text and explains the hourly limit', async () => {
    const write = vi.fn().mockRejectedValue(new ApiRequestError('no', 429, 'comment_limit'));
    const { wrapper } = await open(entry(), { comment: write });
    await wrapper.find('textarea').setValue('Hola');
    await wrapper.find('form').trigger('submit');
    await flushPromises();
    expect(wrapper.text()).toContain('too many comments in the last hour');
    expect(wrapper.find('textarea').element.value).toBe('Hola');
  });
});

describe('CommunityActivityList', () => {
  it('opens the entry inside the app', async () => {
    const { wrapper } = await mountWithApi(
      CommunityActivityList,
      {},
      {
        feed: {
          entries: [
            {
              person: { id: 2, name: 'Ana', handle: 'ana', avatar: null },
              collection: 'season',
              itemId: 3,
              title: 'Lupin',
              cover: null,
              day: '2026-12-21',
              actions: [{ kind: 'finished', season: 1, episodeCount: 0, range: null }],
            },
          ],
          next: null,
        },
        empty: '',
        loadOlder: vi.fn(),
      },
    );
    expect(wrapper.find('.activity').attributes('href')).toBe('/people/ana/seasons/3');
  });
});
