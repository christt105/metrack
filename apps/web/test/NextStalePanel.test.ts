import { flushPromises } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import NextStalePanel from '../src/components/NextStalePanel.vue';
import { mountWithApi } from './mountWithApi';

describe('NextStalePanel', () => {
  it('offers 30, 60, 90, 180 days and never, with the current value selected', async () => {
    const { wrapper } = await mountWithApi(NextStalePanel, {}, { days: 90 });
    expect(wrapper.findAll('option').map((o) => o.text())).toEqual([
      '30 days',
      '60 days',
      '90 days',
      '180 days',
      'Never',
    ]);
    expect((wrapper.find('select').element as HTMLSelectElement).value).toBe('90');
  });

  it('saves the choice with PATCH /settings', async () => {
    const updateNextStaleAfterDays = vi.fn().mockResolvedValue({ nextStaleAfterDays: 180 });
    const { wrapper } = await mountWithApi(
      NextStalePanel,
      { settings: { updateNextStaleAfterDays } },
      { days: 90 },
    );
    await wrapper.find('select').setValue('180');
    await flushPromises();
    expect(updateNextStaleAfterDays).toHaveBeenCalledWith(180);
  });

  it('saves never as null and restores the value when saving fails', async () => {
    const updateNextStaleAfterDays = vi
      .fn()
      .mockResolvedValueOnce({ nextStaleAfterDays: null })
      .mockRejectedValueOnce(new Error('boom'));
    const { wrapper } = await mountWithApi(
      NextStalePanel,
      { settings: { updateNextStaleAfterDays } },
      { days: 90 },
    );
    await wrapper.find('select').setValue('');
    await flushPromises();
    expect(updateNextStaleAfterDays).toHaveBeenLastCalledWith(null);
    await wrapper.find('select').setValue('30');
    await flushPromises();
    expect((wrapper.find('select').element as HTMLSelectElement).value).toBe('');
    expect(wrapper.find('.error').exists()).toBe(true);
  });
});
