import { flushPromises } from '@vue/test-utils';
import type { CommunityPerson, CommunityProfile } from '@metrack/domain';
import { describe, expect, it, vi } from 'vitest';
import CommunityProfileView from '../src/views/CommunityProfileView.vue';
import PeopleView from '../src/views/PeopleView.vue';
import { mountWithApi } from './mountWithApi';

const person = (change: Partial<CommunityPerson> = {}): CommunityPerson => ({
  id: 2,
  name: 'Ana',
  handle: 'ana',
  avatar: null,
  following: true,
  followsYou: false,
  notify: true,
  ...change,
});

const BELL = "Notify me about Ana's activity";

const profile = (change: Partial<CommunityPerson> = {}): CommunityProfile => ({
  person: person(change),
  feed: { entries: [], next: null },
  watching: [],
});

describe.each([
  [
    'People',
    PeopleView,
    (change: Partial<CommunityPerson>) => ({
      people: vi.fn().mockResolvedValue([person(change)]),
    }),
    {},
  ],
  [
    'the profile',
    CommunityProfileView,
    (change: Partial<CommunityPerson>) => ({
      profile: vi.fn().mockResolvedValue(profile(change)),
    }),
    { handle: 'ana' },
  ],
] as const)('the notification bell in %s', (_name, view, load, props) => {
  const open = async (change: Partial<CommunityPerson>, community = {}) => {
    const { wrapper } = await mountWithApi(
      view,
      { community: { ...load(change), ...community } },
      props,
    );
    await flushPromises();
    return wrapper;
  };

  it('turns the notifications of someone followed off and on', async () => {
    const setNotify = vi.fn().mockResolvedValue(undefined);
    const wrapper = await open({}, { setNotify });
    const bell = wrapper.get(`button[aria-label="${BELL}"]`);
    expect(bell.attributes('aria-pressed')).toBe('true');
    await bell.trigger('click');
    await flushPromises();
    expect(setNotify).toHaveBeenLastCalledWith(2, false);
    expect(bell.attributes('aria-pressed')).toBe('false');
    await bell.trigger('click');
    await flushPromises();
    expect(setNotify).toHaveBeenLastCalledWith(2, true);
    expect(bell.attributes('aria-pressed')).toBe('true');
  });

  it('keeps the bell as stored when saving fails', async () => {
    const wrapper = await open({}, { setNotify: vi.fn().mockRejectedValue(new Error('offline')) });
    const bell = wrapper.get(`button[aria-label="${BELL}"]`);
    await bell.trigger('click');
    await flushPromises();
    expect(bell.attributes('aria-pressed')).toBe('true');
    expect(wrapper.find('[role="alert"]').exists()).toBe(true);
  });

  it('shows the bell only while the person is followed, on for a new follow', async () => {
    const follow = vi.fn().mockResolvedValue(undefined);
    const wrapper = await open({ following: false, notify: false }, { follow });
    expect(wrapper.find('.bell').exists()).toBe(false);
    const button = () => wrapper.findAll('button').find((item) => !item.classes('bell'))!;
    await button().trigger('click');
    await flushPromises();
    expect(wrapper.get('.bell').attributes('aria-pressed')).toBe('true');
    await button().trigger('click');
    await flushPromises();
    expect(wrapper.find('.bell').exists()).toBe(false);
  });
});
