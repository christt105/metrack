import { flushPromises } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import type { SeasonOrderingNotice } from '@metrack/domain';
import SeasonOrderingNotices from '../src/components/SeasonOrderingNotices.vue';
import { mountWithApi } from './mountWithApi';

const NOTICES: SeasonOrderingNotice[] = [
  { episodeGroup: null, ratings: 1, reviews: 2, tags: 0 },
  { episodeGroup: 'arcs', ratings: 0, reviews: 0, tags: 3 },
];

describe('SeasonOrderingNotices', () => {
  it('says what the user wrote in each other ordering', async () => {
    const { wrapper } = await mountWithApi(
      SeasonOrderingNotices,
      { seasons: {} },
      { seriesId: 7, notices: NOTICES },
    );
    expect(wrapper.findAll('.ordering-notice').map((n) => n.find('span').text())).toEqual([
      'You have 1 rating and 2 reviews in the regular seasons.',
      'You have 3 tags in another season order.',
    ]);
  });

  it('switches to the ordering of the notice and tells the parent', async () => {
    const setSeasonOrdering = vi.fn().mockResolvedValue({});
    const { wrapper } = await mountWithApi(
      SeasonOrderingNotices,
      { seasons: { setSeasonOrdering } },
      { seriesId: 7, notices: NOTICES },
    );
    await wrapper.findAll('button')[1]?.trigger('click');
    await flushPromises();
    expect(setSeasonOrdering).toHaveBeenCalledWith(7, 'arcs');
    expect(wrapper.emitted('changed')).toHaveLength(1);
  });

  it('keeps the notice and shows the error when the switch fails', async () => {
    const setSeasonOrdering = vi.fn().mockRejectedValue(new Error('TMDB is down'));
    const { wrapper } = await mountWithApi(
      SeasonOrderingNotices,
      { seasons: { setSeasonOrdering } },
      { seriesId: 7, notices: NOTICES },
    );
    await wrapper.findAll('button')[0]?.trigger('click');
    await flushPromises();
    expect(wrapper.find('[role="alert"]').text()).toContain('TMDB is down');
    expect(wrapper.emitted('changed')).toBeUndefined();
    expect(wrapper.findAll('.ordering-notice')).toHaveLength(2);
  });
});
