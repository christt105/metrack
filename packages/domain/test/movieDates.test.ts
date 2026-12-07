import { describe, expect, it } from 'vitest';
import {
  emptyMovieDateState,
  observeMovieDates,
  planMovieDateAlerts,
  planReleaseAlerts,
  type DateAlertKey,
  type MovieDateObservation,
  type MovieDateState,
} from '../src/index.js';

const T1 = '2026-12-07T09:00:00.000Z';
const T2 = '2026-12-08T09:00:00.000Z';
const T3 = '2026-12-09T09:00:00.000Z';

const look = (state: MovieDateState, o: Partial<MovieDateObservation>, at: string) =>
  observeMovieDates(state, { officialDate: null, spainDate: null, ...o }, at);

describe('observeMovieDates', () => {
  it('records the first look without an event', () => {
    const state = look(emptyMovieDateState(), { officialDate: '2027-06-18' }, T1);
    expect(state).toMatchObject({
      officialDate: '2027-06-18',
      checkedAt: T1,
      officialEvent: null,
      pendingOfficialDate: null,
    });
  });

  it('keeps a new official date pending until it is seen twice in a row', () => {
    const first = look(emptyMovieDateState(), {}, T1);
    const pending = look(first, { officialDate: '2027-06-18' }, T2);
    expect(pending).toMatchObject({ officialDate: null, pendingOfficialDate: '2027-06-18' });
    const confirmed = look(pending, { officialDate: '2027-06-18' }, T3);
    expect(confirmed).toMatchObject({
      officialDate: '2027-06-18',
      officialEvent: 'announced',
      officialEventAt: T3,
      pendingOfficialDate: null,
    });
  });

  it('drops a pending date that is not seen again', () => {
    const first = look(emptyMovieDateState(), { officialDate: '2027-06-18' }, T1);
    const pending = look(first, { officialDate: '2027-07-02' }, T2);
    expect(look(pending, { officialDate: '2027-06-18' }, T3)).toMatchObject({
      officialDate: '2027-06-18',
      pendingOfficialDate: null,
      officialEvent: null,
    });
  });

  it('confirms a moved date as changed and ignores a date that disappears', () => {
    const first = look(emptyMovieDateState(), { officialDate: '2027-06-18' }, T1);
    const pending = look(first, { officialDate: '2027-07-02' }, T2);
    const moved = look(pending, { officialDate: '2027-07-02' }, T3);
    expect(moved).toMatchObject({ officialDate: '2027-07-02', officialEvent: 'changed' });
    expect(look(moved, {}, T3)).toMatchObject({ officialDate: '2027-07-02' });
  });

  it('confirms a Spanish date after two looks and updates a moved one silently', () => {
    const first = look(emptyMovieDateState(), { officialDate: '2027-06-18' }, T1);
    const pending = look(first, { officialDate: '2027-06-18', spainDate: '2027-06-19' }, T2);
    const appeared = look(pending, { officialDate: '2027-06-18', spainDate: '2027-06-19' }, T3);
    expect(appeared).toMatchObject({ spainDate: '2027-06-19', spainEventAt: T3 });
    const again = look(appeared, { officialDate: '2027-06-18', spainDate: '2027-06-26' }, T3);
    const moved = look(again, { officialDate: '2027-06-18', spainDate: '2027-06-26' }, T3);
    expect(moved).toMatchObject({ spainDate: '2027-06-26', spainEventAt: T3 });
  });
});

describe('planMovieDateAlerts', () => {
  const announced: MovieDateState = {
    ...emptyMovieDateState(),
    officialDate: '2027-06-18',
    officialEvent: 'announced',
    officialEventAt: T1,
    spainDate: '2027-06-19',
    spainEventAt: T1,
    checkedAt: T1,
  };

  it('plans the announcement and the Spanish date', () => {
    expect(planMovieDateAlerts(7, announced, [], T2)).toEqual([
      { subjectType: 'movie', subjectId: 7, kind: 'date_announced', releaseDate: '2027-06-18' },
      { subjectType: 'movie', subjectId: 7, kind: 'date_es', releaseDate: '2027-06-19' },
    ]);
  });

  it('does not repeat an alert that was sent, but alerts again for a second change', () => {
    const sent: DateAlertKey[] = [
      { subjectType: 'movie', subjectId: 7, kind: 'date_announced', releaseDate: '2027-06-18' },
      { subjectType: 'movie', subjectId: 7, kind: 'date_es', releaseDate: '2027-06-19' },
    ];
    expect(planMovieDateAlerts(7, announced, sent, T2)).toEqual([]);
    const changed: MovieDateState = {
      ...announced,
      officialDate: '2027-07-02',
      officialEvent: 'changed',
      officialEventAt: T2,
    };
    const second = planMovieDateAlerts(7, changed, sent, T2);
    expect(second.map((k) => [k.kind, k.releaseDate])).toEqual([['date_changed', '2027-07-02']]);
    const sentAgain = [...sent, ...second];
    const third: MovieDateState = { ...changed, officialDate: '2027-08-06', officialEventAt: T3 };
    expect(planMovieDateAlerts(7, third, sentAgain, T3).map((k) => k.releaseDate)).toEqual([
      '2027-08-06',
    ]);
  });

  it('stays quiet about changes confirmed more than a week ago', () => {
    expect(planMovieDateAlerts(7, announced, [], '2026-12-20T09:00:00.000Z')).toEqual([]);
  });
});

describe('planReleaseAlerts with an estimated date', () => {
  it('never alerts the day before or the day of a placeholder', () => {
    const candidate = (estimated: boolean) => [
      {
        subjectType: 'movie' as const,
        subjectId: 1,
        releaseDate: '2027-06-16',
        flatrateEs: false,
        estimated,
      },
    ];
    expect(planReleaseAlerts(candidate(true), [], '2027-06-15')).toEqual([]);
    expect(planReleaseAlerts(candidate(true), [], '2027-06-16')).toEqual([]);
    expect(planReleaseAlerts(candidate(false), [], '2027-06-15')).toHaveLength(1);
  });
});
