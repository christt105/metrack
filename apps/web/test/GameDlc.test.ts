import { flushPromises } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import GameParentPanel from '../src/components/GameParentPanel.vue';
import MediaDetailView from '../src/views/MediaDetailView.vue';
import { mountWithApi } from './mountWithApi';

const relative = {
  steamAppId: null,
  cover: null,
  releaseDate: '2026-12-01',
  gameType: 'dlc',
  status: 'in_progress',
  rating: null,
  pendingReview: false,
  achievementsUnlocked: 1,
  achievementsTotal: 4,
};

const silksong = {
  id: 1,
  igdbId: 100,
  steamAppId: '1030300',
  title: 'Hollow Knight: Silksong',
  gameType: null,
  parentIgdbId: null,
  parentId: null,
  genres: [],
  platforms: [],
  tags: [],
  status: 'completed',
  rating: null,
  review: null,
  rewatches: [],
  pendingReview: false,
  cover: null,
  banner: null,
  achievementsUnlocked: 52,
  achievementsTotal: 52,
  editedFields: [],
  fetchedAt: null,
  parent: null,
  dlcs: [{ ...relative, id: 2, title: 'Sea of Sorrow' }],
};

const seaOfSorrow = {
  ...silksong,
  id: 2,
  igdbId: 200,
  steamAppId: null,
  title: 'Sea of Sorrow',
  gameType: 'dlc',
  parentIgdbId: 100,
  parentId: 1,
  achievementsUnlocked: 1,
  achievementsTotal: 4,
  parent: { ...relative, id: 1, title: 'Hollow Knight: Silksong', steamAppId: '1030300' },
  dlcs: [],
};

const noAchievements = vi.fn().mockReturnValue(new Promise(() => {}));

describe('DLC on the game page', () => {
  it('lists the DLC of a base game like the seasons of a series', async () => {
    const { wrapper } = await mountWithApi(
      MediaDetailView,
      {
        library: { getDetail: vi.fn().mockResolvedValue(silksong) },
        steam: { steamAchievements: noAchievements },
      },
      { collection: 'games', id: 1 },
    );
    await flushPromises();
    const section = wrapper.get('[data-test="game-dlcs"]');
    expect(section.find('h2').text()).toBe('DLC');
    const card = section.get('[data-test="game-dlc"]');
    expect(card.attributes('href')).toBe('/games/2');
    expect(card.text()).toContain('Sea of Sorrow');
    expect(card.text()).toContain('DLC · 2026-12-01');
    expect(card.text()).toContain('Achievements: 1 of 4');
    expect(wrapper.find('[data-test="game-base-link"]').exists()).toBe(false);
  });

  it('links a DLC to its base game and shows its achievements from it', async () => {
    const { wrapper } = await mountWithApi(
      MediaDetailView,
      {
        library: { getDetail: vi.fn().mockResolvedValue(seaOfSorrow) },
        steam: { steamAchievements: noAchievements },
      },
      { collection: 'games', id: 2 },
    );
    await flushPromises();
    const back = wrapper.get('[data-test="game-base-link"]');
    expect(back.attributes('href')).toBe('/games/1');
    expect(back.text()).toBe('DLC of Hollow Knight: Silksong');
    expect(wrapper.find('[data-test="game-dlcs"]').exists()).toBe(false);
    expect(wrapper.find('[data-test="achievements"]').exists()).toBe(true);
  });
});

describe('GameParentPanel', () => {
  it('searches the library and links the chosen game as the base game', async () => {
    const listMedia = vi.fn().mockResolvedValue({
      items: [
        { id: 2, title: 'Sea of Sorrow', releaseDate: '2026-12-01' },
        { id: 1, title: 'Hollow Knight: Silksong', releaseDate: '2025-09-04' },
      ],
      total: 2,
    });
    const patch = vi.fn().mockResolvedValue({});
    const { wrapper } = await mountWithApi(
      GameParentPanel,
      { library: { listMedia, patch } },
      { game: { ...seaOfSorrow, parentId: null, parent: null } },
    );
    expect(wrapper.text()).toContain('Not linked to any game.');
    await wrapper.get('[data-test="game-parent-search"]').setValue('hollow');
    await flushPromises();
    expect(listMedia).toHaveBeenCalledWith({ type: 'videogame', q: 'hollow', limit: 8 });
    const options = wrapper.findAll('[data-test="game-parent-option"]');
    expect(options.map((option) => option.text())).toEqual(['Hollow Knight: Silksong 2025']);
    await options[0]?.trigger('click');
    await flushPromises();
    expect(patch).toHaveBeenCalledWith('games', 2, { parentId: 1 });
    expect(wrapper.emitted('changed')).toHaveLength(1);
  });

  it('unlinks a DLC and does not offer linking a game that has DLC of its own', async () => {
    const patch = vi.fn().mockResolvedValue({});
    const linked = await mountWithApi(
      GameParentPanel,
      { library: { patch } },
      { game: seaOfSorrow },
    );
    expect(linked.wrapper.text()).toContain('DLC of Hollow Knight: Silksong.');
    await linked.wrapper.get('[data-test="game-parent-unlink"]').trigger('click');
    await flushPromises();
    expect(patch).toHaveBeenCalledWith('games', 2, { parentId: null });
    const base = await mountWithApi(GameParentPanel, {}, { game: silksong });
    expect(base.wrapper.text()).toContain('This game has DLC of its own');
    expect(base.wrapper.find('[data-test="game-parent-search"]').exists()).toBe(false);
  });
});
