import { flushPromises } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { TimeEntriesResponse, TimeEntry } from '@metrack/domain';
import { ApiRequestError } from '../src/api/ApiRequestError';
import { es } from '../src/i18n/messages/es';
import { Locale } from '../src/i18n/Locale';
import { localeKey } from '../src/i18n/localeKey';
import TimeSpentSection from '../src/components/TimeSpentSection.vue';
import { mountWithApi } from './mountWithApi';
import { pickDate } from './pickDate';
import { todayIso } from '../src/logic/todayIso';

const entry = (id: number, date: string, minutes: number): TimeEntry => ({
  id,
  kind: 'videogame',
  itemId: 3,
  date,
  minutes,
});

const plain: TimeEntriesResponse = {
  entries: [entry(1, '2024-05-01', 90), entry(2, '2024-06-10', 30)],
  totalMinutes: 120,
  unplacedMinutes: null,
  undatedMinutes: 0,
};

const steam: TimeEntriesResponse = {
  entries: [entry(1, '2024-05-01', 90)],
  totalMinutes: 600,
  unplacedMinutes: 120,
  undatedMinutes: 120,
};

const mounted: { unmount: () => void }[] = [];

async function open(timeEntries: Record<string, unknown>, extra: Record<symbol, unknown> = {}) {
  const { wrapper } = await mountWithApi(
    TimeSpentSection,
    { timeEntries } as never,
    { collection: 'games', id: 3 },
    extra,
  );
  mounted.push(wrapper);
  await flushPromises();
  return wrapper;
}

afterEach(() => {
  vi.unstubAllGlobals();
  for (const wrapper of mounted.splice(0)) wrapper.unmount();
});

describe('TimeSpentSection', () => {
  it('shows the total and the entries, newest day first', async () => {
    const list = vi.fn().mockResolvedValue(plain);
    const wrapper = await open({ list });
    expect(list).toHaveBeenCalledWith('games', 3);
    expect(wrapper.get('[data-test="time-total"]').text()).toBe('Total 2 h');
    const rows = wrapper.findAll('[data-test="time-entry"]').map((row) => row.text());
    expect(rows[0]).toContain('30 min');
    expect(rows[1]).toContain('1 h 30 min');
    expect(wrapper.find('[data-test="time-unplaced"]').exists()).toBe(false);
    expect(wrapper.emitted('changed')?.[0]).toEqual([plain]);
  });

  it('adds time on a day, accepting 1h 30m, and shows the new answer', async () => {
    const added: TimeEntriesResponse = {
      ...plain,
      entries: [...plain.entries, entry(3, todayIso(), 90)],
      totalMinutes: 210,
    };
    const add = vi.fn().mockResolvedValue(added);
    const wrapper = await open({ list: vi.fn().mockResolvedValue(plain), add });
    await wrapper.get('[data-test="time-entry-add"]').trigger('click');
    await wrapper.get('[data-test="time-entry-hours"]').setValue('1h 30m');
    await wrapper.get('[data-test="time-entry-form"]').trigger('submit');
    await flushPromises();
    expect(add).toHaveBeenCalledWith('games', 3, { date: todayIso(), minutes: 90 });
    expect(wrapper.find('[data-test="time-entry-form"]').exists()).toBe(false);
    expect(wrapper.get('[data-test="time-total"]').text()).toBe('Total 3 h 30 min');
    expect(wrapper.emitted('changed')?.at(-1)).toEqual([added]);
  });

  it('sends the day picked in the calendar', async () => {
    const add = vi.fn().mockResolvedValue(plain);
    const wrapper = await open({ list: vi.fn().mockResolvedValue(plain), add });
    await wrapper.get('[data-test="time-entry-add"]').trigger('click');
    const day = `${todayIso().slice(0, 8)}01`;
    await pickDate(wrapper.get('input.date-trigger'), day);
    await wrapper.get('[data-test="time-entry-hours"]').setValue('2');
    await wrapper.get('[data-test="time-entry-form"]').trigger('submit');
    await flushPromises();
    expect(add).toHaveBeenCalledWith('games', 3, { date: day, minutes: 120 });
  });

  it('rejects bad input without calling the API', async () => {
    const add = vi.fn();
    const wrapper = await open({ list: vi.fn().mockResolvedValue(plain), add });
    await wrapper.get('[data-test="time-entry-add"]').trigger('click');
    await wrapper.get('[data-test="time-entry-hours"]').setValue('lots');
    await wrapper.get('[data-test="time-entry-form"]').trigger('submit');
    expect(wrapper.get('[data-test="time-entry-problem"]').text()).toContain('1.5');
    expect(add).not.toHaveBeenCalled();
  });

  it('edits an entry in place', async () => {
    const update = vi.fn().mockResolvedValue(plain);
    const wrapper = await open({ list: vi.fn().mockResolvedValue(plain), update });
    await wrapper.findAll('[data-test="time-entry-edit"]')[1]!.trigger('click');
    const input = wrapper.get('[data-test="time-entry"] [data-test="time-entry-hours"]');
    expect((input.element as HTMLInputElement).value).toBe('1:30');
    await input.setValue('2');
    await wrapper.get('[data-test="time-entry"] [data-test="time-entry-form"]').trigger('submit');
    await flushPromises();
    expect(update).toHaveBeenCalledWith('games', 3, 1, { date: '2024-05-01', minutes: 120 });
  });

  it('deletes an entry after confirming', async () => {
    const remove = vi.fn().mockResolvedValue({ ...plain, entries: [plain.entries[0]!] });
    const wrapper = await open({ list: vi.fn().mockResolvedValue(plain), remove });
    const confirm = vi.fn().mockReturnValueOnce(false).mockReturnValueOnce(true);
    vi.stubGlobal('confirm', confirm);
    await wrapper.findAll('[data-test="time-entry-delete"]')[0]!.trigger('click');
    expect(remove).not.toHaveBeenCalled();
    await wrapper.findAll('[data-test="time-entry-delete"]')[0]!.trigger('click');
    await flushPromises();
    expect(remove).toHaveBeenCalledWith('games', 3, 2);
    expect(wrapper.findAll('[data-test="time-entry"]')).toHaveLength(1);
  });

  it('tells how much is left to place for a Steam game and limits the input', async () => {
    const add = vi.fn();
    const wrapper = await open({ list: vi.fn().mockResolvedValue(steam), add });
    expect(wrapper.find('[data-test="time-unplaced"]').exists()).toBe(false);
    await wrapper.get('[data-test="time-entry-add"]').trigger('click');
    expect(wrapper.get('[data-test="time-entry-room"]').text()).toBe('2 h left to place');
    await wrapper.get('[data-test="time-entry-hours"]').setValue('3');
    await wrapper.get('[data-test="time-entry-form"]').trigger('submit');
    expect(wrapper.get('[data-test="time-entry-problem"]').text()).toBe(
      'At most 2 h can be added here.',
    );
    expect(add).not.toHaveBeenCalled();
  });

  it('lets an edited Steam entry grow by what is left', async () => {
    const update = vi.fn().mockResolvedValue(steam);
    const wrapper = await open({ list: vi.fn().mockResolvedValue(steam), update });
    await wrapper.get('[data-test="time-entry-edit"]').trigger('click');
    await wrapper.get('[data-test="time-entry"] [data-test="time-entry-hours"]').setValue('3.5');
    await wrapper.get('[data-test="time-entry"] [data-test="time-entry-form"]').trigger('submit');
    await flushPromises();
    expect(update).toHaveBeenCalledWith('games', 3, 1, { date: '2024-05-01', minutes: 210 });
  });

  it('disables adding when a Steam game has nothing left to place', async () => {
    const wrapper = await open({
      list: vi.fn().mockResolvedValue({ ...steam, unplacedMinutes: 0, undatedMinutes: 0 }),
    });
    expect(wrapper.get('[data-test="time-unplaced"]').text()).toBe('Nothing left to place');
    expect(wrapper.get('[data-test="time-entry-add"]').attributes('disabled')).toBeDefined();
  });

  it('shows the available minutes when the server refuses', async () => {
    const add = vi
      .fn()
      .mockRejectedValue(
        new ApiRequestError('too much', 409, 'time_limit_exceeded', { availableMinutes: 45 }),
      );
    const wrapper = await open({ list: vi.fn().mockResolvedValue(plain), add });
    await wrapper.get('[data-test="time-entry-add"]').trigger('click');
    await wrapper.get('[data-test="time-entry-hours"]').setValue('1');
    await wrapper.get('[data-test="time-entry-form"]').trigger('submit');
    await flushPromises();
    expect(wrapper.get('[role="alert"]').text()).toBe(
      'That is more than there is left to place (45 min).',
    );
    expect(wrapper.find('[data-test="time-entry-form"]').exists()).toBe(true);
  });

  it('speaks Spanish for a Spanish browser', async () => {
    const wrapper = await open(
      { list: vi.fn().mockResolvedValue(plain) },
      { [localeKey as symbol]: new Locale(['es-ES']) },
    );
    expect(wrapper.get('h2').text()).toBe(es.timeEntries.title);
    expect(wrapper.get('[data-test="time-entry-add"]').text()).toBe('Añadir tiempo');
  });

  describe('time with no date', () => {
    const withUndated: TimeEntriesResponse = { ...plain, totalMinutes: 300, undatedMinutes: 180 };

    it('shows the row after the entries', async () => {
      const wrapper = await open({ list: vi.fn().mockResolvedValue(withUndated) });
      const row = wrapper.get('[data-test="time-undated"]');
      expect(row.text()).toContain('No date');
      expect(row.text()).toContain('3 h');
      expect(wrapper.find('[data-test="time-undated-steam"]').exists()).toBe(false);
    });

    it('is offered even with no time at all, to set it', async () => {
      const empty: TimeEntriesResponse = {
        entries: [],
        totalMinutes: null,
        unplacedMinutes: null,
        undatedMinutes: null,
      };
      const setUndated = vi
        .fn()
        .mockResolvedValue({ ...empty, totalMinutes: 150, undatedMinutes: 150 });
      const wrapper = await open({ list: vi.fn().mockResolvedValue(empty), setUndated });
      expect(wrapper.get('[data-test="time-undated"]').text()).toContain('None');
      await wrapper.get('[data-test="time-undated-edit"]').trigger('click');
      await wrapper.get('[data-test="time-undated-hours"]').setValue('2h 30m');
      await wrapper.get('[data-test="time-undated-form"]').trigger('submit');
      await flushPromises();
      expect(setUndated).toHaveBeenCalledWith('games', 3, { minutes: 150 });
      expect(wrapper.get('[data-test="time-total"]').text()).toBe('Total 2 h 30 min');
      expect(wrapper.find('[data-test="time-undated-form"]').exists()).toBe(false);
    });

    it('edits the time starting from the current value', async () => {
      const setUndated = vi.fn().mockResolvedValue({ ...withUndated, undatedMinutes: 240 });
      const wrapper = await open({ list: vi.fn().mockResolvedValue(withUndated), setUndated });
      await wrapper.get('[data-test="time-undated-edit"]').trigger('click');
      const input = wrapper.get('[data-test="time-undated-hours"]');
      expect((input.element as HTMLInputElement).value).toBe('3');
      await input.setValue('4');
      await wrapper.get('[data-test="time-undated-form"]').trigger('submit');
      await flushPromises();
      expect(setUndated).toHaveBeenCalledWith('games', 3, { minutes: 240 });
    });

    it('clears it with an empty field', async () => {
      const setUndated = vi.fn().mockResolvedValue({ ...plain, undatedMinutes: 0 });
      const wrapper = await open({ list: vi.fn().mockResolvedValue(withUndated), setUndated });
      await wrapper.get('[data-test="time-undated-edit"]').trigger('click');
      await wrapper.get('[data-test="time-undated-hours"]').setValue('');
      await wrapper.get('[data-test="time-undated-form"]').trigger('submit');
      await flushPromises();
      expect(setUndated).toHaveBeenCalledWith('games', 3, { minutes: 0 });
    });

    it('rejects text that is not a time without calling the API', async () => {
      const setUndated = vi.fn();
      const wrapper = await open({ list: vi.fn().mockResolvedValue(withUndated), setUndated });
      await wrapper.get('[data-test="time-undated-edit"]').trigger('click');
      await wrapper.get('[data-test="time-undated-hours"]').setValue('lots');
      await wrapper.get('[data-test="time-undated-form"]').trigger('submit');
      expect(wrapper.find('[data-test="time-undated-problem"]').exists()).toBe(true);
      expect(setUndated).not.toHaveBeenCalled();
    });

    it('does not call the API when nothing changed', async () => {
      const setUndated = vi.fn();
      const wrapper = await open({ list: vi.fn().mockResolvedValue(withUndated), setUndated });
      await wrapper.get('[data-test="time-undated-edit"]').trigger('click');
      await wrapper.get('[data-test="time-undated-form"]').trigger('submit');
      expect(setUndated).not.toHaveBeenCalled();
    });

    it('shows the server refusal', async () => {
      const setUndated = vi
        .fn()
        .mockRejectedValue(
          new ApiRequestError('too much', 409, 'time_limit_exceeded', { availableMinutes: 45 }),
        );
      const wrapper = await open({ list: vi.fn().mockResolvedValue(withUndated), setUndated });
      await wrapper.get('[data-test="time-undated-edit"]').trigger('click');
      await wrapper.get('[data-test="time-undated-hours"]').setValue('9999');
      await wrapper.get('[data-test="time-undated-form"]').trigger('submit');
      await flushPromises();
      expect(wrapper.text()).toContain('That is more than there is left to place (45 min).');
    });

    it('is read only for a Steam game, with a hint that Steam keeps it', async () => {
      const wrapper = await open({ list: vi.fn().mockResolvedValue(steam) });
      const row = wrapper.get('[data-test="time-undated"]');
      expect(row.text()).toContain('2 h');
      expect(wrapper.get('[data-test="time-undated-steam"]').text()).toContain(
        'Steam keeps this time',
      );
      expect(wrapper.find('[data-test="time-undated-edit"]').exists()).toBe(false);
      expect(wrapper.find('[data-test="time-unplaced"]').exists()).toBe(false);
    });

    it('hides the row of a Steam game with nothing undated', async () => {
      const wrapper = await open({
        list: vi.fn().mockResolvedValue({ ...steam, unplacedMinutes: 0, undatedMinutes: 0 }),
      });
      expect(wrapper.find('[data-test="time-undated"]').exists()).toBe(false);
    });

    it('opens the add form and scrolls when revealed', async () => {
      const scroll = vi.fn();
      Element.prototype.scrollIntoView = scroll;
      const wrapper = await open({ list: vi.fn().mockResolvedValue(plain) });
      (wrapper.vm as unknown as { reveal: (open: boolean) => void }).reveal(true);
      await flushPromises();
      expect(scroll).toHaveBeenCalled();
      expect(wrapper.find('[data-test="time-entry-form"]').exists()).toBe(true);
    });

    it('only scrolls when revealed without the form', async () => {
      Element.prototype.scrollIntoView = vi.fn();
      const wrapper = await open({ list: vi.fn().mockResolvedValue(plain) });
      (wrapper.vm as unknown as { reveal: (open: boolean) => void }).reveal(false);
      await flushPromises();
      expect(wrapper.find('[data-test="time-entry-form"]').exists()).toBe(false);
    });
  });
});
