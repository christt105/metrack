import { flushPromises, type VueWrapper } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import type { ImportItem } from '@metrack/domain';
import { Locale } from '../src/i18n/Locale';
import { localeKey } from '../src/i18n/localeKey';
import ImportPanel from '../src/components/import/ImportPanel.vue';
import { CORNPOP_MAX_MEGABYTES } from '../src/logic/import/CORNPOP_MAX_MEGABYTES';
import CornPopImportView from '../src/views/CornPopImportView.vue';
import { CORNPOP_FILE, fakeImportApi } from './importFixtures';
import { mountWithApi } from './mountWithApi';

async function choose(wrapper: VueWrapper, content: string, size?: number): Promise<void> {
  const file = new File([content], 'cornpop.json', { type: 'application/json' });
  if (size !== undefined) Object.defineProperty(file, 'size', { value: size });
  const input = wrapper.get<HTMLInputElement>('[data-test="cornpop-file"]');
  Object.defineProperty(input.element, 'files', { value: [file], configurable: true });
  await input.trigger('change');
  await vi.waitFor(async () => {
    await flushPromises();
    expect(wrapper.find('[role="status"]').exists()).toBe(false);
    expect(
      wrapper.find('[data-test="import-summary"], [data-test="cornpop-problem"]').exists(),
    ).toBe(true);
  });
}

function setUp(provide: Record<symbol, unknown> = {}) {
  const apply = vi.fn(async (items: readonly ImportItem[]) => ({
    outcomes: items.map(({ key }) => ({
      key,
      result: 'imported' as const,
      added: 2,
      rejected: 0,
    })),
  }));
  const imports = { ...fakeImportApi(), apply };
  return mountWithApi(CornPopImportView, { imports }, {}, provide).then(({ wrapper }) => ({
    wrapper: wrapper as VueWrapper,
    imports,
  }));
}

describe('CornPopImportView', () => {
  it('shows what the file would add without writing, then imports the chosen titles', async () => {
    const { wrapper, imports } = await setUp();
    await choose(wrapper, JSON.stringify(CORNPOP_FILE));
    expect(imports.apply).not.toHaveBeenCalled();
    expect(wrapper.get('[data-test="import-summary"]').text()).toBe(
      '3 titles to import, with 5 viewings.',
    );
    expect(wrapper.get('[data-test="import-notes"]').text()).toContain(
      '1 favourite not carried over',
    );
    expect(wrapper.get('[data-test="import-unmatched"]').text()).toContain(
      'Nobody Knows: not found on TMDB',
    );
    expect(wrapper.get('[data-test="import-unplaced"]').text()).toContain('2002x2: The Lost Reel');
    const rows = wrapper.findAll('[data-test="import-rows"] > li');
    expect(rows.map((row) => row.get('.title').text())).toEqual([
      'The Quiet Tide',
      'Lighthouse Diaries',
      'Paper Boats',
    ]);
    expect(rows[1]!.text()).toContain('3 episodes · 2024-01-01 to 2024-02-03');
    expect(rows[1]!.text()).toContain('Season 1');

    await wrapper.get('[data-test="import-none"]').trigger('click');
    const button = wrapper.get<HTMLButtonElement>('[data-test="import-apply"]');
    expect(button.element.disabled).toBe(true);
    await rows[1]!.get('input').setValue(true);
    await rows[2]!.get('input').setValue(true);
    expect(button.text()).toBe('Import 2 selected');
    await button.trigger('click');
    await flushPromises();
    expect(imports.apply).toHaveBeenCalledTimes(1);
    expect(imports.apply.mock.calls[0]![0].map((item) => 'tmdbId' in item && item.tmdbId)).toEqual([
      500, 600,
    ]);
    expect(wrapper.get('[data-test="import-result"]').text()).toContain(
      'Done: 4 viewings added to 2 titles.',
    );
  });

  it.each([
    ['{', 'not JSON'],
    ['{"app":"Other"}', 'not a CornPop export'],
    ['{"app":"CornPop","schemaVersion":2}', 'version metrack does not know'],
    [JSON.stringify({ ...CORNPOP_FILE, shows: [{}] }), 'shows[0].title'],
  ])('explains what is wrong with %s', async (content, text) => {
    const { wrapper, imports } = await setUp();
    await choose(wrapper, content);
    expect(wrapper.get('[data-test="cornpop-problem"]').text()).toContain(text);
    expect(imports.matchTitles).not.toHaveBeenCalled();
  });

  it('refuses a file that is too large before reading it', async () => {
    const { wrapper } = await setUp();
    await choose(wrapper, '{', CORNPOP_MAX_MEGABYTES * 1_000_000 + 1);
    expect(wrapper.get('[data-test="cornpop-problem"]').text()).toContain('over 10 MB');
  });

  it('speaks Spanish', async () => {
    const { wrapper } = await setUp({ [localeKey as symbol]: new Locale(['es-ES']) });
    await choose(wrapper, JSON.stringify(CORNPOP_FILE));
    expect(wrapper.text()).toContain('3 títulos por importar, con 5 visionados.');
    expect(wrapper.text()).toContain('Nobody Knows: no está en TMDB');
  });

  it('is linked from Settings only when the server can import', async () => {
    const on = await mountWithApi(ImportPanel, {}, { available: true });
    expect(on.wrapper.get('[data-test="cornpop-import-link"]').attributes('href')).toBe(
      '/import/cornpop',
    );
    const off = await mountWithApi(ImportPanel, {}, { available: false });
    expect(off.wrapper.find('a').exists()).toBe(false);
    expect(off.wrapper.text()).toContain('no TMDB API key');
  });
});
