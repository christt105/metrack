import { describe, expect, it } from 'vitest';
import type { AnyDetail } from '../src/api/AnyDetail';
import { en } from '../src/i18n/messages/en';
import { es } from '../src/i18n/messages/es';
import { readDetailFacts } from '../src/logic/readDetailFacts';

const movie = (extra: object) =>
  ({
    id: 83,
    title: 'Beyond the Spider-Verse',
    status: 'planned',
    releaseDate: '2027-06-16',
    runtime: null,
    genres: [],
    cast: [],
    ...extra,
  }) as unknown as AnyDetail;

const TODAY = '2026-12-07';

describe('the premiere shown in a detail header', () => {
  it('gives the full official date of an unreleased movie', () => {
    expect(
      readDetailFacts(
        movie({ officialReleaseDate: '2027-06-18', releaseDateEstimated: false }),
        TODAY,
      ),
    ).toMatchObject({ premiere: '2027-06-18', dateEstimated: false, year: '2027' });
  });

  it('prefers the Spanish date over the official one', () => {
    expect(
      readDetailFacts(
        movie({ officialReleaseDate: '2027-06-18', spainReleaseDate: '2027-06-19' }),
        TODAY,
      ).premiere,
    ).toBe('2027-06-19');
  });

  it('marks a movie that only has a placeholder as estimated', () => {
    expect(
      readDetailFacts(movie({ officialReleaseDate: null, releaseDateEstimated: true }), TODAY),
    ).toMatchObject({ premiere: null, dateEstimated: true, year: '2027' });
  });

  it('keeps only the year for a movie that is already out or was never checked', () => {
    expect(
      readDetailFacts(
        movie({ releaseDate: '2018-12-14', officialReleaseDate: '2018-12-14' }),
        TODAY,
      ),
    ).toMatchObject({ premiere: null, dateEstimated: false, year: '2018' });
    expect(readDetailFacts(movie({}), TODAY)).toMatchObject({
      premiere: null,
      dateEstimated: false,
      year: '2027',
    });
  });

  it('formats the date and the estimated year in both languages', () => {
    expect(en.hero.premiere('2027-06-18')).toBe('18 June 2027');
    expect(en.hero.estimatedYear('2027')).toBe('2027 (estimated)');
    expect(es.hero.premiere('2027-06-18')).toBe('18 de junio de 2027');
    expect(es.hero.estimatedYear('2027')).toBe('2027 (estimado)');
  });
});
