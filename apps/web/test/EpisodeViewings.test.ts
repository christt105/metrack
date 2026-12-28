import { describe, expect, it } from 'vitest';
import type { Viewing } from '@metrack/domain';
import EpisodeViewings from '../src/components/EpisodeViewings.vue';
import { en } from '../src/i18n/messages/en';
import { todayIso } from '../src/logic/todayIso';
import { mountWithApi } from './mountWithApi';

const dated: Viewing = { startedAt: '2023-05-01', finishedAt: '2023-05-01' };

function pressAdd(wrapper: Awaited<ReturnType<typeof mountViewings>>) {
  const add = wrapper.findAll('button').find((button) => button.text() === 'Add viewing');
  return add!.trigger('click');
}

async function mountViewings(viewings: Viewing[], seasonFinish: string | null = null) {
  const { wrapper } = await mountWithApi(
    EpisodeViewings,
    {},
    { viewings, seasonFinish, busy: false },
  );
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

  it.each([
    ['the season finish on an episode watched on an unknown date', [], '2023-09-15'],
    ['today on an episode with a dated viewing', [dated], todayIso()],
  ])('proposes %s', async (_, viewings, expected) => {
    const wrapper = await mountViewings(viewings, '2023-09-15');
    await pressAdd(wrapper);
    await wrapper.find('form.add').trigger('submit');
    const [[emitted]] = wrapper.emitted('change') as [[Viewing[]]];
    expect(emitted.at(-1)?.finishedAt).toBe(expected);
    expect(emitted).toHaveLength(viewings.length + 1);
  });

  it('shows the proposed date in the form', async () => {
    const wrapper = await mountViewings([], '2023-09-15');
    await pressAdd(wrapper);
    expect((wrapper.find('form.add input').element as HTMLInputElement).value).toBe(
      en.datePicker.field('2023-09-15'),
    );
    expect(wrapper.emitted('change')).toBeUndefined();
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
