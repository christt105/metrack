import { enableAutoUnmount } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import type { Collection } from '@metrack/domain';
import DeleteEntry from '../src/components/DeleteEntry.vue';
import ErrorNotice from '../src/components/ErrorNotice.vue';
import ViewingDateFields from '../src/components/ViewingDateFields.vue';
import ManagePanel from '../src/components/ManagePanel.vue';
import RewatchList from '../src/components/RewatchList.vue';
import { ApiRequestError } from '../src/api/ApiRequestError';
import { Locale } from '../src/i18n/Locale';
import { localeKey } from '../src/i18n/localeKey';
import { en } from '../src/i18n/messages/en';
import { es } from '../src/i18n/messages/es';
import { viewingMediumOfCollection } from '../src/logic/viewingMediumOfCollection';
import { describeViewing } from '../src/logic/viewingEdits';
import { mountWithApi } from './mountWithApi';

enableAutoUnmount(afterEach);

const OPEN = { startedAt: '2026-05-01', finishedAt: null };

interface Wording {
  collection: Collection;
  heading: string;
  add: string;
  empty: string;
  seenOn: string;
  watching: string;
  onlyCompleted: string;
  deleted: string;
  invalid: string;
}

const ENGLISH: Wording[] = [
  {
    collection: 'games',
    heading: 'Playthroughs',
    add: 'Add playthrough',
    empty: 'No playthroughs.',
    seenOn: 'Played on',
    watching: 'Playing since 1 May 2026',
    onlyCompleted: 'Only completed games can be replayed.',
    deleted: 'review and playthroughs.',
    invalid: 'The start of a playthrough cannot be after its end.',
  },
  {
    collection: 'books',
    heading: 'Readings',
    add: 'Add reading',
    empty: 'No readings.',
    seenOn: 'Read on',
    watching: 'Reading since 1 May 2026',
    onlyCompleted: 'Only completed books can be reread.',
    deleted: 'review and readings.',
    invalid: 'The start of a reading cannot be after its end.',
  },
  {
    collection: 'movies',
    heading: 'Rewatches',
    add: 'Add viewing',
    empty: 'No rewatches.',
    seenOn: 'Seen on',
    watching: 'Watching since 1 May 2026',
    onlyCompleted: 'Only completed items can be rewatched.',
    deleted: 'review and rewatches.',
    invalid: 'The start of a viewing cannot be after its end.',
  },
];

const SPANISH: Wording[] = [
  {
    collection: 'games',
    heading: 'Partidas',
    add: 'Añadir partida',
    empty: 'Sin partidas.',
    seenOn: 'Jugado el',
    watching: 'Jugando desde el 1 may 2026',
    onlyCompleted: 'Solo se pueden volver a jugar los juegos completados.',
    deleted: 'tu reseña y tus partidas.',
    invalid: 'El inicio de una partida no puede ser posterior a su fin.',
  },
  {
    collection: 'books',
    heading: 'Lecturas',
    add: 'Añadir lectura',
    empty: 'Sin lecturas.',
    seenOn: 'Leído el',
    watching: 'Leyendo desde el 1 may 2026',
    onlyCompleted: 'Solo se pueden releer los libros completados.',
    deleted: 'tu reseña y tus lecturas.',
    invalid: 'El inicio de una lectura no puede ser posterior a su fin.',
  },
  {
    collection: 'movies',
    heading: 'Revisionados',
    add: 'Añadir visionado',
    empty: 'Sin revisionados.',
    seenOn: 'Visto el',
    watching: 'Viendo desde el 1 may 2026',
    onlyCompleted: 'Solo se pueden volver a ver los elementos completados.',
    deleted: 'tu reseña y tus revisionados.',
    invalid: 'El inicio de un visionado no puede ser posterior a su fin.',
  },
];

const detail = {
  id: 1,
  status: 'completed',
  rewatches: [],
  editedFields: [],
  fetchedAt: null,
  dlcs: [],
  parentId: null,
};
const fallback = { cover: null, banner: null };

describe.each([
  ['English', 'en', ENGLISH, en],
  ['Spanish', 'es', SPANISH, es],
] as const)('the viewing names in %s', (_name, tag, wordings, messages) => {
  const provide = { [localeKey as symbol]: new Locale([tag]) };

  describe.each(wordings)('for $collection', (words) => {
    const medium = viewingMediumOfCollection(words.collection);
    it('names the manage section, the form and the empty list after the medium', async () => {
      const { wrapper } = await mountWithApi(
        ManagePanel,
        {},
        { collection: words.collection, detail, title: 'Title', fallback },
        provide,
      );
      expect(wrapper.find('h3').text()).toBe(words.heading);
      expect(wrapper.text()).toContain(words.empty);
      expect(wrapper.find('form.add button').text()).toBe(words.add);
    });

    it('labels the single date of a viewing after the medium', async () => {
      const { wrapper } = await mountWithApi(
        ViewingDateFields,
        {},
        { single: true, required: true, medium, start: '', end: '2026-05-01' },
        provide,
      );
      expect(wrapper.find('label').text()).toBe(words.seenOn);
    });

    it('explains which items can take another viewing', async () => {
      const { wrapper } = await mountWithApi(
        RewatchList,
        {},
        { collection: words.collection, id: 1, rewatches: [], completed: false },
        provide,
      );
      expect(wrapper.text()).toContain(words.onlyCompleted);
    });

    it('describes an open viewing with the right verb', () => {
      expect(describeViewing(OPEN, messages, medium)).toBe(words.watching);
    });

    it('names the viewings in the deletion warning', async () => {
      const { wrapper } = await mountWithApi(
        DeleteEntry,
        {},
        { collection: words.collection, id: 1, title: 'Title', redirectTo: '/' },
        provide,
      );
      await wrapper.find('button.danger').trigger('click');
      expect(wrapper.find('[role="alert"]').text()).toContain(words.deleted);
    });

    it('names the viewing in a validation error', async () => {
      const { wrapper } = await mountWithApi(
        ErrorNotice,
        {},
        {
          error: new ApiRequestError('bad', 400, 'invalid_dates'),
          collection: words.collection,
        },
        provide,
      );
      expect(wrapper.text()).toBe(words.invalid);
    });
  });
});
