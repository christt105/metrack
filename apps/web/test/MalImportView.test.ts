import { flushPromises, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ImportItem } from '@metrack/domain';
import ImportPanel from '../src/components/import/ImportPanel.vue';
import { Locale } from '../src/i18n/Locale';
import { localeKey } from '../src/i18n/localeKey';
import { MAL_EXPORT_URL } from '../src/logic/import/MAL_EXPORT_URL';
import MalImportView from '../src/views/MalImportView.vue';
import { ANIME_TABLE, fakeMalApi, gzipped, MAL_XML } from './malFixtures';
import { mountWithApi } from './mountWithApi';

const fetchTable = vi.fn<(url: string) => Promise<Response>>(async () =>
  Response.json(ANIME_TABLE),
);
beforeEach(() => vi.stubGlobal('fetch', fetchTable));
afterEach(() => {
  vi.unstubAllGlobals();
  fetchTable.mockClear();
});

async function choose(wrapper: VueWrapper, content: BlobPart): Promise<void> {
  const input = wrapper.get<HTMLInputElement>('[data-test="mal-file"]');
  const file = new File([content], 'animelist.xml.gz');
  Object.defineProperty(input.element, 'files', { value: [file], configurable: true });
  await input.trigger('change');
  await vi.waitFor(async () => {
    await flushPromises();
    const settled = '[data-test="import-summary"], [data-test="mal-problem"]';
    expect(wrapper.find(settled).exists()).toBe(true);
  });
}

async function setUp(provide: Record<symbol, unknown> = {}) {
  const apply = vi.fn(async (items: readonly ImportItem[]) => ({
    outcomes: items.map(({ key }) => ({
      key,
      result: 'imported' as const,
      added: 0,
      changed: true as const,
      rejected: 0,
    })),
  }));
  const imports = { ...fakeMalApi(), apply };
  const { wrapper } = await mountWithApi(MalImportView, { imports }, {}, provide);
  return { wrapper: wrapper as VueWrapper, imports };
}

describe('MalImportView', () => {
  it.each(['en-GB', 'es-ES'])('says where to download the list (%s)', async (language) => {
    const { wrapper } = await setUp({ [localeKey as symbol]: new Locale([language]) });
    const note = wrapper.get('[data-test="mal-download"]');
    const link = note.get('a');
    expect(link.attributes()).toMatchObject({
      href: MAL_EXPORT_URL,
      target: '_blank',
      rel: 'noopener noreferrer',
    });
    expect(note.text()).toContain(`${link.text()}. `);
    expect(note.text()).toContain('MyAnimeList');
    expect(note.text()).toContain('.xml.gz');
  });

  it('shows the report, with the titles found by name apart and not chosen', async () => {
    const { wrapper, imports } = await setUp();
    expect(fetchTable).not.toHaveBeenCalled();
    await choose(wrapper, gzipped(MAL_XML));
    expect(fetchTable.mock.calls[0]?.[0]).toContain('animeTmdb');
    expect(imports.apply).not.toHaveBeenCalled();
    expect(wrapper.get('[data-test="import-summary"]').text()).toBe(
      '3 titles to import, with 9 viewings.',
    );
    const notes = wrapper.get('[data-test="import-notes"]').text();
    expect(notes).toContain('1 date left empty');
    expect(notes).toContain('1 title watched more than once');
    const rows = wrapper.findAll('[data-test="import-rows"] > li').map((row) => row.text());
    expect(rows[0]).toContain('Movie · Amazing · 2022-03-04');
    expect(rows[1]).toContain('In your list: Clockwork Orchard, Clockwork Orchard Part 2');
    expect(rows[1]).toContain('4 episodes · Amazing');
    expect(rows[2]).toContain('Paused');
    expect(wrapper.get('[data-test="import-left-out"]').text()).toContain(
      'Clockwork Orchard: Picnic (1 episode): a special, which metrack does not track',
    );
    const doubtful = wrapper.get('[data-test="import-doubtful"]');
    expect(doubtful.text()).toContain('In your list: Tin Garden 2nd Season');
    const box = doubtful.get<HTMLInputElement>('input');
    expect(box.element.checked).toBe(false);
    await wrapper.get('[data-test="import-all"]').trigger('click');
    expect(box.element.checked).toBe(false);
    await box.setValue(true);
    await wrapper.get('[data-test="import-apply"]').trigger('click');
    await flushPromises();
    expect(imports.apply.mock.calls[0]![0].map((item) => 'tmdbId' in item && item.tmdbId)).toEqual([
      700, 500, 600, 800,
    ]);
    expect(wrapper.get('[data-test="import-result"]').text()).toContain('added to 4 titles');
  });

  it('explains what is wrong with a file, without asking for anything', async () => {
    const { wrapper, imports } = await setUp();
    await choose(wrapper, '<!DOCTYPE a><myanimelist/>');
    expect(wrapper.get('[data-test="mal-problem"]').text()).toContain('document type');
    await choose(wrapper, '<myanimelist><anime/></myanimelist>');
    expect(wrapper.get('[data-test="mal-problem"]').text()).toContain('anime[0].series_animedb_id');
    expect(fetchTable).not.toHaveBeenCalled();
    expect(imports.matchTitles).not.toHaveBeenCalled();
  });

  it('credits the table and speaks Spanish', async () => {
    const { wrapper } = await setUp({ [localeKey as symbol]: new Locale(['es-ES']) });
    await choose(wrapper, MAL_XML);
    expect(wrapper.text()).toContain('3 títulos por importar, con 9 visionados.');
    expect(wrapper.text()).toContain('1 título por confirmar');
    const links = wrapper.findAll('.credit a').map((link) => link.attributes('href'));
    expect(links).toEqual([
      'https://github.com/Fribb/anime-lists',
      'https://opendatacommons.org/licenses/odbl/1-0/',
    ]);
  });

  it('is linked from Settings', async () => {
    const { wrapper } = await mountWithApi(ImportPanel, {}, { available: true });
    expect(wrapper.get('[data-test="mal-import-link"]').attributes('href')).toBe(
      '/import/myanimelist',
    );
  });
});
