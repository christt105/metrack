import { describe, expect, it } from 'vitest';
import type { Viewing } from '@metrack/domain';
import EpisodeViewings from '../src/components/EpisodeViewings.vue';
import { mountWithApi } from './mountWithApi';

const dated: Viewing = { startedAt: '2023-05-01', finishedAt: '2023-05-01' };

function pressAdd(wrapper: Awaited<ReturnType<typeof mountViewings>>) {
  const add = wrapper.findAll('button').find((button) => button.text() === 'Add viewing');
  return add!.trigger('click');
}

async function mountViewings(viewings: Viewing[]) {
  const { wrapper } = await mountWithApi(EpisodeViewings, {}, { viewings, busy: false });
  return wrapper;
}

describe('EpisodeViewings', () => {
  it('keeps the date fields out until Add viewing is pressed on a dated episode', async () => {
    const wrapper = await mountViewings([dated]);
    expect(wrapper.find('form.add').exists()).toBe(false);
    expect(wrapper.find('input[type="text"]').exists()).toBe(false);

    await pressAdd(wrapper);
    expect(wrapper.find('form.add').exists()).toBe(true);
    expect(wrapper.find('form.add input').exists()).toBe(true);
  });

  it('collapses an episode watched on an unknown date too', async () => {
    const wrapper = await mountViewings([]);
    expect(wrapper.text()).toContain('Watched on an unknown date.');
    expect(wrapper.find('form.add').exists()).toBe(false);
  });

  it('emits the new viewing and collapses again after adding', async () => {
    const wrapper = await mountViewings([dated]);
    await pressAdd(wrapper);
    await wrapper.find('form.add').trigger('submit');
    expect(wrapper.emitted('change')).toHaveLength(1);
    expect(wrapper.find('form.add').exists()).toBe(false);
  });

  it('closes the form without emitting when cancelled', async () => {
    const wrapper = await mountViewings([dated]);
    await pressAdd(wrapper);
    const cancel = wrapper.findAll('form.add button').find((button) => button.text() === 'Cancel');
    await cancel!.trigger('click');
    expect(wrapper.find('form.add').exists()).toBe(false);
    expect(wrapper.emitted('change')).toBeUndefined();
  });
});
