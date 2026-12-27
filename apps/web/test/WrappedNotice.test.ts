import { enableAutoUnmount, flushPromises } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import WrappedNotice from '../src/components/WrappedNotice.vue';
import { mountWithApi } from './mountWithApi';

enableAutoUnmount(afterEach);

async function mountNotice(today: string, years = [2026]) {
  const mounted = await mountWithApi(
    WrappedNotice,
    { wrapped: { years: async () => ({ years }) } },
    { today },
  );
  await flushPromises();
  return mounted;
}

describe('WrappedNotice', () => {
  beforeEach(() => localStorage.clear());

  it('says so far up to December 31 and that the recap is ready from January 1', async () => {
    expect((await mountNotice('2026-12-31')).wrapper.text()).toContain('Your 2026 so far');
    expect((await mountNotice('2027-01-01')).wrapper.text()).toContain('Your 2026 recap is ready');
  });

  it('invites to the summary inside the window when the year is listed', async () => {
    const { wrapper } = await mountNotice('2026-12-06');
    expect(wrapper.text()).toContain('Your 2026 so far');
    expect(wrapper.find('a').attributes('href')).toBe('/wrapped/2026');
  });

  it('stays hidden outside the window or when the year is not listed', async () => {
    expect((await mountNotice('2027-02-01')).wrapper.find('aside').exists()).toBe(false);
    expect((await mountNotice('2026-12-06', [2025])).wrapper.find('aside').exists()).toBe(false);
  });

  it('is dismissed for good on this device', async () => {
    const { wrapper } = await mountNotice('2026-12-06');
    await wrapper.find('[data-test="wrapped-dismiss"]').trigger('click');
    expect(wrapper.find('aside').exists()).toBe(false);
    expect((await mountNotice('2026-12-20')).wrapper.find('aside').exists()).toBe(false);
  });

  it('still shows and dismisses when storage is blocked', async () => {
    const original = Object.getOwnPropertyDescriptor(window, 'localStorage');
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get: () => {
        throw new Error('blocked');
      },
    });
    try {
      const { wrapper } = await mountNotice('2026-12-06');
      expect(wrapper.find('aside').exists()).toBe(true);
      await wrapper.find('[data-test="wrapped-dismiss"]').trigger('click');
      expect(wrapper.find('aside').exists()).toBe(false);
    } finally {
      if (original) Object.defineProperty(window, 'localStorage', original);
    }
  });

  it('does not break when the years cannot be loaded', async () => {
    const { wrapper } = await mountWithApi(
      WrappedNotice,
      {
        wrapped: {
          years: async () => {
            throw new Error('offline');
          },
        },
      },
      { today: '2026-12-06' },
    );
    await flushPromises();
    expect(wrapper.find('aside').exists()).toBe(false);
  });
});
