import { enableAutoUnmount, flushPromises, type VueWrapper } from '@vue/test-utils';
import type { PublicPage, WrappedSummary } from '@metrack/domain';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Session } from '../src/auth/Session';
import { sessionKey } from '../src/auth/sessionKey';
import WrappedView from '../src/views/WrappedView.vue';
import { mountWithApi } from './mountWithApi';
import { item, wrappedSummary } from './wrappedSummary';

enableAutoUnmount(afterEach);

async function mountWrapped(
  summary: WrappedSummary = wrappedSummary(),
  props: Record<string, unknown> = { year: '2026' },
  years = [2026, 2025],
  publicPage: PublicPage | null = null,
) {
  const summaryCall = vi.fn().mockResolvedValue(summary);
  const api = { wrapped: { years: async () => ({ years }), summary: summaryCall } };
  const session = new Session(api as never);
  session.setPublicPage(publicPage);
  const mounted = await mountWithApi(WrappedView, api, props, { [sessionKey as symbol]: session });
  await flushPromises();
  return { ...mounted, summaryCall };
}

const press = (key: string) => window.dispatchEvent(new KeyboardEvent('keydown', { key }));
const live = (wrapper: VueWrapper) => wrapper.find('[aria-live]').text();

describe('WrappedView', () => {
  it('starts on the intro card and announces its position', async () => {
    const { wrapper, summaryCall } = await mountWrapped();
    expect(summaryCall).toHaveBeenCalledWith(2026);
    expect(wrapper.find('[role="region"]').exists()).toBe(true);
    expect(live(wrapper)).toContain('Card 1 of');
    expect(wrapper.text()).toContain('Your 2026');
  });

  it('says so far on the intro card while the year is running', async () => {
    const { wrapper } = await mountWrapped({ ...wrappedSummary(), inProgress: true });
    expect(wrapper.text()).toContain('Your 2026 so far');
  });

  it('moves with the tap zones and stops at both ends', async () => {
    const { wrapper } = await mountWrapped();
    await wrapper.find('[data-test="previous"]').trigger('click');
    expect(live(wrapper)).toContain('Card 1 of');
    await wrapper.find('[data-test="next"]').trigger('click');
    expect(live(wrapper)).toContain('Card 2 of');
    await wrapper.find('[data-test="previous"]').trigger('click');
    expect(live(wrapper)).toContain('Card 1 of');
    const count = Number(/of (\d+)/.exec(live(wrapper))?.[1]);
    for (let step = 0; step < count + 3; step++) {
      await wrapper.find('[data-test="next"]').trigger('click');
    }
    expect(live(wrapper)).toContain(`Card ${count} of ${count}`);
  });

  it('moves with the arrow keys and never advances by itself', async () => {
    vi.useFakeTimers();
    try {
      const { wrapper } = await mountWrapped();
      press('ArrowRight');
      press('ArrowRight');
      await flushPromises();
      expect(live(wrapper)).toContain('Card 3 of');
      press('ArrowLeft');
      await flushPromises();
      expect(live(wrapper)).toContain('Card 2 of');
      vi.advanceTimersByTime(120_000);
      await flushPromises();
      expect(live(wrapper)).toContain('Card 2 of');
    } finally {
      vi.useRealTimers();
    }
  });

  it('moves with a horizontal swipe', async () => {
    const { wrapper } = await mountWrapped();
    const frame = wrapper.find('[role="region"]');
    await frame.trigger('pointerdown', { clientX: 300, clientY: 400 });
    await frame.trigger('pointerup', { clientX: 120, clientY: 410 });
    expect(live(wrapper)).toContain('Card 2 of');
    await frame.trigger('pointerdown', { clientX: 100, clientY: 400 });
    await frame.trigger('pointerup', { clientX: 260, clientY: 400 });
    expect(live(wrapper)).toContain('Card 1 of');
  });

  it('goes back to the previous page on Escape', async () => {
    const { router } = await mountWrapped();
    const back = vi.spyOn(router, 'back').mockImplementation(() => {});
    vi.spyOn(router.options.history, 'state', 'get').mockReturnValue({ back: '/next' });
    press('Escape');
    expect(back).toHaveBeenCalledTimes(1);
  });

  it('closes to the library when there is no previous page', async () => {
    const { wrapper, router } = await mountWrapped();
    await router.replace('/wrapped/2026');
    await wrapper.find('[data-test="close"]').trigger('click');
    await flushPromises();
    expect(router.currentRoute.value.path).toBe('/');
  });

  it('opens the newest year when none is given', async () => {
    const { router, summaryCall } = await mountWrapped(wrappedSummary(), {}, [2026, 2025]);
    expect(router.currentRoute.value.path).toBe('/wrapped/2026');
    expect(summaryCall).not.toHaveBeenCalled();
  });

  it('offers a year switcher only with several years', async () => {
    expect((await mountWrapped()).wrapper.find('[data-test="years"]').exists()).toBe(true);
    expect(
      (await mountWrapped(wrappedSummary(), { year: '2026' }, [2026])).wrapper
        .find('[data-test="years"]')
        .exists(),
    ).toBe(false);
  });

  it('shows a thin year as the intro, one card and the closing card', async () => {
    const { wrapper } = await mountWrapped(wrappedSummary({ thin: true }));
    expect(live(wrapper)).toContain('Card 1 of 3');
  });

  it('says so when there is nothing to show', async () => {
    const { wrapper } = await mountWrapped(wrappedSummary(), {}, []);
    expect(wrapper.text()).toContain('no summary');
  });

  it('shows the share button on the closing card only with a public page', async () => {
    const { wrapper } = await mountWrapped(wrappedSummary({ covers: [item(1)] }));
    for (let step = 0; step < 30; step++) press('ArrowRight');
    await flushPromises();
    expect(wrapper.find('[data-test="share"]').exists()).toBe(false);
    expect(wrapper.text()).toContain('4 undated things are not counted');
  });

  it('shares the public address from the closing card when the public page is on', async () => {
    const page: PublicPage = {
      handle: 'ana',
      enabled: true,
      avatar: null,
      intro: null,
      description: null,
      about: null,
    };
    const { wrapper } = await mountWrapped(wrappedSummary(), { year: '2026' }, [2026], page);
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
    for (let step = 0; step < 30; step++) press('ArrowRight');
    await flushPromises();
    await wrapper.find('[data-test="share"]').trigger('click');
    await flushPromises();
    expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/u/ana/wrapped/2026/`);
    expect(wrapper.text()).toContain('Link copied.');
    expect(wrapper.find('[data-test="share-image"]').exists()).toBe(true);
  });

  it('hides the share button when the public page is off', async () => {
    const page: PublicPage = {
      handle: 'ana',
      enabled: false,
      avatar: null,
      intro: null,
      description: null,
      about: null,
    };
    const { wrapper } = await mountWrapped(wrappedSummary(), { year: '2026' }, [2026], page);
    for (let step = 0; step < 30; step++) press('ArrowRight');
    await flushPromises();
    expect(wrapper.find('[data-test="share"]').exists()).toBe(false);
    expect(wrapper.find('[data-test="share-image"]').exists()).toBe(false);
  });
});
