import { describe, expect, it } from 'vitest';
import {
  pickImportWork,
  planImportedWork,
  type ImportWorkCandidate,
  type ImportWorkLibrary,
} from '../src/index.js';

const candidate = (over: Partial<ImportWorkCandidate>): ImportWorkCandidate => ({
  externalId: '1',
  entryId: null,
  titles: ['Glass Garden'],
  year: 2019,
  authors: [],
  library: null,
  ...over,
});

const game = { title: 'Glass Garden', year: 2019, author: null };
const book = { title: 'Salt Road', year: 1999, author: 'Ada Reed' };

const stored = (over: Partial<ImportWorkLibrary>): ImportWorkLibrary => ({
  status: 'planned',
  startedAt: null,
  finishedAt: null,
  rating: null,
  ...over,
});

const marked = { kind: 'game' as const, completed: true, completedOn: '2026-04-03' };

describe('pickImportWork', () => {
  it('is sure of one single candidate with the title and the year', () => {
    const titles = ['GLASS: Garden!'];
    const pick = pickImportWork(game, [
      candidate({ externalId: '2', titles: ['Glass Garden 2'] }),
      candidate({ titles }),
      candidate({ externalId: '3', year: 2001 }),
    ]);
    expect(pick).toMatchObject({ certainty: 'sure', candidate: { titles } });
  });

  it.each([
    ['two candidates with that title and year', [candidate({}), candidate({ externalId: '2' })]],
    ['another year', [candidate({ year: 2020 })]],
    ['no year', [candidate({ year: null })]],
    ['another title', [candidate({ titles: ['Glass Garden: Seeds'] })]],
    [
      'another edition of it in the library',
      [candidate({}), candidate({ externalId: '2', entryId: 7, titles: ['Glass Garden HD'] })],
    ],
  ])('is doubtful with %s', (_, candidates) => {
    expect(pickImportWork(game, candidates)?.certainty).toBe('doubtful');
  });

  it('offers the library entry when it is one of several', () => {
    const pick = pickImportWork(game, [
      candidate({ externalId: '2' }),
      candidate({}),
      candidate({ entryId: 7 }),
    ]);
    expect(pick).toMatchObject({ certainty: 'doubtful', candidate: { entryId: 7 } });
  });

  it('offers, without being sure, the title that writes a number as a digit', () => {
    const wanted = { title: 'Glass Garden: Episode Two', year: 2019, author: null };
    const pick = pickImportWork(wanted, [
      candidate({ externalId: '2', titles: ['Glass Garden: Episode 1'] }),
      candidate({ titles: ['Glass Garden: Episode 2'] }),
    ]);
    expect(pick).toMatchObject({ certainty: 'doubtful', candidate: { externalId: '1' } });
  });

  it('is sure of a library entry renamed by hand when the provider still has the title', () => {
    const pick = pickImportWork(game, [
      candidate({ entryId: 7, titles: ['El jardín de cristal'] }),
      candidate({}),
    ]);
    expect(pick).toMatchObject({ certainty: 'sure', candidate: { entryId: 7 } });
  });

  it('needs the author of a book too', () => {
    const titles = ['El camino de sal', 'Salt Road'];
    const work = (authors: string[]) => candidate({ titles, year: 1999, authors });
    expect(pickImportWork(book, [work(['Ada Réed'])])?.certainty).toBe('sure');
    expect(pickImportWork(book, [work(['Someone Else'])])?.certainty).toBe('doubtful');
  });

  it('never matches titles that normalise to nothing', () => {
    const wanted = { title: '!!!', year: 2019, author: null };
    expect(pickImportWork(wanted, [candidate({ titles: ['???'] })])?.certainty).toBe('doubtful');
  });

  it('finds nothing without candidates', () => {
    expect(pickImportWork(game, [])).toBeNull();
  });
});

describe('planImportedWork', () => {
  it('completes a marked title on its day and plans an unmarked one', () => {
    expect(planImportedWork(null, marked)).toEqual(
      stored({ status: 'completed', finishedAt: '2026-04-03' }),
    );
    expect(planImportedWork(null, { ...marked, completed: false, completedOn: null })).toEqual(
      stored({}),
    );
  });

  it.each(['paused', 'in_progress'] as const)(
    'completes a %s game without a finish date, keeping its start and rating',
    (status) => {
      expect(
        planImportedWork(stored({ status, startedAt: '2026-01-01', rating: 5 }), marked),
      ).toEqual(
        stored({
          status: 'completed',
          startedAt: '2026-01-01',
          finishedAt: '2026-04-03',
          rating: 5,
        }),
      );
    },
  );

  it('leaves the finish without a day when the start is later', () => {
    const plan = planImportedWork(stored({ status: 'paused', startedAt: '2026-05-01' }), marked);
    expect(plan).toMatchObject({ status: 'completed', finishedAt: null });
  });

  it.each([
    ['a dropped game', stored({ status: 'dropped' })],
    ['a completed one with its date', stored({ status: 'completed', finishedAt: '2020-01-01' })],
    ['a paused one already finished', stored({ status: 'paused', finishedAt: '2020-01-01' })],
  ])('leaves %s as it is', (_, library) => {
    expect(planImportedWork(library, marked)).toBeNull();
  });

  it('leaves a paused book, or a game that is not marked, as it is', () => {
    const paused = stored({ status: 'paused' });
    expect(planImportedWork(paused, { ...marked, kind: 'book' })).toBeNull();
    expect(planImportedWork(paused, { ...marked, completed: false })).toBeNull();
  });
});
